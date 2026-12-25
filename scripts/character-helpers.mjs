// Resolve exact declarations before building or baking. Keeping made.source
// stable preserves the wardrobe and head fittings reviewed for that source.
import { readFileSync } from "node:fs";
import { sourceOf } from "./character-bake.mjs";

const helpers = new Set(["b", "onHead", "byH", "arms", "legs", "loft", "plate", "collar", "pl", "snapback", "belt",
  "legVox", "armVox", "torsoVox", "fingerVox", "handleVox", "freeVox", "pairVox", "flameVox",
  "twins", "modelled", "AXE", "U", "GLYPHS", "CROWN", "SHAPE", "CHUK_PALETTE", "STICK", "CHUK_TRAIL", "CHAIN_Y", "FLAME_GLOW"]);
const marker = "// OBL helper ";

// Match the existing layout without evaluating any code. Within dress,
// keep each property's trailing comma and leave the owner's skull in place.
const blocks = source => source.split(/(?=^  (?:const |function |BL\.characters\.add\())/m).flatMap(block =>
  block.startsWith("  const dress = {") || (block.startsWith("  BL.characters.add(") && block.includes("\n    dress: {"))
    ? block.split(/(?=^      \w+[:(]|^    \}|^  \};)/m) : block);
const keyOf = block => {
  const name = /^  const (\w+) = /.exec(block)?.[1];
  if (helpers.has(name)) return name + " " + sourceOf(block);
  const method = /^      (gear|club|tint|extras)(?:\(k\) \{|: \(k[,)])/.exec(block)?.[1];
  return method ? method + " " + sourceOf(block) : null;
};

export const sharedHelpers = sources => {
  const seen = new Set(), shared = new Set();
  for (const source of sources) {
    for (const key of new Set(blocks(source).map(keyOf))) {
      if (!key) continue;
      if (seen.has(key)) shared.add(key);
      seen.add(key);
    }
  }
  return shared;
};

export const personalSource = (source, shared) => blocks(source).map(block => {
  const key = keyOf(block);
  if (!shared.has(key)) return block;
  return (block.startsWith("      ") ? "      " : "  ") + marker + key + block.slice(block.trimEnd().length);
}).join("");

export class HelperReferenceError extends Error {}

// For personal authoring, pass only this handle's expanded fallback. No
// paths or code in markers. Missing, duplicated or edited references fail.
export const expandHelpers = (source, fallback) => {
  if (!source.includes(marker)) return source;
  const available = new Map();
  for (const block of blocks(fallback)) {
    const key = keyOf(block);
    if (key) available.set(marker + key, block.trimEnd());
  }
  return source.split("\n").map(line => {
    if (!line.includes(marker)) return line;
    const key = line.trim(), block = available.get(key);
    if (!block) throw new HelperReferenceError("Unknown or changed OBL helper. Check the reviewed cast revision.");
    available.delete(key);
    return block + (line.endsWith("\r") ? "\r" : "");
  }).join("\n");
};

// Only checked-in island builders can draw from the full library. Read it
// as text so each declaration still closes over the builder's own locals.
let parts;
export const expandCast = source => source.includes(marker)
  ? expandHelpers(source, parts ??= readFileSync(new URL("./character-parts.js", import.meta.url), "utf8"))
  : source;

// A reviewed archive can outlive its local mirror. Recover short shared
// declarations from the other reviewed builders and large ones from OBL.
export const helperKeys = source => source.split("\n").filter(line => line.trim().startsWith(marker))
  .map(line => line.trim().slice(marker.length));
export const rebuildCast = (archived, compact, others) => {
  const library = readFileSync(new URL("./character-parts.js", import.meta.url), "utf8");
  const source = expandHelpers(archived, [library, ...others].join("\n"));
  return personalSource(source, new Set(compact));
};
