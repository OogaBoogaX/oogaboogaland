// A Character Profile's preview (character-profile.js): one Ooga alone on its own canvas, built as the island builds it
// (models.js `caveman` over characters.js `traitsFor`) and dressed in the outfit its owner wears now (the hat and
// wardrobe put on by the island's own modules, as island-view-live.js dresses a walker), drawn by the game's own
// renderer under a fixed noon light. A drag or swipe turns the Ooga round, all the way and on; the arrow keys turn it
// too while the canvas has focus. Only the Ooga turns: the canvas's events stop here, so nothing in the world (its
// player, its camera) hears them. It draws only when something changed, never on a timer.
// `create(canvas)` returns `{ show(handle, display, equipment), resize(), dispose() }`. Needs gl-renderer.js, scene.js,
// models.js, characters.js and island-view-live.js loaded (Ooga Chat's `live` chunk).
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TURN = 0.012, KEY_TURN = Math.PI / 12, START_YAW = -0.45;

  const create = (canvas) => {
    const { createNode, addChild, removeChild, createCamera } = BL.scene;
    const live = BL.islandViewLive;
    const renderer = BL.glRenderer.createRenderer(canvas, { quality: "high" });
    const root = createNode(), turn = createNode();
    addChild(root, turn);
    const camera = createCamera({ fov: 30, near: 0.1, far: 40 });
    // Noon on the island's clock, as the hub's page samples it, without its sky or sea: the panel's own dark behind.
    const opts = {
      clear: new Float32Array([0.06, 0.055, 0.05]), sky: new Float32Array(3), ground: new Float32Array(3), sun: new Float32Array(3), direct: new Float32Array(3),
      horizon: new Float32Array(3), zenith: new Float32Array(3),
      light: { x: 0, y: 1, z: 0 }, sunDirection: { x: 0, y: 1, z: 0 }, moon: { x: 0, y: 1, z: 0 }, moonSun: { x: 0, y: -1, z: 0 }, celestialPole: { x: 0, y: 0.34, z: -0.94 }, starMatrix: new Float32Array(9),
      stars: 0, torch: 0, day: 1, twilight: 0, lampFactor: 0, directStrength: 1, directionalLightStrength: 1, sunStrength: 1, moonStrength: 0, moonIllumination: 1, moonPhase: 0.5,
      ambientFloor: 0.34, diffuseFloor: 0, shadowStrength: 0.6, shadowFloor: 0.4, shadowBias: 0.0014, time: 0, bloomStrength: 0.2,
      lights: new Float32Array(BL.glRenderer.POINT_LIGHT_CAPACITY * 8), lightCount: 0, shadowCenter: { x: 0, y: 1, z: 0 }, shadowExtent: 4
    };
    opts.starMatrix[0] = opts.starMatrix[4] = opts.starMatrix[8] = 1;
    BL.daylight.sample(12.5, opts, 80, BL.daylight.ISLAND_LATITUDE_DEG);
    delete opts.horizon; delete opts.zenith;
    opts.clear[0] = 0.06; opts.clear[1] = 0.055; opts.clear[2] = 0.05;
    // The sun from the front and a little to the side, so a face reads whichever way the Ooga is turned to it.
    opts.light.x = 0.35; opts.light.y = 0.8; opts.light.z = 0.5;
    const n = Math.hypot(opts.light.x, opts.light.y, opts.light.z);
    opts.light.x /= n; opts.light.y /= n; opts.light.z /= n;

    let cave = null, shown = "", look = null, yaw = START_YAW, frame = 0, disposed = false, token = 0;
    const draw = () => {
      frame = 0;
      if (disposed || !cave) return;
      turn.rotation.y = yaw;
      // Nothing is drawn while the renderer's programs are still compiling: ask again next frame until one is.
      if (!renderer.render(root, camera, opts)) redraw();
    };
    const redraw = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
    // The camera framing the whole Ooga, its hat, weapon and pet included, by the bounds of what it is built of (measured
    // once a build, facing the camera), from a little above its middle.
    const box = { minY: 0, maxY: 0, reach: 0 };
    const measure = () => {
      turn.rotation.y = 0;
      BL.scene.updateWorld(root, null);
      box.minY = Infinity; box.maxY = -Infinity; box.reach = 0;
      BL.scene.traverseVisible(root, (node) => {
        if (!node.geometry || !node.geometry.verts) return;
        const b = BL.scene.boundsOf(node.geometry), m = node.world;
        for (let i = 0; i < 8; i++) {
          const x = i & 1 ? b.max[0] : b.min[0], y = i & 2 ? b.max[1] : b.min[1], z = i & 4 ? b.max[2] : b.min[2];
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
          if (wy < box.minY) box.minY = wy;
          if (wy > box.maxY) box.maxY = wy;
          const r = Math.hypot(wx, wz);
          if (r > box.reach) box.reach = r;
        }
      });
      if (!(box.maxY > box.minY)) { box.minY = 0; box.maxY = 2; box.reach = 0.6; }
    };
    const frameOoga = () => {
      const tall = box.maxY - box.minY, mid = box.minY + tall * 0.5;
      const aspect = Math.max(0.3, (renderer.size.width || 1) / (renderer.size.height || 1)), t = Math.tan(0.5 * camera.fov);
      const fit = Math.max(tall * 0.54 / t, box.reach * 1.15 / (t * aspect)) + box.reach;
      camera.target.x = 0; camera.target.y = mid; camera.target.z = 0;
      camera.position.x = 0; camera.position.y = mid + fit * 0.1; camera.position.z = fit;
      opts.shadowCenter.y = mid;
      opts.shadowExtent = Math.max(2, tall * 1.5);
    };
    // Dresses the Ooga as island-view-live.js dresses a walker; what the page does not have yet is fetched, and the
    // look is put on again once it is here. Empty-handed but for its own primary weapon, no jetpack.
    const dress = (built, outfit, ask) => {
      if (!outfit || !live) return;
      const wardrobe = live.wardrobeOf(outfit.wardrobe), hat = live.hatOf(outfit), size = Number.isInteger(outfit.size) ? outfit.size : 100;
      const missing = !live.wardrobeReady(wardrobe) && !live.HERE.wardrobe() ? "wardrobe"
        : hat && hat.item !== "none" && !BL.equipmentHats.loaded(hat.item, hat.version) && !live.HERE.hats() ? "hats" : null;
      if (missing) {
        live.fetchGroup(missing).then(() => { if (ask === token) { dress(built, outfit, ask); measure(); frameOoga(); redraw(); } }, () => {});
        return;
      }
      if (BL.characterWardrobe) BL.characterWardrobe.apply(built, wardrobe);
      if (BL.characterEquipment) BL.characterEquipment.apply(built, hat, size);
    };
    const show = (handle, display, outfit) => {
      const key = `${handle}\n${JSON.stringify(outfit || null)}`;
      if (key === shown) { redraw(); return; }
      shown = key; look = outfit; token++;
      if (cave) { removeChild(turn, cave.root); cave = null; }
      cave = BL.models.caveman(BL.characters.traitsFor(handle, display || ""));
      const p = cave.parts;
      for (const part of ["gun", "jetpack", "jetFlame"]) if (p[part]) p[part].visible = false;
      addChild(turn, cave.root);
      dress(cave, look, token);
      measure();
      yaw = START_YAW;
      frameOoga();
      const live = new Set();
      const gather = (node) => { if (node.geometry) live.add(node.geometry); for (const child of node.children) gather(child); };
      gather(root);
      renderer.releaseUnused(live);
      redraw();
    };

    // Turning: a pointer held on the canvas (mouse, pen or finger) turns the Ooga by how far it moves across; nothing
    // reaches the page under it.
    let dragging = -1, lastX = 0;
    const stop = (event) => { event.stopPropagation(); };
    const down = (event) => {
      stop(event);
      if (dragging !== -1) return;
      dragging = event.pointerId; lastX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.turning = "1";
    };
    const move = (event) => {
      stop(event);
      if (event.pointerId !== dragging) return;
      event.preventDefault();
      yaw += (event.clientX - lastX) * TURN; lastX = event.clientX;
      redraw();
    };
    const up = (event) => {
      stop(event);
      if (event.pointerId !== dragging) return;
      dragging = -1;
      delete canvas.dataset.turning;
    };
    const key = (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault(); event.stopPropagation();
      yaw += event.key === "ArrowLeft" ? -KEY_TURN : KEY_TURN;
      redraw();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", stop, { passive: true });
    canvas.addEventListener("keydown", key);
    const resize = () => { renderer.resize(); if (cave) frameOoga(); redraw(); };
    const dispose = () => {
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", stop);
      canvas.removeEventListener("keydown", key);
      renderer.dispose();
    };
    return { show, resize, dispose, get yaw() { return yaw; }, get ready() { return !!cave; } };
  };
  BL.characterPreview = { create };
})();
