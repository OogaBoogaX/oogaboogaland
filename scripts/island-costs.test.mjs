// Published scenarios in #1490, plus the boundaries where allocating an allowance twice changes the decision.
import { test } from "node:test";
import assert from "node:assert/strict";
import { campaign, compareLinks, prices, compareVenueBursts, operationsFeed, poseStorage, costSample, reportCost, denseCosts, empty, monthly, production, quote, reconcile, settle, sum, workloads } from "./island-costs.mjs";
import { mediaReserve } from "./island-costs.mjs";

test("contract: monthly totals reproduce the RPC, stream, hybrid and voice sensitivities", () => {
  const rows = monthly();
  const cost = (rpc, mix = "moderate") => rows.filter(r => r.rpcShare === rpc && r.mix === mix)
    .map(r => Math.round(r.monthlyUsd));
  assert.deepEqual(cost(1), [85, 186, 512, 1060]);
  assert.deepEqual(cost(0), [55, 127, 364, 765]);
  assert.equal(cost(0.1).at(-1), 794);
  assert.equal(cost(1, "light").at(-1), 697);
  assert.equal(cost(1, "heavy").at(-1), 2252);
  const [rpc, hybrid, streams] = rows.filter(r => r.mix === "moderate" && r.players === 1000);
  for (const r of [hybrid, streams]) {
    assert.equal(r.units.voiceGB, rpc.units.voiceGB);
    assert.equal(r.units.cpuMs, rpc.units.cpuMs);
    assert.equal(r.units.durationGBs, rpc.units.durationGBs);
  }
});

test("rule: combine buckets before charging, including shared voice and partly paid object blocks", () => {
  const half = production({ players: 200, hours: 360 });
  assert.deepEqual(sum([half, half]), production({ players: 200 }));
  assert.equal(quote(half).breakdown.media, 0);
  assert.equal(quote(half, { prior: half }).breakdown.media.toFixed(2), "43.31");
  const prior = { ...empty(), durationGBs: 400001, objectRequests: 1999999, voiceGB: 990 };
  const units = { ...empty(), durationGBs: 999999, objectRequests: 1, voiceGB: 20 };
  assert.equal(quote(units, { prior }).usd, 0.50);
  units.durationGBs++;
  units.objectRequests++;
  assert.equal(quote(units, { prior }).usd, 13.15);
  assert.equal(quote(empty(), { includePlan: true }).usd, 5);
});

test("rule: awake idle objects still cost money and incomplete meters never imply zero usage", () => {
  const idle = quote(production({ players: 0, awake: 10 }));
  assert.equal(idle.usd, 37.5);
  assert.equal(idle.usdPerPlayerHour, null);
  assert.throws(() => quote({ voiceGB: 0 }), /playerHours/);
  assert.throws(() => quote({ ...empty(), bytes: 1 }), /Unknown/);
  assert.throws(() => production({ players: 33, partitions: 1 }), /occupancy/);
  assert.throws(() => production({ players: 2, rpcShare: 1.1 }), /rpcShare/);
  assert.throws(() => production({ players: NaN }), /players/);
});

test("contract: the 12.5 hour illustration keeps its unsupported workloads and setup time visible", () => {
  const c = campaign();
  assert.equal(c.hours, 12.5);
  assert.equal(c.runs.length, 16);
  assert.equal(c.runs.at(-1).machines, 200);
  assert.equal(c.runs.at(-1).units.voiceGB, 143.28);
  assert.equal(c.runs.at(-1).exceedsTracks, true);
  assert.equal(c.runs.at(-1).review25, true);
  assert.equal(c.review150, false);
  const u = c.incremental.units;
  assert.equal(u.vmHours.toFixed(2), "173.33");
  assert.equal(u.objectRequests, 9421600);
  assert.equal(Math.round(u.durationGBs), 52992);
  assert.equal(Math.round(u.voiceGB), 263);
  assert.equal(c.incremental.usd.toFixed(2), "44.68");
  assert.equal(c.conservative.usd.toFixed(2), "70.47");
  const reduced = campaign({ jobs: workloads(16) });
  assert.equal(reduced.runs.at(-1).exceedsTracks, false);
  assert.equal(reduced.runs.at(-1).machines, 20);
  assert.equal(reduced.conservative.usd.toFixed(2), "48.88");
  const current = campaign({ jobs: workloads(199, true) });
  assert.equal(current.runs.some(r => r.exceedsSeats), false);
  assert.equal(current.runs.at(-1).exceedsTracks, true);
  assert.equal(current.incremental.units.objectRequests, 11257600);
  const smaller = campaign({ jobs: workloads(16, true) });
  assert.equal(smaller.runs.some(r => r.exceedsSeats || r.exceedsTracks), false);
  assert.equal(smaller.conservative.usd.toFixed(2), "49.18");
  assert.equal(campaign({ media: 1, kbps: 96 }).review150, true);
});

test("contract: reconcile the same run once against prior usage and retain actual player-hours", () => {
  const prior = { ...empty(), voiceGB: 999, objectRequests: 1000000 };
  const forecast = { runId: "fixture", startMs: 100, endMs: 3600100,
    units: { ...empty(), playerHours: 10, voiceGB: 1, vmHours: 2 } };
  const { objectRequests, ...otherUnits } = forecast.units;
  Object.assign(otherUnits, { playerHours: 8, vmHours: 3, voiceGB: 3, transferUsd: 2, otherUsd: 1 });
  const observed = { runId: "fixture", startMs: 100, endMs: 3600100,
    counters: { ordinary: 3, rpc: 7, received: 100, otherUnits } };
  const r = reconcile({ forecast, observed, prior });
  assert.equal(r.delta.objectRequests, 15);
  assert.equal(r.delta.playerHours, -2);
  assert.equal(r.deltaUsd, 3.50);
  assert.equal(r.actual.usdPerPlayerHour, 0.5);
  assert.throws(() => reconcile({ forecast, observed, prior, rates: {} }));
  assert.throws(() => reconcile({ forecast, observed, prior: null }), /baseline/);
  assert.throws(() => reconcile({ forecast, observed: { ...observed, endMs: 0 }, prior }), /window/);
  assert.throws(() => reconcile({ forecast, observed: { ...observed, runId: "different" }, prior }), /run/);
  otherUnits.objectRequests = objectRequests;
  assert.throws(() => reconcile({ forecast, observed, prior }), /disjoint/);
});

const settlement = (i = 1) => ({
  version: 1, source: "crowd-staging", runId: String(i).repeat(32), seed: 1482,
  players: 16, machines: 1, participating: 1, startMs: i * 60000, endMs: (i + 1) * 60000,
  monitor: { samples: 6, at: (i + 1) * 60000 - 1000, maxGapMs: 10000, spentMicros: 200000,
    tailMicros: 100000, drainAt: (i + 1) * 60000 - 500, mode: "operator" },
  cleanup: { attempts: 1, confirmedMs: (i + 1) * 60000 },
  releaseMs: (i + 1) * 60000, reason: "drained", playerMs: 840400, machineMs: 60000,
  actual: { frames: 5085, bytes: 276696, micros: 5000 }, reserved: { frames: 0, bytes: 0, micros: 0 },
  limit: { frames: 700000, bytes: 100000000, micros: 1000000 }, forecastMicros: 6000, peakLagMs: 0
});
const staged = () => ({
  prior: { ...empty(), voiceGB: 999 }, month: [{ players: 100, hours: 720 }],
  runs: [1, 2].map(i => {
    const s = settlement(i);
    const forecast = { runId: s.runId, startMs: s.startMs, endMs: s.endMs,
      units: { ...empty(), objectRequests: 300, voiceGB: 1, vmHours: 1, playerHours: s.playerMs / 3600000 } };
    const network = { runId: s.runId, startMs: s.startMs, endMs: s.endMs,
      transport: { opens: 2, messages: 110, bytes: 7000, replies: 120, failures: 1, baselines: 3, reconnects: 1 },
      balancing: { repairs: 0, moves: 1, overflows: 1 }, receivedBatches: 100, fallbackRpc: 2 };
    return { settlement: s, forecast, observed: structuredClone(forecast), network };
  })
});

test("rule: private protocol generators need their own measured request and duration evidence", () => {
  const group = staged(), run = group.runs[0];
  run.settlement.generatorHost = "durable-object";
  run.settlement.monitor.spentMicros = 0;
  run.observed.units.vmHours = 0;
  run.observed.units.durationGBs = 100;
  assert.throws(() => settle(group), /generator/);
  run.observed.generators = { machines: 1, pulses: 100, durationGBs: 8 };
  const report = settle(group);
  assert.equal(report.cases[0].generators.pulses, 100);
  assert.equal(report.reports[0].actual.units.vmHours, 0);
  for (const change of [{ machines: 2 }, { pulses: 301 }, { durationGBs: 7 }, { durationGBs: 101 }]) {
    const copy = structuredClone(group);
    Object.assign(copy.runs[0].observed.generators, change);
    assert.throws(() => settle(copy), /generator/);
  }
});

test("contract: measured transport comparisons require three distinct drains with matching quality and delivered work", () => {
  const group = staged(), detail = { trace: "sha256:" + "a".repeat(64), deliveredRows: 800, deliveredBytes: 24000,
    subscribedMs: 500, qualityPassed: true, review: "sha256:" + "b".repeat(64), unauthorized: 0, missing: 0 };
  const runs = ["rpc", "stream", "hybrid"].map((kind, i) => {
    const s = settlement(i + 1), window = { runId: s.runId, startMs: s.startMs, endMs: s.endMs };
    const { objectRequests, ...otherUnits } = group.runs[0].forecast.units;
    const n = kind === "rpc" ? 0 : kind === "hybrid" ? 80 : 100, rpc = 100 - n;
    const network = { ...window, receivedBatches: n, receivedMessages: n / 2, fallbackRpc: rpc,
      balancing: { repairs: 0, moves: 0, overflows: 0 }, transport: { opens: n ? 1 : 0, messages: n / 2, batches: n,
        bytes: n * 20, replies: n / 2, failures: 0, baselines: n ? 1 : 0, reconnects: 0 } };
    return { kind, detail: { ...detail }, settlement: s, network, forecast: { ...window, units: { ...otherUnits, objectRequests } },
      observed: { ...window, counters: { ordinary: 2, rpc, received: n, otherUnits } } };
  });
  const input = { runs, prior: group.prior, rates: prices, month: group.month };
  // The first run uses up the last free GB. Validate the later monitors
  // against the bill, then compare all three from the same starting point.
  runs[1].settlement.monitor.spentMicros = 300000;
  const { alternatives } = compareLinks(input);
  assert.equal(alternatives.stream.usd, 0.25);
  assert.equal(alternatives.hybrid.usd, 0.25);
  const over = structuredClone(input);
  over.runs[2].settlement.limit.micros = 275000;
  over.runs[2].settlement.monitor.tailMicros = 75000;
  assert.throws(() => compareLinks(over), /Incomplete or mislabelled/);
  assert.equal(alternatives.rpc.motionRequests, 100);
  assert.equal(alternatives.stream.motionRequests, 6);
  assert.equal(alternatives.hybrid.motionRequests, 25);
  for (const change of [r => { r.detail.missing++; }, r => { r.detail.subscribedMs++; }, r => { r.detail.qualityPassed = false; },
    r => { r.kind = "rpc"; }, r => { r.settlement.seed++; }, r => { r.network.fallbackRpc++; }]) {
    const copy = structuredClone(input);
    change(copy.runs[1]);
    assert.throws(() => compareLinks(copy));
  }
});

test("contract: compare only disjoint physical venue sends and apply an explicit transfer rate", () => {
  const phase = (sends, sentBytes) => ({ sends, sentBytes });
  const before = { source: "offline", name: "arcade", players: 200, homes: 32, blocked: 0, refused: 1,
    remaining: 0, frames: 600, bytes: 19700, sends: 100000, sentBytes: 5000000,
    admission: phase(2000, 3000000), changes: phase(4000, 1000000), departures: phase(1000, 400000),
    voice: { initial: phase(200, 200000), published: phase(200, 200000),
      unpublished: phase(200, 200000), unchanged: phase(0, 0) } };
  const after = structuredClone(before);
  after.voice.published = phase(200, 10000);
  after.admission = phase(200, 2000000);
  const input = { before, after, burstsPerMonth: 1000, transferUsdPerGB: 1 };
  const comparison = compareVenueBursts(input);
  assert.equal(comparison.savedSends, 1800);
  assert.equal(comparison.savedBytes, 1190000);
  assert.equal(comparison.before.transferUsd, 5);
  assert.equal(comparison.after.transferUsd, 3.81);
  assert.equal(compareVenueBursts({ ...input, transferUsdPerGB: 0 }).monthlyTransferDifferenceUsd, 0);
  for (const invalid of [{ frames: 599 }, { source: "crowd-staging" }, { voice: null }, { remaining: 1 },
    { changes: phase(0, 0) }, { sentBytes: 1 }])
    assert.throws(() => compareVenueBursts({ ...input, after: { ...after, ...invalid } }));
});

test("contract: venue budgets keep island seats, bill one Room per venue and preserve the authoritative sample", () => {
  const base = { players: 500, hours: 1 }, opt = { name: "arcade", capacity: 500, players: 350,
    gameplayRpcHz: 7, crossingRpcHz: 2, observationHz: 1, transferUsd: .05 };
  const previous = production(base), now = production({ ...base, venues: [opt] });
  assert.equal(now.objectRequests - previous.objectRequests, 36000);
  assert.ok(Math.abs(now.durationGBs - previous.durationGBs - 460.8) < 1e-8);
  assert.equal(now.transferUsd, .05);
  assert.equal(now.voiceGB, previous.voiceGB);
  assert.equal(now.playerHours, previous.playerHours);
  for (const bad of [{ name: "island:1" }, { capacity: 200 }, { capacity: 1001 }, { players: -1 }])
    assert.throws(() => production({ ...base, venues: [{ ...opt, ...bad }] }), /venue/);
  for (const second of [opt, { ...opt, name: "timechain-sphere" }])
    assert.throws(() => production({ ...base, venues: [opt, second] }), /venue/);
  const group = staged(), run = group.runs[1], runId = run.settlement.runId;
  run.islandDrain = { runId, homes: 32, passes: 2, venues: ["arcade"], firstMs: 180000, confirmedMs: 181000 };
  run.venue = { name: "arcade", runId, startMs: 120000, endMs: 179000, capacity: 200, samples: 7, maxGapMs: 10000,
    peakConnected: 16, peakOccupied: 16, peakDoors: 0, peakLocks: 0, ticks: 200, receivers: 500, rows: 8000,
    deferred: 5, bytes: 160000, failures: 1, privateKey: "redact",
    wire: { sends: 600, sentBytes: 260000, failed: 1, welcome: 16, welcomeBytes: 40000, legacy: 0,
      legacyBytes: 0, roster: 30, rosterBytes: 50000, site: 0, siteBytes: 0,
      voice: 30, voiceBytes: 5000, credential: "discard" } };
  const measured = settle(group).cases[1].venue;
  assert.equal(measured.failures, 1);
  assert.equal(measured.privateKey, undefined);
  assert.equal(measured.wire.failed, 1);
  assert.equal(measured.wire.credential, undefined);
  for (const change of [{ sentBytes: 160001 }, { sends: 550 }, { voice: 0 }, { rosterBytes: null }]) {
    const altered = structuredClone(group);
    Object.assign(altered.runs[1].venue.wire, change);
    assert.throws(() => settle(altered), /[Vv]enue/);
  }
  for (const change of [{ name: "dsb-studio" }, { maxGapMs: 15000 }, { peakConnected: 17 }, { rows: -1 },
    { startMs: 100 }, { samples: 3 }, { capacity: 32 }, { peakOccupied: 10 }]) {
    const altered = structuredClone(group);
    Object.assign(altered.runs[1].venue, change);
    assert.throws(() => settle(altered), /venue/);
  }
});

test("contract: paired layouts share account allowances and retain real overages for rollout review", () => {
  const group = staged(), report = settle(group);
  assert.equal(report.source, "crowd-staging");
  assert.equal(report.runUsd, 0.55);
  assert.equal(report.cases[1].actualUsd, 0.30);
  assert.equal(report.reports[1].prior.voiceGB, 1000);
  assert.equal(report.exceedsCap, false);
  group.runs[0].observed.units.transferUsd = 2;
  assert.equal(settle(group).exceedsCap, true);
});

test("rule: unresolved, overlapping and mixed evidence cannot become a gate report", () => {
  for (const change of [
    s => { s.source = "offline"; }, s => { s.reason = "emergency"; }, s => { s.reserved.bytes = 1; },
    s => { s.participating = 0; }, s => { s.seed++; }, s => { s.startMs--; },
    s => { s.playerMs++; }, s => { s.machineMs *= 2; }, s => { s.runId = "1".repeat(32); }
  ]) {
    const input = staged();
    change(input.runs[1].settlement);
    assert.throws(() => settle(input));
  }
  const input = staged();
  input.runs[1].observed.units.vmHours = 0;
  assert.throws(() => settle(input), /activity/);
  assert.throws(() => settle(settlement()));
});

test("contract: offline controller output stays synthetic and counts validated inputs only once", () => {
  const report = settle({ ...settlement(), source: "offline" });
  assert.equal(report.source, "offline");
  assert.equal(report.cases[0].cleanup, null);
  assert.equal(report.cases[0].network, null);
  assert.equal(report.comparison, null);
  assert.equal(report.runUsd, 0);
  assert.equal(report.reports[0].actual.units.objectRequests, 254.25);
  assert.equal(report.reports[0].actual.units.playerHours, 840400 / 3600000);
});

test("contract: price acknowledged traffic against RPC once across both layouts without rebilling sends", () => {
  const input = staged();
  input.prior.objectRequests = 999400;
  const r = settle(input);
  assert.equal(r.cases[0].network.units, 15);
  assert.equal(r.cases[0].network.rpcUnits, 102);
  assert.equal(r.reports[0].actual.units.objectRequests, 300);
  assert.equal(r.comparison.rpcRequestUnits, 774);
  assert.equal(r.comparison.differenceUsd.toFixed(2), "0.15");
  // Unresolved owner repairs must reach the gate, even when traffic was cheap.
  input.runs[0].network.balancing.repairs = 1;
  assert.equal(settle(input).cases[0].network.balancing.repairs, 1);
});

test("rule: mismatched cleanup, impossible network evidence and underreported provider meters hold a run", () => {
  for (const change of [
    r => { r.settlement.cleanup.confirmedMs = null; }, r => { r.settlement.cleanup.confirmedMs++; },
    r => { r.settlement.cleanup.attempts = 0; }, r => { r.network.runId = "2".repeat(32); },
    r => { r.network.startMs++; }, r => { r.network.transport.reconnects = 3; },
    r => { delete r.network.balancing.repairs; }, r => { r.network.receivedBatches = 111; },
    r => { r.network.fallbackRpc = 301; }, r => { r.network.transport.bytes = 0; }
  ]) {
    const input = staged();
    change(input.runs[0]);
    assert.throws(() => settle(input), String(change));
  }
  const input = staged(), observed = input.runs[0].observed;
  const { objectRequests, ...otherUnits } = observed.units;
  delete observed.units;
  observed.counters = { ordinary: objectRequests, rpc: 2, received: 219, otherUnits };
  assert.throws(() => settle(input), /Network/);
  observed.counters.received++;
  assert.equal(settle(input).cases[0].network.units, 15);
});

test("contract: multiplexing reduces open links while each changed owner still reaches every receiver", () => {
  const input = { ...settlement(), source: "offline", players: 1000 };
  input.network = { runId: input.runId, startMs: input.startMs, endMs: input.endMs,
    transport: { opens: 187, messages: 1024, bytes: 668707, replies: 1024, failures: 1, baselines: 993, reconnects: 1 },
    balancing: { repairs: 0, moves: 0, overflows: 30 }, receivedBatches: 1024, fallbackRpc: 0,
    lifecycle: { outside: 1000, owners: 32, observers: 32, minOthers: 999, peakLinks: 186,
      maxIncoming: 6, maxOutgoing: 6, restoredObservers: 31, linkRecoveryMs: 950,
      linksLeft: 0, seatsLeft: 0, resumes: 1, replacements: 1, staleRejected: 2, repaired: 1, repairMs: 1012 } };
  const report = settle(input);
  assert.equal(report.cases[0].network, null);
  assert.equal(report.offlineRouting.units, 289.4);
  assert.equal(report.reports[0].actual.units.objectRequests, 543.65);
  const sensitivity = report.offlineRouting.sensitivity;
  assert.equal(sensitivity.pairs, 992);
  assert.equal(sensitivity.awake, 68);
  assert.equal(sensitivity.monthly[2].batches, 25712640000);
  assert.ok(sensitivity.monthly[2].streamUsd < sensitivity.monthly[2].rpcUsd);
  assert.equal(report.runUsd, 0);
  input.network.lifecycle.observers++;
  assert.throws(() => settle(input), /lifecycle/);
  assert.throws(() => denseCosts({ outside: 1000, owners: 31, peakLinks: 180 }), /dimensions/);
});

test("rule: staged lifecycle evidence keeps leaks visible and discards private fixture fields", () => {
  const group = staged();
  group.runs[0].network.lifecycle = { outside: 16, owners: 2, observers: 2, minOthers: 15, peakLinks: 2,
    maxIncoming: 1, maxOutgoing: 1, restoredObservers: 1, linkRecoveryMs: 950, linksLeft: 1, seatsLeft: 1,
    resumes: 1, replacements: 1, staleRejected: 2, repaired: 1, repairMs: 1012, session: "fixture-ignored" };
  const report = settle(group);
  assert.equal(report.offlineRouting, null);
  assert.equal(report.cases[0].network.lifecycle.seatsLeft, 1);
  assert.ok(!JSON.stringify(report).includes("fixture-ignored"));
});

test("contract: price a cumulative reading and unbilled tail once across a billing boundary", async () => {
  const { objectRequests, ...otherUnits } = empty();
  const input = { runId: "1".repeat(32), startMs: 60000, at: 65000, prior: { ...empty(), objectRequests: 999999 },
    counters: { ordinary: 1, rpc: 0, received: 1, otherUnits }, tail: { ...empty(), objectRequests: 5000, vmHours: .5 } };
  const expected = { run: input.runId, startMs: 60000, at: 65000, spentMicros: 150000, tailMicros: 125000 };
  let sent;
  assert.deepEqual(await reportCost({ observe(row) { sent = row; return true; } }, input), expected);
  assert.deepEqual(sent, expected);
  await assert.rejects(reportCost({ observe: () => false }, input), /refused/);
  assert.throws(() => costSample({ ...input, tail: null }), /observation/);
  assert.throws(() => costSample({ ...input, at: 59999 }), /observation/);
  input.counters.received = -1;
  assert.throws(() => costSample(input), /disjoint/);
});

test("contract: provider windows meter SQLite rows once, forward physical CPU and stop on a partial reading", async t => {
  const run = "a".repeat(32), startMs = 60000;
  let now = startMs + 2000, calls = 0;
  t.mock.method(Date, "now", () => now);
  const storage = { freeWrites: 4, freeReads: 2, writeMillion: 1, readMillion: .5 };
  const send = operationsFeed({ observe() { calls++; return true; } }, {
    reportIslandUsage(sample) {
      assert.equal(sample.startMs, now - 2000);
      assert.equal(sample.owners[0].private, undefined);
      return { status: calls === 1 ? "ready" : "partial", accepted: 1, expected: 1 };
    }
  }, { runId: run, startMs, prior: empty(), storage });
  const row = { owner: 2, requests: 5, errors: 0, cpuMs: 35, wallMs: 42,
    rowsRead: 4, rowsWritten: 6, durationGBs: .25, private: "not forwarded" };
  const { objectRequests, ...otherUnits } = empty();
  const input = { run, start: startMs, end: now, owners: [row], tail: empty(),
    counters: { ordinary: 5, rpc: 0, received: 0, otherUnits: { ...otherUnits, durationGBs: .5 } },
    rows: { inputBatches: 4, frameWrites: 4, rowsRead: 4, rowsWritten: 6 } };
  const report = await send(input);
  assert.equal(report.sqlite.unassignedWrites, 2);
  assert.equal(report.cpuMs, 35);
  assert.equal(report.counters.otherUnits.cpuMs, 0);
  assert.equal(report.reading.spentMicros, 3);
  assert.throws(() => poseStorage({ ...storage, ...input.rows, rowsWritten: 3 }), /storage/);
  // Saves are fewer than batches in a moving crowd, and a transfer can save without one.
  for (const [inputBatches, frameWrites] of [[95, 1], [0, 2]]) {
    const priced = poseStorage({ ...storage, ...input.rows, inputBatches, frameWrites });
    assert.deepEqual([priced.inputBatches, priced.frameWrites, priced.unassignedWrites], [inputBatches, frameWrites, 6 - frameWrites]);
  }
  now += 2000;
  input.counters.ordinary += 5;
  input.counters.otherUnits.durationGBs += .5;
  input.rows.rowsRead += 4;
  input.rows.rowsWritten += 6;
  await assert.rejects(send({ ...input, start: now - 2000, end: now }), /CPU delivery/);
  await assert.rejects(send(input), /unavailable/);
  assert.equal(calls, 2);
});

test("rule: batches that keep arriving with no save end a run, but one lost first receipt does not", async t => {
  const runId = "b".repeat(32), startMs = 60000;
  let now = startMs;
  t.mock.method(Date, "now", () => now);
  const { objectRequests, ...otherUnits } = empty();
  // Each step is one two-second window: the run's total batches and saves at its end.
  const run = async steps => {
    now = startMs;
    const send = operationsFeed({ observe: () => true }, {
      reportIslandUsage: () => ({ status: "ready", accepted: 1, expected: 1 })
    }, { runId, startMs, prior: empty(), storage: { freeWrites: 0, freeReads: 0, writeMillion: 1, readMillion: 1 } });
    for (const [n, [inputBatches, frameWrites]] of steps.entries()) {
      now += 2000;
      await send({ run: runId, start: now - 2000, end: now, tail: empty(),
        owners: [{ owner: 1, requests: 1, errors: 0, cpuMs: 1, wallMs: 1, rowsRead: 0, rowsWritten: 0, durationGBs: 0 }],
        counters: { ordinary: n + 1, rpc: 0, received: 0, otherUnits },
        rows: { inputBatches, frameWrites, rowsRead: 0, rowsWritten: 100 } });
    }
  };
  // Players first move eight seconds in, and the first receipt is lost.
  const rest = [[0, 0], [0, 0], [0, 0], [0, 0]];
  await run([...rest, [20, 0], [40, 0], [60, 0], [80, 1], [100, 1]]);
  // They move once and leave before the next receipt.
  await run([...rest, [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0]]);
  await assert.rejects(run([...rest, [20, 0], [40, 0], [60, 0], [80, 0], [100, 0]]), /Missing pose saves/);
});

test("rule: reconcile observed supervision and two-pass drain without hiding a reserve shortfall", () => {
  const group = staged(), run = group.runs[1];
  run.islandDrain = { runId: run.settlement.runId, firstMs: 180000, confirmedMs: 181100, homes: 32, passes: 2 };
  run.islandDrain.venues = ["arcade", "timechain-sphere"];
  run.settlement.monitor.tailMicros = 50000;
  const r = settle(group).cases[1];
  assert.equal(r.islandDrain.confirmedMs, 181100);
  assert.deepEqual(r.islandDrain.venues, run.islandDrain.venues);
  assert.equal(r.monitor.uncoveredMicros, 50000);
  for (const change of [{ samples: 1 }, { maxGapMs: 15000 }, { spentMicros: 400000 }, { at: 120001 }, { mode: "lost" }]) {
    const altered = structuredClone(group);
    Object.assign(altered.runs[1].settlement.monitor, change);
    assert.throws(() => settle(altered), /supervision/);
  }
  for (const change of [{ runId: "0".repeat(32) }, { homes: 31 }, { venues: ["arcade", "arcade"] }, { venues: ["private"] }, { passes: 1 }, { firstMs: 179999 }, { confirmedMs: 180500 }]) {
    const altered = structuredClone(group);
    Object.assign(altered.runs[1].islandDrain, change);
    assert.throws(() => settle(altered), /drain/);
  }
});

test("contract: bill received envelopes once and keep unpacked RPC work independent", () => {
  const group = staged();
  const batch = group.runs[0].network;
  batch.transport.batches = 410;
  batch.receivedBatches = 400;
  batch.receivedMessages = 100;
  const priced = settle(group).cases[0].network;
  assert.equal(priced.units, 15);
  assert.equal(priced.rpcUnits, 402);
  assert.equal(priced.receivedMessages, 100);
  for (const change of [
    n => { delete n.receivedMessages; }, n => { delete n.transport.batches; },
    n => { n.receivedMessages = 49; }, n => { n.receivedMessages = 111; },
    n => { n.transport.batches = 409; }, n => { n.transport.batches = 481; }
  ]) {
    const alternate = structuredClone(group);
    change(alternate.runs[0].network);
    assert.throws(() => settle(alternate), /physical/);
  }
  const { partitioned } = denseCosts({ outside: 1000, owners: 32, peakLinks: 186 }).monthly[2];
  assert.equal(partitioned.awake, 100);
  assert.equal(denseCosts({ outside: 1000, owners: 48, peakLinks: 250 }).monthly[2].partitioned.awake, 132);
  assert.throws(() => denseCosts({ outside: 1000, owners: 65, peakLinks: 300 }), /dimensions/);
  assert.equal(partitioned.minimumMessages, 186);
  assert.ok(partitioned.packedUsd < partitioned.streamUsd && partitioned.streamUsd < partitioned.rpcUsd);
});

test("rule: audio tail covers the full published matrix, missing bytes and browser teardown", () => {
  const policy = { publishers: 200, kbps: 80, shutdownMs: 10000, machines: 20 };
  const audio = { at: 13000, billedThrough: 11000, unknown: 0, sessions: 1600, tracks: 40000,
    receivers: 200, publishers: 200, rtpBytes: 30000000, providerBytes: 10000000 };
  const reserve = (change, tail = empty()) =>
    mediaReserve(policy, { ...audio, ...change }, 11000, 13000, { voiceGB: .01 }, tail);
  assert.equal(reserve({}).voiceGB, 4.796);
  assert.equal(reserve({}).vmHours, 1 / 15);
  assert.equal(reserve({}, { ...empty(), voiceGB: 6 }).voiceGB, 6);
  for (const change of [{ at: 10000 }, { billedThrough: 14000 }, { sessions: 1601 }, { unknown: 1 },
    { publishers: 199 }, { receivers: 199 }, { providerBytes: 10000001 }])
    assert.throws(() => reserve(change), /media/);
});
