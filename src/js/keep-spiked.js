// The Spiked Skeletons of Cold Storj: the large one in the Frost Warden's arena and the small
// ones all through the caves beneath it (keep-beneath-foes.js); scene-keep.js `SPIKED_LARGE` and `SPIKED_SMALL` are their
// rules' page side, keep-foes-sim.js `spikedlarge` and `spikedsmall` the Keep object's. From the maintainer's reference
// clip: a skull for a face and horns, bare ribs over dark hide, spikes and iron on the shoulders, forearms and knees, a
// skull on the belt over a torn white cloth, all he wears in black, white and grey, and a great axe. The bone is the blue of Cold Storj's dice, glowing a
// little. The large one stands four times a blue Ooga's height to the crown of his skull; the small one is the same rig
// at 0.325 of the size, his armour's spikes and all his hides black (`PALETTES`). Each axe's head is a blade of ice.
//
// He is cut in flat facets, not voxels: `Cut` lays convex solids (tubes, spikes, slabs), each facet its own shade of
// its colour, in units of half his height, and `mesh[palette]` scales them to metres. Every part hangs from his root, none
// from another: `pose` says where his hips, his chest, the axe and his feet are, and bends each arm to its grip on the haft
// and each leg to its foot (`limb`), and answers whether a foot came down. A pose is a row of numbers (`CH`), eased from
// one to the next. He stands with the axe on his shoulder, comes on with it across him in both hands, and strikes the blue
// Ooga's chain of three as an axe is swung: a slash down across, a sweep back, and the axe heaved right up over his head
// and slammed into the ground. Nothing here allocates after `rig`.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild } = BL.scene, { cachedSteps } = BL.models, { quat } = BL.math;
  const { sin, cos, abs, min, max, hypot, sqrt, PI } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);
  // A blue Ooga stands 1.866 m (crew.js `bodyHeightOf`); he is drawn two units tall.
  const HEIGHT = 1.866 * 4, S = HEIGHT / 2;
  // His joints: the hips over the ground, a hip's and a shoulder's place about the middle, the chest's foot over the
  // hips, the shoulders and neck over that, and the lengths of an upper arm, a forearm to the fist, a thigh and a shin.
  const J = { hip: 0.94, hipX: 0.17, waist: 0.08, shoulderX: 0.37, shoulderY: 0.5, neck: 0.6, neckZ: 0.05, upper: 0.36, fore: 0.4, thigh: 0.46, shin: 0.45, ankle: 0.1 };
  const DIMS = { hip: J.hip * S, neck: (J.waist + J.neck) * S, height: HEIGHT };

  // ---------- his model ----------
  const IRON = [138, 138, 142], IRON_D = [92, 92, 96], IRON_DD = [60, 60, 64], CLOTH = [222, 222, 226], CLOTH_D = [150, 150, 155], VOID = [12, 12, 14];
  // Each one's own colours: the bone, the blue of the dice (keep-models.js `DIE_ICE`), and a shade under it; the armour's
  // spikes of bone (`SPIKE`, `SPIKE_D`) and of iron (`BARB`, `BARB_D`); and what he wears.
  const ICE = [86, 198, 249], ICE_D = [58, 152, 210];
  // The axe's ice: its body light and dark, and its edge, all but white; and how each blue and each ice glows.
  const FROST = [128, 208, 246], FROST_D = [44, 120, 196], EDGE = [226, 247, 255];
  // His eyes, lit: a deep electric blue in the dark of their pits, all but white at the middle.
  const EYE = [34, 112, 255], EYE_L = [176, 226, 255];
  const GLOW = new Map([[ICE, 0.3], [ICE_D, 0.3], [FROST, 0.4], [FROST_D, 0.34], [EDGE, 0.6], [EYE, 1], [EYE_L, 1]]);
  const PALETTES = {
    large: { BONE: ICE, BONE_D: ICE_D, SPIKE: ICE, SPIKE_D: ICE_D, BARB: IRON, BARB_D: IRON_D, HORN: [34, 34, 38], HORN_T: [150, 150, 155], HIDE: [58, 58, 62], HIDE_D: [34, 34, 37], TAN: [176, 176, 181], BELT: [24, 24, 27], FUR: [22, 22, 25], RAG: [204, 204, 209], BOOT: [44, 44, 48], WOOD: [52, 52, 56] },
    small: { BONE: ICE, BONE_D: ICE_D, SPIKE: [20, 20, 24], SPIKE_D: [14, 14, 17], BARB: [24, 24, 28], BARB_D: [16, 16, 20], HORN: [20, 20, 23], HORN_T: [38, 39, 44], HIDE: [28, 28, 32], HIDE_D: [18, 18, 21], TAN: [46, 46, 52], BELT: [22, 22, 26], FUR: [16, 16, 19], RAG: [40, 40, 45], BOOT: [24, 24, 27], WOOD: [26, 25, 28] }
  };
  let BONE, BONE_D, SPIKE, SPIKE_D, BARB, BARB_D, HORN, HORN_T, HIDE, HIDE_D, TAN, BELT, FUR, RAG, BOOT, WOOD;
  const wear = (P) => { ({ BONE, BONE_D, SPIKE, SPIKE_D, BARB, BARB_D, HORN, HORN_T, HIDE, HIDE_D, TAN, BELT, FUR, RAG, BOOT, WOOD } = P); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const hash = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1440662683); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  // A part being cut, `m` -1 for one seen in a mirror (his right side's, cut as the left's).
  const Cut = (m = 1) => {
    const verts = [], faces = [];
    let n = 0;
    // A convex solid: its points and its faces, each turned to face out of its middle and shaded `vary` either way.
    const solid = (pts, sides, color, vary = 0.09) => {
      const at = verts.length / 3, mid = [0, 0, 0];
      n++;
      for (const p of pts) { verts.push(p[0] * m * S, p[1] * S, p[2] * S); for (let c = 0; c < 3; c++) mid[c] += p[c] / pts.length; }
      sides.forEach((s, i) => {
        const nrm = cross(sub(pts[s[1]], pts[s[0]]), sub(pts[s[2]], pts[s[0]])), out = dot(nrm, sub(pts[s[0]], mid)) > 0, tone = 1 + (hash(n, i, 7) * 2 - 1) * vary, base = Array.isArray(color[0]) ? color[i % color.length] : color;
        faces.push({ i: (out === (m > 0) ? s : s.slice().reverse()).map((k) => k + at), color: base.map((v) => clamp(Math.round(v * tone), 0, 255)), emissive: GLOW.get(base) || 0 });
      });
    };
    // Rings of points, each joined to the next and the ends closed, one convex solid a length. `colors` one a length.
    const loft = (rings, color, vary) => {
      for (let r = 0; r + 1 < rings.length; r++) {
        const k = rings[r].length, sides = [];
        for (let i = 0; i < k; i++) { const j = (i + 1) % k; sides.push([i, j, k + j], [i, k + j, k + i]); }
        sides.push(Array.from({ length: k }, (_, i) => i), Array.from({ length: k }, (_, i) => k + i));
        solid([...rings[r], ...rings[r + 1]], sides, Array.isArray(color[0]) ? color[min(r, color.length - 1)] : color, vary);
      }
    };
    // A ring of `k` points about `c`, `rx` by `rz` across, in the plane square to `d` (straight up without one).
    const ring = (c, rx, rz, k = 7, d = [0, 1, 0], turn = 0.4) => {
      const y = unit(d), x = unit(abs(y[0]) > 0.9 ? cross(y, [0, 0, 1]) : cross(cross(y, [1, 0, 0]), y)), z = cross(x, y);
      return Array.from({ length: k }, (_, i) => { const a = turn + i / k * PI * 2, u = cos(a) * rx, v = sin(a) * rz; return [c[0] + x[0] * u + z[0] * v, c[1] + x[1] * u + z[1] * v, c[2] + x[2] * u + z[2] * v]; });
    };
    // A tube through `path` ([x, y, z, rx, rz]).
    const tube = (path, k, color, vary) => loft(path.map((p, i) => ring(p, p[3], p[4] === undefined ? p[3] : p[4], k, sub(path[min(i + 1, path.length - 1)], path[max(i - 1, 0)]))), color, vary);
    const spike = (at, d, long, r, color = SPIKE, k = 5) => {
      const u = unit(d), base = ring([at[0] - u[0] * 0.02, at[1] - u[1] * 0.02, at[2] - u[2] * 0.02], r, r, k, u), tip = [at[0] + u[0] * long, at[1] + u[1] * long, at[2] + u[2] * long];
      solid([...base, tip], [...base.map((_, i) => [i, (i + 1) % k, k]), base.map((_, i) => i)], color, 0.13);
    };
    // A flat convex outline `pts` (points in space) given `thick` along `d`, its face drawn in by `bevel` toward its middle.
    const slab = (pts, d, thick, color, bevel = 0) => {
      const u = unit(d), mid = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length), k = pts.length;
      const front = pts.map((p) => [0, 1, 2].map((c) => lerp(p[c], mid[c], bevel) + u[c] * thick));
      loft([pts, front], color);
      return k;
    };
    const box = (c, w, h, d, color, vary) => solid([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((s) => [c[0] + s[0] * w / 2, c[1] + s[1] * h / 2, c[2] + s[2] * d / 2]), [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]], color, vary);
    return { solid, loft, ring, tube, spike, slab, box, done: () => ({ verts, faces, lines: [] }) };
  };
  // A skull, its jaw's hinge at `o` and its size `s` (the head's 1, the belt's less), facing +z.
  const skull = (K, o, s, back = 1, lit = false) => {
    const P = (x, y, z) => [o[0] + x * s, o[1] + y * s, o[2] + z * s];
    const R = (y, rx, rz, z) => K.ring(P(0, y, z), rx * s, rz * s, 8, [0, 1, 0], PI / 8);
    K.loft([R(0.1, 0.105, 0.1 * back, 0), R(0.18, 0.135, 0.135 * back, 0), R(0.27, 0.13, 0.13 * back, -0.005), R(0.34, 0.085, 0.085 * back, -0.01), R(0.365, 0.03, 0.03 * back, -0.01)], BONE, 0.07);
    for (const m of [-1, 1]) {
      // The brow over each eye, slanted down to the nose; the eye's pit; the cheekbone; the jaw's corner.
      K.solid([P(m * 0.01, 0.2, 0.15), P(m * 0.125, 0.25, 0.1), P(m * 0.12, 0.285, 0.09), P(m * 0.01, 0.255, 0.128), P(m * 0.01, 0.2, 0.09), P(m * 0.125, 0.25, 0.05), P(m * 0.12, 0.285, 0.05), P(m * 0.01, 0.255, 0.08)], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [1, 2, 6, 5], [0, 3, 7, 4]], BONE, 0.05);
      K.slab([P(m * 0.022, 0.16, 0.115), P(m * 0.03, 0.198, 0.115), P(m * 0.112, 0.24, 0.085), P(m * 0.115, 0.185, 0.085), P(m * 0.075, 0.152, 0.1)], [0, 0, 1], 0.026 * s, VOID);
      if (lit) {
        K.slab([P(m * 0.033, 0.166, 0.126), P(m * 0.038, 0.194, 0.126), P(m * 0.102, 0.226, 0.1), P(m * 0.104, 0.188, 0.1), P(m * 0.073, 0.161, 0.113)], [0, 0, 1], 0.026 * s, EYE, 0);
        K.slab([P(m * 0.052, 0.177, 0.136), P(m * 0.056, 0.195, 0.134), P(m * 0.082, 0.207, 0.123), P(m * 0.081, 0.186, 0.124)], [0, 0, 1], 0.022 * s, EYE_L, 0);
      }
      K.solid([P(m * 0.04, 0.115, 0.13), P(m * 0.125, 0.15, 0.09), P(m * 0.13, 0.18, 0.075), P(m * 0.05, 0.155, 0.135), P(m * 0.05, 0.1, 0.07), P(m * 0.12, 0.13, 0.03), P(m * 0.13, 0.18, 0.03), P(m * 0.05, 0.155, 0.07)], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [1, 2, 6, 5], [0, 3, 7, 4]], BONE, 0.08);
      K.slab([P(m * 0.085, 0.02, 0.03), P(m * 0.12, 0.05, 0.03), P(m * 0.115, 0.12, 0.03), P(m * 0.085, 0.11, 0.03)], [0, 0, 1], 0.05 * s, BONE_D);
    }
    // The nose's two slits, the row of teeth with dark between them, and the chin.
    for (const m of [-1, 1]) K.slab([P(m * 0.003, 0.12, 0.128), P(m * 0.028, 0.12, 0.126), P(m * 0.006, 0.172, 0.128)], [0, 0, 1], 0.02 * s, VOID);
    K.box(P(0, 0.085, 0.075), 0.135 * s, 0.07 * s, 0.1 * s, BONE, 0.05);
    for (let i = -2; i <= 2; i++) K.box(P(i * 0.024, 0.068, 0.126), 0.006 * s, 0.04 * s, 0.006 * s, VOID);
    K.loft([K.ring(P(0, 0.05, 0.06), 0.085 * s, 0.075 * s, 6), K.ring(P(0, -0.01, 0.07), 0.066 * s, 0.056 * s, 6)], BONE, 0.07);
  };
  const PARTS = {
    // The hips' middle at the origin: the belt with its skull on an iron plate, front and small behind, and round his
    // sides rows of torn hide and rag.
    pelvis() {
      const K = Cut();
      K.tube([[0, -0.13, 0, 0.17, 0.13], [0, 0, 0, 0.22, 0.17], [0, 0.12, 0, 0.22, 0.165]], 8, HIDE_D);
      K.tube([[0, 0.035, 0, 0.25, 0.2], [0, 0.125, 0, 0.245, 0.195]], 10, BELT);
      for (const m of [-1, 1]) for (const [a, w] of [[0.85, 0.05], [1.9, 0.05]]) K.spike([m * sin(a) * 0.238, 0.08, cos(a) * 0.188], [m * sin(a), 0, cos(a)], 0.03, w * 0.55, BARB_D, 6);
      K.slab([[0, -0.15, 0.185], [0.12, -0.06, 0.185], [0.125, 0.12, 0.185], [0, 0.215, 0.185], [-0.125, 0.12, 0.185], [-0.12, -0.06, 0.185]], [0, 0, 1], 0.04, [IRON_D], 0.12);
      skull(K, [0, -0.075, 0.2], 0.72, 0.5);
      K.slab([[0, -0.1, -0.18], [0.1, -0.03, -0.18], [0.1, 0.1, -0.18], [0, 0.16, -0.18], [-0.1, 0.1, -0.18], [-0.1, -0.03, -0.18]], [0, 0, -1], 0.04, IRON_D, 0.12);
      // Three rows of tatters, the longest and darkest under the rest.
      for (const [row, count, r, top, long, tones] of [[0, 9, 0.205, 0.02, 0.4, [FUR, HIDE_D]], [1, 8, 0.23, 0.05, 0.29, [RAG, FUR, HIDE]], [2, 7, 0.25, 0.06, 0.19, [RAG, TAN, IRON]]]) for (const m of [-1, 1]) for (let i = 0; i < count; i++) {
        const a = 0.62 + i / (count - 1) * 1.95, h = hash(i, row, m + 3), sn = sin(a) * m, cs = cos(a), w = 0.045 + 0.02 * h, l = long * (0.75 + 0.45 * h), out = 0.07 + 0.05 * row * 0.5 + 0.03 * hash(i, row, 9), x = sn * r, z = cs * r * 0.82, tx = cs * m, tz = -sn * 0.82 * m;
        const at = (u, y, o) => [x + tx * u + sn * o, y, z + tz * u + cs * o * 0.82];
        K.slab([at(-w, top, 0), at(w, top, 0), at(w * 0.9, top - l * 0.6, out * 0.75), at(w * (h - 0.5), top - l, out), at(-w * 0.9, top - l * 0.5, out * 0.7)], [sn, 0.25, cs], 0.018, tones[(i + row) % tones.length]);
      }
      return K.done();
    },
    // The torn cloth, hung from the belt: three strips, an iron-grey strap either side and a string of bone beads.
    cloth() {
      const K = Cut(), strip = (x0, x1, l0, l1, z, c) => { for (let i = 0; i < 3; i++) { const a = i / 3, b = (i + 1) / 3, y0 = -l0 * a, y1 = -l1 * a, y2 = -l1 * b, y3 = -l0 * b, z0 = z + 0.03 * sin(a * 3), z1 = z + 0.03 * sin(b * 3); K.slab([[x0, y0, z0], [x1, y1, z0], [lerp(x1, (x0 + x1) / 2, b * b * 0.55), y2, z1], [lerp(x0, (x0 + x1) / 2, b * b * 0.2), y3, z1]], [0, 0, 1], 0.014, c); } };
      strip(-0.13, -0.045, 0.62, 0.5, 0, CLOTH); strip(-0.05, 0.055, 0.44, 0.52, 0.008, CLOTH_D); strip(0.05, 0.13, 0.4, 0.6, 0, CLOTH);
      strip(-0.055, 0.02, 0.4, 0.31, 0.016, CLOTH);
      for (const m of [-1, 1]) K.slab([[m * 0.07, 0, 0.03], [m * 0.1, 0, 0.03], [m * 0.1, -0.19, 0.04], [m * 0.07, -0.17, 0.04]], [0, 0, 1], 0.016, RAG);
      for (const [y, r] of [[-0.04, 0.022], [-0.1, 0.03]]) K.tube([[0, y - r, 0.045, r * 0.5], [0, y, 0.045, r], [0, y + r, 0.045, r * 0.5]], 6, BONE_D);
      return K.done();
    },
    back() {
      const K = Cut();
      for (const [x, l, c] of [[-0.075, 0.46, CLOTH_D], [0, 0.56, CLOTH], [0.075, 0.42, CLOTH_D]]) K.slab([[x - 0.045, 0, 0], [x + 0.045, 0, 0], [x + 0.035, -l * 0.7, 0], [x + 0.005, -l, 0], [x - 0.04, -l * 0.62, 0]], [0, 0, -1], 0.016, c);
      return K.done();
    },
    // The chest, its foot at the origin: dark hide drawn in at the waist, the ribs standing off it, the collar's
    // stumps, and crossed straps behind.
    chest() {
      const K = Cut();
      K.tube([[0, 0.0, 0, 0.19, 0.14], [0, 0.13, 0, 0.22, 0.155], [0, 0.32, 0, 0.33, 0.2], [0, 0.47, -0.01, 0.34, 0.2], [0, 0.57, -0.02, 0.2, 0.14], [0, 0.64, 0, 0.1, 0.1]], 10, [HIDE_D, HIDE, HIDE, HIDE_D, HIDE_D]);
      // The breastbone, then five ribs a side, each a bar out round the front and one back along the flank.
      K.slab([[-0.032, 0.17, 0.18], [0.032, 0.17, 0.18], [0.042, 0.5, 0.2], [-0.042, 0.5, 0.2]], [0, 0, 1], 0.05, BONE, 0.12);
      for (const m of [-1, 1]) {
        [[0.445, 0.025, 0.24], [0.375, 0.0, 0.26], [0.305, -0.03, 0.255], [0.235, -0.07, 0.225], [0.175, -0.105, 0.17]].forEach(([y, drop, wide], i) => {
          const r = 0.024 - i * 0.001, a = [m * 0.02, y, 0.215 - i * 0.004], b = [m * wide * 0.62, y + drop * 0.35 + 0.012, 0.205 - i * 0.006], c = [m * wide, y + drop, 0.13 - i * 0.004], e = [m * (wide + 0.05), y + drop * 1.1, 0.0];
          K.tube([[...a, r, r], [...b, r * 1.08, r], [...c, r, r], [...e, r * 0.7, r * 0.7]], 5, BONE, 0.08);
        });
        for (const [x, l] of [[0.075, 0.07], [0.125, 0.085], [0.18, 0.075]]) K.tube([[m * x, 0.5, 0.19 - x * 0.2, 0.018], [m * x * 1.05, 0.5 + l, 0.175 - x * 0.2, 0.013]], 5, BONE_D);
        K.slab([[m * -0.2, 0.12, -0.17], [m * -0.13, 0.08, -0.17], [m * 0.27, 0.46, -0.215], [m * 0.21, 0.51, -0.215]], [0, 0, -1], 0.025, BELT);
      }
      return K.done();
    },
    // His skull, the neck at the origin, and a horn out from each temple, up and in.
    head() {
      const K = Cut();
      K.tube([[0, -0.05, -0.01, 0.1, 0.1], [0, 0.09, -0.01, 0.1, 0.09]], 7, HIDE_D);
      // 0.38 of skull over a neck at 1.62: its crown two units up.
      skull(K, [0, 0.015, 0.02], 1, 1, true);
      for (const m of [-1, 1]) {
        K.tube([[m * 0.1, 0.235, 0, 0.055], [m * 0.17, 0.235, 0, 0.05]], 6, IRON);
        K.tube([[m * 0.16, 0.235, 0, 0.046], [m * 0.27, 0.245, 0, 0.046], [m * 0.315, 0.33, 0.01, 0.04], [m * 0.3, 0.42, 0.02, 0.028], [m * 0.19, 0.49, 0.03, 0.003]], 6, [HORN, HORN, HORN_T, HORN_T]);
      }
      return K.done();
    },
    // A shoulder's plate, the shoulder at the origin: an iron collar standing at the neck, a bone dome with its
    // spikes, and an iron skirt below.
    pauldron(m) {
      const K = Cut(m);
      K.slab([[-0.13, -0.13, 0.17], [-0.13, 0.17, 0.16], [-0.13, 0.21, 0], [-0.13, 0.17, -0.16], [-0.13, -0.13, -0.17]], [1, 0, 0], 0.055, IRON_D, 0.03);
      K.loft([K.ring([0.05, -0.09, 0], 0.19, 0.205, 8), K.ring([0.05, 0.03, 0], 0.18, 0.19, 8), K.ring([0.02, 0.13, 0], 0.125, 0.14, 8), K.ring([-0.02, 0.175, 0], 0.06, 0.07, 8)], [BONE_D, BONE, BONE], 0.1);
      K.loft([K.ring([0.075, -0.17, 0], 0.215, 0.215, 8), K.ring([0.06, -0.08, 0], 0.205, 0.215, 8)], [[IRON_D, IRON, IRON_DD]], 0.1);
      K.spike([0.03, 0.12, 0.05], [0.22, 1, 0.1], 0.27, 0.05, [SPIKE, BARB_D]); K.spike([0.14, 0.09, 0.03], [0.85, 0.8, 0.12], 0.25, 0.045); K.spike([0.21, 0.0, 0.04], [1, 0.25, 0.1], 0.19, 0.035);
      K.spike([0.1, 0.03, 0.15], [0.35, 0.3, 1], 0.12, 0.034, [SPIKE, BARB_D]); K.spike([-0.02, 0.05, 0.15], [-0.05, 0.25, 1], 0.08, 0.026, SPIKE_D); K.spike([0.13, 0.06, -0.12], [0.6, 0.6, -0.8], 0.19, 0.036); K.spike([0.02, 0.06, -0.15], [0, 0.35, -1], 0.13, 0.034, [SPIKE, BARB_D]);
      K.tube([[0.04, -0.14, 0.215, 0.016], [0.05, -0.26, 0.2, 0.012]], 5, BONE_D);
      return K.done();
    },
    // An arm's and a leg's lengths hang down -y from their joints, their fronts +z.
    upperArm(m) {
      const K = Cut(m);
      K.tube([[0, 0.02, 0, 0.1], [0, -0.13, 0, 0.115], [0, -0.27, 0, 0.09], [0, -0.38, 0, 0.082]], 7, [HIDE_D, HIDE, TAN]);
      return K.done();
    },
    // The forearm: hide and wraps under an iron guard down its outer side, spiked; and the fist.
    forearm(m) {
      const K = Cut(m), y = -J.fore;
      K.tube([[0, 0.03, 0, 0.08], [0, -0.1, 0, 0.1], [0, -0.22, 0, 0.088], [0, -0.32, 0, 0.07]], 7, [HIDE, TAN, HIDE]);
      K.slab([[0.07, 0.05, 0.115], [0.07, 0.05, -0.115], [0.07, -0.3, -0.1], [0.07, -0.3, 0.1]], [1, 0, 0], 0.075, [IRON], 0.16);
      K.slab([[0.065, 0.03, 0.11], [0.065, -0.28, 0.095], [-0.05, -0.25, 0.1], [-0.05, 0.0, 0.115]], [0, 0, 1], 0.03, IRON_D, 0.08);
      for (const [py, l] of [[0.0, 0.13], [-0.11, 0.17], [-0.21, 0.13]]) K.spike([0.14, py, 0.02], [1, 0.45, 0.1], l, 0.036, [SPIKE, BARB]);
      K.spike([0.12, -0.06, -0.07], [0.7, 0.3, -0.8], 0.11, 0.03, BARB); K.spike([0.12, -0.19, -0.06], [0.7, 0.3, -0.8], 0.1, 0.03, BARB);
      K.box([0, y, 0], 0.16, 0.16, 0.13, HIDE);
      for (let i = 0; i < 4; i++) K.box([-0.005, y + 0.06 - i * 0.041, 0.062], 0.15, 0.036, 0.06, HIDE, 0.16);
      K.box([-0.08, y + 0.03, 0.045], 0.05, 0.07, 0.09, HIDE_D);
      return K.done();
    },
    thigh(m) {
      const K = Cut(m);
      K.tube([[0, 0.04, 0, 0.12], [0, -0.14, 0, 0.13], [0, -0.32, 0, 0.108], [0, -0.47, 0, 0.09]], 7, [HIDE_D, HIDE, HIDE]);
      K.slab([[-0.05, -0.2, 0.09], [0.06, -0.18, 0.09], [0.075, -0.32, 0.075], [-0.03, -0.35, 0.075]], [0, 0, 1], 0.035, TAN);
      return K.done();
    },
    // The knee at the origin: an iron cap over it drawn to points, the boot's leg, and an iron ring at the ankle.
    shin(m) {
      const K = Cut(m);
      K.tube([[0, 0.03, -0.01, 0.1], [0, -0.16, -0.01, 0.115], [0, -0.3, 0, 0.09], [0, -0.47, 0, 0.095]], 7, [HIDE_D, BOOT, BOOT]);
      const peak = [0, 0.03, 0.2], rim = [[0, 0.15, 0.1], [0.13, 0.12, 0.06], [0.17, 0.0, 0.04], [0.11, -0.13, 0.08], [0, -0.17, 0.12], [-0.11, -0.13, 0.08], [-0.17, 0.0, 0.04], [-0.13, 0.12, 0.06]];
      K.solid([...rim, peak, [0, 0, -0.03]], [...rim.map((_, i) => [i, (i + 1) % 8, 8]), ...rim.map((_, i) => [i, (i + 1) % 8, 9])], [IRON, IRON_D, IRON_D, IRON_DD, IRON_DD, IRON_D, IRON_D, IRON], 0.12);
      K.spike([0.13, 0.1, 0.05], [0.6, 1, 0.1], 0.14, 0.036, SPIKE_D); K.spike([-0.13, 0.1, 0.05], [-0.6, 1, 0.1], 0.1, 0.034, BARB); K.spike([0.15, -0.03, 0.03], [1, 0.05, 0.1], 0.09, 0.034, BARB_D); K.spike([0.1, -0.13, 0.07], [0.8, -0.35, 0.3], 0.08, 0.03, BARB_D);
      K.loft([K.ring([0, -0.36, 0], 0.125, 0.125, 7), K.ring([0, -0.29, 0], 0.135, 0.135, 7)], [IRON_DD], 0.14);
      for (const a of [0.2, 1.6, -1.2]) K.spike([sin(a) * 0.125, -0.325, cos(a) * 0.125], [sin(a), 0.05, cos(a)], 0.07, 0.028, BARB_D);
      return K.done();
    },
    foot(m) {
      const K = Cut(m), y = -J.ankle;
      K.loft([[[-0.12, y, -0.13], [0.12, y, -0.13], [0.15, y, 0.2], [0.08, y, 0.27], [-0.08, y, 0.27], [-0.14, y, 0.2]], [[-0.115, y + 0.05, -0.125], [0.115, y + 0.05, -0.125], [0.14, y + 0.06, 0.18], [0.075, y + 0.06, 0.245], [-0.075, y + 0.06, 0.245], [-0.13, y + 0.06, 0.18]], [[-0.085, 0.05, -0.095], [0.085, 0.05, -0.095], [0.09, 0.03, 0.08], [0.05, 0.02, 0.12], [-0.05, 0.02, 0.12], [-0.09, 0.03, 0.08]]], [HIDE_D, BOOT], 0.1);
      return K.done();
    },
    // The axe, its haft up +y with the right hand's grip at the origin and its blade toward +z: a wrapped haft shod
    // in ice, frozen into a head of it with a spike atop and one behind, and the long crescent of the blade, clear at its
    // edge, broken shards standing off its back and icicles hung under it.
    axe() {
      const K = Cut(), H = AXE.head;
      K.tube([[0, AXE.foot + 0.12, 0, 0.032], [0, H + 0.12, 0, 0.034]], 7, WOOD);
      K.tube([[0, AXE.foot, 0, 0.042], [0, AXE.foot + 0.15, 0, 0.05]], 6, FROST_D);
      for (const [y, c] of [[AXE.foot + 0.18, TAN], [AXE.foot + 0.26, WOOD], [-0.16, TAN], [0.17, TAN], [0.25, WOOD], [0.5, TAN], [0.57, WOOD]]) K.tube([[0, y - 0.022, 0.006, 0.046], [0, y + 0.03, -0.006, 0.043]], 6, c, 0.14);
      K.tube([[0, H - 0.12, 0, 0.062], [0, H + 0.12, 0, 0.066]], 6, FROST_D, 0.2);
      K.tube([[0, H + 0.12, 0, 0.05], [0, H + 0.17, 0, 0.048]], 6, WOOD); K.spike([0, H + 0.17, 0], [0, 1, 0], 0.18, 0.05, FROST);
      K.spike([0, H + 0.03, -0.05], [0, 0.1, -1], 0.24, 0.05, [FROST, FROST_D]); K.spike([0.01, H + 0.09, -0.04], [0.1, 0.7, -1], 0.15, 0.035, FROST); K.spike([-0.01, H - 0.05, -0.04], [-0.1, -0.5, -1], 0.13, 0.034, FROST_D);
      for (const [y, z, l] of [[-0.3, 0.29, 0.15], [-0.22, 0.2, 0.11], [-0.13, 0.1, 0.13]]) K.spike([0, H + y, z], [0, -1, -0.08], l, 0.022, FROST);
      K.spike([0, H + 0.3, 0.2], [0, 1, -0.35], 0.13, 0.03, FROST);
      // The blade: wedge after wedge up the crescent, thick at the eye and nothing at its edge.
      const inner = [[-0.33, 0.27], [-0.17, 0.13], [-0.09, 0.045], [0.09, 0.045], [0.17, 0.13], [0.36, 0.2]], bend = [[-0.44, 0.3], [-0.27, 0.33], [-0.1, 0.325], [0.1, 0.325], [0.27, 0.315], [0.44, 0.255]], outer = [[-0.47, 0.31], [-0.29, 0.4], [-0.1, 0.42], [0.1, 0.42], [0.29, 0.39], [0.5, 0.25]];
      const at = (p, x) => [x, H + p[0], p[1]];
      for (let i = 0; i < 5; i++) {
        const t0 = [0.012, 0.028, 0.045, 0.045, 0.028, 0.012][i], t1 = [0.012, 0.028, 0.045, 0.045, 0.028, 0.012][i + 1], u = [0.006, 0.018, 0.022, 0.022, 0.018, 0.006][i], v = [0.006, 0.018, 0.022, 0.022, 0.018, 0.006][i + 1];
        K.loft([[at(inner[i], -t0), at(inner[i + 1], -t1), at(inner[i + 1], t1), at(inner[i], t0)], [at(bend[i], -u), at(bend[i + 1], -v), at(bend[i + 1], v), at(bend[i], u)]], i & 1 ? FROST : FROST_D, 0.16);
        K.loft([[at(bend[i], -u), at(bend[i + 1], -v), at(bend[i + 1], v), at(bend[i], u)], [at(outer[i], -0.002), at(outer[i + 1], -0.002), at(outer[i + 1], 0.002), at(outer[i], 0.002)]], EDGE, 0.08);
      }
      return K.done();
    }
  };
  // The axe along its haft from the right hand's grip: its foot, and the middle of its head.
  const AXE = { foot: -0.5, head: 0.82 };
  const SIDED = ["pauldron", "upperArm", "forearm", "thigh", "shin", "foot"];
  /** His parts' geometry by palette, in the large one's metres, each about its own joint; a sided part's `[his left, his
   *  right]`. */
  const cut = (palette) => cachedSteps(function* (slice) {
    const out = {};
    for (const name of Object.keys(PARTS)) {
      wear(PALETTES[palette]);
      out[name] = SIDED.includes(name) ? [PARTS[name](1), PARTS[name](-1)] : PARTS[name]();
      if (slice) yield* BL.buildTasks.pause(slice);
    }
    return out;
  });
  const mesh = { large: cut("large"), small: cut("small") };

  // ---------- his poses ----------
  // What a pose says: where the right hand holds (`G`) and the haft's way to its head (`D`) and its blade's (`E`), how
  // far down the haft the left hand holds (`left`) and whether it does (`two`, else it hangs), how far the hips sink
  // (`sink`) and go forward (`push`), the chest's lean forward and turn to his left, the head's nod, and how much wider he
  // stands.
  const CH = { G: 0, D: 3, E: 6, left: 9, two: 10, sink: 11, push: 12, lean: 13, turn: 14, nod: 15, wide: 16 }, N = 17;
  const P = (...v) => Float64Array.from(v);
  const REST = P(-0.6, 1.36, 0.24, 0.6, 0.6, -0.52, -0.2, 0.75, 0.6, -0.35, 0, 0.02, 0, 0.03, -0.1, 0.0, 0);
  const READY = P(-0.32, 1.0, 0.42, -0.6, 0.74, 0.3, -0.3, 0.1, 0.95, -0.36, 1, 0.07, 0, 0.16, -0.18, -0.08, 0.02);
  // The slash: drawn back over his right shoulder, down across him, and through past his left hip.
  const DRAWN = P(-0.42, 1.5, 0.12, -0.3, 0.72, -0.62, -0.2, 0.7, 0.7, -0.3, 1, 0.03, -0.05, -0.08, -0.6, 0.05, 0.02);
  const ACROSS = P(0.0, 1.05, 0.6, 0.25, -0.12, 0.96, 0.75, -0.62, -0.2, -0.32, 1, 0.12, 0.08, 0.36, 0.3, -0.2, 0.06);
  const THROUGH = P(0.22, 1.0, 0.42, 0.9, -0.12, 0.42, 0.45, -0.1, -0.9, -0.3, 1, 0.12, 0.06, 0.28, 0.75, -0.15, 0.06);
  // The sweep: from there flat back across before him and out to his right.
  const LOW = P(0.24, 1.02, 0.4, 0.95, 0.02, 0.3, -0.3, 0, 0.95, -0.3, 1, 0.1, 0, 0.2, 0.85, -0.1, 0.06);
  const FRONT = P(-0.05, 1.04, 0.62, 0.0, -0.04, 1, -1, 0, 0, -0.32, 1, 0.12, 0.05, 0.26, -0.05, -0.15, 0.06);
  const WIDE = P(-0.4, 1.06, 0.36, -0.95, 0.04, 0.3, -0.3, 0, -0.95, -0.3, 1, 0.1, 0.02, 0.18, -0.65, -0.1, 0.06);
  // The slam: the axe hung down behind his head, up over it, and into the ground before him.
  const RAISED = P(-0.08, 2.04, 0.02, 0.22, -0.12, -0.96, 0, 0.99, -0.12, -0.24, 1, -0.02, -0.04, -0.2, 0.0, 0.12, 0.06);
  const OVER = P(-0.08, 1.95, 0.42, 0, 0.8, 0.6, 0, -0.6, 0.8, -0.26, 1, 0.02, 0.04, 0.12, 0, -0.05, 0.08);
  const DOWN = P(-0.1, 0.72, 0.86, -0.08, -0.36, 0.93, 0, -0.93, -0.36, -0.28, 1, 0.24, 0.06, 0.72, 0.02, -0.5, 0.14);
  // The chain, each cut `[how far through it, the pose by then]`, from wherever he was as it began, back to `READY`.
  // The blow lands on the third (`at`, keep-foes-sim.js `spikedlarge`): a level 2 sword's shares of its cuts.
  const CUTS = [
    [[0.3, DRAWN], [0.48, ACROSS], [0.68, THROUGH], [1, LOW]],
    [[0.24, LOW], [0.48, FRONT], [0.7, WIDE], [1, READY]],
    [[0.2, RAISED], [0.31, RAISED], [0.37, OVER], [0.416, DOWN], [0.72, DOWN], [1, READY]]
  ];
  // His step: how far a foot comes forward of him and goes back, how high it lifts, how wide he stands. `STRIDE`, the
  // turn of his stride a metre, keeps the foot on the ground where it is as he passes over it.
  const STEP = { long: 0.33, lift: 0.15, wide: 0.34, ahead: 0.05 }, STRIDE = PI / 2 / (STEP.long * S);
  const TMP = new Float64Array(N), A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], V = [0, 0, 0], QA = quat.create(), QB = quat.create();
  // Into `q`, the turn that takes +y along (yx, yy, yz) and +z as near (zx, zy, zz) as that lets it.
  const frame = (q, yx, yy, yz, zx, zy, zz) => {
    let l = hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l;
    const d = zx * yx + zy * yy + zz * yz; zx -= yx * d; zy -= yy * d; zz -= yz * d;
    l = hypot(zx, zy, zz);
    if (l < 1e-5) { zx = 0; zy = -yz; zz = yy; l = hypot(zy, zz); if (l < 1e-5) { zx = 1; zy = zz = 0; l = 1; } }
    zx /= l; zy /= l; zz /= l;
    const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx, t = xx + yy + zz;
    if (t > 0) { const s = sqrt(t + 1) * 2; q[3] = s / 4; q[0] = (yz - zy) / s; q[1] = (zx - xz) / s; q[2] = (xy - yx) / s; }
    else if (xx > yy && xx > zz) { const s = sqrt(1 + xx - yy - zz) * 2; q[3] = (yz - zy) / s; q[0] = s / 4; q[1] = (yx + xy) / s; q[2] = (zx + xz) / s; }
    else if (yy > zz) { const s = sqrt(1 + yy - xx - zz) * 2; q[3] = (zx - xz) / s; q[0] = (yx + xy) / s; q[1] = s / 4; q[2] = (zy + yz) / s; }
    else { const s = sqrt(1 + zz - xx - yy) * 2; q[3] = (xy - yx) / s; q[0] = (zx + xz) / s; q[1] = (zy + yz) / s; q[2] = s / 4; }
  };
  const put = (node, p) => { node.position.x = p[0] * S; node.position.y = p[1] * S; node.position.z = p[2] * S; };
  // A limb of two lengths, `one` hung at `from` and `two` off it, bent so its end is at `to` (or as near as it
  // reaches), its joint toward (px, py, pz), its lengths' fronts (fx, fy, fz)'s way.
  const limb = (one, two, l1, l2, from, to, px, py, pz, fx, fy, fz) => {
    let dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
    const far = hypot(dx, dy, dz) || 1e-6, d = clamp(far, abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    dx /= far; dy /= far; dz /= far;
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), side = sqrt(max(0, l1 * l1 - along * along)), k = px * dx + py * dy + pz * dz;
    px -= dx * k; py -= dy * k; pz -= dz * k;
    const l = hypot(px, py, pz) || 1;
    V[0] = from[0] + dx * along + px / l * side; V[1] = from[1] + dy * along + py / l * side; V[2] = from[2] + dz * along + pz / l * side;
    put(one, from); put(two, V);
    frame(one.quaternion, from[0] - V[0], from[1] - V[1], from[2] - V[2], fx, fy, fz);
    frame(two.quaternion, V[0] - from[0] - dx * d, V[1] - from[1] - dy * d, V[2] - from[2] - dz * d, fx, fy, fz);
  };
  // His legs, for a rig `R` whose hips are at (hx, hy, hz) and `hipX` apart, `phase` through his stride, `amp` how much of
  // one he takes and `run` how near a run it is: each foot on the ground while it bears him, passing back under him, and
  // lifted forward again. True as a foot comes down. keep-draugr.js walks by it too.
  const legs = (R, phase, amp, run, wider, hx, hy, hz, hipX) => {
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, turnOf = ((phase / (PI * 2) + (i ? 0.5 : 0)) % 1 + 1) % 1, bears = turnOf < 0.5, u = bears ? turnOf * 2 : turnOf * 2 - 1;
      const z = (bears ? 1 - 2 * u : 2 * smooth(u) - 1) * STEP.long * amp, up = bears ? 0 : sin(PI * u) * STEP.lift * amp * (1 + 0.5 * run), wide = STEP.wide * (1 - 0.25 * amp) + wider;
      quat.rotateVec(V, R.pelvis.quaternion, m * hipX, -0.04, 0); B[0] = hx + V[0]; B[1] = hy + V[1]; B[2] = hz + V[2];
      A[0] = m * wide; A[1] = J.ankle + up; A[2] = z + (i ? -1 : 1) * STEP.ahead * (1 - amp);
      limb(R.thigh[i], R.shin[i], J.thigh, J.shin, B, A, m * 0.35, 0.1, 1, m * 0.3, 0.2, 1);
      // The foot stays at the shin's end, wherever the leg could reach to.
      quat.rotateVec(V, R.shin[i].quaternion, 0, -J.shin * S, 0);
      R.foot[i].position.x = R.shin[i].position.x + V[0]; R.foot[i].position.y = R.shin[i].position.y + V[1]; R.foot[i].position.z = R.shin[i].position.z + V[2];
      quat.fromEuler(R.foot[i].quaternion, bears ? 0 : (u < 0.5 ? 0.5 : -0.25) * sin(PI * 2 * min(u, 1 - u)) * amp, m * 0.3 * (1 - 0.5 * amp), 0);
    }
    const step = Math.floor(phase / PI), down = step !== R.step && amp > 0.4;
    R.step = step;
    return down;
  };

  // The run of the Spiked Skeletons, the Draugr and the Skull Ogre, from foot to foot with both off the ground between. A foot
  // bears him for `bears` of a stride, passing from `fore` before his hips to `aft` behind them, its heel coming up
  // `heel` as it pushes off; the rest it is in the air, by `AIR`: how far through that, where it is before him, how high,
  // and how its toes point (down is more). His hips sink `dip` over the foot that bears him and rise `leap` between. His
  // arms swing against his legs from the shoulder, `arm` rad either way of `hang`, `lead` ahead of them, elbows bent, the
  // right, with the axe, `less` of that.
  const RUN = { bears: 0.3, fore: 0.38, aft: 0.5, heel: 0.125, dip: 0.12, leap: 0.085, lead: 0.35, arm: 0.95, hang: -0.1, less: 0.72 };
  const AIR = [[0, -RUN.aft, RUN.heel, 0.4], [0.26, -0.6, 0.36, 1.05], [0.5, -0.12, 0.4, 0.55], [0.76, 0.54, 0.3, -0.15], [0.9, 0.53, 0.12, -0.2], [1, RUN.fore, 0, 0]];
  // How many times as far a running stride takes him as a walking one (scene-keep.js `strideOf` turns his legs over that
  // much slower, so his feet still hold the ground).
  const BOUND = (RUN.fore + RUN.aft) / RUN.bears / (2 * PI / (STRIDE * S));
  // Where a foot `turnOf` through that stride is, into `F`: before his hips, over the ground, its toes' way.
  const F = [0, 0, 0];
  const runFoot = (turnOf) => {
    if (turnOf < RUN.bears) { const u = turnOf / RUN.bears, off = smooth(clamp((u - 0.62) / 0.38, 0, 1)); F[0] = lerp(RUN.fore, -RUN.aft, u); F[1] = RUN.heel * off; F[2] = AIR[0][3] * off; return; }
    const u = (turnOf - RUN.bears) / (1 - RUN.bears), n = AIR.length - 1;
    let i = 0; while (i < n - 1 && u > AIR[i + 1][0]) i++;
    const a = AIR[max(0, i - 1)], b = AIR[i], c = AIR[i + 1], d = AIR[min(n, i + 2)], h = c[0] - b[0], t = (u - b[0]) / h, t2 = t * t, t3 = t2 * t;
    for (let k = 0; k < 3; k++) { const m0 = i ? (c[k + 1] - a[k + 1]) / (c[0] - a[0]) * h : 0, m1 = i < n - 1 ? (d[k + 1] - b[k + 1]) / (d[0] - b[0]) * h : 0; F[k] = (2 * t3 - 3 * t2 + 1) * b[k + 1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k + 1] + (t3 - t2) * m1; }
  };
  // The legs of `R` taken `w` of the way from the walk they are in (`legs`) to that run, his hips at (hx, hy, hz) and
  // `hipX` apart, his feet `wide`.
  const bound = (R, phase, w, hx, hy, hz, hipX, wide) => {
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, foot = R.foot[i];
      runFoot(((phase / (PI * 2) + (i ? 0.5 : 0)) % 1 + 1) % 1);
      quat.rotateVec(V, R.pelvis.quaternion, m * hipX, -0.04, 0); B[0] = hx + V[0]; B[1] = hy + V[1]; B[2] = hz + V[2];
      A[0] = lerp(foot.position.x / S, m * wide, w); A[1] = lerp(foot.position.y / S, J.ankle + F[1], w); A[2] = lerp(foot.position.z / S, hz + F[0], w);
      limb(R.thigh[i], R.shin[i], J.thigh, J.shin, B, A, m * 0.22, 0.1, 1, m * 0.15, 0.2, 1);
      quat.rotateVec(V, R.shin[i].quaternion, 0, -J.shin * S, 0);
      foot.position.x = R.shin[i].position.x + V[0]; foot.position.y = R.shin[i].position.y + V[1]; foot.position.z = R.shin[i].position.z + V[2];
      quat.fromEuler(QA, F[2], m * 0.1, 0);
      const q = foot.quaternion, near = q[0] * QA[0] + q[1] * QA[1] + q[2] * QA[2] + q[3] * QA[3] < 0 ? -1 : 1;
      for (let c = 0; c < 4; c++) q[c] = lerp(q[c], QA[c] * near, w);
      quat.normalize(q);
    }
  };
  // A hand `to` taken `w` of the way to where that run swings it, `f` (-1 to 1) how far forward and `share` of the whole
  // swing: the upper arm from the shoulder `from`, and the forearm bent up before it, further as it comes forward.
  // Returns the forearm's angle forward of straight down.
  const runArm = (to, from, m, f, share, w, upper, fore) => {
    const a = RUN.hang + RUN.arm * share * f, b = a + 1.34 + 0.08 * f;
    to[0] = lerp(to[0], from[0] + m * (0.13 - 0.05 * f), w); to[1] = lerp(to[1], from[1] - cos(a) * upper + -cos(b) * fore, w); to[2] = lerp(to[2], from[2] + sin(a) * upper + sin(b) * fore, w);
    return b;
  };
  const mixPose = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; };

  /** An enemy `k` (scene-keep.js `foeWorld`) given his body under its root, in `palette`: `k.body` is his chest, `k.spiked` his rig. */
  const rig = (k, palette) => {
    const M = mesh[palette](), part = (geometry) => { const n = createNode({ geometry, quaternion: quat.create() }); addChild(k.root, n); return n; };
    const pair = (name) => [part(M[name][0]), part(M[name][1])];
    const R = k.spiked = { now: Float64Array.from(REST), from: Float64Array.from(REST), swing: -1, cut: 0, amp: 0, look: 0, sway: 0, step: 0, arms: 0,
      pelvis: part(M.pelvis), cloth: part(M.cloth), back: part(M.back), chest: part(M.chest), head: part(M.head), axe: part(M.axe),
      pauldron: pair("pauldron"), upperArm: pair("upperArm"), forearm: pair("forearm"), thigh: pair("thigh"), shin: pair("shin"), foot: pair("foot") };
    k.body = R.chest; k.head = R.head;
    pose(k, 0, 0, false, 0);
  };
  /** His pose this frame from what `k` does: `dt` s on, `elapsed` s in; `hunting`, whether he is after someone, `look`
   *  how far round to his left of the way he faces they are, and `reel` (0 to 1) how hard he rocks from a blow. True as a foot comes
   *  down in a stride. */
  const pose = (k, dt, elapsed, hunting, look, reel = 0) => {
    const R = k.spiked, Q = R.now, run = clamp((k.v - k.S.walk) / (k.S.run - k.S.walk), 0, 1);
    R.amp += (min(1, k.v / 1.6) - R.amp) * min(1, dt * 8);
    if (k.swing >= 0) {
      // A cut starts from wherever he is; through it, from one key to the next.
      if (R.swing < 0 || R.cut !== k.cut || k.swing < R.swing) { R.from.set(Q); R.cut = k.cut; }
      const keys = CUTS[k.cut], w = min(1, k.swing);
      let a = R.from, t0 = 0, i = 0;
      while (i < keys.length - 1 && w > keys[i][0]) { t0 = keys[i][0]; a = keys[i][1]; i++; }
      mixPose(Q, a, keys[i][1], smooth(clamp((w - t0) / (keys[i][0] - t0), 0, 1)));
    } else {
      mixPose(TMP, Q, hunting || R.amp > 0.6 && run > 0.3 ? READY : REST, min(1, dt * 5));
      Q.set(TMP);
    }
    R.swing = k.swing;
    const sn = sin(k.phase), cs = cos(k.phase), amp = R.amp, breath = sin(elapsed * 1.5), idle = 1 - amp;
    // The hips: down with the pose, sinking and rising twice a stride and swaying over the foot that bears him.
    // At a run he sinks on a foot and springs off it: `w` is how much of a run it is, `s` how far through a step, and
    // `pump` which way his arms and shoulders go, 1 the right arm full forward, with the left leg.
    const w = smooth(run) * amp, s = ((k.phase / PI) % 1 + 1) % 1, on = RUN.bears * 2, pump = cos(k.phase + RUN.lead);
    const hx = -cs * 0.03 * amp * (1 - 0.6 * w) + sin(elapsed * 0.6) * 0.008 * idle, hz = Q[CH.push];
    const hy = J.hip - 0.05 - Q[CH.sink] - 0.035 * amp + breath * 0.004 + abs(cs) * 0.04 * amp * (1 - w) + (0.015 + (s < on ? -RUN.dip * sin(PI * s / on) : RUN.leap * sin(PI * (s - on) / (1 - on)))) * w;
    const lean = Q[CH.lean] + run * 0.2 + breath * 0.01 * idle - reel * 0.34, turn = Q[CH.turn] * (1 - 0.8 * R.arms) - sn * 0.12 * amp * (1 - w) + pump * 0.3 * w, roll = cs * 0.04 * amp;
    A[0] = hx; A[1] = hy; A[2] = hz;
    put(R.pelvis, A); quat.fromEuler(R.pelvis.quaternion, lean * 0.25, sn * 0.1 * amp * (1 - w) + turn * 0.2 - pump * 0.24 * w, -roll);
    // The chest over them, then the head, which keeps its eyes on whoever he is after.
    quat.fromEuler(R.chest.quaternion, lean, turn, roll);
    quat.rotateVec(V, R.pelvis.quaternion, 0, J.waist, 0); C[0] = hx + V[0]; C[1] = hy + V[1]; C[2] = hz + V[2];
    put(R.chest, C);
    quat.rotateVec(V, R.chest.quaternion, 0, J.neck, J.neckZ); B[0] = C[0] + V[0]; B[1] = C[1] + V[1]; B[2] = C[2] + V[2];
    put(R.head, B);
    const want = hunting ? clamp(look, -1, 1) : sin(elapsed * 0.37) * 0.3 * idle;
    R.look += (want - R.look) * min(1, dt * 4);
    quat.fromEuler(R.head.quaternion, lean + Q[CH.nod] + (hunting ? 0.12 : 0) + sin(elapsed * 0.9) * 0.02, turn * 0.35 + R.look, 0);
    // The axe, where the pose holds it, riding the hips' rise and fall.
    const bob = hy - (J.hip - 0.05 - Q[CH.sink]);
    A[0] = Q[0] + hx * 0.6; A[1] = Q[1] + bob * 0.8; A[2] = Q[2] - sn * 0.03 * amp;
    const dl = hypot(Q[3], Q[4], Q[5]) || 1, ux = Q[3] / dl, uy = Q[4] / dl, uz = Q[5] / dl;
    // The arms: each shoulder by the chest, bent to its grip; the left, with no grip, hanging and swinging.
    // At a run, but while he strikes, the left lets go and both swing with his stride.
    R.arms += ((k.swing < 0 ? w : 0) - R.arms) * min(1, dt * 11);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, two = i ? 1 : Q[CH.two], g = i ? 0 : Q[CH.left];
      quat.rotateVec(V, R.chest.quaternion, m * J.shoulderX, J.shoulderY, 0); B[0] = C[0] + V[0]; B[1] = C[1] + V[1]; B[2] = C[2] + V[2];
      const hang = 1 - two, swing = -sn * (0.2 + 0.2 * run) * amp;
      C[0] = (A[0] + ux * g) * two + (B[0] + m * 0.24) * hang; C[1] = (A[1] + uy * g) * two + (B[1] - 0.68 + abs(swing) * 0.15) * hang; C[2] = (A[2] + uz * g) * two + (B[2] + 0.12 + swing) * hang;
      let up = 0, fw = 0;
      if (R.arms > 0.001) { const b = runArm(C, B, m, i ? pump : -pump, i ? RUN.less : 1, R.arms, J.upper, J.fore); up = -cos(b); fw = sin(b); }
      if (i) {
        // The right hand always holds: where the arm cannot reach, the axe comes to the hand.
        const d = hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]), most = J.upper + J.fore - 0.01;
        if (d > most) { const e = most / d; for (let c = 0; c < 3; c++) C[c] = B[c] + (C[c] - B[c]) * e; }
        // Running, it stands square to his forearm, its edge forward and its head out past his horn.
        put(R.axe, C); frame(R.axe.quaternion, lerp(ux, -0.34, R.arms), lerp(uy, fw, R.arms), lerp(uz, -up, R.arms), lerp(Q[6], 0, R.arms), lerp(Q[7], up, R.arms), lerp(Q[8], fw, R.arms));
      }
      limb(R.upperArm[i], R.forearm[i], J.upper, J.fore, B, C, m * 0.9, -0.55, -0.45, m * -0.15, 0.35, 1);
      // The plate rides the chest, lifted part way with the arm.
      put(R.pauldron[i], B);
      quat.copy(QA, R.chest.quaternion); quat.copy(QB, R.upperArm[i].quaternion);
      const near = QA[0] * QB[0] + QA[1] * QB[1] + QA[2] * QB[2] + QA[3] * QB[3] < 0 ? -1 : 1, q = R.pauldron[i].quaternion;
      for (let c = 0; c < 4; c++) q[c] = QA[c] * 0.68 + QB[c] * 0.32 * near;
      quat.normalize(q);
      // `C` was the chest's place, and is again for the other arm.
      C[0] = R.chest.position.x / S; C[1] = R.chest.position.y / S; C[2] = R.chest.position.z / S;
    }
    const down = legs(R, k.phase, amp, run, Q[CH.wide], hx, hy, hz, J.hipX);
    if (w > 0.001) bound(R, k.phase, w, hx, hy, hz, J.hipX, 0.19);
    // The cloth hangs down whatever he does, and swings with his stride; at a run the further thigh lifts it.
    let most = 0;
    for (let i = 0; i < 2; i++) { const a = R.thigh[i].position, b = R.shin[i].position; most = max(most, Math.atan2(b.z - a.z, max(0.1, a.y - b.y)) - 0.42); }
    R.sway += ((sn * 0.16 * amp * (1 - w) - run * 0.3 - most * 0.55 * w + Q[CH.push] * -0.6) - R.sway) * min(1, dt * (7 + 2 * w));
    quat.rotateVec(V, R.pelvis.quaternion, 0, -0.03, 0.225); B[0] = hx + V[0]; B[1] = hy + V[1]; B[2] = hz + V[2];
    put(R.cloth, B); quat.fromEuler(R.cloth.quaternion, min(-0.03, R.sway - 0.1 * amp), turn * 0.2, sin(elapsed * 1.1) * 0.02);
    quat.rotateVec(V, R.pelvis.quaternion, 0, 0.02, -0.2); B[0] = hx + V[0]; B[1] = hy + V[1]; B[2] = hz + V[2];
    put(R.back, B); quat.fromEuler(R.back.quaternion, 0.06 + max(0, R.sway) + run * 0.45, turn * 0.2, 0);
    return down;
  };
  /** His parts that come away as he falls apart, his skull first, and how thick each lies, in his own metres. */
  const pieces = (k) => { const R = k.spiked; return [[R.head, 0], [R.chest, 0.7], [R.pelvis, 0.55], [R.axe, 0.2], [R.cloth, 0.1], [R.back, 0.1], ...[R.pauldron, R.upperArm, R.forearm, R.thigh, R.shin, R.foot].flatMap((two) => two.map((n) => [n, 0.36]))]; };
  BL.keepSpiked = { mesh, rig, pose, pieces, DIMS, STRIDE, J, limb, frame, place: put, legs, bound, runArm, RUN, BOUND };
})();
