// The minimap: a round radar in a corner, turned with the view, over the current scene's own terrain, and its full-screen
// map. A visitor's choice, off until turned on (I, or the switch in Controls), kept in localStorage `ooga-minimap` with
// its zoom in `ooga-minimap-zoom`. It reads only what Map already reads: the scene's `navigationMap()` (its bounds,
// landmarks and `surfaceAt`/`isPath` samplers), the driven actor's place and Guide me's waypoint (`BL.destinationMap`),
// and the room's other players (`net.remotes`), each drawn with their Ooga's face.
// The terrain is surveyed once a map, a few rows a frame inside `BAKE_MS`, with a scan line sweeping down the
// map as it fills in.
//
// Everywhere else (a hall, a room, a cave, a land with no outline, and under the island's ground in HQ, its basement or
// the Mempool chamber) it draws a floor plan of the scene itself: every face of the scene's graph that looks up and lies
// under the visitor's head (`CUT`), within `SURVEY_HALF` of them, laid from above in its own colour, shaded by its height
// and with a dark line where a wall stands or the floor steps. The survey walks the graph a slice a frame and is taken
// again when the visitor has walked `RESURVEY_MOVE` from where it was taken or climbed or dropped `RESURVEY_RISE`; the
// last plan stays up meanwhile. Characters, glass, pictures and what the scene hides from sight are left out. The games
// (`GAMES`, and the arcade's machines) show none.
//
// A tap on the radar (or its ⤢) opens the full-screen map, a modal dialog over the world, which goes on running: drag
// or the arrow keys pan, the wheel, a pinch, a double tap or + and − zoom, Recenter follows the visitor again and the
// compass turns north up or the view's heading up. A tap on a player, a landmark or the ground opens a card: turn to a
// player or track them (the radar then draws a line to them), Guide me to a landmark or view it where available, or
// drop a marker of one's own that the radar points to. Drawing allocates nothing but the card's words when they change.
(() => {
  "use strict";
  const BL = window.BL, TAU = Math.PI * 2;
  const KEY = "ooga-minimap", ZOOM_KEY = "ooga-minimap-zoom";
  // Metres from the middle to the rim, nearest first; the full map's own zoom runs between FULL_MIN and FULL_MAX.
  const RANGES = [16, 28, 45, 70, 110], ZOOM_DEFAULT = 2, FULL_MIN = 8, FULL_MAX = 320, FULL_START = 55;
  const BAKE = 512, BAKE_MS = 4, BAKE_FULL_MS = 8, SWEEP_S = 3.6, RECHECK_MS = 1000, HIDE_CHECK_MS = 250, UNDER = 2.5;
  // The floor survey: metres from its middle to its edge, the head height it cuts at, and when to take it again.
  const SURVEY_HALF = 60, SURVEY_SPAN = SURVEY_HALF * 2, CUT = 1.6, RESURVEY_MOVE = 22, RESURVEY_RISE = 1.4;
  const FACE_PX = 64, FACES_MAX = 64, PLAYERS_MAX = 64, TAP_PX = 26, DRAG_PX = 6, CARD_MS = 250;
  const INK = {
    deep: "#06222c", shallow: "#0f4b58", floorDeep: "#0c1112", floorShallow: "#1d2a2b", wall: [14, 18, 17], path: [214, 190, 132],
    rim: "#d9c28c", rimDark: "#3a2a18", tick: "rgba(243, 239, 228, 0.55)", north: "#ff9f2e", letter: "#f3efe4",
    me: "#fff3c4", meGlow: "#ffb347", player: "#5df58a",
    poi: "rgba(14, 26, 28, 0.82)", poiInk: "#f3e3b5", way: "#ff8a1f", wayGlow: "rgba(255, 138, 31, 0.7)",
    pin: "#c99bff", pinGlow: "rgba(201, 155, 255, 0.7)", track: "#5df58a", trackGlow: "rgba(93, 245, 138, 0.6)",
    ring: "rgba(160, 240, 236, 0.16)", grid: "rgba(160, 240, 236, 0.08)", scan: "rgba(160, 240, 236, 0.85)",
    select: "#ffd84a", label: "#fff6dc", labelShade: "rgba(0, 0, 0, 0.85)"
  };
  // The games, which draw their own play and keep no minimap (the arcade's machines are marked `arcade-game` on the body).
  const GAMES = new Set(["race", "drop", "orbit", "mine", "raid", "block"]);
  const COMPASS = [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]];
  const DASH = [5, 5], NO_DASH = [];

  const create = ({ current, ready }) => {
    const $ = id => document.getElementById(id);
    const glass = document.body.dataset.ui === "next";
    const root = $("minimap"), title = $("minimap-title"), scaleLabel = $("minimap-scale");
    const ghostMap = $("ghost-minimap");
    const zoomIn = $("minimap-zoom-in"), zoomOut = $("minimap-zoom-out"), expand = $("minimap-expand"), toggle = $("minimap-toggle");
    const fullBar = document.querySelector(".minimap-full-bar"), full = $("minimap-full"), fullTitle = $("minimap-full-title"), fullScale = $("minimap-full-scale");
    const fullClose = $("minimap-full-close"), fullCenter = $("minimap-full-center"), fullOrient = $("minimap-full-orient");
    const fullIn = $("minimap-full-in"), fullOut = $("minimap-full-out"), card = $("minimap-card");
    const cardTitle = $("minimap-card-title"), cardText = $("minimap-card-text"), cardA = $("minimap-card-a"), cardB = $("minimap-card-b");
    const icons = new Map();
    for (const [name, d] of Object.entries(BL.destinationAtlas?.ICONS || {})) icons.set(name, new Path2D(d));
    const pinIcon = new Path2D("M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z");

    let on = false, zoomIndex = ZOOM_DEFAULT, range = RANGES[ZOOM_DEFAULT];
    try {
      on = localStorage.getItem(KEY) === "1";
      const saved = localStorage.getItem(ZOOM_KEY), z = saved === null ? NaN : Number(saved);
      if (Number.isInteger(z) && z >= 0 && z < RANGES.length) zoomIndex = z;
    } catch { /* The choice holds for this page without storage. */ }
    range = RANGES[zoomIndex];

    // ---------- views ----------
    // A view is a canvas and how the world lies on it: its middle `cx, cz` at the canvas's `mx, my`, turned by `cos, sin`
    // (the heading looking up the canvas) and `scale` device pixels a metre. `k` is a device pixel's size for strokes.
    const makeView = (canvas, round) => ({ canvas, g: canvas.getContext("2d"), round, top: 0, w: 0, h: 0, dpr: 1, k: 1, mx: 0, my: 0, cx: 0, cz: 0, cos: 1, sin: 0, scale: 1, fill: null, floorFill: null, cone: null, sweep: null, rimGrad: null });
    const radar = makeView($("minimap-canvas"), true), wide = makeView($("minimap-full-canvas"), false);
    const resizeView = v => {
      const cw = v.canvas.clientWidth, ch = v.canvas.clientHeight;
      if (!cw || !ch) return false;
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cw * dpr), h = Math.round(ch * dpr);
      if (w === v.w && h === v.h) return true;
      const g = v.g;
      v.dpr = dpr; v.w = v.canvas.width = w; v.h = v.canvas.height = h; v.mx = w / 2; v.my = h / 2;
      v.k = v.round ? w / 200 : dpr;
      // The full map's toolbar lies over its top, as tall as its buttons wrap to.
      v.top = v.round ? 0 : (fullBar?.offsetHeight || 0) * dpr;
      const reach = Math.hypot(v.mx, v.my);
      v.fill = g.createRadialGradient(v.mx, v.my, 0, v.mx, v.my, reach);
      v.fill.addColorStop(0, INK.shallow); v.fill.addColorStop(1, INK.deep);
      v.floorFill = g.createRadialGradient(v.mx, v.my, 0, v.mx, v.my, reach);
      v.floorFill.addColorStop(0, INK.floorShallow); v.floorFill.addColorStop(1, INK.floorDeep);
      v.cone = g.createRadialGradient(0, 0, 0, 0, 0, v.round ? v.mx : 140 * dpr);
      v.cone.addColorStop(0, "rgba(255, 243, 196, 0.34)"); v.cone.addColorStop(1, "rgba(255, 243, 196, 0)");
      if (v.round && !glass) {
        v.rimGrad = g.createLinearGradient(0, 0, 0, h);
        v.rimGrad.addColorStop(0, "#f2dca4"); v.rimGrad.addColorStop(0.5, INK.rim); v.rimGrad.addColorStop(1, "#8a6236");
      }
      // The radar's sweep turns clockwise, so its trail lies at the angles just before it.
      v.sweep = v.round && g.createConicGradient ? g.createConicGradient(0, v.mx, v.my) : null;
      if (v.sweep) {
        v.sweep.addColorStop(0, "rgba(160, 240, 236, 0)");
        v.sweep.addColorStop(0.75, "rgba(160, 240, 236, 0)");
        v.sweep.addColorStop(0.95, "rgba(160, 240, 236, 0.16)");
        v.sweep.addColorStop(1, "rgba(160, 240, 236, 0.42)");
      }
      return true;
    };
    const observer = new ResizeObserver(() => { resizeView(radar); resizeView(wide); });
    observer.observe(radar.canvas); observer.observe(wide.canvas);

    const out = { x: 0, y: 0, in: false }, hit = { x: 0, z: 0 };
    // A world point onto a view. On the radar `out.in` is false past the rim `rim`, and the point is held at the rim
    // (for an arrow); on the full map it is false off the canvas by more than `rim`.
    const project = (v, x, z, rim) => {
      const dx = x - v.cx, dz = z - v.cz;
      let sx = (-v.cos * dx + v.sin * dz) * v.scale, sy = (-v.sin * dx - v.cos * dz) * v.scale;
      if (v.round) {
        const r = Math.hypot(sx, sy);
        out.in = r <= rim;
        if (!out.in) { sx *= rim / r; sy *= rim / r; }
      } else out.in = Math.abs(sx) <= v.mx + rim && Math.abs(sy) <= v.my + rim;
      out.x = v.mx + sx; out.y = v.my + sy;
      return out;
    };
    // A canvas point (device pixels) back onto the world.
    const unproject = (v, px, py) => {
      const dx = px - v.mx, dy = py - v.my, s = v.scale;
      hit.x = v.cx + (-v.cos * dx - v.sin * dy) / s;
      hit.z = v.cz + (v.sin * dx - v.cos * dy) / s;
      return hit;
    };

    // ---------- the survey ----------
    // Heights a pixel, shaded into one picture three rows behind, so every neighbour a pixel looks at is known.
    const bake = document.createElement("canvas");
    bake.width = bake.height = BAKE;
    const bg = bake.getContext("2d");
    const image = bg.createImageData(BAKE, BAKE), px = image.data;
    const heights = new Float32Array(BAKE * BAKE), paths = new Uint8Array(BAKE * BAKE);
    let map = null, mapScene = null, mapKey = "", sampled = 0, shaded = 0, painted = 0;
    let minX = 0, minZ = 0, span = 1, recheckAt = 0, hideAt = 0, blocked = false;
    const finite = i => i >= 0 && i < heights.length && Number.isFinite(heights[i]);
    const hsl = (h, s, l, o) => {
      const c = (1 - Math.abs(2 * l - 1)) * s, hp = h / 60, x = c * (1 - Math.abs(hp % 2 - 1)), m = l - c / 2;
      let r = 0, gr = 0, b = 0;
      if (hp < 1) { r = c; gr = x; } else if (hp < 2) { r = x; gr = c; } else if (hp < 3) { gr = c; b = x; }
      else if (hp < 4) { gr = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
      px[o] = (r + m) * 255; px[o + 1] = (gr + m) * 255; px[o + 2] = (b + m) * 255; px[o + 3] = 255;
    };
    const shadeRow = y => {
      for (let x = 0; x < BAKE; x++) {
        const i = y * BAKE + x, o = i * 4, h = heights[i];
        if (!Number.isFinite(h)) {
          // Water: clear, its edge where it meets land lit as foam.
          if (x > 0 && finite(i - 1) || x < BAKE - 1 && finite(i + 1) || finite(i - BAKE) || finite(i + BAKE)) { px[o] = 160; px[o + 1] = 240; px[o + 2] = 236; px[o + 3] = 230; }
          else px[o + 3] = 0;
          continue;
        }
        const hl = x > 0 && finite(i - 1) ? heights[i - 1] : h, hu = finite(i - BAKE) ? heights[i - BAKE] : h;
        // Light from the north west, a pixel's slope against it.
        const slope = Math.max(-1, Math.min(1, ((hl - h) + (hu - h)) * 0.9));
        if (paths[i]) {
          const k = 1 + slope * 0.25;
          px[o] = INK.path[0] * k; px[o + 1] = INK.path[1] * k; px[o + 2] = INK.path[2] * k; px[o + 3] = 255;
          continue;
        }
        // Sand only along the shore: a pixel with water three pixels off.
        const rock = h > 11, sand = x > 2 && !finite(i - 3) || x < BAKE - 3 && !finite(i + 3) || !finite(i - 3 * BAKE) || !finite(i + 3 * BAKE);
        const hue = rock ? 38 : sand ? 46 : 112 - Math.min(40, h * 3);
        const sat = rock ? 0.12 : sand ? 0.42 : 0.38;
        const light = Math.max(0.14, Math.min(0.7, (rock ? 0.44 : sand ? 0.6 : 0.3 + h * 0.012) + slope * 0.16));
        hsl(hue, sat, light, o);
      }
    };
    const bakeStep = () => {
      if (!map || painted >= BAKE) return;
      const start = performance.now(), step = span / BAKE, budget = fullOpen ? BAKE_FULL_MS : BAKE_MS;
      while (sampled < BAKE && performance.now() - start < budget) {
        const wz = minZ + (sampled + 0.5) * step, row = sampled * BAKE;
        for (let x = 0; x < BAKE; x++) {
          const wx = minX + (x + 0.5) * step, h = map.surfaceAt(wx, wz);
          heights[row + x] = h;
          paths[row + x] = Number.isFinite(h) && map.isPath?.(wx, wz) ? 1 : 0;
        }
        sampled++;
        while (shaded < sampled - 3) shadeRow(shaded++);
      }
      if (sampled === BAKE) while (shaded < BAKE) shadeRow(shaded++);
      if (shaded > painted) { bg.putImageData(image, 0, 0, 0, painted, BAKE, shaded - painted); painted = shaded; }
    };

    // ---------- the floor survey ----------
    const CG = BL.compactGeometry;
    const plan = document.createElement("canvas");
    plan.width = plan.height = BAKE;
    const pg = plan.getContext("2d"), planImage = pg.createImageData(BAKE, BAKE), pp = planImage.data;
    const floorY = new Float32Array(BAKE * BAKE), floorRGB = new Uint8Array(BAKE * BAKE * 3);
    const corners = new Float64Array(3 * 64), stack = [];
    let survey = null, surveyScene = null, sX = 0, sY = 0, sZ = 0, sMinX = 0, sMinZ = 0, sCut = 0, sLevel = 0;
    let planRows = BAKE, planPending = false, planReady = false, planMinX = 0, planMinZ = 0;
    const has = i => i >= 0 && i < floorY.length && floorY[i] !== -Infinity;
    // A glass or painted floor is still a floor (the Timechain rooms'); only what is never a surface to stand on is left out.
    const skipped = g => g.characterPart || g.reflector || g.lightBeam || g.portalSurface || g.matrixGlyph || g.projective || g.mirrorSource;
    // One triangle, in the survey's pixels, kept where it is the highest surface yet; one too small to cover a pixel's
    // middle marks the pixel it lies in.
    const raster = (ax, az, ay, bx, bz, by, cx, cz, cy, r, gr, b) => {
      const inv = BAKE / SURVEY_SPAN;
      ax = (ax - sMinX) * inv; az = (az - sMinZ) * inv; bx = (bx - sMinX) * inv; bz = (bz - sMinZ) * inv; cx = (cx - sMinX) * inv; cz = (cz - sMinZ) * inv;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(BAKE - 1, Math.floor(Math.max(ax, bx, cx)));
      const z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(BAKE - 1, Math.floor(Math.max(az, bz, cz)));
      if (x0 > x1 || z0 > z1) return;
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (x0 === x1 && z0 === z1 || Math.abs(area) < 1e-6) {
        const y = (ay + by + cy) / 3, i = z0 * BAKE + x0;
        if (y > floorY[i]) { floorY[i] = y; floorRGB[i * 3] = r; floorRGB[i * 3 + 1] = gr; floorRGB[i * 3 + 2] = b; }
        return;
      }
      for (let z = z0; z <= z1; z++) {
        const pz = z + 0.5;
        for (let x = x0; x <= x1; x++) {
          const pxx = x + 0.5;
          const w0 = ((bx - pxx) * (cz - pz) - (bz - pz) * (cx - pxx)) / area;
          const w1 = ((cx - pxx) * (az - pz) - (cz - pz) * (ax - pxx)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
          const y = w0 * ay + w1 * by + w2 * cy, i = z * BAKE + x;
          if (y > floorY[i]) { floorY[i] = y; floorRGB[i * 3] = r; floorRGB[i * 3 + 1] = gr; floorRGB[i * 3 + 2] = b; }
        }
      }
    };
    function* surveySteps(root) {
      stack.length = 0; stack.push(root);
      let work = 0;
      while (stack.length) {
        const node = stack.pop();
        if ((++work & 63) === 0) yield;
        if (!node || !node.visible || node.sightHidden) continue;
        for (let i = 0; i < node.children.length; i++) stack.push(node.children[i]);
        const g = node.geometry;
        if (!g || node.instanceData || !g.verts || !g.faces || skipped(g)) continue;
        const m = node.world, b = BL.scene.boundsOf(g), c = b.center;
        const scale = Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]));
        const reach = b.radius * scale + 0.5;
        const wx = m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12], wy = m[1] * c[0] + m[5] * c[1] + m[9] * c[2] + m[13], wz = m[2] * c[0] + m[6] * c[1] + m[10] * c[2] + m[14];
        if (Math.abs(wx - sX) > SURVEY_HALF + reach || Math.abs(wz - sZ) > SURVEY_HALF + reach || wy - reach > sCut) continue;
        // A mirrored node turns its faces' winding round.
        const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
        const data = CG?.storageOf(g), count = data ? data.count : g.faces.length, cursor = data ? CG.createCursor(g) : null, v = g.verts;
        for (let f = 0; f < count; f++) {
          if ((++work & 1023) === 0) yield;
          const face = data ? CG.readFace(g, f, cursor) : g.faces[f];
          const ids = face?.i, n = ids ? ids.length : 0;
          if (n < 3 || n > 64) continue;
          // The first three corners say which way the face looks: only one looking up is transformed whole.
          for (let k = 0; k < 3; k++) {
            const o = ids[k] * 3, x = v[o], y = v[o + 1], z = v[o + 2];
            corners[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
            corners[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
            corners[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          }
          const ux = corners[3] - corners[0], uy = corners[4] - corners[1], uz = corners[5] - corners[2];
          const qx = corners[6] - corners[0], qy = corners[7] - corners[1], qz = corners[8] - corners[2];
          const nx = uy * qz - uz * qy, ny = uz * qx - ux * qz, nz = ux * qy - uy * qx, len = Math.hypot(nx, ny, nz);
          if (!len || (det < 0 ? -ny : ny) / len < 0.3) continue;
          let top = Math.max(corners[1], corners[4], corners[7]), sum = corners[1] + corners[4] + corners[7];
          for (let k = 3; k < n; k++) {
            const o = ids[k] * 3, x = v[o], y = v[o + 1], z = v[o + 2];
            const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
            corners[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; corners[k * 3 + 1] = Y; corners[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
            if (Y > top) top = Y;
            sum += Y;
          }
          if (sum / n > sCut || top > sCut + 0.4) continue;
          // A face's colour (a painted picture's own face is plain white: a neutral floor stands for it; glass a pale tint).
          const col = face.color, plain = !col || g.imageSurface && col[0] > 240 && col[1] > 240 && col[2] > 240;
          let r = plain ? 92 : col[0], gr = plain ? 98 : col[1], bl = plain ? 104 : col[2];
          if (g.glass) { r = 120 + r * 0.3; gr = 150 + gr * 0.3; bl = 170 + bl * 0.3; }
          for (let k = 1; k < n - 1; k++) {
            raster(corners[0], corners[2], corners[1], corners[k * 3], corners[k * 3 + 2], corners[k * 3 + 1], corners[k * 3 + 3], corners[k * 3 + 5], corners[k * 3 + 4], r, gr, bl);
          }
        }
      }
    }
    const startSurvey = (scene, p) => {
      surveyScene = scene; sX = p.x; sY = p.y; sZ = p.z; sCut = p.y + CUT; sLevel = p.y - 0.6;
      sMinX = sX - SURVEY_HALF; sMinZ = sZ - SURVEY_HALF;
      floorY.fill(-Infinity); floorRGB.fill(0);
      survey = surveySteps(scene.root); planRows = BAKE; planPending = false;
    };
    // A row of the plan: each floor in its colour, lighter as it stands higher, darker where it steps or meets a wall,
    // and an empty pixel beside one drawn as the wall's dark line.
    const planRow = y => {
      for (let x = 0; x < BAKE; x++) {
        const i = y * BAKE + x, o = i * 4, h = floorY[i];
        if (h === -Infinity) {
          if (x > 0 && has(i - 1) || x < BAKE - 1 && has(i + 1) || has(i - BAKE) || has(i + BAKE)) { pp[o] = INK.wall[0]; pp[o + 1] = INK.wall[1]; pp[o + 2] = INK.wall[2]; pp[o + 3] = 255; }
          else pp[o + 3] = 0;
          continue;
        }
        let light = Math.max(0.55, Math.min(1.35, 0.85 + (h - sLevel) * 0.09));
        const hl = x > 0 && has(i - 1) ? floorY[i - 1] : h, hu = has(i - BAKE) ? floorY[i - BAKE] : h;
        const hr = x < BAKE - 1 && has(i + 1) ? floorY[i + 1] : -Infinity, hd = has(i + BAKE) ? floorY[i + BAKE] : -Infinity;
        if (Math.abs(hl - h) > 0.3 || Math.abs(hu - h) > 0.3 || Math.abs(hr - h) > 0.3 || Math.abs(hd - h) > 0.3) light *= 0.6;
        else light *= 1 + Math.max(-0.2, Math.min(0.2, ((hl - h) + (hu - h)) * 0.6));
        pp[o] = Math.min(255, floorRGB[i * 3] * light); pp[o + 1] = Math.min(255, floorRGB[i * 3 + 1] * light); pp[o + 2] = Math.min(255, floorRGB[i * 3 + 2] * light); pp[o + 3] = 255;
      }
    };
    const surveyStep = budget => {
      const start = performance.now();
      while (survey && performance.now() - start < budget) if (survey.next().done) { survey = null; planRows = 0; planPending = true; }
      while (planRows < BAKE && performance.now() - start < budget) planRow(planRows++);
      // The plan goes up whole, with its place, once every row is shaded: the last one stays up until then.
      if (planPending && planRows === BAKE) {
        pg.putImageData(planImage, 0, 0);
        planMinX = sMinX; planMinZ = sMinZ; planReady = true; planPending = false;
      }
    };

    // ---------- state ----------
    const at = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 }, pin = { on: false, x: 0, z: 0 };
    const selected = { kind: "", id: "", x: 0, z: 0 };
    let tracked = "", yaw = 0, shown = false, fullOpen = false, owner = null;
    // "terrain" over a scene's map, "floor" over the survey of its graph, "" where neither can be drawn.
    let mode = "", under = false, floorTitle = "", lastZone = "", lastScene = null;
    let fcx = 0, fcz = 0, frange = FULL_START, follow = true, northUp = true, cardAt = 0;

    const adopt = (scene, data) => {
      map = data; mapScene = scene; sampled = shaded = painted = 0;
      const b = data.bounds;
      span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 1.04;
      minX = (b.minX + b.maxX) / 2 - span / 2; minZ = (b.minZ + b.maxZ) / 2 - span / 2;
      heights.fill(NaN); paths.fill(0); px.fill(0);
      bg.clearRect(0, 0, BAKE, BAKE);
    };
    // Ask again once a second and on place changes. Indoors a null map gives way to the floor plan.
    const refresh = now => {
      const scene = current();
      if (now < recheckAt && scene === mapScene) return;
      recheckAt = now + RECHECK_MS;
      const data = scene?.navigationMap?.() || null;
      if (!data || !data.surfaceAt) { map = null; mapScene = scene; mapKey = ""; return; }
      const key = `${scene.id}|${data.title}|${data.bounds.minX}|${data.bounds.maxX}|${data.bounds.minZ}|${data.bounds.maxZ}`;
      if (key !== mapKey || !map) { mapKey = key; adopt(scene, data); }
      else map = data;
    };

    // ---------- faces ----------
    // Each player's Ooga's face, drawn once a character a page, one a frame at most (a model is built for it), the
    // oldest let go past FACES_MAX. A gorilla has none and is drawn as a dot.
    const faces = new Map(), facesWanted = [];
    const faceOf = name => {
      if (!name || BL.net?.bodyKind?.(name) === "gorilla") return null;
      const face = faces.get(name);
      if (face !== undefined) return face;
      if (facesWanted.length < 16 && !facesWanted.includes(name)) facesWanted.push(name);
      return null;
    };
    const drawOneFace = () => {
      const name = facesWanted.shift();
      if (!name || faces.has(name)) return;
      if (faces.size >= FACES_MAX) faces.delete(faces.keys().next().value);
      let canvas = null;
      try {
        canvas = document.createElement("canvas");
        BL.hud.renderFaceIcon(canvas, BL.models.caveman(BL.contributors.traitsFor(name)), null, FACE_PX);
      } catch { canvas = null; }
      faces.set(name, canvas);
    };

    // ---------- players ----------
    // Everyone in the visitor's own coordinates this frame, into fixed slots.
    const players = Array.from({ length: PLAYERS_MAX }, () => ({ id: "", name: "", body: "", x: 0, y: 0, z: 0 }));
    let playerCount = 0, collectMine = "";
    const collect = rec => {
      if (playerCount >= PLAYERS_MAX || !rec.body || rec.poseZone !== rec.zone) return;
      const Z = BL.zoneMap;
      if (!(BL.voiceBlend?.sameFrame(rec.zone, collectMine) || Z.sharedFrame(rec.zone, collectMine))) return;
      const o = Z.offsetOf(rec.zone), p = players[playerCount++];
      p.id = rec.id; p.name = rec.display || rec.login || "Player"; p.body = rec.body;
      p.x = rec.x + o.x; p.y = rec.y; p.z = rec.z + o.z;
    };
    const collectPlayers = () => {
      playerCount = 0;
      const net = BL.net;
      collectMine = net?.state.self?.zone || net?.state.zone || "";
      if (net && collectMine) net.remotes.forEach(collect);
    };
    const playerById = id => { for (let i = 0; i < playerCount; i++) if (players[i].id === id) return players[i]; return null; };

    // ---------- drawing ----------
    const fonts = new Map();
    const font = size => {
      const key = Math.round(size);
      let f = fonts.get(key);
      if (!f) { if (fonts.size > 24) fonts.clear(); f = `700 ${key}px sans-serif`; fonts.set(key, f); }
      return f;
    };
    const arrow = (g, x, y, angle, s, fill) => {
      g.save(); g.translate(x, y); g.rotate(angle);
      g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.75, s * 0.7); g.lineTo(0, s * 0.3); g.lineTo(-s * 0.75, s * 0.7); g.closePath();
      g.fillStyle = fill; g.fill(); g.restore();
    };
    const label = (g, text, x, y, size) => {
      g.font = font(size); g.textAlign = "center"; g.textBaseline = "top";
      g.lineWidth = size * 0.32; g.strokeStyle = INK.labelShade; g.lineJoin = "round"; g.strokeText(text, x, y);
      g.fillStyle = INK.label; g.fillText(text, x, y);
    };
    // A face in a ring: the player's Ooga, or a dot while its face is still to be drawn.
    const avatar = (g, x, y, r, face, ring, glow) => {
      g.save();
      if (glow) { g.shadowColor = ring; g.shadowBlur = glow; }
      g.beginPath(); g.arc(x, y, r * 1.22, 0, TAU); g.fillStyle = ring; g.fill();
      g.restore();
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = "#13262a"; g.fill();
      if (face) {
        g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
        g.drawImage(face, x - r * 1.12, y - r * 1.12, r * 2.24, r * 2.24); g.restore();
      } else { g.beginPath(); g.arc(x, y, r * 0.45, 0, TAU); g.fillStyle = ring; g.fill(); }
    };
    // The canvas angle (clockwise from up) the view's own heading points on a view.
    const headingOn = v => {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = -v.cos * fx + v.sin * fz, sy = -v.sin * fx - v.cos * fz;
      return Math.atan2(sx, -sy);
    };
    // A dashed line from the visitor to a point, and a marker there or an arrow at the rim.
    const lineTo = (v, x, z, ink, glow, t, diamond) => {
      const g = v.g, k = v.k;
      project(v, x, z, v.round ? v.mx - 12 * k : -10 * k);
      const tx = out.x, ty = out.y, inside = out.in;
      project(v, at.x, at.z, 1e9);
      g.setLineDash(DASH); g.lineDashOffset = -t * 12 * k;
      g.beginPath(); g.moveTo(out.x, out.y); g.lineTo(tx, ty);
      g.lineWidth = 2 * k; g.strokeStyle = glow; g.stroke(); g.setLineDash(NO_DASH);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      if (inside || !v.round) {
        g.save(); g.translate(tx, ty);
        g.shadowColor = ink; g.shadowBlur = (6 + pulse * 8) * k;
        if (diamond) { g.rotate(Math.PI / 4); g.fillStyle = ink; g.fillRect(-4.5 * k, -4.5 * k, 9 * k, 9 * k); }
        else { const s = k * (v.round ? 0.7 : 1.1); g.translate(-12 * s, -22 * s); g.scale(s, s); g.fillStyle = ink; g.fill(pinIcon); }
        g.restore();
      } else arrow(g, tx, ty, Math.atan2(tx - v.mx, v.my - ty), (6 + pulse) * k, ink);
    };

    const drawWorld = (v, t) => {
      const g = v.g, floor = mode === "floor";
      g.fillStyle = floor ? v.floorFill : v.fill; g.fillRect(0, 0, v.w, v.h);
      // The terrain or the floor plan, laid in the world's own frame.
      const a = -v.cos * v.scale, b = -v.sin * v.scale, c = v.sin * v.scale, d = -v.cos * v.scale;
      g.setTransform(a, b, c, d, v.mx - (a * v.cx + c * v.cz), v.my - (b * v.cx + d * v.cz));
      const x0 = floor ? planMinX : minX, z0 = floor ? planMinZ : minZ, size = floor ? SURVEY_SPAN : span;
      g.imageSmoothingEnabled = !floor;
      if (!floor) g.drawImage(bake, minX, minZ, span, span);
      else if (planReady) g.drawImage(plan, planMinX, planMinZ, SURVEY_SPAN, SURVEY_SPAN);
      if (!floor && painted < BAKE) {
        const y = minZ + painted / BAKE * span;
        g.fillStyle = INK.scan;
        g.fillRect(minX, y - span / BAKE * 1.5, span, span / BAKE * 3);
      } else if (floor && (survey || planPending)) {
        // A survey under way: a scan line running down the ground it covers, over the last plan if there is one.
        const y = sMinZ + (t * 0.7 % 1) * SURVEY_SPAN;
        g.fillStyle = INK.scan; g.globalAlpha = 0.55;
        g.fillRect(sMinX, y - 0.3, SURVEY_SPAN, 0.6); g.globalAlpha = 1;
      }
      if (!v.round) {
        // A grid across the map, ten metres close up and fifty far out.
        const step = v.scale > 6 * v.dpr ? 10 : 50;
        g.lineWidth = v.dpr / v.scale; g.strokeStyle = INK.grid; g.beginPath();
        for (let x = Math.ceil(x0 / step) * step; x <= x0 + size; x += step) { g.moveTo(x, z0); g.lineTo(x, z0 + size); }
        for (let z = Math.ceil(z0 / step) * step; z <= z0 + size; z += step) { g.moveTo(x0, z); g.lineTo(x0 + size, z); }
        g.stroke();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    // What the camera sees: a cone out from the visitor along the view's heading.
    const drawCone = v => {
      const g = v.g, view = current()?.camera;
      project(v, at.x, at.z, 1e9);
      const reach = v.round ? v.mx : 140 * v.dpr, look = headingOn(v) - Math.PI / 2;
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const half = view?.fov ? Math.min(1.4, Math.atan(Math.tan(view.fov / 2) * aspect)) : 0.7;
      g.save(); g.translate(out.x, out.y);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, reach, look - half, look + half); g.closePath();
      g.fillStyle = v.cone; g.fill(); g.restore();
    };
    const drawLandmarks = (v, labels) => {
      if (mode !== "terrain") return;
      const g = v.g, k = v.k, r0 = (labels ? 13 : 7) * k;
      for (let i = 0; i < map.points.length; i++) {
        const p = map.points[i];
        if (p.layer) continue;
        project(v, p.x, p.z, v.round ? v.mx - 4 * k - r0 : -r0);
        if (!out.in) continue;
        const x = out.x, y = out.y, chosen = selected.kind === "poi" && selected.id === p.name;
        g.beginPath(); g.arc(x, y, r0, 0, TAU);
        g.fillStyle = INK.poi; g.fill();
        g.lineWidth = (chosen ? 3 : 1) * k; g.strokeStyle = chosen ? INK.select : INK.rim; g.stroke();
        const icon = icons.get(p.name) || pinIcon, s = r0 * 1.3 / 24;
        g.save(); g.translate(x - 12 * s, y - 12 * s); g.scale(s, s);
        g.lineWidth = 2.2; g.strokeStyle = INK.poiInk; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(icon); g.restore();
        if (labels) { const name = BL.destinationMap.label?.(p.name); if (name) label(g, name, x, y + r0 + 4 * k, 12 * k); }
      }
    };
    const drawPlayers = (v, t, sweepAngle) => {
      const g = v.g, k = v.k, r = (v.round ? 6 : 15) * k, rim = v.round ? v.mx - 4 * k - r : -r;
      for (let i = 0; i < playerCount; i++) {
        const p = players[i], face = faceOf(p.body), chosen = selected.kind === "player" && selected.id === p.id, follows = tracked === p.id;
        project(v, p.x, p.z, rim);
        if (!out.in) {
          if (v.round) arrow(g, out.x, out.y, Math.atan2(out.x - v.mx, v.my - out.y), 4.5 * k, follows ? INK.select : INK.player);
          continue;
        }
        let flare;
        if (v.round) {
          // How long since the sweep crossed this bearing, 0 to 1: a face flares as the sweep passes and fades after.
          const bearing = (Math.atan2(out.y - v.my, out.x - v.mx) + TAU) % TAU;
          flare = Math.max(0, 1 - ((sweepAngle - bearing) % TAU + TAU) % TAU / TAU * 4);
        } else flare = 0.4 + 0.3 * Math.sin(t * 3 + i);
        avatar(g, out.x, out.y, r, face, chosen || follows ? INK.select : INK.player, (4 + flare * 10) * k);
        if (!v.round) label(g, p.name, out.x, out.y + r * 1.3 + 3 * k, 12 * k);
      }
    };
    const drawSelf = v => {
      const g = v.g, k = v.k;
      project(v, at.x, at.z, 1e9);
      const x = out.x, y = out.y, heading = headingOn(v);
      if (!v.round) {
        avatar(g, x, y, 17 * k, faceOf(BL.net?.state.body || ""), INK.meGlow, 14 * k);
        // The heading as an arrow just off the face's ring.
        arrow(g, x + Math.sin(heading) * 27 * k, y - Math.cos(heading) * 27 * k, heading, 7 * k, INK.me);
        if (selected.kind === "self") { g.beginPath(); g.arc(x, y, 24 * k, 0, TAU); g.lineWidth = 2 * k; g.strokeStyle = INK.select; g.stroke(); }
        return;
      }
      g.shadowColor = INK.meGlow; g.shadowBlur = 10 * k;
      arrow(g, x, y, heading, 8 * k, INK.me);
      g.shadowBlur = 0;
    };
    const drawMarks = (v, t) => {
      const guided = BL.destinationMap.guiding?.(way) || "";
      if (guided) lineTo(v, way.x, way.z, INK.way, INK.wayGlow, t, true);
      if (pin.on) lineTo(v, pin.x, pin.z, INK.pin, INK.pinGlow, t, false);
      const p = tracked ? playerById(tracked) : null;
      if (p) lineTo(v, p.x, p.z, INK.track, INK.trackGlow, t, true);
      return guided;
    };
    const drawCompass = (v, letterAt, tickAt) => {
      const g = v.g, k = v.k, cx = v.round ? v.mx : v.w - 44 * k, cy = v.round ? v.my : v.top + 44 * k;
      const north = Math.atan2(v.cos, -v.sin);
      if (!v.round) {
        g.beginPath(); g.arc(cx, cy, 30 * k, 0, TAU); g.fillStyle = "rgba(6, 22, 28, 0.72)"; g.fill();
        g.lineWidth = 2 * k; g.strokeStyle = INK.rim; g.stroke();
      }
      g.lineWidth = 1 * k; g.strokeStyle = INK.tick;
      if (v.round) for (let i = 0; i < 24; i++) {
        const angle = north + i * TAU / 24, long = i % 6 === 0, x = Math.cos(angle), y = Math.sin(angle);
        g.beginPath(); g.moveTo(cx + x * (tickAt - (long ? 7 : 4) * k), cy + y * (tickAt - (long ? 7 : 4) * k)); g.lineTo(cx + x * tickAt, cy + y * tickAt); g.stroke();
      }
      g.font = font(11 * k); g.textAlign = "center"; g.textBaseline = "middle";
      for (let i = 0; i < COMPASS.length; i++) {
        const p = COMPASS[i], ex = p[1], ez = p[2], sx = -ex * v.cos + ez * v.sin, sy = -(ex * v.sin + ez * v.cos);
        const x = cx + sx * letterAt, y = cy + sy * letterAt;
        if (!i && v.round) { g.beginPath(); g.arc(x, y, 7.5 * k, 0, TAU); g.fillStyle = "rgba(6, 22, 28, 0.75)"; g.fill(); }
        g.fillStyle = i ? INK.letter : INK.north;
        g.shadowColor = "rgba(0, 0, 0, 0.8)"; g.shadowBlur = 3 * k;
        g.fillText(p[0], x, y);
        g.shadowBlur = 0;
      }
    };
    let wayMetres = -1, wayText = "";
    const drawRadar = t => {
      const v = radar, g = v.g, k = v.k, inner = v.mx - 4 * k;
      v.cx = at.x; v.cz = at.z; v.cos = Math.cos(yaw); v.sin = Math.sin(yaw);
      range += (RANGES[zoomIndex] - range) * 0.2;
      v.scale = inner / range;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, v.w, v.h);
      g.save();
      g.beginPath(); g.arc(v.mx, v.my, inner, 0, TAU); g.clip();
      drawWorld(v, t);
      g.lineWidth = 1 * k; g.strokeStyle = INK.ring;
      for (let i = 1; i <= 2; i++) { g.beginPath(); g.arc(v.mx, v.my, inner * i / 3, 0, TAU); g.stroke(); }
      const sweepAngle = (t / SWEEP_S) % 1 * TAU;
      if (v.sweep) {
        g.save(); g.translate(v.mx, v.my); g.rotate(sweepAngle); g.translate(-v.mx, -v.my);
        g.fillStyle = v.sweep; g.fillRect(0, 0, v.w, v.h); g.restore();
      }
      drawCone(v);
      drawLandmarks(v, false);
      drawPlayers(v, t, sweepAngle);
      // What the radar points to (Guide me, the marker, a tracked player): its metres under the middle.
      const guided = drawMarks(v, t);
      const target = guided ? way : pin.on ? pin : null, p = !target && tracked ? playerById(tracked) : null;
      const tx = target ? target.x : p ? p.x : NaN, tz = target ? target.z : p ? p.z : NaN;
      if (Number.isFinite(tx)) {
        const metres = Math.round(Math.hypot(tx - at.x, tz - at.z));
        if (metres !== wayMetres) { wayMetres = metres; wayText = `${metres} m`; }
        g.font = font(10 * k); g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = guided ? INK.way : target ? INK.pin : INK.track; g.fillText(wayText, v.mx, v.my + inner * 0.62);
      } else wayMetres = -1;
      drawSelf(v);
      g.restore();
      // The glass rim comes from the HUD stylesheet. Classic draws its brass band here.
      if (!glass) {
        g.beginPath(); g.arc(v.mx, v.my, inner + 1.5 * k, 0, TAU);
        g.lineWidth = 5 * k; g.strokeStyle = v.rimGrad; g.stroke();
        g.beginPath(); g.arc(v.mx, v.my, inner + 4.5 * k, 0, TAU);
        g.lineWidth = 1.5 * k; g.strokeStyle = INK.rimDark; g.stroke();
      }
      drawCompass(v, inner - 13 * k, inner);
    };
    let scaleMetres = -1, scaleWidth = -1;
    const drawFull = t => {
      const v = wide, g = v.g, k = v.k;
      if (follow) { fcx = at.x; fcz = at.z; }
      v.cx = fcx; v.cz = fcz;
      if (northUp) { v.cos = -1; v.sin = 0; } else { v.cos = Math.cos(yaw); v.sin = Math.sin(yaw); }
      v.scale = Math.min(v.mx, v.my) / frange;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, v.w, v.h);
      drawWorld(v, t);
      drawCone(v);
      drawLandmarks(v, true);
      if (selected.kind === "ground") {
        project(v, selected.x, selected.z, 1e9);
        g.beginPath(); g.arc(out.x, out.y, (6 + 3 * Math.sin(t * 6)) * k, 0, TAU);
        g.lineWidth = 2 * k; g.strokeStyle = INK.select; g.stroke();
      }
      drawMarks(v, t);
      drawPlayers(v, t, 0);
      drawSelf(v);
      drawCompass(v, 20 * k, 0);
      // The scale bar's metres: the round number nearest a fifth of the width.
      const want = v.w / 5 / v.scale, step = want > 100 ? 100 : want > 50 ? 50 : want > 20 ? 20 : want > 10 ? 10 : 5;
      const bar = Math.round(step * v.scale / v.dpr);
      if (step !== scaleMetres) { scaleMetres = step; fullScale.textContent = `${step} m`; }
      if (bar !== scaleWidth) { scaleWidth = bar; fullScale.style.width = `${bar}px`; }
    };

    // ---------- the card ----------
    const metresTo = (x, z) => Math.round(Math.hypot(x - at.x, z - at.z));
    const showCard = () => {
      const kind = selected.kind;
      card.hidden = !kind || !fullOpen;
      if (card.hidden) return;
      cardA.hidden = cardB.hidden = false; cardA.disabled = cardB.disabled = false;
      if (kind === "player") {
        const p = playerById(selected.id);
        if (!p) { selected.kind = ""; card.hidden = true; return; }
        cardTitle.textContent = p.name;
        cardText.textContent = `${metresTo(p.x, p.z)} m away`;
        cardA.textContent = "Turn to"; cardB.textContent = tracked === p.id ? "Stop tracking" : "Track";
      } else if (kind === "poi") {
        const p = map?.points.find(q => q.name === selected.id), name = BL.destinationMap.label?.(selected.id);
        if (!p) { selected.kind = ""; card.hidden = true; return; }
        cardTitle.textContent = name || selected.id;
        cardText.textContent = `${p.level ? p.level + " · " : ""}${metresTo(p.x, p.z)} m away`;
        cardA.textContent = "Guide me"; cardB.textContent = "View";
        cardA.hidden = !owner.navigationWaypoint;
        cardB.hidden = BL.destinationMap.directionsOnly();
        cardA.disabled = cardB.disabled = !name;
      } else if (kind === "pin") {
        cardTitle.textContent = "Your marker";
        cardText.textContent = `${metresTo(pin.x, pin.z)} m away · the minimap points to it`;
        cardA.textContent = "Turn to"; cardB.textContent = "Remove";
      } else if (kind === "ground") {
        cardTitle.textContent = "Here";
        cardText.textContent = `${metresTo(selected.x, selected.z)} m away`;
        cardA.textContent = "Mark this spot"; cardB.hidden = true;
      } else {
        cardTitle.textContent = "You";
        cardText.textContent = "The faces are other players. Tap one to track them.";
        cardA.textContent = "Recenter"; cardB.hidden = true;
      }
    };
    const select = (kind, id, x, z) => { selected.kind = kind; selected.id = id; selected.x = x; selected.z = z; cardAt = 0; showCard(); };
    const turnTo = (x, y, z) => { closeFull(true); BL.pilot?.turnToward?.(x, y, z); };
    const onCardA = () => {
      const kind = selected.kind;
      if (kind === "player") { const p = playerById(selected.id); if (p) turnTo(p.x, p.y + 1, p.z); }
      else if (kind === "poi") {
        if (BL.destinationMap.guide?.(selected.id)) { closeFull(true); BL.hud.toast("Guide me · follow the orange line on the minimap"); }
        else cardText.textContent = "There is no way to guide you there from here.";
      } else if (kind === "pin") turnTo(pin.x, at.y + 1, pin.z);
      else if (kind === "ground") { pin.on = true; pin.x = selected.x; pin.z = selected.z; select("pin", "", pin.x, pin.z); }
      else { follow = true; select("", "", 0, 0); }
    };
    const onCardB = () => {
      const kind = selected.kind;
      if (kind === "player") { tracked = tracked === selected.id ? "" : selected.id; showCard(); }
      else if (kind === "poi") {
        const result = BL.destinationMap.travel?.(selected.id);
        if (result === true) closeFull(true);
        else cardText.textContent = typeof result === "string" ? result : "That place is unavailable right now.";
      } else if (kind === "pin") { pin.on = false; select("", "", 0, 0); }
    };

    // ---------- the full-screen map ----------
    const pointers = new Map();
    let dragging = false, downX = 0, downY = 0, pinch = 0, lastTap = 0;
    const zoomAt = (factor, px, py) => {
      const v = wide;
      v.cx = fcx; v.cz = fcz;
      const before = unproject(v, px, py), bx = before.x, bz = before.z;
      frange = Math.max(FULL_MIN, Math.min(FULL_MAX, frange * factor));
      v.scale = Math.min(v.mx, v.my) / frange;
      const after = unproject(v, px, py);
      follow = false;
      fcx += bx - after.x; fcz += bz - after.z;
    };
    const panBy = (dx, dy) => {
      const v = wide, s = v.scale;
      fcx -= (-v.cos * dx - v.sin * dy) / s; fcz -= (v.sin * dx - v.cos * dy) / s;
      follow = false;
    };
    const tapAt = (px, py) => {
      const v = wide, reach = TAP_PX * v.dpr;
      let best = reach, kind = "", id = "";
      for (let i = 0; i < playerCount; i++) {
        project(v, players[i].x, players[i].z, 0);
        const d = Math.hypot(out.x - px, out.y - py);
        if (d < best) { best = d; kind = "player"; id = players[i].id; }
      }
      if (pin.on) { project(v, pin.x, pin.z, 0); const d = Math.hypot(out.x - px, out.y - py); if (d < best) { best = d; kind = "pin"; id = ""; } }
      if (mode === "terrain") for (const p of map.points) {
        if (p.layer) continue;
        project(v, p.x, p.z, 0);
        const d = Math.hypot(out.x - px, out.y - py);
        if (d < best) { best = d; kind = "poi"; id = p.name; }
      }
      project(v, at.x, at.z, 0);
      if (Math.hypot(out.x - px, out.y - py) < best) { kind = "self"; id = ""; }
      if (kind === "pin") select("pin", "", pin.x, pin.z);
      else if (kind) select(kind, id, 0, 0);
      else { const w = unproject(v, px, py); select("ground", "", w.x, w.z); }
    };
    const local = e => {
      const r = wide.canvas.getBoundingClientRect();
      downPoint.x = (e.clientX - r.left) * wide.dpr; downPoint.y = (e.clientY - r.top) * wide.dpr;
      return downPoint;
    };
    const downPoint = { x: 0, y: 0 };
    const onDown = e => {
      wide.canvas.setPointerCapture?.(e.pointerId);
      const q = local(e);
      pointers.set(e.pointerId, { x: q.x, y: q.y });
      if (pointers.size === 1) { dragging = false; downX = q.x; downY = q.y; }
      if (pointers.size === 2) { const [a, b] = pointers.values(); pinch = Math.hypot(a.x - b.x, a.y - b.y); dragging = true; }
    };
    const onMove = e => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const q = local(e), x = q.x, y = q.y;
      if (pointers.size === 1) {
        if (!dragging && Math.hypot(x - downX, y - downY) > DRAG_PX * wide.dpr) dragging = true;
        if (dragging) panBy(x - p.x, y - p.y);
        p.x = x; p.y = y;
      } else if (pointers.size === 2) {
        p.x = x; p.y = y;
        const [a, b] = pointers.values(), d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) zoomAt(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d;
      }
    };
    const onUp = e => {
      if (!pointers.has(e.pointerId)) return;
      const q = local(e);
      pointers.delete(e.pointerId);
      if (pointers.size) return;
      if (!dragging) {
        const now = performance.now();
        if (now - lastTap < 300) zoomAt(0.55, q.x, q.y);
        else tapAt(q.x, q.y);
        lastTap = now;
      }
      dragging = false; pinch = 0;
    };
    const onCancel = e => { pointers.delete(e.pointerId); if (!pointers.size) { dragging = false; pinch = 0; } };
    const onFullWheel = e => {
      e.preventDefault();
      const q = local(e);
      zoomAt(Math.exp(e.deltaY * 0.0015), q.x, q.y);
    };
    const setOrient = north => {
      northUp = north;
      fullOrient.setAttribute("aria-pressed", String(northUp));
      fullOrient.textContent = northUp ? "North up" : "Heading up";
    };
    // Keep a dialog key's repeats out of the scene even after a click or Escape closes the map.
    const down = new Set(), swallowed = new Set();
    const onKeyDown = e => {
      if (e.pad) return;
      const key = e.code || e.key;
      if (!e.repeat) swallowed.delete(key);
      if (down.size < 64) down.add(key);
      if (fullOpen) {
        if (swallowed.size < 64) swallowed.add(key);
      } else if (swallowed.has(key)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    const onKeyUp = e => {
      if (e.pad) return;
      const key = e.code || e.key;
      down.delete(key);
      if (swallowed.delete(key) && !fullOpen) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    const onBlur = () => { down.clear(); swallowed.clear(); };
    const onFullKey = e => {
      const key = e.key, step = 60 * wide.dpr;
      if (key === "Escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.("button") && (key === "Enter" || key === " ")) return;
      let used = true;
      if (key === "ArrowLeft" || key === "a" || key === "A") panBy(step, 0);
      else if (key === "ArrowRight" || key === "d" || key === "D") panBy(-step, 0);
      else if (key === "ArrowUp" || key === "w" || key === "W") panBy(0, step);
      else if (key === "ArrowDown" || key === "s" || key === "S") panBy(0, -step);
      else if (key === "+" || key === "=") zoomAt(0.7, wide.mx, wide.my);
      else if (key === "-" || key === "_") zoomAt(1 / 0.7, wide.mx, wide.my);
      else if (key === "c" || key === "C") follow = true;
      else if (key === "n" || key === "N") setOrient(!northUp);
      else if (key === "i" || key === "I") closeFull();
      else used = false;
      if (used) { e.preventDefault(); e.stopPropagation(); }
    };
    const openFull = () => {
      if (fullOpen || !mode || document.querySelector("dialog:modal")) return false;
      owner = current();
      for (const key of down) swallowed.add(key);
      BL.controls.resetAll(); owner?.controlsHelpHold?.(true);
      if (document.pointerLockElement) document.exitPointerLock();
      fullOpen = true; follow = true; frange = Math.max(FULL_START, RANGES[zoomIndex] * 1.2);
      selected.kind = ""; setOrient(northUp); showCard();
      fullTitle.textContent = titleText() || "Map";
      full.showModal();
      resizeView(wide);
      fullClose.focus({ preventScroll: true });
      return true;
    };
    const closeFull = (chosen = false) => {
      if (!fullOpen) return;
      fullOpen = false;
      if (full.open) full.close();
      pointers.clear(); dragging = false; pinch = 0;
      owner?.controlsHelpHold?.(false); owner = null;
      BL.controls.resetAll(); BL.gamepad?.requireNeutral?.();
      selected.kind = ""; showCard();
      if (chosen) document.getElementById("scene")?.focus({ preventScroll: true });
    };
    const onFullClose = () => { if (fullOpen) closeFull(); };

    // ---------- the radar's own controls ----------
    const save = () => { try { localStorage.setItem(KEY, on ? "1" : "0"); localStorage.setItem(ZOOM_KEY, String(zoomIndex)); } catch { /* No persistence. */ } };
    const showToggle = () => { if (toggle) { toggle.setAttribute("aria-pressed", String(on)); toggle.textContent = on ? "Minimap: on" : "Minimap: off"; } };
    showToggle();
    const show = visible => {
      if (visible === shown) return;
      shown = visible; root.hidden = !visible;
      if (visible) resizeView(radar);
    };
    // The floor plan's title: the place's own name, as the tab says it (router.js), else the banner's line for the zone.
    const placeName = () => {
      const site = BL.routes?.name || "", tab = document.title || "", tail = site ? ` · ${site}` : "";
      if (tail && tab.endsWith(tail) && !tab.startsWith(site)) return tab.slice(0, -tail.length);
      const zone = BL.net?.state.zone;
      return zone ? BL.zoneMap?.line?.(zone) || "" : "";
    };
    const titleText = () => mode === "terrain" ? map?.title || "" : floorTitle;
    let captionTitle = null, captionZoom = -1;
    const setCaption = () => {
      const text = titleText();
      if (text === captionTitle && zoomIndex === captionZoom) return;
      captionTitle = text; captionZoom = zoomIndex;
      title.textContent = text;
      if (fullOpen) fullTitle.textContent = text || "Map";
      scaleLabel.textContent = `${RANGES[zoomIndex]} m`;
    };
    const setZoom = (index, keep = true) => {
      zoomIndex = Math.max(0, Math.min(RANGES.length - 1, index));
      if (keep) save();
      zoomIn.disabled = zoomIndex === 0; zoomOut.disabled = zoomIndex === RANGES.length - 1;
    };
    setZoom(zoomIndex, false);

    const clearSurvey = () => {
      survey = surveyScene = null; stack.length = 0;
      planReady = planPending = false; planRows = BAKE;
    };
    const releaseScene = () => {
      clearSurvey();
      lastScene = mapScene = map = null; mapKey = mode = floorTitle = lastZone = "";
      sampled = shaded = painted = recheckAt = hideAt = 0; under = false;
      pin.on = false; tracked = selected.kind = ""; playerCount = 0;
    };
    const update = now => {
      const scene = on && ready() ? current() : null;
      if (fullOpen && scene !== owner) closeFull();
      if (scene !== lastScene) { releaseScene(); lastScene = scene; }
      if (!scene?.camera) { show(false); return; }
      // Ghost Hunt keeps its own radar through dawn, after game mode ends.
      if (!fullOpen && !ghostMap.hidden) { show(false); return; }
      const p = BL.destinationMap.position?.() || scene.camera.target;
      at.x = p.x; at.y = p.y; at.z = p.z;
      const zone = BL.net?.state.zone || "";
      if (now >= hideAt || zone !== lastZone) {
        hideAt = now + HIDE_CHECK_MS;
        const place = placeName();
        if (zone !== lastZone || place !== floorTitle) {
          clearSurvey(); lastZone = zone; floorTitle = place; recheckAt = 0;
        }
        refresh(now);
        const body = document.body.classList;
        blocked = body.contains("game-mode") || body.contains("cloud-hopper-active") || body.contains("arcade-game") || GAMES.has(scene.id) || !fullOpen && !!document.querySelector("dialog:modal");
        // Under the ground (HQ, its basement, a chamber under a lake) the surface's map says nothing true: the floor plan.
        const top = map ? map.surfaceAt(at.x, at.z) : NaN;
        under = Number.isFinite(top) && at.y < top - UNDER;
        // The floor plan is taken again once the visitor has walked or climbed far enough from where it was taken.
        if ((!map || under) && scene.root && !survey && (surveyScene !== scene || Math.hypot(at.x - sX, at.z - sZ) > RESURVEY_MOVE || Math.abs(at.y - sY) > RESURVEY_RISE)) startSurvey(scene, at);
      }
      const next = map && !under ? "terrain" : scene.root && (surveyScene === scene) ? "floor" : "";
      if (next !== mode) { mode = next; selected.kind = ""; }
      if (!mode || blocked && !fullOpen) { show(false); if (fullOpen && !mode) closeFull(); return; }
      if (mode === "terrain") bakeStep();
      else surveyStep(fullOpen ? BAKE_FULL_MS : BAKE_MS);
      if (facesWanted.length) drawOneFace();
      const cam = scene.camera;
      yaw = Math.atan2(cam.target.x - cam.position.x, cam.target.z - cam.position.z);
      collectPlayers();
      if (tracked && !playerById(tracked)) tracked = "";
      const t = now / 1000;
      setCaption();
      if (fullOpen) {
        show(false);
        if (wide.w || resizeView(wide)) drawFull(t);
        if (now >= cardAt) { cardAt = now + CARD_MS; showCard(); }
        return;
      }
      show(true);
      if (!radar.w) return;
      drawRadar(t);
    };
    const setOn = next => {
      on = !!next; save(); showToggle();
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      BL.hud?.toast?.(touch ? (on ? "Minimap on · tap it for the full map" : "Minimap off") : on ? "Minimap on · click it for the full map, I hides it" : "Minimap off · I shows it");
      if (!on) { closeFull(); releaseScene(); show(false); }
    };

    const onWheel = e => { e.preventDefault(); setZoom(zoomIndex + (e.deltaY > 0 ? 1 : -1)); };
    const onRadarClick = () => openFull();
    const onIn = e => { e.stopPropagation(); setZoom(zoomIndex - 1); e.currentTarget.blur(); };
    const onOut = e => { e.stopPropagation(); setZoom(zoomIndex + 1); e.currentTarget.blur(); };
    const onExpand = e => { e.stopPropagation(); e.currentTarget.blur(); openFull(); };
    const onToggle = e => { setOn(!on); e.currentTarget.blur(); };
    const onCenter = () => { follow = true; frange = Math.max(FULL_START, RANGES[zoomIndex] * 1.2); };
    const onOrient = () => setOrient(!northUp);
    const onFullIn = () => zoomAt(0.7, wide.mx, wide.my);
    const onFullOut = () => zoomAt(1 / 0.7, wide.mx, wide.my);
    const onCloseButton = () => closeFull();
    const onFullCancel = e => { e.preventDefault(); closeFull(); };
    const listeners = [
      [window, "keydown", onKeyDown, true], [window, "keyup", onKeyUp, true], [window, "blur", onBlur],
      [radar.canvas, "wheel", onWheel, { passive: false }], [radar.canvas, "click", onRadarClick],
      [zoomIn, "click", onIn], [zoomOut, "click", onOut], [expand, "click", onExpand], [toggle, "click", onToggle],
      [wide.canvas, "pointerdown", onDown], [wide.canvas, "pointermove", onMove], [wide.canvas, "pointerup", onUp],
      [wide.canvas, "pointercancel", onCancel], [wide.canvas, "lostpointercapture", onCancel], [wide.canvas, "wheel", onFullWheel, { passive: false }],
      [full, "keydown", onFullKey], [full, "cancel", onFullCancel], [full, "close", onFullClose],
      [fullClose, "click", onCloseButton], [fullCenter, "click", onCenter], [fullOrient, "click", onOrient],
      [fullIn, "click", onFullIn], [fullOut, "click", onFullOut], [cardA, "click", onCardA], [cardB, "click", onCardB]
    ];
    for (const [node, type, fn, opts] of listeners) node?.addEventListener(type, fn, opts);

    return {
      update, get on() { return on; }, toggle: () => setOn(!on), set: setOn, open: openFull, close: closeFull,
      debug: {
        get baked() { return painted / BAKE; }, get shown() { return shown; }, get full() { return fullOpen; }, get range() { return RANGES[zoomIndex]; },
        get players() { return playerCount; }, get faces() { return faces.size; }, get selected() { return selected.kind; }, get tracked() { return tracked; },
        get pin() { return pin.on ? { x: pin.x, z: pin.z } : null; }, get mode() { return mode; }, get under() { return under; }, get at() { return { x: at.x, y: at.y, z: at.z, top: map ? map.surfaceAt(at.x, at.z) : null }; }, get planReady() { return planReady; }, get surveying() { return !!survey || planPending; }, zoom: setZoom, tap: (x, y) => tapAt(x * wide.dpr, y * wide.dpr)
      },
      dispose() {
        closeFull();
        observer.disconnect();
        for (const [node, type, fn, opts] of listeners) node?.removeEventListener(type, fn, opts);
        releaseScene(); faces.clear(); facesWanted.length = 0; show(false);
      }
    };
  };
  BL.minimap = { create, RANGES };
})();
