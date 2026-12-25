// Contract #1489. Entirely synthetic assignment and counter data. Never open a socket or microphone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryModel, egressWindow, receivePlan } from "../../scripts/voice-egress.mjs";

const window = () => egressWindow({ start: 100, end: 1100, publishers: 3, receivers: 2 });
const state = { ms: 1000, eligible: true, subscribed: true, audible: true, speech: true };
const before = { id: "private-stat", ssrc: 12345678, bytesReceived: 400, headerBytesReceived: 20, packetsReceived: 4, packetsLost: 1, concealedSamples: 3 };
const after = { ...before, bytesReceived: 1400, headerBytesReceived: 100, packetsReceived: 13, packetsLost: 2, concealedSamples: 9, jitter: .03 };

test("the control keeps every eligible publication and the experiment respects only explicit local silence", () => {
  const eligible = [{ id: 1, gen: 1, linked: true }, { id: 2, gen: -1, oc: true }, { id: 3, gen: 4, outOfRange: true },
    { id: 4, gen: 1, publisherMuted: true }, { id: 5, gen: 7, duelMuted: true }, { id: 6, gen: 8, speech: false }];
  const local = new Map([[1, { muted: true }], [2, { volume: 0 }], [3, { volume: .00001 }]]);
  assert.deepEqual(receivePlan(eligible, [], local).pull, [1, 2, 3, 4, 5, 6]);
  const quiet = receivePlan(eligible, eligible, local, true);
  assert.deepEqual(quiet.close, [1, 2]);
  assert.deepEqual(quiet.keep, [3, 4, 5, 6]);
  assert.deepEqual([quiet.eligible, quiet.demand, quiet.withheld], [6, 4, 2]);
  assert.deepEqual(receivePlan(eligible, eligible.slice(2), local, false).pull, [1, 2], "rollback resumes all");
  local.clear();
  assert.deepEqual(receivePlan(eligible, eligible.slice(2), local, true).pull, [1, 2], "no unmute delay in the plan");
});

test("a new decision after a delayed pull discards revocations, replaced generations and newly muted tracks", () => {
  const first = [{ id: 1, gen: 1 }, { id: 2, gen: 1 }, { id: 3, gen: -8 }];
  const local = new Map();
  assert.deepEqual(receivePlan([...first, first[0]], [], local, true).pull, [1, 2, 3]);
  local.set(3, { muted: true });
  const latest = [{ id: 2, gen: 2 }, first[2]];
  const plan = receivePlan(latest, first, local, true);
  assert.deepEqual(plan.close, [1, 2, 3]);
  assert.deepEqual(plan.pull, [2]);
  assert.deepEqual(plan.keep, []);
  assert.throws(() => receivePlan([...first, latest[0]], [], local), /conflicting/);
});

test("the 200-player case reports all 199 speakers and flags capacity without substituting a subset", () => {
  const all = Array.from({ length: 199 }, (_, i) => ({ id: i + 1, gen: 1 }));
  const p = receivePlan(all, [], new Map(), true);
  assert.equal(p.pull.length, 199);
  assert.ok(p.capacityExceeded);
  const local = new Map(all.slice(64).map((s) => [s.id, { muted: true }]));
  const limited = receivePlan(all, [], local, true);
  assert.equal(limited.capacityExceeded, false);
  assert.equal(limited.allEligibleExceedLimit, true, "temporary mutes cannot establish the full listening envelope");
  assert.deepEqual(deliveryModel({ publishers: 200, receivers: 200, both: 200, kbps: 48, seconds: 3600 }),
    { subscriptions: 39800, peak: 199, capacityExceeded: true, modeledGB: 859.68 });
  assert.equal(deliveryModel({ publishers: 4, receivers: 11, both: 3, kbps: 48, seconds: 10 }).subscriptions, 41);
  assert.throws(() => deliveryModel({ publishers: 1, receivers: 2, both: 2, kbps: 48, seconds: 1 }));
});

test("overlapping reasons count once and aggregate reports cannot reveal input identities or message fields", () => {
  const sample = window();
  sample.observe({ ...state, audible: false, locallyMuted: true, volume: 0, oc: true, linked: true, sdp: "private-sdp" }, before, after);
  sample.observe({ ...state, linked: true, outOfRange: true }, before, after);
  sample.observe({ ...state, audible: false, subscribed: false, volume: 0 });
  const report = sample.report({ start: 100, end: 1100, bytes: 2300 });
  assert.deepEqual(Object.keys(report.reasons), ["localMute", "speech", "zeroVolume"]);
  assert.equal(report.contexts.linked.payloadBytes, 2000);
  assert.deepEqual([report.total.eligibleMs, report.total.subscribedMs, report.total.arrivingMs, report.total.audibleMs,
    report.total.speechMs, report.missingSpeechMs], [3000, 2000, 2000, 1000, 3000, 0]);
  assert.deepEqual([report.rtpBytes, report.providerMinusRtpBytes, report.rtpKbps], [2160, 140, 17.28]);
  assert.deepEqual([report.lossFraction, report.maxJitterSeconds, report.concealedSamples], [.1, .03, 12]);
  assert.doesNotMatch(JSON.stringify(report), /private|12345678|sdp|ssrc/);
  assert.throws(() => sample.report({ start: 101, end: 1100, bytes: 2300 }), /window/);
});

test("reset streams and unavailable headers leave reconciliation unknown and playback failures stay visible", () => {
  const sample = window();
  assert.equal(sample.report().rtpBytes, null);
  sample.observe({ ...state, eligible: false, duplicate: true }, before, { ...after, headerBytesReceived: undefined });
  assert.equal(sample.report().rtpBytes, null);
  sample.observe({ ...state, audible: false }, before, { ...after, bytesReceived: 0 });
  sample.observe(state, before, { ...after, ssrc: 22 });
  const row = sample.report({ start: 100, end: 1100, bytes: 2300 });
  assert.equal(row.invalidMs, 2000);
  assert.equal(row.providerMinusRtpBytes, null);
  assert.deepEqual([row.forbiddenMs, row.forbiddenTrafficMs, row.missingSpeechMs, row.duplicateMs], [1000, 1000, 1000, 1000]);
});
