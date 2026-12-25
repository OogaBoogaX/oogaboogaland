// A Character Profile's preview (character-profile.js): one Ooga alone on its own canvas, built as the island builds it
// (models.js `caveman` over characters.js `traitsFor`) and dressed in the outfit its owner wears now (the hat and
// wardrobe put on by the island's own modules), drawn by the game's own
// renderer under a fixed noon light. A drag or swipe turns the Ooga round, all the way and on, and tips the view over
// its top or under its feet; the wheel or a pinch moves the view in and out; the arrow keys turn and tip it and + and -
// zoom while the canvas has focus. Once let go, the view eases back to the Ooga face on at its own distance. A character
// with a pet is shown three ways (`setView`): the two together, the Ooga alone and the pet alone, each framed by what
// shows. Only the view moves: the canvas's events stop here, so nothing in the world (its player, its camera) hears
// them. It draws only while something changes, never on an idle timer.
// `create(canvas, changed)` returns `{ show(handle, display, equipment, again), setView(i), views, view, resize(), dispose() }`,
// where `views` is how many ways the Ooga shown can be seen (1 without a pet) and `VIEWS` names them; `changed`, if
// given, hears every reframing (a new Ooga, a view, a look put on late that may bring a wardrobe pet). Needs gl-renderer.js, scene.js,
// models.js, characters.js and portrait-outfit.js loaded (Ooga Chat's `live` chunk).
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TURN = 0.012, KEY_TURN = Math.PI / 12, KEY_TIP = 0.18, KEY_ZOOM = 1.15;
  // Face on, a little above the middle, at the distance that frames the whole of what shows.
  const REST_YAW = 0, REST_PITCH = 0, REST_ZOOM = 1, BASE_RISE = Math.atan(0.1);
  // How far the view may tip over the top and under the feet, and come in or go out.
  const PITCH_MIN = -1.35 - BASE_RISE, PITCH_MAX = 1.4 - BASE_RISE, ZOOM_MIN = 0.35, ZOOM_MAX = 2.4;
  // Let go, the view waits a beat, then eases back (a share of the way gone each second); a wheel counts as let go
  // once it has rested this long.
  const LINGER = 0.5, EASE = 4.5, WHEEL_REST = 0.35;
  const VIEWS = ["With pet", "Ooga", "Pet"];

  const create = (canvas, changed) => {
    const { createNode, addChild, removeChild, createCamera } = BL.scene;
    const live = BL.portraitOutfit;
    const renderer = BL.glRenderer.createRenderer(canvas, { quality: "high" });
    const root = createNode(), turn = createNode(), centre = createNode();
    addChild(root, turn);
    addChild(turn, centre);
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

    let cave = null, shown = "", look = null, frame = 0, disposed = false, token = 0, view = 0;
    let yaw = REST_YAW, pitch = REST_PITCH, zoom = REST_ZOOM, holds = 0, wheelAt = -1, freeAt = 0, last = 0;
    const box = { minY: 0, maxY: 0, reach: 0, fit: 1, mid: 1 };
    const reduced = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    const place = () => {
      turn.rotation.y = yaw;
      const dist = box.fit * zoom, rise = Math.max(-1.45, Math.min(1.45, BASE_RISE + pitch));
      camera.target.x = 0; camera.target.y = box.mid; camera.target.z = 0;
      camera.position.x = 0; camera.position.y = box.mid + dist * Math.sin(rise); camera.position.z = dist * Math.cos(rise);
    };
    const resting = () => yaw === REST_YAW && pitch === REST_PITCH && zoom === REST_ZOOM;
    // Each frame while the view moves: let go and past its beat, it eases back to rest the shortest way round.
    const draw = (now) => {
      frame = 0;
      if (disposed || !cave) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (wheelAt >= 0 && now - wheelAt > WHEEL_REST * 1000) { wheelAt = -1; release(now); }
      let moving = wheelAt >= 0;
      if (!holds && wheelAt < 0 && !resting()) {
        moving = true;
        if (now >= freeAt) {
          const k = reduced && reduced.matches ? 1 : 1 - Math.exp(-EASE * dt);
          const home = REST_YAW + 2 * Math.PI * Math.round((yaw - REST_YAW) / (2 * Math.PI));
          yaw += (home - yaw) * k; pitch += (REST_PITCH - pitch) * k; zoom += (REST_ZOOM - zoom) * k;
          if (Math.abs(home - yaw) < 0.002 && Math.abs(REST_PITCH - pitch) < 0.002 && Math.abs(REST_ZOOM - zoom) < 0.002) {
            yaw = REST_YAW; pitch = REST_PITCH; zoom = REST_ZOOM;
          }
        }
      }
      place();
      // Nothing is drawn while the renderer's programs are still compiling: ask again next frame until one is.
      if (!renderer.render(root, camera, opts) || moving) redraw();
      else last = 0;
    };
    const redraw = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
    const release = (now) => { freeAt = (now || performance.now()) + LINGER * 1000; redraw(); };
    // The framing of what shows, its hat, weapon and pet included, by the bounds of what it is built of (measured once a
    // build and a view, facing the camera), centred on the turn so the pet alone turns about itself.
    const measure = () => {
      turn.rotation.y = 0;
      centre.position.x = centre.position.z = 0;
      BL.scene.updateWorld(root, null);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      box.minY = Infinity; box.maxY = -Infinity;
      const corner = (fn) => BL.scene.traverseVisible(root, (node) => {
        // An empty mesh (a published build may keep one) has no bounds to frame.
        if (!node.geometry || !node.geometry.verts || !node.geometry.verts.length) return;
        const b = BL.scene.boundsOf(node.geometry), m = node.world;
        for (let i = 0; i < 8; i++) {
          const x = i & 1 ? b.max[0] : b.min[0], y = i & 2 ? b.max[1] : b.min[1], z = i & 4 ? b.max[2] : b.min[2];
          fn(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        }
      });
      corner((x, y, z) => {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        if (y < box.minY) box.minY = y;
        if (y > box.maxY) box.maxY = y;
      });
      if (!(box.maxY > box.minY)) { box.minY = 0; box.maxY = 2; box.reach = 0.6; return; }
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      box.reach = 0;
      corner((x, y, z) => { const r = Math.hypot(x - cx, z - cz); if (r > box.reach) box.reach = r; });
      centre.position.x = -cx; centre.position.z = -cz;
    };
    const frameOoga = () => {
      const tall = box.maxY - box.minY;
      const aspect = Math.max(0.3, (renderer.size.width || 1) / (renderer.size.height || 1)), t = Math.tan(0.5 * camera.fov);
      box.fit = (Math.max(tall * 0.54 / t, box.reach * 1.15 / (t * aspect)) + box.reach) * Math.hypot(1, 0.1);
      box.mid = box.minY + tall * 0.5;
      opts.shadowCenter.y = box.mid;
      opts.shadowExtent = Math.max(2, tall * 1.5);
      place();
    };
    // The three ways a character with a pet is seen: everything; the Ooga with its pet hidden; and the pet alone, every
    // other branch hidden and any body the pet hangs from drawn without its own mesh. Each change is put back before the
    // next, so the build is never left changed.
    const undone = [];
    const restore = () => {
      for (let i = undone.length - 3; i >= 0; i -= 3) undone[i][undone[i + 1]] = undone[i + 2];
      undone.length = 0;
    };
    const set = (node, key, value) => { undone.push(node, key, node[key]); node[key] = value; };
    const applyView = () => {
      restore();
      const pet = cave && cave.parts.dog;
      if (!pet || !view) return;
      if (view === 1) { set(pet, "visible", false); return; }
      for (let node = pet; node !== cave.root && node.parent; node = node.parent) {
        const up = node.parent;
        for (const child of up.children) if (child !== node && child.visible) set(child, "visible", false);
        if (up.geometry) set(up, "geometry", null);
      }
    };
    const reframe = () => {
      if (view && !(cave && cave.parts.dog)) view = 0;
      applyView(); measure(); frameOoga(); redraw();
      if (changed) changed();
    };
    const setView = (i) => {
      const n = cave && cave.parts.dog ? VIEWS.length : 1, next = ((i % n) + n) % n;
      if (next === view) return;
      view = next;
      reframe();
    };
    // Dresses the Ooga from the saved appearance; what the page does not have yet is fetched, and the
    // look is put on again once it is here. Empty-handed but for its own primary weapon, no jetpack.
    const dress = (built, outfit, ask) => {
      if (!outfit || !live) return;
      const wardrobe = live.wardrobeOf(outfit.wardrobe), hat = live.hatOf(outfit), size = Number.isInteger(outfit.size) ? outfit.size : 100;
      const missing = !live.wardrobeReady(wardrobe) && !live.HERE.wardrobe() ? "wardrobe"
        : hat && hat.item !== "none" && !BL.equipmentHats.loaded(hat.item, hat.version) && !live.HERE.hats() ? "hats" : null;
      if (missing) {
        live.fetchGroup(missing).then(() => { if (ask === token) { restore(); dress(built, outfit, ask); reframe(); } }, () => {});
        return;
      }
      if (BL.characterWardrobe) BL.characterWardrobe.apply(built, wardrobe);
      if (BL.characterEquipment) BL.characterEquipment.apply(built, hat, size);
    };
    // `again` builds it anew even when the handle and outfit are the same, for a revision published since.
    const show = (handle, display, outfit, again = false) => {
      BL.oogaChatPortraits?.observe(handle);
      BL.oogaChatPortraits?.profile(handle);
      const character = BL.characters.get(handle);
      // Chat participants can have saved equipment without a registry entry.
      const filtered = character?.filtered || BL.characters.visibility?.hidden(handle);
      if (filtered) outfit = null;
      const body = filtered ? "stock" : character?.digest || "local";
      const key = `${handle}\n${body}\n${JSON.stringify(outfit || null)}`;
      if (key === shown && !again) { redraw(); return; }
      const keepView = again && shown?.startsWith(handle + "\n");
      shown = key; look = outfit; token++;
      restore();
      if (cave) { removeChild(centre, cave.root); cave = null; }
      cave = BL.models.caveman(BL.characters.traitsFor(handle, display || ""));
      const p = cave.parts;
      for (const part of ["gun", "jetpack", "jetFlame"]) if (p[part]) p[part].visible = false;
      addChild(centre, cave.root);
      dress(cave, look, token);
      if (!keepView) {
        view = 0;
        yaw = REST_YAW; pitch = REST_PITCH; zoom = REST_ZOOM;
      }
      reframe();
      const live = new Set();
      const gather = (node) => { if (node.geometry) live.add(node.geometry); for (const child of node.children) gather(child); };
      gather(root);
      renderer.releaseUnused(live);
    };

    // A pointer held on the canvas (mouse, pen or finger) turns the Ooga by how far it moves across and tips the view by
    // how far it moves up or down; two fingers pinch the view in and out. Nothing reaches the page under it.
    const held = new Map();
    let lastX = 0, lastY = 0, spread = 0;
    const stop = (event) => { event.stopPropagation(); };
    const apart = () => {
      const [a, b] = held.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (event) => {
      stop(event);
      if (held.size >= 2) return;
      held.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.turning = "1";
      if (held.size === 1) { holds++; lastX = event.clientX; lastY = event.clientY; } else spread = apart();
    };
    const move = (event) => {
      stop(event);
      const at = held.get(event.pointerId);
      if (!at) return;
      event.preventDefault();
      at.x = event.clientX; at.y = event.clientY;
      if (held.size === 2) {
        const now = apart();
        if (spread > 0 && now > 0) zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * spread / now));
        spread = now;
      } else {
        yaw += (event.clientX - lastX) * TURN;
        pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch + (event.clientY - lastY) * TURN));
      }
      lastX = event.clientX; lastY = event.clientY;
      redraw();
    };
    const up = (event) => {
      stop(event);
      if (!held.delete(event.pointerId)) return;
      if (held.size === 1) { const [rest] = held.values(); lastX = rest.x; lastY = rest.y; spread = 0; return; }
      holds = Math.max(0, holds - 1);
      delete canvas.dataset.turning;
      release();
    };
    const wheel = (event) => {
      stop(event);
      event.preventDefault();
      const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
      zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * Math.exp(step * 0.0015)));
      wheelAt = performance.now();
      redraw();
    };
    // Keys by their place on the keyboard, so letting Shift go before = still lets the key go; a Ctrl, Cmd or Alt
    // chord is the browser's (its own page zoom) and passes.
    const keys = new Set();
    const key = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const k = event.code;
      const turnBy = k === "ArrowLeft" ? -KEY_TURN : k === "ArrowRight" ? KEY_TURN : 0;
      const tipBy = k === "ArrowUp" ? -KEY_TIP : k === "ArrowDown" ? KEY_TIP : 0;
      const zoomBy = k === "Equal" || k === "NumpadAdd" ? 1 / KEY_ZOOM : k === "Minus" || k === "NumpadSubtract" ? KEY_ZOOM : 1;
      if (!turnBy && !tipBy && zoomBy === 1) return;
      event.preventDefault(); event.stopPropagation();
      if (!keys.has(k)) { keys.add(k); holds++; }
      yaw += turnBy;
      pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch + tipBy));
      zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * zoomBy));
      redraw();
    };
    const keyUp = (event) => {
      if (!keys.delete(event.code)) return;
      holds = Math.max(0, holds - 1);
      release();
    };
    // Focus or a capture lost while held lets go of everything held, so the view never sticks.
    const letGo = () => {
      if (!holds && !held.size) return;
      held.clear(); keys.clear(); holds = 0;
      delete canvas.dataset.turning;
      release();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("lostpointercapture", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("keydown", key);
    canvas.addEventListener("keyup", keyUp);
    canvas.addEventListener("blur", letGo);
    const resize = () => { renderer.resize(); if (cave) frameOoga(); redraw(); };
    const dispose = () => {
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("lostpointercapture", up);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("keyup", keyUp);
      canvas.removeEventListener("blur", letGo);
      renderer.dispose();
    };
    return {
      show, setView, resize, dispose,
      get views() { return cave && cave.parts.dog ? VIEWS.length : 1; },
      get view() { return view; },
      get yaw() { return yaw; }, get pitch() { return pitch; }, get zoom() { return zoom; },
      get ready() { return !!cave; }
    };
  };
  BL.characterPreview = { create, VIEWS };
})();
