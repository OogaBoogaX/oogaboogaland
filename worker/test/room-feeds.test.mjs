// Shared readings: the room's half (room-feeds.js, feed-sources.js) and the page's (src/js/room-feeds.js), joined by a
// small stand-in for the socket, on one clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { parseClientMessage, roomFeeds } from "../src/protocol.js";
import { readFeed } from "../src/feed-sources.js";

const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((resolve) => setImmediate(resolve)); };

const world = (t, { read = async (kind, n) => JSON.stringify({ kind, n }), on = "1", unzip = true } = {}) => {
  let now = 1e6, reads = 0;
  const asked = [];
  t.mock.method(Date, "now", () => now);
  const room = { env: { ROOM_FEEDS: on }, players: new Map(), send: (ws, text) => ws.hear(JSON.parse(text)) };
  const source = readFileSync(new URL("../../src/js/room-feeds.js", import.meta.url), "utf8");
  const page = (id, feeds = true) => {
    const timers = new Map(), state = { room: "live", feeds };
    let hear = null, count = 0;
    const p = { id, ws: { hear: (msg) => hear(msg) } };
    const net = { state, subscribeFeeds: (fn) => { hear = fn; }, askFeed: (k) => {
      const msg = parseClientMessage(JSON.stringify({ t: "feed", k }));
      asked.push([id, k]);
      if (p.lost) return;
      p.last = roomFeeds.message(room, p, msg.k, (kind) => { reads++; return read(kind, reads); });
    } };
    const context = createContext({ Date: { now: () => now }, atob, Uint8Array, Response, Blob, ...(unzip ? { DecompressionStream } : {}),
      setTimeout: (fn, ms, ...args) => { timers.set(++count, () => fn(...args)); return count; }, clearTimeout: (key) => timers.delete(key) });
    context.window = context; context.BL = { net };
    runInContext(source, context);
    room.players.set(id, p);
    return { p, state, timers, context, read: async (kind, age) => { const out = context.BL.roomFeeds.read(kind, age); await flush(); return out; } };
  };
  return { room, page, asked, advance: (ms) => { now += ms; }, get reads() { return reads; } };
};

test("rule: one page's ask brings everyone who asked lately the same reading, and their own timers then ask for nothing", async (t) => {
  const w = world(t), pages = [1, 2, 3].map((id) => w.page(id));
  assert.deepEqual({ ...await pages[0].read("poker", 45000) }, { kind: "poker", n: 1 });
  // The room answers from what it holds while that is young, to the one that asked.
  w.advance(5000);
  assert.equal((await pages[1].read("poker", 45000)).n, 1);
  assert.equal((await pages[2].read("poker", 45000)).n, 1);
  assert.equal(w.reads, 1);
  assert.equal(w.asked.length, 3);
  // The first timer to come round asks; the reading it brings reaches the others, whose timers find it.
  w.advance(45000);
  assert.equal((await pages[1].read("poker", 45000)).n, 2);
  w.advance(5000);
  assert.equal((await pages[0].read("poker", 45000)).n, 2);
  assert.equal((await pages[2].read("poker", 45000)).n, 2);
  assert.equal(w.asked.length, 4);
  // Its age is the reading's, not the message's: a page answered from the room's memory asks again as soon.
  w.advance(30000);
  const late = w.page(4);
  assert.equal((await late.read("poker", 45000)).n, 2);
  w.advance(11000);
  assert.equal((await late.read("poker", 45000)).n, 3);
  // Kinds are apart.
  assert.equal((await pages[0].read("worn", 22500)).kind, "worn");
  assert.equal(w.reads, 4);
  assert.equal((await pages[0].read("decisions", 27000)).kind, "decisions");
  assert.equal((await pages[1].read("decisions", 27000)).kind, "decisions");
  assert.equal(w.reads, 5);
});

test("contract: a room broadcast brings fork activity forward in place of one visible stats tick, with no extra requests", async (t) => {
  const snapshot = n => ({ meta: { schema_version: 3 }, totals: { commits: 9 },
    obl_fork_activity: [{ login: "alice", last_seen_at: new Date(n * 1000).toISOString() }], padding: "x".repeat(17000) });
  const w = world(t, { read: async (_, n) => JSON.stringify(snapshot(n)) }), a = w.page(1), b = w.page(2);
  const seen = [], doc = new EventTarget();
  let tick, direct = 0, arrived;
  const next = () => new Promise(resolve => { arrived = resolve; });
  Object.assign(a.context, { document: doc, AbortSignal,
    setInterval(fn, ms) { assert.equal(ms, 60000); tick = fn; return 1; }, clearInterval() { tick = null; },
    fetch: async () => { direct++; return { ok: true, json: async () => snapshot(10) }; } });
  runInContext(readFileSync(new URL("../../src/js/oogatron-live.js", import.meta.url), "utf8"), a.context);
  const live = a.context.BL.oogatronLive;
  live.subscribe(event => {
    seen.push(event.type === "stats" ? Date.parse(event.stats.obl_fork_activity[0].last_seen_at) / 1000 : event.type);
    arrived();
  });
  const first = next();
  live.start();
  await first;
  assert.deepEqual(seen, [1]);
  const send = (age, n) => a.p.ws.hear({ k: "stats", age, d: snapshot(n) });
  w.advance(10000);
  send(0, 90); // Would be stale at the next tick.
  await flush();
  assert.deepEqual(seen, [1]);
  w.advance(35000);
  const second = next();
  await b.read("stats", 45000); // A second page causes a gzipped broadcast.
  await second;
  assert.deepEqual(seen, [1, 2], "the first page saw the push 15 seconds early");
  w.advance(1000);
  send(0, 91);
  w.advance(14000);
  tick(); await flush();
  assert.deepEqual(seen, [1, 2], "one application, no contribution fireworks or replay");
  assert.deepEqual(w.asked, [[1, "stats"], [2, "stats"]]);
  assert.equal(w.reads, 2);
  assert.equal(direct, 0);
  // Even if the tab hides across the replaced tick, returning must not replay it.
  w.advance(40000);
  const third = next();
  await b.read("stats", 45000);
  await third;
  doc.hidden = true;
  w.advance(20000);
  tick();
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange")); await flush();
  assert.deepEqual(seen, [1, 2, 3]);
  w.advance(60000);
  const fourth = next();
  tick(); await fourth;
  assert.deepEqual(seen, [1, 2, 3, 4], "the next ordinary check still runs");
  doc.hidden = true;
  w.advance(50000);
  send(0, 5);
  w.advance(10000);
  tick(); await flush();
  assert.deepEqual(seen, [1, 2, 3, 4]);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange")); await flush();
  assert.deepEqual(seen, [1, 2, 3, 4, 5]);
  w.advance(50000);
  a.p.ws.hear({ k: "stats", age: 0, z: "invalid!" });
  await flush();
  assert.equal(direct, 0, "a bad broadcast cannot start a fetch");
  w.advance(10000);
  tick(); await flush();
  assert.equal(direct, 1, "the normal tick can still use its fallback");
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 10]);
  // The scheduled tick falls between delivery and the decoder settling.
  w.advance(59999);
  a.p.ws.hear({ k: "stats", age: 0, z: "invalid!" });
  w.advance(1);
  tick(); await flush();
  assert.equal(direct, 2, "a failed decode cannot swallow the scheduled fallback");
  w.advance(59999);
  send(0, 11);
  w.advance(1);
  tick(); await flush();
  assert.equal(direct, 2, "a good copy replaces the racing tick");
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 10, 10, 11]);
  assert.equal(w.reads, 4);
  assert.equal(w.asked.length, 4);
  live.dispose();
  w.advance(40000);
  send(0, 5); await flush();
  assert.equal(tick, null);
  assert.equal(live.state.polls, 8);
});

// The HQ room card (src/js/main-room.js) on a page whose own clock is `skew` ahead, beside its one door: what its timer says.
const roomCard = (page, list, skew) => {
  const { context } = page, clock = context.Date.now, element = () => ({ dataset: {}, style: {}, children: [], setAttribute() {}, addEventListener() {}, append() {}, remove() {} });
  const node = (props) => ({ position: {}, children: [], ...props }), parts = Array.from({ length: 8 }, element), door = { room: { roomKey: "HQ-21", index: 21, entrance: { x: 0, z: 0 }, angle: 0, ceiling: 3, floor: 0 },
    node: node({ geometry: { roomLifehashSign: { board: [0, 0, 0, 0, 0] } } }) };
  parts[0].parentNode = { after() {} }; // The room switch goes after the header.
  parts[3].parentNode = element();
  parts[5].parentNode = element();
  context.Date = { now: () => clock() + skew };
  const events = new EventTarget();
  Object.assign(context, { addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
    document: { hidden: false, body: element(), addEventListener() {}, removeEventListener() {}, createElement: (tag) => ({ ...element(), querySelectorAll: () => tag === "aside" ? parts : [] }) },
    setInterval: () => 0, clearInterval() {}, AbortSignal, fetch: async (path) => ({ ok: true, json: async () => path.includes("rooms=1") ? list() : null }) });
  Object.assign(context.BL, { bedroomMedia: { step() {} }, scene: { createNode: node, addChild: (parent, child) => parent.children.push(child), removeChild() {} }, models: {},
    hubModels: { SIGN_GLYPHS: Object.fromEntries([..."0123456789:"].map((ch) => [ch, ["000", "000", "000", "000", "000"]])) },
    headquartersModels: { roomSign: () => ({ roomLifehashSign: { timer: { x: 0, z: 0, cell: 1 } } }) } });
  context.BL.net.state.characterRepos = true;
  runInContext(readFileSync(new URL("../../src/js/main-room.js", import.meta.url), "utf8"), context);
  const card = context.BL.mainRoom.create(node(), { hangingSigns: [door], roomSigns: [door], mattresses: [] }, () => true, () => true, () => {}, { renderer: { kind: "canvas2d" } });
  return { async look() { card.step(0, { x: 0, z: 0 }, -10); await flush(); card.step(1, { x: 0, z: 0 }, -10); return parts[1].textContent; },
    async again() { await card.refresh(); return parts[1].textContent; },
    async resume() { events.dispatchEvent(new Event("online")); await flush(); return parts[1].textContent; } };
};

test("regression: a room reservation counts down from when a shared list was read, on a page whose clock is wrong too", async (t) => {
  let w = null;
  const list = () => ({ now: Date.now() / 1000, keys: ["HQ-21"], rooms: [{ key: "HQ-21", owner: "a", expiresAt: 1060 }] });
  w = world(t, { read: async () => JSON.stringify(list()) });
  assert.equal(await roomCard(w.page(1), list, 0).look(), "1:00");
  w.advance(12000);
  const cards = [roomCard(w.page(2), list, 0), roomCard(w.page(3), list, 90000)];
  for (const card of cards) {
    assert.equal(await card.look(), "0:48", "the room answered with the list it read 12 s ago");
    assert.equal(await card.again(), "0:48", "and one read for this page alone agrees");
  }
  w.advance(1000);
  for (const card of cards) assert.equal(await card.resume(), "0:47", "reconnecting requests a fresh list");
  assert.equal(w.reads, 1);
});

test("rule: asks that meet while the room is reading share the one reading", async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const w = world(t, { read: async () => { await gate; return '{"worn":[]}'; } }), a = w.page(1), b = w.page(2);
  const first = a.read("worn", 22500), second = b.read("worn", 22500), again = a.read("worn", 22500);
  await flush();
  assert.equal(w.asked.length, 2, "one page asks once at a time");
  release();
  for (const got of await Promise.all([first, second, again])) assert.equal(got.worn.length, 0);
  assert.equal(w.reads, 1);
});

test("rule: a page that has not asked for ten minutes, or has left, is sent no more", async (t) => {
  const w = world(t), a = w.page(1), b = w.page(2), c = w.page(3);
  for (const page of [a, b, c]) await page.read("merges", 225000);
  const askers = () => [...w.room.feeds.get("merges").askers.keys()];
  w.room.players.delete(3);
  w.advance(roomFeeds.KEEP_MS - 1000); await a.read("merges", 225000);
  assert.deepEqual(askers(), [1, 2]);
  w.advance(201000); await a.read("merges", 1);
  assert.deepEqual(askers(), [1]);
});

test("rule: a failed reading, a silent room, one that offers none and an unreadable one all send the page to the Worker", async (t) => {
  let fail = true;
  const w = world(t, { read: async () => { if (fail) throw new Error("down"); return '{"ok":1}'; } }), a = w.page(1), b = w.page(2);
  assert.equal(await a.read("stats", 45000), undefined);
  assert.equal(await b.read("stats", 45000), undefined);
  assert.equal(w.reads, 1, "a failure is not tried again at once");
  fail = false;
  w.advance(roomFeeds.RETRY_MS);
  assert.equal((await b.read("stats", 45000)).ok, 1);
  // Nothing heard: the wait runs out.
  w.advance(60000);
  a.p.lost = true;
  const waiting = a.read("stats", 45000);
  await flush();
  assert.equal(a.timers.size, 1);
  for (const [key, fire] of [...a.timers]) { a.timers.delete(key); fire(); }
  assert.equal(await waiting, undefined);
  // Not offered, or the socket gone: nothing is asked.
  const before = w.asked.length;
  assert.equal(await w.page(3, false).read("stats", 45000), undefined);
  b.state.room = "connecting";
  assert.equal(await b.read("stats", 45000), undefined);
  assert.equal(w.asked.length, before);
});

test("rule: a long reading is sent gzipped and opened when read, and a browser that cannot asks the Worker", async (t) => {
  const text = JSON.stringify({ meta: { schema_version: 3 }, rows: Array.from({ length: 4000 }, (_, i) => ({ i, login: "player" + i * 7919 })) });
  const w = world(t, { read: async () => text }), a = w.page(1);
  assert.equal(JSON.stringify(await a.read("stats", 45000)), text);
  const body = w.room.feeds.get("stats").body;
  assert.ok(body.startsWith('"z":') && body.length < text.length / 2, `${body.length} of ${text.length}`);
  assert.equal(JSON.stringify(await a.read("stats", 45000)), text, "the opened copy answers again");
  assert.equal(await world(t, { read: async () => text, unzip: false }).page(1).read("stats", 45000), undefined);
});

test("rule: the switch off, a kind nobody offers and a page asking too fast get nothing read", async (t) => {
  assert.equal(parseClientMessage('{"t":"feed","k":"secrets"}'), null);
  const off = world(t, { on: "0" }), page = off.page(1);
  page.read("worn", 22500); await flush();
  assert.equal(off.reads, 0);
  const w = world(t), p = { id: 9, ws: { hear() {} } };
  w.room.players.set(9, p);
  let reads = 0;
  for (let i = 0; i < 40; i++) { w.advance(1); w.room.feeds?.clear(); await roomFeeds.message(w.room, p, "worn", async () => { reads++; return "{}"; }); }
  assert.equal(reads, 12);
});

test("contract: each reading is the Worker's own reply for the path a page asks, the lobbies' seats named and the stats through the binding", async () => {
  const seen = [], limited = [];
  const env = { SITE_ORIGIN: "https://site.test", CHARACTER_REPOS: "1", DB: {},
    OOGATRON: { fetch: async (url) => { seen.push(url); return new Response('{"meta":{"schema_version":3}}'); } },
    GAME_LIMITER: { limit: async ({ key }) => { limited.push(key); return { success: true }; } },
    GAMES: { idFromName: (name) => name, get: (name) => ({ summary: async (_n, named) => ({ name, named }) }) } };
  const room = { env, ctx: { id: "abc", waitUntil() {} } };
  assert.deepEqual(JSON.parse(await readFeed("worn", room)), { worn: [] });
  assert.equal(JSON.parse(await readFeed("stats", room)).meta.schema_version, 3);
  assert.match(seen[0], /\/v2\/stats$/);
  for (const kind of ["poker", "blackjack"]) {
    const lobby = JSON.parse(await readFeed(kind, room)), venues = Object.values(lobby.venues);
    assert.equal(lobby.kind, kind);
    assert.ok(venues.length && venues.every((v) => v.named === true));
  }
  assert.deepEqual(limited, ["seating:room:abc", "seating:room:abc"], "the room is an asker of its own");
  await assert.rejects(readFeed("stats", { env: {}, ctx: room.ctx }));
  await assert.rejects(readFeed("worn", { env: { SITE_ORIGIN: env.SITE_ORIGIN }, ctx: room.ctx }), /404/);
});
