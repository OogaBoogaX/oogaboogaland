// Local authoring only. The reviewed fallback already holds these shared
// routines. Refer to exact declarations so re-baking preserves made.source
// and therefore the wardrobe and head fittings reviewed for that source.
import { sourceOf } from "./character-bake.mjs";

const helpers = new Set(["b", "onHead", "byH", "arms", "legs", "loft", "plate", "collar", "pl", "snapback", "belt",
  "legVox", "armVox", "torsoVox", "fingerVox", "handleVox", "freeVox", "pairVox", "flameVox",
  "twins", "modelled", "AXE", "U", "GLYPHS", "CROWN", "SHAPE", "CHUK_PALETTE", "STICK", "CHUK_TRAIL", "CHAIN_Y", "FLAME_GLOW"]);
const marker = "// OBL helper ";

// Only the outer declarations in the cast's existing layout. Leave any
// differently written code alone. No parsing or execution of owner code.
const blocks = source => source.split(/(?=^  (?:const |function |BL\.characters\.add\())/m);
const keyOf = block => {
  const name = /^  const (\w+) = /.exec(block)?.[1];
  return helpers.has(name) ? name + " " + sourceOf(block) : null;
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
  return shared.has(key) ? "  " + marker + key + block.slice(block.trimEnd().length) : block;
}).join("");

export class HelperReferenceError extends Error {}

// Use only this handle's reviewed fallback. A marker supplies neither a
// path nor code. Missing, duplicated or edited references stop the preview.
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
