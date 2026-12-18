// Exercise the owner-facing transport contract with deterministic, in-process links only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { outsideSender, outsideDestination } from "../src/outside-motion.js";

const actor = (id, owner) => ({ id, generation: 1, session: "test-connection-" + id, owner, zone: "outside",
  state: "active", awaiting: false, expiresAt: 45000 });
const a = actor(1, 1), b = actor(2, 2), c = actor(3, 2);
const snapshot = { ok: true, epoch: 8, members: [a, b, c] };
const at = { x: 1, y: 0, z: 2, yaw: 0 };
const batch = (p, sequence) => ({ ok: true, accepted: [{ ...p, ...at, sequence }] });

test("contract: one batch serves both listeners, with independent cursors and no private session", () => {
  const dest = outsideDestination(snapshot, 2, [1, 2]);
  const packets = [];
  const send = outsideSender(snapshot, 1, () => ({ enqueue(p) { packets.push(p); return true; }, close() {} }));
  assert.equal(send.offer(batch(a, 1), 0), 1);
  send.tick(0);
  assert.equal(packets.length, 1);
  assert.equal(dest.receive(2, packets[0], 1), null);
  assert.ok(send.reply(dest.receive(1, packets[0], 1), 1));
  const row = dest.pick(b, 1, at)[0];
  assert.equal(row.id, a.id);
  assert.equal(Object.hasOwn(row, "session"), false);
  assert.equal(dest.pick(b, 2, at).length, 0);
  assert.equal(dest.pick(c, 2, at)[0].id, a.id);
  assert.equal(dest.pick({ ...c, generation: 2 }, 2, at), null);
  send.offer(batch(a, 2), 5);
  send.tick(49);
  send.offer(batch(a, 3), 50);
  send.tick(50);
  assert.equal(packets.length, 2);
  assert.ok(send.reply(dest.receive(1, packets[1], 50), 50));
  assert.equal(dest.pick(b, 68, at)[0].sequence, 3);
  assert.equal(send.stats.messages, 2);
  dest.close();
  assert.equal(dest.pick(b, 70, at), null);
  send.close();
});

test("rule: retire stale routes at transfer or expiry and never send a listener their own pose", () => {
  const old = outsideSender(snapshot, 1, () => ({ enqueue(p) { bytes = p; return true; }, close() {} }));
  let bytes;
  old.offer(batch(a, 1), 0);
  old.tick(0);
  const moved = { ...a, owner: 2, generation: 2 };
  const next = { ...snapshot, members: [moved, b, c], epoch: 9 };
  const dest = outsideDestination(next, 2, [2]);
  assert.equal(dest.receive(1, bytes, 20), null);
  const sender = outsideSender(next, 2, () => ({ enqueue(p) { bytes = p; return true; }, close() {} }));
  assert.equal(sender.offer(batch(a, 2), 20), 0);
  assert.equal(sender.offer(batch(moved, 2), 20), 1);
  sender.tick(20);
  assert.ok(sender.reply(dest.receive(2, bytes, 21), 21));
  assert.equal(dest.pick(moved, 21, at).length, 0);
  assert.equal(dest.pick(b, 21, at)[0].generation, 2);
  assert.equal(dest.pick(c, 45000, at), null);
  assert.equal(sender.offer(batch(moved, 3), 45000), 0);
  assert.ok(sender.closed);
  old.close();
  for (const patch of [{ zone: "emberden-aquarium" }, { suite: {} }, { awaiting: true }, { state: "held" }])
    assert.throws(() => outsideDestination({ ...snapshot, members: [{ ...a, ...patch }, b] }, 2, [1]), /assignment/);
});

test("rule: a blocked link backs off, repairs a lost final step, closes at idle and restarts from a baseline", () => {
  let closes = 0, blocked = true;
  const packets = [], dest = outsideDestination(snapshot, 2, [1]);
  const source = outsideSender(snapshot, 1, () => ({
    enqueue(p) { if (blocked) return false; packets.push(p); return true; },
    close() { closes++; }
  }));
  source.offer(batch(a, 1), 0);
  source.tick(0);
  assert.equal(closes, 1);
  blocked = false;
  source.tick(99);
  assert.equal(packets.length, 0);
  source.offer(batch(a, 2), 100);
  source.tick(100);
  assert.equal(packets.length, 1);
  source.tick(350);
  assert.ok(source.reply(dest.receive(1, packets[1], 350), 350));
  assert.equal(dest.pick(c, 350, at)[0].sequence, 2);
  source.tick(2350);
  assert.equal(closes, 2);
  source.tick(3000);
  assert.equal(packets.length, 2);
  source.offer(batch(a, 3), 3001);
  source.tick(3001);
  const fresh = outsideDestination(snapshot, 2, [1]);
  assert.ok(source.reply(fresh.receive(1, packets[2], 3002), 3002));
  assert.equal(fresh.pick(c, 3002, at)[0].sequence, 3);
  assert.equal(source.stats.opens, 3);
  source.close();
});
