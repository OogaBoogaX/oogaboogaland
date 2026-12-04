// The Lecture Hall's screen share (room-share.js, #719): the real Room on a mocked Durable Object host, as
// reconnect-hold.test.mjs drives it, with a fake SFU that records every call. Who may present, one presenter a room,
// viewers pulled only by the Room's own reference, a moderator's stop, and every way a share ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import { sha256Hex } from "../src/crypto.js";
import { getPlayer } from "../src/db.js";
import { sfuClient } from "../src/sfu.js";
import { deliverHighscores } from "../src/highscore-store.js";
import * as studio from "../src/studio-policy.js";

const HALL = "sphere-1";
const ENV = { LECTURE_PRESENTER_IDS: "4,6", LECTURE_MODERATOR_IDS: "7" };

const host = () => {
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
  class Response {
    constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.webSocket = init.webSocket; }
    async json() { return JSON.parse(this.body); }
  }
  const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
    .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
  const context = {
    ...protocol, ...studio, deliverHighscores, sfuClient, sha256Hex, getPlayer, CAST_ROWS: [],
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketPair, Response, WebSocketRequestResponsePair: class {}, URL, crypto, Date, Map, Set, console,
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout: (id) => { timers.delete(id); },
  };
  runInNewContext(source, context);
  let restoring;
  const ctx = {
    setWebSocketAutoResponse() {}, blockConcurrencyWhile: (fn) => (restoring = fn()), acceptWebSocket: (ws) => accepted.push(ws),
    getWebSockets: () => accepted.filter((ws) => !ws.closed), getWebSocketAutoResponseTimestamp: () => null,
    storage: { get: async () => undefined, put: async () => {}, delete: async () => {}, getAlarm: async () => 0, setAlarm: async () => {} },
  };
  // Every SFU call, in order; sessions are numbered as they are made.
  const calls = [];
  let sessions = 0;
  const sfu = {
    newSession: async () => { calls.push(["new"]); return { sessionId: `s${++sessions}` }; },
    newTracks: async (session, body) => {
      calls.push(["tracks", session, body]);
      return { tracks: body.tracks.map((t, i) => ({ mid: t.mid || String(i), trackName: t.trackName, sessionId: t.sessionId })),
        sessionDescription: { type: body.sessionDescription ? "answer" : "offer", sdp: "sdp" }, requiresImmediateRenegotiation: !body.sessionDescription };
    },
    renegotiate: async (session) => { calls.push(["renegotiate", session]); return {}; },
    closeTracks: async (session, mids) => { calls.push(["close", session, mids]); return { tracks: mids.map((mid) => ({ mid })) }; },
    getSession: async (session) => { calls.push(["get", session]); return { tracks: [] }; },
  };
  const room = (env = ENV) => {
    const r = new context.Room(ctx, env), ready = restoring;
    r.sfu = sfu;
    for (const name of ["fetch", "alarm"]) {
      const handle = r[name];
      r[name] = async function (...args) { await ready; return handle.apply(this, args); };
    }
    return r;
  };
  const join = async (r, id, zone = "outside") => {
    const before = accepted.length, login = `player-${id}`;
    await r.fetch({ url: "https://island.invalid/room",
      headers: new Headers({ upgrade: "websocket", "x-player-id": String(id), "x-player-login": login, "x-player-display": login, "x-player-contributor": "1" }) });
    const ws = accepted[before];
    ws.id = id;
    if (zone !== "outside") await r.webSocketMessage(ws, JSON.stringify({ t: "zone", name: zone }));
    return ws;
  };
  const tokenOf = (ws) => ws.sent.find((m) => m.t === "welcome").connectionToken;
  const op = async (r, ws, name, body = {}) => {
    const res = await r.fetch(new Request(`https://island.invalid/voice/share-${name}`, { method: "POST",
      headers: { "content-type": "application/json", "x-player-id": String(ws.id), "x-room-token": tokenOf(ws) }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve)); };
  return { room, join, op, calls, settle, accepted };
};
const shares = (ws) => ws.sent.filter((m) => m.t === "share");
const last = (ws) => shares(ws).at(-1);
// A presenter's whole way to live: a session, the offer for its tracks, then live once its connection is up.
const present = async (h, r, ws, audio = true) => {
  assert.equal((await h.op(r, ws, "start")).status, 200);
  const pub = await h.op(r, ws, "publish", { sdp: "offer", video: "0", ...(audio ? { audio: "1" } : {}) });
  assert.equal(pub.status, 200);
  assert.equal(pub.body.sessionDescription.type, "answer");
  const live = await h.op(r, ws, "live");
  assert.equal(live.status, 200);
  return live.body.gen;
};

test("only a listed account standing in the Lecture Hall may present, and the whole room hears it go live", async () => {
  const h = host(), r = h.room();
  const outsider = await h.join(r, 4), stranger = await h.join(r, 5, HALL), viewer = await h.join(r, 9, HALL);
  assert.equal(last(viewer).id, 0, "arriving in the hall says nobody presents");
  assert.deepEqual(last(viewer).may, { present: false, moderate: false });
  assert.equal((await h.op(r, stranger, "start")).status, 403, "not on LECTURE_PRESENTER_IDS");
  assert.equal((await h.op(r, outsider, "start")).status, 403, "listed, but not in the hall");
  assert.equal(shares(outsider).length, 0, "nobody outside a share room hears of shares");
  const presenter = await h.join(r, 6, HALL);
  assert.equal(last(presenter).may.present, true);
  const gen = await present(h, r, presenter);
  const tracks = h.calls.find((c) => c[0] === "tracks")[2].tracks;
  assert.deepEqual(tracks.map((t) => [t.location, t.trackName]), [["local", "screen"], ["local", "screen-audio"]]);
  for (const ws of [stranger, viewer, presenter]) assert.deepEqual({ ...last(ws), may: undefined }, { t: "share", id: 6, name: "player-6", gen, audio: true, may: undefined });
  assert.equal(shares(outsider).length, 0);
});

test("one presenter at a time: a second listed presenter is refused until the first stops", async () => {
  const h = host(), r = h.room();
  const a = await h.join(r, 4, HALL), b = await h.join(r, 6, HALL);
  await present(h, r, a);
  const refused = await h.op(r, b, "start");
  assert.equal(refused.status, 409);
  assert.equal(refused.body.busy, true);
  assert.equal((await h.op(r, a, "stop")).status, 200);
  assert.equal(last(b).id, 0);
  assert.equal(last(b).ended, "stopped");
  await present(h, r, b, false);
  assert.equal(last(a).id, 6);
  assert.equal(last(a).audio, false);
});

test("a viewer is pulled the hall's presenter by the Room's own reference, and nobody outside the hall can pull it", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL), outside = await h.join(r, 10);
  const gen = await present(h, r, presenter);
  const publishing = h.calls.find((c) => c[0] === "tracks")[1];
  assert.equal((await h.op(r, outside, "view", { gen })).status, 403);
  assert.equal((await h.op(r, viewer, "view", { gen: gen - 1 })).body.gone, true, "an older share is never pulled");
  const view = await h.op(r, viewer, "view", { gen });
  assert.equal(view.status, 200);
  assert.deepEqual(view.body.tracks.map((t) => t.kind), ["video", "audio"]);
  assert.equal(view.body.requiresImmediateRenegotiation, true);
  const pull = h.calls.filter((c) => c[0] === "tracks").at(-1);
  assert.deepEqual(pull[2].tracks.map((t) => [t.location, t.sessionId, t.trackName]), [["remote", publishing, "screen"], ["remote", publishing, "screen-audio"]]);
  assert.notEqual(pull[1], publishing, "the viewer's own receive session");
  assert.equal((await h.op(r, viewer, "answer", { sdp: "answer" })).status, 200);
  assert.deepEqual(h.calls.at(-1), ["renegotiate", pull[1]]);
  assert.equal((await h.op(r, presenter, "view", { gen })).status, 409, "the presenter does not pull their own share");
});

test("walking out of the hall ends a presenter's share and a viewer's pull, each closed at the SFU", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL), other = await h.join(r, 11, HALL);
  const gen = await present(h, r, presenter);
  await h.op(r, viewer, "view", { gen });
  await h.op(r, other, "view", { gen });
  const otherSession = r.players.get(11).shareSub.session;
  await r.webSocketMessage(other, JSON.stringify({ t: "zone", name: "outside" }));
  await h.settle();
  assert.equal(r.players.get(11).shareSub, null);
  assert.ok(h.calls.some((c) => c[0] === "close" && c[1] === otherSession), "the viewer who left is closed");
  const pub = r.players.get(4).share.session, sub = r.players.get(9).shareSub.session;
  await r.webSocketMessage(presenter, JSON.stringify({ t: "zone", name: "sphere-2" }));
  await h.settle();
  assert.equal(r.players.get(4).share, null);
  assert.equal(r.players.get(9).shareSub, null, "viewers' pulls of it close with it");
  assert.equal(last(viewer).id, 0);
  assert.equal(last(viewer).ended, "left");
  for (const s of [pub, sub]) assert.ok(h.calls.some((c) => c[0] === "close" && c[1] === s), s);
});

test("a moderator in the hall stops anyone's share; nobody else may stop someone else's", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL), moderatorAway = await h.join(r, 7);
  await present(h, r, presenter);
  assert.equal((await h.op(r, viewer, "stop", { id: 4 })).status, 403);
  assert.equal((await h.op(r, moderatorAway, "stop", { id: 4 })).status, 403, "a moderator stops a share from inside its room");
  assert.equal(last(viewer).id, 4);
  await r.webSocketMessage(moderatorAway, JSON.stringify({ t: "zone", name: HALL }));
  assert.equal(last(moderatorAway).may.moderate, true);
  assert.equal((await h.op(r, moderatorAway, "stop", { id: 4 })).status, 200);
  assert.equal(last(viewer).id, 0);
  assert.equal(last(presenter).ended, "moderator");
});

test("a lost connection or leaving the island ends the share", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL);
  await present(h, r, presenter);
  presenter.closed = { code: 1006, reason: "" };
  r.webSocketClose(presenter, 1006, "", false);
  assert.ok(r.players.get(4).held, "held for its page");
  assert.equal(r.players.get(4).share, null);
  assert.equal(last(viewer).ended, "disconnected");
  const again = await h.join(r, 6, HALL);
  await present(h, r, again);
  r.evict(r.players.get(6), "revoked");
  assert.equal(last(viewer).id, 0);
  assert.equal(last(viewer).ended, "revoked");
});

test("after a deploy takes the presenter off the list, the woken room ends the share", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL);
  const gen = await present(h, r, presenter);
  await h.op(r, viewer, "view", { gen });
  assert.ok(presenter.store.share.live, "the share rides the attachment through a hibernation");
  const woken = h.room(ENV);
  await woken.fetch({ url: "https://island.invalid/none", headers: new Headers() }).catch(() => {});
  assert.equal(woken.players.get(4).share.gen, gen, "still listed: the share stands");
  assert.equal(woken.players.get(9).shareSub.gen, gen);
  const revoked = h.room({ LECTURE_MODERATOR_IDS: "7" });
  await revoked.fetch({ url: "https://island.invalid/none", headers: new Headers() }).catch(() => {});
  assert.equal(revoked.players.get(4).share, null);
  assert.equal(revoked.players.get(9).shareSub, null);
  assert.equal(last(viewer).ended, "revoked");
});

test("without an SFU there is no screen share", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL);
  r.sfu = null;
  assert.equal((await h.op(r, presenter, "start")).status, 503);
  assert.equal(r.players.get(4).share || null, null);
});

test("regression: two presenters pressing Present at once cannot both take the hall", async () => {
  const h = host(), r = h.room();
  const a = await h.join(r, 4, HALL), b = await h.join(r, 6, HALL);
  const [first, second] = await Promise.all([h.op(r, a, "start"), h.op(r, b, "start")]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const winner = first.status === 200 ? a : b, loser = winner === a ? b : a;
  assert.equal((await h.op(r, winner, "publish", { sdp: "offer", video: "0" })).status, 200);
  assert.equal((await h.op(r, winner, "live")).status, 200);
  assert.equal((await h.op(r, loser, "live")).status, 400, "the loser holds no slot to go live with");
  assert.equal([...r.players.values()].filter((p) => p.share).length, 1);
});

test("a moderator sees a share on its way and can stop it; the presenter it stopped waits a minute", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), moderator = await h.join(r, 7, HALL), viewer = await h.join(r, 9, HALL);
  assert.equal((await h.op(r, presenter, "start")).status, 200);
  assert.equal(last(moderator).pending, 4, "a moderator hears the claim before it is live");
  assert.equal(last(viewer).pending, undefined, "nobody else does");
  assert.equal((await h.op(r, moderator, "stop", { id: 4 })).status, 200);
  assert.equal(r.players.get(4).share, null);
  assert.equal(last(moderator).pending, undefined);
  const again = await h.op(r, presenter, "start");
  assert.equal(again.status, 429);
  assert.equal(again.body.held, true);
  r.shareHolds.set(`${HALL}:4`, Date.now() - 1);
  assert.equal((await h.op(r, presenter, "start")).status, 200, "after the hold");
});

test("a claim whose SFU session never came frees the hall", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), other = await h.join(r, 6, HALL);
  const ok = r.sfu.newSession;
  r.sfu.newSession = async () => { throw Object.assign(new Error("no answer"), { status: 0 }); };
  assert.equal((await h.op(r, presenter, "start")).status, 502);
  r.sfu.newSession = ok;
  assert.equal(r.players.get(4).share, null);
  assert.equal((await h.op(r, other, "start")).status, 200);
});

test("a player's attachment with voice, a share and a pull at their largest stays inside the 2,048 bytes a socket may carry", async () => {
  const h = host(), r = h.room();
  const presenter = await h.join(r, 4, HALL), viewer = await h.join(r, 9, HALL);
  const gen = await present(h, r, presenter);
  await h.op(r, viewer, "view", { gen });
  const mids = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`mid-${i}-${"x".repeat(26)}`, 1000000 + i]));
  for (const id of [4, 9]) {
    const p = r.players.get(id);
    p.voice = { pub: "p".repeat(32), sub: "s".repeat(32), track: "voice", pending: null, gen: Date.now(), mids, pubMid: "m".repeat(32) };
    p.login = p.display = "x".repeat(39);
    if (p.share) Object.assign(p.share, { session: "s".repeat(32), mids: ["v".repeat(32), "a".repeat(32)] });
    if (p.shareSub) Object.assign(p.shareSub, { session: "s".repeat(32), mids: ["v".repeat(32), "a".repeat(32)] });
    r.saveAttachment(p);
    const bytes = new TextEncoder().encode(JSON.stringify(r.players.get(id).ws.store)).length;
    assert.ok(bytes < 2048, `${id}: ${bytes} bytes`);
  }
});
