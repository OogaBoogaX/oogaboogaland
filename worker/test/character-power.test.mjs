// A character's second form (src/js/character-power.js) and what the baked format lets it be (src/js/character-baked.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import "../../src/js/math.js";
import "../../src/js/character-baked.js";
import "../../src/js/character-fits.js";

const baked = globalThis.BL.characterBaked;
const sample = () => JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8"));
const withPower = (power) => { const data = sample(); data.character.look.power = power; return baked.validate(data); };

const BL = { pilot: { WALK: { speed: 1, gravity: 1, step: 1 } },
  models: { box() {}, merge() {}, particleGeometry: () => ({ verts: [], faces: [] }) },
  controlsHelp: { row: (keys, label) => ({ keys, label }) } };
const script = name => readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8");
for (const name of ["math", "scene", "crew"]) vm.runInNewContext(script(name), { window: { BL } });

// Contract: the body chooses its fit. Only the original published revision needs the island's snapshot.
test("look.shell follows the baked body across handles and can be withdrawn", () => {
  const cast = { math: BL.math, characterFits: globalThis.BL.characterFits };
  for (const name of ["contributor-identities", "characters"]) vm.runInNewContext(script(name), { window: { BL: cast } });
  const data = sample(), { handle } = data.character, fit = cast.characterFits.get(handle);
  const parts = Object.fromEntries(["fingersL", "fingersR", "shinR"].map(key => [key, data.nodes[data.parts[key]]]));
  const actor = name => ({ traits: cast.characters.traitsFor(name), parts });
  cast.characters.add(baked.entry(data, fit.digest));
  assert.equal(BL.crew.stretches(actor(handle)), true);
  const next = structuredClone(data);
  delete next.character.look.shell;
  cast.characters.publish(baked.entry(next, "1".repeat(64)));
  assert.equal(BL.crew.shellRig(actor(handle)), false);
  next.character.handle = "round-pilot";
  const shell = next.character.look.shell = structuredClone(fit.shell);
  shell.extend = false;
  assert.equal(baked.validate(next), null);
  cast.characters.add(baked.entry(next));
  const pilot = actor(next.character.handle);
  assert.equal(BL.crew.shellRig(pilot), true);
  assert.equal(BL.crew.stretches(pilot), false);
  shell.rifle.carry.pop();
  assert.equal(baked.validate(next), "character: look.shell");
  shell.rifle.carry = fit.shell.rifle.carry;
  for (const [part, key, bad] of [["table", "fingers", [0]], ["controls", "seatLift", 2], ["rifle", "aimSide", [1, 1, 1]],
    ["handling", "scale", 0], ["stance", "roll", 4], ["sleep", "offset", 1], ["glove", "sides", 11],
    ["glove", "hinge", 7], ["glove", "starts", [0, 84, 85, 432]], ["glove", "rootWeight", 2],
    ["legs", "calfEnd", shell.legs.calfStart], ["cup", "thumb", []], ["signal", "index", [1, 1, 1, 1, 2]],
    ["rifle", "reloadTurn", [0, 0, 4]], ["axe", "tilt", -1]]) {
    shell[part][key] = bad;
    assert.equal(baked.validate(next), "character: look.shell", part + "." + key);
    shell[part][key] = fit.shell[part][key];
  }
  shell.glove.starts = [0, 84, 168, 433];
  assert.equal(baked.validate(next), "character: shell joints L");
  shell.glove.starts = fit.shell.glove.starts;
  const foot = next.nodes[next.parts.footL], shoe = foot.geometry;
  foot.geometry = next.build.headOpen;
  assert.equal(baked.validate(next), "character: shell mesh L");
  foot.geometry = shoe;
  shell.script = "unrecognized";
  assert.equal(baked.validate(next), "character: look.shell");
  delete shell.script;
  assert.equal(baked.validate(next), null);
  delete next.nodes[next.parts.fingersL].skins.closed;
  assert.equal(baked.validate(next), "character: shell joints L");
});

const load = (calm = false) => {
  const { createNode } = BL.scene;
  const window = { BL, matchMedia: () => ({ matches: calm }) };
  vm.runInNewContext(script("character-power"), { window });
  const head = createNode();
  const cave = { traits: { power: 20 }, root: createNode(), parts: { head }, template: { root: createNode(), parts: { head: createNode() } } };
  const P = BL.characterPower;
  const run = (on, seconds) => { const sizes = []; for (let t = 0; t < seconds; t += 1 / 60) { P.update(cave, on, 1 / 60); sizes.push(head.scale.y); } return sizes; };
  return { P, cave, head, run };
};

test("look.power: a number in range, its head counted at the size it grows to", () => {
  assert.equal(baked.validate(sample()), null);
  assert.equal(withPower(2), null);
  for (const bad of [0, -1, 0.1, 51, "20", true]) assert.equal(withPower(bad), "character: look.power", String(bad));
  assert.match(withPower(50), /reaches too far/);
  assert.match(withPower(3), /power width/);
  const tiny = sample(), wide = sample(), offset = sample(), closed = sample(), carried = sample();
  tiny.nodes[0].scale = [0.45, 0.45, 0.45];
  wide.nodes[wide.parts.head].scale[0] *= 1.55;
  offset.nodes[offset.parts.head].position[2] += 1.1;
  closed.build.headClosed = closed.build.headOpen;
  closed.nodes[closed.parts.head].position[1] += 1.5;
  carried.build.back = 1.1;
  assert.match(baked.validate(tiny), /body height/);
  assert.match(baked.validate(wide), /body width/);
  assert.match(baked.validate(offset), /depth|radius/);
  assert.match(baked.validate(closed), /height/);
  assert.match(baked.validate(carried), /carried gear footprint/);
  const accessory = sample(), club = sample(), alternate = sample();
  accessory.nodes.push({ parent: 0, position: [0, 0, 0], rotation: [0, 0, 0], scale: [2, 1, 1],
    geometry: accessory.build.headOpen, skins: { stand: accessory.nodes[accessory.parts.snack].geometry } });
  assert.match(baked.validate(accessory), /standing width/);
  alternate.nodes[alternate.parts.torso].skins.moving = alternate.build.headOpen;
  alternate.nodes[alternate.parts.torso].scale[0] = 1.6;
  assert.match(baked.validate(alternate), /body width/);
  club.nodes[club.parts.club].scale = [0.1, 0.1, 0.1];
  club.build.armScale = 0.25;
  assert.match(baked.validate(club), /weapon motion height/);
});

test("rule: an oversized second form expires even on a held remote flag, then needs a fresh press after cooldown", () => {
  const { P, cave, head, run } = load(), data = sample();
  BL.characterBaked = baked;
  cave.traits.baked = data;
  data.character.look.power = cave.traits.power = 2;
  assert.equal(baked.validate(data), null);
  assert.equal(baked.powerProfile(data).temporary, true);
  run(false, .05);
  run(true, P.END + 1 / 60);
  assert.equal(head.scale.y, 2);
  run(true, 5 - P.END);
  assert.equal(cave.power.on, false);
  assert.equal(head.scale.y, 1);
  assert.ok(P.busy(cave));
  run(true, 31);
  assert.equal(head.scale.y, 1);
  run(false, .05);
  run(true, P.END + 1 / 60);
  assert.equal(head.scale.y, 2);
  run(false, 2);
  assert.ok(P.busy(cave));
  run(false, 27.8);
  run(true, .05);
  assert.equal(cave.power.on, false);
  run(true, P.END + .3);
  assert.equal(head.scale.y, 2, "a fresh remote press arriving just before cooldown is still seen");
  const calm = load(true);
  calm.cave.traits.baked = data;
  calm.cave.traits.power = 2;
  calm.run(false, .05);
  calm.run(true, 4.8);
  assert.equal(calm.head.scale.y, 2, "no eased return under reduced motion");
  calm.run(true, .21);
  assert.equal(calm.head.scale.y, 1);
});

test("rule: reducing a burst keeps the form and reuses one batch, minimal suppresses the burst", () => {
  const { P, cave, head, run } = load();
  run(false, .05);
  P.update(cave, true, .1, Infinity, 2);
  const node = cave.power.node;
  assert.equal(node.instanceCount, 120);
  P.update(cave, true, .1, Infinity, 1);
  assert.equal(node.instanceCount, 12);
  P.update(cave, true, .1, Infinity, 0);
  assert.equal(node.visible, false);
  run(true, 3);
  assert.equal(head.scale.y, 20);
  assert.equal(cave.root.children.length, 1);
});

test("the head grows, comes back, and never passes its checked size", () => {
  const { P, cave, head, run } = load();
  run(false, 0.1);
  assert.equal(head.scale.y, 1);
  assert.equal(cave.root.children.length, 0, "nothing is made before the first change");
  const up = run(true, 1);
  assert.ok(P.busy(cave), "the key waits for a change under way");
  assert.ok(Math.max(...up) <= 20);
  run(true, 2);
  assert.equal(head.scale.y, 20);
  assert.equal(P.busy(cave), false);
  assert.ok(Math.max(...run(false, 3)) <= 20 * 1.07, "shaking while the energy gathers");
  assert.equal(head.scale.y, 1);
  assert.equal(cave.root.children.length, 1, "one batch, kept");
  assert.equal(cave.root.children[0].visible, false);
  assert.ok(cave.root.children[0].instanceData.every(Number.isFinite));
});

test("a body first seen powered up stands so with no effect, and reduced motion changes at once", () => {
  const late = load();
  late.run(true, 0.01);
  assert.equal(late.head.scale.y, 20);
  assert.equal(late.cave.root.children.length, 0);
  const calm = load(true);
  calm.run(false, 0.01); calm.run(true, 0.01);
  assert.equal(calm.head.scale.y, 20);
  assert.equal(calm.cave.root.children.length, 0);
});

test("a bed, or a look without the form, puts the head back at once", () => {
  const { P, cave, head, run } = load();
  run(true, 0.01);
  P.rest(cave);
  assert.equal(head.scale.y, 1);
  run(true, 3);
  cave.traits.power = undefined;
  P.update(cave, true, 1 / 60);
  assert.equal(head.scale.y, 1);
  assert.equal(cave.power, null);
});

test("a ceiling holds the head, hat and all, just under it, and the head eases to fit another", () => {
  const { P, cave, head } = load(), hat = BL.scene.createNode({ geometry: { verts: [0, 0.2, 0] } });
  cave.root.position.y = cave.template.root.position.y = 0.3;
  head.position.y = cave.template.parts.head.position.y = 0.6;
  head.geometry = cave.headClosed = { verts: [0, 0.4, 0] };
  hat.position.y = 0.3;
  BL.scene.addChild(head, hat);
  BL.scene.addChild(cave.root, head);
  cave.bodyHeight = BL.crew.bodyHeightOf(cave);
  const run = (on, seconds, ceiling) => { for (let t = 0; t < seconds; t += 1 / 60) P.update(cave, on, 1 / 60, ceiling); return 0.9 + 0.5 * head.scale.y; };
  run(false, 0.1, 5);
  let most = 0;
  for (let t = 0; t < 3; t += 1 / 60) most = Math.max(most, run(true, 1 / 120, 5));
  assert.ok(most < 5 && most > 4.8, String(most));
  const first = run(true, 1 / 120, 3);
  assert.ok(first < most && first > 3, "eased, not snapped");
  assert.ok(run(true, 2, 3) < 3);
  assert.equal((run(true, 3, 100), head.scale.y), 20, "its whole size where there is room");
  assert.equal((run(true, 3, 1), head.scale.y), 1, "never under its own size");
  assert.equal((run(false, 3, 1), head.scale.y), 1);
  run(true, 0.4, Infinity);
  assert.ok(run(true, 0.6, 3) < 3, "walk under a low ceiling during the charge");
  cave.root.position.y += 1;
  assert.ok(run(true, 2, 3) + 1 < 3, "rise toward the ceiling");
});

test("the shared key plays the driven Ooga's signature once a press, and no other key or Ooga", () => {
  const { signatureKeyDown: press, signatureHelp: help } = BL.crew;
  let plays = 0;
  const crew = (traits) => ({ player: traits && { traits, parts: {} }, signature: () => plays++ }), B = { key: "B" };
  assert.equal(press(B, crew({ power: 20 })), true);
  assert.equal(press({ key: "b", repeat: true }, crew({ power: 20, signatureKey: "b" })), true);
  assert.equal(plays, 1, "a held key plays once");
  for (const [e, c] of [[B, null], [B, crew(null)], [B, crew({})], [B, crew({ power: 20, signatureKey: "c" })], [{ key: "b", ctrlKey: true }, crew({ power: 20, signatureKey: "b" })]]) assert.equal(press(e, c), false);
  assert.equal(plays, 1);
  const mask = crew({ gasMask: true, signatureKey: "k" });
  assert.equal(press({ key: "k" }, mask), true);
  assert.equal(plays, 2);
  const rows = help({ rows: [] }, mask.player, false).rows;
  assert.equal(rows[0].keys[0], "k");
  assert.equal(rows[0].label, BL.crew.SIGNATURES.puff);
  assert.equal(help({ rows: [] }, mask.player, true).rows.length, 0);
});
