// The real room publication and parser with local sockets on both sides of the room.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { bedroomFrame, publishRoom } from "../src/main-room.js";
import { handleCharacterRepos } from "../src/character-repos.js";
import { BedroomLaptop, laptopEnabled, VIDEO, AUDIO } from "../src/protocol.js";
import { parseLaptop } from "../src/bedroom-laptop.js";

test("rule: only the approved HQ 2 study can host in production, with separate picture and nearby sound limits", async t => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  const key = "10.915214,-7,20.528532", id = 95375789;
  const env = { DB, ENVIRONMENT: "production", PERSONAL_BEDROOMS: "1", CHARACTER_REPOS: "1", BEDROOM_HQ2_MEDIA: "1" };
  const url = new URL("https://oogabooga.land/api/characters/published?rooms=1");
  const list = async config => (await (await handleCharacterRepos(new Request(url), config, url)).json()).rooms;
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(${id},'One',1,1),(2,'Two',1,1);
    INSERT INTO character_repos(player_id,repo_id,checked_at) VALUES(${id},101,1),(2,102,1)`);
  const layout = { format: 1, room: key, palette: "cedar", lighting: "amber", furniture: "writing-desk",
    art: "none", rug: "diamond", shelf: ["none", "none", "none"], welcome: "Home", study: true };
  await DB.batch(publishRoom(DB, id, 101, layout));
  await DB.batch(publishRoom(DB, 2, 102, { ...layout, room: "HQ-22" }));
  assert.ok(laptopEnabled(env));
  const rooms = await list(env);
  assert.deepEqual(rooms.filter(row => row.screenShare).map(row => row.key), [key]);
  assert.ok(rooms.every(row => !row.laptop), "the local editor default must never follow a production grant");
  for (const config of [{ ...env, ENVIRONMENT: "staging" }, { ...env, BEDROOM_HQ2_MEDIA: "0" }]) {
    assert.equal(laptopEnabled(config), false);
    assert.ok((await list(config)).every(row => !row.laptop && !row.screenShare));
  }
  const f = bedroomFrame(key), gate = { ...f, key, owner: id, door: 22, audible: 1 };
  const players = new Map(), sent = [];
  const laptop = new BedroomLaptop({ env, players, bedrooms: { rooms: new Map([[key, gate]]) },
    send: (ws, msg) => sent.push({ ws, msg }) });
  t.after(() => laptop.stop());
  const join = (n, inside) => {
    const distance = inside ? f.radius : gate.door - 2;
    const p = { id: n, ws: n, body: "One", bedroom: inside ? gate : null, zone: f.zone, inHub: true,
      bedroomPose: true, x: f.sin * distance, z: -f.cos * distance, y: f.floor };
    players.set(n, p);
    laptop.command(p, { op: "watch", key });
    return p;
  };
  const owner = join(id, true);
  // These two joined the island first but arrive at the room last.
  const lateViewer = join(14, true), lateListener = join(19, false);
  lateViewer.inHub = lateListener.inHub = false;
  for (let n = 10; n < 19; n++) if (n !== 14) join(n, n < 15);
  await laptop.command(owner, { op: "youtube", key, id: "abcdefghijk", start: 0 });
  assert.equal(laptop.source, null);
  await laptop.command(owner, { op: "project", key, on: true });
  assert.ok(laptop.source.projecting);
  await laptop.command(owner, { op: "tab", key, audio: true });
  lateViewer.inHub = lateListener.inHub = true;
  laptop.sync();
  assert.equal(laptop.source.viewers, 4);
  assert.equal(laptop.source.listeners, 4);
  assert.deepEqual(sent.filter(s => s.msg.waiting).map(s => s.ws), [14]);
  assert.equal(sent.find(s => s.msg.waiting).msg.media, undefined);
  const sound = new ArrayBuffer(16388), picture = new ArrayBuffer(128);
  sent.length = 0;
  laptop.frame(owner, picture, VIDEO);
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.filter(s => s.msg === picture).map(s => s.ws), [10, 11, 12, 13]);
  assert.deepEqual(sent.filter(s => s.msg === sound).map(s => s.ws), [10, 11, 12, 13, 15, 16, 17, 18]);
  players.get(15).inHub = false;
  laptop.sync();
  assert.equal(lateListener.laptopLevel, 1);
  assert.equal(lateViewer.laptopLevel, 0);
  assert.equal(laptop.source.listeners, 4);
  gate.audible = 0;
  players.get(10).bedroom = null;
  sent.length = 0;
  laptop.nextSound = 0;
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.map(s => s.ws), [11, 12, 13]);
  laptop.sync();
  assert.equal(players.get(14).laptopLevel, 2);
  assert.equal(players.get(14).laptopWaiting, false);
  assert.equal(laptop.source.listeners, 0);
  // The screen stays in HQ 2 when the host goes down the stairs. A zone
  // message precedes the first accepted pose on the new floor.
  const source = laptop.source, basement = bedroomFrame("B1-10");
  Object.assign(owner, { bedroom: null, x: 0, z: 0 });
  laptop.sync();
  assert.equal(laptop.source, source);
  const zone = name => {
    owner.zone = name;
    owner.bedroomPose = false;
    laptop.zone(owner);
    laptop.sync();
  };
  for (const name of ["hq-basement", "hq"]) {
    zone(name);
    assert.equal(laptop.source, source);
    sent.length = 0;
    laptop.nextPicture = 0;
    laptop.frame(owner, picture, VIDEO);
    assert.equal(sent.length, 0, "no delivery before the new pose");
    owner.y = name === "hq" ? f.floor : basement.floor;
    owner.bedroomPose = true;
    laptop.sync();
    assert.equal(laptop.source, source);
    assert.equal(source.projecting, true);
    laptop.frame(owner, picture, VIDEO);
    assert.deepEqual(sent.filter(s => s.msg === picture).map(s => s.ws), [14, 11, 12, 13]);
  }
  for (const exit of ["outside", "disc", "rainforest"]) {
    zone(exit);
    assert.equal(laptop.source, null);
    assert.equal(players.get(11).laptopLevel, 0);
    owner.laptopStartAt = 0;
    await laptop.command(owner, { op: "tab", key, audio: true });
    assert.equal(laptop.source, null);
    zone("hq-basement");
    await laptop.command(owner, { op: "tab", key, audio: true });
    assert.equal(laptop.source, null);
    owner.y = basement.floor;
    owner.bedroomPose = true;
    await laptop.command(owner, { op: "tab", key, audio: true });
    assert.equal(laptop.source.host, owner);
  }
  // A quick return cannot revive a start awaiting the publication read.
  laptop.stop();
  owner.laptopStartAt = 0;
  const pending = laptop.command(owner, { op: "tab", key, audio: true });
  zone("outside");
  zone("hq");
  owner.bedroomPose = true;
  owner.y = f.floor;
  await pending;
  assert.equal(laptop.source, null);
  await DB.batch(publishRoom(DB, id, 101, { ...layout, study: false }));
  assert.ok((await list(env)).every(row => !row.laptop && !row.screenShare));
  owner.laptopStartAt = 0;
  await laptop.command(owner, { op: "tab", key, audio: true });
  assert.equal(laptop.source, null);
  const local = { ...env, ENVIRONMENT: "local", BEDROOM_EDITOR: "1", SITE_ORIGIN: "http://localhost:8787",
    BEDROOM_LAPTOP_OWNER: String(id) };
  await DB.batch(publishRoom(DB, id, 101, { ...layout, furniture: "console", study: false }));
  const preview = (await list(local)).find(row => row.key === key);
  assert.equal(preview.layout.furniture, "console");
  assert.ok(preview.laptop && !preview.screenShare, "saved desk slots retain the local pilot default");
  assert.ok((await list(env)).every(row => !row.laptop && !row.screenShare));
  DB.raw.exec("UPDATE main_room_claims SET room_key='HQ-23' WHERE repo_id=101");
  await DB.batch(publishRoom(DB, id, 101, { ...layout, room: "HQ-23" }));
  assert.ok((await list(env)).every(row => !row.laptop && !row.screenShare));
});

test("contract: a guest cannot publish and each opening carries only nearby audio on its side", async t => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'One',1,1);
    INSERT INTO character_repos(player_id,repo_id,checked_at) VALUES(1,101,1)`);
  const key = "HQ-22", angle = 23.04 * Math.PI / 180;
  await DB.batch(publishRoom(DB, 1, 101, { format: 1, room: key, palette: "cedar", lighting: "amber",
    furniture: "writing-desk", art: "none", rug: "none", shelf: ["none", "none", "none"], welcome: "Home" }));
  const gate = { key, owner: 1, zone: "hq", floor: -7, door: 25.12, radius: 36.75, back: 41.05, window: true,
    sin: Math.sin(angle), cos: Math.cos(angle), audible: 1 };
  const player = (id, distance, bedroom) => ({ id, bedroom, zone: "hq", body: "One", login: "One", ws: id,
    x: gate.sin * distance, z: -gate.cos * distance, y: -7, inHub: true, bedroomPose: true });
  const owner = player(1, gate.radius, gate), guest = player(2, gate.radius, gate), hall = player(3, 24, null);
  const outside = distance => ({ ...player(4, gate.back + distance, null), zone: "outside", bedroomPose: false, outsidePose: true });
  const rider = outside(3);
  const players = new Map([[1, owner], [2, guest], [3, hall], [4, rider]]), sent = [];
  const laptop = new BedroomLaptop({ players, env: { DB, BEDROOM_EDITOR: "1", ENVIRONMENT: "local",
    SITE_ORIGIN: "http://localhost:8787", BEDROOM_LAPTOP_OWNER: "1" },
    bedrooms: { rooms: new Map([[key, gate]]) }, send: (ws, msg) => sent.push({ ws, msg }) });
  t.after(() => laptop.stop());
  const command = (p, op, args) => laptop.command(p, parseLaptop({ key, op, ...args }));
  for (const p of players.values()) command(p, "watch");
  assert.deepEqual(sent.filter(row => row.msg.owner).map(row => row.ws), [1]);
  assert.equal(parseLaptop({ key, op: "youtube", id: "https://example.com", start: 0 }), null);
  assert.equal(parseLaptop({ key, op: "project", on: 1 }), null);
  await command(guest, "project", { on: true });
  await command(guest, "tab", { audio: true });
  assert.equal(laptop.source, null);
  await command(owner, "project", { on: true });
  assert.ok(sent.some(row => row.ws === 2 && row.msg.projecting && !row.msg.media));
  await command(owner, "tab", { audio: true });
  const start = laptop.source.at;
  command(guest, "project", { on: false });
  assert.equal(laptop.source.projecting, true);
  sent.length = 0;
  owner.laptopProjectAt = 0;
  command(owner, "project", { on: false });
  for (const id of [1, 2, 3]) assert.ok(sent.some(row => row.ws === id && row.msg.projecting === false &&
    row.msg.media.op === "tab" && row.msg.at === start));
  command(guest, "stop");
  const picture = new ArrayBuffer(240), sound = new ArrayBuffer(16388);
  sent.length = 0;
  // The host visits the shared tab to scrub while its watch stays current.
  owner.inHub = false;
  laptop.sync();
  assert.equal(laptop.source.at, start);
  laptop.frame(guest, picture, VIDEO);
  laptop.frame(owner, picture, VIDEO);
  assert.deepEqual(sent.map(row => row.ws), [2]);
  sent.length = 0;
  laptop.frame(owner, new ArrayBuffer(4100), AUDIO);
  assert.equal(sent.length, 0, "a legacy mono packet never reaches stereo listeners");
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.map(row => row.ws), [2, 3]);
  gate.audible = 0;
  laptop.sync();
  assert.ok(sent.some(row => row.ws === 3 && row.msg.level === 0 && !row.msg.media));
  Object.assign(hall, player(3, gate.door + 1, gate));
  laptop.sync();
  assert.equal(hall.laptopLevel, 1);
  Object.assign(hall, player(3, 24, null));
  gate.audible = 2;
  laptop.sync();
  assert.equal(hall.laptopLevel, 0);
  assert.ok(sent.some(row => row.ws === 4 && row.msg.level === 1));
  sent.length = 0;
  laptop.nextSound = laptop.nextPicture = 0;
  laptop.frame(owner, picture, VIDEO);
  assert.deepEqual(sent.map(row => row.ws), [2]);
  sent.length = 0;
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.map(row => row.ws), [2, 4]);
  // Packet checks must revoke the route even before the subscription tick.
  for (const change of [{ outsidePose: false }, { y: -12.5 }, outside(8.1), { bedroom: {} }]) {
    Object.assign(rider, outside(3), change);
    sent.length = 0;
    laptop.nextSound = 0;
    laptop.frame(owner, sound, AUDIO);
    assert.deepEqual(sent.map(row => row.ws), [2]);
  }
  Object.assign(rider, outside(3));
  gate.audible = 0;
  sent.length = 0;
  laptop.nextSound = 0;
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.map(row => row.ws), [2]);
  laptop.sync();
  assert.ok(sent.some(row => row.ws === 4 && row.msg.level === 0 && !row.msg.media));
  // Just inside the room boundary, the inner door still separates a
  // listener from the picture. Check packets before the next sync too.
  gate.inner = gate.radius - 4.02;
  Object.assign(guest, player(2, gate.inner - .2, gate));
  sent.length = 0;
  laptop.nextSound = laptop.nextPicture = 0;
  laptop.frame(owner, picture, VIDEO);
  laptop.frame(owner, sound, AUDIO);
  assert.equal(sent.length, 0);
  laptop.sync();
  assert.equal(guest.laptopLevel, 0);
  gate.audible = 4;
  laptop.sync();
  assert.equal(guest.laptopLevel, 1);
  sent.length = 0;
  laptop.nextSound = laptop.nextPicture = 0;
  laptop.frame(owner, picture, VIDEO);
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent, [{ ws: guest.ws, msg: sound }]);
  Object.assign(guest, player(2, gate.radius, gate));
  laptop.sync();
  assert.equal(guest.laptopLevel, 2);
  // Either bunk, even at another door, cuts off packets before the next sync, and
  // the host receives the same revocation that releases the capture.
  owner.inHub = true;
  for (const seat of [{ key, i: 20 }, { key, i: 21 }, { key: "HQ-12", i: 20 }, null]) {
    owner.interior = seat;
    owner.r = seat ? 0 : [34, 2, 0, 0, 0, 0]; // A vacant bunk has no interior controller.
    sent.length = 0;
    laptop.nextSound = laptop.nextPicture = 0;
    laptop.frame(owner, picture, VIDEO);
    laptop.frame(owner, sound, AUDIO);
    assert.equal(sent.length, 0);
    laptop.sync();
    assert.equal(laptop.source, null);
    assert.ok(sent.some(row => row.ws === owner.ws && !row.msg.owner && !row.msg.media));
    assert.ok(sent.some(row => row.ws === guest.ws && row.msg.level === 0 && !row.msg.media));
    owner.laptopStartAt = 0;
    await command(owner, "tab", { audio: true });
    assert.equal(laptop.source, null);
    owner.interior = null;
    owner.r = 0;
    await command(owner, "tab", { audio: true });
    assert.equal(laptop.source.host, owner);
  }
  sent.length = 0;
  owner.bedroom = null;
  laptop.sync();
  assert.equal(laptop.source, null);
  assert.ok(sent.some(row => row.ws === 2 && row.msg.level === 0 && !row.msg.media));
});
