// In-process public transfer with a fake lease and two private Room bindings.
// No SFU, microphone, browser networking or real account data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as transfer from "../src/voice-transfer.js";
import { siteVoice } from "../src/site-voice.js";

function pair() {
  const rooms = new Map(), retired = [], tasks = [], linked = [2];
  const source = "emberden-casino", target = "emberden-aquarium";
  function host(name, revision) {
    const values = new Map(), p = { id: 1, ws: {}, voice: {}, nextArrival: "arrival",
      seat: { source: name, key: "private", revision, until: Date.now() + 30000 } };
    const room = {
      env: { ENVIRONMENT: "staging", VOICE_TRANSFER: "1", SITE_VOICE: "1", MOVEMENT_HOST: "partitioned",
        DESTINATION_ADMISSION: "1", ROOM: { getByName: key => rooms.get(key) } },
      ctx: { id: { name }, storage: {
        async put(key, v) { values.set(key, structuredClone(v)); },
        async delete(key) { values.delete(key); }, async list() { return new Map(values); }
      } },
      players: new Map([[1, p]]), socketHome: {}, capacity: 32, sfu: {},
      links: new Map([[1, new Set([2])], [2, new Set([1])]]),
      onChatStage: () => false, siteBridge: () => ({ allocated() {}, prepareTransfer: () => true }), scheduleAlarm() {},
      roster: { voices: () => new Map([[1, { source: name }], [2, { source, gen: 4 }]]) },
      voiceSource: () => ({ gen: 4 }), siteVersions: () => [{ id: 2, gen: 4 }],
      async queueClose(session, mids, inspect) { retired.push([session, mids, !!inspect]); },
      background(promise) { tasks.push(promise); }, saveAttachment() {},
      claimVoiceTransfer: (...args) => transfer.claimTransfer(room, ...args),
      finishVoiceTransfer: (...args) => transfer.finishTransfer(room, ...args)
    };
    rooms.set(name, room);
    return { room, p, values };
  }
  rooms.set("island", { linkViewOf: () => ({ linked }) });
  const a = host(source, 8), b = host(target, 9);
  a.p.voice = { pub: "tx", sub: "rx", gen: 7, pubMid: "out", track: "mic", carry: true,
    mids: { friend: 2, floor: 3 }, reopened: { 2: 1 } };
  a.p.muted = true;
  const reserve = () => transfer.reserveTransfer(a.room, a.p, "arrival", target);
  const accept = () => transfer.acceptTransfer(b.room, b.p, "arrival", source);
  return { a, b, linked, reserve, accept, retired, tasks };
}

test("contract: only the next committed seat receives the existing sessions and a verified friend's MID", async () => {
  const f = pair();
  f.reserve();
  assert.equal(f.a.p.voice.pub, null);
  assert.deepEqual([...f.a.values.values()], [{ pub: "tx", sub: "rx" }]);
  for (const field of ["revision", "key"]) {
    const seat = f.b.p.seat, prior = seat[field];
    seat[field] = field === "key" ? "wrong" : 8;
    await f.accept();
    seat[field] = prior;
    assert.equal(f.b.p.voice.sub, undefined);
  }
  await f.accept();
  assert.equal(f.b.p.voice.pub, "tx");
  assert.equal(f.b.p.voice.sub, "rx");
  assert.equal(f.b.p.voice.gen, 7);
  assert.deepEqual(f.b.p.voice.mids, { friend: 2 });
  assert.equal(f.b.p.muted, true);
  assert.deepEqual(f.retired, [["rx", ["floor"], false]]);
  assert.equal(f.a.values.size + f.b.values.size, 0);
  assert.equal(f.a.room.voiceTransfers.size, 0);
  assert.equal(await f.a.room.claimVoiceTransfer(1, "arrival", "emberden-aquarium", "private", 9), null);
});

test("rule: stale consent, publisher replacement, stage takeover and lost confirmations fail closed", async () => {
  for (const reason of ["consent", "publisher", "moved", "listener paused", "speaker paused", "late pause", "stage", "ack"]) {
    const f = pair();
    f.reserve();
    if (reason === "consent") f.linked.length = 0;
    if (reason === "listener paused") f.b.p.linksPaused = true;
    if (reason === "speaker paused") f.a.room.siteVersions = () => [{ id: 2, gen: 4, paused: true }];
    if (reason === "publisher") f.a.room.siteVersions = () => [{ id: 2, gen: 5 }];
    if (reason === "moved") f.b.room.roster.voices = () => new Map([
      [1, { source: f.b.room.ctx.id.name }], [2, { source: f.b.room.ctx.id.name, gen: 4 }]
    ]);
    if (reason === "late pause") f.a.room.siteVersions = () => { f.b.p.linksPaused = true; return [{ id: 2, gen: 4 }]; };
    if (reason === "stage") f.a.room.siteVersions = () => { f.b.p.call = true; return [{ id: 2, gen: 4 }]; };
    if (reason === "ack") {
      const finish = f.a.room.finishVoiceTransfer;
      f.a.room.finishVoiceTransfer = async (...args) => { await finish(...args); throw Error("lost"); };
    }
    await f.accept();
    assert.equal(f.b.p.voice.sub, undefined);
    assert.equal(f.a.values.size + f.b.values.size, 0);
    assert.deepEqual(f.retired.slice(1), [["tx", [], true], ["rx", [], true]]);
  }
});

test("regression: the first linked listener in an empty aquarium waits for its own route and the link snapshot", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const outcome of ["live", "paused", "missing", "only speaker", "unlinked", "one-way"]) {
    const f = pair(), { room, p } = f.b, routes = new Map();
    const unlinked = outcome === "unlinked" || outcome === "one-way";
    if (outcome === "only speaker" || unlinked) {
      room.aquarium = true;
      f.a.p.voice.mids = {};
      if (outcome === "unlinked") room.links.clear();
      if (outcome === "one-way") room.links.delete(2);
    }
    const island = room.env.ROOM.getByName("island");
    island.linkRevision = () => 1;
    let requested = false;
    room.roster = { voices: () => routes, changed() { requested = true; } };
    room.enforceStudio = () => {};
    room.refreshLinks = async () => {};
    const bridge = siteVoice(room);
    room.siteBridge = () => bridge;
    f.reserve();
    const arriving = f.accept();
    await new Promise(resolve => setImmediate(resolve));
    if (unlinked) {
      assert.equal(requested, false, "no mutual link should delay admission for a roster refresh");
      assert.equal(p.voice.pub, "tx");
      await arriving;
      continue;
    }
    assert.ok(requested);
    assert.equal(p.voice.sub, undefined);
    if (outcome === "missing") t.mock.timers.tick(1201);
    else {
      routes.set(1, { source: room.ctx.id.name });
      routes.set(2, { id: 2, source: f.a.room.ctx.id.name, listener: true, gen: outcome === "only speaker" ? 0 : 4 });
      if (outcome === "paused") p.linksPaused = true;
      bridge.changed();
    }
    await arriving;
    if (outcome === "only speaker") {
      assert.equal(p.voice.pub, "tx");
      assert.equal(bridge.listeners(p), 1);
      assert.equal(f.a.values.size + f.b.values.size, 0);
      continue;
    }
    assert.equal(p.voice.sub, outcome === "live" ? "rx" : undefined);
    assert.equal(f.a.values.size + f.b.values.size, 0);
    if (outcome !== "live") assert.deepEqual(f.retired.slice(1), [["tx", [], true], ["rx", [], true]]);
  }
});

test("rule: pending signalling cannot move, and expiry or cold drain retires both orphan references", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = pair();
  f.a.p.voiceBusy = 1;
  f.reserve();
  assert.equal(f.a.values.size, 0);
  f.a.p.voiceBusy = 0;
  f.reserve();
  t.mock.timers.tick(6001);
  await Promise.all(f.tasks);
  assert.equal(f.a.values.size, 0);
  assert.equal(f.retired.length, 3);
  const cold = pair();
  cold.reserve();
  cold.a.room.env.VOICE_TRANSFER = "drain";
  await transfer.recoverTransfers(cold.a.room);
  assert.equal(cold.a.values.size, 0);
  assert.equal(cold.retired.length, 3);
});

test("contract: the browser silences floor tracks synchronously and keeps connected links without reacquiring a microphone", () => {
  const code = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const start = code.indexOf("  let crossingTimer ="), end = code.indexOf("  // Whom the room wants heard", start);
  const context = { BL: { net: { state: { voiceTransfer: true, room: "live" } } }, stats: { enabled: true, publishing: true }, requests: new Set(),
    passive: false, recover: false, subPc: { connectionState: "connected" }, pubPc: { connectionState: "connected" },
    desired: [2, 3], listenerCount: 2, wantedGen: new Map([[2, 4], [3, 1]]),
    subs: new Map([[2, { mid: "friend", gen: 4, on: true }], [3, { mid: "floor", gen: 1, on: true }]]),
    up: () => true, passiveOpening: false, gate() {}, hear: (s, on) => { s.on = on; },
    restart: () => assert.fail("unexpected peer restart"), window: { setTimeout: () => 1, clearTimeout() {} } };
  runInNewContext(code.slice(start, end) + "\nObject.assign(globalThis,{crossing,resumed})", context);
  assert.ok(context.crossing(new Set([2])));
  assert.equal(context.subs.get(3).on, false);
  assert.equal(context.subs.get(2).on, true);
  context.resumed(["friend"], true);
  assert.equal(context.subs.get(2).gen, 4);
  assert.ok(context.crossing(new Set([2])));
  context.resumed([], true);
  assert.equal(context.subs.get(2).on, false, "the destination did not retain this link");
  assert.equal(context.subs.get(2).gen, null);
  context.BL.bedroomSession = { paused: id => id === 2 };
  context.subs.get(2).on = true;
  assert.ok(context.crossing(new Set([2])));
  assert.equal(context.subs.get(2).on, false, "a paused partner is silent throughout admission");
  assert.equal(context.desired.length, 0);
  assert.equal(context.wantedGen.size, 0);
  context.resumed();
  let restart = false;
  context.restart = welcomed => { restart = welcomed; };
  assert.ok(context.crossing(new Set()));
  context.resumed([], false);
  assert.equal(restart, true, "a transferred receiver alone cannot stand in for a live microphone");
  context.subPc.connectionState = "new";
  restart = false;
  context.resumed([], true);
  assert.equal(restart, true, "a receiver with subscriptions cannot be idle");
  context.subs.clear();
  context.pubPc.connectionState = "disconnected";
  restart = false;
  context.resumed([], true);
  assert.equal(restart, true, "an idle receiver cannot excuse a disconnected microphone");
  // Voice turned off between the two Rooms: the one arrived in still holds the carried microphone.
  const asked = [];
  Object.assign(context, { up: () => false, subPc: null, pubPc: null, recover: null, cleanup: null, api: async op => { asked.push(op); } });
  context.stats.enabled = context.stats.publishing = false;
  context.resumed([], true, true);
  assert.deepEqual(asked, ["leave"]);
  context.resumed(null, null, false);
  context.stats.joining = true;
  context.resumed(null, null, true);
  assert.deepEqual(asked, ["leave"], "neither a page already out of voice nor one joining");
});
