// ShipWars' leaderboard (worker/src/shipwars.js) over the migrations' own tables: a match recorded once, the top
// five players a faction in order, and a deleted account's rows gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { record, board, handleShipWars } from "../src/shipwars.js";

const fresh = () => {
  const db = memoryD1(new URL("../migrations/", import.meta.url));
  for (let id = 1; id <= 8; id++) db.raw.prepare("INSERT INTO players (id, login, display, created_at, last_login_at) VALUES (?, ?, ?, 0, 1)").run(id, "login" + id, id === 2 ? "Bea" : null);
  return db;
};
const win = (winner, ids) => ({ winner, loser: winner === "fiat" ? "bitcoin" : "fiat", captains: ids.map((id) => ({ id, name: "x" })) });

test("rule: a match is a win and a loss, and a win for each winning player", async () => {
  const db = fresh();
  assert.equal(await record(db, win("bitcoin", [1, 2]), 100), true);
  assert.equal(await record(db, win("bitcoin", [2]), 200), true);
  assert.equal(await record(db, win("fiat", [3]), 300), true);
  assert.equal(await record(db, { winner: null, loser: null, captains: [] }, 400), false, "a draw records nothing");
  assert.equal(await record(db, win("bitcoin", [999]), 500), true, "a player with no account keeps no entry");
  const b = await board(db);
  assert.deepEqual([b.factions.bitcoin.wins, b.factions.bitcoin.losses, b.factions.fiat.wins, b.factions.fiat.losses], [3, 1, 1, 3]);
  assert.deepEqual(b.factions.bitcoin.top, [{ name: "Bea", login: "login2", wins: 2 }, { name: "login1", login: "login1", wins: 1 }]);
  assert.deepEqual(b.factions.fiat.top, [{ name: "login3", login: "login3", wins: 1 }]);
});

test("rule: the factions start level at nothing, and the first two factions' wins stay stored but unshown", async () => {
  const db = fresh();
  assert.equal(await record(db, { winner: "pleb", loser: "bigbtc", captains: [] }, 100), false);
  assert.deepEqual(await board(db), { factions: { fiat: { wins: 0, losses: 0, top: [] }, bitcoin: { wins: 0, losses: 0, top: [] } } });
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM shipwars_factions").get().n, 4);
});

test("rule: the board lists five a faction, most wins first and the latest win first among equals", async () => {
  const db = fresh();
  for (let id = 1; id <= 7; id++) await record(db, win("fiat", [id]), id * 10);
  await record(db, win("fiat", [4]), 999);
  const top = (await board(db)).factions.fiat.top;
  assert.deepEqual(top.map((r) => r.login), ["login4", "login7", "login6", "login5", "login3"]);
  assert.equal(top[0].wins, 2);
});

test("rule: deleting an account takes its wins off the board, and the route answers anyone", async () => {
  const db = fresh();
  await record(db, win("bitcoin", [5]), 10);
  db.raw.prepare("DELETE FROM players WHERE id = 5").run();
  assert.deepEqual((await board(db)).factions.bitcoin.top, []);
  const res = await handleShipWars(new Request("https://obl.example/api/shipwars"), { DB: db });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).factions.bitcoin.wins, 1, "the faction's tally stays");
  assert.equal((await handleShipWars(new Request("https://obl.example/api/shipwars", { method: "POST" }), { DB: db })).status, 405);
  assert.equal((await handleShipWars(new Request("https://obl.example/api/shipwars"), {})).status, 503);
});

test("regression: GET /api/shipwars read D1 on every request; now one read goes in the edge cache and the next is served from it", async () => {
  const { createShipWars } = await import("../src/shipwars.js");
  const db = fresh(), store = new Map(), cache = { match: async (k) => store.get(k.url) || null, put: async (k, r) => { store.set(k.url, r); } };
  let reads = 0;
  const counting = { prepare: (sql) => { reads++; return db.prepare(sql); } };
  const waits = [], ctx = { waitUntil: (p) => waits.push(p) }, handler = createShipWars(() => cache);
  const one = await handler(new Request("https://obl.example/api/shipwars?x=1"), { DB: counting }, ctx);
  await Promise.all(waits);
  assert.equal(one.status, 200);
  const after = reads;
  const two = await handler(new Request("https://obl.example/api/shipwars?y=2"), { DB: counting }, ctx);
  assert.equal(two.status, 200);
  assert.equal(reads, after, "the second, whatever its query, is the cache's");
});
