// Valhodl's game server (worker/src/games/keep.js) with the whole island in it: 128 players, each their ship and
// rowboat, what each is sent of the others, and how many messages that comes to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { keep } from "../src/games/keep.js";
import { keepLoad } from "../../scripts/keep-load.mjs";

const PLAYERS = 128, NOW = Date.now();
const land = () => {
  const g = keep.create(NOW, {});
  const say = (id, m, now = NOW) => { const read = keep.parse({ ...m }); assert.ok(read, JSON.stringify(m)); return g.message({ id, login: "p" + id }, read, now); };
  return { g, say };
};
const ship = (k, x, z, more = {}) => ({ t: "ship", k, x, z, yaw: 0, v: 5, hp: 20, max: 20, sink: -1, helm: true, use: false, ...more });

test("rule: Valhodl takes every signed-in player, each with their ship and their rowboat", () => {
  assert.equal(keep.limits.sockets, PLAYERS);
  const { g, say } = land();
  for (let id = 1; id <= PLAYERS; id++) { g.join({ id }, NOW); say(id, ship("large", id, 0)); say(id, ship("row", id, 9)); }
  assert.equal(g.stateFor({ id: 1 }, NOW).ships.length, 2 * PLAYERS);
});

test("rule: only a blow, a ball or a ship's moving far off is kept from a player, and never a portal, a sinking or a ship gone", () => {
  const { g, say } = land();
  for (const id of [1, 2, 3]) g.join({ id }, NOW);
  say(1, { t: "pos", x: 0, y: 0, z: 0 });
  say(2, ship("large", 1500, 0));
  const cut = (x) => ({ t: "atk", k: "cut", x, z: 0 });
  assert.equal(g.hears(1, cut(300), NOW), true, "near enough to see");
  assert.equal(g.hears(1, cut(1500), NOW), false);
  assert.equal(g.hears(1, { t: "shot", x: 1500, z: 0 }, NOW), false);
  assert.equal(g.hears(1, ship("large", 1500, 0), NOW), false);
  assert.equal(g.hears(1, ship("large", 1500, 0, { sink: 0 }), NOW), true);
  assert.equal(g.hears(1, { t: "ship", k: "large", off: true }, NOW), true);
  assert.equal(g.hears(1, { t: "atk", k: "portal", x: 1500, z: 0 }, NOW), true);
  for (const k of ["unhold", "cancel", "blast"]) assert.equal(g.hears(1, { t: "atk", k, x: 1500, z: 0 }, NOW), true, k + " ends what a page may be showing");
  assert.equal(g.hears(1, { t: "arm", id: "sword", level: 1 }, NOW), true);
  assert.equal(g.hears(1, { t: "deck", o: 2, k: "large", a: 0, c: 0, y: 1, ry: 0 }, NOW), false, "somebody on a ship far off");
  assert.equal(g.hears(1, { t: "deck", off: true }, NOW), true);
  assert.equal(g.hears(2, cut(1400), NOW), true, "at a helm, from where the ship is");
  assert.equal(g.hears(2, cut(0), NOW), false);
  assert.equal(g.hears(3, cut(1500), NOW), true, "one who has not said where they are misses nothing");
  assert.equal(g.hears(1, cut(1500), NOW + 4000), true, "nor one who said it too long ago");
});

test("regression: every page still counts the crew of a ship far off, by one word a second of each of them (#2033)", () => {
  const { g, say } = land();
  for (const id of [1, 2, 3]) g.join({ id }, NOW);
  say(1, { t: "pos", x: 0, y: 0, z: 0 });
  say(2, ship("large", 1500, 0));
  let heard = 0;
  for (let t = 0; t < 3000; t += 100) if (g.hears(1, say(3, { t: "deck", o: 2, k: "large", a: t / 1000, c: 0, y: 1, ry: 0 }, NOW + t).relay, NOW)) heard++;
  assert.equal(heard, 3);
});

test("regression: a gun let go is off the list with the very next state (#2033)", () => {
  const { g, say } = land();
  g.join({ id: 1 }, NOW);
  say(1, ship("large", 0, 0));
  say(1, { t: "gun", o: 1, k: "large", g: 0 });
  g.step(NOW + 200);
  assert.equal(g.stateFor({ id: 1 }, NOW + 200).guns.length, 1);
  say(1, { t: "gun", off: true }, NOW + 300);
  g.step(NOW + 400);
  assert.deepEqual(g.stateFor({ id: 1 }, NOW + 400).guns, []);
});

test("rule: a ticking land lists its ships, guns, weapons and levels every two seconds, and at once on a change", () => {
  const { g, say } = land();
  g.join({ id: 1 }, NOW);
  say(1, ship("large", 0, 0));
  assert.ok(g.stateFor({ id: 1 }, NOW).ships, "after a message");
  let listed = 0;
  for (let t = 200; t <= 6000; t += 200) { g.step(NOW + t); const s = g.stateFor({ id: 1 }, NOW + t); assert.ok(s.sea, "the raiders every time"); if (s.ships) { listed++; assert.ok(s.lv && s.guns && s.arms); } }
  assert.equal(listed, 3);
  g.step(NOW + 6200);
  assert.equal(g.stateFor({ id: 1 }, NOW + 6200).ships, undefined);
  g.join({ id: 2 }, NOW + 6200);
  assert.ok(g.stateFor({ id: 2 }, NOW + 6200).ships, "a page coming in sees them at once");
});

test("rule: 128 players fighting and sailing at once cost the land's object some twenty messages a second each, not hundreds", async () => {
  const r = await keepLoad(PLAYERS, { seconds: 3 });
  assert.equal(r.joined, PLAYERS);
  assert.ok(r.messages < 25 * PLAYERS, `${r.messages} messages a second`);
});
