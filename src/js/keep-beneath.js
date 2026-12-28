// Cold Storj - Beneath, drawn from keep-beneath-layout.js: the shaft through the cracked ice, the pool cavern, the
// tunnel, the stone halls, the bridge over the abyss with black rock and ice far under it (`under`, its light painted in) and the ice village, with the Frost Warden's round black arena, roofed in ice, behind its last gate. Dark rock broken by veins
// of lit ice, ice hung from the crown and standing up from the floors, and snow lying over old flagstones and fallen
// masonry. All in the caves' own frame (the layout's), stood by scene-keep-halls.js.
//
// `parts(lite)` is `{ shaft, areas, bars }`, built once a renderer kind by `steps(lite)` a slice at a time: `shaft` what is
// seen from both caves, `areas` one a stretch, `[{ x0, x1, parts: [geometry] }]`,
// `bars` the last gate's, which lift, and `hallBars` the hallway's behind the arena. `numeral(n)` is what a die in the bridge's path shows on
// its top. `bowl()` is a fire's bowl, its flame's
// foot `BOWL_FIRE` up; `water(lite)` the two pools' sheets; `coldDust` the crystals of ice floating up out of the hole, `dieDust` the
// same off the ice dice, here and in the yard, and `risingDust` off somebody who moves; `ARENA_TORCHES` where the arena's stand.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, L = BL.keepBeneathLayout, KM = BL.keepModels, { sin, cos, abs, PI, max, min, floor, ceil, hypot, sqrt, atan2 } = Math, TAU = 2 * PI;
  const { Y, HOLE, POOL, HALL, BRIDGE, VILLAGE, P } = L;
  const { geometry, pushVert, face, box, bevelBox, lathe, merge, moved, turnedY, beam, cached } = M;
  const rgb = BL.math.hexToRgb, noise = BL.keepLayout.noise, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  const ROCK = ["#141a24", "#1a212d", "#10151e", "#202836"].map(rgb), ICE = ["#143761", "#1c4979", "#276196", "#387fb3", "#56a2ca", "#8bd6ec"].map(rgb);
  // The ice in the walls, darker and greyer than what hangs from them.
  const VEIN = ["#152c43", "#1c3e58", "#28546f", "#3a6c86"].map(rgb);
  const STONE = ["#39424e", "#434d5a", "#303844", "#4b5663"], SNOW = rgb("#b4cadb"), FLAG = ["#39434f", "#434e5b", "#303945", "#4a5562"].map(rgb), MORTAR = rgb("#161b23"), IRON = "#23272e";

  // A face of points in either winding, turned to look toward (tx, ty, tz).
  const toward = (g, ids, color, emissive, tx, ty, tz) => {
    const v = g.verts, a = ids[0] * 3, b = ids[1] * 3, c = ids[2] * 3;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    face(g, (uy * wz - uz * wy) * tx + (uz * wx - ux * wz) * ty + (ux * wy - uy * wx) * tz >= 0 ? ids : ids.reverse(), color, { emissive });
  };
  // A quad as two triangles, since a rough wall's four corners lie in no one plane.
  const quad = (g, a, b, c, d, color, emissive, tx, ty, tz) => { toward(g, [a, b, c], color, emissive, tx, ty, tz); toward(g, [a, c, d], color, emissive, tx, ty, tz); };
  // Ice's glacier frost, as the cave over it wears (poker-ice.js `material`).
  const frost = (g, lite) => { BL.pokerIce.material(g, lite); if (g.imageSurface) { g.frostSkin = 0.62; g.frostLayers = [-37, 1 / 17, 0.55]; } g.castShadow = false; return BL.pokerMarble.staticMesh(g); };
  const dull = (g) => { g.castShadow = false; return BL.pokerMarble.staticMesh(g); };

  // A blade of ice from (x, y, z): `r` across its foot and `h` tall (down when negative), leaning, its tip broken.
  const spike = (g, x, y, z, r, h, rand, lite, rock = false) => {
    const n = lite ? 4 : 6, turn = rand() * TAU, lx = (rand() - 0.5) * abs(h) * 0.16, lz = (rand() - 0.5) * abs(h) * 0.16, rows = [];
    for (const [t, w] of lite ? [[0, 1]] : [[0, 1], [0.35, 0.8], [0.72, 0.44]]) {
      const row = [];
      for (let i = 0; i < n; i++) { const a = turn + i / n * TAU, k = r * w * (0.82 + 0.3 * rand()); row.push(pushVert(g, x + lx * t + cos(a) * k, y + h * (t + (t ? 0.05 * (rand() - 0.5) : 0)), z + lz * t + sin(a) * k)); }
      rows.push(row);
    }
    const tip = pushVert(g, x + lx, y + h, z + lz), glow = rock ? 0.04 : 0.24, tones = rock ? [...ROCK, ...ROCK] : ICE;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, a = turn + (i + 0.5) / n * TAU, tone = 2 + floor(rand() * 3);
      for (let j = 0; j + 1 < rows.length; j++) quad(g, rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i], tones[min(5, tone + j)], glow, cos(a), 0, sin(a));
      toward(g, [rows[rows.length - 1][i], rows[rows.length - 1][k], tip], tones[5], glow, cos(a), 0, sin(a));
    }
  };
  // A stand of ice: the tall one and its smaller ones leaning about its foot.
  const crystal = (g, x, y, z, r, h, rand, lite) => {
    spike(g, x, y - 0.2, z, r, h, rand, lite);
    for (let i = 0, n = lite ? 2 : 5; i < n; i++) { const a = (i + rand() * 0.6) / n * TAU, d = r * (0.9 + rand() * 0.6); spike(g, x + cos(a) * d, y - 0.2, z + sin(a) * d, r * (0.3 + rand() * 0.25), h * (0.2 + rand() * 0.38), rand, lite); }
  };
  // How much a place on the walls is ice rather than rock, 0 to 1.
  const icy = (x, y, z) => noise(x * 0.13 + z * 0.05 + 7, y * 0.17 + z * 0.13 + 31) * 0.7 + noise(x * 0.4 + 3, y * 0.12 + z * 0.4 + 11) * 0.3;
  // A wall's face, each of its two triangles turned from dark rock to lit ice as far as its own middle is icy, so a vein
  // of ice has no edge but the one its facets give it.
  const skin = (at, a, b, c, d, rand, tx, ty, tz, more = 0) => {
    const src = at.v, g = at.rock, ids = [a, b, c, d].map((i) => pushVert(g, src[i][0], src[i][1], src[i][2]));
    for (const [p, q, t] of rand() < 0.5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) {
      const P0 = src[[a, b, c, d][p]], P1 = src[[a, b, c, d][q]], P2 = src[[a, b, c, d][t]];
      const k = ease((icy((P0[0] + P1[0] + P2[0]) / 3, (P0[1] + P1[1] + P2[1]) / 3, (P0[2] + P1[2] + P2[2]) / 3) + more - 0.47 + (rand() - 0.5) * 0.09) * 5);
      toward(g, [ids[p], ids[q], ids[t]], tint(mix(ROCK[floor(rand() * 4)], VEIN[min(3, floor(k * 2.6 + rand() * 0.9))], k), 0.86 + rand() * 0.28), 0.05 + 0.19 * k, tx, ty, tz);
    }
  };

  // One pane of a roof of broken ice, between four of its corners, `h` up it, turned to face down and (`tx`, `tz`).
  const pane = (g, a, b, c, d, x, h, z, rand, tx, tz) => { const tone = min(3, max(0, floor(icy(x, h, z) * 4.6 - 0.7 + rand() * 1.4))); quad(g, a, b, c, d, ICE[tone], 0.1 + 0.05 * tone, tx, -1, tz); };
  // Cold Storj's great cave's vault (keep-storj-cave.js `hall`), roofed as the arena is: over the points `ring` round its
  // wall's top at `y`, up `rise` to its crown over the middle, in panes with their joints out of true but never down into
  // the air, and hung all over with shards, none lower than `clear`.
  const iceVault = (lite, ring, y, rise, clear) => {
    const g = geometry(), rand = BL.math.mulberry32(8623), rows = lite ? 6 : 13, n = ring.length, crag = [], P0 = [0, 0];
    const along = (u, s) => { const i = floor(u), t = u - i, a = ring[(i + n) % n], b = ring[(i + 1 + n) % n]; P0[0] = (a[0] + (b[0] - a[0]) * t) * s; P0[1] = (a[1] + (b[1] - a[1]) * t) * s; };
    for (let k = 0; k <= rows; k++) {
      const row = [], e = k / rows * PI / 2;
      for (let i = 0; i < n; i++) { along(i + (k && k < rows ? (rand() - 0.5) * 0.7 : 0), cos(e)); row.push(pushVert(g, P0[0], y + rise * sin(e) + (k ? rand() * 0.9 * min(1, hypot(P0[0], P0[1]) / 9) : 0), P0[1])); }
      crag.push(row);
    }
    for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      along(i + 0.5, cos((k + 0.5) / rows * PI / 2));
      const d = hypot(P0[0], P0[1]) || 1;
      pane(g, crag[k][i], crag[k][j], crag[k + 1][j], crag[k + 1][i], P0[0], y + k, P0[1], rand, -P0[0] / d * 0.6, -P0[1] / d * 0.6);
    }
    // `s` out from the middle, 1 at the wall: the roof is as high there as a dome's.
    const hang = (u, s, dx, dz, h) => { along(u, s); const top = y + rise * sqrt(1 - s * s); h = min(h, top - clear); if (h > 0.3) spike(g, P0[0] + dx, top + 0.5, P0[1] + dz, h * (0.075 + rand() * 0.05) + 0.1, -h - 0.5, rand, lite); };
    for (let i = 0, m = lite ? 60 : 180; i < m; i++) {
      const u = rand() * n, s = 0.95 * sqrt(rand()), h = 1.6 + rand() * rand() * 9;
      hang(u, s, 0, 0, h);
      for (let j = 0, m = lite ? 1 : 3; j < m; j++) { const b = rand() * TAU, o = 0.35 + rand() * 0.9; hang(u, s, cos(b) * o, sin(b) * o, h * (0.2 + rand() * 0.4)); }
    }
    return frost(g, lite);
  };

  // ---------- the floors ----------
  // How deep snow lies over a floor, 0 to 1.
  const snowAt = (x, z) => ease((noise(x * 0.21 + 50, z * 0.21 + 17) * 0.65 + noise(x * 0.8, z * 0.8 + 9) * 0.35 - 0.43) * 4);
  // The ground's colour there, between the flags: earth and mortar, or the snow blown over them.
  const drift = (x, z) => mix(MORTAR, SNOW, 0.1 + snowAt(x, z) * 0.55);
  // Flagstones over x0..x1 by z0..z1 where `inside`, each lying at the layout's own floor, dusted with snow.
  const flags = (x0, x1, z0, z1, space, seed, inside, y) => {
    const g = KM.paved(inside, x0, x1, z0, z1, space, seed, 0.03), v = g.verts;
    for (const f of g.faces) {
      let x = 0, z = 0;
      for (const i of f.i) { x += v[i * 3]; z += v[i * 3 + 2]; }
      x /= f.i.length; z /= f.i.length;
      f.color = mix(FLAG[floor(BL.keepLayout.hash2(floor(x * 1.3), floor(z * 1.3)) * 3.99)], SNOW, 0.06 + snowAt(x, z) * 0.62);
    }
    return moved(g, 0, y, 0);
  };
  // A tread: a dressed block `h` deep, its top at y, snow along its back.
  const tread = (out, x0, x1, z0, z1, y, h, rand) => {
    const w = x1 - x0, d = z1 - z0;
    out.push(bevelBox({ w: w - 0.02, h, d: d - 0.02, color: STONE[floor(rand() * 4)], bevel: 0.035, offset: { x: (x0 + x1) / 2, y: y - h / 2, z: (z0 + z1) / 2 } }));
  };
  // A flight between (x0, x1) rising from y0 to y1 toward -z (`dir` -1) or +z (1), its foot at z0.
  const flight = (out, x0, x1, z0, y0, y1, run, dir, rand) => {
    const n = Math.round((y1 - y0) / L.RISE);
    for (let i = 0; i < n; i++) {
      const y = y0 + (i + 1) * L.RISE, a = z0 + dir * i * run, b = a + dir * run;
      for (let x = x0; x < x1 - 0.1;) { const w = min(x1 - x, 1.2 + rand() * 1.1), e = x1 - x - w < 0.7 ? x1 : x + w; tread(out, x, e, min(a, b), max(a, b), y, y - y0 + 0.2, rand); x = e; }
    }
  };
  // A broken wall of coursed blocks from (x0, z0) to (x1, z1), `h` tall at its best, its head fallen in places and snowed on.
  const brokenWall = (out, x0, z0, x1, z1, y, h, thick, rand) => {
    const len = hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, turn = Math.atan2(-uz, ux), H = 0.36, rows = max(1, Math.round(h / H));
    const put = (g, along, yy) => out.push(moved(turnedY(g, turn), x0 + ux * along, yy, z0 + uz * along));
    const top = (s) => rows * (0.55 + 0.6 * noise(s * 0.7 + x0 * 3, z0 + 5));
    for (let j = 0; j < rows; j++) for (let s = (j & 1 ? -0.3 : 0); s < len - 0.05;) {
      const w = 0.55 + rand() * 0.55, a = max(0, s), b = min(len, s + w), m = (a + b) / 2;
      s += w;
      if (b - a < 0.12 || j > 0 && j + 0.5 > top(m)) continue;
      put(bevelBox({ w: b - a - 0.02, h: H - 0.02, d: thick - rand() * 0.1, color: STONE[floor(rand() * 4)], bevel: 0.045 }), m, y + (j + 0.5) * H);
      if (j + 1.5 > top(m) || j === rows - 1) put(bevelBox({ w: b - a - 0.05, h: 0.08, d: thick - 0.12, color: "#a9c0d2", bevel: 0.03 }), m, y + (j + 1) * H + 0.02);
    }
  };
  // Fallen stones about a place.
  const rubble = (out, x, z, y, n, spread, rand) => { for (let i = 0; i < n; i++) { const s = 0.18 + rand() * 0.4; out.push(moved(turnedY(bevelBox({ w: s * 1.4, h: s, d: s, color: STONE[floor(rand() * 4)], bevel: 0.05 }), rand() * TAU), x + (rand() - 0.5) * spread, y + s / 2 - 0.05, z + (rand() - 0.5) * spread)); } };

  // ---------- the gates ----------
  // A gateway standing out from its wall, its face looking +z from the wall's at z 0: a pointed arch of dressed stone
  // over two jambs, iron bars across it frozen shut, and the way beyond lit blue behind them; or `G.open`, with neither
  // bars nor light. The last gate (`FAR_GATE`) has no light either, and its bars are a part of their own (`bars`) that
  // lifts up into the stone built over its arch. `stone`, `glow` and `bars`.
  const HOUSE = { z: 1.3, top: 12 };
  const housing = (G, rand) => {
    const g = geometry(), w = G.half + 0.9, y = G.spring, h = HOUSE.top - y, cols = 14, rows = 24, cw = 2 * w / cols, ch = h / rows, R = G.half * 2, BLK = { lap: 0.03, depth: 0.4, chamfer: 0.06, bulge: 0.03, back: 0.05 }, SIZES = [[2, 1], [3, 1], [2, 2], [1, 1]];
    KM.blockFace(g, rand, [-w, y, HOUSE.z], [1, 0, 0], [0, 1, 0], [0, 0, 1], cols, rows, cw, ch, SIZES, BLK, (i, j) => hypot(abs((i + 0.5) * cw - w) + G.half, (j + 0.5) * ch) > R + 0.25, STONE);
    KM.blockFace(g, rand, [w, y, HOUSE.z], [0, 0, -1], [0, 1, 0], [1, 0, 0], 3, rows, HOUSE.z / 3, ch, SIZES, BLK, null, STONE);
    KM.blockFace(g, rand, [-w, y, 0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], 3, rows, HOUSE.z / 3, ch, SIZES, BLK, null, STONE);
    return g;
  };
  const gate = (G, rand) => {
    const { half, spring } = G, R = half * 2, D = L.GATE_DEPTH, out = [], glow = geometry(), apex = R * sin(PI / 3), under = (x) => spring + Math.sqrt(max(0, R * R - (abs(x) + half) ** 2));
    for (const s of [-1, 1]) {
      for (let y = 0, i = 0; y < spring - 0.05; i++) { const h = min(spring - y, 0.55), w = 0.75 + (i & 1) * 0.18; out.push(bevelBox({ w, h: h - 0.02, d: D + (i & 1) * 0.1, color: STONE[floor(rand() * 4)], bevel: 0.06, offset: { x: s * (half + w / 2), y: y + h / 2, z: D / 2 } })); y += h; }
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) / n * PI / 3, r = R + 0.36, x = s * (r * cos(a) - half), y = spring + r * sin(a);
        out.push(moved(M.turnedZ(bevelBox({ w: 0.74, h: R * PI / 3 / n + 0.07, d: D + (i & 1) * 0.12, color: STONE[floor(rand() * 4)], bevel: 0.06 }), s * a), x, y, D / 2));
      }
    }
    out.push(bevelBox({ w: 0.7, h: 0.95, d: D + 0.3, color: STONE[3], bevel: 0.08, offset: { x: 0, y: spring + apex + 0.35, z: D / 2 } }));
    // The bars, and two rails.
    const lifts = G === L.FAR_GATE, iron = lifts ? [] : out, bars = G.open ? 0 : max(5, Math.round(half * 2 / 0.36));
    for (let i = 0; i < bars; i++) { const x = -half + (i + 0.5) * half * 2 / bars; iron.push(beam(x, 0, D * 0.62, x, under(x), D * 0.62, 0.075, IRON)); }
    if (!G.open) for (const y of [0.45, spring * 0.62, spring]) iron.push(box({ w: half * 2, h: 0.1, d: 0.07, color: IRON, offset: { x: 0, y, z: D * 0.62 } }));
    if (!G.open) iron.push(moved(M.turnedX(lathe({ profile: [[0, 0], [0.3, 0], [0.34, 0.05], [0.18, 0.1], [0, 0.1]], segments: 10, color: "#39404a" }), PI / 2), 0, spring * 0.62, D * 0.62 + 0.02));
    // Beyond: a wall of light, brightest low in its middle, fading up into the arch.
    const cols = 10, rows = 8;
    let last = null;
    if (!G.open && !lifts) for (let j = 0; j <= rows; j++) {
      const row = [];
      for (let i = 0; i <= cols; i++) { const x = -half + i / cols * half * 2; row.push(pushVert(glow, x, under(x) * j / rows, 0.12)); }
      if (last) for (let i = 0; i < cols; i++) { const x = abs((i + 0.5) / cols * 2 - 1), y = (j - 0.5) / rows, k = (1 - x * x * 0.7) * (1 - y * 0.75); quad(glow, last[i], last[i + 1], row[i + 1], row[i], mix(rgb("#08182c"), rgb("#4fb4ee"), k), 0.25 + 0.55 * k, 0, 0, 1); }
      last = row;
    }
    const place = (g) => moved(turnedY(g, G.turn), G.x, G.y, G.z);
    if (lifts) out.push(housing(G, rand));
    return { stone: place(merge(...out)), glow: place(glow), bars: lifts ? place(merge(...iron)) : null, ice: (g, lite) => {
      // Ice run down over its head and jambs.
      const c = cos(G.turn), s = sin(G.turn);
      for (let i = 0, n = lite ? 5 : 15; i < n; i++) {
        const x = (i / (n - 1) * 2 - 1) * (half + 0.9), front = D + 0.08 + rand() * 0.15, y = abs(x) > half ? spring + 0.4 + rand() * 1.6 : under(x) + 0.75, h = abs(x) > half ? 1.6 + rand() * 1.7 : 0.4 + rand() * 0.7;
        spike(g, G.x + x * c + front * s, G.y + y, G.z - x * s + front * c, 0.1 + rand() * 0.14, -h, rand, lite);
      }
    } };
  };

  // ---------- the shaft ----------
  // How far from the hole's middle its cracks run.
  const CRACKED = 19;
  const shaft = (lite) => {
    // Its edge's every corner is one of these points, so none is cut off.
    const g = geometry(), rand = BL.math.mulberry32(8111), n = HOLE.n * (lite ? 1 : 2), rows = [[Y.up, 0], [Y.up - 0.5, 0.12], [Y.up - 1.3, -0.05], [L.ROOF, 0.5]];
    let last = null;
    for (const [y, out] of rows) {
      const row = [];
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = L.holeR(a) + out + (y === Y.up || y === L.ROOF ? 0 : 0.12 * sin(i % n * 2.3 + y)); row.push(pushVert(g, HOLE.x + cos(a) * k, y, sin(a) * k)); }
      if (last) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; quad(g, last[i], last[i + 1], row[i + 1], row[i], ICE[2 + floor(rand() * 3)], 0.5, -cos(a), 0, -sin(a)); }
      last = row;
    }
    // Slabs of the floor heaved up round its lip.
    for (let i = 0, m = lite ? 16 : 40; i < m; i++) {
      const a = (i + rand() * 0.5) / m * TAU, w = 0.7 + rand() * 1.3, r = L.holeR(a) + 0.4 + rand() * 0.5, slab = bevelBox({ w, h: 0.22 + rand() * 0.16, d: w * 0.8, color: "#56a2ca", bevel: 0.05, emissive: 0.4 });
      const p = moved(turnedY(M.turnedZ(slab, 0.18 + rand() * 0.3), -a + (rand() - 0.5) * 0.6), HOLE.x + cos(a) * r, Y.up + 0.08, sin(a) * r);
      for (const f of p.faces) f.color = ICE[3 + floor(rand() * 2)];
      const base = g.verts.length / 3; g.verts.push(...p.verts); for (const f of p.faces) g.faces.push({ ...f, i: f.i.map((k) => k + base) });
    }
    // Teeth of ice hanging in the hole from the lip's underside.
    for (let i = 0, m = lite ? 6 : 20; i < m; i++) { const a = (i + rand()) / m * TAU, r = L.holeR(a) + 0.3; spike(g, HOLE.x + cos(a) * r, L.ROOF + 0.3, sin(a) * r, 0.12 + rand() * 0.16, -(0.9 + rand() * 2.2), rand, lite); }
    // Cracks run out over the ice from its corners, forking as they thin, and lit from below; none as far as the tunnel.
    const crack = geometry();
    const run = (x, z, a, w, steps) => {
      for (let j = 0; j < steps; j++) {
        const len = 1 + rand() * 1.5, b = a + (rand() - 0.5) * 1.2, X = x + cos(b) * len, Z = z + sin(b) * len, e = j === steps - 1 ? 0.02 : w * 0.76, nx = -sin(b), nz = cos(b), r = hypot(X - HOLE.x, Z);
        if (r > CRACKED || L.openAt(X, Z)) break;
        quad(crack, pushVert(crack, x + nx * w / 2, Y.up + 0.03, z + nz * w / 2), pushVert(crack, x - nx * w / 2, Y.up + 0.03, z - nz * w / 2), pushVert(crack, X - nx * e / 2, Y.up + 0.03, Z - nz * e / 2), pushVert(crack, X + nx * e / 2, Y.up + 0.03, Z + nz * e / 2), ICE[w > 0.16 ? 5 : 4], 0.75, 0, 1, 0);
        if (steps > 3 && rand() < 0.45) run(X, Z, b + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.5), e * 0.7, 2 + floor(rand() * 2));
        x = X; z = Z; w = e; a = a * 0.75 + b * 0.25;
      }
    };
    for (let i = 0, m = 24; i < m; i++) { const a = (i + rand() * 0.6) / m * TAU, r = L.holeR(a) - 0.05; run(HOLE.x + cos(a) * r, sin(a) * r, a, 0.24 + rand() * 0.2, 5 + floor(rand() * 5)); }
    return [frost(g, lite), dull(crack)];
  };

  // ---------- the cold dust ----------
  // Crystals of ice such as float in the Ember Den's air over its glass (poker-ice.js `fleck`, poker-basement.js
  // `airCurrent`), here drifting slowly up from the pool, out through the hole and wide of it over the ice cave's floor,
  // each turning and glinting: `count` of them, up `DUST.y0` to `DUST.y1`, a rise in `slow` s or up to twice as quick.
  // `parent` stands at (`ox`, `oz`) of the land; the returned `update(camera, t)` allocates nothing.
  const DUST = { y0: Y.water, y1: Y.up + 13, slow: 64, count: 460, lite: 90, far: 62 };
  // `glints` is what is common to every such cloud, under `parent`: `D` how many (`count`, `lite` on canvas), how long one
  // is on its way (`slow`), how far off they are seen (`far`) and how big (`big` times). `place(seed, k, rise, a, t, out)`
  // puts one, its five throws of the die from `seed[k]`, `rise` of the way up and `a` its own turning, at `out`'s x, y and z
  // in the land's frame, or answers false.
  const DOT = { x: 0, y: 0, z: 0 };
  const glints = (parent, lite, D, place, grain = BL.pokerIce.fleck(true, lite)) => {
    const rand = BL.math.mulberry32(911), count = lite ? D.lite : D.count, big = D.big || 1, far = D.far || D.near, seed = new Float32Array(count * 5), data = new Float32Array(count * 20), view = new Float32Array(16), up = { x: 0, y: 1, z: 0 };
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    const node = BL.scene.createNode({ geometry: grain, instanceData: data, instanceCount: count, drawInstanceCount: 0, instanceVersion: 0, fixedInstanceCapacity: true, sightHidden: true });
    BL.scene.addChild(parent, node);
    return (camera, t, on = true) => {
      if (!on) { if (node.drawInstanceCount) { node.drawInstanceCount = 0; node.instanceVersion++; } return; }
      const eye = camera.position;
      BL.math.mat4.lookAt(view, eye, camera.target, camera.up || up);
      let used = 0;
      for (let i = 0; i < count; i++) {
        const k = i * 5, p = TAU * seed[k], a = p + t * (0.52 + seed[k + 1] * 0.72), u = seed[k + 3] + t / D.slow * (1 + seed[k + 1]), rise = u - floor(u);
        if (!place(seed, k, rise, a, t, DOT)) continue;
        const { x, y, z } = DOT, dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = sqrt(dx * dx + dy * dy + dz * dz);
        const fade = min(1, (d - 0.9) * 0.8, (far - d) * 0.08, rise * 14, (1 - rise) * 6);
        if (fade <= 0) continue;
        const flash = 0.5 + 0.5 * cos(2.38 * a + p), size = big * (0.22 + 0.36 * seed[k + 1] ** 3) * (0.84 + 0.35 * flash), c = size * cos(a * 0.52), s = size * sin(a * 0.52), o = 20 * used++;
        for (let j = 0; j < 3; j++) { const R = view[4 * j], U = view[4 * j + 1]; data[o + j] = c * R + s * U; data[o + j + 4] = c * U - s * R; data[o + j + 8] = view[4 * j + 2]; }
        data[o + 12] = x; data[o + 13] = y + 0.16 * sin(a * 1.31); data[o + 14] = z; data[o + 15] = data[o + 16] = 1; data[o + 18] = -1 - fade * (0.49 + 0.51 * flash);
      }
      node.drawInstanceCount = used; node.instanceVersion++;
    };
  };
  const coldDust = (parent, lite, ox, oz) => glints(parent, lite, DUST, (seed, k, rise, a, t, out) => {
    const y = DUST.y0 + (DUST.y1 - DUST.y0) * rise;
    // Kept within the hole on its way through, and wider the higher it is over it.
    const over = y - Y.up, wide = over > 0 ? HOLE.r - 2 + over * 0.75 : HOLE.r - 2, r = sqrt(seed[k + 2]) * wide, turn = TAU * seed[k + 4] + t * 0.03;
    out.x = ox + HOLE.x + cos(turn) * r + 0.7 * sin(a); out.y = y; out.z = oz + HOLE.z + sin(turn) * r + 0.65 * cos(0.73 * a);
    return true;
  });
  /** The same dust rising off ice dice: from each of `spots` that is `on` (`x`, `y`, `z` in `parent`'s frame, which stands at
   *  (`ox`, `oz`), and `r`, how far about that it starts), shared out among them, up `D.up` m and spreading a little; in orange where `warm`. */
  const dieDust = (parent, lite, spots, D, ox = 0, oz = 0, warm = false) => glints(parent, lite, D, (seed, k, rise, a, t, out) => {
    const S = spots[k / 5 % spots.length];
    if (!S.on) return false;
    const wide = S.r * (1 + rise * 0.5), drift = min(0.5, S.r * 0.3);
    out.x = ox + S.x + (seed[k + 2] * 2 - 1) * wide + drift * sin(a); out.y = S.y + D.up * rise * (0.55 + 0.45 * seed[k + 4]); out.z = oz + S.z + (seed[k + 4] * 2 - 1) * wide + drift * cos(0.73 * a);
    return true;
  }, warm ? grainOf(lite ? 3 : 2) : undefined);

  // The same crystal for all the `risingDust` and the warm `dieDust`, by renderer: 0 and 1 in the ice's blue, 2 and 3 in orange, its red and blue
  // changed about and its green taken down between them.
  const grainOf = M.variants((i) => {
    const g = BL.pokerIce.fleck(true, !!(i & 1)), warm = (c, o) => { const r = c[o], b = c[o + 2]; if (b > r) { c[o] = b; c[o + 1] -= (b - r) * 0.3; c[o + 2] = r; } return c; };
    if (i < 2) return g;
    if (i & 1) { for (const f of g.faces) f.color = warm([...f.color], 0); return g; }
    const map = g.imageSurface.fallback(), c = map.getContext("2d"), px = c.getImageData(0, 0, map.width, map.height);
    for (let o = 0; o < px.data.length; o += 4) warm(px.data, o);
    c.putImageData(px, 0, 0);
    return g;
  });
  /** The dice's dust rising off somebody who moves, blue or `warm`: `at`, where it rises from now (`r` about it, while `on`), is
   *  the caller's to set, and each crystal goes up from where that was as it set out, so it is left behind them. */
  const risingDust = (parent, lite, D, warm = false) => {
    const n = lite ? D.lite : D.count, from = new Float32Array(n * 3), was = new Float32Array(n).fill(2), up = new Uint8Array(n), at = { x: 0, y: 0, z: 0, r: 1, on: false };
    const update = glints(parent, lite, D, (seed, k, rise, a, t, out) => {
      const i = k / 5, o = i * 3;
      if (rise < was[i]) { up[i] = at.on ? 1 : 0; from[o] = at.x; from[o + 1] = at.y; from[o + 2] = at.z; }
      was[i] = rise;
      if (!up[i]) return false;
      const turn = TAU * seed[k + 4], r = at.r * sqrt(seed[k + 2]) * (1 + rise * 0.35), drift = min(0.3, at.r * 0.4);
      out.x = from[o] + cos(turn) * r + drift * rise * sin(a); out.y = from[o + 1] + D.up * rise * (0.55 + 0.45 * seed[k + 1]); out.z = from[o + 2] + sin(turn) * r + drift * rise * cos(0.73 * a);
      return true;
    }, grainOf((warm ? 2 : 0) + (lite ? 1 : 0)));
    return { at, update };
  };

  // ---------- the pool cavern ----------
  const pool = function* (lite, pause) {
    const rand = BL.math.mulberry32(8237), at = { v: [], rock: geometry(), ice: geometry() }, stone = [], X = POOL.x, seg = HOLE.n * (lite ? 1 : 3), rows = lite ? 7 : 24, top = L.ROOF;
    const v = (x, y, z) => at.v.push([x, y, z]) - 1;
    // Its wall, open to the tunnel over the doorway's arch.
    L.passage(L.X0 + 0.4);
    const arch = P.half - 0.1, doorTop = (z) => abs(z) < arch ? Y.base + L.crownAt(z / arch) - 0.15 : Y.bed;
    let last = null;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, c = cos(a), s = sin(a), z = s * POOL.r, foot = c > 0 ? doorTop(z) : Y.bed, row = [];
      for (let j = 0; j <= rows; j++) { const t = j / rows, r = POOL.r + (j === 0 || j === rows ? 0 : 0.1 + noise(c * 9 + 3, s * 9 + t * 9) * 0.7); row.push(v(X + c * r, foot + (top - foot) * t, s * r)); }
      if (last) { const m = (i - 0.5) / seg * TAU; for (let j = 0; j < rows; j++) skin(at, last[j], row[j], row[j + 1], last[j + 1], rand, -cos(m), 0, -sin(m), 0.05); }
      last = row;
    }
    yield* pause();
    // Its roof, open at the hole.
    const roof = geometry(), RR = [0, 0.18, 0.38, 0.6, 0.8, 1], rAt = (a, k) => { const r0 = L.holeR(a) + 0.5; return r0 + (POOL.r - 0.4 - r0) * k; };
    last = null;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, c = cos(a), s = sin(a), row = RR.map((k) => v(X + c * rAt(a, k), top - (k > 0 && k < 1 ? 0.7 * noise(c * 4 + 9, s * 4 + k * 7) : 0), s * rAt(a, k)));
      row.push(v(X + c * (POOL.r + 0.9), top, s * (POOL.r + 0.9)));
      if (last) { const m = (i - 0.5) / seg * TAU; for (let j = 0; j + 1 < row.length; j++) skin(at, last[j], row[j], row[j + 1], last[j + 1], rand, 0, -1, 0, 0.08); }
      last = row;
    }
    // Icicles over it, round the hole.
    for (let i = 0, n = lite ? 16 : 60; i < n; i++) { const a = rand() * TAU, r0 = L.holeR(a) + 0.7, r = r0 + rand() * (POOL.r - 0.3 - r0); spike(at.ice, X + cos(a) * r, top + 0.2, sin(a) * r, 0.14 + rand() * 0.3, -(0.8 + rand() * rand() * 5), rand, lite); }
    yield* pause();
    // Its bed.
    const bed = geometry(), n = lite ? 24 : 48, mid = pushVert(bed, X, Y.bed, 0);
    let prev = -1, first = -1;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = pushVert(bed, X + cos(a) * 13.6, Y.bed, sin(a) * 13.6); if (prev >= 0) toward(bed, [mid, prev, k], rgb("#1d3a52"), 0.12, 0, 1, 0); else first = k; prev = k; }
    // The steps up out of the water to the tunnel.
    for (let i = 0; i < 4; i++) { const x0 = X + POOL.steps.from + i * POOL.steps.run, y = Y.bed + (i + 1) * L.RISE; for (let z = -POOL.door; z < POOL.door - 0.1; z += 1.1) tread(stone, x0, i === 3 ? X + POOL.r + 0.4 : x0 + POOL.steps.run, z, min(POOL.door, z + 1.1), y, 0.25 * (i + 1) + 0.1, rand); }
    for (const [x, z, r, h] of L.CRYSTALS) if (x < 98) crystal(at.ice, x, Y.bed, z, r, h, rand, lite);
    return [dull(at.rock), frost(at.ice, lite), dull(merge(bed, ...stone))];
  };

  // ---------- the passage ----------
  // The abyss: how deep its walls are drawn, and the dark over it. `gloom` takes a geometry's faces down to `lit` of their
  // light and below the bridge fades that out by `BLACK[1]`, the frozen river's own blue light coming up on them under it (`icelight`, from `BED`).
  const PIT = -72, BLACK = [Y.base - 3, Y.base - 21];
  const BED = -60, COLD = [0.4, 1.15, 1.6], c1 = [0, 0, 0], icelight = (y) => Math.exp(-max(0, y - BED) / 7) * 0.62;
  const gloom = (g, lit) => {
    const v = g.verts;
    for (const f of g.faces) {
      let y = 0;
      for (const i of f.i) y += v[i * 3 + 1];
      const k = lit * ease((y / f.i.length - BLACK[1]) / (BLACK[0] - BLACK[1])), c = typeof f.color === "string" ? rgb(f.color) : f.color;
      const w = icelight(y / f.i.length);
      for (let j = 0; j < 3; j++) c1[j] = min(255, c[j] * k + (c[j] + 12) * COLD[j] * w);
      f.color = [c1[0], c1[1], c1[2]];
      f.emissive = min(1, (f.emissive || 0) * k + 0.55 * w);
    }
    return g;
  };
  // The passage's walls and vault from x0 to x1, a ring every `step`, its crown hung with ice.
  const cavern = function* (lite, x0, x1, step, seed, at, rand, pause) {
    const n = max(1, Math.round((x1 - x0) / (lite ? step * 2 : step))), abyssal = x0 === BRIDGE.x0, W = lite ? 3 : abyssal ? 10 : 6, V = lite ? (abyssal ? 14 : 8) : abyssal ? 36 : 20, across = 2 * W + V;
    const v = (x, y, z) => at.v.push([x, y, z]) - 1;
    let last = null, lastMid = 0;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, end = i === 0 || i === n, abyss = x > BRIDGE.x0 - 0.01 && x < BRIDGE.x1 + 0.01, foot = abyss ? PIT : Y.base - 0.05, row = [];
      L.passage(x);
      const mid = P.mid, side = P.side, wl = L.wallAt(x, -1), wr = L.wallAt(x, 1), wide = P.half;
      for (let j = 0; j <= across; j++) {
        const t = PI * min(1, max(0, (j - W) / V)), k = j <= W ? -1 : j >= across - W ? 1 : -cos(t), half = k < 0 ? wl : wr;
        const up = j <= W ? j / W : j >= across - W ? (across - j) / W : 1, bumpy = up > 0.05 || abyss ? (noise(x * 0.45 + j * 0.9, j * 0.61 + 3) - 0.5) * min(1.5, 0.35 + wide * 0.05) : 0;
        const y = up < 1 ? foot + (Y.base + side - foot) * up : Y.base + side + (L.crownAt(k) - side) + bumpy * 0.8 + 0.15;
        // The bumps stand back from the air a walker has, never into it.
        row.push(v(x + (end ? 0 : (rand() - 0.5) * step * 0.4), y, mid + k * (half + (abs(k) === 1 ? abs(bumpy) + 0.1 : 0))));
      }
      if (last) for (let j = 0; j < across; j++) { const a = at.v[last[j]], c = at.v[row[j + 1]]; skin(at, last[j], row[j], row[j + 1], last[j + 1], rand, 0, Y.base + side * 0.7 - (a[1] + c[1]) / 2, (mid + lastMid) / 2 - (a[2] + c[2]) / 2 || 0.01); }
      last = row; lastMid = mid;
      if (i % 8 === 7) yield* pause();
    }
    // Ice hung from the crown, and curtains of it run down the walls.
    const area = x1 - x0;
    for (let i = 0, m = ceil(area * (lite ? 0.5 : 2.2)); i < m; i++) {
      const x = x0 + rand() * area; L.passage(x);
      const k = (rand() * 2 - 1) * 0.93, y = Y.base + L.crownAt(k) + 0.3, big = P.half > 10, h = big ? 0.8 + rand() * rand() * 6 : 0.4 + rand() * rand() * 2.2, z = P.mid + k * P.half;
      spike(at.ice, x, y, z, h * (0.09 + rand() * 0.06) + 0.06, -h, rand, lite);
    }
    for (let i = 0, m = ceil(area * (lite ? 0.12 : 0.5)); i < m; i++) {
      const x = x0 + rand() * area, s = rand() < 0.5 ? -1 : 1; L.passage(x);
      const half = L.wallAt(x, s), h = P.side * (0.7 + rand() * 0.5);
      if (x > BRIDGE.x0 - 2 && x < BRIDGE.x1 + 2 || L.GATES.some((G) => hypot(G.x - x, G.z - (P.mid + s * half)) < G.half + 2.4)) continue;
      for (let j = 0; j < 4; j++) spike(at.ice, x + (rand() - 0.5) * 1.6, Y.base + P.side + 0.9 + rand() * 0.6, P.mid + s * (half + 0.05 + rand() * 0.25), 0.2 + rand() * 0.28, -h * (0.5 + rand() * 0.6), rand, lite);
    }
  };
  // The ground between the flags, snow blown into it: over x0..x1 by z0..z1 at `y`, in squares about `cell` m, where `inside`.
  const sheet = (g, x0, x1, z0, z1, y, inside = null, cell = 0.8) => {
    const n = max(1, Math.round((x1 - x0) / cell)), m = max(1, Math.round((z1 - z0) / cell)), dx = (x1 - x0) / n, dz = (z1 - z0) / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = x0 + i * dx, z = z0 + j * dz;
      if (inside && !inside(x + dx / 2, z + dz / 2)) continue;
      face(g, [pushVert(g, x, y, z), pushVert(g, x, y, z + dz), pushVert(g, x + dx, y, z + dz), pushVert(g, x + dx, y, z)], drift(x + dx / 2, z + dz / 2));
    }
  };
  // The ground under the flags from x0 to x1, wall to wall, at `y`.
  const ground = (g, x0, x1, y, zs = null) => {
    if (!zs) return sheet(g, x0, x1, -21, 21, y, (x, z) => within(x, z, -1.2));
    sheet(g, x0, x1, zs[0], zs[1], y);
  };
  const within = (x, z, inset) => { L.passage(x); const d = z - P.mid; return abs(d) < L.wallAt(x, d < 0 ? -1 : 1) - inset; };
  const area = (x0, x1) => ({ x0, x1, at: { v: [], rock: geometry(), ice: geometry() }, stone: [], glow: [] });
  const gates = (A, rand, lite) => { for (const G of L.GATES) if (G.x > A.x0 && G.x < A.x1) { const g = gate(G, rand); A.stone.push(g.stone); A.glow.push(g.glow); if (g.bars) A.bars = g.bars; g.ice(A.at.ice, lite); } };
  const crystals = (A, rand, lite, x0) => { for (const [x, z, r, h] of L.CRYSTALS) if (x > max(98, A.x0) && x < A.x1) { L.airOver(x, z); crystal(A.at.ice, x, L.AIR.floor, z, r, h, rand, lite); } };
  const finish = (A, lite) => {
    const out = [dull(A.at.rock), frost(A.at.ice, lite)];
    if (A.stone.length) out.push(BL.pokerMarble.staticMesh(merge(...A.stone)));
    if (A.glow.length) { const g = merge(...A.glow); g.castShadow = false; g.fogPierce = 0.6; out.push(g); }
    return { x0: A.x0, x1: A.x1, parts: out, bars: A.bars || null, hallBars: A.hallBars || null };
  };

  const tunnel = function* (lite, pause) {
    const A = area(L.X0, 148), rand = BL.math.mulberry32(8363), base = geometry();
    yield* cavern(lite, L.X0, 148, 0.9, 1, A.at, rand, pause);
    ground(base, L.X0, 150, Y.base);
    A.stone.push(base, flags(L.X0, 150, -9, 9, 0.95, 8371, (x, z) => x > L.X0 + 0.5 && x < 150 && within(x, z, 0.1), Y.base));
    for (const [x, z] of [[107, -1.6], [118.5, -4.2], [129.5, 0.9], [138.5, -4]]) rubble(A.stone, x, z, Y.base, 5, 1.6, rand);
    gates(A, rand, lite); crystals(A, rand, lite);
    return finish(A, lite);
  };
  const halls = function* (lite, pause) {
    const A = area(148, 208), rand = BL.math.mulberry32(8429), T = HALL.terrace, B = HALL.basin, D = HALL.dais, g = geometry(), top = (T.y - Y.base) / L.RISE * T.run;
    yield* cavern(lite, 148, 208, 1, 2, A.at, rand, pause);
    // The plaza, less the basin; the terrace and the dais; each flight.
    const plaza = (x, z) => { const ex = (x - B.x) / B.a, ez = (z - B.z) / B.b, inS = x > B.stair.x0 && x < B.stair.x1 && z < B.stair.z && z > B.z; return within(x, z, 0.1) && z > T.z && ex * ex + ez * ez > 1.03 && !inS && !(x > D.x0 && x < D.x1 && z > D.z); };
    A.stone.push(flags(150, 208, -8, 20, 1.05, 8431, (x, z) => x > 150 && x < 208 && plaza(x, z), Y.base));
    yield* pause();
    A.stone.push(flags(150, 201, -20, T.z, 1.05, 8443, (x, z) => z < T.z - 0.1 && within(x, z, 0.1), T.y), flags(D.x0, D.x1, D.z, 20, 1, 8447, (x, z) => x > D.x0 + 0.1 && x < D.x1 - 0.1 && z > D.z + 0.1 && within(x, z, 0.1), D.y));
    // Under the flags: a sheet with the basin cut out of it, the raised floors' own, and their faces of blocks.
    ground(g, 148, 151.2, Y.base); ground(g, 198.9, 208, Y.base);
    sheet(g, 151.2, 198.9, T.z, 20.5, Y.base, (x, z) => ((x - B.x) / (B.a + 1.1)) ** 2 + ((z - B.z) / (B.b + 1.1)) ** 2 > 1 && !(abs(x - B.stair.x0 - 2.2) < 2.8 && z > B.z && z < B.stair.z), 0.8);
    for (let i = 0, seg = 60; i < seg; i++) {
      const a = i / seg * TAU, b = (i + 1) / seg * TAU, q = (t, o) => pushVert(g, B.x + cos(t) * (B.a + o), Y.base - 0.005, B.z + sin(t) * (B.b + o)), x = B.x + cos((a + b) / 2) * B.a;
      if (!(x > B.stair.x0 && x < B.stair.x1 && sin(a) > 0)) toward(g, [q(a, 0), q(a, 1.9), q(b, 1.9)], drift(x, B.z + sin(a) * B.b), 0, 0, 1, 0), toward(g, [q(a, 0), q(b, 1.9), q(b, 0)], drift(x, B.z + sin(a) * B.b), 0, 0, 1, 0);
    }
    ground(g, 150, 200, T.y, [-21, T.z]); sheet(g, D.x0, D.x1, D.z, 21, D.y);
    A.stone.push(g);
    const BLK = { lap: 0.03, depth: 0.5, chamfer: 0.07, bulge: 0.03, back: 0.06 }, SIZES = [[2, 1], [3, 1], [2, 1], [1, 1]];
    const wallOf = (o, r, n, len, h) => { const w = geometry(), cols = max(1, Math.round(len / 0.45)), rows = max(1, Math.round(h / 0.4)); KM.blockFace(w, rand, o, r, [0, 1, 0], n, cols, rows, len / cols, h / rows, SIZES, BLK, null, STONE); A.stone.push(w); };
    wallOf([151, Y.base, T.z], [1, 0, 0], [0, 0, 1], 49, T.y - Y.base);
    wallOf([D.x1, Y.base, D.z], [-1, 0, 0], [0, 0, -1], D.x1 - D.x0, D.y - Y.base); wallOf([D.x0, Y.base, D.z], [0, 0, 1], [-1, 0, 0], 6.5, D.y - Y.base); wallOf([D.x1, Y.base, 20], [0, 0, -1], [1, 0, 0], 6.5, D.y - Y.base);
    for (const [x0, x1] of T.flights) flight(A.stone, x0, x1, T.z + top, Y.base, T.y, T.run, -1, rand);
    flight(A.stone, D.flight[0], D.flight[1], D.z - (D.y - Y.base) / L.RISE * D.run, Y.base, D.y, D.run, 1, rand);
    yield* pause();
    // The basin: its bed, its wall of blocks round it, a kerb broken in places, and the flight down.
    const bed = geometry(), mid = pushVert(bed, B.x, B.bed, B.z), n = 44, deep = Y.base - B.bed;
    let was = -1;
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, k = pushVert(bed, B.x + cos(a) * B.a * 1.02, B.bed, B.z + sin(a) * B.b * 1.02);
      if (was >= 0) {
        toward(bed, [mid, was, k], rgb("#12395c"), 0.3, 0, 1, 0);
        const b = (i - 1) / n * TAU, x = B.x + cos(a) * B.a, z = B.z + sin(a) * B.b, X = B.x + cos(b) * B.a, Z = B.z + sin(b) * B.b, len = hypot(X - x, Z - z), ux = (X - x) / len, uz = (Z - z) / len, m = (a + b) / 2, sx = (x + X) / 2;
        const inStair = sx > B.stair.x0 - 0.3 && sx < B.stair.x1 + 0.3 && z > B.z;
        if (!inStair) {
          wallOf([x, B.bed, z], [ux, 0, uz], [-uz, 0, ux].map((c, q) => c * ((-uz) * -cos(m) + ux * -sin(m) >= 0 ? 1 : -1)), len, deep);
          if (rand() > 0.22) A.stone.push(moved(turnedY(bevelBox({ w: len - 0.04, h: 0.24, d: 0.62, color: STONE[floor(rand() * 4)], bevel: 0.05 }), Math.atan2(-uz, ux)), sx + cos(m) * 0.26, Y.base + 0.1, (z + Z) / 2 + sin(m) * 0.26));
          if (i % (lite ? 4 : 2) === 0) spike(A.at.ice, sx + cos(m) * -0.1, Y.base + 0.05, (z + Z) / 2 - sin(m) * 0.1, 0.16 + rand() * 0.14, -(0.5 + rand() * 1.1), rand, lite);
        }
      }
      was = k;
    }
    A.stone.push(bed);
    { const S = B.stair, m = Math.round((Y.base - B.bed) / L.RISE); for (let i = 1; i < m; i++) { const y = Y.base - i * L.RISE, z1 = S.z - (i - 1) * S.run; for (let x = S.x0; x < S.x1 - 0.1; x += 1.1) tread(A.stone, x, x + 1.1, z1 - S.run, z1, y, y - B.bed + 0.1, rand); }
      for (const s of [S.x0 - 0.35, S.x1 + 0.35]) brokenWall(A.stone, s, S.z - 0.2, s, S.z - 2, Y.base, 0.8, 0.6, rand); }
    yield* pause();
    for (const [x0, z0, x1, z1, h] of L.WALLS) { L.airOver((x0 + x1) / 2, z0 === T.z ? z0 - 0.4 : (z0 + z1) / 2); brokenWall(A.stone, x0, z0, x1, z1, L.AIR.floor, h, L.WALL_T, rand); }
    for (const [x, z, t] of L.CHESTS) A.stone.push(chest(x, z, t, rand));
    for (const [x, z] of [[163.5, -6.6], [186.4, -6.4], [160.5, 14.6], [182.5, 13.8], [190.4, 8.4], [196, -5.6]]) rubble(A.stone, x, z, Y.base, 7, 2.2, rand);
    gates(A, rand, lite); crystals(A, rand, lite);
    return finish(A, lite);
  };
  // A carved stone chest, its lid ridged, snow in its corners.
  const chest = (x, z, t, rand) => {
    const { w, d, h } = L.CHEST, out = [bevelBox({ w: w + 0.12, h: 0.14, d: d + 0.12, color: STONE[2], bevel: 0.04, offset: { y: 0.07 } }), bevelBox({ w, h: h - 0.32, d, color: STONE[0], bevel: 0.06, offset: { y: 0.14 + (h - 0.32) / 2 } }), bevelBox({ w: w + 0.16, h: 0.2, d: d + 0.16, color: STONE[1], bevel: 0.07, offset: { y: h - 0.1 } })];
    for (const s of [-1, 1]) out.push(bevelBox({ w: w * 0.7, h: 0.07, d: 0.12, color: STONE[3], bevel: 0.025, offset: { y: h + 0.03, z: s * d * 0.24 } }), bevelBox({ w: 0.12, h: 0.07, d: d * 0.6, color: STONE[3], bevel: 0.025, offset: { x: s * w * 0.3, y: h + 0.03 } }), bevelBox({ w: w * 0.62, h: h * 0.34, d: 0.05, color: STONE[2], bevel: 0.02, offset: { y: h * 0.44, z: s * (d / 2 + 0.01) } }));
    out.push(bevelBox({ w: w * 0.4, h: 0.06, d: d * 0.5, color: "#a9c0d2", bevel: 0.025, offset: { x: -w * 0.28, y: h + 0.02, z: d * 0.2 } }));
    L.airOver(x, z);
    return moved(turnedY(merge(...out), t * PI / 2 + (rand() - 0.5) * 0.1), x, L.AIR.floor, z);
  };

  // The Roman numeral `n` (1 to 12) as an ice die shows it on its top in place of dots, over a unit cube: strokes cut
  // square in the dots' deep blue, with a bar under them all, so it reads the right way up whichever way the die lies.
  const NUMERALS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"], INK = "#0b3a6e", WIDE = { I: 0.1, V: 0.34, X: 0.34 };
  const numerals = M.scopedMap();
  const numeral = (n) => {
    if (numerals.has(n)) return numerals.get(n);
    const word = NUMERALS[n], gap = 0.07, tall = 0.5, thick = 0.095, out = [];
    let x = -([...word].reduce((w, c) => w + WIDE[c] + gap, -gap)) / 2;
    const full = -2 * x, k = min(1, 0.74 / full);
    // A stroke from (x0, z0) to (x1, z1) on the face; its head is toward -z.
    const stroke = (x0, z0, x1, z1) => out.push(moved(turnedY(box({ w: thick, h: 0.02, d: hypot(x1 - x0, z1 - z0), color: INK, emissive: 0.15 }), Math.atan2(x1 - x0, z1 - z0)), (x0 + x1) / 2 * k, 0.51, (z0 + z1) / 2 - 0.05));
    for (const c of word) {
      const w = WIDE[c], m = x + w / 2, h = tall / 2, e = w / 2 - thick / 2;
      if (c === "I") stroke(m, -h, m, h);
      else if (c === "V") { stroke(m - e, -h, m, h); stroke(m + e, -h, m, h); }
      else { stroke(m - e, -h, m + e, h); stroke(m + e, -h, m - e, h); }
      x += w + gap;
    }
    out.push(box({ w: max(0.3, full * k), h: 0.02, d: 0.055, color: INK, emissive: 0.15, offset: { y: 0.51, z: tall / 2 + 0.06 } }));
    const g = merge(...out); g.castShadow = false;
    numerals.set(n, g);
    return g;
  };

  // The flights up from the bridge's middle (`STAIRS`), the one toward +z built and turned for the other: treads over
  // pointed arches on piers that go down into the dark, parapets stepping up beside them, and at the head a paved landing
  // with a gatehouse, its passage black (`dark`, unlit). `ice` hangs the icicles off each arch.
  const sideStairs = (rand) => {
    const S = L.STAIRS, out = [], dark = geometry(), w = S.half + S.side, put = (x0, x1, y0, y1, z0, z1, color = STONE[floor(rand() * 4)], bevel = 0.07) => out.push(bevelBox({ w: x1 - x0 - 0.02, h: y1 - y0 - 0.02, d: z1 - z0 - 0.02, color, bevel, offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } }));
    flightOver(out, S, rand);
    // Its masonry: courses a metre high between two piers' arches, as wide as the flight, and the piers on down.
    const spans = [[S.z0 + 0.4, S.z0 + 8], [S.z0 + 9.6, S.z1 + 0.4]], low = -64, under = (z) => z < S.z1 ? L.stairsAt(S.x, z) - 0.5 : S.y1 - 0.3;
    const soffit = (z) => { for (const [a, b] of spans) if (z > a && z < b) { const h = (b - a) / 2, R = 2 * h; return under(a + 0.1) - 0.5 - (R * sin(PI / 3)) * 0.55 + (Math.sqrt(max(0, R * R - (abs(z - (a + b) / 2) + h) ** 2))) * 0.75; } return -Infinity; };
    for (let z = S.z0; z < S.z1 - 0.01; z += 0.9) {
      const top = under(z + 0.45) + 0.1, foot = max(low, soffit(z + 0.45));
      let k = 0;
      for (let y = top; y > foot + 0.05; k++) { const h = min(y - foot, y > S.y0 - 8 ? 1.1 : 3); for (const s of [-1, 1]) put(s < 0 ? -w : 0, s < 0 ? 0 : w, y - h, y, z, z + 0.9); y -= h; }
    }
    // Its parapets, a coping to each block.
    for (let i = 0; i < S.n; i += 2) {
      const a = S.z0 + i * S.run, y = L.stairsAt(S.x, a + S.run * 1.5);
      for (const s of [-1, 1]) { const x0 = s < 0 ? -w : S.half; put(x0, x0 + S.side, y - 0.6, y + S.rail - 0.2, a, a + 2 * S.run); put(x0 - 0.06, x0 + S.side + 0.06, y + S.rail - 0.2, y + S.rail, a, a + 2 * S.run, STONE[3], 0.04); }
    }
    // The landing: its flags, its pier, and parapets round it but for the flight's head.
    const W = S.wide + S.side;
    for (let x = -S.wide; x < S.wide - 0.1; x += 1.3) for (let z = S.z1; z < S.z2 - 0.1; z += 1.28) put(x, min(S.wide, x + 1.3), S.y1 - 0.3, S.y1, z, min(S.z2, z + 1.28), STONE[floor(rand() * 4)], 0.03);
    for (let y = S.y1 - 0.3, k = 0; y > low; k++) { const h = y > S.y0 - 8 ? 1.4 : 4, e = k ? 0 : 0.25; for (let x = -W - e; x < W + e - 0.1; x += (W + e) / 2) for (const [a, b] of [[S.z1 + 0.6 - e, (S.z1 + S.z2) / 2], [(S.z1 + S.z2) / 2, S.z2 + e]]) put(x, x + (W + e) / 2, y - h, y, a, b); y -= h; }
    const wall = (x0, x1, z0, z1) => { put(x0, x1, S.y1 - 0.2, S.y1 + S.rail - 0.2, z0, z1); put(x0 - 0.05, x1 + 0.05, S.y1 + S.rail - 0.2, S.y1 + S.rail, z0, z1, STONE[3], 0.04); };
    for (const s of [-1, 1]) { for (let z = S.z1; z < S.gate - 0.1; z += 1.04) wall(s < 0 ? -W : S.wide, s < 0 ? -S.wide : W, z, z + 1.04); wall(s < 0 ? -S.wide : S.half, s < 0 ? -S.half : S.wide, S.z1, S.z1 + S.side); }
    // The gatehouse: jambs and head in courses about the passage, a row of merlons over it.
    const D = S.door, face = S.gate + 0.2, head = S.y1 + S.tall, step = 0.86;
    for (let y = S.y1, j = 0; y < head - 0.05; y += step, j++) for (const s of [-1, 1]) {
      // In as far as the arch at the course's foot, so no stone hangs in the passage.
      let into = 0;
      while (into < D.half && L.doorTop(into) > y - S.y1) into = min(D.half, into + 0.1);
      const h = min(step, head - y), x0 = into + 0.02, cut = j & 1 ? 2.1 : 3.1;
      for (const [a, b] of [[x0, max(x0 + 0.3, cut)], [max(x0 + 0.3, cut), W]]) for (const [f, g] of [[face, face + 3.4], [face + 3.4, S.z2]]) put(s < 0 ? -b : a, s < 0 ? -a : b, y, y + h, f, g);
    }
    put(-W - 0.2, W + 0.2, head, head + 0.35, S.gate - 0.05, S.z2 + 0.2, STONE[3]);
    for (let i = 0; i < 5; i++) for (const z of [S.gate, S.z2 - 0.7]) { const x = -W + i * (2 * W - 1.1) / 4; put(x, x + 1.1, head + 0.35, head + 1.25, z, z + 0.8); }
    // The dark in the passage: its sides, its vault and its end, unlit, a little way in from its mouth.
    const lines = [], n = 10;
    for (let i = 0; i <= n; i++) { const x = -D.half + 0.02 + i / n * (2 * D.half - 0.04); lines.push([x, S.y1 + max(D.spring, L.doorTop(abs(x)))]); }
    const rim = [[-D.half + 0.02, S.y1 + 0.02], ...lines, [D.half - 0.02, S.y1 + 0.02]], deep = [[S.gate + 1.7, 0.05], [S.gate + 3.4, 0.012], [S.back, 0]], tone = rgb("#5b7590");
    for (let j = 0; j + 1 < deep.length; j++) for (let i = 0; i <= rim.length - 1; i++) {
      const a = rim[i], b = rim[(i + 1) % rim.length], v = ([x, y], z) => pushVert(dark, x, y, z);
      quad(dark, v(a, deep[j][0]), v(b, deep[j][0]), v(b, deep[j + 1][0]), v(a, deep[j + 1][0]), tint(tone, deep[j][1]), 0, -(a[0] + b[0]) / 2, S.y1 + 2.5 - (a[1] + b[1]) / 2, 0);
    }
    for (let i = 0; i + 1 < rim.length; i++) toward(dark, [pushVert(dark, 0, S.y1 + 0.02, S.back - 0.02), pushVert(dark, rim[i][0], rim[i][1], S.back - 0.02), pushVert(dark, rim[i + 1][0], rim[i + 1][1], S.back - 0.02)], [0, 0, 0], 0, 0, 0, -1);
    const stone = merge(...out), both = (g) => { const over = moved(turnedY(copy(g), PI), S.x, 0, 0); return merge(moved(g, S.x, 0, 0), over); };
    const doors = [1, -1].map((s) => gate({ x: S.x, y: S.y1, z: s * (S.gate + 1.5), turn: s > 0 ? PI : 0, half: D.half, spring: D.spring, open: true }, rand));
    return { stone: merge(both(stone), ...doors.map((d) => d.stone)), dark: both(dark), ice: doors.map((d) => d.ice) };
  };
  const copy = (g) => ({ ...g, verts: g.verts.slice(), faces: g.faces.map((f) => ({ ...f, i: f.i.slice() })), lines: (g.lines || []).slice() });
  // A flight's treads, each a dressed block or two across it.
  const flightOver = (out, S, rand) => {
    for (let i = 0; i < S.n; i++) {
      const y = S.y0 + (i + 1) * L.RISE, a = S.z0 + i * S.run;
      for (let x = -S.half; x < S.half - 0.1;) { const w = min(S.half - x, 1.2 + rand() * 1.1), e = S.half - x - w < 0.7 ? S.half : x + w; tread(out, x, e, a, a + S.run, y, 0.55, rand); x = e; }
    }
  };

  // ---------- under the bridge ----------
  // The abyss's floor, far under the deck and never walked: a frozen river winding below the bridge (`BED` its height),
  // black rock going up from it in shelves to either wall. `bedAt` is its height, where whoever falls is caught.
  const river = (x, z) => abs(z - 6 * sin(x * 0.1 + 1));
  const bedAt = (x, z) => {
    const u = river(x, z), up = max(0, 24 * ease((u - 3) / 46) + (noise(x * 0.09 + 11, z * 0.09 + 60) - 0.5) * 15 * min(1, u / 12)) / 5.5, k = floor(up);
    return BED + (k + ease((up - k - 0.5) * 2)) * 5.5;
  };
  const BLACKROCK = ["#15171b", "#1b1e23", "#101215"].map(rgb);
  // It and what stands on it, put in with the cavern's own rock and ice (`at`), so it is no more to draw than its few
  // faces. The scene's lamps stay by the visitor, so its light is painted in: up off the river, and a little from above.
  const under = (at, lite) => {
    const g = geometry(), frozen = geometry(), rand = BL.math.mulberry32(8821), wide = BRIDGE.x1 - BRIDGE.x0 + 1, n = lite ? 14 : 36, m = lite ? 28 : 72, dx = wide / n, dz = 152 / m, pts = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const x = BRIDGE.x0 - 0.5 + i * dx + (i && i < n ? (rand() - 0.5) * dx * 0.6 : 0), z = -76 + (j + (rand() - 0.5) * 0.6) * dz, y = bedAt(x, z) + (rand() - 0.5) * 0.5; pushVert(frozen, x, y, z); pts.push(pushVert(g, x, y, z)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = pts[i * (m + 1) + j], b = pts[i * (m + 1) + j + 1], c = pts[(i + 1) * (m + 1) + j + 1], d = pts[(i + 1) * (m + 1) + j];
      for (const t of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        let x = 0, y = 0, z = 0, lo = Infinity, hi = -Infinity;
        for (const p of t) { const h = g.verts[p * 3 + 1]; x += g.verts[p * 3] / 3; y += h / 3; z += g.verts[p * 3 + 2] / 3; lo = min(lo, h); hi = max(hi, h); }
        // Ice on the river and lying on the shelves; the steps between them bare rock.
        const flat = 1 - min(1, (hi - lo) / 2.2), ice = y < BED + 0.9 ? 1 : flat * ease((icy(x, y, z) - 0.42) * 6);
        if (ice > 0.4) toward(frozen, t, mix(ICE[0], ICE[1 + floor(rand() * 4)], ice), 0, 0, 1, 0); else toward(g, t, BLACKROCK[floor(rand() * 3)], 0, 0, 1, 0);
      }
    }
    // Black rock standing up out of it, and ice; clear of the river's middle, where the bridge's piers come down.
    for (let i = 0, k = lite ? 16 : 54; i < k; i++) {
      const x = BRIDGE.x0 + 2 + rand() * (wide - 5), z = (rand() < 0.5 ? -1 : 1) * (7 + rand() * 52), y = bedAt(x, z) - 0.6, rock = i % 3 > 0, h = rock ? 4 + rand() * rand() * 15 : 2 + rand() * rand() * 8;
      if (rock) spike(g, x, y, z, 1 + h * 0.13, h, rand, lite, true); else crystal(frozen, x, y, z, 0.5 + h * 0.09, h, rand, true);
    }
    for (const [s, ice] of [[g, 0], [frozen, 1]]) for (const f of s.faces) {
      const v = s.verts, a = f.i[0] * 3, b = f.i[1] * 3, c = f.i[2] * 3, y = (v[a + 1] + v[b + 1] + v[c + 1]) / 3;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, len = hypot(nx, ny, nz) || 1, w = icelight(y), sky = 0.5 + 0.3 * ny / len + 0.4 * nx / len, col = f.color;
      f.color = ice ? tint(col, 0.5 + 0.35 * sky + 0.5 * w) : [0.88, 1, 1.16].map((k, j) => col[1] * k * (0.25 + 1.1 * sky + COLD[j] * w * 0.9));
      f.emissive = ice ? 0.3 + 0.25 * w : 0.5;
    }
    at.ice = merge(at.ice, frozen);
    at.rock = merge(at.rock, g);
  };

  const abyss = function* (lite, pause) {
    const A = area(BRIDGE.x0, BRIDGE.x1), rand = BL.math.mulberry32(8513), B = BRIDGE;
    yield* cavern(lite, B.x0, B.x1, 1.4, 3, A.at, rand, pause);
    // The two banks' cliffs.
    for (const [x, s] of [[B.x0, 1], [B.x1, -1]]) {
      L.passage(x); const wl = L.wallAt(x, -1) + 0.8, wr = L.wallAt(x, 1) + 0.8, rows = 12, cols = 10, v = (a, b, c) => A.at.v.push([a, b, c]) - 1;
      let last = null;
      for (let j = 0; j <= rows; j++) { const row = []; for (let i = 0; i <= cols; i++) row.push(v(x + (j ? -s * rand() * 0.8 : 0), Y.base + (PIT - Y.base) * j / rows, -wl + (wl + wr) * i / cols)); if (last) for (let i = 0; i < cols; i++) skin(A.at, last[i], last[i + 1], row[i + 1], row[i], rand, s, 0, 0); last = row; }
    }
    // A floor of nothing under it all, so no sky shows.
    const v = (a, b, c) => pushVert(A.at.rock, a, b, c), z = 82;
    toward(A.at.rock, [v(B.x0 - 1, PIT, -z), v(B.x0 - 1, PIT, z), v(B.x1 + 1, PIT, z), v(B.x1 + 1, PIT, -z)], [1, 5, 9], 0.3, 0, 1, 0);
    gloom(A.at.rock, 0.3); gloom(A.at.ice, 0.22);
    yield* pause();
    // The bridge, Cold Storj's own from its dock over again (keep-models.js `archBridge`), turned onto the caves' x.
    const span = yield* KM.archBridge(B, 9331, 9333, B.z0 - 0.05, null);
    A.stone.push(gloom(moved(turnedY(span, PI), B.x0, 0, 0), 1));
    yield* pause();
    const up = sideStairs(rand);
    A.stone.push(gloom(up.stone, 0.75)); A.glow.push(up.dark);
    for (const g of up.ice) g(A.at.ice, lite);
    under(A.at, lite);
    return finish(A, lite);
  };

  const village = function* (lite, pause) {
    const X0 = BRIDGE.x1, A = area(X0, L.X1), rand = BL.math.mulberry32(8597), base = geometry(), V = VILLAGE;
    yield* cavern(lite, X0, L.X1, 1, 4, A.at, rand, pause);
    // The caves' end behind its gate, open to the arena.
    {
      L.passage(L.X1);
      const v = (a, b, c) => A.at.v.push([a, b, c]) - 1, w = P.half + 1.4, d = L.FAR_GATE.half + 0.7, up = L.ARENA.way.tall + 0.5;
      for (const [y0, y1, z0, z1] of [[-0.1, 9, -w, -d], [-0.1, 9, d, w], [up, 9, -d, d]]) skin(A.at, v(L.X1, Y.base + y0, z0), v(L.X1, Y.base + y0, z1), v(L.X1, Y.base + y1, z1), v(L.X1, Y.base + y1, z0), rand, -1, 0, 0);
    }
    ground(base, X0, L.X1, Y.base);
    A.stone.push(base, flags(X0, L.X1, -20, 20, 1.05, 8599, (x, z) => x > X0 + 0.1 && x < L.X1 - 0.2 && within(x, z, 0.1), Y.base));
    yield* pause();
    for (const h of V.huts) { const g = hut(h, rand); A.stone.push(g.stone); A.glow.push(g.glow); for (let i = 0, n = lite ? 6 : 20; i < n; i++) { const a = i / n * TAU; spike(A.at.ice, h.x + cos(a) * (h.r + 0.55), Y.base + 2.35, h.z + sin(a) * (h.r + 0.55), 0.06 + rand() * 0.07, -(0.2 + rand() * 0.6), rand, lite); } yield* pause(); }
    gates(A, rand, lite); crystals(A, rand, lite);
    return finish(A, lite);
  };
  // The Frost Warden's arena behind the last gate (keep-beneath-layout.js `ARENA`), the way in to it and the hallway on
  // out of its back, all of the castle's near-black blocks: a round wall in `SIDES` flat faces, a buttress and a torch at
  // the joint of every fourth of them (but at the hallway's mouth, where one stands to either side), a floor of flags with
  // rings of blue light let into it, and over it a dome of blue ice, broken and hung with shards. The hallway darkens to
  // black well before its floor ends over the abyss, and so is all that is past there.
  const SIDES = 64, ARENA_TORCHES = [], MOUTH = L.ARENA.hall.half + 1.9;
  for (let i = 0; i < SIDES; i += 4) { const at = (i + 2) / SIDES * TAU, by = sin(at) * L.ARENA.r, a = cos(at) > 0 && abs(by) < MOUTH ? Math.sign(by) * Math.asin(MOUTH / L.ARENA.r) : at; ARENA_TORCHES.push({ x: L.ARENA.x + cos(a) * (L.ARENA.r - 0.32), y: Y.base + 3.5, z: sin(a) * (L.ARENA.r - 0.32), turn: atan2(-cos(a), -sin(a)), a }); }
  const arena = function* (lite, pause) {
    const V = L.ARENA, W = V.way, H = V.hall, A = area(L.X1, V.x1), rand = BL.math.mulberry32(8611), stone = geometry(), y = Y.base, R = V.r + 0.12, UP = [0, 1, 0], BLK = { lap: 0.03, depth: 0.45, chamfer: 0.07, bulge: 0.03, back: 0.09 }, FLAT = { lap: 0.03, depth: 0.4, chamfer: 0.035, bulge: 0, back: 0.012 }, SIZES = [[2, 1], [3, 1], [2, 2], [1, 1], [2, 1]];
    const wall = (o, r, u, n, len, h, cell = 0.5, style = BLK, free = null, g = stone) => { const cols = max(1, Math.round(len / cell)), rows = max(1, Math.round(h / (cell * 0.92))); KM.blockFace(g, rand, o, r, u, n, cols, rows, len / cols, h / rows, SIZES, style, free && ((i, j) => free((i + 0.5) * len / cols, (j + 0.5) * h / rows))); };
    // Its wall, open over the way in and the hallway, each face's right hand going back along the ring so that it looks in.
    const long = 2 * R * Math.tan(PI / SIDES), cell = lite ? 1.4 : 0.9;
    for (let i = 0; i < SIDES; i++) {
      const a = (i + 0.5) / SIDES * TAU, c = cos(a), s = sin(a), O = c < 0 ? W : H, door = abs(s * R) < O.half + long;
      wall([V.x + c * R - s * long / 2, y, s * R + c * long / 2], [s, 0, -c], UP, [-c, 0, -s], long, V.wall + 0.25, door ? 0.5 : cell, BLK, door && ((u, h) => h > O.tall || abs(s * R + c * long / 2 - c * u) > O.half));
      if (i % 8 === 7) yield* pause();
    }
    // The dome: ice in broken facets, the joints between them (`crag`) thrust up out of true, never down into the air.
    const DARK = rgb("#0c0d0f"), ice = A.at.ice, rows = lite ? 6 : 13, round = lite ? 32 : SIDES, crag = [], rise = V.tall - V.wall;
    for (let k = 0; k <= rows; k++) {
      const row = [], e = k / rows * PI / 2;
      for (let i = 0; i < round; i++) { const a = (i + (k && k < rows ? (rand() - 0.5) * 0.7 : 0)) / round * TAU, d = R * cos(e) + (k ? 0 : 0.1); row.push(pushVert(ice, V.x + cos(a) * d, y + V.wall + rise * sin(e) + 0.05 + (k ? rand() * 0.9 * min(1, d / 9) : 0), sin(a) * d)); }
      crag.push(row);
    }
    for (let k = 0; k < rows; k++) {
      for (let i = 0; i < round; i++) {
        const n = (i + 1) % round, m = (i + 0.5) / round * TAU, d = R * cos((k + 0.5) / rows * PI / 2);
        pane(ice, crag[k][i], crag[k][n], crag[k + 1][n], crag[k + 1][i], V.x + cos(m) * d, V.wall + k, sin(m) * d, rand, -cos(m) * 0.6, -sin(m) * 0.6);
      }
      if (k % 4 === 3) yield* pause();
    }
    // Shards hang from it all over, each long one in a stand of shorter, none lower than `CLEAR` over the floor, over the head of whoever fights there.
    const CLEAR = 10, hang = (x, z, h) => { const d = hypot(x - V.x, z); if (d > V.r - 0.6) return; const top = L.domeAt(d); h = min(h, top - CLEAR); if (h > 0.3) spike(ice, x, y + top + 0.5, z, h * (0.075 + rand() * 0.05) + 0.1, -h - 0.5, rand, lite); };
    for (let i = 0, n = lite ? 46 : 125; i < n; i++) {
      const a = rand() * TAU, d = V.r * 0.97 * sqrt(rand()), x = V.x + cos(a) * d, z = sin(a) * d, h = 1.6 + rand() * rand() * 7;
      hang(x, z, h);
      for (let j = 0, m = lite ? 1 : 3; j < m; j++) { const b = rand() * TAU, o = 0.35 + rand() * 0.9; hang(x + cos(b) * o, z + sin(b) * o, h * (0.2 + rand() * 0.4)); }
      if (i % 30 === 29) yield* pause();
    }
    const out = [stone];
    for (let i = 0; i < ARENA_TORCHES.length; i++) {
      const T = ARENA_TORCHES[i], block = (w, h, d, up, back, color) => out.push(moved(turnedY(bevelBox({ w, h, d, color, bevel: 0.07 }), T.turn), T.x - sin(T.turn) * back, y + up + h / 2, T.z - cos(T.turn) * back));
      block(1.5, 0.6, 0.62, 0, 0.12, "#24252a"); block(1.1, V.wall - 0.6, 0.42, 0.6, 0.24, "#1d1e22"); block(1.4, 0.45, 0.7, V.wall - 0.3, 0.12, "#24252a");
      // The corbel its torch stands on.
      block(0.62, 0.3, 0.6, 3.2, -0.06, "#2a2b31"); block(0.42, 0.3, 0.4, 2.9, 0.06, "#1f2024");
    }
    yield* pause();
    // Its floor, and under it a dark bed, so no light shows between the flags.
    const flag = lite ? 2 : 1.3;
    wall([V.x - R, y, -R], [0, 0, 1], [1, 0, 0], UP, 2 * R, 2 * R, flag, FLAT, (u, v) => hypot(u - R, v - R) < R + flag * 0.4);
    const disc = (r, h, color) => moved(lathe({ profile: [[r, h], [0, h]], segments: SIDES, color }), V.x, y, 0);
    out.push(disc(R + 1, -0.06, "#0c0d0f"));
    yield* pause();
    // A dark shell close behind the wall's blocks, and the way in, its outside seen from beside the gate.
    const shell = geometry(), ring = (h) => { const row = []; for (let i = 0; i <= SIDES; i++) { const a = i / SIDES * TAU; row.push(pushVert(shell, V.x + cos(a) * (R + 0.3), y + h, sin(a) * (R + 0.3))); } return row; }, lo = ring(-0.3), mid = ring(W.tall + 0.25), top = ring(H.tall + 0.25), hi = ring(V.wall + 0.8);
    for (let i = 0; i < SIDES; i++) { const m = (i + 0.5) / SIDES * TAU, c = -cos(m), s = -sin(m); const gate = c > 0 && abs(s * R) < W.half + 0.1, hall = c < 0 && abs(s * R) < H.half; if (!gate && !hall) quad(shell, lo[i], lo[i + 1], mid[i + 1], mid[i], DARK, 0, c, 0, s); if (!hall) quad(shell, mid[i], mid[i + 1], top[i + 1], top[i], DARK, 0, c, 0, s); quad(shell, top[i], top[i + 1], hi[i + 1], hi[i], DARK, 0, c, 0, s); }
    out.push(shell);
    const x0 = L.FAR_GATE.x - 0.1, len = V.x - sqrt(R * R - W.half * W.half) - x0 + 0.35;
    wall([x0, y, -W.half], [1, 0, 0], UP, [0, 0, 1], len, W.tall);
    wall([x0 + len, y, W.half], [-1, 0, 0], UP, [0, 0, -1], len, W.tall);
    wall([x0, y + W.tall, -W.half], [1, 0, 0], [0, 0, 1], [0, -1, 0], len, 2 * W.half);
    wall([V.front, y, -W.half], [0, 0, 1], [1, 0, 0], UP, 2 * W.half, x0 + len - V.front, 0.5, FLAT);
    for (const s of [-1, 1]) out.push(box({ w: len - 0.5, h: W.tall + 0.6, d: 0.5, color: "#16171a", offset: { x: x0 + len / 2 - 0.25, y: y + W.tall / 2 + 0.2, z: s * (W.half + 0.65) } }));
    // A jamb and a lintel round where it opens into the hall.
    for (const s of [-1, 1]) out.push(bevelBox({ w: 0.7, h: W.tall + 0.5, d: 0.7, color: "#2a2b31", bevel: 0.08, offset: { x: x0 + len, y: y + (W.tall + 0.5) / 2, z: s * (W.half + 0.33) } }));
    out.push(bevelBox({ w: 0.8, h: 0.7, d: 2 * W.half + 1.7, color: "#2a2b31", bevel: 0.08, offset: { x: x0 + len, y: y + W.tall + 0.4, z: 0 } }));
    // The hallway: walls, roof and flags as far as its floor goes, fading to black `fade` m short of that, and black past
    // it, down the broken end and the abyss.
    {
      const g = geometry(), end = H.edge + 0.02, long = end - H.x0 + 0.3, cell = lite ? 1.8 : 1.05, from = H.x0 - 0.3, fade = 9;
      wall([from, y, -H.half], [1, 0, 0], UP, [0, 0, 1], long, H.tall, cell, BLK, null, g);
      wall([end, y, H.half], [-1, 0, 0], UP, [0, 0, -1], long, H.tall, cell, BLK, null, g);
      yield* pause();
      wall([from, y + H.tall, -H.half], [1, 0, 0], [0, 0, 1], [0, -1, 0], long, 2 * H.half, cell, BLK, null, g);
      wall([H.x0, y, -H.half], [0, 0, 1], [1, 0, 0], UP, 2 * H.half, end - H.x0, flag, FLAT, (u, v) => hypot(H.x0 + v - V.x, u - H.half) > R + flag * 0.4, g);
      out.push(g);
      const bed = geometry(), p = (x, h, z) => pushVert(bed, x, h, z), w = H.half + 0.06, low = Y.base - 60, black = [0, 0, 0];
      for (let x = H.x0, n = (end - H.x0) / 6; x < end - 0.1; x += n) quad(bed, p(x, y - 0.05, -w), p(x + n, y - 0.05, -w), p(x + n, y - 0.05, w), p(x, y - 0.05, w), DARK, 0, 0, 1, 0);
      for (const q of [g, bed]) for (const f of q.faces) { let x = 0; for (const k of f.i) x += q.verts[k * 3]; const k = 1 - ease((x / f.i.length - H.x0) / (long - fade)), c = typeof f.color === "string" ? rgb(f.color) : f.color; f.color = [c[0] * k, c[1] * k, c[2] * k]; }
      out.push(bed);
      quad(bed, p(end, low, -w), p(end, low, w), p(end, y, w), p(end, y, -w), black, 0, 1, 0, 0);
      for (const s of [-1, 1]) quad(bed, p(end, low, s * w), p(V.x1, low, s * w), p(V.x1, y + H.tall + 0.1, s * w), p(end, y + H.tall + 0.1, s * w), black, 0, 0, 0, -s);
      quad(bed, p(V.x1, low, -w), p(V.x1, low, w), p(V.x1, y + H.tall + 0.1, w), p(V.x1, y + H.tall + 0.1, -w), black, 0, -1, 0, 0);
      quad(bed, p(end, y + H.tall + 0.1, -w), p(V.x1, y + H.tall + 0.1, -w), p(V.x1, y + H.tall + 0.1, w), p(end, y + H.tall + 0.1, w), black, 0, 0, -1, 0);
      quad(bed, p(end, low, -w), p(V.x1, low, -w), p(V.x1, low, w), p(end, low, w), black, 0, 0, 1, 0);
      // Its mouth: jambs and a lintel, and ice hung from that.
      const m = V.x + sqrt(R * R - H.half * H.half) - 0.1, high = V.wall - H.tall;
      for (const s of [-1, 1]) out.push(bevelBox({ w: 1.1, h: H.tall + 0.6, d: 1, color: "#2a2b31", bevel: 0.1, offset: { x: m, y: y + (H.tall + 0.6) / 2, z: s * (H.half + 0.45) } }));
      out.push(bevelBox({ w: 1.3, h: 1, d: 2 * H.half + 2.4, color: "#2a2b31", bevel: 0.1, offset: { x: m, y: y + H.tall + 0.5, z: 0 } }), box({ w: 0.4, h: high + 0.6, d: 2 * H.half + 3, color: "#0c0d0f", offset: { x: m + 1.5, y: y + H.tall + high / 2 + 0.3, z: 0 } }));
      // Its gate: flat uprights to a point, riveted across, all of iron pale enough to show against the dark behind.
      const iron = [], n = 13, step = 2 * H.half / n, PALE = "#59636f", tall = H.tall + 0.1;
      for (let i = 0; i < n; i++) {
        const z = -H.half + (i + 0.5) * step;
        iron.push(bevelBox({ w: 0.2, h: tall - 0.45, d: 0.26, color: PALE, bevel: 0.04, offset: { x: 0, y: (tall + 0.45) / 2, z } }), lathe({ profile: [[0, 0], [0.16, 0.5]], segments: 4, color: PALE }));
        iron[iron.length - 1] = moved(iron[iron.length - 1], 0, 0, z);
      }
      for (const h of [1.1, 3, 4.9, 6.8, 8.7]) {
        iron.push(bevelBox({ w: 0.14, h: 0.3, d: 2 * H.half, color: "#444d58", bevel: 0.03, offset: { x: -0.12, y: h, z: 0 } }));
        for (let i = 0; i < n; i++) iron.push(box({ w: 0.08, h: 0.13, d: 0.13, color: "#7f8b98", offset: { x: -0.22, y: h, z: -H.half + (i + 0.5) * step } }));
      }
      A.hallBars = moved(merge(...iron), H.bars, y, 0);
      for (let i = 0, n = lite ? 8 : 22; i < n; i++) spike(ice, m - 0.1 + (rand() - 0.5) * 0.7, y + H.tall + 0.1, (rand() * 2 - 1) * H.half, 0.09 + rand() * 0.09, -(0.4 + rand() * rand() * 1.5), rand, lite);
    }
    A.stone.push(...out);
    // The light in its floor: a ring wide of its middle with twelve short bars across it, a thin one near the wall, and
    // a small one where the die floats.
    const lit = (r0, r1, color, emissive) => A.glow.push(moved(lathe({ profile: [[r1, 0.022], [r0, 0.022]], segments: lite ? 32 : 72, color, emissive }), V.x, y, 0));
    lit(13.35, 13.65, "#56c6f9", 0.95); lit(26.2, 26.35, "#2f9cf0", 0.8); lit(1.5, 1.6, "#a6e4ff", 0.95);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; A.glow.push(moved(turnedY(box({ w: 0.12, h: 0.02, d: i % 3 ? 1.6 : 3.3, color: "#56c6f9", emissive: 0.9 }), a), V.x + sin(a) * 13.5, y + 0.016, cos(a) * 13.5)); }
    return finish(A, lite);
  };
  // A hut: a drum of coursed stone, ice in its courses, a door and two lit windows, and a snowed roof with a smoke hole.
  const hut = (h, rand) => {
    const out = [], glow = [], n = 14, wall = 2.3, rows = 6, r = h.r;
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const a = (i + (j & 1 ? 0.5 : 0)) / n * TAU, off = Math.atan2(sin(a), cos(a));
      if (abs(off) < 0.24 && j < 5) continue;
      const ice = rand() < 0.16;
      out.push(moved(turnedY(bevelBox({ w: TAU * r / n - 0.03, h: wall / rows - 0.02, d: 0.42, color: ice ? "#387fb3" : STONE[floor(rand() * 4)], bevel: 0.06, emissive: ice ? 0.35 : 0 }), a), sin(a) * (r - 0.2), (j + 0.5) * wall / rows, cos(a) * (r - 0.2)));
    }
    out.push(lathe({ profile: [[r + 0.62, wall - 0.1], [r + 0.66, wall + 0.12], [r * 0.8, wall + 0.95], [r * 0.42, wall + 1.6], [0.45, wall + 1.95], [0, wall + 1.95]], segments: 12, color: "#a3bacb" }), lathe({ profile: [[0, wall - 0.12], [r + 0.62, wall - 0.1]], segments: 12, color: "#2b333d" }),
      lathe({ profile: [[0.42, wall + 1.8], [0.46, wall + 2.35], [0.28, wall + 2.4], [0, wall + 2.4]], segments: 8, color: STONE[2] }));
    out.push(bevelBox({ w: 1.06, h: 1.86, d: 0.14, color: "#3a2a1e", bevel: 0.03, offset: { y: 0.93, z: r - 0.24 } }), ...[0.5, 1.35].map((y) => box({ w: 1.06, h: 0.08, d: 0.04, color: IRON, offset: { y, z: r - 0.15 } })), bevelBox({ w: 1.5, h: 0.26, d: 0.6, color: STONE[3], bevel: 0.05, offset: { y: 2, z: r - 0.2 } }));
    for (const a of [-0.95, 0.95]) {
      out.push(moved(turnedY(bevelBox({ w: 0.86, h: 0.86, d: 0.2, color: "#2f2018", bevel: 0.04 }), a), sin(a) * (r + 0.02), 1.3, cos(a) * (r + 0.02)));
      glow.push(moved(turnedY(merge(...[-1, 1].flatMap((x) => [-1, 1].map((y) => box({ w: 0.27, h: 0.27, d: 0.04, color: "#ffb35a", emissive: 0.95, offset: { x: x * 0.165, y: y * 0.165 } })))), a), sin(a) * (r + 0.13), 1.3, cos(a) * (r + 0.13)));
    }
    const place = (g) => moved(turnedY(g, h.turn), h.x, Y.base, h.z);
    return { stone: place(merge(...out)), glow: place(merge(...glow)) };
  };

  // ---------- the fires and the water ----------
  const BOWL_FIRE = 0.98;
  // A torch for the parapets of the flights over the bridge: an iron foot, its staff and the basket its fire sits in, the
  // fire's foot `TORCH_FIRE` up.
  const TORCH_FIRE = 0.62;
  const torch = cached(() => merge(...[[0.34, 0.07, 0], [0.12, 0.4, 0.07], [0.3, 0.06, 0.44], [0.4, 0.1, 0.52]].map(([w, h, y]) => bevelBox({ w, h, d: w, color: "#2c2a2e", bevel: 0.02, offset: { y: y + h / 2 } }))));
  const bowl = cached(() => merge(bevelBox({ w: 0.8, h: 0.18, d: 0.8, color: STONE[2], bevel: 0.05, offset: { y: 0.09 } }), bevelBox({ w: 0.52, h: 0.42, d: 0.52, color: STONE[0], bevel: 0.05, offset: { y: 0.38 } }),
    lathe({ profile: [[0.24, 0.58], [0.52, 0.78], [0.56, 0.96], [0.47, 0.96], [0.42, 0.88], [0, 0.88]], segments: 8, color: "#2a2f37" }), lathe({ profile: [[0.42, 0.89], [0, 0.94]], segments: 8, color: "#ff7a1a", emissive: 1 })));
  const waters = M.scopedMap();
  const water = (lite) => {
    if (waters.has(lite)) return waters.get(lite);
    const disc = (x, z, a, b, y, color) => {
      const g = geometry(), n = lite ? 20 : 40, c = pushVert(g, x, y, z);
      for (let i = 0, was = -1; i <= n; i++) { const t = i / n * TAU, k = pushVert(g, x + cos(t) * a, y, z + sin(t) * b); if (was >= 0) { toward(g, [c, was, k], rgb(color), 0.1, 0, 1, 0); g.faces[g.faces.length - 1].water = true; } was = k; }
      g.castShadow = false; g.glass = 0.62;
      return g;
    };
    const B = HALL.basin, out = [disc(POOL.x, 0, POOL.r + 0.5, POOL.r + 0.5, Y.water, "#0a3d5e"), disc(B.x, B.z, B.a, B.b, B.water, "#0a4a78")];
    waters.set(lite, out);
    return out;
  };

  const built = M.scopedMap();
  /** Builds the caves for a renderer kind a slice at a time (keep-halls-models.js `buildSteps`); once. */
  const steps = function* (lite, slice = null) {
    if (built.has(lite)) return built.get(lite);
    const pause = function* () { if (slice) yield* BL.buildTasks.pause(slice); };
    const out = { shaft: shaft(lite), areas: [], bars: null, hallBars: null };
    yield* pause();
    out.areas.push({ x0: POOL.x - POOL.r, x1: POOL.x + POOL.r, parts: yield* pool(lite, pause) });
    for (const make of [tunnel, halls, abyss, village, arena]) { yield* pause(); const a = yield* make(lite, pause); out.areas.push(a); if (a.bars) out.bars = a.bars; if (a.hallBars) out.hallBars = a.hallBars; }
    built.set(lite, out);
    return out;
  };
  const parts = (lite) => { const s = steps(lite); let r = s.next(); while (!r.done) r = s.next(); return r.value; };
  BL.keepBeneath = Object.freeze({ steps, parts, numeral, bowl, BOWL_FIRE, torch, TORCH_FIRE, ARENA_TORCHES, water, bedAt, coldDust, dieDust, risingDust, iceVault });
})();
