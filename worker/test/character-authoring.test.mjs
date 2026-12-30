// Local character previews can try many heights without leaving a scene.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

test("regression: legacy can meshes are bounded and released with their scene", () => {
  const context = vm.createContext({ window: { location: { search: "" } }, URLSearchParams });
  for (const name of ["math", "scene", "models", "hero-body"])
    vm.runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const { models, characterAuthoringHelpers } = context.window.BL;
  const can = h => characterAuthoringHelpers.legacyWrappedCanClub({ h }).default;
  const original = can(1);
  assert.equal(can(1), original);
  for (let i = 1; i <= 32; i++) can(1 + i / 100);
  const rebuilt = can(1);
  assert.notEqual(rebuilt, original);
  assert.deepEqual(rebuilt.verts, original.verts);
  assert.deepEqual(rebuilt.faces, original.faces);

  const preview = () => models.withScope("preview", can, 1.5);
  const held = preview();
  assert.equal(preview(), held);
  models.release("preview", []);
  models.assertReleased("preview");
  assert.notEqual(preview(), held);
});
