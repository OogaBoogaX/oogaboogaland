// Local browser check of the private room view; no sign-in or save is needed.
import assert from "node:assert/strict";
import { launch, dispose } from "./browser.mjs";

const check = async (screen, rendererKind) => {
  const page = await launch(screen);
  try {
    const url = new URL("../oogaboogaland.html", import.meta.url);
    url.search = "debug=1&net=0&nosim=1&welcome=0&scene=hub&hour=12&day=80";
    await page.open(url.href);
    const start = Date.now();
    while (!await page.evaluate("!!(window.__ooga?.renderedFrames && BL.scenes.hub.debug?.island?.headquarters)")) {
      if (Date.now() - start > 60000) throw new Error("Build the game before checking the room editor");
      await page.sleep(100);
    }
    const proof = await page.evaluate(`(async () => {
      const encode = (Type, values) => btoa(String.fromCharCode(...new Uint8Array(new Type(values).buffer)));
      const mesh = (verts, color) => ({ verts: encode(Float32Array, verts), index: encode(Uint32Array, [0,1,2,3]), sizes: "BA==",
        colors: encode(Uint8Array, color), emissive: encode(Float64Array, [0.5]) });
      const art = JSON.stringify({ format: "obl-interior-1", name: "Ceiling test", frame: { width: 7.5, depth: 9, height: 4.25 }, pictures: [],
        geometries: [mesh([-3.4,4,-1.25,-3.4,4,3.7,3.4,4,3.7,3.4,4,-1.25],[250,35,38]),
          mesh([-2,1,0,-2,1,1,-1.2,1,1,-1.2,1,0],[25,250,35])],
        nodes: ["ceiling","table"].map((name, geometry) => ({ name, geometry, place: "room", position: [0,0,0], rotation:[0,0,0], scale:[1,1,1], day:1, night:0.3 })), interactions: [] });
      BL.roomData.publication(art);
      const outside = JSON.parse(art);
      outside.nodes[0].position[1] = 0.5;
      let rejectsOversize = false;
      try { BL.roomData.publication(JSON.stringify(outside)); } catch (error) { rejectsOversize = /outside bedroom/.test(error.message); }
      const hq = BL.scenes.hub.debug.island.headquarters;
      const room = [...hq.rooms,...hq.basement.rooms].find(r => r.roomKey === "HQ-13");
      const engine = ${JSON.stringify(rendererKind)} === "webgl2" ? BL.glRenderer : BL.canvasRenderer;
      const original = engine.createRenderer;
      let editor, current, draws = 0;
      const nextDraw = async () => {
        const target = draws + 1, start = performance.now();
        while (draws < target) {
          if (performance.now() - start > 30000) throw new Error("No private room draw");
          await new Promise(requestAnimationFrame);
        }
        return current;
      };
      try {
        engine.createRenderer = (canvas, options) => {
          const renderer = original(canvas, options), render = renderer.render;
          if (canvas.closest(".room-editor")) renderer.render = (root, camera, opts) => {
            const drawn = render(root, camera, opts);
            if (drawn) {
              let faces=0;
              BL.scene.traverseVisible(root,n=>{faces += n.geometry?.faces?.length || 0;});
              const copy = document.createElement("canvas"); copy.width = canvas.width; copy.height = canvas.height;
              const ctx = copy.getContext("2d"); ctx.drawImage(canvas,0,0);
              const pixels = ctx.getImageData(0,0,copy.width,copy.height).data;
              let red = 0, green = 0;
              for (let i=0;i<pixels.length;i+=4) {
                const [r,g,b] = [pixels[i],pixels[i+1],pixels[i+2]];
                if (r>150 && r>2*g && r>2*b) red++;
                if (g>125 && g>2*r && g>2*b) green++;
              }
              current = { cut:opts.cutawayMaxY, faces, image:canvas.toDataURL(), red, green }; draws++;
            }
            return drawn;
          };
          return renderer;
        };
        const open = data => BL.roomEditor.open({room, rendererKind:${JSON.stringify(rendererKind)}, label:"Private preview",row:{owner:"fixture",layout:{format:1,room:room.roomKey,...(data ? {interior:"fixture"} : {})},...(data ? {art} : {}),placements:{}}});
        editor = open(true);
        const sliced = await nextDraw();
        const dlg = document.querySelector(".room-editor"), slider = dlg.querySelector(".room-slice input"), bounds = slider.getBoundingClientRect();
        const shown = !slider.closest(".room-slice").hidden && bounds.width > 0 && bounds.right <= innerWidth && bounds.left >= 0;
        const label = slider.getAttribute("aria-valuetext");
        slider.value = slider.max; slider.dispatchEvent(new Event("input", {bubbles:true}));
        const full = await nextDraw(), fullLabel = slider.getAttribute("aria-valuetext");
        slider.value = 1.75; slider.dispatchEvent(new Event("input", {bubbles:true}));
        const lower = await nextDraw();
        dlg.querySelector(".room-camera button:last-child").click();
        const reset = await nextDraw();
        editor.sync({active:0,slots:[{base:{format:1,room:room.roomKey},placements:{}}]});
        const sameDialogHome = await nextDraw(), hiddenAfterSwitch = slider.closest(".room-slice").hidden;
        editor.sync({active:0,slots:[{base:{format:1,room:room.roomKey,interior:"fixture"},art,placements:{}}]});
        const sameDialogGallery = await nextDraw(), visibleAfterSwitch = !slider.closest(".room-slice").hidden;
        editor.dispose(); editor = open(false);
        const home = await nextDraw(), homeHidden = document.querySelector(".room-slice").hidden;
        return { shown, label, fullLabel, sliced: sliced.cut, full: full.cut, lower: lower.cut, reset: reset.cut,
          changed: sliced.image !== full.image && lower.image !== full.image, restored: sliced.image === reset.image,
          sameGeometry: sliced.faces === full.faces && lower.faces === full.faces, rejectsOversize,
          ceilingRemoved: full.red > sliced.red + 100, insideRevealed: sliced.green > full.green + 50,
          switched: sameDialogHome.cut === 1e6 && hiddenAfterSwitch && sameDialogGallery.cut === 3.25 && visibleAfterSwitch,
          home: home.cut, homeHidden };
      } finally { editor?.dispose(); engine.createRenderer = original; }
    })()`);
    assert.deepEqual(proof, { shown:true,label:"3.25 m",fullLabel:"Full room",sliced:3.25,full:1e6,lower:1.75,reset:3.25,
      changed:true,restored:true,sameGeometry:true,rejectsOversize:true,ceilingRemoved:true,insideRevealed:true,switched:true,home:1e6,homeHidden:true });
    assert.deepEqual(page.logs, []);
    console.log(rendererKind, screen, proof);
  } finally { page.close(); await dispose(); }
};
await check({w:1440,h:900}, "webgl2");
await check({w:390,h:640,mobile:true}, "webgl2");
await check({w:390,h:640,mobile:true}, "canvas2d");
