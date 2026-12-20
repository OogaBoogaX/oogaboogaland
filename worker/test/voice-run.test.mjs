// Synthetic browser peers and a private controller. No real media.
import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceRun } from "../crowd/voice-run.js";

test("contract: approved linked groups share a publication barrier and stop on incomplete receiver counters", async t => {
  let now = 1000, opened = 0, stopped = 0, closed = 0, fenced = 0, bytes = 4;
  t.mock.method(Date, "now", () => now);
  const run = "a".repeat(32), config = { run, scenario: "linked", environment: "crowd-staging",
    deadline: 900000, machines: 3, controller: { async command(name, op) {
      if (op === "stop") stopped++;
      return { monitor: { samples: 1 }, plan: { run, players: 200, machines: 3, publishers: 100, deadline: 900000 } };
    } }, inventory: { async fence() { fenced++; } } };
  assert.throws(() => voiceRun({ ...config, environment: "production" }));
  const session = voiceRun(config);
  const seen = new Set(), speaking = new Set();
  assert.ok(await session.begin((machine, slot) => {
    assert.ok(slot >= Math.floor(machine * 200 / 3) && slot < Math.floor((machine + 1) * 200 / 3));
    opened++;
    return { close() { closed++; }, subscribe() { seen.add(slot); return opened === 200; },
      speak(on) { if (on) speaking.add(slot); else speaking.delete(slot); return true; },
      rtpBytes() { return bytes; }, sample(ids) {
        for (const n of ids) assert.ok(n !== slot && speaking.has(n) && Math.floor(slot % 100 / 5) === Math.floor(n / 5));
        return { expected: ids.length, matching: ids.length, missing: 0, wrong: 0, unexpected: 0,
          received: slot < 100 ? 4 : 5, mutedOrAbsent: 0 };
      } };
  }));
  assert.equal(seen.size, 200);
  assert.equal(await session.change(), 30);
  const result = await session.sample();
  assert.equal(result.matching, 270);
  assert.equal(result.rtpBytes, 800);
  now += 3000;
  assert.equal(await session.change(true), 0);
  assert.equal((await session.sample()).matching, 0);
  now += 100;
  bytes--;
  await assert.rejects(session.sample());
  assert.equal(session.sampleFailure, "rtp");
  session.stop();
  assert.deepEqual([stopped, fenced, closed], [1, 1, 200]);
});

test("rule: Phase B rotates two sources and stops on a missing subscribed signal", async t => {
  let now = 1000, stopped = 0, missing = false;
  t.mock.method(Date, "now", () => now);
  const plan = { run: "b".repeat(32), players: 16, publishers: 2, machines: 3, deadline: 2000000 };
  const config = { ...plan, environment: "crowd-staging", scenario: "phase-b",
    controller: { command(name, op) {
      if (op === "stop") stopped++;
      return { plan, monitor: { samples: 1 }, mediaScenario: "phase-b" };
    } }, inventory: { fence() {} } };
  assert.throws(() => voiceRun({ ...config, players: 200 }));
  const s = voiceRun(config);
  const active = new Set();
  assert.ok(await s.begin((machine, slot) => {
    assert.ok(slot >= Math.floor(machine * 16 / 3) && slot < Math.floor((machine + 1) * 16 / 3));
    return { close() {}, subscribe: defer => defer, prime: () => true, rtpBytes: () => now, speak(on) {
      if (on) active.add(slot); else active.delete(slot);
      return true;
    }, sample(ids) {
      assert.deepEqual(ids, [...active].filter(n => n !== slot));
      return { expected: ids.length, matching: missing ? 0 : ids.length, missing: missing ? ids.length : 0,
        received: slot < 2 ? 1 : 2, wrong: 0, unexpected: 0, mutedOrAbsent: 0 };
    } };
  }));
  await s.change();
  assert.equal(await s.prime(), true);
  assert.equal((await s.sample()).matching, 15);
  now += 903000;
  await s.change();
  assert.ok(active.has(1));
  assert.equal((await s.sample()).receivers, 16);
  now += 100;
  missing = true;
  await assert.rejects(s.sample());
  assert.equal(s.sampleFailure, "missing");
  assert.equal(stopped, 1);
});

test("regression: a wrong Phase B signal fences the run and retains only an aggregate category", async () => {
  for (const [labels, expected] of [[["near", "near"], "near"], [["publisher", "publisher"], "publisher"],
    [["other", "near"], "mixed"], [["private", "private"], "other"]]) {
    const plan = { run: "b".repeat(32), players: 4, publishers: 2, machines: 2, deadline: Date.now() + 60000 };
    let fences = 0;
    const s = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { fences++; } } });
    assert.ok(await s.begin((machine, slot) => ({ close() {}, subscribe: () => true, prime: () => true,
      rtpBytes: () => 1, speak: () => true, sample(ids) {
        const wrong = slot >= 2 ? 1 : 0;
        return { expected: ids.length, matching: ids.length - wrong, missing: 0, received: slot < 2 ? 1 : 2,
          wrong, wrongBand: labels[slot - 2], unexpected: 0, mutedOrAbsent: 0 };
      } })));
    await s.change();
    assert.equal(await s.prime(), true);
    await assert.rejects(s.sample());
    assert.equal(fences, 1);
    assert.equal(s.sampleFailure, "wrong-" + expected);
  }
});

test("regression: Phase B cannot sample before every receiver has its first packet", async () => {
  const plan = { run: "b".repeat(32), players: 2, publishers: 2, machines: 1, deadline: Date.now() + 60000 };
  let samples = 0, fences = 0;
  async function open(last) {
    const session = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { fences++; } } });
    await session.begin((machine, slot) => ({ close() {}, subscribe: () => true, speak: () => true,
      prime: () => slot ? last : true, rtpBytes: () => 1, sample(ids) {
        samples++;
        return { expected: ids.length, matching: ids.length, missing: 0, wrong: 0, unexpected: 0,
          received: 1, mutedOrAbsent: 0 };
      } }));
    await session.change();
    return session;
  }
  const skipped = await open(true);
  await assert.rejects(skipped.sample());
  assert.equal(skipped.sampleFailure, "unprimed");
  const expired = await open(false);
  await assert.rejects(expired.prime());
  assert.equal(fences, 2);
  let admit, complete = false;
  const delayed = await open(new Promise(resolve => { admit = resolve; }));
  const ready = delayed.prime().then(ok => { complete = ok; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(complete, false);
  assert.equal(samples, 0);
  admit(true);
  await ready;
  assert.equal(complete, true);
  assert.equal((await delayed.sample()).matching, 1);
  assert.equal(samples, 2);
  delayed.stop();
});
