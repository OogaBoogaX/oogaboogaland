// The Byzantine Keep's interior, pure and loadable in Node: the keep behind its great door, one great round tower of
// four levels a storey each (keep-layout.js `KEEP` is the same tower from outside), and the six curtain towers' insides,
// each a spiral stair up to a room at its top. One frame holds them all: the keep about `KC`, its door at z 0.4 out (y 0
// the lounge's floor, +z out through the door), and each tower `TOWER_SPAN` along x from the last, far past the camera's
// reach, so whoever is in one never sees another.
//
// The keep from the bottom up, every level round: the great lounge, its hearth at the back with a couch in an arc before it and candles floating in a ring over
// its middle; the alchemy room and its twelve stations in a ring round its cauldron; the Shield Hall,
// an open floor with shields round its wall and the orange mage in the middle of it; and the top level under the spire, an arcade open to the
// night through great arches with a firepit in the middle and eight high seats round it. The alchemy room and the
// Shield Hall open to the night through the same great arches (keep-layout.js `KEEP.arcades`) wherever the stair does not
// climb the wall behind them, and keep lancets there. One long
// stair climbs the inside of the wall from the lounge to the top level, a quarter turn a storey (`STAIR`).
//
// Everything that is open is said once, as the air over each column of the frame (`columns`): a room's volume, the gap
// the stair cuts through a floor, a door through a wall, less what stands in it (the stair's steps, a railing, a cell's
// walls, the furniture). The scene walks, stands and flies by it (`supportAt`, `clearAt`, `ceilingAt`), the camera
// keeps to it (`airAt`), and keep-halls-models.js cuts the voxels from it, so what is drawn and what is walked never
// disagree. `columns(x, z, out, visual)` writes the column's open intervals into `out` as bottom, top pairs, lowest
// first, and returns how many; `visual` adds what only the eye uses (window niches, the hearth's mouth, the parapet the
// keep's own model draws) and leaves out the furniture, which is drawn apart.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const TAU = Math.PI * 2;
  // A voxel, the walls' thickness, the most a body steps up or down, and a railing's height (five voxels).
  const U = 0.1875, T = 0.8, STEP = 0.45, RAIL = 5 * U;
  const KL = BL.keepLayout, KEEP = KL.KEEP;
  const IN = T / 2;
  // The levels, a storey each: the lounge on the yard, the Shield Hall over that (level `upper`, its room `armory`, which it once was), the
  // alchemy room over that (level `armory`, the name it was built under), and the top level, an open arcade under the spire (still `roof`); `SKY` is as high as the open air goes.
  const LEVELS = { ground: { floor: 0, ceil: 62 * U }, upper: { floor: 64 * U, ceil: 126 * U }, armory: { floor: 128 * U, ceil: 190 * U }, roof: { floor: 192 * U, ceil: 254 * U } };
  const ROOF = LEVELS.roof.floor, SKY = 96;
  // The levels by name, the highest first, as the sign by the keep's door carves them (the rooftop is Founders Hall).
  const LEVEL_NAMES = ["FOUNDERS HALL", "ALCHEMY ROOM", "SHIELD HALL", "GREAT LOUNGE"];
  // The keep's round about `KC`: its rooms `R` to their wall's face, the wall `RW` to its outer face (keep-layout.js
  // `KEEP`, whose door is this frame's z 0.4 out).
  const KC = { x: 0, z: -(KEEP.r - 0.4) }, RW = KEEP.r, R = KEEP.r - KEEP.wall;
  const BAL = KL.BALCONY;
  // To the eye the rooms' voxel wall stands `R_EYE` out, behind the blocks laid round it (keep-halls-models.js `liner`).
  const R_EYE = R + 0.3;
  // The rooms' bounds, for whatever reads a rectangle: [x0, x1, z0, z1] round the keep.
  const K = { x0: KC.x - RW, x1: KC.x + RW, z0: KC.z - RW, z1: KC.z + RW };
  const OUT = K;

  // ---------- the rooms ----------
  // A room: its round, its floor and ceiling. `style` dresses its stone.
  const room = (id, name, level, style, r = R) => ({ id, name, level, r, x0: KC.x - r, x1: KC.x + r, z0: KC.z - r, z1: KC.z + r, style, floor: LEVELS[level].floor, ceil: LEVELS[level].ceil, vault: null });
  const ROOMS = [
    room("lounge", "Great Lounge", "ground", "hall"),
    room("armory", "Shield Hall", "upper", "stone"),
    room("alchemy", "Alchemy Room", "armory", "stone"),
    room("roof", "Founders Hall", "roof", "roof")
  ];
  const ROOM = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
  const ceilAt = (r) => r.ceil;
  const inRoom = (r, x, z) => Math.hypot(x - KC.x, z - KC.z) < r.r;
  // An opening's top `t` across from its middle: its jambs to the springing, then two arcs struck from the far jambs.
  const archTop = (half, spring, t) => {
    const a = Math.abs(t);
    return a >= half ? -Infinity : spring + Math.sqrt(4 * half * half - (a + half) * (a + half));
  };
  // The great door, through the front of the wall to the yard.
  const DOORS = [{ a: "lounge", b: null, axis: "z", at: KC.z + R, from: -KEEP.door.half, to: KEEP.door.half, level: "ground", floor: 0, half: KEEP.door.half, mid: 0, spring: KEEP.door.spring, exit: true }];

  // ---------- the stair ----------
  // One long stair up the inside of the wall from the lounge's floor to the top level, a band from `r0` out to the wall,
  // `steps` steps a voxel high and a quarter turn (`turn`) each storey, starting `start` round from +x toward +z (so it
  // rises round the lounge's left side clear of its hearth, and comes out on the rooftop at its back). Each step is a stone slab `thick` deep, a parapet `RAIL` high on its
  // inner edge wherever it stands more than `open` over the floor beside it, so it is stepped onto from the side at its foot; and where it rises through a floor, that
  // floor is open over it from `HOLE` of the way up the storey (headroom), railed round the opening.
  const STAIR = { r0: R - 4.4, start: 155 * Math.PI / 180, turn: Math.PI / 2, steps: 64, thick: 0.6, hole: 0.74, open: 2.4, landing: 0.22 };
  const STOREYS = [LEVELS.ground, LEVELS.upper, LEVELS.armory, LEVELS.roof];
  // Each storey's flight starts with a flat landing on its floor, `landing` of its quarter turn long, before its steps
  // climb the rest of the way to the floor over it.
  STAIR.dt = STAIR.turn * (1 - STAIR.landing) / STAIR.steps;
  STAIR.end = STAIR.turn * (STOREYS.length - 1);
  const aroundK = (a) => { const u = (a - STAIR.start) % TAU; return u < 0 ? u + TAU : u; };
  const treadOf = (u) => {
    if (u >= STAIR.end) return null;
    const k = Math.floor(u / STAIR.turn), f = u - k * STAIR.turn - STAIR.landing * STAIR.turn, base = STOREYS[k].floor;
    return f < 0 ? base : base + (Math.floor(f / STAIR.dt) + 1) * U;
  };
  const floorUnder = (y) => { let f = LEVELS.ground.floor; for (const L of STOREYS) if (L.floor <= y + 1e-6) f = L.floor; return f; };
  // Over a flight's last steps, within `top` of the floor it comes up to, neither the step's parapet nor the railing
  // round the floor's opening stands, so a body steps off the stair onto that floor (or onto the stair from it) from
  // the side as well as along it.
  STAIR.top = 2.4;
  const nearTop = (tread) => { for (const L of STOREYS) if (L.floor > tread + 1e-6) return L.floor - tread < STAIR.top; return false; };
  // A step's stone runs down `thick` under its tread, or to the floor beside it where that is nearer.
  const underOf = (tread) => { const f = floorUnder(tread); return tread - STAIR.thick < f + 0.5 ? f - 0.05 : tread - STAIR.thick; };
  // Which part of the stair (1 a step's stone, 2 a parapet) a point stands in, or 0; and the openings in the floors.
  const HOLES = [1, 2, 3].map((k) => ({ u0: (k - 1 + STAIR.hole) * STAIR.turn, u1: k * STAIR.turn, from: STOREYS[k - 1].ceil, to: STOREYS[k].floor }));
  const stairPart = (x, y, z) => {
    const dx = x - KC.x, dz = z - KC.z, r = Math.hypot(dx, dz);
    if (r < STAIR.r0 - U || r >= R) return 0;
    const u = aroundK(Math.atan2(dz, dx)), tread = treadOf(u);
    if (tread !== null && y < tread && y > underOf(tread) && r >= STAIR.r0) return 1;
    if (tread !== null && r < STAIR.r0 && y > underOf(tread) && y < tread + RAIL && tread - floorUnder(tread) > STAIR.open && !nearTop(tread)) return 2;
    for (const h of HOLES) {
      if (u < h.u0 || u >= h.u1 || y < h.to || y > h.to + RAIL || (tread !== null && h.to - tread < STAIR.top)) continue;
      if (r < STAIR.r0 || (u - h.u0) * r < U) return 2;
    }
    return 0;
  };

  // ---------- places round the keep ----------
  const DEG = Math.PI / 180;
  const polar = (a, r) => [KC.x + Math.cos(a) * r, KC.z + Math.sin(a) * r];
  const inward = (x, z) => Math.atan2(-(x - KC.x), -(z - KC.z));
  // Stone that stands in every column it covers, [x0, x1, z0, z1, y0, y1]: the hearth's chimney breast out of the
  // lounge's back wall, in three pieces either side of the hearth's mouth and over it.
  const BACK = KC.z - R;
  const STONES = [[-2.3, -1.5, BACK - 0.4, BACK + 1.3, 0, LEVELS.ground.ceil], [1.5, 2.3, BACK - 0.4, BACK + 1.3, 0, LEVELS.ground.ceil], [-1.5, 1.5, BACK - 0.4, BACK + 1.3, 2.7, LEVELS.ground.ceil]];

  // ---------- windows and the hearth ----------
  // The keep's lancets (keep-layout.js `KEEP.windows`), open through the wall: at `a` round, their sill and springing over the floor, `half` across.
  const WINDOWS = KEEP.windows.map((w) => ({ ...w, room: w.floor === KEEP.armory ? "alchemy" : w.floor > 0 ? "armory" : "lounge" }));
  // The levels under the top one open through the wall in its great arches (keep-layout.js `KEEP.arcades`), each with
  // its room.
  const ARCADES = KEEP.arcades.filter((l) => l.floor < KEEP.roof).map((l) => ({ ...l, room: l.floor === KEEP.armory ? "alchemy" : "armory" }));
  // The lounge's hearth, cut back into the chimney breast: `half` wide, `top` tall, `depth` deep from the breast's face.
  const HEARTHS = [{ room: "lounge", axis: "z", at: BACK + 0.9, into: 1, along: 0, half: 1.5, top: 2.7, depth: 1.25, floor: 0 }];

  // ---------- the furniture ----------
  // Each lancet stands open through the wall behind iron bars half way through the wall.
  // A piece of furniture: its kind, where it stands (its room's floor under it), how it turns, and what of it stands in
  // a walker's way, [half across, half along, height] about its middle before it turns.
  const PROPS = [];
  const SIZE = {
    armchair: [0.63, 0.63, 2.7], sideTable: [0.35, 0.35, 0.7], station: [0.6, 0.45, 1.5], stationWare: [0, 0, 0], cauldron: [1.65, 1.65, 1.6], brewStand: [0, 0, 0], shelf: [0, 0, 0], shelfFrame: [1.6, 0.26, 2.6],
    weaponRack: [1.15, 0.42, 2.3], shieldStand: [1.2, 0.4, 2.2], armsTable: [1.5, 0.8, 0.95], wallShield: [0, 0, 0], numeral: [0, 0, 0], anvil: [0.5, 0.35, 0.85], grindstone: [0.55, 0.45, 1.05], arrowBarrel: [0.42, 0.42, 1.3],
    firepit: [1.9, 1.9, 1.1], roundTable: [0, 0, 0], roofChair: [0.85, 0.85, 3.9], mage: [0.6, 0.6, 3.2], keg: [0.4, 0.4, 0.9],
    rug: [0, 0, 0], windowBars: [0, 0, 0], banner: [0, 0, 0], mantel: [0, 0, 0], fireJamb: [0.55, 0.42, 4.6], logs: [1.5, 0.5, 2.6], chandelier: [0, 0, 0]
  };
  const put = (k, roomId, x, z, turn = 0, o = {}) => PROPS.push({ k, room: roomId, x, z, turn, y: o.y ?? ROOM[roomId].floor, ...o });
  for (const w of WINDOWS) { const r = R + KEEP.wall * 0.55; put("windowBars", w.room, KC.x + Math.cos(w.a) * r, KC.z + Math.sin(w.a) * r, -(w.a + Math.PI / 2), { y: w.floor + w.sill, w: w.half, h: w.spring - w.sill }); }
  // Seats a visitor sits in (crew.js `sitPlayer`): where, facing which way, the seat's top.
  const SEATS = [];
  // The lounge: the hearth's mantel and its fire, a rug before it, and the couch in an arc facing it with a table at
  // either end.
  const HEARTH_AT = { x: 0, z: BACK + 0.4 };
  put("mantel", "lounge", 0, BACK + 1.3);
  // The clustered columns either side of the hearth's arch stand in a walker's way.
  for (const sx of [-1, 1]) put("fireJamb", "lounge", sx * 3.05, BACK + 1.72);
  put("logs", "lounge", 0, BACK + 0.8);
  put("rug", "lounge", 0, HEARTH_AT.z + 7.4, 0, { w: 9, d: 6.4, color: "#5a1f24" });
  // The couch (keep-couch.js), round a point 3 m before the hearth, clear of its heat: its `seats` from `front` to `back` out and `half` either side
  // of straight ahead, `seat` high, each sat in `sit` out; its back `tall`, leaning `lean` out a metre, `thick` at its
  // most; its crests' and its pelts' places on it, [round, half across]; and the post at either end.
  const COUCH = { x: HEARTH_AT.x, z: HEARTH_AT.z + 3, seats: 5, half: 42.5 * DEG, front: 5.1, sit: 5.6, back: 5.94, thick: 0.22, seat: 0.5, tall: 1.6, lean: 0.1,
    crest: { at: 25.5 * DEG, half: 7.1 * DEG }, furs: [[-37.55, 4.95], [-12.75, 5.65], [12.75, 5.65], [37.55, 4.95]].map(([at, half]) => [at * DEG, half * DEG]),
    post: { at: 44.8 * DEG, r: 5.36, half: 0.27, tall: 2.6 } };
  for (let i = 0; i < COUCH.seats; i++) {
    const a = COUCH.half * ((2 * i + 1) / COUCH.seats - 1);
    SEATS.push({ x: COUCH.x + Math.sin(a) * COUCH.sit, z: COUCH.z + Math.cos(a) * COUCH.sit, y: COUCH.seat, floor: 0, ry: a + Math.PI });
  }
  for (const s of [-1, 1]) { const a = s * 52 * DEG; put("sideTable", "lounge", Math.sin(a) * 5.6, COUCH.z + Math.cos(a) * 5.6, a + Math.PI); }
  // How high the couch stands at (x, z), 0 where it doesn't.
  const couchTop = (x, z) => {
    const dx = x - COUCH.x, dz = z - COUCH.z, r = Math.hypot(dx, dz);
    if (r < COUCH.front - 0.4 || r > COUCH.back + COUCH.thick) return 0;
    const a = Math.abs(Math.atan2(dx, dz)), P = COUCH.post;
    if (Math.abs(a - P.at) * P.r < P.half && Math.abs(r - P.r) < P.half) return P.tall;
    return a > COUCH.half || r < COUCH.front - 0.04 ? 0 : r < COUCH.back ? COUCH.seat : COUCH.tall;
  };
  // The alchemy room, whose quests are run from its middle (keep-alchemy.js): twelve stations in a ring round the great
  // cauldron over its fire there, twice a cauldron's width, on a floor of planks; shelves of
  // jars on the front wall, and a chandelier.
  const UP = ROOM.alchemy.floor;
  // The ring leaves a gap where the stair comes up through the floor and goes on up to the rooftop.
  const STAIR_UP = STAIR.start + 2 * STAIR.turn, GAP = 58 * DEG;
  // Each station (`STATIONS`) a carved lectern facing the cauldron, an alchemist's piece on its ledge, and before it one of the top level's
  // high seats at `CHAIR` its size there, sat in facing the lectern and stood up from behind it, its numeral on its back.
  const CHAIR = 0.7, STATIONS = [];
  for (let k = 0; k < 12; k++) {
    const [x, z] = polar(STAIR_UP + GAP / 2 + (k + 0.5) * (TAU - GAP) / 12, 9.8), turn = inward(x, z), fx = Math.sin(turn), fz = Math.cos(turn), cx = x + fx * 1.25, cz = z + fz * 1.25;
    STATIONS.push({ x, z, turn });
    put("station", "alchemy", x, z, turn);
    put("stationWare", "alchemy", x - fx * 0.34, z - fz * 0.34, turn, { index: k, y: UP + 0.7, size: 0.55 });
    put("armchair", "alchemy", cx, cz, turn + Math.PI, { size: CHAIR });
    put("numeral", "alchemy", cx, cz, turn + Math.PI, { index: k });
    SEATS.push({ x: cx, z: cz, y: UP + 0.54, floor: UP, ry: turn + Math.PI, station: k, walk: { x: cx + fx * 1.15, z: cz + fz * 1.15 } });
  }
  put("cauldron", "alchemy", KC.x, KC.z, 0, { fire: true, big: true });
  put("brewStand", "alchemy", KC.x, KC.z);
  put("shelf", "alchemy", 0, KC.z + R - 0.32, Math.PI);
  put("shelfFrame", "alchemy", 0, KC.z + R - 0.32, Math.PI);
  put("chandelier", "alchemy", KC.x, KC.z, 0, { y: UP + 8.6, r: 1.6 });
  // The Shield Hall (room `armory`): an open floor, shields round its wall, and a chandelier.
  const ARM = ROOM.armory.floor;
  // Shields with crossed axes high on its wall, one on each pier clear of the stair.
  for (const deg of [0, 45, 90, 135, 180, 225]) { const [x, z] = polar(deg * DEG, R - 0.14); put("wallShield", "armory", x, z, inward(x, z), { y: ARM + 6.4 }); }
  put("chandelier", "armory", KC.x, KC.z, 0, { y: ARM + 8.6, r: 1.6 });
  // The top level: the great firepit in its middle, burning up through the open heart of a great round table
  // (keep-halls-models.js `roundTable`: `r` out, open `hole` across round the pit, its top `top` over the floor, in a
  // walker's way as a ring), eight high seats round the table `seat` out (far enough that the spot a pace before each,
  // where a sitter is stood up, is clear of the table), a white mage behind each `guard` out (`MAGES`), and kegs by the wall.
  const FIRE_AT = { x: KC.x, z: KC.z };
  const TABLE = { r: 4.6, hole: 2.15, top: 1.0, seat: 7.1, guard: 9.8 };
  // The high seats' size over the couch's work they are made of (keep-couch.js `throne`), and the pace before one.
  const THRONE = { size: 1.5, pace: 1.45 };
  put("firepit", "roof", FIRE_AT.x, FIRE_AT.z);
  put("roundTable", "roof", FIRE_AT.x, FIRE_AT.z);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU + TAU / 16, x = FIRE_AT.x + Math.sin(a) * TABLE.seat, z = FIRE_AT.z + Math.cos(a) * TABLE.seat;
    put("roofChair", "roof", x, z, a + Math.PI);
    SEATS.push({ x, z, y: ROOF + 0.5 * THRONE.size, floor: ROOF, ry: a + Math.PI, throne: true });
    put("mage", "roof", FIRE_AT.x + Math.sin(a) * TABLE.guard, FIRE_AT.z + Math.cos(a) * TABLE.guard, a + Math.PI);
  }
  for (const a of [0, 90, 180]) { const [x, z] = polar(a * DEG, R - 1.2); put("keg", "roof", x, z); }
  // The orange mage, in the middle of the Shield Hall's floor, facing where the stair comes up through it; he is talked to
  // from within `ELDER.talk` (scene-keep-halls.js `mageTalk`).
  const ELDER = { talk: 4.6 };
  { const [x, z] = polar(STAIR.start + STAIR.turn, (STAIR.r0 + R) / 2); put("mage", "armory", KC.x, KC.z, Math.atan2(x - KC.x, z - KC.z), { elder: true }); }
  // What dresses the lounge, the alchemy room and the top level like the shipwright's hall (keep-stall.js `pieces`, keep-hearth.js
  // `pillar`), against their walls and over their heads, in nobody's way: carved posts, banners on their bars, shields and
  // furs, each `deg` round, clear of the stair, the lancets, the arches and the torches; and lanterns hung from the ceiling.
  // Each is `size` as large as it was made.
  const onRound = (k, id, deg, y, r, size = 1) => { const [x, z] = polar(deg * DEG, r); put(k, id, x, z, inward(x, z), { y: ROOM[id].floor + y, size }); };
  const hang = (id, deg, top, size) => { onRound("cloth", id, deg, top, R - 0.42, size); onRound("clothBar", id, deg, top, R - 0.42, size); };
  const light = (id, x, z, size) => { for (const k of ["lantern", "lanternGlow"]) put(k, id, x, z, inward(x, z), { y: ROOM[id].ceil - 0.05, size }); };
  for (const deg of [0, 68, 112, 138]) onRound("pillar", "lounge", deg, 0, R - 0.26);
  for (const deg of [76, 104]) hang("lounge", deg, 8.6, 1.15);
  for (const deg of [250.5, 289.5]) hang("lounge", deg, 8.6, 1.15);
  for (const deg of [24, 48, 312, 336]) onRound("caveShield", "lounge", deg, 6.2, R - 0.3, 0.44);
  for (let i = 0; i < 5; i++) { const a = COUCH.half * ((2 * i + 1) / 5 - 1) * 1.3; light("lounge", COUCH.x + Math.sin(a) * 5.4, COUCH.z + Math.cos(a) * 5.4, 1.7); }
  // The piers between the great arches: a post at either side of each, and between them a banner or a shield in turn.
  for (const [id, piers] of [["alchemy", [91, 135.5, 180.5, 225.5, 270.5, 315]], ["roof", [0.5, 86, 135.5, 180.5, 225.5, 270.5, 315.5]]]) piers.forEach((deg, i) => {
    for (const s of [-1, 1]) onRound("pillar", id, deg + s * 6.4, 0, R - 0.26);
    if (i & 1) hang(id, deg, 9.6, 1); else onRound("caveShield", id, deg, 6.6, R - 0.3, 0.5);
  });
  for (let i = 0; i < 6; i++) { const [x, z] = polar((STAIR_UP + GAP / 2) + (2 * i + 1) * (TAU - GAP) / 12, 8.2); light("alchemy", x, z, 1.7); }
  for (let i = 0; i < 8; i++) { const [x, z] = polar((i + 0.5) / 8 * TAU, 8.6); light("roof", x, z, 1.7); }
  for (const p of PROPS.filter((q) => q.k === "keg")) put("fur", "roof", p.x, p.z, p.turn + inward(p.x, p.z), { y: ROOF + 0.92, size: 0.8 });
  // What stands in the way, as boxes: [x0, x1, z0, z1, y0, y1]. A piece turned off the quarter turns stands in a square
  // as wide as its widest.
  const BOXES = [];
  // The keep's mages: the top level's, then the Shield Hall's (`elder`). Where each stands, which way he faces and his box.
  const MAGES = [];
  for (const p of PROPS) {
    const s = SIZE[p.k];
    if (!s || !s[2]) continue;
    let hx = s[0], hz = s[1];
    if (p.len) hx = p.len / 2;
    const q = p.turn / (Math.PI / 2), quarter = Math.abs(q - Math.round(q)) < 1e-6;
    if (!quarter) hx = hz = Math.max(hx, hz);
    else if (Math.round(q) & 1) { const swap = hx; hx = hz; hz = swap; }
    BOXES.push([p.x - hx, p.x + hx, p.z - hz, p.z + hz, p.y, p.y + s[2]]);
    if (p.k === "mage") MAGES.push({ x: p.x, y: p.y, z: p.z, yaw: p.turn, r: hx, elder: !!p.elder, box: BOXES[BOXES.length - 1] });
  }
  /** The `i`th mage's place in a walker's way moved to (x, z), as he drifts. */
  const standMage = (i, x, z) => { const { box, r } = MAGES[i]; box[0] = x - r; box[1] = x + r; box[2] = z - r; box[3] = z + r; };

  // ---------- the towers ----------
  // A tower's inside: a round hall `RI` across, its wall `RO` out; a spiral stair hugging the wall from `R_IN` out,
  // `PER` steps a turn each a voxel high, a stone parapet on its inner edge; and over the open well a room on the
  // stair's `n`-th step, its floor round the well and the turn of the stair that reaches it, a hole over the rest of the
  // stair, a dome over it. The door looks out along +z; the stair starts `START` round from it.
  const RI = 5.85, RO = 6.9, R_IN = 1.95, PER = 28, DT = TAU / PER, START = 40 * Math.PI / 180, DOOR_ANGLE = Math.PI / 2, A0 = DOOR_ANGLE + START;
  const FLOOR_SECTOR = 40 * Math.PI / 180, SLAB = 2 * U, DOME = { wall: 26 * U, rise: 12 * U };
  const TOWER_DOOR = { half: 1.15, spring: 2.4 };
  // The wall across the stair's band where its landing ends, `thick`, an arched doorway `half` either side of the
  // band's middle springing `spring` over the landing, `deep` into the wall and lit at its back: up into the gallery.
  const LANDING_DOOR = { thick: 0.55, half: 1.0, spring: 2.2, deep: 0.35 };
  const TOWER_KINDS = [
    { id: "rookery", name: "Rookery", n: 84 }, { id: "bell", name: "Bell tower", n: 84 }, { id: "clock", name: "Clock tower", n: 84 },
    { id: "observatory", name: "Observatory", n: 84 }, { id: "battlements", name: "Battlements", n: 112 }, { id: "crown", name: "Crown chamber", n: 112, hidden: true },
    // Outpost Island's (keep-layout.js `OUTPOST.towers`), after the castle's six, in its galleries' order.
    ...KL.OUTPOST.towers.map((t, j) => ({ id: `outpost-${j}`, name: "Outpost tower", n: t.tall ? 112 : 84, outpost: true }))
  ];
  // The castle's towers' insides stand `TOWER_SPAN` apart from x 200, the caves past them; Outpost Island's from
  // `OUTPOST_X`, past the caves.
  const TOWER_SPAN = 160, CASTLE_TOWERS = 6, OUTPOST_X = 1600;
  const TOWERS = TOWER_KINDS.map((k, i) => ({ ...k, i, x: i < CASTLE_TOWERS ? 200 + i * TOWER_SPAN : OUTPOST_X + (i - CASTLE_TOWERS) * TOWER_SPAN, z: 0, top: k.n * U, tall: k.n > 84 }));
  // The angle round from the stair's start, 0 to a turn.
  const around = (a) => { const u = (a - A0) % TAU; return u < 0 ? u + TAU : u; };
  // A window lighting each turn of a tower's stair: [angle, sill, height, half].
  const towerWindows = (t) => {
    const out = [];
    for (let n = 0; n < t.n / PER; n++) out.push([A0 + 16 * DT, (16 + n * PER) * U + 1.3, 1.7, 0.32]);
    return out;
  };
  for (const t of TOWERS) t.windows = towerWindows(t);
  // What stands on each tower's top floor, about its middle: [kind, x, z, turn], and what of it stands in the way, as
  // boxes [x0, x1, z0, z1, height] over the floor.
  const floorAt = (u, r) => [Math.cos(A0 + u) * r, Math.sin(A0 + u) * r];
  const [cx, cz] = floorAt(FLOOR_SECTOR / 2, RI - 0.35), [ox, oz] = floorAt(FLOOR_SECTOR / 2 + Math.PI, 1.7);
  const facing = (x, z) => Math.atan2(-x, -z);
  // The towers' top rooms are gone: each stair ends on a landing at its gallery's doorway, with nothing on it.
  const TOWER_PROPS = Object.fromEntries(TOWER_KINDS.map((k) => [k.id, []]));
  const TOWER_BOXES = Object.fromEntries(TOWER_KINDS.map((k) => [k.id, []]));
  for (const t of TOWERS) { t.props = TOWER_PROPS[t.id]; t.boxes = TOWER_BOXES[t.id]; }
  // The air of tower `t` over the column at (lx, lz) about its middle.
  const towerColumn = (t, lx, lz, visual) => {
    const r = Math.hypot(lx, lz), a = Math.atan2(lz, lx), H = t.top;
    if (r < (visual ? RI + 0.3 : RI)) addAir(0, H + DOME.wall + DOME.rise * (1 - Math.min(1, (r / RI) * (r / RI))));
    if (Math.abs(lx) < TOWER_DOOR.half && lz > RI - 0.3 && lz < RO + 1.4) addAir(0, archTop(TOWER_DOOR.half, TOWER_DOOR.spring, lx));
    if (visual && r >= RI - 0.05 && r < RO + 0.3) for (const [wa, sill, tall, half] of t.windows) {
      let d = a - wa; d -= Math.round(d / TAU) * TAU;
      const along = d * r;
      if (Math.abs(along) < half) addAir(sill, sill + archTop(half, tall, along));
    }
    if (r >= RI) return;
    if (!visual) for (const b of t.boxes) if (lx >= b[0] && lx < b[1] && lz >= b[2] && lz < b[3]) addSolid(H, H + b[4]);
    const u = around(a), jb = Math.floor(u / DT) + 1, floorSide = u < FLOOR_SECTOR;
    if (r < R_IN - U) return;
    const ring = r < R_IN;
    for (let j = jb; j <= t.n; j += PER) addSolid(j * U - SLAB, j * U + (ring ? RAIL : 0));
    // The landing at the stair's head, railed along the well.
    if (floorSide) addSolid(H - SLAB, H + (ring ? RAIL : 0));
    // The wall across the band where the landing ends, its doorway up into the gallery a shallow arch lit at its back.
    const e = (u - FLOOR_SECTOR) * r, tb = r - (R_IN + RI) / 2, D = LANDING_DOOR;
    if (e >= 0 && e < D.thick) {
      const top = H + DOME.wall, arch = Math.abs(tb) < D.half ? H + archTop(D.half, D.spring, tb) : H;
      if (arch > H && e < D.deep) { addSolid(H - SLAB, H); addSolid(arch, top); }
      else addSolid(H - SLAB, top);
    }
  };

  // ---------- the volcano's cave ----------
  // The cave under the volcano (keep-layout.js `VOLCANO.mouth`), far off beyond the last tower's inside so neither
  // sees the other: in from its mouth at `x` (its way in runs toward +x, as the mouth's cut does in the yard), a
  // tunnel `entry.len` long sloping `entry.drop` down, `half` either side and `tall` under its crown; a great chamber
  // `chamber.r` across its middle `chamber.at` in, under a dome `tall` high hung with stalactites, a pool of lava to
  // one side (`lava`); and off its far side three `paths`, each a bearing round the chamber's middle, `path.len` long
  // from `path.from` out, closing in a rockfall: the ways on to caves not yet dug. Its rock is cut in blocks `unit`
  // across (`grid`, the box of them about the mouth), and a body stands and flies in exactly the air those blocks leave.
  const CAVE = { id: "cave", name: "Volcano Cave", cave: true, x: 200 + CASTLE_TOWERS * TOWER_SPAN, z: 0, unit: 2 * U,
    entry: { len: 22, half: 4.5, tall: 6.5, drop: 7.125 }, chamber: { at: 40, r: 18, tall: 12 }, lava: { at: 41, z: 10.5, rx: 7.5, rz: 4.2 },
    paths: [-0.72, 0, 0.72], path: { from: 15.5, len: 14, half: 2.7, tall: 4.6 }, grid: { x0: -4.125, x1: 73.875, z0: -27, z1: 27, y0: -11.25, y1: 8.25 } };
  CAVE.arrive = { x: CAVE.x + 3.6, z: CAVE.z, yaw: Math.PI / 2 };
  // ---------- Shards' caves ----------
  // Under Shards (keep-layout.js `SHARDS.mouth`), past the volcano's cave: in from its mouth at `x` toward +x, a
  // tunnel `entry.len` long sloping `entry.drop` down into a round chamber `chamber.r` across its middle `chamber.at`
  // in, walled `wall` high under a dome `tall` high; and off it, at each of the `tunnels`' bearings round its middle
  // (0 straight on, away from the way in), a tunnel `tunnel.len` long, `half` either side and `tall` under its crown,
  // ending in a round cave `room.r` across, `wall` high under its dome. A torch burns every `torch.every` metres down
  // each tunnel on its walls by turns, and round the chamber between the tunnels (`torches`, [x, y, z, turn]). The
  // chamber and the way in are `Shards`; each tunnel and its cave one of `caves`, named for a walker who comes to it.
  // All of it is cut in blocks `unit` across from the amethyst (keep-halls-models.js `shardsCave`).
  // Its blocks are the volcano's cave's size, each a step a walker takes up (keep-halls-layout.js `STEP`).
  const SHARDS_CAVE = { id: "shards", name: "Shards", cave: true, x: CAVE.x + TOWER_SPAN, z: 0, unit: 2 * U,
    entry: { len: 18, half: 2.6, tall: 6.5, drop: 4.125 }, chamber: { at: 28, r: 10, wall: 4.5, tall: 10.5 }, tunnels: [-2 * Math.PI / 3, -Math.PI / 3, 0, Math.PI / 3, 2 * Math.PI / 3],
    tunnel: { len: 30, half: 2.0, tall: 5.2 }, room: { r: 5.5, wall: 4, tall: 7.5 }, torch: { every: 6, first: 3, y: 2.4 }, grid: { x0: -6, x1: 81, z0: -47.25, z1: 47.25, y0: -6, y1: 9 } };
  SHARDS_CAVE.arrive = { x: SHARDS_CAVE.x + 3, z: SHARDS_CAVE.z, yaw: Math.PI / 2 };
  SHARDS_CAVE.caves = SHARDS_CAVE.tunnels.map((a, i) => ({ id: `shards-${i + 1}`, name: `Shard Cave ${["I", "II", "III", "IV", "V"][i]}`, cave: true, arrive: SHARDS_CAVE.arrive }));
  SHARDS_CAVE.torches = [];
  {
    const C = SHARDS_CAVE, H = C.chamber, P = C.tunnel, deep = -C.entry.drop;
    C.tunnels.forEach((a, i) => {
      const cs = Math.cos(a), sn = Math.sin(a);
      for (let j = 0, along = H.r + C.torch.first; along < H.r + P.len; j++, along += C.torch.every) {
        const side = j % 2 ? 1 : -1, across = side * (P.half - 0.05), lx = H.at + along * cs - across * sn, lz = along * sn + across * cs;
        C.torches.push([C.x + lx, deep + C.torch.y, C.z + lz, Math.atan2(side * sn, -side * cs)]);
      }
    });
    for (const deg of [-150, -90, -30, 30, 90, 150]) {
      const a = deg * Math.PI / 180, r = H.r - 0.3;
      C.torches.push([C.x + H.at + Math.cos(a) * r, deep + C.torch.y + 0.4, C.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]);
    }
  }
  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  // ---------- Cold Storj's great cave ----------
  // Under Cold Storj's mouth in its mountain's east face (keep-layout.js `STORJ.mouth`), past Outpost Island's last
  // tower's inside: in from its mouth at `x` toward +x, a tunnel of ice `entry.len` long sloping evenly `entry.drop`
  // down, a flat walkway `half` either side between straight walls `side` high, `tall` under its crown, torches on its walls by turns every `torch.every` metres, its air
  // in blocks `unit` across and its ice smooth as the hall's (keep-storj-cave.js `tunnel`; `carve` its box); then the hall (`hall`),
  // the Ember Den's lower deck again under the berg: an oval floor `a` by `b` about its middle `at` in, walled in bays
  // of ice and glass `wall` high with a column at each joint and the sea beyond (keep-storj-cave.js), under a vault
  // `top` over the floor at its crown. A walker keeps `inset` inside the wall's line. The sea outside stands as it does past the Ember Den's glass, its
  // reef's frame `sea` over the floor (poker-reef.js, the Ember Den's lower deck 27.6 under its water).
  const STORJ_CAVE = { id: "storj-0", name: "Cold Storj", cave: true, ice: true, x: OUTPOST_X + (TOWERS.length - CASTLE_TOWERS) * TOWER_SPAN, z: 0, unit: 2 * U,
    entry: { len: 44, half: 4, side: 5, tall: 9, drop: 12 }, hall: { at: 86, a: 42, b: 30, inset: 1.5, wall: 13.2, top: 25, door: 10 }, sea: 27.6,
    torch: { every: 7, first: 3, y: 2.4 }, grid: { x0: -6, x1: 130, z0: -32, z1: 32, y0: -14, y1: 14 }, carve: { x0: -6, x1: 46, z0: -7.5, z1: 7.5, y0: -14, y1: 10 } };
  // The caves under it, `Cold Storj - Beneath` (keep-beneath-layout.js), a region of their own over the same ground and on
  // past it east: whoever's feet are under `under` in either is in them.
  const LOW = BL.keepBeneathLayout;
  const BENEATH = { id: "storj-beneath", name: "Cold Storj - Beneath", cave: true, x: STORJ_CAVE.x, z: STORJ_CAVE.z, under: LOW.Y.up - 1.5, x1: LOW.ARENA.x1 + 2, z1: Math.max(...LOW.KEYS.map((k) => k[2])) + 5 };
  {
    const C = STORJ_CAVE, E = C.entry, H = C.hall, deep = -E.drop;
    C.arrive = { x: C.x + 3, z: C.z, yaw: Math.PI / 2 };
    // In the hall's middle (`circle`) the ice is cracked open down into the caves beneath (keep-beneath-layout.js
    // `HOLE`), and over the hole hangs a great ice die (`die`, `size` on a side) `y` over the floor, bobbing `bob`.
    C.circle = { x: C.x + H.at, z: C.z, die: { size: 3, y: 6.5, bob: 0.35 } };
    BENEATH.arrive = { x: C.x + LOW.POOL.x + 6, z: C.z, yaw: Math.PI / 2 };
    C.torches = [];
    for (let j = 0, along = C.torch.first; along < E.len - 3; j++, along += C.torch.every) {
      const side = j % 2 ? 1 : -1, floor = deep * along / E.len;
      C.torches.push([C.x + along, floor + C.torch.y, C.z + side * (E.half - 0.05), Math.atan2(0, -side)]);
    }
  }
  /** Cold Storj's tunnel's floor at lx along it (an even slope from the mouth down to the hall), and its vault over
   *  the floor at k across it (-1 to 1 wall to wall): straight walls `side` high under a round vault to `tall`. */
  const storjEntryFloor = (lx) => -STORJ_CAVE.entry.drop * clamp01(lx / STORJ_CAVE.entry.len);
  const storjEntryRoof = (k) => { const E = STORJ_CAVE.entry; return E.side + (E.tall - E.side) * Math.sqrt(Math.max(0, 1 - k * k)); };
  const storjShape = (lx, z) => {
    const C = STORJ_CAVE, E = C.entry, H = C.hall, deep = -E.drop;
    let floor = Infinity, ceil = -Infinity;
    if (lx > C.grid.x0 + 0.5 && lx < E.len + 2) {
      const rough = KL.noise(lx * 0.19 + 13, z * 0.19 + 71) - 0.5, half = E.half + rough * 0.15, k = z / half;
      if (Math.abs(k) < 1) { floor = storjEntryFloor(lx); ceil = floor + storjEntryRoof(k) + rough * 0.5; }
    }
    const dx = (lx - H.at) / (H.a - H.inset), dz = z / (H.b - H.inset), k2 = dx * dx + dz * dz;
    if (k2 < 1) { floor = Math.min(floor, deep); ceil = Math.max(ceil, deep + H.wall + (H.top - H.wall) * Math.sqrt(1 - k2)); }
    if (floor === Infinity) return false;
    // Its floor as it is, not in blocks: no blocks are cut here, and the tunnel's flags lie on the slope itself.
    const u = C.unit;
    CAVE_AIR.floor = floor; CAVE_AIR.ceil = Math.round(ceil / u) * u; CAVE_AIR.lava = false; CAVE_AIR.end = 0;
    return CAVE_AIR.ceil - CAVE_AIR.floor > 0.6;
  };
  const CAVES = [CAVE, SHARDS_CAVE, STORJ_CAVE];
  // The lowest any of them goes down: nobody over it has fallen out of the stone.
  const CAVE_FLOOR = -Math.max(...CAVES.map((c) => c.entry.drop));
  /** The cave region (x, z) lies in (the volcano's `CAVE`, Shards' `SHARDS_CAVE`, Cold Storj's `STORJ_CAVE`), or null. */
  const caveNear = (x, z) => {
    if (x > BENEATH.x + STORJ_CAVE.grid.x1 && x < BENEATH.x + BENEATH.x1 && Math.abs(z - BENEATH.z) < BENEATH.z1) return BENEATH;
    for (let i = 0; i < CAVES.length; i++) { const C = CAVES[i]; if (x > C.x + C.grid.x0 - 2 && x < C.x + C.grid.x1 + 2 && Math.abs(z - C.z) < C.grid.z1 + 2) return C; }
    return null;
  };
  // The cave's air over (lx, z) about its mouth, into `CAVE_AIR` (its floor, its roof, whether the floor is lava and
  // which path's end it is by, counted from 1); false in the rock.
  const CAVE_AIR = { floor: 0, ceil: 0, lava: false, end: 0 };
  /** Which of Shards' caves (lx, z) about its mouth is in, counted from 1, or 0 in the chamber and the way in. */
  const shardsRoom = (lx, z) => {
    const C = SHARDS_CAVE, dx = lx - C.chamber.at;
    if (Math.hypot(dx, z) < C.chamber.r + 0.5) return 0;
    const a = Math.atan2(z, dx);
    for (let i = 0; i < C.tunnels.length; i++) { const d = Math.atan2(Math.sin(a - C.tunnels[i]), Math.cos(a - C.tunnels[i])); if (Math.abs(d) < 0.5) return i + 1; }
    return 0;
  };
  const shardsShape = (lx, z) => {
    const C = SHARDS_CAVE, E = C.entry, H = C.chamber, P = C.tunnel, M = C.room, rough = KL.noise(lx * 0.21 + 37, z * 0.21 + 59) - 0.5, deep = -E.drop;
    let floor = Infinity, ceil = -Infinity;
    if (lx > C.grid.x0 + 0.5 && lx < E.len + 2) {
      const u = clamp01(lx / E.len), half = E.half + rough * 0.4, k = z / half;
      if (Math.abs(k) < 1) { floor = deep * KL.smooth(u); ceil = floor + E.tall * Math.pow(1 - k * k, 0.42) + rough * 0.5; }
    }
    const dx = lx - H.at, r = Math.hypot(dx, z), R = H.r + rough * 0.4;
    if (r < R) { const k = r / R; floor = Math.min(floor, deep); ceil = Math.max(ceil, deep + H.wall + (H.tall - H.wall) * Math.sqrt(1 - k * k) + rough * 0.8); }
    for (let i = 0; i < C.tunnels.length; i++) {
      const a = C.tunnels[i], cs = Math.cos(a), sn = Math.sin(a), along = dx * cs + z * sn, across = z * cs - dx * sn;
      if (along > H.r - 2 && along < H.r + P.len + 1) {
        const half = P.half + rough * 0.25, k = across / half;
        if (Math.abs(k) < 1) { floor = Math.min(floor, deep); ceil = Math.max(ceil, deep + P.tall * Math.pow(1 - k * k, 0.45) + rough * 0.4); }
      }
      const rr = Math.hypot(along - (H.r + P.len + M.r - 1), across), RR = M.r + rough * 0.6;
      if (rr < RR) { const k = rr / RR; floor = Math.min(floor, deep); ceil = Math.max(ceil, deep + M.wall + (M.tall - M.wall) * Math.sqrt(1 - k * k) + rough * 0.6); }
    }
    if (floor === Infinity) return false;
    const u = C.unit;
    CAVE_AIR.floor = Math.round(floor / u) * u; CAVE_AIR.ceil = Math.round(ceil / u) * u; CAVE_AIR.lava = false; CAVE_AIR.end = 0;
    return CAVE_AIR.ceil - CAVE_AIR.floor > 0.6;
  };
  const caveShape = (lx, z) => {
    const C = CAVE, E = C.entry, H = C.chamber, P = C.path, rough = KL.noise(lx * 0.23 + 91, z * 0.23 + 17) - 0.5, deep = -E.drop;
    let floor = Infinity, ceil = -Infinity, end = 0;
    if (lx > C.grid.x0 + 0.5 && lx < E.len + 2) {
      const u = clamp01(lx / E.len), half = E.half - 0.9 * Math.sin(Math.PI * u) + rough * 0.8, k = z / half;
      if (Math.abs(k) < 1) { floor = deep * KL.smooth(u); ceil = floor + E.tall * Math.pow(1 - k * k, 0.42) + rough * 0.9; }
    }
    const dx = lx - H.at, r = Math.hypot(dx, z), R = H.r + rough * 2.2;
    if (r < R) {
      const k = r / R, drip = KL.hash2(Math.floor(lx / 0.75) + 7, Math.floor(z / 0.75) + 3), spike = k < 0.8 && drip > 0.93 ? (drip - 0.93) / 0.07 * 3.2 : 0;
      floor = Math.min(floor, deep + (KL.noise(lx * 0.12 + 3, z * 0.12 + 5) - 0.5) * 0.5);
      ceil = Math.max(ceil, deep + H.tall * Math.sqrt(1 - k * k) + rough * 1.6 - spike);
    }
    for (let i = 0; i < C.paths.length; i++) {
      const a = C.paths[i], cs = Math.cos(a), sn = Math.sin(a), along = dx * cs + z * sn, across = z * cs - dx * sn, last = P.from + P.len;
      if (along <= P.from - 2 || along >= last) continue;
      const half = P.half + rough * 0.6 - 1.3 * KL.smooth((along - (last - 3.5)) / 3.5), k = across / half;
      if (Math.abs(k) >= 1) continue;
      const f = deep + 1.7 * KL.smooth((along - (last - 4.5)) / 4.5), c = deep + P.tall * Math.pow(1 - k * k, 0.45) + rough * 0.7;
      if (c - f < 0.5) continue;
      floor = Math.min(floor, f); ceil = Math.max(ceil, c);
      if (along > last - 2.6) end = i + 1;
    }
    if (floor === Infinity) return false;
    const V = C.lava, lava = r < R - 1 && ((lx - V.at) / V.rx) ** 2 + ((z - V.z) / V.rz) ** 2 < 1, u = C.unit;
    CAVE_AIR.floor = Math.round(floor / u) * u - (lava ? u : 0); CAVE_AIR.ceil = Math.round(ceil / u) * u; CAVE_AIR.lava = lava; CAVE_AIR.end = end;
    return CAVE_AIR.ceil - CAVE_AIR.floor > 0.6;
  };
  // The same at any (x, z): the block's whose column it is in, so the air is exactly what the blocks leave.
  const caveAir = (x, z) => {
    const C = caveNear(x, z);
    if (!C || C === BENEATH) return false;
    const G = C.grid, u = C.unit, lx = x - C.x, lz = z - C.z;
    if (lx < G.x0 || lx >= G.x1 || lz < G.z0 || lz >= G.z1) return false;
    // Cold Storj's, never cut in blocks, at the very point; the others at their block's middle, as they are cut.
    if (C === STORJ_CAVE) return storjShape(lx, lz);
    return (C === CAVE ? caveShape : shardsShape)(G.x0 + (Math.floor((lx - G.x0) / u) + 0.5) * u, G.z0 + (Math.floor((lz - G.z0) / u) + 0.5) * u);
  };
  /** Whether a body with its feet at `feet` stands in the cave's lava at (x, z). */
  const lavaAt = (x, z, feet) => caveNear(x, z) && caveAir(x, z) && CAVE_AIR.lava && feet < CAVE_AIR.floor + 0.6;

  // ---------- the columns ----------
  const MAX = 32, RAW = new Float64Array(MAX * 2), SOL = new Float64Array(MAX * 2), A = new Float64Array(MAX * 2), B = new Float64Array(MAX * 2);
  let nr = 0, ns = 0;
  const addAir = (b, t) => { if (t > b && nr < MAX) { RAW[nr * 2] = b; RAW[nr * 2 + 1] = t; nr++; } };
  const addSolid = (b, t) => { if (t > b && ns < MAX) { SOL[ns * 2] = b; SOL[ns * 2 + 1] = t; ns++; } };
  const finish = (out) => {
    for (let i = 1; i < nr; i++) {
      const b = RAW[i * 2], t = RAW[i * 2 + 1];
      let j = i - 1;
      while (j >= 0 && RAW[j * 2] > b) { RAW[(j + 1) * 2] = RAW[j * 2]; RAW[(j + 1) * 2 + 1] = RAW[j * 2 + 1]; j--; }
      RAW[(j + 1) * 2] = b; RAW[(j + 1) * 2 + 1] = t;
    }
    let n = 0;
    for (let i = 0; i < nr; i++) {
      const b = RAW[i * 2], t = RAW[i * 2 + 1];
      if (n && b <= A[n * 2 - 1] + 1e-6) A[n * 2 - 1] = Math.max(A[n * 2 - 1], t);
      else { A[n * 2] = b; A[n * 2 + 1] = t; n++; }
    }
    let src = A, dst = B;
    for (let s = 0; s < ns; s++) {
      const sb = SOL[s * 2], st = SOL[s * 2 + 1];
      let m = 0;
      for (let i = 0; i < n; i++) {
        const b = src[i * 2], t = src[i * 2 + 1];
        if (st <= b || sb >= t) { dst[m * 2] = b; dst[m * 2 + 1] = t; m++; continue; }
        if (sb > b && m < MAX) { dst[m * 2] = b; dst[m * 2 + 1] = sb; m++; }
        if (st < t && m < MAX) { dst[m * 2] = st; dst[m * 2 + 1] = t; m++; }
      }
      n = m;
      const swap = src; src = dst; dst = swap;
    }
    for (let i = 0; i < n * 2; i++) out[i] = src[i];
    return n;
  };
  const inRect = (x, z, x0, x1, z0, z1) => x >= x0 && x < x1 && z >= z0 && z < z1;
  const towerNear = (x, z) => {
    const i = x < OUTPOST_X - TOWER_SPAN / 2 ? Math.round((x - 200) / TOWER_SPAN) : CASTLE_TOWERS + Math.round((x - OUTPOST_X) / TOWER_SPAN);
    if (i >= CASTLE_TOWERS && x < OUTPOST_X - TOWER_SPAN / 2) return null;
    if (i < 0 || i >= TOWERS.length) return null;
    const t = TOWERS[i], dx = x - t.x, dz = z - t.z;
    return dx * dx + dz * dz < (RO + 1.6) * (RO + 1.6) ? t : null;
  };
  const columns = (x, z, out, visual = false) => {
    nr = ns = 0;
    const t = towerNear(x, z);
    if (t) { towerColumn(t, x - t.x, z - t.z, visual); return finish(out); }
    const cave = caveNear(x, z);
    if (cave) {
      if (caveAir(x, z)) addAir(CAVE_AIR.floor, CAVE_AIR.ceil);
      // And under it, or past it, the caves beneath.
      if (cave === STORJ_CAVE || cave === BENEATH) LOW.column(x - BENEATH.x, z - BENEATH.z, visual, addAir, addSolid);
      return finish(out);
    }
    const dx = x - KC.x, dz = z - KC.z, r = Math.hypot(dx, dz);
    if (r < (visual ? R_EYE : R)) for (let i = 0; i < 3; i++) addAir(ROOMS[i].floor, ROOMS[i].ceil);
    // The top level: its room under its ceiling; its wall and its ceiling are the keep's own model (keep-models.js
    // `keep().top`), so to the voxels there are none, and to a body the wall stands but where an arch is open. Outside
    // the keep there is nothing.
    if (r < R) addAir(ROOF, visual ? SKY : LEVELS.roof.ceil);
    else if (r < RW) { if (visual) addAir(ROOF, SKY); else { const top = KL.arcadeTop(Math.atan2(dz, dx), r); if (top > 0) addAir(ROOF, ROOF + top); } }
    else if (visual) addAir(-60, SKY);
    // Outside the keep's wall the air is open all the way down: a body over the parapet falls (the scene hands it to
    // the yard as it drops below the deck).
    else if (x < TOWERS[0].x - TOWER_SPAN / 2) addAir(-60, SKY);
    // The bartizans out on the parapet stand in a flier's way over the top balcony's walkers; the keep's model draws them.
    // The round table on the top level, a ring in a walker's way.
    if (!visual && r >= TABLE.hole && r < TABLE.r) addSolid(ROOF, ROOF + TABLE.top);
    if (!visual && r > R - 0.5) for (const a of KEEP.bartizans) if (Math.hypot(dx - Math.cos(a) * KEEP.bartizan, dz - Math.sin(a) * KEEP.bartizan) < KEEP.br + 0.2) addSolid(KEEP.bartizanFoot, SKY);
    // The balconies round the upper levels outside the wall, each a deck at its level's floor with its parapet round
    // its outer edge; the yard's model draws them (keep-models.js `balcony`).
    if (!visual && r >= RW && r < BAL.outer) for (let i = 0; i < BAL.floors.length; i++) {
      const f = BAL.floors[i];
      addSolid(f - BAL.deck, r >= BAL.outer - BAL.railW ? f + BAL.rail : f);
    }
    const u = aroundK(Math.atan2(dz, dx));
    // The floors open over the stair where it rises through them.
    if (r >= STAIR.r0 && r < R) for (const h of HOLES) if (u >= h.u0 && u < h.u1) addAir(h.from, h.to);
    // The alchemy room's and the armory's great arches, open through the wall from the room to the night.
    if (r >= R - 0.01 && r < RW) for (let i = 0; i < ARCADES.length; i++) {
      const top = KL.arcadeTop(Math.atan2(dz, dx), r, 0, ARCADES[i].arches);
      if (top > 0) addAir(ARCADES[i].floor, ARCADES[i].floor + top);
    }
    // The great door through the front of the wall.
    for (let i = 0; i < DOORS.length; i++) {
      const d = DOORS[i];
      if (z > d.at - 0.6 && z < KC.z + RW + 1.6) { const top = archTop(d.half, d.spring, x - d.mid); if (top > 0) addAir(d.floor, d.floor + top); }
    }
    if (visual) {
      // The lancets, open through the wall from the room's face to the night.
      if (r >= R - 0.01 && r < RW + 0.4) for (let i = 0; i < WINDOWS.length; i++) {
        const w = WINDOWS[i];
        let da = Math.atan2(dz, dx) - w.a; da -= Math.round(da / TAU) * TAU;
        const top = archTop(w.half, w.spring - w.sill, da * r);
        if (top > 0) addAir(w.floor + w.sill, w.floor + w.sill + top);
      }
      for (let i = 0; i < HEARTHS.length; i++) {
        const h = HEARTHS[i], into = (z - h.at) * h.into;
        if (into < IN && into > IN - h.depth && Math.abs(x - h.along) < h.half) addAir(h.floor, h.floor + h.top);
      }
    }
    // The stair: its steps, the parapet on their inner edge, and the railings round the floors' openings over it.
    if (r >= STAIR.r0 - U && r < R) {
      const tread = treadOf(u);
      if (tread !== null) {
        if (r >= STAIR.r0) addSolid(underOf(tread), tread);
        else if (tread - floorUnder(tread) > STAIR.open && !nearTop(tread)) addSolid(underOf(tread), tread + RAIL);
      }
      // Round an opening, except over its last steps, which come up to the floor.
      for (const h of HOLES) if (u >= h.u0 && u < h.u1 && (r < STAIR.r0 || (u - h.u0) * r < U) && !(tread !== null && h.to - tread < STAIR.top)) addSolid(h.to, h.to + RAIL);
    }
    for (let i = 0; i < STONES.length; i++) { const b = STONES[i]; if (inRect(x, z, b[0], b[1], b[2], b[3])) addSolid(b[4], b[5]); }
    if (!visual) { const top = couchTop(x, z); if (top) addSolid(0, top); }
    if (!visual) for (let i = 0; i < BOXES.length; i++) { const b = BOXES[i]; if (inRect(x, z, b[0], b[1], b[2], b[3])) addSolid(b[4], b[5]); }
    return finish(out);
  };
  // ---------- walking ----------
  const COL = new Float64Array(MAX * 2);
  /** The floor a body whose feet are at `feet` stands on at (x, z): the highest it can step onto, or -Infinity. */
  const supportAt = (x, z, feet) => {
    const n = columns(x, z, COL);
    let best = -Infinity;
    for (let i = 0; i < n; i++) { const b = COL[i * 2]; if (b <= feet + STEP && b > best && COL[i * 2 + 1] > b + 0.5) best = b; }
    return best;
  };
  /** The ceiling over feet at (x, z). */
  const ceilingAt = (x, z, feet) => {
    const n = columns(x, z, COL);
    for (let i = 0; i < n; i++) if (COL[i * 2] <= feet + STEP && COL[i * 2 + 1] > feet) return COL[i * 2 + 1];
    return feet;
  };
  // Whether a column has room for a body from `feet` to `feet + height`, rising no more than `rise` under it (`fly`:
  // wherever it is, not only on a floor). A body's edge stands over the stair ahead of its middle, so it may rise more
  // (`EDGE_RISE`) than the step its middle takes; a table is still in its way.
  const EDGE_RISE = STEP + 0.3;
  const roomFor = (x, z, feet, height, fly, rise) => {
    const n = columns(x, z, COL);
    for (let i = 0; i < n; i++) if (COL[i * 2] <= feet + (fly ? 0.02 : rise) && COL[i * 2 + 1] >= feet + height) return true;
    return false;
  };
  const RING = 8, RING_X = new Float64Array(RING), RING_Z = new Float64Array(RING);
  for (let k = 0; k < RING; k++) { RING_X[k] = Math.cos(k / RING * TAU); RING_Z[k] = Math.sin(k / RING * TAU); }
  /** Whether a body `r` across and `height` tall fits at (x, z) with its feet at `feet`. */
  const clearAt = (x, z, feet, r, height, fly = false) => {
    if (!roomFor(x, z, feet, height, fly, STEP)) return false;
    for (let k = 0; k < RING; k++) if (!roomFor(x + RING_X[k] * r, z + RING_Z[k] * r, feet, height, fly, EDGE_RISE)) return false;
    return true;
  };
  /** Whether (x, y, z) is open air, for the camera. */
  const airAt = (x, y, z) => {
    const n = columns(x, z, COL);
    for (let i = 0; i < n; i++) if (y > COL[i * 2] + 0.05 && y < COL[i * 2 + 1] - 0.05) return true;
    return false;
  };
  /** Whether a walker at (x, z) with its feet at `feet` may step off an edge and fall: about Cold Storj's hole, and
   *  anywhere beneath. */
  const dropAt = (x, z, feet) => { const C = caveNear(x, z); return C === BENEATH || C === STORJ_CAVE && (feet < BENEATH.under || LOW.openAt(x - C.x, z - C.z)); };
  /** Whether a body `height` tall fits at (x, z) by its middle alone, its feet at `feet`. */
  const middleClear = (x, z, feet, height) => roomFor(x, z, feet, height, false, STEP);
  /** The room (or tower) a body with its feet at `feet` stands in at (x, z), or null. */
  const placeAt = (x, z, feet) => {
    const t = towerNear(x, z);
    if (t) return t;
    const cave = caveNear(x, z);
    if (cave === SHARDS_CAVE) { const i = shardsRoom(x - cave.x, z - cave.z); return i ? cave.caves[i - 1] : cave; }
    if (cave === STORJ_CAVE && feet < BENEATH.under) return BENEATH;
    if (cave) return cave;
    let best = null;
    for (let i = 0; i < ROOMS.length; i++) {
      const r = ROOMS[i];
      if (inRoom(r, x, z) && r.floor <= feet + 0.6 && (!best || r.floor > best.floor)) best = r;
    }
    return best;
  };
  // Where a traveller stands on arriving: through the great door, or inside a tower's door; and where each is left by.
  const ARRIVE = { x: 0, z: KC.z + R - 1.4, yaw: Math.PI };
  const towerArrive = (t) => ({ x: t.x, z: t.z + RI - 1.1, yaw: Math.PI });
  // Down from its gallery: on the stair's top step, just short of the landing, facing down the stair.
  const towerTopArrive = (t) => { const a = A0 - 0.6 * DT, r = (R_IN + RI) / 2; return { x: t.x + Math.cos(a) * r, y: t.top, z: t.z + Math.sin(a) * r, yaw: Math.atan2(Math.sin(a), -Math.cos(a)) }; };
  /** Which way out (the great door, a tower's door, `null`) a body at (x, z) has walked into. */
  const exitAt = (x, z, feet) => {
    const t = towerNear(x, z);
    // Into the doorway at the landing's end: on up into the tower's gallery in the yard, its stair coming up through
    // the gallery's floor.
    if (t && Math.abs(feet - t.top) < 0.5) {
      const dx = x - t.x, dz = z - t.z, r = Math.hypot(dx, dz), e = (around(Math.atan2(dz, dx)) - FLOOR_SECTOR) * r, tb = r - (R_IN + RI) / 2;
      if (Math.abs(tb) < LANDING_DOOR.half && e > -0.45 && e < LANDING_DOOR.deep) return `gallery-${t.i}`;
    }
    // Back out of the cave's mouth.
    const cave = caveNear(x, z);
    if (cave) return x - cave.x < 0.9 && feet < 2 ? cave.id : null;
    if (feet > 1) return null;
    if (t) return z - t.z > RO + 0.35 && Math.abs(x - t.x) < TOWER_DOOR.half ? `tower-${t.i}` : null;
    return z > KC.z + RW - 0.35 && Math.abs(x) < KEEP.door.half ? "door" : null;
  };

  BL.keepHallsLayout = { STATIONS, COUCH, THRONE, MAGES, ELDER, standMage, TABLE, CAVE, SHARDS_CAVE, STORJ_CAVE, BENEATH, dropAt, middleClear, storjEntryFloor, storjEntryRoof, CAVES, CAVE_FLOOR, shardsRoom, caveNear, caveAir, CAVE_AIR, lavaAt, LEVEL_NAMES, TOWER_PROPS, U, T, STEP, RAIL, LEVELS, ROOF, SKY, K, OUT, KC, R, R_EYE, RW, STAIR, HOLES, ROOMS, ROOM, DOORS, STONES, WINDOWS, ARCADES, HEARTHS, PROPS, SIZE, BOXES, SEATS, FIRE_AT, HEARTH_AT, TOWERS, TOWER_SPAN, RI, RO, R_IN, PER, DT, A0, DOOR_ANGLE, FLOOR_SECTOR, SLAB, DOME, TOWER_DOOR,
    ceilAt, inRoom, archTop, aroundK, treadOf, stairPart, around, columns, supportAt, ceilingAt, clearAt, airAt, placeAt, exitAt, ARRIVE, towerArrive, towerTopArrive, LANDING_DOOR };
})();
