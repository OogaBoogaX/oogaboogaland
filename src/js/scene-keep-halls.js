// The Byzantine Keep's halls: the keep behind its great door, four storeys of it (the dungeon and its twelve cells, the
// great lounge, the alchemy room and the rooftop), and the six curtain towers' insides, each a spiral stair up to its
// room at the top, all in one scene (keep-halls-layout.js holds its frame). Walked into from the yard through the great
// door or a tower's door, and left by the same door back into the yard; the crown chamber's portal goes straight back
// to ₿IFRÖST. Its code is in the Keep's own deferred group, so nothing of it loads before the Keep does.
//
// The lounge's four armchairs and the rooftop's eight chairs are seats (Space beside one). Light is torches, candles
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
  const L = BL.keepHallsLayout, HM = BL.keepHallsModels, KM = BL.keepModels;
  const { createNode, addChild, removeChild, createCamera, stepTweens, tweenCount, traverseVisible } = BL.scene;
  const { clamp } = BL.math;
  const TAU = Math.PI * 2;

  const COARSE = window.matchMedia("(pointer: coarse)").matches;
  // Cold Storj's sea is still for those who ask for less motion, and has no sharks of its own (poker-reef.js `update`).
  const CALM = window.matchMedia("(prefers-reduced-motion: reduce)"), NO_SHARKS = [];
  // How far the view reaches: inside Cold Storj's cave out to the far side of its sea (poker-reef.js's water walls).
  const FAR = 140, STORJ_FAR = 200;
  const PITCH = [-0.35, 1.3], DIST = [2.2, 9];
  const FOLLOW = { y: 0.9, min: 2.6, max: 6, pitch: [0.2, 0.75] };
  const view = (x, y, z, yaw, pitch, dist) => ({ yaw, pitch, dist, target: { x, y, z } });
  const UPF = L.ROOM.alchemy.floor, ARF = L.ROOM.armory.floor, DNF = L.LEVELS.under.floor;
  const VIEW_NAMES = { lounge: "Great Lounge", alchemy: "Alchemy Room", armory: "Armory", dungeon: "Dungeon", roof: "Founders Hall" };
  const KC = L.KC;
  const PRESETS = {
    lounge: view(KC.x, 2.4, KC.z - 3, 0, 0.18, 9),
    alchemy: view(KC.x, UPF + 2.0, KC.z, 0, 0.3, 7.5),
    armory: view(KC.x, ARF + 2.0, KC.z, 0, 0.2, 8),
    dungeon: view(KC.x, DNF + 2, KC.z, Math.PI / 2, 0.25, 6),
    roof: view(KC.x, L.ROOF + 2, KC.z, 0, 0.45, 9)
  };
  // The candles floating in a ring over the top level: how many, how far out, how high, how fast the ring turns,
  // their size, and how many of the first are orange candlesticks, not lit.
  const CANDLES = { n: 33, scale: 1.5, unlit: 5, r: 5.2, y: L.ROOF + 7.4, at: { x: KC.x, z: KC.z }, turn: 0.05 };
  const SEAT_REACH = 1.3;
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
  const FUD_TINT = [1.5, 0.95, 0.5], FUD_SEA_TINT = [0.35, 1.25, 0.7];
  const ICE_TINT = [0.45, 0.8, 1.4], SHARD_TINT = [0.95, 0.45, 1.35], LAVA_TINT = [1.9, 0.62, 0.16], PATH_TINTS = [[1.7, 0.7, 0.2], [0.3, 1.3, 1.15], [1.0, 0.55, 1.6]], LAVA_K = { S: { blow: 1, name: "The lava" } }, LAVA_S = 0.8;
  const LAVA_BITS = ["#ff8a1e", "#ffb347", "#ff5a1a"].map((c) => BL.models.particleGeometry(c, 0.16, 1));
  const INDOOR = { direct: 0.05, ambient: 0.4 }, TOWER = { direct: 0.45, ambient: 0.3 }, ROOFTOP = { direct: 0.5, ambient: 0.32 }, TORCH = 0.75;
  // The halls stand about the great door's wall line; the yard's castle stands this far along z from it.
  const YARD_SHIFT = -(BL.keepLayout.KEEP.front - 0.4);
  const NO_ACTORS = [];
  // How far a lamp in another room is held back behind the ones in the visitor's own.
  const ELSEWHERE = 14;

  let renderer, canvas, game, world, go, root, camera, hud, hooks, input, pilot, fx, strike = null;
  // What a click in the halls is for rather than a strike (scene-keep.js `BL.keepCarryStrike`).
  const HALL_TAPPED = new Set(["keep-portal", "keep-piece", "keep-merchant"]);
  // FUD Island's runs for this visit (keep-fud-run.js), while the visitor drives an Ooga here.
  let fud = null;
  let people = null, avatar = null, playerWorld = null, scene = null, leaving = false, unsubscribeAccount = null, remotes = null, footsteps = null, unRelay = null;
  let here = null, shown = null, audio = null;
  const targets = [];

  const mayPossess = (cave) => BL.net.mayDrive(cave.traits.name);
  // Where the dungeon's ogre stands guard: its middle, facing the stair's foot.
  const OGRE_POST = { x: KC.x + 1.5, z: KC.z + 2.5, y: L.LEVELS.under.floor, yaw: L.STAIR.start + Math.PI / 2 };
  // The green skeleton keeps the dungeon with the ogre, across the floor from it, facing the stair's foot as it does.
  const GREEN_POST = { x: KC.x - 3, z: KC.z + 1, y: L.LEVELS.under.floor, yaw: L.STAIR.start + Math.PI / 2 };
  const GREEN_TIP = "The dungeon's green skeleton · its sword strikes hard";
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
  // The blue embers off the ring in its mage's staff, one every `every` seconds.
  const MAGE_EMBERS = { every: 0.45, bits: ["#2f8cff", "#1660f0", "#7cc4ff"].map((c) => BL.models.particleGeometry(c, 0.026, 1)) }, MAGE_EMBER = { x: 0, y: 0, z: 0 };
  // Cold Storj's circle in its cave (keep-halls-layout.js `STORJ_CAVE.circle`): the great die's and the portal's blue
  // and white fairy dust (as the yard's dice by the dock, scene-keep.js `DICE_DUST`), a mote from one or the other every
  // `every` s while the visitor is in the cave; `beams` spectral curtains of light (keep-models.js `auroraBeam(4)`) on the
  // die's top and as many up out of the portal, `tall` and `wide` m, swaying, pulsing and turned to the view; the die's
  // turn `spin` rad/s and its bob's pace `pace`; and the portal's water, two spiral sheets turning against each other
  // `swirl` rad/s, `arms` bands in each.
  const STORJ_CIRCLE = { every: 0.03, bits: ["#56c6f9", "#a6e4ff", "#ffffff", "#2f9cf0", "#e6f7ff"].map((c) => BL.models.particleGeometry(c, 0.14, 1)),
    beams: 5, tall: [10, 16], wide: [1.2, 2.2], spin: 0.18, pace: 0.7, swirl: 0.45, arms: 3 };
  // A disc of water `r` across in bands curling out from its middle, flat at the origin, its top up.
  const swirlDisc = (r, tones, glow) => {
    const M = BL.models, g = M.geometry(), rings = 6, seg = 48, ids = [], rgb = tones.map(BL.math.hexToRgb);
    for (let j = 0; j <= rings; j++) { const row = []; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, rr = r * j / rings; row.push(M.pushVert(g, Math.cos(a) * rr, 0, Math.sin(a) * rr)); } ids.push(row); }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
      const n = (k + 1) % seg, band = Math.floor((k / seg * STORJ_CIRCLE.arms + j * 0.55) * 2) % rgb.length;
      M.face(g, [ids[j][k], ids[j][n], ids[j + 1][n], ids[j + 1][k]], rgb[band], { emissive: glow });
    }
    g.castShadow = false;
    return g;
  };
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
  const BUBBLES = 14, RIM = 1.5, BREW_Y = 0.92;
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

  // ---------- the halls for a visit ----------
  const build = () => {
    const s = { lamps: [], order: null, flames: [], crows: [], pendulums: [], wheels: [], swingers: [], foes: null, beam: null, lava: 0, brewDust: 0, fireDust: 0, shardDust: 0, sparkAt: 0, bubbles: [], portal: null, seats: [], candles: null, candleNodes: [], outside: null };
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
    // FUD Island's inside: the lobby with its harbour (black water, a pale light where the cave opens to the skull's
    // mouth, and moored at the dock the vessel a traveller came in by, of each kind one, shown as it is wanted, with
    // the white ring where she is boarded), its ready marker and the doorway to the stages; every slot's rooms, each
    // the one carved room stood at its place; and the way out after the last stage. Each drawn only while the visitor
    // is in it. Every room is lined in the keep's blocks and flagged (keep-halls-models.js `fudLiner`), and every
    // doorway is a frame with an iron fence across it as the Ghost Hunter arena's hallway is barred (`fudDoorway`,
    // haunt-models.js `ironFence`), which keep-fud-run.js sinks as the way opens (`doors`).
    {
      const C = L.FUD_LOBBY, P = L.FUD_PASS, lobby = createNode({ visible: false }), doors = [];
      // A doorway in a wall at (x, z) of `parent`'s frame, turned `yaw` (0: its face looking +z), for region `R`;
      // `sealed` when it never opens (the one a party came in by).
      const doorway = (parent, R, x, z, yaw, half, sealed) => {
        const D = HM.fudDoorway(Math.round(half * 10)), g = createNode({ position: { x, y: 0, z }, rotation: { x: 0, y: yaw, z: 0 } }), F = BL.hauntModels.IRON_FENCE;
        const fence = createNode({ geometry: BL.hauntModels.ironFence(), position: { x: 0, y: 0, z: -0.35 } });
        fence.scale.x = (half * 2 + 0.3) / F.w; fence.scale.y = (P.tall + 0.2) / F.h;
        const veil = createNode({ geometry: D.veil, visible: false, sightHidden: true }), arrow = createNode({ geometry: D.arrow, visible: false, sightHidden: true });
        addChild(g, createNode({ geometry: D.frame }), fence, veil, arrow);
        addChild(parent, g);
        const d = { R, fence, veil, arrow, sealed, k: 0, x, z, wx: 0, wz: z };
        doors.push(d);
        return d;
      };
      addChild(lobby, createNode({ geometry: HM.fudLobby() }), createNode({ geometry: HM.fudWater(), position: { x: C.x, y: 0, z: 0 }, sightHidden: true }));
      addChild(lobby, createNode({ geometry: HM.fudLiner(0), position: { x: C.x, y: 0, z: 0 } }));
      addChild(lobby, createNode({ geometry: BL.models.box({ w: 26, h: 18, d: 0.1, color: "#0b1a2a", emissive: 0.5 }), position: { x: C.x, y: 7, z: C.sea.z1 - 1.5 }, sightHidden: true }));
      // The vessels at the dock, built as the yard builds them (still, no flags), bow toward the cave's mouth.
      const W = KM.warship(), G = KM.galleon(), vessels = {};
      for (const [kind, V] of Object.entries(L.VESSELS)) {
        let n;
        if (kind === "row") n = createNode({ geometry: KM.boat(), position: { x: C.x + V.x, y: C.water - 0.25, z: V.z }, sightHidden: true });
        else if (kind === "galleon") { n = createNode({ geometry: G.hull, position: { x: C.x + V.x, y: C.water, z: V.z }, scale: { x: V.scale, y: V.scale, z: V.scale }, sightHidden: true }); for (const geometry of renderer.kind === "canvas2d" ? [G.skin, G.rig, G.sails, G.guns] : [G.skin, G.rig, G.sails, G.gunsNear, G.detail]) addChild(n, createNode({ geometry, sightHidden: true })); }
        else { n = createNode({ geometry: W.hull, position: { x: C.x + V.x, y: C.water, z: V.z }, scale: { x: V.scale, y: V.scale, z: V.scale }, sightHidden: true }); const guns = kind === "small" ? 2 : 4, R = kind === "small" ? W : W.great; for (const geometry of renderer.kind === "canvas2d" ? [W.skin, R.rig, R.sail, W.shields, KM.longshipGuns(guns)] : [W.skin, R.rig, R.sail, W.shields, KM.longshipGunsNear(guns), R.detail]) addChild(n, createNode({ geometry, sightHidden: true })); }
        n.visible = false;
        addChild(lobby, n);
        vessels[kind] = { V, node: n };
      }
      const ring = BL.keepMarks.mark(lobby, C.x + L.VESSELS.row.ring.x, 0.06, L.VESSELS.row.ring.z, L.VESSELS.row.ring.r / BL.keepMarks.R);
      // The ready marker: the boarding ring's white ring and fence of light, larger.
      const marker = BL.keepMarks.mark(lobby, C.x + C.marker.x, 0.06, C.marker.z, C.marker.r / BL.keepMarks.R, BL.keepFudRun.CIRCLE);
      // Until the stages open (keep-fud-run.js `OPEN`) the marker is gone, and COMING SOON is painted on the floor where
      // it stands, read walking in from the dock.
      marker.visible = BL.keepFudRun.OPEN;
      if (!BL.keepFudRun.OPEN) addChild(lobby, createNode({ geometry: KM.fudPaint(KM.FUD_HEADLINES.length), position: { x: C.x + C.marker.x, y: 0.12, z: C.marker.z }, rotation: { x: -Math.PI / 2, y: 0, z: 0 }, scale: { x: 5.2, y: 5.2, z: 1 }, sightHidden: true }));
      // Every FUD saying painted on the lobby's walls: four down each side, and two on each end either side of its opening.
      {
        const hw = C.room.w / 2 - 0.75, hd = C.room.d / 2 - 0.75, S = KM.FUD_HEADLINES.length, spots = [];
        for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) spots.push([sx * hw, -22.5 + k * 15, sx * -Math.PI / 2]);
        for (const sz of [-1, 1]) for (const sx of [-1, 1]) spots.push([sx * (C.room.w / 4 + 1.5), sz * hd, sz < 0 ? 0 : Math.PI]);
        for (let i = 0; i < S; i++) {
          const [x, z, yaw] = spots[i % spots.length], geo = KM.fudPaint(i), k = Math.min(1.9, 9 / geo.width), y = 2.6 + ((i * 7) % 5) * 0.55;
          addChild(lobby, createNode({ geometry: geo, position: { x: C.x + x, y, z }, rotation: { x: 0, y: yaw, z: ((i * 5) % 7 - 3) * 0.02 }, scale: { x: k, y: k, z: 1 }, sightHidden: true }));
        }
      }
      const door = doorway(lobby, C, C.x + C.door.x, C.door.z, 0, C.door.half, false);
      door.wx = C.x + C.door.x;
      addChild(root, lobby);
      lamp(s, C.x, 7, 0, 30, FUD_TINT); lamp(s, C.x - 14, 6, -18, 18, FUD_TINT); lamp(s, C.x + 14, 6, -18, 18, FUD_TINT); lamp(s, C.x, 4, C.marker.z, 12, FUD_TINT);
      lamp(s, C.x + C.door.x, 3.2, C.door.z - P.len + 1.4, 10, FUD_SEA_TINT);
      for (const z of [40, 60, 80]) lamp(s, C.x, 7, z, 24, FUD_SEA_TINT);
      lamp(s, C.x, 14, C.sea.z1 - 8, 30, FUD_SEA_TINT);
      s.fud = { lobby, marker, door, doors, ring, vessels, vessel: null, rooms: [], end: null, shown: null };
      for (const R of L.FUD_AT) {
        if (!R || !R.fud.stage) continue;
        const stage = R.fud.stage, node = createNode({ position: { x: R.x, y: 0, z: 0 }, visible: false });
        addChild(node, createNode({ geometry: HM.fudRoom(R.fud.n)(), position: { x: -L.fudRoom(0, R.fud.n).x, y: 0, z: 0 } }), createNode({ geometry: HM.fudLiner(2 + R.fud.n) }));
        const exit = doorway(node, R, stage.exit.x, stage.exit.z, 0, stage.exit.half, false);
        exit.wx = R.x + stage.exit.x;
        // The doorway they came in by, on the wall behind them, its fence up for good.
        doorway(node, R, stage.entry.x, stage.room.d / 2, Math.PI, stage.exit.half, true);
        for (const k of stage.solids) {
          const solid = k.r !== undefined ? createNode({ geometry: HM.fudPillar(Math.round(stage.room.h)), position: { x: k.x, y: 0, z: k.z } }) : createNode({ geometry: HM.fudGrave(), position: { x: k.x, y: 0, z: k.z } });
          if (k.r !== undefined) solid.scale.x = solid.scale.z = k.r; else { solid.scale.x = k.w; solid.scale.z = k.d; }
          addChild(node, solid);
        }
        addChild(root, node);
        s.fud.rooms.push({ R, node, exit });
        // Its light: a lamp toward each corner, one in the middle, and one in the passage beyond the way on.
        for (const [kx, kz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, 0]]) lamp(s, R.x + kx * stage.room.w, Math.min(8, stage.room.h - 2), kz * stage.room.d, 22, FUD_TINT);
        lamp(s, R.x + stage.exit.x, 3.2, stage.exit.z - P.len + 1.4, 10, FUD_SEA_TINT);
      }
      // The way out: its room, the doorway behind sealed and the one ahead always open, THE WAY OUT carved over it.
      {
        const E = L.FUD_END, node = createNode({ position: { x: E.x, y: 0, z: 0 }, visible: false });
        addChild(node, createNode({ geometry: HM.fudEnd(), position: { x: -E.x, y: 0, z: 0 } }), createNode({ geometry: HM.fudLiner(1) }));
        const out = doorway(node, E, E.exit.x, E.exit.z, 0, E.exit.half, false);
        out.wx = E.x + E.exit.x;
        doorway(node, E, 0, E.room.d / 2, Math.PI, E.exit.half, true);
        addChild(node, createNode({ geometry: KM.wordSign("THE WAY OUT", 0.6), position: { x: E.exit.x, y: P.tall + 1.9, z: E.exit.z + 0.62 }, sightHidden: true }));
        addChild(root, node);
        for (const [kx, kz] of [[-0.3, -0.25], [0.3, -0.25], [0, 0.3]]) lamp(s, E.x + kx * E.room.w, 6, kz * E.room.d, 18, FUD_TINT);
        lamp(s, E.x + E.exit.x, 3.2, E.exit.z - P.len + 1.4, 10, FUD_SEA_TINT);
        s.fud.end = node;
      }
    }
    // Cold Storj's great cave: the night at its tunnel's mouth; the tunnel and the hall (keep-storj-cave.js) and the
    // sea round them, drawn only while the visitor is in the cave, the sea's reef stood the first time they are
    // (`storjSea`); a cold light over its middle, at the tunnel's foot and round the hall by the glass; the torches down the tunnel are lamps.
    {
      const C = L.STORJ_CAVE, H = C.hall, F = { x: C.x + H.at, z: C.z }, deep = -C.entry.drop, hall = BL.keepStorjCave.hall(renderer.kind === "canvas2d");
      addChild(root, createNode({ geometry: BL.models.box({ w: 0.1, h: 9, d: 9, color: "#0b1226", emissive: 0.5 }), position: { x: C.x + C.grid.x0 + 0.7, y: 3.5, z: C.z }, sightHidden: true }));
      s.storj = createNode({ position: { x: C.x + H.at, y: 0, z: C.z }, visible: false });
      const tunnel = BL.keepStorjCave.tunnel(renderer.kind === "canvas2d");
      for (const g of [hall.floor, hall.wall, hall.pane, tunnel.floor, tunnel.wall]) addChild(s.storj, createNode({ geometry: g }));
      addChild(root, s.storj);
      s.storjSea = null;
      lamp(s, F.x, deep + 6, F.z, 22, ICE_TINT);
      lamp(s, C.x + C.entry.len - 2, deep + 4, C.z, 14, ICE_TINT);
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) * TAU / 6; lamp(s, F.x + Math.cos(a) * (H.a - 8), deep + 5, F.z + Math.sin(a) * (H.b - 8), 20, ICE_TINT); }
      // The circle in its middle: the portal's border of the bridge's dark stone and its water, the seat dice round it, the great die over it,
      // and the curtains of light on the die and up out of the portal; all in the cave's own node, shown with it.
      const Q = C.circle, ox = C.x + H.at, lite = renderer.kind === "canvas2d" ? 1 : 0, die = KM.iceDie(lite), pips = KM.iceDiePips(lite);
      const at = (x, z) => ({ x: x - ox, z: z - C.z });
      const P = Q.portal, c = at(Q.x, Q.z);
      // Its border, laid as the bridge's piers are (keep-models.js `archBridge`): two courses of its dark stone in a
      // running bond under a coping of its dressed stone, one geometry a tone so each course draws as one.
      const rr = P.r + P.rim / 2, BN = 16, ch = (P.h - 0.12) / 2, w = 2 * (P.r + P.rim) * Math.sin(Math.PI / BN) - 0.02;
      const course = KM.ARENA.map((color) => BL.models.bevelBox({ w, h: ch + 0.01, d: P.rim, color, bevel: 0.06 })), coping = BL.models.bevelBox({ w: w + 0.04, h: 0.12, d: P.rim + 0.12, color: "#2c2d32", bevel: 0.04 });
      for (let j = 0; j < 3; j++) for (let k = 0; k < BN; k++) {
        const a = (k + (j === 1 ? 0.5 : 0)) / BN * TAU, g = j < 2 ? course[(k + j) % course.length] : coping;
        addChild(s.storj, createNode({ geometry: g, position: { x: c.x + Math.cos(a) * rr, y: deep + (j < 2 ? (j + 0.5) * ch : 2 * ch + 0.06), z: c.z + Math.sin(a) * rr }, rotation: { x: 0, y: Math.PI / 2 - a, z: 0 } }));
      }
      s.storjWater = [swirlDisc(P.r + 0.02, ["#0b3a6e", "#1c6fb8", "#3ab4ff", "#14528f"], 0.55), swirlDisc(P.r * 0.8, ["#a6e4ff", "#2f9cf0", "#0b3a6e"], 0.8)].map((g, i) => {
        const n = createNode({ geometry: g, position: { x: c.x, y: deep + P.h - 0.12 + i * 0.03, z: c.z }, smokeOpacity: i ? 0.55 : 1, sightHidden: true });
        addChild(s.storj, n);
        return n;
      });
      for (const q of Q.at) { const p = at(q.x, q.z), node = createNode({ geometry: die, position: { x: p.x, y: deep + Q.seat / 2 - 0.05, z: p.z }, rotation: { x: 0, y: q.ry, z: 0 }, scale: { x: Q.seat, y: Q.seat, z: Q.seat } }); addChild(node, createNode({ geometry: pips, sightHidden: true })); addChild(s.storj, node); }
      s.storjDie = createNode({ geometry: die, position: { x: c.x, y: deep + Q.die.y, z: c.z }, scale: { x: Q.die.size, y: Q.die.size, z: Q.die.size } });
      addChild(s.storjDie, createNode({ geometry: pips, sightHidden: true }));
      addChild(s.storj, s.storjDie);
      s.storjBeams = [];
      for (let i = 0; i < 2 * STORJ_CIRCLE.beams; i++) {
        const n = createNode({ geometry: KM.auroraBeam(4), sightHidden: true }), onDie = i < STORJ_CIRCLE.beams, spread = onDie ? Q.die.size * 0.36 : P.r * 0.6, B = STORJ_CIRCLE;
        addChild(s.storj, n);
        s.storjBeams.push({ n, onDie, x: c.x + (Math.random() - 0.5) * 2 * spread, z: c.z + (Math.random() - 0.5) * 2 * spread, tall: B.tall[0] + Math.random() * (B.tall[1] - B.tall[0]), wide: B.wide[0] + Math.random() * (B.wide[1] - B.wide[0]), phase: Math.random() * 10 });
      }
      s.storjCircle = { x: c.x, z: c.z, dust: 0 };
      // Its mage, in a node of his own that turns him to the tunnel.
      const W = C.mage, m = at(W.x, W.z), stand = createNode({ position: { x: m.x, y: deep, z: m.z }, rotation: { x: 0, y: W.yaw, z: 0 } });
      s.storjMage = BL.keepMage.create(renderer.kind === "canvas2d", true);
      s.storjMage.place(0, 0, W.r); s.mageEmbers = 0;
      addChild(stand, s.storjMage.node); addChild(s.storj, stand);
      lamp(s, Q.x, deep + 3, Q.z, 16, ICE_TINT);
    }
    // What each door shows of the yard outside.
    addChild(root, createNode({ geometry: HM.glimpse(4), position: { x: 0, y: 0, z: 2.2 }, rotation: { x: 0, y: Math.PI, z: 0 }, sightHidden: true }));
    for (const t of L.TOWERS) addChild(root, createNode({ geometry: HM.glimpse(3), position: { x: t.x, y: 0, z: t.z + L.RO + 1.8 }, rotation: { x: 0, y: Math.PI, z: 0 }, sightHidden: true }));
    // The furniture.
    for (const p of L.PROPS) {
      const g = HM.prop(p);
      if (g) addChild(root, createNode({ geometry: g, position: { x: p.x, y: p.y, z: p.z }, rotation: { x: 0, y: p.turn, z: 0 } }));
      // The kit's barrels (keep-models.js `kit`) are poked as the yard's are.
      const c = KM.kit(p.k);
      if (c) for (let i = 0, P = c.picks, cs = Math.cos(p.turn), sn = Math.sin(p.turn); i < P.length; i += 6) {
        const node = createNode({ position: { x: p.x + P[i + 2] * cs + P[i + 4] * sn, y: p.y + P[i + 3], z: p.z - P[i + 2] * sn + P[i + 4] * cs } });
        BL.scene.updateWorld(node);
        input.add(node, { kind: "keep-piece", piece: P[i], next: 0 }, { radius: Math.max(0.35, P[i + 5]) });
        targets.push(node);
      }
    }
    // The top level's guardians, the yard's knights at life size on the floor itself, the glow behind their visors
    // orange; and the armory's suits of the same plate, smaller and empty, each on its base.
    const knight = KM.knight();
    s.capes = [];
    for (const p of L.PROPS) if (p.k === "guardian" || p.k === "armorStand") {
      const k = p.s || 1, body = createNode({ geometry: knight.body, position: { x: p.x, y: p.y + (p.s ? 0.12 : 0), z: p.z }, rotation: { x: 0, y: p.turn, z: 0 }, scale: { x: k, y: k, z: k } });
      addChild(body, createNode({ geometry: knight.sword }));
      if (p.k === "guardian") addChild(body, createNode({ geometry: knight.eyes, sightHidden: true }));
      BL.keepCapes.hang(body, s.capes);
      addChild(root, body);
    }
    // Aras-Son in his stall in the armory's middle: the knight a little under life size, the light of the stall's
    // lanterns on its counter, WEAPONS on the board over it, the quest marks over it ("!" with Bones of Shards to
    // give, "?" once it is met) and the quests' beam on it while a quest's next step is his.
    {
      const M = L.MERCHANT, k = M.knight, sn = Math.sin(M.turn), cs = Math.cos(M.turn);
      const body = createNode({ geometry: knight.body, position: { x: M.x - sn * 0.35, y: M.y + 0.14, z: M.z - cs * 0.35 }, rotation: { x: 0, y: M.turn, z: 0 }, scale: { x: k, y: k, z: k } });
      addChild(body, createNode({ geometry: knight.eyes, sightHidden: true }), createNode({ geometry: knight.sword }));
      BL.keepCapes.hang(body, s.capes);
      addChild(root, body);
      input.add(body, { kind: "keep-merchant" }, { radius: 2.4 });
      targets.push(body);
      s.merchant = body;
      lamp(s, M.x + sn * 1.6, M.y + 2.6, M.z + cs * 1.6, 9, [1.35, 0.82, 0.36]);
      addChild(root, createNode({ geometry: KM.wordSign("WEAPONS", 0.55), position: { x: M.x + sn * 1.7, y: M.y + 2.86, z: M.z + cs * 1.7 }, rotation: { x: 0, y: M.turn, z: 0 } }));
      const glow = (geometry) => { const node = createNode({ geometry, visible: false, sightHidden: true }); addChild(root, node); return node; };
      s.merchantMarks = ["!", "?"].map((glyph) => { const n = glow(KM.questMark(glyph)); n.scale.x = n.scale.y = 1.25; return n; });
      s.merchantBeam = { beam: glow(KM.glowBeam()), aura: glow(KM.glowDisc()), ring: glow(KM.glowRing()), on: false, at: 0, k: 0 };
    }
    // The seats, as the crew sits its player in one: the stand-up spot a pace in front of each.
    for (const q of L.SEATS) s.seats.push({ kind: "chair", seatFront: .5, frontClearance: q.walk ? .12 : .31, counterHeight: q.walk ? .92 : .725, trimHeight: .055, x: q.x, y: q.y, z: q.z, floor: q.floor, ry: q.ry, ground: false, sitter: null, head: null, headOf: null, walkAt: q.walk || { x: q.x + Math.sin(q.ry) * 1.0, z: q.z + Math.cos(q.ry) * 1.0 } });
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
      if (p.tag === "keep-body" || p.tag === "outpost" || p.tag === "outpost-tower" || p.tag === "fud") continue;
      const node = createNode({ geometry: p.geometry, position: { x: p.x, y: p.y, z: p.z + (p.tag === "keep-top" ? YARD_SHIFT : 0) }, rotation: { x: 0, y: p.ry, z: 0 }, sightHidden: true });
      if (p.scale) node.scale.x = node.scale.y = node.scale.z = p.scale;
      addChild(p.tag === "keep-top" ? root : s.outside, node);
    }
    addChild(root, s.outside);
    // The spires' flags, as the yard flies them.
    s.flags = [];
    BL.keepFlags.plant(s.outside, root, YARD_SHIFT, s.flags);
    // The lanterns hung under the keep's balconies, and the torches round them, out past its arches.
    // Over the cauldron a faint green beam stands from the brew to the ceiling, two crossed sheets of light turning.
    s.beam = createNode({ position: { x: KC.x, y: UPF + 0.98, z: KC.z } });
    for (const ry of [0, Math.PI / 2]) {
      const sheet = createNode({ geometry: KM.greenBeam(), rotation: { x: 0, y: ry, z: 0 }, scale: { x: 6.5, y: L.ROOM.alchemy.ceil - UPF - 1, z: 1 }, sightHidden: true });
      sheet.smokeOpacity = 0.4;
      addChild(s.beam, sheet);
    }
    addChild(root, s.beam);
    s.brewDust = 0;
    // The brew bubbling: bubbles welling up out of it, swelling and bursting, each a node of a fixed pool.
    s.bubbles = [];
    for (let i = 0; i < BUBBLES; i++) { const n = createNode({ geometry: KM.brewBubble(), visible: false, sightHidden: true }); addChild(root, n); s.bubbles.push({ n, x: 0, z: 0, t: 1, life: 1, size: 1 }); }
    s.swingers = [];
    BL.keepLanterns.hang(s.outside, s.swingers, (x, y, z) => lamp(s, x, y, z + YARD_SHIFT, 12, [1.35, 0.82, 0.36]), true);
    // The rune circle (`runeWheel`, the weapons' loadup rune) across the whole ceiling of every level, the top one's too, turning
    // slowly.
    s.wheels = [];
    const wheel = runeWheel();
    for (const id of ["dungeon", "lounge", "armory", "alchemy", "roof"]) {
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
    for (const [x, y, z, reach, tint, turnBy, holder] of HM.lamps()) {
      if (holder === "torch") {
        const node = createNode({ geometry: HM.torch(), position: { x, y: y - HM.FLAME.y, z }, rotation: { x: 0, y: turnBy, z: 0 } });
        const flame = createNode({ geometry: flameGeometry, position: { x: HM.FLAME.x, y: HM.FLAME.y, z: HM.FLAME.z }, scale: { x: HM.FLAME.s, y: HM.FLAME.s, z: HM.FLAME.s }, sightHidden: true });
        addChild(node, flame);
        addChild(root, node);
        s.flames.push({ node: flame, base: HM.FLAME.s, phase: s.flames.length * 1.3 });
        const fx0 = x + Math.sin(turnBy) * HM.FLAME.z, fz0 = z + Math.cos(turnBy) * HM.FLAME.z;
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
  const SEAT_HEAD = { head: 0.58, share: 0.36, up: 1.4, out: 0.9, on: 0.3 };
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
  // The free seat a body at (x, z) with its feet at `feet` stands beside, or null.
  let actPrompt = "";
  const seatNear = (x, z, feet) => {
    let best = null, reach = SEAT_REACH;
    for (const seat of scene.seats) {
      const d = Math.hypot(seat.x - x, seat.z - z);
      if (!seat.sitter && Math.abs(feet - seat.floor) < 0.4 && d < reach) { best = seat; reach = d; }
    }
    return best;
  };
  // Whether a body at (x, z) with its feet at `feet` stands before Aras-Son's counter; and this scene's own pilot, HUD
  // and sound, which his word and his wares open over (scene-keep.js `BL.keepMerchant.trade`).
  const atMerchant = (x, z, feet) => Math.abs(feet - L.MERCHANT.y) < 0.6 && Math.hypot(x - L.MERCHANT.at.x, z - L.MERCHANT.at.z) < L.MERCHANT.reach;
  const MERCHANT_HOST = { get pilot() { return pilot; }, get hud() { return hud; }, get audio() { return audio; } };
  const MERCHANT_MARK = { lift: 4.6 }, MERCHANT_BEAM = { height: 2, near: 5, ease: 3 };
  const merchantLife = (s, elapsed, dt, who, feet) => {
    const M = L.MERCHANT, show = BL.keepMerchant.mark();
    // He breathes.
    s.merchant.position.y = M.y + 0.14 + Math.sin(elapsed * 1.6) * 0.012;
    for (let k = 0; k < 2; k++) {
      const n = s.merchantMarks[k];
      n.visible = k === show;
      if (!n.visible) continue;
      n.position.x = M.x; n.position.y = M.y + MERCHANT_MARK.lift + Math.sin(elapsed * 2.4) * 0.12; n.position.z = M.z;
      n.rotation.y = Math.atan2(camera.position.x - M.x, camera.position.z - M.z);
    }
    // The quests' beam before his counter, fading as the visitor comes up to it.
    const g = s.merchantBeam, want = BL.keepMerchant.wanted();
    if (want && !g.on) { g.at = elapsed; g.k = 1; }
    g.on = want;
    if (!want) { g.beam.visible = g.aura.visible = g.ring.visible = false; return; }
    const near = Math.hypot(who.x - M.at.x, who.z - M.at.z) < MERCHANT_BEAM.near && Math.abs(feet - M.y) < 4;
    g.k = Math.max(0, Math.min(1, g.k + (near ? -dt : dt) * MERCHANT_BEAM.ease));
    BL.keepMerchant.beam(camera, g, M.at.x, M.y, M.at.z, MERCHANT_BEAM.height, elapsed - g.at, elapsed);
    if (g.k < 0.02) { g.beam.visible = g.aura.visible = g.ring.visible = false; return; }
    g.beam.smokeOpacity *= g.k; g.aura.smokeOpacity *= g.k; g.ring.smokeOpacity *= g.k;
  };
  const useNear = (x, z, reach, feet) => {
    // Held still by a loadup (scene-keep.js `loading`): Space neither jumps nor sits (with a jetpack on, it flies).
    if (scene && scene.foes && scene.foes.loading) return !(pilot.player && pilot.player.jet);
    if (fud && fud.act()) return true;
    if (atMerchant(x, z, feet)) return BL.keepMerchant.trade(MERCHANT_HOST);
    const seat = seatNear(x, z, feet);
    return !!seat && people.sitPlayer(seat);
  };
  const groundFor = (x, z, feet) => L.supportAt(x, z, feet);
  const walkableFor = (ax, az, bx, bz, y, height, actor) => {
    const r = actor.bodyRadius || 0.35, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = L.supportAt(x, z, y);
      if (f < y - L.STEP || !L.clearAt(x, z, f, r, height)) return false;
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
  const clampTarget = (p) => { p.y = clamp(p.y, -14, 60); };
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
    if (fud && fud.inStage) { hud.toast("No jetpacks inside FUD Island's stages"); return true; }
    if (cave.jet) { people.removeJetpack(cave); hud.toast("Jetpack off"); }
    else if (people.wearJetpack(cave, BL.hubModels.jetpack(), BL.hubModels.jetFlame())) hud.toast("Jetpack on!");
    else return false;
    pilot.showAct();
    return true;
  };
  // The kind of vessel the visitor came into FUD Island in (scene-keep.js `fudSailedIn`, `world.keepFud`): a rowboat
  // unless the yard says a ship.
  const fudVessel = () => { const k = world.keepFud && world.keepFud.k; return L.VESSELS[k] ? k : "row"; };
  const arrivalFor = (place) => {
    // Flown onto the rooftop from the yard: there, as it came down.
    if (place === "drop" && world.keepDrop) { const d = world.keepDrop; world.keepDrop = null; return d; }
    // Sailed in through the skull's mouth: on the sea cave's dock, looking in toward the lobby.
    if (place === "fud") { const V = L.VESSELS[fudVessel()]; return { x: L.FUD_LOBBY.x + V.arrive.x, z: V.arrive.z, yaw: V.arrive.yaw, y: 0 }; }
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
    // The land's object stays connected inside the keep and is told the page is here (scene-keep.js `keepLink`).
    BL.keepLink.open(null);
    BL.keepQuests.book.show((on) => { if (pilot) pilot.setMenuOpen(on); });
    hooks = {};
    input = BL.interact.create({ canvas, renderer, camera, hooks });
    pilot = BL.pilot.create({
      carry: true,
      // Tab opens the weapon wheel, the mouse left captured (scene-keep.js `BL.keepArms.wheel`).
      tabKey: () => BL.keepArms.wheel(),
      holdMove: (cave) => BL.keepLoadupHold(scene && scene.foes, cave),
      // A FUD Island stage is played in its own view (keep-fud-run.js `cam`): from overhead, or never from there.
      birdsEye: () => !!fud && fud.cam === "topdown", noOverhead: () => !!fud && !!fud.cam && fud.cam !== "topdown", combatOnly: () => !!fud && fud.cam === "topdown",
      renderer, canvas, camera, hud, presets: PRESETS, landing: "lounge", pitch: PITCH, dist: DIST,
      follow: FOLLOW, clampTarget, clampCamera, ceilingAt: () => 60, coarse: COARSE, mayPossess, jetpackStatus,
      close: { eyeHeight: 1.1, eyeRatio: 0.95, eyeForward: 0.16, pitch: [-1.35, 1.35], trailingDist: 3.5, orbitDist: 4.5, maxStep: 0.6, groundAt: groundFor }
    });
    strike = BL.keepCarryStrike(canvas, ctx.signal, pilot);
    Object.assign(hooks, {
      onHover: (hit, p) => {
        if (hit && hit.owner.kind === "keep-portal") hud.tooltip.show("₿IFRÖST · the way back", p.x, p.y);
        else if (hit && BL.keepFoes.KINDS.has(hit.owner.kind)) hud.tooltip.show(BL.keepFoes.tip(hit.owner.kind, hit.owner.kind === BL.keepFoes.GREEN_SKEL.kind ? GREEN_TIP : null), p.x, p.y);
        else if (hit && hit.owner.kind === "keep-merchant") hud.tooltip.show("Aras-Son, the merchant · weapons for bananas", p.x, p.y);
        else if (hit && hit.owner.kind === "keep-piece") hud.tooltip.show(hit.owner.piece === "crate" ? "Crate" : "Barrel", p.x, p.y);
        else hud.tooltip.hide();
      },
      onTap: (hit) => {
        if ((!hit || !HALL_TAPPED.has(hit.owner.kind)) && strike && strike.tap()) return;
        if (hit && hit.owner.kind === "keep-merchant") {
          const p = pilot.player && pilot.player.root.position;
          if (p && atMerchant(p.x, p.z, p.y - pilot.player.baseY)) BL.keepMerchant.trade(MERCHANT_HOST); else hud.toast("Walk up to the merchant's counter to trade");
        }
        else if (hit && hit.owner.kind === "keep-portal") hud.toast("Walk into the portal to go back to ₿IFRÖST");
        else if (hit && hit.owner.kind === "keep-piece") hud.toast(["Sloshes. Something strong, by the smell.", "Full to the bung."][hit.owner.next++ % 2]);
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
    fx = BL.fx.create({ root, input, hooks, hud, game, world, renderer, camera, overlay: ctx.overlay, tickerAt: { x: 0, y: 4, z: -10 } });
    scene = build();
    // The vessel the visitor came in, moored at the dock, and the ring to board her.
    { const F = scene.fud, k = fudVessel(), V = L.VESSELS[k]; F.vessel = k; F.vessels[k].node.visible = true; F.ring.position.x = L.FUD_LOBBY.x + V.ring.x; F.ring.position.z = V.ring.z; F.board = { x: L.FUD_LOBBY.x + V.ring.x, z: V.ring.z, r: V.ring.r }; }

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
      const shared = { headCeiling: L.ceilingAt, root, input, hud, game, world: playerWorld, playerName, weaponsEnabled: true, fx, onSwing: (cave, charge, step) => scene && scene.foes && scene.foes.swung(cave, charge, step), onCast: (cave, charge) => scene && scene.foes && scene.foes.cast(cave, charge, shared.aimTarget), onSpell: (cave, phase, lead) => scene && scene.foes && scene.foes.spell(cave, phase, lead), viewYaw: 0, outsideActors: () => remotes ? remotes.actors() : NO_ACTORS, outsideActorHeight: BL.remotePlayers.BODY_HEIGHT,
        groundAt: groundFor, walkable: walkableFor, flyable: flyableFor, ceilingAt: ceilingFor, jetpackAllowed: () => !(fud && fud.inStage), useNear };
      people = shared.crew = BL.crew.create(shared);
      world.weapons = playerWorld.weapons;
      world.magazine = playerWorld.magazine;
      pilot.bind(shared);
      avatar = people.cavemen.get(playerName);
      const at = arrivalFor(ctx.place);
      Object.assign(avatar.root.position, { x: at.x, y: avatar.baseY + (at.y || 0), z: at.z });
      avatar.root.rotation.y = at.yaw;
      people.setJetpackOwnership(avatar, true, BL.hubModels.jetpack(), BL.hubModels.jetFlame());
      people.wearJetpack(avatar, BL.hubModels.jetpack(), BL.hubModels.jetFlame());
      pilot.arrive(avatar);
      people.parkWeapons(avatar);
      BL.keepArms.bind(people, avatar, () => pilot && pilot.refreshCombat(), () => audio, (m) => hud && hud.toast(m));
      pilot.refreshCombat();
      const stood = stoodAt(ctx);
      if (stood) pilot.navigate({ position: stood, yaw: stood.yaw - Math.PI, pitch: 0.2, dist: 4.5 });
      else pilot.navigate({ position: { x: at.x, y: at.y || 0, z: at.z }, yaw: at.yaw - Math.PI, pitch: 0.2, dist: 4.5 });
    }
    unsubscribeAccount = BL.net.subscribe(accountChanged);
    // Other players hold their Keep weapons here as in the yard, and their attacks play for the look alone.
    remotes = BL.remotePlayers.create({ root, crew: people, fx, visible: (rec) => ZM.keepPlace(rec.zone) === "byzantine-keep.halls", posed: (cave, feet, rec, dt) => { BL.keepRemoteArms.pose(cave, rec, dt, people); if (scene && scene.foes) { scene.foes.burnOther(cave, dt); scene.foes.liftOther(cave); } } });
    unRelay = BL.keepLink.onRelay((id, m) => { if (m.t !== "atk" || !remotes || !scene || !scene.foes) return; const body = remotes.body(id); if (!body) return; BL.keepRemoteArms.strike(body, m); scene.foes.echo(body, m); });
    footsteps = BL.footsteps.create();
    // The ogre in the dungeon (scene-keep.js `BL.keepFoes`), after whoever comes down to it, and back by its post when
    // they go up again. Struck down to no health, the visitor wakes on the islet.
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
      chase: (k, p, feet) => !(here && here.n) && feet < L.LEVELS.ground.floor - 1.5 && Math.hypot(p.x - KC.x, p.z - KC.z) < L.R,
      down: (cave, k) => { BL.keepHealth.fill(); hud.toast(k.S.name + " struck you down. You wake by the portal."); leaveTo("keep", "islet"); }
    };
    scene.foes = scene.foesHome = BL.keepFoes.create(foeEnv);
    // FUD Island's runs: the room's enemies take the place of the dungeon's while a stage is played.
    if (people) fud = BL.keepFudRun.create({ root, layout: L, nodes: scene.fud, hud, fx, input, renderer, renderOpts: RENDER_OPTS, eye: () => camera.position, pilot: () => pilot, crew: () => people, audio: () => audio, leaving: () => leaving,
      walk: foeEnv.walk, ground: foeEnv.ground, air: foeEnv.air, foes: (w) => { scene.foes = w || scene.foesHome; }, board: () => leaveTo("keep", "fud") });
    scene.foes.add({ ...BL.keepFoes.OGRE, post: OGRE_POST });
    scene.foes.add({ ...BL.keepFoes.GREEN_SKEL, chase: "dungeon", tip: GREEN_TIP, post: GREEN_POST });
    here = shown = null;
    leaving = false; actPrompt = "";
    lightUp(scene, 0, 0, 0, -4);

    hallsScene.root = root;
    hallsScene.camera = camera;
    hallsScene.input = input;
    BL.keepPack.start(root);
    hallsScene.debug = {
      hud, camera, controls: pilot.controls, pilot, crew: people, cavemen: people ? people.cavemen : null,
      halls: { get scene() { return scene; }, get avatar() { return avatar; }, get here() { return here; }, layout: L, get world() { return world; } },
      get fud() { return fud; }
    };
  };

  // Cold Storj's circle, while the visitor is in its cave: the great die bobbing and turning, the portal's water
  // swirling, the curtains of light swaying and pulsing on the die's top and up out of the portal, turned to the view,
  // and dust rising off the one or the other.
  const storjCircle = (s, dt, elapsed) => {
    const C = L.STORJ_CAVE, Q = C.circle, B = STORJ_CIRCLE, deep = -C.entry.drop, d = s.storjDie, o = s.storjCircle;
    d.position.y = deep + Q.die.y + Math.sin(elapsed * B.pace) * Q.die.bob;
    d.rotation.y = elapsed * B.spin; d.rotation.x = Math.sin(elapsed * B.pace * 0.6) * 0.12; d.rotation.z = Math.cos(elapsed * B.pace * 0.5) * 0.1;
    s.storjWater[0].rotation.y = elapsed * B.swirl; s.storjWater[1].rotation.y = -elapsed * B.swirl * 1.6;
    const top = d.position.y + Q.die.size / 2, water = deep + Q.portal.h - 0.1, cx = camera.position.x - (C.x + C.hall.at), cz = camera.position.z - C.z;
    for (let i = 0; i < s.storjBeams.length; i++) {
      const b = s.storjBeams[i], n = b.n, t = elapsed + b.phase;
      n.position.x = b.x + Math.sin(t * 0.9) * 0.4; n.position.y = (b.onDie ? top : water) - 0.2; n.position.z = b.z + Math.cos(t * 0.7) * 0.4;
      n.rotation.y = Math.atan2(cx - b.x, cz - b.z);
      n.scale.x = b.wide * (0.8 + 0.25 * Math.sin(t * 1.3)); n.scale.y = b.tall * (0.85 + 0.15 * Math.sin(t * 0.8)); n.scale.z = 1;
      n.smokeOpacity = 0.35 + 0.5 * Math.sin(t * 1.9) ** 2;
    }
    if ((o.dust -= dt) <= 0) {
      o.dust = B.every * (0.5 + Math.random());
      const onDie = Math.random() < 0.5, h = onDie ? Q.die.size / 2 : Q.portal.r * 0.8, x = Q.x + (Math.random() - 0.5) * 2 * h, z = Q.z + (Math.random() - 0.5) * 2 * h;
      fx.spawnParticle(B.bits[(Math.random() * B.bits.length) | 0], x, (onDie ? top : water) + Math.random() * 0.5, z, (Math.random() - 0.5) * 0.3, 1.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.3, 3 + Math.random() * 2.5, 3, -0.35, -100);
    }
  };
  // Cold Storj's mage, while the visitor is in its cave: told of everyone near him, as he stands (`mage.yaw`), what
  // blocks a walker going where he does but never onto the visitor, and blue embers off the ring in his staff.
  const mageSees = (m, cave) => {
    const W = L.STORJ_CAVE.mage, p = cave.root.position, x = p.x - W.x, z = p.z - W.z, sn = Math.sin(W.yaw), cs = Math.cos(W.yaw);
    m.see(cave, x * cs - z * sn, p.y - cave.baseY + L.STORJ_CAVE.entry.drop, x * sn + z * cs);
  };
  const storjMage = (s, dt, driven) => {
    const W = L.STORJ_CAVE.mage, m = s.storjMage, sn = Math.sin(W.yaw), cs = Math.cos(W.yaw);
    if (driven) mageSees(m, driven);
    for (const rec of BL.net.remotes.values()) { const body = remotes.body(rec.id); if (body && body.root.visible) mageSees(m, body); }
    m.update(dt, Math.hypot(camera.position.x - W.at.x, camera.position.z - W.at.z));
    const x = W.x + m.at.x * cs + m.at.z * sn, z = W.z - m.at.x * sn + m.at.z * cs;
    if (!driven || Math.hypot(driven.root.position.x - x, driven.root.position.z - z) > W.r + 0.5) L.standMage(x, z);
    if ((s.mageEmbers -= dt) <= 0) {
      s.mageEmbers = MAGE_EMBERS.every * (0.5 + Math.random());
      const e = m.ember(MAGE_EMBER);
      fx.spawnParticle(MAGE_EMBERS.bits[(Math.random() * MAGE_EMBERS.bits.length) | 0], e.x, e.y, e.z, (Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 1.2 + Math.random() * 1.2, 3, -0.3, -100);
    }
  };
  const update = (dt, elapsed) => {
    const s = scene;
    // The walls' music, carried on from the yard (keep-audio.js `music`), all through the keep.
    if (!leaving) BL.keepAudio.music.play(here && here.cave ? null : "land");
    BL.keepNow.play(BL.keepAudio.music.song);
    if (s.foes) s.foes.unshake(camera);
    if (s.foes) s.foes.undarken(RENDER_OPTS);
    BL.keepLink.here(dt);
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
      BL.keepHealth.report(!!(fud && fud.frozen));
      BL.keepHealth.tick(dt);
      if (!leaving) BL.visitSpot.note("keephalls", "", drivenHere);
    }
    remotes.update(dt);
    seatHeads(s);
    footsteps.update(drivenHere);

    const who = drivenHere ? drivenHere.root.position : pilot.orbit.target, feet = drivenHere ? who.y - drivenHere.baseY : who.y;
    here = L.placeAt(who.x, who.z, feet);
    for (let i = 0; i < s.outposts.length; i++) { const o = s.outposts[i], on = here === o.t; if (o.nodes[0].visible !== on) o.nodes[0].visible = o.nodes[1].visible = on; }
    // FUD Island's lobby and its rooms likewise, each only while the visitor is in it; a door stands while it is shut.
    { const F = s.fud, show = here && here.fud ? here : null; if (show !== F.shown) { F.shown = show; F.lobby.visible = !!(show && show.fud.lobby); F.end.visible = !!(show && show.fud.end); for (let i = 0; i < F.rooms.length; i++) F.rooms[i].node.visible = F.rooms[i].R === show; } }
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
    RENDER_OPTS.ambientFloor += (want.ambient - RENDER_OPTS.ambientFloor) * Math.min(1, dt * 3);
    // The yard is seen from the rooftop and through the lounge's and the alchemy room's open windows.
    s.outside.visible = !inTower && !inCave && feet > L.LEVELS.ground.floor - 1;
    // Cold Storj's hall and its sea, only from inside its cave; the sea's reef stood the first time, then swimming.
    const inStorj = here === L.STORJ_CAVE;
    if (s.storj.visible !== inStorj) { s.storj.visible = inStorj; camera.far = inStorj ? STORJ_FAR : FAR; }
    if (inStorj && !s.storjSea) s.storjSea = BL.keepStorjCave.sea(s.storj, renderer.kind === "canvas2d");
    if (inStorj) s.storjSea.update(elapsed, CALM.matches, 0, NO_SHARKS);
    if (inStorj) { storjCircle(s, dt, elapsed); storjMage(s, dt, drivenHere); }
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
    BL.keepCapes.stir(s.capes, elapsed);
    BL.keepFlags.stir(s.flags, elapsed);
    s.beam.rotation.y = elapsed * 0.25;
    for (let i = 0; i < s.beam.children.length; i++) s.beam.children[i].smokeOpacity = 0.32 + 0.08 * Math.sin(elapsed * 1.3 + i);
    if (Math.abs(feet - UPF) < 8) brewLife(s, dt);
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
    // Orange fairy dust rising off the brew, near enough to see it.
    if (onRoof && (s.fireDust -= dt) <= 0) {
      s.fireDust = 0.04 + Math.random() * 0.05;
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 1.5;
      fx.spawnParticle(FIRE_DUST[(Math.random() * FIRE_DUST.length) | 0], L.FIRE_AT.x + Math.cos(a) * r, L.ROOF + 0.9 + Math.random() * 0.5, L.FIRE_AT.z + Math.sin(a) * r, Math.cos(a) * 0.2, 0.9 + Math.random() * 1.1, Math.sin(a) * 0.2, 2 + Math.random() * 1.6, 3, -0.4, -100);
    }
    if (Math.abs(feet - UPF) < 8 && (s.brewDust -= dt) <= 0) {
      s.brewDust = 0.05 + Math.random() * 0.05;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.25;
      fx.spawnParticle(BREW_DUST[(Math.random() * BREW_DUST.length) | 0], KC.x + Math.cos(a) * r, UPF + 0.98, KC.z + Math.sin(a) * r, Math.cos(a) * 0.12, 0.6 + Math.random() * 0.6, Math.sin(a) * 0.12, 1.6 + Math.random() * 1.2, 3, -0.4, -100);
    }
    if (fud && !leaving) fud.update(dt, elapsed, here);
    if (s.foes) s.foes.update(dt, elapsed);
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

    merchantLife(s, elapsed, dt, who, feet);
    // Before Aras-Son's counter the act button reads TRADE, and beside a free seat SIT.
    if (drivenHere) {
      const dp = drivenHere.root.position, near = !drivenHere.camp.seat && seatNear(dp.x, dp.z, feet);
      const want = (fud && fud.prompt()) || (!drivenHere.camp.seat && atMerchant(dp.x, dp.z, feet) ? "TRADE" : near ? "SIT" : "");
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
      if (feet < DNF - 6) {
        const at = here && here.n ? L.towerArrive(here) : here && here.cave ? here.arrive : L.ARRIVE;
        p.x = at.x; p.z = at.z; p.y = drivenHere.baseY;
      }
    }
    stepTweens(dt);
    fx.update(dt, elapsed);
  };
  const drawExtra = (ctx2d, project) => { remotes.drawNames(ctx2d, project, true); if (scene && scene.foes) scene.foes.drawFlights(ctx2d); if (fud) fud.draw(ctx2d, project); };
  const overlay = (dt) => fx.drawOverlay(dt, drawExtra);
  const onKey = (e) => {
    if (BL.controls.matches(e, "resetView") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving) return pilot.resetCamera();
    if (BL.controls.matches(e, "view") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving) {
      if (pilot.modeAction("mode-toggle")) { e.preventDefault(); return true; }
    }
    if (BL.controls.matches(e, "jetpack") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return toggleJetpack();
    // 1 to 5 take a weapon in hand as a hotbar's keys do (scene-keep.js).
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
    if (fud) { fud.dispose(); fud = null; }
    if (scene && scene.foes) { scene.foes.undarken(RENDER_OPTS); scene.foes.settleFlights(); }
    if (!leaving) world.pilot = pilot.player ? pilot.player.traits.name : null;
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
    BL.keepMerchant.dispose();
    BL.keepQuests.book.hide();
    BL.keepWeaponReveal.stop();
    BL.keepArea.hide();
    BL.keepHealth.hide();
    BL.keepProgressStore.card.hide(); BL.keepLink.onLevelUp = null; BL.keepMap.unbind();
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

  const hallsScene = BL.deferred.scene("keephalls", {
    navigationLevel: () => here?.cave || here === L.ROOM.dungeon ? here : null,
    navigationFloor(level) {
      const points = [];
      const add = (name, label, x, z, icon, about) => points.push({ name, label, x, z, icon, about, group: "Explore", marker: true });
      if (level === L.ROOM.dungeon) {
        const stair = L.STAIR, a = stair.start + stair.landing * stair.turn, r = (stair.r0 + L.R) / 2;
        add("stair", "Up to Great Lounge", L.KC.x + Math.cos(a) * r, L.KC.z + Math.sin(a) * r, "up", "Follow the stairs along the wall.");
        const table = L.PROPS.find(p => p.k === "jailTable");
        add("table", "Jailer’s table", table.x, table.z, "bca", "The table beside the foot of the stairs.");
        for (const [i, cell] of L.CELLS.entries()) add("cell-" + i, "Cell " + (i + 1), cell.x, cell.z, "gate", "Behind the bars along the dungeon wall.");
      } else if (level.fud) {
        const room = level.fud.stage || level, door = room.door || room.exit;
        add("door", "Exit door", level.x + door.x, -room.room.d / 2, "exit", "The passage at the far end of the room.");
        if (level.fud.lobby) add("dock", "Dock", level.x, level.dock.z1, "terrace", "Boats in the harbour.");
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
        } else if (cave.circle) add("portal", "Portal", cave.circle.x, cave.circle.z, "core", "The portal under the floating die in the great ice cave.");
        else add("lava", "Lava pool", cave.x + cave.lava.at, cave.z + cave.lava.z, "forge", "Keep clear of the lava in the chamber.");
      }
      return points;
    },
    wipOf: "keep",
    // The yard's scene keeps these builders warm, and these the yard's, so walking in and out builds nothing again.
    keeps: ["keep"],
    voiceZone: "byzantine-keep.halls",
    micKey: true,
    controlsHelp: (touch) => { const help = BL.crew.signatureHelp(pilot.controlsHelp(touch, ["jetpack"]), pilot.player, touch); help.title = "Valhodl · " + help.title; help.rows.push(BL.controlsHelp.row(["1", "4"], "Choose a weapon (1 to 4)"), BL.controlsHelp.row(["tab"], "Weapon wheel · W A S D switch weapons")); return help; },
    controlsHelpHold: (on) => { pilot.controls.reset(); pilot.setMenuOpen(on, false); },
    id: "keephalls", buildSteps: () => HM.buildSteps(), enter, update, overlay, onDonation, onKey, renderOpts: RENDER_OPTS, stay, leave, stats, liveGeometry,
    root: null, camera: null, input: null, debug: null, agent: null, agentView: null, agentControls: null, agentHandoff: null,
    get inMotion() {
      return !!scene;
    }
  });
})();
