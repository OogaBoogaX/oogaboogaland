// Valhodl's saved progress: who may read and write it, what a write may claim, and a stale write's answer; and the
// Keep object's word on each player's level.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createKeepProgressHandler, dataOf, purseOf } from "../src/keep-progress.js";
import { keep } from "../src/games/keep.js";

const SITE = "https://obl.example", P = globalThis.BL.keepProgress;
// A D1 that holds one table in a Map, answering the handler's two statements.
const database = () => {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return { bind: (...a) => ({
        first: async () => { const r = rows.get(a[0]); return r ? { ...r } : null; },
        run: async () => {
          const [id, data, revision, updated, was, credit] = a, r = rows.get(id);
          if (r && r.revision !== was) return { meta: { changes: 0 } };
          rows.set(id, { data, revision, updated_at: updated, credit });
          return { meta: { changes: 1 } };
        }
      }) };
    }
  };
};
const record = (xp, bananas = 0) => ({ p: { xp, shipXp: 0, mastery: {}, ships: [], upgrades: {} }, purse: { bananas, owned: [], active: null, levels: {}, use: {} }, quests: {} });
const setup = (signedIn = true) => {
  let clock = 1_000_000;
  const env = { SITE_ORIGIN: SITE, DB: database() };
  const handler = createKeepProgressHandler(async () => signedIn ? { player: { id: 7 }, session: {} } : null, () => clock);
  const call = (method, body, origin = SITE) => handler(new Request(`${SITE}/api/keep/progress`, { method, headers: { origin, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env);
  return { env, call, wait: (s) => { clock += s * 1000; } };
};

test("rule: progress is read and written only by its signed-in account, from the site", async () => {
  const { call } = setup(false);
  assert.equal((await call("GET")).status, 401);
  const other = setup();
  assert.equal((await other.call("GET", null, "https://evil.example")).status, 403);
  const first = await (await other.call("GET")).json();
  assert.deepEqual(first, { revision: 0, data: null, summary: null });
});

test("rule: a write is checked whole and refused when malformed", async () => {
  const { call } = setup();
  assert.equal((await call("PUT", { revision: 0, data: { p: { xp: -1, shipXp: 0 }, purse: record(0).purse, quests: {} } })).status, 400);
  assert.equal((await call("PUT", { revision: 0, data: { ...record(10), purse: { bananas: 1, owned: ["nothing"] } } })).status, 400);
  assert.equal(dataOf(record(10)).p.xp, 10);
});
test("rule: a purse saved before the dagger went reads with the sword in its place and its levels on the three", () => {
  const old = purseOf({ bananas: 7, owned: ["dagger", "wand", "staff"], active: "dagger", levels: { wand: 3, staff: 4 }, use: { staff: 3 } });
  assert.deepEqual(old, { v: 2, bananas: 7, owned: ["sword", "wand"], active: "sword", levels: { wand: 2 }, use: {} });
  assert.deepEqual(purseOf({ bananas: 0, owned: ["dagger", "sword"], active: "sword" }).owned, ["sword"], "one sword, not two");
  assert.equal(purseOf({ v: 2, bananas: 0, owned: ["dagger"], active: null }), null, "a new purse holds no dagger");
  assert.deepEqual(purseOf({ v: 2, bananas: 5, owned: ["sword", "staff"], active: "staff", levels: { staff: 3 }, use: { staff: 2 } }), { v: 2, bananas: 5, owned: ["sword"], active: null, levels: {}, use: {} }, "the staff, gone from the land, is let go");
  assert.equal(purseOf({ v: 2, bananas: 0, owned: ["sword"], active: null, levels: { sword: 4 } }), null, "nor a fourth level");
});

test("rule: a first write brings in at most the import's worth, and later ones at most what time allows", async () => {
  const { call, wait } = setup();
  const one = await (await call("PUT", { revision: 0, data: record(90000, 99999) })).json();
  assert.equal(one.cut, true);
  assert.ok(one.data.p.xp < 2000 && one.data.purse.bananas === 500, "the import is bounded");
  wait(60);
  const two = await (await call("PUT", { revision: one.revision, data: record(one.data.p.xp + 500, 500) })).json();
  assert.equal(two.cut, false);
  assert.equal(two.data.p.xp, one.data.p.xp + 500);
  wait(1);
  const three = await (await call("PUT", { revision: two.revision, data: record(98000, 500) })).json();
  assert.equal(three.cut, true);
  assert.ok(three.data.p.xp < 98000, "a level 21 claimed at once is cut back");
});

test("regression: back-to-back writes each claimed two minutes' slack and reached level 21 in about fourteen; now they share one pool", async () => {
  const { call, wait } = setup();
  let r = await (await call("PUT", { revision: 0, data: record(0) })).json(), gained = 0;
  for (let i = 0; i < 20; i++) {
    wait(1);
    const next = await (await call("PUT", { revision: r.revision, data: record(r.data.p.xp + 7000, 0) })).json();
    gained += next.data.p.xp - r.data.p.xp; r = next;
  }
  assert.ok(gained <= P.POOL.xp + 20 * P.allowance(1).xp, `twenty writes a second apart gain at most one pool and twenty seconds' play (${gained})`);
  assert.ok(P.levelOf(r.data.p.xp) < 10, "nowhere near level 21");
  wait(P.POOL.xp / P.allowance(1).xp);
  const later = await (await call("PUT", { revision: r.revision, data: record(r.data.p.xp + 5000, 0) })).json();
  assert.equal(later.cut, false, "after two quiet minutes a quest's burst fits again");
});

test("regression: the pool cut Old Gunnar's last quest (4,000 ship XP) for good; a quest done pays its own reward on top, once", async () => {
  const { call, wait } = setup();
  const start = { ...record(5000, 100), p: { ...record(5000).p, shipXp: 20000, done: ["lanes", "outpost", "redgalleon"] } };
  let r = await (await call("PUT", { revision: 0, data: start })).json();
  wait(2);
  const done = { ...r.data, p: { ...r.data.p, xp: r.data.p.xp + 4000, shipXp: r.data.p.shipXp + 4000, done: [...r.data.p.done, "wall"] }, purse: { ...r.data.purse, bananas: r.data.purse.bananas + 2000 } };
  const two = await (await call("PUT", { revision: r.revision, data: done })).json();
  assert.equal(two.cut, false, "the wall's reward is kept whole");
  assert.equal(two.data.p.shipXp, r.data.p.shipXp + 4000);
  wait(2);
  const again = { ...two.data, p: { ...two.data.p, xp: two.data.p.xp + 4000, shipXp: two.data.p.shipXp + 4000 } };
  const three = await (await call("PUT", { revision: two.revision, data: again })).json();
  assert.equal(three.cut, true, "the same quest claimed again is cut back to what time allows");
});

test("rule: the two dice quests pay their experience and bananas on top of the pool, no ship experience, and once", async () => {
  const { call, wait } = setup();
  const start = { ...record(5000, 100), p: { ...record(5000).p, done: ["crystal", "cannon", "lanes"] } };
  let r = await (await call("PUT", { revision: 0, data: start })).json();
  // The pool spent whole, so nothing but each quest's own reward can carry it.
  r = await (await call("PUT", { revision: r.revision, data: { ...r.data, p: { ...r.data.p, xp: r.data.p.xp + P.POOL.xp }, purse: { ...r.data.purse, bananas: r.data.purse.bananas + P.POOL.bananas } } })).json();
  assert.equal(r.cut, false);
  for (const [id, ware] of [["citadel", "cdie"], ["frost", "die"]]) {
    wait(2);
    const d = r.data, next = { ...d, p: { ...d.p, xp: d.p.xp + 1000, done: [...d.p.done, id] }, purse: { ...d.purse, bananas: d.purse.bananas + 400, owned: [...d.purse.owned, ware] }, quests: { ...d.quests, [id]: "done" } };
    const two = await (await call("PUT", { revision: r.revision, data: next })).json();
    assert.equal(two.cut, false, `${id} is kept whole`);
    assert.deepEqual([two.data.p.xp - d.p.xp, two.data.purse.bananas - d.purse.bananas, two.data.p.shipXp - d.p.shipXp, two.data.quests[id]], [1000, 400, 0, "done"]);
    r = two;
  }
  // Written again without being newly done, neither pays.
  const d = r.data, again = await (await call("PUT", { revision: r.revision, data: { ...d, p: { ...d.p, xp: d.p.xp + 1000 }, purse: { ...d.purse, bananas: d.purse.bananas + 400 } } })).json();
  assert.equal(again.cut, true);
  assert.ok(again.data.p.xp < d.p.xp + 1000 && again.data.purse.bananas < d.purse.bananas + 400);
});

test("rule: the server answers each record's level, rank, ship level and ship rank from what it stored", async () => {
  const { call, wait } = setup();
  const one = await (await call("PUT", { revision: 0, data: { ...record(1000), p: { ...record(1000).p, shipXp: 700 } } })).json();
  assert.deepEqual(one.summary, { level: 4, rank: "Karl", shipLevel: 2, shipRank: "Deckhand", xp: 1000, shipXp: 700 });
  wait(5);
  const read = await (await call("GET")).json();
  assert.deepEqual(read.summary, one.summary);
});

test("rule: a ShipWars match pays its win or loss for the share of it played, sinkings and islands whole, and a quarter of all of it in practice", () => {
  const pay = (o) => P.shipwarsPay({ won: true, ranked: true, part: 1, sinks: 0, takes: 0, ...o });
  assert.deepEqual(pay({}), { xp: 800, shipXp: 400, bananas: 300 });
  assert.deepEqual(pay({ won: false }), { xp: 300, shipXp: 150, bananas: 100 });
  assert.deepEqual(pay({ sinks: 2, takes: 3 }), { xp: 1325, shipXp: 663, bananas: 395 });
  assert.deepEqual(pay({ part: 0.5, sinks: 2, takes: 3 }), { xp: 925, shipXp: 463, bananas: 245 });
  assert.deepEqual(pay({ ranked: false, sinks: 2 }), { xp: 275, shipXp: 138, bananas: 88 });
  const s = P.fresh();
  P.shipwars(s, pay({ won: false }));
  assert.deepEqual([s.xp, s.shipXp], [300, 150]);
});

test("rule: a write on an old revision is refused with what is stored", async () => {
  const { call } = setup();
  const one = await (await call("PUT", { revision: 0, data: record(100) })).json();
  const stale = await call("PUT", { revision: 0, data: record(200) });
  assert.equal(stale.status, 409);
  const body = await stale.json();
  assert.equal(body.revision, one.revision);
  assert.equal(body.data.p.xp, 100);
});

test("rule: the Keep object tells the land each player's level and counts their level-ups", () => {
  const game = keep.create(), a = { id: 1 }, b = { id: 2 };
  assert.equal(keep.parse({ t: "lv", lv: 0 }), null);
  assert.equal(keep.parse({ t: "lv", lv: 22 }), null);
  assert.equal(game.message(a, keep.parse({ t: "lv", lv: 3 })), true);
  assert.equal(game.message(a, keep.parse({ t: "lv", lv: 3 })), false);
  game.message(b, keep.parse({ t: "lv", lv: 1 }));
  game.message(a, keep.parse({ t: "lv", lv: 4 }));
  assert.deepEqual(game.state().lv, [[1, 4, 1], [2, 1, 0]]);
  game.leave(a);
  assert.deepEqual(game.state().lv, [[2, 1, 0]]);
  assert.equal(game.save(), null, "levels are never saved");
});

test("rule: the Keep hands on each player's ship, weapon and attacks, checked, and keeps the latest weapon for whoever comes in", () => {
  const game = keep.create(), a = { id: 1, display: "Ann" };
  assert.equal(keep.parse({ t: "ship", k: "raft", x: 0, z: 0, yaw: 0, v: 0, hp: 3, sink: -1 }), null, "no such kind of ship");
  assert.equal(keep.parse({ t: "ship", k: "small", x: "far", z: 0, yaw: 0, v: 0, hp: 3, sink: -1 }), null);
  assert.equal(keep.parse({ t: "arm", id: "spoon", level: 1 }), null);
  assert.equal(keep.parse({ t: "arm", id: "dagger", level: 1 }), null, "the dagger is gone");
  assert.equal(keep.parse({ t: "arm", id: "sword", level: 4 }), null, "three levels a weapon");
  assert.equal(keep.parse({ t: "atk", k: "dance", x: 0, y: 0, z: 0, yaw: 0 }), null);
  const ship = keep.parse({ t: "ship", k: "small", x: 9000, z: -12.3, yaw: 1, v: 5, hp: 3, sink: -1, helm: 1 });
  assert.equal(ship.x, 2000, "held inside the land's bounds");
  assert.deepEqual(game.message(a, ship), { relay: { t: "ship", k: "small", x: 2000, z: -12.3, yaw: 1, v: 5, hp: 3, sink: -1, helm: true, use: false, max: 30 } });
  game.message(a, keep.parse({ t: "arm", id: "sword", level: 3 }));
  const hit = game.message(a, keep.parse({ t: "atk", k: "cast", x: 1, y: 2, z: 3, yaw: 0.5, dx: 0, dy: 0.1, dz: 1, w: "wand", lv: 2 }));
  assert.equal(hit.relay.k, "cast"); assert.equal(hit.relay.w, "wand");
  assert.deepEqual(game.state().ships, [[1, "small", 2000, -12.3, 1, 5, 3, -1, 1, "Ann", 30]]);
  assert.deepEqual(game.state().arms, [[1, "sword", 3]]);
  game.leave(a);
  assert.deepEqual(game.state().arms, [], "the weapon goes with the player");
  game.message(a, keep.parse({ t: "ship", k: "small", off: 1 }));
  assert.deepEqual(game.state().ships, [], "sunk or left, she is gone");
});

test("rule: a ship whose captain's connection drops waits for them with her crew at her guns, and goes for good if they do not come back", () => {
  const game = keep.create(), a = { id: 1, display: "Ann" }, b = { id: 2 };
  let now = 1e9;
  const tell = (t) => game.message(a, keep.parse({ t: "ship", k: "small", x: 10, z: 0, yaw: 0, v: 5, hp: 3, sink: -1, helm: 1 }), t);
  game.join(a, now); game.join(b, now);
  tell(now); game.message(a, keep.parse({ t: "ship", k: "row", x: 30, z: 0, yaw: 0, v: 0, hp: 3, sink: -1 }), now);
  game.message(b, keep.parse({ t: "gun", o: 1, k: "small", g: 0 }), now);
  game.leave(a, now);
  assert.deepEqual(game.state().ships.map((r) => [r[1], r[5], r[8]]), [["small", 0, 0], ["row", 0, 0]], "she lies still, steered by nobody");
  assert.deepEqual(game.state().guns, [[2, 1, "small", 0]], "her crew keep their guns");
  // Back within the time, their page tells of her and she is theirs for as long as before.
  now += 20000; game.join(a, now); tell(now); game.step(now += 60000);
  assert.equal(game.state().ships.length, 2, "back in time, she stays");
  // Gone for good: the land ticks until her time is up, then says so and saves, and her guns are let go.
  game.leave(a, now);
  assert.equal(game.running(now), true, "ticking for whoever is still here");
  assert.equal(game.step(now + 29000), false);
  assert.equal(game.step(now + 30000), true);
  assert.deepEqual([game.state().ships.map((r) => r[1]), game.state().guns], [["row"], []], "only the rowboat is left");
  // The last player gone, no tick is left to save: neither the object nor a record written before brings her back later.
  const last = keep.create();
  last.join(a, now); last.message(a, keep.parse({ t: "ship", k: "small", x: 10, z: 0, yaw: 0, v: 0, hp: 3, sink: -1, helm: 1 }), now);
  const saved = last.save(); last.leave(a, now);
  last.join(b, now + 30000);
  assert.deepEqual(last.state().ships, []);
  const early = keep.create(), late = keep.create();
  early.restore(saved, now + 5000); late.restore(saved, now + 30000);
  assert.deepEqual([early.state().ships.length, late.state().ships.length], [1, 0], "a restart keeps her only while her captain may still be aboard");
});

test("rule: a page that knows the land's enemies by another list is sent none of them and strikes none", () => {
  const F = globalThis.BL.keepFoesSim, f = F.posts().findIndex((p) => p.kind === "green"), q = F.posts()[f].post;
  const game = keep.create(), a = { id: 1 }, old = { id: 2 }, older = { id: 3 };
  for (const p of [a, old, older]) game.join(p);
  game.message(a, keep.parse({ t: "lv", lv: 1, posts: F.posts().length }));
  game.message(old, keep.parse({ t: "lv", lv: 1, posts: F.posts().length + 15 }));
  game.message(older, keep.parse({ t: "lv", lv: 1 }));
  game.message(a, keep.parse({ t: "pos", x: q.x + 6, y: q.y, z: q.z }));
  game.step(1e6); game.step(1e6 + 100);
  assert.ok(game.stateFor(a).land.rows.some((r) => r[0] === f), "a page of this list is sent them");
  for (const p of [old, older]) {
    assert.equal(JSON.parse(JSON.stringify(game.stateFor(p))).land, undefined, "no word of them at all, so it runs its own");
    game.message(p, keep.parse({ t: "fhit", f, n: 64, mine: true }));
  }
  assert.ok(!game.state().land.ev.some((e) => e[1] === "die"), "nor does its blow land");
  game.message(a, keep.parse({ t: "fhit", f, n: 64, mine: true }));
  assert.ok(game.state().land.ev.some((e) => e[1] === "die"));
});

test("contract: the Keep hands on where each ship was struck and where each player stands aboard her, checked", () => {
  const game = keep.create(), a = { id: 1, display: "Ann" }, b = { id: 2, display: "Bo" };
  const hurt = keep.parse({ t: "ship", k: "small", x: 10, z: 0, yaw: 0, v: 0, hp: 1, sink: -1, helm: 1, dm: [3.456, -1, 1, -9, 2, 1] });
  assert.deepEqual(hurt.dm, [3.46, -1, 1, -9, 2, 1], "each ring her place and the points lost there");
  assert.deepEqual(game.message(a, hurt).relay.dm, [3.46, -1, 1, -9, 2, 1]);
  for (const dm of [[1, 2], [1, 2, 0], [1, 2, 1.5], [1, "x", 1], Array.from({ length: 27 }, () => 1)])
    assert.equal(keep.parse({ t: "ship", k: "small", x: 10, z: 0, yaw: 0, v: 0, hp: 1, sink: -1, dm }).dm, undefined, "a ring list that cannot be read is none");
  assert.deepEqual(game.message(b, keep.parse({ t: "mend", o: 1, k: "small", n: 1, i: 1 })), { relay: { t: "mend", o: 1, k: "small", n: 1, i: 1 } }, "a crewmate's point says the ring it was mended at");
  assert.equal(keep.parse({ t: "mend", o: 1, k: "small", n: 1, i: 8 }).i, undefined, "no such ring");
  assert.deepEqual(game.message(b, keep.parse({ t: "deck", o: 1, k: "small", a: 2.5, c: -0.4, y: 1.1, ry: 0.3 })), { relay: { t: "deck", o: 1, k: "small", a: 2.5, c: -0.4, y: 1.1, ry: 0.3 } });
  assert.deepEqual(game.message(b, keep.parse({ t: "deck", s: 3, a: 1, c: 0, y: 1, ry: 0 })), { relay: { t: "deck", s: 3, a: 1, c: 0, y: 1, ry: 0 } }, "aboard a ShipWars ship, by her number");
  assert.deepEqual(game.message(b, keep.parse({ t: "deck", off: 1 })), { relay: { t: "deck", off: true } });
  assert.equal(keep.parse({ t: "deck", o: 1, k: "row", a: 0, c: 0, y: 0, ry: 0 }), null, "nobody walks a rowboat's deck");
  assert.equal(keep.parse({ t: "deck", o: 1, k: "small", a: "bow", c: 0, y: 0, ry: 0 }), null);
  assert.equal(keep.parse({ t: "deck", a: 0, c: 0, y: 0, ry: 0 }), null, "aboard no ship at all");
});

test("rule: one ship and one rowboat a player, kept an hour past their last use and through a restart, and a gun manned by one player alone", () => {
  const game = keep.create(), a = { id: 1, display: "Ann" }, b = { id: 2, display: "Bo" }, c = { id: 3 };
  let now = 1e9;
  const at = (k, x, helm = 1) => keep.parse({ t: "ship", k, x, z: 0, yaw: 0, v: 0, hp: 3, sink: -1, helm });
  game.join(a, now);
  game.message(a, at("small", 10), now);
  game.message(a, at("small", 20), now);
  game.message(a, at("row", 30), now);
  assert.deepEqual(game.state().ships.map((r) => [r[0], r[1], r[2]]), [[1, "small", 20], [1, "row", 30]], "one of each kind a player");
  // The rowboat left at a dock: unused for an hour, it goes as the land ticks.
  game.message(a, at("row", 30, 0), now);
  now += 30 * 60000;
  game.message(a, at("small", 25), now);
  assert.equal(game.step(now), false);
  now += 31 * 60000;
  assert.equal(game.step(now), true, "the rowboat's hour is up");
  assert.deepEqual(game.state().ships.map((r) => r[1]), ["small"]);
  // Standing aboard keeps her.
  game.message(a, keep.parse({ t: "ship", k: "small", x: 25, z: 0, yaw: 0, v: 0, hp: 3, sink: -1, use: 1 }), now + 50 * 60000);
  assert.equal(game.step(now + 70 * 60000), false, "still used 50 minutes on");
  now += 70 * 60000;
  // Guns: one player a gun, and a gun of a ship that is not there is no gun.
  assert.equal(game.message(b, keep.parse({ t: "gun", o: 1, k: "galleon", g: 0 }), now), null, "no galleon of Ann's");
  assert.ok(game.message(b, keep.parse({ t: "gun", o: 1, k: "small", g: 0 }), now).relay);
  assert.equal(game.message(c, keep.parse({ t: "gun", o: 1, k: "small", g: 0 }), now), null, "already manned");
  assert.ok(game.message(c, keep.parse({ t: "gun", o: 1, k: "small", g: 1 }), now).relay);
  assert.deepEqual(game.state().guns, [[2, 1, "small", 0], [3, 1, "small", 1]]);
  game.leave(b);
  assert.deepEqual(game.state().guns, [[3, 1, "small", 1]], "let go as they leave");
  assert.ok(game.message(c, keep.parse({ t: "shot", x: 1, y: 2, z: 3, vx: 4, vy: 5, vz: 6, f: 1 })).relay, "a ball handed on");
  // A crewmate mends her a point at a time, never past her hull.
  game.message(a, keep.parse({ t: "ship", k: "small", x: 25, z: 0, yaw: 0, v: 0, hp: 1, sink: -1, helm: 0, max: 4 }), now);
  assert.ok(game.message(c, keep.parse({ t: "mend", o: 1, k: "small", n: 1 }), now).relay);
  assert.equal(game.state().ships[0][6], 2);
  for (let i = 0; i < 5; i++) game.message(c, keep.parse({ t: "mend", o: 1, k: "small", n: 1 }), now);
  assert.equal(game.state().ships[0][6], 4, "no more than her hull");
  assert.equal(game.message(c, keep.parse({ t: "mend", o: 9, k: "small", n: 1 }), now), null, "no such ship");
  // A restart keeps the ship (steered by nobody) and, past the quest's ten minutes, not the quest.
  const data = game.save(), again = keep.create();
  assert.ok(data, "a ship lying about is a record");
  assert.equal(again.restore(data, JSON.parse(data).ships[0].at + 10000, now), true);
  assert.deepEqual(again.state().ships.map((r) => [r[0], r[1], r[8], r[9]]), [[1, "small", 0, "Ann"]]);
  assert.equal(keep.keepMs, 60 * 60000, "the record outlasts its players an hour");
});

test("rule: the Keep's raiders sleep till somebody is afloat, then run, hunting whoever is afloat, and names whose guns sank one", () => {
  const game = keep.create(), a = { id: 1 }, b = { id: 2 };
  assert.equal(game.running(), false, "nobody here: no tick");
  game.join(a);
  assert.equal(game.running(), false, "nobody afloat: the raiders sleep");
  const rows = game.state().sea.rows;
  assert.equal(rows.length, globalThis.BL.keepSeaSim.SHARED().length, "a row a raider of no quest");
  // A rowboat beside the first raider's mooring: within a few seconds she hunts it and fires.
  const [x, z] = rows[0];
  game.message(a, keep.parse({ t: "ship", k: "row", x: x + 100, z, yaw: 0, v: 0, hp: 3, sink: -1, helm: 1 }));
  assert.equal(game.running(), true, "an oar wakes them");
  let now = Date.now();
  for (let i = 0; i < 300; i++) game.step(now += 100);
  const sea = game.state().sea;
  assert.equal(sea.rows[0][6], 1, "she hunts the boat");
  assert.ok(sea.ev.some((e) => e[1] === "fire" && e[2] === 0), "and fires on it");
  assert.equal(keep.parse({ t: "hit", r: 999, n: 1 }), null, "no raider past the list");
  game.message(b, keep.parse({ t: "hit", r: 0, n: 2, mine: false }));
  game.message(a, keep.parse({ t: "hit", r: 0, n: 20, mine: true }));
  const sink = game.state().sea.ev.find((e) => e[1] === "sink");
  assert.deepEqual(sink.slice(1), ["sink", 0, 1], "sunk by player 1's own gun");
  game.message(a, keep.parse({ t: "ship", k: "row", off: 1 }), now);
  assert.equal(game.running(now), true, "still awake a while after");
  let saved = false;
  for (let i = 0; i < 260; i++) if (game.step(now += 100)) saved = true;
  assert.ok(saved, "the last tick saves");
  assert.equal(game.running(now), false, "and asleep again once nobody has sailed for a time");
  const lay = game.state().sea.rows;
  game.step(now += 1000); game.step(now += 1000);
  assert.deepEqual(game.state().sea.rows, lay, "asleep, none moves");
  // A restart (the object slept, or a deploy): the raiders lie where they lay, and events count on past the last.
  const last = game.state().sea.ev.at(-1)[0], again = keep.create();
  assert.equal(again.restore(game.save(), now, now), true);
  assert.deepEqual(again.state().sea.rows.map((r) => r.slice(0, 3)), lay.map((r) => r.slice(0, 3)));
  assert.equal(again.running(now), false);
  again.join(a);
  for (let i = 0; i < 5; i++) again.message(a, keep.parse({ t: "ship", k: "row", x: lay[1][0] + 100, z: lay[1][1], yaw: 0, v: 0, hp: 3, sink: -1, helm: 1 }), now);
  assert.equal(again.running(now), true);
  assert.ok(again.debug.sea.seq >= last - 1000, "numbered from the clock");
  game.leave(b);
  game.leave(a);
  game.message(a, keep.parse({ t: "here" }), now);
  game.leave(a);
  assert.equal(game.running(now), false, "nobody here: no tick");
});

test("rule: a hit on a sleeping raider is sent round and saved, and one saved part-way down goes on sinking after a restart", () => {
  const game = keep.create(), a = { id: 1 }, now = Date.now();
  game.join(a, now);
  assert.equal(game.debug.sea.asleep, true);
  assert.equal(game.message(a, keep.parse({ t: "hit", r: 0, n: 1, mine: true }), now), true, "while they sleep the hit goes out and is saved at once");
  assert.equal(game.running(now), false, "a hit that leaves her afloat wakes nothing");
  assert.ok(JSON.parse(game.save()).sea, "the hull it took is in the record");
  game.message(a, keep.parse({ t: "hit", r: 0, n: 20, mine: true }), now);
  assert.equal(game.running(now), true, "one that sinks her ticks until she is gone");
  const half = keep.create();
  assert.equal(half.restore(game.save(), now, now), true);
  assert.equal(half.debug.sea.asleep, false, "restored part-way down, she goes on sinking");
});

test("rule: the Keep runs the land's enemies for whoever stands near them, and names whose blow brought one down", () => {
  const game = keep.create(), a = { id: 1 }, b = { id: 2 }, F = globalThis.BL.keepFoesSim;
  game.join(a); game.join(b);
  for (const p of [a, b]) game.message(p, keep.parse({ t: "lv", lv: 1, posts: F.posts().length }));
  assert.deepEqual(game.state().land.rows, [], "nobody stands near any: none is sent");
  // Player 1 a few metres from Outpost Island's green skeleton, on its ground: it wakes and comes for them.
  const f = F.posts().findIndex((p) => p.kind === "green"), green = game.debug.land.foes[f], q = F.posts()[f].post;
  assert.equal(game.running(), false, "nor does it tick");
  game.message(a, keep.parse({ t: "pos", x: q.x + 6, y: green.y, z: q.z }));
  assert.equal(game.running(), true, "until someone stands near one");
  let now = 1e6;
  // Its grace on standing at its post first (5 s), then it comes.
  for (let i = 0; i < 70; i++) game.step(now += 100);
  const row = game.state().land.rows.find((r) => r[0] === f);
  assert.ok(row, "it is sent");
  assert.equal(row[10], 1, "it hunts player 1");
  assert.equal(keep.parse({ t: "fhit", f: 9999, n: 1 }), null, "no enemy past the list");
  assert.equal(keep.parse({ t: "pos", x: "a", y: 0, z: 0 }), null, "a stand is checked");
  game.message(b, keep.parse({ t: "fhit", f, n: 3, mine: true }));
  game.message(a, keep.parse({ t: "fhit", f, n: 64, mine: true, push: 2, dx: 1, dz: 0 }));
  const die = game.state().land.ev.find((e) => e[1] === "die");
  assert.deepEqual(die.slice(1), ["die", f, 1, 0], "brought down by player 1's blow");
  game.message(a, keep.parse({ t: "fhit", f, n: 5, mine: true }));
  assert.equal(game.state().land.ev.filter((e) => e[1] === "die").length, 1, "a fallen one falls once");
  for (let i = 0; i < 700; i++) game.step(now += 100);
  assert.ok(game.state().land.ev.some((e) => e[1] === "home" && e[2] === f), "and stands at its post again after its time");
  game.message(a, keep.parse({ t: "pos", off: 1 }));
});

test("rule: Outpost Island's blue Ooga comes after whoever walks near it and cuts in a level 2 sword's chain of three, and leaves alone anyone further off", () => {
  const F = globalThis.BL.keepFoesSim, L = globalThis.BL.keepLayout, P = F.posts(), f = P.findIndex((p) => p.kind === "blueooga"), q = P[f].post;
  assert.ok(P.filter((p) => p.kind === "blueooga").length === 1 && P[f].chase === "outward" && L.outsideCourtyard(q.x, q.z), "one, outside Outpost Island's courtyard and nowhere else");
  const run = (x, z) => {
    const game = keep.create(), a = { id: 1 };
    game.join(a);
    game.message(a, keep.parse({ t: "pos", x, y: L.supportAt(x, z, 4), z }));
    const cuts = [];
    let now = 1e6, row = null;
    for (let i = 0; i < 60; i++) {
      game.step(now += 100);
      row = game.state().land.rows.find((r) => r[0] === f) || row;
      if (row && row[6] >= 0 && cuts.at(-1) !== row[7]) cuts.push(row[7]);
    }
    game.message(a, keep.parse({ t: "pos", off: 1 }));
    return { row, cuts };
  };
  const near = run(q.x - 5, q.z);
  assert.equal(near.row[10], 1, "it hunts the player near it at once");
  assert.deepEqual(near.cuts.slice(0, 3), [0, 1, 2], "its cuts come as a chain: slash, sweep, spin");
  assert.equal(run(q.x - 22, q.z).row[10], 0, "and leaves alone one further off");
});

test("rule: the Skull Ogre alone keeps Cold Storj's bridge: a Draugr's strength and speed a third again its size, he comes only for whoever is near, leaves off once they are off the bridge, and nothing rises where he falls, till he is back at his post", () => {
  const F = globalThis.BL.keepFoesSim, L = globalThis.BL.keepLayout, P = F.posts(), f = P.findIndex((p) => p.kind === "skullogre"), q = P[f].post, A = F.AI.skullogre, W = F.AI.draugr;
  assert.ok(P.filter((p) => p.kind === "skullogre").length === 1 && P.filter((p) => L.onStorjBridge(p.post.x, p.post.z)).length === 1 && L.onStorjBridge(q.x, q.z), "one, and nobody else on it");
  for (const kind of ["ogre", "yellow", "troll", "spikedlarge"]) assert.ok(!P.some((p) => p.kind === kind), `no ${kind} in the yard`);
  for (const key of ["hp", "blow", "level", "walk", "run", "combo"]) assert.deepEqual(A[key], W[key], key);
  for (const key of ["near", "far", "r", "reach", "tall"]) assert.ok(Math.abs(A[key] / W[key] - 1.3) < 0.02, `a third again as large: ${key}`);
  const sim = F.create(), k = sim.foes[f], p = { id: 1, x: q.x + 23, y: q.y, z: q.z }, run = (s) => { for (let i = 0; i < s * 20; i++) sim.step(0.05, [p]); };
  run(2); assert.ok(!k.hunting, "not from 23 m");
  p.x = q.x + 18; const cuts = [];
  for (let i = 0; i < 200; i++) { const was = k.swing, cut = k.cut; sim.step(0.05, [p]); if (k.swing >= 0 && (was < 0 || cut !== k.cut)) cuts.push(k.cut); }
  assert.deepEqual(cuts.slice(0, 3), [0, 1, 2], "from 18 m, and strikes the chain");
  p.x = q.x + 55; run(30);
  assert.ok(!k.hunting && Math.hypot(k.x - q.x, k.z - q.z) < 1.5, "left, he goes back to his post");
  sim.hurt(f, 64, 1); assert.ok(k.dead >= 0); run(2);
  assert.ok(sim.foes.length === P.length && !sim.foes.some((o) => o.from !== undefined), "nothing rises where he fell");
  run(A.respawn);
  assert.ok(k.dead < 0 && Math.hypot(k.x - q.x, k.z - q.z) < 1.5, "and he is back after a while");
});

test("rule: the Frost Warden, in his arena at the far end of the caves and as strong as the Large Spiked Skeleton, slams the ground three times running at a player out of his reach, each along a line fixed as the mace lands, lunges at them into his chain, and waits before he does it again", () => {
  const F = globalThis.BL.keepFoesSim, C = globalThis.BL.keepBeneathFoes, { BENEATH } = globalThis.BL.keepHallsLayout, { ARENA } = globalThis.BL.keepBeneathLayout, P = C.posts();
  const f = P.findIndex((p) => p.kind === "frostwarden"), post = P[f].post, q = { ...post, x: BENEATH.x + ARENA.x }, A = F.AI.frostwarden, W = A.quake;
  assert.ok(P.filter((p) => p.kind === "frostwarden").length === 1 && !F.posts().some((p) => p.kind === "frostwarden") && post.x > BENEATH.x + ARENA.hall.x0 + 15 && post.x < BENEATH.x + ARENA.hall.edge, "one, deep in the hallway behind it, short of its end");
  for (const key of ["hp", "blow"]) assert.equal(A[key], F.AI.spikedlarge[key], key);
  assert.equal(A.run, F.AI.spikedlarge.run * 0.75, "a quarter slower");
  for (const key of ["near", "far", "reach", "r", "tall"]) assert.ok(A[key] < F.AI.spikedlarge[key], `a fifth smaller than he is: ${key}`);
  // A player at (dx, dz) from him in the arena's middle; he alone is run.
  const meet = (dx, dz, s) => {
    const sim = F.create({ posts: [{ ...P[f], post: q }], world: C.world }), k = sim.foes[0], p = { id: 1, x: q.x + dx, y: q.y, z: q.z + dz }, slams = [], cuts = [];
    let seq = 0, fast = 0;
    for (let t = 0; t < s; t += 0.05) {
      sim.step(0.05, [p]);
      for (const e of sim.events) if (e[0] > seq) { seq = e[0]; if (e[1] === "quake") slams.push({ t, e, x: p.x, z: p.z }); }
      if (k.swing >= 0 && cuts.at(-1)?.cut !== k.cut) cuts.push({ t, cut: k.cut });
      fast = Math.max(fast, k.v);
    }
    return { slams, cuts, fast };
  };
  const far = meet(-14, -8, 7.5), [rear, land] = far.slams, last = far.slams[5];
  assert.ok(rear.e.length === 3 && land.e.length === 8 && land.t - rear.t >= W.wind - 0.1, "he rears up, and then it lands");
  assert.deepEqual(far.slams.map((s) => s.e.length), [3, 8, 3, 8, 3, 8], "three times, and no more for a while");
  assert.ok(far.cuts.length && far.cuts[0].cut === 0 && far.cuts[0].t > last.t && far.fast === W.speed, "then he lunges, faster than he runs, into the first of his chain");
  // The line runs from him through where they were as it landed, whatever they do after.
  const [, , , x, z, , yaw, long] = land.e, along = Math.hypot(land.x - x, land.z - z);
  assert.ok(Math.hypot(x + Math.sin(yaw) * along - land.x, z + Math.cos(yaw) * along - land.z) < 0.3 && long > along, "through where they stood, and past it");
  assert.equal(meet(-7, 0, 3).slams.length, 0, "never up close");
});

test("rule: the Draugr keep the caves beneath Cold Storj: one in the tunnel comes for whoever drops down the hole and nobody above it, and once after a player they follow until brought down", () => {
  const F = globalThis.BL.keepFoesSim, C = globalThis.BL.keepBeneathFoes, { BENEATH } = globalThis.BL.keepHallsLayout, { POOL, Y } = globalThis.BL.keepBeneathLayout, P = C.posts();
  const all = P.map((p, f) => ({ f, ...p })).filter((p) => p.kind === "draugr"), first = all.find((p) => p.post.drop), hall = all.find((p) => !p.post.drop);
  assert.ok(P.every((p) => p.post.y < BENEATH.under) && !F.posts().some((p) => p.kind === "draugr"), "none in the ice cave above, nor in the yard");
  assert.ok(F.AI.draugr.r === F.AI.spikedlarge.r / 2 && F.AI.draugr.hp === F.AI.spikedlarge.hp, "half the size, all of the strength");
  for (const d of all) if (!d.from) assert.ok(C.world.walk(d.post.x, d.post.z, d.post.x - 1, d.post.z, d.post.y, 0.9, 4.4), "each on ground it can walk");
  {
    const sim = F.create({ posts: P, world: C.world }), k = sim.foes[first.f], p = { id: 1, x: BENEATH.x + POOL.x, y: Y.up, z: 0 };
    for (let i = 0; i < 60; i++) sim.step(0.05, [p]);
    assert.ok(sim.foes.every((k) => !k.hunting), "whoever is in the cave above is left alone");
    p.y = Y.bed;
    let t = 0;
    assert.ok(Math.hypot(k.x - p.x, k.z - p.z) > 55, "from well off, by the stone halls");
    for (; t < 12 && k.swing < 0; t += 0.05) sim.step(0.05, [p]);
    assert.ok(t < 12 && sim.foes.every((c) => c === k || !c.hunting), "down the hole it comes to them in the pool, alone, and strikes");
  }
  // One below never leaves off, however far they lead it.
  const { f, post } = hall, sim = F.create({ posts: P, world: C.world }), k = sim.foes[f], p = { id: 1, x: post.x - 5, y: post.y, z: post.z };
  for (let i = 0; i < 20; i++) sim.step(0.05, [p]);
  p.x -= 45;
  for (let i = 0; i < 60; i++) sim.step(0.05, [p]);
  assert.ok(k.hunting && k.target === 1, "never leaves off");
  // The one by the way in stands dry, and finds its way into the sunken pool by its steps, onto the terrace and the dais
  // by theirs, and back down the tunnel.
  const { HALL } = globalThis.BL.keepBeneathLayout, B = HALL.basin, way = F.create({ posts: [P[f]], world: C.world }), one = way.foes[0], at = { id: 1, x: post.x + 3, y: post.y, z: post.z };
  assert.ok(post.y === Y.base && Math.hypot((post.x - BENEATH.x - B.x) / B.a, (post.z - B.z) / B.b) > 1.3, "out of the pool");
  for (let i = 0; i < 10; i++) way.step(0.05, [at]);
  for (const [x, z, y] of [[B.x, B.z, B.bed], [196, 0, Y.base], [176, -14, HALL.terrace.y], [191, 15, HALL.dais.y], [116, 0, Y.base]]) {
    at.x = BENEATH.x + x; at.z = z; at.y = y;
    for (let i = 0; i < 400; i++) way.step(0.05, [at]);
    assert.ok(one.hunting && Math.hypot(one.x - at.x, one.z - at.z) < 5 && Math.abs(one.y - y) < 1.3, `it comes to them at ${x}, ${z}`);
  }
});

test("rule: once all that keep the caves' bridge are down, more come out over its stairs, and the first are not back until those are gone and nobody is near", () => {
  const F = globalThis.BL.keepFoesSim, C = globalThis.BL.keepBeneathFoes, { BENEATH } = globalThis.BL.keepHallsLayout, { STAIRS, BRIDGE } = globalThis.BL.keepBeneathLayout, P = C.posts();
  const sim = F.create({ posts: P, world: C.world }), first = sim.foes.filter((k) => k.keeps === "bridge"), second = sim.foes.filter((k) => k.from === "bridge");
  const p = { id: 1, x: BENEATH.x + STAIRS.x, y: STAIRS.y0, z: 0 }, run = (s) => { for (let i = 0; i < s * 20; i++) sim.step(0.05, [p]); }, up = (list) => list.filter((k) => !k.off && k.dead < 0).length;
  assert.ok(first.length === 6 && second.length === 6 && up(second) === 0, "six on it, six waiting");
  assert.ok([1, -1].every((s) => second.filter((k) => P[k.f].post.z * s > STAIRS.gate).length === 3), "three behind either gatehouse");
  for (const k of first.slice(1)) sim.hurt(k.f, 64, 1);
  run(3);
  assert.equal(up(second), 0, "none while one still stands");
  sim.hurt(first[0].f, 64, 1); run(1.5);
  assert.ok(up(second) === 6 && second.every((k) => k.hunting), "then all of them, after the player");
  run(8);
  assert.ok(second.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 6 && Math.abs(k.y - p.y) < 1), "down the stairs to the bridge");
  // And back up the other flight after someone.
  p.z = -(STAIRS.z1 + 1.8); p.y = STAIRS.y1; run(12);
  assert.ok(second.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 6 && Math.abs(k.y - p.y) < 1), "and up them");
  p.z = 0; p.y = STAIRS.y0; run(100);
  assert.equal(up(first), 0, "the first stay down while the second are about");
  for (const k of second) sim.hurt(k.f, 64, 1);
  run(100);
  assert.equal(up(first) + up(second), 0, "and while the player is by");
  p.x = BENEATH.x + BRIDGE.x0 - 90; p.y = P.find((q) => q.post.drop).post.y; run(5);
  assert.ok(up(first) === 6 && up(second) === 0, "and are back once they have gone");
});

test("rule: five Small Spiked Skeletons walk the inside of Cold Storj's wall of dice and go for whoever is within 30 m of one", () => {
  const F = globalThis.BL.keepFoesSim, L = globalThis.BL.keepLayout, O = L.STORJ, P = F.posts(), five = P.map((q, f) => ({ f, ...q })).filter((q) => q.kind === "spikedsmall" && q.post.patrol);
  assert.equal(five.length, 5);
  const { f, post } = five[1], R = Math.hypot(post.x - O.x, post.z - O.z);
  // A player at the same ring, `m` metres round it from where the enemy now is.
  const meet = (m) => {
    const sim = F.create(), k = sim.foes[f], p = { id: 1, x: O.x, y: 60, z: O.z };
    for (let i = 0; i < 400; i++) sim.step(0.05, [p]);
    assert.ok(k.v > 0 || Math.hypot(k.x - post.x, k.z - post.z) > 3, "it walks its round");
    const a = Math.atan2(k.z - O.z, k.x - O.x) + m / R;
    p.x = O.x + Math.cos(a) * R; p.z = O.z + Math.sin(a) * R; p.y = L.supportAt(p.x, p.z, 4);
    sim.step(0.05, [p]); sim.step(0.05, [p]);
    return k.hunting;
  };
  assert.equal(meet(27), true, "27 m off");
  assert.equal(meet(36), false, "but not 36");
});

test("rule: Outpost Island's skeletons stand about outside its courtyard, come after whoever walks near one there, and leave alone whoever is in the courtyard", () => {
  const F = globalThis.BL.keepFoesSim, L = globalThis.BL.keepLayout, O = L.OUTPOST, f = F.posts().findIndex((p) => p.kind === "outskeleton"), q = F.posts()[f].post;
  assert.ok(f >= 0 && O.foes.skeletons.length === 15 && F.posts().slice(f, f + 15).every((p) => p.kind === "outskeleton" && p.chase === "outward" && L.outsideCourtyard(p.post.x, p.post.z)), "fifteen outside the courtyard, all together");
  const run = (x, z, steps) => {
    const game = keep.create(), a = { id: 1 };
    game.join(a);
    game.message(a, keep.parse({ t: "pos", x, y: 0, z }));
    let now = 1e6, row = null, swung = false;
    for (let i = 0; i < steps; i++) {
      game.step(now += 100);
      const r = game.state().land.rows.find((r) => r[0] === f);
      row = r || row;
      if (row && row[6] >= 0) swung = true;
    }
    return { row, swung };
  };
  // A few metres from it toward the keep, still outside the courtyard.
  const d = Math.hypot(q.x - O.x, q.z - O.z), nx = q.x - (q.x - O.x) / d * 1.5, nz = q.z - (q.z - O.z) / d * 1.5, near = run(nx, nz, 40);
  assert.ok(L.outsideCourtyard(nx, nz), "that stand is outside the courtyard");
  assert.ok(near.row[10] === 1 && near.swung, "it hunts the player near it at once and swings at them");
  // In the courtyard by the keep, it stays at its spot and takes no one.
  const inside = run(O.x + (q.x - O.x) / d * 20, O.z + (q.z - O.z) / d * 20, 60);
  assert.ok(L.inCourtyard(O.x + (q.x - O.x) / d * 20, O.z + (q.z - O.z) / d * 20) && (!inside.row || inside.row[10] === 0) && !inside.swung, "one in the courtyard is left alone");
});

test("rule: the caves beneath Cold Storj run their Small Spiked Skeletons for whoever is down there: two players there see one hunt and fall, a player elsewhere gets none of it, and in the pool nobody is hunted but by the Draugr that comes for whoever drops in", () => {
  const { posts } = globalThis.BL.keepBeneathFoes, { BENEATH } = globalThis.BL.keepHallsLayout, { POOL, Y } = globalThis.BL.keepBeneathLayout;
  const game = keep.create(), a = { id: 1 }, b = { id: 2 }, c = { id: 3 }, q = posts()[0].post;
  for (const p of [a, b, c]) game.join(p);
  assert.equal(keep.parse({ t: "cavepos", x: "a", y: 0, z: 0 }), null, "a stand is checked");
  assert.equal(keep.parse({ t: "cavehit", f: posts().length, n: 1 }), null, "no enemy past the list");
  assert.equal(game.running(), false, "nobody down there: no tick");
  // Two come down to the pool, and stay in it a while.
  let now = 1e6;
  const stand = (p, x, y, z) => game.message(p, keep.parse({ t: "cavepos", x, y, z }), now), pool = BENEATH.x + POOL.x;
  const stay = (steps, x, y, z) => { for (let i = 0; i < steps; i++) { if (i % 5 === 0) { stand(a, x, y, z); stand(b, pool, Y.bed, 0); } game.step(now += 100); } };
  stay(50, pool, Y.bed, 0);
  assert.equal(game.running(now), true, "they run once somebody is down there");
  assert.ok(game.debug.cave.rows().every((r) => r[10] === 0 || posts()[r[0]].post.drop), "and leave the pool alone, but for the one that comes for whoever drops in");
  // The first walks up to one.
  const cuts = [];
  for (let i = 0; i < 60; i++) { stay(1, q.x + 3, q.y, q.z); const r = game.debug.cave.rows().find((r) => r[0] === 0); if (r && r[6] >= 0 && cuts.at(-1) !== r[7]) cuts.push(r[7]); }
  const seen = game.stateFor(a, now).cave;
  assert.equal(seen.rows.find((r) => r[0] === 0)[10], 1, "it hunts them");
  assert.deepEqual(cuts.slice(0, 3), [0, 1, 2], "with a chain of three");
  game.message(c, keep.parse({ t: "cavehit", f: 0, n: 64, mine: true }), now);
  assert.ok(!game.debug.cave.events.some((e) => e[1] === "die"), "a blow from someone not down there does nothing");
  game.message(a, keep.parse({ t: "cavehit", f: 0, n: 64, mine: true }), now);
  game.step(now += 100);
  for (const p of [a, b]) assert.ok(game.stateFor(p, now).cave.ev.some((e) => e[1] === "die" && e[2] === 0 && e[3] === 1), "both see it fall to the first's blow");
  assert.equal(game.stateFor(c, now).cave, undefined, "one elsewhere is sent nothing of the caves");
  // Each comes after whoever is within 20 m, and one in the village finds its way round a hut to them.
  const F = globalThis.BL.keepFoesSim, { VILLAGE } = globalThis.BL.keepBeneathLayout, { world } = globalThis.BL.keepBeneathFoes;
  const small = posts().filter((s) => s.kind === "spikedsmall" && !s.off), hunts = (s, m) => world.hunts({ S: { post: s.post }, x: s.post.x, y: s.post.y, z: s.post.z }, s.post.x + (s.post.x > BENEATH.x + VILLAGE.x - 1 ? -m : m), s.post.y, s.post.z, false);
  assert.ok(small.every((s) => hunts(s, 19.5) && !hunts(s, 20.5)), "from 20 m");
  const h = VILLAGE.huts[0], home = small.find((s) => s.post.x === BENEATH.x + VILLAGE.x + 5 && s.post.z > 0), sim = F.create({ posts: [home], world }), away = { id: 1, x: BENEATH.x + h.x + 3.6, y: Y.base, z: h.z + 2.6 };
  let t = 0;
  for (; t < 12 && sim.foes[0].swing < 0; t += 0.05) sim.step(0.05, [away]);
  assert.ok(t < 12, "round the hut");
});

test("regression: a skeleton that ran a player down stood a moment within reach before it swung; it swings on arriving", () => {
  // One with open ground for eight metres to its east, where the player stands.
  const F = globalThis.BL.keepFoesSim, L = globalThis.BL.keepLayout, open = ({ x, z, y }) => L.outsideCourtyard(x + 8, z) && L.walkClear(x, z, x + 8, z, y, 0.6) && Math.abs(L.supportAt(x + 8, z, 1) - y) < 0.5;
  const f = F.posts().findIndex((p) => p.kind === "outskeleton" && open(p.post)), q = F.posts()[f].post;
  const game = keep.create(), a = { id: 1 }, px = q.x + 8, pz = q.z, py = q.y ?? 0, reach = F.AI.outskeleton.reach - 0.3;
  game.join(a);
  game.message(a, keep.parse({ t: "pos", x: px, y: py, z: pz }));
  let now = 1e6, arrived = -1, swung = -1;
  for (let i = 0; i < 200 && swung < 0; i++) {
    game.step(now += 100);
    const r = game.state().land.rows.find((r) => r[0] === f);
    if (!r) continue;
    if (arrived < 0 && Math.hypot(r[1] - px, r[2] - pz) < reach) arrived = i;
    if (arrived >= 0 && r[6] >= 0) swung = i;
  }
  assert.ok(arrived >= 0, "it runs the player down");
  assert.ok(swung >= 0 && swung - arrived <= 1, `it swings within a step of arriving (arrived ${arrived}, swung ${swung})`);
});
// The Frost Warden's arena with players 1 to `n` in it, each in the caves' own frame: `run` steps it `s` seconds on, each
// saying where it stands (`at`, none for one not there).
const arena = (n) => {
  const { posts, WITH } = globalThis.BL.keepBeneathFoes, { BENEATH } = globalThis.BL.keepHallsLayout, { ARENA, Y } = globalThis.BL.keepBeneathLayout, P = posts();
  const game = keep.create(), at = new Map(), f = P.findIndex((q) => q.kind === "frostwarden"), { cave, boss } = game.debug;
  let now = 1e6;
  for (let id = 1; id <= n; id++) { game.join({ id, display: `Ooga ${id}` }); at.set(id, { x: ARENA.x - 10, z: id * 2 - n, own: false }); }
  const run = (s, each) => { for (let i = 0; i < Math.round(s * 10); i++) { if (i % 5 === 0) for (const [id, q] of at) if (q) game.message({ id, display: `Ooga ${id}` }, keep.parse({ t: "cavepos", x: BENEATH.x + q.x, y: Y.base, z: q.z, own: q.own }), now); game.step(now += 100); if (each) each(); } };
  const off = (id) => { at.set(id, null); game.message({ id }, keep.parse({ t: "cavepos", off: 1 }), now); };
  const hit = (id, n = 3.34, k = f) => game.message({ id }, keep.parse({ t: "cavehit", f: k, n, mine: true }), now), ask = (id) => game.message({ id }, keep.parse({ t: "cavedie" }), now);
  const up = () => cave.foes.filter((k) => k.from === WITH && !k.off && k.dead < 0);
  const guard = cave.foes.find((k) => k.S.post.arena && k.S.r === globalThis.BL.keepFoesSim.AI.spikedlarge.r), one = () => [...at.keys()].find((id) => at.get(id));
  // On until he is out: the one in the arena brought down, the gate shut, and each of the Draugr before him brought down as it lands.
  const out = () => { run(1); hit(one(), 64, guard.f); run(10.2); for (const k of up()) hit([...at.keys()].find((id) => at.get(id)), 64, k.f); run(2); };
  return { game, at, run, off, hit, ask, out, f, Y, ARENA, king: cave.foes[f], guard, boss, cave, look: (id = 1) => game.stateFor({ id }, now).cave.boss, up, live: () => game.running(now) };
};
test("rule: the Frost Warden's fight: a Large Spiked Skeleton waits in the arena, four Draugr fall one at a time once it is beaten, the gate drops ten seconds after the first player is in, he comes once they are beaten too and takes nine plain blows for each who is in, and with nobody left it is all as before", () => {
  const { PHASE, GATHER } = globalThis.BL.keepBoss, { BENEATH } = globalThis.BL.keepHallsLayout;
  for (const n of [1, 2, 4]) {
    const g = arena(n), seen = [];
    assert.ok(g.guard.still && !g.hit(1, 64, g.guard.f) && g.guard.dead < 0, "not to be hurt from outside");
    g.run(3);
    assert.ok(g.guard.hunting && g.up().length === 0, "it goes for them, and nothing falls while it stands");
    g.hit(1, 64, g.guard.f); assert.ok(g.guard.dead >= 0);
    assert.equal(g.look().p, PHASE.gathering, "somebody is in");
    g.hit(1); g.run(GATHER - 3.5, () => { if (g.up().length !== seen.at(-1)) seen.push(g.up().length); });
    assert.deepEqual(seen, [0, 1, 2, 3, 4], "one at a time");
    assert.ok(g.look().p === PHASE.gathering && g.king.hp === g.king.S.hp && !g.king.hunting, "he waits unhurt while the gate is up");
    g.run(8);
    assert.ok(g.look().p === PHASE.horde && g.king.safe && g.up().length === 4, "and with it down, for as long as one of them stands");
    for (const k of g.up()) for (let i = 0; i < 3; i++) g.hit(1, 3.34, k.f);
    g.run(1.6);
    assert.deepEqual([g.look().p, g.look().n, g.look().max, g.king.hp], [PHASE.fighting, n, 30 * n, 30 * n], "and then he is out, for as many as are in");
    assert.ok(g.cave.foes.filter((k) => !k.off && k.dead < 0 && k.S.post.arena).length === 1, "alone");
    assert.ok(Math.abs(g.king.rest - (1 - 0.1 * (n - 1))) < 1e-9, "the more of them, the less he rests");
    for (let i = 1; i < 9 * n; i++) g.hit(1);
    assert.ok(g.king.dead < 0, "a blow short"); g.hit(1); assert.ok(g.king.dead >= 0, `${9 * n} plain blows`);
  }
  const g = arena(1);
  g.out(); for (let i = 0; i < 4; i++) g.hit(1);
  g.run(25); assert.ok(g.up().length > 0, "his Draugr are down");
  g.off(1); g.run(2);
  assert.deepEqual([g.boss.phase, g.up().length, g.king.hp, g.king.safe], [PHASE.waiting, 0, g.king.S.hp, true], "all gone: whole again, alone, the gate open");
  assert.ok(g.guard.dead < 0 && g.guard.still && g.guard.hp === g.guard.S.hp, "and the one before him back");
  g.run(1); assert.equal(g.live(), false, "and nothing left to run");
  assert.ok(g.king.x - BENEATH.x > g.ARENA.hall.x0 + 15, "back in the dark");
});
test("rule: the Frost Warden comes running out of the dark at whoever is nearest, strikes the ground with his ice, roars, and only then goes on, whatever hits him on the way", () => {
  const { BENEATH } = globalThis.BL.keepHallsLayout, g = arena(2);
  g.at.get(1).x = g.ARENA.x - 20; g.at.get(1).z = 14; g.at.get(2).x = g.ARENA.x + 5; g.at.get(2).z = -12;
  g.out();
  const from = g.cave.seq, x0 = g.king.x, acts = [];
  let most = 0, after = 0, target = 0, struck = false;
  g.run(16, () => { most = Math.max(most, g.king.entry >= 0 ? g.king.v : 0); if (g.king.entry < 0 && g.king.v < 10) after = Math.max(after, g.king.v); target ||= g.king.target; if (!struck && g.king.x < x0 - 6) { struck = true; g.hit(2, 1); } });
  for (const e of g.cave.since(from)) if (e[2] === g.f) acts.push(e[1] + (e.length > 4 ? "!" : ""));
  assert.deepEqual(acts.slice(0, 7), ["quake", "quake!", "quake", "quake!", "quake", "quake!", "roar"], "his three slams, then his roar");
  assert.equal(target, 2, "the nearest");
  assert.ok(Math.abs(most - 7.75 * 1.5) < 0.01, `twice his run on the way out: ${most}`);
  assert.ok(after <= 7.75 * 0.75 + 0.01, `and no more than it from then on: ${after}`);
  assert.ok(g.king.entry < 0 && g.king.x - BENEATH.x < g.ARENA.hall.x0, "and he is out in the arena");
  // The hallway shuts behind him, and neither he nor anyone goes back in.
  const { walk } = globalThis.BL.keepBeneathFoes.world, X = BENEATH.x + g.ARENA.hall.x0, through = () => walk(X - 3, 0, X + 4, 0, g.Y.base, 0.45, 2.9);
  g.run(0.1); assert.deepEqual([g.look().hall, through()], [1, false], "shut");
  g.off(1); g.off(2); g.run(2); g.game.step(1e7); assert.deepEqual([g.boss.sealed, through()], [false, true], "and open again once it is all put back");
  assert.ok(g.cave.since(from).length && !g.up().length, "no Draugr with that roar");
});
test("rule: from three quarters of his health the Frost Warden roars Draugr down round him, one more for each more player and never more than six at once, inside his arena, and they fall with him", () => {
  const { BENEATH } = globalThis.BL.keepHallsLayout;
  for (const [n, first] of [[1, 2], [3, 4], [6, 6]]) {
    const g = arena(n);
    g.out(); g.run(20); assert.equal(g.up().length, 0, "none while he is whole");
    for (let i = 0; i < 3 * n; i++) g.hit(1);
    let roared = false, most = 0;
    g.run(6, () => { roared ||= g.king.roarT >= 0; });
    assert.ok(roared && g.up().length === first, `${first} for ${n}: ${g.up().length}`);
    assert.ok(g.up().every((k) => k.S.hp === 10), "three plain blows each");
    g.run(50, () => { most = Math.max(most, g.up().length); for (const k of [...g.up(), g.king]) assert.ok(Math.hypot(k.x - BENEATH.x - g.ARENA.x, k.z) < g.ARENA.r || k === g.king, "in the arena"); });
    assert.equal(most, Math.min(6, first * 3), "more of them later, up to six");
    assert.ok(g.up().some((k) => k.hunting), "after whoever is in there");
    g.hit(1, 64); g.hit(1, 64); g.hit(1, 64); g.hit(1, 64); g.run(0.2);
    assert.equal(g.up().length, 0, "they fall as he does");
  }
});
test("rule: a win in the arena owes each who is in and has no ice die one of their own, and never two; the gate stays shut until they have gone and he is back", () => {
  const { PHASE, BACK } = globalThis.BL.keepBoss, g = arena(4), at = (id, x, z) => Object.assign(g.at.get(id), { x, z });
  g.at.get(3).own = true;
  g.out(); assert.equal(g.ask(1), false, "none while he stands");
  g.off(4); g.run(0.3);
  while (g.king.dead < 0) g.hit(2, 64);
  g.run(0.2);
  assert.deepEqual([g.look().p, g.look().dice, g.look().owed], [PHASE.won, [0, 0], [1, 2]], "one each, but for whoever has one or has gone");
  assert.deepEqual(g.look().who, [[1, "Ooga 1"], [2, "Ooga 2"], [3, "Ooga 3"]], "who he fell to");
  at(1, g.ARENA.x - 12, 0); g.run(0.6); assert.equal(g.ask(1), false, "not from across the arena");
  for (const id of [1, 2, 3]) at(id, g.ARENA.x + 2, 0);
  g.run(0.6);
  assert.equal(g.ask(3), false, "none for whoever has one");
  assert.equal(g.ask(1), true); assert.equal(g.ask(1), false, "never two");
  at(2, g.ARENA.x - 2, 0); g.run(0.6); assert.equal(g.ask(2), true); assert.deepEqual([...g.look().dice].sort(), [1, 2]);
  assert.equal(g.ask(4), false, "nor for one not there");
  g.run(BACK + 5); assert.equal(g.look().p, PHASE.won, "shut while they stay");
  for (const id of [1, 2, 3]) g.off(id);
  g.run(0.5); assert.ok(g.boss.phase === PHASE.waiting && g.king.dead < 0 && g.king.safe, "gone, he is back and the gate open");
});

test("rule: the ice die and the Citadel Dice are held, saved and thrown like weapons but earn no mastery, and only they open and shut a portal", () => {
  const purse = purseOf({ bananas: 5, owned: ["sword", "die"], active: "die", levels: {}, use: {} });
  assert.deepEqual([purse.owned, purse.active], [["sword", "die"], "die"]);
  assert.equal(keep.parse({ t: "arm", id: "die", level: 1 }).id, "die");
  const at = { t: "atk", x: 1, y: 2, z: 3, yaw: 0.5, lv: 1 };
  assert.equal(keep.parse({ ...at, k: "portal", w: "die" }).k, "portal");
  assert.equal(keep.parse({ ...at, k: "portalshut", w: "die", step: 1 }).step, 1, "gone through");
  assert.equal(keep.parse({ ...at, k: "portal", w: "sword" }), null);
  assert.deepEqual(purseOf({ bananas: 0, owned: ["cdie"], active: "cdie", levels: {}, use: {} }).owned, ["cdie"]);
  assert.deepEqual([keep.parse({ t: "arm", id: "cdie", level: 1 }).id, keep.parse({ ...at, k: "portal", w: "cdie" }).w, keep.parse({ ...at, k: "portalshut", w: "cdie", step: 1 }).w], ["cdie", "cdie", "cdie"]);
  const { BENEATH } = globalThis.BL.keepHallsLayout, { ARENA } = globalThis.BL.keepBeneathLayout;
  assert.equal(keep.parse({ ...at, k: "portal", w: "die", x: BENEATH.x + ARENA.x1 }).x, BENEATH.x + ARENA.x1, "where it stands is kept, as far as the caves go");
});

test("rule: a saved copy keeps the sailing weapons bought and refuses one it does not know", () => {
  const P = globalThis.BL.keepProgress;
  assert.deepEqual(P.load({ xp: 0, shipXp: 0, gear: ["thor"] }).gear, ["thor"]);
  assert.equal(P.load({ xp: 0, shipXp: 0, gear: ["mjolnir"] }), null);
  assert.deepEqual(P.load({ xp: 0, shipXp: 0 }).gear, [], "an older save has none");
  const short = P.load({ xp: 0, shipXp: 0 });
  assert.equal(P.canBuyGear(short, "thor").ok, false, "not below its ship level");
  const there = P.load({ xp: 0, shipXp: P.SHIP_TOTAL[7] });
  assert.deepEqual(P.canBuyGear(there, "thor"), { ok: true, ship: 7, level: 1, price: 2000 });
});

test("regression: a page or Worker from before a quest was added refused the whole save that had it done; the quest is kept, and pays nothing", async () => {
  const state = P.load({ xp: 500, shipXp: 0, done: ["lanes", "newquest"] });
  assert.deepEqual([state.xp, state.done], [500, ["lanes", "newquest"]]);
  assert.equal(P.quest(state, "newquest").xp, 0);
  for (const done of [["lanes", "lanes"], ["Not an id"], [7], Array.from({ length: 33 }, (_, i) => "q" + String.fromCharCode(97 + i % 26, 97 + Math.floor(i / 26)))]) assert.equal(P.load({ xp: 0, shipXp: 0, done }), null);
  // Through the server and back it is still there, with no reward credited for it.
  const { call } = setup(), of = (xp, done) => ({ ...record(xp), p: { ...record(xp).p, done } });
  const one = await (await call("PUT", { revision: 0, data: of(100, ["lanes"]) })).json();
  const two = await (await call("PUT", { revision: one.revision, data: of(P.MAX_XP, ["lanes", "newquest"]) })).json();
  assert.deepEqual(two.data.p.done, ["lanes", "newquest"]);
  assert.equal(two.data.p.xp, 100 + P.POOL.xp, "no more than the pool");
  // A write that leaves those out and fills the list with others keeps them, and the record still reads.
  const others = Array.from({ length: P.MAX_DONE }, (_, i) => "q" + "a".repeat(i % 8) + "b".repeat(1 + Math.floor(i / 8)));
  const three = await (await call("PUT", { revision: two.revision, data: of(100, others) })).json();
  assert.deepEqual(three.data.p.done.slice(0, 2), ["lanes", "newquest"]);
  assert.ok(P.load(three.data.p), "it still loads");
});

test("rule: a save that lists the elite longship, once a class of its own, loads as owning the great longship", () => {
  const P = globalThis.BL.keepProgress, of = (ships) => P.load({ xp: 0, shipXp: P.SHIP_TOTAL[10], ships });
  assert.deepEqual(of(["elite"]).ships, ["large"]);
  assert.deepEqual(of(["large", "galleon", "elite"]).ships, ["large", "galleon"], "once, whichever was bought first");
  assert.equal(of(["elite", "raft"]), null, "and no other ship it does not know");
  assert.equal(P.canBuyShip(of([]), "elite").ok, false, "nor is she sold");
});

test("regression: the Keep's raiders fired through a player's smoke screen; one under it is hunted but not fired on", () => {
  const SEA = globalThis.BL.keepSeaSim;
  const sim = SEA.create({ seed: 3 }), w = sim.ships[0], g = w.g;
  const T = { id: 9, x: g.x + Math.cos(g.yaw) * 60, z: g.z - Math.sin(g.yaw) * 60, yaw: g.yaw, v: 0, y: -4.8, r: 4, smoke: true };
  for (let i = 0; i < 300; i++) sim.step(0.1, [T]);
  assert.ok(w.hunting, "she hunts them");
  assert.equal(sim.events.filter((e) => e[1] === "fire").length, 0, "but fires nothing through the smoke");
  T.smoke = false;
  for (let i = 0; i < 300; i++) sim.step(0.1, [T]);
  assert.ok(sim.events.some((e) => e[1] === "fire"), "and fires once it clears");
  const game = keep.create(Date.now(), {}), p = { id: 9, login: "a" };
  game.join(p);
  assert.ok(keep.parse({ t: "ship", k: "small", x: 0, z: 0, yaw: 0, v: 0, hp: 3, max: 3, sink: -1, helm: true, sm: 6 }).sm === 6, "the screen rides the ship's word");
});

test("regression: two tabs' saves each kept one whole copy, so one tab's purchase was undone by the other's ship XP; now each keeps what it added", () => {
  const order = (id, step) => ["active", "hunt", "report", "done"].indexOf(step);
  const base = { p: { ...P.fresh(), xp: 1000, shipXp: 500 }, purse: { v: 2, bananas: 300, owned: ["sword"], active: "sword", levels: { sword: 1 }, use: {} }, quests: { crystal: "active" } };
  // Tab A bought the maul (bananas spent, a weapon owned); tab B earned a little ship XP and moved a quest on.
  const a = { ...base, p: { ...base.p }, purse: { ...base.purse, bananas: 200, owned: ["sword", "axe"], active: "axe" }, quests: { ...base.quests } };
  const b = { ...base, p: { ...base.p, shipXp: 501 }, purse: { ...base.purse }, quests: { crystal: "report" } };
  const m = P.merge(base, b, a, order);
  assert.deepEqual(m.purse.owned, ["sword", "axe"], "A's maul stays");
  assert.equal(m.purse.bananas, 200, "and its price stays spent");
  assert.equal(m.purse.active, "axe", "B never changed the weapon in hand, so A's stands");
  assert.equal(m.p.shipXp, 501, "B's ship XP is added");
  assert.equal(m.quests.crystal, "report", "the further step");
  assert.equal(base.purse.bananas, 300, "nothing given is changed");
});

test("regression: a write could drop a done quest and the next claim it again, paid each time on top of the pool; a done quest now stays done", async () => {
  const { call, wait } = setup();
  const start = { ...record(5000, 100), p: { ...record(5000).p, shipXp: 20000, done: ["lanes", "outpost", "redgalleon", "wall"] } };
  let r = await (await call("PUT", { revision: 0, data: start })).json();
  wait(2);
  const dropped = { ...r.data, p: { ...r.data.p, done: ["lanes", "outpost", "redgalleon"] } };
  const two = await (await call("PUT", { revision: r.revision, data: dropped })).json();
  assert.equal(two.cut, true, "a quest left out is put back, and the page told");
  assert.ok(two.data.p.done.includes("wall"));
  wait(2);
  const claimed = { ...two.data, p: { ...two.data.p, xp: two.data.p.xp + 4000, shipXp: two.data.p.shipXp + 4000 }, purse: { ...two.data.purse, bananas: two.data.purse.bananas + 2000 } };
  const three = await (await call("PUT", { revision: two.revision, data: claimed })).json();
  assert.equal(three.cut, true, "the wall's reward is not paid again");
  assert.ok(three.data.p.shipXp < two.data.p.shipXp + 4000);
});

test("regression: a write saved whose answer was lost, sent again, met a 409 and was merged in twice; the same write id is answered as saved", async () => {
  const { call, wait } = setup();
  const one = await (await call("PUT", { revision: 0, data: record(100, 50), w: "pagewrite.1" })).json();
  wait(5);
  const spend = record(150, 10);
  const two = await (await call("PUT", { revision: one.revision, data: spend, w: "pagewrite.2" })).json();
  assert.equal(two.revision, 2);
  // Its answer never reached the page, which sends the same write (same id, same revision) once more.
  const again = await call("PUT", { revision: one.revision, data: spend, w: "pagewrite.2" });
  assert.equal(again.status, 200, "no 409 for a write already saved");
  const body = await again.json();
  assert.equal(body.again, true);
  assert.equal(body.revision, 2);
  assert.equal(body.data.purse.bananas, 10, "the price spent once");
  const other = await call("PUT", { revision: one.revision, data: spend, w: "pagewrite.3" });
  assert.equal(other.status, 409, "another write on the old revision is still stale");
  assert.equal((await other.json()).unsaved, true, "and, its page's newest write being another, never saved");
  assert.equal((await call("PUT", { revision: 2, data: spend, w: "bad id!" })).status, 400, "a write id is checked");
});

test("regression: two tabs at a count's most merged past it, the copy failed to load and the page put an empty record in its place; the merge now stops at the most", () => {
  const order = () => 0;
  const base = { p: { ...P.fresh(), xp: P.MAX_XP - 10, shipXp: P.MAX_SHIP_XP - 1, mastery: { sword: P.MAX_MASTERY - 1 } }, purse: { v: 2, bananas: 0, owned: ["sword"], active: "sword", levels: {}, use: {} }, quests: {} };
  const tab = () => ({ ...base, p: { ...base.p, xp: P.MAX_XP, shipXp: P.MAX_SHIP_XP, mastery: { sword: P.MAX_MASTERY } }, purse: { ...base.purse } });
  const m = P.merge(base, tab(), tab(), order);
  assert.equal(m.p.xp, P.MAX_XP);
  assert.equal(m.p.shipXp, P.MAX_SHIP_XP);
  assert.equal(m.p.mastery.sword, P.MAX_MASTERY);
  assert.ok(P.load(m.p), "the merge loads");
});

test("regression: a lost write resent after another tab had saved met a 409 and was merged in twice; the server knows its last writes' ids", async () => {
  const { call, wait } = setup();
  const one = await (await call("PUT", { revision: 0, data: record(100, 300), w: "tabaaaaa.1" })).json();
  wait(5);
  // Tab A spends 60 bananas; it is saved, but the answer never reaches A.
  const spend = record(100, 240);
  assert.equal((await call("PUT", { revision: one.revision, data: spend, w: "tabaaaaa.2" })).status, 200);
  wait(5);
  // Tab B writes over it (it had merged A's spend in already).
  const b = await (await call("PUT", { revision: 2, data: record(150, 240), w: "tabbbbbb.1" })).json();
  assert.equal(b.revision, 3);
  // A sends its lost write again, as it sent it.
  const again = await call("PUT", { revision: one.revision, data: spend, w: "tabaaaaa.2" });
  assert.equal(again.status, 200, "known, so not stale");
  const body = await again.json();
  assert.equal(body.again, true);
  assert.equal(body.at, 2, "saved at the revision after the one it was sent on");
  assert.equal(body.revision, 3, "and the record as it stands now");
  assert.equal(body.data.purse.bananas, 240, "the spend once");
  // The page merges only what it played after the copy it sent onto what stands.
  const order = () => 0, mine = record(110, 240);
  const merged = P.merge(spend, mine, body.data, order);
  assert.equal(merged.purse.bananas, 240, "the 60 spent once, not twice");
  assert.equal(merged.p.xp, 160, "B's 50 and A's own 10 after its write");
});

test("regression: only the last eight write ids were kept, so a lost write resent after eight saves elsewhere was merged in twice; each page's newest write is kept", async () => {
  const { call, wait } = setup();
  const order = () => 0;
  const one = await (await call("PUT", { revision: 0, data: record(100, 300), w: "tabaaaaa.1" })).json();
  wait(5);
  // Tab A spends 60 of 300 bananas; it is saved, but the answer never reaches A, which goes offline.
  const spend = record(100, 240);
  assert.equal((await call("PUT", { revision: one.revision, data: spend, w: "tabaaaaa.2" })).status, 200);
  // Another device saves twelve times meanwhile.
  let rev = 2;
  for (let i = 1; i <= 12; i++) { wait(10); rev = (await (await call("PUT", { revision: rev, data: record(100 + i, 240), w: `tabbbbbb.${i}` })).json()).revision; }
  // A comes back and sends its lost write again.
  const again = await call("PUT", { revision: one.revision, data: spend, w: "tabaaaaa.2" });
  assert.equal(again.status, 200, "still known as saved");
  const body = await again.json();
  assert.equal(body.again, true);
  assert.equal(P.merge(spend, record(100, 240), body.data, order).purse.bananas, 240, "the 60 spent once");

  // A write that never arrived, sent again after another page saved: its page's newest write is another, so it is
  // answered as never saved, and the page merges it in once.
  const lost = record(100, 200);
  const stale = await call("PUT", { revision: one.revision, data: lost, w: "tabaaaaa.3" });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).unsaved, true);

  // A new page's first write, lost and sent again after another device saved: nothing past the revision it was sent
  // on has been dropped, so it was never saved either.
  const first = await call("PUT", { revision: one.revision, data: lost, w: "tabccccc.1" });
  assert.equal(first.status, 409);
  assert.equal((await first.json()).unsaved, true, "a first write is known as never saved");
});

test("regression: a new page's lost first write was taken as saved, keeping what it bought and refunding its price; it is known as never saved, and one truly unsure drops whole", async () => {
  const { call, wait } = setup();
  const order = () => 0;
  const start = { ...record(100, 300), purse: { bananas: 300, owned: ["sword"], active: "sword", levels: {}, use: {} } };
  const one = await (await call("PUT", { revision: 0, data: start, w: "tabaaaaa.1" })).json();
  // A new page buys the maul for 200; its first write never arrives.
  const bought = { ...one.data, purse: { ...one.data.purse, bananas: 100, owned: ["sword", "axe"] } };
  wait(5);
  // Another device saves meanwhile.
  const b = await (await call("PUT", { revision: one.revision, data: { ...one.data, p: { ...one.data.p, xp: 150 } }, w: "tabbbbbb.1" })).json();
  const resent = await call("PUT", { revision: one.revision, data: bought, w: "tabccccc.1" });
  assert.equal(resent.status, 409);
  const r = await resent.json();
  assert.equal(r.unsaved, true);
  const merged = P.merge(one.data, bought, r.data, order);
  assert.deepEqual([merged.purse.bananas, merged.purse.owned], [100, ["sword", "axe"]], "bought once, paid once");
  // Thirty-three other pages save after it: what would show it saved is dropped, and it is unsure.
  let rev = b.revision;
  for (let i = 0; i < 33; i++) { wait(1); rev = (await (await call("PUT", { revision: rev, data: r.data, w: `page${String(i).padStart(4, "0")}.1` })).json()).revision; }
  const lone = await (await call("PUT", { revision: one.revision, data: bought, w: "tabddddd.1" })).json();
  assert.equal(lone.unsaved, false, "with entries past its revision dropped, unsure");
  // Taken as saved, its merge brings back neither the price nor the maul.
  const taken = P.merge(bought, { ...bought, p: { ...bought.p, xp: bought.p.xp + 5 } }, lone.data, order);
  assert.deepEqual([taken.purse.bananas, taken.purse.owned], [300, ["sword"]], "neither the spend nor what it bought");
  assert.equal(taken.p.xp, lone.data.p.xp + 5, "what was played after it is kept");
});

test("regression: an unsure write taken as saved kept a rank bought on top of its own at only the later price; the stored copy now shows it was never saved", () => {
  const order = () => 0;
  const at = (hull, bananas, sword) => ({ ...record(100, bananas), p: { ...record(100).p, upgrades: hull ? { small: { hull } } : {} }, purse: { bananas, owned: ["sword"], active: "sword", levels: sword ? { sword } : {}, use: {} } });
  // The account holds hull rank 0 and 1,000 bananas; the lost write bought rank 1 for 200 and the page then rank 2 for 600.
  const stored = at(0, 1000), sent = at(1, 800), mine = at(2, 200);
  assert.equal(P.holds(stored, sent, stored), false, "the stored copy lacks rank 1: never saved");
  const once = P.merge(stored, mine, stored, order);
  assert.deepEqual([once.p.upgrades.small.hull, once.purse.bananas], [2, 200], "both ranks, both paid");
  // Merged against the copy it sent anyway, a rank stacked past one the stored copy lacks is credited only as raised.
  const shy = P.merge(sent, mine, stored, order);
  assert.deepEqual([shy.p.upgrades.small.hull, shy.purse.bananas], [1, 400], "one rank, one price");
  // Weapon levels the same.
  assert.equal(P.holds(at(0, 1000), at(0, 800, 2), at(0, 1000)), false, "a level the stored copy lacks: never saved");
  const lv = P.merge(at(0, 800, 2), at(0, 200, 3), at(0, 1000), order);
  assert.equal(lv.purse.levels.sword, 2, "only the level raised since, on level 1");
  assert.ok(purseOf(lv.purse), "and the purse still loads");
  // Saved after all, the stored copy holds it.
  assert.equal(P.holds(at(1, 800), sent, stored), true);
});

test("regression: a quest step another device moved back made a saved write look never saved, counting its XP twice; quest steps no longer decide", () => {
  const STEPS = { cannon: ["tower", "battle", "report", "done"], outpost: ["sail", "battle", "report", "done"] };
  const order = (id, step) => (STEPS[id] || []).indexOf(step);
  const at = (xp, cannon, outpost) => ({ ...record(xp), quests: { cannon, outpost } });
  // The lost write took both quests to `battle` and earned 50 XP; another device then lost the tower and the siege,
  // moving both back, and saved 20 XP more. The write was saved.
  const base = at(100, "tower", "sail"), sent = at(150, "battle", "battle"), stored = at(170, "tower", "sail");
  assert.equal(P.holds(stored, sent, base), true, "a step moved back is no proof the write was never saved");
  const merged = P.merge(sent, { ...sent, p: { ...sent.p, xp: 155 } }, stored, order);
  assert.equal(merged.p.xp, 175, "the write's 50 XP counted once, with what was played after it");
});

test("regression: a tab from before the dice saved a purse without them and lost them for good; the account keeps them", async () => {
  const { call, wait } = setup(), won = record(10); won.purse.owned = ["sword", "die", "cdie"];
  const one = await (await call("PUT", { revision: 0, data: won })).json();
  wait(5);
  const old = record(20); old.purse.owned = ["sword"];
  const two = await (await call("PUT", { revision: one.revision, data: old })).json();
  assert.deepEqual([...two.data.purse.owned].sort(), ["cdie", "die", "sword"]);
  assert.equal(two.cut, true, "and the page is told");
});
