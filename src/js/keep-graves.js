// The sea floor round Cold Storj's great cave (keep-storj-cave.js `sea`): grey silt, black rock and broken ice, and in it the
// graves of money by decree. One great stone stands to the left of each window, turned to whoever reads it from the window's numeral in
// the floor, the oldest at I and on to XII, and beside the last an open grave whose stone (`WAITING`) has no second date.
// Smaller stones without names go off into the dark behind them.
//
// `sites` are the great stones' places (`x`, `z`, half `wide` and their `top`), for the sharks to keep clear of; `stand(parent, lite)` builds it all once and stands it under `parent`, the hall's own frame. It lights itself, for no lamp
// is out there, and fades into the water's blue the further off it lies. Nothing of it moves. All of it but the great
// stones lies lower than the money sharks swim, and they keep to the right of those (`windows` `least`, keep-shark.js).
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, { createNode, addChild } = BL.scene, { sin, cos, abs, min, max, hypot, atan2, PI, TAU, lerp, ramp, noise, hash } = BL.keepSculpt;
  const C = BL.keepHallsLayout.STORJ_CAVE, H = C.hall, Y0 = -C.entry.drop, { windows } = BL.keepStorjCave;
  // What is cut in each: its name, whose it was, its years and its line.
  const STONES = [
    ["Jiaozi", "Song China", "1024 – c. 1105", "The first state paper money"],
    ["Chao", "Yuan China", "1260 – 1368", "It fell with its empire"],
    ["Great Ming Note", "Ming China", "1375 – c. 1450", "No silver behind it"],
    ["John Law's Notes", "France", "1716 – 1720", "The first great paper bubble"],
    ["Continental", "America", "1775 – 1781", "Not worth a Continental"],
    ["Assignat", "France", "1789 – 1796", "Its presses were broken in public"],
    ["Confederate Dollar", "America", "1861 – 1865", "Lost with the war"],
    ["Papiermark", "Germany", "1914 – 1923", "4.2 trillion to the dollar"],
    ["Pengő", "Hungary", "1927 – 1946", "Prices doubled every 15 hours"],
    ["Gold Yuan", "China", "1948 – 1949", "Dead within a year"],
    ["Yugoslav Dinar", "Yugoslavia", "1918 – 2003", "500 billion on one note"],
    ["Zimbabwe Dollar", "Zimbabwe", "1980 – 2009", "100 trillion on one note"]
  ], WAITING = ["US Dollar", "America", "1971 –", ""];
  // A stone's half breadth, height and half depth; how far out from its pane and along it (`-` the viewer's left) it stands.
  const W = 1.45, TALL = 4.7, D = 0.24, OUT = 4.6, ALONG = -4.8, LAST = { along: -6.3, wait: -2.5, out: 6 }, READ = 3.5;

  // ---------- the lie of the floor ----------
  // Its height `off` metres outside the hall's oval, and its colour there.
  const depth = (x, z) => { const k = hypot(x / H.a, z / H.b) || 1; return hypot(x, z) * (1 - 1 / k); };
  const bed = (x, z) => { const o = depth(x, z); return Y0 - 0.9 - 1.7 * ramp(3, 15, o) + (noise(x * 0.16 + 5, 2, z * 0.16) - 0.5) * lerp(0.35, 1.5, ramp(5, 22, o)) + 0.12 * sin(x * 0.9 + 3 * noise(x * 0.2, 7, z * 0.2) + z * 0.5); };
  const DEEP = [7, 30, 62], sunk = (c, k, o) => { const t = ramp(4, 44, o) * 0.94; return [0, 1, 2].map((i) => Math.round(min(255, lerp(c[i] * k, DEEP[i], t)))); };
  const vert = (g, p) => M.pushVert(g, p[0], p[1], p[2]);
  // A face as it stands, its light the water's from over it and the hall's from the side it looks to.
  const lit = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = hypot(nx, ny, nz) || 1, x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3, r = hypot(x, z) || 1; return 0.56 + 0.34 * max(0, ny / l) + 0.3 * max(0, -(nx * x + nz * z) / l / r); };
  const EM = 0.8;
  const quad = (g, P, c, o) => { const k = lit(P[0], P[1], P[2]); M.face(g, P.map((p) => vert(g, p)), sunk(c, k, o), { emissive: EM }); };

  const silt = (g, lite) => {
    const n = lite ? 60 : 150, rows = lite ? [0, 5, 14, 30, 54] : [0, 2, 4, 6, 8.5, 11.5, 15, 19, 24, 30, 38, 54];
    const at = (i, j) => { const a = i / n * TAU, x = (H.a + rows[j]) * cos(a), z = (H.b + rows[j]) * sin(a); return [x, bed(x, z), z]; };
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
      const p = at(i, j), t = noise(p[0] * 0.5, 1, p[2] * 0.5);
      quad(g, [p, at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].reverse(), [lerp(66, 104, t), lerp(76, 114, t), lerp(88, 124, t)], rows[j]);
    }
  };
  // A lump of black rock, `r` across, half sunk; and a splinter of ice `long`, leaning.
  const rock = (g, x, z, r, seed) => {
    const y = bed(x, z), o = depth(x, z), at = (i, j) => { const a = i / 7 * TAU, b = j / 4 * PI / 2, s = r * (0.7 + 0.6 * hash(i % 7, j === 4 ? 0 : j, seed)); return [x + cos(a) * cos(b) * s * 1.2, y - 0.15 + sin(b) * s * 0.8, z + sin(a) * cos(b) * s]; };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) quad(g, j === 3 ? [at(i, j), at(0, 4), at(i + 1, j)] : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], [52, 56, 66], o);
  };
  const shard = (g, x, z, long, r, turn, lean, tint = 1) => {
    const y = bed(x, z) - 0.2, o = depth(x, z), dx = cos(turn) * lean, dz = sin(turn) * lean, at = (i, t, k) => { const a = i / 5 * TAU + turn; return [x + dx * long * t + cos(a) * r * k, y + long * t, z + dz * long * t + sin(a) * r * k]; }, tip = [x + dx * long, y + long, z + dz * long];
    for (let i = 0; i < 5; i++) { const c = i % 2 ? [92 * tint, 158 * tint, 196 * tint] : [58 * tint, 116 * tint, 164 * tint]; quad(g, [at(i, 0, 1), at(i, 0.72, 0.8), at(i + 1, 0.72, 0.8), at(i + 1, 0, 1)], c, o); quad(g, [at(i, 0.72, 0.8), tip, at(i + 1, 0.72, 0.8)], [150 * tint, 206 * tint, 226 * tint], o); }
  };
  // What a coral leaves: a few bare white branches.
  const bones = (g, x, z, size, rand) => {
    const o = depth(x, z);
    const grow = (p, a, dir, l, n) => {
      const q = [p[0] + sin(a) * cos(dir) * l, p[1] + cos(a) * l, p[2] + sin(a) * sin(dir) * l], r = 0.022 + 0.028 * n, s = [0, 1, 2].map((i) => { const t = i / 3 * TAU; return [cos(t) * r, sin(t) * r]; });
      for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; quad(g, [[p[0] + s[i][0], p[1], p[2] + s[i][1]], [q[0] + s[i][0] * 0.7, q[1], q[2] + s[i][1] * 0.7], [q[0] + s[j][0] * 0.7, q[1], q[2] + s[j][1] * 0.7], [p[0] + s[j][0], p[1], p[2] + s[j][1]]], [168, 170, 164], o); }
      if (n) for (const w of [-1, 1]) grow(q, a * 0.6 + w * (0.3 + 0.35 * rand()), dir + (rand() - 0.5) * 1.4, l * (0.62 + 0.2 * rand()), n - 1);
    };
    for (let i = 0; i < 3; i++) grow([x, bed(x, z) - 0.05, z], 0.25 + 0.3 * rand(), i / 3 * TAU + rand(), size * 0.36, 3);
  };

  // ---------- a stone ----------
  // Its outline from its foot's right side up and round to its left, by shape: round, pointed, shouldered under a cross, broken.
  const outline = (shape) => {
    const p = [[W, 0]], top = TALL - W;
    if (shape === 0) for (let i = 0; i <= 14; i++) { const a = i / 14 * PI; p.push([cos(a) * W, top + sin(a) * W * 0.92]); }
    else if (shape === 1) { const R = 2 * W; for (let i = 0; i <= 7; i++) { const a = i / 7 * PI / 3; p.push([R * cos(a) - W, top - 0.75 + R * sin(a) * 0.86]); } for (let i = 6; i >= 0; i--) { const a = i / 7 * PI / 3; p.push([W - R * cos(a), top - 0.75 + R * sin(a) * 0.86]); } }
    else if (shape === 2) for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; p.push([cos(a) * W, top + 0.15 + sin(a) * 0.55]); }
    else p.push([W, top + 0.55], [W * 0.62, top + 0.82], [W * 0.4, top + 0.78], [W * 0.05, top + 1.16], [-W * 0.3, top + 1.12], [-W * 0.58, top + 1.4], [-W * 0.86, top + 1.3], [-W, top + 1.02]);
    p.push([-W, 0]); return p;
  };
  const SHAPES = [0, 1, 2, 3].map(outline), IN = 0.07;
  const inset = (P) => P.map(([x, y]) => [x * (1 - IN / W), y ? y - IN * ramp(1.5, TALL, y) : 0]);
  const GREY = [56, 61, 70];
  // Its sides, back and worn edge, about the middle of its foot, its face toward +z; and its cross.
  const block = (g, shape, put, k, o) => {
    const P = SHAPES[shape], F = inset(P), n = P.length, tone = (i) => { const t = 0.72 + 0.5 * hash(i, shape, 9); return GREY.map((v) => v * t); };
    for (let i = 0; i + 1 < n; i++) {
      const a = P[i], b = P[i + 1], q = (p, z) => put(p[0] * k, p[1] * k, z * k);
      quad(g, [q(F[i], D), q(a, D - IN), q(b, D - IN), q(F[i + 1], D)], tone(i).map((v) => v * 1.25), o);
      quad(g, [q(a, D - IN), q(a, -D), q(b, -D), q(b, D - IN)], tone(i + 40), o);
    }
    if (shape === 2) for (const [x, y, w, h] of [[0, TALL - 0.35, 0.15, 0.85], [0, TALL - 0.12, 0.45, 0.15]]) {
      const q = (u, v, z) => put((x + u * w) * k, (y + v * h) * k, z * k * 0.6), S = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
      quad(g, S.map(([u, v]) => q(u, v, D)), GREY.map((v) => v * 1.1), o);
      for (let i = 0; i < 4; i++) { const a = S[i], b = S[(i + 1) % 4]; quad(g, [q(...a, D), q(...a, -D), q(...b, -D), q(...b, D)], GREY, o); }
    }
  };

  // ---------- the lettering ----------
  // Every great stone's face, a cell each of one sheet: weathered stone, its words cut in it with pale silt in the cuts.
  const CELL = { w: 384, h: 624, cols: 5, rows: 3 }, FACE = { x: -W, y: 0, w: 2 * W, h: 2 * W * CELL.h / CELL.w };
  const sheet = M.cached(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d"), rand = BL.math.mulberry32(1971); c.width = CELL.w * CELL.cols; c.height = CELL.h * CELL.rows;
    g.fillStyle = "#2f343c"; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 2600; i++) { const x = rand() * c.width, y = rand() * c.height, r = 3 + rand() * 34, q = g.createRadialGradient(x, y, 0, x, y, r), t = rand() < 0.55 ? "28,32,40" : "84,94,104"; q.addColorStop(0, `rgba(${t},${0.05 + 0.15 * rand()})`); q.addColorStop(1, `rgba(${t},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 90; i++) { let x = rand() * c.width, y = rand() * c.height; g.strokeStyle = `rgba(20,24,32,${0.2 + 0.35 * rand()})`; g.lineWidth = 0.8 + rand() * 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += (rand() - 0.5) * 26, y += (rand() - 0.2) * 20); g.stroke(); }
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const title = `"${BL.keepFont.family}", Georgia, serif`, plain = `"${BL.keepTextFont.family}", Georgia, serif`;
    const cut = (text, x, y, px, face, ink) => { g.font = `400 ${px}px ${face}`; g.fillStyle = "rgba(10,13,20,.9)"; g.fillText(text, x - 1.5, y - 2.5); g.fillStyle = ink; g.fillText(text, x, y); };
    const lines = (text, px, face, wide) => { g.font = `400 ${px}px ${face}`; const out = []; for (const word of text.split(" ")) { const last = out[out.length - 1]; if (last && g.measureText(`${last} ${word}`).width < wide) out[out.length - 1] = `${last} ${word}`; else out.push(word); } return out; };
    [...STONES, WAITING].forEach(([name, land, years, line], i) => {
      const x = (i % CELL.cols + 0.5) * CELL.w, y0 = Math.floor(i / CELL.cols) * CELL.h, wide = CELL.w * 0.84;
      let px = name.split(" ").length > 2 ? 56 : 66; for (const word of name.split(" ")) { g.font = `400 ${px}px ${title}`; px = min(px, px * wide / g.measureText(word).width); }
      const names = lines(name, px, title, wide); let y = y0 + [0, 208, 176, 150][names.length];
      for (const t of names) { cut(t, x, y, px, title, "#eef4f6"); y += px * 1.02; }
      cut(land, x, y - px * 0.28 + 6, 29, plain, "#b9c6cd");
      g.fillStyle = "rgba(214,228,234,.6)"; g.fillRect(x - 74, y + 0, 148, 2.5);
      cut(years, x, y + 52, 43, plain, "#eef4f6");
      lines(line, 31, plain, wide).forEach((t, k) => line && cut(t, x, y + 108 + k * 37, 31, plain, "#d3dfe4"));
    });
    return c;
  });
  const front = (i, shape) => {
    const g = M.geometry(), F = inset(SHAPES[shape]), mid = M.pushVert(g, 0, TALL * 0.45, D), ids = F.map(([x, y]) => M.pushVert(g, x, y, D)), col = i % CELL.cols, row = Math.floor(i / CELL.cols);
    for (let k = 0; k < ids.length; k++) M.face(g, [mid, ids[k], ids[(k + 1) % ids.length]], [255, 255, 255], { emissive: 0.8 });
    g.imageSurface = { canvas: sheet(), rect: [FACE.x - col * FACE.w, FACE.y - (CELL.rows - 1 - row) * FACE.h, FACE.w * CELL.cols, FACE.h * CELL.rows], smooth: true, mips: true, sharedAtlas: true, version: 1, background: [38, 43, 51] };
    g.castShadow = false; g.fogPierce = 0.96;
    return g;
  };

  // Where the great stones stand: each one's place, its turn toward its reader, its lean and its shape.
  const sites = windows.map((w, i) => ({ w, i, along: i === 11 ? LAST.along : ALONG, out: OUT + (i % 3) * 0.35, shape: [0, 1, 3, 2][i % 4], roll: (hash(i, 4, 2) - 0.5) * 0.13, wide: W }));
  sites.push({ w: windows[11], i: 12, along: LAST.wait, out: LAST.out, shape: 0, roll: 0, wide: W });
  for (const s of sites) {
    s.x = s.w.x - s.w.nz * s.along + s.w.nx * s.out; s.z = s.w.z + s.w.nx * s.along + s.w.nz * s.out;
    s.top = bed(s.x, s.z) - 0.25 + TALL + (s.shape === 2 ? 0.5 : 0);
    s.turn = atan2(s.w.x - s.w.nx * READ - s.x, s.w.z - s.w.nz * READ - s.z);
  }

  const stand = (parent, lite) => {
    const rand = BL.math.mulberry32(5150), g = M.geometry(), free = (x, z, r) => !(x < 0 && abs(z) < 13) && sites.every((s) => hypot(s.x - x, s.z - z) > r);
    silt(g, lite);
    for (const s of sites) {
      const y = bed(s.x, s.z) - 0.25, c = cos(s.turn), q = sin(s.turn), cr = cos(s.roll), sr = sin(s.roll), put = (x, v, z) => { const X = x * cr - v * sr, Y = x * sr + v * cr; return [s.x + X * c + z * q, y + Y, s.z - X * q + z * c]; };
      block(g, s.shape, put, 1, 0);
      const node = createNode({ geometry: front(s.i, s.shape), position: { x: s.x, y, z: s.z }, rotation: { x: 0, y: s.turn, z: s.roll }, sightHidden: true });
      addChild(parent, node);
      // Rock and ice heaped at its foot, but for the open grave's.
      if (s.i !== 12) for (let i = 0; i < 7; i++) { const a = rand() * TAU, r = 1.3 + rand() * 0.8, x = s.x + cos(a) * r, z = s.z + sin(a) * r; if (i % 3) rock(g, x, z, 0.3 + rand() * 0.35, s.i * 9 + i); else shard(g, x, z, 0.8 + rand() * 0.9, 0.13 + rand() * 0.1, a, 0.35); }
      if (s.i !== 12) continue;
      // The open grave before the last: a black pit, its edge of turned silt, the heap beside it and the spade stood in that.
      const F = (x, z, up) => { const X = s.x + x * c + z * q, Z = s.z - x * q + z * c; return [X, bed(X, Z) + up, Z]; };
      M.face(g, [F(-0.8, 0.7, 0.16), F(-0.8, 3.1, 0.16), F(0.8, 3.1, 0.16), F(0.8, 0.7, 0.16)].map((p) => vert(g, p)), [3, 5, 9], { emissive: 1 });
      for (let i = 0; i < 18; i++) { const t = i / 18 * TAU, p = F(cos(t) * 1.02, 1.9 + sin(t) * 1.42, 0); rock(g, p[0], p[2], 0.26 + 0.12 * rand(), 300 + i); }
      for (let i = 0; i < 9; i++) { const p = F(1.95 + (rand() - 0.5) * 0.8, 1.2 + rand() * 1.6, 0); rock(g, p[0], p[2], 0.5 + rand() * 0.55, 330 + i); }
      const h = F(1.95, 1.9, 0.3), top = [h[0] + 0.2, h[1] + 2, h[2]], beam = (a, b, r, tint) => { for (let i = 0; i < 4; i++) { const u = i / 4 * TAU, v = (i + 1) / 4 * TAU, e = (p, t) => [p[0] + cos(t) * r, p[1], p[2] + sin(t) * r]; quad(g, [e(a, u), e(b, u), e(b, v), e(a, v)], tint, 0); } };
      beam(h, top, 0.05, [120, 92, 62]); beam([top[0] - 0.02, top[1] - 0.06, top[2]], [top[0] + 0.02, top[1] + 0.06, top[2]], 0.24, [104, 80, 54]);
    }
    // The rest of the floor. `lane` out from the hall what stands is kept low, for the sharks ram the glass over it.
    const strew = (n, from, to, r, one) => { for (let i = 0, k = 0; k < n && i < n * 6; i++) { const a = rand() * TAU, o = lerp(from, to, rand()), x = (H.a + o) * cos(a), z = (H.b + o) * sin(a); if (!free(x, z, r)) continue; one(x, z, k++, o); } };
    strew(lite ? 40 : 110, 3, 40, 2.2, (x, z, k, o) => rock(g, x, z, 0.4 + rand() * lerp(0.5, 2, ramp(8, 25, o)), 500 + k));
    strew(lite ? 20 : 64, 4, 38, 2.4, (x, z, k, o) => { const n = 1 + (rand() * 3 | 0), t = rand() * TAU; for (let i = 0; i < n; i++) shard(g, x + cos(t + i * 2) * 0.35, z + sin(t + i * 2) * 0.35, (0.7 + rand() * lerp(0.9, 2, ramp(8, 25, o))) * (i ? 0.6 : 1), 0.16 + rand() * 0.2, t + i * 2.1, 0.2 + 0.4 * rand(), 0.8); });
    if (!lite) strew(16, 3.5, 13, 2.6, (x, z) => bones(g, x, z, 1.1 + rand() * 0.9, rand));
    // The ones without names, turned to the hall more or less, none upright.
    strew(lite ? 24 : 72, 11, 40, 3, (x, z, k, o) => {
      const s = 0.42 + rand() * 0.24, t = atan2(-x, -z) + (rand() - 0.5) * 0.9, lean = (rand() - 0.5) * 0.5, y = bed(x, z) - 0.3, c = cos(t), q = sin(t), cr = cos(lean), sr = sin(lean), put = (u, v, w) => { const X = u * cr - v * sr, Y = u * sr + v * cr; return [x + X * c + w * q, y + Y, z - X * q + w * c]; }, shape = k % 4;
      block(g, shape, put, s, o);
      const F = inset(SHAPES[shape]).map(([u, v]) => put(u * s, v * s, D * s)); quad(g, [F[0], ...F.slice(1)], GREY.map((v) => v * 0.9), o);
    });
    g.castShadow = false; g.fogPierce = 0.96;
    addChild(parent, createNode({ geometry: BL.pokerMarble.staticMesh(g), sightHidden: true }));
  };
  BL.keepGraves = { stand, sites, STONES, WAITING };
})();
