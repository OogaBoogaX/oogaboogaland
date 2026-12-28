// Contract: the actual room feed puts all former fixed doors through the
// same client viewer, ownership, editor selection and fallback. No hosted
// service or third-party assets are used in this rehearsal.
import assert from "node:assert/strict";
import { launch, dispose } from "./browser.mjs";
import { memoryD1 } from "../worker/test/cloudflare-host.mjs";
import { publishRoom, roomKeys, changeRoom } from "../worker/src/main-room.js";
import { publication, ownerLayouts, editLayout } from "../worker/src/bedroom-layouts.js";
import "../src/js/contributor-identities.js";
const { handleCharacterRepos } = await import("../worker/src/character-repos.js");
const DB = memoryD1(new URL("../worker/migrations/", import.meta.url));
const env = { DB, ENVIRONMENT: "local", SITE_ORIGIN: "http://localhost:8787", CHARACTER_REPOS: "1",
  BEDROOM_ACCESS: "1", BEDROOM_EDITOR: "1", BEDROOM_INTERIORS: "1", BEDROOM_PRIVACY: "1", PERSONAL_ROOM_ART: "1" };
const id = 289396684, key = "0,-7,23.25", owner = "MrHodlX";
const feed = async suffix => {
  const url = new URL("/api/characters/published?rooms=1&revisions=1" + (suffix || ""), env.SITE_ORIGIN);
  const response = await handleCharacterRepos(new Request(url), env, url);
  assert.equal(response.status,200);
  return response.json();
};
const raw = array => Buffer.from(array.buffer).toString("base64");
const art = JSON.stringify(globalThis.BL.roomData.publication(JSON.stringify({
  format: "obl-interior-1", name: "Quiet cabin", frame: { width: 7.5, height: 4.25, depth: 9 }, pictures: [],
  geometries: [{ verts: raw(new Float32Array([-.3,0,-.3,-.3,0,.3,.3,0,.3,.3,0,-.3])),
    index: raw(new Uint32Array([0,1,2,3])), sizes:"BA==", colors:"AAAA", emissive:raw(new Float64Array([-1])) }],
  nodes: [{ name:"bench", geometry:0, place:"room", position:[-2,.35,0], rotation:[0,0,0], scale:[1,1,1], day:1, night:.5 }],
  interactions:[{kind:"seat",id:"bench",at:[-2,.35,0],yaw:Math.PI/2}]
})));
let page;
try {
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(${id},'${owner}',1,1);
    UPDATE character_repos SET repo_id=101,checked_at=1 WHERE player_id=${id};`);
  const home = {format:1,room:key};
  await DB.batch(publishRoom(DB,id,101,home));
  const version = async () => (await ownerLayouts(DB,id,true)).version;
  const choose = async index => editLayout(DB,id,{version:await version(),room:key,action:"select",index},false,true);
  assert.ok(await choose(1));
  const original = await feed();
  assert.equal(original.unifiedBedrooms,true);
  assert.equal(original.rooms.find(r=>r.key===key).builtIn,"bedroom");
  // Old fixtures have the two other reservations pending; the server must
  // not offer their doors to users who have not yet inherited them.
  assert.equal(original.keys.includes("-3.434562,-12.5,17.669289"),false);
  page = await launch({w:1280,h:860});
  const url = new URL("../oogaboogaland.html",import.meta.url);
  url.search = "debug=1&net=0&solo=1&welcome=0&scene=hub&hour=12&day=80&pos=0&character=MrHodlX";
  await page.open(url.href);
  const start = Date.now();
  while (!await page.evaluate("!!(window.__ooga?.renderedFrames && __ooga.crew?.player && __ooga.headquarters?.mainRooms)")) {
    if (Date.now()-start>60000) throw new Error("Hub startup timeout");
    await page.sleep(100);
  }
  const apply = async (f, lib, selectedArt) => page.evaluate(`(async () => {
    const B=__ooga,H=B.headquarters,M=H.mainRooms,n=BL.net.state;
    const incoming=${JSON.stringify(f)}, library=${JSON.stringify(lib)}, payload=${JSON.stringify(selectedArt)};
    const owner=${JSON.stringify(owner)}, key=${JSON.stringify(key)}, before=window.fetch;
    n.me={id:${id},login:owner}; n.characterRepos=true;
    window.fetch=async(path,opts)=> path==="/api/characters/published?rooms=1&unified=1" ? Response.json(incoming)
      : path.startsWith("/api/characters/repo/room") ? Response.json({custom:true,home:key,offers:[],library})
      : path.startsWith("/api/characters/published?rooms=1&interior=") ? Response.json(payload) : before(path,opts);
    try {
      await M.refresh(true);
      const door=H.roomSigns.find(s=>s.room.roomKey===key), bed=H.bedsById[5], site=M.sites.get(door.room);
      const who=B.crew.list.find(c=>BL.characters.ownerOf(c.traits.name).toLowerCase()===owner.toLowerCase()), guest=B.crew.list.find(c=>c!==who) || {homeBed:null};
      if (!who) throw new Error("Fixture owner Ooga not loaded: " + B.crew.list.map(c=>c.traits.name).join(","));
      return {unified:M.unifiedBedrooms,site:site?.owner,builtIn:site?.builtIn||null,interior:site?.layout?.interior||null,
        builtRoom:H.denSites.find(s=>s.kind==="bedroom").room?.roomKey||null,
        home:who?.homeBed===bed,ownerSleep:B.crew.mayUseBed(bed,who),guestSleep:B.crew.mayUseBed(bed,guest),
        signs:H.hangingSigns.length,bed:bed.room.roomKey,plate:door.node.visible};
    } finally { window.fetch=before; }
  })()`);
  const first = await apply(original, await ownerLayouts(DB,id,true), null);
  assert.equal(first.site,owner);
  assert.equal(first.builtRoom,key);
  assert.equal(first.bed,key);
  assert.equal(first.ownerSleep,true);
  assert.equal(first.guestSleep,false);
  assert.equal(first.signs,roomKeys.length);
  const base={format:1,room:null,interior:await globalThis.BL.roomData.digest(art)};
  await DB.batch(await publication(DB,id,101,key,home,null,[{name:"Cabin",repository:"Cabin",base,art,placements:{}}]));
  assert.equal((await ownerLayouts(DB,id,true)).active,1);
  assert.ok(await choose(2));
  const custom=await feed(), selected=custom.rooms.find(r=>r.key===key);
  assert.equal(selected.builtIn,undefined);
  const second=await apply(custom,await ownerLayouts(DB,id,true),await feed("&interior="+selected.revision));
  assert.equal(second.builtRoom,null);
  assert.equal(second.interior,base.interior);
  assert.equal(second.ownerSleep,true);
  assert.equal(second.guestSleep,false);
  assert.ok(await choose(1));
  const restored=(await apply(await feed(),await ownerLayouts(DB,id,true),null));
  assert.equal(restored.builtRoom,key);
  assert.equal(restored.interior,null);
  assert.equal(restored.home,true);
  assert.ok(await changeRoom(env,id,{action:"move",source:key,room:"HQ-13"},false));
  const moved=await feed();
  assert.equal(moved.rooms.find(r=>r.owner===owner).key,"HQ-13");
  assert.ok(moved.vacant.includes(key));
  const relocated=await apply(moved,await ownerLayouts(DB,id,true),null);
  assert.equal(relocated.builtRoom,"HQ-13");
  assert.equal(relocated.site,undefined);
  assert.equal(relocated.home,false);
  assert.equal(relocated.plate,true);
  assert.equal(await page.evaluate(`(() => {
    const H=__ooga.headquarters,M=H.mainRooms,room=H.roomSigns.find(s=>s.room.roomKey==="HQ-13").room;
    return M.originalRoom("bedroom")===room && M.open(H.bedsById[5].room);
  })()`),true);
  console.log("Unified HQ4 feed, protected original, standalone design selection, owner-only bed, return and move passed");
} finally {
  page?.close();
  await dispose();
  DB.raw.close();
}
