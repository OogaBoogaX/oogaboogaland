// The Byzantine Keep's one layout, pure and loadable in Node: every dimension of the land a traveller crosses from
// the arrival islet to the gatehouse, the ground under it (`heightAt`, which the terrain is cut from), where a body may
// stand and fly (`supportAt`, `walkClear`, `flyClear`) and where its lanterns hang (`LANTERNS`). The frame: y 0 is the
// level the court, the decks and the yard are walked at, the castle stands toward -z and the islet toward +z, and +x is
// to the right of someone walking in.
//
// The way in, from +z: the `ISLET` with the ₿IFRÖST `ARCH` on it, its path down to the `DOCK`, where the ferry waits;
// the `FERRY`'s lane over the water to the `QUAY` at the foot of the castle island's sea cliff; the `STAIRS` up from the
// quay to the `COURT` where Frey stands (`FREY`); the `ABUTMENT` reaching out into the moat; the
// drawbridge `LEAF`, hinged at the castle's sill; and the `GATE`'s passage, its portcullis drawn up. The `CASTLE` stands
// on a battered stone plinth in the middle of the `MOAT`.
//
// A second gate opens through the west curtain (`WEST`) onto a stone bridge (`WEST_BRIDGE`) and its stair
// (`WEST_STAIR`) down to the `SHIPYARD`: a quay, piers, two cannon turrets off its ends, Old Gunnar's (`STALL`) and Aras-Son's (`ARMS`) on stilts, two longships and the `GALLEON` moored.
// A third, its mirror, opens through the east curtain onto the same bridge and stair turned about the castle's middle
// line, down to the `ARMORY`: a quay, two piers and two halls on stilts more, the swordsmith's forge and the alchemist's.
//
// Both islands stand in a sea at `SEA` (`ISLAND`, `coastDist`; `isletDist`). A jetpack flies anywhere over them: the
// castle's walls, towers, gatehouse and keep stand to their tops (`inWard`,
// `wardTop`). A full tank does not carry across the water: the ferry does.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};

  // The castle's middle; its curtain's outer faces `half` from it across and `halfZ` along, `wall` thick, their walk
  // `walk` up; the plinth it stands on, battered from `plinthFoot` beyond the curtain on the moat's bed in to
  // `plinthTop` at the walking level; a round tower at each corner and one midway along each side (`towers`, [x, z,
  // tall]); the keep inside, far back across the yard.
  // The castle's middle; its back stands 20 m further from the keep than its front does, room behind the keep. Its side towers stand at `midZ`, so the west and east gates stay midway along the front stretch.
  const CZ = -80.5;
  const CASTLE = { x: 0, z: CZ, half: 35, halfZ: 51.5, midZ: -70.5, wall: 2.5, walk: 12, plinthTop: 2.5, plinthFoot: 3.9, tower: 6.76, towerWalk: [21, 28] };
  CASTLE.towers = [[-1, 1, 0], [1, 1, 0], [-1, 0, 0], [1, 0, 0], [-1, -1, 1], [1, -1, 1]].map(([sx, sz, tall]) => [sx * CASTLE.half, sz ? CZ + sz * CASTLE.halfZ : CASTLE.midZ, tall]);
  // The side walls' two stretches, front (between the front and side towers) and back: each's middle and length.
  CASTLE.stretch = [{ mid: (CZ + CASTLE.halfZ + CASTLE.midZ) / 2, len: CZ + CASTLE.halfZ - CASTLE.midZ }, { mid: (CZ - CASTLE.halfZ + CASTLE.midZ) / 2, len: CASTLE.midZ - (CZ - CASTLE.halfZ) }];
  // The keep: one great round tower, `r` to its outer face, its great door in the front of it; a storey a level, its
  // second floor (the alchemy room) `upper` up, its third (the armory) `armory` up, and over them its top level `roof`
  // up: an open arcade `arcade` tall, great pointed arches (`arch`: `half` across, springing `spring` over the floor,
  // open down to it) through its wall at `arches` (none where the stair comes up inside), under one great spire `spire`
  // tall; a spired bartizan out on the wall at each of `bartizans` (angles round from +x toward +z), on the piers
  // between arches, `bartizan` out from its middle and `br` round. Its middle is `z`; keep-halls-layout.js has the same
  // tower from inside, about the point `front - 0.4` behind its door.
  const KEEP = { x: 0, front: -66.8, r: 18.6, wall: 1.8, roof: 36, upper: 12, armory: 24, arcade: 12, spire: 32, arch: { half: 3.4, spring: 3.6 },
    arches: [22.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((d) => d * Math.PI / 180), bartizans: [1, 3, 5, 7].map((k) => k * Math.PI / 4), bartizan: 19.3, br: 2.2 };
  KEEP.z = KEEP.front - KEEP.r;
  // The bartizans are corbelled out from `bartizanFoot` up, over the head of anyone on the top level's balcony, to
  // the tips of their spires at `bartizanTop`.
  KEEP.bartizanFoot = KEEP.roof + 4.1; KEEP.bartizanTop = KEEP.roof + 20.5;
  // The balconies round the outside of the keep's three upper levels, each a ring of stone at its level's floor
  // (`floors`), reaching `out` from the keep's face, its deck `deck` thick on corbels, its parapet `rail` high and
  // `railW` thick at its outer edge; a torch on a pier of the parapet at each of `torches` angles round it (`TORCHES`,
  // where each flame burns, [x, y, z, angle]).
  const BALCONY = { floors: [KEEP.upper, KEEP.armory, KEEP.roof], out: 3, deck: 0.56, rail: 1.12, railW: 0.38, torches: 12, pier: 0.75 };
  BALCONY.outer = KEEP.r + BALCONY.out;
  // A lantern hung on a short chain from under each balcony's deck at its edge, between each two torches (`HUNG`,
  // where each hangs from, [x, y, z]).
  const TORCHES = [], HUNG = [];
  for (const f of BALCONY.floors) for (let k = 0; k < BALCONY.torches; k++) {
    const a = k / BALCONY.torches * 2 * Math.PI, d = BALCONY.outer - 0.45;
    HUNG.push([KEEP.x + Math.cos(a) * d, f - BALCONY.deck, KEEP.z + Math.sin(a) * d]);
  }
  for (const f of BALCONY.floors) for (let k = 0; k < BALCONY.torches; k++) {
    const a = (k + 0.5) / BALCONY.torches * 2 * Math.PI, d = BALCONY.outer - BALCONY.railW / 2;
    TORCHES.push([KEEP.x + Math.cos(a) * d, f + BALCONY.rail + BALCONY.pier, KEEP.z + Math.sin(a) * d, a]);
  }
  /** A pointed opening's top `t` across from its middle: its jambs to the springing, then two arcs struck from the far
   *  jambs; -Infinity outside it. */
  const archTop = (half, spring, t) => { const a = Math.abs(t); return a >= half ? -Infinity : spring + Math.sqrt(4 * half * half - (a + half) * (a + half)); };
  const DEG = Math.PI / 180;
  // The levels open through the wall in the same great arches: the alchemy room's and the armory's wherever the stair
  // does not run up the wall behind them, and the top level's (`arches`), each `floor` up.
  KEEP.arcades = [
    { floor: KEEP.upper, arches: [22.5, 67.5, 112.5, 157.5, 202.5].map((d) => d * DEG) },
    { floor: KEEP.armory, arches: [112.5, 157.5, 202.5, 247.5, 292.5].map((d) => d * DEG) },
    { floor: KEEP.roof, arches: KEEP.arches }
  ];
  /** How high an arch of `arches` stands open over its floor at angle `a` round the keep, `d` out from its middle and
   *  `r` clear of its jambs, or -Infinity in a pier. */
  const arcadeTop = (a, d, r = 0, arches = KEEP.arches) => {
    for (let i = 0; i < arches.length; i++) {
      let da = a - arches[i]; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
      const top = archTop(KEEP.arch.half - r, KEEP.arch.spring, da * d);
      if (top > 0) return top;
    }
    return -Infinity;
  };
  /** The open level whose storey a body with its feet at `y` is in, or null under the alchemy room. */
  const arcadeAt = (y) => {
    for (let i = KEEP.arcades.length - 1; i >= 0; i--) if (y >= KEEP.arcades[i].floor - 0.45) return y < KEEP.arcades[i].floor + KEEP.upper ? KEEP.arcades[i] : null;
    return null;
  };
  // Its door, `half` across with its arch springing `spring` up, and its lancets, the same from outside and in: each on
  // `floor`'s storey at angle `a`, its sill `sill` over that floor, springing `spring` over it, `half` across. The
  // lounge has six; the levels over it a ring of them where no arch is.
  KEEP.door = { half: 1.5, spring: 2.6 };
  const clearOfArches = (floor, a) => {
    const level = KEEP.arcades.find((l) => l.floor === floor);
    return !level || level.arches.every((b) => { let d = a - b; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return Math.abs(d) * (KEEP.r - KEEP.wall) > KEEP.arch.half + 1.2; });
  };
  KEEP.windows = [
    ...[12, 36, 60, 300, 324, 348].map((d) => ({ floor: 0, a: d * DEG, sill: 2.4, spring: 7.4, half: 0.75 })),
    ...[KEEP.upper, KEEP.armory].flatMap((floor) => Array.from({ length: 16 }, (_, k) => ({ floor, a: (11.25 + k * 22.5) * DEG, sill: 2.2, spring: 7.0, half: 0.6 })))
  ].filter((w) => clearOfArches(w.floor, w.a));
  /** Whether a body `r` across, its feet at `y`, is in one of the keep's open levels at (x, z): inside its room, or in
   *  one of its arches. */
  const arcadeClear = (x, z, y, r = 0, c = KEEP) => {
    const level = arcadeAt(y);
    if (!level || y < level.floor - 1e-3 || y > level.floor + KEEP.arch.spring) return false;
    // Outpost Island's keep is open at its top level alone.
    if (c !== KEEP && level.floor !== KEEP.roof) return false;
    const d = Math.hypot(x - c.x, z - c.z);
    return d < KEEP.r - KEEP.wall - r || arcadeTop(Math.atan2(z - c.z, x - c.x), d, r, level.arches) > 0;
  };
  /** Whether a body `r` across stands within the keep's round at (x, z). */
  const inKeep = (x, z, r = 0, c = KEEP) => Math.hypot(x - c.x, z - c.z) < KEEP.r + 0.3 + r;
  // The moat: a rounded square round the castle, its bed and its water's level, and how steeply its bank falls.
  const MOAT = { half: 52, halfZ: 68.5, round: 14, bed: -4.5, water: -1.5, bank: 1.5 };
  // The gatehouse: `halfW` either side of the way in, from its `front` face back to `back`, `height` to its walk; its
  // passage `passage` either side, its arch springing at `spring`; the portcullis across it at `portcullis`.
  const GATE = { halfW: 7.5, front: -27.5, back: -37, height: 18, turretHeight: 25, passage: 2.2, spring: 3.2, portcullis: -31, turret: 3.2, turretX: 6.2, turretZ: -30.2 };
  // Each curtain tower's door, on the side of it the yard is: where it opens on the tower's face and the way it looks
  // out, and how wide it is.
  const TOWER_DOORS = CASTLE.towers.map(([x, z], i) => {
    const dz = z > CASTLE.midZ + 1 ? -1 : z < CASTLE.midZ - 1 ? 1 : 0, dx = x > 0 ? -1 : 1, d = Math.hypot(dx, dz);
    return { i, cx: x, cz: z, dx: dx / d, dz: dz / d, half: 1.1, frame: 1.6, front: CASTLE.tower + 0.8 };
  });
  // Each curtain tower's top floor, a cannon gallery: its floor the tower's walk (`floor`), a ring of wall `wall` thick
  // round it `height` tall, open over `open` either side of the way the tower looks out from the castle's middle
  // (`yaw`), a ceiling `ceil` thick over it carrying the spire; a cannon at the opening (`ahead` from the middle,
  // swinging `arc` either side, a quarter turn, its shot passing through its own tower's wall), and the head of the
  // tower's stair coming up through its floor at the back (`well`: `half` either side, `len` from the back wall in
  // toward the middle, rising `depth` in `steps`; walking down into its lowest `foot` goes down the tower's stair, and
  // one coming up it arrives `arrive` along it, looking out of the opening).
  const GALLERY = { wall: 0.75, height: 4.2, ceil: 0.56, open: 0.95, well: { half: 0.85, len: 3.6, depth: 2.7, steps: 6, foot: 0.6, arrive: 3.3, door: 2.4, rail: 0.3, railTall: 0.75 } };
  const GALLERIES = CASTLE.towers.map(([x, z, tall], i) => {
    const inner = CASTLE.tower - GALLERY.wall;
    return { i, x, z, floor: CASTLE.towerWalk[tall], top: CASTLE.towerWalk[tall], r: CASTLE.tower, inner, yaw: Math.atan2(x, z - CZ), ahead: inner - 1.5, arc: Math.PI / 2, gallery: true };
  });
  // The way round from gallery `g`'s opening of the point (x, z), -π to π.
  const galleryAngle = (g, x, z) => { let a = Math.atan2(x - g.x, z - g.z) - g.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
  /** The gallery whose tower (x, z), grown by `r`, stands in with feet at `feet` between its floor and its ceiling,
   *  or null. */
  const galleryAt = (x, z, feet, r = 0) => {
    for (let i = 0; i < GALLERIES.length; i++) {
      const g = GALLERIES[i];
      if (feet >= g.floor - 0.6 && feet < g.floor + GALLERY.height - 0.4 && Math.hypot(x - g.x, z - g.z) < g.r + r) return g;
    }
    return null;
  };
  /** Whether a body `r` across, its feet at `feet`, may stand in gallery `g` at (x, z): inside its wall, or out on the
   *  opening's sill. */
  const galleryStand = (g, x, z, r) => {
    const d = Math.hypot(x - g.x, z - g.z);
    if (d + r <= g.inner) return true;
    return d + r * 0.5 <= g.r && Math.abs(galleryAngle(g, x, z)) < GALLERY.open - r / Math.max(d, 1);
  };
  /** Whether (x, y, z) is the open air of a gallery: inside its wall, or in its opening, between its floor and
   *  ceiling. */
  const galleryAir = (x, y, z) => {
    for (let i = 0; i < GALLERIES.length; i++) {
      const g = GALLERIES[i], d = Math.hypot(x - g.x, z - g.z);
      if (y < g.floor - GALLERY.well.depth || y > g.floor + GALLERY.height || d > g.r + 0.8) continue;
      if (y < g.floor) { const w = wellPlace(g, x, z); if (Math.abs(w.side) < GALLERY.well.half && w.s >= 0 && w.s <= GALLERY.well.len) return g; continue; }
      if (d < g.inner || Math.abs(galleryAngle(g, x, z)) < GALLERY.open) return g;
    }
    return null;
  };
  // How far along gallery `g`'s stair head (x, z) lies from its back end, and how far to its side.
  const WELL_AT = { s: 0, side: 0 };
  const wellPlace = (g, x, z) => {
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw), dx = x - g.x, dz = z - g.z;
    WELL_AT.s = dx * fx + dz * fz + g.inner; WELL_AT.side = dx * fz - dz * fx;
    return WELL_AT;
  };
  /** The top of the step of a gallery's stair head under (x, z), grown by `r` across it, with feet at `feet` below the
   *  gallery's floor, or null. */
  const wellAt = (x, z, feet, r = 0) => {
    const W = GALLERY.well;
    for (let i = 0; i < GALLERIES.length; i++) {
      const g = GALLERIES[i];
      if (feet < g.floor - W.depth - 0.6 || feet > g.floor + 0.6) continue;
      const w = wellPlace(g, x, z);
      if (Math.abs(w.side) + r > W.half || w.s < 0 || w.s > W.len) continue;
      return g.floor - W.depth + Math.min(W.steps, Math.floor(w.s / W.len * W.steps) + 1) * W.depth / W.steps;
    }
    return null;
  };
  /** The gallery whose stair head's foot, down the tower's stair, a body at (x, z) with its feet at `feet` has walked
   *  into. */
  const galleryExit = (x, z, feet) => {
    const W = GALLERY.well;
    for (let i = 0; i < GALLERIES.length; i++) {
      const g = GALLERIES[i];
      if (feet > g.floor - W.depth + W.depth / W.steps + 0.2 || feet < g.floor - W.depth - 0.4) continue;
      const w = wellPlace(g, x, z);
      if (Math.abs(w.side) < W.half && w.s >= 0 && w.s < W.foot) return g;
    }
    return null;
  };
  // The yard inside the curtain, and the keep's great door.
  const YARD = { half: CASTLE.half - CASTLE.wall - 0.3, halfZ: CASTLE.halfZ - CASTLE.wall - 0.3, door: { x: 0, z: KEEP.front } };
  // The drawbridge: hinged at the plinth's edge, `length` long out to the abutment, `halfW` either side, always
  // down.
  const LEAF = { hinge: CZ + CASTLE.halfZ + CASTLE.plinthTop, length: 9.5, halfW: 2.2, thick: 0.28 };
  const ABUTMENT = { z0: LEAF.hinge + LEAF.length, z1: -11.5, halfW: 2.9, deck: 2.35 };
  const COURT = { x: 0, z: 1, r: 12 };
  // The sea round both islands.
  const SEA = -6;
  // The stair from the court down the sea cliff to the quay at the water's edge, where the ferry berths: `halfW` to its
  // parapets' outer faces, `deck` to their inner ones; two flights of `flight` treads `tread` deep with a landing
  // `landing` long between them, each tread `rise` under the one before, from the court's level at `z0` down to the
  // quay's at `SEA` + 0.7. The quay is `halfW` either side, so its boat's
  // ring (scene-keep.js `HOLO`) lies clear of the way up the stair.
  const STAIRS = { halfW: 2.35, deck: 1.85, z0: 12.5, tread: 0.55, flight: 13, landing: 2, quayY: SEA + 0.7 };
  STAIRS.rise = -STAIRS.quayY / (2 * STAIRS.flight);
  STAIRS.a1 = STAIRS.z0 + STAIRS.flight * STAIRS.tread;
  STAIRS.b0 = STAIRS.a1 + STAIRS.landing;
  STAIRS.b1 = STAIRS.b0 + STAIRS.flight * STAIRS.tread;
  const QUAY = { halfW: 5.85, z0: STAIRS.b1, z1: STAIRS.b1 + 6.2, y: STAIRS.quayY };
  // The arrival islet, near a minute and a half of rowing over the water from the quay: round about its middle, `r` to its shore, the
  // shore wandering by `wobble`; level for `plateau` round its middle, low hummocks beyond, its beach rising `beach` a
  // metre inland. A path runs down from the plateau to its dock, a timber pier out into the water at `y`.
  const ISLET = { x: 0, z: 308, r: 26, plateau: 12, wobble: 2.5, beach: 0.7 };
  const DOCK = { halfW: 1.3, z0: ISLET.z - 34.5, z1: ISLET.z - 22.5, y: SEA + 1.1 };
  const ISLET_PATH = { halfW: 1.8, z0: DOCK.z1, z1: ISLET.z - ISLET.plateau + 1 };
  // The way home: ₿IFRÖST's arch on the islet, facing the castle across the water, and where a traveller steps out of it.
  // An arch's front faces along its `yaw` (its node's turn), and its field's plane stands `field` in front of its middle.
  const ARCH = { x: 0, z: ISLET.z + 10.4, yaw: Math.PI, halfW: 1.8, field: 0.6, plane: ISLET.z + 9.8 };
  const ARRIVE = { x: 0, z: ISLET.z - 1.5, yaw: Math.PI };
  // The second way home, at the head of the sea stair on the right as you climb, between the
  // stair head's lantern and the court's, facing the court's middle; a returning visitor steps out of it facing the
  // castle (scene-keep.js `arrivalFor`).
  const CITADEL_ARCH = { x: 5.9, z: 9.1, yaw: Math.atan2(-5.9, -8.1), halfW: 1.8, field: 0.6 };
  const CITADEL_ARRIVE = { x: CITADEL_ARCH.x + Math.sin(CITADEL_ARCH.yaw) * 2.6, z: CITADEL_ARCH.z + Math.cos(CITADEL_ARCH.yaw) * 2.6, yaw: Math.PI };
  // Where the Citadel Dice's portal lets out (keep-die.js): further into the court, its ring clear of the arch.
  const CITADEL_DICE = { x: CITADEL_ARCH.x + Math.sin(CITADEL_ARCH.yaw) * 6, z: CITADEL_ARCH.z + Math.cos(CITADEL_ARCH.yaw) * 6, y: 0, yaw: Math.PI };
  /** Whether a body `r` across, moving from (ax, az) to (bx, bz), has just crossed arch `A`'s field from its front. */
  const archCross = (A, ax, az, bx, bz, r) => {
    const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw);
    const was = (ax - A.x) * fx + (az - A.z) * fz - r, now = (bx - A.x) * fx + (bz - A.z) * fz - r;
    return now < A.field && was >= A.field && Math.abs((bx - A.x) * fz - (bz - A.z) * fx) < A.halfW;
  };
  /** Arch `A`'s jambs, as walk blocks [x, z, radius]. */
  const archJambs = (A) => [-1, 1].map((s) => [A.x + s * Math.cos(A.yaw) * (A.halfW + 0.75), A.z - s * Math.sin(A.yaw) * (A.halfW + 0.75), 0.85]);
  // The ferry's lane: its berth beside the islet's dock and beside the quay, each the boat's middle with where its
  // passenger stands up (`walkAt`, on the deck beside the stern) and the deck's height; how fast the ferryman rows it
  // between them (`speed`, metres a second, `ease` seconds getting up to it and down from it), and how long it takes
  // him to turn the boat round at a berth (`turn`) pulling it `out` from the deck to do it.
  const FERRY = {
    islet: { x: DOCK.halfW + 1.0, z: DOCK.z0 + 5, deck: DOCK.y, walkX: DOCK.halfW - 0.65 },
    quay: { x: QUAY.halfW + 1.15, z: 31.6, deck: QUAY.y, walkX: QUAY.halfW - 1.2 },
    speed: 4.8, ease: 1.2, turn: 1.15, stern: -1.45,
    // Free roaming: where the hull meets the water, each point [across, along] in the boat's frame, and the least depth
    // under it.
    hull: [[0, 2.35], [0, -2.3], [0.86, 0], [-0.86, 0], [0.72, 1.3], [-0.72, 1.3], [0.74, -1.3], [-0.74, -1.3]], draft: 0.2
  };
  // The channel between the two docks: `half` either side of the line `x` down the water from the quay's foot (`z0`)
  // to the islet's dock (`z1`), the way the escorts keep pace along. Floating candles mark its edges, one every `every`
  // metres along each (`CANDLES`, [x, z]), from clear of the quay to clear of the dock; the rowboat may leave it, and
  // more candles mark the edge of the water it may not pass (`EDGE`, below).
  const LANE = { x: 3.3, half: 8, z0: QUAY.z0 - 2, z1: DOCK.z1, every: 10, hull: 2.45, steer: 0.9 };
  const inLane = (x, z) => Math.abs(x - LANE.x) <= LANE.half && z >= LANE.z0 && z <= LANE.z1;
  const CANDLES = [];
  {
    const a = QUAY.z1 + 3, b = DOCK.z0 - 2, n = Math.round((b - a) / LANE.every);
    for (let k = 0; k <= n; k++) for (const sx of [-1, 1]) CANDLES.push([LANE.x + sx * LANE.half, a + (b - a) * k / n]);
  }
  // ---------- the west gate, the bridge and the shipyard ----------
  // The west gate: an arch through the curtain's west wall midway between two of its towers (`z`), `half` either side,
  // its head two arcs springing `spring` up, each struck from `centre` past its middle (`westArchTop`); a portcullis
  // across it in the middle of the wall's thickness (`bars`), drawn `lift` up.
  const WEST = { z: CASTLE.stretch[0].mid, half: 5, spring: 1, centre: 1.5, bars: -(CASTLE.half - CASTLE.wall / 2), lift: 4.4 };
  // The east gate is the west's mirror across the castle's middle line, at the same `z`, its portcullis at `-bars`:
  // every way out of it (the bridge, its stair) is answered by folding x onto the west's (`fold`).
  const fold = (x) => -Math.abs(x);
  /** The west gate's opening `t` across from its middle: how high it stands open, -Infinity in its jambs. */
  const westArchTop = (t) => { const a = Math.abs(t), R = WEST.half + WEST.centre; return a >= WEST.half ? -Infinity : WEST.spring + Math.sqrt(R * R - (a + WEST.centre) * (a + WEST.centre)); };
  // The bridge out of it, west along `z` from the curtain's face (`x0`) to its far abutment (`x1`): a walkway `half`
  // either side between parapets `rail` high whose outer faces stand `halfW` out; its deck level with the yard over the
  // plinth's ledge, rising from `ramp0` to `y` up at `ramp1` and level from there on, `thick` over its arches' crowns.
  // It stands on `piers` (their middles, each `pier` either way along it) between two solid `ends`, a pointed arch
  // over every gap between them (`spans`: from `e` to `w`, `half` across about `mid`, springing at `spring`); and at
  // each of `pillars` a pillar either side of the way, `pillarR` square about `pillarZ` out from its middle, rising
  // from the ground to `pillar` over the parapet, a cresset burning on its head (`cressets`, [x, y, z]).
  const WEST_BRIDGE = { z: WEST.z, half: 5, halfW: 5.7, rail: 1.1, thick: 0.9, x0: -CASTLE.half, ramp0: -(CASTLE.half + CASTLE.plinthTop), ramp1: -57.5, y: 5, x1: -110,
    piers: [-49, -61, -73, -85, -97], pier: 1.5, ends: [-40, -107.5], pillar: 5, pillarZ: 6, pillarR: 0.9, spans: [], cressets: [] };
  WEST_BRIDGE.pillars = [-38.75, ...WEST_BRIDGE.piers, -108.75];
  /** The bridge's deck at `x` along it. */
  const bridgeY = (x) => { const B = WEST_BRIDGE; return x >= B.ramp0 ? 0 : x <= B.ramp1 ? B.y : B.y * (B.ramp0 - x) / (B.ramp0 - B.ramp1); };
  {
    const B = WEST_BRIDGE, faces = [B.ends[0], ...B.piers.flatMap((p) => [p + B.pier, p - B.pier]), B.ends[1]];
    for (let i = 0; i < faces.length; i += 2) { const e = faces[i], w = faces[i + 1], half = (e - w) / 2; B.spans.push({ e, w, mid: (e + w) / 2, half, spring: bridgeY(e) - B.thick - half * Math.sqrt(3) }); }
    for (const x of B.pillars) for (const s of [-1, 1]) B.cressets.push([x, bridgeY(x) + B.rail + B.pillar, B.z + s * B.pillarZ]);
  }
  /** The underside of the bridge at `x`: an arch's soffit, or -Infinity in a pier or an end. */
  const bridgeSoffit = (x) => {
    const spans = WEST_BRIDGE.spans;
    for (let i = 0; i < spans.length; i++) { const s = spans[i]; if (x < s.e && x > s.w) return archTop(s.half, s.spring, x - s.mid); }
    return -Infinity;
  };
  // The stair from its west end down to the shipyard's quay: three flights (`flights`, treads each) of treads `tread`
  // deep with a landing `landing` long between them, every tread `rise` under the one before, from `x0` to `x1`.
  const WEST_STAIR = { x0: WEST_BRIDGE.x1, tread: 0.45, flights: [15, 15, 14], landing: 2.4 };
  WEST_STAIR.treads = WEST_STAIR.flights.reduce((a, b) => a + b, 0);
  WEST_STAIR.rise = (WEST_BRIDGE.y - DOCK.y) / WEST_STAIR.treads;
  WEST_STAIR.x1 = WEST_STAIR.x0 - WEST_STAIR.treads * WEST_STAIR.tread - (WEST_STAIR.flights.length - 1) * WEST_STAIR.landing;
  /** The stair's tread at `x` along it. */
  const westStairY = (x) => {
    const S = WEST_STAIR;
    let u = S.x0 - x, k = 0;
    for (let i = 0; i < S.flights.length; i++) {
      const len = S.flights[i] * S.tread;
      if (u < len) return WEST_BRIDGE.y - (k + Math.floor(u / S.tread) + 1) * S.rise;
      k += S.flights[i]; u -= len;
      if (u < S.landing) return WEST_BRIDGE.y - k * S.rise;
      u -= S.landing;
    }
    return DOCK.y;
  };
  /** The way's deck at `x`, from the gate to the stair's foot: the bridge, then the stair. */
  const wayY = (x) => x >= WEST_BRIDGE.x1 ? bridgeY(x) : westStairY(x);
  // ---------- arched bridges ----------
  // An arched bridge `B`, along `z` from `z0` down to `z1`, `x` its middle line: its deck by its `profile` ([z, y]
  // points it runs straight between, `peak` the highest), pointed `arches` ([e, w] pairs) under it (`spans`, solid
  // between them), `pillars` along it either side with a cresset on each (`cressets`), parapets `rail` high whose
  // outer faces stand `halfW` out, open over any `gaps`. Outpost Island's four are, in their own frames (`OUTPOST.bridge`).
  /** Its deck at `z` along it. */
  const spanY = (B, z) => {
    const P = B.profile;
    if (z >= P[0][0]) return P[0][1];
    for (let i = 1; i < P.length; i++) if (z >= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (P[i - 1][0] - z) / (P[i - 1][0] - P[i][0]);
    return P[P.length - 1][1];
  };
  /** Its arches' spans, worked out from its profile, and a cresset on each pillar. */
  const spanInit = (B) => {
    for (const [e, w] of B.arches) { const half = (e - w) / 2; B.spans.push({ e, w, mid: (e + w) / 2, half, spring: Math.min(spanY(B, e), spanY(B, w)) - B.thick - half * Math.sqrt(3) }); }
    for (const z of B.pillars) for (const s of [-1, 1]) B.cressets.push([B.x + s * B.pillarZ, spanY(B, z) + B.rail + B.pillar, z]);
  };
  /** Its underside at `z`: an arch's soffit, or -Infinity where it is solid. */
  const spanSoffit = (B, z) => {
    const spans = B.spans;
    for (let i = 0; i < spans.length; i++) { const s = spans[i]; if (z < s.e && z > s.w) return archTop(s.half, s.spring, z - s.mid); }
    return -Infinity;
  };
  /** Whether (x, z), grown by `pad`, lies on or beside it. */
  const spanAt = (B, x, z, pad = 0) => z <= B.z0 + pad && z >= B.z1 - pad && Math.abs(x - B.x) <= B.pillarZ + B.pillarR + pad;
  /** The top of its parapet at (x, z) grown by `r`, or of a pillar standing there, or null off both. */
  const spanRail = (B, x, z, r = 0) => {
    const dx = Math.abs(x - B.x);
    if (z > B.z0 + r || z < B.z1 - r || dx < B.half - r || dx > B.pillarZ + B.pillarR + r) return null;
    if (dx >= B.pillarZ - B.pillarR - r) for (let i = 0; i < B.pillars.length; i++) if (Math.abs(z - B.pillars[i]) <= B.pillarR + r) return spanY(B, B.pillars[i]) + B.rail + B.pillar;
    // Open where a side stair gives off the deck (`gaps`, [from, to] along it), but for a body grown into its ends.
    if (B.gaps) for (let i = 0; i < B.gaps.length; i++) if (z <= B.gaps[i][0] - r && z >= B.gaps[i][1] + r) return null;
    return dx <= B.halfW + r ? spanY(B, z) + B.rail : null;
  };
  /** What it gives feet at `feet` to stand on: its deck or a parapet's top from above, null under it or off it. */
  const spanSupport = (B, x, z, feet) => {
    const dx = Math.abs(x - B.x);
    if (z > B.z0 || z < B.z1 || dx > B.pillarZ + B.pillarR) return null;
    const rail = spanRail(B, x, z);
    if (rail !== null && feet >= rail - STEP) return rail;
    if (dx > B.halfW) return null;
    const deck = spanY(B, z);
    return feet >= deck - STEP ? deck : null;
  };
  /** A step on foot to (x, z), as it sees it: 1 along its deck, -1 into its stone, 0 where it has no say. */
  const spanWalk = (B, x, z, feet, r) => {
    const dx = Math.abs(x - B.x);
    if (z > B.z0 + r || z < B.z1 - r || dx > B.pillarZ + B.pillarR + r) return 0;
    const deck = spanY(B, z), rail = spanRail(B, x, z, r);
    if (feet > deck - B.thick) {
      if (rail !== null && rail > feet + STEP) return -1;
      if (dx > B.halfW) return 0;
      const g = rail !== null ? rail : deck;
      return g <= feet + STEP && g >= feet - DROP ? 1 : -1;
    }
    if (rail !== null && rail > deck + B.rail + 1) return -1;
    if (dx > B.halfW + r) return 0;
    return Math.min(spanSoffit(B, z - r), spanSoffit(B, z), spanSoffit(B, z + r)) < feet + 2 ? -1 : 0;
  };
  /** Whether a body in the air at `y` meets it at (x, z). */
  const spanFly = (B, x, z, y, r) => {
    const dx = Math.abs(x - B.x);
    if (z > B.z0 + r || z < B.z1 - r || dx > B.pillarZ + B.pillarR + r) return false;
    const deck = spanY(B, z), rail = spanRail(B, x, z, r);
    if (rail !== null && rail > deck + B.rail + 1) return y < rail - 1e-3;
    if (dx > B.halfW + r) return false;
    if (y >= deck - 1e-3) return rail !== null && y < rail - 1e-3;
    return y + HEAD > Math.min(spanSoffit(B, z - r), spanSoffit(B, z), spanSoffit(B, z + r));
  };
  /** Whether the point (x, y, z) lies in its stone. */
  const spanHit = (B, x, y, z) => z <= B.z0 && z >= B.z1 && Math.abs(x - B.x) <= B.halfW && y <= spanY(B, z) && y >= spanSoffit(B, z);
  /** Whether a hull may not lie at (x, z), grown by `pad`: a pier, a pillar or the solid causeway; its arches are open. */
  const spanFoul = (B, x, z, pad) => spanAt(B, x, z, pad) && Math.min(spanSoffit(B, z - pad), spanSoffit(B, z), spanSoffit(B, z + pad)) === -Infinity;
  // The shipyard at the stair's foot, all of it `y` over the water: a stone `quay` running north and south across the
  // stair's foot; oak `piers` off it (the longships' pier out to the west, a short one off each end to a cannon turret, `turrets`); the
  // `stall`, Old Gunnar the shipwright's hall out over the water off its east side (`STALL`), and `arms`, Aras-Son's Armory, its like
  // across the stair's foot (`ARMS`); a timber `ramp` up along its
  // west edge (from `z0` at the quay's level to `z1` at the galleon's deck) and the `brow` from the ramp's head across
  // to the galleon; a plank from the longships' pier onto each longship (`planks`); and its dressing (`props`: each a
  // kind keep-models.js builds, where it stands, how it is turned and how far it stands in a walker's way).
  const SHIPYARD = { y: DOCK.y, area: -116, quay: { x0: -146, x1: WEST_STAIR.x1, z0: -100, z1: 0 },
    piers: [{ x0: -180, x1: -146, z0: -81.6, z1: -78.4 }, { x0: -142.3, x1: -138.3, z0: 0, z1: 4.4 }, { x0: -142.3, x1: -138.3, z0: -104.4, z1: -100 }],
    turrets: [{ x: -140.3, z: 7.6, yaw: 0 }, { x: -140.3, z: -107.6, yaw: Math.PI }],
    stall: { x0: WEST_STAIR.x1, x1: -120.6, z0: -97, z1: -59 }, arms: { x0: WEST_STAIR.x1, x1: -120.6, z0: -41, z1: -3 },
    ramp: { x0: -146, x1: -144.4, z0: -48.5, z1: -36.5 }, brow: { x0: -148.2, x1: -144.4, z0: -36.5, z1: -34 },
    planks: [{ x0: -166.5, x1: -163.5, z0: -78.4, z1: -77.3 }, { x0: -166.5, x1: -163.5, z0: -82.7, z1: -81.6 }],
    props: [
      { k: "crane", x: -143.4, z: -27, ry: -Math.PI / 2, r: 1.0 },
      { k: "crates", x: -144.4, z: -18, ry: 0.3, r: 1.2 }, { k: "crates", x: -144.4, z: -93, ry: -0.5, r: 1.2 }, { k: "casks", x: -144.6, z: -7, ry: 0, r: 1.0 }, { k: "casks", x: -144.6, z: -66, ry: 1.2, r: 1.0 },
      { k: "coil", x: -145.2, z: -12, ry: 0, r: 0 }, { k: "coil", x: -145.2, z: -57, ry: 0, r: 0 }, { k: "coil", x: -150, z: -79.2, ry: 0, r: 0 }, { k: "coil", x: -172, z: -80.8, ry: 0, r: 0 }
    ] };
  // What stands on the shipyard in a walker's way, each [x, z, how far].
  const BLOCKS_WEST = [];
  // Old Gunnar's shipwright's hall (keep-stall.js), a merchant's stall as great as a hall, stood on stilts over the water inside the
  // quay: open along its front to the quay, walled on its other sides, under a canopy. All of it is given across it from
  // its middle (`u`, toward the bridge) and in from its front (`d`): its `posts` along the front, each [u, half its
  // breadth]; its walls `wall` thick; its canopy, `over` out past the front, from `eave` over the quay there steeply up to
  // `brow` at `browAt` in, on to `ridge` at `ridgeAt` and down to `back`; Gunnar's `counter`, `half` either way across, and where a buyer stands
  // before it (`stand`, within `reach`). `rings` are the white rings, `r` across, each with what it sells turning in light
  // over it: `id` what that is (a ship's class, or a kind of upgrade as keep-progress.js has it) and its `word`; its sign
  // stands `sign` behind it. `name` is the board over its front that names it, `half` its breadth and up to `top`; `mat` in, the runner
  // begins that names Gunnar and points to him. `goods` are the pieces about it: [kind, u, d, turn, size, how far it stands in a walker's way].
  // `id` is which hall it is to keep-stall.js.
  const STALL = { id: "ship", ...SHIPYARD.stall, y: SHIPYARD.y, mz: (SHIPYARD.stall.z0 + SHIPYARD.stall.z1) / 2, half: (SHIPYARD.stall.z1 - SHIPYARD.stall.z0) / 2, deep: SHIPYARD.stall.x1 - SHIPYARD.stall.x0,
    wall: 0.5, over: 1.1, eave: 4.9, brow: 6.95, browAt: 0.35, ridge: 8.5, ridgeAt: 5.2, back: 5.2, postAt: 0.75, posts: [[-18.3, 0.6], [-11, 0.45], [-3.7, 0.45], [3.7, 0.45], [11, 0.45], [18.3, 0.6]],
    counter: { half: 3, d0: 8.9, d1: 10.1 }, stand: { d: 7.9, reach: 2.2 }, keeper: { d: 11.5, up: 0.5 }, r: 1.35, sign: 1.95, name: { d: 0.35, half: 5.25, top: 9.55 }, mat: 1.1,
    rings: [["ship:small", -15.4, 5.6, "SMALL LONGSHIP"], ["ship:large", -11, 8.2, "GREAT LONGSHIP"], ["ship:galleon", -6.6, 5.6, "GALLEON"], ["up:hull", 6.6, 4.1, "HULL"], ["up:guns", 11, 4.1, "GUNS"], ["up:sails", 15.4, 4.1, "SAILS"],
      ["shot:ship", 6.6, 9.4, "SHIP FIREBALLS"], ["shot:cannon", 11, 9.4, "TOWER FIREBALLS"], ["gear:thor", 15.4, 9.4, "THOR'S LIGHT"]].map(([id, u, d, word]) => ({ id, u, d, word })),
    goods: [["spears", -16.9, 0.9, 0, 1, 0.5], ["oars", 16.9, 0.9, 1, 1, 0.5], ["bowl", -4.9, 12.2, 0, 1, 0.55], ["bowl", 4.9, 12.2, 0, 1, 0.55], ["bowl", -17.4, 3.2, 0, 1, 0.55], ["bowl", 17.4, 6.7, 0, 1, 0.55],
      ["chest", -14.9, 12.7, 0, 1.1, 0.8], ["rope", -12.6, 12.5, 0.6, 1.1, 0.6], ["anchor", -17.35, 9.6, Math.PI / 2, 1.15, 0.5], ["timber", -8.6, 12.6, Math.PI / 2, 0.8, 0], ["oars", -17.5, 12.6, 2, 1, 0.55],
      ["chest", 8.8, 12.8, 0, 1.1, 0.8], ["spears", 17.5, 12.6, 1, 1, 0.55], ["rope", 13.2, 12.6, 2.4, 1.1, 0.6], ["spears", 11.4, 12.8, 3, 0.9, 0.5]] };
  // Aras-Son's Armory, the same hall over the water on the other side of the stair's foot, with `u` away from the bridge: a ring for
  // each weapon he sells and the ice die (`arm`, its ware in scene-keep.js `WARES`), two in the wing on the left and two on the
  // right, and a smith's work about them there.
  const ARMS = { ...STALL, id: "arms", ...SHIPYARD.arms, mz: (SHIPYARD.arms.z0 + SHIPYARD.arms.z1) / 2, stand: { ...STALL.stand }, keeper: { ...STALL.keeper }, r: 1.7, sign: 2.35,
    rings: [["arm:sword", -14.4, 6.6, "SWORD"], ["arm:axe", -7.5, 6.6, "MAUL"], ["arm:wand", 7.5, 6.6, "WAND"], ["arm:die", 14.4, 6.6, "TELEPORTATION DICE"]].map(([id, u, d, word]) => ({ id, u, d, word, arm: id.slice(4) })),
    goods: [["bowl", -4.9, 12.2, 0, 1, 0.55], ["bowl", 4.9, 12.2, 0, 1, 0.55], ["bowl", -17.4, 3.2, 0, 1, 0.55], ["spears", -16.9, 0.9, 0, 1, 0.5], ["chest", -14.9, 12.7, 0, 1.1, 0.8], ["spears", -17.4, 12.6, 2, 1, 0.55], ["weaponRack", -9.6, 12.7, 0, 1.05, 0], ["chest", 8.6, 12.7, 0, 1.1, 0.8],
      ["anvil", 11.3, 10.6, 0.5, 1.15, 0.6], ["grindstone", 17.2, 10.2, -1.2, 1.15, 0.75], ["bowl", 17.3, 3.2, 0, 1.35, 0.75], ["weaponRack", 14, 12.7, 0, 1.05, 0], ["arrowBarrel", 11.4, 12.8, 0, 1.1, 0.5], ["arrowBarrel", 17.4, 12.7, 1, 1.1, 0.5], ["spears", 17.1, 0.9, 1, 1, 0.5]] };
  const WALK_HALLS = [STALL, ARMS];
  for (const H of WALK_HALLS) for (const o of [...H.rings, H.stand, H.keeper]) { o.x = H.x0 + o.d; o.z = H.mz + (o.u || 0); }
  // What a walker goes round in it: its goods, the poles of the banners before its corners, the stack of timber along the back wall, and each ring's sign.
  for (const H of WALK_HALLS) {
    for (const [kind, u, d, , , r] of H.goods) { if (r) BLOCKS_WEST.push([H.x0 + d, H.mz + u, r]); if (kind === "weaponRack") for (const e of [-0.8, 0, 0.8]) BLOCKS_WEST.push([H.x0 + d, H.mz + u + e, 0.45]); }
    for (const s of [-1, 1]) BLOCKS_WEST.push([H.x0 - 0.7, H.mz + s * 19.9, 0.3]);
    for (const q of H.rings) for (const u of [-0.7, 0, 0.7]) BLOCKS_WEST.push([q.x + H.sign, q.z + u, 0.3]);
  }
  for (const u of [-9.9, -9, -8.2, -7.3]) BLOCKS_WEST.push([STALL.x0 + 12.6, STALL.mz + u, 0.7]);
  for (const p of SHIPYARD.props) if (p.r > 0) BLOCKS_WEST.push([p.x, p.z, p.r]);
  // ShipWars (`ARMORY` in the code, the Armory once) at the east stair's foot, the shipyard's counterpart and as high
  // over the water: a bare stone `quay` running north and south across the stair's foot and a short oak pier off each
  // end to a cannon turret (`piers`, `turrets`). It is named from `area` out.
  const ARMORY = { y: DOCK.y, area: 116, quay: { x0: -WEST_STAIR.x1, x1: 146, z0: -80, z1: -20 },
    piers: [{ x0: 138.5, x1: 142.5, z0: -20, z1: -15.6 }, { x0: 138.5, x1: 142.5, z0: -84.4, z1: -80 }],
    // A plank off the quay's seaward face onto the small longship moored along it (`SHIPS`).
    planks: [],
    // Nothing stands on it: the dock is bare but for the cannon turrets at its piers' ends.
    props: [] };
  // No rowboat berths at it: the dock is ShipWars' alone.
  // A rowboat's berth along the shipyard's quay's seaward face, south of the great longship's pier, its bow to the north. Its
  // boarding `ring` lies apart from it, straight out from the stair's foot, nearer the galleon than the stair.
  FERRY.shipyard = { x: SHIPYARD.quay.x0 - 1.15, z: -97, deck: SHIPYARD.y, walkX: SHIPYARD.quay.x0 + 1.2, side: -1, ring: { x: -142.4, y: SHIPYARD.y, z: WEST.z } };
  // ShipWars' cannon turrets, one at the end of each of its piers (joined to `TURRETS`).
  ARMORY.turrets = [{ x: 140.5, z: -12.4, yaw: 0 }, { x: 140.5, z: -87.6, yaw: Math.PI }];
  // ShipWars, the faction sea battle run from this dock (keep-shipwars.js): a ring a side to join it from (`joins`,
  // `r` across, FIAT's and BITCOIN's, toward either end of the quay before that side's ship on show), where a visitor sent to the dock
  // is put (`land`, by the stair's foot), the leaderboard's stand at the quay's seaward edge between the rings
  // (`board`, `half` its breadth; keep-shipwars-models.js), and far out in the open sea to the south-east the arena (`arena`, a circle ringed with `buoys`, `reef` the rocks
  // in it, each a circle; `clear`, how far outside it the enemy's ships are kept while it is closed to all but the match's), each faction's harbour on opposite sides of it (`harbours`, FIAT's to the east and
  // BITCOIN's to the west: `home` m from it, nearer the islands than the edge: where its ships are put, their bows toward the middle, `berth` apart).
  const SHIPWARS = { y: ARMORY.y, joins: [-20, 20].map((off) => ({ x: ARMORY.quay.x0 + 5, z: WEST.z + off, r: 1.4 })), land: { x: ARMORY.quay.x0 + 2.4, z: WEST.z + 2.2 },
    board: { x: ARMORY.quay.x1 - 1.3, z: WEST.z, yaw: -Math.PI / 2, half: 4.6 },
    arena: { x: 1050, z: -1100, r: 800 }, clear: 40, berth: 44, home: 430, buoys: [], reef: [], currents: [] };
  // Out in its arena stand twenty-one islands, one for each block that wins a match (keep-shipwars.js), there between matches too:
  // solid to ships, boats, fliers and cannon balls, the water deep right up to them. Placed by `at` (how far from the
  // arena's middle, m, and round it, degrees from +x toward +z), each but the middle one with its like half way round,
  // so that both sides have the same sea; FIAT's harbour lies at 0 and BITCOIN's at 180. `r` their radius at the water
  // and `top` how high they stand. Five are taken and held from within `ring` m of their middle: Genesis in the middle, a
  // home island near each harbour and two between, each with a tower on it `SW_TOWER.r` across its middle, its cannon
  // on top. The rest are bare rock. `reef` is all of them, those that are taken first.
  const SW_TOWER = { r: 5, low: 6, rise: 11 };
  {
    const A = SHIPWARS.arena, put = (d, deg, r, top, more) => { const a = deg * Math.PI / 180; SHIPWARS.reef.push({ x: A.x + Math.cos(a) * d, z: A.z + Math.sin(a) * d, r, top, ...more }); };
    const held = (name, d, deg, r) => put(d, deg, r, SW_TOWER.low + SW_TOWER.rise, { name, ring: r + 62 });
    held("Genesis Island", 0, 0, 36); held("FIAT's home island", 560, 30, 27); held("BITCOIN's home island", 560, 210, 27); held("the south island", 420, 90, 30); held("the north island", 420, 270, 30);
    for (const [d, deg, r, top] of [[218, 20, 17, 28], [272, 58, 14, 23], [318, 140, 15, 32], [490, 55, 15, 25], [500, 335, 17, 34], [700, 75, 14, 22], [214, 95, 13, 24], [710, 123, 14, 29]]) for (const turn of [0, 180]) put(d, deg + turn, r, top);
    SHIPWARS.harbours = [0, 180].map((deg) => { const a = deg * Math.PI / 180; return { x: A.x + Math.cos(a) * SHIPWARS.home, z: A.z + Math.sin(a) * SHIPWARS.home, yaw: deg ? Math.PI / 2 : -Math.PI / 2 }; });
    // The lightning currents: lanes `half` m either side of `pts` ([x, z] each, the way they run), one from each harbour round by its
    // home island to an island between, and one that circles Genesis (`loop`).
    const lane = (list, loop = false) => {
      const at = list.map(([d, deg]) => { const a = deg * Math.PI / 180; return [A.x + Math.cos(a) * d, A.z + Math.sin(a) * d]; }), n = at.length, pts = [];
      // Smooth through every place it is given (Catmull-Rom).
      for (let i = 0; i < (loop ? n : n - 1); i++) for (let k = 0; k < 8; k++) {
        const P = (j) => at[loop ? (j + n) % n : Math.max(0, Math.min(n - 1, j))], p = P(i - 1), q = P(i), r = P(i + 1), s = P(i + 2), t = k / 8;
        pts.push([0, 1].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t)));
      }
      pts.push(loop ? pts[0] : at[n - 1]);
      SHIPWARS.currents.push({ half: 20, pts, loop });
    };
    for (const turn of [0, 180]) lane([[425, 9], [410, 18], [395, 30], [380, 44], [375, 58], [365, 72]].map(([d, deg]) => [d, deg + turn]));
    lane([0, 45, 90, 135, 180, 225, 270, 315].map((deg) => [150, deg]), true);
  }
  /** The island of ShipWars' that (x, z), grown by `r`, is on, or null. */
  const isleAt = (x, z, r = 0) => {
    const A = SHIPWARS.arena, dx = x - A.x, dz = z - A.z, R = A.r + r;
    if (dx > R || dx < -R || dz > R || dz < -R) return null;
    for (let i = 0; i < SHIPWARS.reef.length; i++) { const q = SHIPWARS.reef[i], ax = x - q.x, az = z - q.z, d = q.r + r; if (ax * ax + az * az < d * d) return q; }
    return null;
  };
  /** How high a ShipWars island stands over the water at (x, z), or 0 off them all: a rock rounded to its top, or a
   *  low island with its tower in the middle. */
  const isleTop = (x, z) => {
    const q = isleAt(x, z);
    if (!q) return 0;
    const d = Math.hypot(x - q.x, z - q.z);
    if (q.ring) return d < SW_TOWER.r ? q.top : SW_TOWER.low * Math.min(1, (q.r - d) / (q.r * 0.3));
    return q.top * (1 - Math.pow(d / q.r, 3));
  };
  /** The lightning current at (x, z): its way in `out.x` and `out.z` (a unit long), and how strong it runs there, 0 to 1
   *  (0 off them all), weaker to its edge. */
  const currentAt = (x, z, out) => {
    let best = 0;
    for (const c of SHIPWARS.currents) for (let i = 1; i < c.pts.length; i++) {
      const p = c.pts[i - 1], q = c.pts[i], ux = q[0] - p[0], uz = q[1] - p[1], len = ux * ux + uz * uz, k = Math.max(0, Math.min(1, ((x - p[0]) * ux + (z - p[1]) * uz) / len)), d = Math.hypot(p[0] + ux * k - x, p[1] + uz * k - z);
      if (d >= c.half) continue;
      const s = Math.min(1, (1 - d / c.half) * 2);
      if (s > best) { const l = Math.sqrt(len); best = s; out.x = ux / l; out.z = uz / l; }
    }
    return best;
  };
  for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; SHIPWARS.buoys.push({ x: SHIPWARS.arena.x + Math.cos(a) * (SHIPWARS.arena.r + 3), z: SHIPWARS.arena.z + Math.sin(a) * (SHIPWARS.arena.r + 3) }); }
  // What stands on the east dock's quay, kept out of walkers' way: the leaderboard's stand.
  const BLOCKS_EAST = [];
  for (let u = -4; u <= 4; u++) BLOCKS_EAST.push([SHIPWARS.board.x, SHIPWARS.board.z + u, 0.75]);
  // The dragon longship every ship is (keep-longship.js), in the model's own frame: its bow along +z,
  // its hull reaching `bow` either way from its middle, `beam` its half breadth at its widest, its deck `deck` over the
  // waterline amidships, its sheer rising toward both ends (`longshipSheer`), and its deckhouse aft (`house`: from
  // `z0` to `z1`, `half` across, its roof `top` up). Each ship stands it at its own `scale`.
  // Its cannons stand on the deck along both rails, their muzzles out over the water (`guns`: by how many a side, where
  // along the model each pair stands, how many times life size a gun is in the model's frame and how far it is
  // lifted off the deck to clear the rail); its helm, a wheel, stands just forward of the deckhouse (`helm`, along it).
  const LONGSHIP = { bow: 50, beam: 9, deck: 2.6, ends: 36, house: { z0: -34.4, z1: -25.6, half: 4.4, top: 6.9 }, helm: -21.5,
    guns: { 4: { at: [21, 9, -4, -16], size: 2, lift: 0.5 }, 2: { at: [12, -8], size: 3, lift: 0 } } };
  /** The longship's half breadth `a` along it from its middle, in the model's frame, or 0 past its ends. */
  const longshipHalf = (a) => Math.abs(a) >= LONGSHIP.bow ? 0 : LONGSHIP.beam * Math.pow(1 - Math.pow(Math.abs(a) / LONGSHIP.bow, 2.3), 0.55);
  /** How high its rails stand `a` along it, in the model's frame. */
  const longshipSheer = (a) => 4.4 + 12 * Math.pow(Math.max(0, (Math.abs(a) - 28) / 22), 2);
  /** What a body stands on aboard, `a` along it and `c` across, in the model's frame: the deck amidships, the solid
   *  ends up to the sheer, the deckhouse's roof. */
  const longshipTop = (a, c) => {
    const H = LONGSHIP.house;
    if (Math.abs(a) > LONGSHIP.ends) return longshipSheer(a);
    return a > H.z0 && a < H.z1 && Math.abs(c) < H.half ? H.top : LONGSHIP.deck;
  };
  // The galleon moored at the shipyard (keep-galleon.js), in its own frame at its own size, as the longship's:
  // `bow` either way from its middle, `beam` its half breadth, its stern full and its bow fine (`galleonHalf`); its main
  // deck `deck` over the waterline, a forecastle from `fore.z0` forward, a quarterdeck from `quarter.z1` aft and a poop
  // deck over that from `poop.z1` aft, each `top` up, with a stair either side up to each (`stair` long, between
  // `stairs` out from the middle line); its rails `rail` over whatever deck they stand by (`galleonSheer`).
  // Its guns run out of the ports down both sides (`ports`, along it from the bow aft, `portY` over the waterline,
  // each barrel `gun` times life size); its wheel stands on the quarterdeck (`helm`, along it).
  const GALLEON = { bow: 30, beam: 7, deck: 4.2, keel: 3.4, rail: 1.2, stairs: [2.6, 5.4], fore: { z0: 15, top: 6.6, stair: 4 }, quarter: { z1: -9, top: 6.6, stair: 4 }, poop: { z1: -20, top: 9, stair: 4 },
    ports: [12.8, 9, 5.2, 1.4, -2.4, -6.2, -13.8, -17.6], portY: 2.75, gun: 1.5, helm: -11.4,
    // The ship stands the model at `scale`, as a longship does; `afloat` is her main deck over the waterline then.
    scale: 1.25 };
  GALLEON.afloat = GALLEON.deck * GALLEON.scale;
  /** The galleon's half breadth `a` along it from its middle, or 0 past its ends. */
  const galleonHalf = (a, G = GALLEON) => Math.abs(a) >= G.bow ? 0 : G.beam * Math.sqrt(1 - Math.pow(Math.abs(a) / G.bow, a < 0 ? 5 : 2.4));
  /** What a body stands on aboard it, `a` along and `c` across: a deck, or a stair between two. */
  const galleonTop = (a, c, G = GALLEON) => {
    const ac = Math.abs(c), on = ac >= G.stairs[0] && ac <= G.stairs[1];
    if (a >= G.fore.z0) return G.fore.top;
    if (on && a > G.fore.z0 - G.fore.stair) return G.deck + (G.fore.top - G.deck) * (a - G.fore.z0 + G.fore.stair) / G.fore.stair;
    if (a <= G.poop.z1) return G.poop.top;
    if (on && a < G.poop.z1 + G.poop.stair) return G.quarter.top + (G.poop.top - G.quarter.top) * (G.poop.z1 + G.poop.stair - a) / G.poop.stair;
    if (a <= G.quarter.z1) return G.quarter.top;
    if (on && a < G.quarter.z1 + G.quarter.stair) return G.deck + (G.quarter.top - G.deck) * (G.quarter.z1 + G.quarter.stair - a) / G.quarter.stair;
    return G.deck;
  };
  // Her gun deck, in her own units: a deck under the main deck from `a0` to `a1` along her, `floor` to `ceil` over the
  // waterline, `wall` in from her side (inside the hull's shell), where her sixteen guns are worked; and the hatch down
  // to it on her middle line aft of the main mast, `half` either side, a steep ramp from the main deck at `a1` to the
  // gun deck at `a0` (`hatchFloor`). keep-galleon.js hollows them out; `shipLevels` walks them.
  GALLEON.gunDeck = { floor: 1.6, ceil: 3.95, a0: -19, a1: 14.5, wall: 0.9 };
  GALLEON.hatch = { a0: -8, a1: -3, half: 1.1 };
  const hatchFloor = (a) => { const H = GALLEON.hatch, D = GALLEON.gunDeck; return D.floor + (GALLEON.deck - D.floor) * Math.min(1, Math.max(0, (a - H.a0) / (H.a1 - H.a0))); };
  /** Whether (a, c), in her units, lies over her gun deck, `r` in from its edges. */
  const inGunDeck = (a, c, r = 0) => { const D = GALLEON.gunDeck; return a >= D.a0 + r && a <= D.a1 - r && Math.abs(c) <= galleonHalf(a) - D.wall - r; };
  /** Whether (a, c) lies in her hatch, `r` in from its sides. */
  const inHatch = (a, c, r = 0) => { const H = GALLEON.hatch; return a >= H.a0 && a <= H.a1 && Math.abs(c) <= H.half - r; };
  /** How high its rails stand `a` along it, rising toward the stem. */
  const galleonSheer = (a) => (a >= GALLEON.fore.z0 ? GALLEON.fore.top + 2.2 * Math.pow((a - GALLEON.fore.z0) / (GALLEON.bow - GALLEON.fore.z0), 2) : a <= GALLEON.poop.z1 ? GALLEON.poop.top : a <= GALLEON.quarter.z1 ? GALLEON.quarter.top : GALLEON.deck) + GALLEON.rail;
  // The Cursed's ship (keep-cursed.js), as long as a great longship and decked as the galleon is, in the same terms, at
  // life size: four guns a side at her ports, and no gun deck to go down to.
  const CURSED = { bow: 25, beam: 6.2, deck: 4.4, keel: 3.4, rail: 1.1, stairs: [2.1, 4.2], fore: { z0: 12.5, top: 6.4, stair: 3.6 }, quarter: { z1: -8, top: 6.9, stair: 4 }, poop: { z1: -17, top: 9.3, stair: 4 },
    ports: [7.6, 3, -1.6, -6.2], portY: 2.7, gun: 1.3, helm: -10.8, scale: 1 };
  // The ships a match is fought in, by faction: the Cursed's for FIAT and the galleon for BITCOIN, each at a scale of its own
  // that makes them a size as they are seen (as high at the masthead and the deck, as long from stern to bowsprit), with four guns a side, the galleon's at four of her eight ports (`ports`).
  SHIPWARS.ships = [{ kind: "cursed", scale: 1.05, ports: CURSED.ports, hull: 14 }, { kind: "galleon", scale: 1.05, ports: [9, 1.4, -6.2, -13.8], hull: 14 }];
  /** The measures of a ship decked as the galleon is, hers or the Cursed's, or null for a longship. */
  const deckedOf = (ship) => ship.kind === "galleon" ? GALLEON : ship.kind === "cursed" ? CURSED : null;
  // The eight longships on the water, each the longship at its `scale` (keep-longship.js): six great ones off
  // the castle island's front, three a side in two lines either side of the way in (`GUARD_ROWS` apart toward the
  // islet), well clear of its quay, their bows toward it, lying out toward the way in (`fore`, across) until the rowboat
  // comes within its line's `reach` of it, when it backs out to its anchorage (`home`), so each facing pair draws back
  // together, one line after another as it comes; and two smaller ones off the islet (`home`, facing the castle island, either side of the
  // rowboat's berth) that keep pace with the rowboat while someone rows, `ahead` of it and `side` to its `side`, in its
  // own frame, never coming nearer the quay than `stop` up the way in, and goes home once nobody rows.
  // Where each lies now is `x`, `z`, `yaw`, which the scene moves each frame (a body stands on its deck by `shipTop`
  // and the boat keeps off it); `keel` is how deep it draws.
  const SHIP = { ahead: 6, side: 12, stop: 5 }, GUARD_ROWS = [66, 92, 118], GUARD_FORE = 40, GUARD_REACH = [70, 64, 71];
  // The water round BIG BTC's island (`VOLCANO`, at x 950, z -50) that its rovers patrol, out to the land's east edge.
  const BIG_BTC_WATERS = { x0: 820, x1: 1030, z0: -240, z1: 140 };
  const SHIPS = [
    ...GUARD_ROWS.flatMap((z, i) => [
      { scale: 0.5, role: "guard", hull: 8, fore: -GUARD_FORE, reach: GUARD_REACH[i], home: { x: -62, z, yaw: Math.PI / 2 } },
      { scale: 0.5, role: "guard", hull: 8, fore: GUARD_FORE, reach: GUARD_REACH[i], home: { x: 62, z, yaw: -Math.PI / 2 } }
    ]),
    { scale: 0.13, role: "escort", hull: 3, side: 1, home: { x: -27, z: DOCK.z0 - 12, yaw: Math.PI } },
    { scale: 0.13, role: "escort", hull: 3, side: -1, home: { x: 27, z: DOCK.z0 - 12, yaw: Math.PI } },
    // Moored at the shipyard (`docked`), the stands of the fleet a visitor may sail (`drive`, `stand`; scene-keep.js
    // `SAIL`): a great longship south of its pier, clear of the galleon's stern, and a small one close along the
    // pier's north side, their dragons out to sea, and the galleon (`kind`) along the quay's west face, its bow to the
    // north. A stand never leaves its berth: taking its helm puts out the visitor's own ship of its kind from there
    // (`instance`, scene-keep.js `spawnShip`), and the stand stays for the next. `hull` is how many of the red towers'
    // balls each stands.
    { scale: 0.5, role: "docked", drive: true, stand: true, hull: 8, cast: -5, home: { x: -173, z: SHIPYARD.piers[0].z0 - LONGSHIP.beam * 0.5 - 0.35, yaw: -Math.PI / 2 } },
    { scale: 0.13, role: "docked", drive: true, stand: true, hull: 3, cast: 3, home: { x: -165, z: SHIPYARD.piers[0].z1 + LONGSHIP.beam * 0.13 + 0.35, yaw: -Math.PI / 2 } },
    // Each lies hard against its pier or the quay (the galleon under its brow, the great longship under its plank), so
    // a ship put out from it is first warped off sideways, `cast` m across (port is +), clear of the timber and, for
    // the galleon, of the halls' decks.
    { scale: GALLEON.scale, role: "docked", kind: "galleon", drive: true, stand: true, hull: 13, cast: -13, home: { x: SHIPYARD.quay.x0 - GALLEON.beam * GALLEON.scale - 0.6, z: -31, yaw: 0 } },
    // BIG BTC's fleet, raiders under red sails that read BIG BTC (`bigBtc`): great longships that come out for whoever
    // sails near as the raiders do (scene-keep.js `RAID`). Only two lie at anchor by the island, one off its north
    // shore and one off its south, bows to the west; the other four patrol well out from it, each sailing its `roam`
    // round: two off the one side, out past the water its rovers keep (`BIG_BTC_WATERS`; ShipWars' waters lie off the other), and
    // two across its front, west of its dock, the way in from the castle island.
    { scale: 0.5, role: "raider", bigBtc: true, hull: 8, home: { x: 915, z: 55, yaw: -Math.PI / 2 } }, { scale: 0.5, role: "raider", bigBtc: true, hull: 8, home: { x: 915, z: -155, yaw: -Math.PI / 2 } },
    { scale: 0.5, role: "raider", bigBtc: true, hull: 8, roam: [[830, 180], [990, 180], [990, 240], [830, 240]] }, { scale: 0.5, role: "raider", bigBtc: true, hull: 8, roam: [[820, 330], [980, 330], [980, 400], [820, 400]] },
    { scale: 0.5, role: "raider", bigBtc: true, hull: 8, roam: [[770, 130], [710, 90], [710, 0], [770, 30]] }, { scale: 0.5, role: "raider", bigBtc: true, hull: 8, roam: [[770, -230], [710, -190], [710, -100], [770, -130]] },
    // The raiders that roam the open water between the castle island and the islands either side of it (`roam`, the
    // round each sails, from its first point): two small ones and a great one to the west, toward Cold Storj, and a
    // small one and a great one to the east, toward BIG BTC, short of its front patrol. Each comes for whoever sails within `wake` of where
    // it is.
    { scale: 0.13, role: "raider", hull: 3, roam: [[-400, -150], [-680, -150], [-680, 40], [-400, 40]] },
    { scale: 0.13, role: "raider", hull: 3, roam: [[-420, 150], [-660, 150], [-520, 80]] },
    { scale: 0.35, role: "raider", hull: 8, roam: [[-450, -280], [-720, -220], [-600, -60]] },
    { scale: 0.13, role: "raider", hull: 3, roam: [[360, -150], [640, -160], [640, 60], [380, 80]] },
    { scale: 0.35, role: "raider", hull: 8, roam: [[450, -280], [660, -250], [600, 0], [400, -40]] },
    // And four that wander where they will (`wander`: each a box of open water it picks its next point in at random,
    // scene-keep.js `wanderTo`), behind the castle island and out to either side of the
    // portal's islet, never in the water between the islet and the castle island (`WANDER_OUT`).
    { scale: 0.13, role: "raider", hull: 3, roam: [[-260, -330], [-180, -400]], wander: { x0: -480, x1: -90, z0: -430, z1: -170 } },
    { scale: 0.35, role: "raider", hull: 8, roam: [[260, -330], [180, -400]], wander: { x0: 90, x1: 480, z0: -430, z1: -170 } },
    { scale: 0.13, role: "raider", hull: 3, roam: [[-300, 230], [-200, 250]], wander: { x0: -440, x1: -130, z0: 90, z1: 260 } },
    { scale: 0.13, role: "raider", hull: 3, roam: [[300, 230], [200, 250]], wander: { x0: 130, x1: 460, z0: 90, z1: 260 } },
    // And four more roaming the open water north of the castle island, out past the portal's islet: a great one and a
    // small one to the west, toward Outpost Island, and the same to the east, toward Shards.
    { scale: 0.35, role: "raider", hull: 8, roam: [[-250, 380], [-650, 360], [-600, 520], [-300, 520]] },
    { scale: 0.13, role: "raider", hull: 3, roam: [[-160, 170], [-400, 330], [-200, 470]] },
    { scale: 0.35, role: "raider", hull: 8, roam: [[250, 440], [420, 530], [780, 510], [740, 430]] },
    { scale: 0.13, role: "raider", hull: 3, roam: [[200, 160], [400, 250], [380, 460], [180, 420]] },
    // The three red-sailed raiders Old Gunnar's quest sends a visitor out after (`quest`: each on the water only while that
    // quest wants her and until she is sunk), far out to sea west of the shipyard; each fights whoever comes within
    // `wake` of her.
    { scale: 0.13, role: "raider", quest: "sails", wake: 95, hull: 3, home: { x: -335, z: -205, yaw: 0.6 } },
    { scale: 0.13, role: "raider", quest: "sails", wake: 95, hull: 3, home: { x: -290, z: -265, yaw: 1.4 } },
    { scale: 0.13, role: "raider", quest: "sails", wake: 95, hull: 3, home: { x: -400, z: -250, yaw: -0.3 } },
    // Cannon Basics' raiders, by the wave they come for the tower a visitor holds on Outpost Island in (`wave`), one
    // at a time: two small and then a great one, each on the water only while its wave is under way (scene-keep.js
    // `TOWER_QUEST`).
    ...[[0.13, 0], [0.13, 1], [0.35, 2]].map(([scale, wave]) => ({ scale, role: "raider", quest: "cannon", wave, hull: scale < 0.2 ? 3 : 8, home: { x: -846, z: 300, yaw: 0 } })),
    // Old Gunnar's Siege of Outpost: BIG BTC's longships, small and great (no galleon), coming for Outpost Island's
    // towers in two waves, five and then three, each on the water only while its wave is under way (scene-keep.js
    // `SIEGE`).
    ...[[0.13, 0], [0.13, 0], [0.13, 0], [0.35, 0], [0.35, 0], [0.13, 1], [0.13, 1], [0.35, 1]].map(([scale, wave]) => ({ scale, role: "raider", quest: "outpost", bigBtc: true, wave, hull: scale < 0.2 ? 3 : 8, home: { x: -846, z: 300, yaw: 0 } })),
    // BIG BTC's rovers (`rove`): eight here (and their twins, below), three small longships, three great ones and two
    // galleons under BIG BTC's red, each put out somewhere at random on the water round BIG BTC's island (scene-keep.js
    // `roveSpot`) and patrolling only there (`wander`, `BIG_BTC_WATERS`), coming for whoever sails near; sunk, each comes back somewhere else. Allies
    // of the raiders, as every raider is: their balls never harm one another.
    ...[0.13, 0.13, 0.13, 0.35, 0.35, 0.35, "galleon", "galleon"].map((k) => ({ ...(k === "galleon" ? { scale: GALLEON.scale, kind: "galleon", hull: 13 } : { scale: k, hull: k < 0.2 ? 3 : 8 }), role: "raider", bigBtc: true, rove: true,
      roam: [[0, -400], [0, 700]], wander: BIG_BTC_WATERS, home: { x: 0, z: 5000, yaw: 0 } })),
    // Five raider galleons under black sails, each sailing its round of open water far from every island: north-west
    // toward Outpost Island, north-east past Shards, the far north beyond the portal's islet, and the south-west and
    // south-east short of ShipWars' waters. Each comes for whoever sails within its wake, as every raider does.
    ...[[[-640, 260], [-640, 600], [-300, 660], [-300, 300]], [[300, 620], [760, 640], [760, 480], [300, 480]], [[-150, 560], [150, 560], [150, 700], [-150, 700]],
      [[-700, -340], [-300, -340], [-300, -520], [-700, -520]], [[240, -335], [555, -335], [380, -510], [240, -510]]]
      .map((roam) => ({ scale: GALLEON.scale, kind: "galleon", role: "raider", hull: 13, roam }))
  ];
  // Twice as many on patrol: a twin of every raider that patrols (no quest's, and not BIG BTC's two at anchor), the
  // same kind, sailing its round the other way from its far side (a wanderer the same box, a rover the same waters).
  SHIPS.push(...SHIPS.filter((g) => g.role === "raider" && !g.quest && g.roam).map((g) => {
    const r = g.roam.slice().reverse(), half = Math.floor(r.length / 2);
    return { ...g, roam: [...r.slice(half), ...r.slice(0, half)] };
  }));
  // The Cursed (`faction`), an enemy of their own under black and banknote-green sails (keep-cursed.js), who fights as a
  // great longship does: at anchor behind Portal Island, broadside to it, her near side 70 m off its shore. After the
  // twins above, so that there is only the one of her.
  SHIPS.push({ scale: CURSED.scale, kind: "cursed", faction: "cursed", role: "raider", hull: 8, home: { x: 0, z: 414, yaw: Math.PI / 2 } });
  // One of each of ShipWars' ships at anchor off its dock for show (`display`), either side of the way out from the
  // stair's foot, as far off the dock as each other, their bows in toward the dock and each other, 25 degrees off lying
  // along it, so that each shows her side to the stair's foot. Last of all, so that no raider's place in the list moves.
  for (const [sw, side, turn] of [[0, -1, 25], [1, 1, 155]]) SHIPS.push({ ...SHIPWARS.ships[sw], sw, role: "display", home: { x: 170, z: WEST.z + side * 42.5, yaw: -turn * Math.PI / 180 } });
  /** The water between the portal's islet and the castle island, which no wandering raider sails into. */
  const WANDER_OUT = { half: 110, z0: -20, z1: ISLET.z + 50 };
  const wanderOut = (x, z) => Math.abs(x) < WANDER_OUT.half && z > WANDER_OUT.z0 && z < WANDER_OUT.z1;
  // Each ship's own measures from its kind and scale, its guns, helm and mending places (`fitShip`; a ship moored at
  // one of the far islands' docks is added later, once the dock is laid out).
  const fitShip = (ship) => {
    if (ship.roam) ship.home = { x: ship.roam[0][0], z: ship.roam[0][1], yaw: Math.atan2(ship.roam[1][0] - ship.roam[0][0], ship.roam[1][1] - ship.roam[0][1]) };
    const D = deckedOf(ship);
    ship.bow = (D || LONGSHIP).bow * ship.scale; ship.beam = (D || LONGSHIP).beam * ship.scale; ship.keel = (D ? D.keel : 3.2) * ship.scale;
    ship.x = ship.home.x; ship.z = ship.home.z; ship.yaw = ship.home.yaw;
    // Its cannons, in its own frame in metres: each [along it, across it (port is +), its trunnions over the waterline,
    // how many times life size], a side's from the bow aft, port's then starboard's; a small ship has two a side, a
    // great one and the Cursed's four, the galleon eight, or as many as `ports` arms. And its helm: along it, and the deck it stands on over the waterline.
    const G = D ? null : LONGSHIP.guns[ship.scale < 0.2 ? 2 : 4], s = ship.scale;
    ship.guns = [1, -1].flatMap((side) => D
      ? (ship.ports || D.ports).map((a) => [a * s, side * (galleonHalf(a, D) - 1.5) * s, D.portY * s, D.gun * s])
      : G.at.map((a) => [a * s, side * (longshipHalf(a) - 1.1 * G.size) * s, (LONGSHIP.deck + G.lift + 0.78 * G.size) * s, G.size * s]));
    ship.helm = D ? { a: D.helm * s, y: D.quarter.top * s } : { a: LONGSHIP.helm * s, y: LONGSHIP.deck * s };
  };
  /** The height of ship `g`'s deck over the waterline at (along `a`, across `c`) in her own frame, in metres: where a
   * mending ring stands where she was hit (scene-keep.js `hurtAt`). */
  const deckHeight = (g, a, c) => { const D = deckedOf(g); return (D ? galleonTop(a / g.scale, c / g.scale, D) : longshipTop(a / g.scale, c / g.scale)) * g.scale; };
  for (const ship of SHIPS) fitShip(ship);
  // The visitors' own ships (scene-keep.js `spawnShip`), each made from a stand's measures (`makeInstance`) and kept
  // here by the scene while its page shows it, so a body stands on her deck and the boat keeps off her as off any
  // other (`shipTop`); one put away lies far out of the land (`z` past `PARKED`). ShipWars' (`own`: `SHIPWARS.ships`) have a
  // scale, a hull and armed ports of their own.
  const INSTANCES = [], PARKED = 6000;
  const makeInstance = (stand, own = stand) => {
    const ship = { scale: own.scale, kind: own.kind, hull: own.hull, ports: own.ports, cast: stand.cast, role: "instance", home: { ...stand.home } };
    fitShip(ship);
    ship.z = PARKED + 1000;
    return ship;
  };
  /** A ship's half breadth `a` along it from its middle, or 0 past its ends. */
  const shipHalf = (ship, a) => { const D = deckedOf(ship); return (D ? galleonHalf(a / ship.scale, D) : longshipHalf(a / ship.scale)) * ship.scale; };
  // Frey (keep-frey.js), on the castle's front, on the west of the way to the drawbridge: where she is now, `r` across to a
  // walker and `air` to a flier, who must be at `top` to pass over her or comes to stand on her head. The page's scene moves
  // her (`standFrey`); the Worker, which does not, has her at home. `FREY_SPOTS`, her two places:
  // the castle's front, and for a visitor new to Valhodl the head of the islet's path down to the boats; her `round` of
  // posts in each, the one of them she drills at, the ground within `r` of (x, z) she never leaves, with room to back off in from any post, and how long before
  // she hails the same visitor `again`, s. At the castle she gives the land's first quest (scene-keep.js `QUESTS`), talked to
  // from within `talk`, as `GUARDS` are.
  const FREY = { kind: "frey", name: "Frey", x: -5.5, z: -3.5, r: 0.6, air: 0.75, top: 3.75, talk: 6.5 }, FREY_BLOCK = [FREY.x, FREY.z, FREY.r], WARDENS = [FREY];
  const FREY_SPOTS = {
    court: { x: -5.4, z: -1, r: 4.4, round: [[-3.6, -2.9], [-3.9, 0.9], [-7.2, 0.6], [-7.2, -2.6]], drill: 2, again: 45 },
    islet: { x: 6.2, z: ISLET.z - 4.2, r: 2.4, round: [[5.7, ISLET.z - 4.7], [6.8, ISLET.z - 3.6]], drill: -1, again: 11 }
  };
  const standFrey = (x, z) => { FREY.x = FREY_BLOCK[0] = x; FREY.z = FREY_BLOCK[1] = z; };
  // The shipyard's two stand where they work, `y` up, each on the step behind the counter: Old Gunnar the shipwright
  // (keep-gunnar.js) and Aras-Son the armorer (keep-mage.js); `r` across in a walker's way, talked to from within `talk`.
  const GUARDS = [{ kind: "shipwright", name: "Old Gunnar", x: STALL.keeper.x, y: SHIPYARD.y + STALL.keeper.up, z: STALL.keeper.z, yaw: -Math.PI / 2, r: 0.6, talk: 4.6 },
    { kind: "armorer", name: "Aras-Son", x: ARMS.keeper.x, y: SHIPYARD.y + ARMS.keeper.up, z: ARMS.keeper.z, yaw: -Math.PI / 2, r: 0.6, talk: 4.6 }];
  // Frey's crystal, on the small island's far beach behind the arch and off to its side, so nobody walks through the
  // arch reaching it; `take`, how near a walker picks it up.
  const CRYSTAL = { x: 5, z: ISLET.z + 21, take: 1.3, reach: 2.2 };
  // The wooden sign naming the keep's levels (keep-halls-models.js `levelSign`), out in the yard beside the keep's great
  // door, on the left as you come up to it, turned a little toward the way in; `posts` how far either side its posts
  // stand from its middle.
  const LEVEL_SIGN = { x: -(KEEP.door.half + 2.6), z: KEEP.front + 2.2, yaw: 0.35, posts: 0.75 };
  // The castle's island: a rounded oblong about its middle, `a` across and `b` along, its shore wandering by `wobble`;
  // the beach rises `beach` a metre inland from the waterline and the sea bed falls `bed` a metre out from it. Its north
  // end, under the court, is a sea cliff: the beach steepens and the shore wanders less toward it.
  const ISLAND = { z: -75, a: 80, b: 99, p: 4, wobble: 14, beach: 0.42, bed: 0.35 };
  // The terrain grids, one an island (the castle's, the islet's, the volcano's, Cold Storj's, Shards' and Outpost's),
  // and how far out a body may go (`BOUNDS`, `roam` in from its edge).
  const TERRAIN = [{ x0: -120, x1: 120, z0: -210, z1: 56 }, { x0: -40, x1: 40, z0: ISLET.z - 40, z1: ISLET.z + 40 }, { x0: 870, x1: 1030, z0: -130, z1: 30 }, { x0: -1390, x1: -1003, z0: -175, z1: 75 },
    { x0: 490, x1: 630, z0: 260, z1: 400 }, { x0: -920, x1: -772, z0: 401, z1: 549 }];
  // West and east, past the first grid's edges, the sea is the water's flat sheet alone, out to `x0` beyond the
  // shipyard and Cold Storj and `z0` behind the castle island, open water to sail in, and, past the Armory
  // and the volcano's island, to `x`: `x` and `z0` as far as ShipWars' arena and the water a ship moved out of it lies in (`SHIPWARS`),
  // and within the 2,000 m the server hears a place in (worker/src/games/keep.js `SPAN`).
  const BOUNDS = { x: 1940, x0: -1500, z0: -1990, z1: 760, low: SEA - 1, high: 13, roam: 14 };

  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const hash2 = (x, z) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  /** The moat's outer edge as a signed distance: negative inside it, the castle's ground included. */
  const moatDist = (x, z) => {
    const qx = Math.abs(x) - (MOAT.half - MOAT.round), qz = Math.abs(z - CZ) - (MOAT.halfZ - MOAT.round);
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - MOAT.round;
  };
  /** The stair's tread under (x, z), anywhere across it from parapet to parapet, the quay's deck past its foot, or null
   *  off both. */
  const stairsAt = (x, z) => {
    const ax = Math.abs(x), S = STAIRS;
    if (z >= QUAY.z0 && z <= QUAY.z1 && ax <= QUAY.halfW) return QUAY.y;
    if (ax > S.halfW || z < S.z0 || z > S.b1) return null;
    const k = z < S.a1 ? Math.floor((z - S.z0) / S.tread) + 1 : z < S.b0 ? S.flight : Math.min(2 * S.flight, S.flight + Math.floor((z - S.b0) / S.tread) + 1);
    return -k * S.rise;
  };
  /** How far (x, z) lies outside the land a traveller crosses on the castle's island, 0 on it. */
  const playDist = (x, z) => {
    const bx = Math.max(Math.abs(x) - STAIRS.halfW, 0), bz = Math.max(STAIRS.z0 - z, z - QUAY.z1, 0);
    return Math.max(0, Math.min(Math.hypot(x - COURT.x, z - COURT.z) - COURT.r, Math.hypot(bx, bz), moatDist(x, z)));
  };
  /** How far (x, z) lies inland of the castle island's shore, negative out at sea. */
  const shoreR = (x, z) => Math.pow(Math.pow(Math.abs(x) / ISLAND.a, ISLAND.p) + Math.pow(Math.abs(z - ISLAND.z) / ISLAND.b, ISLAND.p), 1 / ISLAND.p);
  const cliff = (z) => smooth((z + 30) / 40);
  const coastDist = (x, z) => {
    const r = shoreR(x, z), gx = (shoreR(x + 0.5, z) - shoreR(x - 0.5, z)), gz = (shoreR(x, z + 0.5) - shoreR(x, z - 0.5));
    return (1 - r) / (Math.hypot(gx, gz) || 1e-6) + (noise(x * 0.045 + 31, z * 0.045 + 17) - 0.5) * ISLAND.wobble * (1 - 0.75 * cliff(z));
  };
  /** How far (x, z) lies inland of the islet's shore, negative out at sea. */
  const isletDist = (x, z) => ISLET.r - Math.hypot(x - ISLET.x, z - ISLET.z) + (noise(x * 0.11 + 3, z * 0.11 + 41) - 0.5) * 2 * ISLET.wobble;
  /** Whether (x, z) lies on the islet's path down to its dock, and how much (1 on its middle line, fading off it). */
  const onIsletPath = (x, z) => z < ISLET_PATH.z0 - 0.5 || z > ISLET_PATH.z1 + 2 ? 0 : 1 - smooth((Math.abs(x - ISLET.x) - ISLET_PATH.halfW) / 2.5);
  /** Past the path's foot the beach is cut away under the dock, so its deck runs out from the path's end over sand
   *  falling into the water, banks sloping off either side; the cut runs on past the shore under the sea bed, so the
   *  channel by the dock deepens all the way out and a boat at its berth is never shut in by a lip of shallows. */
  const dockCut = (x, z, h) => {
    if (z >= ISLET_PATH.z0 || z <= DOCK.z0 - 8) return h;
    const v = 1 - smooth((Math.abs(x - ISLET.x) - DOCK.halfW - 0.8) / 5), cut = DOCK.y - 0.7 - (ISLET_PATH.z0 - z) * 0.12;
    return v > 0 && cut < h ? h + (cut - h) * v : h;
  };
  /** The islet's own ground: its plateau, hummocks round it, the path sloping down to the dock, the beach and sea bed. */
  const isletHeight = (x, z) => {
    const c = isletDist(x, z), d = Math.hypot(x - ISLET.x, z - ISLET.z);
    if (c < 0) return dockCut(x, z, SEA + 0.4 + c * ISLAND.bed);
    let h = d < ISLET.plateau ? 0 : smooth((d - ISLET.plateau) / 5) * (1.1 + 1.8 * noise(x * 0.12 + 9, z * 0.12 + 1));
    h = Math.min(h, SEA + 0.4 + c * ISLET.beach * (0.8 + 0.4 * noise(x * 0.1 + 2, z * 0.1 + 7)));
    const w = onIsletPath(x, z);
    if (w > 0) {
      const t = clamp01((z - ISLET_PATH.z0) / (ISLET_PATH.z1 - ISLET_PATH.z0)), path = DOCK.y + 0.15 + (0 - DOCK.y - 0.15) * t;
      h += (path - h) * w;
    }
    return dockCut(x, z, h);
  };
  // ---------- the volcano island ----------
  // BIG BTC, the volcano's island (`VOLCANO` in the code), due east of the castle's past the Armory, a third again
  // as far over the water as the islet is: round about its middle, `r` to its shore (wandering by `wobble`, but hardly
  // at all by its dock on the west), a beach rising `beach` a metre inland to a low apron of slate. Its `cone` stands
  // on the island's middle: `foot` across its base, rising to a jagged rim `rim` out from its middle and about `top`
  // high (`jag` either way), a lake of lava `lake` high in the crater inside it (`crater` across). The terrain's
  // blocks carry it up to their cap; above that it is a model of its own in blocks `unit` across, wherever it stands
  // `base` high or more (`grid`, the box of them). A level `court` at `y` runs from before the wall's gate in to the
  // cone's west foot, and in the foot itself is the cave's `mouth`: an open cut `half` either side of the island's
  // middle line from `x0` in to `x1`, under an arch springing `spring` up and `rise` more at its crown wherever the
  // cone stands over it; a walker past `enter` goes underground (`caveAt`). Lava runs down from the rim in thin
  // `streams`, each a bearing round the cone's middle (0 east, toward +z), wandering by `wander` and widening from
  // `wide[0]` at the rim by `wide[1]` a metre out, in a channel `cut` deep, each ending its own share of the way down
  // from the rim to the foot (`reach`).
  const VOLCANO = {
    x: 950, z: -50, r: 62, wobble: 4, beach: 0.7,
    cone: { x: 950, z: -50, foot: 22, rim: 5.5, top: 30, jag: 2, lake: 25.5, crater: 4, base: 13.5, unit: 1, grid: { x0: 926, x1: 974, y0: 5, y1: 38, z0: -74, z1: -26 } },
    court: { x0: 900, x1: 929, half: 5.5, y: 1, fade: 3 },
    mouth: { x0: 928, x1: 940, half: 4.5, spring: 4, rise: 3.5, enter: 937 },
    streams: [2.53, -2.53, 1.05, -1.22], reach: [0.62, 0.45, 0.72, 0.5], wander: 0.1, wide: [0.55, 0.006], cut: 0.25
  };
  // The castle wall round the cone, in the castle island's bridges' make: eight straight `sides` about the cone's
  // middle, each `apothem` out to its middle line and `half` thick either side of it, its walk `walk` over the court
  // between parapets `rail` high and `railW` thick; the first side faces the dock, and the gate goes through its
  // middle (`gate`: `half` either side, a pointed head springing `spring` up, as `archTop` has it). A side is
  // [its outward normal's x and z, its heading's x and z]; a point's place on the wall is the side it lies out from
  // (`wallPlace`: `k`, `u` along it and `v` out from its middle line). Outside every side, `pillars` along it, a
  // pillar `pillarR` square stands against its outer face, `pillar` over the parapet, a cresset on its head
  // (`cressets`, [x, y, z]). A red-roofed turret stands at every corner (`turret`: `r` across, its middle `out` past
  // the corner, `rise` over the walk to its eaves and `roof` more to its roof's tip; `turrets`), each with a cannon
  // out of its drum under the eaves that fires on whoever comes near by boat (scene-keep.js `TOWER`). And a stair climbs
  // the inner face of the side either side of the gate's (`stair`: `treads` of `tread` each, `wide` across, from
  // `from` along the side toward the gate's corner, rising away from the gate to a landing `landing` long, where the
  // inner parapet is left open).
  VOLCANO.wall = { apothem: 38, half: 2.2, walk: 9, rail: 1.1, railW: 0.5, gate: { half: 4, spring: 1 }, pillars: [-8.5, 8.5], pillar: 4, pillarR: 0.9, pillarOut: 1.2,
    turret: { r: 3.6, out: 5.2, rise: 5, roof: 7 }, stair: { treads: 30, tread: 0.5, wide: 2.4, from: -12, landing: 2.4, rail: 0.3 }, sides: [], turrets: [], cressets: [] };
  {
    const W = VOLCANO.wall, C = VOLCANO.cone, y0 = VOLCANO.court.y;
    W.y = y0; W.top = y0 + W.walk; W.len = W.apothem * Math.tan(Math.PI / 8); W.stair.rise = W.walk / W.stair.treads; W.stair.to = W.stair.from + W.stair.treads * W.stair.tread;
    for (let k = 0; k < 8; k++) {
      const a = Math.PI + k * Math.PI / 4, ox = Math.cos(a), oz = Math.sin(a);
      W.sides.push({ ox, oz, ax: -oz, az: ox, yaw: Math.atan2(ox, oz), x: C.x + ox * W.apothem, z: C.z + oz * W.apothem });
      const c = a + Math.PI / 8, d = W.apothem / Math.cos(Math.PI / 8) + W.turret.out;
      W.turrets.push({ x: C.x + Math.cos(c) * d, z: C.z + Math.sin(c) * d, y: y0, r: W.turret.r, top: W.top + W.turret.rise, rise: W.walk + W.turret.rise, roof: W.turret.roof, yaw: Math.atan2(Math.cos(c), Math.sin(c)), ledge: false, roofed: true, red: true });
      for (const u of W.pillars) W.cressets.push([C.x + ox * (W.apothem + W.half + W.pillarOut / 2) - oz * u, W.top + W.rail + W.pillar, C.z + oz * (W.apothem + W.half + W.pillarOut / 2) + ox * u]);
    }
  }
  const WALL_AT = { k: 0, u: 0, v: 0 };
  /** Where (x, z) lies by the wall, into a shared scratch: the side `k` it lies out from, `u` along that side from
   *  its middle and `v` out from its middle line. */
  const wallPlace = (x, z) => {
    const W = VOLCANO.wall, dx = x - VOLCANO.cone.x, dz = z - VOLCANO.cone.z;
    let best = -Infinity, k = 0;
    for (let i = 0; i < 8; i++) { const d = dx * W.sides[i].ox + dz * W.sides[i].oz; if (d > best) { best = d; k = i; } }
    WALL_AT.k = k; WALL_AT.u = dx * W.sides[k].ax + dz * W.sides[k].az; WALL_AT.v = best - W.apothem;
    return WALL_AT;
  };
  /** How much (x, z) is on the levelled ground inside the wall and under it (1 on it, fading off outside it). */
  const onBailey = (x, z) => {
    const W = VOLCANO.wall, dx = x - VOLCANO.cone.x, dz = z - VOLCANO.cone.z, far = W.apothem + W.half + 9;
    if (Math.abs(dx) > far || Math.abs(dz) > far) return 0;
    return 1 - smooth((wallPlace(x, z).v - W.half - 2.5) / 3);
  };
  // Its dock on the west shore, in the shipyard's style: a stone `quay` along the shore and an oak `pier` out to the
  // west from its middle, both at `y`; the rowboat's berth lies along the quay's seaward face north of the pier.
  VOLCANO.dock = { y: SEA + 1.1, quay: { x0: 884, x1: 889, z0: VOLCANO.z - 12, z1: VOLCANO.z + 12 }, pier: { x0: 872, x1: 884, z0: VOLCANO.z - 1.3, z1: VOLCANO.z + 1.3 } };
  FERRY.volcano = { x: VOLCANO.dock.quay.x0 - 1.15, z: VOLCANO.z + 6.6, deck: VOLCANO.dock.y, walkX: VOLCANO.dock.quay.x0 + 1.2, side: -1 };
  /** How far (x, z) lies inland of the volcano island's shore, negative out at sea. */
  const volcanoDist = (x, z) => {
    const dx = x - VOLCANO.x, dz = z - VOLCANO.z, west = dx < 0 ? 1 - smooth((Math.abs(dz) - 14) / 14) : 0;
    return VOLCANO.r - Math.hypot(dx, dz) + (noise(x * 0.07 + 13, z * 0.07 + 29) - 0.5) * 2 * VOLCANO.wobble * (1 - 0.9 * west);
  };
  /** How much (x, z) is on the court before the cave (1 on it, fading off round it). */
  const onVolcanoCourt = (x, z) => {
    const C = VOLCANO.court, out = Math.max(C.x0 - x, x - C.x1, Math.abs(z - VOLCANO.z) - C.half, 0);
    return 1 - smooth(out / C.fade);
  };
  /** Whether (x, z) is in the cave mouth's cut, grown by `r`. */
  const inVolcanoMouth = (x, z, r = 0) => x >= VOLCANO.mouth.x0 - r && x <= VOLCANO.mouth.x1 + r && Math.abs(z - VOLCANO.z) <= VOLCANO.mouth.half + r;
  /** The lava stream (x, z) is in, counted from 1, or 0 off them all; the crater's lake is -1. */
  const lavaStream = (x, z) => {
    const C = VOLCANO.cone, dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz);
    if (d < C.crater - 0.5) return -1;
    if (d < C.rim - 2 || d > C.foot) return 0;
    const a = Math.atan2(dz, dx), half = VOLCANO.wide[0] + d * VOLCANO.wide[1];
    for (let i = 0; i < VOLCANO.streams.length; i++) {
      if (d > C.rim + (C.foot - C.rim) * VOLCANO.reach[i]) continue;
      let off = a - VOLCANO.streams[i] - VOLCANO.wander * Math.sin(d * 0.18 + i * 2.1);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) * d < half) return i + 1;
    }
    return 0;
  };
  /** The cone's height over its foot at (x, z): nothing past the foot, steeper toward the rim, the crater inside. */
  const coneRise = (x, z) => {
    const C = VOLCANO.cone, dx = x - C.x, dz = z - C.z, d0 = Math.hypot(dx, dz);
    if (d0 >= C.foot + 4) return 0;
    const rim = C.top + (noise(dx / (d0 || 1) * 3 + 50, dz / (d0 || 1) * 3 + 50) - 0.5) * 2 * C.jag;
    if (d0 < C.rim) return C.lake + smooth((d0 - C.crater) / (C.rim - C.crater)) * (rim - C.lake);
    const d = d0 + (noise(x * 0.08 + 5, z * 0.08 + 77) - 0.5) * 4 * clamp01((d0 - C.rim) / 8);
    if (d >= C.foot) return 0;
    const k = (C.foot - d) / (C.foot - C.rim);
    return rim * Math.pow(clamp01(k), 1.08) + (noise(x * 0.3 + 1, z * 0.3 + 8) - 0.5) * 1.6 * k;
  };
  /** The volcano island's own ground: the sea bed, the beach, the apron levelled inside the wall and under it, the
   *  cone on it, the court levelled from the gate to the cave and, unless `whole`, the cave mouth cut into the cone's foot; lava's channels cut a little into it. */
  const volcanoHeight = (x, z, whole = false) => {
    if (x < VOLCANO.x - VOLCANO.r - 60) return -Infinity;
    const c = volcanoDist(x, z), Q = VOLCANO.dock.quay;
    // By the dock the bed is cut deep, so a boat at its berth is never shut in by shallows.
    if (c < 0) return x < Q.x1 && Math.abs(z - VOLCANO.z) < 18 ? Math.min(SEA + 0.4 + c * ISLAND.bed, SEA - 1.1) : SEA + 0.4 + c * ISLAND.bed;
    let h = Math.min(SEA + 0.4 + c * VOLCANO.beach * (0.8 + 0.4 * noise(x * 0.1 + 2, z * 0.1 + 7)), 1.4 + 1.4 * noise(x * 0.1 + 21, z * 0.1 + 4));
    if (x < Q.x1 + 0.5 && Math.abs(z - VOLCANO.z) < Q.z1 - VOLCANO.z + 0.5) h = Math.min(h, VOLCANO.dock.y - 0.6);
    const flat = onBailey(x, z);
    if (flat > 0) h += (VOLCANO.court.y - h) * flat;
    h += coneRise(x, z);
    const k = onVolcanoCourt(x, z);
    if (k > 0 && h > VOLCANO.court.y - 4) h += (VOLCANO.court.y - h) * k;
    if (!whole && inVolcanoMouth(x, z)) h = VOLCANO.court.y;
    if (h > SEA + 0.8 && lavaStream(x, z) > 0) h -= VOLCANO.cut;
    return h;
  };

  // ---------- Shards ----------
  // The crystal island out in the water between Portal Island and BIG BTC, a little further from the castle island than
  // the islet: round about its middle, `r` to its shore (wandering by `wobble`, but hardly at all by its dock on the
  // west), its beach rising `beach` a metre inland to a plateau `plateau` high of the glowing amethyst under Merge Rock
  // (keep-models.js), gently rolling (`roll`) out from `flat` round its middle. Its dock on the west shore is BIG BTC's:
  // a stone `quay` along the shore and an oak `pier` out to the west from its middle, both at `y`, the water `deep`
  // along the quay for `deepHalf` either side of its middle so a ship comes alongside. A paved `way`
  // `half` either side of the island's middle line climbs from the quay to the plateau by `top` and runs on east to
  // the head of the `trench`, which goes down in `steps` treads `tread` long to its floor `floor` high, opens into a
  // sunken `court` before the cave's mouth and, past it, the `notch` cut into the rock under the mouth's lintel
  // (keep-models.js `storjCave`'s frame, standing at `mouth`); a walker past `enter` goes underground.
  const SHARDS = { x: 560, z: 330, r: 52, wobble: 3, beach: 0.7, plateau: 0.5, flat: 30, roll: 1.6 };
  SHARDS.dock = { y: SEA + 1.1, deep: SEA - 6, deepHalf: 26, quay: { x0: 504, x1: 509, z0: SHARDS.z - 12, z1: SHARDS.z + 12 }, pier: { x0: 492, x1: 504, z0: SHARDS.z - 1.3, z1: SHARDS.z + 1.3 } };
  SHARDS.way = { half: 1.8, x0: SHARDS.dock.quay.x1 - 0.5, top: 523 };
  SHARDS.trench = { x0: 544.5, tread: 1, steps: 11, half: 1.8, floor: SHARDS.plateau - 5.5 };
  SHARDS.trench.court = { x0: SHARDS.trench.x0 + SHARDS.trench.steps * SHARDS.trench.tread, x1: 558.6, half: 3.4 };
  SHARDS.trench.notch = { x0: SHARDS.trench.court.x1, x1: SHARDS.trench.court.x1 + 4.3, half: 2.1 };
  SHARDS.mouth = { x: SHARDS.trench.notch.x0 + 0.3, enter: SHARDS.trench.notch.x0 + 1.6 };
  FERRY.shards = { x: SHARDS.dock.quay.x0 - 1.15, z: SHARDS.z + 6.6, deck: SHARDS.dock.y, walkX: SHARDS.dock.quay.x0 + 1.2, side: -1 };
  /** How far (x, z) lies inland of Shards' shore, negative out at sea. */
  const shardsDist = (x, z) => {
    const dx = x - SHARDS.x, dz = z - SHARDS.z, west = dx < 0 ? 1 - smooth((Math.abs(dz) - 14) / 14) : 0;
    return SHARDS.r - Math.hypot(dx, dz) + (noise(x * 0.06 + 71, z * 0.06 + 23) - 0.5) * 2 * SHARDS.wobble * (1 - 0.9 * west);
  };
  /** How much (x, z) is on the way from the quay to the trench (1 on its middle line, fading off it). */
  const onShardsWay = (x, z) => {
    const W = SHARDS.way;
    return x < W.x0 || x > SHARDS.trench.x0 + 0.5 ? 0 : 1 - smooth((Math.abs(z - SHARDS.z) - W.half) / 2.5);
  };
  /** The floor of the trench at (x, z), down to the cave's mouth, or null outside it. */
  const shardsTrench = (x, z) => {
    const T = SHARDS.trench, dz = Math.abs(z - SHARDS.z);
    if (x >= T.x0 && x < T.court.x0 && dz <= T.half) return SHARDS.plateau - 0.5 * Math.min(T.steps, Math.ceil((x - T.x0) / T.tread));
    if (x >= T.court.x0 && x < T.court.x1 && dz <= T.court.half) return T.floor;
    if (x >= T.notch.x0 && x < T.notch.x1 && dz <= T.notch.half) return T.floor;
    return null;
  };
  /** Whether (x, z) is in the notch under the cave mouth's lintel, grown by `r`. */
  const inShardsNotch = (x, z, r = 0) => { const N = SHARDS.trench.notch; return x >= N.x0 - r && x <= N.x1 + r && Math.abs(z - SHARDS.z) <= N.half + r; };
  /** Shards' own ground: the sea bed (cut deep by the dock), the beach, its rolling plateau, the way levelled and
   *  sloping down to the quay, and the trench stepping down to the cave. */
  const shardsHeight = (x, z) => {
    if (Math.abs(x - SHARDS.x) > SHARDS.r + 60 || Math.abs(z - SHARDS.z) > SHARDS.r + 60) return -Infinity;
    const c = shardsDist(x, z), Q = SHARDS.dock.quay;
    // Along the quay the water is deep enough for a ship to come alongside it.
    if (c < 0) return x < Q.x1 && Math.abs(z - SHARDS.z) < SHARDS.dock.deepHalf ? Math.min(SEA + 0.4 + c * ISLAND.bed, x < Q.x0 ? SHARDS.dock.deep : SEA - 1.1) : SEA + 0.4 + c * ISLAND.bed;
    const d = Math.hypot(x - SHARDS.x, z - SHARDS.z);
    let h = SHARDS.plateau + (d < SHARDS.flat ? 0 : smooth((d - SHARDS.flat) / 6) * SHARDS.roll * noise(x * 0.11 + 4, z * 0.11 + 19));
    h = Math.min(h, SEA + 0.4 + c * SHARDS.beach * (0.8 + 0.4 * noise(x * 0.1 + 12, z * 0.1 + 3)));
    if (x < Q.x1 + 0.5 && Math.abs(z - SHARDS.z) < Q.z1 - SHARDS.z + 0.5) h = Math.min(h, SHARDS.dock.y - 0.6);
    const w = onShardsWay(x, z);
    if (w > 0) { const W = SHARDS.way, t = clamp01((x - W.x0) / (W.top - W.x0)), way = SHARDS.dock.y + 0.15 + (SHARDS.plateau - SHARDS.dock.y - 0.15) * t; h += (way - h) * w; }
    const trench = shardsTrench(x, z);
    return trench === null ? h : trench;
  };

  // ---------- Outpost Island ----------
  // A square island out between Portal Island and Cold Storj, built as the castle island is: about its middle a
  // rounded square `half` to its shore (`p` its squareness, the shore wandering by `wobble`), level at y 0 inside,
  // its beach rising `beach` a metre and the sea bed falling `bed` a metre out. Two square curtains of the castle's
  // own stand on it, `outer` and `inner` (the courtyard's) out from its middle to their outer faces, `CASTLE.wall`
  // thick and `CASTLE.walk` to their walks, a gate through the middle of every side of each as the west gate is
  // (`WEST.half` either side, `westArchTop`); the castle's keep in the middle, its door shut and nothing yet inside;
  // and out of each outer gate an arched bridge as the shipyard's is, half its length (`bridge`, an arched bridge in
  // its own frame: along -z from the wall's face, `x` across), down to a T of a dock at `dock.y`: a stone `cross` quay
  // across the bridge's foot, `at` to `at + w` out from the wall, `half` either side, and a timber `pier` out from its
  // middle `len` long; a curtain tower at each end of every cross (`towers`, the castle's, its stair inside in the
  // halls, its cannon in its gallery looking out to sea, its door toward the bridge). The rowboat berths along the
  // east pier (`FERRY.outpost`).
  const OUTPOST = { x: -846, z: 475, half: 54, p: 4, wobble: 3, beach: 0.7, bed: 0.35, outer: 44, inner: 27,
    dock: { y: DOCK.y, at: 37, w: 6, half: 22, pier: { len: 18, half: 1.3 } } };
  OUTPOST.bridge = { x: 0, half: 5, halfW: 5.7, rail: 1.1, thick: 0.9, z0: 0, z1: -OUTPOST.dock.at, peak: 1.5,
    profile: [[0, 0], [-5, 0], [-14, 1.5], [-22, 1.5], [-OUTPOST.dock.at, OUTPOST.dock.y]],
    arches: [[-7, -13], [-16, -22], [-25, -31]], pillars: [-5.4, -14.5, -23.5, -32.6], pillar: 5, pillarZ: 6, pillarR: 0.9, spans: [], cressets: [] };
  // Its four arms, north, east, south and west: each the way out (`dx`, `dz`), the way across it (`nx`, `nz`) and its
  // gate on the outer wall's face (`gx`, `gz`), and how its bridge is turned (`yaw`, the model's frame onto the land's).
  OUTPOST.arms = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dz], k) => ({ k, dx, dz, nx: dz, nz: -dx, gx: OUTPOST.x + dx * OUTPOST.outer, gz: OUTPOST.z + dz * OUTPOST.outer, yaw: Math.atan2(dz, -dx) }));
  OUTPOST.towers = [];
  OUTPOST.decks = [];
  {
    const O = OUTPOST, D = O.dock, rect = (a, ua, ub, va, vb) => {
      const x0 = a.gx + a.dx * ua + a.nx * va, x1 = a.gx + a.dx * ub + a.nx * vb, z0 = a.gz + a.dz * ua + a.nz * va, z1 = a.gz + a.dz * ub + a.nz * vb;
      return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) };
    };
    for (const a of O.arms) {
      a.cross = rect(a, D.at, D.at + D.w, -D.half, D.half);
      a.pier = rect(a, D.at + D.w, D.at + D.w + D.pier.len, -D.pier.half, D.pier.half);
      O.decks.push(a.cross, a.pier);
      // A tower at each end of the cross, its gallery looking out along the arm and its door toward the bridge.
      for (const s of [-1, 1]) {
        const out = D.at + D.w / 2, x = a.gx + a.dx * out + a.nx * s * D.half, z = a.gz + a.dz * out + a.nz * s * D.half;
        O.towers.push({ x, z, yaw: Math.atan2(a.dx, a.dz), tall: 0, ground: D.y, door: { dx: -a.nx * s, dz: -a.nz * s } });
      }
    }
  }
  spanInit(OUTPOST.bridge);
  FERRY.outpost = (() => { const a = OUTPOST.arms[1], P = a.pier; return { x: (P.x0 + P.x1) / 2 + 3, z: P.z1 + 1.15, deck: OUTPOST.dock.y, walkZ: P.z1 - 0.6, side: 1, faceZ: 1 }; })();
  // Planks onto ships moored at the far islands' docks (none now: ships are put out from the shipyard's stands alone).
  const FAR_PLANKS = [];
  // The keep's middle on the island, and the torches on its balconies' piers, as the castle's keep has them.
  const OUTPOST_KEEP = { x: OUTPOST.x, z: OUTPOST.z };
  // The firepit in the middle of its top level (keep-halls-models.js `firepit`, as the castle keep's rooftop has it).
  OUTPOST.fire = { x: OUTPOST_KEEP.x, z: OUTPOST_KEEP.z, r: 2.1 };
  OUTPOST.torches = TORCHES.map(([x, y, z]) => [x - KEEP.x + OUTPOST_KEEP.x, y, z - KEEP.z + OUTPOST_KEEP.z]);
  /** How far (x, z) lies inland of Outpost Island's shore, negative out at sea. */
  const outpostDist = (x, z) => {
    const O = OUTPOST, ax = Math.abs(x - O.x) / O.half, az = Math.abs(z - O.z) / O.half;
    return (1 - Math.pow(Math.pow(ax, O.p) + Math.pow(az, O.p), 1 / O.p)) * O.half + (noise(x * 0.07 + 41, z * 0.07 + 7) - 0.5) * 2 * O.wobble;
  };
  /** Outpost Island's own ground: level inside, its beach and the sea bed. */
  const outpostHeight = (x, z) => {
    const O = OUTPOST;
    if (Math.abs(x - O.x) > O.half + 70 || Math.abs(z - O.z) > O.half + 70) return -Infinity;
    const c = outpostDist(x, z);
    if (c < 0) return SEA + 0.4 + c * O.bed;
    return Math.min(0, SEA + 0.4 + c * O.beach * (0.8 + 0.4 * noise(x * 0.1 + 31, z * 0.1 + 13)));
  };
  /** Which arm of Outpost Island (x, z) lies out along, into `ARM_AT` with its place in the arm's frame: `u` along it
   *  (0 at the gate's face, falling outward, as `OUTPOST.bridge` runs) and `v` across. */
  const ARM_AT = { a: null, u: 0, v: 0 };
  const outpostArm = (x, z) => {
    const O = OUTPOST, dx = x - O.x, dz = z - O.z, a = O.arms[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 0 : 2)];
    ARM_AT.a = a; ARM_AT.u = -((x - a.gx) * a.dx + (z - a.gz) * a.dz); ARM_AT.v = (x - a.gx) * a.nx + (z - a.gz) * a.nz;
    return ARM_AT;
  };
  /** Whether (x, z) lies anywhere near Outpost Island's stone. */
  const nearOutpost = (x, z) => Math.abs(x - OUTPOST.x) < OUTPOST.outer + OUTPOST.dock.at + 12 && Math.abs(z - OUTPOST.z) < OUTPOST.outer + OUTPOST.dock.at + 12;
  /** The curtain whose wall (x, z), grown by `r`, stands in, into `OUTPOST_WALL` (its walk's `top`, whether that is
   *  over a gate's passage, and the passage's soffit there), or null. */
  const OUTPOST_WALL = { top: 0, gate: false, soffit: 0 };
  const outpostWall = (x, z, r = 0) => {
    const O = OUTPOST, ax = Math.abs(x - O.x), az = Math.abs(z - O.z), m = Math.max(ax, az), along = Math.min(ax, az);
    for (const W of [O.outer, O.inner]) {
      if (m > W + r || m < W - CASTLE.wall - r) continue;
      OUTPOST_WALL.top = CASTLE.walk; OUTPOST_WALL.gate = along < WEST.half - r; OUTPOST_WALL.soffit = OUTPOST_WALL.gate ? westArchTop(along) : 0;
      return OUTPOST_WALL;
    }
    return null;
  };
  // Who keeps its courtyard, posts spread evenly round it midway between the keep and the inner wall, each facing out
  // from the keep: six ember wraiths, the first before the keep's door, and five ice wraiths between them by turns.
  // Every one is `eager`: it strikes the moment it comes within reach of whoever it takes after (keep-foes-sim.js
  // `chase` "outpost": within `aggro` of it, until they leave the courtyard).
  OUTPOST.foes = { wraiths: [], iceWraiths: [], skeletons: [] };
  {
    const O = OUTPOST, n = 11, q = (KEEP.r + O.inner - CASTLE.wall) / 2;
    for (let i = 0; i < n; i++) {
      // `i / n` of the way round the square `q` out from the middle, from the middle of its north side.
      const t = (i / n * 8 + 1) % 8, side = Math.floor(t / 2), v = (t - side * 2 - 1) * q, [dx, dz] = [[v, q], [q, -v], [-v, -q], [-q, v]][side];
      O.foes[i % 2 ? "iceWraiths" : "wraiths"].push({ x: O.x + dx, z: O.z + dz, y: 0, yaw: Math.atan2(dx, dz), eager: true, aggro: 18 });
    }
  }
  /** Whether (x, z) is in Outpost Island's courtyard, the passages through its gates included. */
  const inCourtyard = (x, z) => Math.max(Math.abs(x - OUTPOST.x), Math.abs(z - OUTPOST.z)) < OUTPOST.inner;
  /** The way from (x, z) to (tx, tz) across the courtyard, into `out`: straight there, or where the keep stands between
   *  them a point on round it, the shorter way. */
  const courtyardRoute = (x, z, tx, tz, out) => {
    const K = OUTPOST_KEEP, ax = x - K.x, az = z - K.z, dx = tx - x, dz = tz - z, t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)));
    out.x = tx; out.z = tz;
    if (Math.hypot(ax + dx * t, az + dz * t) > KEEP.r + 1) return;
    const a = Math.atan2(az, ax), b = Math.atan2(tz - K.z, tx - K.x), gap = Math.atan2(Math.sin(b - a), Math.cos(b - a)), to = a + Math.max(-0.4, Math.min(0.4, gap)), r = KEEP.r + 3;
    out.x = K.x + Math.cos(to) * r; out.z = K.z + Math.sin(to) * r;
  };
  // Its towers' galleries and doors, after the castle's six (their halls' insides are keep-halls-layout.js `TOWERS`
  // 6 on), each standing on the dock at its `ground`, its gallery its walk up from there.
  for (const t of OUTPOST.towers) {
    const i = GALLERIES.length, inner = CASTLE.tower - GALLERY.wall, floor = t.ground + CASTLE.towerWalk[t.tall];
    t.i = i;
    GALLERIES.push({ i, x: t.x, z: t.z, floor, top: floor, r: CASTLE.tower, inner, yaw: t.yaw, ahead: inner - 1.5, arc: Math.PI / 2, gallery: true, defend: true, outpost: true, ground: t.ground, tall: t.tall });
    TOWER_DOORS.push({ i, cx: t.x, cz: t.z, dx: t.door.dx, dz: t.door.dz, half: 1.1, frame: 1.6, front: CASTLE.tower + 0.8, y: t.ground, outpost: true });
  }
  /** The top of Outpost Island's towers and their porches within `r` of (x, z), or -Infinity off them all; `up` as
   *  `wardTop`'s. */
  const outpostTowerTop = (x, z, r = 0, up = r) => {
    let top = -Infinity;
    for (const t of OUTPOST.towers) {
      const ox = x - t.x, oz = z - t.z;
      if (Math.abs(ox) > CASTLE.tower + 9 + r || Math.abs(oz) > CASTLE.tower + 9 + r) continue;
      const from = Math.hypot(ox, oz);
      if (from < CASTLE.tower + 0.45 + r) top = Math.max(top, t.ground + CASTLE.towerWalk[t.tall] + spireTop(SPIRES.tower, from - up));
      const d = t.door, out = ox * d.dx + oz * d.dz;
      if (out > 0 && out < CASTLE.tower + 0.8 + r && Math.abs(ox * d.dz - oz * d.dx) < 1.6 + r) top = Math.max(top, t.ground + 6.3);
    }
    return top;
  };
  /** The top of Outpost Island's keep within `r` of (x, z), tapering to its spire, or -Infinity off it. */
  const outpostKeepTop = (x, z, r = 0, up = r) => {
    const d = Math.hypot(x - OUTPOST_KEEP.x, z - OUTPOST_KEEP.z);
    if (d >= KEEP.r + 0.3 + r) return -Infinity;
    return spireTop(SPIRES.keep, d - up);
  };

  // Outpost Island underfoot and in the air: its bridges (in each arm's frame, `outpostArm`), its walls, towers and
  // keep. Each answers null, 0 or false away from it.
  const outpostBridge = (x, z) => { if (!nearOutpost(x, z)) return null; const A = outpostArm(x, z); return A.u <= OUTPOST.bridge.z0 + 1 && A.u >= OUTPOST.bridge.z1 - 1 ? A : null; };
  const outpostSupport = (x, z, feet) => {
    if (!nearOutpost(x, z)) return null;
    const A = outpostBridge(x, z);
    if (A) { const b = spanSupport(OUTPOST.bridge, A.v, A.u, feet); if (b !== null) return b; }
    const bartizan = bartizanAt(x, z, feet, OUTPOST_KEEP);
    if (bartizan !== null) return bartizan;
    const balcony = balconyAt(x, z, feet, OUTPOST_KEEP);
    if (balcony !== null) return balcony;
    const w = outpostWall(x, z);
    if (w && feet >= w.top - STEP) return w.top;
    // The keep's top level, open: its floor, in through its arches from the top balcony.
    if (inKeep(x, z, 0, OUTPOST_KEEP) && feet >= KEEP.roof - STEP && feet < KEEP.roof + KEEP.arch.spring) return KEEP.roof;
    const t = Math.max(outpostTowerTop(x, z), outpostKeepTop(x, z));
    if (t > -Infinity && feet >= t - STEP) return t;
    return null;
  };
  /** A step on foot to (x, z) on Outpost Island: 1 to take it, -1 to refuse it, 0 where it has no say. */
  const outpostWalk = (x, z, feet, r) => {
    if (!nearOutpost(x, z)) return 0;
    const bartizan = bartizanAt(x, z, feet, OUTPOST_KEEP);
    if (bartizan !== null) return bartizan >= feet - DROP ? 1 : -1;
    const balcony = balconyAt(x, z, feet, OUTPOST_KEEP);
    if (balcony !== null) return balconyClear(x, z, feet, r, balcony, OUTPOST_KEEP) && balcony <= feet + STEP && balcony >= feet - DROP ? 1 : -1;
    const A = outpostBridge(x, z);
    if (A) { const b = spanWalk(OUTPOST.bridge, A.v, A.u, feet, r); if (b !== 0) return b; }
    const w = outpostWall(x, z, r);
    if (w) {
      if (feet >= w.top - STEP) return w.top <= feet + STEP && w.top >= feet - DROP ? 1 : -1;
      if (!(w.gate && feet + 2 < w.soffit)) return -1;
    }
    if (inKeep(x, z, r, OUTPOST_KEEP) && feet > KEEP.roof - 1 && feet < KEEP.roof + KEEP.arch.spring) {
      if (!arcadeClear(x, z, Math.max(feet, KEEP.roof), r, OUTPOST_KEEP) || Math.hypot(x - OUTPOST.fire.x, z - OUTPOST.fire.z) < OUTPOST.fire.r + r) return -1;
      return KEEP.roof <= feet + STEP && KEEP.roof >= feet - DROP ? 1 : -1;
    }
    if (outpostTowerTop(x, z, r, 0) > feet + STEP || outpostKeepTop(x, z, r, 0) > feet + STEP) return -1;
    // On the slates, over the sea a tower stands in.
    const roof = Math.max(outpostTowerTop(x, z), outpostKeepTop(x, z));
    if (roof > -Infinity) return roof >= feet - DROP ? 1 : -1;
    return 0;
  };
  /** Whether (x, y, z) a body `r` across is in the open air of Outpost Island's keep's top level, in from its room or
   *  through one of its arches, and clear of its firepit. */
  const outpostRoom = (x, z, y, r) => {
    if (y < KEEP.roof - 0.05 || !inKeep(x, z, r, OUTPOST_KEEP)) return false;
    const d = Math.hypot(x - OUTPOST_KEEP.x, z - OUTPOST_KEEP.z);
    if (y < KEEP.roof + 1.2 && Math.hypot(x - OUTPOST.fire.x, z - OUTPOST.fire.z) < OUTPOST.fire.r + r) return false;
    if (d + r < KEEP.r - KEEP.wall) return y < KEEP.roof + KEEP.arcade - HEAD - 0.5;
    return arcadeClear(x, z, y, r, OUTPOST_KEEP);
  };
  /** Whether a body in the air at `y` meets Outpost Island's stone at (x, z). */
  const outpostFly = (x, z, y, r) => {
    if (!nearOutpost(x, z)) return false;
    const A = outpostBridge(x, z);
    if (A && spanFly(OUTPOST.bridge, A.v, A.u, y, r)) return true;
    if (balconyBlocks(x, z, y, r, OUTPOST_KEEP)) return true;
    const w = outpostWall(x, z, r);
    if (w && y < w.top - 1e-3 && !(w.gate && y + HEAD < w.soffit)) return true;
    if (outpostRoom(x, z, y, r)) return false;
    return y < outpostTowerTop(x, z, r) - 1e-3 || y < outpostKeepTop(x, z, r) - 1e-3;
  };
  /** Whether the point (x, y, z) lies in Outpost Island's stone. */
  const outpostHit = (x, y, z) => {
    if (!nearOutpost(x, z)) return false;
    const A = outpostBridge(x, z);
    if (A && spanHit(OUTPOST.bridge, A.v, y, A.u)) return true;
    const w = outpostWall(x, z);
    if (w && y <= w.top && !(w.gate && y < w.soffit)) return true;
    if (y <= outpostKeepTop(x, z) && !outpostRoom(x, z, y, 0)) return true;
    return y <= outpostTowerTop(x, z) && !galleryAir(x, y, z);
  };
  /** Whether a hull may not lie at (x, z), grown by `pad`: a bridge's pier or causeway, or a tower's footing. */
  const outpostFoul = (x, z, pad) => {
    if (!nearOutpost(x, z)) return false;
    const A = outpostBridge(x, z);
    if (A && spanFoul(OUTPOST.bridge, A.v, A.u, pad)) return true;
    for (const t of OUTPOST.towers) if (Math.hypot(x - t.x, z - t.z) < CASTLE.tower + 1.3 + pad) return true;
    return false;
  };

  // ---------- Cold Storj ----------
  // The island far to the west of the castle's, past the shipyard, as the volcano's is east: one mountain of ice on a
  // foundation of Portal Island's slate, larger. The foundation is round about its middle, `r` to its shore (wandering
  // by `wobble`, but straight along its dock's face), a level `plateau` at 0 with hummocks round its edge and a beach
  // rising `beach` a metre in from the sea. On it stands the mountain: one great `peak` and the `spikes` on its
  // shoulders (kept within `spread` of the middle), each a fluted cone `foot` round its middle rising `top` high (its
  // sides curving by `curve`), jagged by `jag`. Both are smooth meshes (keep-storj-mountain.js), the ground's blocks
  // under them only the sea and its bed. Everything of it is placed from its middle (`x`, `z`).
  const STORJ = { x: -1265, z: -50, r: 102, plateau: 88, wobble: 5, beach: 0.6, deep: 5, jag: 2.4 };
  STORJ.peak = { x: STORJ.x - 12, z: STORJ.z, top: 110, foot: 52, curve: 1.3, spread: 66 };
  // The dock on the east shore, facing the castle island, in the shipyard's style: a stone `quay` along the shore at
  // `y`, the sea `deep` off it out to `harbour` so any ship, the galleon
  // too, berths there. In the mountain's east face a sheer `wall` of ice (`top` high, `half` either side of the
  // island's line, rising from `x`, running `back` metres back into the mountain), and cut into it the `mouth` of the
  // tunnel down into its cave: an arch `half` either side of its middle, its floor at `y`, springing `spring` over it
  // and rising `rise` more to its crown, `deep` into the wall, fronted by a gate of the castle's stone (`gate`) whose lining carries the wall over it
  // (keep-models.js `storjGate`, its curtain and inscription `storjMouth`); a walker `ice` past the door's face (`STORJ.door`), just through its
  // curtain, and within `go` of its middle goes underground at once, at the head of the cave's tunnel, so there is no
  // passage to walk first: the dark behind the door is only deep enough to step into. A stone
  // `bridge` runs from the mouth to the quay. The rowboat moors at the middle of the quay's face (`FERRY.storj`).
  STORJ.dock = { y: SEA + 1.1, quay: { x0: STORJ.x + 90, x1: STORJ.x + 126, z0: STORJ.z - 14, z1: STORJ.z + 14 } };
  // The blue mage (keep-mage.js) who keeps the dock, on its south side clear of the way up from the boat to the bridge, and
  // facing whoever comes in off the sea: his place, `y` its deck, and `at` where he floats now, in a walker's way (`standStorjMage`).
  STORJ.mage = { x: STORJ.dock.quay.x0 + 11, y: STORJ.dock.y, z: STORJ.z - 8, yaw: Math.PI / 2, r: 0.6 };
  STORJ.mage.at = [STORJ.mage.x, STORJ.mage.z, STORJ.mage.r];
  const standStorjMage = (x, z) => { STORJ.mage.at[0] = x; STORJ.mage.at[1] = z; };
  STORJ.east = STORJ.dock.quay.x1; STORJ.west = STORJ.x - STORJ.r - 20;
  STORJ.harbour = { x1: STORJ.east + 40, half: 16, fade: 8 };
  STORJ.wall = { x: STORJ.x + 21, half: 26, top: 48, back: 30 };
  STORJ.mouth = { x: STORJ.x + 22, y: 0, z: STORJ.z, half: 5.5, spring: 4.5, rise: 8.5, deep: 3, ice: 1, go: 4.5 };
  // The mouth's gate, in the castle's own stone as its curtain's west and east gates are (keep-models.js `storjGate`):
  // a face `back` into the wall and `front` out of it, `wing` either side of the arch, `cap` over its crown to its
  // parapet (`merlon` high); and the passage lined `lining` thick back through the mouth's whole depth.
  STORJ.gate = { back: 1, front: 2, wing: 4, cap: 2.5, merlon: 2.5, lining: 2 };
  STORJ.gate.top = STORJ.mouth.y + STORJ.mouth.spring + STORJ.mouth.rise + STORJ.gate.cap;
  // The door set into it: a wall of the same stone filling the gate's arch flush with its face (`x`), solid from there
  // to the passage's end but for a walker's arch through it, `half` either side of the middle, springing `spring` over
  // the floor and rising `rise` more, ringed `ring` deep in dressed stone (keep-models.js `storjGate`; its inscription
  // and curtain `storjMouth`).
  STORJ.door = { x: STORJ.mouth.x + STORJ.gate.front, half: 2.6, spring: 4.2, rise: 2.6, ring: 0.5 };
  // From the gate to the quay, a bridge as Outpost Island's are (`OUTPOST.bridge`'s form, read by `spanY` and the rest),
  // in its own frame: `at` its foot at the gate's plinth, along -z east from there onto the quay `land` in from its
  // shore (`u`, the
  // land's `at.x - x`), `x` across (`v`, `at.z - z`), turned `yaw` onto the land. Level with the passage at the gate, it
  // rises over the plateau and comes down onto the quay; a gap in either parapet over its level stretch (`gaps`) gives
  // onto a flight of `steps` down to the ground on either side, `half` either way along it, `n` treads `tread` deep.
  {
    const Q = STORJ.dock.quay, land = 6, at = { x: STORJ.mouth.x + STORJ.gate.front + 0.5, z: STORJ.z }, z1 = at.x - (Q.x0 + land);
    STORJ.bridge = { x: 0, half: 5, halfW: 5.7, rail: 1.1, thick: 0.9, z0: 0, z1, peak: 3, at, yaw: Math.PI,
      profile: [[0, 0], [-3, 0], [-11, 3], [-28, 3], [z1, STORJ.dock.y]], arches: [], pillars: [-1.5, -9, -15.5, -25, -33, -41, -49, -57, -64, z1 + 1],
      pillar: 5, pillarZ: 6, pillarR: 0.9, spans: [], cressets: [], gaps: [] };
    STORJ.steps = { u: -20, half: 2, n: 7, tread: 0.45 };
    STORJ.bridge.gaps.push([STORJ.steps.u + STORJ.steps.half, STORJ.steps.u - STORJ.steps.half]);
    spanInit(STORJ.bridge);
  }
  // The cannon turrets round its plateau (`TURRETS`, these on its own ground, `turretTall` times a turret's height, and
  // `guard`, keep-scene's `defendUpdate`): each in the slot of the dice's ring below nearest bearing `a` degrees from
  // the island's middle, its open quarter out to sea and its ladder on the landward side.
  STORJ.turretTall = 1.625;
  // A wall of ice dice round the plateau (keep-models.js `iceDie`): `n` slots round a ring `R` from the middle, a die
  // `size` on a side in each, sunk `sink` into the lowest of the ground under it (its middle `y`, its `top`), turned
  // square to the ring; a slot is left open where
  // the bridge runs out through the ring and where a turret stands in it, so the turrets are the wall's towers, the
  // dice either side of each meeting its drum. The two
  // Every other slot's die, counting both ways out from the bridge so its two sides match, has another stacked on it
  // (`stack`), so the wall's top is crenellated; the dice next to the bridge stand single. The stacked ones in the
  // stretch either side of the bridge, out to the first turret, carry the spectral light and dust (`gate`,
  // scene-keep.js).
  // Walked and flown round, never through (`storjBigDie`); its tops stood on.
  STORJ.bigDice = { size: 6, sink: 0.5, R: 80, n: 83, slots: [], list: [] };
  STORJ.turrets = [30, 90, 150, 210, 270, 330].map((a) => {
    const K = STORJ.bigDice, slot = Math.round(a / 360 * K.n), t = slot * 2 * Math.PI / K.n;
    return { slot, x: STORJ.x + Math.cos(t) * K.R, z: STORJ.z + Math.sin(t) * K.R, yaw: Math.atan2(Math.cos(t), Math.sin(t)) };
  });
  {
    const K = STORJ.bigDice, open = STORJ.bridge.halfW + 1 + K.size / 2;
    for (let i = 0; i < K.n; i++) {
      const t = i * 2 * Math.PI / K.n, x = STORJ.x + Math.cos(t) * K.R, z = STORJ.z + Math.sin(t) * K.R;
      if (x > STORJ.x && Math.abs(z - STORJ.z) < open) { K.slots.push(null); continue; }
      if (STORJ.turrets.some((a) => a.slot === i)) { K.slots.push(null); continue; }
      const die = { x, z, yaw: -t, y: 0, top: 0, gate: false, stack: Math.min(i, K.n - i) % 2 === 1 };
      K.slots.push(die); K.list.push(die);
    }
    // The lit ones: the stacked dice from the bridge's gap out to the first turret, either side.
    for (const dir of [1, -1]) {
      let seen = false;
      for (let k = 1; k < K.n; k++) {
        const d = K.slots[(dir * k + K.n) % K.n];
        if (!d) { if (seen) break; continue; }
        seen = true;
        if (d.stack) d.gate = true;
      }
    }
  }
  FERRY.storj = { x: STORJ.dock.quay.x1 + 1.15, z: STORJ.z, deck: STORJ.dock.y, walkX: STORJ.dock.quay.x1 - 1.2, side: 1 };
  /** How far (x, z) lies inland of Cold Storj's shore, negative out at sea; straight along the quay's landward face, the
   *  quay standing out in the water. */
  const storjCoast = (x, z) => {
    const S = STORJ, dz = Math.abs(z - S.z), c = S.r - Math.hypot(x - S.x, z - S.z) + (noise(x * 0.045 + 71, z * 0.045 + 3) - 0.5) * 2 * S.wobble;
    if (x < S.x || dz > 30) return c;
    const k = 1 - smooth((dz - 22) / 8);
    return c + (S.dock.quay.x0 - x - c) * k;
  };
  /** Whether (x, z) is Cold Storj's land. */
  const storjLand = (x, z) => x < STORJ.east + 2 && x > STORJ.west && storjCoast(x, z) > 0;
  /** Whether (x, z) is under the arch of the tunnel's mouth, and how high the arch's underside stands over its floor at z. */
  const inStorjMouth = (x, z) => { const M = STORJ.mouth; return x > M.x - M.deep && x <= M.x + STORJ.gate.front + 0.1 && Math.abs(z - M.z) < M.half; };
  /** Whether (x, z) is in the stone of the mouth's gate, either side of its passage. */
  const storjGate = (x, z) => { const M = STORJ.mouth, G = STORJ.gate, dz = Math.abs(z - M.z); return x > M.x - G.back - 0.3 && x < M.x + G.front + 0.6 && dz < M.half + G.wing + 0.3 && dz >= M.half; };
  const storjArch = (z) => { const M = STORJ.mouth, k = clamp01(Math.abs(z - M.z) / M.half); return M.spring + M.rise * Math.sqrt(1 - k * k); };
  /** How high the door's arch stands over the floor at z (`STORJ.door`). */
  const storjDoorArch = (z) => { const D = STORJ.door, k = clamp01(Math.abs(z - STORJ.mouth.z) / D.half); return D.spring + D.rise * Math.sqrt(1 - k * k); };
  /** Whether (x, z) is in the passage behind the door's face: in its arch (1), in its stone (-1), or neither (0). */
  const storjDoorAt = (x, z) => !inStorjMouth(x, z) || x >= STORJ.door.x + 0.3 ? 0 : Math.abs(z - STORJ.mouth.z) < STORJ.door.half ? 1 : -1;
  /** The top of the ice the mouth's model carries over the arch at (x, z), or null off it. */
  const storjSlotTop = (x, z) => inStorjMouth(x, z) ? STORJ.wall.top : null;
  /** Which of Cold Storj's caves a walker at (x, z) has gone in under the mouth of far enough to go underground (its
   *  only one, 0), or -1. */
  const storjCaveAt = (x, z) => { const M = STORJ.mouth; return x < STORJ.door.x - M.ice && x > M.x - M.deep && Math.abs(z - M.z) < M.go ? 0 : -1; };
  // The mountain's shoulders, made once below and found by the square of the grid `SPIKE_CELL` across they reach into.
  STORJ.spikes = [];
  const SPIKE_CELL = 40, spikeCells = new Map(), spikeKey = (cx, cz) => (cx + 128) * 512 + cz + 256;
  /** The mountain's own height over (x, z), absolute, or -Infinity off it: the peak, its shoulders and the sheer
   *  wall the mouth is cut into, with a forecourt cut back to the plateau before it. */
  const storjSpires = (x, z) => {
    let h = -Infinity;
    const list = spikeCells.get(spikeKey(Math.floor(x / SPIKE_CELL), Math.floor(z / SPIKE_CELL)));
    if (list) for (let i = 0; i < list.length; i++) {
      const s = STORJ.spikes[list[i]], dx = x - s.x, dz = z - s.z, e = Math.hypot(dx, dz);
      if (e >= s.reach) continue;
      const a = Math.atan2(dz, dx), f = s.foot * (1 + 0.22 * Math.sin(5 * a + s.seed) + 0.12 * Math.sin(9 * a - 2 * s.seed));
      if (e < f) h = Math.max(h, s.top * Math.pow(1 - e / f, s.curve));
    }
    const P = STORJ.peak, e = Math.hypot(x - P.x, z - P.z);
    if (e < P.foot * 1.3) {
      const a = Math.atan2(z - P.z, x - P.x), f = P.foot * (1 + 0.18 * Math.sin(4 * a + 1.3) + 0.1 * Math.sin(11 * a));
      if (e < f) h = Math.max(h, P.top * Math.pow(1 - e / f, P.curve));
    }
    // In front of the wall the mountain is cut back to the plateau, a forecourt before its sheer face.
    const W = STORJ.wall, dz = Math.abs(z - STORJ.z);
    if (h > 0 && x > W.x && dz < W.half + 18) h *= 1 - smooth(x - W.x) * (1 - smooth((dz - W.half) / 18));
    if (x < W.x && x > W.x - W.back - 12 && dz < W.half + 18) h = Math.max(h, W.top * smooth((W.x - x) / 5) * (1 - smooth((W.x - W.back - x) / 12)) * (1 - smooth((dz - W.half) / 18)));
    return h <= 0.05 ? -Infinity : h + (noise(x * 0.21 + 33, z * 0.21 + 9) - 0.5) * 2 * STORJ.jag * clamp01(h / 14);
  };
  /** Cold Storj's own ground: Portal Island's, larger (its plateau, hummocks round it, the beach and the sea bed),
   *  the sea deep off the quay, the mountain on it, the quay, the mouth's floor and the ramp down from the plateau. */
  const storjHeight = (x, z) => {
    const S = STORJ, D = S.dock, Q = D.quay;
    if (x > S.harbour.x1 || x < S.west - 20 || Math.abs(z - S.z) > S.r + 40) return -Infinity;
    // The quay's stone stands on the bed out from the shore.
    if (x > Q.x0 + 0.1 && x < Q.x1 - 0.1 && z > Q.z0 + 0.1 && z < Q.z1 - 0.1) return D.y - 0.6;
    if (inStorjMouth(x, z)) return S.mouth.y - 0.3;
    const c = storjCoast(x, z), d = Math.hypot(x - S.x, z - S.z);
    let h;
    if (c < 0) h = SEA + 0.4 + c * ISLAND.bed;
    else {
      h = d < S.plateau ? 0 : smooth((d - S.plateau) / 7) * (1.4 + 2.2 * noise(x * 0.09 + 9, z * 0.09 + 1));
      h = Math.min(h, SEA + 0.4 + c * S.beach * (0.8 + 0.4 * noise(x * 0.07 + 2, z * 0.07 + 7)));
      h = Math.max(h, storjSpires(x, z));
    }
    // Under the bridge the ground is cut down below its deck, banked up either side, so it never stands over the road.
    { const B = S.bridge, u = B.at.x - x, v = Math.abs(B.at.z - z);
      if (u < 0 && u > B.z1 && v < B.halfW + 8) h = Math.min(h, spanY(B, u) - 0.2 + Math.max(0, v - B.halfW - 0.5)); }
    // Off the quay's face the sea is deep at once.
    const H = S.harbour, dz = Math.abs(z - S.z);
    if (x > Q.x1 - 0.5 && x < H.x1 && dz < H.half + H.fade) {
      const deep = SEA - S.deep - 1, k = (1 - smooth((dz - H.half) / H.fade)) * (1 - smooth((x - H.x1 + 10) / 10));
      if (deep < h) h += (deep - h) * k;
    }
    return h;
  };
  /** The walked height at (x, z), or null off it: the mouth's floor. */
  const storjPath = (x, z) => inStorjMouth(x, z) ? STORJ.mouth.y : null;
  // Its bridge and side stairs underfoot and in the air, in the bridge's frame (`storjArm`); each answers null, 0 or
  // false away from them.
  const ARM = { u: 0, v: 0 };
  /** (x, z) in the bridge's frame, or null away from it and its stairs. */
  const storjArm = (x, z) => {
    const B = STORJ.bridge, St = STORJ.steps;
    ARM.u = B.at.x - x; ARM.v = B.at.z - z;
    return ARM.u <= B.z0 + 1 && ARM.u >= B.z1 - 1 && Math.abs(ARM.v) <= B.halfW + St.n * St.tread + 1.5 ? ARM : null;
  };
  /** The side stairs at `u` along the bridge, `d` out from its middle line: the tread's top there, null off them. */
  const storjTread = (u, d) => {
    const B = STORJ.bridge, St = STORJ.steps, out = d - B.halfW;
    if (Math.abs(u - St.u) >= St.half || out <= 0 || out >= St.n * St.tread) return null;
    return spanY(B, St.u) * (1 - Math.min(St.n, Math.ceil(out / St.tread)) / St.n);
  };
  /** Whether (u, d) grown by `r` is in a side stair's walls: their top, or null off them. */
  const storjStairWall = (u, d, r) => {
    const B = STORJ.bridge, St = STORJ.steps, out = d - B.halfW, du = Math.abs(u - St.u);
    if (du < St.half - r || du > St.half + 0.62 + r || out <= -r || out >= St.n * St.tread + r) return null;
    return spanY(B, St.u) * (1 - Math.min(St.n, Math.max(1, Math.ceil(out / St.tread))) / St.n) + B.rail;
  };
  const storjSupport = (x, z, feet) => {
    const top = storjBigDie(x, z, 0);
    if (top) return feet >= top - STEP ? top : null;
    if (x > STORJ.dock.quay.x1 || x < STORJ.mouth.x) return null;
    const A = storjArm(x, z);
    if (!A) return null;
    const b = spanSupport(STORJ.bridge, A.v, A.u, feet);
    if (b !== null) return b;
    const t = storjTread(A.u, Math.abs(A.v));
    return t !== null && feet >= t - STEP ? t : null;
  };
  /** A step on foot to (x, z) on the bridge or its stairs: 1 to take it, -1 to refuse it, 0 where they have no say. */
  /** The top of the die of the wall round the plateau a body `r` across at (x, z) is in, or 0 in none: off the ring's
   *  band at once, else in the frame of the slots either side of its bearing. */
  const storjBigDie = (x, z, r) => {
    const K = STORJ.bigDice, h = K.size / 2 + r, dx = x - STORJ.x, dz = z - STORJ.z, d = Math.hypot(dx, dz);
    if (Math.abs(d - K.R) > h * 1.5) return false;
    const at = Math.round(Math.atan2(dz, dx) / (2 * Math.PI) * K.n);
    for (let k = at - 1; k <= at + 1; k++) {
      const die = K.slots[((k % K.n) + K.n) % K.n];
      if (!die) continue;
      const c = Math.cos(die.yaw), s = Math.sin(die.yaw), ex = x - die.x, ez = z - die.z;
      if (Math.abs(ex * c - ez * s) < h && Math.abs(ex * s + ez * c) < h) return die.top;
    }
    return 0;
  };
  const storjWalk = (x, z, feet, r) => {
    const die = storjBigDie(x, z, r);
    if (die && feet < die) return -1;
    if (x > STORJ.dock.quay.x1 || x < STORJ.mouth.x) return 0;
    const A = storjArm(x, z);
    if (!A) return 0;
    const b = spanWalk(STORJ.bridge, A.v, A.u, feet, r);
    if (b !== 0) return b;
    const d = Math.abs(A.v), wall = storjStairWall(A.u, d, r);
    if (wall !== null && wall > feet + STEP) return -1;
    const t = storjTread(A.u, d);
    if (t === null) return 0;
    return t <= feet + STEP && t >= feet - DROP ? 1 : -1;
  };
  /** Whether a body in the air at `y` meets the bridge or its stairs at (x, z). */
  const storjFly = (x, z, y, r) => {
    const die = storjBigDie(x, z, r);
    if (die && y < die) return true;
    if (x > STORJ.dock.quay.x1 || x < STORJ.mouth.x) return false;
    const A = storjArm(x, z);
    if (!A) return false;
    if (spanFly(STORJ.bridge, A.v, A.u, y, r)) return true;
    const d = Math.abs(A.v), wall = storjStairWall(A.u, d, r);
    if (wall !== null && y < wall - 1e-3) return true;
    const t = storjTread(A.u, d);
    return t !== null && y < t - 1e-3;
  };
  /** Whether the point (x, y, z) lies in the bridge's stone. */
  const storjHit = (x, y, z) => { const die = storjBigDie(x, z, 0); if (die && y < die) return true; if (x > STORJ.dock.quay.x1 || x < STORJ.mouth.x) return false; const A = storjArm(x, z); return !!A && spanHit(STORJ.bridge, A.v, y, A.u); };
  /** Whether a walker at (x, z) would climb the mountain: it is flown to, never walked up (the way in under the arch
   *  excepted, but for the stone of its door either side of the door's arch). */
  const storjClimb = (x, z) => x < STORJ.wall.x + 40 && x > STORJ.west && (inStorjMouth(x, z) ? storjDoorAt(x, z) < 0 : storjGate(x, z) || storjSpires(x, z) > STORJ.mouth.y + 1.5);
  // The shoulders. A seeded draw of its own (the Worker reads this layout too): round the peak, each kept on the
  // plateau, under the peak's own crown and out of the mouth's face.
  {
    let seed = 9157;
    const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const S = STORJ, P = S.peak;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + (rand() - 0.5) * 0.3, r = 18 + rand() * 26, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, foot = 9 + rand() * 11;
      if (Math.cos(a) > 0.5 && Math.abs(z - S.z) < S.wall.half + foot) continue;
      if (Math.hypot(x - S.x, z - S.z) > P.spread - foot * 0.6) continue;
      const cone = P.top * Math.pow(Math.max(0, 1 - r / P.foot), P.curve);
      S.spikes.push({ x, z, top: Math.min(P.top * 0.8, cone + 8 + rand() * 14), foot, curve: 1.5 + rand() * 0.4, seed: rand() * 6.283, reach: foot * 1.35 });
    }
    S.spikes.forEach((s, i) => {
      for (let cx = Math.floor((s.x - s.reach) / SPIKE_CELL); cx <= Math.floor((s.x + s.reach) / SPIKE_CELL); cx++) for (let cz = Math.floor((s.z - s.reach) / SPIKE_CELL); cz <= Math.floor((s.z + s.reach) / SPIKE_CELL); cz++) {
        const key = spikeKey(cx, cz);
        if (!spikeCells.has(key)) spikeCells.set(key, []);
        spikeCells.get(key).push(i);
      }
    });
  }
  /** The ground's height, before the terrain rounds it to its blocks: level where a traveller walks, hills rising away
   *  from it to the castle island's shore and its cliff, cut back under the stair, the moat dug out round the castle;
   *  and the islet across the water. */
  const heightAt = (x, z) => {
    // Far to the west there is Cold Storj alone, and the open sea's bed.
    if (x < STORJ.east + 40) return Math.max(storjHeight(x, z), outpostHeight(x, z), SEA - 30);
    const m = moatDist(x, z);
    if (m < 0) return Math.max(MOAT.bed, m * MOAT.bank);
    const d = playDist(x, z);
    let h = 0;
    if (d > 3) h = smooth((d - 3) / 34) * (5.5 + 5 * noise(x * 0.035, z * 0.035)) + smooth((d - 3) / 7) * (noise(x * 0.13 + 7, z * 0.13 + 3) - 0.35) * 1.4;
    // Down to the shore: a beach rising from the waterline, rocks breaking it here and there, steep as a cliff at the
    // north end; the sea bed beyond.
    const c = coastDist(x, z);
    h = Math.min(h, c >= 0 ? SEA + 0.4 + c * ISLAND.beach * (1 + 5 * cliff(z)) * (0.75 + 0.5 * noise(x * 0.09 + 5, z * 0.09 + 11)) : SEA + 0.4 + c * ISLAND.bed);
    // Under the stair and the quay, the cliff is cut back so the steps stand clear of it.
    const ax = Math.abs(x);
    if (z >= STAIRS.z0 && z < QUAY.z1 + 0.6 && ax < (z > QUAY.z0 - 0.4 ? QUAY.halfW : STAIRS.halfW) + 0.6) h = Math.min(h, stairsAt(Math.min(ax, STAIRS.halfW), Math.min(z, QUAY.z1)) - 0.6);
    return Math.max(h, isletHeight(x, z), volcanoHeight(x, z), storjHeight(x, z), shardsHeight(x, z), outpostHeight(x, z));
  };

  // What stands in a walker's way on the level: Frey, Cold Storj's mage and the arches' jambs, [x, z, radius].
  const BLOCKS = [
    FREY_BLOCK, STORJ.mage.at, ...GUARDS.map((g) => [g.x, g.z, g.r]),
    ...archJambs(ARCH), ...archJambs(CITADEL_ARCH), ...BLOCKS_WEST, ...BLOCKS_EAST
  ];
  /** Whether a body `r` across its middle may stand in the castle's yard at (x, z): inside the curtain, clear of the
   *  gatehouse, the corner towers and the keep. */
  const inYard = (x, z, r) => {
    const ax = Math.abs(x);
    if (ax > YARD.half - r || z < CZ - YARD.halfZ + r || z > CZ + YARD.halfZ - r) return false;
    if (z > GATE.back - r && ax < GATE.halfW + r) return false;
    for (let i = 0; i < CASTLE.towers.length; i++) if (Math.hypot(x - CASTLE.towers[i][0], z - CASTLE.towers[i][1]) < CASTLE.tower + 0.3 + r) return false;
    // A tower door's porch stands out of its tower into the yard.
    for (let i = 0; i < TOWER_DOORS.length; i++) {
      const d = TOWER_DOORS[i], ox = x - d.cx, oz = z - d.cz, out = ox * d.dx + oz * d.dz, side = Math.abs(ox * d.dz - oz * d.dx);
      if (out > 0 && out < d.front + r && side < d.frame + r) return false;
    }
    return !inKeep(x, z, r);
  };
  /** Whether a body `r` across its middle may stand on the castle's low ground at (x, z), all of it at y 0: the court,
   *  the abutment, the drawbridge, the gates' passages and the yard. */
  const standable = (x, z, r) => {
    for (let i = 0; i < BLOCKS.length; i++) if (Math.hypot(x - BLOCKS[i][0], z - BLOCKS[i][1]) < BLOCKS[i][2] + r) return false;
    const ax = Math.abs(x);
    if (Math.hypot(x - COURT.x, z - COURT.z) <= COURT.r - r) return true;
    if (ax <= ABUTMENT.deck - r && z <= ABUTMENT.z1 + 1.6 && z >= ABUTMENT.z0 - 0.2) return true;
    if (ax <= LEAF.halfW - 0.3 - r && z <= ABUTMENT.z0 + 0.2 && z >= LEAF.hinge - 0.2) return true;
    if (ax <= GATE.passage - r && z <= LEAF.hinge + 0.2 && z >= GATE.back - 0.6) return true;
    // The west and east gates' passages through the curtain.
    if (ax >= YARD.half - r && ax <= CASTLE.half + 1 && Math.abs(z - WEST.z) <= WEST.half - r) return true;
    return inYard(x, z, r);
  };

  // The lanterns, in the order they are met from the quay: [x, z, kind, turn, base]. A `pier` stands on a parapet's
  // pier at `base` and a `court` one on a post round the court, its arm reaching `turn`, both always lit. The drawbridge's own hang
  // from its rails (keep-models.js), the ferry's from its bow (scene-keep.js).
  const LANTERNS = [], BANNERS = [], ISLET_TORCHES = [];
  {
    const ground = (x, z) => Math.max(SEA, Math.round(heightAt(x, z) / 0.5) * 0.5);
    // The islet has no lanterns: torches stand round the inside of its plateau's edge, clear of the arch and the
    // path's head, and down both sides of the path to the dock (`ISLET_TORCHES`: [x, z, base]).
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, x = ISLET.x + Math.sin(a) * (ISLET.plateau - 1.4), z = ISLET.z + Math.cos(a) * (ISLET.plateau - 1.4);
      if (Math.abs(x - ISLET.x) < 4.2 && (z < ISLET.z || z > ARCH.z - 3)) continue;
      ISLET_TORCHES.push([x, z, ground(x, z)]);
    }
    for (let z = ISLET_PATH.z1 - 0.5; z > ISLET_PATH.z0 + 0.5; z -= 3.6) for (const sx of [-1, 1]) ISLET_TORCHES.push([ISLET.x + sx * (ISLET_PATH.halfW + 0.7), z, ground(ISLET.x + sx * (ISLET_PATH.halfW + 0.7), z)]);
    // A standing banner either side of the top of that path, facing the arch (keep-stall.js `standard`).
    for (const sx of [-1, 1]) { const x = ISLET.x + sx * 3.1, z = ISLET_PATH.z1 + 1.2; BANNERS.push({ x, y: ground(x, z), z, phase: sx > 0 ? 1.7 : 0 }); BLOCKS.push([x, z, 0.3]); }
    // BIG BTC's: down both sides of the path from its dock, before the wall's gate, down both sides of the way from the
    // gate to the cave, and either side of the cave's mouth.
    {
      const V = VOLCANO, C = V.court, W = V.wall, gate = V.cone.x - W.apothem, land = (x, z) => Math.max(SEA, Math.round(volcanoHeight(x, z) / 0.5) * 0.5);
      for (let x = V.dock.quay.x1 + 1.5; x < C.x0; x += 3.6) for (const s of [-1, 1]) ISLET_TORCHES.push([x, V.z + s * 3, land(x, V.z + s * 3)]);
      for (let x = gate + W.half + 2.4; x < V.mouth.x0 - 1; x += 3.6) for (const s of [-1, 1]) ISLET_TORCHES.push([x, V.z + s * 3.4, land(x, V.z + s * 3.4)]);
      for (const [x, z] of [[gate - W.half - W.pillarOut - 1.2, W.gate.half + 1.6], [V.mouth.x0 + 1, V.mouth.half + 1.3]]) for (const s of [-1, 1]) ISLET_TORCHES.push([x, V.z + s * z, land(x, V.z + s * z)]);
    }
    // Shards': down both sides of the way from its dock to the trench, along the trench's rim either side, and either
    // side of the cave's mouth on the plateau over it.
    {
      const S = SHARDS, T = S.trench, land = (x, z) => Math.max(SEA, Math.round(shardsHeight(x, z) / 0.5) * 0.5);
      for (let x = S.dock.quay.x1 + 1.5; x < T.x0 - 1; x += 3.6) for (const s of [-1, 1]) ISLET_TORCHES.push([x, S.z + s * 3, land(x, S.z + s * 3)]);
      for (let x = T.x0 + 1; x < T.court.x1; x += 3.6) for (const s of [-1, 1]) { const z = S.z + s * (x < T.court.x0 ? T.half + 0.9 : T.court.half + 0.9); ISLET_TORCHES.push([x, z, land(x, z)]); }
      for (const s of [-1, 1]) ISLET_TORCHES.push([T.notch.x0 + 1.5, S.z + s * (T.notch.half + 1.6), S.plateau]);
      // Its crystal clusters (keep-models.js `shardsCrystals`): on a sunflower's spiral over its dry ground, clear of
      // the way, the trench, the dock and the torches, each `size`, its lead crystal `tall` over its `base`, and in a
      // walker's way.
      const golden = Math.PI * (3 - Math.sqrt(5)), n = 96, torches = ISLET_TORCHES.length;
      S.clusters = [];
      for (let k = 0; k < n; k++) {
        const at = (S.r - 5) * Math.sqrt((k + 0.5) / n), a = k * golden + (hash2(k, 7) - 0.5) * 0.6, x = S.x + Math.sin(a) * at, z = S.z + Math.cos(a) * at;
        if (shardsHeight(x, z) < SEA + 1.4 || (x < T.notch.x1 + 4 && Math.abs(z - S.z) < 6.5) || (x < S.dock.quay.x1 + 4 && Math.abs(z - S.z) < 15)) continue;
        let clear = true;
        for (let i = 0; i < torches; i++) if (Math.hypot(x - ISLET_TORCHES[i][0], z - ISLET_TORCHES[i][1]) < 2.6) { clear = false; break; }
        if (!clear) continue;
        const size = (0.55 + 1.25 * hash2(k, 13)) * (1.15 - 0.45 * at / S.r);
        S.clusters.push({ x, z, size, seed: k, base: land(x, z), tall: 1.6 + 2.6 * size });
        BLOCKS.push([x, z, 0.25 + 0.3 * size]);
      }
      // Its skeletons' posts (scene-keep.js `SHARDS_SKEL`), `n` spread over its dry ground: candidates on another
      // spiral, kept off the way, the trench, the dock, the clusters and the shore, then each next the one farthest
      // from those chosen, starting nearest the quay, so the island is kept all over, each facing its middle.
      const posts = [], free = [];
      for (let k = 0; k < 240; k++) {
        const at = 8 + (S.r - 14) * Math.sqrt((k + 0.5) / 240), a = k * golden + 1.3, x = S.x + Math.sin(a) * at, z = S.z + Math.cos(a) * at;
        if (shardsDist(x, z) < 6 || shardsHeight(x, z) < SEA + 1.4 || Math.abs(z - S.z) < 5 || (x < S.dock.quay.x1 + 6 && Math.abs(z - S.z) < 16)) continue;
        let clear = true;
        for (const c of S.clusters) if (Math.hypot(x - c.x, z - c.z) < 2.2 + 0.6 * c.size) { clear = false; break; }
        if (clear) free.push({ x, z });
      }
      // The first ten are the white skeletons' (`skeletons`); the last six its stronger enemies' (`foes`), the two between
      // them empty.
      for (let i = 0; i < 18 && free.length; i++) {
        let best = 0, bd = -Infinity;
        for (let j = 0; j < free.length; j++) {
          let d = Infinity;
          for (const q of posts) d = Math.min(d, Math.hypot(free[j].x - q.x, free[j].z - q.z));
          if (!posts.length) d = -Math.hypot(free[j].x - S.way.top, free[j].z - S.z);
          if (d > bd) { bd = d; best = j; }
        }
        const q = free.splice(best, 1)[0];
        posts.push({ x: q.x, z: q.z, y: land(q.x, q.z), yaw: Math.atan2(S.x - q.x, S.z - q.z) });
      }
      S.skeletons = posts.slice(0, 10);
      S.foes = { blues: posts.slice(12, 16), greens: posts.slice(16, 18), goblins: [], oogas: [] };
      // Its blue Ooga (keep-foes-sim.js `blueooga`), on the open ground beside the way in from the dock, short of the
      // trench, facing whoever comes up it.
      { const x = T.x0 - 2.5, z = S.z + 4; S.foes.oogas.push({ x, z, y: land(x, z), yaw: -Math.PI / 2, aggro: 16, eager: true }); }
      // Its two goblin sorcerers roam its outside, one over each half either side of the way (a post's `patrol`,
      // walked back and forth, keep-foes-sim.js `patrolStep`): points round an arc `ROAM` of the way out, kept off the
      // trench, the dock, the shore and the clusters, the post the route's middle, and its chase reaching along it.
      const ROAM = 0.58, ARC = 1.25, STEPS = 16;
      for (const mid of [0, Math.PI]) {
        const patrol = [];
        for (let k = 0; k <= STEPS; k++) {
          const a = mid - ARC + (2 * ARC * k) / STEPS, at = S.r * ROAM, x = S.x + Math.sin(a) * at, z = S.z + Math.cos(a) * at;
          if (shardsDist(x, z) < 6 || shardsHeight(x, z) < SEA + 1.4 || Math.abs(z - S.z) < 5 || (x < S.dock.quay.x1 + 6 && Math.abs(z - S.z) < 16)) continue;
          let clear = true;
          for (const c of S.clusters) if (Math.hypot(x - c.x, z - c.z) < 2.6 + 0.6 * c.size) { clear = false; break; }
          if (clear) patrol.push([x, z, land(x, z)]);
        }
        const m = patrol.length >> 1, [x, z, y] = patrol[m], [nx, nz] = patrol[Math.min(m + 1, patrol.length - 1)];
        S.foes.goblins.push({ x, z, y, yaw: Math.atan2(nx - x, nz - z), patrol, aggro: 18, leash: 60 });
      }
    }
    for (const [x, z] of ISLET_TORCHES) BLOCKS.push([x, z, 0.22]);
    for (const s of [-1, 1]) LANTERNS.push([s * (QUAY.halfW - 0.3), QUAY.z1 - 0.4, "pier", 0, QUAY.y]);
    for (const z of [STAIRS.b0 - 1, STAIRS.z0 + 0.4]) for (const s of [-1, 1]) LANTERNS.push([s * (STAIRS.halfW - 0.25), z, "pier", 0, stairsAt(0, z)]);
    for (const [x, z] of [[-9.6, 5.5], [9.6, 5.5], [-8.6, -5.6], [8.6, -5.6]]) LANTERNS.push([x, z, "court", x > 0 ? -Math.PI / 2 : Math.PI / 2, 0]);
    for (const z of [ABUTMENT.z1 - 0.5, ABUTMENT.z0 + 0.5]) for (const s of [-1, 1]) LANTERNS.push([s * (ABUTMENT.halfW - 0.3), z, "pier", 0, 0]);
    // The shipyard's posts: down the quay's east edge either side of the stair's foot, and past the ends of its two halls, and out along the longships' pier.
    for (const z of [-99.4, -56.6, -43.4, -0.6]) LANTERNS.push([SHIPYARD.quay.x1 - 0.6, z, "post", -Math.PI / 2, SHIPYARD.y]);
    for (const x of [-156, -173]) LANTERNS.push([x, SHIPYARD.piers[0].z1 - 0.3, "post", Math.PI, SHIPYARD.y]);
    // The volcano island's dock: two posts on its quay's landward edge, their arms out over the quay.
    for (const s of [-1, 1]) LANTERNS.push([VOLCANO.dock.quay.x1 - 0.6, VOLCANO.z + s * 8.5, "post", -Math.PI / 2, VOLCANO.dock.y]);
    // Shards' dock: two posts on its quay's landward edge, their arms out over the quay.
    for (const s of [-1, 1]) LANTERNS.push([SHARDS.dock.quay.x1 - 0.6, SHARDS.z + s * 8.5, "post", -Math.PI / 2, SHARDS.dock.y]);
    // Outpost Island's: either side of each bridge's foot on its cross, their arms over the bridge, and at each pier's end.
    for (const a of OUTPOST.arms) {
      const D = OUTPOST.dock, at = (u, v) => [a.gx + a.dx * u + a.nx * v, a.gz + a.dz * u + a.nz * v], turn = Math.atan2(-a.dx, -a.dz);
      for (const s of [-1, 1]) { const [x, z] = at(D.at + 0.6, s * (OUTPOST.bridge.halfW + 1.2)); LANTERNS.push([x, z, "post", turn, D.y]); }
      for (const s of [-1, 1]) { const [x, z] = at(D.at + D.w + D.pier.len - 0.5, s * (D.pier.half - 0.35)); LANTERNS.push([x, z, "post", turn, D.y]); }
    }
    // And Cold Storj's: either side of its bridge's foot on the quay, their arms over the bridge, and either side of
    // the foot of each of its side stairs, their arms over the stair.
    {
      const B = STORJ.bridge, St = STORJ.steps, foot = B.halfW + St.n * St.tread + 0.6;
      for (const s of [-1, 1]) LANTERNS.push([B.at.x - B.z1 + 0.6, B.at.z + s * (B.halfW + 1.2), "post", -Math.PI / 2, STORJ.dock.y]);
      for (const s of [-1, 1]) for (const e of [-1, 1]) LANTERNS.push([B.at.x - St.u - e * (St.half + 1), B.at.z + s * foot, "post", e * Math.PI / 2, storjHeight(B.at.x - St.u - e * (St.half + 1), B.at.z + s * foot)]);
    }
    // The level sign: its boards across the middle, and its two posts.
    { const s = LEVEL_SIGN, cx = Math.cos(s.yaw), sz = -Math.sin(s.yaw);
      BLOCKS.push([s.x, s.z, 0.5], [s.x + cx * s.posts, s.z + sz * s.posts, 0.25], [s.x - cx * s.posts, s.z - sz * s.posts, 0.25]); }
    // A post standing on walked ground is in a walker's way, and so is a pier standing on the stair's or the quay's deck.
    for (const [x, z, kind, , base] of LANTERNS) if (kind !== "pier") BLOCKS.push([x, z, 0.24]); else if (base < 0) BLOCKS.push([x, z, 0.4]);
  }

  // ---------- the ground and the air, for a jetpack ----------
  // How high a walker steps up and down on foot, and under what height a body counts as on the ground among the castle's
  // low things (the yard, the gate's passage, the posts by the way); how far under the water a body stands before the
  // shore takes it back.
  const STEP = 0.6, DROP = 1.3, LOW = 3, SINK = 1.4, TERRAIN_UNIT = 0.5;
  // The castle's stone as a flier meets it, to a porch's roof and the slates of every spire: the towers' (over a
  // tower's walk), the gatehouse's turrets', the keep's and its bartizans'. Each is keep-models.js `cone`: `foot` up
  // to its eaves, `eaves` out, `tall` over them and flared by `flare`.
  const SPIRES = {
    tower: { foot: GALLERY.height + GALLERY.ceil, eaves: CASTLE.tower + 0.6, tall: 11.6, flare: 1.2 },
    turret: { foot: GATE.turretHeight, eaves: GATE.turret + 0.4, tall: 10.5, flare: 1.2 },
    bartizan: { foot: KEEP.bartizanFoot + 7.5, eaves: 1.65, tall: 8.6, flare: 1.2 },
    keep: { foot: KEEP.roof + KEEP.arcade, eaves: KEEP.r + 1.5, tall: KEEP.spire, flare: 1.25 }
  };
  // The bartizans' merlons stand in a ring round their spires, from `in` out, their heads `top` up.
  const MERLONS = { in: 1.75, top: KEEP.bartizanFoot + 10.5 };
  /** The height of spire `S`'s slates `d` out from its middle. */
  const spireTop = (S, d) => S.foot + S.tall * (1 - Math.min(1, Math.max(0, d) / S.eaves) ** (1 / S.flare));
  /** The top of a bartizan within `r` of (x, z) on the keep whose middle is `c`, or -Infinity off them. */
  const bartizanTop = (x, z, r = 0, c = KEEP) => {
    for (let i = 0; i < KEEP.bartizans.length; i++) {
      const a = KEEP.bartizans[i], d = Math.hypot(x - c.x - Math.cos(a) * KEEP.bartizan, z - c.z - Math.sin(a) * KEEP.bartizan);
      if (d < KEEP.br + 0.3 + r) return Math.max(spireTop(SPIRES.bartizan, d - r), d + r > MERLONS.in ? MERLONS.top : 0);
    }
    return -Infinity;
  };
  /** The bartizan's roof a body with its feet at `feet` stands on at (x, z), over the balcony it hangs above, or the
   *  keep's slates where they come down over it; null off it. */
  const bartizanAt = (x, z, feet, c = KEEP) => {
    let top = bartizanTop(x, z, 0, c);
    if (top > 0 && inKeep(x, z, 0, c)) top = Math.max(top, spireTop(SPIRES.keep, Math.hypot(x - c.x, z - c.z)));
    return top > 0 && feet >= top - STEP ? top : null;
  };
  /** Whether the sea stands over the ground at (x, z), out past either island's shore. */
  const seaAt = (x, z) => heightAt(x, z) < SEA + 0.25;
  /** The top of the terrain's blocks at (x, z): the sea's surface where it stands, else the ground a block over it. */
  const terrainTop = (x, z) => {
    const u = TERRAIN_UNIT, n = Math.round((BOUNDS.high - BOUNDS.low) / u), sea = Math.round((SEA - BOUNDS.low) / u);
    if (seaAt(x, z)) return BOUNDS.low + sea * u;
    return BOUNDS.low + Math.max(sea + 1, Math.min(n, Math.round((heightAt(x, z) - BOUNDS.low) / u))) * u;
  };
  /** The top of the land at (x, z): the terrain's blocks, or, where the volcano's cone stands over their cap, the top
   *  of the cone's own block there. */
  const landTop = (x, z) => {
    // Cold Storj is a smooth mesh over blocks of sea bed alone: the mouth's floor and its own ground.
    if (x < STORJ.east && x > STORJ.west) {
      const path = storjPath(x, z);
      if (path !== null) return path;
      if (storjCoast(x, z) > 0) return storjHeight(x, z);
    }
    const top = terrainTop(x, z);
    if (top < BOUNDS.high) return top;
    const G = VOLCANO.cone.grid, u = VOLCANO.cone.unit, h = volcanoHeight(G.x0 + (Math.floor((x - G.x0) / u) + 0.5) * u, G.z0 + (Math.floor((z - G.z0) / u) + 0.5) * u);
    return h >= VOLCANO.cone.base ? Math.round(h) : top;
  };
  /** Whether a body with its feet at `feet` stands in lava at (x, z): a stream's channel, or the crater's lake. */
  const lavaAt = (x, z, feet) => {
    if (x < VOLCANO.x - VOLCANO.r - 2) return false;
    const s = lavaStream(x, z);
    return s !== 0 && !seaAt(x, z) && feet < landTop(x, z) + 0.6;
  };
  /** Which cave a walker at (x, z) has gone in under the mouth of far enough to go underground (`cave` under the
   *  volcano, `shards` under Shards' lintel, `storj-0` down into Cold Storj), or null. */
  const caveAt = (x, z) => {
    if (x > VOLCANO.mouth.enter && inVolcanoMouth(x, z)) return "cave";
    if (x > SHARDS.mouth.enter && inShardsNotch(x, z)) return "shards";
    if (x < STORJ.east && storjCaveAt(x, z) === 0) return "storj-0";
    return null;
  };
  /** The underside of the cave mouth's arch over (x, z), where the cone stands over it, or Infinity. */
  const mouthArch = (x, z) => {
    if (!inVolcanoMouth(x, z)) return Infinity;
    const M = VOLCANO.mouth, k = (z - VOLCANO.z) / M.half, arch = M.spring + M.rise * Math.sqrt(Math.max(0, 1 - k * k));
    return volcanoHeight(x, z, true) >= arch + 1 ? arch : Infinity;
  };
  /** Whether (x, z), grown by `r`, lies on the castle's own ground: inside its curtain, or in a tower, the gatehouse or
   *  one of its turrets. */
  const inWard = (x, z, r = 0) => {
    const ax = Math.abs(x);
    if (ax <= CASTLE.half + r && Math.abs(z - CZ) <= CASTLE.halfZ + r) return true;
    if (ax <= GATE.halfW + r && z <= GATE.front + r && z >= GATE.back - r) return true;
    if (Math.hypot(ax - GATE.turretX, z - GATE.turretZ) < GATE.turret + r) return true;
    for (let i = 0; i < CASTLE.towers.length; i++) if (Math.hypot(x - CASTLE.towers[i][0], z - CASTLE.towers[i][1]) < CASTLE.tower + 0.45 + r) return true;
    return false;
  };
  /** The top of whatever of the castle's stone stands within `r` of (x, z), 0 over the yard's open floor. A spire is as
   *  high as its slates `up` nearer its middle: `r` for a flier, and 0 for a walker, who climbs them underfoot. */
  const wardTop = (x, z, r = 0, keep = true, up = r) => {
    const ax = Math.abs(x), dz = Math.abs(z - CZ);
    let top = 0;
    if (ax <= CASTLE.half + r && dz <= CASTLE.halfZ + r && (ax >= CASTLE.half - CASTLE.wall - r || dz >= CASTLE.halfZ - CASTLE.wall - r)) top = CASTLE.walk;
    if (ax <= GATE.halfW + r && z <= GATE.front + r && z >= GATE.back - r) top = Math.max(top, GATE.height);
    const turret = Math.hypot(ax - GATE.turretX, z - GATE.turretZ);
    if (turret < GATE.turret + r) top = Math.max(top, spireTop(SPIRES.turret, turret - up));
    for (let i = 0; i < CASTLE.towers.length; i++) {
      const t = CASTLE.towers[i], d = Math.hypot(x - t[0], z - t[1]);
      if (d < CASTLE.tower + 0.45 + r) top = Math.max(top, CASTLE.towerWalk[t[2]] + spireTop(SPIRES.tower, d - up));
    }
    if (keep && inKeep(x, z, r)) top = Math.max(top, spireTop(SPIRES.keep, Math.hypot(x - KEEP.x, z - KEEP.z) - up));
    if (keep) top = Math.max(top, bartizanTop(x, z, r));
    for (let i = 0; i < TOWER_DOORS.length; i++) {
      const d = TOWER_DOORS[i], ox = x - d.cx, oz = z - d.cz, out = ox * d.dx + oz * d.dz;
      if (out > 0 && out < d.front + r && Math.abs(ox * d.dz - oz * d.dx) < d.frame + r) top = Math.max(top, 6.3);
    }
    return top;
  };
  /** The floor of the balcony a body with its feet at `feet` stands over at (x, z), its middle out on the ring past
   *  the keep's face, or null off them. */
  // Each of these takes the keep's middle as `c`: the castle's, or Outpost Island's (`OUTPOST_KEEP`), whose arches
  // are shut.
  const balconyAt = (x, z, feet, c = KEEP) => {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < KEEP.r - 0.05 || d > BALCONY.outer) return null;
    for (let i = BALCONY.floors.length - 1; i >= 0; i--) if (feet >= BALCONY.floors[i] - STEP) return BALCONY.floors[i];
    return null;
  };
  /** Whether a body `r` across, its feet at `feet`, may stand at (x, z) on the balcony at `floor`: off its parapet,
   *  and off the keep's face but where one of its level's arches opens. */
  const balconyClear = (x, z, feet, r, floor, c = KEEP) => {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d + r > BALCONY.outer - BALCONY.railW && feet < floor + BALCONY.rail) return false;
    if (d - r >= KEEP.r) return true;
    if (c !== KEEP && floor !== KEEP.roof) return false;
    const level = arcadeAt(feet);
    return !!level && level.floor === floor && arcadeTop(Math.atan2(dz, dx), d, r, level.arches) > 0;
  };
  /** Whether a body `r` across in the air at `y` meets a balcony at (x, z): the underside of its deck (a body `HEAD`
   *  tall rising into it), its parapet, or a bartizan over the top one. */
  const HEAD = 2.4;
  const balconyBlocks = (x, z, y, r, c = KEEP) => {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d - r > BALCONY.outer || d + r < KEEP.r) return false;
    for (let i = 0; i < BALCONY.floors.length; i++) {
      const f = BALCONY.floors[i];
      if (y > f - BALCONY.deck - HEAD && y < f - 0.02) return true;
      if (y < f + BALCONY.rail && y >= f - 0.02 && d + r > BALCONY.outer - BALCONY.railW) return true;
    }
    return y + HEAD > KEEP.bartizanFoot && y < bartizanTop(x, z, r, c);
  };
  // ---------- the west bridge and the shipyard, underfoot and in the air ----------
  /** Whether (x, z), grown by `pad`, lies on or beside the way out of the west gate: the bridge and its stair. */
  // East or west alike, by folding x onto the west's.
  const westAt = (px, z, pad = 0, x = fold(px)) => x <= WEST_BRIDGE.x0 + pad && x >= WEST_STAIR.x1 - pad && Math.abs(z - WEST_BRIDGE.z) <= WEST_BRIDGE.pillarZ + WEST_BRIDGE.pillarR + pad;
  /** The top of the way's parapet at (x, z) grown by `r`, or of a pillar standing there (from the ground up), or
   *  null off both. */
  const bridgeRail = (px, z, r = 0) => {
    const B = WEST_BRIDGE, dz = Math.abs(z - B.z), x = fold(px);
    if (x > B.x0 + r || x < WEST_STAIR.x1 - r || dz < B.half - r || dz > B.pillarZ + B.pillarR + r) return null;
    if (dz >= B.pillarZ - B.pillarR - r) for (let i = 0; i < B.pillars.length; i++) if (Math.abs(x - B.pillars[i]) <= B.pillarR + r) return bridgeY(B.pillars[i]) + B.rail + B.pillar;
    return dz <= B.halfW + r ? wayY(Math.min(x, B.x0)) + B.rail : null;
  };
  /** What the way gives a body's feet at `feet` to stand on at (x, z): its deck or a parapet's top from above, null
   *  from under its arches or off it. */
  const westSupport = (px, z, feet) => {
    const B = WEST_BRIDGE, x = fold(px);
    if (x > B.x0 || x < WEST_STAIR.x1 || Math.abs(z - B.z) > B.pillarZ + B.pillarR) return null;
    const rail = bridgeRail(x, z);
    if (rail !== null && feet >= rail - STEP) return rail;
    if (Math.abs(z - B.z) > B.halfW) return null;
    const deck = wayY(x);
    return feet >= deck - STEP || bridgeSoffit(x) === -Infinity ? deck : null;
  };
  /** A step on foot to (x, z) by a body `r` across with its feet at `feet`, as the way sees it: 1 along its deck, -1
   *  into its parapets, its pillars, a pier or too low an arch, 0 where it has no say. */
  const westWalk = (px, z, feet, r) => {
    const B = WEST_BRIDGE, dz = Math.abs(z - B.z), x = fold(px);
    if (x > B.x0 + r || x < WEST_STAIR.x1 - r || dz > B.pillarZ + B.pillarR + r) return 0;
    const deck = wayY(Math.min(x, B.x0)), rail = bridgeRail(x, z, r);
    if (feet > deck - B.thick) {
      if (rail !== null && rail > feet + STEP) return -1;
      if (dz > B.halfW) return 0;
      const g = rail !== null ? rail : deck;
      return g <= feet + STEP && g >= feet - DROP ? 1 : -1;
    }
    if (rail !== null && rail > deck + B.rail + 1) return -1;
    if (dz > B.halfW + r) return 0;
    return Math.min(bridgeSoffit(x - r), bridgeSoffit(x), bridgeSoffit(x + r)) < feet + 2 ? -1 : 0;
  };
  /** Whether a body `r` across in the air at `y` meets the way at (x, z): a pillar, a parapet, a pier, or the
   *  underside of its deck (a body `HEAD` tall rising into an arch). */
  const westFly = (px, z, y, r) => {
    const B = WEST_BRIDGE, dz = Math.abs(z - B.z), x = fold(px);
    if (x > B.x0 + r || x < WEST_STAIR.x1 - r || dz > B.pillarZ + B.pillarR + r) return false;
    const deck = wayY(Math.min(x, B.x0)), rail = bridgeRail(x, z, r);
    if (rail !== null && rail > deck + B.rail + 1) return y < rail - 1e-3;
    if (dz > B.halfW + r) return false;
    if (y >= deck - 1e-3) return rail !== null && y < rail - 1e-3;
    return y + HEAD > Math.min(bridgeSoffit(x - r), bridgeSoffit(x), bridgeSoffit(x + r));
  };
  // ---------- BIG BTC's wall, underfoot and in the air ----------
  /** Whether (x, z), grown by `pad`, lies on or beside BIG BTC's wall, its pillars or its stairs. */
  const bigBtcAt = (x, z, pad = 0) => {
    const W = VOLCANO.wall, far = W.apothem / Math.cos(Math.PI / 8) + W.half + W.pillarOut + pad;
    if (Math.abs(x - VOLCANO.cone.x) > far || Math.abs(z - VOLCANO.cone.z) > far) return false;
    const P = wallPlace(x, z);
    return P.v <= W.half + W.pillarOut + pad && P.v >= -W.half - W.stair.wide - pad;
  };
  /** How far along its stair the place `P` is, from the stair's foot at `from` rising away from the gate, on the
   *  sides either side of the gate's; null on any other side. */
  const stairAlong = (P) => P.k === 1 ? P.u : P.k === 7 ? -P.u : null;
  /** The stair's tread under the place `P` (beside the wall's inner face), its landing at the walk's height, or null
   *  off the stair. */
  const stairTread = (P) => {
    const W = VOLCANO.wall, S = W.stair, w = stairAlong(P);
    if (w === null || w < S.from || w > S.to + S.landing || P.v >= -W.half || P.v < -W.half - S.wide) return null;
    return w >= S.to ? W.top : W.y + Math.min(S.treads, Math.floor((w - S.from) / S.tread) + 1) * S.rise;
  };
  /** The top of what stands over the walk at the place `P`, grown by `r`: a pillar, or a parapet (the inner one left
   *  open at each stair's landing); null between the parapets. */
  const wallRail = (P, r = 0) => {
    const W = VOLCANO.wall, S = W.stair;
    if (P.v > W.half - W.railW - r && P.v <= W.half + W.pillarOut + r) for (let i = 0; i < W.pillars.length; i++) if (Math.abs(P.u - W.pillars[i]) <= W.pillarR + r) return W.top + W.rail + W.pillar;
    if (P.v > W.half + r || P.v < -W.half - r) return null;
    if (P.v > W.half - W.railW - r) return W.top + W.rail;
    if (P.v >= -W.half + W.railW + r) return null;
    const w = stairAlong(P);
    return w !== null && w > S.to + r * 0.5 && w < S.to + S.landing - S.rail - r * 0.5 ? null : W.top + W.rail;
  };
  /** How high the gate stands open over the place `P`, a body `r` across: its soffit, or -Infinity in the stone. */
  const gateTop = (P, r = 0) => P.k === 0 && Math.abs(P.v) <= VOLCANO.wall.half + r ? VOLCANO.wall.y + archTop(VOLCANO.wall.gate.half, VOLCANO.wall.gate.spring, Math.abs(P.u) + r) : -Infinity;
  /** What the wall gives a body's feet at `feet` to stand on at (x, z): its walk, a parapet's or a pillar's top, a
   *  stair's tread; null off it and in its gate. */
  const bigBtcSupport = (x, z, feet) => {
    if (!bigBtcAt(x, z)) return null;
    const W = VOLCANO.wall, P = WALL_AT;
    if (P.v < -W.half) return stairTread(P);
    const rail = wallRail(P);
    if (rail !== null && feet >= rail - STEP) return rail;
    if (P.v > W.half) return null;
    return feet >= W.top - STEP || gateTop(P) === -Infinity ? W.top : null;
  };
  /** A step on foot to (x, z) by a body `r` across with its feet at `feet`, as the wall sees it: 1 along its walk or
   *  up a stair, -1 into its stone, a parapet or a pillar, 0 where it has no say (the gate's passage among them). */
  const bigBtcWalk = (x, z, feet, r) => {
    if (!bigBtcAt(x, z, r)) return 0;
    const W = VOLCANO.wall, P = WALL_AT, tread = stairTread(P);
    if (tread !== null) {
      // Up the stair a tread at a time, kept on it by the rail along its open edge.
      if (P.v < -W.half - W.stair.wide + W.stair.rail + r * 0.5 && feet > W.y + STEP) return -1;
      return tread <= feet + STEP && tread >= feet - DROP ? 1 : -1;
    }
    if (feet > W.top - 2) {
      if (P.v < -W.half || P.v > W.half + W.pillarOut) return 0;
      const rail = wallRail(P, r);
      if (rail !== null && rail > feet + STEP) return -1;
      if (P.v > W.half) return 0;
      const g = rail !== null ? rail : W.top;
      return g <= feet + STEP && g >= feet - DROP ? 1 : -1;
    }
    const rail = wallRail(P, r);
    if (rail !== null && rail > W.top + W.rail + 1) return -1;
    if (P.v > W.half + r || P.v < -W.half - r) return 0;
    return gateTop(P, r) < feet + 2 ? -1 : 0;
  };
  /** Whether a body `r` across in the air at `y` meets the wall at (x, z): its stone, a parapet, a pillar, a stair, or
   *  the gate's soffit (a body `HEAD` tall rising into it). */
  const bigBtcFly = (x, z, y, r) => {
    if (!bigBtcAt(x, z, r)) return false;
    const W = VOLCANO.wall, P = WALL_AT, rail = wallRail(P, r);
    if (rail !== null && rail > W.top + W.rail + 1) return y < rail - 1e-3;
    if (P.v > W.half + r) return false;
    if (P.v < -W.half - r) { const tread = stairTread(P); return tread !== null && y < tread - 1e-3; }
    if (y >= W.top - 1e-3) return rail !== null && y < rail - 1e-3;
    return y + HEAD > gateTop(P, r);
  };
  /** Whether the point (x, y, z) lies in the wall's stone or under a stair's treads. */
  const bigBtcHit = (x, y, z) => {
    if (!bigBtcAt(x, z)) return false;
    const W = VOLCANO.wall, P = WALL_AT;
    if (P.v > W.half) return false;
    if (P.v < -W.half) { const tread = stairTread(P); return tread !== null && y <= tread; }
    return y <= W.top && y >= gateTop(P);
  };
  /** The wall's walk or a stair's tread over (x, z) for the view to keep above, or null off both; and the gate's
   *  soffit there, -Infinity out of its passage. */
  const bigBtcWalkY = (x, z) => { if (!bigBtcAt(x, z)) return null; return WALL_AT.v > VOLCANO.wall.half ? null : WALL_AT.v < -VOLCANO.wall.half ? stairTread(WALL_AT) : VOLCANO.wall.top; };
  const bigBtcSoffit = (x, z) => bigBtcAt(x, z) ? gateTop(WALL_AT) : -Infinity;
  /** Of the two halls over the water, the Armory or the shipwright's, the one on z's side of the bridge. */
  const hallOver = (z) => z > WEST.z ? ARMS : STALL;
  /** How high its canopy stands over (x, z), or -Infinity off it. */
  const stallRoof = (x, z) => {
    const STALL = hallOver(z), d = x - STALL.x0;
    if (d < -STALL.over || d > STALL.deep + 0.4 || Math.abs(z - STALL.mz) > STALL.half + 0.4) return -Infinity;
    return STALL.y + (d < STALL.browAt ? STALL.eave + (STALL.brow - STALL.eave) * (d + STALL.over) / (STALL.browAt + STALL.over) : d < STALL.ridgeAt ? STALL.brow + (STALL.ridge - STALL.brow) * (d - STALL.browAt) / (STALL.ridgeAt - STALL.browAt) : STALL.ridge + (STALL.back - STALL.ridge) * (d - STALL.ridgeAt) / (STALL.deep + 0.4 - STALL.ridgeAt));
  };
  /** Whether a body `r` across at (x, z) stands in one's walls or a post of its front. */
  const stallWall = (x, z, r) => {
    const STALL = hallOver(z), d = x - STALL.x0, u = z - STALL.mz, a = Math.abs(u);
    if (d < -r || d > STALL.deep + r || a > STALL.half + r) return false;
    if (d > STALL.deep - STALL.wall - r || (a > STALL.half - STALL.wall - r && d > STALL.postAt)) return true;
    for (let i = 0; i < STALL.posts.length; i++) { const p = STALL.posts[i], w = p[1] + r; if (Math.abs(u - p[0]) < w && Math.abs(d - STALL.postAt) < w) return true; }
    return false;
  };
  /** And whether it stands in its counter. */
  const stallCounter = (x, z, r) => { const STALL = hallOver(z), C = STALL.counter, d = x - STALL.x0; return Math.abs(z - STALL.mz) < C.half + r && d > C.d0 - r && d < C.d1 + r; };
  /** And whether it meets the board over the front that names the hall, its feet at `y`. */
  const stallName = (x, z, y, r) => { const STALL = hallOver(z), N = STALL.name; return Math.abs(z - STALL.mz) < N.half + 0.3 + r && Math.abs(x - STALL.x0 - N.d) < 0.3 + r && y < STALL.y + N.top + 0.2 && y > STALL.y + STALL.eave; };
  /** Whether a body `r` across in the air at `y` meets it at (x, z): its walls, its posts, its name, or its canopy from either side. */
  const stallFly = (x, z, y, r) => {
    if (stallName(x, z, y, r)) return true;
    const top = stallRoof(x, z);
    if (top === -Infinity || y >= top - 1e-3) return false;
    return stallWall(x, z, r) || y + HEAD > top - 0.3 || (y < STALL.y + 1.2 && stallCounter(x, z, r));
  };
  /** Whether the point (x, y, z) lies in either way's stone or in a hall, for whatever flies into them. */
  const westHit = (x, y, z) => {
    if (bigBtcHit(x, y, z) || outpostHit(x, y, z) || storjHit(x, y, z)) return true;
    const B = WEST_BRIDGE, fx = fold(x);
    if (fx <= B.x0 && fx >= WEST_STAIR.x1 && Math.abs(z - B.z) <= B.halfW && y <= wayY(fx) && y >= bridgeSoffit(fx)) return true;
    const over = stallRoof(x, z);
    if (stallName(x, z, y, 0)) return true;
    return over !== -Infinity && y >= STALL.y && y <= over && (y > over - 0.35 || stallWall(x, z, 0) || (y < STALL.y + 1.2 && stallCounter(x, z, 0)));
  };
  // The shipyard's low decks, each a rectangle `y` up (or sloping along z from `y` at `from` to `y1` at `to`): the ramp
  // and the brow first, since they stand on the quay.
  const DECKS = [];
  {
    const Y = SHIPYARD.y, R = SHIPYARD.ramp, top = SEA + GALLEON.afloat;
    DECKS.push({ ...R, y: Y, y1: top, from: R.z0, to: R.z1 }, { ...SHIPYARD.brow, y: top }, { ...SHIPYARD.quay, y: Y }, { ...SHIPYARD.stall, y: Y }, { ...SHIPYARD.arms, y: Y });
    for (const d of [...SHIPYARD.piers, ...SHIPYARD.planks]) DECKS.push({ ...d, y: Y });
    // And the Armory's quay and piers, at the same height.
    for (const d of [ARMORY.quay, ...ARMORY.piers, ...ARMORY.planks]) DECKS.push({ ...d, y: ARMORY.y });
    // And the volcano island's quay and pier, and Cold Storj's.
    for (const d of [VOLCANO.dock.quay, VOLCANO.dock.pier]) DECKS.push({ ...d, y: VOLCANO.dock.y });
    for (const d of [SHARDS.dock.quay, SHARDS.dock.pier]) DECKS.push({ ...d, y: SHARDS.dock.y });
    for (const d of OUTPOST.decks) DECKS.push({ ...d, y: OUTPOST.dock.y });
    for (const d of FAR_PLANKS) DECKS.push({ y: DOCK.y, ...d });
    DECKS.push({ ...STORJ.dock.quay, y: STORJ.dock.y });
  }
  /** The deck of the shipyard or the Armory under (x, z), each grown by `pad`, or null off them all. */
  const shipyardDeck = (x, z, pad = 0) => {
    if (Math.abs(x) < -SHIPYARD.stall.x1 - pad) return null;
    for (let i = 0; i < DECKS.length; i++) {
      const d = DECKS[i];
      if (x >= d.x0 - pad && x <= d.x1 + pad && z >= d.z0 - pad && z <= d.z1 + pad) return d.y1 === undefined ? d.y : d.y + (d.y1 - d.y) * clamp01((z - d.from) / (d.to - d.from));
    }
    return null;
  };
  /** The top of a ship's deck under (x, z) grown by `r`, over the sea, where each now lies, or null off them all. */
  const deckTop = (g, x, z, r) => {
    const dx = x - g.x, dz = z - g.z;
    if (dx * dx + dz * dz > (g.bow + r + 1) * (g.bow + r + 1)) return null;
    const sn = Math.sin(g.yaw), cs = Math.cos(g.yaw), a = dx * sn + dz * cs, c = dx * cs - dz * sn, at = Math.min(g.bow - 0.3, Math.max(-g.bow + 0.3, a)), half = shipHalf(g, at);
    if (a > g.bow + r || a < -g.bow - r || Math.abs(c) > half + r) return null;
    return SEA + deckHeight(g, at, c);
  };
  // A ship's column at (x, z) as a body of radius `r` meets it (`shipLevels`): its open intervals, each [floor, ceiling]
  // in the land's heights (`LEVELS`, a fixed scratch), how many, or -1 off every ship. A longship's is her deck and the
  // air over it; the galleon's over her gun deck is that deck under her main deck as well, and in her hatch the ramp
  // down and the air over it.
  const LEVELS = [0, 0, 0, 0];
  const levelsOf = (g, x, z, r) => {
    const dx = x - g.x, dz = z - g.z;
    if (dx * dx + dz * dz > (g.bow + r + 1) * (g.bow + r + 1)) return -1;
    const sn = Math.sin(g.yaw), cs = Math.cos(g.yaw), a = dx * sn + dz * cs, c = dx * cs - dz * sn, at = Math.min(g.bow - 0.3, Math.max(-g.bow + 0.3, a)), half = shipHalf(g, at);
    if (a > g.bow + r || a < -g.bow - r || Math.abs(c) > half + r) return -1;
    const s = g.scale;
    if (g.kind !== "galleon") { LEVELS[0] = SEA + deckHeight(g, at, c); LEVELS[1] = Infinity; return 1; }
    const am = at / s, cm = c / s, rm = r / s, D = GALLEON.gunDeck;
    if (inHatch(am, cm, rm)) { LEVELS[0] = SEA + hatchFloor(am) * s; LEVELS[1] = Infinity; return 1; }
    const top = SEA + galleonTop(am, cm) * s;
    if (inGunDeck(am, cm, rm)) { LEVELS[0] = SEA + D.floor * s; LEVELS[1] = SEA + D.ceil * s; LEVELS[2] = top; LEVELS[3] = Infinity; return 2; }
    LEVELS[0] = top; LEVELS[1] = Infinity;
    return 1;
  };
  const shipLevels = (x, z, r = 0) => {
    for (let i = 0; i < SHIPS.length; i++) { const n = levelsOf(SHIPS[i], x, z, r); if (n >= 0) return n; }
    for (let i = 0; i < INSTANCES.length; i++) { if (INSTANCES[i].z > PARKED) continue; const n = levelsOf(INSTANCES[i], x, z, r); if (n >= 0) return n; }
    return -1;
  };
  /** The ceiling over feet at `feet` aboard a ship at (x, z) (her main deck over her gun deck), else Infinity. */
  const shipCeiling = (x, z, feet) => {
    const n = shipLevels(x, z, 0);
    for (let i = 0; i < n; i++) if (feet >= LEVELS[2 * i] - STEP && feet < LEVELS[2 * i + 1]) return LEVELS[2 * i + 1];
    return Infinity;
  };
  // `afloat`: of those not going under (`under`, scene-keep.js) alone.
  const shipTop = (x, z, r = 0, afloat = false) => {
    for (let i = 0; i < SHIPS.length; i++) { if (afloat && SHIPS[i].under) continue; const top = deckTop(SHIPS[i], x, z, r); if (top !== null) return top; }
    for (let i = 0; i < INSTANCES.length; i++) { if (INSTANCES[i].z > PARKED || afloat && INSTANCES[i].under) continue; const top = deckTop(INSTANCES[i], x, z, r); if (top !== null) return top; }
    return null;
  };
  /** Whether (x, z), grown by `pad`, lies in one of the cannon turrets that stand in the water off the shipyard's and
   *  ShipWars' piers. */
  const turretFoul = (x, z, pad) => {
    const list = x < 0 ? SHIPYARD.turrets : ARMORY.turrets;
    for (let i = 0; i < list.length; i++) if (Math.hypot(x - list[i].x, z - list[i].z) < TURRET.r + pad) return true;
    return false;
  };
  /** Whether the boat may lie at (x, z): deep water off every deck, the stair, the quay, the islet's dock, the west
   *  and east bridges' piers (their arches are open to it) and the ships (but one going under), inside the land's bounds. */
  const navigable = (x, z) => {
    if (!inBounds(x, z) || heightAt(x, z) > SEA - FERRY.draft) return false;
    const ax = Math.abs(x);
    if (ax <= STAIRS.halfW + 0.15 && z >= STAIRS.z0 - 1 && z <= STAIRS.b1) return false;
    if (ax <= QUAY.halfW + 0.05 && z >= QUAY.z0 - 0.1 && z <= QUAY.z1 + 0.1) return false;
    if (ax <= DOCK.halfW + 0.12 && z >= DOCK.z0 - 0.1 && z <= DOCK.z1 + 0.1) return false;
    const fx = fold(x);
    if (fx < WEST_BRIDGE.x0 && ((westAt(fx, z, 0.2) && (bridgeSoffit(fx) === -Infinity || bridgeRail(fx, z, 0.2) > wayY(fx) + WEST_BRIDGE.rail + 1)) || shipyardDeck(x, z, 0.15) !== null)) return false;
    if (outpostFoul(x, z, 0.2) || turretFoul(x, z, 0.2) || isleAt(x, z, 0.2)) return false;
    return shipTop(x, z, 0.3, true) === null;
  };
  /** Whether a ship's hull may lie over (x, z): inside the land's bounds and off everything built in the water (the
   *  sea stair and its quay, the islet's dock, both bridges and their stairs, every quay, pier and stage). How deep
   *  the water must be is the ship's own affair (scene-keep.js `shipFoul`). */
  const hullClear = (x, z) => {
    if (!inBounds(x, z)) return false;
    const ax = Math.abs(x);
    if (ax <= STAIRS.halfW + 0.3 && z >= STAIRS.z0 - 1 && z <= QUAY.z1 + 0.3) return false;
    if (ax <= QUAY.halfW + 0.3 && z >= QUAY.z0 - 0.3 && z <= QUAY.z1 + 0.3) return false;
    if (ax <= DOCK.halfW + 0.3 && z >= DOCK.z0 - 0.3 && z <= DOCK.z1 + 0.3) return false;
    return !westAt(x, z, 0.5) && !outpostFoul(x, z, 0.5) && !turretFoul(x, z, 0.5) && !isleAt(x, z, 0.5) && shipyardDeck(x, z, 0.3) === null;
  };
  /** The plinth's ledge outside the curtain, a walk round the castle's foot. */
  const onLedge = (x, z) => Math.abs(x) <= CASTLE.half + CASTLE.plinthTop && Math.abs(z - CZ) <= CASTLE.halfZ + CASTLE.plinthTop;
  /** The deck a walker stands on at (x, z), its height, or null off them all: the stair's treads between its parapets,
   *  the quay at its foot, the islet's dock, the shipyard's quay, piers, stages, ramp and planks, and the Armory &
   *  Forge's quay and piers. */
  /** How far (x, z) lies from the nearest dock, quay or pier anywhere in the land (the castle island's quay and the
   *  portal islet's dock among them), in metres over the water. */
  const boxDist = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  const dockDist = (x, z) => {
    let d = Math.min(boxDist(x, z, -QUAY.halfW, QUAY.halfW, QUAY.z0, QUAY.z1), boxDist(x, z, -DOCK.halfW, DOCK.halfW, DOCK.z0, DOCK.z1));
    for (let i = 0; i < DECKS.length; i++) { const k = DECKS[i]; d = Math.min(d, boxDist(x, z, k.x0, k.x1, k.z0, k.z1)); }
    return d;
  };
  /** The nearest place within `reach` of (x, z) on a dock, quay or pier anywhere in the land, `inset` in from its edge,
   *  written into `out` (`x`, `z`, `y`, `d` its distance): false when none is that near. */
  const nearDock = (x, z, reach, out, inset = 0.9) => {
    let best = reach;
    const at = (x0, x1, z0, z1, y) => {
      const ix = Math.min(inset, (x1 - x0) / 2), iz = Math.min(inset, (z1 - z0) / 2), px = Math.min(x1 - ix, Math.max(x0 + ix, x)), pz = Math.min(z1 - iz, Math.max(z0 + iz, z)), d = Math.hypot(px - x, pz - z);
      if (d >= best) return;
      const top = deckAt(px, pz);
      best = d; out.x = px; out.z = pz; out.y = top !== null ? top : y; out.d = d;
    };
    at(-QUAY.halfW, QUAY.halfW, QUAY.z0, QUAY.z1, QUAY.y);
    at(-DOCK.halfW, DOCK.halfW, DOCK.z0, DOCK.z1, DOCK.y);
    for (let i = 0; i < DECKS.length; i++) { const k = DECKS[i]; if (k.y1 === undefined) at(k.x0, k.x1, k.z0, k.z1, k.y); }
    return best < reach;
  };
  const deckAt = (x, z) => {
    if (Math.abs(x) > -SHIPYARD.stall.x1 - 1) return shipyardDeck(x, z);
    const ax = Math.abs(x);
    if (ax <= STAIRS.deck && z >= STAIRS.z0 && z <= STAIRS.b1) return stairsAt(x, z);
    if (ax <= QUAY.halfW - 0.3 && z >= QUAY.z0 && z <= QUAY.z1 - 0.3) return QUAY.y;
    if (ax <= DOCK.halfW && z >= DOCK.z0 && z <= DOCK.z1) return DOCK.y;
    return null;
  };
  /** The top of the stair's parapet at (x, z), or null off it. */
  const parapetAt = (x, z, r = 0) => {
    const ax = Math.abs(x);
    return ax > STAIRS.deck - r && ax <= STAIRS.halfW + r && z >= STAIRS.z0 && z <= STAIRS.b1 ? stairsAt(STAIRS.deck, z) + 1.1 : null;
  };
  /** Where water stands at (x, z) for a body there, its surface's height, or null on dry ground: the sea and the moat. */
  const waterAt = (x, z) => {
    if (inWard(x, z) || shipTop(x, z) !== null) return null;
    if (moatDist(x, z) < 0) return onLedge(x, z) || standable(x, z, 0) ? null : MOAT.water;
    if (deckAt(x, z) !== null || parapetAt(x, z) !== null || stairsAt(x, z) !== null) return null;
    return seaAt(x, z) ? SEA : null;
  };
  /** The ground a body's feet at `feet` stand on at (x, z): the castle's stone where it is under them, the walked level
   *  of the yard, the decks and the ledge, the terrain's blocks, or a little under the water's surface. */
  // The cannon turrets on the castle island's front shore (the one facing the islet), two either side of the sea
  // stair: short round towers, each `r` across its middle and `rise` tall from the ground it stands on (`y`) to its deck
  // (`top`), a cannon on it facing out to sea (`yaw`), and a ladder up its landward side to a ledge at the deck's edge
  // (`LADDERS`, climbing planes as crew.js takes them, each standing a little off the drum so a body reaches it).
  const TURRET = { r: 3.2, rise: 8, parapet: 0.45, ledge: 0.75, off: 0.3, arc: Math.PI };
  const TURRETS = [-46, -24, 24, 46].map((x) => {
    let z = ISLAND.z + ISLAND.b + 10;
    while (z > ISLAND.z && !(coastDist(x, z) >= 7 && terrainTop(x, z) > SEA + 1.4 && moatDist(x, z) > 6)) z -= 0.5;
    const y = terrainTop(x, z);
    return { x, z, y, r: TURRET.r, top: y + TURRET.rise, yaw: 0 };
  });
  // And the Armory's two at the ends of its piers, standing in the water on the quay's level, their ladders onto the
  // piers' ends (`deck`) and their open quarters out to sea.
  for (const a of ARMORY.turrets) TURRETS.push({ x: a.x, z: a.z, y: ARMORY.y, r: TURRET.r, top: ARMORY.y + TURRET.rise, yaw: a.yaw, deck: true });
  // Cold Storj's wall of dice, each sat on the lowest of its own ground.
  for (const d of STORJ.bigDice.list) {
    const K = STORJ.bigDice, h = K.size / 2, c = Math.cos(d.yaw), s = Math.sin(d.yaw);
    let lo = 0;
    for (const [a, b] of [[-h, -h], [h, -h], [h, h], [-h, h]]) lo = Math.min(lo, storjHeight(d.x + a * c + b * s, d.z - a * s + b * c));
    d.y = lo - K.sink + h; d.top = d.y + h + (d.stack ? K.size : 0);
  }
  // And Cold Storj's ring of them, whose guns fire on their own at raiders and BIG BTC's ships (`guard`).
  for (const a of STORJ.turrets) { const y = terrainTop(a.x, a.z); TURRETS.push({ x: a.x, z: a.z, y, r: TURRET.r, top: y + TURRET.rise * STORJ.turretTall, yaw: a.yaw, guard: true }); }
  // And the shipyard's two, as the Armory's are: off its quay's ends, their open quarters away along the coast.
  for (const a of SHIPYARD.turrets) TURRETS.push({ x: a.x, z: a.z, y: SHIPYARD.y, r: TURRET.r, top: SHIPYARD.y + TURRET.rise, yaw: a.yaw, deck: true });
  const DRUMS = [...TURRETS, ...VOLCANO.wall.turrets];
  // Each drum's turn, for the tests in its own frame (its ladder on its -z, its open quarter toward its +z).
  for (const t of DRUMS) { t.cy = Math.cos(t.yaw || 0); t.sy = Math.sin(t.yaw || 0); }
  /** (x, z) in the turret `t`'s own frame, into `TURRET_AT`: `x` across it and `z` out toward its open quarter. */
  const TURRET_AT = { x: 0, z: 0 };
  const turretLocal = (t, x, z) => { const dx = x - t.x, dz = z - t.z; TURRET_AT.x = dx * t.cy - dz * t.sy; TURRET_AT.z = dx * t.sy + dz * t.cy; return TURRET_AT; };
  const LADDERS = TURRETS.map((t) => {
    const d = t.r + TURRET.off, x = t.x - t.sy * d, z = t.z - t.cy * d;
    return { x, z, bottom: t.defend || t.deck ? t.y : terrainTop(x - t.sy * 0.4, z - t.cy * 0.4), top: t.top, nx: -t.sy, nz: -t.cy, width: 1.4, inset: TURRET.off + 1.1 };
  });
  /** The turret whose drum (x, z), grown by `r`, is in, or null. */
  const turretAt = (x, z, r = 0) => {
    for (let i = 0; i < DRUMS.length; i++) { const t = DRUMS[i]; if (Math.hypot(x - t.x, z - t.z) < t.r + r) return t; }
    return null;
  };
  /** The turret whose deck, or the ledge at its ladder's head, is under (x, z), or null. */
  const turretDeck = (x, z) => {
    for (let i = 0; i < DRUMS.length; i++) {
      const t = DRUMS[i], dx = x - t.x, dz = z - t.z;
      // Nothing stands on a roofed turret.
      if (t.roofed) continue;
      if (Math.hypot(dx, dz) < t.r) return t;
      if (t.ledge !== false) { const l = turretLocal(t, x, z); if (Math.abs(l.x) < TURRET.ledge && l.z < 0 && l.z > -(t.r + TURRET.off + 0.25)) return t; }
    }
    return null;
  };
  /** Whether a body `r` across may stand on the turret `t`'s deck at (x, z): inside its parapet, or in the gap at its
   *  ladder's head and out on the ledge there. */
  const turretStand = (t, x, z, r) => {
    const l = turretLocal(t, x, z);
    return Math.hypot(l.x, l.z) + r * 0.5 < t.r - TURRET.parapet || (t.ledge !== false && Math.abs(l.x) < TURRET.ledge - r * 0.4 && l.z < 0 && l.z > -(t.r + TURRET.off + 0.2));
  };
  /** Whether (x, z) is in the way over the turret `t`'s lip at its ladder's head, where a climber comes up onto the
   *  deck: open to a body whose feet are within a body's height of the top. */
  const turretLip = (t, x, z, feet) => { if (t.ledge === false || feet <= t.top - 2.6) return false; const l = turretLocal(t, x, z); return Math.abs(l.x) < TURRET.ledge && l.z < -1.4; };
  /** Which of the castle's `WARDENS` a body `r` across at (x, z) is over or against, or null. */
  const wardenAt = (x, z, r) => { for (let i = 0; i < WARDENS.length; i++) if (Math.hypot(x - WARDENS[i].x, z - WARDENS[i].z) < WARDENS[i].air + r) return WARDENS[i]; return null; };
  const supportAt = (x, z, feet) => {
    // Aboard a ship: the highest of her floors a step or less over the feet (her gun deck under her main deck).
    const levels = shipLevels(x, z, 0);
    if (levels >= 0) {
      let best = -Infinity;
      for (let i = 0; i < levels; i++) if (LEVELS[2 * i] <= feet + STEP && LEVELS[2 * i] > best) best = LEVELS[2 * i];
      return best > -Infinity ? best : SEA - SINK;
    }
    const warden = wardenAt(x, z, 0);
    if (warden && feet >= warden.top - STEP) return warden.top;
    const turret = turretDeck(x, z);
    if (turret && feet >= turret.top - STEP) return turret.top;
    const bartizan = bartizanAt(x, z, feet);
    if (bartizan !== null) return bartizan;
    const balcony = balconyAt(x, z, feet);
    if (balcony !== null) return balcony;
    const well = wellAt(x, z, feet);
    if (well !== null) return well;
    const gallery = galleryAt(x, z, feet);
    if (gallery) return gallery.floor;
    const outpost = outpostSupport(x, z, feet);
    if (outpost !== null) return outpost;
    const storj = storjSupport(x, z, feet);
    if (storj !== null) return storj;
    if (inWard(x, z)) {
      if (inKeep(x, z)) { const level = arcadeAt(feet); if (level) return level.floor; }
      const top = wardTop(x, z);
      return top > 0 && feet >= top - STEP ? top : 0;
    }
    const west = westSupport(x, z, feet);
    if (west !== null) return west;
    const ring = bigBtcSupport(x, z, feet);
    if (ring !== null) return ring;
    const canopy = stallRoof(x, z);
    if (canopy !== -Infinity && feet >= canopy - STEP) return canopy;
    const deck = deckAt(x, z);
    if (deck !== null) return deck;
    // Over Cold Storj's mouth, the top of the ice its arch carries.
    if (x < STORJ.east) { const slot = storjSlotTop(x, z); if (slot !== null && feet >= slot - STEP) return slot; }
    const wall = parapetAt(x, z);
    if (wall !== null) return feet >= wall - STEP ? wall : stairsAt(x, z);
    if (stairsAt(x, z) !== null) return stairsAt(x, z);
    const wet = waterAt(x, z);
    if (wet !== null) return wet - SINK;
    if (moatDist(x, z) < 0) return 0;
    // Over the cave mouth's arch, the cone's own top.
    if (mouthArch(x, z) !== Infinity) { const top = Math.round(volcanoHeight(x, z, true)); if (feet >= top - STEP) return top; }
    // Over Shards' notch, the lintel's top, level with the plateau round it.
    if (inShardsNotch(x, z) && feet >= SHARDS.plateau - STEP) return SHARDS.plateau;
    return landTop(x, z);
  };
  const inBounds = (x, z) => x >= BOUNDS.x0 + BOUNDS.roam && x <= BOUNDS.x - BOUNDS.roam && z >= BOUNDS.z0 + BOUNDS.roam && z <= BOUNDS.z1 - BOUNDS.roam;
  // The edge of the water the rowboat may go on (`inBounds`), marked by floating candles about `every` metres apart
  // all the way round, wherever it lies over open water.
  const EDGE = { every: 22, from: 0 };
  {
    // The channel's candles come first in `CANDLES`, the edge's from `from` on (scene-keep.js stands them larger and lit).
    EDGE.from = CANDLES.length;
    const x0 = BOUNDS.x0 + BOUNDS.roam, x1 = BOUNDS.x - BOUNDS.roam, z0 = BOUNDS.z0 + BOUNDS.roam, z1 = BOUNDS.z1 - BOUNDS.roam;
    const side = (ax, az, bx, bz) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / EDGE.every));
      for (let k = 0; k < n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
        if (heightAt(x, z) <= SEA - FERRY.draft) CANDLES.push([x, z]);
      }
    };
    side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1); side(x0, z1, x0, z0);
  }
  /** Whether a body `r` across may walk from (ax, az) to (bx, bz) on foot, its feet at `feet`: on the castle's low
   *  ground as `standable` says, elsewhere up a step or down a short drop, never into the water. */
  const walkClear = (ax, az, bx, bz, feet, r) => {
    if (!inBounds(bx, bz)) return false;
    const bartizan = bartizanAt(bx, bz, feet);
    if (bartizan !== null) return bartizan >= feet - DROP;
    // Out on a balcony: along it, off its parapet and in through its level's arches.
    const balcony = balconyAt(bx, bz, feet);
    if (balcony !== null) return balconyClear(bx, bz, feet, r, balcony) && balcony <= feet + STEP && balcony >= feet - DROP;
    // In a tower's gallery: inside its wall and out onto its opening's sill.
    // Up and down the stair head through a gallery's floor, a step at a time; and on the floor, kept off the stair
    // head's edge where it drops away.
    const well = wellAt(bx, bz, feet, r * 0.5);
    if (well !== null) return well <= feet + STEP && well >= feet - DROP;
    const gallery = galleryAt(bx, bz, feet, r + 0.8);
    if (gallery) {
      // The stair head's rails along its sides.
      const w = wellPlace(gallery, bx, bz), W = GALLERY.well;
      if (w.s > -r && w.s < W.len && Math.abs(w.side) < W.half + W.rail + r && Math.abs(w.side) > W.half - r * 0.5 && feet < gallery.floor + W.railTall) return false;
      return galleryStand(gallery, bx, bz, r) && gallery.floor <= feet + STEP && gallery.floor >= feet - DROP;
    }
    // Outpost Island's bridges, walls, towers and keep.
    const outpost = outpostWalk(bx, bz, feet, r);
    if (outpost !== 0) return outpost > 0;
    // Cold Storj's bridge and its side stairs.
    const storj = storjWalk(bx, bz, feet, r);
    if (storj !== 0) return storj > 0;
    // Out of the west or east gate: along the bridge and down its stair between their parapets, or under its arches.
    const west = westWalk(bx, bz, feet, r);
    if (west !== 0) return west > 0;
    // BIG BTC's wall: along its walk between the parapets, up its stairs, and through its gate.
    const ring = bigBtcWalk(bx, bz, feet, r);
    if (ring !== 0) return ring > 0;
    // The name on either hall over the water, up on its canopy, and its walls, posts and counter under it.
    if (stallName(bx, bz, feet, r)) return false;
    if (stallRoof(bx, bz) !== -Infinity && feet < stallRoof(bx, bz) - STEP && (stallWall(bx, bz, r) || stallCounter(bx, bz, r))) return false;
    if (feet < LOW) {
      if (inWard(bx, bz, r)) return standable(bx, bz, r);
      for (let i = 0; i < BLOCKS.length; i++) if (Math.hypot(bx - BLOCKS[i][0], bz - BLOCKS[i][1]) < BLOCKS[i][2] + r) return false;
    } else if (inWard(bx, bz, r) && wardTop(bx, bz, r, true, 0) > feet + STEP && !(inKeep(bx, bz, r) && arcadeClear(bx, bz, feet, r))) return false;
    const warden = feet >= LOW ? wardenAt(bx, bz, r) : null;
    if (warden && feet < warden.top - STEP) return false;
    // A turret: its drum in the way below its deck; on the deck, kept in by the parapet but at the ladder's head.
    const turret = turretAt(bx, bz, r) || turretDeck(bx, bz);
    if (turret) {
      if (feet >= turret.top - STEP) { if (turretDeck(bx, bz) === turret) return turretStand(turret, bx, bz, r); }
      else if (turretAt(bx, bz, r) && !turretLip(turret, bx, bz, feet)) return false;
    }
    // Aboard a ship, room to stand at a floor a step or less over the feet, a head's height under its ceiling.
    const levels = shipLevels(bx, bz, r);
    if (levels >= 0) {
      let room = false;
      for (let k = 0; k < levels && !room; k++) room = LEVELS[2 * k] <= feet + STEP && LEVELS[2 * k + 1] >= Math.max(feet, LEVELS[2 * k]) + HEAD;
      if (!room) return false;
    }
    const wall = parapetAt(bx, bz, r);
    if (wall !== null && wall > feet + STEP) return false;
    if (waterAt(bx, bz) !== null) return false;
    // Cold Storj's mountain is flown to, never climbed.
    if (storjClimb(bx, bz)) return false;
    const g = supportAt(bx, bz, feet);
    return g <= feet + STEP && g >= feet - DROP;
  };
  /** Whether a body `r` across may fly from (ax, az) to (bx, bz) at `y`: over everything but the castle's stone, which
   *  it clears by going over the top, the castle's air as open as any. */
  const flyClear = (ax, az, bx, bz, y, r) => {
    if (!inBounds(bx, bz)) return false;
    // In a tower's gallery, or in through its opening from the open air outside, under its ceiling.
    const well = wellAt(bx, bz, y, r);
    if (well !== null) return y >= well - 1e-3;
    const gallery = galleryAt(bx, bz, y, r + 0.8);
    if (gallery && y < gallery.floor + GALLERY.height - HEAD) {
      const d = Math.hypot(bx - gallery.x, bz - gallery.z);
      if (d - r >= gallery.r + 0.45) return true;
      return d + r <= gallery.inner || Math.abs(galleryAngle(gallery, bx, bz)) < GALLERY.open - r / Math.max(d, 1);
    }
    if (westFly(bx, bz, y, r) || stallFly(bx, bz, y, r) || bigBtcFly(bx, bz, y, r) || outpostFly(bx, bz, y, r) || storjFly(bx, bz, y, r)) return false;
    if (isleAt(bx, bz, r)) return false;
    // Under Cold Storj's arch, nothing rises into the stone and ice it carries, nor flies through its gate's face.
    if (inStorjMouth(bx, bz) && y > STORJ.mouth.y + storjArch(bz) - HEAD && y < STORJ.wall.top) return false;
    { const door = storjDoorAt(bx, bz); if (door < 0 || (door > 0 && y > STORJ.mouth.y + storjDoorArch(bz) - HEAD)) return false; }
    if (storjGate(bx, bz) && y < STORJ.gate.top + STORJ.gate.merlon) return false;
    if (inWard(bx, bz, r)) {
      // Round the keep's balconies: under their decks, over their parapets, and on them clear of the keep's face.
      const kd = Math.hypot(bx - KEEP.x, bz - KEEP.z);
      if (y > BALCONY.floors[0] - BALCONY.deck - HEAD && kd - r < BALCONY.outer) {
        if (balconyBlocks(bx, bz, y, r)) return false;
        if (kd - r >= KEEP.r) return y >= wardTop(bx, bz, r, false) - 1e-3;
      }
      // Into one of the keep's open levels through an arch, at its floor's height.
      if (inKeep(bx, bz, r) && arcadeClear(bx, bz, y, r)) return true;
      if (y < LOW) return standable(bx, bz, r);
      return y >= wardTop(bx, bz, r) - 1e-3;
    }
    if (y < LOW) for (let i = 0; i < BLOCKS.length; i++) if (Math.hypot(bx - BLOCKS[i][0], bz - BLOCKS[i][1]) < BLOCKS[i][2] + r) return false;
    const warden = wardenAt(bx, bz, r);
    if (warden && y < warden.top - 1e-3) return false;
    const turret = turretAt(bx, bz, r);
    if (turret && y < turret.top + (turret.roof || 0) - 1e-3 && !turretLip(turret, bx, bz, y)) return false;
    const wall = parapetAt(bx, bz, r);
    if (wall !== null && y < wall - 1e-3) return false;
    const levels = shipLevels(bx, bz, r);
    if (levels >= 0) {
      let room = false;
      for (let k = 0; k < levels && !room; k++) room = y >= LEVELS[2 * k] - 1e-3 && y + HEAD <= LEVELS[2 * k + 1];
      if (!room) return false;
    }
    // Under the cave mouth's arch, in through the cut alone, and never through the cone over it.
    if (y + HEAD > mouthArch(bx, bz) && y < Math.round(volcanoHeight(bx, bz, true)) - 1e-3) return false;
    return true;
  };
  /** Whether (x, z) is inside Cold Storj's wall of dice, short of their inner faces. */
  const inStorjWall = (x, z) => Math.hypot(x - STORJ.x, z - STORJ.z) < STORJ.bigDice.R - STORJ.bigDice.size / 2;
  const onStorjBridge = (x, z) => { const B = STORJ.bridge; return x >= B.at.x - 1 && x <= B.at.x + Math.abs(B.z1) + 1 && Math.abs(z - B.at.z) < B.halfW; };
  // Who keeps the way into Cold Storj: the Skull Ogre (keep-foes-sim.js `skullogre`), a third
  // again a Draugr's size, in the middle of the bridge's path just inside the dice, facing whoever comes up it from the quay. He is `eager`,
  // striking the moment he comes within reach, and comes after whoever is on the bridge (`onStorjBridge`) or inside the
  // wall (`inStorjWall`) within `aggro` of him (keep-foes-sim.js `chase`
  // "storjbridge").
  STORJ.foes = {};
  {
    const x = STORJ.bridge.at.x + 37.5, z = STORJ.z;
    STORJ.foes.ogre = { x, z, y: supportAt(x, z, 4), yaw: Math.PI / 2, aggro: 20, leash: 45, eager: true };
    // And five Small Spiked Skeletons that walk the inside of the wall of dice, each back and forth along its own fifth of
    // it (a post's `patrol`), `in` m in from the dice, a point about every `step` m: the longest stretch of that fifth with
    // clear going all along. They come after whoever is inside the wall or on the bridge within `aggro` of them.
    const G = { n: 5, in: 6, step: 3, r: 0.6 }, R = STORJ.bigDice.R - STORJ.bigDice.size / 2 - G.in, out = STORJ.foes.guards = [];
    for (let i = 0; i < G.n; i++) {
      let run = [], best = run;
      for (let a = i / G.n * 2 * Math.PI + 0.04, end = (i + 1) / G.n * 2 * Math.PI - 0.04; a <= end; a += G.step / R) {
        const px = STORJ.x + Math.cos(a) * R, pz = STORJ.z + Math.sin(a) * R, q = run[run.length - 1], py = supportAt(px, pz, q ? q[2] + 1 : 8);
        if (!walkClear(px, pz, px, pz, py, G.r)) { run = []; continue; }
        if (q && !(walkClear(q[0], q[1], px, pz, q[2], G.r) && walkClear(px, pz, q[0], q[1], py, G.r))) run = [];
        run.push([px, pz, py]);
        if (run.length > best.length) best = run;
      }
      const m = best.length >> 1, [px, pz, py] = best[m], [nx, nz] = best[Math.min(m + 1, best.length - 1)];
      out.push({ x: px, z: pz, y: py, yaw: Math.atan2(nx - px, nz - pz), patrol: best, aggro: 30, leash: 60, eager: true });
    }
  }
  // Outpost Island outside its courtyard (`outsideCourtyard`): its outer ward and the ground past its outer wall, where
  // skeletons stand about (`OUTPOST.foes.skeletons`), each at a spot picked at random (from a fixed seed, so the page and
  // the Keep object pick the same) where the ground is level and clear and `apart` from every other, facing out from the
  // keep, coming after whoever walks there within its `aggro` until they are its `leash` from it.
  const outsideCourtyard = (x, z) => !inCourtyard(x, z) && outpostDist(x, z) > 0.5;
  {
    const O = OUTPOST, F = { n: 30, r: 0.6, apart: 6, aggro: 12, leash: 25 }, out = O.foes.skeletons = [];
    let seed = 0x5eed;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let tries = 0; out.length < F.n && tries < 20000; tries++) {
      const dx = (rand() * 2 - 1) * O.half, dz = (rand() * 2 - 1) * O.half, x = O.x + dx, z = O.z + dz;
      if (!outsideCourtyard(x, z) || Math.max(Math.abs(dx), Math.abs(dz)) < O.inner + 2 || outpostWall(x, z, F.r)) continue;
      const y = supportAt(x, z, 1);
      if (Math.abs(y) > 0.5 || !walkClear(x, z, x, z, y, F.r) || out.some((q) => Math.hypot(q.x - x, q.z - z) < F.apart)) continue;
      out.push({ x, z, y, yaw: Math.atan2(dx, dz), aggro: F.aggro, leash: F.leash, eager: true });
    }
  }

  BL.keepLayout = { CITADEL_DICE, standStorjMage, dockDist, GALLERY, GALLERIES, galleryAt, galleryAir, galleryExit, galleryAngle, wellAt, wellPlace, TURRET, TURRETS, LADDERS, turretAt, turretDeck, LANE, CANDLES, EDGE, inLane, BANNERS, CZ, CASTLE, KEEP, BALCONY, TORCHES, HUNG, balconyAt, balconyClear, balconyBlocks, inKeep, archTop, arcadeTop, arcadeAt, arcadeClear, MOAT, GATE, YARD, TOWER_DOORS, inYard, LEAF, ABUTMENT, COURT, STAIRS, QUAY, ISLET, DOCK, ISLET_PATH, FERRY, LONGSHIP, longshipHalf, deckHeight, longshipSheer, SHIP, SHIPS, INSTANCES, PARKED, makeInstance, shipHalf, shipTop, shipLevels, shipCeiling, inGunDeck, inHatch, hatchFloor, LEVELS, hullClear, navigable, ARCH, ARRIVE, CITADEL_ARCH, CITADEL_ARRIVE, archCross, FREY, FREY_SPOTS, standFrey, GUARDS, CRYSTAL, LEVEL_SIGN, BOUNDS, TERRAIN, BLOCKS, LANTERNS, ISLET_TORCHES,
    SEA, ISLAND, STEP, LOW, TERRAIN_UNIT,
    wanderOut, inCourtyard, courtyardRoute, WEST, westArchTop, fold, ARMORY, SHIPWARS, SW_TOWER, isleAt, isleTop, currentAt, WEST_BRIDGE, WEST_STAIR, bridgeY, bridgeSoffit, westStairY, wayY, westAt, westHit, SHIPYARD, STALL, ARMS, stallRoof, GALLEON, CURSED, galleonHalf, galleonTop, galleonSheer, shipyardDeck,
    hash2, noise, smooth, moatDist, playDist, heightAt, standable, coastDist, isletDist, onIsletPath, stairsAt, deckAt, nearDock, parapetAt, seaAt, terrainTop, landTop, OUTPOST, OUTPOST_KEEP, outpostDist, outpostHeight, outpostArm, nearOutpost, outpostWall, outpostTowerTop, outpostKeepTop, spanInit, spanY, spanSoffit, spanRail, SHARDS, shardsDist, shardsHeight, onShardsWay, shardsTrench, inShardsNotch, VOLCANO, volcanoDist, volcanoHeight, onVolcanoCourt, inVolcanoMouth, lavaStream, lavaAt, caveAt, mouthArch, bigBtcAt, bigBtcHit, bigBtcWalkY, bigBtcSoffit, wallPlace, STORJ, storjHeight, storjPath, storjSpires, storjLand, storjCoast, storjCaveAt, inStorjMouth, storjArch, storjArm, storjTread, storjClimb, storjBigDie, storjGate, inStorjWall, onStorjBridge, outsideCourtyard, storjDoorArch, storjDoorAt, inWard, wardTop, waterAt, supportAt, inBounds, walkClear, flyClear };
})();
