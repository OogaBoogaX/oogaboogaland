// Private staging service binding only. Observation has a different capability
// from control. Neither can create a grant, redeem a ticket or talk to an island.
import { sameString, sha256Hex } from "./crypto.js";
import { freshCalls, PARTS } from "./fresh-call.js";

const origin = "https://private.invalid";
const id = value => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
const arrivals = ["fixtureView", "renew", "outsideEvents", "duelPose", "duelDelivery",
  "hubFrame", "hubProp", "reportIslandCpu", "inspectWatch", "rpc", "propsUpdate", "fixtureCounts",
  "stopFixtures", "fetch", "alarm", "messages", "closes", "errors"];
const count = value => Number.isSafeInteger(value) && value >= 0;
const gaugeKeys = ["since", "confirm", "confirmSlow", "confirmLast", "confirmAt", "confirmPending", "gap", "gapSlow", "gapLast", "gapAt",
  "alarmSets", "alarmEarlier"];
const propsKeys = ["propsReads", "propsSends"];

function counters(source, keys) {
  const selected = {};
  for (const key of keys) {
    if (!count(source?.[key])) throw new Error("Missing motion stats");
    selected[key] = source[key];
  }
  return selected;
}
const deny = () => new Response(null, { status: 404 });
const motionStages = new Set(["reconcile", "renew", "topology", "input", "view", "resync"]);
const reasons = new Set(["depth", "overload", "disconnect", "timeout", "pending", "departure", "admission",
  "membership", "renewal", "topology", "pose", "view", "resync", "other",
  "allowance", "scope", "cpu", "deploy", "reset", "network", "subrequests", "internal", "type", "range"]);
// Which cross-check refused an inspection. A fixed label, never the text of
// an error this service did not raise itself.
const refusals = new Map([["Incomplete directory", "directory"], ["Missing directory count", "directory"],
  ["Missing motion usage", "usage"], ["Incomplete home", "home"], ["Missing motion stats", "stats"], ["Missing motion stage", "labels"],
  ["Missing first motion fault", "labels"], ["Bad seat", "seat"], ["Bad movement owner", "owner"],
  ["Placement changed", "changed"], ["Aged home", "aged"]]);
const commands = new Set(["start", "heartbeat", "hold", "cross", "drain", "stop"]);
const steps = new Set(["begin", "join", "renew", "rotate", "quiet", "prime", "sample", "drain"]);
const reads = new Set(["status", "alerts", "result", "inspect", "verify", "admission", "finalTimings"]);
// What the operator may let this service ask again. The controller answers a repeated cost reading and heartbeat
// as it did the first time, a machine runs each numbered tick once, and the rest only read.
const repeatable = new Set(["status", "alerts", "inspect", "observe", "heartbeat", "tick"]);
// The answers that end a run whatever the others say. The operator still gets them and decides. Until then
// nobody else is asked again.
const ending = {
  controller: reply => !reply || !!reply.reason,
  guard: reply => !reply || !!reply.attempts,
  directory: reply => !reply?.ok,
  home: reply => !reply,
  machine: reply => !reply || !!(reply.stopped || reply.saturated || reply.ended || reply.failure)
};
// The operator checks a read's reply against the time it asked. Its clock can
// run just ahead of this one. Wait once until this clock has reached that
// time, as the cost path does, and change no timestamp and no check.
async function operatorClock(sent) {
  const now = Date.now();
  if (Number.isSafeInteger(sent) && sent > now && sent <= now + 100)
    await new Promise(resolve => setTimeout(resolve, sent - now));
}
const bindings = new Set(["ENVIRONMENT", "PROTOCOL_RUN", "MEDIA_RUN", "READER_HASH", "OPERATOR_HASH",
  "P_CONTROL", "P_GUARD", "P_CLEANUP", "M_CONTROL", "M_GUARD", "M_CLEANUP", "ROOMS", "MOVE",
  "GENERATORS", "BROWSERS", "REGISTRY", "MACHINES", "HOSTS"]);

// Only inspect occupied homes. No handles, session IDs, coordinates or
// per-player observations leave the private service.
const commandOps = new Set("admit read renew recover resume move hold release travel counts snapshot revision interaction socketLookup socketMove socketRenew socketRevoke socketRoute socketVerify socketCounts other".split(" "));
const commandCodes = new Set("disabled identity no-pose operation recover stale batch busy checkpoint claim claimed confirm-first destination full inactive ineligible missing receipt ticket transfer unprepared other".split(" "));
const motionOps = new Set(["input", "pickHome", "pickMany", "shared", "sync"]);
const renewalSteps = new Set(["route", "book", "extend", "balance", "transfer"]);
const renewalReasons = new Set([...reasons, "transient", "cancel", "never", "dispose", "memory", "storage", "clone"]);
function diagnostic(log, ops) {
  if (log == null) return null;
  function read(item) {
    if (!count(item?.at)) return null;
    if (!ops) {
      const { at, op, code, recover } = item;
      return commandOps.has(op) && commandCodes.has(code) && typeof recover === "boolean" ? { at, op, code, recover } : null;
    }
    const { at, method, source, name, message, remote, retryable, overloaded, disconnected } = item;
    if (!ops.has(method) || !["budget", "call", "reply"].includes(source) ||
        typeof name !== "string" || !/^[A-Za-z]{1,20}$/.test(name) ||
        typeof message !== "string" || !/^[a-z ?]{0,120}$/.test(message)) return null;
    return { at, method, source, name, message, remote: remote === true, retryable: retryable === true,
      overloaded: overloaded === true, disconnected: disconnected === true };
  }
  if (!count(log.count) || !log.count || !Array.isArray(log.recent) ||
      log.recent.length !== Math.min(3, log.count - 1)) return { invalid: true };
  const first = read(log.first), recent = log.recent.map(read);
  return first && recent.every(Boolean) ? { first, count: log.count, recent } : { invalid: true };
}

// A failed or late read may supply timing evidence, never a replacement
// sample. Record when each parallel read settled on the same Worker
// clock. A refusal can leave another read in flight, encoded as null.
async function finished(trace, key, reply) {
  try { return await reply; }
  finally { if (trace) trace[key] = Date.now(); }
}

function timing(headers, trace, status) {
  if (trace) headers["x-inspection-timing"] = JSON.stringify([trace.start, Date.now(), status, trace.rows,
    [trace.controller, trace.guard, trace.placement], trace.again && Object.values(trace.again)]);
  return headers;
}

async function placement(env, run, trace, ask) {
  const [routing, movement] = await Promise.all(["socketCounts", "counts"].map(op => ask("directory", () => env.MOVE.command({ op }))));
  const health = movement?.health;
  if (!routing?.ok || !movement?.ok || !count(movement.balancing?.repairs) ||
      ![health?.since, health?.slowest, health?.schedule, health?.effects, health?.alarms, health?.copies].every(count) ||
      !Array.isArray(routing.homes) || routing.homes.length !== 32 ||
      !Array.isArray(movement.owners) || !movement.owners.length) throw new Error("Incomplete directory");
  let assigned = 0, tracked = 0, notified = 0, served = 0, homeStarted = 0, stage = "none";
  for (const owner of movement.owners) {
    if (!count(owner.active)) throw new Error("Missing directory count");
    assigned += owner.active;
  }
  const active = routing.homes.filter(h => h.seats);
  const rows = await Promise.all(active.map(async ({ home }) => {
    const sent = Date.now();
    let view;
    try {
      view = await ask("home", () => env.ROOMS.getByName("island:" + home).fixtureView(run));
      return view;
    } finally {
      if (count(home) && home >= 1 && home <= 32) {
        const { confirm, gap, confirmPending, confirmLast, confirmAt } = view?.gauges || {};
        trace.rows.push([home, sent, view?.at, Date.now(), confirm, gap, confirmPending, confirmLast, confirmAt]
          .map(value => count(value) ? value : null));
      }
    }
  }));
  const slots = new Set(), owners = new Set(), faults = [], used = [];
  let lab = 0, visitors = 0, trips = 0, minTrips = Infinity, maxTrips = 0, transitionMs = 0;
  let failures = 0, excess = 0, outside = 0, moving = 0, duplicates = 0, inspected = 0, inner = 0, outer = 0, poses = 0, hedges = 0, viewHedges = 0;
  let aged = false;
  for (const [i, view] of rows.entries()) {
    const { home, seats } = active[i];
    if (!view?.partitioned || view.run !== run || view.owner !== home || !count(view.at) ||
        view.at - Date.now() > 3000 || !Array.isArray(view.rows) ||
        view.rows.length !== seats || seats > 32 || typeof view.inspected !== "boolean")
      throw new Error("Incomplete home");
    aged ||= Date.now() - view.at > 3000;
    if (!count(view.used?.batches) || !count(view.used?.picks)) throw new Error("Missing motion usage");
    if (!count(view.transitionMs)) throw new Error("Incomplete home");
    transitionMs = Math.max(transitionMs, view.transitionMs);
    const inbound = counters(view.inbound, arrivals), gauges = counters(view.gauges, gaugeKeys);
    const outbound = counters(view.outbound, propsKeys);
    const { motionReady, propsFrame } = view.callbacks || {};
    if (![motionReady, propsFrame, view.motion?.failures, view.motion?.tracked, view.motion?.notified, view.motion?.served,
      view.motion?.since, view.motion?.inputHedges, view.motion?.viewHedges, view.motion?.controlHedges,
      view.motion?.topologyCopies].every(count)) throw new Error("Missing motion stats");
    // A copied input or view read that is answered in time is no failure. Count the copies of each
    // kind apart (an input leaves a durable receipt, a view read none), and name each home's
    // movement owners, so a rescued hold is not read as a clean one. Homes that share a graph
    // round each count the calls it repeated, so a sum of topology copies is an upper bound.
    const mine = [];
    used.push({ home, batches: view.used.batches, picks: view.used.picks, hedges: view.motion.inputHedges,
      viewHedges: view.motion.viewHedges, controlHedges: view.motion.controlHedges, topologyCopies: view.motion.topologyCopies,
      motionReady, propsFrame, inbound, gauges, outbound, owners: mine });
    hedges += view.motion.inputHedges;
    viewHedges += view.motion.viewHedges;
    if (view.motion.failures) {
      const code = view.motion.failureStage;
      if (!motionStages.has(code)) throw new Error("Missing motion stage");
      const { firstStage, firstReason, firstAt } = view.motion;
      if (!motionStages.has(firstStage) || !reasons.has(firstReason) || !count(firstAt))
        throw new Error("Missing first motion fault");
      // A rejected RPC can precede or differ from the adapter fault, e.g. a late copy.
      // Keep its own timestamp and only the synthetic fixture's diagnostic fields.
      faults.push({ home, firstStage, firstReason, firstAt, latest: code, count: view.motion.failures,
        since: view.motion.since, rejections: diagnostic(view.rejections, motionOps),
        commandErrors: diagnostic(view.movement?.rejected, commandOps), refusals: diagnostic(view.movement?.refused) });
      const reason = view.exhausted === "batches" || view.exhausted === "picks" ? view.exhausted : code;
      stage = stage === "none" || stage === reason ? reason : "mixed";
    }
    tracked += view.motion.tracked;
    notified += view.motion.notified;
    served += view.motion.served;
    homeStarted = Math.max(homeStarted, view.motion.since);
    failures += view.motion.failures;
    excess += Math.max(0, view.motion.tracked - 32);
    if (view.inspected) inspected++;
    for (const row of view.rows) {
      if (!count(row.slot) || row.slot >= 100 || row.held || typeof row.outside !== "boolean") throw new Error("Bad seat");
      if (slots.has(row.slot)) duplicates++;
      slots.add(row.slot);
      poses += row.poses;
      if (typeof row.lab !== "boolean" || row.lab === row.outside || !count(row.visits) ||
          row.lab && (!row.visits || !row.body || !row.poses || row.movementOwner !== null)) throw new Error("Bad seat");
      if (row.lab) lab++;
      if (row.visits) {
        const complete = row.visits - Number(row.lab);
        visitors++;
        trips += complete;
        minTrips = Math.min(minTrips, complete);
        maxTrips = Math.max(maxTrips, complete);
      }
      if (!row.outside) continue;
      outside++;
      if (row.movementOwner !== null) {
        if (!count(row.movementOwner) || !row.movementOwner || row.movementOwner > movement.owners.length)
          throw new Error("Bad movement owner");
        owners.add(row.movementOwner);
        if (!mine.includes(row.movementOwner)) mine.push(row.movementOwner);
      }
      if (row.poses && row.body && row.movementOwner && [row.x, row.z].every(Number.isFinite)) {
        moving++;
        const radius = Math.hypot(row.x, row.z);
        if (radius <= 10) inner++;
        else outer++;
      }
    }
  }
  if (inspected && inspected !== active.length || slots.size + duplicates !== routing.total) throw new Error("Placement changed");
  // Last, so that this label says age alone refused the reading.
  if (aged) throw new Error("Aged home");
  for (const u of used) u.owners.sort((a, b) => a - b);
  // The earliest fault comes first. Home order says nothing about time.
  faults.sort((a, b) => a.firstAt - b.firstAt || a.home - b.home);
  let renewal = null;
  if (health.renewal) {
    const { at, step, reason, remote, retryable } = health.renewal;
    if (count(at) && renewalSteps.has(step) && renewalReasons.has(reason))
      renewal = { at, step, reason, remote: remote === true, retryable: retryable === true };
    else renewal = { invalid: true };
  }
  return { players: slots.size, homes: active.length, owners: owners.size, inspect: inspected > 0,
    lab, visitors, trips, minTrips: visitors ? minTrips : 0, maxTrips, transitionMs,
    outside, moving, inner, outer, duplicates, excess, assigned, tracked, stage, failures, faults, hedges, viewHedges, repairs: movement.balancing.repairs,
    used, notified, served, poses, homeStarted, directoryStarted: health.since, directorySlowest: health.slowest,
    renewal, directoryCopies: health.copies, directoryCaught: count(health.caught) ? health.caught : null, directoryFaults: health.schedule + health.effects + health.alarms };
}

async function operate(env, side, run, op, data, ask, trace) {
  // Every call gets a stub of its own.
  const controller = () => env[side + "_CONTROL"].getByName("campaign"), guard = () => env[side + "_GUARD"].getByName("guard");
  if (op === "admission") {
    if (!count(data?.machines) || !data.machines || data.machines > 7) throw new Error("Wrong inventory");
    const [campaign, watch, idle] = await Promise.all([
      controller().admission(run, data.challenge), guard().admission(run, data.challenge),
      side === "M" ? env.HOSTS.getByName(run).unused(run) :
        Promise.all(Array.from({ length: data.machines }, (_, i) =>
          env.MACHINES.getByName("generator:" + i).unused(run, data.machines))).then(rows => rows.every(v => v === true))
    ]);
    return { campaign, watch, idle };
  }
  if (op === "status" || commands.has(op)) return ask("controller", () => controller().command(run, op, data?.at));
  if (op === "alerts") return ask("guard", () => guard().alerts(run));
  if (op === "result") return controller().result(run);
  if (op === "verify") return env[side + "_CLEANUP"].verify(run, data.challenge);
  if (op === "observe" && data.run === run) return ask("controller", () => controller().observe(data));
  if (op === "generator" && side === "P" && data.plan?.run === run && data.plan.players <= 100)
    return env.GENERATORS.start(data);
  if (op === "tick" && side === "P" && count(data.machines) && data.machines > 0 && data.machines <= 7 &&
      count(data.ordinal) && data.ordinal > 0)
    return Promise.all(Array.from({ length: data.machines }, (_, i) => ask("machine", () => env.GENERATORS.pulse(run, i, data.ordinal))));
  if (op === "pulse" && side === "P" && count(data.machine) && data.machine < 7)
    return env.GENERATORS.pulse(run, data.machine);
  if (op === "audio" && side === "M" && steps.has(data.action) && count(data.ordinal) && data.ordinal > 0)
    return env.BROWSERS.step(run, data.action, data.config, data.ordinal);
  // Once both guards stop the run there are no occupied homes left to
  // inspect. Use the last observed homes, at most four in the 100-player
  // campaign. Timing data is neither a live window nor a shutdown receipt.
  if (op === "finalTimings" && side === "P") {
    if (!Array.isArray(data) || !data.length || data.length > 4 || new Set(data).size !== data.length ||
        !data.every(home => count(home) && home >= 1 && home <= 32)) throw new Error("Wrong inventory");
    return Promise.all(data.map(async home => {
      const row = await env.ROOMS.getByName("island:" + home).fixtureCounts(run);
      if (row?.run !== run || row.fenced !== true) return null;
      return { home, gauges: counters(row.gauges, gaugeKeys), outbound: counters(row.outbound, propsKeys) };
    }));
  }
  if (op === "inspect") {
    const [state, watch, counters] = await Promise.all([
      finished(trace, "controller", ask("controller", () => controller().command(run, "status"))),
      finished(trace, "guard", ask("guard", () => guard().alerts(run))),
      side === "P" ? finished(trace, "placement", placement(env, run, trace, ask)) : ask("home", () => env.REGISTRY.getByName(run).counts(run))]);
    return { run, at: Date.now(), state, guard: watch, counters };
  }
  throw new Error("Unknown action");
}

export default {
  async fetch(request, env) {
    const { PROTOCOL_RUN: protocol, MEDIA_RUN: media, READER_HASH: reader, OPERATOR_HASH: operator } = env;
    if (env.ENVIRONMENT !== "crowd-staging" || !id(protocol) || !id(media) || protocol === media ||
        !Object.keys(env).every(k => bindings.has(k)) || request.headers.has("Origin") ||
        !reader || reader === operator || request.method !== "POST" ||
        request.headers.get("content-type") !== "application/json") return deny();
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("authorization") || "");
    const side = request.url === origin + "/protocol" ? "P" : request.url === origin + "/media" ? "M" : null;
    if (!token || !side || !count(Number(request.headers.get("content-length"))) ||
        Number(request.headers.get("content-length")) > 8192) return deny();
    const hash = await sha256Hex(token[1]);
    if (!sameString(hash, reader) && !sameString(hash, operator)) return deny();
    let trace;
    try {
      const raw = await request.text();
      if (raw.length > 8192) return deny();
      const { run, op, data, sent, until } = JSON.parse(raw);
      if (run !== (side === "P" ? protocol : media) ||
          !sameString(hash, reads.has(op) ? reader : operator)) return deny();
      if (reads.has(op)) await operatorClock(sent);
      const again = repeatable.has(op) && count(until) ? Object.fromEntries(PARTS.map(part => [part, 0])) : null;
      if (side === "P" && op === "inspect") trace = { start: Date.now(), rows: [], again };
      const work = ask => operate(env, side, run, op, data, ask, trace);
      const result = await (again ? freshCalls(Math.min(until, Date.now() + 3500), again, ending, work) : work((part, send) => send()));
      return Response.json({ run, op, result, ...(again && { again }) }, { headers: timing({ "cache-control": "no-store" }, trace, 200) });
    } catch (error) {
      const label = refusals.get(error?.message);
      return new Response(null, { status: 503, headers: timing(label ? { "x-refusal": label } : {}, trace, 503) });
    }
  }
};
