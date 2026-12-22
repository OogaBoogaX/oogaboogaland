// The knight who keeps the castle's front (keep-layout.js `WATCH`), from the maintainer's reference picture: blackened,
// scarred plate rimmed in copper with fire in its seams, a pointed helm with eyes alight behind the visor, a skull on
// his right shoulder, a chain across his breast, a torn red tabard, and a cleaver as long as he is with a molten line
// down it. The one figure in the court that is sculpted smooth, not cut in voxels (the halls keep `keepModels.knight`).
//
// `mesh(lite)` is his parts, modelled in metres at a man's height standing straight, each about its own joint
// (`JOINTS`), sculpted with keep-sculpt.js. `lite` is a coarse one, for the canvas renderer and from afar.
//
// `create(lite)` is him alive. He faces the water and walks between the posts of his beat, which the clock picks so
// that every page has him at the same one. A foot is planted until the body has left it behind and then steps, and the
// legs reach to where the feet are, so nothing slides: it rolls off the toe and lands on the heel, and his hips ride over
// whichever leg bears him, his shoulders and free arm turning against them. Whoever comes by (`see`, once a frame each,
// then `update`) he stops for, turns to, and greets with a nod and a gesture, and looks at (`GAZE`) until they are gone.
// Every joint is a critically damped spring. Nothing here allocates after `create`.
(() => {
  "use strict";
  const BL = window.BL, { cachedSteps, variants } = BL.models, { createNode, addChild } = BL.scene;
  const { sin, cos, exp, abs, min, max, hypot, floor, sqrt, atan2, asin, acos, PI, TAU, clamp, lerp, ramp, bell, wrap, pause, hash, noise, put, burn, forged, cloth, HORN, COPPER, FIRE, LEATHER, LINK, RGB, mold, sheet, rod, ball, tools, shade, finish } = BL.keepSculpt;

  // ---------- his own paints ----------
  const IRON = forged(0, 0), TRIM = forged(0.012, 0), VEIN = forged(0.012, 0.5), CRACK = forged(0.014, 1), BONE = forged(0, 0, 1.3);
  // The fire inside him: a crust, black where it has cooled.
  const MAGMA = (x, y, z, e, out) => { put(out, 40, 24, 20, 1); burn(out, 0.95 * ramp(0.5, 0.9, 1 - 2.6 * abs(noise(x * 15, y * 26, z * 15) - 0.5) - 0.3 * noise(x * 42, y * 42, z * 42))); };
  // Behind the visor: dark, but for the eyes and a breath of fire down the slot.
  const VISOR = (x, y, z, e, out) => { put(out, 7, 5, 5, 1); if (z > 0) burn(out, max(1.1 * bell(abs(x) - 0.046, 0.026) * bell(y - 1.834, 0.024), 0.5 * bell(x, 0.012) * ramp(1.7, 1.8, y) * ramp(1.86, 1.82, y))); };
  const STEEL = (x, y, z, e, out) => { const n = noise(x * 20, y * 26, z * 9), g = noise(x * 80, y * 34, z * 130); put(out, 104, 102, 100, 0.3 + 0.34 * ramp(0.35, 0.8, n * 0.55 + g * 0.45)); };
  const WOOL = cloth(34, 30, 30), GLOVE = cloth(30, 27, 26), TABARD = cloth(84, 38, 26), TRAIN = cloth(50, 25, 21);
  const MAIL = (x, y, z, e, out) => put(out, 74, 73, 76, 0.3 + 0.95 * noise(x * 95, y * 95, z * 95));
  const FLAT = new Map([[TABARD, [80, 30, 20]], [TRAIN, [43, 21, 18]]]);

  // ---------- the figure ----------
  // His joints, standing straight: where each part turns about, its parent's first.
  const JOINTS = { pelvis: [0, 0.95, 0], torso: [0, 1.12, 0], head: [0, 1.62, -0.005],
    armL: [0.285, 1.46, -0.01], foreL: [0.285, 1.16, -0.01], handL: [0.285, 0.9, -0.01], armR: [-0.285, 1.46, -0.01], foreR: [-0.285, 1.16, -0.01], handR: [-0.285, 0.9, -0.01],
    skirtL: [0, 1.15, 0], skirtR: [0, 1.15, 0], skirtB: [0, 1.15, 0],
    legL: [0.118, 0.95, 0], shinL: [0.118, 0.52, 0], footL: [0.118, 0.1, 0], legR: [-0.118, 0.95, 0], shinR: [-0.118, 0.52, 0], footR: [-0.118, 0.1, 0] };
  const THIGH = 0.43, SHIN = 0.42, ANKLE = 0.1;
  // His trunk, and the plates about his hips, round at a height.
  const chest = (a, y, grow = 0) => {
    const t = (y - 1.12) / 0.4, front = cos(a) > 0, rx = 0.168 + 0.074 * ramp(0, 0.7, t) - 0.03 * ramp(0.85, 1.1, t);
    const rz = front ? 0.128 + 0.052 * sin(PI * clamp(t * 0.88 + 0.06, 0, 1)) + 0.012 * bell(wrap(a), 0.2) : 0.122 + 0.03 * ramp(0.1, 0.8, t);
    return [sin(a) * (rx + grow), y, cos(a) * (rz + grow)];
  };
  const skirt = (a, t, y, grow = 0) => [sin(a) * (0.19 + 0.06 * t + grow), y, cos(a) * ((cos(a) > 0 ? 0.143 : 0.14) + 0.06 * t + grow)];
  // The helm, round at a height, drawn up to a point and forward to an edge; the eyes' slit slants down to its middle.
  const HELM = { brow: 1.872, tip: 2.02 }, slit = (a) => 1.848 - 0.034 * (1 - min(1, abs(wrap(a)) / 1.15));
  const helm = (a, y, grow = 0) => {
    const k = clamp((y - HELM.brow) / (HELM.tip - HELM.brow), 0, 1), p = (1 - k ** 2.5) * (1 - 0.13 * ramp(1.82, 1.64, y)), c = cos(a), w = wrap(a);
    // Beaten flat between its edges: brow to temple, temple to nape.
    const flat = 1 - 0.085 * abs(sin(a * 2));
    return [sin(a) * (0.1 * p * flat + grow), y, -0.004 + c * ((c > 0 ? 0.116 : 0.114) * p * flat + grow) + (c > 0 ? 0.04 * bell(w, 0.4) * p : 0)];
  };
  // The skull on his right shoulder: its middle, which way it looks, and its face over a ball, `a` round and `b` up.
  const SKULL = { x: -0.325, y: 1.49, z: 0.025, yaw: -0.62, r: 0.14 };
  const skullOut = (p) => { const c = cos(SKULL.yaw), s = sin(SKULL.yaw); return [SKULL.x + p[0] * c + p[2] * s, SKULL.y + p[1], SKULL.z - p[0] * s + p[2] * c]; };
  const socket = (a, b) => { const x = (abs(a) - 0.42) / 0.23, y = (b - 0.06 - 0.45 * (abs(a) - 0.42)) / 0.135; return ramp(1.25, 0.6, sqrt(x * x + y * y)); }, grin = (a, b) => ramp(0.74, 0.6, abs(a)) * ramp(0.19, 0.11, abs(b + 0.52 + 0.16 * a * a)), nostril = (a, b) => ramp(1.2, 0.5, hypot((abs(a) - 0.06) / 0.06, (b + 0.2 + 0.5 * abs(a)) / 0.1));
  const skullAt = (a, b, grow = 0) => {
    const r = SKULL.r + grow - 0.042 * socket(a, b) + 0.034 * bell(b - 0.27 - 0.42 * abs(a), 0.09) * bell(a, 0.95) - 0.03 * nostril(a, b) + 0.026 * bell(abs(a) - 0.72, 0.17) * bell(b + 0.17, 0.12) + 0.022 * bell(a, 0.4) * bell(b + 0.33, 0.13) - 0.034 * grin(a, b) + 0.034 * bell(b + 0.9, 0.17) * bell(a, 0.5) + 0.012 * bell(a, 0.1) * ramp(0.3, 0.9, b) - 0.016 * bell(abs(a) - 1.05, 0.2) * bell(b - 0.1, 0.3);
    const cb = cos(b);
    return [sin(a) * cb * r * (1 - 0.2 * ramp(-0.2, -1, b)), sin(b) * r * 1.02, cos(a) * cb * r * 1.08];
  };

  const buildSteps = (lite) => function* (slice = null) {
    const D = lite ? 0.42 : 0.8, q = (n) => max(3, Math.round(n * D)), parts = {}, few = lite ? 5 : 8;
    const plate = (name) => (parts[name] || (parts[name] = {})).plate || (parts[name].plate = mold()), soft = (name) => (parts[name] || (parts[name] = {})).soft || (parts[name].soft = mold());
    const { thorn, chain } = tools(lite);
    // A band of plate round him between two edges, `lap` proud of what it lies on.
    const band = (M, at, a0, a1, nu, nv, opts) => sheet(M, q(nu), q(nv), (u, v) => at(lerp(a0, a1, u), v), { paint: TRIM, thick: 0.007, roll: 0.0042, crisp: 0.6, dent: 0.0025, ...opts });

    // The helm: dome, nape, a cheek either side of the slot, its fin, and the fire behind the visor.
    {
      const H = plate("head"), side = 1.5, foot = (a) => 1.655 - 0.036 * max(0, cos(a));
      sheet(H, q(104), q(40), (u, v) => { const a = u * TAU, low = slit(a) + 0.0095; return helm(a, lerp(low, HELM.tip, 1 - (1 - v) ** 1.25)); }, { paint: IRON, closed: true, thick: 0.007, roll: 0.0045, dent: 0.002 });
      sheet(H, q(60), q(24), (u, v) => { const a = lerp(side, TAU - side, u); return helm(a, lerp(foot(a), slit(a) + 0.014, v), -0.003); }, { paint: IRON, thick: 0.005, roll: 0.004, dent: 0.002 });
      for (const s of [-1, 1]) {
        sheet(H, q(42), q(34), (u, v) => { const a = lerp(0.045, side + 0.06, u), h = helm(a, lerp(foot(a), slit(a) - 0.0085, v), 0.004); return [s * h[0], h[1], h[2]]; }, { paint: IRON, from: [0, 1.75, -0.05], thick: 0.007, roll: 0.004, dent: 0.0015, crisp: 0.5 });
        // A raised rib from the slot back across the cheek.
        rod(H, [0.2, 0.55, 0.95, 1.4].map((a, i) => { const h = helm(a, 1.735 + i * 0.017, 0.006); return [s * h[0], h[1], h[2]]; }), (t) => 0.0045 * sin(PI * clamp(t, 0.05, 0.95)), few, q(20), HORN);
        const t = helm(1.4, 1.86, 0.004); ball(H, s * t[0], t[1], t[2], 0.0105, few + 2, COPPER);
      }
      // The fin: up the brow's edge and over the crown, highest in front.
      for (const s of [-1, 1]) sheet(H, q(34), q(8), (u, v) => {
        const h = u < 0.72 ? helm(0, lerp(1.868, 2.012, u / 0.72)) : [0, lerp(2.012, 2.016, (u - 0.72) / 0.28), lerp(helm(0, 2.012)[2], -0.045, (u - 0.72) / 0.28)];
        const tall = 0.012 + 0.1 * ramp(0.15, 0.7, u) * (1 - ramp(0.7, 0.98, u)), up = lerp(0.35, 1, ramp(0.1, 0.7, u));
        return [s * 0.006 * (1 - v) ** 0.7, h[1] + tall * v * up, h[2] + tall * v * (1 - up) * 0.8];
      }, { paint: IRON, from: [-s, 1.95, 0] });
      sheet(soft("head"), q(48), q(20), (u, v) => helm(u * TAU, lerp(1.64, 1.9, v), -0.013), { paint: VISOR, closed: true });
      yield* pause(slice);
    }
    // His trunk: molten under the plates; the gorget; the lames that lap down his belly, swept to a point; the two great
    // breasts of plate, the left over the right; and the plates of his back.
    {
      const C = plate("torso"), S = soft("torso");
      sheet(S, q(110), q(44), (u, v) => chest(u * TAU, lerp(1.08, 1.5, v)), { paint: MAGMA, closed: true, skip: (u, v) => v > 0.62 && v < 0.95 });
      sheet(S, q(40), q(10), (u, v) => { const a = u * TAU, r = lerp(0.115, 0.08, v); return [sin(a) * r, lerp(1.5, 1.69, v), cos(a) * r + 0.008]; }, { paint: WOOL, closed: true });
      sheet(C, q(70), q(18), (u, v) => { const a = u * TAU, r = lerp(0.158, 0.106, ramp(0, 0.7, v)) + 0.012 * ramp(0.75, 1, v); return [sin(a) * r * 1.08, lerp(1.485, 1.665, v) - 0.022 * cos(a) * v, cos(a) * r + 0.006]; }, { paint: TRIM, closed: true, thick: 0.007, roll: 0.004, dent: 0.002 });
      const sweep = (a) => 0.05 * bell(wrap(a), 0.55) - 0.028 * bell(abs(wrap(a)) - 1.35, 0.5);
      for (let i = 0; i < 4; i++) { const y1 = 1.225 + i * 0.047; band(C, (a, v) => chest(a, lerp(y1 + 0.068, y1, v) - sweep(a), 0.007 + 0.0035 * i + 0.007 * v), 0, TAU, 124, 12, { closed: true, paint: i === 1 ? VEIN : TRIM }); }
      for (const s of [1, -1]) sheet(C, q(78), q(48), (u, v) => {
        const a = lerp(s > 0 ? -0.12 : -0.05, 1.42, u), k = clamp(a / 1.42, 0, 1), top = 1.515 - 0.02 * bell(a, 0.3) - 0.075 * ramp(0.6, 1, k), low = 1.352 - 0.035 * bell(a - 0.1, 0.4) + 0.05 * k * k;
        const p = chest(a, lerp(low, top, v), 0.021 + (s > 0 ? 0.006 : 0) + 0.02 * sin(PI * clamp(v * 1.05, 0, 1)) * bell(a - 0.62, 0.5)); return [s * p[0], p[1], p[2]];
      }, { paint: TRIM, from: [0, 1.35, -0.12], thick: 0.008, roll: 0.005, dent: 0.004, crisp: 0.6 });
      for (const s of [1, -1]) sheet(C, q(56), q(40), (u, v) => { const a = lerp(1.5, PI + 0.06, u), p = chest(a, lerp(1.36, 1.525, v) - 0.02 * bell(a - PI, 0.5), 0.021 + (s > 0 ? 0.005 : 0)); return [s * p[0], p[1], p[2]]; }, { paint: TRIM, from: [0, 1.4, 0.1], thick: 0.007, roll: 0.0045, dent: 0.003, crisp: 0.6 });
      for (let i = 0; i < 5; i++) thorn(C, [0, 1.24 + i * 0.062, -0.135 - 0.03 * ramp(0, 3, i)], [0, 0.35, -1], 0.05 + 0.006 * i, 0.0125, [0, 0.35, 0]);
      yield* pause(slice);
      // The belts, a buckle, the iron-bound box at his left hip with a fire in its seam, and the chain across his breast.
      sheet(S, q(80), q(6), (u, v) => { const a = u * TAU, p = chest(a, 1.14, 0.02 + 0.003 * sin(v * PI)); return [p[0], lerp(1.116, 1.166, v), p[2]]; }, { paint: LEATHER, closed: true, thick: 0.005 });
      sheet(S, q(80), q(5), (u, v) => { const a = u * TAU, p = skirt(a, 0, 1.1, 0.022); return [p[0], 1.098 + 0.02 * sin(a + 0.4) + (v - 0.5) * 0.03, p[2]]; }, { paint: LEATHER, closed: true, thick: 0.004 });
      const b = chest(-0.18, 1.14, 0.03), block = (M, x, y, z, w, h, d, paint) => sheet(M, lite ? 8 : 24, lite ? 5 : 14, (u, v) => {
        const a = u * TAU, e = v * PI, f = (t) => Math.sign(t) * abs(t) ** 0.28; return [x + w * f(sin(a)) * abs(sin(e)) ** 0.28, y + h * f(cos(e)), z + d * f(cos(a)) * abs(sin(e)) ** 0.28];
      }, { paint, closed: true });
      rod(S, [[-0.026, -0.027], [-0.026, 0.027], [0.026, 0.027], [0.026, -0.027], [-0.026, -0.027]].map(([x, y]) => [b[0] + x, 1.141 + y, b[2]]), 0.0055, few, q(30), HORN);
      block(C, 0.082, 1.1, 0.19, 0.041, 0.043, 0.026, IRON); block(S, 0.082, 1.106, 0.193, 0.034, 0.006, 0.027, FIRE); block(C, 0.082, 1.146, 0.19, 0.046, 0.008, 0.03, TRIM);
      const c = [[0.215, 1.53, 0.1], [0.17, 1.47, 0.205], [0.09, 1.395, 0.232], [0.0, 1.31, 0.23], [-0.075, 1.225, 0.2], [-0.125, 1.15, 0.165]]; chain(S, c, 24);
      yield* pause(slice);
    }
    // The plates at his hips: three lames lapping down either thigh, rimmed in copper; two behind.
    for (const s of [-1, 1]) {
      const M = plate(s > 0 ? "skirtL" : "skirtR");
      for (let i = 2; i >= 0; i--) sheet(M, q(56), q(24), (u, v) => {
        const a = lerp(0.42 + 0.05 * i, 2.02, u), round = 1 - 0.5 * abs(u * 2 - 1) ** 2.6, y0 = 1.15 - i * 0.094, y1 = y0 - 0.165 * round, t = (1.15 - lerp(y0, y1, v)) / 0.4;
        const p = skirt(a, t, lerp(y0, y1, v), 0.042 - 0.008 * i + 0.02 * sin(PI * v) * sin(PI * u)); return [s * p[0], p[1], p[2]];
      }, { paint: i === 1 ? VEIN : TRIM, from: [0, 1, 0], thick: 0.008, roll: 0.005, dent: 0.0035, crisp: 0.6 });
      for (const [a, y] of [[0.62, 1.12], [1.7, 1.12], [0.66, 1.03], [1.62, 1.03]]) { const p = skirt(a, (1.15 - y) / 0.4, y, 0.052); ball(M, s * p[0], p[1], p[2], 0.0065, few, COPPER); }
    }
    for (let i = 1; i >= 0; i--) sheet(plate("skirtB"), q(60), q(20), (u, v) => { const a = lerp(2.06, TAU - 2.06, u), y0 = 1.15 - i * 0.11, y = lerp(y0, y0 - 0.16 * (1 - 0.35 * abs(u * 2 - 1) ** 3), v); return skirt(a, (1.15 - y) / 0.4, y, 0.02 - 0.008 * i); }, { paint: TRIM, from: [0, 1, 0], thick: 0.007, roll: 0.0045, dent: 0.003, crisp: 0.6 });
    chain(soft("skirtL"), [[0.085, 1.06, 0.215], [0.088, 0.95, 0.235], [0.086, 0.82, 0.24], [0.088, 0.72, 0.238]], 14);
    yield* pause(slice);

    for (const s of [-1, 1]) {
      const L = s > 0 ? "L" : "R", X = s * 0.118;
      // Mail to the knee under a cuisse; the greave; a knee like a horned skull, its eyes alight; a clawed sabaton.
      sheet(soft("leg" + L), q(28), q(26), (u, v) => { const a = u * TAU, y = lerp(0.99, 0.49, v), r = lerp(0.1, 0.07, ramp(0, 0.9, v)) + 0.003 * sin(v * 60); return [X + sin(a) * r, y, cos(a) * r * 1.06 - 0.004]; }, { paint: MAIL, closed: true });
      for (let i = 1; i >= 0; i--) band(plate("leg" + L), (a, v) => { const y = lerp(0.86 - i * 0.12, 0.7 - i * 0.105, v), r = lerp(0.112, 0.086, (0.86 - y) / 0.3) - 0.002 * i; return [X + s * sin(a) * r, y - 0.018 * cos(a), cos(a) * (r + 0.012)]; }, -1.2, 1.9, 40, 16, { from: [X, 0.75, 0] });
      const G = plate("shin" + L);
      sheet(G, q(58), q(48), (u, v) => {
        const a = u * TAU, y = lerp(0.112, 0.468, v), c = cos(a), foot = 0.018 * ramp(0.18, 0.112, y), rx = 0.05 + 0.024 * ramp(0.14, 0.4, y) + foot, rz = 0.054 + 0.018 * ramp(0.14, 0.38, y) + foot + (c < 0 ? 0.022 * bell(y - 0.355, 0.1) : 0.017 * bell(wrap(a), 0.3));
        return [X + sin(a) * rx, y, c * rz - 0.004];
      }, { paint: TRIM, closed: true, thick: 0.006, roll: 0.005, dent: 0.0035 });
      for (const o of [-1, 1]) band(G, (a, v) => { const y = lerp(0.44, 0.17, v), g = 0.006 + 0.004 * sin(PI * v), w = a * (1 - 0.35 * v); return [X + o * sin(w + 0.34) * (0.083 - 0.022 * v + g), y, cos(w + 0.34) * (0.088 - 0.022 * v + g)]; }, 0, 1.15, 18, 30, { from: [X, 0.3, -0.02], paint: IRON });
      const E = (a, w) => bell(abs(a) - 0.52, 0.26) * bell(w - 0.02 - 0.35 * (abs(a) - 0.5), 0.2);
      sheet(G, q(56), q(44), (u, v) => {
        const a = lerp(-1.7, 1.7, u), w = lerp(-1, 1, v), k = sqrt(max(0, 1 - w * w * 0.82)), r = 0.092 * (0.36 + 0.64 * k) - 0.02 * E(a, w) + 0.012 * bell(w - 0.38 - 0.25 * abs(a), 0.13) + 0.02 * bell(a, 0.3) * (1 - w * w);
        return [X + sin(a) * r, 0.53 + 0.1 * w + 0.022 * bell(a, 0.4) * max(0, w), 0.004 + cos(a) * (r + 0.004)];
      }, { paint: (x, y, z, e, out, u, v) => { VEIN(x, y, z, e, out); burn(out, 1.05 * E(lerp(-1.7, 1.7, u), lerp(-1, 1, v))); }, from: [X, 0.53, -0.03], thick: 0.007, roll: 0.004, crisp: 0.35 });
      for (const o of [-1, 1]) { thorn(G, [X + o * 0.062, 0.585, 0.062], [o * 0.7, 0.8, 0.35], 0.062, 0.014, [0, 0.35, 0]); thorn(G, [X + o * 0.088, 0.515, 0.01], [o, 0.1, 0.1], 0.05, 0.012, [0, 0.4, 0]); }
      const F = (M, z0, z1, grow, paint, lames) => sheet(M, q(32), q(lames ? 50 : 16), (u, v) => {
        const z = lerp(z0, z1, v), t = clamp((z + 0.075) / 0.29, 0, 1), a = u * TAU, w = (0.047 + 0.016 * sin(PI * clamp(t * 1.1, 0, 1))) * (1 - 0.5 * ramp(0.84, 1, t)), h = lerp(0.118, 0.055, ramp(0.18, 0.74, t)) * (1 - 0.4 * ramp(0.86, 1, t));
        const over = lames ? 0.0065 * (1 - (v * lames) % 1) : 0, end = v === 0 || v === 1 ? 0.01 : 1, c = cos(a), e = Math.sign(sin(a)) * abs(sin(a)) ** 0.8;
        return [X + s * 0.012 * t + e * (w + grow + over) * end, max(0.002, 0.03 + c * (c > 0 ? h - 0.03 + grow + over : 0.04) * end), z + (v === 0 ? 0.004 : v === 1 ? -0.004 : 0)];
      }, { paint, closed: true });
      F(soft("foot" + L), -0.055, 0.2, 0, GLOVE, 0); F(plate("foot" + L), -0.068, 0.212, 0.005, IRON, 7);
      const P = plate("foot" + L), fx = X + s * 0.011;
      for (const o of [-1, 0, 1]) thorn(P, [fx + o * 0.034, 0.03, 0.198 - 0.018 * abs(o)], [o * 0.28, 0.25, 1], 0.085 - 0.014 * abs(o), 0.0165, [0, 0.42, 0]);
      thorn(P, [fx, 0.068, 0.13], [0, 0.9, 0.7], 0.05, 0.012, [0, 0.3, -0.2]); thorn(P, [X, 0.05, -0.066], [0, 0.35, -1], 0.06, 0.013, [0, 0.4, 0]);
      yield* pause(slice);
    }
    for (const s of [-1, 1]) {
      const L = s > 0 ? "L" : "R", X = s * 0.285, Z = -0.01, A = plate("arm" + L);
      sheet(soft("arm" + L), q(28), q(54), (u, v) => { const a = u * TAU, y = lerp(1.48, 1.14, v), r = 0.066 + 0.004 * abs(sin(v * PI * 14)); return [X + sin(a) * r, y, Z + cos(a) * r * 1.05]; }, { paint: MAIL, closed: true });
      if (s < 0) {
        // The skull, over a great curved guard that stands up beside his neck; horns at its temples and teeth in its grin.
        sheet(A, q(170), q(120), (u, v) => skullOut(skullAt((u - 0.5) * TAU, lerp(-1.3, 1.5, v))), { closed: true, from: [SKULL.x, SKULL.y, SKULL.z], dent: 0.003,
          paint: (x, y, z, e, out, u, v) => { const a = (u - 0.5) * TAU, b = lerp(-1.3, 1.5, v); (abs(a) < 1.3 ? BONE : VEIN)(x, y, z, 1, out); burn(out, max(0.95 * socket(a, b) * (0.55 + 0.45 * bell(b - 0.03, 0.09)) - 0.15, 0.95 * grin(a, b) - 0.12, 0.45 * nostril(a, b))); } });
        for (let i = -4; i <= 4; i++) for (const up of [0, 1]) { const a = i * 0.135, b = (up ? -0.72 : -0.34) - 0.16 * a * a, p = skullOut(skullAt(a, b, 0.001)); thorn(A, p, [0, up ? 1 : -1, 0], (abs(i) === 3 ? 0.044 : 0.03) * (up ? 0.85 : 1), 0.0085, [0, 0, 0], BONE); }
        for (const o of [-1, 1]) { const p = skullOut(skullAt(o * 1.0, 0.5)), d = skullOut([o * 0.9, 0.9, 0.25]); thorn(A, p, [d[0] - SKULL.x, d[1] - SKULL.y, d[2] - SKULL.z], 0.085, 0.02, [0, 0.35, 0]); }
        thorn(A, skullOut(skullAt(0, 0.95)), [-0.2, 1, 0.2], 0.05, 0.015);
        for (let i = 0; i < 2; i++) sheet(A, q(84), q(26), (u, v) => {
          const a = i ? lerp(1.5, 4.1, u) : lerp(1.02, 3.7, u), b = i ? lerp(-0.7, 0.75, v) : lerp(-0.3, 1.02 - 0.3 * abs(u * 2 - 1) ** 3, v), r = SKULL.r + 0.034 - 0.017 * i + (i ? 0.012 : 0.034) * ramp(0.45, 1, v) + 0.016 * bell(u, 0.12) + 0.016 * bell(1 - u, 0.12);
          return skullOut([sin(a) * cos(b) * r, sin(b) * r * 1.08, cos(a) * cos(b) * r]);
        }, { paint: i ? VEIN : TRIM, from: [SKULL.x, SKULL.y, SKULL.z], thick: 0.009, roll: 0.006, dent: 0.003, crisp: 0.6 });
      } else {
        // The other shoulder: lames flaring one under another, a thorn on each.
        for (let i = 3; i >= 0; i--) {
          const tilt = -0.5 - 0.17 * i, ct = cos(tilt), st = sin(tilt), at = (a, v) => {
            const b = v * (i ? 1.42 : 1.5), r = 0.126 - 0.006 * i, x = r * sin(b) * sin(a), y = 0.1 * cos(b) + 0.004, z = (r + 0.008) * sin(b) * cos(a);
            return [X + 0.022 + x * ct - y * st, 1.448 - 0.034 * i + x * st + y * ct + 0.012 * ramp(0.8, 1, v), Z + z];
          };
          sheet(A, q(62), q(i ? 20 : 30), (u, v) => at(i ? lerp(0.12, PI - 0.12, u) : u * TAU, i ? lerp(0.5, 1, v) : v), { closed: !i, paint: i & 1 ? VEIN : TRIM, from: [X, 1.44 - 0.03 * i, Z], thick: 0.007, roll: 0.005, dent: 0.0025, crisp: i ? 0.6 : 0 });
          for (const o of [0.32, 0.5, 0.68]) { const p = at(o * PI, 0.93); thorn(A, p, [0.9, 0.5, cos(o * PI) * 0.8], 0.062 - 0.005 * i, 0.0135, [0, 0.4, 0]); }
        }
      }
      for (let i = 0; i < 2; i++) band(A, (a, v) => { const r = 0.092 - 0.007 * i + 0.006 * v, y = 1.345 - i * 0.048; return [X + s * cos(a) * r, lerp(y, y - 0.062, v) - 0.014 * cos(a), Z + sin(a) * (r + 0.006)]; }, -2.3, 2.3, 48, 10, { from: [X, 1.3 - i * 0.05, Z] });
      // The forearm: a close vambrace, and over it a great angled shield of plate cracked with fire, drawn to a point at
      // the wrist and thorned about the elbow.
      const V = plate("fore" + L);
      sheet(V, q(40), q(26), (u, v) => { const a = u * TAU, r = lerp(0.07, 0.049, v); return [X + sin(a) * r, lerp(1.17, 0.915, v), Z + cos(a) * r * 1.05]; }, { paint: IRON, closed: true, thick: 0.004, roll: 0.004, dent: 0.002 });
      const shield = (a, v, g) => {
        const w = abs(a) / 1.35, top = 1.245 - 0.05 * w * w + 0.03 * bell(w - 0.75, 0.2), low = 0.9 + 0.085 * w ** 1.4, y = lerp(top, low, v), r = lerp(0.13, 0.078, ramp(0, 1, v)) + g + 0.022 * bell(a, 0.32) + 0.012 * bell(v - 0.3, 0.14);
        return [X + s * cos(a) * r, y, Z + 0.008 + sin(a) * r * 1.06];
      };
      sheet(V, q(64), q(56), (u, v) => shield(lerp(-1.35, 1.35, u), v, 0), { paint: CRACK, from: [X - s * 0.04, 1.08, Z], thick: 0.008, roll: 0.0055, dent: 0.003, crisp: 0.55 });
      sheet(V, q(44), q(22), (u, v) => shield(lerp(-0.95, 0.95, u), lerp(0.04, 0.4 - 0.1 * abs(u * 2 - 1), v), 0.013), { paint: TRIM, from: [X - s * 0.04, 1.14, Z], thick: 0.007, roll: 0.0045, dent: 0.002, crisp: 0.55 });
      for (const [a, v, long] of [[-0.85, 0.05, 0.07], [0, 0.0, 0.085], [0.85, 0.05, 0.07], [-1.15, 0.42, 0.055], [1.15, 0.42, 0.055], [0.05, 0.42, 0.05]]) { const p = shield(a, v, 0.004), up = v < 0.1 ? 1 : 0.15; thorn(V, p, [s * cos(a), up, sin(a) * 1.2], long, 0.0145, [0, 0.3, 0]); }
      yield* pause(slice);
      const P = plate("hand" + L), W = soft("hand" + L);
      ball(W, X, 0.905, Z, 0.04, lite ? 8 : 16, GLOVE);
      sheet(P, q(26), q(26), (u, v) => { const a = lerp(-1.3, 1.3, u), over = 0.004 * (1 - (v * 4) % 1); return [X + s * (0.006 + cos(a) * (0.036 + over)), lerp(0.915, 0.8, v), Z + sin(a) * (0.056 + over)]; }, { paint: IRON, from: [X - s * 0.05, 0.86, Z], thick: 0.005, roll: 0.002 });
      sheet(W, q(22), q(12), (u, v) => { const a = u * TAU, k = sin(PI * clamp(v * 0.86 + 0.14, 0, 1)) ** 0.35; return [X + sin(a) * 0.029 * k, lerp(0.93, 0.792, v), Z + cos(a) * 0.048 * k]; }, { paint: GLOVE, closed: true });
      for (let i = 0; i < 4; i++) {
        const z = Z + 0.037 - i * 0.0245, long = [0.95, 1.05, 1, 0.82][i], x = (d) => X - s * d;
        rod(P, [[x(-0.008), 0.822, z], [x(-0.01), 0.79 - 0.006 * long, z], [x(0.012), 0.764 - 0.008 * long, z], [x(0.043), 0.769, z], [x(0.05), 0.796 + 0.004 * long, z], [x(0.028), 0.811, z]], (t) => 0.0145 - 0.0025 * t + 0.0016 * sin(t * 28), lite ? 5 : 8, q(24), IRON);
        thorn(P, [x(-0.018), 0.812, z], [s, 0.1, 0], 0.024, 0.0075);
      }
      rod(P, [[X - s * 0.004, 0.885, Z + 0.042], [X - s * 0.022, 0.845, Z + 0.067], [X - s * 0.046, 0.808, Z + 0.058], [X - s * 0.06, 0.79, Z + 0.038]], (t) => 0.0155 - 0.003 * t, lite ? 5 : 8, q(16), IRON);
      yield* pause(slice);
    }
    // The cleaver, through the right fist: a long bound grip and a crowned pommel behind, a thorned guard, a slab of
    // blade with a molten line down its middle and its edges burning toward the tip.
    {
      const x = -0.285 + 0.024, y = 0.79, z = -0.01, H = soft("handR"), J = plate("handR"), B = (parts.sword = { plate: mold() }).plate, at = (dy, dz, dx = 0) => [x + dx, y + dy, z + dz];
      rod(H, [at(0, -0.29), at(0, -0.1), at(0, 0.1)], (t) => 0.0165 + 0.002 * abs(sin(t * 52)), lite ? 6 : 10, q(80), LEATHER);
      for (const d of [-0.295, -0.2, 0.085]) rod(J, [at(0, d - 0.011), at(0, d), at(0, d + 0.011)], (t) => 0.021 + 0.005 * sin(PI * t), few + 2, 6, COPPER);
      ball(J, ...at(0, -0.318), 0.027, few + 4, IRON);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; thorn(J, at(cos(a) * 0.017, -0.325, sin(a) * 0.017), [sin(a) * 0.55, cos(a) * 0.55, -1], 0.04, 0.01); }
      sheet(J, q(26), q(20), (u, v) => { const a = u * TAU, k = 1 - 0.55 * ramp(0.55, 1, v) - 0.4 * ramp(0.2, 0, v), f = (t) => Math.sign(t) * abs(t) ** 0.5; return at(f(sin(a)) * 0.062 * k, 0.09 + v * 0.105, f(cos(a)) * 0.027 * k); }, { paint: TRIM, closed: true, from: at(0, 0.14), dent: 0.003 });
      for (const o of [-1, 1]) { thorn(J, at(o * 0.04, 0.115), [0, o, -0.35], 0.135, 0.021, [0, 0, 0.55]); thorn(J, at(o * 0.045, 0.15), [0, o, 0.7], 0.085, 0.017, [0, o * -0.2, 0.3]); }
      ball(J, ...at(0, 0.14, 0.024), 0.014, few + 2, FIRE); ball(J, ...at(0, 0.14, -0.024), 0.014, few + 2, FIRE);
      // The blade's outline, `c` across it from its back (-1) to its edge (1): it widens to a slanted end.
      const LONG = 1.06, half = (v) => 0.096 + 0.024 * v, end = (c) => LONG - 0.075 * (1 - c) - 0.05 * ramp(0.5, 1, c), nick = (c, v) => abs(c) > 0.97 ? 0.006 * max(0, noise(v * 34, c * 5, 3) - 0.55) / 0.45 : 0;
      const burning = (px, py, pz, e, out, u, v) => {
        STEEL(px, py, pz, e, out);
        const c = abs(u * 2 - 1), rim = max(ramp(0.76, 0.97, c), ramp(0.9, 0.985, v)), streak = noise(px * 20, py * 26, pz * 110), hot = ramp(0.42, 1, v) * rim * ramp(0.22, 0.62, streak + 0.42 * ramp(0.7, 1, v));
        // Its bevel ground bright and worn.
        const w = ramp(0.7, 0.78, c) * (0.45 + 0.55 * noise(px * 90, py * 130, pz * 14)); out[0] = lerp(out[0], 150, w); out[1] = lerp(out[1], 144, w); out[2] = lerp(out[2], 138, w);
        burn(out, max(hot * 0.95, 1.15 * bell(c, 0.085) * ramp(0.1, 0.13, v) * ramp(0.87, 0.83, v)));
      };
      for (const s of [-1, 1]) sheet(B, q(40), q(128), (u, v) => {
        const c = u * 2 - 1, w = half(v) - nick(c, v), k = abs(c), bevel = (1 - ramp(0.7, 1, k) * 0.93) * (1 - ramp(0.93, 1, v) * 0.9), line = 0.0045 * bell(c, 0.09) * ramp(0.1, 0.13, v) * ramp(0.87, 0.83, v);
        return at(-c * w, 0.165 + end(c) * v, s * (0.0125 * bevel - line));
      }, { paint: burning, from: at(0, 0.7, -s * 0.2), dent: 0.0015 });
      yield* pause(slice);
    }
    yield* shade(parts, slice);
    // The night's own sheen on dark steel.
    return finish(parts, { ...JOINTS, sword: JOINTS.handR }, { sword: 0.13 }, 0.11);
  };
  const mesh = variants((lite) => cachedSteps(buildSteps(!!lite)));

  // ---------- cloth, moved every frame ----------
  // A two-sided grid of `nu` by `nv` cells in one dynamic geometry, torn into ribbons at its foot; `place` writes its
  // points and `done` lays the far side and the threads. `rag(i)` is how much of its length column `i` has left.
  const drape = (nu, nv, paint, seed) => {
    const cols = nu + 1, side = cols * (nv + 1), strands = nu * 2, verts = new Float64Array((side * 2 + strands * 6) * 3), faces = [], color = FLAT.get(paint), pigment = new Uint8Array(verts.length), rag = new Float64Array(cols);
    for (let i = 0; i < cols; i++) rag[i] = 1 - 0.26 * noise(i * 0.42, seed, 1) - 0.2 * hash(i, seed, 8) * hash(i, seed, 9);
    const quad = (a, b, c, d) => { faces.push({ i: [a, b, c, d], color, emissive: 0 }, { i: [d + side, c + side, b + side, a + side], color, emissive: 0 }); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      // Slits and holes torn up into it from below.
      if (j > nv * 0.62 && hash(i, seed, 21) < 0.2 || j > nv * 0.4 && hash(i >> 1, j >> 1, seed) < 0.05) continue;
      quad(j * cols + i, (j + 1) * cols + i, (j + 1) * cols + i + 1, j * cols + i + 1);
    }
    for (let i = 0; i < strands; i++) { const b = side * 2 + i * 6; faces.push({ i: [b, b + 2, b + 1], color, emissive: 0 }, { i: [b + 3, b + 4, b + 5], color, emissive: 0 }); }
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
      paint(i / nu * 0.5, j / nv, seed, 1, RGB);
      const k = (0.7 + 0.6 * noise(i * 0.55, j * 0.3, seed)) * (1 - 0.62 * ramp(0.45, 1, j / nv));
      for (let c = 0; c < 3; c++) { pigment[(j * cols + i) * 3 + c] = clamp(RGB[c] * k, 0, 255); pigment[(side + j * cols + i) * 3 + c] = clamp(RGB[c] * k * 0.55, 0, 255); }
    }
    for (let i = side * 2; i < verts.length / 3; i++) for (let c = 0; c < 3; c++) pigment[i * 3 + c] = color[c] * 0.42;
    const geometry = { verts, faces, lines: [], smooth: true, dynamic: true, revision: 0, vertexPigment: pigment };
    const done = () => {
      for (let i = 0; i < side * 3; i++) verts[side * 3 + i] = verts[i];
      for (let i = 0; i < strands; i++) {
        const u = (i + 0.5) / 2, a = min(nu - 1, floor(u)), w = u - a, o = (nv * cols + a) * 3, p = ((nv - 1) * cols + a) * 3, b = (side * 2 + i * 6) * 3, len = 0.025 + 0.06 * hash(i, 9, seed);
        let dx = verts[o] - verts[p], dy = verts[o + 1] - verts[p + 1], dz = verts[o + 2] - verts[p + 2];
        const l = len / (hypot(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l;
        for (let c = 0; c < 3; c++) {
          const e = verts[o + 3 + c] - verts[o + c], m = verts[o + c] + e * w, t = m + (c ? c > 1 ? dz : dy : dx) + e * 0.3 * (hash(i, 4, seed) - 0.5);
          verts[b + c] = verts[b + 9 + c] = m - e * 0.2; verts[b + 3 + c] = verts[b + 12 + c] = m + e * 0.2; verts[b + 6 + c] = verts[b + 15 + c] = t;
        }
      }
      geometry.revision++;
    };
    return { nu, nv, cols, verts, geometry, done, rag };
  };

  // ---------- his life ----------
  // `S` his size against a man's; `BEAT` the posts he walks between, metres off the middle of his watch, and `slot` the
  // seconds from one to the next. His walk: `speed`; a step's `swing` seconds and the `both` with two feet down after it.
  const S = 1.6, BEAT = [[2.2, 0.2], [1.6, 4.2], [-2.6, 3.6], [-2.8, 0.1]];
  const WALK = { slot: 13, speed: 0.95, accel: 0.75, swing: 0.56, both: 0.1, turn: 1.15, stance: 0.142, toe: 0.17, lift: 0.05 };
  // How a foot rolls: off the ball `ball` ahead of the ankle as the heel comes up, onto the heel `heel` behind it.
  const ROLL = { ball: 0.125, heel: -0.055, off: 0.66, strike: -0.3 };
  // Whom he greets: anyone who comes within `near` of him, in front or to his side (`round`), once until they have been
  // `far` off or `again` seconds have gone; for `hold` seconds, his gaze staying on them until `gaze`.
  const GREET = { near: 9.5, far: 14, again: 50, round: 2.3, hold: 4.2, clear: 3 };
  // Whoever comes within `near` metres he looks at until they are `far` off, as the mage does: his head and shoulders
  // as far as `neck`, and his body after them where he stands. On the move he looks over his shoulder.
  const GAZE = { near: 9, far: 10.5, neck: 0.6 };
  // Past `COARSE` m from the view he wears his coarse mesh, and past `STILL` his cloth holds still.
  const COARSE = 42, STILL = 90;
  const HAND = 0, FIST = 1, BLADE = 2;
  // The sprung joints, one channel each.
  const CH = {}, NAMES = ["neckY", "neckX", "neckZ", "backY", "backX", "backZ", "hipX", "hipY", "hipR", "hipL", "aLx", "aLy", "aLz", "eL", "wL", "wLz", "aRx", "aRy", "aRz", "eR", "wRx", "wRy", "lagX", "lagZ", "lagY", "go"]; NAMES.forEach((k, i) => { CH[k] = i; });
  const create = (lite) => {
    const FAR = mesh(1)(), M = lite ? FAR : mesh(0)(), looks = [], node = createNode({ scale: { x: S, y: S, z: S } }), N = {};
    const TREE = [["pelvis", null], ["torso", "pelvis"], ["head", "torso"], ["armL", "torso"], ["foreL", "armL"], ["handL", "foreL"], ["armR", "torso"], ["foreR", "armR"], ["handR", "foreR"], ["skirtL", "pelvis"], ["skirtR", "pelvis"], ["skirtB", "pelvis"],
      ["legL", "pelvis"], ["shinL", "legL"], ["footL", "shinL"], ["legR", "pelvis"], ["shinR", "legR"], ["footR", "shinR"]];
    const hang = (to, name) => {
      for (const kind of ["plate", "soft"]) if (M[name][kind]) { const n = createNode({ geometry: M[name][kind] }); addChild(to, n); looks.push({ n, near: M[name][kind], far: FAR[name][kind], phase: looks.length * 0.7 }); }
    };
    for (const [name, up] of TREE) {
      const j = JOINTS[name], p = up ? JOINTS[up] : [0, 0, 0];
      N[name] = createNode({ position: { x: j[0] - p[0], y: j[1] - p[1], z: j[2] - p[2] } });
      addChild(up ? N[up] : node, N[name]);
      if (M[name]) hang(N[name], name);
    }
    hang(N.handR, "sword");
    // Small-headed, as the great are.
    N.head.scale.x = N.head.scale.y = N.head.scale.z = 0.86;
    // The tabard before him and the long torn skirt about his sides and back, both hung from the pelvis.
    const tabard = drape(lite ? 5 : 14, lite ? 7 : 22, TABARD, 3), train = drape(lite ? 14 : 46, lite ? 7 : 20, TRAIN, 7);
    for (const c of [tabard, train]) addChild(N.pelvis, createNode({ geometry: c.geometry, position: { x: 0, y: -JOINTS.pelvis[1], z: 0 } }));

    const val = new Float64Array(NAMES.length), vel = new Float64Array(NAMES.length), aim = new Float64Array(NAMES.length);
    // Critically damped: `w` how quickly it gets there.
    const R = (n, x, y, z) => { n.rotation.x = x; n.rotation.y = y; n.rotation.z = z; };
    const ease = (i, w, dt) => { const x = val[i] - aim[i], t = (vel[i] + w * x) * dt, e = exp(-w * dt); val[i] = aim[i] + (x + t) * e; vel[i] = (vel[i] - w * t) * e; };
    const feet = [1, -1].map((s) => ({ s, x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, t: 1, age: 9, up: 0, pitch: 0, from: 0, land: 0, flex: 0, span: 0, gx: 0, gz: 0, gyaw: 0, ax: 0, ay: 0, az: 0 }));
    const LEG = [[N.legL, N.shinL, N.footL], [N.legR, N.shinR, N.footR]];
    // Where each leg's hip, knee and ankle are, off the ground's middle in the pelvis's turn: what the cloth hangs over.
    const bones = new Float64Array(18);
    const me = { x: 0, z: 0, yaw: 0, spin: 0, v: 0 };
    // Whom he is greeting: `who` (their record), where they are, how long, and which gesture.
    const met = new WeakMap(), greet = { who: null, t: 0, x: 0, y: 0, z: 0, kind: 0, seen: false, gone: 0 }, gaze = { who: null, x: 0, y: 0, z: 0, seen: false }, next = { rec: null, d: 0, x: 0, y: 0, z: 0 };
    let clock = 0, count = 0, blocked = false, homeX = 0, homeZ = 0, last = 0, placed = false, far = false;
    const post = () => BEAT[floor(Date.now() / 1000 / WALK.slot) % BEAT.length];
    const place = (x, z) => {
      homeX = x; homeZ = z;
      const p = post();
      me.x = x + p[0]; me.z = z + p[1]; me.yaw = me.v = me.spin = 0;
      for (const f of feet) { f.x = f.gx = me.x + f.s * WALK.stance * S; f.z = f.gz = me.z; f.yaw = f.gyaw = f.s * WALK.toe; f.t = 1; f.age = 9; }
      placed = false;
    };
    /** Someone at (x, z), their feet at `y`, this frame; `rec` any object that stays theirs. */
    const see = (rec, x, y, z) => {
      const dx = x - me.x, dz = z - me.z, d = hypot(dx, dz);
      if (abs(y) > 7) return;
      if (gaze.who === rec ? d < GAZE.far : d < GAZE.near && !gaze.who) { gaze.who = rec; gaze.x = x; gaze.y = y; gaze.z = z; gaze.seen = true; }
      let m = met.get(rec);
      if (d > GREET.far) { if (m) m.at = -1; return; }
      if (d < GREET.clear) { const p = post(), tx = homeX + p[0] - me.x, tz = homeZ + p[1] - me.z; if (tx * dx + tz * dz > 0) blocked = true; }
      if (greet.who === rec) { greet.x = x; greet.y = y; greet.z = z; greet.seen = true; return; }
      if (greet.who || d > GREET.near || abs(atan2(dx, dz)) > GREET.round) return;
      if (!m) { m = { at: -1 }; met.set(rec, m); }
      if (m.at >= 0 && clock - m.at < GREET.again) return;
      if (!next.rec || d < next.d) { next.rec = rec; next.d = d; next.x = x; next.y = y; next.z = z; }
    };
    const REACH = (THIGH + SHIN) * 0.988;
    const step = (dt) => {
      clock += dt;
      if (!greet.who && next.rec) { greet.who = next.rec; greet.t = 0; greet.gone = 0; greet.x = next.x; greet.y = next.y; greet.z = next.z; greet.kind = count++ % 3; met.get(next.rec).at = clock; }
      else if (greet.who) { greet.t += dt; greet.gone = greet.seen ? 0 : greet.gone + dt; if (greet.t > GREET.hold || (greet.gone > 0.6 && greet.t > 1.6)) greet.who = null; }
      greet.seen = false; next.rec = null;
      const busy = !!greet.who, t = greet.t, seen = busy ? greet : gaze, on = !!seen.who;

      // To his post: turned the way he goes, then to whoever he watches, or back to the water. He stops for whoever he
      // greets or is in the way.
      const p = post(), tx = homeX + p[0] - me.x, tz = homeZ + p[1] - me.z, d = hypot(tx, tz), going = d > 0.06 && !busy && !blocked;
      const along = atan2(tx, tz), bear = on ? atan2(seen.x - me.x, seen.z - me.z) : 0, wide = on ? wrap(bear - me.yaw) : 0;
      const face = busy ? bear : going ? (d > 0.3 ? along : me.yaw) : on ? me.yaw + wide - clamp(wide, -GAZE.neck, GAZE.neck) : 0.06 * sin(clock * 0.19);
      const off = wrap(face - me.yaw), lag = max(hypot(feet[0].x - feet[0].gx, feet[0].z - feet[0].gz), hypot(feet[1].x - feet[1].gx, feet[1].z - feet[1].gz));
      // He turns no faster than his feet come round with him.
      const rate = clamp(off * 1.6, -WALK.turn, WALK.turn) * (me.v > 0.3 ? 1 : lerp(1, 0.35, ramp(0.25, 0.55, lag)));
      me.spin += (rate - me.spin) * min(1, dt * 3.2); me.yaw = wrap(me.yaw + me.spin * dt);
      const want = going && (abs(off) < 0.4 || d < 0.3) ? min(WALK.speed, sqrt(2 * 0.55 * d)) : 0;
      me.v += clamp(want - me.v, -WALK.accel * 1.5 * dt, WALK.accel * dt);
      const vx = d > 1e-4 ? tx / d * me.v : 0, vz = d > 1e-4 ? tz / d * me.v : 0, go = min(d, me.v * dt);
      if (d > 1e-4) { me.x += tx / d * go; me.z += tz / d * go; }
      aim[CH.go] = min(1, me.v / WALK.speed * 1.15); ease(CH.go, 5, dt);
      const stride = val[CH.go];

      // The feet. One steps when the other has been down a moment and it is itself the further left behind; it is thrown
      // as far ahead of where he will be as it will be left behind, so his weight passes evenly over it.
      const sn = sin(me.yaw), cs = cos(me.yaw), moving = me.v > 0.1 || abs(me.spin) > 0.1, T = WALK.swing;
      let worst = -1, most = moving ? 0.12 : 0.07;
      for (let i = 0; i < 2; i++) {
        const f = feet[i], side = f.s * WALK.stance * S, left = f.t < 1 ? (1 - f.t) * T : T;
        if (f.t >= 1 || f.t < 0.72) {
          const lead = left + (T + 2 * WALK.both) * 0.5, soon = me.yaw + me.spin * left;
          f.gx = me.x + cos(soon) * side + vx * lead; f.gz = me.z - sin(soon) * side + vz * lead; f.gyaw = soon + f.s * WALK.toe;
        }
        const e = hypot(f.gx - f.x, f.gz - f.z) + abs(wrap(f.gyaw - f.yaw)) * 0.4;
        if (e > most) { most = e; worst = i; }
      }
      // Only ever the further one: the nearer never goes again while the other waits its turn.
      if (worst >= 0 && feet[worst].t >= 1 && feet[1 - worst].t >= 1 && feet[1 - worst].age > WALK.both) { const f = feet[worst]; f.t = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.from = f.pitch; f.span = min(1, most / 0.95); }
      for (let i = 0; i < 2; i++) {
        const f = feet[i];
        if (f.t < 1) {
          f.t = min(1, f.t + dt / T);
          // Off the toe slowly, through quickly with the knee leading, and down onto the heel.
          const k = ramp(0.0, 0.97, f.t);
          f.x = lerp(f.fx, f.gx, k); f.z = lerp(f.fz, f.gz, k); f.yaw = f.fyaw + wrap(f.gyaw - f.fyaw) * ramp(0.05, 0.85, f.t);
          f.up = WALK.lift * (0.4 + 0.9 * f.span) * sin(PI * f.t ** 0.85) ** 1.2;
          f.land = ROLL.strike * f.span * stride;
          f.pitch = f.from * (1 - ramp(0.05, 0.5, f.t)) + 0.2 * f.span * bell(f.t - 0.22, 0.14) * ramp(0, 0.12, f.t) + f.land * ramp(0.5, 0.92, f.t);
          f.age = 0;
        } else {
          f.up = 0; f.age += dt;
          const behind = -((f.x - me.x) * sn + (f.z - me.z) * cs) / S;
          f.pitch = f.land * (1 - ramp(0, 0.17, f.age)) + ROLL.off * ramp(0.03, 0.25, behind) * stride * ramp(0.05, 0.3, f.age);
        }
        // Where its ankle is, rolled over whichever end of the foot is down.
        const pivot = f.pitch > 0 ? ROLL.ball : ROLL.heel, cp = cos(f.pitch), sp = sin(f.pitch), fwd = pivot + ANKLE * sp - pivot * cp, fy = sin(f.yaw), fc = cos(f.yaw), wx = f.x + fy * fwd * S - me.x, wz = f.z + fc * fwd * S - me.z;
        f.ax = (wx * cs - wz * sn) / S; f.az = (wx * sn + wz * cs) / S; f.ay = ANKLE * cp + pivot * sp + f.up;
      }

      // The pelvis rides over the leg that bears him, as high as both can reach: up as it passes the foot, down as they
      // part. It turns with the leg going forward, and drops a little on the side that has left the ground.
      const A = feet[0], B = feet[1], part = A.az - B.az, breath = sin(clock * 1.25), rock = sin(clock * 0.33) + 0.4 * sin(clock * 0.71 + 1), air = (A.t < 1 ? 1 : 0) - (B.t < 1 ? 1 : 0), hx = JOINTS.legL[0];
      aim[CH.hipX] = (air > 0 ? B.ax : air < 0 ? A.ax : 0) * (0.2 + 0.1 * stride) + rock * 0.012 * (1 - stride);
      ease(CH.hipX, 6, dt);
      let high = JOINTS.pelvis[1] - 0.012 - 0.012 * stride - 0.003 * rock * rock * (1 - stride) - (busy ? 0.004 : 0);
      for (let i = 0; i < 2; i++) { const f = feet[i], ex = f.ax - val[CH.hipX] - f.s * hx, w = f.t < 1 ? 0.02 * sin(PI * f.t) : 0; high = min(high, f.ay + w + sqrt(max(0.2, REACH * REACH - ex * ex - f.az * f.az))); }
      aim[CH.hipY] = high - JOINTS.pelvis[1]; ease(CH.hipY, 15, dt);
      aim[CH.hipR] = clamp(-part * 0.42, -0.2, 0.2) * stride; aim[CH.hipL] = -air * 0.05 * stride + val[CH.hipX] * 0.25 * (1 - stride);
      ease(CH.hipR, 9, dt); ease(CH.hipL, 7, dt);
      const px = val[CH.hipX], py = JOINTS.pelvis[1] + min(val[CH.hipY], high - JOINTS.pelvis[1] + 0.006), hr = val[CH.hipR], hl = val[CH.hipL], cr = cos(hr), sr = sin(hr), cl = cos(hl), sl = sin(hl);
      N.pelvis.position.x = px; N.pelvis.position.y = py; N.pelvis.rotation.y = hr; N.pelvis.rotation.z = hl;
      for (let i = 0; i < 2; i++) {
        const f = feet[i], [leg, shin, foot] = LEG[i], turn = wrap(f.yaw - me.yaw) - hr, out = turn * 0.6, co = cos(out), so = sin(out);
        // The ankle in the pelvis's own turn, off this hip.
        const rx = f.ax - px, ry = f.ay - py, rz = f.az, qx = rx * cr - rz * sr, qz = rx * sr + rz * cr, ux = qx * cl + ry * sl - f.s * hx, uy = -qx * sl + ry * cl;
        const dx = ux * co - qz * so, dz = ux * so + qz * co, dist = hypot(dx, uy, dz) || 1, len = clamp(dist, 0.3, (THIGH + SHIN) * 0.9995), k = len / dist;
        const hip = acos(clamp((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), -1, 1)), knee = PI - acos(clamp((THIGH * THIGH + SHIN * SHIN - len * len) / (2 * THIGH * SHIN), -1, 1));
        const lz = asin(clamp(dx * k / len, -1, 1)), lx = atan2(-dz, -uy) - hip;
        leg.rotation.y = out; leg.rotation.z = lz; leg.rotation.x = lx; shin.rotation.x = knee; f.flex = -lx;
        foot.rotation.x = -(lx + knee) + f.pitch; foot.rotation.y = turn - out; foot.rotation.z = -lz - hl;
        const o = i * 9, kx = sin(lz) * THIGH, kz = -cos(lz) * sin(lx) * THIGH;
        bones[o] = f.s * hx; bones[o + 1] = JOINTS.pelvis[1]; bones[o + 2] = 0;
        bones[o + 3] = f.s * hx + kx * co + kz * so; bones[o + 4] = JOINTS.pelvis[1] - cos(lz) * cos(lx) * THIGH; bones[o + 5] = -kx * so + kz * co;
        bones[o + 6] = ux + f.s * hx; bones[o + 7] = JOINTS.pelvis[1] + uy; bones[o + 8] = qz;
      }

      // The head: over the water, slowly, and to whoever he watches; the nod, and what goes with it. Walking, his
      // shoulders turn against his hips and his head stays level and ahead of both.
      const look = on ? clamp(wrap(bear - me.yaw), -1.2, 1.2) : 0, flat = hypot(seen.x - me.x, seen.z - me.z), down = on ? clamp(atan2(1.8 * S - seen.y - 1, max(1.5, flat)), 0, 0.62) : 0;
      const nod = busy ? bell(t - 1.35, 0.36) + 0.35 * bell(t - 2.25, 0.26) : 0, g = busy ? ramp(0.5, 1.25, t) * ramp(GREET.hold - 0.35, GREET.hold - 1.25, t) : 0, scan = 0.42 * sin(clock * 0.23) + 0.22 * sin(clock * 0.57 + 1.3);
      const counter = -val[CH.hipR] * 1.75;
      aim[CH.backY] = (on ? look * 0.3 : scan * 0.16 * (1 - stride)) + counter;
      aim[CH.backX] = 0.025 + 0.008 * breath + 0.05 * stride + 0.018 * stride * (A.t < 1 || B.t < 1 ? 1 : 0) + nod * 0.13 + down * 0.1;
      aim[CH.backZ] = -val[CH.hipL] * 1.25 - val[CH.hipX] * 0.35;
      aim[CH.neckY] = (on ? look * 0.68 : scan * (1 - 0.55 * stride) - clamp(me.yaw, -1, 1) * 0.5 * stride) - (val[CH.backY] + val[CH.hipR]) * stride * 0.9;
      aim[CH.neckX] = (on ? down * 0.72 : 0.045 + 0.03 * sin(clock * 0.41)) + nod * 0.42 - 0.04 * stride;
      aim[CH.neckZ] = on ? 0.05 * sin(t * 0.9) : 0.02 * sin(clock * 0.37) - (val[CH.backZ] + val[CH.hipL]) * stride;
      // The cleaver, low across him while he stands and at his side, clear of his knees, as he walks; the free arm
      // swinging from the shoulder with the elbow after it, or in the gesture: a hand raised, a fist to the breast, or the
      // blade brought up before him.
      const swing = clamp(part, -0.4, 0.4), hand = greet.kind === HAND ? g : 0, fist = greet.kind === FIST ? g : 0, blade = greet.kind === BLADE ? g : 0;
      aim[CH.aLx] = -0.02 + swing * 1.15 * stride - 0.75 * hand - 0.36 * fist; aim[CH.aLy] = 0.1 + 0.3 * hand - 0.95 * fist; aim[CH.aLz] = 0.2 + 0.006 * breath + 0.2 * hand + 0.06 * fist;
      aim[CH.eL] = -0.34 - 0.5 * stride * clamp(0.35 - swing * 1.6, 0, 1) - 1.4 * hand - 1.4 * fist; aim[CH.wL] = -0.1 * hand - 0.1 * fist; aim[CH.wLz] = hand * 0.22 * sin((t - 1) * 5.2) * ramp(1, 1.5, t);
      aim[CH.aRx] = -0.16 - 0.2 * (1 - stride) - swing * 0.26 * stride - 0.4 * blade; aim[CH.aRy] = -0.05 + 0.2 * blade; aim[CH.aRz] = -0.24 - 0.006 * breath; aim[CH.eR] = -0.34 - 0.95 * blade;
      aim[CH.wRx] = 0.46 + 0.54 * stride - 0.02 * blade; aim[CH.wRy] = 1.85 * (1 - stride) * (1 - blade) + 0.08 + 0.3 * blade;
      for (let i = CH.neckY; i <= CH.neckZ; i++) ease(i, 6.5, dt);
      for (let i = CH.backY; i <= CH.backZ; i++) ease(i, 7, dt);
      for (let i = CH.aLx; i <= CH.wRy; i++) ease(i, i === CH.eL ? 5 : 6, dt);
      R(N.torso, val[CH.backX], val[CH.backY], val[CH.backZ]); R(N.head, val[CH.neckX], val[CH.neckY], val[CH.neckZ]);
      R(N.armL, val[CH.aLx], val[CH.aLy], val[CH.aLz]); N.foreL.rotation.x = val[CH.eL]; N.foreL.rotation.z = val[CH.wLz]; N.handL.rotation.x = val[CH.wL];
      R(N.armR, val[CH.aRx], val[CH.aRy], val[CH.aRz]); N.foreR.rotation.x = val[CH.eR]; N.handR.rotation.x = val[CH.wRx]; N.handR.rotation.y = val[CH.wRy];
      // Each hip's plates lifted by the thigh under them.
      N.skirtL.rotation.x = -0.5 * max(0, A.flex - 0.14); N.skirtR.rotation.x = -0.5 * max(0, B.flex - 0.14); N.skirtB.rotation.x = 0.35 * max(0, -min(A.flex, B.flex) - 0.1);
      // What the cloth has yet to hear of his moving and turning.
      aim[CH.lagX] = -(vx * cs - vz * sn) * 0.085; aim[CH.lagZ] = -(vx * sn + vz * cs) * 0.085; aim[CH.lagY] = -me.spin * 0.3;
      for (let i = CH.lagX; i <= CH.lagY; i++) ease(i, 3, dt);
      node.position.x = me.x; node.position.z = me.z; node.rotation.y = me.yaw;
    };
    // How far a point of cloth at (x, y, z) goes out along (nx, nz) to lie over the legs.
    const over = (x, y, z, nx, nz) => {
      let far = 0;
      for (let o = 0; o < 18; o += 9) {
        const a = y > bones[o + 4] ? o : o + 3, w = clamp((bones[a + 1] - y) / (bones[a + 1] - bones[a + 4] || 1), 0, 1.3), r = lerp(0.128, 0.098, clamp((JOINTS.pelvis[1] - y) / 0.45, 0, 1));
        const dx = x - lerp(bones[a], bones[a + 3], w), dz = z - lerp(bones[a + 2], bones[a + 5], w), dot = dx * nx + dz * nz, in2 = r * r - (dx * dx + dz * dz - dot * dot);
        if (in2 > 0) far = max(far, sqrt(in2) - dot);
      }
      return min(far, 0.5);
    };
    const wind = () => {
      const K = clock, gust = 0.55 + 0.3 * sin(K * 0.43) + 0.2 * sin(K * 0.97 + 1.7), lx = val[CH.lagX], lz = val[CH.lagZ];
      const C = tabard, V = C.verts;
      for (let j = 0, o = 0; j <= C.nv; j++) for (let i = 0; i <= C.nu; i++, o += 3) {
        const v = j / C.nv, s = i / C.nu * 2 - 1, len = 0.8 * C.rag[i], y = 1.115 - v * len, t = v * v;
        const x = s * (0.088 + 0.022 * v) + lx * t + 0.018 * t * sin(K * 0.8 + s), fold = 0.012 * (0.3 + v) * cos(s * 7 + 0.6 * sin(K * 0.6));
        let z = 0.176 + 0.05 * ramp(0, 0.35, v) - 0.03 * s * s + fold + t * (0.02 * sin(v * 5 - K * 1.9 + s * 1.5) - 0.02 * gust) + lz * t * 0.8;
        z += over(x, y, z, 0, 1) * ramp(0.08, 0.3, v);
        V[o] = x; V[o + 1] = y + 0.04 * t * abs(lz); V[o + 2] = z;
      }
      C.done();
      const U = train, Q = U.verts;
      for (let j = 0, o = 0; j <= U.nv; j++) for (let i = 0; i <= U.nu; i++, o += 3) {
        const v = j / U.nv, a = lerp(0.62, TAU - 0.62, i / U.nu), len = 0.88 * U.rag[i], y = 1.1 - v * len, t = v * v, n = sin(a), c = cos(a), back = ramp(0.3, -0.9, c);
        const f = 0.016 * v * cos(a * 13 + 0.5 * sin(K * 0.7)) + 0.009 * v * sin(a * 23 + 1), r = 0.19 + 0.085 * v + f, rz = 0.142 + 0.085 * v + f;
        let x = n * r + lx * t, z = c * rz + lz * t * 0.9 - t * back * (0.03 + 0.05 * gust) + t * 0.022 * sin(v * 5 - K * 2 + a * 2);
        const push = over(x, y, z, n, c) * ramp(0.05, 0.28, v); x += n * push; z += c * push;
        Q[o] = x; Q[o + 1] = y; Q[o + 2] = z;
      }
      U.done();
    };
    /** A point on him that burns, in the world, into `out`: along the blade, or the skull's mouth. */
    const ember = (out) => {
      const blade = Math.random() < 0.7, m = (blade ? N.handR : N.armR).world, x = blade ? 0.024 : -0.12, y = blade ? -0.11 + (Math.random() - 0.5) * 0.18 : 0.02, z = blade ? 0.5 + Math.random() * 0.65 : 0.13;
      out.x = m[0] * x + m[4] * y + m[8] * z + m[12]; out.y = m[1] * x + m[5] * y + m[9] * z + m[13]; out.z = m[2] * x + m[6] * y + m[10] * z + m[14];
      return out;
    };
    /** `dt` seconds on, after this frame's `see`s, for a view `off` metres away. */
    const update = (dt, off) => {
      if (!gaze.seen) gaze.who = null;
      gaze.seen = false;
      const coarse = off > (far ? COARSE - 4 : COARSE);
      if (coarse !== far) { far = coarse; for (let i = 0; i < looks.length; i++) looks[i].n.geometry = far ? looks[i].far : looks[i].near; }
      if (!placed) { for (let k = 0; k < 40; k++) step(1 / 30); placed = true; }
      // Even steps, so a slow frame moves him as a quick one does.
      last = min(0.12, last + dt);
      while (last > 1e-4) { const h = min(1 / 60, last); step(h); last -= h; }
      blocked = false;
      // The fire in him breathes.
      for (let i = 0; i < looks.length; i++) looks[i].n.glow = 0.82 + 0.13 * sin(clock * 1.25 + looks[i].phase) + 0.05 * sin(clock * 5.3 + looks[i].phase * 3);
      if (off < STILL) wind();
    };
    // Laid once before the renderer first measures it: a cloth's bounds are taken from where it starts.
    wind();
    return { node, at: me, place, see, update, ember, joints: N, greeting: greet, watching: gaze };
  };
  BL.keepKnight = { mesh, create };
})();
