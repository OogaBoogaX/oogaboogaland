// Exercise the staging authority over real SQLite in memory. The stub supplies only the Workers host surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readJsonc } from "./cloudflare-host.mjs";
import { MovementBook } from "../src/movement-book.js";
const { DatabaseSync } = await import("node:sqlite");
const { default: worker, MovementControl, MovementDirectory } = await import("../src/movement-directory.js");

function storage() {
  const db = new DatabaseSync(":memory:");
  return {
    db, sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const answer = fn(); db.exec("commit"); return answer; }
      catch (e) { db.exec("rollback"); throw e; }
    },
    async setAlarm(at) { this.alarm = at; }
  };
}
const admit = id => ({ op: "admit", id, session: "test-connection-" + id, body: "fixture-" + id, replace: 0, zone: "outside" });
const move = p => ({ ...p, session: admit(p.id).session, transfer: crypto.randomUUID(), destination: p.owner === 1 ? 2 : 1 });
const final = { sequence: 107, action: 23, motion: { x: 3, y: 1, z: 2, yaw: 0 } };
const book = (count = 2) => {
  const disk = storage();
  let now = 100000, b = new MovementBook(disk, count);
  const send = q => b.command(q, now);
  return { disk, send, counts: () => send({ op: "counts" }).owners, wait(ms) { now += ms; }, wake() { b = new MovementBook(disk, count); } };
};

test("contract: outside only, one character claim across owners and one authoritative generation per tab", () => {
  const { send, counts } = book();
  assert.equal(send({ ...admit(1), zone: "emberden-p1" }).code, "ineligible");
  const a = send(admit(1));
  assert.ok(a.ok);
  assert.deepEqual(send(admit(1)), a);
  assert.equal(send({ ...admit(2), body: "gorilla:FIXTURE-1" }).code, "claimed");
  const m = move(a);
  assert.ok(send({ ...m, op: "reserve" }).ok);
  const replace = { ...admit(1), session: "another-session-1", replace: a.generation };
  const next = send(replace);
  assert.ok(next.generation > a.generation);
  assert.equal(send({ ...m, op: "release" }).code, "stale");
  assert.equal(send(admit(1)).code, "stale");
  assert.deepEqual(counts().map(o => o.pending), [0, 0]);
  assert.equal(send({ op: "read", id: 1, session: m.session }).code, "stale");
});

test("rule: one final seat, even with holds, travellers and duplicate reservations", () => {
  const { send, counts, wait } = book();
  const players = Array.from({ length: 62 }, (_, i) => send(admit(i + 1)));
  const [a, b] = players.filter(p => p.owner === 1).map(move);
  const [c, d] = players.filter(p => p.owner === 2).map(move);
  send({ ...c, op: "hold" });
  send({ ...d, op: "travel" });
  const ask = { ...a, op: "reserve" }, ticket = send(ask);
  assert.ok(ticket.ok);
  assert.deepEqual(send(ask), ticket);
  assert.equal(send({ ...b, op: "reserve" }).code, "full");
  assert.deepEqual(counts()[1], { owner: 2, seats: 32, active: 29, held: 1, returning: 1, pending: 1 });
  assert.equal(send(admit(63)).owner, 1);
  assert.equal(send(admit(64)).code, "full");
  wait(5000);
  assert.equal(send({ ...ask, ...ticket, op: "prepare" }).code, "missing");
  assert.equal(send({ ...ask, op: "read" }).owner, 1);
  assert.equal(send(admit(64)).owner, 2);
  const back = send({ ...c, op: "resume" });
  assert.ok(back.generation > c.generation);
  assert.equal(send({ ...c, op: "release" }).code, "stale");
  wait(55000);
  assert.deepEqual(counts().map(o => o.seats), [0, 0]);
});

test("contract: consume a place grant once, survive a lost commit reply and reject delayed source writes", () => {
  const { send, wake, counts } = book();
  const q = move(send(admit(1)));
  const { ticket } = send({ ...q, op: "reserve" });
  wake();
  const prepare = { ...q, op: "prepare", ticket };
  assert.equal(send({ ...prepare, destination: 1 }).code, "missing");
  assert.equal(send({ ...prepare, session: admit(2).session }).code, "stale");
  assert.equal(send({ ...prepare, ticket: "bogus" }).code, "ticket");
  const { ready } = send(prepare);
  assert.ok(ready);
  assert.equal(send(prepare).code, "ticket");
  wake();
  const commit = { ...q, op: "commit", ready, ...final };
  assert.equal(send({ ...commit, ready: null }).code, "unprepared");
  assert.equal(send({ ...commit, motion: { ...final.motion, x: 1000 } }).code, "checkpoint");
  assert.equal(send({ ...q, op: "read" }).owner, q.owner);
  const result = send(commit);
  assert.ok(result.ok && result.awaiting && result.generation > q.generation);
  assert.equal(result.owner, q.destination);
  wake();
  assert.deepEqual(send(commit), result);
  assert.equal(send({ ...commit, owner: result.owner }).code, "stale");
  assert.deepEqual(send({ ...q, op: "read" }).motion, final.motion);
  assert.deepEqual(counts().map(o => o.seats), [0, 1]);
  assert.equal(send({ ...q, op: "cancel" }).code, "stale");
  assert.deepEqual(send({ op: "renew", owner: 1, members: [q] }).accepted, []);
  const target = { ...result, session: q.session, transfer: q.transfer };
  assert.equal(send({ ...target, op: "reserve" }).code, "confirm-first");
  assert.ok(send({ ...target, op: "confirm" }).ok);
  wake();
  assert.equal(send({ ...target, op: "read" }).motion, undefined);
  assert.ok(send({ ...target, op: "confirm" }).ok);
  assert.deepEqual(send({ op: "renew", owner: 2, members: [target] }).accepted, [1]);
});

test("rule: cancellation keeps the old writer and a failed transaction rolls back both the ticket and the revision", () => {
  const { send, disk, wake, counts } = book();
  const q = move(send(admit(1)));
  const ask = { ...q, op: "reserve" };
  const ticket = send(ask).ticket;
  assert.ok(send({ ...q, op: "cancel" }).ok);
  const retry = send(ask);
  assert.notEqual(retry.ticket, ticket);
  assert.equal(send({ ...q, op: "prepare", ticket }).code, "ticket");
  const { ready } = send({ ...q, op: "prepare", ticket: retry.ticket });
  disk.db.exec("create trigger reject_move before update of owner on member begin select raise(abort, 'disk failure'); end");
  const commit = { ...q, op: "commit", ready, ...final };
  assert.throws(() => send(commit), /disk failure/);
  disk.db.exec("drop trigger reject_move");
  wake();
  assert.deepEqual(counts().map(o => o.seats), [1, 1]);
  assert.equal(send({ ...q, op: "read" }).owner, q.owner);
  assert.equal(send(commit).generation, q.generation + 1);
});

test("contract: a packed crowd shares one place across several bounded owners", () => {
  for (const [n, owners] of [[200, 7], [500, 16], [1000, 32]]) {
    const { send, counts } = book(owners);
    for (let i = 1; i <= n; i++) assert.equal(send(admit(i)).zone, "outside");
    const list = counts();
    assert.ok(list.every(o => o.seats > 0 && o.seats <= 32));
    assert.equal(list.reduce((sum, o) => sum + o.active, 0), n);
  }
});

test("rule: an unconfirmed transfer cannot renew or become a permanent seat, even across a restart", () => {
  const { send, wait, wake, counts } = book();
  const q = move(send(admit(4)));
  const { ticket } = send({ ...q, op: "reserve" });
  const { ready } = send({ ...q, op: "prepare", ticket });
  const after = send({ ...q, op: "commit", ready, ...final });
  const target = { ...after, session: q.session };
  wait(30000);
  assert.deepEqual(send({ op: "renew", owner: after.owner, members: [target] }).accepted, []);
  assert.equal(send({ ...target, op: "hold" }).code, "confirm-first");
  wake();
  wait(15000);
  assert.equal(send({ ...q, op: "read" }).code, "stale");
  assert.deepEqual(counts().map(o => o.seats), [0, 0]);
  const again = send(admit(4));
  assert.ok(again.generation > after.generation);
  assert.equal(send({ ...target, op: "release" }).code, "stale");
});

test("contract: isolated staging binding is off by default, production and alternate authority names fail closed", async () => {
  const config = readJsonc(new URL("../../wrangler.movement.staging.jsonc", import.meta.url));
  assert.equal(config.workers_dev, false);
  assert.equal((await worker.fetch()).status, 404);
  const ctx = { id: { name: "outside-v1" }, storage: storage() };
  const env = { ...config.vars, MOVEMENT: { getByName(name) { assert.equal(name, ctx.id.name); return new MovementDirectory(ctx, env); } } };
  const service = new MovementControl(ctx, env);
  assert.equal((await service.command(admit(1))).code, "disabled");
  env.MOVEMENT_PILOT = "1";
  const active = await service.command(admit(1));
  assert.ok(active.ok && ctx.storage.alarm === active.expiresAt);
  assert.deepEqual(await service.command(admit(1)), active);
  ctx.id.name = "other";
  assert.equal((await new MovementDirectory(ctx, env).command(admit(2))).code, "disabled");
  env.ENVIRONMENT = "production";
  assert.equal((await service.command(admit(1))).code, "disabled");
});
