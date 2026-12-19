// Bake rock cells and permanent cave frames from the hub. The Worker never runs
// the mesh builder. Regenerate after terrain, library or factory roof changes.
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = name => readFileSync(new URL("../src/js/" + name + ".js", import.meta.url), "utf8");
const target = new URL("../worker/src/duel-terrain.gen.js", import.meta.url);
const window = {};
for (const name of ["math", "scene", "models", "convex", "terrain", "caves", "sign-glyphs", "hub-models"])
  runInNewContext(source(name), { window }, { filename: name + ".js" });
// Read the hub's own deterministic construction options. No page, browser
// assets or external input. A changed declaration must stop this bake.
const hub = source("scene-hub");
const seed = Number(hub.match(/const SEED = (\d+);/)[1]);
const nook = runInNewContext(hub.match(/const LIBRARY = (\(\(\) => \{[\s\S]+?\}\)\(\));/)[1]);
const roof = runInNewContext("(" + source("factory-models").match(/const ROOF_TUBE = (\{[^}]+\});/)[1] + ")");
const factory = window.BL.caves.slots.find(slot => slot.status === "open" && slot.scene === "factory");
const build = window.BL.terrain.islandSnapshotSteps({ seed, nook, roofHole: factory && { id: factory.id, ...roof } });
let result = build.next();
while (!result.done) result = build.next();
const snapshot = result.value;
const island = window.BL.terrain.finishIsland(snapshot);
const { cutawaySource: grid, mouths } = island;

// Only the main island ends of bridgeDoor() belong to this authority. Run
// the same rim searches as the builders, retaining no islet meshes in Room.
const { TIMECHAIN, POOL_APPROACH } = window.BL.terrain;
const leaveStep = Number(hub.match(/const LEAVE_STEP = (\d+)/)[1]);
const sides = JSON.parse(hub.match(/const NAVIGATION_SIDES = (\[[^\]]+\])/)[1]);
const depths = JSON.parse(hub.match(/const NAVIGATION_DEPTHS = (\[[^\]]+\])/)[1]);
function bridge(bearing, distance) {
  const x = Math.sin(bearing), z = -Math.cos(bearing);
  return { x: x * (distance - leaveStep), z: z * (distance - leaveStep), yaw: Math.atan2(x, z) };
}
const DIR = { x: Math.sin(TIMECHAIN.bearing), z: -Math.cos(TIMECHAIN.bearing) };
const sphereRim = runInNewContext(source("timechain-models").match(/let rim = [^;]+;\s*while \(rim [^;]+;/)[0] + " rim", { island, DIR });
const reposRim = runInNewContext(source("repo-island-models").match(/let rim = [^;]+;\s*while \(rim [^;]+;/)[0] + " rim", { island });
const bifrost = source("bifrost-isle");
const AXIS = runInNewContext("(" + bifrost.match(/const AXIS = (\{[^}]+\});/)[1] + ")");
const back = Number(bifrost.match(/const HEAD = \{ back: ([\d.]+)/)[1]);
const bifrostRim = runInNewContext(bifrost.match(/let rim = AXIS.from;\s*while \(ground[^;]+;/)[0] + " rim", {
  AXIS, ground: a => island.surfaceAt(Math.sin(AXIS.bearing) * a, -Math.cos(AXIS.bearing) * a)
});
const returns = {
  "leave-sphere": bridge(TIMECHAIN.bearing, sphereRim - 1),
  "leave-repos": bridge(Math.PI, reposRim),
  "leave-bifrost": bridge(AXIS.bearing, bifrostRim - back),
  "leave-rainforest": bridge(POOL_APPROACH.bearing, POOL_APPROACH.to)
};

// A plane bank shared across columns makes the partially cut window
// voxels and the two layers of ramp prisms practical in the Worker.
// Per populated column store its index, piece count and each piece's
// length followed by indices into the bank, all unsigned 16-bit values.
const bank = [], ids = new Map(), parts = [];
function plane(x, y, z, d) {
  const key = [x, y, z, d].map(Math.fround).join(",");
  if (!ids.has(key)) {
    ids.set(key, bank.length / 4);
    bank.push(x, y, z, d);
  }
  parts.push(ids.get(key));
}
const { windowSightRefs, windowSightPlanes, rampSight } = snapshot;
for (let col = 0; col < snapshot.sightColumnWork.length; col++) {
  if (!snapshot.sightColumnWork[col]) continue;
  const start = parts.length;
  parts.push(col, 0);
  for (const piece of grid.windows[col] || []) {
    parts[start + 1]++;
    parts.push(piece.sightCount);
    for (let i = 0; i < piece.sightCount; i++) {
      const k = windowSightRefs[piece.sightOffset + i] * 4;
      plane(windowSightPlanes[k], windowSightPlanes[k+1], windowSightPlanes[k+2], windowSightPlanes[k+3]);
    }
  }
  for (const layer of grid.rampLayers) {
    const range = layer.ranges[col];
    for (let i = 0; i < (range & 3); i++) {
      const base = ((range >>> 2) + i) * 17;
      if (!Number.isFinite(rampSight[base + 16])) continue;
      parts[start + 1]++;
      parts.push(5);
      for (let j = 0; j < 4; j++) {
        const k = base + j * 4;
        plane(rampSight[k], rampSight[k+1], rampSight[k+2], rampSight[k+3]);
      }
      plane(0, -1, 0, (layer.offset - ((layer.cavities[col] >> 4) & 63)) * grid.unit);
    }
  }
}
if (parts.some(n => n < 0 || n > 65535 || !Number.isInteger(n))) throw new Error("Terrain fragment index overflow");
function encode(values, bytes, put) {
  const buffer = Buffer.alloc(values.length * bytes);
  for (let i = 0; i < values.length; i++) buffer[put](values[i], i * bytes);
  return JSON.stringify(buffer.toString("base64"));
}

// The hub's own grippable slabs, in each doorway's frame. Include only
// permanent masonry, never a door that can open or move during play.
const masonry = [];
const portal = Number(hub.match(/const PORTAL_Z = ([\d.]+),/)[1]);
const drop = Number(hub.match(/const RIM_SEAM_DROP = ([\d.]+);/)[1]);
const { caveMouthRim, sealedCaveFace } = window.BL.hubModels;
for (const m of mouths) {
  const slot = window.BL.caves.slots.find(s => s.id === m.id);
  if (!slot) throw new Error("Missing slot for " + m.id);
  const boxes = [];
  function add(model, y, z) {
    const b = model.climbBoxes;
    for (let i = 0; i < b.length; i += 6)
      boxes.push(b[i], b[i + 1] + y, b[i + 2] + z, b[i + 3], b[i + 4] + y, b[i + 5] + z);
  }
  const hq = slot.status === "headquarters";
  add(caveMouthRim(hq ? 1 : 0), m.floorY - (hq ? 0 : drop), portal);
  if (hq) add(caveMouthRim(2), m.floorY - drop, portal);
  if (slot.status === "dark") add(sealedCaveFace(0), m.floorY, .52);
  masonry.push({ id: m.id, x: m.x, z: m.z, c: Math.cos(m.ry), s: Math.sin(m.ry), boxes });
}
// Reuse the game's own allocation-free swept cylinder against a box without
// pulling the browser mesh builder into the Worker bundle.
const collision = source("terrain").match(/const segmentRectangle = [\s\S]+?const segmentBoxClear = [\s\S]+?\n  \};/)[0]
  .replace("const segmentBoxClear =", "export const segmentBoxClear =");

// One run of identical columns = repeat count, number of interval bytes,
// then [bottom, top) byte pairs in increasing y. Empty air takes two bytes.
if (grid.sy > 255) throw new Error("Terrain no longer fits a byte");
const data = [];
let last = -1, key = "";
for (let x = 0; x < grid.sx; x++) for (let z = 0; z < grid.sz; z++) {
  const spans = [];
  let filled = false;
  for (let y = 0; y <= grid.sy; y++) {
    const rock = y < grid.sy && !!grid.data[(x * grid.sy + y) * grid.sz + z];
    if (rock !== filled) { spans.push(y); filled = rock; }
  }
  const next = spans.join(",");
  if (last >= 0 && key === next && data[last] < 255) data[last]++;
  else { key = next; last = data.length; data.push(1, spans.length, ...spans); }
}
const { sx, sy, sz, unit, origin } = grid;
const output = "// Generated by scripts/duel-terrain.mjs. Full rock cells and static cave masonry.\n" +
  "export const grid = " + JSON.stringify({ sx, sy, sz, unit, origin, gate: island.gate, returns, leaveStep, sides, depths }) + ";\n" +
  "export const runs = " + JSON.stringify(Buffer.from(data).toString("base64")) + ";\n" +
  "export const pieces = " + encode(parts, 2, "writeUInt16LE") + ";\n" +
  "export const planes = " + encode(bank, 4, "writeFloatLE") + ";\n" +
  "export const masonry = " + JSON.stringify(masonry) + ";\n" + collision + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== output) throw new Error("Regenerate duel terrain");
  // Compare short rays inside partial cells with the actual game query.
  // Keep them away from the additional freestanding doorway masonry.
  const { rockClear } = await import("../worker/src/duel-sight.js");
  const checks = [0, 0], blocked = [0, 0];
  for (let col = 0; col < snapshot.sightColumnWork.length; col += 13) {
    if (!snapshot.sightColumnWork[col]) continue;
    const x = origin.x + (Math.floor(col / sz) + .45) * unit, z = origin.z + (col % sz + .38) * unit;
    if (masonry.some(m => Math.abs(x - m.x) < 4 && Math.abs(z - m.z) < 4)) continue;
    function compare(y, type) {
      const ray = [x, y + .01, z, x + .03, y + .21, z + .04];
      const clear = island.sightClearAt(...ray);
      if (clear !== rockClear(...ray)) throw new Error("Partial terrain sight mismatch at " + ray.join(","));
      checks[type]++;
      if (!clear) blocked[type]++;
    }
    for (const piece of grid.windows[col] || []) {
      compare(piece.minY, 0);
      compare(piece.maxY - .05, 0);
    }
    for (const layer of grid.rampLayers) if (layer.ranges[col]) {
      // An upward ray starting on the stepped base can begin inside
      // every prism. Include an air sample over the sloping top too.
      const base = (((layer.cavities[col] >> 4) & 63) - layer.offset) * unit;
      compare(base, 1);
      compare(base + 2 * unit, 1);
    }
  }
  if (blocked.some((n, i) => !n || checks[i] <= n))
    throw new Error("Missing solid or open partial sight coverage " + JSON.stringify({ checks, blocked }));
} else writeFileSync(target, output);
