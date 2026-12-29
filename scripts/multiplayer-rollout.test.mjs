// Synthetic records exercise the local validator only. No staging activity or authority.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, importCosts, superviseRun, watchCampaign, template } from "./multiplayer-rollout.mjs";

const ref = key => "https://evidence.invalid/" + key;
const tail = () => ({ p95: 1, p99: 2, worst: 3 });
const records = (last = 0) => Array.from({ length: last + 1 }, (_, gate) => {
  const r = template(gate);
  const at = h => "2025-01-0" + (gate + 1) + "T0" + h + ":00:00Z";
  Object.assign(r, {
    environment: "staging", previousReview: gate ? ref("review-" + (gate - 1)) : null,
    startedAt: at(2), finishedAt: at(3), seed: 0, clientBuild: "fixture-page", workerBuild: "fixture-worker",
    regions: ["fixture"], topology: "fixture", ownerCap: 32, updateStrategy: "isolated", rollbackOwner: "on-call",
    stopConditions: "stop on any breach", joinOffered: true, runUsd: 0, monthlyUsd: 1
  });
  Object.assign(r.limits, { inputMs: 5, audioGapMs: 3, frameMs: 4, runUsd: 0, monthlyUsd: 1 });
  for (const k of Object.keys(r.approvals)) r.approvals[k] = { at: at(1), ref: ref(k + gate) };
  for (const k of Object.keys(r.evidence)) r.evidence[k] = ref(k + gate);
  for (const k of Object.keys(r.drills)) r.drills[k] = { passed: true, ref: ref(k + gate) };
  for (const k of Object.keys(r.hazards)) r.hazards[k] = 0;
  for (const k of Object.keys(r.flags)) r.flags[k] = "current";
  r.accounting = { source: "crowd-staging", rows: [], monthlyUsd: 1, exceedsCap: false };
  for (const [key, c] of Object.entries(r.cases)) {
    const index = r.accounting.rows.length;
    c.runId = String(gate * 2 + index).padStart(32, "0");
    c.evidence = ref(c.runId);
    c.target = { signedIn: [32, 4, 64, 200, 500, 1000][gate],
      hotRegion: ["pile", "hubConcentration"].includes(key) ? 200 : 3,
      voiceSessions: 3, talkers: 2, receivedStreams: 2, visible: 2, interactive: 1 };
    c.actual = { ...c.target };
    const startMs = Date.parse(r.startedAt) + index * 60000;
    const network = { transport: { opens: 0, messages: 0, bytes: 0, replies: 0, failures: 0, baselines: 0, reconnects: 0 },
      balancing: { repairs: 0, moves: 0, overflows: 0 }, receivedBatches: 0, fallbackRpc: 0 };
    const monitor = { samples: 5, at: startMs + 50000, maxGapMs: 10000, spentMicros: 0, tailMicros: 0,
      mode: "operator", drainAt: startMs + 57000, uncoveredMicros: 0 };
    r.accounting.rows.push({ network, monitor, cleanup: { attempts: 1, confirmedMs: startMs + 60000 }, runId: c.runId, seed: r.seed, startMs, endMs: startMs + 60000,
      players: c.actual.signedIn, frames: 100, bytes: 1000, playerMs: 60000, machineMs: 60000,
      capUsd: 2, forecastUsd: 1, expectedUsd: 0, actualUsd: 0, estimateUsd: 0 });
    for (const k of ["tickLateMs", "mirrorMs", "joinMs", "inputMs", "audioGapMs"]) c[k] = tail();
    c.phones = [{ model: "fixture", frameMs: tail() }];
    c.resetMs = { linkA: 30000, linkB: 30000, voice: 90000 };
  }
  Object.assign(r.review, { decision: "advance", at: at(4), ref: ref("review-" + gate) });
  return r;
});

test("contract: blank, malformed, missing, out-of-order or stale evidence cannot advance", () => {
  for (const bad of [[], null, [null], [{}], [template(0)], [records(4)[4]], [...records(5), {}]])
    assert.equal(assess(bad).decision, "hold");
  for (const change of [
    r => { r.environment = "production"; }, r => { r.approvals.thresholds.at = r.finishedAt; },
    r => { r.approvals.spend.ref = "pending"; }, r => { r.startedAt = "2025-02-31T00:00:00Z"; },
    r => { r.evidence.rawUnits = "file:///tmp/data"; }, r => { r.hazards.lostSettlements = "0"; },
    r => { r.limits.frameMs = null; }, r => { r.cases.baseline.phones = []; },
    r => { r.cases.baseline.inputMs.p99 = 100; }, r => { r.cases.baseline.tickLateMs.worst = Infinity; },
    r => { r.flags.transport = "on"; }, r => { r.review.decision = "hold"; },
    r => { r.review.release = true; }, r => { delete r.drills.coldReopen; }
  ]) {
    const chain = records();
    change(chain[0]);
    assert.equal(assess(chain).decision, "hold", String(change));
  }
});

test("contract: sequential review can advance while release and capacity decisions stay deferred", () => {
  const chain = records(5);
  assert.equal(assess(chain).decision, "advance");
  chain[0].joinOffered = false;
  chain[0].cases.baseline.joinMs = null;
  assert.equal(assess(chain).decision, "advance");
  chain[1].previousReview = ref("unrelated");
  assert.equal(assess(chain).decision, "hold");
  chain[1].previousReview = chain[0].review.ref;
  chain[2].ownerCap = 64;
  assert.equal(assess(chain).decision, "hold");
});

test("rule: gates require their own observed populations, layouts, evidence and approvals", () => {
  for (const change of [
    r => { r[3].cases.pile.actual.hotRegion = 199; },
    r => { r[3].cases.distributed.target.signedIn = r[3].cases.distributed.actual.signedIn = 3; },
    r => { r[3].cases.distributed.target.signedIn = 199; },
    r => { r[3].cases.pile.actual.signedIn++; for (const row of r[3].accounting.rows) row.players++; },
    r => { r[3].accounting.rows[0].players++; },
    r => { delete r[4].cases.distributed; },
    r => { r[4].cases.hubConcentration.actual.hotRegion = 3; },
    r => { r[4].cases.distributed.actual.signedIn = 499; },
    r => { r[5].cases.thousand.actual.signedIn = 500; },
    r => { r[5].cases.thousand.runId = r[4].cases.distributed.runId; },
    r => { r[5].approvals.thousandRun = r[5].approvals.operator; },
    r => { r[5].approvals.thousandRun.at = r[4].startedAt; },
    r => { r[5].drills.realSfuLoad.ref = null; }
  ]) {
    const chain = records(5);
    change(chain);
    assert.equal(assess(chain).decision, "hold", String(change));
  }
});

test("rule: counts must describe a real listener and interactive remote bodies in the measured crowd", () => {
  const chain = records(3);
  const pile = chain[3].cases.pile;
  // A quiet track and one speaking publisher can both arrive at this listener.
  pile.target.talkers = pile.actual.talkers = 1;
  assert.equal(assess(chain).decision, "advance");
  for (const change of [
    { visible: 0, interactive: 0 }, { interactive: 0 }, { interactive: 3 },
    { visible: 200 }, { receivedStreams: 3 }, { voiceSessions: 1 }, { talkers: 4 }
  ]) {
    const invalid = structuredClone(chain);
    for (const key of ["target", "actual"]) Object.assign(invalid[3].cases.pile[key], change);
    assert.equal(assess(invalid).decision, "hold", JSON.stringify(change));
  }
  chain[3].cases.distributed.actual.hotRegion = 200;
  assert.equal(assess(chain).decision, "hold");
});

test("rule: strict p95 cutoffs, worst audio gap, both links, voice, phones and budgets gate independently", () => {
  for (const [key, limit] of [["tickLateMs", 50], ["mirrorMs", 400], ["joinMs", 2000]]) {
    const chain = records();
    chain[0].cases.baseline[key] = { p95: limit, p99: limit, worst: limit };
    assert.equal(assess(chain).decision, "revert", key);
  }
  for (const change of [
    r => { r.cases.baseline.audioGapMs.worst++; },
    r => { r.cases.baseline.resetMs.linkA++; }, r => { r.cases.baseline.resetMs.linkB++; },
    r => { r.cases.baseline.resetMs.voice++; }, r => { r.runUsd++; }, r => { r.monthlyUsd++; },
    r => { r.cases.baseline.phones.push({ model: "slow", frameMs: { p95: 6, p99: 8, worst: 10 } }); }
  ]) {
    const chain = records();
    change(chain[0]);
    assert.equal(assess(chain).decision, "revert", String(change));
  }
});

test("rule: a known failure outranks incomplete evidence and never echoes the submitted data", () => {
  for (const k of Object.keys(template(0).hazards)) {
    const chain = records();
    chain[0].hazards[k] = 1;
    chain[0].rollbackOwner = null;
    const result = assess(chain);
    assert.equal(result.decision, "revert");
    assert.deepEqual(result.breaches, ["gate0.hazards." + k]);
    assert.ok(!JSON.stringify(result).includes("fixture"));
  }
  const excess = records(), phones = excess[0].cases.baseline.phones;
  while (phones.length < 33) phones.push({ model: "phone", frameMs: tail() });
  assert.equal(assess(excess).decision, "hold");
  phones[32].frameMs = { p95: 6 };
  assert.equal(assess(excess).decision, "revert");
  const misplaced = records(3)[3];
  assert.equal(assess([misplaced]).decision, "hold");
  misplaced.cases.pile.tickLateMs = { p95: 55 };
  misplaced.drills.hearing.passed = false;
  const isolated = assess([misplaced]);
  assert.equal(isolated.decision, "revert");
  assert.ok(isolated.breaches.includes("gate0.pile.tickLateMs"));
  assert.ok(isolated.breaches.includes("gate0.drills.hearing"));
  const partial = records(3), gate = partial[3], c = gate.cases.distributed;
  delete gate.accounting.source;
  delete gate.joinOffered;
  c.joinMs = { p95: 2000 };
  c.tickLateMs = { p95: 55 };
  c.audioGapMs = { worst: 4 };
  const [row] = gate.accounting.rows;
  gate.accounting.rows.pop();
  row.network.balancing.repairs = 1;
  delete row.frames;
  row.forecastUsd = 3;
  delete row.cleanup;
  c.recovery.linkMs = 30001;
  const result = assess(partial);
  assert.equal(result.decision, "revert");
  for (const field of ["distributed.tickLateMs", "distributed.audioGapMs", "distributed.joinMs", "accounting.distributed.pendingRepairs",
    "accounting.distributed.capUsd", "accounting.distributed.linkMs"])
    assert.ok(result.breaches.includes("gate3." + field), field);
  assert.ok(result.missing.includes("gate3.accounting.rows"));
  const chain = records();
  chain[0].drills.cleanup.passed = false;
  assert.equal(assess(chain).decision, "revert");
});

test("contract: importing aggregate costs preserves offline provenance and never fills approvals", () => {
  const [r] = records(), row = r.accounting.rows[0];
  const report = { version: 2, source: "offline", runUsd: 0, monthlyUsd: 1, projection: { usd: 1 },
    cases: [{ ...row, network: null, cleanup: null, monitor: null }], exceedsCap: false, reports: [{ runId: row.runId, startMs: row.startMs, endMs: row.endMs,
      expected: { usd: 0 }, actual: { usd: 0, units: { playerHours: 1 / 60 } } }] };
  const draft = importCosts(0, JSON.stringify(report));
  assert.equal(draft.review.decision, "hold");
  assert.equal(draft.approvals.operator.ref, null);
  assert.match(draft.evidence.rawUnits, /^sha256:[0-9a-f]{64}$/);
  r.accounting = draft.accounting;
  assert.deepEqual(assess([r]).missing, ["gate0.accounting.source"]);
  report.source = "crowd-staging";
  assert.throws(() => importCosts(0, JSON.stringify(report)));
  report.cases = [row];
  r.accounting = importCosts(0, JSON.stringify(report)).accounting;
  assert.equal(assess([r]).decision, "advance");
  report.reports[0].startMs++;
  assert.throws(() => importCosts(0, JSON.stringify(report)));
});

test("rule: each workload needs its own matching cost window, sufficient slots and independent cap", () => {
  for (const change of [
    a => { a.rows.pop(); }, a => { a.rows.reverse(); }, a => { a.rows[0].seed++; },
    a => { a.rows[0].players--; }, a => { a.rows[0].endMs++; }, a => { a.rows[0].actualUsd++; },
    a => { a.monthlyUsd++; }, a => { a.rows[0].frames = 0; }, a => { a.rows[0].runId = "a".repeat(32); }
  ]) {
    const chain = records(4);
    chain[4].limits.runUsd = 1;
    chain[4].limits.monthlyUsd = 2;
    change(chain[4].accounting);
    assert.equal(assess(chain).decision, "hold", String(change));
  }
  const chain = records(4);
  for (const key of ["monthlyUsd", "runUsd"]) {
    const copy = structuredClone(chain), r = copy[4];
    delete r[key];
    if (key === "monthlyUsd") r.accounting.monthlyUsd++;
    else {
      r.limits.runUsd = 1;
      for (const row of r.accounting.rows) row.actualUsd = .75;
      delete r.accounting.rows[0].frames;
    }
    const result = assess(copy);
    assert.equal(result.decision, "revert");
    assert.ok(result.breaches.includes("gate4.accounting." + key));
  }
  chain[4].accounting.rows[1].expectedUsd = 3;
  assert.equal(assess(chain).decision, "revert");
});

function canary() {
  const chain = records(4), r = chain[4];
  r.flags.transport = r.flags.placement = "canary";
  r.drainVenues = ["arcade", "emberden-aquarium"];
  r.limits.placementMs = 1000;
  r.limits.repairMs = 1200;
  for (const c of Object.values(r.cases)) c.recovery = { ref: ref(c.runId + "-recovery"), linkMs: 900, placementMs: 1000 };
  for (const row of r.accounting.rows) {
    row.endMs -= 2000;
    row.cleanup.confirmedMs = row.endMs;
    row.islandDrain = { venues: [...r.drainVenues], runId: row.runId, homes: 32, passes: 2, firstMs: row.endMs, confirmedMs: row.endMs + 2000 };
  }
  for (const row of r.accounting.rows) row.network = {
    lifecycle: { outside: 500, owners: 18, observers: 18, minOthers: 499, peakLinks: 84,
      maxIncoming: 5, maxOutgoing: 5, restoredObservers: 17, linkRecoveryMs: 900, linksLeft: 0,
      seatsLeft: 0, resumes: 1, replacements: 1, staleRejected: 2, repaired: 1, repairMs: 1200 },
    transport: { opens: 85, messages: 124, batches: 324, bytes: 40000, replies: 124, failures: 1, baselines: 307, reconnects: 1 },
    balancing: { repairs: 0, moves: 3, overflows: 0 }, receivedBatches: 324, receivedMessages: 124, fallbackRpc: 1
  };
  return chain;
}

test("contract: each layout demonstrates resync, automatic placement, bounded recovery and independent cleanup", () => {
  assert.equal(assess(canary()).decision, "advance");
  for (const change of [
    r => { delete r.drills.controllerLoss; }, r => { r.limits.placementMs = null; },
    r => { r.cases.distributed.recovery.ref = null; }, r => { r.cases.hubConcentration.recovery.linkMs = null; },
    (r, a) => { a.cleanup.confirmedMs++; }, (r, a) => { a.cleanup = null; },
    (r, a) => { delete a.network.receivedMessages; delete a.network.transport.batches; a.network.receivedBatches = 124; },
    (r, a) => { a.network.receivedMessages = 12; }, (r, a) => { a.network.transport.batches = 323; },
    (r, a) => { a.network.receivedBatches = 0; }, (r, a) => { a.network.transport.reconnects = 0; },
    (r, a) => { a.network.transport.baselines = 0; }, (r, a) => { a.network.balancing.moves = 0; }
  ]) {
    const chain = canary(), r = chain[4];
    change(r, r.accounting.rows[0]);
    assert.equal(assess(chain).decision, "hold", String(change));
  }
});

test("rule: unfinished repairs, shadow writes and late recovery demand reversion", () => {
  for (const change of [
    r => { r.accounting.rows[1].network.balancing.repairs++; },
    r => { r.flags.placement = "shadow"; },
    r => { r.cases.hubConcentration.recovery.linkMs = 30001; },
    r => { r.cases.distributed.recovery.placementMs++; }
  ]) {
    const chain = canary();
    change(chain[4]);
    assert.equal(assess(chain).decision, "revert", String(change));
  }
});

test("rule: dense canaries require a complete bounded outside view and stale connection drill per layout", () => {
  const expanded = canary();
  for (const row of expanded[4].accounting.rows)
    Object.assign(row.network.lifecycle, { owners: 48, observers: 48, restoredObservers: 47 });
  assert.equal(assess(expanded).decision, "advance");
  for (const limit of [32, 47, 65]) {
    expanded[4].movementOwnerLimit = limit;
    assert.equal(assess(expanded).decision, "hold");
  }
  for (const key of ["owners", "outside", "minOthers", "observers", "restoredObservers", "resumes",
    "replacements", "staleRejected", "repaired", "peakLinks", "maxIncoming", "maxOutgoing"]) {
    const chain = canary();
    chain[4].accounting.rows[1].network.lifecycle[key] = key.startsWith("max") ? 9 : 0;
    assert.equal(assess(chain).decision, "hold", key);
  }
  const missing = canary();
  delete missing[4].accounting.rows[0].network.lifecycle;
  assert.equal(assess(missing).decision, "hold");
  for (const key of ["linksLeft", "seatsLeft", "linkRecoveryMs", "repairMs"]) {
    const chain = canary(), r = chain[4];
    r.accounting.rows[0].network.lifecycle[key] = 30001;
    r.accounting.rows[0].cleanup = null;
    assert.equal(assess(chain).decision, "revert", key);
  }
});

test("contract: lifecycle import binds the offline rehearsal to one run and keeps staging counters separate", () => {
  const row = canary()[4].accounting.rows[0], lifecycle = { ...row.network.lifecycle, session: "discard-me" };
  const report = { version: 2, source: "offline", runUsd: 0, monthlyUsd: 1, projection: { usd: 1 },
    cases: [{ ...row, network: null, cleanup: null, monitor: null, islandDrain: null }], offlineRouting: { runId: row.runId, lifecycle },
    exceedsCap: false, reports: [{ runId: row.runId, startMs: row.startMs, endMs: row.endMs,
      expected: { usd: 0 }, actual: { usd: 0, units: { playerHours: 1 / 60 } } }] };
  const read = () => importCosts(0, JSON.stringify(report));
  const draft = read();
  assert.equal(draft.rehearsal.observers, 18);
  assert.equal(draft.accounting.rows[0].network, null);
  assert.ok(!JSON.stringify(draft).includes("discard-me"));
  assert.equal(assess([draft]).decision, "hold");
  report.offlineRouting.runId = "0".repeat(32);
  assert.throws(read, /rehearsal/);
  report.offlineRouting.runId = row.runId;
  report.source = "crowd-staging";
  report.cases = [row];
  assert.throws(read, /rehearsal/);
  delete report.offlineRouting;
  row.network.lifecycle = lifecycle;
  const imported = read().accounting.rows[0].network;
  assert.equal(imported.receivedMessages, 124);
  assert.equal(imported.transport.batches, 324);
  assert.deepEqual(imported.lifecycle, draft.rehearsal);
});

test("contract: an operations window charges once and latches stop on generator loss or a missing cost feed", async t => {
  const runId = "c".repeat(32), startMs = 10000, hazards = records()[0].hazards;
  let now = 12000, charged = 0, stop = 0, reads = 0;
  t.mock.method(Date, "now", () => now);
  const controller = { command(run, action) {
    if (action === "stop") stop++;
    if (action === "status") reads++;
    return { phase: action === "stop" ? "stopped" : "hold", plan: { run, limit: { micros: 100 } },
      reason: null, actual: { micros: 10 }, reserved: { micros: 20 },
      monitor: { samples: charged, at: now, spentMicros: 10, tailMicros: 5 } };
  } };
  const guard = { alerts: run => ({ run, attempts: 0, peakMicros: 15, until: now + 5000,
    lastCostMs: now, capMicros: 100, cleanupPending: false }) };
  const settings = { environment: "crowd-staging", runId, startMs, capMicros: 100, drainMicros: 90,
    machines: 1, maxLagMs: 150 };
  const monitor = watchCampaign(controller, guard, settings, usage => {
    charged++;
    return { reading: { run: usage.run, at: usage.end, startMs, spentMicros: 10, tailMicros: 5 } };
  });
  const report = generators => ({ usage: { run: runId, start: now - 2000, end: now }, hazards, generators });
  assert.equal((await monitor(report([]))).action, "watch");
  now += 2000;
  assert.equal((await monitor({ ...report([]), preparing: true })).action, "watch");
  const rows = [{ run: runId, machine: 0, online: 1, peakLag: 5, sequence: 10, saturated: false, stopped: false }];
  now += 2000;
  assert.equal((await monitor(report(rows))).online, 1);
  now += 2000;
  const stalled = await monitor(report(rows));
  assert.equal(stalled.action, "stop", "stalled generator");
  assert.equal(stalled.fault, "generator");
  assert.equal((await monitor(report([]))).confirmed, true);
  assert.equal(stop, 1);
  assert.equal(charged, 3);
  const lost = watchCampaign(controller, guard, { ...settings, startMs: now - 2000 }, () => { throw new Error(); });
  const stopped = await lost(report([]));
  assert.equal(stopped.action, "stop");
  assert.equal(stopped.fault, "cost-delivery");
  assert.equal(stop, 2);
  const unsafe = watchCampaign(controller, guard, { ...settings, startMs: now - 2000 }, () => { charged++; });
  const before = reads;
  const failure = await unsafe({ ...report([]), hazards: { ...hazards, overloadErrors: 1 } });
  assert.equal(reads, before, "no status round before stopping on a known hazard");
  assert.equal(failure.action, "stop");
  assert.equal(failure.fault, "overloadErrors");
  assert.equal(charged, 3);
  assert.equal(stop, 3);
  const start = now - 2000;
  const staggered = watchCampaign(controller, guard, { ...settings, startMs: start, machines: 3, arrivalMs: 30000 }, usage => {
    charged++;
    return { reading: { run: usage.run, at: usage.end, startMs: start, spentMicros: 10, tailMicros: 5 } };
  });
  const waiting = { ...rows[0], machine: 1, sequence: 0, online: 0 };
  assert.equal((await staggered(report([]))).action, "watch");
  now += 2000;
  assert.equal((await staggered(report([...rows, waiting, { ...waiting, machine: 2 }]))).action, "watch");
  now += 2000;
  const duplicate = await staggered(report([{ ...rows[0], sequence: 11 }, waiting, waiting]));
  assert.equal(duplicate.fault, "generator");
  assert.equal(duplicate.action, "stop");
  assert.equal(charged, 5);
});

test("contract: on-call observer can only watch, drain or latch an emergency stop for its own run", async t => {
  const runId = "f".repeat(32), calls = [];
  const settings = { environment: "crowd-staging", runId, capMicros: 100, drainMicros: 90 };
  let at = 60000, peak = 25, fail = false;
  t.mock.method(Date, "now", () => at);
  const controller = { command(run, action) {
    calls.push(action);
    if (action === "drain" && fail) throw new Error("lost response");
    return { plan: { run, limit: { micros: 100 } }, reason: null, actual: { micros: 2 }, reserved: { micros: 10 },
      monitor: { samples: 1, at, spentMicros: 1, tailMicros: 4 }, phase: action === "stop" ? "stopped" : action };
  } };
  const guard = { alerts: run => ({ run, until: at + 10000, attempts: 0, peakMicros: peak, capMicros: 100,
    lastCostMs: at, cleanupPending: false }) };
  const use = () => superviseRun(controller, guard, settings);
  assert.throws(() => superviseRun(controller, guard, { ...settings, environment: "staging" }));
  const observe = use(), hazards = records()[0].hazards;
  assert.equal((await observe({ runId, at, hazards })).action, "watch");
  peak = 90;
  at += 1000;
  assert.deepEqual(await observe({ runId, at, hazards }), { runId, action: "drain", reason: "reserve", confirmed: true });
  at += 1000;
  assert.equal((await observe({ runId, at, hazards: { ...hazards, unauthorizedMedia: 1 } })).reason, "hazard");
  assert.equal((await observe({ runId, at, hazards })).action, "stop");
  assert.deepEqual(calls, ["status", "status", "drain", "status", "stop", "stop"]);
  fail = true;
  assert.deepEqual(await use()({ runId, at, hazards }),
    { runId, action: "stop", reason: "unconfirmed-drain", confirmed: true });
  assert.equal((await use()({ runId, at: at - 15000, hazards })).reason, "missing-evidence");
  assert.equal((await use()({ runId, at, hazards: {} })).reason, "missing-evidence");
  const limits = { name: "dsb-studio", capacity: 500, maxDeferred: 10 };
  const watchVenue = () => superviseRun(controller, guard, { ...settings, venue: limits });
  assert.throws(watchVenue, /Approved venue/);
  Object.assign(limits, { maxSends: 20, maxSentBytes: 1024 });
  const scoped = watchVenue();
  peak = 20;
  const venue = { name: "dsb-studio", capacity: 500, runId, startMs: at, endMs: at, samples: 1, maxGapMs: 0,
    peakConnected: 0, peakOccupied: 0, peakDoors: 0, peakLocks: 0, ticks: 0, receivers: 0, rows: 0,
    deferred: 0, failures: 0, bytes: 0, wire: { sends: 0, sentBytes: 0, failed: 0, welcome: 0, welcomeBytes: 0,
      legacy: 0, legacyBytes: 0, roster: 0, rosterBytes: 0, site: 0, siteBytes: 0, voice: 0, voiceBytes: 0 } };
  assert.equal((await scoped({ runId, at, hazards, venue })).action, "watch");
  at += 1000;
  assert.equal((await scoped({ runId, at, hazards, venue })).reason, "venue", "replayed baseline");
  assert.equal(calls.at(-1), "stop");
  const watched = watchVenue();
  Object.assign(venue.wire, { sends: 1, sentBytes: 75, roster: 1, rosterBytes: 75 });
  assert.equal((await watched({ runId, at, hazards, venue })).action, "watch");
  at += 1000;
  Object.assign(venue, { endMs: at, samples: 2, maxGapMs: 2000 });
  Object.assign(venue.wire, { sends: 2, sentBytes: 90, roster: 0, rosterBytes: 0 });
  assert.equal((await watched({ runId, at, hazards, venue })).reason, "venue", "counters reset");
  for (const change of [{ sends: 21 }, { sentBytes: 1025 }, { failed: 1 }]) {
    const next = { ...venue, wire: { ...venue.wire, ...change } };
    assert.equal((await watchVenue()({ runId, at, hazards, venue: next })).reason, "venue");
  }
});

test("rule: elevated venue capacity needs measured movement, gameplay and exclusive last-seat evidence", () => {
  const chain = canary(), r = chain[4], row = r.accounting.rows[0];
  r.destinationCapacity = 200;
  assert.equal(assess(chain).decision, "hold");
  r.cases.distributed.venue = { name: "arcade", targetConnected: 150, maxDeferred: 30,
    gameplay: ref("arcade-load"), lastSeatRace: ref("two-home-admission"), roster: ref("observer"),
    voice: ref("control-deltas"), maxSends: 7000, maxSentBytes: 2000000 };
  row.venue = { name: "arcade", runId: row.runId, startMs: row.startMs, endMs: row.endMs,
    capacity: 200, peakConnected: 150, peakOccupied: 160, samples: 7, maxGapMs: 10000,
    ticks: 500, receivers: 6000, rows: 30000, bytes: 1200000, deferred: 30, failures: 0, peakDoors: 0, peakLocks: 0,
    wire: { sends: 7000, sentBytes: 2000000, failed: 0, welcome: 150, welcomeBytes: 100000, legacy: 0, legacyBytes: 0,
      roster: 300, rosterBytes: 500000, site: 0, siteBytes: 0, voice: 150, voiceBytes: 100000 } };
  const misplaced = structuredClone(r);
  const receipt = misplaced.accounting.rows[0];
  delete receipt.runId;
  assert.equal(assess([misplaced]).decision, "hold");
  receipt.venue.deferred++;
  const over = assess([misplaced]);
  assert.equal(over.decision, "revert");
  assert.ok(over.breaches.includes("gate0.accounting.distributed.venue.limits"));
  const incomplete = structuredClone(chain);
  incomplete[4].destinationCapacity = null;
  assert.equal(assess(incomplete).decision, "hold", "missing capacity does not imply a zero limit");
  incomplete[4].accounting.rows[0].venue.peakOccupied = 201;
  assert.equal(assess(incomplete).decision, "revert", "the venue exceeded its own recorded limit");
  const wire = row.venue.wire;
  assert.equal(assess(chain).decision, "advance");
  for (const update of [{ name: "dsb-studio" }, { peakConnected: 149 }, { runId: "other" }, { rows: 0 },
    { capacity: 199 }, { samples: 2 }, { maxGapMs: 15000 }, { wire: null }, { wire: { ...wire, roster: 149 } },
    { wire: { ...wire, sends: 6599 } }, { wire: { ...wire, sentBytes: 1899999 } }]) {
    const copy = structuredClone(chain);
    Object.assign(copy[4].accounting.rows[0].venue, update);
    assert.equal(assess(copy).decision, "hold", JSON.stringify(update));
  }
  for (const update of [{ peakOccupied: 201 }, { peakOccupied: null, peakConnected: 201 },
    { failures: 1 }, { deferred: 31 }, { wire: { ...wire, failed: 1 } },
    { wire: { ...wire, sends: 7001 } }, { wire: { ...wire, sentBytes: 2000001 } }]) {
    const copy = structuredClone(chain);
    Object.assign(copy[4].accounting.rows[0].venue, update);
    assert.equal(assess(copy).decision, "revert", JSON.stringify(update));
  }
  for (const key of ["gameplay", "voice", "roster", "maxSends", "maxSentBytes"]) {
    const copy = structuredClone(chain);
    delete copy[4].cases.distributed.venue[key];
    assert.equal(assess(copy).decision, "hold", key);
  }
});

test("rule: each combined canary verifies a separate complete island drain before its successor", () => {
  for (const change of [
    row => { row.islandDrain.venues.pop(); }, row => { row.islandDrain.venues = ["arcade", "arcade"]; },
    row => { row.islandDrain.venues[0] = "dsb-studio"; }, row => { row.islandDrain.homes = 0; },
    row => { delete row.islandDrain; }, row => { row.islandDrain.homes--; }, row => { row.islandDrain.passes--; },
    row => { row.islandDrain.runId = "0".repeat(32); }, row => { row.islandDrain.firstMs--; },
    row => { row.islandDrain.confirmedMs++; }, row => { row.islandDrain.confirmedMs -= 1500; }
  ]) {
    const chain = canary();
    change(chain[4].accounting.rows[0]);
    assert.equal(assess(chain).decision, "hold", String(change));
  }
});

test("rule: unmonitored or truncated work cannot advance and known cost breaches take precedence", () => {
  for (const change of [
    row => { delete row.monitor; }, row => { row.monitor.mode = "cost"; },
    row => { row.monitor.at = row.endMs + 1; },
    row => { row.actualUsd = .25; row.monitor.uncoveredMicros = 250000; }
  ]) {
    const chain = records(), r = chain[0];
    change(r.accounting.rows[0]);
    r.runUsd = r.limits.runUsd = r.accounting.rows[0].actualUsd;
    assert.equal(assess(chain).decision, "hold", String(change));
  }
  for (const change of [{ maxGapMs: 15000 }, { tailMicros: 2000001, spentMicros: null }, { spentMicros: 2000001, tailMicros: null }]) {
    const chain = records(), row = chain[0].accounting.rows[0];
    row.cleanup = null;
    Object.assign(row.monitor, change);
    assert.equal(assess(chain).decision, "revert");
  }
});
