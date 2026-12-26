import { test } from "node:test";
import assert from "node:assert/strict";
import { advice, homeSeats, place, pressure } from "../src/partition-policy.js";

const sample = (at, cpu, seats = 1) => ({ at, cpu, seats, tickLate: .1, incoming: .1, outgoing: .1, backlog: 0, snapshotAge: .1 });

test("rule: stale telemetry, isolated spikes and gaps cannot split or merge a place", () => {
  const t = 100000;
  let p = pressure(null, sample(t, .85), t);
  assert.equal(advice(p, null, t, 0), "stay");
  assert.equal(advice(p, null, t + 6000, 0), "unknown");
  assert.equal(pressure(p, sample(t, .1), t), null);
  assert.equal(pressure(p, sample(t + 1, NaN), t + 1), null);
  assert.equal(pressure(null, sample(t, null), t), null);
  const partial = pressure(null, { ...sample(t, null), partial: true }, t);
  assert.equal(partial.quiet, null);
  assert.equal(partial.peak, .7);
  assert.equal(pressure(null, { ...sample(t, null), partial: true, backlog: 1 }, t).divert, t);
  assert.equal(pressure(null, sample(t, .9), t + 6000), null);
  p = pressure(p, sample(t + 10000, 1), t + 10000);
  assert.equal(advice(p, null, p.at, 0), "stay");
  for (let i = 1; i <= 2; i++) p = pressure(p, sample(p.at + 5000, .1, 26), p.at + 5000);
  assert.equal(advice(p, null, p.at, 0), "split");
  assert.equal(advice(p, null, p.at, p.at - 100), "stay");
  for (let i = 0; i < 3; i++) p = pressure(p, sample(p.at + 5000, .95), p.at + 5000);
  assert.equal(advice(p, null, p.at, p.at - 1), "divert");
  let q = null;
  for (let i = 0; i <= 36; i++) {
    p = pressure(p, sample(p.at + 5000, .1), p.at + 5000);
    q = pressure(q, sample(p.at, .1), p.at);
  }
  assert.equal(advice(p, null, p.at, 0), "stay");
  assert.equal(advice(p, q, p.at, 0), "merge");
});

test("rule: homes hold 32 unless HOME_SEATS is 64 exactly", () => {
  for (const [set, seats] of [[undefined, 32], ["48", 32], ["1000", 32], ["64", 64]]) assert.equal(homeSeats({ HOME_SEATS: set }), seats);
});

test("rule: keep a party together subject to headroom, drains and the final seat", () => {
  const pool = [{ owner: 1, seats: 25 }, { owner: 2, seats: 2 }, { owner: 3, seats: 0 }];
  assert.equal(place(pool, { party: 1, last: 2, near: 3 }), 1);
  pool[0].seats = 28;
  assert.equal(place(pool, { party: 1, last: 2, near: 3 }), 2);
  pool[1].drain = true;
  assert.equal(place(pool, { party: 1 }), 3);
  pool[0].seats = 31;
  assert.equal(place(pool, { from: 3 }), 1);
  pool[0].seats++;
  assert.equal(place(pool, { from: 3 }), 0);
});
