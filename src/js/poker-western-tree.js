// The Ember Den's western Christmas tree, an ode to the Arizona Bitcoiners: a second December tree in the west
// arrival corner, across the Bifröst entrance from the display's main tree (poker-holiday.js) and well under its height. Green tiers in a whiskey barrel, red bandanas knotted evenly
// round the branch tips, strings of white lights, western ornaments (hats, boots, guitars, stars, chaps,
// tumbleweeds, cacti, cowboys, cowgirls, horses, horseshoes, lassos) and a sheriff's star on top.
// Decoration only: scene-scoped cached geometry (`M.cached`), and one footprint the floor's `walkable` keeps clear.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models;
  // Mirror the main fir across Bifröst and face the greeting into the hall.
  // SCALE 1.6 brings the star's tip to about 7.8 m. `FOOT` is its box for the floor's `walkable` and the crowd's lattice.
  const diamond = BL.pokerFloor.ARRIVAL_DIAMOND;
  const POS = { x: -diamond.x, z: diamond.z }, SCALE = 1.6, RADIUS = 1.75 * SCALE;
  const FOOT = Object.freeze({ x: POS.x, z: POS.z, hx: 2.2, hz: 2.2 });
  const YAW = Math.atan2(-POS.x, -POS.z);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const b = (w, h, d, color, x = 0, y = 0, z = 0, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  // A flat five-point star, `depth` thick about z 0, facing +z; fanned from its centre so it stays one shape.
  const star = (outer, inner, depth, color, emissive = 0) => {
    const geo = M.geometry(), c = rgb(color), opts = { emissive }, pts = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? inner : outer;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const front = pts.map(([x, y]) => M.pushVert(geo, x, y, depth / 2)), back = pts.map(([x, y]) => M.pushVert(geo, x, y, -depth / 2));
    const cf = M.pushVert(geo, 0, 0, depth / 2 + depth * 0.4), cb = M.pushVert(geo, 0, 0, -depth / 2 - depth * 0.4);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      M.face(geo, [cf, front[i], front[j]], c, opts);
      M.face(geo, [cb, back[j], back[i]], c, opts);
      M.face(geo, [back[i], back[j], front[j], front[i]], c, opts);
    }
    return geo;
  };
  const ball = (r, color, emissive = 0) => M.lathe({ segments: 8, color, emissive,
    profile: [[0, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]] });
  const at = (geo, x, y, z) => M.moved(geo, x, y, z);

  // Ornaments face +z and hang from y = 0, their bodies below it.
  const LEATHER = "#7a4a26", DARK_LEATHER = "#4e2c16", TAN = "#c9a66b", RED = "#b3202a", SILVER = "#d3d8de", GOLD = "#e3b04b";
  const SKIN = "#e0b48a", DENIM = "#3c5a8f";
  const ORNAMENTS = {
    hat: () => [b(0.36, 0.03, 0.24, LEATHER, 0, -0.17), b(0.05, 0.05, 0.22, LEATHER, -0.17, -0.145), b(0.05, 0.05, 0.22, LEATHER, 0.17, -0.145),
      b(0.19, 0.13, 0.15, LEATHER, 0, -0.095), b(0.195, 0.03, 0.155, RED, 0, -0.14), b(0.05, 0.03, 0.16, DARK_LEATHER, 0, -0.03)],
    boot: () => [b(0.1, 0.2, 0.1, LEATHER, -0.02, -0.12), b(0.2, 0.07, 0.1, LEATHER, 0.03, -0.255), b(0.06, 0.04, 0.1, DARK_LEATHER, -0.04, -0.3),
      b(0.105, 0.03, 0.105, DARK_LEATHER, -0.02, -0.03), b(0.02, 0.12, 0.01, GOLD, -0.02, -0.13, 0.052), b(0.04, 0.04, 0.03, SILVER, -0.09, -0.27)],
    guitar: () => [b(0.06, 0.07, 0.03, DARK_LEATHER, 0, -0.04), b(0.04, 0.17, 0.03, "#5b3a1e", 0, -0.15), b(0.15, 0.12, 0.05, "#c47a2c", 0, -0.27),
      b(0.21, 0.16, 0.05, "#c47a2c", 0, -0.4), b(0.055, 0.055, 0.01, "#2a1a0e", 0, -0.29, 0.028), b(0.08, 0.02, 0.01, "#2a1a0e", 0, -0.42, 0.028)],
    star: () => [at(star(0.14, 0.06, 0.04, SILVER, 0.2), 0, -0.15, 0)],
    chaps: () => [b(0.24, 0.045, 0.05, TAN, 0, -0.04), b(0.04, 0.035, 0.055, SILVER, 0, -0.04), b(0.09, 0.26, 0.04, DARK_LEATHER, -0.065, -0.19),
      b(0.09, 0.26, 0.04, DARK_LEATHER, 0.065, -0.19),
      ...[-1, 1].flatMap(s => [0, 1, 2, 3, 4].map(k => b(0.03, 0.035, 0.03, TAN, s * 0.122, -0.09 - k * 0.045)))],
    tumbleweed: () => [M.lathe({ segments: 7, color: "#b8955a", profile: [[0, -0.27], [0.08, -0.25], [0.12, -0.16], [0.08, -0.07], [0, -0.05]] }),
      M.turnedZ(b(0.27, 0.018, 0.018, "#8a6a3a"), 0.6), M.turnedZ(b(0.27, 0.018, 0.018, "#8a6a3a"), -0.7)].map((g, i) => i ? at(g, 0, -0.16, 0.1) : g),
    cactus: () => [b(0.075, 0.25, 0.07, "#3f7d3a", 0, -0.15), b(0.07, 0.04, 0.05, "#3f7d3a", -0.06, -0.17), b(0.04, 0.1, 0.05, "#3f7d3a", -0.08, -0.12),
      b(0.07, 0.04, 0.05, "#3f7d3a", 0.06, -0.13), b(0.04, 0.09, 0.05, "#3f7d3a", 0.08, -0.09), b(0.035, 0.03, 0.035, "#e86aa6", 0, -0.02),
      b(0.13, 0.07, 0.1, "#b5653a", 0, -0.3)],
    cowboy: () => [b(0.18, 0.02, 0.12, LEATHER, 0, -0.055), b(0.09, 0.06, 0.08, LEATHER, 0, -0.025), b(0.08, 0.08, 0.07, SKIN, 0, -0.105),
      b(0.12, 0.11, 0.07, "#3a6fb0", 0, -0.205), b(0.1, 0.03, 0.02, RED, 0, -0.155, 0.04), b(0.03, 0.1, 0.05, "#3a6fb0", -0.075, -0.2),
      b(0.03, 0.1, 0.05, "#3a6fb0", 0.075, -0.2), b(0.12, 0.02, 0.072, DARK_LEATHER, 0, -0.26), b(0.02, 0.02, 0.01, GOLD, 0, -0.26, 0.04),
      b(0.05, 0.11, 0.06, DENIM, -0.03, -0.32), b(0.05, 0.11, 0.06, DENIM, 0.03, -0.32), b(0.055, 0.04, 0.08, LEATHER, -0.03, -0.39), b(0.055, 0.04, 0.08, LEATHER, 0.03, -0.39)],
    cowgirl: () => [b(0.18, 0.02, 0.12, "#f1e3cf", 0, -0.055), b(0.09, 0.06, 0.08, "#f1e3cf", 0, -0.025), b(0.08, 0.08, 0.07, SKIN, 0, -0.105),
      b(0.025, 0.11, 0.03, "#c4612a", -0.055, -0.13), b(0.025, 0.11, 0.03, "#c4612a", 0.055, -0.13), b(0.11, 0.09, 0.07, RED, 0, -0.195),
      b(0.03, 0.09, 0.05, RED, -0.07, -0.19), b(0.03, 0.09, 0.05, RED, 0.07, -0.19), b(0.16, 0.09, 0.09, DENIM, 0, -0.28),
      ...[-0.06, -0.02, 0.02, 0.06].map(x => b(0.02, 0.035, 0.02, "#f1e3cf", x, -0.335, 0.04)),
      b(0.045, 0.09, 0.07, "#f1e3cf", -0.03, -0.375), b(0.045, 0.09, 0.07, "#f1e3cf", 0.03, -0.375)],
    horse: () => [b(0.09, 0.2, 0.07, LEATHER, -0.02, -0.18), b(0.17, 0.085, 0.075, LEATHER, 0.05, -0.08), b(0.07, 0.07, 0.07, "#5b3418", 0.12, -0.1),
      b(0.025, 0.04, 0.025, LEATHER, -0.02, -0.025), b(0.025, 0.04, 0.025, LEATHER, 0.01, -0.025), b(0.025, 0.22, 0.08, "#2b1a10", -0.07, -0.15),
      b(0.08, 0.015, 0.01, "#f3efe6", 0.06, -0.06, 0.04), b(0.015, 0.015, 0.01, "#111111", 0.0, -0.07, 0.04), b(0.012, 0.09, 0.08, RED, 0.08, -0.085)],
    horseshoe: () => [b(0.035, 0.15, 0.03, SILVER, -0.065, -0.13), b(0.035, 0.15, 0.03, SILVER, 0.065, -0.13), b(0.165, 0.035, 0.03, SILVER, 0, -0.205),
      ...[-0.065, 0.065].flatMap(x => [-0.09, -0.15].map(y => b(0.012, 0.012, 0.01, "#5c6066", x, y, 0.018)))],
    lasso: () => [at(M.turnedX(M.torus(0.1, 0.016, TAN, 0, 16, 6), Math.PI / 2), 0, -0.14, 0), b(0.02, 0.09, 0.02, TAN, 0.04, -0.27)]
  };
  // A plank shouting YEEHAW! in gold letters (the carved signs' 3x5 alphabet), hung on two cords from one hook.
  ORNAMENTS.yeehaw = () => {
    // The alphabet's three-wide W reads as an H at this size, so the plank takes the five-wide carved M upside down.
    const glyphs = { ...BL.hubModels.SIGN_GLYPHS, W: BL.hubModels.CARVED_M.slice().reverse() }, cell = 0.02, parts = [], text = "YEEHAW!";
    const width = [...text].reduce((w, ch) => w + glyphs[ch][0].length + 1, -1) * cell;
    let cursor = -width / 2;
    for (const ch of text) {
      const g = glyphs[ch];
      for (let row = 0; row < 5; row++) for (let col = 0; col < g[row].length; col++)
        if (g[row][col] === "1") parts.push(b(cell, cell, 0.012, "#ffd36b", cursor + (col + 0.5) * cell, -0.1 - row * cell, 0.026, 0.55));
      cursor += (g[0].length + 1) * cell;
    }
    const w = width + 0.07;
    return [b(w, 0.15, 0.04, "#8a5a2e", 0, -0.14), b(w + 0.02, 0.018, 0.045, "#5b3a1e", 0, -0.065), b(w + 0.02, 0.018, 0.045, "#5b3a1e", 0, -0.215),
      M.turnedZ(b(0.012, 0.12, 0.012, TAN), 1.05), M.turnedZ(b(0.012, 0.12, 0.012, TAN), -1.05)].map((g, i) => i > 2 ? at(g, (i === 3 ? 1 : -1) * 0.05, -0.03, 0) : g).concat(parts);
  };
  const ORNAMENT_ORDER = ["hat", "boot", "guitar", "star", "cowboy", "cactus", "chaps", "horse", "tumbleweed", "cowgirl", "horseshoe", "lasso"];
  // Each ornament carries a little brass hanger at its hook.
  const ornament = (name, scale, x, y, z, yaw, greeting = false) => {
    const extra = greeting ? [b(0.2, 0.035, 0.16, GOLD, 0, -0.14, 0, 0.6), at(star(0.03, 0.013, 0.01, GOLD, 0.8), 0, -0.14, 0.085)] : [];
    const parts = M.merge(b(0.02, 0.05, 0.02, GOLD, 0, 0.015), ...ORNAMENTS[name](), ...extra);
    for (let i = 0; i < parts.verts.length; i++) parts.verts[i] *= scale;
    return at(M.turnedY(parts, yaw), x, y, z);
  };
  // A red bandana tied onto a branch tip: wrapped once round the branch (a cuff along it, +z being out along the
  // branch), one end swooped through the other in a knot on top, and both ends left hanging floppy, folding and
  // drooping a little more with each piece toward their pointed tips, dotted white.
  const DOT = "#f6f1e7", DEEP = "#8f1820";
  const tail = (side, parts) => {
    // Each piece: [length, width, angle from straight down, outward drift, twist]; a floppy end bends as it falls.
    const pieces = [[0.07, 0.075, 0.8, 0.012, 0.15], [0.075, 0.068, 0.38, 0.03, -0.2], [0.07, 0.058, 0.1, 0.045, 0.25]];
    let x = side * 0.035, y = 0.06, z = 0.01;
    pieces.forEach(([len, w, a, drift, twist], i) => {
      const cx = x + side * Math.sin(a) * len / 2, cy = y - Math.cos(a) * len / 2, cz = z + drift / 2;
      const flap = M.turnedY(M.turnedZ(b(w, len, 0.014, i % 2 ? DEEP : RED), side * a), twist * side);
      parts.push(at(flap, cx, cy, cz));
      parts.push(at(M.turnedZ(b(0.014, 0.014, 0.008, DOT), side * a), cx + side * 0.008, cy, cz + 0.011));
      x += side * Math.sin(a) * len; y -= Math.cos(a) * len; z += drift;
    });
    // The pointed corner at the very end.
    const tip = M.prism([[-0.028, 0], [0, -0.05], [0.028, 0]], 0.014, RED);
    parts.push(at(M.turnedY(M.turnedZ(tip, side * 0.2), 0.25 * side), x, y + 0.004, z));
  };
  const bandana = (scale, x, y, z, yaw) => {
    // The wrap: a short cuff round the branch, its axis along z, with a darker fold at its edge.
    const cuff = M.turnedX(M.lathe({ segments: 8, color: RED, profile: [[0.055, -0.035], [0.062, -0.02], [0.062, 0.02], [0.055, 0.035]] }), Math.PI / 2);
    const fold = M.turnedX(M.lathe({ segments: 8, color: DEEP, profile: [[0.063, -0.008], [0.066, -0.004], [0.066, 0.004], [0.063, 0.008]] }), Math.PI / 2);
    const parts = [cuff, at(fold, 0, 0, 0.02), b(0.012, 0.012, 0.006, DOT, 0.03, 0.05, 0), b(0.012, 0.012, 0.006, DOT, -0.035, 0.045, -0.015)];
    // The knot where one end went through the other, a little lumpy, on top of the branch.
    parts.push(at(M.turnedZ(b(0.06, 0.045, 0.05, DEEP), 0.3), 0, 0.07, 0.005), at(M.turnedZ(b(0.035, 0.03, 0.045, RED), -0.4), 0.018, 0.085, 0.012));
    tail(-1, parts); tail(1, parts);
    const geo = M.merge(...parts);
    for (let i = 0; i < geo.verts.length; i++) geo.verts[i] *= scale;
    return at(M.turnedY(geo, yaw), x, y, z);
  };

  // Tiers from the bottom: [base height, tip height, radius]. The tree stands about 4.85 m with its star before `SCALE`.
  const TIERS = [[1.0, 2.25, 1.55], [1.6, 2.8, 1.3], [2.15, 3.3, 1.05], [2.7, 3.72, 0.8], [3.2, 4.1, 0.55]];
  const GREENS = ["#1f5a32", "#236238", "#1d5530", "#256a3c", "#21603a"];
  const SEG = 12, JAG = 0.8;
  // Fir boughs: flat, tapering fronds of needles reaching out and drooping from each tier's core, each with two
  // lighter needle tufts along it, in five greens so the tree reads as real branches rather than a cone.
  const BOUGH_GREENS = ["#1f5a32", "#2a6b3c", "#245f36", "#30764a", "#1b4f2c"], TUFT_GREENS = ["#3a8650", "#347c49", "#2f7343"];
  const bough = (len, droop, yaw, x, y, z, rand) => {
    const w = 0.09 + len * 0.13;
    const parts = [M.lathe({ segments: 5, color: BOUGH_GREENS[(rand() * BOUGH_GREENS.length) | 0],
      profile: [[0, 0], [w * 0.7, len * 0.08], [w, len * 0.45], [w * 0.65, len * 0.8], [0, len]] })];
    for (const t of [0.55, 0.88]) {
      const tuft = M.lathe({ segments: 6, color: TUFT_GREENS[(rand() * TUFT_GREENS.length) | 0],
        profile: [[0, -0.06], [w * 0.75, -0.035], [w * 0.9, 0], [w * 0.6, 0.04], [0, 0.06]] });
      parts.push(at(tuft, 0, len * t, 0));
    }
    const g = M.merge(...parts);
    // Wide and flat like a fir frond: spread across, thin top to bottom once laid out along the branch.
    for (let i = 0; i < g.verts.length; i += 3) { g.verts[i] *= 1.5; g.verts[i + 2] *= 0.42; }
    M.turnedX(g, Math.PI / 2 + droop);
    return at(M.turnedY(g, yaw), x, y, z);
  };
  const geometry = M.cached(() => {
    const body = [], lights = [], deco = [], special = [], boughs = [];
    // Ornaments hang in turn round and up the tree, so every kind in ORNAMENT_ORDER is hung.
    let hung = 0;
    // A whiskey barrel for a stand, with iron hoops and a sand top, and a short trunk.
    body.push(M.lathe({ segments: 16, color: "#8a5a2e", profile: [[0, 0], [0.5, 0], [0.585, 0.37], [0.5, 0.74], [0, 0.74]] }));
    for (const y of [0.13, 0.6]) body.push(M.lathe({ segments: 16, color: "#3b3b3d", profile: [[0.52, y - 0.04], [0.56, y - 0.035], [0.56, y + 0.035], [0.52, y + 0.04]] }));
    body.push(M.lathe({ segments: 16, color: "#c9a878", profile: [[0.49, 0.735], [0.49, 0.76], [0, 0.76]] }));
    body.push(M.lathe({ segments: 8, color: "#4a2e18", profile: [[0.14, 0.74], [0.11, 1.2], [0, 1.2]] }));
    const rand = BL.math.mulberry32(1225);
    TIERS.forEach(([y0, y1, r], t) => {
      // The tier's core, darker and a little smaller, the shade between the boughs.
      const tier = M.lathe({ segments: SEG, color: "#173f25", profile: [[0.12, y0 + 0.14], [r * 0.82, y0 + 0.05], [0, y1]] });
      for (const [f, droop] of [[0.02, 0.32], [0.3, 0.26], [0.56, 0.2], [0.8, 0.12]]) {
        const rc = r * (1 - f), y = y0 + (y1 - y0) * f, n = Math.max(6, Math.round(rc * 15));
        for (let i = 0; i < n; i++) {
          const a = (i + (f * 7 % 1) + (rand() - 0.5) * 0.5) * Math.PI * 2 / n, len = (rc * 0.58 + 0.12) * (0.85 + rand() * 0.3), start = rc * 0.42;
          boughs.push(bough(len, droop + (rand() - 0.5) * 0.15, Math.PI / 2 - a, Math.cos(a) * start, y + 0.04, Math.sin(a) * start, rand));
        }
      }
      // Alternate rim vertices in and out so the tier's edge reads as branch tips, not a cone; turned per tier.
      const twist = t * Math.PI / SEG;
      for (let i = 0; i < tier.verts.length; i += 3) {
        const x = tier.verts[i], z = tier.verts[i + 2], k = Math.round(Math.atan2(z, x) / (Math.PI * 2 / SEG));
        const jag = Math.hypot(x, z) > r * 0.9 && k % 2 ? JAG : 1, c = Math.cos(twist), s = Math.sin(twist);
        tier.verts[i] = (x * c - z * s) * jag; tier.verts[i + 2] = (x * s + z * c) * jag;
      }
      body.push(tier);
      const size = 0.65 + 0.35 * r / TIERS[0][2];
      for (let k = 0; k < SEG; k++) {
        const a = k * Math.PI * 2 / SEG + twist, tip = k % 2 ? r * JAG : r, ca = Math.cos(a), sa = Math.sin(a), out = Math.PI / 2 - a;
        // White lights strung round each tier in two rows, on every ridge and hollow.
        for (const f of [0.2, 0.55]) {
          const rr = tip * (1 - f) + 0.16, y = y0 + (y1 - y0) * f + 0.03;
          lights.push(b(0.045, 0.045, 0.045, "#fffbea", ca * rr, y, sa * rr, 1));
        }
        lights.push(b(0.04, 0.04, 0.04, "#fffbea", Math.cos(a + 0.26) * r * 0.98, y0 + 0.02, Math.sin(a + 0.26) * r * 0.98, 1));
        // Bandanas on every branch tip; ornaments hang in the hollows between them.
        if (k % 2 === 0) deco.push(bandana(size * 1.15, ca * (tip + 0.02), y0 - 0.06, sa * (tip + 0.02), out));
        else if (t === 0 && k === 3) {
          // The front of the bottom tier, at an Ooga's reach: the greeting hat, its own node so a tap finds it.
          const f = 0.12, rr = tip * (1 - f) + 0.32;
          special.push(ornament("hat", 1.9, ca * rr, y0 + (y1 - y0) * f + 0.12, sa * rr, out, true));
        } else if (t === 1 && k === 3) {
          // Front and centre one tier up: the YEEHAW! plank, big enough to read across the room.
          const f = 0.12, rr = tip * (1 - f) + 0.3;
          deco.push(ornament("yeehaw", 1.5, ca * rr, y0 + (y1 - y0) * f + 0.1, sa * rr, out));
        } else {
          // Low on the tier, just inside the tips, so the tier above never hides them.
          const f = 0.12, rr = tip * (1 - f) + 0.28;
          deco.push(ornament(ORNAMENT_ORDER[hung++ % ORNAMENT_ORDER.length], size * 1.3, ca * rr, y0 + (y1 - y0) * f + 0.06, sa * rr, out));
        }
      }
    });
    // A sheriff's star for a topper: gold, ball-tipped points, a darker inset star, on a short brass post.
    const topper = [b(0.05, 0.22, 0.05, GOLD, 0, 4.12), at(star(0.36, 0.17, 0.06, GOLD, 0.35), 0, 4.42, 0), at(star(0.17, 0.08, 0.075, "#b8862c", 0.25), 0, 4.42, 0)];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + i * Math.PI * 2 / 5;
      topper.push(at(ball(0.055, GOLD, 0.35), Math.cos(a) * 0.39, 4.42 + Math.sin(a) * 0.39, 0));
    }
    const tree = M.merge(...body, ...boughs, ...deco);
    const glow = M.merge(...lights, ...topper);
    glow.castShadow = false;
    return { tree, glow, greeting: M.merge(...special) };
  });
  const build = () => {
    const g = geometry(), S = BL.scene;
    const root = S.createNode({ position: { x: POS.x, y: 0, z: POS.z }, rotation: { x: 0, y: YAW, z: 0 }, scale: { x: SCALE, y: SCALE, z: SCALE } });
    const glow = S.createNode({ geometry: g.glow }); glow.glow = 1;
    const greeting = S.createNode({ geometry: g.greeting }); greeting.glow = 1;
    S.addChild(root, S.createNode({ geometry: g.tree }), glow, greeting);
    return { root, greeting };
  };
  // An Ooga on the floor within arm's reach of the tree's branches may read the greeting (the act button's READ).
  const REACH = RADIUS + 0.9;
  // Only on the hall floor: the private floors under it share these x and z.
  const near = (x, z, feet = 0) => feet > -0.07 && feet < 0.5 && (x - POS.x) ** 2 + (z - POS.z) ** 2 < REACH * REACH;
  // The greeting the hat opens, painted once as a western plank sign for the shared board dialog.
  const GREETING = "Merry Christmas, from the AZ Bitcoiners!";
  let board = null;
  const greetingBoard = () => {
    if (board) return board;
    const canvas = document.createElement("canvas"); canvas.width = 960; canvas.height = 400;
    const c = canvas.getContext("2d");
    c.fillStyle = "#6b4122"; c.fillRect(0, 0, 960, 400);
    for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "#7a4b28" : "#73461f"; c.fillRect(0, i * 80, 960, 78); c.fillStyle = "#4a2c15"; c.fillRect(0, i * 80 + 78, 960, 2); }
    c.strokeStyle = "#3a2210"; c.lineWidth = 14; c.strokeRect(7, 7, 946, 386);
    c.fillStyle = "#c9ccd1"; for (const [x, y] of [[26, 26], [934, 26], [26, 374], [934, 374]]) { c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); }
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#f3d27a"; c.shadowColor = "#2a170a"; c.shadowOffsetX = 3; c.shadowOffsetY = 3;
    c.font = "bold 92px Georgia, 'Times New Roman', serif"; c.fillText("Merry Christmas,", 480, 150);
    c.font = "bold 62px Georgia, 'Times New Roman', serif"; c.fillText("from the AZ Bitcoiners!", 480, 255);
    c.shadowColor = "transparent"; c.fillStyle = "#b3202a"; c.fillRect(300, 318, 360, 8);
    board = { title: "Merry Christmas", help: "", canvas, count: 1, index: 0, version: 1, caption: "", hideCaption: true, note: "", go() {} };
    return board;
  };
  BL.pokerWesternTree = { POS, RADIUS, FOOT, GREETING, geometry, build, near, greetingBoard };
})();
