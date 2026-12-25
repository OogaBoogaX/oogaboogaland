// The Worker's ground is a baked copy of the island, so a change to the island has to bake it again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { grid } from "../src/duel-terrain.gen.js";

test("regression: the ground the server judges by is the island the page builds", () => {
  const script = fileURLToPath(new URL("../../scripts/duel-terrain.mjs", import.meta.url));
  const { status, stderr } = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
  assert.equal(status, 0, stderr);
});

test("regression: a query unpacks the rows of ground it touches, never the whole island in one call", async t => {
  // A copy of its own, so nothing has touched the ground before.
  const { rockSupport, rockClear, sweep } = await import("../src/duel-sight.js?rows");
  const { fill } = Uint32Array.prototype;
  let columns = 0;
  t.mock.method(Uint32Array.prototype, "fill", function (value, from, to) {
    columns += to - from;
    return fill.call(this, value, from, to);
  });
  const rows = query => { columns = 0; query(); return columns / grid.sz; };
  assert.equal(rows(() => rockSupport(3, 14, 5)), 1, "the floor under a point is one row");
  assert.equal(rows(() => rockSupport(3, -14, 5)), 0, "a row is unpacked once");
  const step = rows(() => sweep(8, 9, 20, 8.5, 9, 20, .26, 1.55));
  assert.ok(step >= 4 && step <= 6, "a step touches the rows under it, not " + step);
  assert.equal(rows(() => rockClear(-8.1, 9, 20, -8.1, 9, -20)), 1, "a shot along a row needs that one");
});
