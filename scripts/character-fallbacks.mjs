// Reproduce the reviewed offline cast from local personal repositories. No network,
// imports or evaluation of owner code. Only island policy can approve new bytes.
// node scripts/character-fallbacks.mjs [--write] <personal checkout> ...
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { parseManifest, characterPath } from "../worker/src/ooga-manifest.js";
import { checkBaked, sourceOf } from "./character-bake.mjs";
import { expandHelpers } from "./character-helpers.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const json = file => JSON.parse(readFileSync(file, "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const modulePath = "js/character-fits.js";
// The same reviewed index drives the owner's checklist and the offline tile crop.
export const chatFaces = () => {
  const window = {};
  runInNewContext(readFileSync(join(src, "ooga-chat/ooga-chat-faces.js"), "utf8"), { window });
  return window.BL.oogaChatFaces;
};
const reviewed = (label, bytes, expected) => {
  const hash = sha(bytes);
  if (hash !== expected) throw new Error(`${label} needs review (sha256 ${hash})`);
  return bytes;
};
// Preserve the original case-sensitive names for grip, key and icon
// choices. Equipment and the cleanroom resolve names in lower case.
const legacySection = legacy => {
  const rows = Object.entries(legacy).map(row => "    " + JSON.stringify(row));
  return `  BL.characterLegacy = new Map([
${rows.join(",\n")}
  ]);
  for (const [handle, entry] of BL.characterLegacy) BL.characterFits.set(handle.toLowerCase(), entry);
`;
};
const policy = (dir) => {
  const { characters, module, legacy } = json(join(dir, "character-fallbacks.json"));
  const sources = json(join(dir, "characters-baked", "sources.json"));
  if (!Object.keys(characters).length) throw new Error("Missing fallback approvals");
  for (const [handle, pin] of Object.entries(characters)) {
    const source = sources[handle];
    if (!Number.isSafeInteger(pin.ownerId) || !Number.isSafeInteger(pin.repositoryId)
      || source?.ownerId !== pin.ownerId || source.repositoryId !== pin.repositoryId)
      throw new Error(`Unreviewed owner for ${handle}`);
  }
  const names = new Set(Object.keys(characters).map(handle => handle.toLowerCase()));
  for (const handle of Object.keys(legacy)) {
    if (names.has(handle.toLowerCase())) throw new Error("Duplicate offline fitting for " + handle);
    names.add(handle.toLowerCase());
  }
  return { characters, module, sources, legacy };
};

// Every island and Chat build checks the island's own bytes before joining the cast.
// Return the checked source so the bundler uses exactly the bytes that passed.
export const verifyFallbacks = (dir = src) => {
  const { characters, module, legacy } = policy(dir), builders = new Map();
  const check = (path, expected) => {
    const file = join(dir, path);
    if (!lstatSync(file).isFile()) throw new Error(`Expected a regular file at ${path}`);
    return reviewed(path, readFileSync(file), expected);
  };
  if (!check(modulePath, module).toString("utf8").endsWith(legacySection(legacy) + "})();\n"))
    throw new Error("Stale legacy fittings in " + modulePath);
  for (const [handle, pin] of Object.entries(characters)) {
    const file = handle + ".js";
    builders.set(file, check("characters/" + file, pin.voxel).toString("utf8"));
    check("ooga-chat/art/" + handle.toLowerCase() + ".png", pin.portrait);
  }
  return builders;
};

export const fallbackFiles = (repos) => {
  const { characters: approved, module, sources, legacy } = policy(src);
  const locations = new Map(), files = new Map(), fits = [];
  for (const repo of repos) {
    const manifest = parseManifest(readFileSync(join(repo, "ooga.json"), "utf8"));
    for (const handle of manifest.characters) {
      if (!Object.hasOwn(approved, handle)) continue;
      if (locations.has(handle)) throw new Error(`Duplicate fallback for ${handle}`);
      locations.set(handle, dirname(join(repo, characterPath(manifest.standard, handle))));
    }
  }
  for (const [handle, pin] of Object.entries(approved)) {
    const dir = locations.get(handle), source = sources[handle];
    if (!dir) throw new Error(`Missing personal checkout for ${handle}`);
    const name = handle.toLowerCase(), login = source.repository.split("/")[0].toLowerCase();
    const asset = (key, path) => reviewed(handle + " " + key, readFileSync(join(dir, path)), pin[key]);
    const text = readFileSync(join(dir, "character.json"), "utf8"), problem = checkBaked(text);
    if (problem) throw new Error(`${handle} ${problem}`);
    const { character, made } = JSON.parse(text);
    const voxel = asset("voxel", "legacy/voxel.js");
    const builder = expandHelpers(readFileSync(join(dir, "src", handle + ".js"), "utf8"), voxel.toString("utf8"));
    if (character.handle !== handle || (character.github || handle).toLowerCase() !== login
      || made?.source !== sourceOf(builder))
      throw new Error(`Wrong owner or stale bake for ${handle}`);
    // A new live body may use a different fit or no shell at all. Never derive
    // the old body's pose from the latest revision of the owner's repository.
    const shell = JSON.parse(asset("shell", "legacy/shell.json"));
    const crown = JSON.parse(asset("crown", "legacy/fit.json"));
    const portrait = "art/" + name + ".png";
    files.set("characters/" + handle + ".js", voxel);
    files.set("ooga-chat/" + portrait, asset("portrait", "portrait.png"));
    fits.push([name, { portrait, helmetMinimum: pin.helmetMinimum, reviewedBody: pin.reviewedBody, crown, digest: pin.digest, shell }]);
  }
  // Keep literal local art paths visible to the standalone Chat asset hasher.
  files.set(modulePath, reviewed(modulePath, Buffer.from(`// Generated by scripts/character-fallbacks.mjs from reviewed personal files.
// Only the matching pre-profile bake uses the archived shell.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  BL.characterFits = new Map(${JSON.stringify(fits, null, 2).replaceAll("\n", "\n  ")});
${legacySection(legacy)}})();
`), module));
  return files;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), write = args[0] === "--write";
  const files = fallbackFiles(write ? args.slice(1) : args);
  for (const [path, bytes] of files) {
    const target = join(src, path);
    if (existsSync(target) && readFileSync(target).equals(bytes)) continue;
    if (!write) throw new Error(`Stale reviewed copy at src/${path}`);
    const temp = target + "." + process.pid + ".tmp";
    writeFileSync(temp, bytes, { flag: "wx" });
    renameSync(temp, target);
    console.log(`Updated src/${path}`);
  }
}
