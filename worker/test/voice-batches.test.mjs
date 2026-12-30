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
    GAIN_PLAY: false, meter() {}, playSub() {}, BL: { net: { state: { room: "live" } } },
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

  // A speaker their own Room refused costs only that voice. One missing with no word is a failure.
  const pulled = context.api;
  desired.push(1, 2);
  wantedGen.set(1, 1); wantedGen.set(2, 2);
  let named = [1];
  context.api = async op => op === "pull" ? { tracks: subs.has(2) ? [] : [{ id: 2, mid: "2" }], refused: named } : {};
  await context.sync(1);
  assert.deepEqual([...subs.keys()], [2]);
  named = undefined;
  await assert.rejects(context.sync(1), /voice pull incomplete/);
  desired.length = 0;
  wantedGen.clear();
  await context.sync(1);
  context.api = pulled;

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

test("regression: a busy service costs no voice that plays, and passes slow down before the request limit", async () => {
  const page = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const part = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
  const subs = new Map(), calls = [], timers = [], refused = {};
  let now = 0, opened = 0, status = 0, missing = 0, asks = 0, onPull = null;
  const pc = { connectionState: "connected", getTransceivers: () => [], setRemoteDescription() {}, createAnswer: () => ({ sdp: "answer" }),
    setLocalDescription(a) { this.localDescription = a; } };
  const context = {
    desired: [1, 2], wantedGen: new Map([[1, 1], [2, 2]]), subs, subsByMid: new Map(), blockedSubs: new Set(), stats: {},
    suppress: false, passive: false, preferences: new Map(), relayConfig: null, ICE: null, lifecycle: 1, queue: Promise.resolve(),
    RETRY_MS: 200, SLOW_RETRY_MS: 5000, CONNECT_MS: 9999, performance: { now: () => now }, AbortController, requests: new Set(),
    window: { setTimeout(fn, ms) { return timers.push({ fn, ms }); }, clearTimeout(id) { if (id) timers[id - 1] = null; } },
    BL: { net: { state: { room: "live" } } }, up: () => true, current() {}, emit() {}, reflectBlocked() {}, syncPreferences() {}, unplug() {},
    Audio: class { pause() {} }, setLevel() {}, nearness() {}, withinRange() {}, heard() {}, hear() {}, gathered() {},
    subPc: pc,
    async openReceiver() { opened++; subs.clear(); context.subsByMid.clear(); context.subPc = null; await context.open(); context.subPc = pc; },
    async fetch(url, { body }) {
      const op = url.split("/").pop(), sent = JSON.parse(body);
      calls.push(op + " " + (sent.ids || sent.mids || ""));
      asks++;
      const no = refused[op];
      if (op === "pull" && onPull) { onPull(); onPull = null; }
      return { ok: !no, status: no || 200, json: async () => { if (no === 429) throw new Error("plain text");
        return no ? { error: no === 503 ? "media cleanup backlog; try later" : "answer pending" } :
          { tracks: (sent.ids || []).filter(id => id !== missing).map(id => ({ id, mid: "m" + id + "-" + calls.length })) }; } };
    }
  };
  runInNewContext(part("  const silence =", "  // Whether this page plays a remote") + part("  const api = async", "  // Keep the direct candidates") +
    part("  let retried = false", "  // Close whom the room") + part("  const requested = id", "  // Whether a voice this page receives") +
    "\nglobalThis.request = schedule; globalThis.open = () => api('session');", context);
  const pass = async () => { context.request(); await context.queue; };
  const list = ids => { context.desired = ids; context.wantedGen.clear(); for (const id of ids) context.wantedGen.set(id, id); };
  await pass();
  assert.deepEqual([...subs.keys()], [1, 2]);
  const first = subs.get(1);

  // The Room did nothing with either request. What plays goes on, and the open close is asked for again first.
  for (status of [429, 503]) {
    refused.pull = status;
    list([1, 2, 3]);
    await pass();
    assert.deepEqual([...subs.keys()], [1, 2]);
    assert.equal(timers.findLast(Boolean).ms, 5000);
    delete refused.pull;
  }
  await pass();
  const gone = subs.get(2).mid;
  refused.close = 429;
  list([1, 3, 4]);
  await pass();
  assert.deepEqual([...subs.keys()], [1, 3]);
  delete refused.close;
  calls.length = 0;
  await pass();
  assert.deepEqual(calls, ["close " + gone, "pull 4"]);
  assert.deepEqual([...subs.keys()], [1, 3, 4]);
  await pass();
  assert.equal(calls.length, 2, "a confirmed close is not repeated");
  assert.equal(subs.get(1), first);
  assert.equal(opened, 0);

  // Thirty requests within a minute are free. Each one after that adds a twentieth of a second to the gap before the next pass, up to two and a half seconds.
  // Each time someone leaves and someone comes, which is two requests.
  const gaps = [];
  let id = 4, free = 0, gap = null;
  for (let tries = 0; tries < 60; tries++) {
    const before = calls.length;
    list([1, 3, ++id]);
    context.request();
    for (let i = 0; i < 40; i++) await null;
    if (calls.length > before) { free = asks; continue; }
    gap = timers.findLast(Boolean);
    if (gaps.push(gap.ms) === 27) break;
    now += gap.ms;
    gap.fn();
    await context.queue;
  }
  assert.equal(free, 31);
  assert.deepEqual(gaps, [...Array.from({ length: 25 }, (_, i) => 50 + i * 100), 2500, 2500]);

  // The pass that waits takes up everything since.
  const sent = calls.length;
  for (const more of [100, 101, 102]) { context.desired.push(more); context.wantedGen.set(more, more); context.request(); }
  now += gap.ms;
  gap.fn();
  await context.queue;
  assert.equal(calls.length, sent + 2);
  assert.equal(calls.at(-1), "pull " + [id, 100, 101, 102]);

  // The socket drops during the gap. The Room would refuse a request without its token, and lists everyone after its welcome.
  const wait = async id => {
    list([...context.desired, id]);
    context.request();
    for (let i = 0; i < 40; i++) await null;
    return timers.findLast(Boolean);
  };
  let woken = await wait(110);
  context.BL.net.state.room = "connecting";
  now += woken.ms;
  woken.fn();
  await context.queue;
  assert.equal(calls.length, sent + 2);
  context.BL.net.state.room = "live";
  await pass();
  assert.equal(calls.at(-1), "pull 110");
  assert.equal(opened, 0);

  // Someone publishes again while the pull for them is out, so the Room delivers nothing. The next pass takes the new one, and nothing is rebuilt.
  now += gap.ms;
  const playing = [...subs.values()], due = timers.length;
  missing = 105;
  onPull = () => { context.wantedGen.set(105, 1105); context.request(); };
  list([...context.desired, 105]);
  context.request();
  for (let i = 0; i < 80; i++) await null;
  assert.ok(!timers.slice(due).some(t => t?.ms === 200));
  missing = 0;
  now += gap.ms;
  timers.findLast(Boolean).fn();
  await context.queue;
  assert.equal(calls.at(-1), "pull 105");
  assert.equal(subs.get(105).gen, 1105);
  assert.ok(playing.every(s => subs.get(s.id) === s));
  assert.equal(opened, 0);

  // The receiver is lost, and its rebuild falls due while a pass still waits. Only the new receiver is asked, once, for everyone and without a gap.
  now += gap.ms;
  refused.pull = 409;
  list([...context.desired, 111]);
  await pass();
  const rebuild = timers.findLast(Boolean);
  assert.equal(rebuild.ms, 200);
  delete refused.pull;
  woken = await wait(112);
  rebuild.fn();
  calls.length = 0;
  now += woken.ms;
  woken.fn();
  for (let i = 0; i < 80; i++) await null;
  assert.equal(opened, 1);
  assert.deepEqual(calls, ["session ", "pull " + context.desired]);

  // A voice that stays away though nothing changed costs the receiver. If the new one is refused as well, the next try keeps the gap.
  now += gap.ms;
  missing = 113;
  list([...context.desired, missing]);
  await pass();
  const again = timers.findLast(Boolean);
  assert.equal(again.ms, 200);
  refused.session = 429;
  calls.length = 0;
  again.fn();
  for (let i = 0; i < 80; i++) await null;
  assert.deepEqual(calls, ["session "]);
  missing = 0;
  delete refused.session;
  now += gap.ms;
  timers.findLast(Boolean).fn();
  await context.queue;
  assert.deepEqual(calls, ["session ", "session ", "pull " + context.desired]);

  // A quiet minute gives the free requests back.
  now += 60001;
  context.desired.push(103);
  context.wantedGen.set(103, 103);
  await pass();
  now += 1;
  context.desired.push(104);
  context.wantedGen.set(104, 104);
  await pass();
  assert.equal(calls.length, 5);
  assert.equal(opened, 3);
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
    PREF_MAX: 32, VOLUME_MAX: 2, LISTENERS_MAX: 2304, stats: { playersLevel: 1 }, passive: false, BL: { net: { state: { room: "live" } } },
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
