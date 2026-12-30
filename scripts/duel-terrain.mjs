// Bake rock cells and permanent cave frames from the hub. The Worker never runs
// the mesh builder. Regenerate after terrain, cave, bridge or factory roof changes.
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = name => readFileSync(new URL("../src/js/" + name + ".js", import.meta.url), "utf8");
const target = new URL("../worker/src/duel-terrain.gen.js", import.meta.url);
const window = { location: { search: "" } };
for (const name of ["math", "compact-geometry", "scene", "models", "convex", "terrain", "caves", "sign-glyphs", "hub-models",
  "build-tasks", "pool-layout", "pool-models", "timechain-models", "repo-island-models", "bifrost-models", "bifrost-gate", "bifrost-isle"])
  runInNewContext(source(name), { window, URLSearchParams }, { filename: name + ".js" });
// The options the hub builds its own island with. No page, browser assets
// or external input. A changed declaration below must stop this bake.
const hub = source("scene-hub");
const build = window.BL.terrain.islandSnapshotSteps(window.BL.caves.islandOptions());
let result = build.next();
while (!result.done) result = build.next();
const snapshot = result.value;
const island = window.BL.terrain.finishIsland(snapshot);
const { cutawaySource: { grid: { at }, ...grid }, mouths } = island;

// Only the main island ends of bridgeDoor() belong to this authority. Ask
// the builders where they put them, retaining no islet meshes in Room.
const { bifrostIsle, repoIslandModels, terrain: { TIMECHAIN, POOL_APPROACH } } = window.BL;
const leaveStep = Number(hub.match(/const LEAVE_STEP = (\d+)/)[1]);
const sides = JSON.parse(hub.match(/const NAVIGATION_SIDES = (\[[^\]]+\])/)[1]);
const depths = JSON.parse(hub.match(/const NAVIGATION_DEPTHS = (\[[^\]]+\])/)[1]);
function bridge(bearing, distance) {
  const x = Math.sin(bearing), z = -Math.cos(bearing);
  return { x: x * (distance - leaveStep), z: z * (distance - leaveStep), yaw: Math.atan2(x, z) };
}
const pass = bifrostIsle.spot(island);
const repos = repoIslandModels.spot(island).z + repoIslandModels.bridge().from +
  Number(source("repo-island").match(/bridgeEnds: \{ from: world\(0, 0, bridge\.from \+ ([\d.]+)\)/)[1]);
const returns = {
  "leave-sphere": bridge(TIMECHAIN.bearing, TIMECHAIN.to),
  "leave-repos": bridge(Math.PI, repos),
  "leave-bifrost": bridge(bifrostIsle.AXIS.bearing, pass.dist - pass.head.zIn),
  "leave-rainforest": bridge(POOL_APPROACH.bearing, POOL_APPROACH.to)
};

// A plane bank shared across columns makes the partially cut window
// voxels and the two layers of ramp prisms practical in the Worker.
// Per populated column store its place in its row, piece count and each
// piece's length followed by indices into the bank, all unsigned 16-bit
// values. A row's first run and first piece let the Worker unpack it alone.
const bank = [], ids = new Map(), parts = [], rows = [];
function plane(x, y, z, d) {
  const key = [x, y, z, d].map(Math.fround).join(",");
  if (!ids.has(key)) {
    ids.set(key, bank.length / 4);
    bank.push(x, y, z, d);
  }
  parts.push(ids.get(key));
}
const { windowSightRefs, windowSightPlanes, rampSight } = snapshot;
// The stepped floor under a ramp prism, in the low byte as terrain.js hallFloor reads it.
const base = (layer, col) => grid.origin.y + (layer.cavities[col] & 255) * grid.unit;
for (let col = 0; col < snapshot.sightColumnWork.length; col++) {
  if (col % grid.sz === 0) rows.push(0, parts.length);
  if (!snapshot.sightColumnWork[col]) continue;
  const start = parts.length;
  parts.push(col % grid.sz, 0);
  for (let piece = grid.windows.first[col]; piece < grid.windows.first[col + 1]; piece++) {
    parts[start + 1]++;
    parts.push(grid.windows.sightCount[piece]);
    for (let i = 0; i < grid.windows.sightCount[piece]; i++) {
      const k = windowSightRefs[grid.windows.sightOffset[piece] + i] * 4;
      plane(windowSightPlanes[k], windowSightPlanes[k+1], windowSightPlanes[k+2], windowSightPlanes[k+3]);
    }
  }
  for (const layer of grid.rampLayers) {
    const range = layer.ranges[col];
    for (let i = 0; i < (range & 3); i++) {
      const at = ((range >>> 2) + i) * 17;
      if (!Number.isFinite(rampSight[at + 16])) continue;
      parts[start + 1]++;
      parts.push(5);
      for (let j = 0; j < 4; j++) {
        const k = at + j * 4;
        plane(rampSight[k], rampSight[k+1], rampSight[k+2], rampSight[k+3]);
      }
      plane(0, -1, 0, -base(layer, col));
    }
  }
}
if (parts.some(n => n < 0 || n > 65535 || !Number.isInteger(n))) throw new Error("Terrain fragment index overflow");
if (!bank.every(Number.isFinite)) throw new Error("Terrain fragment without a plane");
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
  if (!z) rows[x * 2] = data.length;
  const spans = [];
  let filled = false;
  for (let y = 0; y <= grid.sy; y++) {
    const rock = y < grid.sy && !!at((x * grid.sy + y) * grid.sz + z);
    if (rock !== filled) { spans.push(y); filled = rock; }
  }
  const next = spans.join(",");
  if (z && key === next && data[last] < 255) data[last]++;
  else { key = next; last = data.length; data.push(1, spans.length, ...spans); }
}
rows.push(data.length, parts.length);
const { sx, sy, sz, unit, origin } = grid;
// Nine decimals: a sine's last bit can differ between machines, and --check compares the text.
const json = value => JSON.stringify(value, (key, v) => typeof v === "number" ? Number(v.toFixed(9)) : v);
// The exterior openings are the places where a player on either HQ
// floor can pass into the public air without walking up an entrance ramp.
const hq = island.headquarters;
const exits = {
  windows: hq.windows.map(w => [Math.sin(w.angle), Math.cos(w.angle), w.sill, w.width / 2, w.height, !!w.basement, Math.hypot(w.x, w.z)]),
  bays: [...hq.outlooks, ...hq.balconies, ...hq.basement.outlooks, ...hq.basement.balconies]
    .map(b => [b.startAngle, b.endAngle, b.floor])
};
const output = "// Generated by scripts/duel-terrain.mjs. Full rock cells and static cave masonry.\n" +
  "export const grid = " + json({ sx, sy, sz, unit, origin, gate: island.gate, returns, leaveStep, sides, depths }) + ";\n" +
  "export const exits = " + json(exits) + ";\n" +
  "export const runs = " + JSON.stringify(Buffer.from(data).toString("base64")) + ";\n" +
  "export const pieces = " + encode(parts, 2, "writeUInt16LE") + ";\n" +
  "export const rows = " + json(rows) + ";\n" +
  "export const planes = " + encode(bank, 4, "writeFloatLE") + ";\n" +
  "export const masonry = " + json(masonry) + ";\n" + collision + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== output) throw new Error("The island changed: run node scripts/duel-terrain.mjs");
  // Compare short rays inside partial cells with the actual game query.
  // Keep them away from the additional freestanding doorway masonry. Their
  // uneven lengths keep them from ending exactly on a sloping face, where
  // 32-bit planes and the game's 64-bit ones may round to different sides.
  const { rockClear } = await import("../worker/src/duel-sight.js");
  const checks = [0, 0], blocked = [0, 0];
  for (let col = 0; col < snapshot.sightColumnWork.length; col += 13) {
    if (!snapshot.sightColumnWork[col]) continue;
    const x = origin.x + (Math.floor(col / sz) + .4517) * unit, z = origin.z + (col % sz + .3823) * unit;
    if (masonry.some(m => Math.abs(x - m.x) < 4 && Math.abs(z - m.z) < 4)) continue;
    function compare(y, type) {
      const ray = [x, y + .0107, z, x + .0313, y + .2111, z + .0419];
      const clear = island.sightClearAt(...ray);
      if (clear !== rockClear(...ray)) throw new Error("Partial terrain sight mismatch at " + ray.join(","));
      checks[type]++;
      if (!clear) blocked[type]++;
    }
    for (let piece = grid.windows.first[col]; piece < grid.windows.first[col + 1]; piece++) {
      compare(grid.windows.minY[piece], 0);
      compare(grid.windows.minY[piece] + unit - .05, 0);
    }
    for (const layer of grid.rampLayers) if (layer.ranges[col]) {
      // An upward ray starting on the stepped base can begin inside
      // every prism. Include an air sample over the sloping top too.
      compare(base(layer, col), 1);
      compare(base(layer, col) + 2 * unit, 1);
    }
  }
  if (blocked.some((n, i) => !n || checks[i] <= n))
    throw new Error("Missing solid or open partial sight coverage " + JSON.stringify({ checks, blocked }));
} else writeFileSync(target, output);
