// POSE_RESEND: an owner stores no pose, and a home sends its players' again once a new owner object says it has
// none. The real home adapter, directory and owners over SQLite, each object kept until the check restarts it.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { islandMotion } from "../src/island-motion.js";
import { readLook } from "../src/outside-look.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementControl, MovementDirectory, MovementOwner } = await import("../src/movement-directory.js");

const DIRECTORY = "outside-v1", OWNERS = [1, 2], owner = n => "outside-owner-" + n;

function storage() {
  const db = new DatabaseSync(":memory:");
  return {
    db, alarms: 0, sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const answer = fn(); db.exec("commit"); return answer; } catch (e) { db.exec("rollback"); throw e; }
    },
    async getAlarm() { return this.alarm ?? null; },
    async setAlarm(at) { this.alarm = at; this.alarms++; }
  };
}

function world(t, switches = { POSE_RESEND: "1" }) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const disks = new Map(), objects = new Map();
  const disk = name => disks.get(name) ?? disks.set(name, storage()).get(name);
  const open = (Kind, name) => objects.get(name) ??
    objects.set(name, new Kind({ id: { name }, storage: disk(name), blockConcurrencyWhile: fn => fn() }, env)).get(name);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", ...switches,
    MOVEMENT: { getByName: name => open(MovementDirectory, name) },
    MOVEMENT_OWNERS: { getByName: name => open(MovementOwner, name) } };
  const control = new MovementControl({}, env), players = new Map(), sent = [];
  let epoch = 0;
  const room = {
    islandName: "island:1", players, send: () => true, saveAttachment() {}, background() {}, async scheduleAlarm() {},
    env: { MOVEMENT_HOST: "partitioned", MOVEMENT_CONTROL: control, MOTION_CONTROL: {
      async shared() {
        const { revision } = await control.command({ op: "revision" });
        return { ok: true, epoch: ++epoch, revision, expiresAt: Date.now() + 45000, profiles: [] };
      },
      async input(n, at, updates) {
        sent.push(...updates.map(p => p.id));
        const a = await control.input(n, updates);
        return { ok: a.ok, accepted: a.accepted.length, inputBatches: 1, frameWrites: a.frameWrites };
      },
      async pickHome(at, listeners) { return { ok: true, views: listeners.map(l => ({ id: l.key.id, rows: [], cursor: epoch })) }; }
    } }
  };
  const motion = islandMotion(room);
  const w = {
    control, disk, motion, sent, players, restart: name => objects.delete(name),
    async join(id) {
      const a = await control.command({ op: "socketRoute", id, login: "u" + id, display: "U" + id });
      const seat = { id, home: a.home, key: a.key, revision: 0, until: Infinity };
      assert.ok((await control.command({ op: "socketVerify", ...seat })).ok);
      const p = { id, body: "ooga-" + id, zone: "outside", x: id, y: 0, z: 0, yaw: 0, poseSeq: 1, seat, ws: {} };
      players.set(id, p);
      motion.changed(p);
      await motion.settled();
      return p;
    },
    async pass(ms) {
      t.mock.timers.tick(ms);
      for (const [name, d] of disks) if (d.alarm && d.alarm <= Date.now()) {
        d.alarm = null;
        await open(name === DIRECTORY ? MovementDirectory : MovementOwner, name).alarm();
      }
      await control.command({ op: "socketRenew", seats: [...players.values()].map(p => p.seat) });
      motion.tick();
      await motion.settled();
    },
    async walk(p, passes, ms = 100) { for (let i = 0; i < passes; i++) { p.x += .1; p.poseSeq++; await w.pass(ms); } },
    // Where the owners say everyone stands, as a node starting afresh would read it.
    async stand() {
      const rows = (await Promise.all(OWNERS.map(n => control.baseline(n)))).flatMap(a => a.accepted);
      return Object.fromEntries(rows.map(p => [p.id, +p.x.toFixed(3)]));
    },
    truth: () => Object.fromEntries([...players.values()].map(p => [p.id, +p.x.toFixed(3)])),
    writes: name => disk(name).db.prepare("select total_changes() as n").get().n
  };
  return w;
}

for (const resend of ["0", "1"]) test("contract: a stopped player's public gear survives an owner restart with POSE_RESEND=" + resend, async t => {
  const w = world(t, { POSE_RESEND: resend }), p = await w.join(1);
  const n = w.motion.assignment(p).owner, baseline = async () => (await w.control.baseline(n)).accepted[0];
  Object.assign(p, { j: 5, f: 30, w: 6, sg: 2, pet: [0, -12.5, 1, 0, 0], camera: [1], privateToken: "private" });
  await w.walk(p, 1);
  const pose = await baseline();
  assert.deepEqual(readLook(pose.look), { j: 5, f: 30, w: 6, sg: 2 });
  assert.equal((await w.control.input(n, [pose], true)).accepted.length, 1);
  for (const look of ["2,1", "private", "8,0,-12500,1000,0,0"]) {
    assert.deepEqual((await w.control.input(n, [{ ...pose, look }], true)).accepted, []);
  }
  assert.deepEqual((await w.control.input(n, [{ ...pose, sequence: pose.sequence + 1, look: "camera" }])).accepted, []);
  for (let i = 0; i < 5; i++) await w.pass(3000);
  for (const row of w.disk(owner(n)).db.prepare("select poses from motion_frame").all())
    assert.equal(row.poses.includes(pose.look), false);
  w.sent.length = 0;
  w.restart(owner(n));
  assert.equal((await baseline())?.look, undefined);
  await w.pass(3000);
  assert.deepEqual(w.sent, [1]);
  assert.equal((await baseline()).look, pose.look);
  p.j = p.w = p.sg = 0;
  await w.walk(p, 1);
  assert.equal((await baseline()).look, undefined);
  p.y = -12.5;
  await w.walk(p, 1);
  assert.equal(w.motion.assignment(p), null);
  assert.equal(await baseline(), undefined);
});

test("rule: a restarted owner has every pose again within one renewal, for the walking and the still", async t => {
  const w = world(t), players = [];
  for (let id = 1; id <= 6; id++) players.push(await w.join(id));
  for (const p of players) await w.walk(p, 12);
  // Long enough at rest that the home has sent every last pose twice and has nothing more to say.
  for (let i = 0; i < 5; i++) await w.pass(3000);
  w.sent.length = 0;
  await w.pass(3000);
  assert.deepEqual(w.sent, []);
  assert.deepEqual(await w.stand(), w.truth());
  for (const n of OWNERS) w.restart(owner(n));
  // A lost pose is left out. Where the player was admitted would be a lie.
  assert.deepEqual(await w.stand(), {});
  players[0].x += .1;
  players[0].poseSeq++;
  await w.pass(100);
  assert.deepEqual(await w.stand(), { 1: w.truth()[1] });
  await w.pass(3000);
  assert.deepEqual(await w.stand(), w.truth());
  assert.equal(w.motion.stats().failures, 0);
  // Once is enough.
  for (let i = 0; i < 3; i++) await w.pass(3000);
  w.sent.length = 0;
  for (let i = 0; i < 3; i++) await w.pass(3000);
  assert.deepEqual(w.sent, []);
});

test("rule: restarts at any moment, the directory's too, never leave a player standing somewhere old", async t => {
  const w = world(t, { POSE_RESEND: "1", LEASE_AHEAD_MS: "120000" }), players = [];
  for (let id = 1; id <= 4; id++) players.push(await w.join(id));
  for (let i = 0; i < 240; i++) {
    if (i % 7 === 0) w.restart(owner(1 + i / 7 % 2));
    if (i % 11 === 0) w.restart(DIRECTORY);
    if (i % 3) { const p = players[i % 4]; p.x += .1; p.poseSeq++; }
    await w.pass(i % 5 ? 700 : 3000);
    const at = await w.stand(), truth = w.truth();
    for (const id in at) assert.equal(at[id], truth[id], `player ${id}, step ${i}`);
  }
  await w.pass(3000);
  assert.deepEqual(await w.stand(), w.truth());
  assert.equal(w.motion.stats().failures, 0);
});

test("rule: walking stores nothing at an owner, and a stored frame carries deadlines alone", async t => {
  const w = world(t), p = await w.join(1), n = owner((await w.control.command({ op: "snapshot" })).members[0].owner);
  await w.pass(100);
  const writes = w.writes(n), alarms = w.disk(n).alarms;
  await w.walk(p, 120);
  assert.equal(w.writes(n) - writes, 0);
  assert.equal(w.disk(n).alarms - alarms, 0);
  assert.equal(w.motion.stats().frameWrites, 0);

  t.mock.timers.reset();
  const ahead = world(t, { POSE_RESEND: "1", LEASE_AHEAD_MS: "120000" }), q = await ahead.join(1);
  await ahead.walk(q, 600);
  const rows = OWNERS.flatMap(n => ahead.disk(owner(n)).db.prepare("select name from sqlite_master where name='motion_frame'").all().length ?
    ahead.disk(owner(n)).db.prepare("select poses from motion_frame").all() : []);
  assert.ok(rows.length);
  for (const { poses } of rows) assert.deepEqual(Object.keys(JSON.parse(poses)), ["until"]);
});

test("contract: a transfer waits for a lost pose, and an owner or directory from before the switch still answers the other", async t => {
  const w = world(t), p = await w.join(1);
  await w.walk(p, 3);
  const [m] = (await w.control.command({ op: "snapshot" })).members;
  const move = { op: "move", id: m.id, session: m.session, owner: m.owner, generation: m.generation,
    destination: 3 - m.owner, transfer: "fixture-transfer-1" };
  w.restart(owner(m.owner));
  assert.equal((await w.control.command(move)).code, "no-pose");
  await w.pass(3000);
  assert.deepEqual(await w.stand(), w.truth());
  const moved = await w.control.command(move);
  assert.equal(moved.owner, 3 - m.owner);
  assert.deepEqual(await w.stand(), w.truth());
  // The new owner stores where the player arrived. After more walking and a restart that place is old.
  await w.pass(3000);
  await w.walk(p, 5);
  w.restart(owner(moved.owner));
  assert.deepEqual(await w.stand(), {});
  assert.equal((await w.control.command({ ...move, owner: moved.owner, generation: moved.generation, destination: m.owner,
    transfer: "fixture-transfer-2" })).code, "no-pose");
  await w.pass(3000);
  assert.deepEqual(await w.stand(), w.truth());

  const at = w.control.env.MOVEMENT_OWNERS.getByName(owner(moved.owner)), q = { ...moved, session: m.session };
  // The older directory asks without the flag. The older owner ignores it.
  assert.deepEqual(at.extend(moved.owner, [q], moved.expiresAt), [1]);
  const extend = at.extend;
  at.extend = (n, members, until) => extend.call(at, n, members, until);
  const a = await w.control.command({ op: "renew", owner: moved.owner, members: [q] });
  assert.deepEqual([a.ok, a.accepted, a.lost], [true, [1], undefined]);
});
