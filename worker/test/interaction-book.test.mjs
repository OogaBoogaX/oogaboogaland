// Run the single writer against real SQLite, with two movement owners and a shared server step.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { InteractionBook, PLAY_BODY } from "../src/interaction-book.js";
import { interactionService } from "../src/interaction-service.js";
import { actionBatch, recoverInteractions, interactionMessage } from "../src/interaction-recovery.js";
import { routeDuel, duelPose, duelDelivery, rememberDuelPose, admitDuelShot, admitDuelSwing } from "../src/outside-duels.js";
import { masonry } from "../src/duel-terrain.gen.js";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const { parseClientMessage, BLEND } = await import("../src/protocol.js");
const { DatabaseSync } = await import("node:sqlite");

function fixture() {
  const db = new DatabaseSync(":memory:");
  const storage = {
    sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { toArray: () => rows };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const answer = fn(); db.exec("commit"); return answer; }
      catch (err) { db.exec("rollback"); throw err; }
    }
  };
  const member = id => ({ id, owner: id, generation: 1, session: "test-connection-" + id, body: "fixture-" + id,
    action: 0, state: "active", awaiting: false, zone: "outside", expiresAt: 60000 });
  const a = member(1), b = member(2), people = new Map([[1, a], [2, b]]);
  const pose = p => ({ ...p, x: p.id, y: 0, z: 0 });
  const frame = { step: 7, at: 10000, actors: new Map([[1, pose(a)], [2, pose(b)]]), clear: () => true,
    props: new Map([[0, { version: 0, x: 1, y: 0, z: 0 }], [1, { version: 0, x: 2, y: 0, z: 0 }]]) };
  let book = new InteractionBook(storage);
  const grab = p => ({ ...p, action: 1, op: "grab", slot: 0, version: 0, step: frame.step });
  return { a, b, db, storage, people, frame, grab, wake() { book = new InteractionBook(storage); },
    read: (now = frame.at) => book.prop(0, now), retire: p => book.retire(p.id, p.session),
    send: (q, now = frame.at) => book.command(q, id => people.get(id), frame, now) };
}

test("contract: one mixed-owner pass resumes a whole home's 64 seats and retries a failed batch without stale deliveries", async t => {
  const { storage, people, a } = fixture();
  t.mock.method(Date, "now", () => 10000);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", MOVEMENT_OWNERS: {}, INTERACTION_PILOT: "1" };
  const service = interactionService(storage, { storage, current: id => people.get(id) }, env);
  const calls = [], jobs = [], players = new Map();
  for (let id = 1; id <= 64; id++) {
    const member = { ...a, id, action: id * 7, owner: id % 3 + 1, session: "test-connection-" + id };
    people.set(id, member);
    players.set(id, { ...member, ws: [] });
  }
  let fail = false;
  env.MOVEMENT_CONTROL = { async command(q) {
    calls.push(q);
    const reply = service.command(q);
    if (fail) throw new Error("lost batch");
    return reply;
  } };
  const room = { env, players, motion: { assignment: p => p }, background(job) { jobs.push(job); },
    send(ws, msg) { ws.push(msg); } };
  const pass = async change => {
    actionBatch(room, true);
    for (const p of players.values()) {
      recoverInteractions(room, p, p);
      await Promise.resolve();
      recoverInteractions(room, p, p);
    }
    assert.equal(jobs.length, 0);
    actionBatch(room, false);
    assert.equal(jobs.length, 1);
    change?.();
    await jobs.shift();
  };
  const first = players.get(1), second = players.get(2);
  people.get(1).generation++;
  await pass(() => { second.ws = []; });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].mode, "resumeBatch");
  assert.equal(calls[0].assignments.length, 64);
  assert.equal(first.ws.length + second.ws.length, 0);
  assert.equal(players.get(3).ws[0].state.action, 21);
  first.generation++;
  fail = true;
  const previous = players.get(3).actionRecovery;
  await pass();
  assert.equal(players.get(3).actionRecovery, previous);
  fail = false;
  await pass();
  assert.equal(calls.length, 3);
  const batches = new Set();
  for (const p of players.values()) {
    const last = p.ws.at(-1);
    assert.equal(last.state.action, p.action);
    assert.doesNotMatch(JSON.stringify(last), /session|generation|test-connection/);
    batches.add(last.batch);
  }
  assert.equal(batches.size, 64);
  const request = calls.at(-1);
  assert.equal(service.command({ ...request, assignments: [...request.assignments, first] }).code, "batch");
  const invalid = service.command({ ...request, assignments: [null, { ...first, session: second.session }, second] });
  assert.deepEqual(invalid.states.map(r => r.state.code || r.id), ["identity", "owner", 2]);
});

function arenaHost(t, authority = false) {
  const { a, b, storage, people, db } = fixture();
  let now = 10000, host, latest, lose;
  t.mock.method(Date, "now", () => now);
  // A linked membership is always labelled `outside`, whichever land the player is in.
  const directory = { storage, current: id => people.has(id) ? { ...people.get(id), zone: "outside" } : undefined };
  const env = { ENVIRONMENT: "staging", MOVEMENT_AUTHORITY: authority ? "1" : "0", MOVEMENT_PILOT: "1", MOVEMENT_OWNERS: {},
    INTERACTION_PILOT: "1", DUEL_PILOT: "1", MOVEMENT_CONTROL: { command(q) {
      latest = q;
      const result = host.command(q);
      if (lose) { lose = false; throw new Error("lost response"); }
      if (q.mode === "duel" && result)
        Object.defineProperty(result, Symbol.dispose, { value() { released.decision++; } });
      return result;
    } } };
  const wake = () => { host = interactionService(storage, directory, env); };
  wake();
  const rooms = new Map(), jobs = [];
  const released = { pose: 0, decision: 0 };
  env.ROOM = { getByName: name => rooms.get(name) };
  const c = { ...a, id: 3, body: "viewer", session: "test-connection-3" };
  people.set(3, c);
  for (const p of [a, b, c]) {
    Object.assign(p, { x: p.id, y: 0, z: 0, home: p.id, pm: { blocked: [] }, ws: [] });
    const islandName = "island:" + p.home;
    rooms.set(islandName, {
      env, islandName, players: new Map([[p.id, p]]),
      authority: authority ? { current: () => true, settle: () => false } : undefined,
      background(work) { jobs.push(work); },
      motion: { outsideProfiles: () => [a, b, c].filter(other => other !== p), assignment: s => people.get(s.id),
        sees: (s, id, generation) => people.get(id)?.generation === generation },
      duelPose(...args) {
        const pose = duelPose(this, ...args);
        if (pose) Object.defineProperty(pose, Symbol.dispose, { value() { released.pose++; } });
        return pose;
      },
      duelDelivery(...args) { return duelDelivery(this, ...args); },
      send(ws, m) { ws.push(m); }
    });
  }
  const invoke = async (p, frame) => {
    now++;
    const room = rooms.get("island:" + p.home);
    if (frame?.op === "ack") interactionMessage(room, p, frame);
    else if (frame?.t === "swing") admitDuelSwing(room, p, frame.bash);
    else if (frame?.t === "shot") {
      if (authority || p.duelShotIntent) admitDuelShot(room, p, frame.a);
    } else if (frame?.t === "pose") {
      p.x = frame.x; p.z = frame.z;
      rememberDuelPose(room, p);
    }
    else if (frame) assert.ok(routeDuel(room, p, frame));
    else recoverInteractions(room, p, p);
    while (jobs.length) await jobs.shift();
  };
  return { a, b, c, db, env, wake, invoke, released, advance(ms) { now += ms; }, lose() { lose = true; },
    replay: () => host.command(latest), sweep: () => host.sweep(now) };
}

test("regression: the outside cylinder matches the playable body, and spectators can reacquire a flag without a reset", () => {
  const messages = [], BL = { duelRules: globalThis.BL.duelRules, pilot: { WALK: { speed: 1 } }, net: { state: { selfId: 3 }, remotes: new Map() },
    hud: { toast: m => messages.push(m) } };
  const box = { querySelector() {}, querySelectorAll() { return []; } };
  const page = { window: { BL, matchMedia: () => ({}), addEventListener() {} }, performance,
    document: { getElementById: () => box, addEventListener() {} } };
  for (const name of ["math", "scene", "models", "crew", "duel"])
    runInNewContext(readFileSync(new URL("../../src/js/" + name + ".js", import.meta.url), "utf8"), page, { filename: name });
  assert.equal(PLAY_BODY.height, BL.crew.PLAY_BODY.height);
  assert.equal(PLAY_BODY.radius, BL.crew.PLAY_BODY.radius);
  let resets = 0;
  const view = BL.duel.create({ root: BL.scene.createNode(), ended() { resets++; } });
  const hear = view.debug.heard;
  const start = { op: "start", id: 1, a: 1, b: 2, x: 0, z: 0, now: 10, at: 20 };
  hear(start);
  hear({ op: "unwatch", id: 1 });
  assert.equal(view.flags, 0);
  assert.equal(resets, 0);
  hear(start);
  assert.equal(view.flags, 1);
  const end = { op: "end", shared: true, id: 2, winner: 3 };
  hear(end);
  hear({ ...end, recovered: true });
  hear({ ...end, recovered: true });
  assert.deepEqual(messages, ["You won your duel"]);
  for (let id = 3; id <= 17; id++) hear({ ...start, id, a: 2 * id, b: 2 * id + 1 });
  assert.equal(view.flags, 16);
  hear({ op: "end", id: 1 });
  hear({ ...start, id: 18 });
  assert.equal(view.flags, 16, "the new start takes the lingering flag");
  hear({ op: "unwatch", id: 18 });
  assert.equal(view.flags, 15);
});

test("regression: a fighter who leaves the main island as the fight starts loses it to the other at once (#2014)", async t => {
  for (const lost of [false, true]) {
    const f = arenaHost(t), { a, b, env, invoke } = f, home = env.ROOM.getByName("island:1"), pose = home.duelPose, deliver = home.duelDelivery;
    a.motionSession = a.session;
    home.motion.changed = p => { if (!p.motionSession) p.session = p.motionSession = "after-" + p.session; };
    await invoke(a, { op: "challenge", to: b.id });
    // Their home answers for them, then they step onto a bridge before the start comes, or the start never does.
    home.duelPose = function (...args) { const at = pose.apply(this, args); a.zone = "between"; return at; };
    if (lost) home.duelDelivery = () => {};
    await invoke(b, { op: "accept", to: a.id });
    assert.equal(b.ws.at(-1).op, "start");
    home.duelDelivery = deliver;
    await invoke(a);
    await invoke(b);
    const end = b.ws.find(m => m.op === "end");
    assert.deepEqual([end?.winner, end?.reason], [b.id, "left"], lost ? "lost" : "late");
    t.mock.restoreAll();
  }
});

test("contract: outside authority ignores all hit claims and resolves the admitted attack, aim and head height once", async t => {
  const f = arenaHost(t, true), { a, b, invoke } = f;
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  // regression: each cross-home action left two record-only RPC results to the garbage collector.
  assert.deepEqual(f.released, { pose: 2, decision: 2 });
  f.advance(3000);
  a.yaw = -Math.PI / 2;
  await invoke(a, { op: "hit", kind: "head" });
  await invoke(a, { op: "hit", kind: "bash" });
  await invoke(a, { t: "swing" });
  await invoke(a, { t: "shot", a: [1, 1, 0, 3, 1, 0] });
  assert.equal(b.ws.at(-1).op, "start");
  a.yaw = Math.PI / 2;
  await invoke(a, { t: "shot", a: [1.1, 1, 0, 3, 1, 0] });
  assert.equal(b.ws.at(-1).op, "start");
  // Above the standing head, torso, then head at first contact.
  await invoke(a, { t: "shot", a: [1, 1, 0, 3, 3, 0] });
  assert.equal(b.ws.at(-1).op, "start");
  await invoke(a, { t: "shot", a: [1, 1, 0, 3, 1.5, 0] });
  f.advance(500);
  await invoke(a, { t: "shot", a: [1, 1, 0, 3, 2, 0] });
  assert.equal(f.replay().code, "duplicate");
  f.advance(500);
  const swing = invoke(a, { t: "swing" });
  a.yaw = -Math.PI / 2;
  await swing;
  await invoke(a, { op: "hit", kind: "charged" });
  assert.deepEqual(b.ws.filter(m => m.op === "hp").map(m => m.hp), [[100, 96], [100, 90], [100, 73]]);
});

test("regression: a prior crossing is a miss but a crossing at server fire time survives a delayed peer read", async t => {
  const f = arenaHost(t, true), { a, b, invoke } = f;
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  f.advance(3000);
  a.yaw = Math.PI / 2;
  const shot = { t: "shot", a: [1, 1, 0, 3, 1, 0] };
  await invoke(b, { t: "pose", x: 2, z: -.7 });
  f.advance(100);
  await invoke(b, { t: "pose", x: 2, z: .7 });
  await invoke(a, shot);
  assert.equal(b.ws.at(-1).op, "start");
  f.advance(50);
  const pending = invoke(a, shot);
  f.advance(50);
  await invoke(b, { t: "pose", x: 2, z: -.7 });
  await pending;
  assert.deepEqual(b.ws.filter(m => m.op === "hp").map(m => m.hp), [[100, 96]]);
});

test("contract: only a fresh matched shot crosses a moving opponent once across socket homes", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  const claim = { op: "hit", kind: "head" }, shot = { t: "shot", a: [1, .8, 0, 5, .8, 0] };
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  f.advance(3000);
  await invoke(a, claim);
  await invoke(a, { t: "shot", a: [1, .8, 0, 5, .8, 6] });
  await invoke(a, claim);
  await invoke(a, { t: "shot", a: [-9, .8, 0, 5, .8, 0] });
  await invoke(a, claim);
  f.advance(251);
  await invoke(a, shot);
  await invoke(a, claim);
  a.generation++;
  await invoke(a, shot);
  assert.equal(b.ws.at(-1).op, "start");
  await invoke(b, { t: "pose", x: 3, z: -1 });
  await invoke(b, { t: "pose", x: 3, z: 1 });
  await invoke(a, claim);
  await invoke(a, shot);
  assert.equal(f.replay().code, "duplicate");
  await invoke(a, shot);
  assert.deepEqual(b.ws.filter(m => m.op === "hp").map(m => m.hp), [[100, 96]]);
});

test("rule: rock occludes a hit in either direction while a wall beyond first contact does not", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  // One stands before the left pillar of the arcade's doorway, the other behind it.
  const m = masonry.find(m => m.id === "c3");
  const at = out => ({ x: m.x - 2.75 * m.c + out * m.s, z: m.z + 2.75 * m.s + out * m.c });
  Object.assign(a, at(1)); Object.assign(b, at(-1));
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  f.advance(3000);
  const shot = async () => {
    await invoke(a, { op: "hit", kind: "shot" });
    const from = at(1), to = at(-1.5);
    await invoke(a, { t: "shot", a: [from.x, 1, from.z, to.x, 1, to.z] });
  };
  await shot();
  assert.equal(f.replay().code, "rock");
  await invoke(b, { op: "hit", kind: "bash" });
  assert.equal(f.replay().code, "reach");
  await invoke(b, { t: "pose", ...at(.6) });
  f.advance(251);
  await shot();
  assert.deepEqual(b.ws.at(-1).hp, [100, 96]);
});

test("rule: fresh swings, honest motion and server elapsed time gate melee damage across owner changes", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  assert.equal(a.ws.at(-1).shared, true);
  f.advance(3000);
  const swing = { t: "swing" }, hit = { op: "hit", kind: "charged" };
  const wind = parseClientMessage(JSON.stringify({ t: "duel", op: "wind", at: -100000, to: 0 }));
  assert.deepEqual(wind, { t: "duel", op: "wind" });
  await invoke(a, hit);
  await invoke(a, wind);
  await invoke(a, swing);
  await invoke(a, hit);
  await invoke(a, hit);
  assert.deepEqual(b.ws.filter(m => m.op === "hp").map(m => m.hp), [[100, 83]]);
  await invoke(a, wind);
  f.advance(800);
  a.generation++;
  await invoke(a, swing);
  await invoke(a, hit);
  assert.deepEqual(b.ws.at(-1).hp, [100, 66]);
  await invoke(a, { t: "pose", x: 20, z: 0 });
  await invoke(a, { t: "pose", x: 1, z: 0 });
  await invoke(a, swing);
  await invoke(a, hit);
  assert.equal(f.replay().code, "motion");
  f.advance(3000);
  await invoke(a, wind);
  f.advance(740);
  await invoke(a, { op: "relax" });
  await invoke(a, swing);
  await invoke(a, hit);
  assert.deepEqual(b.ws.at(-1).hp, [100, 49]);
  f.advance(430);
  await invoke(a, swing);
  await invoke(a, hit);
  assert.deepEqual(b.ws.at(-1).hp, [100, 32]);
  f.wake();
  f.advance(420);
  await invoke(a, swing);
  await invoke(a, hit);
  assert.deepEqual(b.ws.at(-1).hp, [100, 32], "a wake keeps the time already borrowed for the backhand");
  f.advance(200);
  await invoke(a, swing);
  await invoke(a, { op: "hit", kind: "swing" });
  assert.equal(b.ws.at(-1).reason, "defeat");
});

test("contract: a nearby unblocked viewer recovers HP and both participants independently acknowledge a lost end", async t => {
  const f = arenaHost(t), { a, b, c, invoke } = f;
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  c.pm.blocked.push(b.id);
  await invoke(c);
  c.pm.blocked.length = 0;
  c.x = 90;
  await invoke(c);
  assert.equal(c.ws.some(m => m.t === "duel"), false);
  c.x = 1;
  await invoke(c);
  assert.equal(c.ws.at(-2).op, "start");
  c.x = 90;
  await invoke(c);
  assert.equal(c.ws.at(-2).op, "unwatch");
  c.x = 1;
  await invoke(c);
  assert.equal(c.ws.at(-2).op, "start");
  f.advance(3000);
  await invoke(a, { t: "swing" });
  await invoke(a, { op: "hit", kind: "swing" });
  await invoke(c);
  assert.deepEqual(c.ws.at(-2).hp, [100, 83]);
  f.lose();
  await invoke(b, { op: "forfeit" });
  f.wake();
  await invoke(c);
  assert.equal(c.ws.at(-2).winner, a.id);
  assert.equal(c.ws.at(-1).state.duelResults, 0);
  assert.doesNotMatch(JSON.stringify(c.ws), /generation|session|tokens|test-connection|"ga"|"gb"/);
  await invoke(a);
  assert.equal(a.ws.at(-2).reason, "forfeit");
  assert.equal(a.ws.at(-2).recovered, true);
  assert.equal(a.fightSample, null);
  assert.equal(a.duelSwing, null);
  assert.equal(a.ws.at(-1).state.duelResults, 1);
  await invoke(a, { op: "ack", batch: a.ws.at(-1).batch });
  await invoke(a);
  assert.equal(a.ws.at(-1).state.duelResults, 0);
  await invoke(b);
  assert.equal(b.ws.at(-1).state.duelResults, 1);
  b.session = "another-connection";
  await invoke(b);
  assert.equal(b.ws.at(-1).state.duelResults, 0);
  f.advance(30001);
  f.sweep();
  assert.equal(f.db.prepare("select count(*) as n from arena_result").get().n, 0);
});

test("contract: two island sockets share consent, hit limits, current health and a single forfeit after a lost reply", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  const hit = { op: "hit", kind: "charged", damage: 1000 };
  await invoke(a, { op: "challenge", to: b.id });
  assert.equal(b.ws.at(-1).op, "challenged");
  await invoke(b, { op: "accept", to: a.id });
  assert.equal(a.ws.at(-1).op, "start");
  assert.equal(b.sharedFight.id, a.sharedFight.id);
  await invoke(a, { t: "swing" });
  await invoke(a, hit);
  assert.equal(a.ws.at(-1).op, "start");
  f.advance(3000);
  await invoke(a, { op: "wind" });
  f.advance(740);
  await invoke(a, { t: "swing" });
  f.lose();
  await invoke(a, hit);
  assert.equal(f.replay().code, "duplicate");
  f.wake();
  await invoke(b);
  assert.deepEqual(b.ws.findLast(m => m.op === "hp").hp, [100, 83]);
  a.generation++; a.owner = 2;
  await invoke(a);
  assert.deepEqual(a.ws.findLast(m => m.op === "hp").hp, [100, 83]);
  await invoke(b, { op: "forfeit" });
  assert.equal(a.ws.at(-1).winner, a.id);
  assert.equal(b.ws.at(-1).reason, "forfeit");
  assert.equal(f.replay().code, "lost");
  assert.doesNotMatch(JSON.stringify(a.ws.concat(b.ws)), /session|generation|test-connection|tokens/);
});

test("regression: another invitation being withdrawn leaves the outgoing challenge cancellable", async t => {
  const { a, b, c, invoke } = arenaHost(t);
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(c, { op: "challenge", to: a.id });
  await invoke(c, { op: "cancel" });
  assert.equal(a.ws.at(-1).op, "withdrawn");
  await invoke(a, { op: "cancel" });
  assert.equal(b.ws.at(-1).op, "withdrawn");
});

test("regression: blocking during a duel prevents hits but still permits yield and bounds", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  await invoke(a, { op: "challenge", to: b.id });
  await invoke(b, { op: "accept", to: a.id });
  f.advance(3000);
  b.pm.blocked.push(a.id);
  await invoke(a, { t: "swing" });
  await invoke(a, { op: "hit", kind: "swing" });
  assert.equal(b.ws.at(-1).op, "start");
  // Recover even if this home missed the original start before the block.
  b.sharedFight = b.fightSample = null;
  // Bounds come from a renewal, never a client request. A blocked
  // player gets no fresh start or HP frames while crossing the line.
  const sent = b.ws.length;
  b.x = 50;
  await invoke(b);
  assert.ok(JSON.parse(f.db.prepare("select data from arena where id=?").get(b.id).data).duelRec.out.some(Boolean));
  assert.ok(!b.ws.slice(sent).some(m => m.op === "start" || m.op === "hp"));
  const control = f.env.MOVEMENT_CONTROL, send = control.command;
  b.x = 2;
  control.command = q => q.frame?.op === "bounds" ? { ok: false, code: "offline" } : send(q);
  await invoke(b);
  control.command = send;
  assert.equal(b.sharedFight.out, true);
  // The writer's outstanding marker also survives loss of the home's copy.
  b.sharedFight = b.fightSample = null;
  f.wake();
  await invoke(b);
  assert.ok(!JSON.parse(f.db.prepare("select data from arena where id=?").get(b.id).data).duelRec.out.some(Boolean));
  assert.equal(b.sharedFight.out, false);
  f.advance(5000);
  b.x = 50;
  await invoke(b);
  assert.deepEqual(b.ws.slice(sent).map(m => m.t), Array(4).fill("action-state"),
    "each renewal still delivers its receipt, with no new duel view or premature forfeit");
  await invoke(a, { op: "forfeit" });
  for (const p of [a, b]) assert.equal(p.ws.at(-1).reason, "forfeit");
});

test("rule: blocks, private entry, replaced sessions, stale generations and expired invitations fence a duel", async t => {
  const f = arenaHost(t), { a, b, invoke } = f;
  const ask = { op: "challenge", to: b.id };
  b.pm.blocked.push(a.id);
  await invoke(a, ask);
  b.pm.blocked.length = 0;
  b.zone = "sphere-0";
  await invoke(a, ask);
  assert.equal(b.ws.length, 0);
  b.zone = "outside";
  await invoke(a, ask);
  b.generation++;
  assert.equal(f.replay().code, "owner");
  b.session = "replacement-tab-2";
  await invoke(b, { op: "accept", to: a.id });
  assert.equal(b.ws.at(-1).reason, "withdrawn");
  await invoke(a, ask);
  f.advance(30001);
  f.sweep();
  assert.equal(f.db.prepare("select count(*) as n from arena").get().n, 0);
  await invoke(b, { op: "accept", to: a.id });
  assert.equal(b.ws.at(-1).reason, "withdrawn");
  f.env.DUEL_PILOT = "0";
  assert.equal(f.replay().code, "operation");
});

test("contract: either arrival order gives the same winner to both owners and a late observer", () => {
  for (const first of [1, 2]) {
    const { a, b, grab, send, wake, read } = fixture();
    const [winner, loser] = first === 1 ? [a, b] : [b, a];
    const result = send(grab(winner));
    assert.deepEqual(result, { ok: true, slot: 0, holder: first, version: 1 });
    assert.equal(send(grab(loser)).code, "version");
    wake();
    assert.deepEqual(send(grab(winner)), { ...result, replay: true });
    assert.equal(send({ ...grab(winner), slot: 1 }).code, "reused");
    assert.equal(send({ ...grab(winner), slot: 1, action: 2 }).code, "occupied");
    assert.equal(send({ ...grab(loser), op: "release", version: 1, action: 2 }).code, "holder");
    assert.deepEqual(read(), { slot: 0, holder: first, version: 1 });
    assert.equal(send({ ...grab(winner), op: "release", version: 1, action: 3 }).holder, null);
    assert.equal(send(grab(winner)).code, "old");
    assert.equal(send(grab(loser)).code, "old");
    assert.equal(read().version, 2);
  }
});

test("rule: only the committed owner can recover a receipt, release or act at a fresh step", () => {
  const { a, frame, grab, send, read } = fixture();
  const q = grab(a);
  assert.equal(send(q, frame.at + 251).code, "step");
  assert.equal(send(q, frame.at - 1).code, "step");
  const result = send(q);
  Object.assign(a, { generation: 2, owner: 2, action: 1, awaiting: true });
  assert.equal(send(q).code, "owner");
  assert.equal(send(grab(a)).code, "owner");
  a.awaiting = false;
  assert.deepEqual(send(grab(a)), { ...result, replay: true });
  const release = { ...grab(a), op: "release", version: 1, action: 2 };
  assert.equal(send(release).code, "step");
  Object.assign(frame.actors.get(a.id), a);
  assert.equal(send(release).version, 2);
  assert.equal(read().holder, null);
});

test("rule: expired or retired holds cannot release a later holder", () => {
  for (const expire of [false, true]) {
    const { a, b, frame, grab, send, read, retire } = fixture();
    assert.equal(send(grab(a)).ok, true);
    if (expire) frame.at += 10000;
    else retire(a);
    assert.deepEqual(read(), { slot: 0, holder: null, version: 2 });
    frame.props.get(0).version = 2;
    assert.equal(send({ ...grab(b), version: 2 }).holder, b.id);
    retire(a);
    assert.equal(read().holder, b.id);
  }
});

test("rule: visibility, reach and the stored action watermark gate a grab", () => {
  const { a, b, frame, grab, send, read } = fixture();
  a.action = 1;
  assert.equal(send(grab(a)).code, "old");
  frame.clear = () => undefined;
  assert.equal(send(grab(b)).code, "reach");
  frame.clear = () => true;
  frame.actors.get(a.id).x = 10;
  assert.equal(send({ ...grab(a), action: 2 }).code, "reach");
  assert.equal(read().version, 0);
});

test("contract: failing the receipt write rolls the prop back too", () => {
  const { a, db, grab, send, read } = fixture();
  db.exec("create trigger fault before insert on last_action begin select raise(abort, 'fault'); end");
  assert.throws(() => send(grab(a)), /fault/);
  assert.equal(read().version, 0);
  db.exec("drop trigger fault");
  assert.equal(send(grab(a)).version, 1);
});

function encounter() {
  const f = fixture(), { a, b, frame } = f;
  const actor = frame.actors.get(a.id), target = frame.actors.get(b.id);
  actor.x = 0;
  target.before = { ...target, z: -1 };
  target.z = 1;
  const duel = { id: 11, a: a.id, b: b.id, at: 8000 };
  const request = { ...a, action: 1, op: "shot", duel: duel.id, target: b.id, step: frame.step };
  const path = { ...request, firedAt: 9900, from: { x: 0, y: 1, z: 0 }, to: { x: 4, y: 1, z: 0 } };
  frame.duels = new Map([[duel.id, duel]]);
  frame.shots = new Map([[a.id, path]]);
  return { ...f, request, path, duel, target };
}

test("contract: moving target crosses between samples, and only one shot receipt survives a handoff", () => {
  const { a, frame, request, send, wake } = encounter();
  let traces = 0;
  frame.clear = (from, to, at) => {
    traces++;
    return at > 0.4 && at < 0.5;
  };
  const hit = send(request);
  assert.deepEqual(hit, { ok: true, by: 1, target: 2, duel: 11, step: 7, action: 1, kind: "shot" });
  wake();
  Object.assign(a, { owner: 2, generation: 2, action: 1 });
  for (let i = 0; i < 2; i++) assert.equal(send(request).code, "owner");
  const retry = { ...request, owner: 2, generation: 2 };
  assert.deepEqual(send(retry), { ...hit, replay: true });
  Object.assign(frame.actors.get(a.id), a);
  assert.equal(send({ ...retry, action: 2 }).code, "projectile");
  assert.equal(traces, 1);
});

test("rule: a reported hit cannot bypass consent, countdown, expiry, body, pose or projectile authority", () => {
  for (const change of [
    f => f.frame.duels.clear(),
    f => f.duel.b = 3,
    f => f.duel.at = 10001,
    f => { f.frame.at += 180000; f.a.expiresAt = f.b.expiresAt = f.frame.at + 1000; },
    f => f.b.state = "held",
    f => f.b.generation++,
    f => f.target.before.generation++,
    f => f.b.body = f.target.body = f.target.before.body = "gorilla:test",
    f => f.path.action++,
    f => f.path.generation++,
    f => f.path.firedAt = 7999,
    f => f.frame.shots.clear()
  ]) {
    const f = encounter();
    change(f);
    assert.equal(f.send({ ...f.request, hit: true, damage: 100 }).ok, false, String(change));
  }
});

test("rule: no contact through walls, above the head, or across paths at different times", () => {
  for (const change of [
    f => f.frame.clear = () => false,
    f => f.path.from.y = f.path.to.y = 3,
    f => f.target.before.z = -4,
    f => { f.path.from.y = 0; f.path.to.y = 8; }
  ]) {
    const f = encounter();
    change(f);
    assert.equal(f.send(f.request).code, "miss");
  }
});

function integrated() {
  const f = encounter(), { db, storage, people } = f;
  db.exec("create table action(id integer primary key, n integer not null)");
  db.exec("insert into action values(1,0),(2,0)");
  const directory = {
    storage,
    current(id) {
      const member = people.get(id);
      return member && { ...member, action: db.prepare("select n from action where id=?").get(id).n };
    },
    advance(q) { db.prepare("update action set n=? where id=?").run(q.action, q.id); }
  };
  const book = new InteractionBook(storage, directory);
  assert.equal(book.start(f.duel, 7000), true);
  const act = (action, q = f.request) => {
    f.path.action = action;
    return book.command({ ...q, action }, null, f.frame, f.frame.at);
  };
  return { ...f, directory, book, act };
}

test("contract: HP, movement watermark and receipt commit together across faults and a transfer", () => {
  const { a, db, act, book, request, duel, directory } = integrated();
  assert.throws(() => new InteractionBook({}, directory), /transaction/);
  db.exec("create trigger fault before insert on last_action begin select raise(abort, 'fault'); end");
  assert.throws(() => act(1), /fault/);
  assert.equal(directory.current(a.id).action, 0);
  db.exec("drop trigger fault");
  const hit = act(1);
  assert.deepEqual(hit.hp, [100, 96]);
  assert.equal(hit.revision, 1);
  assert.equal(directory.current(a.id).action, 1);
  assert.equal(book.start(duel, 7000), false);
  Object.assign(a, { owner: 2, generation: 2 });
  assert.equal(act(1).code, "owner");
  assert.deepEqual(act(1, { ...request, owner: 2, generation: 2 }), { ...hit, replay: true });
});

test("rule: a duel cannot outlive consent, rate limits or defeat, and abandoned holdings drain", () => {
  const { act, b, frame, book, a, grab, people, db } = integrated();
  for (let i = 1; i <= 8; i++) assert.equal(act(i).revision, i);
  assert.equal(act(9).code, "rate");
  for (let i = 10; i <= 26; i++) {
    frame.at += 100;
    const hit = act(i);
    assert.equal(hit.defeated, i === 26);
    assert.equal(hit.revision, i - 1);
  }
  assert.equal(act(27).code, "duel");
  assert.equal(act(28, grab(a)).holder, a.id);
  people.delete(a.id);
  book.sweep(frame.at);
  assert.equal(book.prop(0, frame.at).holder, null);
  assert.equal(db.prepare("select count(*) as n from last_action").get().n, 0);
  book.sweep(200000);
  assert.equal(db.prepare("select count(*) as n from encounter").get().n, 0);
  const f = integrated();
  f.b.session = f.target.session = f.target.before.session = "replacement-tab-2";
  assert.equal(f.act(1).code, "duel");
});

test("contract: both participants recover committed hits after a wake, independently and in order", () => {
  const { a, b, frame, directory, storage, act } = integrated();
  const first = act(1), second = act(2);
  assert.equal(act(2).replay, true);
  const awake = new InteractionBook(storage, directory), now = frame.at;
  const sender = awake.pending(a, now).results, target = awake.pending(b, now).results;
  assert.deepEqual(sender.map(row => row.result), [first, second]);
  assert.deepEqual(target.map(row => row.result), [first, second]);
  assert.doesNotMatch(JSON.stringify(target), /session|generation|owner|test-connection/);
  assert.equal(awake.ack(a, target[0].delivery, now).removed, false);
  assert.equal(awake.ack(a, sender[1].delivery, now).removed, true);
  assert.equal(awake.ack(a, sender[1].delivery, now).removed, false);
  assert.deepEqual(awake.pending(a, now).results, [sender[0]]);
  assert.deepEqual(awake.pending(b, now).results, target);
  const stale = { ...b };
  Object.assign(b, { owner: 1, generation: 3, awaiting: true });
  assert.equal(awake.pending(stale, now).code, "owner");
  assert.equal(awake.pending(b, now).code, "owner");
  assert.equal(awake.ack(stale, target[0].delivery, now).code, "owner");
  b.awaiting = false;
  assert.deepEqual(awake.pending(b, now).results, target);
  assert.equal(awake.ack(b, target[0].delivery, now).removed, true);
  assert.deepEqual(awake.pending(b, now).results, [target[1]]);
});

test("contract: a failed target delivery insert rolls back both recipients, damage, receipt and watermark", () => {
  const { act, a, b, db, directory, book, frame } = integrated();
  db.exec("create trigger fault before insert on action_delivery when new.id=2 begin select raise(abort, 'target'); end");
  assert.throws(() => act(1), /target/);
  assert.equal(directory.current(a.id).action, 0);
  assert.equal(db.prepare("select count(*) as n from last_action").get().n, 0);
  for (const p of [a, b]) assert.deepEqual(book.pending(p, frame.at).results, []);
  db.exec("drop trigger fault");
  assert.deepEqual(act(1).hp, [100, 96]);
  assert.equal(book.pending(b, frame.at).results[0].result.revision, 1);
});

test("rule: a full recipient window blocks effects before commit while replay and draining stay available", () => {
  const { a, b, act, grab, book, frame, directory } = integrated();
  const staleProp = { ...grab(b), version: 99 };
  for (let i = 1; i <= 32; i++) assert.equal(act(i, staleProp).code, "version");
  assert.equal(act(32, staleProp).replay, true);
  assert.equal(act(33, grab(b)).code, "delivery-full");
  assert.equal(book.prop(0, frame.at).version, 0);
  assert.equal(act(1).code, "delivery-full");
  assert.equal(directory.current(a.id).action, 0);
  const rows = book.pending(b, frame.at).results;
  assert.equal(rows.length, 32);
  assert.ok(book.ack(b, rows[0].delivery, frame.at).removed);
  assert.equal(act(1).revision, 1);
  const latest = book.pending(b, frame.at).results.at(-1);
  assert.equal(latest.by, a.id);
  assert.equal(latest.result.hp[1], 96);
  assert.ok(latest.delivery > rows.at(-1).delivery);
});

test("rule: holds retain pending results, a new session cannot read them and expired results leave no backlog", () => {
  const { a, b, frame, book, act, db, directory } = integrated();
  act(1);
  b.state = "held";
  book.sweep(frame.at);
  assert.equal(book.pending(b, frame.at).code, "owner");
  b.state = "active";
  assert.equal(book.pending(b, frame.at).results.length, 1);
  b.session = "replacement-tab-2";
  assert.deepEqual(book.pending(b, frame.at).results, []);
  book.sweep(frame.at);
  assert.equal(db.prepare("select count(*) as n from action_delivery").get().n, 1);
  const deadline = frame.at + 30000;
  assert.deepEqual(book.pending(a, deadline).results, []);
  book.sweep(deadline);
  assert.equal(db.prepare("select count(*) as n from action_delivery").get().n, 0);
  assert.equal(directory.current(a.id).action, 1);
  assert.equal(act(1).replay, true);
});

test("contract: a private resume repairs expired receipts from committed HP without revealing tokens", t => {
  const { a, b, act, storage, directory, frame } = integrated();
  let now = frame.at;
  t.mock.method(Date, "now", () => now);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", MOVEMENT_OWNERS: {} };
  const host = interactionService(storage, directory, env);
  const resume = p => host.command({ ...p, op: "interaction", mode: "resume" });
  assert.equal(resume(a).code, "disabled");
  env.INTERACTION_PILOT = "1";
  assert.equal(host.command({ ...a, op: "interaction", mode: "shot" }).code, "operation");
  assert.equal(act(1).revision, 1);
  assert.equal(host.deadline(), now + 30000);
  now = host.deadline();
  host.sweep(now);
  const state = resume(b);
  assert.deepEqual(state.results, []);
  assert.equal(state.encounters[0].sides[1].hp, 96);
  assert.doesNotMatch(JSON.stringify(state), /session|tokens|test-connection/);
  b.session = "replacement-tab-2";
  assert.deepEqual(resume(a).encounters, []);
  env.INTERACTION_PILOT = "0";
  host.sweep(now + 300000);
  assert.equal(host.deadline(), Infinity);
});

test("rule: disconnect before resume cannot ack and a lost ack reply repairs without applying a second hit", async t => {
  const { a, b, frame, act, storage, directory } = integrated();
  t.mock.method(Date, "now", () => frame.at);
  const host = interactionService(storage, directory, { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1",
    MOVEMENT_OWNERS: {}, INTERACTION_PILOT: "1" });
  act(1);
  let work;
  const control = { async command(q) {
    const response = host.command(q);
    if (q.mode === "ack") throw new Error("lost reply");
    return response;
  } };
  const frames = [];
  const room = { env: { MOVEMENT_CONTROL: control }, motion: { assignment: () => b }, send(ws, m) { frames.push(m); },
    players: new Map([[b.id, b]]), background(job) { work = job; } };
  recoverInteractions(room, b, b);
  recoverInteractions(room, b, null);
  await work;
  assert.equal(b.actionRecovery, null);
  recoverInteractions(room, b, b);
  await work;
  assert.equal(b.actionRecovery.state.results.length, 1);
  assert.equal(frames.length, 1);
  assert.equal(host.command({ ...b, op: "interaction", mode: "resume" }).results.length, 1);
  interactionMessage(room, b, { op: "ack", batch: frames[0].batch });
  await work;
  assert.equal(b.actionRecovery.confirmed, undefined);
  recoverInteractions(room, b, b);
  await work;
  assert.deepEqual(b.actionRecovery.state.results, []);
  assert.equal(b.actionRecovery.state.encounters[0].sides[1].hp, 96);
  assert.equal(host.command({ ...a, op: "interaction", mode: "resume" }).results.length, 1);
});

test("contract: browser replaces committed state before acknowledgement and sends only a fenced practice intent", async t => {
  const { b, frame, act, storage, directory, book } = integrated();
  t.mock.method(Date, "now", () => frame.at);
  const control = interactionService(storage, directory, { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1",
    MOVEMENT_OWNERS: {}, INTERACTION_PILOT: "1", MOVEMENT_AUTHORITY: "1" });
  act(1);
  const replies = [], jobs = [], frames = [];
  class Socket {
    static OPEN = 1;
    constructor() { this.readyState = 1; b.ws = this; }
    send(text) {
      const reply = parseClientMessage(text);
      if (reply?.op === "ack") assert.equal(BL.net.state.interactions.encounters[0].sides[1].hp, 96);
      replies.push(reply);
    }
  }
  const BL = { voiceBlend: BLEND, chatPolicy: {}, audience: {}, arcadeCabinets: {} };
  runInNewContext(readFileSync(new URL("../../src/js/net.js", import.meta.url), "utf8"), {
    window: { BL, addEventListener() {}, setTimeout() {}, clearTimeout() {} },
    document: { hidden: false, addEventListener() {} }, navigator: {}, WebSocket: Socket,
    location: { protocol: "https:", host: "island.invalid" }, Date, URLSearchParams, performance, ArrayBuffer
  });
  BL.net.state.me = { id: b.id, login: "player" };
  BL.net.rejoin();
  BL.net.state.room = "live";
  const room = { env: { MOVEMENT_CONTROL: control }, motion: { assignment: () => b },
    players: new Map([[b.id, b]]), background(job) { jobs.push(job); },
    send(ws, m) { frames.push(m); ws.onmessage({ data: JSON.stringify(m) }); } };
  const drain = async () => { while (jobs.length) await jobs.shift(); };
  recoverInteractions(room, b, b);
  await drain();
  const lost = replies.shift();
  assert.equal(lost.op, "ack");
  assert.doesNotMatch(JSON.stringify(frames), /session|test-connection|tokens/);
  b.generation++;
  recoverInteractions(room, b, b);
  await drain();
  interactionMessage(room, b, lost);
  assert.equal(book.pending(b, frame.at).results.length, 1);
  interactionMessage(room, b, replies.shift());
  await drain();
  assert.equal(book.pending(b, frame.at).results.length, 0);
  Object.assign(b, { x: 1, y: 0, z: 0, poseSeq: 9 });
  assert.equal(BL.net.practiceProp("grab"), true);
  assert.equal(BL.net.practiceProp("grab"), false);
  const raw = replies.shift();
  const parsed = parseClientMessage(JSON.stringify({ ...raw, x: 999, id: 555, damage: 500, slot: 20 }));
  assert.deepEqual(parsed, raw);
  assert.equal(parseClientMessage(JSON.stringify({ ...raw, op: "shot" })), null);
  room.authority = { current: p => p.x === p.outsideAnchor.x };
  b.outsideAnchor = { x: 1 };
  b.seat = { until: frame.at + 5000 };
  b.x = 0;
  interactionMessage(room, b, parsed);
  assert.equal(jobs.length, 0);
  b.x = 1;
  interactionMessage(room, b, parsed);
  interactionMessage(room, b, parsed);
  await drain();
  assert.equal(BL.net.state.interactions.practice.holder, b.id);
  assert.equal(book.pending(b, frame.at).results.length, 1);
  assert.equal(book.prop(0, frame.at).version, 1);
  recoverInteractions(room, b, null);
  assert.equal(BL.net.state.interactions, null);
  assert.equal(BL.net.practiceProp("release"), false);
});
