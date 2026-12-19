// Geometry for the underground HQ and its basement. Hall and passage finishes follow the terrain profile.
// Cached pieces include `room`, `entranceRamp`, `roomEntrance`,
// `rampEntrance`, `mattress` (blanket plus a pillow carrying the same LifeHash a quarter turn round),
// `roomSign` (the first eight hex of that hash), `MATTRESS` and `ROOM_RADIUS`. Signs and beds reuse geometry
// by the stable room key, independent of the tier and the order of doors.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // Construction checkpoints (see build-tasks.js). They reach it only when sliced, so an unsliced build runs without it.
  const pause = function* (slice) { if (slice) yield* BL.buildTasks.pause(slice); };
  const { box, merge, cached } = BL.models;
  const variants = (build) => {
    const read = BL.models.variants(build);
    return (i = 0) => read(i % 11);
  };
  const STONE = ["#7d6f61", "#5e5449", "#877869"];
  const MOSS = ["#6f7d3e", "#7b8945", "#65733a"];
  const ROOM_RADIUS = 24.5;
  const MATTRESS = { width: 1.45, depth: 2.45, height: 0.345, wallInset: 0.65, surface: 0.245, pillowTop: 0.345, pillowZ: -0.82 };
  // Static geometry is reused across visits without retaining a departed room or scene.
  const mattressCache = BL.models.scopedMap();
  const roomSignCache = BL.models.scopedMap();
  const rampMarkerCache = BL.models.scopedMap();
  const fabricSteps = function* (pattern, width, depth, top, bottom, centerZ, kind, slice = null) {
    const geo = { verts: [], faces: [], lines: [] }, size = pattern.width, colors = pattern.colors;
    const cells = new Uint32Array(size * size), used = new Uint8Array(cells.length);
    for (let i = 0; i < cells.length; i++) { cells[i] = colors[i * 3] << 16 | colors[i * 3 + 1] << 8 | colors[i * 3 + 2]; }
    const quad = (a, b, c, d, color) => {
      const i = geo.verts.length / 3;
      geo.verts.push(...a, ...b, ...c, ...d);
      geo.faces.push({ i: [i, i + 1, i + 2, i + 3], color: [color >>> 16, color >>> 8 & 255, color & 255], emissive: 0, mattressFabric: kind });
    };
    const xAt = (x) => (x / size - 0.5) * width, zAt = (z) => (z / size - 0.5) * depth + centerZ;
    // Merge equal-colour rectangles: every LifeHash pixel is kept, face count stays small in both renderers.
    for (let z = 0; z < size; z++) { yield* pause(slice); for (let x = 0; x < size; x++) {
      const start = z * size + x, color = cells[start];
      if (used[start]) continue;
      let w = 1, h = 1;
      while (x + w < size && !used[start + w] && cells[start + w] === color) { w++; }
      rows: while (z + h < size) {
        for (let dx = 0; dx < w; dx++) { if (used[start + h * size + dx] || cells[start + h * size + dx] !== color) break rows; }
        h++;
      }
      for (let dz = 0; dz < h; dz++) { used.fill(1, start + dz * size, start + dz * size + w); }
      const x0 = xAt(x), x1 = xAt(x + w), z0 = zAt(z), z1 = zAt(z + h);
      quad([x0, top, z0], [x0, top, z1], [x1, top, z1], [x1, top, z0], color);
    } }
    // Edge pixels continue down the case and sheet so the sides carry the same fabric, not an unprinted block.
    for (let edge = 0; edge < 4; edge++) { for (let i = 0; i < size;) {
      const pixel = (n) => edge < 2 ? (edge ? size - 1 : 0) * size + n : n * size + (edge === 3 ? size - 1 : 0);
      const color = cells[pixel(i)];
      let end = i + 1;
      while (end < size && cells[pixel(end)] === color) { end++; }
      if (edge < 2) {
        const x0 = xAt(i), x1 = xAt(end), z = zAt(edge ? size : 0);
        if (edge) quad([x0, bottom, z], [x1, bottom, z], [x1, top, z], [x0, top, z], color);
        else quad([x1, bottom, z], [x0, bottom, z], [x0, top, z], [x1, top, z], color);
      } else {
        const x = xAt(edge === 3 ? size : 0), z0 = zAt(i), z1 = zAt(end);
        if (edge === 3) quad([x, bottom, z1], [x, bottom, z0], [x, top, z0], [x, top, z1], color);
        else quad([x, bottom, z0], [x, bottom, z1], [x, top, z1], [x, top, z0], color);
      }
      i = end;
    } }
    return geo;
  };
  // Only the studio practice bed has no island room. Keep its coordinate seed.
  const keyOf = room => room.roomKey ?? [room.x, room.floor, room.z].map(n => Number(n.toFixed(6))).join(",");
  const mattressSteps = function* (room, slice = null) {
    const roomKey = keyOf(room), cached = mattressCache.get(roomKey);
    if (cached) return cached;
    const sheet = { seed: `room:${roomKey}:sheet` };
    sheet.pattern = BL.lifehash.make(sheet.seed);
    // The pillow carries the same LifeHash rotated a quarter turn, following the bedding's long axis.
    const pattern = sheet.pattern, colors = new Uint8Array(pattern.colors.length), size = pattern.width;
    for (let y = 0; y < size; y++) { for (let x = 0; x < size; x++) {
      const from = ((size - 1 - x) * size + y) * 3, to = (y * size + x) * 3;
      colors[to] = pattern.colors[from]; colors[to + 1] = pattern.colors[from + 1]; colors[to + 2] = pattern.colors[from + 2];
    } }
    const pillow = { seed: sheet.seed, pattern: { width: size, height: size, colors, hash: pattern.hash } };
    const base = box({ w: MATTRESS.width - 0.02, h: 0.035, d: MATTRESS.depth - 0.02, color: "#c6b997", offset: { y: 0.0175 } });
    // The blanket is the top surface; a second buried top can sort in front of it in the Canvas painter.
    base.faces.splice(4, 1);
    const geo = merge(
      base,
      (yield* fabricSteps(sheet.pattern, MATTRESS.width, MATTRESS.depth, MATTRESS.surface, 0.035, 0, "sheet", slice)),
      (yield* fabricSteps(pillow.pattern, 0.9, 0.5, MATTRESS.pillowTop, MATTRESS.surface, MATTRESS.pillowZ, "pillow", slice))
    );
    geo.mattress = { roomKey, width: MATTRESS.width, depth: MATTRESS.depth, height: MATTRESS.height, sheet, pillow };
    mattressCache.set(roomKey, geo);
    return geo;
  };
  const finishSteps = (steps) => { let next; do { next = steps.next(); } while (!next.done); return next.value; };
  const fabric = (...args) => finishSteps(fabricSteps(...args));
  const mattress = (room) => finishSteps(mattressSteps(room));
  // A plain sheet and pillow have exactly the finished bed's support and silhouette. Only the LifeHash ink waits.
  const mattressPlaceholder = (room) => {
    const roomKey = keyOf(room);
    const seed = `room:${roomKey}:sheet`, pattern = { width: 1, height: 1, colors: new Uint8Array([198, 185, 151]), hash: BL.lifehash.hash(seed) };
    const sheet = { seed, pattern }, pillow = { seed, pattern };
    const base = box({ w: MATTRESS.width - 0.02, h: 0.035, d: MATTRESS.depth - 0.02, color: "#c6b997", offset: { y: 0.0175 } });
    base.faces.splice(4, 1);
    const geo = merge(base, fabric(pattern, MATTRESS.width, MATTRESS.depth, MATTRESS.surface, 0.035, 0, "sheet"),
      fabric(pattern, 0.9, 0.5, MATTRESS.pillowTop, MATTRESS.surface, MATTRESS.pillowZ, "pillow"));
    geo.mattress = { roomKey, width: MATTRESS.width, depth: MATTRESS.depth, height: MATTRESS.height, sheet, pillow };
    return geo;
  };
  const roomSign = (room, lightweight = false) => {
    const roomKey = keyOf(room), cached = roomSignCache.get(roomKey);
    if (cached) return cached;
    const hash = lightweight ? BL.lifehash.hash(`room:${roomKey}:sheet`) : mattress(room).mattress.sheet.pattern.hash;
    const text = hash.slice(0, 8).toUpperCase(), width = 2.12, height = 0.72, cell = 0.055, pixel = 0.047;
    const geo = merge(
      box({ w: width, h: height, d: 0.08, color: "#4a3319" }),
      box({ w: width - 0.08, h: 0.345, d: 0.025, color: "#8f6538", offset: { y: 0.1775, z: 0.04 } }),
      box({ w: width - 0.08, h: 0.345, d: 0.025, color: "#9c7040", offset: { y: -0.1775, z: 0.04 } }),
      ...[-0.72, 0.72].map((x) => box({ w: 0.035, h: 0.30, d: 0.035, color: "#63472f", offset: { x, y: 0.48, z: -0.08 } })),
      ...[-1, 1].flatMap((x) => [-0.27, 0.27].map((y) => box({ w: 0.035, h: 0.035, d: 0.015, color: "#3a2a18", offset: { x, y, z: 0.058 } })))
    );
    for (let ch = 0; ch < text.length; ch++) {
      const glyph = BL.hubModels.SIGN_GLYPHS[text[ch]];
      for (let row = 0; row < glyph.length; row++) for (let col = 0; col < 3;) {
        if (glyph[row][col] !== "1") { col++; continue; }
        const start = col++;
        while (col < 3 && glyph[row][col] === "1") col++;
        // Merge each horizontal ink stroke into one face; the inscription is static geometry shared across visits.
        const x0 = -(text.length * 4 - 1) * cell / 2 + (ch * 4 + start) * cell + (cell - pixel) / 2;
        const x1 = x0 + (col - start - 1) * cell + pixel, y = (2 - row) * cell;
        const at = geo.verts.length / 3;
        geo.verts.push(x0, y - pixel / 2, 0.054, x1, y - pixel / 2, 0.054, x1, y + pixel / 2, 0.054, x0, y + pixel / 2, 0.054);
        geo.faces.push({ i: [at, at + 1, at + 2, at + 3], color: [211, 193, 155], emissive: 0.2, roomSignInk: true });
      }
    }
    // The hanging point is the origin, so impacts rotate the sign about its cords, not the board's middle.
    const size = 0.56;
    for (let i = 0; i < geo.verts.length; i += 3) {
      geo.verts[i] *= size;
      geo.verts[i + 1] = (geo.verts[i + 1] - 0.63) * size;
      geo.verts[i + 2] = (geo.verts[i + 2] + 0.08) * size;
    }
    geo.roomLifehashSign = { roomKey, hash, lines: [text], width: width * size, height: height * size,
      board: new Float64Array([-width * size / 2, (-height / 2 - 0.63) * size, 0.04 * size, width * size / 2, (height / 2 - 0.63) * size, 0.1455 * size]) };
    roomSignCache.set(roomKey, geo);
    return geo;
  };
  const RAMP_MARKER_GLYPHS = {
    H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    Q: ["01110", "10001", "10001", "10001", "10101", "01001", "10110"],
    B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"]
  };
  // Raised floor paint for the overhead combat map. The denser 5x7 alphabet
  // remains legible at bird's-eye distance without adding a backing plate.
  // Keep the word's slots in order; HQ retains its mirrored glyphs while B1
  // uses each glyph's original horizontal orientation.
  const rampMarkerLabel = (label) => {
    label = String(label).toUpperCase();
    const cached = rampMarkerCache.get(label);
    if (cached) return cached;
    const visual = label;
    const parts = [], cell = 0.11, pixel = 0.086, height = 0.025;
    let cells = -1;
    for (const ch of visual) cells += ch === " " ? 3 : 6;
    let cursor = -cells * cell / 2;
    for (const ch of visual) {
      if (ch === " ") { cursor += cell * 3; continue; }
      const glyph = RAMP_MARKER_GLYPHS[ch];
      if (!glyph) throw new Error(`No ramp-marker glyph for "${ch}"`);
      for (let row = 0; row < glyph.length; row++) for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] !== "1") continue;
        parts.push(box({ w: pixel, h: height, d: pixel, color: "#f5c542", emissive: 0.45,
          offset: { x: cursor + (label === "B1" ? col + 0.5 : glyph[row].length - col - 0.5) * cell, y: height / 2, z: (row - 3) * cell } }));
      }
      cursor += cell * 6;
    }
    const geometry = merge(...parts);
    geometry.castShadow = false;
    geometry.rampMarker = { kind: "label", label, visual, columns: 5, rows: 7 };
    rampMarkerCache.set(label, geometry);
    return geometry;
  };
  const rampMarkerArrow = cached(() => {
    const parts = [], height = 0.025;
    const bar = (length, x, z, yaw = 0) => {
      const geo = box({ w: 0.11, h: height, d: length, color: "#f5c542", emissive: 0.45, offset: { y: height / 2 } });
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = 0; i < geo.verts.length; i += 3) {
        const px = geo.verts[i], pz = geo.verts[i + 2];
        geo.verts[i] = px * c + pz * s + x;
        geo.verts[i + 2] = pz * c - px * s + z;
      }
      return geo;
    };
    parts.push(bar(0.72, 0, -0.2), bar(0.42, -0.145, 0.3, -Math.PI * 0.75), bar(0.42, 0.145, 0.3, Math.PI * 0.75));
    const geometry = merge(...parts);
    geometry.castShadow = false;
    geometry.rampMarker = { kind: "arrow", direction: "+z" };
    return geometry;
  });
  // Local +z faces the fire. Both the timber and the seats use this frame.
  const benches = Array.from({ length: 6 }, (_, i) => {
    const angle = i * Math.PI / 3, sx = Math.sin(angle), cz = Math.cos(angle);
    return { x: 4.2 * sx, z: -4.2 * cz, sx, cz, yaw: -angle };
  });
  const seatHeight = 0.58;
  // A course goes round the axis like a lathe, but the stones can change colour at each joint.
  // Share the seam and omit the buried faces between courses.
  const course = (geo, outer, high, inner, low, count, ink, emissive) => {
    const first = geo.verts.length / 3;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count, x = Math.cos(a), z = Math.sin(a);
      geo.verts.push(x * outer, high, z * outer, x * inner, low, z * inner);
      const j = first + i * 2, next = i + 1 < count ? j + 2 : first;
      BL.models.face(geo, [j, j + 1, next + 1, next], ink(i), { emissive });
    }
  };
  const inks = (...hex) => hex.map(BL.math.hexToRgb);
  const disc = ({ radius, innerRadius }) => {
    const geo = BL.models.geometry(), rand = BL.math.mulberry32(1541);
    const tiles = inks("#ab9276", "#9e836a", "#8a715c", "#ae946f"), [brass, dark, light] = inks("#be8950", "#635547", "#786858");
    const stone = () => tiles[Math.floor(rand() * tiles.length)], band = () => brass;
    for (let i = 0; i < 12; i++) {
      const r = innerRadius + i;
      course(geo, i === 11 ? radius : r + 1, 0, r, 0, 144, i === 0 || i === 6 || i === 11 ? band : stone, 0.09);
    }
    course(geo, innerRadius, 0, innerRadius, -0.72, 144, band, 0.09);
    course(geo, innerRadius, -0.72, radius, -0.72, 144, i => i % 2 ? dark : light, 0.09);
    course(geo, radius, -0.72, radius, 0, 144, band, 0.09);
    return geo;
  };
  // The walk stays bare above the drop. The lip, coloured stripe and studs all face into the hall
  // below the balcony floor. Inlays sit just above the solid voxel floor, clear of the shaft bevel.
  const hall = ({ innerRadius: r, floor, balconyFloor: top, hole }) => {
    const geo = BL.models.geometry(), rand = BL.math.mulberry32(1904);
    const [oak, wood, lip, gold, tone, ray, bronze, umber] = inks("#765133", "#7e583b", "#dca65c", "#ecad4e",
      hole ? "#267979" : "#a6452a", "#966339", "#a77b4d", "#916a42");
    const tiles = inks("#493932", "#514037", "#483830", "#4d3b32", "#54433a");
    const edge = (a, b, depth, color, glow) => course(geo, r - depth, top - a, r - depth, top - b, 360, color, glow);
    course(geo, r + 0.25, top + 0.009, r - 0.18, top + 0.009, 360, () => lip, 0.3);
    edge(-0.009, 1.24, 0.18, i => i % 3 ? oak : wood, 0.16);
    edge(0.035, 0.17, 0.2, () => lip, 0.3);
    edge(1.075, 1.21, 0.2, () => lip, 0.3);
    edge(0.46, 0.91, 0.195, () => tone, 0.22);
    course(geo, r - 0.18, top - 1.24, r + 0.25, top - 1.24, 360, () => oak, 0.16);
    const arc = (a, b, ri, ro, y, h, color, emissive) => {
      const n = geo.verts.length / 3;
      for (const t of [a, b]) geo.verts.push(ro * Math.cos(t), y, ro * Math.sin(t), ri * Math.cos(t), y - h, ri * Math.sin(t));
      BL.models.face(geo, [n, n + 1, n + 3, n + 2], color, { emissive });
    };
    for (let i = 0; i < 72; i++) {
      const a = i * Math.PI / 36;
      arc(a, a + 0.16 / r, r - 0.21, r - 0.21, top - 0.6, 0.16, gold, 0.75);
    }
    const start = hole ? hole.mouthRadius : 1.5;
    for (let d = start; d < r; d++) {
      course(geo, Math.min(r, d + 1), floor + 0.006, d, floor + 0.006, 120, () => tiles[Math.floor(rand() * tiles.length)], 0.075);
    }
    for (let i = 0; i < 40; i++) {
      const a = i * Math.PI / 20;
      arc(a, a + 0.014, 4.55, r - 0.2, floor + 0.014, 0, ray, 0.14);
    }
    for (const d of [5.05, r - 0.65]) course(geo, d + 0.15, floor + 0.022, d, floor + 0.022, 200, () => tone, 0.38);
    if (hole) {
      const rim = i => i % 4 ? bronze : umber;
      course(geo, hole.mouthRadius + 0.12, floor + 0.025, hole.mouthRadius - 0.18, floor + 0.025, 120, rim, 0.23);
      course(geo, hole.mouthRadius - 0.18, floor + 0.025, hole.radius, floor - hole.rimDepth + 0.17, 120, rim, 0.23);
      course(geo, hole.mouthRadius + 0.12, floor + 0.031, hole.mouthRadius, floor + 0.031, 120, () => gold, 0.78);
    }
    geo.castShadow = false;
    return geo;
  };

  // Lay the preview's five courses and two guide strips across the actual curved route. Use the
  // playable support mesh for the height at each joint, including the tighter inside bends.
  const passage = (island, ramp) => {
    const geo = BL.models.geometry(), route = ramp.samples, w = ramp.width;
    const tiles = inks("#907564", "#836755", "#96775c", "#8e6d52", "#88725c");
    const tint = BL.math.hexToRgb(ramp.basement ? "#35daca" : "#ecad4e");
    const offsets = [-0.45, -0.3, -0.1, 0.1, 0.3, 0.45, -0.435, -0.416, 0.416, 0.435];
    const stride = offsets.length;
    for (let i = 0; i < route.length; i++) {
      const p = route[i], a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, unit = w / Math.hypot(dx, dz);
      for (let k = 0; k < stride; k++) {
        const d = offsets[k] * unit, x = p.x - d * dz, z = p.z + d * dx;
        const y = island.supportAt(x, z, p.y, 0.3);
        geo.verts.push(x, (Math.abs(y - p.y) < 0.2 ? y : p.y) + (k < 6 ? 0.012 : 0.026), z);
      }
      if (!i) continue;
      for (const k of [0, 1, 2, 3, 4, 6, 8]) {
        const j = (i - 1) * stride + k, tile = tiles[(k * 3 + Math.floor(p.s * 1.25)) % 5];
        BL.models.face(geo, [j, j + 1, j + 1 + stride, j + stride], k < 5 ? tile : tint, { emissive: k < 5 ? 0.08 : 0.65 });
      }
    }
    geo.castShadow = false;
    return geo;
  };
  const windowFrame = (opening) => {
    const parts = [], half = opening.width / 2, height = opening.height;
    const bar = (x, y, z, endX, endY, size, color, light = 0) => parts.push(BL.models.beam(x, y, z, endX, endY, z, size, color, light));
    for (const side of [-1, 1]) {
      const x = side * (half + 0.06);
      bar(x, -0.16, 0, x, height + 0.19, 0.21, "#583521");
      for (const y of [0.08, height - 0.07]) bar(x, y - 0.08, 0.03, x, y + 0.08, 0.26, "#a86d35", 0.15);
    }
    for (const y of [-0.075, height + 0.08]) {
      bar(-half - 0.32, y, 0, half + 0.32, y, 0.22, "#704727");
      bar(-half - 0.26, y - 0.02, 0.128, half + 0.26, y - 0.02, 0.055, opening.basement ? "#40cdbb" : "#efaf52", 0.72);
    }
    return merge(...parts);
  };
  const room = cached(() => {
    const { bevelBox, turnedY, moved } = BL.models;
    const parts = [];
    for (const log of benches) {
      const add = piece => parts.push(moved(turnedY(piece, log.yaw), log.x, 0, log.z));
      for (const x of [-0.8, 0.8]) {
        add(bevelBox({ w: 0.45, h: 0.38, d: 0.58, bevel: 0.045, color: STONE[1], offset: { x, y: 0.19 } }));
      }
      // Bark under the split face, with a lighter heartwood stripe along the grain.
      add(bevelBox({ w: 2.15, h: 0.16, d: 0.52, bevel: 0.045, color: "#5c3826", offset: { y: seatHeight - 0.12 } }));
      for (const [z, d, color] of [[-0.18, 0.11, "#af7543"], [-0.085, 0.08, "#c38c55"], [0.095, 0.28, "#af7543"]]) {
        add(box({ w: 2.15, h: 0.04, d, color, offset: { y: seatHeight - 0.02, z } }));
      }
    }
    return merge(...parts);
  });
  // Cold Storj's dry surround (scene-keep-halls.js), without loading the deferred
  // halls. The same bevelled mesh supplies the collision shell, including the coping.
  const hearth = cached(() => {
    const { bevelBox, turnedY, moved } = BL.models;
    const parts = [], stone = ["#17181b", "#1d1e22", "#121316"];
    const r = 1.5, rim = 0.6, count = 16, ch = (0.45 - 0.12) / 2;
    const width = 2 * (r + rim) * Math.sin(Math.PI / count) - 0.02;
    for (let row = 0; row < 3; row++) for (let i = 0; i < count; i++) {
      const angle = (i + (row === 1 ? 0.5 : 0)) * Math.PI * 2 / count;
      const block = row < 2
        ? bevelBox({ w: width, h: ch + 0.01, d: rim, color: stone[(i + row) % stone.length], bevel: 0.06 })
        : bevelBox({ w: width + 0.04, h: 0.12, d: rim + 0.12, color: "#2c2d32", bevel: 0.04 });
      parts.push(turnedY(moved(block, 0, row < 2 ? (row + 0.5) * ch : 2 * ch + 0.06, r + rim / 2), angle));
    }
    parts.push(BL.models.lathe({ profile: [[r, 0], [r, 0.23], [0, 0.23]], segments: 32, color: "#45170d", emissive: 0.12 }));
    const surround = merge(...parts), rand = BL.math.mulberry32(1904);
    const coals = ["#ff6924", "#431912", "#bb3311", "#ffab31"];
    for (let i = 0; i < 170; i++) {
      const a = i * 2.4, radius = Math.sqrt(rand()) * 1.37;
      parts.push(turnedY(box({ w: 0.115 + rand() * 0.14, h: 0.06 + rand() * 0.1, d: 0.12 + rand() * 0.14,
        offset: { x: radius, y: 0.26 }, color: coals[i % 4], emissive: i % 4 === 1 ? 0.1 : 0.81 }), a));
    }
    const point = (r, a, y) => [r * Math.sin(a), y, -r * Math.cos(a)];
    for (let k = 0; k < 9; k++) {
      const a = k * Math.PI * 2 / 9;
      parts.push(BL.models.beam(...point(1.29, a, 0.43), ...point(0.33, a + 2.25, 0.89 + rand() * 0.18), 0.26, k % 2 ? "#452116" : "#251d19"));
      parts.push(BL.models.beam(...point(1.24, a, 0.52), ...point(0.57, a + 0.11, 0.75), 0.05, "#eb4515", 0.8));
    }
    const geo = merge(...parts);
    geo.collisionGeometry = surround;
    return geo;
  });
  // Rough cairns sit outside the clear entrance at x = +/-2.3; the slope begins between them.
  const entranceRamp = cached(() => {
    const parts = [];
    for (const x of [-2.3, 2.3]) {
      parts.push(box({ w: 0.45, h: 0.3, d: 0.46, color: STONE[1], offset: { x, y: 0.15, z: 0.1 } }), box({ w: 0.34, h: 0.24, d: 0.3, color: STONE[0], offset: { x: x + 0.03, y: 0.42, z: 0.09 } }), box({ w: 0.24, h: 0.025, d: 0.22, color: MOSS[0], offset: { x: x + 0.02, y: 0.553, z: 0.09 } }));
    }
    const geo = merge(...parts);
    geo.headquartersRamp = true;
    return geo;
  });
  const buildRoomEntrance = (i, lightLintel, openTop = false) => {
    const rand = BL.math.mulberry32(827 + i * 311), parts = [];
    for (const side of [-1, 1]) for (let row = 0; row < 8; row++) {
      const x = side * (2.25 + (row + i) % 3 * 0.07), y = 0.25 + row * 0.5, depth = 0.52 + rand() * 0.18;
      parts.push(box({ w: 0.64, h: 0.5, d: depth, color: STONE[(row + i + (side > 0 ? 1 : 0)) % STONE.length], offset: { x, y, z: -0.06 } }));
      if ((row + i + (side > 0 ? 2 : 0)) % 4 === 0) {
        parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(row + i) % MOSS.length], offset: { x: x + side * 0.08, y: y + 0.12, z: depth * 0.5 - 0.045 } }));
      }
    }
    for (let col = 0; !openTop && col < 8; col++) {
      const x = -2.1 + col * 0.6, y = 3.96 + (col + i) % 3 * 0.04, depth = 0.58 + rand() * 0.15;
      const lintel = box({ w: 0.62, h: 0.52, d: depth, color: lightLintel ? STONE[2] : STONE[(col + i) % STONE.length], offset: { x, y, z: -0.06 } });
      for (const face of lintel.faces) face.headquartersEntranceLintel = true;
      parts.push(lintel);
      if ((col + i * 3) % 5 < 2) {
        parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(col + i) % MOSS.length], offset: { x, y: y + 0.12, z: depth * 0.5 - 0.045 } }));
        if ((col + i) % 2) parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(col + i + 1) % MOSS.length], offset: { x: x + 0.24, y: y - 0.12, z: depth * 0.5 - 0.045 } }));
      }
    }
    const geometry = merge(...parts);
    geometry.collisionBoxes = new Float64Array(parts.length * 6);
    for (let j = 0; j < parts.length; j++) {
      const bounds = BL.scene.boundsOf(parts[j]);
      geometry.collisionBoxes.set(bounds.min, j * 6);
      geometry.collisionBoxes.set(bounds.max, j * 6 + 3);
    }
    return geometry;
  };
  const roomEntrance = variants((i) => buildRoomEntrance(i, false));
  // The basement ramps are read from above. Side jambs frame their entrances,
  // but a lintel would cover the B1 floor mark and recreate a roof across the
  // opening that the terrain cutaway has already exposed.
  const rampEntrance = variants((i) => buildRoomEntrance(i, true, true));
  // The bunk every bedroom but the dressed one stands its bed in: rough timber round the floor mattress, a slatted deck
  // carrying a second mattress at `upper` (the room's same LifeHash geometry, so both bunks are one draw), head and foot
  // boards, a guard rail along the open side and a ladder at its foot. In the mattress's frame (the pillow toward -z,
  // the room's open side +x); it neither collides nor casts: each mattress keeps its own boxes, so the top bunk is a
  // ceiling over the lower sleeper and a floor for whoever climbs up.
  // `weaponsX`: where the top sleeper's club, rifle and jetpack stand on the floor against the head wall, just past the
  // bunk's open-side post, clear of the lower sleeper's under the bunk.
  const BUNK = { upper: 1.5, post: 0.11, top: 2.32, weaponsX: [0.98, 1.2, 1.56] };
  const bunkFrame = cached(() => {
    const W = MATTRESS.width / 2 + 0.06, D = MATTRESS.depth / 2 + 0.06, U = BUNK.upper, P = BUNK.post;
    const POST = "#5a3d24", RAIL = "#7a5534", SLAT = "#8f6538", RUNG = "#6b4a2c";
    const parts = [];
    for (const x of [-W, W]) for (const z of [-D, D]) parts.push(box({ w: P, h: BUNK.top, d: P, color: POST, offset: { x, y: BUNK.top / 2, z } }));
    // The deck: side and end rails under the top mattress, and slats across between them.
    for (const x of [-W, W]) parts.push(box({ w: 0.07, h: 0.14, d: D * 2, color: RAIL, offset: { x, y: U - 0.07, z: 0 } }));
    for (const z of [-D, D]) parts.push(box({ w: W * 2, h: 0.14, d: 0.07, color: RAIL, offset: { y: U - 0.07, z } }));
    for (let i = 0; i < 7; i++) parts.push(box({ w: W * 2 - 0.08, h: 0.04, d: 0.16, color: SLAT, offset: { y: U - 0.02, z: -D + 0.2 + i * (D * 2 - 0.4) / 6 } }));
    // Head and foot boards for each bunk, low enough to leave the pillow clear.
    for (const z of [-D, D]) for (const y of [0.42, U + 0.5]) parts.push(box({ w: W * 2, h: 0.18, d: 0.05, color: RAIL, offset: { y, z } }));
    // The top bunk's guard rails: full length along the wall, and from the head to the ladder on the open side.
    parts.push(box({ w: 0.06, h: 0.1, d: D * 2, color: RAIL, offset: { x: -W, y: U + 0.42, z: 0 } }));
    const ladderZ = D - 0.42, guard = ladderZ - 0.24 + D;
    parts.push(box({ w: 0.06, h: 0.1, d: guard, color: RAIL, offset: { x: W, y: U + 0.42, z: -D + guard / 2 } }));
    parts.push(box({ w: 0.06, h: 0.42, d: 0.07, color: POST, offset: { x: W, y: U + 0.21, z: -D + guard } }));
    // The ladder stands against the open side at the foot, its stiles clear of the mattress and rising past the deck.
    const ladderX = W + 0.08, ladderTop = U + 0.6;
    for (const dz of [-0.2, 0.2]) parts.push(box({ w: 0.06, h: ladderTop, d: 0.06, color: POST, offset: { x: ladderX, y: ladderTop / 2, z: ladderZ + dz } }));
    for (let i = 1; i <= 5; i++) parts.push(box({ w: 0.05, h: 0.05, d: 0.4, color: RUNG, offset: { x: ladderX, y: i * U / 5 - 0.05, z: ladderZ } }));
    const geo = merge(...parts);
    geo.castShadow = false;
    geo.bunk = { ...BUNK, ladder: { x: ladderX, z: ladderZ } };
    return geo;
  });
  BL.headquartersModels = { hall, passage, windowFrame, disc, room, hearth, benches, seatHeight, entranceRamp, roomEntrance, rampEntrance, mattress, mattressSteps, mattressPlaceholder, roomSign, rampMarkerLabel, rampMarkerArrow, bunkFrame, BUNK, MATTRESS, ROOM_RADIUS };
})();
