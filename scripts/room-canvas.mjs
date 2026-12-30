// Shared disposable page for offline bedroom previews.
import { launch, dispose } from "../test/browser.mjs";

// Capture only the editor canvas on its first complete draw. It can take
// several frames to compile the shaders. Never capture the island behind it.
export const draw = async (owner, layout, install, record, art) => {
  const hq = BL.scenes.hub.debug.island.headquarters;
  const room = [...hq.rooms, ...hq.basement.rooms].find(r => r.roomKey === layout.room);
  if (!room) throw new Error("Build the game with the current bedroom keys");
  // Only the local, trusted preview hook may request a fixed cutaway.
  const viewHeight = install?.viewHeight;
  const engine = BL.glRenderer, create = engine.createRenderer;
  let editor, timer, motion, capturing = false;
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
          if (Number.isFinite(viewHeight)) opts.cutawayMaxY = viewHeight < room.height ? viewHeight : 1e6;
          let drawn;
          try {
            if (install) {
              motion = install(root, opts);
              install = null;
            }
            drawn = render(root, camera, opts);
          } catch (error) {
            reject(error);
            return false;
          }
          if (drawn && !capturing) {
            capturing = true;
            if (record) record(canvas, motion, () => render(root, camera, opts)).then(resolve, reject);
            else resolve(canvas.toDataURL());
          }
          return drawn;
        };
        return renderer;
      };
      editor = BL.roomEditor.open({ room, rendererKind: "webgl2", label: "Private preview",
        row: { owner, layout, art, previewInterior: !!install, placements: {} }, closed: () => reject(new Error("Preview closed before drawing")) });
    });
  } finally {
    engine.createRenderer = create;
    clearTimeout(timer);
    editor?.dispose();
  }
};

export const withRoomPage = async run => {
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
    return await run(page);
  } finally {
    page.close();
    await dispose();
  }
};
