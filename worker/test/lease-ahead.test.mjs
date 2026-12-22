// LEASE_AHEAD_MS: renewed deadlines live in memory and the stored ones run ahead of them. These run the real
// directory and owners over SQLite, keep each object until the check restarts it, and use the homes' own timing.
// With the switch off a restart changes nothing: movement-directory.test.mjs restarts before every call to say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { leaseAhead } from "../src/lease-clock.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementControl, MovementDirectory, MovementOwner } = await import("../src/movement-directory.js");

const LIFE = 45000, AHEAD = 120000, MARGIN = 5000, DIRECTORY = "outside-v1";
const motion = { x: 3, y: 1, z: 4, yaw: .5 };

function storage() {
  const db = new DatabaseSync(":memory:");
  return {
    db, sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try {
        const answer = fn();
        if (this.fail) { this.fail = false; throw new Error("rolled back"); }
        db.exec("commit");
        return answer;
      } catch (e) { db.exec("rollback"); throw e; }
    },
    async getAlarm() { return this.alarm ?? null; },
    async setAlarm(at) { this.alarm = at; }
  };
}

function world(t, ahead = AHEAD) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const disks = new Map(), objects = new Map();
  const disk = name => disks.get(name) ?? disks.set(name, storage()).get(name);
  const open = (Kind, name) => objects.get(name) ??
    objects.set(name, new Kind({ id: { name }, storage: disk(name), blockConcurrencyWhile: fn => fn() }, env)).get(name);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", LEASE_AHEAD_MS: String(ahead),
    MOVEMENT: { getByName: name => open(MovementDirectory, name) },
    MOVEMENT_OWNERS: { getByName: name => open(MovementOwner, name) } };
  const control = new MovementControl({}, env), send = q => control.command(q), given = new Map();
  const w = {
    control, send, disk, restart: name => objects.delete(name),
    rows: table => disk(DIRECTORY).db.prepare(`select id,until from ${table} order by id`).all(),
    writes: name => disk(name).db.prepare("select total_changes() as n").get().n,
    // The last deadline either lease of a player was given.
    given: p => given.get(p.id),
    async join(id) {
      const a = await send({ op: "socketRoute", id, login: "u" + id, display: "U" + id });
      const seat = { id, home: a.home, key: a.key, revision: 0 };
      assert.ok((await send({ op: "socketVerify", ...seat })).ok);
      const session = "lease-connection-" + id;
      const lease = await send({ op: "admit", id, session, body: "ooga-" + id, replace: 0, zone: "outside", seat });
      assert.ok(lease.ok);
      const p = { ...lease, session, seat, sequence: 1 };
      assert.equal((await control.input(p.owner, [{ ...p, ...motion }])).accepted.length, 1);
      given.set(id, lease.expiresAt);
      return p;
    },
    // What the players' homes send every three seconds. Answers who is still a member with a seat.
    async beat(players) {
      const seats = await send({ op: "socketRenew", seats: players.map(p => p.seat) });
      const kept = [];
      for (const owner of new Set(players.map(p => p.owner))) {
        const members = players.filter(p => p.owner === owner), a = await send({ op: "renew", owner, members });
        for (const id of a.accepted ?? []) kept.push(id);
      }
      for (const m of (await send({ op: "snapshot" })).members) if (kept.includes(m.id)) given.set(m.id, m.expiresAt);
      return kept.filter(id => seats.accepted?.includes(id)).sort((a, b) => a - b);
    },
    async wait(ms) {
      for (const end = Date.now() + ms; Date.now() < end;) {
        t.mock.timers.tick(Math.min(1000, end - Date.now()));
        for (const [name, d] of disks) if (d.alarm && d.alarm <= Date.now()) {
          d.alarm = null;
          await open(name === DIRECTORY ? MovementDirectory : MovementOwner, name).alarm();
        }
      }
    }
  };
  return w;
}

test("rule: a steady crowd stores its leases about once in 75 seconds, moving or not", async t => {
  assert.deepEqual([undefined, "", "0", "-1", "2e5", "120000", "999999"].map(v => leaseAhead({ LEASE_AHEAD_MS: v })),
    [0, 0, 0, 0, 0, 120000, 300000]);
  const w = world(t), players = [];
  for (let id = 1; id <= 6; id++) players.push(await w.join(id));
  const names = ["outside-owner-1", "outside-owner-2"];
  await w.beat(players);
  await w.wait(6000);
  // Each membership and each seat, 600 / 75 times. Every lease is still renewed at every home's pace.
  let directory = w.writes(DIRECTORY), owners = names.map(w.writes);
  const minutes = async moving => {
    for (let i = 0; i < 200; i++) {
      if (moving) for (const p of players)
        assert.equal((await w.control.input(p.owner, [{ ...p, ...motion, sequence: ++p.sequence }])).accepted.length, 1);
      assert.deepEqual(await w.beat(players), [1, 2, 3, 4, 5, 6]);
      await w.wait(3000);
    }
  };
  // snapshot() takes one epoch row a beat, which a home's renewal does not.
  const leases = () => { const n = w.writes(DIRECTORY) - directory - 200; directory = w.writes(DIRECTORY); return n; };
  await minutes(false);
  assert.ok(leases() <= 6 * 2 * 9);
  // At rest an owner's save carries every deadline it was given since the last one.
  for (const [i, name] of names.entries()) assert.ok(w.writes(name) - owners[i] <= 600 / 15 + 1, w.writes(name) - owners[i] + " saves");
  owners = names.map(w.writes);
  await minutes(true);
  assert.ok(leases() <= 6 * 2 * 9);
  // On the move they go with the poses, which are saved every five seconds anyway.
  for (const [i, name] of names.entries()) assert.ok(w.writes(name) - owners[i] <= 600 / 5 + 1, w.writes(name) - owners[i] + " saves");
});

test("contract: after a restart each expiry lies between the last one given and the stored one, and no later than one lease", async t => {
  const w = world(t), old = await w.join(1);
  await w.wait(6000);
  const young = await w.join(2), players = [old, young];
  for (let i = 0; i < 12; i++) { assert.deepEqual(await w.beat(players), [1, 2]); await w.wait(3000); }
  const given = players.map(w.given), stored = w.rows("member");
  assert.ok(given[0] !== given[1], "The two leases end apart");
  assert.ok(stored.every((p, i) => p.until > given[i]));
  // Reading a lease does not lengthen it, and a host's claim ends with its seat.
  const before = (await w.send({ op: "snapshot" })).members;
  assert.deepEqual(before.map(p => p.expiresAt), given);
  w.restart(DIRECTORY);
  const start = Date.now(), after = (await w.send({ op: "snapshot" })).members.map(p => p.expiresAt);
  for (const [i, at] of after.entries()) {
    assert.ok(at >= given[i], "Never earlier than a player was told");
    assert.ok(at <= Math.min(stored[i].until, start + LIFE + MARGIN));
  }
  // The bound is fixed at the restart. It does not move with the clock.
  await w.wait(3000);
  assert.deepEqual((await w.send({ op: "snapshot" })).members.map(p => p.expiresAt), after);
  // An owner never heard of the later deadline, so it stops serving each player at the one it was given.
  for (const name of ["outside-owner-1", "outside-owner-2"]) w.restart(name);
  const served = async () => (await Promise.all([1, 2].map(n => w.control.baseline(n)))).flatMap(a => a.accepted.map(p => p.id)).sort();
  assert.deepEqual(await served(), [1, 2]);
  await w.wait(Math.max(...given) - Date.now() + 1);
  assert.deepEqual(await served(), []);
  assert.deepEqual((await w.control.input(old.owner, [{ ...old, ...motion, sequence: 99 }])).accepted, []);
  // A lease that has ended is refused, whatever is stored.
  await w.wait(start + LIFE + MARGIN - Date.now());
  assert.deepEqual(await w.beat(players), []);
  assert.deepEqual((await w.send({ op: "snapshot" })).members, []);
  assert.equal((await w.send({ op: "socketCounts" })).total, 0);
});

test("rule: a hub host's claim and a shared player end with the true seat, not the stored one", async t => {
  const w = world(t), p = await w.join(1);
  await w.beat([p]);
  await w.wait(27000);
  const { expiresAt } = await w.send({ op: "socketRenew", seats: [p.seat] });
  assert.ok(w.rows("socket_home")[0].until > expiresAt);
  // Only the membership is renewed from here.
  for (let i = 0; i < 13; i++) {
    await w.wait(3000);
    assert.deepEqual((await w.send({ op: "renew", owner: p.owner, members: [p] })).accepted, [1]);
  }
  assert.equal((await w.send({ op: "snapshot" })).members[0].expiresAt, expiresAt);
  const host = await w.send({ op: "socketHub", ...p.seat, term: "t".repeat(36), roster: "", viewers: 1, crew: 0, props: 0, followsCrew: false });
  assert.equal(host.id, 1);
  assert.equal(host.until, expiresAt);
});

test("rule: directory and owner restarts never drop a player who is still renewing", async t => {
  const w = world(t), players = [];
  for (let id = 1; id <= 4; id++) players.push(await w.join(id));
  for (let i = 0; i < 200; i++) {
    if (i % 3 === 0) w.restart(DIRECTORY);
    if (i % 4 === 0) w.restart("outside-owner-" + (1 + i / 4 % 2));
    assert.deepEqual(await w.beat(players), [1, 2, 3, 4], "beat " + i);
    await w.wait(3000);
  }
  for (const n of [1, 2]) for (const p of (await w.control.baseline(n)).accepted) assert.equal(p.x, motion.x, "Standing still keeps the pose");
});

test("rule: a directory that keeps restarting still frees a vanished player's seat by its stored deadline", async t => {
  const w = world(t), p = await w.join(1);
  for (let i = 0; i < 8; i++) { await w.beat([p]); await w.wait(3000); }
  const [{ until }] = w.rows("member");
  assert.ok(until > w.given(p) && until <= Date.now() + AHEAD);
  while (Date.now() < until + 1000) {
    w.restart(DIRECTORY);
    await w.send({ op: "counts" });
    await w.wait(3000);
  }
  assert.deepEqual(w.rows("member"), []);
});

test("rule: a rolled-back renewal neither drops a live player nor keeps a vanished one", async t => {
  const w = world(t), players = [await w.join(1), await w.join(2)];
  // Two minutes between restarts: counting a lease from the object's start would put it in the past.
  for (let i = 0; i < 200; i++) {
    if (i % 40 === 39) w.restart(DIRECTORY);
    w.disk(DIRECTORY).fail = true;
    await assert.rejects(w.send({ op: "socketRenew", seats: players.map(p => p.seat) }), /rolled back/);
    w.disk(DIRECTORY).fail = true;
    assert.equal((await w.send({ op: "renew", owner: players[0].owner, members: [players[0]] })).code, "recover");
    // The same for an owner, which then starts again from what it had stored.
    if (i % 7 === 0) {
      const name = "outside-owner-" + players[1].owner;
      w.disk(name).fail = true;
      assert.equal((await w.send({ op: "renew", owner: players[1].owner, members: [players[1]] })).code, "recover");
      if (i % 2) w.restart(name);
    }
    assert.deepEqual(await w.beat(players), [1, 2], "beat " + i);
    await w.wait(3000);
  }
  await w.wait(LIFE + MARGIN);
  assert.equal((await w.send({ op: "socketCounts" })).total, 0);
});

test("rule: a directory nobody calls stores the true deadlines once, and empties on time without its memory", async t => {
  const w = world(t), players = [await w.join(1), await w.join(2)];
  for (let i = 0; i < 12; i++) { await w.beat(players); await w.wait(3000); }
  const last = Math.max(...players.map(w.given), (await w.send({ op: "socketRenew", seats: players.map(p => p.seat) })).expiresAt);
  const writes = w.writes(DIRECTORY);
  await w.wait(7000);
  assert.equal(w.writes(DIRECTORY), writes);
  await w.wait(2000);
  assert.equal(w.writes(DIRECTORY), writes + 4);
  assert.ok([...w.rows("member"), ...w.rows("socket_home")].every(p => p.until <= last));
  // Hibernation. Each alarm from here starts a new object.
  while (Date.now() < last) { w.restart(DIRECTORY); await w.wait(1000); }
  assert.deepEqual([w.rows("member"), w.rows("socket_home")], [[], []]);
});

test("rule: a cancelled transfer returns to its position long after the lease it was installed with", async t => {
  const w = world(t), p = await w.join(1), name = "outside-owner-" + p.owner;
  for (let i = 0; i < 40; i++) { await w.beat([p]); await w.wait(3000); }
  // Starts the owner again each time.
  const owner = () => { w.restart(name); return w.control.env.MOVEMENT_OWNERS.getByName(name); };
  assert.deepEqual(owner().freeze(p).motion, motion);
  assert.deepEqual((await w.control.baseline(p.owner)).accepted, []);
  assert.ok(await owner().install({ ...p, expiresAt: w.given(p) }));
  const [back] = (await w.control.baseline(p.owner)).accepted;
  assert.deepEqual([back.x, back.y, back.z, back.yaw], Object.values(motion));
  // A retired copy leaves nothing behind for the generation.
  owner().retire(p);
  assert.equal(w.disk(name).sql.exec("select poses from motion_frame").one().poses, '{"until":{}}');
});

test("rule: stored five minutes ahead, a lease is written once in about four, and its account still comes straight back after a restart", async t => {
  const w = world(t, 300000), p = await w.join(1), writes = [];
  let stored = w.rows("member")[0].until;
  for (const end = Date.now() + 600000; Date.now() < end;) {
    await w.beat([p]);
    await w.wait(3000);
    const [{ until }] = w.rows("member");
    if (until !== stored) writes.push(Date.now());
    stored = until;
  }
  assert.ok(writes.length >= 2 && writes.length <= 4, `${writes.length} writes in ten minutes`);
  assert.ok(stored > Date.now() + 50000);
  // The home restarts with the directory. Its player's page dials again.
  w.restart(DIRECTORY);
  const { connection } = await w.send({ op: "socketVerify", ...p.seat, connecting: true });
  const q = { op: "admit", id: 1, session: "lease-connection-again", body: "ooga-1", zone: "outside", seat: { ...p.seat, connection } };
  const refused = await w.send({ ...q, replace: 0 });
  assert.deepEqual([refused.code, refused.generation], ["stale", p.generation]);
  const back = await w.send({ ...q, replace: refused.generation });
  assert.ok(back.ok && back.generation !== p.generation);
  assert.ok(back.expiresAt <= Date.now() + LIFE);
});

for (const restarted of [false, true]) test("rule: players of a home that dies just after storing five minutes are freed within " +
  (restarted ? "50 seconds of the directory's restart" : "their 45 seconds"), async t => {
  const w = world(t, 300000), alive = await w.join(1), lost = await w.join(2);
  const stored = () => w.rows("member").find(p => p.id === 2)?.until, first = stored();
  for (let i = 0; i < 100 && stored() === first; i++) {
    await w.wait(3000);
    assert.deepEqual(await w.beat([alive, lost]), [1, 2]);
  }
  assert.ok(stored() > Date.now() + 299000);
  // The other home goes on, so the directory never falls quiet.
  if (restarted) w.restart(DIRECTORY);
  const end = restarted ? Date.now() + LIFE + MARGIN : w.given(lost);
  assert.ok(end <= Date.now() + LIFE + MARGIN);
  while (Date.now() < end + 3000) {
    assert.deepEqual(await w.beat([alive]), [1]);
    if (Date.now() < w.given(lost)) assert.ok(stored());
    await w.wait(3000);
  }
  assert.equal(stored(), undefined);
  assert.equal((await w.send({ op: "socketCounts" })).total, 1);
});
