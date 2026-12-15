// The terrain construction worker (on in the staged site where the hub is kept; ?terrainworker=1 or 0 forces it). Its complete content hash also keys persistent snapshots.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const hash = source => createHash("sha256").update(source).digest("hex");
export const writeTerrainWorker = (root, out) => {
  const read = name => readFileSync(join(root, "src/js", name), "utf8");
  // Both startup paths use terrain.js. A change to the builder or snapshot
  // validation keys a new cache entry through the complete worker source hash.
  const adapter = read("terrain-snapshot.js");
  // The Worker stores its snapshot through terrain-cache.js, so that file is part of it (and of its hash).
  const names = ["math.js", "scene.js", "models.js", "convex.js", "terrain.js", "terrain-cache.js", "terrain-worker.js"];
  const source = `"use strict";\nconst window = self;\n// adapter ${hash(adapter)}\n${names.map(read).join("\n\n")}\n`;
  const build = hash(source), name = `terrain-worker-${build.slice(0, 16)}.js`;
  mkdirSync(join(out, "js"), { recursive: true }); writeFileSync(join(out, "js", name), source);
  return { build, url: `/js/${name}` };
};
