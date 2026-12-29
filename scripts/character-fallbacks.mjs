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
import { decode } from "./distribution-icons.mjs";
import { declaredIdentity } from "./character-identity.mjs";
import { LOGIN } from "../worker/src/contributor-policy.js";
import { expandCast, expandHelpers, helperKeys, personalSource } from "./character-helpers.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const json = file => JSON.parse(readFileSync(file, "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const modulePath = "js/character-fits.js";
// The same reviewed index drives the owner's checklist and the offline tile crop.
export const chatFaces = (dir = src) => {
  const window = {};
  runInNewContext(readFileSync(join(dir, "ooga-chat/ooga-chat-faces.js"), "utf8"), { window });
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
  const { characters, module, legacy, archives = {} } = json(join(dir, "character-fallbacks.json"));
  const sources = json(join(dir, "characters-baked", "sources.json"));
  if (!Object.keys(characters).length) throw new Error("Missing fallback approvals");
  for (const [handle, pin] of Object.entries(characters)) {
    const source = sources[handle];
    if (!Number.isSafeInteger(pin.ownerId) || !Number.isSafeInteger(pin.repositoryId)
      || source?.ownerId !== pin.ownerId || source.repositoryId !== pin.repositoryId)
      throw new Error(`Unreviewed owner for ${handle}`);
  }
  const names = new Set(Object.keys(characters).map(handle => handle.toLowerCase()));
  const sealed = new Set(names);
  for (const handle of Object.keys(legacy)) {
    if (names.has(handle.toLowerCase())) throw new Error("Duplicate offline fitting for " + handle);
    names.add(handle.toLowerCase());
  }
  if (!archives || typeof archives !== "object" || Array.isArray(archives)) throw new Error("Invalid archive policy");
  for (const handle of Object.keys(archives)) {
    if (!LOGIN.test(handle) || Object.hasOwn(sources, handle) || sealed.has(handle.toLowerCase()))
      throw new Error("Invalid archive handle " + handle);
    sealed.add(handle.toLowerCase());
  }
  return { characters, module, sources, legacy, archives };
};

// A historical Chat tile can move in a regenerated atlas. Bind only its
// own pixels. Never decode a personal PNG here, only OBL's bundled sheet.
export const archiveTile = (handle, dir = src) => {
  const { size, columns, fallback, cells } = chatFaces(dir);
  const key = handle.toLowerCase();
  if (!Object.hasOwn(cells, key)) return null;
  const index = cells[key];
  const { w, h, px } = decode(readFileSync(join(dir, "ooga-chat/art/ooga-faces.png")));
  if (size !== 80 || !Number.isInteger(index) || index < 0 || index >= fallback
    || w !== columns * size || h !== Math.ceil((fallback + 1) / columns) * size)
    throw new Error("Invalid Chat atlas for " + handle);
  const hash = createHash("sha256");
  for (let y = 0; y < size; y++) {
    const offset = ((Math.floor(index / columns) * size + y) * w + index % columns * size) * 4;
    hash.update(px.subarray(offset, offset + size * 4));
  }
  return hash.digest("hex");
};

// Only maintainers supply provenance. It never grants a personal repository
// permission to change the approved fallback or any equipment permissions.
export const checkArchiveOrigin = (handle, login, origin) => {
  const { ownerId, repositoryId, repository, commit } = origin;
  const { accountForHandle, accountForId } = globalThis.BL.accountIdentities;
  const account = accountForHandle(handle), known = accountForId(ownerId);
  if (![ownerId, repositoryId].every(n => Number.isSafeInteger(n) && n > 0)
    || (known && known !== account) || (account && account.id !== ownerId) || typeof commit !== "string" || !/^[a-f0-9]{40}$/.test(commit)
    || typeof repository !== "string" || !/^[a-z0-9-]+\/[a-z0-9_.-]{1,100}$/i.test(repository)
    || repository.split("/")[0].toLowerCase() !== login.toLowerCase())
    throw new Error("Unreviewed archive origin for " + handle);
  return { ownerId, repositoryId, repository, commit };
};

// Every island and Chat build checks the island's own bytes before joining the cast.
// Return the checked source so the bundler uses exactly the bytes that passed.
export const verifyFallbacks = (dir = src) => {
  const { characters, module, legacy, archives } = policy(dir), builders = new Map();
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
  for (const [handle, pin] of Object.entries(archives)) {
    const file = handle + ".js", raw = check("characters/" + file, pin.builder);
    const source = expandCast(raw.toString("utf8")), identity = declaredIdentity(source);
    checkArchiveOrigin(handle, identity.github || identity.handle, pin);
    const fit = legacy[handle]?.fit, tile = archiveTile(handle, dir);
    if (identity.handle !== handle || sha(source) !== pin.expanded || !Array.isArray(pin.helpers)
      || sha(personalSource(source, new Set(pin.helpers))) !== pin.voxel
      || JSON.stringify(pin.compact) !== JSON.stringify(helperKeys(raw.toString("utf8")))
      || (fit ? sha(JSON.stringify(fit, null, 2) + "\n") : null) !== pin.fit
      || tile !== pin.tile || (tile ? !/^[a-f0-9]{64}$/.test(pin.portrait) : pin.portrait !== null))
      throw new Error("Stale reviewed archive for " + handle);
    builders.set(file, source);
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
