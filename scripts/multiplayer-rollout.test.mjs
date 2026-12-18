// Synthetic records exercise the local validator only. No staging activity or authority.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, template } from "./multiplayer-rollout.mjs";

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
  for (const [key, c] of Object.entries(r.cases)) {
    c.runId = "fixture-" + gate + "-" + key;
    c.evidence = ref(c.runId);
    c.target = { signedIn: [32, 4, 64, 200, 500, 1000][gate],
      hotRegion: ["pile", "hubConcentration"].includes(key) ? 200 : 3,
      voiceSessions: 3, talkers: 2, receivedStreams: 2, visible: 2, interactive: 1 };
    c.actual = { ...c.target };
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
  const chain = records();
  chain[0].drills.cleanup.passed = false;
  assert.equal(assess(chain).decision, "revert");
});
