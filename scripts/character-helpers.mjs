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
    ? block.split(/(?=^      \w+[:(]|^    \}|^  \};)/m) : block).flatMap(geometryParts);

const soleCells = /^          v\.fill\([^\n]+, sole\);\n(?:          v\.set\([^\n]+, sole\);\n){2}/m;

// Only the blank shell is shared. The face, markings and glow are
// applied afterwards by each builder, in its original order.
const geometryParts = block => {
  const start = "  const skullVox = (v, C) => {\n", last = "    v.set(5, 2, 6, C.shell);\n";
  // Take just the sole and two toe cells. Each builder supplies its own
  // colour, upper and leg, and some add the upper after the sole.
  if (block.startsWith("      gear(k) {") || block.startsWith("  const shoeSole = ")) {
    const sole = soleCells.exec(block);
    if (sole) return [block.slice(0, sole.index), sole[0], block.slice(sole.index + sole[0].length)];
  }
  if (!block.startsWith(start)) return suitParts(block);
  const end = block.indexOf(last);
  if (end < 0) return block;
  return [start, block.slice(start.length, end + last.length), block.slice(end + last.length)];
};

// The suit colours and upper sleeve belong to the owner. Only the cuff
// through the shoes can be a reference. Never index a partial gear method.
const suitParts = block => {
  if (!block.startsWith("      gear(k) {") && !block.startsWith("  const suitLimbs = ")) return block;
  const cuff = block.search(/^        sleeve\.fill\([^\n]+, shirt\);$/m);
  if (cuff < 0) return block;
  const end = block.search(/^      \},|^  \};/m);
  return end > cuff ? [block.slice(0, cuff), block.slice(cuff, end), block.slice(end)] : block;
};
const keyOf = block => {
  if (block.startsWith("    v.fill(0, 6, 0, 6, 0, 5, C.shell);")) return "headShell " + sourceOf(block);
  if (block.startsWith("          v.fill(") && soleCells.exec(block)?.[0] === block) return "shoeSole " + sourceOf(block);
  if (block.startsWith("        sleeve.fill(")) return "suitLimbs " + sourceOf(block);
  const name = /^  const (\w+) = /.exec(block)?.[1];
  if (helpers.has(name)) return name + " " + sourceOf(block);
  if (block.startsWith("      gear(k) {") && !/^      \},?$/m.test(block)) return null;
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
  return block.match(/^ */)[0] + marker + key + block.slice(block.trimEnd().length);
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

// Only checked-in builders and pinned recovery use the full library.
// Insert text so each declaration closes over the builder's own locals.
let parts;
export const expandCast = source => source.includes(marker)
  ? expandHelpers(source, parts ??= readFileSync(new URL("./character-parts.js", import.meta.url), "utf8"))
  : source;

// Recovery must still work with every local character mirror absent.
export const helperKeys = source => source.split("\n").filter(line => line.trim().startsWith(marker))
  .map(line => line.trim().slice(marker.length));
export const rebuildCast = (archived, compact) => personalSource(expandCast(archived), new Set(compact));
