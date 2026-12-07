// The Gambit Cave: a torch-lit cavern off ₿IFRÖST's chamber with a life-size board in its middle, and the shared
// materials its pieces are dressed in. The board's squares are SQUARE metres, a1 = 0 at white's left (-x, +z): white
// plays from the entry end (+z, where the return mirror stands), black from the far wall. A station at each
// baseline starts a game. Built once and cached for the visit; the pieces live in chess-pieces.js.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const SQUARE = 2.4, BOARD_HALF = 4 * SQUARE;
  const HALF_X = 30, FRONT_Z = -36, REAR_WALL_Z = 40, CEILING = 11;
  const PORTAL_Z = REAR_WALL_Z - BL.bifrostModels.MIRROR_Z - 0.05;
  const EXIT_Z = PORTAL_Z + BL.bifrostModels.MIRROR_Z;
  // Where each side's station stands, and where its player stands behind it, facing the board.
  const STATION_Z = BOARD_HALF + 3.2, STAND_Z = STATION_Z + 1.3;
  const STATIONS = [{ side: "w", x: 0, z: STATION_Z, stand: STAND_Z, yaw: Math.PI }, { side: "b", x: 0, z: -STATION_Z, stand: -STAND_Z, yaw: 0 }];
  const BRAZIERS = [-1, 1].flatMap((end) => [-6, 6].map((x) => ({ x, y: 1.25, z: end * STATION_Z })));
  const PIER_Z = [-29, -17, -4, 9, 21, 34];
  const TORCHES = [
    ...[-1, 1].flatMap((side) => [-14, -5, 4, 13].map((z) => ({ x: side * (HALF_X - 0.4), y: 3.05, z, side }))),
    ...[-18, 18].map((x) => ({ x, y: 3.05, z: FRONT_Z + 0.65, side: 0 }))
  ];
  // Glowing crystal clusters hanging over the board's four quarters, its light; `y` is where their light shines from.
  const LAMPS = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * BOARD_HALF / 2, y: CEILING - 2.4, z: sz * BOARD_HALF / 2 })));
  // Bone and ochre against charcoal and ash. `monkey` and `jaguar` remap the rainforest rigs' own colours.
  const SIDES = {
    w: { name: "Bone", light: "#e9dcc0", dark: "#c99a5c", accent: "#d9822b", skin: "#f0d2a8", hair: "#b8722f", cloth: "#e2d3b0", trim: "#9a5a24",
      mane: ["#d9a253", "#c4863a", "#e8c07a"], pixels: ["#f2e6cc", "#d9a253", "#c4863a", "#fff4dc"],
      monkey: { "#8e4a1a": "#e6d8b8", "#7a3e16": "#cfaa70", "#784848": "#c9935e", "#f0c090": "#f0d6ae", "#141010": "#3a2412" },
      jaguar: { "#0e0a07": "#b0702e", "#f0a860": "#eadcbc", "#d8c090": "#d8c49a", "#906030": "#c49050", "#f0c0a8": "#fbf0dc" } },
    b: { name: "Charcoal", light: "#5a5652", dark: "#2a2725", accent: "#8d8a86", skin: "#8a7a6c", hair: "#1c1a19", cloth: "#3a3634", trim: "#9da3a8",
      mane: ["#2a2725", "#1a1817", "#4a4643"], pixels: ["#3a3634", "#1f1c1b", "#8d8a86", "#c8c4bc"],
      monkey: { "#8e4a1a": "#3c3836", "#7a3e16": "#262321", "#784848": "#6e6862", "#f0c090": "#8f8982", "#141010": "#0c0b0a" },
      jaguar: { "#0e0a07": "#0b0a09", "#f0a860": "#4a4643", "#d8c090": "#7d7873", "#906030": "#2e2b29", "#f0c0a8": "#a8a39b" } }
  };
  const GOLD = ["#f2b523", "#ffd768", "#c4861a", "#d61f2c"], SILVER = ["#b8bcc2", "#e4e7ea", "#7e848a", "#3a6fd8"];
  const STONE = ["#5b4d42", "#4a3f37", "#6b5a4b", "#3a322c", "#2b2521", "#7a6553"];
  const EMBER = ["#ff8a2a", "#ffb04a"];
  // The mouth in the right wall onto the open country outside, across one of its courses: its sill and its lintel.
  const OPENING = { z: -10, z0: -12.4, z1: -7.6, y0: 0.6, y1: 5.4 };

  const squareCenter = (i, out = { x: 0, z: 0 }) => {
    out.x = ((i & 7) - 3.5) * SQUARE;
    out.z = (3.5 - (i >> 3)) * SQUARE;
    return out;
  };
  const squareAt = (x, z) => {
    const file = Math.floor(x / SQUARE + 4), rank = Math.floor(4 - z / SQUARE);
    return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 8 + file : -1;
  };

  const box = (w, h, d, color, x = 0, y = 0, z = 0) => M.bevelBox({ w, h, d, color, offset: { x, y, z } });
  const flat = (w, h, d, color, x = 0, y = 0, z = 0, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  const disk = (radius, bottom, top, color, segments = 18) => M.lathe({ segments, profile: [[0, bottom], [radius, bottom], [radius, top], [0, top]], color });
  const node = (geo, x = 0, y = 0, z = 0) => S.createNode({ geometry: geo, position: { x, y, z } });
  const hex = (rgb) => "#" + ((1 << 24) | (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]).toString(16).slice(1);
  // The pieces' loft, in `poolModels.loft`'s terms (stations [x, y, z, ry, rz] along a path, `paint(x, y, z, nx, ny,
  // nz)` a colour), without its facets: the path eased through its stations (Catmull-Rom, SPAN rings a station), the
  // rings lined up and carried along it without a twist, every vertex shared so the renderer shades it round
  // (`smooth`), and each quad painted once, by its middle. At least 12 sides.
  const SPAN = 3;
  const catmull = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const smoothLoft = (geo, stations, sides, paint) => {
    geo.smooth = true;
    const n = stations.length, path = [];
    for (let i = 0; i < n - 1; i++) {
      const a = stations[Math.max(0, i - 1)], b = stations[i], c = stations[i + 1], d = stations[Math.min(n - 1, i + 2)];
      for (let s = 0; s < SPAN; s++) {
        const p = [0, 1, 2, 3, 4].map((k) => catmull(a[k], b[k], c[k], d[k], s / SPAN));
        p[3] = Math.max(0, p[3]); p[4] = Math.max(0, p[4]);
        path.push(p);
      }
    }
    path.push(stations[n - 1]);
    const m = path.length, ring = Math.max(12, sides), V = geo.verts, base = V.length / 3;
    let lx = 0, ly = 0, lz = 0;
    for (let i = 0; i < m; i++) {
      const s = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(m - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      if (!i) { if (Math.abs(ty) < 0.9) { lx = -tz; lz = tx; } else lz = 1; }
      // The ring before's lateral, made square to this ring's tangent, so the rings never twist.
      const dot = lx * tx + ly * ty + lz * tz;
      lx -= dot * tx; ly -= dot * ty; lz -= dot * tz;
      const ll = Math.hypot(lx, ly, lz) || 1;
      lx /= ll; ly /= ll; lz /= ll;
      const vx = ly * tz - lz * ty, vy = lz * tx - lx * tz, vz = lx * ty - ly * tx;
      for (let k = 0; k < ring; k++) {
        const t = k / ring * Math.PI * 2, c = Math.cos(t) * s[3], e = Math.sin(t) * s[4];
        V.push(s[0] + vx * c + lx * e, s[1] + vy * c + ly * e, s[2] + vz * c + lz * e);
      }
    }
    // A face facing away from `ref`, painted at its middle by its normal.
    const face = (ids, ref) => {
      let mx = 0, my = 0, mz = 0, nx = 0, ny = 0, nz = 0;
      for (let k = 0; k < ids.length; k++) {
        const p = ids[k] * 3, q = ids[(k + 1) % ids.length] * 3;
        mx += V[p] / ids.length; my += V[p + 1] / ids.length; mz += V[p + 2] / ids.length;
        nx += (V[p + 1] - V[q + 1]) * (V[p + 2] + V[q + 2]); ny += (V[p + 2] - V[q + 2]) * (V[p] + V[q]); nz += (V[p] - V[q]) * (V[p + 1] + V[q + 1]);
      }
      if (nx * (mx - ref[0]) + ny * (my - ref[1]) + nz * (mz - ref[2]) < 0) { ids.reverse(); nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz) || 1;
      geo.faces.push({ i: ids, color: paint(mx, my, mz, nx / l, ny / l, nz / l), emissive: 0 });
    };
    for (let i = 0; i < m - 1; i++) {
      const r = base + i * ring, ref = [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2, (path[i][2] + path[i + 1][2]) / 2];
      for (let k = 0; k < ring; k++) { const k1 = (k + 1) % ring; face([r + k, r + ring + k, r + ring + k1, r + k1], ref); }
    }
    for (const [i, j] of [[0, 1], [m - 1, m - 2]]) {
      const s = path[i];
      if (!s[3] && !s[4]) continue;
      const c = V.length / 3, r = base + i * ring, ref = [(s[0] + path[j][0]) / 2, (s[1] + path[j][1]) / 2, (s[2] + path[j][2]) / 2];
      V.push(s[0], s[1], s[2]);
      for (let k = 0; k < ring; k++) face([c, r + k, r + (k + 1) % ring], ref);
    }
    return geo;
  };
  // A rounded lump of one colour for a face's features and a tail's tuft: half-sizes rx, ry, rz, its length along x
  // (or along z with `alongZ`).
  const blob = (geo, x, y, z, rx, ry, rz, color, alongZ) => {
    const rgb = BL.math.hexToRgb(color), st = [];
    for (const u of [-1, -0.7, 0, 0.7, 1]) {
      const w = Math.sqrt(1 - u * u);
      st.push(alongZ ? [x, y, z + u * rz, w * ry, w * rx] : [x + u * rx, y, z, w * ry, w * rz]);
    }
    return smoothLoft(geo, st, 12, () => rgb);
  };

  // The cavern's rock in banded courses round the walls, ember seams glowing in the side walls' joints.
  const caveWalls = () => {
    const stone = [], veins = [], rand = BL.math.mulberry32(8181);
    for (const side of [-1, 1]) for (let z = FRONT_Z + 2; z <= REAR_WALL_Z - 2; z += 6) {
      const open = side === 1 && z === OPENING.z;
      for (let band = 0; band * 1.8 < CEILING; band++) {
        const depth = 0.5 + rand() * 0.25, height = 1.6 + rand() * 0.4, mid = z + (band % 2 ? 0.2 : -0.2), y = 0.9 + band * 1.8;
        if (!open || y - height / 2 > OPENING.y1) { stone.push(box(depth, height, 5.8, STONE[band % 3], side * (HALF_X + 0.05), y, mid)); continue; }
        // The course broken for the mouth: a jamb either side of it.
        for (const [a, b] of [[mid - 2.9, OPENING.z0], [OPENING.z1, mid + 2.9]]) stone.push(box(depth, height, b - a, STONE[band % 3], side * (HALF_X + 0.05), y, (a + b) / 2));
      }
      if (open) {
        stone.push(box(0.8, OPENING.y0, OPENING.z1 - OPENING.z0, STONE[1], HALF_X + 0.1, OPENING.y0 / 2, OPENING.z));
        stone.push(box(0.85, 0.55, OPENING.z1 - OPENING.z0 + 0.8, STONE[0], HALF_X + 0.05, OPENING.y1 + 0.2, OPENING.z));
      }
      const length = 0.6 + rand() * 0.7;
      const drip = M.lathe({ segments: 6, profile: [[0.65, 0], [0.4, -length * 0.45], [0, -length]], color: STONE[2] });
      for (let i = 0; i < drip.verts.length; i += 3) { drip.verts[i] += side * (HALF_X + 0.1); drip.verts[i + 1] += CEILING + 0.1; drip.verts[i + 2] += z; }
      stone.push(drip);
      if (!open) for (let k = 0; k < 6; k++) veins.push(flat(0.07, 0.6, 0.11, EMBER[k % 2], side * (HALF_X - 0.38), 0.9 + k * 0.7, z + 1.4 + (k % 3) * 0.18, 0.6));
    }
    for (let k = 0; k * 1.25 < CEILING - 0.6; k++) stone.push(box(2 * HALF_X, 0.4, 0.22, STONE[k % 3], 0, 0.8 + k * 1.25, FRONT_Z + 0.65));
    const glow = M.merge(...veins);
    glow.castShadow = false;
    return { stone: M.merge(...stone), veins: glow };
  };
  // A torch: a stone bracket out of the wall, a bowl on it, a flame in the bowl (the flame is the scene's node).
  const moveVerts = (geo, x, y, z) => {
    for (let i = 0; i < geo.verts.length; i += 3) { geo.verts[i] += x; geo.verts[i + 1] += y; geo.verts[i + 2] += z; }
    return geo;
  };
  const bracket = (side) => {
    const ox = side === 0 ? 0 : -side, oz = side === 0 ? 1 : 0, parts = [];
    const at = (along, up, w, h, d, color) => parts.push(box(side === 0 ? w : d, h, side === 0 ? d : w, color, ox * along, up, oz * along));
    at(0.18, -0.5, 0.26, 0.9, 0.36, STONE[3]);
    at(0.38, -0.08, 0.3, 0.16, 0.5, STONE[1]);
    parts.push(moveVerts(M.lathe({ segments: 10, profile: [[0, -0.05], [0.16, -0.04], [0.22, 0.08], [0.2, 0.14], [0, 0.12]], color: "#3a2a20" }), ox * 0.5, 0, oz * 0.5));
    return M.merge(...parts);
  };
  const brazier = () => M.merge(
    M.lathe({ segments: 12, profile: [[0, 0], [0.34, 0], [0.3, 0.12], [0.16, 0.22], [0.14, 0.75], [0.26, 0.85], [0.46, 0.95], [0.52, 1.1], [0.44, 1.12], [0, 1.02]], color: STONE[1] }),
    disk(0.42, 1.02, 1.08, "#2a1a12", 12),
    flat(0.5, 0.06, 0.08, EMBER[0], 0, 1.09, 0, 0.9), flat(0.08, 0.06, 0.5, EMBER[1], 0, 1.09, 0, 0.9)
  );
  // A station: a carved stone lectern with a raised slab over it naming what it does.
  const station = (side) => {
    const P = SIDES[side];
    return M.merge(
      box(1.9, 0.18, 1.0, STONE[3], 0, 0.09), box(1.6, 0.9, 0.7, STONE[1], 0, 0.6),
      box(1.8, 0.12, 0.9, STONE[5], 0, 1.11), flat(1.5, 0.03, 0.6, P.light, 0, 1.18, 0, 0.12),
      box(0.18, 2.3, 0.18, STONE[3], -0.95, 1.15, 0.35), box(0.18, 2.3, 0.18, STONE[3], 0.95, 1.15, 0.35),
      box(2.4, 0.62, 0.16, STONE[2], 0, 2.42, 0.35)
    );
  };

  // ---- the cavern dressed ----------------------------------------------------------------------------------
  // The Oogas' paintings, the open country through the mouth, vines round it, pampas at the walls' feet and tusks
  // at the board's corners. The paintings and the country are drawn flat with the arcade's brushes on a plane
  // facing +z (x across, y up) and stood on their walls: `onWall` turns one to face into the room.
  const PAINT = 0.5, PAINT_Z = 0.046;
  const onWall = (geo, wall, along, y) => {
    if (wall === "L") return M.moved(M.turnedY(geo, Math.PI / 2), -(HALF_X - 0.42), y, along);
    if (wall === "R") return M.moved(M.turnedY(geo, -Math.PI / 2), HALF_X - 0.42, y, along);
    return M.moved(geo, along, y, FRONT_Z + 0.84);
  };
  // A painted slab of pale stone glowing in the firelight, framed in darker rock; `draw(g, K, w, h)` paints on it.
  const painting = (w, h, draw) => {
    const K = BL.arcadeModelsSceneKit, g = K.geometry();
    draw(g, K, w, h);
    return M.merge(flat(w, h, 0.08, "#c69a62", 0, h / 2, 0, 0.32), g);
  };
  const paintFrame = (w, h) => M.merge(
    box(w + 0.36, 0.2, 0.16, STONE[2], 0, -0.06), box(w + 0.36, 0.2, 0.16, STONE[2], 0, h + 0.06),
    box(0.2, h, 0.16, STONE[2], -w / 2 - 0.08, h / 2), box(0.2, h, 0.16, STONE[2], w / 2 + 0.08, h / 2));
  const PAINTINGS = [
    // A mammoth hunt.
    { wall: "L", along: -9.5, w: 4.4, h: 2.8, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K;
      MARK.mammoth(g, 0.5, 0.35, 1.6, K.EARTH_RED, PAINT, z);
      MARK.ooga(g, -1.5, 0.3, 1.1, "spear", K.EARTH_BLACK, PAINT, z);
      MARK.ooga(g, -0.7, 0.25, 0.85, "spear", K.EARTH_BLACK, PAINT, z);
      K.daubHand(g, 1.75, 1.85, 0.42, 0.25, K.EARTH_CHALK, PAINT, z);
      K.daubHand(g, -1.85, 1.95, 0.38, -0.2, K.EARTH_RED, PAINT, z);
      K.daubZigzag(g, -w / 2 + 0.2, w / 2 - 0.2, h - 0.22, 0.06, 12, 0.04, K.EARTH_BLACK, PAINT, z);
    } },
    // A dance round the fire.
    { wall: "L", along: -0.5, w: 4.4, h: 2.8, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K;
      MARK.fire(g, 0, 0.3, 0.95, PAINT, z);
      MARK.ooga(g, -1.25, 0.3, 1.05, "dance", K.EARTH_RED, PAINT, z);
      MARK.ooga(g, 1.25, 0.3, 1.05, "dance", K.EARTH_BLACK, PAINT, z, -1);
      MARK.banana(g, -1.6, 2.05, 0.42, 0.3, K.EARTH_OCHRE, PAINT, z);
      MARK.coconut(g, 1.65, 2.1, 0.4, K.EARTH_BLACK, PAINT, z);
      for (let k = 0; k < 9; k++) K.daubDot(g, -1 + k * 0.25, h - 0.3, 0.05, 0.05, K.EARTH_RED, PAINT, 0, z, 6);
    } },
    // The game itself: a board between a mammoth and an Ooga carrying its piece over.
    { wall: "L", along: 8.5, w: 4.4, h: 2.8, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K, c = 0.24;
      for (let i = 0; i < 16; i++) {
        const x = 0.1 + ((i & 3) - 1.5) * c, y = 1.05 + ((i >> 2) - 1.5) * c;
        K.daubPoly(g, [[x - c / 2, y - c / 2], [x + c / 2, y - c / 2], [x + c / 2, y + c / 2], [x - c / 2, y + c / 2]], ((i & 3) + (i >> 2)) % 2 ? K.EARTH_CHALK : K.EARTH_BLACK, PAINT, z);
      }
      MARK.mammoth(g, -1.55, 0.3, 1.0, K.EARTH_RED, PAINT, z);
      MARK.ooga(g, 1.6, 0.3, 1.05, "carry", K.EARTH_BLACK, PAINT, z, -1);
      K.daubHand(g, -0.3, 2.1, 0.36, 0, K.EARTH_RED, PAINT, z);
      K.daubHand(g, 0.5, 2.1, 0.36, 0.1, K.EARTH_CHALK, PAINT, z);
    } },
    { wall: "R", along: -0.5, w: 4.4, h: 2.8, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K;
      MARK.ooga(g, -1.3, 0.3, 1.05, "spear", K.EARTH_RED, PAINT, z);
      MARK.mammoth(g, 0.6, 0.35, 1.4, K.EARTH_BLACK, PAINT, z, -1);
      for (let k = 0; k < 4; k++) MARK.foot(g, -1.9 + k * 0.4, 2.0 + (k % 2) * 0.16, 0.3, 1.4, K.EARTH_RED, PAINT, z);
      K.daubHand(g, 1.7, 1.9, 0.4, -0.2, K.EARTH_CHALK, PAINT, z);
    } },
    { wall: "R", along: 8.5, w: 4.4, h: 2.8, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K;
      MARK.fire(g, -1.4, 0.3, 0.8, PAINT, z);
      MARK.ooga(g, 0.1, 0.3, 1.1, "carry", K.EARTH_RED, PAINT, z);
      MARK.ooga(g, 1.4, 0.3, 1.0, "dance", K.EARTH_BLACK, PAINT, z, -1);
      K.daubZigzag(g, -w / 2 + 0.2, w / 2 - 0.2, h - 0.22, 0.06, 12, 0.04, K.EARTH_RED, PAINT, z);
    } },
    // The procession across the far wall under the cave's name.
    { wall: "F", along: 0, w: 8, h: 3, draw: (g, K, w, h) => {
      const z = PAINT_Z, { MARK } = K;
      K.daubZigzag(g, -w / 2 + 0.25, w / 2 - 0.25, h - 0.22, 0.07, 22, 0.045, K.EARTH_BLACK, PAINT, z);
      K.daubZigzag(g, -w / 2 + 0.25, w / 2 - 0.25, 0.2, 0.07, 22, 0.045, K.EARTH_RED, PAINT, z);
      MARK.ooga(g, -3.2, 0.4, 1.1, "carry", K.EARTH_BLACK, PAINT, z);
      MARK.mammoth(g, -1.55, 0.45, 1.6, K.EARTH_RED, PAINT, z);
      MARK.ooga(g, 0.45, 0.4, 1.15, "spear", K.EARTH_BLACK, PAINT, z);
      MARK.ooga(g, 1.25, 0.4, 0.95, "spear", K.EARTH_RED, PAINT, z);
      MARK.fire(g, 2.85, 0.42, 1.0, PAINT, z);
      for (const [x, r, c] of [[-2.4, 0.2, K.EARTH_CHALK], [-0.6, -0.15, K.EARTH_RED], [2.0, 0.1, K.EARTH_CHALK], [3.55, -0.25, K.EARTH_RED]]) K.daubHand(g, x, 1.95, 0.4, r, c, PAINT, z);
    } }
  ];
  // The country through the mouth, flat layers stood ever further out behind it: a sky warm at the horizon, the sun
  // and pixel clouds, blue peaks capped in snow, green hills, three trees and the grass up to the sill. All of it
  // glows by daylight of its own.
  const country = () => {
    const K = BL.arcadeModelsSceneKit, rect = (g, x0, x1, y0, y1, color, e = 0.9, z = 0) => K.daubPoly(g, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color, e, z);
    const layer = (x, paint) => { const g = K.geometry(); paint(g); return M.moved(M.turnedY(g, -Math.PI / 2), x, 0, 0); };
    const PX = 0.5, base = OPENING.y0;
    const sky = layer(HALF_X + 11, (g) => {
      rect(g, -36, 16, base - 1, 3, "#f3d9a2", 0.95);
      rect(g, -36, 16, 3, 6, "#bfe0ec", 0.95);
      rect(g, -36, 16, 6, 10, "#8cc6e6", 0.95);
      rect(g, -36, 16, 10, 22, "#62a6dc", 0.95);
      rect(g, -7.5, -5.5, 8.5, 10.5, "#fff3b8", 1, 0.01);
      rect(g, -7.0, -6.0, 8.0, 11.0, "#fff3b8", 1, 0.01);
      for (const [cx, cy, n] of [[-16, 11, 5], [-3, 13, 4], [-24, 8, 4], [4, 9, 3]]) for (let k = 0; k < n; k++) {
        rect(g, cx + k * PX * 2 - n * PX, cx + k * PX * 2 + PX - n * PX + PX, cy, cy + PX, "#ffffff", 0.95, 0.02);
        if (k > 0 && k < n - 1) rect(g, cx + k * PX * 2 - n * PX, cx + k * PX * 2 - n * PX + 2 * PX, cy + PX, cy + 2 * PX, "#ffffff", 0.95, 0.02);
      }
    });
    // A pixel peak: rows half a metre tall narrowing by a pixel each side, the top rows in snow.
    const peak = (g, c, h, color, snow, z) => {
      const rows = Math.round(h / PX);
      for (let r = 0; r < rows; r++) {
        const half = (rows - r) * PX * 0.9;
        rect(g, c - half, c + half, base + r * PX, base + (r + 1) * PX, snow && r >= rows - 3 ? "#eef2fa" : color, 0.85, z);
      }
    };
    const peaks = layer(HALF_X + 10, (g) => {
      [[-22, 6.5], [-15, 8.5], [-7, 10.5], [0, 7.5], [7, 6]].forEach(([c, h], i) => peak(g, c, h, i % 2 ? "#6f7fae" : "#7a8bb8", true, i * 0.012));
    });
    const hills = layer(HALF_X + 8, (g) => {
      [[-18, 3, "#5d9a4c"], [-10.5, 3.5, "#5d9a4c"], [-3, 2.5, "#5d9a4c"], [-14, 2, "#4c8840"], [-6.5, 2, "#4c8840"]].forEach(([c, h, color], i) => {
        const rows = Math.round(h / PX);
        for (let r = 0; r < rows; r++) {
          const half = Math.sqrt(1 - (r / rows) ** 2) * h * 1.8;
          rect(g, c - half, c + half, base + r * PX, base + (r + 1) * PX, color, 0.8, i * 0.012);
        }
      });
    });
    const trees = [];
    for (const [x, z, h] of [[HALF_X + 4.5, -13.2, 3.4], [HALF_X + 5.5, -8.6, 4.2], [HALF_X + 3.6, -6.4, 2.8]]) {
      trees.push(flat(0.35, h * 0.45, 0.35, "#6b4a2c", x, base + h * 0.225, z, 0.55));
      for (const [y, w] of [[0.45, 1.8], [0.68, 1.3], [0.88, 0.7]]) trees.push(flat(w, h * 0.22, w, "#3f8a3a", x, base + h * y, z, 0.6));
    }
    const ground = flat(10, 0.2, 14, "#5f9a48", HALF_X + 6, base - 0.1, OPENING.z, 0.6);
    const g = M.merge(sky, peaks, hills, ground, ...trees);
    g.castShadow = false;
    return g;
  };
  // Vines hung over the mouth from its lintel and down its jambs, on the room's side.
  const vines = () => {
    const K = BL.arcadeModelsSceneKit, g = K.geometry(), rand = BL.math.mulberry32(4242), LEAF = ["#3f7a32", "#5c9a3c", "#2f6a2a"];
    for (let k = 0; k < 11; k++) {
      const x = OPENING.z0 - 0.3 + k * (OPENING.z1 - OPENING.z0 + 0.6) / 10, len = 0.8 + rand() * (k % 3 === 0 ? 2.6 : 1.2), top = OPENING.y1 + 0.4, pts = [];
      for (let i = 0; i <= 8; i++) pts.push([x + Math.sin(i * 0.9 + k) * 0.08, top - len * i / 8]);
      K.daubTaper(g, pts, (t) => 0.07 - 0.04 * t, LEAF[2], 0, 0);
      for (let i = 1; i <= 8; i++) K.daubDot(g, pts[i][0] + (i % 2 ? 0.08 : -0.08), pts[i][1], 0.09, 0.05, LEAF[i % 2], 0, i % 2 ? 0.5 : -0.5, 0.004, 6);
    }
    return M.moved(M.turnedY(g, -Math.PI / 2), HALF_X - 0.44, 0, 0);
  };
  // A clump of pampas: long blades round its foot and tall stalks leaning out under pale plumes.
  const pampas = (rand, x, z) => {
    const round = [], flatParts = [];
    for (let k = 0; k < 9; k++) {
      const len = 0.6 + rand() * 0.5, blade = flat(0.035, len, 0.08, k % 2 ? "#7d7a42" : "#94904e", 0, len / 2, 0);
      flatParts.push(M.moved(M.turnedY(M.turnedZ(blade, (rand() - 0.5) * 1.3), rand() * Math.PI), x, 0, z));
    }
    for (let k = 0; k < 5; k++) {
      const len = 1.1 + rand() * 0.8, tilt = (rand() - 0.5) * 0.5, yaw = rand() * Math.PI * 2;
      const stalk = flat(0.025, len, 0.025, "#b5a370", 0, len / 2, 0);
      const plume = M.moved(M.turn([[0, 0], [0.06, 0.08], [0.1, 0.3], [0.08, 0.5], [0.03, 0.64], [0, 0.68]], 8, k % 2 ? "#ead9ac" : "#dcc690"), 0, len - 0.05, 0);
      const lean = (geo) => M.moved(M.turnedY(M.turnedZ(geo, tilt), yaw), x, 0, z);
      flatParts.push(lean(stalk)); round.push(lean(plume));
    }
    return { round, flat: flatParts };
  };
  // Where the pampas grows, against the side walls (clear of the mouth) and in the far corners.
  const PAMPAS = [
    ...[-15.5, -11, -6.5, -2.5, 2, 6.5, 11, 15.5].map((z) => [-(HALF_X - 0.75), z]),
    ...[-15.5, -5.5, -2, 2, 6.5, 11, 15.5].map((z) => [HALF_X - 0.75, z]),
    [-11, FRONT_Z + 1.2], [11, FRONT_Z + 1.2]
  ];
  // A mammoth's tusks crossed over a stone at each of the board's corners, which walkers go round.
  const TUSK_AT = BOARD_HALF + 0.6, TUSK_REACH = 0.55;
  const tusks = () => {
    const K = BL.arcadeModelsSceneKit, round = [], flatParts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * TUSK_AT, z = sz * TUSK_AT, out = Math.atan2(sx, sz);
      flatParts.push(box(0.8, 0.3, 0.8, STONE[1], x, 0.15, z));
      for (const side of [-1, 1]) round.push(M.moved(M.turnedY(K.boneTusk(1.5, 0.11, 1.5, K.BONE), out + side * 0.55), x - Math.cos(out) * side * 0.18, 0.25, z + Math.sin(out) * side * 0.18));
    }
    return M.shaded(round, flatParts);
  };
  const scenery = () => {
    const paint = [], stone = [], rand = BL.math.mulberry32(5151), round = [], flatParts = [];
    for (const p of PAINTINGS) {
      paint.push(onWall(painting(p.w, p.h, p.draw), p.wall, p.along, p.wall === "F" ? 1.35 : 1.4));
      stone.push(onWall(paintFrame(p.w, p.h), p.wall, p.along, p.wall === "F" ? 1.35 : 1.4));
    }
    // Woven knight standards mark the outer galleries. A stepped hem hangs below the bronze rail.
    const knight = ["  ##  # ", "  ##### ", " ###### ", "#### ## ", "##  ### ", "   #### ", "  ##### ", " ###### ", "########"];
    for (const side of ["L", "R"]) {
      const cloth = side === "L" ? "#315b56" : "#834732", thread = side === "L" ? "#e7c78a" : "#f3d8a4";
      const banner = [flat(3.5, 4.5, 0.09, cloth, 0, 0.45), box(4, 0.18, 0.22, "#b9894e", 0, 2.75),
        flat(3.5, 0.1, 0.04, thread, 0, 2.37, 0.06), flat(2.7, 0.3, 0.09, cloth, 0, -1.94), flat(1.8, 0.3, 0.09, cloth, 0, -2.22)];
      for (let y = 0; y < knight.length; y++) for (let x = 0; x < knight[y].length; x++) {
        if (knight[y][x] === "#") banner.push(flat(0.265, 0.265, 0.035, thread, (x - 3.5) * 0.26, 1.45 - y * 0.26, 0.06, 0.18));
      }
      const weave = M.merge(...banner);
      for (const z of [-24, 27]) stone.push(onWall(weave, side, z, 4.5));
    }
    paint.push(country());
    for (const [x, z] of PAMPAS) { const c = pampas(rand, x, z); round.push(...c.round); flatParts.push(...c.flat); }
    const glow = M.merge(...paint);
    glow.castShadow = false;
    return { glow, stone: M.merge(...stone, vines()), plants: M.shaded(round, flatParts), tusks: tusks() };
  };

  const cache = M.scopedMap();
  const keyed = (key, build) => { let g = cache.get(key); if (!g) { g = build(); cache.set(key, g); } return g; };
  const geometry = () => keyed("room", () => {
    const shell = [];
    for (let row = 0; row * 4 < REAR_WALL_Z - FRONT_Z; row++) for (let col = 0; col * 4 < 2 * HALF_X; col++)
      shell.push(box(3.98, 0.35, 3.98, (col + row) % 3 ? STONE[3] : STONE[4], col * 4 + 2 - HALF_X, -0.19, FRONT_Z + 2 + row * 4));
    // The wall's backing rock, the right one cut round the mouth.
    const backing = (side, z0, z1, y0, y1) => shell.push(box(1.2, y1 - y0, z1 - z0, STONE[3], side * (HALF_X + 0.75), (y0 + y1) / 2, (z0 + z1) / 2));
    backing(-1, FRONT_Z - 1, REAR_WALL_Z + 1, -0.5, CEILING + 0.5);
    backing(1, FRONT_Z - 1, OPENING.z0, -0.5, CEILING + 0.5);
    backing(1, OPENING.z1, REAR_WALL_Z + 1, -0.5, CEILING + 0.5);
    backing(1, OPENING.z0, OPENING.z1, -0.5, OPENING.y0);
    backing(1, OPENING.z0, OPENING.z1, OPENING.y1, CEILING + 0.5);
    shell.push(box(2 * HALF_X + 2, CEILING + 1, 1, STONE[4], 0, CEILING / 2, FRONT_Z - 0.2));
    shell.push(box(2 * HALF_X + 2, CEILING + 1, 1, STONE[4], 0, CEILING / 2, REAR_WALL_Z + 0.5));
    // The roof is a mesh of its own: the scene puts it away under the Board view, which looks down through it.
    const roof = box(2 * HALF_X + 2, 0.8, REAR_WALL_Z - FRONT_Z + 2, STONE[4], 0, CEILING + 0.4, (REAR_WALL_Z + FRONT_Z) / 2);
    roof.castShadow = false;
    // The board: dressed slabs bedded in a dark base, a low rim of timber round them, file and rank letters cut
    // into the floor beside the rim from white's side.
    shell.push(flat(2 * BOARD_HALF + 0.2, 0.03, 2 * BOARD_HALF + 0.2, "#1e1814", 0, 0.0));
    // The rim in fired brick, two reds by turns.
    const BRICK = ["#8e3b25", "#743020"], n = 12, run = (2 * BOARD_HALF + 0.9) / n;
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
      const along = -BOARD_HALF - 0.45 + (k + 0.5) * run, c = BRICK[(k + (s > 0 ? 1 : 0)) % 2];
      shell.push(box(run - 0.03, 0.09, 0.35, c, along, 0.045, s * (BOARD_HALF + 0.27)));
      shell.push(box(0.35, 0.09, run - 0.03, BRICK[(k + (s > 0 ? 0 : 1)) % 2], s * (BOARD_HALF + 0.27), 0.045, along));
    }
    // Ochre seams lead from the mirror to the arena and west to the tables.
    for (const side of [-1, 1]) {
      shell.push(flat(0.12, 0.025, 24, "#bc8750", side * 1.9, 0.012, 26.8));
      shell.push(flat(16, 0.025, 0.12, "#bc8750", -10, 0.012, 25 + side * 1.9));
    }
    // Split basalt piers mark the long side aisles, with a copper band catching the torchlight.
    for (const side of [-1, 1]) for (const z of PIER_Z) {
      const shaft = M.lathe({ segments: 6, profile: [[1.35, 0], [1.3, 0.5], [0.85, 1.1],
        [0.68, CEILING - 2.3], [1.4, CEILING - 0.7], [1.65, CEILING]], color: STONE[2] });
      shell.push(M.moved(shaft, side * (HALF_X - 2), 0, z),
        M.moved(disk(0.93, 1.1, 1.25, "#ae7141", 6), side * (HALF_X - 2), 0, z));
    }
    const rock = caveWalls(), dressed = scenery();
    shell.push(rock.stone, dressed.stone);
    const marks = [];
    for (let i = 0; i < 8; i++) {
      for (const [text, x, z] of [["ABCDEFGH"[i], (i - 3.5) * SQUARE, BOARD_HALF + 0.75], [String(i + 1), -BOARD_HALF - 0.8, (3.5 - i) * SQUARE]]) {
        const c = BL.poolModels.carve(text, { cell: 0.07, color: "#e6c27a", emissive: 0.25 });
        const g = c.geometry;
        // Laid flat, the letter's top toward the far wall, read from white's side.
        for (let j = 0; j < g.verts.length; j += 3) {
          const y = g.verts[j + 1], zz = g.verts[j + 2];
          g.verts[j] += x - c.width / 2 + 0.035; g.verts[j + 1] = 0.012 + zz * 0.1; g.verts[j + 2] = z - 0.17 - y;
        }
        marks.push(g);
      }
    }
    const sign = BL.poolModels.carve("PLAY CHESS", { cell: 0.11, color: "#ffd38a", emissive: 0.6 });
    sign.geometry.castShadow = false;
    const title = BL.poolModels.carve("THE GAMBIT CAVE", { cell: 0.24, color: "#e6a04a", emissive: 0.3 });
    // A border lit round a square: a move's landing in gold, a capture's in red, the piece picked up in white.
    const ring = (color) => {
      const w = 0.24, o = SQUARE - 0.1, a = o / 2 - w / 2, g = M.merge(
        flat(o, 0.04, w, color, 0, 0.05, a, 1), flat(o, 0.04, w, color, 0, 0.05, -a, 1),
        flat(w, 0.04, o - 2 * w, color, a, 0.05, 0, 1), flat(w, 0.04, o - 2 * w, color, -a, 0.05, 0, 1));
      g.castShadow = false;
      return g;
    };
    // A cluster of pale crystals growing down out of a rock boss in the roof.
    const crystals = () => {
      const parts = [moveVerts(M.lathe({ segments: 7, profile: [[0, 0.3], [1.1, 0.25], [0.8, -0.35], [0, -0.55]], color: STONE[3] }), 0, CEILING, 0)];
      for (let k = 0; k < 7; k++) {
        const a = k * 2.4, r = k ? 0.45 + (k % 3) * 0.12 : 0, len = k ? 0.9 + (k % 3) * 0.35 : 1.9;
        parts.push(moveVerts(M.lathe({ segments: 6, profile: [[0, 0], [0.16, -0.12], [0.13, -len * 0.75], [0, -len]], color: k % 2 ? "#ffe2a8" : "#fff2d0", emissive: 0.95 }),
          Math.cos(a) * r, CEILING - 0.3, Math.sin(a) * r));
      }
      const g = M.merge(...parts);
      g.castShadow = false;
      return g;
    };
    const square = (color) => {
      // Emissive, so a square lights up as its node's `glow` rises from 0.
      const g = flat(SQUARE - 0.06, 0.05, SQUARE - 0.06, color, 0, 0.0, 0, 0.55);
      g.castShadow = false;
      return g;
    };
    return {
      shell: M.merge(...shell), roof, veins: rock.veins, paint: dressed.glow, plants: dressed.plants, tusks: dressed.tusks, marks: M.merge(...marks), light: square("#d8c7a2"), dark: square("#5e4a3a"),
      ring: { move: ring("#ffe066"), take: ring("#ff4a2a"), pick: ring("#fff8e8") }, crystals: crystals(),
      bracket: [-1, 0, 1].map(bracket), brazier: brazier(), station: { w: station("w"), b: station("b") }, sign, title
    };
  });

  // The room as a fresh node tree: `squares` are the 64 pick nodes, a1 first, glow 0 until lit, and `rings` the borders lit round them (hidden until wanted); `lamps` the crystals over the board and `roof` the roof, both put away under the Board view; `flames` the fires
  // the scene flickers (each `{ node, size }`).
  const build = () => {
    const g = geometry(), root = S.createNode(), squares = [], rings = [], lamps = [], flames = [];
    const veins = node(g.veins); veins.glow = 1;
    const paint = node(g.paint); paint.glow = 1;
    const roof = node(g.roof);
    S.addChild(root, node(g.shell), roof, veins, paint, node(g.plants), node(g.tusks), node(g.marks));
    const at = { x: 0, z: 0 };
    for (let i = 0; i < 64; i++) {
      squareCenter(i, at);
      const sq = node(((i & 7) + (i >> 3)) % 2 ? g.light : g.dark, at.x, 0, at.z);
      sq.glow = 0;
      squares.push(sq); S.addChild(root, sq);
      const r = node(g.ring.move, at.x, 0, at.z);
      r.visible = false; r.glow = 1;
      rings.push(r); S.addChild(root, r);
    }
    for (const l of LAMPS) { const c = node(g.crystals, l.x, 0, l.z); c.glow = 1; lamps.push(c); S.addChild(root, c); }
    const flame = (x, y, z, size) => {
      const n = S.createNode({ geometry: BL.blaze.smooth(), position: { x, y, z }, scale: { x: size, y: size, z: size } });
      n.glow = 1; flames.push({ node: n, size }); S.addChild(root, n);
    };
    for (const t of TORCHES) {
      S.addChild(root, node(g.bracket[t.side + 1], t.x, t.y, t.z));
      flame(t.side === 0 ? t.x : t.x - t.side * 0.5, t.y + 0.1, t.side === 0 ? t.z + 0.5 : t.z, 1.4);
    }
    for (const b of BRAZIERS) { S.addChild(root, node(g.brazier, b.x, 0, b.z)); flame(b.x, 1.06, b.z, 2.2); }
    for (const s of STATIONS) {
      const group = S.createNode({ position: { x: s.x, y: 0, z: s.z }, rotation: { x: 0, y: s.yaw, z: 0 } });
      // The sign's letters face the player behind the station (local -z), the board beyond it.
      const sign = node(g.sign.geometry, g.sign.width / 2 - 0.05, 2.7, 0.39);
      sign.glow = 1; sign.rotation.y = Math.PI;
      S.addChild(group, node(g.station[s.side]), sign);
      S.addChild(root, group);
    }
    S.addChild(root, node(g.title.geometry, -g.title.width / 2, 6.6, FRONT_Z + 0.65));
    return { root, squares, rings, ringGeometry: g.ring, lamps, roof, flames };
  };

  // Keeps walkers inside the cavern and off the braziers and stations; the pieces are the scene's to add.
  const walkable = (ax, az, bx, bz, y, height, actor) => {
    const r = actor?.bodyRadius || 0.4;
    const rear = Math.abs(bx) < BL.bifrostModels.WINDOW.halfW - r ? REAR_WALL_Z - 0.01 : REAR_WALL_Z - 1 - r;
    if (Math.abs(bx) > HALF_X - 1 - r || bz < FRONT_Z + 1 + r || bz > rear) return false;
    if (BL.chessGallery.blocks(bx, bz, r) && !BL.chessGallery.blocks(ax, az, r)) return false;
    for (const z of PIER_Z) {
      if (Math.hypot(Math.abs(bx) - HALF_X + 2, bz - z) < 1.35 + r && Math.hypot(Math.abs(ax) - HALF_X + 2, az - z) >= 1.35 + r) return false;
    }
    for (const b of BRAZIERS) {
      const vx = bx - ax, vz = bz - az, dd = vx * vx + vz * vz;
      const k = dd ? Math.max(0, Math.min(1, ((b.x - ax) * vx + (b.z - az) * vz) / dd)) : 0;
      if ((ax + k * vx - b.x) ** 2 + (az + k * vz - b.z) ** 2 < (r + 0.5) ** 2) return false;
    }
    if (Math.abs(Math.abs(bx) - TUSK_AT) < TUSK_REACH + r && Math.abs(Math.abs(bz) - TUSK_AT) < TUSK_REACH + r
      && !(Math.abs(Math.abs(ax) - TUSK_AT) < TUSK_REACH + r && Math.abs(Math.abs(az) - TUSK_AT) < TUSK_REACH + r)) return false;
    for (const s of STATIONS) if (Math.abs(bx - s.x) < 1.0 + r && Math.abs(bz - s.z) < 0.5 + r && !(Math.abs(ax - s.x) < 1.0 + r && Math.abs(az - s.z) < 0.5 + r)) return false;
    return true;
  };

  // A rainforest rig part's geometry with its face colours remapped (`map` from source hex to target hex); the
  // source is never touched.
  const recolour = (geo, map) => {
    const faces = new Array(geo.faces.length);
    for (let i = 0; i < geo.faces.length; i++) {
      const f = geo.faces[i], to = map[hex(f.color)];
      faces[i] = to ? { ...f, color: BL.math.hexToRgb(to) } : { ...f };
    }
    return { ...geo, verts: geo.verts.slice(), faces, lines: geo.lines ? geo.lines.slice() : [] };
  };
  // A crown as midy-machete's is built: a ring of blocks over the head's voxel box with points round its top and
  // jewels set in the band. `gold` is its palette: body, highlight, shadow, jewel.
  const crownGeometry = (u, gold = GOLD) => keyed(`crown/${u}/${gold.join()}`, () => {
    const v = M.makeVox(), X0 = -2, X1 = 15, Z0 = -2, Z1 = 12, Y0 = 16, Y1 = 19, ring = [];
    for (let x = X0; x <= X1; x++) ring.push([x, Z1]);
    for (let z = Z1 - 1; z >= Z0; z--) ring.push([X1, z]);
    for (let x = X1 - 1; x >= X0; x--) ring.push([x, Z0]);
    for (let z = Z0 + 1; z < Z1; z++) ring.push([X0, z]);
    ring.forEach(([x, z], n) => {
      const p = n % 5, q = n % 6;
      for (let y = Y0; y <= Y1; y++) v.set(x, y, z, (y === 17 || y === 18) && (q === 1 || q === 2) ? 3 : y === Y0 ? 2 : y === Y1 ? 1 : 0);
      if (p < 3) for (let y = Y1 + 1; y <= Y1 + 3; y++) v.set(x, y, z, p === 1 && y === Y1 + 2 ? 3 : y === Y1 + 3 ? 1 : 0);
    });
    return M.characterGeometry(M.voxelGeometry(v, { unit: u / 2, palette: gold, origin: { x: -3.5 * u, y: 0, z: -3 * u } }));
  });
  // A bishop's mitre: two tall cloth leaves rising to a cleft point over a gold band, a cross down its front.
  const mitreGeometry = (u) => keyed(`mitre/${u}`, () => {
    const v = M.makeVox();
    for (let y = 16; y <= 29; y++) {
      const t = (y - 16) / 13, half = Math.round(7.5 - t * t * 6), lift = y > 26 ? 1 : 0;
      for (let x = 6.5 - half; x <= 6.5 + half; x++) for (let z = Math.round(5 - half * 0.6) + lift; z <= Math.round(5 + half * 0.6) - lift; z++) {
        if (y > 25 && Math.abs(x - 6.5) < 1) continue;
        const cross = (Math.abs(x - 6.5) < 1 && y >= 18 && y <= 25) || (y === 22 && Math.abs(x - 6.5) < 3);
        v.set(Math.round(x), y, z, y <= 17 ? 1 : cross && z >= Math.round(5 + half * 0.6) - lift - 1 ? 2 : 0);
      }
    }
    return M.characterGeometry(M.voxelGeometry(v, { unit: u / 2, palette: ["#f2ead8", GOLD[0], "#c0392b"], origin: { x: -3.5 * u, y: 0, z: -3 * u } }));
  });
  // Solid cross-sections running from the withers up to the cheeks. The throat hangs lower than the nape.
  const maneFor = (palette) => keyed(`mane/${palette.join()}`, () => {
    const v = M.makeVox(), cell = 0.035;
    // Bottom, top and half-width at each step along the back.
    const sections = [[-4, 1, 3], [-5, 2, 4], [-6, 3, 4], [-7, 4, 5], [-8, 5, 5], [-8, 5, 6],
      [-8, 6, 6], [-7, 6, 6], [-7, 6, 6], [-6, 5, 6], [-5, 5, 5], [-4, 4, 5], [-3, 3, 4]];
    sections.forEach(([bottom, top, half], i) => {
      for (let y = bottom; y <= top; y++) {
        const edge = Math.min(top - y, y - bottom), width = half - Math.max(0, 2 - edge) - (y < -5 ? 1 : 0);
        for (let z = -width; z < width; z++) {
          const flank = Math.abs(z + 0.5);
          v.set(i - 10, y, z, y < -3 || flank > 3 && i < 5 ? 1 : y >= top - 1 && i > 3 ? 2 : 0);
        }
      }
    });
    // The bib covers the throat and tapers back toward the forelegs.
    for (let y = -9; y < -2; y++) {
      const half = Math.min(y < -5 ? 3 : 4, y + 11);
      const front = Math.min(3, y + 8);
      for (let x = -3; x <= front; x++) for (let z = -half; z < half; z++) v.set(x, y, z, y < -6 ? 1 : 0);
    }
    return M.characterGeometry(M.voxelGeometry(v, { unit: cell, palette, origin: { x: 0, y: 0, z: 0 } }));
  });
  // The chips a captured piece bursts into: its side's colours, with the piece's own colour for its kind first.
  const KIND_INK = { 1: 0, 2: 1, 3: 3, 4: 2, 5: 1, 6: 3 };
  const pixelsFor = (type, side) => keyed(`pixels/${type}/${side}`, () => {
    const inks = SIDES[side].pixels, first = KIND_INK[type] || 0, out = [];
    for (let k = 0; k < inks.length; k++) for (const size of [0.07, 0.11]) out.push(M.particleGeometry(inks[(first + k) % inks.length], size, 0.85));
    return out;
  });

  BL.chessModels = {
    SQUARE, BOARD_HALF, HALF_X, FRONT_Z, REAR_WALL_Z, CEILING, PORTAL_Z, EXIT_Z, STATIONS, TORCHES, BRAZIERS, LAMPS, SIDES, GOLD, SILVER,
    squareCenter, squareAt, build, walkable, recolour, smoothLoft, blob, crownGeometry, mitreGeometry, maneFor, pixelsFor
  };
})();
