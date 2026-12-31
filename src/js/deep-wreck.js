// The Boating Accident: the wreck of "The Bailout" on the sand off the Deep's path, a find for a curious swimmer.
// A treasure galleon lies on its side with its hull stove in; its lifeboat sits upright beside it, full of the gold
// that officially went down with her. Tapping five clues (the wreck, the lifeboat, the coins, a drowned wallet and a
// skull) works out what happened and closes the case. The wreck is solid: a swimmer goes in through the breach or
// down the hatch, between the hold and the decks through the hatch alone, and the camera holds its side round the
// planks, sails and masts, easing round them rather than jumping.
//
// `build(root, camera, { canvas, tuckGuide })` is called from the Deep's enter, so every buffer exists before the first
// frame; `collide(p, dt)` after the swimmer moves, `place(dt)` after the scene places its camera, `update(t, here)` once a
// frame (`here` false while the sea is not drawn, which hides the wreck), `tap(x, y)` from the scene's tap (true when it was a find's), and `dispose()` from leave. `tuckGuide(on)` steps
// the Deep's swimming guide aside while the hunt is on.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const M = BL.models, H = BL.heroBody, DM = BL.deepModels, { createNode, addChild, removeChild } = BL.scene;
  const build = (root, cam, { canvas, tuckGuide }) => {
    const hash = (a, b, c) => { let n = Math.imul(a * 997 | 0, 374761393) + Math.imul(b * 991 | 0, 668265263) + Math.imul(c * 983 | 0, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const C = {
      plank: "#8a6a4a", plank2: "#7a5d40", dark: "#5c4632", inner: "#463626", algae: "#4f8f80", algae2: "#62a291", rot: "#5a5a48", deck: "#9a7c5a", deckDk: "#735a40",
      navy: "#2e4560", navyDk: "#24384f", navyIn: "#1f3148", gold: "#b8924e", goldDk: "#8a6c3a", verd: "#6f9a86", glass: "#f0c880", port: "#140f0b",
      sail: "#cfc4a4", sailBk: "#b5a882", stain: "#a3966f", rope: "#3a2c20", mast: "#62503c", chest: "#6b4426", coin: "#f0c24a", coinDk: "#c99628",
      silver: "#d4dae2", silverDk: "#98a2ae", barn: "#e2dccb", barnDk: "#9a9483",
      iron: "#3c4248", bronze: "#3b3f42", paper: "#ece0bc", char: "#2a2220", tile: "#fff6dc"
    };
    const fill = (c) => () => c;
    const geo = M.geometry(), loot = M.geometry();
    let tgt = geo;
    const add = (g) => { const b = tgt.verts.length / 3; for (let i = 0; i < g.verts.length; i++) tgt.verts.push(g.verts[i]); for (const f of g.faces) tgt.faces.push({ i: f.i.map((k) => k + b), color: f.color, emissive: f.emissive }); };
    const at = (g, x, y, z) => add(M.moved(g, x, y, z));
    const box = (w, h, d, color, x, y, z, emissive = 0) => at(M.box({ w, h, d, color, emissive }), x, y, z);
    const bev = (w, h, d, color, x, y, z) => at(M.bevelBox({ w, h, d, color }), x, y, z);
    // A round window: a gold rim round lit glass, facing +z (`face` 1), -z (-1) or -x ("x").
    const porthole = (x, y, z, face, r = 0.34) => {
      const rim = M.lathe({ profile: [[r, 0], [r + 0.13, 0], [r + 0.13, 0.1], [r, 0.1]], segments: 12, color: fill(C.gold) });
      const glass = M.lathe({ profile: [[0.001, 0], [r, 0], [r, 0.06], [0.001, 0.06]], segments: 12, color: fill(C.glass), emissive: 0.9 });
      for (const g of [rim, glass]) at(face === "x" ? M.turnedZ(g, Math.PI / 2) : M.turnedX(g, face * Math.PI / 2), x, y, z);
    };
    const lantern = (x, y, z, s = 1) => at(M.lathe({ profile: [[0.01, 0], [0.26 * s, 0.08 * s], [0.3 * s, 0.45 * s], [0.24 * s, 0.8 * s], [0.1 * s, 0.95 * s], [0.01, 1.08 * s]], segments: 8, color: (t) => t < 0.18 || t > 0.72 ? C.gold : C.glass, emissive: 0.9 }), x, y, z);
    // A gold rail with balusters, along x at z (or along z at x when `along` is "z").
    const rail = (a0, a1, y, c, along = "x") => {
      const len = Math.abs(a1 - a0), n = Math.max(2, Math.round(len / 0.55)), mid = (a0 + a1) / 2;
      if (along === "x") { box(len, 0.12, 0.14, C.gold, mid, y + 0.75, c); for (let i = 0; i <= n; i++) box(0.09, 0.7, 0.09, C.goldDk, a0 + (a1 - a0) * i / n, y + 0.38, c); }
      else { box(0.14, 0.12, len, C.gold, c, y + 0.75, mid); for (let i = 0; i <= n; i++) box(0.09, 0.7, 0.09, C.goldDk, c, y + 0.38, a0 + (a1 - a0) * i / n); }
    };

    // ---- the hull: stations from the stern (x -16) to the bow (+16), a profile from the keel to the rail ----
    const L0 = -16, L1 = 16, S = 48, K = 14;
    const u = (x) => (x - L0) / (L1 - L0);
    const beam = (x) => { const t = u(x); return 5 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.2 + 0.8 * t))), 0.5); };
    const deckY = (x) => { const t = u(x); return 2.6 + 0.9 * Math.pow(1 - t, 2) + 0.9 * Math.pow(t, 3); };
    const keelY = (x) => -4.2 + 2 * Math.pow(u(x), 5);
    // the half-width at height t up a section, apart from P, so the per-frame tests that ask it build nothing
    const halfW = (x, t) => beam(x) * Math.pow(Math.sin(t * Math.PI / 2), 0.6) * (1 - 0.12 * Math.max(0, (t - 0.7) / 0.3));
    const P = (x, t, side) => [x, keelY(x) + (deckY(x) - keelY(x)) * t, side * halfW(x, t)];
    const widthAtY = (x, y) => halfW(x, Math.max(0, Math.min(1, (y - keelY(x)) / (deckY(x) - keelY(x)))));
    const GUN = 0.2, HOLD = -2.4;
    // the drop hole: one shaft through the main deck and the gun deck, three hull sections long, its ladder to the hold
    const HX = 3, HZ = 0, HW = 1, HD = 1, HS0 = 27, HS1 = 29;
    // the gun cabinet on the gun deck: stood against the starboard side in place of one of its cannons (section 22),
    // its back to the planks and its doors to the middle of the deck; hx and hz are its half sizes along and across
    const CAB = (() => { const x = L0 + (L1 - L0) * 22.5 / S, d = 0.55, w = 1.5, h = 1.95, wall = Math.min(widthAtY(x, GUN), widthAtY(x, GUN + h)) - 0.06; return { x, z: wall - d / 2, d, w, h, hx: w / 2, hz: d / 2, s: 22 }; })();
    const BREACH = { x: -1, t: 0.44, rx: 6.2, rt: 0.3 };
    const breachAt = (x, t) => ((x - BREACH.x) / BREACH.rx) ** 2 + ((t - BREACH.t) / BREACH.rt) ** 2;
    // The hole is cut plank by plank: each strake on the port side snaps off at its own length, so the edge is staggered like smashed timber.
    const HOLES = Array.from({ length: K }, (_, k) => {
      const d = ((k + 0.5) / K - BREACH.t) / BREACH.rt;
      if (Math.abs(d) >= 1) return null;
      const half = BREACH.rx * Math.sqrt(1 - d * d) * (0.65 + 0.6 * hash(k, 1, 77)), off = (hash(k, 2, 77) - 0.5) * 1.6;
      return [BREACH.x + off - half, BREACH.x + off + half];
    });
    const inward = (p, d) => [p[0], p[1], p[2] + d];
    for (let s = 0; s < S; s++) {
      const x0 = L0 + (L1 - L0) * s / S, x1 = L0 + (L1 - L0) * (s + 1) / S, xm = (x0 + x1) / 2;
      for (let k = 0; k < K; k++) {
        const t0 = k / K, t1 = (k + 1) / K, tm = (t0 + t1) / 2;
        for (const side of [-1, 1]) {
          const hole = side < 0 ? HOLES[k] : null;
          const spans = hole ? [[x0, Math.min(x1, hole[0])], [Math.max(x0, hole[1]), x1]].filter(([a, b]) => b - a > 1e-4) : [[x0, x1]];
          if (!spans.length) continue;
          let col, back = C.inner;
          if (tm > 0.76) { col = k === K - 1 || k === 11 ? C.gold : (s >> 1) % 2 ? C.navy : C.navyDk; back = C.navyIn; }
          else if (k === 9) col = C.gold;
          else { col = (k + (s >> 2)) % 2 ? C.plank : C.plank2; if (k < 7 && hash(s, k, side) < 0.7 - k * 0.09) col = hash(k, s, 7) < 0.5 ? C.algae : C.algae2; else if (hash(s, k, side + 5) < 0.12) col = C.rot; }
          if (tm > 0.76 && hash(s, k, side + 11) < 0.18) col = C.verd;
          for (const [a, b] of spans) H.both(geo, [P(a, t0, side), P(b, t0, side), P(b, t1, side), P(a, t1, side)], col, back);
        }
      }
      // two rows of gun ports, each with a cannon run out and its lid hanging open
      if (s % 3 === 1 && s > 5 && s < 42) for (const side of [-1, 1]) for (const [tier, row] of [[0.6, 0], [0.86, 1]]) {
        if (row && s !== 10 && s !== 37) continue;
        if (side < 0 && breachAt(xm, tier) < 1.7) continue;
        const xx = xm + row * 0.55, c = P(xx, tier, side);
        for (const [pad, color, out] of [[0.12, C.dark, 0.05], [0, C.port, 0.09]]) {
          const a = 0.42 + pad, b = 0.36 + pad;
          H.poly(geo, [[c[0] - a, c[1] - b, c[2] + side * out], [c[0] + a, c[1] - b, c[2] + side * out], [c[0] + a, c[1] + b, c[2] + side * out], [c[0] - a, c[1] + b, c[2] + side * out]], color, [0, 0, side]);
        }
        const lid = hash(s, row, side + 21) < 0.25 ? 0.2 : 0.75;
        H.both(geo, [[c[0] - 0.5, c[1] + 0.5, c[2] + side * 0.1], [c[0] + 0.5, c[1] + 0.5, c[2] + side * 0.1], [c[0] + 0.5, c[1] + 0.5 + 0.9 * Math.cos(lid), c[2] + side * (0.1 + 0.9 * Math.sin(lid))], [c[0] - 0.5, c[1] + 0.5 + 0.9 * Math.cos(lid), c[2] + side * (0.1 + 0.9 * Math.sin(lid))]], row ? C.navyDk : C.plank2, C.inner);
        const droop = (hash(s, row, side + 31) - 0.3) * 0.35;
        at(M.turnedX(M.lathe({ profile: [[0.27, 0], [0.24, 0.5], [0.2, 1.5], [0.25, 1.55], [0.25, 1.75], [0.12, 1.78], [0.12, 1.5], [0.001, 1.5]], segments: 9, color: (t) => t > 0.85 ? C.verd : C.bronze }), side * (Math.PI / 2 + droop)), xx, c[1], c[2] - side * 0.7);
      }
      for (const [fi, y, col, bot] of [[0, deckY, C.deck, C.deckDk], [1, () => GUN, C.deckDk, C.inner], [2, () => HOLD, C.deckDk, C.inner]]) {
        const w = (x) => widthAtY(x, y(x)) - 0.05;
        if (w(x0) < 0.3 || w(x1) < 0.3) continue;
        // the main deck and the gun deck are open over the drop hole: two strips, one either side of it
        const zs = fi < 2 && s >= HS0 && s <= HS1 ? [[-w(x0), HZ - HD, -w(x1), HZ - HD], [HZ + HD, w(x0), HZ + HD, w(x1)]] : [[-w(x0), w(x0), -w(x1), w(x1)]];
        for (const [a0, b0, a1, b1] of zs) {
          const q = [[x0, y(x0), a0], [x0, y(x0), b0], [x1, y(x1), b1], [x1, y(x1), a1]];
          H.poly(geo, q, s % 2 ? col : H.shade(col, 0.92), [0, 1, 0]); H.poly(geo, q.slice().reverse(), bot, [0, -1, 0]);
        }
      }
      for (const side of [-1, 1]) {
        const a = P(x0, 1, side), b = P(x1, 1, side);
        H.both(geo, [a, b, [b[0], b[1] + 0.9, b[2]], [a[0], a[1] + 0.9, a[2]]], C.navy, C.navyIn);
        H.both(geo, [[a[0], a[1] + 0.9, a[2]], [b[0], b[1] + 0.9, b[2]], [b[0], b[1] + 1.02, b[2] * 0.97], [a[0], a[1] + 1.02, a[2] * 0.97]], C.gold, C.gold);
      }
    }
    const transom = [];
    for (let k = 0; k <= K; k++) transom.push(P(L0, k / K, 1));
    for (let k = K; k >= 0; k--) transom.push(P(L0, k / K, -1));
    H.both(geo, transom, C.navyDk, C.navyIn);
    // ---- the breach: splintered plank ends with their raw thickness, some stove in, the ribs behind (a few snapped), cracks running out ----
    const FRESH = "#a88560", FRESH2 = "#8f6e4c", RIB = "#4f3c2a", CRACK = "#1a130d";
    for (let k = 0; k < K; k++) {
      const hole = HOLES[k];
      if (!hole) continue;
      const t0 = k / K, t1 = (k + 1) / K, tm = (t0 + t1) / 2, col = (k + 3) % 2 ? C.plank : C.plank2;
      for (const [e, dir] of [[hole[0], 1], [hole[1], -1]]) {
        const j1 = 0.15 + hash(k, dir, 80) * 0.5, j2 = 0.1 + hash(k, dir, 81) * 0.55;
        H.both(geo, [P(e, t0, -1), P(e + dir * j1, t0, -1), P(e + dir * j1 * 0.45, tm, -1), P(e, tm, -1)], col, C.inner);
        H.both(geo, [P(e, tm, -1), P(e + dir * j2 * 0.4, tm, -1), P(e + dir * j2, t1, -1), P(e, t1, -1)], col, C.inner);
        H.both(geo, [P(e, t0, -1), P(e, t1, -1), inward(P(e, t1, -1), 0.2), inward(P(e, t0, -1), 0.2)], FRESH, FRESH2);
        if (hash(k, dir, 82) < 0.45) {
          const len = 0.8 + hash(k, dir, 83) * 0.9, b0 = P(e, t0 + 0.004, -1), b1 = P(e, t1 - 0.004, -1), twist = (hash(k, dir, 84) - 0.5) * 0.3;
          const tip = (p, dy) => [p[0] + dir * len * 0.55, p[1] + dy + twist, p[2] + len * 0.8];
          H.both(geo, [b0, b1, tip(b1, -0.05), tip(b0, 0.08)], FRESH2, col);
        }
      }
    }
    for (let x = BREACH.x - BREACH.rx + 0.6; x < BREACH.x + BREACH.rx; x += 1.15) {
      const tA = BREACH.t - BREACH.rt - 0.06, snapped = hash(Math.round(x * 10), 1, 85) < 0.35, tB = snapped ? BREACH.t + (hash(Math.round(x * 10), 2, 85) - 0.6) * BREACH.rt : BREACH.t + BREACH.rt + 0.06;
      add(M.tube({ path: (t) => { const p = P(x, tA + (tB - tA) * t, -1); return { x: p[0], y: p[1], z: p[2] + 0.32 }; }, radius: () => 0.16, rings: 8, segments: 4, colorFn: () => RIB }));
      if (snapped) { const p = P(x, tB, -1); at(M.turnedZ(M.lathe({ profile: [[0.16, 0], [0.1, 0.2], [0.02, 0.38]], segments: 4, color: fill(FRESH2) }), (hash(Math.round(x * 10), 3, 85) - 0.5) * 0.8), p[0], p[1], p[2] + 0.32); }
    }
    for (let c = 0; c < 9; c++) {
      const ks = HOLES.map((h, k) => h ? k : -1).filter((k) => k >= 0), k = ks[Math.floor(hash(c, 1, 86) * ks.length)], dir = hash(c, 2, 86) < 0.5 ? -1 : 1;
      let x = dir < 0 ? HOLES[k][0] : HOLES[k][1], t = (k + 0.3 + hash(c, 3, 86) * 0.4) / K;
      const steps = 4 + Math.floor(hash(c, 4, 86) * 6);
      for (let i = 0; i < steps; i++) {
        const nx = x + dir * (0.35 + hash(c, i, 87) * 0.4), nt = Math.max(0.02, Math.min(0.74, t + (hash(c, i, 88) - 0.5) * 0.9 / K)), w = 0.012 * (1 - i / steps) + 0.004;
        H.both(geo, [inward(P(x, t - w, -1), -0.03), inward(P(nx, nt - w, -1), -0.03), inward(P(nx, nt + w, -1), -0.03), inward(P(x, t + w, -1), -0.03)], CRACK, CRACK);
        x = nx; t = nt;
      }
    }
    // barnacles crusted in clumps over the hull, thickest low down, years on the seabed
    const BARN_TONES = [["#7d735c", "#565041"], ["#6f7262", "#4c5045"], ["#857a66", "#5d5547"], ["#6a6553", "#47443a"], ["#5f6b5d", "#414b41"]];
    const barnacle = (r, tone) => { const [side, top] = BARN_TONES[tone]; const g = M.lathe({ profile: [[r, 0], [r * 0.72, r * 0.75], [r * 0.42, r * 0.95], [r * 0.3, r * 0.7], [0.01, r * 0.62]], segments: 5, color: (t) => t > 0.7 ? top : side }); for (const f of g.faces) f.emissive = 0.06; return g; };
    const BARN = [0.12, 0.17, 0.23, 0.3];
    for (let c = 0; c < 90; c++) {
      const side = hash(c, 1, 41) < 0.5 ? -1 : 1, cx = L0 + 1 + hash(c, 2, 41) * (L1 - L0 - 2), ct = 0.3 + hash(c, 3, 41) * 0.62;
      for (let i = 0; i < 8; i++) {
        const x = cx + (hash(c, i, 42) - 0.5) * 1.6, t = Math.min(0.95, Math.max(0.03, ct + (hash(c, i, 43) - 0.5) * 0.12));
        if (x < L0 + 0.3 || x > L1 - 0.3 || (side < 0 && breachAt(x, t) < 1.25) || (Math.abs(x - 7) < 4.4 && t > 0.7)) continue;
        const p = P(x, t, side), lean = Math.atan2(p[1] - P(x, Math.max(0, t - 0.05), side)[1], Math.abs(p[2] - P(x, Math.max(0, t - 0.05), side)[2]) + 1e-3);
        at(M.turnedX(barnacle(BARN[Math.floor(hash(c, i, 44) * 4)], Math.floor(hash(c, i, 46) * 5)), side * (Math.PI / 2 + (Math.PI / 2 - lean) * 0.6)), p[0], p[1], p[2]);
      }
    }
    for (let i = 0; i < 40; i++) {
      const z = (hash(i, 5, 45) - 0.5) * 2 * beam(L0) * 0.9, k = hash(i, 6, 45);
      if (k * 0.8 > 0.45 && k * 0.8 < 0.8) continue;
      at(M.turnedZ(barnacle(BARN[Math.floor(hash(i, 7, 45) * 4)], Math.floor(hash(i, 8, 46) * 5)), Math.PI / 2), L0 - 0.02, keelY(L0) + (deckY(L0) - keelY(L0)) * k * 0.8, z);
    }

    // ---- the sterncastle: three tiers stepped up, navy and gold, round windows, galleries and quarter turrets ----
    const castleRoom = (x0, x1, y0, h, hw, door) => {
      const cx = (x0 + x1) / 2, len = x1 - x0;
      box(len, 0.2, hw * 2 + 0.2, C.navyDk, cx, y0 + h, 0);
      box(len + 0.3, 0.22, hw * 2 + 0.5, C.gold, cx, y0 + h + 0.15, 0);
      for (const side of [-1, 1]) {
        box(len, h, 0.2, C.navy, cx, y0 + h / 2, side * hw);
        box(len, 0.18, 0.26, C.gold, cx, y0 + 0.12, side * hw);
        if (len > 4) porthole(cx, y0 + h * 0.55, side * (hw + 0.1), side);
      }
      box(0.2, h, hw * 2, C.navy, x0, y0 + h / 2, 0);
      if (door) {
        const dw = 1.4;
        for (const side of [-1, 1]) box(0.2, h, hw - dw / 2, C.navy, x1, y0 + h / 2, side * (dw / 2 + (hw - dw / 2) / 2));
        box(0.2, h * 0.3, dw, C.navy, x1, y0 + h * 0.85, 0); box(0.26, 0.16, dw + 0.3, C.gold, x1, y0 + h * 0.7, 0);
      } else box(0.2, h, hw * 2, C.navy, x1, y0 + h / 2, 0);
      rail(x0, x1, y0 + h + 0.25, -hw); rail(x0, x1, y0 + h + 0.25, hw);
    };
    const sy = deckY(-12), hw1 = widthAtY(-12, sy) - 0.2;
    castleRoom(-16, -8.5, sy, 3, hw1, true);
    castleRoom(-16, -11.5, sy + 3.2, 2.6, hw1 - 0.4, true);
    castleRoom(-16, -13.8, sy + 6, 2.1, hw1 - 0.9, false);
    for (const [y, n] of [[sy + 1.5, 3], [sy + 4.5, 2]]) for (let i = 0; i < n; i++) porthole(-16.12, y, (i - (n - 1) / 2) * 1.5, "x", 0.42);
    for (const [y, hw] of [[sy, hw1], [sy + 3.2, hw1 - 0.4]]) { box(1.2, 0.18, hw * 2 + 0.4, C.navyDk, -16.7, y + 0.05, 0); rail(-hw, hw, y + 0.1, -17.2, "z"); }
    at(M.turnedZ(M.lathe({ profile: [[0.001, 0], [1.2, 0], [1.2, 0.12], [0.001, 0.12]], segments: 20, color: fill(C.gold), emissive: 0.3 }), Math.PI / 2), -16.2, sy - 1.3, 0);
    for (const side of [-1, 1]) {
      const tz = side * (beam(-14.5) + 0.2);
      at(M.lathe({ profile: [[0.01, -2.2], [0.9, -1.6], [1.15, -0.6], [1.15, 4.2], [1.3, 4.3], [0.9, 5], [0.01, 5.6]], segments: 10, color: (t) => t > 0.82 ? C.gold : t < 0.18 ? C.goldDk : C.navy }), -14.4, sy, tz);
      for (const y of [2.8]) porthole(-14.4, sy + y, tz + side * 1.12, side, 0.3);
    }
    for (const z of [-2.4, 0, 2.4]) lantern(-15.4, sy + 8.4, z, 1.5);
    // ---- the forecastle: two tiers and a gilded beakhead ----
    const fy = deckY(12), hwf = widthAtY(12, fy) - 0.25;
    castleRoom(9.5, 15, fy, 2.4, hwf, false);
    castleRoom(11, 14.5, fy + 2.6, 1.8, hwf - 0.5, false);
    add(M.tube({ path: (t) => ({ x: 15.6 + t * 4.4, y: fy - 0.6 + t * 1.2, z: 0 }), radius: (t) => 0.7 - t * 0.45, rings: 6, segments: 8, colorFn: (t) => t > 0.8 ? C.gold : C.navy }));
    at(M.lathe({ profile: [[0.01, 0], [0.55, 0.3], [0.65, 1.1], [0.45, 1.8], [0.01, 2.1]], segments: 10, color: fill(C.gold), emissive: 0.25 }), 20.2, fy - 0.2, 0);
    // ---- masts, tops and yards; tattered sails, the main course with an orange ₿; a black ₿ pennant ----
    // Sails rotted and ripped: long jagged tears running down from near the yard, a hole or two, and the foot shredded
    // into hanging tongues. `rips(seed, guard)` gives a test for whether the cloth is still there at (u, v), both 0..1
    // across and down; `guard(u, v)` marks cloth that must stay whole (the main course's emblem).
    const rips = (seed, guard = () => false) => {
      const hs = (k) => hash(seed, 17, 900 + k), tears = [];
      for (let t = 0; t < 1 + (hs(0) < 0.65 ? 1 : 0); t++) {
        let x0 = 0.08 + hs(1 + t * 5) * 0.84;
        if (guard(x0, 0.5)) x0 = x0 < 0.5 ? 0.1 + hs(9) * 0.1 : 0.8 + hs(9) * 0.1;
        tears.push([x0, 0.04 + hs(2 + t * 5) * 0.25, x0 + (hs(3 + t * 5) - 0.5) * 0.35, 0.7 + hs(4 + t * 5) * 0.4]);
      }
      const blob = hs(20) < 0.6 ? [0.15 + hs(21) * 0.7, 0.25 + hs(22) * 0.45, 0.07 + hs(23) * 0.07] : null;
      return (u, v, i, j) => {
        if (guard(u, v)) return true;
        const jag = (hash(i, j, seed + 31) - 0.5) * 0.03;
        // the foot: tongues of cloth of every length hanging down
        if (v > 0.96 - (0.04 + 0.3 * Math.pow(Math.abs(Math.sin(u * 9 + hs(30) * 6)), 3) + hash(i, seed, 32) * 0.1)) return false;
        for (const [x0, y0, x1, y1] of tears) {
          const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((u - x0) * dx + (v - y0) * dy) / l2));
          if (Math.hypot(u - x0 - dx * t, v - y0 - dy * t) < 0.012 + Math.sin(Math.PI * t) * 0.045 + jag) return false;
        }
        if (blob && Math.hypot((u - blob[0]) * 1.4, v - blob[1]) < blob[2] + jag * 2) return false;
        return true;
      };
    };
    let mainSail = null, lateenPt = null;
    const backSails = [], SAILS = [];
    const MASTS = [{ x: -13.4, h: 17, w: 0.5, lateen: true }, { x: -8, h: 27, yards: [0.36, 0.62, 0.84], w: 0.7 }, { x: 0.5, h: 38, yards: [0.3, 0.56, 0.78, 0.93], w: 1, mark: true }, { x: 9.5, h: 32, yards: [0.33, 0.6, 0.82], w: 0.86 }];
    for (const [mi, m] of MASTS.entries()) {
      const base = deckY(m.x), r0 = 0.35 + m.w * 0.35;
      at(M.lathe({ profile: [[r0, 0], [r0 * 0.88, m.h * 0.55], [r0 * 0.62, m.h * 0.56], [r0 * 0.5, m.h * 0.82], [r0 * 0.36, m.h * 0.83], [r0 * 0.28, m.h]], segments: 10, color: fill(C.mast) }), m.x, base - 0.6, 0);
      const top = base + m.h * 0.55, top2 = base + m.h * 0.82;
      for (const [ty, tr] of [[top, 1.4 + m.w], [top2, 0.8 + m.w * 0.5]]) {
        at(M.lathe({ profile: [[0.01, 0], [tr, 0], [tr, 0.3], [0.01, 0.3]], segments: 14, color: fill(C.navyDk) }), m.x, ty, 0);
        at(M.lathe({ profile: [[tr - 0.08, 0.3], [tr, 0.3], [tr, 1], [tr - 0.08, 1]], segments: 14, color: (t) => t > 0.55 ? C.gold : C.navy }), m.x, ty, 0);
      }
      if (m.lateen) {
        add(M.tube({ path: (t) => ({ x: m.x - 4 + t * 8, y: base + 3 + t * 10, z: 0.4 }), radius: () => 0.16, rings: 4, segments: 6, colorFn: () => C.mast }));
        const cloth = rips(mi * 11 + 3);
        for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
          if (!cloth((i + 0.5) / 12, (j + 0.5) / 8, i, j)) continue;
          const pt = lateenPt = (a, b) => { const along = a / 12, down = b / 8, tx = m.x - 4 + along * 8, ty = base + 3 + along * 10; return [tx + down * (m.x - 1 - tx) * 0.9, ty - down * (ty - base - 1.5) * (1 - along * 0.2), 0.6 + Math.sin(Math.PI * along) * Math.sin(Math.PI * down) * 0.8]; };
          H.both(geo, [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], C.sail, C.sailBk);
        }
      } else for (const [yi, f] of m.yards.entries()) {
        const yh = base + m.h * f, len = (14 - yi * 3.2) * m.w;
        add(M.tube({ path: (t) => ({ x: m.x + 0.4, y: yh + Math.sin(t * Math.PI) * 0.3, z: (t - 0.5) * len }), radius: (t) => 0.26 - Math.abs(t - 0.5) * 0.22, rings: 6, segments: 6, colorFn: () => C.mast }));
        for (const side of [-1, 1]) at(M.lathe({ profile: [[0.01, 0], [0.18, 0.1], [0.01, 0.3]], segments: 6, color: fill(C.gold) }), m.x + 0.4, yh - 0.1, side * len / 2);
        const drop = yi === 0 ? Math.min(yh - base - 1.6, 9 * m.w) : (m.h * (f - m.yards[yi - 1])) - 0.7, NX = 18, NY = 14, half = len * 0.45;
        const bulgeAt = (a, b) => 1.4 * m.w * Math.sin(Math.PI * a / NX) * Math.sin(Math.PI * Math.min(1, b / NY + 0.08));
        if (m.mark && yi === 0) mainSail = { x0: m.x + 0.6, top: yh - 0.3, drop, half, NX, NY, bulgeAt };
        SAILS.push({ x0: m.x + 0.6, top: yh - 0.3, drop, half, NX, NY, bulgeAt });
        // the main course keeps whole the round field its emblem is painted on (3.6 m round a point 0.46 of the way down)
        const field = m.mark && yi === 0 ? (u, v) => Math.hypot((u - 0.5) * 2 * half, (v - 0.46) * drop - 0.5) < 3.8 : undefined;
        const cloth = rips(mi * 11 + yi, field);
        if (mi === 1) backSails.push({ x0: m.x + 0.6, top: yh - 0.3, drop, half, NX, NY, bulgeAt, cloth });
        for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
          if (!cloth((i + 0.5) / NX, (j + 0.5) / NY, i, j)) continue;
          const pt = (a, b) => [m.x + 0.6 + bulgeAt(a, b), yh - 0.3 - drop * b / NY, -half + 2 * half * a / NX];
          H.both(geo, [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], hash(i >> 1, j >> 1, mi + yi) < 0.14 ? C.stain : C.sail, C.sailBk);
        }
      }
      for (const side of [-1, 1]) for (let r = 0; r < 5; r++) {
        const a = P(m.x - 2 + r, 1, side);
        add(M.tube({ path: (t) => ({ x: a[0] + (m.x - a[0]) * t, y: a[1] + 1 + (top - a[1] - 1) * t, z: a[2] * (1 - t) + side * (1.3 + m.w) * t }), radius: () => 0.045, rings: 1, segments: 4, colorFn: () => C.rope }));
      }
      if (mi > 0 && mi < 3) { const n = MASTS[mi + 1]; add(M.tube({ path: (t) => ({ x: m.x + (n.x - m.x) * t, y: base + m.h * 0.95 - t * (m.h * 0.95 - n.h * 0.5), z: 0 }), radius: () => 0.05, rings: 1, segments: 4, colorFn: () => C.rope })); }
      if (m.mark) {
        const tt = base + m.h - 0.2;
        H.both(geo, [[m.x, tt, 0], [m.x - 4.4, tt - 0.6, 0], [m.x - 4.1, tt - 2.6, 0], [m.x, tt - 2.9, 0]], "#16161a", "#16161a");
      }
    }
    add(M.tube({ path: (t) => ({ x: 15.6 + t * 11, y: deckY(15) + 0.6 + t * 6, z: 0 }), radius: (t) => 0.42 - t * 0.26, rings: 6, segments: 8, colorFn: () => C.mast }));
    add(M.tube({ path: (t) => ({ x: 25 - t * 15.5, y: deckY(15) + 5.6 + t * (32 * 0.95 - 3), z: 0 }), radius: () => 0.06, rings: 1, segments: 4, colorFn: () => C.rope }));

    tgt = loot;
    // ---- inside: the hold (treasure and the ways coins are lost), the gun deck, the captain's cabin, the chart room ----
    const RGB = BL.math.hexToRgb, mixC = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    // Real coins: small and thin, a raised rim round a sunken face, in a few tones of gold and of silver.
    const GOLDS = ["#f2c94c", "#e3b23c", "#d9a632", "#f6d872"], SILVERS = ["#e1e6ec", "#c6cdd6", "#b3bcc6", "#eef1f4"];
    let coinN = 0;
    // A coin as it reads close up: a round milled edge, a raised rim, a sunken field and a stamped boss in the middle,
    // the raised parts catching the light and the low parts darker.
    const hex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
    // `cheap` for coins half hidden under others in a heap: a plain disc of 16 faces in place of the 40 of a struck coin,
    // its edge and face in the same colours, so it passes in a pile and the coins in view keep their detail
    const coinGeo = (r = 0.1, ag = false, cheap = false) => {
      const c = RGB((ag ? SILVERS : GOLDS)[Math.floor(hash(coinN++, 31, 7) * 4)]), lit = hex(mixC(c, [255, 250, 225], 0.3)), mid = hex(c), low = hex(mixC(c, [60, 40, 10], 0.28)), edge = hex(mixC(c, [40, 30, 10], 0.42));
      if (cheap) return M.lathe({ profile: [[r, 0], [r, 0.032], [0.001, 0.034]], segments: 8, color: (t) => t < 0.5 ? edge : lit, emissive: 0.3 });
      // edge, bright rim, the step down, and a shallow cone for the field that rises to a stamp in the middle
      const band = [edge, lit, low, mid];
      return M.lathe({ profile: [[r, 0], [r, 0.032], [r * 0.82, 0.034], [r * 0.78, 0.025], [0.001, 0.033]], segments: 10, color: (t) => band[Math.min(3, Math.round(t * 4))], emissive: 0.3 });
    };
    // A coin lying on a slope: tipped `tilt` toward bearing `a`, with a little scatter.
    const lying = (g, a, tilt, i) => M.turnedY(M.turnedX(g, tilt + (hash(i, 41, 3) - 0.5) * 0.9), Math.PI / 2 - a + (hash(i, 42, 3) - 0.5) * 0.6);
    // A heap of coins: a dull buried core, its slopes covered in coins lying every which way; `ag` is the share of silver.
    let pileN = 0;
    const pile = (x, y, z, r, h, ag, n, put = at) => {
      const seed = ++pileN * 17;
      put(M.lathe({ profile: [[r * 0.95, 0], [r * 0.66, h * 0.42], [r * 0.3, h * 0.82], [0.01, h * 0.96]], segments: 12, color: fill(ag > 0.5 ? "#69727c" : "#7a581c"), emissive: 0.05 }), x, y - 0.04, z);
      const slope = Math.atan2(h, r);
      for (let i = 0; i < n; i++) {
        const a = hash(i, 1, seed) * Math.PI * 2, f = Math.sqrt(hash(i, 2, seed)) * 1.08, rr = r * f, hh = Math.max(0, h * (1 - Math.pow(Math.min(1, f), 0.85)));
        put(lying(coinGeo(0.09 + hash(i, 3, seed) * 0.03, hash(i, 4, seed) < ag, f < 0.85), a, f > 1 ? hash(i, 5, seed) * 0.3 : slope, i + seed), x + Math.cos(a) * rr, y + hh + 0.01, z + Math.sin(a) * rr);
      }
    };
    // A barrel of staves bound in rusted iron hoops; open ones are gold to the brim.
    const WOODS = ["#7b5a3a", "#6c4e33", "#846141", "#5f452e"].map(RGB), HOOP = RGB("#4a3a30"), SLIME = RGB("#4b6b55");
    let barrelN = 0;
    const barrelGeo = (open) => {
      const g = M.geometry(), seed = ++barrelN * 13, NS = 14, NR = 9, HB = 1.2, rAt = (y) => 0.42 + 0.11 * Math.sin(Math.PI * y / HB);
      for (let s = 0; s < NS; s++) {
        const a0 = s / NS * Math.PI * 2, a1 = (s + 1) / NS * Math.PI * 2, wood = WOODS[Math.floor(hash(s, 1, seed) * 4)];
        for (let k = 0; k < NR; k++) {
          const y0 = HB * k / NR, y1 = HB * (k + 1) / NR, ym = (y0 + y1) / 2;
          const hoop = [0.1, 0.27, 0.93, 1.1].some((h) => Math.abs(ym - h) < 0.07), out = hoop ? 0.025 : 0;
          const r0 = rAt(y0) + out, r1 = rAt(y1) + out;
          const v = [[a0, y0, r0], [a1, y0, r0], [a1, y1, r1], [a0, y1, r1]].map(([a, y, r]) => M.pushVert(g, Math.cos(a) * r, y, Math.sin(a) * r));
          const col = hoop ? HOOP : ym < 0.4 && hash(s, k, seed + 1) < 0.5 ? mixC(wood, SLIME, 0.55) : mixC(wood, [0, 0, 0], hash(s, k, seed + 2) * 0.15);
          M.face(g, [v[0], v[3], v[2], v[1]], col, { emissive: 0.08 });
          // the inside of the stave too, darker, so a barrel seen into from its open end is never see-through
          M.face(g, [v[0], v[1], v[2], v[3]], mixC(wood, [0, 0, 0], 0.45), { emissive: 0.04 });
        }
      }
      // and a solid bottom, its head seen from both sides
      const bottom = M.lathe({ profile: [[0.001, 0.03], [rAt(0.03) - 0.01, 0.03]], segments: NS, color: fill("#4a3622") }), bottomIn = M.lathe({ profile: [[rAt(0.03) - 0.01, 0.031], [0.001, 0.031]], segments: NS, color: fill("#3a2a1a") });
      const parts = [g, bottom, bottomIn, M.lathe({ profile: [[0.42, HB], [0.36, HB], [0.36, HB - 0.08]], segments: NS, color: fill("#4f3a26") })];
      if (open) {
        parts.push(M.lathe({ profile: [[0.37, HB - 0.08], [0.3, HB + 0.04], [0.15, HB + 0.12], [0.01, HB + 0.15]], segments: 12, color: fill("#6e4f18"), emissive: 0.04 }));
        for (let i = 0; i < 24; i++) { const a = hash(i, 6, seed) * Math.PI * 2, f = Math.sqrt(hash(i, 7, seed)) * 0.36; parts.push(M.moved(lying(coinGeo(0.09, hash(i, 8, seed) < 0.3, f < 0.26), a, f * 0.5, i + seed), Math.cos(a) * f, HB + 0.15 * (1 - f / 0.36) + 0.01, Math.sin(a) * f)); }
      } else parts.push(M.lathe({ profile: [[0.36, HB - 0.06], [0.001, HB - 0.06]], segments: NS, color: fill("#5c4632") }));
      return M.merge(...parts);
    };
    const barrel = (x, y, z, open, turn = 0) => at(M.turnedY(barrelGeo(open), turn), x, y, z);
    // A barrel on its side, its head stove in and coins running out of it along the floor.
    const spilledBarrel = (x, y, z, turn, put = at) => {
      put(M.turnedY(M.turnedZ(barrelGeo(true), -Math.PI / 2), turn), x, y + 0.42, z);
      const dx = Math.cos(-turn), dz = Math.sin(-turn);
      for (let i = 0; i < 40; i++) { const f = 1.3 + Math.pow(hash(i, 1, 55), 0.7) * 2.2, side = (hash(i, 2, 55) - 0.5) * (0.5 + f * 0.5); put(lying(coinGeo(0.09 + hash(i, 3, 55) * 0.03, hash(i, 4, 55) < 0.3), hash(i, 5, 55) * 6.3, hash(i, 6, 55) * 0.25, i), x + dx * f - dz * side, y + 0.03, z + dz * f + dx * side); }
    };
    // A treasure chest: a planked body under a rounded lid, gilt straps, corner brackets and a lock plate; open ones
    // spill coins over the front, strings of pearls and a few jewels among them.
    const CW = RGB("#6b4426"), CW2 = RGB("#5a381f"), GILT = RGB("#b8924e");
    let chestN = 0;
    const chestGeo = (open) => {
      const seed = ++chestN * 29, W = 1.3, D = 0.85, HB = 0.62, R = D / 2, parts = [];
      parts.push(M.bevelBox({ w: W, h: HB, d: D, color: C.chest, offset: { y: HB / 2 } }));
      for (const yy of [0.2, 0.41]) for (const zz of [-1, 1]) parts.push(M.box({ w: W - 0.02, h: 0.025, d: 0.02, color: "#3e2814", offset: { y: yy, z: zz * (D / 2 + 0.005) } }));
      parts.push(M.box({ w: W + 0.05, h: 0.09, d: D + 0.05, color: C.gold, offset: { y: 0.045 } }), M.box({ w: W + 0.04, h: 0.07, d: D + 0.04, color: C.gold, offset: { y: HB - 0.035 } }));
      for (const xs of [-0.42, 0.42]) parts.push(M.box({ w: 0.1, h: HB, d: D + 0.04, color: C.gold, offset: { x: xs, y: HB / 2 } }));
      for (const xs of [-1, 1]) for (const zs of [-1, 1]) parts.push(M.box({ w: 0.14, h: 0.2, d: 0.14, color: C.goldDk, offset: { x: xs * (W / 2 - 0.05), y: 0.12, z: zs * (D / 2 - 0.05) } }));
      parts.push(M.box({ w: 0.24, h: 0.28, d: 0.04, color: C.gold, offset: { y: HB - 0.12, z: D / 2 + 0.02 } }), M.box({ w: 0.05, h: 0.1, d: 0.02, color: "#120c08", offset: { y: HB - 0.14, z: D / 2 + 0.045 } }));
      // the lid, built with its hinge at the origin so it can swing back
      const lid = M.geometry(), NA = 8, arch = (i, r) => { const th = Math.PI * i / NA; return [r * Math.sin(th) * 0.75, R + r * Math.cos(th)]; };
      const band = (x0, x1, r, col, ends) => {
        for (let i = 0; i < NA; i++) {
          const [y0, z0] = arch(i, r), [y1, z1] = arch(i + 1, r);
          const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]].map((p) => M.pushVert(lid, ...p));
          M.face(lid, [v[0], v[1], v[2], v[3]], col === CW ? (i % 2 ? CW : CW2) : col, { emissive: 0.1 });
        }
        if (ends) for (const xe of [x0, x1]) { const c = M.pushVert(lid, xe, 0, R), ring = []; for (let i = 0; i <= NA; i++) { const [y, z] = arch(i, r); ring.push(M.pushVert(lid, xe, y, z)); } for (let i = 0; i < NA; i++) M.face(lid, xe === x0 ? [c, ring[i + 1], ring[i]] : [c, ring[i], ring[i + 1]], CW2, { emissive: 0.1 }); }
      };
      band(-W / 2, W / 2, R, CW, true);
      for (const xs of [-0.42, 0.42]) band(xs - 0.05, xs + 0.05, R + 0.02, GILT, false);
      for (let i = 0; i < NA; i++) if (i === 0 || i === NA - 1) { const [y0, z0] = arch(i, R + 0.015), [y1, z1] = arch(i + 1, R + 0.015); const v = [[-W / 2 - 0.01, y0, z0], [W / 2 + 0.01, y0, z0], [W / 2 + 0.01, y1, z1], [-W / 2 - 0.01, y1, z1]].map((p) => M.pushVert(lid, ...p)); M.face(lid, v, GILT, { emissive: 0.1 }); }
      parts.push(M.moved(open ? M.turnedX(lid, -1.95) : lid, 0, HB, -R));
      if (open) {
        const mound = M.lathe({ profile: [[0.5, HB - 0.06], [0.42, HB + 0.1], [0.22, HB + 0.2], [0.01, HB + 0.24]], segments: 12, color: fill("#6e4f18"), emissive: 0.04 });
        for (let i = 0; i < mound.verts.length; i += 3) { mound.verts[i] *= 1.15; mound.verts[i + 2] *= 0.78; }
        parts.push(mound);
        for (let i = 0; i < 48; i++) { const a = hash(i, 1, seed) * Math.PI * 2, f = Math.sqrt(hash(i, 2, seed)); parts.push(M.moved(lying(coinGeo(0.09, hash(i, 3, seed) < 0.3, f < 0.7), a, f * 0.6, i + seed), Math.cos(a) * f * 0.55, HB + 0.24 * (1 - f) + 0.02, Math.sin(a) * f * 0.33)); }
        for (let i = 0; i < 10; i++) parts.push(M.moved(lying(coinGeo(0.1, hash(i, 4, seed) < 0.3), Math.PI / 2, 0.3, i), (hash(i, 5, seed) - 0.5) * 1.1, 0.012, D / 2 + 0.15 + hash(i, 6, seed) * 0.5));
        // jewellery spilling out: strands of pearls and gold chains from the heap over the rim, down the front and pooling
        // on the floor, a pendant on each chain, cut gems in every colour among the coins and on the floor, and gold rings
        const PEARLS = ["#f4eee2", "#efe3cf", "#f3ddd6", "#e8e6df"], GEMS = ["#c0283a", "#1f9a5a", "#2a52c8", "#8a3fc0", "#e8a33a", "#d63c8a", "#3fb8c8"];
        const pearl = (r, c, seg = 6) => M.lathe({ profile: [[0.001, -r], [r * 0.87, -r * 0.5], [r * 0.87, r * 0.5], [0.001, r]], segments: seg, color: fill(c), emissive: 0.4 });
        const gem = (r, c) => M.lathe({ profile: [[0.001, 0], [r, r * 0.6], [r * 0.95, r * 0.75], [r * 0.6, r * 0.95], [0.001, r * 0.95]], segments: 8, color: (t) => t < 0.3 ? c : t < 0.7 ? "#" + RGB(c).map((v) => Math.min(255, v + 50).toString(16).padStart(2, "0")).join("") : c, emissive: 0.6 });
        const along = (pts, gap, place) => { for (let k = 0, carry = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let d = carry; for (; d < l; d += gap) { const f = d / l; place(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); } carry = d - l; } };
        const lip = D / 2 + 0.05;
        // A necklace draped over the rim: in from the heap, over the edge, a hanging catenary loop down the front (or the
        // side), and back up over the edge into the heap.
        const loop = (xa, xb, sag, onSide) => {
          const out = [], cosh = (v) => (Math.exp(v) + Math.exp(-v)) / 2, k = 2.2, c0 = cosh(k);
          out.push([xa * 0.6, HB + 0.2, 0.05]);
          for (let i = 0; i <= 16; i++) { const u = i / 16, x = xa + (xb - xa) * u, y = HB + 0.04 - sag * (c0 - cosh(k * (2 * u - 1))) / (c0 - 1), bulge = 0.012 * Math.sin(Math.PI * u); out.push(onSide ? [W / 2 + 0.06 + bulge, y, x] : [x, y, lip + bulge]); }
          out.push([xb * 0.6, HB + 0.2, -0.05]);
          return out;
        };
        // A long strand that slips over the edge, hangs, and snakes away across the floor.
        const trail = (xa, run, turn) => {
          const out = [[xa * 0.5, HB + 0.2, 0], [xa, HB + 0.05, lip], [xa + 0.04, HB * 0.5, lip + 0.02], [xa + 0.07, 0.1, lip + 0.05]];
          for (let i = 1; i <= 10; i++) { const u = i / 10; out.push([xa + 0.07 + Math.sin(u * 5 + turn) * 0.16 * u, 0.03, lip + 0.08 + u * run]); }
          return out;
        };
        const strand = (pts, pr, pc) => along(pts, pr * 2.05, (x, y, z) => parts.push(M.moved(pearl(pr, pc), x, y, z)));
        const h = (j) => hash(j, 3, seed);
        strand(loop(-0.5 + h(1) * 0.1, -0.05 + h(2) * 0.1, 0.32 + h(3) * 0.12), 0.034, PEARLS[0]);
        strand(loop(-0.2 + h(4) * 0.1, 0.45 + h(5) * 0.1, 0.18 + h(6) * 0.1), 0.03, PEARLS[2]);
        strand(loop(-0.3, 0.2, 0.3 + h(7) * 0.15, true), 0.028, PEARLS[1]);
        strand(trail(0.35 + h(8) * 0.15, 0.4 + h(9) * 0.35, h(10) * 6), 0.032, PEARLS[3]);
        { // a gold chain with a gem pendant at the bottom of its loop
          const pts = loop(-0.1 + h(11) * 0.1, 0.3 + h(12) * 0.1, 0.26 + h(13) * 0.1), low = pts.reduce((m, p) => p[1] < m[1] ? p : m);
          along(pts, 0.035, (x, y, z) => parts.push(M.moved(pearl(0.018, "#e0b44a", 4), x, y, z)));
          parts.push(M.moved(M.turnedX(gem(0.07, GEMS[Math.floor(h(14) * GEMS.length)]), Math.PI), low[0], low[1] - 0.02, low[2] + 0.02));
        }
        // loose gems among the coins in the chest and fallen on the floor in front
        for (let i = 0; i < 14; i++) { const f = Math.sqrt(hash(i, 11, seed)), a = hash(i, 12, seed) * 6.3; parts.push(M.moved(M.turnedZ(M.turnedX(gem(0.05 + hash(i, 13, seed) * 0.04, GEMS[i % GEMS.length]), hash(i, 14, seed) * 1.2), hash(i, 15, seed)), Math.cos(a) * f * 0.5, HB + 0.24 * (1 - f) + 0.04, Math.sin(a) * f * 0.3)); }
        for (let i = 0; i < 8; i++) { const r = 0.05 + hash(i, 16, seed) * 0.04; parts.push(M.moved(M.turnedX(gem(r, GEMS[(i + 3) % GEMS.length]), 1.2 + hash(i, 17, seed)), (hash(i, 18, seed) - 0.5) * 1.3, r * 0.6, lip + 0.1 + hash(i, 19, seed) * 0.6)); }
        // gold rings, two with a stone
        for (let i = 0; i < 4; i++) { const x = (hash(i, 20, seed) - 0.5) * 0.9, z = i < 2 ? lip + 0.15 + hash(i, 21, seed) * 0.4 : hash(i, 21, seed) * 0.2, y = i < 2 ? 0.01 : HB + 0.16;
          parts.push(M.moved(M.lathe({ profile: [[0.055, 0], [0.075, 0], [0.075, 0.03], [0.055, 0.03], [0.055, 0]], segments: 10, color: fill("#e6bd55"), emissive: 0.4 }), x, y, z));
          if (i % 2 === 0) parts.push(M.moved(gem(0.035, GEMS[(i + 5) % GEMS.length]), x + 0.07, y + 0.02, z)); }
      }
      return M.merge(...parts);
    };
    const chest = (x, y, z, open, turn = 0) => at(M.turnedY(chestGeo(open), turn), x, y, z);
    chest(-5.5, HOLD, -1.2, true, 0.3); chest(1.5, HOLD, -1.8, true, -0.4); chest(-2.6, HOLD, 1.6, false, 0.1); chest(3.4, HOLD, 1.2, false, 0.6); chest(-7.2, HOLD, 1.1, true, -0.5);
    pile(-1.6, HOLD, -1.3, 1.2, 0.8, 0.12, 160); pile(-4.2, HOLD, 0.9, 0.85, 0.55, 0.85, 85); pile(5.2, HOLD, -0.6, 0.95, 0.6, 0.15, 100); pile(0.8, HOLD, 0.4, 0.95, 0.55, 0.8, 100);
    // Stacks of coins in columns, a little out of true, and one toppled into a fan across the floor.
    let stackN = 0;
    const stacks = (x, z, n, ag) => {
      const seed = ++stackN * 37;
      for (let i = 0; i < n; i++) {
        const a = hash(i, 1, seed) * 6.3, d = 0.1 + hash(i, 2, seed) * 0.35, cx = x + Math.cos(a) * d * (i ? 1 : 0), cz = z + Math.sin(a) * d * (i ? 1 : 0), tall = 5 + Math.floor(hash(i, 3, seed) * 10);
        const silver = hash(i, 4, seed) < ag, prof = [];
        for (let j = 0; j < tall; j++) prof.push([0.108, j * 0.034 + 0.002], [0.11, j * 0.034 + 0.017], [0.108, j * 0.034 + 0.032]);
        at(M.lathe({ profile: prof, segments: 10, color: (t) => Math.round(t * prof.length) % 3 === 1 ? (silver ? "#c6cdd6" : "#e3b23c") : (silver ? "#8a939e" : "#a87a22"), emissive: 0.3 }), cx, HOLD, cz);
        at(coinGeo(0.11, silver), cx, HOLD + (tall - 1) * 0.034, cz);
      }
      const fa = hash(9, 9, seed) * 6.3;
      for (let j = 0; j < 12; j++) at(lying(coinGeo(0.11, hash(j, 5, seed) < ag), fa, 0.5, j + seed), x + Math.cos(fa) * (0.45 + j * 0.06), HOLD + 0.02 + Math.max(0, 0.06 - j * 0.004), z + Math.sin(fa) * (0.45 + j * 0.06));
    };
    stacks(-3.2, -2.3, 5, 0.8); stacks(2.6, -0.2, 4, 0.2); stacks(6.2, -2.2, 4, 0.6);
    chest(-0.4, HOLD, 2.6, true, 0.9);
    barrel(-8.2, HOLD, -2.4, true, 0.3); barrel(-9.1, HOLD, -1.9, false, 1.1); barrel(4.4, HOLD, 2.4, true, 0.7); spilledBarrel(-3.6, HOLD, 2.6, -0.4);
    for (let i = 0; i < 100; i++) at(lying(coinGeo(0.09 + hash(i, 8, 9) * 0.03, hash(i, 9, 9) < 0.35, i % 3 > 0), hash(i, 1, 1) * 6.3, hash(i, 7, 9) * 0.3, i), -7 + hash(i, 2, 2) * 13, HOLD + 0.03, -2.6 + hash(i, 3, 3) * 5.2);
    const plinth = (x, z) => { bev(0.9, 0.7, 0.9, C.navy, x, HOLD + 0.35, z); box(1, 0.08, 1, C.gold, x, HOLD + 0.72, z); };
    plinth(6.8, 1.6); bev(0.7, 0.16, 0.5, C.iron, 6.8, HOLD + 0.84, 1.6); box(0.34, 0.02, 0.26, "#c9ced4", 6.8, HOLD + 0.93, 1.6);
    plinth(-8.6, -1.4); H.both(geo, [[-8.95, HOLD + 0.78, -1.65], [-8.25, HOLD + 0.78, -1.65], [-8.25, HOLD + 0.78, -1.15], [-8.95, HOLD + 0.78, -1.15]], C.paper, C.char);
    for (let i = 0; i < 6; i++) box(0.12, 0.01, 0.12, C.char, -8.9 + hash(i, 1, 4) * 0.6, HOLD + 0.79, -1.6 + hash(i, 2, 4) * 0.4);
    bev(1.1, 1.1, 1.1, C.iron, 8.6, HOLD + 0.55, -1.2); box(0.5, 0.5, 0.06, C.port, 8.6, HOLD + 0.7, -1.78); pile(8.1, HOLD, -2.1, 0.55, 0.3, 0.2, 30);
    for (const x of [-7, -2, 5.4, 8]) { lantern(x, GUN - 0.75, 0, 0.55); box(0.04, 0.2, 0.04, C.rope, x, GUN - 0.1, 0); }
    // gun deck: cannons at the ports, barrels, lanterns
    for (let s = 7; s < 42; s += 3) {
      const xm = L0 + (L1 - L0) * (s + 0.5) / S;
      for (const side of [-1, 1]) {
        if (side < 0 && breachAt(xm, 0.6) < 1.7 || side > 0 && s === CAB.s) continue;
        const w = widthAtY(xm, GUN + 0.7) - 0.9;
        bev(0.9, 0.35, 1, C.dark, xm, GUN + 0.2, side * w);
        at(M.turnedX(M.lathe({ profile: [[0.24, 0], [0.2, 1.4], [0.16, 1.45], [0.2, 1.6], [0.001, 1.6]], segments: 8, color: fill(C.bronze) }), side * Math.PI / 2), xm, GUN + 0.55, side * (w - 0.3));
      }
    }
    barrel(-4, GUN, 0.6, true, 0.2); barrel(-3.3, GUN, -0.4, true, 1.3); barrel(-4.4, GUN, -1.2, false, 0.5); spilledBarrel(5, GUN, 0.2, 2.6);
    for (const x of [-6, 0, 6]) lantern(x, deckY(x) - 0.75, 0, 0.55);
    // captain's cabin: the sealed chest, a table with the ship's log
    bev(1.6, 1, 1.1, C.chest, -13.4, sy + 0.5, 0); box(1.66, 0.16, 1.16, C.gold, -13.4, sy + 0.95, 0, 0.4); box(0.06, 0.3, 0.3, C.glass, -12.58, sy + 0.6, 0, 0.9);
    bev(2.2, 0.12, 1.2, C.plank2, -10.6, sy + 1, 1.6);
    for (const [dx, dz] of [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]]) box(0.12, 1, 0.12, C.dark, -10.6 + dx, sy + 0.5, 1.6 + dz);
    box(0.8, 0.05, 0.55, C.paper, -10.6, sy + 1.09, 1.6, 0.6); box(0.03, 0.08, 0.55, C.chest, -10.6, sy + 1.1, 1.6);
    lantern(-12, sy + 2.2, -1.6, 0.8);
    // chart room in the forecastle: a binnacle compass with a ₿ needle, a chart on a lectern
    at(M.lathe({ profile: [[0.01, 0], [0.45, 0], [0.38, 0.8], [0.55, 0.95], [0.55, 1.1], [0.01, 1.1]], segments: 12, color: (t) => t > 0.75 ? C.gold : C.navy }), 11.6, fy, 0);
    at(M.lathe({ profile: [[0.001, 0], [0.42, 0], [0.42, 0.04], [0.001, 0.04]], segments: 14, color: fill(C.glass), emissive: 0.7 }), 11.6, fy + 1.1, 0);
    box(0.07, 0.03, 0.62, C.gold, 11.6, fy + 1.13, 0, 0.5); box(0.05, 0.031, 0.2, "#b03028", 11.6, fy + 1.135, 0.22, 0.5);
    bev(0.7, 1.1, 0.4, C.plank2, 13.2, fy + 0.55, 1.2); box(0.7, 0.04, 0.5, C.paper, 13.2, fy + 1.12, 1.2, 0.5);
    // a gun cabinet on the gun deck, facing the hatch so it is the first thing seen on climbing up: one door swung wide,
    // the other ajar, its padlock broken; three muskets in the rack and a fourth slot empty, two pistols on the shelf,
    // a cutlass on pegs across the back
    {
      const was = tgt, cabG = M.geometry(); tgt = cabG;
      const X = 0, Y = 0, Z = 0, D = CAB.d, Wc = CAB.w, Hc = CAB.h, wood = "#5a3f28", dk = "#3f2c1c", stock = "#a0683a", iron = "#6c747c", brass = C.gold;
      const fx = X + D / 2;
      box(0.05, Hc, Wc, dk, X - D / 2 + 0.025, Y + Hc / 2, Z);
      for (const sz of [-1, 1]) box(D, Hc, 0.05, wood, X, Y + Hc / 2, Z + sz * (Wc / 2 - 0.025));
      box(D + 0.08, 0.08, Wc + 0.08, wood, X, Y + Hc + 0.04, Z); box(D + 0.06, 0.06, Wc + 0.06, brass, X, Y + Hc + 0.1, Z, 0.25);
      box(D, 0.1, Wc, wood, X, Y + 0.05, Z); box(D - 0.06, 0.04, Wc - 0.1, wood, X - 0.02, Y + 1.5, Z);
      // the rack: a notched bar and a foot rail
      box(0.08, 0.06, Wc - 0.1, dk, X - 0.05, Y + 1.15, Z); box(0.14, 0.06, Wc - 0.1, dk, X, Y + 0.16, Z);
      const SLOTS = [-0.48, -0.16, 0.16, 0.48];
      for (const [i, dz] of SLOTS.entries()) {
        box(0.1, 0.07, 0.04, iron, X - 0.02, Y + 1.15, Z + dz - 0.05); box(0.1, 0.07, 0.04, iron, X - 0.02, Y + 1.15, Z + dz + 0.05);
        if (i === 3) continue;
        const parts = [M.box({ w: 0.09, h: 0.46, d: 0.06, color: stock, offset: { y: 0.23 } }), M.box({ w: 0.11, h: 0.08, d: 0.07, color: stock, offset: { y: 0.04 } }),
          M.box({ w: 0.04, h: 0.95, d: 0.04, color: iron, offset: { x: 0.01, y: 0.92 } }), M.box({ w: 0.05, h: 0.06, d: 0.06, color: brass, offset: { y: 0.48 } }),
          M.box({ w: 0.06, h: 0.03, d: 0.02, color: iron, offset: { x: 0.06, y: 0.5 } })];
        const g = M.geometry(); for (const q of parts) { const b = g.verts.length / 3; for (const v of q.verts) g.verts.push(v); for (const f of q.faces) g.faces.push({ ...f, emissive: 0.18, i: f.i.map((k) => k + b) }); }
        at(M.turnedZ(g, 0.07 + i * 0.02), X - 0.02, Y + 0.13, Z + dz);
      }
      // two pistols on the shelf, a powder horn between them
      for (const [dz, a] of [[-0.35, 0.3], [0.3, -0.4]]) {
        const parts = [M.box({ w: 0.36, h: 0.04, d: 0.04, color: iron, offset: { x: 0.08 } }), M.box({ w: 0.16, h: 0.05, d: 0.06, color: stock, offset: { x: -0.12, y: -0.02 } }), M.box({ w: 0.07, h: 0.12, d: 0.05, color: stock, offset: { x: -0.2, y: -0.07 } }), M.box({ w: 0.04, h: 0.05, d: 0.05, color: brass, offset: { x: -0.24, y: -0.12 } })];
        const g = M.geometry(); for (const q of parts) { const b = g.verts.length / 3; for (const v of q.verts) g.verts.push(v); for (const f of q.faces) g.faces.push({ ...f, emissive: 0.18, i: f.i.map((k) => k + b) }); }
        at(M.turnedY(M.turnedX(g, Math.PI / 2), a), X + 0.02, Y + 1.55, Z + dz);
      }
      at(M.turnedZ(M.lathe({ profile: [[0.001, 0], [0.04, 0.02], [0.06, 0.12], [0.05, 0.26], [0.02, 0.3], [0.001, 0.3]], segments: 8, color: (t) => t > 0.85 ? brass : "#d8c7a0" }), 1.3), X, Y + 1.6, Z);
      // the cutlass across the back, above the shelf, on two pegs
      for (const dz of [-0.3, 0.3]) box(0.08, 0.04, 0.04, brass, X - D / 2 + 0.07, Y + 1.72, Z + dz);
      add(M.tube({ path: (t) => ({ x: X - D / 2 + 0.1, y: Y + 1.76 + Math.sin(t * Math.PI) * 0.05 + t * 0.06, z: Z - 0.3 + t * 0.85 }), radius: (t) => 0.022 * (1 - t * 0.5), rings: 6, segments: 4, colorFn: () => "#dfe3e8", emissive: 0.25 }));
      box(0.06, 0.06, 0.2, dk, X - D / 2 + 0.1, Y + 1.75, Z - 0.42); box(0.1, 0.12, 0.03, brass, X - D / 2 + 0.1, Y + 1.76, Z - 0.32, 0.25);
      // the doors: the right one swung wide on its hinges, the left one ajar, a broken padlock below it
      const door = (open, hz, sgn) => {
        const parts = [M.box({ w: 0.05, h: Hc - 0.14, d: Wc / 2 - 0.04, color: wood, offset: { z: sgn * (Wc / 4 - 0.02) } }),
          M.box({ w: 0.06, h: 0.07, d: Wc / 2 - 0.1, color: dk, offset: { y: Hc * 0.3, z: sgn * (Wc / 4 - 0.02) } }), M.box({ w: 0.06, h: 0.07, d: Wc / 2 - 0.1, color: dk, offset: { y: -Hc * 0.3, z: sgn * (Wc / 4 - 0.02) } }),
          M.box({ w: 0.07, h: 0.08, d: 0.04, color: brass, offset: { x: 0.03, z: sgn * (Wc / 2 - 0.1) } })];
        const g = M.geometry(); for (const q of parts) { const b = g.verts.length / 3; for (const v of q.verts) g.verts.push(v); for (const f of q.faces) g.faces.push({ ...f, i: f.i.map((k) => k + b) }); }
        at(M.turnedY(g, open), fx + 0.03, Y + Hc / 2, Z + hz);
      };
      // both doors swung right round, past flat, to lean back toward the wall beside the cabinet (as far as the wall
      // lets them), so neither stands out in the swimmer's way
      door(-(Math.PI + 0.8), Wc / 2, -1); door(Math.PI + 0.8, -Wc / 2, 1);
      at(M.turnedZ(M.lathe({ profile: [[0.001, 0], [0.07, 0], [0.07, 0.1], [0.001, 0.1]], segments: 8, color: fill(iron) }), 0.8), fx + 0.25, Y + 0.06, Z - 0.1);
      add(M.tube({ path: (t) => ({ x: fx + 0.25 + Math.sin(t * Math.PI) * 0.06, y: Y + 0.12 + t * 0.05, z: Z - 0.16 + t * 0.1 }), radius: () => 0.012, rings: 4, segments: 4, colorFn: () => iron }));
      tgt = was; at(M.turnedY(cabG, Math.PI / 2), CAB.x, GUN, CAB.z);
    }
    // the ladder up the drop hole, against its port edge, from the hold floor to above the main deck; two rungs gone
    {
      const top = deckY(HX) + 0.7, LZ = HZ - HD + 0.1;
      for (const dx of [-0.38, 0.38]) bev(0.1, top - HOLD, 0.1, C.dark, HX + dx, (top + HOLD) / 2, LZ);
      for (let y = HOLD + 0.35, k = 0; y < top - 0.1; y += 0.38, k++) if (k !== 5 && k !== 11) box(0.72, 0.06, 0.08, k % 3 ? C.plank2 : C.plank, HX, y, LZ + 0.02);
      // one broken rung hanging from a rail
      at(M.turnedZ(M.box({ w: 0.4, h: 0.06, d: 0.08, color: C.plank2 }), 1.1), HX - 0.25, HOLD + 0.35 + 5 * 0.38 - 0.16, LZ + 0.02);
    }
    tgt = geo;
    // eleven word tiles aboard (the twelfth is on the sand)
    for (const [x, y, z] of [[-6.6, HOLD + 0.05, -0.2], [0.6, HOLD + 0.05, 2.2], [7.6, HOLD + 0.05, 0.4], [-1, GUN + 0.05, 1.8], [4.4, GUN + 0.05, -1.6], [-14.6, sy + 0.05, -1.4], [-11, sy + 3.25, 1], [12.8, fy + 0.05, -1.3], [3, deckY(3) + 0.05, 2.6], [0.5, deckY(0.5) + 38 * 0.55 + 0.32, 1.2], [-14.8, sy + 6.05, 0.6]]) box(0.42, 0.07, 0.3, C.tile, x, y, z, 0.85);

    // ---- seaweed that has had years to take the ship: up the hull, along the rails, hanging from the yards, out of the deck ----
    const WEED = [["#1d4a2a", "#8fbf4a"], ["#24502e", "#c9b85a"], ["#1a4a3e", "#6fd8a0"], ["#2a3f22", "#7d9a3c"]];
    // A ribbon blade as the Deep's own kelp grows (see `frond` in deep-models.js): leaning from upright toward `yaw`.
    const frond = (x0, y0, z0, len, wid, yaw, lean, curl, tone, phase) => {
      const N = Math.max(6, Math.round(len * 1.6)), step = len / N, sx = -Math.sin(yaw), sz = Math.cos(yaw);
      const [cb, ct] = WEED[tone % 4].map(RGB), cv = RGB(tone % 2 ? "#86d2a8" : "#dbbc6b");
      let px = x0, py = y0, pz = z0, prev = null;
      for (let k = 0; k <= N; k++) {
        const t = k / N, pitch = lean * t + curl * t * t, dx = Math.sin(pitch) * Math.cos(yaw), dy = Math.cos(pitch), dz = Math.sin(pitch) * Math.sin(yaw);
        if (k) { px += dx * step; py += dy * step; pz += dz * step; }
        const nx = dy * sz, ny = dz * sx - dx * sz, nz = -dy * sx;
        const w = wid * Math.sin(Math.PI * t ** 0.66) ** 0.86 * 0.5 + 0.006;
        const row = [-1, -0.06, 0.06, 1].map((u) => { const rib = w * (0.22 * (1 - Math.abs(u)) + 0.36 * Math.abs(u) * Math.sin(t * 22 + phase + u * 1.2)); return [px + sx * u * w + nx * rib, py + ny * rib, pz + sz * u * w + nz * rib]; });
        const front = row.map((p) => M.pushVert(tgt, ...p)), back = row.map((p) => M.pushVert(tgt, ...p));
        if (prev) {
          const blade = mixC(cb, ct, t * 0.9);
          for (let j = 0; j < 3; j++) {
            M.face(tgt, [prev.front[j], prev.front[j + 1], front[j + 1], front[j]], j === 1 ? mixC(blade, cv, 0.5) : blade, { emissive: j === 1 ? 0.26 : 0.07 + t * 0.1 });
            M.face(tgt, [prev.back[j + 1], prev.back[j], back[j], back[j + 1]], mixC(cb, blade, 0.7), { emissive: 0.06 + t * 0.06 });
          }
        }
        prev = { front, back };
      }
    };
    let weedN = 0;
    const tuft = (x, y, z, n, len, yaw0, lean0, spread) => { for (let i = 0; i < n; i++) { const h = (j) => hash(weedN, i, j); frond(x, y, z, len * (0.6 + h(1) * 0.6), 0.28 + h(2) * 0.22, yaw0 + (h(3) - 0.5) * spread, lean0 + (h(4) - 0.3) * (spread < 1 ? 0.25 : 0.5), (h(5) - 0.3) * 0.6, Math.floor(h(6) * 4), h(7) * 6.3); } weedN++; };
    // up the hull from the waterline down to the keel, thickest low; the breach's edges stay mostly clear
    for (let i = 0; i < 170; i++) {
      const side = hash(i, 1, 120) < 0.5 ? -1 : 1, x = L0 + 1.5 + hash(i, 2, 120) * 29, t = 0.3 + hash(i, 3, 120) * 0.55;
      // the breach's edges and the name boards on the bows stay clear
      if ((side < 0 && breachAt(x, t) < 1.35) || (Math.abs(x - 7) < 4.8 && t > 0.42)) continue;
      // grow along the planks and peel away from them, so no blade passes through the hull into the hold
      const p = P(x, t, side), a = P(x, Math.max(0, t - 0.03), side), b = P(x, t + 0.03, side), ty = b[1] - a[1], tz = (b[2] - a[2]) * side, tl = Math.hypot(ty, tz);
      const lean = Math.max(0.2, Math.atan2(tz, ty) + 0.3);
      tuft(p[0], p[1] - tz / tl * 0.18, p[2] + side * ty / tl * 0.18, 2 + Math.floor(hash(i, 4, 120) * 3), 2 + (1 - t) * 4, side * Math.PI / 2, lean, 0.8);
    }
    // draped over the bulwarks and hanging down the sides
    for (let i = 0; i < 46; i++) {
      const side = hash(i, 1, 130) < 0.5 ? -1 : 1, x = L0 + 2 + hash(i, 2, 130) * 27;
      if ((side < 0 && Math.abs(x - BREACH.x) < 4) || Math.abs(x - 7) < 5) continue;
      const p = P(x, 1, side);
      tuft(p[0], p[1] + 0.85, p[2] + side * 0.12, 2 + Math.floor(hash(i, 3, 130) * 2), 2 + hash(i, 4, 130) * 3.5, side * Math.PI / 2, 2.55, 0.9);
    }
    // long strands hanging from the yards
    for (const [mi, m] of MASTS.entries()) if (m.yards) for (const [yi, f] of m.yards.entries()) {
      const yh = deckY(m.x) + m.h * f, len = (14 - yi * 3.2) * m.w;
      for (let i = 0; i < 5; i++) { const z = (hash(mi, yi, i + 140) - 0.5) * len * 0.9; tuft(m.x + 0.4, yh - 0.15, z, 1 + Math.floor(hash(mi, yi, i + 150) * 2), 1.6 + hash(mi, yi, i + 160) * 3, hash(i, mi, yi) * 6.3, 3.0, 0.6); }
    }
    // the drop hole: a raised frame round it on the main deck, the opening's raw edges through both decks, and its
    // grating stove in, one half hanging into the shaft and the other thrown on the deck beside it
    for (const [y, raised] of [[deckY(HX), true], [GUN, false]]) {
      const th = 0.16;
      for (const sz of [-1, 1]) { H.both(geo, [[HX - HW, y, HZ + sz * HD], [HX + HW, y, HZ + sz * HD], [HX + HW, y - th, HZ + sz * HD], [HX - HW, y - th, HZ + sz * HD]], C.deckDk, C.inner); }
      for (const sx of [-1, 1]) { H.both(geo, [[HX + sx * HW, y, HZ - HD], [HX + sx * HW, y, HZ + HD], [HX + sx * HW, y - th, HZ + HD], [HX + sx * HW, y - th, HZ - HD]], C.deckDk, C.inner); }
      if (!raised) continue;
      for (const sz of [-1, 1]) box(2 * HW + 0.3, 0.3, 0.15, C.dark, HX, y + 0.15, HZ + sz * (HD + 0.075));
      for (const sx of [-1, 1]) box(0.15, 0.3, 2 * HD + 0.3, C.dark, HX + sx * (HW + 0.075), y + 0.15, HZ);
    }
    const grating = (rot) => {
      const g = M.geometry(), parts = [];
      for (let i = 0; i < 5; i++) parts.push(M.box({ w: 0.07, h: 0.07, d: 1.8, color: C.plank2, offset: { x: -0.8 + i * 0.4 } }), M.box({ w: 1.8, h: 0.06, d: 0.07, color: C.plank, offset: { y: 0.06, z: -0.8 + i * 0.4 } }));
      for (const q of parts) { const b = g.verts.length / 3; for (const v of q.verts) g.verts.push(v); for (const f of q.faces) g.faces.push({ ...f, i: f.i.map((k) => k + b) }); }
      return rot(g);
    };
    at(grating((g) => M.turnedY(M.turnedZ(g, 0.1), 0.5)), HX + 2.4, deckY(HX + 2.4) + 0.08, HZ + 1.2);
    at(grating((g) => M.turnedZ(M.turnedX(g, Math.PI / 2 - 0.12), 0.06)), HX, deckY(HX) - 0.95, HZ + HD - 0.08);
    // walk the plank: a board run out over the rail on the side the path sees, lashed down at its inboard end, sagging
    // a little at the tip
    const PX = -4.5, PS = -1, pw = widthAtY(PX, deckY(PX)), PY = deckY(PX) + 1.05, PIN = pw - 1.2, POUT = pw + 3.2, PTILT = 0.07;
    {
      const len = POUT - PIN, plank = M.turnedX(M.box({ w: 0.66, h: 0.1, d: len, color: "#b39370", emissive: 0.16 }), PS * PTILT);
      at(plank, PX, PY - Math.sin(PTILT) * len / 2 + 0.05, PS * (PIN + len / 2));
      for (const dz of [0.15, 0.55]) box(0.7, 0.13, 0.07, C.rope, PX, PY + 0.04, PS * (PIN + dz));
      // a chock under it on the deck, where it is wedged
      bev(0.7, PY - deckY(PX) - 0.05, 0.25, C.dark, PX, (PY + deckY(PX)) / 2 - 0.02, PS * (PIN + 0.35));
    }
    // clumps growing out of the decks and the castle tops
    const topAt = (x) => x < -13.8 ? sy + 8.2 : x < -11.5 ? sy + 5.9 : x < -8.5 ? sy + 3.1 : x > 11 && x < 14.5 ? fy + 4.5 : x > 9.5 && x < 15 ? fy + 2.5 : deckY(x);
    for (let i = 0; i < 16; i++) {
      const x = L0 + 2 + hash(i, 1, 170) * 27;
      if (MASTS.some((m) => Math.abs(m.x - x) < 1)) continue;
      const z = (hash(i, 2, 170) - 0.5) * widthAtY(x, deckY(x)) * 1.4;
      if (Math.abs(x - HX) < HW + 0.6 && Math.abs(z - HZ) < HD + 0.6 || Math.abs(x - PX) < 0.8 && z * PS > PIN - 0.6) continue;
      tuft(x, topAt(x) + 0.02, z, 4 + Math.floor(hash(i, 3, 170) * 3), 3 + hash(i, 4, 170) * 4, hash(i, 5, 170) * 6.3, 0.2, 6.3);
    }
    // a few blades inside the hold, where light comes in at the breach
    for (const [x, z] of [[-2.5, -2.6], [2.8, -2.5], [-6, 2.4], [6.8, 2.6]]) tuft(x, HOLD, z, 3, 1.8, hash(x, z, 1) * 6.3, 0.25, 6.3);
    // ---- scale it to an Ooga, give it the Deep's soft glow, and lay it on the seabed ----
    const SCALE = 1.6, ROLL = 0.16, YAW = Math.PI / 2 + 0.3, AT = { x: 30, z: -18 };
    for (const g of [geo, loot]) { for (let i = 0; i < g.verts.length; i++) g.verts[i] *= SCALE; for (const f of g.faces) if (!f.emissive) f.emissive = 0.2; }
    // The wreck reads dark and faded beside the bright lifeboat: every colour of the ship drained toward a cold grey and dimmed.
    for (const f of geo.faces) { const c = typeof f.color === "string" ? RGB(f.color) : f.color, l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; f.color = [0.8, 0.92, 1.05].map((k, j) => Math.round((c[j] + (l * k - c[j]) * 0.55) * 0.66)); f.emissive = f.emissive >= 0.8 ? 0.35 : 0.06; }
    AT.y = DM.floorAt(AT.x, AT.z) + 4.6;
    M.turnedY(M.turnedX(geo, ROLL), YAW); M.turnedY(M.turnedX(loot, ROLL), YAW);
    const toWorld = (p) => { let [x, y, z] = p.map((v) => v * SCALE); const c = Math.cos(ROLL), s = Math.sin(ROLL); [y, z] = [y * c - z * s, y * s + z * c]; const c2 = Math.cos(YAW), s2 = Math.sin(YAW); [x, z] = [x * c2 + z * s2, -x * s2 + z * c2]; return [x + AT.x, y + AT.y, z + AT.z]; };
    const ship = createNode({ position: { x: AT.x, y: AT.y, z: AT.z }, geometry: geo });
    const hold = createNode({ position: { x: AT.x, y: AT.y, z: AT.z }, geometry: loot });
    addChild(root, ship, hold);
    // ---- the spill from the breach, down the sand ----
    const spill = M.geometry(), put = (g, x, y, z) => { const m = M.moved(g, x, y, z), b = spill.verts.length / 3; for (const v of m.verts) spill.verts.push(v); for (const f of m.faces) spill.faces.push({ i: f.i.map((k) => k + b), color: f.color, emissive: f.emissive }); };
    const B = toWorld(P(BREACH.x, 0.3, -1)), E = [B[0] - 10, 0, B[2] + 1];
    // Coins on the sand lie flat on it.
    const flat = (g, i) => M.turnedY(M.turnedX(g, hash(i, 41, 3) * 0.1), hash(i, 42, 3) * 6.3);
    let footT = 0.3; while (footT > 0 && toWorld(P(BREACH.x, footT, -1))[1] > (() => { const q = toWorld(P(BREACH.x, footT, -1)); return DM.floorAt(q[0], q[2]); })()) footT -= 0.01;
    const F = toWorld(P(BREACH.x, footT, -1));
    for (let i = 0; i < 180; i++) {
      const t = Math.pow(i / 180, 0.75), x = F[0] + (E[0] - F[0]) * t + (hash(i, 4, 1) - 0.5) * (1.5 + 5 * t), z = F[2] + (E[2] - F[2]) * t + (hash(i, 5, 1) - 0.5) * (2 + 7 * t);
      put(flat(coinGeo(0.14 + hash(i, 6, 1) * 0.05, hash(i, 9, 9) < 0.4), i), x, DM.floorAt(x, z) + 0.015 + hash(i, 8, 1) * 0.025, z);
    }
    pile(E[0], DM.floorAt(E[0], E[2]) - 0.15, E[2], 2, 1.1, 0.3, 170, put);
    spilledBarrel(B[0] - 4, DM.floorAt(B[0] - 4, B[2] - 3), B[2] - 3, 2.4, put);
    for (let i = 0; i < 7; i++) { const x = B[0] - 2 - hash(i, 1, 90) * 7, z = B[2] + (hash(i, 2, 90) - 0.5) * 9; put(M.turnedZ(M.turnedY(M.bevelBox({ w: 2 + hash(i, 3, 90) * 2.2, h: 0.14, d: 0.55, color: hash(i, 4, 90) < 0.5 ? "#7a5d40" : "#8a6a4a" }), hash(i, 5, 90) * Math.PI), (hash(i, 6, 90) - 0.5) * 0.25), x, DM.floorAt(x, z) + 0.08, z); }
    const ox = E[0] - 2, oz = E[2] + 1.8;
    put(M.turnedZ(M.turnedY(chestGeo(true), 0.7), 0.15), ox, DM.floorAt(ox, oz) - 0.15, oz);
    { const x = E[0] + 3, z = E[2] + 4; put(M.box({ w: 0.42, h: 0.07, d: 0.3, color: C.tile, emissive: 0.85 }), x, DM.floorAt(x, z) + 0.05, z); }
    const spillNode = createNode({ geometry: spill });
    addChild(root, spillNode);
    // ---- clear the Deep's own seaweed, lantern trees, anemones and spires round the ship and up to the breach ----
    const growth = new Set([...DM.lanternTree(), ...DM.spire(), DM.anemone()]), hidden = [];
    const near = (x, z) => { if (Math.hypot(x - AT.x, z - AT.z) < 30) return true; const ax = B[0], az = B[2], bx = E[0] - 10, bz = E[2], l = Math.hypot(bx - ax, bz - az), u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l))); return Math.hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u) < 9; };
    for (const n of root.children) if (n.visible && n.geometry && (n.geometry.dynamic || growth.has(n.geometry)) && near(n.position.x, n.position.z)) { n.visible = false; hidden.push(n); }
    // ---- bubbles rising out of the breach ----
    const bubbles = [];
    for (let i = 0; i < 16; i++) { const n = createNode({ geometry: DM.bubble(), position: { x: B[0], y: B[1], z: B[2] }, scale: { x: 0.18, y: 0.18, z: 0.18 } }); addChild(root, n); bubbles.push({ n, off: i / 16, dx: (hash(i, 8, 1) - 0.5) * 4, dz: (hash(i, 9, 1) - 0.5) * 3, s: 0.1 + hash(i, 10, 1) * 0.18 }); }
    // ---- a shark circling the wreck, and two crabs scuttling sideways over the sand ----
    const glow = (g, e = 0.2) => { for (const f of g.faces) if (!f.emissive) f.emissive = e; return g; };
    // A fin with real thickness: an outline (base first) puffed out along `n` by `t`, thickest at the root and thinning
    // to sharp edges at the tip and the trailing edge; `w` gives each outline point's share of the thickness.
    const fin = (g, pts, w, n, t, col, edge) => {
      const c = [0, 0, 0];
      for (const p of pts) for (let k = 0; k < 3; k++) c[k] += p[k] / pts.length;
      const cw = Math.max(...w), side = (s) => { const mid = M.pushVert(g, c[0] + n[0] * t * cw * s, c[1] + n[1] * t * cw * s, c[2] + n[2] * t * cw * s); return [mid, pts.map((p, i) => M.pushVert(g, p[0] + n[0] * t * w[i] * s, p[1] + n[1] * t * w[i] * s, p[2] + n[2] * t * w[i] * s))]; };
      const [fm, fr] = side(1), [bm, br] = side(-1), C1 = RGB(col), C2 = RGB(edge);
      for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; M.face(g, [fm, fr[i], fr[j]], C1, { emissive: 0.16 }); M.face(g, [bm, br[j], br[i]], C1, { emissive: 0.16 }); M.face(g, [fr[i], br[i], br[j], fr[j]], C2, { emissive: 0.12 }); }
    };
    // The shark: a young great white, nose at +x. A conical pointed snout over a toothy mouth, a torpedo body deepest a
    // third of the way back, slate above and white below with a hard line between, five gill slits, red eyes, a tall
    // stiff dorsal fin, long sickle pectorals, and (on the tail node) a crescent tail on a keeled stalk.
    const SLATE = "#4a5866", SLATE2 = "#3c4855", WHITE = "#eef1f3";
    const sharkBody = (() => {
      const g = M.geometry(), NR = 18, NS = 14, X0 = 2.9, X1 = -1.6, top = RGB(SLATE), flank = RGB("#5c6b79"), belly = RGB(WHITE);
      const rad = (u) => u < 0.3 ? 0.74 * Math.pow(u / 0.3, 0.8) : 0.74 * (1 - 0.76 * Math.pow((u - 0.3) / 0.7, 1.25));
      const lift = (u) => u < 0.25 ? 0.12 * (1 - u / 0.25) : 0;
      const rings = [];
      for (let k = 0; k <= NR; k++) {
        const u = k / NR, x = X0 + (X1 - X0) * u, r = Math.max(0.015, rad(u)), ring = [];
        for (let s = 0; s < NS; s++) { const a = s / NS * Math.PI * 2, sy = Math.sin(a); ring.push(M.pushVert(g, x, sy * r * (sy > 0 ? 1.0 : 0.82) + lift(u), Math.cos(a) * r * 0.84)); }
        rings.push(ring);
      }
      for (let k = 0; k < NR; k++) for (let s = 0; s < NS; s++) {
        const s2 = (s + 1) % NS, sy = Math.sin((s + 0.5) / NS * Math.PI * 2), jag = Math.sin(k * 0.7) * 0.07;
        M.face(g, [rings[k][s], rings[k][s2], rings[k + 1][s2], rings[k + 1][s]], sy > 0.35 ? top : sy > -0.18 + jag ? flank : belly, { emissive: 0.17 });
      }
      // mouth: a dark gape under the snout with a row of white teeth along each jaw
      const mx0 = 2.45, mx1 = 1.55, my = (x) => -rad((X0 - x) / (X0 - X1)) * 0.8 + lift((X0 - x) / (X0 - X1)) - 0.01;
      for (const side of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 6; i++) { const x = mx0 + (mx1 - mx0) * i / 6, zr = rad((X0 - x) / (X0 - X1)) * 0.84 * Math.sin(Math.PI / 2 * Math.min(1, i / 3 + 0.3)); pts.push([x, my(x) + 0.02, side * zr * 0.86]); }
        for (let i = 0; i < 6; i++) { const [a, b] = [pts[i], pts[i + 1]]; H.both(g, [a, b, [b[0], b[1] - 0.09, b[2] * 0.95], [a[0], a[1] - 0.09, a[2] * 0.95]], "#2a0f12", "#2a0f12"); }
        for (let i = 0; i < 6; i++) { const [a, b] = [pts[i], pts[i + 1]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; H.both(g, [[a[0] - 0.01, a[1] - 0.005, a[2] * 1.02], [b[0] + 0.01, b[1] - 0.005, b[2] * 1.02], [m[0], m[1] - 0.07, m[2] * 1.02]], "#fbfbf6", "#fbfbf6"); }
      }
      // five gill slits on each side, and red eyes
      const parts = [g];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) { const x = 1.55 - i * 0.13, r = rad((X0 - x) / (X0 - X1)) * 0.84; parts.push(M.moved(M.turnedX(M.box({ w: 0.025, h: 0.38 - i * 0.02, d: 0.03, color: "#1f272f" }), side * 0.25), x, -0.02, side * (r + 0.005))); }
        const ex = 2.15, er = rad((X0 - ex) / (X0 - X1)) * 0.84;
        parts.push(M.moved(M.lathe({ profile: [[0.001, -0.065], [0.06, -0.035], [0.07, 0], [0.06, 0.035], [0.001, 0.065]], segments: 8, color: (t) => t > 0.4 && t < 0.7 ? "#ff3b30" : "#b3121b", emissive: 0.85 }), ex, 0.14, side * (er - 0.02)));
      }
      // fins with heft: a tall stiff dorsal, a small second dorsal and anal fin, long sickle pectorals angled down
      fin(g, [[0.95, 0.62, 0], [-0.25, 0.48, 0], [-0.55, 1.75, 0], [-0.25, 1.6, 0], [0.2, 1.15, 0]], [1, 1, 0, 0.15, 0.55], [0, 0, 1], 0.09, SLATE2, SLATE);
      fin(g, [[-0.95, 0.28, 0], [-1.2, 0.22, 0], [-1.3, 0.45, 0]], [1, 1, 0], [0, 0, 1], 0.04, SLATE2, SLATE);
      fin(g, [[-0.9, -0.22, 0], [-1.15, -0.18, 0], [-1.3, -0.42, 0]], [1, 1, 0], [0, 0, 1], 0.04, SLATE2, SLATE);
      for (const side of [-1, 1]) fin(g, [[1.3, -0.3, side * 0.5], [0.75, -0.42, side * 0.52], [-0.1, -0.95, side * 1.55], [0.15, -0.88, side * 1.6], [0.8, -0.55, side * 1.0]], [1, 1, 0, 0.1, 0.5], [0, 1, 0], 0.07, SLATE2, "#8a97a3");
      return glow(M.merge(...parts), 0.17);
    })();
    // The tail on its own node so it sweeps: a stalk with side keels and a tall crescent, both lobes nearly equal.
    const sharkTail = (() => {
      const g = M.tube({ path: (t) => ({ x: -t * 0.9, y: 0, z: 0 }), radius: (t) => 0.2 - t * 0.1, rings: 4, segments: 10, colorFn: () => SLATE });
      for (const side of [-1, 1]) fin(g, [[-0.15, 0, side * 0.16], [-0.85, 0, side * 0.12], [-0.6, 0, side * 0.24]], [1, 1, 0], [0, 1, 0], 0.03, SLATE2, SLATE);
      fin(g, [[-0.7, 0.12, 0], [-1.05, 0, 0], [-1.85, 1.45, 0], [-1.6, 1.4, 0], [-1.2, 0.6, 0]], [1, 1, 0, 0.1, 0.4], [0, 0, 1], 0.08, SLATE2, SLATE);
      fin(g, [[-1.05, 0, 0], [-0.7, -0.12, 0], [-1.2, -0.55, 0], [-1.7, -1.25, 0], [-1.48, -1.18, 0]].reverse(), [0.1, 0.4, 0, 1, 1].reverse(), [0, 0, 1], 0.08, SLATE2, SLATE);
      return glow(g, 0.17);
    })();
    const shark = createNode({ geometry: sharkBody }), tail = createNode({ geometry: sharkTail, position: { x: -1.6, y: 0, z: 0 } });
    addChild(shark, tail); addChild(root, shark);
    // its loop is pushed back from the bow (+axis), which points at the great stone, and runs closer along the breach side
    const axis = [Math.cos(YAW), -Math.sin(YAW)], across = [axis[1] * -1, axis[0]], SA = 40, SBP = 20, SBN = 13, SC = -12, sharkY = DM.floorAt(AT.x, AT.z) + 11;

    // A crab, walking along its width (local x), looking toward +z: a broad shell, eye stalks, two claws and two sets
    // of legs that step in turn.
    const crabShell = (() => {
      const body = M.lathe({ profile: [[0.001, 0.06], [0.36, 0.08], [0.46, 0.17], [0.36, 0.29], [0.001, 0.33]], segments: 12, color: (t) => t < 0.3 ? "#e2a274" : t < 0.6 ? "#d2643a" : "#b84a2a", emissive: 0.2 });
      for (let i = 0; i < body.verts.length; i += 3) body.verts[i + 2] *= 0.72;
      const parts = [body];
      for (const side of [-1, 1]) {
        parts.push(M.tube({ path: (t) => ({ x: side * 0.1, y: 0.28 + t * 0.14, z: 0.24 }), radius: () => 0.025, rings: 1, segments: 5, colorFn: () => "#b84a2a" }));
        parts.push(M.moved(M.lathe({ profile: [[0.001, -0.045], [0.045, 0], [0.001, 0.045]], segments: 6, color: () => "#101010", emissive: 0.5 }), side * 0.1, 0.44, 0.24));
        parts.push(M.tube({ path: (t) => ({ x: side * (0.3 + t * 0.25), y: 0.14 + t * 0.08, z: 0.22 + t * 0.2 }), radius: () => 0.05, rings: 2, segments: 6, colorFn: () => "#c5552f" }));
        const claw = M.lathe({ profile: [[0.001, 0], [0.12, 0.08], [0.1, 0.24], [0.001, 0.32]], segments: 8, color: (t) => t > 0.75 ? "#3a1a10" : "#d2643a", emissive: 0.2 });
        parts.push(M.moved(M.turnedX(claw, Math.PI / 2), side * 0.58, 0.22, 0.4));
        parts.push(M.moved(M.box({ w: 0.05, h: 0.05, d: 0.18, color: "#3a1a10" }), side * 0.53, 0.22, 0.62));
      }
      return glow(M.merge(...parts), 0.2);
    })();
    const crabLegs = (set) => {
      const parts = [];
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        if ((i + (side > 0 ? 1 : 0)) % 2 !== set) continue;
        const z = 0.15 - i * 0.12;
        parts.push(M.tube({ path: (t) => ({ x: side * (0.36 + t * 0.5), y: 0.14 + Math.sin(t * Math.PI) * 0.16 - t * 0.14, z: z - t * 0.06 * (i - 1.5) }), radius: (t) => 0.035 - t * 0.02, rings: 4, segments: 5, colorFn: () => "#c5552f" }));
      }
      return glow(M.merge(...parts), 0.2);
    };
    const legGeo = [crabLegs(0), crabLegs(1)];
    const crabAt = (x, z, heading, reach, speed, phase) => {
      const n = createNode({ geometry: crabShell, scale: { x: 0.9, y: 0.9, z: 0.9 } }), legs = legGeo.map((g) => createNode({ geometry: g }));
      addChild(n, ...legs); addChild(root, n);
      return { n, legs, x, z, dx: Math.cos(heading), dz: Math.sin(heading), reach, speed, phase, yaw: Math.atan2(-Math.sin(heading), Math.cos(heading)) };
    };
    // the first crosses the coin trail between the breach and the heap, sideways over the loose coins
    const crabs = [(() => { const t = 0.42, x = F[0] + (E[0] - F[0]) * t, z = F[2] + (E[2] - F[2]) * t; return crabAt(x, z, Math.atan2(E[0] - F[0], -(E[2] - F[2])), 3.5, 0.35, 0); })(), ...(() => { const p = toWorld([-21, 0, 7]); return [crabAt(p[0], p[2], 1.9, 2.8, 0.28, 2.1)]; })()];
    const creatures = (t) => {
      // the shark: an ellipse round the ship, nose along its path, a slow rise and fall, its tail sweeping
      const a = t * 0.1, ca = Math.cos(a), sa = Math.sin(a), SB = sa > 0 ? SBP : SBN, ox = AT.x + axis[0] * SC, oz = AT.z + axis[1] * SC;
      const px = ox + axis[0] * SA * ca + across[0] * SB * sa, pz = oz + axis[1] * SA * ca + across[1] * SB * sa;
      const vx = -axis[0] * SA * sa + across[0] * SB * ca, vz = -axis[1] * SA * sa + across[1] * SB * ca;
      // up over the bowsprit at the bow end, down along the hull's sides
      shark.position.x = px; shark.position.y = sharkY + 8 * Math.pow(Math.max(0, ca), 3) + Math.sin(t * 0.4) * 1.2; shark.position.z = pz;
      shark.rotation.y = Math.atan2(-vz, vx) + Math.sin(t * 2.2) * 0.05; shark.rotation.z = Math.cos(t * 0.4) * 0.06; shark.rotation.x = -0.12;
      tail.rotation.y = Math.sin(t * 2.2 + 1) * 0.38;
      // the crabs: sideways one way, a pause, back the other, legs stepping while they move
      for (const c of crabs) {
        const w = (t * c.speed + c.phase) % 4, f = w < 1.6 ? w / 1.6 : w < 2 ? 1 : w < 3.6 ? 1 - (w - 2) / 1.6 : 0, moving = (w < 1.6 || (w > 2 && w < 3.6)) ? 1 : 0;
        const e = f * f * (3 - 2 * f), x = c.x + c.dx * c.reach * (e - 0.5), z = c.z + c.dz * c.reach * (e - 0.5);
        c.n.position.x = x; c.n.position.z = z; c.n.position.y = groundAt(c, e) + 0.01 + moving * Math.abs(Math.sin(t * 14)) * 0.025;
        c.n.rotation.y = c.yaw + Math.sin(t * 0.7 + c.phase) * 0.15;
        c.legs[0].rotation.x = moving * Math.sin(t * 14) * 0.25; c.legs[1].rotation.x = -moving * Math.sin(t * 14) * 0.25;
      }
    };
    // ---- the lifeboat: small, warm and bright in front of the dark wreck, brimming with gold bitcoin; its name is on the broken sign beside it ----
    const port = [-across[0], -across[1]], off = (p, a, b) => [p[0] + port[0] * a + axis[0] * b, p[2] + port[1] * a + axis[1] * b];
    const LB = off(F, 9, -6), BYAW = YAW + 0.25;
    // tipped to lie along the seabed's slope under it, then a little more: one end and the far side dug in
    const bxw = [Math.cos(BYAW), -Math.sin(BYAW)], bzw = [Math.sin(BYAW), Math.cos(BYAW)], floorB = (u, w) => DM.floorAt(LB[0] + bxw[0] * u + bzw[0] * w, LB[1] + bxw[1] * u + bzw[1] * w);
    const BPITCH = Math.atan2(floorB(3, 0) - floorB(-3, 0), 6) - 0.03, BROLL = Math.atan2(floorB(0, -1.2) - floorB(0, 1.2), 2.4) + 0.07;
    const LP = [LB[0], DM.floorAt(LB[0], LB[1]) - 0.27, LB[1]];
    const lb = M.geometry(), extraNodes = [];
    // a face seen from both sides
    const quad = (g, pts, rgb, em) => { const v = pts.map((p) => M.pushVert(g, p[0], p[1], p[2])); M.face(g, v, rgb, { emissive: em }); M.face(g, [...v].reverse(), rgb, { emissive: em }); };
    const lbAdd = (g) => { const b = lb.verts.length / 3; for (const v of g.verts) lb.verts.push(v); for (const f of g.faces) lb.faces.push({ i: f.i.map((k) => k + b), color: f.color, emissive: f.emissive }); };
    const BLh = 3.4, BW = 1.15, BD = 1.05;
    const rocker = (x) => 0.18 * Math.pow(Math.abs(x) / BLh, 3);
    const hp = (x, t, side, inset = 1) => { const ax = Math.min(1, Math.abs(x) / BLh), top = BW * Math.pow(Math.max(0, 1 - Math.pow(ax, 3.2)), 0.55); return [x, rocker(x) + t * (BD + 0.28 * ax * ax - rocker(x)) + (inset < 1 ? 0.05 : 0), side * top * Math.pow(Math.sin(t * Math.PI / 2), 0.55) * inset]; };
    const STRAKES = ["#d8562a", "#c94b22", "#22324a", "#f4ead0", "#f4ead0", "#f4ead0", "#f4ead0", "#e8d9b6"].map(RGB), INSIDE = RGB("#a8692f"), INSIDE2 = RGB("#99602b"), RIM = RGB("#8a4f22");
    { const NS = 26, NK = 8;
      for (let s = 0; s < NS; s++) {
        const x0 = -BLh + 2 * BLh * s / NS, x1 = -BLh + 2 * BLh * (s + 1) / NS;
        for (let k = 0; k < NK; k++) {
          const t0 = k / NK, t1 = (k + 1) / NK;
          for (const side of [-1, 1]) {
            quad(lb, [hp(x0, t0, side), hp(x1, t0, side), hp(x1, t1, side), hp(x0, t1, side)], STRAKES[k], 0.4);
            quad(lb, [hp(x0, t0, side, 0.92), hp(x1, t0, side, 0.92), hp(x1, t1, side, 0.92), hp(x0, t1, side, 0.92)], k % 2 ? INSIDE : INSIDE2, 0.25);
          }
        }
        for (const side of [-1, 1]) quad(lb, [hp(x0, 1, side), hp(x1, 1, side), hp(x1, 1, side, 0.92), hp(x0, 1, side, 0.92)].map((p, i) => i < 2 ? [p[0], p[1] + 0.03, p[2]] : p), RIM, 0.3);
      }
    }
    // block letters five squares tall, for the sign
    const GLYPH = { B: ["110", "101", "110", "101", "110"], O: ["010", "101", "101", "101", "010"], A: ["010", "101", "111", "101", "101"], T: ["111", "010", "010", "010", "010"], I: ["111", "010", "010", "010", "111"], N: ["1001", "1101", "1011", "1001", "1001"], G: ["0111", "1000", "1011", "1001", "0111"], C: ["011", "100", "100", "100", "011"], D: ["110", "101", "101", "101", "110"], E: ["111", "100", "110", "100", "111"], H: ["101", "101", "111", "101", "101"], L: ["100", "100", "100", "100", "111"], U: ["101", "101", "101", "101", "111"], " ": ["0", "0", "0", "0", "0"] };
    // the gold bitcoin: a domed heap standing over the gunwales, covered in coins, a few big ones showing the ₿ on top
    const BTC = ["#f7a326", "#f59a1c", "#ffb547", "#f2a93b"].map(RGB);
    let btcN = 0;
    const btcCoin = (r = 0.17, cheap = false) => {
      const c = BTC[Math.floor(hash(btcN++, 7, 77) * 4)], band = [hex(mixC(c, [60, 25, 0], 0.45)), hex(mixC(c, [255, 248, 220], 0.35)), hex(mixC(c, [90, 40, 0], 0.3)), hex(c)];
      if (cheap) return M.lathe({ profile: [[r, 0], [r, 0.034], [0.001, 0.036]], segments: 8, color: (t) => t < 0.5 ? band[0] : band[1], emissive: 0.45 });
      return M.lathe({ profile: [[r, 0], [r, 0.034], [r * 0.82, 0.036], [r * 0.78, 0.027], [0.001, 0.035]], segments: 10, color: (t) => band[Math.min(3, Math.round(t * 4))], emissive: 0.45 });
    };
    const MARK = ["#7a3a06", "#ffe7b0", "#ffffff", "#fff1cc", "#fffaf0"];
    const heroCoin = (R = 0.34) => M.merge(M.lathe({ profile: [[R, 0], [R, 0.07], [R * 0.86, 0.075], [R * 0.82, 0.06], [0.001, 0.062]], segments: 16, color: (t) => t < 0.3 ? "#c46a0c" : t < 0.55 ? "#ffc35a" : "#f7931a", emissive: 0.5 }), M.moved(M.turnedX(DM.bitcoinMark(R * 0.24, MARK), -Math.PI / 2), 0, 0.064, 0));
    const LR = BLh * 0.78, WR = BW * 0.8, BASE = BD * 0.72, RISE = 0.6;
    const heapY = (s) => BASE + RISE * Math.pow(Math.max(0, 1 - s * s), 0.6);
    { const NR = 6, NA = 18, CORE = RGB("#8a5512"), ring = (j) => j / NR;
      for (let j = 0; j < NR; j++) for (let a = 0; a < NA; a++) {
        const p = (jj, aa) => { const s = ring(jj), an = aa / NA * Math.PI * 2; return [Math.cos(an) * LR * s, heapY(s), Math.sin(an) * WR * s]; };
        quad(lb, [p(j, a), p(j, a + 1), p(j + 1, a + 1), p(j + 1, a)], CORE, 0.2);
      }
    }
    const sparkleAt = [];
    for (let i = 0; i < 300; i++) {
      const s = Math.sqrt(hash(i, 1, 55)) * 0.98, an = hash(i, 2, 55) * Math.PI * 2, x = Math.cos(an) * LR * s, z = Math.sin(an) * WR * s;
      // the middle of the heap is coins on coins, so those are the plain ones; the rim, in view from the sand, keeps detail
      lbAdd(M.moved(lying(btcCoin(0.15 + hash(i, 3, 55) * 0.05, s < 0.72), an, 0.15 + s * 0.55, i + 900), x, heapY(s) + 0.012, z));
      if (i % 23 === 0) sparkleAt.push([x, heapY(s) + 0.06, z]);
    }
    for (const [i, [x, z, tip, turn]] of [[-1.2, -0.25, 0.5, 0.3], [0.2, -0.45, 0.75, -0.2], [1.3, -0.2, 0.55, 0.6], [-0.3, 0.3, 0.3, 2.4], [0.9, 0.35, 0.4, 1.9], [-2, 0, 0.6, -0.6], [2.1, -0.1, 0.65, 0.2]].entries()) {
      const s = Math.hypot(x / LR, z / WR);
      // leaning back toward the -z side, where the eye comes from, so their marks show
      lbAdd(M.moved(M.turnedY(M.turnedX(heroCoin(0.3 + (i % 3) * 0.03), -tip), turn), x, heapY(s) + 0.1, z));
      sparkleAt.push([x, heapY(s) + 0.3, z]);
    }
    // coins pouring over the near gunwale and down the side
    // (only past the ends of the name, and along the gunwale's top, so the name stays readable)
    for (let i = 0; i < 36; i++) {
      const end = true, x = end ? (i % 2 ? 1 : -1) * (2.75 + hash(i, 1, 66) * 0.45) : (hash(i, 1, 66) - 0.5) * 3.4, t = end ? 1 - hash(i, 2, 66) * 0.8 : 0.985 + hash(i, 2, 66) * 0.03, p = hp(x, t, -1);
      lbAdd(M.moved(M.turnedY(M.turnedX(btcCoin(0.15 + hash(i, 3, 66) * 0.04), -1.2 - hash(i, 4, 66) * 0.3), (hash(i, 5, 66) - 0.5) * 0.6), x, p[1] + 0.02, p[2] - 0.03));
    }
    // an oar laid across the heap
    lbAdd(M.tube({ path: (t) => ({ x: -2.3 + t * 3.9, y: BD + 0.55 - t * 0.2, z: 0.35 - t * 1.55 }), radius: () => 0.045, rings: 1, segments: 5, colorFn: () => "#c99256" }));
    lbAdd(M.moved(M.turnedY(M.bevelBox({ w: 0.6, h: 0.05, d: 0.2, color: "#c99256" }), Math.atan2(1.55, 3.9)), 1.85, BD + 0.33, -1.38));
    // A crack down the side that faces the wreck's visitors, from the gunwale through the cream and the stripe: a dark split
    // that zigzags and narrows as it goes, pale splintered wood along its lips, a short branch off it, and a broken notch
    // out of the rim where it starts. Not big, but it reads from across the sand.
    { const VIEW = Math.sign(bzw[0] * port[0] + bzw[1] * port[1]), SPLIT = RGB("#1a120c"), RAW = RGB("#d9b98a");
      const on = (x, t, lift) => { const p = hp(x, t, VIEW); return [p[0], p[1], p[2] + VIEW * lift]; };
      // (x, t) points down the crack; the split is drawn as a strip on the hull, its width tapering to nothing
      const run = (pts, w0) => {
        for (let i = 0; i < pts.length - 1; i++) {
          const [xa, ta] = pts[i], [xb, tb] = pts[i + 1], wa = w0 * (1 - i / (pts.length - 1)), wb = w0 * (1 - (i + 1) / (pts.length - 1));
          quad(lb, [on(xa - wa, ta, 0.012), on(xb - wb, tb, 0.012), on(xb + wb, tb, 0.012), on(xa + wa, ta, 0.012)], SPLIT, 0.05);
          // the raw wood showing just either side of the split
          for (const sgn of [-1, 1]) quad(lb, [on(xa + sgn * wa, ta, 0.01), on(xb + sgn * wb, tb, 0.01), on(xb + sgn * (wb + 0.025), tb, 0.01), on(xa + sgn * (wa + 0.025), ta, 0.01)], RAW, 0.3);
        }
      };
      const main = [[0.55, 1], [0.48, 0.9], [0.62, 0.8], [0.5, 0.7], [0.6, 0.6], [0.52, 0.5], [0.58, 0.41], [0.54, 0.33]];
      run(main, 0.06);
      run([[0.6, 0.6], [0.78, 0.55], [0.86, 0.47], [0.98, 0.44]], 0.03);
      // a bite out of the gunwale where it starts
      const notch = [[0.45, 1.0], [0.55, 0.9], [0.66, 1.0]];
      quad(lb, [on(notch[0][0], 1.0, 0.014), on(notch[1][0], 0.93, 0.014), on(notch[2][0], 1.0, 0.014), on(0.55, 1.0, 0.014)].map((p, i) => i === 3 ? [p[0], p[1] + 0.035, p[2]] : p), SPLIT, 0.05);
      for (let k = 0; k < 4; k++) lbAdd(M.moved(M.turnedZ(M.box({ w: 0.035, h: 0.09 + hash(k, 8, 91) * 0.06, d: 0.03, color: "#d9b98a", emissive: 0.3 }), (hash(k, 9, 91) - 0.5) * 0.9), 0.47 + k * 0.06, BD + 0.06, VIEW * (hp(0.55, 1, 1)[2] + 0.01)));
    }
    for (const f of lb.faces) if (!f.emissive) f.emissive = 0.35;
    M.turnedY(M.turnedZ(M.turnedX(lb, BROLL), BPITCH), BYAW);
    const xf = (p) => { const g = M.geometry(); M.pushVert(g, p[0], p[1], p[2]); M.turnedY(M.turnedZ(M.turnedX(g, BROLL), BPITCH), BYAW); return [g.verts[0] + LP[0], g.verts[1] + LP[1], g.verts[2] + LP[2]]; };
    const lifeboat = createNode({ position: { x: LP[0], y: LP[1], z: LP[2] }, geometry: lb });
    addChild(root, lifeboat);
    // Settled into the seabed: the keel and the lower planks under the sand, which banks up against the hull where it
    // meets it, coloured as the Deep's own sand is (by height and the same slow noise).
    { const SANDS = ["#14465c", "#286a7a", "#6f9689", "#1a6379"].map(RGB), mixS = (a, b, t) => mixC(a, b, Math.max(0, Math.min(1, t)));
      const sandRGB = (x, z) => { const h = DM.floorAt(x, z), n = Math.sin(x * 0.07 + Math.cos(z * 0.05) * 1.7) * 0.5 + Math.sin(z * 0.083 - x * 0.031) * 0.35 + Math.sin((x - z) * 0.19) * 0.15; return mixS(h < 0 ? mixS(SANDS[0], SANDS[1], h / 2 + 1) : mixS(SANDS[1], SANDS[2], h / 3), SANDS[3], n * 0.6); };
      // where each station's planks meet the sand, found by halving the height up the side
      const meet = (x, side) => { let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2, q = xf(hp(x, m, side)); if (q[1] < DM.floorAt(q[0], q[2]) + 0.1) lo = m; else hi = m; } return xf(hp(x, lo, side)); };
      const c0 = xf([0, 0, 0]), ring = [];
      for (let k = 0; k <= 20; k++) ring.push(meet(-BLh * 0.98 + BLh * 1.96 * k / 20, -1));
      for (let k = 20; k >= 0; k--) ring.push(meet(-BLh * 0.98 + BLh * 1.96 * k / 20, 1));
      const bank = M.geometry(), bands = [[0, 0.05], [0.35, 0.1], [0.8, 0.04], [1.3, -0.04]];
      const rows = bands.map(([out, up], bi) => ring.map((p, k) => {
        // out from the boat's middle line, a little further at the ends where the sand drifts against the stems
        const ax = xf([Math.max(-BLh, Math.min(BLh, (k <= 20 ? -BLh * 0.98 + BLh * 1.96 * k / 20 : -BLh * 0.98 + BLh * 1.96 * (41 - k) / 20) * 0.8)), 0, 0]);
        let dx = p[0] - ax[0], dz = p[2] - ax[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const wob = 1 + (hash(k, bi, 19) - 0.5) * 0.35, x = p[0] + dx * out * wob, z = p[2] + dz * out * wob;
        return [x, bi ? DM.floorAt(x, z) + up * wob : p[1] + up * 0.6, z];
      }));
      for (let b = 0; b + 1 < rows.length; b++) for (let k = 0; k < ring.length; k++) {
        const n = (k + 1) % ring.length, pts = [rows[b][k], rows[b][n], rows[b + 1][n], rows[b + 1][k]], mx = (pts[0][0] + pts[2][0]) / 2, mz = (pts[0][2] + pts[2][2]) / 2;
        quad(bank, pts.map((q) => [q[0] - c0[0], q[1] - c0[1], q[2] - c0[2]]), sandRGB(mx, mz), 0);
      }
      const bankNode = createNode({ position: { x: c0[0], y: c0[1], z: c0[2] }, geometry: bank });
      addChild(root, bankNode); extraNodes.push(bankNode);
    }
    // gold bitcoin spilled on the sand round the boat, mostly on the near side
    for (let i = 0; i < 70; i++) {
      // none lying close under the name, where they would stand in front of it
      const b = (hash(i, 2, 88) - 0.5) * 7.5, [x, z] = off(LP, (Math.abs(b) < 2.6 ? BW * 1.3 + 1.1 : BW * 1.3) + Math.pow(hash(i, 1, 88), 1.6) * 3.2, b);
      put(M.turnedY(M.turnedX(btcCoin(0.15 + hash(i, 3, 88) * 0.04), hash(i, 4, 88) * 0.1), hash(i, 5, 88) * 6.3), x, DM.floorAt(x, z) + 0.015 + hash(i, 6, 88) * 0.02, z);
    }
    for (const [a, b, turn] of [[2.6, -1.2, 0.4], [3.4, 1.6, 2]]) { const [x, z] = off(LP, a, b); put(M.turnedY(heroCoin(0.3), turn), x, DM.floorAt(x, z) + 0.01, z); }
    // ---- a trail of the "lost" coins, leaking off the Deep's main path toward the lifeboat: a coin every metre or so
    // where it leaves the path, closer and closer together as it nears the boat, so a swimmer on the path crosses it
    // and follows it in. The path runs down x = 0 from the start to the Rai Gate; the trail ends on the boat's open side. ----
    {
      const T0 = [1.6, 9], TC = [5, -7.5], T1 = [LP[0] + port[0] * 3.4, LP[2] + port[1] * 3.4], N = 78;
      for (let i = 0; i < N; i++) {
        // u even along the count, t bunched toward the boat: sparse at the path, thick at the end
        const u = (i + hash(i, 1, 303) * 0.6) / N, t = Math.pow(u, 0.62), a = 1 - t;
        const cx = a * a * T0[0] + 2 * a * t * TC[0] + t * t * T1[0], cz = a * a * T0[1] + 2 * a * t * TC[1] + t * t * T1[1];
        const tx = 2 * a * (TC[0] - T0[0]) + 2 * t * (T1[0] - TC[0]), tz = 2 * a * (TC[1] - T0[1]) + 2 * t * (T1[1] - TC[1]), tl = Math.hypot(tx, tz);
        const side = (hash(i, 2, 303) - 0.5) * (0.5 + t * 1.6), x = cx - tz / tl * side, z = cz + tx / tl * side;
        const g = hash(i, 3, 303) < 0.75 ? btcCoin(0.17 + hash(i, 4, 303) * 0.05) : coinGeo(0.15 + hash(i, 4, 303) * 0.04, hash(i, 5, 303) < 0.3);
        // tipped a little, so each catches the light from above as it is passed
        put(M.turnedY(M.turnedX(g, 0.12 + hash(i, 6, 303) * 0.25), hash(i, 7, 303) * 6.3), x, DM.floorAt(x, z) + 0.03, z);
      }
    }
    // ---- hardware wallets, three of them, every one drowned past saving: dead black glass crazed with cracks and fogged
    // with seawater, salt and verdigris on the metal, a barnacle settling in. A dull ₿ printed on each case says what they
    // were. With the devices beyond repair and no backup anywhere aboard, the only way to the coins is a backup kept dry,
    // ashore. Generic devices, not any maker's. ----
    const PRINT_INK = ["#3a2410", "#7a4a1c", "#a8763e", "#8a5a26", "#9c6a30"];
    const printed = (size, x, y, z) => M.moved(M.turnedX(DM.bitcoinMark(size, PRINT_INK), -Math.PI / 2), x, y, z);
    // a dead screen facing up: black glass, a murky tide line of water inside, and cracks running out from where it hit
    const deadScreen = (w, d, x, y, z, seed) => {
      const parts = [M.moved(M.box({ w, h: 0.012, d, color: "#06090c" }), x, y, z),
        M.moved(M.box({ w: w * 0.96, h: 0.013, d: d * 0.42, color: "#18332e" }), x, y, z + d * 0.27)];
      const hx = x + (hash(seed, 1, 95) - 0.5) * w * 0.4, hz = z + (hash(seed, 2, 95) - 0.5) * d * 0.3, reach = Math.max(w, d) * 0.62;
      for (let k = 0; k < 7; k++) {
        let a = k / 7 * Math.PI * 2 + hash(seed, k, 96) * 0.6, px = hx, pz = hz;
        for (let j = 0; j < 3; j++) {
          const len = reach * (0.22 + hash(seed, k * 3 + j, 97) * 0.2), qx = px + Math.cos(a) * len, qz = pz + Math.sin(a) * len;
          if (Math.abs(qx - x) > w / 2 || Math.abs(qz - z) > d / 2) break;
          parts.push(M.moved(M.turnedY(M.box({ w: len, h: 0.004, d: 0.006, color: "#8d9aa3", emissive: 0.12 }), -a), (px + qx) / 2, y + 0.008, (pz + qz) / 2));
          px = qx; pz = qz; a += (hash(seed, k * 3 + j, 98) - 0.5) * 0.9;
        }
      }
      return parts;
    };
    // salt and verdigris crusted on a part, a few flat blobs
    const crust = (x, y, z, spread, n, seed) => Array.from({ length: n }, (_, k) => M.moved(M.lathe({ profile: [[0.001, 0], [0.01 + hash(seed, k, 99) * 0.012, 0], [0.007, 0.004], [0.001, 0.005]], segments: 5, color: () => k % 2 ? "#5f8072" : "#9aa597" }), x + (hash(seed, k, 100) - 0.5) * spread, y, z + (hash(seed, k, 101) - 0.5) * spread));
    // a USB-C cable trailing from (x, z) out over the sand, given in the device's own frame before it is turned
    const cable = (x, y, z, dir, len, seed) => M.tube({ path: (t) => ({ x: x + dir * t * len, y: y - Math.min(t * 3, 1) * (y + 0.02), z: z + Math.sin(t * 5 + seed) * 0.22 * t }), radius: () => 0.022, rings: 14, segments: 5, colorFn: (t) => t < 0.06 ? "#c3c8ce" : "#2a2d33" });
    const plug = (x, y, z) => M.moved(M.bevelBox({ w: 0.06, h: 0.035, d: 0.09, color: "#c3c8ce" }), x, y, z);
    // the first: a bar with a screen and two buttons, a key ring at one end, a cable still plugged in at the other
    const walletA = () => glow(M.merge(
      M.bevelBox({ w: 0.8, h: 0.12, d: 0.38, color: "#262a31" }),
      ...deadScreen(0.42, 0.26, 0.06, 0.062, 0, 1),
      printed(0.02, -0.38, 0.062, 0.12),
      ...[-1, 1].map((s) => M.moved(M.bevelBox({ w: 0.07, h: 0.03, d: 0.07, color: "#9aa1ab" }), -0.24, 0.07, s * 0.09)),
      M.moved(M.lathe({ profile: [[0.09, -0.02], [0.11, -0.02], [0.11, 0.02], [0.09, 0.02]], segments: 10, color: () => "#8a9188" }), -0.5, 0, 0),
      ...crust(-0.27, 0.085, 0, 0.12, 4, 1), ...crust(0.36, 0.06, 0, 0.08, 3, 2),
      M.moved(barnacle(0.06, 1), -0.33, 0.06, -0.12),
      plug(0.43, 0, 0), cable(0.46, 0, 0, 1, 1.6, 1)), 0.12);
    // the second: a tall slab with a screen up top, PIN dots under it and a keypad, lying face up
    const walletB = () => { const parts = [M.bevelBox({ w: 0.48, h: 0.07, d: 0.86, color: "#1f2328" }),
        ...deadScreen(0.38, 0.3, 0, 0.037, -0.2, 2), printed(0.025, 0, 0.037, 0.4)];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) parts.push(M.moved(M.bevelBox({ w: 0.09, h: 0.025, d: 0.07, color: r === 2 && c === 2 ? "#8a5a2a" : "#4a5058" }), (c - 1) * 0.12, 0.045, 0.1 + r * 0.1));
      parts.push(M.moved(M.box({ w: 0.12, h: 0.03, d: 0.03, color: "#8a9188" }), 0, 0, 0.44), ...crust(0, 0.06, 0.2, 0.3, 6, 3), M.moved(barnacle(0.07, 3), 0.17, 0.035, 0.36));
      return glow(M.merge(...parts), 0.12); };
    // the third: a stick with a plug and a strip of a screen, small enough to lose in a pocket, or a lifeboat
    const walletC = () => glow(M.merge(
      M.bevelBox({ w: 0.62, h: 0.08, d: 0.18, color: "#30353c" }),
      ...deadScreen(0.3, 0.12, 0.03, 0.042, 0, 3), printed(0.014, -0.22, 0.042, 0),
      M.moved(M.bevelBox({ w: 0.1, h: 0.04, d: 0.1, color: "#8a9188" }), 0.35, 0, 0), ...crust(0.33, 0.025, 0, 0.08, 3, 4)), 0.12);
    const WP = (() => { const [x, z] = off(LP, 3.8, 2.4); return [x, DM.floorAt(x, z) - 0.03, z]; })();
    // the first, half buried, its ring end dug in and its cable snaking off over the coins
    { const w = walletA(); for (let i = 0; i < w.verts.length; i++) w.verts[i] *= 1.25; put(M.turnedY(M.turnedZ(w, 0.3), 2.2), WP[0], WP[1], WP[2]); }
    // the second, face up on the coins past the far end of the lifeboat from the sign
    const WP2 = (() => { const [x, z] = off(LP, 5.2, 0.9); return [x, DM.floorAt(x, z) + 0.05, z]; })();
    put(M.turnedY(M.turnedX(walletB(), 0.08), Math.atan2(port[0], port[1]) + 0.4), WP2[0], WP2[1], WP2[2]);
    // the third, on top of the lifeboat's heap of bitcoin
    const WP3 = (() => { const lx = 0.9, lz = -0.35; return xf([lx, heapY(Math.hypot(lx / LR, lz / WR)) + 0.07, lz]); })();
    put(M.turnedY(M.turnedZ(walletC(), -0.12), BYAW + 0.7), WP3[0], WP3[1], WP3[2]);
    // ---- a skull in the sand, the only witness ----
    const SP = (() => { const [x, z] = off(LP, 2.6, -4.4); return [x, DM.floorAt(x, z) - 0.1, z]; })();
    { const BONE = "#d9cdb0", HOLE = "#1d1612";
      const parts = [M.lathe({ profile: [[0.19, 0], [0.29, 0.07], [0.33, 0.2], [0.31, 0.34], [0.22, 0.45], [0.001, 0.5]], segments: 10, color: () => BONE, emissive: 0.15 }),
        M.moved(M.box({ w: 0.2, h: 0.12, d: 0.3, color: BONE, emissive: 0.15 }), 0.2, 0.03, 0)];
      for (const s of [-1, 1]) parts.push(M.moved(M.box({ w: 0.1, h: 0.11, d: 0.11, color: HOLE }), 0.27, 0.22, s * 0.11));
      parts.push(M.moved(M.box({ w: 0.08, h: 0.07, d: 0.05, color: HOLE }), 0.3, 0.12, 0));
      for (let k = -2; k <= 2; k++) parts.push(M.moved(M.box({ w: 0.04, h: 0.1, d: 0.012, color: HOLE }), 0.3, 0.03, k * 0.055));
      const sk = M.merge(...parts);
      // facing out toward the swimmer coming in, head cocked
      put(M.turnedY(M.turnedZ(M.turnedX(sk, 0.25), 0.15), Math.atan2(-port[1], port[0]) - 0.5), SP[0], SP[1], SP[2]);
    }
    // ---- a small sign stuck in the sand by the lifeboat, BOATING ACCIDENT, its board snapped: the left of it still nailed
    // to the leaning post and hanging askew, the rest fallen face up in the sand beside it ----
    const SG = (() => { const [x, z] = off(LP, 4.6, -2.4); return [x, DM.floorAt(x, z), z]; })();
    { const WOOD = "#7a5a3c", GRAIN = "#634830", POST = "#5a4330", PAINT = "#e9dfc4", PX = 0.036, BWD = 1.36, BH = 0.6, SNAP = 0.86;
      const lines = ["BOATING", "ACCIDENT"].map((t) => { const rows = ["", "", "", "", ""]; for (const [i, ch] of [...t].entries()) for (let r = 0; r < 5; r++) rows[r] += GLYPH[ch][r] + (i < t.length - 1 ? "0" : ""); return rows; });
      // one piece of the board, from x0 to x1 along it (0 its left edge), its paint cut where it snapped
      const piece = (x0, x1, edge) => {
        const parts = [M.moved(M.bevelBox({ w: x1 - x0, h: BH, d: 0.06, color: WOOD }), (x0 + x1) / 2, 0, 0)];
        for (const y of [-0.17, 0.06, 0.21]) parts.push(M.moved(M.box({ w: x1 - x0 - 0.05, h: 0.012, d: 0.064, color: GRAIN }), (x0 + x1) / 2, y, 0));
        for (const [li, rows] of lines.entries()) {
          const left = (BWD - rows[0].length * PX) / 2, top = li ? -0.04 : 0.18;
          for (let r = 0; r < 5; r++) for (let c = 0; c < rows[r].length;) {
            if (rows[r][c] !== "1") { c++; continue; }
            let e = c; while (rows[r][e + 1] === "1") e++;
            const a = Math.max(left + c * PX, x0 + 0.01), b = Math.min(left + (e + 1) * PX, x1 - 0.01);
            if (b > a) parts.push(M.moved(M.box({ w: b - a, h: PX, d: 0.01, color: PAINT, emissive: 0.25 }), (a + b) / 2, top - r * PX, 0.032));
            c = e + 1;
          }
        }
        // splinters along the snapped end
        for (let k = 0; k < 6; k++) parts.push(M.moved(M.turnedZ(M.box({ w: 0.07 + hash(k, edge, 5) * 0.08, h: 0.025, d: 0.045, color: k % 2 ? WOOD : "#9a7a58" }), (hash(k, edge, 6) - 0.5) * 0.9), edge ? x1 + 0.02 : x0 - 0.02, -0.26 + k * 0.1, 0));
        return M.merge(...parts);
      };
      const nail = [0.36, 0.06], face = Math.atan2(port[0], port[1]);
      const held = M.moved(M.turnedZ(M.moved(piece(0, SNAP, 1), -nail[0], -nail[1], 0), -0.24), 0, 1.0, 0.08);
      const post = M.moved(M.bevelBox({ w: 0.1, h: 1.55, d: 0.1, color: POST }), 0, 0.5, 0);
      const nailHead = M.moved(M.box({ w: 0.04, h: 0.04, d: 0.02, color: "#9aa0a6", emissive: 0.2 }), 0, 1.0, 0.12);
      const sg = M.merge(post, held, nailHead);
      for (const f of sg.faces) if (!f.emissive) f.emissive = 0.18;
      put(M.turnedY(M.turnedX(M.turnedZ(sg, 0.1), -0.06), face), SG[0], SG[1] - 0.25, SG[2]);
      // the broken-off end, face up and half in the sand
      const fall = M.moved(piece(SNAP, BWD, 0), -(SNAP + BWD) / 2, 0, 0);
      for (const f of fall.faces) if (!f.emissive) f.emissive = 0.18;
      const [fx, fz] = off(LP, 5.5, -1.3);
      put(M.turnedY(M.turnedZ(M.turnedX(fall, -Math.PI / 2 + 0.1), 0.08), face + 0.5), fx, DM.floorAt(fx, fz) + 0.005, fz);
    }
    // ---- the other oar, snapped in two: the two halves lying on the sand in front of the boat ----
    { const OAR = "#b8763a", OAR2 = "#9a5f2c", RAW = "#f0d6a8", TIP = "#d8562a";
      const splinters = (x, y, z, dir) => { const parts = []; for (let k = 0; k < 5; k++) parts.push(M.moved(M.turnedZ(M.box({ w: 0.12 + hash(k, 2, 93) * 0.1, h: 0.018, d: 0.018, color: k % 2 ? RAW : OAR }), (hash(k, 3, 93) - 0.5) * 0.5), x + dir * 0.06, y + (hash(k, 4, 93) - 0.5) * 0.06, z + (hash(k, 5, 93) - 0.5) * 0.06)); return parts; };
      // the blade half, the shaft ending in splinters where it snapped
      const blade = M.merge(
        M.tube({ path: (t) => ({ x: t * 1.3, y: 0, z: 0 }), radius: () => 0.06, rings: 1, segments: 6, colorFn: () => OAR }),
        // the blade, painted at its tip in the lifeboat's red
        M.moved(M.bevelBox({ w: 0.55, h: 0.07, d: 0.3, color: OAR2 }), -0.2, 0, 0),
        M.moved(M.bevelBox({ w: 0.26, h: 0.075, d: 0.3, color: TIP }), -0.6, 0, 0),
        M.moved(M.lathe({ profile: [[0.001, 0], [0.062, 0], [0.062, 0.012], [0.001, 0.012]], segments: 6, color: () => RAW }), 1.3, 0, 0),
        ...splinters(1.3, 0, 0, 1));
      glow(blade, 0.4);
      const run = Math.atan2(-axis[1], axis[0]);
      // on the open sand in front of the boat, the blade to the left, the broken ends facing each other across a gap
      for (let i = 0; i < blade.verts.length; i++) blade.verts[i] *= 1.3;
      const [bx, bz] = off(LP, 2.35, 2.2);
      put(M.turnedY(M.turnedZ(blade, 0.05), run + Math.PI + 0.12), bx, DM.floorAt(bx, bz) + 0.07, bz);
      // the handle half, a little further along, its snapped end toward the blade's
      const handle = M.merge(
        M.tube({ path: (t) => ({ x: t * 1.4, y: 0, z: 0 }), radius: () => 0.06, rings: 1, segments: 6, colorFn: () => OAR }),
        M.moved(M.tube({ path: (t) => ({ x: t * 0.28, y: 0, z: 0 }), radius: () => 0.07, rings: 1, segments: 6, colorFn: () => OAR2 }), 1.4, 0, 0),
        ...splinters(0, 0, 0, -1));
      glow(handle, 0.4);
      for (let i = 0; i < handle.verts.length; i++) handle.verts[i] *= 1.3;
      const [hx, hz] = off(LP, 2.6, 0.15);
      put(M.turnedY(M.turnedZ(handle, 0.04), run + Math.PI - 0.2), hx, DM.floorAt(hx, hz) + 0.07, hz);
    }
    // ---- life round the lifeboat: a small school of reef fish, bubbles, seaweed swaying, and coins catching the light ----
    const school = [];
    // copies of the Deep's fish, which it draws as one fixed batch: nodes on the same geometry would join that batch
    { const kinds = DM.fish().map((g) => ({ ...g }));
      for (let k = 0; k < 9; k++) { const n = createNode({ geometry: kinds[k % kinds.length] }); addChild(root, n); school.push({ n, k, r: 4.5 + (k % 4) * 0.7, h: 1.6 + (k % 3) * 0.7, ph: k * 0.55 }); }
    }
    const FC = off(LP, 2.5, 0);
    const lbBubbles = [];
    for (let i = 0; i < 8; i++) {
      const src = i < 6 ? xf([(hash(i, 1, 44) - 0.5) * 3, BD + 0.6, (hash(i, 2, 44) - 0.5) * 1]) : WP;
      const n = createNode({ geometry: DM.bubble(), position: { x: src[0], y: src[1], z: src[2] }, scale: { x: 0.12, y: 0.12, z: 0.12 } }); addChild(root, n);
      lbBubbles.push({ n, src, off: hash(i, 3, 44), s: 0.07 + hash(i, 4, 44) * 0.1 });
    }
    const weedGeos = [0, 1].map((v) => { const g = M.geometry(), was = tgt; tgt = g; tuft(0, 0, 0, 4 + v, 2.2 + v * 0.8, v * 1.3, 0.12, 6.3); tgt = was; return g; });
    const sway = [[1.5, -5.2], [1.2, 5.4], [-1.6, -4.4], [-1.4, 4.2], [4.5, -7], [4.5, 7.2], [-2.4, 0.5]].map(([a, b], i) => {
      const [x, z] = off(LP, a, b);
      const n = createNode({ geometry: weedGeos[i % 2], position: { x, y: DM.floorAt(x, z) - 0.05, z } }); addChild(root, n);
      return { n, ph: i * 1.7 };
    });
    const star = M.merge(M.box({ w: 0.55, h: 0.035, d: 0.035, color: "#fff6d8", emissive: 1 }), M.box({ w: 0.035, h: 0.55, d: 0.035, color: "#fff6d8", emissive: 1 }), M.box({ w: 0.035, h: 0.035, d: 0.55, color: "#fff6d8", emissive: 1 }));
    const glints = [...sparkleAt.map(xf), ...Array.from({ length: 6 }, (_, i) => { const t = 0.2 + i * 0.13, x = F[0] + (E[0] - F[0]) * t, z = F[2] + (E[2] - F[2]) * t; return [x, DM.floorAt(x, z) + 0.12, z]; })].map((p, i) => {
      const n = createNode({ geometry: star, position: { x: p[0], y: p[1], z: p[2] } }); n.visible = false; addChild(root, n);
      return { n, ph: hash(i, 1, 33) * 20, rate: 0.5 + hash(i, 2, 33) * 0.5 };
    });
    const life = (t) => {
      for (const f of school) {
        const a = t * 0.32 + f.ph, x = FC[0] + Math.cos(a) * f.r, z = FC[1] + Math.sin(a) * f.r * 0.7;
        f.n.position.x = x; f.n.position.z = z; f.n.position.y = DM.floorAt(x, z) + f.h + Math.sin(t * 0.9 + f.k) * 0.3;
        f.n.rotation.y = Math.atan2(-Math.sin(a) * f.r, Math.cos(a) * f.r * 0.7) + Math.sin(t * 7 + f.k) * 0.12;
      }
      for (const b of lbBubbles) { const u = (t * 0.12 + b.off) % 1; b.n.position.x = b.src[0] + Math.sin(t * 2 + b.off * 9) * 0.15; b.n.position.y = b.src[1] + u * 16; b.n.position.z = b.src[2]; const s = b.s * (0.6 + u); b.n.scale.x = b.n.scale.y = b.n.scale.z = s; }
      for (const w of sway) { w.n.rotation.z = Math.sin(t * 0.7 + w.ph) * 0.14; w.n.rotation.x = Math.cos(t * 0.55 + w.ph) * 0.09; }
      for (const g of glints) {
        const s = Math.pow(Math.max(0, Math.sin(t * g.rate + g.ph)), 30);
        g.n.visible = s > 0.03; g.n.scale.x = g.n.scale.y = g.n.scale.z = s; g.n.rotation.y = t * 0.8 + g.ph; g.n.rotation.z = 0.6;
      }
    };
    // ---- tap to look closer: five finds, a deadpan caption each, an ending once all five are found ----
    // each find pokes a hole in the official story, lost at sea, so by the fifth the ending only has to say it
    const FINDS = {
      ship: ["The Bailout", "Sank on a calm, sunny day. No storm on record. Very sad."],
      skull: ["The skull", "The only witness. Has declined to comment."],
      lifeboat: ["The lifeboat", "Launched in good order and still full. Officially, the bitcoin went down with the ship."],
      coins: ["The coins", "Every one of these is lost. It says so in the paperwork. They look very found."],
      wallet: ["The wallets", "Drowned, every one, beyond repair. No backup anywhere aboard. Someone kept that dry."]
    };
    const ORDER = ["ship", "skull", "lifeboat", "coins", "wallet"];
    // A numbered evidence marker stands by each clue once it is found, so what is left to find shows at a glance, on a
    // phone too: a little yellow tent card, popping up when its find is revealed and gone again on Start over.
    const DIGIT = ["010110010010111", "110001010100111", "110001010001110", "101101111001001", "111100110001110"];
    const markerGeo = (n) => {
      const g = M.geometry(), W = 0.52, TH = 0.46, lean = 0.32, Y = RGB("#f2c230"), INK = RGB("#14161a");
      for (const side of [-1, 1]) {
        // one face of the tent, leaning in to the ridge
        const at = (u, v, out) => [u, v * Math.cos(lean), side * (TH - v) * Math.sin(lean) + side * out];
        H.both(g, [at(-W / 2, 0, 0), at(W / 2, 0, 0), at(W / 2, TH, 0), at(-W / 2, TH, 0)], "#f2c230", "#c99a1e");
        const px = 0.062;
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (DIGIT[n][r * 3 + c] === "1") {
          const u0 = (c - 1.5) * px * side, v0 = TH * 0.78 - r * px;
          quad(g, [at(u0, v0, 0.006), at(u0 + px * side, v0, 0.006), at(u0 + px * side, v0 - px, 0.006), at(u0, v0 - px, 0.006)], INK, 0.2);
        }
      }
      for (const f of g.faces) if (!f.emissive) f.emissive = 0.55;
      return g;
    };
    const MARK_AT = {
      ship: (() => { const [x, z] = off(F, 2.2, 1.5); return [x, z]; })(),
      lifeboat: off(LP, 1.8, -3.3),
      coins: off([E[0], 0, E[2]], 2.6, 0),
      wallet: off(WP, 0.8, 0.6),
      skull: off(SP, 0.7, 0.4)
    };
    const markers = {};
    for (const [i, id] of ORDER.entries()) {
      const [x, z] = MARK_AT[id], n = createNode({ geometry: markerGeo(i), position: { x, y: DM.floorAt(x, z), z } });
      n.rotation.y = Math.atan2(port[0], port[1]) + (hash(i, 7, 61) - 0.5) * 0.5; n.visible = false; addChild(root, n);
      markers[id] = { n, at: -1 };
    }
    // The lifeboat calls from across the Deep: two big glints on its heap that only flash when you are far off, sized by
    // distance so they read from anywhere in sight. Swim close and the title card and the finds take over.
    const NEAR = 24, FAR = 32;
    const beacons = sparkleAt.slice(-2).map(xf).map((p, i) => { const n = createNode({ geometry: star, position: { x: p[0], y: p[1] + 0.2, z: p[2] } }); n.visible = false; addChild(root, n); return { n, ph: i * 1.3 }; });
    let close = false;
    const spheres = [
      ...[-13, -6.5, 0, 6.5, 13].map((x) => ({ id: "ship", c: toWorld([x, 0, 0]), r: 8.5 })),
      ...[-6, 4].map((x) => ({ id: "ship", c: toWorld([x, 14, 0]), r: 7 })),
      // the upper hull, the rails and the raised castles, which stand above the middle band; and the lantern, which
      // is the first thing most swimmers see of the wreck
      ...[-13, -8, -3, 2, 7, 12].map((x) => ({ id: "ship", c: toWorld([x, topAt(x) - 1.2, 0]), r: 6 })),
      ...[-2, 0, 2].map((x) => ({ id: "lifeboat", c: xf([x, BD * 0.6, 0]), r: 1.7 })),
      { id: "coins", c: [E[0], DM.floorAt(E[0], E[2]) + 0.6, E[2]], r: 2.4 },
      ...[0.15, 0.45, 0.75].map((t) => { const x = F[0] + (E[0] - F[0]) * t, z = F[2] + (E[2] - F[2]) * t; return { id: "coins", c: [x, DM.floorAt(x, z) + 0.3, z], r: 1.6 }; }),
      // low beside the boat, so they never cover its hull
      ...[[2.4, -2.2], [2.4, -0.8], [2.6, 0.8], [2.6, 2.2]].map(([a, b]) => { const [x, z] = off(LP, a, b); return { id: "coins", c: [x, DM.floorAt(x, z) - 0.25, z], r: 0.75 }; }),
      { id: "wallet", c: [WP[0], WP[1] + 0.15, WP[2]], r: 0.6, small: true },
      { id: "wallet", c: [WP2[0], WP2[1] + 0.1, WP2[2]], r: 0.55, small: true },
      { id: "wallet", c: [WP3[0], WP3[1] + 0.05, WP3[2]], r: 0.45, small: true },
      { id: "lifeboat", c: [SG[0], SG[1] + 0.8, SG[2]], r: 0.7, small: true },
      { id: "skull", c: [SP[0], SP[1] + 0.3, SP[2]], r: 0.55, small: true }
    ];
    const TOUCH = matchMedia("(pointer: coarse)").matches;
    // the find under (x, y) on the canvas, or null
    const hitAt = (x, y) => {
      const cw = canvas.clientWidth, ch = canvas.clientHeight, nx = (x / cw) * 2 - 1, ny = 1 - (y / ch) * 2;
      const o = cam.position, tg = cam.target, fw = [tg.x - o.x, tg.y - o.y, tg.z - o.z], fl = Math.hypot(...fw); for (let k = 0; k < 3; k++) fw[k] /= fl;
      const rt = [-fw[2], 0, fw[0]], rl = Math.hypot(...rt); for (let k = 0; k < 3; k++) rt[k] /= rl;
      const up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
      const th = Math.tan(cam.fov / 2), asp = cw / ch, d = [0, 1, 2].map((k) => fw[k] + rt[k] * nx * th * asp + up[k] * ny * th), dl = Math.hypot(...d);
      let best = null, bestT = Infinity;
      for (const s of spheres) {
        const oc = [s.c[0] - o.x, s.c[1] - o.y, s.c[2] - o.z], tca = (oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2]) / dl;
        if (tca < 0) continue;
        const d2 = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - tca * tca, r = s.small ? Math.max(s.r, tca * (TOUCH ? 0.06 : 0.04)) : s.r;
        if (d2 > r * r) continue;
        // ranked by how far the find itself is along the ray, not where its rough sphere starts, so the wreck's big
        // spheres never swallow the lifeboat in front of it; a small find hit squarely wins over a big one just in front, so the wallet and the skull are easy to tap; the
        // looser ring round it (wider on a touch screen, for a fingertip) only counts where nothing else is under the finger
        const tt = s.small ? (d2 <= s.r * s.r ? tca - 3 : tca + 1e3) : tca;
        if (tt < bestT) { bestT = tt; best = s.id; }
      }
      return best;
    };
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    // The island's own look (style.css `.deep-wreck`): its monospace face on a wooden plank, gold lettering
    const ui = el("div", "deep-wreck");
    ui.append(el("div", "deep-wreck-title", "The Boating Accident"), el("div", "deep-wreck-motto", "What sinks here, stays here. Officially."));
    const progress = el("div", "deep-wreck-progress"), boxes = el("span");
    const caption = el("div", "deep-wreck-caption");
    caption.hidden = true;
    caption.setAttribute("aria-live", "polite");
    ui.append(progress, caption);
    const end = el("div", "deep-wreck-end"), endCard = el("div"), again = el("button", "", "Start over");
    end.hidden = true;
    again.type = "button";
    // the case, laid out from the five finds, so the last line lands as the only explanation left
    const CASE = ["A calm, sunny day.", "A lifeboat, still full.", "Lost coins, very found.", "Every wallet drowned, no backup aboard.", "One witness, not talking."];
    endCard.append(el("small", "", "Case closed"), el("p", "", CASE.join(" ")), el("p", "", "The dry man on the beach just bought a bigger boat."), again);
    end.append(endCard);
    document.body.append(ui, end);
    const found = new Set();
    let captionTimer = 0;
    // the hint's wording follows the screen's width, so it is set again when a phone turns
    const showProgress = () => {
      if (found.size) { boxes.textContent = ORDER.map((id) => found.has(id) ? "■" : "□").join(""); progress.replaceChildren(`Evidence ${found.size} of 5 `, boxes); return; }
      progress.textContent = innerWidth < 480 ? "Tap: wreck, skull, lifeboat, coins, wallet" : "Tap the wreck, the skull, the lifeboat, the coins or the wallet";
    };
    const reveal = (id) => {
      const [name, line] = FINDS[id];
      caption.replaceChildren(el("b", "", name + ". "), line); caption.hidden = false;
      clearTimeout(captionTimer); captionTimer = setTimeout(() => { caption.hidden = true; }, 7000);
      if (!found.has(id)) { markers[id].at = clock; markers[id].n.visible = true; }
      found.add(id); showProgress();
      if (found.size === ORDER.length) { clearTimeout(captionTimer); captionTimer = setTimeout(() => { end.hidden = false; again.focus(); }, 1800); }
    };
    const signal = new AbortController();
    again.addEventListener("click", () => { for (const id of ORDER) { markers[id].n.visible = false; markers[id].at = -1; } found.clear(); end.hidden = caption.hidden = true; showProgress(); }, { signal: signal.signal });
    window.addEventListener("resize", showProgress, { signal: signal.signal });
    showProgress();
    // a tap on the scene's canvas, at (x, y) on it, from the scene's own input: a find under it while near the lifeboat
    // reveals it; anything else is left to the scene
    const tap = (x, y) => {
      if (!close || !end.hidden) return false;
      const id = hitAt(x, y);
      if (id) reveal(id);
      return !!id;
    };
    const unhook = () => { signal.abort(); clearTimeout(captionTimer); ui.remove(); end.remove(); };
    // ---- paint on the wreck, in the ship's own frame: the main course's emblem, the patched back sail, the name ----
    const marks = M.geometry();
    // 2D drawing mapped onto a surface: `map(u, v, off)` gives a point `off` out from the surface at (u, v)
    const fillPoly = (map, pts, col, off) => { const c = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length); for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; H.both(marks, [map(c[0], c[1], off), map(pts[i][0], pts[i][1], off), map(q[0], q[1], off)], col, col); } };
    const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
    // a disc in bands, so a big one still follows a bellied sail
    const disc = (map, cx, cy, r, col, off, bands = 1, n = 24) => { for (let b = 0; b < bands; b++) for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2, r0 = r * b / bands, r1 = r * (b + 1) / bands, p = (rr, a) => map(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, off); H.both(marks, b ? [p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1)] : [p(0, 0), p(r1, a0), p(r1, a1)], col, col); } };
    const stroke = (map, line, w, col, off) => {
      // long segments cut short, so a stroke follows a bellied sail instead of cutting a chord behind it
      const pts = [line[0]];
      for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.35)); for (let k = 1; k <= n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l, dy = (by - ay) / l, nx = -dy * w / 2, ny = dx * w / 2, e = w * 0.4;
        const a = [ax - dx * e, ay - dy * e], b = [bx + dx * e, by + dy * e];
        H.both(marks, [map(a[0] + nx, a[1] + ny, off), map(b[0] + nx, b[1] + ny, off), map(b[0] - nx, b[1] - ny, off), map(a[0] - nx, a[1] - ny, off)], col, col);
      }
    };
    // currency signs as strokes in a box one unit tall
    const SIGNS = {
      $: [[...arc(0, 0.2, 0.21, 25, 270), ...arc(0, -0.22, 0.21, 90, -155)], [[0, -0.56], [0, 0.56]]],
      "€": [arc(0.06, 0, 0.4, 50, 310, 16), [[-0.42, 0.09], [0.18, 0.09]], [[-0.42, -0.09], [0.18, -0.09]]],
      "£": [[[0.3, 0.33], [0.2, 0.46], [0.02, 0.5], [-0.13, 0.4], [-0.16, 0.15], [-0.14, -0.15], [-0.24, -0.45]], [[-0.3, -0.46], [0.34, -0.46]], [[-0.32, 0], [0.12, 0]]],
      "¥": [[[-0.32, 0.5], [0, 0.08], [0.32, 0.5]], [[0, 0.08], [0, -0.5]], [[-0.24, 0], [0.24, 0]], [[-0.24, -0.18], [0.24, -0.18]]]
    };
    const sign = (map, ch, cx, cy, h, col, off) => { for (const line of SIGNS[ch]) stroke(map, line.map(([x, y]) => [cx + x * h, cy + y * h]), h * 0.11, col, off); };
    // the main course: a skull with dollar signs for eyes over two crossed keys, on a dark round field, both faces of the sail
    { const ms = mainSail, vc = ms.top - ms.drop * 0.46, BONE = "#ece3cc", DARK = "#1c1a1f", GOLD = "#e8b84a";
      for (const f of [1, -1]) {
        const map = (u, v, off) => { const y = vc + v, z = -f * u, a = (z + ms.half) / (2 * ms.half) * ms.NX, b = (ms.top - y) / ms.drop * ms.NY; return [ms.x0 + ms.bulgeAt(a, b) + f * off, y, z]; };
        disc(map, 0, -0.5, 3.5, DARK, 0.1, 4, 30);
        // the keys, crossed under the skull: a ring bow at the top, the shaft, a toothed bit at the foot
        for (const s of [-1, 1]) {
          const bow = [s * 2.1, -1.2], bit = [-s * 2.1, -3.5], l = Math.hypot(bit[0] - bow[0], bit[1] - bow[1]), d = [(bit[0] - bow[0]) / l, (bit[1] - bow[1]) / l];
          const c = [bow[0] - d[0] * 0.42, bow[1] - d[1] * 0.42];
          stroke(map, arc(c[0], c[1], 0.42, 0, 360, 18), 0.2, GOLD, 0.16);
          stroke(map, [bow, bit], 0.22, GOLD, 0.16);
          const perp = [d[1] * s, -d[0] * s];
          for (const k of [0.12, 0.5]) { const p = [bit[0] - d[0] * k, bit[1] - d[1] * k]; stroke(map, [p, [p[0] + perp[0] * 0.45, p[1] + perp[1] * 0.45]], 0.17, GOLD, 0.16); }
        }
        disc(map, 0, 1.05, 1.65, BONE, 0.2, 2, 22);
        fillPoly(map, [[-1.05, 0.15], [1.05, 0.15], [0.95, -0.65], [0.6, -0.95], [-0.6, -0.95], [-0.95, -0.65]], BONE, 0.2);
        for (const s of [-1, 1]) { disc(map, s * 0.68, 0.85, 0.52, DARK, 0.26, 1, 16); sign(map, "$", s * 0.68, 0.85, 0.78, GOLD, 0.32); }
        fillPoly(map, [[0, 0.35], [0.2, -0.02], [-0.2, -0.02]], DARK, 0.26);
        for (let k = -2; k <= 2; k++) stroke(map, [[k * 0.3, -0.2], [k * 0.3, -0.8]], 0.07, DARK, 0.26);
      }
    }
    // the back mast's sails, their holes mended with banknote patches: dollar, euro, pound and yen, so fiat in general
    { const NOTES = [["$", "#ddd5bf", "#2e2a24"], ["€", "#d2c9b0", "#2e2a24"], ["£", "#e4ddca", "#2e2a24"], ["¥", "#cbc2a8", "#2e2a24"]];
      let n = 0;
      const patch = (ms, a, b, rot, W) => {
        const [ch, paper, ink] = NOTES[n++ % 4], cu = -ms.half + 2 * ms.half * a / ms.NX, cv = ms.top - ms.drop * b / ms.NY, cr = Math.cos(rot), sr = Math.sin(rot), H2 = W * 0.31;
        for (const f of [1, -1]) {
          // on the sail's belly, reading the right way round from either side
          const map = (u, v, off) => { const z = cu - f * (u * cr - v * sr), y = cv + u * sr + v * cr, aa = (z + ms.half) / (2 * ms.half) * ms.NX, bb = (ms.top - y) / ms.drop * ms.NY; return [ms.x0 + ms.bulgeAt(aa, bb) + f * (0.1 + off), y, z]; };
          const k = W / 2;
          fillPoly(map, [[-k, -H2], [0, -H2], [k, -H2], [k, 0], [k, H2], [0, H2], [-k, H2], [-k, 0]], paper, 0);
          stroke(map, [[-k * 0.86, -H2 * 0.76], [k * 0.86, -H2 * 0.76], [k * 0.86, H2 * 0.76], [-k * 0.86, H2 * 0.76], [-k * 0.86, -H2 * 0.76]], W * 0.025, ink, 0.03);
          disc(map, 0, 0, H2 * 0.62, hex(mixC(RGB(paper), [255, 255, 255], 0.45)), 0.03, 1, 14);
          sign(map, ch, 0, 0, H2 * 0.9, ink, 0.06);
          for (const [cx, cy] of [[-k * 0.66, H2 * 0.45], [k * 0.66, -H2 * 0.45]]) sign(map, ch, cx, cy, H2 * 0.38, ink, 0.05);
          // big tacking stitches round the edge
          for (let q = 0; q < 10; q++) { const u = -k * 0.95 + q * k * 0.21; for (const v of [-H2, H2]) stroke(map, [[u, v - 0.04], [u + 0.05, v + 0.04]], 0.03, "#f3ecd8", 0.05); }
        }
      };
      for (const [yi, ms] of backSails.entries()) {
        // stuck on where the cloth still holds, so no patch hangs over a rip
        let placed = 0;
        for (let q = 0; q < 24 && placed < 4; q++) {
          const u = 0.15 + hash(yi, q, 62) * 0.7, v = 0.12 + hash(yi, q, 63) * 0.6, du = 1 / ms.NX, dv = 1 / ms.NY;
          if (![[-2, -1], [2, -1], [-2, 1], [2, 1], [0, 0]].every(([a, b]) => ms.cloth(u + a * du, v + b * dv, 0, 0))) continue;
          patch(ms, u * ms.NX, v * ms.NY, (hash(yi, q, 64) - 0.5) * 0.35, 1.7); placed++;
        }
      }
    }
    // The name, The Bailout, cut in a flowing hand into the planks of both bows and across the transom: the cut wood a light
    // brown under the ship's dark weathering, with a shadow under each stroke, so it reads softly against the hull.
    { const cv = document.createElement("canvas"), g2 = cv.getContext("2d"), FACE = 'italic 72px "Snell Roundhand", "Apple Chancery", "Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive', NAME = "The Bailout";
      g2.font = FACE; const W = Math.ceil(g2.measureText(NAME).width) + 16, HH = 96;
      cv.width = W; cv.height = HH; g2.font = FACE; g2.fillStyle = "#fff"; g2.textBaseline = "middle"; g2.fillText(NAME, 8, HH * 0.55);
      const px = g2.getImageData(0, 0, W, HH).data, on = (x, y) => x >= 0 && y >= 0 && x < W && y < HH && px[(y * W + x) * 4 + 3] > 110;
      const runs = [];
      for (let y = 0; y < HH; y++) for (const lip of [false, true]) {
        const hit = (x) => lip ? !on(x, y) && on(x, y - 1) : on(x, y);
        for (let x = 0; x < W;) { if (!hit(x)) { x++; continue; } let e = x; while (hit(e + 1)) e++; runs.push([x, e + 1, y, lip]); x = e + 1; }
      }
      // the wood's own colour where the name is cut, read off the ship's faces nearby
      const woodAt = (p) => { const w = toWorld(p), q = [w[0] - AT.x, w[1] - AT.y, w[2] - AT.z], sum = [0, 0, 0]; let n = 0;
        for (const f of geo.faces) { const i = f.i[0] * 3, d = Math.hypot(geo.verts[i] - q[0], geo.verts[i + 1] - q[1], geo.verts[i + 2] - q[2]); if (d < 1.6 && Array.isArray(f.color)) { for (let k = 0; k < 3; k++) sum[k] += f.color[k]; n++; } }
        return n ? sum.map((v) => v / n) : [40, 46, 54]; };
      const cut = (len, map, wood) => {
        const hgt = len * HH / W, groove = "#a5805a", lipC = hex(wood.map((v) => v * 0.55)), from = marks.faces.length;
        for (const [x0, x1, y, lip] of runs) {
          const u0 = (x0 / W - 0.5) * len, u1 = (x1 / W - 0.5) * len, v0 = (0.5 - y / HH) * hgt, v1 = (0.5 - (y + 1) / HH) * hgt;
          H.both(marks, [map(u0, v0), map(u1, v0), map(u1, v1), map(u0, v1)], lip ? lipC : groove, lip ? lipC : groove);
        }
        for (let i = from; i < marks.faces.length; i++) { marks.faces[i].carved = true; marks.faces[i].emissive = 0.14; }
      };
      for (const side of [-1, 1]) cut(6.4, (u, v) => { const xm = 7 + side * u, t = 0.8 + v / (deckY(xm) - keelY(xm)), p = P(xm, t, side); return [p[0], p[1], p[2] + side * 0.012]; }, woodAt(P(7, 0.8, side)));
      const ty = P(L0, 0.62, 1)[1];
      cut(5.4, (u, v) => [L0 - 0.012, ty + v, u], woodAt([L0, ty, 0]));
    }
    // weathered with the rest of the ship, but left legible
    for (const f of marks.faces) { if (f.carved) continue; const c = typeof f.color === "string" ? RGB(f.color) : f.color, l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; f.color = c.map((v) => Math.round((v + (l - v) * 0.25) * 0.82)); f.emissive = 0.22; }
    for (let i = 0; i < marks.verts.length; i++) marks.verts[i] *= SCALE;
    M.turnedY(M.turnedX(marks, ROLL), YAW);
    const markNode = createNode({ position: { x: AT.x, y: AT.y, z: AT.z }, geometry: marks });
    addChild(root, markNode);
    // The crabs walk over the coins, not through them: once, along each one's walk, the highest point of the spilled
    // treasure under its legs (or the sand where there is none), smoothed so it steps up and down instead of jittering.
    // the second crab scuttles over the gold bitcoin spilled on the sand beside the lifeboat, along its near side
    { const c = crabs[1], [x, z] = off(LP, BW * 1.3 + 1.7, -1.2), h = Math.atan2(bxw[1], bxw[0]);
      Object.assign(c, { x, z, dx: Math.cos(h), dz: Math.sin(h), reach: 3.2, yaw: Math.atan2(-Math.sin(h), Math.cos(h)) }); }
    { const v = spill.verts, R = 0.32, N = 64;
      for (const c of crabs) {
        const h = new Float32Array(N + 1);
        for (let k = 0; k <= N; k++) {
          const x = c.x + c.dx * c.reach * (k / N - 0.5), z = c.z + c.dz * c.reach * (k / N - 0.5);
          let top = DM.floorAt(x, z);
          for (let i = 0; i < v.length; i += 3) { const ddx = v[i] - x, ddz = v[i + 2] - z; if (ddx * ddx + ddz * ddz < R * R && v[i + 1] > top) top = v[i + 1]; }
          h[k] = top;
        }
        c.h = h.map((_, k) => Math.max(h[Math.max(0, k - 1)], h[k], h[Math.min(N, k + 1)]));
      }
    }
    const groundAt = (c, e) => { const f = Math.max(0, Math.min(1, e)) * (c.h.length - 1), k = Math.min(c.h.length - 2, Math.floor(f)), t = f - k; return c.h[k] + (c.h[k + 1] - c.h[k]) * t; };
    // ---- The wreck and the lifeboat are solid. The ship's hull is a shell you enter only by the breach: from outside it
    // pushes a swimmer off its side, its ends or its deck, whichever is nearest; once in, the walls hold you in the hold
    // until you swim back out the way you came. The lifeboat pushes you off its side or up over its heap. The camera stops
    // short of either, on the swimmer's side of the planks. Everything works in each one's own frame, in scratch values. ----
    const BODY = 0.55, SB = BODY / SCALE, LOC = { x: 0, y: 0, z: 0 }, cR = Math.cos(ROLL), sR = Math.sin(ROLL), cY = Math.cos(YAW), sY = Math.sin(YAW);
    const toShip = (x, y, z) => { const px = x - AT.x, py = y - AT.y, pz = z - AT.z, lx = px * cY - pz * sY, lz = px * sY + pz * cY; LOC.x = lx / SCALE; LOC.y = (py * cR + lz * sR) / SCALE; LOC.z = (-py * sR + lz * cR) / SCALE; };
    const fromShip = (p) => { const x = LOC.x * SCALE, y = LOC.y * SCALE, z = LOC.z * SCALE, ry = y * cR - z * sR, rz = y * sR + z * cR; p.x = x * cY + rz * sY + AT.x; p.y = ry + AT.y; p.z = -x * sY + rz * cY + AT.z; };
    const tOf = (x, y) => (y - keelY(x)) / (deckY(x) - keelY(x));
    // the breach is a short opening through the port wall only, never the whole half of the hull behind it
    const TUN = 1.1, inBreach = () => LOC.z < 0 && -LOC.z > widthAtY(LOC.x, LOC.y) - TUN && breachAt(LOC.x, tOf(LOC.x, LOC.y)) < 0.8;
    const nearBreach = () => LOC.z < 0 && breachAt(LOC.x, tOf(LOC.x, LOC.y)) < 1.6;
    // inside the hold's free space, or inside the hull's solid envelope (`pad` grows it), in ship units, at LOC
    // (the swimmer's ceiling sits lower than its walls, so the view, aimed half a metre over its head, stays under the deck)
    const ROOF = SB + 0.35, inHold = (pad = SB, roof = ROOF) => LOC.x > L0 + pad && LOC.x < L1 - pad && LOC.y > HOLD + pad * 0.5 && LOC.y < deckY(LOC.x) - roof && Math.abs(LOC.z) < widthAtY(LOC.x, LOC.y) - pad;
    const inHull = (pad) => LOC.x > L0 - pad && LOC.x < L1 + pad && LOC.y > keelY(LOC.x) - pad && LOC.y < topAt(LOC.x) + pad && Math.abs(LOC.z) < widthAtY(LOC.x, Math.min(LOC.y, deckY(LOC.x))) + pad;
    // the lifeboat's own frame, undoing roll, pitch and yaw in turn
    const cBY = Math.cos(BYAW), sBY = Math.sin(BYAW), cBP = Math.cos(BPITCH), sBP = Math.sin(BPITCH), cBR = Math.cos(BROLL), sBR = Math.sin(BROLL), BOAT = { x: 0, y: 0, z: 0 }, BTOP = BD + RISE + 0.15;
    const toBoat = (x, y, z) => { const qx = x - LP[0], qy = y - LP[1], qz = z - LP[2], x1 = qx * cBY - qz * sBY, z1 = qx * sBY + qz * cBY, x2 = x1 * cBP + qy * sBP, y2 = -x1 * sBP + qy * cBP; BOAT.x = x2; BOAT.y = y2 * cBR + z1 * sBR; BOAT.z = -y2 * sBR + z1 * cBR; };
    const fromBoat = (p) => { const y1 = BOAT.y * cBR - BOAT.z * sBR, z1 = BOAT.y * sBR + BOAT.z * cBR, x2 = BOAT.x * cBP - y1 * sBP, y2 = BOAT.x * sBP + y1 * cBP; p.x = x2 * cBY + z1 * sBY + LP[0]; p.y = y2 + LP[1]; p.z = -x2 * sBY + z1 * cBY + LP[2]; };
    const inBoat = (pad) => { const e = Math.hypot(BOAT.x / (BLh + pad), BOAT.z / (BW + pad)); return e < 1 && BOAT.y < BTOP + pad; };
    // `inside` aboard; `upperWas` on the gun deck rather than in the hold, and `lastY` its height, as of the last frame
    let inside = false, upperWas = false, lastY = 0;
    const inHatch = (pad) => Math.abs(LOC.x - HX) < HW - pad && Math.abs(LOC.z - HZ) < HD - pad;
    const plankY = (z) => PY + 0.05 - Math.sin(PTILT) * (z * PS - PIN);
    const inCab = (pad) => Math.abs(LOC.x - CAB.x) < CAB.hx + pad && Math.abs(LOC.z - CAB.z) < CAB.hz + pad && LOC.y > GUN && LOC.y < GUN + CAB.h + 0.13 + pad;
    const underPlank = () => Math.abs(LOC.x - PX) < 0.33 + SB && LOC.z * PS > PIN && LOC.z * PS < POUT + SB && LOC.y < plankY(LOC.z) + 0.05 + SB && LOC.y > plankY(LOC.z) - 0.05 - ROOF;
    const onPlank = (pad) => Math.abs(LOC.x - PX) < 0.33 + pad && LOC.z * PS > PIN && LOC.z * PS < POUT + pad && Math.abs(LOC.y - plankY(LOC.z)) < 0.05 + pad;
    // How far the hatch's opening reaches in from its edges: the whole hole far from a floor, a body's width short of its
    // edges (k = 1) in a floor and over the last FUNNEL before one, so a swimmer rising or sinking at the edge is drawn
    // in rather than popped sideways in a frame
    const FUNNEL = 0.8;
    const toOpening = (k) => { const hx = HW - SB * k, hz = HD - SB * k; LOC.x = Math.max(HX - hx, Math.min(HX + hx, LOC.x)); LOC.z = Math.max(HZ - hz, Math.min(HZ + hz, LOC.z)); };
    // one that slides into the hole along a floor (under its edge, or on it) is drawn in at a swimming pace instead,
    // held under or on the edge until it is clear of it
    const INTO = 1.6, MOUND_RISE = 2;
    const drawIn = (step) => {
      const hx = HW - SB, hz = HD - SB, tx = Math.max(HX - hx, Math.min(HX + hx, LOC.x)), tz = Math.max(HZ - hz, Math.min(HZ + hz, LOC.z));
      LOC.x += Math.max(-step, Math.min(step, tx - LOC.x)); LOC.z += Math.max(-step, Math.min(step, tz - LOC.z));
    };
    const clearOfEdge = () => inHatch(SB - 1e-3);
    // how far past the opening's edge a body reaches: a few centimetres for one already in the hole that drifted, more
    // for one arriving beside it
    const pastEdge = () => Math.max(0, Math.abs(LOC.x - HX) - (HW - SB), Math.abs(LOC.z - HZ) - (HD - SB));
    const collide = (p, dt) => {
      toShip(p.x, p.y, p.z);
      // a swimmer carried far off in one jump (the bubble lift, a new dive) has left the hold whichever way it went
      if (inside && !inHull(1.5)) inside = false;
      // through the opening and past the wall: in the hold now, whatever height the swimmer came in at
      if (!inside && inHull(SB) && !inBreach() && LOC.z < 0 && breachAt(LOC.x, tOf(LOC.x, LOC.y)) < 0.8) { inside = true; upperWas = LOC.y > GUN; lastY = LOC.y; }
      // dropping into the hatch from the main deck: below the deck, you are aboard
      if (!inside && inHull(SB) && inHatch(0) && LOC.y < deckY(LOC.x) - SB) { inside = true; upperWas = true; lastY = LOC.y; }
      if (inside) {
        // aboard: two floors, the hold under the gun deck and the gun deck under the main deck, joined only by the drop
        // hole, which also leads up and out over the main deck. Out otherwise only through the breach; held off the
        // walls, the floors, the decks above and the ends
        const shaft = inHatch(0);
        if (shaft && LOC.y > deckY(LOC.x) + SB) inside = false;
        else if (inBreach() && !inHull(0)) inside = false;
        else {
          // which floor: changed only in the hatch, so a long frame's sink (or rise) cannot carry a body through the gun
          // deck's planks and have it counted on the far side (a body set down somewhere new is on the floor it is at)
          const upper = shaft || Math.abs(LOC.y - lastY) > 0.9 ? LOC.y > GUN : upperWas, lo = shaft ? HOLD + SB * 0.5 : upper ? GUN + SB * 0.5 : HOLD + SB * 0.5, hi = shaft ? Infinity : upper ? deckY(LOC.x) - ROOF : GUN - ROOF;
          LOC.x = Math.max(L0 + SB, Math.min(L1 - SB, LOC.x)); LOC.y = Math.max(lo, Math.min(hi, LOC.y));
          // passing a floor through the hatch: kept off its edges, and eased toward the opening as it nears one
          if (shaft) {
            const y = LOC.y, under = GUN - ROOF, on = GUN + SB * 0.5, top = deckY(LOC.x) - ROOF; // the faces a body rests at
            // already in the hole through a floor: held to it; arriving at a floor's face beside the hole: drawn in
            const inFloor = y >= under && y <= on || y >= top;
            if (inFloor && pastEdge() < 0.06) toOpening(1);
            else if (inFloor) {
              drawIn(INTO * dt);
              if (!clearOfEdge()) LOC.y = y >= top ? top : y - under < on - y ? under : on;
            } else {
              const gap = y < under ? under - y : y <= on ? 0 : y < top ? Math.min(y - on, top - y) : 0;
              if (gap < FUNNEL) toOpening(1 - gap / FUNNEL);
            }
          }
          if (!inBreach()) { const w = widthAtY(LOC.x, LOC.y) - SB; LOC.z = Math.max(-w, Math.min(w, LOC.z)); }
          // the gun cabinet: off its front, back, ends or top, whichever is nearest
          if (inCab(SB)) {
            const fx = CAB.x + CAB.hx + SB - LOC.x, bx = LOC.x - (CAB.x - CAB.hx - SB), fz = CAB.z + CAB.hz + SB - LOC.z, bz = LOC.z - (CAB.z - CAB.hz - SB), up = GUN + CAB.h + 0.13 + SB - LOC.y, m = Math.min(fx, bx, fz, bz, up);
            if (m === fx) LOC.x += fx; else if (m === bx) LOC.x -= bx; else if (m === fz) LOC.z += fz; else if (m === bz) LOC.z -= bz; else LOC.y += up;
          }
          // the chests and heaps in the hold: glided over, never swum into, so they never hide the swimmer
          // (as rounded mounds, wider than the props, so the swimmer is eased up over one rather than popped onto it).
          // A mound reaches under the hatch too, so one sinking down the shaft settles on it there rather than sinking
          // past and being lifted onto it on drifting out; and it lifts at a swimming pace (sinking no further meanwhile), off
          // the prop itself at once
          if (!upper) for (let i = 0; i < PROPS.length; i++) {
            const q = PROPS[i], px = q[0], pz = q[1], r = q[2], h = q[3], R2 = (r + 0.9) ** 2, d2 = (LOC.x - px) ** 2 + (LOC.z - pz) ** 2;
            if (d2 < R2) { const top = HOLD + SB * 0.5 + (h + 0.05) * (1 - d2 / R2); if (LOC.y < top) LOC.y = d2 < (r + SB) ** 2 && LOC.y < HOLD + h + SB * 0.5 ? top : Math.min(top, Math.max(lastY, LOC.y + MOUND_RISE * dt)); }
          }
          upperWas = LOC.y > GUN; lastY = LOC.y;
          fromShip(p);
        }
      } else if (inHatch(0) && LOC.y > GUN && LOC.y < deckY(LOC.x) + SB + FUNNEL && inHull(SB + FUNNEL)) {
        // coming down into the hatch from above: drawn in to its opening over the last stretch, then held to it
        const on = deckY(LOC.x) + SB;
        if (LOC.y < on && !clearOfEdge()) { drawIn(INTO * dt); if (!clearOfEdge()) LOC.y = on; }
        else toOpening(Math.min(1, (on + FUNNEL - LOC.y) / FUNNEL));
        fromShip(p);
      } else if (inHull(SB)) {
        if (inBreach()) { /* in the opening: free to swim on through or back out */ }
        else if (nearBreach()) { LOC.z = -(widthAtY(LOC.x, Math.min(LOC.y, deckY(LOC.x))) + SB); fromShip(p); }
        else {
          // off whichever face is nearest: the side, the deck or castle roof, or an end
          const w = widthAtY(LOC.x, Math.min(LOC.y, deckY(LOC.x))) + SB, side = w - Math.abs(LOC.z), top = topAt(LOC.x) + SB - LOC.y, end = Math.min(LOC.x - (L0 - SB), L1 + SB - LOC.x);
          if (side <= top && side <= end) LOC.z = LOC.z < 0 ? -w : w;
          else if (top <= end) LOC.y = topAt(LOC.x) + SB;
          else LOC.x = LOC.x < 0 ? L0 - SB : L1 + SB;
          fromShip(p);
        }
      }
      // the plank: off whichever face is nearest, over it, under it (held as far under as under a deck, so the view
      // aimed over the head stays below the board) or past its tip
      toShip(p.x, p.y, p.z);
      if (underPlank()) {
        const py = plankY(LOC.z), up = py + 0.05 + SB - LOC.y, down = LOC.y - (py - 0.05 - ROOF), tip = POUT + SB - LOC.z * PS;
        if (up <= down && up <= tip) LOC.y = py + 0.05 + SB; else if (down <= tip) LOC.y = py - 0.05 - ROOF; else LOC.z = PS * (POUT + SB);
        fromShip(p);
      }
      // the masts, above the main deck: off them sideways, so no swimmer ends up inside one
      if (!inside) for (const m of MASTS) {
        const r = 0.35 + m.w * 0.35 + SB, dx = LOC.x - m.x, d2 = dx * dx + LOC.z * LOC.z;
        if (d2 < r * r && LOC.y > deckY(m.x) - 0.2 && LOC.y < deckY(m.x) + m.h) { const dl = Math.sqrt(d2), k = dl > 1e-4 ? r / dl : 0; LOC.x = m.x + (k ? dx * k : r); LOC.z *= k; fromShip(p); }
      }
      toBoat(p.x, p.y, p.z);
      if (inBoat(BODY)) {
        const e = Math.hypot(BOAT.x / (BLh + BODY), BOAT.z / (BW + BODY)), out = (1 / Math.max(e, 1e-3) - 1) * Math.hypot(BOAT.x, BOAT.z), up = BTOP + BODY - BOAT.y;
        if (out < up) { const k = 1 / Math.max(e, 1e-3); BOAT.x *= k; BOAT.z *= k; } else BOAT.y = BTOP + BODY;
        fromBoat(p);
      }
    };
    // The camera, just before each draw: walked out from what it looks at, it stops a step short of the first plank
    // between, so the view never sits inside a hull or looks through one from the wrong side.
    const PROPS = [[-5.5, -1.2, 0.7, 1.1], [1.5, -1.8, 0.7, 1.1], [-2.6, 1.6, 0.7, 1], [3.4, 1.2, 0.7, 1], [-7.2, 1.1, 0.7, 1.1], [-0.4, 2.6, 0.7, 1.1], [-1.6, -1.3, 1.1, 0.8], [-4.2, 0.9, 0.8, 0.55], [5.2, -0.6, 0.9, 0.6], [0.8, 0.4, 0.9, 0.55]];
    const inProp = () => {
      // the square sails, as the cloth hangs (holes and all): the view stays off them as off a plank
      for (const sl of SAILS) { const a = (LOC.z + sl.half) / (2 * sl.half) * sl.NX, b = (sl.top - LOC.y) / sl.drop * sl.NY; if (a >= 0 && a <= sl.NX && b >= 0 && b <= sl.NY && Math.abs(LOC.x - sl.x0 - sl.bulgeAt(a, b)) < 0.35) return true; }
      for (const m of MASTS) { const r = 0.9 + m.w * 0.35; if ((LOC.x - m.x) ** 2 + LOC.z * LOC.z < r * r && LOC.y > deckY(m.x) - 0.2 && LOC.y < deckY(m.x) + m.h * 0.6) return true; }
      if (LOC.y < HOLD + 1.2) for (let i = 0; i < PROPS.length; i++) { const q = PROPS[i], r = q[2]; if ((LOC.x - q[0]) ** 2 + (LOC.z - q[1]) ** 2 < r * r && LOC.y < HOLD + q[3]) return true; }
      return false;
    };
    // props stop the view only when what it looks at is clear of them (a swimmer may nose into a heap)
    let propsOn = true, thruBreach = false;
    const blocked = (x, y, z) => {
      toBoat(x, y, z); if (inBoat(0.15)) return true;
      toShip(x, y, z); if (onPlank(0.05) || inCab(0.05) || propsOn && inProp()) return true; if (inBreach()) return false;
      if (inHatch(0.1) && LOC.y > HOLD + 0.1 && LOC.y < deckY(LOC.x) + 3) return false;
      // seen through the breach while the swimmer is in it or close by: from outside, the hold behind it is open; from
      // inside, the water beyond it is, so the view does not fold in at the moment the swimmer counts as in or out
      if (thruBreach && (inside ? !inHull(0) : inHold(0.1, 0.1) && LOC.y < GUN - 0.2)) return false;
      if (!inside) return inHull(0.1);
      // aboard: the decks are bands thick enough that the walk cannot step over one; the open water over the main deck
      // is open (reached only up the hatch, since the walk stops at the first band); the castles stay solid
      const dk = deckY(LOC.x);
      if (LOC.y > dk + 0.25) return inHull(0.1);
      return LOC.y > dk - 0.1 || Math.abs(LOC.y - GUN) < 0.2 || !inHold(0.1, 0.1);
    };
    // how far along an offset from the target the view can stand, as a fraction of it, a step and a half short of a plank
    const N_STEP = 24, MIN_VIEW = 2.2, SWING_RATE = 2.4, LIFT_RATE = 2.2, LOWER_RATE = 1.3, REACH_RATE = 2, PULL_RATE = 3, PROP_NEAR = 1.1, LIFT_HOLD = 0.15;
    let camSwing = 0, lift = 0, reach = 1, propsAt = true;
    const AHEAD = { x: 0, y: 0, z: 0 }, LASTT = { x: 0, y: 0, z: 0 }, TORSO = { x: 0, y: 0, z: 0 };
    let lastAz = 0;
    // room at a swing from the view as `place` has it this frame (`roomAt`), kept out here so a frame builds no closure
    const roomAt = { T: null, len: 0, az: 0, el: 0 };
    const room = (sw) => clearDir(roomAt.T, roomAt.len, roomAt.az + sw, roomAt.el);
    // how far out along a direction from the target the view can stand, as a share of `len`, a step and a half short of
    // the first thing in the way
    const clearDir = (T, len, az, el, soft = PROP_NEAR) => {
      const h = Math.cos(el) * len, dx = Math.sin(az) * h, dy = Math.sin(el) * len, dz = Math.cos(az) * h;
      // props (chests, heaps, masts) are soft: they keep the view from standing behind them, but never pull it in
      // closer than PROP_NEAR (`soft`), so brushing past a chest cannot fold the view onto the swimmer
      const near = soft / len * N_STEP, base = propsAt;
      for (let k = 1; k <= N_STEP; k++) { propsOn = base && k > near; if (blocked(T.x + dx * k / N_STEP, T.y + dy * k / N_STEP, T.z + dz * k / N_STEP)) { propsOn = base; return Math.max(0, k - 1.5) / N_STEP; } }
      propsOn = base;
      return 1;
    };
    const place = (dt) => {
      const T = cam.target, C = cam.position;
      // The view as the player set it, unless something stands between: then swung round the swimmer (and, in the hatch,
      // lifted to look down the shaft) to an angle with room. The camSwing and the lift are remembered and eased, so the
      // view holds the side it took and eases back out once there is room again, rather than picking a new side each
      // frame; it closes in at once only as far as needed to stay clear, and draws back out over half a second.
      dt = Math.min(0.1, Math.max(0.001, dt));
      const dx = C.x - T.x, dy = C.y - T.y, dz = C.z - T.z, len = Math.hypot(dx, dy, dz);
      if (len < 1e-3) return;
      const az0 = Math.atan2(dx, dz), el0 = Math.asin(Math.max(-1, Math.min(1, dy / len)));
      toShip(T.x, T.y, T.z); propsAt = propsOn = !inProp();
      { const w = widthAtY(LOC.x, Math.min(LOC.y, deckY(LOC.x))); thruBreach = LOC.z < 0 && breachAt(LOC.x, tOf(LOC.x, LOC.y)) < 1 && -LOC.z > w - TUN - 0.8 && -LOC.z < w + 5; }
      // in the shaft proper, or just over its mouth: there the view looks down (or up) the hatch
      const low = inside && LOC.y < HOLD + 1.6, over = LOC.y > deckY(LOC.x) - 0.3, shaft = over ? inHatch(-0.6) && LOC.y < deckY(LOC.x) + 2.5 : inHatch(0.05) && LOC.y > HOLD;
      // the lift eases toward looking down the shaft while in or over it, and back to the player's own pitch after
      let liftGoal = shaft ? Math.max(0, (over ? 1.25 : 1.45) - el0) : 0;
      // a chest or a heap low in the hold between the view and the swimmer (close enough to it that the soft props would
      // let the view stand behind it, until the swimmer drifts and it snaps in): the view rises to look down over it
      // (judged along the line to the swimmer's body, under the head the view looks at, which a chest's lid hides first)
      const azS = az0 + camSwing, elNow = Math.min(1.45, el0 + lift);
      TORSO.x = T.x; TORSO.y = T.y - 0.4; TORSO.z = T.z;
      const hard = low && propsAt ? clearDir(TORSO, len, azS, elNow, 0) : 1;
      if (hard < reach && hard < clearDir(TORSO, len, azS, elNow, len)) liftGoal = Math.max(liftGoal, Math.min(1.45 - el0, lift + 0.5));
      const dl = Math.max(-LOWER_RATE * dt, Math.min(LIFT_RATE * dt, liftGoal - lift));
      // lowering only eases back to the player's pitch, so it waits while it would tip the line onto one, or near it
      // (LIFT_HOLD, so rising and lowering do not take turns frame by frame), and goes on once that is clear
      if (dl < 0 && low && propsAt) {
        const lo = clearDir(TORSO, len, azS, Math.min(1.45, el0 + lift + dl), 0);
        if (!(lo < reach + LIFT_HOLD && lo < hard)) lift += dl;
      } else lift += dl;
      const el = Math.min(1.45, el0 + lift);
      roomAt.T = T; roomAt.len = len; roomAt.az = az0; roomAt.el = el;
      // the camSwing: eased back toward none while that leaves room; held while it has room; else the nearest angle to it
      // that has room, reached at a limited turn rate
      const step = SWING_RATE * dt;
      const back = camSwing > 0 ? Math.max(0, camSwing - step) : Math.min(0, camSwing + step);
      let goal = camSwing;
      const q0 = room(camSwing), qa = room(camSwing + 0.2), qb = room(camSwing - 0.2);
      if (room(back) > 0.95 || room(back) >= q0 && q0 * len >= MIN_VIEW) goal = back;
      // short of room: edge toward whichever side of the current angle has more, before it closes in on the swimmer
      else if (q0 < 0.95 && Math.max(qa, qb) > q0 + 0.04) goal = qa >= qb ? camSwing + 0.2 : camSwing - 0.2;
      else if (q0 * len < MIN_VIEW) {
        let bestQ = room(camSwing), bestA = camSwing;
        for (let i = 1; i <= 12; i++) {
          let found = false;
          for (let sg = 1; sg >= -1; sg -= 2) { const a = camSwing + sg * i * 0.26, q = room(a); if (q * len >= MIN_VIEW) { goal = a; found = true; break; } if (q > bestQ + 0.05) { bestQ = q; bestA = a; } }
          if (found) break;
          if (i === 12) goal = bestA;
        }
      }
      camSwing += Math.max(-step, Math.min(step, goal - camSwing));
      // where the swing and the lift are heading a sixth of a second on: if that is blocked closer in, draw in toward it
      // now, at a set rate, so the view slides in ahead of a deck or a wall rather than snapping in when it gets there
      const q = room(camSwing), sAhead = camSwing + Math.max(-0.4, Math.min(0.4, goal - camSwing)), lAhead = el0 + lift + Math.max(-0.35, Math.min(0.35, liftGoal - lift));
      // ...and where the swimmer is heading: the view looks from a sixth of a second ahead along its motion too, or
      // nearly half a second while lifted over the hatch, where it stands high over the swimmer and a little drift
      // under a deck's edge puts that deck across a long stretch of its line
      const lead = lift > 0.5 ? 0.45 : 0.16;
      AHEAD.x = T.x + (T.x - LASTT.x) / dt * lead; AHEAD.y = T.y + (T.y - LASTT.y) / dt * lead; AHEAD.z = T.z + (T.z - LASTT.z) / dt * lead;
      if (!(Math.hypot(AHEAD.x - T.x, AHEAD.y - T.y, AHEAD.z - T.z) < 3)) { AHEAD.x = T.x; AHEAD.y = T.y; AHEAD.z = T.z; }
      LASTT.x = T.x; LASTT.y = T.y; LASTT.z = T.z;
      // ...and where the player is turning the view
      let turn = az0 - lastAz; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; lastAz = az0;
      const azAhead = az0 + Math.max(-0.6, Math.min(0.6, turn / dt * 0.16));
      const qAhead = Math.min(clearDir(T, len, az0 + sAhead, Math.min(1.45, lAhead)), clearDir(AHEAD, len, az0 + camSwing, el), clearDir(T, len, azAhead + camSwing, el));
      let want = Math.min(q, reach + REACH_RATE * dt);
      // (no nearer than MIN_VIEW on a guess; lifted to look down the hatch, a little nearer, so that as the swimmer
      // drifts out from under the opening the view eases most of the way in ahead of the deck's edge)
      if (qAhead < want) want = Math.max(qAhead, reach - PULL_RATE * dt, Math.min(q, (lift > 0.5 ? 0.6 : 1) * MIN_VIEW / len));
      reach = Math.min(q, want);
      const h = Math.cos(el) * len * reach;
      C.x = T.x + Math.sin(az0 + camSwing) * h; C.y = T.y + Math.sin(el) * len * reach; C.z = T.z + Math.cos(az0 + camSwing) * h;
    };
    // ---- a ship's lantern still burning, swinging on a short chain from an iron arm out over the rail, forward of the
    // breach on the lifeboat's side: the one warm light on the dark wreck, seen through the murk from the path long
    // before the wreck itself ----
    const yardLamp = (() => {
      const LX = 7, rail = deckY(LX) + GUN + 0.9, side = [-1, 1].reduce((a, b) => { const pa = toWorld([LX, rail, a * 5]), pb = toWorld([LX, rail, b * 5]); return Math.hypot(pa[0] - LP[0], pa[2] - LP[2]) < Math.hypot(pb[0] - LP[0], pb[2] - LP[2]) ? a : b; });
      const w = widthAtY(LX, deckY(LX)), root0 = [LX, rail - 0.2, side * (w - 0.3)], tip = [LX, rail + 0.5, side * (w + 1.6)], hook = toWorld(tip);
      // the arm: a bent iron bracket bolted to the rail, in the ship's own frame (built here into the hull geometry)
      { const r0 = toWorld(root0), arm = M.tube({ path: (t) => ({ x: (r0[0] + (hook[0] - r0[0]) * t) - AT.x, y: (r0[1] + (hook[1] - r0[1]) * t + Math.sin(t * Math.PI) * 0.35) - AT.y, z: (r0[2] + (hook[2] - r0[2]) * t) - AT.z }), radius: () => 0.07, rings: 6, segments: 5, colorFn: () => "#3a3a3e" }); extraNodes.push(createNode({ position: { x: AT.x, y: AT.y, z: AT.z }, geometry: arm })); addChild(root, extraNodes[extraNodes.length - 1]); }
      const BRASS = "#b8862e", BRASS2 = "#7a5518", GLASS = "#ffcf6a";
      const chain = [];
      for (let i = 0; i < 6; i++) chain.push(M.moved(i % 2 ? M.box({ w: 0.05, h: 0.2, d: 0.13, color: BRASS2 }) : M.box({ w: 0.13, h: 0.2, d: 0.05, color: BRASS2 }), 0, -0.1 - i * 0.18, 0));
      const body = [
        ...chain,
        M.moved(M.lathe({ profile: [[0.06, 0.2], [0.06, 0.08], [0.2, 0.02], [0.32, -0.08], [0.32, -0.14], [0.001, -0.14]], segments: 8, color: (t) => t < 0.5 ? BRASS : BRASS2, emissive: 0.3 }), 0, -1.12, 0),
        M.moved(M.lathe({ profile: [[0.27, 0], [0.27, -0.62], [0.001, -0.62]], segments: 8, color: GLASS, emissive: 0.85 }), 0, -1.26, 0),
        M.moved(M.lathe({ profile: [[0.001, 0.08], [0.33, 0.08], [0.33, -0.02], [0.24, -0.14], [0.001, -0.14]], segments: 8, color: BRASS2, emissive: 0.25 }), 0, -1.96, 0),
      ];
      for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + Math.PI / 4; body.push(M.moved(M.box({ w: 0.05, h: 0.66, d: 0.05, color: BRASS }), Math.cos(an) * 0.28, -1.58, Math.sin(an) * 0.28)); }
      const pivot = createNode({ position: { x: hook[0], y: hook[1], z: hook[2] } }), frame = createNode({ geometry: M.merge(...body) });
      // the flame: a bright core that flickers, inside the glass
      const flame = createNode({ geometry: M.lathe({ profile: [[0.001, 0], [0.12, 0.1], [0.1, 0.26], [0.001, 0.42]], segments: 6, color: "#fff4cf", emissive: 1 }), position: { x: 0, y: -1.8, z: 0 } });
      // a big ship's lantern, so twice the size of the small ones aboard
      pivot.scale.x = pivot.scale.y = pivot.scale.z = 1.9;
      // and its flare: a warm cross of light round the glass that grows with distance, so it holds a few pixels on the
      // screen from the path and fades to nothing up close, where the lamp itself is plain to see
      const flare = createNode({ geometry: M.merge(M.box({ w: 1.2, h: 0.1, d: 0.1, color: "#ffc860", emissive: 1 }), M.box({ w: 0.1, h: 1.2, d: 0.1, color: "#ffc860", emissive: 1 }), M.box({ w: 0.1, h: 0.1, d: 1.2, color: "#ffc860", emissive: 1 }), M.lathe({ profile: [[0.001, -0.3], [0.26, -0.18], [0.3, 0], [0.26, 0.18], [0.001, 0.3]], segments: 8, color: "#ffe39a", emissive: 1 })) });
      flare.visible = false; addChild(root, flare); extraNodes.push(flare);
      addChild(pivot, frame, flame); addChild(root, pivot); extraNodes.push(pivot);
      return { pivot, flame, flare, hook };
    })();
    const LAMP_DROP = 1.6 * 1.9;
    // tapping the lantern counts as finding the wreck
    spheres.push({ id: "ship", c: [yardLamp.hook[0], yardLamp.hook[1] - LAMP_DROP, yardLamp.hook[2]], r: 1.6 });
    const swing = (t) => {
      // a slow sway in the current, two periods so it never looks like a metronome; the flame flickers on its own
      yardLamp.pivot.rotation.z = Math.sin(t * 0.7) * 0.16 + Math.sin(t * 1.9 + 1) * 0.03;
      yardLamp.pivot.rotation.x = Math.sin(t * 0.53 + 2) * 0.1;
      const fl = 0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 7.3 + 1);
      yardLamp.flame.scale.x = yardLamp.flame.scale.z = fl;
      // the flare rides with the glass as it swings, and is only lit past 16 m
      const P0 = yardLamp.pivot, rz = P0.rotation.z, rx = P0.rotation.x, F0 = yardLamp.flare, c = cam.position;
      F0.position.x = P0.position.x + Math.sin(rz) * LAMP_DROP; F0.position.y = P0.position.y - Math.cos(rz) * Math.cos(rx) * LAMP_DROP; F0.position.z = P0.position.z - Math.sin(rx) * LAMP_DROP;
      const dl = Math.hypot(c.x - F0.position.x, c.y - F0.position.y, c.z - F0.position.z), k = Math.min(4, Math.max(0, (dl - 16) * 0.06)) * (0.9 + 0.1 * fl);
      F0.visible = k > 0.02; F0.scale.x = F0.scale.y = F0.scale.z = k; F0.rotation.y = t * 0.2; F0.rotation.z = 0.785; yardLamp.flame.scale.y = 0.9 + 0.25 * Math.sin(t * 9.1) * Math.sin(t * 5.7);
    };
    // close or far: the card fades in near the lifeboat and out again away from it; far off, the beacons flash and the
    // hold's treasure is left undrawn
    let tucked = false;
    const story = (t) => {
      const c = cam.position, dc = Math.hypot(c.x - LP[0], c.y - LP[1], c.z - LP[2]);
      // the hold's treasure only shows through the breach, and only from fairly near the ship: past that it is not drawn
      const bh = Math.hypot(c.x - B[0], c.z - B[2]);
      if (hold.visible && bh > 48) hold.visible = false; else if (!hold.visible && bh < 44) hold.visible = true;
      if (!close && dc < NEAR) { close = true; ui.toggleAttribute("data-near", true); }
      else if (close && dc > FAR) { close = false; ui.toggleAttribute("data-near", false); }
      // the Deep's own swimming guide tucks away at the wreck once the hunt has begun, and comes back on swimming off
      const tuck = close && found.size > 0;
      if (tuck !== tucked) { tucked = tuck; tuckGuide(tuck); }
      for (const b of beacons) {
        const f = Math.pow(Math.max(0, Math.sin(t * 1.6 + b.ph)), 6), k = close ? 0 : f * dc * 0.075;
        b.n.visible = k > 0.05; b.n.scale.x = b.n.scale.y = b.n.scale.z = k; b.n.rotation.y = t * 0.6 + b.ph; b.n.rotation.z = 0.6;
      }
      // a found clue's marker pops up over half a second, with a small overshoot
      for (const id of ORDER) { const m = markers[id]; if (m.at < 0) continue; const u = Math.min(1, (t - m.at) / 0.5), k = u < 1 ? Math.sin(u * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) * u : 1; m.n.scale.x = m.n.scale.y = m.n.scale.z = k; }
    };
    let clock = 0, away = null;
    const update = (t, here) => {
      // out of the sea (the Plebs' Grotto, the rooms past the arch) the wreck is not drawn, nor kept moving: each of its
      // nodes is hidden and given back as it was on the swimmer's return
      if (!here) { if (!away) { away = nodes.map((n) => n.visible); for (const n of nodes) n.visible = false; } return; }
      if (away) { for (let i = 0; i < nodes.length; i++) nodes[i].visible = away[i]; away = null; }
      clock = t;
      for (const b of bubbles) { const f = (t * 0.1 + b.off) % 1; b.n.position.x = B[0] + b.dx + Math.sin(t * 2 + b.off * 9) * 0.3; b.n.position.y = B[1] + 2 + f * 34; b.n.position.z = B[2] + b.dz; const s = b.s * (0.6 + f); b.n.scale.x = b.n.scale.y = b.n.scale.z = s; }
      creatures(t); life(t); story(t); swing(t);
    };
    const nodes = [ship, hold, spillNode, shark, lifeboat, markNode, ...extraNodes, ...crabs.map((c) => c.n), ...bubbles.map((b) => b.n), ...school.map((f) => f.n), ...lbBubbles.map((b) => b.n), ...sway.map((w) => w.n), ...glints.map((g) => g.n), ...beacons.map((b) => b.n), ...ORDER.map((id) => markers[id].n)];
    return { update, collide, place, tap, dispose: () => { unhook(); tuckGuide(false); for (const n of hidden) n.visible = true; for (const n of nodes) removeChild(root, n); }, hitAt, reveal, yardLamp, collide, blocked, camState: () => ({ swing: camSwing, lift, reach, propsOn }), isInside: () => inside, local: (x, y, z) => { toShip(x, y, z); return { x: LOC.x, y: LOC.y, z: LOC.z, t: tOf(LOC.x, LOC.y), hold: inHold(), cavity: inHold(0.1, 0.1), breach: inBreach(), hull: inHull(0), w: widthAtY(LOC.x, LOC.y) }; }, LP, WP, WP2, WP3, SP, xf, cleared: hidden.length, counts: { coins: coinN, btc: btcN, ship: geo.faces.length, hold: loot.faces.length, spill: spill.faces.length, lifeboat: lb.faces.length, marks: marks.faces.length }, pose: creatures, crabs, AT, toWorld, P, deckY, GUN, HOLD, tris: geo.faces.length + loot.faces.length + spill.faces.length };
  };
  BL.deepWreck = { build };
})();
