// Offline single-authority rehearsal. Run in a combined checkout or point
// --rooms at a trusted local #1500 checkout. This standalone Node process
// supplies private WebSocket, storage and authenticated seat fixtures only.
import "../worker/test/cloudflare-host.mjs";
import { strict as assert } from "node:assert";
import { register } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as settle } from "node:timers/promises";

const { values } = parseArgs({ options: { rooms: { type: "string", default: "." },
  players: { type: "string", default: "64" }, name: { type: "string", default: "timechain-sphere" } } });
const active = Number(values.players), name = values.name;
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
    sentBytes += typeof data === "string" ? Buffer.byteLength(data) : data.byteLength;
  }
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
  close(code, reason) { this.closed = reason; this.readyState = 3; sockets.delete(this); }
}
globalThis.WebSocketPair = class {
  constructor() { const peer = new LocalSocket(); return [{ peer }, peer]; }
};
const wait = new Set();
let ready, alarm = null;
const ctx = {
  id: { name }, blockConcurrencyWhile(fn) { return ready = fn(); }, setWebSocketAutoResponse() {},
  getWebSockets: () => [...sockets], acceptWebSocket(ws) { sockets.add(ws); }, getWebSocketAutoResponseTimestamp: () => null,
  waitUntil(p) { wait.add(p); p.finally(() => wait.delete(p)); },
  storage: { get: async k => Array.isArray(k) ? new Map() : structuredClone(stored.get(k)),
    put: async (k, v) => stored.set(k, structuredClone(v)), delete: async k => stored.delete(k),
    setAlarm: async at => { alarm = at; }, getAlarm: async () => alarm }
};
const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", DESTINATION_ADMISSION: "1",
  DESTINATION_SPHERE: "1", DESTINATION_ARCADE: "1", DESTINATION_STUDIO: "1", DESTINATION_CASINO: "1",
  DESTINATION_CAPACITY: String(active), ROOM: { getByName: () => ({ commonsSnapshot: () => ({ lines: [], links: [] }) }) } };
const room = new Room(ctx, env);
await ready;
assert.equal(room.capacity, active, "Requires the staging venue capacity implementation");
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
for (let id = 1; id < active; id++) await join(id);
const final = await Promise.all([join(active), join(active + 1)]);
assert.equal(final.filter(ws => ws.closed === "full").length, 1);
assert.equal(room.occupiedSeats(), active);
assert.equal(room.arrivals.size, 0);
assert.equal(homes.size, 32);
const admission = { sends, sentBytes };
for (const p of room.players.values()) {
  await send(p.id, { t: "body", name: p.login });
  assert.equal(p.body, p.login);
  if (p.zone !== zones.get(name)) await send(p.id, { t: "zone", name: zones.get(name) });
  assert.equal(p.zone, zones.get(name));
  await send(p.id, { t: "pose", x: p.id % 5, y: 0, z: 1, yaw: 1 });
}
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
await settle(150);
const delivery = room.islandOperations?.().venueMotion ?? null;
if (delivery) {
  assert.equal(delivery.failures, 0);
  assert.ok(delivery.ticks > 0 && delivery.rows > 0 && delivery.receivers > 0 && delivery.bytes > 0);
}
const inRoom = { sends: sends - admission.sends, sentBytes: sentBytes - admission.sentBytes };
for (const p of room.players.values()) {
  await room.webSocketClose(p.ws, 1000, "", true);
  p.ws.close(1000, "done");
}
await Promise.all([...wait]);
assert.equal(room.occupiedSeats(), 0);
assert.equal(sockets.size, 0);
assert.equal(room.roomLocks.size, 0);
console.log(JSON.stringify({ source: "offline", name, players: active, homes: homes.size, refused: 1, blocked,
  frames, bytes, sends, sentBytes, admission, inRoom, delivery, remaining: room.occupiedSeats() }));
