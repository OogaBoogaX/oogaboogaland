// The hats of players on other homes: read from D1 once a revision, whatever goes wrong with a read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { equipmentHats } from "../src/equipment-hats.js";
import { outsideGear } from "../src/outside-gear.js";
import { equipmentAccount, equipmentDatabase, writeEquipment } from "./equipment-fixture.mjs";

const hat = { item: equipmentHats.items[0].id, version: equipmentHats.items[0].current };

test("rule: a linked player's saved hat is read once a revision, and a failed or early read is asked again later", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const db = equipmentDatabase();
  t.after(() => db.sql.close());
  const a = await equipmentAccount(db, 1);
  assert.equal((await writeEquipment(db, 1, a.session.token_hash, { revision: 0, selection: hat, size: 100 })).status, 200);
  const jobs = [], told = [];
  let reads = 0, down = false, during = null;
  const room = { background: job => jobs.push(job), env: { EQUIPMENT_ENABLED: "1", DB: { prepare(sql) {
    reads++;
    during?.();
    if (down) throw new Error("D1 is away");
    return db.prepare(sql);
  } } } };
  const gear = outsideGear(room, rows => told.push([...rows.values()]));
  const settle = async () => { while (jobs.length) await jobs.shift(); };
  // Asked for by every page here at once.
  for (let i = 0; i < 5; i++) assert.equal(gear.get(1, 1), null);
  await settle();
  assert.equal(reads, 1);
  const look = { id: 1, revision: 1, selection: hat, size: 100, wardrobe: null };
  assert.deepEqual(told, [[look]]);
  assert.deepEqual(gear.get(1, 1), look, "what its owner declined or was offered is not in it");
  // A new hat, while the database is away: one try, then none until the wait is over.
  assert.equal((await writeEquipment(db, 1, a.session.token_hash, { revision: 1, selection: null, size: 100 })).status, 200);
  down = true;
  assert.equal(gear.get(1, 2), null);
  await settle();
  for (let i = 0; i < 9; i++) { gear.get(1, 2); gear.tick(); }
  await settle();
  assert.equal(reads, 2);
  down = false;
  t.mock.timers.tick(5000);
  gear.tick();
  await settle();
  assert.deepEqual([reads, gear.get(1, 2)?.revision, gear.get(1, 2)?.selection], [3, 2, null]);
  // One who changes hats while a read is out is read again at once, not after the wait.
  assert.equal((await writeEquipment(db, 1, a.session.token_hash, { revision: 2, selection: hat, size: 100 })).status, 200);
  const before = reads;
  during = () => { during = null; gear.get(1, 4); };
  gear.get(1, 3);
  await settle();
  assert.equal(reads, before + 2);
  // Someone who has left the link is forgotten.
  gear.keep(new Map());
  t.mock.timers.tick(5000);
  assert.equal(gear.get(1, 2), null);
  assert.equal(gear.get(9, 1), null, "two asked for together are one read");
  await settle();
  assert.equal(reads, before + 3);
});

test("rule: a page dresses everyone on the site, and a Room's snapshot of its own players undresses no other home's", () => {
  let tell;
  const worn = {}, none = { item: "none", version: null }, noop = () => {}, remotes = new Map();
  const document = { hidden: false, getElementById: () => null, addEventListener: noop };
  const BL = { equipmentWardrobe: { seeded: true }, equipmentHats: { items: [], loaded: () => true },
    characterEquipment: { apply: (cave, selection) => { worn[cave.id] = selection?.item ?? null; } },
    net: { remotes, subscribe: fn => { tell = fn; } } };
  const context = createContext({ window: { BL }, BL, document, setTimeout: noop, clearTimeout: noop, fetch: async () => { throw new Error("offline"); }, AbortSignal, Date });
  runInContext(readFileSync(new URL("../../src/js/equipment.js", import.meta.url), "utf8"), context);
  tell({ me: { id: 1 }, equipment: true });
  const look = id => {
    const cave = { id, traits: { name: "ooga" } };
    BL.equipment.applyRemote(cave, id);
    return worn[id] ?? null;
  };
  const row = id => ({ id, revision: 1, selection: none, size: 100, wardrobe: null });
  for (let id = 2; id <= 128; id++) {
    remotes.set(id, { id, outsidePeer: id > 32 });
    BL.equipment.receive({ t: id > 32 ? "outside-equipment" : "equipment", ...row(id) });
  }
  assert.equal([...remotes.keys()].filter(look).length, 127);
  BL.equipment.receive({ t: "equipment", kind: "snapshot", rows: [row(2)] });
  assert.deepEqual([look(2), look(3), look(33), look(128)], ["none", null, "none", "none"]);
  // Gone from view, a hat goes with the next snapshot.
  remotes.delete(128);
  BL.equipment.receive({ t: "equipment", kind: "snapshot", rows: [row(2)] });
  assert.deepEqual([look(33), look(128)], ["none", null]);
  // A refused saved fitting still shows the pet supplied by the character's repository.
  const pet = { item: "custom", size: 110 }, wearer = { id: 33, traits: { name: "ooga" } };
  Object.assign(BL.equipmentWardrobe, { WORN: ["mask"], choice: (_, value) => value });
  BL.characterLive = { refresh: noop, pet: () => pet };
  BL.characterWardrobe = {
    compose: (_, saved, companion) => ({ ...saved, pet: companion }),
    apply(cave, value) {
      if (value.mask) return false;
      cave.companion = value.pet;
      return true;
    }
  };
  BL.equipment.receive({ t: "outside-equipment", ...row(33), revision: 2, wardrobe: { mask: { item: "custom" } } });
  BL.equipment.applyRemote(wearer, 33);
  assert.equal(wearer.companion, pet);
});
