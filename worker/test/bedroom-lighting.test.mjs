import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { memoryD1 } from "./cloudflare-host.mjs";
import { command, readLighting, refresh, writeLighting } from "../src/bedroom-lighting.js";
import { revisionOf } from "../src/appearance-revisions.js";
import { changeRoom } from "../src/main-room.js";

const fixture = async () => {
  const db = memoryD1(new URL("../migrations/", import.meta.url));
  // The sibling access, privacy and editor migrations supply these relations when installed.
  db.raw.exec(`
    CREATE VIEW IF NOT EXISTS bedroom_owners AS SELECT player_id, room_key FROM main_room_claims;
    CREATE TABLE IF NOT EXISTS bedroom_guests(owner INTEGER, guest INTEGER);
    CREATE TABLE IF NOT EXISTS bedroom_privacy(player_id INTEGER PRIMARY KEY, dnd INTEGER, suspend INTEGER);
    CREATE TABLE IF NOT EXISTS bedroom_layouts(player_id INTEGER PRIMARY KEY, version TEXT, designs TEXT);
    INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'home',0,1),(2,'guest',0,1);
    INSERT INTO character_repos(player_id,repo_id) VALUES(1,101);
    INSERT INTO main_room_claims(room_key,player_id,repo_id) VALUES('B1-10',1,101);
    INSERT INTO bedroom_guests(owner,guest) VALUES(1,2);
    INSERT INTO bedroom_privacy(player_id,dnd,suspend) VALUES(1,0,1);`);
  const design = { master: "side", lights: [
    { kind: "wall", at: "window", switch: "window", color: "#ffb752", brightness: 1 }
  ] };
  const layout = JSON.stringify({ room: "B1-10", architecture: design });
  db.raw.prepare("UPDATE main_room_claims SET layout=? WHERE player_id=1").run(layout);
  const { token } = db.raw.prepare("SELECT token FROM appearance_owners WHERE player_id=1").get();
  const revision = await revisionOf({ kind: "room", subject: "B1-10", token, layout });
  return { db, room: { owner: 1, key: "B1-10", slot: 0, design, layout, token, revision, library: null } };
};

test("regression: a guest switch request in flight cannot outlive suspension, removal or a layout change", async () => {
  const { db, room } = await fixture();
  const write = (id, index, on, version) => writeLighting(db, room, { id, guest: id === 2 },
    index, { index, on, version });
  assert.equal(await write(2, 0, false, 0), null);
  assert.deepEqual(await write(2, 1, false, 0), { bits: 13, version: 1 });
  assert.equal(await write(1, 0, false, 0), null);
  db.raw.exec("UPDATE bedroom_privacy SET dnd=1");
  assert.equal(await write(2, 1, true, 1), null);
  assert.deepEqual(await write(1, 0, false, 1), { bits: 12, version: 2 });
  assert.deepEqual(await write(1, 0, true, 2), { bits: 13, version: 3 });
  db.raw.exec("UPDATE bedroom_privacy SET suspend=0");
  assert.deepEqual(await write(2, 1, true, 3), { bits: 15, version: 4 });
  db.raw.exec("DELETE FROM bedroom_guests WHERE owner=1");
  assert.equal(await write(2, 1, false, 4), null);
  // Duplicates may look identical and a restored slot can reuse version zero.
  db.raw.exec(`INSERT INTO bedroom_layouts(player_id,version,designs)
    VALUES(1,'first','{"active":0,"slots":[{},{}]}')`);
  assert.equal(await write(1, 1, false, 4), null);
  room.library = "first";
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_set(designs,'$.active',1)");
  assert.equal(await write(1, 1, false, 4), null);
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_set(designs,'$.active',0), version='second'");
  assert.equal(await write(1, 1, false, 4), null);
  room.library = "second";
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_set(designs,'$.retained',1)");
  assert.equal(await write(1, 1, false, 4), null);
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_remove(designs,'$.retained')");
  db.raw.exec("UPDATE main_room_claims SET layout='{}' WHERE player_id=1");
  assert.equal(await write(1, 1, false, 4), null);
  assert.deepEqual(await readLighting(db, 1, 0), { bits: 15, version: 4 });
});

test("contract: a move or accepted swap keeps the owner's switches and rejects taps from the former door", async () => {
  for (const swap of [false, true]) {
    const { db, room } = await fixture();
    db.raw.exec(`INSERT INTO bedroom_layouts(player_id,version,designs)
      VALUES(1,'current','{"active":1,"slots":[{},{}]}')`);
    room.library = "current";
    room.slot = 1;
    const guest = { id: 2, guest: true };
    const tap = (site, on, version) => writeLighting(db, site, guest, 1, { index: 1, on, version });
    assert.deepEqual(await tap(room, false, 0), { bits: 13, version: 1 });
    const target = { source: room.key, room: "HQ-12" };
    if (swap) {
      db.raw.exec(`
        INSERT INTO players(id,login,created_at,last_login_at) VALUES(3,'neighbour',0,1);
        INSERT INTO character_repos(player_id,repo_id) VALUES(3,103);
        INSERT INTO main_room_claims(room_key,player_id,repo_id,layout) VALUES('HQ-12',3,103,'{"room":"HQ-12"}');
        INSERT INTO bedroom_lighting VALUES(3,0,14,1);`);
      assert(await changeRoom({ DB: db }, 1, { ...target, action: "offer", other: "neighbour" }));
      const { token } = db.raw.prepare("SELECT token FROM main_room_offers WHERE recipient=3").get();
      assert(await changeRoom({ DB: db }, 3, { ...target, action: "accept", other: "home", token }));
      assert.deepEqual(await readLighting(db, 3, 0), { bits: 14, version: 1 });
    } else assert(await changeRoom({ DB: db }, 1, { ...target, action: "move" }));
    assert.equal(await tap(room, true, 1), null);
    const { room_key: key, layout } = db.raw.prepare("SELECT room_key, layout FROM main_room_claims WHERE player_id=1").get();
    assert.equal(key, target.room);
    const revision = await revisionOf({ kind: "room", subject: key, token: room.token, layout });
    assert.deepEqual(await readLighting(db, 1, 0), { bits: 15, version: 0 });
    assert.deepEqual(await readLighting(db, 1, 1), { bits: 13, version: 1 });
    assert.deepEqual(await tap({ ...room, key, layout, revision }, true, 1), { bits: 15, version: 2 });
  }
});

test("contract: an admitted guest moves one reachable rocker for both sockets until the library changes", async () => {
  const { db, room } = await fixture();
  const { key, revision } = room;
  const gate = { owner: 1, sin: 0, cos: 1, floor: -23.5, radius: 21, zone: "hq-basement" };
  const player = id => ({ id, bedroom: gate, zone: gate.zone, bedroomPose: true, visible: true, inHub: true,
    x: 2.8, y: gate.floor, z: -24.5, body: "ooga", ws: [] });
  const owner = player(1), guest = player(2);
  const island = { env: { DB: db, ENVIRONMENT: "local", SITE_ORIGIN: "http://localhost",
    BEDROOM_ACCESS: "1", BEDROOM_PRIVACY: "1", BEDROOM_LIGHTING: "1", BEDROOM_EDITOR: "1" },
    bedrooms: { rooms: new Map([[key, gate]]) }, players: new Map([[1, owner], [2, guest]]),
    send: (socket, msg) => socket.push(msg) };
  await command(island, owner, { watch: 7, key, revision });
  await command(island, guest, { watch: 8, key, revision });
  assert.deepEqual(guest.ws.pop(), { t: "lighting", watch: 8, bits: 15, version: 0, master: false, operate: true });
  assert.equal(owner.ws.pop().master, true);
  const tap = { watch: 8, index: 1, version: 0, on: false };
  guest.x = 0;
  await command(island, guest, tap);
  assert.equal(guest.ws.pop().denied, true);
  guest.x = 2.8;
  guest.bedroom = null;
  await command(island, guest, tap);
  assert.equal(guest.ws.pop().denied, true);
  guest.bedroom = gate;
  await command(island, guest, tap);
  const update = { t: "lighting", index: 1, bits: 13, version: 1 };
  assert.deepEqual(owner.ws.pop(), { ...update, watch: 7 });
  assert.deepEqual(guest.ws.pop(), { ...update, watch: 8 });
  refresh(island, "HQ-99", true);
  assert.equal(guest.ws.length, 0);
  refresh(island, key, true);
  assert.deepEqual(guest.ws.pop(), { t: "lighting", watch: 8, reset: true, replacing: true });
  assert.equal(owner.lighting, null);
  await command(island, guest, { ...tap, version: 1, on: true });
  assert.equal(guest.ws.pop().denied, true);
  assert.deepEqual(await readLighting(db, 1, 0), { bits: 13, version: 1 });
});

const bedroomPage = () => {
  const page = createContext({});
  page.window = page;
  for (const name of ["math", "scene", "models", "daylight", "bedroom-design", "bedroom-lights",
    "bedroom-power", "bedroom-architecture"]) {
    const src = new URL(`../../src/js/${name}.js`, import.meta.url);
    runInContext(readFileSync(src, "utf8"), page, { filename: name });
  }
  return page.BL;
};
const aperture = { x: 0, y: 2, z: -4, angle: 0, width: 3.5, height: 2, flare: { edge: 6 } };

test("regression: stacked bedrooms keep the entry rocker, circuit and lights on the occupied floor", () => {
  const { bedroomPower: power, bedroomArchitecture: architecture, scene } = bedroomPage();
  const root = scene.createNode(), hq = { windows: [], solids: {} }, sent = [];
  power.connect(data => sent.push(JSON.parse(data)));
  const install = (key, floor, radius, degrees) => {
    const angle = degrees * Math.PI / 180, s = Math.sin(angle), c = -Math.cos(angle);
    const entry = floor < -13 ? 16.25 : 24.75;
    const room = { index: key, floor, ceiling: floor + 4.25, height: 4.25, radius, angle, x: radius * s, z: radius * c,
      width: 7.5, depth: 9, corridorWidth: 2.6, entrance: { x: entry * s, z: entry * c } };
    hq.windows.push({ ...aperture, kind: "room", roomIndex: key, angle, y: floor + 2,
      x: (radius + 4.3) * s, z: (radius + 4.3) * c, flare: { edge: radius + 6 } });
    return architecture.fromLayout(root, hq, { key, revision: key, room, layout: { architecture: {
      master: "near", lights: [{ kind: "wall", at: "entry", switch: "entry", color: "#ffb75f", brightness: 1 }]
    } } });
  };
  const lower = install("HQ-14", -12.5, 33, 24.81), upper = install("HQ-22", -7, 36.75, 23.04);
  const balcony = install("B1-3", -18, 28, 10.25), basement = install("B1-10", -23.5, 21, 14.25);
  const rocker = (site, x, z) => {
    const y = site.room.floor;
    assert.equal(architecture.nearest(hq, x, y + 1.1, z).power.row.key, site.power.row.key);
    power.step(hq, { x, y, z }, 0.1);
    const request = sent.pop();
    assert.equal(request.key, site.power.row.key);
    power.receive({ watch: request.watch, bits: 15, version: 0, master: true, operate: true });
    assert.equal(site.circuit.nearby(x, y + 1.1, z, 1.45)?.label, "LIGHT OFF");
  };
  // Each entry sample is 2.8 m left and 4 m toward the hall in its room's frame.
  rocker(upper, 15.39414, -29.04175);
  rocker(lower, 14.71028, -25.14851);
  rocker(balcony, 7.02596, -23.11873);
  rocker(basement, 6.89845, -15.78770);
  // Six metres toward the hall, the narrow corridor owns only its own width.
  for (const [site, below] of [[upper, lower], [balcony, basement]]) {
    const { floor, radius, angle } = site.room;
    const s = Math.sin(angle), c = Math.cos(angle), x = (radius - 6) * s, z = -(radius - 6) * c;
    assert.equal(architecture.nearest(hq, x, floor, z), site);
    assert.equal(architecture.nearest(hq, x + 2 * c, floor, z + 2 * s), below);
  }
  // Looking up near the rear wall puts the other floor's centre closer.
  for (const [site, above, x, z] of [[lower, upper, 12.98402, -34.75997], [basement, balcony, 3.43999, -24.92000]]) {
    assert.equal(architecture.nearest(hq, x, site.room.ceiling - 0.15, z), site);
    assert.equal(architecture.nearest(hq, x, site.room.ceiling, z), above);
  }
  // Outside the window the nearest room can still spend a slot on spill.
  const eye = { x: 5.9, y: -23.2, z: -23.4 };
  const exterior = architecture.nearest(hq, eye.x, eye.y, eye.z);
  assert.equal(exterior, basement);
  assert.equal(exterior.wanted(eye, 3), 3);
  assert.equal(exterior.wanted(eye, 2), 2);
});

test("regression: partition controls stay reachable above the seats and cannot be used through the wall", () => {
  const { bedroomLights, scene } = bedroomPage();
  const design = { partition: { material: "stone" }, master: "near", lights: [
    { kind: "wall", at: "entry", switch: "entry", color: "#ffb75f", brightness: 1 }
  ] };
  const root = scene.createNode(), controls = { bits: 15, can: () => true };
  for (const [radius, entrance, aisle] of [[33, 24.75, -3], [21, 16.25, -0.55]]) {
    const room = { width: 7.5, depth: 9, x: 0, z: 0, floor: 0, angle: Math.PI, radius, entrance: { x: 0, z: entrance } };
    const circuit = bedroomLights.create(root, room, design, controls);
    assert.equal(circuit.nearby(-0.83, 1.1, aisle, 1.45)?.label, "POWER OFF");
    assert.equal(circuit.nearby(0.83, 1.1, aisle, 1.45)?.label, "LIGHT OFF");
    assert.equal(circuit.nearby(-1.56, 1.1, aisle - 1.2, 1.45), null);
    assert.equal(circuit.nearby(-3.31, 1.1, 0, 1.45), null);
    circuit.dispose();
  }
});

test("regression: copying keeps the lamps steady and same-design restore accepts a silent version zero", () => {
  const { bedroomPower: power, bedroomArchitecture, scene } = bedroomPage();
  const sent = [], group = { accents: scene.createNode(), shelfAccent: scene.createNode() };
  const room = { floor: 0, x: 0, z: 0, width: 7.5, height: 4, depth: 9, angle: 0 };
  const hq = { windows: [{ ...aperture, kind: "room" }], solids: {} };
  const architecture = { master: "near", lights: [
    { kind: "wall", at: "entry", switch: "entry", color: "#ffb75f", brightness: 1 }
  ] };
  const row = { key: "HQ-12", revision: "unchanged", room, group, layout: { architecture },
    interiorActions: { cue: () => assert.fail("silent snapshot played a switch cue") } };
  const site = bedroomArchitecture.fromLayout(scene.createNode(), hq, row);
  const lights = () => [site.circuit.lit, group.accents.glow, group.shelfAccent.glow];
  power.connect(data => sent.push(JSON.parse(data)));
  const read = () => {
    power.step(hq, { x: 0, y: 2, z: 0 }, 0.1);
    return sent.pop().watch;
  };
  const first = read();
  power.receive({ watch: first, bits: 13, version: 4, master: true });
  power.receive({ watch: first, reset: true, replacing: false });
  assert.equal(site.power.can(0), false);
  power.receive({ watch: first, bits: 15, version: 5, index: 1 });
  assert.deepEqual(lights(), [0, 1, 1]);
  const copy = read();
  power.receive({ watch: copy, bits: 13, version: 4, master: true });
  assert.equal(site.power.can(0), true);
  power.receive({ watch: copy, reset: true, replacing: true });
  assert.equal(site.power.can(0), false);
  assert.deepEqual(lights(), [0, 0, 0]);
  const restored = read();
  power.receive({ watch: restored, bits: 15, version: 0, master: true });
  power.receive({ watch: copy, bits: 12, version: 5, index: 0 });
  assert.deepEqual(lights(), [1, 1, 1]);
  site.power.set(0, false);
  assert.deepEqual(sent.pop(), { t: "lighting", watch: restored, index: 0, on: false, version: 0 });
  site.dispose();
});

test("regression: a live window cannot leak daylight or hearth glow while its cover snapshot is pending", () => {
  const { scene, daylight, bedroomArchitecture } = bedroomPage();
  const root = scene.createNode(), room = { x: 0, z: 0 };
  const hq = { windows: [{ ...aperture, kind: "room" }], solids: {} };
  const row = { room, revision: "live", layout: { architecture: { window: { material: "stained", cover: "curtains" } } } };
  const sample = (site, hour) => {
    const opts = daylight.sample(hour, { light: {}, moon: {}, sunDirection: {}, clear: [], sky: [], sun: [],
      ground: [], horizon: [], zenith: [], starMatrix: [], lights: [], lightCount: 0 });
    const count = site.wanted(aperture, 2);
    site.light(opts);
    assert.equal(opts.lightCount, count);
    assert(opts.lights.every(Number.isFinite));
    return opts.lights;
  };
  const first = bedroomArchitecture.fromLayout(root, hq, row);
  first.firelight(1);
  first.pose(1);
  assert.deepEqual(sample(first, 12), []);
  first.cover(0);
  const noon = sample(first, 12);
  assert.equal(noon.length, 16);
  first.dispose();
  const restored = bedroomArchitecture.fromLayout(root, hq, row);
  restored.firelight(1);
  assert.deepEqual(sample(restored, 12), []);
  restored.cover(0);
  restored.pose(1);
  assert.deepEqual(sample(restored, 12), noon);
  const night = sample(restored, 22);
  assert(night[4] > noon[4] && night[12] < noon[12]);
  restored.firelight(0);
  assert.deepEqual(sample(restored, 22), night.slice(8));
  restored.cover(1);
  assert.deepEqual(sample(restored, 12), []);
  restored.dispose();
  assert.equal(root.children.length, 0);
});

test("regression: a waiting player at the second threshold cannot start it before the first closes", () => {
  const { targets, INNER, OUTER } = globalThis.BL.bedroomDesign;
  for (const first of [INNER, OUTER]) {
    const second = first === INNER ? OUTER : INNER;
    assert.equal(targets(true, false, second, first, second, false), 0);
    assert.equal(targets(true, false, second, 0, second, false), second);
    assert.equal(targets(true, false, second, first, first | second, false), first);
    assert.equal(targets(true, true, second, first, first, false), INNER | OUTER);
    assert.equal(targets(true, false, 0, first | second, first | second, false), INNER | OUTER);
  }
});
