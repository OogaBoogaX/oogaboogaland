// #1482. Separate, deliberately unbound Worker entry. Never imported by the island or Ooga Chat.
// The public surface controls a single pre-approved run. Only a private namespace stub can request
// a generator lease. No identity issuer, island bindings, microphone sessions or deployment config.
import { DurableObject } from "cloudflare:workers";
import { sameString, sha256Hex } from "./crypto.js";
import { control, exchange, expire, record, settlement, start, validPlan, wakeAt } from "./crowd-budget.js";

const NAME = "campaign", KEY = "run";
const ORIGIN = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";
const BINDINGS = new Set(["ENVIRONMENT", "SITE_ORIGIN", "CROWD_CONTROLLER", "CROWD_GRANT"]);
const ACTIONS = new Set(["start", "status", "heartbeat", "hold", "gather", "scatter", "cross", "reconnect", "drain", "stop"]);
const deny = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

const grant = env => {
  if (env.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== ORIGIN || !env.CROWD_CONTROLLER
      || Object.keys(env).some(key => !BINDINGS.has(key))
      || typeof env.CROWD_GRANT !== "string" || env.CROWD_GRANT.length > 2048) return null;
  let g;
  try { g = JSON.parse(env.CROWD_GRANT); } catch { return null; }
  if (!g || typeof g.operatorSha256 !== "string" || !/^[a-f0-9]{64}$/.test(g.operatorSha256) || !validPlan(g.plan)) return null;
  // Never persist an operator secret or reflect unrecognised grant fields.
  const { run, seed, players, machines, publishers, opens, startBefore, deadline, maxLagMs, forecastMicros, limit } = g.plan;
  const { frames, bytes, micros } = limit;
  return { operatorSha256: g.operatorSha256, plan: {
    run, seed, players, machines, publishers, opens, startBefore, deadline, maxLagMs, forecastMicros, limit: { frames, bytes, micros }
  } };
};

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
  command(run, action) {
    if (!ACTIONS.has(action)) return null;
    return this.#change(run, action, null);
  }

  result(run) {
    return this.#change(run, "result", null);
  }

  reserve(request) {
    return this.#change(request?.run, null, request);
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
      const now = Date.now(), alarm = !action && !request;
      if (this.ctx.id.name !== NAME) return null;
      if (s) {
        expire(s, now);
        // Losing or rotating the grant revokes renewal authority, including across cold wakes.
        if (!s.reason && (!g || JSON.stringify(s.plan) !== JSON.stringify(g.plan))) control(s, "stop", now);
        if (s.reason && now >= wakeAt(s)) {
          await storage.delete(KEY);
          s = null;
        }
      }
      // A subsequent operator grant can replace a collected result only after every old lease
      // and the original start window have elapsed. A duplicated grant still cannot start twice.
      if (s?.reason && action === "start" && g && run === g.plan.run && run !== s.plan.run
          && now >= g.plan.opens && now < g.plan.startBefore && now >= s.plan.startBefore && now >= s.releaseAt) s = null;
      const authorized = g && run === g.plan.run && now >= g.plan.opens &&
        (!s || JSON.stringify(s.plan) === JSON.stringify(g.plan));
      let reply = null;
      if (authorized && !alarm) {
        if (action === "start" && !s && now < g.plan.startBefore) {
          s = start(g.plan, now);
          reply = record(s);
        } else if (s && action !== "start") {
          if (action === "result") reply = settlement(s, "crowd-staging");
          else if (action) {
            control(s, action, now);
            reply = record(s);
          } else reply = exchange(s, request, now);
        }
      }
      if (s) {
        // Arm the watchdog before returning any authority. A terminal record survives through the
        // entire start window, so a replayed grant cannot restart a stopped campaign.
        await storage.setAlarm(wakeAt(s));
        await storage.put(KEY, s);
      }
      return reply;
    });
  }
}
