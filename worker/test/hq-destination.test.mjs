// The browser chooses a venue, never the account's numbered home. Exercise
// both Room upgrades and the bedroom lock with real in-memory directory and D1 rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { runInNewContext } from "node:vm";
import { memoryD1 } from "./cloudflare-host.mjs";
import * as protocol from "../src/protocol.js";
import { ownerLayouts } from "../src/bedroom-layouts.js";
import { ringDoor } from "../src/bedroom-access.js";
import { bedroomBoundary, changeRoom, publishRoom, refreshBedroomAccess } from "../src/main-room.js";
import { routeUpgrade } from "../src/socket-home.js";
import { reserveTransfer, cancelTransfer, acceptTransfer } from "../src/voice-transfer.js";

// Workers import the generated cast directly. Node needs its JSON attribute.
const json = registerHooks({ resolve(specifier, context, next) {
  const result = next(specifier, context);
  if (specifier === "./characters.gen.json") result.importAttributes = { type: "json" };
  return result;
} });
const { Room } = await import("../src/room.js");
json.deregister();
const { MovementDirectory } = await import("../src/movement-directory.js");
const { DatabaseSync } = await import("node:sqlite");

const hq = "island-hq", names = ["owner", "guest", "visitor"];
const settings = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", SITE_PLAYER_LIMIT: "64",
  DESTINATION_ADMISSION: "1", DESTINATION_CAPACITY: "64", DESTINATION_HQ: "1", PERSONAL_BEDROOMS: "1", CHARACTER_REPOS: "1" };
const socket = () => ({
  sent: [], readyState: 1, send(text) { if (typeof text === "string") this.sent.push(JSON.parse(text)); },
  close() { this.readyState = 3; }, serializeAttachment(v) { this.saved = structuredClone(v); },
  deserializeAttachment() { return structuredClone(this.saved); }
});
globalThis.WebSocketRequestResponsePair = class {};
globalThis.WebSocketPair = class { constructor() { this[1] = socket(); this[0] = { peer: this[1] }; } };
globalThis.Response = class { constructor(body, init) { Object.assign(this, init); } };

async function host(t) {
  const rooms = new Map(), db = new DatabaseSync(":memory:"), DB = memoryD1(new URL("../migrations/", import.meta.url));
  t.after(() => { db.close(); DB.raw.close(); });
  DB.raw.exec(`
    INSERT INTO players(id,login,created_at,last_login_at) VALUES (1,'owner',0,1),(2,'guest',0,1),(3,'visitor',0,1);
    INSERT INTO character_repos(player_id,repo_id) VALUES(1,1);
    INSERT INTO main_room_claims(room_key,player_id,repo_id) VALUES('HQ-34',1,1);
    INSERT INTO bedroom_guests(owner,guest) VALUES(1,2);
    INSERT INTO bedroom_privacy(player_id,locked) VALUES(1,1);`);
  const storage = {
    sql: { exec(query, ...args) {
      const rows = db.prepare(query).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one: () => rows[0] };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const value = fn(); db.exec("commit"); return value; }
      catch (e) { db.exec("rollback"); throw e; }
    },
    async getAlarm() { return 0; }, async setAlarm() {}
  };
  const directory = new MovementDirectory({ id: { name: "outside-v1" }, storage },
    { ...settings, MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", MOVEMENT_OWNERS: {} });
  const env = { ...settings, DB, ROOM: { getByName: name => rooms.get(name) },
    MOVEMENT_CONTROL: directory, MOTION_CONTROL: {} };
  const start = async name => {
    let ready;
    const sockets = [], saved = new Map();
    const ctx = rooms.get(name)?.ctx || {
      id: { name }, acceptWebSocket: ws => sockets.push(ws), getWebSockets: () => sockets.filter(ws => ws.readyState === 1),
      setWebSocketAutoResponse() {}, getWebSocketAutoResponseTimestamp: () => new Date(), waitUntil() {},
      storage: { get: async k => saved.get(k), put: async (k, v) => saved.set(k, structuredClone(v)),
        delete: async k => saved.delete(k), getAlarm: async () => 0, setAlarm: async () => {} }
    };
    ctx.blockConcurrencyWhile = fn => (ready = fn());
    const room = new Room(ctx, env);
    rooms.set(name, room);
    await ready;
    return room;
  };
  const dial = async (id, url) => {
    const login = names[id - 1], route = await routeUpgrade(env, { id, login });
    const home = rooms.get(route.name) || await start(route.name);
    return home.fetch(new Request(url, { headers: { ...route.headers, upgrade: "websocket",
      "x-player-id": String(id), "x-player-login": login, "x-player-contributor": "1" } }));
  };
  await start(hq);
  return { rooms, start, dial, env, directory };
}

function browser() {
  const sockets = [], timers = new Map();
  let serial = 0;
  const fire = match => {
    const timer = [...timers].find(([, t]) => match(t.ms));
    assert.ok(timer, "scheduled dial deadline or backoff");
    timers.delete(timer[0]);
    timer[1].fn();
  };
  class Socket {
    static OPEN = 1;
    constructor(url) { this.url = url; this.readyState = 1; sockets.push(this); }
    send() {}
    close() { this.readyState = 3; }
  }
  const BL = { voiceBlend: protocol.BLEND, broadcastWire: protocol.broadcastWire, outlookChairs: globalThis.BL.outlookChairs,
    reactionPolicy: globalThis.BL.reactionPolicy, chatPolicy: {}, audience: {}, arcadeCabinets: {},
    voice: { restart() {}, resumed() {}, stop() {}, setPeers() {},
      crossing() { assert.fail("HQ must start a fresh voice connection"); } } };
  const window = { BL, addEventListener() {}, removeEventListener() {}, setInterval() {}, clearInterval() {},
    setTimeout(fn, ms) { timers.set(++serial, { fn, ms }); return serial; },
    clearTimeout(id) { timers.delete(id); } };
  runInNewContext(readFileSync(new URL("../../src/js/net.js", import.meta.url), "utf8"), {
    window, document: { hidden: false, addEventListener() {}, removeEventListener() {} }, location: { protocol: "https:", host: "island.invalid" },
    navigator: {}, WebSocket: Socket, URLSearchParams, Date, performance, ArrayBuffer
  });
  BL.net.state.me = { id: 1, login: "owner" };
  BL.net.rejoin();
  return { sockets, net: BL.net, timers, fire };
}

test("contract: numbered homes share one locked HQ through a reload, a basement visit and a drain", async t => {
  const { rooms, start, dial, env, directory } = await host(t);
  env.MOVEMENT_AUTHORITY = "1";
  const { sockets, net } = browser();
  const enter = async () => {
    const current = sockets.at(-1), response = await dial(1, current.url);
    assert.equal(response.status, 101);
    const welcome = response.webSocket.peer.sent.find(m => m.t === "welcome");
    assert.deepEqual(welcome.venues, [hq]);
    current.onmessage({ data: JSON.stringify(welcome) });
    assert.equal(net.state.room, "live");
    return welcome;
  };
  const home = await enter(), island = rooms.get("island:1");
  assert.ok(!home.interiors && !home.lighting);
  const gates = p => p.ws.sent.findLast(m => m.t === "bedrooms");
  const outside = island.players.get(1), closed = gates(outside);
  assert.ok(closed.gates.length && closed.gates.every(row => !row[2]));
  assert.ok(!closed.own && !closed.token);
  const send = (r, id, m) => r.webSocketMessage(r.players.get(id).ws, JSON.stringify(m));
  const pose = z => ({ t: "pose", x: 0, y: -7, z, yaw: 0 });
  for (const name of ["hq", "hq-basement"]) {
    assert.ok(island.wrongVenue(name));
    await send(island, 1, { t: "zone", name });
    assert.equal(island.players.get(1).zone, "outside");
  }
  await send(island, 1, pose(37));
  assert.equal(outside.y, home.you.y);
  Object.assign(outside.outsideAnchor, { x: 21, y: 0, z: 28.5, fuel: .4, recovering: true });
  net.setZone("hq");
  const url = new URL(sockets.at(-1).url);
  assert.equal(url.searchParams.get("room"), hq);
  assert.equal(url.searchParams.get("arrival"), home.nextArrival);
  assert.equal((await dial(1, url.href + "&zone=hq")).status, 400);
  assert.ok(island.players.has(1));
  const here = await enter();
  assert.equal(here.destination, hq);
  assert.ok(here.connectionToken.startsWith("hq:") && here.interiors && here.lighting);
  assert.equal(island.players.size, 0);
  let room = rooms.get(hq);
  assert.ok(room.bedrooms && room.wrongVenue("outside"));
  assert.equal(room.capacity, 64);
  assert.ok(room.players.get(1).linksPaused);
  assert.equal(gates(room.players.get(1)).own.key, "HQ-34");
  net.setZone("hq-basement");
  net.setZone("hq");
  assert.equal(sockets.length, 2);
  const address = "https://island.invalid/room?room=" + hq;
  for (const id of [2, 3]) assert.equal((await dial(id, address)).status, 101);
  assert.notEqual(room.players.get(1).seat.home, room.players.get(2).seat.home);
  const admitted = id => gates(room.players.get(id)).gates.find(([key]) => key === "HQ-34")[2];
  assert.equal(admitted(2), true);
  assert.equal(admitted(3), false);
  for (const id of [1, 2, 3]) {
    await send(room, id, { t: "body", name: names[id - 1] });
    await send(room, id, { t: "zone", name: "hq" });
    await send(room, id, { t: "hub", on: true, crew: true });
    await send(room, id, pose(id === 3 ? 22 : 37));
    room.saveAttachment(room.players.get(id));
  }
  await send(room, 3, { t: "blend", to: "hq", k: 20 });
  assert.ok(room.players.get(1).ws.sent.some(m => m.t === "blend" && m.id === 3 && m.to === "hq" && m.k === 20));
  const chair = room.chairs[0];
  await send(room, 3, { ...pose(chair.z), x: chair.x });
  await send(room, 3, { t: "outlook", i: 0, mode: "sit" });
  assert.equal(chair.owner, 3);
  await send(room, 3, { t: "hub", on: false });
  assert.equal(chair.owner, 0);
  await send(room, 3, { t: "hub", on: true });
  env.MOVEMENT_HOST = "drain";
  const legacy = await start("island");
  const refreshed = t.mock.method(legacy, "refreshBedrooms");
  room = await start(hq);
  assert.ok(!room.hostId, "No NPC host in the private venue");
  assert.equal(room.players.get(1).bedroom.key, "HQ-34");
  assert.equal(room.players.get(2).bedroom.key, "HQ-34");
  env.DB.raw.exec("DELETE FROM bedroom_guests WHERE owner=1 AND guest=2");
  await refreshBedroomAccess(env);
  assert.equal(refreshed.mock.callCount(), 1);
  assert.equal(admitted(2), false);
  assert.ok(!room.players.get(2).bedroom);
  assert.ok(room.players.get(2).ws.sent.some(m => m.t === "bedroom-return"));
  assert.equal(room.players.get(1).bedroom.key, "HQ-34");
  await send(room, 3, pose(37));
  const outsider = room.players.get(3);
  assert.ok(outsider.z < 25 && outsider.ws.sent.some(m => m.t === "bedroom-return" && m.key === "HQ-34"));
  await send(room, 3, { t: "zone", name: "hq-basement" });
  await send(room, 3, { t: "zone", name: "outside" });
  assert.equal(outsider.zone, "hq-basement");
  let signalled = false;
  const changed = room.bedroomVoiceChanged.bind(room);
  room.bedroomVoiceChanged = () => { signalled = room.players.get(1).linksPaused; changed(); };
  const reload = await dial(1, "https://island.invalid/room?resume=" + here.resume);
  assert.equal(reload.status, 101);
  assert.ok(signalled, "Resume propagates a pause even without client preferences");
  const resumed = reload.webSocket.peer.sent.find(m => m.t === "welcome");
  assert.ok(resumed.resumed && resumed.interiors && resumed.destination === hq);
  assert.ok(room.players.get(1).linksPaused);
  const fresh = browser();
  fresh.sockets.at(-1).onmessage({ data: JSON.stringify(resumed) });
  assert.equal(fresh.net.state.zone, "hq", "the welcome beats the landscape build");
  fresh.net.setZone("none");
  fresh.net.setZone("hq");
  fresh.net.setZone("hq-basement");
  assert.equal(fresh.sockets.length, 1, "the cold page knows its existing HQ socket");
  const entering = browser();
  entering.net.setZone("none");
  entering.sockets[0].onmessage({ data: JSON.stringify(resumed) });
  assert.equal(entering.sockets.length, 1);
  entering.net.setZone("outside");
  assert.equal(entering.sockets.length, 2, "an actual exit still goes home");
  const interrupted = browser();
  interrupted.fire(ms => ms === 12000);
  assert.equal(interrupted.sockets[0].readyState, 3, "first dial without a welcome expires");
  interrupted.fire(ms => ms >= 375 && ms <= 625);
  interrupted.sockets[1].onmessage({ data: JSON.stringify(resumed) });
  assert.ok(![...interrupted.timers.values()].some(t => t.ms === 12000));
  interrupted.net.setZone("hq");
  interrupted.sockets[1].onclose({ code: 1006 });
  interrupted.fire(ms => ms >= 375 && ms <= 625);
  const pending = interrupted.sockets[2];
  assert.equal(new URL(pending.url).searchParams.get("resume"), resumed.resume);
  interrupted.fire(ms => ms === 12000);
  assert.equal(pending.readyState, 3, "a stalled resume also expires");
  interrupted.fire(ms => ms >= 637 && ms <= 1063);
  assert.equal(interrupted.sockets[3].url, pending.url, "second resume keeps the HQ destination and key");
  await send(room, 1, { ...pose(28), x: -21.6, y: 0 });
  sockets.at(-1).onmessage({ data: JSON.stringify(resumed) });
  net.setZone("outside");
  assert.equal(new URL(sockets.at(-1).url).searchParams.has("room"), false);
  assert.equal(new URL(sockets.at(-1).url).searchParams.get("arrival"), resumed.nextArrival);
  const back = await enter();
  assert.ok(!back.interiors && !back.lighting && !room.players.has(1));
  assert.ok(island.players.has(1));
  const landing = island.players.get(1).outsideAnchor;
  assert.ok(landing.x < -20 && Math.abs(landing.z - 28.5) < 1, "walk out by the opposite mouth");
  assert.equal(landing.fuel, .4);
  assert.equal(landing.recovering, true);
  await send(room, 3, { t: "zone", name: "hq" });
  await send(room, 3, { t: "hub", on: true });
  await send(room, 3, pose(24));
  assert.ok(await room.knockBedroom(3, "HQ-34"));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(island.players.get(1).ws.sent.some(m => m.t === "bedroom-request" && m.visitor === 3));
  assert.equal((await dial(1, address)).status, 503);
  assert.ok(island.players.has(1));
  // A player flying out over a basement outlook keeps that public exit.
  await send(room, 3, { t: "zone", name: "hq-basement" });
  await send(room, 3, { ...pose(14.44), x: 25, y: -23.5 });
  assert.equal(room.players.get(3).x, 25);
  // If this home no longer routes to HQ, a cold dial can still return home.
  env.DESTINATION_HQ = "0";
  const home3 = await start("island:" + room.players.get(3).seat.home);
  assert.equal((await dial(3, "https://island.invalid/room")).status, 101);
  assert.ok(home3.players.has(3) && !room.players.has(3));
  const below = home3.players.get(3).outsideAnchor;
  assert.deepEqual([below.x, below.y, below.z], [25, -23.5, 14.44]);
  assert.equal((await directory.command({ op: "socketCounts" })).total, 3);
});

test("regression: live privacy edits and an accepted swap reach both door authorities during drain", async t => {
  const { rooms, env, start, dial } = await host(t);
  const source = "HQ-34", room = "HQ-33", { DB } = env;
  DB.raw.exec("UPDATE players SET last_login_at = unixepoch(); INSERT INTO character_repos(player_id,repo_id) VALUES(2,2)");
  await DB.batch(publishRoom(DB, 1, 1, { format: 1, room: source }));
  await DB.batch(publishRoom(DB, 2, 2, { format: 1, room }));
  const island = rooms.get(hq);
  assert.equal((await dial(1, "https://island.invalid/room?room=" + hq)).status, 101);
  env.MOVEMENT_HOST = "off";
  await start("emberden-aquarium");
  const legacy = await start("island");
  const headers = { upgrade: "websocket", "x-player-id": "2", "x-player-login": "guest", "x-player-contributor": "1" };
  assert.equal((await legacy.fetch(new Request("https://island.invalid/room", { headers }))).status, 101);
  env.MOVEMENT_HOST = "drain";
  const flag = (r, id, key, op, on) => r.webSocketMessage(r.players.get(id).ws, JSON.stringify({ t: "bedroom", key, op, on }));
  await Promise.all([flag(island, 1, source, "locked", false), flag(legacy, 2, room, "dnd", true)]);
  assert.equal(legacy.bedrooms.rooms.get(source).locked, false);
  assert.equal(island.bedrooms.rooms.get(room).dnd, true);
  const refresh = t.mock.method(legacy, "refreshBedrooms");
  refresh.mock.mockImplementationOnce(async () => { throw Object.assign(new Error("Restarted"), { retryable: true }); });
  island.players.get(1).nextBedroom = 0;
  await flag(island, 1, source, "locked", true);
  assert.equal(refresh.mock.callCount(), 2);
  island.players.get(1).nextBedroom = 0;
  await flag(island, 1, source, "locked", true);
  assert.equal(refresh.mock.callCount(), 3, "a repeated restriction repairs a missed refresh");
  assert.ok(legacy.bedrooms.rooms.get(source).locked);
  const offer = { action: "offer", source, room, other: "guest" };
  assert.equal(await changeRoom(env, 1, offer), false, "Do Not Disturb also protects the offer inbox");
  legacy.players.get(2).nextBedroom = 0;
  await flag(legacy, 2, room, "dnd", false);
  assert.equal(island.bedrooms.rooms.get(room).dnd, false);
  DB.raw.exec("DELETE FROM bedroom_guests WHERE owner=1 AND guest=2");
  await refreshBedroomAccess(env);
  for (const [from, to, visitor, owner, key] of [[island, legacy, 1, 2, room], [legacy, island, 2, 1, source]]) {
    const door = bedroomBoundary(key);
    Object.assign(from.players.get(visitor), { zone: "hq", body: names[visitor - 1], inHub: true,
      x: 24 * door.sin, y: door.floor, z: -24 * door.cos });
    assert.ok(await ringDoor(env, visitor, key));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.ok(to.players.get(owner).ws.sent.some(m => m.t === "bedroom-request" && m.visitor === visitor));
  }
  assert.ok(await changeRoom(env, 1, offer));
  const { token } = DB.raw.prepare("SELECT token FROM main_room_offers").get();
  const cleared = t.mock.method(legacy.bedrooms, "evacuate");
  assert.ok(await island.commitBedroom(2, { action: "accept", source, room, other: "owner", token }));
  assert.deepEqual(cleared.mock.calls.map(c => c.arguments[0]), [source, room]);
  for (const r of [legacy, island]) {
    assert.equal(r.bedrooms.rooms.get(source).owner, 2);
    assert.equal(r.bedrooms.rooms.get(room).owner, 1);
    assert.ok(r.bedrooms.rooms.get(room).locked);
  }
});

test("contract: owner layout writes follow the same HQ authority as door admission", async t => {
  const { rooms, env, start } = await host(t);
  const layout = { format: 1, room: "HQ-34", palette: "lagoon", lighting: "amber", furniture: "console",
    art: "orchard", rug: "diamond", shelf: ["books", "apple", "plant"], welcome: "Home" };
  await env.DB.batch(publishRoom(env.DB, 1, 1, layout));
  const initial = await ownerLayouts(env.DB, 1);
  const edit = { action: "layout", operation: "duplicate", index: 0, name: "Study", room: layout.room, version: initial.version };
  for (const name of ["island", "island:1"]) assert.equal(await (await start(name)).commitBedroom(1, edit), null);
  assert.equal(await rooms.get(hq).commitBedroom(2, edit), null);
  assert.ok(await rooms.get(hq).commitBedroom(1, edit));
  assert.equal((await ownerLayouts(env.DB, 1)).slots[1].name, "Study");
  assert.equal(await rooms.get(hq).commitBedroom(1, edit), null, "Stale version");
  env.MOVEMENT_HOST = "off";
  const original = await start("island");
  env.MOVEMENT_HOST = "drain";
  const evacuated = t.mock.method(original.bedrooms, "evacuate");
  const { version } = await ownerLayouts(env.DB, 1);
  assert.ok(await rooms.get(hq).commitBedroom(1, { ...edit, operation: "select", index: 1, version }));
  assert.deepEqual(evacuated.mock.calls.map(c => c.arguments[0]), [layout.room]);
});

test("rule: crossing the HQ threshold in either direction needs a fresh voice join", async () => {
  const home = "island:1";
  const env = { ...settings, SITE_VOICE: "1", VOICE_TRANSFER: "1", ROOM: {
    getByName() { assert.fail("HQ handoff tried to claim the old session"); }
  } };
  const room = name => ({ env, ctx: { id: { name }, storage: { async put() {}, async delete() {} } },
    capacity: 32, players: new Map(), sfu: {}, socketHome: {}, siteBridge: () => ({}),
    onChatStage: () => false, scheduleAlarm() {}, queueClose() {} });
  const create = source => ({ id: 1, nextArrival: "arrival", seat: { source, key: "seat", revision: 1, until: Date.now() + 30000 },
    voice: { pub: "tx", sub: "rx", gen: 1, pubMid: "out", track: "mic", carry: true } });
  const control = room(home);
  reserveTransfer(control, create(home), "arrival", "emberden-aquarium");
  assert.ok(control.voiceTransfers.has(1));
  await cancelTransfer(control, 1);
  for (const [source, target] of [[home, hq], [hq, home]]) {
    const old = room(source), next = room(target), p = create(source);
    reserveTransfer(old, p, "arrival", target);
    assert.ok(!old.voiceTransfers?.has(1));
    assert.equal(p.voice.sub, "rx", "the source must still retire its sessions");
    const incoming = { ...create(target), voice: {}, ws: {} };
    incoming.seat.revision++;
    next.players.set(1, incoming);
    await acceptTransfer(next, incoming, "arrival", source);
    assert.ok(!incoming.voiceTransferred && !incoming.voice.sub);
  }
});
