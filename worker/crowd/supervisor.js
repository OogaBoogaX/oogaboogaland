// Combined private media deployment only. A trusted operations service
// upgrades two connections per managed browser via a private binding. A
// browser can neither operate the campaign nor certify machine shutdown.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";
import { copyOnce } from "./copy.js";
import { orderedSteps } from "./steps.js";
import { fixtureDriver } from "./driver.js";
import { mediaProvider } from "./registry.js";
import { mediaBroker } from "./broker.js";
import { mediaPlan, mediaGrant } from "./matrix.js";
import { browserLink, WirePair } from "./browser-wire.js";
import { voiceRun } from "./voice-run.js";

const privateRun = (env, run) => env.ENVIRONMENT === "crowd-staging" && env.SITE_ORIGIN === CROWD_ORIGIN &&
  typeof run === "string" && /^[0-9a-f]{32}$/.test(run) && env.CROWD_RUN === run;
const supervisor = env => env.CROWD_SUPERVISOR.getByName(env.CROWD_RUN);
const deny = () => new Response(null, { status: 404 });
export default {
  fetch(request, env) {
    if (!privateRun(env, request.headers.get("x-run")) || request.headers.has("Origin") ||
        request.method !== "GET" || request.url !== CROWD_ORIGIN + "/browser" ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return deny();
    return supervisor(env).fetch(request);
  }
};

export class BrowserSupervisor extends DurableObject {
  #links = new Map();
  #lanes = new Set();
  // What ended the run first. Every stop the controller hears carries it.
  #cause;
  #drivers = [];
  // Timings of the last renewal round, and how many calls went out twice so far.
  #commit = {};
  #steps = orderedSteps((action, config) => this.#perform(action, config));
  #session;
  #config;
  #busy = false;
  // The end of the lease that the last accepted step left in force.
  #end = Infinity;
  #sealed = false;
  #run;
  #seen = false;
  #done = false;
  #draining = false;
  #sealedAt = 0;
  #lost = false;
  constructor(ctx, env) {
    super(ctx, env);
    this.#run = ctx.id.name;
    if (!privateRun(env, this.#run)) throw new Error("Private browser supervisor required");
    ctx.blockConcurrencyWhile(async () => {
      this.#seen = !!await ctx.storage.get("attached");
      this.#done = !!await ctx.storage.get("released");
      this.#sealedAt = await ctx.storage.get("sealed") || 0;
      this.#sealed = !!this.#sealedAt;
      // A wake cannot reissue a slot or reconstruct a browser transport.
      if (this.#seen && !this.#done) await this.fence(this.#run, "wake");
    });
  }
  async fetch(request) {
    const raw = request.headers.get("x-slot"), number = request.headers.get("x-lane"), lane = raw + ":" + number;
    if (this.#sealed || this.#session || request.headers.get("x-run") !== this.#run ||
        !/^(0|[1-9][0-9]?|1[0-9]{2})$/.test(raw) || !/^[01]$/.test(number)) return deny();
    if (!this.#seen) {
      this.#seen = true;
      await this.ctx.storage.setAlarm(Date.now() + 60000);
      await this.ctx.storage.put("attached", true);
    }
    if (this.#sealed || this.#lanes.has(lane)) return deny();
    this.#lanes.add(lane);
    const [client, server] = Object.values(new WebSocketPair());
    if (!this.#links.has(+raw)) {
      const wires = new WirePair();
      this.#links.set(+raw, browserLink(wires, () => {
        if (this.#sealed || this.#draining) return;
        this.#lost = true;
        // A pair that is still open was given up here, not by the page. In
        // the last second of a lease that nobody renewed, the pages stop too.
        this.ctx.waitUntil(this.fence(this.#run, wires.size || Date.now() > this.#end - 1000 ? this.#own() : "page"));
      }));
    }
    this.#links.get(+raw).wires.add(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async #begin(config) {
    const controller = this.env.CROWD_CONTROLLER.getByName("campaign");
    const state = await controller.command(this.#run, "status");
    if (this.#sealed || this.#links.size !== state?.plan?.players || this.#session || state?.plan?.run !== this.#run ||
        !state.monitor?.samples || state.phase === "drain" || state.reason) return false;
    const plan = state.plan, media = mediaGrant(plan, config?.media);
    if (!media?.continuous || media.scenario === "phase-b" && state.mediaScenario !== media.scenario || typeof config.speech !== "boolean" ||
        !Number.isSafeInteger(config.micros) || config.micros <= 0) return false;
    const provider = mediaProvider(this.env);
    const broker = mediaBroker({ environment: "crowd-staging", origin: CROWD_ORIGIN,
      run: this.#run, controller, controllers: this.env.CROWD_CONTROLLER, provider, players: plan.players,
      paced: media.scenario === "phase-b", commit: this.#commit });
    if (!broker) return false;
    this.#config = { plan, want: config.want };
    this.#session = voiceRun({ ...plan, scenario: media.scenario, environment: "crowd-staging",
      controller: { command: (run, action) => action === "stop" ? this.#stop(this.#own()) : controller.command(run, action) },
      inventory: broker });
    await Promise.all(Array.from({ length: plan.machines }, async (_, machine) => {
      const lease = await controller.reserve({ run: this.#run, machine, serial: 0, lagMs: 0, want: config.want });
      if (!lease || this.#sealed) throw new Error();
      const driver = this.#drivers[machine] = fixtureDriver(controller, this.env.CROWD_ROOMS, lease,
        config.micros, this.env.CROWD_CONTROLLER);
      if (!await driver.advance()) throw new Error();
    }));
    if (this.#sealed) return false;
    return this.#session.begin((machine, slot) => this.#drivers[machine].matrixAudio(slot,
      { ...mediaPlan(media, slot), speech: config.speech }, broker, this.#links.get(slot)));
  }

  step(run, action, config, ordinal) {
    return run === this.#run ? this.#steps(ordinal, action, config) : null;
  }

  async #perform(action, config) {
    if (this.#sealed || this.#busy) return action === "renew" ? this.#refused() : null;
    const run = this.#run;
    this.#busy = true;
    try {
      let result, machines, started;
      if (action === "begin") result = await this.#begin(config);
      else if (action === "join") result = await this.#session.join();
      else if (action === "prime") result = await this.#session.prime();
      else if (action === "rotate") result = await this.#session.change();
      else if (action === "quiet") result = await this.#session.change(true);
      else if (action === "sample") {
        const sample = await this.#session.sample();
        const inventory = await copyOnce(() => this.env.CROWD_REGISTRY.getByName(run).counts(run), this.#until(), () => {
          if (this.#sealed) throw new Error();
          this.#commit.countCopies = (this.#commit.countCopies || 0) + 1;
        });
        if (!inventory || inventory.unknown) throw new Error();
        result = { ...sample, ...inventory };
      }
      else if (action === "renew" || action === "drain") {
        const { plan, want } = this.#config;
        const lag = config?.lagMs;
        if (!Number.isSafeInteger(lag) || lag < 0 || lag > plan.maxLagMs) throw new Error();
        if (action === "drain") {
          this.#draining = true;
          await this.env.CROWD_CONTROLLER.getByName("campaign").command(run, "drain");
        }
        if (action === "renew") {
          machines = this.#drivers.map(() => ({}));
          started = Date.now();
        }
        // A drain settles the final meter. It requests no new slice.
        const replies = await Promise.all(this.#drivers.map((d, i) =>
          d.advance(machines ? want : undefined, lag, undefined, machines?.[i])));
        if (action === "drain") {
          const row = await this.env.CROWD_CONTROLLER.getByName("campaign").command(run, "status");
          await this.fence(run, "drain");
          return replies.every(v => !v) && row?.reason === "drained";
        }
        result = replies.every(Boolean);
      } else return null;
      if (result === false || result == null || this.#sealed) throw new Error();
      const until = this.#until(), cut = this.#cut();
      if (until <= Date.now()) throw new Error();
      this.#end = until;
      const advanced = machines && Date.now();
      await this.ctx.storage.setAlarm(until);
      // The shared commit is inside each machine's media round. Compare
      // readings from this supervisor only, never clocks across services.
      if (machines) {
        const { start, verified, ...round } = this.#commit;
        return { result, until, cut, timing: { machines, beforeCommitMs: start - started,
          ...round, replyMs: advanced - verified, alarmMs: Date.now() - advanced } };
      }
      // No renewal follows the last sample, so it reports its own copies.
      const { countCopies } = this.#commit;
      return { result, until, cut, ...(action === "sample" && countCopies ? { timing: { countCopies } } : {}) };
    } catch {
      const failure = action === "sample" && this.#session?.sampleFailure;
      await this.fence(run, "step");
      return action === "renew" ? this.#refused() : failure ? { failure } : null;
    } finally { this.#busy = false; }
  }

  // Report only the driver's fixed label, never a provider exception. A page
  // that leaves stops every driver before one of them can name a stage.
  #refused() {
    const stage = this.#drivers.map(d => d?.stats().failure).find(Boolean) || this.#lost && "browser-closed";
    return stage ? { failure: "renew-" + stage } : null;
  }

  #until() { return Math.min(...this.#drivers.map(d => d.window().until)); }
  // A page has two connections. Count those that ended or never opened.
  #cut() { return [...this.#links.values()].reduce((n, { wires }) => n + 2 - wires.size, 0); }
  // Between two steps a Room can end a player's socket, or a lease, a limit
  // or the wait for a first packet can run out.
  #own() {
    if (this.#busy) return "step";
    return this.#drivers.some(d => /^(socket|kick)-/.test(d?.stats().failure)) ? "room" : "lapse";
  }
  // The voice run stops itself before the supervisor does, and the other way
  // round. Either call may reach the controller first.
  #stop(cause) {
    this.#cause ??= cause;
    return this.env.CROWD_CONTROLLER.getByName("campaign").command(this.#run, "stop", this.#cause);
  }
  alarm() { return this.fence(this.#run, "alarm"); }
  async fence(run, cause = "fence") {
    if (run !== this.#run) return null;
    if (this.#sealed) return this.status(run);
    this.#cause ??= cause;
    this.#sealedAt = Date.now();
    this.#sealed = true;
    this.#session?.stop();
    for (const driver of this.#drivers) driver?.stop();
    for (const link of this.#links.values()) link.stop();
    this.#links.clear();
    await this.ctx.storage.put("sealed", this.#sealedAt);
    if (this.#seen && !this.#done) {
      this.ctx.waitUntil(this.#stop(cause).catch(() => {}));
      this.ctx.waitUntil(this.env.CROWD_REGISTRY.getByName(run).fence(run).catch(() => {}));
    }
    return this.status(run);
  }
  // Only the independent machine control binding can submit a readback.
  // Closing a transport alone is never proof of process termination.
  async confirm(run, row) {
    if (!this.#sealed || run !== this.#run || row?.run !== run || row.machines !== 0 || row.fenced !== true ||
        !Number.isSafeInteger(row.at) || row.at < this.#sealedAt || row.at > Date.now() || row.at < Date.now() - 5000) return false;
    await this.ctx.storage.put("released", true);
    this.#done = true;
    return true;
  }
  status(run) {
    if (run !== this.#run || !this.#sealed || !this.#done) return null;
    return { run, machines: 0, fenced: true };
  }
}

export class BrowserInventory extends WorkerEntrypoint {
  fence(run) { return supervisor(this.env).fence(run); }
  status(run) { return supervisor(this.env).status(run); }
}
export class BrowserControl extends WorkerEntrypoint {
  step(run, action, config, ordinal) { return supervisor(this.env).step(run, action, config, ordinal); }
}
export class BrowserReadback extends WorkerEntrypoint {
  confirm(run, row) { return supervisor(this.env).confirm(run, row); }
}
