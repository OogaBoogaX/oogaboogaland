// Private command surface with a real SQL journal. Every provider request is intercepted in process.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readJsonc } from "./cloudflare-host.mjs";
import { roomVoice, forgetRoomVoice } from "../src/room-voice.js";
const { DatabaseSync } = await import("node:sqlite");
const { VoiceAuthority, VoiceControl, VoiceReceiver, default: worker } = await import("../src/voice-service.js");

async function fixture(t) {
  const db = new DatabaseSync(":memory:"), members = new Map(), traffic = [];
  let now = 100000, due, object, ready, epoch;
  t.after(() => db.close());
  t.mock.method(Date, "now", () => now);
  const upstream = { inspect: async () => ({ tracks: [] }) };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname.split("/sessions/")[1];
    traffic.push(path);
    const body = init.body && JSON.parse(init.body);
    if (init.method === "GET") return Response.json(await upstream.inspect(path));
    if (path.endsWith("/tracks/new")) return Response.json({ tracks: [{ ...body.tracks[0], mid: "1" }] });
    if (path.endsWith("/tracks/close")) return Response.json({ tracks: body.tracks });
    throw new Error("Unexpected provider operation");
  });
  const stored = new Map();
  const storage = { sql: { exec: (query, ...args) => db.prepare(query).all(...args) },
    get: async name => stored.get(name), put: async (name, data) => stored.set(name, structuredClone(data)),
    setAlarm: async at => { due = at; } };
  const ctx = { id: { name: "outside-voice-v1" }, storage, blockConcurrencyWhile(fn) { ready = fn(); } };
  const env = {
    ENVIRONMENT: "staging", VOICE_PILOT: "1", REALTIME_APP_ID: "fixture", REALTIME_SECRET: "fixture",
    VOICE_AUTHORITY: { getByName(name) { assert.equal(name, ctx.id.name); return object; } },
    MOVEMENT_CONTROL: { async command(q) {
      const p = members.get(q.id);
      assert.equal(q.op, "read");
      return p?.session === q.session ? { ok: true, body: "ooga", state: "active", awaiting: false,
        expiresAt: now + 45000, ...p } : { ok: false };
    } }
  };
  const control = new VoiceControl({}, env), receiver = new VoiceReceiver({}, env);
  const wake = async () => {
    object = new VoiceAuthority(ctx, env);
    await ready;
    epoch = (await control.command({ op: "epoch" })).epoch;
  };
  await wake();
  const key = id => ({ id, owner: id, generation: 1, session: "private-session-" + id, zone: "outside" });
  const send = (k, op, extra, entry = control) => entry.command({ key: k, epoch, op, ...extra });
  const refresh = (k, serial = 1) => send(k, "refresh",
    { grant: { serial, until: now + 10000, local: true, links: true, canPublish: true } });
  const bind = k => send(k, "bind", { receiver: "receiver-session-" + k.id, publication: "publisher-session-" + k.id, version: 11 });
  const add = async id => {
    const k = key(id);
    members.set(id, k);
    assert.equal((await refresh(k)).ok, true);
    assert.equal((await bind(k)).ok, true);
    return k;
  };
  const rows = () => storage.sql.exec("select * from voice_cleanup").length;
  return { receiver, control, env, key, add, send, bind, refresh, members, traffic, upstream, wake, rows, epoch: () => epoch,
    advance(ms) { now += ms; }, due: () => due, async alarm() { due = null; await object.alarm(); } };
}

test("contract: only the private, explicitly enabled staging binding can install a grant", async t => {
  const config = readJsonc(new URL("../../wrangler.voice.staging.jsonc", import.meta.url));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.vars.VOICE_PILOT, "0");
  assert.equal(config.services[0].entrypoint, "MovementControl");
  assert.equal(worker.fetch().status, 404);
  const f = await fixture(t), k = f.key(1);
  assert.equal((await f.send(k, "refresh", {}, f.receiver)).code, "operation");
  assert.equal((await f.refresh(k)).code, "unconfirmed");
  f.env.VOICE_PILOT = "0";
  assert.equal((await f.refresh(k)).code, "disabled");
  f.env.VOICE_PILOT = "1";
  f.env.ENVIRONMENT = "production";
  assert.equal((await f.refresh(k)).code, "disabled");
  assert.deepEqual(f.traffic, []);
});

test("contract: committed transfers preserve tracks, stale and held grants cannot renew", async t => {
  const f = await fixture(t), a = await f.add(1), b = await f.add(2);
  assert.equal(f.due(), 110000);
  const pull = await f.send(a, "pull", { id: b.id, version: 11 }, f.receiver);
  assert.deepEqual(pull, { ok: true, value: { id: 2, mid: "1", version: 11 } });
  const moved = { ...a, owner: 32, generation: 3 };
  assert.equal((await f.refresh(moved)).code, "unconfirmed");
  f.members.set(a.id, { ...moved, awaiting: true });
  assert.equal((await f.refresh(moved)).code, "unconfirmed");
  f.members.set(a.id, moved);
  assert.ok((await f.refresh(moved)).ok);
  assert.equal((await f.send(a, "delivery")).code, "stale");
  assert.equal((await f.refresh(a, 9)).code, "stale");
  assert.equal((await f.refresh(moved)).code, "stale");
  assert.deepEqual((await f.send(moved, "delivery")).value.subscriptions, [{ id: 2, gen: 11 }]);
  const expanded = { ...moved, owner: 64, generation: 4 };
  assert.equal((await f.refresh({ ...expanded, owner: 65 })).code, "stale");
  assert.equal((await f.refresh(expanded)).code, "unconfirmed");
  f.members.set(a.id, expanded);
  assert.ok((await f.refresh(expanded)).ok);
  assert.equal((await f.send(moved, "delivery")).code, "stale");
  assert.deepEqual((await f.send(expanded, "delivery")).value.subscriptions, [{ id: 2, gen: 11 }]);
  assert.equal(f.traffic.length, 1);
  f.members.set(b.id, { ...b, state: "held" });
  assert.equal((await f.refresh(b, 2)).code, "unconfirmed");
  assert.ok(f.traffic.includes("receiver-session-1/tracks/close"));
  assert.equal(f.rows(), 1);
});

test("rule: revocation wins over a delayed directory reply and an outage cannot extend a lease", async t => {
  const f = await fixture(t), k = await f.add(1), b = await f.add(2);
  const gate = Promise.withResolvers();
  f.env.MOVEMENT_CONTROL.command = () => gate.promise;
  const first = f.key(3), opening = f.refresh(first);
  assert.equal((await f.send({ ...first, session: "different-session" }, "revoke")).code, "stale");
  assert.equal((await f.send(first, "providerEnded", { resource: "publisher-session-3" })).code, "stale");
  assert.ok((await f.send(first, "revoke")).ok);
  const delayed = f.refresh(k, 2);
  assert.equal((await f.refresh(k, 3)).code, "busy");
  await f.send(k, "revoke");
  gate.resolve({ ok: true, ...k, body: "ooga", state: "active", expiresAt: 120000, awaiting: false });
  assert.equal((await opening).code, "stale");
  assert.equal((await f.refresh(first, 2)).code, "stale");
  assert.equal((await f.bind(first)).code, "stale");
  assert.equal((await delayed).code, "stale");
  assert.equal((await f.refresh(k, 3)).code, "stale");
  f.env.MOVEMENT_CONTROL.command = async () => { throw new Error("outage"); };
  assert.equal((await f.refresh(b, 2)).code, "recover");
  f.advance(10000);
  assert.equal((await f.send(b, "delivery")).code, "stale");
  await f.alarm();
  assert.equal(f.rows(), 0);
});

test("rule: an evicted authority drains journaled sessions on alarm even after disable", async t => {
  const f = await fixture(t), a = await f.add(1), epoch = f.epoch();
  await f.wake();
  assert.notEqual(f.epoch(), epoch);
  assert.equal((await f.send(a, "refresh", { epoch })).code, "stale");
  assert.equal(f.due(), 101000);
  assert.ok((await f.refresh(a)).ok);
  assert.equal((await f.bind(a)).code, "unavailable");
  f.env.VOICE_PILOT = "0";
  f.advance(1000);
  await f.alarm();
  assert.equal(f.rows(), 1);
  f.advance(20000);
  f.upstream.inspect = async () => { throw new Error("timeout"); };
  await f.alarm();
  assert.equal(f.rows(), 1);
  assert.equal(f.due(), 122000);
  f.upstream.inspect = async () => ({ tracks: [{ mid: "late" }] });
  f.advance(1000);
  await f.alarm();
  assert.equal(f.rows(), 0);
  assert.equal(f.due(), null);
  assert.ok(f.traffic.includes("receiver-session-1/tracks/close"));
});

test("rule: a stalled directory cannot pin an unbound account or resurrect its grant on a late reply", async t => {
  const f = await fixture(t), k = f.key(1);
  const gate = Promise.withResolvers(), started = Promise.withResolvers(), read = f.env.MOVEMENT_CONTROL.command;
  f.env.MOVEMENT_CONTROL.command = () => { started.resolve(); return gate.promise; };
  const inflight = f.refresh(k);
  await started.promise;
  assert.equal(f.due(), 110000);
  f.advance(10000);
  await f.alarm();
  f.env.MOVEMENT_CONTROL.command = read;
  f.members.set(k.id, k);
  assert.ok((await f.refresh(k, 2)).ok);
  gate.resolve({ ok: true, ...k, state: "active", awaiting: false, body: "old", expiresAt: 130000 });
  assert.equal((await inflight).code, "stale");
  assert.ok((await f.bind(k)).ok);
  assert.equal(f.rows(), 1);
});

test("rule: only control can clear both sides of durable consent after directory deletion", async t => {
  const f = await fixture(t), a = await f.add(1), b = await f.add(2);
  const ask = (p, q) => f.send(p, "link", { message: { t: "link", to: q.id, on: true } });
  await ask(a, b);
  assert.deepEqual((await ask(b, a)).value.linked, [1]);
  f.members.delete(1);
  assert.equal((await f.send(a, "forget", { id: 1 }, f.receiver)).code, "operation");
  f.env.VOICE_PILOT = "0";
  assert.equal((await f.send(a, "deleteAccount", { id: 1 }, f.receiver)).code, "operation");
  assert.ok(await forgetRoomVoice(f.control, 1));
  assert.ok(await forgetRoomVoice(f.control, 1));
  f.env.VOICE_PILOT = "1";
  assert.ok((await f.send(a, "forget", { id: 1 })).ok);
  await f.wake();
  assert.ok((await f.refresh(b)).ok);
  assert.deepEqual((await f.send(b, "view")).value, { wants: [], linked: [] });
});

test("contract: an authenticated provider end signal revokes only the matching live binding and its listeners", async t => {
  const f = await fixture(t), a = await f.add(1), b = await f.add(2);
  const pull = await f.send(b, "pull", { id: 1, version: 11 }, f.receiver);
  assert.ok(pull.ok);
  const event = { resource: "publisher-session-1" };
  assert.equal((await f.send(a, "providerEnded", event, f.receiver)).code, "operation");
  assert.equal((await f.send(b, "providerEnded", event)).code, "stale");
  assert.equal((await f.send(a, "providerEnded", { ...event, epoch: "previous" })).code, "stale");
  const gate = Promise.withResolvers();
  f.env.MOVEMENT_CONTROL.command = () => gate.promise;
  const renewal = f.refresh(a, 2);
  assert.ok((await f.send(a, "providerEnded", event)).ok);
  gate.resolve({ ok: true, ...a, body: "ooga", state: "active", expiresAt: 120000, awaiting: false });
  assert.equal((await renewal).code, "stale");
  assert.equal((await f.send(a, "providerEnded", event)).code, "stale");
  assert.deepEqual((await f.send(b, "delivery", {}, f.receiver)).value.subscriptions, []);
  assert.ok(f.traffic.includes("receiver-session-2/tracks/close"));
});

test("contract: confirmed outside media earns only a lease and stop defeats a late refresh", async t => {
  const f = await fixture(t), work = [];
  const room = { env: { VOICE_CONTROL: f.control }, players: new Map(), background: job => work.push(job) };
  const a = f.key(1), b = f.key(2);
  const p = { id: 1, zone: a.zone, body: "A", voice: { sub: "listen", passive: true } };
  const q = { id: 2, zone: b.zone, body: "B", voice: { pub: "talk", pending: "microphone" } };
  for (const [key, player] of [[a, p], [b, q]]) {
    room.players.set(key.id, player);
    f.members.set(key.id, key);
    roomVoice(room, player, key);
  }
  assert.equal(work.length, 0);
  p.voice.passive = false;
  Object.assign(q.voice, { track: "microphone", gen: 123 });
  roomVoice(room, p, a);
  roomVoice(room, q, b);
  await Promise.all(work);
  const verify = version => f.send(a, "verify", { sources: [{ key: b, version }] }, f.receiver);
  assert.ok((await verify(123)).ok);
  assert.equal((await verify(124)).ok, false);
  assert.equal((await f.bind(a)).ok, false);
  assert.equal((await f.send(a, "delivery", {}, f.receiver)).ok, false);
  const { promise, resolve } = Promise.withResolvers();
  const started = Promise.withResolvers();
  const read = f.env.MOVEMENT_CONTROL.command;
  f.env.MOVEMENT_CONTROL.command = async msg => { started.resolve(); await promise; return read(msg); };
  f.advance(5000);
  const { epoch, expiresAt } = q.roomVoice;
  roomVoice(room, q, b);
  assert.deepEqual([q.roomVoice.epoch, q.roomVoice.expiresAt], [epoch, expiresAt], "a renewal in flight leaves the grant it renews");
  await started.promise;
  roomVoice(room, q, null);
  assert.equal(q.roomVoice, null);
  resolve();
  await Promise.all(work);
  assert.equal((await verify(123)).ok, false);
  roomVoice(room, q, b);
  await Promise.all(work);
  assert.ok((await verify(123)).ok);
  f.advance(5000);
  f.env.MOVEMENT_CONTROL.command = async () => { throw new Error("offline"); };
  roomVoice(room, q, b);
  await Promise.all(work);
  assert.equal(q.roomVoice, null, "a failed renewal ends it");
  f.env.MOVEMENT_CONTROL.command = read;
  for (const [key, player] of [[a, p], [b, q]]) roomVoice(room, player, key);
  await Promise.all(work);
  assert.ok((await verify(123)).ok);
  await f.wake();
  assert.equal((await verify(123)).ok, false);
  q.voice.gen = 124;
  roomVoice(room, q, b);
  assert.equal(q.roomVoice.expiresAt, 0, "a new publication inherits nothing");
  await Promise.all(work);
  assert.deepEqual(f.traffic, []);
});
