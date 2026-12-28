// Real claim and transfer triggers, private Worker requests and bell receipts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { memoryD1 } from "./cloudflare-host.mjs";
import { routeFixture } from "./routes.mjs";
import { createSession } from "../src/db.js";

const { DatabaseSync } = await import("node:sqlite");
const beforeAccess = t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys = ON");
  const dir = new URL("../migrations/", import.meta.url);
  const migrate = name => db.exec(readFileSync(new URL(name, dir), "utf8"));
  for (const name of readdirSync(dir).filter(name => name.endsWith(".sql") && name < "0048").sort()) migrate(name);
  return { db, apply: () => migrate("0048_bedroom_access.sql") };
};

const records = db => ["claims", "holds", "backups"].map(table => db.prepare("SELECT * FROM main_room_" + table).all());

test("regression: a furnished claim supersedes only its owner's built-in assignment", t => {
  const { db, apply } = beforeAccess(t);
  db.exec(`INSERT INTO players(id, login, created_at, last_login_at) VALUES (185141343, 'owner', 1, 1);
    INSERT INTO character_repos(player_id, repo_id) VALUES (185141343, 1);
    INSERT INTO main_room_claims VALUES ('HQ-21', 185141343, 1,
      '{"format":1,"room":"HQ-21","palette":"cedar","lighting":"amber","furniture":"writing-desk","art":"orchard","rug":"diamond","shelf":["books","apple","plant"],"welcome":"Hello"}')`);
  const before = records(db);
  apply();
  assert.deepEqual(records(db), before);
  assert.deepEqual(db.prepare("SELECT * FROM bedroom_owners ORDER BY player_id").all().map(row => ({ ...row })), [
    { player_id: 85768073, room_key: "-3.434562,-12.5,17.669289" },
    { player_id: 185141343, room_key: "HQ-21" },
    { player_id: 289396684, room_key: "0,-7,23.25" }
  ]);
});

test("rule: temporary overlaps and occupied built-in doors stop setup without changing assignments", t => {
  const claim = "INSERT INTO main_room_claims VALUES ('HQ-12', 85768073, 1, NULL);";
  for (const [reason, setup] of [
    ["hold", "INSERT INTO main_room_holds VALUES ('HQ-12', 85768073, unixepoch() + 3600, NULL)"],
    ["unsettled expiry", "INSERT INTO main_room_holds VALUES ('HQ-12', 85768073, 1, NULL)"],
    ["backup", `INSERT INTO main_room_holds VALUES ('HQ-12', 2, unixepoch() + 3600, NULL);
      INSERT INTO main_room_backups VALUES ('HQ-12', 85768073, 1, '{"format":1,"room":"HQ-12"}')`],
    ["pending replacement", claim + "INSERT INTO main_room_holds VALUES ('HQ-12', 2, unixepoch() + 3600, 85768073)"],
    ["door claimed", claim + "INSERT INTO main_room_claims VALUES ('-3.434562,-12.5,17.669289', 2, 2, NULL)"],
    ["door held", claim + "INSERT INTO main_room_holds VALUES ('-3.434562,-12.5,17.669289', 2, unixepoch() + 3600, NULL)"]
  ]) {
    const { db, apply } = beforeAccess(t);
    db.exec(`INSERT INTO players(id, login, created_at, last_login_at) VALUES (85768073, 'owner', 1, 1), (2, 'other', 1, 1);
      INSERT INTO character_repos(player_id, repo_id) VALUES (85768073, 1), (2, 2)`);
    db.exec(setup);
    const before = records(db);
    assert.throws(apply, /overlapping legacy/, reason);
    assert.equal(db.prepare("SELECT count(*) AS n FROM bedroom_legacy").get().n, 0, reason);
    assert.deepEqual(records(db), before, reason);
  }
});

const origin = "https://site.test";
const setup = async t => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  t.after(() => DB.raw.close());
  const cast = ["owner", "guest", "other"].map(handle => ({ handle, github_login: handle,
    joined_at: "2026-01-01T00:00:00Z", last_commit_at: "2026-02-01T00:00:00Z" }));
  const { handleApi, bedroomAccess, handleReviews, knockRoom } = routeFixture({ cast });
  // After a rename the guest still signs in with a default Ooga.
  const env = { DB, OPEN_JOINING: "1", BEDROOM_ACCESS: "1", SITE_ORIGIN: origin };
  const tokens = [null];
  for (const { handle } of cast) {
    const id = tokens.length;
    DB.raw.prepare("INSERT INTO players(id, login, created_at, last_login_at) VALUES(?,?,1,1)").run(id, handle);
    DB.raw.prepare("INSERT INTO character_repos(player_id, repo_id) VALUES(?,?)").run(id, id);
    tokens.push(await createSession(DB, id, "fixture"));
  }
  DB.raw.exec("INSERT INTO main_room_claims VALUES ('HQ-21',1,1,NULL), ('HQ-33',3,3,NULL)");
  const call = (id, action, fields) => {
    const url = new URL(action ? "/api/bedroom" : "/api/reviews", origin);
    const headers = { origin, cookie: "__Host-obl_session=" + tokens[id] };
    return (action ? handleApi : handleReviews)(new Request(url, action ? {
      method: "POST", headers, body: JSON.stringify({ account: id, action, ...fields })
    } : { headers }), env, url, { waitUntil(promise) { t.after(() => promise); } });
  };
  return { DB, env, call, knockRoom, access: (key, player) => bedroomAccess(DB, key, player) };
};

test("contract: room guidance follows only the signed-in owner and never settles a reservation or exposes a layout", async t => {
  const { DB, call, env } = await setup(t);
  const hint = async id => (await call(id, "guide")).json();
  env.ENVIRONMENT = "staging";
  env.PERSONAL_BEDROOMS = env.CHARACTER_REPOS = "1";
  const room = "HQ-12";
  assert.deepEqual(await hint(1), {});
  assert.equal((await call(2, "guide", { account: 1 })).status, 403);
  DB.raw.exec("INSERT INTO main_room_holds VALUES ('HQ-12',2,unixepoch()+300,NULL)");
  const held = await hint(2);
  assert.equal(held.kind, "hold");
  assert.equal(held.room, room);
  assert.ok(held.remaining > 0 && held.remaining <= 300);
  assert.deepEqual(await hint(3), {});
  const error = DB.raw.prepare("UPDATE character_repos SET error = ? WHERE player_id = 2");
  error.run("main-room/room.json is missing");
  assert.equal((await hint(2)).kind, "missing");
  error.run("main-room/room.json: invalid bedroom layouts, private detail");
  const invalid = await hint(2);
  assert.deepEqual(invalid, { kind: "invalid", room, remaining: invalid.remaining });
  error.run(null);
  DB.raw.exec(`DELETE FROM main_room_claims WHERE player_id = 3;
    INSERT INTO main_room_backups VALUES ('HQ-12',3,3,'{"format":1,"room":"HQ-12"}')`);
  assert.equal((await hint(3)).kind, "backup");
  DB.raw.exec("UPDATE main_room_holds SET expires_at = 1");
  assert.deepEqual(await hint(2), {});
  assert.deepEqual(await hint(3), {});
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM main_room_holds").get().n, 1);
  error.run("This door is taken or you already have a room or a pending claim.");
  assert.deepEqual(await hint(2), { kind: "door", room: null, remaining: null });
  const base = { format: 1, room: null };
  const library = { active: 0, slots: [{ name: "Private", base, placements: {} }], retained: true };
  DB.raw.exec(`UPDATE main_room_claims SET layout='{"format":1,"room":"HQ-21"}' WHERE player_id=1`);
  const save = DB.raw.prepare("INSERT OR REPLACE INTO bedroom_layouts VALUES (1,'v1',?)");
  save.run(JSON.stringify(library));
  assert.deepEqual(await hint(1), { kind: "retained", room: "HQ-21" });
  delete library.retained;
  library.conflict = { item: "cabinet", index: 0 };
  save.run(JSON.stringify(library));
  assert.deepEqual(await hint(1), { kind: "update", room: "HQ-21" });
  delete library.conflict;
  save.run(JSON.stringify(library));
  assert.deepEqual(await hint(1), {});
});

test("contract: an offline grant is private, follows a swap and disappears silently on removal", async t => {
  const { DB, call, access } = await setup(t);
  assert.equal((await call(2, "grant", { account: 1, guest: 3 })).status, 403);
  assert.equal((await call(2, "grant", { guest: 3 })).status, 409);
  assert.equal((await call(1, "grant", { guest: 2 })).status, 200);
  assert.equal((await call(1, "grant", { guest: 2 })).status, 409);
  assert.deepEqual(await (await call(2, "profile")).json(), { room: null });
  assert.deepEqual(await access("HQ-21", 3), { owner: 1, guest: 0 });
  const { reviews } = await (await call(2)).json();
  assert.equal(reviews.length, 1);
  const notice = reviews[0].id;
  DB.raw.exec("UPDATE players SET login = 'renamed' WHERE id = 2");
  DB.raw.exec("INSERT INTO main_room_transfers VALUES ('HQ-21','HQ-33',1,1,NULL)");
  assert.deepEqual(await access("HQ-21", 2), { owner: 3, guest: 0 });
  assert.deepEqual(await access("HQ-33", 2), { owner: 1, guest: 1 });
  const moved = await call(2, "locate", { notice });
  assert.equal(moved.status, 200);
  assert.deepEqual(await moved.json(), { room: "HQ-33" });
  assert.deepEqual(await (await call(3, "locate", { notice })).json(), { room: null });
  assert.equal((await call(1, "remove", { guest: 2 })).status, 200);
  assert.deepEqual(await (await call(2)).json(), { reviews: [] });
  assert.deepEqual(await (await call(2, "locate", { notice })).json(), { room: null });
});

test("rule: moves retain guests but withdrawal and inactive replacement destroy them before reclaim", async t => {
  const { DB, call, access } = await setup(t);
  await call(1, "grant", { guest: 2 });
  DB.raw.exec("INSERT INTO main_room_transfers VALUES ('HQ-21','HQ-20',1,1,NULL)");
  assert.equal((await access("HQ-20", 2)).guest, 1);
  DB.raw.exec("DELETE FROM main_room_claims WHERE player_id = 1; INSERT INTO main_room_claims VALUES ('HQ-20',1,1,NULL)");
  assert.equal((await access("HQ-20", 2)).guest, 0);
  await call(1, "grant", { guest: 2 });
  DB.raw.exec("UPDATE main_room_claims SET player_id = 2, repo_id = 2 WHERE player_id = 1");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM bedroom_guests").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM bedroom_notices").get().n, 0);
});

test("rule: only a nearby visitor can knock and only the current owner can accept a live request", async t => {
  const { DB, env, call, knockRoom, access } = await setup(t);
  const visitor = { body: "guest", login: "guest", inHub: true, zone: "hq", x: -23.84, y: -12.5, z: -6.64 };
  const cues = [], requests = [];
  const room = {
    players: new Map([[2, visitor]]), env: { DB, ROOM: { getByName: () => ({ bedroomRequest: async () => {} }) } },
    background() {}, send: (_, msg) => cues.push(msg), bedroomRequest: (id, msg) => requests.push([id, msg])
  };
  const knock = () => knockRoom(room, 2, "HQ-21");
  const door = async () => (await (await call(2, "door", { key: "HQ-21" })).json()).door;
  // Detached rooms keep their private assignment without naming the owner at the door.
  DB.raw.exec("UPDATE character_repos SET repo_id = NULL WHERE player_id = 1");
  assert.equal(await door(), null);
  assert.equal(await knock(), false);
  assert.deepEqual(await (await call(1, "home")).json(), { room: "HQ-21" });
  assert.equal((await call(1, "grant", { guest: 3 })).status, 200);
  assert.equal((await (await call(1, "profile")).json()).guests[0].id, 3);
  DB.raw.exec("UPDATE character_repos SET repo_id = 4 WHERE player_id = 1");
  assert.equal((await door()).login, "owner");
  assert.equal((await access("HQ-21", 3)).guest, 1);
  assert.equal(await knockRoom(room, 2, "HQ-33"), false);
  assert.equal(await knock(), true);
  assert.equal((await door()).cooling, 1);
  assert.equal(await knock(), false);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].token, undefined);
  assert.equal(requests[0][0], 1);
  const answer = () => ({ guest: 2, token: requests.at(-1)[1].token });
  assert.equal((await call(3, "accept", answer())).status, 409);
  assert.equal((await call(1, "decline", answer())).status, 200);
  assert.equal((await call(1, "accept", answer())).status, 409);
  assert.equal(await knock(), false);
  const later = () => DB.raw.exec("UPDATE bedroom_knocks SET at = unixepoch() - 301");
  later();
  await call(1, "knocks", { enabled: false });
  assert.equal(await knock(), false);
  await call(1, "knocks", { enabled: true });
  assert.equal((await door()).cooling, 0);
  assert.equal(await knock(), true);
  DB.raw.exec("UPDATE bedroom_settings SET dnd = 1");
  assert.equal((await door()).swap, 0);
  DB.raw.exec("UPDATE bedroom_settings SET dnd = 0");
  assert.equal((await call(1, "accept", answer())).status, 409);
  DB.raw.exec("UPDATE bedroom_settings SET dnd = 1");
  later();
  assert.equal(await knock(), false);
  DB.raw.exec("UPDATE bedroom_settings SET dnd = 0");
  assert.equal(await knock(), true);
  DB.raw.exec("UPDATE bedroom_knocks SET at = unixepoch() - 60");
  assert.equal((await call(1, "accept", answer())).status, 409);
  later();
  assert.equal(await knock(), true);
  const admitted = [];
  env.ENVIRONMENT = "local";
  env.BEDROOM_PRIVACY = "1";
  env.ROOM = { getByName: name => ({
    async refreshBedrooms() { admitted.push([name, (await access("HQ-21", 2)).guest]); },
    async notifyReview() {}
  }) };
  assert.equal((await call(1, "accept", answer())).status, 200);
  assert.deepEqual(admitted, [["island", 1]]);
  assert.equal((await access("HQ-21", 2)).guest, 1);
  later();
  assert.equal(await knock(), false);
  assert.equal((await call(1, "remove", { guest: 2 })).status, 200);
  assert.deepEqual(admitted, [["island", 1], ["island", 0]]);
});

test("rule: a formerly fixed bedroom adopts the numeric owner and refuses a second claim", async t => {
  const { DB, access, call } = await setup(t);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM bedroom_legacy").get().n, 3);
  const key = "0,-7,23.25", owner = 289396684;
  DB.raw.prepare("INSERT INTO players(id, login, created_at, last_login_at) VALUES (?, 'renamed', 1, 1)").run(owner);
  assert.deepEqual(await access(key, 2), {owner, guest: 0});
  DB.raw.prepare("UPDATE character_repos SET repo_id=4 WHERE player_id=?").run(owner);
  assert.equal((await (await call(2, "door", { key })).json()).door.login, "renamed");
  assert.equal(DB.raw.prepare("SELECT room_key FROM main_room_claims WHERE player_id=?").get(owner).room_key, key);
  DB.raw.prepare("INSERT INTO bedroom_guests VALUES (?, 2)").run(owner);
  assert.throws(() => DB.raw.prepare("INSERT INTO main_room_claims VALUES ('HQ-20', ?, 4, NULL)").run(owner), /UNIQUE/);
  assert.equal(await access("HQ-20", 2), null);
  assert.deepEqual(await access(key, 2), { owner, guest: 1 });
  assert.throws(() => DB.raw.exec("INSERT INTO bedroom_legacy VALUES (1, 'HQ-22')"), /overlapping legacy/);
  assert.throws(() => DB.raw.exec("INSERT INTO bedroom_legacy VALUES (2, 'HQ-21')"), /overlapping legacy/);
});
