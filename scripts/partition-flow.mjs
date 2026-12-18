// Offline integration for #1485–#1487. Use a combined checkout or supply the two trusted
// local checkout roots as arguments, movement first, delivery second. No credentials or sockets.
import "../worker/test/cloudflare-host.mjs";
import { InteractionBook } from "../worker/src/interaction-book.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const { DatabaseSync } = await import("node:sqlite");
const source = (root, file) => import(pathToFileURL(resolve(root, "worker/src", file)).href);
const [owners = ".", motion = "."] = process.argv.slice(2);
const { MovementDirectory, MovementControl, MovementOwner } = await source(owners, "movement-directory.js");
const { MovementBook } = await source(owners, "movement-book.js");
const { outsideSender, outsideDestination } = await source(motion, "outside-motion.js");

const objects = new Map();
function context(name) {
  if (!objects.has(name)) {
    const db = new DatabaseSync(":memory:");
    const storage = {
      sql: { exec(query, ...args) {
        const rows = db.prepare(query).all(...args);
        return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
      } },
      transactionSync(fn) {
        db.exec("begin");
        try { const result = fn(); db.exec("commit"); return result; }
        catch (error) { db.exec("rollback"); throw error; }
      },
      async getAlarm() { return this.alarm ?? null; },
      async setAlarm(at) { this.alarm = at; }
    };
    objects.set(name, { storage, id: { name }, blockConcurrencyWhile: fn => fn() });
  }
  return objects.get(name);
}

const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1",
  MOVEMENT: { getByName: name => new MovementDirectory(context(name), env) },
  MOVEMENT_OWNERS: { getByName: name => new MovementOwner(context(name), env) } };
const service = new MovementControl({}, env);
const storage = context("outside-v1").storage;
const encounters = new InteractionBook(storage, new MovementBook(storage));
const command = q => service.command(q);
const pose = { x: 1, y: 0, z: 0, yaw: 0 };

for (const id of [1, 2]) {
  const a = await command({ op: "admit", id, session: "synthetic-player-" + id, zone: "outside", body: "test-" + id, replace: 0 });
  assert.ok(a.ok);
}
const before = await command({ op: "snapshot" });
const [a, b] = before.members;
assert.notEqual(a.owner, b.owner);
const step = { step: 1, at: Date.now(), actors: new Map(), props: new Map([[0, { ...pose, version: 0 }]]), clear: () => true };
for (const p of [a, b]) {
  const batch = await service.input(p.owner, [{ ...p, ...pose, sequence: 1 }]);
  assert.equal(batch.accepted.length, 1);
  step.actors.set(p.id, { ...p, ...batch.accepted[0] });
}
const grab = p => ({ ...p, op: "grab", step: 1, version: 0, slot: 0, action: 1 });
const act = q => encounters.command(q, null, step, step.at);
const receipt = act(grab(a));
assert.equal(receipt.holder, a.id);
assert.equal(act(grab(b)).code, "version");

async function deliver(snapshot, actor, observer) {
  const view = outsideDestination(snapshot, observer.owner, [actor.owner]);
  const now = Date.now();
  let packet;
  const sender = outsideSender(snapshot, actor.owner, () => ({ enqueue(p) { packet = p; return true; }, close() {} }));
  sender.offer(await service.baseline(actor.owner), now);
  sender.tick(now);
  assert.ok(sender.reply(view.receive(actor.owner, packet, now), now));
  const rows = view.pick(observer, now, pose);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, actor.id);
  assert.equal(rows[0].generation, actor.generation);
  assert.equal(rows[0].sequence, 1);
  assert.equal("session" in rows[0], false);
  view.close();
  sender.close();
}
await deliver(before, a, b);
const move = { ...a, op: "move", destination: b.owner, transfer: crypto.randomUUID() };
const first = await command(move);
assert.equal(first.action, 1);
assert.equal((await command(move)).generation, first.generation);
assert.equal((await service.input(a.owner, [{ ...a, ...pose, sequence: 2 }])).accepted.length, 0);
assert.equal(act(grab(a)).code, "owner");
const after = await command({ op: "snapshot" });
assert.ok(after.epoch > before.epoch);
const [moved, observer] = after.members;
assert.equal(moved.owner, observer.owner);
await deliver(after, moved, observer);
assert.deepEqual(act(grab(moved)), { ...receipt, replay: true });
for (const p of after.members) assert.ok((await command({ ...p, op: "release" })).ok);
encounters.sweep(Date.now());
assert.equal(encounters.prop(0, Date.now()).holder, null);
assert.ok((await command({ op: "counts" })).owners.every(p => p.seats === 0));
console.log("Passed two-owner delivery, contested grab, stationary handoff, stale rejection, receipt recovery and drain.");
