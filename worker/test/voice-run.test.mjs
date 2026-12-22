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

async function joinAll(session, players) {
  for (let joined = 2; joined <= players; joined += 2)
    assert.deepEqual(await session.join(), { joined, late: joined < players ? 2 : 0 });
}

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
  await joinAll(s, 16);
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
    await joinAll(s, 4);
    await s.change();
    assert.equal(await s.prime(), true);
    await assert.rejects(s.sample());
    assert.equal(fences, 1);
    assert.equal(s.sampleFailure, "wrong-" + expected);
  }
});

test("regression: a missing marker fences once and reports only the kind and extent of the loss", async () => {
  for (const [kinds, code] of [[["gap"], "gap-one"], [["recent", "recent", "recent"], "recent-all"],
    [["context", "track"], "mixed-some"], [["private"], "unknown-one"], [["gone"], "rtp"], [["late"], "late-one"]]) {
    const plan = { run: "b".repeat(32), players: 4, publishers: 2, machines: 2, deadline: Date.now() + 60000 };
    let fences = 0, reads = 0;
    const s = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { fences++; } } });
    await s.begin((machine, slot) => ({ close() {}, subscribe: () => true, prime: () => true, speak: () => true,
      observe(ids) {
        const missing = Number(slot > 0 && slot <= kinds.length);
        reads++;
        if (kinds[slot - 1] === "gone") return null;
        return [{ expected: ids.length, matching: ids.length - missing, missing, missingKind: kinds[slot - 1],
          received: slot < 2 ? 1 : 2, wrong: 0, unexpected: 0, mutedOrAbsent: 0, concealed: 0, lost: 0, buffered: 1000 }, 100];
      } }));
    await joinAll(s, 4);
    await s.change();
    await s.prime();
    await assert.rejects(s.sample());
    assert.deepEqual([fences, reads, s.sampleFailure], [1, 4, code === "rtp" ? code : "missing-" + code]);
  }
});

test("regression: sound missed between two samples stops Phase B even when the tone is back", async t => {
  const plan = { run: "b".repeat(32), players: 4, publishers: 2, machines: 2, deadline: Date.now() + 60000 };
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const page = (concealed, lost, buffered) => ({ concealed, lost, buffered });
  for (const [bad, code] of [[page(8192, 0, 1003), "concealed"], [page(0, 0), null], [page(0, undefined, 1003), null]]) {
    let fences = 0, since;
    const s = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { fences++; } } });
    await s.begin((machine, slot) => ({ close() {}, subscribe: () => true, prime: () => true, speak: () => true,
      observe: ids => [{ expected: ids.length, matching: ids.length, missing: 0, received: slot < 2 ? 1 : 2,
        wrong: 0, unexpected: 0, mutedOrAbsent: 0, ...since[slot] }, 100] }));
    await joinAll(s, 4);
    await s.change();
    await s.prime();
    now += 2000;
    since = [page(0, 0, 1010), page(8191, 2, 1000), page(480, 30, 1003), page(0, 0, 640)];
    // One figure for the whole run, the worst of its pages.
    const row = await s.sample();
    assert.deepEqual([row.concealed, row.lost, row.buffered, row.matching], [8191, 30, 640, 3]);
    assert.equal(await s.change(true), 0);
    now += 2000;
    since[2] = bad;
    await assert.rejects(s.sample());
    assert.deepEqual([fences, s.sampleFailure], [1, code]);
  }
});

test("regression: Phase B cannot sample before every receiver has its first packet", async () => {
  const plan = { run: "b".repeat(32), players: 2, publishers: 2, machines: 1, deadline: Date.now() + 60000 };
  let samples = 0, fences = 0;
  async function open(last) {
    let started = false;
    const session = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { fences++; } } });
    await session.begin((machine, slot) => ({ close() {}, subscribe: () => true, speak: () => true,
      prime: () => started && slot ? last : true, rtpBytes: () => 1, sample(ids) {
        samples++;
        return { expected: ids.length, matching: ids.length, missing: 0, wrong: 0, unexpected: 0,
          received: 1, mutedOrAbsent: 0 };
      } }));
    await joinAll(session, 2);
    started = true;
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

// In series 45 six connections opened together, the provider let the last one in after three seconds
// and the start missed its five-second window.
test("regression: Phase B listeners join two to a step, and the run starts only once each has a packet", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const plan = { run: "b".repeat(32), players: 8, publishers: 2, machines: 2, deadline: 200000 };
  async function open(refuse) {
    const packets = Array.from({ length: 8 }, () => Promise.withResolvers()), asked = [];
    const seen = { fences: 0, closed: 0 };
    const session = voiceRun({ ...plan, environment: "crowd-staging", scenario: "phase-b",
      controller: { command: () => ({ plan, monitor: { samples: 1 }, mediaScenario: "phase-b" }) },
      inventory: { fence() { seen.fences++; } } });
    assert.ok(await session.begin((machine, slot) => ({ close() { seen.closed++; }, speak: () => true,
      subscribe(defer) { asked.push(slot); return defer && slot !== refuse; }, prime: () => packets[slot].promise })));
    return { session, packets, asked, seen };
  }
  const { session, packets, asked, seen } = await open();
  assert.deepEqual(asked, [], "opening the pages asks for no tracks");
  // Slot 3's packet is late, and every pair's comes only after its own step. No other pair waits for either.
  for (const joined of [2, 4, 6]) {
    assert.deepEqual(await session.join(), { joined, late: joined > 4 ? 3 : 2 });
    assert.deepEqual(asked, Array.from({ length: joined }, (_, slot) => slot));
    for (const slot of [joined - 2, joined - 1]) if (slot !== 3) packets[slot].resolve(true);
    await flush();
  }
  let row;
  const joining = session.join().then(value => { row = value; });
  packets[6].resolve(true);
  packets[7].resolve(true);
  await flush();
  t.mock.timers.tick(1499);
  await flush();
  assert.equal(row, undefined);
  t.mock.timers.tick(1);
  await joining;
  assert.deepEqual(row, { joined: 8, late: 1 });
  const last = session.join();
  await flush();
  packets[3].resolve(true);
  assert.deepEqual(await last, { joined: 8, late: 0 });
  assert.equal(asked.length, 8, "a repeated step opens nothing");
  assert.equal(await session.change(), 1);
  assert.equal(seen.fences, 0);
  await assert.rejects(session.join(), "a finished start cannot join again");
  assert.deepEqual(seen, { fences: 1, closed: 8 });
  // Nobody speaks before every page has a packet. A refused page, a second opening or a lost page
  // ends the run, even between steps.
  const early = await open();
  for (const joined of [2, 4, 6]) assert.deepEqual(await early.session.join(), { joined, late: joined });
  const waiting = early.session.join();
  await flush();
  t.mock.timers.tick(1500);
  assert.deepEqual(await waiting, { joined: 8, late: 8 });
  await assert.rejects(early.session.change());
  const refused = await open(1);
  await assert.rejects(refused.session.join());
  const again = await open();
  await assert.rejects(again.session.begin(() => ({ close() {} })));
  const lost = await open();
  assert.deepEqual(await lost.session.join(), { joined: 2, late: 2 });
  lost.packets[1].resolve(false);
  await flush();
  for (const run of [early, refused, again, lost]) assert.deepEqual(run.seen, { fences: 1, closed: 8 });
});
