// Drive the actual Room state encoder, with local sockets and a manual tick.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { venueMotion } from "../src/venue-motion.js";
import { MAX_PLAYERS } from "../src/protocol.js";

const code = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace("export class Room", "class Room");
const Room = runInNewContext(code + "\nRoom", { DurableObject: class {}, MAX_PLAYERS, venueMotion });
function fixture(count, receive) {
  const players = new Map();
  for (let id = 1; id <= count; id++)
    players.set(id, { id, ws: id, x: 0, y: 0, z: 0, yaw: 0, poseSeq: 0, zone: "emberden", body: "actor-" + id });
  return Object.assign(Object.create(Room.prototype), {
    players, capacity: Math.max(200, count), inspect: { count() {} }, scheduleFlush() {},
    send(ws, data) { return receive(ws, data) !== false; },
    tick() { this.dirty = true; this.snapshot(); }
  });
}
const ids = data => data.ps.filter((_, i) => !(i % 5));

test("rule: continuous motion at a single point cannot starve any of 1,000 guests, then drains to idle", () => {
  const seen = new Map();
  const r = fixture(1000, (ws, data) => {
    if (ws !== 1) return;
    const { ps } = JSON.parse(data);
    assert.ok(ps.length <= 96 * 5);
    for (let i = 0; i < ps.length; i += 5) seen.set(ps[i], ps[i + 4]);
  });
  let encodes = 0;
  const stateOf = r.stateOf.bind(r);
  r.stateOf = pick => { encodes++; return stateOf(pick); };
  r.venueRoster = { awaiting: () => false, welcome: () => assert.fail("unexpected repair") };
  for (let i = 1; i <= 12; i++) {
    for (const p of r.players.values()) p.yaw = i / 10;
    r.tick();
  }
  assert.equal(seen.size, 1000);
  assert.equal(encodes, 12);
  for (let i = 0; i < 12 && r.dirty; i++) r.snapshot();
  assert.equal(r.dirty, false);
  assert.ok([...seen.values()].every(yaw => yaw === 1.2));
  const before = r.venueMotion.stats();
  assert.ok(before.deferred > 0 && before.bytes > 0 && before.rows <= 96 * before.receivers);
  r.tick();
  assert.equal(r.venueMotion.stats().receivers, before.receivers);
  // A door can revoke a stationary pet without another input or pose sequence.
  const owner = r.players.get(2);
  owner.pet = [1, -7, 37, 0, 0];
  const changes = [];
  r.send = (id, data) => {
    if (id === 1) changes.push(JSON.parse(data));
    return true;
  };
  r.tick();
  owner.pet = owner.pet.slice();
  r.tick();
  owner.pet = undefined;
  r.tick();
  assert.deepEqual(changes.map(m => ids(m)), [[2], [2]]);
  assert.deepEqual(changes[0].pets, [2, 1, -7, 37, 0, 0]);
  assert.equal(changes[1].pets, undefined);
});

test("contract: packed delivery repairs one receiver and excludes unfinished crossings and private rows", () => {
  const repair = [], messages = [];
  const r = fixture(60, (ws, data) => {
    if (ws === 2) return false;
    if (ws === 1) messages.push(ids(JSON.parse(data)));
  });
  r.venueRoster = { awaiting: p => p.id === 3, welcome: p => repair.push(p.id) };
  r.players.get(4).suite = { index: 0, generation: 2 };
  r.tick();
  assert.deepEqual(repair, [2]);
  assert.equal(messages[0].length, 58);
  assert.ok(!messages[0].includes(3) && !messages[0].includes(4));
  r.players.get(5).x = 35;
  r.tick();
  assert.ok(messages.at(-1).includes(5));
});

test("contract: held chairs, late steps, server lifts, generation changes and replacement sockets", () => {
  const messages = [];
  const r = fixture(6, (ws, data) => { if (ws === 1 || ws === 7) messages.push(JSON.parse(data)); });
  const [a, b, c, d, e, f] = r.players.values();
  b.x = 28;
  c.pokerVoice = 8;
  d.suite = { index: 1, generation: 3 };
  e.suite = { index: 1, generation: 4 };
  f.held = true;
  r.tick();
  assert.deepEqual(ids(messages.pop()), [1, 6, 2, 3]);
  b.x++; c.yaw++; c.j = 1; c.f = 50;
  r.tick();
  assert.equal(messages.length, 0);
  assert.ok(r.dirty);
  r.snapshot(); r.snapshot();
  assert.deepEqual(ids(messages.pop()), [2]);
  a.pokerNear = 8;
  r.tick();
  assert.deepEqual(messages.pop().fuel, [3, 50]);
  a.pokerNear = null;
  c.y = -7.8;
  r.tick();
  assert.deepEqual(ids(messages.pop()), [3]);
  a.suite = d.suite;
  r.tick();
  assert.deepEqual(ids(messages.pop()), [1, 4]);
  a.ws = 7;
  r.tick();
  assert.deepEqual(ids(messages.pop()), [1, 4]);
  r.venueMotion.drop(d);
  r.players.set(d.id, { ...d, ws: 8, yaw: 2 });
  r.tick();
  assert.deepEqual(messages.pop().ps, [4, 0, 0, 0, 2]);
});

test("regression: a failed send does not consume another socket's cursor or leave a permanent timer", () => {
  let failed = 0, good = 0;
  const r = fixture(200, ws => {
    if (ws === 1) { failed++; return false; }
    if (ws === 2) good++;
  });
  r.tick();
  for (let i = 0; i < 5 && r.dirty; i++) r.snapshot();
  assert.equal(r.dirty, false);
  assert.equal(good, 3);
  assert.equal(failed, 3);
  assert.equal(r.venueMotion.stats().failures, 3);
});
