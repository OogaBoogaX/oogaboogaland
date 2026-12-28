// Use the shipped fixed-step rigid body solver with the staging Worker surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ground, clear, arrival } from "../src/prop-ground.js";
import { rockClear, sweep } from "../src/duel-sight.js";
import { masonry, exits } from "../src/duel-terrain.gen.js";
import { hqPrivate } from "../src/hq-fence.js";
import "../../src/js/bedroom-window.js";

// Places in a doorway's own frame, metres to its side and out onto the
// meadow, so a cave that moves takes its checks along.
const doorway = id => masonry.find(m => m.id === id);
const at = (id, side, out) => {
  const m = doorway(id);
  return [m.x + side * m.c + out * m.s, m.z - side * m.s + out * m.c];
};
const passes = (check, id, side, from, to, y, ...body) => {
  const [x, z] = at(id, side, from), [toX, toZ] = at(id, side, to);
  return check(x, y, z, toX, y, toZ, ...body);
};

test("rule: only public scripted approaches land at verified outside stops", () => {
  for (const stop of ["pile", "gate", "lab", "factory", "arcade", "bca", "mirror",
    "leave-sphere", "leave-repos", "leave-bifrost", "leave-rainforest"]) {
    const point = arrival(stop);
    assert.ok(point, stop);
    assert.equal(ground(point.x, point.z, point.y), point.y);
    assert.ok(Math.hypot(point.x, point.z) < 45);
  }
  for (const side of [-1, 1]) {
    const point = arrival("leave-hq", { x: side * 20, z: 15 });
    assert.equal(Math.sign(point.x), side);
    assert.ok(sweep(point.x, point.y, point.z, point.x, point.y, point.z, .3, 1.55));
  }
  for (const id of ["c5", "c730"]) {
    const [x, z] = at(id, 1, -4);
    const stop = { x, y: -.95, z, yaw: .7 };
    const top = arrival("hq-exit", stop);
    assert.equal(top.x, stop.x);
    assert.equal(top.z, stop.z);
    assert.equal(top.yaw, stop.yaw);
    assert.ok(top.y >= stop.y && top.y <= stop.y + .3);
    assert.ok(sweep(x, top.y, z, x, top.y + .01, z, .3, 1.55));
    assert.deepEqual(arrival("hq-exit", top), top);
    const landing = arrival("hq-exit", { ...stop, y: -7 });
    assert.ok(landing.y >= -1 && Math.hypot(x - landing.x, z - landing.z) > 3);
    // Bearing 90.97 degrees is a window. A spot at z=8 is solid wall.
    const window = { x: Math.sign(x) * 42, y: -10, z: .71, yaw: .2 };
    assert.deepEqual(arrival("hq-exit", window), window);
    const basement = { x: Math.sign(x) * 32, y: -21.5, z: 0, yaw: .5 };
    assert.deepEqual(arrival("hq-exit", { ...basement, zone: "hq-basement" }), basement);
    const [wallX, wallZ] = at(id, 1.65, .1);
    for (const invalid of [{ ...window, z: 8 }, { ...window, x: 76 }, { x: 0, y: 0, z: 5 },
      { x: wallX, y: 0, z: wallZ }, { x, y: 25, z }, { x, y: -48, z }, basement]) {
      const a = arrival("hq-exit", { ...invalid, yaw: .5 });
      assert.ok(a.y >= -1 && a.y <= .3 && Math.abs(a.z - 28.5) < 1 && Math.abs(a.x) > 20);
      assert.ok(sweep(a.x, a.y, a.z, a.x, a.y + .01, a.z, .3, 1.55));
    }
  }
  assert.equal(arrival("leave-hq"), null);
  for (const privateStop of ["suite-p2", "timechain-sphere", "spot", "constructor", "island:2"]) assert.equal(arrival(privateStop), null);
});

test("regression: both floors route a flying visitor to HQ before the pane and out to clear public air", () => {
  const { passage } = globalThis.BL.bedroomWindow;
  for (const [s, c, sill, half, height, lower, radius] of exits.windows) {
    const pane = { x: radius * s, z: -radius * c, angle: Math.atan2(s, c), sill, width: 2 * half, height, basement: lower };
    const x = pane.x + s * .06, z = pane.z - c * .06, y = sill + .1, zone = lower ? "hq-basement" : "hq";
    assert.ok(hqPrivate(x, y, z));
    const air = arrival("hq-exit", { x, y, z, yaw: .7, zone });
    assert.equal(air.y, y);
    assert.ok(!hqPrivate(air.x, y, air.z));
    assert.ok(sweep(air.x, y, air.z, air.x, y + .01, air.z, .3, 1.55));
    assert.ok(Math.abs(air.x * c + air.z * s) < .01);
    assert.equal(passage([pane], air.x, y, air.z, "outside"), zone);
    assert.equal(passage([pane], x, y, z, zone), zone);
    assert.equal(passage([pane], 60 * s, y, -60 * c, "outside"), null);
  }
});

test("rule: body sweeps catch a glancing shoulder, a vertical floor crossing and the far cave wall", () => {
  assert.ok(sweep(0, 0, 0, 1, 0, 0, .26, 1.55));
  assert.ok(passes(sweep, "c3", 0, 1, 0, 0, .26, 1.55));
  assert.ok(passes(rockClear, "c3", 2.3, 1, .2, 1));
  assert.equal(passes(sweep, "c3", 2.3, 1, .2, 0, .3, 1.55), false);
  const [x, z] = at("c3", 0, -3);
  assert.equal(sweep(x, 1, z, x, -2, z, .26, 1.55), false);
  assert.equal(passes(sweep, "c3", 0, -6.5, -8.5, 0, .26, 1.55), false);
});

test("rule: loose props keep their own cave floor, cliff and void, with passage through the opening only", () => {
  assert.equal(ground(0, 0, 1), 0);
  const [x, z] = at("c3", 0, -3);
  assert.equal(ground(x, z, 1), 0);
  assert.ok(ground(x, z, 10) > 5);
  assert.equal(ground(50, 0, 1), -Infinity);
  assert.equal(passes(clear, "c3", 0, -6.9, -7.1, .3, .2, 1), false);
  assert.equal(passes(clear, "c3", 0, 1, -.2, .3, .2, 1), true);
  assert.equal(passes(clear, "c9", 0, 1, -.2, .3, .2, 1), false);
  assert.equal(passes(clear, "c3", 2.3, 1, .3, .3, .1, 1), true);
  assert.equal(passes(clear, "c3", 2.3, 1, .3, .3, .3, 1), false);
  assert.equal(passes(clear, "c3", 2.75, .6, .8, .3, .2, 1), true);
  assert.equal(passes(clear, "c3", 2.75, .6, .4, .3, .2, 1), false);
  assert.equal(passes(rockClear, "c3", 2.75, 1, .2, 1), false);
  assert.equal(passes(rockClear, "c3", 0, 1, .2, 1), true);
  assert.equal(ground(...at("c3", 0, .25), 3.3), 3.485);
  assert.equal(passes(rockClear, "c3", 0, 1, .2, 3.2), false);
});

test("contract: a falling box settles under the cliff and a moving ball rebounds from the cave jamb", () => {
  const window = { BL: {} };
  window.window = window;
  runInNewContext(readFileSync(new URL("../../src/js/physics.js", import.meta.url), "utf8"), window);
  const physics = window.BL.physics.create({ ground, clear });
  const node = () => ({ position: {}, quaternion: new Float64Array(4) });
  const m = doorway("c3"), [boxX, boxZ] = at("c3", 0, -3), [x, z] = at("c3", 2.7, 1);
  const box = physics.add({ node: node(), x: boxX, y: 1.4, z: boxZ, half: [.25, .25, .25] });
  const ball = physics.add({ node: node(), x, y: .7, z, radius: .2, mass: 1 });
  physics.wake(box);
  physics.impulseAt(ball, x, .7, z, -8 * m.s, 0, -8 * m.c);
  const p = {};
  const out = () => {
    physics.position(ball, p);
    return (p.x - m.x) * m.s + (p.z - m.z) * m.c;
  };
  let nearest = 1;
  for (let i = 0; i < 360; i++) {
    physics.step(window.BL.physics.STEP);
    nearest = Math.min(nearest, out());
  }
  assert.ok(nearest < 1 && nearest >= .69);
  assert.ok(out() > nearest);
  assert.ok(Math.abs(physics.position(box, p).y - .25) < .02);
  assert.ok(physics.asleep(box));
  assert.equal(physics.stats.dropped, 0);
  physics.dispose();
  assert.equal(physics.count, 0);
});
