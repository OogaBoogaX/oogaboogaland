// The minimap: a round radar in a corner, turned with the view, over the current scene's own terrain, and its full-screen
// map. The radar is a visitor's choice (Shift+I, or its switch in the map's panel or in Controls), on by default on a wide
// screen and off on a phone (`SMALL`), kept in localStorage `ooga-minimap` with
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
// I, Map, or a tap on the radar (or its ⤢) opens the full-screen map whether the radar shows or not: a modal dialog over
// the world, which goes on running, with a panel beside it (below it on a narrow screen) that lists the scene's places
// by Play, Explore and Learn (`BL.destinationMap.places()`, and ₿IFRÖST's lands), the players here, the chosen one's
// card and the radar's own switch and range. Drag
// or the arrow keys pan, the wheel, a pinch, a double tap or + and − zoom, Recenter follows the visitor again and the
// compass turns north up or the view's heading up. A tap on a player, a landmark or the ground opens a card: turn to a
// player or track them (the radar then draws a line to them), Guide me to a landmark or view it where available, or
// drop a marker of one's own that the radar points to. Drawing allocates nothing but the card's words when they change.
(() => {
  "use strict";
  const BL = window.BL, TAU = Math.PI * 2;
  const KEY = "ooga-minimap", ZOOM_KEY = "ooga-minimap-zoom";
  // Valhodl keeps its own choice (`KEEP_KEY`), off until a visitor turns it on there: its land has its own Map.
  const KEEP_KEY = "ooga-minimap-valhodl", KEEP_SCENES = new Set(["keep", "keephalls"]);
  // Metres from the middle to the rim, nearest first; the full map's own zoom runs between FULL_MIN and FULL_MAX.
  const RANGES = [16, 28, 45, 70, 110], ZOOM_DEFAULT = 2, FULL_MIN = 8, FULL_MAX = 320, FULL_START = 55;
  // The terrain picture (TERRAIN pixels a side, over the whole land) and the floor survey's (BAKE, over SURVEY_SPAN).
  const TERRAIN = 1024, TERRAIN_K = TERRAIN / 512, BAKE = 512, BAKE_MS = 2, BAKE_FULL_MS = 8, SWEEP_S = 3.6, RECHECK_MS = 1000, HIDE_CHECK_MS = 250, UNDER = 2.5;
  // The floor survey: metres from its middle to its edge, the head height it cuts at, and when to take it again.
  const SURVEY_HALF = 60, SURVEY_SPAN = SURVEY_HALF * 2, CUT = 1.6, RESURVEY_MOVE = 22, RESURVEY_RISE = 1.4;
  // Outdoors the same survey is laid over the terrain, seen from above: it takes what stands up to OPEN_CUT over the
  // visitor (cave fronts, trees, bridges, props), fades out over its last FADE pixels into the terrain beyond, and leaves
  // out clouds (`matrixCloud`) but not the scenery the outline guides skip (`sightHidden`: palms, bushes, dressing).
  const OPEN_CUT = 14, FADE = 48, SAND = 3 * TERRAIN_K;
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
  // A place's group, on its ring on the map and its row in the list.
  const GROUP_INK = { Play: "#f2c14e", Explore: "#8fd3a6", Learn: "#9cc8ff" };
  const DASH = [5, 5], NO_DASH = [];
  // Until a visitor chooses, the corner minimap is on where there is room for it and off on a phone, held either way.
  const SMALL = () => !!window.matchMedia?.("(max-width: 800px), (max-height: 500px)").matches;

  const create = ({ current, ready }) => {
    const $ = id => document.getElementById(id);
    const glass = document.body.dataset.ui === "next";
    const reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const still = () => !!reducedMotion && reducedMotion.matches;
    const root = $("minimap"), title = $("minimap-title"), scaleLabel = $("minimap-scale");
    const ghostMap = $("ghost-minimap");
    const zoomIn = $("minimap-zoom-in"), zoomOut = $("minimap-zoom-out"), expand = $("minimap-expand"), toggle = $("minimap-toggle");
    const fullBar = document.querySelector(".minimap-full-bar"), full = $("minimap-full"), fullTitle = $("minimap-full-title"), fullScale = $("minimap-full-scale");
    const fullClose = $("minimap-full-close"), fullCenter = $("minimap-full-center"), fullOrient = $("minimap-full-orient");
    const fullIn = $("minimap-full-in"), fullOut = $("minimap-full-out"), card = $("minimap-card");
    const cardTitle = $("minimap-card-title"), cardText = $("minimap-card-text"), cardA = $("minimap-card-a"), cardB = $("minimap-card-b");
    const cardKicker = $("minimap-card-kicker"), cardSource = $("minimap-card-source");
    const tabPlaces = $("minimap-tab-places"), tabPlayers = $("minimap-tab-players"), placesList = $("minimap-places"), playersList = $("minimap-players");
    const layersBar = $("minimap-layers"), radarSwitch = $("minimap-switch"), rangeInput = $("minimap-range"), rangeOut = $("minimap-range-out");
    const groupInk = new Map();
    const icons = new Map();
    for (const [name, d] of Object.entries(BL.destinationAtlas?.ICONS || {})) icons.set(name, new Path2D(d));
    const pinIcon = new Path2D("M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z");

    let on = !SMALL(), zoomIndex = ZOOM_DEFAULT, range = RANGES[ZOOM_DEFAULT], inKeep = false;
    // The choice for where the visitor is: Valhodl's, or everywhere else's.
    const readOn = () => { try { const kept = localStorage.getItem(inKeep ? KEEP_KEY : KEY); return kept === null ? !inKeep && !SMALL() : kept === "1"; } catch { return !inKeep && !SMALL(); } };
    try {
      const kept = localStorage.getItem(KEY);
      on = kept === null ? !SMALL() : kept === "1";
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
    bake.width = bake.height = TERRAIN;
    const bg = bake.getContext("2d");
    const image = bg.createImageData(TERRAIN, TERRAIN), px = image.data;
    // The paths alone, laid over the detail outdoors so the way stays readable under trees and props.
    const trail = document.createElement("canvas");
    trail.width = trail.height = TERRAIN;
    const tg = trail.getContext("2d"), trailImage = tg.createImageData(TERRAIN, TERRAIN), tp = trailImage.data;
    const heights = new Float32Array(TERRAIN * TERRAIN), paths = new Uint8Array(TERRAIN * TERRAIN);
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
      for (let x = 0; x < TERRAIN; x++) {
        const i = y * TERRAIN + x, o = i * 4, h = heights[i];
        if (!Number.isFinite(h)) {
          // Water: clear, its edge where it meets land lit as foam.
          tp[o + 3] = 0;
          if (x > 0 && finite(i - 1) || x < TERRAIN - 1 && finite(i + 1) || finite(i - TERRAIN) || finite(i + TERRAIN)) { px[o] = 160; px[o + 1] = 240; px[o + 2] = 236; px[o + 3] = 230; }
          else px[o + 3] = 0;
          continue;
        }
        const hl = x > 0 && finite(i - 1) ? heights[i - 1] : h, hu = finite(i - TERRAIN) ? heights[i - TERRAIN] : h;
        // Light from the north west, a pixel's slope against it.
        const slope = Math.max(-1, Math.min(1, ((hl - h) + (hu - h)) * 0.9 * TERRAIN_K));
        if (paths[i]) {
          const k = 1 + slope * 0.25;
          px[o] = tp[o] = INK.path[0] * k; px[o + 1] = tp[o + 1] = INK.path[1] * k; px[o + 2] = tp[o + 2] = INK.path[2] * k; px[o + 3] = 255; tp[o + 3] = 170;
          continue;
        }
        tp[o + 3] = 0;
        // Sand only along the shore: a pixel with water three pixels off.
        const rock = h > 11, sand = x > SAND - 1 && !finite(i - SAND) || x < TERRAIN - SAND && !finite(i + SAND) || !finite(i - SAND * TERRAIN) || !finite(i + SAND * TERRAIN);
        const hue = rock ? 38 : sand ? 46 : 112 - Math.min(40, h * 3);
        const sat = rock ? 0.12 : sand ? 0.42 : 0.38;
        const light = Math.max(0.14, Math.min(0.7, (rock ? 0.44 : sand ? 0.6 : 0.3 + h * 0.012) + slope * 0.16));
        hsl(hue, sat, light, o);
      }
    };
    const bakeStep = () => {
      if (!map || painted >= TERRAIN) return;
      const start = performance.now(), step = span / TERRAIN, budget = fullOpen ? BAKE_FULL_MS : BAKE_MS;
      while (sampled < TERRAIN && performance.now() - start < budget) {
        const wz = minZ + (sampled + 0.5) * step, row = sampled * TERRAIN;
        for (let x = 0; x < TERRAIN; x++) {
          const wx = minX + (x + 0.5) * step, h = map.surfaceAt(wx, wz);
          heights[row + x] = h;
          paths[row + x] = Number.isFinite(h) && map.isPath?.(wx, wz) ? 1 : 0;
        }
        sampled++;
        while (shaded < sampled - 3) shadeRow(shaded++);
      }
      if (sampled === TERRAIN) while (shaded < TERRAIN) shadeRow(shaded++);
      if (shaded > painted) { bg.putImageData(image, 0, 0, 0, painted, TERRAIN, shaded - painted); tg.putImageData(trailImage, 0, 0, 0, painted, TERRAIN, shaded - painted); painted = shaded; }
    };

    // ---------- the floor survey ----------
    const CG = BL.compactGeometry;
    const plan = document.createElement("canvas");
    plan.width = plan.height = BAKE;
    const pg = plan.getContext("2d"), planImage = pg.createImageData(BAKE, BAKE), pp = planImage.data;
    const floorY = new Float32Array(BAKE * BAKE), floorRGB = new Uint8Array(BAKE * BAKE * 3);
    const corners = new Float64Array(3 * 64), stack = [];
    let survey = null, surveyScene = null, sX = 0, sY = 0, sZ = 0, sMinX = 0, sMinZ = 0, sCut = 0, sLevel = 0, sOpen = false, planOpen = false;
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
        if (!node || !node.visible || node.sightHidden && !sOpen || node.matrixCloud || node.omitFloorPlan) continue;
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
          if ((++work & 255) === 0) yield;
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
          const nx = uy * qz - uz * qy, ny = uz * qx - ux * qz, nz = ux * qy - uy * qx, len = Math.sqrt(nx * nx + ny * ny + nz * nz);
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
    const startSurvey = (scene, p, open) => {
      // A plan of the other kind (outdoors over the terrain, or a floor under it) is no use while the new one is taken.
      if (open !== planOpen) planReady = false;
      surveyScene = scene; sOpen = open; sX = p.x; sY = p.y; sZ = p.z; sCut = p.y + (open ? OPEN_CUT : CUT); sLevel = p.y - 0.6;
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
          if (!sOpen && (x > 0 && has(i - 1) || x < BAKE - 1 && has(i + 1) || has(i - BAKE) || has(i + BAKE))) { pp[o] = INK.wall[0]; pp[o + 1] = INK.wall[1]; pp[o + 2] = INK.wall[2]; pp[o + 3] = 255; }
          else pp[o + 3] = 0;
          continue;
        }
        // Indoors a floor is lighter as it stands higher; outdoors the ground keeps its own colour, shaded by its slope.
        let light = sOpen ? 1 : Math.max(0.55, Math.min(1.35, 0.85 + (h - sLevel) * 0.09));
        const hl = x > 0 && has(i - 1) ? floorY[i - 1] : h, hu = has(i - BAKE) ? floorY[i - BAKE] : h;
        const hr = x < BAKE - 1 && has(i + 1) ? floorY[i + 1] : -Infinity, hd = has(i + BAKE) ? floorY[i + BAKE] : -Infinity;
        if (Math.abs(hl - h) > 0.3 || Math.abs(hu - h) > 0.3 || Math.abs(hr - h) > 0.3 || Math.abs(hd - h) > 0.3) light *= 0.6;
        else light *= 1 + Math.max(-0.2, Math.min(0.2, ((hl - h) + (hu - h)) * 0.6));
        pp[o] = Math.min(255, floorRGB[i * 3] * light); pp[o + 1] = Math.min(255, floorRGB[i * 3 + 1] * light); pp[o + 2] = Math.min(255, floorRGB[i * 3 + 2] * light); pp[o + 3] = 255;
        // Outdoors the plan's edge fades into the terrain picture under it.
        if (sOpen) { const edge = Math.min(x, y, BAKE - 1 - x, BAKE - 1 - y); if (edge < FADE) pp[o + 3] = 255 * edge / FADE; }
      }
    };
    const surveyStep = budget => {
      const start = performance.now();
      while (survey && performance.now() - start < budget) if (survey.next().done) { survey = null; planRows = 0; planPending = true; }
      while (planRows < BAKE && performance.now() - start < budget) planRow(planRows++);
      // The plan goes up whole, with its place, once every row is shaded: the last one stays up until then.
      if (planPending && planRows === BAKE) {
        pg.putImageData(planImage, 0, 0);
        planMinX = sMinX; planMinZ = sMinZ; planReady = true; planOpen = sOpen; planPending = false;
      }
    };

    // ---------- state ----------
    const at = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 }, pin = { on: false, x: 0, z: 0 };
    const selected = { kind: "", id: "", x: 0, z: 0 };
    let tracked = "", yaw = 0, shown = false, fullOpen = false, owner = null;
    // "terrain" over a scene's map, "floor" over the survey of its graph, "" where neither can be drawn.
    let mode = "", under = false, floorTitle = "", lastZone = "", lastScene = null;
    let fcx = 0, fcz = 0, frange = FULL_START, follow = true, northUp = true, cardAt = 0;
    // The panel: its tab, the floor its list and the map show, and the places and lands read as the map opened.
    let tab = "places", layer = "all", places = [], lands = [];
    const placeInfo = new Map(), landInfo = new Map();
    // A landmark on the floor shown: on "all" the surface's alone, as the map draws them.
    const onLayer = p => layer === "all" ? !p.layer : (p.layer || "surface") === layer;

    const adopt = (scene, data) => {
      map = data; mapScene = scene; sampled = shaded = painted = 0;
      const b = data.bounds;
      span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 1.04;
      minX = (b.minX + b.maxX) / 2 - span / 2; minZ = (b.minZ + b.maxZ) / 2 - span / 2;
      heights.fill(NaN); paths.fill(0); px.fill(0);
      bg.clearRect(0, 0, TERRAIN, TERRAIN); tg.clearRect(0, 0, TERRAIN, TERRAIN); tp.fill(0);
      groupInk.clear();
      for (const p of data.points) { const ink = GROUP_INK[BL.destinationMap.groupOf?.(p.name)]; if (ink) groupInk.set(p.name, ink); }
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
      if (glow) {
        g.save(); g.globalAlpha = 0.28;
        g.beginPath(); g.arc(x, y, r * 1.22 + glow * 0.45, 0, TAU); g.fillStyle = ring; g.fill();
        g.restore();
      }
      g.beginPath(); g.arc(x, y, r * 1.22, 0, TAU); g.fillStyle = ring; g.fill();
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
      const quiet = still();
      g.setLineDash(DASH); g.lineDashOffset = quiet ? 0 : -t * 12 * k;
      g.beginPath(); g.moveTo(out.x, out.y); g.lineTo(tx, ty);
      g.lineWidth = 2 * k; g.strokeStyle = glow; g.stroke(); g.setLineDash(NO_DASH);
      const pulse = quiet ? 0.5 : 0.5 + 0.5 * Math.sin(t * 5);
      if (inside || !v.round) {
        g.save(); g.translate(tx, ty);
        g.globalAlpha = 0.25 + pulse * 0.15;
        g.beginPath(); g.arc(0, 0, (8 + pulse * 4) * k, 0, TAU); g.fillStyle = ink; g.fill();
        g.globalAlpha = 1;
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
      if (!floor) {
        g.drawImage(bake, minX, minZ, span, span);
        if (planReady && planOpen) {
          g.imageSmoothingEnabled = false; g.drawImage(plan, planMinX, planMinZ, SURVEY_SPAN, SURVEY_SPAN);
          g.imageSmoothingEnabled = true; g.drawImage(trail, minX, minZ, span, span);
        }
      } else {
        current()?.floorBase?.(g);
        if (planReady && !planOpen) g.drawImage(plan, planMinX, planMinZ, SURVEY_SPAN, SURVEY_SPAN);
      }
      if (!floor && painted < TERRAIN) {
        const y = minZ + painted / TERRAIN * span;
        g.fillStyle = INK.scan;
        g.fillRect(minX, y - span / TERRAIN * 1.5, span, span / TERRAIN * 3);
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
      if (mode === "floor") current()?.floorGuide?.(v, project);
      if (mode !== "terrain") return;
      const g = v.g, k = v.k, r0 = (labels ? 13 : 7) * k;
      for (let i = 0; i < map.points.length; i++) {
        const p = map.points[i];
        if (!onLayer(p)) continue;
        project(v, p.x, p.z, v.round ? v.mx - 4 * k - r0 : -r0);
        if (!out.in) continue;
        const x = out.x, y = out.y, chosen = selected.kind === "poi" && selected.id === p.name;
        g.beginPath(); g.arc(x, y, r0, 0, TAU);
        g.fillStyle = INK.poi; g.fill();
        const ink = groupInk.get(p.name);
        g.lineWidth = (chosen ? 3 : ink ? 2 : 1) * k; g.strokeStyle = chosen ? INK.select : ink || INK.rim; g.stroke();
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
        if (still()) flare = 0.4;
        else if (v.round) {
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
      g.save(); g.globalAlpha = 0.28;
      g.beginPath(); g.arc(x, y, 11 * k, 0, TAU); g.fillStyle = INK.meGlow; g.fill();
      g.restore();
      arrow(g, x, y, heading, 8 * k, INK.me);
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
      if (v.round) {
        g.beginPath();
        for (let i = 0; i < 24; i++) {
          const angle = north + i * TAU / 24, long = i % 6 === 0, x = Math.cos(angle), y = Math.sin(angle);
          g.moveTo(cx + x * (tickAt - (long ? 7 : 4) * k), cy + y * (tickAt - (long ? 7 : 4) * k)); g.lineTo(cx + x * tickAt, cy + y * tickAt);
        }
        g.stroke();
      }
      // Only the positions turn. Bake the shadowed letters once at each view's pixel scale.
      const cell = Math.ceil(16 * k) * 2;
      if (v.compassScale !== k) {
        const strip = v.compass || (v.compass = document.createElement("canvas"));
        strip.width = COMPASS.length * cell; strip.height = cell; v.compassScale = k;
        const ink = strip.getContext("2d");
        ink.font = font(11 * k); ink.textAlign = "center"; ink.textBaseline = "middle";
        ink.shadowColor = "rgba(0, 0, 0, 0.8)"; ink.shadowBlur = 3 * k;
        for (let i = 0; i < COMPASS.length; i++) {
          ink.fillStyle = i ? INK.letter : INK.north;
          ink.fillText(COMPASS[i][0], (i + 0.5) * cell, cell / 2);
        }
      }
      for (let i = 0; i < COMPASS.length; i++) {
        const p = COMPASS[i], ex = p[1], ez = p[2], sx = -ex * v.cos + ez * v.sin, sy = -(ex * v.sin + ez * v.cos);
        const x = cx + sx * letterAt, y = cy + sy * letterAt;
        if (!i && v.round) { g.beginPath(); g.arc(x, y, 7.5 * k, 0, TAU); g.fillStyle = "rgba(6, 22, 28, 0.75)"; g.fill(); }
        g.drawImage(v.compass, i * cell, 0, cell, cell, x - cell / 2, y - cell / 2, cell, cell);
      }
    };
    let wayMetres = -1, wayText = "";
    let lastRadarX = NaN, lastRadarZ = NaN, lastRadarYaw = NaN, lastRadarAt = 0;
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
      if (v.sweep && !still()) {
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
        g.beginPath(); g.arc(out.x, out.y, (still() ? 6 : 6 + 3 * Math.sin(t * 6)) * k, 0, TAU);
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
    // The chosen thing's card heads the panel: a place's group and distance, what it is, and Guide me there or View; a
    // player's Turn to and Track; a marker or a spot on the ground.
    const metresTo = (x, z) => Math.round(Math.hypot(x - at.x, z - at.z));
    const showCard = () => {
      const kind = selected.kind;
      card.hidden = !kind || !fullOpen;
      if (card.hidden) return;
      cardA.hidden = cardB.hidden = false; cardA.disabled = cardB.disabled = false;
      cardKicker.textContent = ""; cardKicker.style.color = ""; cardSource.hidden = true;
      if (kind === "player") {
        const p = playerById(selected.id);
        if (!p) { selected.kind = ""; card.hidden = true; return; }
        cardKicker.textContent = "Player";
        cardTitle.textContent = p.name;
        cardText.textContent = `${metresTo(p.x, p.z)} m away`;
        cardA.textContent = "Turn to"; cardB.textContent = tracked === p.id ? "Stop tracking" : "Track";
      } else if (kind === "poi") {
        const info = placeInfo.get(selected.id), p = map?.points.find(q => q.name === selected.id);
        if (!info) { selected.kind = ""; card.hidden = true; return; }
        const x = p ? p.x : info.x, z = p ? p.z : info.z, far = Number.isFinite(x) ? ` · ${metresTo(x, z)} m` : "";
        cardKicker.textContent = `${info.group}${far}`; cardKicker.style.color = GROUP_INK[info.group] || "";
        cardTitle.textContent = info.label;
        cardText.textContent = [info.level, info.about, info.refusal].filter(Boolean).join(" · ");
        cardA.textContent = "Guide me there"; cardB.textContent = "View";
        if (info.marker) cardA.textContent = "Mark this spot";
        cardA.hidden = !info.guide && !info.marker; cardB.hidden = !info.view;
        cardB.disabled = !!info.refusal;
        if (info.repo) { cardSource.hidden = false; cardSource.href = `https://github.com/${info.repo}`; }
      } else if (kind === "land") {
        const land = landInfo.get(selected.id);
        if (!land) { selected.kind = ""; card.hidden = true; return; }
        cardKicker.textContent = land.kind || "";
        cardTitle.textContent = land.label; cardText.textContent = land.about || "";
        cardA.hidden = !land.href; cardA.textContent = `Visit ${land.label} ↗`; cardB.hidden = true;
        if (land.repo) { cardSource.hidden = false; cardSource.href = `https://github.com/${land.repo}`; }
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
    const markRows = () => {
      for (const row of placesList.querySelectorAll("[data-place], [data-land]")) {
        const on = selected.kind === "poi" && row.dataset.place === selected.id || selected.kind === "land" && row.dataset.land === selected.id;
        row.setAttribute("aria-pressed", String(on));
      }
      for (const row of playersList.children) if (row.dataset.player !== undefined) row.setAttribute("aria-pressed", String(selected.kind === "player" && row.dataset.player === selected.id));
    };
    const select = (kind, id, x, z) => { selected.kind = kind; selected.id = id; selected.x = x; selected.z = z; cardAt = 0; showCard(); markRows(); };
    const turnTo = (x, y, z) => { closeFull(true); BL.pilot?.turnToward?.(x, y, z); };
    const onCardA = () => {
      const kind = selected.kind;
      if (kind === "player") { const p = playerById(selected.id); if (p) turnTo(p.x, p.y + 1, p.z); }
      else if (kind === "poi") {
        const info = placeInfo.get(selected.id);
        if (info?.marker) { pin.on = true; pin.x = info.x; pin.z = info.z; select("pin", "", pin.x, pin.z); }
        else if (BL.destinationMap.guide?.(selected.id)) { closeFull(true); BL.hud.toast("Guide me · follow the orange line on the minimap"); }
        else cardText.textContent = "There is no way to guide you there from here.";
      } else if (kind === "land") {
        const land = landInfo.get(selected.id);
        // Same tab, through a link that sends no referrer and no opener, as an independent site's always went
        // (docs/cave-connections.md): the land gets its registered address and nothing of this page.
        if (land?.href) {
          closeFull(true);
          const link = document.createElement("a");
          link.href = land.href; link.rel = "noopener noreferrer"; link.referrerPolicy = "no-referrer"; link.click();
        }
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

    // ---------- the panel ----------
    const SVG = "http://www.w3.org/2000/svg";
    const iconOf = name => {
      const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
      svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
      path.setAttribute("d", BL.destinationAtlas?.ICONS?.[name] || "M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z");
      svg.append(path);
      return svg;
    };
    const heading = (text, ink) => { const h = document.createElement("h3"); h.textContent = text; if (ink) h.style.color = ink; return h; };
    // A place chosen in the list: its card, and the map brought round to it where it lies on this floor.
    const pickPlace = info => {
      if (info.layer && layer === "all") setLayer(info.layer);
      if (Number.isFinite(info.x)) { fcx = info.x; fcz = info.z; follow = false; }
      select("poi", info.name, 0, 0);
    };
    const buildPlaces = () => {
      placesList.replaceChildren(); placeInfo.clear(); landInfo.clear();
      const groups = new Map();
      for (const info of places) {
        placeInfo.set(info.name, info);
        let section = groups.get(info.group);
        if (!section) { section = document.createElement("section"); section.append(heading(info.group, GROUP_INK[info.group])); groups.set(info.group, section); }
        const row = document.createElement("button"), name = document.createElement("span"), far = document.createElement("small");
        row.type = "button"; row.dataset.place = info.name; row.dataset.layer = info.layer || "surface";
        row.setAttribute("aria-pressed", "false");
        row.style.setProperty("--place-ink", GROUP_INK[info.group] || "var(--ui-muted)");
        name.textContent = info.label;
        far.textContent = info.level || (Number.isFinite(info.x) ? `${metresTo(info.x, info.z)} m` : "");
        // The place last chosen for a look, as the dialog marked it: its row says so, to a reader too.
        if (info.selected) { row.setAttribute("aria-current", "true"); far.textContent = far.textContent ? `${far.textContent} · Last chosen` : "Last chosen"; }
        row.append(iconOf(info.name), name, far);
        row.addEventListener("click", () => pickPlace(info));
        section.append(row);
      }
      for (const group of ["Play", "Explore", "Learn"]) if (groups.has(group)) placesList.append(groups.get(group));
      for (const [group, section] of groups) if (!section.parentNode) placesList.append(section);
      for (const group of lands) {
        const section = document.createElement("section");
        section.append(heading(group.title));
        for (const land of group.entries) {
          landInfo.set(land.id, land);
          const row = document.createElement("button"), name = document.createElement("span"), kind = document.createElement("small");
          row.type = "button"; row.dataset.land = land.id; row.setAttribute("aria-pressed", "false");
          name.textContent = land.label; kind.textContent = land.kind || "";
          row.append(iconOf(""), name, kind);
          row.addEventListener("click", () => select("land", land.id, 0, 0));
          section.append(row);
        }
        placesList.append(section);
      }
      if (!placesList.children.length) placesList.append(heading("No places to choose here"));
      layersBar.hidden = !places.some(p => p.layer);
      setLayer("all");
    };
    const setLayer = value => {
      layer = value;
      for (const button of layersBar.children) button.setAttribute("aria-pressed", String(button.dataset.mapLayer === value));
      for (const row of placesList.querySelectorAll("[data-place]")) row.hidden = value !== "all" && row.dataset.layer !== value;
      for (const section of placesList.children) if (section.tagName === "SECTION") section.hidden = !Array.from(section.querySelectorAll("button")).some(row => !row.hidden);
    };
    const onLayers = e => { const value = e.target.closest?.("[data-map-layer]")?.dataset.mapLayer; if (value) setLayer(value); };
    const setTab = next => {
      tab = next;
      tabPlaces.setAttribute("aria-selected", String(tab === "places")); tabPlayers.setAttribute("aria-selected", String(tab === "players"));
      placesList.hidden = tab !== "places"; playersList.hidden = tab !== "players";
      layersBar.dataset.tab = tab;
      playersSeen = "";
      if (tab === "players") showPlayers();
    };
    // The players tab, drawn while it shows at the card's pace: a row a player, made again only when who is here changes.
    let playersSeen = "";
    const playerRows = [];
    const showPlayers = () => {
      if (tab !== "players") return;
      let ids = "";
      for (let i = 0; i < playerCount; i++) ids += players[i].id + "|";
      if (ids !== playersSeen) {
        playersSeen = ids; playerRows.length = 0;
        playersList.replaceChildren();
        if (!playerCount) {
          const empty = document.createElement("p");
          empty.textContent = BL.net?.state.me ? "Nobody else is here right now." : "Sign in to see the other players here.";
          playersList.append(empty);
        }
        for (let i = 0; i < playerCount; i++) {
          const p = players[i], row = document.createElement("button"), name = document.createElement("span"), far = document.createElement("small");
          row.type = "button"; row.dataset.player = p.id; row.setAttribute("aria-pressed", "false");
          name.textContent = p.name;
          const dot = document.createElement("i"); dot.textContent = p.name.slice(0, 2).toUpperCase(); dot.setAttribute("aria-hidden", "true");
          row.append(dot, name, far);
          const id = p.id;
          row.addEventListener("click", () => select("player", id, 0, 0));
          playersList.append(row); playerRows.push(far);
        }
        markRows();
      }
      for (let i = 0; i < playerCount; i++) {
        const text = `${metresTo(players[i].x, players[i].z)} m${tracked === players[i].id ? " · tracked" : ""}`;
        if (playerRows[i] && playerRows[i].textContent !== text) playerRows[i].textContent = text;
      }
    };
    const showSettings = () => {
      radarSwitch.setAttribute("aria-checked", String(on));
      rangeInput.value = String(zoomIndex); rangeOut.textContent = `${RANGES[zoomIndex]} m`;
      rangeInput.disabled = !on;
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
        if (!onLayer(p)) continue;
        project(v, p.x, p.z, 0);
        const d = Math.hypot(out.x - px, out.y - py);
        if (d < best) { best = d; kind = "poi"; id = p.name; }
      }
      if (mode === "floor") for (const p of places) {
        if (!p.marker) continue;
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
      // Escape closes the map itself, as the dialog it replaced did, whether or not the browser sends its own cancel.
      if (key === "Escape") { e.preventDefault(); e.stopPropagation(); closeFull(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.("button") && (key === "Enter" || key === " ")) return;
      if (e.target.closest?.("input") && key !== "i" && key !== "I") return;
      let used = true;
      if (key === "ArrowLeft" || key === "a" || key === "A") panBy(step, 0);
      else if (key === "ArrowRight" || key === "d" || key === "D") panBy(-step, 0);
      else if (key === "ArrowUp" || key === "w" || key === "W") panBy(0, step);
      else if (key === "ArrowDown" || key === "s" || key === "S") panBy(0, -step);
      else if (key === "+" || key === "=") zoomAt(0.7, wide.mx, wide.my);
      else if (key === "-" || key === "_") zoomAt(1 / 0.7, wide.mx, wide.my);
      else if (key === "c" || key === "C") follow = true;
      else if (key === "n" || key === "N") setOrient(!northUp);
      else if ((key === "i" || key === "I") && e.shiftKey) setOn(!on);
      else if (key === "i" || key === "I") closeFull();
      else used = false;
      if (used) { e.preventDefault(); e.stopPropagation(); }
    };
    const openFull = () => {
      // With the corner minimap off, closing the map let go of the place, which the next frame learns again: a Map
      // pressed before then learns it now, or it would open the old dialog in the map's place.
      if (!fullOpen && !mode) update(performance.now());
      // Asked afresh: the radar's own reading of it is up to `HIDE_CHECK_MS` old, and a Map pressed as the Controls panel
      // closes would otherwise open the old dialog.
      const scene = current();
      if (fullOpen || !mode || !scene || blockedIn(scene)) return false;
      owner = current();
      places = scene.floorPlaces?.() || BL.destinationMap.places?.() || []; lands = BL.destinationMap.lands?.() || [];
      buildPlaces(); setTab("places"); showSettings();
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
      places = lands = []; placeInfo.clear(); landInfo.clear(); placesList.replaceChildren(); playersList.replaceChildren(); playersSeen = "";
      if (!on) { releaseScene(); show(false); }
      if (chosen) document.getElementById("scene")?.focus({ preventScroll: true });
      BL.destinationMap.mergedClosed?.(chosen);
    };
    // A close event queued by an earlier closing may arrive after the map has opened again: only a map no longer open
    // is closed by it.
    const onFullClose = () => { if (fullOpen && !full.open) closeFull(); };

    // ---------- the radar's own controls ----------
    const save = () => { try { localStorage.setItem(inKeep ? KEEP_KEY : KEY, on ? "1" : "0"); localStorage.setItem(ZOOM_KEY, String(zoomIndex)); } catch { /* No persistence. */ } };
    const showToggle = () => { if (toggle) { toggle.setAttribute("aria-pressed", String(on)); toggle.textContent = on ? "Corner minimap: on" : "Corner minimap: off"; } };
    const show = visible => {
      if (visible === shown) return;
      shown = visible; root.hidden = !visible;
      if (visible) resizeView(radar);
    };
    // The floor plan's title: the place's own name, as the tab says it (router.js), else the banner's line for the zone.
    const placeName = () => {
      const floor = current()?.floorName;
      if (floor) return floor;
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
      showSettings();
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
    // A game, game mode or a modal dialog over the radar keep it hidden and the full map closed.
    const blockedIn = scene => {
      const body = document.body.classList;
      return body.contains("game-mode") || body.contains("cloud-hopper-active") || body.contains("arcade-game") || GAMES.has(scene.id) || !fullOpen && !!document.querySelector("dialog:modal");
    };
    const update = (now, layoutOnly = false) => {
      // The radar's work runs only while it shows or the full map is open; otherwise the place is only kept known, so
      // the full map opens at once wherever it can draw.
      const scene = ready() ? current() : null;
      if (fullOpen && scene !== owner) closeFull();
      if (scene !== lastScene) {
        releaseScene(); lastScene = scene;
        const keep = !!scene && KEEP_SCENES.has(scene.id);
        if (keep !== inKeep) { inKeep = keep; on = readOn(); showToggle(); showSettings(); }
      }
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
        blocked = blockedIn(scene);
        // Under the ground (HQ, its basement, a chamber under a lake) the surface's map says nothing true: the floor plan.
        const top = map ? map.surfaceAt(at.x, at.z) : NaN;
        under = Number.isFinite(top) && at.y < top - UNDER;
        // The floor plan is taken again once the visitor has walked or climbed far enough from where it was taken.
        // Outdoors it is taken too, for the detail laid over the terrain.
        const open = !!map && !under;
        const riseLimit = open ? 8 : RESURVEY_RISE;
        if (scene.root && (!survey || sOpen !== open) && (surveyScene !== scene || sOpen !== open || Math.hypot(at.x - sX, at.z - sZ) > RESURVEY_MOVE || Math.abs(at.y - sY) > riseLimit)) startSurvey(scene, at, open);
      }
      const next = map && !under ? "terrain" : scene.root && (surveyScene === scene) ? "floor" : "";
      if (next !== mode) { mode = next; selected.kind = ""; }
      if (!mode || blocked && !fullOpen || !on && !fullOpen) { show(false); if (fullOpen && !mode) closeFull(); return; }
      // Boot can size the radar without visiting nodes whose world matrices have not been drawn yet.
      if (layoutOnly) { setCaption(); show(!fullOpen); return; }
      // Outdoors the detail is surveyed once the terrain picture is whole.
      if (mode === "terrain" && painted < TERRAIN) bakeStep();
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
        if (now >= cardAt) { cardAt = now + CARD_MS; showCard(); showPlayers(); }
        return;
      }
      show(true);
      if (!radar.w) return;
      const moved = Math.abs(at.x - lastRadarX) > 1e-3 || Math.abs(at.z - lastRadarZ) > 1e-3 || Math.abs(yaw - lastRadarYaw) > 1e-3 || Math.abs(range - RANGES[zoomIndex]) > 0.01 || painted < TERRAIN || !!survey;
      if (!moved && now - lastRadarAt < 50) return;
      lastRadarX = at.x; lastRadarZ = at.z; lastRadarYaw = yaw; lastRadarAt = now;
      drawRadar(t);
    };
    const setOn = next => {
      on = !!next; save(); showToggle(); showSettings();
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      if (!fullOpen) BL.hud?.toast?.(touch ? (on ? "Corner minimap on · tap it for the full map" : "Corner minimap off") : on ? "Corner minimap on · I opens the map, Shift+I hides it" : "Corner minimap off · Shift+I shows it, I opens the map");
      if (!on && !fullOpen) { releaseScene(); show(false); }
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
    const onSwitch = () => setOn(!on);
    const onRange = () => setZoom(Number(rangeInput.value));
    const onTabPlaces = () => setTab("places"), onTabPlayers = () => setTab("players");
    const listeners = [
      [window, "keydown", onKeyDown, true], [window, "keyup", onKeyUp, true], [window, "blur", onBlur],
      [radar.canvas, "wheel", onWheel, { passive: false }], [radar.canvas, "click", onRadarClick],
      [zoomIn, "click", onIn], [zoomOut, "click", onOut], [expand, "click", onExpand], [toggle, "click", onToggle],
      [wide.canvas, "pointerdown", onDown], [wide.canvas, "pointermove", onMove], [wide.canvas, "pointerup", onUp],
      [wide.canvas, "pointercancel", onCancel], [wide.canvas, "lostpointercapture", onCancel], [wide.canvas, "wheel", onFullWheel, { passive: false }],
      [full, "keydown", onFullKey], [full, "cancel", onFullCancel], [full, "close", onFullClose],
      [fullClose, "click", onCloseButton], [fullCenter, "click", onCenter], [fullOrient, "click", onOrient],
      [fullIn, "click", onFullIn], [fullOut, "click", onFullOut], [cardA, "click", onCardA], [cardB, "click", onCardB],
      [radarSwitch, "click", onSwitch], [rangeInput, "input", onRange], [tabPlaces, "click", onTabPlaces], [tabPlayers, "click", onTabPlayers], [layersBar, "click", onLayers]
    ];
    for (const [node, type, fn, opts] of listeners) node?.addEventListener(type, fn, opts);
    showToggle(); showSettings();

    return {
      update, get on() { return on; }, toggle: () => setOn(!on), set: setOn, open: openFull, close: closeFull,
      debug: {
        get baked() { return painted / TERRAIN; }, get shown() { return shown; }, get full() { return fullOpen; }, get range() { return RANGES[zoomIndex]; },
        get players() { return playerCount; }, get faces() { return faces.size; }, get selected() { return selected.kind; }, get tracked() { return tracked; },
        get pin() { return pin.on ? { x: pin.x, z: pin.z } : null; }, get mode() { return mode; }, get under() { return under; }, get at() { return { x: at.x, y: at.y, z: at.z, top: map ? map.surfaceAt(at.x, at.z) : null }; }, get planReady() { return planReady; }, get surveying() { return !!survey || planPending; }, get tab() { return tab; }, get layer() { return layer; }, get places() { return places.length; }, setTab, place: name => { const info = placeInfo.get(name); if (info) pickPlace(info); return !!info; }, zoom: setZoom, tap: (x, y) => tapAt(x * wide.dpr, y * wide.dpr)
      },
      dispose() {
        closeFull();
        observer.disconnect();
        radar.compass = wide.compass = null;
        for (const [node, type, fn, opts] of listeners) node?.removeEventListener(type, fn, opts);
        releaseScene(); faces.clear(); facesWanted.length = 0; show(false);
      }
    };
  };
  BL.minimap = { create, RANGES };
})();
