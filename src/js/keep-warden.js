// The Frost Warden: the giant yeti at the far end of the caves beneath Cold Storj (keep-beneath-foes.js; scene-keep.js `FROST_WARDEN`, keep-foes-sim.js
// `frostwarden`), from the maintainer's picture of him: a hunched white brute in long matted fur, bare only in the face,
// the hands and the feet, with straps crossed at an iron ring on his back, a belt hung with skulls and chains, and a
// great spiked mace of rusted iron on a long haft.
//
// He is sculpted smooth with keep-sculpt.js in the Spiked Skeleton's units (half his height), as the Draugr is
// (keep-draugr.js): each part about its own joint, scaled to metres at the end, at three levels by his distance from the
// eye (`detail`). A part of him is a round hide with its fur laid over it in broad curling locks, lit as one soft mass
// (`fur`), so every part is closed. He holds the mace in both hands, wherever along it a pose puts
// them; his legs step as the Spiked Skeleton's do. Nothing here allocates after `rig`.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild } = BL.scene, { cachedSteps } = BL.models, { quat } = BL.math;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, PI, TAU, clamp, lerp, ramp, bell, pause, hash, noise, put, forged, mold, sheet, rod, ball, shade, finish, pack, LINK } = BL.keepSculpt;
  const { limb, frame, place, legs, J: BONES, DIMS: GIANT, STRIDE } = BL.keepSpiked, S = GIANT.height / 2, smooth = (t) => t * t * (3 - 2 * t);
  // His joints: the Spiked Skeleton's legs under far wider shoulders and longer arms, his head low and forward.
  const J = { ...BONES, hipX: 0.215, shoulderX: 0.45, shoulderY: 0.53, neck: 0.64, neckZ: 0.13, upper: 0.45, fore: 0.45 };
  const DIMS = { hip: J.hip * S, neck: (J.waist + J.neck) * S, height: GIANT.height };

  // ---------- his paints ----------
  const tint = (out, r, g, b, k) => { out[0] = lerp(out[0], r, k); out[1] = lerp(out[1], g, k); out[2] = lerp(out[2], b, k); };
  // The hide under the fur, seen only between its locks.
  const PELT = (x, y, z, e, out) => put(out, 150, 140, 128, 0.6 + 0.4 * noise(x * 26, y * 26, z * 26));
  // His bare skin: grey with violet in it, creased and warty.
  const SKIN = (x, y, z, e, out) => {
    const n = noise(x * 32, y * 32, z * 32), f = noise(x * 110, y * 110, z * 110), crease = ramp(0.06, 0.01, abs(noise(x * 48 + n, y * 62, z * 48) - 0.5));
    put(out, 128, 122, 128, 0.6 + 0.42 * n + 0.18 * f); tint(out, 104, 84, 98, 0.35 * ramp(0.5, 0.78, noise(x * 17 + 4, y * 17, z * 17))); tint(out, 62, 52, 60, 0.4 * crease);
  };
  const HIDE = (x, y, z, e, out) => { const n = noise(x * 36, y * 36, z * 36), f = noise(x * 120, y * 60, z * 120); put(out, 72, 47, 35, 0.42 + 0.55 * n + 0.35 * f); tint(out, 124, 90, 66, 0.6 * ramp(0.008, 0.001, e)); };
  const STRAP = (x, y, z, e, out) => { const n = noise(x * 60, y * 60, z * 60); put(out, 90, 60, 44, 0.42 + 0.65 * n); tint(out, 42, 28, 22, 0.6 * ramp(0.62, 0.8, noise(x * 18, y * 18, z * 18))); };
  const RAG = (x, y, z, e, out) => { const n = noise(x * 28, y * 12, z * 28), f = noise(x * 110, y * 50, z * 110); put(out, 108, 76, 57, 0.36 + 0.55 * n + 0.3 * f); tint(out, 52, 32, 26, 0.7 * ramp(0.52, 0.8, noise(x * 13 + 3, y * 9, z * 13))); tint(out, 164, 122, 88, 0.55 * ramp(0.014, 0.002, e)); };
  const LINER = (x, y, z, e, out) => put(out, 56, 38, 30, 0.6 + 0.6 * noise(x * 30, y * 18, z * 30));
  const BONE = (x, y, z, e, out) => { const n = noise(x * 40, y * 40, z * 40); put(out, 196, 166, 118, 0.56 + 0.5 * n); tint(out, 96, 62, 36, 0.7 * ramp(0.5, 0.78, noise(x * 24 + 9, y * 24, z * 24))); };
  const FANG = (x, y, z, e, out) => { put(out, 226, 196, 132, 0.8 + 0.3 * noise(x * 90, y * 90, z * 90)); };
  const CLAW = (x, y, z, e, out) => { put(out, 66, 58, 64, 0.5 + 0.8 * noise(x * 60, y * 60, z * 60)); };
  const IRON = forged(0, 0, 0.95);
  const STEEL = (x, y, z, e, out) => { const n = noise(x * 50, y * 50, z * 50); put(out, 136, 134, 138, 0.42 + 0.75 * n); tint(out, 104, 58, 36, 0.4 * ramp(0.55, 0.8, noise(x * 22, y * 22, z * 22 + 5))); };
  // The mace's head: old iron, red with rust that has flaked away in patches to the grey, pitted black.
  const RUST = (x, y, z, e, out) => {
    const n = noise(x * 13, y * 13, z * 13) * 0.62 + noise(x * 34, y * 34, z * 34) * 0.38, f = noise(x * 95, y * 95, z * 95), pit = ramp(0.2, 0.1, noise(x * 58, y * 58, z * 58));
    put(out, 98, 96, 98, 0.4 + 0.7 * f); tint(out, 128, 62, 42, 0.8 * ramp(0.53, 0.62, n)); tint(out, 78, 38, 28, 0.7 * ramp(0.6, 0.72, n)); tint(out, 26, 20, 20, 0.85 * pit);
    const k = 0.78 + 0.4 * f; out[0] *= k; out[1] *= k; out[2] *= k;
  };
  const WOOD = (x, y, z, e, out) => { const g = noise(x * 90, y * 7, z * 90), n = noise(x * 20, y * 5, z * 20); put(out, 84, 66, 52, 0.36 + 0.55 * g + 0.35 * n); };

  // ---------- his shapes ----------
  // Rows of numbers by a height, smoothly between them: `(y, column)`.
  const table = (rows) => (y, c) => {
    const n = rows.length - 1; let i = 0; while (i < n - 1 && y < rows[i + 1][0]) i++;
    const a = rows[i], b = rows[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), slope = (j) => { const p = rows[max(0, j - 1)], q = rows[min(n, j + 1)]; return (q[c] - p[c]) / (q[0] - p[0]) * (b[0] - a[0]); };
    const m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * m1;
  };
  // His trunk from the hump of his back down: half its width, its depth before and behind, and how far forward it lies.
  const TRUNK = table([[1.9, 0.02, 0.02, 0.02, -0.05], [1.88, 0.12, 0.07, 0.1, -0.055], [1.81, 0.25, 0.13, 0.2, -0.055], [1.72, 0.345, 0.18, 0.27, -0.045], [1.6, 0.41, 0.23, 0.32, -0.03], [1.42, 0.42, 0.28, 0.32, 0], [1.22, 0.36, 0.29, 0.27, 0.01], [1.05, 0.31, 0.26, 0.22, 0.01], [0.88, 0.29, 0.22, 0.21, 0]]);
  const trunkAt = (a, y, grow = 0) => { const c = cos(a), r = max(0.004, TRUNK(y, 1)); return [sin(a) * (r + grow), y, TRUNK(y, 4) + c * (TRUNK(y, c > 0 ? 2 : 3) + grow)]; };
  // His head, narrow and sloped back to a crest; the face let into it by where on it (x, y) is.
  const HEAD = table([[1.94, 0.012, 0.012, 0.02, 0.08], [1.925, 0.05, 0.05, 0.07, 0.085], [1.88, 0.108, 0.095, 0.13, 0.115], [1.82, 0.14, 0.12, 0.155, 0.14], [1.73, 0.15, 0.125, 0.16, 0.155], [1.64, 0.138, 0.12, 0.13, 0.16], [1.57, 0.1, 0.095, 0.09, 0.15], [1.53, 0.02, 0.02, 0.02, 0.14]]);
  const EYE = { x: 0.046, y: 1.772 }, MOUTH = { y: 1.65, half: 0.064, tall: 0.026 };
  // How wide the light at each eye is.
  const FLARE = 0.15;
  const mouth = (x, y) => { const w = x / MOUTH.half, up = MOUTH.y + 0.012 * w * w; return ramp(1.15, 0.72, hypot(w, (y - up) / (MOUTH.tall * (1 - 0.25 * w * w)))); };
  const socket = (x, y) => ramp(1.25, 0.5, hypot((abs(x) - EYE.x) / 0.028, (y - EYE.y - 0.2 * (abs(x) - EYE.x)) / 0.019));
  const headAt = (a, y, grow = 0) => {
    const c = cos(a), x = sin(a) * (max(0.004, HEAD(y, 1)) + grow); let z = HEAD(y, 4) + c * (HEAD(y, c > 0 ? 2 : 3) + grow);
    if (c > 0) {
      const X = abs(x), brow = 1.792 + 0.34 * (X - 0.05);
      z += 0.066 * bell(x, 0.08) * bell(y - 1.668, 0.066) + 0.064 * bell(y - brow, 0.024) * bell(x, 0.1) - 0.012 * bell(x, 0.014) * bell(y - 1.805, 0.02)
        + 0.03 * bell(x, 0.036) * bell(y - 1.726, 0.026) + 0.022 * bell(X - 0.032, 0.014) * bell(y - 1.714, 0.013) - 0.026 * bell(X - 0.016, 0.01) * bell(y - 1.704, 0.009)
        + 0.02 * bell(X - 0.088, 0.026) * bell(y - 1.735, 0.024) - 0.036 * socket(x, y) - 0.05 * mouth(x, y) + 0.01 * bell(hypot(x / MOUTH.half, (y - MOUTH.y) / 0.034) - 1.18, 0.2)
        + 0.0045 * sin((y - 1.7) * 230 + X * 40) * bell(x, 0.05) * bell(y - 1.845, 0.03) + 0.004 * sin(X * 210 + y * 90) * bell(X - 0.05, 0.03) * bell(y - 1.712, 0.03);
    }
    return [x, y, z];
  };
  // How bare his face is there: an oval from his brow to under his lip.
  const bare = (x, y, z) => z < 0.18 ? 0 : ramp(1.16, 0.94, hypot(x / (0.108 - 0.02 * ramp(1.66, 1.6, y)), (y - 1.725) / 0.118));
  // An arm's and a leg's lengths, each about its own joint's line: half its width at a height.
  const UPPER = table([[1.68, 0.012], [1.665, 0.085], [1.6, 0.17], [1.5, 0.198], [1.36, 0.182], [1.2, 0.158], [1.08, 0.15], [0.98, 0.115], [0.93, 0.02]]);
  const FORE = table([[1.17, 0.015], [1.14, 0.09], [1.05, 0.165], [0.94, 0.185], [0.82, 0.165], [0.74, 0.13], [0.7, 0.098], [0.685, 0.02]]);
  const THIGH = table([[1.16, 0.02], [1.13, 0.09], [1.05, 0.165], [0.92, 0.2], [0.76, 0.19], [0.6, 0.158], [0.48, 0.13], [0.43, 0.02]]);
  const SHIN = table([[0.68, 0.02], [0.655, 0.1], [0.56, 0.155], [0.4, 0.158], [0.26, 0.142], [0.17, 0.135], [0.13, 0.12], [0.115, 0.02]]);
  // The mane his face stands out of, half its width with its depth before and behind and how far forward it lies; his
  // beard, tapering to a point on his breast; and the fur about an ankle, which hides his heel.
  const MANE = table([[1.975, 0.01, 0.01, 0.01, 0.04], [1.955, 0.045, 0.05, 0.05, 0.045], [1.9, 0.115, 0.09, 0.1, 0.06], [1.84, 0.175, 0.115, 0.15, 0.08], [1.72, 0.215, 0.115, 0.18, 0.09], [1.6, 0.215, 0.12, 0.18, 0.09], [1.5, 0.17, 0.12, 0.14, 0.09], [1.45, 0.02, 0.02, 0.02, 0.09]]);
  const BEARD = table([[1.655, 0.02, 0.01, 0.02, 0.2], [1.63, 0.1, 0.06, 0.08, 0.215], [1.57, 0.135, 0.1, 0.1, 0.225], [1.48, 0.115, 0.1, 0.09, 0.235], [1.38, 0.072, 0.07, 0.06, 0.25], [1.3, 0.03, 0.03, 0.03, 0.262], [1.27, 0.006, 0.006, 0.006, 0.265]]);
  const ANKLE = table([[0.3, 0.02], [0.28, 0.1], [0.2, 0.155], [0.1, 0.178], [0.03, 0.182], [0.008, 0.17]]);
  const ovalAt = (T) => (a, y, grow = 0) => { const c = cos(a); return [sin(a) * (max(0.004, T(y, 1)) + grow), y, T(y, 4) + c * (max(0.004, T(y, c > 0 ? 2 : 3)) + grow)]; };
  const tubeAt = (T, front = 0, back = 0, deep = 1) => (a, y, grow = 0) => { const r = max(0.004, T(y, 1)) + grow, c = cos(a); return [sin(a) * r, y, c * r * deep + (c > 0 ? front : back) * abs(c) * min(1, r / 0.1)]; };

  // ---------- the figure ----------
  const JOINTS = { pelvis: [0, 0.9, 0], chest: [0, 0.9 + J.waist, 0], head: [0, 0.9 + J.waist + J.neck, J.neckZ], cloth: [0, 0.95, 0.28], back: [0, 0.95, -0.26],
    thigh: [0, 1.01, 0], shin: [0, 1.01 - J.thigh, 0], foot: [0, J.ankle, 0], upperArm: [0, 1.5, 0], forearm: [0, 1.05, 0], hand: [0, 1, 0], mace: [0, 0.4, 0] };
  // The straps of his harness on his trunk, each a way over it as (round him, height): up his breast, over the
  // shoulder and down to the ring between his shoulders, then on across to the other hip; and one across his breast.
  const RING = { y: 1.43, r: 0.062 };
  const STRAPS = [-1, 1].map((s) => [[s * 0.62, 0.98], [s * 0.72, 1.18], [s * 0.74, 1.4], [s * 0.84, 1.58], [s * 1.08, 1.73], [s * 1.57, 1.8], [s * 2.1, 1.735], [s * 2.58, 1.6], [s * PI, RING.y]])
    .concat([-1, 1].map((s) => [[s * PI, RING.y], [s * 2.62, 1.26], [s * 2.2, 1.1], [s * 1.95, 0.97]]), [[[-0.74, 1.36], [-0.35, 1.3], [0.1, 1.27], [0.5, 1.29], [0.74, 1.36]]]);
  const along = (path, t, c) => { const n = path.length - 1, g = clamp(t, 0, 1) * n, i = min(n - 1, floor(g)), w = g - i, a = path[max(0, i - 1)][c], b = path[i][c], d = path[i + 1][c], e = path[min(n, i + 2)][c]; return 0.5 * (2 * b + (d - a) * w + (2 * a - 5 * b + 4 * d - e) * w * w + (3 * b - a - 3 * d + e) * w * w * w); };
  const STUDS = STRAPS.flatMap((path) => { const out = []; for (let i = 0; i <= 24; i++) out.push(trunkAt(along(path, i / 24, 0), along(path, i / 24, 1), 0.04)); return out; });
  // How freely his fur grows at a point of his trunk: pressed down under the straps.
  const freed = (x, y, z) => { let d = 9; for (const p of STUDS) { const e = hypot(x - p[0], y - p[1], z - p[2]); if (e < d) d = e; } return ramp(0.045, 0.1, d); };

  // How fine each level is: its grids, its locks of fur to a square of his own metre, and what small work it keeps.
  const LEVELS = [{ grid: 0.62, hair: 1550, few: 7 }, { grid: 0.32, hair: 700, few: 4 }, { grid: 0.15, hair: 280, few: 3 }];

  const buildSteps = (level) => function* (slice = null) {
    const { grid, hair, few } = LEVELS[level], q = (n) => max(3, Math.round(n * grid)), near = level === 0, fine = level < 2;
    // Each of these is shaded on its own.
    const trunk = {}, upper = {}, fore = {}, hand = {}, thigh = {}, shin = {}, mace = {};
    const plate = (set, name) => (set[name] || (set[name] = {})).plate || (set[name].plate = mold()), soft = (set, name) => (set[name] || (set[name] = {})).soft || (set[name].soft = mold());
    const round = (M, nu, nv, f, y0, y1, paint, o) => sheet(M, q(nu), q(nv), (u, v) => f(u * TAU, lerp(y0, y1, v)), { paint, closed: true, ...o });
    const drape = (M, nu, nv, f, skip, from) => { sheet(M, nu, nv, f, { paint: RAG, skip, from }); sheet(M, nu, nv, f, { paint: LINER, skip, from, inward: true }); };

    // ---- fur ----
    // One lock from `p`: a flame of fur, broad low down and drawn to a curled point. `d` the way it lies on a hide that
    // faces `n`, `long`, `wide` its half width, `lift` how far its middle stands off, `curl` its point's bend to one side.
    // It is lit as the hide under it is, a little to its own side (`given`), so all of them read as one soft mass.
    const ROWS = fine ? [[0, 0.7, 0.62], [0.28, 1, 0.84], [0.62, 0.66, 1.0]] : [[0, 0.8, 0.66], [0.45, 1, 0.92]];
    const lockOut = (M, p, n, d, long, wide, lift, curl, tone, warm) => {
      let sx = n[1] * d[2] - n[2] * d[1], sy = n[2] * d[0] - n[0] * d[2], sz = n[0] * d[1] - n[1] * d[0];
      const l = hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const o = M.verts.length / 3, G = M.pigment, L = M.given || (M.given = []);
      const v = (t, side, up, k) => {
        const w = wide * side + curl * long * t * t, h = lift * long * sin(t * 2.5) + up * wide * 0.42 - 0.004;
        M.verts.push(p[0] + d[0] * long * t + sx * w + n[0] * h, p[1] + d[1] * long * t + sy * w + n[1] * h, p[2] + d[2] * long * t + sz * w + n[2] * h);
        const f = 0.5 * side, e = 0.34 * t, nx = n[0] + sx * f + d[0] * e, ny = n[1] + sy * f + d[1] * e, nz = n[2] + sz * f + d[2] * e, m = hypot(nx, ny, nz) || 1;
        M.norms.push(nx / m, ny / m, nz / m); L[M.verts.length - 3] = nx / m; L[M.verts.length - 2] = ny / m; L[M.verts.length - 1] = nz / m;
        // Grey-brown at its root, cream along it and near white at its point.
        const q = ramp(0.35, 1, k), c = tone * k; G.push((226 + 24 * q) * c, (214 + 30 * q - 6 * warm) * c, (196 + 40 * q - 20 * warm) * c); M.heat.push(0);
      };
      for (const [t, w, k] of ROWS) { v(t, -w, 0, k * 0.86); v(t, 0, 1, k); v(t, w, 0, k * 0.9); }
      v(1, 0, 0, 1.1);
      const face = (...i) => M.faces.push({ i, color: [G[i[1] * 3], G[i[1] * 3 + 1], G[i[1] * 3 + 2]], emissive: 0 }), rows = ROWS.length;
      for (let i = 0; i < rows - 1; i++) for (let s = 0; s < 2; s++) { const a = o + i * 3 + s; face(a + 3, a + 4, a + 1, a); }
      const a = o + (rows - 1) * 3; face(a + 3, a + 1, a); face(a + 3, a + 2, a + 1);
    };
    // Fur over the hide `f(a, y)` from `y0` down to `y1`: locks `long`, laid as shingles are, each row over the one below,
    // the way `comb(x, y, z)` says (down, unless told, and a little back, so they lie one way over a limb's round end). `grow(x, y, z)` (0 to 1) shortens it, and bares the hide at
    // nothing; `over(y)` the longest it may be there.
    const DOWN = () => [0, -1, -0.35];
    const fur = (M, f, y0, y1, { long = 0.12, comb = DOWN, grow = null, lift = 0.2, seed = 0, thick = 1, over = () => 1, dusk = 0 }) => {
      // Rows as far apart along the hide as each other, over the round of a shoulder as down a side.
      const STEPS = 48, run = [0]; for (let i = 1; i <= STEPS; i++) { const a = f(1.9, lerp(y0, y1, (i - 1) / STEPS)), b = f(1.9, lerp(y0, y1, i / STEPS)); run.push(run[i - 1] + hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
      const all = run[STEPS], down = (t) => { const d = clamp(t, 0, 1) * all; let i = 0; while (i < STEPS - 1 && run[i + 1] < d) i++; return lerp(y0, y1, (i + (d - run[i]) / (run[i + 1] - run[i] || 1)) / STEPS); };
      const rows = max(3, Math.round(all * sqrt(hair * thick))), wide = 0.66 / sqrt(hair * thick), stretch = near ? 1 : fine ? 1.15 : 1.4, N = [0, 0, 0], D = [0, 0, 0];
      for (let j = rows - 1; j >= 0; j--) {
        const ym = down((j + 0.5) / rows), r0 = f(0, ym), r1 = f(PI / 2, ym), r2 = f(PI, ym), girth = PI * (abs(r1[0]) + (r0[2] - r2[2]) / 2), n = max(3, Math.round(girth * rows / all)), mid = (r0[2] + r2[2]) / 2;
        for (let i = 0; i < n; i++) {
          const h1 = hash(i, j, 3 + seed), h2 = hash(i, j, 17 + seed), h3 = hash(i, j, 29 + seed), a = (i + (j & 1) * 0.5 + (h1 - 0.5) * 0.7) / n * TAU, y = down((j + 0.5 + (h2 - 0.5) * 0.8) / rows), p = f(a, y), k = grow ? grow(p[0], p[1], p[2]) : 1;
          if (k < 0.12) continue;
          const e = f(a + 0.03, y), s = f(a, y - 0.012), ux = e[0] - p[0], uy = e[1] - p[1], uz = e[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (nx * p[0] + nz * (p[2] - mid) + ny * (y - (y0 + y1) / 2) * 0.3 < 0 ? -1 : 1) * (hypot(nx, ny, nz) || 1); nx /= l; ny /= l; nz /= l;
          // Neighbours sway together, in waves over the hide, and each a little its own way.
          const way = comb(p[0], p[1], p[2]), sway = (noise(p[0] * 9 + 7, y * 9, p[2] * 9 + seed) - 0.5) * 1.5 + (h3 - 0.5) * 0.7, el = hypot(ux, uy, uz) || 1, flat = way[0] * nx + way[1] * ny + way[2] * nz;
          N[0] = nx; N[1] = ny; N[2] = nz; D[0] = way[0] - nx * flat + ux / el * sway; D[1] = way[1] - ny * flat + uy / el * sway; D[2] = way[2] - nz * flat + uz / el * sway;
          const dl = hypot(D[0], D[1], D[2]) || 1; D[0] /= dl; D[1] /= dl; D[2] /= dl;
          const size = min(long * k * (0.75 + 0.5 * h2) * stretch, over(y)), broad = noise(p[0] * 6 + 3, y * 6, p[2] * 6 + seed);
          lockOut(M, p, N, D, size, wide * (0.75 + 0.5 * h1) * min(1, size / 0.07), lift * (0.7 + 0.6 * h3), (h1 - 0.5) * 0.9, (0.86 + 0.16 * h2) * (0.82 + 0.28 * broad) * (1 - dusk), hash(i, j, 61 + seed));
        }
      }
    };
    // A skull `r` across at `at`, facing `yaw` round him, `nod`ded: a man's, or a beast's, `long` in the snout.
    const skull = (M, at, yaw, r, long = 0, nod = 0) => {
      const c = cos(yaw), s = sin(yaw), cn = cos(nod), sn = sin(nod);
      const shape = (u, v) => {
        const w = u * 2 - 1, b = PI * w * lerp(0.6, 1, w * w), e = v * PI; let x = sin(e) * sin(b), y = cos(e), z = sin(e) * cos(b); const low = ramp(0.1, -0.9, y), X = abs(x);
        x *= 0.88 - 0.26 * low + 0.1 * bell(y + 0.12, 0.16); z = z * (z > 0 ? 0.92 : 1.06 - 0.5 * low) + long * low * max(0, z);
        if (cos(b) > 0) z -= 0.34 * bell(hypot(X - 0.36, y - 0.02), 0.19) + 0.2 * bell(hypot(x * 1.5, y + 0.36), 0.14) - 0.12 * bell(y - 0.26, 0.1);
        y = y < 0 ? max(-0.86, y) * (1.08 + long * 0.7) : y * 0.98; const Y = y * cn - z * sn, Z = y * sn + z * cn;
        return [at[0] + (x * c + Z * s) * r, at[1] + Y * r, at[2] + (-x * s + Z * c) * r];
      };
      sheet(M, near ? 32 : fine ? 16 : 6, near ? 24 : fine ? 12 : 4, shape, { closed: true, from: at, paint: (x, y, z, e, out, u, v) => {
        BONE(x, y, z, e, out); const w = u * 2 - 1, b = PI * w * lerp(0.6, 1, w * w), X = abs(sin(v * PI) * sin(b)), Y = cos(v * PI); if (cos(b) < 0) return;
        tint(out, 20, 12, 9, 0.95 * max(ramp(0.24, 0.15, hypot(X - 0.36, Y - 0.02)), ramp(0.17, 0.08, hypot(X * 1.5, Y + 0.36)))); if (near && Y < -0.58) tint(out, 40, 24, 14, 0.75 * ramp(0.6, 0.95, abs(cos(X * 24))));
      } });
    };
    const chain = (M, pts, n, r = 0.0115) => {
      if (!fine) { rod(M, pts, r * 0.5, 3, pts.length * 2, LINK); return; }
      const at = (t) => { const g = t * (pts.length - 1), i = min(pts.length - 2, floor(g)), w = g - i; return [0, 1, 2].map((k) => lerp(pts[i][k], pts[i + 1][k], w)); };
      for (let i = 0; i < n; i++) {
        const c = at((i + 0.5) / n), a = at(i / n), b = at((i + 1) / n), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz) || 1, ux = dx / l, uy = dy / l, uz = dz / l;
        let sx = uy, sy = -ux, sz = 0; const sl = hypot(sx, sy) || 1; sx /= sl; sy /= sl;
        if (i & 1) { const tx = uy * sz - uz * sy, ty = uz * sx - ux * sz, tz = ux * sy - uy * sx; sx = tx; sy = ty; sz = tz; }
        const ring = []; for (let k = 0; k <= 8; k++) { const t = k / 8 * TAU, e = cos(t) * l * 0.76, f = sin(t) * r; ring.push([c[0] + ux * e + sx * f, c[1] + uy * e + sy * f, c[2] + uz * e + sz * f]); }
        rod(M, ring, r * 0.36, near ? 5 : 3, near ? 10 : 6, LINK);
      }
    };
    // A sagging run between two points of a hide, `drop` low in its middle.
    const sag = (a, b, drop, out = 0) => { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8, k = 4 * t * (1 - t); p.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * k, lerp(a[2], b[2], t) + out * k]); } return p; };

    // ---- his trunk, his harness over it ----
    {
      const B = soft(trunk, "chest"), M = plate(trunk, "chest");
      round(B, 60, 56, trunkAt, 1.9, 0.88, PELT);
      fur(B, trunkAt, 1.8995, 0.97, { long: 0.125, grow: (x, y, z) => (0.3 + 0.7 * freed(x, y, z)) * lerp(0.5, 1, ramp(1.0, 1.12, y)), seed: 1, comb: (x, y, z) => { const t = ramp(1.62, 1.84, y); return [x * lerp(0.25, 3, t), -1, lerp(0, z < -0.05 ? -0.9 : 0.5, t)]; } });
      yield* pause(slice);
      for (const [k, path] of STRAPS.entries()) {
        const wide = k > 3 ? 0.044 : 0.078, len = path.length * 9;
        sheet(B, q(len), fine ? 5 : 2, (u, v) => {
          // Across the strap: square to its way, over the hide.
          const a = along(path, u, 0), y = along(path, u, 1), p = trunkAt(a, y, 0.034), e = trunkAt(along(path, min(1, u + 0.01), 0), along(path, min(1, u + 0.01), 1), 0.034), b = trunkAt(along(path, max(0, u - 0.01), 0), along(path, max(0, u - 0.01), 1), 0.034), o = trunkAt(a, y, 0.09);
          const dx = e[0] - b[0], dy = e[1] - b[1], dz = e[2] - b[2], nx = o[0] - p[0], ny = o[1] - p[1] + 0.3 * ramp(1.6, 1.79, y), nz = o[2] - p[2]; let x = dy * nz - dz * ny, yy = dz * nx - dx * nz, z = dx * ny - dy * nx; const l = hypot(x, yy, z) || 1, w = (v - 0.5) * wide * (1 + 0.08 * sin(u * 40)) / l, r = 0.006 * sin(PI * v) + 0.012 * ramp(1.66, 1.78, y), nl = hypot(nx, ny, nz) || 1;
          return [p[0] + x * w + nx / nl * r, p[1] + yy * w + ny / nl * r, p[2] + z * w + nz / nl * r];
        }, { paint: k & 1 ? HIDE : STRAP, from: [0, 1.4, 0], thick: 0.012, roll: 0.003 });
        if (fine) for (let i = 1; i < path.length * 2 - 1; i++) { const t = i / (path.length * 2 - 1), a = along(path, t, 0), y = along(path, t, 1), p = trunkAt(a, y, 0.05); if (y < 1.68) ball(M, p[0], p[1], p[2], k > 3 ? 0.008 : 0.0125, few + 1, STEEL); }
      }
      // The ring they cross at, and a boss behind it; a round weight on the strap across his breast.
      const back = trunkAt(PI, RING.y, 0.06)[2], ring = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * TAU; ring.push([sin(t) * RING.r, RING.y + cos(t) * RING.r, back - 0.004]); }
      sheet(M, q(44), fine ? 8 : 4, (u, v) => { const t = u * TAU, e = v * TAU, r = RING.r + cos(e) * 0.013; return [sin(t) * r, RING.y + cos(t) * r, back - 0.006 + sin(e) * 0.013]; }, { paint: STEEL, closed: true, from: [0, RING.y, back + 0.05] });
      ball(B, 0, RING.y, back + 0.03, 0.045, near ? 14 : few + 2, HIDE);
      const boss = trunkAt(0.1, 1.27, 0.07); ball(M, boss[0], boss[1], boss[2], 0.026, near ? 14 : few + 2, STEEL);
      // Little skulls and lengths of chain hung on his straps.
      if (fine) for (const [a, y, r, drop] of [[-0.76, 1.5, 0.034, 0.03], [-0.55, 1.2, 0.028, 0.05], [-2.66, 1.42, 0.034, 0.05], [2.62, 1.5, 0.028, 0.04]]) { const p = trunkAt(a, y, 0.075), s = trunkAt(a, y - drop, 0.085); chain(M, [p, s], 2, 0.009); skull(B, [s[0], s[1] - r, s[2]], a, r); }
      if (fine) { chain(M, sag(trunkAt(-0.78, 1.56, 0.075), trunkAt(-0.36, 1.31, 0.08), 0.05, 0.02), 14); chain(M, sag(trunkAt(-2.75, 1.52, 0.075), trunkAt(-2.3, 1.14, 0.08), 0.02, -0.03), 16); chain(M, sag(trunkAt(2.75, 1.52, 0.075), trunkAt(2.2, 1.12, 0.08), 0.02, -0.03), 16); }
      yield* pause(slice);
    }
    // ---- his head: a bare snarling face in a mane, a crest over it and a long beard under ----
    {
      const B = soft(trunk, "head"), M = plate(trunk, "head");
      sheet(B, q(116), q(92), (u, v) => { const w = u * 2 - 1; return headAt(PI * w * lerp(0.42, 1, w * w), lerp(1.94, 1.53, v)); }, { closed: true, from: [0, 1.74, 0.14], paint: (x, y, z, e, out) => {
        PELT(x, y, z, e, out); const k = bare(x, y, z); if (k <= 0) return;
        const r = out[0], g = out[1], b = out[2]; SKIN(x, y, z, e, out); tint(out, r, g, b, 1 - k);
        const X = abs(x), m = mouth(x, y); tint(out, 52, 42, 50, 0.85 * bell(hypot(X - EYE.x, (y - EYE.y) * 1.3), 0.034)); tint(out, 60, 48, 56, 0.5 * bell(x, 0.03) * bell(y - 1.712, 0.022)); tint(out, 22, 16, 20, 0.9 * bell(X - 0.014, 0.008) * bell(y - 1.703, 0.008));
        tint(out, 88, 52, 58, 0.6 * bell(hypot(x / MOUTH.half, (y - MOUTH.y) / 0.034) - 1.12, 0.16)); tint(out, 44, 10, 12, 0.96 * m); tint(out, 176, 164, 168, 0.35 * bell(y - (1.812 + 0.22 * (X - 0.05)), 0.01) * bell(x, 0.09));
      } });
      // His teeth, a row to each jaw, two long fangs up and two down, and his tongue.
      const gum = (x, up) => { const y = MOUTH.y + 0.012 * (x / MOUTH.half) ** 2 + (up ? 1 : -1) * MOUTH.tall * 0.86 * (1 - 0.25 * (x / MOUTH.half) ** 2), a = Math.asin(clamp(x / 0.14, -1, 1)); return [x, y, headAt(a, y + (up ? 0.012 : -0.012))[2] - 0.016]; };
      for (const up of [true, false]) for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.0135, fang = i === (up ? 1 : 0) || i === (up ? 7 : 8), long = fang ? (up ? 0.03 : 0.05) : 0.008 + 0.011 * hash(i, 2, up ? 1 : 2), r = fang ? 0.0088 : 0.0052, d = up ? -1 : 1, g = gum(x, up); if (!fang && (!fine || hash(i, 6, up ? 3 : 4) < 0.3)) continue;
        rod(B, [[g[0], g[1] - d * 0.008, g[2]], [g[0], g[1] + d * long * 0.5, g[2] + 0.006], [g[0] * 0.97, g[1] + d * long, g[2] + 0.004]], (t) => r * (1 - t) ** 0.55 + 0.0005, few, near ? 6 : 3, FANG);
      }
      if (fine) sheet(B, q(20), q(12), (u, v) => { const a = u * TAU, e = v * PI; return [sin(e) * sin(a) * 0.036, MOUTH.y - 0.021 + cos(e) * 0.009, 0.262 + sin(e) * cos(a) * 0.024]; }, { closed: true, paint: (x, y, z, e, out) => put(out, 122, 50, 54, 0.8) });
      // The mane round it, short where it meets his face, rising to a crest along his crown.
      const mane = ovalAt(MANE), beard = ovalAt(BEARD), clear = (x, y, z) => z < 0.1 ? 1 : 1 - ramp(1.42, 1.08, hypot(x / 0.108, (y - 1.725) / 0.125));
      round(B, 30, 24, mane, 1.975, 1.45, PELT);
      fur(B, mane, 1.9745, 1.47, { long: 0.12, seed: 5, thick: 1.35, lift: 0.3, grow: clear, comb: (x, y, z) => { const t = ramp(1.78, 1.9, y); return [x * lerp(4.5, 1.5, t), lerp(-1, 0.85, t), lerp(z > 0.1 ? 0.25 : -0.5, -0.95, t)]; } });
      // Its edge about his face: locks out over his brow and down his cheeks.
      fur(B, (a, y) => headAt(a, y, 0.004), 1.925, 1.58, { long: 0.075, seed: 7, thick: 1.7, lift: 0.34, grow: (x, y, z) => z > 0.12 ? 1 - bare(x, y, z) : 0, comb: (x, y) => [x * 9, y > 1.8 ? 1.3 : -1, 0.1] });
      // His beard, from under his lip down to a point on his breast.
      round(B, 20, 20, beard, 1.655, 1.27, PELT);
      fur(B, beard, 1.654, 1.275, { long: 0.125, seed: 9, thick: 1.6, lift: 0.2, grow: (x, y) => y > 1.605 && abs(x) < 0.085 ? 0 : 1, comb: (x, y, z) => [x * -1.6, -1, 0.1] });
      yield* pause(slice);
    }
    // ---- his hips: a broad belt hung with skulls, chains and pouches over a skirt of torn hide ----
    const hipAt = (a, y, grow = 0) => { const t = clamp((1.0 - y) / 0.35, 0, 1), c = cos(a); return [sin(a) * (0.35 + 0.1 * t + grow), y, c * ((c > 0 ? 0.3 : 0.27) + 0.1 * t + grow)]; };
    {
      const B = soft(trunk, "pelvis"), M = plate(trunk, "pelvis");
      round(B, 40, 18, (a, y) => { const r = sqrt(clamp(1 - ((y - 0.88) / 0.17) ** 2, 0.002, 1)); return [sin(a) * 0.31 * r, y, cos(a) * 0.23 * r]; }, 1.05, 0.71, PELT);
      sheet(B, q(90), q(10), (u, v) => hipAt(u * TAU, lerp(1.02, 0.905, v), 0.004 * sin(v * PI)), { paint: HIDE, closed: true, thick: 0.014, roll: 0.005, dent: 0.006 });
      sheet(B, q(90), q(5), (u, v) => { const a = u * TAU; return hipAt(a, 0.925 - 0.024 * sin(a * 2 + 0.6) - 0.034 * v, 0.016 + 0.004 * sin(v * PI)); }, { paint: STRAP, closed: true, thick: 0.008 });
      if (fine) for (let i = 0; i < 26; i++) { const a = (i + 0.5) / 26 * TAU, p = hipAt(a, 0.978, 0.006); ball(M, p[0], p[1], p[2], 0.0095, few + 1, STEEL); }
      const torn = (u, seed, deep, n = 20) => 1 - deep * (0.55 * noise(u * 7, seed, 1) + 0.75 * hash(floor(u * n), seed, 5) * abs(sin(u * n * PI)));
      // The skirt: ragged flaps round his hips, one over another, open where each leg comes forward.
      for (const [i, [a0, a1, end, out]] of [[0.5, 1.3, 0.72, 0.004], [1.1, 2.0, 0.66, 0.014], [1.8, 2.75, 0.62, 0.006]].entries()) for (const s of [-1, 1]) drape(B, q(26), q(28), (u, v) => {
        const a = lerp(a0, a1, u), y = lerp(0.935, lerp(0.935, end, torn(u, i * 5 + s * 2, 0.5, 9)), v), p = hipAt(a, y, out + 0.02 * v + 0.012 * sin(a * 13 + i + s) * v); return [s * p[0], y, p[2]];
      }, null, [0, 0.8, 0]);
      // Straps' ends of hide hanging at his sides, tipped with iron.
      if (fine) for (const s of [-1, 1]) for (const [a, long] of [[1.42, 0.17], [1.72, 0.2]]) { const p = hipAt(a, 0.92, 0.036), e = hipAt(a, 0.92 - long, 0.05); rod(B, [[s * p[0], p[1], p[2]], [s * (p[0] + 0.02), p[1] - long * 0.5, p[2]], [s * e[0], e[1], e[2]]], (t) => 0.017 + 0.003 * t, few, 6, STRAP); ball(M, s * e[0], e[1], e[2], 0.021, few + 2, STEEL); }
      // Skulls: a beast's, horned, on his belt before; men's at his hips and behind.
      const front = hipAt(0, 0.955, 0.045); skull(B, front, 0, 0.066, 0.5, 0.25);
      for (const s of [-1, 1]) rod(B, [[s * 0.04, 0.985, front[2] - 0.012], [s * 0.095, 1.004, front[2]], [s * 0.135, 1.03, front[2] - 0.005], [s * 0.14, 1.065, front[2] + 0.004]], (t) => 0.016 * (1 - t) ** 0.7 + 0.001, few + 1, q(16), BONE);
      for (const [a, y, r] of [[0.62, 0.88, 0.066], [-1.02, 0.86, 0.05], [2.5, 0.87, 0.066], [-2.5, 0.87, 0.06], [-2.86, 0.73, 0.042], [1.24, 0.84, 0.045]]) { const p = hipAt(a, y, 0.056); skull(B, p, a, r, 0, 0.1); }
      // Two pouches, flapped.
      for (const [a, w, h] of [[-0.66, 0.05, 0.05], [2.05, 0.055, 0.058]]) { const p = hipAt(a, 0.865, 0.045), c = cos(a), s = sin(a), f = (t) => Math.sign(t) * abs(t) ** 0.45; for (const [y, bh, bd, paint] of [[p[1], h, 0.034, HIDE], [p[1] + h * 0.55, h * 0.5, 0.039, STRAP]]) sheet(B, q(26), q(14), (u, v) => { const b = u * TAU, e = v * PI, k = abs(sin(e)) ** 0.4, x = w * f(sin(b)) * k, d = bd * f(cos(b)) * k; return [p[0] + x * c + d * s, y + bh * f(cos(e)), p[2] - x * s + d * c]; }, { paint, closed: true }); }
      for (const [a, b, drop] of [[-0.62, 0.0, 0.1], [0.0, 0.6, 0.085], [0.62, 1.4, 0.09], [-1.4, -0.66, 0.1], [2.5, 3.6, 0.1], [1.5, 2.45, 0.08], [3.75, 4.7, 0.09]]) chain(M, sag(hipAt(a, 0.915, 0.05), hipAt(b, 0.915, 0.05), drop, cos((a + b) / 2) * 0.025), Math.round(abs(b - a) * 17), 0.0135);
      // The loincloth before and behind, in torn lengths one over another; a chain and a hook hung down it.
      for (const [name, s] of [["cloth", 1], ["back", -1]]) {
        const C = soft(trunk, name), z0 = s > 0 ? 0.32 : 0.29;
        for (const [x, w, end, seed, out] of [[-0.11, 0.095, 0.56, 3, 0], [0.115, 0.095, 0.52, 8, 0.01], [0.0, 0.105, 0.38, 14, 0.022]]) drape(C, q(26), q(44), (u, v) => {
          const c = u * 2 - 1, y = lerp(0.935, lerp(0.935, end, torn(u * 0.8, seed + s, 0.45, 9)), v), wide = w * (1 - 0.18 * v); return [x + c * wide, y, s * (z0 + out + 0.09 * (0.935 - y) + (0.006 + 0.014 * v) * sin(c * 5 + seed + v * 2) - 0.018 * c * c)];
        }, (u, v) => v > 0.35 && noise(u * 5 + seed, v * 9, 4 + s) > 0.8, [0, 0.7, -s]);
        const P = plate(trunk, name); chain(P, [[0.07 * s, 0.92, s * (z0 + 0.05)], [0.075 * s, 0.75, s * (z0 + 0.065)], [0.07 * s, 0.44, s * (z0 + 0.09)]], 15, 0.0135);
        if (fine) skull(C, [-0.05 * s, 0.7, s * (z0 + 0.066)], s > 0 ? 0 : PI, 0.036);
      }
      yield* pause(slice);
    }
    // ---- an arm: two shaggy lengths, and a great bare hand closed about the haft ----
    {
      const U = soft(upper, "upperArm"), F = soft(fore, "forearm"), H = soft(hand, "hand"), arm = tubeAt(UPPER), low = tubeAt(FORE);
      round(U, 34, 34, arm, 1.68, 0.93, PELT); fur(U, arm, 1.6799, 0.95, { long: 0.14, seed: 21, lift: 0.22, comb: (x, y, z) => [x * 0.8, -1, -0.5] });
      yield* pause(slice);
      round(F, 32, 26, low, 1.17, 0.685, PELT); fur(F, low, 1.1699, 0.705, { long: 0.14, seed: 23, lift: 0.24 });
      // The hand is about what it holds, which runs along y through (0, 1, 0), its wrist toward +z.
      const WARTY = 0.006, lump = (x, y, z) => WARTY * (noise(x * 42, y * 42, z * 42) - 0.4);
      sheet(H, q(34), q(26), (u, v) => { const a = u * TAU, t = v, z = lerp(0.29, 0.035, t), w = lerp(0.074, 0.104, ramp(0.1, 0.8, t)) * (v === 1 ? 0.75 : 1) * (v === 0 ? 0.05 : 1), d = lerp(0.066, 0.05, t) * (v === 0 ? 0.05 : 1), x = sin(a) * d - 0.018 * t, y = 1 + cos(a) * w; return [x + lump(x, y, z), y + lump(y, z, x), z]; }, { paint: SKIN, closed: true, from: [0, 1, 0.16] });
      for (let i = 0; i < 4; i++) {
        const y = 1.076 - i * 0.05, f = [0.95, 1.03, 1, 0.88][i], r = 0.069 * f, pts = [[-0.022, lerp(1, y, 0.8), 0.105]];
        for (const a of [-0.45, -1.35, -2.25, -3.1, -3.95]) pts.push([sin(a) * r, y, cos(a) * r]);
        const n = pts.length - 1, at = (t, c) => along(pts, t, c);
        // Each finger about the haft, thick at its knuckles.
        sheet(H, few + 3, q(38), (u, v) => {
          const e = 0.01, dx = at(min(1, v + e), 0) - at(max(0, v - e), 0), dz = at(min(1, v + e), 2) - at(max(0, v - e), 2), l = hypot(dx, dz) || 1, R = (0.0265 * f * (1 + 0.2 * abs(cos(v * n * PI * 0.6)) ** 3) * (1 - 0.18 * v)) * sqrt(clamp(min(v, 1 - v) / 0.07, 0.01, 1)), c = cos(u * TAU) * R, s = sin(u * TAU) * R * 0.98, x = at(v, 0) - dz / l * c, z = at(v, 2) + dx / l * c;
          return [x + lump(x, y, z), at(v, 1) + s, z + lump(z, x, y)];
        }, { paint: SKIN, closed: true });
        if (fine) { const a = -4.0; rod(H, [[sin(a) * r * 1.12, y, cos(a) * r * 1.12], [sin(a - 0.3) * r * 1.1, y, cos(a - 0.3) * r * 1.1], [sin(a - 0.6) * r * 0.95, y, cos(a - 0.6) * r * 0.95]], (t) => 0.014 * (1 - t) ** 0.6 + 0.001, few, near ? 6 : 3, CLAW); }
      }
      rod(H, [[0.03, 1.045, 0.14], [0.062, 1.085, 0.075], [0.07, 1.1, 0.0], [0.035, 1.095, -0.06], [-0.01, 1.09, -0.07]], (t) => 0.029 * (1 + 0.18 * abs(cos(t * 3 * PI)) ** 3) * (1 - 0.25 * t), few + 3, q(26), SKIN);
      yield* pause(slice);
    }
    // ---- a leg: a thick shaggy thigh, a shin whose fur spreads over the foot, and the bare toes under it ----
    {
      const T = soft(thigh, "thigh"), B = soft(shin, "shin"), F = soft(shin, "foot"), up = tubeAt(THIGH, 0.012, -0.01, 1.04), low = tubeAt(SHIN, 0.005, -0.02);
      round(T, 34, 34, up, 1.16, 0.43, PELT); fur(T, up, 1.1599, 0.46, { long: 0.13, seed: 31, lift: 0.22, grow: (x, y) => lerp(0.55, 1, ramp(1.0, 0.8, y)) });
      yield* pause(slice);
      round(B, 34, 32, low, 0.68, 0.115, PELT); fur(B, low, 0.67, 0.125, { long: 0.13, seed: 33, lift: 0.26, over: (y) => max(0.02, (y - 0.03) * 0.7), comb: (x, y, z) => y < 0.26 ? [x * 3, -1, z * 3] : [0, -1, 0] });
      const lump = (x, y, z) => 0.008 * (noise(x * 34, y * 34, z * 34) - 0.4);
      sheet(F, q(38), q(30), (u, v) => { const a = u * TAU, z = lerp(-0.17, 0.27, v), t = v, w = lerp(0.11, 0.18, ramp(0.2, 0.85, t)) * sqrt(clamp(min(t, 1.12 - t) / 0.12, 0.02, 1)), h = lerp(0.13, 0.075, ramp(0.35, 0.95, t)) * sqrt(clamp(min(t, 1.1 - t) / 0.1, 0.02, 1)), c = cos(a), x = sin(a) * w, y = max(0.004, 0.03 + c * (c > 0 ? h : 0.03)); return [x + lump(x, y, z), y + (c > 0 ? lump(z, x, y) : 0), z]; }, { paint: SKIN, closed: true, from: [0, 0.04, 0.02] });
      // Fur down over his heel and the back of the foot, so only the toes are bare.
      { const g = tubeAt(ANKLE, 0.02, -0.03), heel = (a, y) => { const p = g(a, y); p[2] -= 0.015; return p; }; round(F, 24, 12, heel, 0.3, 0.008, PELT); fur(F, heel, 0.299, 0.03, { long: 0.12, seed: 37, lift: 0.24, over: (y) => max(0.016, y * 0.68), comb: (x, y, z) => [x * 2.6, -1, z * 2.6] }); }
      for (let i = 0; i < 5; i++) {
        const k = (i - 2) / 2, x = k * 0.142, long = 0.115 - 0.028 * abs(k + 0.25), r = 0.043 - 0.006 * abs(k), z = 0.245 - 0.04 * k * k, d = k * 0.22;
        rod(F, [[x * 0.92, 0.05, z - 0.05], [x + d * 0.03, 0.062, z + long * 0.3], [x + d * 0.07, 0.05, z + long * 0.75], [x + d * 0.09, 0.032, z + long]], (t) => r * (1 + 0.16 * bell(t - 0.42, 0.14)) * sqrt(clamp((1 - t) / 0.14, 0.02, 1)), near ? 12 : few + 1, q(24), SKIN);
        rod(F, [[x + d * 0.085, 0.052, z + long * 0.82], [x + d * 0.11, 0.052, z + long * 1.15], [x + d * 0.135, 0.034, z + long * 1.45], [x + d * 0.15, 0.008, z + long * 1.62]], (t) => 0.023 * (1 - t) ** 0.6 + 0.001, near ? 8 : few, near ? 9 : 4, CLAW);
      }
      yield* pause(slice);
    }
    // ---- the mace, its haft up through his right hand (y from 0.4) to its great head ----
    {
      const W = soft(mace, "mace"), M = plate(mace, "mace"), Y = (y) => 0.4 + y, H = [0, Y(MACE.head), 0], R = MACE.r;
      rod(W, [[0, Y(MACE.foot + 0.06), 0], [0.004, Y(0.1), 0.003], [-0.004, Y(0.7), 0.002], [0, Y(MACE.head - 0.2), 0]], (t) => 0.034 + 0.0016 * sin(t * 90) + 0.004 * t, few + 5, q(90), WOOD);
      const bind = (a, b, r, paint, turns) => sheet(W, few + 6, q(200 * (b - a) / 0.2 * 0.35), (u, v) => { const t = u * TAU, y = lerp(a, b, v), k = r + 0.0065 * abs(sin(v * turns * PI + t / 2)) ** 0.7; return [sin(t) * k, Y(y), cos(t) * k]; }, { paint, closed: true });
      bind(0.98, 1.36, 0.042, STRAP, 15); bind(-0.2, -0.1, 0.04, HIDE, 4); bind(0.2, 0.34, 0.04, HIDE, 6); bind(0.52, 0.6, 0.041, STRAP, 4);
      // The butt: an iron shoe in rings, and a blunt spike.
      sheet(M, near ? 18 : few + 4, q(40), (u, v) => { const a = u * TAU, y = lerp(MACE.foot + 0.12, MACE.foot - 0.05, v), k = v > 0.985 ? 0.003 : 0.042 + 0.011 * (abs(sin(v * 13)) > 0.75 ? 1 : 0) - 0.03 * ramp(0.72, 1, v); return [sin(a) * k, Y(y), cos(a) * k]; }, { paint: STEEL, closed: true, dent: 0.004 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = Y(MACE.foot + 0.02); rod(M, [[sin(a) * 0.035, y, cos(a) * 0.035], [sin(a) * 0.06, y - 0.006, cos(a) * 0.06], [sin(a) * 0.08, y - 0.02, cos(a) * 0.08]], (t) => 0.012 * (1 - t) ** 0.7 + 0.001, few, 4, STEEL); }
      // The collar under the head, the head itself, beaten out of round, its bands and its spikes.
      sheet(M, near ? 26 : few + 5, q(26), (u, v) => { const a = u * TAU, y = lerp(MACE.head - 0.31, MACE.head - R * 0.86, v), k = lerp(0.052, 0.098, ramp(0.3, 1, v)) + 0.009 * (abs(sin(v * 9.4)) > 0.8 ? 1 : 0); return [sin(a) * k, Y(y), cos(a) * k]; }, { paint: STEEL, closed: true, dent: 0.006 });
      const orb = (a, e, grow = 0) => { const n = noise(sin(a) * sin(e) * 5 + 9, cos(e) * 5 + 9, cos(a) * sin(e) * 5 + 9), r = R * (1 + 0.035 * (n - 0.5)) + grow; return [H[0] + sin(e) * sin(a) * r, H[1] + cos(e) * r, H[2] + sin(e) * cos(a) * r]; };
      sheet(M, q(96), q(64), (u, v) => orb(u * TAU, v * PI), { paint: RUST, closed: true, from: H, dent: 0.008 });
      const HOOPS = [[0, 1, 0], [0.86, 0.5, 0.1], [-0.5, 0.35, 0.79]].map(([x, y, z]) => { const l = hypot(x, y, z), n = [x / l, y / l, z / l]; let p = abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const d = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; p = p.map((v, i) => v - n[i] * d); const m = hypot(...p); p = p.map((v) => v / m); return [n, p, [n[1] * p[2] - n[2] * p[1], n[2] * p[0] - n[0] * p[2], n[0] * p[1] - n[1] * p[0]]]; });
      for (const [n, p, s] of HOOPS) sheet(M, q(100), fine ? 6 : 3, (u, v) => { const a = u * TAU, w = (v - 0.5) * 0.03, r = R * 1.008 + 0.008 * sin(PI * v) ** 0.4; return [0, 1, 2].map((i) => H[i] + (p[i] * cos(a) + s[i] * sin(a)) * r + n[i] * w); }, { paint: STEEL, closed: true, from: H, dent: 0.003 });
      const spikes = 34;
      for (let i = 0; i < spikes; i++) {
        const y = 1 - (i + 0.5) / spikes * 1.86, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996, d = [cos(a) * r, y, sin(a) * r], long = 0.062 + 0.028 * hash(i, 4, 4), at = (k) => d.map((v, j) => H[j] + v * k);
        rod(M, [at(R * 0.94), at(R + 0.012), at(R + long * 0.5), at(R + long)], (t) => t < 0.36 ? 0.032 : 0.025 * (1 - (t - 0.36) / 0.64) ** 0.9 + 0.0008, near ? 9 : few + 1, near ? 9 : fine ? 5 : 3, STEEL);
      }
      yield* pause(slice);
    }
    for (const set of [trunk, upper, fore, hand, thigh, shin, mace]) yield* shade(set, slice);
    // His eyes: bright blue light, white at the heart, set after the shading, which would light him about them.
    for (const s of [-1, 1]) { const a = Math.asin(EYE.x / 0.147), z = headAt(a, EYE.y)[2] + 0.001; ball(trunk.head.soft, s * EYE.x, EYE.y - 0.001, z, 0.0125, near ? 14 : 6, (x, y, zz, e, out) => { put(out, 40, 140, 255, 1); tint(out, 214, 242, 255, bell(hypot(x - s * EYE.x, y - EYE.y), 0.006)); out[3] = 1; }); }
    const all = { ...trunk, ...upper, ...fore, ...hand, ...thigh, ...shin, ...mace }, out = finish({ ...trunk, ...upper, ...fore, ...hand, ...thigh, ...shin, ...mace }, JOINTS, { mace: 0.12 }, 0.1);
    for (const part of Object.values(out)) for (const kind of Object.keys(part)) { const g = part[kind]; if (!g.verts.length) { delete part[kind]; continue; } for (let i = 0; i < g.verts.length; i++) g.verts[i] *= S; }
    // The fur's own light; the rest takes its faces' (nothing given).
    for (const [name, part] of Object.entries(all)) if (part.soft && part.soft.given && out[name].soft) { const G = part.soft.given, n = out[name].soft.normals = new Float32Array(out[name].soft.verts.length); for (let i = 0; i < n.length; i++) n[i] = G[i] || 0; }
    return yield* pack(out, slice);
  };
  // The mace along its haft from its grip: its foot, the middle of its head, and that head's half width.
  const MACE = { foot: -0.4, head: 1.55, r: 0.215 };
  const mesh = LEVELS.map((_, level) => cachedSteps(buildSteps(level)));

  // ---------- his poses ----------
  // What a pose says: where his right hand is (`G`), the haft's way to its head (`D`) and which side of it is up (`E`);
  // how far up the haft his right hand holds it from its grip (`grip`), and his left from that hand (`left`); then as
  // keep-spiked.js `CH`.
  const CH = { G: 0, D: 3, E: 6, left: 9, grip: 10, sink: 11, push: 12, lean: 13, turn: 14, nod: 15, wide: 16 }, N = 17;
  const P = (...v) => Float64Array.from(v);
  // As he stands in the picture: the mace across him, low in his right hand and up past his left shoulder.
  const REST = P(-0.5, 0.92, 0.42, 0.8, 0.55, 0.12, -0.5, 0.8, 0, 0.66, 0, 0.07, 0, 0.06, 0.03, 0.02, 0.15);
  const READY = P(-0.42, 0.98, 0.52, 0.68, 0.66, 0.34, -0.5, 0.8, 0, 0.58, 0.05, 0.11, 0, 0.16, -0.08, -0.08, 0.15);
  // The slash: drawn back over his right shoulder, down across him, and through past his left hip.
  const DRAWN = P(-0.5, 1.5, 0.24, -0.42, 0.66, -0.62, -0.2, 0.7, 0.7, -0.3, 0.25, 0.06, -0.05, -0.06, -0.55, 0.05, 0.1);
  const ACROSS = P(0.0, 1.08, 0.7, 0.25, -0.12, 0.96, 0.75, -0.62, -0.2, -0.32, 0.25, 0.14, 0.08, 0.3, 0.3, -0.2, 0.12);
  const THROUGH = P(0.22, 1.02, 0.62, 0.9, -0.1, 0.42, 0.45, -0.1, -0.9, -0.3, 0.25, 0.14, 0.06, 0.24, 0.7, -0.15, 0.12);
  // The sweep: from there flat back across before him and out to his right.
  const LOW = P(0.24, 1.04, 0.6, 0.95, 0.02, 0.3, -0.3, 0, 0.95, -0.3, 0.25, 0.12, 0, 0.18, 0.78, -0.1, 0.12);
  const FRONT = P(-0.05, 1.06, 0.74, 0.0, -0.04, 1, -1, 0, 0, -0.32, 0.25, 0.14, 0.05, 0.24, -0.05, -0.15, 0.12);
  const WIDE = P(-0.5, 1.08, 0.56, -0.95, 0.04, 0.3, -0.3, 0, -0.95, -0.3, 0.25, 0.12, 0.02, 0.16, -0.6, -0.1, 0.12);
  // The slam: the mace hung back over his head, up over it, and into the ground before him.
  const RAISED = P(-0.12, 2.16, 0.22, 0.14, 0.3, -0.94, 0, 0.99, 0.3, -0.26, 0.2, 0, -0.04, -0.14, 0.0, 0.06, 0.12);
  const OVER = P(-0.1, 1.95, 0.58, 0, 0.8, 0.6, 0, -0.6, 0.8, -0.28, 0.2, 0.04, 0.04, 0.12, 0, -0.05, 0.14);
  const BLOW = P(-0.1, 0.78, 0.92, -0.06, -0.38, 0.92, 0, -0.92, -0.38, -0.3, 0.2, 0.26, 0.06, 0.6, 0.02, -0.42, 0.2);
  // The far slam: reared up with the mace held to the sky, then as the slam; and low behind it as he lunges after.
  const SKY = P(-0.06, 2.46, 0.0, 0.1, 0.8, -0.6, 0, 0.32, 0.93, -0.21, 0.06, -0.03, -0.08, -0.22, 0.0, 0.18, 0.14);
  const LUNGE = P(-0.52, 1.36, 0.3, -0.5, 0.5, -0.7, -0.2, 0.7, 0.7, -0.3, 0.2, 0.2, 0.1, 0.42, -0.45, -0.3, 0.1);
  // The chain, on the Spiked Skeleton's times (keep-spiked.js `CUTS`), which the blows land by.
  const CUTS = [
    [[0.3, DRAWN], [0.48, ACROSS], [0.68, THROUGH], [1, LOW]],
    [[0.24, LOW], [0.48, FRONT], [0.7, WIDE], [1, READY]],
    [[0.2, RAISED], [0.31, RAISED], [0.37, OVER], [0.416, BLOW], [0.72, BLOW], [1, READY]]
  ];
  // The far slam's by the same rule, its times in shares of its wind-up (keep-foes-sim.js `quake.wind`), at the end of
  // which the mace lands; from `quake.hold` after that he is in the lunge.
  const QUAKE = [[0.4, SKY], [0.84, SKY], [0.93, OVER], [1, BLOW]];
  // His roar (keep-foes-sim.js `roar`), in shares of its time: hunched over the mace, then flung back with it to the sky and
  // his head thrown up, shaking there, and down again.
  const HUNCH = P(-0.42, 0.86, 0.5, 0.72, 0.6, 0.3, -0.5, 0.8, 0, 0.6, 0.05, 0.2, 0, 0.42, -0.05, 0.3, 0.2);
  const HOWL = P(-0.34, 2.36, 0.02, -0.12, 0.96, -0.2, 0, 0.2, 0.97, -0.21, 0.06, 0.02, -0.1, -0.34, 0.0, -0.55, 0.22);
  const ROAR = [[0.2, HUNCH], [0.42, HOWL], [0.84, HOWL], [1, READY]];
  const TMP = new Float64Array(N), A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], E = [0, 0, 0], V = [0, 0, 0];
  const mix = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; };
  const through = (Q, from, keys, w) => {
    let a = from, t0 = 0, i = 0;
    while (i < keys.length - 1 && w > keys[i][0]) { t0 = keys[i][0]; a = keys[i][1]; i++; }
    mix(Q, a, keys[i][1], smooth(clamp((w - t0) / (keys[i][0] - t0), 0, 1)));
  };
  // Where (x, y, z) of `node`'s own is, its place being `at`, into `out`.
  const off = (out, node, at, x, y, z) => { quat.rotateVec(V, node.quaternion, x, y, z); out[0] = at[0] + V[0]; out[1] = at[1] + V[1]; out[2] = at[2] + V[2]; };

  // Past these many metres from the eye he is in the middling level, then the far; back again `KEEP` of the way nearer.
  const FAR = [30, 80], KEEP = 0.88;
  /** Puts `k` in the level that being `d` metres from the eye asks for. */
  const detail = (k, d) => {
    const R = k.spiked;
    let level = R.level;
    while (level < 2 && d > FAR[level]) level++;
    while (level > 0 && d < FAR[level - 1] * KEEP) level--;
    if (level === R.level) return;
    R.level = level;
    for (const w of R.wears) w.n.geometry = w.at[level];
  };
  /** An enemy `k` (scene-keep.js `foeWorld`) given his body under its root: `k.body` is his chest, `k.spiked` his rig. */
  const rig = (k) => {
    const M = mesh.map((m) => m()), wears = [];
    const part = (name) => {
      // Its bare stuff on the part's own node, and its plate, which shines, on one under it.
      let n = null;
      for (const kind of ["soft", "plate"]) if (M[0][name][kind]) { const at = M.map((m) => m[name][kind]), g = createNode(n ? { geometry: at[2] } : { geometry: at[2], quaternion: quat.create() }); if (n) addChild(n, g); else n = g; wears.push({ n: g, at }); }
      addChild(k.root, n); return n;
    };
    const pair = (name) => [part(name), part(name)];
    const R = k.spiked = { now: Float64Array.from(REST), from: Float64Array.from(REST), swing: -1, cut: 0, quake: -1, roar: -1, amp: 0, look: 0, blaze: 1, sway: 0, step: 0, level: 2, wears,
      pelvis: part("pelvis"), cloth: part("cloth"), back: part("back"), chest: part("chest"), head: part("head"), mace: part("mace"),
      upperArm: pair("upperArm"), forearm: pair("forearm"), hand: pair("hand"), thigh: pair("thigh"), shin: pair("shin"), foot: pair("foot") };
    // The light standing off each eye.
    R.flares = [-1, 1].map((s) => { const at = JOINTS.head, n = createNode({ geometry: BL.keepModels.eyeFlare(), sightHidden: true, position: { x: s * EYE.x * S, y: (EYE.y - at[1]) * S, z: (headAt(Math.asin(EYE.x / 0.147), EYE.y)[2] + 0.022 - at[2]) * S } }); addChild(R.head, n); return n; });
    k.body = R.chest; k.head = R.head;
    pose(k, 0, 0, false, 0);
  };
  /** His pose this frame, as keep-spiked.js `pose`; in his roar (`k.roarT`) or his far slam (`k.quakeT` s into
   *  either, -1 out of it) that comes first. */
  const pose = (k, dt, elapsed, hunting, look, reel = 0) => {
    const R = k.spiked, Q = R.now, run = clamp((k.v - k.S.walk) / (k.S.run - k.S.walk), 0, 1), W = k.S.quake, quake = W && k.quakeT >= 0 ? k.quakeT : -1, roar = k.roarT >= 0 && k.S.roar ? k.roarT / k.S.roar.time : -1;
    R.amp += (min(1, k.v / 1.6) - R.amp) * min(1, dt * 8);
    if (roar >= 0) {
      if (R.roar < 0 || roar < R.roar) R.from.set(Q);
      through(Q, R.from, ROAR, min(1, roar));
      if (roar > 0.4 && roar < 0.86) Q[CH.turn] = sin(elapsed * 34) * 0.05;
    } else if (quake >= 0 && quake < W.wind + W.hold) {
      if (R.quake < 0 || quake < R.quake) R.from.set(Q);
      through(Q, R.from, QUAKE, min(1, quake / W.wind));
    } else if (quake >= 0) { mix(TMP, Q, LUNGE, min(1, dt * 11)); Q.set(TMP); }
    else if (k.swing >= 0) {
      if (R.swing < 0 || R.cut !== k.cut || k.swing < R.swing) { R.from.set(Q); R.cut = k.cut; }
      through(Q, R.from, CUTS[k.cut], min(1, k.swing));
    } else { mix(TMP, Q, hunting || R.amp > 0.6 && run > 0.3 ? READY : REST, min(1, dt * 5)); Q.set(TMP); }
    R.swing = quake >= 0 || roar >= 0 ? -1 : k.swing; R.quake = quake; R.roar = roar;
    const sn = sin(k.phase), cs = cos(k.phase), amp = R.amp, breath = sin(elapsed * 1.3), idle = 1 - amp;
    // He rolls from foot to foot as he goes, his weight over the one that bears him.
    const hx = -cs * 0.05 * amp + sin(elapsed * 0.6) * 0.01 * idle, hy = J.hip - 0.05 - Q[CH.sink] - 0.04 * amp + abs(cs) * (0.04 + 0.04 * run) * amp + breath * 0.005, hz = Q[CH.push];
    const lean = Q[CH.lean] + run * 0.22 + breath * 0.014 * idle - reel * 0.3, turn = Q[CH.turn] - sn * 0.12 * amp, roll = cs * 0.06 * amp;
    A[0] = hx; A[1] = hy; A[2] = hz;
    place(R.pelvis, A); quat.fromEuler(R.pelvis.quaternion, lean * 0.25, sn * 0.1 * amp + turn * 0.2, -roll);
    // The loincloth hangs down before and behind whatever he does, and swings with his stride.
    R.sway += ((sn * 0.16 * amp - run * 0.3 + Q[CH.push] * -0.6) - R.sway) * min(1, dt * 7);
    off(B, R.pelvis, A, 0, 0.05, 0.28); place(R.cloth, B); quat.fromEuler(R.cloth.quaternion, min(-0.03, R.sway - 0.14 * amp), turn * 0.2, sin(elapsed * 1.1) * 0.02);
    off(B, R.pelvis, A, 0, 0.05, -0.26); place(R.back, B); quat.fromEuler(R.back.quaternion, 0.04 + max(0, R.sway) + run * 0.4 + 0.08 * amp, turn * 0.2, sin(elapsed * 1.1 + 1) * 0.02);
    quat.fromEuler(R.chest.quaternion, lean, turn, roll);
    off(C, R.pelvis, A, 0, J.waist, 0); place(R.chest, C);
    off(B, R.chest, C, 0, J.neck, J.neckZ); place(R.head, B);
    const want = hunting ? clamp(look, -0.9, 0.9) : sin(elapsed * 0.37) * 0.3 * idle;
    R.look += (want - R.look) * min(1, dt * 4);
    quat.fromEuler(R.head.quaternion, lean * 0.6 + Q[CH.nod] + sin(elapsed * 0.9) * 0.02, turn * 0.35 + R.look, 0);
    // The mace, where his right hand holds it; then each arm, bent to its hand, and the hand closed on the haft with
    // its wrist to the forearm.
    const bob = hy - (J.hip - 0.05 - Q[CH.sink]), dl = hypot(Q[3], Q[4], Q[5]) || 1, ux = Q[3] / dl, uy = Q[4] / dl, uz = Q[5] / dl, gx = Q[0] + hx * 0.6, gy = Q[1] + bob * 0.8, gz = Q[2] - sn * 0.03 * amp;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 1; i >= 0; i--) {
      const m = i ? -1 : 1, g = i ? 0 : Q[CH.left];
      off(B, R.chest, C, m * J.shoulderX, J.shoulderY, 0);
      E[0] = gx + sx + ux * g; E[1] = gy + sy + uy * g; E[2] = gz + sz + uz * g;
      const d = hypot(E[0] - B[0], E[1] - B[1], E[2] - B[2]), most = J.upper + J.fore - 0.01;
      if (d > most) {
        // Out of the arm's reach, the hand stops short; the mace goes with the right one.
        const e = most / d, x = B[0] + (E[0] - B[0]) * e, y = B[1] + (E[1] - B[1]) * e, z = B[2] + (E[2] - B[2]) * e;
        if (i) { sx = x - E[0]; sy = y - E[1]; sz = z - E[2]; }
        E[0] = x; E[1] = y; E[2] = z;
      }
      if (i) { V[0] = E[0] - ux * Q[CH.grip]; V[1] = E[1] - uy * Q[CH.grip]; V[2] = E[2] - uz * Q[CH.grip]; place(R.mace, V); frame(R.mace.quaternion, ux, uy, uz, Q[6], Q[7], Q[8]); }
      limb(R.upperArm[i], R.forearm[i], J.upper, J.fore, B, E, m * 0.95, -0.5, -0.35, m * -0.15, 0.35, 1);
      const elbow = R.forearm[i].position;
      // Where the forearm comes along the haft the hand is cocked on it, part way to square with the arm.
      let wx = elbow.x / S - E[0], wy = elbow.y / S - E[1], wz = elbow.z / S - E[2]; const wl = hypot(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
      const lie = (ux * wx + uy * wy + uz * wz) * 0.65;
      place(R.hand[i], E); frame(R.hand[i].quaternion, ux - wx * lie, uy - wy * lie, uz - wz * lie, wx, wy, wz);
    }
    // His eyes burn, and flare up as he roars or rears back for his slam.
    R.blaze += ((roar >= 0 || quake >= 0 ? 1.7 : 1) - R.blaze) * min(1, dt * 6);
    for (let i = 0; i < 2; i++) { const n = R.flares[i]; n.scale.x = n.scale.y = n.scale.z = FLARE * S * R.blaze * (1 + 0.08 * sin(elapsed * 7 + i)); }
    return legs(R, k.phase, amp, run, Q[CH.wide], hx, hy, hz, J.hipX);
  };
  BL.keepWarden = { mesh, rig, pose, detail, DIMS, STRIDE };
})();
