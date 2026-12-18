// Exercise the island pull path itself with private grants and fake media. Never open a device.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import * as studio from "../src/studio-policy.js";
import { roomVoiceReceiver } from "../src/room-voice-receiver.js";

const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
const context = { ...protocol, ...studio, roomVoiceReceiver, ownedBody: () => true, DurableObject: class {},
  WebSocketRequestResponsePair: class {}, CAST_ROWS: [], Date, Map, Set, Response, Promise, setTimeout, clearTimeout };
runInNewContext(source, context);

function fixture() {
  const calls = [], closed = [], checks = [];
  const lease = id => ({ key: { id, owner: id, generation: 1, session: "movement" + id, zone: "outside" },
    epoch: "epoch", expiresAt: Date.now() + 10000, listener: id === 1, version: id === 2 ? 123 : 0 });
  const p = { id: 1, body: "a", zone: "outside", roomVoice: lease(1), ws: { serializeAttachment() {} },
    voice: { sub: "providerReceiver", mids: {} } };
  const q = { id: 2, body: "b", zone: "outside", roomVoice: lease(2),
    voice: { pub: "providerPublisher", track: "providerTrack", gen: 123 } };
  const room = Object.assign(Object.create(context.Room.prototype), {
    env: { ENVIRONMENT: "staging", VOICE_VERIFY_ROOM: "1", VOICE_RECEIVER: { async command(query) {
      checks.push(query);
      return { ok: true, expiresAt: Date.now() + 10000 };
    } } },
    players: new Map([[1, p], [2, q]]), inspect: { on: false }, catalog: { current: () => ({}) },
    attachment: () => ({}), voicePlan: () => new Map([[1, [2]]]), shedCleanup: async () => true,
    queueClose: async (session, mids) => closed.push({ session, mids: [...mids] }),
    sfu: { async newTracks(session, { tracks }) {
      calls.push(session);
      return { tracks: [{ ...tracks[0], mid: "99" }], sessionDescription: "offer" };
    } }
  });
  const pull = (ids = [2]) => room.voiceOperation("pull", {
    headers: new Headers({ "x-player-id": "1" }), json: async () => ({ ids })
  }, p);
  return { room, p, q, calls, closed, checks, pull };
}

test("contract: outside pulls verify both sides without sharing provider data", async () => {
  const f = fixture();
  const res = await f.pull();
  assert.equal(res.status, 200);
  assert.equal(f.p.voice.mids["99"], 2);
  assert.equal(f.checks.length, 2);
  assert.equal(f.checks[0].sources[0].version, 123);
  assert.doesNotMatch(JSON.stringify(f.checks), /provider/);
  assert.doesNotMatch(await res.text(), /provider|movement/);
});

test("rule: missing grants, oversize batches and a withdrawal while checking never reach the SFU", async () => {
  const f = fixture();
  assert.equal((await f.pull(Array(65).fill(2))).status, 409);
  f.room.env.VOICE_RECEIVER.command = async () => {
    f.room.voicePlan = () => new Map();
    return { ok: true, expiresAt: Date.now() + 5000 };
  };
  assert.equal((await f.pull()).status, 409);
  const g = fixture();
  g.q.roomVoice = null;
  assert.equal((await g.pull()).status, 409);
  assert.deepEqual([...f.calls, ...g.calls], []);
});

test("rule: a transfer or a lost confirmation after allocation retires the new MID", async () => {
  for (const outage of [false, true]) {
    const f = fixture(), send = f.room.sfu.newTracks;
    f.room.sfu.newTracks = async (...args) => {
      if (outage) f.room.env.VOICE_RECEIVER.command = async () => { throw new Error("offline"); };
      else f.q.roomVoice = { ...f.q.roomVoice, key: { ...f.q.roomVoice.key, generation: 2 } };
      return send(...args);
    };
    const res = await f.pull();
    assert.equal(res.status, 409);
    assert.deepEqual(f.closed, [{ session: "providerReceiver", mids: ["99"] }]);
    assert.deepEqual(f.p.voice.mids, {});
    assert.doesNotMatch(await res.text(), /offer/);
  }
});

test("rule: a stalled post-allocation check releases the voice queue and late success grants nothing", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture(), send = f.room.sfu.newTracks;
  const started = Promise.withResolvers(), delayed = Promise.withResolvers();
  f.room.sfu.newTracks = async (...args) => {
    f.room.env.VOICE_RECEIVER.command = () => { started.resolve(); return delayed.promise; };
    return send(...args);
  };
  const request = f.pull();
  await started.promise;
  t.mock.timers.tick(2000);
  assert.equal((await request).status, 409);
  delayed.resolve({ ok: true, expiresAt: Date.now() + 10000 });
  await delayed.promise;
  assert.deepEqual(f.closed, [{ session: "providerReceiver", mids: ["99"] }]);
  assert.deepEqual(f.p.voice.mids, {});
});

test("rule: production and cross-zone links preserve the island's existing consent path", async () => {
  for (const production of [false, true]) {
    const f = fixture();
    if (production) f.room.env.ENVIRONMENT = "production";
    else f.q.zone = "casino";
    f.q.roomVoice = null;
    assert.equal((await f.pull()).status, 200);
    assert.deepEqual(f.checks, []);
  }
});
