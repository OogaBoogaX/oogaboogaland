// Run the page's actual receiver reconciliation with an in-process answerer. No microphone or WebRTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("contract: the page finishes each answer before another batch, skips withdrawals, then closes every MID", async () => {
  const code = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const apply = code.slice(code.indexOf("  const requested = id"), code.indexOf("  // Whether a voice this page receives"));
  const track = code.slice(code.indexOf('    pc.addEventListener("track"'), code.indexOf("  // The microphone sends only"));
  const silence = code.slice(code.indexOf("  const silence ="), code.indexOf("  // Whether this page plays a remote"));
  const desired = Array.from({ length: 1000 }, (_, i) => i + 1), wantedGen = new Map(desired.map(id => [id, id]));
  const subs = new Map(), sizes = [], closed = [];
  let negotiating = false, scans = 0;
  const context = {
    desired, wantedGen, subs, subsByMid: new Map(), blockedSubs: new Set(), stats: { hearing: 0 }, suppress: false, relayConfig: null, ICE: null,
    up: () => true, current() {}, emit() {}, Audio: class { pause() {} }, reflectBlocked() {},
    syncPreferences() {}, relayProbe: null, lifecycle: 1, unplug() {}, MediaStream: class { getTracks() { return []; } },
    GAIN_PLAY: false, meter() {}, playSub() {},
    setLevel() {}, heard() {}, hear() {}, nearness() {}, withinRange() {}, gathered() {},
    subPc: { connectionState: "connected", getTransceivers() { scans++; return []; }, setRemoteDescription() {},
      createAnswer() { return { sdp: "answer" }; }, setLocalDescription(a) { this.localDescription = a; } },
    async api(op, data) {
      if (op === "close") { closed.push(data.mids.length); return; }
      if (op === "renegotiate") {
        assert.ok(negotiating);
        assert.equal(data.offer, "ticket-" + sizes.length);
        negotiating = false;
        if (sizes.length === 1) wantedGen.delete(desired.pop());
        return;
      }
      assert.equal(op, "pull");
      assert.equal(negotiating, false);
      negotiating = true;
      sizes.push(data.ids.length);
      return { tracks: data.ids.map(id => ({ id, mid: String(id) })), requiresImmediateRenegotiation: true,
        offer: "ticket-" + sizes.length, sessionDescription: { sdp: "offer" } };
    }
  };
  let land;
  context.subPc.addEventListener = (name, handler) => { land = handler; };
  runInNewContext(silence + apply + "\nglobalThis.sync = apply;\nconst bind = (pc, token) => {\n" + track + "\nbind(subPc, lifecycle);", context);
  await context.sync(1);
  assert.deepEqual(sizes, [...Array(15).fill(64), 39]);
  assert.equal(negotiating, false);
  assert.deepEqual([...subs.keys()], desired);
  assert.equal(context.subsByMid.size, 999);
  const fire = mid => land({ transceiver: { mid }, track: {} });
  for (const id of desired) fire(String(id));
  fire("2");
  fire("unknown");
  assert.equal(context.stats.hearing, 999, "a duplicate track replaces its nodes without double-counting");
  desired.length = 0;
  wantedGen.clear();
  await context.sync(1);
  assert.deepEqual(closed, sizes);
  assert.equal(scans, 1);
  assert.equal(subs.size, 0);
  fire("2");
  assert.equal(context.stats.hearing, 0);
  assert.equal(context.subsByMid.size, 0);

  // Both the initial answer and its fresh-session retry are refused.
  // An empty plan on the retired receiver must not count as recovery.
  let opened = 0, answers = 0, timer;
  const call = context.api;
  Object.assign(context, {
    queue: Promise.resolve(), passive: false, RETRY_MS: 200, SLOW_RETRY_MS: 5000,
    window: { setTimeout(fn, ms) { timer = { fn, ms }; return 1; }, clearTimeout() { timer = null; } },
    openReceiver() {
      opened++;
      subs.clear();
      context.subsByMid.clear();
      context.subPc = { ...context.subPc };
    },
    async api(op, data) {
      // The third session loses the reply after allocation. Then the Room
      // reports the outstanding offer, and eventually removes every peer.
      if (op === "pull" && opened === 2) throw new Error("response lost");
      if (op === "pull" && opened === 3) {
        desired.length = 0;
        wantedGen.clear();
        throw new Error("answer pending");
      }
      const result = await call(op, data);
      if (op === "renegotiate" && ++answers <= 2) throw new Error("refused");
      return result;
    }
  });
  runInNewContext(code.slice(code.indexOf("  let retried = false"), code.indexOf("  // Close whom the room")) +
    "\nglobalThis.request = schedule;", context);
  desired.push(1);
  wantedGen.set(1, 1);
  context.request();
  await context.queue;
  for (const delay of [200, 5000, 5000, 5000]) {
    assert.equal(timer.ms, delay);
    if (!desired.length) {
      context.request();
      await context.queue;
      assert.equal(timer.ms, delay);
    }
    timer.fn();
    await context.queue;
  }
  assert.equal(opened, 4);
  assert.equal(answers, 2);
  desired.push(1);
  wantedGen.set(1, 1);
  context.request();
  await context.queue;
  assert.equal(answers, 3);
  assert.equal(context.stats.error, "");

  // The Room discarded its checkpoint on wake. Even behind a queued
  // empty plan, the reset still has to reach the page's retry timer.
  desired.length = 0;
  wantedGen.clear();
  timer = null;
  context.request();
  context.request(true);
  await context.queue;
  assert.equal(timer?.ms, 200);
  timer.fn();
  await context.queue;
  assert.equal(opened, 5);

  // After replacing an empty plan we still owe the slow retry, until
  // the new receiver has actually taken the Room's latest speakers.
  desired.push(1);
  wantedGen.set(1, 1);
  context.api = () => { throw new Error("lost reply"); };
  context.request();
  await context.queue;
  assert.equal(timer.ms, 5000);
  context.api = call;
  timer.fn();
  await context.queue;
  assert.equal(opened, 6);
  assert.equal(subs.size, 1);

  // The smaller receiver during a drain keeps the first 64 voices.
  // Both explicit capacity errors come before any provider allocation.
  for (let id = 2; id <= 64; id++) { desired.push(id); wantedGen.set(id, id); }
  context.request();
  await context.queue;
  const active = [...subs.values()];
  assert.equal(active.length, 64);
  desired.push(65);
  wantedGen.set(65, 65);
  for (const message of ["close old subscriptions first", "too many subscriptions"]) {
    context.api = () => { throw new Error(message); };
    context.request();
    await context.queue;
    assert.equal(timer.ms, 5000);
    timer.fn();
    await context.queue;
    assert.equal(opened, 6);
    assert.deepEqual([...subs.values()], active);
  }
  // A departure makes room for the missing publication on the same session.
  context.api = call;
  wantedGen.delete(desired.shift());
  context.request();
  await context.queue;
  assert.deepEqual([...subs.keys()], desired);
  assert.equal(opened, 6);
});

test("rule: publication bursts queue one successor behind an outstanding negotiation", async () => {
  const page = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const scheduler = page.slice(page.indexOf("  let retried = false"), page.indexOf("  // Close whom the room"));
  let passes = 0, release;
  const context = { queue: Promise.resolve(), lifecycle: 1, current() {}, stats: {},
    apply: async () => { if (++passes === 1) await new Promise(resolve => { release = resolve; }); } };
  runInNewContext(scheduler + "\nglobalThis.request = schedule;", context);
  for (let i = 0; i < 1000; i++) context.request();
  await Promise.resolve();
  assert.equal(passes, 1);
  for (let i = 0; i < 1000; i++) context.request();
  release();
  await context.queue;
  assert.equal(passes, 2);

  // Rejection retires the receiver. The empty plan that follows tries
  // closing a MID on that retired session before the rebuild fires.
  const timers = new Map();
  let rebuilt = 0;
  Object.assign(context, {
    window: { setTimeout(fn, ms) { timers.set(ms, fn); return ms; }, clearTimeout(ms) { timers.delete(ms); } },
    RETRY_MS: 200, SLOW_RETRY_MS: 5000, passive: false, up: () => true, emit() {},
    openReceiver() { rebuilt++; }, apply() { if (!rebuilt) throw new Error("retired"); }
  });
  context.request();
  await context.queue;
  context.request();
  await context.queue;
  assert.deepEqual([...timers.keys()], [200]);
  timers.get(200)();
  await context.queue;
  assert.equal(rebuilt, 1);
});

test("contract: explicit silence changes delivery only, a positive gain restores demand and rollback refills every slot", async () => {
  const page = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const part = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
  const code = part("  const setPlayersLevel =", "  const setRadius =") +
    part("  const setPeers =", "  let retried = false") +
    part("  const requested = id", "  // Whether a voice this page receives") +
    part("  const setPreference =", "  const volumeOf =");
  const actions = [], subs = new Map();
  let scheduled = 0, muteDuringPull = 0, now = 0, timer;
  const ctx = {
    performance: { now: () => now },
    window: { setTimeout(fn, wait) { timer = { fn, wait }; return 1; }, clearTimeout() { timer = null; } },
    preferenceOwner: 1, preferences: new Map([[2, { muted: true, volume: 1 }]]), subs,
    PREF_MAX: 32, VOLUME_MAX: 2, LISTENERS_MAX: 2304, stats: { playersLevel: 1 }, passive: false,
    suppress: false, wantedGen: new Map(), desired: [], listenerCount: null, up: () => true,
    current() {}, emit() {}, gate() {}, schedule() { scheduled++; }, subsByMid: new Map(), reflectBlocked() {}, savePreferences() {},
    playerId: id => id, syncPreferences() {}, Audio: class {}, silence() {}, setLevel() {}, heard(id) {
      return !ctx.preferences.get(id)?.muted;
    }, hear(sub, on) { sub.on = on; }, nearness() {}, withinRange() {},
    subPc: { connectionState: "connected", getTransceivers: () => [] },
    async api(op, data) {
      actions.push([op, structuredClone(data)]);
      if (op === "close") return;
      if (muteDuringPull) { ctx.muteLocal(muteDuringPull, true); muteDuringPull = 0; }
      return { tracks: data.ids.map(id => ({ id, mid: "m" + id })) };
    }
  };
  runInNewContext(code + "\nObject.assign(globalThis, { setPeers, setVolume, setPlayersLevel, muteLocal, apply });", ctx);
  const ids = [2, 3, 4];
  ctx.setPeers([], [], 1024);
  assert.equal(ctx.listenerCount, 1024);
  ctx.setPeers([], [], 2304, false, true);
  assert.equal(ctx.listenerCount, 2304);
  ctx.setPeers([], [], 2305, false, true);
  assert.equal(ctx.listenerCount, null);
  ctx.setPeers([], [], 1025);
  assert.equal(ctx.listenerCount, null, "returning to ordinary voice restores its smaller bound");
  ctx.setPeers(ids, [1, 1, 1], 3, true);
  await ctx.apply(1);
  assert.deepEqual(actions.pop(), ["pull", { ids: [3, 4] }]);
  assert.equal(ctx.listenerCount, 3);
  assert.deepEqual(ctx.desired, ids);
  ctx.muteLocal(3, true);
  assert.equal(subs.get(3).on, false, "local playback stops before the close");
  ctx.setVolume(4, 0);
  await ctx.apply(1);
  assert.deepEqual(actions.pop(), ["close", { mids: ["m3", "m4"] }]);
  const before = scheduled;
  ctx.setVolume(4, 0.001);
  assert.equal(scheduled, before + 1);
  muteDuringPull = 4;
  await ctx.apply(1);
  assert.equal(subs.get(4).on, false);
  await ctx.apply(1);
  assert.equal(subs.size, 0);
  ctx.muteLocal(2, false);
  await ctx.apply(1);
  assert.deepEqual([...subs.keys()], [2]);
  ctx.setPlayersLevel(0);
  await ctx.apply(1);
  assert.equal(subs.size, 0);
  ctx.setPlayersLevel(1);
  await ctx.apply(1);
  assert.deepEqual([...subs.keys()], [2]);
  ctx.setPeers(ids, [1, 1, 2], 3, false);
  await ctx.apply(1);
  assert.deepEqual([...subs.keys()], ids);
  assert.equal(subs.get(3).on, false, "rollback must preserve local mute");
  ctx.setPeers(ids, [1, 1, 2], 3, true);
  subs.get(2).el.srcObject = {};
  ctx.muteLocal(2, true);
  await ctx.apply(1);
  assert.equal(subs.get(2).on, false);
  assert.equal(timer.wait, 5000);
  const warm = subs.get(2);
  now += 4999;
  ctx.muteLocal(2, false);
  await ctx.apply(1);
  assert.equal(subs.get(2), warm, "no negotiation delay on a quick unmute");
  assert.equal(warm.on, true);
  now++;
  timer.fn();
  ctx.muteLocal(2, true);
  now += 5000;
  timer.fn();
  await ctx.apply(1);
  assert.equal(subs.has(2), false);
  ctx.muteLocal(2, false);
  assert.equal(timer.wait, 750);
  now += 750;
  timer.fn();
  assert.equal(ctx.suppress, false, "a delayed receiver falls back to continuous delivery");
  await ctx.apply(1);
  assert.deepEqual([...subs.keys()].sort(), ids);
  assert.equal(subs.get(3).on, false);
  assert.doesNotMatch(JSON.stringify(actions), /mute|volume|preference/);
});
