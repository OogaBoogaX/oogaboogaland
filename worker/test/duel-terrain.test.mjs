// The Worker's ground is a baked copy of the island, so a change to the island has to bake it again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("regression: the ground the server judges by is the island the page builds", () => {
  const script = fileURLToPath(new URL("../../scripts/duel-terrain.mjs", import.meta.url));
  const { status, stderr } = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
  assert.equal(status, 0, stderr);
});
