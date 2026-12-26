// A preflight must reject incomplete private inventory before starting either controller.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { liveHost, reviewDigest, requestBudget, authorizeCase, seriesDigest } from "./phase-live.mjs";
import { phaseBindings } from "./phase-bindings.mjs";
import controls from "../worker/src/phase-control.js";
import { beginCase, endCase, monitorBudget, preflight, stopLine } from "./phase-b.mjs";

test("rule: a different layout or an absent cost review cannot authorize the next Phase B case", () => {
  const spec = { id: "32-packed", machines: 2, receivers: 8, inspect: false };
  const evidence = { priorReceipt: "baseline", reviewedReserve: "review", ownerFeed: true, hazardFeed: true,
    privateBrowsers: true, caseId: spec.id, machines: 2, receivers: 8, inspector: false };
  assert.deepEqual(preflight(spec, evidence), []);
  for (const key of Object.keys(evidence)) assert.ok(preflight(spec, { ...evidence, [key]: null }).length);
  assert.ok(preflight({ ...spec, inspect: true }, evidence).length);
  assert.ok(preflight({ ...spec, id: "32-distributed" }, evidence).length);
});

test("regression: media and generators share startup time without extending the previous observation window", async t => {
  let now = 10700, resolve;
  t.mock.method(Date, "now", () => now);
  const media = () => new Promise(done => { resolve = done; });
  const start = async () => {
    assert.ok(resolve);
    now += 3100;
    resolve(true);
    return [true, true];
  };
  assert.equal(await beginCase(10000, start, media), 12700);
  await assert.rejects(beginCase(10000, start, media), /Expired startup window/);
  await assert.rejects(beginCase(10000, assert.fail, assert.fail), /Expired startup window/);
  await assert.rejects(beginCase(now, async () => [true, false], async () => true), /Startup admission/);
});

test("regression: the first payload leaves a full tone inside the original sample window", async t => {
  const { primeVoice } = await import("./phase-b.mjs");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10000 });
  const tick = async ms => {
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
  let done = false, release;
  const first = primeVoice(action => {
    assert.equal(action, "prime");
    return new Promise(resolve => { release = resolve; });
  }, 10000).then(() => { done = true; });
  await tick(1100);
  release(true);
  await tick(0);
  await tick(1599);
  assert.equal(done, false);
  await tick(1);
  await first;
  assert.equal(done, true);
  await assert.rejects(primeVoice(() => false, 10000), /RTP readiness rejected/);
  const late = assert.rejects(primeVoice(() => new Promise(() => {}), 10000), /RTP readiness deadline/);
  await tick(700);
  await late;
  await assert.rejects(primeVoice(assert.fail, 10000), /Expired RTP readiness window/);
});

test("regression: a quick renewal cannot sample the previous speaker after rotation or mute", async t => {
  const { settleVoice } = await import("./phase-b.mjs");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10600 });
  let done = false;
  const sample = settleVoice(10000, 10400).then(() => { done = true; });
  t.mock.timers.tick(999);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false);
  t.mock.timers.tick(1);
  await sample;
  assert.equal(Date.now(), 11600);
  t.mock.timers.tick(200);
  await settleVoice(10000, 10400);
  assert.equal(Date.now(), 11800);
  await assert.rejects(settleVoice(11800, 8400), /Expired voice sample window/);
});

test("regression: a slow media drain keeps generator pulses alive and cannot hide a pump failure", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let pulses = 0, finish, abort;
  const pump = setInterval(() => pulses++, 100);
  const fail = new Promise((_, reject) => { abort = reject; });
  const audio = async (action, config) => {
    if (action === "quiet") return 0;
    assert.deepEqual([action, config], ["drain", { lagMs: 50 }]);
    return new Promise(resolve => { finish = resolve; });
  };
  const done = endCase(audio, 50, fail, () => clearInterval(pump));
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(3200);
  assert.equal(pulses, 32);
  finish(true);
  await done;
  t.mock.timers.tick(100);
  assert.equal(pulses, 32);

  const lost = endCase(audio, 50, fail, assert.fail);
  await new Promise(resolve => setImmediate(resolve));
  abort(new Error("Generator lost"));
  await assert.rejects(lost, /Generator lost/);
  finish(true);
});

test("regression: a lab crossing accounts for every seat, every outdoor listener and repeated returns by all five", async () => {
  const { crossingProof } = await import("./phase-b.mjs");
  const row = (lab, trips, visitors = 5) => ({
    players: 100, outside: 100 - lab, moving: 100 - lab, notified: 100 - lab, tracked: 100 - lab,
    assigned: 100 - lab, lab, trips, visitors, minTrips: Math.floor(trips / visitors), maxTrips: Math.ceil(trips / visitors)
  });
  const proof = crossingProof(100);
  proof.observe(row(5, 0));
  proof.observe({ ...row(0, 5), assigned: 97 }); // Directory read landed partway through the returns.
  assert.throws(() => proof.finish(), /Repeated/);
  proof.observe(row(5, 5));
  proof.observe(row(0, 10));
  proof.finish();
  const one = crossingProof(100);
  one.observe(row(1, 0, 1));
  one.observe(row(0, 10, 1));
  assert.throws(() => one.finish(), /Repeated/);
  for (const bad of [{ notified: 94 }, { tracked: 96 }, { players: 99 }, { moving: 94 },
    { lab: 4 }, { assigned: 94 }, { assigned: 96 }, { visitors: 6 }, { trips: 0 }]) {
    const drill = crossingProof(100);
    drill.observe(row(5, 5));
    assert.throws(() => drill.observe({ ...row(5, 5), ...bad }), /Crossing/);
  }
});

test("regression: a lost generator names its machine and a fixed code and cannot pass for a clean drain", async () => {
  const { generatorStatus } = await import("./phase-b.mjs");
  const run = "a".repeat(32);
  const row = { machine: 1, run, stopped: false, saturated: false, ended: false };
  assert.equal(generatorStatus(row, run, 1), false);
  row.stopped = true;
  for (const failure of ["restarted", "fenced", "lease", "delivery", "socket-close", "expired", "saturated",
    "socket-refused", "kick-stale", "kick-replaced", "kick-expired", "kick-revoked", "kick-flood", "kick-protocol", "kick-other"]) {
    row.failure = failure;
    for (const draining of [false, true])
      assert.throws(() => generatorStatus(row, run, 1, draining), { message: "Generator lost machine=1 code=" + failure });
  }
  row.failure = "internal detail";
  assert.throws(() => generatorStatus(row, run, 1), { message: "Generator lost machine=1 code=invalid" });
  assert.throws(() => generatorStatus(null, run, 1), /code=missing/);
  assert.throws(() => generatorStatus(row, run, 2), /code=identity/);
  // The last lease is retired without a replacement during an operator drain.
  row.failure = "reserve-refused";
  assert.throws(() => generatorStatus(row, run, 1, true), /code=reserve-refused/);
  Object.assign(row, { ended: true, online: 0, sequence: 4 });
  assert.equal(generatorStatus(row, run, 1, true), true);
  assert.throws(() => generatorStatus(row, run, 1), /code=reserve-refused/);
  row.failure = "drained";
  assert.throws(() => generatorStatus(row, run, 1), /code=drained/);
  assert.equal(generatorStatus(row, run, 1, true), true);
});

test("rule: failed calls use credit and a full ingress lane still permits bounded cleanup", () => {
  assert.throws(() => monitorBudget(15, 600), /ceiling/);
  const charge = monitorBudget(15, 510);
  for (let i = 0; i < 510; i++) charge();
  assert.throws(charge, /exhausted/);
  const count = requestBudget();
  count.take();
  assert.throws(() => count.pulse(1), /pulse ceiling/);
  count.set(258, 8);
  count.pulse(7);
  assert.throws(() => count.pulse(2), /pulse ceiling/);
  count.pulse(1);
  assert.throws(() => count.pulse(1), /pulse ceiling/);
  count.take();
  assert.throws(() => count.take(), /ceiling/);
  assert.throws(() => count.set(512), /ceiling/);
  for (let i = 0; i < 256; i++) count.take(true);
  assert.equal(count.calls(), 258);
  assert.throws(() => count.take(true), /ceiling/);
});

const protocol = "a".repeat(32), media = "b".repeat(32);
test("regression: the first grouped tick delayed twelve seconds cannot advance a machine twice", async t => {
  const { groupedTicks } = await import("./phase-b.mjs");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  const calls = [], failures = [];
  const receipt = (ordinal, at, machine = 0) => ({ run: protocol, machine, ordinal, at, stopped: false, saturated: false });
  const fire = (run, count, ordinal, signal) => {
    calls.push([ordinal, Date.now(), signal]);
    if (calls.length === 1) return new Promise(resolve => setTimeout(() => resolve([receipt(ordinal, Date.now())]), 12000));
    return Promise.resolve([receipt(ordinal, Date.now())]);
  };
  const ticks = groupedTicks(protocol, 1, 1, fire, e => failures.push(e));
  const first = ticks.next(() => true);
  t.mock.timers.tick(999);
  assert.equal(calls.length, 1);
  t.mock.timers.tick(1);
  assert.deepEqual(await first, [receipt(1, 11000)]);
  assert.equal(calls[0][2], calls[1][2]);
  assert.deepEqual(await ticks.next(() => true), [receipt(2, 11000)]);
  t.mock.timers.tick(2500);
  await ticks.finish();
  assert.equal(calls[0][2].aborted, true);
  t.mock.timers.tick(8500);
  assert.deepEqual(calls.map(r => r.slice(0, 2)), [[1, 10000], [1, 11000], [2, 11000]]);
  assert.deepEqual(failures, []);
  // The machine began the ordinal a second after the first send: the request was the slow leg.
  assert.deepEqual(ticks.copies, [{ ordinal: 1, machines: 1, sent: 10000, copyAfter: 1000,
    originalMs: null, copyMs: 0, winner: "copy", began: [1000] }]);
});

test("rule: tick copies cannot mask failures, bypass the ceiling, copy startup or extend a stalled machine's deadline", async t => {
  const { groupedTicks } = await import("./phase-b.mjs");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let calls = 0, problem;
  let until;
  const send = (run, machines, ordinal, signal, end) => { calls++; until = end; return new Promise(() => {}); };
  const drive = (fn = send, cap = 1) => groupedTicks(protocol, 1, cap, fn, e => { problem = e; });
  for (const active of [false, true]) {
    calls = 0;
    const ticks = drive(), task = ticks.next(() => active);
    assert.equal(until, active ? Date.now() + 3500 : undefined);
    t.mock.timers.tick(3499);
    assert.equal(calls, active ? 2 : 1);
    t.mock.timers.tick(1);
    await assert.rejects(task, /deadline/);
  }
  calls = 0;
  const capped = drive(send, 0).next(() => true);
  t.mock.timers.tick(1000);
  await assert.rejects(capped, /ceiling/);
  assert.equal(calls, 1);
  const refused = drive(async () => { throw new Error("refused"); });
  await assert.rejects(refused.next(() => true), /refused/);
  t.mock.timers.tick(1000);
  assert.equal(refused.copies.length, 0);
  const stale = drive(async () => [{ run: protocol, machine: 0, stale: true, ordinal: 1 }]);
  await assert.rejects(stale.next(() => true), /stale/);
  for (const late of [false, true]) {
    let reject, count = 0;
    const ticks = drive(async () => {
      if (++count === 1) return new Promise((_, fail) => { reject = fail; });
      if (!late) throw new Error("copy failed");
      return [{ run: protocol, machine: 0, ordinal: 1, stopped: false, saturated: false }];
    });
    const task = ticks.next(() => true);
    t.mock.timers.tick(1000);
    if (!late) await assert.rejects(task, /copy failed/);
    else {
      await task;
      reject(new Error("late refusal"));
      await assert.rejects(ticks.finish(), /late refusal/);
      assert.equal(problem.message, "late refusal");
    }
  }
});

test("contract: only the correct private key can operate its assigned lane", async t => {
  const reader = "r".repeat(43), operator = "o".repeat(43);
  const hash = key => createHash("sha256").update(key).digest("hex");
  const config = phaseBindings(protocol, media, hash(reader));
  assert.ok(!config.vars.OPERATOR_HASH && !config.services.some(s => s.binding === "GENERATORS"));
  const calls = [];
  const env = { ...config.vars, P_CONTROL: { getByName: () => ({
    command(run, op, at) { calls.push(at ? op + " " + at : op); return { run }; }
  }) } };
  async function request(key, op, run = protocol, data) {
    const req = new Request("https://private.invalid/protocol", { method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({ run, op, data }) });
    return (await controls.fetch(req, env)).status;
  }
  assert.equal(await request(reader, "status"), 200);
  assert.equal(await request(operator, "start"), 404);
  env.OPERATOR_HASH = hash(operator);
  assert.equal(await request(reader, "start"), 404);
  assert.equal(await request(operator, "start", media), 404);
  assert.equal(await request(operator, "start"), 200);
  assert.equal(await request(operator, "heartbeat", protocol, { at: 7 }), 200);
  assert.equal(calls.pop(), "heartbeat 7");
  const ticks = [];
  env.GENERATORS = { pulse(run, i, ordinal) { assert.equal(run, protocol); ticks.push([i, ordinal]); return { machine: i }; } };
  assert.equal(await request(reader, "tick", protocol, { machines: 2, ordinal: 1 }), 404);
  assert.equal(await request(operator, "tick", protocol, { machines: 8, ordinal: 1 }), 503);
  for (const ordinal of [0, -1, 1.5, undefined])
    assert.equal(await request(operator, "tick", protocol, { machines: 2, ordinal }), 503);
  // A voice step needs its number too. Without one the supervisor could not tell a copy from a new step.
  const steps = [];
  env.M_CONTROL = env.P_CONTROL;
  env.BROWSERS = { step(...args) { steps.push(args); return { until: 1, result: true }; } };
  const voice = async (key, data) => (await controls.fetch(new Request("https://private.invalid/media", { method: "POST",
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({ run: media, op: "audio", data }) }), env)).status;
  assert.equal(await voice(reader, { action: "renew", ordinal: 1 }), 404);
  for (const ordinal of [0, -1, 1.5, undefined]) assert.equal(await voice(operator, { action: "renew", ordinal }), 503);
  assert.equal(await voice(operator, { action: "replay", ordinal: 1 }), 503);
  assert.deepEqual(steps, []);
  assert.equal(await voice(operator, { action: "renew", config: { lagMs: 2 }, ordinal: 1 }), 200);
  assert.equal(await voice(reader, { action: "join", ordinal: 2 }), 404);
  assert.equal(await voice(operator, { action: "join", ordinal: 2 }), 200);
  assert.deepEqual(steps, [[media, "renew", { lagMs: 2 }, 1], [media, "join", undefined, 2]]);
  assert.equal(await request(operator, "tick", protocol, { machines: 2, ordinal: 1 }), 200);
  assert.deepEqual(ticks, [[0, 1], [1, 1]]);
  const homes = Array.from({ length: 32 }, (_, i) => ({ home: i + 1, seats: i < 2 ? 1 : 0 }));
  let renewalReason = "network", directoryCopies = 6, total = 2;
  env.MOVE = { command: ({ op }) => op === "socketCounts" ? { ok: true, homes, total } :
    { ok: true, owners: [{ active: 2 }], balancing: { repairs: 0 },
      health: { since: 5, commands: 3, slowest: 7, schedule: 0, effects: 0, alarms: 0, copies: directoryCopies,
        caught: 2, renewal: { at: 19, step: "extend", reason: renewalReason, remote: false, retryable: true, raw: "private" } } } };
  env.P_GUARD = { getByName: () => ({ alerts: () => ({}) }) };
  const gauges = { since: 22, confirm: 5700, confirmSlow: 1, confirmLast: 5300, confirmAt: 9050, confirmPending: 1100,
    gap: 1600, gapSlow: 1, gapLast: 1600, gapAt: 8000, alarmSets: 900, alarmEarlier: 3 };
  const outbound = { propsReads: 32, propsSends: 1 };
  const inbound = { fixtureView: 10, renew: 3, outsideEvents: 1, duelPose: 2, duelDelivery: 1,
    hubFrame: 0, hubProp: 0, reportIslandCpu: 0, inspectWatch: 0, rpc: 18, propsUpdate: 0,
    fixtureCounts: 0, stopFixtures: 0, fetch: 2, alarm: 1, messages: 92, closes: 0, errors: 0 };
  let exhausted, early = 1, broken = false, missing = false, uncounted = false, unviewed = false, blind = false, age = 0, changed = {};
  env.ROOMS = { getByName: name => ({ fixtureView(run) {
    const owner = Number(name.split(":")[1]);
    return { run, owner, at: Date.now() - (owner === 1 ? age : 0), partitioned: !broken, inspected: false, transitionMs: 7,
      inbound: { ...inbound, extra: "private" },
      gauges: { ...gauges, extra: "private" }, outbound: { ...outbound, extra: "private" },
      callbacks: blind ? undefined : { motionReady: owner - 1, propsFrame: 2 - owner, extra: "private" },
      used: missing ? null : { batches: 20 + owner, picks: 40 + owner, extra: "private" },
      rejections: owner === 1 ? { count: 1, recent: [], first: { method: "input", source: "reply", at: 29, name: "Error", message: "rpc canceled",
        remote: true, overloaded: false, disconnected: false, retryable: false, extra: "private" } } : null,
      movement: { refused: { count: 1, recent: [], first: { op: "renew", code: "recover", recover: false, at: 19, id: "private" } } },
      exhausted, motion: { failures: 1, tracked: 1, notified: 1, served: 4, since: 20 + owner,
        inputHedges: uncounted ? undefined : owner, viewHedges: unviewed ? undefined : owner + 2,
        controlHedges: owner + 4, topologyCopies: 9 - owner, ...changed,
        firstStage: "input", firstReason: "timeout", firstAt: owner === early ? 30 : 40, failureStage: owner === 1 ? "renew" : "view" },
      rows: [{ slot: owner - 1, outside: owner === 1, lab: owner === 2, visits: owner, body: true,
        movementOwner: owner === 1 ? 1 : null, poses: 4 + owner }] };
  } }) };
  const inspect = (bindings = env) => controls.fetch(new Request("https://private.invalid/protocol", { method: "POST",
    headers: { authorization: "Bearer " + reader, "content-type": "application/json" },
    body: JSON.stringify({ run: protocol, op: "inspect" }) }), bindings);
  const { counters } = (await (await inspect()).json()).result;
  assert.deepEqual([counters.assigned, counters.tracked, counters.owners, counters.stage], [2, 2, 1, "mixed"]);
  assert.deepEqual([counters.lab, counters.visitors, counters.trips, counters.minTrips, counters.maxTrips], [1, 2, 2, 1, 1]);
  assert.deepEqual(calls, ["status", "start", "status"]);
  // Regression: both sets of home timings were fast in series 60. The
  // inspection receipt could not tell which of the other two calls waited.
  let clock = 100;
  const stamp = t.mock.method(Date, "now", () => clock);
  const after = at => new Promise(resolve => setImmediate(() => { clock = at; resolve({}); }));
  const delayed = await inspect({ ...env, P_CONTROL: { getByName: () => ({ command: () => after(200) }) },
    P_GUARD: { getByName: () => ({ alerts: () => after(6100) }) } });
  stamp.mock.restore();
  assert.equal(delayed.status, 200);
  assert.deepEqual(JSON.parse(delayed.headers.get("x-inspection-timing"))[4], [200, 6100, 100]);
  assert.deepEqual(counters.faults[0], { home: 1, firstStage: "input", firstReason: "timeout", firstAt: 30, latest: "renew", count: 1,
    since: 21, rejections: { count: 1, recent: [], first: { method: "input", source: "reply", at: 29, name: "Error", message: "rpc canceled",
      remote: true, overloaded: false, disconnected: false, retryable: false } }, commandErrors: null,
    refusals: { count: 1, recent: [], first: { op: "renew", code: "recover", recover: false, at: 19 } } });
  assert.equal(counters.faults[1].since, 22);
  assert.equal(counters.faults[1].rejections, null);
  assert.equal(counters.directoryCaught, 2);
  assert.deepEqual(counters.renewal, { at: 19, step: "extend", reason: "network", remote: false, retryable: true });
  assert.deepEqual([counters.notified, counters.served, counters.poses, counters.homeStarted, counters.directoryStarted,
    counters.directorySlowest, counters.directoryCopies, counters.directoryFaults], [2, 8, 11, 22, 5, 7, 6, 0]);
  // regression: series 19's copied inputs were answered in time and counted nowhere in the record.
  // A copied view read is counted apart: it leaves no durable receipt to check it against.
  assert.deepEqual(counters.used, [{ home: 1, batches: 21, picks: 41, hedges: 1, viewHedges: 3, controlHedges: 5, topologyCopies: 8,
    motionReady: 0, propsFrame: 1, inbound, gauges, outbound, owners: [1] },
  { home: 2, batches: 22, picks: 42, hedges: 2, viewHedges: 4, controlHedges: 6, topologyCopies: 7, motionReady: 1, propsFrame: 0, inbound, gauges, outbound, owners: [] }]);
  assert.deepEqual([counters.hedges, counters.viewHedges], [3, 7]);
  exhausted = "picks";
  assert.equal((await (await inspect()).json()).result.counters.stage, "picks");
  env.ENVIRONMENT = "production";
  assert.equal(await request(operator, "start"), 404);
  assert.deepEqual(calls, ["status", "start", "status", "status"]);
  // The first fault is the earliest one, whatever its home number.
  env.ENVIRONMENT = config.vars.ENVIRONMENT;
  for (const label of ["depth", "deploy", "cpu", "transient", "reset", "network", "subrequests", "cancel", "never", "dispose",
    "timeout", "memory", "overload", "disconnect", "storage", "clone", "internal", "type", "range", "other", "private"]) {
    renewalReason = label;
    const { renewal } = (await (await inspect()).json()).result.counters;
    if (label === "private") assert.deepEqual(renewal, { invalid: true });
    else assert.equal(renewal.reason, label);
  }
  early = 2;
  assert.equal((await (await inspect()).json()).result.counters.faults[0].home, 2);
  // A refused inspection names the cross-check that refused it, and nothing else.
  missing = true;
  const incomplete = await inspect();
  assert.deepEqual([incomplete.status, incomplete.headers.get("x-refusal")], [503, "usage"]);
  missing = false;
  uncounted = true;
  const silent = await inspect();
  assert.deepEqual([silent.status, silent.headers.get("x-refusal")], [503, "stats"]);
  uncounted = false;
  unviewed = true;
  const unread = await inspect();
  assert.deepEqual([unread.status, unread.headers.get("x-refusal")], [503, "stats"]);
  unviewed = false;
  for (const key of ["controlHedges", "topologyCopies"]) {
    changed = { [key]: undefined };
    assert.equal((await inspect()).headers.get("x-refusal"), "stats");
  }
  changed = {};
  directoryCopies = undefined;
  assert.equal((await inspect()).headers.get("x-refusal"), "directory");
  directoryCopies = 6;
  // Age is named only when it is the one thing wrong. The operator may excuse a late answer for it.
  age = 3500;
  assert.equal((await inspect()).headers.get("x-refusal"), "aged");
  missing = true;
  assert.equal((await inspect()).headers.get("x-refusal"), "usage");
  missing = false;
  total = 3;
  assert.equal((await inspect()).headers.get("x-refusal"), "changed");
  total = 2;
  age = -3500;
  assert.equal((await inspect()).headers.get("x-refusal"), "home");
  age = 0;
  blind = true;
  const absent = await inspect();
  assert.deepEqual([absent.status, absent.headers.get("x-refusal")], [503, "stats"]);
  blind = false;
  delete inbound.messages;
  const missingMessageCount = await inspect();
  assert.deepEqual([missingMessageCount.status, missingMessageCount.headers.get("x-refusal")], [503, "stats"]);
  inbound.messages = 92;
  inbound.hubFrame = -1;
  const negative = await inspect();
  assert.deepEqual([negative.status, negative.headers.get("x-refusal")], [503, "stats"]);
  inbound.hubFrame = 0;
  delete gauges.confirmPending;
  assert.equal((await inspect()).headers.get("x-refusal"), "stats");
  gauges.confirmPending = 1100;
  outbound.propsReads = -1;
  assert.equal((await inspect()).headers.get("x-refusal"), "stats");
  outbound.propsReads = 32;
  broken = true;
  const refused = await inspect();
  assert.deepEqual([refused.status, refused.headers.get("x-refusal")], [503, "home"]);
  const [start, end, status, rows] = JSON.parse(refused.headers.get("x-inspection-timing"));
  assert.equal(status, 503);
  assert.equal(rows.length, 2);
  for (const [home, sent, at, received, confirm, gap, pending, last, ended] of rows) {
    assert.ok(home >= 1 && home <= 2 && start <= sent && sent <= at && at <= received && received <= end);
    assert.deepEqual([confirm, gap, pending, last, ended], [5700, 1600, 1100, 5300, 9050]);
  }
  env.ROOMS = { getByName: () => ({ fixtureView() { throw new Error("simulated internal detail"); } }) };
  const unlabelled = await inspect();
  assert.deepEqual([unlabelled.status, unlabelled.headers.get("x-refusal")], [503, null]);
  const failed = JSON.parse(unlabelled.headers.get("x-inspection-timing"))[3];
  assert.ok(failed.length > 0 && failed.every(row => row[2] === null && row[3] >= row[1]));
  // A final live inspection sees no occupied homes after a stop. Distinguish
  // a previously unanswered confirmation from a clean sample on a new home.
  let fenced = false, stale = false, visits = 0;
  env.ROOMS = { getByName: name => ({ fixtureCounts(run) {
    visits++;
    assert.equal(name, "island:2");
    return { run: stale ? media : run, fenced, gauges: { ...gauges, raw: "private" },
      outbound: { ...outbound, raw: "private" }, players: 0, sockets: 0 };
  } }) };
  assert.equal(await request(operator, "finalTimings", protocol, [2]), 404);
  for (const homes of [[], [0], [33], [2, 2], [2, 3, 4, 5, 6], ["2"]])
    assert.equal(await request(reader, "finalTimings", protocol, homes), 503);
  assert.equal(visits, 0);
  const final = async () => (await (await controls.fetch(new Request("https://private.invalid/protocol", {
    method: "POST", headers: { authorization: "Bearer " + reader, "content-type": "application/json" },
    body: JSON.stringify({ run: protocol, op: "finalTimings", data: [2] }) }), env)).json()).result;
  assert.deepEqual(await final(), [null]);
  fenced = stale = true;
  assert.deepEqual(await final(), [null]);
  stale = false;
  assert.deepEqual(await final(), [{ home: 2, gauges, outbound }]);
  assert.equal(visits, 3);
});

test("rule: live observations require paired guards, a reviewed ledger and measured placement", async t => {
  const now = 10000, start = now - 2000;
  t.mock.method(Date, "now", () => now);
  const spec = { receivers: 4, radius: 5, layout: "packed", players: 16 };
  const gauges = { since: 22, confirm: 5700, confirmSlow: 1, confirmLast: 5300, confirmAt: 9050, confirmPending: 1100,
    gap: 1600, gapSlow: 1, gapLast: 1600, gapAt: 8000, alarmSets: 900, alarmEarlier: 3 };
  const outbound = { propsReads: 32, propsSends: 1 };
  const observed = { players: 16, homes: 1, owners: 1, outside: 16, moving: 16, inner: 14, outer: 2,
    inspect: false, duplicates: 0, excess: 0, failures: 0, hedges: 2, viewHedges: 1, repairs: 0, assigned: 16, tracked: 16, stage: "none",
    used: [{ home: 1, batches: 10, picks: 20, hedges: 2, viewHedges: 1, controlHedges: 0, topologyCopies: 0, motionReady: 0, propsFrame: 0, gauges, outbound, owners: [1] }],
    notified: 16, served: 0, poses: 16, homeStarted: 1, directoryStarted: 1, directorySlowest: 0, directoryCopies: 0, directoryFaults: 0 };
  const inventory = { sessions: 6, tracks: 8, unknown: 0 };
  const side = (run, counters) => ({ run, at: now, counters,
    state: { plan: { run }, reason: null, heartbeatUntil: now + 1000, actual: { micros: 1 },
      reserved: { micros: 1 }, monitor: { samples: 1, at: start }, since: counters.players ? 1 : 2 },
    guard: { run, until: now + 1000, attempts: 0, cleanupPending: false, lastCostMs: start, since: counters.players ? 3 : 4 } });
  const p = side(protocol, observed), m = side(media, inventory);
  let walking = true;
  const link = { protocol, media, setLimit: (...ceilings) => assert.deepEqual(ceilings, [1000, 20, 210]), requests: () => 8,
    p: { inspect() { if (walking) observed.poses += 16; return p; } },
    m: { inspect: () => m, browser: { step: (_, action) => ({ result: action === "begin" || action === "prime" ||
      { ...inventory, rtpBytes: 654, concealed: 0, lost: 0, buffered: 990 } }) } }, probe: () => ({ authenticatedMachines: 2, controlKey: true }) };
  const profile = { budget: { maximum: { workerRequests: 1000, mediaBytes: 800 }, pulses: 20, repeats: 210 }, protocol: { plan: { run: protocol, machines: 1,
    startBefore: now + 10000 }, config: { x: 0, z: 0, arrivalMs: 0 } },
    media: { plan: { run: media, players: 4, machines: 2, startBefore: now + 10000 }, config: { media: { scenario: "phase-b" } } }, tree: "e".repeat(40), operator: "fixture",
    evidence: { isolated: true, shadowWriteBindings: 0, priorReceipt: "offline", reviewedReserve: "test" } };
  const review = { reviewer: "fixture2", digest: reviewDigest(spec, profile, new URL(import.meta.url)) };
  // Each answers the harness's own probe, from its page and its sound.
  const browser = (href, sound = "running") => ({ send: async (_, { expression }) => ({ result: { result: { value:
    await Function("location", "AudioContext", "return " + expression)({ href }, class {
      state = sound; sampleRate = 48000; currentTime = 1; async resume() {} async close() {} }) } } }) });
  const browsers = Array.from({ length: 4 }, () => browser("about:blank"));
  const host = liveHost(link, profile, review, () => {}, browsers);
  await assert.rejects(host.verify(spec, new URL("./phase-live.mjs", import.meta.url)), /Unreviewed/);
  let alarm = 42, idle = true, wrong = false;
  for (const [peer, lane] of [[link.p, profile.protocol], [link.m, profile.media]]) {
    peer.admission = (machines, challenge) => {
      assert.equal(machines, lane.plan.machines);
      const get = name => ({ name, challenge, run: lane.plan.run, at: now, empty: true,
        alarm: name === "guard" ? alarm : null, state: "ready", media: lane.config.media && { ...lane.config.media, players: 4 },
        plan: wrong && peer === link.m ? { ...lane.plan, machines: 1 } : lane.plan });
      return { campaign: get("campaign"), watch: get("guard"), idle };
    };
  }
  const verify = () => host.verify(spec, new URL(import.meta.url));
  await assert.rejects(verify(), /Unverified admission/);
  alarm = null;
  idle = false;
  await assert.rejects(verify(), /Previous machine/);
  idle = true;
  wrong = true;
  await assert.rejects(verify(), /Wrong deployed/);
  wrong = false;
  // Nothing is reserved until every receiver has a running, unused browser
  // whose sound starts. Series 49 lost that three minutes after preparation.
  const last = browsers.pop();
  await assert.rejects(verify(), /Unprepared browsers/);
  for (const bad of [browsers[0], browser("http://127.0.0.1:1024/used/"), browser("about:blank", "suspended"), { send: async () => { throw new Error("Chrome is gone"); } }]) {
    browsers[3] = bad;
    await assert.rejects(verify(), /Unprepared browsers/);
  }
  browsers[3] = last;
  await verify();
  let complete = false;
  const preparing = async (sessions, tracks, unknown = 0, rows = []) => {
    Object.assign(inventory, { sessions, tracks, unknown });
    const { hazards, placement } = await host.window(protocol, start, now - 5, rows, false, true);
    assert.deepEqual([placement.ready, placement.streaming], [false, complete]);
    return [hazards.unauthorizedMedia, hazards.leftoverResources];
  };
  const beforeJoin = p.counters;
  p.counters = { ...observed, players: 0, moving: 0, outside: 0, inner: 0, outer: 0, tracked: 0, assigned: 0, notified: 0 };
  assert.deepEqual(await preparing(0, 0), [0, 0]);
  assert.deepEqual(await preparing(2, 2), [1, 1]);
  await host.media.browser.step(media, "begin");
  assert.deepEqual(await preparing(2, 2), [0, 0]);
  const original = link.m.browser.step;
  for (const [joined, late] of [[2, 2], [4, 1], [4, 0]]) {
    complete = joined === 4 && !late;
    link.m.browser.step = () => ({ result: { joined, late } });
    await host.media.browser.step(media, "join");
    assert.deepEqual(await preparing(joined + 2, 2 * joined), [0, 0]);
    assert.deepEqual(await preparing(joined + 1, 2 * joined), [1, 1]);
    assert.deepEqual(await preparing(joined + 2, 2 * joined + 1), [1, 1]);
    assert.deepEqual(await preparing(joined + 2, 2 * joined, 1), [1, 1]);
  }
  assert.deepEqual(await preparing(6, 8, 0, [{ frames: 0, opened: 0 }]), [0, 1]);
  p.counters = beforeJoin;
  assert.deepEqual(await preparing(6, 8), [0, 1]);
  link.m.browser.step = original;
  assert.equal((await host.media.browser.step(media, "prime")).result, true);
  await host.media.browser.step(media, "sample");
  const step = link.m.browser.step;
  let concealed = 8191;
  link.m.browser.step = () => ({ result: { ...step(media, "sample").result, concealed } });
  assert.equal((await host.media.browser.step(media, "sample")).result.concealed, concealed++);
  await assert.rejects(host.media.browser.step(media, "sample"), /Voice sample rejected concealed/);
  link.m.browser.step = () => null;
  await assert.rejects(host.media.browser.step(media, "sample"), /Missing media sample receipt/);
  for (const key of ["concealed", "lost", "buffered"]) {
    const { result } = step(media, "sample");
    delete result[key];
    link.m.browser.step = () => ({ result });
    await assert.rejects(host.media.browser.step(media, "sample"), /Missing media sample receipt/);
  }
  // A refused renewal used to lose its cause. Never echo a remote error or accept a mixed reply.
  for (const failure of ["issue", "room-refused", "media", "browser-closed"]) {
    link.m.browser.step = () => ({ failure: "renew-" + failure });
    await assert.rejects(host.media.browser.step(media, "renew"), { message: "Voice renewal rejected " + failure });
  }
  for (const failure of ["renew-private", "renew-issue\n", ["renew-issue"], null]) {
    link.m.browser.step = () => ({ failure, result: true, until: now + 1000 });
    await assert.rejects(host.media.browser.step(media, "renew"), { message: "Media lease rejected during renew" });
  }
  link.m.browser.step = () => ({ failure: "missing" });
  await assert.rejects(host.media.browser.step(media, "sample"), /Voice sample rejected missing/);
  for (const label of ["concealed", "missing-gap-one", "missing-mixed-some", "missing-recent-all", "missing-late-one"]) {
    link.m.browser.step = () => ({ failure: label });
    await assert.rejects(host.media.browser.step(media, "sample"), { message: "Voice sample rejected " + label });
  }
  for (const failure of ["missing-private-all", "missing-gap-one\n", ["missing-gap-one"]]) {
    link.m.browser.step = () => ({ failure });
    await assert.rejects(host.media.browser.step(media, "sample"), { message: "Missing media sample receipt" });
  }
  for (const band of ["near", "publisher", "other", "mixed", "private"]) {
    link.m.browser.step = () => ({ failure: "wrong-" + band });
    await assert.rejects(host.media.browser.step(media, "sample"), { message: band === "private" ?
      "Missing media sample receipt" : "Voice sample rejected wrong-" + band });
  }
  link.m.browser.step = step;
  inventory.tracks--;
  await assert.rejects(host.media.browser.step(media, "sample"), /Media inventory changed/);
  inventory.tracks++;
  const sample = () => host.window(protocol, start, now - 5, [{ opened: 16, frames: 12 }], true);
  // The packed group can be in place before either home serves a single view.
  assert.equal((await host.window(protocol, start, now - 5, [], false)).placement.ready, false);
  observed.served = 1;
  // The first wake is one millisecond early. The same snapshots must
  // survive a second clock read without fabricating a later end time.
  const clock = Date.now.mock;
  let wakes = 0;
  p.at = now + 2;
  clock.mockImplementation(() => now + Math.min(2, wakes++));
  assert.equal((await sample()).end, p.at);
  assert.equal(wakes, 3);
  clock.mockImplementation(() => now);
  p.at = now + 251;
  await assert.rejects(sample(), /observation deadline/);
  p.at = now + 2;
  await assert.rejects(host.window(protocol, now - 4999, now - 5, [], false), /observation deadline/);
  clock.mockImplementationOnce(() => now);
  clock.mockImplementationOnce(() => now - 1);
  await assert.rejects(sample(), /clock unstable/);
  p.at = now;
  const report = await sample();
  assert.deepEqual(report.placement.used, observed.used);
  walking = false;
  const saved = observed.used;
  for (const bad of [undefined, [], [{ home: 1, batches: -1, picks: 20 }], [{ home: 1, batches: 2 }],
    ...[{ hedges: undefined }, { owners: undefined }, { owners: [65] }, { hedges: 1 }, { viewHedges: undefined },
      { viewHedges: 2 }, { controlHedges: undefined }, { topologyCopies: undefined }, { motionReady: undefined }, { propsFrame: -1 },
      { gauges: { ...gauges, confirmLast: -1 } }, { outbound: {} }].map(change => [{ ...saved[0], ...change }])]) {
    observed.used = bad;
    await assert.rejects(sample(), /motion usage/);
  }
  observed.homes = 2;
  observed.used = [saved[0], saved[0]];
  await assert.rejects(sample(), /motion usage/);
  observed.homes = 1;
  observed.used = saved;
  delete observed.hedges;
  await assert.rejects(sample(), /live counters/);
  observed.hedges = 2;
  delete observed.viewHedges;
  await assert.rejects(sample(), /live counters/);
  observed.viewHedges = 1;
  delete observed.directoryCopies;
  await assert.rejects(sample(), /live counters/);
  observed.directoryCopies = 0;
  walking = true;
  assert.deepEqual(report.readings.map(r => r.observed), [{ upgrades: 16, received: 12 },
    { mediaBytes: 654 }, { workerRequests: 8 }]);
  // regression: one pose accepted long ago kept every player "moving". A hold whose
  // homes accept none between two windows has stalled, whatever its layout shows.
  walking = false;
  await assert.rejects(sample(), error => error.message === "Movement stalled poses=" + observed.poses + " was=" + observed.poses);
  observed.poses -= 5;
  await assert.rejects(sample(), error => error.message === "Movement stalled poses=" + observed.poses + " was=" + (observed.poses + 5));
  // A hazard in the same window reaches the campaign's decision instead.
  observed.directoryFaults++;
  assert.equal((await sample()).hazards.overloadErrors, 1);
  observed.directoryFaults--;
  // An approach is not yet a hold.
  assert.equal((await host.window(protocol, start, now - 5, [{ opened: 16, frames: 12 }], false)).placement.ready, true);
  walking = true;
  // A restarted controller or guard has lost nothing. The window only says when each one started.
  p.state.since = m.guard.since = 9;
  const { controllerStarted, guardStarted } = (await sample()).placement;
  assert.deepEqual([controllerStarted, guardStarted], [[9, 2], [3, 9]]);
  // A restarted home or directory reports clean counters. Refuse the hold window.
  observed.homeStarted++;
  await assert.rejects(sample(), /Restarted home during hold/);
  observed.homeStarted--;
  observed.directoryStarted++;
  await assert.rejects(sample(), /Restarted directory during hold/);
  observed.directoryStarted--;
  // A failure the directory guarded is still a hazard.
  observed.directoryFaults++;
  assert.equal((await sample()).hazards.overloadErrors, 1);
  observed.directoryFaults--;
  observed.duplicates++;
  assert.equal((await sample()).hazards.duplicateOwners, 1);
  observed.duplicates--;
  observed.inner = 2;
  observed.outer = 14;
  const approach = await host.window(protocol, start, now - 5, [{ opened: 16, frames: 12 }], false);
  assert.equal(approach.placement.ready, false);
  assert.equal(approach.placement.layout, null);
  await assert.rejects(sample(), /Unobserved layout packed players=16 outside=16 moving=16 inner=2 outer=14/);
  observed.inner = 13;
  observed.outer = 2;
  observed.moving = 15;
  await assert.rejects(sample(), /moving=15 inner=13 outer=2/);
  Object.assign(observed, { inner: 0, outer: 0, moving: 0, owners: 0, failures: 1, stage: "renew" });
  // A hazard must reach the watchdog even when the same window loses the layout.
  const failed = await sample();
  assert.equal(failed.hazards.overloadErrors, 1);
  assert.equal(failed.placement.layout, null);
  assert.equal(failed.placement.ready, false);
  assert.deepEqual([failed.placement.owners, failed.placement.assigned, failed.placement.tracked,
    failed.placement.stage, failed.placement.streaming], [0, 16, 16, "renew", true]);
  // The operator keeps about 155 characters. Cause, home, age and counts come first.
  observed.faults = [{ home: 12, firstStage: "view", firstReason: "network", firstAt: now - 4000 }];
  observed.renewal = { step: "extend", reason: "transient", at: 19, remote: true, retryable: false };
  observed.faults[0].since = 5;
  observed.faults[0].rejections = { count: 1, first: { method: "input", source: "reply", at: 29 }, recent: [] };
  const fault = await sample();
  const record = JSON.parse(JSON.stringify({ placement: fault.placement, faults: fault.placement.faults }));
  assert.deepEqual(record.placement.renewal, observed.renewal);
  assert.deepEqual(record.faults, observed.faults);
  assert.equal(fault.hazards.overloadErrors, 1);
  assert.ok(stopLine("stop", "overloadErrors", fault.placement).slice(0, 155).startsWith(
    "Campaign stop overloadErrors first=view/network home=12 age=4000 stage=renew failures=1 hedges=2 viewHedges=1 repairs=0"));
  delete observed.faults;
  observed.failures = 0;
  observed.stage = "none";
  observed.directoryFaults++;
  assert.equal((await sample()).hazards.overloadErrors, 1);
  observed.directoryFaults--;
  await assert.rejects(sample(), /owners=0 active=16 tracked=16 stage=none streaming=true/);
  Object.assign(observed, { inner: 14, outer: 2, moving: 16, owners: 1, failures: 0, stage: "none" });
  for (const [from, key] of [[p.guard, "since"], [m.state, "since"], [inventory, "sessions"]]) {
    const value = from[key];
    delete from[key];
    await assert.rejects(sample(), /counters/);
    if (key === "since") from[key] = value;
  }
  m.guard.lastCostMs--;
  await assert.rejects(sample(), /Stale media guard timestamp \(-1 ms\)/);
  m.guard.lastCostMs++;
  p.state.monitor.at++;
  await assert.rejects(sample(), /Stale protocol monitor timestamp \(1 ms\)/);
  p.state.monitor.at--;
  m.state.reason = "emergency";
  // Only one of the supervisor's own names may follow.
  for (const [cause, named] of [...["page", "step", "room", "lapse", "alarm", "wake", "fence", "drain"].map(name => [name, " by " + name]),
    ["private detail", ""], [undefined, ""]]) {
    m.state.stoppedBy = cause;
    await assert.rejects(sample(), { message: "Stale media controller stopped" + named });
  }
  m.state.reason = null;
  p.guard.until = now;
  await assert.rejects(sample(), /Stale protocol guard expiry \(0 ms\)/);
});

test("regression: a hazard stop names the first fault's home and age, and a fault only the directory saw", () => {
  const placement = { at: 9000, stage: "renew", failures: 3, hedges: 2, viewHedges: 1, repairs: 1, directoryFaults: 0, directorySlowest: 40, notified: 16,
    faults: [{ home: 12, firstStage: "view", firstReason: "network", firstAt: 5000, latest: "renew", count: 3 }] };
  // The operator keeps about 155 characters.
  assert.equal(stopLine("stop", "overloadErrors", placement).slice(0, 155), "Campaign stop overloadErrors first=view/network home=12 age=4000 " +
    "stage=renew failures=3 hedges=2 viewHedges=1 repairs=1 directory=0 slowest=40 notified=16");
  // Series 17 ended on this line with no home, no age and no way to tell a directory fault from a home's.
  assert.equal(stopLine("stop", "overloadErrors", { ...placement, stage: "none", failures: 0, repairs: 0, directoryFaults: 2, faults: [] }),
    "Campaign stop overloadErrors first=none/none stage=none failures=0 hedges=2 viewHedges=1 repairs=0 directory=2 slowest=40 notified=16");
  assert.equal(stopLine("stop", "duplicateOwners", placement), "Campaign stop duplicateOwners");
  assert.equal(stopLine("drain", "cost-delivery"), "Campaign drain cost-delivery");
});

test("regression: project both limits per home from the first minute, including approach costs", async () => {
  const { motionAllowance, holdDeadline } = await import("./phase-b.mjs");
  const sample = (at, batches, picks) => ({ at, used: [
    { home: 1, batches: 8, picks: 16 }, { home: 2, batches, picks }
  ] });
  const check = () => motionAllowance({ homes: 2, batches: 17152, picks: 81664 });
  const report = check();
  report(sample(1000, 52, 64), 901000);
  report(sample(60999, 1140, 5440), 901000);
  report(sample(61000, 1192, 5504), 901000);
  assert.throws(() => report(sample(63000, 1191, 5504), 901000), /Invalid motion batches home=2/);
  for (const [batches, picks, reason] of [[1252, 5504, "batches"], [1192, 5584, "picks"]]) {
    const observe = check();
    observe(sample(1000, 52, 64), 901000);
    assert.throws(() => observe(sample(61000, batches, picks), 901000),
      new RegExp("Motion allowance " + reason + " home=2 used="));
  }
  assert.equal(holdDeadline(94000, 900000, 1020000), 994000);
  assert.throws(() => holdDeadline(95000, 900000, 1020000), /Hold cannot finish/);
});

test("contract: a series review binds the ordered ledger, case expiry and permitted prefix", t => {
  const dir = mkdtempSync(join(tmpdir(), "phase-review-")), ledger = join(dir, "ledger");
  t.after(() => rmSync(dir, { recursive: true }));
  const side = i => ({ plan: { run: i.toString(16).padStart(32, "0"), opens: 0, startBefore: 45000, deadline: 1020000 } });
  const rows = Array.from({ length: 19 }, (_, i) => ({
    spec: { id: "case-" + i, minutes: 15 }, before: i, peak: i + 1,
    profile: { tree: "x", operator: "fixture", protocol: side(2 * i), media: side(2 * i + 1), budget: { maximum: {} } }
  }));
  const series = { tree: "x", operator: "fixture", from: 1, until: 1300000, setup: {}, rows };
  const review = { reviewer: "other", decision: "approve", through: 2, digest: seriesDigest(series) };
  const get = (n, opens = 10) => authorizeCase(series, review, rows[n].spec, ledger, opens);
  const first = JSON.stringify({ kind: "setup", usage: {} }) + "\n";
  writeFileSync(ledger, first);
  assert.equal(get(0).profile.protocol.plan.deadline, 1020010);
  assert.throws(() => get(0, 100001), /billing/);
  assert.throws(() => get(1), /ledger/);
  const run = rows[0].profile.protocol.plan.run;
  const next = first + JSON.stringify({ kind: "reserve", run, maximum: {}, peak: 1 }) + "\n";
  writeFileSync(ledger, next);
  assert.throws(() => get(1), /ledger/);
  writeFileSync(ledger, next + JSON.stringify({ kind: "settle", run, usage: {} }) + "\n");
  assert.equal(get(1).profile.media.plan.run, side(3).plan.run);
  assert.throws(() => get(2), /prefix/);
  rows[1].peak++;
  assert.throws(() => get(1), /approved/);
  series.policy = "reviewed48";
  rows[0].before = 25000000;
  rows[0].peak = 26000000;
  rows[0].profile.budget.policy = series.policy;
  for (const side of ["protocol", "media"]) rows[0].profile[side].plan.limit = { micros: 48000000 };
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /ledger/);
  writeFileSync(ledger, JSON.stringify({ kind: "setup", usage: {}, policy: series.policy }) + "\n");
  assert.equal(get(0).profile.budget.policy, series.policy);
  rows[0].peak = 54000000;
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /threshold/);
  series.policy = rows[0].profile.budget.policy = "reviewed60";
  writeFileSync(ledger, JSON.stringify({ kind: "setup", usage: {}, policy: series.policy }) + "\n");
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /private plan/);
  for (const side of ["protocol", "media"]) rows[0].profile[side].plan.limit.micros = 60000000;
  assert.throws(() => get(0), /approved/);
  review.digest = seriesDigest(series);
  assert.equal(get(0).profile.budget.policy, series.policy);
  rows[0].before = 53000000;
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /threshold/);
  series.policy = rows[0].profile.budget.policy = "reviewed60-two-blocks";
  writeFileSync(ledger, JSON.stringify({ kind: "setup", usage: {}, policy: series.policy }) + "\n");
  assert.throws(() => get(0), /approved/);
  review.digest = seriesDigest(series);
  assert.equal(get(0).profile.budget.policy, series.policy);
  rows[0].before = 54000000;
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /threshold/);
  series.policy = rows[0].profile.budget.policy = "prepaid200";
  writeFileSync(ledger, JSON.stringify({ kind: "setup", usage: {}, policy: series.policy }) + "\n");
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /private plan/);
  for (const side of ["protocol", "media"]) rows[0].profile[side].plan.limit.micros = 200000000;
  rows[0].peak = 199999999;
  review.digest = seriesDigest(series);
  assert.equal(get(0).profile.budget.policy, series.policy);
  rows[0].peak++;
  review.digest = seriesDigest(series);
  assert.throws(() => get(0), /threshold/);
});

test("regression: a refusal's fixed label reaches the operator and nothing else from the header does", async t => {
  const { connect } = await import("./phase-live.mjs");
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let label;
  globalThis.fetch = async () => new Response("", { status: 503, headers: label ? { "x-refusal": label } : {} });
  const link = connect({ port: 1024, protocol: "a".repeat(32), media: "b".repeat(32), reader: "r".repeat(43),
    machines: ["m".repeat(43)] });
  const message = () => link.p.inspect().then(() => null, e => e.message);
  label = "home";
  assert.equal(await message(), "Private operation failed inspect (503 home)");
  label = "simulated internal detail";
  assert.equal(await message(), "Private operation failed inspect (503)");
  label = "";
  assert.equal(await message(), "Private operation failed inspect (503)");
});

test("regression: a timed out protocol read keeps one timing receipt without supplying a window", async t => {
  const { connect } = await import("./phase-live.mjs");
  const bridge = (await import("../worker/src/phase-loopback.js")).default;
  const reader = "r".repeat(43);
  const link = connect({ port: 1024, protocol, media, reader, machines: ["m".repeat(43)] });
  let key, finish, delivery, observer;
  const ctx = { waitUntil(task) { observer = task; } };
  const env = { CONTROL: { fetch(request) {
    assert.ok(!request.headers.has("x-inspection-key"));
    return new Promise(resolve => { finish = resolve; });
  } } };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const request = new Request(url, init);
    if (url.endsWith("/inspection")) return bridge.fetch(request, env, ctx);
    key = request.headers.get("x-inspection-key");
    delivery = bridge.fetch(request, env, ctx);
    throw new Error("client timeout");
  });
  await assert.rejects(link.p.inspect(), /client timeout/);
  // The first local lookup can beat the late response. Keep the key alive.
  assert.equal(await link.inspectionReceipt(), null);
  finish(new Response(null, { status: 503, headers: { "x-refusal": "aged",
    "x-inspection-timing": "[100,6100,503,[[2,110,120,6090,5900,42,1500,5100,6000]],[122,null,6100],[0,5,0,1,0]]" } }));
  await Promise.all([delivery, observer]);
  const read = (nonce, token) => bridge.fetch(new Request("http://127.0.0.1:1024/inspection", {
    method: "POST", headers: { authorization: "Bearer " + token, "x-inspection-key": nonce }
  }), env, ctx);
  assert.equal((await read("a".repeat(36), reader)).status, 404);
  assert.equal((await read(key, "wrong")).status, 404);
  assert.deepEqual(await link.inspectionReceipt(), { start: 100, end: 6100, status: 503, refusal: "aged",
    finished: { controller: 122, guard: null, placement: 6100 }, again: { controller: 0, guard: 5, directory: 0, home: 1, machine: 0 },
    homes: [{ home: 2, sent: 110, at: 120, received: 6090, confirm: 5900, gap: 42, confirmPending: 1500, confirmLast: 5100, confirmAt: 6000 }] });
  assert.equal(await link.inspectionReceipt(), null);
  assert.equal((await read(key, reader)).status, 404);
  assert.equal(link.requests(), 1);
  // An inspection, its copy and the shutdown probe each leave one. None replaces another.
  const nonces = ["a", "b", "c"].map(c => c.repeat(36));
  for (const nonce of nonces) {
    const asked = bridge.fetch(new Request("http://127.0.0.1:1024/protocol", { method: "POST",
      headers: { authorization: "Bearer " + reader, "x-inspection-key": nonce } }), env, ctx);
    finish(new Response(null, { status: 503, headers: { "x-inspection-timing": "[1,2,503,[]]" } }));
    await Promise.all([asked, observer]);
  }
  for (const nonce of nonces) assert.equal((await read(nonce, reader)).status, 200);
});

// Every request stays unanswered until the test replies or its caller gives up.
async function operator(t) {
  const { connect } = await import("./phase-live.mjs");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10000 });
  const sends = [];
  t.mock.method(globalThis, "fetch", (url, init) => new Promise((resolve, reject) => {
    const { run, op } = init.body ? JSON.parse(init.body) : {};
    const reply = (body, status = 200, headers) => resolve(Response.json(body, { status, headers }));
    sends.push({ url, body: init.body, key: init.headers["x-inspection-key"], reply,
      answer: (result, key = run) => reply({ run: key, op, result }) });
    init.signal.addEventListener("abort", () => reject(init.signal.reason));
  }));
  const state = { plan: { run: protocol }, reason: null, phase: "hold" };
  const guard = { run: protocol, attempts: 0, cleanupPending: false };
  const step = result => ({ until: 30000, result });
  const good = { status: state, heartbeat: state, observe: true, alerts: { ...guard, run: media },
    inspect: { run: protocol, state, guard }, get watch() { return { until: Date.now() + 14000 }; },
    renew: step(true), sample: step({ matching: 2 }), rotate: step(1), quiet: step(0) };
  return { sends, good, tick: ms => t.mock.timers.tick(ms), settle: () => new Promise(resolve => setImmediate(resolve)),
    open(minutes = 1) {
      const link = connect({ port: 1024, protocol, media, reader: "r".repeat(43), operator: "o".repeat(43), machines: ["m".repeat(43)] });
      link.asks.open(minutes);
      return { link, asks: link.asks, calls: {
        status: () => link.p.controller.command(protocol, "status"),
        alerts: () => link.m.guard.alerts(media),
        inspect: () => link.p.inspect(),
        observe: (at = 9000) => link.p.controller.observe({ run: protocol, at }),
        heartbeat: (at = 9000) => link.p.controller.command(protocol, "heartbeat", { at }),
        watch: () => link.clients[0].watch(),
        renew: () => link.m.browser.step(media, "renew", { lagMs: 1 }),
        sample: () => link.m.browser.step(media, "sample"),
        rotate: () => link.m.browser.step(media, "rotate"),
        quiet: () => link.m.browser.step(media, "quiet")
      } };
    } };
}

// How long the operator waits for each kind of call, and what its record says about where it went.
const voiced = ["renew", "sample", "rotate", "quiet"];
const span = op => voiced.includes(op) ? 9500 : op === "watch" ? 2000 : 3500;
const pause = op => op === "renew" ? 2000 : 1000;
const send = (request, op, reply) => op === "watch" ? request.reply(reply) : request.answer(reply);

test("regression: series 40's stalled heartbeat, and any other repeatable call in the hold, is answered by one identical copy", async t => {
  const { open, sends, good, tick } = await operator(t), { link, asks, calls } = open();
  for (const op of Object.keys(calls)) {
    const sent = Date.now(), before = link.requests(), answer = calls[op]();
    tick(pause(op) - 1);
    assert.equal(sends.length, 1);
    tick(1);
    const [first, copy] = sends.splice(0);
    assert.deepEqual([copy.url, copy.body], [first.url, first.body]);
    // Each inspection keeps its own timing receipt.
    assert.ok(op === "inspect" ? first.key && copy.key && copy.key !== first.key : !first.key && !copy.key);
    tick(120);
    send(copy, op, good[op]);
    assert.deepEqual(await answer, good[op]);
    tick(span(op) - pause(op) - 120);
    await asks.finish();
    const ordinal = voiced.indexOf(op) + 1;
    assert.deepEqual(asks.copies.at(-1), { op, lane: ordinal || op === "alerts" || op === "watch" ? "media" : "protocol",
      ...(ordinal && { ordinal }), ...(op === "watch" && { machine: 0 }),
      sent, copyAfter: pause(op), originalMs: null, copyMs: 120, winner: "copy" });
    if (ordinal) assert.equal(JSON.parse(first.body).data.ordinal, ordinal);
    assert.equal(link.requests() - before, 2);
  }
  assert.equal(asks.copies.length, 10);
  // Both sends unanswered end each call where its one send always did.
  for (const op of ["watch", "renew"]) {
    const { asks, calls } = open(), answer = calls[op]();
    let done = false;
    answer.catch(() => { done = true; });
    tick(span(op) - 1);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual([done, sends.splice(0).length], [false, 2]);
    tick(1);
    await assert.rejects(answer, new RegExp("No reply " + op));
    assert.equal(asks.copies.length, 1);
  }
});

test("rule: a copied operator call keeps its deadline, its ceiling and any refusal, and never outlasts the hold", async t => {
  const { open, sends, good, tick, settle } = await operator(t), { link, asks, calls } = open(2);
  let answer;
  // Startup, approach and cleanup ask once. So does a call that the end of the hold overtakes.
  for (const overtaken of [false, true]) {
    if (!overtaken) asks.close();
    answer = calls.heartbeat();
    if (overtaken) asks.close();
    tick(3000);
    assert.equal(sends.length, 1);
    sends.pop().answer("slow");
    assert.equal(await answer, "slow");
    asks.open(2);
  }
  // A step that starts, primes or ends the calls is asked once even in the hold.
  for (const action of ["begin", "join", "prime", "drain"]) {
    answer = link.m.browser.step(media, action);
    tick(9000);
    assert.equal(sends.length, 1);
    sends.pop().answer(action);
    assert.equal(await answer, action);
  }
  // Two silent sends still end 3.5 seconds after the first, and both leave a receipt to collect.
  answer = calls.inspect();
  tick(3499);
  const keys = sends.splice(0).map(r => r.key);
  assert.equal(keys.length, 2);
  tick(1);
  await assert.rejects(answer, /No reply inspect/);
  for (const [early, key] of [[true, keys[1]], [false, keys[0]]]) {
    const receipt = link.inspectionReceipt();
    if (early) {
      sends.pop().reply(null, 404);
      await settle();
    }
    assert.equal(sends.at(-1).key, key);
    sends.pop().reply([1, 2, 503, []]);
    assert.equal((await receipt).status, 503);
  }
  assert.equal(await link.inspectionReceipt(), null);
  for (const [parts, again] of [[[1, 1, null]], [[0, 1, 2]], [[1, 1, 3]], [[1, 1]], [[1, 1, "detail"]],
    [[1, 1, 1], [1]], [[1, 1, 1], [0, 0, 0, 0, -1]], [[1, 1, 1], [6, 5, 0, 0, 0]]]) {
    const bad = open();
    answer = bad.calls.inspect();
    tick(3500);
    await assert.rejects(answer, /No reply inspect/);
    sends.splice(0);
    const receipt = bad.link.inspectionReceipt();
    sends.pop().reply([1, 2, 200, [], parts, again]);
    await assert.rejects(receipt, /Invalid inspection timing/);
  }
  // The timers can run early or late. The clock decides when to copy and when an answer is too late.
  const now = Date.now(), clock = t.mock.method(Date, "now", () => now + 5);
  answer = calls.heartbeat();
  clock.mock.restore();
  tick(1000);
  assert.equal(sends.length, 1);
  tick(5);
  assert.equal(sends.length, 2);
  t.mock.timers.setTime(Date.now() + 2500);
  sends.pop().answer(good.heartbeat);
  await assert.rejects(answer, /No reply heartbeat/);
  sends.length = 0;
  answer = calls.status();
  t.mock.timers.setTime(Date.now() + 2500);
  tick(1000);
  assert.equal(sends.splice(0).length, 1);
  tick(2500);
  await assert.rejects(answer, /No reply status/);
  // One copy a minute of each operation, over both lanes.
  answer = calls.heartbeat();
  tick(1000);
  sends.pop().answer(good.heartbeat);
  await answer;
  sends.length = 0;
  answer = link.m.controller.command(media, "heartbeat", { at: 9000 });
  tick(1000);
  await assert.rejects(answer, /Copy ceiling heartbeat/);
  assert.equal(sends.splice(0).length, 1);
  // A refusal before any answer ends the call at once.
  answer = calls.status();
  sends.pop().reply(null, 503);
  await assert.rejects(answer, /failed status/);
  tick(1000);
  assert.equal(sends.length, 0);
  answer = calls.status();
  tick(1000);
  sends.pop().reply(null, 503);
  await assert.rejects(answer, /failed status/);
});

test("rule: the slower of two operator answers stops the hold unless lateness alone explains it", async t => {
  const { open, sends, good, tick, settle } = await operator(t);
  const refused = label => r => r.reply(null, 503, { "x-refusal": label });
  const stopped = { ...good.status, reason: "generator-lost", phase: "stopped" };
  const lease = ms => r => r.reply({ until: Date.now() + ms });
  // The operation, its slower answer, the code kept for it, and whether a newer reading or step is on its way.
  for (const [op, late, code, newer] of [
    ["observe", r => r.answer(true)],
    ["observe", r => r.answer(false), "superseded", true],
    ["observe", r => r.answer(false), null],
    ["observe", r => r.answer(null), null, true],
    ["heartbeat", r => r.answer(null), "superseded", true],
    ["heartbeat", r => r.answer(null), null],
    ["heartbeat", r => r.answer(stopped), null, true],
    ["heartbeat", r => r.reply(null, 503), null, true],
    ["status", r => r.answer({ ...good.status, phase: "drain" }), null],
    ["alerts", r => r.answer({ ...good.alerts, attempts: 1 }), null],
    ["inspect", r => r.answer({ ...good.inspect, state: stopped }), null],
    ["inspect", r => r.answer(good.inspect, media), null],
    ["inspect", refused("aged"), "aged"],
    ["inspect", refused("home"), null],
    ["inspect", r => r.reply(null, 502, { "x-refusal": "aged" }), null],
    ["heartbeat", refused("aged"), null, true],
    ["alerts", refused("aged"), null],
    // The machine's own rule: not over and at most thirty seconds ahead.
    ["watch", lease(1)],
    ["watch", lease(30000)],
    ["watch", lease(0), null],
    ["watch", lease(30001), null],
    ["watch", lease(1.5), null],
    ["watch", r => r.reply(null, 404), null],
    ["watch", r => r.reply({}), null],
    ["renew", r => r.answer(good.renew)],
    ["renew", r => r.answer({ ordinal: 1, stale: true }), "superseded", true],
    ["renew", r => r.answer({ ordinal: 1, stale: true }), null],
    ["renew", r => r.answer({ ordinal: 2, stale: true }), null, true],
    ["renew", r => r.answer({ ordinal: 1, stale: true, failure: "missing" }), null, true],
    ["renew", r => r.answer(null), null],
    ["renew", r => r.reply(null, 503), null],
    ["sample", r => r.answer({ ...good.sample, result: { matching: 1 } }), null],
    ["sample", r => r.answer({ failure: "missing" }), null]
  ]) {
    const { asks, calls } = open(), answer = calls[op]();
    tick(pause(op));
    send(sends.pop(), op, good[op]);
    await answer;
    const original = sends.pop();
    if (newer) {
      const step = voiced.includes(op), next = step ? calls.rotate() : calls.observe(11000);
      sends.pop().answer(step ? good.rotate : true);
      await next;
    }
    late(original);
    await settle();
    const [row] = asks.copies;
    assert.equal(row.late, code || undefined);
    if (code !== null) {
      await asks.finish();
      continue;
    }
    // The next such call reports it, and so does the end of the hold. Cleanup can still ask.
    await assert.rejects(calls.status(), /Unsound late reply|failed|Unexpected|denied/);
    await assert.rejects(asks.finish(), /Unsound late reply|failed|Unexpected|denied/);
    assert.equal(sends.length, 0);
    asks.close();
    const cleanup = calls.status();
    sends.pop().answer("cleanup");
    assert.equal(await cleanup, "cleanup");
  }
  // The media lane reads no homes, so their age cannot excuse it.
  const other = open(), read = other.link.m.inspect();
  tick(1000);
  sends.pop().answer(good.inspect);
  await read;
  refused("aged")(sends.pop());
  await assert.rejects(other.asks.finish(), /503 aged/);
  // A machine's lease never reaches past its claim.
  const { link, asks, calls } = open(2), claim = link.clients[0].claim(), deadline = Date.now() + 9000;
  sends.pop().reply({ deadline });
  await claim;
  for (const until of [deadline, deadline + 1]) {
    const answer = calls.watch();
    tick(1000);
    sends.pop().reply({ until: deadline });
    await answer;
    sends.pop().reply({ until });
    if (until === deadline) await asks.finish();
    else await assert.rejects(asks.finish(), /Unsound late reply watch/);
  }
});

// The operator's own client and the private service. `stub` makes a stub of the protocol controller.
async function route(t, stub, more = {}) {
  const { connect } = await import("./phase-live.mjs");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 50000 });
  const reader = "r".repeat(43), operator = "o".repeat(43), timings = [];
  const hash = key => createHash("sha256").update(key).digest("hex");
  const guard = { run: protocol, attempts: 0, cleanupPending: false };
  const homes = Array.from({ length: 32 }, (_, i) => ({ home: i + 1, seats: 0 }));
  const env = { ...phaseBindings(protocol, media, hash(reader)).vars, OPERATOR_HASH: hash(operator),
    P_CONTROL: { getByName: stub }, P_GUARD: { getByName: () => ({ alerts: () => guard }) },
    MOVE: { command: ({ op }) => op === "socketCounts" ? { ok: true, homes, total: 0 } : { ok: true, owners: [{ active: 0 }],
      balancing: { repairs: 0 }, health: { since: 5, commands: 3, slowest: 7, schedule: 0, effects: 0, alarms: 0, copies: 0 } } }, ...more };
  t.mock.method(globalThis, "fetch", (url, init) => {
    const reply = controls.fetch(new Request("https://private.invalid" + new URL(url).pathname, { ...init, signal: undefined }), env);
    reply.then(r => { timings.push(JSON.parse(r.headers.get("x-inspection-timing"))); });
    return new Promise((resolve, reject) => {
      reply.then(resolve, reject);
      init.signal.addEventListener("abort", () => reject(init.signal.reason));
    });
  });
  const link = connect({ port: 1024, protocol, media, reader, operator, machines: ["m".repeat(43)] });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };
  // One request straight to the private service, without the operator's copy.
  function post(op, data, until = Date.now() + 3500) {
    const out = {}, key = ["status", "result", "inspect"].includes(op) ? reader : operator;
    controls.fetch(new Request("https://private.invalid/protocol", { method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({ run: protocol, op, data, until }) }), env).then(async r => {
      out.status = r.status;
      out.timing = JSON.parse(r.headers.get("x-inspection-timing"));
      out.body = r.ok && await r.json();
    });
    return out;
  }
  return { link, env, timings, settle, post, async pass(ms) {
    for (let left = ms; left > 0; left -= 100) {
      await settle();
      t.mock.timers.tick(Math.min(left, 100));
    }
    await settle();
  } };
}

test("regression: series 60's status calls, seconds on their way to the controller, are overtaken by a fresh one inside the same limit", async t => {
  // Test 14's inspection and its copy both waited for `status` alone, 6.2 and 2.7 seconds, while later calls
  // passed them. How soon a fresh one would have got through is not known. Here a stub made after `clear` does,
  // and one made before stays stuck.
  const state = { plan: { run: protocol }, reason: null, phase: "hold" };
  let clear = 1500, late = [6200, 2700], asked, calls;
  const { link, pass, timings } = await route(t, () => {
    const made = Date.now() - asked;
    return { command(run, op) {
      assert.deepEqual([run, op], [protocol, "status"]);
      calls.push(Date.now() - asked);
      return made >= clear ? state : new Promise(resolve => setTimeout(resolve, made ? late[1] : late[0], state));
    } };
  });
  link.setLimit(1000, 0, 100);
  link.asks.open(2);
  const ask = () => {
    const answer = {};
    calls = [];
    asked = Date.now();
    link.p.inspect().then(reply => { answer.reply = reply; }, error => { answer.error = error; });
    return answer;
  };
  let answer = ask();
  await pass(1400);
  assert.deepEqual([answer, calls], [{}, [0, 500, 1000, 1000]]);
  await pass(100);
  assert.deepEqual(answer.reply.state, state);
  assert.deepEqual(calls, [0, 500, 1000, 1000, 1500, 1500]);
  await pass(5000);
  await link.asks.finish();
  assert.equal(calls.length, 6);
  const again = controller => ({ controller, guard: 0, directory: 0, home: 0, machine: 0 });
  const row = (after, ms, n) => ({ op: "inspect", lane: "protocol", at: asked + after, ms, again: n === null ? null : again(n) });
  assert.deepEqual(link.asks.repeats.splice(0), [row(0, 1500, 3), row(1000, 500, 1)]);
  const { winner, originalMs, copyMs } = link.asks.copies[0];
  assert.deepEqual([winner, originalMs, copyMs], ["original", 1500, 500]);
  // The receipt says which part waited and how often each was asked again.
  assert.deepEqual(timings.splice(0).map(([start, end, status, rows, parts, again]) =>
    [start - asked, end - asked, status, rows, parts.map(at => at - asked), again]),
  [[0, 1500, 200, [], [1500, 0, 0], [3, 0, 0, 0, 0]], [1000, 1500, 200, [], [1500, 1000, 1000], [1, 0, 0, 0, 0]]]);
  // A way that stays blocked still ends the run at 3.5 seconds. The copy gets no time of its own, and nothing
  // leaves in the last half second.
  clear = Infinity;
  late = [6200, 6200];
  answer = ask();
  await pass(3400);
  assert.deepEqual(answer, {});
  await pass(100);
  assert.match(answer.error.message, /No reply inspect/);
  await pass(6000);
  assert.deepEqual(calls, [0, 500, 1000, 1000, 1500, 1500, 2000, 2000, 2500, 2500, 3000, 3000]);
  assert.deepEqual(link.asks.repeats, [row(0, null, null), row(1000, null, null)]);
});

test("rule: the private service asks again only what acts once, only when allowed, and at most ten times a request", async t => {
  let calls = 0, answer = () => new Promise(() => {});
  const silent = () => { calls++; return answer(calls); };
  const service = await route(t, () => ({ command: silent, observe: silent, result: silent }), { GENERATORS: { pulse: silent } });
  const { link, pass } = service;
  const post = (...request) => {
    calls = 0;
    return service.post(...request);
  };
  // What starts, ends or settles a run is asked once, whatever the request says.
  for (const op of ["start", "hold", "cross", "drain", "stop", "result"]) {
    post(op);
    await pass(3500);
    assert.equal(calls, 1, op);
  }
  // Startup and cleanup allow nothing, and neither does a request without a usable deadline.
  link.setLimit(1000, 0, 100);
  calls = 0;
  link.p.controller.command(protocol, "status").catch(() => {});
  await pass(3500);
  assert.equal(calls, 1);
  for (const until of [null, -1, 1.5, "soon"]) {
    post("status", undefined, until);
    await pass(3500);
    assert.equal(calls, 1);
  }
  // A deadline too far ahead is cut to the call's own limit.
  post("status", undefined, Date.now() + 60000);
  await pass(8000);
  assert.equal(calls, 7);
  // Seven silent machines share the ten. A renewing tick may take most of a second.
  post("tick", { machines: 7, ordinal: 1 });
  await pass(900);
  assert.equal(calls, 7);
  await pass(100);
  assert.equal(calls, 14);
  await pass(5000);
  assert.equal(calls, 17);
  // The first refusal or error decides, and a slower answer changes nothing.
  for (const [reply, status, result] of [[() => null, 200, null], [() => Promise.reject(new Error("refused")), 503]]) {
    let late;
    answer = n => n === 1 ? new Promise(resolve => { late = resolve; }) : reply();
    const out = post("heartbeat", { at: 7 });
    await pass(500);
    assert.deepEqual([out.status, out.body?.result, calls], [status, result, 2]);
    late({ run: protocol });
    await pass(4000);
    assert.equal(calls, 2);
  }
  // It ends the whole request: a machine still silent is not asked again.
  const tick = () => post("tick", { machines: 3, ordinal: 1 });
  for (const [reply, status] of [[() => Promise.reject(new Error("refused")), 503], [() => null],
    ...["stopped", "saturated", "ended", "failure"].map(key => [() => ({ [key]: true })])]) {
    answer = n => n === 2 ? new Promise(resolve => setTimeout(() => resolve(reply()), 1200)) : new Promise(() => {});
    const out = tick();
    await pass(1200);
    assert.deepEqual([out.status, calls], [status, 6]);
    await pass(4000);
    assert.equal(calls, 6);
  }
  // An error or a refusal that comes after its own answer ends nothing.
  for (const reply of [() => Promise.reject(new Error("late")), () => null]) {
    answer = n => n === 1 ? new Promise(resolve => setTimeout(() => resolve(reply()), 1200)) : n === 4 ? {} : new Promise(() => {});
    tick();
    await pass(1900);
    assert.equal(calls, 6);
    await pass(100);
    assert.equal(calls, 8);
    await pass(4000);
  }
});

test("rule: an inspection asks nobody again once one answer ends the run", async t => {
  const state = { plan: { run: protocol }, reason: null, phase: "hold" }, held = { run: protocol, attempts: 0, cleanupPending: false };
  const homes = n => ({ ok: true, total: n, homes: Array.from({ length: 32 }, (_, i) => ({ home: i + 1, seats: Number(i < n) })) });
  let calls, late, open;
  const reply = (who, value) => {
    calls[who] = (calls[who] || 0) + 1;
    const [ms, answer] = late[who] || [0, value];
    return new Promise(resolve => setTimeout(resolve, ms, answer));
  };
  const { env, pass, post } = await route(t, () => ({ command: () => reply("controller", state) }), {
    P_GUARD: { getByName: () => ({ alerts: () => reply("guard", held) }) },
    ROOMS: { getByName: name => ({ fixtureView: () => reply(name) }) } });
  const { command } = env.MOVE;
  env.MOVE = { command: ({ op }) => reply(op, op === "counts" ? command({ op }) : homes(open)) };
  // One object ends the run at 0.7 seconds, the others named still say nothing. Each has been asked again once.
  for (const [who, answer, silent, status] of [
    ["controller", null, ["guard"], 200],
    ["controller", { ...state, reason: "cost" }, ["guard"], 200],
    ["guard", null, ["controller"], 200],
    ["guard", { ...held, attempts: 1 }, ["controller"], 200],
    ["socketCounts", null, ["guard", "counts"], 503],
    ["counts", { ok: false }, ["guard", "socketCounts"], 503],
    ["socketCounts", { ok: true, homes: [] }, ["guard"], 503],
    ["island:1", null, ["guard", "island:2"], 503]
  ]) {
    calls = {};
    open = who.startsWith("island") ? 2 : 0;
    late = { [who]: [700, answer] };
    for (const other of silent) late[other] = [1300, { controller: state, guard: held }[other]];
    const out = post("inspect");
    await pass(800);
    const sent = { ...calls };
    for (const one of [who, ...silent]) assert.equal(sent[one], 2, who + " " + one);
    await pass(4000);
    assert.deepEqual([out.status, calls], [status, sent], who);
    // The receipt has every call that was added, also with a refusal.
    const added = (...names) => names.filter(name => name === who || silent.includes(name)).length;
    assert.deepEqual(out.timing[5], [added("controller"), added("guard"), added("socketCounts", "counts"), added("island:1", "island:2"), 0], who);
  }
});

test("rule: a request is charged for every call it may add before it leaves, and only a counted answer gives any back", async t => {
  const { open, sends, good, tick, settle } = await operator(t), { link, asks, calls } = open(9);
  const again = (controller, guard = 0) => ({ controller, guard, directory: 0, home: 0, machine: 0 });
  const answer = (send, op, counts) => send.reply({ run: op === "alerts" ? media : protocol, op, result: good[op], again: counts });
  link.setLimit(1000, 100, 25);
  // Both sends carry the first one's deadline.
  let reply = calls.heartbeat();
  tick(1000);
  const [first, copy] = sends.splice(0);
  assert.equal(JSON.parse(first.body).until, 13500);
  assert.equal(copy.body, first.body);
  // Of what a reply says, only the known counts are kept.
  answer(first, "heartbeat", { ...again(2), detail: "none" });
  await reply;
  answer(copy, "heartbeat", again(0));
  await settle();
  tick(2500);
  await asks.finish();
  assert.deepEqual(asks.repeats, [{ op: "heartbeat", lane: "protocol", at: 10000, ms: 1000, again: again(2) }]);
  // 23 are left. A clean answer costs nothing, so two requests can always be out with it. A third gets none.
  for (let i = 0; i < 5; i++) {
    const three = [calls.status(), calls.alerts(), calls.observe()];
    const [a, b, c] = sends.splice(0);
    assert.deepEqual([a, b, c].map(send => JSON.parse(send.body).until), [Date.now() + 3500, Date.now() + 3500, undefined]);
    answer(a, "status", again(0));
    answer(b, "alerts", again(0));
    answer(c, "observe");
    await Promise.all(three);
  }
  assert.equal(asks.repeats.length, 1);
  // A lost answer gives nothing back, and neither does one without a valid count.
  reply = calls.status();
  tick(1000);
  tick(2500);
  await assert.rejects(reply, /No reply status/);
  assert.equal(sends.splice(0).length, 2);
  const last = calls.observe();
  assert.equal(JSON.parse(sends[0].body).until, undefined);
  answer(sends.pop(), "observe");
  await last;
  assert.deepEqual(asks.repeats.slice(1).map(r => [r.at, r.ms, r.again]), [[13500, null, null], [14500, null, null]]);
  for (const counts of [undefined, {}, again(-1), again(1.5), again(6, 5)]) {
    const { link, asks, calls } = open();
    link.setLimit(1000, 0, 10);
    reply = calls.status();
    answer(sends.pop(), "status", counts);
    await assert.rejects(reply, /Unexpected repeat count/);
    calls.status();
    assert.equal(JSON.parse(sends.pop().body).until, undefined);
    assert.equal(asks.repeats[0].again, null);
  }
  // A voice step and a keep-alive have no deadline to carry. Nothing would count their repeats.
  for (const op of [...voiced, "watch"]) {
    const { link, calls } = open();
    link.setLimit(1000, 0, 100);
    calls[op]();
    assert.equal(JSON.parse(sends.pop().body || "{}").until, undefined);
  }
  // A tick is charged the same way, and only the hold gives it a deadline.
  const ticking = open();
  ticking.link.setLimit(1000, 100, 10);
  for (const until of [undefined, Date.now() + 3500]) {
    reply = ticking.link.p.generator.tick(protocol, 1, 1, new AbortController().signal, until);
    const send = sends.pop();
    assert.equal(JSON.parse(send.body).until, until);
    send.reply({ run: protocol, op: "tick", result: [], ...(until && { again: again(0) }) });
    assert.deepEqual(await reply, []);
  }
});

test("regression: a read asked while the operator's clock runs ahead is stamped no earlier than it was asked", async t => {
  const { connect } = await import("./phase-live.mjs");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 50000 });
  const reader = "r".repeat(43), operator = "o".repeat(43);
  const hash = key => createHash("sha256").update(key).digest("hex");
  const asked = [];
  let stale = 0, fenced = true;
  const env = { ...phaseBindings(protocol, media, hash(reader)).vars, OPERATOR_HASH: hash(operator),
    M_CONTROL: { getByName: () => ({ command(run, op) { asked.push([op, Date.now()]); return { run }; } }) },
    M_GUARD: { getByName: () => ({ alerts: () => ({}) }) },
    REGISTRY: { getByName: () => ({ counts: () => ({}) }) },
    M_CLEANUP: { verify(run, challenge) {
      asked.push(["verify", Date.now()]);
      return { run, challenge, fenced, at: Date.now() - stale };
    } } };
  const link = connect({ port: 1024, protocol, media, reader, operator, machines: ["m".repeat(43)] });
  // The private service's clock reads `lead` ms less than the operator's when a call arrives.
  let lead = 5;
  t.mock.method(globalThis, "fetch", (url, init) => {
    t.mock.timers.setTime(Date.now() - lead);
    return controls.fetch(new Request("https://private.invalid" + new URL(url).pathname, init), env);
  });
  // Give a call real time to get as far as it can, then let the service's one wait elapse.
  async function waited(call, ms) {
    let reply, failure;
    call().then(r => { reply = r; }, e => { failure = e; });
    const idle = async limit => {
      for (const end = performance.now() + limit; performance.now() < end && !reply && !failure;)
        await new Promise(resolve => setImmediate(resolve));
    };
    const before = asked.length;
    await idle(25);
    assert.deepEqual([reply, failure, asked.length], [undefined, undefined, before]);
    t.mock.timers.tick(ms);
    await idle(2000);
    assert.equal(failure, undefined);
    return reply;
  }
  // Both reads are asked at 50,000 on the operator's clock while the service reads 49,995.
  assert.equal((await waited(() => link.m.inspect(), 5)).at, 50000);
  assert.equal((await waited(() => link.m.cleanup(), 5)).at, 50000);
  assert.deepEqual(asked, [["status", 50000], ["verify", 50000]]);
  // More than 100 ms ahead is not waited for, and the operator's own checks still refuse the reply.
  lead = 101;
  assert.equal((await link.m.inspect()).at, 49899);
  await assert.rejects(link.m.cleanup(), /Unverified cleanup/);
  // With the clocks agreed, a matching challenge still cannot carry stale or unfenced evidence.
  lead = 0;
  stale = 1;
  await assert.rejects(link.m.cleanup(), /Unverified cleanup/);
  stale = 0;
  fenced = false;
  await assert.rejects(link.m.cleanup(), /Unverified cleanup/);
  fenced = true;
  assert.equal((await link.m.cleanup()).at, 49798);
  // A command carries no send time and never waits.
  lead = 5;
  await link.m.controller.command(media, "heartbeat");
  assert.deepEqual(asked.slice(2), [["status", 49899], ["verify", 49798], ["verify", 49798], ["verify", 49798],
    ["verify", 49798], ["heartbeat", 49793]]);
});
