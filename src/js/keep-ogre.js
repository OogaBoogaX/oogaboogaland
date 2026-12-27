// The Skull Ogre on the bridge into Cold Storj (keep-layout.js `STORJ.foes.ogre`; scene-keep.js `SKULL_OGRE`,
// keep-foes-sim.js `skullogre`), from the maintainer's picture of him: a fat brute, his hide the blue of Cold Storj's dice, bare in the belly and arms, in
// a horned iron helm, a black fur mantle with lames of iron on its shoulders and a cloak in tatters, mail and rags at his
// hips, a ram's skull on his belt, and a great notched, knotworked axe in his right hand.
//
// He is sculpted smooth with keep-sculpt.js in the Spiked Skeleton's units (half his height), as the Draugr is
// (keep-draugr.js): each part about its own joint, scaled to metres at the end, at three levels by his distance from the
// eye (`detail`). He walks and fights by the Draugr's keys, his left hand a bare fist, and runs in
// bounds of his own (`RUN`). What hangs on his harness
// (`HANGS`: the ram's skull, small skulls, tusks) is a part apiece on a pivot of its own, a weight on a string that lags
// behind wherever his body takes the pivot and swings till it settles (`hang`); his belly bobs with his tread. Nothing
// here allocates after `rig`.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild } = BL.scene, { cachedSteps } = BL.models, { quat } = BL.math;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, asin, PI, TAU, clamp, lerp, ramp, bell, wrap, pause, hash, noise, put, forged, mold, sheet, rod, ball, shade, finish, pack } = BL.keepSculpt;
  const { limb, frame, place, legs, bound, runArm, RUN, BOUND, J: BONES, DIMS: GIANT, STRIDE } = BL.keepSpiked, S = GIANT.height / 2, smooth = (t) => t * t * (3 - 2 * t);
  // His joints: the Spiked Skeleton's legs, set wide, under broad shoulders, his head low and forward between them.
  const J = { ...BONES, hipX: 0.215, shoulderX: 0.445, shoulderY: 0.535, neck: 0.66, neckZ: 0.075, upper: 0.38, fore: 0.41 };
  const DIMS = { hip: J.hip * S, neck: (J.waist + J.neck) * S, height: GIANT.height };

  // His run is a bound from foot to foot (keep-spiked.js `RUN`), his arms swinging against his legs.

  // ---------- his paints ----------
  const tint = (out, r, g, b, k) => { out[0] = lerp(out[0], r, k); out[1] = lerp(out[1], g, k); out[2] = lerp(out[2], b, k); };
  // His hide: the blue of the dice (keep-models.js `DIE_ICE`), mottled deep and pale, creased and pored, with old cuts;
  // it glows as they do (`DIE_GLOW`), by night too.
  const GLOW = 0.5;
  const SKIN = (x, y, z, e, out) => {
    const broad = noise(x * 6 + 5, y * 6, z * 6), n = noise(x * 24, y * 24, z * 24), f = noise(x * 95, y * 95, z * 95);
    const crease = ramp(0.05, 0.008, abs(noise(x * 34 + n, y * 46, z * 34) - 0.5)), scab = noise(x * 21 + 31, y * 18, z * 21) * 0.5 + 0.32 * noise(x * 58, y * 50, z * 58 + 9) + 0.18 * f + 0.1 * (broad - 0.5);
    put(out, 86, 198, 249, 0.7 + 0.24 * broad + 0.16 * n + 0.1 * f); out[3] = GLOW; tint(out, 120, 214, 252, 0.35 * ramp(0.5, 0.8, broad)); tint(out, 40, 138, 212, 0.45 * ramp(0.5, 0.78, noise(x * 11, y * 11, z * 11 + 20)));
    tint(out, 24, 92, 160, 0.5 * crease); tint(out, 40, 130, 204, 0.4 * ramp(0.56, 0.7, scab));
    // Slashes, long and thin, all leaning one way.
    const cut = ramp(0.022, 0.006, abs(noise(x * 8 + y * 12, y * 5 - x * 6, z * 8 + 14) - 0.5)) * ramp(0.56, 0.7, noise(x * 8 + 50, y * 8, z * 8)); tint(out, 84, 30, 24, 0.85 * cut);
  };
  const IRON = forged(0, 0, 1.05);
  // Iron on edge or in relief, rubbed bright, brown between.
  const STEEL = (x, y, z, e, out) => { const n = noise(x * 50, y * 50, z * 50); put(out, 146, 142, 138, 0.42 + 0.7 * n); tint(out, 96, 58, 38, 0.5 * ramp(0.5, 0.78, noise(x * 22, y * 22, z * 22 + 5))); };
  const HIDE = (x, y, z, e, out) => { const n = noise(x * 36, y * 36, z * 36), f = noise(x * 120, y * 60, z * 120); put(out, 78, 50, 35, 0.4 + 0.55 * n + 0.35 * f); tint(out, 134, 92, 62, 0.6 * ramp(0.008, 0.001, e)); };
  const STRAP = (x, y, z, e, out) => { const n = noise(x * 60, y * 60, z * 60); put(out, 98, 62, 42, 0.42 + 0.65 * n); tint(out, 40, 26, 20, 0.6 * ramp(0.6, 0.8, noise(x * 18, y * 18, z * 18))); };
  const DARK = (x, y, z, e, out) => put(out, 26, 20, 17, 0.7 + 0.6 * noise(x * 30, y * 30, z * 30));
  // His rags: matted, muddied, rust brown and paler along a torn edge.
  const rags = (r, g, b) => (x, y, z, e, out) => { const n = noise(x * 30, y * 13, z * 30), f = noise(x * 110, y * 50, z * 110); put(out, r, g, b, 0.42 + 0.6 * n + 0.35 * f); tint(out, 112, 66, 40, 0.5 * ramp(0.54, 0.8, noise(x * 17 + 3, y * 10, z * 17) * 0.6 + 0.4 * f)); tint(out, 150, 100, 66, 0.55 * ramp(0.014, 0.002, e)); };
  const CLOAK = rags(48, 39, 34), RAG = rags(66, 49, 39), LINER = rags(34, 26, 22);
  const BONE = (x, y, z, e, out) => { const n = noise(x * 40, y * 40, z * 40); put(out, 206, 182, 138, 0.6 + 0.46 * n); tint(out, 98, 66, 40, 0.65 * ramp(0.52, 0.8, noise(x * 24 + 9, y * 24, z * 24))); };
  const TUSK = (x, y, z, e, out, u, v) => { put(out, 226, 202, 146, 0.78 + 0.3 * noise(x * 80, y * 80, z * 80)); tint(out, 110, 76, 44, 0.75 * ramp(0.35, 0.02, v)); };
  const WOOD = (x, y, z, e, out) => { const g = noise(x * 90, y * 7, z * 90), n = noise(x * 20, y * 5, z * 20); put(out, 104, 70, 46, 0.4 + 0.5 * g + 0.35 * n); };

  // ---------- his shapes ----------
  // Rows of numbers by a height, smoothly between them: `(y, column)`.
  const table = (rows) => (y, c) => {
    const n = rows.length - 1; let i = 0; while (i < n - 1 && y < rows[i + 1][0]) i++;
    const a = rows[i], b = rows[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), slope = (j) => { const p = rows[max(0, j - 1)], q = rows[min(n, j + 1)]; return (q[c] - p[c]) / (q[0] - p[0]) * (b[0] - a[0]); };
    const m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * m1;
  };
  // An oval round at a height: half its width, its depth before and behind, and how far forward it lies.
  const ovalAt = (T) => (a, y, grow = 0) => { const c = cos(a); return [sin(a) * (max(0.004, T(y, 1)) + grow), y, T(y, 4) + c * (max(0.004, T(y, c > 0 ? 2 : 3)) + grow)]; };
  const TRUNK = table([[1.77, 0.03, 0.03, 0.03, 0.02], [1.74, 0.13, 0.09, 0.1, 0.02], [1.66, 0.27, 0.15, 0.17, 0.01], [1.56, 0.36, 0.19, 0.22, 0], [1.44, 0.385, 0.215, 0.25, 0], [1.3, 0.37, 0.225, 0.25, 0], [1.12, 0.355, 0.235, 0.24, 0.01], [0.94, 0.33, 0.22, 0.22, 0.01]]), barrel = ovalAt(TRUNK);
  // His chest over that: two heavy, sagging breasts and the groove between them.
  const trunkAt = (a, y, grow = 0) => { const p = barrel(a, y, grow), c = cos(a); if (c > 0) p[2] += c * (0.055 * bell(abs(p[0]) - 0.15, 0.1) * bell(y - 1.475, 0.075) - 0.018 * bell(p[0], 0.03) * ramp(1.36, 1.44, y) * ramp(1.64, 1.56, y)); return p; };
  // His belly, a part of its own hung on the trunk: round, low, and creased where it hangs over the belt.
  const GUT = { y: 1.235, z: 0.07, rx: 0.375, up: 0.225, low: 0.225, deep: 0.38 };
  const gutAt = (a, b, grow = 0) => {
    const down = -cos(b), s = sin(b), x = sin(a) * s * (GUT.rx + grow), y = GUT.y - down * ((down > 0 ? GUT.low : GUT.up) + grow), c = cos(a);
    let z = GUT.z + c * s ** 0.85 * ((c > 0 ? GUT.deep : 0.15) + grow);
    if (c > 0) z += -0.032 * bell(hypot(x, (y - 1.185) * 0.8), 0.016) + 0.008 * bell(hypot(x, y - 1.215), 0.03) - 0.008 * bell(y - 1.31 - 0.22 * x * x, 0.011) * bell(x, 0.2) + 0.006 * (noise(x * 9, y * 9, 4) - 0.5);
    return [x, y, z];
  };
  // How far his front stands out at (x, y), breast or belly, for whatever lies on it.
  const frontAt = (x, y) => {
    const h = x / GUT.rx, d = y > GUT.y ? (y - GUT.y) / GUT.up : (GUT.y - y) / GUT.low, k = 1 - h * h - d * d, t = barrel(PI / 2, y)[0], a = asin(clamp(x / t, -1, 1));
    return max(k > 0 ? GUT.z + GUT.deep * sqrt(k) : -1, trunkAt(a, y)[2]);
  };
  // A way over his body from (round him, height) to the next, `grow` off it, his belly's bulge allowed for.
  const bodyAt = (a, y, grow = 0) => { const p = trunkAt(a, y, grow); if (cos(a) > 0) { const f = frontAt(p[0], y) + grow; if (f > p[2]) p[2] = lerp(p[2], f, ramp(0, 0.35, cos(a))); } return p; };
  const hips = (a, y, grow = 0) => { const t = clamp((1.06 - y) / 0.6, 0, 1), c = cos(a); return [sin(a) * (0.342 + 0.17 * t ** 0.7 + grow), y, 0.01 + c * ((c > 0 ? 0.3 : 0.25) + 0.09 * t ** 0.7 + grow)]; };
  // His head: heavy jowls and a jutting under-jaw, the rest of it inside the helm.
  const HEAD = table([[1.96, 0.02, 0.02, 0.02, 0.08], [1.92, 0.09, 0.09, 0.09, 0.08], [1.84, 0.118, 0.115, 0.12, 0.085], [1.77, 0.125, 0.12, 0.12, 0.09], [1.71, 0.132, 0.125, 0.11, 0.095], [1.655, 0.12, 0.115, 0.1, 0.095], [1.61, 0.09, 0.085, 0.09, 0.08], [1.58, 0.02, 0.02, 0.02, 0.06]]);
  const LIPS = 1.727, EYE = { x: 0.045, y: 1.835 };
  const headAt = (a, y) => {
    const p = ovalAt(HEAD)(a, y), c = cos(a), X = abs(p[0]); if (c <= 0) return p;
    const lip = LIPS - 0.16 * X * X * 6;
    p[2] += c * (0.034 * bell(y - 1.69, 0.026) * bell(X, 0.085) + 0.02 * bell(y - lip - 0.017, 0.011) * bell(X, 0.07) - 0.036 * bell(y - lip, 0.007) * ramp(0.1, 0.075, X) + 0.026 * bell(y - 1.648, 0.022) * bell(X, 0.045) - 0.01 * bell(y - 1.668, 0.007) * bell(X, 0.07)
      + 0.026 * bell(X, 0.034) * bell(y - 1.768, 0.022) + 0.014 * bell(X - 0.032, 0.013) * bell(y - 1.763, 0.013) - 0.045 * bell(hypot((X - EYE.x) / 1.5, y - EYE.y), 0.018) + 0.02 * bell(X - 0.085, 0.022) * bell(y - 1.775, 0.025));
    return p;
  };
  const HELM = { rim: 1.862, top: 2.015, z: 0.082 };
  const helm = (a, y, grow = 0) => { const k = clamp((y - HELM.rim) / (HELM.top - HELM.rim), 0, 1), p = sqrt(max(0, 1 - k ** 2.2)), c = cos(a); return [sin(a) * (0.141 * p + grow), y + grow * k, HELM.z + c * ((c > 0 ? 0.152 : 0.148) * p + grow)]; };
  // An arm's and a leg's lengths about their joints' lines: half their width at a height, and the muscle on them.
  const UPPER = table([[1.65, 0.02], [1.62, 0.11], [1.53, 0.16], [1.4, 0.162], [1.27, 0.144], [1.14, 0.13], [1.07, 0.1], [1.04, 0.02]]);
  const FORE = table([[1.2, 0.02], [1.18, 0.08], [1.12, 0.128], [1.02, 0.138], [0.9, 0.118], [0.8, 0.088], [0.755, 0.07], [0.73, 0.02]]);
  const THIGH = table([[1.12, 0.02], [1.09, 0.1], [1.0, 0.175], [0.88, 0.192], [0.74, 0.18], [0.6, 0.152], [0.5, 0.13], [0.46, 0.02]]);
  const CALF = table([[0.6, 0.1], [0.52, 0.13], [0.4, 0.138], [0.28, 0.126], [0.18, 0.114], [0.1, 0.112], [0.06, 0.108]]);
  const limbAt = (T) => (a, y, grow = 0) => { const r = max(0.004, T(y, 1)) + grow; return [sin(a) * r, y, cos(a) * r]; };
  // The mantle: from his neck (`t` 0) over his shoulders to its edge (1), open down his front, long down his back.
  const OPEN = 0.6;
  const mantle = (a, t, grow = 0) => {
    const w = abs(wrap(a)), side = sin(a) ** 2, back = ramp(1.75, PI, w), out = t ** 0.8;
    const edge = 1.38 + 0.045 * ramp(1.2, OPEN, w) - 0.25 * back ** 1.6 + 0.02 * sin(a * 7), y = lerp(1.73 + 0.04 * back, edge, t ** lerp(1.2, 2.1, side)) + 0.04 * side * sin(PI * t);
    return [sin(a) * (lerp(0.15, 0.475 - 0.06 * back, out) + grow), y + grow * (1 - t), 0.015 + cos(a) * (lerp(0.12, w < PI / 2 ? 0.27 : 0.315, out) + grow)];
  };

  // ---------- the figure ----------
  const BELT = 1.035;
  // What hangs on him: the part, the body it hangs on, its pivot, how long a string it swings as, and how far in toward
  // him it may come, m. The ram's skull, one at his hip and the tusks on the belt; two small skulls under his brooches.
  const HANGS = [["ram", "pelvis", 0, 1.065, 0.425, 0.2, 0.004], ["skull0", "pelvis", -0.275, 1.0, 0.345, 0.13, 0.006], ["tusks", "pelvis", 0.225, 1.005, 0.375, 0.14, 0.006], ["skull1", "chest", -0.225, 1.445, 0.345, 0.11, 0.012], ["skull2", "chest", 0.225, 1.445, 0.345, 0.11, 0.012]];
  const JOINTS = { pelvis: [0, 0.9, 0], chest: [0, 0.9 + J.waist, 0], belly: [0, GUT.y, GUT.z], head: [0, 0.9 + J.waist + J.neck, J.neckZ], cloth: [0, 1.0, 0.3], tasset0: [0.19, 1.02, 0.03], tasset1: [-0.19, 1.02, 0.03],
    thigh: [0, 1.01, 0], shin: [0, 1.01 - J.thigh, 0], foot: [0, J.ankle, 0], upperArm: [0, 1.5, 0], forearm0: [0, 1.12, 0], forearm1: [0, 1.12, 0], pauldron0: [0, 1.5, 0], pauldron1: [0, 1.5, 0], hand0: [0, 1, 0], hand1: [0, 1, 0], axe: [0, 1, 0] };
  for (const [name, , x, y, z] of HANGS) JOINTS[name] = [x, y, z];
  // The cloak's panels, from his left side round his back to his right, and where each hangs from.
  const PANELS = 5, WRAP = 1.78, SPAN = (TAU - WRAP * 2) / PANELS;
  for (let i = 0; i < PANELS; i++) { const a = WRAP + SPAN * (i + 0.5); JOINTS["cloak" + i] = [sin(a) * 0.33, 1.42, cos(a) * 0.26]; }
  // How fine each level is: its grids, its tufts, and what small work it keeps.
  const LEVELS = [{ grid: 0.62, tufts: 0.9, few: 7 }, { grid: 0.31, tufts: 0.26, few: 4 }, { grid: 0.15, tufts: 0.07, few: 3 }];

  const buildSteps = (level) => function* (slice = null) {
    const { grid, tufts, few } = LEVELS[level], q = (n) => max(3, Math.round(n * grid)), near = level === 0, fine = level < 2;
    // Each of these is shaded on its own.
    const trunk = {}, leg = {}, upper = {}, fores = [{}, {}], hand = {}, axe = {};
    const plate = (set, name) => (set[name] || (set[name] = {})).plate || (set[name].plate = mold()), soft = (set, name) => (set[name] || (set[name] = {})).soft || (set[name].soft = mold());
    const round = (M, nu, nv, f, y0, y1, paint, o) => sheet(M, q(nu), q(nv), (u, v) => f(u * TAU, lerp(y0, y1, v)), { paint, closed: true, ...o });
    const drape = (M, nu, nv, f, paint, lining, skip, from) => { sheet(M, nu, nv, f, { paint, skip, from }); sheet(M, nu, nv, f, { paint: lining, skip, from, inward: true }); };
    // Round him by `u`, closer together before than behind.
    const ahead = (u) => { const w = u * 2 - 1; return PI * w * lerp(0.55, 1, w * w); };
    // A band round (x, z), `h` deep and proud by `t`, slanted by `tilt` toward `turn`.
    const hoop = (M, x, y, z, rx, rz, h, t, tilt, turn, paint, nu = 36) => sheet(M, q(nu), fine ? 4 : 3, (u, v) => { const a = u * TAU, p = t * sin(PI * v) ** 0.5; return [x + sin(a) * (rx + p), y + tilt * cos(a - turn) + (0.5 - v) * h, z + cos(a) * (rz + p)]; }, { paint, closed: true, from: [x, y, z] });
    // A rod that bends right round in a plane: `side` is the way square to the plane.
    const tube = (M, pts, side, r, seg, rings, paint) => {
      const n = pts.length - 1, at = (t, k) => { const g = clamp(t, 0, 1) * n, i = min(n - 1, floor(g)), w = g - i, a = pts[max(0, i - 1)][k], b = pts[i][k], c = pts[i + 1][k], d = pts[min(n, i + 2)][k]; return 0.5 * (2 * b + (c - a) * w + (2 * a - 5 * b + 4 * c - d) * w * w + (3 * b - a - 3 * c + d) * w * w * w); };
      sheet(M, seg, rings, (u, v) => {
        const e = 0.004, dx = at(v + e, 0) - at(v - e, 0), dy = at(v + e, 1) - at(v - e, 1), dz = at(v + e, 2) - at(v - e, 2);
        let x = dy * side[2] - dz * side[1], y = dz * side[0] - dx * side[2], z = dx * side[1] - dy * side[0]; const l = hypot(x, y, z) || 1, R = r(v) * (v === 0 || v === 1 ? 0.02 : 1), c = cos(u * TAU) * R / l, s = sin(u * TAU) * R; x *= c; y *= c; z *= c;
        return [at(v, 0) + x + side[0] * s, at(v, 1) + y + side[1] * s, at(v, 2) + z + side[2] * s];
      }, { paint, closed: true });
    };
    // What `make` presses into a mold about the origin, facing +z, laid into `M` at `at` facing `n`, its +y as near `up`.
    const laid = (M, at, n, up, make) => {
      const part = mold(), base = M.verts.length / 3; make(part);
      const l = hypot(...n), Z = n.map((v) => v / l), d = up[0] * Z[0] + up[1] * Z[1] + up[2] * Z[2], y0 = up.map((v, i) => v - Z[i] * d), m = hypot(...y0), Y = y0.map((v) => v / m), X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
      for (const [A, o] of [[part.verts, at], [part.norms, null]]) for (let i = 0; i < A.length; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; for (let c = 0; c < 3; c++) A[i + c] = X[c] * x + Y[c] * y + Z[c] * z + (o ? o[c] : 0); }
      for (const k of ["verts", "norms", "pigment", "heat"]) for (const v of part[k]) M[k].push(v);
      for (const f of part.faces) M.faces.push({ ...f, i: f.i.map((i) => i + base) });
    };
    // How much of a link of mail is at a point of a grid: rows of rings, each row half a ring along from the last.
    const link = (i, j) => { const row = Math.round(j), half = (row >> 1) & 1; return row & 1 ? 0.12 : (Math.round(i) + half) & 1 ? 1 : 0.42; };
    const mail = (nu, nv) => (x, y, z, e, out, u, v) => { put(out, 112, 108, 106, (fine ? 0.3 + 0.75 * link(u * nu, v * nv) : 0.6) * (0.55 + 0.6 * noise(x * 40, y * 40, z * 40))); tint(out, 98, 62, 40, 0.5 * ramp(0.52, 0.8, noise(x * 14, y * 14, z * 14 + 4))); };
    // How long a rag is at `u` along it, torn in points.
    const torn = (u, seed, deep) => 1 - deep * (0.6 * noise(u * 9, seed, 1) + 0.7 * hash(floor(u * 26), seed, 5) * abs(sin(u * 26 * PI)));
    // A tuft of fur from `p` along `d`, lying on a hide that faces `n`: a ridged blade in two lengths and a tip.
    const tuft = (M, p, n, d, long, wide, droop, r, g, b) => {
      let sx = n[1] * d[2] - n[2] * d[1], sy = n[2] * d[0] - n[0] * d[2], sz = n[0] * d[1] - n[1] * d[0];
      const l = hypot(sx, sy, sz) || 1; sx *= wide / l; sy *= wide / l; sz *= wide / l;
      const o = M.verts.length / 3, rows = fine ? 2 : 1;
      const v = (t, side, up, k) => {
        const h = up * wide * 0.8;
        M.verts.push(p[0] + d[0] * long * t + sx * side + n[0] * h, p[1] + d[1] * long * t + sy * side + n[1] * h - droop * long * t * t, p[2] + d[2] * long * t + sz * side + n[2] * h);
        const nx = n[0] + sx / wide * side * 0.6, ny = n[1] + sy / wide * side * 0.6, nz = n[2] + sz / wide * side * 0.6, m = hypot(nx, ny, nz) || 1;
        M.norms.push(nx / m, ny / m, nz / m); M.pigment.push(r * k, g * k, b * k); M.heat.push(0);
      };
      for (let i = 0; i < rows; i++) { const t = i * 0.5, w = i ? 0.8 : 0.7, k = i ? 1 : 0.45; v(t, -w, 0, k); v(t, 0, 1, k * 1.2); v(t, w, 0, k); }
      v(1, 0, 0, 1.6);
      const G = M.pigment, face = (...i) => M.faces.push({ i, color: [G[i[0] * 3], G[i[0] * 3 + 1], G[i[0] * 3 + 2]], emissive: 0 });
      for (let i = 0; i < rows - 1; i++) for (let s = 0; s < 2; s++) { const a = o + i * 3 + s; face(a + 3, a + 4, a + 1, a); }
      const a = o + (rows - 1) * 3; face(a + 3, a + 1, a); face(a + 3, a + 2, a + 1);
    };
    // A cuff of fur round (0, y, 0): `n` tufts from `r` out, up over its upper edge and down over its lower, `tall` between.
    const cuff = (M, y, r, tall, n, long, seed, z0 = 0) => {
      sheet(M, q(34), q(9), (u, v) => { const a = u * TAU, d = r + 0.02 * sin(PI * v); return [sin(a) * d, y + (0.5 - v) * tall, z0 + cos(a) * d]; }, { paint: (x, y, z, e, out) => put(out, 74, 52, 38, 0.8), closed: true, from: [0, y, z0] });
      const P = [0, 0, 0], N = [0, 0, 0], D = [0, 0, 0], all = Math.round(n * tufts);
      for (let i = 0; i < all; i++) {
        const h1 = hash(i, seed, 51), h2 = hash(i, seed, 52), h3 = hash(i, seed, 53), a = i * 2.39996, h = h1 - 0.5, d = r + 0.018 * cos(PI * h), up = h > 0.28 ? 1 : -1, tone = 0.5 + 0.62 * h2;
        P[0] = sin(a) * d; P[1] = y + h * tall; P[2] = z0 + cos(a) * d; N[0] = sin(a); N[1] = 0.15; N[2] = cos(a); D[0] = sin(a) * 0.55 + (h3 - 0.5) * 0.7; D[1] = up * 0.85; D[2] = cos(a) * 0.55 + (h2 - 0.5) * 0.7;
        tuft(M, P, N, D, long * (0.7 + 0.6 * h3), 0.0068 / sqrt(tufts) ** 0.8, 0.25, 104 * tone, 76 * tone, 54 * tone);
      }
    };
    // Knotwork inside a panel, (s, t) across and up it from 0 to 1: three strands plaited `turns` times, a line cut round.
    const knot = (s, t, turns, line = 0.07) => {
      if (s < 0 || s > 1 || t < 0 || t > 1) return 0;
      const edge = min(s, 1 - s, t * 1.3, (1 - t) * 1.3); let d = 1; for (let k = 0; k < 3; k++) d = min(d, abs(s - 0.5 - 0.27 * sin(t * turns * TAU + k * TAU / 3)));
      return max(ramp(line * 0.6, line * 0.2, abs(edge - line)), edge > line * 1.7 ? ramp(0.075, 0.035, d) : 0);
    };
    // A brooch `r` across: a beaten disc in a raised ring, a knot of three loops on it.
    const brooch = (r) => (M) => {
      const loops = (a, v) => min(abs(v - 0.44 - 0.2 * sin(a * 3)), abs(v - 0.44 + 0.2 * sin(a * 3)));
      sheet(M, q(64), q(26), (u, v) => { const a = u * TAU, d = r * v; return [sin(a) * d, cos(a) * d, r * (0.16 + 0.17 * bell(v - 0.87, 0.09) + 0.1 * ramp(0.09, 0.04, loops(a, v)) * ramp(0.76, 0.7, v) - 0.3 * ramp(0.95, 1, v))]; }, { closed: true, from: [0, 0, -1], paint: (x, y, z, e, out, u, v) => { STEEL(x, y, z, e, out); tint(out, 34, 26, 22, 0.75 * ramp(0.07, 0.12, loops(u * TAU, v)) * ramp(0.8, 0.74, v)); } });
      if (fine) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; ball(M, sin(a) * r * 0.87, cos(a) * r * 0.87, r * 0.33, r * 0.085, few, STEEL); }
    };
    // A strap along `run(v)`, which gives a point and the way out from the body there, `wide` across.
    const strap = (M, P, run, wide, n, studs) => {
      const at = (v) => { const p = run(v), a = run(min(1, v + 0.01)), b = run(max(0, v - 0.01)), dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], nx = p[3], ny = p[4], nz = p[5]; let x = dy * nz - dz * ny, y = dz * nx - dx * nz, z = dx * ny - dy * nx; const l = hypot(x, y, z) || 1; return [p, x / l, y / l, z / l]; };
      sheet(M, q(12), q(n), (u, v) => { const [p, x, y, z] = at(v), w = (u - 0.5) * wide, h = 0.007 * sin(PI * u) ** 0.5; return [p[0] + x * w + p[3] * h, p[1] + y * w + p[4] * h, p[2] + z * w + p[5] * h]; }, { paint: HIDE, from: [0, 1.3, 0], thick: 0.012, roll: 0.003 });
      if (fine) for (let i = 0; i < studs; i++) { const p = run((i + 0.5) / studs); ball(P, p[0] + p[3] * 0.012, p[1] + p[4] * 0.012, p[2] + p[5] * 0.012, 0.0085, few + 1, STEEL); }
    };
    // Between points of a way, smoothly.
    const along = (path, t, c) => { const n = path.length - 1, g = clamp(t, 0, 1) * n, i = min(n - 1, floor(g)), w = g - i, a = path[max(0, i - 1)][c], b = path[i][c], d = path[i + 1][c], e = path[min(n, i + 2)][c]; return 0.5 * (2 * b + (d - a) * w + (2 * a - 5 * b + 4 * d - e) * w * w + (3 * b - a - 3 * d + e) * w * w * w); };
    // A man's skull `r` across, about the origin, facing +z.
    const skull = (r) => (M) => {
      const way = (u) => { const w = u * 2 - 1; return PI * w * lerp(0.6, 1, w * w); };
      sheet(M, near ? 34 : fine ? 18 : 7, near ? 26 : fine ? 14 : 5, (u, v) => {
        const b = way(u), e = v * PI; let x = sin(e) * sin(b), y = cos(e), z = sin(e) * cos(b); const low = ramp(0.1, -0.9, y), X = abs(x);
        x *= 0.88 - 0.26 * low + 0.1 * bell(y + 0.12, 0.16); z *= z > 0 ? 0.92 : 1.06 - 0.5 * low;
        if (cos(b) > 0) z -= 0.34 * bell(hypot(X - 0.36, y - 0.02), 0.19) + 0.2 * bell(hypot(x * 1.5, y + 0.36), 0.14) - 0.12 * bell(y - 0.26, 0.1);
        return [x * r, (y < 0 ? max(-0.86, y) * 1.12 : y * 0.98) * r, z * r];
      }, { closed: true, from: [0, 0, 0], paint: (x, y, z, e, out, u, v) => {
        BONE(x, y, z, e, out); const b = way(u), X = abs(sin(v * PI) * sin(b)), Y = cos(v * PI); if (cos(b) < 0) return;
        tint(out, 20, 12, 9, 0.95 * max(ramp(0.24, 0.15, hypot(X - 0.36, Y - 0.02)), ramp(0.17, 0.08, hypot(X * 1.5, Y + 0.36)))); if (near && Y < -0.58) tint(out, 40, 24, 14, 0.75 * ramp(0.6, 0.95, abs(cos(X * 24))));
      } });
    };
    // A ring `r` across, `t` thick, standing in the plane of x and y.
    const ring = (M, x, y, z, r, t) => sheet(M, near ? 20 : fine ? 12 : 6, near ? 7 : 4, (u, v) => { const a = u * TAU, b = v * TAU, d = r + cos(b) * t; return [x + sin(a) * d, y + cos(a) * d, z + sin(b) * t]; }, { closed: true, from: null, paint: STEEL });

    // ---- his trunk and belly, bare ----
    {
      const B = soft(trunk, "chest"), G = soft(trunk, "belly"), M = plate(trunk, "chest");
      sheet(B, q(190), q(78), (u, v) => trunkAt(ahead(u), lerp(1.77, 0.94, v)), { paint: SKIN, closed: true, from: [0, 1.35, 0] });
      for (const s of [-1, 1]) { const p = trunkAt(s * 0.46, 1.455); ball(B, p[0], p[1], p[2] - 0.002, 0.011, few + 1, (x, y, z, e, out) => put(out, 112, 92, 58, 0.9)); }
      sheet(G, q(170), q(100), (u, v) => gutAt(ahead(u), v * PI), { closed: true, from: [0, GUT.y, GUT.z], paint: (x, y, z, e, out) => { SKIN(x, y, z, e, out); tint(out, 112, 196, 236, 0.35 * bell(hypot(x * 0.9, y - 1.24), 0.17)); tint(out, 18, 56, 104, 0.75 * bell(hypot(x, (y - 1.185) * 0.8), 0.013)); } });
      yield* pause(slice);
      // The strap from the brooch on his right breast through a ring to his left side; and two crossed on his back, a disc over them.
      const over = (path, grow) => (v) => { const a = along(path, v, 0), y = along(path, v, 1), p = bodyAt(a, y, grow), o = bodyAt(a, y, grow + 0.05), l = hypot(o[0] - p[0], o[2] - p[2]) || 1; return [p[0], p[1], p[2], (o[0] - p[0]) / l, 0, (o[2] - p[2]) / l]; };
      strap(B, M, over([[-0.72, 1.55], [-0.4, 1.5], [-0.02, 1.455], [0.45, 1.36], [0.95, 1.24], [1.35, 1.13]], 0.012), 0.05, 60, 9);
      { const p = bodyAt(-0.02, 1.455, 0.03); laid(M, p, [sin(-0.02), 0.1, 1], [0, 1, 0], (K) => ring(K, 0, 0, 0, 0.032, 0.0065)); }
      for (const s of [-1, 1]) {
        const p = bodyAt(s * 0.78, 1.555, 0.085); p[2] += 0.03; laid(M, p, [s * 0.42, 0.18, 1], [0, 1, 0], brooch(s < 0 ? 0.076 : 0.07));
      }
      yield* pause(slice);
      // The mantle: a hide, and fur laid over it from its edge up, each row over the one below, ruffed high at his neck.
      const F = B, HAIR = (x, y, z, e, out) => put(out, 30, 24, 21, 0.6 + 0.7 * noise(x * 40, y * 40, z * 40)), span = (u) => lerp(OPEN, TAU - OPEN, u);
      drape(F, q(80), q(24), (u, v) => mantle(span(u), v), HAIR, HAIR, null, [0, 1.35, 0]);
      const rows = Math.round(40 * sqrt(tufts)), wide = 0.0062 / sqrt(tufts) ** 0.85, P = [0, 0, 0], N = [0, 0, 0], D = [0, 0, 0];
      for (let j = rows; j >= 0; j--) {
        const t = lerp(0.02, 1, j / rows), n = Math.round((70 + 165 * t) * sqrt(tufts));
        for (let i = 0; i < n; i++) {
          const h1 = hash(i, j, 3), h2 = hash(i, j, 17), h3 = hash(i, j, 29), a = span(clamp((i + h1) / n, 0, 1)), tt = clamp(t + (h2 - 0.5) / rows, 0, 1), p = mantle(a, tt), e = mantle(a, tt + 0.03), r = mantle(a + 0.03, tt);
          let dx = e[0] - p[0], dy = e[1] - p[1], dz = e[2] - p[2], l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
          let ax = r[0] - p[0], ay = r[1] - p[1], az = r[2] - p[2]; l = hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
          let nx = ay * dz - az * dy, ny = az * dx - ax * dz, nz = ax * dy - ay * dx; l = (nx * p[0] + ny * 0.6 + nz * p[2] < 0 ? -1 : 1) * (hypot(nx, ny, nz) || 1); nx /= l; ny /= l; nz /= l;
          const lock = noise(a * 9, tt * 7, 2) - 0.5, lift = 0.24 + 0.45 * h3 + 0.3 * bell(tt - 0.08, 0.12), sway = lock * 1.5 + (h1 - 0.5) * 0.7;
          N[0] = nx; N[1] = ny; N[2] = nz; for (let c = 0; c < 3; c++) P[c] = p[c];
          D[0] = dx + nx * lift + ax * sway; D[1] = dy + ny * lift + ay * sway; D[2] = dz + nz * lift + az * sway; l = hypot(D[0], D[1], D[2]); D[0] /= l; D[1] /= l; D[2] /= l;
          const tone = 0.4 + 0.8 * noise(a * 14, tt * 12, 8) + 0.3 * h2, warm = h3 > 0.72 ? 1 : 0;
          tuft(F, P, N, D, (0.07 + 0.06 * h2) * (1 + 0.35 * tt), wide * (0.7 + 0.7 * h3), 0.18, (40 + 22 * warm) * tone, (33 + 10 * warm) * tone, (30 + 2 * warm) * tone);
        }
        if ((j & 3) === 0) yield* pause(slice);
      }
      // Over the fur of his back.
      const spine = (path) => (v) => { const a = along(path, v, 0), y = along(path, v, 1), p = barrel(a, y, 0.115), o = barrel(a, y, 0.2), l = hypot(o[0] - p[0], o[2] - p[2]) || 1; return [p[0], p[1], p[2], (o[0] - p[0]) / l, 0, (o[2] - p[2]) / l]; };
      strap(B, M, spine([[PI - 1.12, 1.6], [PI - 0.5, 1.47], [PI + 0.25, 1.33], [PI + 1.05, 1.16]]), 0.056, 60, 10);
      strap(B, M, spine([[PI + 1.12, 1.6], [PI + 0.6, 1.47], [PI - 0.1, 1.3], [PI - 1.0, 1.14]]), 0.056, 60, 10);
      { const p = barrel(PI + 0.22, 1.345, 0.135); laid(M, p, [sin(PI + 0.22), 0, cos(PI + 0.22)], [0, 1, 0], brooch(0.07)); const r = barrel(PI - 0.32, 1.4, 0.135); laid(M, r, [sin(PI - 0.32), 0, cos(PI - 0.32)], [0, 1, 0], (K) => ring(K, 0, 0, 0.012, 0.036, 0.0075)); }
      yield* pause(slice);
    }
    // ---- his head and the helm on it ----
    {
      const B = soft(trunk, "head"), H = plate(trunk, "head");
      sheet(B, q(110), q(84), (u, v) => { const w = u * 2 - 1; return headAt(PI * w * lerp(0.5, 1, w * w), lerp(1.96, 1.58, v)); }, { closed: true, from: [0, 1.76, 0.085], paint: (x, y, z, e, out) => {
        SKIN(x, y, z, e, out); if (z < 0.1) return;
        const X = abs(x), lip = LIPS - 0.96 * X * X; tint(out, 16, 12, 10, 0.92 * ramp(1.795, 1.812, y)); tint(out, 34, 18, 16, 0.92 * bell(y - lip, 0.0065) * ramp(0.105, 0.085, X)); tint(out, 104, 176, 212, 0.5 * bell(y - lip + 0.014, 0.008) * ramp(0.09, 0.06, X)); tint(out, 18, 50, 92, 0.8 * bell(X - 0.016, 0.008) * bell(y - 1.755, 0.007));
      } });
      // His tusks, up out of the under-lip past his nose, and small teeth between.
      for (const s of [-1, 1]) rod(B, [[s * 0.058, 1.705, 0.208], [s * 0.068, 1.735, 0.232], [s * 0.071, 1.775, 0.238], [s * 0.06, 1.815, 0.228]], (t) => 0.0165 * (1 - t) ** 0.65 + 0.0012, near ? 12 : few + 1, q(24), TUSK);
      if (fine) for (const x of [-0.034, -0.012, 0.012, 0.034]) rod(B, [[x, LIPS - 0.01, 0.222], [x, LIPS + 0.006, 0.229], [x, LIPS + 0.021, 0.226]], (t) => 0.0075 * (1 - 0.75 * t), few, 5, TUSK);
      // The dome, its brow band, the strips over it from brow to nape and from ear to ear, their rivets.
      sheet(H, q(84), q(34), (u, v) => helm(u * TAU, lerp(HELM.rim - 0.004, HELM.top, 1 - (1 - v) ** 1.7)), { paint: IRON, closed: true, dent: 0.005 });
      sheet(H, q(84), q(9), (u, v) => helm(u * TAU, HELM.rim - 0.02 + 0.044 * v, 0.004 + 0.004 * sin(PI * v) ** 0.4), { paint: STEEL, closed: true, dent: 0.002 });
      const over = (across, wide, proud) => sheet(H, q(70), q(8), (u, v) => {
        const g = lerp(-1.5, 1.5, u), w = (v - 0.5) * wide, h = sin(g), y = HELM.rim + (HELM.top - HELM.rim) * cos(g) ** 0.9, k = proud * sin(PI * v) ** 0.45 + 0.0005;
        return across ? [h * 0.141 + h * k, y + cos(g) * k, HELM.z + w] : [w, y + cos(g) * k, HELM.z + h * (g > 0 ? 0.152 : 0.148) + h * k];
      }, { paint: STEEL, from: [0, 1.87, HELM.z] });
      over(true, 0.036, 0.006); over(false, 0.05, 0.014);
      if (fine) {
        for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * TAU, p = helm(a, HELM.rim + 0.002, 0.009); ball(H, p[0], p[1], p[2], 0.0066, few, STEEL); }
        for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const g = (i - 4) * 0.3, y = HELM.rim + (HELM.top - HELM.rim) * cos(g) ** 0.9; ball(H, s * 0.018, y + 0.011 * cos(g), HELM.z + sin(g) * (g > 0 ? 0.163 : 0.159), 0.005, few, STEEL); }
      }
      // The nose guard, ridged and wider at its foot; the cheek plates down past his mouth; the plate over his nape.
      sheet(H, q(14), q(34), (u, v) => { const y = lerp(1.88, 1.758, v), w = (u - 0.5) * lerp(0.036, 0.05, ramp(0.35, 1, v)); return [w, y, 0.249 + 0.004 * v - 9 * w * w + 0.008 * bell(u - 0.5, 0.16)]; }, { paint: IRON, from: [0, 1.8, 0], thick: 0.008, roll: 0.003 });
      if (fine) for (const [x, y] of [[0, 1.862], [0, 1.835], [0, 1.808], [-0.014, 1.776], [0.014, 1.776]]) ball(H, x, y, 0.258 - 9 * x * x, 0.0052, few, STEEL);
      // A bar under the eyes from the guard to either cheek, which makes slits of them.
      for (const s of [-1, 1]) {
        sheet(H, q(34), q(42), (u, v) => {
          const low = 1.685 + 0.055 * u, a = lerp(lerp(0.52, 0.86, ramp(0.1, 0.55, v)) - 0.12 * bell(v - 0.95, 0.12), 1.74, u), y = lerp(HELM.rim, low, v), p = helm(a, HELM.rim, 0.001 + 0.004 * v); return [s * p[0], y, p[2]];
        }, { paint: IRON, from: [0, 1.78, 0.03], thick: 0.008, roll: 0.0045, dent: 0.004, skip: (u, v) => v > 0.1 && v < 0.27 && u < 0.42 });
        if (fine) for (const [a, y] of [[1.0, 1.82], [0.98, 1.77], [0.92, 1.72], [1.3, 1.735], [1.6, 1.76], [1.6, 1.81]]) { const p = helm(a, HELM.rim, 0.007); ball(H, s * p[0], y, p[2], 0.0056, few, STEEL); }
      }
      sheet(H, q(50), q(22), (u, v) => { const a = lerp(1.6, TAU - 1.6, u), p = helm(a, HELM.rim, 0.003 - 0.02 * v + 0.03 * v ** 4); return [p[0], lerp(HELM.rim, 1.7, v), p[2]]; }, { paint: IRON, from: [0, 1.78, 0.05], thick: 0.008, roll: 0.004, dent: 0.005 });
      // The horns: out of an iron cup at his temples, out and up, over and down to an inward point, ridged all the way.
      const HORN = (x, y, z, e, out, u, t) => { const n = noise(x * 60, y * 60, z * 60), g = abs(sin(t * 42)); put(out, 158, 128, 92, 0.55 + 0.45 * n); tint(out, 62, 40, 26, 0.8 * ramp(0.4, 0.05, g)); tint(out, 84, 56, 36, 0.6 * ramp(0.4, 0.1, t + 0.15 * n)); tint(out, 58, 44, 34, 0.7 * ramp(0.82, 1, t)); };
      for (const s of [-1, 1]) {
        tube(B, [[0.1, 1.9, 0.085], [0.17, 1.937, 0.082], [0.245, 1.988, 0.084], [0.325, 2.012, 0.092], [0.39, 1.975, 0.104], [0.412, 1.895, 0.118], [0.388, 1.825, 0.128], [0.352, 1.806, 0.132]].map(([x, y, z]) => [s * x, y, z]), [0, 0, 1], (t) => (0.06 * (1 - t) ** 0.5 + 0.0015) * (1 + 0.07 * abs(sin(t * 42)) * ramp(1, 0.8, t)), near ? 20 : few + 3, q(120), HORN);
        for (const [t, w, r] of [[0.15, 0.028, 0.0625], [0.3, 0.018, 0.0595]]) { const c = [lerp(0.1, 0.245, t * 1.6), lerp(1.9, 1.988, t * 1.6), 0.083], d = [0.85, 0.52]; rod(H, [-1, 0, 1].map((k) => [s * (c[0] + d[0] * k * w / 2), c[1] + d[1] * k * w / 2, c[2]]), (v) => r + 0.004 * sin(PI * v), near ? 20 : few + 3, 5, STEEL); }
      }
      yield* pause(slice);
    }
    // ---- his hips: the belt and its discs, pouches, mail and rags, the front of them a flap over either thigh ----
    {
      const B = soft(trunk, "pelvis"), M = plate(trunk, "pelvis");
      sheet(B, q(34), q(22), (u, v) => { const b = v * PI, a = u * TAU; return [sin(b) * sin(a) * 0.325, 0.93 + cos(b) * 0.18, 0.01 + sin(b) * cos(a) * 0.255]; }, { paint: DARK, closed: true });
      round(B, 90, 9, (a, y) => hips(a, y, 0.056 + 0.003 * sin((y - BELT) * 90)), BELT + 0.045, BELT - 0.04, HIDE, { thick: 0.012, roll: 0.005 });
      sheet(B, q(90), q(6), (u, v) => { const a = u * TAU, p = hips(a, BELT - 0.06 - 0.022 * sin(a + 0.6) + 0.03 * v, 0.062 + 0.004 * sin(v * PI)); return p; }, { paint: STRAP, closed: true, thick: 0.007 });
      if (fine) for (let i = 0; i < 22; i++) { const a = 0.4 + i / 21 * (TAU - 0.8), p = hips(a, BELT + 0.004, 0.064); ball(M, p[0], p[1], p[2], 0.0075, few, STEEL); }
      for (const a of [-0.98, 0.98]) { const p = hips(a, BELT + 0.004, 0.062); laid(M, p, [sin(a), 0, cos(a)], [0, 1, 0], brooch(0.05)); }
      // Two pouches at his right.
      for (const [a, w, h] of [[-1.3, 0.05, 0.062], [-1.72, 0.042, 0.052]]) {
        const p = hips(a, 0.94, 0.085), f = (t) => Math.sign(t) * abs(t) ** 0.4;
        laid(B, p, [sin(a), 0, cos(a)], [0, 1, 0], (K) => { const box = (y, bw, bh, bd, paint) => sheet(K, q(30), q(16), (u, v) => { const b = u * TAU, e = v * PI, k = abs(sin(e)) ** 0.35; return [bw * f(sin(b)) * k, y + bh * f(cos(e)), bd * f(cos(b)) * k]; }, { paint, closed: true }); box(0, w, h, 0.034, HIDE); box(h * 0.6, w + 0.005, h * 0.48, 0.039, STRAP); });
        ball(M, p[0] + sin(a) * 0.042, 0.95 + h * 0.35, p[2] + cos(a) * 0.042, 0.009, few + 1, STEEL);
      }
      // Behind and at his sides, rags over mail to his knees.
      drape(B, q(60), q(30), (u, v) => { const a = lerp(1.5, TAU - 1.5, u), y = lerp(1.0, lerp(1.0, 0.56, torn(u * 1.6, 3, 0.45)), v); return hips(a, y, 0.012 + 0.016 * sin(a * 13) * v); }, RAG, LINER, null, [0, 0.8, 0]);
      yield* pause(slice);
      for (const [i, s] of [[0, 1], [1, -1]]) {
        const T = soft(trunk, "tasset" + i), K = plate(trunk, "tasset" + i), nu = q(80), nv = q(70);
        sheet(K, nu, nv, (u, v) => { const a = lerp(0.42, 1.95, u), y = lerp(1.0, lerp(1.0, 0.56, torn(u, s * 3, 0.3)), v), p = hips(a, y, 0.028 + 0.007 * sin(a * 9 + s) * v + 0.0032 * link(u * nu, v * nv)); return [s * p[0], y, p[2]]; }, { from: [0, 0.8, 0], paint: mail(nu, nv) });
        drape(T, q(56), q(36), (u, v) => { const a = lerp(0.3, 2.0, u), y = lerp(1.0, lerp(1.0, 0.36, torn(u, s * 7, 0.42)), v), p = hips(a, y, 0.01 + 0.014 * sin(a * 11 + s * 2) * v); return [s * p[0], y, p[2]]; }, RAG, LINER, null, [0, 0.8, 0]);
        // Long strips of hide over the mail, each its own length.
        for (let k = 0; k < 4; k++) {
          const a0 = [0.42, 0.72, 1.3, 1.78][k], w = 0.034 + 0.016 * hash(k, i, 3), end = lerp(0.36, 0.52, hash(k, i, 8));
          drape(T, q(12), q(40), (u, v) => { const y = lerp(1.0, lerp(1.0, end, torn(u * 0.5 + k, i + 11, 0.22)), v), p = hips(a0 + (u - 0.5) * w * 2 / 0.35 * (1 - 0.35 * v), y, 0.044 + 0.012 * sin(v * 5 + k) * v + 0.006 * sin(PI * u)); return [s * p[0], y, p[2]]; }, k & 1 ? CLOAK : RAG, LINER, null, [0, 0.8, 0]);
        }
        yield* pause(slice);
      }
      // The cloth down his front: dark red, a plait woven down it in pale thread, over a brown one longer and more torn.
      const C = soft(trunk, "cloth"), hang = (w, end, seed, out) => (u, v) => { const c = u * 2 - 1, y = lerp(1.02, lerp(1.02, end - 0.07 * (1 - abs(c)), torn(u * 0.7, seed, 0.3)), v); return [c * w * (1 + 0.18 * v), y, 0.318 + out + 0.035 * (1.02 - y) + (0.004 + 0.012 * v) * sin(c * 5 + seed + v * 2) - 0.02 * c * c]; };
      drape(C, q(30), q(50), hang(0.115, 0.34, 5, 0), RAG, LINER, null, [0, 0.7, -1]);
      drape(C, q(66), q(110), hang(0.085, 0.42, 12, 0.014), (x, y, z, e, out) => { const n = noise(x * 60, y * 24, z * 60), f = noise(x * 130, y * 130, 3); put(out, 104, 34, 32, 0.5 + 0.45 * n + 0.25 * f); tint(out, 58, 26, 22, 0.55 * ramp(0.5, 0.8, noise(x * 16, y * 11, 8))); if (fine) tint(out, 186, 150, 112, 0.72 * knot(x / 0.125 + 0.5, (y - 0.56) / 0.27, 1.25, 0.07) * (0.65 + 0.4 * f)); tint(out, 140, 96, 66, 0.6 * ramp(0.01, 0.002, e)); }, LINER, null, [0, 0.7, -1]);
      yield* pause(slice);
    }
    // ---- what swings on him ----
    {
      // The ram's skull: a long face on a ring, its horns curled round forward.
      const [, , , ry, rz] = HANGS[0], R = soft(trunk, "ram"), Q = plate(trunk, "ram");
      const FACE = table([[0, 0.012, 0.01], [-0.012, 0.05, 0.035], [-0.045, 0.071, 0.06], [-0.085, 0.076, 0.062], [-0.125, 0.056, 0.055], [-0.175, 0.041, 0.046], [-0.225, 0.037, 0.038], [-0.268, 0.03, 0.028], [-0.285, 0.006, 0.006]]);
      sheet(R, q(74), q(70), (u, v) => {
        const w = u * 2 - 1, a = PI * w * lerp(0.6, 1, w * w), y = -0.285 * v, c = cos(a), x = sin(a) * FACE(y, 1), X = abs(x); let z = c * FACE(y, 2) * (c > 0 ? 1 : 0.6);
        if (c > 0) z += -0.04 * bell(hypot(X - 0.052, (y + 0.088) * 0.9), 0.02) + 0.012 * bell(X - 0.05, 0.02) * bell(y + 0.055, 0.012) - 0.026 * bell(X - 0.013, 0.008) * bell(y + 0.225, 0.028) + 0.006 * bell(x, 0.01) * bell(y + 0.16, 0.05);
        return [x, ry + y - 0.02, rz + 0.03 + z];
      }, { closed: true, from: [0, ry - 0.14, rz + 0.03], paint: (x, y, z, e, out) => { BONE(x, y, z, e, out); const X = abs(x), Y = y - ry + 0.02; if (z < rz + 0.03) return; tint(out, 18, 11, 8, 0.95 * max(ramp(0.024, 0.014, hypot(X - 0.053, (Y + 0.088) * 0.9)), bell(X - 0.013, 0.007) * bell(Y + 0.225, 0.024))); tint(out, 70, 44, 28, 0.7 * ramp(0.0022, 0.0006, abs(x + 0.003 * sin(Y * 160))) * ramp(-0.2, -0.17, Y)); } });
      for (const s of [-1, 1]) rod(R, [[0.045, -0.045, 0.02], [0.1, -0.022, 0.012], [0.158, -0.045, 0.012], [0.178, -0.1, 0.026], [0.15, -0.15, 0.05], [0.108, -0.145, 0.07], [0.098, -0.108, 0.08]].map(([x, y, z]) => [s * x, ry + y, rz + z]), (t) => (0.0265 * (1 - t) ** 0.6 + 0.001) * (1 + 0.1 * abs(sin(t * 36))), near ? 12 : few + 1, q(72), (x, y, z, e, out, u, t) => { put(out, 124, 94, 64, 0.55 + 0.45 * noise(x * 60, y * 60, z * 60)); tint(out, 50, 34, 24, 0.75 * ramp(0.4, 0.05, abs(sin(t * 36)))); });
      laid(Q, [0, ry - 0.008, rz + 0.012], [1, 0, 0.3], [0, 1, 0], (K) => ring(K, 0, 0, 0, 0.022, 0.0055));
      // The small skulls, each on a thong.
      for (const [name, , x, y, z] of HANGS) if (name.startsWith("skull")) {
        const r = name === "skull0" ? 0.052 : 0.044, T = soft(trunk, name), a = x / 0.34, c = [x + sin(a) * 0.02, y - (name === "skull0" ? 0.1 : 0.09), z + 0.02];
        rod(T, [[x, y + 0.006, z], [x, y - 0.03, z + 0.006], [c[0], c[1] + r * 0.9, c[2]]], 0.0055, few, 6, STRAP); laid(T, c, [sin(a), -0.05, 1], [0, 1, 0], skull(r));
        ball(T, c[0], c[1] + r * 0.96, c[2], 0.012, few + 1, STRAP);
      }
      // Three tusks on a ring.
      const [, , tx, ty, tz] = HANGS[2], T = soft(trunk, "tusks"); laid(plate(trunk, "tusks"), [tx, ty - 0.02, tz], [0.4, 0, 1], [0, 1, 0], (K) => ring(K, 0, 0, 0, 0.027, 0.006));
      for (const [dx, long, bend] of [[-0.032, 0.125, -0.016], [0.004, 0.155, 0.012], [0.036, 0.115, 0.02]]) { const y = ty - 0.044; rod(T, [[tx + dx * 0.5, y + 0.008, tz + 0.004], [tx + dx, y - long * 0.35, tz + 0.012], [tx + dx + bend * 0.6, y - long * 0.7, tz + 0.012], [tx + dx + bend * 1.6, y - long, tz + 0.004]], (t) => 0.0135 * (1 - t) ** 0.6 + 0.001, near ? 10 : few, q(22), TUSK); rod(T, [[tx + dx * 0.5, y + 0.012, tz + 0.004], [tx + dx * 0.62, y - 0.008, tz + 0.006], [tx + dx * 0.75, y - 0.022, tz + 0.009]], 0.0145, few + 1, 5, STRAP); }
      yield* pause(slice);
    }
    // ---- the cloak: long panels from under the fur to his calves, in folds, holed and torn to ribbons ----
    for (let i = 0; i < PANELS; i++) {
      const C = soft(trunk, "cloak" + i), nu = q(46), nv = q(76), a0 = WRAP + SPAN * i - 0.1, a1 = WRAP + SPAN * (i + 1) + 0.1, step = (i & 1 ? 0.014 : 0) - 0.004, tear = 4, mid = abs(i - (PANELS - 1) / 2) / 2;
      const hem = (u) => { const g = u * tear + i * 3.7, k = floor(g), w = g - k, d = hash(k, i, 41); return 0.2 + 0.2 * mid + 0.14 * noise(u * 2.2 + i * 5, 3, i) + (0.1 + 0.3 * d) * abs(w * 2 - 1) ** 1.15 + 0.035 * hash(Math.round(u * nu), i, 6); };
      const at = (u, v) => {
        const a = lerp(a0, a1, u), y = lerp(1.44, hem(u), v), t = (1.44 - y) / 1.25, g = step + (0.008 + 0.034 * t) * (sin(a * 12 + 1.5 * sin(t * 3 + 2)) + 0.45 * sin(a * 23 + t * 4)) + 0.014 * (noise(a * 6, y * 7, 3) - 0.5), in0 = ramp(0, 0.16, t);
        return [sin(a) * (0.35 + 0.06 * in0 + 0.09 * t + g), y, cos(a) * (0.27 + 0.055 * in0 + 0.09 * t ** 1.2 + g) - 0.01];
      };
      drape(C, nu, nv, at, (x, y, z, e, out, u, v) => { CLOAK(x, y, z, e, out); const a = lerp(a0, a1, u), t = (1.44 - y) / 1.25, k = 0.72 + 0.5 * ramp(-1, 1, sin(a * 12 + 1.5 * sin(t * 3 + 2)) + 0.45 * sin(a * 23 + t * 4)); out[0] *= k; out[1] *= k; out[2] *= k; tint(out, 112, 66, 42, 0.32 * ramp(0.6, 1, v)); }, LINER, (u, v) => v > 0.4 && v < 0.95 && noise(u * 6 + i * 9, v * 11, 7) > 0.83, [0, 0.9, 0.05]);
      yield* pause(slice);
    }
    // ---- his shoulders' lames: four plates one over another down either arm, notched at their edges ----
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const M = plate(trunk, "pauldron" + i), X = s * J.shoulderX;
      for (let k = 3; k >= 0; k--) {
        const lo = 0.5 + k * 0.34, hi = lo - 0.46;
        sheet(M, q(56), q(18), (u, v) => {
          // Round the shoulder from before to behind, and from its top (`g` 0) down its outside.
          const f = lerp(-1.25, 1.25, u), notch = 0.05 * abs(sin(u * PI * 4.5)) ** 0.6 * (s < 0 ? 1.5 : 0.7), g = lerp(max(0.02, hi), lo + notch, v), r = 0.232 + 0.0042 * (3 - k) + 0.026 * v;
          return [X * 0 + s * (sin(g) * cos(f * 0.92) * r * 1.02 - 0.03), 1.515 + cos(g) * r * 0.98 - 0.045 * f * f, 0.012 + sin(f) * r * lerp(0.72, 1, sin(min(g, 1.5))) * 0.98];
        }, { from: [0, 1.45, 0], paint: s > 0 ? IRON : (x, y, z, e, out) => { IRON(x, y, z, e, out); tint(out, 82, 52, 36, 0.62); tint(out, 150, 128, 106, 0.6 * ramp(0.009, 0.001, e)); }, thick: 0.009, roll: 0.006, dent: 0.005 });
        if (fine) for (let n = 0; n < 6; n++) { const f = lerp(-1.02, 1.02, n / 5), g = lo - 0.06, r = 0.232 + 0.0042 * (3 - k) + 0.036; ball(M, s * (sin(g) * cos(f * 0.92) * r - 0.03), 1.515 + cos(g) * r * 0.96 - 0.045 * f * f, 0.012 + sin(f) * r * lerp(0.72, 1, sin(min(g, 1.5))) * 0.96, 0.0085, few, STEEL); }
      }
      yield* pause(slice);
    }
    // ---- a leg: a bare thigh, a boot of wound hide under a cuff of fur, a plate on the shin; bare toes in a sandal ----
    {
      const T = soft(leg, "thigh"), B = soft(leg, "shin"), M = plate(leg, "shin"), F = soft(leg, "foot"), calf = limbAt(CALF);
      round(T, 96, 76, (a, y) => { const p = limbAt(THIGH)(a, y), c = cos(a); p[2] += (c > 0 ? 0.018 * bell(y - 0.86, 0.12) : 0) * c; const m = 0.008 * bell(sin(a * 1.5 + 0.6), 0.3) * bell(y - 0.72, 0.1); return [p[0] - sin(a) * m, y, p[2] - c * m]; }, 1.12, 0.46, SKIN);
      round(B, 48, 60, (a, y) => { const p = calf(a, y, 0.006 * sin(y * 88 + 2 * sin(a)) + 0.008 * (noise(sin(a) * 4 + 9, y * 22, cos(a) * 4) - 0.5)); if (cos(a) < 0) p[2] -= 0.016 * bell(y - 0.38, 0.1); return p; }, 0.6, 0.06, HIDE);
      for (let i = 0; i < 9; i++) { const y = 0.42 - i * 0.041, r = CALF(y, 1) + 0.004; hoop(B, 0, y, -0.002, r, r + 0.006, 0.026 + 0.01 * hash(i, 2, 2), 0.011, (i & 1 ? 1 : -1) * (0.02 + 0.014 * hash(i, 1, 1)), i * 2.1, i % 3 === 1 ? HIDE : STRAP); }
      cuff(B, 0.515, 0.15, 0.085, 760, 0.05, 1); cuff(B, 0.155, 0.12, 0.03, 200, 0.026, 2);
      // The plate: five-sided, a knot cut in it, strapped on under the knee.
      sheet(M, q(40), q(46), (u, v) => { const c = u * 2 - 1, w = v < 0.55 ? lerp(0.66, 0.74, v / 0.55) : lerp(0.74, 0.1, (v - 0.55) / 0.45), y = lerp(0.462, 0.245, v), a = c * w, r = CALF(y, 1) + 0.036 + 0.012 * (1 - c * c) - 0.003 * knot(u, 1 - v, 1.1, 0.12); return [sin(a) * r, y, cos(a) * r]; }, { from: [0, 0.36, 0], thick: 0.01, roll: 0.005, dent: 0.002, paint: (x, y, z, e, out, u, v) => { IRON(x, y, z, e, out); tint(out, 24, 18, 16, 0.8 * knot(u, 1 - v, 1.1, 0.12)); } });
      if (fine) for (const s of [-1, 1]) for (const y of [0.435, 0.36]) { const a = s * 0.6, r = CALF(y, 1) + 0.046; ball(M, sin(a) * r, y, cos(a) * r, 0.0085, few, STEEL); }
      yield* pause(slice);
      // The foot: broad, five thick toes, a sole under it and straps across.
      const W = (z) => { const t = clamp((z + 0.1) / 0.31, 0, 1); return 0.062 + 0.036 * ramp(0.1, 0.8, t); }, H = (z) => { const t = clamp((z + 0.1) / 0.31, 0, 1); return lerp(0.15, 0.066, ramp(0.25, 0.85, t)); };
      const skinAt = (z, a, g) => { const c = cos(a); return [Math.sign(sin(a)) * abs(sin(a)) ** 0.8 * (W(z) + g), max(0.03, 0.045 + c * (c > 0 ? H(z) - 0.045 + g : 0.016)), z]; };
      sheet(F, q(36), q(40), (u, v) => skinAt(lerp(-0.1, 0.2, v), u * TAU, v === 0 ? -0.04 : v === 1 ? -0.03 : 0), { paint: SKIN, closed: true });
      for (let i = 0; i < 5; i++) { const x = lerp(-0.076, 0.074, i / 4), big = i === 2 ? 1 : 0.92, z = 0.2 - 0.02 * abs(i - 1.6) ** 1.3; rod(F, [[x * 0.9, 0.055, z - 0.05], [x, 0.06, z], [x * 1.04, 0.05, z + 0.042], [x * 1.05, 0.042, z + 0.058]], (t) => 0.0225 * big * sqrt(clamp(min(t + 0.4, (1 - t) * 3.2), 0.05, 1)), near ? 12 : few + 1, q(22), SKIN); if (fine) ball(F, x * 1.05, 0.056, z + 0.05, 0.0115, few + 1, (x, y, z, e, out) => put(out, 96, 82, 58, 0.8)); }
      const sole = (z) => W(z) + 0.022;
      sheet(F, q(44), q(6), (u, v) => { const a = u * TAU, c = cos(a), z = 0.075 + c * 0.2, k = v < 0.02 || v > 0.98 ? 0.92 : 1; return [Math.sign(sin(a)) * min(abs(sin(a)) * 0.2, sole(clamp(z, -0.1, 0.24))) * k, 0.036 * (1 - v) + 0.001, 0.075 + c * 0.2 * k]; }, { paint: HIDE, closed: true });
      sheet(F, q(44), 3, (u, v) => { const a = u * TAU, c = cos(a) * v; return [Math.sign(sin(a)) * min(abs(sin(a)) * 0.2, sole(clamp(0.075 + cos(a) * 0.2, -0.1, 0.24))) * v * 0.96, 0.036, 0.075 + c * 0.192]; }, { paint: STRAP, closed: true, from: [0, 0, 0.07] });
      for (const [z, w, tilt] of [[0.0, 0.034, 0.3], [0.055, 0.03, -0.25], [0.105, 0.028, 0.22], [0.155, 0.026, -0.12]]) sheet(F, q(34), fine ? 5 : 3, (u, v) => { const a = lerp(-1.75, 1.75, u); return skinAt(z + (v - 0.5) * w + tilt * 0.12 * sin(a), a, 0.004 + 0.01 * sin(PI * v) ** 0.5); }, { paint: z === 0.055 ? HIDE : STRAP, from: [0, 0.02, z] });
      for (let i = 0; i < F.verts.length; i += 3) { F.verts[i] *= 1.14; F.verts[i + 2] *= 1.14; }
      yield* pause(slice);
    }
    // ---- an arm, bare to the bracer; the bracer strapped over fur, plated and spiked on its outer side ----
    {
      const U = soft(upper, "upperArm");
      round(U, 96, 80, (a, y) => { const p = limbAt(UPPER)(a, y), c = cos(a); p[2] += c > 0 ? c * 0.022 * bell(y - 1.34, 0.08) : c * 0.018 * bell(y - 1.38, 0.1); return p; }, 1.63, 1.04, SKIN);
      const E = limbAt(FORE);
      for (const [i, s] of [[0, 1], [1, -1]]) {
        const F = soft(fores[i], "forearm" + i), M = plate(fores[i], "forearm" + i);
        round(F, 60, 60, E, 1.2, 0.73, SKIN);
        round(F, 46, 36, (a, y) => E(a, y, 0.014 + 0.005 * bell(y - 1.1, 0.012) + 0.005 * bell(y - 0.82, 0.012)), 1.11, 0.81, HIDE, { thick: 0.01, roll: 0.005 });
        for (let k = 0; k < 6; k++) { const y = 1.07 - k * 0.046, r = FORE(y, 1) + 0.013; hoop(F, 0, y, 0, r, r, 0.026, 0.01, 0.01 * (k & 1 ? 1 : -1), k * 1.9, k & 1 ? HIDE : STRAP, 40); }
        cuff(F, 1.135, 0.122, 0.055, 480, 0.055, 3 + i); cuff(F, 0.805, 0.082, 0.025, 170, 0.032, 5 + i);
        // Three plates down it, one over the next, each with its spikes.
        for (let k = 2; k >= 0; k--) {
          const top = 1.115 - k * 0.095, y0 = (v) => lerp(top, top - 0.115, v);
          sheet(M, q(38), q(20), (u, v) => { const c = u * 2 - 1, y = y0(v) + 0.018 * c * c * (v - 0.2), a = c * 0.95, r = FORE(y, 1) + 0.034 + 0.008 * v; return [s * cos(a) * r, y, sin(a) * r]; }, { from: [0, top - 0.05, 0], paint: IRON, thick: 0.01, roll: 0.005, dent: 0.004 });
          for (const [c, v] of near ? [[-0.62, 0.45], [0, 0.35], [0.62, 0.45]] : [[-0.5, 0.45], [0.5, 0.45]]) {
            const a = c * 0.95, y = y0(v), r = FORE(y, 1) + 0.036, n = [s * cos(a), 0.12, sin(a)]; rod(M, [0, 0.4, 1].map((t) => [n[0] * (r + 0.046 * t), y + n[1] * 0.046 * t, n[2] * (r + 0.046 * t)]), (t) => 0.0145 * (1 - t) ** 0.9 + 0.0008, near ? 8 : few, near ? 7 : 4, STEEL);
          }
        }
        yield* pause(slice);
      }
      // The hand, a fist about what runs along y through (0, 1, 0), its wrist toward +z: heavy knuckled fingers, a thick thumb.
      for (const [name, tight] of [["hand0", 0.62], ["hand1", 1]]) {
        const H = soft(hand, name);
        sheet(H, q(44), q(32), (u, v) => { const a = u * TAU, b = v * PI, k = sin(b) ** 0.6; return [0.012 + sin(a) * k * 0.06, 1 + cos(b) * 0.098, 0.06 + cos(a) * k * 0.054]; }, { paint: SKIN, closed: true });
        rod(H, [[0, 1, 0.05], [0, 1, 0.12], [0, 1, 0.19]], (t) => 0.08 * sqrt(max(0.02, 1 - (t * 1.1 - 0.1) ** 2)), near ? 20 : few + 3, q(20), SKIN);
        for (let i = 0; i < 4; i++) {
          const y = 1.072 - i * 0.047, r = 0.056 * tight, f = [0.94, 1.04, 1, 0.88][i], pts = [[0.03, lerp(1, y, 0.8), 0.078]];
          for (const a of [0.75, 1.55, 2.45, 3.4, 4.3]) pts.push([sin(a) * r * f + 0.014 * (1 - tight), y, cos(a) * r * f]);
          tube(H, pts, [0, 1, 0], (t) => 0.0262 * (1 + 0.16 * abs(cos(t * 4 * PI)) ** 3) * (1 - 0.22 * t), near ? 12 : few + 2, q(40), SKIN);
        }
        rod(H, [[-0.028, 1.03, 0.09], [-0.066 * lerp(1, tight, 0.4), 1.05, 0.05], [-0.07 * lerp(1, tight, 0.4), 1.045, 0.004], [-0.036, 1.035, -0.046 * lerp(1, tight, 0.5)]], (t) => 0.029 * (1 + 0.15 * bell(t - 0.55, 0.12)) * (1 - 0.25 * t), near ? 12 : few + 2, q(26), SKIN);
      }
      yield* pause(slice);
    }
    // ---- the axe, its haft up through his hand (y from 1), its blade's edge toward +z ----
    {
      const W = soft(axe, "axe"), M = plate(axe, "axe"), Y = (d) => 1 + d;
      rod(W, [[0, Y(-0.3), 0], [0, Y(0), 0.004], [0, Y(0.35), -0.004], [0, Y(0.68), 0]], (t) => 0.027 + 0.002 * sin(t * 40), few + 5, q(50), WOOD);
      for (const [a, b] of [[-0.26, -0.13], [-0.1, 0.1], [0.14, 0.24], [0.3, 0.4]]) rod(W, [[0, Y(a), 0], [0, Y((a + b) / 2), 0], [0, Y(b), 0]], (t) => 0.031 + 0.0045 * abs(sin(t * (b - a) * 110)), few + 5, q(110 * (b - a) / 0.2), a === 0.3 ? STRAP : HIDE);
      rod(M, [[0, Y(-0.33), 0], [0, Y(-0.3), 0], [0, Y(-0.265), 0]], (t) => 0.036 + 0.008 * sin(PI * t), few + 5, 6, STEEL);
      // The head's block about the haft, bevelled, a pin through it and rivets on its cheeks; the haft's end stands past it.
      const f = (t) => Math.sign(t) * abs(t) ** 0.22, CY = 0.545;
      sheet(M, q(48), q(30), (u, v) => { const a = u * TAU, e = v * PI, k = abs(sin(e)) ** 0.16; return [0.056 * f(sin(a)) * k, Y(CY) + 0.082 * f(cos(e)), -0.03 + 0.088 * f(cos(a)) * k]; }, { paint: IRON, closed: true, dent: 0.004 });
      for (const y of [0.09, -0.09]) rod(M, [[0, Y(CY + y - 0.012), 0], [0, Y(CY + y), 0], [0, Y(CY + y + 0.012), 0]], 0.041, few + 5, 5, STEEL);
      if (fine) for (const s of [-1, 1]) for (const [y, z] of [[0.052, -0.09], [-0.052, -0.09], [0.052, 0.025], [-0.052, 0.025], [0, -0.032]]) ball(M, s * 0.056, Y(CY + y), z, y ? 0.01 : 0.017, few + 1, STEEL);
      // The blade: a narrow neck out of the block, sweeping up to a point and down to a long beard, its edge bitten.
      const rim = 0.44, at = (w, v) => {
        const hi = CY + lerp(0.05, 0.2, w ** 2.1), lo = CY - lerp(0.055, 0.385, w ** 1.7), y = lerp(hi, lo, v), belly = 0.075 * (1 - (v * 2 - 1) ** 2) - 0.055 * v;
        const bite = w > 0.96 ? 0.03 * ramp(0.52, 0.72, noise(v * 17, 3, 1)) + 0.009 * hash(floor(v * 60), 2, 2) : 0; return [y, lerp(0.045, rim, w) + belly * w - bite];
      };
      const cut = (w, v) => fine ? knot((w - 0.2) / 0.55, (v - 0.12) / 0.72, 1.6, 0.06) : 0;
      for (const s of [-1, 1]) sheet(M, q(74), q(96), (w, v) => {
        const [y, z] = at(w, v), body = lerp(0.036, 0.017, ramp(0, 0.4, w)) * (1 - ramp(0.78, 1, w) * 0.94) * (1 - 0.8 * ramp(0.94, 1, abs(v * 2 - 1))); return [s * (body - 0.0045 * cut(w, v)), Y(y), z];
      }, { from: [-s, Y(0.5), 0.2], dent: 0.0015, paint: (x, y, z, e, out, w, v) => {
        const n = noise(y * 30, z * 30, 4), g = noise(y * 110, z * 26, 7), k = cut(w, v), edge = ramp(0.77, 0.83, w); put(out, 104, 100, 98, 0.5 + 0.42 * n + 0.28 * g); tint(out, 24, 20, 19, 0.85 * k); tint(out, 176, 170, 162, edge * (0.4 + 0.5 * g)); tint(out, 98, 64, 46, 0.34 * ramp(0.52, 0.78, noise(y * 13 + 7, z * 13, 2)) * (1 - 0.45 * edge)); tint(out, 84, 30, 22, 0.2 * edge * ramp(0.62, 0.72, noise(y * 24 + 3, z * 24, 9)));
      } });
      yield* pause(slice);
    }
    // The lames are shaded where they stand on him, an arm's breadth out from their joint.
    const stand = (on) => { for (const [i, s] of [[0, 1], [1, -1]]) for (const M of Object.values(trunk["pauldron" + i])) for (let o = 0; o < M.verts.length; o += 3) M.verts[o] += on * s * J.shoulderX; };
    stand(1);
    // His hide's glow is no fire: it lights nothing about it, and his folds are shaded for all of it.
    for (const set of [trunk, leg, upper, ...fores, hand]) for (const part of Object.values(set)) if (part.soft) part.soft.heat.fill(0);
    for (const set of [trunk, leg, upper, ...fores, hand, axe]) yield* shade(set, slice);
    stand(-1);
    // A glint of his eyes in the dark of the helm.
    for (const s of [-1, 1]) ball(trunk.head.soft, s * EYE.x, EYE.y, 0.17, 0.0105, near ? 12 : 6, (x, y, z, e, out) => { const k = hypot(x - s * EYE.x, y - EYE.y); put(out, 118, 86, 46, 1); tint(out, 16, 10, 8, ramp(0.0052, 0.0036, k)); });
    const out = finish({ ...trunk, ...leg, ...upper, ...fores[0], ...fores[1], ...hand, ...axe }, JOINTS, { axe: 0.14, head: 0.14, pelvis: 0.1 }, 0.12);
    for (const part of Object.values(out)) for (const g of Object.values(part)) for (let i = 0; i < g.verts.length; i++) g.verts[i] *= S;
    return yield* pack(out, slice);
  };
  // His three levels.
  const mesh = [0, 1, 2].map((level) => cachedSteps(buildSteps(level)));

  // ---------- his poses ----------
  // What a pose says: where his right hand is (`G`), the haft's way to its head (`D`) and its blade's (`E`); where his
  // left fist is (`H`) and the way the row of its knuckles runs, thumb first (`F`); then as keep-spiked.js `CH`.
  const CH = { G: 0, D: 3, E: 6, H: 9, F: 12, sink: 15, push: 16, lean: 17, turn: 18, nod: 19, wide: 20 }, N = 21;
  const P = (...v) => Float64Array.from(v);
  // As he stands in the picture: the axe hung at his right, its head low before him, his left fist at his side.
  const REST = P(-0.63, 0.9, 0.2, 0.3, -0.6, 0.72, -0.72, -0.62, -0.2, 0.67, 0.88, 0.1, -0.2, -0.1, 1, -0.065, 0, 0.0, -0.06, 0.02, 0.045);
  const READY = P(-0.62, 1.16, 0.36, -0.1, 0.82, 0.42, 0.1, -0.42, 0.9, 0.6, 1.08, 0.4, -0.45, 0.5, 0.74, 0.01, 0, 0.13, -0.1, -0.06, 0.07);
  // The Draugr's chain (keep-draugr.js `CUTS`), kept clear of his belly: the slash, the sweep back and the slam.
  const DRAWN = P(-0.62, 1.68, -0.06, -0.25, 0.72, -0.64, -0.2, 0.66, 0.7, 0.52, 1.14, 0.46, -0.5, 0.5, 0.7, 0.04, -0.05, -0.08, -0.6, 0.05, 0.07);
  const ACROSS = P(-0.12, 1.2, 0.72, 0.25, -0.12, 0.96, 0.75, -0.62, -0.2, 0.72, 1.12, 0.0, -0.1, 0.2, 1, 0.12, 0.08, 0.3, 0.36, -0.2, 0.09);
  const THROUGH = P(0.16, 1.1, 0.68, 0.86, -0.2, 0.46, 0.45, -0.1, -0.9, 0.7, 1.1, -0.26, 0, 0.1, 1, 0.12, 0.06, 0.24, 0.8, -0.15, 0.09);
  const LOW = P(0.16, 1.12, 0.68, 0.92, -0.04, 0.36, -0.3, 0, 0.95, 0.7, 1.1, -0.26, 0, 0.1, 1, 0.1, 0, 0.18, 0.84, -0.1, 0.09);
  const FRONT = P(-0.2, 1.12, 0.74, 0.0, -0.04, 1, -1, 0, 0, 0.72, 1.12, 0.06, -0.1, 0.2, 1, 0.12, 0.05, 0.22, 0, -0.15, 0.09);
  const WIDE = P(-0.8, 1.14, 0.26, -0.95, 0.04, 0.3, -0.3, 0, -0.95, 0.56, 1.1, 0.42, -0.4, 0.4, 0.8, 0.1, 0.02, 0.15, -0.6, -0.1, 0.09);
  const RAISED = P(-0.4, 2.04, 0.02, 0.16, -0.12, -0.96, 0, 0.99, -0.12, 0.56, 1.24, 0.42, -0.5, 0.6, 0.6, -0.02, -0.04, -0.16, -0.12, 0.12, 0.09);
  const OVER = P(-0.36, 1.94, 0.44, 0, 0.8, 0.6, 0, -0.6, 0.8, 0.62, 1.14, 0.3, -0.3, 0.4, 0.85, 0.02, 0.04, 0.12, 0, -0.05, 0.11);
  const DOWN = P(-0.24, 0.92, 0.84, -0.06, -0.52, 0.85, 0, -0.85, -0.52, 0.7, 0.96, 0.34, -0.1, 0.1, 1, 0.2, 0.05, 0.52, 0.12, -0.4, 0.15);
  // The chain, on the Spiked Skeleton's times (keep-spiked.js `CUTS`), which the blows land by.
  const CUTS = [
    [[0.3, DRAWN], [0.48, ACROSS], [0.68, THROUGH], [1, LOW]],
    [[0.24, LOW], [0.48, FRONT], [0.7, WIDE], [1, READY]],
    [[0.2, RAISED], [0.31, RAISED], [0.37, OVER], [0.416, DOWN], [0.72, DOWN], [1, READY]]
  ];
  const TMP = new Float64Array(N), A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], E = [0, 0, 0], V = [0, 0, 0], QA = quat.create(), QB = quat.create();
  const mix = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; };
  // Where (x, y, z) of `node`'s own is, its place being `at`, into `out`.
  const off = (out, node, at, x, y, z) => { quat.rotateVec(V, node.quaternion, x, y, z); out[0] = at[0] + V[0]; out[1] = at[1] + V[1]; out[2] = at[2] + V[2]; };

  // ---------- what swings ----------
  // Gravity in his own units, how fast a swing dies down (1/s), how much of the pivot's way it feels, how far one goes
  // (its sine), a jump of the pivot too far to be a move (units/s: he was put somewhere), and the kick a blow landed or
  // taken gives (units/s).
  const SWAY = { g: 9.8 * 2.2 / S, damp: 3.6, feel: 0.6, most: 0.8, jump: 40, kick: 0.5 };
  // One weight `H` (`HANGS`) hung at (px, py, pz) of his own, `long` a string: it keeps its way in the world as he turns
  // and goes, drawn back under its pivot, and never in through him past `back`.
  const hang = (H, k, dt, px, pz, turn) => {
    const s = sin(k.yaw), c = cos(k.yaw), size = k.S.big || 1, X = k.x / (S * size) + px * c + pz * s, Z = k.z / (S * size) - px * s + pz * c;
    if (H.fresh || dt <= 0 || hypot(X - H.x, Z - H.z) > SWAY.jump * dt) { if (dt > 0 || H.fresh) { H.x = X; H.z = Z; H.dx = H.dz = H.vx = H.vz = 0; H.fresh = dt <= 0; } }
    else {
      const n = min(12, Math.ceil(dt * 120)), h = min(dt, 0.1) / n, hx = (X - H.x) / dt * SWAY.feel, hz = (Z - H.z) / dt * SWAY.feel, pull = SWAY.g / H.long, most = SWAY.most * H.long, a = k.yaw + turn, fx = sin(a), fz = cos(a);
      H.x = X; H.z = Z;
      for (let i = 0; i < n; i++) {
        H.vx += (-pull * H.dx - SWAY.damp * (H.vx - hx)) * h; H.vz += (-pull * H.dz - SWAY.damp * (H.vz - hz)) * h;
        H.dx += (H.vx - hx) * h; H.dz += (H.vz - hz) * h;
        const d = hypot(H.dx, H.dz);
        if (d > most) { const e = most / d; H.dx *= e; H.dz *= e; H.vx = hx + (H.vx - hx) * 0.6; H.vz = hz + (H.vz - hz) * 0.6; }
        // Against him it knocks and comes away.
        const f = H.dx * fx + H.dz * fz;
        if (f < -H.back) { const o = -H.back - f, v = (H.vx - hx) * fx + (H.vz - hz) * fz; H.dx += fx * o; H.dz += fz * o; if (v < 0) { H.vx -= fx * v * 1.35; H.vz -= fz * v * 1.35; } }
      }
    }
    const a = k.yaw + turn, fs = sin(a), fc = cos(a), ox = H.dx * fc - H.dz * fs, oz = H.dx * fs + H.dz * fc;
    quat.fromEuler(H.n.quaternion, -asin(clamp(oz / H.long, -0.95, 0.95)), turn, asin(clamp(ox / H.long, -0.95, 0.95)));
  };

  // Past these many metres from the eye he is in the middling level, then the far; back again `KEEP` of the way nearer.
  const FAR = [26, 70], KEEP = 0.88;
  /** Puts `k` in the level that being `d` metres from the eye asks for, for one of the full size. */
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
    const pair = (name) => [part(name), part(name)], two = (name) => [part(name + 0), part(name + 1)], cloaks = [];
    for (let i = 0; i < PANELS; i++) cloaks.push(part("cloak" + i));
    k.spiked = { now: Float64Array.from(REST), from: Float64Array.from(REST), swing: -1, cut: 0, amp: 0, look: 0, sway: 0, fly: 0, step: 0, level: 2, reel: 0, arms: 0, bob: 0, bobV: 0, wears, cloaks,
      pelvis: part("pelvis"), cloth: part("cloth"), chest: part("chest"), belly: part("belly"), head: part("head"), axe: part("axe"), tasset: two("tasset"), pauldron: two("pauldron"),
      upperArm: pair("upperArm"), forearm: two("forearm"), hand: two("hand"), thigh: pair("thigh"), shin: pair("shin"), foot: pair("foot"),
      hangs: HANGS.map(([name, on, x, y, z, long, back]) => ({ n: part(name), low: on === "pelvis", at: [x, y - JOINTS[on][1], z], long, back, x: 0, z: 0, dx: 0, dz: 0, vx: 0, vz: 0, fresh: true })) };
    k.body = k.spiked.chest; k.head = k.spiked.head;
    pose(k, 0, 0, false, 0);
  };
  /** His pose this frame, as keep-spiked.js `pose`. */
  const pose = (k, dt, elapsed, hunting, look, reel = 0) => {
    const R = k.spiked, Q = R.now, run = clamp((k.v - k.S.walk) / (k.S.run - k.S.walk), 0, 1);
    R.amp += (min(1, k.v / 1.6) - R.amp) * min(1, dt * 8);
    // A blow of his landing, or one taken, shakes all that hangs on him.
    let jolt = reel > 0 && R.reel <= 0 ? 1 : 0; R.reel = reel;
    if (k.swing >= 0) {
      if (R.swing < 0 || R.cut !== k.cut || k.swing < R.swing) { R.from.set(Q); R.cut = k.cut; }
      const keys = CUTS[k.cut], w = min(1, k.swing);
      if (k.cut === 2 && R.swing < 0.416 && k.swing >= 0.416) jolt = 1.6;
      let a = R.from, t0 = 0, i = 0;
      while (i < keys.length - 1 && w > keys[i][0]) { t0 = keys[i][0]; a = keys[i][1]; i++; }
      mix(Q, a, keys[i][1], smooth(clamp((w - t0) / (keys[i][0] - t0), 0, 1)));
    } else {
      mix(TMP, Q, hunting || R.amp > 0.6 && run > 0.3 ? READY : REST, min(1, dt * 5));
      Q.set(TMP);
    }
    R.swing = k.swing;
    const sn = sin(k.phase), cs = cos(k.phase), amp = R.amp, breath = sin(elapsed * 1.5), idle = 1 - amp;
    // How much of a run it is, how far through a step, and which way his arms and shoulders go: 1 the right arm full
    // forward, with the left leg.
    const w = smooth(run) * amp, s = ((k.phase / PI) % 1 + 1) % 1, on = RUN.bears * 2, pump = cos(k.phase + RUN.lead);
    // He rolls from foot to foot at a walk, heavier than a Draugr; at a run he sinks on a foot and springs off it.
    const hx = -cs * 0.045 * amp * (1 - 0.6 * w) + sin(elapsed * 0.6) * 0.008 * idle, hz = Q[CH.push];
    const hy = J.hip - 0.05 - Q[CH.sink] - 0.035 * amp + breath * 0.004 + abs(cs) * 0.04 * amp * (1 - w) + (0.015 + (s < on ? -RUN.dip * sin(PI * s / on) : RUN.leap * sin(PI * (s - on) / (1 - on)))) * w;
    const lean = Q[CH.lean] + run * 0.2 + breath * 0.01 * idle - reel * 0.3, turn = Q[CH.turn] * (1 - 0.8 * R.arms) - sn * 0.12 * amp * (1 - w) + pump * 0.3 * w, roll = cs * 0.06 * amp;
    A[0] = hx; A[1] = hy; A[2] = hz;
    place(R.pelvis, A); quat.fromEuler(R.pelvis.quaternion, lean * 0.4, sn * 0.1 * amp * (1 - w) + turn * 0.35 - pump * 0.24 * w, -roll * 0.7);
    quat.fromEuler(R.chest.quaternion, lean, turn, roll);
    off(C, R.pelvis, A, 0, J.waist, 0); place(R.chest, C);
    // The belly rides the chest, and bobs a moment behind it: down as a foot lands, and as he does.
    off(B, R.chest, C, 0, GUT.y - JOINTS.chest[1] + R.bob, GUT.z + 0.004 * breath);
    place(R.belly, B); quat.fromEuler(R.belly.quaternion, lean * 0.85 - R.bob * 1.6, turn * 0.9, roll * 0.4);
    off(B, R.chest, C, 0, J.neck, J.neckZ); place(R.head, B);
    const want = hunting ? clamp(look, -1, 1) : sin(elapsed * 0.37) * 0.3 * idle;
    R.look += (want - R.look) * min(1, dt * 4);
    quat.fromEuler(R.head.quaternion, lean * 0.7 + Q[CH.nod] + (hunting ? 0.06 : 0) + sin(elapsed * 0.9) * 0.02, turn * 0.35 + R.look * 0.8, 0);
    R.fly += ((0.08 * amp + 0.22 * run) - R.fly) * min(1, dt * 3);
    for (let i = 0; i < PANELS; i++) {
      const o = JOINTS["cloak" + i], side = (i - (PANELS - 1) / 2) / ((PANELS - 1) / 2), stir = sin(elapsed * 1.3 + i * 0.9) * 0.018 + sin(k.phase * 2 - 0.8 - i * 0.6) * 0.045 * amp;
      off(B, R.chest, C, o[0], o[1] - JOINTS.chest[1], o[2]); place(R.cloaks[i], B);
      quat.fromEuler(R.cloaks[i].quaternion, max(0, lean) * 0.8 + R.fly + stir, turn * 0.75, side * -(0.02 + 0.09 * R.fly + 0.03 * sin(elapsed * 1.1 + i)) + roll * 0.5);
    }
    const bob = hy - (J.hip - 0.05 - Q[CH.sink]);
    // His arms swing with a run but while he strikes.
    R.arms += ((k.swing < 0 ? w : 0) - R.arms) * min(1, dt * 11);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, g = i ? CH.G : CH.H, drift = i ? -sn : sn;
      off(B, R.chest, C, m * J.shoulderX, J.shoulderY, 0);
      E[0] = Q[g] + hx * 0.6; E[1] = Q[g + 1] + bob * 0.8; E[2] = Q[g + 2] + drift * (i ? 0.03 + 0.03 * run : 0.1 + 0.08 * run) * amp;
      let up = 0, fw = 0;
      if (R.arms > 0.001) {
        const b = runArm(E, B, m, i ? pump : -pump, i ? RUN.less : 1, R.arms, J.upper, J.fore);
        up = -cos(b); fw = sin(b);
      }
      const d = hypot(E[0] - B[0], E[1] - B[1], E[2] - B[2]), most = J.upper + J.fore - 0.01;
      if (d > most) { const e = most / d; for (let c = 0; c < 3; c++) E[c] = B[c] + (E[c] - B[c]) * e; }
      limb(R.upperArm[i], R.forearm[i], J.upper, J.fore, B, E, m * 0.6, -0.4, -0.6, m * -0.15, 0.35, 1);
      const elbow = R.forearm[i].position, wx = elbow.x / S - E[0], wy = elbow.y / S - E[1], wz = elbow.z / S - E[2];
      place(R.hand[i], E);
      // Running, the axe stands square to his forearm, its edge forward and its head out past his horn.
      const g3 = i ? CH.D : CH.F, x = lerp(Q[g3], i ? -0.34 : 0.1, R.arms), y = lerp(Q[g3 + 1], fw, R.arms), z = lerp(Q[g3 + 2], -up, R.arms);
      if (i) { place(R.axe, E); frame(R.axe.quaternion, x, y, z, lerp(Q[6], 0, R.arms), lerp(Q[7], up, R.arms), lerp(Q[8], fw, R.arms)); }
      frame(R.hand[i].quaternion, x, y, z, wx, wy, wz);
      // The lames ride the chest, lifted part way with the arm.
      place(R.pauldron[i], B); quat.copy(QA, R.chest.quaternion); quat.copy(QB, R.upperArm[i].quaternion);
      const near = QA[0] * QB[0] + QA[1] * QB[1] + QA[2] * QB[2] + QA[3] * QB[3] < 0 ? -1 : 1, q = R.pauldron[i].quaternion;
      for (let c = 0; c < 4; c++) q[c] = QA[c] * 0.7 + QB[c] * 0.3 * near;
      quat.normalize(q);
    }
    const down = legs(R, k.phase, amp, run, Q[CH.wide], hx, hy, hz, J.hipX);
    A[0] = hx; A[1] = hy; A[2] = hz;
    if (w > 0.001) bound(R, k.phase, w, hx, hy, hz, J.hipX, 0.24);
    // The flaps lie on his thighs and are lifted by them; the cloth between hangs, and goes forward with the further.
    let most = 0;
    A[0] = hx; A[1] = hy; A[2] = hz;
    for (let i = 0; i < 2; i++) {
      const o = JOINTS["tasset" + i], a = R.thigh[i].position, b = R.shin[i].position, fore = Math.atan2(b.z - a.z, max(0.1, a.y - b.y)), up = max(0, fore - 0.42);
      most = max(most, up);
      off(B, R.pelvis, A, o[0], o[1] - 0.9, o[2]); place(R.tasset[i], B);
      quat.fromEuler(R.tasset[i].quaternion, -up * 0.85 + min(0, fore) * -0.25, turn * 0.35, (i ? -1 : 1) * 0.05);
    }
    R.sway += ((sn * 0.1 * amp - most * 0.55) - R.sway) * min(1, dt * 9);
    off(B, R.pelvis, A, 0, 0.1, 0.3); place(R.cloth, B); quat.fromEuler(R.cloth.quaternion, min(-0.02, R.sway), turn * 0.35, sin(elapsed * 1.1) * 0.02);
    // The belly's bob, on a spring; then whatever swings.
    if (down) R.bobV -= 0.2 + 0.2 * run;
    R.bobV -= 0.55 * jolt;
    for (let t = min(dt, 0.1); t > 0; t -= 1 / 120) { const h = min(t, 1 / 120); R.bobV += (-420 * R.bob - 13 * R.bobV) * h; R.bob = clamp(R.bob + R.bobV * h, -0.03, 0.022); }
    for (let i = 0; i < R.hangs.length; i++) {
      const H = R.hangs[i], n = H.low ? R.pelvis : R.chest;
      off(B, n, H.low ? A : C, H.at[0], H.at[1], H.at[2]); place(H.n, B);
      if (jolt) { const a = k.yaw + (i - 2) * 0.7; H.vx += sin(a) * SWAY.kick * jolt; H.vz += cos(a) * SWAY.kick * jolt; }
      hang(H, k, dt, B[0], B[2], H.low ? turn * 0.35 : turn);
    }
    return down;
  };
  BL.keepOgre = { mesh, rig, pose, detail, DIMS, STRIDE, BOUND };
})();
