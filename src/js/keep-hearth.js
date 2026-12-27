// The great lounge's fireplace, from the maintainer's picture of it: a square mouth between piers of rough stone under one
// worn beam, planks over it between two tall carved posts, an iron cage of fire on either, and on two chains before the planks a
// crest: an iron ring with a dragon down each side, waves, the Ooga Booga caveman on a medal at its foot, and in it one of
// the fleet's own great longships (keep-longship.js), small and pressed nearly flat, breathing fire. And the carved post
// (`pillar`) that stands against the walls of the halls dressed like it (keep-halls-layout.js `PROPS`).
//
// It is carved with the couch's tools (keep-couch.js `kit`), no pictures of its own and nothing baked. `mesh[level]` is all of it but
// the ship, its middle on the floor at the chimney breast's face, facing +z, plainer by distance (`FAR`, `level`), the
// canvas renderer's the last. `ship(near)` is the ship's parts as they stand under a node placed by `SHIP`.
(() => {
  "use strict";
  const BL = window.BL, { cachedSteps, cached, noShadow } = BL.models, LS = BL.keepLongship;
  const { kit, paint: { ink, char, IRON, WORN, ORANGE, GLOW } } = BL.keepCouch, { sin, cos, abs, min, max, hypot, PI, TAU, lerp, ramp, pause, hash, noise, rod, packed } = BL.keepSculpt;
  const FAR = [9, 20], KEEP = 0.88;
  // Its measures: the mouth's half breadth and height, the beam's foot, top and half length, where the posts stand and how tall.
  const MOUTH = { half: 1.5, top: 2.7 }, BEAM = { y: 2.72, h: 0.78, half: 3.28 }, POST = { x: 3.6, w: 0.62, d: 0.6, tall: 9.5 };
  // The crest's middle, its ring's half breadth and height, and how far below its middle it comes to a point.
  const CREST = { y: 5.62, z: 0.8, a: 2.08, b: 1.78, foot: 2.62 };
  // The ship in it: her keel's middle, her size, her bow's turn toward the room and how flat she is pressed.
  const SHIP = { x: -0.1, y: CREST.y - 0.74, z: CREST.z + 0.42, k: 0.045, yaw: 62 * PI / 180, flat: 0.3 };
  // The fire in its cages, [x, y, z, size].
  const CAGE = { y: 3.92, z: 1.0, r: 0.24 }, FLAMES = [-1, 1].map((s) => [s * POST.x, CAGE.y + 0.02, CAGE.z, 0.62]);

  // ---------- its colours ----------
  const timber = (flat, seed) => (x, y, z, out) => {
    const a = flat ? y : x, l = flat ? x : y, n = noise(a * 34 + seed, l * 2.4, z * 34), f = noise(a * 110 + seed, l * 7, z * 80 + 4), broad = noise(a * 3 + seed, l * 1.4, 3);
    ink(out, 78, 64, 54, 0.3 + 0.5 * n + 0.32 * f + 0.4 * broad);
  };
  const RUBBED = (x, y, z, out) => ink(out, 128, 100, 76, 0.55 + 0.6 * noise(x * 19, y * 19, z * 19));
  const STONE = (x, y, z, out) => ink(out, 74, 76, 82, 0.35 + 0.55 * noise(x * 7, y * 7, z * 7) + 0.4 * noise(x * 40, y * 40, z * 40));
  const CHIPPED = (x, y, z, out) => ink(out, 96, 94, 96, 0.4 + 0.6 * noise(x * 14, y * 14, z * 14));
  // Brick, lit by the fire before it, most at its foot.
  const brick = (seed) => (x, y, z, out) => { const lit = ramp(2.7, 0.2, y); ink(out, 150, 66, 34, (0.3 + 0.75 * lit) * (0.6 + 0.5 * noise(x * 9 + seed, y * 9, z * 9) + 0.25 * noise(x * 50, y * 50, z * 50)), 0.4 * lit); };
  const COPPER = [176, 130, 92], DARK = [30, 28, 28], RUNE = (x, y, z, out) => ink(out, 255, 138, 58, 1, 0.9);

  const build = function* (level, slice) {
    const T = kit(level), { M, fine, set, to, yaw, roll, block, line, plait, nail, crack, pelt, dragon, lit } = T;

    // ---------- the mouth ----------
    // Brick within, its back and its sides, laid to break joint; rough stone either side of it; the slab before it.
    for (let r = 0; r < 14; r++) for (const [wide, frame] of [[3.0, [to(0, 0, -1.5)]], [1.45, [yaw(PI / 2), to(-1.47, 0, -0.75)]], [1.45, [yaw(-PI / 2), to(1.47, 0, -0.75)]]]) {
      const n = Math.round(wide / 0.42), w = wide / n, half = r & 1 ? 0.5 : 0;
      for (let i = 0; i < n + (half ? 1 : 0); i++) { const x0 = max(-wide / 2, (i - half) * w - wide / 2), x1 = min(wide / 2, (i + 1 - half) * w - wide / 2); set(() => block(x1 - x0 - 0.02, 0.177, 0.06, brick(r * 7 + i), { sides: "f", cut: [1, 1], worn: brick(3) }), to((x0 + x1) / 2, r * 0.195, 0.015 * hash(r, i, 5)), ...frame); }
    }
    yield* pause(slice);
    for (const s of [-1, 1]) { let y = 0; for (let r = 0; r < 6; r++) { const h = 0.45, split = r & 1 ? 0.62 : 0.95; for (const [x0, x1] of [[MOUTH.half, MOUTH.half + split], [MOUTH.half + split, 3.3]]) { const j = hash(r, x0 * 9 + s, 3); set(() => block(x1 - x0 - 0.02, h - 0.02, 0.5 + 0.1 * j, STONE, { sides: "ftlr", cut: [3, 2], edge: 0.05, worn: CHIPPED }), roll((j - 0.5) * 0.02), to(s * (x0 + x1) / 2, y, 0.28)); } y += h; } }
    set(() => block(4.9, 0.1, 1.3, STONE, { sides: "ftlr", cut: [12, 3], edge: 0.03, worn: CHIPPED }), to(0, 0, 0.95));

    // ---------- the wall over it, its posts and its beams ----------
    for (let i = 0; i < 12; i++) { const w = 2 * POST.x / 12; set(() => { block(w - 0.012, 4.9, 0.08, timber(false, 11 + i * 3), { sides: "f", cut: [3, 12], worn: DIMMED }); if (i % 3 === 1) crack(0, 1.4 + i * 0.2, 0.041, 0.7, PI / 2, i); }, to((i - 5.5) * w, 3.3, 0.06 + 0.02 * hash(i, 1, 1))); }
    for (let i = 0; i < 3; i++) set(() => block(2 * POST.x, 0.44, 0.1, timber(true, 60 + i * 7), { sides: "ft", cut: [16, 2], worn: DIMMED }), to(0, 8.18 + i * 0.45, 0.09 + 0.02 * (i & 1)));
    set(() => block(2 * POST.x + 0.9, 0.42, 0.98, timber(true, 90), { cut: [16, 2], edge: 0.03, sides: "ftulr", worn: RUBBED }), to(0, POST.tall, 0.49));
    for (const s of [-1, 1]) {
      const F = to(s * POST.x, 0, POST.d / 2 + 0.02), side = POST.d / 2 + 0.001;
      set(() => block(POST.w + 0.2, 0.3, POST.d + 0.16, IRON, { edge: 0.03, cut: [4, 2] }), F); set(() => block(POST.w + 0.1, 0.12, POST.d + 0.08, IRON, { edge: 0.03, cut: [4, 1] }), to(0, 0.29, 0), F);
      set(() => block(POST.w, POST.tall - 0.4, POST.d, timber(false, 40 + s * 5), { sides: "flr", cut: [4, 22], edge: 0.03, worn: RUBBED }), to(0, 0.4, 0), F);
      // Knotwork up it below the cage and over it, on the face that looks out and the one toward the fire.
      for (const [a, x] of [[0, 0], [-s * PI / 2, -s * 0.01]]) for (const [y, long, turns] of [[0.55, 2.7, 4], [4.9, 4.2, 6]]) set(() => plait(long, 0.16, 3, turns, 0.026), to(0, y, side), yaw(a), to(x, 0, 0), F);
      for (const y of [3.42, 4.7]) { set(() => block(POST.w + 0.08, 0.11, POST.d + 0.06, IRON, { cut: [3, 1] }), to(0, y, 0), F); set(() => { for (const x of [-0.22, 0, 0.22]) nail(x, y + 0.055, POST.d / 2 + 0.032, 0.022); }, F); }
      // The cage: a dish on a bracket, six bars out and up from it to their points, two hoops round them.
      const G = to(s * POST.x, CAGE.y, CAGE.z), hoop = (r, y, thick) => set(() => rod(M, Array.from({ length: 17 }, (_, i) => [sin(i / 16 * TAU) * r, y, cos(i / 16 * TAU) * r]), thick, fine ? 6 : 4, fine ? 32 : 16, (x, y, z, e, out) => IRON(x, y, z, out)), G);
      const metal = (x, y, z, e, out) => IRON(x, y, z, out);
      set(() => rod(M, [[0, -0.52, -0.42], [0, -0.5, -0.2], [0, -0.36, -0.02], [0, -0.2, 0]], 0.045, 6, 10, metal), G);
      set(() => rod(M, [[0, -0.26, 0], [0, -0.2, 0], [0, -0.1, 0], [0, 0, 0], [0, 0.03, 0]], (t) => lerp(0.05, CAGE.r - 0.02, Math.sqrt(t)), fine ? 14 : 8, 8, metal), G);
      hoop(CAGE.r, 0.02, 0.026); hoop(CAGE.r + 0.035, 0.27, 0.024);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5, c = cos(a), q = sin(a), r = CAGE.r; set(() => rod(M, [[q * r * 0.9, -0.04, c * r * 0.9], [q * (r + 0.02), 0.12, c * (r + 0.02)], [q * (r + 0.04), 0.28, c * (r + 0.04)], [q * (r + 0.02), 0.42, c * (r + 0.02)]], (t) => t > 0.75 ? 0.03 * (1.02 - t) * 4 : 0.022, 5, 9, metal), G); }
    }
    yield* pause(slice);
    // The beam, worn and split, iron about its ends, the words cut along it either side of the crest's foot.
    set(() => { block(2 * BEAM.half, BEAM.h, 0.74, timber(true, 77), { sides: "ftulr", cut: [26, 5], edge: 0.045, worn: RUBBED }); for (let i = 0; i < 9; i++) crack(-3 + i * 0.7, 0.12 + 0.5 * hash(i, 4, 4), 0.371, 0.5, 0.03, i + 30); }, to(0, BEAM.y, 0.37));
    for (const s of [-1, 1]) { set(() => block(0.16, BEAM.h + 0.05, 0.8, IRON, { cut: [1, 4] }), to(s * (BEAM.half - 0.2), BEAM.y - 0.025, 0.37)); set(() => { for (const y of [0.15, 0.4, 0.65]) nail(0, y, 0, 0.026); }, to(s * (BEAM.half - 0.2), BEAM.y, 0.772)); }
    { const CELL = 0.036, glyph = BL.signGlyphs.SIGN_GLYPHS;
      "6F 6F 67 61 20 62 6F 6F 67 61".split(" ").forEach((word, n) => { const cx = (n < 5 ? -1 : 1) * lerp(0.6, 2.1, (n < 5 ? 4 - n : n - 5) / 4);
        for (let k = 0; k < word.length; k++) glyph[word[k]].forEach((row, r) => { for (const m of row.matchAll(/1+/g)) set(() => block(m[0].length * CELL, CELL, 0.012, RUNE, { sides: "f", cut: [1, 1], edge: 0.004, worn: RUNE }), to(cx + (k * 4 + m.index + m[0].length / 2 - 3.5) * CELL, BEAM.y + 0.36 + (2 - r) * CELL, 0.746)); }); }); }
    // A pelt thrown over either end of it.
    for (const s of [-1, 1]) {
      const wide = 0.62, up = 0.62, down = 0.42, all = up + down, top = BEAM.y + BEAM.h + 0.015, turn = (q) => min(1, q / 0.1) * PI / 2;
      const lay = (u, v) => { const q = v * all - up, x = s * 2.62 + (u - 0.5) * wide; return q < 0 ? [x, top + 0.02 * sin(PI * u), 0.72 + q] : [x, top - 0.06 + 0.06 * cos(turn(q)) - max(0, q - 0.09), 0.72 + 0.07 * sin(turn(q))]; };
      set(() => pelt(lay, wide * all, { nu: 9, nv: 12, long: 0.15, seed: 23 + s, keep: (u, v) => { const c = abs(2 * u - 1); return min(1.02 - c, 1.03 - v - 0.34 * c * c - 0.16 * noise(u * 7 + s, v * 6, 2)); }, hot: (u, v) => ramp(0.2, 0.08, abs(u - 0.5)) * ramp(0.35, 0.6, v) }));
    }
    yield* pause(slice);

    // ---------- the crest ----------
    const Q = to(0, CREST.y, CREST.z), { a: A, b: B } = CREST;
    // A band along `at(t)`, [x, y], `half` either side of it and `deep`, its edges rubbed, over `base`.
    const band = (at, half, deep, n, paint, base = 0) => {
      const S = [[-1, 0], [-1, 0.75], [-0.8, 1], [0.8, 1], [1, 0.75], [1, 0]], N = [[-1, 0], [-0.7, 0.7], [-0.3, 0.95], [0.3, 0.95], [0.7, 0.7], [1, 0]], C = [0, 0, 0, 0], rows = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = at(t), q0 = at(t - 0.004), q1 = at(t + 0.004), l = hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, sx = (q1[1] - q0[1]) / l, sy = -(q1[0] - q0[0]) / l, h = typeof half === "function" ? half(t) : half;
        rows.push(S.map(([u, w], j) => { const x = p[0] + sx * u * h, y = p[1] + sy * u * h, z = base + w * deep; (j > 0 && j < 5 && j !== 2 && j !== 3 ? WORN : paint)(x, y, z, C); return T.point(x, y, z, sx * N[j][0], sy * N[j][0], N[j][1], C); }));
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) T.face(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    };
    const oval = (k, from = 0, over = TAU) => (t) => { const a = from + over * t; return [cos(a) * A * k, sin(a) * B * k]; }, few = (a, b, c) => [a, b, c][level];
    // Knotwork along a path: `n` strands `half` either side of it.
    const braid = (at, half, n, turns, wide, tint, base) => { for (let k = 0; k < n; k++) line((t) => { const w = t * turns * TAU + k * TAU / n, p = at(t), q0 = at(t - 0.004), q1 = at(t + 0.004), l = hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, h = half * sin(w) * min(1, 6 * t, 6 * (1 - t)); return [p[0] + (q1[1] - q0[1]) / l * h, p[1] - (q1[0] - q0[0]) / l * h, base + 0.012 * sin(2 * w)]; }, Math.round(turns * few(20, 11, 7)), wide, 0.03, tint, 0.03); };
    // Its board, planks upright within the ring.
    for (let i = 0; i < 9; i++) { const w = 2 * A / 9, x = (i - 4) * w, tall = B * Math.sqrt(max(0, 1 - ((abs(x) - w * 0.1) / A) ** 2)) * 0.99; set(() => block(w - 0.012, 2 * tall, 0.05, timber(false, 120 + i), { sides: "f", cut: [3, 7], worn: DIMMED }), to(x, -tall, -0.02), Q); }
    set(() => { band(oval(1), 0.125, 0.14, few(96, 48, 28), IRON); for (let i = 0; i < 30; i++) { const p = oval(1)((i + 0.5) / 30); nail(p[0], p[1], 0.142, 0.03); } }, Q);
    for (const s of [-1, 1]) {
      const mirror = (p) => [s * p[0], p[1]];
      // A dragon looking away on either side of it, its neck a braid down round the ring to near its foot.
      const neck = (t) => mirror(oval(1.16 + 0.05 * sin(PI * t), -0.3, -0.72)(t));
      set(() => { band(neck, (t) => lerp(0.17, 0.07, t), 0.06, few(30, 16, 8), char(false, 5)); braid(neck, 0.115, 3, 2.6, 0.026, COPPER, 0.075); }, Q);
      set(dragon, to(0, 0, 0, 0.78), yaw(s < 0 ? PI : 0), to(s * (A + 0.22), -0.62, 0.08), Q);
      const up = (t) => mirror(oval(1.13, 0.75, 0.75)(t)); set(() => { band(up, (t) => 0.02 + 0.12 * sin(PI * t), 0.05, few(24, 12, 6), char(false, 6)); braid(up, 0.075, 3, 2, 0.02, COPPER, 0.06); }, Q);
      // Below, a rail from the ring down to its point, and knotwork between it and the ring.
      const rail = (t) => mirror([lerp(1.72, 0, max(0, t) ** 0.9), -1.22 - (CREST.foot - 1.22) * (0.42 * t + 0.58 * t * t * t)]);
      set(() => { band(rail, 0.07, 0.13, few(36, 18, 10), IRON); braid((t) => mirror([lerp(1.32, 0.5, t), lerp(-1.62, -1.92, t) - 0.03 * sin(PI * t)]), 0.1, 3, 1.8, 0.026, COPPER, 0.06); }, Q);
      // A chain from the ring to the beam over it, link by link.
      const foot = [s * 1.28, 1.44], links = Math.round((POST.tall - CREST.y - foot[1]) / 0.25); if (level < 2) for (let i = 0; i <= links; i++) set(() => rod(M, Array.from({ length: 13 }, (_, j) => { const a = j / 12 * TAU; return [sin(a) * 0.072, cos(a) * 0.155, 0]; }), 0.026, fine ? 6 : 4, fine ? 20 : 12, (x, y, z, e, out) => IRON(x, y, z, out)), yaw(i & 1 ? PI / 2 : 0), to(foot[0], foot[1] + 0.12 + i * 0.25, 0.07), Q);
      else set(() => block(0.06, POST.tall - CREST.y - foot[1], 0.06, IRON), to(foot[0], foot[1], 0.05), Q);
      set(() => block(0.26, 0.3, 0.16, IRON, { cut: [2, 2] }), roll(-s * 0.5), to(foot[0], foot[1] - 0.12, 0.02), Q);
    }
    // The board behind that foot, and a knot in its point.
    set(() => { for (const [x, w, h, y] of [[0, 0.9, 0.95, -2.3], [-0.72, 0.55, 0.62, -1.98], [0.72, 0.55, 0.62, -1.98]]) set(() => block(w, h, 0.05, char(false, 9), { sides: "f", cut: [3, 3], worn: DIMMED }), to(x, y, -0.02)); }, Q);
    set(() => plait(0.42, 0.08, 3, 1.2, 0.02), to(0, -2.42, 0.03), Q);
    yield* pause(slice);
    // The sea: swells one before another across the ring, each a curved face dark below and copper and orange at its lip.
    const across = (y) => A * 0.95 * Math.sqrt(max(0, 1 - (y / (B * 0.97)) ** 2)), C = [0, 0, 0, 0];
    [[-0.66, 0.1, 5.2, 0.4, 0.12], [-0.86, 0.11, 4.3, 2.1, 0.4], [-1.08, 0.1, 4.8, 4.0, 0.62], [-1.32, 0.07, 5.6, 5.4, 0.76]].forEach(([y0, amp, freq, ph, out], w) => {
      // Each sinks back toward the ring at its ends, so no cut end shows from the side.
      const half = across(y0 - 0.1), tuck = (x) => Math.sqrt(max(0.02, 1 - (x / half) ** 4)), stand = (x, v) => 0.06 + (out * 0.75 + 0.1 * sin(PI * min(1, v * 1.5)) - 0.12 * v) * tuck(x), n = few(56, 30, 16), m = 5, lip = (x) => y0 + amp * (sin(x * freq + ph) + 0.35 * sin(2 * (x * freq + ph) + 0.7)), rows = [];
      set(() => {
        for (let i = 0; i <= n; i++) { const x = lerp(-half, half, i / n), row = []; for (let j = 0; j <= m; j++) { const v = j / m, y = lip(x) - v * tuck(x) * 0.4, z = stand(x, v), hot = ramp(0.75, 0.05, v); ink(C, lerp(46, 214, hot), lerp(36, 128, hot), lerp(30, 70, hot), 0.55 + 0.7 * noise(x * 6, y * 14, w), 0.12 * hot); row.push(T.point(x, y, z, 0.3 * cos(x * freq + ph), 0.5 - v, 0.85, C)); } rows.push(row); }
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) T.face(rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], rows[i][j]);
        for (const [dy, tint, wide, e] of [[-0.02, ORANGE, 0.02, GLOW], [-0.09, COPPER, 0.014, 0], [-0.17, ORANGE, 0.012, 0.05]]) line((t) => { const x = lerp(-half, half, t), v = -dy / 0.4; return [x, lip(x) + dy + 0.02 * sin(x * 9 + w), stand(x, v) + 0.004]; }, n, wide, 0.02, tint, e);
      }, Q);
    });
    // The medal at its foot, the caveman on it.
    set(() => {
      const n = few(32, 18, 10), ids = []; for (const r of [0, 0.2, 0.36]) for (let i = 0; i < n; i++) { const a = i / n * TAU, x = cos(a) * r, y = sin(a) * r; char(false, 31)(x, y, 0, C); ids.push(T.point(x, y, 0.06, 0, 0, 1, C)); }
      for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) T.face(ids[r * n + i], ids[(r + 1) * n + i], ids[(r + 1) * n + (i + 1) % n], ids[r * n + (i + 1) % n]);
      band((t) => [cos(t * TAU) * 0.42, sin(t * TAU) * 0.42], 0.07, 0.12, n, IRON); for (let i = 0; i < 12; i++) nail(cos((i + 0.5) / 12 * TAU) * 0.42, sin((i + 0.5) / 12 * TAU) * 0.42, 0.122, 0.022);
      set(() => T.caveman(0.52), to(0, 0, 0.062));
    }, to(0, -1.62, 0.8), Q);
    set(() => rod(M, [[0, 0, 0], [0, 0, 0.2], [0, 0, 0.5], [0, 0, 0.78]], 0.3, few(16, 10, 6), 4, (x, y, z, e, out) => IRON(x, y, z, out)), to(0, -1.62, 0.02), Q);
    return lit((x, y) => lerp(1, 0.7, ramp(6, 9.5, y)));
  };
  // The planks' edges, no brighter than the planks.
  const DIMMED = (x, y, z, out) => ink(out, 52, 42, 35, 0.4 + 0.5 * noise(x * 19, y * 19, z * 19));

  // ---------- the post against a wall ----------
  // Its foot at 0, its back to the wall at z 0: black timber, knotwork up its three open faces, a dragon on it looking into the room.
  const PILLAR = { tall: 5.9, w: 0.46, d: 0.4 };
  const post = (level) => cached(() => {
    const { set, to, yaw, block, plait, nail, dragon, medal, lit } = kit(level), { tall, w, d } = PILLAR, F = to(0, 0, d / 2);
    set(() => block(w + 0.18, 0.24, d + 0.14, IRON, { sides: "ftlr", cut: [2, 1], edge: 0.03 }), F); set(() => block(w + 0.08, 0.12, d + 0.06, IRON, { sides: "ftlr", cut: [2, 1] }), to(0, 0.23, 0), F);
    set(() => block(w, tall - 0.3, d, char(false, 51), { sides: "flrt", cut: [2, 10], edge: 0.024 }), to(0, 0.32, 0), F);
    for (const [a, half, out] of [[0, 0.13, d / 2], [PI / 2, 0.1, w / 2], [-PI / 2, 0.1, w / 2]]) set(() => plait(tall - 0.6, half, 3, 8, 0.021), to(0, 0.46, out + 0.001), yaw(a), F);
    for (const y of [1.6, tall - 0.12]) set(() => block(w + 0.08, 0.1, d + 0.06, IRON, { sides: "ftulr", cut: [2, 1] }), to(0, y, 0), F);
    set(medal, to(0, 1.65, d / 2 + 0.03, 1.15), F); set(dragon, to(0, 0, 0, 0.72), yaw(-PI / 2), to(0, tall + 0.02, -0.04), F);
    return lit(() => 1);
  });
  // The bar a banner hangs from, its middle at 0.
  const bar = cached(() => { const { set, to, block, lit } = kit(1); set(() => block(1.95, 0.1, 0.1, char(true, 5), { cut: [4, 1] }), to(0, -0.05, 0)); for (const s of [-1, 1]) { set(() => block(0.14, 0.17, 0.17, IRON), to(s * 0.98, -0.085, 0)); set(() => block(0.07, 0.07, 0.3, IRON), to(s * 0.8, -0.035, -0.16)); } return noShadow(lit(() => 1)); });

  const mesh = [0, 1, 2].map((level) => cachedSteps(function* (slice) { return packed(yield* build(level, slice)); })), pillar = [post(1), post(2)];
  const steps = function* (slice = null) { for (const m of mesh) yield* m.steps(slice); for (const p of pillar) { p(); yield* pause(slice); } bar(); };
  /** Which of its levels to draw from `d` metres off, drawn at `now`. */
  const level = (d, now) => d > FAR[1] * (now === 2 ? KEEP : 1) ? 2 : d > FAR[0] * (now >= 1 ? KEEP : 1) ? 1 : 0;
  // The fire out of her dragon's mouth, in her own frame.
  const breath = cached(() => {
    const T = kit(1), { y, z } = LS.MOUTH, FIRE = (x, yy, zz, e, out) => { const t = ramp(z, z + 20, zz); ink(out, 255, lerp(200, 96, t), lerp(110, 24, t), 1, 1); };
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.4 + 0.25 * (i % 4), long = 12 + 8 * hash(i, 1, 1), up = (hash(i, 2, 2) - 0.6) * 6; rod(T.M, Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [cos(a) * r * (1 + 2 * t) + sin(t * 7 + i) * t, y - 1 + sin(a) * r * (1 + 2 * t) + up * t + 0.9 * sin(t * 8 + i * 2) * t, z - 1 + long * t]; }), (t) => 1.15 * (1 - t) ** 0.8 + 0.02, 5, 12, FIRE); }
    return noShadow(T.lit(() => 1));
  });
  const ship = (near) => [...LS.parts("great", "own", near), { geometry: breath(), yaw: 0 }];
  const plain = () => [...LS.flat("great", "own"), { geometry: breath(), yaw: 0 }];

  BL.keepHearth = { mesh, steps, level, SHIP, FLAMES, ship, plain, pillar, bar };
})();
