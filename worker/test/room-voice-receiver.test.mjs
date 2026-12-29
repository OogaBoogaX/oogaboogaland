// Exercise the island pull path itself with private grants and fake media. Never open a device.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import * as studio from "../src/studio-policy.js";
import { roomVoiceReceiver, receiverOffer, answerReceiver, cancelReceiverOffer } from "../src/room-voice-receiver.js";
import { wideAttachment, retireReceiver, restoreReceivers, loadVoiceJobs, saveVoiceJobs } from "../src/receiver-state.js";

const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
const context = { ...protocol, ...studio, roomVoiceReceiver, receiverOffer, answerReceiver, cancelReceiverOffer,
  wideAttachment, retireReceiver, restoreReceivers, saveVoiceJobs, loadVoiceJobs,
  ownedBody: () => true, DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }, sfuClient: env => env.SFU,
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

test("contract: a full Room can journal and restore 32 large close jobs without keeping finished references", async () => {
  const values = new Map();
  const storage = { async put(fields) {
    for (const [key, value] of Object.entries(fields)) {
      assert.ok(JSON.stringify(value).length < 128 * 1024);
      values.set(key, structuredClone(value));
    }
  }, async get(keys) { return new Map(keys.map(key => [key, values.get(key)])); } };
  const mids = Array.from({ length: 1200 }, (_, i) => String(i));
  const room = { ctx: { storage }, cleanupJobs: Array.from({ length: 32 }, (_, i) => ({
    session: "rx" + i, mids, midVersions: Object.fromEntries(mids.map(mid => [mid, 0]))
  })) };
  await saveVoiceJobs(room);
  assert.equal(values.get("voiceCleanup").slots, 32);
  const awake = { ctx: { storage } };
  assert.deepEqual(await loadVoiceJobs(awake, 32), room.cleanupJobs);
  awake.cleanupJobs = [];
  await saveVoiceJobs(awake);
  assert.deepEqual(values.get("voiceCleanup"), []);
  assert.doesNotMatch(JSON.stringify([...values]), /rx[0-9]/);
});

test("contract: a 1,000-seat venue persists only changed cleanup sessions and restores them after drain", async () => {
  const values = new Map(), writes = [];
  const storage = {
    async put(fields) {
      const entries = Object.entries(fields);
      assert.ok(entries.length <= 32);
      writes.push(entries.length);
      for (const [key, value] of entries) values.set(key, structuredClone(value));
    },
    async delete(keys) {
      assert.ok(keys.length <= 32);
      for (const key of keys) values.delete(key);
    },
    async list({ prefix, startAfter, limit }) {
      return new Map([...values.keys()].sort().filter(key => key.startsWith(prefix) && (!startAfter || key > startAfter))
        .slice(0, limit).map(key => [key, structuredClone(values.get(key))]));
    }
  };
  const { room } = fixture();
  room.ctx = { storage };
  room.capacity = 1000;
  assert.equal(room.cleanupCapacity(), 2000);
  room.cleanupJobs = Array.from({ length: 2000 }, (_, i) => ({ at: i, session: "private" + i, mids: ["1"] }));
  await room.saveCleanup();
  assert.deepEqual(values.get("voiceCleanup"), { individual: true });
  writes.length = 0;
  room.cleanupJobs[42].mids = ["1", "2"];
  await room.saveCleanup();
  assert.deepEqual(writes, [1]);
  // A stalled close consumes the entire pass. Waking must not put it
  // back in front of all the jobs we never reached.
  let now = 0;
  const tried = await protocol.cleanupPass(room.cleanupJobs, async () => {
    now = protocol.CLEANUP_BUDGET_MS;
  }, () => now);
  assert.ok(tried > 0 && tried < room.cleanupJobs.length);
  writes.length = 0;
  await room.saveCleanup();
  const back = { ctx: room.ctx, capacity: 32 };
  back.cleanupJobs = await loadVoiceJobs(back, "individual");
  assert.equal(back.cleanupJobs[0].session, "private" + tried);
  assert.deepEqual(back.cleanupJobs, room.cleanupJobs);
  assert.deepEqual(writes, [tried], "only rotated jobs need new positions");
  back.cleanupJobs.length = 0;
  await saveVoiceJobs(back);
  assert.equal(values.size, 1, "the empty manifest retains no provider references");
});

// Wake a real Room on what an earlier one left behind: its storage, its one socket and the provider.
function sleeper(stored) {
  const saved = new Map(Object.entries(stored)), closed = [], work = [], unread = new Set(), refused = new Set(), slow = { later: null };
  const sent = [];
  const ws = { readyState: 1, send(data) { sent.push(data); }, close() {}, deserializeAttachment: () => structuredClone(ws.store),
    serializeAttachment(value) { ws.store = structuredClone(value); },
    store: { id: 1, login: "a", zone: "outside", body: null, x: 0, y: 0, z: 0, yaw: 0,
      voice: { sub: "receiver", mids: {}, reopened: {}, gen: 0, wide: "opaque", wideRevision: 3 } } };
  const read = key => { if (unread.delete(key)) throw new Error("storage unavailable"); return structuredClone(saved.get(key)); };
  const storage = {
    async get(key) { return Array.isArray(key) ? new Map(key.map(k => [k, read(k)])) : read(key); },
    async put(key, value) { for (const [k, v] of typeof key === "string" ? [[key, value]] : Object.entries(key)) saved.set(k, structuredClone(v)); },
    async delete(keys) { for (const key of [keys].flat()) saved.delete(key); },
    async list({ prefix, startAfter = "", limit }) {
      return new Map([...saved.keys()].sort().filter(key => key.startsWith(prefix) && key > startAfter).slice(0, limit).map(key => [key, read(key)]));
    },
    async getAlarm() { return null; }, async setAlarm() {}
  };
  const env = { ENVIRONMENT: "staging", VOICE_WIDE: "1", SFU: {
    async getSession() { return { tracks: [] }; },
    async closeTracks(session, mids) {
      closed.push(mids);
      if (closed.length > 1) await slow.later;
      return { tracks: mids.map(mid => refused.has(mid) ? { mid, errorCode: "temporarily_unavailable" } : { mid }) };
    }
  } };
  const wake = async () => {
    let ready;
    const room = new context.Room({ id: { name: "island" }, storage, getWebSockets: () => [ws], getWebSocketAutoResponseTimestamp: () => null,
      setWebSocketAutoResponse() {}, waitUntil: task => work.push(task), blockConcurrencyWhile: fn => ready = fn() }, env);
    await ready;
    return room;
  };
  return { saved, closed, sent, unread, refused, slow, wake, settle: async () => { while (work.length) await Promise.all(work.splice(0)); } };
}

test("regression: a wake keeps every track of a wide receiver, and losing 200 speakers closes them all without a sweep", async () => {
  const mids = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [String(i), i + 2]));
  const { saved, closed, refused, slow, wake, settle } = sleeper({ "wideReceiver:opaque": { session: "receiver", mids, reopened: { 7: 2 } } });
  const room = await wake();
  assert.deepEqual(room.players.get(1).voice.mids, mids);
  assert.deepEqual(saved.get("wideReceiver:opaque"), { session: "receiver", mids, reopened: { 7: 2 } }, "a woken socket cannot replace what it has not read");
  // Tracks the provider refuses wait for the next wake. They never hold the others back.
  for (const mid of Object.keys(mids).slice(0, 70)) refused.add(mid);
  room.enforceStudio();
  await settle();
  assert.equal(closed.length, 5);
  assert.equal(new Set(closed.flat()).size, 200);
  assert.deepEqual(saved.get("wideReceiver:opaque").mids, {});
  assert.deepEqual([...room.cleanupJobs[0].mids], [...refused]);
  // A request waits for one batch alone, however slow the others are. An alarm closes every batch of a stored job too.
  refused.clear();
  room.cleanupJobs.length = closed.length = 0;
  let answer;
  slow.later = new Promise(resolve => { answer = resolve; });
  await room.queueClose("receiver", Object.keys(mids));
  assert.ok(closed.length < 3);
  answer();
  await settle();
  assert.equal(closed.length, 4);
  assert.equal(room.cleanupJobs.length, 0);
  room.cleanupJobs.push({ session: "gone", at: Date.now(), revision: 0, mids: Object.keys(mids), inspect: false, inspectUntil: 0 });
  await room.retryCleanup();
  assert.equal(closed.length, 8);
  assert.equal(room.cleanupJobs.length, 0);

  // A missing checkpoint on wake retires the receiver without a page request.
  const lost = sleeper({});
  const restored = await lost.wake();
  assert.equal(restored.players.get(1).voice.sub, null);
  assert.equal(lost.sent.filter(data => typeof data === "string" && JSON.parse(data).resetReceiver).length, 1);
});

test("regression: a cleanup record that cannot be read resets the Room before a save can drop the provider closes it holds", async () => {
  const job = i => ({ session: "gone" + i, at: Date.now() + i, revision: 0, mids: ["1"], midVersions: { 1: 0 }, inspect: false, inspectUntil: 0 });
  const rows = prefix => Object.fromEntries(Array.from({ length: 40 }, (_, i) => [prefix + String(i).padStart(prefix === "voiceRetire:" ? 2 : 0, "0"), job(i)]));
  for (const [prefix, manifest] of [["voiceRetire:", { individual: true }], ["voiceCleanup:", { slots: 40 }]]) {
    const { saved, unread, wake } = sleeper({ voiceCleanup: manifest, ...rows(prefix),
      "wideReceiver:opaque": { session: "receiver", mids: {}, reopened: {} } });
    const jobs = () => [...saved].filter(([key]) => key.startsWith("voice")), before = structuredClone(jobs());
    unread.add(prefix + "35");
    await assert.rejects(wake(), /storage unavailable/);
    assert.deepEqual(jobs(), before);
    const room = await wake();
    assert.deepEqual(Array.from(room.cleanupJobs, j => j.session), Array.from({ length: 40 }, (_, i) => "gone" + i));
  }
});

test("contract: 999 authorized publications fit one staged receiver across wake, close and retirement", async () => {
  const { room, p, pull } = fixture(), saved = new Map();
  const ids = Array.from({ length: 999 }, (_, i) => i + 2);
  let attachment, writes = 0;
  room.env.VOICE_WIDE = "1";
  room.env.VOICE_VERIFY_ROOM = "0";
  room.ctx = { waitUntil() {}, storage: {
    async put(key, value) { writes++; saved.set(key, structuredClone(value)); },
    async list() { return structuredClone(saved); }, async delete(key) { saved.delete(key); }
  } };
  room.pinTries = new Map();
  delete room.attachment;
  p.ws.serializeAttachment = value => { attachment = structuredClone(value); };
  let examined = 0;
  room.voicePlan = (listener, batch) => {
    assert.equal(listener, p);
    assert.ok(batch.size <= 64);
    examined += batch.size;
    return new Map([[1, [...batch]]]);
  };
  room.voiceSource = id => ({ session: String(id), gen: id, track: "audio" });
  room.sfu.newTracks = async (session, { tracks }) => ({
    tracks: tracks.map(t => ({ ...t, mid: t.sessionId }))
  });
  p.sent = "signature".repeat(1000);
  assert.equal((await pull(ids)).status, 409);
  for (let i = 0; i < ids.length; i += 64) assert.equal((await pull(ids.slice(i, i + 64))).status, 200);
  assert.equal(Object.keys(p.voice.mids).length, ids.length);
  assert.equal(examined, 2 * ids.length, "each batch is checked before and after provider allocation");
  assert.deepEqual(attachment.voice.mids, {});
  assert.equal(attachment.sent, null);
  room.saveAttachment(p);
  assert.equal(writes, 16);
  p.voice = attachment.voice;
  await restoreReceivers(room);
  assert.deepEqual(Object.values(p.voice.mids), ids);
  await room.voiceOperation("close", {
    headers: new Headers({ "x-player-id": "1" }), json: async () => ({ mids: ["3", "200"] })
  }, p);
  assert.equal(Object.keys(p.voice.mids).length, 997);
  p.voice = attachment.voice;
  await restoreReceivers(room);
  assert.equal(p.voice.mids["200"], undefined);
  // Revocations accumulate per-speaker generation bumps on the live receiver.
  // Both the immediate save on abandonment and a failed provider pull must fit.
  const revoked = () => Object.fromEntries(ids.slice(1).map(id => [id, 1]));
  p.voice.reopened = revoked();
  const retiring = room.clearVoiceKind(p, "sub");
  room.saveAttachment(p);
  assert.equal(Object.keys(attachment.voice.reopened || {}).length, 0);
  await retiring;
  assert.equal(saved.size, 0);
  p.voice.sub = "secondReceiver";
  p.voice.reopened = revoked();
  room.saveAttachment(p);
  room.sfu.newTracks = async () => { throw new Error("lost allocation"); };
  assert.equal((await pull([2])).status, 502);
  assert.equal(attachment.voice.sub, null);
  assert.equal(Object.keys(attachment.voice.reopened || {}).length, 0);
  assert.equal(saved.size, 0);
});

test("rule: the outside receiver must be explicitly enabled and drain reaches a quiet peer list", () => {
  const { room, p, q } = fixture(), sent = [];
  q.ws = { serializeAttachment() {} };
  room.send = (ws, msg) => { if (ws === p.ws) sent.push(msg); };
  room.env.VOICE_SUPPRESS = "1";
  room.updateVoice();
  assert.equal(sent.at(-1).suppress, true);
  room.env.VOICE_SUPPRESS = "drain";
  room.updateVoice();
  assert.equal(sent.length, 2);
  assert.equal(sent.at(-1).suppress, undefined);
  assert.deepEqual(sent[1].peers, sent[0].peers);
  room.env.VOICE_SUPPRESS = "1";
  for (const [environment, zone, passive] of [["production", "outside", false], ["staging", "outside", true],
    ["staging", "emberden", false]]) {
    room.env.ENVIRONMENT = environment;
    p.zone = zone;
    p.voice.passive = passive;
    p.sent = null;
    room.updateVoice();
    assert.equal(sent.at(-1).suppress, undefined);
  }
});

test("contract: remote outside publications must carry current movement proofs through receiver verification", async () => {
  const { room, p, q, checks } = fixture();
  room.players.delete(q.id);
  const route = { zone: "outside", at: "outside", gen: q.voice.gen };
  room.roster = { voices: () => new Map([[2, route]]) };
  const item = { id: 2, gen: route.gen, track: q.voice.track, remote: true };
  const verify = () => roomVoiceReceiver(room, p, new Map([[q.voice.pub, item]]))();
  assert.equal(await verify(), false);
  item.proof = q.roomVoice;
  assert.equal(await verify(), true);
  assert.doesNotMatch(JSON.stringify(checks), /provider/);
  route.gen++;
  assert.equal(await verify(), false);
});

test("contract: answers are single-use, specific to the live offer and revalidated after a delayed provider reply", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const outcome of ["ok", "withdrawn", "late", "timeout", "expired"]) {
    const f = fixture(), { room, p } = f;
    room.updateVoice = room.saveAttachment = () => {};
    room.voicePlan = (listener, batch) => {
      assert.equal(listener, p);
      assert.deepEqual([...batch], [2]);
      return new Map([[1, [2]]]);
    };
    const send = room.sfu.newTracks;
    room.sfu.newTracks = async (...args) => ({ ...await send(...args), requiresImmediateRenegotiation: true });
    let answers = 0;
    room.sfu.renegotiate = async (session, sdp) => {
      assert.equal(session, "providerReceiver");
      assert.equal(sdp, "private answer");
      answers++;
      if (outcome === "late") room.voicePlan = () => new Map();
      if (outcome === "expired") {
        room.socketHome = {};
        p.seat = { until: Date.now() };
      }
    };
    const answer = offer => room.voiceOperation("renegotiate", {
      headers: new Headers({ "x-player-id": "1" }), json: async () => ({ offer, sdp: "private answer" })
    }, p);
    const { offer } = await (await f.pull()).json();
    assert.ok(offer);
    assert.equal(p.voice.answerPending, true);
    assert.equal((await f.pull()).status, 409);
    assert.equal((await answer("another receiver")).status, 409);
    if (outcome === "withdrawn") room.voicePlan = () => new Map();
    if (outcome === "timeout") t.mock.timers.tick(15001);
    const reply = await answer(offer);
    assert.equal(reply.status, outcome === "ok" ? 200 : outcome === "timeout" ? 400 : 409);
    assert.equal(answers, ["ok", "late", "expired"].includes(outcome) ? 1 : 0);
    assert.equal(p.receiverOffer, null);
    if (outcome === "ok") assert.equal(p.voice.answerPending, false);
    assert.equal(f.closed.length, outcome === "ok" ? 0 : 1);
    assert.ok((await answer(offer)).status >= 400);
    assert.doesNotMatch(await reply.text(), /private answer|providerReceiver|movement/);
  }
});

test("regression: speakers who leave or publish again during an answer end only their own tracks once each close is confirmed", async () => {
  for (const [when, confirmed] of [["before", true], ["during", true], ["before", false], ["during", false],
    ["crossed", true], ["expired", false], ["strict", false]]) {
    const { room, p, pull } = fixture(), order = [], heard = new Set([2, 3, 4]);
    for (const id of [3, 4]) room.players.set(id, { id, voice: { pub: "leaver" + id, track: "providerTrack", gen: id } });
    let lists = 0;
    Object.assign(room, { env: { ENVIRONMENT: "staging", VOICE_WIDE: "1" }, cleanupJobs: [], updateVoice() { lists++; },
      voicePlan: () => new Map([[1, [...heard]]]),
      sfu: {
        newTracks: async (session, { tracks }) => ({ tracks: tracks.map((t, i) => ({ ...t, mid: "m" + i })),
          sessionDescription: "offer", requiresImmediateRenegotiation: true }),
        async renegotiate() { order.push("answer"); if (when === "during") heard.delete(3); },
        async closeTracks(session, mids) {
          if (!confirmed) throw new Error("no reply");
          order.push("close " + mids);
          // Someone already heard walks away at the same moment. The Room closes that track on its own.
          if (when === "crossed" && order.length === 1) room.queueClose(session, ["m9"]);
          room.players.get(4).voice.gen = 5; // Another one publishes again meanwhile.
          return { tracks: mids.map(mid => ({ mid })) };
        }
      } });
    delete room.queueClose;
    const { offer } = await (await pull([2, 3, 4])).json();
    if (when !== "during") heard.delete(3);
    // Expiry takes a job out of the queue without the provider ever confirming the close.
    if (when === "expired") room.cleanupJobs.push({ session: p.voice.sub, at: 0, mids: ["m1"] });
    if (when === "strict") { room.env.VOICE_VERIFY_ROOM = "1"; p.zone = "arcade"; }
    const reply = await room.voiceOperation("renegotiate", { headers: new Headers({ "x-player-id": "1" }),
      json: async () => ({ offer, sdp: "answer" }) }, p);
    assert.equal(reply.status, confirmed ? 200 : 409, when);
    assert.equal(p.voice.sub, confirmed ? "providerReceiver" : null);
    assert.deepEqual({ ...p.voice.mids }, confirmed ? { m0: 2 } : {});
    // No answer may start a track that is still open.
    const closes = !confirmed ? [] : when === "crossed" ? ["close m1", "close m9", "close m2"] : ["close m1", "close m2"];
    assert.deepEqual(order, when === "during" ? ["answer", ...closes] : confirmed ? [...closes, "answer"] : []);
    // The page hears that 3 would be new if the same publication came back. 4 already is.
    if (confirmed) assert.deepEqual({ ...p.voice.reopened }, { 3: 1 });
    if (confirmed) assert.ok(lists);
  }
});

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

test("regression: an equivalent movement lease may renew while the provider allocates a track", async () => {
  const f = fixture(), send = f.room.sfu.newTracks;
  f.room.sfu.newTracks = async (...args) => {
    for (const p of [f.p, f.q])
      p.roomVoice = { ...p.roomVoice, key: { ...p.roomVoice.key }, serial: 2, expiresAt: Date.now() + 10000 };
    return send(...args);
  };
  assert.equal((await f.pull()).status, 200);
  assert.equal(f.checks.length, 2);
  assert.deepEqual(f.closed, []);
});

test("regression: a remote proof that ends during a provider call leaves the decision with the authority", async () => {
  for (const [stage, outcome] of [["pull", "renewed"], ["pull", "lost"], ["answer", "renewed"], ["answer", "moved"], ["answer", "lost"]]) {
    const { room, p, q, closed, pull } = fixture(), proofs = [], send = room.sfu.newTracks;
    room.players.delete(2);
    room.roster = { voices: () => new Map([[2, { zone: "outside", at: "outside", gen: 123 }]]) };
    room.voiceSource = () => ({ gen: 123, remote: true });
    room.updateVoice = room.saveAttachment = () => {};
    room.siteBridge = () => ({ allocated() {}, turnedAway: () => false, async resolve() {
      proofs.push({ ...q.roomVoice });
      return new Map([[2, { id: 2, gen: 123, session: "providerPublisher", track: "providerTrack", proof: proofs.at(-1) }]]);
    } });
    room.env.VOICE_RECEIVER.command = async ({ sources: [{ key }] }) => key.generation === q.roomVoice.key.generation
      ? { ok: true, expiresAt: q.roomVoice.expiresAt } : { ok: false };
    const pass = () => {
      if (outcome === "moved") q.roomVoice = { ...q.roomVoice, key: { ...q.roomVoice.key, owner: 3, generation: q.roomVoice.key.generation + 1 } };
      if (outcome === "lost") q.roomVoice = { ...q.roomVoice, expiresAt: Date.now() };
      for (const proof of proofs) proof.expiresAt = Date.now();
    };
    room.sfu.newTracks = async (...args) => {
      if (stage === "pull") pass();
      return { ...await send(...args), requiresImmediateRenegotiation: true };
    };
    room.sfu.renegotiate = async () => pass();
    let reply = await pull();
    if (stage === "answer") {
      const { offer } = await reply.json();
      pass();
      reply = await room.voiceOperation("renegotiate", { headers: new Headers({ "x-player-id": "1" }),
        json: async () => ({ offer, sdp: "private answer" }) }, p);
    }
    assert.equal(reply.status, outcome === "lost" ? 409 : 200, stage + " " + outcome);
    assert.equal(closed.length, outcome === "lost" ? 1 : 0);
  }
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
