// Private media rehearsal bridge. No island imports, secrets in pages, operator
// commands or session handles. One disposable host credential per machine.
// The operator supplies the private TLS ingress separately.
import { DurableObject } from "cloudflare:workers";
import { sameString, sha256Hex } from "./crypto.js";

const origin = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";
const keys = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_RUN", "HOST_DIGESTS", "HOSTS",
  "CONTROLLER", "BROWSERS", "INVENTORY", "READBACK"]);
const deny = () => new Response(null, { status: 404 });
const reply = data => Response.json(data, { headers: { "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const run = env.CROWD_RUN, url = new URL(request.url);
    if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== origin ||
        !Object.keys(env).every(k => keys.has(k)) || !/^[a-f0-9]{32}$/.test(run) ||
        url.protocol !== "https:" || url.search || request.headers.has("Origin") ||
        request.headers.get("x-run") !== run || !env.HOST_DIGESTS) return deny();
    const auth = /^Bearer ([a-zA-Z0-9_-]{43})$/.exec(request.headers.get("authorization") || "");
    const index = request.headers.get("x-machine");
    if (!auth || !/^(0|[1-9]\d?|1\d\d)$/.test(index)) return deny();
    const digests = env.HOST_DIGESTS.split(",");
    if (digests.length > 200 || new Set(digests).size !== digests.length ||
        !digests.every(d => /^[a-f0-9]{64}$/.test(d)) || !sameString(digests[+index], await sha256Hex(auth[1]))) return deny();
    // Confirm a machine credential without claiming a slot or waking a DO.
    if (url.pathname === "/probe" && request.method === "GET") return reply({ run, machine: +index, count: digests.length });
    const host = env.HOSTS.getByName(run), machine = +index;
    if (url.pathname === "/closed" && request.method === "POST")
      return reply({ accepted: await host.closed(machine, digests.length) });
    if (request.method !== "GET") return deny();
    if (url.pathname === "/watch") {
      const until = await host.watch(machine, digests.length);
      return until ? reply({ until }) : deny();
    }
    if (url.pathname === "/claim") {
      const grant = await host.claim(machine, digests.length);
      return grant ? reply(grant) : deny();
    }
    const slot = /^\/peer\/(0|[1-9]\d?|1\d\d)$/.exec(url.pathname), lane = request.headers.get("x-lane");
    if (!slot || !/^[01]$/.test(lane) || request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
        !await host.consume(machine, Number(slot[1]), Number(lane))) return deny();
    return env.BROWSERS.fetch(new Request(origin + "/browser", { headers: {
      Upgrade: "websocket", "x-run": run, "x-slot": slot[1], "x-lane": lane
    } }));
  }
};

export class CampaignHosts extends DurableObject {
  #locked;
  #run;
  constructor(ctx, env) {
    super(ctx, env);
    this.#run = env.CROWD_RUN;
    if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== origin ||
        ctx.id.name !== this.#run) throw new Error("Invalid machine registry");
    ctx.blockConcurrencyWhile(async () => {
      const hash = await sha256Hex(env.HOST_DIGESTS), old = await ctx.storage.get("hosts");
      if (old && old !== hash) throw new Error("Machine roster changed");
      if (!old) await ctx.storage.put("hosts", hash);
      this.#locked = !!await ctx.storage.get("locked");
    });
  }

  async unused(run) {
    return run === this.#run && !this.#locked && (await this.ctx.storage.getAlarm()) === null &&
      !(await this.ctx.storage.list({ prefix: "machine:", limit: 1 })).size &&
      !(await this.ctx.storage.list({ prefix: "slot:", limit: 1 })).size;
  }

  async #authority(machine, count) {
    if (this.#locked || !Number.isInteger(machine) || machine < 0 || machine >= count ||
        count !== this.env.HOST_DIGESTS.split(",").length) return null;
    const state = await this.env.CONTROLLER.getByName("campaign").command(this.#run, "status");
    const plan = state?.plan;
    if (plan?.run !== this.#run || plan.machines !== count || plan.players < count || !plan.publishers ||
        (state.mediaScenario === "phase-b" ? plan.publishers !== 2 ||
          ![2, 4, 8, 16, 32, 48, 64, 80, 100].includes(plan.players) : plan.players !== 200) ||
        !state.monitor?.samples || state.reason || state.phase === "drain" || plan.deadline <= Date.now() ||
        !Number.isSafeInteger(state.heartbeatUntil) || Date.now() >= state.heartbeatUntil ||
        !Number.isSafeInteger(state.monitor.at) || state.monitor.at + 15000 <= Date.now() ||
        !Number.isSafeInteger(plan.deadline)) return null;
    return { plan, until: Math.min(state.heartbeatUntil, plan.deadline, state.monitor.at + 15000) };
  }
  async watch(machine, count) {
    if (!await this.ctx.storage.get("machine:" + machine)) return null;
    return (await this.#authority(machine, count))?.until ?? null;
  }
  async claim(machine, count) {
    const grant = await this.#authority(machine, count);
    if (!grant) return null;
    const { plan, until } = grant;
    const claim = { run: this.#run, machine, first: Math.floor(machine * plan.players / count),
      end: Math.floor((machine + 1) * plan.players / count), deadline: plan.deadline, until };
    return this.ctx.blockConcurrencyWhile(async () => {
      const key = "machine:" + machine;
      if (this.#locked || Date.now() >= until || await this.ctx.storage.get(key)) return null;
      await this.ctx.storage.setAlarm(plan.deadline);
      await this.ctx.storage.put(key, claim);
      return claim;
    });
  }

  // A page has two connections. Each opens once, so a lost one stays lost.
  async consume(machine, slot, lane) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= 200 || lane !== 0 && lane !== 1) return false;
    const until = await this.watch(machine, this.env.HOST_DIGESTS.split(",").length);
    if (!until) return false;
    return this.ctx.blockConcurrencyWhile(async () => {
      const claim = await this.ctx.storage.get("machine:" + machine), key = "slot:" + slot + ":" + lane;
      if (this.#locked || Date.now() >= until || !claim || slot < claim.first || slot >= claim.end ||
          Date.now() >= claim.deadline || await this.ctx.storage.get(key)) return false;
      await this.ctx.storage.put(key, true);
      return true;
    });
  }

  async alarm() {
    this.#locked = true;
    await this.ctx.storage.put("locked", true);
    await this.env.INVENTORY.fence(this.#run);
  }

  // First terminal report seals admission. Missing, crashed and silent hosts
  // keep the final readback on hold. A retry can never reissue a browser.
  async closed(machine, count) {
    if (count !== this.env.HOST_DIGESTS.split(",").length || !await this.ctx.storage.get("machine:" + machine))
      return false;
    await this.alarm();
    await this.ctx.storage.put("closed:" + machine, true);
    if ((await this.ctx.storage.list({ prefix: "closed:" })).size !== count) return true;
    return await this.env.READBACK.confirm(this.#run, { run: this.#run, at: Date.now(), machines: 0, fenced: true }) === true;
  }
}
