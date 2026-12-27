// The galleon of Valhodl (keep-layout.js `GALLEON`), in the longships' style (keep-longship.js, whose paint, carving and
// dragon she is made with): black lapped planks under orange plait and runes, the dragon rising off her stem and a lesser
// one over her stern, rune-star shields along every rail, fire bowls, carved bands on her masts and the dragon on her main
// course; the Oogas' own have EntropyLab's beaker on the sails over the courses and the caveman on the highest.
//
// In her own frame at her own size, the bow toward +z and the waterline at 0. Her decks, stairs, hatch, gun deck, sixteen
// ports and helm stand where keep-layout.js has them, for that is what is walked on and fought from: `sidesOf` is her
// painted planking with every port cut through it, `bodyOf` all else of her near the view, `bodyFar` the same from off.
//
// `parts(side, near)` and `flat(side)` are as keep-longship.js's. `lids` are her ports' lids, which go out of sight with
// her guns while one is manned. `PLAN` has her masts, lights (the last two her gun deck's lanterns) and what burns.
(() => {
  "use strict";
  const BL = window.BL, L = BL.keepLayout, KM = BL.keepModels, LS = BL.keepLongship, G = L.GALLEON;
  const { geometry, pushVert, box, bevelBox, lathe, moved, turnedX, turnedY, turnedZ, torus, noShadow, cachedSteps, shaded, turn, beam } = BL.models;
  const { cord, ribbon, tone, faceN, quadN, baluster } = KM.shipKit, { hexToRgb, mulberry32 } = BL.math;
  const { WOOD, ORANGE, IRON, IRON_D, TIMBER, TIMBER_L, ROPE, TAR, PAINT, GLOW, SIDES, SHIELD, V, canvasOf, rgba, line, plait, star, runes, weather, specks, hang, paintSail, sailOf, farOf, remap, TINTS } = LS.kit;
  const { sin, cos, abs, min, max, hypot, sqrt, PI, TAU, clamp, lerp, pause } = BL.keepSculpt, { round, pow, atan2 } = Math;
  const WHITE = [255, 255, 255], GILT = "#d8661f", OUT = 0.2, LAP = 0.075, PORT = { y: G.portY, w: 0.7, y0: 2.1, y1: 3.4 };

  // ---------- her shape ----------
  const half = L.galleonHalf, sheer = L.galleonSheer, END = G.bow - 0.5;
  const keel = (a) => -G.keel * (1 - pow(min(1, abs(a) / G.bow), 3));
  const width = (a, y) => half(a) * min(1, sqrt(max(0, (y - keel(a)) / (2.5 - keel(a)))));
  // How far out her planking stands `a` along her at the height `y`; her stern is cut square a little aft of `END`.
  const side = (a, y) => width(clamp(a, -END, G.bow), y + 0.19) + OUT, inner = (a, y = 5) => side(a, y) - 0.72;
  const reach = (a) => half(clamp(a, -END, G.bow));
  // The way her side faces `a` along her, on side `s`: [x, z].
  const facing = (a, s) => { const a0 = max(-END, a - 0.05), a1 = min(G.bow - 0.02, a + 0.05), d = (half(a1) - half(a0)) / (a1 - a0), l = hypot(1, d); return [s / l, -d / l]; };
  // Stands a part on her side: its +x out from the planking, +y up, +z along the side.
  const place = (geo, s, a, y, out = 0) => { const [nx, nz] = facing(a, s), bx = s * (reach(a) + OUT) + nx * out, bz = a + nz * out, v = geo.verts; for (let i = 0; i < v.length; i += 3) { const lx = v[i], lz = v[i + 2]; v[i] = bx + lx * nx - lz * nz; v[i + 1] += y; v[i + 2] = bz + lx * nz + lz * nx; } return geo; };
  const STEPS = [G.poop.z1, G.quarter.z1, G.fore.z0];
  // Along her, [a, the rail there]: a deck's step stands twice, once at each height.
  const stationsOf = (near) => {
    const list = [-G.bow + 0.25, G.bow + 0.05, ...STEPS];
    if (near) { for (const p of G.ports) list.push(p - PORT.w, p + PORT.w); for (let a = -28.8; a < G.bow; a += abs(a) > 22 ? 0.8 : 1.6) if (!list.some((q) => abs(q - a) < 0.45)) list.push(a); } else list.push(-28.4, -25.5, -14, -3, 6, 21, 25.5, 28.6);
    return list.sort((p, q) => p - q).flatMap((a) => STEPS.includes(a) ? [[a, sheer(a - 1e-4)], [a, sheer(a + 1e-4)]] : [[a, sheer(clamp(a, -END, G.bow - 0.1))]]);
  };
  // Her strakes' edges, level along her guns and lifting a little toward her ends.
  const lift = (a) => 0.6 * pow(max(0, (abs(a) - 18) / 12), 2), BILGE = [0, 0.04, 0.12, 0.28, 0.6, 1];
  const ROWS = [0.3, 0.75, 1.2, 1.65, 2.1, 2.5, 2.95, 3.4, 3.9, 4.4, 4.9, 5.4, 5.95, 6.5, 7.05, 7.6, 8.15, 8.7, 9.25, 9.8, 10.4], NS = ROWS.length - 1;
  const row = (a, j) => { const y = ROWS[Math.floor(j)] + (j % 1) * ((ROWS[Math.floor(j) + 1] || 11) - ROWS[Math.floor(j)]); return y + lift(a) * min(1, (y - 0.3) / 1.5); };

  // ---------- her paint ----------
  const HULL = [-30.8, -3.9, 61.6, 14.6];
  const paintHull = () => {
    const c = canvasOf(2560, 607), g = c.getContext("2d"), w = c.width, h = c.height, px = w / HULL[2], py = h / HULL[3], rand = mulberry32(2718), X = (a) => (a - HULL[0]) * px, Y = (y) => h - (y - HULL[1]) * py;
    g.fillStyle = rgba(WOOD); g.fillRect(0, 0, w, h);
    const yAt = (a, j) => j < 0 ? lerp(-3.9, 0.3, (j + 6) / 6) : row(a, j);
    for (let j = -6; j < NS; j++) for (let a = -31 - rand() * 5; a < 31;) {
      const l = 5 + rand() * 6, t = 0.62 + rand() * 0.62, lie = () => { g.beginPath(); for (let i = 0; i <= 12; i++) { const b = a + l * i / 12; g.lineTo(X(b), Y(yAt(b, j))); } for (let i = 12; i >= 0; i--) { const b = a + l * i / 12; g.lineTo(X(b), Y(yAt(b, j + 1) + 0.01)); } g.closePath(); };
      g.save(); lie(); g.fillStyle = rgba(WOOD.map((q) => round(q * t))); g.fill(); g.clip();
      for (let i = 0; i < 12; i++) { const at = rand(), lit = rand() < 0.4; line(g, Array.from({ length: 9 }, (_, q) => { const b = a + l * q / 8; return [X(b), Y(yAt(b, j) + at * 0.5) + sin(b * 2.7 + i) * 0.8]; }), 0.7 + rand(), lit ? `rgba(128,98,78,${0.2 * rand()})` : `rgba(4,3,3,${0.5 * rand()})`); }
      g.restore(); lie(); g.lineWidth = 1.4; g.strokeStyle = "rgba(4,3,3,.6)"; g.stroke();
      if (j >= 0) for (const e of [0.2, l - 0.2]) for (const q of [0.3, 0.7]) { g.fillStyle = "rgba(122,112,106,.7)"; g.beginPath(); g.arc(X(a + e), Y(yAt(a + e, j) + q * 0.45), 1.5, 0, TAU); g.fill(); }
      a += l;
    }
    const paint = rgba(ORANGE), gap = rgba([20, 16, 15]);
    const run = (a0, a1, f, wide, ink = paint) => line(g, Array.from({ length: 41 }, (_, i) => { const a = lerp(a0, a1, i / 40); return [X(a), Y(f(a))]; }), wide, ink);
    const on = (a0, a1, f, d) => (t, e) => { const a = lerp(a0, a1, t); return [X(a), Y(f(a) + e * d)]; };
    // Under every rail a band of plait, from step to step, and round the windows aft another; runes along her above the water
    // and over her guns.
    for (const [a0, a1] of [[-29.8, -20.1], [-19.9, -9.1], [-8.9, 14.9], [15.1, 29.7]]) { const f = (a) => sheer(a) - 0.42; plait(g, on(a0, a1, f, 0.2), round((a1 - a0) * 1.9), 3.4, paint, gap); for (const s of [-0.27, 0.27]) run(a0, a1, (a) => f(a) + s, 2); }
    { const f = (a) => 6.32 + lift(a); plait(g, on(-29.8, -9.2, f, 0.17), 42, 3, paint, gap); for (const s of [-0.24, 0.24]) run(-29.8, -9.2, (a) => f(a) + s, 1.8); }
    for (const [y, a0, a1, n, d] of [[1.42, -26, 21, 92, 0.14], [3.88, -27, 14.6, 84, 0.14]]) { runes(g, on(a0, a1, (a) => y + lift(a), d), n, 2.5, rgba(ORANGE, 0.86), rand); for (const s of [-0.24, 0.24]) run(a0 - 0.5, a1 + 0.5, (a) => y + s + lift(a), 1.6, rgba(ORANGE, 0.7)); }
    // The long panels at her bow, as a longship's: one sweeping up under the rail to the stem, one leaning up across her
    // planks below it, and the small one abaft that; and on her quarters, one down by the water.
    const panel = (at, n, wide) => { const ring = [...Array.from({ length: 25 }, (_, i) => at(i / 24, 1)), ...Array.from({ length: 25 }, (_, i) => at(1 - i / 24, -1))]; g.fillStyle = gap; g.beginPath(); for (const p of ring) g.lineTo(p[0], p[1]); g.fill(); line(g, ring, 6, paint, true); plait(g, (t, e) => at(0.05 + t * 0.9, e * 0.62), n, wide, paint, gap); };
    panel((t, e) => { const a = lerp(15.8, 29.4, t); return [X(a), Y(sheer(a) - 1.5 - (0.35 + 0.75 * sin(PI * clamp(t * 1.04, 0, 1))) * (1 - e) / 1.2 )]; }, 11, 4.6);
    panel((t, e) => [X(lerp(18.6, 28.8, t) + e * 0.85 * (0.6 + 0.4 * t)), Y(lerp(0.3, 6.2, pow(t, 1.25)) - e * 0.55)], 8, 4.6);
    panel((t, e) => [X(lerp(-20.5, -29.3, t)), Y(lerp(1.9, 3.1, t) + e * (0.35 + 0.35 * sin(PI * t)))], 7, 4);
    // Her ports, dark for whoever sees her from off.
    for (const p of G.ports) { g.fillStyle = "#050404"; g.fillRect(X(p - PORT.w), Y(PORT.y1), 2 * PORT.w * px, (PORT.y1 - PORT.y0) * py); }
    specks(g, w, h, rand, 900, 1.9, rgba([26, 21, 19]));
    const wet = g.createLinearGradient(0, Y(2), 0, Y(-1)); wet.addColorStop(0, "rgba(5,7,9,0)"); wet.addColorStop(1, "rgba(5,9,11,.78)"); g.fillStyle = wet; g.fillRect(0, 0, w, h);
    return { canvas: c, rect: HULL };
  };

  // ---------- her rig ----------
  // Each mast: where it stands, the deck it stands on, the heads of its lower mast (`low`) and topmast (`mid`), its truck
  // (`top`), how stout it is, its stays (each from a height on it to a point), and its square sails from the lowest up
  // (keep-longship.js `hang`), braced round by `BRACE`. The mizzen carries a lateen (`LATEEN`: its tack, peak and clew,
  // [along, up]).
  const BRACE = 0.3, sail = (top, foot, head, half2, cloths, art, px, own) => ({ top, foot, head, half: half2, belly: 0.17 * half2, cloths, art, px, own, k: 0.42 });
  const MASTS = [
    { z: 19, deck: G.fore.top, low: 18.2, mid: 26.6, top: 33, r: 0.4, stays: [[18.2, 0, 9.4, 28.7], [26.6, 0, 10.2, 29.4], [26.6, 6.6, 5.5, 10.5], [26.6, -6.6, 5.5, 10.5]], sails: [sail(16.8, 10, 7.6, 8.4, 9, "wheel", 0.42), sail(25.2, 18.6, 5.4, 7.1, 8, "star", 0.3, "lab"), sail(31.2, 27, 3.6, 4.8, 6, "star", 0.22, "ooga")] },
    { z: 2, deck: G.deck, low: 21.6, mid: 32.8, top: 42, r: 0.48, stays: [[21.6, 0, G.fore.top + 1.6, 18.5], [32.8, 0, 17.4, 18.9], [41, 0, 26, 18.9], [32.8, 7, 5.5, -7.5], [32.8, -7, 5.5, -7.5]], sails: [sail(19.6, 7.7, 8.8, 9.7, 11, "dragon", 0.62), sail(31.2, 21.8, 6.8, 8.7, 10, "wheel", 0.42, "lab"), sail(39.6, 33.2, 4.4, 6, 7, "star", 0.24, "ooga")] },
    { z: -15.5, deck: G.quarter.top, low: 19.4, top: 28, r: 0.36, stays: [[19.4, 0, 9, 1.5]], sails: [] }];
  const LATEEN = { tack: [-9.3, 11.6], peak: [-25.6, 27.2], clew: [-27.6, 11.9], x: 0.42 };
  const SAILS = MASTS.flatMap((m) => m.sails.map((S) => ({ m, S })));
  const lateenAt = (f, v, out) => {
    const { tack: A, peak: B, clew: C, x } = LATEEN, s = 0.04 + 0.96 * f, hy = lerp(A[1], B[1], s) - 0.22, fy = lerp(A[1], C[1], s) - 0.22 * (1 - s), hz = lerp(A[0], B[0], s);
    out[0] = x + 1.3 * sin(PI * pow(s, 0.8)) * sin(PI * v) + 0.03 * sin(PI * v) * (1 - cos(TAU * f * 7)); out[1] = hy + (fy - hy) * v; out[2] = hz + (lerp(A[0], C[0], s) - hz) * v; return out;
  };
  // The lateen's paint, seen from her port side with the bow to the right.
  const paintLateen = (which) => {
    const C = SIDES[which], rect = [-28, 11, 19.2, 16.6], u = 26, c = canvasOf(rect[2] * u, rect[3] * u), g = c.getContext("2d"), rand = mulberry32(77), w = c.width, h = c.height, at = ([z, y]) => [(z - rect[0]) * u, h - (y - rect[1]) * u], A = at(LATEEN.tack), B = at(LATEEN.peak), D = at(LATEEN.clew);
    const q = g.createLinearGradient(0, 0, 0, h); [0, 0.45, 0.8, 1].forEach((t, i) => q.addColorStop(t, rgba(C.cloth[i]))); g.fillStyle = q; g.fillRect(0, 0, w, h); weather(g, w, h, rand, 1, C.lit);
    const mix = (p, r, t) => [lerp(p[0], r[0], t), lerp(p[1], r[1], t)];
    for (let i = 1; i < 7; i++) line(g, [mix(A, B, i / 7), mix(A, D, i / 7)], 2, "rgba(38,9,4,.5)");
    for (const [p, r, side2] of [[B, D, 1], [D, A, 1], [A, B, 1]]) { const dx = r[0] - p[0], dy = r[1] - p[1], l = hypot(dx, dy), nx = dy / l * -side2, ny = dx / l * side2, d = 40, on = (t, e) => [p[0] + dx * t - nx * (d / 2 + e * d / 2), p[1] + dy * t - ny * (d / 2 + e * d / 2)]; g.fillStyle = rgba(C.dark, 0.95); g.beginPath(); for (const [t, e] of [[0, -1], [1, -1], [1, 1.25], [0, 1.25]]) g.lineTo(...on(t, e)); g.fill(); plait(g, (t, e) => on(t, e * 0.62), round(l / 34), 4.6, rgba(C.paint), rgba(C.dark)); }
    star(g, (A[0] + B[0] + D[0] * 1.4) / 3.4, (A[1] + B[1] + D[1] * 1.4) / 3.4 + 4, 72, 6, rgba(C.ink, 0.95), 5);
    specks(g, w, h, rand, 120, 2.2, rgba(C.cloth[1]));
    return { canvas: c, rect: [-rect[0], rect[1], -rect[2], rect[3]] };
  };

  const PLAN = {
    masts: MASTS.map((m) => [m.z, m.top]), lights: [[0, 14.5, 34.5, 14], [0, 12.4, -29.4, 16], [0, 7.4, 4, 13], [0, 3.2, 8, 9], [0, 3.2, -12, 9]],
    fires: [[19.6, 0, 14], [2.6, 4, 15], [2.6, -3, 28], [-19, 0.5, 16]],
    // [along, size] of the bowls on each rail, and [along, size] of the shields hung under it.
    bowls: [[26.8, 0.55], [13.9, 0.48], [1.4, 0.48], [-8.1, 0.48], [-19.1, 0.5], [-28.2, 0.5]],
    shields: [24.6, 22, 19.4, 16.8, 10.9, 7.1, 3.3, -0.5, -4.3, -10.7, -13, -15.3, -17.6, -21.6, -24, -26.4].map((a) => [a, 0.36])
  };
  const shieldAt = (a, s, k) => { const y = sheer(a) - 0.82, [nx, nz] = facing(a, s); return { x: s * side(a, y) + nx * 0.12, y, z: a + nz * 0.12, yaw: atan2(nx, nz), k }; };

  // ---------- near the view ----------
  const sidesOf = () => [1, -1].map((s) => {
    const g = geometry(), at = stationsOf(true), cols = at.map(([a, sh]) => { const kl = keel(clamp(a, -END, G.bow)) - 0.1, v = (y, out = 0) => { y = min(y, sh); return pushVert(g, -s * a, y, side(a, y) + out); }; return [BILGE.map((t) => v(lerp(kl, 0.3, t))), Array.from({ length: NS }, (_, j) => [v(row(a, j), LAP), v(row(a, j + 1))])]; });
    for (let i = 0; i < at.length - 1; i++) {
      if (at[i + 1][0] - at[i][0] < 1e-3) continue;
      const [A, As] = cols[i], [B, Bs] = cols[i + 1], mid = (at[i][0] + at[i + 1][0]) / 2, port = G.ports.some((p) => abs(mid - p) < PORT.w), y = (q) => g.verts[q * 3 + 1];
      for (let j = 0; j < BILGE.length - 1; j++) faceN(g, [A[j], B[j], B[j + 1], A[j + 1]], [0, -0.4, 1], WHITE, 0.05);
      for (let j = 0; j < NS; j++) {
        if (port && ROWS[j] >= PORT.y0 && ROWS[j + 1] <= PORT.y1) continue;
        const q = [As[j][0], Bs[j][0], Bs[j][1], As[j][1]]; if (y(q[3]) - y(q[0]) < 1e-3 && y(q[2]) - y(q[1]) < 1e-3) continue;
        faceN(g, q, [0, 0, 1], WHITE, 0.1); const lo = j ? [As[j - 1][1], Bs[j - 1][1]] : [A.at(-1), B.at(-1)]; faceN(g, [lo[0], lo[1], q[1], q[0]], [0, -1, 0], [90, 90, 90]);
      }
    }
    return { geometry: g, yaw: s * PI / 2, paint: "hull", back: [28, 24, 22], flip: s > 0 };
  });
  // Planks laid along her from `a0` to `a1` at the height `y`, from `c0(a)` to `c1(a)` across, `n` of them.
  const lay = (g, a0, a1, y, c0, c1, n, hex, up = 1, seed = 5) => {
    const rand = mulberry32(seed), shade = Array.from({ length: n }, () => 0.78 + 0.44 * rand()), long = max(1, round((a1 - a0) / 1.6));
    for (let i = 0; i < long; i++) { const p = lerp(a0, a1, i / long), q = lerp(a0, a1, (i + 1) / long); for (let k = 0; k < n; k++) { const at = (a, t) => lerp(c0(a), c1(a), t / n); quadN(g, [[at(p, k), y, p], [at(p, k + 1), y, p], [at(q, k + 1), y, q], [at(q, k), y, q]], [0, up, 0], tone(hex, shade[k] * (0.93 + 0.14 * rand()))); } }
  };
  const lampAt = (round_, flat, x, y, z, s) => round_.push(moved(lathe({ profile: [[0, -0.5 * s], [0.34 * s, -0.4 * s], [0.42 * s, 0.3 * s], [0.2 * s, 0.6 * s], [0, 0.75 * s]], segments: 8, color: GLOW, emissive: 1 }), x, y, z), moved(lathe({ profile: [[0.36 * s, -0.46 * s], [0.46 * s, -0.4 * s], [0.46 * s, -0.3 * s], [0.36 * s, -0.36 * s]], segments: 8, color: IRON }), x, y, z), moved(lathe({ profile: [[0, 0.6 * s], [0.3 * s, 0.56 * s], [0.06 * s, 0.95 * s], [0, s]], segments: 8, color: IRON }), x, y, z));
  const bodyOf = () => {
    const round_ = [], flat = [], rigR = [], rigF = [], fine = [], fineF = [], g = geometry(), at = stationsOf(true), GD = G.gunDeck, H = G.hatch, DECK = "#4a3b2e", zT = -G.bow + 0.25, hT = side(-END, 6);
    // Her keel, wales, and the bulwarks' inner faces under a rounded rail, closed where a deck steps.
    round_.push(cord(Array.from({ length: 33 }, (_, i) => { const a = lerp(-29.7, 30, i / 32); return [0, keel(a) - 0.1, a]; }), 0.24, TIMBER, 6));
    for (const s of [1, -1]) {
      for (const [j, r] of [[1, 0.1], [8, 0.08]]) round_.push(cord(at.filter(([a], i) => !i || a - at[i - 1][0] > 1e-3).map(([a]) => { const y = row(a, j); return [s * (side(a, y) + 0.05), y, a]; }), r, "#1a1614", 5));
      let rim = null, was = null;
      at.forEach(([a, sh], i) => {
        const fresh = i && a - at[i - 1][0] < 1e-3, x = side(a, sh), deck = a > G.fore.z0 || a === G.fore.z0 && fresh ? G.fore.top : a < G.poop.z1 || a === G.poop.z1 && !fresh ? G.poop.top : a < G.quarter.z1 || a === G.quarter.z1 && !fresh ? G.quarter.top : G.deck;
        const now = [pushVert(g, s * max(0.02, x - 0.72), deck - 0.05, a), pushVert(g, s * max(0.02, x - 0.72), sh, a)], ring = [[0.08, -0.12], [0.1, 0.1], [0, 0.19], [-0.72, 0.19], [-0.84, 0.1], [-0.84, -0.1]].map(([dx, dy]) => pushVert(g, s * max(0.03, x + dx), sh + dy, a));
        if (fresh) { const y0 = min(sh, at[i - 1][1]), y1 = max(sh, at[i - 1][1]); quadN(g, [[s * (x - 0.72), y0, a], [s * (x + 0.05), y0, a], [s * (x + 0.05), y1 + 0.19, a], [s * (x - 0.72), y1 + 0.19, a]], [0, 0, at[i - 1][1] < sh ? -1 : 1], hexToRgb(TIMBER_L)); flat.push(bevelBox({ w: 0.95, h: y1 - y0 + 0.5, d: 0.3, color: TIMBER, bevel: 0.05, offset: { x: s * (x - 0.34), y: (y0 + y1) / 2 + 0.1, z: a } })); } else if (was) { faceN(g, [was[0], now[0], now[1], was[1]], [-s, 0, 0], hexToRgb("#241e1a")); for (let q = 0; q < 5; q++) faceN(g, [rim[q], rim[q + 1], ring[q + 1], ring[q]], [[s, 0, 0], [s, 1, 0], [0, 1, 0], [-s, 1, 0], [-s, 0, 0]][q], tone(q === 2 ? "#3a3029" : TIMBER, 1)); }
        was = now; rim = ring;
      });
    }
    // Her decks, open over the hatch, and the gun deck's floor, ceiling and sides, each side open at its ports.
    const edge = (y) => (a) => inner(a, y), gd = (a) => half(a) - GD.wall, neg = (f) => (a) => -f(a), is = (v) => () => v;
    lay(g, G.fore.z0, 29.6, G.fore.top, neg(edge(8)), edge(8), 16, DECK, 1, 3); lay(g, G.quarter.z1, H.a0, G.deck, neg(edge(5)), edge(5), 18, DECK, 1, 4); lay(g, H.a1, G.fore.z0, G.deck, neg(edge(5)), edge(5), 18, DECK, 1, 4);
    for (const s of [1, -1]) lay(g, H.a0, H.a1, G.deck, is(s * H.half), (a) => s * inner(a, 5), 8, DECK, 1, 6);
    lay(g, G.poop.z1, G.quarter.z1, G.quarter.top, neg(edge(7)), edge(7), 18, DECK, 1, 7); lay(g, zT, G.poop.z1, G.poop.top, neg(edge(10)), edge(10), 16, DECK, 1, 8);
    lay(g, GD.a0, GD.a1, GD.floor, neg(gd), gd, 16, "#43362b", 1, 9);
    lay(g, GD.a0, H.a0, GD.ceil, neg(gd), gd, 8, "#2f2620", -1, 10); lay(g, H.a1, GD.a1, GD.ceil, neg(gd), gd, 8, "#2f2620", -1, 11); for (const s of [1, -1]) { lay(g, H.a0, H.a1, GD.ceil, is(s * H.half), (a) => s * gd(a), 4, "#2f2620", -1, 12); quadN(g, [[s * H.half, GD.ceil, H.a0], [s * H.half, G.deck, H.a0], [s * H.half, G.deck, H.a1], [s * H.half, GD.ceil, H.a1]], [-s, 0, 0], hexToRgb(TIMBER)); }
    for (const [z, n] of [[H.a0, 1], [H.a1, -1]]) quadN(g, [[-H.half, GD.ceil, z], [H.half, GD.ceil, z], [H.half, G.deck, z], [-H.half, G.deck, z]], [0, 0, n], hexToRgb(TIMBER));
    for (const s of [1, -1]) {
      const wall = [GD.a0, ...G.ports.flatMap((p) => [p - PORT.w, p + PORT.w]), GD.a1].filter((a) => a >= GD.a0 && a <= GD.a1).sort((p, q) => p - q);
      for (let i = 0; i < wall.length - 1; i++) { const p = wall[i], q = wall[i + 1], open = G.ports.some((m) => abs((p + q) / 2 - m) < PORT.w); for (const [y0, y1, hex] of [[GD.floor, PORT.y0, "#33291f"], [PORT.y0, PORT.y1, "#2b231c"], [PORT.y1, GD.ceil, "#33291f"]]) if (!(open && y0 === PORT.y0)) quadN(g, [[s * gd(p), y0, p], [s * gd(p), y1, p], [s * gd(q), y1, q], [s * gd(q), y0, q]], [-s, 0, 0], hexToRgb(hex)); }
      for (const p of G.ports) { const x0 = half(p) - GD.wall - 0.1, x1 = reach(p) + OUT + 0.12, x = s * (x0 + x1) / 2, w = x1 - x0, m = (PORT.y0 + PORT.y1) / 2, h = PORT.y1 - PORT.y0; for (const e of [-1, 1]) flat.push(box({ w, h: 0.18, d: 2 * PORT.w + 0.36, color: TIMBER, offset: { x, y: m + e * (h / 2 + 0.05), z: p } }), box({ w, h: h + 0.1, d: 0.18, color: TIMBER, offset: { x, y: m, z: p + e * (PORT.w + 0.05) } })); }
      // Each port's gilt frame, on her planks.
      for (const p of G.ports) { const m = (PORT.y0 + PORT.y1) / 2, h = PORT.y1 - PORT.y0; for (const e of [-1, 1]) flat.push(place(box({ w: 0.34, h: 0.1, d: 2 * PORT.w + 0.46, color: GILT }), s, p, m + e * (h / 2 + 0.18), -0.05), place(box({ w: 0.34, h: h + 0.36, d: 0.1, color: GILT, offset: { x: 0, y: 0, z: e * (PORT.w + 0.18) } }), s, p, m, -0.05)); }
      // Ribs up her sides between the guns, and the beams they carry overhead.
      for (const a of [11, 7.1, 3.3, -0.5, -4.3, -10, -15.7]) flat.push(box({ w: 0.24, h: GD.ceil - GD.floor, d: 0.3, color: TIMBER, offset: { x: s * (gd(a) - 0.08), y: (GD.floor + GD.ceil) / 2, z: a } }));
    }
    for (const a of [13.7, 11, 7.1, 3.3, -0.5, -10, -15.7]) flat.push(box({ w: 2 * gd(a), h: 0.2, d: 0.3, color: TIMBER, offset: { x: 0, y: GD.ceil - 0.08, z: a } }));
    for (const [z, n] of [[GD.a0, 1], [GD.a1, -1]]) quadN(g, [[-gd(z), GD.floor, z], [gd(z), GD.floor, z], [gd(z), GD.ceil, z], [-gd(z), GD.ceil, z]], [0, 0, n], hexToRgb("#2b231c"));
    // The hatch's stair, a tread to every hand's breadth down it between two strings.
    for (let i = 0, n = 11; i < n; i++) { const a = lerp(H.a0, H.a1, (i + 0.5) / n), y = L.hatchFloor(a); flat.push(box({ w: 2 * H.half - 0.12, h: 0.1, d: (H.a1 - H.a0) / n + 0.05, color: i & 1 ? "#4a3b2e" : "#54432f", offset: { x: 0, y: y - 0.05, z: a } })); }
    for (const s of [1, -1]) flat.push(beam(s * (H.half - 0.05), GD.floor + 0.02, H.a0 + 0.1, s * (H.half - 0.05), G.deck - 0.12, H.a1 - 0.1, 0.16, TIMBER));
    // The bulkhead under each deck's break, a door and two lit windows in it, and a stair up either side.
    for (const [z, y0, y1, n] of [[G.fore.z0, G.deck, G.fore.top, -1], [G.quarter.z1, G.deck, G.quarter.top, 1], [G.poop.z1, G.quarter.top, G.poop.top, 1]]) {
      const w = inner(z, y0 + 1), rise = 8; quadN(g, [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]], [0, 0, n], hexToRgb(TIMBER_L));
      for (let x = -w + 0.5; x < w; x += 0.62) flat.push(box({ w: 0.06, h: y1 - y0, d: 0.06, color: "#14100e", offset: { x, y: (y0 + y1) / 2, z: z + n * 0.01 } }));
      flat.push(box({ w: 2 * w, h: 0.22, d: 0.2, color: TIMBER, offset: { x: 0, y: y1 - 0.1, z: z + n * 0.06 } }), box({ w: 2 * w, h: 0.07, d: 0.22, color: PAINT, offset: { x: 0, y: y1 - 0.27, z: z + n * 0.05 } }));
      flat.push(box({ w: 1.1, h: 1.9, d: 0.1, color: TIMBER, offset: { x: 0, y: y0 + 0.95, z: z + n * 0.05 } }), box({ w: 0.9, h: 1.76, d: 0.1, color: "#5a4130", offset: { x: 0, y: y0 + 0.88, z: z + n * 0.08 } }), box({ w: 0.09, h: 0.09, d: 0.1, color: GILT, offset: { x: 0.3, y: y0 + 0.9, z: z + n * 0.15 } }));
      for (const s of [1, -1]) {
        flat.push(box({ w: 0.8, h: 0.68, d: 0.1, color: TIMBER, offset: { x: s * 1.65, y: y0 + 1.42, z: z + n * 0.05 } }), box({ w: 0.62, h: 0.5, d: 0.08, color: GLOW, emissive: 1, offset: { x: s * 1.65, y: y0 + 1.42, z: z + n * 0.09 } }), box({ w: 0.05, h: 0.5, d: 0.04, color: TIMBER, offset: { x: s * 1.65, y: y0 + 1.42, z: z + n * 0.14 } }));
        const [c0, c1] = G.stairs, m = s * (c0 + c1) / 2;
        for (let i = 0; i < rise; i++) { const y = lerp(y0, y1, (i + 0.5) / rise), a = z + n * 4 * (1 - (i + 0.5) / rise); flat.push(box({ w: c1 - c0, h: 0.1, d: 0.54, color: i & 1 ? "#54432f" : "#4a3b2e", offset: { x: m, y: y - 0.05, z: a } }), box({ w: c1 - c0 - 0.1, h: y - y0 - 0.1, d: 0.44, color: "#2a211b", offset: { x: m, y: (y + y0) / 2 - 0.05, z: a } })); }
        for (const c of [c0, c1]) { flat.push(beam(s * c, y0 + 0.12, z + n * 4.05, s * c, y1 + 0.05, z, 0.16, TIMBER), beam(s * c, y0 + 1, z + n * 4, s * c, y1 + 0.94, z + n * 0.1, 0.1, TIMBER)); flat.push(box({ w: 0.16, h: 1.15, d: 0.16, color: TIMBER, offset: { x: s * c, y: y0 + 0.55, z: z + n * 4 } })); for (let i = 1; i < 7; i++) { const t = i / 7; round_.push(moved(baluster(0.82, "#8a3a14"), s * c, lerp(y0, y1, t) + 0.1, z + n * 4 * (1 - t))); } }
      }
      // And turned balusters across the break between the two.
      for (let x = -2.25; x <= 2.26; x += 0.5) round_.push(moved(baluster(0.88, "#8a3a14"), x, y1, z - n * 0.22));
      flat.push(bevelBox({ w: G.stairs[0] * 2 + 0.2, h: 0.12, d: 0.24, color: TIMBER, bevel: 0.03, offset: { x: 0, y: y1 + 0.94, z: z - n * 0.22 } }));
    }
    // Lit windows down the cabins aft, each in its frame.
    const windowAt = (s, a, y, w = 0.7, h = 0.9) => flat.push(place(box({ w: 0.12, h: h + 0.22, d: w + 0.22, color: TIMBER }), s, a, y, 0.06), place(box({ w: 0.1, h, d: w, color: GLOW, emissive: 1 }), s, a, y, 0.1), place(box({ w: 0.1, h, d: 0.05, color: TIMBER }), s, a, y, 0.13), place(box({ w: 0.1, h: 0.05, d: w, color: TIMBER }), s, a, y, 0.13), place(box({ w: 0.12, h: 0.07, d: w + 0.4, color: GILT }), s, a, y + h / 2 + 0.15, 0.1));
    for (const s of [1, -1]) { for (const a of [-11.5, -14, -16.5, -19, -21.5, -24, -26.2]) windowAt(s, a, G.deck + 1.05 + lift(a)); for (const a of [-21.8, -24.3, -26.6]) windowAt(s, a, G.quarter.top + 1.15); }
    // Her stern: two tiers of windows across the transom between gilded mouldings, a carved arch over it, the rudder on its
    // irons, and a gallery round it behind balusters.
    for (let y = -2.6; y < 10.2; y += 0.55) { const w0 = side(-END, y) + 0.02, w1 = side(-END, y + 0.55) + 0.02; quadN(g, [[-w0, y, zT], [w0, y, zT], [w1, y + 0.55, zT], [-w1, y + 0.55, zT]], [0, 0, -1], tone("#241d1a", 0.8 + 0.4 * abs(sin(y * 7)))); }
    for (const y of [G.deck + 1.1, G.quarter.top + 1.2]) for (const x of [-1.3, 0, 1.3]) flat.push(box({ w: 0.98, h: 1.12, d: 0.08, color: TIMBER, offset: { x, y, z: zT - 0.03 } }), box({ w: 0.8, h: 0.94, d: 0.05, color: GLOW, emissive: 1, offset: { x, y, z: zT - 0.08 } }), box({ w: 0.05, h: 0.94, d: 0.04, color: TIMBER, offset: { x, y, z: zT - 0.11 } }), box({ w: 0.8, h: 0.05, d: 0.04, color: TIMBER, offset: { x, y, z: zT - 0.11 } }));
    for (const y of [G.deck + 0.3, G.poop.top - 0.1]) flat.push(box({ w: hT * 2 + 0.1, h: 0.14, d: 0.12, color: GILT, offset: { x: 0, y, z: zT - 0.04 } }));
    flat.push(bevelBox({ w: hT * 2 + 0.5, h: 0.55, d: 0.24, color: TIMBER, bevel: 0.05, offset: { x: 0, y: G.poop.top + G.rail + 0.3, z: zT + 0.02 } }), bevelBox({ w: 0.28, h: 4.2, d: 1.3, color: TIMBER, bevel: 0.05, offset: { x: 0, y: 0.4, z: zT - 0.62 } }));
    for (const y of [-0.8, 0.4, 1.6]) flat.push(box({ w: 0.36, h: 0.1, d: 0.9, color: IRON, offset: { x: 0, y, z: zT - 0.4 } }));
    {
      const round2 = (s) => [-25.2, -26.2, -27.2, -28.1, -28.9, -29.5].map((a) => { const [nx, nz] = facing(a, s); return [s * (reach(a) + OUT), a, nx, nz]; });
      const path = [...round2(1), [hT, zT, 0.5, -0.87], [-hT, zT, -0.5, -0.87], ...round2(-1).reverse()], Y = G.quarter.top, W = 0.8, rail = Y + 0.9, by = (p, d) => [p[0] + p[2] * d, p[1] + p[3] * d];
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1], ai = by(a, -0.06), bi = by(b, -0.06), ao = by(a, W), bo = by(b, W);
        quadN(g, [[ai[0], Y, ai[1]], [ao[0], Y, ao[1]], [bo[0], Y, bo[1]], [bi[0], Y, bi[1]]], [0, 1, 0], hexToRgb(DECK)); quadN(g, [[ai[0], Y - 0.2, ai[1]], [ao[0], Y - 0.2, ao[1]], [bo[0], Y - 0.2, bo[1]], [bi[0], Y - 0.2, bi[1]]], [0, -1, 0], hexToRgb(TIMBER)); quadN(g, [[ao[0], Y - 0.2, ao[1]], [bo[0], Y - 0.2, bo[1]], [bo[0], Y, bo[1]], [ao[0], Y, ao[1]]], [(a[2] + b[2]) / 2, 0, (a[3] + b[3]) / 2], hexToRgb(GILT));
        const ar = by(a, W - 0.08), br = by(b, W - 0.08), count = max(1, round(hypot(br[0] - ar[0], br[1] - ar[1]) / 0.5)); flat.push(beam(ar[0], rail, ar[1], br[0], rail, br[1], 0.12, TIMBER)); for (let k = 0; k < count; k++) { const t = (k + 0.5) / count; round_.push(moved(baluster(0.86, "#8a3a14"), lerp(ar[0], br[0], t), Y, lerp(ar[1], br[1], t))); }
      }
      for (const p of [path[0], path.at(-1)]) { const i = by(p, -0.06), o = by(p, W); quadN(g, [[i[0], Y - 0.2, i[1]], [o[0], Y - 0.2, o[1]], [o[0], Y, o[1]], [i[0], Y, i[1]]], [0, 0, 1], hexToRgb(TIMBER)); }
    }
    // Lanterns over her stern and on the gun deck; the cutwater under the dragon's neck, and a cathead over each bow.
    for (const s of [1, -1]) { flat.push(beam(s * 1.9, 10.4, -29.3, s * 1.9, 11.6, -29.6, 0.1, IRON)); lampAt(round_, flat, s * 1.9, 12.3, -29.6, 1.1); }
    for (const z of [8, -12]) { flat.push(beam(0, GD.ceil, z, 0, 3.65, z, 0.05, IRON)); lampAt(round_, flat, 0, 3.2, z, 0.6); }
    flat.push(beam(0, -0.4, G.bow + 0.1, 0, 7.4, G.bow + 0.35, 0.4, TIMBER));
    const CAT = 23.5, catY = sheer(CAT) + 0.12, catX = half(CAT);
    for (const s of [1, -1]) {
      const x = s * (catX + 1.55), z = CAT + 0.8, y = catY - 0.5; flat.push(beam(s * (catX - 0.5), catY, CAT, s * (catX + 1.6), catY + 0.2, CAT + 0.8, 0.34, TIMBER), box({ w: 0.42, h: 0.42, d: 0.42, color: GILT, offset: { x: s * (catX + 1.62), y: catY + 0.2, z: CAT + 0.81 } }));
      fine.push(cord([[x, catY + 0.1, z], [x, y, z]], 0.04, ROPE, 4)); fineF.push(beam(x, y, z, x, y - 2.4, z, 0.16, IRON), beam(x, y - 2.4, z, x, y - 1.8, z + 0.8, 0.13, IRON), beam(x, y - 2.4, z, x, y - 1.8, z - 0.8, 0.13, IRON), beam(x - 0.8, y - 0.2, z, x + 0.8, y - 0.2, z, 0.15, TIMBER));
    }
    // The fire bowls on her rails, and the great one on her main deck.
    const bowls = [], bowl = (x, y, a, k) => {
      round_.push(moved(turn([[0, 0], [0.5 * k, 0], [0.26 * k, 0.3 * k], [0.24 * k, 0.75 * k], [0.7 * k, 1.05 * k], [k, 1.5 * k], [1.06 * k, 1.5 * k], [1.06 * k, 1.66 * k], [0.9 * k, 1.66 * k], [0.7 * k, 1.35 * k], [0, 1.3 * k]], 12, IRON_D), x, y, a), moved(lathe({ profile: [[0.66 * k, 1.36 * k], [0.6 * k, 1.5 * k], [0, 1.62 * k]], segments: 9, color: "#ff8a24", emissive: 1 }), x, y, a), moved(lathe({ profile: [[0.74 * k, 1.12 * k], [0.99 * k, 1.47 * k]], segments: 12, color: "#e8641a", emissive: 0.75 }), x, y, a));
      for (let q = 0; q < 8; q++) { const an = q / 8 * TAU, c = cos(an), w = sin(an); (q & 1 ? fineF : flat).push(beam(x + c * 0.72 * k, y + 1.02 * k, a + w * 0.72 * k, x + c * 1.08 * k, y + 1.9 * k, a + w * 1.08 * k, 0.13 * k, IRON)); }
      bowls.push([x, y + 1.42 * k, a, 2.9 * k]);
    };
    for (const s of [1, -1]) for (const [a, k] of PLAN.bowls) bowl(s * (side(a, sheer(a)) - 0.32), sheer(a) + 0.18, a, k);
    bowl(0, G.deck, 6, 0.8);
    // ---- Her masts under carved bands, a nest on each lower mast's head, yards, stays, shrouds and their ratlines.
    const lines = geometry();
    for (const m of MASTS) {
      const k = m.r / 0.44, nest = m.low - 0.9, c = cos(BRACE), n = sin(BRACE), out = (x, y, z) => [x * c - z * n, y, m.z + x * n + z * c], r = 1.65 * k, h = 1.1 * k;
      rigR.push(moved(turn([[0, m.deck - 0.4], [m.r, m.deck - 0.4], [m.r * 0.8, m.low], [0, m.low]], 12, "#2c241f"), 0, 0, m.z));
      for (let y = m.deck + 1.7, i = 0; y < nest - 1.4; y += 3.3, i++) { const q = lerp(1, 0.84, (y - m.deck) / (m.low - m.deck)) * m.r; rigR.push(moved(lathe({ profile: [[q - 0.03, -0.45], [q + 0.03, -0.45], [q + 0.03, 0.45], [q - 0.03, 0.45]], segments: 12, color: i ? "#7c3414" : "#d8601c", emissive: i ? 0.05 : 0.2 }), 0, y, m.z)); for (const d of [-0.48, 0.48]) rigR.push(moved(lathe({ profile: [[q - 0.03, -0.08], [q + 0.08, -0.08], [q + 0.08, 0.08], [q - 0.03, 0.08]], segments: 12, color: IRON_D }), 0, y + d, m.z)); if (!i) for (let e = 0; e < 6; e++) { const an = e / 6 * TAU; for (const f of [0, 0.7]) fineF.push(beam(cos(an + f) * (q + 0.04), y - 0.38, m.z + sin(an + f) * (q + 0.04), cos(an + 0.7 - f) * (q + 0.04), y + 0.38, m.z + sin(an + 0.7 - f) * (q + 0.04), 0.09, IRON_D)); } }
      rigR.push(moved(turn([[m.r, -1.1 * k], [0.6 * r, -0.4 * k], [0.86 * r, 0], [0.86 * r, 0.12], [m.r, 0.12]], 14, TIMBER_L), 0, nest, m.z), moved(lathe({ profile: [[0.88 * r, 0.06], [0.97 * r, h * 0.8]], segments: 14, color: "#8a3a14", emissive: 0.12 }), 0, nest, m.z), moved(lathe({ profile: [[0.95 * r, h * 0.8], [0.84 * r, 0.12]], segments: 14, color: TIMBER }), 0, nest, m.z));
      for (const [y, q] of [[0.06, 0.9], [h * 0.45, 0.95], [h, 1.01]]) rigR.push(moved(torus(q * r, 0.07 * k, IRON, 0, 16, 5), 0, nest + y, m.z)); for (let q = 0; q < 12; q++) { const an = q / 12 * TAU, x = cos(an), z = sin(an); rigF.push(beam(x * 0.88 * r, nest, m.z + z * 0.88 * r, x * 1.01 * r, nest + h + 0.16, m.z + z * 1.01 * r, 0.09 * k, IRON_D)); }
      if (m.mid) { rigR.push(moved(turn([[0, nest], [m.r * 0.66, nest], [m.r * 0.5, m.mid], [0, m.mid]], 9, "#2c241f"), 0, 0, m.z), moved(turn([[0, m.mid - 1.2], [m.r * 0.42, m.mid - 1.2], [m.r * 0.2, m.top], [0, m.top]], 8, "#2c241f"), 0, 0, m.z)); rigF.push(beam(-1.1 * k, m.mid - 0.6, m.z, 1.1 * k, m.mid - 0.6, m.z, 0.16, IRON_D)); for (const s of [1, -1]) for (const dz of [-0.8, 0, 0.6]) fine.push(cord([[s * 0.1, m.mid - 0.8, m.z], [s * 1.6 * k, nest + h, m.z + dz * k]], 0.03, TAR)); } else rigR.push(moved(turn([[0, nest], [m.r * 0.62, nest], [m.r * 0.25, m.top], [0, m.top]], 9, "#2c241f"), 0, 0, m.z));
      rigR.push(moved(lathe({ profile: [[0, -0.2], [0.24, -0.05], [0.2, 0.15], [0.07, 0.3], [0.04, 0.7], [0, 0.8]], segments: 8, color: IRON }), 0, m.top, m.z)); for (const [y, x, ty, tz] of m.stays) rigR.push(cord([[0, y, m.z], [x / 2, (y + ty) / 2 - 0.02 * hypot(y - ty, tz - m.z), (m.z + tz) / 2], [x, ty, tz]], 0.05, TAR, 4));
      for (const s of [1, -1]) {
        const head = [s * m.r, nest - 0.6 * k, m.z], feet = [-3.4, -2.5, -1.6, -0.7, 0.2].map((dz) => [s * (reach(m.z + dz) + OUT + 0.34), sheer(m.z + dz) - 0.1, m.z + dz]), on = (f, t) => [lerp(f[0], head[0], t), lerp(f[1], head[1], t), lerp(f[2], head[2], t)], rungs = round((head[1] - feet[0][1]) * 0.86 / 0.55);
        for (const f of feet) { rigR.push(cord([head, f], 0.045, TAR, 4)); fine.push(moved(lathe({ profile: [[0, -0.2], [0.13, -0.1], [0.13, 0.1], [0, 0.2]], segments: 6, color: "#33291f" }), f[0], f[1] + 0.1, f[2])); }
        rigF.push(place(box({ w: 0.5, h: 0.12, d: 4.3, color: TIMBER }), s, m.z - 1.6, sheer(m.z - 1.6) - 0.2, 0.18)); for (let q = 1; q <= rungs; q++) { const t = 0.05 + 0.86 * q / rungs; for (let i = 0; i < 4; i++) ribbon(lines, on(feet[i], t), on(feet[i + 1], t), 0.05, hexToRgb("#2a2018")); }
      }
      const put = (e) => moved(turnedY(e, -BRACE), 0, 0, m.z);
      m.sails.forEach((S, i) => {
        const arm = S.head + 0.9, y = S.top + 0.34, q = 0.24 - 0.05 * i, at2 = 0.42; rigR.push(put(moved(turnedZ(turn([[0, -arm], [q * 0.45, -arm], [q * 0.55, -arm + 0.6], [q, -arm * 0.3], [q, arm * 0.3], [q * 0.55, arm - 0.6], [q * 0.45, arm], [0, arm]], 8, "#201b19"), PI / 2), 0, y, at2)));
        for (let e = 0; e <= S.cloths; e++) { const x = lerp(-S.head, S.head, e / S.cloths); fine.push(put(moved(turnedZ(torus(q * lerp(1, 0.6, abs(x) / arm) + 0.03, 0.045, ROPE, 0, 8, 4), PI / 2), x, y, at2))); }
        for (const f of [0, 1]) rigR.push(put(cord(Array.from({ length: 9 }, (_, e) => { hang(S, f, e / 8, V); return [...V]; }), 0.055, "#3a2a1c", 4))); rigR.push(put(cord(Array.from({ length: 15 }, (_, e) => { hang(S, e / 14, 1, V); return [...V]; }), 0.055, "#3a2a1c", 4)));
        for (const s of [1, -1]) { fine.push(cord([out(s * arm * 0.96, y, at2), [0, y + min(2.6, 0.3 * arm), m.z + 0.1]], 0.03, ROPE), cord(Array.from({ length: 6 }, (_, e) => { const t = e / 5; return out(s * (0.3 + (arm * 0.95 - 0.3) * t), y - 0.22 - 0.5 * sin(PI * t), at2 - 0.24); }), 0.026, TAR)); hang(S, s > 0 ? 1 : 0, 1, V); const clew = out(V[0], V[1], V[2]), a = m.z - 7; rigR.push(cord([clew, i ? out(s * (m.sails[i - 1].head + 0.7), m.sails[i - 1].top + 0.4, at2) : [s * (reach(a) - 0.2), sheer(a) + 0.2, a]], 0.035, ROPE)); }
      });
      if (m.sails.length) { for (const s of [1, -1]) fineF.push(box({ w: 0.16, h: 1, d: 0.16, color: TIMBER, offset: { x: s * 1.1, y: m.deck + 0.5, z: m.z + 1.3 } })); fineF.push(box({ w: 2.5, h: 0.1, d: 0.22, color: "#3a3029", offset: { x: 0, y: m.deck + 0.96, z: m.z + 1.3 } })); for (let x = -0.9; x <= 0.91; x += 0.36) fineF.push(box({ w: 0.06, h: 0.34, d: 0.06, color: ROPE, offset: { x, y: m.deck + 1, z: m.z + 1.3 } })); }
    }
    { const { tack: A, peak: B, clew: C, x } = LATEEN, ext = (t) => [x, lerp(A[1], B[1], t), lerp(A[0], B[0], t)]; rigR.push(cord([ext(-0.06), ext(0.3), ext(0.7), ext(1.05)], [0.08, 0.19, 0.17, 0.06], "#201b19", 7)); for (const at2 of [(t) => lateenAt(t, 1, V), (t) => lateenAt(1, t, V)]) rigR.push(cord(Array.from({ length: 11 }, (_, i) => { at2(i / 10); return [...V]; }), 0.05, "#3a2a1c", 4)); rigR.push(cord([[x, C[1], C[0]], [0.2, G.poop.top + G.rail, -28.4]], 0.03, ROPE), cord([ext(1.02), [0, 26.5, -15.5]], 0.03, ROPE)); for (let i = 1; i < 12; i++) { const p = ext(i / 12); fine.push(moved(torus(0.24, 0.045, ROPE, 0, 8, 4), p[0], p[1], p[2])); } }
    // ---- What only a near view has: a capstan, the bell, a binnacle, the hatch's coamings, coils and a grating.
    fine.push(moved(turn([[0, 0], [0.7, 0], [0.7, 0.12], [0.42, 0.2], [0.36, 0.75], [0.55, 0.85], [0.6, 1.05], [0.5, 1.12], [0, 1.12]], 12, "#3a3029"), 0, G.deck, 10.5)); for (let q = 0; q < 6; q++) { const an = q / 6 * TAU, c = cos(an), s = sin(an); fineF.push(beam(c * 0.5, G.deck + 0.95, 10.5 + s * 0.5, c * 1.7, G.deck + 0.95, 10.5 + s * 1.7, 0.08, TIMBER)); }
    for (const s of [1, -1]) fineF.push(box({ w: 0.14, h: 1.3, d: 0.14, color: TIMBER, offset: { x: s * 0.38, y: G.fore.top + 0.65, z: 16.3 } })); fineF.push(bevelBox({ w: 1.1, h: 0.16, d: 0.22, color: TIMBER, bevel: 0.03, offset: { x: 0, y: G.fore.top + 1.36, z: 16.3 } })); fine.push(moved(lathe({ profile: [[0, 0], [0.24, 0], [0.21, 0.1], [0.12, 0.3], [0.06, 0.38], [0, 0.4]], segments: 10, color: GILT }), 0, G.fore.top + 0.86, 16.3));
    fineF.push(bevelBox({ w: 0.5, h: 0.9, d: 0.4, color: TIMBER_L, bevel: 0.04, offset: { x: 0, y: G.quarter.top + 0.45, z: G.helm + 1.4 } }), box({ w: 0.2, h: 0.14, d: 0.2, color: GLOW, emissive: 1, offset: { x: 0, y: G.quarter.top + 0.97, z: G.helm + 1.4 } }));
    for (const s of [1, -1]) fineF.push(box({ w: 0.18, h: 0.24, d: H.a1 - H.a0, color: TIMBER, offset: { x: s * (H.half + 0.1), y: G.deck + 0.11, z: (H.a0 + H.a1) / 2 } })); fineF.push(box({ w: H.half * 2 + 0.36, h: 0.24, d: 0.18, color: TIMBER, offset: { x: 0, y: G.deck + 0.11, z: H.a0 - 0.1 } }));
    for (const [x, y, z] of [[4.4, G.deck, 8.6], [-4.4, G.deck, 0.6], [3.6, G.fore.top, 21.4], [-4.2, G.quarter.top, -17.6], [1.4, G.poop.top, -24.6]]) fine.push(moved(torus(0.42, 0.09, ROPE, 0, 14, 5), x, y + 0.09, z), moved(torus(0.34, 0.09, ROPE, 0, 14, 5), x, y + 0.24, z));
    flat.push(g); rigF.push(lines);
    const shields = [1, -1].flatMap((s) => PLAN.shields.map(([a, k]) => ({ geometry: SHIELD(), ...shieldAt(a, s, k), paint: "shield", back: [22, 20, 21] })));
    return { parts: [{ geometry: shaded(round_, flat), yaw: 0 }, ...shields, { geometry: shaded(rigR, rigF), yaw: 0 }, { geometry: noShadow(shaded(fine, fineF)), yaw: 0 }], bowls };
  };
  // Her ports' lids, propped open over her guns, and shut over any port not `armed`.
  const lidded = new Map();
  const lids = (armed = G.ports) => {
    const key = armed.join(); if (lidded.has(key)) return lidded.get(key);
    const list = [];
    for (const s of [1, -1]) for (const p of G.ports) if (!armed.includes(p)) {
      const m = (PORT.y0 + PORT.y1) / 2, h = PORT.y1 - PORT.y0 + 0.08;
      list.push(place(bevelBox({ w: 0.12, h, d: 2 * PORT.w + 0.08, color: TIMBER_L, bevel: 0.02 }), s, p, m, 0.02));
      for (const z of [-0.45, 0.45]) list.push(place(box({ w: 0.08, h: h * 0.8, d: 0.12, color: IRON, offset: { x: 0, y: 0, z } }), s, p, m, 0.1));
    }
    for (const s of [1, -1]) for (const p of armed) { const on = (e) => moved(turnedY(turnedX(e, -0.26), s * PI / 2), s * (half(p) + 0.68), PORT.y1 + 0.24, p); list.push(on(bevelBox({ w: 1.42, h: 0.09, d: 0.98, color: TIMBER_L, bevel: 0.02 }))); for (const x of [-0.45, 0.45]) list.push(on(box({ w: 0.12, h: 0.14, d: 1, color: IRON, offset: { x, y: 0, z: 0 } }))); for (const y of [-0.06, 0.06]) list.push(on(box({ w: 0.5, h: 0.03, d: 0.5, color: PAINT, offset: { x: 0, y, z: 0 } }))); }
    lidded.set(key, noShadow(BL.models.merge(...list))); return lidded.get(key);
  };

  // ---------- from off ----------
  const sidesFar = () => [1, -1].map((s) => {
    const g = geometry(), at = stationsOf(false), cols = at.map(([a, sh]) => { const kl = keel(clamp(a, -END, G.bow)); return [kl, lerp(kl, 0.3, 0.3), 0.3, 2.2, 4.4, sh].map((y) => pushVert(g, -s * a, y, side(a, y))); });
    for (let i = 0; i < at.length - 1; i++) if (at[i + 1][0] - at[i][0] > 1e-3) for (let j = 0; j < 5; j++) faceN(g, [cols[i][j], cols[i + 1][j], cols[i + 1][j + 1], cols[i][j + 1]], [0, 0, 1], WHITE, 0.09);
    return { geometry: noShadow(g), yaw: s * PI / 2, paint: "hull", back: [28, 24, 22], flip: s > 0 };
  });
  const bodyFar = () => {
    const round_ = [], flat = [], g = geometry(), at = stationsOf(false), wood = hexToRgb("#4a3b2e"), cap = hexToRgb("#332a24"), wall = hexToRgb("#241e1a"), string = hexToRgb(TAR), zT = -G.bow + 0.25, hT = side(-END, 6);
    for (let i = 0; i < at.length - 1; i++) {
      const [a, sa] = at[i], [b, sb] = at[i + 1], wa = side(a, sa), wb = side(b, sb), m = (a + b) / 2, y = m > G.fore.z0 ? G.fore.top : m < G.poop.z1 ? G.poop.top : m < G.quarter.z1 ? G.quarter.top : G.deck;
      if (b - a < 1e-3) { for (const s of [1, -1]) quadN(g, [[s * (wa - 0.7), min(sa, sb), a], [s * wa, min(sa, sb), a], [s * wa, max(sa, sb) + 0.18, a], [s * (wa - 0.7), max(sa, sb) + 0.18, a]], [0, 0, sa < sb ? -1 : 1], cap); continue; }
      quadN(g, [[-wa + 0.6, y, a], [wa - 0.6, y, a], [wb - 0.6, y, b], [-wb + 0.6, y, b]], [0, 1, 0], wood);
      for (const s of [1, -1]) { quadN(g, [[s * (wa + 0.08), sa + 0.18, a], [s * max(0, wa - 0.8), sa + 0.18, a], [s * max(0, wb - 0.8), sb + 0.18, b], [s * (wb + 0.08), sb + 0.18, b]], [0, 1, 0], cap); quadN(g, [[s * (wa + 0.08), sa - 0.12, a], [s * (wa + 0.08), sa + 0.18, a], [s * (wb + 0.08), sb + 0.18, b], [s * (wb + 0.08), sb - 0.12, b]], [s, 0, 0], wall); quadN(g, [[s * max(0, wa - 0.75), y, a], [s * max(0, wa - 0.75), sa + 0.18, a], [s * max(0, wb - 0.75), sb + 0.18, b], [s * max(0, wb - 0.75), y, b]], [-s, 0, 0], wall); }
    }
    for (const [z, y0, y1, n] of [[G.fore.z0, G.deck, G.fore.top, -1], [G.quarter.z1, G.deck, G.quarter.top, 1], [G.poop.z1, G.quarter.top, G.poop.top, 1]]) { const w = inner(z, y0 + 1); quadN(g, [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]], [0, 0, n], hexToRgb(TIMBER_L)); for (const s of [1, -1]) { quadN(g, [[s * 1.3, y0 + 1.15, z + n * 0.03], [s * 2, y0 + 1.15, z + n * 0.03], [s * 2, y0 + 1.7, z + n * 0.03], [s * 1.3, y0 + 1.7, z + n * 0.03]], [0, 0, n], hexToRgb(GLOW), 1); const [c0, c1] = G.stairs; quadN(g, [[s * c0, y0, z + n * 4], [s * c1, y0, z + n * 4], [s * c1, y1, z], [s * c0, y1, z]], [0, 1, n * 0.5], hexToRgb("#54432f")); } }
    quadN(g, [[-side(-END, -2), -2.6, zT], [side(-END, -2), -2.6, zT], [hT, 2.5, zT], [-hT, 2.5, zT]], [0, 0, -1], hexToRgb("#241d1a")); quadN(g, [[-hT, 2.5, zT], [hT, 2.5, zT], [hT, 10.4, zT], [-hT, 10.4, zT]], [0, 0, -1], hexToRgb("#241d1a"));
    for (const y of [G.deck + 1.1, G.quarter.top + 1.2]) flat.push(box({ w: 3.4, h: 0.9, d: 0.06, color: GLOW, emissive: 1, offset: { x: 0, y, z: zT - 0.04 } })); flat.push(box({ w: 2 * hT + 1.5, h: 0.25, d: 1, color: "#6b3215", offset: { x: 0, y: G.quarter.top, z: zT - 0.4 } }), box({ w: 0.3, h: 4, d: 1.2, color: TIMBER, offset: { x: 0, y: 0.4, z: zT - 0.6 } }));
    const tub = (x, y, a, k) => round_.push(moved(turn([[0.3 * k, 0], [0.24 * k, 0.75 * k], [1.06 * k, 1.6 * k]], 6, IRON_D), x, y, a), moved(lathe({ profile: [[0.95 * k, 1.5 * k], [0, 1.75 * k]], segments: 6, color: "#ff8a24", emissive: 1 }), x, y, a)); tub(0, G.deck, 6, 0.8);
    for (const s of [1, -1]) {
      for (const [a, k] of PLAN.bowls) tub(s * (side(a, sheer(a)) - 0.32), sheer(a) + 0.18, a, k);
      for (const [a, k] of PLAN.shields) { const q = shieldAt(a, s, k), c = cos(q.yaw), n = sin(q.yaw), ring = (r, e) => { const an = (e + 0.5) / 8 * TAU, x = cos(an) * r * k; return [q.x + x * c + n * 0.1, q.y + sin(an) * r * k, q.z - x * n + c * 0.1]; }; for (let e = 0; e < 8; e++) quadN(g, [ring(1.7, e), ring(1.7, e + 1), ring(2.27, e + 1), ring(2.27, e)], [n, 0, c], e & 1 ? [112, 50, 18] : [84, 40, 17]); for (let e = 0; e < 8; e += 2) quadN(g, [ring(0, 0), ring(1.7, e), ring(1.7, e + 1), ring(1.7, e + 2)], [n, 0, c], [92, 44, 20]); }
      for (const [y, list] of [[G.deck + 1.05, [-11.5, -14, -16.5, -19, -21.5, -24, -26.2]], [G.quarter.top + 1.15, [-21.8, -24.3, -26.6]]]) for (const a of list) flat.push(place(box({ w: 0.1, h: 0.8, d: 0.6, color: GLOW, emissive: 1 }), s, a, y + (y < 6 ? lift(a) : 0), 0.05));
      round_.push(moved(lathe({ profile: [[0, -0.5], [0.42, 0.2], [0, 0.8]], segments: 5, color: GLOW, emissive: 1 }), s * 1.9, 12.3, -29.6));
    }
    for (const m of MASTS) {
      const nest = m.low - 0.9, k = m.r / 0.44, c = cos(BRACE), n = sin(BRACE); round_.push(moved(turn([[m.r, m.deck - 0.4], [m.r * 0.72, nest], [m.r * 0.22, m.top]], 5, "#2c241f"), 0, 0, m.z), moved(turn([[m.r, -1.1 * k], [1.45 * k, 0], [1.65 * k, 1.1 * k], [1.3 * k, 1.1 * k], [0, 0.2]], 8, "#40221a"), 0, nest, m.z));
      for (const S of m.sails) { const arm = S.head + 0.9, y = S.top + 0.34; flat.push(beam(-arm * c - 0.42 * n, y, m.z - arm * n + 0.42 * c, arm * c - 0.42 * n, y, m.z + arm * n + 0.42 * c, 0.34, "#201b19")); }
      for (const s of [1, -1]) for (const e of [0.2, -1.6, -3.4]) ribbon(g, [s * m.r, nest - 0.5, m.z], [s * (reach(m.z + e) + OUT + 0.3), sheer(m.z + e), m.z + e], 0.12, string); for (const [y, x, ty, tz] of m.stays) if (!x) ribbon(g, [0, y, m.z], [x, ty, tz], 0.1, string);
    }
    { const { tack: A, peak: B, x } = LATEEN; flat.push(beam(x, A[1] - 0.6, A[0] + 0.8, x, B[1] + 0.6, B[0] - 0.7, 0.3, "#201b19")); }
    return shaded(round_, [g, ...flat]);
  };

  // ---------- all of her ----------
  const lateenOf = (nf, nv) => { const g = geometry(); for (const b of [0, 1]) { const grid = Array.from({ length: nf + 1 }, (_, p) => Array.from({ length: nv + 1 }, (_, q) => { lateenAt(p / nf, q / nv, V); return pushVert(g, -V[2], V[1], V[0] - b * 0.05); })); for (let p = 0; p < nf; p++) for (let q = 0; q < nv; q++) faceN(g, [grid[p][q], grid[p][q + 1], grid[p + 1][q + 1], grid[p + 1][q]], [0, 0, b ? -1 : 1], WHITE, 0.2); } g.smooth = true; return { geometry: noShadow(g), yaw: PI / 2, cloth: SAILS.length, back: [60, 30, 20] }; };
  const base = cachedSteps(function* (slice = null) {
    const { dragon } = yield* LS.kit.base.steps(slice), looks = { sheets: { own: paintHull() }, cloths: new Map(), lists: new Map() }; yield* pause(slice);
    const hung = (near) => [...SAILS.map(({ m, S }, i) => ({ ...sailOf(S, near ? S.cloths * 2 : 8, near ? 10 : 5, i), yaw: -BRACE, z: m.z })), lateenOf(near ? 14 : 7, near ? 7 : 3)];
    // The longships' dragon at half its size on her stem, and a lesser one looking back over her stern.
    const STEM = { x: 0, y: 2.7, z: 5.1, yaw: 0, k: 0.5 }, STERN = { x: 0, y: 6.5, z: -15, yaw: PI, k: 0.28 }, stood = (list, at) => list.map((p) => ({ ...p, ...at, yaw: p.yaw + at.yaw }));
    const B = bodyOf(); yield* pause(slice);
    const near = [...sidesOf(), ...B.parts, ...hung(true), ...stood(dragon.near, STEM), ...stood(dragon.mid, STERN)]; yield* pause(slice);
    return { near, far: [...farOf(bodyFar(), dragon.tiny, STEM, STERN), ...sidesFar(), ...hung(false)], bowls: B.bowls, looks };
  });
  const clothOf = (looks) => (i, which) => { const key = `${i} ${which}`; if (!looks.cloths.has(key)) looks.cloths.set(key, i < SAILS.length ? paintSail(SAILS[i].S, SAILS[i].S.px * ((which === "own" || which === "bitcoin") && SAILS[i].S.own ? 2 : 1), 40 + i * 13, which) : paintLateen(which)); return looks.cloths.get(key); };
  const listed = LS.kit.listed;
  const parts = (which = "own", near = true) => {
    const S = base(), ships = LS.kit.base().looks, { tint } = SIDES[which];
    return listed(S.looks, `${which} ${near}`, () => { const sheet = { ...LS.kit.sheetOf(ships, tint), hull: S.looks.sheets[tint] ||= remap(S.looks.sheets.own, TINTS[tint].paint) }; return S[near ? "near" : "far"].map((p) => LS.kit.dress(ships, p, which, sheet, clothOf(S.looks))); });
  };
  const steps = function* (slice = null) { yield* base.steps(slice); lids(); for (const which of ["own", "raider", "red", "bitcoin"]) { parts(which, true); yield* pause(slice); parts(which, false); yield* pause(slice); } };
  const flat = (which = "own") => { const { looks } = base(); return listed(looks, `${which} flat`, () => LS.kit.flatly(looks, parts(which, false), parts(which, true), which)); };
  /** Where her guns stand (scene-keep.js `shipGunNodes`), each its carriage's foot on the gun deck [x, y, z], side, size. */
  const gunsAt = (armed = G.ports) => [1, -1].flatMap((s) => armed.map((p) => [s * (half(p) - 1.5 - 0.25 * G.gun), G.gunDeck.floor, p, s, G.gun]));
  /** Her sails for the wind on them, as keep-longship.js's; her lateen last. */
  const sails = () => [...SAILS.map(({ m, S }) => ({ yaw: -BRACE, z: m.z, half: S.half, at: (f, v, out) => LS.kit.hang(S, f, v, out) })),
    { yaw: PI / 2, z: 0, half: 8, at: (f, v, out) => { lateenAt(f, v, out); const x = out[0]; out[0] = -out[2]; out[2] = x; return out; } }];
  BL.keepGalleon = { sails, parts, flat, steps, PLAN, bowls: () => base().bowls, gunsAt, lids, MOUTH: { y: LS.MOUTH.y * 0.5 + 2.7, z: LS.MOUTH.z * 0.5 + 5.1 } };
})();
