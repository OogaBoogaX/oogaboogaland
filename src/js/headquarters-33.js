// HQ room 33 (rules-without-rulers), dressed in the room's own frame: +z to the window, +x to the bunk. Black dressed
// stone lines the room and its hallway, six torches light the way in, a chandelier of five candles hangs in the middle, and the owner's own pictures cover the floor
// and hang on three walls. The back wall's glass is cut out of its picture, so the three layers of night behind it
// slide past the bars as the eye moves. Its deferred group is `hq-stone`; main-room.js decides when the room is dressed,
// and draws and moves it only in view. Set dressing alone: no collider, seat, light or bed.
(() => {
  "use strict";
  const BL = window.BL;
  if (BL.headquarters33) return;
  const { bevelBox, box, merge, noShadow, moved, turnedX, turnedY, turn, shaded, torus, tube } = BL.models, { createNode, addChild } = BL.scene;
  // The carved rock keeps steps up to 0.18 m inside the room's edges, so the lining stands proud of it.
  const IN = 0.18, STONE = ["#0c0c0e", "#111114", "#0e0e11", "#151518", "#0a0a0c", "#121215"], EMBER = [150, 66, 18], IRON = "#1b1b1f";
  // One stone wall, y up from the floor and facing +z, a slice at a time. `hole` is an opening [x0, y0, x1, y1], `posts`
  // close the joints at its corners, and `fires` are the torches [x, y] whose glow is baked into the stones near them.
  const wall = function* (slice, width, height, { hole = null, posts = false, fires = [], depth = 0, heat = 1 } = {}) {
    const { pause } = BL.buildTasks, parts = [], half = width / 2, rows = Math.round(height / 0.47), rowHeight = height / rows;
    const backing = (x0, y0, x1, y1) => {
      if (x1 - x0 > 0.01 && y1 - y0 > 0.01) parts.push(box({ w: x1 - x0, h: y1 - y0, d: 0.03, color: "#040405", offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: -0.015 } }));
    };
    if (hole) {
      const [x0, y0, x1, y1] = hole;
      backing(-half, 0, x0, height); backing(x1, 0, half, height); backing(x0, 0, x1, y0); backing(x0, y1, x1, height);
    } else backing(-half, 0, half, height);
    // Past the corner, behind the next wall's stones.
    for (const s of [-1, 1]) backing(Math.min(s * half, s * (half + 0.12)), 0, Math.max(s * half, s * (half + 0.12)), height);
    const block = (x0, y0, x1, y1, n) => {
      if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return;
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, d = depth || 0.03 + (n * 7 % 5) * 0.007;
      let warm = 0;
      for (const [fx, fy] of fires) warm += Math.exp(-((x - fx) ** 2 + (y - fy) ** 2 * 0.7) / 0.55);
      warm = Math.min(1, warm) * heat;
      const base = BL.math.hexToRgb(STONE[n % STONE.length]);
      const color = "#" + EMBER.map((v, i) => Math.round(base[i] + (v - base[i]) * warm * 0.42).toString(16).padStart(2, "0")).join("");
      parts.push(bevelBox({ w: x1 - x0 - 0.018, h: y1 - y0 - 0.018, d, bevel: Math.min(0.012, d * 0.4), color, emissive: warm * 0.4, offset: { x, y, z: d / 2 } }));
    };
    for (let j = 0; j < rows; j++) {
      yield* pause(slice);
      for (let x = -half - (j % 2) * 0.45, i = 0; x < half; i++) {
        let w = 0.78 + ((i * 5 + j * 3) % 4) * 0.08;
        if (half - x - w < 0.25) w = half - x; // no slivers in the corner
        const a = Math.max(-half, x), b = Math.min(half, x + w), y0 = j * rowHeight, y1 = y0 + rowHeight, n = i * 5 + j * 11 + i * j;
        x += w;
        if (!hole || b <= hole[0] || a >= hole[2] || y1 <= hole[1] || y0 >= hole[3]) { block(a, y0, b, y1, n); continue; }
        block(a, y0, hole[0], y1, n); block(hole[2], y0, b, y1, n + 1);
        const l = Math.max(a, hole[0]), r = Math.min(b, hole[2]);
        block(l, y0, r, Math.min(y1, hole[1]), n + 2); block(l, Math.max(y0, hole[3]), r, y1, n + 3);
      }
    }
    // The rock, not the lining, stops the camera, so it can back up behind these stones. With only the faces turned
    // to the room, it sees past them.
    const stones = merge(...parts), v = stones.verts;
    stones.faces = stones.faces.filter(({ i: [a, b, c] }) => {
      const ax = v[b * 3] - v[a * 3], ay = v[b * 3 + 1] - v[a * 3 + 1], bx = v[c * 3] - v[a * 3], by = v[c * 3 + 1] - v[a * 3 + 1];
      return ax * by - ay * bx > 1e-9;
    });
    if (!posts) return noShadow(stones);
    return noShadow(merge(stones, ...[-1, 1].map((s) => bevelBox({ w: 0.12, h: height, d: 0.12, bevel: 0.015, color: STONE[0], offset: { x: s * (half - 0.05), y: height / 2, z: 0.05 } }))));
  };
  // A picture on a flat plane. `face` is its mesh and `rect` where the picture lies on it, both [x, y, width, height].
  const plane = (image, face, { rect = face, cutout = true, emissive = 0.4 } = {}) => {
    const [x, y, w, h] = face;
    return { verts: [x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0], lines: [], castShadow: false,
      faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive }],
      imageSurface: { canvas: image, version: 1, rect, background: null, tessellated: false, smooth: true, cutout } };
  };
  // An iron bracket and cup holding a leaning staff. Local +z is out from the wall.
  const torchModel = () => noShadow(merge(
    bevelBox({ w: 0.2, h: 0.5, d: 0.05, color: IRON, offset: { y: 0, z: 0.075 } }),
    box({ w: 0.05, h: 0.05, d: 0.2, color: IRON, offset: { y: 0.04, z: 0.17 } }),
    moved(turnedX(merge(
      box({ w: 0.075, h: 0.55, d: 0.075, color: "#4a2c18" }),
      box({ w: 0.12, h: 0.05, d: 0.12, color: IRON, offset: { y: -0.1 } }),
      bevelBox({ w: 0.18, h: 0.13, d: 0.18, color: IRON, offset: { y: 0.27 } }),
      box({ w: 0.12, h: 0.02, d: 0.12, color: "#ffb13b", emissive: 1, offset: { y: 0.34 } })
    ), 0.25), 0, 0.06, 0.24)));
  // The chandelier, y down from the ceiling: an iron hoop on a stem, with five arms out to a cup and candle each.
  const CANDLES = 5, REACH = 0.62, WICK = -0.63, WARM = "#5a4a3c"; // iron in the candles' light
  const chandelierModel = () => {
    const round = [
      turn([[0, -0.1], [0.07, -0.08], [0.16, -0.03], [0.17, 0], [0, 0]], 14, WARM, 0.16),
      turn([[0.018, -0.86], [0.018, -0.06]], 8, WARM, 0.16),
      turn([[0, -1.04], [0.03, -1.01], [0.02, -0.97], [0.09, -0.9], [0.1, -0.85], [0.03, -0.77], [0.045, -0.72], [0.018, -0.66]], 12, WARM, 0.16),
      moved(torus(REACH - 0.06, 0.014, WARM, 0.16, 40, 6), 0, -0.9, 0)
    ];
    for (let k = 0; k < CANDLES; k++) round.push(turnedY(merge(
      // Down from the stem, under the hoop and up into its cup.
      tube({ path: (t) => ({ x: 0.04 + (REACH - 0.04) * t, y: -0.84 - Math.sin(t * Math.PI) * 0.1, z: 0 }), radius: () => 0.013, rings: 10, segments: 6, colorFn: () => WARM, emissive: 0.16 }),
      moved(turn([[0, -0.03], [0.03, -0.02], [0.09, 0.015], [0.095, 0.03], [0, 0.02]], 12, WARM, 0.16), REACH, -0.84, 0),
      moved(turn([[0.034, 0], [0.034, 0.1]], 10, "#d9c39a", 0.12), REACH, -0.82, 0),
      // Wax lit through by its flame.
      moved(turn([[0.034, 0], [0.033, 0.07], [0.024, 0.08], [0, 0.076]], 10, "#ffd394", 0.5), REACH, -0.72, 0)
    ), k / CANDLES * 2 * Math.PI));
    return noShadow(shaded(round));
  };
  const candleFlame = () => {
    const flame = shaded([turn([[0, 0], [0.018, 0.02], [0.024, 0.045], [0.016, 0.085], [0.006, 0.12], [0, 0.14]], 8, (t) => (t < 0.6 ? "#fff0b0" : "#ffb545"), 0.95)]);
    flame.sway = 0.02;
    return noShadow(flame);
  };
  // The night outside, far to near: how far beyond the wall each layer seems to stand, and its edges [x0, y0, x1, y1]
  // on the wall as seen from HOME metres in at HIGH metres up, where the view matches the owner's picture.
  const HOME = 6, HIGH = 2.3;
  const NIGHT = [
    { name: "sky", depth: 3.5, edges: [-3.5, -1.8, 3.5, 5.2] },
    { name: "farPines", depth: 1.8, edges: [-4.1, -2.3, 4.1, 2] },
    { name: "nearPines", depth: 0.8, edges: [-2.6, -1.2, 2.6, 3.4] }
  ];
  const TURN = 0.08; // the glyph's radians a second
  const decode = (src) => {
    const image = new Image();
    image.src = src;
    return image.decode().then(() => image);
  };
  // Resolves with every picture decoded, or rejects, so the room is dressed whole or not at all.
  const pictures = async () => {
    const names = Object.keys(BL.headquarters33Art), images = await Promise.all(names.map((name) => decode(BL.headquarters33Art[name])));
    return Object.fromEntries(names.map((name, i) => [name, images[i]]));
  };
  // The hidden group and its `animate(now, eye)`, which allocates nothing.
  const build = function* (room, art, slice, cutaway) {
    const { pause } = BL.buildTasks, yaw = Math.PI - room.angle, tall = room.ceiling - room.floor;
    const x = room.width / 2 - IN, z = room.depth / 2 - IN, door = room.corridorWidth / 2 - IN;
    const group = createNode({ position: { x: room.x, y: room.floor, z: room.z }, rotation: { x: 0, y: yaw, z: 0 }, visible: false });
    // Each wall and picture is its own node, so the cutaway hides one at a time.
    let layer = cutaway?.entrance;
    const hang = (geometry, px, py, pz, turn, pitch = 0) => {
      const node = createNode({ geometry, position: { x: px, y: py, z: pz }, rotation: { x: pitch, y: turn, z: 0 }, sightHidden: true });
      addChild(group, node);
      layer?.push(node);
      return node;
    };
    hang(yield* wall(slice, 2 * x, tall, { hole: [-door, -1, door, tall + 1] }), 0, 0, -z, 0);
    const side = yield* wall(slice, 2 * z, tall, { posts: true });
    layer = cutaway?.right;
    hang(side, x, 0, 0, -Math.PI / 2);
    layer = cutaway?.left;
    hang(side, -x, 0, 0, Math.PI / 2);
    layer = cutaway?.hall;
    // The hallway, from the arch to the room, with three pairs of torches.
    const mouth = -Math.hypot(room.entrance.x - room.x, room.entrance.z - room.z) + 0.3, long = -z - mouth, mid = (mouth - z) / 2;
    const along = [-0.34, 0, 0.34].map((k) => k * long), at = 2.15;
    const hall = yield* wall(slice, long, tall, { fires: along.map((k) => [k, at + 0.35]) });
    hang(hall, door, 0, mid, -Math.PI / 2);
    hang(hall, -door, 0, mid, Math.PI / 2);
    // A post finishes each side of the arch, closing the gap to the rock.
    const post = noShadow(bevelBox({ w: 0.34, h: tall, d: 0.3, bevel: 0.03, color: STONE[1], offset: { y: tall / 2 } }));
    for (const s of [-1, 1]) hang(post, s * (door + 0.1), 0, mouth, 0);
    // Flat stones: the hallway's floor and ceiling, and the room's ceiling.
    const edge = (way) => along.flatMap((k) => [[-door, long / 2 + way * k], [door, long / 2 + way * k]]);
    hang(yield* wall(slice, 2 * door, long, { fires: edge(-1), depth: 0.014, heat: 0.3 }), 0, 0.004, -z, 0, -Math.PI / 2);
    hang(yield* wall(slice, 2 * door, long, { fires: edge(1), depth: 0.03, heat: 0.55 }), 0, tall - 0.004, mouth, 0, Math.PI / 2);
    hang(yield* wall(slice, 2 * x, 2 * z, { fires: [[0, z]], depth: 0.03, heat: 0.6 }), 0, tall - 0.004, -z, 0, Math.PI / 2);
    yield* pause(slice);
    // The chandelier, high enough to walk under, its glow on the ceiling's stones.
    layer = null;
    hang(chandelierModel(), 0, tall - 0.03, 0, 0);
    const wick = candleFlame(), candles = [];
    for (let k = 0; k < CANDLES; k++) {
      const a = k / CANDLES * 2 * Math.PI;
      candles.push(hang(wick, Math.cos(a) * REACH, tall - 0.03 + WICK, -Math.sin(a) * REACH, 0));
    }
    yield* pause(slice);
    const torch = torchModel(), flame = BL.blaze.smooth();
    const light = (px, py, pz, turn, out, spin) => {
      hang(torch, px, py, pz, turn);
      const fire = hang(flame, px + out.x * 0.33, py + 0.38, pz + out.z * 0.33, spin);
      fire.scale.x = fire.scale.y = fire.scale.z = 0.68;
    };
    layer = cutaway?.hall;
    for (const s of [-1, 1]) for (const k of along) light(s * door, at, mid + k, -s * Math.PI / 2, { x: -s, z: 0 }, k);
    // Preserve the print's proportions and the position of the window and torch cutouts.
    const printHalf = 3 - IN, border = x - printHalf;
    const paving = yield* wall(slice, border, 2 * z, { depth: 0.012 });
    const jamb = yield* wall(slice, border, tall, { depth: 0.045 });
    for (const s of [-1, 1]) {
      const centre = s * (printHalf + border / 2);
      layer = null;
      hang(paving, centre, 0.001, z, 0, -Math.PI / 2);
      layer = cutaway?.back;
      hang(jamb, centre, 0, z, Math.PI);
    }
    layer = null;
    hang(plane(art.floor, [-printHalf, -z, 2 * printHalf, 2 * z], { cutout: false, emissive: 0.3 }), 0, 0.014, 0, Math.PI, -Math.PI / 2);
    // Their crest over the bed, cut out against the stones.
    const w = 2.52, h = w * art.crest.naturalHeight / art.crest.naturalWidth;
    layer = cutaway?.right;
    hang(plane(art.crest, [-w / 2, -h / 2, w, h]), x - 0.075, 2.2, 0, -Math.PI / 2);
    // Their glyph on the wall across from it, turning slowly.
    layer = cutaway?.left;
    const glyph = hang(plane(art.glyph, [-1.5, -1.5, 3, 3]), -x + 0.075, 2.15, 0, Math.PI / 2);
    // The back wall, floor to ceiling, with a torch over each carved 3. Their glow is in the picture.
    layer = cutaway?.back;
    const front = z - 0.06;
    hang(plane(art.back, [-printHalf, 0, 2 * printHalf, tall]), 0, 0, front, Math.PI);
    for (const s of [-1, 1]) light(s * 1.835, 2.64, front, Math.PI, { x: 0, z: -1 }, s);
    // Each layer of the night is drawn on a pane right behind the glass. `animate` slides and scales its picture as a
    // real thing that far out would seem to from the eye.
    const layers = NIGHT.map(({ name, depth, edges: [x0, y0, x1, y1] }, i) => {
      const k = HOME / (HOME + depth), rect = [x0, y0, x1 - x0, y1 - y0];
      hang(plane(art[name], [-1, 0.4, 2, 3.1], { rect, cutout: i > 0 }), 0, 0, z - 0.015 * (i + 1), Math.PI);
      return { depth, rect, x: x0 / k, y: (y0 - HIGH * (1 - k)) / k, w: (x1 - x0) / k, h: (y1 - y0) / k };
    });
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), c = Math.cos(yaw), s = Math.sin(yaw), limit = x - 0.1;
    const animate = (now, eye) => {
      if (!calm.matches) {
        glyph.rotation.z = -now * TURN % (2 * Math.PI);
        // Each candle breathes slowly in its own time.
        for (let k = 0; k < CANDLES; k++) {
          const breath = Math.sin(now * 1.7 + k * 2.4) * 0.6 + Math.sin(now * 2.9 + k * 1.3) * 0.4;
          candles[k].glow = 1 + breath * 0.15;
          candles[k].scale.y = 1 + breath * 0.1;
        }
      }
      const dx = eye.x - room.x, dz = eye.z - room.z, away = z - dx * s - dz * c;
      const ex = Math.max(-limit, Math.min(limit, dz * s - dx * c)), ey = Math.max(0.4, Math.min(4.1, eye.y - room.floor));
      for (let i = 0; i < layers.length; i++) {
        const l = layers[i], d = Math.max(1.5, l.depth * 0.8, away), k = d / (d + l.depth), r = l.rect;
        r[0] = l.x * k + ex * (1 - k); r[1] = l.y * k + ey * (1 - k); r[2] = l.w * k; r[3] = l.h * k;
      }
    };
    return { group, animate };
  };
  // The room's own LifeHash bedding in black and greys, by brightness. The board at the door keeps its colours.
  const bedding = function* (room, slice) {
    const geometry = yield* BL.headquartersModels.mattressSteps(room, slice);
    const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
    let low = 255, high = 0;
    for (const f of geometry.faces) if (f.mattressFabric) { const v = light(f.color); low = Math.min(low, v); high = Math.max(high, v); }
    const faces = geometry.faces.map((f) => {
      const v = f.mattressFabric ? Math.round(12 + (light(f.color) - low) / (high - low || 1) * 118) : 20;
      return { ...f, color: [v, Math.round(v * 0.95), Math.round(v * 0.76)] };
    });
    return { ...geometry, faces };
  };
  BL.headquarters33 = { pictures, build, bedding };
})();
