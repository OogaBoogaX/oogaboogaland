// #1482. Separate, deliberately unbound Worker entry. Never imported by the island or Ooga Chat.
// The public surface controls a single pre-approved run. Only a private namespace stub can request
// a generator lease or synthetic slot ticket. No island bindings, microphone sessions or deployment config.
import { mediaGrant, mediaAuthority, renewMatrix } from "../crowd/matrix.js";
import { DurableObject } from "cloudflare:workers";
import { fixtureBatch, CROWD_ORIGIN as ORIGIN } from "./crowd-fixtures.js";
import { sameString, sha256Hex } from "./crypto.js";
import { control, exchange, expire, heartbeatEnd, observe, record, settlement, start, supervise, validPlan, wakeAt } from "./crowd-budget.js";

const NAME = "campaign", KEY = "run";
const BINDINGS = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_CONTROLLER", "CROWD_GUARD", "CROWD_CLEANUP", "CROWD_GRANT", "CROWD_RUN", "CROWD_GENERATORS"]);
const ACTIONS = new Set(["start", "status", "heartbeat", "hold", "gather", "scatter", "cross", "reconnect", "quiet", "drain", "stop"]);
// What a media supervisor can name as the cause of a stop.
const CAUSES = new Set(["page", "step", "room", "lapse", "alarm", "wake", "fence", "drain"]);
const deny = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

const grant = env => {
  if (!isolated(env) || typeof env.CROWD_GRANT !== "string" || env.CROWD_GRANT.length > 2048) return null;
  let g;
  try { g = JSON.parse(env.CROWD_GRANT); } catch { return null; }
  if (!g || typeof g.operatorSha256 !== "string" || !/^[a-f0-9]{64}$/.test(g.operatorSha256) || !validPlan(g.plan)) return null;
  if (env.CROWD_RUN !== undefined || env.CROWD_GENERATORS !== undefined) {
    if (g.plan.run !== env.CROWD_RUN || g.plan.publishers !== 0 || String(g.plan.machines) !== env.CROWD_GENERATORS)
      return null;
  }
  const media = mediaGrant(g.plan, g.media);
  if (g.media !== undefined && (!media || g.fixtures !== true || env.CROWD_RUN !== undefined)) return null;
  // Never persist an operator secret or reflect unrecognised grant fields.
  const { run, seed, players, machines, publishers, opens, startBefore, deadline, maxLagMs, forecastMicros, limit } = g.plan;
  const { frames, bytes, micros } = limit;
  return { operatorSha256: g.operatorSha256, media, fixtures: g.fixtures === true, plan: {
    run, seed, players, machines, publishers, opens, startBefore, deadline, maxLagMs, forecastMicros, limit: { frames, bytes, micros }
  } };
};

// The guard has a different storage keyspace and alarm from the campaign. It outlives
// a dead controller or deleted grant. Only a fenced, empty run can free this namespace.
const WATCH = "guard", MAX_ATTEMPTS = 6;
const isolated = env => env.ENVIRONMENT === "crowd-staging" && env.SITE_ORIGIN === ORIGIN
  && typeof env.CROWD_CONTROLLER?.getByName === "function" && typeof env.CROWD_GUARD?.getByName === "function"
  && typeof env.CROWD_CLEANUP?.release === "function"
  && Object.keys(env).every(key => BINDINGS.has(key));
const receipt = s => ({ attempts: s.attempts, confirmedMs: s.confirmedMs });

const cleared = s => !!(s.confirmedMs || s.recoveredMs);
const emptyReceipt = (r, run) => r?.run === run && r.fenced === true &&
  ["machines", "grants", "leases", "sessions", "tracks"].every(k => r.remaining?.[k] === 0);

// Ignore a late or missing reply. The adapter may still complete the idempotent
// operation, so every new attempt must address exactly the original run fence.
async function bounded(call, timeout = 3000) {
  let timer;
  try {
    return await Promise.race([call(), new Promise(resolve => { timer = setTimeout(resolve, timeout, null); })]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

// Read-only private RPC. A successful settings update does not mean
// that the active controller and guard have both observed the grant.
// Return only the normalized plan, never operator or fixture secrets.
function admission(ctx, env, name, key, run, challenge) {
  if (!isolated(env) || ctx.id.name !== name || !/^[0-9a-f]{32}$/.test(run) ||
      typeof challenge !== "string" || !/^[0-9a-f-]{36}$/.test(challenge)) return null;
  return ctx.blockConcurrencyWhile(async () => {
    const empty = (await ctx.storage.get(key)) === undefined, alarm = await ctx.storage.getAlarm();
    const g = grant(env), at = Date.now();
    const state = !empty ? "used" : env.CROWD_GRANT === undefined ? "absent" :
      !g || !g.fixtures ? "invalid" : g.plan.run !== run ? "mismatch" :
      at < g.plan.opens ? "early" : at >= g.plan.startBefore ? "expired" : "ready";
    return { run, name, challenge, at, empty, alarm, state,
      ...(state === "ready" ? { plan: g.plan, media: g.media, proof: await sha256Hex(challenge + g.operatorSha256) } : {}) };
  });
}

// A private cost sample can arrive just ahead of the receiving object's clock.
// Wait once inside the existing delivery deadline. Keep the original timestamp
// and check expiry, freshness and ordering against the clock after the wait.
async function costClock(at) {
  const now = Date.now();
  if (!Number.isSafeInteger(at) || at <= now || at > now + 100) return now;
  await new Promise(resolve => setTimeout(resolve, at - now));
  return Date.now();
}

export class CrowdGuard extends DurableObject {
  // When this object started. Its state survives a restart in storage, so nothing else would show one.
  #since = Date.now();
  admission(run, challenge) { return admission(this.ctx, this.env, WATCH, WATCH, run, challenge); }

  // A replayed start cannot resurrect the campaign after controller storage loss.
  arm(run, offered, renew, issued) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const g = grant(this.env), storage = this.ctx.storage;
      if (this.ctx.id.name !== WATCH || !g || g.plan.run !== run) return false;
      const old = await storage.get(WATCH), now = Date.now();
      // As in the generator, reject a clock more than 100 ms ahead. Even a 1 ms
      // disagreement must not extend the watchdog on either clock.
      if (!Number.isSafeInteger(issued) || issued > now + 100 || Math.min(issued, now) < g.plan.opens ||
          offered !== heartbeatEnd(g.plan, issued)) return false;
      const until = Math.min(offered, heartbeatEnd(g.plan, now)), latest = Math.max(issued, now);
      if (until <= latest) return false;
      if (renew === true) {
        if (old?.run !== run || old.until <= latest || old.attempts || until < old.until ||
            old.deadline !== g.plan.deadline) return false;
        // A copied arm returns the original (possibly shortened) expiry.
        // Recomputing it on the later clock could lengthen the watchdog.
        if (old.heartbeatIssued === issued) return old.until;
        if (old.heartbeatIssued > issued) return false;
        old.until = until;
        old.heartbeatIssued = issued;
        await storage.setAlarm(until);
        await storage.put(WATCH, old);
      } else {
        if (renew !== false || latest >= g.plan.startBefore || (old && (old.run === run ||
            !cleared(old) || now < old.startBefore || now < old.releaseAt))) return false;
        await storage.setAlarm(until);
        await storage.put(WATCH, { run, until, deadline: g.plan.deadline, startBefore: g.plan.startBefore,
          releaseAt: 0, attempts: 0, confirmedMs: null, cause: null,
          protocolMachines: this.env.CROWD_RUN === run ? g.plan.machines : null, media: !!g.media,
          forecastMicros: g.plan.forecastMicros, capMicros: g.plan.limit.micros, lastCostMs: 0, peakMicros: 0 });
      }
      return until;
    });
  }

  // Independent, bounded alert state. A private operations consumer can still
  // read this after controller loss, credential expiry or a provider outage.
  alerts(run) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const s = await this.ctx.storage.get(WATCH);
      if (!isolated(this.env) || this.ctx.id.name !== WATCH || !s || s.run !== run) return null;
      const { until, lastCostMs, peakMicros, forecastMicros, capMicros, cause, attempts, confirmedMs } = s;
      return { run, since: this.#since, until, lastCostMs, peakMicros, forecastMicros, capMicros, cause, attempts, confirmedMs,
        lastCostRecordedMs: s.lastCostRecordedMs ?? 0,
        forecastExceeded: peakMicros > forecastMicros, review25: peakMicros >= 25000000,
        recoveredMs: s.recoveredMs ?? null,
        cleanupPending: !cleared(s) && (attempts > 0 || Date.now() >= until),
        cleanupBlocked: !cleared(s) && attempts >= MAX_ATTEMPTS && Date.now() >= until };
    });
  }

  // A persisted cleanup attempt prevents new grants or renewals. The first
  // attempt starts at heartbeat expiry or after a terminal campaign write.
  // Every prior lease is bounded by that heartbeat, or by the recorded last
  // lease expiry on an early stop. Never guess how many are still active.
  cleanupAuthority(run) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const s = await this.ctx.storage.get(WATCH);
      if (!isolated(this.env) || this.ctx.id.name !== WATCH || !s || s.run !== run || !s.attempts) return null;
      return { run, fenced: true, grants: 0, leases: Date.now() >= s.releaseAt ? 0 : null,
        ...(s.protocolMachines ? { protocolMachines: s.protocolMachines } : {}) };
    });
  }

  // The controller may offer one reading twice. Its repeat gets the same
  // answer and changes nothing, whichever of the two arrived first.
  cost(run, at, spent, tail) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage, s = await storage.get(WATCH), now = await costClock(at);
      if (!isolated(this.env) || this.ctx.id.name !== WATCH || !s || s.run !== run || s.attempts ||
          now >= s.until || !Number.isSafeInteger(at) || at > now || at < s.lastCostMs ||
          !Number.isSafeInteger(spent) || spent < 0 || !Number.isSafeInteger(tail) || tail < 0) return false;
      if (at === s.lastCostMs) return s.lastSpentMicros === spent && s.lastTailMicros === tail;
      s.lastCostMs = at;
      s.lastCostRecordedMs = now;
      s.lastSpentMicros = spent;
      s.lastTailMicros = tail;
      s.peakMicros = Math.max(s.peakMicros, Math.min(Number.MAX_SAFE_INTEGER, spent + tail));
      await storage.put(WATCH, s);
      return true;
    });
  }

  close(run, releaseAt, reason, mode) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage, s = await storage.get(WATCH);
      if (this.ctx.id.name !== WATCH || s?.run !== run || !Number.isSafeInteger(releaseAt)) return null;
      if (!s.attempts) {
        s.releaseAt = Math.max(s.releaseAt, releaseAt);
        s.cause ??= reason === "drained" ? mode === "cost" ? "cost-drain" : "drained" :
          ["provider-budget", "meter-lost", "budget-micros", "invalid-spend"].includes(reason) ? reason : "stopped";
        s.until = Math.min(Date.now(), s.until);
        await storage.setAlarm(s.until);
        await storage.put(WATCH, s);
      }
      return receipt(s);
    });
  }

  // After all six automatic attempts, an operator can ask the independent
  // adapter to verify a manual repair. No release, extension or caller receipt.
  async reconcile(run) {
    if (this.ctx.id.name !== WATCH || !isolated(this.env) || typeof this.env.CROWD_CLEANUP.verify !== "function")
      return false;
    const storage = this.ctx.storage;
    const at = await this.ctx.blockConcurrencyWhile(async () => {
      const s = await storage.get(WATCH), now = Date.now();
      if (!s || s.run !== run || cleared(s) || s.attempts !== MAX_ATTEMPTS ||
          now < Math.max(s.until, s.releaseAt) || s.checkedAt && now - s.checkedAt < 60000) return null;
      s.checkedAt = now;
      await storage.put(WATCH, s);
      return now;
    });
    if (at === null) return false;
    const challenge = crypto.randomUUID();
    const r = await bounded(() => this.env.CROWD_CLEANUP.verify(run, challenge));
    if (!emptyReceipt(r, run) || r.challenge !== challenge || !Number.isSafeInteger(r.at) ||
        r.at < at || r.at > Date.now()) return false;
    return this.ctx.blockConcurrencyWhile(async () => {
      const s = await storage.get(WATCH), now = Date.now();
      if (!s || s.run !== run || cleared(s) || s.checkedAt !== at || now - at > 3000) return false;
      // Allow only a distinct new grant. Leave the failed case without a
      // normal cleanup receipt, so the rollout tool will reject that run.
      s.recoveredMs = now;
      await storage.setAlarm(Math.max(now, s.deadline) + 86400000);
      await storage.put(WATCH, s);
      return true;
    });
  }

  // Persist retry state before contacting the adapter. An interrupted attempt and
  // a lost reply both repeat the same idempotent run fence, never a broader deletion.
  async alarm() {
    if (this.ctx.id.name !== WATCH) return;
    const storage = this.ctx.storage;
    const claim = await this.ctx.blockConcurrencyWhile(async () => {
      const s = await storage.get(WATCH), now = Date.now();
      if (!s) return;
      if (cleared(s)) {
        const expires = Math.max(s.deadline, s.recoveredMs || 0) + 86400000;
        if (now >= expires) await storage.delete(WATCH);
        else await storage.setAlarm(expires);
        return;
      }
      if (now < s.until) { await storage.setAlarm(s.until); return; }
      if (s.attempts >= MAX_ATTEMPTS) return;
      s.cause ??= "controller-expired";
      // Leave three verification passes after the longest socket seat can expire
      // (45 seconds after a final renewal on a ten-second generator lease)
      // or the registry can finish its eight provider readbacks. One lost reply
      // then cannot strand a finished run. Passes at 0, 1 and 3 seconds, at 18
      // and 9 seconds before the last, and the last 15 seconds plus the pause
      // after the first.
      const pause = s.media ? 95000 : s.protocolMachines ? 60000 : 0;
      s.until = now + (!pause || s.attempts < 2 || s.attempts === MAX_ATTEMPTS - 1 ? 1000 * 2 ** s.attempts :
        s.attempts === 2 ? pause - 6000 : 9000);
      s.attempts++;
      if (s.attempts < MAX_ATTEMPTS) await storage.setAlarm(s.until);
      await storage.put(WATCH, s);
      return s;
    });
    if (!claim || !isolated(this.env)) return;
    const response = await bounded(() => this.env.CROWD_CLEANUP.release(claim.run),
      Math.min(3000, 1000 * 2 ** (claim.attempts - 1)));
    if (!emptyReceipt(response, claim.run)) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      const s = await storage.get(WATCH);
      if (s?.run !== claim.run || s.attempts !== claim.attempts || cleared(s)) return;
      s.confirmedMs = Date.now();
      await storage.setAlarm(s.deadline + 86400000);
      await storage.put(WATCH, s);
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), action = url.pathname.slice(1), g = grant(env);
    if (!g || request.method !== "POST" || request.body || url.origin !== ORIGIN || url.search
        || request.headers.get("origin") !== ORIGIN || !ACTIONS.has(action)) return deny();
    const token = request.headers.get("authorization") || "";
    if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(token) || !sameString(await sha256Hex(token.slice(7)), g.operatorSha256)) return deny();
    const result = await env.CROWD_CONTROLLER.getByName(NAME).command(g.plan.run, action);
    return result ? Response.json(result, { headers: { "cache-control": "no-store" } }) : deny();
  }
};

export class CrowdController extends DurableObject {
  #since = Date.now();
  #record(s) { return { ...record(s), since: this.#since }; }

  admission(run, challenge) { return admission(this.ctx, this.env, NAME, KEY, run, challenge); }

  // A heartbeat names the reading it acknowledges, a stop what caused it.
  command(run, action, detail) {
    if (!ACTIONS.has(action)) return null;
    return this.#change(run, action, action === "heartbeat" || action === "stop" ? detail : null);
  }

  result(run) {
    return this.#change(run, "result", null);
  }

  // One reading, at most two sends, one three-second deadline. Like the
  // heartbeat below, offer the exact same write once more on a fresh stub.
  // The first answer decides. A refusal or exception ends the observation.
  async #recordCost(guard, run, m) {
    const reading = [run, m.at, m.spentMicros, m.tailMicros];
    let timer;
    try {
      const copy = new Promise(resolve => {
        timer = setTimeout(() => {
          m.costCopies = (m.costCopies || 0) + 1;
          resolve(Promise.resolve().then(() => this.env.CROWD_GUARD.getByName(WATCH).cost(...reading)));
        }, 1000);
      });
      return await bounded(() => Promise.race([guard.cost(...reading), copy])) === true;
    } finally { clearTimeout(timer); }
  }

  // A missing request and a missing reply look alike. Offer the exact
  // same renewal once on a fresh stub. Only the guard's saved expiry counts.
  async #armHeartbeat(guard, s, issued, renew) {
    const { run } = s.plan, offered = s.heartbeatUntil, m = s.monitor;
    let timer;
    try {
      const until = await bounded(() => {
        const first = guard.arm(run, offered, renew, issued);
        if (!renew) return first;
        const copy = new Promise(resolve => {
          timer = setTimeout(() => {
            m.heartbeatCopies = (m.heartbeatCopies || 0) + 1;
            resolve(Promise.resolve().then(() =>
              this.env.CROWD_GUARD.getByName(WATCH).arm(run, offered, true, issued)));
          }, 1000);
        });
        return Promise.race([first, copy]);
      }, 3500);
      if (!Number.isSafeInteger(until) || until <= Date.now() || until > offered) return false;
      s.heartbeatUntil = until;
      return true;
    } finally { clearTimeout(timer); }
  }

  // Trusted cost observer only. This action is deliberately absent from the HTTP surface.
  observe(reading) {
    return this.#change(reading?.run, "observe", reading);
  }

  reserve(request) {
    return this.#change(request?.run, null, request);
  }

  // Private namespace only. Neither operation is a public controller action.
  issueFixtures(request) {
    return this.#change(request?.run, "issueFixtures", request);
  }

  redeemFixtures(request) {
    return this.#change(request?.run, "redeemFixtures", request);
  }

  claimMedia(request) {
    return this.#change(request?.run, "claimMedia", request);
  }

  checkMedia(request) {
    return this.#change(request?.run, "checkMedia", request);
  }

  renewMedia(request) {
    return this.#change(request?.run, "renewMedia", request);
  }

  alarm() {
    return this.#change(null, null, null);
  }

  // Only admissions, renewals and operator commands visit this object. Meter packets in the generator.
  // Serialize across awaits, including the alarm. Re-read on every operation so waking loses no budget.
  #change(run, action, request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage, g = grant(this.env);
      let s = await storage.get(KEY);
      const now = action === "observe" ? await costClock(request?.at) : Date.now(), alarm = !action && !request;
      if (this.ctx.id.name !== NAME) return null;
      if (s) {
        expire(s, now);
        // Losing or rotating the grant revokes renewal authority, including across cold wakes.
        if (!s.reason && (!s.monitor || !g || !!s.fixtures !== g.fixtures ||
            JSON.stringify(s.media ?? null) !== JSON.stringify(g.media) ||
            JSON.stringify(s.plan) !== JSON.stringify(g.plan))) control(s, "stop", now);
        if (s.reason && now >= wakeAt(s)) {
          await storage.delete(KEY);
          s = null;
        }
      }
      const guard = this.env.CROWD_GUARD?.getByName?.(WATCH);
      // A subsequent operator grant can replace a collected result only after every old lease
      // and the original start window have elapsed. A duplicated grant still cannot start twice.
      if (s?.reason && action === "start" && g && run === g.plan.run && run !== s.plan.run
          && now >= g.plan.opens && now < g.plan.startBefore && now >= s.plan.startBefore && now >= s.releaseAt) {
        await storage.put(KEY, s);
        await guard.close(s.plan.run, s.releaseAt, s.reason, s.monitor?.mode);
        s = null;
      }
      const authorized = g && run === g.plan.run && now >= g.plan.opens &&
        (!s || JSON.stringify(s.plan) === JSON.stringify(g.plan));
      let reply = null;
      if (authorized && !alarm) {
        if (action === "start" && !s && now < g.plan.startBefore) {
          const fresh = start(g.plan, now);
          fresh.fixtures = g.fixtures;
          if (g.media) fresh.media = g.media;
          if (this.env.CROWD_RUN === run) fresh.generatorHost = "durable-object";
          supervise(fresh);
          if (!await this.#armHeartbeat(guard, fresh, now, false)) return null;
          s = fresh;
          reply = this.#record(s);
        } else if (s && action !== "start") {
          if (action === "result") reply = settlement(s, "crowd-staging");
          else if (action === "renewMedia") reply = renewMatrix(s, request, now);
          else if (action === "claimMedia" || action === "checkMedia") {
            if (g.media) reply = mediaAuthority(s, request, action === "claimMedia", now);
          }
          else if (action === "issueFixtures" || action === "redeemFixtures") {
            if (g.fixtures) reply = await fixtureBatch(s, request, action === "redeemFixtures", now);
          }
          else if (action === "observe") {
            const m = s.monitor;
            // A copied reading acknowledges one live observation. Never
            // refresh its timestamp, spend, sample count or guard record.
            if (!s.reason && s.phase !== "drain" && m.samples && request.at === m.at)
              return now >= s.observed && now - s.observed < 3500 && request.startMs === s.started &&
                request.spentMicros === m.spentMicros && request.tailMicros === m.tailMicros;
            reply = observe(s, request, now);
            if (reply) {
              s.observed = now;
              const recorded = await this.#recordCost(guard, run, m);
              if (recorded !== true) {
                control(s, "stop", now);
                reply = false;
              }
            }
          } else if (action) {
            // A private heartbeat names its cost window. Both deliveries
            // return the same expiry, even after waking on a new stub.
            const keyed = action === "heartbeat" && request !== undefined;
            if (keyed && !s.reason && s.phase !== "drain") {
              if (!s.monitor.samples || request !== s.monitor.at) return null;
              if (s.heartbeatAt === request) return this.#record(s);
            }
            const previous = s.heartbeatUntil, running = !s.reason;
            control(s, action, now);
            // The stop that ended the run names its cause. A later one changes nothing.
            if (action === "stop" && running && s.reason === "emergency" && CAUSES.has(request)) s.stoppedBy = request;
            if (!s.reason && s.phase !== "drain" && action === "heartbeat") {
              if (!await this.#armHeartbeat(guard, s, now, true)) {
                s.heartbeatUntil = previous;
                control(s, "stop", Date.now());
              } else if (keyed) s.heartbeatAt = request;
            }
            reply = this.#record(s);
            if (action === "status" && s.media) reply.mediaScenario = s.media.scenario;
          } else reply = exchange(s, request, now);
        }
      }
      // Active status and media checks only read the current lease. A poll
      // must not enqueue a new alarm or commit behind the one it observes.
      // Expiry, grant loss and draining still take the persistence path.
      if ((action === "status" || action === "checkMedia") && s && !s.reason && s.phase !== "drain") return reply;
      if (s) {
        // Arm the watchdog before returning any authority. A terminal record survives through the
        // entire start window, so a replayed grant cannot restart a stopped campaign.
        await storage.setAlarm(wakeAt(s));
        await storage.put(KEY, s);
        if (s.reason && guard) {
          const cleanup = await guard.close(s.plan.run, s.releaseAt, s.reason, s.monitor?.mode);
          if (action === "result" && reply) reply.cleanup = cleanup;
        }
      }
      if (reply?.items && Date.now() >= reply.until) return null;
      return reply;
    });
  }
}
