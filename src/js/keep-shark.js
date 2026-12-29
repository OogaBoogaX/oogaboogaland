// The money sharks in the green sea round Cold Storj's great cave (keep-storj-cave.js `sea`), from the maintainer's
// picture of one: a great white made of hundred dollar bills, its mouth gaping on rows of teeth cut from them, a dollar
// sign burning green in each eye. The bills are nobody's real money: their bank and their banker are made up.
//
// One is modelled 12 long, nose toward +x, sculpted with keep-sculpt.js as a dark hull in parts (`hull`) along a spine
// that bends (`stations`), with its bills laid over it in overlapping rows (`bills`), each following the place on the
// spine, the jaw or the fin it lies on. All of the sharks' bills are drawn as a few batches of instances, whose
// matrices `update` writes in the world's own frame; nothing here allocates after `create`.
//
// They swim one behind another round a long loop (`loop`): along the windows, about before the way in, and back further
// out. Now and then one leaves it for a window (`strike`) to look in, and, when the visitor comes up to the glass, one
// to ram it before them, bite the ice and leave the marks of its teeth there (`marks`), and in them, for the Alchemy
// Room's quest (keep-alchemy.js), a word (`inscribe`).
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, { createNode, addChild, removeChild } = BL.scene, { quat, mulberry32 } = BL.math;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, atan2, PI, TAU, clamp, lerp, ramp, bell, noise, put, mold, sheet, rod } = BL.keepSculpt;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------- its shape ----------
  // Rows by x, smoothly between them.
  const table = (rows) => (x, c) => {
    const n = rows.length - 1; let i = 0; while (i < n - 1 && x > rows[i + 1][0]) i++;
    const a = rows[i], b = rows[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1), slope = (j) => { const p = rows[max(0, j - 1)], q = rows[min(n, j + 1)]; return (q[c] - p[c]) / (q[0] - p[0]) * (b[0] - a[0]); };
    const m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * m1;
  };
  // x, then the top, the bottom and half the width: the trunk; the head over the mouth, its bottom the lip; and the
  // lower jaw as it lies shut, its top the lip.
  const TRUNK = table([[-4.8, 0.3, -0.16, 0.15], [-4.2, 0.33, -0.2, 0.2], [-3.3, 0.52, -0.38, 0.36], [-2.2, 0.86, -0.7, 0.62], [-1, 1.24, -1.08, 0.92], [0.3, 1.5, -1.4, 1.15], [1.5, 1.54, -1.46, 1.22], [2.7, 1.44, -1.3, 1.15]]);
  const HEAD = table([[1.3, 1.5, -0.3, 1.18], [2.2, 1.46, -0.22, 1.17], [2.9, 1.36, 0.1, 1.1], [3.6, 1.22, 0.3, 0.98], [4.25, 1.06, 0.3, 0.82], [4.7, 0.92, 0.2, 0.64], [5, 0.76, 0.2, 0.42], [5.12, 0.5, 0.34, 0.1]]);
  const JAW = table([[1.2, -0.45, -1.36, 1.02], [2, -0.4, -1.3, 1.05], [2.8, -0.12, -1.12, 0.98], [3.5, 0.02, -0.92, 0.82], [4.1, 0.02, -0.72, 0.6], [4.5, -0.04, -0.52, 0.34], [4.66, -0.16, -0.32, 0.08]]);
  const PIVOT = [1.95, -0.3], EYE = { x: 3.42, y: 0.72, r: 0.29 }, POWER = 0.78;
  const bow = (v) => Math.sign(v) * abs(v) ** POWER;
  // Its skin: across from the right side (+z) over (or under) to the left by `u`, along it by `x`.
  const trunkAt = (u, v) => {
    const a = u * TAU, s = sin(a), x = lerp(lerp(1.35, 2.75, 0.5 + 0.5 * s), -4.8, v), t = TRUNK(x, 1), b = TRUNK(x, 2), mid = lerp(b, t, 0.46);
    return [x, mid + (s > 0 ? t - mid : mid - b) * bow(s), TRUNK(x, 3) * bow(cos(a))];
  };
  const headAt = (u, x) => {
    const c = cos(PI * u), s = sin(PI * u), lip = HEAD(x, 2), top = HEAD(x, 1), w = HEAD(x, 3), y = lip + (top - lip) * max(0, s) ** 0.85, side = abs(c) ** 0.7;
    // A heavy brow over each eye, the eye sunk under it, and a snout that is ridged down its middle.
    const brow = 0.24 * bell(x - EYE.x + 0.2, 0.6) * bell(y - 1.0 + 0.22 * (x - EYE.x), 0.12), pit = 0.3 * bell(hypot(x - EYE.x, y - EYE.y), 0.25);
    return [x, y + brow * 0.4 + 0.05 * bell(c, 0.25) * ramp(4.9, 3.6, x), Math.sign(c) * (w * side + (brow - pit) * ramp(0.2, 0.6, abs(c)))];
  };
  const jawAt = (u, x) => { const c = cos(PI * u), s = sin(PI * u), lip = JAW(x, 1); return [x, lip - (lip - JAW(x, 2)) * max(0, s) ** 0.8, JAW(x, 3) * Math.sign(c) * abs(c) ** 0.75]; };
  // A fin in its own plane: from its root's front `a` and back `b` to its tip `t`, its edges bowed through `f` and `g`;
  // `thick` through its root. (s, c): out along it, and back across it.
  const FINS = {
    dorsal: { a: [1.45, 1.42], b: [-0.95, 1.12], t: [-1.25, 4.05], f: [0.5, 3.0], g: [-0.55, 2.2], thick: 0.14 },
    second: { a: [-2.35, 0.72], b: [-3.05, 0.5], t: [-3.25, 1.22], f: [-2.7, 1.05], g: [-2.95, 0.75], thick: 0.07 },
    anal: { a: [-2.45, -0.55], b: [-3.15, -0.35], t: [-3.45, -1.2], f: [-2.85, -0.95], g: [-3.1, -0.65], thick: 0.07 },
    upper: { a: [-3.95, 0.25], b: [-5.05, -0.1], t: [-7.15, 3.5], f: [-5.0, 1.6], g: [-5.75, 0.75], thick: 0.1 },
    lower: { a: [-3.95, -0.15], b: [-5.05, 0.1], t: [-6.45, -2.85], f: [-4.7, -1.35], g: [-5.6, -0.6], thick: 0.09 },
    side: { a: [0.78, 0], b: [-0.68, 0], t: [-2.0, 4.1], f: [0.45, 1.9], g: [-0.85, 1.7], thick: 0.12 },
    belly: { a: [0.35, 0], b: [-0.45, 0], t: [-0.85, 1.05], f: [0.1, 0.5], g: [-0.5, 0.45], thick: 0.08 }
  };
  const bend2 = (a, f, t, s, k) => (1 - s) * (1 - s) * a[k] + 2 * s * (1 - s) * f[k] + s * s * t[k];
  const finAt = (F, s, c) => { const x = lerp(bend2(F.a, F.f, F.t, s, 0), bend2(F.b, F.g, F.t, s, 0), c), y = lerp(bend2(F.a, F.f, F.t, s, 1), bend2(F.b, F.g, F.t, s, 1), c); return [x, y, F.thick * (1 - s) ** 0.7 * sin(PI * clamp(c, 0, 1)) ** 0.7]; };
  // Where the paired fins are set, and how far down from level they reach.
  const SIDE = { x: 0.95, y: -0.82, z: 0.92, down: 0.62 }, BELLY = { x: -1.85, y: -0.68, z: 0.34, down: 1.0 };

  // ---------- its places: the spine's stations, then the jaw and the two side fins ----------
  const STATIONS = 40, X0 = 1.1, STEP = (X0 + 7.2) / (STATIONS - 1), JAW_AT = STATIONS, FIN_AT = STATIONS + 1, FRAMES = STATIONS + 3;
  // Everything before `X0` is the head's, on the first.
  const stationOf = (x) => clamp(Math.round((X0 - x) / STEP), 0, STATIONS - 1), stationX = (k) => X0 - k * STEP;

  // ---------- its hull ----------
  const DARK = (x, y, z, e, out) => { const n = noise(x * 5, y * 9, z * 9), f = noise(x * 21, y * 21, z * 21); put(out, 40, 92, 54, 0.4 + 0.6 * n + 0.4 * f); };
  // As the painter draws it, with no bills on: the paper and the ink in patches.
  const PAPER = (x, y, z, e, out) => { const n = noise(floor(x * 2.4 + y) * 7.3, floor(y * 3.1 - x * 0.4) * 5.1, floor(z * 2) * 3.7); if (n > 0.42) put(out, 186, 190, 152, 0.6 + 0.5 * n); else put(out, 58, 92, 62, 0.7 + 0.8 * n); };
  const GULLET = (x, y, z, e, out) => { const n = noise(x * 9, y * 9, z * 9), d = ramp(1.2, 4.6, x); put(out, lerp(5, 62, d), lerp(12, 48, d), lerp(8, 36, d), 0.5 + 0.7 * n); };
  const GUM = (x, y, z, e, out) => put(out, 122, 66, 54, 0.55 + 0.6 * noise(x * 14, y * 14, z * 14));
  const TOOTH = (x, y, z, e, out) => { const n = noise(x * 26, y * 11, z * 26); put(out, 252, 248, 214, 0.82 + 0.35 * n); if (noise(x * 31 + 4, y * 38, z * 31) > 0.7) { out[0] *= 0.42; out[1] *= 0.58; out[2] *= 0.42; } };
  const pack = (m, glow, about = [0, 0, 0]) => {
    for (let i = 0; i < m.verts.length; i += 3) { m.verts[i] -= about[0]; m.verts[i + 1] -= about[1]; m.verts[i + 2] -= about[2]; }
    const g = { verts: m.verts, faces: m.faces, lines: [], smooth: true };
    for (const f of m.faces) f.emissive = glow;
    // Lit from the water's top, so the hull is dark under and the mouth dark within.
    for (let i = 0; i < m.pigment.length; i++) m.pigment[i] *= 0.72 + 0.28 * m.norms[floor(i / 3) * 3 + 1];
    g.vertexPigment = Uint8Array.from(m.pigment, (v) => clamp(v, 0, 255)); g.castShadow = false; g.fogPierce = 0.96;
    return g;
  };
  // Along either lip, `p` from -1 (its right corner) round the snout to 1.
  const lipAt = (T, col, p, back, front, narrow) => { const x = lerp(back, front, 1 - abs(p) ** 2.3); return [x, T(x, col), Math.sign(p) * T(x, 3) * narrow * min(1, abs(p) * 5)]; };
  const teeth = (m, T, col, back, front, up, n, lite) => {
    for (let row = 0; row < (lite ? 1 : 2); row++) for (let i = 0; i < n; i++) {
      const p = ((i + 0.5 + row * 0.5) / n * 2 - 1) * 0.97, at = lipAt(T, col, p, back, front, row ? 0.78 : 0.92), k = noise(i * 3.1, row * 7, col * 5), tall = (row ? 0.36 : 0.6) * (0.72 + 0.5 * k) * lerp(0.6, 1, ramp(1, 0.55, abs(p))), r = tall * 0.29;
      const x = at[0] - row * 0.14, y = at[1] - up * 0.05, z = at[2], lean = -0.16 * tall;
      rod(m, [[x, y, z], [x + lean * 0.2, y + up * tall * 0.45, z * 0.99], [x + lean, y + up * tall, z * 0.96]], (t) => r * (1 - t) ** 0.85 + 0.004, lite ? 4 : 6, lite ? 2 : 4, TOOTH);
    }
  };
  const fins = (m, F, place, lite, skin) => {
    const nu = lite ? 4 : 8, nv = lite ? 5 : 12;
    for (const side of [1, -1]) sheet(m, nu, nv, (c, s) => { const p = finAt(F, s, c); return place(p[0], p[1], p[2] * side); }, { paint: skin, from: place(lerp(F.a[0], F.b[0], 0.5), lerp(F.a[1], F.t[1], 0.4), -side * 3) });
  };
  const flat = (x, y, z) => [x, y, z], out2 = (S) => (x, y, z) => [x, -sin(S.down) * y + cos(S.down) * z, cos(S.down) * y + sin(S.down) * z];
  // The trunk's parts, each `[from, to]` in stations' xs, a little over the next.
  const CUTS = [2.75, 0.9, -0.2, -1.2, -2.1, -2.9, -3.6, -4.2, -4.8];
  const hull = M.cachedSteps(function* (slice) { return { full: yield* build(false, slice), lite: null }; });
  let coarse = null;
  const build = function* (lite, slice) {
    const pause = function* () { if (slice) yield* BL.buildTasks.pause(slice); }, skin = lite ? PAPER : DARK, glow = lite ? 0.8 : 0.62, parts = [];
    const nu = lite ? 10 : 26;
    {
      const m = mold();
      sheet(m, lite ? 10 : 30, lite ? 7 : 22, (u, v) => headAt(u, lerp(1.3, 5.12, v ** 0.85)), { paint: skin, from: [2.6, 0.2, 0] });
      // The roof of its mouth, up between the lips, ridged across; the dark of its throat; its gums and teeth.
      sheet(m, lite ? 6 : 12, lite ? 5 : 16, (u, v) => { const x = lerp(1.2, 5.02, v), z = (u * 2 - 1) * HEAD(x, 3) * 0.95; return [x, HEAD(x, 2) + (0.36 * (1 - (u * 2 - 1) ** 2) + 0.03 * sin(x * 17)) * ramp(5.02, 4.4, x), z]; }, { paint: GULLET, from: [3, 6, 0] });
      sheet(m, lite ? 8 : 16, lite ? 5 : 9, (u, v) => { const a = u * TAU, b = v * PI; return [1.35 + 0.95 * sin(b) * cos(a), -0.2 + 0.98 * cos(b), 0.98 * sin(b) * sin(a)]; }, { paint: GULLET, closed: true });
      rod(m, Array.from({ length: 13 }, (_, i) => lipAt(HEAD, 2, (i / 6 - 1) * 0.99, 2.0, 4.98, 0.9)), 0.075, lite ? 4 : 6, lite ? 14 : 40, GUM);
      teeth(m, HEAD, 2, 2.25, 4.98, -1, lite ? 13 : 22, lite);
      parts.push({ g: pack(m, glow, [stationX(0), 0, 0]), at: 0 });
      yield* pause();
    }
    {
      const m = mold();
      sheet(m, lite ? 10 : 26, lite ? 6 : 18, (u, v) => jawAt(u, lerp(1.2, 4.66, v ** 0.85)), { paint: skin, from: [2.6, -0.2, 0] });
      sheet(m, lite ? 6 : 12, lite ? 5 : 14, (u, v) => { const x = lerp(1.2, 4.6, v), q = u * 2 - 1; return [x, JAW(x, 1) - (0.42 * (1 - q * q) + 0.02 * sin(x * 15)) * ramp(4.6, 4, x), q * JAW(x, 3) * 0.95]; }, { paint: GULLET, from: [3, -6, 0] });
      // Its tongue, lying up out of the jaw toward the throat.
      sheet(m, lite ? 8 : 14, lite ? 5 : 12, (u, v) => { const x = lerp(1.5, 4.0, v), a = u * TAU, w = 0.5 * sqrt(max(0, 1 - (max(0, v - 0.35) / 0.66) ** 2)) + 0.01; return [x, -0.24 - 0.16 * v + 0.2 * sin(v * PI) + sin(a) * 0.17 * (0.3 + w) * (1 - 0.35 * bell(cos(a), 0.3)), cos(a) * w]; }, { paint: lite ? PAPER : (x, y, z, e, out) => { DARK(x, y, z, e, out); }, closed: true });
      rod(m, Array.from({ length: 13 }, (_, i) => lipAt(JAW, 1, (i / 6 - 1) * 0.99, 1.9, 4.56, 0.9)), 0.07, lite ? 4 : 6, lite ? 14 : 36, GUM);
      teeth(m, JAW, 1, 2.2, 4.55, 1, lite ? 11 : 18, lite);
      parts.push({ g: pack(m, glow, [PIVOT[0], PIVOT[1], 0]), at: JAW_AT });
      yield* pause();
    }
    for (let i = 0; i + 1 < CUTS.length; i++) {
      const m = mold(), x0 = CUTS[i], x1 = CUTS[i + 1] - (i + 2 < CUTS.length ? 0.16 : 0), at = i ? stationOf((x0 + CUTS[i + 1]) / 2) : 0, vOf = (x) => (2.75 - x) / 7.55;
      // The first keeps the slant of its front, round the back of the jaw; the rest are cut square.
      sheet(m, nu, lite ? 2 : i ? 4 : 9, (u, v) => { if (!i) return trunkAt(u, v * vOf(x1 + 0.2)); const x = lerp(x0, x1, v), p = trunkAt(u, 0.5), a = u * TAU, s = sin(a), t = TRUNK(x, 1), b = TRUNK(x, 2), mid = lerp(b, t, 0.46); p[0] = x; p[1] = mid + (s > 0 ? t - mid : mid - b) * bow(s); p[2] = TRUNK(x, 3) * bow(cos(a)); return p; }, { paint: skin, closed: true });
      if (i === 1) fins(m, FINS.dorsal, flat, lite, skin);
      if (i === 4) for (const s of [1, -1]) { const to = out2(BELLY); fins(m, FINS.belly, (x, y, z) => { const p = to(x, y, z); return [BELLY.x + p[0], BELLY.y + p[1], s * (BELLY.z + p[2])]; }, lite, skin); }
      if (i === 5) { fins(m, FINS.second, flat, lite, skin); fins(m, FINS.anal, flat, lite, skin); }
      // Short thorns down its back behind the fin, and under its tail.
      for (let x = x0 - 0.2; x > CUTS[i + 1] && !lite && x < -1.1; x -= 0.42) for (const [y, up] of [[TRUNK(x, 1), 1], [TRUNK(x, 2), -1]]) if (up > 0 || x < -3) rod(m, [[x + 0.12, y - up * 0.05, 0], [x, y + up * 0.13, 0], [x - 0.17, y + up * 0.24, 0]], (t) => 0.075 * (1 - t) + 0.003, 5, 3, TOOTH);
      parts.push({ g: pack(m, glow, [stationX(at), 0, 0]), at });
      yield* pause();
    }
    {
      const m = mold(), at = stationOf(-5.4);
      fins(m, FINS.upper, flat, lite, skin); fins(m, FINS.lower, flat, lite, skin);
      parts.push({ g: pack(m, glow, [stationX(at), 0, 0]), at });
      for (const s of [1, -1]) { const f = mold(), to = out2(SIDE); fins(f, FINS.side, (x, y, z) => { const p = to(x, y, z); return [p[0], p[1], s * p[2]]; }, lite, skin); parts.push({ g: pack(f, glow), at: FIN_AT + (s < 0 ? 1 : 0) }); }
      yield* pause();
    }
    // An eye: a green coal in its socket, brightest in its middle, and the dollar sign in white before it.
    const eye = M.geometry(), S = 28, ring = (r, z) => Array.from({ length: S }, (_, i) => M.pushVert(eye, cos(i / S * TAU) * r, sin(i / S * TAU) * r, z)), rows = [[1.32, -0.11], [1.06, 0], [0.78, 0.035], [0.4, 0.06]].map(([r, z]) => ring(EYE.r * r, z)), inks = [[6, 40, 14], [10, 150, 46], [40, 235, 92]], mid = M.pushVert(eye, 0, 0, 0.065);
    for (let j = 0; j < 3; j++) for (let i = 0; i < S; i++) { const k = (i + 1) % S; M.face(eye, [rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]], inks[j], { emissive: j ? 1 : 0.5 }); }
    for (let i = 0; i < S; i++) M.face(eye, [rows[3][i], rows[3][(i + 1) % S], mid], [120, 255, 150], { emissive: 1 });
    const sign = [], curl = Array.from({ length: 11 }, (_, i) => { const t = i / 10, a = t < 0.5 ? lerp(0.35, PI * 1.5, t * 2) : lerp(PI * 0.5, -PI + 0.35, t * 2 - 1); return [cos(a) * 0.072, (t < 0.5 ? 0.058 : -0.058) + sin(a) * 0.058]; });
    for (let i = 0; i < 10; i++) sign.push(M.beam(curl[i][0], curl[i][1], 0.085, curl[i + 1][0], curl[i + 1][1], 0.085, 0.032, "#f4fff2", 1));
    sign.push(M.beam(0, -0.155, 0.085, 0, 0.155, 0.085, 0.022, "#f4fff2", 1));
    const lit = M.merge(eye, ...sign); lit.castShadow = false; lit.fogPierce = 1;
    return { parts, eye: lit };
  };
  const hullOf = (lite) => {
    if (!lite) return hull().full;
    if (!coarse) { const it = build(true, null); let r = it.next(); while (!r.done) r = it.next(); coarse = r.value; }
    return coarse;
  };

  // ---------- its bills ----------
  // A hundred, front (`face`) and back, in fine green and black line on rag paper, `W` by `H`.
  const BILL = { w: 1.24, h: 0.53, W: 768, H: 328 };
  const paint = (c, face) => {
    const { W, H } = BILL, rand = mulberry32(face ? 1971 : 2009), INK = "#1b2a20", GREEN = "#1f6b3a", SERIF = "Georgia, 'Times New Roman', serif";
    const line = (w, ink, f) => { c.strokeStyle = ink; c.lineWidth = w; c.beginPath(); f(); c.stroke(); }, disc = (x, y, rx, ry, ink) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
    const words = (t, x, y, px, ink, weight = 700) => { c.font = `${weight} ${px}px ${SERIF}`; c.fillStyle = ink; c.fillText(t, x, y); };
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#e6e1bd"; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { c.fillStyle = i % 3 ? "rgba(122,118,84,0.16)" : "rgba(240,236,206,0.22)"; const r = 4 + rand() * 34; c.fillRect(rand() * W - r / 2, rand() * H, r, 1 + rand() * 3); }
    // The frame, and lathe work within it.
    c.fillStyle = face ? "#3d4a3c" : "#2c6b42"; c.fillRect(18, 16, W - 36, H - 32); c.fillStyle = "#dcd9b3"; c.fillRect(46, 44, W - 92, H - 88);
    for (let k = 0; k < 5; k++) for (const y of [30, H - 30]) line(1.6, "rgba(214,214,178,0.75)", () => { c.moveTo(20, y); for (let x = 20; x <= W - 20; x += 5) c.lineTo(x, y + sin(x / 11 + k * 1.25) * 11); });
    for (let k = 0; k < 5; k++) for (const x of [32, W - 32]) line(1.6, "rgba(214,214,178,0.75)", () => { c.moveTo(x, 18); for (let y = 18; y <= H - 18; y += 5) c.lineTo(x + sin(y / 11 + k * 1.25) * 11, y); });
    for (let k = 0; k < 11; k++) line(1.2, face ? "rgba(70,92,70,0.34)" : "rgba(38,108,66,0.45)", () => { c.moveTo(48, H / 2); for (let x = 48; x <= W - 48; x += 6) c.lineTo(x, H / 2 + sin(x / 38 + k * 0.57) * (24 + k * 8.5)); });
    if (face) {
      // The banker in his oval: long hair, a high collar and a coat, all in cut lines.
      const x = W * 0.5, y = H * 0.5, rx = 92, ry = 124;
      disc(x, y, rx + 8, ry + 8, "#2c382e"); disc(x, y, rx, ry, "#a9ab8b");
      c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.clip();
      for (let k = -ry; k < ry; k += 6) line(1.8, "rgba(36,48,38,0.55)", () => { c.moveTo(x - rx, y + k); c.lineTo(x + rx, y + k); });
      disc(x, y + 128, 92, 62, "#26332a"); disc(x, y + 74, 30, 34, "#d8d6b6"); disc(x, y - 8, 60, 78, "#5d6655"); disc(x, y + 26, 66, 50, "#5d6655"); disc(x, y + 2, 42, 58, "#cfccab"); disc(x, y - 38, 36, 26, "#d9d6b6");
      for (const s of [-1, 1]) { disc(x + s * 17, y - 9, 9, 5, "#f0eed4"); disc(x + s * 16, y - 9, 4.5, 4.5, "#1c271f"); line(4, "#3b473b", () => { c.moveTo(x + s * 7, y - 20); c.lineTo(x + s * 28, y - 22); }); for (let k = 0; k < 7; k++) line(2, "rgba(28,39,31,0.6)", () => { c.moveTo(x + s * (44 + k * 3), y - 46 + k * 4); c.lineTo(x + s * (50 + k * 3), y + 62); }); }
      line(3, "#59634f", () => { c.moveTo(x - 3, y - 8); c.lineTo(x - 8, y + 17); c.lineTo(x + 6, y + 18); }); line(4, "#4d4a3c", () => { c.moveTo(x - 14, y + 34); c.lineTo(x + 14, y + 33); });
      for (let k = 0; k < 14; k++) line(1.3, "rgba(40,52,42,0.5)", () => { c.moveTo(x + 8 + k * 3, y - 50 + k * 3); c.lineTo(x + 16 + k * 2.4, y + 48 - k); });
      c.restore();
      line(3, INK, () => c.ellipse(x, y, rx, ry, 0, 0, TAU));
      c.fillStyle = "#d3cfa9"; c.fillRect(x - 74, H - 74, 148, 24); words("SIR PRINTALOT", x, H - 61, 18, INK);
      words("FIAT RESERVE NOTE", W * 0.5, 31, 25, "#e4e1be", 800);
      // The bank's seal in black and the treasury's in green.
      for (const [sx, ink, mark] of [[W * 0.225, "#2a352c", "F"], [W * 0.775, GREEN, "$"]]) { c.fillStyle = ink; c.beginPath(); for (let k = 0; k <= 48; k++) { const a = k / 48 * TAU, q = k % 2 ? 41 : 36; c.lineTo(sx + cos(a) * q, H * 0.52 + sin(a) * q); } c.fill(); disc(sx, H * 0.52, 27, 27, "#c9c79f"); words(mark, sx, H * 0.525, 42, ink, 900); }
      for (const [tx, ty] of [[W * 0.285, 74], [W * 0.715, H - 74]]) words("PB 21000000", tx, ty, 19, GREEN);
    } else {
      // Its back: a hall of pillars in green, and the sum over it.
      disc(W / 2, H * 0.54, 176, 92, "#2f7048"); disc(W / 2, H * 0.54, 168, 85, "#b9c39a");
      c.fillStyle = "#2f7048"; c.fillRect(W / 2 - 118, H * 0.66, 236, 14); c.fillRect(W / 2 - 108, H * 0.45, 216, 12);
      for (let k = 0; k < 9; k++) c.fillRect(W / 2 - 102 + k * 24, H * 0.47, 12, H * 0.2);
      c.beginPath(); c.moveTo(W / 2 - 116, H * 0.45); c.lineTo(W / 2, H * 0.34); c.lineTo(W / 2 + 116, H * 0.45); c.fill();
      words("ONE HUNDRED", W / 2, 31, 27, "#e0e4bc", 800); words("IN DEBT WE TRUST", W / 2, H - 31, 22, "#e0e4bc", 800);
      for (const s of [-1, 1]) { disc(W / 2 + s * 254, H / 2, 58, 58, "#2f7048"); for (let k = 0; k < 6; k++) line(2, "#c9d0a4", () => c.ellipse(W / 2 + s * 254, H / 2, 52, 18, k * PI / 6, 0, TAU)); disc(W / 2 + s * 254, H / 2, 24, 24, "#c9d0a4"); words("C", W / 2 + s * 254, H / 2 + 2, 38, GREEN, 900); }
    }
    for (const [x, y] of [[88, 62], [W - 88, 62], [88, H - 62], [W - 88, H - 62]]) { disc(x, y, 60, 34, face ? "#3d4a3c" : "#2c6b42"); disc(x, y, 55, 30, "#d3cfa9"); words("100", x, y + 2, 50, face ? INK : GREEN, 900); }
    // Worn: creases and grime.
    for (let i = 0; i < 9; i++) line(1.5 + rand() * 2, i % 2 ? "rgba(40,44,30,0.28)" : "rgba(246,242,214,0.35)", () => { const x = rand() * W; c.moveTo(x, 0); c.lineTo(x + (rand() - 0.5) * 90, H); });
    line(5, "rgba(236,230,196,0.9)", () => c.rect(2, 2, W - 4, H - 4));
  };
  // The kinds of bill, each a batch: front and back, darker toward the end that lies under the one before it (its right
  // for the shark's right side, `1`; its left for its left), and a close cut of the banker, darker at both.
  const KINDS = [[1, 1], [1, -1], [0, 1], [0, -1], [2, 0]];
  const sheets = M.cached(() => {
    const pictures = [0, 1].map((face) => BL.keepSculpt.picture(null, () => { const c = document.createElement("canvas"); c.width = BILL.W; c.height = BILL.H; paint(c.getContext("2d"), face); return c; }));
    return KINDS.map(([kind, side]) => {
      const { w, h } = BILL, g = M.geometry(), N = 4, pigment = [], rows = [-0.5, 0.5];
      for (let i = 0; i <= N; i++) for (const r of rows) {
        const t = i / N - 0.5, k = (side ? lerp(1, 0.22, smooth(side * t * 2.1 + 0.05)) : lerp(1, 0.5, smooth(abs(t) * 2.6 - 0.5))) * (r > 0 ? 1 : 0.82);
        M.pushVert(g, t * w, r * h, 0.035 * cos(t * PI * 1.5) + 0.016 * sin(t * 9 + r * 4)); pigment.push(255 * k, 255 * k, 244 * k);
      }
      for (let i = 0; i < N; i++) { const a = i * 2; for (const q of [[a, a + 2, a + 3, a + 1], [a + 1, a + 3, a + 2, a]]) M.face(g, q, [230, 240, 220], { emissive: 0.92 }); }
      g.vertexPigment = Uint8Array.from(pigment, (v) => min(255, v)); g.smooth = true;
      // The close cut is a third of a bill's width of it, drawn as large as a whole one.
      const cut = kind === 2;
      g.imageSurface = BL.keepSculpt.pictured(pictures[kind ? 1 : 0], cut ? [-w * 0.98, -h * 0.98, w * 1.96, h * 1.96] : [-w / 2, -h / 2, w, h]);
      g.castShadow = false; g.fogPierce = 0.96;
      return g;
    });
  });
  // Every bill on one shark: `rest`, twelve numbers of where it lies about its place `at`, its batch and its light.
  const bills = M.cached(() => {
    const rand = mulberry32(100), list = [], A = [0, 0, 0], B = [0, 0, 0], N = [0, 0, 0];
    const cross = (o, a, b) => { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; }, unit = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; };
    // One bill at `p`, facing `n`, its length by `along` (toward the head or the fin's root); `size` of a whole one,
    // turned `roll` in its own plane, its far end lifted `lift`, `up` off the skin.
    const lay = (p, n, along, at, about, { size, roll = 0, lift = 0.09, up = 0.03, dim = 1, kind = -1 }) => {
      N[0] = n[0]; N[1] = n[1]; N[2] = n[2]; unit(N);
      const side = N[2] >= 0 ? 1 : -1, d = along[0] * N[0] + along[1] * N[1] + along[2] * N[2];
      for (let k = 0; k < 3; k++) A[k] = side * (along[k] - d * N[k]);
      unit(A); cross(B, N, A);
      const c = cos(roll), s = sin(roll), X = [0, 1, 2].map((k) => A[k] * c + B[k] * s), Y = [0, 1, 2].map((k) => B[k] * c - A[k] * s), cl = cos(lift), sl = sin(lift) * side, Z = [0, 0, 0], XX = [0, 1, 2].map((k) => X[k] * cl - N[k] * sl);
      cross(Z, XX, Y);
      const pick = kind >= 0 ? kind : rand(), batch = pick === 4 || kind < 0 && pick > 0.86 ? 4 : (pick < 0.56 ? 0 : 2) + (side > 0 ? 0 : 1), h = size * (0.92 + 0.2 * rand());
      list.push({ at, batch, light: dim * (0.7 + 0.36 * N[1]) * (0.72 + 0.46 * rand()), rest: [XX[0] * size, XX[1] * size, XX[2] * size, Y[0] * h, Y[1] * h, Y[2] * h, Z[0], Z[1], Z[2], p[0] + N[0] * up - about[0], p[1] + N[1] * up - about[1], p[2] + N[2] * up - about[2]] });
    };
    // Over a skin `f(u, x)`: in rows from the tail toward the head, `across(x)` to a row, each row set half a bill on.
    const cover = (f, x0, x1, step, girth, uSpan, place, opts, inward = 1) => {
      let row = 0;
      for (let x = x0; inward * (x1 - x) > 0; x += inward * step(x), row++) {
        const n = max(2, Math.round(girth(x) / (BILL.h * opts(x).size * 0.74)));
        for (let i = 0; i < n; i++) {
          const u = uSpan[0] + (uSpan[1] - uSpan[0]) * (i + 0.5 + (row % 2 ? 0.25 : -0.25) * (uSpan[2] ?? 1) + (rand() - 0.5) * 0.3) / n, X = x + (rand() - 0.5) * step(x) * 0.55, p = f(u, X), e = 0.012, a = f(u + e, X), b = f(u - e, X), c = f(u, X + 0.06), d = f(u, X - 0.06);
          const t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], w = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n3 = [0, 0, 0]; cross(n3, t, w);
          const [at, about, mid] = place(X); if (n3[0] * (p[0] - mid[0]) * 0.2 + n3[1] * (p[1] - mid[1]) + n3[2] * (p[2] - mid[2]) < 0) { n3[0] *= -1; n3[1] *= -1; n3[2] *= -1; }
          const o = opts(X, p, u); if (!o || o.skip) continue;
          lay(p, n3, t, at, about, { ...o, size: o.size * (0.86 + 0.34 * rand()), roll: (rand() - 0.5) * (o.loose ?? 0.6) + (rand() < 0.12 ? (rand() - 0.5) * 1.1 : 0), up: 0.02 + 0.07 * rand(), lift: 0.05 + 0.1 * rand() });
        }
      }
    };
    const spine = (x) => { const k = stationOf(x); return [k, [stationX(k), 0, 0], [x, 0, 0]]; };
    const ring = (u, x) => { const a = u * TAU, s = sin(a), t = TRUNK(x, 1), b = TRUNK(x, 2), m = lerp(b, t, 0.46); return [x, m + (s > 0 ? t - m : m - b) * bow(s), TRUNK(x, 3) * bow(cos(a))]; };
    const girth = (x) => 2.75 * (TRUNK(x, 3) + (TRUNK(x, 1) - TRUNK(x, 2)) / 2), size = (x) => x < -3.4 ? 0.52 : x < -2 ? 0.74 : 1.12;
    cover(ring, -4.75, 2.75, (x) => 0.62 * size(x), girth, [0, 1], spine, (x, p) => ({ size: size(x), skip: p && p[1] < lerp(-1.35, 0.6, (x - 1.35) / 1.4) && x > 1.35 }));
    cover(headAt, 1.7, 5.08, () => 0.42, (x) => 2.2 * (HEAD(x, 3) + HEAD(x, 1) - HEAD(x, 2)), [0.015, 0.985, 0], (x) => [0, [X0, 0, 0], [x, 0.3, 0]], (x, p) => ({ size: x > 4.5 ? 0.42 : 0.6, loose: 0.5, skip: p && hypot(p[0] - EYE.x, p[1] - EYE.y) < 0.47 }));
    // Round either eye: its lids, laid like a brow bent over it and a fold under.
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
      const a = lerp(-0.5, PI + 0.5, i / 8), r = 0.47, x = EYE.x + cos(a) * r * 1.2, y = EYE.y + sin(a) * r * 0.82 - (sin(a) > 0 ? 0.24 * cos(a) * r : 0), z = s * (HEAD(EYE.x, 3) * 0.96 + (sin(a) > 0.2 ? 0.17 : -0.02));
      lay([x, y, z], [cos(a) * 0.15, sin(a) > 0 ? 0.55 : -0.15, s], [-sin(a), cos(a) * 0.9, 0].map((v) => sin(a) < 0 ? -v : v), 0, [X0, 0, 0], { size: 0.34, up: 0.02, lift: 0.02, dim: sin(a) > 0 ? 1.05 : 0.7 });
    }
    const jaw = [JAW_AT, [PIVOT[0], PIVOT[1], 0]];
    cover(jawAt, 1.6, 4.6, () => 0.42, (x) => 2.1 * (JAW(x, 3) + JAW(x, 1) - JAW(x, 2)), [0.02, 0.98, 0], (x) => [...jaw, [x, -0.2, 0]], (x) => ({ size: x > 4 ? 0.42 : 0.58, loose: 0.5 }));
    // Its tongue, its palate and the floor of its mouth, dim.
    for (let i = 0; i < 9; i++) for (const s of [-1, 0, 1]) { const v = (i + 0.4) / 9.4, x = lerp(1.6, 3.95, v); if (s && v > 0.86) continue; lay([x, -0.05 - 0.16 * v + 0.2 * sin(v * PI) - abs(s) * 0.06, s * 0.27 * (1 - v * 0.4)], [-0.1, 1, s * 0.6], [1, 0, 0], ...jaw, { size: 0.44, roll: (rand() - 0.5) * 0.4, dim: lerp(0.28, 0.62, v), up: 0.02 }); }
    for (let i = 0; i < 8; i++) for (const s of [-1, 0, 1]) { const x = 2 + i * 0.36; lay([x, HEAD(x, 2) + 0.3 - abs(s) * 0.16, s * HEAD(x, 3) * 0.55], [0, -1, -s * 0.5], [1, 0, 0], 0, [X0, 0, 0], { size: 0.46, roll: (rand() - 0.5) * 0.6, dim: lerp(0.35, 0.95, i / 7), up: 0.02 }); }
    // The fins, both faces, in rows out from the root, the bills lying out along them and over their edges.
    const fin = (F, big, to, place) => {
      const long = hypot(F.t[0] - (F.a[0] + F.b[0]) / 2, F.t[1] - (F.a[1] + F.b[1]) / 2), rows = max(2, Math.round(long / (BILL.w * big * 0.56)));
      for (const side of [1, -1]) for (let j = 0; j < rows; j++) {
        const s = ((rows - j - 0.42) / rows) ** 0.92, a = finAt(F, s, 0), b = finAt(F, s, 1), wide = hypot(a[0] - b[0], a[1] - b[1]), n = max(1, Math.round(wide / (BILL.h * big * 0.72)));
        for (let i = 0; i < n; i++) {
          const c = (i + 0.5 + (rand() - 0.5) * 0.3) / n, p = finAt(F, s, c), q = finAt(F, max(0, s - 0.08), c), r = finAt(F, min(1, s + 0.08), c), k = min(1, wide / (BILL.h * big * 0.9)), P = to(p[0], p[1], p[2] * side), O = to(p[0], p[1], (p[2] + 1) * side), Q = to(q[0], q[1], q[2] * side), R = to(r[0], r[1], r[2] * side), [at, about] = place(P[0]);
          lay(P, [O[0] - P[0] + (0.5 - c) * 0.3, O[1] - P[1], O[2] - P[2]], [Q[0] - R[0], Q[1] - R[1], Q[2] - R[2]], at, about, { size: big * lerp(0.3, 1, k) * (0.88 + 0.28 * rand()), roll: (rand() - 0.5) * 0.45, up: 0.02 + 0.045 * rand(), lift: 0.04 + 0.06 * rand() });
        }
      }
    };
    fin(FINS.dorsal, 0.78, flat, spine); fin(FINS.second, 0.4, flat, spine); fin(FINS.anal, 0.4, flat, spine); fin(FINS.upper, 0.62, flat, spine); fin(FINS.lower, 0.58, flat, spine);
    const pair = (F, S, big, place) => { const to = out2(S); for (const s of [1, -1]) fin(F, big, (x, y, z) => { const p = to(x, y, z); return [p[0], p[1], s * p[2]]; }, () => place(s)); };
    pair(FINS.side, SIDE, 0.76, (s) => [FIN_AT + (s < 0 ? 1 : 0), [0, 0, 0]]);
    { const k = stationOf(BELLY.x), to = out2(BELLY); for (const s of [1, -1]) fin(FINS.belly, 0.42, (x, y, z) => { const p = to(x, y, z); return [BELLY.x + p[0], BELLY.y + p[1], s * (BELLY.z + p[2])]; }, () => [k, [stationX(k), 0, 0]]); }
    list.sort((a, b) => a.batch - b.batch || a.at - b.at);
    const counts = KINDS.map((_, b) => list.reduce((n, l) => n + (l.batch === b ? 1 : 0), 0));
    return { counts, at: Uint8Array.from(list, (l) => l.at), light: Float32Array.from(list, (l) => l.light), rest: Float32Array.from(list.flatMap((l) => l.rest)), n: list.length };
  });

  // The marks its teeth leave in the ice: two bows of gouges, chips off their ends, and cracks run out from them. Flat
  // in xy, facing +z, 3 m across.
  const marks = M.cached(() => {
    const g = M.geometry(), rand = mulberry32(77), ink = (c, e) => ({ c, e }), DEEP = ink([232, 250, 255], 0.95), EDGE = ink([120, 196, 226], 0.7), CRACK = ink([206, 238, 250], 0.85);
    // A patch `pts` round, turned to face +z whichever way they were given.
    const shape = (pts, z, k) => { let area = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; } if (area < 0) pts.reverse(); const mid = M.pushVert(g, pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length, z), v = pts.map((p) => M.pushVert(g, p[0], p[1], z)); for (let i = 0; i < v.length; i++) M.face(g, [mid, v[i], v[(i + 1) % v.length]], k.c, { emissive: k.e }); };
    const crack = (x, y, a, long, wide) => { for (let d = 0; d < long - 0.01;) { const l = min(long - d, 0.1 + rand() * 0.16), w = wide * (1 - d / long) + 0.004, w1 = wide * (1 - (d + l) / long) + 0.002, X = x + cos(a) * l, Y = y + sin(a) * l, nx = -sin(a), ny = cos(a); shape([[x - nx * w, y - ny * w], [X - nx * w1, Y - ny * w1], [X + nx * w1, Y + ny * w1], [x + nx * w, y + ny * w]], 0, CRACK); x = X; y = Y; d += l; if (rand() < 0.16 && long > 0.5) crack(x, y, a + (rand() < 0.5 ? 0.7 : -0.7), (long - d) * 0.45, w1); a += (rand() - 0.5) * 0.7; } };
    for (const up of [1, -1]) for (let i = 0, n = up > 0 ? 11 : 9; i < n; i++) {
      const t = (i + 0.5) / n * 2 - 1, a = t * 1.25, x = sin(a) * (up > 0 ? 1.05 : 0.86), y = up * (0.18 + cos(a) * (up > 0 ? 0.78 : 0.66)), long = (0.3 + 0.16 * rand()) * (1 - 0.35 * abs(t)), wide = long * 0.24, lean = -a * 0.45 * up;
      // A gouge: broad where the tooth went in, dragged to a point toward the middle of the bite.
      const at = (u, v) => { const X = u * wide, Y = -up * v * long, c = cos(lean), s = sin(lean); return [x + X * c - Y * s, y + X * s + Y * c]; };
      shape([at(-1.5, -0.12), at(-0.4, -0.3), at(0.7, -0.24), at(1.45, 0.05), at(0.9, 0.62), at(0, 1.2), at(-1.0, 0.55)], 0.004, EDGE);
      shape([at(-0.95, 0), at(0, -0.14), at(0.95, 0.04), at(0.5, 0.55), at(0, 1), at(-0.55, 0.5)], 0.01, DEEP);
      if (rand() < 0.75) crack(x, y, Math.atan2(y, x) + (rand() - 0.5) * 0.6, 0.35 + rand() * 0.8, 0.014);
    }
    for (let i = 0; i < 7; i++) crack(0, 0, i / 7 * TAU + rand() * 0.6, 0.6 + rand() * 0.9, 0.018);
    g.castShadow = false; g.fogPierce = 1;
    return g;
  });

  // ---------- their swimming ----------
  const SCHOOL = 6, SPEED = 3.3, IN = 13.5, OUT = 30, ENDS = 0.5, HIGH = [-5.5, -2.5, -6.5, -0.5, -4, -7], SIZE = [0.92, 0.8, 1.02, 0.86, 0.97, 0.78];
  // The loop they swim, `a` by `b` the room's oval: out along its windows from one side of the way in (on the west) to the
  // other, `IN` metres off them, round, and back `OUT` off. Points `GAP` apart by the way along it.
  const GAP = 0.5;
  const loop = (a, b) => {
    const raw = [], arc = (off, t) => { const th = PI + ENDS + (TAU - 2 * ENDS) * t; return [(a + off) * cos(th), (b + off) * sin(th)]; }, N = 400;
    for (let i = 0; i <= N; i++) raw.push(arc(IN, i / N));
    const turn = (t, from, to, way) => { const p = arc(from, t), q = arc(to, t), r = arc((from + to) / 2, t), k = (OUT - IN) / 2, e = arc((from + to) / 2, t + way * 0.001), l = hypot(e[0] - r[0], e[1] - r[1]); for (let i = 1; i < 40; i++) { const s = i / 40 * PI; raw.push([r[0] + (p[0] - q[0]) / 2 * cos(s) + (e[0] - r[0]) / l * k * sin(s), r[1] + (p[1] - q[1]) / 2 * cos(s) + (e[1] - r[1]) / l * k * sin(s)]); } };
    turn(1, IN, OUT, 1);
    for (let i = N; i >= 0; i--) raw.push(arc(OUT, i / N));
    turn(0, OUT, IN, -1); raw.push(raw[0]);
    const at = [0]; for (let i = 1; i < raw.length; i++) at.push(at[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const long = at[at.length - 1], n = Math.round(long / GAP), P = new Float32Array(n * 2);
    for (let i = 0, j = 0; i < n; i++) { const d = i * long / n; while (at[j + 1] < d) j++; const t = (d - at[j]) / (at[j + 1] - at[j] || 1); P[i * 2] = lerp(raw[j][0], raw[j + 1][0], t); P[i * 2 + 1] = lerp(raw[j][1], raw[j + 1][1], t); }
    return { P, n, long };
  };
  // A strike's times, s: the run in at `rush` m/s (`least` to `most`), the bite, the fall back off the glass, and the
  // way back to the loop. A look in through the glass is the same, slower, and stops `short` of it.
  const RAM = { rush: 13, least: 0.75, most: 3.2, bite: 1.35, back: 0.55, home: 4.2, short: 0, open: 1.02 }, LOOK = { rush: 6.5, least: 2, most: 6, bite: 1.6, back: 0.9, home: 5, short: 1.3, open: 0.85 };
  // How near the glass the visitor comes to be rammed (`near`, let go again past `far`), the least time between two
  // (`wait`) and at the one window (`again`); and between two looks in.
  const AMBUSH = { near: 5, far: 7.5, wait: 7, again: 16, reach: 58 }, LOOKS = [12, 20], MARKS = 12;
  // How large a word stands in the marks, its picture's height in metres.
  const WORD = 0.72;
  // How fast it makes straight off from the glass, m/s, before it turns along its loop, and how long, s, it backs off so before it comes about: the stones stand close to either side.
  const AWAY = 4, ROOM = 0.6;
  // How one on the loop clears another that has left it: `y` over it, coming on from `far` off over `ease`, at `rate` m/s.
  const OVER = { y: 5.5, far: 20, ease: 9, rate: 5 };

  /** Stands the sharks and the marks they leave under `parent`, whose frame (the room's own) stands at `origin` in the
   *  world: `a` by `b` the room's oval, `floor` its floor, `windows` its panes, `{ x, z, nx, nz, half, least }` each (the pane's middle,
   *  the way out of it, half its width), `stones` what stands on the sea's floor, `{ x, z, wide, top }` each. `update(elapsed, dt, calm, who, want)`: `who` the visitor's place in the room's
   *  frame, or null, and `want` the window to be rammed as soon as one of them can come at it (-1 none); it answers the pane rammed this frame,
   *  `{ x, y, z, nx, nz, w }` (`w` which window), or null. `calm` keeps them still. `mark(w, along)` leaves the marks on window `w` with no
   *  shark, and answers as `update` does; `inscribe(geometry, life)` sets a word in the last marks made, gone `life` s later. */
  const create = (parent, lite, { a, b, origin, floor: ground, windows, stones = [] }) => {
    const H = hullOf(lite), way = loop(a, b), B = lite ? null : bills(), rand = Math.random;
    const batches = lite ? [] : sheets().map((geometry, k) => {
      const count = B.counts[k] * SCHOOL, data = new Float32Array(count * 20), node = createNode({ geometry, instanceData: data, instanceCount: count, instanceVersion: 0, fixedInstanceCapacity: true, sightHidden: true });
      for (let i = 0; i < count; i++) data[i * 20 + 15] = 1;
      addChild(parent, node);
      return { node, data };
    });
    const school = Array.from({ length: SCHOOL }, (_, i) => {
      const root = createNode({ quaternion: quat.create() }), size = SIZE[i]; root.scale.x = root.scale.y = root.scale.z = size;
      const parts = H.parts.map(({ g, at }) => { const node = createNode({ geometry: g, quaternion: quat.create(), sightHidden: true }); addChild(root, node); return { node, at }; });
      const eyes = [1, -1].map((s) => { const e = createNode({ geometry: H.eye, position: { x: EYE.x - X0, y: EYE.y, z: s * (HEAD(EYE.x, 3) * 0.97 - 0.02) }, rotation: { x: 0, y: s > 0 ? 0.3 : PI - 0.3, z: 0 }, sightHidden: true }); addChild(parts[0].node, e); return e; });
      addChild(parent, root);
      return { i, root, size, parts, eyes, d: i / SCHOOL * way.long, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, gape: 0.5, beat: i * 1.7, swing: 1, turn: 0, lift: 0, vx: 0, vy: 0, vz: 0 };
    });
    // Each place's frame in its shark's own: a turn about y (or the jaw's about z, a fin's about x) and where it is.
    const frames = new Float64Array(FRAMES * 12), world = new Float64Array(FRAMES * 12), R = new Float64Array(9), Q = quat.create();
    const bites = Array.from({ length: MARKS }, () => { const n = createNode({ geometry: marks(), visible: false, sightHidden: true }); addChild(parent, n); return n; });
    // The word in each, and how long it has left.
    for (const n of bites) { n.word = null; n.left = 0; }
    let bitten = 0, clock = 0, still = false;
    // A strike under way, its shark, window and time: one a ram, the other a look in. When each window and the next of
    // either kind may be struck.
    const slot = (k) => ({ q: null, k, w: null, t: 0, run: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, vx: 0, vz: 0, hx: 0, hz: 0, tx: 0, tz: 0, hit: false, yaw: 0, from: 0 }), ramming = slot(RAM), looking = slot(LOOK), strikes = [ramming, looking];
    const rest = new Float32Array(windows.length), HIT = { x: 0, y: 0, z: 0, nx: 0, nz: 0, w: -1 };
    let hold = 1.5, look = 9, near = -1;

    const LANE = [0, 0, 0, 0, 0];
    // Where shark `q` is at `d` along the loop, and which way it heads: x, y, z and the way on.
    const lane = (q, d) => {
      const f = ((d / way.long) % 1 + 1) % 1 * way.n, i = floor(f), t = f - i, p = i % way.n * 2, r = (i + 1) % way.n * 2, s = (i + 5) % way.n * 2, o = (i + way.n - 4) % way.n * 2, P = way.P;
      let hx = P[s] - P[o], hz = P[s + 1] - P[o + 1]; const l = hypot(hx, hz) || 1; hx /= l; hz /= l;
      const sway = 1.1 * sin(d * 0.043 + q.i * 2.1);
      LANE[0] = lerp(P[p], P[r], t) - hz * sway; LANE[1] = HIGH[q.i] + 1.5 * sin(d * 0.031 + q.i * 1.3); LANE[2] = lerp(P[p + 1], P[r + 1], t) + hx * sway; LANE[3] = hx; LANE[4] = hz;
      return LANE;
    };
    const curve = (p, m, q, n, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * q + (t3 - t2) * n; };
    // Whether shark `q`, its middle at (x, y, z) and heading (hx, hz), is clear of every stone on the sea's floor.
    const free = (q, x, y, z, hx, hz) => {
      const l = hypot(hx, hz) || 1;
      for (const s of stones) if (y - 1.6 * q.size < s.top) for (let u = -5; u <= 5; u += 2.5) if (hypot(x + hx / l * u * q.size - s.x, z + hz / l * u * q.size - s.z) < s.wide + 1.7 * q.size) return false;
      return true;
    };
    // And whether it is all the way in at window `w` from `d` off, its nose to come to (X, y, Z), and all the way home (`strike`'s own ways).
    const passes = (q, k, w, X, y, Z, d) => {
      const long = 5.02 * q.size + k.short, sx = X + w.nx * long, sz = Z + w.nz * long, run = clamp(d / k.rush, k.least, k.most), rush = k === RAM ? k.rush : 1.2, x0 = sx + w.nx * 2.6, z0 = sz + w.nz * 2.6, T = k.home;
      let px = q.x, pz = q.z;
      for (let i = 1; i <= 16; i++) { const u = i / 16, x = curve(q.x, q.vx * run, sx, -w.nx * rush * run, u), z = curve(q.z, q.vz * run, sz, -w.nz * rush * run, u); if (!free(q, x, lerp(q.y, y, smooth(u * 1.15)), z, x - px, z - pz)) return false; px = x; pz = z; }
      const L = lane(q, q.d + SPEED * 2.5), hx = L[0], hy = L[1], hz = L[2], tx = L[3], tz = L[4];
      px = sx; pz = sz;
      for (let i = 0; i <= 24; i++) {
        const u = i / 24, x = curve(x0, (tx + w.nx * AWAY) * T, hx, tx * SPEED * T, u), z = curve(z0, (tz + w.nz * AWAY) * T, hz, tz * SPEED * T, u), a = clamp((u * T - ROOM) / 0.75, 0, 1) * PI, c = -cos(a), v = sin(a);
        // Facing the glass, then coming about by the right, then the way it goes.
        if (!free(q, x, lerp(y, hy, smooth(u)), z, a < PI ? w.nx * c - w.nz * v : x - px, a < PI ? w.nz * c + w.nx * v : z - pz)) return false;
        px = x; pz = z;
      }
      return true;
    };
    // Sends the best placed shark at window `w`, at `along` it and `y` up; false with none that can come at it.
    const send = (S, w, along, y) => {
      const k = S.k, other = S === ramming ? looking : ramming;
      let best = null, bd = AMBUSH.reach;
      const X = w.x - w.nz * along, Z = w.z + w.nx * along;
      if (other.q && hypot(other.x - X, other.z - Z) < 16) return false;
      for (const q of school) {
        if (q === other.q) continue;
        const dx = q.x - X, dz = q.z - Z, out = dx * w.nx + dz * w.nz, d = hypot(dx, dz);
        // From well out before the pane, so its way in never cuts through the wall, and clear of the rest.
        if (out < 11 || out < d * 0.3 || d > bd) continue;
        let clear = true;
        for (const o of school) if (o !== q) { const ex = X - q.x, ez = Z - q.z, t = clamp(((o.x - q.x) * ex + (o.z - q.z) * ez) / (d * d), 0, 1); if (hypot(o.x - q.x - ex * t, o.z - q.z - ez * t) < 9) { clear = false; break; } }
        if (clear && passes(q, k, w, X, y, Z, d)) { bd = d; best = q; }
      }
      if (!best) return false;
      S.q = best; S.w = w; S.t = 0; S.hit = false; S.yaw = best.yaw;
      S.run = clamp(bd / k.rush, k.least, k.most);
      S.fx = best.x; S.fy = best.y; S.fz = best.z; S.vx = best.vx; S.vz = best.vz;
      // Where its middle is with its nose on the ice.
      const long = 5.02 * best.size + k.short;
      S.x = X + w.nx * long; S.z = Z + w.nz * long; S.y = y;
      return true;
    };
    const turnTo = (from, to, t) => { const d = atan2(sin(to - from), cos(to - from)); return from + d * t; };
    // The strike's shark this frame; true as its nose meets the glass.
    const strike = (S, dt) => {
      const { q, k, w } = S, was = S.t, inward = atan2(w.nz, -w.nx), t = S.t += dt, bite = S.run, back = bite + k.bite, home = back + k.back, end = home + k.home;
      let hit = false;
      if (t < bite) {
        const u = t / bite, T = bite, end = k === RAM ? k.rush : 1.2, e = k === RAM ? u : u;
        q.x = curve(S.fx, S.vx * T, S.x, -w.nx * end * T, e); q.z = curve(S.fz, S.vz * T, S.z, -w.nz * end * T, e); q.y = lerp(S.fy, S.y, smooth(u * 1.15));
        q.gape = lerp(0.35, k.open, smooth((u - 0.35) / 0.6)); q.swing = k === RAM ? 1.5 : 1; q.pitch = 0.2 * smooth((u - 0.6) / 0.4);
      } else if (t < back) {
        // Its head jars back off the ice, then it bites and worries it, side to side.
        const v = t - bite;
        if (was < bite) { hit = k === RAM; S.yaw = q.yaw; }
        const jar = k === RAM ? 0.75 * bell(v - 0.13, 0.1) : 0, gnaw = k === RAM ? smooth(v / 0.25) * smooth((k.bite - v) / 0.2) : 0;
        q.x = S.x + w.nx * jar; q.z = S.z + w.nz * jar; q.y = S.y + 0.1 * gnaw * sin(v * 11);
        q.gape = k === RAM ? 0.42 + 0.34 * cos(v * 13) * smooth((k.bite - v) / 0.3) + (k.open - 0.76) * bell(v, 0.12) : k.open + 0.08 * sin(v * 5);
        q.yaw = turnTo(S.yaw, inward + 0.13 * gnaw * sin(v * 17), smooth(v / 0.2)); q.pitch = 0.2 + 0.05 * gnaw * sin(v * 13); q.roll = 0.16 * gnaw * sin(v * 9); q.swing = 0.8;
        S.from = q.yaw;
      } else if (t < home) {
        const u = (t - back) / k.back, d = 2.6 * smooth(u);
        q.x = S.x + w.nx * d; q.z = S.z + w.nz * d; q.y = S.y; q.gape = lerp(0.42, 0.3, u); q.pitch = 0.2 * (1 - u); q.roll *= 1 - min(1, dt * 8); q.yaw = S.from;
        // Away by whichever way is the shorter turn onto the loop, where it is met again.
        const L = lane(q, q.d + SPEED * 2.5); S.hx = L[0]; S.hz = L[2]; S.fy = L[1]; S.tx = L[3]; S.tz = L[4];
      } else {
        const u = min(1, (t - home) / k.home), T = k.home, x0 = S.x + w.nx * 2.6, z0 = S.z + w.nz * 2.6;
        q.x = curve(x0, (S.tx + w.nx * AWAY) * T, S.hx, S.tx * SPEED * T, u); q.z = curve(z0, (S.tz + w.nz * AWAY) * T, S.hz, S.tz * SPEED * T, u); q.y = lerp(S.y, S.fy, smooth(u));
        q.gape = 0.32; q.pitch = 0; q.swing = lerp(1.7, 1, u); q.roll *= 1 - min(1, dt * 4);
      }
      if (t >= end) { q.d += SPEED * 2.5; q.lift = 0; S.q = null; }
      return hit;
    };
    // What a shark's places are this frame, in its own frame: its spine swung by its stroke, and bent by its turning.
    const bend = (q) => {
      const F = frames, k = q.swing;
      let x = X0, z = 0, a = 0.035 * k * sin(q.beat + 0.9);
      z = 0.05 * k * sin(q.beat);
      for (let i = 0; i < STATIONS; i++) {
        const o = i * 12, c = cos(a), s = sin(a);
        F[o] = c; F[o + 1] = 0; F[o + 2] = -s; F[o + 3] = 0; F[o + 4] = 1; F[o + 5] = 0; F[o + 6] = s; F[o + 7] = 0; F[o + 8] = c; F[o + 9] = x; F[o + 10] = 0; F[o + 11] = z;
        // On toward the tail: how sharply it is bent here.
        x -= c * STEP; z += s * STEP;
        const t = i / (STATIONS - 1); a += STEP * ((0.03 + 0.19 * t) * k * sin(q.beat - t * 4.4) + clamp(q.turn, -1, 1) * 0.085 * (1 - 0.4 * t));
      }
      {
        // The jaw, about its hinge, in the head's frame.
        const o = JAW_AT * 12, c = cos(q.gape), s = -sin(q.gape), px = PIVOT[0] - X0;
        for (let r = 0; r < 3; r++) { F[o + r] = F[r] * c + F[3 + r] * s; F[o + 3 + r] = F[3 + r] * c - F[r] * s; F[o + 6 + r] = F[6 + r]; F[o + 9 + r] = F[r] * px + F[3 + r] * PIVOT[1] + F[9 + r]; }
      }
      for (let n = 0; n < 2; n++) {
        const side = n ? -1 : 1, o = (FIN_AT + n) * 12, f = side * (0.1 * sin(q.beat * 0.5 + 1) + 0.05) + q.roll * 0.4, c = cos(f), s = sin(f), at = stationOf(SIDE.x) * 12;
        for (let r = 0; r < 3; r++) { F[o + r] = F[at + r]; F[o + 3 + r] = F[at + 3 + r] * c + F[at + 6 + r] * s; F[o + 6 + r] = F[at + 6 + r] * c - F[at + 3 + r] * s; F[o + 9 + r] = F[at + 9 + r] + F[at + r] * (SIDE.x - stationX(stationOf(SIDE.x))) + F[at + 3 + r] * SIDE.y + F[at + 6 + r] * side * SIDE.z; }
      }
    };
    // The turn a frame `o` of `F` holds, as a quaternion.
    const spin = (out, F, o) => {
      const a = F[o], b = F[o + 4], c = F[o + 8], w = sqrt(max(0, 1 + a + b + c)) / 2;
      out[3] = w; const k = 1 / (4 * max(w, 1e-4)); out[0] = (F[o + 5] - F[o + 7]) * k; out[1] = (F[o + 6] - F[o + 2]) * k; out[2] = (F[o + 1] - F[o + 3]) * k;
    };
    const put3 = (q) => {
      const cy = cos(q.yaw), sy = sin(q.yaw), cp = cos(q.pitch), sp = sin(q.pitch), cr = cos(q.roll), sr = sin(q.roll);
      // Its nose by yaw then pitch, rolled about it; columns x, y, z.
      const ux = -cy * sp, uy = cp, uz = sy * sp, sxx = sy, szz = cy;
      R[0] = cy * cp; R[1] = sp; R[2] = -sy * cp;
      R[3] = ux * cr + sxx * sr; R[4] = uy * cr; R[5] = uz * cr + szz * sr;
      R[6] = sxx * cr - ux * sr; R[7] = -uy * sr; R[8] = szz * cr - uz * sr;
      spin(Q, R, 0); const p = q.root.position, r = q.root.quaternion; p.x = q.x; p.y = q.y; p.z = q.z; r[0] = Q[0]; r[1] = Q[1]; r[2] = Q[2]; r[3] = Q[3];
      bend(q);
      for (const { node, at } of q.parts) { const o = at * 12; spin(node.quaternion, frames, o); node.position.x = frames[o + 9]; node.position.y = frames[o + 10]; node.position.z = frames[o + 11]; }
      if (lite) return;
      const W = world, z = q.size, F = frames, ox = origin.x + q.x, oy = origin.y + q.y, oz = origin.z + q.z;
      for (let o = 0; o < FRAMES * 12; o += 12) {
        for (let j = 0; j < 12; j += 3) { const x = F[o + j], y = F[o + j + 1], v = F[o + j + 2]; W[o + j] = z * (R[0] * x + R[3] * y + R[6] * v); W[o + j + 1] = z * (R[1] * x + R[4] * y + R[7] * v); W[o + j + 2] = z * (R[2] * x + R[5] * y + R[8] * v); }
        W[o + 9] += ox; W[o + 10] += oy; W[o + 11] += oz;
      }
      const { rest: E, at: T, light } = B;
      for (let k = 0, n = 0; k < batches.length; k++) {
        const data = batches[k].data, count = B.counts[k];
        for (let i = 0, o = q.i * count * 20; i < count; i++, n++, o += 20) {
          const w = T[n] * 12, e = n * 12;
          for (let j = 0; j < 4; j++) { const s = e + j * 3, x = E[s], y = E[s + 1], v = E[s + 2], c = o + j * 4; data[c] = W[w] * x + W[w + 3] * y + W[w + 6] * v; data[c + 1] = W[w + 1] * x + W[w + 4] * y + W[w + 7] * v; data[c + 2] = W[w + 2] * x + W[w + 5] * y + W[w + 8] * v; }
          data[o + 12] += W[w + 9]; data[o + 13] += W[w + 10]; data[o + 14] += W[w + 11]; data[o + 16] = light[n];
        }
      }
    };
    const wordOff = (n) => { if (n.word) removeChild(n, n.word); n.word = null; n.left = 0; };
    const biteAt = (w, along, y) => {
      const n = bites[bitten++ % MARKS];
      wordOff(n);
      n.visible = true; n.position.x = w.x - w.nz * along - w.nx * 0.07; n.position.z = w.z + w.nx * along - w.nz * 0.07; n.position.y = y;
      n.rotation.y = atan2(-w.nx, -w.nz); n.rotation.z = (rand() - 0.5) * 0.35; n.scale.x = n.scale.y = 0.92 + rand() * 0.25;
    };
    const hitAt = (w, along, y) => { biteAt(w, along, y + 0.15); HIT.x = w.x - w.nz * along; HIT.z = w.z + w.nx * along; HIT.y = y; HIT.nx = w.nx; HIT.nz = w.nz; HIT.w = windows.indexOf(w); return HIT; };
    const within = (w, along) => clamp(along, max(w.least, 2.9 - w.half), w.half - 2.9);
    const mark = (i, along) => hitAt(windows[i], within(windows[i], along), ground + 3.6);
    // A word fades over its last `FADE` s; it stands level, whichever way the bite leans, and full size.
    const FADE = 8;
    const inscribe = (geometry, life) => {
      const n = bites[(bitten + MARKS - 1) % MARKS];
      wordOff(n);
      n.word = createNode({ geometry, position: { x: 0, y: 0, z: 0.05 }, rotation: { x: 0, y: 0, z: -n.rotation.z }, scale: { x: WORD / n.scale.x, y: WORD / n.scale.y, z: 1 }, sightHidden: true });
      n.left = life; addChild(n, n.word);
    };
    const wordsFade = (dt) => {
      for (let i = 0; i < MARKS; i++) {
        const n = bites[i];
        if (!n.word) continue;
        if ((n.left -= dt) <= 0) wordOff(n); else if (n.left < FADE) n.word.smokeOpacity = n.left / FADE;
      }
    };
    let aim = 0, aimY = 0;
    const update = (elapsed, dt, calm, who, want = -1) => {
      wordsFade(dt);
      if (calm && still) return null;
      still = calm;
      dt = calm ? 0 : min(dt, 0.1); clock += dt;
      let struck = null;
      for (let i = 0; i < rest.length; i++) rest[i] -= dt;
      hold -= dt; look -= dt;
      // The pane the visitor stands by, and where along it.
      let by = null, along = 0;
      if (who) for (let i = 0; i < windows.length; i++) {
        const w = windows[i], x = who.x - w.x, z = who.z - w.z, d = -(x * w.nx + z * w.nz), s = z * w.nx - x * w.nz;
        if (d > -1 && d < (near === i ? AMBUSH.far : AMBUSH.near) && abs(s) < w.half + 1) { by = w; along = s; if (near !== i) near = i; break; }
      }
      if (!by) near = -1;
      if (!calm) {
        // The one wanted at once, whenever it was last rammed; any other in its own time, or not at all (-2).
        const asked = want >= 0 && who ? windows[want] : null, at = asked || (want === -2 ? null : by), i = asked ? want : near;
        if (asked) along = (who.z - at.z) * at.nx - (who.x - at.x) * at.nz;
        if (at && !ramming.q && (asked || hold <= 0 && rest[i] <= 0)) {
          aim = within(at, along); aimY = ground + 3.6;
          if (send(ramming, at, aim, aimY)) { hold = AMBUSH.wait; rest[i] = AMBUSH.again; }
        }
        if (who && !looking.q && look <= 0) {
          const w = windows[floor(rand() * windows.length)];
          look = w !== by && send(looking, w, max(w.least, (rand() - 0.5) * w.half), ground + 5 + rand() * 1.5) ? LOOKS[0] + rand() * (LOOKS[1] - LOOKS[0]) : 1;
        }
      }
      for (let i = 0; i < SCHOOL; i++) {
        const q = school[i], x = q.x, y = q.y, z = q.z, yaw = q.yaw, S = ramming.q === q ? ramming : looking.q === q ? looking : null;
        if (S) {
          if (strike(S, dt)) struck = hitAt(S.w, aim, aimY);
        } else {
          // On round the loop, quicker while it is behind its place in the line.
          const want = clock * SPEED + i / SCHOOL * way.long, late = want - q.d;
          q.d += dt * SPEED * clamp(1 + late * 0.05, 0.6, 1.45);
          const L = lane(q, q.d); q.x = L[0]; q.z = L[2];
          const e = min(1, dt * 2);
          // Up and over one that is off the loop.
          let up = 0;
          for (let j = 0; j < 2; j++) { const o = strikes[j].q; if (o) up = max(up, (o.y + OVER.y - L[1]) * smooth((OVER.far - hypot(o.x - q.x, o.z - q.z)) / OVER.ease)); }
          q.lift += clamp(up - q.lift, -OVER.rate * dt, OVER.rate * dt); q.y = L[1] + q.lift; q.gape += (0.62 + 0.16 * sin(clock * 0.8 + i * 2) - q.gape) * e; q.swing += (1 - q.swing) * e; q.pitch += (0.035 * sin(clock * 0.4 + i) - q.pitch) * e;
          if (!clock) q.yaw = atan2(-L[4], L[3]);
        }
        if (dt > 0) {
          q.vx = (q.x - x) / dt; q.vy = (q.y - y) / dt; q.vz = (q.z - z) / dt;
          // Its nose follows its way, but for while it is at the glass.
          const at = S && S.t >= S.run && S.t < S.run + S.k.bite + S.k.back + ROOM, v = hypot(q.vx, q.vz);
          if (!at && v > 0.3) { const to = atan2(-q.vz, q.vx) - q.yaw; let off = atan2(sin(to), cos(to));
            // About from the glass by the right as seen from within, away from the stone on the left.
            if (S && S.t > S.run && off < -1.5) off = -off;
            q.yaw += clamp(off * min(1, dt * (S && S.t < S.run ? 9 : 2.4)), -4.5 * dt, 4.5 * dt); }
          const spun = atan2(sin(q.yaw - yaw), cos(q.yaw - yaw)) / dt; q.turn += (clamp(spun * 1.2, -1.2, 1.2) - q.turn) * min(1, dt * 4);
          if (!S) q.roll += (clamp(-spun * 0.35, -0.3, 0.3) - q.roll) * min(1, dt * 3);
          q.beat += dt * (1.7 + 0.42 * min(9, v)) ;
        }
        put3(q);
      }
      for (let k = 0; k < batches.length; k++) batches[k].node.instanceVersion++;
      return struck;
    };
    return { update, mark, inscribe, school, strikes, bites, batches };
  };
  const steps = function* (slice) { yield* hull.steps(slice); yield* BL.buildTasks.pause(slice); bills(); yield* BL.buildTasks.pause(slice); sheets(); marks(); };
  BL.keepShark = { create, steps, SCHOOL };
})();
