// The real room publication and parser with local sockets on both sides of the room.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { publishRoom } from "../src/main-room.js";
import { BedroomLaptop, parseLaptop, VIDEO, AUDIO } from "../src/bedroom-laptop.js";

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
  // Either owner bunk cuts off packets even before the next sync, and
  // the host receives the same revocation that releases the capture.
  owner.inHub = true;
  for (const i of [20, 21]) {
    owner.interior = { key, i };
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
    await command(owner, "tab", { audio: true });
    assert.equal(laptop.source.host, owner);
  }
  sent.length = 0;
  owner.bedroom = null;
  laptop.sync();
  assert.equal(laptop.source, null);
  assert.ok(sent.some(row => row.ws === 2 && row.msg.level === 0 && !row.msg.media));
});
