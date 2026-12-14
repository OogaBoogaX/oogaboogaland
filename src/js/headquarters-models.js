// Cached geometry for the underground HQ and its basement: `room`, `entranceRamp`, `roomEntrance`,
// `rampEntrance`, `mattress` (blanket plus a pillow carrying the same LifeHash a quarter turn round),
// `roomSign` (the first eight hex of that hash), `MATTRESS` and `ROOM_RADIUS`. Eleven HQ and eight basement
// slots reuse their geometry across visits.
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
  const ROOM_RADIUS = 14;
  const MATTRESS = { width: 1.45, depth: 2.45, height: 0.345, wallInset: 0.65, surface: 0.245, pillowTop: 0.345, pillowZ: -0.82 };
  // 19 room slots: eleven HQ plus eight basement.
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
  const mattressSteps = function* (room, slice = null) {
    const roomKey = [room.x, room.floor, room.z].map((n) => Number(n.toFixed(6))).join(",");
    const slot = room.index + (room.basement ? 11 : 0), cached = mattressCache.get(slot);
    if (cached && cached.mattress.roomKey === roomKey) return cached;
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
    mattressCache.set(slot, geo);
    return geo;
  };
  const finishSteps = (steps) => { let next; do { next = steps.next(); } while (!next.done); return next.value; };
  const fabric = (...args) => finishSteps(fabricSteps(...args));
  const mattress = (room) => finishSteps(mattressSteps(room));
  // A plain sheet and pillow have exactly the finished bed's support and silhouette. Only the LifeHash ink waits.
  const mattressPlaceholder = (room) => {
    const roomKey = [room.x, room.floor, room.z].map(n => Number(n.toFixed(6))).join(",");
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
    const roomKey = [room.x, room.floor, room.z].map(n => Number(n.toFixed(6))).join(",");
    const bedding = lightweight ? { roomKey, sheet: { pattern: { hash: BL.lifehash.hash(`room:${roomKey}:sheet`) } } } : mattress(room).mattress, slot = room.index + (room.basement ? 11 : 0), cached = roomSignCache.get(slot);
    if (cached && cached.roomLifehashSign.roomKey === bedding.roomKey) return cached;
    const hash = bedding.sheet.pattern.hash, text = hash.slice(0, 8).toUpperCase(), width = 2.12, height = 0.72, cell = 0.055, pixel = 0.047;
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
    geo.roomLifehashSign = { roomKey: bedding.roomKey, hash, lines: [text], width: width * size, height: height * size,
      board: new Float64Array([-width * size / 2, (-height / 2 - 0.63) * size, 0.04 * size, width * size / 2, (height / 2 - 0.63) * size, 0.1455 * size]) };
    roomSignCache.set(slot, geo);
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
  const room = cached(() => {
    const parts = [box({ w: 1.3, h: 0.04, d: 1.3, color: "#39352d", offset: { y: 0.025 } })];
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5;
      parts.push(box({ w: 0.48, h: 0.22 + i % 3 * 0.045, d: 0.44, color: STONE[i % STONE.length], offset: { x: Math.sin(angle) * 0.95, y: 0.11, z: Math.cos(angle) * 0.95 } }));
    }
    for (const x of [-2.6, 2.6]) {
      parts.push(box({ w: 0.52, h: 0.2, d: 2.15, color: "#735338", offset: { x, y: 0.48 } }));
      for (const z of [-0.8, 0.8]) parts.push(box({ w: 0.58, h: 0.38, d: 0.45, color: STONE[1], offset: { x, y: 0.19, z } }));
    }
    parts.push(box({ w: 0.85, h: 0.17, d: 0.18, color: "#51402d", offset: { y: 0.1, z: -0.15 } }), box({ w: 0.18, h: 0.14, d: 0.92, color: "#63472f", offset: { x: 0.15, y: 0.23 } }));
    return merge(...parts);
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
  BL.headquartersModels = { room, entranceRamp, roomEntrance, rampEntrance, mattress, mattressSteps, mattressPlaceholder, roomSign, rampMarkerLabel, rampMarkerArrow, bunkFrame, BUNK, MATTRESS, ROOM_RADIUS };
})();
