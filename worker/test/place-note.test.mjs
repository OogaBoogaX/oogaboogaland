// A player's signed note of their last accepted outside spot (place-note.js): the real Room, movement authority, seat
// directory and page client, with a flat floor for the island. A "deploy" is a new Room with none of the old sockets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import "./cloudflare-host.mjs";
import * as protocol from "../src/protocol.js";
import { sha256Hex } from "../src/crypto.js";
import { getPlayer } from "../src/db.js";
import { sfuClient } from "../src/sfu.js";
import { deliverHighscores } from "../src/highscore-store.js";
import * as studio from "../src/studio-policy.js";
import { movementAuthority } from "../src/movement-authority.js";
import { MOST } from "../src/partition-policy.js";
import { placeNotes } from "../src/place-note.js";
import { homeName, routeUpgrade, socketHome, splitIsland, venueName } from "../src/socket-home.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementControl, MovementDirectory } = await import("../src/movement-directory.js");

const DAY = 86400000, SPOT = { x: 6, y: 0, z: 3.5 };

function world(t, island = {}) {
  t.mock.timers.enable({ apis: ["Date"], now: 1766430000000 });
  const db = new DatabaseSync(":memory:"), storage = {
    sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) { db.exec("begin"); try { const a = fn(); db.exec("commit"); return a; } catch (e) { db.exec("rollback"); throw e; } },
    async getAlarm() { return null; }, async setAlarm() {}
  };
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", MOVEMENT_HOST: "partitioned", MOVEMENT_AUTHORITY: "1", DENSITY_BALANCE: "1",
    MOTION_CONTROL: {}, MOVEMENT_OWNERS: {},
    MOVEMENT: { getByName: name => new MovementDirectory({ id: { name }, storage, blockConcurrencyWhile: fn => fn() }, env) } };
  const control = new MovementControl({}, env), asked = [];
  env.MOVEMENT_CONTROL = { command: q => { asked.push(q.op); return env.down ? Promise.reject(new Error("down")) : control.command(q); } };
  const surface = { sweep: () => true, ray: () => true, ground: () => 0, ...island };
  const socket = () => ({ sent: [], closed: null, store: null,
    send(text) { if (this.closed) throw new Error("closed"); this.sent.push(JSON.parse(text)); },
    close(code, reason) { this.closed = { code, reason }; },
    serializeAttachment(v) { this.store = JSON.parse(JSON.stringify(v)); }, deserializeAttachment() { return this.store; } });
  const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8").replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
    .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
  const timers = new Map(), work = [];
  let timer = 0;
  const context = { ...protocol, ...studio, deliverHighscores, sfuClient, sha256Hex, getPlayer, CAST_ROWS: [], splitIsland, venueName, socketHome,
    movementAuthority, MOST, placeNotes, multiplayerRuntime: () => true, islandMotion: () => ({ changed() {}, tick() {}, deadline: () => Infinity }),
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketPair: class { constructor() { this[0] = socket(); this[1] = socket(); } },
    Response: class { constructor(body, init = {}) { this.status = init.status; this.webSocket = init.webSocket; } },
    WebSocketRequestResponsePair: class {}, URL, crypto, Date, Map, Set, console,
    setTimeout: (fn, ms) => { timers.set(++timer, { fn, ms }); return timer; }, clearTimeout: id => { timers.delete(id); } };
  runInNewContext(source, context);
  Object.defineProperty(context.Room, "propSurface", { value: surface });
  // One player's connection to the home the directory gives them. `room` keeps that home up, none is a deploy.
  async function join(id, { place = null, room = null } = {}) {
    const route = await routeUpgrade(env, { id, login: "player-" + id }), accepted = [];
    let restoring;
    const r = room ?? new context.Room({ id: { name: route.name }, setWebSocketAutoResponse() {}, blockConcurrencyWhile: fn => (restoring = fn()),
      acceptWebSocket(ws) { r.latest = ws; accepted.push(ws); }, getWebSockets: () => accepted.filter(ws => !ws.closed),
      getWebSocketAutoResponseTimestamp: () => null, waitUntil: p => work.push(p),
      storage: { get: async () => undefined, put: async () => {}, delete: async () => {}, getAlarm: async () => 0, setAlarm: async () => {} } }, env);
    await restoring;
    await r.fetch({ url: "https://island.invalid/room" + (place === null ? "" : "?place=" + encodeURIComponent(place)), headers: new Headers({
      upgrade: "websocket", "x-player-id": String(id), "x-player-login": "player-" + id, "x-player-display": "p", "x-player-contributor": "1", ...route.headers }) });
    const ws = r.latest, p = r.players.get(id);
    assert.equal(p.ws, ws);
    p.body = "fixture-" + id;
    return { id, room: r, ws, p, at: () => [p.x, p.y, p.z].map(n => +n.toFixed(2)), notes: () => ws.sent.filter(m => m.t === "place").map(m => m.note) };
  }
  const settle = async () => { while (work.length) await work.shift(); };
  return { env, join, asked, settle, storage,
    async second(r) {
      t.mock.timers.tick(1000);
      for (const [id, { fn, ms }] of [...timers]) if (ms === protocol.POSE_SAVE_MS) { timers.delete(id); fn(); }
      await settle();
    },
    // From wherever they are to `to`, at a walk, as the page reports it.
    async walk(a, to) {
      for (;;) {
        const dx = to.x - a.p.x, dz = to.z - a.p.z, far = Math.hypot(dx, dz), step = Math.min(1, .4 / (far || 1));
        t.mock.timers.tick(100);
        a.room.webSocketMessage(a.ws, JSON.stringify({ t: "pose", x: a.p.x + dx * step, y: to.y, z: a.p.z + dz * step, yaw: 1 }));
        await settle();
        if (far <= .4) return;
      }
    } };
}

test("regression: a reload, a deploy and a return the same day start a player where the server last had them", async t => {
  const w = world(t), first = await w.join(1), start = first.at();
  // Model a return whose initial welcome could have been lost. The
  // directory keeps the departure until a later page note supersedes it.
  assert.ok(await first.room.authority.depart(first.p));
  await w.second();
  await w.walk(first, SPOT);
  await w.second();
  const note = first.notes().at(-1);
  assert.deepEqual(first.at(), [6, 0, 3.5]);
  assert.notDeepEqual(start, first.at());
  assert.ok(first.notes().length <= 6, first.notes().length + " notes for a walk of two seconds");
  // Every socket cut at once, no goodbye. Without the note the server puts them back at the spawn.
  const bare = await w.join(1);
  assert.deepEqual(bare.at(), start);
  assert.notDeepEqual(bare.at(), first.at());
  const back = await w.join(1, { place: note });
  assert.deepEqual(back.at(), first.at());
  assert.deepEqual(back.ws.sent.find(m => m.t === "welcome").you.x, 6);
  // The page stands there too. Its first pose is taken as it is.
  back.room.webSocketMessage(back.ws, JSON.stringify({ t: "pose", ...SPOT, yaw: 1 }));
  assert.equal(back.ws.sent.filter(m => m.t === "outside-correction").length, 0);
  t.mock.timers.tick(DAY - 60000);
  assert.deepEqual((await w.join(1, { place: note })).at(), first.at());
  t.mock.timers.tick(120000);
  assert.notDeepEqual((await w.join(1, { place: note })).at(), first.at());
});

test("rule: a note cannot be made up, edited, lent or used to undo a walk while the server still has the player", async t => {
  const w = world(t), a = await w.join(1);
  await w.walk(a, SPOT);
  await w.second();
  const note = a.notes().at(-1), [text, sign] = note.split("~"), parts = text.split("_");
  const at = async (id, place) => (await w.join(id, { place })).at();
  const start = await at(1, null);
  for (const bad of ["", "~", "x".repeat(300), text, text + "~" + "A".repeat(43), note + "A", note.slice(0, -1),
    [parts[0], "50", ...parts.slice(2)].join("_") + "~" + sign, [String(Date.now() + 1), ...parts.slice(1)].join("_") + "~" + sign])
    assert.deepEqual(await at(1, bad), start, bad.slice(0, 40));
  const other = await w.join(2, { place: note });
  assert.notDeepEqual(other.at(), [6, 0, 3.5]);
  // Fuel, its recharge lock and the travel cooldown come back with the place, so a reload refills nothing.
  const tired = await w.join(1, { place: note });
  Object.assign(tired.p.outsideAnchor, { fuel: .1, recovering: true, nextTravel: Date.now() + 1500 });
  await w.walk(tired, { x: 7, y: 0, z: 3.5 });
  await w.second();
  const kept = (await w.join(1, { place: tired.notes().at(-1) })).p.outsideAnchor;
  assert.ok(kept.fuel < 1);
  assert.equal(kept.nextTravel, tired.p.outsideAnchor.nextTravel);
  // A second tab, or a reload the server hears of first. The older note loses to the live record.
  const live = await w.join(1, { place: note });
  await w.walk(live, { x: 12, y: 0, z: 3.5 });
  assert.deepEqual((await w.join(1, { place: note, room: live.room })).at(), [12, 0, 3.5]);
});

test("rule: a note into a wall built since is dropped, and none is given for a venue, a repeat or without the directory", async t => {
  const w = world(t), a = await w.join(1);
  await w.walk(a, SPOT);
  await w.second();
  const note = a.notes().at(-1), count = a.notes().length;
  const stand = async q => {
    q.room.webSocketMessage(q.ws, JSON.stringify({ t: "pose", x: q.p.x, y: q.p.y, z: q.p.z, yaw: q.p.yaw }));
    await w.second();
  };
  await stand(a);
  await stand(a);
  assert.equal(a.notes().length, count);
  a.p.zone = "lab.hall";
  a.p.outsideAnchor.x = 9;
  await a.room.placeNotes.give(a.p);
  assert.equal(a.notes().length, count);
  a.p.zone = "outside";
  a.p.outsideAnchor.y = -18;
  await a.room.placeNotes.give(a.p);
  assert.equal(a.notes().length, count);
  a.p.outsideAnchor.y = 0;
  assert.equal(w.asked.filter(op => op === "socketPlaceKey").length, 1, "One question for the key, however many notes");
  const built = world.call(null, { mock: { timers: { enable() {}, tick: ms => t.mock.timers.tick(ms) } } }, { sweep: () => false });
  await built.join(2);
  built.storage.sql.exec("insert into place_key values (1,?)", w.storage.sql.exec("select value from place_key").one().value);
  assert.notDeepEqual((await built.join(1, { place: note })).at(), [6, 0, 3.5]);

  const c = await w.join(3);
  w.env.down = true;
  await w.walk(c, { x: 4, y: 0, z: 3.5 });
  await w.second();
  assert.deepEqual(c.notes(), []);
  // Still in the same spot once it answers, and once the pause after its last failure is over.
  w.env.down = false;
  for (let i = 0; i < 5; i++) await stand(c);
  assert.equal(c.notes().length, 1);
});

test("regression: a full home asks for the key once, and after a failure only a returning player asks for five seconds", async t => {
  const w = world(t), a = await w.join(1), sent = [], placed = [], players = new Map();
  await w.walk(a, SPOT);
  await w.second();
  const note = a.notes().at(-1), before = w.asked.length;
  const notes = placeNotes({ env: w.env, players, send: (ws, m) => sent.push(m), authority: { place: (who, at) => placed.push(at.x) } });
  for (let id = 1; id <= 28; id++) players.set(id, { id, zone: "outside", ws: {}, outsideAnchor: { x: id, y: 0, z: 0, yaw: 0 } });
  const everybody = () => Promise.all([...players.values()].map(p => notes.give(p))), asks = () => w.asked.length - before;
  w.env.down = true;
  await everybody();
  await everybody();
  assert.deepEqual([asks(), sent.length], [1, 0]);
  await notes.take({ id: 1 }, note);
  assert.deepEqual([asks(), placed], [2, []]);
  w.env.down = false;
  t.mock.timers.tick(4999);
  await everybody();
  assert.deepEqual([asks(), sent.length], [2, 0]);
  await notes.take({ id: 1 }, note);
  assert.deepEqual([asks(), placed], [3, [6]]);
  // Its answer serves the notes as well, before the pause is over.
  await everybody();
  assert.deepEqual([asks(), sent.length], [3, 28]);
});

test("contract: the page hands its note to the island alone, from this visit or the last, under its own account", async () => {
  const urls = [], store = new Map(), listeners = new Map();
  const page = id => {
    let socket;
    class Socket { static OPEN = 1; constructor(url) { this.readyState = 1; socket = this; urls.push(url); } send() {} close() {} }
    const BL = { voiceBlend: protocol.BLEND, chatPolicy: {}, audience: {}, arcadeCabinets: {}, voice: new Proxy({}, { get: () => () => {} }) };
    runInNewContext(readFileSync(new URL("../../src/js/net.js", import.meta.url), "utf8"), {
      window: { BL, addEventListener: (type, fn) => listeners.set(type, fn), setTimeout() {}, clearTimeout() {}, clearInterval() {},
        localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } },
      WebSocket: Socket, document: { hidden: false, addEventListener() {} }, navigator: {}, Date, URLSearchParams, performance, ArrayBuffer,
      location: { protocol: "https:", host: "island.invalid", search: "" }
    });
    BL.net.state.me = { id, login: "p" };
    BL.net.rejoin();
    return note => socket.onmessage({ data: JSON.stringify(note ? { t: "place", note } : { t: "kick", reason: "replaced" }) });
  };
  page(1)("1766430000000_6_0_3.5_1_1_0_0~sig");
  assert.equal(urls.at(-1), "wss://island.invalid/room");
  assert.equal(store.size, 0, "Written as the page hides, not with each note");
  listeners.get("pagehide")();
  assert.deepEqual([...store], [["oogaboogaland.place.1", "1766430000000_6_0_3.5_1_1_0_0~sig"]]);
  page(1);
  assert.equal(new URL(urls.at(-1)).searchParams.get("place"), "1766430000000_6_0_3.5_1_1_0_0~sig");
  page(2);
  assert.equal(urls.at(-1), "wss://island.invalid/room");
  const old = page(1), hideOld = listeners.get("pagehide");
  old("old");
  old();
  page(1)("new");
  listeners.get("pagehide")();
  hideOld();
  assert.equal(store.get("oogaboogaland.place.1"), "new", "a replaced tab cannot overwrite the active landing");
});
