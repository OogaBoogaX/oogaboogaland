// ShipWars' rules (src/js/keep-shipwars.js): joining, the fleets it deals and their computer captains, hits the server
// checks, sinks and respawns, the Halvings, the shards and the result the leaderboard keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import "../../src/js/keep-layout.js";
import "../../src/js/keep-shipwars.js";
import "../../src/js/keep-progress.js";
import "../../src/js/keep-sea-sim.js";
import { keep } from "../src/games/keep.js";

const L = globalThis.BL.keepLayout, SW = globalThis.BL.keepShipWars, S = L.SHIPWARS, A = S.arena, P = SW.PHASE, T = SW.T;
const run = (m, seconds, dt = 0.1) => { for (let i = 0; i < Math.round(seconds / dt); i++) m.step(dt); };
// Every captain's page says its ship lies still, so no computer sails her, and every player's says it runs.
const hold = (m) => { for (const w of m.ships) { if (w.captain && w.sink < 0) { m.move(w.captain, w.s, w.x, w.z, w.yaw, 0); w.movedAt = -1; } for (const id of w.crew) m.here(id); } };
const held = (m, seconds, dt = 0.1) => { for (let i = 0; i < Math.round(seconds / dt); i++) { hold(m); m.step(dt); } };
// A match begun with `a` players for FIAT (ids 1..a) and `b` for BITCOIN (ids 101..). `quiet`: no shards, and the ships
// computers sail lie sunk for good, so a check has the sea to itself.
const battle = (a, b, seed = 7, quiet = true) => {
  const m = SW.create({ seed }), ids = [];
  for (let i = 0; i < a; i++) { assert.ok(m.join(1 + i, 0, "p" + (1 + i))); ids.push(1 + i); }
  for (let i = 0; i < b; i++) { assert.ok(m.join(101 + i, 1, "p" + (101 + i))); ids.push(101 + i); }
  for (const id of ids) m.ready(id, true);
  run(m, T.countdown + 0.3);
  assert.equal(m.phase, P.battle);
  if (quiet) { for (const o of m.debug.shards) { o.on = false; o.wait = 1e9; } for (const w of m.ships) if (!w.captain) { w.sink = 0; w.back = 1e9; } }
  hold(m);
  return m;
};
const shipsOf = (m, f) => m.ships.filter((w) => w.f === f);
// Puts ship `w` at (x, z), as if she had sailed there.
const sail = (m, w, x, z) => { w.x = x; w.z = z; w.spawned = -99; w.movedAt = -1; hold(m); };
test("rule: one player alone joins, starts and gets a whole match, which ends in a result", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const m = SW.create({ seed });
    m.step(0.1);
    assert.equal(m.phase, P.idle);
    assert.ok(m.join(1, seed % 2, "Ann"));
    assert.equal(m.phase, P.lobby);
    run(m, 1);
    assert.equal(m.phase, P.lobby, "not before they say so or the wait is over");
    assert.ok(m.ready(1, true));
    run(m, 0.2);
    assert.equal(m.phase, P.countdown);
    run(m, T.countdown);
    assert.equal(m.phase, P.battle);
    assert.equal(m.factionOf(1), seed % 2);
    let shots = 0, last = 0;
    for (let i = 0; i < T.battle * 10 + 5 && m.phase === P.battle; i++) { m.here(1); m.step(0.1); for (const e of m.events) if (e[0] > last) { last = e[0]; if (e[1] === "shot") shots++; } }
    assert.equal(m.phase, P.results);
    assert.ok(shots > 20 && m.state().score[0] + m.state().score[1] > 0, "the computers fight");
    assert.equal(m.takeResult(), null, "and with nobody on the other side it never reaches the leaderboard");
    assert.equal(m.state().result.ranked, false);
    run(m, T.results + 0.2);
    assert.equal(m.phase, P.idle);
  }
});

test("rule: joining: either side evens them, a side holds its most, the wait starts it without a word, and leaving empties it", () => {
  const m = SW.create({ seed: 2 });
  m.join(1, 1); m.join(2, -1);
  assert.equal(m.factionOf(2), 0, "either side is the one with fewer");
  assert.ok(m.join(2, 1), "a player changes side");
  assert.equal(m.factionOf(2), 1);
  assert.equal(m.join(2, 1), false, "but joins one once");
  run(m, T.wait - 1);
  assert.equal(m.phase, P.lobby);
  run(m, 1.3);
  assert.equal(m.phase, P.countdown, "after the wait it starts, ready or not");
  assert.ok(m.join(3, 0), "and more join while it counts");
  assert.ok(m.leave(1));
  run(m, T.countdown + 0.2);
  assert.equal(m.inMatch(1), false); assert.ok(m.inMatch(3));
  const n = SW.create({ seed: 3 });
  for (let i = 0; i < 11; i++) n.join(1 + i, 0);
  assert.equal(n.state().lobby.length, SW.MAX_SIDE);
  for (let i = 0; i < 11; i++) n.leave(1 + i);
  n.step(0.1);
  assert.equal(n.phase, P.idle);
  assert.equal(n.ready(9, true), false, "someone who has not joined readies nothing");
});

test("rule: fleets: the same ships a side whatever the players, one class for all, captains first come", () => {
  for (const [a, b, each] of [[1, 0, 4], [2, 2, 4], [7, 1, 4], [8, 8, 4]]) {
    const m = battle(a, b, 7, false), mine = shipsOf(m, 0), theirs = shipsOf(m, 1);
    assert.equal(mine.length, each, `${a} against ${b}`); assert.equal(theirs.length, each);
    assert.deepEqual(new Set(m.ships.map((w) => [w.max, w.tokens > SW.CLASS.guns - 1].join())), new Set([SW.CLASS.hull + ",true"]), "every hull and gun deck the same");
    assert.deepEqual(mine.map((w) => w.captain), mine.map((w, i) => i < a ? 1 + i : 0), "the first to come are captains, a computer has the rest");
    assert.equal(mine.reduce((sum, w) => sum + w.crew.length, 0), a, "everyone is aboard a ship");
    assert.ok(m.ships.every((w) => w.crew.length <= SW.CREW));
  }
});

test("rule: joining a match under way takes a computer's ship, then a crew's place, and a captain who never comes gives way to a computer", () => {
  const m = battle(1, 1, 7, false), free = shipsOf(m, 0).find((w) => !w.captain);
  assert.ok(m.join(2, 0, "late"));
  assert.equal(free.captain, 2);
  assert.ok(m.join(4, 0)); assert.ok(m.join(5, 0)); assert.ok(m.join(3, 0));
  assert.ok(m.ships[m.shipOf(3)].captain !== 3, "with no computer's left, they are crew");
  assert.equal(m.join(3, 1), false, "in one match once");
  assert.equal(m.state().ships[free.s][15], 1, "a computer has her until her captain's page is heard");
  for (let i = 0; i < (T.arrive + 1) * 10; i++) { m.here(1); m.here(3); m.here(4); m.here(5); m.here(101); m.step(0.1); }
  assert.equal(m.inMatch(2), false);
  assert.equal(free.captain, 0);
  assert.ok(m.inMatch(1) && m.inMatch(3));
});

test("rule: the arena is 1,600 m across, all deep water but its islands, inside the sea's edge and the server's reach, and stays that size", () => {
  assert.equal(A.r, 800);
  for (let a = 0; a < Math.PI * 2; a += 0.02) for (let d = 0; d <= A.r + S.clear; d += 20) {
    const x = A.x + Math.cos(a) * d, z = A.z + Math.sin(a) * d;
    if (!L.isleAt(x, z, 1)) assert.ok(L.hullClear(x, z), `shallow at ${x}, ${z}`);
    assert.ok(L.inBounds(x, z));
  }
  const out = {};
  for (let a = 0; a < Math.PI * 2; a += 0.1) {
    SW.clearOf(A.x + Math.cos(a) * 10, A.z + Math.sin(a) * 10, 37.5, out);
    assert.ok(L.inBounds(out.x, out.z), "a ship moved out of it is still in the sea");
    assert.ok(keep.parse({ t: "swship", s: 0, x: out.x, z: out.z, yaw: 0, v: 0 }), "and heard by the server");
  }
  // Just inside the edge no hull is lost, to the end; outside it some is.
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0];
  sail(m, a, A.x + A.r + 20, A.z); sail(m, b, A.x - A.r + 20, A.z);
  held(m, 9);
  assert.ok(a.hp < a.max);
  while (m.phase === P.battle) { a.hp = a.max; hold(m); m.step(0.5); m.debug.score[0] = m.debug.score[1] = 0; assert.equal(b.hp, b.max); }
});

test("rule: computer captains keep off the islands and inside the arena, and the shards afloat are as many all through", () => {
  let ticks = 0, out = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const m = SW.create({ seed });
    let least = Infinity;
    m.join(1, 0); m.ready(1, true); run(m, T.countdown + 0.3);
    while (m.phase === P.battle) {
      m.here(1); m.step(0.1); m.debug.score[0] = m.debug.score[1] = 0;
      if (t0(m) > 60) least = Math.min(least, m.debug.shards.filter((o) => o.on).length);
      for (const w of m.ships) if (w.sink < 0) { ticks++; if (Math.hypot(w.x - A.x, w.z - A.z) > A.r) out++; for (const q of S.reef) for (const c of [-1, -0.5, 0, 0.5, 1]) if (Math.hypot(w.x + Math.sin(w.yaw) * 20 * c - q.x, w.z + Math.cos(w.yaw) * 20 * c - q.z) < q.r - 0.5) assert.fail(`aground at ${w.x}, ${w.z}`); }
    }
    assert.ok(least > SW.SHARD.live / 2, `${least} shards`);
  }
  assert.ok(out / ticks < 0.01, `${out} of ${ticks} outside`);
});

const held5 = S.reef.filter((q) => q.ring), isleOf = (m, i) => m.debug.isles[i];
test("rule: the arena holds twenty-one islands, five to take, the same for both sides, with room for ships between and no roaming ship's round in the arena", () => {
  assert.equal(S.reef.length, SW.TARGET); assert.equal(held5.length, 5);
  assert.deepEqual(S.reef.slice(0, 5), held5, "those that are taken come first");
  for (const q of S.reef) {
    assert.ok(S.reef.some((o) => o.r === q.r && o.top === q.top && Math.hypot(o.x - (2 * A.x - q.x), o.z - (2 * A.z - q.z)) < 1e-6), "its like half way round");
    assert.ok(Math.hypot(q.x - A.x, q.z - A.z) + q.r < A.r);
    for (const o of S.reef) if (o !== q) assert.ok(Math.hypot(o.x - q.x, o.z - q.z) - o.r - q.r >= 120);
    assert.equal(L.hullClear(q.x, q.z), false, "solid to a hull"); assert.equal(L.navigable(q.x, q.z), false, "and to a boat");
    assert.equal(L.flyClear(q.x + q.r + 9, q.z, q.x, q.z, L.SEA + 60, 0.5), false, "and to a flier");
    assert.ok(L.isleTop(q.x, q.z) > 12 && L.isleTop(q.x + q.r + 0.1, q.z) === 0);
  }
  for (const g of L.SHIPS) if (g.role === "raider" && g.roam && !g.rove && !g.wander) for (let k = 0; k < g.roam.length; k++) {
    const a = g.roam[k], b = g.roam[(k + 1) % g.roam.length];
    for (let i = 0; i <= 20; i++) assert.ok(Math.hypot(a[0] + (b[0] - a[0]) * i / 20 - A.x, a[1] + (b[1] - a[1]) * i / 20 - A.z) > A.r + S.clear + g.bow, `a raider's round by ${a}`);
  }
  // Every current runs in open water, and carries a ship along it and holds one back against it.
  for (const c of S.currents) for (const [x, z] of c.pts) assert.ok(S.reef.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + c.half + 2));
  const flow = {}, [x, z] = S.currents[0].pts[8];
  assert.equal(L.currentAt(x, z, flow), 1);
  const yaw = Math.atan2(flow.x, flow.z), v = SW.CLASS.speed;
  assert.ok(SW.carried(x, z, yaw, v) > v * 1.8); assert.ok(SW.carried(x, z, yaw + Math.PI, v) < v * 0.6); assert.equal(SW.carried(A.x, A.z, yaw, v), v);
});

test("rule: an island is taken from inside its ring, an enemy's brought to nobody's first; both sides there hold it still, two ships are quicker, and left alone it goes back", () => {
  const m = battle(2, 1), [a, c] = shipsOf(m, 0), b = shipsOf(m, 1)[0], q = held5[3], o = isleOf(m, 3), at = (w) => sail(m, w, q.x + q.r + 20, q.z + w.s * 9), off = (w) => sail(m, w, A.x + A.r * 0.9, A.z + w.s * 9);
  off(a); off(c); off(b); at(a);
  held(m, SW.ISLE.take - 1);
  assert.equal(o.f, -1, "not at once");
  held(m, 1.5);
  assert.equal(o.f, 0); assert.deepEqual(m.state().isles[3].slice(0, 2), [0, -1]);
  assert.ok(m.state().who.find((r) => r[0] === 1)[7] === 1, "to her crew's credit");
  o.down = 1e9;
  at(b); held(m, 5);
  assert.equal(o.v, -1, "both there, nothing moves"); assert.equal(m.state().isles[3][3], 2);
  off(a); held(m, SW.ISLE.take / 2);
  assert.ok(o.f === 0 && o.v > -0.6);
  off(b); held(m, SW.ISLE.take + 2);
  assert.equal(o.v, -1, "it goes back to whoever holds it");
  at(b); held(m, SW.ISLE.take + 0.5);
  assert.equal(o.f, -1, "nobody's first");
  held(m, SW.ISLE.take);
  assert.equal(o.f, 1);
  off(b); at(a); at(c); let n = 0;
  while (o.f !== 0 && n < 400) { hold(m); m.step(0.1); n++; }
  assert.ok(n / 10 < 2 * SW.ISLE.take / 1.4, "two are quicker");
});

test("rule: a held island gives a block each time, half as often after each Halving, a sinking always one, every island is there to the end, and the first side to twenty-one wins", () => {
  assert.deepEqual([0, 1, 2, 3].map(SW.mineFor), [1, 2, 4, 8].map((k) => k * T.mine));
  const m = battle(1, 1), o = isleOf(m, 1), g = isleOf(m, 0), a = m.ships[m.shipOf(1)], b = m.ships[m.shipOf(101)];
  o.f = g.f = 1; o.v = g.v = 1; o.down = g.down = 1e9;
  sail(m, a, A.x + 170, A.z - 5); sail(m, b, A.x - 170, A.z + 5);
  held(m, T.mine + 0.5);
  assert.deepEqual(m.state().score, [0, 2], "one for each");
  for (let k = 0; k < T.halvings.length; k++) {
    while (t0(m) < T.halvings[k] + 0.2) { hold(m); m.step(0.1); }
    assert.deepEqual([m.state().epoch, m.state().every], [k + 1, SW.mineFor(k + 1)]);
    o.mine = 0.01; g.f = -1; g.v = 0; m.debug.score[1] = 0;
    // Before the next Halving, as much of a block as the time there is goes to.
    const most = (T.halvings[k + 1] ?? T.battle) - T.halvings[k] - 2, n = Math.min(most, SW.mineFor(k + 1));
    held(m, n - 1);
    assert.equal(m.debug.score[1] + o.mine > 0.9 * n / SW.mineFor(k + 1), true); assert.ok(m.debug.score[1] + o.mine < 1.05 * n / SW.mineFor(k + 1) + 0.01);
  }
  const was = m.debug.score[0]; b.hp = 1; sail(m, a, b.x + 60, b.z);
  assert.ok(m.hit(1, b.s, 2)); assert.equal(m.debug.score[0], was + 1, "a sinking is worth as much as ever");
  // Taken in the last minute as in the first.
  const n = battle(1, 1), w = n.ships[n.shipOf(1)], q = held5[2];
  while (t0(n) < T.battle - 50) { hold(n); n.step(0.5); }
  sail(n, w, q.x + q.r + 20, q.z); held(n, SW.ISLE.take + 1);
  assert.equal(isleOf(n, 2).f, 0);
  isleOf(n, 2).mine = 0.99; n.debug.score[0] = SW.TARGET - 1; held(n, 5);
  assert.equal(n.phase, P.results); assert.equal(n.takeResult().winner, "fiat");
});

test("rule: a fort fires on its holder's enemies alone, six hits knock it out for a while, and nobody's own side can hurt it", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0], q = held5[4], o = isleOf(m, 4), shots = () => m.events.filter((e) => e[1] === "shot" && e[2] === -6).length;
  sail(m, a, q.x + q.ring + 20, q.z); sail(m, b, q.x - q.ring - 20, q.z);
  held(m, SW.FORT.each * 2);
  assert.equal(shots(), 0, "nobody's holds its fire");
  o.f = 0; o.v = -1; a.max = a.hp = b.max = b.hp = 1000;
  held(m, SW.FORT.each * 4);
  assert.ok(shots() >= 3); assert.equal(a.hp, 1000, "never on its own"); assert.ok(b.hp < 1000);
  assert.equal(m.hit(1, undefined, 1, undefined, 4), false, "nor they on it");
  for (let i = 0; i < SW.FORT.hp; i++) assert.ok(m.hit(101, undefined, 1, undefined, 4));
  assert.equal(m.state().isles[4][2], 0);
  assert.equal(m.hit(101, undefined, 1, undefined, 4), false, "it is down already");
  held(m, 6); const n = b.hp;
  held(m, SW.FORT.each * 3); assert.equal(b.hp, n, "and silent");
  held(m, SW.FORT.down); assert.equal(o.hp, SW.FORT.hp, "until it stands again");
  sail(m, b, q.x - 190, q.z); assert.equal(m.hit(101, undefined, 1, undefined, 4), false, "out of range");
});

test("rule: no ship comes back on an island or outside the arena, whenever she was sunk", () => {
  const m = battle(1, 1, 5, false); let last = 0, n = 0;
  while (m.phase === P.battle) {
    m.here(1); m.here(101); m.step(0.1); m.debug.score[0] = m.debug.score[1] = 0;
    for (const w of m.ships) if (w.sink < 0 && t0(m) % 9 < 0.1) { w.sink = T.respawn - 0.2; w.hp = 0; }
    for (const e of m.events) if (e[0] > last) { last = e[0]; if (e[1] !== "spawn") continue; n++; const w = m.ships[e[2]]; assert.ok(Math.hypot(w.x - A.x, w.z - A.z) < A.r); assert.ok(w.f ? w.x < A.x : w.x > A.x, "on her own side"); for (const q of S.reef) assert.ok(Math.hypot(w.x - q.x, w.z - q.z) > q.r + SW.CLASS.bow, `back by ${q.x}, ${q.z}`); }
  }
  assert.ok(n > 100);
});
const t0 = (m) => T.battle - m.state().t;

test("a hit lands only from an enemy in range, no faster than the guns load", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0];
  assert.equal(m.hit(1, b.s, 1), false, "out of range across the arena");
  sail(m, a, b.x + 60, b.z);
  assert.equal(m.hit(1, a.s, 1), false, "never their own ship");
  assert.equal(m.hit(55, b.s, 1), false, "nor from someone not in the match");
  const before = b.hp;
  assert.ok(m.hit(1, b.s, 1));
  assert.equal(b.hp, before - 1);
  let landed = 1;
  for (let i = 0; i < 20; i++) if (m.hit(1, b.s, 1)) landed++;
  assert.ok(landed <= SW.CLASS.guns + 1, "a burst is no more than her guns");
  assert.equal(m.gun(101, a.s, 0), false, "the other faction mans none of her guns");
  assert.ok(m.gun(1, a.s, 0));
  assert.equal(m.mend(101, a.s, 1), false, "nor mends her");
});

test("rule: a sink scores once, the ship is back afloat, and the first to the target wins", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0];
  sail(m, a, b.x + 60, b.z);
  const kill = () => { for (let i = 0; i < 400 && b.sink < 0; i++) { hold(m); m.hit(1, b.s, 2); m.step(0.5); } };
  kill();
  assert.deepEqual(m.state().score, [1, 0]);
  assert.equal(m.hit(1, b.s, 2), false, "a sinking ship takes no more");
  held(m, T.respawn + 0.5);
  assert.equal(b.sink, -1); assert.equal(b.hp, b.max);
  assert.equal(m.move(101, b.s, b.x + 300, b.z, 0, 0), false, "her captain's page cannot throw her across the sea");
  for (let n = 1; n < SW.TARGET; n += 9) { m.debug.score[0] = n === 19 ? SW.TARGET - 1 : n; sail(m, a, b.x + 60, b.z); kill(); if (m.phase === P.battle) held(m, T.respawn + 0.5); }
  assert.equal(m.phase, P.results);
  const r = m.takeResult();
  assert.equal(r.winner, "fiat"); assert.equal(r.loser, "bitcoin");
  assert.deepEqual(r.captains, [{ id: 1, name: "p1" }]);
  assert.equal(m.takeResult(), null, "the result is handed over once");
  run(m, T.results + 0.5);
  assert.equal(m.phase, P.idle);
});

test("rule: a ranked win is every player's on the side who was in half of it, crew too; a side with nobody for half of it makes it unranked; a draw names nobody", () => {
  const out = (m, lead) => { while (m.phase === P.battle) { m.debug.score[0] = lead; m.debug.score[1] = 0; hold(m); m.step(0.5); } return m.takeResult(); }, win = (m) => out(m, 1);
  const m = battle(5, 1), [a] = shipsOf(m, 0);
  assert.deepEqual(a.crew, [1, 5]);
  m.gone(1);
  held(m, T.leave + 0.5);
  assert.equal(a.captain, 5, "the next of her crew takes the helm");
  held(m, 100);
  assert.ok(m.join(9, 1, "p9"));
  const at = T.battle - m.state().t;
  assert.deepEqual(win(m).captains.map((c) => c.id), [2, 3, 4, 5]);
  const part = (id) => m.state().who.find((r) => r[0] === id)[8], late = part(9);
  assert.equal(part(2), 1, "there from the start, the whole match counts");
  assert.ok(Math.abs(late - (1 - at / T.battle)) < 0.02 && late < 0.9, "one who joined late, only the share they were in");
  // The leaderboard's win is only for whoever was in at least half of it: one in just before, one just after.
  const h = battle(1, 1);
  held(h, T.battle / 2 - 5); assert.ok(h.join(8, 0, "p8"));
  held(h, 10); assert.ok(h.join(9, 0, "p9"));
  const half = win(h);
  assert.equal(half.winner, "fiat", "the side's win counts all the same");
  assert.deepEqual(half.captains.map((c) => c.id), [1, 8], "a player in for less than half of it gets no win to their name");
  assert.ok(h.due(9), "but is still paid for their share");
  const n = battle(1, 1);
  n.gone(101);
  held(n, T.leave + 0.5);
  assert.equal(n.phase, P.battle, "computers sail on for a side left empty");
  assert.equal(win(n), null, "but it counts for nothing");
  const d = battle(1, 1);
  const draw = out(d, 0);
  assert.equal(draw.winner, null); assert.deepEqual(draw.captains, []);
  const e = battle(1, 1);
  e.leave(1); e.leave(101); e.step(0.1);
  assert.equal(e.phase, P.results, "with nobody left it is over");
});

test("shards: they come inside the arena, the first ship there takes one, and each does its own", () => {
  const n = battle(1, 1, 7, false), c = shipsOf(n, 0)[0];
  held(n, 2 + SW.SHARD.live * 0.6);
  const st = n.state();
  assert.ok(st.shards.length >= SW.SHARD.live / 3);
  for (const [, kind, x, z] of st.shards) { assert.ok(kind in SW.KINDS); assert.ok(Math.hypot(x - A.x, z - A.z) < A.r); }
  const [id, , x, z] = st.shards[0];
  sail(n, c, x, z);
  n.step(0.1);
  assert.ok(n.events.some((e) => e[1] === "take" && e[2] === c.s), "she took it");
  assert.equal(n.state().shards.some((o) => o[0] === id), false, "and it is gone");
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0];
  // Each effect, set by hand.
  sail(m, a, b.x + 50, b.z);
  a.hp = 2; a.fx.shield = 0;
  const give = (w, kind) => { w.fx[kind] = 1e9; };
  give(b, "shield");
  assert.equal(m.hit(1, b.s, 1), false, "a shield takes the hit");
  b.fx.shield = 0; give(b, "ghost");
  assert.equal(m.hit(1, b.s, 1), false, "a ghost ship is not hit");
  assert.equal(m.hit(101, a.s, 1), false, "and fires nothing");
  b.fx.ghost = 0; give(a, "fire");
  const was = b.hp;
  assert.ok(m.hit(1, b.s, 1));
  assert.equal(b.hp, was - SW.KINDS.fire.harm, "fire shot does half as much again");
  held(m, SW.KINDS.fire.burn + 0.5);
  assert.ok(b.hp < was - SW.KINDS.fire.harm, "and burns after");
});

test("rule: Hash Boost doubles its own side's mining and no other's, then ends", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], [p, q] = [isleOf(m, 1), isleOf(m, 2)];
  for (const [o, f] of [[p, 0], [q, 1]]) { o.f = f; o.v = f ? 1 : -1; o.mine = 0; }
  m.debug.take(a, "hash");
  held(m, 5);
  assert.ok(Math.abs(p.mine - SW.KINDS.hash.rate * q.mine) < 1e-6 && q.mine > 0, "twice the other side's");
  held(m, SW.KINDS.hash.for - 4.8);
  assert.deepEqual(m.state().boost, [0, 0], "it ends");
  p.mine = q.mine = 0; held(m, 2);
  assert.ok(Math.abs(p.mine - q.mine) < 1e-6);
});

test("rule: an island in Cold Storage is not brought down until it thaws, and with none held the next one taken is kept", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0], o = isleOf(m, 1), at = (w) => sail(m, w, o.q.x + o.q.r + 40, o.q.z);
  o.f = 0; o.v = -1;
  m.debug.take(a, "cold"); at(b);
  held(m, SW.KINDS.cold.for - 1);
  assert.ok(o.f === 0 && o.v === -1 && o.mine > 0, "held whole, and mining");
  assert.ok(m.state().isles[1][4] > 0);
  held(m, 3);
  assert.ok(o.v > -1, "thawed, she brings it down");
  const n = battle(1, 1), c = shipsOf(n, 0)[0], u = isleOf(n, 2);
  n.debug.take(c, "cold");
  assert.ok(n.debug.isles.every((k) => !(k.cold > 0)));
  sail(n, c, u.q.x + u.q.r + 40, u.q.z);
  for (let i = 0; i < 600 && u.f !== 0; i++) held(n, 0.1);
  assert.ok(u.f === 0 && n.state().isles[2][4] > 0, "the one she takes is kept");
});

test("rule: a FUD mine strikes one enemy once, never its own side or a shielded ship, sinks in time, and there are never too many", () => {
  const K = SW.KINDS.mines, m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0], M = m.debug.mines;
  sail(m, a, A.x, A.z + 60); sail(m, b, A.x + 400, A.z);
  m.debug.take(a, "mines");
  assert.equal(M.length, K.n);
  assert.ok(M.every((q) => (q.x - a.x) * Math.sin(a.yaw) + (q.z - a.z) * Math.cos(a.yaw) < -SW.CLASS.bow), "astern of her");
  const q = M[0], n = M.length;
  sail(m, a, q.x, q.z); held(m, 0.2);
  assert.equal(M.length, n, "nothing to her own side");
  sail(m, a, A.x - 400, A.z);
  M.length = 1; b.fx.shield = 0; const was = b.hp;
  sail(m, b, q.x, q.z); held(m, 0.5);
  assert.ok(Math.abs(was - b.hp - K.harm) < 1e-6 && !M.length, "once, and it is gone");
  M.push({ ...q }); b.fx.shield = 1e9; held(m, 0.2);
  assert.ok(Math.abs(was - b.hp - K.harm) < 1e-6 && !M.length, "nothing through a shield");
  sail(m, b, A.x + 400, A.z); sail(m, a, A.x, A.z + 60);
  for (let i = 0; i < 12; i++) m.debug.take(a, "mines");
  assert.equal(M.length, K.most, "the oldest go first");
  sail(m, a, A.x - 400, A.z); held(m, K.for + 0.5);
  assert.equal(M.length, 0, "they sink in time");
});

test("rule: in an enemy's ink nobody fires and guns do not load, its own side does, and a ship in it is hit", () => {
  const fires = (f) => {
    const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0], o = isleOf(m, 1);
    // A fort of side 1's, with side 0's ship in its reach.
    o.f = 1; o.v = 1; o.load = 0; sail(m, a, o.q.x + o.q.r + 40, o.q.z); sail(m, b, A.x - 500, A.z);
    m.debug.clouds.push({ id: 5, f, x: o.q.x, z: o.q.z, until: 1e9 });
    const from = m.seq; held(m, 4);
    return { m, a, shots: m.events.filter((e) => e[0] > from && e[1] !== "take" && /shot|isle-shot/.test(e[1])).length };
  };
  assert.equal(fires(0).shots, 0, "a fort in enemy ink is silent");
  assert.ok(fires(1).shots > 0, "in its own side's it fires");
  const m = battle(1, 1), a = shipsOf(m, 0)[0], b = shipsOf(m, 1)[0];
  sail(m, a, b.x + 50, b.z); m.debug.take(b, "ink");
  a.tokens = 0; b.tokens = 0; held(m, 1);
  assert.equal(a.tokens, 0, "her guns do not load in it"); assert.ok(b.tokens > 0, "theirs do");
  held(m, SW.KINDS.ink.for); assert.ok(a.tokens > 0 && !m.debug.clouds.length, "until it clears");
  m.debug.take(a, "ink"); a.tokens = 5;
  assert.ok(m.hit(1, b.s, 1), "a ship in ink can be hit");
});

test("rule: nothing of the last match's ink, mines or boosts is in the next", () => {
  const m = battle(1, 1), a = shipsOf(m, 0)[0], D = m.debug;
  for (const k of ["ink", "mines", "hash", "cold"]) D.take(a, k);
  assert.ok(D.clouds.length && D.mines.length && D.boost[0]);
  const brief = m.brief(m.state());
  assert.ok(!brief.clouds.length && !brief.mines.length, "nor told to a page far off");
  for (let i = 0; i < 9000 && m.phase !== P.idle; i++) m.step(0.1);
  m.join(1, 0, "p"); m.ready(1, true);
  for (let i = 0; i < 900 && m.phase !== P.battle; i++) m.step(0.1);
  assert.equal(m.phase, P.battle);
  assert.ok(!D.clouds.length && !D.mines.length && !D.boost[0] && !D.boost[1] && D.isles.every((o) => !o.cold));
});

test("health is capped at her hull, and Thor's Hammer strikes the nearest enemy three times", () => {
  const m = battle(1, 2), a = shipsOf(m, 0)[0], [near, far] = shipsOf(m, 1), o = m.debug.shards[0];
  const give = (kind) => { o.on = true; o.id = 99; o.kind = kind; o.x = a.x; o.z = a.z; hold(m); m.step(0.1); o.wait = 1e9; };
  sail(m, a, A.x, A.z); sail(m, near, A.x - 50, A.z); sail(m, far, A.x - 115, A.z);
  a.hp = a.max - 0.5;
  give("health");
  assert.equal(a.hp, a.max, "never past her hull");
  give("thor");
  held(m, 2.5);
  assert.ok(m.events.some((e) => e[1] === "thor" && e[3] === near.s), "the nearest enemy is struck");
  assert.ok(Math.abs(near.hp - near.max * (1 - 3 * SW.KINDS.thor.part)) < 0.01, "three bolts, a tenth each");
  assert.equal(far.hp, far.max, "the further one is spared");
});

test("a seed replays a match, its computers' too", () => {
  const play = () => { const m = battle(2, 2, 99, false); run(m, 18); return JSON.stringify(m.state()); };
  assert.equal(play(), play());
});

test("the Keep's object runs it: joined by message from anywhere, a hit by message, the match in the state, a ranked result recorded once", async () => {
  const written = [], db = { prepare: (sql) => ({ sql, bind: (...v) => ({ sql, v, all: async () => ({ results: [] }) }), all: async () => ({ results: [] }) }), batch: async (list) => { written.push(list.map((q) => q.sql)); return []; } };
  const game = keep.create(Date.now(), { DB: db }), a = { id: 1, login: "ann", display: "Ann" }, b = { id: 2, login: "bob" };
  let now = 1e12;
  const send = (p, m) => { const parsed = keep.parse(m); assert.ok(parsed, `${m.t} parses`); assert.equal(keep.bucketOf(m.t), m.t, "with a limit of its own"); return game.message(p, parsed, now); };
  const tick = (seconds) => { for (let i = 0; i < seconds * 10; i++) { now += 100; game.step(now); } };
  game.join(a, now); game.join(b, now); game.step(now);
  assert.equal(keep.parse({ t: "swjoin", f: 2 }), null, "a side that cannot be is no message");
  send(a, { t: "swjoin", f: 0 }); send(b, { t: "swjoin", f: -1 });
  assert.ok(game.running(now), "a lobby keeps the ticks");
  tick(1);
  assert.deepEqual(game.state().sw.lobby.map((r) => [r[0], r[1], r[3]]), [[1, 0, "Ann"], [2, 1, "bob"]]);
  send(a, { t: "swready", on: true }); send(b, { t: "swready", on: 1 });
  tick(T.countdown + 1);
  const sw = game.debug.sw;
  assert.equal(sw.phase, P.battle);
  assert.equal(keep.parse({ t: "swhit", s: 99, n: 1 }), null, "a ship that cannot be is no message");
  assert.equal(keep.parse({ t: "swhit", s: 1, n: 9 }), null, "nor a hit past a ball's worth");
  for (const o of sw.debug.shards) { o.on = false; o.wait = 1e9; }
  for (const w of sw.ships) if (!w.captain) { w.sink = 0; w.back = 1e9; }
  const mine = sw.ships[sw.shipOf(1)], foe = sw.ships[sw.shipOf(2)];
  const aboard = () => { now += 100; send(a, { t: "swship", s: mine.s, x: mine.x, z: mine.z, yaw: 0, v: 8 }); send(b, { t: "swship", s: foe.s, x: foe.x, z: foe.z, yaw: 0, v: 0 }); game.step(now); };
  aboard();
  for (let i = 0; i < 450; i++) { now += 100; send(a, { t: "swship", s: mine.s, x: Math.max(foe.x + 70, mine.x - 2), z: mine.z + Math.max(-1, Math.min(1, foe.z - mine.z)), yaw: -1.57, v: 8 }); send(b, { t: "swship", s: foe.s, x: foe.x, z: foe.z, yaw: 0, v: 0 }); game.step(now); }
  const far = { id: 3, login: "cat" }; game.join(far, now); game.step(now += 100);
  assert.deepEqual([game.stateFor(far, now).sw.ships.length, game.stateFor(far, now).sw.isles.length], [0, 5], "someone elsewhere in the land gets only the word of it");
  assert.equal(game.stateFor(a, now).sw.ships.length, 8, "and those in it all of it");
  assert.equal(keep.parse({ t: "swhit", i: 5, n: 1 }), null, "an island that cannot be is no message"); assert.ok(keep.parse({ t: "swhit", i: 4, n: 1 }));
  assert.ok(Math.hypot(mine.x - foe.x, mine.z - foe.z) <= 80, "the captain's ship sails by message");
  const hp = foe.hp;
  send(a, { t: "swhit", s: foe.s, n: 1 });
  assert.equal(foe.hp, hp - 1);
  send(b, { t: "swhit", s: foe.s, n: 1 });
  assert.equal(foe.hp, hp - 1, "nobody hits their own");
  for (let i = 0; i < T.battle * 10 && sw.phase === P.battle; i++) { sw.debug.score[0] = 1; sw.debug.score[1] = 0; aboard(); }
  assert.equal(sw.phase, P.results);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(written.length, 1, "recorded once");
  assert.ok(written[0].some((q) => q.includes("shipwars_captains")), "with its winner");
  tick(5);
  assert.equal(written.length, 1);
});

test("regression: mending was 3 points a second from a modified page; now a point a player no sooner than the page mends", () => {
  const m = battle(3, 1), a = shipsOf(m, 0)[0];
  a.hp = 2;
  assert.ok(m.mend(3, a.s, 3), "a crewmate mends");
  assert.equal(a.hp, 3, "a point, whatever was claimed");
  assert.equal(m.mend(3, a.s, 1), false, "and not again at once");
  held(m, 5);
  assert.ok(m.mend(3, a.s, 1));
  assert.equal(m.mend(101, a.s, 1), false, "never the other faction");
});

test("regression: a gunner on a friendly ship fired from their own assigned ship; now from the ship whose gun they man, and they mend her too", () => {
  const m = battle(5, 1), [a, b] = shipsOf(m, 0), foe = shipsOf(m, 1)[0];
  // Player 3 is dealt to ship a; they man a gun of ship b, which lies in range while a is far off and sunk.
  const p3 = a.crew.includes(3) ? 3 : a.crew[1];
  sail(m, b, foe.x + 60, foe.z);
  a.sink = 0;
  assert.ok(m.gun(p3, b.s, 1), "a gun of a friendly ship");
  const hp = foe.hp, tokens = b.tokens;
  assert.ok(m.hit(p3, foe.s, 1), "the hit counts from the ship they fire from");
  assert.equal(foe.hp, hp - 1);
  assert.equal(b.tokens, tokens - 1, "and spends her guns");
  b.hp = 3;
  assert.ok(m.mend(p3, b.s, 1), "they mend her as well");
});

test("regression: a player gone in the countdown was dealt in as a phantom captain; now they are out, and the last to go calls it off", () => {
  const m = SW.create({ seed: 4 });
  for (const [id, f] of [[1, 0], [2, 0], [101, 1]]) { m.join(id, f); m.ready(id, true); }
  m.step(0.1);
  assert.equal(m.phase, P.countdown);
  m.gone(2);
  run(m, T.countdown + 0.3);
  assert.equal(m.phase, P.battle);
  assert.equal(m.inMatch(2), false, "the one who left is not dealt in");
  const n = SW.create({ seed: 5 });
  n.join(1, 0); n.ready(1, true); n.step(0.1);
  assert.equal(n.phase, P.countdown);
  n.gone(1); n.step(0.1);
  assert.equal(n.phase, P.idle, "the countdown is off with nobody left");
  assert.equal(n.takeResult(), null, "and nobody won anything");
});

test("regression: a gunner who stepped off a friendly ship's gun before the ball landed was scored from their own ship", () => {
  const m = battle(5, 1), [a, b] = shipsOf(m, 0), foe = shipsOf(m, 1)[0];
  const p3 = a.crew[1];
  sail(m, b, foe.x + 60, foe.z);
  a.sink = 0;
  assert.ok(m.gun(p3, b.s, 1));
  m.ungun(p3);
  held(m, 2);
  const hp = foe.hp, tokens = b.tokens;
  assert.ok(m.hit(p3, foe.s, 1, b.s), "the ball in the air still counts from the ship it left");
  assert.equal(foe.hp, hp - 1);
  assert.ok(b.tokens <= tokens, "and from her guns");
  held(m, SW.T.respawn);
  assert.equal(m.hit(p3, foe.s, 1, b.s), false, "long after, a ball from her is no longer theirs");
});

test("regression: for 8 s after letting go of a friendly ship's gun every hit counted from her, a broadside from the player's own helm too; the page now names the ship each ball left", () => {
  const m = battle(5, 1), [a, b] = shipsOf(m, 0), foe = shipsOf(m, 1)[0];
  sail(m, a, foe.x + 60, foe.z);
  sail(m, b, foe.x - 60, foe.z);
  // A's captain mans a gun of B, lets go and fires a broadside from A's own helm.
  const cap = a.captain;
  assert.ok(m.gun(cap, b.s, 2));
  m.ungun(cap);
  held(m, 1);
  const ta = a.tokens, tb = b.tokens;
  assert.ok(m.hit(cap, foe.s, 1, a.s), "the broadside counts from A, whose helm is theirs");
  assert.equal(a.tokens, ta - 1);
  assert.equal(b.tokens, tb, "B's guns are not spent");
  // A gunner fires from B, then mans a gun of A before the ball lands: the ball still left B.
  const p3 = b.crew.find((id) => id !== b.captain) ?? a.crew.find((id) => id !== cap);
  held(m, 4);
  assert.ok(m.gun(p3, b.s, 1));
  assert.ok(m.gun(p3, a.s, 1));
  const tb2 = b.tokens;
  assert.ok(m.hit(p3, foe.s, 1, b.s), "scored from B, the ship the ball left");
  assert.equal(b.tokens, tb2 - 1);
  // A ship whose gun they never manned, nor whose helm is theirs, is no ship of theirs to fire from.
  const other = shipsOf(m, 0).find((w) => w !== a && w !== b);
  if (other) assert.equal(m.hit(p3, foe.s, 1, other.s), false);
  assert.equal(m.hit(p3, foe.s, 1, foe.s), false, "nor the enemy's");
});

test("rule: both sides' ships are a size, with as many guns, and the computers fire from where those stand", () => {
  const [a, b] = S.ships.map((own) => L.makeInstance(L.SHIPS.find((g) => g.stand), own));
  assert.equal(a.guns.length, SW.CLASS.guns); assert.equal(b.guns.length, SW.CLASS.guns);
  assert.equal(a.hull, SW.CLASS.hull); assert.equal(b.hull, SW.CLASS.hull);
  // The Fiat ship's hull is the shorter for its height, her bowsprit the longer: a size by deck and masthead.
  const near = (what, p, q, by) => assert.ok(Math.abs(p - q) / Math.max(p, q) < by, `${what}: ${p} against ${q}`);
  near("deck", L.CURSED.deck * a.scale, L.GALLEON.deck * b.scale, 0.05); near("helm", a.helm.y, b.helm.y, 0.05); near("bow", a.bow, b.bow, 0.2); near("beam", a.beam, b.beam, 0.2);
  assert.ok(SW.CLASS.bow >= Math.min(a.bow, b.bow) && SW.CLASS.bow <= Math.max(a.bow, b.bow));
  assert.ok(SW.CLASS.half >= Math.min(a.beam, b.beam) && SW.CLASS.half <= Math.max(a.beam, b.beam));
});

test("rule: the whole arena is deep water but for its islands, its harbours lie in it, and the two ships on show lie in deep water outside it", () => {
  const deep = (x, z, keel) => assert.ok(L.hullClear(x, z) && L.heightAt(x, z) < L.SEA - keel - 0.4, `${x}, ${z}`);
  for (let r = 0; r <= A.r; r += 10) for (let i = 0; i < 120; i++) { const k = i / 120 * Math.PI * 2, x = A.x + Math.cos(k) * r, z = A.z + Math.sin(k) * r; assert.ok(L.heightAt(x, z) < L.SEA - 4.65, `${x}, ${z}`); if (!L.isleAt(x, z, 0.6)) deep(x, z, 4.25); }
  for (const h of S.harbours) assert.ok(Math.hypot(Math.hypot(h.x - A.x, h.z - A.z), S.berth * 1.5 + SW.CLASS.bow) < A.r);
  const show = L.SHIPS.filter((g) => g.role === "display");
  assert.deepEqual(show.map((g) => g.sw), [0, 1]);
  assert.deepEqual(L.SHIPS.slice(-2), show, "last of the list, so that no raider's number moves");
  // As far off the dock as each other, mirrored about the stair's foot, their bows in, each before its own side's ring.
  const Z = L.WEST.z, [f, b] = show;
  assert.equal(f.x, b.x); assert.ok(Math.abs(f.z + b.z - 2 * Z) < 1e-9 && f.z < Z);
  for (const g of show) {
    const J = S.joins[g.sw];
    assert.ok(Math.sin(g.yaw) < 0 && Math.cos(g.yaw) * (Z - g.z) > 0, "her bow in toward the dock and the other");
    assert.equal(Math.sign(J.z - Z), Math.sign(g.z - Z));
    assert.ok(Math.abs(L.deckAt(J.x, J.z) - S.y) < 0.1, "a ring on the quay");
  }
  const Q = L.ARMORY.quay;
  for (const f of Object.values(L.FERRY)) if (f && Number.isFinite(f.x) && Number.isFinite(f.z)) assert.ok(f.x < Q.x0 - 5 || f.x > Q.x1 + 5 || f.z < Q.z0 - 5 || f.z > Q.z1 + 5, "no boat berths at ShipWars' dock");
  for (const g of show) for (let i = -10; i <= 10; i++) for (const c of [-1, 0, 1]) {
    const a = i / 10 * g.bow, x = g.x + Math.sin(g.yaw) * a + Math.cos(g.yaw) * c * g.beam, z = g.z + Math.cos(g.yaw) * a - Math.sin(g.yaw) * c * g.beam;
    deep(x, z, g.keel); assert.ok(Math.hypot(x - A.x, z - A.z) > A.r + 25);
  }
});

test("regression: raiders asleep in the arena stayed in it through a match; now it is cleared as it closes, none comes in, and all are back after", () => {
  const sea = globalThis.BL.keepSeaSim.create({ seed: 3 }), shun = { x: A.x, z: A.z, r: A.r + S.clear }, from = (w) => Math.hypot(w.g.x - A.x, w.g.z - A.z);
  const there = [{ id: 1, x: A.x, z: A.z + A.r + 60, yaw: 0, v: 0, y: L.SEA + 1, r: 4 }];
  const go = (s, to, by) => { for (let i = 0; i < s * 10; i++) { sea.step(0.1, to, by); if (by) for (const w of sea.ships) assert.ok(from(w) >= A.r, `raider ${w.r} in the arena`); } };
  // Everyone gone home, with some of them in it.
  const [a, b] = sea.ships; a.g.x = A.x; a.g.z = A.z; b.g.x = A.x + 200; b.g.z = A.z; sea.hit(b.r, b.g.hull - 1, 0);
  go(1, [], null);
  assert.ok(sea.asleep && from(a) < A.r);
  go(1, [], shun);
  const gone = sea.ships.filter((w) => w.held);
  assert.ok(gone.includes(a) && gone.includes(b));
  assert.equal(sea.events.some((e) => e[1] === "sink"), false, "nobody is credited with them");
  assert.ok(sea.rows().every((row) => row[5] < 0), "nor are they sunk");
  assert.equal(sea.hit(a.r, 1, 1), false);
  assert.ok(sea.save()[a.r][1] < 2000, "a restart has them at home");
  // With somebody afloat by its edge for them to come for.
  go(240, there, shun);
  go(0.1, there, null);
  assert.ok(sea.ships.every((w) => !w.held && (w.sink >= 0 || w.g.z < 2000)), "all back");
  assert.equal(b.hp, b.g.hull);
});

test("rule: a player's ship left lying in the arena is moved out of it, unhurt, as the battle starts", () => {
  const game = keep.create(), a = { id: 1, login: "ann" };
  let now = Date.now();
  const tick = (s) => { for (let i = 0; i < s * 10; i++) game.step(now += 100); };
  game.join(a, now);
  game.message(a, keep.parse({ t: "ship", k: "galleon", x: A.x + 20, z: A.z, yaw: 0, v: 0, hp: 9, max: 13, sink: -1, helm: 0 }), now);
  game.message(a, keep.parse({ t: "swjoin", f: 0 }), now); tick(0.2);
  game.message(a, keep.parse({ t: "swready", on: true }), now);
  tick(T.countdown - 1);
  const at = () => { const s = game.state().ships[0]; return { d: Math.hypot(s[2] - A.x, s[3] - A.z), hp: s[6] }; };
  assert.ok(at().d < A.r, "hers till then");
  tick(2);
  assert.ok(at().d > A.r + 30 * 1.25);
  assert.equal(at().hp, 9);
});

// Beside ship `b`'s middle, `off` m off it, bow square to her side.
const square = (m, a, b, off) => { sail(m, a, b.x + Math.cos(b.yaw) * (off + SW.CLASS.bow), b.z - Math.sin(b.yaw) * (off + SW.CLASS.bow)); a.yaw = b.yaw - Math.PI / 2; hold(m); };

test("rule: a captain's ranks fit their ship once, heal no damage, and go with the captaincy", () => {
  const base = SW.CLASS.hull, m = battle(1, 1), [w] = shipsOf(m, 0);
  assert.ok(m.fit(1, w.s, 0, 0, 0) && w.max === base && w.hp === base, "no ranks change nothing");
  const n = battle(1, 1), a = shipsOf(n, 0)[0];
  a.hp = base - 4;
  assert.equal(n.fit(101, a.s, 3, 3, 3), false, "nobody else's to fit");
  assert.equal(n.fit(1, a.s, 4, 0, 0), false, "no rank there is not");
  assert.ok(n.fit(1, a.s, 3, 3, 3));
  assert.deepEqual([a.max, a.hp], [base + 3, base - 1], "damage and all");
  const R = SW.ranksOf(a.fit);
  assert.ok(Math.abs(R.reload - 0.55) < 1e-9 && Math.abs(R.speed - 1.15) < 1e-9 && a.reload === R.reload);
  assert.equal(n.fit(1, a.s, 3, 3, 3), false, "once");
  assert.equal(n.state().ships[a.s][17], 333);
  n.leave(1);
  assert.deepEqual([a.max, a.hp, a.reload, a.fit], [base, base - 4, 1, -1], "off again with them");
});

test("rule: the helm's five are the captain's, each waits its time, and sinking does not shorten it", () => {
  const m = battle(1, 1), w = shipsOf(m, 0)[0], e = shipsOf(m, 1)[0];
  assert.equal(m.act(101, w.s, "sail"), false);
  assert.equal(m.act(1, w.s, "toString"), false);
  assert.ok(m.act(1, w.s, "sail") && w.fx.sail > 0);
  assert.equal(m.act(1, w.s, "sail"), false, "not while it works");
  assert.equal(m.act(1, w.s, "mend"), false, "her hull is whole");
  w.hp = 2; assert.ok(m.act(1, w.s, "mend")); assert.equal(w.hp, 2 + SW.CLASS.hull / 2);
  assert.equal(m.act(1, w.s, "thor"), false, "nobody in reach");
  sail(m, w, e.x + 60, e.z);
  w.hp = 0.4; e.hp = e.max;
  // Sunk, and back: the waits run on.
  sail(m, e, w.x + 60, w.z); assert.ok(m.hit(101, w.s, 1));
  assert.ok(w.sink >= 0); assert.equal(m.act(1, w.s, "smoke"), false, "not from under water");
  held(m, T.respawn + 1);
  assert.ok(w.sink < 0); assert.equal(m.act(1, w.s, "sail"), false); assert.ok(m.state().ships[w.s][18][0] > 0);
  held(m, SW.ACTS.sail.for + SW.ACTS.sail.cool - T.respawn);
  assert.ok(m.act(1, w.s, "sail"));
});

test("rule: a ram and Thor's Light strike an enemy near enough, and no shielded one", () => {
  const blow = SW.CLASS.hull * SW.ACTS.ram.part;
  const m = battle(1, 1), w = shipsOf(m, 0)[0], e = shipsOf(m, 1)[0];
  sail(m, e, A.x + 150, A.z + 330);
  square(m, w, e, SW.CLASS.half + 2);
  assert.equal(m.ram(1, w.s, e.s), false, "not without ramming");
  assert.ok(m.act(1, w.s, "ram") && m.ram(1, w.s, e.s));
  assert.equal(e.hp, e.max - blow);
  assert.equal(m.ram(1, w.s, e.s), false, "one blow");
  const n = battle(1, 1), a = shipsOf(n, 0)[0], b = shipsOf(n, 1)[0];
  sail(n, b, A.x + 150, A.z + 330); square(n, a, b, 60);
  n.act(1, a.s, "ram"); assert.equal(n.ram(1, a.s, b.s), false, "not from afar");
  square(n, a, b, SW.CLASS.half + 2);
  b.fx.shield = 1e9; assert.equal(n.ram(1, a.s, b.s), false); assert.equal(b.hp, b.max);
  assert.ok(n.act(1, a.s, "thor")); held(n, 3); assert.equal(b.hp, b.max, "a shield takes the lightning");
  b.fx.shield = 0;
  const k = battle(1, 1), c = shipsOf(k, 0)[0], d = shipsOf(k, 1)[0];
  sail(k, d, A.x + 150, A.z + 330); sail(k, c, d.x + 100, d.z);
  assert.ok(k.act(1, c.s, "thor")); held(k, 3);
  assert.ok(Math.abs(d.hp - d.max * (1 - SW.ACTS.thor.bolts * SW.ACTS.thor.part)) < 0.01);
});

test("rule: no fort or computer fires on a ship in smoke", () => {
  const shots = (smoke) => {
    const m = battle(1, 0, 7), w = shipsOf(m, 0)[0], e = shipsOf(m, 1)[0], o = m.debug.isles[1];
    o.f = 1; o.v = 1; let n = 0, last = m.seq;
    for (let i = 0; i < 400; i++) {
      // A computer's ship lying square off her side, afloat for this alone.
      e.sink = -1; e.hp = e.max; e.x = w.x + 70; e.z = w.z; e.yaw = 0; w.yaw = 0; w.hp = w.max;
      w.x = o.q.x + o.q.ring + 30; w.z = o.q.z; if (smoke) w.fx.smoke = 1e9;
      hold(m); m.step(0.1);
      for (const v of m.events) if (v[0] > last) { last = v[0]; if (v[1] === "shot") n++; }
    }
    return n;
  };
  assert.ok(shots(false) > 5); assert.equal(shots(true), 0);
});

test("rule: a shard is taken by any part of a hull, and by nothing beside it", () => {
  const at = (along, across) => {
    const m = battle(1, 1), w = shipsOf(m, 0)[0], o = m.debug.shards[0];
    sail(m, w, A.x + 150, A.z + 330); w.yaw = 0; hold(m);
    Object.assign(o, { on: true, id: 9999, kind: "shield", x: w.x + across, z: w.z + along }); m.step(0.1);
    return !o.on;
  };
  assert.ok(at(SW.CLASS.bow, 0)); assert.ok(at(-SW.CLASS.bow, SW.CLASS.half));
  assert.equal(at(0, SW.CLASS.half + SW.SHARD.r + 1), false); assert.equal(at(SW.CLASS.bow + SW.SHARD.r + 1, 0), false);
});

test("rule: the match's messages are read, and a fitted ship ramming is never too fast for it", () => {
  assert.deepEqual(keep.parse({ t: "swfit", s: 0, h: 3, g: 0, v: 2 }), { t: "swfit", s: 0, h: 3, g: 0, v: 2 });
  for (const bad of [{ t: "swfit", s: 0, h: 4, g: 0, v: 0 }, { t: "swfit", s: 0, h: 1 }, { t: "swact", s: 0, a: "constructor" }, { t: "swact", s: 99, a: "ram" }, { t: "swram", s: 0 }]) assert.equal(keep.parse(bad), null);
  assert.deepEqual(keep.parse({ t: "swact", s: 1, a: "ram" }), { t: "swact", s: 1, a: "ram" });
  // Ramming is 2.3 times her speed at sea (scene-keep.js `SHIP_ACTS`), along the arena's swiftest water.
  const m = battle(1, 1), w = shipsOf(m, 0)[0], v = SW.CLASS.speed * SW.ranksOf(333).speed * 2.3, c = S.currents[0].pts;
  sail(m, w, c[0][0], c[0][1]); w.spawned = -99; w.yaw = Math.atan2(c[1][0] - c[0][0], c[1][1] - c[0][1]);
  let now = 0;
  for (let i = 0; i < 50; i++) { const go = SW.carried(w.x, w.z, w.yaw, v) * 0.1; now += 0.1; assert.ok(m.move(1, w.s, w.x + Math.sin(w.yaw) * go, w.z + Math.cos(w.yaw) * go, w.yaw, v, now)); m.step(0.1); }
});

test("regression: no side is ever dealt more ships than a page builds, so none sails unseen", () => {
  for (let a = 1; a <= SW.MAX_SIDE; a++) for (const b of [0, 1, SW.MAX_SIDE]) {
    const m = battle(a, b, 5, false);
    for (const f of [0, 1]) assert.ok(shipsOf(m, f).length <= SW.FLEET_MAX, `${a} against ${b}: ${shipsOf(m, f).length}`);
  }
});

// A Keep object with a D1 of saved progress: `saved` by account, read by the object.
const hosted = (saved) => {
  const db = { reads: 0, prepare: () => ({ bind: (id) => ({ first: async () => { db.reads++; return saved[id] ? { data: JSON.stringify({ p: saved[id], purse: { v: 2, bananas: 0, owned: [], active: null, levels: {}, use: {} }, quests: {} }), revision: 1, updated_at: 0, credit: null } : null; }, all: async () => ({ results: [] }) }), all: async () => ({ results: [] }) }), batch: async () => [] };
  const game = keep.create(Date.now(), { DB: db }), a = { id: 1, login: "ann" }, b = { id: 2, login: "bob" }, clock = { now: 1e12 };
  const send = (p, m) => game.message(p, keep.parse(m), clock.now), tick = (seconds) => { for (let i = 0; i < seconds * 10; i++) { clock.now += 100; hold(game.debug.sw); game.step(clock.now); } };
  game.join(a, clock.now); game.join(b, clock.now);
  send(a, { t: "swjoin", f: 0 }); send(b, { t: "swjoin", f: 1 }); send(a, { t: "swready", on: 1 }); send(b, { t: "swready", on: 1 });
  tick(T.countdown + 1);
  assert.equal(game.debug.sw.phase, P.battle);
  return { game, a, b, db, clock, send, tick, mine: (p) => game.debug.sw.ships[game.debug.sw.shipOf(p.id)], heard: () => new Promise((r) => setTimeout(r, 5)) };
};
const PROG = globalThis.BL.keepProgress;

test("regression: a page's word alone fitted a ranked ship with upgrades never bought and called down Thor's Light; both are now held to the saved progress", async () => {
  const poor = PROG.fresh(), rich = { ...PROG.fresh(), xp: PROG.MAX_XP, shipXp: PROG.MAX_SHIP_XP, ships: ["small"], upgrades: { small: { hull: 2, guns: 1 } }, gear: ["thor"] };
  const h = hosted({ 1: poor, 2: rich });
  h.clock.now += 20000;
  h.send(h.a, { t: "swfit", s: h.mine(h.a).s, h: 3, g: 3, v: 3 }); h.send(h.b, { t: "swfit", s: h.mine(h.b).s, h: 3, g: 1, v: 0 });
  await h.heard();
  assert.equal(h.mine(h.a).fit, 0, "nothing bought, nothing fitted");
  assert.equal(h.mine(h.b).fit, 210, "and no more than was bought");
  const sw = h.game.debug.sw, near = () => { sail(sw, h.mine(h.a), A.x + 150, A.z + 330); sail(sw, h.mine(h.b), A.x + 230, A.z + 330); };
  near(); h.send(h.a, { t: "swact", s: h.mine(h.a).s, a: "thor" }); h.send(h.a, { t: "swact", s: h.mine(h.a).s, a: "sail" }); await h.heard();
  assert.ok(!sw.events.some((e) => e[1] === "thor") && !(h.mine(h.a).fx.sail > 0), "at ship level 1 the helm has none of them");
  near(); h.send(h.b, { t: "swact", s: h.mine(h.b).s, a: "thor" }); await h.heard();
  assert.ok(sw.events.some((e) => e[1] === "thor"), "its buyer has it");
});

test("regression: a page asleep or cut off as a match ended was never paid; what it is owed now waits for it, its own alone, once", async () => {
  const h = hosted({}), sw = h.game.debug.sw, of = (p) => h.game.stateFor(p, h.clock.now).swdue;
  assert.equal(of(h.a), undefined);
  sw.debug.score[0] = 1;
  for (let i = 0; i < T.battle + 2 && sw.phase === P.battle; i++) { sw.debug.score[0] = 1; sw.debug.score[1] = 0; h.tick(1); }
  h.game.leave(h.a);
  h.tick(T.results + 1);
  assert.equal(sw.phase, P.idle);
  h.game.join(h.a, h.clock.now);
  const due = of(h.a);
  assert.ok(due && due.f === 0 && due.winner === 0 && due.part > 0.9, "still owed after the results are gone");
  assert.equal(of(h.b).f, 1, "each their own");
  h.send(h.a, { t: "swpaid", n: due.n + 1 }); assert.ok(of(h.a), "another match's is no answer");
  h.send(h.a, { t: "swpaid", n: due.n }); assert.equal(of(h.a), undefined, "paid once");
});

test("regression: a heading was clamped at 10 rad, so a ship turned twice about was judged at the wrong bow; now it is wrapped", () => {
  for (const [t, more] of [["swship", { s: 0, x: 0, z: 0, v: 0 }], ["ship", { k: "large", x: 0, z: 0, v: 0, hp: 5, sink: -1 }], ["deck", { s: 1, a: 0, c: 0, y: 0 }]]) {
    const f = t === "deck" ? "ry" : "yaw", m = keep.parse({ t, ...more, [f]: 14 });
    assert.ok(Math.abs(Math.sin(m[f]) - Math.sin(14)) < 0.01 && Math.abs(Math.cos(m[f]) - Math.cos(14)) < 0.01, t);
    assert.equal(keep.parse({ t, ...more, [f]: "north" }), null);
  }
});

test("regression: the arena lay past the yard's reporting areas, so others drew its players hundreds of metres off", () => {
  const context = { window: { BL: {} } };
  runInNewContext(readFileSync(new URL("../../src/js/zone-map.js", import.meta.url), "utf8"), context);
  const Z = context.window.BL.zoneMap, B = L.BOUNDS;
  for (let x = B.x0; x <= B.x; x += 40) for (let z = B.z0; z <= B.z1; z += 40) {
    const o = Z.originOf(Z.frameZone("keep-yard", x, z, ""));
    assert.ok(Math.abs(x - o.x) <= 200 && Math.abs(z - o.z) <= 200, `${x}, ${z} is reported from ${o.x}, ${o.z}`);
  }
});
