// Contract #1484. In-memory assignment directory, existing consent storage format, fake media provider only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createVoiceCoordinator } from "../src/voice-coordinator.js";
import { voiceMedia } from "../src/voice-media.js";
import { LINK_BURST } from "../src/protocol.js";
import "./cloudflare-host.mjs";
const { DatabaseSync } = await import("node:sqlite");

const ask = (to, on = true) => ({ t: "link", to, on });
const all = { t: "link-all" };
const key = ({ id, session, owner, generation, zone }) => ({ id, session, owner, generation, zone });

async function fixture(adapter) {
  let at = 1000;
  const members = new Map(), saved = new Map(), pulls = [], closed = [], retired = [];
  const storage = {
    get: async (name) => structuredClone(saved.get(name)),
    put: async (name, value) => { saved.set(name, structuredClone(value)); },
  };
  const media = adapter || {
    async pull(sub, source) { pulls.push({ sub, source }); return "mid" + pulls.length; },
    async close(sub, mid) { closed.push([sub, mid]); },
    async retire(sub, pub) { retired.push([sub, pub]); },
  };
  const open = () => createVoiceCoordinator({ storage, media, now: () => at, committed: (id) => members.get(id),
    canLink: (a, b) => !a.hidden && !b.hidden, canHear: (a, b) => {
      if (b.unverified) throw new Error("venue unavailable");
      return !a.locked && !b.locked;
    }, studio: () => ({ hostId: 9 }) });
  const c = await open();
  function add(id, zone, publish = true) {
    const p = { id, session: "session" + id, generation: 1, owner: id, zone, body: "ooga", eligible: true, canPublish: true, expiresAt: at + 30000 };
    members.set(id, p);
    assert.ok(c.bind(key(p), { receiver: "sub" + id, ...(publish ? { publication: "pub" + id, version: 11 } : {}) }));
    return p;
  }
  return { c, add, members, saved, storage, open, media, pulls, closed, retired, advance(ms) { at += ms; } };
}

test("island and aquarium consent is reciprocal, private, bounded by account and restored only as ids", async () => {
  const { c, add, open, saved, pulls, closed } = await fixture();
  const a = add(1, "outside", false), b = add(2, "emberden-aquarium");
  assert.equal(await c.pull(key(a), 2), null);
  assert.deepEqual(await c.link(key(a), ask(2)), { wants: [2], linked: [] });
  assert.deepEqual(c.view(key(b)), { wants: [], linked: [] });
  assert.equal(await c.pull(key(a), 2), null);
  assert.deepEqual(await c.link(key(b), all), { wants: [1], linked: [1], all: "linked", n: 1 });
  assert.deepEqual(saved.get("voiceLinks"), [[1, [2]], [2, [1]]]);
  assert.deepEqual((await open()).view(key(b)), { wants: [1], linked: [1] });
  assert.deepEqual(await c.pull(key(a), 2), { id: 2, mid: "mid1", version: 11 });
  assert.deepEqual(pulls, [{ sub: "sub1", source: { session: "pub2", track: "mic" } }]);
  assert.equal(await c.pull(key(b), 1), null, "a receive-only listener never becomes a source");
  assert.equal(await c.pull(key(a), 2), null, "the same source cannot consume a second slot");
  await c.link(key(a), ask(2, false));
  assert.deepEqual(closed, [["sub1", "mid1"]]);
  assert.deepEqual(c.view(key(b)), { wants: [1], linked: [] });
  await c.forget(1);
  assert.deepEqual(saved.get("voiceLinks"), []);
});

test("a committed move between owners keeps a linked receiver alive and rejects its old assignment", async () => {
  const { c, add, closed, retired, pulls } = await fixture();
  const a = add(1, "outside"), b = add(2, "outside"), other = add(3, "outside");
  assert.ok(await c.pull(key(a), 2), "neighbours on different owners");
  assert.ok(await c.pull(key(a), 3));
  await c.link(key(a), ask(2));
  await c.link(key(b), ask(1));
  const old = key(a);
  Object.assign(a, { generation: 2, owner: 4, zone: "emberden-aquarium" });
  await c.changed(1);
  assert.deepEqual(closed, [["sub1", "mid2"]], "only the unlinked bystander falls out");
  assert.deepEqual(retired, []);
  assert.equal(c.view(old), null);
  assert.equal((await c.link(old, ask(2, false))).refused, "unavailable");
  assert.equal(await c.pull(old, 2), null);
  assert.equal(await c.pull(key(a), 2), null);
  assert.equal(pulls.length, 2, "no resubscription for the friend");
  assert.ok(!c.bind(key(a), { receiver: "extra", publication: "second-mic", version: 12 }));
  other.zone = a.zone;
  assert.ok(await c.pull(key(a), 3));
  assert.equal(pulls.at(-1).sub, "sub1");
});

test("a revoked suite grant during a provider call cannot yield a track, even for a duplicated pull", async () => {
  const { c, add, media, closed } = await fixture();
  const a = add(1, "emberden-aquarium"), b = add(2, "emberden-aquarium");
  a.suite = { index: 1, generation: 5 };
  b.suite = { index: 1, generation: 6 };
  assert.equal(await c.pull(key(a), 2), null);
  b.suite.generation = 5;
  const gate = Promise.withResolvers();
  media.pull = () => gate.promise;
  const inflight = c.pull(key(a), 2);
  assert.equal(await c.pull(key(a), 2), null);
  b.locked = true;
  await c.changed(2);
  gate.resolve("late");
  assert.equal(await inflight, null);
  assert.deepEqual(closed, [["sub1", "late"]]);
});

test("held, expired or replaced accounts lose subscriptions and failed closes retry without the page", async () => {
  const { c, add, advance, closed, media, retired } = await fixture();
  const a = add(1, "outside"), b = add(2, "outside");
  await c.pull(key(a), 2);
  const close = media.close;
  media.close = async () => { throw new Error("offline"); };
  b.held = true;
  await c.changed(2);
  media.close = close;
  await c.sweep();
  assert.deepEqual(closed, [["sub1", "mid1"]]);
  assert.deepEqual(retired, [["sub2", "pub2"]]);
  advance(30000);
  await c.sweep();
  assert.deepEqual(retired.at(-1), ["sub1", "pub1"]);
  assert.equal(c.view(key(a)), null);
});

test("a second revocation while a close is pending rechecks earlier tracks without another sweep", async () => {
  const { c, add, media, closed } = await fixture();
  const a = add(1, "outside"), b = add(2, "outside"), d = add(3, "outside");
  await c.pull(key(a), 2);
  await c.pull(key(a), 3);
  const gate = Promise.withResolvers();
  media.close = async (sub, mid) => { closed.push([sub, mid]); if (mid === "mid2") await gate.promise; };
  d.locked = true;
  const pending = c.changed(3);
  b.unverified = true;
  await c.changed(2);
  assert.deepEqual(closed, [["sub1", "mid2"]]);
  gate.resolve();
  await pending;
  assert.deepEqual(closed, [["sub1", "mid2"], ["sub1", "mid1"]]);
});

test("late confirmations after tab replacement and unknown provider allocations fail closed", async () => {
  const { c, add, media, closed, retired } = await fixture();
  const a = add(1, "outside"), b = add(2, "outside");
  const gate = Promise.withResolvers();
  media.pull = () => gate.promise;
  const pending = c.pull(key(a), 2);
  b.session = "new-tab";
  gate.resolve("stale");
  assert.equal(await pending, null);
  assert.deepEqual(closed, [["sub1", "stale"]]);
  await c.changed(2);
  assert.ok(c.bind(key(b), { receiver: "new-sub", publication: "new-pub", version: 12 }));
  media.pull = async () => { throw new Error("lost reply"); };
  assert.equal(await c.pull(key(a), 2), null);
  assert.deepEqual(retired.at(-1), ["sub1", "pub1"]);
});

test("eligibility, rate limits and offline withdrawal apply across ownership changes", async () => {
  const { c, add, advance, members } = await fixture();
  const a = add(1, "outside"), b = add(2, "emberden-aquarium");
  b.hidden = true;
  assert.equal((await c.link(key(a), ask(2))).refused, "unavailable");
  b.hidden = false;
  for (let i = 1; i < LINK_BURST; i++) await c.link(key(a), ask(2));
  a.generation++; a.owner = 4;
  assert.equal((await c.link(key(a), all)).refused, "limited");
  advance(1000);
  members.delete(2);
  assert.deepEqual(await c.link(key(a), all), { wants: [], linked: [], all: "unlinked", n: 1 });
});

test("a withdrawal blocks access and begins cleanup before its durable write returns", async () => {
  const { c, add, storage, closed } = await fixture();
  const a = add(1, "outside"), b = add(2, "emberden-aquarium");
  await c.link(key(a), ask(2));
  await c.link(key(b), ask(1));
  await c.pull(key(a), 2);
  const gate = Promise.withResolvers();
  storage.put = () => gate.promise;
  const withdrawal = c.link(key(b), ask(1, false));
  assert.deepEqual(closed, [["sub1", "mid1"]]);
  assert.equal(await c.pull(key(a), 2), null);
  assert.equal((await c.link(key(b), ask(1))).refused, "unavailable");
  gate.resolve();
  assert.deepEqual(await withdrawal, { wants: [], linked: [] });
});

test("a friend's link carries only their own microphone and cannot grant Studio or chat stage publication", async () => {
  const { c, add, closed, retired } = await fixture();
  const a = add(1, "outside"), b = add(2, "emberden-aquarium");
  b.suite = { index: 1, generation: 7 };
  const third = add(3, b.zone);
  third.suite = { ...b.suite };
  await c.link(key(a), ask(2));
  await c.link(key(b), ask(1));
  assert.ok(await c.pull(key(a), 2));
  assert.equal(await c.pull(key(a), 3), null);
  b.zone = "dsb-studio"; b.suite = null;
  await c.changed(2);
  assert.deepEqual(closed, [["sub1", "mid1"]]);
  assert.deepEqual(retired, [["sub2", "pub2"]]);
  assert.ok(!c.bind(key(b), { receiver: "new-sub", publication: "studio-mic", version: 14 }));
  a.stage = true;
  await c.changed(1);
  assert.deepEqual(retired.at(-1), ["sub1", "pub1"]);
});

async function provider() {
  const calls = [], answers = [], closes = [], inspections = [];
  const sfu = {
    async newTracks(receiver, body) {
      calls.push([receiver, body]);
      return { tracks: [{ mid: "m" + calls.length, ...body.tracks[0] }], requiresImmediateRenegotiation: true,
        sessionDescription: { type: "offer", sdp: "private-offer", extra: "provider" } };
    },
    async renegotiate(receiver, sdp) { answers.push([receiver, sdp]); },
    async closeTracks(receiver, mids) { closes.push([receiver, mids]); return { tracks: mids.map(mid => ({ mid })) }; },
    async getSession(receiver) { inspections.push(receiver); return { tracks: [] }; },
  };
  const { c, add, advance } = await fixture(voiceMedia(sfu));
  const a = add(1, "outside", false), b = add(2, "outside");
  add(3, "outside"); add(4, "emberden-aquarium");
  return { sfu, calls, answers, closes, inspections, c, k: key(a), b, advance };
}

test("contract: delivery exposes eligible generations, negotiates once and closes only the intended generation", async () => {
  const { c, k, calls, answers, closes, sfu } = await provider();
  const wanted = [{ id: 2, gen: 11 }, { id: 3, gen: 11 }];
  assert.deepEqual(c.delivery(k), { eligible: wanted, subscriptions: [], pending: false, closing: false });
  assert.equal(await c.pull(k, 2, 10), null);
  const track = await c.pull(k, 2, 11);
  assert.equal(track.offer.sdp, "private-offer");
  assert.deepEqual(Object.keys(track.offer).sort(), ["sdp", "ticket"]);
  assert.equal(c.delivery(k).pending, true);
  assert.equal(c.nextSweep(), 11000);
  assert.equal(await c.pull(k, 3, 11), null);
  assert.deepEqual(calls, [["sub1", { tracks: [{ location: "remote", sessionId: "pub2", trackName: "mic" }] }]]);
  assert.equal(await c.answer(k, "wrong", "answer"), false);
  assert.equal(await c.answer(k, track.offer.ticket, "answer"), true);
  assert.equal(await c.answer(k, track.offer.ticket, "replay"), false);
  assert.deepEqual(answers, [["sub1", "answer"]]);
  assert.equal(c.nextSweep(), 31000);
  assert.equal(await c.drop(k, 2, 10), false);
  assert.deepEqual(c.delivery(k).subscriptions, [wanted[0]]);
  sfu.closeTracks = async () => ({ tracks: [{ mid: "m1", errorCode: "failed" }] });
  assert.equal(await c.drop(k, 2, 11), false);
  assert.ok(c.delivery(k).closing);
  assert.equal(c.nextSweep(), 2000);
  sfu.closeTracks = async (receiver, mids) => { closes.push([receiver, mids]); return { tracks: [{ mid: "m1", errorCode: "close_track_error" }] }; };
  await c.sweep();
  assert.deepEqual(closes, [["sub1", ["m1"]]]);
  assert.deepEqual(c.delivery(k), { eligible: wanted, subscriptions: [], pending: false, closing: false });
});

test("rule: a lost or revoked offer retires the receiver even during renegotiation", async () => {
  for (const reason of ["timeout", "revoked", "answer-failure"]) {
    const { sfu, inspections, c, k, b, advance } = await provider();
    const { offer } = await c.pull(k, 2);
    if (reason === "timeout") {
      advance(10000);
      await c.sweep();
    } else {
      const gate = Promise.withResolvers();
      sfu.renegotiate = () => gate.promise;
      const inflight = c.answer(k, offer.ticket, "answer");
      if (reason === "revoked") {
        b.locked = true;
        await c.changed(b.id);
        gate.resolve();
      } else gate.reject(new Error("lost reply"));
      assert.equal(await inflight, false);
    }
    assert.equal(c.delivery(k), null);
    assert.deepEqual(inspections, ["sub1"]);
  }
});

test("rule: a lost allocation remains fenced through late inspection and an unconfirmed close", async () => {
  const { sfu, closes, c, k, advance } = await provider();
  sfu.newTracks = async () => ({ tracks: [{ mid: "wrong", sessionId: "different" }] });
  assert.equal(await c.pull(k, 2), null);
  assert.equal(c.nextSweep(), 2000);
  assert.ok(!c.bind(k, { receiver: "replacement" }));
  advance(20000);
  sfu.getSession = async () => ({ tracks: [{ mid: "inactive", status: "inactive" }, { mid: "late" }] });
  const close = sfu.closeTracks;
  sfu.closeTracks = async () => ({ tracks: [] });
  await c.sweep();
  assert.ok(!c.bind(k, { receiver: "replacement" }));
  sfu.closeTracks = close;
  await c.sweep();
  assert.deepEqual(closes, [["sub1", ["late"]]]);
  assert.ok(c.bind(k, { receiver: "replacement" }));
});

test("contract: a cold owner drains abandoned provider sessions before permitting another microphone", async () => {
  const db = new DatabaseSync(":memory:");
  const storage = { sql: { exec: (query, ...args) => db.prepare(query).all(...args) }, get: async () => undefined };
  let clock = 0;
  const p = { id: 1, session: "account-session", owner: 1, generation: 1, zone: "outside",
    eligible: true, canPublish: true, expiresAt: 30000, state: "active" };
  const bound = { receiver: "rx", publication: "tx", version: 1 };
  const media = { inspectMs: 20000, async retire() { throw new Error("unavailable"); } };
  const wake = () => createVoiceCoordinator({ storage, committed: () => p, media, now: () => clock });
  const initial = await wake();
  assert.ok(initial.bind(key(p), bound));
  const rows = () => storage.sql.exec("select * from voice_cleanup").map(r => ({ ...r }));
  assert.deepEqual(rows(), [{ receiver: "rx", publication: "tx" }]);
  const cold = await wake();
  assert.equal(cold.nextSweep(), 1000);
  await cold.sweep();
  assert.ok(!cold.bind(key(p), bound));
  const calls = [];
  media.retire = async (...args) => { calls.push(args); };
  await cold.sweep();
  assert.ok(!cold.bind(key(p), bound));
  clock += 20000;
  await cold.sweep();
  assert.deepEqual(calls, [["rx", "tx"], ["rx", "tx"]]);
  assert.deepEqual(rows(), []);
  assert.ok(cold.bind(key(p), { receiver: "rx2", publication: "tx2", version: 2 }));
  p.state = "held";
  await cold.changed(p.id);
  assert.deepEqual(rows(), []);
  assert.equal(cold.nextSweep(), null);
  db.close();
});
