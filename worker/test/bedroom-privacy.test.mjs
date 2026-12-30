// A real in-memory migration and the island's decisions. The two Stage 1
// relations are stood in only on branches without that migration.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { BedroomPrivacy } from "../src/bedroom-privacy.js";
import { changeRoom } from "../src/main-room.js";
import { appearances } from "../src/appearance-revisions.js";

const key = "HQ-34";

test("contract: a changed public room prompts a fresh read without sending designs or repeating on unchanged access", async () => {
  const { privacy, DB, guest, other } = await setup();
  other.y = 0;
  const notices = player => player.ws.filter(m => m.t === "bedroom-changed");
  DB.raw.prepare("UPDATE main_room_claims SET layout=? WHERE player_id=1").run(JSON.stringify({ room: key, format: 1 }));
  await privacy.refresh();
  await privacy.refresh();
  assert.deepEqual(notices(guest), [{ t: "bedroom-changed" }]);
  assert.deepEqual(notices(other), []);
  DB.raw.exec("UPDATE main_room_claims SET layout=NULL WHERE player_id=1");
  await privacy.refresh();
  assert.equal(notices(guest).length, 2);
});

const setup = async () => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  DB.raw.exec(`
    INSERT INTO players(id,login,created_at,last_login_at) VALUES (1,'home',0,1),(2,'guest',0,1),(3,'other',0,1);
    INSERT INTO character_repos(player_id) VALUES(1);
    INSERT INTO main_room_claims(room_key,player_id) VALUES('HQ-34',1);
    CREATE VIEW IF NOT EXISTS bedroom_owners AS SELECT player_id,room_key FROM main_room_claims;
    CREATE TABLE IF NOT EXISTS bedroom_guests(owner INTEGER,guest INTEGER);
    INSERT INTO bedroom_guests(owner,guest) VALUES(1,2);
    INSERT INTO bedroom_privacy(player_id,locked) VALUES(1,1);`);
  const players = new Map();
  for (const id of [1, 2, 3]) players.set(id, { id, zone: "hq", ws: [], body: "ooga", x: 0, y: -7, z: 22 });
  const privacy = new BedroomPrivacy({
    players, env: { DB, BEDROOM_ACCESS: "1" }, ctx: { blockConcurrencyWhile: fn => fn() },
    bedroomVoiceChanged() {}, saveAttachment() {}, scheduleFlush() {}, enforceStudio() {}, newLine: (p, text) => ({ text }),
    send: (ws, msg) => ws.push(typeof msg === "string" ? JSON.parse(msg) : msg)
  });
  await privacy.refresh();
  const move = (p, z, y = -7) => {
    const next = { x: 0, y, z };
    if (!privacy.admit(p, next)) return false;
    Object.assign(p, next);
    privacy.pose(p);
    return true;
  };
  const set = (p, op, on) => {
    p.nextBedroom = 0;
    return privacy.command(p, { key, op, on });
  };
  return { privacy, DB, move, set, owner: players.get(1), guest: players.get(2), other: players.get(3) };
};

test("rule: an automatic opening never admits the next account, including a false zone or controlled gorilla", async () => {
  const { privacy, move, owner, guest, other, set } = await setup();
  assert.ok(move(owner, 37) && move(guest, 26));
  assert.equal(privacy.rooms.get(key).mask, 1);
  other.zone = "outside"; other.body = "gorilla:1";
  assert.equal(move(other, 26), false);
  assert.equal(move(other, 37), false);
  assert.equal(other.bedroom, null);
  assert.equal(await set(other, "held", true), undefined);
  assert.equal(move(other, 26), false);
  await set(owner, "held", true);
  assert.ok(move(other, 22) && move(other, 37));
  assert.ok(move(owner, 22));
  assert.equal(other.bedroom, null);
  assert.ok(other.z < 25);
  assert.ok(move(guest, 22));
});

test("regression: a lock from another door authority ends a local hold and removes an uninvited visitor", async () => {
  const { privacy, DB, move, owner, other, set } = await setup();
  await set(owner, "locked", false);
  assert.ok(move(owner, 37));
  await set(owner, "held", true);
  assert.ok(move(other, 37));
  await privacy.refresh();
  assert.ok(privacy.rooms.get(key).held && other.bedroom, "an unrelated refresh preserves a physical hold");
  DB.raw.exec("UPDATE bedroom_privacy SET locked=1 WHERE player_id=1");
  await privacy.refresh();
  assert.ok(!privacy.rooms.get(key).held && !other.bedroom);
  assert.ok(!move(other, 37));
  await set(owner, "held", true);
  await privacy.refresh();
  assert.ok(privacy.rooms.get(key).held, "a later deliberate hold on a locked door remains possible");
  // Only HQ sees the intervening unlock. The original connection receives
  // a plain refresh after the re-lock, as it would on a write-free retry.
  const hq = new BedroomPrivacy({ ...privacy.room, players: new Map() });
  await hq.refresh();
  assert.ok(move(other, 22) && move(other, 37));
  assert.ok(await hq.setOwner(1, key, "locked", false));
  assert.ok(await hq.setOwner(1, key, "locked", true));
  assert.ok(privacy.rooms.get(key).held && other.bedroom);
  await privacy.refresh();
  assert.ok(!privacy.rooms.get(key).held && !other.bedroom, "a missed unlock cannot preserve a hold");
  await set(owner, "held", true);
  await hq.setOwner(1, key, "suspend", true);
  await privacy.refresh();
  assert.ok(privacy.rooms.get(key).held);
  await hq.setOwner(1, key, "locked", true);
  await privacy.refresh();
  assert.equal(privacy.rooms.get(key).held, false, "reasserting the lock cancels a hold too");
  await set(owner, "held", true);
  await hq.setOwner(1, key, "dnd", true);
  await hq.setOwner(1, key, "dnd", false);
  await privacy.refresh();
  assert.equal(privacy.rooms.get(key).held, false, "a missed quiet period cannot revive a hold");
  assert.ok(!Object.hasOwn(privacy.ownerSettings(1, key), "holdRevision"));
});

test("regression: a hall pose cannot place a pet or broadcast mount inside a claimed bedroom", async () => {
  const { privacy, other, owner, move } = await setup();
  other.zone = "outside";
  const next = { x: 0, y: -7, z: 22, pet: [0, -6, 34, 0, 0], bc: [0, -550, 3600, 0, 0, 4, 0] };
  assert.ok(privacy.admit(other, next));
  assert.equal(next.pet, undefined);
  assert.equal(next.bc, undefined);
  assert.equal(privacy.admit(other, { x: 2, y: -5, z: 41.1 }), false);
  assert.equal(privacy.admit(other, { x: 0, y: -5, z: 41.1 }), true);
  next.bc = [0, -550, 4200, 0, 0, 4, 0];
  assert.ok(privacy.admit(other, next));
  assert.ok(next.bc);
  assert.ok(move(owner, 37));
  next.z = 37;
  assert.ok(privacy.admit(owner, next));
  assert.equal(next.bc, undefined);
});

test("regression: a stationary driver in the hall loses the pet's interior pose when passage closes", async () => {
  const { privacy, owner, other, guest, move, set } = await setup();
  move(owner, 37);
  const drive = p => {
    const next = { x: 0, y: -7, z: 22, pet: [0, -7, 32, 0, 0] };
    assert.ok(privacy.admit(p, next));
    Object.assign(p, next);
    privacy.pose(p);
  };
  await set(owner, "held", true);
  drive(other);
  drive(guest);
  assert.ok(other.pet);
  assert.equal(other.bedroom, null);
  assert.equal(other.privateToken, null);
  privacy.room.dirty = false;
  await set(owner, "held", false);
  assert.equal(other.pet, undefined);
  assert.equal(other.z, 22);
  assert.ok(privacy.room.dirty);
  assert.ok(guest.pet);
  await set(owner, "dnd", true);
  await set(owner, "suspend", true);
  assert.equal(guest.pet, undefined);
  drive(guest);
  assert.equal(guest.pet, undefined);
});

test("rule: a flying pet crosses only a public window and never admits its driver", async () => {
  const { privacy, move, owner, other, set } = await setup();
  const fly = (z, y = -5.5, x = 0) => {
    const next = { x: 0, y: -7, z: 22, j: 3, pet: [x, y, z, 0, 0] };
    assert.ok(privacy.admit(other, next));
    Object.assign(other, next);
    privacy.pose(other);
    return !!other.pet;
  };
  assert.ok(move(owner, 39.9));
  assert.equal(privacy.rooms.get(key).mask, 2);
  assert.ok(fly(42));
  assert.equal(fly(40), false);
  assert.ok(move(other, 42, -5.5));
  assert.equal(move(other, 40, -5.5), false);
  await set(owner, "pane", true);
  assert.equal(fly(37), false);
  for (const [y, x] of [[-6.1, 0], [-4, 0], [-5, 1.8], [-5, -1.8]]) {
    assert.ok(fly(42, y, x));
    assert.equal(fly(40, y, x), false);
  }
  assert.ok(fly(42));
  assert.equal(fly(37), false);
  assert.ok(fly(42) && fly(41.1) && fly(40) && fly(37));
  assert.equal(other.bedroom, null);
  assert.equal(other.privateToken, null);
  assert.deepEqual(privacy.occupants(key), [owner.id]);
  await set(owner, "dnd", true);
  assert.equal(other.pet, undefined);
  assert.equal(other.z, 22);
  await set(owner, "dnd", false);
  assert.equal(fly(37), false);
  assert.ok(fly(42) && fly(40));
  assert.ok(fly(42));
  assert.equal(fly(37), false);
  await set(owner, "pane", false);
  assert.ok(fly(42));
  assert.equal(fly(40), false);
});

test("regression: releasing a body, changing zones or refreshing a claim cannot reuse an interior pose", async () => {
  const { privacy, guest, other, owner, move, set } = await setup();
  assert.ok(move(owner, 37) && move(guest, 36));
  guest.body = null;
  privacy.leave(guest, false);
  assert.equal(privacy.at(guest), null);
  assert.equal(guest.privateToken, null);
  owner.zone = "outside";
  privacy.leave(owner, false);
  assert.equal(privacy.at(owner), null);
  await set(owner, "pane", true);
  other.z = 36;
  await privacy.refresh();
  assert.equal(privacy.at(other), null);
  assert.equal(other.bedroom, null);
  assert.ok(move(other, 42, -5.7) && move(other, 40, -5.7));
  await privacy.refresh();
  assert.equal(other.bedroom.key, key);
});

test("rule: only a crossing through a deliberate opening admits a window visitor and DND restores the previous setting", async () => {
  const { DB, move, set, owner, guest, other } = await setup();
  await set(owner, "pane", true);
  assert.equal(move(other, 37), false);
  assert.ok(move(other, 42, -5.7) && move(other, 40, -5.7));
  await set(owner, "dnd", true);
  assert.equal(DB.raw.prepare("SELECT dnd FROM bedroom_settings WHERE player_id = 1").get().dnd, 1);
  assert.equal(other.bedroom, null);
  assert.ok(move(guest, 37));
  await set(owner, "suspend", true);
  assert.equal(guest.bedroom, null);
  await set(owner, "dnd", false);
  assert.equal(DB.raw.prepare("SELECT dnd FROM bedroom_settings WHERE player_id = 1").get().dnd, 0);
  assert.ok(move(other, 42, -5.7) && move(other, 40, -5.7));
  await set(owner, "locked", true);
  assert.equal(other.bedroom, null);
});

test("rule: secured text and ordinary voice exclude outsiders and revoked guests, even with an old token", async () => {
  const { privacy, DB, move, owner, guest, other, set } = await setup();
  move(owner, 37); move(guest, 38);
  const token = guest.privateToken;
  assert.ok(token);
  const say = () => privacy.command(guest, { op: "say", token, text: "private" });
  const count = p => p.ws.filter(m => m.t === "bedroom-line").length;
  say();
  assert.equal(count(owner), 1);
  assert.equal(count(other), 0);
  const hear = linked => privacy.filter(new Map([[3, [1, 2]], [1, [2, 3]]]), () => linked);
  assert.deepEqual(hear(false).get(1), [2]);
  assert.deepEqual(hear(false).get(3), []);
  assert.deepEqual(hear(true).get(3), [1, 2]);
  await set(owner, "held", true);
  assert.equal(guest.privateToken, null);
  await set(owner, "held", false);
  assert.notEqual(guest.privateToken, token);
  say();
  assert.equal(count(owner), 1);
  DB.raw.exec("DELETE FROM bedroom_guests WHERE owner=1");
  await privacy.refresh();
  assert.equal(guest.bedroom, null);
  assert.equal(guest.privateToken, null);
  assert.equal(move(guest, 37), false);
  DB.raw.exec("DELETE FROM main_room_claims");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM bedroom_privacy").get().n, 0);
});

test("contract: interiors see the new grants even when a public room keeps its occupants", async () => {
  const { privacy, DB, move, owner, guest, set } = await setup();
  await set(owner, "locked", false);
  assert.ok(move(guest, 38));
  let refreshed = false;
  privacy.protocol.interiors = { refreshAccess(room) {
    assert.equal(room, privacy.room);
    assert.equal(guest.bedroom, privacy.rooms.get(key));
    assert.equal(guest.bedroom.guests.has(guest.id), false);
    refreshed = true;
  } };
  DB.raw.exec("DELETE FROM bedroom_guests WHERE owner=1");
  await privacy.refresh();
  assert.ok(refreshed);
});

test("rule: an editor evacuation only affects selected occupants and stale poses cannot put them back", async () => {
  const { privacy, move, owner, guest } = await setup();
  move(owner, 37); move(guest, 38);
  assert.deepEqual(privacy.occupants(key), [1, 2]);
  assert.equal(privacy.evacuate(key, [2]), 1);
  assert.deepEqual(privacy.occupants(key), [1]);
  assert.equal(move(guest, 38), false);
  assert.ok(move(guest, 23) && move(guest, 38));
  assert.equal(privacy.evacuate(key), 2);
  assert.deepEqual(privacy.occupants(key), []);
});

test("rule: a paired entrance only follows approved approaches and a solid rear wall cannot be opened", async () => {
  const { privacy, DB, move, owner, other, set } = await setup();
  const design = { partition: { door: {}, airlock: true }, window: { material: "wall" } };
  DB.raw.prepare("UPDATE main_room_claims SET layout=? WHERE player_id=1").run(JSON.stringify({ architecture: design }));
  await privacy.refresh();
  const room = privacy.rooms.get(key);
  move(other, 24);
  assert.equal(room.mask, 0);
  move(owner, 24);
  assert.equal(room.mask & 5, 1);
  move(owner, 32);
  assert.equal(room.mask & 5, 4);
  await set(owner, "held", true);
  assert.equal(room.mask & 5, 5);
  await set(owner, "pane", true);
  assert.equal(room.mask & 2, 0);
});

test("rule: manual and bedroom pauses preserve relationships and ordinary proximity", async () => {
  const { privacy, owner, guest, other, move } = await setup();
  const links = privacy.room.links = new Map([[1, new Set([3])], [3, new Set([1])]]);
  const pause = (op, on) => {
    owner.nextPause = 0;
    privacy.command(owner, { op, on });
  };
  const mutual = (graph, a, b) => graph.get(a)?.has(b) && graph.get(b)?.has(a);
  const heard = () => privacy.filter(new Map([[1, [2, 3]]]), mutual).get(1);
  move(owner, 37); move(guest, 37); move(other, 22);
  assert.deepEqual(heard(), [2, 3]);
  pause("auto", true);
  assert.deepEqual(heard(), [2]);
  assert.ok(mutual(links, 1, 3));
  pause("pause", true);
  move(owner, 22);
  assert.ok(owner.linksPaused);
  assert.deepEqual(heard(), [3]);
  pause("pause", false);
  assert.ok(mutual(privacy.audibleLinks, 1, 3));
  privacy.command(owner, { op: "pause", on: true });
  assert.ok(owner.linksPaused, "quickly pausing again must take effect");
  privacy.command(owner, { op: "pause", on: false });
  assert.ok(owner.linksPaused, "repeated releases are still rate limited");
});

test("regression: a move refreshes the lock at the new claim unless the island handles the transfer", async () => {
  const { privacy, DB } = await setup();
  DB.raw.exec(`UPDATE character_repos SET repo_id=123 WHERE player_id=1;
    UPDATE main_room_claims SET repo_id=123, layout='{"room":"HQ-34","format":1}' WHERE player_id=1`);
  let refreshes = 0;
  const env = { ENVIRONMENT: "local", BEDROOM_PRIVACY: "1", DB, ROOM: { getByName: name => {
    assert.equal(name, "island");
    return { async refreshBedrooms() { refreshes++; await privacy.refresh(); } };
  } } };
  assert.ok(await changeRoom(env, 1, { action: "move", source: key, room: "HQ-33" }));
  assert.equal(refreshes, 1);
  assert.ok(!privacy.rooms.has(key) && privacy.rooms.get("HQ-33").locked);
  DB.raw.exec("DELETE FROM main_room_limits");
  assert.ok(await changeRoom(env, 1, { action: "move", source: "HQ-33", room: key }, false));
  assert.equal(refreshes, 1);
});

test("regression: the original HQ-33 painting belongs only to its active plain claim", async () => {
  const { privacy, DB } = await setup();
  DB.raw.exec(`UPDATE character_repos SET repo_id=123 WHERE player_id=1;
    UPDATE main_room_claims SET room_key='HQ-33', repo_id=123, layout='{"room":"HQ-33","format":1}' WHERE player_id=1`);
  const glass = async () => { await privacy.refresh(); return privacy.rooms.get("HQ-33").window; };
  assert.equal(await glass(), true);
  DB.raw.exec("UPDATE players SET login='rules-without-rulers' WHERE id=1");
  assert.equal(await glass(), false);
  DB.raw.exec(`UPDATE main_room_claims SET layout=json_set(layout,'$.palette','cedar') WHERE player_id=1`);
  assert.equal(await glass(), true);
});

test("contract: a portable painted window blocks sound only while its build is visible in the local editor", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000000 });
  const { privacy, DB, move, set, owner, other } = await setup();
  DB.raw.exec(`CREATE TABLE IF NOT EXISTS bedroom_builds(player_id INTEGER PRIMARY KEY,kind TEXT);
    INSERT INTO bedroom_builds VALUES (1,'stone');
    UPDATE character_repos SET repo_id=123 WHERE player_id=1;
    UPDATE main_room_claims SET repo_id=123, layout='{"room":"HQ-34","format":1}' WHERE player_id=1`);
  const env = privacy.room.env;
  env.BEDROOM_EDITOR = "1";
  env.SITE_ORIGIN = "https://site.test";
  move(owner, 37); move(other, 42);
  const hear = () => privacy.filter(new Map([[3, [1]]]), () => false).get(3);
  await set(owner, "pane", true);
  assert.deepEqual(hear(), [1]);
  env.SITE_ORIGIN = "http://127.0.0.1:8787";
  await privacy.refresh();
  assert.equal(privacy.rooms.get(key).window, false);
  assert.deepEqual(hear(), []);
  DB.raw.exec(`UPDATE main_room_claims SET layout='{"format":1,"room":"HQ-34","interior":"art"}'`);
  await privacy.refresh();
  assert.equal(privacy.rooms.get(key).window, true);
  assert.deepEqual(hear(), [1]);
  DB.raw.exec(`UPDATE main_room_claims SET layout='{"room":"HQ-34","format":1}'`);
  const [current] = await appearances(DB, "room", key);
  DB.raw.prepare("INSERT INTO appearance_quarantine VALUES (?,1,'room',?,NULL,0)").run(current.revision, key);
  await privacy.refresh();
  assert.equal(privacy.rooms.get(key).window, true);
  assert.deepEqual(hear(), [1]);
});

test("rule: the voice path survives a closing slide, then closes in both directions", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000000 });
  const { privacy, owner, other, move } = await setup();
  const heard = () => privacy.filter(new Map([[1, [3]], [3, [1]]]), () => false);
  move(other, 22);
  move(owner, 26);
  assert.deepEqual(heard().get(3), []);
  t.mock.timers.tick(500);
  assert.deepEqual(heard().get(3), [1]);
  move(owner, 37);
  t.mock.timers.tick(100);
  assert.deepEqual(heard().get(3), [1]);
  assert.deepEqual(heard().get(1), [3]);
  t.mock.timers.tick(500);
  assert.deepEqual(heard().get(3), []);
  assert.deepEqual(heard().get(1), []);
});

test("rule: owner departure and a lost socket give different grace only to existing guests", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000000 });
  const { privacy, owner, guest, move, set } = await setup();
  await set(owner, "away", false);
  assert.equal(move(guest, 37), false);
  move(guest, 22); move(owner, 37);
  assert.ok(move(guest, 38));
  move(owner, 22);
  t.mock.timers.tick(59000);
  assert.deepEqual(privacy.occupants(key), [2]);
  t.mock.timers.tick(1000);
  assert.equal(guest.bedroom, null);
  move(guest, 22); move(owner, 37);
  assert.ok(move(guest, 38));
  owner.held = true;
  privacy.leave(owner, true);
  t.mock.timers.tick(299000);
  assert.deepEqual(privacy.occupants(key), [2]);
  t.mock.timers.tick(1000);
  assert.equal(guest.bedroom, null);
});

test("regression: a dropped bedroom socket cannot become a hall microphone before its new pose", async () => {
  const { privacy, DB, move, guest, owner, other } = await setup();
  const plan = () => privacy.filter(new Map([[1, [2]], [2, [1, 3]], [3, [2]]]), () => false);
  move(owner, 37); move(guest, 38); move(other, 22);
  const before = guest.privateToken;
  assert.deepEqual(plan().get(2), [1]);
  guest.held = true;
  privacy.leave(guest, true);
  assert.deepEqual(plan().get(3), []);
  assert.deepEqual(plan().get(2), []);
  assert.equal(guest.privateToken, null);
  guest.held = false;
  await privacy.refresh();
  assert.deepEqual(privacy.occupants(key), [1]);
  assert.deepEqual(plan().get(3), []);
  assert.ok(move(guest, 38));
  assert.deepEqual(plan().get(2), [1]);
  assert.ok(guest.privateToken && guest.privateToken !== before);

  guest.held = true;
  privacy.leave(guest, true);
  DB.raw.exec("DELETE FROM bedroom_guests WHERE owner=1");
  await privacy.refresh();
  guest.held = false;
  assert.equal(move(guest, 38), false);
  assert.equal(guest.privateToken, null);
  assert.deepEqual(plan().get(2), []);
  assert.ok(move(guest, 22));
  assert.deepEqual(plan().get(2), [3]);
});

const hiddenStudy = async () => {
  const { privacy, DB, guest, move } = await setup();
  const interiors = await import("../src/bedroom-interiors.js");
  const room = privacy.room;
  room.bedrooms = privacy;
  privacy.protocol.interiors = interiors;
  Object.assign(room.env, { BEDROOM_EDITOR: "1", BEDROOM_INTERIORS: "1", SITE_ORIGIN: "http://localhost:8787" });
  const study = { format: 1, room: key, palette: "cedar", furniture: "writing-desk", shelf: ["none", "none", "none"], study: true };
  DB.raw.exec("UPDATE character_repos SET repo_id=123, sync_id='sync' WHERE player_id=1");
  DB.raw.prepare("UPDATE main_room_claims SET repo_id=123, layout=? WHERE player_id=1").run(JSON.stringify(study));
  await privacy.refresh();
  assert.ok(move(guest, 37));
  Object.assign(guest, { inHub: true, visible: true, bedroomPose: true, x: 2.65 });
  const [{ revision }] = await appearances(DB, "room", key);
  await interiors.command(room, guest, { key, revision, slot: 0, seq: 1, i: 17 });
  assert.equal(guest.interior?.i, 17);
  guest.visible = false;
  interiors.presence(room, guest);
  guest.inHub = false;
  interiors.presence(room, guest);
  assert.equal(guest.interior.until, null);
  return { privacy, DB, guest, room, study, revision, interiors };
};

test("regression: a room refresh before the returning socket's pose keeps its study seat for revalidation", async () => {
  const { privacy, guest, room, revision, interiors } = await hiddenStudy();
  const seat = guest.interior;
  interiors.hold(room, guest);
  guest.held = {};
  privacy.leave(guest, true);
  await privacy.refresh();
  assert.equal(guest.bedroom, null);
  assert.equal(guest.interior, seat);
  guest.held = null;
  privacy.pose(guest);
  interiors.pose(room, guest);
  await interiors.command(room, guest, { key, revision, slot: 0, seq: 2, i: -1, on: true });
  assert.equal(guest.interior, seat);
  assert.equal(seat.until, null, "the hidden tab confirmed the reservation");
  interiors.hold(room, guest);
  guest.visible = guest.inHub = true;
  await interiors.command(room, guest, { key, revision, slot: 0, seq: 3, i: -1, on: false });
  assert.equal(guest.interior, null, "a routine poll cannot retain an unconfirmed or forgotten grant");
});

test("regression: republishing a changed study releases the hidden guest's old beanbag", async () => {
  const { privacy, DB, guest, room, study, interiors } = await hiddenStudy();
  const { publication } = await import("../src/bedroom-layouts.js");
  await privacy.refresh();
  assert.equal(guest.interior.until, null, "an unchanged roster preserves the paused reservation");
  await DB.batch(await publication(DB, 1, 123, key, { ...study, palette: "lagoon" }, "sync"));
  await privacy.refresh();
  assert.equal(guest.bedroom, privacy.rooms.get(key));
  assert.equal(guest.interior, null);
  assert.equal(interiors.occupied(room, key, "sofa"), false);
});

test("regression: a blocked guest cannot hold a beanbag through a hidden tab", async () => {
  const { privacy, DB, guest, room, interiors } = await hiddenStudy();
  DB.raw.prepare("INSERT INTO character_blocks(player_id, reason, blocked_by, blocked_at) VALUES (?, 'test', 1, 1)").run(guest.id);
  await privacy.refresh();
  assert.equal(guest.bedroom, privacy.rooms.get(key));
  assert.equal(guest.interior, null);
  assert.equal(interiors.occupied(room, key, "sofa"), false);
});

test("rule: the account sweep releases hidden seats after room quarantine without a publication notice", async () => {
  const { DB, guest, room, revision, interiors } = await hiddenStudy();
  await interiors.refreshBags(room, true);
  assert.equal(guest.interior.until, null);
  DB.raw.prepare("INSERT INTO appearance_quarantine VALUES (?,1,'room',?,NULL,0)").run(revision, key);
  await interiors.refreshBags(room, true);
  assert.equal(guest.interior, null);
});

test("regression: repository withdrawal below an unchanged active layout carries its seated visitor", async () => {
  const { privacy, DB, guest } = await setup();
  const room = privacy.room;
  Object.assign(room.env, { BEDROOM_EDITOR: "1", BEDROOM_INTERIORS: "1", SITE_ORIGIN: "http://localhost:8787" });
  privacy.protocol.interiors = await import("../src/bedroom-interiors.js");
  DB.raw.exec(`UPDATE main_room_claims SET layout='{"room":"HQ-34","format":1,"palette":"cedar"}';
    INSERT INTO bedroom_layouts VALUES (1,'a','{"active":2,"slots":[{},{"art":"drawing"},{}]}')`);
  await privacy.refresh();
  guest.interior = { key, i: 16, slot: 2 };
  let saved = 0;
  room.saveAttachment = p => { if (p === guest) saved++; };
  DB.raw.exec(`UPDATE bedroom_layouts SET version='b', designs='{"active":1,"slots":[{},{}]}'`);
  await privacy.refresh();
  await privacy.refresh();
  assert.equal(guest.interior.slot, 1);
  assert.equal(saved, 1);
});
