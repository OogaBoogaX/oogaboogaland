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
      // A valid 64-corner face alternates above/below the default slice.
      // Clipping retains 32 corners and inserts 64 intersections.
      const serrated = Array.from({length:64},(_,i)=>[1.7+.35*Math.cos(i*Math.PI/32),i%2?3.6:3,0.6+.35*Math.sin(i*Math.PI/32)]).flat();
      const crossing = {verts:encode(Float32Array,serrated),index:encode(Uint32Array,Array.from({length:64},(_,i)=>i)),sizes:encode(Uint8Array,[64]),colors:encode(Uint8Array,[40,50,250]),emissive:encode(Float64Array,[0.5])};
      const art = JSON.stringify({ format: "obl-interior-1", name: "Ceiling test", frame: { width: 7.5, depth: 9, height: 4.25 }, pictures: [],
        geometries: [mesh([-3.4,4,-1.25,-3.4,4,3.7,3.4,4,3.7,3.4,4,-1.25],[250,35,38]),
          mesh([-2,1,0,-2,1,1,-1.2,1,1,-1.2,1,0],[25,250,35]), crossing],
        nodes: ["ceiling","table","serrated"].map((name, geometry) => ({ name, geometry, place: "room", position: [0,0,0], rotation:[0,0,0], scale:[1,1,1], day:1, night:0.3 })), interactions: [] });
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
            opts.windTime = 0;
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
        await nextDraw();
        // Showing the slider resizes the canvas; let ResizeObserver settle
        // before comparing output pixels against a later reset.
        for(let i=0;i<3;i++) await new Promise(requestAnimationFrame);
        const dlg = document.querySelector(".room-editor"), slider = dlg.querySelector(".room-slice input"), bounds = slider.getBoundingClientRect();
        slider.dispatchEvent(new Event("input", {bubbles:true}));
        const sliced = await nextDraw();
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
        const state={version:1,active:0,room:room.roomKey,slots:[{name:"Home",base:{format:1,room:room.roomKey},placements:{}},{name:"Gallery",base:{format:1,room:room.roomKey,interior:"fixture"},art,placements:{}}]};
        let writes = 0;
        const openState = start => BL.roomEditor.open({room,rendererKind:${JSON.stringify(rendererKind)},label:"Private preview",row:{owner:"fixture",layout:state.slots[0].base,placements:{}},owner:"fixture",state,start,occupied:()=>false,write:()=>{writes++;throw Error("Do not save from this test");}});
        const buttonsVisible = () => {
          const dialog=document.querySelector(".room-editor"), cancel=[...dialog.querySelectorAll("section button")].find(b=>b.textContent==="Cancel"), confirm=dialog.querySelector(".room-apply");
          const bounds=dialog.getBoundingClientRect(), check=b=>{const r=b.getBoundingClientRect();return r.height>0&&r.top>=bounds.top&&r.bottom<=bounds.bottom&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));};
          return check(cancel)&&check(confirm)&&dialog.scrollTop===0;
        };
        editor.dispose(); editor=openState(1); await nextDraw();
        const previewButtons=buttonsVisible();
        document.querySelector(".room-apply").click(); await nextDraw();
        const confirmButtons=buttonsVisible();
        editor.dispose(); editor=openState(undefined); await nextDraw();
        const select=document.querySelector(".room-editor select[aria-label=Layout]");select.selectedIndex=1;select.dispatchEvent(new Event("change",{bubbles:true}));await nextDraw();
        const arrangeButtons=buttonsVisible();
        const confirmationsVisible=previewButtons&&confirmButtons&&arrangeButtons&&writes===0;
        // Exercise the actual controls with a private in-memory writer.
        editor.dispose();
        const base = { format:1, room:room.roomKey, palette:"cedar", furniture:"writing-desk", lighting:"amber",
          rug:"diamond", art:"none", shelf:["none","none","none"], welcome:"Home" };
        const library = { ...state, slots:[{ name:"Home", base, placements:{} }] };
        const requests = [];
        let occupied = "";
        editor = BL.roomEditor.open({ room, rendererKind:engine === BL.glRenderer ? "webgl2" : "canvas2d",
          label:"Arrange", owner:"fixture", state:library, occupied:key => key === occupied, write:async data => {
            requests.push(data);
            if (requests.length === 1) throw Error("Simulate a failed write");
            const placements = Object.fromEntries(Object.entries(data.changes).map(([key, change]) => [key, change.position]));
            return { ...library, version:2, slots:[{ name:"Home", base, placements }] };
          } });
        await nextDraw();
        let dialog = document.querySelector(".room-editor"), furniture = dialog.querySelector("select[aria-label=Furniture]");
        const [across,depth,turn] = dialog.querySelectorAll(".room-axes input");
        const button = title => [...dialog.querySelectorAll("button")].find(b => b.textContent === title);
        const pick = key => {
          if (furniture.disabled) throw Error("Furniture locked during a draft");
          furniture.value = key;
          furniture.dispatchEvent(new Event("change"));
        };
        const set = (field,value) => {
          field.value = value;
          field.dispatchEvent(new Event("input"));
          field.dispatchEvent(new Event("change"));
        };
        pick("rug"); set(turn, 15);
        occupied = "bed"; pick("bed");
        const otherSeat = dialog.querySelector("output").textContent.includes("occupied") && !button("Save layout").disabled;
        occupied = ""; editor.step();
        set(across, 2.3);
        button("Undo").click(); button("Undo").click();
        const undone = furniture.value === "rug" && turn.valueAsNumber === 0 && button("Save layout").disabled;
        button("Redo").click(); button("Redo").click();
        pick("rug");
        const replayed = turn.valueAsNumber === 15 && !button("Save layout").disabled && requests.length === 0;
        occupied = "bed"; editor.step();
        const busy = button("Save layout").disabled;
        occupied = ""; editor.step();
        button("Save layout").click(); await nextDraw();
        pick("bed");
        const retried = across.valueAsNumber === 2.3 && requests.length === 1 && !button("Save layout").disabled;
        button("Save layout").click(); await nextDraw();
        const saved = requests.length === 2 && requests.every(r => r.operation === "arrange" &&
          r.changes.bed.position.x === 2.3 && r.changes.rug.position.yaw === 15) && button("Save layout").disabled;
        set(across, 2.4); pick("rug"); set(depth, 0);
        dialog.dispatchEvent(new Event("cancel", {cancelable:true}));
        const warned = document.activeElement === button("Keep editing");
        button("Keep editing").click();
        const escape = () => !dialog.dispatchEvent(new KeyboardEvent("keydown", { key:"Escape", cancelable:true }));
        const stayed = escape() && document.activeElement === button("Keep editing") && escape() &&
          dialog.open && !button("Save layout").disabled && depth.valueAsNumber === 0;
        button("Cancel").click();
        const reverted = depth.valueAsNumber === -1.38 && turn.valueAsNumber === 15;
        pick("bed");
        const cancelled = reverted && across.valueAsNumber === 2.3 && button("Save layout").disabled;
        button("Undo").click(); dialog.querySelector("button[aria-label='Close editor']").click();
        button("Discard changes").click();
        const draft = { otherSeat, undone, replayed, busy, retried, saved, warned, stayed, cancelled, discarded: !dialog.open && requests.length === 2 };

        // Same visible rug, different saved position in the ordinary room.
        const hiddenRug = { x:0, z:2, yaw:0 }, study = { ...base, study:true }, edits = [];
        const roomState = placements => ({ ...library, version:1 + edits.length, slots:[{ name:"Study", base:study, placements }] });
        let closed = 0;
        editor = BL.roomEditor.open({ room, rendererKind:engine === BL.glRenderer ? "webgl2" : "canvas2d",
          label:"Study", owner:"fixture", state:roomState({ rug:hiddenRug }), occupied:() => false,
          closed:() => { closed++; }, write:async data => {
            edits.push(data);
            return roomState(edits.length === 2 ? {} : { rug:data.stored || data.position });
          } });
        await nextDraw();
        dialog = document.querySelector(".room-editor");
        furniture = dialog.querySelector("select[aria-label=Furniture]");
        pick("rug");
        const rugX = dialog.querySelector(".room-axes input");
        const initialX = rugX.valueAsNumber;
        set(rugX, -2); button("Save layout").click(); await nextDraw();
        button("Reset item").click(); button("Save layout").click(); await nextDraw();
        button("Undo").click(); button("Undo").click();
        const canRestore = initialX === rugX.valueAsNumber && !button("Save layout").disabled;
        button("Save layout").click(); await nextDraw();
        draft.restoredRug = canRestore && edits.length === 3 && edits[2].item === "rug" &&
          edits[2].stored?.x === 0 && edits[2].stored.z === 2 && edits[2].stored.yaw === 0;
        const closedEvent = new Promise(resolve => dialog.addEventListener("close", resolve, { once:true }));
        dialog.close(); await closedEvent;
        draft.released = closed === 1 && !dialog.isConnected;
        return { shown, label, fullLabel, sliced: sliced.cut, full: full.cut, lower: lower.cut, reset: reset.cut,
          changed: sliced.image !== full.image && lower.image !== full.image, restored: sliced.image === reset.image,
          sameGeometry: sliced.faces === full.faces && lower.faces === full.faces, rejectsOversize,
          ceilingRemoved: full.red > sliced.red + 100, insideRevealed: sliced.green > full.green + 50,
          switched: sameDialogHome.cut === 1e6 && hiddenAfterSwitch && sameDialogGallery.cut === 3.25 && visibleAfterSwitch,
          home: home.cut, homeHidden, confirmationsVisible, draft };
      } finally { editor?.dispose(); engine.createRenderer = original; }
    })()`);
    assert.deepEqual(proof, { shown:true,label:"3.25 m",fullLabel:"Full room",sliced:3.25,full:1e6,lower:1.75,reset:3.25,
      changed:true,restored:true,sameGeometry:true,rejectsOversize:true,ceilingRemoved:true,insideRevealed:true,switched:true,home:1e6,homeHidden:true,confirmationsVisible:true,
      draft:{otherSeat:true,undone:true,replayed:true,busy:true,retried:true,saved:true,warned:true,stayed:true,cancelled:true,
        discarded:true,restoredRug:true,released:true} });
    assert.deepEqual(page.logs, []);
    console.log(rendererKind, screen, proof);
  } finally { page.close(); await dispose(); }
};
await check({w:1440,h:900}, "webgl2");
await check({w:390,h:640,mobile:true}, "webgl2");
await check({w:390,h:640,mobile:true}, "canvas2d");
