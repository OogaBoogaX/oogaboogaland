// Cold Storj's ground and mountain (keep-layout.js `STORJ`), in the land's frame: one smooth mesh over the layout's
// own height (`storjHeight`), built as the Genesis Vault's roof is (poker-glacier.js `cavern`): a grid of jittered
// points, two triangles a cell, each tinted from its palette's bands by a low wave. Where the mountain stands
// (`storjSpires`) it is the vault's glacier ice in the deep blue of the dice, banded lighter on its gentler slopes,
// splintered on its steep ones, and frosted as the vault is (poker-ice.js `material`, gl-renderer's `frostSkin`); round it the
// foundation is Portal Island's slate, black sand to the water, its rim strewn with ice dice (keep-models.js `storjDice`). The
// terrain's blocks under it are only the sea bed (keep-models.js `terrain`). Over the tunnel's mouth the ice runs on
// above the passage's stone vault and down to the gate's top (keep-models.js `storjGate`), open only before its face.
//
// `tiles(lite)` is built once for each renderer kind: `{ slate, ice, x, z }` a tile `TILE` metres square, its middle
// at (x, z), `ice` null where no mountain stands in it.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, L = BL.keepLayout, { sin, cos, abs, PI } = Math, tau = 2 * PI;
  const S = L.STORJ, rgb = BL.math.hexToRgb, tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // The ice in the deep blue Cold Storj's dice show (keep-models.js `iceDie`), a narrow band of its tones either side
  // of it, glowing as they do (`GLOW`).
  const blues = ["#1a7fc2", "#1f88cb", "#2490d3", "#2a98da", "#31a0e0", "#38a7e5", "#41aee9", "#4ab4ed"].map(rgb), GLOW = 0.49;
  const SLATE = ["#2a2c31", "#33353b", "#212226", "#2e3036"].map(rgb), ASH = rgb("#1b1b1e"), WET = rgb("#141416");
  const X0 = S.west, X1 = S.harbour.x1 - 30, Z0 = S.z - S.r - 20, Z1 = S.z + S.r + 20, TILE = 40;
  // The Ember Den's frost (poker-glacier.js `layered`), over one atlas spanning the mountain.
  const LAYERS = [S.z + 13, 1 / 17, 0.94], ATLAS_MIN = [X0, -2, Z0], ATLAS_MAX = [X1, S.peak.top + 4, Z1];
  const frost = (g, lite) => {
    BL.pokerIce.material(g, lite); g.castShadow = false;
    if (g.imageSurface) { g.imageSurface.atlasMin = ATLAS_MIN; g.imageSurface.atlasMax = ATLAS_MAX; g.frostSkin = 1; g.frostLayers = LAYERS; }
    return BL.pokerMarble.staticMesh(g);
  };
  const mulberry32 = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // The mesh's height: the ground's, but over the mouth's slot the ice's: behind the wall's face the mountain's, never
  // under the top of the passage's stone vault (`CROWN`), and over the gate's depth just under its top, so the ice
  // comes down onto the gate where the mountain is cut back before the wall.
  const G = S.gate, CROWN = S.mouth.y + S.mouth.spring + S.mouth.rise + 2 * G.lining + 0.3;
  const skin = (x, z) => !L.inStorjMouth(x, z) ? L.storjHeight(x, z) : x < S.wall.x ? Math.max(CROWN, L.storjSpires(x, z)) : G.top - 0.2;
  // Whether a point of the mesh is in the mouth over the gate's depth: a cell from one down to the ground before the
  // gate's face would cross the arch.
  const overGate = (x, z) => L.inStorjMouth(x, z) && x >= S.wall.x, FACE = S.mouth.x + G.front + 0.1;
  // A splinter of ice up from (x, y, z), the vault's (poker-glacier.js `tooth`): three rings of five, unmatched strata
  // and a broken tip.
  const tooth = (g, rng, x, y, z, w, h, d, lean, shade) => {
    const angle = rng() * tau, n = 5, bright = blues[Math.min(7, shade + 2)];
    let last;
    for (let k = 0; k < 3; k++) {
      const t = k === 0 ? 0 : k === 1 ? 0.35 : 0.81, row = [];
      for (let i = 0; i < n; i++) {
        const a = angle + i * tau / n, u = (k === 0 ? 0.81 : k === 1 ? 1 : 0.32) * (0.82 + 0.3 * rng());
        row.push(M.pushVert(g, x + lean * t + w * cos(a) * u, y + h * (t + 0.09 * (rng() - 0.5)), z + d * sin(a) * u));
      }
      if (last) for (let j = 0; j < n; j++) M.face(g, [last[j], row[j], row[(j + 1) % n], last[(j + 1) % n]], tint(blues[Math.min(7, shade + ((j + 2) % 3))], 0.88 + rng() * 0.18), { emissive: GLOW });
      last = row;
    }
    const tip = M.pushVert(g, x + lean + 0.11 * w, y + h, z + 0.19 * d);
    for (let i = 0; i < n; i++) M.face(g, [last[i], tip, last[(i + 1) % n]], i % 2 ? bright : blues[shade], { emissive: GLOW });
  };
  const build = (lite) => {
    const step = lite ? 3 : 1.5, nx = Math.ceil((X1 - X0) / step), nz = Math.ceil((Z1 - Z0) / step), jit = step * 0.3;
    // The grid's points, jittered once for the whole island so the tiles meet.
    const px = new Float32Array((nx + 1) * (nz + 1)), py = new Float32Array(px.length), pz = new Float32Array(px.length), coast = new Float32Array(px.length);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const k = i * (nz + 1) + j, inner = i > 0 && i < nx && j > 0 && j < nz;
      const x = X0 + i * step + (inner ? (L.hash2(i, j) - 0.5) * 2 * jit : 0), z = Z0 + j * step + (inner ? (L.hash2(j + 911, i + 37) - 0.5) * 2 * jit : 0);
      px[k] = x; pz[k] = z; coast[k] = L.storjCoast(x, z);
      py[k] = skin(x, z) + (inner ? (L.hash2(i + 71, j + 5) - 0.5) * 0.19 : 0);
    }
    const tw = Math.ceil((X1 - X0) / TILE), td = Math.ceil((Z1 - Z0) / TILE), out = [];
    for (let ti = 0; ti < tw; ti++) for (let tj = 0; tj < td; tj++) {
      const rng = mulberry32(7301 + ti * 131 + tj), slate = M.geometry(), ice = M.geometry();
      const seenS = new Map(), seenI = new Map();
      const at = (g, seen, k) => { let v = seen.get(k); if (v === undefined) { v = M.pushVert(g, px[k], py[k], pz[k]); seen.set(k, v); } return v; };
      const i0 = Math.floor(ti * TILE / step), i1 = Math.min(nx, Math.floor((ti + 1) * TILE / step)), j0 = Math.floor(tj * TILE / step), j1 = Math.min(nz, Math.floor((tj + 1) * TILE / step));
      const tri = (a, b, c) => {
        const x = (px[a] + px[b] + px[c]) / 3, y = (py[a] + py[b] + py[c]) / 3, z = (pz[a] + pz[b] + pz[c]) / 3;
        // How level the face lies: its normal's upward share.
        const ux = px[b] - px[a], uy = py[b] - py[a], uz = pz[b] - pz[a], vx = px[c] - px[a], vy = py[c] - py[a], vz = pz[c] - pz[a];
        const nx_ = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz_ = ux * vy - uy * vx, up = abs(ny) / (Math.hypot(nx_, ny, nz_) || 1);
        // Wound to face up (the renderer culls back faces, counter-clockwise in front).
        const f = ny >= 0 ? [a, b, c] : [a, c, b];
        // The vault's wave, drawn out to the mountain's size.
        const wave = sin(z * 0.23 + sin(x * 0.07) * 2 + x * 0.07) + 0.46 * cos(z * 0.47 - 0.05 * x) + 0.3 * sin(y * 0.21);
        if (L.storjSpires(x, z) > S.mouth.y + 0.6 || L.inStorjMouth(x, z)) {
          // Ice: snow on the gentle slopes and higher up, the vault's blues in bands down its steep faces.
          const snow = up > 0.82 - 0.12 * Math.min(1, y / S.peak.top), k = snow ? 6 + (rng() > 0.55 ? 1 : 0) : Math.max(0, Math.min(5, Math.floor(2.4 + 1.55 * wave + 1.4 * up)));
          M.face(ice, f.map((v) => at(ice, seenI, v)), tint(blues[k], 0.88 + rng() * 0.18), { emissive: GLOW });
          if (!snow && up < 0.55 && rng() < (lite ? 0.02 : 0.07)) for (let l = 0; l < (lite ? 1 : 3); l++) tooth(ice, rng, x + 0.3 * l, y - 0.2, z + 0.2 * rng(), 0.12 + 0.3 * rng(), 0.8 + rng() * 2.6, 0.2 + 0.2 * rng(), (rng() - 0.5) * 0.8, 3 + Math.floor(rng() * 3));
          return;
        }
        // Slate: black sand down to the water, the slate's greys in bands above.
        let color;
        if (y < L.SEA + 1.6) color = tint(y < L.SEA + 0.8 ? WET : ASH, 0.85 + rng() * 0.3);
        else color = tint(SLATE[Math.max(0, Math.min(3, Math.floor(1.6 + 1.2 * wave)))], 0.78 + rng() * 0.4 - (1 - up) * 0.25);
        M.face(slate, f.map((v) => at(slate, seenS, v)), color);
      };
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
        const a = i * (nz + 1) + j, b = a + nz + 1, c = b + 1, d = a + 1;
        // Out past the shore under the water, or from over the gate down to the ground before its face: no ground of the
        // mesh's. (Down beside the arch, into the gate's wings, the cells stay: their stone hides them, and without them
        // the mountain's face is open over the wings.)
        if (Math.max(coast[a], coast[b], coast[c], coast[d]) < -5) continue;
        if ((overGate(px[a], pz[a]) || overGate(px[b], pz[b]) || overGate(px[c], pz[c]) || overGate(px[d], pz[d])) && Math.max(px[a], px[b], px[c], px[d]) > FACE) continue;
        if ((i + j) & 1) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
      }
      if (!slate.faces.length && !ice.faces.length) continue;
      out.push({ slate: BL.pokerMarble.staticMesh(slate), ice: ice.faces.length ? frost(ice, lite) : null, x: X0 + (ti + 0.5) * TILE, z: Z0 + (tj + 0.5) * TILE });
    }
    return out;
  };
  const built = [null, null];
  BL.keepStorjMountain = { tiles: (lite) => built[lite ? 1 : 0] || (built[lite ? 1 : 0] = build(lite)) };
})();
