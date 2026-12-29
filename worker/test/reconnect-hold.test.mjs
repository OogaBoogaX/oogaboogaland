// A lost socket's record held for its page (room.js `hold`, `resume`): the real Room on a mocked Durable Object host, as
// chat.test.mjs drives it, with timers fired by hand so the hold's end needs no waiting.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { editing } from "../src/bedroom-layouts.js";
import { memoryD1, readJsonc } from "./cloudflare-host.mjs";
import { BedroomPrivacy } from "../src/bedroom-privacy.js";
import * as protocol from "../src/protocol.js";
import { Directory } from "../src/site-directory.js";
import { sha256Hex } from "../src/crypto.js";
import { getPlayer } from "../src/db.js";
import { sfuClient } from "../src/sfu.js";
import { deliverHighscores } from "../src/highscore-store.js";
import * as studio from "../src/studio-policy.js";

const { CLOSE_KICK, CLOSE_RECONNECT, HOLD_MS } = protocol;

const host = (name = "island", env = {}) => {
  const accepted = [], timers = new Map();
  let timerId = 0;
  const socket = () => ({
    sent: [], closed: null, store: null,
    send(text) { if (this.closed) throw new Error("closed"); this.sent.push(JSON.parse(text)); },
    close(code, reason) { this.closed = { code, reason }; },
    serializeAttachment(value) { this.store = JSON.parse(JSON.stringify(value)); },
    deserializeAttachment() { return this.store; },
  });
  class WebSocketPair { constructor() { this[0] = socket(); this[1] = socket(); } }
  class Response { constructor(body, init = {}) { this.status = init.status; this.webSocket = init.webSocket; } }
  const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
    .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
  const context = {
    ...protocol, protocol, BedroomPrivacy, ...studio, deliverHighscores, sfuClient, sha256Hex, getPlayer, CAST_ROWS: [],
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketPair, Response, WebSocketRequestResponsePair: class {}, URL, crypto, Date, Map, Set, console,
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout: (id) => { timers.delete(id); },
  };
  runInNewContext(source, context);
  let restoring;
  const ctx = {
    id: { name }, waitUntil() {},
    setWebSocketAutoResponse() {}, blockConcurrencyWhile: (fn) => (restoring = fn()), acceptWebSocket: (ws) => accepted.push(ws),
    getWebSockets: () => accepted.filter((ws) => !ws.closed), getWebSocketAutoResponseTimestamp: () => null,
    storage: { get: async () => undefined, put: async () => {}, delete: async () => {}, getAlarm: async () => 0, setAlarm: async () => {} },
  };
  const room = () => {
    const r = new context.Room(ctx, env), ready = restoring;
    for (const name of ["fetch", "alarm"]) {
      const handle = r[name];
      r[name] = async function (...args) { await ready; return handle.apply(this, args); };
    }
    return r;
  };
  const join = async (r, id, login, resume = "", offer) => {
    const before = accepted.length;
    await r.fetch({ url: "https://island.invalid/room" + (resume ? "?resume=" + encodeURIComponent(resume) : ""),
      headers: new Headers({ upgrade: "websocket", ...(offer ? { "sec-websocket-protocol": offer } : {}), "x-player-id": String(id), "x-player-login": login, "x-player-display": login, "x-player-contributor": "1" }) });
    return accepted[before];
  };
  // Fires the pending timers of exactly this delay, as if that long had passed.
  const fire = (ms) => { for (const [id, t] of [...timers]) if (t.ms === ms) { timers.delete(id); t.fn(); } };
  return { room, join, fire, timers };
};
const welcomeOf = (ws) => ws.sent.find((m) => m.t === "welcome");
const heard = (ws, t) => ws.sent.filter((m) => m.t === t);
// A socket lost without a close frame, as the runtime reports a network blip or an edge restart.
const lose = (r, ws) => { ws.closed = { code: 1006, reason: "" }; r.webSocketClose(ws, 1006, "", false); };

test("regression #1483: the actual Room keeps only a display row on travel, then recovers through resync", async () => {
  const env = { SITE_ROSTER_ENABLED: "1", ROSTER: { getByName: () => ({ changed: async () => {} }) } };
  const island = host("island", env), aquarium = host("emberden-aquarium", env);
  const up = island.room(), down = aquarium.room();
  const directory = new Directory({ getByName: name => name === "island" ? up : down }, 1);
  const observer = await island.join(up, 4, "new-contributor");
  const peer = await island.join(up, 5, "another-one");
  assert.ok(welcomeOf(observer).features.includes("site-roster-v1"));
  assert.deepEqual(welcomeOf(observer).siteRoster, { pending: true });
  await directory.flush();
  const first = heard(observer, "site-roster").at(-1);
  assert.equal(first.changes.length, 2);
  peer.closed = { code: 1000 };
  up.webSocketClose(peer, 1000, "travel", true);
  assert.equal(up.players.size, 1);
  directory.invalidate("island");
  await directory.flush();
  assert.equal(heard(observer, "site-roster").length, 1);
  const below = await aquarium.join(down, 5, "another-one");
  directory.invalidate("emberden-aquarium");
  await directory.flush();
  const crossed = heard(observer, "site-roster").at(-1);
  assert.equal(crossed.changes[0].zone, "emberden-aquarium");
  assert.equal(heard(below, "site-roster").at(-1).changes.length, 2);
  for (let n = 0; n < 2; n++) await down.webSocketMessage(below, '{"t":"site-roster-resync","id":4}');
  assert.equal(heard(below, "site-roster").length, 2, "resync is per caller and rate limited");
  assert.equal(heard(observer, "site-roster").length, 2);
  const late = await island.join(up, 6, "third-one");
  assert.equal(welcomeOf(late).players.length, 1);
  assert.equal(welcomeOf(late).siteRoster.changes.find(row => row.id === 5).zone, "emberden-aquarium");
});

test("contract: the public handle follows the authenticated seat and disappears during travel", async () => {
  const env = { ENVIRONMENT: "staging", SITE_ROSTER_ENABLED: "1", ROSTER: { getByName: () => ({ changed: async () => {} }) } };
  const island = host("island", env), up = island.room();
  const peer = await island.join(up, 5, "another-one");
  const p = up.players.get(5);
  p.display = "Misleading Name";
  assert.equal(up.rosterView().rows[0].profile, "another-one");
  p.zone = "sphere-0";
  let changes = 0;
  up.roster.changed = () => changes++;
  up.shareRoomLock(0, { pin: "private" });
  assert.equal(changes, 1);
  assert.equal(up.rosterView().rows[0].profile, undefined);
  up.shareRoomLock(0, null);
  assert.equal(changes, 2);
  assert.equal(up.rosterView().rows[0].profile, "another-one");
  peer.closed = { code: 1000 };
  up.webSocketClose(peer, 1000, "travel", true);
  assert.equal(up.rosterView().rows[0].profile, undefined);
});

test("contract: a chat participant leaving the island releases the seat and keeps one aggregate count until return", async () => {
  const env = { SITE_ROSTER_ENABLED: "1", OOGA_CHAT_FEATURES: "chats",
    ROSTER: { getByName: () => ({ changed: async () => {} }) } };
  const island = host("island", env), up = island.room();
  const directory = new Directory({ getByName: () => up }, 1, ["island"]);
  const observer = await island.join(up, 4, "new-contributor");
  const peer = await island.join(up, 5, "another-one");
  up.chatRosters.set("private-chat", { ids: ["gh:5"], speakers: 1, listeners: 0 });
  const refresh = async () => {
    directory.invalidate("island");
    await directory.flush();
    return heard(observer, "site-roster").at(-1);
  };
  assert.equal((await refresh()).chatOnline, 0);
  assert.equal(up.players.size, 2);
  assert.equal(up.occupiedSeats(), 2);
  peer.closed = { code: 1000 };
  up.webSocketClose(peer, 1000, "", true);
  const away = await refresh();
  assert.equal(up.players.size, 1);
  assert.equal(up.occupiedSeats(), 1);
  assert.equal(up.players.has(5), false);
  assert.equal(up.roster.voices().has(5), false);
  assert.equal(away.changes[0].left, true);
  assert.equal(away.chatOnline, 1);
  assert.doesNotMatch(JSON.stringify(away), /private-chat|another-one|character/);
  await island.join(up, 5, "another-one");
  const back = await refresh();
  assert.equal(up.players.size, 2);
  assert.equal(up.occupiedSeats(), 2);
  assert.equal(back.chatOnline, 0);
  assert.equal(back.changes[0].id, 5);
  assert.equal(directory.summary().accounts, 2);
});

test("contract: the hosted island starts all five bedroom stages together, including after a wake", async t => {
  for (const name of ["staging", "production"]) {
    const { vars } = readJsonc(new URL(`../../wrangler.${name}.jsonc`, import.meta.url));
    const DB = memoryD1(new URL("../migrations/", import.meta.url));
    t.after(() => DB.raw.close());
    // This host supplies the bedroom bindings and a fixture cast.
    const { ENVIRONMENT, SITE_ORIGIN, CHARACTER_REPOS, PERSONAL_BEDROOMS } = vars;
    const env = { ENVIRONMENT, SITE_ORIGIN, CHARACTER_REPOS, PERSONAL_BEDROOMS, DB };
    assert.equal(protocol.bedroomsEnabled(env), true);
    assert.equal(editing(env), true);
    const { room, join } = host("island", env);
    for (const id of [4, 5]) {
      const r = room(), ws = await join(r, id, "visitor-" + id);
      assert.ok(r.bedrooms);
      assert.equal(heard(ws, "bedrooms").length, 1);
      assert.equal(welcomeOf(ws).lighting, true);
      assert.equal(welcomeOf(ws).interiors, true);
    }
    // A stray local switch cannot leave the hosted service half enabled. A split island's homes admit nobody
    // to a private room and part no voices there, so its owners are offered nothing either.
    const off = { ...env, PERSONAL_BEDROOMS: "0", BEDROOM_ACCESS: "1", BEDROOM_PRIVACY: "1" };
    const split = { ...env, MULTIPLAYER_RELEASE: "partitioned-v1", MOVEMENT_HOST: "partitioned" };
    for (const flags of [off, split, { ...split, MOVEMENT_HOST: "drain" }]) {
      assert.equal(protocol.bedroomsEnabled(flags), false);
      assert.equal(editing(flags), false);
      assert.equal(host("island", flags).room().bedrooms, undefined);
      assert.equal(protocol.lighting.enabled(flags), false);
      assert.equal(protocol.interiors.enabled(flags), false);
    }
  }
});

const localBedrooms = () => ({
  DB: memoryD1(new URL("../migrations/", import.meta.url)), ENVIRONMENT: "local", BEDROOM_PRIVACY: "1"
});

test("regression: a wake restores voice pauses before the first Ooga Chat publication", async () => {
  const worlds = [], env = localBedrooms();
  const { room, join } = host("island", env), first = room();
  const a = await join(first, 4, "new-contributor");
  a.store.manualPause = true;
  a.store.voice.pub = "local"; a.store.voice.track = "mic";
  first.ctx.storage.get = async key => key === "voiceLinks" ? [[4, [5]], [5, [4]]] : undefined;
  env.OOGA_CHAT_FEATURES = "bridge,outdoor";
  env.AUDIENCE = { getByName: () => ({ async world(seq, speakers, active, linked) { worlds.push({ active, linked }); } }) };
  const awake = room();
  await join(awake, 5, "another-one");
  assert.ok(worlds[0].active.includes("gh:4"));
  assert.ok(worlds.every(w => !w.linked.length));
  assert.ok(awake.links.get(4).has(5));
});

test("regression: automatic pause stays quiet until a new socket in HQ has an accepted pose", async t => {
  const env = localBedrooms();
  t.after(() => env.DB.raw.close());
  env.DB.raw.exec(`
    INSERT INTO players(id,login,created_at,last_login_at) VALUES(4,'new-contributor',0,1);
    INSERT INTO character_repos(player_id) VALUES(4);
    INSERT INTO main_room_claims(room_key,player_id) VALUES('HQ-34',4);
    INSERT INTO bedroom_privacy(player_id,locked) VALUES(4,1);`);
  const { room, join } = host("island", env), live = room();
  const firstTry = await join(live, 4, "new-contributor", "", "ooga-links-v1-6");
  const p = live.players.get(4);
  assert.ok(heard(firstTry, "bedrooms")[0].quiet && p.linksPaused);
  lose(live, firstTry);
  const ws = await join(live, 4, "new-contributor", welcomeOf(firstTry).resume, "ooga-links-v1-6");
  assert.ok(welcomeOf(ws).resumed && p.bedroomPending, "a drop before body selection has no accepted hall pose");
  assert.ok(heard(ws, "bedrooms")[0].quiet && p.linksPaused);
  await live.webSocketMessage(ws, JSON.stringify({ t: "body", name: "new-contributor" }));
  await live.webSocketMessage(ws, JSON.stringify({ t: "zone", name: "hq" }));
  const pose = z => live.webSocketMessage(ws, JSON.stringify({ t: "pose", x: 0, y: -7, z, yaw: 0 }));
  assert.ok(p.linksPaused);
  await pose(37);
  assert.equal(p.bedroom?.key, "HQ-34");
  assert.ok(p.autoPause && p.linksPaused && !p.manualPause);
  await pose(22);
  assert.ok(p.autoPause && !p.linksPaused);
  lose(live, ws);
  const resumed = await join(live, 4, "new-contributor", welcomeOf(ws).resume, "ooga-links-v1-6");
  assert.ok(welcomeOf(resumed).resumed);
  assert.equal(live.players.get(4), p);
  assert.ok(!p.bedroomPending && !p.linksPaused && !heard(resumed, "bedrooms")[0].quiet,
    "an accepted hall pose survives a short network drop without cutting nearby voices");
  const partner = await join(live, 5, "another-one");
  await live.webSocketMessage(resumed, '{"t":"link","to":5,"on":true}');
  await live.webSocketMessage(partner, '{"t":"link","to":4,"on":true}');
  assert.ok(live.links.get(4).has(5) && live.links.get(5).has(4));
  lose(live, resumed);
  const back = await join(live, 4, "new-contributor", welcomeOf(resumed).resume, "ooga-links-v1-7");
  assert.ok(welcomeOf(back).resumed && p.manualPause && p.linksPaused, "a press lost with the socket reaches the held record");
  assert.deepEqual(heard(partner, "bedrooms").at(-1).paused, [4], "a stationary partner hears about it without a pose");

  const below = host("emberden-aquarium"), down = below.room();
  const first = await below.join(down, 4, "new-contributor", "", "ooga-links-v1-1");
  lose(down, first);
  const again = await below.join(down, 4, "new-contributor", welcomeOf(first).resume, "ooga-links-v1-1");
  assert.ok(welcomeOf(again).resumed && heard(again, "link-pause")[0]?.manual, "a fresh page state after a blink below");
});

test("regression: a lost hall correction is repeated on resume until an outside pose arrives", async () => {
  const { room, join } = host("island", localBedrooms()), r = room();
  const a = await join(r, 4, "new-contributor"), p = r.players.get(4);
  r.bedrooms.relocate(p, { key: "HQ-34", door: 25.12, sin: 0, cos: -1, floor: -7 });
  const [correction] = heard(a, "bedroom-return");
  assert.equal(correction.key, a.store.returnKey);
  lose(r, a);
  const back = await join(r, 4, "new-contributor", welcomeOf(a).resume);
  assert.deepEqual(heard(back, "bedroom-return"), [correction]);
  assert.ok(r.bedrooms.admit(p, correction));
  lose(r, back);
  const final = await join(r, 4, "new-contributor", welcomeOf(back).resume);
  assert.equal(heard(final, "bedroom-return").length, 0);
});

test("a socket lost without a word is held: nobody else hears a leave, and the player still stands in their view", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  lose(r, a);
  assert.equal(heard(b, "leave").length, 0);
  assert.ok(r.players.get(4)?.held, "the record is held");
  const c = await join(r, 6, "third-one");
  assert.deepEqual(welcomeOf(c).players.map((p) => p.id).sort(), [4, 5], "a newcomer sees the held player too");
});

test("its page back with the welcome's key takes the record again: same voice sessions, a new token and key, no join for anyone else", async () => {
  const { room, join, timers } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  const first = welcomeOf(a), held = r.players.get(4);
  assert.equal(typeof first.resume, "string");
  held.voice.pub = "pub-session"; held.voice.sub = "sub-session";
  lose(r, a);
  const again = await join(r, 4, "new-contributor", first.resume);
  const back = welcomeOf(again);
  assert.equal(back.resumed, true);
  assert.notEqual(back.resume, first.resume, "a key serves once");
  assert.notEqual(back.connectionToken, first.connectionToken, "the old connection's voice calls are refused");
  assert.equal(r.players.get(4), held, "the same record");
  assert.equal(held.held, null);
  assert.equal(held.ws, again);
  assert.deepEqual([held.voice.pub, held.voice.sub], ["pub-session", "sub-session"]);
  assert.equal(heard(b, "leave").length + heard(b, "join").length, 0, "nobody else saw them go");
  assert.equal(again.store.resumeKey, back.resume, "the new key rides the attachment, so a wake keeps it");
  assert.ok(![...timers.values()].some((t) => t.ms === HOLD_MS), "the hold's end is called off");
});

test("not back within HOLD_MS: everyone hears the leave the close would have been", async () => {
  const { room, join, fire } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  lose(r, a);
  fire(HOLD_MS);
  assert.deepEqual(heard(b, "leave").map((m) => [m.id, m.reason]), [[4, "closed"]]);
  assert.equal(r.players.has(4), false);
  // A key that comes after is nobody's: a plain new record and a join for the others.
  const late = await join(r, 4, "new-contributor", welcomeOf(a).resume);
  assert.equal(welcomeOf(late).resumed, undefined);
  assert.equal(heard(b, "join").length, 1);
});

test("a clean close is a leave at once; the page's own CLOSE_RECONNECT is held", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one"), c = await join(r, 6, "third-one");
  a.closed = { code: 1000 }; r.webSocketClose(a, 1000, "", true);
  assert.deepEqual(heard(b, "leave").map((m) => m.id), [4]);
  c.closed = { code: CLOSE_RECONNECT }; r.webSocketClose(c, CLOSE_RECONNECT, "network", true);
  assert.deepEqual(heard(b, "leave").map((m) => m.id), [4], "the page said it is coming straight back");
  assert.ok(r.players.get(6).held);
});

test("another connection of the account, or a wrong key, replaces the held record as before", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  lose(r, a);
  const other = await join(r, 4, "new-contributor", "not-the-key");
  assert.equal(welcomeOf(other).resumed, undefined);
  assert.deepEqual(heard(b, "leave").map((m) => [m.id, m.reason]), [[4, "replaced"]]);
  assert.equal(heard(b, "join").length, 1);
});

test("its page back while the old socket still reads open ends that socket quietly, and its close later changes nothing", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  const again = await join(r, 4, "new-contributor", welcomeOf(a).resume);
  assert.equal(welcomeOf(again).resumed, true);
  assert.deepEqual(a.closed, { code: CLOSE_KICK, reason: "resumed" });
  assert.equal(heard(a, "kick").length, 0, "the old socket is its own page's, which has let go of it");
  r.webSocketClose(a, 1006, "", false);
  assert.equal(r.players.get(4).ws, again);
  assert.equal(heard(b, "leave").length + heard(b, "join").length, 0);
});

test("a held player neither hosts the NPCs nor follows them until its page is back", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor"), b = await join(r, 5, "another-one");
  for (const ws of [a, b]) await r.webSocketMessage(ws, JSON.stringify({ t: "hub", on: true }));
  const host0 = r.hostId;
  assert.ok([4, 5].includes(host0));
  const hostWs = host0 === 4 ? a : b, other = host0 === 4 ? 5 : 4;
  lose(r, hostWs);
  assert.equal(r.hostId, other, "the NPCs move to a page that is here");
  const again = await join(r, host0, host0 === 4 ? "new-contributor" : "another-one", welcomeOf(hostWs).resume);
  assert.equal(welcomeOf(again).resumed, true);
  assert.equal(r.players.get(host0).held, null);
});

// Regression (Watchtower on #789): a resumed page's `zone` repeats the zone the record has, which the room takes as no
// change, so what arriving there sends (the room's PIN, the hockey tables, a Block Frenzy match) never came again.
test("a resumed page hears its zone's arrival again: the locked room's PIN, the hockey tables and the match", async () => {
  const { room, join } = host(), r = room();
  const a = await join(r, 4, "new-contributor");
  const p = r.players.get(4);
  p.zone = "sphere-0"; p.roomLock = { room: 0, pin: "4821" };
  r.roomLocks.set(0, { pin: "4821", passes: new Map() });
  const arrived = [];
  const was = { hockey: protocol.hockey.arrive, block: protocol.block.arrive };
  protocol.hockey.arrive = (_room, q) => arrived.push(["hockey", q.id]);
  protocol.block.arrive = (_room, q) => arrived.push(["block", q.id]);
  try {
    lose(r, a);
    const again = await join(r, 4, "new-contributor", welcomeOf(a).resume);
    assert.equal(welcomeOf(again).resumed, true);
    assert.deepEqual(again.sent.filter((m) => m.t === "door" && m.op === "room-pin").map((m) => [m.room, m.pin]), [[0, "4821"]]);
    assert.deepEqual(arrived, [["hockey", 4], ["block", 4]]);
    // A room unlocked while they were away sends no PIN.
    r.roomLocks.delete(0);
    lose(r, again);
    const third = await join(r, 4, "new-contributor", welcomeOf(again).resume);
    assert.equal(third.sent.filter((m) => m.t === "door" && m.op === "room-pin").length, 0);
  } finally { protocol.hockey.arrive = was.hockey; protocol.block.arrive = was.block; }
});
