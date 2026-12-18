// Run the single writer against real SQLite, with two movement owners and a shared server step.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { InteractionBook } from "../src/interaction-book.js";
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
  return { a, b, db, frame, grab, wake() { book = new InteractionBook(storage); },
    read: (now = frame.at) => book.prop(0, now), retire: p => book.retire(p.id, p.session),
    send: (q, now = frame.at) => book.command(q, id => people.get(id), frame, now) };
}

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
