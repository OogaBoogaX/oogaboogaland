// The Draugr, in the caves beneath Cold Storj (keep-beneath-foes.js), from the
// maintainer's reference picture: a dead Northman, bare ribs in a torn vest under a
// black fur mantle and a cloak in ribbons, a horned iron helm banded in brass, a white plank shield with a bronze bolt
// on his left arm and a bearded, knotworked axe in his right hand, and a cold blue light in his eyes. He is drawn at
// the Large Spiked Skeleton's size and stands at half of it (scene-keep.js `DRAUGR.big`), fights by his rules
// (keep-foes-sim.js `draugr`), and answers to the same calls (keep-spiked.js
// `mesh`, `rig`, `pose`, `pieces`, `DIMS`). Close on whoever he hunts he gapes (`k.scare`): his jaw drops and his eyes
// flare.
//
// He is sculpted smooth with keep-sculpt.js, in the Spiked Skeleton's units (half his height), each part about its own
// joint, and scaled to metres at the end. `mesh[level]` is his parts at three levels, near, middling and far; every
// Draugr shares them, and `detail` puts one in the level his distance from the eye asks for. The fur is tufts laid over
// a hide. The cloak is long panels hinged under the fur and the loincloth one at the belt, so all of them can share the
// cloth too: it swings and is never worked out again. His hands are parts of their own, closed about the axe's haft and
// the shield's grip whichever way the arm comes to them. Nothing here allocates after `rig`.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild, removeChild } = BL.scene, { cachedSteps } = BL.models, { quat } = BL.math;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, PI, TAU, clamp, lerp, ramp, bell, wrap, pause, hash, noise, put, forged, cloth, mold, sheet, rod, ball, shade, finish, pack } = BL.keepSculpt;
  const { limb, frame, place, legs, bound, runArm, RUN, BOUND, J: BONES, DIMS: GIANT, STRIDE } = BL.keepSpiked, S = GIANT.height / 2, smooth = (t) => t * t * (3 - 2 * t);
  // His joints, as the Spiked Skeleton's (keep-spiked.js `J`) but narrower: he is a man's bones, not a brute's.
  const J = { ...BONES, hipX: 0.125, shoulderX: 0.285, shoulderY: 0.47, neck: 0.585, neckZ: 0.02 };
  const DIMS = { hip: J.hip * S, neck: (J.waist + J.neck) * S, height: GIANT.height };
  // How far his jaw drops as he gapes (`k.scare` 0 to 1, scene-keep.js), rad, and the flare of light at each eye.
  const GAPE = 0.62, FLARE = 0.17;

  // ---------- his paints ----------
  const tint = (out, r, g, b, k) => { out[0] = lerp(out[0], r, k); out[1] = lerp(out[1], g, k); out[2] = lerp(out[2], b, k); };
  // Old bone: yellowed, pitted, brown in its cracks and hollows.
  const BONE = (x, y, z, e, out) => {
    const n = noise(x * 26, y * 20, z * 26), f = noise(x * 95, y * 70, z * 95), stain = ramp(0.5, 0.82, noise(x * 13 + 9, y * 11, z * 13) * 0.6 + f * 0.4), crack = ramp(0.045, 0.01, abs(noise(x * 34 + 2 * n, y * 16, z * 34 + 5) - 0.5)) * ramp(0.4, 0.7, noise(x * 9, y * 9 + 30, z * 9));
    put(out, 216, 194, 156, 0.72 + 0.3 * n + 0.14 * f); tint(out, 100, 72, 46, 0.78 * stain); tint(out, 46, 32, 22, 0.8 * crack);
  };
  const IRON = forged(0, 0, 0.95);
  // Brass long in the ground: beaten, brown in its hollows, bright where it is rubbed.
  const BRASS = (x, y, z, e, out) => { const n = noise(x * 44, y * 44, z * 44), f = noise(x * 120, y * 120, z * 120), r = ramp(0.45, 0.75, noise(x * 17 + 4, y * 17, z * 17)); put(out, 150, 112, 66, 0.36 + 0.5 * n + 0.4 * f); tint(out, 66, 43, 28, 0.8 * r); };
  const HIDE = (x, y, z, e, out) => { const n = noise(x * 36, y * 36, z * 36), f = noise(x * 120, y * 40, z * 120); put(out, 74, 54, 41, 0.42 + 0.5 * n + 0.35 * f); const w = ramp(0.007, 0.001, e) * 0.55; tint(out, 128, 100, 74, w); };
  const STRAP = (x, y, z, e, out) => { const n = noise(x * 60, y * 60, z * 60); put(out, 106, 80, 58, 0.42 + 0.6 * n); };
  const DARK = (x, y, z, e, out) => put(out, 26, 21, 19, 0.7 + 0.6 * noise(x * 30, y * 30, z * 30));
  // The cloak's black-brown wool, matted and muddied, frayed paler along a torn edge.
  const wool = (r, g, b) => { const C = cloth(r, g, b); return (x, y, z, e, out) => { C(x, y, z, e, out); const mud = ramp(0.52, 0.8, noise(x * 15 + 3, y * 9, z * 15) * 0.6 + 0.4 * noise(x * 70, y * 50, z * 70)); tint(out, 82, 62, 46, 0.3 * mud); tint(out, 104, 84, 66, 0.5 * ramp(0.014, 0.002, e)); }; };
  const CLOAK = wool(37, 34, 34), LINER = wool(24, 20, 19), VEST = wool(54, 40, 32), RAG = wool(50, 40, 34);
  const WOOD = (x, y, z, e, out) => { const g = noise(x * 90, y * 7, z * 90), n = noise(x * 20, y * 5, z * 20); put(out, 112, 78, 50, 0.4 + 0.5 * g + 0.35 * n); };

  // ---------- his shapes ----------
  // The skull under the helm, `a` round from his face and `y` up; its face is let in by where on it (x, y) is.
  const SOCKET = { x: 0.04, y: 1.806 };
  const pit = (x, y) => { const h = (abs(x) - SOCKET.x) / 0.0275, v = (y - SOCKET.y - 0.12 * (0.04 - abs(x))) / 0.0245; return ramp(1.22, 0.62, sqrt(h * h + v * v)); };
  const nose = (x, y) => ramp(1.2, 0.55, hypot(x / (0.006 + 0.42 * clamp(1.782 - y, 0, 0.03)), (y - 1.764) / 0.02));
  const skull = (a, y) => {
    const up = clamp((y - 1.83) / 0.125, 0, 1), down = ramp(1.8, 1.7, y), c = cos(a), front = c > 0;
    const round = sqrt(max(0, 1 - up * up)), rx = (0.098 - 0.036 * down) * round, rz = (front ? 0.106 - 0.012 * down : 0.118 - 0.075 * down) * round, x = sin(a) * rx;
    let g = 0;
    if (front) g = -0.046 * pit(x, y) - 0.03 * nose(x, y) + 0.013 * bell(y - 1.838, 0.012) * bell(x, 0.075) + 0.018 * bell(abs(x) - 0.07, 0.02) * bell(y - 1.774, 0.015) - 0.022 * bell(abs(x) - 0.062, 0.017) * bell(y - 1.735, 0.02) + 0.012 * bell(x, 0.012) * bell(y - 1.797, 0.014) + 0.007 * bell(x, 0.04) * bell(y - 1.727, 0.014);
    return [x + sin(a) * g * 0.5, y, 0.012 + c * rz + (front ? g : 0)];
  };
  const HELM = { rim: 1.848, top: 2.0 };
  const helm = (a, y, grow = 0) => { const k = clamp((y - HELM.rim) / (HELM.top - HELM.rim), 0, 1), p = sqrt(max(0, 1 - k ** 2.3)), c = cos(a); return [sin(a) * (0.115 * p + grow), y + grow * k, 0.01 + c * ((c > 0 ? 0.128 : 0.132) * p + grow)]; };
  // His trunk at a height: the cage of his ribs.
  const cage = (a, y, grow = 0) => { const t = clamp((y - 1.14) / 0.38, 0, 1), k = 0.72 + 0.28 * sin(PI * clamp(0.18 + t * 0.62, 0, 1)) - 0.36 * ramp(0.72, 1, t); return [sin(a) * (0.182 * k + grow), y, cos(a) * ((cos(a) > 0 ? 0.128 : 0.112) * k + grow)]; };
  const hips = (a, y, grow = 0) => { const t = clamp((0.99 - y) / 0.35, 0, 1); return [sin(a) * (0.15 + 0.075 * t + grow), y, cos(a) * (0.112 + 0.06 * t + grow)]; };
  // The mantle: from his neck (`t` 0) over his shoulders to its edge (1), open down his front, drawn to a point behind.
  const OPEN = 0.42;
  const mantle = (a, t, grow = 0) => {
    const w = abs(wrap(a)), side = sin(a) ** 2, back = ramp(1.7, PI, w), out = t ** 0.82;
    const edge = 1.335 - 0.05 * ramp(0.9, OPEN, w) - 0.15 * back ** 2 + 0.02 * sin(a * 7);
    const y = lerp(1.61 + 0.035 * back, edge, t ** lerp(1.25, 2.1, side)) + 0.035 * side * sin(PI * t);
    return [sin(a) * (lerp(0.098, 0.4, out) + grow), y + grow * (1 - t), -0.012 + cos(a) * (lerp(0.1, w < PI / 2 ? 0.19 : 0.235, out) + grow)];
  };
  // The bolt on his shield and his brooches: its left and right edges at a height, both down from its point to its foot.
  const BOLT = { left: [[0.7, 0.69], [-0.21, -0.06], [0.09, -0.1], [-0.36, -0.69]], right: [[0.7, 0.69], [0.27, 0.24], [0.8, 0.2], [-0.36, -0.69]] };
  const edgeAt = (E, y) => { for (let i = 0; i < 3; i++) if (y >= E[i + 1][1]) return lerp(E[i + 1][0], E[i][0], (y - E[i + 1][1]) / (E[i][1] - E[i + 1][1])); return E[3][0]; };
  const bolt = (M, nu, nv, x, y, z, r, tall, paint) => sheet(M, nu, nv, (u, v) => {
    const h = lerp(0.69, -0.69, v), a = edgeAt(BOLT.left, h), b = edgeAt(BOLT.right, h), over = min(1, min(u, 1 - u) * (b - a) / 0.11, min(v, 1 - v) * 14);
    return [x + lerp(a, b, u) * r * 0.82, y + h * r, z + tall * over];
  }, { paint, from: [x, y, z - 1] });

  // ---------- the figure ----------
  const JOINTS = { pelvis: [0, 0.9, 0], chest: [0, 0.98, 0], head: [0, 1.6, J.neckZ], jaw: [0, 1.76, 0.022], cloth: [0, 0.93, 0.13],
    thigh: [0, 1.01, 0], shin: [0, 0.55, 0], foot: [0, 0.1, 0], upperArm: [0, 1.45, 0], forearm: [0, 1.09, 0], hand: [0, 1, 0], axe: [0, 1, 0], shield: [0, 1, 0] };
  // The cloak's panels, from his left side round his back to his right, and where each hangs from.
  const PANELS = 5, WRAP = 1.72, SPAN = (TAU - WRAP * 2) / PANELS;
  for (let i = 0; i < PANELS; i++) { const a = WRAP + SPAN * (i + 0.5); JOINTS["cloak" + i] = [sin(a) * 0.27, 1.45, cos(a) * 0.15 - 0.01]; }
  // How fine each level is: its grids, its tufts, and what small work it keeps.
  const LEVELS = [{ grid: 0.62, tufts: 0.9, few: 7 }, { grid: 0.31, tufts: 0.26, few: 4 }, { grid: 0.15, tufts: 0.07, few: 3 }];

  const buildSteps = (level) => function* (slice = null) {
    const { grid, tufts, few } = LEVELS[level], q = (n) => max(3, Math.round(n * grid)), near = level === 0, fine = level < 2;
    // Each of these is shaded on its own: his trunk, a leg, an arm, the axe and the shield.
    const trunk = {}, leg = {}, arm = {}, axe = {}, shield = {};
    const plate = (set, name) => (set[name] || (set[name] = {})).plate || (set[name].plate = mold()), soft = (set, name) => (set[name] || (set[name] = {})).soft || (set[name].soft = mold());
    // A bone through `pts`, `r` thick, knuckled by `k0` and `k1` of that at its ends.
    const bone = (M, pts, r, k0, k1, rings = 22, paint = BONE) => rod(M, pts, (t) => r * (1 + k0 * bell(t - 0.03, 0.085) + k1 * bell(t - 0.97, 0.085)) * sqrt(clamp(min(t, 1 - t) / 0.035, 0.05, 1)), few + (near ? 3 : 0), q(rings), paint);
    // A rod as keep-sculpt.js's, for one that bends right round in a plane: `side` is the way square to the plane.
    const tube = (M, pts, side, r, seg, rings, paint) => {
      const n = pts.length - 1, at = (t, k) => { const g = clamp(t, 0, 1) * n, i = min(n - 1, floor(g)), w = g - i, a = pts[max(0, i - 1)][k], b = pts[i][k], c = pts[i + 1][k], d = pts[min(n, i + 2)][k]; return 0.5 * (2 * b + (c - a) * w + (2 * a - 5 * b + 4 * c - d) * w * w + (3 * b - a - 3 * c + d) * w * w * w); };
      sheet(M, seg, rings, (u, v) => {
        const e = 0.004, dx = at(v + e, 0) - at(v - e, 0), dy = at(v + e, 1) - at(v - e, 1), dz = at(v + e, 2) - at(v - e, 2);
        let x = dy * side[2] - dz * side[1], y = dz * side[0] - dx * side[2], z = dx * side[1] - dy * side[0]; const l = hypot(x, y, z) || 1, R = r(v) * (v === 0 || v === 1 ? 0.02 : 1), c = cos(u * TAU) * R / l, s = sin(u * TAU) * R; x *= c; y *= c; z *= c;
        return [at(v, 0) + x + side[0] * s, at(v, 1) + y + side[1] * s, at(v, 2) + z + side[2] * s];
      }, { paint, closed: true });
    };
    // A band round (x, z), `h` deep and proud by `t`, slanted by `tilt` about its height `y`.
    const hoop = (M, x, y, z, rx, rz, h, t, tilt, turn, paint, nu = 36) => sheet(M, q(nu), fine ? 4 : 3, (u, v) => { const a = u * TAU, p = t * sin(PI * v) ** 0.5; return [x + sin(a) * (rx + p), y + tilt * cos(a - turn) + (0.5 - v) * h, z + cos(a) * (rz + p)]; }, { paint, closed: true, from: [x, y, z] });
    // Cloth seen from both sides: its face, and `back` behind it in `lining`.
    const drape = (M, nu, nv, f, paint, lining, skip, from) => {
      sheet(M, nu, nv, f, { paint, skip, from }); sheet(M, nu, nv, f, { paint: lining, skip, from, inward: true });
    };
    // How much of a link of mail is at a point of a grid: rows of rings, each row half a ring along from the last.
    const link = (i, j) => { const row = Math.round(j), half = (row >> 1) & 1; return row & 1 ? 0.12 : (Math.round(i) + half) & 1 ? 1 : 0.42; };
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
      v(1, 0, 0, 1.5);
      const G = M.pigment, face = (...i) => M.faces.push({ i, color: [G[i[0] * 3], G[i[0] * 3 + 1], G[i[0] * 3 + 2]], emissive: 0 });
      for (let i = 0; i < rows - 1; i++) for (let s = 0; s < 2; s++) { const a = o + i * 3 + s; face(a + 3, a + 4, a + 1, a); }
      const a = o + (rows - 1) * 3; face(a + 3, a + 1, a); face(a + 3, a + 2, a + 1);
    };

    // ---- the head: skull, jaw and teeth, and the helm over them ----
    {
      const B = soft(trunk, "head"), H = plate(trunk, "head");
      // The grid is drawn close across his face. Blue light lies in the pits of his eyes.
      sheet(B, q(100), q(58), (u, v) => { const w = u * 2 - 1; return skull(PI * w * lerp(0.55, 1, w * w), lerp(1.706, 1.945, v)); }, { closed: true, from: [0, 1.8, 0.012], paint: (x, y, z, e, out) => {
        BONE(x, y, z, e, out);
        if (z > 0.03) { const s = pit(x, y); tint(out, 12, 16, 26, 0.93 * s); if (s > 0.3) out[3] = 0; tint(out, 14, 9, 7, 0.95 * nose(x, y)); tint(out, 38, 96, 190, 0.55 * s * bell(hypot(abs(x) - SOCKET.x, y - SOCKET.y), 0.02)); }
      } });
      // The jaw, a part of its own hinged under his ears (`GAPE`), hangs a little open: its bow, its chin and its two rising ends.
      const jaw = (t) => { const a = t * 1.62; return [sin(a) * 0.069, 1.668 + 0.018 * ramp(0.35, 0.8, abs(t)) + 0.075 * ramp(0.72, 1, abs(t)), 0.026 + cos(a) * 0.078]; };
      const K = soft(trunk, "jaw");
      sheet(K, q(54), q(14), (u, v) => { const t = u * 2 - 1, p = jaw(t), a = v * TAU, tall = 0.021 - 0.005 * abs(t), thick = 0.0095 + 0.006 * bell(t, 0.16); return [p[0] + sin(t * 1.62) * cos(a) * thick, p[1] + sin(a) * tall, p[2] + cos(t * 1.62) * cos(a) * thick]; }, { paint: BONE, from: [0, 1.668, 0.03] });
      if (fine) for (const up of [0, 1]) for (let i = 0; i < 12; i++) {
        const a = (i - 5.5) * 0.17, x = sin(a) * (up ? 0.058 : 0.061), z = 0.03 + cos(a) * (up ? 0.073 : 0.072), y = up ? 1.713 : 1.688, long = 0.0125 + 0.003 * hash(i, up, 5), d = up ? -1 : 1;
        if (hash(i, up, 71) < 0.1) continue;
        rod(up ? B : K, [[x, y - d * 0.004, z], [x, y + d * long * 0.5, z + 0.002], [x, y + d * long, z + 0.001]], (t) => 0.0058 * (1 - 0.35 * t), few, 4, BONE);
      }
      // The neck.
      for (let i = 0; i < 4; i++) { const y = 1.55 + i * 0.036; sheet(B, q(16), q(6), (u, v) => { const a = u * TAU, r = 0.027 + 0.008 * sin(PI * v); return [sin(a) * r, y + (v - 0.5) * 0.031, -0.012 + 0.004 * i + cos(a) * r]; }, { paint: BONE, closed: true }); }
      // The dome, its brow band, the strips over it from brow to nape and from ear to ear, their rivets.
      sheet(H, q(84), q(34), (u, v) => helm(u * TAU, lerp(HELM.rim - 0.004, HELM.top, 1 - (1 - v) ** 1.7)), { paint: IRON, closed: true, dent: 0.0045 });
      sheet(H, q(84), q(9), (u, v) => { const a = u * TAU, p = helm(a, HELM.rim - 0.012 + 0.034 * v, 0.0035 + 0.0035 * sin(PI * v) ** 0.4); return p; }, { paint: BRASS, closed: true, dent: 0.002 });
      const over = (across, wide, proud) => sheet(H, q(70), q(8), (u, v) => {
        const g = lerp(-1.5, 1.5, u), w = (v - 0.5) * wide, y = HELM.rim + (HELM.top - HELM.rim) * cos(g) ** 0.87, h = sin(g), k = proud * sin(PI * v) ** 0.45 + 0.0005, n = sin(g);
        return across ? [h * 0.115 + n * k, y + cos(g) * k, 0.01 + w] : [w, y + cos(g) * k, 0.01 + h * (g > 0 ? 0.128 : 0.132) + n * k];
      }, { paint: BRASS, from: [0, 1.86, 0.01] });
      over(true, 0.03, 0.005); over(false, 0.042, 0.013);
      if (fine) {
        for (let i = 0; i < 22; i++) { const a = (i + 0.5) / 22 * TAU, p = helm(a, HELM.rim + 0.005, 0.008); ball(H, p[0], p[1], p[2], 0.0058, few, BRASS); }
        for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const g = (i - 4) * 0.3, y = HELM.rim + (HELM.top - HELM.rim) * cos(g) ** 0.87; ball(H, s * 0.0155, y + 0.008 * cos(g), 0.01 + sin(g) * (g > 0 ? 0.136 : 0.14), 0.0042, few, BRASS); }
      }
      // The nose guard, down between his eyes and wider at its foot; the cheek plates; the plate over his nape.
      sheet(H, q(12), q(26), (u, v) => { const y = lerp(1.862, 1.772, v), w = (u - 0.5) * lerp(0.021, 0.031, ramp(0.3, 1, v)); return [w, y, 0.143 - 0.004 * v - 9 * w * w + 0.004 * bell(u - 0.5, 0.2)]; }, { paint: BRASS, from: [0, 1.8, 0], thick: 0.006 });
      for (const s of [-1, 1]) sheet(H, q(26), q(34), (u, v) => {
        const low = 1.694 + 0.05 * (u - 0.35) ** 2 * 4, a = lerp(lerp(0.86, 1.02, sin(PI * v * 0.8)), 1.72, u), y = lerp(HELM.rim, low, v), p = helm(a, HELM.rim, -0.012 * v + 0.002); return [s * (p[0] - 0.012 * v), y, p[2] + 0.004 * v];
      }, { paint: IRON, from: [0, 1.78, -0.02], thick: 0.006, roll: 0.0035, dent: 0.003 });
      sheet(H, q(46), q(20), (u, v) => { const a = lerp(1.56, TAU - 1.56, u), p = helm(a, HELM.rim, 0.002 - 0.03 * v + 0.026 * v ** 4); return [p[0], lerp(HELM.rim, 1.655, v), p[2]]; }, { paint: IRON, from: [0, 1.78, 0], thick: 0.006, roll: 0.003, dent: 0.004 });
      // The horns: out of an iron cup level from his temples, round and up to a point; dark and bound at the root, ringed.
      for (const s of [-1, 1]) {
        tube(B, [[0.095, 1.905, 0.01], [0.17, 1.9, 0.012], [0.235, 1.918, 0.016], [0.272, 1.978, 0.02], [0.268, 2.045, 0.022], [0.236, 2.108, 0.022]].map(([x, y, z]) => [s * x, y, z]), [0, 0, 1], (t) => (0.045 * (1 - t) ** 0.62 + 0.0015) * (1 + 0.055 * abs(sin(t * 34)) * ramp(1, 0.75, t)), near ? 18 : few + 2, q(84), (x, y, z, e, out, u, t) => {
          const n = noise(x * 60, y * 60, z * 60), ring = abs(sin(t * 34)); put(out, 206, 180, 138, 0.62 + 0.34 * n); tint(out, 70, 48, 32, 0.75 * ramp(0.35, 0.05, ring)); tint(out, 78, 54, 38, 0.72 * ramp(0.42, 0.2, t + 0.12 * n)); tint(out, 96, 72, 50, 0.6 * ramp(0.86, 1, t));
        });
        for (const [x, w, r] of [[0.112, 0.022, 0.049], [0.158, 0.014, 0.0455]]) rod(H, [[s * (x - w / 2), 1.904, 0.011], [s * x, 1.9025, 0.0115], [s * (x + w / 2), 1.901, 0.012]], (t) => r + 0.004 * sin(PI * t), near ? 18 : few + 2, 5, BRASS);
      }
      yield* pause(slice);
    }
    // ---- his chest: spine, ribs and breastbone, the vest torn off them, straps and brooches ----
    {
      const B = soft(trunk, "chest"), M = plate(trunk, "chest");
      sheet(B, q(36), q(24), (u, v) => { const p = cage(u * TAU, lerp(0.95, 1.53, v), -0.034); return [p[0], p[1], p[2] - 0.012]; }, { paint: DARK, closed: true });
      for (let i = 0; i < 9; i++) { const y = 0.965 + i * 0.031, z = 0.052 + 0.012 * sin(i * 0.4); sheet(B, q(18), q(7), (u, v) => { const a = u * TAU, r = 0.027 + 0.008 * abs(v * 2 - 1); return [sin(a) * r * 1.15, y + (v - 0.5) * 0.026, z + cos(a) * r]; }, { paint: BONE, closed: true }); }
      // Ten ribs a side: back from the spine, down round his flank, and up again to the breastbone, the last two short.
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const top = 1.505 - i * 0.041, end = i < 7 ? 0.03 : 0.62 + 0.3 * (i - 7), pts = [];
        for (let k = 0; k <= 8; k++) { const t = k / 8, a = lerp(PI - 0.12, end, t), y = top - 0.052 * sin(PI * min(1, t * 0.95)) - 0.016 * t + (i > 3 ? 0.012 * (i - 3) * ramp(0.72, 1, t) : 0), p = cage(a, y, 0.003); pts.push([s * p[0], y, p[2]]); }
        rod(B, pts, (t) => 0.0105 * (0.9 + 0.25 * bell(t - 0.55, 0.3) + 0.3 * bell(t - 1, 0.06)), few, q(34), BONE);
      }
      sheet(B, q(18), q(40), (u, v) => { const y = lerp(1.495, 1.215, v), w = 0.031 * (1 - 0.35 * ramp(0.1, 0.25, v) + 0.25 * bell(v - 0.6, 0.2)) * (1 - 0.75 * ramp(0.86, 1, v)) + 0.0015 * sin(v * 44), p = cage(0, y, 0.008); return [(u - 0.5) * 2 * w, y, p[2] + 0.009 * sin(PI * u)]; }, { paint: BONE, from: [0, 1.35, 0], thick: 0.01 });
      for (const s of [-1, 1]) {
        bone(B, [[s * 0.02, 1.497, 0.1], [s * 0.1, 1.515, 0.103], [s * 0.19, 1.515, 0.06], [s * 0.275, 1.497, 0.01]], 0.0125, 0.7, 0.5, 26);
        // The vest: down each side of his front from under the fur, its inner edge torn, holed over his ribs.
        const rag = (v) => 0.5 + 0.2 * noise(v * 9, s * 4, 2) - 0.16 * ramp(0.55, 1, v) + 0.08 * noise(v * 31, s, 7);
        drape(B, q(54), q(56), (u, v) => { const a = lerp(rag(v), 2.7, u), y = lerp(1.5, 0.94 - 0.03 * noise(u * 12, 4, s), v), p = y > 1.12 ? cage(a, y, 0.022) : cage(a, 1.12, 0.022 + 0.05 * (1.12 - y)); const f = 0.008 * sin(a * 16 + 3 * v) * ramp(0, 0.5, v); return [s * (p[0] + sin(a) * f), y, p[2] + cos(a) * f]; }, VEST, LINER,
          (u, v) => { const n = noise(u * 7 + 3, v * 13, s * 6 + 9); return u < 0.55 && v < 0.62 && v > 0.12 && n > 0.63; }, [0, 1.25, 0]);
        // A strap from his brooch to his belt, studded, and one across it.
        const run = (v) => { const a = lerp(0.72, 0.62, v), y = lerp(1.47, 0.97, v); const p = cage(a, max(1.1, y), 0.034 + 0.008 * sin(PI * v)); return [s * p[0], y, p[2]]; };
        sheet(B, q(9), q(36), (u, v) => { const p = run(v); return [p[0] + (u - 0.5) * 0.034, p[1], p[2] + 0.004 * sin(PI * u) - s * (u - 0.5) * 0.017]; }, { paint: HIDE, from: [0, 1.2, 0], thick: 0.006 });
        if (fine) for (let i = 0; i < 6; i++) { const p = run(0.15 + i * 0.15); ball(M, p[0], p[1], p[2] + 0.005, 0.0062, few, BRASS); }
      }
      sheet(B, q(10), q(34), (u, v) => { const x = lerp(-0.15, 0.13, v), p = cage(Math.asin(clamp(x / 0.18, -1, 1)), 1.12, 0.03); return [x, 1.115 - 0.1 * v + (u - 0.5) * 0.028, p[2] + 0.003 * sin(PI * u)]; }, { paint: HIDE, from: [0, 1.1, 0], thick: 0.005 });
      // The brooches: a beaten disc in a raised ring, the bolt on it.
      for (const s of [-1, 1]) {
        const p = [s * 0.155, 1.462, 0.196], r = s < 0 ? 0.049 : 0.041, disc = mold();
        sheet(disc, q(34), q(12), (u, v) => { const a = u * TAU, d = r * v; return [sin(a) * d, cos(a) * d, 0.006 + 0.008 * bell(v - 0.86, 0.1) - 0.012 * ramp(0.94, 1, v)]; }, { paint: BRASS, closed: true, from: [0, 0, -1], dent: 0.002 });
        if (fine) bolt(disc, q(8), q(22), 0, 0, 0.006, r * 0.8, 0.006, STRAP);
        // Turned to lie on the slope of his breast.
        const ry = s * 0.5, rx = -0.28, c = cos(ry), n = sin(ry), cx = cos(rx), sx = sin(rx), turn = (A, o, at) => { const x = A[o], y0 = A[o + 1], z0 = A[o + 2], y = y0 * cx - z0 * sx, z = y0 * sx + z0 * cx; A[o] = x * c + z * n + at[0]; A[o + 1] = y + at[1]; A[o + 2] = -x * n + z * c + at[2]; };
        const base = M.verts.length / 3;
        for (let o = 0; o < disc.verts.length; o += 3) { turn(disc.verts, o, p); turn(disc.norms, o, [0, 0, 0]); }
        for (const k of ["verts", "norms", "pigment", "heat"]) for (const v of disc[k]) M[k].push(v);
        for (const f of disc.faces) M.faces.push({ ...f, i: f.i.map((i) => i + base) });
      }
      yield* pause(slice);
      // The mantle: a hide, and fur laid over it from its edge up, each row over the one below, ruffed high at his neck.
      const F = soft(trunk, "chest"), HAIR = (x, y, z, e, out) => put(out, 24, 21, 21, 0.6 + 0.7 * noise(x * 40, y * 40, z * 40));
      const span = (u) => lerp(OPEN, TAU - OPEN, u);
      drape(F, q(70), q(20), (u, v) => mantle(span(u), v), HAIR, HAIR, null, [0, 1.3, 0]);
      const rows = Math.round(38 * sqrt(tufts)), wide = 0.0052 / sqrt(tufts) ** 0.85, P = [0, 0, 0], N = [0, 0, 0], D = [0, 0, 0];
      for (let j = rows; j >= 0; j--) {
        const t = lerp(0.02, 1, j / rows), n = Math.round((60 + 165 * t) * sqrt(tufts));
        for (let i = 0; i < n; i++) {
          const h1 = hash(i, j, 3), h2 = hash(i, j, 17), h3 = hash(i, j, 29), a = span(clamp((i + h1) / n, 0, 1)), tt = clamp(t + (h2 - 0.5) / rows, 0, 1), p = mantle(a, tt), e = mantle(a, tt + 0.03), r = mantle(a + 0.03, tt);
          let dx = e[0] - p[0], dy = e[1] - p[1], dz = e[2] - p[2], l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
          let ax = r[0] - p[0], ay = r[1] - p[1], az = r[2] - p[2]; l = hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
          let nx = ay * dz - az * dy, ny = az * dx - ax * dz, nz = ax * dy - ay * dx; l = (nx * p[0] + (ny * 0.6) + nz * p[2] < 0 ? -1 : 1) * (hypot(nx, ny, nz) || 1); nx /= l; ny /= l; nz /= l;
          // Combed into locks, lifting at the shoulders' tops and the ruff.
          const lock = noise(a * 9, tt * 7, 2) - 0.5, lift = 0.22 + 0.4 * h3 + 0.25 * bell(tt - 0.08, 0.12), sway = lock * 1.5 + (h1 - 0.5) * 0.7;
          N[0] = nx; N[1] = ny; N[2] = nz; for (let c = 0; c < 3; c++) P[c] = p[c];
          D[0] = dx + nx * lift + ax * sway; D[1] = dy + ny * lift + ay * sway; D[2] = dz + nz * lift + az * sway; l = hypot(D[0], D[1], D[2]); D[0] /= l; D[1] /= l; D[2] /= l;
          const tone = 0.34 + 0.75 * noise(a * 14, tt * 12, 8) + 0.3 * h2, warm = h3 > 0.8 ? 1.3 : 1;
          tuft(F, P, N, D, (0.062 + 0.05 * h2) * (1 + 0.35 * tt), wide * (0.7 + 0.7 * h3), 0.18, 41 * tone * warm, 36 * tone * (warm > 1 ? 1.18 : 1), 35 * tone);
        }
        if ((j & 3) === 0) yield* pause(slice);
      }
    }
    // ---- his hips: the belt and its boss, pouches, mail torn to a fringe over rags ----
    {
      const B = soft(trunk, "pelvis"), M = plate(trunk, "pelvis");
      sheet(B, q(30), q(14), (u, v) => { const p = hips(u * TAU, lerp(1.0, 0.8, v), -0.03); return p; }, { paint: DARK, closed: true });
      sheet(B, q(70), q(7), (u, v) => { const p = hips(u * TAU, 0.93 + 0.062 * v, 0.018 + 0.003 * sin(v * PI)); return p; }, { paint: HIDE, closed: true, thick: 0.007, roll: 0.0035 });
      sheet(B, q(70), q(5), (u, v) => { const a = u * TAU, p = hips(a, 0.905 - 0.03 * sin(a + 0.6) + 0.026 * v, 0.028 + 0.003 * sin(v * PI)); return p; }, { paint: STRAP, closed: true, thick: 0.005 });
      const z = hips(0, 0.96, 0.05)[2];
      sheet(M, q(44), q(20), (u, v) => { const a = u * TAU, r = 0.058 * v; return [sin(a) * r, 0.955 + cos(a) * r, z + 0.02 * bell(v, 0.3) + 0.009 * bell(v - 0.84, 0.1) + 0.005 * bell(v - 0.52, 0.08) + 0.003 * cos(a * 8) * bell(v - 0.68, 0.12) - 0.014 * ramp(0.93, 1, v)]; }, { paint: BRASS, closed: true, from: [0, 0.955, -1], dent: 0.0015 });
      if (fine) for (let i = 0; i < 16; i++) { const a = 0.5 + i / 15 * (TAU - 1), p = hips(a, 0.961, 0.024); ball(M, p[0], p[1], p[2], 0.006, few, BRASS); }
      // Two pouches at his right, flapped and buttoned, and a ring at his left.
      for (const [a, w, h] of [[-0.78, 0.042, 0.05], [-1.3, 0.034, 0.042]]) {
        const p = hips(a, 0.88, 0.048), c = cos(a), s = sin(a), f = (t) => Math.sign(t) * abs(t) ** 0.4, box = (y, bw, bh, bd, paint) => sheet(B, q(30), q(16), (u, v) => { const b = u * TAU, e = v * PI, k = abs(sin(e)) ** 0.35, x = bw * f(sin(b)) * k, d = bd * f(cos(b)) * k; return [p[0] + x * c + d * s, y + bh * f(cos(e)), p[2] - x * s + d * c]; }, { paint, closed: true });
        box(0.872, w, h, 0.028, HIDE); box(0.902, w + 0.004, h * 0.48, 0.032, STRAP); ball(M, p[0] + s * 0.034, 0.885, p[2] + c * 0.034, 0.007, few + 1, BRASS);
      }
      const torn = (u, seed, deep) => 1 - deep * (0.6 * noise(u * 9, seed, 1) + 0.7 * hash(floor(u * 26), seed, 5) * abs(sin(u * 26 * PI)));
      for (const s of [-1, 1]) {
        // The mail's links: a point light, a point dark, row by row.
        const nu = q(96), nv = q(56);
        sheet(M, nu, nv, (u, v) => { const a = lerp(0.36, 2.2, u), y = lerp(0.935, lerp(0.935, 0.665, torn(u, s * 3, 0.5)), v), k = 0.024 + 0.006 * sin(a * 9 + s) * v + 0.0028 * link(u * nu, v * nv), p = hips(a, y, k); return [s * p[0], y, p[2]]; }, { from: [0, 0.8, 0], paint: (x, y, z, e, out, u, v) => { const n = noise(x * 40, y * 40, z * 40); put(out, 104, 102, 104, (fine ? 0.3 + 0.75 * link(u * nu, v * nv) : 0.6) * (0.55 + 0.6 * n)); tint(out, 92, 58, 36, 0.5 * ramp(0.55, 0.8, noise(x * 14, y * 14, z * 14 + 4))); } });
        drape(B, q(40), q(24), (u, v) => { const a = lerp(0.4, 2.7, u), y = lerp(0.93, lerp(0.93, 0.53, torn(u, s * 7, 0.55)), v), p = hips(a, y, 0.01 + 0.012 * sin(a * 11 + s * 2) * v); return [s * p[0], y, p[2]]; }, RAG, LINER, null, [0, 0.8, 0]);
      }
      // The loincloth, in three torn lengths one over another, hung at the belt.
      const C = soft(trunk, "cloth");
      for (const [x, w, end, seed, out] of [[-0.045, 0.062, 0.42, 3, 0], [0.05, 0.058, 0.36, 8, 0.008], [0.0, 0.072, 0.27, 14, 0.017]]) drape(C, q(24), q(44), (u, v) => {
        const c = u * 2 - 1, y = lerp(0.925, lerp(0.925, end, torn(u * 0.7, seed, 0.42)), v), wide = w * (1 + 0.25 * v); return [x * (1 + 0.5 * v) + c * wide, y, 0.135 + out + 0.045 * (0.95 - y) + (0.006 + 0.012 * v) * sin(c * 5 + seed + v * 2) - 0.02 * c * c + 0.006 * noise(y * 9, seed, 1)];
      }, RAG, LINER, (u, v) => v > 0.3 && noise(u * 5 + seed, v * 9, 4) > 0.79, [0, 0.7, -1]);
      yield* pause(slice);
    }
    // ---- the cloak: long panels from under the fur to his calves, in folds, holed and torn to ribbons ----
    for (let i = 0; i < PANELS; i++) {
      const C = soft(trunk, "cloak" + i), nu = q(44), nv = q(74), a0 = WRAP + SPAN * i - 0.1, a1 = WRAP + SPAN * (i + 1) + 0.1, step = (i & 1 ? 0.012 : 0) - 0.004, tear = 4;
      const hem = (u) => { const g = u * tear + i * 3.7, k = floor(g), w = g - k, d = hash(k, i, 41); return 0.17 + 0.16 * noise(u * 2.2 + i * 5, 3, i) + (0.1 + 0.3 * d) * abs(w * 2 - 1) ** 1.15 + 0.035 * hash(Math.round(u * nu), i, 6); };
      const at = (u, v) => {
        const a = lerp(a0, a1, u), y = lerp(1.47, hem(u), v), t = (1.47 - y) / 1.3, fold = (0.007 + 0.034 * t) * (sin(a * 12 + 1.5 * sin(t * 3 + 2)) + 0.45 * sin(a * 23 + t * 4)), g = step + fold + 0.012 * (noise(a * 6, y * 7, 3) - 0.5);
        const in0 = ramp(0, 0.16, t), rx = 0.24 + 0.085 * in0 + 0.19 * t + g, rz = 0.105 + 0.075 * in0 + 0.15 * t ** 1.2 + g; return [sin(a) * rx, y, cos(a) * rz - 0.02];
      };
      const hole = (u, v) => v > 0.35 && v < 0.94 && noise(u * 6 + i * 9, v * 11, 7) > 0.83;
      drape(C, nu, nv, at, (x, y, z, e, out, u, v) => { CLOAK(x, y, z, e, out); const a = lerp(a0, a1, u), t = (1.47 - y) / 1.3, k = 0.72 + 0.5 * ramp(-1, 1, sin(a * 12 + 1.5 * sin(t * 3 + 2)) + 0.45 * sin(a * 23 + t * 4)); out[0] *= k; out[1] *= k; out[2] *= k; }, LINER, hole, [0, 0.9, 0.05]);
      yield* pause(slice);
    }
    // ---- a leg: bare thigh and knee, a tall boot bound with straps under a cuff of fur ----
    {
      const T = soft(leg, "thigh"), B = soft(leg, "shin"), F = soft(leg, "foot");
      const HID = (x, y, z, e, out) => { BONE(x, y, z, e, out); tint(out, 30, 22, 17, 0.85 * ramp(0.8, 0.95, y)); };
      bone(T, [[0, 1.02, 0], [0.012, 0.93, 0.008], [0.006, 0.76, 0.016], [0, 0.61, 0.006], [0, 0.56, 0]], 0.0265, 0.75, 0.55, 40, HID);
      for (const s of [-1, 1]) ball(T, s * 0.027, 0.565, -0.006, 0.034, near ? 14 : few + 2, BONE);
      sheet(T, q(20), q(14), (u, v) => { const a = u * TAU, b = v * PI; return [sin(b) * sin(a) * 0.03, 0.572 + cos(b) * 0.034, 0.042 + sin(b) * cos(a) * 0.017]; }, { paint: BONE, closed: true });
      for (const s of [-1, 1]) ball(B, s * 0.024, 0.52, 0, 0.032, near ? 14 : few + 2, BONE);
      bone(B, [[0, 0.525, 0.004], [0, 0.46, 0.01], [0, 0.36, 0.004]], 0.03, 0.4, 0, 12);
      const calf = (y) => 0.05 + 0.03 * ramp(0.12, 0.4, y) - 0.004 * ramp(0.4, 0.47, y);
      sheet(B, q(44), q(44), (u, v) => { const a = u * TAU, y = lerp(0.47, 0.09, v), r = calf(y) + 0.0045 * sin(y * 95 + 2 * sin(a)) + 0.006 * (noise(sin(a) * 4 + 9, y * 22, cos(a) * 4) - 0.5); return [sin(a) * r, y, cos(a) * (r + 0.004) - (cos(a) < 0 ? 0.012 * ramp(0.2, 0.36, y) : 0)]; }, { paint: HIDE, closed: true });
      // The straps, wound both ways, and a knot or two.
      for (let i = 0; i < 9; i++) { const y = 0.435 - i * 0.038, r = calf(y) + 0.003; hoop(B, 0, y, -0.003, r, r + 0.007, 0.017 + 0.006 * hash(i, 2, 2), 0.0085, (i & 1 ? 1 : -1) * (0.016 + 0.012 * hash(i, 1, 1)), i * 2.1, i % 3 === 1 ? STRAP : HIDE); }
      if (fine) for (const [a, y] of [[0.5, 0.38], [-0.6, 0.27], [0.3, 0.19]]) { const r = calf(y) + 0.012; for (const d of [-1, 1]) rod(B, [[sin(a) * r, y, cos(a) * r], [sin(a + d * 0.2) * (r + 0.01), y - 0.014, cos(a + d * 0.2) * (r + 0.01)], [sin(a + d * 0.3) * (r + 0.004), y - 0.045, cos(a + d * 0.3) * (r + 0.006)]], (t) => 0.005 * (1 - 0.5 * t), few, 5, STRAP); }
      const P = [0, 0, 0], N = [0, 0, 0], D = [0, 0, 0], hair = Math.round(520 * tufts);
      for (let i = 0; i < hair; i++) {
        const h1 = hash(i, 1, 51), h2 = hash(i, 2, 52), h3 = hash(i, 3, 53), a = i * 2.39996, y = lerp(0.505, 0.435, h1), r = 0.07 + 0.016 * sin(PI * clamp((y - 0.43) / 0.08, 0, 1)), up = y > 0.488 ? 1 : -1, tone = 0.6 + 0.55 * h2;
        P[0] = sin(a) * r; P[1] = y; P[2] = cos(a) * r; N[0] = sin(a); N[1] = 0.15; N[2] = cos(a); D[0] = sin(a) * 0.6 + (h3 - 0.5) * 0.7; D[1] = up * 0.8; D[2] = cos(a) * 0.6 + (h2 - 0.5) * 0.7;
        tuft(B, P, N, D, 0.036 + 0.026 * h3, 0.0062 / sqrt(tufts) ** 0.8, 0.3, 150 * tone, 118 * tone, 84 * tone);
      }
      sheet(B, q(30), q(8), (u, v) => { const a = u * TAU, r = 0.062 + 0.02 * sin(PI * v); return [sin(a) * r, lerp(0.505, 0.43, v), cos(a) * r]; }, { paint: (x, y, z, e, out) => put(out, 84, 62, 44, 0.8), closed: true });
      // The boot's foot: a thick sole, a toe cap, straps over the arch.
      const sole = (z) => { const t = clamp((z + 0.075) / 0.29, 0, 1); return (0.046 + 0.017 * sin(PI * clamp(t * 1.05 - 0.02, 0, 1)) + 0.006 * ramp(0.5, 0.75, t)) * (1 - 0.5 * ramp(0.86, 1, t) ** 2) * (0.72 + 0.28 * ramp(0, 0.1, t)); };
      const top = (z) => { const t = clamp((z + 0.075) / 0.29, 0, 1); return lerp(0.13, 0.062, ramp(0.22, 0.72, t)) * (1 - 0.4 * ramp(0.88, 1, t)) + 0.006 * bell(t - 0.85, 0.09); };
      const upper = (z, a, g) => { const c = cos(a), h = top(z); return [Math.sign(sin(a)) * abs(sin(a)) ** 0.75 * (sole(z) + g), max(0.018, 0.03 + c * (c > 0 ? h - 0.03 + g : 0.014)), z]; };
      sheet(F, q(36), q(40), (u, v) => { const p = upper(lerp(-0.075, 0.215, v), u * TAU, v === 0 || v === 1 ? -0.03 : 0.004 * (noise(u * 9, v * 20, 2) - 0.5) + 0.005 * ramp(0.7, 0.73, v)); return p; }, { paint: HIDE, closed: true });
      sheet(F, q(40), q(6), (u, v) => { const a = u * TAU, c = cos(a), z = 0.07 + c * 0.152, w = sole(clamp(z, -0.07, 0.205)) + 0.007, k = v < 0.02 || v > 0.98 ? 0.9 : 1; return [Math.sign(sin(a)) * min(abs(sin(a)) * 0.13, w) * k, 0.027 * (1 - v) + 0.001, 0.07 + c * 0.152 * k]; }, { paint: DARK, closed: true });
      for (const [z, w] of [[0.045, 0.02], [0.085, 0.017], [0.125, 0.02]]) sheet(F, q(30), fine ? 4 : 3, (u, v) => { const a = lerp(-1.7, 1.7, u), p = upper(z + (v - 0.5) * w + 0.012 * sin(a * 1.2 + z * 40), a, 0.001 + 0.007 * sin(PI * v) ** 0.5); return p; }, { paint: STRAP, from: [0, 0.02, z] });
      yield* pause(slice);
    }
    // ---- an arm: a scrap of mail at the shoulder, bare bones, a strapped bracer; and a hand of bones, closed ----
    {
      const U = soft(arm, "upperArm"), F = soft(arm, "forearm"), H = soft(arm, "hand");
      bone(U, [[0, 1.47, 0], [0, 1.36, 0.006], [0, 1.2, 0.004], [0, 1.095, 0]], 0.0215, 0.75, 0.5, 32);
      for (const s of [-1, 1]) ball(U, s * 0.022, 1.096, 0, 0.0255, near ? 12 : few + 1, BONE);
      const nu = q(52), nv = q(36), end = (u) => lerp(1.29, 1.2, noise(u * 11, 2, 9) * 0.6 + 0.4 * abs(sin(u * 15)));
      sheet(plate(arm, "upperArm"), nu, nv, (u, v) => { const a = u * TAU, r = 0.062 - 0.008 * v + 0.0028 * link(u * nu, v * nv); return [sin(a) * r, lerp(1.5, end(u), v), cos(a) * r]; }, { closed: true, paint: (x, y, z, e, out, u, v) => { put(out, 104, 102, 104, (fine ? 0.3 + 0.75 * link(u * nu, v * nv) : 0.6) * (0.55 + 0.6 * noise(x * 40, y * 40, z * 40))); tint(out, 92, 58, 36, 0.4 * ramp(0.55, 0.8, noise(x * 14, y * 14, z * 14))); } });
      for (const s of [-1, 1]) bone(F, [[s * 0.016, 1.1, s * -0.004], [s * 0.023, 0.96, 0], [s * 0.016, 0.76, 0]], 0.0145, 0.8, 0.5, 26);
      const cuff = (y) => 0.041 + 0.02 * ramp(0.82, 1.03, y);
      sheet(F, q(40), q(26), (u, v) => { const a = u * TAU, y = lerp(1.03 + 0.012 * cos(a), 0.805 - 0.01 * cos(a), v), r = cuff(y) + 0.004 * bell(v, 0.06) + 0.004 * bell(v - 1, 0.06); return [sin(a) * r, y, cos(a) * r]; }, { paint: HIDE, closed: true, thick: 0.006, roll: 0.004 });
      for (let i = 0; i < 5; i++) { const y = 1.0 - i * 0.043; hoop(F, 0, y, 0, cuff(y) + 0.002, cuff(y) + 0.002, 0.018, 0.0075, 0.006 * (i & 1 ? 1 : -1), i, i & 1 ? HIDE : STRAP, 32); if (fine) ball(F, 0.012 * (i & 1 ? 1 : -1), y + 0.004, cuff(y) + 0.011, 0.0055, few, BRASS); }
      // The hand is about what it holds, which runs along y through (0, 1, 0), its wrist toward +z.
      ball(H, 0, 1, 0.078, 0.024, near ? 12 : few + 1, BONE);
      for (let i = 0; i < 4; i++) {
        const y = 1.034 - i * 0.023, r = 0.031, f = [0.92, 1, 0.98, 0.86][i], pts = [[0.006, lerp(1, y, 0.45), 0.07]];
        for (const a of [0.55, 1.5, 2.5, 3.5, 4.4]) pts.push([sin(a) * r * f, y, cos(a) * r * f]);
        tube(H, pts, [0, 1, 0], (t) => 0.0088 * (1 + 0.42 * abs(cos(t * 5 * PI / 1.0)) ** 3) * (1 - 0.25 * t), few + 1, q(30), BONE);
      }
      rod(H, [[-0.006, 1.02, 0.07], [-0.03, 1.045, 0.038], [-0.036, 1.05, 0.004], [-0.012, 1.052, -0.028]], (t) => 0.0098 * (1 + 0.35 * abs(cos(t * 3 * PI)) ** 3) * (1 - 0.2 * t), few + 1, q(18), BONE);
      yield* pause(slice);
    }
    // ---- the axe, its haft up through his hand (y from 1), its blade's edge toward +z ----
    {
      const W = soft(axe, "axe"), M = plate(axe, "axe"), Y = (d) => 1 + d;
      rod(W, [[0, Y(-0.33), 0], [0, Y(0), 0.004], [0, Y(0.4), -0.004], [0, Y(0.8), 0]], (t) => 0.0195 + 0.0015 * sin(t * 40), few + 4, q(50), WOOD);
      for (const [a, b] of [[-0.3, -0.16], [-0.1, 0.12], [0.26, 0.44], [0.52, 0.6]]) {
        rod(W, [[0, Y(a), 0], [0, Y((a + b) / 2), 0], [0, Y(b), 0]], (t) => 0.0235 + 0.0035 * abs(sin(t * (b - a) * 130)), few + 4, q(110 * (b - a) / 0.2), HIDE);
        if (fine) for (const s of [-1, 1]) rod(W, [[s * 0.02, Y(a + 0.01), 0.012], [s * 0.036, Y(a - 0.015), 0.018], [s * 0.034, Y(a - 0.055), 0.012]], (t) => 0.0045 * (1 - 0.6 * t), few, 5, STRAP);
      }
      rod(M, [[0, Y(-0.35), 0], [0, Y(-0.33), 0], [0, Y(-0.305), 0]], (t) => 0.025 + 0.004 * sin(PI * t), few + 4, 5, BRASS);
      // The head's block about the haft, a square poll behind it.
      const f = (t) => Math.sign(t) * abs(t) ** 0.35;
      sheet(M, q(40), q(24), (u, v) => { const a = u * TAU, e = v * PI, k = abs(sin(e)) ** 0.25; return [0.037 * f(sin(a)) * k, Y(0.705) + 0.07 * f(cos(e)), -0.012 + 0.066 * f(cos(a)) * k]; }, { paint: IRON, closed: true, dent: 0.003 });
      // The blade: narrow at the block, sweeping out to a long curved edge, its beard hooked back toward his hand.
      const rim = 0.33, at = (w, v) => {
        const g = w ** 1.5, hi = lerp(0.765, 0.86, w ** 2.2), lo = lerp(0.655, 0.4, w ** 1.9), y = lerp(hi, lo, v), belly = 0.052 * (1 - (v * 2 - 1) ** 2) - 0.02 * v;
        const chip = w > 0.985 ? 0.012 * max(0, noise(v * 26, 3, 1) - 0.58) / 0.42 : 0; return [y, lerp(0.045, rim, lerp(w, g, 0.15)) + belly * w - chip];
      };
      // The knotwork: three strands plaited down a panel, inside a line cut round it.
      const strand = (w, v) => {
        if (w < 0.14 || w > 0.74 || v < 0.1 || v > 0.9) return 0;
        const s = (w - 0.14) / 0.6, t = (v - 0.1) / 0.8, line = min(s, 1 - s, (t) * 1.3, (1 - t) * 1.3);
        let d = 1; for (let k = 0; k < 3; k++) d = min(d, abs(s - 0.5 - 0.3 * sin(t * 12 + k * TAU / 3)));
        return max(ramp(0.035, 0.012, abs(line - 0.04)), line > 0.09 ? ramp(0.062, 0.03, d) : 0);
      };
      for (const s of [-1, 1]) sheet(M, q(76), q(100), (w, v) => {
        const [y, z] = at(w, v), body = lerp(0.027, 0.0125, ramp(0, 0.4, w)) * (1 - ramp(0.78, 1, w) * 0.94) * (1 - 0.8 * ramp(0.94, 1, abs(v * 2 - 1))); return [s * (body - 0.0028 * strand(w, v)), Y(y), z];
      }, { from: [-s, Y(0.65), 0.2], dent: 0.001, paint: (x, y, z, e, out, w, v) => {
        const n = noise(y * 30, z * 30, 4), g = noise(y * 110, z * 26, 7), k = strand(w, v), edge = ramp(0.77, 0.83, w); put(out, 104, 104, 108, 0.55 + 0.4 * n + 0.25 * g); tint(out, 26, 24, 24, 0.85 * k); tint(out, 164, 163, 160, edge * (0.35 + 0.5 * g)); tint(out, 98, 60, 36, 0.6 * ramp(0.58, 0.82, noise(y * 13 + 7, z * 13, 2)) * (1 - 0.5 * edge));
      } });
      yield* pause(slice);
    }
    // ---- the shield, facing +z about its grip at (0, 1, 0) ----
    {
      const R = 0.36, Z = 0.075, W = soft(shield, "shield"), M = plate(shield, "shield"), dome = (d) => Z + 0.035 * (1 - (d / R) ** 2);
      const boards = 7, seam = (x) => ramp(0.07, 0.02, abs(((x / R + 1) / 2 * boards + 0.5) % 1 - 0.5));
      // Laid in columns, so that the seams between its boards run straight down it.
      const nu = near ? 84 : fine ? 42 : 14;
      const face = (g, paint, inward) => sheet(W, nu, q(56), (u, v) => { const x = lerp(-1, 1, u) * R * 0.985, y = sqrt(R * R * 0.975 - x * x) * (v * 2 - 1); return [x, 1 + y, dome(hypot(x, y)) + g - (inward ? -1 : 1) * 0.0035 * seam(x)]; }, { paint, from: [0, 1, inward ? 9 : -9] });
      face(0, (x, y, z, e, out) => {
        const d = hypot(x, y - 1) / R, n = noise(x * 12, y * 7, 3), f = noise(x * 70, y * 16, 5), chip = ramp(0.6, 0.72, noise(x * 26, y * 15, 9) * 0.65 + 0.35 * f), mark = ramp(0.022, 0.006, abs(d - 0.84 - 0.02 * noise(x * 9, y * 9, 1))) * ramp(0.5, 0.62, noise(x * 11 + 4, y * 11, 6));
        put(out, 214, 206, 192, 0.7 + 0.24 * n + 0.14 * f); tint(out, 128, 108, 84, 0.55 * chip); tint(out, 58, 42, 30, 0.62 * seam(x)); tint(out, 74, 54, 36, 0.75 * ramp(0.78, 1, d + 0.12 * (n - 0.5))); tint(out, 22, 20, 20, 0.85 * mark);
      }, false);
      face(-0.018, (x, y, z, e, out) => { WOOD(x, y, z, e, out); tint(out, 22, 15, 11, 0.85 * seam(x)); }, true);
      // The rim: beaten metal bent over the planks, nicked and bitten.
      const ring = q(120), round = near ? 12 : fine ? 8 : 5;
      sheet(M, ring, round, (u, v) => { const a = u * TAU, b = v * TAU, k = 1 + 0.16 * (noise(sin(a) * 9 + 4, cos(a) * 9, 2) - 0.5) + 0.1 * (noise(sin(a) * 30, cos(a) * 30, 5) - 0.5), d = R - 0.004 + cos(b) * 0.026 * k; return [sin(a) * d, 1 + cos(a) * d, Z - 0.006 + sin(b) * 0.023 * k]; }, { closed: true, from: null, paint: BRASS });
      if (fine) for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; ball(M, sin(a) * (R - 0.012), 1 + cos(a) * (R - 0.012), Z + 0.019, 0.0075, few, BRASS); }
      bolt(M, q(22), q(64), 0, 1, dome(0.1) + 0.001, 0.345, 0.03, BRASS);
      // Behind: two battens, and the bar he holds.
      for (const y of [1.17, 0.83]) sheet(W, q(30), 4, (u, v) => [lerp(-0.29, 0.29, u), y + (v - 0.5) * 0.05, dome(0.2) - 0.024 - 0.014 * sin(PI * v) ** 0.5], { paint: WOOD, from: [0, y, 9] });
      tube(W, [[0, 1.15, Z + 0.004], [0, 1.1, 0.004], [0, 1, 0], [0, 0.9, 0.004], [0, 0.85, Z + 0.004]], [1, 0, 0], (t) => 0.0175 + 0.002 * abs(sin(t * 60)), few + 2, q(50), HIDE);
      yield* pause(slice);
    }
    for (const set of [trunk, leg, arm, axe, shield]) yield* shade(set, slice);
    // His eyes: after the shading, which would light him about them as fire does.
    for (const s of [-1, 1]) ball(trunk.head.soft, s * SOCKET.x, SOCKET.y, 0.083, 0.0125, near ? 12 : 6, (x, y, z, e, out) => { const k = bell(hypot(x - s * SOCKET.x, y - SOCKET.y), 0.0085) * (z > 0.083 ? 1 : 0); put(out, lerp(34, 206, k), lerp(128, 240, k), 255, 1); out[3] = 1; });
    const out = finish({ ...trunk, ...leg, ...arm, ...axe, ...shield }, JOINTS, { axe: 0.14, shield: 0.08, pelvis: 0.1, upperArm: 0.1 }, 0.1);
    for (const part of Object.values(out)) for (const g of Object.values(part)) for (let i = 0; i < g.verts.length; i++) g.verts[i] *= S;
    return yield* pack(out, slice);
  };
  // His three levels.
  const mesh = [0, 1, 2].map((level) => cachedSteps(buildSteps(level)));

  // ---------- his poses ----------
  // What a pose says: where his right hand is (`G`), the haft's way to its head (`D`) and its blade's (`E`); where his
  // left hand is (`H`) and the way the shield faces (`F`); then as keep-spiked.js `CH`.
  const CH = { G: 0, D: 3, E: 6, H: 9, F: 12, sink: 15, push: 16, lean: 17, turn: 18, nod: 19, wide: 20 }, N = 21;
  const P = (...v) => Float64Array.from(v);
  // As he stands in the picture: the axe hung low at his right, the shield before his left side.
  const REST = P(-0.46, 0.93, 0.16, -0.5, -0.78, 0.36, 0.62, -0.1, 0.78, 0.43, 1.03, 0.26, 0.5, 0.05, 0.86, 0.05, 0, 0.05, -0.1, 0.02, 0.02);
  const READY = P(-0.44, 1.2, 0.26, -0.2, 0.86, 0.3, 0.1, -0.3, 0.95, 0.2, 1.12, 0.44, 0.16, 0.02, 1, 0.08, 0, 0.14, -0.12, -0.06, 0.03);
  // The slash: drawn back over his right shoulder behind the shield, down across him, and through past his left hip.
  const DRAWN = P(-0.46, 1.6, -0.08, -0.25, 0.72, -0.64, -0.2, 0.66, 0.7, 0.24, 1.18, 0.46, 0.05, 0.1, 1, 0.04, -0.05, -0.08, -0.6, 0.05, 0.03);
  const ACROSS = P(-0.06, 1.12, 0.62, 0.25, -0.12, 0.96, 0.75, -0.62, -0.2, 0.6, 1.18, 0.0, 0.92, 0.12, 0.2, 0.12, 0.08, 0.34, 0.3, -0.2, 0.07);
  const THROUGH = P(0.16, 1.0, 0.56, 0.86, -0.2, 0.46, 0.45, -0.1, -0.9, 0.62, 1.24, -0.26, 0.95, 0.2, -0.2, 0.12, 0.06, 0.28, 0.72, -0.15, 0.07);
  // The sweep: from there flat back across before him and out to his right.
  const LOW = P(0.16, 1.02, 0.56, 0.92, -0.04, 0.36, -0.3, 0, 0.95, 0.62, 1.24, -0.26, 0.95, 0.2, -0.2, 0.1, 0, 0.2, 0.78, -0.1, 0.07);
  const FRONT = P(-0.14, 1.06, 0.66, 0.0, -0.04, 1, -1, 0, 0, 0.58, 1.16, 0.06, 0.9, 0.1, 0.3, 0.12, 0.05, 0.24, -0.05, -0.15, 0.07);
  const WIDE = P(-0.62, 1.08, 0.24, -0.95, 0.04, 0.3, -0.3, 0, -0.95, 0.3, 1.1, 0.42, 0.35, 0.05, 0.9, 0.1, 0.02, 0.16, -0.62, -0.1, 0.07);
  // The slam: the axe hung down behind his head, up over it, and into the ground before him.
  const RAISED = P(-0.26, 2.0, -0.04, 0.16, -0.12, -0.96, 0, 0.99, -0.12, 0.3, 1.24, 0.4, 0.25, 0.3, 0.9, -0.02, -0.04, -0.18, -0.12, 0.12, 0.07);
  const OVER = P(-0.22, 1.92, 0.4, 0, 0.8, 0.6, 0, -0.6, 0.8, 0.42, 1.18, 0.26, 0.6, 0.15, 0.75, 0.02, 0.04, 0.12, 0, -0.05, 0.09);
  const DOWN = P(-0.16, 0.74, 0.86, -0.06, -0.52, 0.85, 0, -0.85, -0.52, 0.6, 1.02, 0.42, 0.62, 0.05, 0.78, 0.24, 0.06, 0.68, 0.12, -0.5, 0.15);
  // The chain, on the Spiked Skeleton's times (keep-spiked.js `CUTS`), which the blows land by.
  const CUTS = [
    [[0.3, DRAWN], [0.48, ACROSS], [0.68, THROUGH], [1, LOW]],
    [[0.24, LOW], [0.48, FRONT], [0.7, WIDE], [1, READY]],
    [[0.2, RAISED], [0.31, RAISED], [0.37, OVER], [0.416, DOWN], [0.72, DOWN], [1, READY]]
  ];
  const TMP = new Float64Array(N), A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], E = [0, 0, 0], V = [0, 0, 0];
  const mix = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; };
  // Where (x, y, z) of `node`'s own is, its place being `at`, into `out`.
  const off = (out, node, at, x, y, z) => { quat.rotateVec(V, node.quaternion, x, y, z); out[0] = at[0] + V[0]; out[1] = at[1] + V[1]; out[2] = at[2] + V[2]; };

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
    const pair = (name) => [part(name), part(name)], cloaks = [];
    for (let i = 0; i < PANELS; i++) cloaks.push(part("cloak" + i));
    const R = k.spiked = { now: Float64Array.from(REST), from: Float64Array.from(REST), swing: -1, cut: 0, amp: 0, look: 0, sway: 0, fly: 0, step: 0, arms: 0, level: 2, wears, cloaks,
      pelvis: part("pelvis"), cloth: part("cloth"), chest: part("chest"), head: part("head"), axe: part("axe"), shield: part("shield"),
      upperArm: pair("upperArm"), forearm: pair("forearm"), hand: pair("hand"), thigh: pair("thigh"), shin: pair("shin"), foot: pair("foot") };
    // His jaw goes with his skull, and before his eyes hangs the flare that lights as he gapes (last, so that his bones
    // know it from his parts).
    const jaw = part("jaw"), at = JOINTS.jaw, on = JOINTS.head;
    removeChild(k.root, jaw); addChild(R.head, jaw); R.jaw = jaw;
    jaw.position.x = 0; jaw.position.y = (at[1] - on[1]) * S; jaw.position.z = (at[2] - on[2]) * S;
    R.flares = [-1, 1].map((s) => { const n = createNode({ geometry: BL.keepModels.eyeFlare(), visible: false, sightHidden: true, position: { x: s * SOCKET.x * S, y: (SOCKET.y - on[1]) * S, z: (0.115 - on[2]) * S } }); addChild(R.head, n); return n; });
    k.body = R.chest; k.head = R.head;
    pose(k, 0, 0, false, 0);
  };
  /** His pose this frame, as keep-spiked.js `pose`. */
  const pose = (k, dt, elapsed, hunting, look, reel = 0) => {
    const R = k.spiked, Q = R.now, run = clamp((k.v - k.S.walk) / (k.S.run - k.S.walk), 0, 1);
    R.amp += (min(1, k.v / 1.6) - R.amp) * min(1, dt * 8);
    if (k.swing >= 0) {
      if (R.swing < 0 || R.cut !== k.cut || k.swing < R.swing) { R.from.set(Q); R.cut = k.cut; }
      const keys = CUTS[k.cut], w = min(1, k.swing);
      let a = R.from, t0 = 0, i = 0;
      while (i < keys.length - 1 && w > keys[i][0]) { t0 = keys[i][0]; a = keys[i][1]; i++; }
      mix(Q, a, keys[i][1], smooth(clamp((w - t0) / (keys[i][0] - t0), 0, 1)));
    } else {
      mix(TMP, Q, hunting || R.amp > 0.6 && run > 0.3 ? READY : REST, min(1, dt * 5));
      Q.set(TMP);
    }
    R.swing = k.swing;
    const sn = sin(k.phase), cs = cos(k.phase), amp = R.amp, breath = sin(elapsed * 1.5), idle = 1 - amp;
    // How much of a run it is, how far through a step, and which way his arms and shoulders go, as the Skull Ogre's
    // (keep-ogre.js): 1 the right arm full forward, with the left leg.
    const w = smooth(run) * amp, s = ((k.phase / PI) % 1 + 1) % 1, on = RUN.bears * 2, pump = cos(k.phase + RUN.lead);
    const hx = -cs * 0.03 * amp * (1 - 0.6 * w) + sin(elapsed * 0.6) * 0.008 * idle, hz = Q[CH.push];
    // At a run he sinks on a foot and springs off it.
    const hy = J.hip - 0.05 - Q[CH.sink] - 0.035 * amp + breath * 0.004 + abs(cs) * 0.04 * amp * (1 - w) + (0.015 + (s < on ? -RUN.dip * sin(PI * s / on) : RUN.leap * sin(PI * (s - on) / (1 - on)))) * w;
    const lean = Q[CH.lean] + run * 0.2 + breath * 0.01 * idle - reel * 0.34, turn = Q[CH.turn] * (1 - 0.8 * R.arms) - sn * 0.12 * amp * (1 - w) + pump * 0.3 * w, roll = cs * 0.04 * amp;
    A[0] = hx; A[1] = hy; A[2] = hz;
    place(R.pelvis, A); quat.fromEuler(R.pelvis.quaternion, lean * 0.25, sn * 0.1 * amp * (1 - w) + turn * 0.2 - pump * 0.24 * w, -roll);
    quat.fromEuler(R.chest.quaternion, lean, turn, roll);
    off(C, R.pelvis, A, 0, J.waist, 0); place(R.chest, C);
    off(B, R.chest, C, 0, J.neck, J.neckZ); place(R.head, B);
    const scare = k.scare || 0, want = hunting ? clamp(look, -1, 1) : sin(elapsed * 0.37) * 0.3 * idle;
    R.look += (want - R.look) * min(1, dt * 4);
    quat.fromEuler(R.head.quaternion, lean * 0.7 + Q[CH.nod] + (hunting ? 0.08 : 0) - scare * 0.2 + sin(elapsed * 0.9) * 0.02, turn * 0.35 + R.look, 0);
    // Close on whoever he hunts, his head goes back, his mouth opens and trembles and his eyes flare.
    quat.fromEuler(R.jaw.quaternion, scare * (GAPE + 0.05 * sin(elapsed * 31)), 0, 0);
    for (let i = 0; i < 2; i++) {
      const n = R.flares[i];
      n.visible = scare > 0.02;
      if (n.visible) { n.scale.x = n.scale.y = n.scale.z = FLARE * S * scare * (1 + 0.12 * sin(elapsed * 17 + i)); n.smokeOpacity = min(1, scare * 1.2); }
    }
    // The cloak lies along his back and hangs from there, streams out behind him as he goes, and each panel stirs a
    // little after the one beside it.
    R.fly += ((0.1 * amp + 0.26 * run) - R.fly) * min(1, dt * 3);
    for (let i = 0; i < PANELS; i++) {
      const o = JOINTS["cloak" + i], side = (i - (PANELS - 1) / 2) / ((PANELS - 1) / 2), stir = sin(elapsed * 1.3 + i * 0.9) * 0.018 + sin(k.phase * 2 - 0.8 - i * 0.6) * 0.045 * amp;
      off(B, R.chest, C, o[0], o[1] - JOINTS.chest[1], o[2]); place(R.cloaks[i], B);
      quat.fromEuler(R.cloaks[i].quaternion, max(0, lean) * 0.8 + R.fly + stir + (side ? 0 : 0.01), turn * 0.75, side * -(0.02 + 0.09 * R.fly + 0.03 * sin(elapsed * 1.1 + i)) + roll * 0.5);
    }
    const bob = hy - (J.hip - 0.05 - Q[CH.sink]);
    // The arms: each shoulder by the chest, bent to its hand; the hand closed about what it holds, its wrist to the
    // forearm, and what it holds where the arm can reach.
    // They swing with a run but while he strikes.
    R.arms += ((k.swing < 0 ? w : 0) - R.arms) * min(1, dt * 11);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, g = i ? CH.G : CH.H, drift = i ? -sn : sn;
      off(B, R.chest, C, m * J.shoulderX, J.shoulderY, 0);
      E[0] = Q[g] + hx * 0.6; E[1] = Q[g + 1] + bob * 0.8; E[2] = Q[g + 2] + drift * (0.03 + 0.03 * run) * amp;
      let up = 0, fw = 0;
      if (R.arms > 0.001) { const b = runArm(E, B, m, i ? pump : -pump, i ? RUN.less : 1, R.arms, J.upper, J.fore); up = -cos(b); fw = sin(b); }
      const d = hypot(E[0] - B[0], E[1] - B[1], E[2] - B[2]), most = J.upper + J.fore - 0.01;
      if (d > most) { const e = most / d; for (let c = 0; c < 3; c++) E[c] = B[c] + (E[c] - B[c]) * e; }
      limb(R.upperArm[i], R.forearm[i], J.upper, J.fore, B, E, m * 0.9, -0.55, -0.45, m * -0.15, 0.35, 1);
      const elbow = R.forearm[i].position, wx = elbow.x / S - E[0], wy = elbow.y / S - E[1], wz = elbow.z / S - E[2], held = i ? R.axe : R.shield;
      place(held, E); place(R.hand[i], E);
      if (i) {
        // Running, the axe stands square to his forearm, its edge forward and its head out past his horn.
        const x = lerp(Q[3], -0.34, R.arms), y = lerp(Q[4], fw, R.arms), z = lerp(Q[5], -up, R.arms);
        frame(held.quaternion, x, y, z, lerp(Q[6], 0, R.arms), lerp(Q[7], up, R.arms), lerp(Q[8], fw, R.arms)); frame(R.hand[i].quaternion, x, y, z, wx, wy, wz);
      } else {
        // Upright, or as near as the way it faces lets it be; running, out to his left and square to his forearm.
        const fx = lerp(Q[12], 1, R.arms), fy = lerp(Q[13], 0, R.arms), fz = lerp(Q[14], 0.2, R.arms), f = fy / (fx * fx + fy * fy + fz * fz);
        const ux = lerp(-fx * f, 0, R.arms), uy = lerp(1 - fy * f, fw, R.arms), uz = lerp(-fz * f, -up, R.arms);
        frame(held.quaternion, ux, uy, uz, fx, fy, fz); frame(R.hand[i].quaternion, ux, uy, uz, wx, wy, wz);
      }
    }
    const down = legs(R, k.phase, amp, run, Q[CH.wide], hx, hy, hz, J.hipX);
    if (w > 0.001) bound(R, k.phase, w, hx, hy, hz, J.hipX, 0.15);
    // The loincloth hangs down whatever he does, and swings with his stride; at a run the further thigh lifts it.
    let most = 0;
    for (let i = 0; i < 2; i++) { const a = R.thigh[i].position, b = R.shin[i].position; most = max(most, Math.atan2(b.z - a.z, max(0.1, a.y - b.y)) - 0.42); }
    R.sway += ((sn * 0.16 * amp * (1 - w) - run * 0.3 - most * 0.55 * w + Q[CH.push] * -0.6) - R.sway) * min(1, dt * (7 + 2 * w));
    off(B, R.pelvis, A, 0, 0.03, 0.13);
    place(R.cloth, B); quat.fromEuler(R.cloth.quaternion, min(-0.03, R.sway - 0.12 * amp), turn * 0.2, sin(elapsed * 1.1) * 0.02);
    return down;
  };
  /** His parts that come away as he falls apart, his skull first, and how thick each lies, in his own metres. */
  const pieces = (k) => { const R = k.spiked; return [[R.head, 0], [R.chest, 0.7], [R.pelvis, 0.55], [R.axe, 0.2], [R.shield, 0.3], [R.cloth, 0.1], ...R.cloaks.map((n) => [n, 0.1]), ...[R.upperArm, R.forearm, R.hand, R.thigh, R.shin, R.foot].flatMap((two) => two.map((n) => [n, 0.3]))]; };
  BL.keepDraugr = { mesh, rig, pose, pieces, detail, DIMS, STRIDE, BOUND, CH, CUTS };
})();
