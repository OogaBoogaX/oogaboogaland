// `parts.gills` (src/js/character-aura.js): an axolotl's gills sway slowly and now and then softly flick, and what the
// baked format (src/js/character-baked.js) lets the list be.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import "../../src/js/math.js";
import "../../src/js/character-baked.js";

const baked = globalThis.BL.characterBaked;
const script = name => readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8");
const FRAME = 1 / 60;

const load = (media = { matches: false }, built = [0, 0, 0]) => {
  const BL = { models: { particleGeometry: () => ({}), noShadow: (g) => g, lathe: () => ({}) } };
  for (const name of ["math", "scene", "character-aura"]) vm.runInNewContext(script(name), { window: { BL, matchMedia: () => media } });
  const gills = [-0.2, 0.2].map((x) => BL.scene.createNode({ position: { x, y: 0.06, z: -0.06 }, rotation: { x: built[0], y: built[1], z: built[2] } }));
  const cave = { traits: { height: 1 }, root: BL.scene.createNode(), parts: { gills }, hop: 0 };
  // Each frame's turn back (from where it was built, whichever side it is) and lift of one side's gills.
  const run = (from, seconds, side = 0) => {
    const seen = [];
    for (let t = from; t < from + seconds; t += FRAME) {
      BL.characterAura.update(cave, null, FRAME, t, false);
      const y = gills[side].rotation.y - built[1], z = gills[side].rotation.z - built[2];
      seen.push({ t, back: side ? y : -y, lift: Math.abs(z) });
    }
    return seen;
  };
  return { BL, cave, gills, run };
};

test("rule: gills sway slowly back, never forward of where they were built, and never flap", () => {
  const { BL, run } = load(), { GILLS } = BL.characterAura;
  for (const side of [0, 1]) {
    const seen = run(0, 600, side), fastest = Math.max(...seen.slice(1).map((s, i) => Math.abs(s.back - seen[i].back) / FRAME));
    assert.ok(seen.every((s) => s.back >= -1e-9), "never curled forward");
    assert.ok(seen.every((s) => s.back <= GILLS.back + GILLS.flick + 1e-9 && s.lift <= GILLS.lift + 1e-9));
    // A flick is the only quick move: one in each spell, and most of the time there is none.
    const quick = seen.slice(1).map((s, i) => (s.back - seen[i].back) / FRAME > 0.25), starts = seen.slice(1).filter((s, i) => quick[i] && !quick[i - 1]);
    assert.ok(starts.length >= 600 / GILLS.every - 2 && starts.length <= 600 / GILLS.every + 1, String(starts.length));
    assert.ok(quick.filter(Boolean).length / seen.length < 0.05);
    assert.ok(fastest < 1.2, String(fastest));
    const gaps = starts.slice(1).map((s, i) => s.t - starts[i].t);
    assert.ok(Math.min(...gaps) > 1.5 && Math.max(...gaps) - Math.min(...gaps) > 4, "at no set moment");
  }
});

test("rule: reduced motion holds them still where they were built, also when it is turned on part way", () => {
  const media = { matches: false }, { gills, run } = load(media);
  run(0, 3);
  assert.ok(gills.every((g) => g.rotation.y));
  media.matches = true;
  assert.ok(run(3, 20).every((s) => s.back === 0 && s.lift === 0));
});

test("rule: the sway dies away as the body lies down, is still in bed and comes back on waking", () => {
  const { cave, gills, run } = load(), bed = cave.bedTravel = { mode: "walk", phase: 7 };
  const most = (seen) => Math.max(...seen.map((s) => s.back));
  assert.ok(most(run(0, 20)) > 0.1, "still walking to it");
  Object.assign(bed, { mode: "lie", phase: 0.9 });
  assert.ok(most(run(20, 20)) < 0.04);
  bed.mode = "rest";
  assert.ok(run(40, 20).every((s) => s.back === 0 && s.lift === 0));
  bed.mode = "";
  assert.ok(most(run(60, 20)) > 0.1);
  assert.ok(gills.every((g) => g.rotation.y));
});

test("rule: the sway fades back in on waking and after reduced motion, never all at once", () => {
  const { GILLS } = load().BL.characterAura;
  // At many moments of the sway, so one that happens to be near rest cannot hide a jump.
  for (let at = 0; at < 60; at += 0.7) for (const still of ["bed", "calm"]) {
    const media = { matches: still === "calm" }, { cave, run } = load(media);
    cave.bedTravel = { mode: still === "bed" ? "rest" : "", phase: 1 };
    assert.ok(run(at, 0.1).every((s) => s.back === 0));
    media.matches = false; cave.bedTravel.mode = "";
    const seen = run(at + 0.1, 3), first = Math.ceil(GILLS.wake / FRAME);
    assert.ok(seen[0].back < 0.01 && seen[0].lift < 0.002, `${still} ${at}: ${seen[0].back}`);
    assert.ok(seen.slice(0, first).every((s, i) => s.back <= (GILLS.back + GILLS.flick) * (i + 1) * FRAME / GILLS.wake + 1e-9), "no more of the sway than has faded in");
    assert.ok(Math.max(...seen.slice(first).map((s) => s.back)) > 0.02);
  }
});

test("rule: gills built with a turn keep it, swaying, in bed and under reduced motion", () => {
  const media = { matches: false }, built = [0.3, 0.7, 0.2], { BL, cave, gills, run } = load(media, built), plain = load();
  const still = () => gills.every(({ rotation: r }) => r.x === built[0] && r.y === built[1] && r.z === built[2]);
  // The same sway as gills built straight, on top of the turn.
  for (const side of [0, 1]) {
    const seen = run(0, 30, side), straight = plain.run(0, 30, side);
    assert.ok(seen.every((s, i) => Math.abs(s.back - straight[i].back) < 1e-9 && Math.abs(s.lift - straight[i].lift) < 1e-9));
  }
  assert.ok(!still());
  const bed = cave.bedTravel = { mode: "rest", phase: 1 };
  run(30, 1); assert.ok(still(), "in bed");
  bed.mode = ""; run(31, 2); assert.ok(!still());
  media.matches = true; run(33, 1); assert.ok(still(), "reduced motion");
  media.matches = false; run(34, 2); BL.characterAura.restGills(cave); assert.ok(still(), "rested for a fitting");
});

test("rule: a character without the list is not touched, and gills keep one small record", () => {
  const { BL, cave, run } = load(), head = BL.scene.createNode(), plain = { traits: { height: 1 }, root: BL.scene.createNode(), parts: { head }, hop: 0 }, was = JSON.stringify(head);
  for (let t = 0; t < 20; t += FRAME) BL.characterAura.update(plain, null, FRAME, t, true);
  assert.equal(JSON.stringify(head), was);
  run(0, 1);
  assert.equal(plain.aura, undefined);
  assert.equal(cave.aura, undefined);
  const record = cave.gills;
  run(1, 5);
  assert.ok(record && cave.gills === record);
  assert.equal(plain.gills, undefined);
});

test("rule: gills is a list of nodes of its own", () => {
  const sample = () => {
    const data = JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8")), P = data.parts;
    data.nodes.push({ ...data.nodes[P.snack], parent: P.head }, { ...data.nodes[P.snack], parent: P.head });
    return { data, at: data.nodes.length - 2 };
  };
  const check = (value) => { const { data, at } = sample(); data.parts.gills = value(at, data.parts); return baked.validate(data); };
  assert.equal(check((at) => [at, at + 1]), null);
  const { data, at } = sample(), turned = (extra) => { data.parts.gills = [at, at + 1]; delete data.nodes[at + 1].quaternion; Object.assign(data.nodes[at + 1], extra); return baked.validate(data); };
  assert.equal(turned({ rotation: [0.3, 0.7, 0.2] }), null);
  assert.equal(turned({ quaternion: [0, 0, 0, 1] }), "character: parts.gills has a node with a quaternion: give it a rotation instead");
  for (const [name, value] of Object.entries({ "one node": (at) => at, "a node twice": (at) => [at, at], "another part's node": (at, P) => [P.head],
    "the root": () => [0], "no such node": () => [9999] })) assert.match(String(check(value)), /^character: /, name);
});
