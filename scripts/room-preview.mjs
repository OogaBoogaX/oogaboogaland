// Render the public room file through the editor's detached preview.
// Only validated decor enters the disposable page. No session or editor writes.
import { constants, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { launch, dispose } from "../test/browser.mjs";
import { LOGIN } from "../worker/src/contributor-policy.js";
import { comparisonPage, previewPlan } from "./room-comparison.mjs";

const [login, checkout, out, ...args] = process.argv.slice(2);
if (!out || !LOGIN.test(login))
  throw new Error("Expected room-preview.mjs <login> <checkout> <new-dir> [--compare <current>] [--door=<key>]");
const { values } = parseArgs({ args, options: { compare: { type: "string" }, door: { type: "string" } } });
const { pictures, comparison } = previewPlan(checkout, out, values);

// Capture only the editor canvas on its first complete draw. It can take
// several frames to compile the shaders. Never capture the island behind it.
const draw = async (owner, layout) => {
  const hq = BL.scenes.hub.debug.island.headquarters;
  const room = [...hq.rooms, ...hq.basement.rooms].find(r => r.roomKey === layout.room);
  if (!room) throw new Error("Build the game with the current bedroom keys");
  const engine = BL.glRenderer, create = engine.createRenderer;
  let editor, timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("The bedroom preview did not draw")), 30000);
      engine.createRenderer = (canvas, options) => {
        const renderer = create(canvas, options);
        if (!canvas.closest(".room-editor")) return renderer;
        const render = renderer.render;
        renderer.render = (root, camera, opts) => {
          // Compare designs at the same instant of the renderer's animation clock.
          opts.windTime = 0;
          const drawn = render(root, camera, opts);
          if (drawn) resolve(canvas.toDataURL());
          return drawn;
        };
        return renderer;
      };
      editor = BL.roomEditor.open({ room, rendererKind: "webgl2", label: "Private preview",
        row: { owner, layout, placements: {} }, closed: () => reject(new Error("Preview closed before drawing")) });
    });
  } finally {
    engine.createRenderer = create;
    clearTimeout(timer);
    editor?.dispose();
  }
};

const page = await launch({ w: 1440, h: 1040 });
try {
  const url = new URL("../oogaboogaland.html", import.meta.url);
  url.search = "debug=1&net=0&nosim=1&welcome=0&scene=hub&hour=12&day=80";
  await page.open(url.href);
  const start = Date.now();
  while (!await page.evaluate("!!(window.__ooga?.renderedFrames && BL.scenes.hub.debug?.island?.headquarters)")) {
    if (Date.now() - start > 60000) throw new Error("Run npm run build before previewing a room");
    await page.sleep(100);
  }
  const frames = [];
  for (const { layout } of pictures) {
    const png = await page.evaluate(`(${draw})(${JSON.stringify(login)},${JSON.stringify(layout)})`);
    if (!png?.startsWith("data:image/png;base64,")) throw new Error("Missing preview");
    frames.push(Buffer.from(png.split(",")[1], "base64"));
  }
  const label = comparison && await page.evaluate(`BL.bedroomAccess.label(${JSON.stringify(comparison.door)})`);
  mkdirSync(out);
  for (const [i, picture] of pictures.entries()) {
    const file = join(out, picture.image);
    writeFileSync(file, frames[i], { flag: "wx" });
    console.log(file, JSON.stringify(picture.name));
  }
  if (comparison) {
    writeFileSync(join(out, "comparison.json"), JSON.stringify(comparison, null, 2) + "\n", { flag: "wx" });
    copyFileSync(new URL("./room-comparison.css", import.meta.url), join(out, "comparison.css"), constants.COPYFILE_EXCL);
    const index = join(out, "index.html");
    writeFileSync(index, comparisonPage(comparison, label), { flag: "wx" });
    console.log(index, label);
  }
} finally {
  page.close();
  await dispose();
}
