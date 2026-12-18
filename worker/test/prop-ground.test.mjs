// Use the shipped fixed-step rigid body solver with the staging Worker surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ground, clear, arrival } from "../src/prop-ground.js";
import { rockClear, sweep } from "../src/duel-sight.js";

test("rule: only public scripted approaches land at verified outside stops", () => {
  for (const stop of ["pile", "gate", "lab", "factory", "arcade", "bca", "mirror",
    "leave-sphere", "leave-repos", "leave-bifrost", "leave-rainforest"]) {
    const point = arrival(stop);
    assert.ok(point, stop);
    assert.equal(ground(point.x, point.z, point.y), point.y);
    assert.ok(Math.hypot(point.x, point.z) < 30);
  }
  for (const side of [-1, 1]) {
    const point = arrival("leave-hq", { x: side * 20, z: 15 });
    assert.equal(Math.sign(point.x), side);
    assert.ok(sweep(point.x, point.y, point.z, point.x, point.y, point.z, .3, 1.55));
  }
  assert.equal(arrival("leave-hq"), null);
  for (const privateStop of ["suite-p2", "timechain-sphere", "spot", "constructor", "island:2"]) assert.equal(arrival(privateStop), null);
});

test("rule: body sweeps catch a glancing shoulder, a vertical floor crossing and the far cave wall", () => {
  assert.ok(sweep(0, 0, 0, 1, 0, 0, .26, 1.55));
  assert.ok(sweep(21, 0, 0, 22, 0, 0, .26, 1.55));
  assert.ok(rockClear(21, 1, 2.3, 21.8, 1, 2.3));
  assert.equal(sweep(21, 0, 2.3, 21.8, 0, 2.3, .3, 1.55), false);
  assert.equal(sweep(25, 1, 0, 25, -2, 0, .26, 1.55), false);
  assert.equal(sweep(28.5, 0, 0, 30.5, 0, 0, .26, 1.55), false);
});

test("rule: loose props keep their own cave floor, cliff and void, with passage through the opening only", () => {
  assert.equal(ground(0, 0, 1), 0);
  assert.equal(ground(25, 0, 1), 0);
  assert.ok(ground(25, 0, 10) > 5);
  assert.equal(ground(50, 0, 1), -Infinity);
  assert.equal(clear(28.9, .3, 0, 29.1, .3, 0, .2, 1), false);
  assert.equal(clear(21, .3, 0, 22.2, .3, 0, .2, 1), true);
  assert.equal(clear(-21, .3, 0, -22.2, .3, 0, .2, 1), false);
  assert.equal(clear(21, .3, 2.3, 21.7, .3, 2.3, .1, 1), true);
  assert.equal(clear(21, .3, 2.3, 21.7, .3, 2.3, .3, 1), false);
  assert.equal(clear(21.4, .3, 2.75, 21.2, .3, 2.75, .2, 1), true);
  assert.equal(clear(21.4, .3, 2.75, 21.6, .3, 2.75, .2, 1), false);
  assert.equal(rockClear(21, 1, 2.75, 21.8, 1, 2.75), false);
  assert.equal(rockClear(21, 1, 0, 21.8, 1, 0), true);
  assert.equal(ground(21.75, 0, 3.3), 3.485);
  assert.equal(rockClear(21, 3.2, 0, 21.8, 3.2, 0), false);
});

test("contract: a falling box settles under the cliff and a moving ball rebounds from the cave jamb", () => {
  const window = { BL: {} };
  window.window = window;
  runInNewContext(readFileSync(new URL("../../src/js/physics.js", import.meta.url), "utf8"), window);
  const physics = window.BL.physics.create({ ground, clear });
  const node = () => ({ position: {}, quaternion: new Float64Array(4) });
  const box = physics.add({ node: node(), x: 25, y: 1.4, z: 0, half: [.25, .25, .25] });
  const ball = physics.add({ node: node(), x: 21, y: .7, z: 2.7, radius: .2, mass: 1 });
  physics.wake(box);
  physics.impulseAt(ball, 21, .7, 2.7, 8, 0, 0);
  const at = {};
  let furthest = 21;
  for (let i = 0; i < 360; i++) {
    physics.step(window.BL.physics.STEP);
    furthest = Math.max(furthest, physics.position(ball, at).x);
  }
  assert.ok(furthest > 21 && furthest <= 21.31);
  assert.ok(physics.position(ball, at).x < furthest);
  assert.ok(Math.abs(physics.position(box, at).y - .25) < .02);
  assert.ok(physics.asleep(box));
  assert.equal(physics.stats.dropped, 0);
  physics.dispose();
  assert.equal(physics.count, 0);
});
