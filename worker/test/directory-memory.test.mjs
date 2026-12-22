// What the directory keeps in memory between heartbeats: how many members each owner has, and with LEASE_AHEAD_MS
// each owner's load reading. The real directory, owners and book over SQLite.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { MovementBook } from "../src/movement-book.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementControl, MovementDirectory, MovementOwner } = await import("../src/movement-directory.js");

function storage() {
  const db = new DatabaseSync(":memory:"), ran = [];
  return {
    db, ran, sql: { exec(text, ...args) {
      ran.push(text);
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

test("rule: the counts kept between heartbeats are the stored ones after every change, a rolled-back one too", () => {
  const disk = storage(), book = new MovementBook(disk, 4, 120000), held = new Map();
  let now = 100000, seed = 11, moves = 0, undone = 0;
  const pick = n => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) % n;
  const command = q => {
    disk.fail = pick(6) === 0;
    try { return book.command(q, now); } catch (e) { assert.equal(e.message, "rolled back"); undone++; return { ok: false }; } finally { disk.fail = false; }
  };
  for (let i = 0; i < 3000; i++) {
    now += pick(4) ? 200 : 4000;
    const id = 1 + pick(40), p = held.get(id), key = p && { id, session: p.session, generation: p.generation, owner: p.owner };
    const row = book.row(id, now);
    if (row) held.set(id, { ...row });
    else held.delete(id);
    const step = pick(8), to = 1 + pick(4), transfer = "transfer-of-this-step-" + i;
    if (!row) command({ op: "admit", id, session: "a-connection-key-" + id + "-" + i, body: "ooga-" + id, replace: 0, zone: "outside" });
    else if (key && step < 3) command({ op: "renew", owner: key.owner, members: [key] });
    else if (key && step === 3) command({ ...key, op: "hold" });
    else if (key && step === 4) command({ ...key, op: "resume" });
    else if (key && step === 5) command({ ...key, op: "release" });
    else if (key) {
      const r = command({ ...key, op: "reserve", destination: to, transfer });
      assert.deepEqual(book.counted(), book.pool());
      const q = { ...key, transfer, destination: to };
      if (r.ok && step === 6) command({ ...q, op: "cancel" });
      else if (r.ok && pick(3)) {
        const ready = command({ ...q, op: "prepare", ticket: r.ticket });
        const done = ready.ok && command({ ...q, op: "commit", ready: ready.ready, sequence: 1, action: 0, motion: { x: 1, y: 0, z: 1, yaw: 0 } });
        if (done?.ok) { moves++; command({ ...key, owner: done.owner, generation: done.generation, op: "confirm", transfer }); }
      }
    }
    assert.deepEqual(book.counted(), book.pool());
  }
  assert.ok(undone > 200 && moves > 20, JSON.stringify({ undone, moves }));
});

function world(t, switches) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const disks = new Map(), objects = new Map();
  const disk = name => disks.get(name) ?? disks.set(name, storage()).get(name);
  const open = (Kind, name) => objects.get(name) ??
    objects.set(name, new Kind({ id: { name }, storage: disk(name), blockConcurrencyWhile: fn => fn() }, env)).get(name);
  const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", ...switches,
    MOVEMENT: { getByName: name => open(MovementDirectory, name) }, MOVEMENT_OWNERS: { getByName: name => open(MovementOwner, name) } };
  const control = new MovementControl({}, env), members = [], seats = [];
  return {
    control, members, directory: disk("outside-v1"), restart: () => objects.delete("outside-v1"),
    async join(id) {
      const a = await control.command({ op: "socketRoute", id, login: "u" + id, display: "U" });
      const seat = { id, home: a.home, key: a.key, revision: 0 }, session = "memory-connection-" + id;
      assert.ok((await control.command({ op: "socketVerify", ...seat })).ok);
      const lease = await control.command({ op: "admit", id, session, body: "ooga-" + id, replace: 0, zone: "outside", seat });
      seats.push(seat);
      if (lease.owner !== 1) return;
      members.push({ ...lease, session, movable: true });
      await control.input(1, [{ ...members.at(-1), sequence: 1, x: id, y: 0, z: 0, yaw: 0 }]);
    },
    // One heartbeat a second at this load.
    async beat(load) {
      t.mock.timers.tick(1000);
      await control.command({ op: "socketRenew", seats });
      const sample = { at: Date.now(), cpu: load, tickLate: 0, incoming: 0, outgoing: 0, backlog: 0, snapshotAge: 0 };
      const a = await control.command({ op: "renew", owner: 1, members, sample });
      assert.ok(a.ok);
      return a;
    }
  };
}

for (const kept of [true, false]) test("rule: a busy owner is split after ten seconds of pressure, with its readings " +
  (kept ? "in memory and the wait begun again by a restart" : "stored and the wait kept by a restart"), async t => {
  const w = world(t, kept ? { LEASE_AHEAD_MS: "120000" } : {});
  for (let id = 1; w.members.length < 4; id++) await w.join(id);
  await w.beat(.1);
  w.directory.ran.length = 0;
  for (let i = 0; i < 6; i++) assert.equal((await w.beat(.95)).moved, undefined);
  assert.equal(w.directory.ran.filter(q => q.startsWith("insert into pressure")).length, kept ? 0 : 6);
  // Nobody joined or left, so no heartbeat after the first counted the members again.
  assert.equal(w.directory.ran.filter(q => /count\(\*\) as n from member/.test(q)).length, 0);
  w.restart();
  let more = 0, moved;
  while (!moved && more < 20) { moved = (await w.beat(.95)).moved; more++; }
  assert.ok(moved.ok && moved.owner !== 1);
  assert.equal(more, kept ? 11 : 5);
});

test("rule: the pages that could run the crew are chosen the same way from memory as from storage, and a restart costs one report", async t => {
  const answers = [];
  for (const ahead of ["", "120000"]) {
    const w = world(t, ahead ? { LEASE_AHEAD_MS: ahead } : {}), seats = new Map(), got = [];
    const send = q => w.control.command(q), venue = "emberden-casino";
    for (let id = 1; id <= 30; id++) {
      const a = await send({ op: "socketRoute", id, login: "u" + id, display: "U" });
      seats.set(id, { id, home: a.home, key: a.key, revision: 0 });
      assert.ok((await send({ op: "socketVerify", ...seats.get(id) })).ok);
    }
    const near = [...seats.values()].filter(s => s.home === 1).map(s => s.id), far = [...seats.values()].find(s => s.home === 2).id;
    const report = async id => {
      const r = await send({ op: "socketHub", ...seats.get(id), term: String(id).padStart(36, "t"), roster: "", viewers: 2, crew: 1, props: 1, followsCrew: true });
      got.push({ ...r, epoch: r.epoch?.slice(0, 36), until: r.until && r.until - Date.now() });
      return r;
    };
    w.directory.ran.length = 0;
    assert.equal((await report(near[0])).id, near[0]);
    assert.ok(w.directory.alarm <= Date.now() + 9000, "An unanswered claim still ends");
    assert.deepEqual((await report(far)).homes.map(h => h.home), [1, 2]);
    // The host's own page went quiet: its claim ends in nine seconds.
    for (let i = 0; i < 4; i++) { t.mock.timers.tick(2500); await report(far); }
    assert.equal((await report(near[0])).id, far);
    await send({ op: "socketHub", home: 2, id: 0 });
    assert.equal((await report(near[0])).id, near[0]);
    const { source, revision } = await send({ op: "socketVerify", ...seats.get(near[0]) });
    assert.ok((await send({ op: "socketMove", ...seats.get(near[0]), source, revision, destination: venue })).ok);
    assert.equal((await report(far)).id, far);
    assert.ok((await send({ op: "socketRevoke", id: far })).ok);
    assert.equal((await report(near[1])).id, near[1]);
    assert.equal(w.directory.ran.some(q => /^(insert|delete).*hub_home/.test(q)), !ahead);
    w.restart();
    assert.equal((await report(near[1])).id, near[1]);
    answers.push(got);
    t.mock.timers.reset();
  }
  assert.deepEqual(answers[0], answers[1]);
});
