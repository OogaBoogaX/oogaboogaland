// Local authoring check for two owner-supplied JSON bakes. Accept only a
// known cast identity and never load a builder, write a repo or contact GitHub.
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkCharacter, digestOf } from "../worker/src/character-repos.js";
import { digest, read } from "./character-archive.mjs";
import { compareBakes } from "./character-migration.mjs";
import { ownerCast } from "./personal-ooga.mjs";

// Compare the actual meshes and local transforms. An exporter can renumber
// every node and geometry while leaving a hand and its pointing twin intact.
const surface = ({ pointing, tinted, ...mesh }) => mesh;
const grip = body => {
  const result = {};
  for (const key of ["armR", "armL", "forearmR", "forearmL", "fingersR", "fingersL", "club", "snack"]) {
    const node = body.nodes[body.parts[key]];
    const { position, rotation, quaternion, scale } = node;
    const mesh = body.geometries[node.geometry];
    result[key] = { position, rotation, quaternion, scale, mesh: surface(mesh) };
    if (key.startsWith("fingers"))
      result[key + ".pointing"] = mesh.pointing === undefined ? null : surface(body.geometries[mesh.pointing]);
  }
  return result;
};

const stance = body => ({ rootY: body.nodes[0].position[1], hip: body.build.hip, headOffset: body.build.headOffset });

export const comparisonInputs = async (login, original, fresh) => {
  const { handle } = ownerCast(login);
  const load = async file => {
    const bytes = read(file, globalThis.BL.characterBaked.LIMITS.bytes, null);
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const name = JSON.parse(json)?.character?.handle;
    if (!name || (name !== handle && name !== globalThis.BL.contributorIdentities.formerOf(login)))
      throw new Error("Wrong character for " + handle);
    const { text } = checkCharacter(json, name, login);
    return { text, digest: await digestOf(text), file: digest(bytes) };
  };
  const reference = await load(original), candidate = await load(fresh);
  const a = JSON.parse(reference.text), b = JSON.parse(candidate.text);
  const changed = (left, right) => [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter(key => !isDeepStrictEqual(left[key], right[key]));
  const report = {
    handle, sameFile: reference.file === candidate.file, reference: reference.digest, candidate: candidate.digest,
    sections: changed(a, b), rig: changed(a.build, b.build), grip: changed(grip(a), grip(b)),
    stance: { reference: stance(a), candidate: stance(b) }
  };
  return { handle, reference, candidate, report };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [login, original, fresh, out] = process.argv.slice(2);
  if (!out || process.argv.length !== 6) throw new Error("Expected <login> <reference.json> <fresh.json> <new-dir>");
  const { handle, reference, candidate, report } = await comparisonInputs(login, original, fresh);
  const { differences, sheet, samples } = await compareBakes(handle, reference, candidate);
  mkdirSync(out);
  writeFileSync(join(out, "comparison.png"), Buffer.from(sheet.split(",")[1], "base64"), { flag: "wx" });
  writeFileSync(join(out, "report.json"), JSON.stringify({ ...report, differences, samples }, null, 2) + "\n", { flag: "wx" });
  console.log(handle, differences.length ? "review sample differences" : "sampled views and poses match",
    report.sameFile ? "· identical files" : "· files differ, review report.json");
  if (differences.length) process.exitCode = 1;
}
