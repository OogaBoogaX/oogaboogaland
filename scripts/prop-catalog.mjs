// Run after npm run build. Capture the loose pieces and the fixed surfaces
// under a player's feet from the same offline visit to the built hub.
import { readFileSync, writeFileSync } from "node:fs";
import { dispose, launch } from "../test/browser.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || args.length && args[0] !== "--check")
  throw new Error("Usage: node scripts/prop-catalog.mjs [--check]");
const output = new URL("../worker/src/prop-catalog.js", import.meta.url);
const scenery = new URL("../worker/src/scenery-catalog.gen.js", import.meta.url);
const page = new URL("../oogaboogaland.html", import.meta.url);
page.search = "debug=1&nosim=1&net=0&pos=0&welcome=0&hour=12&time=1200&day=80&rain=0&solo=1&islandworld=0&bananas=0";

// Install before the classic scripts run. Keep the real world and every
// original call intact. Only the hub's debug handle selects the captured list.
function capture() {
  const worlds = new WeakMap();
  window.BL = {};
  Object.defineProperty(window.BL, "physics", {
    configurable: true,
    set(api) {
      Object.defineProperty(window.BL, "physics", { configurable: true, writable: true, enumerable: true, value: api });
      const create = api.create;
      api.create = options => {
        const world = create(options), add = world.addPiece, list = [];
        worlds.set(world, list);
        world.addPiece = piece => {
          const i = add(piece);
          const { bounds, x, y, z, yaw, tag } = piece;
          list[i] = { bounds: Array.from(bounds), x, y, z, yaw, tag };
          return i;
        };
        return world;
      };
    }
  });
  window.readHubPieces = () => {
    const hub = BL.scenes.hub.debug.physics;
    const pieces = worlds.get(hub);
    if (!pieces || !pieces.length || pieces.length !== hub.count) throw new Error("Incomplete hub body list");
    const replay = BL.physics.create({ ground: () => 0 });
    for (const p of pieces) {
      if (!p || p.bounds.length !== 6 || ![...p.bounds, p.x, p.y, p.z, p.yaw].every(Number.isFinite) ||
          typeof p.tag !== "string") throw new Error("Unexpected loose piece");
      replay.addPiece(p);
    }
    const signature = hub.signature();
    if (replay.signature() !== signature) throw new Error("Loose piece signature mismatch");
    return { pieces, signature };
  };
}

// Capture only upward faces from the walking shells, including one-way
// leaf surfaces. Keep one indexed mesh per model and each placement's
// world transform. All these solids are upright, with arbitrary yaw.
function readScenery() {
  const { root, debug } = BL.scenes.hub, solids = debug.headquarters.solids.props;
  const ids = new Map(), meshes = [], placements = [];
  const doors = [debug.arcadeEntrance.door, debug.labDoor.door];
  function meshOf(geometry) {
    const shape = BL.solidProps.prepare(geometry);
    if (ids.has(shape)) return ids.get(shape);
    const v = shape.vertices, t = shape.triangles, points = new Map(), vertices = [], indices = [];
    function vertex(i) {
      const key = v[i] + "," + v[i + 1] + "," + v[i + 2];
      if (!points.has(key)) {
        points.set(key, points.size);
        vertices.push(v[i], v[i + 1], v[i + 2]);
      }
      indices.push(points.get(key));
    }
    for (let k = 0; k < t.length; k += 3) {
      const a = t[k], b = t[k + 1], c = t[k + 2];
      const ny = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]);
      if (ny <= 1e-10) continue;
      vertex(a); vertex(b); vertex(c);
    }
    if (points.size > 65536 || !vertices.every(Number.isFinite)) throw new Error("Invalid support mesh");
    ids.set(shape, meshes.length);
    meshes.push({ vertices, indices });
    return ids.get(shape);
  }
  function add(node, m = node.world) {
    if (m[1] || m[9] || m[4] || m[6] || !(m[5] > 0)) throw new Error("Tilted mainland prop");
    const id = meshOf(node.geometry), v = meshes[id].vertices;
    if (!v.length) return;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) {
      const value = m[j] * v[i] + m[4+j] * v[i+1] + m[8+j] * v[i+2] + m[12+j];
      box[j] = Math.min(box[j], value);
      box[j+3] = Math.max(box[j+3], value);
    }
    placements.push({ id, box, transform: [m[0], m[2], m[5], m[8], m[10], m[12], m[13], m[14]] });
  }
  BL.scene.traverseVisible(root, node => {
    if (!solids.isActive(node) || node.climbMasonry) return; // already in duel-terrain
    const m = node.world;
    if (m[13] < 0 || !debug.island.onLand(m[12], m[14])) return;
    for (let p = node; p; p = p.parent) {
      if (doors.some(d => p === d.left || p === d.right)) return;
    }
    add(node);
  });
  if (!placements.length) throw new Error("Missing mainland scenery");
  // Each deck's origin is on the far island. Keep its actual walking
  // shell so a resting jetpack can recharge even over open air.
  add(debug.timechainIsland.site.bridge);
  add(debug.poolIsland.site.bridge);
  add(debug.bifrost.site.bridge);
  const rock = debug.repoIsland.solids, stone = rock.find(node => node.geometry === BL.repoIslandModels.bridge().stone);
  add(stone);
  // The zone hold includes the first few steps beyond the deck. The
  // rotating rock's walking shell is a disc and lip in the bridge frame.
  add(debug.bifrost.site.islet);
  add(rock.find(node => node !== stone), stone.world);
  // Use the hub's public arrival spots to time a possible stop on land.
  const site = ({ x, z }, radius, stop) => ({ x, z, radius, stop: { x: stop.x, y: stop.y, z: stop.z } });
  const T = debug.timechainIsland, M = debug.poolIsland, wait = BL.timechainModels.SPOTS.WAIT.z;
  const islets = {
    sphere: site(T.place, wait + 5, { x: T.worldX(1, wait), y: T.place.y + BL.timechainModels.SITE.bridgeFloor, z: T.worldZ(1, wait) }),
    rainforest: site(M.place, BL.poolModels.SITE.reach, { x: M.worldX(0, 16), y: M.place.y + M.layout.groundAt(0, 16), z: M.worldZ(0, 16) }),
    bifrost: site(debug.bifrost.site.cloud, debug.bifrost.site.cloud.r, debug.bifrost.site.arrival),
    repos: site(debug.repoIsland.spot, BL.repoIslandModels.ISLE.R + .5, debug.repoIsland.arrival)
  };
  const deck = BL.timechainModels.SITE;
  islets.sphere.porch = { sin: T.sin, cos: T.cos, half: deck.width / 2, end: T.place.bridgeZ + deck.span + .5,
    approach: Math.hypot(T.place.x, T.place.z) - T.place.approachFrom };
  // The hub handles the pile platform separately from the solid meshes.
  // Capture its permanent footprint with the pile empty.
  const platform = { radius: debug.altar.platformRadius, height: debug.altar.height };
  return { meshes, placements, platform, islets };
}

process.env.TZ = "UTC";
const browser = await launch({ w: 640, h: 480 });
try {
  await browser.send("Network.enable");
  await browser.send("Network.setBlockedURLs", { urls: ["http://*", "https://*", "ws://*", "wss://*"] });
  await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${capture.toString()})();` });
  await browser.open(page.href);
  const start = Date.now();
  while (!await browser.evaluate('window.__ooga?.scene === "hub" && __ooga.renderedFrames >= 4 && !document.getElementById("curtain")')) {
    if (Date.now() - start > 45000) throw new Error("The built hub did not open");
    await browser.sleep(100);
  }
  const { pieces, signature } = await browser.evaluate("window.readHubPieces()");
  const source = "// Generated from the built hub by node scripts/prop-catalog.mjs after npm run build.\n" +
    "export const pieces = [\n" + pieces.map(piece => "  " + JSON.stringify(piece)).join(",\n") +
    "\n];\nexport const signature = " + signature + ";\n";
  const { meshes, placements, platform, islets } = await browser.evaluate(`(${readScenery.toString()})()`);
  const encode = array => Buffer.from(array.buffer).toString("base64");
  const packed = meshes.map(m => [encode(new Float32Array(m.vertices)), encode(new Uint16Array(m.indices))]);
  const fixed = "// Generated by scripts/prop-catalog.mjs. Upward faces and placements in mainland coordinates.\n" +
    "export const platform = " + JSON.stringify(platform) + ";\n" +
    "export const islets = " + JSON.stringify(islets) + ";\n" +
    "export const meshes = [\n" + packed.map(m => "  " + JSON.stringify(m)).join(",\n") + "\n];\n" +
    "export const placements = [\n" + placements.map(p => "  " + JSON.stringify(p)).join(",\n") + "\n];\n";
  for (const [file, text] of [[output, source], [scenery, fixed]]) {
    if (!args.length) writeFileSync(file, text);
    else if (readFileSync(file, "utf8") !== text) throw new Error("Regenerate " + file.pathname);
  }
} finally {
  await dispose();
}
