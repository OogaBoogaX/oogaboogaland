// The nearest voices only (src/js/voice-nearest.js and voice.js): 128 people in one place, 24 of them received by each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { readJsonc } from "./cloudflare-host.mjs";
import { releaseConfigs } from "../../scripts/multiplayer-release.mjs";

const read = name => readFileSync(new URL("../../src/js/" + name, import.meta.url), "utf8");

// The page's own list, choice and receiver steps, over a room and an SFU that answer at once.
function listener() {
  const page = read("voice.js"), part = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
  const window = {}, remotes = new Map(), linked = new Set(), actions = [];
  let now = 0, timers = [];
  const state = { room: "live", zone: "outside", self: { x: 0, y: 0, z: 0, zone: "outside" }, voiceNearest: 24, blendTo: null, pokerVoice: null, rail: new Set() };
  const ctx = {
    window, performance: { now: () => now }, preferenceOwner: 1, preferences: new Map(), subs: new Map(), stats: { playersLevel: 1, radius: 0 },
    LISTENERS_MAX: 2304, NEAR_STEP: .15, passive: false, suppress: false, wantedGen: new Map(), desired: [], listenerCount: null, up: () => true,
    current() {}, emit() {}, gate() {}, scheduled: 0, schedule() { ctx.scheduled++; }, subsByMid: new Map(), reflectBlocked() {}, syncPreferences() {},
    Audio: class { srcObject = {}; }, silence() {}, setLevel() {}, heard: id => ctx.wantedGen.has(id), hear(s, on) { s.on = on; }, withinRange: () => 1,
    byLink: id => linked.has(id), outdoorSource: () => false, duels: null, mutedByDuel: () => false,
    subPc: { connectionState: "connected", getTransceivers: () => [] },
    async api(op, data) {
      actions.push([op, op === "pull" ? [...data.ids] : [...data.mids]]);
      return op === "pull" ? { tracks: data.ids.map(id => ({ id, mid: "m" + id + "-" + actions.length })) } : undefined;
    }
  };
  ctx.window.setTimeout = (fn, ms) => { timers.push({ fn, at: now + ms }); return timers.length; };
  ctx.window.clearTimeout = n => { if (timers[n - 1]) timers[n - 1].fn = null; };
  runInNewContext(["voice-blend.js", "zone-map.js", "duel-listening.js", "voice-nearest.js"].map(read).join("\n"), ctx);
  ctx.BL = window.BL;
  ctx.BL.net = { state, remotes };
  ctx.duels = ctx.BL.duelListening.create();
  const polled = part("    // A lost socket empties", "    subs.forEach(listenSub)");
  runInNewContext(part("  const nearness =", "  // The Ember Den shares one") + part("  const throughWalls =", "  const withinRange =") + part("  const inEarshot =", "  const localVolume =") +
    part("  const setPeers =", "  // One fast rebuild") + part("  const requested = id", "  // Whether a voice this page receives") +
    "\nconst choose = () => {\n" + polled + "};\nObject.assign(globalThis, { setPeers, apply, nearness, inEarshot, choose });", ctx);
  return { ctx, state, remotes, linked, actions,
    add(id, x, z = 0) { remotes.set(id, { x, y: 0, z, zone: "outside", poseZone: "outside" }); },
    playing: () => [...ctx.subs.keys()].filter(id => ctx.nearness(id) > 0).sort((a, b) => a - b),
    // What poll() does when its turn comes, then the queued pass.
    async step(ms) {
      now += ms;
      const before = ctx.scheduled;
      ctx.choose();
      const moved = ctx.scheduled > before;
      for (const t of timers) if (t.fn && t.at <= now) { const { fn } = t; t.fn = null; fn(); }
      await ctx.apply(1);
      return moved;
    } };
}
const people = Array.from({ length: 127 }, (_, i) => i + 2), gens = people.map(() => 1);

test("rule: of 128 people each listener receives the nearest 24 and their links, and the microphone still counts everyone", async () => {
  const w = listener();
  for (const id of people) w.add(id, id);
  w.linked.add(120);
  w.ctx.duels.apply({ op: "start", id: 1, a: 1, b: 110 });
  w.ctx.setPeers(people, gens);
  await w.ctx.apply(1);
  const nearest = Array.from({ length: 24 }, (_, i) => i + 2);
  assert.deepEqual(w.playing(), [...nearest, 110, 120]);
  assert.deepEqual(w.actions.map(a => a[0]), ["pull"]);
  assert.equal(w.ctx.desired.length, 127, "who may hear this microphone is not narrowed");
  assert.deepEqual([w.ctx.inEarshot(25), w.ctx.inEarshot(26), w.ctx.inEarshot(120)], [true, false, true]);
  // Someone with no known place comes last.
  w.remotes.get(2).poseZone = "";
  await w.step(2000);
  assert.deepEqual(w.playing(), [...nearest.slice(1), 26, 110, 120]);
  // The Studio, a list that fits, and the setting off each play everyone, from the list that comes with the change.
  w.state.zone = "dsb-studio";
  w.ctx.setPeers(people, gens);
  await w.step(2000);
  assert.equal(w.ctx.subs.size, 127);
  w.state.zone = "outside"; w.state.voiceNearest = 0;
  w.ctx.setPeers(people, gens);
  assert.equal(await w.step(2000), false);
  assert.equal(w.ctx.subs.size, 127);
  w.state.voiceNearest = 24;
  w.ctx.setPeers(people.slice(0, 24), gens.slice(0, 24));
  await w.ctx.apply(1);
  assert.equal(w.ctx.subs.size, 24);
});

test("rule: a voice leaves by fading, and two people at about one distance do not trade places", async () => {
  const w = listener();
  for (const id of people) w.add(id, id <= 24 ? id : id === 25 ? 40 : id === 26 ? 41 : 100 + id);
  w.ctx.setPeers(people, gens);
  await w.ctx.apply(1);
  assert.ok(w.playing().includes(25) && !w.playing().includes(26));
  // Swaying either side of each other.
  for (let i = 0; i < 20; i++) {
    w.remotes.get(26).x = i % 2 ? 41 : 38;
    assert.equal(await w.step(2000), false);
  }
  assert.equal(w.actions.length, 1);
  w.remotes.get(26).x = 20;
  assert.equal(await w.step(2000), true);
  assert.ok(w.ctx.subs.has(25) && w.ctx.nearness(25) === 0, "their track stays while they fade");
  assert.ok(w.playing().includes(26));
  await w.step(1600);
  assert.ok(!w.ctx.subs.has(25));
  assert.deepEqual(w.actions.map(a => a[0]), ["pull", "pull", "close"]);
  assert.equal(w.ctx.subs.size, 24);
});

test("rule: what a visitor mutes or how far they hear never shows in what their page asks the room for", async () => {
  const w = listener();
  for (const id of people) w.add(id, id);
  w.ctx.setPeers(people, gens);
  await w.ctx.apply(1);
  w.ctx.preferences.set(3, { muted: true, volume: 1 });
  w.ctx.preferences.set(4, { muted: false, volume: 0 });
  w.ctx.withinRange = id => id < 10 ? 1 : 0;
  for (let i = 0; i < 3; i++) assert.equal(await w.step(2000), false);
  assert.deepEqual(w.actions.map(a => a[0]), ["pull"]);
  // Suppression (staging) asks for no muted voice, and theirs is a place for someone else. Their warm time is kept.
  w.ctx.suppress = true;
  const warm = w.ctx.subs.get(3).warmUntil = w.ctx.performance.now() + 7000;
  await w.step(2000);
  assert.ok(w.playing().includes(26) && w.playing().includes(27));
  assert.equal(w.ctx.subs.get(3).warmUntil, warm);
});

test("regression: a lost socket silences nobody, a linked partner least of all", async () => {
  const w = listener();
  for (const id of people) w.add(id, id);
  w.linked.add(128);
  w.ctx.setPeers(people, gens);
  await w.ctx.apply(1);
  const before = w.playing(), places = [...w.remotes];
  // What net.js does on the way to `connecting`: no places and no links, and the list as it was.
  w.state.room = "connecting"; w.remotes.clear(); w.linked.clear();
  for (let i = 0; i < 5; i++) await w.step(2000);
  assert.deepEqual(w.playing(), before);
  // Back, but the room has not listed voices yet.
  w.state.room = "live";
  await w.step(2000);
  assert.deepEqual(w.playing(), before);
  for (const [id, rec] of places) w.remotes.set(id, rec);
  w.linked.add(128);
  w.ctx.setPeers(people, gens);
  await w.step(2000);
  assert.deepEqual(w.playing(), before);
  assert.equal(w.actions.length, 1);
});

test("rule: someone the room has only just listed has to be clearly nearer too", async () => {
  const w = listener();
  for (const id of people) w.add(id, id <= 24 ? id : 40);
  w.ctx.setPeers(people.slice(0, 24), gens.slice(0, 24));
  await w.ctx.apply(1);
  w.add(2, 39); w.add(60, 38);
  w.ctx.setPeers([...people.slice(0, 24), 60], gens.slice(0, 25));
  assert.ok(w.playing().includes(2) && w.playing().includes(25) && w.ctx.nearness(60) === 0);
  w.add(60, 10);
  await w.step(2000);
  assert.ok(w.playing().includes(60));
});

test("rule: a listener crossing the crowd stays within the limit on voice requests", async () => {
  const w = listener();
  for (const id of people) w.add(id, (id * 37 % 127) - 63, (id * 53 % 41) - 20);
  w.ctx.setPeers(people, gens);
  await w.ctx.apply(1);
  w.actions.length = 0;
  // A minute at a run, 9 m/s, up and down the crowd.
  for (let t = 0; t < 60; t += 2) {
    w.state.self.x = 63 - Math.abs((t * 9) % 252 - 126);
    await w.step(2000);
    assert.ok(w.playing().length === 24 && w.ctx.subs.size <= 48);
  }
  // Every pull is answered with one more request. VOICE_LIMITER allows 120 a minute.
  const requests = w.actions.reduce((n, [op]) => n + (op === "pull" ? 2 : 1), 0);
  assert.ok(requests <= 100, requests + " requests");
});

test("rule: every release keeps the number of nearest voices its config gives, or 0 for everyone", () => {
  const sha = "a".repeat(40), venues = ["casino", "arcade", "studio", "sphere", "hq"];
  for (const env of ["staging", "production"]) {
    const config = () => readJsonc(new URL(`../../wrangler.${env}.jsonc`, import.meta.url));
    // "0" has to pass too: playing everyone is the way back from a voice problem.
    assert.match(config().vars.VOICE_NEAREST ?? "missing", /^(0|[1-9]\d*)$/, env);
    for (const profile of [{ mode: "roster" }, ...["partitioned", "drain"].map(mode => ({ mode, siteLimit: 128, capacity: 128, venues }))]) for (const value of ["0", "24"]) {
      const base = config();
      base.vars.VOICE_NEAREST = value;
      assert.equal(releaseConfigs(env, { ...profile, sha }, { sha, base }).island.vars.VOICE_NEAREST, value, `${env} ${profile.mode}`);
    }
  }
});
