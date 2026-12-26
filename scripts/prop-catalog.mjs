// Run after npm run build. Capture exactly the loose pieces added by the
// built hub. No scene source patching, separate layout or network feeds.
import { readFileSync, writeFileSync } from "node:fs";
import { dispose, launch } from "../test/browser.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || args.length && args[0] !== "--check")
  throw new Error("Usage: node scripts/prop-catalog.mjs [--check]");
const output = new URL("../worker/src/prop-catalog.js", import.meta.url);
const page = new URL("../oogaboogaland.html", import.meta.url);
page.search = "debug=1&nosim=1&net=0&pos=0&welcome=0&hour=12&time=1200&day=80&rain=0&solo=1&islandworld=0";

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
  if (!args.length) writeFileSync(output, source);
  else if (readFileSync(output, "utf8") !== source) throw new Error("Regenerate the hub prop catalog");
} finally {
  await dispose();
}
