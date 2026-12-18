// Offline single-authority rehearsal. Run in a combined checkout or point
// --rooms at a trusted local #1500 checkout. This standalone Node process
// supplies private WebSocket, storage and authenticated seat fixtures only.
import "../worker/test/cloudflare-host.mjs";
import { venueWindow } from "../worker/src/island-drain.js";
import { strict as assert } from "node:assert";
import { register } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as settle } from "node:timers/promises";

const { values } = parseArgs({ options: { voice: { type: "boolean" }, rooms: { type: "string", default: "." },
  players: { type: "string", default: "64" }, name: { type: "string", default: "timechain-sphere" } } });
const active = Number(values.players), name = values.name;
if (values.voice && name !== "arcade") throw new Error("Use --name arcade for the all-audible voice burst");
const zones = new Map([["timechain-sphere", "sphere"], ["dsb-studio", "dsb-studio"],
  ["arcade", "arcade"], ["emberden-casino", "emberden"], ["emberden-aquarium", "emberden-aquarium"]]);
if (!["64", "200", "500", "1000"].includes(values.players) || !zones.has(name))
  throw new Error("Choose 64, 200, 500 or 1000 players and a named public venue");

globalThis.fetch = () => { throw new Error("Offline only"); };
globalThis.WebSocket = class { constructor() { throw new Error("Offline only"); } };
globalThis.WebSocketRequestResponsePair = (await import("cloudflare:workers")).WebSocketRequestResponsePair;
const loader = `import { readFile } from "node:fs/promises";
  export async function load(url, ctx, next) {
    if (!url.endsWith(".json")) return next(url, ctx);
    return { format: "module", shortCircuit: true, source: "export default " + await readFile(new URL(url), "utf8") };
  }`;
register("data:text/javascript," + encodeURIComponent(loader));
const load = file => import(pathToFileURL(resolve(values.rooms, "worker/src", file)));
const { Room } = await load("room.js");
const { roomCatalog, castIndex } = await load("protocol.js");
let sends = 0, sentBytes = 0, frames = 0, bytes = 0;
const kinds = ["welcome", "join", "body", "zone", "leave", "venue-roster", "site-roster", "voice", "voice-shared"];
const totals = Object.fromEntries(kinds.map(t => [t, { sends: 0, bytes: 0 }]));
const rosterIds = new Map(), received = new Map();
let observer, full = 0;
function observeRoster(data) {
  const message = JSON.parse(data);
  if (message.full) { rosterIds.clear(); full++; }
  for (const row of message.players || []) rosterIds.set(row[0], row);
  for (const id of message.gone || []) rosterIds.delete(id);
}
const sockets = new Set(), stored = new Map();
globalThis.Response = class extends Response {
  constructor(body, options) {
    if (options?.status !== 101) { super(body, options); return; }
    super(null);
    Object.defineProperty(this, "status", { value: 101 });
    this.webSocket = options.webSocket;
  }
};
class LocalSocket {
  readyState = 1;
  send(data) {
    if (typeof data === "string" && data.startsWith('{"t":"door"') && JSON.parse(data).reason === "locked")
      this.locked = true;
    sends++;
    const size = typeof data === "string" ? Buffer.byteLength(data) : data.byteLength;
    sentBytes += size;
    if (typeof data !== "string" || !data.startsWith('{"t":"')) return;
    const key = data.slice(6, data.indexOf('"', 6));
    if (Object.hasOwn(totals, key)) {
      totals[key].sends++;
      totals[key].bytes += size;
    }
    if (this === observer && key === "venue-roster") observeRoster(data);
    if (this === observer && key === "voice") {
      const { peers, gens } = JSON.parse(data);
      received.clear();
      for (let i = 0; i < peers.length; i++) received.set(peers[i], gens[i]);
    }
    if (this === observer && key === "voice-shared") {
      const { reset, put, drop, more } = JSON.parse(data);
      assert.deepEqual(more, [], "fixture has no private grants");
      assert.equal(put.length % 2, 0);
      if (reset) received.clear();
      for (const id of drop || []) received.delete(id);
      for (let i = 0; i < put.length; i += 2) if (put[i] !== 1) received.set(put[i], put[i + 1]);
    }
  }
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
  close(code, reason) { this.closed = reason; this.readyState = 3; sockets.delete(this); }
}
globalThis.WebSocketPair = class {
  constructor() { const peer = new LocalSocket(); observer ??= peer; return [{ peer }, peer]; }
};
const wait = new Set();
let ready, alarm = null;
const ctx = {
  id: { name }, blockConcurrencyWhile(fn) { return ready = fn(); }, setWebSocketAutoResponse() {},
  getWebSockets: () => [...sockets], acceptWebSocket(ws) { sockets.add(ws); }, getWebSocketAutoResponseTimestamp: () => null,
  waitUntil(p) { wait.add(p); p.finally(() => wait.delete(p)); },
  storage: {
    async get(k) {
      if (!Array.isArray(k)) return structuredClone(stored.get(k));
      return new Map(k.filter(key => stored.has(key)).map(key => [key, structuredClone(stored.get(key))]));
    },
    async list({ prefix = "", limit, startAfter = "" }) {
      return this.get([...stored.keys()].filter(k => k.startsWith(prefix) && k > startAfter).sort().slice(0, limit));
    },
    async put(k, v) {
      if (typeof k === "string") stored.set(k, structuredClone(v));
      else for (const [key, value] of Object.entries(k)) stored.set(key, structuredClone(value));
    },
    async delete(k) {
      if (!Array.isArray(k)) return stored.delete(k);
      return k.filter(key => stored.delete(key)).length;
    },
    setAlarm: async at => { alarm = at; }, getAlarm: async () => alarm }
};
const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", DESTINATION_ADMISSION: "1",
  DESTINATION_SPHERE: "1", DESTINATION_ARCADE: "1", DESTINATION_STUDIO: "1", DESTINATION_CASINO: "1",
  ...(values.voice ? { SITE_VOICE: "1", VOICE_WIDE: "1", VOICE_SUPPRESS: "1" } : {}),
  DESTINATION_CAPACITY: String(active), ROOM: { getByName: () => ({ commonsSnapshot: () => ({ lines: [], links: [] }) }) } };
const room = new Room(ctx, env);
await ready;
assert.equal(room.capacity, active, "Requires the staging venue capacity implementation");
// Verify the private collector as well when the Room supplies per-frame
// metrics. Keep its synthetic run id and timestamps out of the output.
const observe = room.islandOperations?.().wire && venueWindow({ ...env,
  ROOM: { getByName(target) { assert.equal(target, name); return room; } } }, "0".repeat(32), name);
if (observe) assert.equal((await observe()).peakOccupied, 0);
const cast = Array.from({ length: active + 1 }, (_, i) => ({ handle: "fixture-" + (i + 1) }));
room.catalog = roomCatalog.create(env, cast, castIndex);
const homes = new Set();
room.socketHome = { changed() {}, deadline: () => Infinity, canEnter: (_, target) => target === name,
  move(who, target) { homes.add(who.seat.home); return target === name; } };
async function join(id) {
  const seat = { id, home: 1 + (id - 1) % 32, source: name, revision: 2, until: Date.now() + 60000 };
  const request = new Request("https://island.invalid/room", { headers: { "x-transfer-revision": "2" } });
  const response = await room.acceptPlayer(request, { id, login: cast[id - 1].handle, contributor: true, seat });
  assert.equal(response.status, 101);
  return response.webSocket.peer;
}
async function send(id, message) {
  const text = JSON.stringify(message);
  frames++;
  bytes += Buffer.byteLength(text);
  await room.handleMessage(room.players.get(id).ws, text);
}
// One real voice plan with synthetic already-open publications. No SFU
// client, media tracks or external signaling. Preserve the players' actual
// zones and seats and inspect the live authorization map for each change.
function voiceBurst() {
  const participants = [...room.players.values()];
  const saved = participants.map(p => ({ voice: p.voice, sent: p.sent }));
  for (const p of participants) {
    p.voice = { sub: "s" + p.id, pub: "p" + p.id, gen: 1, track: "mic", mids: {}, delta: true };
    p.sent = null;
  }
  const speaker = participants.at(-1);
  function plan() {
    const start = { sends, sentBytes };
    const desired = room.voicePlan();
    for (const p of participants) {
      const peers = desired.get(p.id);
      assert.equal(peers.length, active - 1 - (!speaker.voice.track && p !== speaker ? 1 : 0));
      assert.equal(peers.includes(p.id), false);
      if (p !== speaker) assert.equal(peers.includes(speaker.id), !!speaker.voice.track);
    }
    if (room.flushVoice) room.flushVoice();
    else room.sendVoicePlan(desired);
    const expected = desired.get(1);
    assert.equal(received.size, expected.length);
    for (const id of expected) assert.equal(received.get(id), room.players.get(id).voice.gen);
    return { sends: sends - start.sends, sentBytes: sentBytes - start.sentBytes };
  }
  try {
    const initial = plan();
    speaker.voice.track = null;
    const unpublished = plan();
    speaker.voice.track = "mic";
    speaker.voice.gen++;
    const published = plan(), unchanged = plan();
    assert.ok(initial.sends >= active && published.sends >= active - 1 && unpublished.sends >= active - 1);
    assert.deepEqual(unchanged, { sends: 0, sentBytes: 0 });
    return { initial, unpublished, published, unchanged };
  } finally {
    for (let i = 0; i < participants.length; i++) Object.assign(participants[i], saved[i]);
  }
}

for (let id = 1; id < active; id++) await join(id);
const final = await Promise.all([join(active), join(active + 1)]);
assert.equal(final.filter(ws => ws.closed === "full").length, 1);
assert.equal(room.occupiedSeats(), active);
assert.equal(room.arrivals.size, 0);
assert.equal(homes.size, 32);
room.venueRoster?.flush();
const admission = { sends, sentBytes };
if (room.venueRoster) {
  assert.equal(full, 1);
  assert.equal(rosterIds.size, active);
}
for (const p of room.players.values()) {
  await send(p.id, { t: "body", name: p.login });
  assert.equal(p.body, p.login);
  if (p.zone !== zones.get(name)) await send(p.id, { t: "zone", name: zones.get(name) });
  assert.equal(p.zone, zones.get(name));
  await send(p.id, { t: "pose", x: p.id % 5, y: 0, z: 1, yaw: 1 });
}
room.venueRoster?.flush();
const changes = { sends: sends - admission.sends, sentBytes: sentBytes - admission.sentBytes };
if (room.venueRoster) for (const p of room.players.values()) {
  const row = rosterIds.get(p.id);
  assert.equal(row[3], p.zone);
  assert.equal(row[4], p.body);
}
// A public observer must lose a newly private actor's body and pose.
// A matching suite number at a different generation is also private.
let redacted = 0;
if (room.venueRoster && room.aquarium) {
  const a = room.players.get(1), b = room.players.get(2);
  const update = () => { room.venueRoster.body(b); room.venueRoster.flush(); };
  const before = { a: a.suite, b: b.suite };
  b.suite = { index: 1, generation: 7 };
  update();
  assert.equal(rosterIds.get(2).length, 4);
  redacted++;
  a.suite = { index: 1, generation: 8 };
  update();
  assert.equal(rosterIds.get(2).length, 4);
  redacted++;
  a.suite = before.a;
  b.suite = before.b;
  update();
  assert.equal(rosterIds.get(2)[4], b.body);
}
const voice = values.voice ? voiceBurst() : null;
let blocked = 0;
if (name === "timechain-sphere") {
  await send(1, { t: "zone", name: "sphere-0" });
  await send(1, { t: "door", op: "lock", room: 0, pin: "2468" });
  assert.equal(room.roomLocks.size, 1);
  for (const p of room.players.values()) if (p.id !== 1) {
    await send(p.id, { t: "zone", name: "sphere-0" });
    assert.equal(p.zone, "sphere");
    assert.equal(p.ws.locked, true);
    blocked++;
  }
  await send(1, { t: "door", op: "unlock", room: 0 });
  assert.equal(room.roomLocks.size, 0);
  await send(2, { t: "zone", name: "sphere-0" });
  assert.equal(room.players.get(2).zone, "sphere-0");
}
room.venueRoster?.flush();
await settle(150);
const delivery = room.islandOperations?.().venueMotion ?? null;
if (delivery) {
  assert.equal(delivery.failures, 0);
  assert.ok(delivery.ticks > 0 && delivery.rows > 0 && delivery.receivers > 0 && delivery.bytes > 0);
}
if (observe) assert.equal((await observe()).peakConnected, active);
const inRoom = { sends: sends - admission.sends, sentBytes: sentBytes - admission.sentBytes };
const remaining = [...room.players.values()].reverse();
for (const p of remaining) {
  if (p.ws === observer && room.venueRoster) {
    room.venueRoster.flush();
    assert.deepEqual([...rosterIds.keys()], [1]);
  }
  await room.webSocketClose(p.ws, 1000, "", true);
  p.ws.close(1000, "done");
}
await Promise.all([...wait]);
assert.equal(room.occupiedSeats(), 0);
assert.equal(sockets.size, 0);
assert.equal(room.roomLocks.size, 0);
const wire = room.islandOperations?.().wire;
if (wire) {
  await settle(2);
  const sample = await observe();
  assert.equal(sample.samples, 3);
  assert.equal(sample.peakOccupied, active);
  assert.deepEqual(sample.wire, wire);
  assert.equal(sample.receivers, delivery.receivers);
  assert.equal(wire.failed, 0);
  assert.equal(wire.sends, sends);
  assert.equal(wire.sentBytes, sentBytes);
  assert.equal(wire.voiceBytes, totals.voice.bytes + totals["voice-shared"].bytes);
  assert.equal(wire.rosterBytes, totals["venue-roster"].bytes);
}
const departures = { sends: sends - admission.sends - inRoom.sends,
  sentBytes: sentBytes - admission.sentBytes - inRoom.sentBytes };
console.log(JSON.stringify({ source: "offline", name, players: active, homes: homes.size, refused: 1, blocked,
  frames, bytes, sends, sentBytes, admission, changes, inRoom, departures, delivery, totals, full, redacted, voice, remaining: room.occupiedSeats() }));
