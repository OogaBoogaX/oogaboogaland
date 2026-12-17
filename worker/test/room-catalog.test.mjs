// The Room's catalog boundary: adoption and hibernation use storage; messages do not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import * as studio from "../src/studio-policy.js";
import { roomCatalog } from "../src/room-catalog.js";
import { CATALOG_MAX_STALE_MS } from "../src/character-catalog.js";

const START = 1800000000000, KEY = "characterCatalogV1";
const snapshot = (at, generation = 1, rows = [{ handle: "New-Ooga", github_login: "owner" }]) => ({
  roster: createHash("sha256").update(JSON.stringify([1, "v1", "a".repeat(40), rows.map((row) => row.handle)])).digest("hex"),
  revision: String(generation).repeat(64), generation, baseline: "a".repeat(40), engine: "v1", rows, checkedAt: at,
  catalog: { rows }, activation: { revision: String(generation).repeat(64), generation },
});
// Validation of catalog bytes belongs to the loader's own tests. This stand-in
// gives the real Room controlled accepted revisions, failures and expiry.
const loader = (state) => {
  let accepted = null;
  return {
    current: () => accepted && state.now - accepted.checkedAt < CATALOG_MAX_STALE_MS ? accepted : null,
    async read() { state.reads++; if (state.remote) accepted = state.remote; return this.current(); },
    async restore(saved) {
      state.restores++;
      if (!saved || state.now - saved.checkedAt >= CATALOG_MAX_STALE_MS || !saved.catalog?.rows) return false;
      accepted = snapshot(saved.checkedAt, saved.activation.generation, saved.catalog.rows);
      return true;
    },
  };
};
const plain = (value) => JSON.parse(JSON.stringify(value));
const host = async ({ enabled = true, rows = [], name = "island" } = {}) => {
  const state = { now: START, remote: snapshot(START), reads: 0, restores: 0 };
  const stored = new Map(), writes = [], sockets = [], timers = new Map();
  let ready, nextTimer = 0;
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [state.now])); } static now() { return state.now; } }
  const socket = () => ({ readyState: 1, sent: [], attachment: null, closed: null,
    send(text) { this.sent.push(typeof text === "string" ? JSON.parse(text) : text); }, close(code, reason) { this.closed = { code, reason }; this.readyState = 3; },
    serializeAttachment(value) { this.attachment = structuredClone(value); }, deserializeAttachment() { return this.attachment; } });
  class Response { constructor(body, options = {}) { this.body = body; this.status = options.status || 200; this.webSocket = options.webSocket; } async json() { return JSON.parse(this.body); } }
  const env = enabled ? { CHARACTER_CATALOG_ENABLED: "1" } : {};
  const context = { ...protocol, ...studio, CAST_ROWS: rows, Date: Clock, Map, Set, ArrayBuffer, DataView, URL, Headers, Response, crypto, console,
    roomCatalog: { key: roomCatalog.key, create: (e, embedded, index, clock) => roomCatalog.create(e, embedded, index, clock, loader(state)) },
    DurableObject: class { constructor(ctx, e) { this.ctx = ctx; this.env = e; } }, WebSocketRequestResponsePair: class {},
    WebSocketPair: class { constructor() { this[0] = socket(); this[1] = socket(); } }, sfuClient: () => null,
    getPlayer: async () => ({ banned_at: null }), deliverHighscores: async () => {}, sha256Hex: async () => "hash",
    setTimeout: (fn) => { timers.set(++nextTimer, fn); return nextTimer; }, clearTimeout: (id) => timers.delete(id),
  };
  const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
  runInNewContext(source, context);
  const ctx = { id: { name }, setWebSocketAutoResponse() {}, blockConcurrencyWhile: (fn) => { ready = fn(); },
    acceptWebSocket: (ws) => sockets.push(ws), getWebSockets: () => sockets.filter((ws) => ws.readyState === 1),
    getWebSocketAutoResponseTimestamp: () => new Date(state.now), waitUntil() {},
    storage: { get: async (key) => structuredClone(stored.get(key)), put: async (key, value) => { writes.push(key); stored.set(key, structuredClone(value)); },
      delete: async (key) => stored.delete(key), getAlarm: async () => null, setAlarm: async () => {} },
  };
  const h = { state, stored, writes, sockets, ctx, env, socket, timers };
  h.wake = async () => { h.room = new context.Room(ctx, env); await ready; return h.room; };
  h.join = async (id = 1, login = "owner", resume = null) => {
    const count = sockets.length;
    const entry = env.ROOM ? env.ROOM.getByName("island") : h.room;
    const response = await entry.fetch({ url: `https://island.invalid/room?zone=${name}${resume ? "&resume=" + resume : ""}`, headers: new Headers({ upgrade: "websocket",
      "x-player-id": String(id), "x-player-login": login, "x-player-contributor": "0" }) });
    return { response, ws: sockets[count] };
  };
  h.send = (ws, msg) => h.room.webSocketMessage(ws, JSON.stringify(msg));
  await h.wake();
  return h;
};

test("disabled Room retains its embedded cast and wire format without catalog storage", async () => {
  const h = await host({ enabled: false, rows: [{ handle: "owner" }] });
  const { response, ws } = await h.join();
  assert.equal(response.status, 101);
  assert.equal(ws.sent.find((msg) => msg.t === "welcome").catalog, undefined);
  assert.equal(h.state.reads, 0); assert.equal(h.state.restores, 0);
  assert.ok(!h.writes.includes(KEY));
  h.send(ws, { t: "body", name: "owner" });
  assert.equal(h.room.players.get(1).body, "owner");
});

test("accepted catalog owns aliases absent from the embedded cast and publishes welcome metadata", async () => {
  const h = await host(), { response, ws } = await h.join();
  assert.equal(response.status, 101);
  assert.equal(ws.sent.find((msg) => msg.t === "welcome").catalog.generation, 1);
  assert.ok(h.stored.has(KEY));
  h.send(ws, { t: "body", name: "New-Ooga" });
  assert.equal(h.room.players.get(1).body, "New-Ooga");
  assert.equal((await h.join(2, "New-Ooga")).response.status, 403, "a login cannot take another owner's alias");
});

test("hibernation restores the accepted authority before ownership checks during a storage-feed outage", async () => {
  const h = await host(), { ws } = await h.join();
  h.send(ws, { t: "body", name: "New-Ooga" });
  h.state.remote = null;
  const writes = h.writes.filter((key) => key === KEY).length;
  await h.wake();
  assert.equal(ws.closed, null);
  assert.equal(h.room.players.get(1).body, "New-Ooga");
  assert.equal(h.writes.filter((key) => key === KEY).length, writes, "an unchanged restored authority is not rewritten");
  assert.equal(h.room.catalog.metadata().generation, 1);
});

test("expired authority preserves existing sockets but refuses admission and body/outdoor grants without message I/O", async () => {
  const h = await host(), { ws } = await h.join();
  h.send(ws, { t: "body", name: "New-Ooga" });
  h.state.remote = null; h.state.now += CATALOG_MAX_STALE_MS;
  await h.wake();
  assert.equal(ws.closed, null, "an expired restore must not evict against the embedded cast");
  assert.equal((await h.join(2)).response.status, 503);
  const reads = h.state.reads;
  h.send(ws, { t: "body", name: "gorilla:New-Ooga" });
  assert.equal(h.room.players.get(1).body, "New-Ooga", "a refused grant preserves the existing body");
  assert.equal(ws.sent.at(-1).reason, "catalog-unavailable");
  h.send(ws, { t: "outdoor", v: 1, op: "enter", epoch: 1, scope: "main" });
  assert.equal(ws.sent.at(-1).op, "refused");
  h.send(ws, { t: "body", name: null });
  assert.equal(h.room.players.get(1).body, null, "releasing a body still works");
  assert.equal(h.state.reads, reads, "messages do not refresh storage");
  assert.equal(ws.closed, null);
});

test("a sweep accepts a new valid revision and applies its ownership decisions", async () => {
  const h = await host(), { ws } = await h.join();
  h.state.now += 60000;
  h.state.remote = snapshot(h.state.now, 2, []);
  await h.room.alarm();
  assert.equal(ws.closed.reason, "revoked");
  assert.equal(h.stored.get(KEY).activation.generation, 2);
});

test("an authority outage refuses voice grants while leave still cleans up without refreshing", async () => {
  const h = await host(), { ws } = await h.join(), p = h.room.players.get(1);
  h.room.sfu = {};
  h.state.remote = null; h.state.now += CATALOG_MAX_STALE_MS;
  const request = (op) => ({ url: `https://island.invalid/voice/${op}`,
    headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => ({}) });
  assert.equal((await h.room.fetch(request("session"))).status, 503);
  assert.equal(ws.closed, null);
  const reads = h.state.reads;
  assert.equal((await h.room.fetch(request("leave"))).status, 200);
  assert.equal(h.state.reads, reads, "cleanup does not wait on a catalog request");
  assert.equal(ws.closed, null);
});

test("Commons members survive catalog unavailability while their authentication deadlines still expire", async () => {
  const h = await host();
  const ws = h.socket();
  protocol.commonsRoom.restore(h.room, ws, { community: true, connId: "member", id: 1, login: "owner", display: "owner",
    principal: "gh:1", authUntil: START + 3600000 }, START);
  h.state.remote = null; h.state.now += CATALOG_MAX_STALE_MS;
  h.room.sweepAt = 0;
  await h.room.alarm();
  assert.equal(ws.closed, null, "missing authority must not be treated as lost ownership");
  h.state.now = START + 3600000; h.room.sweepAt = 0;
  await h.room.alarm();
  assert.equal(ws.closed.reason, "auth_required");
});

test("catalog helpers persist renewed validation and cannot adopt before a successful write", async () => {
  const state = { now: START, remote: snapshot(START), reads: 0, restores: 0 };
  const saved = [], storage = { put: async (key, value) => saved.push(plain(value)) };
  const local = roomCatalog.create({ CHARACTER_CATALOG_ENABLED: "1" }, [], protocol.castIndex, () => state.now, loader(state));
  await local.refresh(storage); await local.refresh(storage);
  assert.equal(saved.length, 1);
  state.now += 60000; state.remote = snapshot(state.now);
  await local.refresh(storage);
  assert.equal(saved.length, 2, "same content with a fresh checkedAt persists the stale deadline");
  state.remote = snapshot(state.now, 2, [{ handle: "another" }]);
  await assert.rejects(local.refresh({ put: async () => { throw new Error("storage failed"); } }));
  assert.equal(local.metadata().generation, 1, "failed persistence does not replace the accepted index");
  assert.equal(local.current().handleOf.get("owner"), "new-ooga");
});


test("catalog NPC hosting excludes legacy/mismatched pages and cosmetic updates retain shared indices", async () => {
  const h = await host();
  const rows = [{ handle: "New-Ooga", github_login: "owner" }, { handle: "Second", github_login: "two" }, { handle: "Third", github_login: "three" }];
  h.state.remote = snapshot(START, 2, rows);
  const legacy = (await h.join()).ws, second = (await h.join(2, "two")).ws, third = (await h.join(3, "three")).ws;
  const roster = h.room.catalog.roster();
  h.send(legacy, { t: "hub", on: true, props: true });
  assert.equal(h.room.hostId, 0, "a pre-catalog tab cannot host");
  h.send(second, { t: "hub", on: true, props: true, crew: true, roster });
  h.send(third, { t: "hub", on: true, props: true, crew: true, roster });
  assert.equal(h.room.hostId, 2); assert.equal(h.room.followers, 1);
  const frame = new Uint32Array([3, 10, 0, 0]).buffer;
  h.room.webSocketMessage(second, frame);
  assert.equal(third.sent.at(-1), frame);
  assert.ok(!legacy.sent.includes(frame), "the old tab receives no catalog NPC binary frames");
  h.state.remote = snapshot(START + 60000, 3, rows); h.state.now += 60000;
  await h.room.catalog.refresh(h.ctx.storage); h.room.catalogChanged();
  assert.equal(h.room.hostId, 2); assert.equal(h.room.lastNpc, frame, "cosmetics retain the compatible host and cached pose");
  h.state.remote = snapshot(h.state.now, 4, [...rows, { handle: "Fourth" }]);
  await h.room.catalog.refresh(h.ctx.storage); h.room.catalogChanged();
  assert.equal(h.room.hostId, 0); assert.equal(h.room.followers, 0); assert.equal(h.room.lastNpc, null);
  const count = third.sent.length;
  h.room.webSocketMessage(second, frame);
  assert.equal(third.sent.length, count, "an old host cannot publish after a roster change");
  assert.equal(h.room.players.size, 3); assert.equal(second.closed, null, "presence and voice sockets remain connected");
  assert.equal(third.sent.findLast((msg) => msg.t === "catalog").catalog.generation, 4);
  h.send(third, { t: "hub", on: true, props: true, crew: true, roster: h.room.catalog.roster() });
  assert.equal(h.room.hostId, 3, "a matching report can join without toggling the hub off and on");
  const resume = h.room.players.get(3).resumeKey, resumed = (await h.join(3, "three", resume)).ws;
  assert.equal(h.room.hostId, 0, "a resumed connection must report its pinned roster again");
  h.send(resumed, { t: "hub", on: true, props: true, crew: true, roster: h.room.catalog.roster() });
  assert.equal(h.room.hostId, 3);
  await h.wake();
  assert.equal(h.room.hostId, 3, "a hibernation wake keeps the validated socket report");
});

test("catalog expiry stops NPC authority in memory while keeping connected players", async () => {
  const h = await host(), { ws } = await h.join();
  h.send(ws, { t: "hub", on: true, roster: h.room.catalog.roster() });
  assert.equal(h.room.hostId, 1);
  h.state.now += CATALOG_MAX_STALE_MS; h.state.remote = null;
  const reads = h.state.reads;
  h.send(ws, { t: "hub", on: true, roster: h.room.catalogRoster });
  assert.equal(h.room.hostId, 0); assert.equal(ws.closed, null);
  assert.equal(ws.sent.findLast((msg) => msg.t === "catalog").catalog, null);
  assert.equal(h.state.reads, reads, "expiry detection never reads storage from a message");
});

test("regression: the island retires the old suite members once on upgrade", async () => {
  const island = await host({ enabled: false, rows: [] }), ended = [];
  island.stored.set("suiteViews", [{ index: 0, generation: 7, members: [3, 4] }]);
  island.env.GAMES = { idFromName: name => name, get: () => ({ changeSuite: async (...args) => ended.push(args) }) };
  await island.wake();
  assert.equal(island.stored.has("suiteViews"), false);
  await island.wake();
  assert.deepEqual(ended, [3, 4].map(id => ["poker:suite-p1:v1", id, 7, "disconnect"]));
});

test("contract: crossing rooms replaces the old voice but carries Commons history and account links", async () => {
  const rows = [{ handle: "owner" }, { handle: "guest" }];
  const island = await host({ enabled: false, rows });
  const aquarium = await host({ enabled: false, rows, name: "emberden-aquarium" });
  island.env.ROOM = aquarium.env.ROOM = { getByName: name => name === "island" ? island.room : aquarium.room };
  const { ws: old } = await island.join(), { ws: guest } = await island.join(2, "guest");
  const player = island.room.players.get(1);
  player.voice.pub = "live";
  await island.send(old, { t: "link", to: 2, on: true });
  await island.send(guest, { t: "link", to: 1, on: true });
  const { ws: diver } = await aquarium.join();
  assert.equal(old.closed.reason, "replaced");
  assert.equal(player.voice.pub, null);
  assert.deepEqual(diver.sent.find(m => m.t === "links").linked, [2]);
  const chat = { t: "chat", text: "from below", clientId: "d1" };
  await aquarium.send(diver, chat);
  assert.ok(diver.sent.some(m => m.t === "chat-ack" && m.clientId === "d1"));
  await island.send(guest, { t: "chat", text: "from above", clientId: "g1" });
  for (const ws of [guest, diver]) assert.deepEqual(ws.sent.filter(m => m.t === "chat").map(m => m.text), ["from below", "from above"]);
  await aquarium.send(diver, { t: "link-all" });
  assert.deepEqual(guest.sent.filter(m => m.t === "links").at(-1).linked, []);
  const { ws: back } = await island.join();
  assert.equal(diver.closed.reason, "replaced");
  assert.deepEqual(back.sent.find(m => m.t === "links").wants, []);
  await island.send(back, chat);
  assert.equal(guest.sent.filter(m => m.t === "chat").length, 2, "retry after crossing");
  const { ws: again } = await aquarium.join();
  assert.deepEqual(again.sent.find(m => m.t === "chat-history").messages.map(m => m.text), ["from below", "from above"]);
  assert.equal(aquarium.room.denOccupied(), true);
  await Promise.all([island.join(), aquarium.join()]);
  assert.equal(island.room.players.has(1), false);
  assert.equal(aquarium.room.players.has(1), true);
  assert.equal(island.room.joins.size, 0);
});

test("contract: two riders and both Ember Den rooms follow the same lifts across simultaneous calls and sleep", async () => {
  const rows = [{ handle: "owner" }, { handle: "guest" }, { handle: "diver" }];
  const island = await host({ enabled: false, rows });
  const aquarium = await host({ enabled: false, rows, name: "emberden-aquarium" });
  island.env.ROOM = aquarium.env.ROOM = { getByName: name => name === "island" ? island.room : aquarium.room };
  const board = async (h, id, x, y, z) => {
    const login = rows[id-1].handle, { ws } = await h.join(id, login);
    if (h === island) h.send(ws, { t: "zone", name: "emberden" });
    h.send(ws, { t: "body", name: login });
    h.send(ws, { t: "pose", x, y, z, yaw: 0 });
    await h.send(ws, { t: "gallery-lift" });
    return ws;
  };
  const trips = ws => ws.sent.filter(m => m.t === "gallery-lifts").at(-1).trips;
  const a = await board(island, 1, 33, .04, -43), b = await board(island, 2, 35, .04, -42);
  const c = await board(aquarium, 3, 41.65, -7.8, -37);
  assert.deepEqual(trips(a), [null, null]);
  const order = { t: "gallery-lift", car: 0, to: 2, start: 0 };
  await Promise.all([island.send(a, order), island.send(b, { ...order, to: 1 })]);
  assert.equal(trips(a)[0].to, 2);
  assert.deepEqual(trips(a), trips(b));
  assert.deepEqual(trips(a), trips(c));
  assert.deepEqual(Object.keys(trips(c)[0]).sort(), ["from", "start", "to", "travel"]);
  const first = trips(c)[0];
  await aquarium.send(c, { ...order, car: 1, to: 1 });
  assert.equal(trips(a)[1].to, 1);
  assert.deepEqual(trips(b)[0], first);
  assert.equal(aquarium.writes.filter(k => k === "galleryTrips").length, 2);
  aquarium.state.now += 1800;
  // The real Room cannot hibernate until its deferred pose timer fires.
  // Preserve the diver at the outer door across the simulated wake.
  aquarium.room.savePoses();
  await aquarium.wake();
  assert.equal(aquarium.room.galleryFree(), 1, "the diver still occupies the outer landing after sleep");
  const joining = await board(aquarium, 1, 34.15, -27.6, -37);
  assert.deepEqual(trips(joining), trips(a));
  assert.equal(a.closed.reason, "replaced");
  assert.equal(island.room.players.has(1), false);
  await aquarium.send(joining, { ...order, start: first.start });
  assert.deepEqual(trips(joining)[0], first);
  aquarium.state.now += 6000;
  await island.send(b, { ...order, to: 0, start: first.start });
  assert.deepEqual(trips(b)[0], first, "an upstairs landing cannot select a floor inside the parked B2 car");
  await island.send(b, { t: "pose", x: 34, y: .04, z: -37, yaw: 0 });
  await island.send(b, { ...order, to: 0, start: first.start });
  assert.equal(trips(joining)[0].from, 2);
  assert.equal(trips(joining)[0].to, 0);
  assert.deepEqual(trips(joining), trips(b));

  const schedule = protocol.pokerService, hint = { t: "gallery-lift", service: true };
  aquarium.state.now = (Math.ceil(aquarium.state.now / schedule.period) + 1) * schedule.period;
  const before = trips(joining);
  await aquarium.send(joining, hint);
  assert.deepEqual(trips(joining), before, "with both approaches busy the waiter leaves both cars for riders");
  await island.send(b, { t: "pose", x: 32, y: .04, z: -30, yaw: 0 });
  await aquarium.send(joining, { t: "pose", x: 32, y: -27.6, z: -30, yaw: 0 });
  aquarium.state.now += schedule.period;
  await Promise.all([island.send(b, hint), aquarium.send(joining, hint)]);
  assert.equal(trips(joining)[0].waiter, aquarium.state.now, "the inner car takes the waiter while the outer door is busy");
  assert.equal(trips(joining)[0].to, 2);
  assert.deepEqual(trips(joining)[1], before[1]);
  assert.deepEqual(trips(joining), trips(b));
  aquarium.state.now += schedule.up;
  await aquarium.send(joining, hint);
  assert.equal(trips(b)[0].to, 0, "the same car can collect him on B2");
  assert.deepEqual(trips(joining), trips(b));
});

test("lost and reclaimed sockets keep private suite poses and voice until a real drop or revocation", async()=>{
  const h=await host({enabled:false,rows:[{handle:"owner"}],name:"emberden-aquarium"});
  const {ws}=await h.join();
  const room=h.room,p=room.players.get(1);
  assert.equal(p.zone,"emberden-aquarium");
  assert.match(p.connectionToken,/^aquarium:/);
  h.send(ws,{t:"zone",name:"emberden"});
  assert.equal(p.zone,"emberden-aquarium");
  Object.assign(p,{body:"owner",x:-20,y:-7.8,z:0,suite:{index:0,generation:3}});
  const view={index:0,generation:3,revision:5,host:1,members:[1],available:false,opened:0};
  await room.suiteChanged(view);
  room.webSocketClose(ws,1006,"",false);
  assert.ok(p.held);
  assert.equal(room.suitePresent(1,0,3),false);
  for(let i=0;i<2;i++){
    const resumed=(await h.join(1,"owner",p.resumeKey)).ws;
    assert.equal(room.suitePresent(1,0,3),true);
    assert.equal(resumed.sent.find(m=>m.t==="suite").admitted,true);
    assert.deepEqual(plain(resumed.attachment.suite),{index:0,generation:3});
    assert.ok(room.suitePose(p,{x:-22,y:-7.8,z:0}));
    const mic={track:"mic",sub:"sub"};
    const voices=protocol.voicePeers([{...p,voice:mic},{id:2,zone:"emberden-aquarium",body:"visitor",voice:mic}]);
    assert.deepEqual(voices.get(1),[]);
  }
  // Walking out while offline may put the first pose far beyond the threshold.
  assert.equal(room.suitePose(p,{x:0,y:-7.8,z:0}),false);
  room.hold(p,{code:1006});
  const outside=(await h.join(1,"owner",p.resumeKey)).ws;
  await h.send(outside,{t:"pose",x:0,y:-7.8,z:0,yaw:0});
  assert.equal(p.suite,null);
  assert.equal(p.x,0);

  Object.assign(p,{x:-20,suite:{index:0,generation:3}});
  const line={t:"chat",text:"Private",clientId:"one",suite:p.suite};
  assert.equal(protocol.parseClientMessage(JSON.stringify({...line,suite:{index:6,generation:3}})),null);
  await h.send(outside,{...line,suite:{index:0,generation:2}});
  assert.equal(outside.sent.at(-1).t,"chat-rejected");
  room.hold(p,{code:1006});
  await room.suiteChanged({...view,revision:6,host:0,available:true,members:[]});
  const back=(await h.join(1,"owner",p.resumeKey)).ws;
  assert.equal(back.sent.find(m=>m.t==="suite").admitted,false);
  assert.equal(room.suitePresent(1,0,3),false);
  await h.send(back,line);
  assert.equal(back.sent.at(-1).t,"chat-rejected");
  assert.ok(!back.sent.some(m=>m.t==="chat"));
});

test("walking into an unlocked suite and out again never reaches its table, and keeps a voice link with someone outside", async () => {
  const h = await host({ enabled: false, rows: [{ handle: "owner" }, { handle: "friend" }], name: "emberden-aquarium" });
  h.env.GAMES = { idFromName: (name) => name, get: () => { throw new Error("a table was woken"); } };
  const a = (await h.join()).ws, b = (await h.join(2, "friend")).ws, room = h.room, p = room.players.get(1), q = room.players.get(2);
  // Outside P3's door, west: its threshold is at x -18.
  for (const [who, body, x] of [[p, "owner", -17.5], [q, "friend", -10]]) Object.assign(who, { body, x, y: -7.8, z: 0, voice: { pub: "p", sub: "s", track: "mic", gen: 1, mids: {}, pubMid: null } });
  room.sfu = {};
  room.links = new Map([[1, new Set([2])], [2, new Set([1])]]);
  await h.send(a, { t: "suite", op: "enter", index: 2, generation: 0 });
  assert.equal(a.sent.findLast((m) => m.t === "suite").admitted, true);
  await h.send(a, { t: "pose", x: -18.6, y: -7.8, z: 0, yaw: 0 });
  assert.deepEqual(plain(p.suite), { index: 2, generation: 1 });
  const heard = () => [1, 2].map((id) => plain(room.voicePlan().get(id)));
  assert.deepEqual(heard(), [[2], [1]], "linked, they hear each other through the door");
  room.links = new Map();
  assert.deepEqual(heard(), [[], []], "unlinked, the room is its own place");
  h.state.now += 1000;
  await h.send(a, { t: "pose", x: -17.5, y: -7.8, z: 0, yaw: 0 });
  assert.equal(p.suite, null);
  await h.send(a, { t: "suite", op: "enter", index: 2, generation: 1 });
  assert.ok(!a.sent.some((m) => m.t === "suite" && m.error));
  assert.ok(h.stored.get("suiteViews")[2].members.includes(1));
});

test("contract: B2 starts one floor clock for live players, skips taken stools and stops on departure", async () => {
  const rows = [{ handle: "owner" }, { handle: "guest" }];
  const h = await host({ enabled: false, rows, name: "emberden-aquarium" });
  const F = protocol.pokerSlotFloor, calls = [];
  h.env.GAMES = { idFromName: name => name, get: name => ({ guestPull: async beat => calls.push([name, beat]) }) };
  let beat = Math.floor(START / F.beatMs) + 1;
  while (F.pull(beat) < 0 || F.pull(beat + 1) < 0 || F.pull(beat + 2) < 0 || F.pull(beat + 3) < 0) beat++;
  h.state.now = beat * F.beatMs - 100;
  const a = (await h.join()).ws, b = (await h.join(2, "guest")).ws;
  const pose = (ws, y, { x, z } = { x: 0, z: 0 }) => h.send(ws, { t: "pose", x, y, z, yaw: 0 });
  const fire = () => {
    h.state.now = beat++ * F.beatMs;
    h.timers.get(h.room.slotTimer)();
  };
  await h.send(a, { t: "body", name: "owner" });
  await pose(a, -14.4);
  assert.ok(!h.room.slotTimer, "B1 alone");
  await pose(a, -27.6);
  const timer = h.room.slotTimer;
  await h.send(b, { t: "body", name: "guest" });
  await pose(b, -27.6);
  assert.ok(timer && h.room.slotTimer === timer);
  fire();
  assert.deepEqual(calls, [[F.host, beat - 1]]);
  await pose(a, -27.6, F.seats[F.pull(beat)].chair);
  fire();
  assert.equal(calls.length, 1, "the player took this stool");
  await pose(a, -14.4);
  fire();
  assert.equal(calls.length, 2, "one remaining visitor");
  await h.room.webSocketClose(b, 1006, "", false);
  fire();
  assert.equal(calls.length, 2, "a disconnected body cannot keep the clock running");
  assert.ok(!h.room.slotTimer);
});
