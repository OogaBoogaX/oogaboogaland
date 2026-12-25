// The rest of the Ooga Deep. In the Hall of Broken Money, two stone tablets say what the room is for (`TABLETS`). Behind
// a great bitcoin standing on its edge for a door is a speakeasy, the Plebs' Grotto, and the coin's own note is the knock that rolls it aside:
// a natural cave dressed in velvet and brass, a still lake under a lamp of hanging pearls in its middle. Blocks of light
// gather at the tips of its stalactites and drop into the lake by turns, and a great one for every block found; loveseats
// of oyster shell and urchin poufs stand round the water. Couches line the wall, each under one of the whitepaper's ideas
// in a gilded frame; an octopus keeps the bar,
// where every drink has a word about sound money in it; plebs sit about talking; and one booth is always reserved, its
// seat empty before a rai stone, for whoever left the idea. Nothing in it ever shows that face. Out of its side runs the
// Whale Passage, a glass tunnel through open water, to a last small cave with the Tribe's Wall and the round window onto
// the Aquarium Lounge.
//
// In the sea, the garden along the path is a day of blocks: 144 corals, one for each of the last 144, the newest a bud
// and the oldest full grown, until its turn comes round again. The current runs as strong as payments arrive in the
// mempool, and for the day either side of a halving the whole sea turns gold. On 3 January (UTC), the genesis block's
// day, the lake's candles burn half as tall again, and
// at 18:15, the time in its header, a bell rings once for every year since.
//
// `create` builds a visit's nodes once; `update` writes them in place. `constrain` and `holds` are the rooms' water.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const DM = BL.deepModels, M = BL.models, { mulberry32, hexToRgb, fnv1a, damp, clamp } = BL.math;
  const { GROTTO, STONE, DECO: D, both, ball, panel, gilt, floorAt } = DM;
  const { createNode, addChild, removeChild } = BL.scene;
  const TAU = Math.PI * 2, FLOOR = GROTTO.floor, DAY = 144, EPOCH = 210000;
  const STILL = Object.freeze({ x: 0, y: -41, z: -88, R: 15, floor: FLOOR });
  const LANDING = Object.freeze({ x: 62, y: -41.2, z: -88, R: 7.6, floor: FLOOR + 0.6 });
  const LINK = Object.freeze({ y: FLOOR + 2.3, r: 2, from: -62, to: -77, front: -65.4, back: -73.6 });
  const PASSAGE = Object.freeze({ y: FLOOR + 3.5, r: 2.8, from: 11, to: 58, front: 14.3, back: 54.9, mouth: 18.9, hatch: 51.6 });
  const LOUNGE = Object.freeze({ x: 67.6, y: FLOOR + 4.4, r: 2.7 });
  // The ring of light at the surface, where a dive from the island comes in.
  const DIVE = Object.freeze({ y: 89.4, r: 4 });
  const soft = (g) => { g.castShadow = false; return g; };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  // ---- The water -----------------------------------------------------------------------------------------------------
  const BALLS = [STILL, LANDING], PASSAGE_LIGHTS = [[24, 9], [48, 9], [24, -9], [48, -9]];
  const keepNear = (p, out, best, x, y, z) => {
    const d = Math.hypot(x - p.x, y - p.y, z - p.z);
    if (d < best) { out.x = x; out.y = y; out.z = z; return d; }
    return best;
  };
  const pipeScale = (dy, d2, r, pad) => { const d = Math.hypot(dy, d2); return d > r - pad ? (r - pad) / d : 1; };
  const gapTo = (p, pad, out) => {
    let best = Infinity;
    for (const c of BALLS) {
      const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz), k = d > c.R - pad ? (c.R - pad) / d : 1;
      best = keepNear(p, out, best, c.x + dx * k, Math.max(c.y + dy * k, c.floor + pad * 0.5), c.z + dz * k);
    }
    const link = pipeScale(p.y - LINK.y, p.x, LINK.r, pad);
    best = keepNear(p, out, best, p.x * link, LINK.y + (p.y - LINK.y) * link, clamp(p.z, LINK.to, LINK.from));
    const dz = p.z - STILL.z, passage = pipeScale(p.y - PASSAGE.y, dz, PASSAGE.r, pad);
    return keepNear(p, out, best, clamp(p.x, PASSAGE.from, PASSAGE.to), PASSAGE.y + (p.y - PASSAGE.y) * passage, STILL.z + dz * passage);
  };
  const NEAR = { x: 0, y: 0, z: 0 };
  const holds = (p, pad = 0.3) => gapTo(p, pad, NEAR) < 1e-4;
  const constrain = (p, pad) => { if (gapTo(p, pad, NEAR) > 1e-4) { p.x = NEAR.x; p.y = NEAR.y; p.z = NEAR.z; } };
  // Whether a body in the hall has swum into the arch.
  const inArch = (p, pad) => p.z < LINK.front + 1.6 && Math.hypot(p.x, p.y - LINK.y) < LINK.r - pad + 0.25;

  // ---- Geometry ------------------------------------------------------------------------------------------------------
  // A cave: living rock down to a flat floor, open where a door is (`doors`, each { axis, sign, y, r }).
  const cave = (c, doors, low, high, seed) => {
    const g = DM.rockWall(c, { from: 1.005, to: 1.11, low, high, seed, skip: (x, y, z) => doors.some((d) => d.axis === "z" ? (z - c.z) * d.sign > 0 && Math.hypot(x - c.x, y - d.y) < d.r : (x - c.x) * d.sign > 0 && Math.hypot(z - c.z, y - d.y) < d.r) });
    const fr = Math.sqrt(c.R * c.R - (c.floor - c.y) ** 2) + 0.6, floor = M.geometry();
    for (let r = 0; r < 6; r++) for (let k = 0; k < 36; k++) {
      const b0 = k / 36 * TAU, b1 = (k + 1) / 36 * TAU, p = (a, q) => [c.x + Math.cos(a) * q, c.floor, c.z + Math.sin(a) * q];
      both(floor, [p(b0, r * fr / 6), p(b1, r * fr / 6), p(b1, (r + 1) * fr / 6), p(b0, (r + 1) * fr / 6)], rgb((r + k) % 2 ? "#17333f" : "#1b3b47"), 0.14);
    }
    floor.polishedStone = true;
    return { wall: soft(g), floor: soft(floor) };
  };
  const rgb = hexToRgb;
  // A doorway's surround, its axis along z: a plate of dark stone over the cave's rough edge and two rings of brass.
  const arch = (r) => {
    const g = M.geometry(), N = 40, R = r + 1.35;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * TAU, a1 = (k + 1) / N * TAU, p = (a, q) => [Math.cos(a) * q, Math.max(Math.sin(a) * q, -r - 0.3), 0];
      both(g, [p(a0, r), p(a1, r), p(a1, R), p(a0, R)], rgb(k % 2 ? D.navy : "#173e4c"), 0.14);
    }
    const hoop = (q, w, c, e) => M.turnedX(M.ring({ r: q, thickness: w, y: 0, segments: 48, color: c, emissive: e }), Math.PI / 2);
    return M.merge(g, hoop(r + 0.05, 0.13, D.gold, 0.4), hoop(r + 0.36, 0.035, D.honey, 0.9), hoop(R, 0.07, D.gold, 0.4));
  };
  const tubeOf = (r, len, color, emissive, segments = 28) => {
    const p = [[r, -len / 2], [r, len / 2]], o = { segments, color: () => color, emissive };
    return M.merge(M.lathe({ profile: p, ...o }), M.lathe({ profile: p.slice().reverse(), ...o }));
  };
  // A carved stone: a slab with a rounded head on a low foot, its idea cut into its face (`carving`).
  const SLAB = { w: 2.3, h: 3.3 };
  const slab = M.cached(() => {
    const g = M.geometry(), N = 14, w = SLAB.w / 2, h = SLAB.h, pts = [[-w, 0], [w, 0]];
    for (let k = 0; k <= N; k++) { const a = k / N * Math.PI; pts.push([Math.cos(a) * w, h - w * 0.42 + Math.sin(a) * w * 0.42]); }
    for (let k = 0; k < pts.length; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % pts.length];
      both(g, [[x0, y0, -0.18], [x1, y1, -0.18], [x1, y1, 0.18], [x0, y0, 0.18]], rgb("#2c4753"), 0.1);
      for (const z of [-0.18, 0.18]) both(g, [[0, h * 0.5, z], [x0, y0, z], [x1, y1, z]], rgb("#213b47"), 0.1);
    }
    return soft(M.merge(g, M.box({ w: SLAB.w + 0.5, h: 0.3, d: 0.9, color: D.navy, emissive: 0.1, offset: { x: 0, y: 0.1, z: 0 } }), M.box({ w: SLAB.w + 0.54, h: 0.035, d: 0.94, color: D.gold, emissive: 0.35, offset: { x: 0, y: 0.26, z: 0 } })));
  });
  // What the cave grew by itself: stalactites over the lake and the walk, the tips of those that let blocks of light fall kept in `DRIPS`, clear of the lamp,
  // stalagmites rising under the wall, a few met as columns, and shells gathered along the lake's bank.
  const DRIPS = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * TAU + 0.3, r = 3.4 + (k % 3) * 0.2; return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: -33.2 - (k % 3) * 1.1 }; });
  // Where a visitor can sit: the couches round the wall, under the framed ideas, and the stools along the bar. `a` is a
  // seat's bearing from the cave's middle, `face` the way its sitter looks, `h` its height; a couch someone is already on
  // (`PLEBS`) leaves its other end free.
  const LAKE = 4.3, BAR = Object.freeze({ from: 244, to: 296, r: 9.1, deep: 0.75 }), RAD = Math.PI / 180;
  const COUCHES = [30, 47, 64, 118, 135, 152, 209, 328].map((d) => Object.freeze({ a: d * RAD, x: STILL.x + Math.sin(d * RAD) * 12.7, z: STILL.z + Math.cos(d * RAD) * 12.7 }));
  // Round the lake, facing over it: loveseats of oyster shell, and between them poufs like sea urchins (`pouf`).
  const LAKESIDE = [[38, 0], [142, 0], [218, 0], [322, 0], [64, 1], [116, 1], [163, 1], [197, 1]].map(([d, pouf]) => { const r = pouf ? 6.15 : 6.5; return Object.freeze({ a: d * RAD, pouf: !!pouf, x: STILL.x + Math.sin(d * RAD) * r, z: STILL.z + Math.cos(d * RAD) * r }); });
  const PLACES = [...COUCHES, ...LAKESIDE];
  const PLEBS = Object.freeze([
    { id: "pleb-foam/deep", couch: 9, says: ["“Watch the lamp. Every block that falls joins the ones before it. None ever climbs back up.”", "“I come for the candles. I stay for the conversation.”"] },
    { id: "pleb-cove/deep", couch: 10, says: ["“Stack slowly, sleep well. That’s my whole plan.”", "“New here? Good. Ask the silly questions first, they’re the best ones.”"] },
    { id: "pleb-gull/deep", couch: 11, says: ["“Money’s just a way to say ‘thank you’ that keeps until tomorrow.”", "“Somebody told me it was dead again. I ordered another round.”"] },
    { id: "pleb-tide/deep", couch: 1, says: ["“First night here? Ask yourself one thing: who can make more of what you’re saving?”", "“I used to count in coins. Now I count in blocks.”"] },
    { id: "pleb-reef/deep", couch: 4, says: ["“My grandmother saved in beads. Then the bead ships came.”", "“Sound money just means tomorrow can trust today.”"] },
    { id: "pleb-kelp/deep", couch: 7, says: ["“Best thing about this place? Nobody asks what you’re worth.”", "“I run a little node. It checks everything, so I don’t have to take anyone’s word.”"] },
    { id: "pleb-pearl/deep", couch: 6, says: ["“That seat over there? Always reserved. Nobody’s ever come for it.”", "“Not your keys, not your coins. That goes for coat checks too.”"] }
  ]);
  const beside = (c, off) => ({ x: c.x + Math.cos(c.a) * off, z: c.z - Math.sin(c.a) * off });
  const SEATS = Object.freeze([
    ...PLACES.map((c, k) => Object.freeze({ a: c.a, face: c.a + Math.PI, h: c.pouf ? 0.5 : 0.62, ...beside(c, PLEBS.some((p) => p.couch === k) ? k < COUCHES.length ? 0.72 : 0.52 : 0) })),
    ...[250, 260, 270, 280, 290].map((d) => Object.freeze({ a: d * RAD, face: d * RAD, h: 0.9, stool: true, x: STILL.x + Math.sin(d * RAD) * 7.9, z: STILL.z + Math.cos(d * RAD) * 7.9 }))
  ]);
  const grown = M.cached(() => {
    const rand = mulberry32(1031), parts = [], pale = ["#8aa3a2", "#6f8f93", "#a59a8c"];
    const roofAt = (r) => STILL.y + Math.sqrt(Math.max(0, STILL.R ** 2 - r * r));
    const spike = (...q) => parts.push(DM.spike(...q));
    for (const d of DRIPS) spike(STILL.x + d.x, STILL.z + d.z, roofAt(Math.hypot(d.x, d.z)) + 0.9, d.y, 0.5, pale[0]);
    for (let k = 0; k < 54; k++) {
      const a = k * 2.39996, r = 1.5 + Math.sqrt((k + 0.5) / 54) * 11.2, top = roofAt(r) + 0.8;
      if (DRIPS.some((d) => Math.hypot(d.x - Math.cos(a) * r, d.z - Math.sin(a) * r) < 0.9)) continue;
      spike(STILL.x + Math.cos(a) * r, STILL.z + Math.sin(a) * r, top, top - 1.6 - rand() * (r < 8 ? 2.6 : 1.8), 0.2 + rand() * 0.32, pale[k % 3]);
    }
    for (let k = 0; k < 130; k++) {
      const a = rand() * TAU, d = a / TAU * 360, r = 13.3 + rand() * 1;
      if (d < 22 || d > 338 || Math.abs(d - 90) < 22 || Math.abs(d - 180) < 14 || d > BAR.from - 6 && d < BAR.to + 6 || COUCHES.some((n) => Math.abs(n.a - a) < 0.15)) continue;
      spike(STILL.x + Math.sin(a) * r, STILL.z + Math.cos(a) * r, FLOOR - 0.1, FLOOR + 0.5 + rand() * 1.9, 0.2 + rand() * 0.28, pale[k % 3]);
    }
    for (const d of [17.5, 342.5]) { const a = d / 360 * TAU, x = STILL.x + Math.sin(a) * 12.6, z = STILL.z + Math.cos(a) * 12.6; spike(x, z, FLOOR - 0.1, FLOOR + 2.6, 0.42, pale[1]); spike(x, z, FLOOR + 10.5, FLOOR + 6.6, 0.5, pale[1]); }
    for (let k = 0; k < 70; k++) {
      const a = rand() * TAU, r = LAKE + 0.98 + rand() * 0.22, s = 0.35 + rand() * 0.5, g = M.turnedX(DM.shell(), -1.2 + rand() * 0.6), v = { ...g, verts: Array.from(g.verts, (q) => q * s) };
      parts.push(M.moved(M.turnedY(v, rand() * TAU), STILL.x + Math.cos(a) * r, FLOOR + 0.05, STILL.z + Math.sin(a) * r));
    }
    return soft(M.merge(...parts));
  });
  // ---- The speakeasy's furniture, in lacquer, brass and wine velvet, each with its foot at the origin
  // A couch facing +z: a tufted back in fans of velvet, rolled arms and brass feet.
  const couch = M.cached(() => {
    const parts = [M.box({ w: 2.9, h: 0.28, d: 1.0, color: D.navy, emissive: 0.12, offset: { x: 0, y: 0.26, z: 0 } }), M.box({ w: 2.94, h: 0.035, d: 1.04, color: D.gold, emissive: 0.45, offset: { x: 0, y: 0.4, z: 0 } })];
    for (const x of [-0.72, 0.72]) parts.push(M.bevelBox({ w: 1.36, h: 0.24, d: 0.92, color: D.wine, emissive: 0.24, bevel: 0.07, offset: { x, y: 0.52, z: 0.04 } }));
    for (let k = 0; k < 9; k++) {
      const x = (k - 4) * 0.31, h = 0.95 - Math.abs(k - 4) * 0.075;
      parts.push(M.moved(M.lathe({ profile: [[0.15, 0], [0.17, h * 0.5], [0.16, h * 0.85], [0.09, h], [0.01, h * 1.04]], segments: 10, color: k % 2 ? () => "#8c374b" : () => D.wine, emissive: 0.22 }), x, 0.5, -0.42), ball(0.035, D.honey, 0.9, x, 0.5 + h * 0.62, -0.25, 6));
    }
    for (const x of [-1.42, 1.42]) parts.push(M.moved(M.turnedX(M.lathe({ profile: [[0.01, -0.48], [0.17, -0.48], [0.2, -0.4], [0.2, 0.4], [0.17, 0.48], [0.01, 0.48]], segments: 14, color: () => "#8c374b", emissive: 0.22 }), Math.PI / 2), x, 0.74, 0), M.box({ w: 0.26, h: 0.5, d: 0.96, color: D.plum, emissive: 0.18, offset: { x, y: 0.5, z: 0 } }), ball(0.08, D.honey, 0.85, x, 0.74, 0.5, 8));
    for (const x of [-1.3, 1.3]) for (const z of [-0.4, 0.4]) parts.push(M.moved(M.lathe({ profile: [[0.05, 0], [0.09, 0.06], [0.04, 0.14]], segments: 8, color: () => D.gold, emissive: 0.4 }), x, 0, z));
    return soft(M.merge(...parts));
  });
  // A loveseat facing +z: an oyster's lower shell for its seat and the upper, opened, for its back, rough and dark outside
  // and mother of pearl within, a gilt line along its wandering lip, velvet to sit on and a pearl at each arm.
  const oyster = M.cached(() => {
    const g = M.geometry(), NA = 26, NR = 7, lip = [], pearl = [rgb("#c9b3a6"), rgb("#c08f92"), rgb("#7fb0ae"), rgb("#cbbd98")];
    const at = (i, j, out) => {
      const t = i / NA * 2 - 1, s = j / NR, a = t * 1.72, wave = s * s * (0.07 * Math.sin(i * 1.15) + 0.05 * Math.sin(i * 2.3 + 1)), tall = 0.42 + 0.74 * Math.pow(Math.cos(a * 0.62), 2);
      const r = 0.94 + s * 0.2 + wave + out, x = Math.sin(a) * r * 1.16, z = -Math.cos(a) * r * 0.66 + 0.1 - s * s * 0.16 * Math.cos(a);
      return [x, 0.3 + s * tall + wave * 0.6, z];
    };
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
      const sheen = 0.5 + 0.5 * Math.sin(i * 0.5 + j * 0.9), k = Math.floor((i * 0.31 + j * 0.7) % 4);
      both(g, [at(i, j, 0), at(i + 1, j, 0), at(i + 1, j + 1, 0), at(i, j + 1, 0)], mix(pearl[k], pearl[(k + 1) % 4], sheen), 0.1);
      both(g, [at(i, j, 0.07), at(i + 1, j, 0.07), at(i + 1, j + 1, 0.07), at(i, j + 1, 0.07)], mix(rgb("#27424d"), rgb("#5d6f70"), (j % 2 ? 0.7 : 0.2) + 0.2 * Math.sin(i * 1.7)), 0.12);
      if (j === NR - 1) { both(g, [at(i, NR, 0), at(i + 1, NR, 0), at(i + 1, NR, 0.07), at(i, NR, 0.07)], rgb(D.gold), 0.45); lip.push(M.beam(...at(i, NR, 0.035), ...at(i + 1, NR, 0.035), 0.035, D.honey, 0.85)); }
    }
    for (const i of [0, NA]) for (let j = 0; j < NR; j++) both(g, [at(i, j, 0), at(i, j + 1, 0), at(i, j + 1, 0.07), at(i, j, 0.07)], rgb(D.gold), 0.4);
    const squash = (q, sx, sz) => ({ ...q, verts: Array.from(q.verts, (v, i) => i % 3 === 0 ? v * sx : i % 3 === 2 ? v * sz : v) });
    const bowl = squash(M.lathe({ profile: [[0.45, 0], [0.6, 0.06], [0.9, 0.22], [1.06, 0.38], [1.02, 0.42]], segments: 30, color: (t) => t > 0.85 ? D.gold : "#36515b", emissive: 0.16 }), 1.14, 0.72), velvet = squash(M.lathe({ profile: [[1, 0.38], [1.0, 0.5], [0.9, 0.6], [0.5, 0.64], [0.01, 0.645]], segments: 30, color: () => D.wine, emissive: 0.24 }), 1.1, 0.68);
    return soft(M.merge(g, ...lip, bowl, velvet, ...[-1, 1].map((x) => ball(0.12, "#fff0d2", 0.85, x * 1.15, 0.86, 0.28, 12)), ...[-1, 1].map((x) => M.moved(M.turnedZ(M.lathe({ profile: [[0.01, -0.2], [0.13, -0.16], [0.15, 0], [0.13, 0.16], [0.01, 0.2]], segments: 12, color: () => "#1f6f78", emissive: 0.24 }), Math.PI / 2), x * 0.62, 0.76, -0.2))));
  });
  // A pouf like a sea urchin: a low round of teal velvet ribbed in brass, a fringe of soft lit spines about its foot.
  const urchin = M.cached(() => {
    const parts = [M.lathe({ profile: [[0.3, 0], [0.46, 0.06], [0.56, 0.2], [0.54, 0.38], [0.4, 0.49], [0.2, 0.515], [0.01, 0.52]], segments: 24, color: () => "#1f6f78", emissive: 0.22 }), ball(0.06, "#fff0d2", 0.9, 0, 0.53, 0, 10)];
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, p = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r]; for (const [u, v] of [[p(0.5, 0.08), p(0.575, 0.2)], [p(0.575, 0.2), p(0.555, 0.38)], [p(0.555, 0.38), p(0.41, 0.5)], [p(0.41, 0.5), p(0.08, 0.535)]]) parts.push(M.beam(...u, ...v, 0.02, D.gold, 0.45)); }
    for (let k = 0; k < 36; k++) { const a = (k + 0.5) / 36 * TAU, up = 0.1 + (k % 3) * 0.06, r = 0.72 + (k % 2) * 0.08; parts.push(M.beam(Math.cos(a) * 0.48, up * 0.5, Math.sin(a) * 0.48, Math.cos(a) * r, up, Math.sin(a) * r, 0.022, "#7fd8c8", 0.6), ball(0.026, "#ffdf9c", 1, Math.cos(a) * r, up, Math.sin(a) * r, 5)); }
    return soft(M.merge(...parts));
  });
  // A block of light, 24 cm across: an amber cube in a bright frame. The lamp's strands end in small ones; the stalactites let these fall.
  const blockOf = (s) => { const h = s / 2, parts = [M.box({ w: s * 0.86, h: s * 0.86, d: s * 0.86, color: "#ff9a2e", emissive: 0.75 })]; for (const a of [-h, h]) for (const b of [-h, h]) parts.push(M.box({ w: s, h: s * 0.12, d: s * 0.12, color: "#ffe3a6", emissive: 1, offset: { x: 0, y: a, z: b } }), M.box({ w: s * 0.12, h: s, d: s * 0.12, color: "#ffe3a6", emissive: 1, offset: { x: a, y: 0, z: b } }), M.box({ w: s * 0.12, h: s * 0.12, d: s, color: "#ffe3a6", emissive: 1, offset: { x: a, y: b, z: 0 } })); return M.merge(...parts); };
  const lightBlock = M.cached(() => soft(blockOf(0.24)));
  // Who looks back out of the lake: a figure in a deep hood, a veil of small numbers where a face would be, painted once
  // and cut in strips the water can slide (`STRIPS`), each lying in its node's xy plane, its head toward +y.
  const IMAGE = { w: 2.3, h: 3.1 }, STRIPS = 22;
  const hooded = M.cached(() => {
    const W = 512, H = 690, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), rand = mulberry32(21);
    canvas.width = W; canvas.height = H;
    const glow = ctx.createRadialGradient(W / 2, H * 0.42, 30, W / 2, H * 0.45, W * 0.5);
    glow.addColorStop(0, "rgba(150,236,228,0.55)"); glow.addColorStop(0.6, "rgba(90,190,196,0.24)"); glow.addColorStop(1, "rgba(60,150,170,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    const shape = (pts, fill) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (let k = 1; k < pts.length; k++) ctx.bezierCurveTo(...pts[k]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const cloth = ctx.createLinearGradient(W * 0.2, 0, W * 0.8, 0);
    cloth.addColorStop(0, "#17323e"); cloth.addColorStop(0.35, "#2c5360"); cloth.addColorStop(0.55, "#1c3a47"); cloth.addColorStop(1, "#0f2530");
    // The cloak's fall from the shoulders, then the hood over it, coming to a soft point.
    shape([[W * 0.5, H * 0.34], [W * 0.72, H * 0.36, W * 0.86, H * 0.5, W * 0.9, H * 0.98], [W * 0.7, H * 1.0, W * 0.3, H * 1.0, W * 0.1, H * 0.98], [W * 0.14, H * 0.5, W * 0.28, H * 0.36, W * 0.5, H * 0.34]], cloth);
    shape([[W * 0.49, H * 0.05], [W * 0.66, H * 0.07, W * 0.76, H * 0.22, W * 0.75, H * 0.4], [W * 0.74, H * 0.5, W * 0.63, H * 0.57, W * 0.5, H * 0.58], [W * 0.37, H * 0.57, W * 0.26, H * 0.5, W * 0.25, H * 0.4], [W * 0.24, H * 0.22, W * 0.34, H * 0.07, W * 0.49, H * 0.05]], cloth);
    for (let k = 0; k < 13; k++) { const x = W * (0.16 + k * 0.057); ctx.strokeStyle = k % 2 ? "rgba(6,18,26,0.55)" : "rgba(140,200,205,0.16)"; ctx.lineWidth = 3 + rand() * 5; ctx.beginPath(); ctx.moveTo(W / 2 + (x - W / 2) * 0.45, H * 0.56); ctx.bezierCurveTo(x, H * 0.66, x, H * 0.8, x + (x - W / 2) * 0.14, H * 0.98); ctx.stroke(); }
    // Inside the hood there is only dark, and numbers drifting down it.
    ctx.save();
    ctx.beginPath(); ctx.moveTo(W * 0.5, H * 0.15); ctx.bezierCurveTo(W * 0.63, H * 0.17, W * 0.67, H * 0.29, W * 0.65, H * 0.4); ctx.bezierCurveTo(W * 0.63, H * 0.48, W * 0.57, H * 0.52, W * 0.5, H * 0.53); ctx.bezierCurveTo(W * 0.43, H * 0.52, W * 0.37, H * 0.48, W * 0.35, H * 0.4); ctx.bezierCurveTo(W * 0.33, H * 0.29, W * 0.37, H * 0.17, W * 0.5, H * 0.15); ctx.closePath();
    ctx.fillStyle = "#02080c"; ctx.fill();
    ctx.strokeStyle = "rgba(255,214,140,0.9)"; ctx.lineWidth = 5; ctx.stroke();
    ctx.clip(); ctx.font = "600 17px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
    for (let c = 0; c < 10; c++) { const head = rand(); for (let r = 0; r < 14; r++) { const fade = (r / 14 + 1 - head) % 1; ctx.fillStyle = `rgba(140,240,226,${0.08 + fade * fade * 0.5})`; ctx.fillText(rand() < 0.5 ? "0" : "1", W * 0.36 + c * 16.5, H * 0.17 + r * 19); } }
    ctx.restore();
    ctx.strokeStyle = "rgba(170,240,235,0.55)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W * 0.25, H * 0.42); ctx.bezierCurveTo(W * 0.24, H * 0.22, W * 0.34, H * 0.07, W * 0.49, H * 0.05); ctx.bezierCurveTo(W * 0.66, H * 0.07, W * 0.76, H * 0.22, W * 0.75, H * 0.42); ctx.stroke();
    // It fades into the water toward its feet.
    ctx.globalCompositeOperation = "destination-in";
    const out = ctx.createLinearGradient(0, 0, 0, H); out.addColorStop(0, "rgba(0,0,0,1)"); out.addColorStop(0.62, "rgba(0,0,0,1)"); out.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = out; ctx.fillRect(0, 0, W, H);
    const image = new Image(), asset = { width: W, height: H, load: () => image };
    image.src = canvas.toDataURL("image/png");
    return Array.from({ length: STRIPS }, (_, k) => {
      const g = M.geometry(), x = IMAGE.w / 2, y0 = -IMAGE.h / 2 + k * IMAGE.h / STRIPS, y1 = y0 + IMAGE.h / STRIPS;
      M.face(g, [[-x, y0], [x, y0], [x, y1], [-x, y1]].map(([a, b]) => M.pushVert(g, a, b, 0)), [255, 255, 255], { emissive: 1 });
      g.imageSurface = { asset, rect: [-x, -IMAGE.h / 2, IMAGE.w, IMAGE.h], cutout: true, soft: true, blend: "alpha", bright: 0.75 };
      return soft(g);
    });
  });
  // The saying let into the bank's flat top, small and quiet, three times round, read from outside the lake. It lies in
  // its node's xy plane, for the node to lay face up with +y away from the door.
  const BANK = LAKE + 0.43;
  const saying = M.cached(() => {
    const S = 1536, R = LAKE + 0.8, k = S / 2 / R, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), words = "we are all Satoshi", gap = 0.21;
    canvas.width = canvas.height = S;
    ctx.translate(S / 2, S / 2); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `italic 600 ${0.3 * k}px Georgia, serif`;
    for (let n = 0; n < 3; n++) {
      const widths = [...words].map((c) => ctx.measureText(c).width / k + 0.05), whole = widths.reduce((a, b) => a + b, 0) / BANK;
      let at = Math.PI / 2 - n * TAU / 3 + whole / 2;
      [...words].forEach((c, i) => {
        const a = at - widths[i] / BANK / 2;
        at -= widths[i] / BANK;
        ctx.save(); ctx.translate(Math.cos(a) * BANK * k, Math.sin(a) * BANK * k); ctx.rotate(a - Math.PI / 2);
        ctx.fillStyle = "rgba(4,14,20,0.85)"; ctx.fillText(c, -1.2, -1.4); ctx.fillStyle = "rgba(255,223,156,0.8)"; ctx.fillText(c, 0, 0);
        ctx.restore();
      });
      const mid = Math.PI / 2 - n * TAU / 3 - TAU / 6;
      for (const d of [-gap, 0, gap]) { ctx.beginPath(); ctx.arc(Math.cos(mid + d / BANK) * BANK * k, Math.sin(mid + d / BANK) * BANK * k, (d ? 0.025 : 0.05) * k, 0, TAU); ctx.fillStyle = "rgba(255,240,214,0.8)"; ctx.fill(); }
    }
    const image = new Image(), g = M.geometry(), N = 72, r0 = BANK - 0.24, r1 = BANK + 0.24;
    image.src = canvas.toDataURL("image/png");
    for (let j = 0; j < N; j++) { const a0 = j / N * TAU, a1 = (j + 1) / N * TAU, p = (a, r) => M.pushVert(g, Math.cos(a) * r, Math.sin(a) * r, 0); M.face(g, [p(a0, r0), p(a0, r1), p(a1, r1), p(a1, r0)], [255, 255, 255], { emissive: 1 }); }
    g.imageSurface = { asset: { width: S, height: S, load: () => image }, rect: [-R, -R, R * 2, R * 2], cutout: true, soft: true, blend: "alpha", bright: 0.35 };
    return soft(g);
  });
  // The tide line, round the cave's wall over the couches: a thin band of water lying against the rock, as `columns`
  // upright slips whose tops the scene moves, each with its fleck of foam.
  const TIDE = Object.freeze({ r: 13.45, y: FLOOR + 8.2, columns: 150 });
  const tideParts = M.cached(() => ({
    slip: soft(M.box({ w: TAU * TIDE.r / TIDE.columns * 1.04, h: 1, d: 0.1, color: "#1f6f7c", emissive: 0.34, offset: { x: 0, y: 0.5, z: 0 } })),
    foam: soft(M.box({ w: TAU * TIDE.r / TIDE.columns * 1.04, h: 0.035, d: 0.12, color: "#a9e6de", emissive: 0.7 })),
  }));
  // A low round table with a ring-and-pearl lamp and two glasses on it.
  const tableLamp = M.cached(() => soft(M.merge(
    M.lathe({ profile: [[0.34, 0], [0.3, 0.05], [0.06, 0.1], [0.05, 0.5], [0.14, 0.56]], segments: 20, color: () => D.gold, emissive: 0.34 }),
    M.lathe({ profile: [[0.5, 0.56], [0.55, 0.59], [0.52, 0.62], [0.01, 0.625]], segments: 28, color: () => D.ink, emissive: 0.16 }), M.ring({ r: 0.54, thickness: 0.018, y: 0.6, segments: 32, color: D.honey, emissive: 0.9 }),
    M.moved(DM.ringPearl(0.13, 0.016), 0, 0.82, 0), ...[-0.3, 0.3].map((x) => M.moved(coupe("#ffb35c"), x, 0.625, 0.12)))));
  // A shallow stemmed glass, `color` what is in it.
  const coupe = (color) => M.merge(M.lathe({ profile: [[0.07, 0], [0.065, 0.012], [0.012, 0.02], [0.01, 0.14], [0.05, 0.16], [0.1, 0.22]], segments: 14, color: () => "#d8f0ee", emissive: 0.4 }), M.lathe({ profile: [[0.085, 0.205], [0.01, 0.207]], segments: 14, color: () => color, emissive: 0.85 }), M.lathe({ profile: [[0.02, 0.15], [0.092, 0.205]], segments: 14, color: () => color, emissive: 0.6 }));
  // A curved band about the cave's middle, from bearing `a0` to `a1` (degrees), between two radii and two heights over
  // the floor.
  const curved = (a0, a1, r0, r1, y0, y1, color, emissive, n = 22) => {
    const g = M.geometry();
    for (let k = 0; k < n; k++) {
      const t0 = (a0 + (a1 - a0) * k / n) * RAD, t1 = (a0 + (a1 - a0) * (k + 1) / n) * RAD, c = rgb(typeof color === "function" ? color(k) : color), p = (t, q, y) => [Math.sin(t) * q, y, Math.cos(t) * q];
      both(g, [p(t0, r0, y0), p(t1, r0, y0), p(t1, r0, y1), p(t0, r0, y1)], c, emissive); both(g, [p(t0, r1, y0), p(t1, r1, y0), p(t1, r1, y1), p(t0, r1, y1)], c, emissive);
      both(g, [p(t0, r0, y1), p(t1, r0, y1), p(t1, r1, y1), p(t0, r1, y1)], c, emissive);
      if (!k) both(g, [p(t0, r0, y0), p(t0, r1, y0), p(t0, r1, y1), p(t0, r0, y1)], c, emissive); if (k === n - 1) both(g, [p(t1, r0, y0), p(t1, r1, y0), p(t1, r1, y1), p(t1, r0, y1)], c, emissive);
    }
    return g;
  };
  // The bar, about the cave's middle: a curved counter fronted in pillars of lacquer and brass, and behind it three lit
  // shelves of bottles under a stepped gilt crown.
  const MARK = Object.freeze({ at: (BAR.from + BAR.to) / 2, half: 5.4, y: 2.65, size: 0.92 });
  // A band of a round wall with its inner face alone.
  const inward = (a0, a1, q, y0, y1, color, emissive, n = 22) => {
    const g = M.geometry(), c = rgb(color), p = (k, y) => { const t = (a0 + (a1 - a0) * k / n) * RAD; return M.pushVert(g, Math.sin(t) * q, y, Math.cos(t) * q); };
    for (let k = 0; k < n; k++) M.face(g, [p(k + 1, y0), p(k, y0), p(k, y1), p(k + 1, y1)], c, { emissive });
    return g;
  };
  // The mirror behind the bottles, bent with the wall, in the frame of its middle: +z out into the room.
  const barMirror = M.cached(() => {
    const g = M.geometry(), R = 12.7, N = 30, half = (BAR.to - BAR.from - 2) / 2 * RAD, c = rgb("#9fb6c0");
    g.normals = [];
    for (let k = 0; k <= N; k++) {
      const a = -half + k / N * half * 2, x = Math.sin(a) * R, z = R - Math.cos(a) * R;
      M.pushVert(g, x, -1.38, z); M.pushVert(g, x, 1.38, z); g.normals.push(-Math.sin(a), 0, Math.cos(a), -Math.sin(a), 0, Math.cos(a));
      if (k) { const j = (k - 1) * 2; M.face(g, [j, j + 2, j + 3, j + 1], c, { emissive: 0.1 }); }
    }
    g.reflector = g.reflectorCurved = true; g.castShadow = false;
    return g;
  });
  // Bitcoin's mark raised out of the glass: a foot, a broad bevel that takes the light from the upper left, and a
  // polished face, inside a thin gilt ring.
  const barMark = M.cached(() => soft(M.merge(DM.bitcoinMark(MARK.size, DM.INKS.orange), M.moved(M.turnedX(M.ring({ r: 1.31 * MARK.size, thickness: 0.026 * MARK.size, y: 0, segments: 64, color: D.honey, emissive: 0.8 }), Math.PI / 2), 0, 0, 0.05 * MARK.size))));
  const bar = M.cached(() => {
    const { from: A, to: B, r: R, deep } = BAR, rand = mulberry32(1920), parts = [
      curved(A, B, R, R + deep, 0, 1.12, D.navy, 0.14), curved(A - 0.8, B + 0.8, R - 0.12, R + deep + 0.1, 1.12, 1.2, "#2a1c22", 0.2), curved(A - 0.8, B + 0.8, R - 0.15, R - 0.11, 1.1, 1.22, D.honey, 0.85), curved(A, B, R - 0.2, R - 0.14, 0.24, 0.3, D.gold, 0.5),
      // The back wall faces the room alone, so the mirror on it looks out past its own ends; a gilt rail closes the glass
      // top and bottom, and slim gilt fillets part it into panes.
      inward(A, B, 12.75, 0, 4.1, D.ink, 0.14), curved(A + 1, B - 1, 12.6, 12.72, 1.2, 1.26, D.gold, 0.45), curved(A + 1, B - 1, 12.6, 12.72, 4.0, 4.08, D.honey, 0.7)];
    for (const d of [A + 1, A + 7.6, A + 14.2, B - 14.2, B - 7.6, B - 1]) parts.push(curved(d - 0.12, d + 0.12, 12.62, 12.7, 1.26, 4.0, D.gold, 0.5, 1));
    for (let d = A + 1.2; d < B; d += 2.4) parts.push(curved(d, d + 0.9, R - 0.05, R, 0.1, 1.06, D.gold, 0.4, 1), curved(d + 0.3, d + 0.6, R - 0.08, R - 0.04, 0.1, 1.06, D.honey, 0.85, 1));
    for (let k = 0; k < 4; k++) parts.push(curved(A + k * 5, B - k * 5, 12.6, 12.8, 4.1 + k * 0.26, 4.32 + k * 0.26, k % 2 ? D.navy : D.gold, k % 2 ? 0.16 : 0.45));
    // Every bottle an orange of its own, from pale apricot through bitcoin's to burnt amber.
    const TINTS = ["#ffc98a", "#ffae4d", "#f7931a", "#ff8124", "#e86a12", "#c9520e", "#a63f12", "#ff9f6b"];
    for (let row = 0; row < 3; row++) {
      const y = 1.25 + row * 0.78;
      // The shelves part at the middle, either side of the mark.
      parts.push(curved(A + 1, MARK.at - MARK.half, 12.15, 12.6, y, y + 0.05, D.gold, 0.4), curved(MARK.at + MARK.half, B - 1, 12.15, 12.6, y, y + 0.05, D.gold, 0.4));
      for (let d = A + 2.4; d < B - 2; d += 1.55 + rand() * 0.6) {
        if (Math.abs(d - MARK.at) < MARK.half + 0.7) continue;
        const h = 0.3 + rand() * 0.24, w = 0.07 + rand() * 0.045, t = d * RAD, color = TINTS[Math.floor(rand() * TINTS.length)], neck = 0.025;
        parts.push(M.moved(M.lathe({ profile: [[w, 0], [w, h * 0.6], [neck, h * 0.78], [neck, h], [0.01, h * 1.02]], segments: 8, color: (u) => u > 0.82 ? D.honey : color, emissive: 0.55 }), Math.sin(t) * 12.4, y + 0.05, Math.cos(t) * 12.4));
      }
    }
    for (const d of [247, 262, 278, 293]) { const t = d * RAD; parts.push(M.moved(M.lathe({ profile: [[0.14, 0], [0.12, 0.04], [0.03, 0.07], [0.03, 0.42]], segments: 14, color: () => D.gold, emissive: 0.4 }), Math.sin(t) * (R + 0.5), 1.2, Math.cos(t) * (R + 0.5)), M.moved(M.turnedY(DM.ringPearl(0.16, 0.02), t), Math.sin(t) * (R + 0.5), 1.78, Math.cos(t) * (R + 0.5))); }
    return soft(M.merge(...parts));
  });
  const stool = M.cached(() => soft(M.merge(M.lathe({ profile: [[0.3, 0], [0.26, 0.05], [0.05, 0.1], [0.045, 0.78], [0.2, 0.84]], segments: 20, color: () => D.gold, emissive: 0.36 }), M.lathe({ profile: [[0.28, 0.84], [0.31, 0.92], [0.26, 0.98], [0.01, 1]], segments: 22, color: () => D.wine, emissive: 0.24 }), M.ring({ r: 0.19, thickness: 0.02, y: 0.34, segments: 24, color: D.honey, emissive: 0.8 }))));
  // The lamp over the lake: three rings of brass, one in another, each hung with strands of pearl that rise and fall in
  // length as a wave does.
  const pearlLamp = M.cached(() => {
    const parts = [];
    [[2.9, 34, 0], [1.95, 24, 0.5], [1, 14, 1]].forEach(([r, n, up]) => {
      parts.push(M.ring({ r, thickness: 0.06, y: up, segments: 56, color: D.gold, emissive: 0.45 }), M.ring({ r: r + 0.1, thickness: 0.02, y: up + 0.04, segments: 56, color: D.honey, emissive: 1 }));
      for (let k = 0; k < n; k++) { const a = k / n * TAU, len = 5 + Math.round(2.4 + 2.4 * Math.sin(a * 4 + up * 3)); for (let j = 0; j < len; j++) parts.push(j === len - 1 ? M.moved(M.box({ w: 0.13, h: 0.13, d: 0.13, color: "#ffb04a", emissive: 1 }), Math.cos(a) * r, up - 0.16 - j * 0.135, Math.sin(a) * r) : ball(0.05 - j * 0.0015, "#fff0dc", 0.72, Math.cos(a) * r, up - 0.14 - j * 0.135, Math.sin(a) * r, 5)); }
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; parts.push(M.beam(Math.cos(a) * r, up, Math.sin(a) * r, 0, 3.2, 0, 0.025, D.gold, 0.4)); }
    });
    return soft(M.merge(...parts, M.beam(0, 3.2, 0, 0, 7, 0, 0.05, D.gold, 0.4)));
  });
  // Brass let into the floor between the lake and the couches: rays in pairs, broad and fine, between two rings.
  const rays = M.cached(() => {
    const g = M.geometry(), y = 0.012, ray = (a, w, r0, r1, c, e) => { const p = (r, o) => [Math.sin(a) * r + Math.cos(a) * o, y, Math.cos(a) * r - Math.sin(a) * o]; both(g, [p(r0, -w), p(r0, w), p(r1, w * 1.7), p(r1, -w * 1.7)], rgb(c), e); };
    for (let k = 0; k < 36; k++) ray(k / 36 * TAU, k % 3 ? 0.018 : 0.06, 5.5, k % 3 ? 6.9 : 7.3, k % 3 ? D.honey : D.gold, k % 3 ? 0.75 : 0.42);
    return soft(M.merge(g, M.ring({ r: 5.45, thickness: 0.03, y: 0.01, segments: 72, color: D.gold, emissive: 0.45 }), M.ring({ r: 7.35, thickness: 0.03, y: 0.01, segments: 84, color: D.honey, emissive: 0.8 })));
  });
  // An idea's gilded frame, stepped out from the wall, its picture's face at z 0.06.
  // Its backing is the picture's own dark blue, which is what a mirror shows of it.
  const frameOf = M.cached(() => soft(M.merge(...[[2.5, 2.9, 0.1, D.ink, 0.14], [2.36, 2.76, 0.14, D.gold, 0.42], [2.22, 2.62, 0.18, D.navy, 0.16], [2.1, 2.48, 0.22, D.honey, 0.8], [SLAB.w - 0.36, 2.3, 0.3, "#1d3641", 0.5]].map(([w, h, d, color, emissive]) => M.box({ w, h, d, color, emissive, offset: { x: 0, y: 0, z: -0.17 } })), ...[-1, 1].map((x) => ball(0.1, "#fff0d2", 0.9, x * 1.3, 1.42, 0, 8)))));
  // The door: a bitcoin as tall as the doorway, standing on its edge, and the rail let into the floor that it rolls along,
  // whole, to the stop at its end. Every other money in the hall comes apart; this one moves aside.
  const DOOR = Object.freeze({ R: 2.16, out: 0.52, roll: 4.4 });
  const door = M.cached(() => ({
    coin: soft(DM.bitcoinCoin(DOOR.R)),
    rail: soft(M.merge(...[-0.13, 0.13].map((z) => M.box({ w: DOOR.roll + 2.5, h: 0.1, d: 0.05, color: D.gold, emissive: 0.34, offset: { x: DOOR.roll / 2 + 0.1, y: 0.07, z } })), M.box({ w: DOOR.roll + 2.5, h: 0.05, d: 0.2, color: D.navy, emissive: 0.1, offset: { x: DOOR.roll / 2 + 0.1, y: 0.045, z: 0 } }),
      ...[-1.15, DOOR.roll + 1.35].map((x) => M.merge(M.box({ w: 0.16, h: 0.34, d: 0.42, color: D.navy, emissive: 0.12, offset: { x, y: 0.17, z: 0 } }), M.box({ w: 0.2, h: 0.04, d: 0.46, color: D.gold, emissive: 0.36, offset: { x, y: 0.35, z: 0 } }), ball(0.09, "#fff0d2", 0.95, x, 0.45, 0, 12)))))
  }));
  // A bubble for each swarm of them: the renderer draws one swarm a geometry, so the swimmer's own is not shared.
  const bubbles = M.cached(() => ({ spring: { ...DM.bubble() }, breath: { ...DM.bubble() } }));
  const bow = M.cached(() => { const g = M.geometry(); for (const s of [-1, 1]) both(g, [[0, 0.05, 0], [s * 0.42, 0.22, 0.02], [s * 0.42, -0.22, 0.02], [0, -0.05, 0]], rgb(D.honey), 0.5); return soft(M.merge(g, ball(0.09, "#fff0d2", 0.95, 0, 0, 0.03, 8))); });
  const bottle = M.cached(() => ["#ffae4d", "#f7931a", "#c9520e"].map((c) => soft(M.lathe({ profile: [[0.14, -0.3], [0.14, 0.08], [0.05, 0.22], [0.05, 0.42], [0.01, 0.43]], segments: 10, color: (u) => u > 0.8 ? D.honey : c, emissive: 0.6 }))));
  // The bar's drinks, hard money every one, each with a word about it.
  const DRINKS = Object.freeze([
    { name: "Genesis Fizz", color: "#ffc98a", say: "Genesis Fizz · the first ever poured. Every glass since points back to the one before it" },
    { name: "Satoshi Sour", color: "#ffae4d", say: "Satoshi Sour · nobody knows who invented it, and it’s better that way" },
    { name: "Stack Sats Spritz", color: "#ff9a2e", say: "Stack Sats Spritz · served a sip at a time. One hundred million sips make a whole one" },
    { name: "Halving Highball", color: "#f7931a", say: "Halving Highball · every four years or so, they pour half as much" },
    { name: "Proof of Work Punch", color: "#e86a12", say: "Proof of Work Punch · shaken for ten minutes. Hard to make, easy to check" },
    { name: "Cold Storage Cooler", color: "#ffb98f", say: "Cold Storage Cooler · served on ice. Whoever holds the key holds the drink" },
    { name: "Lightning Lemonade", color: "#ffd07a", say: "Lightning Lemonade · it’s in your hand before you’ve finished asking" },
    { name: "HODL Toddy", color: "#c9520e", say: "HODL Toddy · warm, slow and patient. Best finished years from now" },
    { name: "Hard Money Mule", color: "#ff8124", say: "Hard Money Mule · stubborn. Nobody can water it down" },
    { name: "The Twenty-One", color: "#ffa033", say: "The Twenty-One · house special. Only 21 million will ever be poured" }
  ]);
  const glasses = M.cached(() => DRINKS.map((d) => { const g = coupe(d.color), v = { ...g, verts: Array.from(g.verts, (q) => q * 1.2) }; return soft(v); }));
  const MENU = { title: "Hard Money, Soft Drinks", mark: "◉", pages: [["What’s on tonight", "Tap the bar for a drink. The octopus chooses, and every glass comes with a word about sound money."], ...DRINKS.map((d) => [d.name, d.say.split(" · ")[1].replace(/^./, (c) => c.toUpperCase()) + "."]), ["House rules", "Verify your own glass. Nobody runs a tab, because nobody here prints money. Be kind to new plebs: you were one."]] };

  // ---- The Hall's two tablets ----------------------------------------------------------------------------------------
  // What the Hall of Broken Money is and why the question matters, and how money got here. `face` is what is carved on
  // each, its pages what the board dialog tells in full.
  const TABLETS = Object.freeze([
    { head: "Why ask, What is money?", sub: "four things to know before you strike one", rows: [["I", "You trade hours of your life", "It is how you are paid for them"], ["II", "You trust it to hold them", "Until the day you need them back"], ["III", "Someone can make more", "Every new one thins the rest"], ["IV", "So strike each, and listen", "The longest note is the hardest money"]], pages: [
      ["This hall", "Every money here was trusted once. Each hangs over its own pool. Swim in, or tap it, to hear its note. A long one stands for a money that was hard to make more of, a short one for a money that was easy."],
      ["Why ask?", "You trade hours of your life for money. Then you trust it to hold those hours until you need them. Few people are ever asked what it is, or who can make more of it."],
      ["What breaks money", "Money breaks when someone can make more of it cheaply. Shells by the boatload. Beads by the shipload. Coins with their edges shaved. Paper from a press."],
      ["Who pays", "New money buys things before prices rise. By the time it reaches you, your savings buy less. Nothing was taken from your pocket, and yet something is missing."],
      ["Try it", "Ring all seven. Then pull the Printer’s lever and ring them again. Ask which note you would save your life’s work in."]
    ] },
    { head: "A short history of money", sub: "five moneys, and what became of them", rows: [["Before coins", "Shells and beads", "Until ships brought more"], ["About 600 BC", "Stamped coins", "Until rulers clipped them"], ["About 1000", "Paper notes", "A promise of something real"], ["1971", "The promise ends", "No gold stands behind the dollar"], ["2009", "Bitcoin", "A money nobody can print"]], pages: [
      ["Before coins", "People gave, owed and swapped. Then they settled on things that were hard to get and easy to count: shells, beads, salt, cattle, stones."],
      ["Coins", "About 600 BC, in Lydia, in what is now Turkey, metal was stamped so nobody had to weigh it. Trust moved from the metal to the stamp."],
      ["Clipped", "Rome’s silver coin began almost pure. Over about two hundred years, emperors mixed in more and more cheap metal, until hardly any silver was left."],
      ["Paper", "China used paper money about a thousand years ago, and more than once printed too much of it. Europe followed later, with notes that stood for gold."],
      ["1971", "The United States stopped swapping dollars for gold. Since then, most of the world’s money has been a promise with nothing behind it but the one who makes it."],
      ["2009", "Bitcoin began: a limit of 21 million, checked by everyone and changed by no one alone. For the first time, the question had a new answer to try."]
    ] }
  ]);
  // Each a tall case of midnight lacquer: a stepped plinth, fluted gold columns, an arched head with a scallop in it, and
  // on its face a gold line down which its rows are strung, each with a medallion (`medals`), the history's holding the
  // money itself and the other's a numeral.
  const STELE = Object.freeze({ w: 3, h: 3.98, y: 2.51, line: -1.02 }), rowY = (n, k) => STELE.y + STELE.h / 2 - 0.96 - (k + 0.5) * (STELE.h - 1.28) / n;
  const stele = M.cached(() => {
    const gold = D.gold, box = (w, h, d, color, x, y, z, emissive) => M.box({ w, h, d, color, emissive, offset: { x, y, z } }), parts = [box(3.9, 0.16, 1.1, "#0e2c38", 0, 0.08, 0, 0.12), box(3.96, 0.04, 1.16, gold, 0, 0.18, 0, 0.36), box(3.6, 0.24, 0.86, "#123744", 0, 0.32, 0, 0.12), box(3.66, 0.04, 0.92, D.honey, 0, 0.46, 0, 0.5), box(3.2, 4.1, 0.34, "#0c2632", 0, 2.5, -0.02, 0.1)];
    const top = 4.56, g = M.geometry(), N = 40, at = (k, q) => { const a = k / N * Math.PI; return [Math.cos(a) * 1.72 * q, top + Math.sin(a) * 1.02 * q]; };
    for (let k = 0; k < N; k++) {
      const p = at(k, 1), q = at(k + 1, 1), o = at(k, 0.9), e = at(k + 1, 0.9), ray = Math.floor(k / 2) % 2;
      for (const z of [0.16, -0.2]) both(g, [[0, top, z], [...o, z], [...e, z]], rgb(ray ? "#174a57" : "#0f3440"), 0.2);
      both(g, [[...o, 0.22], [...p, 0.24], [...q, 0.24], [...e, 0.22]], rgb(D.honey), 0.42); both(g, [[...p, 0.24], [...p, -0.24], [...q, -0.24], [...q, 0.24]], rgb(gold), 0.3); both(g, [[...o, 0.22], [...o, 0.16], [...e, 0.16], [...e, 0.22]], rgb(gold), 0.3);
    }
    // The scallop, its ribs fanned from a pearl.
    for (let k = 0; k < 44; k++) { const s = (n, q) => { const a = Math.PI * (0.05 + 0.9 * n / 44), r = q * (0.68 + 0.04 * Math.abs(Math.sin(n / 4 * Math.PI))); return [Math.cos(a) * r, top + 0.08 + Math.sin(a) * r, 0.2 + 0.16 * Math.sin(q * 2.5) + 0.04 * Math.abs(Math.sin(n / 4 * Math.PI)) * q]; }, c = rgb(["#a56c22", "#ffe9b4", "#e3ab4c", "#b87f2c"][k % 4]); both(g, [s(k, 0), s(k, 0.5), s(k + 1, 0.5)], c, 0.32); both(g, [s(k, 0.5), s(k, 1), s(k + 1, 1), s(k + 1, 0.5)], c, 0.36); }
    parts.push(g, ball(0.12, "#fff0d2", 0.95, 0, top + 0.12, 0.4, 16), ball(0.13, "#fff0d2", 0.95, 0, top + 1.2, 0, 14), M.moved(M.ring({ r: 0.1, thickness: 0.025, y: 1.06, segments: 20, color: D.honey, emissive: 0.6 }), 0, top, 0), box(3.7, 0.12, 0.6, gold, 0, top - 0.02, 0, 0.36), box(3.6, 0.05, 0.54, D.honey, 0, top + 0.06, 0, 0.5));
    for (const s of [-1, 1]) {
      const c = M.geometry();
      for (let k = 0; k < 24; k++) { const p = (n, y) => { const a = n / 24 * TAU, r = n % 2 ? 0.125 : 0.155; return [Math.cos(a) * r, y, Math.sin(a) * r]; }; both(c, [p(k, 0.7), p(k + 1, 0.7), p(k + 1, 4.25), p(k, 4.25)], rgb(["#ffdf9c", "#b87f2c", "#d99a34"][k % 3]), 0.3); }
      parts.push(M.moved(M.merge(c, M.lathe({ profile: [[0.24, 0.48], [0.24, 0.56], [0.19, 0.6], [0.2, 0.66], [0.15, 0.72]], segments: 18, color: () => gold, emissive: 0.34 }), M.lathe({ profile: [[0.15, 4.22], [0.2, 4.28], [0.18, 4.34], [0.25, 4.44], [0.25, 4.52]], segments: 18, color: () => gold, emissive: 0.34 })), s * 1.68, 0, 0.12), ball(0.14, "#fff0d2", 0.95, s * 1.78, 4.78, 0.02, 14));
    }
    return soft(M.merge(...parts));
  });
  const tabletFace = (t) => panel(STELE.w, STELE.h, 300, (ctx, W, H) => {
    const g = ctx.createRadialGradient(W / 2, H * 0.4, W * 0.1, W / 2, H * 0.5, H * 0.75), u = W / STELE.w, history = t.rows.length > 4;
    g.addColorStop(0, "#0a2430"); g.addColorStop(1, "#041219");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Fine scales, as on a shell, hardly there.
    ctx.strokeStyle = "rgba(159,233,226,0.05)"; ctx.lineWidth = 1.5;
    for (let y = 0; y < H + 60; y += 26) for (let x = (y / 26 % 2) * 26; x < W + 52; x += 52) { ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI); ctx.stroke(); }
    const frame = (d, w, c) => { const n = u * 0.16; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(d + n, d); ctx.lineTo(W - d - n, d); ctx.lineTo(W - d - n, d + n); ctx.lineTo(W - d, d + n); ctx.lineTo(W - d, H - d - n); ctx.lineTo(W - d - n, H - d - n); ctx.lineTo(W - d - n, H - d); ctx.lineTo(d + n, H - d); ctx.lineTo(d + n, H - d - n); ctx.lineTo(d, H - d - n); ctx.lineTo(d, d + n); ctx.lineTo(d + n, d + n); ctx.closePath(); ctx.stroke(); };
    frame(u * 0.07, 7, "#cf9d50"); frame(u * 0.115, 2, "#ffdf9c");
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
    const gilded = (y, h) => { const q = ctx.createLinearGradient(0, y - h, 0, y); q.addColorStop(0, "#fff3cf"); q.addColorStop(0.5, "#f0c46c"); q.addColorStop(1, "#c48a34"); return q; };
    const fit = (text, size, style, width) => { let q = size * u; do { ctx.font = `${style} ${q}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`; q *= 0.97; } while (ctx.measureText(text).width > width * u); return q; };
    let q = fit(t.head, 0.27, "600", 2.46);
    ctx.fillStyle = gilded(u * 0.5, q); ctx.fillText(t.head, W / 2, u * 0.5);
    fit(t.sub, 0.135, "italic 400", 2.3); ctx.fillStyle = "#a9dcd8"; ctx.fillText(t.sub, W / 2, u * 0.71);
    ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 2.5;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(W / 2 + s * u * 0.12, u * 0.86); ctx.lineTo(W / 2 + s * u * 1.1, u * 0.86); ctx.stroke(); }
    ctx.fillStyle = "#ffdf9c"; ctx.beginPath(); ctx.moveTo(W / 2, u * 0.81); ctx.lineTo(W / 2 + u * 0.05, u * 0.86); ctx.lineTo(W / 2, u * 0.91); ctx.lineTo(W / 2 - u * 0.05, u * 0.86); ctx.fill();
    const n = t.rows.length, px = (STELE.line + STELE.w / 2) * u, py = (k) => (STELE.y + STELE.h / 2 - rowY(n, k)) * u;
    ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(px, py(0)); ctx.lineTo(px, py(n - 1)); ctx.stroke();
    ctx.textAlign = "left";
    t.rows.forEach(([when, what, why], k) => {
      const x = px + u * 0.38, y = py(k), last = history && k === n - 1;
      if (history) { fit(when.toUpperCase(), 0.092, "700", 1.9); ctx.fillStyle = last ? "#ffb04a" : "#d8a552"; ctx.fillText(when.toUpperCase(), x, y - u * 0.135); }
      const size = fit(what, history ? 0.195 : 0.215, "600", 1.8), at = y + u * (history ? 0.05 : 0.0);
      ctx.fillStyle = last ? "#ffc46b" : "#fff4dc"; ctx.fillText(what, x, at + (history ? 0 : size * 0.1));
      fit(why, history ? 0.125 : 0.14, "italic 400", 1.8); ctx.fillStyle = "#a9dcd8"; ctx.fillText(why, x, at + u * (history ? 0.155 : 0.25));
    });
    ctx.textAlign = "center"; fit("tap to read on", 0.105, "italic 400", 1); ctx.fillStyle = "#cf9d50"; ctx.fillText("tap to read on", W / 2, H - u * 0.2);
  }, 0.9);
  // The medallions, each about the origin and facing +z: a pearled gold ring on dark enamel (`ring`) and what it holds.
  const medals = M.cached(() => {
    const face = (g) => M.turnedX(g, Math.PI / 2), R = 0.265, ring = M.merge(face(M.lathe({ profile: [[0.01, 0.015], [R, 0.015], [R, 0.05], [R + 0.022, 0.07], [R + 0.05, 0.05], [R + 0.05, 0]].reverse(), segments: 40, color: (t) => t > 0.7 ? "#0a2029" : t > 0.3 ? D.honey : D.gold, emissive: 0.34 })), ...Array.from({ length: 24 }, (_, k) => ball(0.014, "#fff0d2", 0.8, Math.sin(k / 24 * TAU) * (R - 0.022), Math.cos(k / 24 * TAU) * (R - 0.022), 0.03, 6)));
    const sizedBy = (g, k) => ({ ...g, verts: Array.from(g.verts, (v) => v * k) }), link = M.geometry(), parts = [];
    // A chain's link, broken through, its halves drawn apart.
    for (const s of [-1, 1]) parts.push(M.moved(M.tube({ path: (t) => { const a = (t - 0.5) * 2.5 + (s > 0 ? 0 : Math.PI); return { x: Math.cos(a) * 0.1, y: Math.sin(a) * 0.15, z: 0 }; }, radius: () => 0.03, rings: 18, segments: 8, colorFn: (t) => t < 0.06 || t > 0.94 ? "#ff7a3a" : "#e3ab4c", emissive: 0.36 }), s * 0.035, s * 0.03, 0.06));
    const note = DM.bill(0.4), struckCoin = DM.struck(0.185, "#a9b2bf", "#4d5766", "#8e99a8");
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < struckCoin.verts.length; i += 3) { lo = Math.min(lo, struckCoin.verts[i]); hi = Math.max(hi, struckCoin.verts[i]); }
    const COIN = -(lo + hi) / 2;
    return { ring: soft(ring), items: [
      [soft(M.moved(M.turnedZ(sizedBy(DM.cowrieShell(26, 40), 0.18), -0.25), 0, 0, 0.09))],
      [soft(M.moved(struckCoin, 0, COIN, 0.05))],
      [note, { x: 0, y: 0, z: 0.075 }, { x: 0, y: 0, z: 0.16 }],
      [soft(M.merge(link, ...parts))],
      [soft(M.moved(DM.bitcoinCoin(0.2), 0, 0, 0.06))]
    ], numerals: ["I", "II", "III", "IV"].map((text) => panel(0.36, 0.36, 400, (ctx, W, H) => { ctx.fillStyle = "#0a2029"; ctx.fillRect(0, 0, W, H); const g = ctx.createLinearGradient(0, H * 0.2, 0, H * 0.8); g.addColorStop(0, "#fff3cf"); g.addColorStop(1, "#c48a34"); ctx.fillStyle = g; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `600 ${H * 0.62}px "Palatino Linotype", Palatino, Georgia, serif`; ctx.fillText(text, W / 2, H * 0.53); }, 0.85)) };
  });
  const offerings = M.cached(() => {
    const set = [DM.shell, DM.bead, DM.rai, () => DM.struck(0.16, "#f2f5fa", "#aab3c2", "#dfe5ee"), () => DM.struck(0.16, "#f2c45a", "#c4861a", "#e8b23e")], parts = [], rand = mulberry32(50);
    for (let k = 0; k < 17; k++) { const a = (k - 8) * 0.17, r = 1.95 + (k % 2) * 0.14; parts.push(M.moved(M.turnedY(set[k % 5](), rand() * TAU), Math.sin(a) * r, 0.27, Math.cos(a) * r)); }
    return soft(M.merge(...parts));
  });
  // A candle on the lake: its wax on a little raft of shell, a dark wick, and the bright heart of the flame on it, a slim
  // drop. Round the heart stand two soft pictures turned to the eye: the flame's body, clear and blue at its foot, pale
  // within and one of `FLAMES`' oranges at its edge, and the hue its light makes in the water.
  const FLAMES = ["#ff7a18", "#f7931a", "#f2560e", "#ffac3c", "#ff9030"];
  const softPicture = (w, h, at, bright) => {
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    canvas.width = w; canvas.height = h;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = at((x + 0.5) / w * 2 - 1, 1 - (y + 0.5) / h), o = (y * w + x) * 4; img.data[o] = q[0]; img.data[o + 1] = q[1]; img.data[o + 2] = q[2]; img.data[o + 3] = clamp(q[3], 0, 1) * 255; }
    ctx.putImageData(img, 0, 0);
    const image = new Image(), g = M.panel({ tilesX: 1, tilesY: 1, color: "#000000" });
    image.src = canvas.toDataURL("image/png");
    g.castShadow = false;
    g.imageSurface = { asset: { width: w, height: h, load: () => image }, rect: [-0.5, -0.5, 1, 1], cutout: true, soft: true, blend: "add", bright };
    return g;
  };
  const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const candle = M.cached(() => ({
    wax: soft(M.merge(M.lathe({ profile: [[0.16, 0], [0.19, 0.05], [0.08, 0.06], [0.078, 0.2], [0.075, 0.3], [0.05, 0.31], [0.01, 0.29]], segments: 14, color: (t) => t < 0.3 ? "#9a7a58" : t < 0.62 ? D.pearl : "#ffcf94", emissive: 0.26 }), M.lathe({ profile: [[0.007, 0.28], [0.006, 0.35]], segments: 5, color: () => "#2a1710", emissive: 0.1 }))),
    heart: soft(M.lathe({ profile: [[0.003, 0.345], [0.018, 0.37], [0.026, 0.4], [0.022, 0.45], [0.011, 0.51], [0.002, 0.56]], segments: 12, color: (t) => t < 0.25 ? "#ff9a30" : "#ffe2a0", emissive: 0.8 })),
    // `u` runs -1 to 1 across, `v` 0 to 1 up the picture, which is 0.3 m wide and 0.5 m tall.
    bodies: FLAMES.map((hex) => {
      const hue = rgb(hex);
      return softPicture(96, 160, (u, v) => {
        // A drop: round at the foot, widest a quarter of the way up, drawn out to a point.
        const t = clamp((v - 0.1) / 0.8, 0, 1), wide = 0.62 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.52)), 1.15) + 0.001, d = Math.abs(u) / wide;
        const inside = v < 0.1 || v > 0.9 ? 0 : 1 - ease(0.45, 1.12, d), core = 1 - ease(0, 0.6, d), up = ease(0.12, 0.42, t);
        const blue = (1 - ease(0.02, 0.2, t)) * 0.75, pale = core * up;
        const c = [0, 1, 2].map((i) => { const body = hue[i] + ([255, 206, 112][i] - hue[i]) * pale; return body + ([70, 120, 255][i] - body) * blue; });
        return [...c, inside * (0.35 + 0.65 * up) * (1 - 0.35 * ease(0.7, 1, t))];
      }, 0.3);
    }),
    hues: FLAMES.map((hex) => {
      const hue = rgb(hex);
      return softPicture(96, 96, (u, v) => {
        const d = Math.hypot(u, v * 2 - 1), near = Math.exp(-d * d * 14), far = Math.pow(Math.max(0, 1 - d), 2.2), ring = Math.exp(-(((d - 0.62) / 0.11) ** 2)) * 0.1;
        return [hue[0], hue[1] * (0.74 + 0.2 * near), hue[2] * 0.7, near * 0.4 + far * 0.62 + ring * ease(1, 0.8, d)];
      }, 0.12);
    })
  }));
  // The whitepaper's ideas, in this game's own words, with the part of the paper each comes from and what is carved.
  const IDEAS = Object.freeze([
    { head: "No one in the middle", part: "1 · Introduction", draw: "pair", pages: [["No one in the middle", "Paying online used to need a company in the middle to say yes. The paper asks for proof instead of trust, so two people can deal with each other directly."]] },
    { head: "A chain of signatures", part: "2 · Transactions", draw: "chain", pages: [["A chain of signatures", "A coin here is not a thing but a history. Each owner signs it over to the next, and anyone can follow the signatures back."], ["Spent only once", "Signatures alone can't show a coin wasn't also signed to someone else. For that, everyone must agree which payment came first."]] },
    { head: "One order of time", part: "3 · Timestamp Server", draw: "time", pages: [["One order of time", "Payments are gathered into blocks, and each block carries the mark of the one before. Change the past and every mark after it breaks."]] },
    { head: "Work you can check", part: "4 · Proof-of-Work", draw: "work", pages: [["Work you can check", "To add a block, a computer must find a number by trying, over and over. It is hard to find and takes a moment to check."], ["Ten minutes", "As more computers join, the puzzle gets harder, so blocks keep coming about every ten minutes."]] },
    { head: "The longest chain", part: "5 · Network", draw: "long", pages: [["The longest chain", "When two histories compete, everyone follows the one with the most work in it. No vote is called and nobody is in charge."]] },
    { head: "Paid to be honest", part: "6 · Incentive", draw: "coin", pages: [["Paid to be honest", "Whoever finds a block is paid in new coins and fees. Playing by the rules earns more than breaking them."]] },
    { head: "A branch is enough", part: "8 · Simplified Payment Verification", draw: "tree", pages: [["A branch is enough", "Payments in a block are folded together in pairs, up to a single mark. To check one payment you need its branch, not the whole tree."]] },
    { head: "Keys, not names", part: "10 · Privacy", draw: "key", pages: [["Keys, not names", "Everyone can see that a payment happened, but not who made it. The record shows keys, and a fresh key can be used each time."], ["The empty seat", "Whoever wrote this paper signed it with a made-up name, and then left. The idea went on without them."]] }
  ]);
  const DRAW = {
    pair: (c) => { c.ring(-0.55, 0, 0.3); c.ring(0.55, 0, 0.3); c.line(-0.25, 0, 0.25, 0); },
    chain: (c) => { for (let k = 0; k < 4; k++) c.oval(-0.66 + k * 0.44, 0, 0.3, 0.17); },
    time: (c) => { c.ring(0, 0, 0.6); c.line(0, 0, 0, 0.42); c.line(0, 0, 0.28, -0.12); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; c.line(Math.sin(a) * 0.5, Math.cos(a) * 0.5, Math.sin(a) * 0.57, Math.cos(a) * 0.57); } },
    work: (c) => { for (let k = 0; k < 5; k++) c.line(-0.6 + k * 0.1, -0.5 + k * 0.22, 0.6 - k * 0.1, -0.5 + k * 0.22); c.line(0, 0.4, 0, 0.66); c.ring(0, 0.6, 0.06); c.line(-0.6, -0.5, -0.2, 0.38); c.line(0.6, -0.5, 0.2, 0.38); },
    long: (c) => { for (let k = 0; k < 5; k++) c.box(-0.72 + k * 0.36, 0.14, 0.12); for (let k = 0; k < 4; k++) c.line(-0.6 + k * 0.36, 0.14, -0.48 + k * 0.36, 0.14); c.box(0, -0.36, 0.12); c.line(-0.3, 0.02, -0.12, -0.3); },
    coin: (c) => { c.ring(0, 0, 0.56); c.ring(0, 0, 0.46); c.ring(0, 0, 0.14); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; c.line(Math.cos(a) * 0.2, Math.sin(a) * 0.2, Math.cos(a) * 0.4, Math.sin(a) * 0.4); } },
    tree: (c) => { const row = (n, y) => Array.from({ length: n }, (_, k) => [(k - (n - 1) / 2) * 1.4 / n, y]); const L = [row(8, -0.5), row(4, -0.15), row(2, 0.2), row(1, 0.55)]; L.forEach((r, j) => r.forEach(([x, y], k) => { c.box(x, y, 0.05); if (j < 3) { const [px, py] = L[j + 1][k >> 1]; c.line(x, y + 0.05, px, py - 0.05); } })); },
    key: (c) => { c.ring(-0.4, 0, 0.26); c.ring(-0.4, 0, 0.1); c.line(-0.14, 0, 0.66, 0); c.line(0.66, 0, 0.66, -0.2); c.line(0.46, 0, 0.46, -0.16); }
  };
  const carving = (idea) => panel(SLAB.w - 0.36, 2.3, 240, (ctx, W, H) => {
    ctx.fillStyle = "#1d3641"; ctx.fillRect(0, 0, W, H);
    const s = W * 0.4, cx = W / 2, cy = H * 0.34;
    // Cut twice: a shadow on the upper edge, then the lit groove.
    for (const [color, o, w] of [["#0a1a22", -2, 9], ["#ffdf9c", 1, 5]]) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round";
      const X = (x) => cx + x * s + o, Y = (y) => cy - y * s + o, path = (f) => { ctx.beginPath(); f(); ctx.stroke(); };
      DRAW[idea.draw]({
        line: (x0, y0, x1, y1) => path(() => { ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(x1), Y(y1)); }),
        ring: (x, y, r) => path(() => ctx.arc(X(x), Y(y), r * s, 0, TAU)), oval: (x, y, a, b) => path(() => ctx.ellipse(X(x), Y(y), a * s, b * s, 0, 0, TAU)),
        box: (x, y, r) => path(() => ctx.rect(X(x) - r * s, Y(y) - r * s, r * 2 * s, r * 2 * s))
      });
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const words = (text, y, size, color, weight) => { do { ctx.font = `${weight} ${size}px Georgia, serif`; size *= 0.95; } while (ctx.measureText(text).width > W * 0.9); ctx.fillStyle = "#0a1a22"; ctx.fillText(text, W / 2 - 1.5, y - 1.5); ctx.fillStyle = color; ctx.fillText(text, W / 2, y); };
    words(idea.head, H * 0.74, H * 0.1, "#ffdf9c", 700);
    words(idea.part, H * 0.88, H * 0.055, "#efe0c6", 500);
  }, 0.75);
  const still = M.cached(() => {
    const c = cave(STILL, [{ axis: "z", sign: 1, y: LINK.y, r: LINK.r + 0.5 }, { axis: "x", sign: 1, y: PASSAGE.y, r: PASSAGE.r + 0.5 }], "#40362f", "#94795e", 4);
    const lake = M.geometry(), N = 56;
    for (let k = 0; k < N; k++) { const a0 = k / N * TAU, a1 = (k + 1) / N * TAU; both(lake, [[0, 0, 0], [Math.cos(a0) * LAKE, 0, Math.sin(a0) * LAKE], [Math.cos(a1) * LAKE, 0, Math.sin(a1) * LAKE]], rgb("#061820"), 0.3); }
    const rim = M.merge(M.lathe({ profile: [[LAKE + 0.86, 0], [LAKE + 0.83, 0.24], [LAKE + 0.75, 0.3], [LAKE + 0.1, 0.3], [LAKE - 0.05, 0.1]], segments: 72, color: () => D.slate, emissive: 0.12 }), M.ring({ r: LAKE + 0.76, thickness: 0.026, y: 0.3, segments: 72, color: D.honey, emissive: 0.85 }));
    return { ...c, lake: soft(lake), rim: soft(rim), gloss: DM.glossDisc(0, 0, LAKE - 0.05, null, 0.75), ripple: ripple() };
  });
  const ripple = () => { const g = M.geometry(); for (let k = 0; k < 80; k++) { const a0 = k / 80 * TAU, a1 = (k + 1) / 80 * TAU, p = (a, r) => [Math.cos(a) * r, 0, Math.sin(a) * r]; both(g, [p(a0, 0.975), p(a1, 0.975), p(a1, 1), p(a0, 1)], rgb("#ffdf9c"), 1); } g.glass = 0.5; g.lightBeam = 1; return soft(g); };
  const passage = M.cached(() => {
    const glass = M.geometry();
    // The glass itself is clear: only the long streaks of light that run down it show.
    for (const [a, w] of [[1.9, 0.07], [2.15, 0.02], [1.1, 0.04], [0.15, 0.02], [3, 0.03], [4.1, 0.02], [5.3, 0.03]]) {
      const p = (t, x) => [x, PASSAGE.y + Math.sin(t) * PASSAGE.r, STILL.z + Math.cos(t) * PASSAGE.r];
      both(glass, [p(a - w, PASSAGE.mouth), p(a + w, PASSAGE.mouth), p(a + w, PASSAGE.hatch), p(a - w, PASSAGE.hatch)], rgb("#bff4ee"), 0.9);
    }
    glass.glass = 0.16; glass.lightBeam = 1;
    // The sea floor under the passage, out to where the water closes it off.
    const sand = M.geometry(), NX = 26, NZ = 36, sx = (i) => 8 + i * 2.1, sz = (j) => STILL.z - 45 + j * 2.5, sy = (x, z) => -54 + Math.sin(x * 0.21) * 1.1 + Math.cos(z * 0.17 + x * 0.06) * 1.6;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = sx(i), z = sz(j);
      both(sand, [[x, sy(x, z), z], [sx(i + 1), sy(sx(i + 1), z), z], [sx(i + 1), sy(sx(i + 1), sz(j + 1)), sz(j + 1)], [x, sy(x, sz(j + 1)), sz(j + 1)]], mix(rgb("#154b5e"), rgb("#4b8a8d"), 0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.1)), 0.16);
    }
    const ribs = [], hoop = (x, w, c, e, r = PASSAGE.r) => ribs.push(M.moved(M.turnedZ(M.ring({ r, thickness: w, y: 0, segments: 40, color: c, emissive: e }), Math.PI / 2), x, PASSAGE.y, STILL.z));
    for (let x = PASSAGE.mouth + 3.2; x < PASSAGE.hatch - 1; x += 4.1) { hoop(x, 0.1, D.gold, 0.36); hoop(x + 0.16, 0.03, D.honey, 0.9, PASSAGE.r - 0.05); }
    // Rails the length of the tunnel, and pearls along its foot to swim by.
    for (const a of [-0.5, 0.5, Math.PI - 0.5, Math.PI + 0.5]) ribs.push(M.beam(PASSAGE.mouth, PASSAGE.y + Math.sin(a) * PASSAGE.r, STILL.z + Math.cos(a) * PASSAGE.r, PASSAGE.hatch, PASSAGE.y + Math.sin(a) * PASSAGE.r, STILL.z + Math.cos(a) * PASSAGE.r, 0.07, D.bronze, 0.3));
    for (let x = PASSAGE.mouth + 2; x < PASSAGE.hatch; x += 2.05) ribs.push(ball(0.09, "#fff0d2", 0.95, x, PASSAGE.y - PASSAGE.r + 0.12, STILL.z, 8));
    const llen = LINK.front - LINK.back, link = M.moved(M.turnedX(tubeOf(LINK.r + 0.04, llen, D.navy, 0.14, 32), Math.PI / 2), 0, LINK.y, (LINK.front + LINK.back) / 2);
    const bands = [];
    for (let z = LINK.front - 1.4; z > LINK.back + 1; z -= 1.8) bands.push(M.moved(M.turnedX(M.ring({ r: LINK.r, thickness: 0.05, y: 0, segments: 36, color: D.gold, emissive: 0.4 }), Math.PI / 2), 0, LINK.y, z));
    const doors = [M.moved(arch(LINK.r), 0, LINK.y, LINK.front), M.moved(arch(LINK.r), 0, LINK.y, LINK.back), ...[[PASSAGE.front, -1], [PASSAGE.back, 1], [PASSAGE.hatch, -1]].map(([x, way]) => M.moved(M.turnedY(arch(PASSAGE.r), way * Math.PI / 2), x, PASSAGE.y, STILL.z))];
    return { sand: soft(sand), sandAt: sy, glass: soft(glass), ribs: soft(M.merge(...ribs)), link: soft(link), doors: soft(M.merge(...doors, ...bands)) };
  });
  // The caves' outsides, as the passage sees them: a reef cliff over each, facing the water alone, which hides the room
  // in it. `way` is the side its mouth is on. The last cave's wears a gilt arch; the Grotto's is a cleft in the rock under
  // a fringe of dripstone, with nothing to say what lies behind it.
  const crag = (c, R, way, inner, seed, low, high) => {
    const g = M.geometry(), NA = 60, NT = 17, rand = mulberry32(seed), a0 = rgb(low), a1 = rgb(high), hole = PASSAGE.r + 0.05, grid = [], from = Math.asin(hole / R);
    for (let j = 0; j <= NT; j++) for (let i = 0; i < NA; i++) {
      const free = j > 1 && j < NT ? 1 : 0, a = (i + (j % 2) * 0.5 + free * (rand() - 0.5) * 0.5) / NA * TAU, t = from + Math.pow((j + free * (rand() - 0.5) * 0.4) / NT, 1.25) * (1.75 - from);
      const n = 0.5 + 0.28 * Math.sin(a * 4 + seed + Math.sin(t * 6) * 1.2) + 0.22 * Math.sin(a * 9 - t * 11 + seed), q = R + (j ? (0.25 + n * 0.075 * R) * Math.min(1, j / 3) : 0);
      const rough = j && j < 3 ? 0.08 * Math.sin(a * 7 + j) : 0;
      grid.push({ p: [c.x + way * Math.cos(t) * q, PASSAGE.y + Math.sin(a) * Math.sin(t) * q * (1 + rough), STILL.z + Math.cos(a) * Math.sin(t) * q * (1 + rough)], n });
    }
    const tri = (u, v, w) => {
      // Open where the way in from the Hall runs through it, which whoever stands before the rolled-back door looks down.
      if ([u, v, w].some(({ p }) => p[2] > STILL.z + 8) && Math.hypot((u.p[0] + v.p[0] + w.p[0]) / 3, (u.p[1] + v.p[1] + w.p[1]) / 3 - LINK.y) < LINK.r + 1.5) return;
      const [p, q, o] = [u.p, v.p, w.p], e = [0, 1, 2].map((i) => q[i] - p[i]), f = [0, 1, 2].map((i) => o[i] - p[i]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const turn = m[0] * (p[0] - c.x) + m[1] * (p[1] - PASSAGE.y) + m[2] * (p[2] - STILL.z) < 0, n = (u.n + v.n + w.n) / 3, bed = 0.5 + 0.5 * Math.sin(p[1] * 1.3 + Math.sin(p[2] * 0.4) * 1.4);
      M.face(g, (turn ? [p, o, q] : [p, q, o]).map((x) => M.pushVert(g, ...x)), mix(mix(a0, a1, n * 0.75 + rand() * 0.2), rgb("#8fa08f"), bed * n * 0.35), { emissive: 0.09 + n * 0.07 });
    };
    for (let j = 0; j < NT; j++) for (let i = 0; i < NA; i++) { const at = (u, v) => grid[v * NA + u % NA], p = at(i, j), q = at(i + 1, j), u = at(i, j + 1), v = at(i + 1, j + 1); if (j % 2) { tri(p, q, v); tri(p, v, u); } else { tri(p, q, u); tri(q, v, u); } }
    // The throat, from the cliff's face in to the room.
    const throat = M.geometry(), NX = 7, x0 = c.x + way * Math.cos(from) * R, ring = (i, j) => { const a = (i % 40 + (j % 2) * 0.5) / 40 * TAU, k = hole + (j % NX ? 0.14 * Math.sin(a * 5 + j * 1.7) - 0.12 * Math.abs(Math.sin(a * 11 + j)) : 0.06); return [x0 + (j ? 0 : way * 0.12) + (inner - x0) * j / NX, PASSAGE.y + Math.sin(a) * k, STILL.z + Math.cos(a) * k]; };
    for (let j = 0; j < NX; j++) for (let i = 0; i < 40; i++) both(throat, [ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j + 1)], mix(a0, a1, 0.25 + rand() * 0.45), 0.1);
    const out = M.merge(g, throat);
    out.castShadow = false;
    return out;
  };
  const cliffs = M.cached(() => {
    const rand = mulberry32(515), fringe = [];
    for (let k = 0; k < 15; k++) { const a = Math.PI / 2 + (k / 14 - 0.5) * 2.1, y = PASSAGE.y + Math.sin(a) * 2.95, z = STILL.z + Math.cos(a) * 2.95; fringe.push(DM.spike(PASSAGE.mouth - 0.35 + rand() * 0.5, z, y + 0.6, y - 0.25 - rand() * 0.85, 0.15 + rand() * 0.14, ["#7d9493", "#66868b", "#978c7f"][k % 3])); }
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k / 6 - 0.5) * 2, y = PASSAGE.y + Math.sin(a) * 2.95, z = STILL.z + Math.cos(a) * 2.95; if (Math.abs(a + Math.PI / 2) > 0.3) fringe.push(DM.spike(PASSAGE.mouth - 0.1 + rand() * 0.4, z, y - 0.5, y + 0.25 + rand() * 0.5, 0.15 + rand() * 0.1, "#66868b")); }
    return { grotto: crag(STILL, 18.4, 1, PASSAGE.front + 0.1, 3, "#16323a", "#5a7470"), landing: crag(LANDING, 10.1, -1, PASSAGE.back - 0.1, 8, "#12303b", "#4b7a7e"), fringe: soft(M.merge(...fringe)) };
  });
  // The curtain in the Grotto's mouth, hung from the origin down -y: three strings of scallops, whelks and pearls for the
  // water's side, close enough together to hide what lies behind, and a string of brass and pearls for the room's.
  const strands = M.cached(() => ({
    shells: [["#e2cdb2", "#d99a84", "#b9685f"], ["#e6d6b8", "#cda565", "#a8743a"], ["#cfe0da", "#7fb9b1", "#d7a594"]].map((tones, v) => {
      const g = M.geometry(), rand = mulberry32(60 + v), parts = [];
      // A scallop in the curtain's own plane, ribbed, a little cupped, its hinge uppermost.
      const scallop = (y, q, color, turn) => {
        const c = rgb(color), N = 9, at = (k, t) => { const a = -Math.PI / 2 + (k / N - 0.5) * 2.5 + turn, w = q * t * (1 + 0.07 * Math.cos((k / N - 0.5) * 2.5)); return [0.07 * Math.sin(t * Math.PI) + (k % 2 ? 0.025 : 0) * t, y + Math.sin(a) * w, Math.cos(a) * w]; };
        for (let k = 0; k < N; k++) { both(g, [at(k, 0), at(k, 0.55), at(k + 1, 0.55)], mix(c, rgb("#fff6e6"), 0.2), 0.09); both(g, [at(k, 0.55), at(k, 1), at(k + 1, 1), at(k + 1, 0.55)], mix(c, rgb(k % 2 ? "#8d5f55" : "#fff6e6"), k % 2 ? 0.2 : 0.12), 0.07); }
      };
      let y = -0.12 - v * 0.1;
      for (let k = 0; y > -4.9; k++) {
        const kind = (k + v) % 4;
        if (kind === 0 || kind === 2) { const q = 0.25 + rand() * 0.09; scallop(y, q, tones[(k >> 1) % 3], (rand() - 0.5) * 0.4); y -= q + 0.06; }
        else if (kind === 1) { for (let n = 0; n < 3; n++) { parts.push(ball(n === 1 ? 0.07 : 0.048, "#fff0d2", 0.42, 0, y - 0.05, 0, 6)); y -= 0.11; } y -= 0.02; }
        else { parts.push(M.moved(M.turnedZ(M.lathe({ profile: [[0.01, -0.15], [0.04, -0.1], [0.05, -0.06], [0.085, 0], [0.07, 0.04], [0.06, 0.06], [0.05, 0.1], [0.01, 0.15]], segments: 7, color: (t) => tones[Math.floor(t * 6) % 3], emissive: 0.08 }), 0.2), 0, y - 0.15, 0)); y -= 0.34; }
      }
      parts.push(g, M.beam(0, 0, 0, 0, -4.9, 0, 0.012, D.honey, 0.4));
      const out = soft(M.merge(...parts));
      out.castShadow = false;
      return out;
    }),
    beads: soft(M.merge(...Array.from({ length: 30 }, (_, k) => k % 5 === 4 ? M.box({ w: 0.09, h: 0.09, d: 0.09, color: "#f7931a", emissive: 0.7, offset: { x: 0, y: -0.1 - k * 0.165, z: 0 } }) : ball(k % 5 === 2 ? 0.06 : 0.035, k % 5 === 2 ? "#fff0d2" : D.gold, k % 5 === 2 ? 0.9 : 0.45, 0, -0.1 - k * 0.165, 0, 8))))
  }));
  // The last cave: the round window onto the Lounge, a warm room seen through water, and the Tribe's Wall.
  const landing = M.cached(() => {
    const c = cave(LANDING, [{ axis: "x", sign: -1, y: PASSAGE.y, r: PASSAGE.r + 0.4 }], "#12303b", "#3c6f75", 4);
    const view = M.geometry(), N = 48, R = LOUNGE.r, W = 512, canvas = document.createElement("canvas");
    canvas.width = canvas.height = W;
    const ctx = canvas.getContext("2d"), g = ctx.createLinearGradient(0, 0, 0, W);
    g.addColorStop(0, "#0d2c38"); g.addColorStop(0.55, "#3f5a55"); g.addColorStop(0.72, "#8a5a3a"); g.addColorStop(1, "#1d2a30");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
    const rand = mulberry32(67);
    const glow = (x, y, r, color) => { const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, "rgba(255,200,120,0)"); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    for (let k = 0; k < 9; k++) glow(40 + rand() * 430, 120 + rand() * 170, 40 + rand() * 60, "rgba(255,214,140,0.75)");
    // Guests at the glass, looking out: heads and shoulders against the light, no one in particular.
    ctx.fillStyle = "#14252c";
    for (const [x, s] of [[110, 1], [200, 0.82], [318, 1.08], [412, 0.9]]) { ctx.beginPath(); ctx.roundRect(x - 27 * s, 322 - 60 * s, 54 * s, 60 * s, 16 * s); ctx.roundRect(x - 46 * s, 328, 92 * s, 220, 30 * s); ctx.fill(); }
    for (let k = 0; k < 26; k++) { ctx.strokeStyle = `rgba(170,240,235,${0.05 + rand() * 0.1})`; ctx.lineWidth = 2 + rand() * 4; const y = rand() * W; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(W / 3, y + 24, W / 1.5, y - 24, W, y + 8); ctx.stroke(); }
    for (let k = 0; k < N; k++) { const a0 = k / N * TAU, a1 = (k + 1) / N * TAU; both(view, [[0, 0, 0], [Math.cos(a0) * R, Math.sin(a0) * R, 0], [Math.cos(a1) * R, Math.sin(a1) * R, 0]], [255, 255, 255], 0.95); }
    view.imageSurface = { canvas, version: 1, rect: [-R, -R, R * 2, R * 2], smooth: true };
    return { ...c, view: soft(view), frame: soft(arch(R)) };
  });
  const diveRing = M.cached(() => soft(M.merge(M.ring({ r: DIVE.r, thickness: 0.16, y: 0, segments: 56, color: D.gold, emissive: 0.5 }), M.ring({ r: DIVE.r + 0.5, thickness: 0.05, y: 0, segments: 56, color: D.honey, emissive: 1 }))));
  // The garden's corals, a metre tall and full grown: branching fingers with lit tips, in three colourings.
  const buds = M.cached(() => [["#9c4a58", "#ffd9c4"], ["#c08a52", "#ffdf9c"], ["#2f8c8f", "#cdf3ec"]].map(([low, tip], v) => {
    const rand = mulberry32(144 + v), parts = [], a = rgb(low), b = rgb(tip);
    const grow = (x, y, z, len, yaw, tilt, r, depth) => {
      const at = (t) => ({ x: x + Math.sin(tilt) * Math.cos(yaw) * len * t, y: y + Math.cos(tilt) * len * t, z: z + Math.sin(tilt) * Math.sin(yaw) * len * t }), e = at(1);
      parts.push(M.tube({ path: at, radius: (t) => r * (1 - t * 0.3), rings: 3, segments: 6, colorFn: (t) => t > 0.8 && depth === 1 ? tip : low, emissive: 0.12 }));
      if (depth === 1) { parts.push(ball(r * 0.95, tip, 0.8, e.x, e.y, e.z, 6)); return; }
      for (let k = 0; k < 3; k++) grow(e.x, e.y, e.z, len * 0.7, yaw + k * 2.1 + rand() * 0.6, 0.3 + rand() * 0.4, r * 0.7, depth - 1);
    };
    for (let k = 0; k < 3; k++) grow(0, 0, 0, 0.36 + rand() * 0.1, k * 2.1 + v, 0.35, 0.085, 3);
    return soft(M.merge(...parts));
  }));
  const PLOTS = Array.from({ length: DAY }, (_, k) => {
    const side = k < DAY / 2 ? -1 : 1, j = side < 0 ? k : DAY - 1 - k, r = mulberry32(k + 900), z = 24 - j * 0.6;
    return { x: STONE.x + Math.sin(z * 0.12) * 1.5 + side * (5.2 + r() * 2.6), z, turn: r() * TAU };
  });
  // A sign that is part of a doorway's surround (`arch`, its opening `r`): a band of enamel bent over its crown between
  // the brass rings, `half` radians to each side, its words set round the curve and a pearl in gold closing each end.
  // `lines` are `[words, their size, how far up the band]`, in metres, their colour and the space let in between letters.
  const archSign = (r, half, lines) => {
    const lo = r + 0.44, hi = r + 1.24, ppm = 300, W = 2 * hi * Math.sin(half) + 0.1, base = lo * Math.cos(half) - 0.1, H = hi + 0.05 - base, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    canvas.width = Math.round(W * ppm); canvas.height = Math.round(H * ppm);
    // Metres from the doorway's middle, y up.
    const X = canvas.width / 2, Y = (hi + 0.05) * ppm, arc = (q, w, c, e = half) => { ctx.strokeStyle = c; ctx.lineWidth = w * ppm; ctx.beginPath(); ctx.arc(X, Y, q * ppm, -Math.PI / 2 - e, -Math.PI / 2 + e); ctx.stroke(); };
    const enamel = ctx.createRadialGradient(X, Y, lo * ppm, X, Y, hi * ppm);
    enamel.addColorStop(0, "#071b25"); enamel.addColorStop(0.5, "#114250"); enamel.addColorStop(1, "#0a2732");
    ctx.fillStyle = enamel; ctx.fillRect(0, 0, canvas.width, canvas.height);
    arc(lo + 0.05, 0.026, D.gold); arc(hi - 0.05, 0.026, D.gold); arc(lo + 0.085, 0.008, D.honey); arc(hi - 0.085, 0.008, D.honey);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const [text, size, up, color, track] of lines) {
      const q = lo + up, letters = Array.from(text);
      ctx.font = `600 ${size * ppm}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`; ctx.fillStyle = color;
      const wide = letters.map((c) => ctx.measureText(c).width / ppm + track), whole = wide.reduce((a, b) => a + b, 0) - track;
      let at = -whole / 2;
      letters.forEach((c, k) => { const a = (at + (wide[k] - track) / 2) / q; ctx.save(); ctx.translate(X + Math.sin(a) * q * ppm, Y - Math.cos(a) * q * ppm); ctx.rotate(a); ctx.fillText(c, 0, 0); ctx.restore(); at += wide[k]; });
    }
    const face = M.geometry(), trim = M.geometry(), N = 40, p = (k, q, z = 0) => { const a = (k / N * 2 - 1) * half; return [Math.sin(a) * q, Math.cos(a) * q, z]; };
    for (let k = 0; k < N; k++) {
      both(face, [p(k, lo), p(k + 1, lo), p(k + 1, hi), p(k, hi)], [255, 255, 255], 0.88);
      for (const q of [lo, hi]) both(trim, [p(k, q, -0.1), p(k + 1, q, -0.1), p(k + 1, q, 0.012), p(k, q, 0.012)], rgb(D.gold), 0.4);
    }
    face.imageSurface = { canvas, version: 1, rect: [-W / 2, base, W, H], smooth: true };
    const mid = (lo + hi) / 2, ends = [-1, 1].flatMap((s) => { const x = Math.sin(half) * mid * s, y = Math.cos(half) * mid; return [M.moved(M.turnedX(M.lathe({ profile: [[0.01, 0.08], [0.2, 0.08], [0.24, 0.1], [0.36, 0.08], [0.4, 0.03], [0.4, -0.08]].reverse(), segments: 32, color: (t) => t > 0.65 ? D.navy : t > 0.45 ? D.honey : D.gold, emissive: 0.4 }), Math.PI / 2), x, y, 0), ball(0.15, "#fff0d2", 0.95, x, y, 0.14, 16)]; });
    return { face: soft(face), trim: soft(M.merge(trim, ...ends)) };
  };
  const signs = M.cached(() => ({
    still: archSign(LINK.r, 0.8, [["The Plebs’ Grotto", 0.37, 0.49, D.honey, 0.02], ["ring Bitcoin, and the door opens", 0.14, 0.2, "#bfe9e4", 0.014]]),
    passage: archSign(PASSAGE.r, 0.66, [["Whale Passage", 0.4, 0.49, D.honey, 0.035], ["follow the whales", 0.15, 0.2, "#bfe9e4", 0.022]]),
    wall: gilt(3.2, 0.7, [["The Tribe’s Wall", 0.42, 0.5]], 420),
    lounge: gilt(3.2, 0.7, [["Aquarium Window", 0.4, 0.5]], 420),
    bar: gilt(3.2, 0.7, [["Hard Money, Soft Drinks", 0.39, 0.5]], 420),
    reserved: gilt(1.05, 0.32, [["Reserved", 0.46, 0.5]], 240)
  }));

  // ---- The Tribe's Wall ----------------------------------------------------------------------------------------------
  // The last marks left in this browser, newest first: whose Ooga, the block the sea had reached and the day. Kept here
  // alone, checked on load; a wall every visitor shares needs the site's backend.
  const KEY = "ooga-deep-wall", KEPT = 24;
  const loadMarks = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(list) ? list.filter((m) => m && typeof m.name === "string" && m.name.length <= 40 && Number.isInteger(m.height) && m.height >= 0 && /^\d{4}-\d\d-\d\d$/.test(m.day)).slice(0, KEPT) : [];
    } catch { return []; }
  };
  // The wall is a great scallop carved in the rock: a half round of nine flutes spread from a pearl at its hinge, and on
  // it the marks, each in a medallion, in four arcs of three, five, seven and nine. The shell grows as a shell does: the
  // newest mark lies nearest the hinge, the oldest out at the edge. In its own frame the hinge is at the origin.
  const FAN = Object.freeze({ R: 4.15, lobes: 9, disc: 0.41 });
  const SLOTS = [3, 5, 7, 9].flatMap((n, row) => Array.from({ length: n }, (_, k) => ({ row, off: Math.abs(k - (n - 1) / 2) + k * 0.01, a: (10 + 160 * k / (n - 1)) * RAD, r: 1.1 + row * 0.86 })))
    .sort((p, q) => p.row - q.row || p.off - q.off).map((c) => ({ x: Math.cos(c.a) * c.r, y: Math.sin(c.a) * c.r }));
  const edgeOf = (a) => FAN.R + 0.2 * Math.pow(Math.abs(Math.sin(a * FAN.lobes)), 0.6);
  const dishOf = (a, t) => 0.02 + 0.1 * t * Math.abs(Math.sin(a * FAN.lobes)) + 0.1 * t * t;
  const fan = M.cached(() => {
    const g = M.geometry(), NA = 90, NR = 9, p = (i, j) => { const a = i / NA * Math.PI, t = j / NR, q = edgeOf(a) * t; return [Math.cos(a) * q, Math.sin(a) * q, dishOf(a, t)]; };
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) both(g, j ? [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)] : [p(i, 0), p(i, 1), p(i + 1, 1)], [255, 255, 255], 0.72);
    for (const c of SLOTS) for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, b = (k + 1) / 24 * TAU, q = (t) => [c.x + Math.cos(t) * FAN.disc, c.y + Math.sin(t) * FAN.disc, 0.27]; both(g, [[c.x, c.y, 0.27], q(a), q(b)], [255, 255, 255], 0.85); }
    const W = 2 * (FAN.R + 0.25), H = FAN.R + 0.3, ppm = 230, canvas = document.createElement("canvas");
    canvas.width = Math.round(W * ppm); canvas.height = Math.round(H * ppm);
    g.imageSurface = { canvas, version: 1, rect: [-W / 2, -0.05, W, H], smooth: true };
    g.castShadow = false;
    // What stands proud of the shell: its gilt edge, a fillet down each flute, a ring and a bead to each medallion, the
    // hinge and its pearl.
    const line = (path, w, color, emissive, rings = 24) => M.tube({ path, radius: w, rings, segments: 6, colorFn: () => color, emissive }), parts = [];
    parts.push(line((t) => { const a = t * Math.PI, q = edgeOf(a); return { x: Math.cos(a) * q, y: Math.sin(a) * q, z: dishOf(a, 1) }; }, () => 0.085, D.gold, 0.32, 108), line((t) => { const a = t * Math.PI, q = edgeOf(a) - 0.17; return { x: Math.cos(a) * q, y: Math.sin(a) * q, z: dishOf(a, 0.96) + 0.02 }; }, () => 0.024, D.honey, 0.9, 108));
    for (let k = 0; k <= FAN.lobes; k++) { const a = k / FAN.lobes * Math.PI; parts.push(line((t) => { const q = 0.5 + t * (FAN.R - 0.5); return { x: Math.cos(a) * q, y: Math.sin(a) * q + (k % FAN.lobes ? 0 : 0.02), z: dishOf(a, q / FAN.R) + 0.03 }; }, (t) => 0.02 + t * 0.03, D.gold, 0.42, 10)); }
    for (const c of SLOTS) for (const [q, w, z, color, e] of [[FAN.disc + 0.03, 0.045, 0.26, D.gold, 0.3], [FAN.disc - 0.05, 0.012, 0.285, D.honey, 0.6]]) parts.push(line((t) => ({ x: c.x + Math.cos(t * TAU) * q, y: c.y + Math.sin(t * TAU) * q, z }), () => w, color, e, 28));
    for (const [q, z, color, e] of [[0.62, 0.12, D.gold, 0.42], [0.5, 0.2, D.honey, 0.9]]) parts.push(line((t) => ({ x: Math.cos(t * TAU) * q, y: Math.sin(t * TAU) * q * 0.94, z }), () => 0.05, color, e, 40));
    parts.push(M.moved(M.turnedX(M.lathe({ profile: [[0.6, 0], [0.58, 0.1], [0.36, 0.14], [0.01, 0.14]], segments: 36, color: () => D.navy, emissive: 0.16 }), Math.PI / 2), 0, 0, 0.04), ball(0.34, "#fff0d2", 0.95, 0, 0, 0.3, 20));
    const trim = M.merge(...parts);
    trim.castShadow = false;
    return { face: g, trim: soft(trim) };
  });
  // The rock the shell is cut from: flowstone folded out of the cave's wall to its edge, a ledge of it at the foot for
  // candles, dripstone over the brow and gold in its cracks.
  const alcove = M.cached(() => {
    const g = M.geometry(), NA = 76, NR = 8, rand = mulberry32(404), low = rgb("#12303b"), high = rgb("#3c6f75"), pale = rgb("#cdbf9f"), from = -0.16, span = Math.PI + 0.32, grid = [];
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const a = from + (i + (j && j < NR ? (rand() - 0.5) * 0.5 : 0)) / NA * span, t = j / NR, fold = 0.5 + 0.5 * Math.sin(a * 15 + Math.sin(t * 4 + a * 3) * 1.3), q = edgeOf(clamp(a, 0, Math.PI)) + 0.03 + t * 1.75 + (j ? (fold - 0.5) * 0.28 : 0);
      grid.push({ p: [Math.cos(a) * q, Math.sin(a) * q, 0.14 + Math.sin(Math.min(1, t * 2.4) * Math.PI / 2) * 0.5 * (0.5 + fold * 0.7) - Math.pow(t, 1.7) * 3.1], k: fold * (1 - t * 0.6) });
    }
    const tri = (...v) => { const k = (v[0].k + v[1].k + v[2].k) / 3, y = v[0].p[1], bed = 0.5 + 0.5 * Math.sin(y * 3.1 + v[0].p[0]); both(g, v.map((q) => q.p), mix(mix(low, high, 0.25 + bed * 0.45 + rand() * 0.2), pale, clamp(k - 0.42, 0, 1) * 1.25), 0.08 + k * 0.12); };
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const p = grid[j * (NA + 1) + i], q = grid[j * (NA + 1) + i + 1], u = grid[(j + 1) * (NA + 1) + i], v = grid[(j + 1) * (NA + 1) + i + 1]; if ((i + j) % 2) { tri(p, q, v); tri(p, v, u); } else { tri(p, q, u); tri(q, v, u); } }
    const ledge = M.lathe({ profile: [[5.5, -1.1], [5.2, -0.72], [4.75, -0.56], [4.7, -0.34], [4.3, -0.24], [0.01, -0.2]], segments: 40, color: (t) => t > 0.7 ? "#5f7f7d" : t > 0.35 ? "#3d676c" : "#24494f", emissive: 0.08 });
    for (let i = 0; i < ledge.verts.length; i += 3) { const a = Math.atan2(ledge.verts[i + 2], ledge.verts[i]), w = 1 + 0.035 * Math.sin(a * 9) + 0.025 * Math.sin(a * 17 + ledge.verts[i + 1] * 4); ledge.verts[i] *= w; ledge.verts[i + 2] *= 0.27 * w; }
    const parts = [g, M.moved(ledge, 0, 0, 0.1)];
    for (let k = 0; k < 11; k++) { const a = (0.2 + k / 10 * 0.6) * Math.PI, q = edgeOf(a) + 0.5 + rand() * 0.5, y = Math.sin(a) * q; if (Math.abs(a - Math.PI / 2) < 0.42) continue; parts.push(DM.spike(Math.cos(a) * q, 0.55 + rand() * 0.2, y + 0.5, y - 0.45 - rand() * 0.8, 0.1 + rand() * 0.1, k % 2 ? "#8ea79f" : "#b7a98a")); }
    for (const x of [-4.9, -4.35, 4.4, 4.95]) parts.push(DM.spike(x, 0.5 + rand() * 0.3, -0.9, 0.35 + rand() * 1.1, 0.2 + rand() * 0.1, x < 0 ? "#b7a98a" : "#8ea79f"));
    for (let k = 0; k < 6; k++) { const a0 = 0.25 + k / 5 * 2.65, b = rand() * 6; parts.push(M.tube({ path: (t) => { const a = a0 + Math.sin(t * 6 + b) * 0.06, q = edgeOf(clamp(a, 0, Math.PI)) + 0.1 + t * 1.1; return { x: Math.cos(a) * q, y: Math.sin(a) * q, z: 0.24 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 0.62 - t * t * 1.1 }; }, radius: (t) => 0.045 * (1.1 - t * 0.7), rings: 14, segments: 5, colorFn: () => "#f2b04c", emissive: 0.7 })); }
    const out = M.merge(...parts);
    out.castShadow = false;
    return out;
  });
  const paintWall = (geometry, marks) => {
    const { canvas, rect } = geometry.imageSurface, ctx = canvas.getContext("2d"), m = canvas.width / rect[2], X = (x) => (x - rect[0]) * m, Y = (y) => canvas.height - (y - rect[1]) * m;
    // The shell itself: polished dark nacre, each flute lit down its middle, in growth lines, warming toward the hinge.
    ctx.fillStyle = "#0c2731"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let k = 0; k < FAN.lobes; k++) for (let i = 0; i < 10; i++) {
      const a0 = (k + i / 10) / FAN.lobes * Math.PI, a1 = (k + (i + 1.1) / 10) / FAN.lobes * Math.PI, lit = Math.sin((i + 0.5) / 10 * Math.PI), far = (FAN.R + 0.3) * m, q = ctx.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), far), c = (u, v, w) => `rgb(${Math.round(u * (0.45 + lit * 0.55))},${Math.round(v * (0.45 + lit * 0.55))},${Math.round(w * (0.45 + lit * 0.55))})`;
      q.addColorStop(0, c(150, 104, 92)); q.addColorStop(0.28, c(58, 100, 106)); q.addColorStop(0.7, c(34, 92, 102)); q.addColorStop(1, c(112, 150, 142));
      ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.arc(X(0), Y(0), far, -a1, -a0); ctx.fill();
    }
    for (let k = 0; k < 26; k++) { ctx.strokeStyle = k % 3 ? "rgba(6,22,30,0.2)" : "rgba(255,226,180,0.16)"; ctx.lineWidth = k % 3 ? 3 : 2; ctx.beginPath(); ctx.arc(X(0), Y(0), (0.7 + k * 0.142) * m, -Math.PI, 0); ctx.stroke(); }
    const R = FAN.disc * m;
    SLOTS.forEach((c, k) => {
      const x = X(c.x), y = Y(c.y), mark = marks[k], q = ctx.createRadialGradient(x, y - R * 0.3, R * 0.1, x, y, R);
      q.addColorStop(0, mark ? "#2a5a66" : "#143843"); q.addColorStop(1, mark ? "#0f2e39" : "#0b2530");
      ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, R * 1.03, 0, TAU); ctx.fill();
      if (!mark) {
        // A place kept: one small pearl.
        const g = ctx.createRadialGradient(x - R * 0.04, y - R * 0.05, 0, x, y, R * 0.13); g.addColorStop(0, "rgba(255,244,222,0.85)"); g.addColorStop(1, "rgba(190,170,140,0.25)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 0.13, 0, TAU); ctx.fill();
        return;
      }
      // Each Ooga's own sign, told by its name: a ring and pearl with its own number of rays and ripples.
      const seed = fnv1a(mark.name), cy = y - R * 0.3, r = R * 0.22, rays = 3 + seed % 6, inner = (seed >> 4) % 3;
      ctx.strokeStyle = ["#ffdf9c", "#9fe9e2", "#ffb9a4", "#efe0c6"][(seed >> 7) % 4]; ctx.lineWidth = R * 0.045; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.stroke();
      for (let j = 0; j < rays; j++) { const a = j / rays * TAU - Math.PI / 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3); ctx.lineTo(x + Math.cos(a) * r * 1.7, cy + Math.sin(a) * r * 1.7); ctx.stroke(); }
      if (inner) { ctx.beginPath(); ctx.arc(x, cy, r * 0.6, inner === 1 ? 0 : Math.PI, TAU); ctx.stroke(); }
      ctx.fillStyle = "#efe0c6"; ctx.beginPath(); ctx.arc(x, cy, r * 0.24, 0, TAU); ctx.fill();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      let size = R * 0.29;
      do { ctx.font = `700 ${size}px Georgia, serif`; size *= 0.94; } while (ctx.measureText(mark.name).width > R * 1.6);
      ctx.fillText(mark.name, x, y + R * 0.31);
      ctx.fillStyle = "#9fd6d2"; ctx.font = `500 ${R * 0.17}px Georgia, serif`;
      ctx.fillText(mark.height ? `block ${mark.height.toLocaleString("en-US")}` : mark.day, x, y + R * 0.6);
    });
    geometry.imageSurface.version++;
  };

  const today = () => new Date().toISOString().slice(0, 10);
  // Turns `node` against its parent's own turn, read from the parent's last world matrix, so it stands level in the world.
  const upright = (node, parent) => {
    const m = parent.world, q = node.quaternion || (node.quaternion = new Float32Array([0, 0, 0, 1]));
    if (!m) return;
    const sx = Math.hypot(m[0], m[1], m[2]) || 1, sy = Math.hypot(m[4], m[5], m[6]) || 1, sz = Math.hypot(m[8], m[9], m[10]) || 1;
    const a = m[0] / sx, e = m[5] / sy, i = m[10] / sz, w = Math.sqrt(Math.max(1e-6, 1 + a + e + i)) / 2;
    let x = (m[6] / sy - m[9] / sz) / (4 * w), y = (m[8] / sz - m[2] / sx) / (4 * w), z = (m[1] / sx - m[4] / sy) / (4 * w), n = Math.hypot(x, y, z, w);
    // Near a half turn this form loses its footing; the last good turn is kept.
    if (w < 0.05) return;
    q[0] = -x / n; q[1] = -y / n; q[2] = -z / n; q[3] = w / n;
  };
  const create = ({ root, pick, hud, renderer, camera, bells }) => {
    const add = (geometry, position, rotation, parent = root) => { const n = createNode({ geometry, ...(position && { position }), ...(rotation && { rotation }) }); addChild(parent, n); return n; };
    const S = still(), P = passage(), L = landing(), SG = signs();
    for (const g of [S.wall, S.floor, P.sand, P.glass, P.ribs, P.link, P.doors, L.wall, L.floor]) add(g);
    // ---- The quiet grotto: the lake, its candles, the shrine and the stones
    const at = { x: STILL.x, y: FLOOR, z: STILL.z }, lake = add(S.lake, { ...at, y: FLOOR + 0.2 });
    add(S.rim, at);
    pick(lake, { kind: "brine" }, 1.6);
    const mirror = renderer.kind === "canvas2d" ? null : createNode({ geometry: S.gloss, position: { x: STILL.x, y: FLOOR + 0.24, z: STILL.z }, rotation: { x: -Math.PI / 2, y: 0, z: 0 }, sightHidden: true });
    if (mirror) addChild(root, mirror);
    add(rays(), at);
    // The reserved booth at the back: a seat nobody takes before a rai stone, light in its hole, what was left at its
    // foot, and the spring.
    const booth = { x: at.x, y: FLOOR, z: at.z - 10.4 }, SEAT = DM.seat(), chair = createNode({ position: booth });
    for (const geometry of [SEAT.step, SEAT.chair, SEAT.laptop]) pick(add(geometry, null, null, chair), { kind: "keeper" });
    const running = add(SEAT.screen, { x: 0, y: SEAT.at.y, z: SEAT.at.z }, { x: SEAT.at.lean, y: 0, z: 0 }, chair);
    pick(running, { kind: "keeper" });
    pick(add(SG.reserved, { x: 0, y: 0.75, z: 2.5 }, { x: -0.35, y: 0, z: 0 }, chair), { kind: "keeper" });
    addChild(root, chair);
    const halo = createNode({ position: { x: booth.x, y: FLOOR + 3.1, z: booth.z - 1.75 } }), altar = add(DM.raiStone(), null, null, halo), shine = add(ball(0.62, "#ffe9bd", 1, 0, 0, 0, 20), null, null, halo);
    const collar = add(DM.rim(), null, null, halo);
    altar.scale.x = altar.scale.y = altar.scale.z = collar.scale.x = collar.scale.y = collar.scale.z = 0.25; shine.scale.z = 0.18;
    addChild(root, halo);
    pick(altar, { kind: "shrine" }); pick(shine, { kind: "shrine" });
    pick(add(offerings(), booth), { kind: "offering" });
    add(grown());
    // The couches, each with its table, and over each an idea in its frame.
    COUCHES.forEach((c, k) => {
      const turn = { x: 0, y: c.a + Math.PI, z: 0 };
      pick(add(couch(), { x: c.x, y: FLOOR, z: c.z }, turn), { kind: "niche", index: k });
      add(tableLamp(), { x: STILL.x + Math.sin(c.a) * 11, y: FLOOR, z: STILL.z + Math.cos(c.a) * 11 }, turn);
      const hung = createNode({ position: { x: STILL.x + Math.sin(c.a) * 13.75, y: FLOOR + 3.35, z: STILL.z + Math.cos(c.a) * 13.75 }, rotation: { x: 0.06, y: c.a + Math.PI, z: 0 } });
      pick(add(frameOf(), null, null, hung), { kind: "idea", index: k });
      pick(add(carving(IDEAS[k]), { x: 0, y: 0, z: 0 }, null, hung), { kind: "idea", index: k });
      addChild(root, hung);
    });
    LAKESIDE.forEach((c, k) => pick(add(c.pouf ? urchin() : oyster(), { x: c.x, y: FLOOR, z: c.z }, { x: 0, y: c.a + Math.PI, z: 0 }), { kind: "niche", index: COUCHES.length + k }));
    add(saying(), { x: STILL.x, y: FLOOR + 0.312, z: STILL.z }, { x: -Math.PI / 2, y: 0, z: 0 }).sightHidden = true;
    const other = createNode({ position: { x: STILL.x, y: FLOOR + 0.27, z: STILL.z }, rotation: { x: -Math.PI / 2, y: 0, z: 0 }, visible: false }), strips = hooded().map((g) => { const n = add(g, { x: 0, y: 0, z: 0 }, null, other); n.smokeOpacity = 0; n.sightHidden = true; return n; });
    addChild(root, other);
    // The bar, its stools and its keeper, an octopus with a bottle in four of its arms.
    add(bar(), at);
    const MT = MARK.at * RAD, onWall = (q, y) => ({ x: STILL.x + Math.sin(MT) * q, y: FLOOR + y, z: STILL.z + Math.cos(MT) * q }), facing = { x: 0, y: MT + Math.PI, z: 0 };
    add(barMirror(), onWall(12.7, 2.63), facing).sightHidden = true;
    add(barMark(), onWall(12.66, MARK.y), facing);
    // A glass set out every few places along the counter; a tap anywhere near one is a tap on the bar.
    for (let k = 0; k < 8; k++) { const t = (BAR.from + 3.2 + k * 6.5) * RAD; pick(add(glasses()[k % DRINKS.length], { x: STILL.x + Math.sin(t) * (BAR.r + 0.36), y: FLOOR + 1.21, z: STILL.z + Math.cos(t) * (BAR.r + 0.36) }), { kind: "bar" }, 0.5); }
    SEATS.forEach((n, k) => { if (n.stool) pick(add(stool(), { x: n.x, y: FLOOR, z: n.z }), { kind: "niche", index: k }); });
    pick(add(SG.bar, { x: STILL.x - 12.3, y: FLOOR + 5.75, z: STILL.z }, { x: 0.12, y: Math.PI / 2, z: 0 }), { kind: "menu" });
    const O = DM.OCTO, KEEP = 252.5 * RAD, keeper = createNode({ position: { x: STILL.x + Math.sin(KEEP) * 11.1, y: FLOOR + 1.35, z: STILL.z + Math.cos(KEEP) * 11.1 }, rotation: { x: 0, y: KEEP - Math.PI, z: 0 }, scale: { x: 0.72, y: 0.72, z: 0.72 } }), mantle = add(DM.octoMantle(), null, null, keeper);
    pick(mantle, { kind: "bar" });
    add(bow(), { x: 0, y: 0.42, z: 1.02 }, null, keeper);
    const arms = Array.from({ length: 8 }, (_, k) => {
      const a = (k + 0.5) / 8 * TAU, joints = [];
      let parent = createNode({ position: { x: Math.cos(a) * 0.65, y: 0.25, z: Math.sin(a) * 0.65 }, rotation: { x: 0, y: Math.atan2(Math.cos(a), Math.sin(a)), z: 0 } });
      addChild(keeper, parent);
      for (let j = 0; j < O.segs - 1; j++) { const n = add(DM.octoArm()[j], { x: 0, y: 0, z: j ? O.seg : 0 }, null, parent); joints.push(n); parent = n; }
      const front = Math.sin(a) > 0.3;
      if (front) add(bottle()[k % 3], { x: 0, y: 0.05, z: O.seg }, { x: 1.2, y: 0, z: 0 }, parent);
      return { joints, front, phase: k * 1.3 };
    });
    addChild(root, keeper);
    const lamp = add(pearlLamp(), { x: STILL.x, y: FLOOR + 6.6, z: STILL.z });
    // The plebs on the couches, invented ones, each with a glass.
    const plebs = PLEBS.map((p, k) => {
      const cave = M.caveman(BL.contributors.traitsFor(p.id)), c = PLACES[p.couch], h = cave.traits ? cave.traits.height : 1, spot = beside(c, p.couch < COUCHES.length ? -0.72 : -0.52), node = createNode({ position: { x: spot.x - Math.sin(c.a) * 0.1, y: FLOOR + 0.56 + 0.36 * h, z: spot.z - Math.cos(c.a) * 0.1 }, rotation: { x: 0, y: c.a + Math.PI, z: 0 } }), parts = cave.parts;
      cave.root.position.y = 0; cave.root.position.x = cave.root.position.z = 0;
      addChild(node, cave.root);
      for (const key of ["club", "gun", "snack"]) if (parts[key]) parts[key].visible = false;
      parts.legR.rotation.x = parts.legL.rotation.x = -Math.PI / 2 + 0.06;
      const held = createNode({ geometry: glasses()[(k * 2 + 1) % DRINKS.length] });
      const hand = parts.forearmL?.children[0] || parts.armL;
      addChild(hand, held);
      held.position.z = 0.12;
      addChild(root, node);
      pick(cave.root, { kind: "pleb", index: k });
      for (const n of [parts.torso, parts.head]) if (n) pick(n, { kind: "pleb", index: k });
      // The same light round the head the visitor has, and a ring of it at the neck.
      const glow = add(DM.helmet().glass, { x: 0, y: 0, z: 0 }), halo2 = add(DM.helmet().glass, { x: 0, y: 0, z: -0.02 }, null, glow), ring = add(DM.helmet().trim, { x: 0, y: 0.16 * h, z: 0.03 * h }, null, parts.head);
      ring.scale.x = ring.scale.y = ring.scale.z = 0.4 * h; halo2.scale.x = halo2.scale.y = 1.12;
      return { cave, parts, held, hand, glow, h, said: 0, phase: k * 2.1, puff: 1 + k * 0.8, left: 0 };
    });
    // Everyone's breath: bubbles from the mouth a few at a time, climbing and swelling till they are gone.
    const BREATH = 120, breath = new Float32Array(BREATH * 20), age = new Float32Array(BREATH).fill(-1), breaths = createNode({ geometry: bubbles().spring, instanceData: breath, instanceCount: BREATH, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1.5 });
    for (let k = 0; k < BREATH; k++) breath[k * 20 + 15] = breath[k * 20 + 16] = 1;
    addChild(root, breaths);
    // The blocks the stalactites let fall, one to a tip, and the great one that falls when a block is found.
    const falls = Array.from({ length: DRIPS.length + 1 }, (_, k) => {
      const node = add(lightBlock()), ring = add(S.ripple);
      node.visible = ring.visible = false;
      return { node, ring, big: k === DRIPS.length, t: k === DRIPS.length ? -1 : -(k * 5 % 8) * 1.9, every: 15.2, from: DRIPS[k % DRIPS.length], spin: 1 + (k % 3) * 0.5, landed: -1, n: k };
    });
    // The Hall's tablets, and between them the coin that is the door.
    TABLETS.forEach((t, k) => {
      const a = Math.PI + (k ? 1 : -1) * TAU / 16, node = createNode({ position: { x: GROTTO.x - Math.sin(a) * -11.4, y: FLOOR, z: GROTTO.z + Math.cos(a) * 11.4 }, rotation: { x: 0, y: a + Math.PI, z: 0 } }), body = add(stele(), null, null, node), owner = { kind: "tablet", index: k }, ME = medals();
      pick(body, owner);
      pick(add(tabletFace(t), { x: 0, y: STELE.y, z: 0.17 }, null, node), owner);
      t.rows.forEach((_, n) => {
        const medal = createNode({ position: { x: STELE.line, y: rowY(t.rows.length, n), z: 0.18 } });
        medal.scale.x = medal.scale.y = medal.scale.z = k ? 0.8 : 0.86;
        addChild(node, medal);
        pick(add(ME.ring, null, null, medal), owner);
        if (k) add(...ME.items[n], ...(ME.items[n].length < 3 ? [null, null] : []), medal); else add(ME.numerals[n], { x: 0, y: 0, z: 0.026 }, null, medal);
      });
      addChild(root, node);
    });
    const gateDoor = add(door().coin, { x: 0, y: LINK.y, z: LINK.front + DOOR.out });
    add(door().rail, { x: 0, y: FLOOR, z: LINK.front + DOOR.out });
    pick(gateDoor, { kind: "door" });
    const SPRING = 18, spout = new Float32Array(SPRING * 20), spring = createNode({ geometry: bubbles().breath, instanceData: spout, instanceCount: SPRING, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1 });
    for (let k = 0; k < SPRING; k++) spout[k * 20 + 15] = spout[k * 20 + 16] = 1;
    addChild(root, spring);
    // The tide line.
    const TP = tideParts(), batch = (geometry, n) => { const data = new Float32Array(n * 20), node = createNode({ geometry, instanceData: data, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1 }); for (let k = 0; k < n; k++) data[k * 20 + 15] = data[k * 20 + 16] = 1; addChild(root, node); return { node, data }; };
    const slips = batch(TP.slip, TIDE.columns), foams = batch(TP.foam, TIDE.columns);
    // Its candles, always lit, their flames and hues dealt round the five oranges, a swarm to each (the Canvas renderer draws
    // the hearts alone).
    const LIGHTS = 42, WAX = 1.05, swarm = (geometry, n) => { const data = new Float32Array(n * 20), node = createNode({ geometry, instanceData: data, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1 }); for (let k = 0; k < n; k++) data[k * 20 + 15] = data[k * 20 + 16] = 1; addChild(root, node); return { node, data }; };
    const plainly = renderer.kind === "canvas2d", wax = swarm(candle().wax, LIGHTS), hearts = swarm(candle().heart, LIGHTS), each = (list) => plainly ? [] : list.map((g) => { const q = swarm(g, Math.ceil(LIGHTS / FLAMES.length)); q.node.sightHidden = true; return q; });
    const hues = each(candle().hues), bodies = each(candle().bodies);
    // A soft picture at (x, y, z) `w` by `h`, turned to the eye; `stand` is how far it keeps upright, `lean` its tilt.
    const soften = (data, o, x, y, z, w, h, stand, lean, opacity, toward) => {
      const c = camera.position; let vx = c.x - x, vy = c.y - y, vz = c.z - z;
      const l = Math.hypot(vx, vy, vz) || 1, f = Math.hypot(vx, vz) || 1e-4, rx = vz / f, rz = -vx / f;
      vx /= l; vy /= l; vz /= l;
      let ux = -vy * vx * l / f * (1 - stand), uy = f / l * (1 - stand) + stand, uz = -vy * vz * l / f * (1 - stand);
      const n = Math.hypot(ux, uy, uz) || 1;
      ux = ux / n + rx * lean; uy /= n; uz = uz / n + rz * lean;
      data[o] = rx * w; data[o + 1] = 0; data[o + 2] = rz * w; data[o + 4] = ux * h; data[o + 5] = uy * h; data[o + 6] = uz * h;
      data[o + 8] = vx * 0.01; data[o + 9] = vy * 0.01; data[o + 10] = vz * 0.01;
      data[o + 12] = x + vx * toward; data[o + 13] = y + vy * toward; data[o + 14] = z + vz * toward; data[o + 16] = 0; data[o + 18] = -1 - opacity;
    };
    const rings = [0, 1, 2].map(() => { const n = add(S.ripple, { x: STILL.x, y: FLOOR + 0.27, z: STILL.z }); n.visible = false; return n; });
    // ---- Signs, the passage's whales and the last cave
    for (const g of [SG.still.trim, SG.still.face]) pick(add(g, { x: 0, y: LINK.y, z: LINK.front + 0.1 }), { kind: "toStill" });
    for (const g of [SG.passage.trim, SG.passage.face]) pick(add(g, { x: PASSAGE.front - 0.1, y: PASSAGE.y, z: STILL.z }, { x: 0, y: -Math.PI / 2, z: 0 }), { kind: "toPassage" });
    // The cliffs, corals on the Grotto's, and over its mouth a small rai stone for anyone who knows the sign.
    const C = cliffs();
    for (const g of [C.landing, C.fringe]) add(g);
    pick(add(C.grotto), { kind: "cleft" }, 3.2);
    for (let k = 0, rnd = mulberry32(19); k < 16; k++) { const a = k * 2.39996, t = 0.22 + rnd() * 0.42, q = 18.9, n = add(buds()[k % 3], { x: Math.cos(t) * q, y: PASSAGE.y + Math.sin(a) * Math.sin(t) * q, z: STILL.z + Math.cos(a) * Math.sin(t) * q }, { x: Math.cos(a) * 0.5, y: rnd() * TAU, z: -1.1 }); n.scale.x = n.scale.y = n.scale.z = 0.8 + rnd() * 1.3; }
    const knock_ = add(DM.rai(), { x: PASSAGE.mouth + 0.75, y: PASSAGE.y + 4.3, z: STILL.z }, { x: 0, y: Math.PI / 2, z: 0 });
    knock_.scale.x = knock_.scale.y = knock_.scale.z = 1.6;
    pick(knock_, { kind: "cleft" });
    // The curtain: seashells and pearls at the cliff's face and beads just inside, which draw aside for whoever comes.
    const HANG = 0.06, curtain = [];
    for (let k = 0; k < 46; k++) {
      const bead = k >= 33, i = bead ? k - 33 : k, u = bead ? i / 12 * 2 - 1 : (i / 32 * 2 - 1) * 0.97, z = u * 2.72, top = Math.sqrt(Math.max(0.05, 2.95 ** 2 - z * z)), n = add(bead ? strands().beads : strands().shells[i % 3], { x: bead ? PASSAGE.front + 1.1 : PASSAGE.mouth - 0.75 - (i % 3) * 0.3, y: PASSAGE.y + top, z: STILL.z + z });
      n.scale.y = Math.max(0.12, top * 2 - HANG) / 5.1; n.sightHidden = true;
      curtain.push({ n, z, bead, phase: k * 1.7, open: 0, push: 0 });
    }
    let wasX = 0, nudged = -1;
    const part = (dt, p) => {
      const inside = region_ === "below" && Math.abs(p.z - STILL.z) < 3.2, going = p.x - wasX;
      if (inside && p.x < 27 && p.x > PASSAGE.mouth + 1 && going < -0.001 && time > nudged) { nudged = time + 60; hud.toast("Only rock and old shells · and a little lamplight behind them", "deep-room"); }
      wasX = p.x;
      for (const q of curtain) {
        const near = inside ? clamp(1.35 - Math.abs(p.x - q.n.position.x) / 3.4, 0, 1) : 0, off = q.z - (p.z - STILL.z), side = off || 0.01;
        q.open = damp(q.open, near * Math.sign(side) * Math.max(0, 1.5 - Math.abs(off) * 0.42), 3.2, dt);
        q.push = damp(q.push, near * clamp(going / Math.max(dt, 1e-3) * 0.05, -0.35, 0.35), 2.5, dt);
        // A strand's foot swings out from its hook and the strand slides a little along its rail.
        q.n.position.z = STILL.z + clamp(q.z + q.open * 0.75, -2.85, 2.85);
        q.n.rotation.x = -q.open * 0.24 + Math.sin(time * 0.8 + q.phase) * (q.bead ? 0.02 : 0.045);
        q.n.rotation.z = q.push + Math.sin(time * 0.6 + q.phase * 1.3) * (q.bead ? 0.015 : 0.04);
      }
    };
    // Corals on that floor, the garden's own kinds grown wild.
    for (let k = 0, r = mulberry32(88); k < 22; k++) { const x = 16 + r() * 38, z = STILL.z + (k % 2 ? 1 : -1) * (4 + r() * 13), n = add(buds()[k % 3], { x, y: P.sandAt(x, z) - 0.1, z }, { x: 0, y: r() * TAU, z: 0 }); n.scale.x = n.scale.y = n.scale.z = 2 + r() * 2.6; }
    const whales = [0, 1, 2].map((k) => {
      const s = k === 1 ? 0.45 : 0.85, node = createNode({ scale: { x: s, y: s, z: s } }), body = add(DM.whaleBody(), null, null, node), flukes = add(DM.whaleFlukes(), { x: 0, y: 0, z: -9.8 }, null, node);
      const fins = [1, -1].map((side) => { const n = add(DM.whaleFlipper(), { x: side * 2.3, y: -1.1, z: 3.6 }, null, node); n.scale.x = side; return n; });
      addChild(root, node);
      pick(body, { kind: "whale" });
      return { node, flukes, fins, side: k ? -1 : 1, lag: [0, 0.07, 0.02][k], out: [13, 12.5, 18][k] };
    });
    const window_ = createNode({ position: { x: LOUNGE.x, y: LOUNGE.y, z: STILL.z }, rotation: { x: 0, y: -Math.PI / 2, z: 0 } }), pane = add(L.view, null, null, window_);
    pick(pane, { kind: "lounge" });
    add(L.frame, { x: 0, y: 0, z: 0.06 }, null, window_);
    add(SG.lounge, { x: 0, y: LOUNGE.r + 1.6, z: 0.9 }, { x: 0.35, y: 0, z: 0 }, window_);
    addChild(root, window_);
    const board = createNode({ position: { x: LANDING.x, y: LANDING.floor + 0.75, z: LANDING.z - 5.7 } }), face = fan().face, hinge = { x: 0, y: 0, z: 0 };
    add(alcove(), hinge, null, board);
    pick(add(face, hinge, null, board), { kind: "wall" }, 3.4);
    pick(add(fan().trim, hinge, null, board), { kind: "wall" }, 3.4);
    add(SG.wall, { x: 0, y: FAN.R + 0.72, z: 0.95 }, { x: 0.16, y: 0, z: 0 }, board);
    // Candles along the ledge, with the lake's own flames.
    const SHELF = [-3.7, -2.9, -2.2, 2.3, 3.05, 3.8], shelf = plainly ? null : { wax: swarm({ ...candle().wax }, SHELF.length), hearts: swarm({ ...candle().heart }, SHELF.length), hues: swarm({ ...candle().hues[1] }, SHELF.length), bodies: swarm({ ...candle().bodies[1] }, SHELF.length) };
    if (shelf) shelf.hues.node.sightHidden = shelf.bodies.node.sightHidden = true;
    const ledgeLife = () => {
      for (let k = 0; k < SHELF.length; k++) {
        const o = k * 20, z = 1 + 0.12 * Math.sin(k * 2.6), s = (1.35 + (k % 3) * 0.2), x = LANDING.x + SHELF[k], y = LANDING.floor + 0.75 - 0.24, depth = LANDING.z - 5.7 + z, beat = 1 + 0.1 * Math.sin(time * 7 + k * 2.1) + 0.06 * Math.sin(time * 11.3 + k * 3.7), lean = Math.sin(time * 3.1 + k) * 0.08, lit = 0.88 + 0.12 * Math.sin(time * 8.3 + k * 1.9), foot = y + 0.345 * s;
        const wax = shelf.wax.data, hearts = shelf.hearts.data, tall = s * beat;
        wax[o] = wax[o + 10] = hearts[o] = hearts[o + 10] = s;
        wax[o + 5] = s; hearts[o + 5] = tall;
        wax[o + 12] = hearts[o + 12] = x;
        wax[o + 13] = y; hearts[o + 13] = foot - 0.345 * tall;
        wax[o + 14] = hearts[o + 14] = depth;
        soften(shelf.bodies.data, o, x, foot + 0.2 * s * beat, depth, 0.32 * s, 0.52 * s * beat, 0.5, lean, 0.95 * lit, 0.04);
        soften(shelf.hues.data, o, x, foot + 0.16, depth, 1.9, 1.9, 0, 0, 0.8 * lit, 0.22);
      }
      shelf.wax.node.instanceVersion++; shelf.hearts.node.instanceVersion++; shelf.hues.node.instanceVersion++; shelf.bodies.node.instanceVersion++;
    };
    addChild(root, board);
    const marks = loadMarks();
    paintWall(face, marks);
    // ---- The sea: the ring at the surface and the garden
    const dive = add(diveRing(), { x: 0, y: DIVE.y, z: 0 });
    pick(dive, { kind: "dive" });
    const beds = buds().map((geometry, v) => {
      const n = DAY / 3, data = new Float32Array(n * 20), node = createNode({ geometry: { ...geometry }, instanceData: data, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1 });
      for (let i = 0; i < n; i++) { data[i * 20 + 15] = 1; data[i * 20 + 16] = 1; }
      addChild(root, node);
      pick(node, { kind: "garden" });
      return { node, data, v };
    });

    let height = 0, sprout = 1, time = 0, wake = 0, gold = 0, forced = null, golden = null, ritual = false, look = 0, tollAt = -1, tolls = 0, rung = "", ripple = -1, flow = 0.25;
    const current = { x: 0, z: 0, k: 0.25, driftX: 0, driftZ: 0 };
    // A coral's size by its block's age: a bud for the newest, full grown for the day's oldest.
    const plant = () => {
      const tip = ((height % DAY) + DAY) % DAY;
      for (const { node, data, v } of beds) {
        for (let i = 0; i < DAY / 3; i++) {
          const k = i * 3 + v, p = PLOTS[k], age = (tip - k + DAY) % DAY, s = (0.3 + 1.25 * Math.pow(age / (DAY - 1), 0.7)) * (age ? 1 : sprout), o = i * 20, c = Math.cos(p.turn) * s, q = Math.sin(p.turn) * s;
          data[o] = c; data[o + 2] = -q; data[o + 5] = s; data[o + 8] = q; data[o + 10] = c;
          data[o + 12] = p.x; data[o + 13] = floorAt(p.x, p.z) - 0.05; data[o + 14] = p.z;
          data[o + 16] = age ? 1 : 1 + 1.6 * (1 - Math.max(0, wake - 2) / 14);
        }
        node.instanceVersion++;
      }
    };
    const block = (h) => { height = h > 0 ? h : height + 1; sprout = 0; wake = 0; plant(); great = true; since = 0; crest = 0; };
    const feed = (e) => { if (e.type === "stats") flow = clamp(Math.log10(1 + Math.max(0, e.inflow)) / 4, 0.08, 1); };
    const unfeed = BL.mempool ? BL.mempool.subscribe(feed) : null;
    height = BL.mempool?.state?.height || 0;
    if (BL.mempool?.state?.inflow) feed({ type: "stats", inflow: BL.mempool.state.inflow });
    plant();

    // `region` is where the swimmer is ("sea", "shaft", "grotto" for the hall, "below" for these rooms).
    const update = (dt, p, region, view) => {
      region_ = region;
      time += dt;
      if (sprout < 1 || wake < 16) { wake += dt; sprout = Math.min(1, wake / 2.5); plant(); }
      const turn = time * 0.013 + 0.8;
      current.k = damp(current.k, flow, 0.4, dt);
      current.x = Math.cos(turn) * current.k * 0.75; current.z = Math.sin(turn) * current.k * 0.75;
      current.driftX += current.x * dt; current.driftZ += current.z * dt;
      // The day's signs, looked at twice a minute: the halving's tide and the genesis block's day.
      look -= dt;
      if (look <= 0) {
        look = 30;
        const now = new Date(), into = height % EPOCH;
        ritual = forced !== null ? forced : now.getUTCMonth() === 0 && now.getUTCDate() === 3;
        if (ritual && now.getUTCHours() === 18 && now.getUTCMinutes() === 15 && rung !== today()) { rung = today(); toll(); }
        if (golden === null) goal = height > EPOCH && (into <= DAY || EPOCH - into <= DAY) ? 1 : 0;
      }
      gold = damp(gold, goal, 0.5, dt);
      dive.glow = 0.85 + 0.15 * Math.sin(time * 1.2);
      if (region === "sea" || region === "shaft") return;
      // The door rolls aside for Bitcoin's note, and for anyone leaving.
      // Rung, it shivers and shines a moment before it goes; and once whoever rang it is through, it rolls shut.
      if (region === "below" && p.z < LINK.back - 2) openTill = -1;
      const since = time - knocked, wide = time < openTill && since > 0.7 || region === "below" && p.z > LINK.back - 2, lustre = Math.exp(-since * 0.55);
      ajar = damp(ajar, wide ? 1 : 0, 2.6, dt);
      gateDoor.position.x = ajar * DOOR.roll; gateDoor.rotation.z = -ajar * DOOR.roll / DOOR.R;
      gateDoor.rotation.y = Math.sin(since * 34) * 0.022 * Math.exp(-since * 3.2) * (1 - ajar); gateDoor.glow = 1 + lustre * (0.3 + 0.1 * Math.sin(since * 11));
      if (region !== "below") {
        if (!wide && Math.hypot(p.x, p.z - LINK.front) < 4.5 && time > hinted) { hinted = time + 25; hud.toast("The great coin is a door · tap it, or swim up to it, to ring it", "deep-door"); }
        if (ajar < 0.02) return;
      }
      swing(dt, region === "below" && p.x < PASSAGE.front + 14);
      lounge(dt);
      gaze(dt, p, view);
      tide(dt);
      // On the genesis block's day every flame stands half as tall again.
      for (let k = 0; k < LIGHTS; k++) {
        const n = k % FLAMES.length, F = hearts.data, o = k * 20, q = Math.floor(k / FLAMES.length) * 20, a = k * 2.39996 + time * 0.018, r = 0.7 + Math.sqrt((k + 0.5) / LIGHTS) * (LAKE - 1.15);
        const s = (ritual ? 1.5 : 1) * (1 + 0.1 * Math.sin(time * 7 + k * 2.1) + 0.06 * Math.sin(time * 11.3 + k * 3.7)), bob = FLOOR + 0.2 + 0.02 * Math.sin(time * 0.9 + k * 1.7), W = wax.data;
        // Candles drift aside from whoever looks back out of the water.
        let cx = STILL.x + Math.cos(a) * r, cz = STILL.z + Math.sin(a) * r;
        if (seen > 0.01) { const ux = cx - other.position.x, uz = cz - other.position.z, d = Math.hypot(ux, uz) || 1, push = Math.max(0, 1.7 - d) * seen; cx += ux / d * push; cz += uz / d * push; const out = Math.hypot(cx - STILL.x, cz - STILL.z), lim = LAKE - 0.25; if (out > lim) { cx = STILL.x + (cx - STILL.x) * lim / out; cz = STILL.z + (cz - STILL.z) * lim / out; } }
        W[o] = W[o + 5] = W[o + 10] = WAX; W[o + 12] = cx; W[o + 13] = bob; W[o + 14] = cz;
        // The flame grows from the wick, not from its middle, stretches and leans a little as it flickers, and its hue
        // breathes with it.
        const lean = Math.sin(time * 3.1 + k) * 0.09 + Math.sin(time * 7.3 + k * 2.3) * 0.035, side = Math.cos(time * 2.7 + k * 1.3) * 0.09, thin = 1 / Math.sqrt(s), lit = 0.88 + 0.12 * Math.sin(time * 8.3 + k * 1.9), foot = bob + 0.345 * WAX;
        F[o] = F[o + 10] = WAX * thin; F[o + 5] = WAX * s; F[o + 4] = lean; F[o + 6] = side;
        F[o + 12] = cx - lean * 0.345; F[o + 13] = foot - 0.345 * WAX * s; F[o + 14] = cz - side * 0.345; F[o + 16] = lit;
        if (plainly) continue;
        const size = 0.92 + (k % 4) * 0.06, tall = 0.5 * s * size;
        soften(bodies[n].data, q, cx + lean * 0.14, foot + tall * 0.36, cz + side * 0.14, 0.3 * thin * size, tall, 0.5, lean * 0.8, 0.95 * lit, 0.04);
        soften(hues[n].data, q, cx, foot + 0.13 * s, cz, 1.45 * size * (0.94 + 0.06 * s), 1.45 * size * (0.94 + 0.06 * s), 0, 0, 0.85 * lit, 0.22);
      }
      wax.node.instanceVersion++; hearts.node.instanceVersion++;
      for (let n = 0; n < hues.length; n++) { hues[n].node.instanceVersion++; bodies[n].node.instanceVersion++; }
      shine.glow = 0.85 + 0.15 * Math.sin(time * 0.7);
      running.glow = 0.94 + 0.04 * Math.sin(time * 1.3) + 0.02 * Math.sin(time * 9.1);
      for (let k = 0; k < SPRING; k++) {
        const o = k * 20, t = (time * 0.24 + k / SPRING * 3.7) % 1, s = (0.03 + (k % 4) * 0.014) * Math.min(1, t * 8) * (t > 0.85 ? (1 - t) / 0.15 : 1);
        spout[o] = spout[o + 5] = spout[o + 10] = s;
        spout[o + 12] = booth.x - 2.6 + Math.sin(time * 1.7 + k * 2.4) * 0.16 * (0.4 + t); spout[o + 13] = FLOOR + 0.3 + t * 5.5; spout[o + 14] = booth.z - 0.6 + Math.cos(time * 1.3 + k * 1.9) * 0.16 * (0.4 + t);
      }
      spring.instanceVersion++;
      if (tolls > 0 && time >= tollAt) { tolls--; tollAt = time + 4.5; bells.bell(38, 1, 6); bells.bell(50, 0.4, 5); ripple = 0; }
      if (ripple >= 0) { ripple += dt; if (ripple > 5) ripple = -1; }
      for (let k = 0; k < 3; k++) { const t = ripple < 0 ? -1 : (ripple - k * 0.5) / 3.8, n = rings[k]; n.visible = t > 0 && t < 1; if (n.visible) { n.scale.x = n.scale.z = 0.6 + t * 3.6; n.glow = 1 - t; } }
      for (const w of whales) {
        // One whale down one side of the glass, a mother and her calf down the other, turning clear of the caves at each end.
        const t = (time * 0.028 * w.side + w.lag) * TAU, x = 40 + Math.cos(t) * 17, z = STILL.z + w.side * w.out + Math.sin(t) * 6, n = w.node;
        n.position.x = x; n.position.z = z; n.position.y = PASSAGE.y + 1 + Math.sin(time * 0.2 + w.side) * 1.6;
        n.rotation.y = Math.atan2(-Math.sin(t) * 17 * w.side, Math.cos(t) * 6 * w.side); n.rotation.z = 0.08 * w.side;
        const beat = Math.sin(time * 0.8 + w.side);
        w.flukes.rotation.x = beat * 0.35; w.fins[0].rotation.z = -0.15 + beat * 0.1; w.fins[1].rotation.z = 0.15 - beat * 0.1;
      }
      pane.glow = 0.95 + 0.05 * Math.sin(time * 0.9);
      if (shelf) ledgeLife();
      part(dt, p);
    };
    const GATHER = 2.4;
    // The tide climbs for the ten minutes or so a block takes, breaks when one is found, and runs a crest once round the
    // wall.
    let since = 210, crest = 99, level = 0.5;
    const place = (data, o, a, y, sx, sy, sz, glow) => {
      const c = Math.cos(a + Math.PI), q = Math.sin(a + Math.PI);
      data[o] = c * sx; data[o + 2] = -q * sx; data[o + 5] = sy; data[o + 8] = q * sz; data[o + 10] = c * sz;
      data[o + 12] = STILL.x + Math.sin(a) * TIDE.r; data[o + 13] = y; data[o + 14] = STILL.z + Math.cos(a) * TIDE.r; data[o + 16] = glow;
    };
    const height_ = (a) => {
      const run = crest < 9 ? Math.exp(-(((((a - crest * 0.8) % TAU) + TAU * 1.5) % TAU - Math.PI) ** 2) * 9) * Math.max(0, 1 - crest / 8.5) : 0;
      return 0.16 + level * 0.5 + 0.09 * Math.sin(a * 9 + time * 0.9) + 0.05 * Math.sin(a * 21 - time * 1.4) + run * 1.1;
    };
    const tide = (dt) => {
      since += dt; crest += dt;
      level = damp(level, Math.min(1, since / 600), 0.9, dt);
      for (let k = 0; k < TIDE.columns; k++) {
        const a = k / TIDE.columns * TAU, h = height_(a), o = k * 20;
        place(slips.data, o, a, TIDE.y, 1, h, 1, 0.62 + 0.3 * h * (0.8 + 0.2 * Math.sin(a * 14 + time)));
        place(foams.data, o, a, TIDE.y + h, 1, 1, 1, 0.75 + 0.25 * Math.sin(a * 17 - time * 2));
      }
      slips.node.instanceVersion++; foams.node.instanceVersion++;
    };
    // Look down into the lake from its edge or over it, and the hood looks back, its picture laid on the water beside
    // the swimmer (the scene's camera leans over the shoulder to it, by `gazing`) and kept within the bank; the water
    // slides its strips, and the lake's true mirror rests, so nobody else is seen in it. `view` is the visitor's { yaw, pitch }.
    let seen = 0, told = false, region_ = "sea";
    const gaze = (dt, p, view) => {
      const near = Math.hypot(p.x - STILL.x, p.z - STILL.z), want = near < LAKE + 2.4 && p.y < FLOOR + 5.5 && view.pitch > 0.3 ? 1 : 0;
      seen = damp(seen, want, want ? 1.6 : 3, dt);
      other.visible = seen > 0.01;
      if (mirror) mirror.visible = seen < 0.3;
      if (!other.visible) return;
      const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
      let x = p.x - sy * 0.7 + cy * 1.75 - STILL.x, z = p.z - cy * 0.7 - sy * 1.75 - STILL.z;
      const r = Math.hypot(x, z), most = LAKE - 1.55, long = clamp(0.85 / Math.max(0.3, Math.sin(view.pitch)), 1, 1.35);
      if (r > most) { x *= most / r; z *= most / r; }
      const glide = told ? Math.min(1, dt * 3) : 1;
      other.position.x += (STILL.x + x - other.position.x) * glide; other.position.z += (STILL.z + z - other.position.z) * glide;
      other.rotation.y = view.yaw; other.scale.y = long;
      for (let k = 0; k < STRIPS; k++) { strips[k].position.x = Math.sin(time * 1.5 + k * 0.62) * 0.03 + Math.sin(time * 2.7 - k * 0.35) * 0.014; strips[k].smokeOpacity = seen * (0.93 + 0.07 * Math.sin(time * 2 + k)); }
      if (seen > 0.5 && !told) { told = true; ripple = 0; bells.bell(57, 0.35, 4); bells.bell(64, 0.25, 4, 0.25); hud.toast("The water shows no face but a hood · we are all Satoshi", "deep-lake"); }
      if (!want && seen < 0.05) told = false;
    };
    let great = false, lastBubble = 0;
    let goal = 0, ajar = 0, openTill = -1, knocked = -99, hinted = 0, poured = -1, sip = 0, glass = null;
    const knock = () => { if (time > openTill) hud.toast("A true note · the door to the Plebs’ Grotto rolls open", "deep-door"); openTill = time + 120; knocked = time; };
    // The octopus at work, the plebs at their ease, the lamp swaying, and the visitor's own glass going down.
    const lounge = (dt) => {
      lamp.rotation.x = Math.sin(time * 0.31) * 0.025; lamp.rotation.z = Math.cos(time * 0.27) * 0.025; lamp.glow = 0.92 + 0.08 * Math.sin(time * 0.8);
      keeper.position.y = FLOOR + 1.35 + Math.sin(time * 0.9) * 0.06; keeper.rotation.y = KEEP - Math.PI + Math.sin(time * 0.33) * 0.35;
      const busy = sip > 57 ? 2.4 : 1;
      for (const a of arms) for (let j = 0; j < a.joints.length; j++) { const n = a.joints[j]; n.rotation.x = (a.front ? j === 0 ? -0.35 : -0.17 : j === 0 ? 0.5 : 0.16) + Math.sin(time * 1.5 * busy - j * 0.7 + a.phase) * 0.12 * busy; n.rotation.y = Math.sin(time * 0.8 - j * 0.5 + a.phase) * 0.14; }
      for (const q of plebs) {
        const t = time * 0.5 + q.phase, drink = Math.max(0, Math.sin(t * 0.7) - 0.8) * 5, talk = Math.max(0, Math.sin(t * 0.43 + 1));
        q.parts.armL.rotation.x = -0.75 - drink * 0.75; q.parts.armL.rotation.z = 0.12 - drink * 0.2; q.parts.armR.rotation.x = -0.55 - talk * 0.35 * (1 + Math.sin(time * 3.1 + q.phase)); q.parts.armR.rotation.z = -0.14 - talk * 0.2;
        q.parts.head.rotation.y = Math.sin(t * 0.6) * 0.5; q.parts.head.rotation.x = -drink * 0.18 + Math.sin(time * 2.1 + q.phase) * 0.03 * talk;
        upright(q.held, q.hand);
        const m = q.parts.head.world;
        if (!m) continue;
        const g = q.glow, up = 0.16 * q.h, x = m[12] + m[4] * up, y = m[13] + m[5] * up, z = m[14] + m[6] * up, dx = camera.position.x - x, dy = camera.position.y - y, dz = camera.position.z - z;
        g.position.x = x; g.position.y = y; g.position.z = z;
        g.rotation.y = Math.atan2(dx, dz); g.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
        g.scale.x = g.scale.y = g.scale.z = q.h * 1.28 * (1 + 0.04 * Math.sin(time * 1.6 + q.phase)); g.glow = 0.85 + 0.15 * Math.sin(time * 1.6 + q.phase);
        // A breath out, five bubbles of it, then a rest.
        q.puff -= dt;
        if (q.puff <= 0) {
          if (q.left <= 0) q.left = 5;
          q.left--;
          q.puff = q.left ? 0.15 + Math.random() * 0.1 : 1.3 + Math.random() * 1.6;
          const i = lastBubble = (lastBubble + 1) % BREATH, o = i * 20, f = 0.4 * q.h, low = 0.06 * q.h;
          age[i] = 0;
          breath[o + 12] = m[12] + m[8] * f + m[4] * low; breath[o + 13] = m[13] + m[9] * f + m[5] * low; breath[o + 14] = m[14] + m[10] * f + m[6] * low;
        }
      }
      for (let i = 0; i < BREATH; i++) {
        const o = i * 20;
        if (age[i] < 0) { breath[o] = breath[o + 5] = breath[o + 10] = 0; continue; }
        const t = age[i] += dt, s = (0.032 + (i % 4) * 0.012 + t * 0.01) * Math.min(1, t * 9) * Math.min(1, Math.max(0, (4.2 - t) * 2));
        breath[o + 13] += (0.65 + t * 0.22) * dt; breath[o + 12] += Math.sin(t * 5 + i) * 0.14 * dt; breath[o + 14] += Math.cos(t * 4.3 + i * 2) * 0.14 * dt;
        breath[o] = breath[o + 5] = breath[o + 10] = s;
        if (t > 4.2) age[i] = -1;
      }
      breaths.instanceVersion++;
      for (const b of falls) {
        if (b.big) { if (b.t < 0) { if (!great) continue; great = false; b.t = 0; b.from = DRIPS[height % DRIPS.length]; hud.toast(height ? `Block ${height.toLocaleString("en-US")} · the tide breaks, and a great one falls` : "A block is found · the tide breaks, and a great one falls", "deep-lamp"); } }
        b.t += dt;
        if (b.t < 0) continue;
        const y0 = b.from.y - (b.big ? 0.4 : 0.12), y1 = FLOOR + 0.2, t = b.t, s = b.big ? 3 : 1, n = b.node;
        // It gathers at the tip, brightening, then sinks through the water, turning over, as fast as water lets it.
        const sunk = Math.max(0, t - GATHER), y = y0 - 2.5 * (sunk - 0.6 * (1 - Math.exp(-sunk / 0.6)));
        if (y > y1) {
          n.visible = true;
          n.position.x = STILL.x + b.from.x + Math.sin(sunk * 1.3) * 0.08; n.position.y = y; n.position.z = STILL.z + b.from.z; n.glow = 0.6 + 0.5 * Math.min(1, t / GATHER);
          n.scale.x = n.scale.y = n.scale.z = s * Math.min(1, t / GATHER) ** 0.7; n.rotation.x = sunk * 0.7 * b.spin; n.rotation.y = sunk * 0.9; n.rotation.z = sunk * 0.35 * b.spin;
        } else {
          if (b.landed < 0) { b.landed = t; if (b.big) { ripple = 0; bells.bell(50, 0.8, 4); bells.bell(62, 0.5, 3.4, 0.08); bells.bell(69, 0.4, 3, 0.16); } else { bells.drip([74, 78, 81, 69, 86, 76, 73, 71][b.n % 8]); bells.bell([74, 77, 81, 69, 86, 76, 72, 69][b.n % 8], 0.12, 1.4); } }
          // On the lake it spreads into a ring of light and is gone.
          const k = (t - b.landed) / (b.big ? 2.6 : 1.5);
          n.visible = k < 0.35; n.position.y = y1; n.scale.x = n.scale.z = s * (1 + k); n.scale.y = s * Math.max(0.02, 1 - k * 2.8);
          b.ring.visible = k < 1;
          if (k < 1) { b.ring.position.x = STILL.x + b.from.x; b.ring.position.y = FLOOR + 0.265; b.ring.position.z = STILL.z + b.from.z; b.ring.scale.x = b.ring.scale.z = 0.15 + k * (b.big ? 0.75 : 0.5); b.ring.glow = 1 - k; }
          else if (b.big) { b.t = -1; b.landed = -1; } else if (t > b.every) { b.t = 0; b.landed = -1; }
        }
      }
      if (sip > 0) { sip -= dt; if (sip <= 0) { empty(); hud.toast("Your glass is empty · the bar is open", "deep-bar"); } }
    };
    // A drink from the bar, in the visitor's left hand for a minute.
    const empty = () => { if (glass) { removeChild(glass.parent, glass.node); glass = null; } sip = 0; };
    const pour = (cave) => {
      empty();
      poured = (poured + 1) % DRINKS.length;
      const hand = cave.parts.forearmL?.children[0] || cave.parts.armL;
      glass = { node: createNode({ geometry: glasses()[poured], position: { x: 0, y: 0, z: 0.12 } }), parent: hand, cave };
      addChild(hand, glass.node);
      sip = 60;
      bells.bell(86, 0.35, 0.8); bells.bell(90, 0.25, 0.8, 0.09);
      hud.toast(DRINKS[poured].say, "deep-bar");
      return DRINKS[poured].name;
    };
    // Upright in the hand whatever the arm and the body are doing.
    const steady = () => { if (glass) upright(glass.node, glass.parent); };
    // The house band: a slow swing on the cave's own bells, eight bars round, scheduled a beat ahead.
    const CHANGES = [[38, 62, 65, 69, 72], [43, 59, 65, 69, 74], [36, 60, 64, 67, 71], [33, 61, 64, 67, 73], [38, 62, 65, 69, 72], [43, 59, 65, 68, 74], [36, 60, 64, 69, 71], [36, 60, 64, 67, 74]];
    const TUNE = [[4, 0, 3, 2], [3, 0, 4, 0], [2, 0, 0, 3], [4, 3, 0, 2], [4, 0, 3, 4], [3, 2, 0, 0], [2, 3, 4, 0], [4, 0, 0, 0]];
    let beatAt = 0, beats = 0;
    const swing = (dt, near) => {
      const gap = 60 / 92;
      if (!near || tolls > 0) { beatAt = time + gap; return; }
      if (time < beatAt - 0.12) return;
      const after = Math.max(0, beatAt - time), bar_ = Math.floor(beats / 4) % 8, b = beats % 4, c = CHANGES[bar_], bass = [c[0], c[0] + 7, c[0] + 12, CHANGES[(bar_ + 1) % 8][0] + 1][b];
      bells.bell(bass + 12, 0.5, 0.9, after);
      if (b === 1 || b === 3) { for (const n of [c[1], c[3]]) bells.bell(n, 0.16, 0.5, after + gap * 0.66); bells.brush(after); }
      const note = TUNE[(bar_ + (beats >= 32 ? 3 : 0)) % 8][b];
      if (note) bells.bell(c[note] + 12, 0.3, 1.3, after + (b % 2 ? gap * 0.66 : 0));
      beats = (beats + 1) % 64; beatAt += gap;
      if (beatAt < time) beatAt = time + gap;
    };
    const toll = () => { tolls = new Date().getUTCFullYear() - 2009; tollAt = time; };
    const mark = (name) => {
      const day = today(), short = String(name).slice(0, 40);
      if (marks.some((m) => m.name === short && m.day === day)) { hud.toast("Your mark is already on the Tribe’s Wall today · come back tomorrow", "deep-wall"); return false; }
      marks.unshift({ name: short, height, day });
      marks.length = Math.min(marks.length, KEPT);
      try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* A full or private store keeps the mark for this visit alone. */ }
      paintWall(face, marks);
      hud.toast(`${short}, your mark is on the Tribe’s Wall${height ? ` · block ${height.toLocaleString("en-US")}` : ""}`, "deep-wall");
      return true;
    };
    const TIPS = { cleft: "Nothing to see here · just old seashells", shrine: "A rai stone with a light behind it · the reserved booth", offering: "Left for an absent friend · a shell, a bead, a stone, silver and gold: every money people trusted once", niche: "Pull up a seat · tap to sit a while", bar: "The bar · tap for a drink", menu: "Hard Money, Soft Drinks · tap for the menu", door: "Bitcoin · ring it, and the door rolls open", candle: "Fifty candles · one for each bitcoin of the first block’s reward, which nobody can ever spend", brine: "A brine pool · look down into it", toStill: "The Plebs’ Grotto · ring Bitcoin, and the door opens", toPassage: "Whale Passage · to the Tribe’s Wall", whale: "Glow whale", lounge: "Aquarium window · look through the glass", wall: "The Tribe’s Wall · tap to leave your mark", dive: "The surface · swim up through the ring for the island", garden: "The block garden · 144 corals, one for each block of the last day" };
    const tip = (owner) => owner.kind === "idea" ? `${IDEAS[owner.index].head} · tap to read` : owner.kind === "tablet" ? `${TABLETS[owner.index].head} · tap to read` : owner.kind === "pleb" ? "A pleb · tap to talk" : owner.kind === "keeper" ? ritual ? "Reserved · the genesis block is remembered today" : "Reserved · for whoever left the idea. Nobody has ever come" : TIPS[owner.kind] || "";
    const boards = new Map();
    const boardOf = (k) => { if (!boards.has(k)) boards.set(k, BL.deepLessons.board(k === "menu" ? MENU : typeof k === "string" ? { title: TABLETS[+k.slice(1)].head, mark: "◉", pages: TABLETS[+k.slice(1)].pages } : { title: IDEAS[k].head, mark: "◉", pages: IDEAS[k].pages })); return boards.get(k); };
    const talk = (k) => { const q = plebs[k]; hud.toast(PLEBS[k].says[q.said++ % PLEBS[k].says.length], "deep-pleb"); };
    return {
      seaside: new Set([dive, ...beds.map((b) => b.node)]), update, block, mark, tip, niches: SEATS, pour, steady, talk, knock, get ajar() { return ajar; }, get gazing() { return region_ === "below" ? seen : 0; }, hall: new Set(["toStill", "tablet", "door"]), live(set) { for (const q of plebs) set.add(q.cave.headOpen).add(q.cave.headClosed); }, toll, boardOf, current, kinds: new Set(["brine", "shrine", "offering", "niche", "keeper", "idea", "bar", "menu", "pleb", "door", "toPassage", "whale", "lounge", "wall"]),
      lightsOn(n, light) {
        n = light(n, STILL.x, FLOOR + 6, STILL.z, 21, 1.5, 1.08, 0.62); n = light(n, STILL.x - 10.4, FLOOR + 3.4, STILL.z, 10, 1.4, 0.86, 0.42); n = light(n, booth.x, FLOOR + 3.4, booth.z + 1.6, 8, 1, 0.8, 0.52);
        for (const c of COUCHES) n = light(n, STILL.x + Math.sin(c.a) * 11, FLOOR + 1.7, STILL.z + Math.cos(c.a) * 11, 5.5, 0.95, 0.62, 0.34);
        n = light(n, LANDING.x + 3.5, LOUNGE.y, LANDING.z, 11, 1.3, 0.86, 0.46); n = light(n, LANDING.x, LANDING.floor + 3.2, LANDING.z - 3, 10, 0.62, 0.46, 0.3);
        n = light(n, PASSAGE.mouth - 3.2, PASSAGE.y + 0.4, STILL.z, 5, 0.5, 0.3, 0.14);
        for (const [x, z] of PASSAGE_LIGHTS) n = light(n, x, PASSAGE.y + 3, STILL.z + z, 19, 0.45, 1.05, 1.05);
        return n;
      },
      get gold() { return gold; }, get ritual() { return ritual; }, get height() { return height; }, get marks() { return marks; },
      remember(on = true) { forced = on; look = 0; }, tide(on = true) { golden = on; goal = on ? 1 : 0; }, flow(k) { flow = k; },
      dispose() { empty(); if (unfeed) unfeed(); }
    };
  };
  BL.deepRooms = { STILL, LANDING, LINK, PASSAGE, LOUNGE, DIVE, IDEAS, holds, constrain, inArch, create };
})();
