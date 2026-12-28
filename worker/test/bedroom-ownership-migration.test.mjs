import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../migrations/", import.meta.url);
const name = "0057_unify_bedroom_ownership.sql";
const all = readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
const before = t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON");
  const run = f => db.exec(readFileSync(new URL(f, dir), "utf8"));
  for (const file of all.filter(f => f < "0048")) run(file);
  // Bill already owns a normal claim, so the legacy migration never
  // reassigns him to B1 6.
  db.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES
    (185141343,'bill',1,1),(289396684,'cabin',1,1),(2,'guest',1,1);
    INSERT INTO character_repos(player_id,repo_id) VALUES(185141343,10),(289396684,20),(2,30);
    INSERT INTO main_room_claims VALUES('HQ-13',185141343,10,'{"format":1,"room":"HQ-13"}');`);
  for (const file of all.filter(f => f >= "0048" && f < name)) run(file);
  return { db, migrate: () => { db.exec("BEGIN"); try { run(name); db.exec("COMMIT"); } catch(e) { db.exec("ROLLBACK"); throw e; } } };
};
const room = (db,id) => db.prepare("SELECT room_key,repo_id,layout FROM main_room_claims WHERE player_id=?").get(id);
const owner = (db,key) => db.prepare("SELECT player_id FROM bedroom_owners WHERE room_key=?").get(key)?.player_id;

test("migration preserves ownership, linked repo, guest, privacy, and existing normal claim", t => {
  const {db,migrate} = before(t), id = 289396684, key = "0,-7,23.25";
  db.exec(`INSERT INTO bedroom_guests VALUES (289396684,2);
    INSERT INTO bedroom_privacy(player_id,locked,dnd) VALUES(289396684,1,1);
    INSERT INTO bedroom_knocks(visitor,room_key,owner) VALUES(2,'0,-7,23.25',289396684);`);
  const guests = db.prepare("SELECT * FROM bedroom_guests").all(),
    privacy = db.prepare("SELECT * FROM bedroom_privacy").all(),
    knocks = db.prepare("SELECT * FROM bedroom_knocks").all(),
    bill = room(db,185141343);
  migrate();
  assert.equal(owner(db,key),id);
  assert.equal(room(db,id).repo_id,20);
  assert.ok(db.prepare("SELECT 1 FROM bedroom_assignment_protection WHERE player_id=?").get(id));
  assert.deepEqual(JSON.parse(room(db,id).layout),{format:1,room:key,builtIn:'bedroom'});
  assert.deepEqual(room(db,185141343),bill);
  db.prepare("UPDATE main_room_claims SET layout=NULL WHERE player_id=?").run(id);
  assert.equal(JSON.parse(room(db,id).layout).builtIn,"bedroom");
  const library = JSON.parse(db.prepare("SELECT designs FROM bedroom_layouts WHERE player_id=?").get(id).designs);
  assert.equal(library.active,1);
  assert.deepEqual(library.slots.map(slot => slot.name),["Home","Original bedroom"]);
  assert.equal(library.slots[1].base.builtIn,"bedroom");
  assert.deepEqual(db.prepare("SELECT * FROM bedroom_guests").all(),guests);
  assert.deepEqual(db.prepare("SELECT * FROM bedroom_privacy").all(),privacy);
  assert.deepEqual(db.prepare("SELECT * FROM bedroom_knocks").all(),knocks);
  assert.equal(db.prepare("SELECT count(*) AS n FROM bedroom_legacy WHERE player_id=?").get(id).n,0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM bedroom_owners WHERE player_id=?").get(id).n,1);
});

test("an identity without a player stays reserved until verified sign-in, then uses a normal claim", t => {
  const {db,migrate} = before(t), id = 85768073, key = "-3.434562,-12.5,17.669289";
  migrate();
  assert.equal(owner(db,key),id);
  assert.equal(db.prepare("SELECT 1 FROM players WHERE id=?").get(id),undefined);
  // Another account cannot claim the pending door.
  db.prepare("INSERT INTO main_room_claims VALUES (?,2,30,NULL)").run(key);
  assert.equal(room(db,2),undefined);
  db.prepare("INSERT INTO players(id,login,created_at,last_login_at) VALUES (?,'office',1,1)").run(id);
  assert.equal(owner(db,key),id);
  assert.equal(room(db,id).repo_id,null);
  assert.equal(db.prepare("SELECT count(*) AS n FROM bedroom_legacy WHERE player_id=?").get(id).n,0);
  db.prepare("UPDATE character_repos SET repo_id=40 WHERE player_id=?").run(id);
  assert.equal(room(db,id).repo_id,40);
  assert.equal(JSON.parse(room(db,id).layout).builtIn,"office");
  assert.equal(owner(db,key),id);
});

test("migration preserves a verified legacy owner's door before a repository is linked", t => {
  const {db,migrate} = before(t), id = 85768073, key = "-3.434562,-12.5,17.669289";
  db.prepare("INSERT INTO players(id,login,created_at,last_login_at) VALUES (?,'office',1,1)").run(id);
  migrate();
  assert.equal(owner(db,key),id);
  assert.equal(room(db,id).repo_id,null);
  assert.equal(db.prepare("SELECT count(*) AS n FROM bedroom_legacy WHERE player_id=?").get(id).n,0);
});

test("migration rejects an overlapping hold without changing the current owner records", t => {
  const {db,migrate} = before(t), key="0,-7,23.25";
  // Simulate an interrupted old migration in a disposable database.
  db.exec("DROP TRIGGER legacy_hold; INSERT INTO main_room_holds VALUES ('0,-7,23.25',2,9999999999,NULL)");
  const owners=db.prepare("SELECT * FROM bedroom_owners ORDER BY room_key").all();
  const hold=db.prepare("SELECT * FROM main_room_holds").all();
  assert.throws(migrate,/CHECK constraint failed/);
  assert.deepEqual(db.prepare("SELECT * FROM bedroom_owners ORDER BY room_key").all(),owners);
  assert.deepEqual(db.prepare("SELECT * FROM main_room_holds").all(),hold);
  assert.equal(owner(db,key),289396684);
});

test("migration never overrides an existing private library or creates a missing account", t => {
  const {db,migrate}=before(t), id=289396684, absent=85768073;
  const library=JSON.stringify({source:{format:1,room:null},active:0,
    slots:[{name:"Private saved",base:{format:1,room:null},placements:{}}],retained:1});
  db.prepare("INSERT INTO bedroom_layouts VALUES (?,'saved-version',?)").run(id,library);
  db.prepare("INSERT INTO character_pending_erasure(player_id,erased_at) VALUES (?,1)").run(absent);
  migrate();
  assert.equal(db.prepare("SELECT designs FROM bedroom_layouts WHERE player_id=?").get(id).designs,library);
  assert.equal(db.prepare("SELECT 1 FROM players WHERE id=?").get(absent),undefined);
  assert.equal(room(db,absent),undefined);
  db.prepare("DELETE FROM players WHERE id=?").run(id);
  assert.equal(room(db,id),undefined);
  assert.equal(owner(db,"0,-7,23.25"),undefined,"ordinary account removal releases the imported claim");
});

test("a pending room cannot consume an ordinary owner's claim through a move", t => {
  const {db,migrate}=before(t);
  migrate();
  const old=room(db,185141343);
  assert.throws(() => db.prepare("INSERT INTO main_room_transfers VALUES (?,?,?,?,?)")
    .run('HQ-13','-3.434562,-12.5,17.669289',185141343,10,old.layout),/Pending bedroom reservation/);
  assert.deepEqual(room(db,185141343),old);
  assert.equal(owner(db,'-3.434562,-12.5,17.669289'),85768073);
});

test("App-only legacy identities cannot publish the reserved door before real sign-in", async t => {
  const {db,migrate}=before(t),id=85768073,key="-3.434562,-12.5,17.669289";
  db.prepare("INSERT INTO players(id,login,created_at,last_login_at) VALUES (?,'office',1,0)").run(id);
  db.prepare("INSERT INTO character_repos(player_id,repo_id) VALUES (?,40)").run(id);
  db.prepare("INSERT INTO appearance_owners(player_id) VALUES (?)").run(id);
  const saved=JSON.stringify({source:{format:1,room:null},active:0,slots:[{name:"Private design",base:{format:1,room:null},placements:{}}],retained:1});
  db.prepare("INSERT INTO bedroom_layouts VALUES (?,'private-version',?)").run(id,saved);
  migrate();
  assert.equal(room(db,id),undefined);
  db.prepare("INSERT INTO main_room_claims VALUES (?,?,40,NULL)").run(key,id);
  assert.equal(room(db,id),undefined);
  const { upsertPlayerFromGitHub } = await import("../src/db.js");
  const wrapper = { prepare(sql) { return { bind(...args) { return { run: async () => db.prepare(sql).run(...args),
    first: async () => db.prepare(sql).get(...args) }; } }; } };
  await upsertPlayerFromGitHub(wrapper,{id,login:"office"});
  assert.equal(db.prepare("SELECT designs FROM bedroom_layouts WHERE player_id=?").get(id).designs,saved);
  assert.equal(room(db,id).room_key,key);
  assert.equal(JSON.parse(room(db,id).layout).builtIn,"office");
  assert.equal(owner(db,key),id);
});
