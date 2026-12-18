// Run the page's actual receiver reconciliation with an in-process answerer. No microphone or WebRTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("contract: the page finishes each answer before another batch, skips withdrawals, then closes every MID", async () => {
  const code = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const apply = code.slice(code.indexOf("  const requested = id"), code.indexOf("  // How many remote voices have media arriving"));
  const desired = Array.from({ length: 1000 }, (_, i) => i + 1), wantedGen = new Map(desired.map(id => [id, id]));
  const subs = new Map(), sizes = [], closed = [];
  let negotiating = false, scans = 0;
  const context = {
    desired, wantedGen, subs, stats: {}, suppress: false, relayConfig: null, ICE: null,
    up: () => true, current() {}, emit() {}, Audio: class {}, silence() {}, countHearing() {},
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
  runInNewContext(apply + "\nglobalThis.sync = apply;", context);
  await context.sync(1);
  assert.deepEqual(sizes, [...Array(15).fill(64), 39]);
  assert.equal(negotiating, false);
  assert.deepEqual([...subs.keys()], desired);
  desired.length = 0;
  wantedGen.clear();
  await context.sync(1);
  assert.deepEqual(closed, sizes);
  assert.equal(scans, 1);
  assert.equal(subs.size, 0);
});

test("contract: explicit silence changes delivery only, a positive gain restores demand and rollback refills every slot", async () => {
  const page = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const part = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
  const code = part("  const setPlayersLevel =", "  const setRadius =") +
    part("  const setPeers =", "  // A failed change") +
    part("  const requested = id", "  // How many remote voices have media arriving") +
    part("  const setPreference =", "  const volumeOf =");
  const actions = [], subs = new Map();
  let scheduled = 0, muteDuringPull = 0;
  const ctx = {
    preferenceOwner: 1, preferences: new Map([[2, { muted: true, volume: 1 }]]), subs,
    PREF_MAX: 32, VOLUME_MAX: 2, LISTENERS_MAX: 2304, stats: { playersLevel: 1 }, passive: false,
    suppress: false, wantedGen: new Map(), desired: [], listenerCount: null, up: () => true,
    current() {}, emit() {}, gate() {}, schedule() { scheduled++; }, countHearing() {}, savePreferences() {},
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
  assert.doesNotMatch(JSON.stringify(actions), /mute|volume|preference/);
});
