// The isolated #1486 protocol. Exercise real binary frames without a Worker, client or network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { publisher, receiver, subscription } from "../src/motion-batches.js";
import { motionView } from "../src/motion-interest.js";

const player = (id, extra = {}) => ({ id, generation: 1, owner: 1, session: "private-" + id, admitted: true,
  zone: "outside", frame: "island", suite: null, sequence: 0, x: id / 10, y: 0, z: 0, yaw: 0, ...extra });
const listener = player(1001, { x: 0 });
const route = (players, epoch = 1, who = listener) => subscription(epoch, who, players);

test("contract: absolute poses preserve Room bounds, wrapped turns and safe ids without carrying a session", () => {
  const people = [player(Number.MAX_SAFE_INTEGER, { x: -360, y: -130, z: 360, yaw: Math.PI, sequence: Number.MAX_SAFE_INTEGER }),
    player(2, { x: 359.9997, y: 100, z: -359.999, yaw: -2.7 }), player(3, { x: -0.0005, y: -0.8, z: 0.0004, yaw: 17 })];
  const source = publisher(route(people), 1);
  const publicRows = people.map(p => ({ ...p, session: undefined })).reverse();
  const remote = receiver(route(publicRows), 1);
  assert.throws(() => publisher(route(publicRows), 1));
  for (const p of people) assert.ok(source.offer(p));
  const bytes = source.flush(0);
  assert.equal(bytes.byteLength, 16 + 21 * 3);
  assert.equal(Buffer.from(bytes).includes("private-"), false);
  assert.ok(source.ack(remote.receive(bytes), 0));
  for (const p of people) {
    const was = remote.rows.find(row => row.id === p.id);
    for (const k of ["x", "y", "z"]) assert.ok(Math.abs(was[k] - p[k]) <= 0.000501);
    assert.ok(Math.abs(Math.sin((was.yaw - p.yaw) / 2)) < 0.000025);
    assert.equal(was.sequence, p.sequence);
    assert.equal("session" in was, false);
  }
  assert.equal(source.flush(3000), null);
});

test("rule: bad final rows, unknown versions and wrong-owner batches cannot partially apply", () => {
  const list = [player(1), player(2)], sub = route(list);
  const source = publisher(sub, 1), remote = receiver(sub, 1);
  for (const p of list) source.offer(p);
  const packet = source.flush(0);
  for (const corrupt of [d => d.setUint8(0, 2), d => d.setUint8(1, 2), d => d.setUint16(37, 0, true),
    d => d.setFloat64(39, NaN, true), d => d.setInt8(49, 100)]) {
    const bytes = packet.slice(0);
    corrupt(new DataView(bytes));
    assert.equal(remote.receive(bytes), null);
    assert.equal(remote.rows[0].sequence, -1);
  }
  assert.equal(remote.receive(packet.slice(0, -1)), null);
  assert.ok(remote.receive(packet));
  assert.equal(remote.changed.length, list.length);
  assert.equal(remote.receive(packet), null);
  assert.deepEqual(remote.changed, []);
  source.resync();
  assert.ok(remote.receive(source.flush(50)));
  assert.deepEqual(remote.changed, []);
  assert.ok(source.offer({ ...list[1], sequence: 1, x: 7 }));
  assert.ok(remote.receive(source.flush(100)));
  assert.deepEqual(remote.changed.map(p => p.id), [list[1].id]);
});

test("rule: reject stale ownership, scope and sequences, coalesce updates and fence the old stream", () => {
  const a = player(1), b = player(1, { owner: 2, generation: 2, session: "replacement" });
  const old = publisher(route([a]), 1);
  old.offer(a);
  const prior = old.flush(0), sub = route([b], 2), next = publisher(sub, 2), remote = receiver(sub, 2);
  for (const bad of [a, { ...b, session: a.session }, { ...b, generation: 1 }, { ...b, owner: 1 },
    { ...b, zone: "emberden" }, { ...b, x: 361 }, { ...b, yaw: NaN }]) assert.equal(next.offer(bad), false);
  assert.ok(next.offer(b));
  assert.ok(next.offer({ ...b, sequence: 2, x: 7 }));
  assert.equal(next.offer({ ...b, sequence: 1 }), false);
  assert.equal(remote.receive(prior), null);
  const packet = next.flush(0);
  assert.equal(packet.byteLength, 37);
  assert.equal(receiver(route([b], 3), 2).receive(packet), null);
  remote.receive(packet);
  assert.equal(remote.rows[0].x, 7);
  old.close();
  assert.equal(old.flush(1000), null);
  assert.throws(() => route([a, b]));
});

test("contract: repair a missing middle batch, lost last step and a sleeping receiver, then stop retrying", () => {
  const a = player(1), sub = route([a]), source = publisher(sub, 1), remote = receiver(sub, 1);
  const step = n => { source.offer({ ...a, sequence: n, x: n }); return source.flush(50 * n); };
  source.ack(remote.receive(step(0)), 0);
  const lost = step(1);
  assert.ok(remote.receive(step(2)).baseline);
  assert.ok(remote.receive(lost).baseline);
  source.resync();
  const repaired = source.flush(105);
  assert.ok(source.ack(remote.receive(repaired), 110));
  assert.equal(remote.rows[0].x, 2);
  step(3);
  assert.equal(source.repairAt, 400);
  const final = source.flush(400);
  assert.ok(source.ack(remote.receive(final), 401));
  assert.equal(remote.rows[0].x, 3);
  assert.equal(source.repairAt, Infinity);
  const fresh = receiver(sub, 1);
  source.offer({ ...a, sequence: 4 });
  assert.ok(fresh.receive(source.flush(450)).baseline);
  for (let i = 0; i < 3; i++) assert.ok(source.flush(source.repairAt));
  assert.equal(source.flush(source.repairAt), null);
  assert.ok(source.closed);
});

test("rule: unauthorized bodies never reach a slot, even if prioritized across a suite boundary", () => {
  const who = player(1001, { zone: "emberden-aquarium", frame: "gallery", suite: { index: 0, generation: 2 } });
  const allowed = { ...who, id: 1 };
  assert.throws(() => route([allowed], 1, { ...who, admitted: false }));
  const sub = route([allowed, { ...allowed, id: 2, suite: null }, { ...allowed, id: 3, suite: { index: 0, generation: 1 } },
    { ...allowed, id: 4, admitted: false }, { ...allowed, id: 5, frame: "other" }, { ...allowed, id: 6, suite: undefined },
    who, player(7)], 1, who);
  const sender = publisher(sub, 1), view = motionView(sub);
  assert.equal(sub.owners.get(1).length, 1);
  assert.equal(sender.offer({ ...allowed, id: 2 }), false);
  sender.offer(allowed);
  const packet = sender.flush(0);
  view.receive(1, packet);
  assert.deepEqual(view.pick(0, who, new Set([2, 3, 4])).map(p => p.id), [1]);
  view.close();
  assert.equal(view.receive(1, packet), null);
  assert.equal(view.pick(1, who, null, -1).length, 0);
});

test("rule: 199 peers share one tier budget across seven owners and the furthest still gets a final step", () => {
  const players = Array.from({ length: 199 }, (_, i) => player(i + 1, { owner: 1 + Math.floor(i / 32) }));
  const sub = route(players), view = motionView(sub), senders = new Map();
  for (const owner of sub.owners.keys()) senders.set(owner, publisher(sub, owner));
  const update = tick => {
    for (const p of players) senders.get(p.owner).offer({ ...p, sequence: tick, yaw: tick });
    for (const [owner, source] of senders) {
      const now = tick * 1000 / 30;
      source.ack(view.receive(owner, source.flush(now)), now);
    }
  };
  let count = 0;
  for (let tick = 0; tick < 30; tick++) {
    update(tick);
    count += view.pick(tick, listener).length;
  }
  assert.equal(count, 767);
  update(30);
  view.pick(30, listener);
  update(31);
  assert.ok(view.pick(31, listener, new Set([199])).some(p => p.id === 199));
  assert.ok(view.due < Infinity);
  assert.ok(view.pick(60, listener).some(p => p.id === 198 && p.sequence === 31));
  assert.equal(view.due, Infinity);
});

test("rule: every rate keeps its share of a large crowd, also right after the listener jumps", () => {
  const players = Array.from({ length: 299 }, (_, i) => player(i + 1, { owner: 1 + Math.floor(i / 32) }));
  const sub = route(players), view = motionView(sub), senders = new Map(), who = { ...listener };
  for (const owner of sub.owners.keys()) senders.set(owner, publisher(sub, owner));
  let tick = 0, got;
  // How many rows each of the next ticks sends. Everybody moves all the time.
  const run = (ticks = 30) => {
    const counts = [];
    got = new Map();
    for (const end = tick + ticks; tick < end; tick++) {
      for (const p of players) senders.get(p.owner).offer({ ...p, sequence: tick, yaw: tick });
      for (const [owner, source] of senders) source.ack(view.receive(owner, source.flush(tick * 1000 / 30)), tick * 1000 / 30);
      const rows = view.pick(tick, who);
      counts.push(rows.length);
      for (const p of rows) got.set(p.id, (got.get(p.id) || 0) + 1);
    }
    return counts;
  };
  const sum = counts => counts.reduce((a, b) => a + b);
  // 12 at 15 a second, 20 at 10, 40 at 5, 60 at 2 and the other 167 at 1.
  assert.equal(sum(run()), 867);
  const usual = run();
  assert.deepEqual([1, 12, 13, 32, 33, 72, 73, 132, 133, 299].map(id => got.get(id)), [15, 15, 10, 10, 5, 5, 2, 2, 1, 1]);
  // Straight up: everybody is further off and nobody has changed places, so nothing is sent early.
  run(1);
  who.y = 90;
  assert.deepEqual(run(29), usual.slice(1));
  who.y = 0;
  for (const x of [5000, -40, 15]) {
    who.x = x;
    run();
    assert.equal(sum(run()), 867, "at " + x);
  }
  // In the middle of the row, the nearest are on both sides.
  assert.deepEqual([150, 154, 147, 160, 141, 165, 118, 90, 210, 80, 299].map(id => got.get(id)), [15, 15, 15, 10, 10, 10, 5, 2, 2, 1, 1]);
});

test("rule: a different table reveals a changed chair spot only, even for a targeted player", () => {
  const seat = player(2, { zone: "emberden", pokerVoice: 0 }), who = player(1, { zone: "emberden", pokerVoice: 1 });
  const sub = route([seat], 1, who), source = publisher(sub, 1), view = motionView(sub);
  for (const [sequence, x, expected] of [[0, 2, 1], [1, 2, 0], [2, 3, 1]]) {
    source.offer({ ...seat, x, yaw: sequence, sequence });
    source.ack(view.receive(1, source.flush(sequence * 50)), sequence * 50);
    assert.equal(view.pick(sequence * 2, who, new Set([2])).length, expected);
  }
  // A shared source also carries turns, for whoever sits at that table. This view leaves them out by itself.
  const shared = publisher(route([seat], 1, { ...who, pokerVoice: 0 }), 1), apart = motionView(sub);
  for (const [sequence, x, expected] of [[0, 2, 1], [1, 2, 0], [2, 3, 1]]) {
    shared.offer({ ...seat, x, yaw: sequence, sequence });
    const ack = apart.receive(1, shared.flush(sequence * 50));
    assert.ok(shared.ack(ack, sequence * 50));
    assert.equal(apart.pick(sequence * 2, who).length, expected);
  }
});

test("regression: a sample that comes after a whole replay still tells the listener its player is elsewhere (#2014)", () => {
  const p = player(1), sub = route([p]), source = publisher(sub, 1), view = motionView(sub), me = { ...listener };
  // The page still has this player from the view before. The new graph has no sample of them yet.
  assert.deepEqual(view.pick(0, me, null, -1), []);
  source.offer({ ...p, sequence: 1, look: "byzantine-keep;" });
  view.receive(1, source.flush(0));
  assert.deepEqual(view.pick(1, me).map(q => q.id), [1]);
  source.offer({ ...p, sequence: 2, x: 5, look: "byzantine-keep;" });
  view.receive(1, source.flush(100));
  assert.deepEqual(view.pick(40, me), [], "Once is enough");
});
