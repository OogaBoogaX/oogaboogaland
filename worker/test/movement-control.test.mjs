// The metered socket home, directory and owners in process, with the real
// SQLite state across wakes. Hold one reply after its transition commits.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { islandMotion } from "../src/island-motion.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementDirectory, MovementOwner } = await import("../src/movement-directory.js");

function context(t, name) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let queue = Promise.resolve();
  return { id: { name }, blockConcurrencyWhile(fn) { return queue = queue.then(fn); }, storage: {
    sql: { exec(q, ...args) {
      const rows = db.prepare(q).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows,
        one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const answer = fn(); db.exec("commit"); return answer; }
      catch (error) { db.exec("rollback"); throw error; }
    },
    async getAlarm() { return this.alarm; },
    async setAlarm(at) { this.alarm = at; }
  } };
}

test("regression: late home and owner replies preserve one renewal, seat, generation and snapshot", async t => {
  let now = 100000;
  t.mock.method(Date, "now", () => now);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", MOVEMENT_HOST: "partitioned",
    DENSITY_BALANCE: "1", CROWD_MOTION_LIMITS: "metered" };
  const ctx = context(t, "outside-v1"), owner = new MovementOwner(context(t, "outside-owner-1"), env);
  env.MOVEMENT_OWNERS = { getByName(name) { assert.equal(name, "outside-owner-1"); return owner; } };
  const directory = new MovementDirectory(ctx, env);
  const seat = await directory.command({ op: "socketRoute", id: 1, login: "one", display: "One" });
  assert.ok(seat.ok);
  const p = { id: 1, seat: { ...seat, until: now + 25000 }, zone: "outside", body: "fixture-1", poseSeq: 1,
    x: 1, y: 0, z: 0, yaw: 0 };
  const room = { env, islandName: "island:1", players: new Map([[1, p]]),
    saveAttachment() {}, background() {}, async scheduleAlarm() {}, send() { return true; } };
  const submitted = [];
  let delay, start, blocked, copies = 0;
  env.MOVEMENT_CONTROL = { async command(q) {
    if (q.op === "renew") submitted.push(q);
    const value = await directory.command(q);
    if (q.op === delay) { delay = null; start(); await blocked; }
    return value;
  } };
  env.MOTION_CONTROL = {
    shared() { return { ok: true, epoch: 1, revision: 1, profiles: [], copies, expiresAt: now + 45000 }; },
    input() { return { ok: true, accepted: 1 }; },
    pickHome() { return { ok: true, views: [] }; }
  };
  const motion = islandMotion(room);
  motion.changed(p);
  await motion.settled();
  const initial = motion.assignment(p);
  assert.ok(initial);
  assert.equal(submitted.length, 1); // Initial admission also renews.
  submitted.length = 0;
  const extend = t.mock.method(owner, "extend");
  for (const who of ["directory", "owner"]) {
    let release;
    let resume;
    blocked = new Promise(r => { resume = r; });
    const ready = new Promise(r => { start = r; });
    if (who === "directory") delay = "renew";
    else {
      const transition = owner.transition.bind(owner);
      t.mock.method(owner, "transition", async (...args) => {
        const value = await transition(...args);
        if (!release) { release = true; start(); await blocked; }
        return value;
      });
    }
    now += 3000;
    motion.tick();
    await ready;
    now += 1000;
    t.mock.timers.tick(1000);
    assert.equal(submitted.length, who === "directory" ? 2 : 4);
    await motion.settled();
    resume();
    assert.equal(motion.assignment(p).generation, initial.generation);
  }
  assert.equal(extend.mock.callCount(), 2);
  assert.equal(motion.stats().failures, 0);
  assert.equal(motion.stats().controlHedges, 2);
  // The shared service may lose its memory between two rounds. Each reply says what its own round
  // copied, so a home adds them up and never mistakes a fresh service for a lost one.
  for (copies of [1, 0, 1]) {
    now += 200;
    motion.changed(p);
    await motion.settled();
  }
  assert.deepEqual([motion.stats().failures, motion.stats().topologyCopies], [0, 2]);
  // An expired control call keeps the label it had before it could be sent twice.
  const answers = env.MOVEMENT_CONTROL.command;
  env.MOVEMENT_CONTROL.command = () => new Promise(() => {});
  now += 3000;
  motion.tick();
  await new Promise(resolve => setImmediate(resolve));
  for (let i = 0; i < 2; i++) {
    now += 1000;
    t.mock.timers.tick(1000);
    await new Promise(resolve => setImmediate(resolve));
  }
  await motion.settled();
  assert.deepEqual([motion.stats().failures, motion.stats().firstStage, motion.stats().firstReason], [1, "renew", "timeout"]);
  env.MOVEMENT_CONTROL.command = answers;
  assert.deepEqual(submitted[0], submitted[1]);
  assert.deepEqual(submitted[2], submitted[3]);
  assert.notEqual(submitted[0].request.id, submitted[2].request.id);
  const counts = await directory.command({ op: "counts" });
  assert.equal(counts.health.copies, 1);
  const q = { op: "snapshot", request: { id: crypto.randomUUID(), until: now + 2000 } };
  const first = await directory.command(q);
  assert.ok(first.ok);
  assert.deepEqual(await directory.command(structuredClone(q)), first);
  assert.equal((await directory.command({ ...q, op: "read" })).code, "recover");
  assert.equal((await new MovementDirectory(ctx, env).command(q)).code, "recover");
  now += 2000;
  assert.equal((await directory.command(q)).code, "recover");
  // An owner that answers neither send ends the renewal at the home's deadline, named as a timeout.
  t.mock.method(owner, "transition", () => new Promise(() => {}));
  const silent = directory.command({ ...submitted.at(-1), request: { id: crypto.randomUUID(), until: now + 2000 } });
  for (let i = 0; i < 2; i++) {
    await new Promise(resolve => setImmediate(resolve));
    now += 1000;
    t.mock.timers.tick(1000);
  }
  assert.equal((await silent).code, "recover");
  const { health } = await directory.command({ op: "counts" });
  assert.deepEqual([health.copies, health.renewal.step, health.renewal.reason], [2, "extend", "timeout"]);
});

test("regression: a delayed freeze or install cannot undo rollback or retirement", async t => {
  t.mock.method(Date, "now", () => 100000);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1" };
  const ctx = context(t, "outside-owner-1"), owner = new MovementOwner(ctx, env);
  const q = { id: 1, owner: 1, session: "test-connection-1", generation: 1, sequence: 0, expiresAt: 145000 };
  const pose = n => ({ ...q, zone: "outside", sequence: n, x: n, y: 0, z: 0, yaw: 0 });
  const request = () => ({ id: crypto.randomUUID(), until: 102000 });
  const install = request(), freeze = request();
  assert.equal(await owner.transition(install, "install", [q]), true);
  assert.equal(owner.input(1, [pose(1)]).accepted.length, 1);
  const stopped = await owner.transition(freeze, "freeze", [q]);
  assert.equal(stopped.sequence, 1);
  assert.equal(await owner.install(q), true);
  assert.deepEqual(await owner.transition(freeze, "freeze", [q]), stopped);
  assert.equal(owner.input(1, [pose(2)]).accepted.length, 1);
  await owner.transition(request(), "retire", [q]);
  assert.equal(await owner.transition(install, "install", [q]), true);
  assert.equal(owner.input(1, [pose(3)]).accepted.length, 0);
  const cold = new MovementOwner(ctx, env);
  await assert.rejects(async () => cold.transition(install, "install", [q]), /Lost movement receipt/);
  assert.equal(cold.input(1, [pose(4)]).accepted.length, 0);
});
