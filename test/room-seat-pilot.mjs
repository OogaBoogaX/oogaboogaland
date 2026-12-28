// Contract: two real page sessions compete for one low chair at rotated
// doors. Only the transport and the admitted roster are local stand-ins.
import assert from "node:assert/strict";
import { launch, dispose } from "./browser.mjs";
import { memoryD1 } from "../worker/test/cloudflare-host.mjs";
import { bedroomFrame, publishRoom } from "../worker/src/main-room.js";
import { publication, ownerLayouts, editLayout } from "../worker/src/bedroom-layouts.js";
import { commit } from "../worker/src/bedroom-moves.js";
import { parseClientMessage, interiors } from "../worker/src/protocol.js";
import "../src/js/contributor-identities.js";

const { handleCharacterRepos } = await import("../worker/src/character-repos.js");
const encode = array => Buffer.from(array.buffer).toString("base64");
const lowChair = JSON.stringify({
  format: "obl-interior-1", name: "Bench", frame: { width: 7.5, height: 4.25, depth: 9 }, pictures: [],
  geometries: [{ verts: encode(new Float32Array([-.3,0,-.3, -.3,0,.3, .3,0,.3, .3,0,-.3])),
    index: encode(new Uint32Array([0,1,2,3])), sizes: "BA==", colors: "AAAA", emissive: encode(new Float64Array([-1])) }],
  nodes: [{ name: "bench", geometry: 0, place: "room", position: [-2,.35,0],
    rotation: [0,0,0], scale: [1,1,1], day: 1, night: .5 }],
  interactions: [{ kind: "seat", id: "bench", at: [-2,.35,0], yaw: Math.PI / 2 }]
});
const install = async (row, response, id) => {
  const B = __ooga, hq = B.headquarters, crew = B.crew, player = crew.player;
  const room = hq.roomSigns.find(sign => sign.room.roomKey === row.key).room;
  const site = { ...row, room }, saved = window.fetch;
  window.fetch = async (url, opts) => url === "/api/characters/published?rooms=1&interior=" + row.revision
    ? Response.json(response) : saved(url, opts);
  try {
    site.group = await BL.roomArt.load(site, new AbortController().signal, () => true, false, hq.solids.walkable);
  } finally { window.fetch = saved; }
  const group = site.group, visit = group.artActions, yaw = group.rotation.y;
  group.visible = true;
  // Keep the standing exit clear of the other visitor after relaying both bodies.
  const side = id === 2 ? -.7 : .7;
  B.pilot.navigate({ position: { x: room.x - Math.cos(yaw) + side * Math.sin(yaw),
    y: room.floor, z: room.z + Math.sin(yaw) + side * Math.cos(yaw) },
    yaw, pitch: .2, dist: 4 });
  if (id === 2 && !player.legForm) crew.signature();
  B.advance(1, 1 / 30);

  // Relay the actual poses and requests to the in-memory island. Keep
  // the offline page disconnected between operations.
  const state = BL.net.state, sent = [], send = BL.net.sendPose, interior = BL.net.interior;
  // Standing hides the jointed lower legs and draws a single standing
  // mesh. Compare visibility and the joint angles that reach the screen.
  const posture = cave => {
    const p = cave.parts;
    const leg = (thigh, shin, foot) => [thigh.rotation.x, shin?.visible ? [shin.rotation.x, foot.rotation.x] : null];
    return [cave.root.position.y, leg(p.legL, p.shinL, p.footL), leg(p.legR, p.shinR, p.footR)];
  };
  const step = (action, frames, peer) => {
    const self = state.selfId, enabled = state.interiors;
    let pose;
    state.selfId = id;
    state.interiors = true;
    BL.net.sendPose = (x, y, z, yaw, g, jet, weapon, visual) => {
      pose = { x, y, z, yaw, jet, weapon, visual: Array.from(visual), signature: visual.signature };
    };
    BL.net.interior = m => sent.push(m);
    try {
      for (const frame of frames) BL.bedroomUse.receive(frame);
      const p = player.root.position;
      const prompt = () => visit.nearby(p.x, p.y - player.baseY, p.z, 1.5);
      if (action === "stand" && !crew.standPlayer()) throw new Error("No standing exit");
      if (action === "sit" && !prompt()?.use(crew)) throw new Error(row.key + " seat unavailable for " + id + " at " + JSON.stringify(p));
      if (action === "remove") {
        visit.dispose();
        delete window.chairStep;
      } else visit.sync(.1);
      if (peer) BL.net.remotes.set(peer.id, peer);
      B.advance(.2, 1 / 30);
      let observed;
      if (peer) {
        // Mirror updateDen after the remote pool has applied the relayed pose.
        visit.sync(0);
        const remote = BL.remotePlayers.body(peer.id);
        if (!remote?.root.visible) throw new Error("Missing remote visitor");
        observed = posture(remote);
      }
      return { body: player.traits.name, local: posture(player), observed, sent: sent.splice(0), pose, zone: state.zone, seated: !!player.camp.seat?.personalChair,
        offered: prompt()?.label === "SIT", extended: !!player.legForm };
    } finally {
      if (action === "leaveSeat") {
        BL.net.remotes.delete(peer.id);
        B.advance(.1, 1 / 30);
      }
      state.selfId = self;
      state.interiors = enabled;
      BL.net.sendPose = send;
      BL.net.interior = interior;
    }
  };
  window.chairStep = step;
  return step("enter", []);
};

const rehearse = async (pages, key, DB) => {
  const env = { DB, ENVIRONMENT: "local", SITE_ORIGIN: "http://localhost:8787", CHARACTER_REPOS: "1",
    BEDROOM_ACCESS: "1", BEDROOM_EDITOR: "1", BEDROOM_INTERIORS: "1", BEDROOM_PRIVACY: "1", PERSONAL_ROOM_ART: "1" };
  const get = query => {
    const url = new URL("/api/characters/published?rooms=1&revisions=1" + query, env.SITE_ORIGIN);
    return handleCharacterRepos(new Request(url), env, url);
  };
  const originalOwner = ({ "0,-7,23.25":289396684, "-3.434562,-12.5,17.669289":85768073,
    "10.065472,-12.5,14.922676":185141343 })[key];
  const owner = originalOwner || 1;
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(${owner},'Owner',1,1),(2,'First',1,1),(3,'Second',1,1);
    INSERT INTO character_repos(player_id,repo_id,checked_at) VALUES(${owner},101,1)
    ON CONFLICT(player_id) DO UPDATE SET repo_id=101,checked_at=1`);
  const home = { format: 1, room: key };
  await DB.batch(publishRoom(DB, owner, 101, home));
  const library = () => ownerLayouts(DB, owner, true);
  const version = async () => (await library()).version;
  if (originalOwner) {
    const choice = (await library()).slots.findIndex(slot => slot.base.builtIn);
    assert.ok(choice >= 0, key + " preserved original");
    assert.ok(await editLayout(DB, owner, { version: await version(), room: key, action: "select", index: choice }));
  } else assert.ok(await editLayout(DB, owner, { version: await version(), room: key, action: "duplicate", index: 0, name: "Spare" }));
  const art = JSON.stringify(globalThis.BL.roomData.publication(lowChair));
  const base = { format: 1, room: null, interior: await globalThis.BL.roomData.digest(art) };
  await DB.batch(await publication(DB, owner, 101, key, home, null,
    [{ name: "Bench", repository: "Bench", base, art, placements: {} }]));
  assert.ok(await editLayout(DB, owner, { version: await version(), room: key, action: "select", index: 2 }, false, true));
  const row = (await (await get("")).json()).rooms.find(r => r.key === key);
  const url = "&interior=" + row.revision, response = await (await get(url)).json();
  assert.equal(response.art, art);

  const door = { key, owner, guests: new Set() }, frame = bedroomFrame(key);
  const players = pages.map((page, i) => ({ page, id: i + 2, bedroom: door, ws: { readyState: 1, frames: [] },
    inHub: true, visible: true, body: "ooga", bedroomPose: true, zone: frame.zone }));
  const island = { env, players: new Map(players.map(p => [p.id, p])), bedrooms: { rooms: new Map([[key, door]]) },
    saveAttachment() {}, send(ws, packet) { ws.frames.push(packet); } };
  // Deliver both pages' previous snapshots before processing either tap.
  const exchange = async (action, visitors = players, peer = null) => {
    const replies = await Promise.all(visitors.map(p => {
      const args = action === "enter" ? [row, response, p.id] : [action, p.ws.frames.splice(0), peer];
      return p.page.evaluate((action === "enter" ? "(" + install + ")" : "chairStep") +
        "(" + args.map(v => JSON.stringify(v)).join(",") + ")");
    }));
    await Promise.all(replies.map(async (r, i) => {
      const p = visitors[i];
      assert.equal(r.zone, frame.zone, key);
      assert.ok(r.pose.y >= frame.floor, key + " sent a below-floor pose");
      Object.assign(p, r.pose);
      interiors.pose(island, p);
      for (const msg of r.sent) await interiors.command(island, p, parseClientMessage(JSON.stringify(msg)));
    }));
    return replies;
  };
  const compare = async (sender, viewer, seated) => {
    const [r] = await exchange("read", [sender]);
    assert.equal(r.seated, seated);
    const [view] = await exchange(seated ? "watch" : "leaveSeat", [viewer], { ...r.pose, id: sender.id, login: r.body, display: r.body,
      body: r.body, zone: r.zone, poseZone: r.zone, visualBody: true });
    assert.deepEqual(view.observed, r.local, key + " " + r.body + (seated ? " sitting" : " standing"));
  };
  assert.ok((await exchange("enter"))[0].extended);
  assert.ok((await exchange("read")).every(r => r.offered));
  await exchange("sit");
  const replies = await exchange("read");
  assert.equal(replies.filter(r => r.seated).length, 1);
  const winner = replies.findIndex(r => r.seated), holder = players[winner], other = players[1 - winner];
  assert.equal(holder.interior.i, 16);
  assert.equal((await exchange("read", [other]))[0].offered, false);
  if (!originalOwner) {
    assert.ok(await commit(island, owner, { version: await version(), room: key, action: "layout", operation: "delete", index: 1 }));
    await exchange("read");
    assert.ok((await exchange("read"))[winner].seated);
    assert.equal(holder.interior.slot, 1);
  } else {
    assert.equal((await library()).slots[1].base.builtIn !== undefined, true);
    assert.equal(holder.interior.slot, 2);
  }
  await compare(holder, other, true);
  await exchange("stand", [holder]);
  assert.ok(!holder.interior);
  await compare(holder, other, false);
  await exchange("sit", [other]);
  assert.ok((await exchange("read", [other]))[0].seated);
  assert.equal(other.interior.i, 16);
  await compare(other, holder, true);
  await DB.batch(await publication(DB, owner, 101, key, home, null));
  interiors.refreshLayout(island, key);
  assert.ok((await exchange("read")).every(r => !r.seated));
  await compare(other, holder, false);
  assert.equal((await get(url)).status, 404);
  await exchange("remove");
  assert.ok(players.every(p => !p.interior));
  console.log(key, "passed");
};

const pages = [];
try {
  for (const handle of ["w-s-bitcoin", "portlandhodl"]) {
    const page = await launch({ w: 1280, h: 860 });
    pages.push(page);
    if (pages.length === 2) {
      await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 640, deviceScaleFactor: 2, mobile: true });
      await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    }
    const url = new URL("../oogaboogaland.html", import.meta.url);
    url.search = "debug=1&net=0&solo=1&welcome=0&scene=hub&hour=12&day=80&pos=0&character=" + handle;
    await page.open(url.href);
    const start = Date.now();
    while (!await page.evaluate("!!(window.__ooga?.renderedFrames && __ooga.crew?.player && __ooga.headquarters?.solids)")) {
      if (Date.now() - start > 60000) throw new Error("Build the island before rehearsing chairs");
      await page.sleep(100);
    }
  }
  for (const key of ["HQ-13", "B1-10", "0,-7,23.25", "-3.434562,-12.5,17.669289", "10.065472,-12.5,14.922676"]) {
    const DB = memoryD1(new URL("../worker/migrations/", import.meta.url));
    try { await rehearse(pages, key, DB); }
    finally { DB.raw.close(); }
  }
  for (const page of pages) assert.deepEqual(page.logs, []);
} finally {
  for (const page of pages) page.close();
  await dispose();
}
