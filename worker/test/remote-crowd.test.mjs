// Run the actual hub remote pool and instance builders against synthetic pose data.
// A stand-in for the expensive full gorilla rig records promotion and disposal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

function scene(options = {}) {
  const BL = { contributorIdentities: { formerOf() {} }, weaponTargets: {
    create(targets) { return { ray() { BL.targets = targets; return false; } }; }
  } };
  const page = createContext({ window: { BL, addEventListener() {}, matchMedia: () => ({ matches: false }) } });
  for (const name of ["math", "scene", "characters", "models", "remote-crowd", "remote-players"])
    runInContext(readFileSync(new URL("../../src/js/" + name + ".js", import.meta.url), "utf8"), page, { filename: name });
  const remotes = new Map(), self = { x: 0, y: 0, z: 0 }, origin = { x: 0, z: 0 };
  BL.net = { remotes, state: { self, zone: "outside" } };
  BL.zoneMap = { offsetOf: () => origin };
  const root = BL.scene.createNode(), ghosts = new Set(), crew = { pets: {}, cavemen: new Map() };
  const pool = BL.remotePlayers.create({ root, crew, ghost(cave, on) { cave.ghostTrack = on; },
    ...options,
    hideGorilla(name, on) { if (on) ghosts.add(name); else ghosts.delete(name); },
    createGorilla() {
      const node = BL.scene.createNode();
      return { root: node, bodyHeight: 2, bodyRadius: .4, poseManaged() {}, liveGeometry() {},
        dispose() { BL.scene.removeChild(root, node); } };
    } });
  const put = id => remotes.set(id, { id, body: "gorilla:guest-" + id, zone: "outside",
    outsideGeneration: 1, x: id, y: 0, z: 0, yaw: .5 });
  return { root, ghosts, crew, pool, remotes, put, self, state: BL.net.state, BL, page };
}

test("rule: in a crowd of 100 the nearest bursts get priority, and reducing effects preserves every player", () => {
  const { root, pool, remotes, self, crew, BL, page } = scene();
  Object.assign(page, { URLSearchParams, location: { search: "" }, BL });
  BL.pilot = { WALK: { speed: 7.75, gravity: 9.8 } };
  BL.net.serverNow = () => 0;
  crew.headCeiling = () => Infinity;
  for (const name of ["hero-body", "caves", "contributor-identities", "activity-repos", "roster-panel", "contributors", "sign-glyphs", "hub-models", "crew", "character-power"])
    runInContext(readFileSync(new URL("../../src/js/" + name + ".js", import.meta.url), "utf8"), page, { filename: name });
  BL.characters.add({ handle: "Spark", joined: 1, lastCommit: 1, look: { power: 1 } });
  for (let id = 99; id; id--) remotes.set(id, { id, body: "Spark", zone: "outside", x: id / 10, y: 0, z: 0, yaw: 0, signature: 0 });
  const step = () => { pool.update(1 / 60); BL.scene.updateWorld(root); };
  const count = id => {
    const node = pool.body(id).power.node;
    return node?.visible ? node.instanceCount : 0;
  };
  step();
  for (const rec of remotes.values()) rec.signature = 1;
  step();
  assert.deepEqual([1, 3, 4, 11, 12, 32].map(count), [120, 120, 12, 12, 0, 0]);
  self.x = 1.5;
  step();
  assert.equal(count(15), 120);
  assert.equal(count(1), 0);
  BL.characterPower.detail = 1;
  step();
  assert.equal(count(15), 12);
  BL.characterPower.detail = 0;
  step();
  assert.equal(count(15), 0);
  assert.equal(pool.body(15).power.on, true);
  assert.equal(pool.stats().visiblePlayers, 99);
  assert.equal(pool.stats().missingPlayers, 0);
  // A twirl falls below the detail budget and then regains its place. The
  // ray picker must receive the same active geometry even at minimal detail.
  const cave = pool.body(1), rec = remotes.get(1), parts = cave.parts;
  cave.traits = { ...cave.traits, nunchaku: true };
  const trails = parts.chukTrail = [0, 1].map(() => BL.scene.createNode({ geometry: parts.club.geometry }));
  for (const trail of trails) BL.scene.addChild(parts.armR, trail);
  rec.visual = new Int16Array(24);
  rec.visualAt = 0; rec.visual[3] = 1; rec.visual[14] = 1000;
  const twirl = (drawn, active = true) => {
    step();
    pool.pick({}, 0, 0, 0, 0, 0, 1, 10);
    for (const [i, trail] of trails.entries()) {
      assert.equal(trail.visible, i < drawn, "all passes, including shadows and mirrors");
      assert.equal(BL.targets.some(({ node }) => (node.pickSource || node) === trail && node.visible && !node.cameraHidden), active);
    }
  };
  twirl(0);
  BL.characterPower.detail = 2;
  twirl(0);
  self.x = .5;
  twirl(1);
  self.x = 0;
  twirl(2);
  BL.characterPower.detail = 1;
  twirl(1);
  BL.characterPower.detail = 0;
  twirl(0);
  rec.visual[14] = 0;
  twirl(0, false);
  pool.dispose();
});

test("contract: 199 others share one bounded hub view, promote without duplicates and release their ghosts", () => {
  const { root, ghosts, pool, remotes, put, self, state, BL } = scene();
  for (let i = 199; i; i--) put(i);
  pool.update(.1);
  const counts = pool.stats();
  assert.equal(counts.remotePlayers, 32);
  assert.equal(counts.visiblePlayers, 199);
  assert.equal(counts.simplifiedPlayers, 167);
  assert.equal(counts.missingPlayers, 0);
  assert.ok(pool.body(1));
  assert.equal(pool.body(199), null);
  assert.equal(ghosts.size, 199);
  const batches = root.children.filter(n => n.instanceData);
  assert.equal(batches.length, 7);
  assert.equal(batches.reduce((n, b) => n + b.instanceCount, 0), 167 * 3);
  const torso = batches.find(b => b.instanceCount === 167);
  const old = torso.instanceData;
  assert.equal(old[12], 199);
  remotes.get(199).x = 198;
  pool.update(.01);
  assert.ok(old[12] > 198 && old[12] < 199);
  remotes.get(199).outsideGeneration++;
  pool.update(.01);
  assert.equal(old[12], 198);
  state.interactions = { encounters: [{ sides: [{ id: 199 }, { id: 200 }] }] };
  BL.duel = { active: { duel: { a: 200, b: 198 } } };
  pool.update(.01);
  assert.ok(pool.body(199));
  assert.ok(pool.body(198));
  BL.duel.active = null;
  assert.equal(ghosts.size, 199);
  self.x = 180;
  remotes.get(2).zone = "emberden";
  pool.update(.1);
  assert.equal(pool.stats().culledPlayers, 1);
  assert.equal(pool.stats().visiblePlayers, 198);
  assert.equal(pool.actors().length, 32);
  assert.ok(pool.body(180));
  assert.equal(pool.body(1), null);
  assert.equal(old, torso.instanceData);
  remotes.clear();
  pool.update(.1);
  assert.equal(ghosts.size, 0);
  assert.equal(pool.stats().visiblePlayers, 0);
  pool.dispose();
  assert.equal(root.children.length, 0);
});

test("regression: a Studio offset follows a visitor from overflow to the nearest full rig", () => {
  const offset = { x: 5, y: 2, z: 4 };
  const { root, pool, put, remotes } = scene({ localOffset: r => r.id === 40 ? offset : null });
  for (let id = 40; id; id--) put(id);
  pool.update(.1);
  const data = root.children.find(n => n.instanceCount === 8).instanceData;
  assert.deepEqual(Array.from(data.subarray(12, 15)), [35, -2, -4]);
  remotes.get(40).x = 35;
  pool.update(.1);
  assert.ok(pool.body(40));
  pool.dispose();
});

test("rule: a venue keeps its own full rigs and hides disputed chairs and other floors in overflow", () => {
  const { root, pool, put, remotes, state } = scene({ ghost: null, worldY: (x, y) => y - 8,
    shortlist: all => [all.get(199)], overflowVisible: rec => rec.id !== 2 });
  const BL = { blackjackRules: { SEATS: 1 }, blackjackFloor: { hallSeats: [{ x: 0, z: 0 }] } };
  const page = createContext({ window: { BL } });
  for (const name of ["poker-presence", "blackjack-table"])
    runInContext(readFileSync(new URL("../../src/js/" + name + ".js", import.meta.url), "utf8"), page);
  const rec = { id: 7, x: 0, y: .18, z: 0, zone: "emberden", body: "guest" };
  let sitter = null;
  const input = { remotes: [rec], tables: [{ x: 0, z: 0 }], seats: [{ x: 0, z: 0 }], zone: rec.zone, seatOf: () => sitter };
  const chairs = [null], places = [{ x: 10, z: 0, y: 20 }], models = [{ occupied: () => !!sitter }];
  const visible = () => BL.pokerPresence.overflowVisible(input, chairs, rec, places, models);
  BL.pokerPresence.resolve(input, chairs);
  assert.equal(visible(), true, "empty practice chair");
  input.live = true;
  input.followed = 1;
  BL.pokerPresence.resolve(input, chairs);
  assert.equal(visible(), true, "the summary has not arrived");
  sitter = { id: 7, name: "Player 1" };
  assert.equal(visible(), false, "the table draws a seated figure");
  rec.x = 10; rec.y = 20.18;
  assert.equal(visible(), false, "an occupied blackjack chair on the upper floor");
  rec.y = 20;
  assert.equal(visible(), true, "a passerby");
  rec.y = 20.18;
  sitter = null;
  assert.equal(visible(), true, "blackjack has no stand-in yet");
  state.zone = "emberden";
  for (let id = 1; id <= 199; id++) { put(id); remotes.get(id).zone = state.zone; }
  remotes.get(3).zone = "emberden-aquarium";
  pool.update(.1);
  assert.ok(pool.body(199));
  assert.equal(pool.stats().visiblePlayers, 197);
  assert.equal(pool.stats().culledPlayers, 2);
  assert.equal(root.children.find(n => n.instanceCount === 196).instanceData[13], -8);
  remotes.clear();
  put(1);
  remotes.get(1).zone = state.zone;
  pool.update(.1);
  assert.ok(pool.body(1));
  assert.equal(pool.stats().simplifiedPlayers, 0);
  pool.dispose();
  assert.equal(root.children.length, 0);
});

test("rule: a simplified driven Ooga keeps its NPC ghost and leaves a bounded crowd cleanly", () => {
  const { crew, root, remotes, put, pool } = scene();
  for (let id = 1; id <= 1023; id++) put(id);
  const npc = { ghostTrack: false };
  crew.cavemen.set("guest-1023", npc);
  remotes.get(1023).body = "guest-1023";
  pool.update(1 / 60);
  assert.equal(pool.stats().visiblePlayers, 1023);
  assert.equal(npc.ghostTrack, true);
  assert.ok(root.children.every(n => !n.instanceData || n.instanceCount * 20 <= n.instanceData.length));
  pool.dispose();
  assert.equal(npc.ghostTrack, false);
  assert.equal(root.children.length, 0);
});
