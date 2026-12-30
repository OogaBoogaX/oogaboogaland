// Geometry for the underground HQ and its basement. Hall and passage finishes follow the terrain profile.
// Cached pieces include `room`, `loungeChair`, `roomEntrance`,
// `rampEntrance`, `mattress` (blanket plus a pillow carrying the same LifeHash a quarter turn round),
// `roomSign` (the owner’s handle or the first eight hex of that hash), `MATTRESS` and `ROOM_RADIUS`. Signs and beds reuse geometry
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
    // Printing the fabric changes no surface. Keep the same sight and
    // camera triangles through every detail change.
    geo.outline = plainMattress();
    geo.mattress = { roomKey, width: MATTRESS.width, depth: MATTRESS.depth, height: MATTRESS.height, sheet, pillow };
    mattressCache.set(roomKey, geo);
    return geo;
  };
  const finishSteps = (steps) => { let next; do { next = steps.next(); } while (!next.done); return next.value; };
  const fabric = (...args) => finishSteps(fabricSteps(...args));
  const mattress = (room) => finishSteps(mattressSteps(room));
  // A plain sheet and pillow have exactly the finished bed's support and silhouette. Only the LifeHash ink waits.
  // The unprinted mesh instances across all rooms. Keep the room's identity
  // on its bed records so a shared mesh never carries a neighbour's hash.
  const plainMattress = cached(() => {
    const pattern = { width: 1, height: 1, colors: new Uint8Array([198, 185, 151]) };
    const base = box({ w: MATTRESS.width - 0.02, h: 0.035, d: MATTRESS.depth - 0.02, color: "#c6b997", offset: { y: 0.0175 } });
    base.faces.splice(4, 1);
    return merge(base, fabric(pattern, MATTRESS.width, MATTRESS.depth, MATTRESS.surface, 0.035, 0, "sheet"),
      fabric(pattern, 0.9, 0.5, MATTRESS.pillowTop, MATTRESS.surface, MATTRESS.pillowZ, "pillow"));
  });
  const mattressPlaceholder = (room, hash) => {
    const roomKey = keyOf(room), seed = `room:${roomKey}:sheet`;
    const pattern = { width: 1, height: 1, colors: new Uint8Array([198, 185, 151]), hash };
    return { roomKey, width: MATTRESS.width, depth: MATTRESS.depth, height: MATTRESS.height,
      sheet: { seed, pattern }, pillow: { seed, pattern } };
  };
  // Share the bedding print and the Ooga's full 32 x 32 cut on both faces.
  // The two grids straddle the wood. One child follows the board's hinge.
  const roomStone = (sign, pattern, mount = sign.geometry.roomLifehashSign.stone) => {
    const { x, y, z, radius, halfDepth, relief } = mount;
    const geometry = BL.oogaSculpt.cutStone(pattern, false, { base: 0, slope: 0, through: halfDepth / relief });
    const v = geometry.verts;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < v.length; i += 3) { low = Math.min(low, v[i]); high = Math.max(high, v[i]); }
    const scale = 2 * radius / (high - low);
    for (let i = 0; i < v.length; i += 3) {
      v[i] *= scale;
      v[i + 1] = (v[i + 1] - (high + low) / 2) * scale;
      v[i + 2] *= relief;
    }
    // Let reflections move across the bevel even underground, away from
    // direct sunlight. The pattern supplies every cell's actual colour.
    geometry.glassFaces = geometry.faces.length;
    geometry.glassGrazing = 0.9;
    geometry.tintedMetal = 0.56;
    if (BL.compactGeometry?.enabled) BL.compactGeometry.pack(geometry, { immutable: true, renderOnly: true });
    const stone = BL.scene.createNode({ position: { x, y, z }, geometry, sightHidden: true });
    BL.scene.addChild(sign, stone);
    return stone;
  };
  const roomSign = (room, lightweight = false, owner = "", live = false, timer = false) => {
    const roomKey = keyOf(room), key = roomKey + ":" + owner, cached = !live && roomSignCache.get(key);
    if (cached) return cached;
    const hash = lightweight ? BL.lifehash.hash(`room:${roomKey}:sheet`) : mattress(room).mattress.sheet.pattern.hash;
    const text = owner || hash.slice(0, 8).toUpperCase(), height = 0.72, size = 0.56;
    // Measure the carved strokes themselves. Narrow letters, wide M/W and descenders
    // all change the ink bounds. Leave the same amount of wood on all four sides.
    const strokes = [];
    let cursor = 0, left = Infinity, right = 0, top = Infinity, bottom = 0;
    for (const ch of text) {
      if (ch === " ") { cursor += 3; continue; }
      const glyph = BL.hubModels.SIGN_GLYPHS[ch];
      for (let row = 0; row < glyph.length; row++) for (let col = 0; col < glyph[row].length;) {
        if (glyph[row][col] !== "1") { col++; continue; }
        const start = col++;
        while (glyph[row][col] === "1") col++;
        strokes.push(cursor + start, cursor + col, row);
        left = Math.min(left, cursor + start);
        right = Math.max(right, cursor + col);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row + 1);
      }
      cursor += glyph[0].length + 1;
    }
    // Fit even the longest handle between the jambs without truncating it.
    // Reserve five fixed-width glyphs beside the name. Only the digits change.
    if (timer) { right = cursor + 3 + 19; top = 0; bottom = Math.max(bottom, 5); }
    if (!owner) left -= 9.5;
    const extra = right - left - (bottom - top);
    const cell = Math.min(0.055, (room.corridorWidth / size - height) / Math.max(1, extra));
    // Keep username strokes continuous when each row is only a pixel tall across the hall.
    const width = height + extra * cell, inset = owner ? 0 : cell * (0.004 / 0.055);
    const cord = width * 0.34, nail = width / 2 - 0.06;
    // A solid back seats the fixed plaque against the uneven stone and clears the moss.
    const hardware = owner
      ? [box({ w: width - 0.08, h: height - 0.08, d: 0.22, color: "#4a3319", offset: { z: -0.15 } })]
      : [-cord, cord].map((x) => box({ w: 0.035, h: 0.30, d: 0.035, color: "#63472f", offset: { x, y: 0.48, z: -0.08 } }));
    const geo = merge(
      box({ w: width, h: height, d: 0.08, color: "#4a3319" }),
      box({ w: width - 0.08, h: 0.345, d: 0.025, color: "#8f6538", offset: { y: 0.1775, z: 0.04 } }),
      box({ w: width - 0.08, h: 0.345, d: 0.025, color: "#9c7040", offset: { y: -0.1775, z: 0.04 } }),
      ...hardware,
      ...[-nail, nail].flatMap((x) => [-0.27, 0.27].map((y) => box({ w: 0.035, h: 0.035, d: 0.015, color: "#3a2a18", offset: { x, y, z: 0.058 } })))
    );
    for (let i = 0; i < strokes.length; i += 3) {
      const x0 = (strokes[i] - (left + right) / 2) * cell + inset;
      const x1 = (strokes[i + 1] - (left + right) / 2) * cell - inset;
      const y1 = ((top + bottom) / 2 - strokes[i + 2]) * cell - inset, y0 = y1 - cell + 2 * inset;
      const at = geo.verts.length / 3;
      geo.verts.push(x0, y0, 0.054, x1, y0, 0.054, x1, y1, 0.054, x0, y1, 0.054);
      geo.faces.push({ i: [at, at + 1, at + 2, at + 3], color: [211, 193, 155], emissive: owner ? 0.7 : 0.2, roomSignInk: true });
    }
    // Only a hanging sign pivots about the tops of its cords.
    const pivot = owner ? 0 : 0.63;
    for (let i = 0; i < geo.verts.length; i += 3) {
      geo.verts[i] *= size;
      geo.verts[i + 1] = (geo.verts[i + 1] - pivot) * size;
      geo.verts[i + 2] = (geo.verts[i + 2] + 0.08) * size;
    }
    geo.roomLifehashSign = { roomKey, hash, owner, lines: [text], width: width * size, height: height * size,
      board: new Float64Array([-width * size / 2, (-height / 2 - pivot) * size, 0.04 * size, width * size / 2, (height / 2 - pivot) * size, 0.1455 * size]) };
    if (!owner) {
      const radius = 1.2 * (2.5 * cell - inset) * size;
      const back = (0.08 - 0.04) * size, front = (0.08 + 0.04 + 0.025 / 2) * size;
      const z = (front + back) / 2, wood = front - back;
      // Reduce the entire stone's depth by a fifth. Scale each bevel and
      // its buried rim about the plank face so the visible outline stays put.
      const rim = 0.0015, exposed = (0.43 + 0.27) * radius - 2 * rim;
      const flatten = (0.8 * (wood + exposed) - wood) / exposed;
      const halfDepth = wood / 2 - rim * flatten, relief = radius * flatten;
      geo.roomLifehashSign.stone = { x: (left + 3.75 - (left + right) / 2) * cell * size, y: -pivot * size, z, radius, halfDepth, relief };
      geo.roomLifehashSign.board[2] = z - halfDepth - 0.43 * relief;
      geo.roomLifehashSign.board[5] = z + halfDepth + 0.27 * relief;
    }
    if (timer) geo.roomLifehashSign.timer = { cell: cell * size, x: ((right - left) / 2 - 19) * cell * size, z: 0.134 * size };
    // Live owners change without leaving the scene. Keep only the static plaques in the cache.
    if (!live) roomSignCache.set(key, geo);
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
  // Local +z faces the centre. The geometry and sitting positions share this frame.
  const seatRing = (length, radius, offset) => Array.from({ length }, (_, i) => {
    const angle = (i + offset) * 2 * Math.PI / length, sx = Math.sin(angle), cz = Math.cos(angle);
    return { x: radius * sx, z: -radius * cz, sx, cz, yaw: -angle };
  });
  // Half a step keeps the four cardinal approaches to the Disc open.
  const benches = seatRing(6, 4.2, 0), wear = BL.math.mulberry32(389);
  const discHollows = seatRing(24, 13, 0.5).map(spot => ({
    ...spot, depth: 0.095 + 0.035 * wear(), width: 0.68 + 0.1 * wear()
  }));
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
  // Bake weathering once, in the same plane as the walking surface. Pores
  // have a pale broken lip, and damp streaks collect moss near both rims.
  const raiSurface = (radius, innerRadius) => {
    const size = 512, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d"), pixels = ctx.createImageData(size, size);
    const rand = BL.math.mulberry32(1566), noise = BL.terrain.valueNoise(rand);
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
      const r = Math.hypot(x - size / 2, y - size / 2) * (2 * radius / size);
      const rim = Math.max(0, 1 - Math.min(radius - r, r - innerRadius) / 4);
      const vein = noise(x / 67, y / 59), fleck = noise(x / 9, y / 12), grit = rand();
      const moss = BL.math.clamp((noise(x / 45 + 16, y / 38) + 0.22 * rim + 0.25 * fleck + grit * 0.16 - 0.91) * 8, 0, 1);
      const c = 138 + (vein - 0.5) * 180 + (fleck - 0.5) * 89 + (grit - 0.5) * 65 - rim * 46;
      pixels.data[i] = c * (1 - 0.5 * moss);
      pixels.data[i + 1] = (c - 4) * (1 - 0.35 * moss);
      pixels.data[i + 2] = (c - 15) * (1 - 0.73 * moss);
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size, y = rand() * size, w = 1 + 3 * rand() ** 5, h = w * (0.6 + rand());
      ctx.fillStyle = "#f8edc95c"; ctx.fillRect(x, y + 1, w, h);
      ctx.fillStyle = "#211d18a8"; ctx.fillRect(x, y, w, h);
    }
    for (let i = 0; i < 17; i++) {
      const a = rand() * Math.PI * 2, start = i % 3 ? size / 2 : size * innerRadius / (2 * radius);
      const length = 35 + rand() * 76;
      let x = size / 2 + start * Math.sin(a), y = size / 2 + start * Math.cos(a);
      for (let j = 0; j < length; j += 3) {
        const dir = a + (rand() - 0.5) * 2.2, step = i % 3 ? -3 : 3;
        ctx.beginPath(); ctx.moveTo(x, y);
        x += step * Math.sin(dir); y += step * Math.cos(dir);
        ctx.lineTo(x, y); ctx.lineWidth = 2.7 * (1 - j / length);
        ctx.strokeStyle = "#211e19bd"; ctx.stroke();
      }
    }
    return { canvas, version: 1, rect: [-radius, -radius, 2 * radius, 2 * radius], smooth: true };
  };
  // Smooth the moss and pits only on the upper face. The shallower,
  // longer slope toward the centre is where feet slide out of each hollow.
  const reach = forward => forward > 0 ? 0.74 : 0.51;
  // A little unworn stone behind the sitter and under each arm. Leave
  // the front open and fade back into the slab inside the existing rim.
  const hollowLip = forward => {
    const back = BL.math.clamp((-forward - 0.5) / 0.45, 0, 1);
    const side = BL.math.clamp((0.58 - Math.abs(forward)) / 0.28, 0, 1);
    return 0.065 * back + 0.035 * side;
  };
  const polishHollows = (canvas, radius) => {
    const ctx = canvas.getContext("2d"), size = canvas.width, scale = size / (2 * radius);
    const pixels = ctx.getImageData(0, 0, size, size), data = pixels.data;
    for (const seat of discHollows) {
      const cx = (radius + seat.x) * scale, cy = (radius + seat.z) * scale;
      for (let y = Math.floor(cy - scale); y < cy + scale; y++) for (let x = Math.floor(cx - scale); x < cx + scale; x++) {
        const dx = (x + 0.5 - cx) / scale, dz = (y + 0.5 - cy) / scale;
        const u = (dx * seat.cz + dz * seat.sx) / seat.width, forward = dz * seat.cz - dx * seat.sx;
        const v = forward / reach(forward), d = Math.hypot(u, v);
        if (d >= 1) continue;
        const lip = d > 0.45 ? hollowLip(v / d) : 0;
        const crest = Math.max(0, 1 - Math.abs(d - 0.81) / 0.18);
        const slope = Math.max(0, 1 - Math.abs(d - 0.7) * 4);
        const tone = 145 + slope * (v * 99 - u * 35 - 24) + lip * (1100 * crest - 390 * slope);
        const mix = Math.min(0.8, (1 - d) * 3.5);
        const i = (y * size + x) * 4;
        data[i] += mix * (tone - data[i]);
        data[i + 1] += mix * (tone - 5 - data[i + 1]);
        data[i + 2] += mix * (tone - 17 - data[i + 2]);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  };
  // Replace one strip of the slab with shallow bowls. Their outer edges
  // reuse the slab vertices, so each hollow is part of the walkable mesh.
  const hollowStrip = (top, count, stride, white, finish) => {
    const n = discHollows.length;
    for (let i = 0; i < n; i++) {
      // The slab starts at +X and the seats at -Z.
      const seat = discHollows[(i + n / 4) % n];
      const first = Math.round(i * count / n), last = Math.round((i + 1) * count / n);
      let border = [];
      for (let j = first; j <= last; j++) border.push(j % count * stride + 3);
      for (let j = last; j >= first; j--) border.push(j % count * stride + 2);
      const m = border.length;
      for (const [size, drop, lift] of [[1, 0, 0], [0.81, 0.3, 1], [0.64, 0.73, 0.4], [0.45, 1, 0]]) {
        const ring = [];
        for (let k = 0; k < m; k++) {
          const a = Math.PI - (k + 0.5) * 2 * Math.PI / m, forward = Math.sin(a);
          const dx = seat.width * size * Math.cos(a), dz = reach(forward) * size * forward;
          const lip = hollowLip(forward);
          const y = lift * lip - drop * seat.depth * (1 - lift * Math.min(1, lip / 0.035));
          ring.push(top.verts.length / 3);
          top.verts.push(seat.x + seat.cz * dx - seat.sx * dz, -(seat.z + seat.sx * dx + seat.cz * dz), y);
        }
        for (let k = 0; k < m; k++) {
          const next = (k + 1) % m;
          BL.models.face(top, [border[k], border[next], ring[next], ring[k]], white, finish);
        }
        border = ring;
      }
      for (let k = 1; k < m - 1; k++) BL.models.face(top, [border[0], border[k], border[k + 1]], white, finish);
    }
  };
  // Shallow undulations taper away under the seats and their walk-up spots.
  // Each ring uses the same height for the visible mesh and solid queries.
  const relief = (x, z, r) => {
    const free = BL.math.clamp((Math.abs(r - 12.65) - 0.95) / 1.1, 0, 1);
    return free * (0.058 * Math.sin(x * 0.84 + z * 0.6) + 0.034 * Math.cos(z * 1.39 - x * 0.67)
      + 0.018 * Math.sin(x * 1.91 + Math.cos(z * 2.26)));
  };
  // The image material projects in local XY. Lay both faces of the stone
  // flat in that plane and split the steep walls by their dominant axis.
  const disc = ({ radius, innerRadius }) => {
    const rand = BL.math.mulberry32(1541), count = 112, rows = 12;
    const top = BL.models.geometry(), base = BL.models.geometry(), sides = [BL.models.geometry(), BL.models.geometry()];
    const surface = top.imageSurface = raiSurface(radius, innerRadius);
    const size = surface.canvas.width, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(surface.canvas, 0, 0);
    ctx.fillStyle = "#19171150";
    ctx.fillRect(0, 0, size, size);
    base.imageSurface = { ...surface, canvas, sharedAtlas: true };
    polishHollows(surface.canvas, radius);
    // Both pairs of walls sample the weathered slab at the same pixel density.
    for (const side of sides) side.imageSurface = { ...base.imageSurface, rect: [-radius, -radius * 0.63, 2 * radius, 2 * radius] };
    const profile = [], white = [255, 255, 255], finish = { emissive: 0.09 };
    const strip = (geo, row, stride) => {
      for (let i = 0; i < count; i++) {
        const n = i * stride + row, next = (i + 1) % count * stride + row;
        BL.models.face(geo, [n, n + 1, next + 1, next], white, finish);
      }
    };
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count, x = Math.cos(a), z = Math.sin(a);
      const rim = radius - 0.35 + 0.16 * Math.sin(3 * a) + 0.09 * Math.cos(7 * a) + 0.07 * Math.sin(13 * a) - 0.24 * rand();
      const worn = 0.3 + rand() * 0.36, bore = innerRadius + 0.32 + 0.21 * rand() + 0.1 * Math.cos(5 * a);
      const bottom = -2.35 + 0.16 * Math.sin(5 * a) + rand() * 0.12;
      const point = (r, y) => profile.push([r * x, y, r * z]);
      point(rim, -0.34 - 0.39 * rand());
      for (let j = 0; j <= rows; j++) {
        // Fix the two edges of the seating area even where the rim is chipped.
        const r = j <= 2 ? BL.math.lerp(rim - worn, 13.6, j / 2)
          : BL.math.lerp(11.7, bore, (j - 3) / (rows - 3));
        const y = relief(x * r, z * r, r);
        top.verts.push(x * r, -z * r, y);
        if (j === 0 || j === rows) point(r, y);
      }
      point(innerRadius + 0.08 * rand(), -0.45 - 0.23 * rand());
      point(innerRadius, -1.18);
      point(innerRadius + 0.12 * rand(), bottom + 0.53);
      point(bore, bottom);
      point(rim - 0.81, bottom);
      point(rim - 0.13, bottom + 0.42 + 0.3 * rand());
      for (const r of [bore, rim - 0.81]) base.verts.push(x * r, -z * r, bottom);
    }
    for (let j = 0; j < rows; j++) if (j !== 2) strip(top, j, rows + 1);
    hollowStrip(top, count, rows + 1, white, finish);
    strip(base, 0, 2);
    for (let i = 0; i < count; i++) {
      const angle = (i + 0.5) * 2 * Math.PI / count, turn = Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle));
      const side = sides[turn ? 1 : 0], a = i * 9, b = (i + 1) % count * 9;
      const n = side.verts.length / 3;
      for (const edge of [a, b]) for (let j = 0; j < 9; j++) {
        const [x, y, z] = profile[edge + j];
        if (turn) side.verts.push(-z, y, x);
        else side.verts.push(x, y, z);
      }
      for (let j = 0; j < 9; j++) {
        if (j === 1 || j === 6) continue;
        const p = n + j, q = n + (j + 1) % 9;
        BL.models.face(side, [p, q, q + 9, p + 9], white, finish);
      }
    }
    return { top, base, sides };
  };
  // Distances in metres. Every finish has the same 10 cm kerb and ribbon
  // followed by 30 cm of dark stone, whatever the width of the walk.
  const joints = (width, count = 3) => {
    const row = [0, 0.1, 0.2];
    for (let i = 0; i <= count; i++) row.push(0.5 + (width - 1) * i / count);
    row.push(width - 0.2, width - 0.1, width);
    return row;
  };
  const paving = inks("#94765c", "#8c7058", "#9a7e63", "#927459", "#8f755d", "#987c61", "#876e57");
  const [kerb, border, amber, teal, honey, mint] = inks("#48362d", "#624b3d", "#efa841", "#34cabc", "#ffdf84", "#8df6de");
  const pave = (geo, n, stride, deep, edge, row, col, radial = false) => {
    const guide = edge === 1, key = row % 5 === 0;
    let ink = paving[(row + col * 3 + Math.floor(row / 3)) % paving.length];
    if (guide) ink = deep ? (key ? mint : teal) : (key ? honey : amber);
    else if (edge === 0) ink = kerb;
    else if (edge === 2) ink = border;
    BL.models.face(geo, radial ? [n - stride - 1, n - 1, n, n - stride] : [n - stride - 1, n - stride, n, n - 1], ink, { emissive: guide ? 0.7 : 0.11 });
  };
  // The level tail of each ramp enters the SIDE of its landing. Terminate
  // the sweep here and share the whole cross-section with the landing.
  const landing = (deck, ramp, outer) => {
    const p = ramp.samples.find(p => p.s >= ramp.descentLength);
    const width = ramp.width * 0.9, center = Math.hypot(p.x, p.z);
    return { angle: deck.side > 0 ? deck.endAngle - 0.25 / outer : deck.startAngle + 0.25 / outer,
      radii: joints(width).map(d => center - width / 2 + d) };
  };
  // Both sides of the threshold sample the same slope, including the
  // small height differences between the outer corners of a voxel.
  const passageVertex = (geo, island, p, dx, dz, offset) => {
    const x = p.x - offset * dz, z = p.z + offset * dx;
    const y = island.supportAt(x, z, p.y, 0.3);
    geo.verts.push(x, (Math.abs(y - p.y) < 0.2 ? y : p.y) + 0.012, z);
  };
  // Build each opening and its stretch of the ring as one polar grid.
  // Edge distances count courses from the exposed perimeter. At a turn
  // the same three courses wrap the corner and leave the junction clear.
  const ringPath = (geo, island, level, upper) => {
    const { room, ramps, balconies, outlooks, basement } = level;
    const inner = level.innerRadius + 0.25, outer = room.radius - 0.2;
    const y = (upper ? level.balconyFloor : level.floor) + 0.012, deep = !!level.hole;
    const ring = joints(outer - inner).map(d => inner + d), lip = ring.length - 1;
    const spans = [];
    for (const bay of [...outlooks, ...balconies]) {
      if (bay.floor !== (upper ? level.balconyFloor : level.floor)) continue;
      const a = bay.startAngle + 0.25 / room.radius, b = bay.endAngle - 0.25 / room.radius;
      const end = bay.radius - (bay.openingRadius ? 0.5 : 0.4);
      const turn = bay.turn ? bay.turn + 0.25 : 0, throat = turn && bay.throat + 0.25 / room.radius;
      const side = bay.side || Math.sign(a), exit = bay.openingRadius && landing(bay, ramps[side > 0 ? 1 : 0], room.radius);
      const radii = ring.slice();
      const fill = r => {
        const from = radii[radii.length - 1], count = Math.ceil((r - from) / 0.95);
        for (let i = 1; i < count; i++) radii.push(from + (r - from) * i / count);
      };
      let start = -1, stop = -1;
      if (exit) {
        fill(exit.radii[0]);
        start = radii.length;
        radii.push(...exit.radii);
        stop = radii.length - 1;
      } else if (turn) {
        // The wing starts at the elbow and opens outwards. Put its
        // kerb, stripe and margin on that side of the shared corner.
        fill(turn);
        start = radii.length;
        radii.push(turn, turn + 0.1, turn + 0.2, turn + 0.5);
      }
      fill(end - 0.5);
      radii.push(end - 0.5, end - 0.2, end - 0.1, end);
      spans.push({ a: turn && side > 0 ? throat : a, b: turn && side < 0 ? -throat : b,
        radii, side: turn ? -side : side, start, stop });
      // Past the elbow the rest of the window runs alongside this bay.
      if (turn) spans.push({ a: side > 0 ? a : -throat, b: side > 0 ? throat : b,
        radii: radii.slice(start), wing: side });
    }
    if (!upper && basement) for (const ramp of basement.ramps) {
      // Keep every hall course circular. Only the last strip, beyond
      // the ring, reaches out to the straight ramp threshold.
      const half = Math.asin(ramp.width * 0.45 / outer);
      spans.push({ a: ramp.startAngle - half, b: ramp.startAngle + half, radii: ring, ramp });
    }
    spans.sort((a, b) => a.a - b.a);
    let row = 0;
    const sector = ({ a, b, radii, side, start, stop, wing, ramp }, plain) => {
      const count = Math.ceil((b - a) * outer / 0.9), stride = radii.length + (ramp ? 1 : 0), last = stride - 1;
      const cols = plain ? count : ramp ? 9 : count + 6;
      const across = ramp && joints(ramp.width * 0.9).map(d => d - ramp.width * 0.45);
      for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= last; j++) {
          const n = geo.verts.length / 3;
          if (ramp && j === last) {
            passageVertex(geo, island, ramp.samples[0], ramp.axis.x, ramp.axis.z, across[i]);
          } else {
            const radius = radii[j];
            let angle;
            if (plain) angle = i === cols ? b : a + (b - a) * i / cols;
            else if (ramp) {
              // Intersect the straight ramp edges with each circular course.
              // The sector boundaries share the neighbouring hall vertices.
              const r = j >= lip - 3 ? radius : outer;
              angle = !i ? a : i === cols ? b : ramp.startAngle + Math.asin(across[i] / r);
            } else {
              // Meet each circular course at the same perpendicular
              // distance from the side wall, all the way to the window.
              if (i < 3) angle = a + Math.asin(i * 0.1 / radius);
              else if (i > cols - 3) angle = b - Math.asin((cols - i) * 0.1 / radius);
              else {
                const inset = Math.asin(0.5 / radius);
                angle = a + inset + (b - a - 2 * inset) * (i - 3) / count;
              }
            }
            geo.verts.push(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);
          }
          if (!i || !j) continue;
          let left = i - 1, right = cols - i;
          if (wing) {
            if (wing > 0) right = 4;
            else left = 4;
          } else if (start >= 0) {
            const opening = Math.min(j - start - 1, stop < 0 ? 4 : stop - j);
            if (side > 0) right = Math.max(right, opening);
            else left = Math.max(left, opening);
          }
          const margin = Math.min(left, right);
          let edge = Math.min(j - 1, last - j);
          if (ramp && j > lip) edge = margin;
          else if (wing) edge = Math.min(edge, margin);
          else if (!plain) edge = j <= lip ? Math.min(j - 1, Math.max(lip - j, margin)) : Math.min(last - j, margin);
          // A tile split for a turning ribbon keeps a single stone colour.
          let col = j;
          if (!wing && j > lip - 3 && (j <= lip || ramp)) col = lip - 2;
          if (start >= 0 && j > start && j <= start + 3) col = start + 1;
          if (stop >= 0 && j > stop - 3 && j <= stop) col = stop;
          // Mitre the two turns into each basement ramp. The hall side
          // stays amber and the downhill side starts teal on the diagonal.
          if (ramp && margin === 1 && j === lip - 1) {
            const a = n - stride - 1, b = n - 1, d = n - stride;
            BL.models.face(geo, left === 1 ? [a, b, d] : [a, b, n], amber, { emissive: 0.7 });
            BL.models.face(geo, left === 1 ? [b, n, d] : [a, n, d], teal, { emissive: 0.7 });
          } else {
            pave(geo, n, stride, deep || (ramp && j >= lip), edge, row, col, true);
          }
        }
        if (i && (plain || i >= 3 && i <= cols - 3 || i === cols)) row++;
      }
    };
    let cursor = -Math.PI;
    for (const span of spans) {
      if (!span.wing && span.a > cursor) sector({ a: cursor, b: span.a, radii: ring }, true);
      sector(span, false);
      if (!span.wing) cursor = span.b;
    }
    sector({ a: cursor, b: Math.PI, radii: ring }, true);
  };
  // Twelve repeats around the hearth or shaft. Mirror each half of the
  // painted border and scale its depth to leave room for B1's smaller rim.
  const paintedRings = (geo, floor, radius, deep) => {
    const [paint, faded, shadow, ochre, clay, chalk] = inks(
      ...(deep ? ["#4c9489", "#437e77", "#305e5b"] : ["#ae5332", "#994c30", "#783c28"]),
      "#c48b4e", "#96643e", "#e1b577");
    const inner = 4.78, outer = radius - 0.8, mid = (inner + outer) / 2;
    const reach = (outer - inner) * 0.27, width = deep ? 0.34 : 0.52;
    const y = floor + 0.019, turn = Math.PI / 6, finish = { emissive: 0.17 };
    const band = (r, w, ink) => course(geo, r + w / 2, y, r - w / 2, y, 240, () => ink, finish.emissive);
    // Straight runs with clipped corners. The two halves of the coloured
    // stripe share a seam, with a narrow ochre line beyond the bare stone.
    const profile = [[0, 0.94], [0.1, 0.94], [0.17, 0.86], [0.36, 0.38], [0.42, 0.32], [0.5, 0.32]];
    const half = profile.length - 1, repeat = 2 * half;
    const offsets = [-0.5, 0, 0.5, 0.86, 1.08], stride = offsets.length;
    const count = 12 * repeat, stripes = [[0, paint], [1, shadow], [3, ochre]];
    for (const side of [-1, 1]) {
      const rim = side < 0 ? inner : outer;
      band(rim, 0.09, ochre);
      band(rim - side * 0.33, 0.33, faded);
      band(rim - side * 0.66, 0.08, clay);
      const first = geo.verts.length / 3;
      for (let i = 0; i < count; i++) {
        const j = i % repeat, [t, depth] = profile[Math.min(j, repeat - j)];
        const a = (Math.floor(i / repeat) + (j <= half ? t : 1 - t)) * turn;
        for (const offset of offsets) {
          const r = mid + side * (reach * depth + width * offset);
          geo.verts.push(r * Math.cos(a), y, r * Math.sin(a));
        }
        const k = first + i * stride, next = first + (i + 1) % count * stride;
        for (const [c, ink] of stripes) {
          const lo = c + (side < 0 ? 1 : 0), hi = lo + side;
          BL.models.face(geo, [k + hi, k + lo, next + lo, next + hi], ink, finish);
        }
      }
    }
    // Eight cut petals around a chalk centre, with bare stone between
    // them. The three smaller daubs mark the narrow neck of each repeat.
    const octagon = (a, size, ink) => {
      const x = mid * Math.cos(a), z = mid * Math.sin(a), indices = [];
      for (let j = 0; j < 8; j++) {
        const t = a - (j + 0.5) * Math.PI / 4;
        indices.push(geo.verts.length / 3);
        geo.verts.push(x + size * Math.cos(t), y, z + size * Math.sin(t));
      }
      BL.models.face(geo, indices, ink, finish);
    };
    for (let i = 0; i < 12; i++) {
      const a = i * turn, x = Math.cos(a) * mid, z = Math.sin(a) * mid;
      const point = (t, scale) => geo.verts.push(x + width * scale * Math.cos(t), y, z + width * scale * Math.sin(t));
      const first = geo.verts.length / 3;
      for (let j = 0; j < 8; j++) {
        const t = a - j * Math.PI / 4;
        point(t, 0.62);
        point(t + 0.32, 1.24);
        point(t, 1.76);
        point(t - 0.32, 1.24);
        point(t - Math.PI / 8, 2.1);
        point(t - Math.PI / 8, 2.33);
        const k = first + j * 6, next = first + (j + 1) % 8 * 6;
        BL.models.face(geo, [k, k + 1, k + 3], paint, finish);
        BL.models.face(geo, [k + 1, k + 2, k + 3], faded, finish);
        BL.models.face(geo, [k + 4, k + 5, next + 5, next + 4], j % 2 ? clay : ochre, finish);
      }
      octagon(a, width * 0.43, chalk);
      for (let j = -1; j <= 1; j++) octagon(a + turn / 2 + j * 0.066, width * (j ? 0.22 : 0.37), j ? clay : ochre);
    }
  };
  // Paving lies millimetres over rock floor faces up to 56 m long. The slope bias keeps it on top where a phone
  // interpolates their depth a little out, which let bars of bare rock through. Two pixels cover 19 mm, the
  // most one phone's picture of it allows, on a tall screen too.
  const skin = geo => Object.assign(geo, { castShadow: false, depthOffset: true, depthSlope: 2 });
  // The walk stays bare above the drop. The lip, coloured stripe and studs all face into the hall
  // below the balcony floor. Paint sits just above the solid voxel floor, clear of the shaft bevel.
  const hall = (island, level) => {
    const { innerRadius: r, floor, balconyFloor: top, hole } = level;
    const geo = BL.models.geometry(), rand = BL.math.mulberry32(1904);
    ringPath(geo, island, level, true);
    ringPath(geo, island, level, false);
    const [oak, wood, lip, gold, tone, bronze, umber] = inks("#765133", "#7e583b", "#dca65c", "#ecad4e",
      hole ? "#267979" : "#a6452a", "#a77b4d", "#916a42");
    const tiles = inks("#564439", "#624f40", "#57473d", "#5c493b", "#654f40");
    const edge = (a, b, depth, color, glow) => course(geo, r - depth, top - a, r - depth, top - b, 360, color, glow);
    course(geo, r + 0.25, top + 0.009, r - 0.18, top + 0.009, 360, () => lip, 0.3);
    edge(-0.009, 1.24, 0.18, i => i % 3 ? oak : wood, 0.16);
    const upperBorder = 0.17, lowerBorder = 1.075, ribbonCentre = (upperBorder + lowerBorder) / 2;
    edge(0.035, upperBorder, 0.2, () => lip, 0.3);
    edge(lowerBorder, 1.21, 0.2, () => lip, 0.3);
    edge(ribbonCentre - 0.225, ribbonCentre + 0.225, 0.195, () => tone, 0.22);
    course(geo, r - 0.18, top - 1.24, r + 0.25, top - 1.24, 360, () => oak, 0.16);
    // Repeat the cut petals along the flat lip and the face below it.
    const [petal, walnut] = inks(hole ? "#527974" : "#945539", "#694933");
    // The gold centres on the face keep the original marker lights.
    for (let i = 0; i < 72; i++) {
      const a = i * Math.PI / 36, x = Math.cos(a), z = Math.sin(a);
      const diamond = (flat, at, w, h, ink, glow) => {
        const n = geo.verts.length / 3;
        for (const [u, v] of [[-w, 0], [0, h], [w, 0], [0, -h]]) {
          const d = flat ? r + 0.035 - v : r - 0.21;
          geo.verts.push(d * x - (at + u) * z, flat ? top + 0.016 : top - ribbonCentre - v, d * z + (at + u) * x);
        }
        BL.models.face(geo, [n, n + 1, n + 2, n + 3], ink, { emissive: glow });
      };
      diamond(true, 0, 0.19, 0.105, petal, 0.15);
      diamond(false, 0, 0.12, 0.12, gold, 0.75);
      for (const side of [-1, 1]) {
        diamond(true, side * 0.29, 0.055, 0.05, walnut, 0.14);
        diamond(false, side * 0.28, 0.115, 0.065, lip, 0.26);
      }
    }
    // Neighbouring stones share their irregular corners. Leave both rims circular.
    const start = hole ? hole.mouthRadius : 1.5, rows = Math.ceil(r - start), count = 120;
    for (let j = 0; j <= rows; j++) {
      const first = geo.verts.length / 3, rough = j && j < rows;
      for (let i = 0; i < count; i++) {
        const a = (i + (rough ? 0.55 * (rand() - 0.5) : 0)) * 2 * Math.PI / count;
        const d = start + (r - start) * j / rows + (rough ? 0.48 * (rand() - 0.5) : 0);
        geo.verts.push(d * Math.cos(a), floor + 0.006, d * Math.sin(a));
        if (!j) continue;
        const k = first + i, next = first + (i + 1) % count;
        BL.models.face(geo, [k, k - count, next - count, next], tiles[Math.floor(rand() * tiles.length)], { emissive: 0.075 });
      }
    }
    paintedRings(geo, floor, r, !!hole);
    if (hole) {
      const rim = i => i % 4 ? bronze : umber;
      course(geo, hole.mouthRadius + 0.12, floor + 0.025, hole.mouthRadius - 0.18, floor + 0.025, 120, rim, 0.23);
      course(geo, hole.mouthRadius - 0.18, floor + 0.025, hole.radius, floor - hole.rimDepth + 0.17, 120, rim, 0.23);
      course(geo, hole.mouthRadius + 0.12, floor + 0.031, hole.mouthRadius, floor + 0.031, 120, () => gold, 0.78);
    }
    return skin(geo);
  };

  // Follow the playable support mesh on the descent. The landing takes
  // over at a radial section of the already level run.
  const passage = (island, ramp) => {
    const level = ramp.basement ? island.headquarters.basement : island.headquarters;
    const deck = level.balconies[level.ramps.indexOf(ramp)], end = landing(deck, ramp, level.room.radius);
    const geo = BL.models.geometry(), route = ramp.samples, width = ramp.width * 0.9, cuts = joints(width);
    for (let i = 0; i < route.length; i++) {
      const p = route[i], a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)];
      // Once level, follow the circular edging right up to the landing.
      // The walking route itself turns inward earlier than the edging.
      const flat = p.s >= ramp.descentLength;
      const angle = flat ? Math.atan2(p.x, -p.z) : 0;
      const finish = flat && Math.abs(angle) <= Math.abs(end.angle);
      const bearing = finish ? end.angle : angle;
      const dx = i ? b.x - a.x : ramp.axis.x, dz = i ? b.z - a.z : ramp.axis.z, length = Math.hypot(dx, dz);
      for (let k = 0; k < cuts.length; k++) {
        const n = geo.verts.length / 3;
        if (flat) {
          const r = end.radii[deck.side > 0 ? k : cuts.length - 1 - k];
          geo.verts.push(Math.sin(bearing) * r, level.balconyFloor + 0.012, -Math.cos(bearing) * r);
        } else {
          passageVertex(geo, island, p, dx, dz, (cuts[k] - width / 2) / length);
        }
        if (k && i) pave(geo, n, cuts.length, ramp.basement, Math.min(k - 1, cuts.length - 1 - k), Math.floor(p.s * 1.25), k);
      }
      if (finish) break;
    }
    return skin(geo);
  };
  const benchGeometry = logs => {
    const { bevelBox, turnedY, moved } = BL.models;
    const parts = [];
    for (const log of logs) {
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
  };
  const room = cached(() => benchGeometry(benches));
  // Low timber arms and a slatted back, leaning away from local +z.
  // The two upholstery colours share the same seat height as the logs.
  const loungeChair = BL.models.variants(deep => {
    const { bevelBox, moved, turnedX, turnedZ } = BL.models;
    const parts = [], oak = "#92542d", bark = "#5a3422", honey = "#bd8046", flax = "#e6b972";
    const cloth = deep ? "#367774" : "#a34b30", seam = deep ? "#244e4e" : "#743424";
    const back = piece => parts.push(moved(turnedX(piece, -0.29), 0, 0.44, -0.43));
    for (const x of [-0.56, 0.56]) {
      for (const z of [-0.39, 0.32]) {
        parts.push(bevelBox({ w: 0.13, h: 0.79, d: 0.14, color: bark, offset: { x, y: 0.395, z } }));
        for (const y of [0.63, 0.68]) parts.push(box({ w: 0.145, h: 0.034, d: 0.155, color: honey, offset: { x, y, z } }));
      }
      parts.push(bevelBox({ w: 0.19, h: 0.11, d: 1.08, color: honey, offset: { x, y: 0.8, z: -0.04 } }));
      back(bevelBox({ w: 0.12, h: 1.15, d: 0.13, color: oak, offset: { x, y: 0.54 } }));
    }
    parts.push(bevelBox({ w: 1.12, h: 0.14, d: 0.93, color: oak, offset: { y: 0.35, z: -0.04 } }));
    parts.push(bevelBox({ w: 0.98, h: 0.17, d: 0.86, color: cloth, offset: { y: seatHeight - 0.085, z: -0.02 } }));
    for (let i = 0; i < 5; i++) back(bevelBox({ w: 1.06, h: 0.19, d: 0.1, color: i % 2 ? oak : honey, offset: { y: 0.12 + i * 0.21 } }));
    back(bevelBox({ w: 0.97, h: 0.9, d: 0.14, color: cloth, offset: { y: 0.55, z: 0.11 } }));
    back(bevelBox({ w: 1.21, h: 0.12, d: 0.17, color: bark, offset: { y: 1.07 } }));
    // The same three diamonds show on the cushion and on the approach.
    for (const z of [0.19, -0.06]) {
      back(box({ w: 0.93, h: 0.18, d: 0.018, color: seam, offset: { y: 0.79, z } }));
      for (const x of [-0.17, 0, 0.17]) {
        const w = x ? 0.065 : 0.105;
        back(moved(turnedZ(box({ w, h: w, d: 0.022, color: flax }), Math.PI / 4), x, 0.79, z + Math.sign(z) * 0.01));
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
  const entranceGeometry = (parts) => {
    const geometry = merge(...parts);
    geometry.collisionBoxes = new Float64Array(parts.length * 6);
    for (let j = 0; j < parts.length; j++) {
      const bounds = BL.scene.boundsOf(parts[j]);
      geometry.collisionBoxes.set(bounds.min, j * 6);
      geometry.collisionBoxes.set(bounds.max, j * 6 + 3);
    }
    return geometry;
  };
  // Keep the inner faces on the cut lines. The blocks extend half a metre
  // behind the wall so the stepped voxels meet the frame even at a diagonal.
  // Separate the cap so the overhead cutaway can expose the ramp below.
  const rampFrames = BL.models.scopedMap();
  const rampEntrance = (width, clearance, top, projection) => {
    const key = [width, clearance, top, projection].join("/");
    if (rampFrames.has(key)) return rampFrames.get(key);
    const stones = [], thickness = 0.5 + projection, rows = Math.round(clearance / 0.5);
    const height = clearance / rows, span = width + 2 * thickness;
    for (const side of [-1, 1]) for (let row = 0; row < rows; row++) {
      const x = side * (width + thickness) / 2, y = (row + 0.5) * height;
      stones.push(box({ w: thickness, h: height, d: thickness, color: STONE[(row + (side > 0 ? 1 : 0)) % STONE.length],
        offset: { x, y, z: -thickness / 2 } }));
    }
    const jambs = entranceGeometry(stones);
    jambs.openingBounds = { minX: -width / 2, maxX: width / 2, floorY: 0, ceilingY: clearance, minZ: -thickness, maxZ: 0 };
    const lintel = entranceGeometry([box({ w: span, h: top - clearance, d: thickness, color: STONE[2],
      offset: { x: 0, y: (clearance + top) / 2, z: -thickness / 2 } })]);
    jambs.climbBoxes = jambs.collisionBoxes;
    lintel.climbBoxes = lintel.collisionBoxes;
    const frame = { jambs, lintel };
    rampFrames.set(key, frame);
    return frame;
  };
  const roomEntrance = variants((i) => {
    const rand = BL.math.mulberry32(827 + i * 311), parts = [];
    for (const side of [-1, 1]) for (let row = 0; row < 8; row++) {
      const x = side * (2.25 + (row + i) % 3 * 0.07), y = 0.25 + row * 0.5, depth = 0.52 + rand() * 0.18;
      parts.push(box({ w: 0.64, h: 0.5, d: depth, color: STONE[(row + i + (side > 0 ? 1 : 0)) % STONE.length], offset: { x, y, z: -0.06 } }));
      if ((row + i + (side > 0 ? 2 : 0)) % 4 === 0) {
        parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(row + i) % MOSS.length], offset: { x: x + side * 0.08, y: y + 0.12, z: depth * 0.5 - 0.045 } }));
      }
    }
    for (let col = 0; col < 8; col++) {
      const x = -2.1 + col * 0.6, y = 3.96 + (col + i) % 3 * 0.04, depth = 0.58 + rand() * 0.15;
      const lintel = box({ w: 0.62, h: 0.52, d: depth, color: STONE[(col + i) % STONE.length], offset: { x, y, z: -0.06 } });
      for (const face of lintel.faces) face.headquartersEntranceLintel = true;
      parts.push(lintel);
      if ((col + i * 3) % 5 < 2) {
        parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(col + i) % MOSS.length], offset: { x, y: y + 0.12, z: depth * 0.5 - 0.045 } }));
        if ((col + i) % 2) parts.push(box({ w: 0.245, h: 0.245, d: 0.025, color: MOSS[(col + i + 1) % MOSS.length], offset: { x: x + 0.24, y: y - 0.12, z: depth * 0.5 - 0.045 } }));
      }
    }
    return entranceGeometry(parts);
  });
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
    const ladderX = W + 0.08, ladderTop = U + 0.6, ladderWidth = 0.4;
    for (const dz of [-ladderWidth / 2, ladderWidth / 2]) parts.push(box({ w: 0.06, h: ladderTop, d: 0.06, color: POST, offset: { x: ladderX, y: ladderTop / 2, z: ladderZ + dz } }));
    for (let i = 1; i <= 5; i++) parts.push(box({ w: 0.05, h: 0.05, d: ladderWidth, color: RUNG, offset: { x: ladderX, y: i * U / 5 - 0.05, z: ladderZ } }));
    const geo = merge(...parts);
    geo.castShadow = false;
    geo.bunk = { ...BUNK, ladder: { x: ladderX, z: ladderZ, width: ladderWidth } };
    return geo;
  });
  BL.headquartersModels = { hall, passage, disc, room, hearth, benches, loungeChair, discHollows, seatHeight, roomEntrance, rampEntrance, mattress, mattressSteps, plainMattress, mattressPlaceholder, roomSign, roomStone, rampMarkerLabel, rampMarkerArrow, bunkFrame, BUNK, MATTRESS, ROOM_RADIUS };
})();
