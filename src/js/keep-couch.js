// The great lounge's couch (keep-halls-layout.js `COUCH`), from the maintainer's picture of it: five seats in an arc facing the
// fire, of blackened timber worn to copper along every edge, orange knotwork carved along its foot and its boards, a wolf
// pelt with an orange streak over each seat and more over its back, three crests with the Ooga Booga caveman between pairs of
// dragons, and at either end a tall post wound with braided leather under a great dragon's head.
//
// All of it is sculpted here, no pictures and nothing baked. Each piece is made square, about its own middle, into one
// `mold` (keep-sculpt.js): `x` to its right, `y` up, `z` out toward whoever looks at it. `set` then lays what was made
// where it goes, by a frame, `(point) => point`, bending it round the arc on the way (`arc`). `mesh[level]` is the couch
// at three levels by distance (`FAR`, `level`), its middle the arc's middle on the floor; the canvas renderer has the last. `throne[level]` is the top level's high seat, from the maintainer's picture too, one geometry
// made of the same work, and drawn `SIZE` times as large as it is made here.
(() => {
  "use strict";
  const BL = window.BL, { cachedSteps } = BL.models, C = BL.keepHallsLayout.COUCH, SIZE = BL.keepHallsLayout.THRONE.size;
  const { sin, cos, abs, min, max, hypot, PI, TAU, clamp, lerp, ramp, bell, pause, hash, noise, mold, rod, packed } = BL.keepSculpt;
  // Tufts to a pelt's square metre, how finely knotwork is cut, how many cells a plank has to the metre, and small work.
  const LEVELS = [{ fur: 680, knot: 0.8, cell: 8, fine: true }, { fur: 190, knot: 0.5, cell: 3, fine: false }, { fur: 40, knot: 0.3, cell: 0, fine: false }];
  // Past these many metres from the eye it is drawn plainer, and finer again `KEEP` of the way back.
  const FAR = [8, 20], THRONE_FAR = [6, 16], KEEP = 0.88;
  const BAY = C.half * 2 / C.seats;

  // The Ooga Booga caveman, out of the logo without its lettering, as the ships' sails have him.
  const OOGA = BL.keepModels.shipKit.LOGO_MARK.slice(0, 83).map((row) => row.slice(5, 75));

  // ---------- its colours: into `out`, red, green, blue and how far it glows ----------
  const ink = (out, r, g, b, k, e = 0) => { out[0] = r * k; out[1] = g * k; out[2] = b * k; out[3] = e; };
  const INK = [0, 0, 0, 0];
  // The hall's light is all fire, and turns a grey brown and a brown orange: so what should look black is painted cool, and
  // copper pale.
  // Timber charred black, its grain along `y` (or `x` where `flat`), and iron.
  const char = (flat, seed) => (x, y, z, out) => {
    const a = flat ? y : x, l = flat ? x : y, n = noise(a * 46 + seed, l * 3.5, z * 46), f = noise(a * 120 + seed, l * 9, z * 90 + 4), broad = noise(a * 5 + seed, l * 2.2, 3);
    ink(out, 38, 42, 47, 0.42 + 0.55 * n + 0.32 * f + 0.25 * broad);
  };
  const IRON = (x, y, z, out) => ink(out, 50, 54, 60, 0.45 + 0.5 * noise(x * 30, y * 30, z * 30) + 0.35 * noise(x * 90, y * 90, z * 90));
  const HIDE = (x, y, z, out) => ink(out, 32, 34, 38, 0.45 + 0.6 * noise(x * 14, y * 14, z * 14) + 0.3 * noise(x * 60, y * 60, z * 60));
  const LEATHER = (x, y, z, e, out, u, v) => { const n = noise(x * 60, y * 60, z * 60); ink(out, 84, 66, 56, 0.4 + 0.5 * n + 0.45 * abs(((v * 44 + u) % 1) - 0.5)); };
  // Copper where an edge is rubbed bare: brighter in some places than others.
  const WORN = (x, y, z, out) => { const n = ramp(0.25, 0.85, noise(x * 17 + 9, y * 17, z * 17) * 0.6 + 0.4 * noise(x * 60, y * 60, z * 60)); ink(out, lerp(50, 196, n), lerp(50, 150, n), lerp(54, 112, n), 1); };
  const ORANGE = [206, 92, 44], GLOW = 0.13;

  // ---------- its tools ----------
  /** What it is made with at `level`, into a mold of its own (`M`): the hearth is made with them too (keep-hearth.js). `lit(dim)` is
   *  what was made as a geometry, `dim(x, y, z)` of its light left at each point. */
  const kit = (level) => {
    const { fur, knot, cell, fine } = LEVELS[level], M = mold();
    const point = (x, y, z, nx, ny, nz, c) => { M.verts.push(x, y, z); M.norms.push(nx, ny, nz); M.pigment.push(c[0], c[1], c[2]); M.heat.push(c[3]); return M.heat.length - 1; };
    const face = (...i) => { const P = M.pigment, H = M.heat; let e = 0; for (const k of i) e += H[k]; M.faces.push({ i, color: [P[i[0] * 3], P[i[0] * 3 + 1], P[i[0] * 3 + 2]], emissive: Math.round(e / i.length * 8) / 8 }); };
    /** What `make` makes, laid by each of `frames` in turn. */
    const set = (make, ...frames) => {
      const from = M.verts.length; make();
      const V = M.verts, N = M.norms, E = 0.002;
      for (let o = from; o < V.length; o += 3) for (const F of frames) {
        const p = F([V[o], V[o + 1], V[o + 2]]), q = F([V[o] + N[o] * E, V[o + 1] + N[o + 1] * E, V[o + 2] + N[o + 2] * E]), l = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
        for (let k = 0; k < 3; k++) { V[o + k] = p[k]; N[o + k] = (q[k] - p[k]) / l; }
      }
    };
    // Frames: moved, turned about each axis and sized; and round the arc, `at` round it and `r` out, facing its middle.
    const to = (x, y, z, k = 1) => (p) => [p[0] * k + x, p[1] * k + y, p[2] * k + z];
    const yaw = (a) => { const c = cos(a), s = sin(a); return (p) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s]; };
    const pitch = (a) => { const c = cos(a), s = sin(a); return (p) => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
    const roll = (a) => { const c = cos(a), s = sin(a); return (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
    const arc = (at, r) => (p) => { const a = at - p[0] / r, d = r - p[2]; return [sin(a) * d, p[1], cos(a) * d]; };
    // A block `w` by `h` by `d`, its foot at 0: every edge rounded off and rubbed to copper. `sides` are those it has (`f`ront,
    // `b`ack, `t`op, `u`nder, `l`eft, `r`ight), `cut` the cells across its breadth and up it, `edge` its rounding.
    const SIDES = { f: [[1, 0, 0], [0, 1, 0]], b: [[-1, 0, 0], [0, 1, 0]], t: [[1, 0, 0], [0, 0, -1]], u: [[1, 0, 0], [0, 0, 1]], r: [[0, 0, -1], [0, 1, 0]], l: [[0, 0, 1], [0, 1, 0]] };
    const block = (w, h, d, paint, { sides = "fbtlr", cut = null, edge = 0.013, worn = WORN } = {}) => {
      const S = [w / 2, h / 2, d / 2], b = min(edge, w / 5, h / 5, d / 5), c = b * 0.35;
      for (const side of sides) {
        const [A, B] = SIDES[side], N = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], half = (X) => abs(X[0]) * S[0] + abs(X[1]) * S[1] + abs(X[2]) * S[2], ha = half(A), hb = half(B), hn = half(N);
        if (level === 2) { const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const [x, y, z] = [0, 1, 2].map((k) => A[k] * ha * i + B[k] * hb * j + N[k] * hn + (k === 1 ? S[1] : 0)); paint(x, y, z, INK); return point(x, y, z, ...N, INK); }); face(...ids); continue; }
        const cells = (X, H) => cut ? max(1, Math.round((X[0] ? cut[0] : X[1] ? cut[1] : 1) * (cell ? 1 : 0.5))) : max(1, Math.round(2 * H * cell)), na = cells(A, ha), nb = cells(B, hb), ids = [];
        const along = (i, n, H) => i === 0 ? -H + c : i === n + 2 ? H - c : -H + b + (2 * H - 2 * b) * (i - 1) / n;
        for (let j = 0; j <= nb + 2; j++) for (let i = 0; i <= na + 2; i++) {
          const ea = i === 0 ? -1 : i === na + 2 ? 1 : 0, eb = j === 0 ? -1 : j === nb + 2 ? 1 : 0, rim = ea || eb, a = along(i, na, ha), v = along(j, nb, hb), n = hn - (rim ? c : 0);
          const x = A[0] * a + B[0] * v + N[0] * n, y = A[1] * a + B[1] * v + N[1] * n + S[1], z = A[2] * a + B[2] * v + N[2] * n, nx = N[0] + A[0] * ea + B[0] * eb, ny = N[1] + A[1] * ea + B[1] * eb, nz = N[2] + A[2] * ea + B[2] * eb, l = hypot(nx, ny, nz);
          (rim ? worn : paint)(x, y, z, INK); ids.push(point(x, y, z, nx / l, ny / l, nz / l, INK));
        }
        const row = na + 3; for (let j = 0; j < nb + 2; j++) for (let i = 0; i < na + 2; i++) { const o = j * row + i; face(ids[o], ids[o + 1], ids[o + row + 1], ids[o + row]); }
      }
    };
    // A raised line through `at(t)`, [x, y, z], 0 to 1 in `n` pieces, `wide` half across, `high` proud of where it lies.
    const LINE = level < 2 ? [[-1, 0], [-0.62, 1], [0.62, 1], [1, 0]] : [[-1, 0.6], [1, 0.6]];
    const line = (at, n, wide, high, tint = ORANGE, e = GLOW) => {
      let last = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = at(t), a = at(max(0, t - 0.4 / n)), b = at(min(1, t + 0.4 / n)), l = hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = (b[1] - a[1]) / l, sy = -(b[0] - a[0]) / l, k = 0.78 + 0.4 * noise(p[0] * 40, p[1] * 40, 7), ids = [];
        for (const [s, up] of LINE) { const dark = up ? 1 : 0.3, m = up ? 0.35 : 0.9, q = hypot(1, m); ink(INK, tint[0], tint[1], tint[2], k * dark, e * dark); ids.push(point(p[0] + sx * s * wide, p[1] + sy * s * wide, p[2] + high * up, sx * Math.sign(s) * m / q, sy * Math.sign(s) * m / q, 1 / q, INK)); }
        // Its way across is to its right, so its face comes out toward +z.
        if (last) for (let s = 0; s < ids.length - 1; s++) face(last[s], last[s + 1], ids[s + 1], ids[s]);
        last = ids;
      }
    };
    // Knotwork `long` up from 0 (or across from its middle, where `flat`), `half` either side: `n` strands plaited `turns` times, each going over
    // and under the rest, drawn together to a point at either end.
    const plait = (long, half, n, turns, wide, flat = false) => {
      for (let k = 0; k < n; k++) line((t) => {
        const w = t * turns * TAU + k * TAU / n, s = sin(w), end = ramp(0, 0.35 / turns, t) * ramp(1, 1 - 0.35 / turns, t), across = half * lerp(0.25, 1, end) * (s * (1.18 - 0.18 * s * s)), y = long * t;
        const z = 0.006 + 0.0045 * (sin(2 * w) + 0.6 * cos(w)); return flat ? [y - long / 2, across, z] : [across, y, z];
      }, max(6, Math.round(turns * 20 * knot)), wide, 0.007);
    };
    // A nail's head, copper.
    const nail = (x, y, z, r = 0.014) => {
      if (!fine) return;
      ink(INK, 190, 146, 108, 1.05); const top = point(x, y, z + r * 0.75, 0, 0, 1, INK), ids = []; ink(INK, 84, 70, 60, 1);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ids.push(point(x + cos(a) * r, y + sin(a) * r, z, cos(a) * 0.8, sin(a) * 0.8, 0.6, INK)); }
      for (let i = 0; i < 6; i++) face(top, ids[i], ids[(i + 1) % 6]);
    };
    // A split in the timber from (x, y), `long`, running the way `a` says, copper showing in it.
    const crack = (x, y, z, long, a, seed) => { if (fine) line((t) => { const j = (hash(Math.round(t * 5), seed, 3) - 0.5) * 0.035 * sin(PI * t); return [x + cos(a) * long * t - sin(a) * j, y + sin(a) * long * t + cos(a) * j, z]; }, 5, 0.003, 0.002, [150, 112, 80], 0); };
    // A lock of fur from `p` along `d` on a hide that faces `n`: a ridged blade, dark at its root and pale at its tip, orange as far as `hot`.
    const tuft = (p, n, d, long, wide, tone, hot) => {
      let sx = d[1] * n[2] - d[2] * n[1], sy = d[2] * n[0] - d[0] * n[2], sz = d[0] * n[1] - d[1] * n[0]; const l = hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const v = (t, side, up, k) => {
        const w = wide * side, h = up * wide * 0.6 + long * 0.2 * sin(t * 2.6), pale = t * t * 0.5 * (1 - hot);
        ink(INK, lerp(lerp(58, 150, pale), 226, hot), lerp(lerp(55, 142, pale), 98, hot), lerp(lerp(55, 134, pale), 40, hot), tone * k, hot * 0.13 * t);
        const nx = n[0] + sx * side * 0.5 + d[0] * 0.25 * t, ny = n[1] + sy * side * 0.5 + d[1] * 0.25 * t, nz = n[2] + sz * side * 0.5 + d[2] * 0.25 * t, m = hypot(nx, ny, nz);
        return point(p[0] + d[0] * long * t + sx * w + n[0] * h, p[1] + d[1] * long * t + sy * w + n[1] * h, p[2] + d[2] * long * t + sz * w + n[2] * h, nx / m, ny / m, nz / m, INK);
      };
      const a = v(0, -0.7, 0, 0.46), b = v(0, 0, 1, 0.54), c = v(0, 0.7, 0, 0.46), e = v(0.42, -1, 0, 0.76), f = v(0.42, 0, 1, 0.98), g = v(0.42, 1, 0, 0.8), tip = v(1, 0, 0, 1.3);
      if (level < 2) { face(a, b, f, e); face(b, c, g, f); } else face(a, c, g, e);
      face(e, f, tip); face(f, g, tip);
    };
    // A pelt: a hide over `f(u, v)`, u across and v down it, `area` square metres, and locks over it from its foot up, each combed `comb(u, v)` =
    // [across, down], `long`. `keep(u, v)` says where there is any (over 0), `hot(u, v)` how orange it is there.
    const pelt = (f, area, { nu = 12, nv = 10, long = 0.15, seed = 0, keep = () => 1, comb = () => [0, 1], hot = () => 0, stand = 0.2 } = {}) => {
      const q = level ? 0.6 : 1, a = Math.round(nu * q), b = Math.round(nv * q), ids = [], E = 0.01;
      const lie = (u, v) => { const p = f(u, v), U = f(u + E, v), V = f(u, v + E), x = [U[0] - p[0], U[1] - p[1], U[2] - p[2]], y = [V[0] - p[0], V[1] - p[1], V[2] - p[2]]; let n = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]]; const l = hypot(n[0], n[1], n[2]) || 1; n = n.map((c) => c / l); return { p, n, x, y }; };
      for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const { p, n } = lie(i / a, j / b); ink(INK, 48, 46, 45, 0.6 + 0.4 * noise(p[0] * 30, p[1] * 30, p[2] * 30)); ids.push(point(p[0], p[1], p[2], n[0], n[1], n[2], INK)); }
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (keep((i + 0.5) / a, (j + 0.5) / b) > 0) { const o = j * (a + 1) + i; face(ids[o + a + 1], ids[o + a + 2], ids[o + 1], ids[o]); }
      const total = Math.round(area * fur), wide = (fine ? 0.24 : 0.34) / Math.sqrt(fur);
      for (let i = 0; i < total; i++) {
        // Spread evenly, in no rows.
        const v = 1 - (i + 0.5) / total, u = (i * 0.618034 + (hash(i, 2, seed) - 0.5) * 0.05 + 1) % 1; if (keep(u, v) <= 0) continue;
        const { p, n, x, y } = lie(u, v), h1 = hash(i, 5, seed), h2 = hash(i, 7, seed), clump = noise(p[0] * 9 + seed, p[1] * 9, p[2] * 9) - 0.5, [ca, cd] = comb(u, v), lx = hypot(...x) || 1, ly = hypot(...y) || 1, sway = ca + clump * 1.7 + (h1 - 0.5) * 0.6;
        const d = [0, 1, 2].map((k) => x[k] / lx * sway + y[k] / ly * cd + n[k] * stand * (0.6 + 0.8 * h2)), l = hypot(...d);
        tuft(p, n, d.map((c) => c / l), long * (0.7 + 0.6 * h2), wide * (0.75 + 0.5 * h1), 0.68 + 0.8 * noise(p[0] * 13 + 5, p[1] * 13, p[2] * 13 + seed) + 0.2 * h1, clamp(hot(u, v) + (h2 - 0.5) * 0.5 * (hot(u, v) > 0.05 ? 1 : 0), 0, 1));
      }
    };

    // ---------- a dragon's head, looking along +x, its neck's foot at 0, about as tall as 1.1 ----------
    // Cut in facets round `rings` of [x, y, which way it runs, half its height, half its breadth], copper down every edge.
    const facets = (rings, tone = 1, eight = [[1, 0.6], [0.55, 1], [-0.55, 1], [-1, 0.6], [-1, -0.6], [-0.55, -1], [0.55, -1], [1, -0.6]]) => {
      const at = ([x, y, a, h, w], [s, u]) => [x - sin(a) * h * u, y + cos(a) * h * u, w * s], run = fine ? [0, 0.16, 0.84, 1] : [0, 1];
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 8; k++) {
        const p = at(rings[i], eight[k]), q = at(rings[i], eight[(k + 1) % 8]), r = at(rings[i + 1], eight[k]), s = at(rings[i + 1], eight[(k + 1) % 8]);
        const ux = s[0] - p[0], uy = s[1] - p[1], uz = s[2] - p[2], vx = r[0] - q[0], vy = r[1] - q[1], vz = r[2] - q[2]; let nx = uz * vy - uy * vz, ny = ux * vz - uz * vx, nz = uy * vx - ux * vy; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const row = (a, b) => run.map((t) => { const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); if (t === 0 || t === 1) { if (fine) WORN(x, y, z, INK); else ink(INK, 74, 72, 74, 0.9); } else ink(INK, 50, 53, 57, tone * (0.5 + 0.7 * noise(x * 26, y * 26, z * 26))); return point(x, y, z, nx, ny, nz, INK); });
        const A = row(p, q), B = row(r, s); for (let t = 0; t < run.length - 1; t++) face(A[t], B[t], B[t + 1], A[t + 1]);
      }
    };
    const thorn = (x, y, z, dx, dy, dz, r, tint) => { const ids = []; for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; ink(INK, tint[0], tint[1], tint[2], 0.6); ids.push(point(x + cos(a) * r, y, z + sin(a) * r, cos(a), 0, sin(a), INK)); } ink(INK, tint[0], tint[1], tint[2], 1.15); const tip = point(x + dx, y + dy, z + dz, 0, Math.sign(dy), 0, INK); for (let i = 0; i < 4; i++) dy > 0 ? face(ids[(i + 1) % 4], ids[i], tip) : face(ids[i], ids[(i + 1) % 4], tip); };
    const dragon = (ears = true) => {
      const D = PI / 180, NECK = [[0.02, -0.02, 90, 0.185, 0.15], [-0.05, 0.14, 100, 0.18, 0.15], [-0.08, 0.3, 90, 0.175, 0.148], [-0.05, 0.45, 72, 0.175, 0.148], [0.03, 0.58, 45, 0.175, 0.15], [0.14, 0.67, 14, 0.165, 0.152], [0.26, 0.69, -8, 0.145, 0.142], [0.35, 0.685, -12, 0.115, 0.118], [0.43, 0.665, -13, 0.088, 0.095], [0.56, 0.635, -12, 0.076, 0.082], [0.68, 0.615, -10, 0.084, 0.08], [0.76, 0.592, -20, 0.055, 0.056], [0.785, 0.585, -20, 0.008, 0.01]];
      const JAW = [[0.13, 0.55, -30, 0.085, 0.125], [0.27, 0.465, -36, 0.062, 0.1], [0.41, 0.37, -30, 0.046, 0.075], [0.54, 0.315, -10, 0.044, 0.06], [0.62, 0.32, 12, 0.03, 0.036], [0.64, 0.325, 12, 0.005, 0.008]];
      const turned = (R) => R.map(([x, y, a, h, w]) => [x, y, a * D, h, w]), some = (R) => fine ? R : R.filter((r, i) => i % 2 === 0 || i === R.length - 1);
      facets(turned(some(NECK))); facets(turned(some(JAW)), 0.8);
      for (const s of [-1, 1]) {
        // An ear swept up and back, with a second behind it; the brow over a small burning eye; its fangs.
        if (ears) set(() => facets(turned([[0.17, 0.74, 125, 0.085, 0.03], [0.07, 0.9, 128, 0.085, 0.03], [-0.04, 1.03, 132, 0.055, 0.02], [-0.13, 1.13, 134, 0.004, 0.004]])), pitch(s * 0.2), to(0, 0, s * -0.06));
        if (level === 2) continue;
        set(() => facets(turned([[0.02, 0.7, 150, 0.06, 0.025], [-0.1, 0.78, 152, 0.05, 0.022], [-0.24, 0.86, 154, 0.004, 0.004]])), to(0, 0, s * 0.11));
        set(() => facets(turned([[0.18, 0.79, -12, 0.03, 0.03], [0.32, 0.775, -16, 0.034, 0.034], [0.43, 0.735, -20, 0.012, 0.014]])), to(0, 0, s * 0.105));
        { const z = s * 0.142, y = 0.715, x = 0.335; ink(INK, 255, 130, 40, 1, 0.8); const ids = []; for (let i = 0; i < 6; i++) { const a = s * i / 6 * TAU; ids.push(point(x + cos(a) * 0.026, y + sin(a) * 0.017, z - s * 0.012, 0, 0, s, INK)); } const eye = point(x, y, z, 0, 0, s, INK); for (let i = 0; i < 6; i++) face(eye, ids[i], ids[(i + 1) % 6]); }
        const BONE = [196, 158, 116];
        for (const [x, y, h, r] of [[0.7, 0.55, -0.11, 0.019], [0.6, 0.565, -0.06, 0.014], [0.52, 0.575, -0.055, 0.013], [0.44, 0.585, -0.05, 0.012]]) thorn(x, y, s * 0.052, -0.012, h, 0, r, BONE);
        for (const [x, y, h, r] of [[0.58, 0.335, 0.1, 0.017], [0.5, 0.35, 0.055, 0.013], [0.42, 0.4, 0.05, 0.012]]) thorn(x, y, s * 0.036, -0.012, h, 0, r, BONE);
        if (!fine) continue;
        // Scrolls carved down its neck and its cheek, and a nostril.
        const copper = [170, 130, 96], scroll = (x, y, r, turns, way) => line((t) => { const a = way * t * turns * TAU + 1, k = r * (1 - 0.82 * t); return [s * (x + cos(a) * k), y + sin(a) * k, 0]; }, 18, 0.009, 0.009, copper, 0);
        set(() => { scroll(-0.065, 0.4, 0.1, 1.5, 1); scroll(-0.05, 0.17, 0.09, 1.3, -1); scroll(0.12, 0.66, 0.07, 1.2, 1); line((t) => [s * lerp(0.4, 0.7, t), 0.655 - 0.055 * t + 0.012 * sin(t * 9), -0.062], 8, 0.006, 0.006, copper, 0); }, to(0, 0, 0.149), yaw(s > 0 ? 0 : PI));
      }
      // The spines down its nape.
      if (fine) for (const [x, y, a] of [[-0.07, 0.7, 2.5], [-0.2, 0.55, 2.8], [-0.255, 0.38, 3.0], [-0.245, 0.2, 3.1]]) facets([[x + 0.05, y, a, 0.045, 0.02], [x - 0.07, y + 0.07, a - 0.2, 0.004, 0.004]]);
    };

    // The stave: eight arms, each barbed three times.
    const stave = () => {
      for (let k = 0; k < 8; k++) set(() => {
        const L = k & 1 ? 0.27 : 0.33; line((t) => [0, 0.015 + (L - 0.015) * t, 0], 3, 0.0125, 0.009);
        for (const y of [0.45, 0.65, 0.85]) for (const s of [-1, 1]) line((t) => [s * 0.058 * t, L * y + 0.05 * t, 0], 1, 0.0095, 0.008);
      }, roll(k * PI / 4));
    };
    // The Ooga Booga caveman `h` tall about 0, a hair proud (more where the canvas renderer must sort him over the crest): his mark's cells (`OOGA`) blurred, and cut where they are half
    // full, so his outline runs smooth; whole cells beside each other are one face.
    const caveman = (h) => {
      const step = [1, 1.6, 3][level], k = h / OOGA.length, cols = Math.ceil(OOGA[0].length / step) + 2, rows = Math.ceil(OOGA.length / step) + 2, cell = (c, r) => OOGA[r] && OOGA[r][c] === "X" ? 1 : 0;
      const full = (c, r) => { let s = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = x || y ? x && y ? 0.35 : 0.6 : 1; s += q * cell(Math.floor(c) + x, Math.floor(r) + y); w += q; } return s / w - 0.47; };
      const F = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c) => full((c - 1) * step + 0.5, (r - 1) * step + 0.5)));
      const at = (c, r) => { const x = ((c - 1) * step + 0.5 - OOGA[0].length / 2) * k, y = (OOGA.length / 2 - (r - 1) * step - 0.5) * k; ink(INK, ...ORANGE, 0.85 + 0.3 * noise(x * 40, y * 40, 7), GLOW); return point(x, y, level === 2 ? 0.06 : 0.005, 0, 0, 1, INK); };
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const whole = (i) => i < cols && F[r][i] > 0 && F[r][i + 1] > 0 && F[r + 1][i] > 0 && F[r + 1][i + 1] > 0;
        if (whole(c)) { const from = c; while (whole(c + 1)) c++; face(at(from, r + 1), at(c + 1, r + 1), at(c + 1, r), at(from, r)); continue; }
        const ring = [[c, r + 1], [c + 1, r + 1], [c + 1, r], [c, r]], out = [];
        ring.forEach(([x, y], i) => { const [u, v] = ring[(i + 1) % 4], a = F[y][x], b = F[v][u]; if (a > 0) out.push(at(x, y)); if (a > 0 !== b > 0) { const t = a / (a - b); out.push(at(lerp(x, u, t), lerp(y, v, t))); } });
        if (out.length > 2) face(...out);
      }
    };
    // A medal cut with a wheel of runes.
    const medal = () => {
      const rings = [[0, 0.03], [0.075, 0.03], [0.1, 0.034], [0.118, 0.046], [0.135, 0.046], [0.147, 0.03], [0.147, 0]], n = fine ? 24 : 10; let last = null;
      for (const [r, z] of rings) { const ids = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, m = r > 0.14 ? 0.8 : r > 0.11 ? 0.4 : 0; ink(INK, 128, 104, 82, (r > 0.11 ? 1 : 0.42) * (0.7 + 0.5 * noise(cos(a) * r * 60, sin(a) * r * 60, 3))); ids.push(point(cos(a) * r, sin(a) * r, z, cos(a) * m, sin(a) * m, Math.sqrt(1 - m * m), INK)); } if (last) for (let i = 0; i < n; i++) face(last[i], ids[i], ids[(i + 1) % n], last[(i + 1) % n]); last = ids; }
      const gilt = [176, 140, 104]; for (let k = 0; k < 8; k++) set(() => { line((t) => [0, lerp(0.02, 0.095, t), 0.03], 1, 0.006, 0.006, gilt, 0); if (k & 1) line((t) => [0.028 * t, 0.05 + 0.03 * t, 0.03], 1, 0.005, 0.005, gilt, 0); else line((t) => [-0.024 + 0.048 * t, 0.07, 0.03], 1, 0.005, 0.005, gilt, 0); }, roll(k * PI / 4));
    };

    // Its ways short of one, or the renderer takes a point's way for glass.
    const lit = (dim) => {
      const V = M.verts, G = M.pigment, normals = new Float32Array(M.norms.length);
      for (let i = 0; i < V.length; i += 3) { const k = dim(V[i], V[i + 1], V[i + 2]); for (let c = 0; c < 3; c++) { G[i + c] *= k; normals[i + c] = M.norms[i + c] * 0.6; } }
      return { verts: V, faces: M.faces, lines: [], smooth: true, normals, vertexPigment: Uint8Array.from(G, (v) => clamp(v, 0, 255)) };
    };
    return { M, fine, point, face, set, to, yaw, pitch, roll, arc, block, line, plait, nail, crack, pelt, dragon, stave, medal, caveman, lit };
  };

  const build = function* (level, slice, throne = false) {
    const { M, fine, set, to, yaw, pitch, roll, arc, block, line, plait, nail, crack, pelt, dragon, stave, medal, caveman, lit } = kit(level);
    // Dim where little light comes: by the floor, under its rail and where its seat meets its back.
    const floor = (y) => lerp(0.55, 1, ramp(0, 0.3, y)), dim = throne ? (x, y, z) => floor(y) * (1 - 0.45 * bell(y - 0.52, 0.2) * ramp(-0.1, -0.34, z) * (z > -0.4 ? 1 : 0))
      : (x, y, z) => { const r = hypot(x, z); return floor(y) * (1 - 0.5 * bell(y - 0.5, 0.2) * ramp(C.back - 0.3, C.back - 0.02, r) * (r < C.back + 0.04 ? 1 : 0)); };

    // ---------- a high seat of the top level: the couch's work in a throne, facing +z, its seat's middle at 0 ----------
    if (throne) {
      const BACK = -0.42, ARM = 0.88, X = 0.47;
      // Its back: a dark board within, five boards before it, carved and plain, and iron across behind.
      set(() => block(0.72, 1.86, 0.03, char(false, 7), { sides: "fb", cut: [4, 6] }), to(0, 0.1, BACK));
      const plank = (x, w, h, z, seed, d = 0.06) => set(() => block(w, h, d, char(false, seed), { cut: [2, 10] }), to(x, 0.08, BACK + z));
      plank(0, 0.145, 1.9, 0.015, 21); set(() => plait(1.2, 0.05, 3, 4.2, 0.0105), to(0, 0.56, BACK + 0.046)); set(() => plait(1.66, 0.052, 3, 5.6, 0.011), yaw(PI), to(0, 0.18, BACK - 0.016));
      for (const s of [-1, 1]) {
        plank(s * 0.118, 0.085, 1.84, 0, 23 + s); plank(s * 0.228, 0.13, 1.9, 0.012, 27 + s);
        set(() => plait(1.36, 0.042, 3, 5, 0.0095), to(s * 0.228, 0.56, BACK + 0.043));
        set(() => { crack(0, 0.7, 0.031, 0.3, PI / 2, 5 + s); crack(0.01, 1.3, 0.031, 0.22, PI / 2, 8 + s); }, to(s * 0.118, 0.08, BACK));
        // The tall post either side, on a stepped foot, carved before and behind, and its dragon looking away.
        const F = to(s * 0.4, 0, BACK);
        set(() => block(0.27, 0.12, 0.24, IRON, { edge: 0.02 }), F); set(() => block(0.235, 0.06, 0.19, IRON), to(0, 0.115, 0), F);
        set(() => block(0.2, 1.9, 0.12, char(false, 31 + s), { cut: [3, 11], edge: 0.018 }), (p) => [p[0], p[1] - s * p[0] * 0.5 * clamp(p[1] / 1.9, 0, 1), p[2]], to(0, 0.17, 0), F);
        for (const a of [0, PI]) set(() => plait(1.66, 0.062, 3, 4.6, 0.013), yaw(a), to(0, 0.26, a ? -0.061 : 0.061), F);
        set(dragon, to(0, 0, 0, 0.36), yaw(s < 0 ? PI : 0), to(s * 0.03, 1.99, 0), F);
        set(() => block(0.225, 0.075, 0.15, IRON), to(0, 0.95, 0), F); set(() => { nail(-0.07, 0.985, 0); nail(0.07, 0.985, 0); }, yaw(PI), to(0, 0, -0.076), F);
        // A twisted cord wound up it.
        if (level < 2) for (const off of [0, PI]) { const n = fine ? 60 : 26; set(() => rod(M, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = s * (t * 1.7 * TAU + 0.8), w = t * 48 + off, c = cos(a), q = sin(a), k = 1 / max(abs(c), abs(q)) ** 0.8; return [q * k * (0.112 + 0.006 * cos(w)), lerp(1.05, 1.98, t) + 0.013 * sin(w), c * k * (0.074 + 0.006 * cos(w))]; }), 0.011, fine ? 5 : 3, n, LEATHER), F); }
      }
      for (const y of [0.1, 0.78]) { set(() => block(0.6, 0.075, 0.04, IRON, { sides: "btu", cut: [5, 1] }), to(0, y, BACK - 0.04)); set(() => { for (const x of [-0.26, -0.09, 0.09, 0.26]) nail(x, y + 0.037, 0); }, yaw(PI), to(0, 0, BACK - 0.061)); }
      yield* pause(slice);
      // The crest, taller than it is broad: a plate with another behind and above it, the caveman on it before and behind.
      const tall = (p) => [p[0], p[1] * 1.16, p[2]], plate = (side, y, z) => set(() => block(side, side, 0.05, char(false, 49), { cut: [5, 5], edge: 0.018 }), to(0, -side / 2, 0), roll(PI / 4), tall, to(0, y, BACK + z));
      plate(0.42, 2.31, 0.02); plate(0.45, 2.22, 0.055);
      for (const b of [0, PI]) set(() => {
        caveman(0.4);
        for (let k = 0; k < 4; k++) set(() => line((t) => [0, lerp(0.19, -0.19, t), 0], 1, 0.007, 0.006, [150, 118, 90], 0), to(0.19, 0, 0), roll(PI / 4 + k * PI / 2));
        for (let k = 0; k < 4; k++) nail(cos(k * PI / 2) * 0.285, sin(k * PI / 2) * 0.285, 0, 0.012);
      }, tall, to(0, 0, 0.026), yaw(b), to(0, b ? 2.31 : 2.22, BACK + (b ? 0.02 : 0.055)));
      yield* pause(slice);

      // Its seat: a carved panel between iron rails, a cushion, and the pelt over it, hanging to a point before it.
      set(() => block(0.8, 0.34, 0.05, char(true, 12), { sides: "f", cut: [10, 4] }), to(0, 0.06, 0.38)); set(() => plait(0.68, 0.068, 4, 3, 0.0135, true), to(0, 0.2, 0.406));
      for (const [y, h] of [[0.05, 0.07], [0.33, 0.07]]) { set(() => block(0.8, h, 0.08, IRON, { sides: "ftu", cut: [6, 1] }), to(0, y, 0.395)); set(() => { for (const x of [-0.3, -0.1, 0.1, 0.3]) nail(x, y + h / 2, 0.436); }); }
      set(() => block(0.8, 0.13, 0.78, HIDE, { sides: "ftu", cut: [8, 8], edge: 0.035 }), to(0, 0.385, 0.01));
      {
        const half = 0.385, over = 0.72, drop = 0.2, all = over + drop, turned = (s) => min(1, (s + 0.05) / 0.09) * PI / 2;
        const lay = (u, v) => { const s = v * all - over, x = (u - 0.5) * 2 * half, up = 0.525 + 0.028 * (1 - (2 * u - 1) ** 2) * ramp(0.02, 0.3, v); return s < -0.05 ? [x, up, s + 0.42] : [x, up - 0.05 + 0.05 * cos(turned(s)) - max(0, s - 0.04), 0.37 + 0.055 * sin(turned(s))]; };
        const ragged = (u, v) => { const c = abs(2 * u - 1), n = noise(u * 7 + 3, v * 6, 2); return min(1.03 - c - 0.12 * n * v, 1.04 - v - 0.3 * c * c - 0.14 * n * c); };
        set(() => pelt(lay, half * 2 * all, { nu: 14, nv: 14, long: 0.15, seed: 17, keep: ragged, comb: (u) => [(2 * u - 1) * 0.7, 1], hot: (u, v) => { const c = abs(2 * u - 1 + 0.06 * sin(v * 9)), w = lerp(0.07, 0.15, ramp(0.1, 0.7, v)); return ramp(w * 1.5, w * 0.7, c); } }));
      }
      yield* pause(slice);

      // Its sides: a framed panel with the stave under a gable, the arm over it, and the post before it with its medal.
      for (const s of [-1, 1]) {
        const side = [yaw(s * PI / 2), to(s * X, 0, 0)];
        set(() => block(0.76, ARM - 0.08, 0.07, char(false, 61 + s), { sides: "fb", cut: [6, 6] }), to(0, 0.08, 0), ...side);
        for (const y of [0.05, 0.13]) set(() => block(0.76, 0.07, y < 0.1 ? 0.13 : 0.1, IRON, { sides: "ftb", cut: [5, 1] }), to(0, y, 0), ...side);
        set(() => {
          // The frame, an iron strip along each of its edges, and knotwork along the lower two.
          const P = [[-0.27, 0.36], [-0.27, 0.6], [0, 0.83], [0.27, 0.6], [0.27, 0.36], [0, 0.22]];
          for (let i = 0; i < 6; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % 6], l = hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax); set(() => block(l + 0.03, 0.036, 0.026, IRON, { sides: "ftu", cut: [3, 1] }), to(0, -0.018, 0), roll(a), to((ax + bx) / 2, (ay + by) / 2, 0.012)); nail(ax, ay, 0.026, 0.012); }
          set(stave, to(0, 0, 0, 0.56), to(0, 0.545, 0));
          for (const q of [-1, 1]) set(() => plait(0.24, 0.026, 3, 1.6, 0.0075, true), roll(q * 0.48), to(q * 0.135, 0.335, 0));
        }, to(0, 0, 0.036), ...side);
        // The arm, a strip of knotwork along its top, lashed round with leather.
        set(() => block(0.15, 0.1, 0.82, char(false, 67 + s), { cut: [2, 2], sides: "tulr", edge: 0.016 }), to(s * X, ARM - 0.02, 0));
        set(() => plait(0.4, 0.04, 3, 2, 0.0095, true), yaw(0), roll(PI / 2), pitch(-PI / 2), to(s * X, ARM + 0.081, 0.12));
        if (level < 2) for (const z of [0.02, 0.05, 0.25, 0.28]) set(() => rod(M, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU, c = cos(a), q = sin(a), k = 1 / max(abs(c), abs(q)) ** 0.85; return [q * k * 0.084, c * k * 0.059, 0.012 * sin(a * 2)]; }), 0.012, fine ? 5 : 3, 12, LEATHER), to(s * X, ARM + 0.03, z));
        // The post, on a stepped foot, and the dragon that ends the arm.
        const F = to(s * X, 0, 0.42);
        set(() => block(0.25, 0.1, 0.25, IRON, { edge: 0.02 }), F); set(() => block(0.21, 0.06, 0.21, IRON), to(0, 0.095, 0), F);
        set(() => block(0.165, ARM - 0.12, 0.165, char(false, 71 + s), { cut: [2, 7], edge: 0.016 }), to(0, 0.14, 0), F);
        for (const a of [0, s * PI / 2]) set(() => plait(0.4, 0.045, 2, 2.5, 0.0115), to(0, 0.18, 0.083), yaw(a), F);
        set(() => block(0.185, 0.05, 0.185, IRON), to(0, 0.645, 0), F); set(medal, to(0, 0.67, 0.09, 0.56), F);
        set(() => dragon(false), to(0.02, 0, 0, 0.44), yaw(-PI / 2), to(0, ARM - 0.17, -0.03), F);
        if (level < 2) for (const off of [0, PI]) { const n = fine ? 30 : 14; set(() => rod(M, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = s * (t * 1.5 * TAU), w = t * 28 + off, c = cos(a), q = sin(a), k = (0.096 + 0.005 * cos(w)) / max(abs(c), abs(q)) ** 0.8; return [q * k, lerp(0.73, 0.88, t) + 0.01 * sin(w), c * k]; }), 0.01, fine ? 5 : 3, n, LEATHER), F); }
        // The pelt thrown over the back of the arm, long outside, an orange lock down it.
        const inn = 0.12, out = 0.56, all = inn + 0.18 + out;
        const lay = (u, v) => { const d = v * all, z = -0.2 - s * (u - 0.5) * 0.36, r = 0.095; if (d < inn) return [s * (X - r), ARM + 0.06 - (inn - d), z]; if (d < inn + 0.18) { const a = (d - inn) / 0.18 * PI; return [s * (X - r * cos(a)), ARM + 0.06 + 0.055 * sin(a), z]; } const h = d - inn - 0.18; return [s * (X + r + 0.03 * sin(PI * min(1, h / out))), ARM + 0.06 - h, z]; };
        set(() => pelt(lay, 0.36 * all, { nu: 7, nv: 14, long: 0.16, seed: 83 + s, stand: 0.28, keep: (u, v) => { const c = abs(2 * u - 1); return 1.02 - v - 0.3 * c * c - 0.16 * noise(u * 6 + s, v * 7, 4); }, hot: (u, v) => ramp(0.26, 0.12, abs(u - 0.5 - 0.12 * sin(v * 5))) * ramp(0.45, 0.65, v) * 0.9 }));
        yield* pause(slice);
      }
      const out = lit(dim); for (let i = 0; i < out.verts.length; i++) out.verts[i] *= SIZE;
      return out;
    }

    // ---------- its foot and its seats ----------
    // The seat's front is `C.front` out and its back `C.back`; `R` is the arc its foot is bent to.
    const R = C.front, edges = Array.from({ length: C.seats + 1 }, (_, i) => -C.half + i * BAY), mids = edges.slice(1).map((e) => e - BAY / 2), W = BAY * R, deep = C.back - R, bend = (k) => [max(2, Math.round(6 * k)), 1];
    for (const m of mids) {
      const seed = 11 + Math.round(m * 20), F = arc(m, R);
      // The panel between two iron rails, and its knotwork; the frame's back; the seat's cushion, broader behind as the arc opens.
      set(() => block(W, 0.36, 0.05, char(true, seed), { sides: "f", cut: [14, 4] }), to(0, 0.05, -0.05), F);
      set(() => plait(W - 0.2, 0.082, 4, 3, 0.0165, true), to(0, 0.215, -0.024), F);
      for (const [y, h] of [[0.045, 0.07], [0.335, 0.075]]) { set(() => block(W, h, 0.09, IRON, { sides: "ftu", cut: [8, 1] }), to(0, y, -0.015), F); set(() => { for (let i = -2; i <= 2; i++) nail(i * W * 0.19, 0, 0); }, to(0, y + h / 2, 0.03), F); }
      set(() => block(W, 0.44, deep, char(true, seed + 3), { sides: "bt", cut: [8, 3] }), to(0, 0.07, -deep / 2), F);
      set(() => block(W - 0.1, 0.13, deep - 0.02, HIDE, { sides: "ftlr", cut: [10, 2], edge: 0.035 }), to(0, 0.395, -deep / 2 + 0.03), F);
      // Its pelt: over the seat and down before it, longest in the middle, its edges ragged.
      const half = W * 0.43, over = deep - 0.05, drop = 0.15, all = over + drop;
      const lay = (u, v) => { const s = v * all - over, x = (u - 0.5) * 2 * half * (1.06 - 0.06 * v), up = 0.532 + 0.028 * (1 - (2 * u - 1) ** 2) * ramp(0.05, 0.4, v); return s < -0.05 ? [x * (1 - s * 0.12), up, s + 0.05] : [x, up - 0.05 + 0.05 * cos(min(1, (s + 0.05) / 0.09) * PI / 2) - max(0, s - 0.04), 0.045 * sin(min(1, (s + 0.05) / 0.09) * PI / 2)]; };
      const ragged = (u, v) => { const c = abs(2 * u - 1), n = noise(u * 7 + seed, v * 6, 2); return min(1 - c + 0.02 - 0.16 * n * (0.4 + v), 1.04 - v - 0.42 * c * c - 0.2 * n * c); };
      set(() => pelt(lay, half * 2 * all, { nu: 14, nv: 14, long: 0.165, seed, keep: ragged, comb: (u) => [(2 * u - 1) * 0.9, 1], hot: (u, v) => { const c = abs(2 * u - 1 + 0.07 * sin(v * 9 + seed)), w = lerp(0.045, 0.1, ramp(0.1, 0.6, v)) + 0.09 * bell(v - 0.12, 0.08); return ramp(w * 1.5, w * 0.7, c) * ramp(0, 0.08, v); } }), F);
      yield* pause(slice);
    }
    // The posts between the seats, each on its own foot, strapped with iron over the rail.
    for (const e of edges.slice(1, -1)) {
      const F = arc(e, R);
      set(() => block(0.13, 0.47, 0.14, char(false, 5), { cut: [2, 6] }), to(0, 0.04, 0.0), F); set(() => block(0.19, 0.09, 0.2, IRON), F);
      for (const y of [0.33, 0.48]) set(() => block(0.155, 0.07, 0.17, IRON), to(0, y - 0.02, 0), F);
      set(() => { nail(0, 0.365, 0.088, 0.018); nail(0, 0.045, 0.102, 0.016); }, F);
      set(() => block(0.07, 0.1, deep - 0.1, IRON, { sides: "tlr", cut: [1, 1] }), to(0, 0.435, -deep / 2 - 0.02), F);
    }

    // ---------- its back ----------
    // It leans, `C.lean` out for every metre up from the seat; `B` is a frame on it, `y` up from the floor, at `a` round.
    const SEAT = C.seat, B = (a) => (p) => { const r = C.back + (p[1] - SEAT) * C.lean, k = arc(a, C.back)([p[0], p[1], 0]), t = a - p[0] / C.back, d = r - p[2]; return [sin(t) * d, k[1], cos(t) * d]; };
    // The rail along its foot, before and behind, and one behind across its boards.
    for (const m of mids) { const w = BAY * C.back; set(() => block(w, 0.08, 0.17, IRON, { sides: "ftb", cut: [7, 1] }), to(0, SEAT - 0.02, -0.04), B(m)); for (const y of [0.12, 1.2]) set(() => block(w, 0.09, 0.05, IRON, { sides: "btu", cut: [7, 1] }), to(0, y, -0.075), B(m)); set(() => { for (let i = -2; i <= 2; i++) for (const y of [0.165, 1.245]) nail(i * w * 0.2, y, 0); }, yaw(PI), to(0, 0, -0.1), B(m)); }
    // A dark board within the rest, so nothing shows through between them.
    for (const m of mids) set(() => block(BAY * C.back, 1.3, 0.008, char(false, 7), { sides: "fb", cut: [7, 3] }), to(0, SEAT - 0.26, -0.006), B(m));
    const board = (a, x, w, h, z, seed, { slant = 0, fan = 0, d = 0.06, foot = 0.06 } = {}, more = null) => set(() => { block(w, h - foot, d, char(false, seed), { cut: [3, 9] }); if (more) more(); }, (p) => [p[0], p[1] + slant * p[0] * clamp(p[1] / (h - foot), 0, 1), p[2]], (p) => [p[0] + x + fan * max(0, p[1] + foot - SEAT), p[1] + foot, p[2] + z], B(a));
    const CREST = C.crest, crests = [-CREST.at, 0, CREST.at], cw = CREST.half * C.back;
    for (const a of crests) {
      const seed = 40 + Math.round(a * 30);
      // Boards from its middle out, the narrow ones set back, the outermost broad, taller, leaning out and cut to a slant.
      board(a, 0, 0.23, 1.62, 0.015, seed, {}, () => { set(() => plait(0.86, 0.066, 3, 2.4, 0.0135), to(0, 0.52, 0.031)); set(() => plait(1.0, 0.066, 3, 2.8, 0.0135), yaw(PI), to(0, 0.36, -0.031)); });
      for (const s of [-1, 1]) {
        board(a, s * 0.205, 0.155, 1.66, -0.01, seed + s, { slant: s * 0.2 }, () => { crack(-0.03, 0.62, 0.031, 0.34, PI / 2, seed + s); crack(0.04, 1.02, 0.031, 0.22, PI / 2 + 0.12, seed - s); }); board(a, s * 0.36, 0.13, 1.6, -0.025, seed + 2 * s, { slant: s * 0.25, fan: s * 0.03 }, () => set(() => plait(0.94, 0.036, 2, 4, 0.0105), to(0, 0.5, 0.031)));
        board(a, s * (cw - 0.11), 0.215, 1.84, 0.025, seed + 3 * s, { slant: -s * 0.45, fan: s * 0.075, d: 0.085 }, () => { set(() => plait(1.16, 0.064, 3, 3.3, 0.0135), to(0, 0.5, 0.044)); set(() => plait(1.4, 0.064, 3, 4, 0.0135), yaw(PI), to(0, 0.24, -0.044)); });
        // The dragon on it, looking away.
        set(dragon, to(0, 0, 0, 0.42), yaw(s < 0 ? PI : 0), to(s * (cw - 0.1 + 0.095), 1.78, 0.02), B(a));
      }
      // The crest: two square plates on their points, one behind and above, the caveman on the nearer, before and behind.
      const plate = (side, y, z) => { set(() => block(side, side, 0.06, char(false, seed + 9), { cut: [6, 6], edge: 0.02 }), to(0, -side / 2, 0), roll(PI / 4), to(0, y, z), B(a)); };
      plate(0.64, 2.12, -0.005); plate(0.7, 1.95, 0.035);
      for (const b of [0, PI]) {
        set(() => {
          for (let k = 0; k < 6; k++) crack(cos(k * 1.05 + 0.5) * 0.33, sin(k * 1.05 + 0.5) * 0.33, 0, 0.1, k * 2.3, seed + k);
          for (let k = 0; k < 4; k++) set(() => line((t) => [0, lerp(0.3, -0.3, t), 0], 1, 0.007, 0.007, [150, 118, 90], 0), to(0.3, 0, 0), roll(PI / 4 + k * PI / 2));
          caveman(0.59);
          for (const [x, y] of [[0, 0.43], [0, -0.43], [0.43, 0], [-0.43, 0]]) nail(x, y, 0, 0.02);
        }, to(0, 0, 0.032), yaw(b), to(0, 1.95, b ? -0.005 : 0.035), B(a));
      }
      yield* pause(slice);
    }
    // Between them plain boards, and a pelt thrown over each run of them.
    for (const [a, half, seed] of C.furs.map(([at, h], i) => [at, h, 70 + i * 9])) {
      const w = half * 2 * C.back, n = Math.max(3, Math.round(w / 0.24));
      for (let i = 0; i < n; i++) board(a, ((i + 0.5) / n - 0.5) * w, w / n - 0.008, 1.5 + 0.05 * hash(i, seed, 1), -0.02, seed + i);
      const front = 0.92, back = 0.5, all = front + back, TOPY = 1.56, half2 = w / 2 * 1.02;
      // From behind, up over the boards' tops, and down before them to a point.
      const lay = (u, v) => { const s = v * all - back, x = (u - 0.5) * 2 * half2, bulge = 0.035 * sin(PI * u), r = 0.085, dip = -0.05 * sin(PI * u); if (abs(s) < r * PI / 2) { const g = s / r; return [x, TOPY + dip + r * cos(g) - 0.02, -0.02 + (r + bulge) * sin(g)]; } return [x, TOPY + dip - 0.02 - (abs(s) - r * PI / 2), -0.02 + Math.sign(s) * (r + bulge) * (1 - 0.25 * clamp(abs(s) - 0.2, 0, 1))]; };
      const ragged = (u, v) => { const c = abs(2 * u - 1), s = v * all - back, m = noise(u * 6 + seed, v * 7, 4); return s > 0 ? front * (1.02 - 0.6 * c ** 1.3) - 0.2 * m - s : back * 0.98 - 0.16 * m + s; };
      set(() => pelt(lay, 2 * half2 * all, { nu: 12, nv: 18, long: 0.215, seed, keep: ragged, comb: (u, v) => [-(2 * u - 1) * 0.25, v * all < back ? -1 : 1], stand: 0.26 }), B(a));
      yield* pause(slice);
    }

    // ---------- its ends ----------
    // A post at either end on a stepped foot, narrowing as it rises, carved on three sides, a great dragon on it looking out;
    // braided leather wound round it, a medal strapped before it, and rolls of fur lashed either side.
    for (const s of [-1, 1]) {
      const P = C.post, F = (p) => { const a = s * P.at, k = arc(a, P.r)([0, 0, 0]), q = yaw(PI + a)(p); return [q[0] + k[0], q[1], q[2] + k[2]]; }, H = 1.62, wide = (y) => lerp(0.36, 0.26, clamp(y / H, 0, 1)), taper = (p) => { const k = wide(p[1]) / 0.36; return [p[0] * k, p[1], p[2] * k]; };
      set(() => block(0.54, 0.2, 0.54, IRON, { cut: [4, 2], edge: 0.02 }), F); set(() => block(0.47, 0.09, 0.47, IRON, { edge: 0.025 }), to(0, 0.19, 0), F); set(() => block(0.43, 0.06, 0.43, char(true, 3)), to(0, 0.275, 0), F);
      set(() => { for (const x of [-0.15, 0, 0.15]) nail(x, 0.235, 0.236, 0.013); }, F);
      set(() => { block(0.36, H, 0.36, char(false, 90 + s), { cut: [4, 12], edge: 0.022 }); for (const a of [0, PI / 2, -PI / 2, PI]) set(() => plait(H - 0.16, 0.098, 3, 3.3, 0.0185), to(0, 0.08, 0.181), yaw(a)); }, taper, to(0, 0.33, 0), F);
      set(() => block(0.33, 0.06, 0.33, IRON), to(0, 0.33 + H - 0.02, 0), F);
      // The two at the ends look away from each other: along the arc, outward. (`x` in this frame runs against the arc.)
      set(dragon, to(0.03, 0, 0, 0.72), yaw(s > 0 ? PI : 0), to(0, 0.33 + H + 0.02, 0), F);
      // The leather: two cords twisted, wound twice round it.
      const wind = (t, off) => { const a = s * (t * 2.1 * TAU + 0.6), y = lerp(0.62, 1.86, t), h = wide(y - 0.33) / 2 + 0.016, c = cos(a), n = sin(a), k = h / max(abs(c), abs(n)) ** 0.8, tw = t * 60 + off; return [n * k * (1 + 0.05 * cos(tw)), y + 0.02 * sin(tw), c * k * (1 + 0.05 * cos(tw))]; };
      if (level < 2) for (const off of [0, PI]) { const n = fine ? 84 : 40; set(() => rod(M, Array.from({ length: n + 1 }, (_, i) => wind(i / n, off)), 0.017, fine ? 5 : 3, fine ? n * 2 : n, LEATHER), F); }
      // The medal on its strap, cut with a wheel of runes.
      const my = 1.12, mz = wide(my - 0.33) / 2;
      set(() => block(2 * mz + 0.05, 0.07, 2 * mz + 0.05, IRON), to(0, my - 0.035, 0), F);
      set(medal, to(0, my, mz + 0.03, 1.12), F);
      // The rolls: two outside, one over the other, and one within, against the back.
      for (const [side, y, r, tall, z, seed] of [[1, 1.3, 0.13, 0.3, 0, 131], [1, 0.75, 0.1, 0.27, -0.02, 137], [-1, 1.32, 0.12, 0.33, -0.1, 139]]) {
        const X = -s * side, f = (u, v) => { const a = u * TAU, e = sin(PI * clamp(v, 0.02, 0.98)) ** 0.55; return [sin(a) * r * e, (0.5 - v) * 2 * tall, cos(a) * r * 1.35 * e]; };
        set(() => pelt(f, TAU * r * 1.2 * tall * 2, { nu: 12, nv: 8, long: 0.19, seed, comb: () => [0, 1], stand: 0.32 }), to(X * (wide(y - 0.33) / 2 + r * 0.72), y, z), F);
      }
      yield* pause(slice);
    }
    return lit(dim);
  };

  const mesh = LEVELS.map((_, level) => cachedSteps(function* (slice) { return packed(yield* build(level, slice)); }));
  const throne = LEVELS.map((_, level) => cachedSteps(function* (slice) { return packed(yield* build(level, slice, true)); }));
  const steps = function* (slice = null) { for (const m of [...mesh, ...throne]) yield* m.steps(slice); };
  /** Which of its levels to draw from `d` metres off, drawn at `now`; a throne's go by `THRONE_FAR`. */
  const level = (d, now, far = FAR) => d > far[1] * (now === 2 ? KEEP : 1) ? 2 : d > far[0] * (now >= 1 ? KEEP : 1) ? 1 : 0;

  BL.keepCouch = { kit, paint: { ink, char, IRON, LEATHER, WORN, ORANGE, GLOW }, mesh, throne, THRONE_FAR, steps, level };
})();
