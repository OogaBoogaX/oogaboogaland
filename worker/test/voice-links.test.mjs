// Voice links: two players who each ask hear each other in any zone. The room's reading of an ask, who hears whom with
// links, and the real Room: both ends see a one-way ask, a break leaves the other's ask standing, and links last.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import { sha256Hex } from "../src/crypto.js";
import { getPlayer } from "../src/db.js";
import * as studioPolicy from "../src/studio-policy.js";
import { roomVoiceReceiver } from "../src/room-voice-receiver.js";
import { siteVoice } from "../src/site-voice.js";
import { Directory } from "../src/site-directory.js";
import { roomRoster } from "../src/room-roster.js";
import { venueAudience, sendVenueAudience } from "../src/room-venue-voice.js";
import * as voiceStage from "../src/voice-stage.js";
import * as transferVoice from "../src/voice-transfer.js";
import { readLinkPages, writeLinkPages } from "../src/voice-link-pages.js";
import { forgetRoomVoice } from "../src/room-voice.js";

const { parseClientMessage, voicePeers, restoreLinks, storedLinks, linkView, LINK_FEATURE, LINK_BURST, LINK_WANTS, LINK_ACCOUNTS } = protocol;

test("a link message is a yes or no toward a player; anything else is ignored", () => {
  assert.deepEqual(parseClientMessage('{"t":"link","to":7,"on":true}'), { t: "link", to: 7, on: true });
  assert.deepEqual(parseClientMessage('{"t":"link","to":7,"on":false}'), { t: "link", to: 7, on: false });
  for (const bad of [{ to: 7 }, { on: true }, { to: 0, on: true }, { to: -1, on: true }, { to: "7", on: true }, { to: 7, on: 1 }, { to: 1.5, on: false }]) {
    assert.equal(parseClientMessage(JSON.stringify({ t: "link", ...bad })), null, JSON.stringify(bad));
  }
});

const speaker = (id, zone, extra = {}) => ({ id, zone, body: `b${id}`, voice: { sub: "s", track: "mic" }, ...extra });
const links = (...pairs) => { const m = new Map(); for (const [a, b] of pairs) { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); } return m; };

test("a link needs both asks, reaches across zones and past a body, and still needs a live microphone and a receive session", () => {
  const players = [speaker(1, "outside"), speaker(2, "dsb-outside"), speaker(3, "outside")];
  assert.deepEqual(voicePeers(players).get(1), [3], "with no links, zones decide");
  assert.deepEqual(voicePeers(players, null, links([1, 2])).get(1), [3], "one ask is no link");
  const both = links([1, 2], [2, 1]);
  assert.deepEqual(voicePeers(players, null, both).get(1), [2, 3], "the linked voice joins the zone's");
  assert.deepEqual(voicePeers(players, null, both).get(2), [1], "and it is the same both ways");
  assert.deepEqual(voicePeers(players, null, both).get(3), [1], "nobody else gains it");
  const away = [speaker(1, "none", { body: null }), speaker(2, "emberden", { pokerVoice: 3 })];
  assert.deepEqual(voicePeers(away, null, both).get(1), [2], "nowhere and bodiless, a link still carries");
  assert.deepEqual(voicePeers([speaker(1, "outside"), speaker(2, "dsb-outside", { voice: { sub: "s", track: null } })], null, both).get(1), [], "no microphone, nothing to hear");
  assert.deepEqual(voicePeers([speaker(1, "outside", { voice: { sub: null, track: "mic" } }), speaker(2, "dsb-outside")], null, both).get(1), [], "no receive session, nothing heard");
});

test("stored asks come back bounded, with anything malformed dropped", () => {
  assert.equal(restoreLinks(undefined).size, 0);
  assert.equal(restoreLinks("no").size, 0);
  const restored = restoreLinks([[1, [2, 2, 1, 0, -3, "x", 3]], ["a", [1]], [4, "x"], [5, []]]);
  assert.deepEqual([...restored.keys()], [1], "a row with no good asks is gone");
  assert.deepEqual([...restored.get(1)], [2, 3], "an ask of oneself or a bad id is gone");
  const many = restoreLinks([[1, Array.from({ length: LINK_WANTS + 9 }, (_, i) => i + 2)]]);
  assert.equal(many.get(1).size, LINK_WANTS);
  assert.equal(restoreLinks(Array.from({ length: LINK_ACCOUNTS + 9 }, (_, i) => [i + 1, [i + 2]])).size, LINK_ACCOUNTS);
  assert.deepEqual(storedLinks(restored), [[1, [2, 3]]]);
  assert.deepEqual(linkView(links([1, 2], [1, 3], [2, 1]), 1), { wants: [2, 3], linked: [2] });
});

const harness = async () => {
  let now = 100000;
  const accepted = [], saved = new Map();
  let ready = null;
  const socket = () => ({
    sent: [], closed: null, store: null,
    send(text) { if (typeof text === "string") this.sent.push(JSON.parse(text)); },
    close(code, reason) { this.closed = { code, reason }; },
    serializeAttachment(value) { this.store = JSON.parse(JSON.stringify(value)); },
    deserializeAttachment() { return this.store; },
  });
  class WebSocketPair { constructor() { this[0] = socket(); this[1] = socket(); } }
  class Response { constructor(body, init = {}) { this.body = body; this.status = init.status; this.webSocket = init.webSocket; } }
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
    .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
  const context = {
    ...protocol, ...studioPolicy, sha256Hex, getPlayer, siteVoice, voiceStage, transferVoice, venueAudience, sendVenueAudience, forgetRoomVoice, readLinkPages, writeLinkPages, sfuClient: () => null,
    CAST_ROWS: [{ handle: "a", github_login: "a" }, { handle: "b", github_login: "b" }, { handle: "c", github_login: "c" }, { handle: "d", github_login: "d" }],
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketPair, Response, WebSocketRequestResponsePair: class {}, URL, crypto, Date: Clock, Map, Set, setTimeout, clearTimeout, console, ArrayBuffer, DataView,
  };
  runInNewContext(source, context);
  const ctx = {
    setWebSocketAutoResponse() {}, blockConcurrencyWhile: (fn) => { ready = fn(); }, acceptWebSocket: (ws) => accepted.push(ws), waitUntil() {},
    getWebSockets: () => accepted.filter((ws) => !ws.closed), getWebSocketAutoResponseTimestamp: () => null,
    storage: { get: async (key) => Array.isArray(key) ? new Map() : saved.get(key), put: async (key, value) => { saved.set(key, JSON.parse(JSON.stringify(value))); }, getAlarm: async () => null, setAlarm: async () => {} },
  };
  const h = { room: new context.Room(ctx, {}), saved, advance: (ms) => { now += ms; } };
  await ready;
  h.room.sfu = {};
  h.send = (ws, msg) => h.room.webSocketMessage(ws, JSON.stringify(msg));
  h.join = async (id, login, zone = "outside", offer) => {
    const before = accepted.length;
    await h.room.fetch({ url: "https://island.invalid/room", headers: new Headers({ upgrade: "websocket", ...(offer ? { "sec-websocket-protocol": offer } : {}), "x-player-id": String(id), "x-player-login": login, "x-player-contributor": "0" }) });
    const ws = accepted[before];
    h.room.players.get(id).voice = { pub: "p", sub: "s", track: "mic", gen: 1, mids: {}, pubMid: null };
    h.send(ws, { t: "body", name: login });
    h.send(ws, { t: "zone", name: zone });
    return ws;
  };
  h.leave = (ws) => { ws.closed = { code: 1000 }; h.room.webSocketClose(ws); };
  h.wake = async () => { h.room = new context.Room(ctx, {}); await ready; };
  return h;
};
const seen = (ws) => ws.sent.filter((m) => m.t === "links");
const incoming = (ws) => seen(ws).at(-1).incoming ?? [];
const last = (ws) => { const m = seen(ws).at(-1); return { wants: m.wants, linked: m.linked }; };
const hears = (ws) => ws.sent.filter((m) => m.t === "voice").at(-1).peers;

test("contract: only the verified stage owner receives a private takeover and stale replies never clear a replacement", async () => {
  const canonical = await harness(), owner = await harness(), home = canonical.room, room = owner.room;
  const a = await owner.join(1, "a"), b = await owner.join(2, "b"), p = room.players.get(1);
  const target = "island:2", chat = "ABCDEFGHIJKLMNOP", calls = [];
  const seat = p.seat = { id: 1, key: "opaque", home: 2, source: target, revision: 7, until: Date.now() + 10000 };
  const control = { command: async q => q.op === "socketLookup" ? { ok: true, source: target, home: 2 }
    : { ok: q.key === seat.key, revision: 7, source: target, expiresAt: seat.until } };
  const env = { ENVIRONMENT: "staging", SITE_VOICE: "1", MOVEMENT_HOST: "partitioned", OOGA_CHAT_FEATURES: "chats",
    MOVEMENT_CONTROL: control, ROOM: { getByName(name) {
      calls.push(name);
      assert.ok(name === target || name === "island");
      return name === target ? room : home;
    } } };
  home.ctx.id = { name: "island" };
  room.ctx.id = { name: target };
  home.env = room.env = env;
  room.socketHome = {};
  room.queueClose = async () => {};
  assert.equal((await home.chatVoice(1, chat, true)).ok, true);
  assert.deepEqual(calls, [target, "island"]);
  assert.equal(p.voice.pub, null);
  assert.equal(p.voice.sub, null);
  assert.equal(room.onChatStage(1), true);
  assert.ok(a.sent.some(msg => msg.t === "voice-moved"));
  assert.ok(!b.sent.some(msg => msg.t === "voice-moved" || msg.t === "voice-elsewhere"));
  assert.ok(!JSON.stringify([a.sent, b.sent]).includes(chat));
  assert.equal(await home.stageFor(1, target, { ...seat, key: "wrong" }), null);
  assert.equal(await home.stageFor(1, target, { ...seat, revision: 6 }), null);
  assert.equal(await home.stageFor(1, "arcade", seat), null);
  const yields = [];
  env.AUDIENCE = { getByName: key => ({ yieldVoice: async id => { yields.push([key, id]); return { ok: true }; } }) };
  assert.equal(await home.stageFor(1, target, { ...seat, revision: 5 }, true), null);
  assert.deepEqual(yields, []);
  assert.equal(await voiceStage.refreshStage(room, p, seat, true, true), true);
  assert.deepEqual(yields, [["chat:" + chat, "gh:1"]]);
  assert.equal(room.onChatStage(1), false);
  assert.equal((await home.chatVoice(1, chat, false)).ok, true);
  assert.equal(room.onChatStage(1), false);
  control.command = async () => { throw Error("offline"); };
  assert.equal((await home.chatVoice(1, chat, true)).ok, false, "Audience retries the invalidation");
  assert.equal(await room.refreshVoiceStage(p), false);
  assert.equal(p.stageUnknown, true);
  assert.equal(room.inCall(p), false, "a verification failure is not public evidence of a stage");
  assert.equal(room.players.get(1), p, "a stage outage does not evict the player");
  let complete;
  control.command = () => new Promise(resolve => { complete = resolve; });
  const pending = room.refreshVoiceStage(p);
  await Promise.resolve(); await Promise.resolve();
  p.ws = {};
  p.stageActive = false;
  complete({ ok: true, source: target, revision: 7, expiresAt: seat.until });
  assert.equal(await pending, false);
  assert.equal(p.stageActive, false);
});

test("contract: one public base, private generations, ordered changes, old clients and a fresh base after interruption", async () => {
  const h = await harness(), room = h.room;
  const a = await h.join(1, "a", "arcade"), b = await h.join(2, "b", "arcade"), c = await h.join(3, "c", "arcade");
  const p = room.players.get(1), q = room.players.get(2);
  p.voice.delta = q.voice.delta = true;
  room.env = { ENVIRONMENT: "staging" };
  room.capacity = 1000;
  const client = readFileSync(new URL("../../src/js/net.js", import.meta.url), "utf8");
  const expand = runInNewContext(client.slice(client.indexOf("let commonVoice ="), client.indexOf("\n  };", client.indexOf("const expandVoices =")) + 5) + "\nexpandVoices", { state: { selfId: 1 } });
  const receive = () => JSON.parse(JSON.stringify(expand(a.sent.at(-1))));
  room.flushVoice();
  assert.equal(a.sent.at(-1).reset, true);
  assert.deepEqual(receive().peers, [2, 3]);
  assert.deepEqual(hears(c), [1, 2]);
  const count = a.sent.length;
  room.flushVoice();
  assert.equal(a.sent.length, count);
  q.voice.gen++;
  p.voice.reopened = { 2: 5 };
  room.flushVoice();
  assert.deepEqual(a.sent.at(-1).put, [2, 2]);
  assert.deepEqual(receive().gens, [7, 1]);
  assert.deepEqual(b.sent.at(-1).more, []);
  assert.deepEqual(c.sent.at(-1).gens, [1, 2]);
  const retired = [];
  room.queueClose = async (sub, mids) => retired.push(...mids);
  p.voice.mids = { gone: 2, keep: 3 };
  q.voice.track = null;
  room.enforceStudio();
  assert.deepEqual(retired, ["gone"]);
  room.flushVoice();
  assert.deepEqual(a.sent.at(-1).drop, [2]);
  assert.deepEqual(receive().peers, [3]);
  assert.equal(b.sent.at(-1).ears, undefined);
  assert.equal(a.sent.at(-1).ears, 1);
  p.voice.sub = "replacement";
  room.flushVoice();
  assert.equal(a.sent.at(-1).reset, true);
  q.zone = "dsb-outside";
  q.voice.track = "mic";
  room.flushVoice();
  assert.deepEqual(receive().peers, [3]);
  assert.deepEqual(b.sent.at(-1).put, [2, 2]);
  assert.deepEqual(b.sent.at(-1).more, []);
  room.links = links([1, 2], [2, 1]);
  room.flushVoice();
  assert.deepEqual(receive().peers, [2, 3]);
  assert.deepEqual(hears(c), [1]);
  q.zone = "arcade";
  room.flushVoice();
  assert.equal(b.sent.at(-1).reset, true);
  assert.deepEqual(receive().peers, [2, 3]);
});

test("contract: mixed table, rail, suite generation, blend and listener-only group plans match individual authorization", async () => {
  const { room } = await harness();
  room.env = { ENVIRONMENT: "staging" };
  room.capacity = 1000;
  room.links = links([1, 3], [3, 1], [2, 6], [6, 2], [4, 5], [5, 4], [9, 1], [1, 9]);
  const scenarios = [
    [{ pokerVoice: 1 }, { pokerVoice: 1 }, { pokerVoice: 2 }, { pokerNear: [1, 2] },
      { pokerNear: 1 }, {}, { passive: true, pokerNear: 2 }, { pokerVoice: 2 }, {}],
    [0, 0, 1, 1, 0, 0, 1, 1, 0].map((index, i) => ({ zone: "emberden-aquarium",
      suite: i < 7 ? { index, generation: i < 4 ? 1 : 2 } : null })),
    ["arcade.hall", "arcade", "arcade", "arcade", "arcade.hall", "arcade.hall", "arcade", "arcade", "arcade"]
      .map((zone, i) => ({ zone, ...(i === 1 ? { blendTo: "arcade.hall", blendK: 2 } : {}) })),
    [{}, {}, { zone: "dsb-studio" }, { zone: "dsb-studio", body: null }, {}, { zone: "none" }, {}, {}, {}]
  ];
  for (const rows of scenarios) {
    room.aquarium = rows[0].zone === "emberden-aquarium";
    for (const [i, model] of rows.entries()) {
      const id = i + 1;
      const p = speaker(id, "emberden", model);
      p.ws = {};
      const silent = model.passive || id === 6 || id === 9 || p.zone === "dsb-studio";
      p.voice = { sub: "rx", passive: model.passive, pub: silent ? null : "tx", track: silent ? null : "mic", gen: id };
      room.players.set(id, p);
    }
    const received = [];
    room.attachment = () => ({});
    room.send = (_, msg) => { received.push(JSON.parse(typeof msg === "string" ? msg : JSON.stringify(msg))); return true; };
    for (const p of room.players.values()) p.ws.serializeAttachment = () => {};
    room.sendVoicePlan(room.voicePlan());
    const expected = received.splice(0);
    const plan = venueAudience(room);
    assert.ok(plan && plan.groups.size < rows.length);
    if (room.aquarium) {
      const listener = room.players.get(1);
      assert.ok(plan.extra(listener).includes(3));
      listener.linksPaused = true;
      assert.ok(!plan.extra(listener).includes(3));
      listener.linksPaused = false;
    }
    sendVenueAudience(room, plan);
    assert.deepEqual(received, expected);
  }

  // Crossing the shared planner's profile bound must never truncate the
  // audience or let callers in different suite generations hear each other.
  room.capacity = 128;
  room.aquarium = true;
  room.links = links();
  for (let id = 1; id <= 128; id++) {
    const p = speaker(id, "emberden-aquarium", { ws: { id, serializeAttachment() {} } });
    p.voice.pub = "tx";
    p.voice.gen = id;
    room.players.set(id, p);
  }
  const heard = new Map();
  room.send = (ws, msg) => { heard.set(ws.id, (typeof msg === "string" ? JSON.parse(msg) : msg).peers); return true; };
  room.flushVoice();
  assert.equal(heard.size, 128);
  for (const [id, peers] of heard) assert.equal(new Set([...peers, id]).size, 128);
  for (let id = 1; id <= 64; id++) room.players.get(id).suite = { index: 0, generation: id };
  heard.clear();
  assert.equal(venueAudience(room), undefined);
  room.flushVoice();
  assert.equal(heard.size, 128);
  for (const [id, peers] of room.voicePlan()) assert.deepEqual(heard.get(id), peers);
});

test("packed venues batch announcements but revoke active subscriptions before the next list", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = await harness(), room = h.room;
  const a = await h.join(1, "a");
  await h.join(2, "b");
  room.capacity = 1000;
  const plan = room.voicePlan.bind(room), closed = [];
  let computed = 0;
  room.voicePlan = () => { computed++; return plan(); };
  room.queueClose = async (sub, mids) => { closed.push(...mids); };
  for (let i = 0; i < 1000; i++) { room.enforceStudio(); room.updateVoice(); }
  assert.equal(computed, 0);
  t.mock.timers.tick(100);
  assert.equal(computed, 1);
  assert.deepEqual(hears(a), [2]);
  room.players.get(1).voice.mids = { x: 2 };
  room.players.get(2).voice.track = null;
  room.enforceStudio();
  assert.deepEqual(closed, ["x"]);
  assert.equal(computed, 2);
  t.mock.timers.tick(100);
  assert.deepEqual(hears(a), []);
});

test("room: only the pair see a pending request, acceptance links them, a break leaves the other request and cancellation clears it", async () => {
  const h = await harness();
  const a = await h.join(1, "a"), b = await h.join(2, "b", "dsb-outside");
  assert.ok(a.sent.find((m) => m.t === "welcome").features.includes(LINK_FEATURE), "the room says it keeps links");
  assert.deepEqual(last(a), { wants: [], linked: [] }, "welcome is followed by this player's links");
  assert.deepEqual(hears(a), [], "apart, they hear nobody");

  const c = await h.join(3, "c", "dsb-outside"), told = seen(c).length;
  h.send(a, { t: "link", to: 2, on: true });
  assert.deepEqual(last(a), { wants: [2], linked: [] }, "the sender sees an outgoing request");
  assert.deepEqual(incoming(a), []);
  assert.deepEqual(incoming(b), [1], "only the recipient sees an incoming request");
  assert.deepEqual(last(b), { wants: [], linked: [] }, "receipt is not consent");
  assert.equal(seen(c).length, told, "no notification to another player");
  assert.deepEqual(hears(a), [], "an ask carries no voice");
  h.leave(c);

  h.send(b, { t: "link", to: 1, on: true });
  assert.deepEqual(last(a), { wants: [2], linked: [2] }, "linked for the first asker");
  assert.deepEqual(last(b), { wants: [1], linked: [1] }, "and for the second, in the same moment");
  assert.deepEqual(incoming(b), [], "accepting clears the pending request");
  assert.deepEqual(hears(a), [2]);
  assert.deepEqual(hears(b), [1]);

  h.send(a, { t: "link", to: 2, on: false });
  assert.deepEqual(last(a), { wants: [], linked: [] });
  assert.deepEqual(incoming(a), [2], "the remaining request is now incoming for the breaker");
  assert.deepEqual(last(b), { wants: [1], linked: [] }, "the other still has an outgoing request");
  assert.deepEqual(hears(a), [], "apart again, they cannot hear each other");
  assert.deepEqual(hears(b), []);

  const after = seen(a).length;
  h.send(b, { t: "link", to: 1, on: false });
  assert.deepEqual(last(b), { wants: [], linked: [] }, "the sender cancels");
  assert.equal(seen(a).length, after + 1);
  assert.deepEqual(incoming(a), [], "the recipient clears the request too");
  assert.equal(h.room.links.size, 0, "nothing is left behind");
});

test("room: a link in one zone keeps both hearing each other after one walks to another, and the same zone hears as before once it is broken", async () => {
  const h = await harness();
  const a = await h.join(1, "a"), b = await h.join(2, "b");
  assert.deepEqual(hears(a), [2], "same zone");
  h.send(a, { t: "link", to: 2, on: true }); h.send(b, { t: "link", to: 1, on: true });
  h.send(b, { t: "zone", name: "dsb-outside" });
  assert.deepEqual(hears(a), [2], "the link follows them out");
  assert.deepEqual(hears(b), [1]);
  h.send(a, { t: "bedroom", op: "pause", on: true });
  assert.deepEqual(hears(a), []);
  assert.deepEqual(hears(b), []);
  assert.deepEqual(b.sent.findLast(m => m.t === "link-pause").paused, [1]);
  assert.deepEqual(last(a).linked, [2]);
  h.send(b, { t: "zone", name: "outside" });
  assert.deepEqual(hears(a), [2], "ordinary proximity stays audible even while links are paused");
  assert.deepEqual(hears(b), [1]);
  h.send(a, { t: "link", to: 2, on: false });
  assert.deepEqual(hears(a), [2], "together, breaking a link changes nothing");
});

test("regression: a linked listener learns about a pause on link, departure, arrival and unlink", async () => {
  const h = await harness(), a = await h.join(1, "a"), b = await h.join(2, "b");
  const paused = () => b.sent.findLast(m => m.t === "link-pause")?.paused;
  h.send(a, { t: "bedroom", op: "pause", on: true });
  h.send(a, { t: "link", to: 2, on: true });
  assert.deepEqual(paused(), [], "one-way request reveals nothing");
  h.send(b, { t: "link", to: 1, on: true });
  assert.deepEqual(paused(), [1], "a newly mutual partner sees the pause");
  assert.deepEqual(last(b), { wants: [1], linked: [] }, "an older page uses ordinary range for a paused partner");
  assert.deepEqual(seen(b).at(-1).mutual, [1], "current pages still show the saved relationship");
  h.leave(a);
  assert.deepEqual(paused(), [], "no stale pause after departure");
  assert.deepEqual(last(b).linked, [1]);
  await h.join(1, "a", "outside", "ooga-links-v1-1");
  assert.deepEqual(paused(), [1], "a paused arrival is reported before the next pose");
  assert.deepEqual(last(b).linked, []);
  h.send(b, { t: "link", to: 1, on: false });
  assert.deepEqual(paused(), []);
});

test("room: a linked partner outside the Studio keeps a speaker's microphone live there, as a listener inside does", async () => {
  const h = await harness();
  const voiceOf = (ws) => ws.sent.filter((m) => m.t === "voice").at(-1);
  const a = await h.join(1, "a"), b = await h.join(2, "b");
  h.room.studio.hostId = 1;
  h.send(a, { t: "zone", name: "dsb-studio" });
  assert.equal(voiceOf(a).listeners, 0, "alone in the Studio, nobody can hear it");
  h.send(a, { t: "link", to: 2, on: true });
  assert.equal(voiceOf(a).listeners, 0, "an ask carries no voice");
  h.send(b, { t: "link", to: 1, on: true });
  assert.deepEqual(voiceOf(a).peers, [2]);
  assert.equal(voiceOf(a).listeners, 1, "the partner hears it from the island");
  h.send(b, { t: "zone", name: "dsb-studio" });
  assert.equal(voiceOf(a).listeners, 1, "in the Studio too, counted once");
  h.send(b, { t: "zone", name: "outside" });
  h.room.players.get(2).voice.sub = null;
  h.room.updateVoice();
  assert.equal(voiceOf(a).listeners, 0, "with no receive session the partner hears nothing");
  h.room.players.get(2).voice.sub = "s";
  h.room.updateVoice();
  assert.equal(voiceOf(a).listeners, 1);
  h.send(a, { t: "link", to: 2, on: false });
  assert.equal(voiceOf(a).listeners, 0, "a broken link takes the listener away");
});

test("room: a visitor back with the microphone closed shows as in voice and muted, and counts as someone who can hear", async () => {
  const h = await harness();
  const voiceOf = (ws) => ws.sent.filter((m) => m.t === "voice").at(-1);
  const shown = (ws) => { const m = ws.sent.filter((s) => s.t === "vstate").at(-1); return { voice: m.voice, muted: m.muted }; };
  const a = await h.join(1, "a"), b = await h.join(2, "b");
  const back = h.room.players.get(2);
  back.voice = { pub: null, sub: null, track: null, pending: null, gen: 0, mids: {}, pubMid: null };
  h.room.sfu = { newSession: async () => ({ sessionId: "back" }) };
  h.room.updateVoice();
  assert.equal(voiceOf(a).ears, undefined, "with no receive session it hears nothing");
  h.send(b, { t: "mute", on: true });
  assert.deepEqual(shown(a), { voice: false, muted: true }, "not connected yet, so not in voice");
  await h.room.voiceRequest("session", { headers: new Headers({ "x-player-id": "2", "x-room-token": back.connectionToken }), json: async () => ({ kind: "sub" }) });
  assert.deepEqual(shown(a), { voice: true, muted: true }, "others see it in voice, muted");
  assert.equal(h.room.view(back).voice, true, "and so does anyone who joins later");
  assert.deepEqual(hears(b), [1], "it hears the speaker");
  assert.deepEqual(voiceOf(a).peers, [], "a closed microphone is nothing to pull");
  assert.equal(voiceOf(a).ears, 1, "and the speaker knows it can be heard, so its microphone is not held off as alone");
  h.send(b, { t: "zone", name: "dsb-outside" });
  assert.equal(voiceOf(a).ears, undefined, "from another zone it cannot hear the speaker");
  h.send(b, { t: "zone", name: "outside" });
  assert.equal(voiceOf(a).ears, 1);
  h.send(b, { t: "mute", on: false });
  assert.deepEqual(shown(a), { voice: false, muted: false }, "a listener who is not muted (a Studio audience) stays off the roster");
});

test("room: links outlive a reconnect and a woken room, and are stored as asks alone", async () => {
  const h = await harness();
  let a = await h.join(1, "a");
  const b = await h.join(2, "b", "dsb-outside");
  h.send(a, { t: "link", to: 2, on: true }); h.send(b, { t: "link", to: 1, on: true });
  assert.deepEqual(h.saved.get("voiceLinks"), [[1, [2]], [2, [1]]]);
  h.leave(a);
  a = await h.join(1, "a");
  assert.deepEqual(last(a), { wants: [2], linked: [2] }, "a reconnect finds its link");
  assert.deepEqual(hears(a), [2], "and hears it");
  const c = await h.join(3, "c");
  h.send(c, { t: "link", to: 1, on: true });
  h.leave(a);
  a = await h.join(1, "a");
  assert.deepEqual(incoming(a), [3], "a reconnect restores only unanswered requests");
  h.send(c, { t: "link-all" });
  assert.deepEqual(incoming(a), [], "bulk withdrawal also clears a one-way request");
  await h.wake();
  assert.deepEqual(linkView(h.room.links, 2), { wants: [1], linked: [1] }, "a woken room reads it from storage");
});

test("room: asks are held to a rate, an offline player cannot be asked but can be let go, and a full list says so", async () => {
  const h = await harness();
  const a = await h.join(1, "a");
  h.send(a, { t: "link", to: 1, on: true });
  assert.equal(h.room.links.size, 0, "nobody links to themselves");
  h.send(a, { t: "link", to: 42, on: true });
  assert.equal(h.room.links.size, 0, "nobody offline can be asked");
  h.room.links.set(1, new Set([42]));
  h.advance(10000);
  h.send(a, { t: "link", to: 42, on: false });
  assert.equal(h.room.links.size, 0, "an ask of someone offline can be taken back");
  await h.join(2, "b");
  h.room.links.set(1, new Set(Array.from({ length: LINK_WANTS }, (_, i) => 1000 + i)));
  h.advance(10000);
  h.send(a, { t: "link", to: 2, on: true });
  assert.equal(seen(a).at(-1).refused, "full");
  assert.ok(!h.room.links.get(1).has(2), "a full list takes no more");
  h.room.links.clear();
  h.advance(10000);
  for (let i = 0; i < LINK_BURST * 2; i++) h.send(a, { t: "link", to: 2, on: i % 2 === 0 });
  assert.ok(seen(a).length <= LINK_BURST + 4, "a burst past the bucket writes and says nothing more");
});

test("room: link-all answers everyone here who has asked, with nobody waiting takes back every ask, and leaves the others' asks standing", async () => {
  const h = await harness();
  const a = await h.join(1, "a"), b = await h.join(2, "b", "dsb-outside"), c = await h.join(3, "c", "dsb-outside");
  const did = (ws) => { const m = seen(ws).at(-1); return [m.all, m.n]; };
  assert.deepEqual(parseClientMessage('{"t":"link-all"}'), { t: "link-all" });
  h.send(a, { t: "link-all" });
  assert.deepEqual(did(a), ["none", 0], "nobody has asked and nothing is held");
  h.send(b, { t: "link", to: 1, on: true });
  h.send(c, { t: "link", to: 1, on: true });
  h.room.links.set(42, new Set([1]));
  h.advance(10000);
  h.send(a, { t: "link-all" });
  assert.deepEqual(did(a), ["linked", 2], "both here are answered, the one offline is not");
  assert.deepEqual(last(a), { wants: [2, 3], linked: [2, 3] });
  assert.deepEqual(last(b), { wants: [1], linked: [1] }, "each is told");
  assert.deepEqual(hears(a), [2, 3], "and heard across zones at once");
  h.advance(10000);
  h.send(a, { t: "link-all" });
  assert.deepEqual(did(a), ["unlinked", 2], "with nobody left waiting it unlinks everyone");
  assert.deepEqual(last(a), { wants: [], linked: [] });
  assert.deepEqual(last(c), { wants: [1], linked: [] }, "the other's ask still stands");
  assert.deepEqual(hears(a), []);
  h.advance(10000);
  h.send(a, { t: "link-all" });
  assert.deepEqual(did(a), ["linked", 2], "so the next press links them again");
  h.room.links.set(1, new Set(Array.from({ length: LINK_WANTS - 1 }, (_, i) => 1000 + i)));
  h.advance(10000);
  h.send(a, { t: "link-all" });
  assert.equal(seen(a).at(-1).refused, "full", "more waiting than fit says so");
  assert.deepEqual(did(a), ["linked", 1], "and links as many as fit");
  assert.equal(h.room.links.get(1).size, LINK_WANTS);
});

test("contract: a 1,000-player hall can evaluate one receiver and restore all private asks in bounded pages", async () => {
  const h = await harness(), { room } = h, stored = new Map(), writes = [];
  room.env = { ENVIRONMENT: "staging", SITE_VOICE: "1", MOVEMENT_HOST: "partitioned" };
  room.ctx.storage = {
    async put(fields) {
      writes.push(Object.keys(fields).length);
      for (const [key, value] of Object.entries(fields)) {
        assert.ok(JSON.stringify(value).length < 128 * 1024);
        stored.set(key, structuredClone(value));
      }
    },
    async get(keys) {
      if (!Array.isArray(keys)) return stored.get(keys);
      return new Map(keys.map(key => [key, stored.get(key)]));
    }
  };
  for (let id = 1; id <= 1000; id++) {
    room.players.set(id, speaker(id, "arcade"));
    room.links.set(id, new Set(Array.from({ length: 64 }, (_, i) => (id + i) % 1000 + 1)));
  }
  const heard = room.voicePlan(room.players.get(1000));
  assert.equal(heard.size, 1);
  assert.equal(heard.get(1000).length, 999);
  assert.equal(heard.get(1000).includes(1000), false);
  const listener = room.players.get(1000);
  const before = room.players.values;
  room.players.values = () => { throw Error("walked the venue during a batch authorization"); };
  assert.deepEqual([...room.voicePlan(listener, new Set([3, 1, 1000])).get(1000)], [1, 3]);
  room.players.values = before;
  assert.ok(room.linkLimit() >= room.links.size);
  await room.writeLinks();
  assert.equal(writes.at(-1), 17);
  room.links.get(1000).delete(2);
  await room.writeLinks(1000);
  assert.equal(writes.at(-1), 2, "only the updated page plus its manifest");
  const page = stored.get("voiceLinks:1");
  stored.delete("voiceLinks:1");
  await assert.rejects(h.wake(), /Missing voice links/);
  assert.equal(h.room.linksReady, false);
  assert.deepEqual(stored.get("voiceLinks"), { pages: 16 });
  stored.set("voiceLinks:1", page);
  await h.wake();
  assert.deepEqual(h.room.links, room.links);
  for (let id = 1; id <= 960; id++) room.links.delete(id);
  await room.writeLinks();
  assert.deepEqual(await readLinkPages(room, stored.get("voiceLinks")), room.links);
  assert.equal(stored.get("voiceLinks:15"), null);
});

test("room: a deleted account's asks, and every ask of it, go at once", async () => {
  const h = await harness();
  const a = await h.join(1, "a", "dsb-outside"), b = await h.join(2, "b"), c = await h.join(3, "c");
  h.send(a, { t: "link", to: 2, on: true }); h.send(b, { t: "link", to: 1, on: true });
  h.send(c, { t: "link", to: 1, on: true });
  const d = await h.join(4, "d", "dsb-outside");
  h.send(a, { t: "link", to: 4, on: true });
  assert.deepEqual(incoming(d), [1]);
  await h.room.forgetVoiceLinks(1);
  assert.deepEqual(incoming(d), [], "deletion clears the request for an unanswered recipient");
  assert.deepEqual(h.saved.get("voiceLinks"), []);
  assert.deepEqual(last(b), { wants: [], linked: [] }, "the partner is told");
  assert.deepEqual(hears(b), [3], "and hears only their own zone");
  await h.room.forgetVoiceLinks(99);
  assert.deepEqual(h.saved.get("voiceLinks"), [], "an account with no links writes nothing new");
  const deleted = [];
  h.room.ctx.id = { name: "island" };
  h.room.env = { ENVIRONMENT: "staging", VOICE_CONTROL: { command: async q => { deleted.push(q); return { ok: true }; } } };
  await h.room.forgetVoiceLinks(99);
  h.room.ctx.id.name = "dsb-studio";
  await h.room.forgetVoiceLinks(99);
  assert.deepEqual(deleted, [{ op: "deleteAccount", id: 99 }]);
});

test("regression: live publishers can transfer only after the receiver's offer is answered", async () => {
  const { room, join } = await harness();
  const ws = await join(1, "a", "arcade");
  await join(2, "b", "arcade");
  const p = room.players.get(1);
  const request = (op, body) => room.voiceRequest(op, {
    headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => body
  });
  p.voice = { pub: "tx", sub: "rx", mids: {}, carry: true };
  room.sfu.newTracks = async (session, { tracks }) => ({
    tracks: [{ ...tracks[0], mid: "1" }], requiresImmediateRenegotiation: session === "rx"
  });
  assert.equal((await request("publish", { mid: "1", sdp: "offer" })).status, 200);
  assert.equal((await request("live", {})).status, 200);
  assert.equal((await request("pull", { ids: [2] })).status, 200);
  assert.equal(ws.store.voice.answerPending, true);
  room.ctx.id = { name: "arcade" };
  const transferEnv = { ENVIRONMENT: "staging", SITE_VOICE: "1", VOICE_TRANSFER: "1", MOVEMENT_HOST: "partitioned", DESTINATION_ADMISSION: "1" };
  room.socketHome = {};
  room.roster = { voices: () => new Map() };
  room.scheduleAlarm = async () => {};
  room.queueClose = async () => {};
  room.ctx.storage.delete = async () => {};
  p.seat = { source: "arcade", until: Date.now() + 30000, revision: 1, key: "lease" };
  p.nextArrival = "arrival";
  // Only enable transfers for the departure check. This offer was issued
  // by the legacy receiver, so both answers must go through it too.
  const reserve = () => {
    const env = room.env;
    room.env = transferEnv;
    try { room.reserveVoiceTransfer(p, "arrival", "emberden-casino"); }
    finally { room.env = env; }
  };
  reserve();
  assert.equal(p.voice.sub, "rx");
  room.sfu.renegotiate = async () => { throw Error("answer rejected"); };
  assert.equal((await request("renegotiate", { sdp: "answer" })).status, 502);
  reserve();
  assert.equal(p.voice.sub, "rx");
  room.sfu.renegotiate = async () => {};
  assert.equal((await request("renegotiate", { sdp: "answer" })).status, 200);
  assert.equal(ws.store.voice.answerPending, false);
  reserve();
  const row = room.voiceTransfers.get(1);
  assert.equal(row.voice.pub, "tx");
  assert.equal(row.voice.sub, "rx");
  room.env = transferEnv;
  const carried = { ...p, voiceTransferred: true, voice: row.voice };
  assert.deepEqual(structuredClone(room.transferVoiceWelcome(carried)),
    { voiceTransfer: true, voiceTransferred: true, voiceMids: [], voicePublishing: true });
  carried.voice = { sub: "rx", carry: true, mids: { kept: 2 } };
  assert.deepEqual(structuredClone(room.transferVoiceWelcome(carried)),
    { voiceTransfer: true, voiceTransferred: true, voiceMids: ["kept"], voicePublishing: false });
  await transferVoice.cancelTransfer(room, 1);
});

test("regression: an entirely local venue pull with the site bridge active checks each speaker through allocation", async () => {
  const { room, join } = await harness();
  await join(1, "a", "arcade");
  await join(2, "b", "arcade");
  const p = room.players.get(1), q = room.players.get(2);
  room.ctx.id = { name: "arcade" };
  room.env = { ENVIRONMENT: "staging", SITE_VOICE: "1" };
  room.socketHome = {};
  const routes = new Map();
  room.roster = { voices: () => routes, changed() {} };
  for (const x of [p, q]) {
    x.seat = { source: "arcade", until: Date.now() + 30000 };
    routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source: "arcade" });
  }
  room.shedCleanup = async () => true;
  const closed = [];
  room.queueClose = async (_, mids) => closed.push(...mids);
  const pull = () => room.voiceOperation("pull", {
    headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => ({ ids: [2] })
  }, p);
  let expired = false;
  room.sfu.newTracks = async (_, { tracks }) => {
    if (expired) q.seat.until = 0;
    return { tracks: [{ ...tracks[0], mid: expired ? "late" : "accepted" }] };
  };
  assert.equal((await pull()).status, 200);
  assert.equal(p.voice.mids.accepted, 2);
  expired = true;
  await pull();
  assert.deepEqual(closed, ["late"]);
  assert.equal(p.voice.mids.late, undefined);
});

test("regression: withdrawing just after travel updates the other home before the returning roster arrives", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const main = await harness(), back = await harness(), other = await harness();
  const a = await back.join(1, "a"), b = await other.join(2, "b");
  const pending = [], rooms = new Map([["island", main.room], ["island:1", back.room], ["island:2", other.room]]);
  const lookup = [], notices = [];
  const roster = { invalidateVoice: () => { notices.push("refresh"); return other.room.siteLinkRefresh(); } };
  const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", SITE_VOICE: "1", SITE_ROSTER_ENABLED: "1",
    ROOM: { getByName: key => rooms.get(key) }, ROSTER: { getByName: () => roster },
    MOVEMENT_CONTROL: { command: async q => {
      lookup.push([q.op, q.id]);
      return { ok: true, source: "island:2", home: 2 };
    } } };
  const empty = new Map();
  for (const [name, room] of rooms) {
    room.env = env;
    room.ctx.id = { name };
    room.ctx.waitUntil = task => pending.push(task);
    room.roster = { voices: () => empty, changed() {} };
  }
  const p = back.room.players.get(1);
  const snapshot = main.room.linkSnapshot.bind(main.room);
  for (const scenario of ["single", "busy", "outage", "all"]) {
    main.room.links = links([1, 2], [2, 1]);
    await back.room.siteLinkRefresh();
    await other.room.siteLinkRefresh();
    assert.deepEqual(last(b).linked, [1]);
    if (scenario === "busy") {
      // A concurrent Commons read supersedes the first link snapshot.
      const refresh = other.room.refreshLinks.bind(other.room);
      other.room.refreshLinks = () => {
        other.room.refreshLinks = refresh;
        main.room.linkSnapshot = () => {
          main.room.linkSnapshot = snapshot;
          return Promise.resolve().then(() => other.room.refreshCommons()).then(snapshot);
        };
        return refresh();
      };
    }
    if (scenario === "outage") env.MOVEMENT_CONTROL.command = async () => { throw Error("offline"); };
    const msg = scenario === "all" ? { t: "link-all" } : { t: "link", to: 2, on: false };
    await back.room.siteBridge().link(p, msg);
    while (pending.length) await Promise.all(pending.splice(0));
    assert.deepEqual(last(a), { wants: [], linked: [] });
    assert.deepEqual(last(b), { wants: [1], linked: [] }, scenario);
  }
  assert.deepEqual(lookup, [["socketLookup", 2], ["socketLookup", 2]]);
  assert.equal(notices.length, 2, "only the outage and bulk withdrawal need the roster");
});

test("contract: two real Rooms resolve outside microphones, require a mutual link across floors and close a late pull", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const island = await harness(), upstairs = await harness(), downstairs = await harness();
  const a = await upstairs.join(1, "a"), b = await downstairs.join(2, "b");
  const rooms = new Map([["island", island.room], ["island:1", upstairs.room], ["emberden-aquarium", downstairs.room]]);
  const routes = new Map(), closed = [];
  const p = upstairs.room.players.get(1), q = downstairs.room.players.get(2);
  q.voice.pub = "only-the-server-sees-this";
  for (const [name, room] of rooms) {
    room.env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) } };
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() {} };
    for (const player of room.players.values())
      routes.set(player.id, { ...room.siteVoiceSummary(player), id: player.id, source: name });
  }
  const plan = () => [...upstairs.room.voicePlan().get(1)];
  await upstairs.room.siteLinkRefresh();
  await downstairs.room.siteLinkRefresh();
  assert.deepEqual(plan(), [2]);
  downstairs.room.env.VOICE_VERIFY_ROOM = "1";
  const resolve = () => upstairs.room.siteBridge().resolve(p, new Set([2]));
  assert.equal((await resolve()).size, 0, "a publication alone supplies no movement grant");
  q.roomVoice = { key: { id: 2, session: "private-motion" }, version: q.voice.gen, epoch: "cold", expiresAt: Date.now() + 10000 };
  assert.equal((await resolve()).get(2).proof.key.session, "private-motion");
  assert.doesNotMatch(JSON.stringify(a.sent), /private-motion/);
  downstairs.room.socketHome = {};
  q.seat = { source: "emberden-aquarium", until: Date.now() };
  assert.equal((await resolve()).size, 0, "the sending Room enforces socket expiry before its next sweep");
  q.seat.until += 30000;
  assert.equal((await resolve()).size, 1);
  downstairs.room.env.VOICE_VERIFY_ROOM = "0";
  q.zone = "emberden-aquarium";
  routes.set(2, { ...routes.get(2), ...downstairs.room.siteVoiceSummary(q) });
  assert.deepEqual(plan(), []);
  await upstairs.room.siteBridge().link(p, { t: "link", to: 2, on: true });
  assert.deepEqual(plan(), []);
  await downstairs.room.siteLinkRefresh();
  assert.deepEqual(last(b).wants, []);
  assert.deepEqual(incoming(b), [1], "the request crosses floors before any audio does");
  await downstairs.room.siteBridge().link(q, { t: "link", to: 1, on: true });
  await upstairs.room.siteLinkRefresh();
  assert.deepEqual(last(a).linked, [2]);
  assert.deepEqual(plan(), [2]);
  // Two numbered homes share public outside sound. A change to a
  // private route alone must update both generations of the page.
  const route = routes.get(2);
  routes.set(2, { ...route, source: "island:2", at: "outside", paused: true });
  upstairs.room.siteVoiceChanged();
  assert.deepEqual(plan(), [2], "outside sound still reaches the listener");
  assert.deepEqual(a.sent.findLast(m => m.t === "link-pause").paused, [2]);
  assert.deepEqual(last(a), { wants: [2], linked: [] });
  assert.deepEqual(seen(a).at(-1).mutual, [2]);
  const count = seen(a).length;
  upstairs.room.siteVoiceChanged();
  assert.equal(seen(a).length, count, "unchanged route batches stay quiet");
  routes.get(2).paused = false;
  upstairs.room.siteVoiceChanged();
  assert.deepEqual(a.sent.findLast(m => m.t === "link-pause").paused, []);
  assert.deepEqual(last(a).linked, [2], "resume restores the old page too");
  routes.set(2, route);
  const pull = () => upstairs.room.voiceOperation("pull", {
    headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => ({ ids: [2] })
  }, p);
  let revoke = false;
  upstairs.room.shedCleanup = async () => true;
  upstairs.room.queueClose = async (session, mids) => closed.push([...mids]);
  upstairs.room.sfu.newTracks = async (session, { tracks }) => {
    assert.equal(tracks[0].sessionId, q.voice.pub);
    if (revoke) island.room.links.clear();
    return { tracks: [{ ...tracks[0], mid: revoke ? "late" : "first" }] };
  };
  const first = await pull();
  assert.equal(first.status, 200);
  assert.equal(p.voice.mids.first, 2);
  assert.doesNotMatch(first.body, /only-the-server/);
  upstairs.room.siteVoiceChanged();
  assert.deepEqual(closed, [], "an ordinary roster batch preserves a live publication");
  q.voice.gen++;
  routes.set(2, { ...routes.get(2), ...downstairs.room.siteVoiceSummary(q) });
  upstairs.room.siteVoiceChanged();
  assert.deepEqual(closed, [["first"]], "a still-linked replacement cannot keep the old source MID");
  assert.equal((await pull()).status, 200);
  revoke = true;
  await pull();
  assert.deepEqual(closed, [["first"], ["late"]]);
  await upstairs.room.siteLinkRefresh();
  assert.deepEqual(closed, [["first"], ["late"], ["first"]]);
  assert.deepEqual(plan(), []);
  assert.doesNotMatch(JSON.stringify(a.sent), /only-the-server/);
  q.zone = "dsb-studio";
  downstairs.room.studio.hostId = q.id;
  assert.equal(downstairs.room.siteVoiceSummary(q).gen, 0);
  downstairs.room.env.STUDIO_HOST_IDS = "2";
  assert.equal(downstairs.room.siteVoiceSummary(q).gen, q.voice.gen);
  q.studioRevoked = true;
  assert.equal(downstairs.room.siteVoiceSummary(q).gen, 0);
  q.suite = { index: 1 };
  assert.equal(downstairs.room.siteVoiceSummary(q), null);
});

test("regression: players on different homes hear each other in every land as in one Room, and nobody elsewhere (#1993)", async () => {
  const one = await harness(), two = await harness(), together = await harness(), routes = new Map();
  await one.join(1, "a");
  await two.join(2, "b");
  await together.join(1, "a");
  await together.join(2, "b");
  const rooms = new Map([["island:1", one.room], ["island:2", two.room]]);
  const p = one.room.players.get(1), q = two.room.players.get(2);
  const env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) } };
  for (const [name, room] of rooms) {
    room.env = env;
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() {} };
  }
  const place = (player, [zone, blendTo = null, blendK = 0]) => Object.assign(player, { zone, blendTo, blendK });
  const share = () => {
    for (const [name, room] of rooms) for (const x of room.players.values())
      routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source: name, zone: x.zone });
  };
  const spots = [["outside"], ["between"], ["rainforest"], ["rainforest-under"], ["outside", "rainforest-under", 7], ["outside", "disc", 20],
    ["bifrost"], ["bifrost.chamber"], ["repos"], ["disc"], ["mirror"], ["lab.hall"], ["lab.cleanroom"], ["factory.hall"], ["factory.hangar"],
    ["byzantine-keep"], ["byzantine-keep.y6r1"], ["byzantine-keep.halls"], ["dsb-outside"], ["dsb-maxis"], ["dsb-farmer.shop"], ["dsb-farmer.ranch"]];
  let heard = 0;
  for (const a of spots) for (const b of spots) {
    place(p, a); place(q, b);
    place(together.room.players.get(1), a); place(together.room.players.get(2), b);
    share();
    const expected = [...together.room.voicePlan().get(1)], where = a + " to " + b;
    assert.deepEqual([...one.room.voicePlan().get(1)], expected, where);
    assert.equal((await one.room.siteBridge().resolve(p, new Set([2]))).size, expected.length, where);
    assert.equal(two.room.siteBridge().listeners(q), together.room.voicePlan().get(2).length, where);
    heard += expected.length;
  }
  assert.ok(heard > spots.length && heard < spots.length ** 2);
  // The speaker's own Room goes by where the speaker is now, whatever the directory still says.
  place(p, ["byzantine-keep"]); place(q, ["byzantine-keep"]);
  share();
  place(q, ["lab.hall"]);
  assert.equal((await one.room.siteBridge().resolve(p, new Set([2]))).size, 0, "left for another land");
  // And by where the listener's own Room has them. The directory hears of both a moment late.
  const pulled = async (x, id) => (await (x === p ? one : two).room.siteBridge().resolve(x, new Set([id]))).size;
  place(p, ["dsb-outside"]); place(q, ["dsb-maxis"]);
  share();
  place(p, ["dsb-maxis"]);
  assert.equal(await pulled(p, 2), 1, "walked in to a speaker already there");
  share();
  place(p, ["lab.hall"]); place(q, ["byzantine-keep"]);
  share();
  place(p, ["byzantine-keep"]); place(q, ["lab.hall"]);
  assert.deepEqual([await pulled(p, 2), await pulled(q, 1)], [0, 0], "passed each other in one doorway");
  // The listener moves on while the speaker's Room is asked.
  share();
  place(p, ["lab.hall"]);
  const asked = pulled(p, 2);
  place(p, ["byzantine-keep"]);
  assert.equal(await asked, 0, "left before the answer");
  // The directory catches up with them while the speaker's Room is asked.
  share();
  place(p, ["lab.hall"]);
  const walked = pulled(p, 2);
  share();
  assert.equal(await walked, 1, "their row replaced before the answer");
  // A venue with a Room of its own keeps its sound, and so does a land left out of the link.
  for (const zone of ["hq", "sphere", "arcade.hall", "emberden", "dsb-studio", "none"]) {
    place(p, [zone]); place(q, [zone]);
    share();
    assert.deepEqual([...one.room.voicePlan().get(1)], [], zone);
  }
  env.UNLINKED_LANDS = "lab";
  place(p, ["lab.hall"]); place(q, ["lab.hall"]);
  share();
  assert.deepEqual([...one.room.voicePlan().get(1)], []);
});

test("regression: a speaker refused at a doorway leaves the page's list and is named in the pull's answer, costing no other voice (#2015)", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const one = await harness(), two = await harness(), routes = new Map();
  const ws = await one.join(1, "a");
  await two.join(2, "b"); await two.join(3, "c");
  const rooms = new Map([["island:1", one.room], ["island:2", two.room]]);
  const env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) || { linkViewOf: async () => ({ linked: [] }), linkRevision: async () => 1 } } };
  for (const [name, room] of rooms) {
    room.env = env;
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() {} };
  }
  const share = () => {
    for (const [name, room] of rooms) for (const x of room.players.values())
      routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source: name, zone: x.zone });
  };
  const p = one.room.players.get(1), q = two.room.players.get(2), r = two.room.players.get(3);
  p.voice = { sub: "rx", mids: {} };
  q.voice.pub = "tx2"; r.voice.pub = "tx3";
  one.room.sfu.newTracks = async (_, { tracks }) => ({ tracks: tracks.map((x, i) => ({ ...x, mid: String(i) })), requiresImmediateRenegotiation: false });
  const pull = async ids => {
    const reply = await one.room.voiceRequest("pull", { headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => ({ ids }) });
    return JSON.parse(reply.body);
  };
  p.zone = "lab.hall"; q.zone = r.zone = "byzantine-keep";
  share();
  // Into Valhodl as one of its two speakers walks out, before the directory has heard of either.
  p.zone = "byzantine-keep"; q.zone = "lab.hall";
  one.room.updateVoice();
  assert.deepEqual(hears(ws), [2, 3]);
  const reply = await pull([2, 3]);
  assert.deepEqual([reply.tracks.map(x => x.id), reply.refused], [[3], [2]]);
  assert.deepEqual(hears(ws), [3], "told before the answer");
  assert.deepEqual((await pull([2])).refused, [2], "a page that has not read its list yet");
  // The refused speaker walks back in, and nobody's row has changed.
  q.zone = "byzantine-keep";
  t.mock.timers.tick(2000);
  assert.deepEqual(hears(ws), [2, 3], "asked for again");
  const again = await pull([2]);
  assert.deepEqual([again.tracks.map(x => x.id), again.refused], [[2], undefined]);
});

test("regression: a Room that does not answer costs a listener only its own speakers, never the whole receiver (#1993)", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const one = await harness(), two = await harness(), routes = new Map();
  const ws = await one.join(1, "a");
  await two.join(2, "b");
  const rooms = new Map([["island:1", one.room], ["island:2", two.room], ["island:3", { sitePublications: async () => { throw Error("reset"); } }]]);
  const env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) || { linkRevision: async () => 1, linkSnapshot: async () => [] } } };
  for (const [name, room] of [...rooms].slice(0, 2)) {
    room.env = env;
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() {} };
  }
  const p = one.room.players.get(1), q = two.room.players.get(2);
  p.voice = { sub: "rx", mids: {} };
  q.voice.pub = "tx2";
  for (const [room, x, source] of [[one.room, p, "island:1"], [two.room, q, "island:2"]]) routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source });
  routes.set(3, { id: 3, source: "island:3", gen: 5, at: routes.get(2).at, listener: true });
  // The provider answers after a refusal's own hold is over.
  let hold = 0;
  one.room.sfu.newTracks = async (_, { tracks }) => { t.mock.timers.tick(hold); return { tracks: tracks.map((x, i) => ({ ...x, mid: String(i) })) }; };
  const pull = async ids => JSON.parse((await one.room.voiceRequest("pull", { headers: new Headers({ "x-player-id": "1", "x-room-token": p.connectionToken }), json: async () => ({ ids }) })).body);
  one.room.updateVoice();
  assert.deepEqual(hears(ws), [2, 3]);
  hold = 8000;
  const reply = await pull([2, 3]);
  assert.deepEqual([reply.tracks.map(x => x.id), reply.refused], [[2], [3]]);
  await pull([3]);
  assert.deepEqual(hears(ws), [2]);
  t.mock.timers.tick(7999);
  assert.deepEqual(hears(ws), [2], "not asked for again at once");
  t.mock.timers.tick(1);
  assert.deepEqual(hears(ws), [2, 3]);
});

test("regression: a failed link read keeps the links it has for a while, closes them on news of a change, and is tried again (#1993)", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100000 });
  const main = await harness(), h = await harness(), room = h.room;
  await h.join(1, "a", "arcade.hall"); await h.join(2, "b", "disc");
  const rooms = new Map([["island", main.room], ["arcade", room]]), revision = main.room.linkRevision.bind(main.room);
  for (const [name, r] of rooms) {
    r.env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) } };
    r.ctx.id = { name };
    r.roster = { voices: () => new Map(), changed() {} };
  }
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const heard = () => [...room.voicePlan().get(1)];
  const wait = async ms => { for (; ms > 0; ms -= 1000) { t.mock.timers.tick(1000); await settle(); } };
  main.room.links = links([1, 2], [2, 1]);
  await room.siteLinkRefresh();
  assert.deepEqual(heard(), [2]);
  const down = async () => { throw Error("reset"); };
  main.room.linkRevision = down;
  await room.siteBridge().refresh(true);
  assert.deepEqual(heard(), [2], "one failed check cuts nobody off");
  main.room.linkVersion = null; main.room.links = links([1, 2]);
  main.room.linkRevision = revision;
  await wait(1000);
  assert.deepEqual(heard(), [], "and the retry finds what changed meanwhile");
  main.room.links = links([1, 2], [2, 1]);
  await room.siteLinkRefresh();
  main.room.linkRevision = down;
  await room.siteBridge().refresh(true);
  await wait(15000);
  assert.deepEqual(heard(), [2]);
  await wait(10000);
  assert.deepEqual(heard(), [], "not for good");
  main.room.linkRevision = revision;
  await wait(8000);
  assert.deepEqual(heard(), [2], "back with nobody arriving or linking");
  // The withdrawal's own notice was lost: a routine check sees a new revision, and cannot read what is behind it.
  const snapshot = main.room.linkSnapshot.bind(main.room);
  main.room.linkSnapshot = down;
  main.room.linkVersion = null;
  await room.siteBridge().refresh(true);
  assert.deepEqual(heard(), [], "proof of a change is news of it");
  main.room.linkSnapshot = snapshot;
  await wait(1000);
  assert.deepEqual(heard(), [2]);
  // A snapshot older than a withdrawal, still on its way when an arrival's check gives up.
  let deliver;
  main.room.linkVersion = null;
  main.room.linkSnapshot = () => new Promise(resolve => { deliver = resolve; });
  const arriving = room.siteBridge().arrive(room.players.get(1));
  await settle();
  t.mock.timers.tick(2000);
  await arriving;
  deliver([[1, [2]], [2, [1]]]);
  await settle();
  assert.deepEqual(heard(), [], "never installed late");
  main.room.linkSnapshot = snapshot;
  await wait(4000);
  assert.deepEqual(heard(), [2]);
  main.room.linkRevision = down;
  assert.equal(await room.siteLinkRefresh(), false);
  assert.deepEqual(heard(), [], "told of a change it cannot read, a Room keeps nothing");
  main.room.linkRevision = revision;
  await wait(1000);
  assert.deepEqual(heard(), [2]);
});

test("regression: links made and dropped in one Room hold in the next, though somebody kept that one running (#1996)", async () => {
  const main = await harness(), home = await harness(), arcade = await harness(), empty = new Map();
  const rooms = new Map([["island", main.room], ["island:1", home.room], ["arcade", arcade.room]]);
  let where = "arcade";
  const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) || { replacePlayer: async () => {} } },
    MOVEMENT_CONTROL: { command: async () => ({ ok: true, source: where, home: 1 }) } };
  const pending = [];
  await home.join(3, "c", "hq"); await arcade.join(4, "d", "disc");
  for (const [name, room] of rooms) {
    room.env = env;
    room.ctx.id = { name };
    room.ctx.waitUntil = task => pending.push(task);
    room.roster = { voices: () => empty, changed() {}, depart() {}, welcome: () => ({ pending: true }), welcomed() {} };
    await room.siteLinkRefresh();
  }
  const settle = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const both = async (h, zones) => {
    const sockets = [await h.join(1, "a", zones[0]), await h.join(2, "b", zones[1])];
    await settle();
    return sockets;
  };
  const say = async (h, id, msg) => { await h.room.siteBridge().link(h.room.players.get(id), msg); await settle(); };
  const heard = h => [1, 2].map(id => [...h.room.voicePlan().get(id)]);
  // Linked on the island, then into an Arcade already in use.
  let [a, b] = await both(home, ["lab.hall", "factory"]);
  await say(home, 1, { t: "link", to: 2, on: true });
  await say(home, 2, { t: "link", to: 1, on: true });
  assert.deepEqual(heard(home), [[2], [1]]);
  home.leave(a); home.leave(b);
  [a, b] = await both(arcade, ["arcade.hall", "none"]);
  assert.deepEqual(heard(arcade), [[2], [1]]);
  assert.deepEqual(last(a), { wants: [2], linked: [2] });
  // Unlinked there, then home again, where nobody was told.
  await say(arcade, 1, { t: "link", to: 2, on: false });
  assert.deepEqual(heard(arcade), [[], []]);
  arcade.leave(a); arcade.leave(b);
  where = "island:1";
  [a, b] = await both(home, ["lab.hall", "factory"]);
  assert.deepEqual(heard(home), [[], []], "neither hears the other through the old link");
  const kinds = a.sent.map(m => m.t);
  assert.ok(kinds.indexOf("links") > kinds.indexOf("welcome"), "never before the welcome");
  assert.deepEqual(last(a), { wants: [], linked: [] });
  // An arrival the island cannot vouch for has no links until it can.
  await say(home, 1, { t: "link", to: 2, on: true });
  assert.deepEqual(heard(home), [[2], [1]]);
  home.leave(a);
  const revision = main.room.linkRevision;
  main.room.linkRevision = async () => { throw Error("reset"); };
  a = await home.join(1, "a", "lab.hall");
  assert.deepEqual(heard(home), [[], []]);
  delete main.room.linkRevision;
  await home.room.siteBridge().refresh(true);
  assert.deepEqual(heard(home), [[2], [1]]);
  assert.deepEqual(last(a), { wants: [2], linked: [2] });
});

test("regression: with proofs required, a linked partner at either end of a crossing outdoors does not fail the whole pull (#2015)", async () => {
  const one = await harness(), two = await harness(), routes = new Map();
  await one.join(1, "a");
  await two.join(2, "b");
  const rooms = new Map([["island:1", one.room], ["island:2", two.room]]);
  const p = one.room.players.get(1), q = two.room.players.get(2);
  const island = { linkViewOf: async id => ({ linked: [3 - id] }) };
  const env = { ENVIRONMENT: "staging", SITE_VOICE: "1", VOICE_VERIFY_ROOM: "1", ROOM: { getByName: key => rooms.get(key) || island },
    VOICE_RECEIVER: { command: async () => ({ ok: true, expiresAt: Date.now() + 10000 }) } };
  for (const [name, room] of rooms) {
    room.env = env;
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() {} };
    room.refreshLinks = async () => { room.linkRead++; room.links = protocol.restoreLinks([[1, [2]], [2, [1]]]); };
    island.linkRevision = async () => 1;
    await room.siteBridge().refresh();
  }
  for (const x of [p, q]) x.roomVoice = { key: { id: x.id, owner: 1, generation: 1, session: "movement" + x.id, zone: "outside" },
    epoch: "epoch", version: x === q ? q.voice.gen : 0, listener: true, expiresAt: Date.now() + 10000 };
  for (const to of ["hq", "disc", "rainforest-under"]) for (const k of [0, 7, 20]) for (const mine of [0, 20]) {
    Object.assign(q, { blendTo: k ? to : null, blendK: k });
    Object.assign(p, { blendTo: mine ? "disc" : null, blendK: mine });
    for (const [name, room] of rooms) for (const x of room.players.values())
      routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source: name, zone: x.zone });
    const [row] = (await one.room.siteBridge().resolve(p, new Set([2]))).values(), where = [to, k, mine].join();
    assert.ok(row, where);
    const check = roomVoiceReceiver(one.room, p, new Map([[row.session, { id: 2, track: row.track, gen: row.gen, remote: true, proof: row.proof }]]));
    assert.equal(!check || await check(), true, where);
  }
});

test("regression: the listener staying on a casino floor keeps the same linked track for a round trip, never a new grant", async t => {
  const casino = "emberden-casino", aquarium = "emberden-aquarium";
  const returns = ["round trip", "roster first", "cold directory", "liveness first", "listen only", "disconnect"];
  for (const outcome of [...returns, "unlink", "paused", "replaced", "timeout"]) {
    // Each simulated trip owns its clock, including its source's seat expiry.
    t.mock.timers.reset();
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const h = await harness(), { room } = h, island = (await harness()).room;
    const ws = await h.join(1, "a", "emberden");
    const traveller = await h.join(2, "b", "emberden");
    const listener = room.players.get(1), speaker = room.players.get(2);
    const routes = new Map(), closed = [];
    room.ctx.id = { name: casino };
    room.ctx.storage.delete = async key => h.saved.delete(key);
    room.capacity = 64; room.casino = true; room.socketHome = { deadline: () => Infinity };
    room.env = { ENVIRONMENT: "staging", SITE_VOICE: "1", VOICE_TRANSFER: "1", MOVEMENT_HOST: "partitioned",
      DESTINATION_ADMISSION: "1", ROOM: { getByName: () => island } };
    room.roster = { voices: () => routes, changed() {}, depart() {}, welcome() {}, welcomed() {} };
    room.arrivals = new Set(); room.departures = new Map();
    room.queueClose = async (_, mids) => { closed.push(...mids); };
    room.scheduleAlarm = async () => {};
    island.links = links([1, 2], [2, 1]);
    for (const p of [listener, speaker]) {
      p.seat = { source: casino, key: "one", revision: 5, until: Date.now() + 30000 };
      p.voice = { pub: "tx" + p.id, sub: "rx" + p.id, track: "mic", gen: 10 + p.id, pubMid: "out", carry: true, mids: {} };
      routes.set(p.id, { id: p.id, source: casino, gen: p.voice.gen, listener: true });
    }
    await room.siteLinkRefresh();
    const quiet = outcome === "listen only";
    if (quiet) {
      speaker.voice.pub = speaker.voice.track = speaker.voice.pubMid = null;
      routes.get(2).gen = 0;
    } else listener.voice.mids.friend = 2;
    speaker.voice.mids.partner = 1;
    speaker.nextArrival = "arrival";
    const announced = () => {
      room.flushVoice();
      const packet = ws.sent.findLast(m => m.t === "voice");
      if (quiet) assert.deepEqual([packet.peers, packet.ears], [[], 1]);
      else {
        assert.deepEqual([packet.peers, packet.gens], [[2], [12]]);
        assert.equal(listener.voice.mids.friend, 2);
      }
      assert.deepEqual(closed, []);
    };
    announced();
    room.hold(speaker, { said: "travel" });
    routes.delete(2); room.siteVoiceChanged(); announced();
    const offer = await room.departureOffer(2, "arrival");
    assert.equal(await room.releaseDeparture(2, offer, "arrival", aquarium), true);
    room.siteVoiceChanged(); announced();
    assert.deepEqual([...room.voicePlan(listener, new Set([2])).get(1)], [], "no new pull during the gap");
    const ticket = await room.claimVoiceTransfer(2, "arrival", aquarium, "one", 6);
    assert.equal(ticket.voice.mids.partner, 1, "the traveller also keeps the return audio");
    assert.equal(await room.finishVoiceTransfer(2, ticket.ticket), true);
    if (outcome === "timeout") t.mock.timers.tick(6001);
    else if (outcome === "unlink") { island.links.clear(); await room.siteLinkRefresh(); }
    else {
      routes.set(2, { id: 2, source: aquarium, listener: true, gen: quiet ? 0 : outcome === "replaced" ? 13 : 12, paused: outcome === "paused" });
      room.siteVoiceChanged();
    }
    if (!returns.includes(outcome)) {
      assert.deepEqual(closed, ["friend"], outcome);
      continue;
    }
    announced();
    if (outcome === "round trip") {
      room.siteBridge().beginMove(2, aquarium, casino);
      routes.delete(2); room.siteVoiceChanged(); announced();
    } else {
      // A slow return dial. Flush the source's socket close through the
      // actual directory before the destination gets a departure offer.
      const down = await harness(), floor = down.room;
      await down.join(2, "b", "emberden-aquarium");
      const returning = floor.players.get(2);
      floor.ctx.id = { name: aquarium };
      floor.aquarium = true; floor.socketHome = { deadline: () => Infinity };
      returning.voice = { ...ticket.voice, mids: {} };
      returning.seat = { ...speaker.seat, source: aquarium };
      const rooms = new Map([["island", island], [casino, room], [aquarium, floor]]);
      const binding = { getByName: name => rooms.get(name) };
      let directory = new Directory(binding, 1, [casino, aquarium]);
      floor.env = room.env = { ...room.env, SITE_ROSTER_ENABLED: "1", DESTINATION_CASINO: "1",
        ROOM: binding, ROSTER: { getByName: () => ({ changed: name => directory.invalidate(name) }) } };
      room.roster = roomRoster(room);
      floor.roster = roomRoster(floor);
      await floor.siteLinkRefresh();
      assert.deepEqual(await directory.flush(), []);
      announced();
      if (outcome === "cold directory") directory = new Directory(binding, 100000001, [casino, aquarium]);
      floor.hold(returning, { said: outcome === "disconnect" ? "socket" : "travel" });
      if (outcome === "liveness first") {
        assert.deepEqual(floor.siteVersions(), [], "a hold cannot verify a new pull");
        const versions = t.mock.method(floor, "siteVersions");
        t.mock.timers.tick(5001);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(versions.mock.callCount(), 1);
        announced();
      }
      directory.invalidate(aquarium);
      assert.deepEqual(await directory.flush(), []);
      assert.ok(!room.roster.voices().has(2));
      assert.doesNotMatch(JSON.stringify(ws.sent.filter(m => m.t === "site-roster")), /lift|routes|rx2|tx2/);
      if (outcome === "disconnect") {
        assert.deepEqual(closed, ["friend"], "a normal disconnect gets no travel hold");
        continue;
      }
      announced();
      assert.deepEqual([...room.voicePlan(listener, new Set([2])).get(1)], []);
      room.siteBridge().beginMove(2, aquarium, casino);
      announced();
    }
    speaker.held = null;
    speaker.ws = traveller; traveller.sent.length = 0;
    speaker.awaitingWelcome = true;
    speaker.voice = ticket.voice; speaker.voiceTransferred = true;
    room.players.set(2, speaker);
    room.siteBridge().finishMove(2);
    room.roster.voices().set(2, { id: 2, source: casino, listener: true, gen: quiet ? 0 : 12 });
    speaker.sent = null;
    room.sendVoicePlan(room.voicePlan());
    room.flushVoice();
    const frames = () => traveller.sent.filter(m => ["welcome", "voice", "voice-shared"].includes(m.t)).map(m => m.t);
    assert.deepEqual(frames(), []);
    room.welcome(speaker, false);
    room.siteVoiceChanged(); announced();
    assert.deepEqual(frames(), ["welcome", "voice-shared"]);
  }
});

test("regression: a paused account's links are silent both ways across Rooms, and sound outside stays public", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const island = await harness(), floor = await harness(), routes = new Map(), closed = [];
  let told = 0;
  await island.join(1, "a");
  await floor.join(2, "b");
  const rooms = new Map([["island", island.room], ["emberden-aquarium", floor.room]]);
  const p = island.room.players.get(1), q = floor.room.players.get(2);
  for (const [name, room] of rooms) {
    room.env = { ENVIRONMENT: "staging", SITE_VOICE: "1", ROOM: { getByName: key => rooms.get(key) } };
    room.ctx.id = { name };
    room.roster = { voices: () => routes, changed() { told++; } };
  }
  const share = () => {
    for (const [name, room] of rooms) for (const x of room.players.values())
      routes.set(x.id, { ...room.siteVoiceSummary(x), id: x.id, source: name });
  };
  const pulled = async (room, x, id) => (await room.siteBridge().resolve(x, new Set([id]))).size;
  const heard = async () => [[...island.room.voicePlan().get(1)], [...floor.room.voicePlan().get(2)],
    await pulled(island.room, p, 2), await pulled(floor.room, q, 1)];
  p.zone = "hq";
  q.zone = "emberden-aquarium";
  p.voice.pub = "island-publication";
  q.voice.pub = "floor-publication";
  share();
  await floor.room.siteLinkRefresh();
  await island.room.siteBridge().link(p, { t: "link", to: 2, on: true });
  await floor.room.siteBridge().link(q, { t: "link", to: 1, on: true });
  assert.deepEqual(await heard(), [[2], [1], 1, 1]);
  q.voice.mids = { open: 1 };
  floor.room.queueClose = async (_, mids) => closed.push(...mids);
  // bedroom-privacy.js sets this for a manual pause and for the automatic one inside a secured room, then replans.
  island.room.enforceStudio();
  told = 0;
  p.linksPaused = true;
  island.room.enforceStudio();
  assert.equal(told, 1, "a pause alone is news for the directory");
  assert.equal(await pulled(floor.room, q, 1), 0, "the speaker's own Room refuses before the directory has told anyone");
  assert.equal(island.room.siteVersions()[0].paused, true, "the five-second check hears of it as well");
  share();
  floor.room.siteVoiceChanged();
  assert.deepEqual(closed, ["open"]);
  assert.deepEqual(await heard(), [[], [], 0, 0]);
  assert.deepEqual(await floor.room.sitePublications(1, "island", [{ id: 2, gen: q.voice.gen }], ""), [], "nor may a paused listener ask");
  p.zone = q.zone = "outside";
  share();
  assert.deepEqual(await heard(), [[2], [1], 1, 1]);
});
