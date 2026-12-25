// Recover an approved cast mirror from its historical files without the
// original local builder, generated Worker data, Chrome or a live publication.
// Output goes only to a new review directory. Never run the supplied source.
import { createHash } from "node:crypto";
import { constants, closeSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { MANIFEST_BYTES, parseManifest } from "../worker/src/ooga-manifest.js";
import { declaredIdentity } from "./character-identity.mjs";
import { checkArchiveOrigin } from "./character-fallbacks.mjs";
import { expandCast, rebuildCast } from "./character-helpers.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
export const digest = bytes => bytes ? createHash("sha256").update(bytes).digest("hex") : null;
export const outside = (repo, out) => {
  const parent = relative(realpathSync(repo), realpathSync(dirname(out)));
  if (parent !== ".." && !parent.startsWith(".." + sep)) throw new Error("Stage outside the personal checkout");
};
export const read = (path, limit, encoding = "utf8") => {
  if (!lstatSync(path).isFile()) throw new Error("Expected a regular file");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error("Expected a bounded regular file");
    return readFileSync(fd, encoding);
  } finally { closeSync(fd); }
};

export const reproduce = (handle, files, pin, cast = join(src, "characters")) => {
  for (const [name, key] of [["voxel.js", "voxel"], ["fit.json", "fit"], ["portrait.png", "portrait"]])
    if (digest(files.get(name)) !== pin[key]) throw new Error("Unreviewed archive file " + name);
  const others = readdirSync(cast).filter(f => f.endsWith(".js") && f !== handle + ".js")
    .map(f => expandCast(read(join(cast, f), 1024 * 1024)));
  const raw = rebuildCast(files.get("voxel.js").toString("utf8"), pin.compact, others);
  const source = expandCast(raw), identity = declaredIdentity(source);
  checkArchiveOrigin(handle, identity.github || identity.handle, pin);
  if (identity.handle !== handle || digest(raw) !== pin.builder || digest(source) !== pin.expanded)
    throw new Error("Cannot reproduce reviewed builder for " + handle);
  return raw;
};

export const stageMirror = (out, handle, files, pin) => {
  const raw = reproduce(handle, files, pin);
  mkdirSync(out);
  mkdirSync(join(out, "characters"));
  writeFileSync(join(out, "characters", handle + ".js"), raw, { flag: "wx" });
  for (const name of ["fit.json", "portrait.png"])
    if (files.has(name)) writeFileSync(join(out, name), files.get(name), { flag: "wx" });
  writeFileSync(join(out, "archive.json"), JSON.stringify({ [handle]: pin }, null, 2) + "\n", { flag: "wx" });
};

export const restoreArchive = (handle, repo, out, policy) => {
  outside(repo, out);
  if (!Object.hasOwn(policy.archives || {}, handle)) throw new Error("No approved archive for " + handle);
  const pin = policy.archives[handle];
  const manifest = parseManifest(read(join(repo, "ooga.json"), MANIFEST_BYTES).replace(/^\uFEFF/, ""));
  if (manifest.standard !== 2 || !manifest.characters.includes(pin.folder)) throw new Error("Wrong archive folder");
  let dir = repo;
  for (const part of ["character", pin.folder, "legacy"]) {
    dir = join(dir, part);
    if (!lstatSync(dir).isDirectory()) throw new Error("Expected an archive directory");
  }
  const files = new Map();
  for (const name of readdirSync(dir)) {
    if (!["voxel.js", "fit.json", "portrait.png"].includes(name)) throw new Error("Unexpected archive file");
    files.set(name, read(join(dir, name), 1024 * 1024, null));
  }
  stageMirror(out, handle, files, pin);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 5) throw new Error("Expected <handle> <checkout> <new-dir>");
  const policy = JSON.parse(readFileSync(join(src, "character-fallbacks.json"), "utf8"));
  restoreArchive(process.argv[2], process.argv[3], process.argv[4], policy);
}
