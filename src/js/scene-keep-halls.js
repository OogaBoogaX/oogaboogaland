// The Byzantine Keep's halls: the keep behind its great door, four storeys of it (the great lounge,
// the Shield Hall, the alchemy room and the rooftop), and the six curtain towers' insides, each a spiral stair up to its
// room at the top, all in one scene (keep-halls-layout.js holds its frame). Walked into from the yard through the great
// door or a tower's door, and left by the same door back into the yard; the crown chamber's portal goes straight back
// to ₿IFRÖST. Its code is in the Keep's own deferred group, so nothing of it loads before the Keep does.
//
// The lounge's couch and the rooftop's eight chairs are seats (Space beside one). Light is torches, candles
// and fires, the nearest ones in the room the visitor stands in first, so every tier keeps those; on the rooftop and up
// a tower the moon's light comes in, and from the rooftop the castle and its land stand all round as the yard has
// them (keep-models.js `castleParts`). Presence and voice ride the island's room under `byzantine-keep.halls`.
(() => {
  "use strict";
  // The halls' zones: the keep's own inside and each tower's and the cave's (zone-map.js `FRAME_SETS`).
  const ZM = window.BL.zoneMap;
  // The land is being built: a debug page plays this Ooga unless it names another (scene-keep.js's too).
  const TEST_PLAYER = "rules-without-rulers";
  const BL = window.BL;
  if (BL.scenes && BL.scenes.keephalls && typeof BL.scenes.keephalls.enter === "function") return;
  const L = BL.keepHallsLayout, LOW = BL.keepBeneathLayout, LOWF = BL.keepBeneathFoes, HM = BL.keepHallsModels, KM = BL.keepModels;
  const { createNode, addChild, removeChild, createCamera, stepTweens, tweenCount, traverseVisible } = BL.scene;
  const { clamp } = BL.math;
  const TAU = Math.PI * 2;

  const COARSE = window.matchMedia("(pointer: coarse)").matches;
  // Cold Storj's sea and its sharks are still for those who ask for less motion.
  const CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  // How far the view reaches: inside Cold Storj's cave out to the far side of its sea (poker-reef.js's water walls).
  const FAR = 140, STORJ_FAR = 200;
  const PITCH = [-0.35, 1.3], DIST = [2.2, 9];
  const FOLLOW = { y: 0.9, min: 2.6, max: 6, pitch: [0.2, 0.75] };
  const view = (x, y, z, yaw, pitch, dist) => ({ yaw, pitch, dist, target: { x, y, z } });
  const UPF = L.ROOM.alchemy.floor, ARF = L.ROOM.armory.floor;
  const VIEW_NAMES = { lounge: "Great Lounge", alchemy: "Alchemy Room", armory: "Shield Hall", roof: "Founders Hall" };
  const KC = L.KC;
  const PRESETS = {
    lounge: view(KC.x, 2.4, KC.z - 3, 0, 0.18, 9),
    alchemy: view(KC.x, UPF + 2.0, KC.z, 0, 0.3, 7.5),
    armory: view(KC.x, ARF + 2.0, KC.z, 0, 0.2, 8),
    roof: view(KC.x, L.ROOF + 2, KC.z, 0, 0.45, 9)
  };
  // The candles floating in a ring over the top level: how many, how far out, how high, how fast the ring turns,
  // their size, and how many of the first are orange candlesticks, not lit.
  const CANDLES = { n: 33, scale: 1.5, unlit: 5, r: 5.2, y: L.ROOF + 7.4, at: { x: KC.x, z: KC.z }, turn: 0.05 };
  const SEAT_REACH = 1.3, THRONE_REACH = 1.9;
  // The night outside, seen only through the towers' windows: the Keep's own sky. Inside the halls the moon reaches
  // nothing (`INDOOR`); up a tower its light comes in at the windows (`TOWER`).
  const MOON = [-0.52, 0.42, -0.74].map((v, i, a) => v / Math.hypot(...a));
  const RENDER_OPTS = {
    clear: [0.006, 0.008, 0.018], sky: [0.12, 0.13, 0.17], ground: [0.05, 0.045, 0.05],
    horizon: [0.075, 0.092, 0.155], zenith: [0.012, 0.016, 0.036], stars: 0.5, moon: { x: MOON[0], y: MOON[1], z: MOON[2] }, moonSun: { x: -MOON[0] + 0.25, y: -MOON[1], z: -MOON[2] },
    starMatrix: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), clouds: 0.62,
    light: { x: MOON[0], y: MOON[1], z: MOON[2] }, sun: [0.05, 0.05, 0.08], direct: [0.42, 0.5, 0.74], directStrength: 0.05, ambientFloor: 0.34,
    shadowCenter: { x: 0, y: 2, z: -16 }, shadowExtent: 34,
    fog: [0.02, 0.022, 0.03], fogNear: 26, fogFar: 80,
    lights: new Float32Array(BL.glRenderer.POINT_LIGHT_CAPACITY * 8), lightCount: 0, bloomStrength: 0.95
  };
  const SHADOW_STEP = 8, SHADOW_RISE = 2;
  // The cave's light: its lava's, and each path's rockfall's; and what lava does to whoever stands in it, every `LAVA_S`.
  const ICE_TINT = [0.45, 0.8, 1.4], DEEP_ICE_TINT = [0.16, 0.3, 0.52], WINDOW_TINT = [0.1, 0.4, 0.62], ROOF_TINT = [0.31, 0.65, 1.21], SHARD_TINT = [0.95, 0.45, 1.35], LAVA_TINT = [1.9, 0.62, 0.16], PATH_TINTS = [[1.7, 0.7, 0.2], [0.3, 1.3, 1.15], [1.0, 0.55, 1.6]], LAVA_K = { S: { blow: 1, name: "The lava" } }, LAVA_S = 0.8;
  const LAVA_BITS = ["#ff8a1e", "#ffb347", "#ff5a1a"].map((c) => BL.models.particleGeometry(c, 0.16, 1));
  const INDOOR = { direct: 0.05, ambient: 0.4 }, TOWER = { direct: 0.45, ambient: 0.3 }, ROOFTOP = { direct: 0.5, ambient: 0.32 }, TORCH = 0.75;
  // The halls stand about the great door's wall line; the yard's castle stands this far along z from it.
  const YARD_SHIFT = -(BL.keepLayout.KEEP.front - 0.4);
  const NO_ACTORS = [];
  // How far a lamp in another room is held back behind the ones in the visitor's own.
  const ELSEWHERE = 14;

  let renderer, canvas, game, world, go, root, camera, hud, hooks, input, pilot, fx, strike = null;
  // What a click in the halls is for rather than a strike (scene-keep.js `BL.keepCarryStrike`).
  const HALL_TAPPED = new Set(["keep-portal", "keep-brew", "keep-lectern", "keep-mage"]);
  let people = null, avatar = null, playerWorld = null, scene = null, leaving = false, unsubscribeAccount = null, remotes = null, footsteps = null, unRelay = null;
  let here = null, shown = null, audio = null;
  const targets = [];

  const mayPossess = (cave) => BL.net.mayDrive(cave.traits.name);
  const leaveTo = (id, place) => {
    if (leaving) return;
    world.pilot = pilot.player ? pilot.player.traits.name : null;
    if (id === "keep") BL.keepAudio.music.handoff();
    leaving = go(id, place);
    if (leaving && id === "keep") BL.keepLink.handoff();
  };
  const accountChanged = () => {
    if (!avatar) return;
    const released = BL.net.state.released;
    const denied = mayPossess(avatar) || (released && released.name === avatar.traits.name ? "That Ooga is no longer yours to drive" : null);
    BL.net.state.released = null;
    if (denied && people.player === avatar) { pilot.release(true); hud.toast(denied); leaveTo("keep", "door"); }
  };

  // The rune wheel's picture on a quad facing +z, a metre across, its outside cut away round it; made once a page.
  // The wheel keeps inside the stair, so the way up through each ceiling stays open.
  const WHEEL = 2 * (L.STAIR.r0 - 0.5), WHEEL_TURN = 0.045, WHEEL_ALPHA = 0.85;
  // The hearth's fire: a clump of flames of their own sizes, each flickering on its own, and sparks flying up off it.
  const HEARTH_FIRE = [[0, 0.15, 0, 1.55], [-0.45, 0.05, 0.1, 1.05], [0.5, 0.05, -0.05, 1.1], [-0.15, 0.3, -0.2, 0.85], [0.2, 0, 0.25, 0.8], [0.75, 0, 0.15, 0.55], [-0.8, 0, -0.05, 0.6]];
  // The purple and pink dust rising off the crystal in Shards' chamber and caves, a mote every `every` seconds.
  const SHARD_DUST = { every: 0.06, bits: ["#c77dff", "#ff6ad5", "#e0aaff", "#ff9de6", "#9d4edd"].map((c) => BL.models.particleGeometry(c, 0.07, 1)) };
  // The pixie dust rising off the top level's fire.
  const FIRE_DUST = ["#ffd27a", "#fff3c4", "#ffb347", "#ff9de6", "#ffffff"].map((c) => BL.models.particleGeometry(c, 0.06, 1));
  // Cold Storj's circle in its cave (keep-halls-layout.js `STORJ_CAVE.circle`): the great die's cold
  // dust (`dust`, as the yard's dice by the dock, scene-keep.js `DICE_DUST`), and the `bits` a die taken bursts in; `beams` spectral curtains of light (keep-models.js `auroraBeam(4)`) up
  // out of the hole, none reaching past the die's underside, and as many again below it, from the pool's water up through it, to show
  // whoever dropped in the way back out, `tall` and `wide` m, swaying, pulsing and turned to the view; the die's
  // turn `spin` rad/s and its bob's pace `pace`.
  const STORJ_CIRCLE = { dust: { count: 110, lite: 30, up: 9, slow: 9, far: 70 }, bits: ["#56c6f9", "#a6e4ff", "#ffffff", "#2f9cf0", "#e6f7ff"].map((c) => BL.models.particleGeometry(c, 0.14, 1)),
    beams: 9, tall: [5.5, 7.8], wide: [1.2, 2.2], spin: 0.18, pace: 0.7 };
  const BREW_DUST = ["#ffb347", "#ff8a1e", "#ffd27a", "#ff9d3a"].map((c) => BL.models.particleGeometry(c, 0.05, 1));
  // The ceilings' rune circle: the weapons' loadup rune (keep-icon-data.js `rune`, as keep-models.js `runeCircle` lays
  // on the ground), its white lines a little see-through (`WHEEL_ALPHA`).
  let wheelGeometry = null;
  const runeWheel = () => {
    if (wheelGeometry) return wheelGeometry;
    const image = new Image();
    if (BL.keepIcons && BL.keepIcons.rune) image.src = BL.keepIcons.rune;
    const g = { verts: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], faces: [{ i: [0, 1, 2, 3], color: [0, 0, 0], emissive: 0 }], lines: [], castShadow: false };
    g.imageSurface = { asset: { width: 1048, height: 1048, load: () => image }, rect: [-0.5, -0.5, 1, 1], cutout: true, soft: true, blend: "alpha", bright: 1 };
    return wheelGeometry = g;
  };
  // Its outer ring alone, for the top level's round table (keep-halls-layout.js `TABLE`): the same picture on a flat
  // ring from `inner` of its radius out, so the circle in its middle is left out; `out` m across the table's top,
  // between the open heart and the carved runes, turning slowly the other way to the ceiling's.
  const TABLE_WHEEL = { inner: 0.65, out: 3.93, lift: 0.02, segments: 72 };
  let tableWheelGeometry = null;
  const tableWheel = () => {
    if (tableWheelGeometry) return tableWheelGeometry;
    const W = TABLE_WHEEL, verts = [], faces = [], ri = 0.5 * W.inner;
    for (let k = 0; k < W.segments; k++) { const a = k / W.segments * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); verts.push(c * ri, sn * ri, 0, c * 0.5, sn * 0.5, 0); }
    for (let k = 0; k < W.segments; k++) { const n = (k + 1) % W.segments; faces.push({ i: [2 * k, 2 * k + 1, 2 * n + 1, 2 * n], color: [0, 0, 0], emissive: 0 }); }
    const g = { verts, faces, lines: [], castShadow: false };
    g.imageSurface = runeWheel().imageSurface;
    return tableWheelGeometry = g;
  };
  // The cauldron's brew: its bubbles (`BUBBLES`, `brewLife`), about its rim `RIM` out.
  const BUBBLES = 14, RIM = 1.45, BREW_Y = 1.15;
  // The dice's dust off it (keep-beneath.js `dieDust`), orange with a little of the ice's blue among it.
  const BREW_DUST_UP = [{ count: 100, lite: 24, up: 6.5, slow: 9, far: 45 }, { count: 16, lite: 5, up: 5.5, slow: 12, far: 45 }];
  const brewLife = (s, dt) => {
    for (let i = 0; i < s.bubbles.length; i++) {
      const b = s.bubbles[i], n = b.n;
      b.t += dt;
      if (b.t >= b.life) {
        // A fresh one wells up somewhere on the brew.
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (RIM - 0.25);
        b.x = KC.x + Math.cos(a) * r; b.z = KC.z + Math.sin(a) * r; b.t = 0; b.life = 0.35 + Math.random() * 0.6; b.size = 0.06 + Math.random() * 0.12;
      }
      const k = b.t / b.life, grow = b.size * (0.3 + 0.9 * k);
      n.visible = k < 0.96; n.position.x = b.x; n.position.z = b.z; n.position.y = UPF + BREW_Y + grow * 0.35;
      n.scale.x = n.scale.z = grow; n.scale.y = grow * 0.7;
    }
  };
  const swingLanterns = (list, t) => { for (let i = 0; i < list.length; i++) { const n = list[i]; n.rotation.z = Math.sin(t * 0.8 + n.phase) * 0.14; n.rotation.x = Math.sin(t * 0.55 + n.phase * 1.7) * 0.09; } };

  // ---------- Cold Storj's caves beneath ----------
  // Stood in their own frame (keep-beneath-layout.js): the shaft, seen from either cave; each stretch, drawn while the
  // camera is within `SEE` m of it; the pools' water, the fires in their bowls and the village's; and their light, the
  // fires' warm and the ice's cold.
  const SEE = 115, BENEATH_FIRE = 0.85;
  // How far a die's top stands over the bridge's flags; how tall the light over the pool is; and the abyss's air: its fog and how dark the
  // light that comes from nowhere is there, eased to and from the caves' over its first `ease` m.
  const DIE_PROUD = 0.07, WAY_OUT = { tall: [19, 23] };
  const DEEP = { fog: [0.004, 0.016, 0.03], ambient: 0.13, ease: 8 }, FOG = RENDER_OPTS.fog.slice();
  // The caves' enemies stand out of the dark this near the camera, and are not drawn further off, nor `FOE_LEVEL` above
  // or below it, past the ice between the great ice cave and the caves beneath.
  const FOE_SEEN = 75, FOE_LEVEL = 14;
  // A curtain of light (keep-models.js `auroraBeam(4)`) under `parent`, somewhere within `spread` of (x, z), `tall` high.
  const curtain = (parent, x, z, spread, tall) => {
    const B = STORJ_CIRCLE, n = createNode({ geometry: KM.auroraBeam(4), sightHidden: true });
    addChild(parent, n);
    return { n, x: x + (Math.random() - 0.5) * 2 * spread, z: z + (Math.random() - 0.5) * 2 * spread, tall: tall[0] + Math.random() * (tall[1] - tall[0]), wide: B.wide[0] + Math.random() * (B.wide[1] - B.wide[0]), phase: Math.random() * 10 };
  };
  // One swaying, pulsing and turned to a camera at (cx, cz) in its parent's frame, its foot at `y`.
  const swayCurtain = (b, elapsed, y, cx, cz) => {
    const n = b.n, t = elapsed + b.phase;
    n.position.x = b.x + Math.sin(t * 0.9) * 0.4; n.position.y = y - 0.2; n.position.z = b.z + Math.cos(t * 0.7) * 0.4;
    n.rotation.y = Math.atan2(cx - b.x, cz - b.z);
    n.scale.x = b.wide * (0.8 + 0.25 * Math.sin(t * 1.3)); n.scale.y = b.tall * (0.85 + 0.15 * Math.sin(t * 0.8)); n.scale.z = 1;
    n.smokeOpacity = 0.35 + 0.5 * Math.sin(t * 1.9) ** 2;
  };
  const standBeneath = (s) => {
    const C = L.BENEATH, B = BL.keepBeneath, lite = renderer.kind === "canvas2d", built = B.parts(lite), node = createNode({ position: { x: C.x, y: 0, z: C.z }, visible: false }), flame = BL.blaze.smooth();
    const put = (parent, geometry, x = 0, y = 0, z = 0) => { const n = createNode({ geometry, position: { x, y, z } }); addChild(parent, n); return n; };
    const area = (x) => s.beneath.areas.find((a) => x >= a.x0 - 1 && x <= a.x1 + 1).node;
    s.beneath = { node, shaft: createNode({ position: { x: C.x, y: 0, z: C.z }, visible: false }), areas: [], beams: null, cold: null, bank: 0, wet: false, drip: 0, mist: 0 };
    for (const g of built.shaft) put(s.beneath.shaft, g);
    s.beneath.cold = B.coldDust(s.beneath.shaft, lite, C.x, C.z);
    for (const a of built.areas) { const n = createNode({}); for (const g of a.parts) put(n, g); addChild(node, n); s.beneath.areas.push({ x0: a.x0, x1: a.x1, node: n }); }
    B.water(lite).forEach((g, i) => { put(s.beneath.areas[i ? 2 : 0].node, g).sightHidden = true; });
    const fire = (x, y, z, k, reach = 9.5) => {
      const n = createNode({ geometry: flame, position: { x, y, z }, scale: { x: k, y: k, z: k }, sightHidden: true });
      addChild(area(x), n); s.flames.push({ node: n, base: k, phase: s.flames.length * 1.3 });
      lamp(s, C.x + x, y + 0.7, C.z + z, reach, [1.7, 0.85, 0.34]);
    };
    for (const [x, z] of LOW.BOWLS) { LOW.airOver(x, z); const y = LOW.AIR.floor; put(area(x), B.bowl(), x, y, z); fire(x, y + B.BOWL_FIRE - 0.06, z, BENEATH_FIRE); }
    // And one either side of each flight's head over the bridge.
    { const Q = LOW.STAIRS; for (const [x, z] of Q.bowls) for (const e of [-1, 1]) { put(area(Q.x), B.bowl(), Q.x + x, Q.y1, e * z); fire(Q.x + x, Q.y1 + B.BOWL_FIRE - 0.06, e * z, BENEATH_FIRE, 13); } }
    // The bridge's cressets, and the ice dice set in its path, each tipped with the deck and turned its own way.
    { const Q = LOW.BRIDGE; for (const [z, y, u] of Q.cressets) fire(Q.x0 - u, y + 0.42, z, 1.1, 13);
      const size = Q.die, die = KM.iceDie(lite ? 1 : 0), span = area((Q.x0 + Q.x1) / 2);
      for (const d of Q.dice) {
        const bed = createNode({ position: { x: d.x, y: d.y + DIE_PROUD - size / 2, z: d.z }, rotation: { x: 0, y: 0, z: d.tilt } }), n = createNode({ geometry: die, rotation: { x: 0, y: d.turn - Math.PI / 2, z: 0 }, scale: { x: size, y: size, z: size } });
        addChild(n, createNode({ geometry: B.numeral(d.n), sightHidden: true })); addChild(bed, n); addChild(span, bed);
      } }
    // And torches up either parapet of both, a light to each pair.
    { const Q = LOW.STAIRS, at = area(Q.x);
      for (const T of Q.torches) for (const e of [-1, 1]) {
        put(at, B.torch(), Q.x + T.x, T.y, e * T.z);
        const n = createNode({ geometry: flame, position: { x: Q.x + T.x, y: T.y + B.TORCH_FIRE - 0.04, z: e * T.z }, scale: { x: 0.62, y: 0.62, z: 0.62 }, sightHidden: true });
        addChild(at, n); s.flames.push({ node: n, base: 0.62, phase: s.flames.length * 1.3 });
        if (T.x > 0) lamp(s, C.x + Q.x, T.y + 1.1, C.z + e * T.z, 10, [1.7, 0.85, 0.34]);
      } }
    const cold = (x, y, z, reach, k = 1) => lamp(s, C.x + x, y, C.z + z, reach, [0.34 * k, 0.72 * k, 1.35 * k]);
    cold(LOW.POOL.x, LOW.Y.bed + 6, 0, 19, 0.75); cold(LOW.POOL.x - 6, LOW.Y.bed + 12, 5, 14, 0.7); cold(LOW.POOL.x + 2, LOW.ROOF - 1.5, -9, 12, 0.8);
    cold(112, LOW.Y.base + 3, 1, 10, 0.55); cold(126, LOW.Y.base + 3, -3, 10, 0.55); cold(146, LOW.Y.base + 3.4, 0, 11, 0.6);
    cold(LOW.HALL.basin.x, LOW.HALL.basin.water + 2.4, LOW.HALL.basin.z, 16, 0.85); cold(158, LOW.Y.base + 6, -12, 14, 0.7); cold(193, LOW.Y.base + 6, -12, 14, 0.7); cold(175, LOW.Y.base + 8, 14, 15, 0.6);
    for (const G of LOW.GATES) cold(G.x + Math.sin(G.turn) * 2.2, G.y + 1.8, G.z + Math.cos(G.turn) * 2.2, 8, 1.1);
    for (const x of [-13, 0, 13]) cold(LOW.VILLAGE.x + x, LOW.Y.base + 7, x ? 0 : 9, 15, 0.6);
    // The curtains of light over the pool, up through the hole.
    s.beneath.beams = [];
    for (let i = 0; i < STORJ_CIRCLE.beams; i++) s.beneath.beams.push(curtain(s.beneath.areas[0].node, LOW.HOLE.x, LOW.HOLE.z, LOW.HOLE.r * 0.6, WAY_OUT.tall));
    // The Frost Warden's arena past the last gate: its bars a part of their own that lift, the torches on its wall, and the
    // cold dust off the ice dice a win leaves in it (`arenaDice`).
    {
      const V = LOW.ARENA, home = area(V.x), spots = [];
      for (const T of B.ARENA_TORCHES) {
        const n = createNode({ geometry: flame, position: { x: T.x, y: T.y + B.TORCH_FIRE - 0.04, z: T.z }, scale: { x: 1.3, y: 1.3, z: 1.3 }, sightHidden: true });
        put(home, B.torch(), T.x, T.y, T.z); addChild(home, n); s.flames.push({ node: n, base: 1.3, phase: s.flames.length * 1.3 });
        lamp(s, C.x + T.x + Math.sin(T.turn) * 0.8, T.y + 1.2, C.z + T.z + Math.cos(T.turn) * 0.8, 19, [1.9, 0.95, 0.38]);
      }
      for (let i = 0; i < ARENA.spots; i++) spots.push({ x: 0, y: LOW.Y.base + 0.1, z: 0, r: 0.75, on: false });
      s.beneath.arena = { bars: put(area(LOW.FAR_GATE.x), built.bars), hallBars: put(home, built.hallBars), sealed: false, hallLift: 1, home, dice: [], spots, dust: B.dieDust(home, lite, spots, ARENA.dust, C.x, C.z), rules: null, king: null, guard: null, phase: -1, was: false, up: true, lift: 1, ask: 0, told: false, again: false, free: false, turned: false, look: [], inside: [{ id: 1, own: false }], none: [] };
      LOW.ARENA.shut = LOW.ARENA.hall.shut = false;
      // A cold light in the middle, and four up under the ice of its roof.
      cold(V.x, LOW.Y.base + 6, 0, 30, 0.8); for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; cold(V.x + Math.cos(a) * 15, LOW.Y.base + 11, Math.sin(a) * 15, 18, 0.9); }
      cold(V.front + 2.4, LOW.Y.base + 3, 0, 7, 0.6);
    }
    addChild(root, node, s.beneath.shaft);
  };
  // The Frost Warden's arena (keep-boss.js, whose rules the Keep object runs, or with no object this page for its visitor
  // alone). Its gate rides up `up` s and falls `down` s; whoever stands under it as it falls is put on whichever side they
  // were more on. The hallway's behind goes the same (`hallRise`), falling once he has come out, and anyone still in there is put out of it.
  // The ice dice a win leaves float there, `size` on a side, till each is taken by whoever comes within
  // `near` m of it and is owed one; taken, it is gone in a flash (`pop` s), and blue beams stand round whoever took it.
  // One it is shut to (`diceOpen`) is told why within `turn` m of the gate.
  // `warn` s before the arena is cleared (`STAY`) its visitor is told, and then seen out to the dock, given their die first.
  const BOSS = BL.keepBoss, ARENA = { size: 0.75, near: 1.5, rise: 5.5, hallRise: 9.4, up: 2.6, down: 0.55, pop: 0.45, warn: 30, turn: 5, spots: 8, dust: { count: 130, lite: 40, up: 3.4, slow: 6, far: 60 } };
  const DIE_AT = { x: 0, z: 0 };
  // The `i`th die's nodes, made the first time so many are out.
  const arenaDie = (A, i) => {
    if (A.dice[i]) return A.dice[i];
    const lite = renderer.kind === "canvas2d" ? 1 : 0, n = createNode({ geometry: KM.iceDie(lite), scale: { x: ARENA.size, y: ARENA.size, z: ARENA.size }, visible: false }), glow = createNode({ geometry: KM.whiteDisc(), sightHidden: true, visible: false });
    addChild(n, createNode({ geometry: KM.iceDiePips(lite), sightHidden: true })); addChild(A.home, n, glow);
    return A.dice[i] = { n, glow, there: false, by: -1, pop: -1 };
  };
  // Every die of the win, floating or just taken (`taken`: each one's taker, 0 for none).
  const arenaDice = (s, A, dt, elapsed, taken) => {
    const C = L.BENEATH, eye = camera.position;
    for (let i = 0; i < Math.max(taken.length, A.dice.length); i++) {
      const d = arenaDie(A, i), there = i < taken.length && !taken[i], S = A.spots[i], g = d.glow, was = d.there;
      if (there) { LOW.dieAt(i, taken.length, DIE_AT); d.n.position.x = g.position.x = DIE_AT.x; d.n.position.z = g.position.z = DIE_AT.z; }
      d.there = there;
      const y = LOW.Y.base + LOW.ARENA.die.y + Math.sin(elapsed * 1.3 + i) * 0.12, x = C.x + d.n.position.x, z = C.z + d.n.position.z;
      if (was && !there && i < taken.length) {
        dieGone(d, x, y, z);
        // Another player's: the beams stand round them.
        if (taken[i] !== meId()) { const other = remotes && remotes.body(taken[i]); if (other) { s.cave.foes.dieBeams(other); audio.item(); } }
      }
      if (S) { S.on = there; S.x = d.n.position.x; S.z = d.n.position.z; }
      if (d.pop >= 0 && (d.pop += dt) > ARENA.pop) d.pop = -1;
      d.n.visible = there; g.visible = there || d.pop >= 0;
      if (!g.visible) continue;
      g.rotation.y = Math.atan2(eye.x - x, eye.z - z);
      if (!there) { const u = d.pop / ARENA.pop; g.scale.x = g.scale.y = g.scale.z = 1.6 + 4.4 * u; g.smokeOpacity = (1 - u) * (1 - u); continue; }
      d.n.position.y = g.position.y = y; d.n.rotation.y = elapsed * 0.6 + i; d.n.rotation.x = Math.sin(elapsed * 0.7 + i) * 0.3; d.n.rotation.z = Math.cos(elapsed * 0.5 + i) * 0.25;
      g.scale.x = g.scale.y = g.scale.z = 2.3 + 0.2 * Math.sin(elapsed * 2.2 + i); g.smokeOpacity = 0.32 + 0.08 * Math.sin(elapsed * 2.2 + i);
    }
    A.dust(camera, CALM.matches ? 0 : elapsed, taken.length > 0);
  };
  // The page's own rules over its own enemies, for a visitor with no Keep object.
  const arenaRules = (A, F) => BOSS.create({ boss: A.king, guard: A.guard, summons: F.foes.foes.filter((k) => k.S.from === LOWF.WITH), x: L.BENEATH.x, z: L.BENEATH.z, rand: Math.random, isUp: (k) => k.dead < 0, free: (k) => !!k.gone,
    stand: (k) => { k.root.visible = true; F.foes.stand(k); }, roar: (k) => { if (k.dead >= 0 || k.quakeT >= 0 || k.roarT >= 0 || k.held > 0 || k.frozen > 0) return false; F.foes.roar(k); return true; },
    drop: F.foes.drop, fell: F.foes.fell, clear: F.foes.gone });
  const arenaLife = (s, dt, elapsed, driven, who, feet, inLow) => {
    const A = s.beneath.arena, R = LOW.ARENA, C = L.BENEATH, F = s.cave;
    if (!inLow || !F) return;
    const link = BL.keepLink, linked = link.cave && !!link.caveBoss, me = linked ? meId() : 1, lx = who.x - C.x, lz = who.z - C.z, inside = !!driven && !leaving && LOW.inArena(lx, lz), own = BL.keepPurse.owns("die");
    if (!A.king) { A.king = F.foes.foes.find((k) => k.S.roar); A.guard = F.foes.foes.find((k) => k.S.guard); A.rules = arenaRules(A, F); }
    const k = A.king;
    if (A.was && !linked) A.rules.reset();
    if (A.again) { A.again = false; if (!linked) { k.dead = 10; k.landed = true; k.hp = 0; k.root.visible = false; A.guard.dead = 10; A.guard.landed = true; A.guard.hp = 0; A.guard.root.visible = false; A.rules.win([1]); } }
    A.was = linked;
    if (!linked) { A.inside[0].own = own; A.rules.step(dt, inside ? A.inside : A.none); A.look = A.rules.look(); }
    const B = linked ? link.caveBoss : A.look, was = A.phase, P = BOSS.PHASE;
    A.phase = B.p; k.most = B.max;
    if (linked) {
      k.safe = B.p < P.fighting; A.guard.still = B.p === P.waiting;
      // One come down after he had fallen finds him gone, not standing there.
      if (B.p === P.won && k.dead < 0 && !link.caveRow(k.S.share)) { k.dead = 60; k.hp = 0; k.root.visible = false; }
    }
    // Whoever is down there hears him before they see him, out of the hallway.
    if (was >= 0 && was < P.fighting && B.p === P.fighting) audio.wardenGrowl(C.x + R.hall.x0 + 6, LOW.Y.base + 5, C.z);
    if (inside && was >= 0 && B.p !== was) {
      if (B.p === P.gathering) hud.toast(`The gate falls in ${BOSS.GATHER} seconds`);
      else if (B.p === P.horde) hud.toast("The gate is down. There's no way out");
      else if (B.p === P.won && own) hud.toast("The Frost Warden is beaten. Throw your ice die to leave");
    }
    // Shut to a visitor who has not taken the blue mage's quest and has no ice die (scene-keep.js `diceOpen`), on their own page
    // alone; never to one already in.
    const held = !inside && !A.free && !BL.keepQuests.diceOpen("frost"), up = B.p < P.horde && !held;
    if (held && driven && !leaving && lx > R.front - ARENA.turn && Math.abs(lz) < R.way.half + 2) { if (!A.turned) { A.turned = true; hud.toast(`The gate stays shut. ${BL.keepQuests.diceTurned("frost")}`); } }
    else if (!held || lx < R.front - ARENA.turn * 2) A.turned = false;
    // As it is when they come down, without a sound.
    if (was < 0) { A.up = up; A.lift = up ? 1 : 0; }
    if (up !== A.up) {
      A.up = up; audio.portcullis(C.x + R.front, LOW.Y.base + 2, C.z, up);
      if (!up && driven && Math.abs(lz) < R.way.half + 0.6 && lx > R.front - 0.5 && lx < R.front + 1.7) driven.root.position.x = C.x + R.front + (lx > R.front + 0.6 ? 1.8 : -0.8);
    }
    A.lift = clamp(A.lift + dt / (up ? ARENA.up : -ARENA.down), 0, 1);
    A.bars.position.y = ARENA.rise * A.lift * (2 - A.lift);
    R.shut = !up || A.lift < 0.55;
    // The hallway's, behind him.
    const sealed = !!B.hall;
    if (was < 0) { A.sealed = sealed; A.hallLift = sealed ? 0 : 1; }
    if (sealed !== A.sealed) {
      A.sealed = sealed; audio.portcullis(C.x + R.hall.bars, LOW.Y.base + 4, C.z, !sealed);
      if (sealed && driven && lx > R.hall.x0 - 0.6 && feet > LOW.Y.base - 2) driven.root.position.x = C.x + R.hall.x0 - 1.8;
    }
    A.hallLift = clamp(A.hallLift + dt / (sealed ? -ARENA.down : ARENA.up), 0, 1);
    A.hallBars.position.y = ARENA.hallRise * A.hallLift * (2 - A.hallLift); A.hallBars.visible = A.hallLift < 1;
    R.hall.shut = sealed;
    arenaDice(s, A, dt, elapsed, B.dice);
    if (B.p !== P.won || !driven || leaving) { A.told = false; return; }
    // Theirs: come by it, or whichever is left as they are about to be seen out.
    const owed = B.owed.includes(me), late = B.t > BOSS.STAY - BOSS.LAST;
    A.ask -= dt;
    if (inside && owed && !own && A.ask <= 0) {
      let by = late;
      for (let i = 0; i < B.dice.length && !by; i++) if (!B.dice[i]) { LOW.dieAt(i, B.dice.length, DIE_AT); by = Math.hypot(lx - DIE_AT.x, lz - DIE_AT.z) < ARENA.near && Math.abs(feet - LOW.Y.base) < 2.5; }
      if (by) { if (linked) { A.ask = 0.6; link.askDie(); } else if (A.rules.take(1, lx, lz) >= 0) A.look = A.rules.look(); }
    }
    const mine = (linked ? B : A.look).dice.indexOf(me);
    if (mine >= 0 && !own) dieTaken(driven, B.who, me, mine);
    if (!inside) return;
    if (!A.told && B.t > BOSS.STAY - ARENA.warn && B.t < BOSS.STAY) { A.told = true; hud.toast(`The arena clears in ${ARENA.warn} seconds`); }
    if (B.t > BOSS.STAY) { hud.toast("The arena has cleared. You're on Cold Storj's dock"); leaveTo("keep", "storj-dock"); }
  };
  const meId = () => (BL.net.state.me && BL.net.state.me.id) || 0;
  // A die gone from the arena: a flash where it was, and its light thrown out in bits.
  const dieGone = (d, x, y, z) => {
    d.pop = 0;
    const B = STORJ_CIRCLE.bits;
    for (let i = 0; i < 36; i++) { const a = Math.random() * TAU, e = (Math.random() - 0.35) * 2.4, v = 1.5 + Math.random() * 2.5; fx.spawnParticle(B[i % B.length], x, y, z, Math.cos(a) * v, e + 0.8, Math.sin(a) * v, 0.5 + Math.random() * 0.6, 4, 1.5, -1e3); }
  };
  // The visitor's own, the `i`th, won with `who` (`[id, name]` each).
  const dieTaken = (cave, who, me, i) => {
    if (!BL.keepPurse.grant("die")) return;
    BL.keepArms.rearm();
    audio.item(); audio.portalOpen(cave.root.position.x, cave.root.position.y, cave.root.position.z);
    scene.cave.foes.dieBeams(cave);
    const M = BL.net.state.me, others = [];
    for (const w of who) if (Array.isArray(w) && w[0] !== me) others.push(typeof w[1] === "string" && w[1] ? w[1] : "another Ooga");
    // The blue mage's quest is done with it, said once the die's own window has closed.
    let won = BL.keepQuests.diceWon("frost");
    BL.keepDieTold.show((on) => { if (pilot) pilot.setMenuOpen(on); if (!on && won && hud && !leaving) { BL.keepQuests.diceTell(won, audio, hud.toast); won = null; } }, M ? M.display || M.login || "" : "", others, i);
  };
  // What of them shows this frame, the splash of whoever drops into the water, the cold dust up out of the hole, the mist
  // over the abyss, and whoever falls into it woken on the bank they came from.
  const WET = ["#bfe9ff", "#7cc4ff", "#ffffff"].map((c) => BL.models.particleGeometry(c, 0.09, 1)), MIST = ["#9fd4f2", "#d6effb"].map((c) => BL.models.particleGeometry(c, 0.05, 1));
  const splash = (x, y, z, n, force) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = 0.3 + Math.random() * 0.3, v = (0.5 + Math.random()) * force; fx.spawnParticle(WET[i % WET.length], x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * v * 0.5, v, Math.sin(a) * v * 0.5, 0.6 + Math.random() * 0.5, 5, 9, y - 0.2); } };
  const beneathLife = (s, dt, elapsed, driven, who, feet, inLow, near) => {
    const B = s.beneath, C = L.BENEATH, cx = camera.position.x - C.x, cz = camera.position.z - C.z, up = camera.position.y > C.under;
    B.shaft.visible = near; B.node.visible = inLow || near;
    if (!B.node.visible) return;
    if (near) B.cold(camera, CALM.matches ? 0 : elapsed);
    for (let i = 0; i < B.areas.length; i++) { const a = B.areas[i]; a.node.visible = up ? i === 0 : cx > a.x0 - SEE && cx < a.x1 + SEE; }
    const lx = who.x - C.x, lz = who.z - C.z;
    if (inLow && B.areas[0].node.visible) {
      for (let i = 0; i < B.beams.length; i++) swayCurtain(B.beams[i], elapsed, LOW.Y.water, cx, cz);
    }
    for (let i = 0; i < B.beams.length; i++) B.beams[i].n.visible = inLow;
    if ((B.mist -= dt) <= 0) {
      B.mist = 0.05 + Math.random() * 0.06;
      if (cx > LOW.BRIDGE.x0 - 14 && cx < LOW.BRIDGE.x1 + 14) fx.spawnParticle(MIST[(Math.random() * 2) | 0], C.x + LOW.BRIDGE.x0 + Math.random() * (LOW.BRIDGE.x1 - LOW.BRIDGE.x0), LOW.Y.base - 14 + Math.random() * 11, C.z + (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4, 4 + Math.random() * 2, 2, -0.05, -100);
    }
    if (!inLow || !driven) { B.wet = false; return; }
    const water = Math.hypot(lx - LOW.POOL.x, lz) < LOW.POOL.r && LOW.airOver(lx, lz) && LOW.AIR.floor < LOW.Y.water ? LOW.Y.water : LOW.airOver(lx, lz) && LOW.AIR.floor < LOW.HALL.basin.water && lx > LOW.HALL.x0 && lx < LOW.HALL.x1 ? LOW.HALL.basin.water : NaN, wet = feet < water;
    if (wet && !B.wet) splash(who.x, water + 0.05, who.z, 26, 3.4);
    B.wet = wet;
    if (lx < LOW.BRIDGE.x0) B.bank = 0; else if (lx > LOW.BRIDGE.x1) B.bank = 1;
    if (lx > LOW.BRIDGE.x0 && lx < LOW.BRIDGE.x1 && feet < BL.keepBeneath.bedAt(lx, lz)) {
      const at = LOW.BRIDGE.banks[B.bank], p = driven.root.position;
      p.x = C.x + at.x; p.z = C.z + at.z; p.y = driven.baseY + at.y; driven.hop = driven.hopV = 0; driven.root.rotation.y = at.yaw;
      pilot.navigate({ position: { x: p.x, y: at.y, z: p.z }, yaw: at.yaw - Math.PI, pitch: 0.2, dist: 4.5 });
      hud.toast("The ice gives you back to the bank you came from");
    }
    // Off the broken end of the hallway behind the arena: back in the arena, before its mouth.
    if (lx > LOW.ARENA.hall.x0 && feet < LOW.LOST) {
      const p = driven.root.position, x = C.x + LOW.ARENA.hall.x0 - 4;
      p.x = x; p.z = C.z; p.y = driven.baseY + LOW.Y.base; driven.hop = driven.hopV = 0; driven.root.rotation.y = -Math.PI / 2;
      pilot.navigate({ position: { x, y: LOW.Y.base, z: C.z }, yaw: -Math.PI * 1.5, pitch: 0.2, dist: 4.5 });
      hud.toast("The dark gives you back to the arena");
    }
  };

  // Cold Storj's caves' enemies (keep-beneath-foes.js), a foe world of their own that stands in for the halls' while the
  // visitor is in the caves beneath it: following the Keep object's rows, or with no object run here. Out of the caves they are
  // neither shown nor moved.
  const beneathFoes = (s, dt, driven, who, feet, inside) => {
    const W = s.cave, on = inside && !!driven;
    BL.keepLink.caveStand(dt, on ? who.x : null, feet, who.z, BL.keepPurse.owns("die"));
    if (on === W.group.visible) return;
    W.group.visible = on;
    if (s.foes && s.foes.loading) s.foes.cancelLoad();
    if (s.foes) s.foes.settleFlights();
    s.foes = on ? W.foes : s.foesHome;
  };
  const caveSeen = (s) => {
    if (!s.cave.group.visible) return;
    const L0 = s.cave.foes.foes, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < L0.length; i++) { const k = L0[i]; if (k.dead < 0) k.root.visible = !k.safe && Math.abs(k.x - cx) < FOE_SEEN && Math.abs(k.z - cz) < FOE_SEEN && Math.abs(k.y - cy) < FOE_LEVEL; }
  };
  // The air over the abyss: its dark comes on as the camera goes out over it.
  const deepAir = (inLow) => {
    const B = LOW.BRIDGE, x = camera.position.x - L.BENEATH.x, k = inLow ? clamp(Math.min(x - B.x0, B.x1 - x) / DEEP.ease + 0.5, 0, 1) : 0;
    for (let i = 0; i < 3; i++) RENDER_OPTS.fog[i] = FOG[i] + (DEEP.fog[i] - FOG[i]) * k;
    return k;
  };

  // How dark Cold Storj's hall is (`ambient`): its dark comes on over `ease` as the camera comes out of the tunnel.
  const HALL_DARK = { ambient: 0.16, ease: 8 };
  const hallDark = (inHall) => inHall ? clamp((camera.position.x - (L.STORJ_CAVE.x + L.STORJ_CAVE.hall.at - L.STORJ_CAVE.hall.a)) / HALL_DARK.ease + 0.5, 0, 1) : 0;
  // A shark has rammed the glass (keep-shark.js) at `hit`, in the hall's frame: the thud, the room jolted and chips of
  // ice thrown in off the pane.
  const RAMMED = { bits: ["#dff4ff", "#a6e4ff", "#7cc4ff", "#ffffff"].map((c) => BL.models.particleGeometry(c, 0.16, 1)), chips: 26, jolt: 0.4 }, AT_GLASS = { x: 0, y: 0, z: 0 };
  const rammed = (s, hit) => {
    const x = L.STORJ_CAVE.x + L.STORJ_CAVE.hall.at + hit.x, z = L.STORJ_CAVE.z + hit.z;
    if (audio) audio.glassThud(x, hit.y, z);
    if (s.foes) s.foes.rumble(RAMMED.jolt);
    for (let i = 0; i < RAMMED.chips; i++) {
      const a = (Math.random() - 0.5) * 3.2, up = (Math.random() - 0.5) * 2.6, out = 1 + Math.random() * 3.5, side = a * 0.8 + (Math.random() - 0.5);
      fx.spawnParticle(RAMMED.bits[i % RAMMED.bits.length], x - hit.nz * a - hit.nx * 0.3, hit.y + up, z + hit.nx * a - hit.nz * 0.3, -hit.nx * out - hit.nz * side, 0.5 + Math.random() * 2, -hit.nz * out + hit.nx * side, 0.7 + Math.random() * 0.7, 8, 9, -100);
    }
  };

  // ---------- the halls for a visit ----------
  const build = () => {
    const s = { lamps: [], order: null, flames: [], crows: [], pendulums: [], wheels: [], swingers: [], foes: null, lava: 0, brewDust: [], fireDust: 0, shardDust: 0, cave: null, alchemy: null, sparkAt: 0, bubbles: [], portal: null, seats: [], candles: null, candleNodes: [], outside: null };
    addChild(root, createNode({ geometry: HM.halls() }), createNode({ geometry: HM.liner() }), createNode({ geometry: HM.floors() }));
    // Outpost Island's towers' insides are drawn only while the visitor is in one (`s.outposts`).
    s.outposts = [];
    for (const t of L.TOWERS) {
      const inside = createNode({ geometry: HM.towerInside(t.tall ? 1 : 0)(), position: { x: t.x, y: 0, z: t.z } }), liner = createNode({ geometry: HM.towerLiner(t.tall ? 1 : 0), position: { x: t.x, y: 0, z: t.z } });
      addChild(root, inside, liner);
      if (t.outpost) s.outposts.push({ t, nodes: [inside, liner] });
    }
    // The volcano's cave: its rock, the night at its mouth, and the light of its lava, of the fire in the cracks of
    // its way in, and of whatever lies past each path's rockfall.
    {
      const C = L.CAVE, P = C.path, far = P.from + P.len - 1.6;
      addChild(root, createNode({ geometry: HM.cave() }), createNode({ geometry: BL.models.box({ w: 0.1, h: 8, d: 11, color: "#0b1226", emissive: 0.5 }), position: { x: C.x + C.grid.x0 + 0.7, y: 3.2, z: C.z }, sightHidden: true }));
      lamp(s, C.x + C.lava.at, -C.entry.drop + 1.6, C.z + C.lava.z, 24, LAVA_TINT);
      lamp(s, C.x + C.lava.at - 5, -C.entry.drop + 1.2, C.z + C.lava.z - 1, 14, LAVA_TINT);
      lamp(s, C.x + 12, -2.5, C.z, 13, LAVA_TINT);
      lamp(s, C.x + 1.5, 3, C.z, 10, [0.35, 0.45, 0.8]);
      C.paths.forEach((a, i) => lamp(s, C.x + C.chamber.at + Math.cos(a) * far, -C.entry.drop + 2.4, C.z + Math.sin(a) * far, 10, PATH_TINTS[i]));
    }
    // Shards' caves: their amethyst, the night at their mouth, the crystal standing in the chamber and in each cave
    // where the renderer draws glass, and its glow; the torches down each tunnel are lamps (keep-halls-models.js).
    {
      const C = L.SHARDS_CAVE, H = C.chamber, deep = -C.entry.drop, far = H.r + C.tunnel.len + C.room.r - 1;
      addChild(root, createNode({ geometry: HM.shardsCave() }), createNode({ geometry: BL.models.box({ w: 0.1, h: 8, d: 7, color: "#0b1226", emissive: 0.5 }), position: { x: C.x + C.grid.x0 + 0.7, y: 3, z: C.z }, sightHidden: true }));
      if (renderer.kind === "webgl2") addChild(root, createNode({ geometry: HM.shardsCaveCrystals(), sightHidden: true }));
      lamp(s, C.x + H.at, deep + 3, C.z, 14, SHARD_TINT);
      s.shardSites = [[C.x + H.at, C.z], ...C.tunnels.map((a) => [C.x + H.at + Math.cos(a) * far, C.z + Math.sin(a) * far])];
      C.tunnels.forEach((a) => lamp(s, C.x + H.at + Math.cos(a) * far, deep + 2.5, C.z + Math.sin(a) * far, 9, SHARD_TINT));
    }
    // Cold Storj's great cave: the night at its tunnel's mouth; the tunnel and the hall (keep-storj-cave.js) and the
    // sea round them, drawn only while the visitor is in the cave, the sea's reef stood the first time they are
    // (`storjSea`); the hall dark, but for a low cold light over its middle and at the tunnel's foot and the sea's blue
    // in at the glass; the torches down the tunnel are lamps.
    {
      const C = L.STORJ_CAVE, H = C.hall, F = { x: C.x + H.at, z: C.z }, deep = -C.entry.drop, hall = BL.keepStorjCave.hall(renderer.kind === "canvas2d");
      addChild(root, createNode({ geometry: BL.models.box({ w: 0.1, h: 9, d: 9, color: "#0b1226", emissive: 0.5 }), position: { x: C.x + C.grid.x0 + 0.7, y: 3.5, z: C.z }, sightHidden: true }));
      s.storj = createNode({ position: { x: C.x + H.at, y: 0, z: C.z }, visible: false });
      const tunnel = BL.keepStorjCave.tunnel(renderer.kind === "canvas2d");
      for (const g of [hall.floor, hall.wall, hall.vault, hall.pane, hall.numeral, tunnel.floor, tunnel.wall]) addChild(s.storj, createNode({ geometry: g }));
      addChild(root, s.storj);
      s.storjSea = null;
      lamp(s, F.x, deep + 6, F.z, 22, DEEP_ICE_TINT);
      lamp(s, C.x + C.entry.len - 2, deep + 4, C.z, 14, DEEP_ICE_TINT);
      // Four up under the ice of its roof, as in the arena.
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; lamp(s, F.x + Math.cos(a) * H.a * 0.5, deep + 16, F.z + Math.sin(a) * H.b * 0.5, 20, ROOF_TINT); }
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) * TAU / 6; lamp(s, F.x + Math.cos(a) * (H.a - 8), deep + 5, F.z + Math.sin(a) * (H.b - 8), 20, WINDOW_TINT); }
      // Over the hole in its middle (keep-beneath-layout.js `HOLE`) the great die, and the curtains of light up
      // out of the hole; all in the cave's own node, shown with it.
      const Q = C.circle, ox = C.x + H.at, lite = renderer.kind === "canvas2d" ? 1 : 0, die = KM.iceDie(lite), pips = KM.iceDiePips(lite);
      const at = (x, z) => ({ x: x - ox, z: z - C.z });
      const c = at(Q.x, Q.z);
      s.storjDie = createNode({ geometry: die, position: { x: c.x, y: deep + Q.die.y, z: c.z }, scale: { x: Q.die.size, y: Q.die.size, z: Q.die.size } });
      addChild(s.storjDie, createNode({ geometry: pips, sightHidden: true }));
      addChild(s.storj, s.storjDie);
      s.storjBeams = [];
      for (let i = 0; i < STORJ_CIRCLE.beams; i++) s.storjBeams.push(curtain(s.storj, c.x, c.z, LOW.HOLE.r * 0.6, STORJ_CIRCLE.tall));
      { const spots = [{ x: c.x, y: 0, z: c.z, r: Q.die.size / 2, on: true }]; s.storjCircle = { spots, dust: BL.keepBeneath.dieDust(s.storj, !!lite, spots, STORJ_CIRCLE.dust, ox, C.z) }; }
      lamp(s, Q.x, deep + 3, Q.z, 16, DEEP_ICE_TINT);
      standBeneath(s);
    }
    // What each door shows of the yard outside.
    addChild(root, createNode({ geometry: HM.glimpse(4), position: { x: 0, y: 0, z: 2.2 }, rotation: { x: 0, y: Math.PI, z: 0 }, sightHidden: true }));
    for (const t of L.TOWERS) addChild(root, createNode({ geometry: HM.glimpse(3), position: { x: t.x, y: 0, z: t.z + L.RO + 1.8 }, rotation: { x: 0, y: Math.PI, z: 0 }, sightHidden: true }));
    // The furniture; the top level's high seats (keep-couch.js `throne`) are kept, plainer from further off (`throneLook`).
    s.thrones = [];
    for (const p of L.PROPS) {
      const k = p.size || 1, g = HM.prop(renderer.kind === "canvas2d" && p.k === "pillar" ? { k: "pillarFar" } : p), node = g && createNode({ geometry: g, position: { x: p.x, y: p.y, z: p.z }, rotation: { x: 0, y: p.turn, z: 0 }, scale: { x: k, y: k, z: k } });
      if (g) addChild(root, node);
      if (p.k === "roofChair" || p.k === "armchair") s.thrones.push({ node, level: 2, of: BL.keepCouch.throne });
      if (p.k === "cauldron") s.thrones.push({ node, level: 2, of: HM.cauldron });
      if (p.k === "station") s.thrones.push({ node, level: 2, of: HM.lectern });
      // The fireplace, plainer from further off (`hearthLook`), and the ship in its crest, near and far.
      if (p.k === "mantel") {
        const H = BL.keepHearth, Q = H.SHIP, berth = createNode({ position: { x: Q.x, y: Q.y, z: Q.z }, scale: { x: 1, y: 1, z: Q.flat } }), lite = renderer.kind === "canvas2d";
        const moor = (parts) => { const ship = createNode({ rotation: { x: 0, y: Q.yaw, z: 0 }, scale: { x: Q.k, y: Q.k, z: Q.k } }); for (const q of parts) addChild(ship, BL.keepLongship.part(q, true)); addChild(berth, ship); return ship; };
        addChild(node, berth);
        s.hearth = { node, level: 2, far: moor(lite ? H.plain() : H.ship(false)), near: lite ? null : moor(H.ship(true)) };
        if (s.hearth.near) s.hearth.near.visible = false;
        for (const [x, y, z, k] of H.FLAMES) addFlame(s, BL.blaze.smooth(), p.x + x, p.y + y, p.z + z, k);
      }
      // The kit's barrels (keep-models.js `kit`) are named when pointed at, as the yard's are.
      const c = KM.kit(p.k);
      if (c) for (let i = 0, P = c.picks, cs = Math.cos(p.turn), sn = Math.sin(p.turn); i < P.length; i += 6) {
        const node = createNode({ position: { x: p.x + P[i + 2] * cs + P[i + 4] * sn, y: p.y + P[i + 3], z: p.z - P[i + 2] * sn + P[i + 4] * cs } });
        BL.scene.updateWorld(node);
        input.add(node, { kind: "keep-piece", piece: P[i] }, { radius: Math.max(0.35, P[i + 5]) });
        targets.push(node);
      }
    }
    // The couch before the hearth (keep-couch.js), plainer from further off (`couchLook`).
    s.couch = { node: createNode({ geometry: BL.keepCouch.mesh[2](), position: { x: L.COUCH.x, y: 0, z: L.COUCH.z } }), level: 2 }; addChild(root, s.couch.node);
    // The white mages (keep-mage.js): one behind each of the top level's seats, in a node of his own that turns him to
    // the fire, on his ring of light; all of them in the first one's clothes. And the orange one (`elder`) in the middle of
    // the Shield Hall, in his own, dust rising off his ring and his staff as off Cold Storj's.
    s.mages = [];
    for (const q of L.MAGES) {
      const stand = createNode({ position: { x: q.x, y: q.y, z: q.z }, rotation: { x: 0, y: q.yaw, z: 0 } }), mage = BL.keepMage.create(renderer.kind === "canvas2d", q.elder ? "black" : "white", { like: s.mages.length && !q.elder ? s.mages[0].mage : null, roam: MAGE_ROAM });
      mage.place(0, 0, q.r); addChild(stand, mage.node); addChild(root, stand);
      s.mages.push({ q, stand, mage, ring: BL.keepRing.create(stand, MAGE_RING, true) });
    }
    s.elder = s.mages.find((g) => g.q.elder);
    { const { RISING } = BL.keepRises, dust = (D) => BL.keepBeneath.risingDust(root, renderer.kind === "canvas2d", D, true); s.elder.dust = { ring: dust(RISING.ring), staff: dust(RISING.staff) }; }
    // The seats, as the crew sits its player in one: the stand-up spot a pace in front of each.
    for (const q of L.SEATS) s.seats.push({ kind: "chair", seatFront: q.throne ? .69 : .5, frontClearance: q.walk ? .12 : .31, counterHeight: q.walk ? .92 : .725, trimHeight: q.throne ? .08 : .055, reach: q.throne ? THRONE_REACH : SEAT_REACH, couch: !q.floor, station: q.station, x: q.x, y: q.y, z: q.z, floor: q.floor, ry: q.ry, ground: false, sitter: null, head: null, headOf: null, walkAt: q.walk || { x: q.x + Math.sin(q.ry) * (q.throne ? L.THRONE.pace : 1), z: q.z + Math.cos(q.ry) * (q.throne ? L.THRONE.pace : 1) } });
    // The candles floating in a ring over the top level, each at its own height and bob: the first five orange and
    // not lit, the rest burning steadily.
    s.candles = createNode({ position: { x: CANDLES.at.x, y: CANDLES.y, z: CANDLES.at.z } });
    for (let k = 0; k < CANDLES.n; k++) {
      const a = k / CANDLES.n * TAU, node = createNode({ geometry: HM.floatCandle(k < CANDLES.unlit), position: { x: Math.sin(a) * CANDLES.r, y: 0, z: Math.cos(a) * CANDLES.r }, scale: { x: CANDLES.scale, y: CANDLES.scale, z: CANDLES.scale }, sightHidden: true });
      addChild(s.candles, node);
      s.candleNodes.push({ node, lift: Math.sin(k * 2.7) * 0.35, phase: k * 1.37 });
    }
    addChild(root, s.candles);
    // Over the great door on the lounge's side, the sign for the way out to the yard (keep-models.js `wordSign`).
    addChild(root, createNode({ geometry: KM.wordSign("COURTYARD", 0.8), position: { x: KC.x, y: 6.2, z: KC.z + L.R - 0.12 }, rotation: { x: 0, y: Math.PI, z: 0 } }));
    // From the rooftop, the castle all round it and its land, as the yard stands them; the keep's top half is the
    // rooftop's own parapet and corner spires.
    s.outside = createNode({ position: { x: 0, y: 0, z: YARD_SHIFT }, visible: false });
    for (const p of KM.castleParts(renderer.kind !== "canvas2d")) {
      if (p.tag === "keep-body" || p.tag === "outpost" || p.tag === "outpost-tower") continue;
      const node = createNode({ geometry: p.geometry, position: { x: p.x, y: p.y, z: p.z + (p.tag === "keep-top" ? YARD_SHIFT : 0) }, rotation: { x: 0, y: p.ry, z: 0 }, sightHidden: true });
      if (p.scale) node.scale.x = node.scale.y = node.scale.z = p.scale;
      addChild(p.tag === "keep-top" ? root : s.outside, node);
    }
    addChild(root, s.outside);
    // The spires' flags, as the yard flies them.
    s.flags = [];
    BL.keepFlags.plant(s.outside, root, YARD_SHIFT, s.flags);
    // The lanterns hung under the keep's balconies, and the torches round them, out past its arches.
    // The great cauldron's water, and the dust rising off it.
    addChild(root, createNode({ geometry: HM.brewWater(), position: { x: KC.x, y: UPF + BREW_Y, z: KC.z }, sightHidden: true }));
    { const spots = [{ x: KC.x, y: UPF + BREW_Y, z: KC.z, r: 0.9, on: true }]; s.brewDust = BREW_DUST_UP.map((D, i) => BL.keepBeneath.dieDust(root, renderer.kind === "canvas2d", spots, D, 0, 0, !i)); }
    // The brew bubbling: bubbles welling up out of it, swelling and bursting, each a node of a fixed pool.
    s.bubbles = [];
    for (let i = 0; i < BUBBLES; i++) { const n = createNode({ geometry: KM.brewBubble(), visible: false, sightHidden: true }); addChild(root, n); s.bubbles.push({ n, x: 0, z: 0, t: 1, life: 1, size: 1 }); }
    s.swingers = [];
    BL.keepLanterns.hang(s.outside, s.swingers, (x, y, z) => lamp(s, x, y, z + YARD_SHIFT, 12, [1.35, 0.82, 0.36]), true);
    // The rune circle (`runeWheel`, the weapons' loadup rune) across the whole ceiling of every level, the top one's too, turning
    // slowly.
    s.wheels = [];
    const wheel = runeWheel();
    for (const id of ["lounge", "armory", "alchemy", "roof"]) {
      const r = L.ROOM[id], pivot = createNode({ position: { x: KC.x, y: r.ceil - 0.04, z: KC.z } });
      addChild(pivot, createNode({ geometry: wheel, rotation: { x: Math.PI / 2, y: 0, z: 0 }, scale: { x: WHEEL, y: WHEEL, z: WHEEL }, smokeOpacity: WHEEL_ALPHA, sightHidden: true }));
      addChild(root, pivot);
      s.wheels.push(pivot);
    }
    // The table's ring on the WebGL renderer alone: the canvas one draws a picture's whole square, its middle too.
    if (renderer.kind !== "canvas2d") { const T = L.TABLE, size = 2 * TABLE_WHEEL.out, pivot = createNode({ position: { x: L.FIRE_AT.x, y: L.ROOF + T.top + TABLE_WHEEL.lift, z: L.FIRE_AT.z } });
      addChild(pivot, createNode({ geometry: tableWheel(), rotation: { x: -Math.PI / 2, y: 0, z: 0 }, scale: { x: size, y: size, z: size }, smokeOpacity: WHEEL_ALPHA, sightHidden: true }));
      addChild(root, pivot);
      s.wheels.push(pivot); }
    const blaze = BL.blaze.smooth();
    for (const [x, y, z] of BL.keepLayout.TORCHES) {
      const node = createNode({ geometry: blaze, position: { x, y: y + 0.08, z }, scale: { x: TORCH, y: TORCH, z: TORCH }, sightHidden: true });
      addChild(s.outside, node);
      s.flames.push({ node, base: TORCH, phase: s.flames.length * 1.3 });
      lamp(s, x, y + 0.7, z + YARD_SHIFT, 9, [1.35, 0.82, 0.36]);
    }
    // The towers' rooms.
    for (const t of L.TOWERS) for (const [k, x, z, turnBy] of t.props) {
      const at = { x: t.x + x, y: t.top, z: t.z + z };
      if (k === "portal") {
        const BM = BL.bifrostModels, S = 0.6, field = BM.entryField(), node = createNode({ position: at, rotation: { x: 0, y: turnBy, z: 0 }, scale: { x: S, y: S, z: S } });
        addChild(node, createNode({ geometry: BM.archStone() }), createNode({ geometry: BM.archGlow(), sightHidden: true }),
          createNode({ geometry: field.sheet, position: { x: 0, y: 0, z: 0.25 }, sightHidden: true }), createNode({ geometry: field.sparkles, position: { x: 0, y: 0, z: 0.3 }, sightHidden: true }));
        addChild(root, node);
        input.add(node.children[0], { kind: "keep-portal" }, { radius: 2.4 });
        targets.push(node.children[0]);
        s.portal = { x: at.x, z: at.z, turn: turnBy, y: t.top };
        lamp(s, at.x - Math.sin(turnBy) * 1.2, at.y + 1.6, at.z - Math.cos(turnBy) * 1.2, 7, [0.3, 0.55, 1.1], null);
        continue;
      }
      addChild(root, createNode({ geometry: HM.prop({ k, x, z, turn: turnBy }), position: at, rotation: { x: 0, y: turnBy, z: 0 } }));
      if (k === "perch") for (const [ox, oy] of [[-0.5, 1.95], [0.45, 1.95], [0.1, 1.35]]) {
        const node = createNode({ geometry: KM.crow(0), position: { x: at.x + Math.cos(turnBy) * ox, y: at.y + oy + 0.07, z: at.z - Math.sin(turnBy) * ox }, rotation: { x: 0, y: turnBy + ox * 2, z: 0 }, scale: { x: 0.75, y: 0.75, z: 0.75 }, sightHidden: true });
        addChild(root, node);
        s.crows.push({ node, phase: s.crows.length * 2.7 });
      }
      if (k === "clockFace") {
        const pend = createNode({ geometry: HM.prop({ k: "pendulum", x: 0, z: 0 }), position: { x: at.x - Math.sin(turnBy) * 0.1, y: at.y + 1.35, z: at.z - Math.cos(turnBy) * 0.1 }, rotation: { x: 0, y: turnBy, z: 0 } });
        addChild(root, pend);
        s.pendulums.push(pend);
      }
    }
    // The lamps: a torch on its wall, a hearth's or a brazier's fire, or a light already in its furniture.
    const flameGeometry = BL.blaze.smooth();
    for (const [x, y, z, reach, tint, turnBy, holder, size = 1] of HM.lamps()) {
      if (holder === "torch") {
        const node = createNode({ geometry: HM.torch(), position: { x, y: y - HM.FLAME.y * size, z }, rotation: { x: 0, y: turnBy, z: 0 }, scale: { x: size, y: size, z: size } });
        const flame = createNode({ geometry: flameGeometry, position: { x: HM.FLAME.x, y: HM.FLAME.y, z: HM.FLAME.z }, scale: { x: HM.FLAME.s, y: HM.FLAME.s, z: HM.FLAME.s }, sightHidden: true });
        addChild(node, flame);
        addChild(root, node);
        s.flames.push({ node: flame, base: HM.FLAME.s, phase: s.flames.length * 1.3 });
        const fx0 = x + Math.sin(turnBy) * HM.FLAME.z * size, fz0 = z + Math.cos(turnBy) * HM.FLAME.z * size;
        lamp(s, fx0, y + 0.2, fz0, reach, tint, null);
      } else lamp(s, x, y, z, reach, tint, null);
    }
    // The hearth's fire, the alchemy cauldron's, the rooftop's firepit and Cold Storj's.
    for (const [x, y, z, k] of [...HEARTH_FIRE.map(([dx, dy, dz, k]) => [dx, 0.1 + dy, L.HEARTH_AT.z + 0.4 + dz, k]), [KC.x, UPF + 0.05, KC.z, 1.4], [L.FIRE_AT.x, L.ROOF + 0.35, L.FIRE_AT.z, 3.0]]) addFlame(s, flameGeometry, x, y, z, k);
    const guard = L.TOWERS.find((t) => t.id === "battlements");
    addFlame(s, flameGeometry, guard.x, guard.top + 1.0, guard.z, 1.1);
    s.order = new Int16Array(s.lamps.length);
    for (let i = 0; i < s.order.length; i++) s.order[i] = i;
    return s;
  };
  const addFlame = (s, geometry, x, y, z, k) => {
    const node = createNode({ geometry, position: { x, y, z }, scale: { x: k, y: k, z: k }, sightHidden: true });
    addChild(root, node);
    s.flames.push({ node, base: k, phase: s.flames.length * 1.3 });
  };
  const lamp = (s, x, y, z, reach, tint) => {
    s.lamps.push({ x, y, z, reach, tint, place: L.placeAt(x, z, y - 2), key: 0, phase: s.lamps.length * 1.7 });
  };

  // The lights this frame: the visitor's own room's first, then the nearest elsewhere, as many as the tier draws.
  const lightUp = (s, elapsed, px, py, pz) => {
    const lamps = s.lamps, order = s.order, L8 = RENDER_OPTS.lights;
    for (let i = 0; i < lamps.length; i++) { const l = lamps[i]; l.key = Math.hypot(l.x - px, (l.y - py) * 1.5, l.z - pz) + (l.place === here ? 0 : ELSEWHERE); }
    for (let i = 1; i < order.length; i++) {
      const v = order[i], key = lamps[v].key;
      let j = i - 1;
      while (j >= 0 && lamps[order[j]].key > key) { order[j + 1] = order[j]; j--; }
      order[j + 1] = v;
    }
    let n = 0;
    for (let i = 0; i < order.length && n < BL.glRenderer.POINT_LIGHT_CAPACITY; i++) {
      const l = lamps[order[i]];
      if (l.key > 60) break;
      const k = 0.9 + Math.sin(elapsed * 9.3 + l.phase) * 0.06 + Math.sin(elapsed * 23.7 + l.phase * 3.1) * 0.04, o = n++ * 8;
      L8[o] = l.x; L8[o + 1] = l.y; L8[o + 2] = l.z; L8[o + 3] = l.reach; L8[o + 4] = l.tint[0] * k; L8[o + 5] = l.tint[1] * k; L8[o + 6] = l.tint[2] * k; L8[o + 7] = 0;
    }
    RENDER_OPTS.lightCount = n;
  };

  // Whoever sits in one of the top level's high seats has their own Ooga's head on the back of it, looking out from
  // behind, as a ship's captain has on her stern (scene-keep.js `shipEmblem`): `head` m tall, its neck `up` m over the
  // floor, `out` m behind the seat's middle. The visitor's own seat holds them (`sitter`); another player sits in one
  // when their Ooga stands within `on` m of it, which a chair lets nobody walking do.
  const SEAT_HEAD = { head: 0.87, share: 0.36, up: 1.6, out: 1.3, on: 0.6 };
  let headSeat = null, headCave = null;
  const seatedHere = (rec) => {
    const cave = remotes.body(rec.id), p = cave && cave.root.visible ? cave.root.position : null;
    if (p && Math.abs(p.y - cave.baseY - headSeat.floor) < 1.5 && Math.hypot(p.x - headSeat.x, p.z - headSeat.z) < SEAT_HEAD.on) headCave = cave;
  };
  const seatHeads = (s) => {
    for (let i = 0; i < s.seats.length; i++) {
      const q = s.seats[i];
      if (q.floor !== L.ROOF) continue;
      headSeat = q; headCave = q.sitter;
      if (!headCave) BL.net.remotes.forEach(seatedHere);
      if (headCave === q.headOf) continue;
      if (q.head) { removeChild(root, q.head); q.head = null; }
      q.headOf = headCave;
      if (!headCave) continue;
      const n = BL.keepHeadCopy(headCave.parts.head), k = SEAT_HEAD.head / (SEAT_HEAD.share * (headCave.traits.height || 1));
      n.position.x = q.x - Math.sin(q.ry) * SEAT_HEAD.out; n.position.y = q.floor + SEAT_HEAD.up; n.position.z = q.z - Math.cos(q.ry) * SEAT_HEAD.out;
      n.rotation.x = 0; n.rotation.y = q.ry + Math.PI; n.rotation.z = 0; n.quaternion = null; n.visible = true;
      n.scale.x = n.scale.y = n.scale.z = k;
      addChild(root, n);
      q.head = n;
    }
    headSeat = headCave = null;
  };
  // The couch, the high seats and the alchemy room's lecterns and cauldron, each at the level its distance from the eye asks for, the couch's middle seat `sit` out
  // from its node; the canvas renderer keeps their plainest.
  const couchLook = (s) => {
    if (renderer.kind === "canvas2d") return;
    const Q = L.COUCH, p = camera.position, c = s.couch, k = BL.keepCouch.level(Math.hypot(p.x - Q.x, p.y, p.z - Q.z - Q.sit), c.level);
    if (k !== c.level) c.node.geometry = BL.keepCouch.mesh[c.level = k]();
  };
  const hearthLook = (s) => {
    if (renderer.kind === "canvas2d") return;
    const p = camera.position, c = s.hearth, q = c.node.position, k = BL.keepHearth.level(Math.hypot(p.x - q.x, p.y - q.y - 5, p.z - q.z), c.level);
    if (k === c.level) return;
    c.node.geometry = BL.keepHearth.mesh[c.level = k]();
    c.near.visible = !k; c.far.visible = !!k;
  };
  const throneLook = (s) => {
    if (renderer.kind === "canvas2d") return;
    const p = camera.position;
    for (let i = 0; i < s.thrones.length; i++) {
      const c = s.thrones[i], q = c.node.position, k = BL.keepCouch.level(Math.hypot(p.x - q.x, p.y - q.y - 1, p.z - q.z), c.level, BL.keepCouch.THRONE_FAR);
      if (k !== c.level) c.node.geometry = c.of[c.level = k]();
    }
  };
  // The free seat a body at (x, z) with its feet at `feet` stands beside, or null.
  let actPrompt = "";
  const seatNear = (x, z, feet) => {
    let best = null, reach = Infinity;
    for (const seat of scene.seats) {
      const d = Math.hypot(seat.x - x, seat.z - z);
      if (!seat.sitter && Math.abs(feet - seat.floor) < 0.4 && d < seat.reach && d < reach) { best = seat; reach = d; }
    }
    return best;
  };
  // The keep's white mages, told of everyone near them as each stands: the visitor, and each other player where the room last
  // put them. Those of the top level are drawn from the storey under it up (up its stair).
  // Each keeps to the ground behind his seat (`MAGE_ROAM`, keep-mage.js `ROAM`), and what blocks a walker goes where he does,
  // but never onto the visitor. The first one's clothes, which all of them wear, move while any is drawn. The Shield Hall's
  // own (`elder`) is drawn from every storey under the top one, and talked to (`mageTalk`).
  const MAGE_ROAM = { z: 0, r: 1.3 }, MAGE_RING = 1.7, MAGE_CLEAR = 2.4;
  const mageSees = (mage, stand, who, px, py, pz) => {
    const W = stand.position, x = px - W.x, z = pz - W.z, sn = Math.sin(stand.rotation.y), cs = Math.cos(stand.rotation.y);
    mage.see(who, x * cs - z * sn, py - W.y, x * sn + z * cs);
  };
  const magesSee = (mage, stand, cave) => {
    if (cave) { const p = cave.root.position; mageSees(mage, stand, cave, p.x, p.y - cave.baseY, p.z); }
    for (const rec of BL.net.remotes.values()) {
      if (!rec.body || ZM.keepPlace(rec.zone) !== "byzantine-keep.halls") continue;
      const p = rec.body.root.position;
      mageSees(mage, stand, rec, p.x, p.y - rec.body.baseY, p.z);
    }
  };
  const magesLife = (s, dt, elapsed, cave, feet, inKeep) => {
    const p = cave && cave.root.position;
    for (let i = 0; i < s.mages.length; i++) {
      const g = s.mages[i], { stand, mage, q, ring } = g, up = inKeep && (q.elder ? feet < L.ROOF - 1 : feet > UPF - 1);
      // Out of the view of whoever sits before him, when it comes in against his robe.
      stand.visible = up && !(cave && cave.camp.seat && Math.hypot(camera.position.x - q.x, camera.position.z - q.z) < MAGE_CLEAR);
      if (!up) { if (g.dust) elderDust(g, q.x, q.z, Infinity, elapsed); continue; }
      magesSee(mage, stand, cave);
      const sn = Math.sin(q.yaw), cs = Math.cos(q.yaw);
      mage.update(dt, 0);
      const away = Math.hypot(camera.position.x - q.x, camera.position.y - q.y, camera.position.z - q.z);
      BL.keepRing.step(ring, dt, mage.at.x, 0, mage.at.z, away);
      const x = q.x + mage.at.x * cs + mage.at.z * sn, z = q.z - mage.at.x * sn + mage.at.z * cs;
      if (!p || Math.hypot(p.x - x, p.z - z) > q.r + 0.5) L.standMage(i, x, z);
      if (g.dust) elderDust(g, x, z, away, elapsed);
    }
  };
  const elderDust = (g, x, z, away, elapsed) => {
    const { RISING, rises, staffDust } = BL.keepRises;
    rises(g.dust.ring, camera, x, g.q.y, z, MAGE_RING * 0.95, away < RISING.ring.near, elapsed);
    staffDust(g.dust.staff, camera, g.mage, x, z, away, elapsed);
  };
  // The orange mage's word for whoever comes to him, in the talk window (scene-keep.js `BL.keepTalk`).
  const MAGE_WORD = [{ text: "See me when you are further through your journey." }];
  const mageNear = (x, z, feet) => { const { q, mage } = scene.elder; return Math.abs(feet - q.y) < 1.5 && Math.hypot(x - q.x, z - q.z) < L.ELDER.talk + Math.hypot(mage.at.x, mage.at.z); };
  const mageTalk = () => {
    if (leaving || !BL.keepTalk.show("The Orange Mage", MAGE_WORD, null, () => { if (pilot) pilot.setMenuOpen(false); })) return false;
    pilot.setMenuOpen(true);
    return true;
  };
  const useNear = (x, z, reach, feet) => {
    // Held still by a loadup (scene-keep.js `loading`): Space neither jumps nor sits (with a jetpack on, it flies).
    if (scene && scene.foes && scene.foes.loading) return !(pilot.player && pilot.player.jet);
    const seat = seatNear(x, z, feet);
    if (!seat) return !!scene && !!scene.alchemy && (scene.alchemy.near(x, z, feet) ? scene.alchemy.speak() : mageNear(x, z, feet) && mageTalk());
    if (!people.sitPlayer(seat)) return false;
    if (seat.station !== undefined) scene.alchemy.sat(seat.station);
    // The couch's back stands taller than whoever sits before it: the view comes round to see them on it, from the hearth.
    if (seat.couch && pilot.view !== "first-person") pilot.turnToward(seat.x - Math.sin(seat.ry) * 8, seat.y + 0.4, seat.z - Math.cos(seat.ry) * 8);
    return true;
  };
  const groundFor = (x, z, feet) => L.supportAt(x, z, feet);
  const walkableFor = (ax, az, bx, bz, y, height, actor) => {
    // Fallen against a wall's foot in the caves beneath, a body may walk clear of it by its middle.
    const low = L.dropAt(ax, az, y), stuck = low && !L.clearAt(ax, az, y, actor.bodyRadius || 0.35, height);
    const r = actor.bodyRadius || 0.35, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = L.supportAt(x, z, y);
      // Off an edge there: into the air over it, and it falls.
      if (f < y - L.STEP) { if (!L.dropAt(x, z, y) || !L.clearAt(x, z, y, r, height, true)) return false; }
      else if (!L.clearAt(x, z, f, r, height) && !(stuck && L.middleClear(x, z, f, height))) return false;
    }
    return true;
  };
  const flyableFor = (ax, az, bx, bz, y, height, actor) => {
    const r = actor.bodyRadius || 0.35, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
    for (let i = 1; i <= n; i++) if (!L.clearAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n, y, r, height, true)) return false;
    return true;
  };
  const ceilingFor = (x, z, feet) => L.ceilingAt(x, z, feet);
  // The camera keeps to the air: from the Ooga's head toward where the view would have it, it stops short of the first
  // stone it meets.
  const HEAD = { x: 0, y: 0, z: 0 };
  const clampTarget = (p) => { p.y = clamp(p.y, L.caveNear(p.x, p.z) === L.STORJ_CAVE || L.caveNear(p.x, p.z) === L.BENEATH ? LOW.Y.deep : -14, 60); };
  const clampCamera = (p) => {
    const a = avatar && avatar.root.position;
    if (!a) return false;
    HEAD.x = a.x; HEAD.y = a.y - avatar.baseY + (avatar.visualHeight ?? avatar.bodyHeight) * 0.85; HEAD.z = a.z;
    if (!L.airAt(HEAD.x, HEAD.y, HEAD.z)) return false;
    const dx = p.x - HEAD.x, dy = p.y - HEAD.y, dz = p.z - HEAD.z, d = Math.hypot(dx, dy, dz);
    if (d < 1e-6) return false;
    const steps = Math.ceil(d / 0.1);
    let free = d;
    for (let i = 1; i <= steps; i++) {
      const t = Math.min(d, i * 0.1);
      if (!L.airAt(HEAD.x + dx / d * t, HEAD.y + dy / d * t, HEAD.z + dz / d * t)) { free = Math.max(0, t - 0.3); break; }
    }
    if (free >= d - 1e-6) return false;
    p.x = HEAD.x + dx / d * free; p.y = HEAD.y + dy / d * free; p.z = HEAD.z + dz / d * free;
    return true;
  };
  const stoodAt = (ctx) => {
    const spot = ctx.from === null && !ctx.place ? BL.visitSpot.take("keephalls", "") : null;
    return spot && Math.abs(L.supportAt(spot.x, spot.z, spot.y) - spot.y) < 0.05 && BL.visitSpot.holds(spot, walkableFor, avatar) ? spot : null;
  };
  // The jetpack, owned and worn everywhere in the Keep, J taking it off and putting it on.
  const JETPACK_HUD = { owned: false, equipped: false, fuel: 1, blocked: false };
  const jetpackStatus = (cave) => {
    JETPACK_HUD.owned = !!cave?.jetpackOwned; JETPACK_HUD.equipped = !!cave?.jet; JETPACK_HUD.fuel = cave?.jetFuel ?? 1; JETPACK_HUD.blocked = false;
    return JETPACK_HUD;
  };
  const toggleJetpack = () => {
    const cave = people && people.player;
    if (!cave || !cave.jetpackOwned || leaving) return false;
    if (cave.jet) { people.removeJetpack(cave); hud.toast("Jetpack off"); }
    else if (people.wearJetpack(cave, BL.hubModels.jetpack(), BL.hubModels.jetFlame())) hud.toast("Jetpack on!");
    else return false;
    pilot.showAct();
    return true;
  };
  // On a debug page (with `scene=keephalls`): `castle=words`, in by the alchemy room's cauldron with the Citadel Dice taken back
  // and all twelve words set right, to brew them; `castle=die`, the ice die alone taken back, and in at the Frost Warden's arena
  // with him already beaten, to take it again; `castle=boss`, in before the arena's open gate; `castle=bridge`, on the bridge beneath Cold Storj.
  const debugStart = (ctx) => { const q = new URLSearchParams(location.search), at = q.get("castle"); return ctx.from === null && q.get("debug") === "1" && (at === "die" || at === "boss" || at === "words" || at === "bridge") ? at : null; };
  const arrivalFor = (place) => {
    if (place === "words") return { x: KC.x, y: UPF, z: KC.z + 4.5, yaw: Math.PI };
    if (place === "die") return { x: L.BENEATH.x + LOW.ARENA.x - 5, y: LOW.Y.base, z: L.BENEATH.z, yaw: Math.PI / 2 };
    if (place === "bridge") return { x: L.BENEATH.x + LOW.BRIDGE.x0 + 12, y: LOW.deckAt(LOW.BRIDGE.x0 + 12), z: L.BENEATH.z, yaw: Math.PI / 2 };
    if (place === "boss") return { x: L.BENEATH.x + LOW.ARENA.front - 5, y: LOW.Y.base, z: L.BENEATH.z, yaw: Math.PI / 2 };
    // Flown onto the rooftop from the yard: there, as it came down.
    if (place === "drop" && world.keepDrop) { const d = world.keepDrop; world.keepDrop = null; return d; }
    // In at the volcano's cave mouth.
    if (place === "cave") return { ...L.CAVE.arrive, y: L.supportAt(L.CAVE.arrive.x, L.CAVE.arrive.z, 1) };
    // Down the trench into Shards' caves.
    if (place === "shards") return { ...L.SHARDS_CAVE.arrive, y: L.supportAt(L.SHARDS_CAVE.arrive.x, L.SHARDS_CAVE.arrive.z, 1) };
    // In at the mouth of Cold Storj's tunnel.
    if (place === L.STORJ_CAVE.id) return { ...L.STORJ_CAVE.arrive, y: L.supportAt(L.STORJ_CAVE.arrive.x, L.STORJ_CAVE.arrive.z, 1) };
    const top = /^towertop-(\d+)$/.exec(place || "");
    if (top && L.TOWERS[+top[1]]) return L.towerTopArrive(L.TOWERS[+top[1]]);
    const m = /^tower-(\d+)$/.exec(place || "");
    return m && L.TOWERS[+m[1]] ? L.towerArrive(L.TOWERS[+m[1]]) : L.ARRIVE;
  };

  // A click on the cauldron, on a station's lectern or on the orange mage: its window, for whoever stands (or sits) by it.
  const alchemyTap = (owner) => {
    const cave = people && people.player, p = cave && cave.root.position, A = scene && scene.alchemy;
    if (!p || !A || leaving) return;
    const seat = cave.camp.seat, feet = seat ? seat.floor : p.y - cave.baseY;
    if (owner.kind === "keep-mage") { if (mageNear(p.x, p.z, feet)) mageTalk(); else hud.toast("Walk up to the mage"); return; }
    if (owner.kind === "keep-brew") { if (!A.near(p.x, p.z, feet)) hud.toast(A.busy ? "The brew is working" : "Walk up to the cauldron"); else A.speak(); return; }
    const S = L.STATIONS[owner.station];
    if (Math.abs(feet - UPF) < 0.5 && Math.hypot(p.x - S.x, p.z - S.z) < 3) A.ask(owner.station); else hud.toast("Walk up to the station");
  };
  // The line for the cauldron or the orange mage (`#keep-speak-note`, scene-keep.js `noteSpeak`'s), up while the visitor stands
  // by it with no window open: `what`, "BREW", "TALK" or anything else for none.
  let noted = "";
  const noteNear = (what) => {
    const show = (what === "BREW" || what === "TALK") && !document.querySelector("dialog[open]") ? what : "";
    if (show === noted) return;
    noted = show;
    const el = document.getElementById("keep-speak-note");
    el.hidden = !show;
    if (show) { el.firstElementChild.textContent = COARSE ? "Tap" : "Space"; el.lastChild.textContent = show === "TALK" ? COARSE ? " here: speak with the mage" : ": Speak with the mage" : COARSE ? " here: the cauldron" : ": The cauldron"; }
  };

  const enter = (ctx) => {
    ({ renderer, game, world, go } = ctx);
    canvas = ctx.canvas;
    camera = createCamera({ fov: 58, near: 0.15, far: FAR });
    root = createNode();
    hud = BL.hud.create({ signal: ctx.signal, roster: BL.contributors.activeRoster });
    // Escape with the mouse captured lets the cursor go without reaching the page: a loadup is cut short then too.
    document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement && scene && scene.foes && scene.foes.loading) scene.foes.cancelLoad(); }, { signal: ctx.signal });
    BL.keepHealth.show(world);
    BL.keepProgressStore.card.show({ beams: () => { if (scene && scene.foes && people) scene.foes.levelBeams(people.player); }, chime: () => { if (audio) audio.quest(); }, toast: (t) => hud.toast(t), player: () => people && people.player, menu: (on) => { if (pilot) pilot.setMenuOpen(on); } });
    BL.keepLink.onLevelUp = (id) => { const c = remotes && remotes.body(id); if (c && scene && scene.foes) scene.foes.levelBeams(c); };
    // In the keep the map marks the keep itself, its halls being a frame of their own.
    BL.keepMap.bind({ pose: () => { const K = BL.keepLayout.KEEP, c = people && people.player; return { x: K.x, z: K.z, yaw: c ? c.root.rotation.y : 0 }; }, menu: (on) => { if (pilot) pilot.setMenuOpen(on); } });
    // A place in the next ShipWars match is kept in here too, its bar with it (keep-shipwars-hud.js).
    BL.keepShipWarsHud.bind({ toast: (t) => hud.toast(t), menu: (on) => { if (pilot) pilot.setMenuOpen(on); }, click: null });
    // The land's object stays connected inside the keep and is told the page is here (scene-keep.js `keepLink`).
    BL.keepLink.open(null);
    BL.keepQuests.book.show((on) => { if (pilot) pilot.setMenuOpen(on); }, world);
    hooks = {};
    input = BL.interact.create({ canvas, renderer, camera, hooks });
    pilot = BL.pilot.create({
      carry: true,
      // Tab opens the weapon wheel, the mouse left captured (scene-keep.js `BL.keepArms.wheel`).
      tabKey: () => BL.keepArms.wheel(),
      holdMove: (cave) => BL.keepLoadupHold(scene && scene.foes, cave),
      renderer, canvas, camera, hud, presets: PRESETS, landing: "lounge", pitch: PITCH, dist: DIST,
      follow: FOLLOW, clampTarget, clampCamera, ceilingAt: () => 60, coarse: COARSE, mayPossess, jetpackStatus,
      close: { eyeHeight: 1.1, eyeRatio: 0.95, eyeForward: 0.16, pitch: [-1.35, 1.35], trailingDist: 3.5, orbitDist: 4.5, maxStep: 0.6, groundAt: groundFor }
    });
    strike = BL.keepCarryStrike(canvas, ctx.signal, pilot);
    Object.assign(hooks, {
      onHover: (hit, p) => {
        if (hit && hit.owner.kind === "keep-portal") hud.tooltip.show("₿IFRÖST · the way back", p.x, p.y);
        else if (hit && BL.keepFoes.KINDS.has(hit.owner.kind)) hud.tooltip.show(BL.keepFoes.tip(hit.owner.kind), p.x, p.y);
        else if (hit && hit.owner.kind === "keep-mage") hud.tooltip.show("The orange mage", p.x, p.y);
        else if (hit && hit.owner.kind === "keep-brew") hud.tooltip.show("The brewing cauldron", p.x, p.y);
        else if (hit && hit.owner.kind === "keep-lectern") hud.tooltip.show(`Station ${BL.keepAlchemy.NUMERALS[hit.owner.station]}`, p.x, p.y);
        else if (hit && hit.owner.kind === "keep-piece") hud.tooltip.show(hit.owner.piece === "crate" ? "Crate" : "Barrel", p.x, p.y);
        else hud.tooltip.hide();
      },
      onTap: (hit) => {
        if ((!hit || !HALL_TAPPED.has(hit.owner.kind)) && strike && strike.tap()) return;
        if (hit && hit.owner.kind === "keep-portal") hud.toast("Walk into the portal to go back to ₿IFRÖST");
        if (hit && (hit.owner.kind === "keep-brew" || hit.owner.kind === "keep-lectern" || hit.owner.kind === "keep-mage")) alchemyTap(hit.owner);
      },
      ...pilot.hooks,
      // A quick second click (a chain's next cut) is a strike too, not the view's double tap.
      onDoubleTap: (hit) => { if ((!hit || !HALL_TAPPED.has(hit.owner.kind)) && strike && strike.tap()) return; pilot.hooks.onDoubleTap(hit); }
    });
    hud.setDestinations(Object.keys(VIEW_NAMES), VIEW_NAMES);
    hud.setAreaLabel("Valhodl");
    hud.el.modeDestination.title = "Valhodl · choose a room in the keep";
    hud.el.modeDestinationLabel.textContent = "The keep's rooms in Valhodl. Open Map to choose a view";
    const presetView = (name) => {
      if (leaving || !VIEW_NAMES[name]) return false;
      pilot.goPreset(name);
      hud.setDetachedView(name, true);
      return true;
    };
    hud.onAction((action, value) => {
      if (action === "leave") hud.toast("Walk out through the hall entrance.");
      else if (action === "reset-view") pilot.resetCamera();
      else if (action === "act") pilot.action();
      else if (action === "jetpack-toggle") toggleJetpack();
      else if (action.startsWith("weapon-")) pilot.weaponAction(action);
      else if (action === "mode-preset") return presetView(value);
      else if (!leaving && action.startsWith("mode-")) pilot.modeAction(action);
    });
    fx = BL.fx.create({ root, input, hooks, hud, game, world, renderer, camera, overlay: ctx.overlay, tickerAt: { x: 0, y: 4, z: -10 }, speech: BL.keepSpeech });
    scene = build();

    const roster = BL.contributors.roster;
    const asked = ctx.from === null ? new URLSearchParams(location.search).get("character")?.trim().toLowerCase() : null;
    const named = asked ? roster.find((c) => c.name.toLowerCase() === asked) : null, assigned = BL.net.preferredCharacter();
    // While the land is being built, a debug page with no `character=` plays rules-without-rulers (`TEST_PLAYER`).
    const testing = ctx.from === null && new URLSearchParams(location.search).get("debug") === "1" ? roster.find((c) => c.name === TEST_PLAYER) : null;
    const picked = named || world.pilot && roster.find((c) => c.name === world.pilot) || testing || assigned && roster.find((c) => c.name === assigned.handle) || null;
    const playerName = picked && !BL.net.mayDrive(picked.name) ? picked.name : null;
    world.pilot = null;
    if (playerName) {
      playerWorld = { level: 0, weapons: world.weapons, magazine: world.magazine };
      const shared = { headCeiling: L.ceilingAt, root, input, hud, game, world: playerWorld, playerName, weaponsEnabled: true, fx, onSwing: (cave, charge, step) => scene && scene.foes && scene.foes.swung(cave, charge, step), onCast: (cave, charge) => scene && scene.foes && (scene.die.cast(cave, shared.aimTarget) || scene.foes.cast(cave, charge, shared.aimTarget)), onSpell: (cave, phase, lead) => scene && scene.foes && scene.foes.spell(cave, phase, lead), viewYaw: 0, outsideActors: () => remotes ? remotes.actors() : NO_ACTORS, outsideActorHeight: BL.remotePlayers.BODY_HEIGHT,
        groundAt: groundFor, walkable: walkableFor, flyable: flyableFor, ceilingAt: ceilingFor, useNear };
      people = shared.crew = BL.crew.create(shared);
      world.weapons = playerWorld.weapons;
      world.magazine = playerWorld.magazine;
      pilot.bind(shared);
      avatar = people.cavemen.get(playerName);
      const start = debugStart(ctx), at = arrivalFor(start || ctx.place);
      if (start === "die") { BL.keepPurse.forget("die"); scene.beneath.arena.again = true; }
      if (start === "die" || start === "boss") scene.beneath.arena.free = true;
      if (start === "words") { BL.keepPurse.forget("cdie"); BL.keepAlchemy.filled(world); }
      Object.assign(avatar.root.position, { x: at.x, y: avatar.baseY + (at.y || 0), z: at.z });
      avatar.root.rotation.y = at.yaw;
      people.setJetpackOwnership(avatar, true, BL.hubModels.jetpack(), BL.hubModels.jetFlame());
      people.wearJetpack(avatar, BL.hubModels.jetpack(), BL.hubModels.jetFlame());
      pilot.arrive(avatar);
      people.parkWeapons(avatar);
      BL.keepArms.bind(people, avatar, () => pilot && pilot.refreshCombat(), () => audio, (m) => hud && hud.toast(m));
      pilot.refreshCombat();
      const stood = start ? null : stoodAt(ctx);
      if (stood) pilot.navigate({ position: stood, yaw: stood.yaw - Math.PI, pitch: 0.2, dist: 4.5 });
      else pilot.navigate({ position: { x: at.x, y: at.y || 0, z: at.z }, yaw: at.yaw - Math.PI, pitch: 0.2, dist: 4.5 });
    }
    unsubscribeAccount = BL.net.subscribe(accountChanged);
    // Other players hold their Keep weapons here as in the yard, and their attacks play for the look alone.
    remotes = BL.remotePlayers.create({ root, crew: people, fx, visible: (rec) => ZM.keepPlace(rec.zone) === "byzantine-keep.halls", posed: (cave, feet, rec, dt) => { BL.keepRemoteArms.pose(cave, rec, dt, people); if (scene && scene.foes) { scene.foes.burnOther(cave, dt); scene.foes.liftOther(cave); } } });
    unRelay = BL.keepLink.onRelay((id, m) => { if (m.t !== "atk" || !remotes || !scene || !scene.foes) return; if (m.k === "portalshut") { scene.die.echo(id, null, m); return; } const body = remotes.body(id); if (!body) return; BL.keepRemoteArms.strike(body, m); if (BL.keepDie.is(m.w)) scene.die.echo(id, body, m); else scene.foes.echo(body, m); });
    footsteps = BL.footsteps.create();
    // What the foes met in here (scene-keep.js `BL.keepFoes`) go by; the halls themselves keep none.
    // Struck down to no health, the visitor wakes on the islet.
    audio = BL.keepAudio.create();
    BL.keepNow.show();
    const foeEnv = {
      root, input, targets, fx, renderer, audio: () => audio, crew: () => people, leaving: () => leaving, step: L.STEP,
      walk: (ax, az, bx, bz, feet, r, tall) => {
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
        for (let i = 1; i <= n; i++) {
          const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = L.supportAt(x, z, feet);
          if (f > feet + L.STEP || f < feet - 1.3 || !L.clearAt(x, z, f, r, tall)) return false;
        }
        return true;
      },
      ground: (x, z, feet) => L.supportAt(x, z, feet),
      air: (ax, az, bx, bz, y) => L.airAt(bx, y, bz),
      chase: () => false,
      // In Cold Storj's caves, out on its dock; else by the arch.
      down: (cave, k) => { const storj = here === L.STORJ_CAVE || here === L.BENEATH; BL.keepHealth.fill(); hud.toast(`${k.S.name} struck you down. You wake ${storj ? "on Cold Storj's dock" : "by the portal"}.`); leaveTo("keep", storj ? "storj-dock" : "islet"); }
    };
    scene.foes = scene.foesHome = BL.keepFoes.create(foeEnv);
    // The dice thrown here (keep-die.js): through a portal, out onto Cold Storj's dock or into the Citadel's court.
    scene.die = BL.keepDie.create({
      root, fx, camera, renderer, audio: () => audio, crew: () => people, leaving: () => leaving, toast: (text) => hud.toast(text), ground: foeEnv.ground,
      // Every 0.25 m of the way, so that none opens past a shut gate or a thin wall.
      air: (ax, az, bx, bz, y) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25); for (let i = 1; i <= n; i++) if (!L.airAt(ax + (bx - ax) * i / n, y, az + (bz - az) * i / n)) return false; return true; },
      stands: (x, z, y) => !L.lavaAt(x, z, y) && y > LOW.LOST, deck: null,
      through: (cave, kind) => { world.keepDieOut = kind; leaveTo("keep", kind === "cdie" ? "citadel-die" : "storj-dock"); }
    });
    // The alchemy room's quests (keep-alchemy.js): its cauldron and its stations' lecterns answer a click.
    scene.alchemy = BL.keepAlchemy.create({
      root, hall: scene.storj, world, camera, fx, lite: renderer.kind === "canvas2d", audio: () => audio, leaving: () => leaving, toast: (text) => hud.toast(text), hint: (text, ms) => hud.hint(text, ms),
      menu: (on) => { if (pilot) pilot.setMenuOpen(on); }, jolt: (k) => scene.foes.rumble(k), beams: (cave) => scene.foes.levelBeams(cave), x: KC.x, z: KC.z, floor: UPF, stations: L.STATIONS, ice: { x: L.STORJ_CAVE.x + L.STORJ_CAVE.hall.at, z: L.STORJ_CAVE.z }
    });
    const press = (owner, x, y, z, radius) => { const node = createNode({ position: { x, y, z } }); BL.scene.updateWorld(node); input.add(node, owner, { radius }); targets.push(node); };
    press({ kind: "keep-brew" }, KC.x, UPF + 0.8, KC.z, 1.6);
    press({ kind: "keep-mage" }, scene.elder.q.x, scene.elder.q.y + 1.8, scene.elder.q.z, 1.3);
    L.STATIONS.forEach((q, k) => press({ kind: "keep-lectern", station: k }, q.x, UPF + 1.0, q.z, 0.65));
    { const note = document.getElementById("keep-speak-note"); note.addEventListener("click", () => { note.blur(); const c = people && people.player, p = c && c.root.position; if (!c) return; if (scene.alchemy.near(p.x, p.z, p.y - c.baseY)) scene.alchemy.speak(); else if (mageNear(p.x, p.z, p.y - c.baseY)) mageTalk(); }, { signal: ctx.signal }); }
    {
      const group = createNode({ visible: false }), foes = BL.keepFoes.create({ ...foeEnv, root: group,
        chase: (k, p, feet) => LOWF.world.hunts(k, p.x, feet, p.z, k.hunting),
        route: (k, tx, tz, out) => LOWF.world.route(k.x, k.z, tx, tz, k.S.r, out, k.y),
        link: { get live() { return BL.keepLink.cave; }, row: (f) => BL.keepLink.caveRow(f), get age() { return BL.keepLink.caveAge; }, hit: (fields) => BL.keepLink.caveHit(fields) } });
      addChild(root, group);
      LOWF.posts().forEach((q, i) => foes.add({ ...BL.keepFoes.SHARED[q.kind], ...q.spec, chase: q.chase, lazy: q.lazy, post: q.post, share: i, off: q.off, from: q.from, keeps: q.keeps, guard: q.guard }));
      scene.cave = { group, foes };
      BL.keepLink.onCave = (e) => { if (scene && scene.cave) scene.cave.foes.land(e); };
    }
    here = shown = null;
    leaving = false; actPrompt = "";
    lightUp(scene, 0, 0, 0, -4);

    hallsScene.root = root;
    hallsScene.camera = camera;
    hallsScene.input = input;
    BL.keepPack.start(root);
    hallsScene.debug = {
      hud, camera, controls: pilot.controls, pilot, crew: people, cavemen: people ? people.cavemen : null,
      halls: { get scene() { return scene; }, get avatar() { return avatar; }, get here() { return here; }, layout: L, get world() { return world; } }
    };
  };

  // Cold Storj's circle, while the visitor is in its cave: the great die bobbing and turning, the
  // curtains of light swaying and pulsing up out of the hole, turned to the view,
  // and cold dust rising off the die as it does out of the hole (keep-beneath.js `dieDust`, `coldDust`).
  const storjCircle = (s, dt, elapsed) => {
    const C = L.STORJ_CAVE, Q = C.circle, B = STORJ_CIRCLE, deep = -C.entry.drop, d = s.storjDie, o = s.storjCircle;
    d.position.y = deep + Q.die.y + Math.sin(elapsed * B.pace) * Q.die.bob;
    d.rotation.y = elapsed * B.spin; d.rotation.x = Math.sin(elapsed * B.pace * 0.6) * 0.12; d.rotation.z = Math.cos(elapsed * B.pace * 0.5) * 0.1;
    const top = d.position.y + Q.die.size / 2, water = deep - 3, cx = camera.position.x - (C.x + C.hall.at), cz = camera.position.z - C.z;
    for (let i = 0; i < s.storjBeams.length; i++) swayCurtain(s.storjBeams[i], elapsed, water, cx, cz);
    o.spots[0].y = top; o.dust(camera, CALM.matches ? 0 : elapsed, true);
  };
  const update = (dt, elapsed) => {
    const s = scene;
    // The walls' music, carried on from the yard (keep-audio.js `music`), all through the keep; Cold Storj's cave and those beneath it have their own.
    if (!leaving) BL.keepAudio.music.play(here === L.STORJ_CAVE || here === L.BENEATH ? "beneath" : here && here.cave ? null : "land");
    BL.keepNow.play(BL.keepAudio.music.song, BL.keepAudio.music.next);
    if (s.foes) s.foes.unshake(camera);
    if (s.foes) s.foes.undarken(RENDER_OPTS);
    BL.keepLink.here(dt);
    // Out to its ShipWars dock as the match they joined begins, and from there aboard.
    BL.keepShipWarsHud.step(dt, false);
    if (!leaving && people && people.player && BL.keepShipWarsHud.called) leaveTo("keep", "shipwars");
    pilot.readInput(dt);
    if (people) people.update(dt, elapsed);
    if (strike) strike.tick(dt);
    pilot.update(dt);
    const drivenHere = people && people.player;
    BL.net.setBody(drivenHere ? drivenHere.traits.name : null);
    if (drivenHere) {
      // The towers' and the cave's insides lie far past the room's bounds on a position: each is reported from the
      // middle of its own area, under that area's zone (zone-map.js `frameZone`), and other pages add the middle back.
      const p = drivenHere.root.position, zone = ZM.frameZone("keep-halls", p.x, p.z, BL.net.state.zone), at = ZM.originOf(zone);
      BL.net.setZone(zone);
      BL.net.sendPose(p.x - at.x, p.y - drivenHere.baseY, p.z - at.z, drivenHere.root.rotation.y, null, BL.crew.jetFlags(drivenHere), BL.crew.weaponFlags(drivenHere), BL.crew.visualState(drivenHere));
      BL.keepHealth.report();
      BL.keepHealth.tick(dt);
      if (!leaving) BL.visitSpot.note("keephalls", "", drivenHere);
    }
    remotes.update(dt);
    if (s.die) s.die.update(dt, elapsed);
    seatHeads(s);
    couchLook(s);
    hearthLook(s);
    throneLook(s);
    footsteps.update(drivenHere);

    const who = drivenHere ? drivenHere.root.position : pilot.orbit.target, feet = drivenHere ? who.y - drivenHere.baseY : who.y;
    here = L.placeAt(who.x, who.z, feet);
    for (let i = 0; i < s.outposts.length; i++) { const o = s.outposts[i], on = here === o.t; if (o.nodes[0].visible !== on) o.nodes[0].visible = o.nodes[1].visible = on; }
    // Each level's name as the visitor comes to it, under the header where the islands are named (scene-keep.js
    // `BL.keepArea`); a tower's room as a hint.
    if (here !== shown) {
      shown = here;
      if (here && here.name && !here.n) BL.keepArea.show(here.name);
      else if (here && here.name) hud.hint(here.name, 2200);
    }
    // On the rooftop the moon is overhead and the castle stands all round; up a tower its light comes in at the windows;
    // inside the keep it reaches nothing.
    const inTower = !!(here && here.n), inCave = !!(here && here.cave), onRoof = !!(here && here.id === "roof"), want = onRoof || !here ? ROOFTOP : inTower ? TOWER : INDOOR;
    RENDER_OPTS.directStrength += (want.direct - RENDER_OPTS.directStrength) * Math.min(1, dt * 3);
    const deep = deepAir(here === L.BENEATH), dark = hallDark(here === L.STORJ_CAVE);
    RENDER_OPTS.ambientFloor += (want.ambient + (DEEP.ambient - want.ambient) * deep + (HALL_DARK.ambient - want.ambient) * dark - RENDER_OPTS.ambientFloor) * Math.min(1, dt * 3);
    // The yard is seen from the rooftop and through the lounge's and the alchemy room's open windows.
    s.outside.visible = !inTower && !inCave && feet > L.LEVELS.ground.floor - 1;
    // Cold Storj's hall and its sea, only from inside its cave; the sea's reef stood the first time, then swimming.
    // The caves beneath it are seen from it down the hole, and it from them up the shaft.
    const inLow = here === L.BENEATH, inHall = here === L.STORJ_CAVE, byHole = (inLow || inHall) && Math.hypot(camera.position.x - L.STORJ_CAVE.circle.x, camera.position.z - L.STORJ_CAVE.z) < (inLow ? 22 : 46), inStorj = inHall || inLow && byHole;
    beneathLife(s, dt, elapsed, drivenHere, who, feet, inLow, byHole);
    beneathFoes(s, dt, drivenHere, who, feet, inLow);
    arenaLife(s, dt, elapsed, drivenHere, who, feet, inLow);
    if (s.storj.visible !== inStorj) { s.storj.visible = inStorj; camera.far = inStorj ? STORJ_FAR : FAR; }
    if (inStorj && !s.storjSea) s.storjSea = BL.keepStorjCave.sea(s.storj, renderer.kind === "canvas2d");
    if (inStorj) {
      const by = inHall && drivenHere && !leaving ? AT_GLASS : null;
      if (by) { by.x = who.x - L.STORJ_CAVE.x - L.STORJ_CAVE.hall.at; by.y = feet; by.z = who.z - L.STORJ_CAVE.z; }
      // A numeral stood on for the alchemy room's words calls a shark to its window.
      const want = s.alchemy.want(dt, by), hit = s.storjSea.update(elapsed, dt, CALM.matches, by, want) || by && s.alchemy.unaided(s.storjSea, by, CALM.matches);
      if (hit) { rammed(s, hit); s.alchemy.bitten(hit.w, s.storjSea); }
    }
    if (inStorj) storjCircle(s, dt, elapsed);
    // Kept to a grid (`SHADOW_STEP` across, `SHADOW_RISE` up), so the light holds still and the renderer's baked shadow
    // of what stands still is kept between steps.
    const snap = (v, step) => Math.round(v / step) * step;
    RENDER_OPTS.shadowCenter.x = inTower ? here.x : inCave ? snap(who.x, SHADOW_STEP) : 0; RENDER_OPTS.shadowCenter.y = inTower ? here.top : onRoof ? L.ROOF : snap(feet + 2, SHADOW_RISE); RENDER_OPTS.shadowCenter.z = inTower ? here.z : inCave ? snap(who.z, SHADOW_STEP) : KC.z;
    RENDER_OPTS.shadowExtent = onRoof ? 40 : 34;
    // The candles over the top level turn slowly in their ring, each bobbing on its own.
    s.candles.rotation.y = elapsed * CANDLES.turn;
    for (let i = 0; i < s.candleNodes.length; i++) { const c = s.candleNodes[i]; c.node.position.y = c.lift + Math.sin(elapsed * 0.9 + c.phase) * 0.18; c.node.glow = 1; }
    lightUp(s, elapsed, who.x, feet + 1.5, who.z);
    for (let i = 0; i < s.flames.length; i++) { const f = s.flames[i], k = f.base * (1 + BL.blaze.flare(elapsed, f.phase)); f.node.scale.x = f.node.scale.z = k; f.node.scale.y = k * (1.05 + Math.sin(elapsed * 7 + f.phase) * 0.06); f.node.glow = 1; }
    for (let i = 0; i < s.pendulums.length; i++) s.pendulums[i].rotation.z = Math.sin(elapsed * 2.2) * 0.32;
    // The rune wheels turning slowly on the ceilings, and the balconies' lanterns swinging on their chains.
    for (let i = 0; i < s.wheels.length; i++) s.wheels[i].rotation.y = elapsed * WHEEL_TURN * (i & 1 ? -1 : 1);
    swingLanterns(s.swingers, elapsed);
    BL.keepFlags.stir(s.flags, elapsed);
    for (let i = 0; i < s.brewDust.length; i++) s.brewDust[i](camera, elapsed, Math.abs(feet - UPF) < 8);
    if (Math.abs(feet - UPF) < 8) brewLife(s, dt);
    s.alchemy.update(dt, elapsed, drivenHere, feet, Math.abs(feet - UPF) < 8 && !inTower && !inCave, inHall);
    if (Math.abs(feet) < 8 && (s.sparkAt -= dt) <= 0) {
      s.sparkAt = 0.07 + Math.random() * 0.12;
      fx.spawnParticle(BREW_DUST[(Math.random() * BREW_DUST.length) | 0], (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.6, L.HEARTH_AT.z + 0.4 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 1.2 + Math.random() * 1.4, (Math.random() - 0.3) * 0.4, 0.7 + Math.random() * 0.8, 6, -0.3, -100);
    }
    // Purple and pink dust rising off the crystal in Shards' chamber and in each of its caves.
    if (here && (here === L.SHARDS_CAVE || L.SHARDS_CAVE.caves.includes(here)) && (s.shardDust -= dt) <= 0) {
      s.shardDust = SHARD_DUST.every * (0.5 + Math.random());
      const [cx, cz] = s.shardSites[(Math.random() * s.shardSites.length) | 0], a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.6, cs = Math.cos(a), sn = Math.sin(a);
      fx.spawnParticle(SHARD_DUST.bits[(Math.random() * SHARD_DUST.bits.length) | 0], cx + cs * r, -L.SHARDS_CAVE.entry.drop + Math.random() * 3, cz + sn * r, cs * 0.1, 0.5 + Math.random() * 0.5, sn * 0.1, 1.6 + Math.random() * 1.2, 3, -0.4, -100);
    }
    // Orange fairy dust rising off the rooftop's fire.
    if (onRoof && (s.fireDust -= dt) <= 0) {
      s.fireDust = 0.04 + Math.random() * 0.05;
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 1.5;
      fx.spawnParticle(FIRE_DUST[(Math.random() * FIRE_DUST.length) | 0], L.FIRE_AT.x + Math.cos(a) * r, L.ROOF + 0.9 + Math.random() * 0.5, L.FIRE_AT.z + Math.sin(a) * r, Math.cos(a) * 0.2, 0.9 + Math.random() * 1.1, Math.sin(a) * 0.2, 2 + Math.random() * 1.6, 3, -0.4, -100);
    }
    if (s.foes) s.foes.update(dt, elapsed);
    caveSeen(s);
    // Standing in the cave's lava.
    if (drivenHere && !leaving && s.foes && L.lavaAt(who.x, who.z, feet)) {
      if ((s.lava -= dt) <= 0) {
        s.lava = LAVA_S;
        for (let k = 0; k < 8; k++) fx.spawnParticle(LAVA_BITS[k % LAVA_BITS.length], who.x + (Math.random() - 0.5) * 0.6, feet + 0.2, who.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, 0.4 + Math.random() * 0.3, 6, 6, -100);
        s.foes.strike(LAVA_K, drivenHere);
      }
    } else s.lava = 0.12;
    if (s.foes) s.foes.shake(camera);
    if (s.foes) s.foes.darken(RENDER_OPTS);
    if (audio) audio.listen(who.x, who.y, who.z);
    for (let i = 0; i < s.crows.length; i++) { const c = s.crows[i], t = elapsed + c.phase, flap = (t % 9) < 0.9, pose = KM.crow(flap ? (Math.floor(t * 10) & 1 ? 0 : 2) : 1); if (c.node.geometry !== pose) c.node.geometry = pose; }

    magesLife(s, dt, elapsed, drivenHere, feet, !inTower && !inCave);
    // Beside a free seat the act button reads SIT, by the alchemy room's cauldron BREW, by the orange mage TALK.
    if (drivenHere) {
      const dp = drivenHere.root.position, near = !drivenHere.camp.seat && seatNear(dp.x, dp.z, feet), brew = !drivenHere.camp.seat && !near && !leaving && s.alchemy.near(dp.x, dp.z, feet);
      const want = near ? "SIT" : brew ? "BREW" : !drivenHere.camp.seat && !leaving && mageNear(dp.x, dp.z, feet) ? "TALK" : "";
      noteNear(want);
      if (want !== actPrompt) { actPrompt = want; if (want) hud.setAct(want); else pilot.showAct(); }
    }
    if (drivenHere && !leaving) {
      const p = drivenHere.root.position, out = L.exitAt(p.x, p.z, feet);
      // Out past the balconies, or under the lowest, and below the top level's floor: falling into the yard, handed
      // over where it falls. Out on a balcony it is still the halls'.
      const kr = Math.hypot(p.x - KC.x, p.z - KC.z), balcony = kr < BL.keepLayout.BALCONY.outer + 0.3 && feet > BL.keepLayout.BALCONY.floors[0] - 0.6;
      const outside = !(here && (here.n || here.cave)) && kr > L.RW + 0.3 && !balcony && feet < L.ROOF - 0.5 && feet > 0.5;
      if (outside) { world.keepDrop = { x: p.x, y: feet, z: p.z - YARD_SHIFT, yaw: drivenHere.root.rotation.y }; leaveTo("keep", "drop"); }
      else if (out) leaveTo("keep", out);
      else if (s.portal && Math.abs(feet - s.portal.y) < 0.5) {
        // Into the crown chamber's portal: within a metre in front of its field, inside its arch.
        const dx = p.x - s.portal.x, dz = p.z - s.portal.z, front = dx * Math.sin(s.portal.turn) + dz * Math.cos(s.portal.turn), across = dx * Math.cos(s.portal.turn) - dz * Math.sin(s.portal.turn);
        if (front < 1 && front > -0.7 && Math.abs(across) < 1.0) leaveTo("bifrost", null);
      }
      // Nothing should let a body out of the stone, but one that does fall clear is put back where it came in.
      if (feet < (inLow ? LOW.LOST : L.CAVE_FLOOR) - 6) {
        const at = here && here.n ? L.towerArrive(here) : here && here.cave ? here.arrive : L.ARRIVE;
        p.x = at.x; p.z = at.z; p.y = drivenHere.baseY;
      }
    }
    stepTweens(dt);
    fx.update(dt, elapsed);
  };
  const drawExtra = (ctx2d, project) => { remotes.drawNames(ctx2d, project, true); if (scene && scene.foes) scene.foes.drawFlights(ctx2d); };
  const overlay = (dt) => fx.drawOverlay(dt, drawExtra);
  const onKey = (e) => {
    if (BL.controls.matches(e, "resetView") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving) return pilot.resetCamera();
    if (BL.controls.matches(e, "view") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving) {
      if (pilot.modeAction("mode-toggle")) { e.preventDefault(); return true; }
    }
    if (BL.controls.matches(e, "jetpack") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return toggleJetpack();
    // 1 to 3 take a weapon in hand as a hotbar's keys do, and 4 the dice (scene-keep.js).
    if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving && /^Digit[1-4]$/.test(e.code)) return BL.keepArms.key(+e.code.slice(5));
    // Escape cuts a loadup short, the strike never let go.
    if (scene && scene.foes && scene.foes.loading && BL.controls.matches(e, "escape") && !e.repeat) { scene.foes.cancelLoad(); hud.hint("Loadup cancelled", 1500); return true; }
    if (BL.controls.matches(e, "escape")) {
      // Escape frees the cursor or ends a look, never leaves the land or the room: the way out is walking it.
      pilot.escape();
      return true;
    }
    return !leaving && BL.crew.signatureKeyDown(e, people);
  };
  const onDonation = (donation, counted = null) => {
    game.recordDonation(donation, counted && counted.exact);
    world.level = Math.min(BL.pile.MAX_BANANAS, world.level + (counted ? counted.exact : BL.game.bananasFor(donation.sats)));
  };
  const stay = () => { leaving = false; };

  const leave = () => {
    BL.keepPack.stop();
    headSeat = headCave = null;
    strike = null;
    if (scene && scene.die) scene.die.stop();
    if (scene && scene.alchemy) scene.alchemy.stop();
    noteNear("");
    LOW.ARENA.shut = true;
    if (scene && scene.foes) { scene.foes.undarken(RENDER_OPTS); scene.foes.settleFlights(); }
    if (!leaving) world.pilot = pilot.player ? pilot.player.traits.name : null;
    BL.keepLink.caveStand(0, null); BL.keepLink.onCave = null;
    for (let i = 0; i < 3; i++) RENDER_OPTS.fog[i] = FOG[i];
    BL.keepLink.leave();
    unsubscribeAccount();
    unsubscribeAccount = null;
    BL.keepAudio.music.leave();
    BL.keepNow.hide();
    BL.net.setBody(null);
    if (unRelay) unRelay();
    unRelay = null;
    BL.keepRemoteArms.clear();
    remotes.dispose();
    remotes = null;
    footsteps.dispose();
    footsteps = null;
    BL.keepArms.release();
    if (audio) audio.dispose();
    audio = null;
    if (avatar) people.unparkWeapons(avatar);
    if (people) people.dispose();
    fx.dispose();
    pilot.dispose();
    for (const node of targets) input.remove(node);
    targets.length = 0;
    while (root.children.length) removeChild(root, root.children[root.children.length - 1]);
    const count = input.targetCount;
    input.dispose();
    BL.keepQuests.book.hide();
    BL.keepWeaponReveal.stop();
    BL.keepDieTold.stop();
    BL.keepArea.hide();
    BL.keepHealth.hide();
    BL.keepProgressStore.card.hide(); BL.keepLink.onLevelUp = null; BL.keepMap.unbind(); BL.keepShipWarsHud.unbind();
    hud.dispose();
    scene = hud = hooks = input = pilot = fx = people = avatar = playerWorld = canvas = here = shown = null;
    hallsScene.input = hallsScene.debug = null;
    return { targets: count };
  };
  const liveGeometry = (set) => {
    if (avatar) set.add(avatar.headOpen).add(avatar.headClosed);
    if (remotes) remotes.liveGeometry(set);
    if (scene && scene.crows.length) for (let i = 0; i < 3; i++) set.add(KM.crow(i));
  };
  const stats = () => {
    let nodes = 0;
    traverseVisible(root, () => nodes++);
    const all = (n) => 1 + n.children.reduce((sum, c) => sum + all(c), 0);
    return { visibleNodes: nodes, allNodes: all(root), tweens: tweenCount(), targets: input.targetCount, ...fx.stats(), ...(remotes ? remotes.stats() : {}) };
  };

  // Of the ships the halls show the visitor's own alone: one moored over the lounge's hearth, and the galleon in the
  // shipyard the rooftop looks down on. The raiders' are the land's to build.
  const buildSteps = function* () {
    const slice = { until: 0, budget: BL.buildTasks.SLICE_MS, work: 0 };
    yield* HM.buildSteps();
    yield* BL.keepLongship.steps(slice, ["own"], ["great"]);
    yield* BL.keepGalleon.steps(slice, ["own"]);
    yield* BL.keepCannon.parts.steps(slice);
    yield* BL.keepMage.mesh(4).steps(slice);
    for (const level of [BL.keepSpiked.mesh.large, ...BL.keepDraugr.mesh, ...BL.keepWarden.mesh]) yield* level.steps(slice);
    yield* BL.keepBeneathFoes.survey();
  };
  // The whole entry, then its scenery packed a slice at a time before the director uploads it (keep-pack.js).
  const enterSteps = function* (ctx) {
    enter(ctx);
    yield;
    yield* BL.keepPack.steps(root, { until: 0, budget: BL.buildTasks.SLICE_MS, work: 0 });
  };
  const hallsScene = BL.deferred.scene("keephalls", {
    navigationLevel: () => here?.cave ? here : null,
    navigationFloor(level) {
      const points = [];
      const add = (name, label, x, z, icon, about) => points.push({ name, label, x, z, icon, about, group: "Explore", marker: true });
      if (level === L.BENEATH) {
        add("pool", "Pool", level.x + LOW.POOL.x, level.z, "core", "Where the hole drops you. Fly back up through it to get out.");
        add("halls", "Stone halls", level.x + LOW.HALL.mid, level.z, "gate", "Past the tunnel: a sunken pool and the great barred gate.");
        add("bridge", "Bridge", level.x + (LOW.BRIDGE.x0 + LOW.BRIDGE.x1) / 2, level.z, "terrace", "Over the abyss to the village.");
        add("village", "Ice village", level.x + LOW.VILLAGE.x, level.z, "core", "A ring of six huts on the far side of the bridge, and the gate to the Frost Warden's arena at its back.");
        add("arena", "The Frost Warden's arena", level.x + LOW.ARENA.x, level.z, "gate", "A fight for as many as go in together. The gate falls behind you, and nobody leaves till he does.");
      } else {
        const cave = L.SHARDS_CAVE.caves.includes(level) ? L.SHARDS_CAVE : level;
        add("exit", "Cave entrance", cave.x, cave.z, "exit", "Follow the entrance tunnel back outside.");
        const x = cave.x + (cave.chamber || cave.hall).at;
        if (cave === L.SHARDS_CAVE) {
          const r = cave.chamber.r + cave.tunnel.len + cave.room.r - 1;
          for (const [i, a] of cave.tunnels.entries()) {
            const room = cave.caves[i];
            add(room.id, room.name, x + Math.cos(a) * r, cave.z + Math.sin(a) * r, "core", "At the end of the tunnel from the central chamber.");
          }
        } else if (cave.circle) add("hole", "The broken ice", cave.circle.x, cave.circle.z, "core", "The hole under the floating die. Jump in to reach the caves beneath.");
        else add("lava", "Lava pool", cave.x + cave.lava.at, cave.z + cave.lava.z, "forge", "Keep clear of the lava in the chamber.");
      }
      return points;
    },
    wipOf: "keep",
    // The yard's scene keeps these builders warm, and these the yard's, so walking in and out builds nothing again.
    keeps: ["keep"],
    voiceZone: "byzantine-keep.halls",
    micKey: true,
    controlsHelp: (touch) => { const help = BL.crew.signatureHelp(pilot.controlsHelp(touch, ["jetpack"]), pilot.player, touch); help.title = "Valhodl · " + help.title; help.rows.push(BL.controlsHelp.row(["1", "3"], "Choose a weapon (1 to 3)"), BL.controlsHelp.row(["4"], "Teleport dice · again to switch"), BL.controlsHelp.row(["tab"], "Weapon wheel · W A S D switch weapons")); return help; },
    controlsHelpHold: (on) => { pilot.controls.reset(); pilot.setMenuOpen(on, false); },
    id: "keephalls", buildSteps, enter, enterSteps, update, overlay, onDonation, onKey, renderOpts: RENDER_OPTS, stay, leave, stats, liveGeometry,
    root: null, camera: null, input: null, debug: null, agent: null, agentView: null, agentControls: null, agentHandoff: null,
    get inMotion() {
      return !!scene;
    }
  });
})();
