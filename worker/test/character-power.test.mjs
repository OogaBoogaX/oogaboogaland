// A character's second form (src/js/character-power.js) and what the baked format lets it be (src/js/character-baked.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import "../../src/js/character-baked.js";

const baked = globalThis.BL.characterBaked;
const sample = () => JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8"));
const withPower = (power) => { const data = sample(); data.character.look.power = power; return baked.validate(data); };

const load = (calm = false) => {
  const createNode = (o = {}) => ({ position: {}, rotation: {}, scale: { x: 1, y: 1, z: 1 }, children: [], visible: true, ...o });
  const BL = { scene: { createNode, addChild: (p, c) => p.children.push(c) }, models: { particleGeometry: () => ({ verts: [], faces: [] }) } };
  const window = { BL, matchMedia: () => ({ matches: calm }) };
  vm.runInNewContext(readFileSync(new URL("../../src/js/character-power.js", import.meta.url), "utf8"), { window, Float32Array, Math });
  const head = createNode({ world: new Float32Array(16) });
  const cave = { traits: { power: 20 }, root: createNode(), parts: { head }, template: { parts: { head: createNode({ scale: { x: 1, y: 1, z: 1 } }) } } };
  const P = BL.characterPower;
  const run = (on, seconds) => { const sizes = []; for (let t = 0; t < seconds; t += 1 / 60) { P.update(cave, on, 1 / 60); sizes.push(head.scale.y); } return sizes; };
  return { P, cave, head, run };
};

test("look.power: a number in range, its head counted at the size it grows to", () => {
  assert.equal(baked.validate(sample()), null);
  assert.equal(withPower(2), null);
  for (const bad of [0, -1, 0.1, 51, "20", true]) assert.equal(withPower(bad), "character: look.power", String(bad));
  assert.match(withPower(50), /reaches too far/);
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
