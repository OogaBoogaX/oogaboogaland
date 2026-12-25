// Author evidence comes from two validated files, never a builder or a source stamp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { comparisonInputs } from "../../scripts/compare-bakes.mjs";

test("contract: distinguish encoding, rig and identity changes before opening an author preview", async t => {
  const dir = mkdtempSync(join(tmpdir(), "ooga-compare-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const original = fileURLToPath(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url));
  const data = JSON.parse(readFileSync(original)), fresh = join(dir, "candidate.json");
  const compare = () => comparisonInputs("w-s-bitcoin", original, fresh);
  writeFileSync(fresh, "\uFEFF" + JSON.stringify(data));
  const { report } = await compare();
  assert.equal(report.sameFile, false);
  assert.equal(report.reference, report.candidate);
  assert.deepEqual(report.sections, []);
  data.build.headOffset += 0.001;
  writeFileSync(fresh, JSON.stringify(data));
  const { report: changed } = await compare();
  assert.deepEqual(changed.rig, ["headOffset"]);
  assert.deepEqual(changed.sections, ["build"]);
  data.character.handle = "somebody";
  writeFileSync(fresh, JSON.stringify(data));
  await assert.rejects(compare, /Wrong character/);
  writeFileSync(fresh, "throw new Error('do not run')");
  await assert.rejects(compare, SyntaxError);
  const link = join(dir, "link.json");
  symlinkSync(original, link);
  await assert.rejects(comparisonInputs("w-s-bitcoin", original, link), /regular file/);
});
