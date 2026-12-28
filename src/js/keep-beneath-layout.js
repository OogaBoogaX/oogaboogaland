// Cold Storj - Beneath: the shape of the caves under Cold Storj's great ice cave, plain numbers and the air they leave,
// in that cave's own frame (keep-halls-layout.js `STORJ_CAVE`: x in from its mouth, z across, y the halls' own).
// keep-halls-layout.js adds this air to its columns, keep-beneath.js draws it.
//
// The way through: the hall's ice is cracked open in its middle (`HOLE`), and whoever goes in drops into the pool cavern
// (`POOL`), a round cave of waist-high water, with no way back up but to fly, or the ice die. From the pool a tunnel winds east to the stone halls (`HALL`: a plaza, a terrace along its
// north side up two flights, a sunken basin with a flight down into it, and a dais to the south), then a bridge
// (`BRIDGE`) crosses an abyss to the ice village (`VILLAGE`), a flight up from its middle either side (`STAIRS`). Past the pool it is all one passage along x, its middle,
// half width, walls and crown given by `KEYS` and eased between them. `GATES` are the barred ways on, sealed but for the
// last, open on the Frost Warden's arena (`ARENA`), a round black hall under a roof of ice, until his fight begins; `BOWLS` the fires.
(() => {
  "use strict";
  const BL = (typeof window !== "undefined" ? window : globalThis).BL, KL = BL.keepLayout, { PI, cos, sin, hypot, sqrt, floor, atan2 } = Math, TAU = 2 * PI, DEG = PI / 180;
  // The ice cave's floor, the pool's bed and its water, the lower caves' floor, and the abyss's bottom.
  const Y = { up: -12, bed: -34, water: -33.35, base: -33, deep: -95 }, RISE = 0.25;
  // Bank to bank over the abyss; all that lies past the bridge is placed from its far end (`FAR`).
  const NEAR = 208, FAR = NEAR + 82;
  // How thick the ice between the two caves is, down to the pool cavern's roof.
  const ROOF = -14.2;
  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v, ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

  // ---------- the hole, and the pool ----------
  // The hole's edge, `n` corners round it broken off by turns well in and well out of `r`, never past `most`.
  const HOLE = { x: 86, z: 0, r: 9, n: 42, most: 11.2, edge: [] };
  { const rand = BL.math.mulberry32(6102); for (let i = 0; i < HOLE.n; i++) HOLE.edge.push(Math.min(HOLE.most, HOLE.r + 0.7 * sin(i * 0.9) + (i % 2 ? 1 : -1) * (0.25 + rand() * 1.15))); }
  const holeR = (a) => { const t = ((a / TAU) % 1 + 1) % 1 * HOLE.n, i = floor(t) % HOLE.n, k = t - floor(t); return HOLE.edge[i] * (1 - k) + HOLE.edge[(i + 1) % HOLE.n] * k; };
  const POOL = { x: HOLE.x, z: 0, r: 13, door: 4.4, steps: { from: 10, run: 0.6 } };
  /** Whether the ice cave's floor is open over (lx, z). */
  const openAt = (lx, z) => { const dx = lx - HOLE.x, dz = z - HOLE.z, r = hypot(dx, dz); return r < HOLE.most && r < holeR(atan2(dz, dx)); };

  // ---------- the passage ----------
  // [x, its middle's z, half width, walls' height, crown's height].
  const KEYS = [
    [96, 0, 4.4, 3.4, 7], [110, 3, 4.6, 3.2, 7.4], [126, -3.4, 4.3, 3.2, 6.8], [141, 0, 4.6, 3.4, 7.2], [148, 0, 4.6, 3.6, 7.4],
    [154, 0, 19.5, 6.5, 14], [195, 0, 19.5, 6.5, 14], [201, 0, 4.6, 3.6, 7], [206.5, 0, 4.6, 3.6, 7],
    [NEAR + 8, 0, 75, 27, 57], [FAR - 8, 0, 75, 27, 57], [FAR + 1.5, 0, 4.8, 3.6, 7], [FAR + 5, 0, 5, 3.6, 7],
    [FAR + 8.5, 0, 12, 4, 9.5], [FAR + 14, 0, 17.5, 4.6, 12.5], [FAR + 24, 0, 19, 5, 14], [FAR + 34, 0, 17.5, 4.6, 12.5], [FAR + 39.5, 0, 12, 4, 9.5], [FAR + 43, 0, 5, 3.4, 7]
  ];
  const X0 = 98.2, X1 = FAR + 43, P = { mid: 0, half: 0, side: 0, tall: 0 };
  const passage = (lx) => {
    let i = 1;
    while (i < KEYS.length - 1 && KEYS[i][0] < lx) i++;
    const a = KEYS[i - 1], b = KEYS[i], t = ease((lx - a[0]) / (b[0] - a[0]));
    P.mid = a[1] + (b[1] - a[1]) * t; P.half = a[2] + (b[2] - a[2]) * t; P.side = a[3] + (b[3] - a[3]) * t; P.tall = a[4] + (b[4] - a[4]) * t;
    return P;
  };
  /** How far the wall on `side` (-1 or 1) of the passage at lx stands from its middle (after `passage(lx)`). */
  const wallAt = (lx, side) => P.half + (KL.noise(lx * 0.31 + side * 40, 9.3) - 0.5) * Math.min(1.6, P.half * 0.2);
  /** The crown over the floor at k across (-1 to 1 wall to wall), the same. */
  const crownAt = (k) => P.side + (P.tall - P.side) * sqrt(Math.max(0, 1 - k * k));

  // ---------- the stone halls ----------
  const HALL = {
    x0: 150, x1: 199, mid: 175,
    terrace: { z: -8, y: Y.base + 1.5, run: 0.5, flights: [[157.5, 163], [187, 192.5]] },
    basin: { x: 175, z: 4.2, a: 10.5, b: 6.8, bed: -35.4, water: -34.75, stair: { x0: 172.8, x1: 177.2, z: 11, run: 0.45 } },
    dais: { x0: 184.5, x1: 196, z: 13.5, y: Y.base + 0.75, run: 0.5, flight: [187.5, 193] }
  };
  const hallFloor = (lx, z) => {
    const T = HALL.terrace, B = HALL.basin, D = HALL.dais;
    if (z < T.z) return T.y;
    const up = (T.y - Y.base) / RISE;
    if (z < T.z + up * T.run) for (let i = 0; i < 2; i++) if (lx > T.flights[i][0] && lx < T.flights[i][1]) return Y.base + Math.ceil((T.z + up * T.run - z) / T.run) * RISE;
    const ex = (lx - B.x) / B.a, ez = (z - B.z) / B.b;
    if (ex * ex + ez * ez < 1) {
      const S = B.stair;
      return lx > S.x0 && lx < S.x1 ? Math.max(B.bed, Y.base - Math.ceil((S.z - z) / S.run) * RISE) : B.bed;
    }
    if (lx > D.x0 && lx < D.x1) {
      if (z > D.z) return D.y;
      const n = (D.y - Y.base) / RISE;
      if (z > D.z - n * D.run && lx > D.flight[0] && lx < D.flight[1]) return Y.base + Math.ceil((z - D.z + n * D.run) / D.run) * RISE;
    }
    return Y.base;
  };

  // ---------- the bridge ----------
  // From bank to bank (`x0`, `x1`), made as Cold Storj's bridge from its dock is (keep-layout.js `STORJ.bridge`, read by
  // the same `spanY`, `spanSoffit` and `spanRail`; keep-models.js `archBridge`), in a frame of its own: -z on along it
  // from `x0`, x across it, y the caves' own. Its deck runs `half` either side between whole parapets, rising a little
  // over its middle, on pointed arches over piers that go down into the dark, a cresset's pillar at each.
  const BRIDGE = { x0: NEAR, x1: FAR, x: 0, half: 3.5, halfW: 4.2, rail: 1.1, thick: 0.9, z0: 0, z1: NEAR - FAR, peak: Y.base + 1.6, low: -64,
    profile: [[0, Y.base], [-3, Y.base], [-21, Y.base + 1.6], [NEAR - FAR + 21, Y.base + 1.6], [NEAR - FAR + 3, Y.base], [NEAR - FAR, Y.base]],
    arches: [], pillars: [-1.3], pillar: 2.6, pillarZ: 4.5, pillarR: 0.7, spans: [], cressets: [], gaps: [], dice: [], die: 1.2 };
  for (let i = 0; i < 5; i++) { const bay = (FAR - NEAR) / 5, e = -i * bay; BRIDGE.arches.push([e - 1.7, e - bay + 1.7]); BRIDGE.pillars.push(i < 4 ? e - bay : NEAR - FAR + 1.3); }
  // Up from its middle a flight either side (`STAIRS`), out over the dark to a landing with a gatehouse on it, whose black
  // passage the bridge's second enemies come out of (keep-beneath-foes.js). The same on both sides, so by how far across
  // z is alone: `half` the flight's half width, from `z0`, `n` treads `run` deep, to the landing from `z1`, `wide` either
  // side; the gatehouse from `gate` to `z2`, its passage `door.half` wide, under a pointed arch from `door.spring`, back
  // to `back`; parapets `side` thick and `rail` high; all of it `thick` under a tread. A fire `bowls` either side.
  const STAIRS = { x: (NEAR + FAR) / 2, half: 2.3, side: 0.5, rail: 1.1, thick: 1.2, z0: BRIDGE.halfW, n: 40, run: 0.45, y0: BRIDGE.peak, y1: 0, z1: 0, wide: 3.9, gate: 27.4, back: 33.6, z2: 35, tall: 8.6, door: { half: 1.8, spring: 3.2 }, bowls: [[-3, 24.8], [3, 24.8]] };
  STAIRS.y1 = STAIRS.y0 + STAIRS.n * RISE; STAIRS.z1 = STAIRS.z0 + STAIRS.n * STAIRS.run;
  // Torches on either parapet of each flight, from its foot to its head, each on the coping of the pair of treads it is by:
  // `x` from the flight's middle, `z` across (the one flight's; the other's the same at -z), `y` the coping's top.
  STAIRS.torches = [2, 12, 22, 34].flatMap((i) => [-1, 1].map((s) => ({ x: s * (STAIRS.half + STAIRS.side / 2), z: STAIRS.z0 + (i + 1) * STAIRS.run, y: STAIRS.y0 + (i + 2) * RISE + STAIRS.rail })));
  BRIDGE.gaps.push([BRIDGE.x0 - STAIRS.x + STAIRS.half, BRIDGE.x0 - STAIRS.x - STAIRS.half]);
  /** The tread or landing of either flight at (lx, z), out to its parapets, or NaN. */
  const stairsAt = (lx, z) => {
    const S = STAIRS, d = Math.abs(lx - S.x), a = Math.abs(z);
    if (a < S.z0 || a > S.z2 || d > (a < S.z1 ? S.half + S.side : S.wide + S.side)) return NaN;
    return a < S.z1 ? S.y0 + Math.ceil((a - S.z0) / S.run + 1e-9) * RISE : S.y1;
  };
  /** The arch of the gatehouse's passage over its floor, `d` from its middle, or 0 in its jambs. */
  const doorTop = (d) => { const D = STAIRS.door, R = D.half * 2; return d >= D.half ? 0 : D.spring + sqrt(R * R - (d + D.half) * (d + D.half)); };
  KL.spanInit(BRIDGE);
  const deckAt = (lx) => KL.spanY(BRIDGE, BRIDGE.x0 - lx);
  // Twenty-one of the ice dice set in the path, their tops level with its flags: `x` along the caves and `z` across, each
  // turned a little its own way and tipped with the deck (`tilt`), and the numeral it shows (`n`, I to XII, each of the
  // twelve on one at least). None meets another, a parapet or a bank.
  {
    const rand = BL.math.mulberry32(2121), D = BRIDGE.dice, reach = BRIDGE.die * 0.75, nums = [];
    for (let i = 0; i < 21; i++) nums.push(i < 12 ? i + 1 : 1 + floor(rand() * 12));
    for (let i = 20; i > 0; i--) { const j = floor(rand() * (i + 1)), t = nums[i]; nums[i] = nums[j]; nums[j] = t; }
    while (D.length < 21) {
      const x = BRIDGE.x0 + 3 + rand() * (BRIDGE.x1 - BRIDGE.x0 - 6), z = (rand() * 2 - 1) * (BRIDGE.half - reach - 0.1);
      if (D.some((d) => hypot(d.x - x, d.z - z) < reach * 2 + 0.25)) continue;
      D.push({ x, z, y: deckAt(x), turn: (rand() - 0.5) * 1.2, tilt: atan2(deckAt(x + 0.5) - deckAt(x - 0.5), 1), n: nums[D.length] });
    }
  }
  // Below this a body off the broken hallway behind the arena is gone; off the bridge, at the rock and ice far under it (keep-beneath.js `bedAt`), waking on the bank it came from (`banks`).
  const LOST = -66;
  BRIDGE.banks = [{ x: BRIDGE.x0 - 3, z: 0, y: Y.base, yaw: PI / 2 }, { x: BRIDGE.x1 + 3, z: 0, y: Y.base, yaw: -PI / 2 }];

  // ---------- the village ----------
  const VILLAGE = { x: FAR + 24, z: 0, huts: [38, 88, 138, 222, 272, 322].map((d, i) => ({ x: FAR + 24 + cos(d * DEG) * 12, z: sin(d * DEG) * 12, r: 2.5 + (i * 7 % 3) * 0.15, h: 4.2, turn: atan2(-cos(d * DEG), -sin(d * DEG)) })) };

  // ---------- the barred ways on ----------
  // Each a gateway standing out from the wall behind it, (x, z) its middle on the wall's face, `turn` the way it looks,
  // `half` its opening's half width, `spring` where its arch starts.
  const GATE_DEPTH = 1.5;
  const GATES = [
    { id: "great", x: 175, z: -18.2, y: HALL.terrace.y, turn: 0, half: 2.6, spring: 3 },
    { id: "south", x: 190.2, z: 18.2, y: HALL.dais.y, turn: PI, half: 1.6, spring: 2.1 },
    { id: "tunnel", x: 119, z: 4.3, y: Y.base, turn: PI, half: 1.4, spring: 1.8 },
    { id: "far", x: FAR + 41.2, z: 0, y: Y.base, turn: -PI / 2, half: 2, spring: 2.4 }
  ];
  /** How high a gate's arch is over its floor, `d` from its middle. */
  const gateTop = (G, d) => G.spring + sqrt(Math.max(0, 4 * G.half * G.half - (d + G.half) * (d + G.half)));
  // The arena behind the far gate (`far`): a round hall about (`x`, `z`), `r` to its wall, which is `wall` high under a
  // dome `tall` in the middle, a way `way.half` wide and `way.tall` high in to it from the gate, whose front is at `front`;
  // the ice dice float `die.y` over its floor, one alone in the very middle and more in a ring `die.ring` out (`dieAt`).
  // Opposite the gate a wide hallway (`hall`: `half`, `tall`) goes on from its wall at `hall.x0` into the dark, its floor
  // broken off at `hall.edge` over an abyss as deep as the bridge's; the Frost Warden waits `hall.post` short of that.
  // `x1` is its far end. The hallway has a gate too, just inside its mouth (`hall.bars`, its bars' middle), down only while `hall.shut`
  // (keep-boss.js `sealed`). `shut` while the gate's bars are down: a page lifts them (scene-keep-halls.js `arenaLife`), the
  // Keep object never does, so no enemy it runs goes in or out.
  const FAR_GATE = GATES[3], ARENA = { x: X1 + 31.5, z: 0, r: 28.5, wall: 11.5, tall: 19, front: FAR_GATE.x - GATE_DEPTH, x1: 0, hall: { half: 5.6, tall: 9, long: 30, x0: 0, edge: 0, post: 4, bars: 0, shut: false }, way: { half: FAR_GATE.half, tall: 5.9 }, die: { y: 1.6, ring: 2.6 }, shut: true };
  { const A = ARENA, H = A.hall; H.x0 = A.x + sqrt(A.r * A.r - H.half * H.half); H.edge = H.x0 + H.long; H.bars = H.x0 + 1; A.x1 = Math.ceil(H.edge) + 14; }
  /** The arena's roof over its floor, `d` from its middle. */
  const domeAt = (d) => ARENA.wall + (ARENA.tall - ARENA.wall) * sqrt(Math.max(0, 1 - d * d / (ARENA.r * ARENA.r)));
  /** Whether (lx, z) is in the arena or its hallway, or in the way to it past the gate's bars. */
  const inArena = (lx, z) => lx > ARENA.front + 0.6 && hypot(lx - ARENA.x, z - ARENA.z) < ARENA.r + 1 || lx > ARENA.front + 0.6 && lx < ARENA.x1 && Math.abs(z) < (lx < ARENA.x ? ARENA.way.half : ARENA.hall.half);
  /** Where the `i`th of `n` ice dice floats, into `out` (`x`, `z`). */
  const dieAt = (i, n, out) => { const a = i / n * TAU, r = n > 1 ? ARENA.die.ring : 0; out.x = ARENA.x + cos(a) * r; out.z = ARENA.z + sin(a) * r; return out; };

  // ---------- what stands on the floors ----------
  // Fires in stone bowls: [x, z].
  const BOWLS = [[104, -2.4], [104.6, 6], [115.5, 5.2], [122.5, -6.2], [131, 0.6], [133, -5.6], [142, 3.5], [142, -3.5],
    [170.6, -16.6], [179.4, -16.6], [163.8, -8.9], [186.2, -8.9], [156, 7], [165, 13.5], [186.8, 12.4], [193.8, 12.4], [198.5, 3], [198.5, -3],
    [205.6, 3.1], [205.6, -3.1], [FAR + 2.4, 3.2], [FAR + 2.4, -3.2]];
  const BOWL = { r: 0.55, h: 1.05 };
  // Broken walls: [x0, z0, x1, z1, height], each along x or along z.
  const WALLS = [[164.4, -8, 170.5, -8, 1.1], [172.2, -8, 178, -8, 0.8], [180, -8, 185.6, -8, 1.2], [193.2, -8, 196.5, -8, 1.5], [153.8, -8, 156.6, -8, 1.6],
    [161.5, 8.6, 161.5, 12.6, 1.3], [161.5, 12.6, 167, 12.6, 0.8], [179.5, 12.6, 183.5, 12.6, 1.0], [156.5, 15.5, 160.5, 15.5, 1.7], [189, 3.5, 189, 7.5, 1.2]];
  const WALL_T = 0.7;
  // Carved stone chests: [x, z, turned along z].
  const CHESTS = [[168, 15.4, 0], [173.2, 16.4, 0], [180.5, 15.6, 1], [184, -13.5, 1], [166, -13.6, 0], [158.6, 3.6, 1]];
  const CHEST = { w: 1.7, d: 1, h: 0.95 };
  // Ice standing up out of the floor: [x, z, how far across, how tall].
  const CRYSTALS = [[80, -5.5, 0.8, 4.5], [92.5, -6.4, 0.7, 3.6], [79.2, 5, 0.6, 3], [90, 7.6, 0.5, 2.4], [108, 7, 0.6, 2.8], [128, -7, 0.6, 3], [137, 3.6, 0.5, 2.2],
    [156, -14.5, 1.3, 7], [166.5, -17, 1.1, 6], [184.8, -17.2, 1.2, 6.8], [194, -15, 1.4, 8], [157.5, 11.5, 0.9, 4.6], [176.5, 17.4, 1, 5.4], [195.6, 9, 1.1, 6], [166.5, 2, 0.5, 2.6], [182.5, 6, 0.55, 3], [171, 6.4, 0.4, 1.9],
    [FAR + 12, 12.5, 1, 5.5], [FAR + 12, -12.8, 1.1, 6], [FAR + 37, 7.6, 1, 5.4], [FAR + 37, -7.8, 0.9, 5], [FAR + 24, 17.6, 1.2, 6.6], [FAR + 24.5, -17.6, 1.1, 6]];
  // The same as a body meets them: rounds [x, z, r, h] and boxes [x0, x1, z0, z1, h], each `h` over the floor, but never up
  // through the ice into the cave above (`ROOF`).
  const ROUNDS = [...BOWLS.map(([x, z]) => [x, z, BOWL.r, BOWL.h]), ...CRYSTALS.map(([x, z, r, h]) => [x, z, r * 1.15, h * 0.8]), ...VILLAGE.huts.map((h) => [h.x, h.z, h.r + 0.1, h.h])];
  const BOXES = [...WALLS.map(([x0, z0, x1, z1, h]) => x0 === x1 ? [x0 - WALL_T / 2, x0 + WALL_T / 2, z0, z1, h] : [x0, x1, z0 - WALL_T / 2, z0 + WALL_T / 2, h]),
    ...CHESTS.map(([x, z, t]) => { const w = (t ? CHEST.d : CHEST.w) / 2, d = (t ? CHEST.w : CHEST.d) / 2; return [x - w, x + w, z - d, z + d, CHEST.h]; }),
    ...GATES.slice(0, 3).map((g) => { const w = g.half + 0.9, along = Math.abs(sin(g.turn)) > 0.5, s = Math.round(along ? sin(g.turn) : cos(g.turn)), n = Math.min(0, s * GATE_DEPTH) - (s > 0 ? 2.5 : 0), f = Math.max(0, s * GATE_DEPTH) + (s < 0 ? 2.5 : 0); return along ? [g.x + n, g.x + f, g.z - w, g.z + w, 30] : [g.x - w, g.x + w, g.z + n, g.z + f, 30]; })];

  // ---------- its air ----------
  const AIR = { floor: 0, ceil: 0, deck: NaN };
  /** The lower caves' air over (lx, z), into `AIR`: its floor and roof, and the bridge's deck over it (NaN for none), out
   *  to its parapets' outer faces. */
  const airOver = (lx, z) => {
    AIR.deck = NaN;
    const dx = lx - POOL.x, r = hypot(dx, z);
    if (r < POOL.r) {
      AIR.ceil = ROOF; AIR.floor = Y.bed;
      if (dx > POOL.steps.from && Math.abs(z) < POOL.door) AIR.floor = Math.min(Y.base, Y.bed + Math.ceil((dx - POOL.steps.from) / POOL.steps.run) * RISE);
      return true;
    }
    if (lx > X1) {
      const V = ARENA, H = V.hall, d = hypot(lx - V.x, z - V.z), back = lx > V.x;
      if (d >= V.r && (Math.abs(z) >= (back ? H.half : V.way.half) || lx >= V.x1)) return false;
      AIR.floor = lx < H.edge ? Y.base : Y.deep; AIR.ceil = Y.base + (d < V.r ? domeAt(d) : back ? H.tall : V.way.tall);
      return true;
    }
    if (lx < X0) return false;
    passage(lx);
    const across = z - P.mid, k = across / wallAt(lx, across < 0 ? -1 : 1);
    if (Math.abs(k) >= 1) return false;
    AIR.ceil = Y.base + crownAt(k);
    if (lx > BRIDGE.x0 && lx < BRIDGE.x1) { AIR.floor = Y.deep; AIR.deck = Math.abs(z) < BRIDGE.halfW ? deckAt(lx) : stairsAt(lx, z); }
    else AIR.floor = lx > HALL.x0 && lx < HALL.x1 ? hallFloor(lx, z) : Y.base;
    return true;
  };
  /** The lower caves' column over (lx, z), through the caller's `addAir` and `addSolid`; `visual` for the camera, which
   *  only the masonry stops. */
  const column = (lx, z, visual, addAir, addSolid) => {
    if (!airOver(lx, z)) return;
    const { floor: f, ceil: c, deck: d } = AIR;
    addAir(f, c);
    if (openAt(lx, z)) addAir(c - 0.01, Y.up + 0.01);
    // A pillar stands out past its parapet.
    if (d !== d && !visual && lx > BRIDGE.x0 && lx < BRIDGE.x1 && Math.abs(z) < BRIDGE.pillarZ + BRIDGE.pillarR) { const top = KL.spanRail(BRIDGE, z, BRIDGE.x0 - lx); if (top !== null) addSolid(f, top); }
    if (d === d && Math.abs(z) >= BRIDGE.halfW) {
      const S = STAIRS, a = Math.abs(z), o = Math.abs(lx - S.x), pier = a > S.z1 + 1;
      if (a > S.gate) {
        const top = a > S.back ? 0 : doorTop(o);
        addSolid(f, top ? d : d + S.tall);
        if (top) addSolid(d + top, d + S.tall);
      } else {
        const wall = !visual && (a < S.z1 ? o > S.half : o > S.wide || a < S.z1 + S.side && o > S.half);
        let top = wall ? d + S.rail : d;
        if (!visual) for (let i = 0; i < S.bowls.length; i++) if (hypot(lx - S.x - S.bowls[i][0], a - S.bowls[i][1]) < BOWL.r) top = d + BOWL.h;
        addSolid(pier ? f : d - S.thick, top);
      }
    } else if (d === d) {
      const u = BRIDGE.x0 - lx, rail = visual ? null : KL.spanRail(BRIDGE, z, u);
      addSolid(Math.max(f, KL.spanSoffit(BRIDGE, u)), rail === null ? d : rail);
    }
    // The far gate: its jambs and the stone over its arch, on back to the arena, and its bars while they are down.
    if (lx > ARENA.front && lx <= X1) {
      const a = Math.abs(z), G = FAR_GATE;
      if (a < G.half + 0.9) addSolid(a < G.half ? f + gateTop(G, a) : f, c + 1);
      if (ARENA.shut && !visual && a < G.half && lx > ARENA.front + 0.3 && lx < ARENA.front + 0.9) addSolid(f, c + 1);
    }
    if (visual) return;
    if (ARENA.hall.shut && lx > ARENA.hall.bars - 0.3 && lx < ARENA.hall.bars + 0.3) addSolid(f, c + 1);
    for (let i = 0; i < ROUNDS.length; i++) { const s = ROUNDS[i], x = lx - s[0], y = z - s[1]; if (x < s[2] && x > -s[2] && x * x + y * y < s[2] * s[2]) addSolid(f, f + s[3]); }
    for (let i = 0; i < BOXES.length; i++) { const s = BOXES[i]; if (lx > s[0] && lx < s[1] && z > s[2] && z < s[3]) addSolid(f, Math.min(ROOF, f + s[4])); }
  };

  BL.keepBeneathLayout = { Y, RISE, ROOF, HOLE, holeR, POOL, openAt, KEYS, X0, X1, P, passage, wallAt, crownAt, HALL, hallFloor, BRIDGE, STAIRS, stairsAt, doorTop, deckAt, LOST, VILLAGE, GATES, GATE_DEPTH, gateTop, FAR_GATE, ARENA, domeAt, inArena, dieAt, BOWLS, BOWL, WALLS, WALL_T, CHESTS, CHEST, CRYSTALS, airOver, AIR, column };
})();
