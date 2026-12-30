// Other signed-in visitors on the island, as the Oogas or gorillas they drive. Each one in `BL.net.remotes` with a
// body gets a caveman built from that Ooga's traits or a managed gorilla rig,
// eased toward the room's 15 Hz poses with a walk cycle while it moves, and a nameplate. The crew's own
// copy of that Ooga is sent `away` while someone else drives it, so no Ooga stands twice, and comes back
// when they let go; meanwhile its roster row shows the driver online (`remoteControlled`, the green dot). A scene
// passing `ghost` (the hub) keeps that copy on its own track as a ghost instead (npc-ghosts.js).
// The crew turns its shoulders through remote players without routing around them.
// Who is shown is the scene's `visible(rec)`: the island shows everyone in the main world (`onIsland` lists the
// island's places), every other scene those in its zone (`sameZone`). The crew is optional, for a scene that
// has none until the visitor drives, and `hide(name, on)` lets a scene hide its own decor copy of an Ooga
// someone drives. A nameplate sits over the top of the head exactly as an NPC's name tooltip does (hud.js
// `.tooltip--name`): the same type, box and head anchor, the green online dot left of the name and, for a player in
// voice, the speaker right of it: green while speaking, red with a cross when they muted their microphone. Games can
// opt into the room's `hp` bar, under the name.
// With the scene's `fx`, a line of Ooga Chat is said in a bubble over its speaker's nameplate, the visitor's own
// line over the actor they drive (`player`, or `crew.player` when no callback is supplied).
// Reactions (reactions.js, through `net.subscribeReactions`): an emoji a player sent pops up over their nameplate, or
// over the visitor's own head for their own (id 0), rises a little and fades over REACT_TIME, the newest replacing the
// one before; a raised hand (`rec.hand`, `net.state.hand` for the visitor's own) stands there until it is lowered, never
// moving: a reaction pops up in front of it and rises on over it, and a chat bubble stands over it, never under it.
// Under Calm a reaction only fades. Drawn on the overlay as text (a custom reaction, #730, as its picture, the policy's
// `image`), nothing built or kept.
// `pick` finds the nearest live body along a sight line, mesh by mesh, through a weapon-target list of the pool's own
// (never the scene's input targets, so a live player is seen by a view's crosshair without being tapped, possessed,
// struck or shot); a body that is not shown (another zone, the visitor's own name) is never found, and the scene's
// optional `clear` refuses one behind its rock.
// Ooga Chat speakers on clouds (#659, `net.state.clouds`): where the scene can seat them (`cloudSeat(rec, out)`, the hub's
// clouds), each gets the same body, built from its character, sitting on its seat's cloud as the crew seats a sitter and
// carried with it every frame. Its NPC is a ghost while any body here owns that Ooga (a cloud and a driven body
// together), and solid again only when the last one goes. Its nameplate has a purple dot in place of the green; its
// reactions come from the room's audience feed (`kind: "react"`, by its id) and its raised hand from its entry. A cloud
// body is never picked and never blocks anyone: the clouds are scenery.
// A player lying in a headquarters bed (`rec.rest`, its seat past 0) is laid there by the hub's `posed` hook, through the
// crew's own sleeping poses (crew.js `poseSleeper`), on the side they lie on.
// One pool per scene visit: `create` in enter, `dispose` in leave, before the crew's.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { addChild, removeChild, boundsOf } = BL.scene;
  const { quat } = BL.math;
  // A remote strike's arm swing, raised then brought down, in seconds; and the scratch the gun hold works in.
  const SWING_TIME = 0.35;
  const MAX = 32;
  // What a copy's `weapon.parked` reads while it shows no primary: parked on their own page, nothing to hand back here.
  const REMOTE_PARKED = Object.freeze({});
  const EASE = 10;
  const SNAP = 8;
  const WALK_SPEED = 0.35;
  // Preserve the existing Ooga footprint; an Ooga stands as tall as its own head (the crew's `bodyHeightOf`) and
  // gorillas expose their posed envelope. BODY_HEIGHT is the scenes' `outsideActorHeight` for a body without one.
  const BODY_RADIUS = 0.3, BODY_HEIGHT = 2.2;
  // Nameplate parts, in CSS pixels, the NPC name tooltip's (`.tooltip--name` in style.css, placed by hud.js): the page's
  // monospace (--mono) at NAME_SIZE bold with NAME_SPACING, a NAME_LINE line in a box padded NAME_PAD_X by NAME_PAD_Y
  // whose bottom stands NAME_BOTTOM over the head's top, centred across the head; the DOT_D online dot DOT_GAP left of
  // the name, both centred on its line; the health bar under the name (HEALTH_ROW more box, as the tooltip's row); the
  // microphone (MIC) ICON_GAP right of the name. A chat bubble stands over the box as over an NPC's tooltip (SPEECH_GAP).
  const NAME_SIZE = 13, NAME_LINE = NAME_SIZE * 1.3, NAME_SPACING = "0.39px", NAME_PAD_X = 5, NAME_PAD_Y = 3, NAME_BOTTOM = 2;
  const DOT_D = 8, DOT_GAP = 6, SPEECH_GAP = 6, EDGE = 8;
  // With health the tooltip grows a second grid row: the row gap, then the 4-pixel bar with -2 and +1 margins.
  const BAR_W = 72, BAR_H = 4, BAR_ROW = DOT_GAP - 2, HEALTH_ROW = DOT_GAP + BAR_H - 2 + 1, ICON_GAP = 4;
  const NAME_BOX = Math.round(NAME_PAD_Y * 2 + NAME_LINE), NAME_BOX_HEALTH = Math.round(NAME_PAD_Y * 2 + NAME_LINE + HEALTH_ROW);
  // Where a plate's top stands among those already drawn (`placed`, `n` boxes of left, top, right, bottom): over any it
  // would overlap, a plate's height and a little more at a time; with no room left over it at the view's top, under it
  // instead; and never past the view's top or foot, so every plate stays on screen. Allocates nothing.
  const stack = (placed, n, left, top, boxW, boxH, viewH) => {
    for (let again = true, tries = 0, down = false; again && tries < 8; tries++) {
      again = false;
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        if (!(left < placed[o + 2] && left + boxW > placed[o] && top < placed[o + 3] && top + boxH > placed[o + 1])) continue;
        if (!down && placed[o + 1] - boxH - 2 < EDGE) down = true;
        top = Math.round(down ? placed[o + 3] + 2 : placed[o + 1] - boxH - 2);
        again = true;
      }
    }
    return Math.max(EDGE, Math.min(Math.max(EDGE, viewH - boxH - EDGE), top));
  };
  // The font, and where its baseline falls in the name's line as the tooltip's CSS lays it out: read once.
  // The tooltip's hidden copy forces a layout, so it is measured in an idle moment after the first pool is made (`create`),
  // or during sliced scene entry. Drawing a plate first still measures it on demand.
  let nameFont = "", nameBaseline = 0, plateQueued = false;
  const measurePlate = () => {
    if (nameFont) return;
    const mono = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim() || "ui-monospace, monospace";
    nameFont = `bold ${NAME_SIZE}px ${mono}`;
    // Measured on a hidden copy of the tooltip itself, once: a zero-size inline block stands on the line's baseline.
    const box = document.createElement("div"), text = document.createElement("span"), probe = document.createElement("span");
    box.className = "tooltip tooltip--name"; box.style.visibility = "hidden";
    probe.style.cssText = "display:inline-block;width:0;height:0";
    text.textContent = "Mg"; text.appendChild(probe); box.appendChild(text); document.body.appendChild(box);
    nameBaseline = probe.getBoundingClientRect().bottom - text.getBoundingClientRect().top;
    box.remove();
    if (!(nameBaseline > 0 && nameBaseline < NAME_LINE)) {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = nameFont;
      const metrics = ctx.measureText("Mg");
      nameBaseline = (NAME_LINE - metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2 + metrics.fontBoundingBoxAscent;
    }
  };
  // The window's size for the plates, read on resize rather than in the frame, where it can force a layout.
  let winW = window.innerWidth, winH = window.innerHeight;
  window.addEventListener("resize", () => { winW = window.innerWidth; winH = window.innerHeight; });
  const NAME_STROKE = "rgba(20, 14, 8, 0.85)", NAME_FILL = "#f3efe4", BAR_TRACK = "rgba(0, 0, 0, 0.55)", ONLINE = "#22c55e", CLOUD_DOT = "#b18aff";
  // A reaction's emoji and the raised hand, in CSS pixels over the nameplate's box (or the head's top): how long a
  // reaction shows, how far it rises (further from a raised hand, to clear it), its pop and fade.
  const EMOJI_FONT = "26px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  const HAND_FONT = "20px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  const REACT_TIME = 2.6, REACT_LIFT = 16, REACT_RISE = 22, REACT_OVER = 14, REACT_POP = 0.18, REACT_FADE = 0.7;
  // A chat bubble over a raised hand stands this much higher, its tail clear over the hand.
  const HAND_ROOM = 26;
  const CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Viewer only. A free camera may be looking through a nearby power at a different player.
  // Ease it away as its centre approaches the line between the lens and the point of interest.
  const clearance = (cave, camera) => {
    if (!camera?.position || !camera.target) return 1;
    const eye = camera.position, end = camera.target, p = cave.root.position;
    const x = end.x - eye.x, y = end.y - eye.y, z = end.z - eye.z;
    const dx = p.x - eye.x, dy = p.y + cave.parts.head.position.y - eye.y, dz = p.z - eye.z;
    const t = Math.max(0, Math.min(1, (dx*x + dy*y + dz*z) / (x*x + y*y + z*z || 1)));
    const distance = Math.hypot(dx - t*x, dy - t*y, dz - t*z);
    const reach = BL.characterBaked?.powerProfile?.(cave.traits.baked)?.giant ? 7.65 : 1.1;
    return Math.min(1, Math.max(0, (distance - reach * 0.42) / (reach * 0.58)));
  };
  // The pool of the scene that updated last: only the active scene's pool updates.
  let activePool = null;
  // The scenes' cabinet levers by seat (arcadeModels.joystick): a scene registers each of its cabinets' while it shows
  // them, and `stick` null takes one off; a player at that seat works it (`playCabinet`).
  const sticks = new Map();
  const joystick = (id, stick) => { if (stick) sticks.set(id, stick); else sticks.delete(id); };
  const BAR_FILL = "#d8892b", BAR_KO = "#e5533d", ICON_IDLE = "#a6a6a2", ICON_SPEAKING = "#22c55e", ICON_MUTED = "#e5533d";
  // A chat line stays up this long once said through.
  const CHAT_SAY = 4;
  // A sight test stops this short of a picked body's surface, so the body itself never blocks it.
  const PICK_MARGIN = 0.035;
  // An unused pick slot: no geometry, so the picker passes it over before reading anything else.
  const IDLE_PICK = { geometry: null, visible: false }, IDLE_OWNER = { kind: "none", weaponType: "none" };
  // The voice mark's size on a nameplate: the roster's microphone, its square in CSS pixels.
  const MIC = 12;

  // The zones the hub itself reports, which share its coordinates: the main world (voice-blend.js), and the cave
  // entrances' own names, still sent by a page loaded before they became the island's (`cave-<id>` for a mouth with no
  // name of its own). Never a separate scene's zone, such as the Ember Den.
  const OLD_CAVES = new Set(["lab", "bca", "factory", "arcade", "mirror"]);
  const onIsland = (zone) => BL.voiceBlend.world(zone) || OLD_CAVES.has(zone) || typeof zone === "string" && zone.startsWith("cave-");
  const sameZone = (rec) => rec.zone === BL.net.state.zone;

  // `posed(cave, feetY)` lets the scene finish a body's pose once it stands where the room says: the hub sets a
  // swimmer's arms by it, from the position the pose transport already carries, with no simulation of its own.
  // A hub supplies its companion's style and hides its local copy through the gorilla hooks; other scenes
  // use a basic managed rig. Both bodies share the room pose, nameplate and collision actor lifecycle.
  // A scene with `ghost(cave, on)` (the hub, npc-ghosts.js) keeps the crew's copy on its own track instead: never
  // sent away nor marked `remoteControlled`, only drawn as a ghost while the remote body stands beside it.
  // `unarmed` is a place with no weapons: however a body's last pose reads, it shows neither club nor gun there.
  // An interior can present the same shared seat in a different layout. Apply
  // its translation before easing so body, collisions and nameplate agree.
  const create = ({ root, crew = null, fx = null, player = null, posed = null, localOffset = null, worldY = null, visible = sameZone, shortlist = null, overflowVisible = null, hide = null, createGorilla = null, hideGorilla = null, ghost = null, unarmed = false, cloudSeat = null, cloudsShown = null }) => {
    const net = BL.net;
    // (Node's checks make pools with no document to measure in.)
    if (!nameFont && !plateQueued && typeof document !== "undefined" && typeof getComputedStyle === "function") {
      plateQueued = true;
      (window.requestIdleCallback || ((fn) => window.setTimeout(fn, 1)))(measurePlate, { timeout: 3000 });
    }
    const bodies = new Map();
    // Only visible actors currently emitting an effect compete. Rank after posing to use this
    // frame's positions, including newly promoted bodies. Never change the network shortlist.
    const emitters = new Array(MAX), keys = new Float64Array(MAX), order = new Uint32Array(MAX), scratch = BL.math.sortScratch(MAX);
    let emitting = 0;
    let crowd = null;
    const origin = { x: 0, y: 0, z: 0 };
    const pets = crew?.pets || BL.crew.createPets({ fx }, root);
    // The chat subscription, taken on the first update and again after a kept hub's suspend disposed it; the
    // shot and strike subscriptions the same way.
    let unheard = null, unshot = null, unswung = null, unreacted = null, unaudience = null;
    // Where the scene seats a cloud speaker this frame (`cloudSeat`'s out), and the entry for an id, by a walk of the
    // room's short list (32 at most) rather than a map kept beside it.
    const CLOUD_AT = { x: 0, y: 0, z: 0, yaw: 0 };
    const cloudVoice = (id) => id.startsWith("gh:") ? Number(id.slice(3)) : 0;
    const cloudOf = (id) => {
      const list = net.state.clouds;
      for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    };
    // `dx`, `dz` and `dy` are what the body's feet and top did in the last update, which a player on its head rides.
    const actorPool = Array.from({ length: MAX }, () => ({ id: null, player: true, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, radius: BODY_RADIUS, height: BODY_HEIGHT }));
    const actorList = [];
    // Every shown mesh under each body, for `pick` alone, gathered afresh from the bodies' graphs at each pick: gear put
    // on after a body was built (a jetpack, a gun, a magazine, anything nested under them) counts at once, and a part
    // taken off, moved under another node or replaced drops out, since only what hangs under a body standing in this
    // scene is gathered. Slots are reused in place; every slot past the last gathered holds `IDLE_PICK`, so the list
    // keeps no old part alive and never shrinks or reallocates once it has grown to the most meshes the bodies have shown.
    const pickTargets = [], picker = BL.weaponTargets.create(pickTargets);
    let pickCount = 0;
    // Keep ordinary combat contacts for both signatures. The picker owns the matrices below a
    // powered head or extended body, inheriting the live pose, visibility and newly attached gear.
    const formPicks = new WeakMap();
    const gatherPicks = (node, owner, parentPick = null) => {
      const cave = owner.cave, head = cave.power && node === cave.parts.head;
      // The picker sees the whole active twirl regardless of which copies get drawn.
      const trail = cave.twirlActive && cave.parts.chukTrail.includes(node);
      if (!node.visible && !trail || node.broadcastProp) return;
      if (head || parentPick || cave.legForm || trail) {
        let pick = formPicks.get(node);
        if (!pick) {
          pick = Object.create(node);
          pick.pickSource = node;
          if (trail) pick.visible = true;
          pick.local = BL.math.mat4.create();
          pick.world = BL.math.mat4.create();
          formPicks.set(node, pick);
        }
        pick.parent = parentPick || node.parent;
        pick.scale = head ? cave.template.parts.head.scale : node.scale;
        if (cave.legForm && !BL.appleLegs.pickPart(cave, node, pick)) return;
        node = parentPick = pick;
      }
      // Instanced batches (breath puffs) are effects, not the body.
      if (node.geometry && !node.instanceData) {
        if (pickCount === pickTargets.length) pickTargets.push({ node, owner, radius: 0 });
        else { const slot = pickTargets[pickCount]; slot.node = node; slot.owner = owner; }
        pickCount++;
      }
      for (const child of node.children) gatherPicks(child, owner, parentPick);
    };
    const idlePicks = (from) => {
      for (let i = from; i < pickTargets.length; i++) { const slot = pickTargets[i]; slot.node = IDLE_PICK; slot.owner = IDLE_OWNER; }
    };
    const syncPicks = () => {
      pickCount = 0;
      for (const entry of bodies.values()) if (!entry.cloud && entry.cave.root.parent === root) gatherPicks(entry.cave.root, entry.pickOwner);
      idlePicks(pickCount);
    };

    // The crew's Ooga of this name goes away while a remote drives it; its own override comes back after.
    const hideLocal = (entry) => {
      if (entry.gorilla) {
        if (hideGorilla) hideGorilla(entry.name, true);
        return;
      }
      if (hide) hide(entry.name, true);
      if (!crew) return;
      const cave = crew.cavemen.get(entry.name);
      if (!cave || cave === crew.player || cave.localBody) return;
      if (ghost) {
        entry.ghosted = cave;
        ghost(cave, true);
        return;
      }
      entry.hidden = cave;
      entry.hiddenOverride = cave.override;
      cave.override = "away";
      cave.remoteControlled = true;
      crew.refreshStates();
    };
    const restoreLocal = (entry) => {
      if (entry.gorilla) {
        if (bodies.get(entry.id)?.body === entry.body && bodies.get(entry.id) !== entry) return;
        if (hideGorilla) hideGorilla(entry.name, false);
        return;
      }
      if (hide) hide(entry.name, false);
      // Another body here still owns this Ooga (a cloud and a driven body at once): it stays a ghost for that one.
      if (entry.ghosted) for (const other of bodies.values()) if (other !== entry && other.ghosted === entry.ghosted) { entry.ghosted = null; return; }
      if (entry.ghosted && crowd?.owns(entry.name)) { entry.ghosted = null; return; }
      if (entry.ghosted) {
        // Solid again where its track has it; nothing else about it changed.
        const ghosted = entry.ghosted;
        entry.ghosted = null;
        ghost(ghosted, false);
        return;
      }
      const cave = entry.hidden;
      if (!cave) return;
      entry.hidden = null;
      cave.override = entry.hiddenOverride;
      cave.remoteControlled = false;
      // Settled in place: a walk back in from away assumes a work slot, and a chilling Ooga has none.
      crew.refreshStates(true);
    };

    // A character as the registry names it (claims are case-insensitive), which the crew's map is keyed by.
    const canonical = (name) => { const c = BL.characters.get(name); return c ? c.handle : name; };
    // An Ooga's body for a remote player, built from its character as this page has it now, placed under the pool.
    const oogaBody = (name, x, y, z) => {
      BL.characterLive?.meet(name);
      const cave = BL.models.caveman(BL.contributors.traitsFor(name));
      BL.crew.preparePresentation(cave);
      const parts = cave.parts;
      for (const key of ["snack", "gun", "jetpack", "jetFlame"]) if (parts[key]) parts[key].visible = false;
      // Remote rigs arrive after the hub's outline registry is built. Like Tess, their attached UI uses
      // the overlay's exact visibility test instead of requiring an entry in that static registry.
      cave.root.sightHidden = true;
      // Measured as built, before it is placed: feet at the root's own height, as the crew measures its Oogas.
      const height = BL.crew.bodyHeightOf(cave);
      cave.sleepParts = { armRX: parts.armR.position.x, armLX: parts.armL.position.x, headX: parts.head.position.x, headY: parts.head.position.y, headZ: parts.head.position.z };
      addChild(root, cave.root);
      cave.baseY = cave.root.position.y; cave.visualHeight = height; cave.bodyHeight = BL.crew.PLAY_BODY.height; cave.bodyRadius = BODY_RADIUS; cave.jetFuel = 1; cave.hopV = 0;
      cave.flightOffset = { x: 0, y: 0, z: 0 };
      cave.attachCompanion = () => {
        // The shared terrain queries read the owner's standing envelope and passenger origin.
        cave.hop = 0;
        cave.riding = { support: null, outside: null, x, y: y + cave.baseY, z };
        pets.attach(cave);
        // Detached from the sightHidden root, and as late to the outline registry as the body it follows.
        cave.pet.node.sightHidden = true;
      };
      if (parts.dog) cave.attachCompanion();
      return cave;
    };
    // The body taken off the pool: its rest equipment, speech, root and pet.
    const unbody = (cave) => {
      cave.maskBreath?.dispose();
      if (cave.restEquipment) cave.restEquipment.release(cave);
      if (fx) fx.hush(cave);
      removeChild(root, cave.root);
      if (cave.pet) removeChild(cave.pet.node.parent, cave.pet.node);
    };
    // A player whose character was published anew with parts its body lacks (character-live.js `outdated`): a body
    // built afresh where the old one stands, in the same frame, with the entry's motion, beam and plate kept, so it
    // goes on walking, sitting or flying from the room's next pose as before, with a brief sparkle for the change.
    const renew = (entry) => {
      const old = entry.cave, cave = oogaBody(entry.name, entry.x, entry.y, entry.z);
      cave.root.position.x = old.root.position.x; cave.root.position.z = old.root.position.z;
      cave.root.position.y += old.root.position.y - old.baseY;
      cave.root.rotation.y = old.root.rotation.y; cave.root.visible = old.root.visible;
      if (old.hammockRest) cave.hammockRest = old.hammockRest;
      pets.resume(cave.pet, old.pet);
      unbody(old);
      entry.cave = cave; entry.pickOwner.cave = cave; entry.jetNode = entry.jetFlame = null;
      idlePicks(0); pickCount = 0;
      BL.characterLive.sparkle(fx, cave);
    };
    const build = (rec) => {
      // A land's areas report from their own middles (zone-map.js `offsetOf`); this scene's coordinates add it back.
      const o = BL.zoneMap.offsetOf(rec.poseZone || rec.zone), shift = localOffset && localOffset(rec);
      const rx = rec.x + o.x - (shift ? shift.x : 0), rz = rec.z + o.z - (shift ? shift.z : 0);
      const y = rec.y - (shift ? shift.y : 0), ry = worldY ? worldY(rx, y, rz) : y;
      const gorilla = rec.bodyKind === "gorilla" || rec.body.startsWith("gorilla:");
      const decoded = rec.bodyName || (gorilla ? rec.body.slice(8) : rec.body);
      // Claims are case-insensitive; scene maps use the contributor's canonical handle.
      const owner = gorilla && BL.characters.get(decoded), name = owner ? owner.handle : decoded;
      const cave = gorilla
        ? (createGorilla && createGorilla(name, rec)) || BL.agent.create({ managed: true, groundAt: () => rec.y, x: rx, z: rz, heading: rec.yaw })
        : oogaBody(name, rx, ry, rz);
      const motion = gorilla ? { walkPhase: NaN, walkGait: "knuckle", climb: 0, climbStride: 0, climbDirection: 0, climbSide: 0, swim: 0, lab: false, labRunIn: false, office: false, officeRise: 0, climbApproach: 0, climbLean: 0, haul: NaN, haulTop: 0, dragging: false, throwProgress: 0 } : null;
      if (gorilla) { cave.root.sightHidden = true; addChild(root, cave.root); }
      // Its hip over its feet is the body's own (`cave.baseY`), which a worn height moves (character-wardrobe.js).
      const entry = { id: rec.id, body: rec.body, name, gorilla, cave, motion, get baseY() { return gorilla ? 0 : this.cave.baseY; }, get height() { return gorilla ? 0 : this.cave.visualHeight; }, top: NaN, dTop: 0,
        fuelTarget: 1, fuelTime: 0, nextTint: 0,
        // The walk's step from the last sample, when it came and how fast it turned since the one before.
        gaitAt: NaN, gaitPhase: 0, gaitRate: 0, puff: 0, puffs: -1, jetNode: null, jetFlame: null, swing: 0, shotAt: -Infinity, lastHeld: 0, lastMode: 0, lastMelee: 0, sampleAt: 0, sampleSwap: 0, sampleSwapIndex: 0, x: rx, y: ry, z: rz, yaw: rec.yaw, phase: 0, hidden: null, hiddenOverride: null, ghosted: null, label: "", labelW: 0,
        react: "", reactT: 0, screenX: NaN, plateLeft: NaN, plateTop: NaN, plateW: 0, plateH: 0, plateTextX: NaN, plateBaseline: NaN, plateBarLeft: NaN, plateBarTop: NaN, pickOwner: { kind: "player", id: rec.id, cave, weaponType: "none" } };
      bodies.set(rec.id, entry);
      hideLocal(entry);
      return entry;
    };

    const drop = (entry) => {
      if (entry.broadcast) entry.broadcast.dispose();
      // Its slots let go of its parts now, not at the next pick.
      idlePicks(0);
      pickCount = 0;
      if (entry.gorilla) {
        if (entry.cave.restEquipment) entry.cave.restEquipment.release(entry.cave);
        if (fx) fx.hush(entry.cave);
        entry.cave.dispose();
      } else unbody(entry.cave);
      restoreLocal(entry);
      bodies.delete(entry.id);
    };

    // The body as its own page poses it, through the crew's own poses (`poseGait`, `poseCloseWalk`): its gait, a
    // close walk's step sideways and back, the shoulder's turn and the peek's lean (`shownLean`, which the weapon
    // pose applies) from the pose's visual state. A walk goes on from its last sample at the rate it turned between
    // the last two. An older page's pose has none of it: that body walks at its own step while it moves.
    const pose = (entry, rec, dt) => {
      const { cave } = entry, gaits = BL.crew, GAIT = gaits.GAIT;
      const parts = cave.parts, v = rec.visual;
      if (v && rec.visualBody) {
        // 1100 to 1199: seated on a deep body's cushion of that many centimetres (crew.js `seatPad`).
        const gait = v[17], ladder = gait >= 2000, padded = gait >= 1100 && gait <= 1199;
        if (padded || cave.padLift) gaits.seatPad(cave, padded ? (gait - 1100) / 100 : 0);
        if (gait >= 1 && gait <= 629 || ladder) {
          const phase = (ladder ? gait - 2000 : gait - 1) / 100;
          if (rec.visualAt !== entry.gaitAt) {
            const gap = (rec.visualAt - entry.gaitAt) / 1000, turn = Math.atan2(Math.sin(phase - entry.gaitPhase), Math.cos(phase - entry.gaitPhase));
            entry.gaitRate = gap > 0.02 && gap < 0.5 ? turn / gap : 10;
            entry.gaitPhase = phase; entry.gaitAt = rec.visualAt;
          }
          gaits.poseGait(cave, ladder ? GAIT.ladder : GAIT.walk, entry.gaitPhase + entry.gaitRate * Math.min(0.3, Math.max(0, (net.serverNow() - entry.gaitAt) / 1000)), v[22] / 100);
          if (!ladder && (v[19] || v[20])) gaits.poseCloseWalk(cave, v[19] / 100, v[20] === 1);
        } else {
          gaits.poseGait(cave, gait === 1000 ? GAIT.fly : gait === 1001 ? GAIT.fall : GAIT.stand);
          if (parts.shinR && (gait === 1002 || gait === 1003 || padded)) {
            BL.bodyFrameV2.poseSeatedLegs(parts, gait === 1003 ? "ground" : "seated");
            parts.armL.rotation.x = parts.armR.rotation.x = BL.bodyFrameV2.restArm;
          }
          entry.gaitAt = NaN; entry.gaitPhase = entry.gaitRate = 0;
        }
        const turn = v[21] / 100;
        for (let i = 0; i < cave.root.children.length; i++) {
          const part = cave.root.children[i];
          part.poseYaw = part === parts.head ? 0 : turn;
        }
        cave.shownLean = v[18] / 100;
      } else {
        // An older or missing pose must not leave the last spin on the body.
        if (cave.clubSwing === "combo" && !cave.placeClub) {
          for (let i = 0; i < cave.root.children.length; i++) cave.root.children[i].poseYaw = 0;
        }
        const moved = Math.hypot(entry.dx, entry.dz) / Math.max(dt, 1e-3);
        if (moved > WALK_SPEED) {
          entry.phase += dt * 10;
          gaits.poseGait(cave, GAIT.walk, entry.phase);
        } else {
          entry.phase = 0;
          gaits.poseGait(cave, GAIT.stand);
        }
        cave.shownLean = 0;
      }
      cave.root.position.x = entry.x;
      cave.root.position.y = entry.y + entry.baseY;
      cave.root.position.z = entry.z;
      cave.root.rotation.y = entry.yaw;
    };

    // A skater on his board as his own page rides it (`crew.rideBoard`): on it while the pose's visual flags say so
    // (8192), an ollie while his gait is in the air. `pose` has set the root's height from `cave.baseY`, which already holds the deck's lift.
    const skate = (entry, rec, dt) => {
      const cave = entry.cave, board = cave.parts.board;
      if (!cave.modelled || !board || !board.ride) return;
      const v = rec.visual, riding = !!(v && v[3] & 8192);
      if (!riding && !cave.skate) return;
      cave.skateTurn = v && rec.visualBody ? v[21] / 100 : 0;
      const air = !!(v && rec.visualBody && (v[17] === 1000 || v[17] === 1001)) || Math.abs(cave.hopV) > 0.3;
      BL.crew.rideBoard(cave, dt, riding, Math.hypot(entry.dx, entry.dz), air);
    };

    // A player's signature as their page plays it (crew.js `signatureFlags`): the colourway they wear or
    // the form they are in, and a mask puff each time their count moves; the count first seen is only noted, so arriving never replays an old one.
    const signature = (entry, rec) => {
      const cave = entry.cave, flags = rec.signature | 0, count = flags >> 1 & 63;
      if (cave.traits.power) cave.powered = !!(flags & 1);
      else if (cave.tint && !BL.crew.stretches(cave) && jetClock >= entry.nextTint && (cave.tintState | 0) !== (flags & 1)) {
        // Sample the latest colour. A flurry of remote toggles must not flash on another screen.
        BL.crew.wearTint(cave, flags & 1);
        entry.nextTint = jetClock + (CALM.matches ? 1 : 0.5);
      }
      if (count === entry.puffs) return;
      if (entry.puffs >= 0 && cave.traits.gasMask && cave.root.visible) cave.maskBreath?.cue();
      entry.puffs = count;
    };

    const poseGorilla = (entry, rec, dt) => {
      const g = rec.g, sleeping = !!(g && g[0] & 64), flags = sleeping ? 0 : g ? g[0] : 0, motion = entry.motion;
      motion.walkGait = flags & 8 ? "gallop" : "knuckle";
      motion.climb = flags & 4 ? 1 : 0;
      motion.climbStride = g ? g[2] : 0;
      motion.climbDirection = g ? g[3] : 0;
      motion.climbSide = g ? g[4] : 0;
      motion.swim = g && !sleeping ? g[5] : 0;
      motion.lab = !!(flags & 16);
      // The lab normally forces an upright pose; preserve the sender's explicit biped bit on its approach.
      motion.labRunIn = !(flags & 2);
      motion.office = !!(flags & 32);
      motion.officeRise = flags & 2 ? 1 : 0;
      // The new body's climbing and dragging from its page's extra (net.js `gx`); an older page sends none.
      const gx = sleeping ? null : rec.gx;
      motion.climbApproach = gx ? gx[0] / 100 : 0; motion.climbLean = gx ? gx[1] : 0;
      motion.haul = gx && gx[2] >= 0 ? gx[2] / 100 : NaN; motion.haulTop = entry.y + (gx ? gx[3] / 100 : 0);
      motion.dragging = !!(gx && gx[4] > 0); motion.throwProgress = gx && gx[4] > 0 ? (gx[4] - 1) / 100 : 0;
      const speed = sleeping ? 0 : g ? g[1] : Math.hypot(entry.dx, entry.dz) / Math.max(dt, 1e-3);
      const lounge = sleeping ? g[3] < -0.5 ? "left" : g[3] > 0.5 ? "right" : "back" : "";
      entry.cave.poseManaged(dt, entry.x, entry.y, entry.z, entry.yaw, speed, !!(flags & 1), !!(flags & 2), lounge, motion);
    };

    // The visitor's own reaction over their head, and the body whose chat bubble their raised hand lifts.
    let selfReact = "", selfReactT = 0, lifted = null;
    // Their jetpack from the room's `jet` (net.js): the character's built-in one, or the hub's model, put on as the
    // crew puts one on (`crew.jetpackNode`) the first time it shows. The flame flickers and sparks as the crew's do.
    let jetClock = 0;
    // A foot rocket's burn (the signature flags' 128) lights the character's own thrusters as its page does.
    const showJet = (entry, rec, dt) => {
      const jet = rec.jet, owned = rec.visual && (rec.visual[3] & 4);
      const cave = entry.cave, parts = cave.parts, rocket = !jet && !!(rec.signature & 128) && !!cave.traits.footRockets;
      if (!entry.jetNode) {
        if (!jet && !owned && !rocket) return;
        const builtIn = BL.crew.builtInJetpack(cave);
        entry.jetNode = builtIn ? parts.jetpack : BL.crew.jetpackNode(cave.root, cave.traits.height, 0, BL.hubModels.jetpack(), BL.hubModels.jetFlame());
        entry.jetFlame = builtIn ? parts.jetFlame : entry.jetNode.children[0];
        cave.presentationJet = { node: entry.jetNode, flame: entry.jetFlame, power: 0 };
        // Seated on a modelled back as its own page seats it, so what is slung beside it hangs alike.
        if (!builtIn) BL.crew.seatJetpack(cave, entry.jetNode, BL.hubModels.jetpack(), cave.presentationJet);
      }
      const power = jet >> 1, flame = entry.jetFlame;
      cave.presentationJet.power = power;
      // DSB's Ooga and both kinds of companion read this one displayed level.
      // Bridge consecutive 10 Hz readings, snapping on equip, empty or a large correction.
      const fuel = rec.jetFuel ?? 1;
      if (rec.zone === "dsb-outside" && cave.jet && (jet & 1) && fuel > 0 && fuel < 1 && Math.abs(fuel - cave.jetFuel) < 0.1) {
        if (fuel !== entry.fuelTarget) entry.fuelTime = 0.1;
        if (dt >= entry.fuelTime) cave.jetFuel = fuel;
        else cave.jetFuel += (fuel - cave.jetFuel) * dt / entry.fuelTime;
        entry.fuelTime = Math.max(0, entry.fuelTime - dt);
      } else {
        cave.jetFuel = fuel;
        entry.fuelTime = 0;
      }
      entry.fuelTarget = fuel;
      BL.crew.showJetFuel(entry.jetNode, cave.jetFuel);
      cave.jet = jet & 1 ? cave.presentationJet : null;
      entry.jetNode.visible = (jet & 1) === 1 || rocket;
      flame.visible = entry.jetNode.visible && (power > 0 || rocket);
      if (flame.visible) flame.scale.y = (0.7 + Math.sin(jetClock * 40 + entry.id) * 0.3) * (rocket ? 1 : power / 2);
    };
    // The same third-person grip, sling, recoil and reload poses as the local crew. Timers are sampled
    // state, aged on the room's clock; a late join never starts an obsolete action from its beginning.
    const showWeapon = (entry, rec, dt) => {
      const cave = entry.cave, parts = cave.parts, w = cave.weapon, weapon = rec.weapon | 0;
      const held = weapon & 3, mode = weapon & 4, v = rec.visual, now = net.serverNow();
      const age = v ? Math.max(0, (now - rec.visualAt) / 1000) : 0, fresh = age < 0.5;
      if (held !== entry.lastHeld || mode !== entry.lastMode) { entry.shotAt = -Infinity; entry.swing = 0; }
      entry.lastHeld = held; entry.lastMode = mode;
      const flags = v ? v[3] : 1 | (held === 2 ? 2 : 0);
      w.primaryOwned = !!(flags & 1); w.secondaryOwned = !!(flags & 2); cave.jetpackOwned = !!(flags & 4);
      // No primary on their page is theirs parked (crew.js `parkWeapons`) or a place's own put away: a club kept in hand still shows.
      w.parked = flags & 1 ? null : REMOTE_PARKED;
      w.equipped = held === 2; w.primaryEquipped = held === 1; w.aiming = !!mode;
      w.ammo = weapon >> 3;
      parts.head.quaternion = null;
      const headEase = 1 - Math.exp(-EASE * dt);
      parts.head.rotation.x += ((v ? v[0] / 100 : 0) - parts.head.rotation.x) * headEase;
      // The hammock and study beanbags use aim yaw for a head turn over fixed hips.
      const looking = cave.restEquipment?.beanbag || rec.rest && rec.rest[0] === 0 && rec.rest[1] === 2;
      parts.head.rotation.y += ((v && looking ? v[2] / 100 : 0) - parts.head.rotation.y) * headEase;
      w.aimPitch = v ? v[1] / 100 : parts.head.rotation.x;
      w.aimYaw = v ? v[2] / 100 : 0;
      w.recoil = held === 2 ? Math.max(v ? v[4] / 1000 - age : 0, 0.24 - (now - entry.shotAt) / 1000, 0) : 0;
      w.reloading = held === 2 && fresh && !!(flags & 8);
      w.reloadSpare = fresh && !!(flags & 16);
      w.spareAmmo.length = v ? v[16] ? 2 : v[15] ? 1 : 0 : 0;
      if (w.spareAmmo.length > 0) w.spareAmmo[0] = v[15] - 1;
      if (w.spareAmmo.length > 1) w.spareAmmo[1] = v[16] - 1;
      w.reloadMagazine = flags & 2048 ? 1 : 0; w.swapMagazine = flags & 4096 ? 1 : 0;
      const handoff = flags >> 8 & 3;
      w.reloadHandoffTime = v ? Math.max(0, v[6] / 1000 - age) : 0;
      w.reloadHandoff = held === 2 && w.reloadHandoffTime > 0 ? handoff === 1 ? -1 : handoff === 2 ? 1 : handoff === 3 ? 2 : 0 : 0;
      w.swapTime = held === 2 && v ? Math.max(0, v[7] / 1000 - age) : 0;
      if (v && rec.visualAt !== entry.sampleAt && w.swapTime > 0 && (v[7] > entry.sampleSwap + 30 || w.swapMagazine !== entry.sampleSwapIndex)) {
        const i = w.swapMagazine;
        if (i < w.spareAmmo.length) {
          const model = cave.magazineModels[i] || (cave.magazineModels[i] = BL.crew.createMagazineModel());
          if (parts.armL.quaternion) model.armStart.set(parts.armL.quaternion);
          else quat.fromEuler(model.armStart, parts.armL.rotation.x, parts.armL.rotation.y, parts.armL.rotation.z);
        }
      }
      entry.sampleSwap = v ? v[7] : 0; entry.sampleSwapIndex = w.swapMagazine;
      const cut = held === 1 && v && rec.visualBody && !cave.placeClub && (fresh || !(flags & 32)) ? flags >> 6 & 3 : 0;
      const melee = held === 1 && v && !cut ? Math.max(0, v[8] / 1000 - age * (cave.traits.nunchaku ? 1.9 : 1)) : 0;
      entry.lastMelee = melee;
      entry.sampleAt = rec.visualAt;
      w.meleeTime = melee;
      w.meleeHeld = held === 1 && fresh && !!(flags & 32);
      if (w.meleeHeld) w.meleeTime = Math.max(0.24, w.meleeTime);
      w.meleeHeldTime = v ? Math.min(1.24, v[9] / 1000 + (w.meleeHeld ? age : 0)) : 0;
      w.meleeCharge = v ? v[10] / 100 : 0;
      w.meleeStrikeTime = BL.crew.strikeTime();
      if (!cave.placeClub) BL.crew.readPrimary(cave, cut, v ? v[8] : 0, age);
      w.meleeReadyTime = v ? Math.max(0, v[11] / 1000 - age) : 0;
      w.axeIdle = !v ? 1.3 : v[12] ? Math.min(1.3, v[12] / 1000 + age) : 0;
      w.bashTime = held === 2 && v ? Math.max(0, v[13] / 1000 - age) : 0;
      cave.twirlUntil = v ? now / 1000 + Math.max(0, v[14] / 1000 - age) : 0;
      cave.twirlHand = flags & 1024 ? 1 : 0;
      parts.snack.visible = false;
      if (w.reloading && !w.reloadHandoff) BL.crew.poseReload(cave, ((v[5] / 1000 + age) % BL.crew.RELOAD_PERIOD) / BL.crew.RELOAD_PERIOD, false);
      // Older pages still send the original strike event; new pages reconcile the action's actual phase.
      if (entry.swing > 0) entry.swing = Math.max(0, entry.swing - dt);
      if (!v && entry.swing > 0) {
        w.primaryEquipped = true; w.meleeTime = entry.swing;
      }
      BL.crew.poseEquipment(cave, true, now / 1000);
      if (cut) BL.crew.poseTurn(cave, v[21] / 100);
      if (parts.loin?.studyWrap) BL.oogaRig.drape(cave, dt);
      // Weights hung from the weapon (Joe's scales' pans) swing on this page from the arm's own movement: nothing is sent.
      if (parts.hangers) BL.crew.swingHangers(cave, dt);
      if (parts.chuk) {
        cave.chukAngle += ((parts.club.parent === parts.armR && w.primaryEquipped ? 0 : 2.4) - cave.chukAngle) * (1 - Math.exp(-12 * dt));
        parts.chuk.rotation.x = cave.chukAngle;
      }
    };
    // A player at an arcade cabinet (the room's `cabinets`, net.js `cabinetSeats`) stands, by their room pose, on the
    // cabinet's spot CABINET_SPOT out from its middle and facing it (net.js `sendPose`). Here the body stands
    // CABINET_STEP nearer on the cabinet's platform (`arcadeModels.PLATFORM`), its legs straight under its hips and
    // its body leant forward from them as far as it must for both hands to reach the control panel
    // (`arcadeModels.PANEL`). The left fist holds the lever under its knob and works it round
    // (the lever the scene registered for that seat, `joystick`, tilting with it): a new direction every JOY_BEAT s
    // from JOY_MOVES, eased into. The right smashes the three buttons in a pattern
    // of its own (`CABINET_TAPS`, a hit every CABINET_BEAT s): it rises off one, moves over to the next and slams down
    // on it. Each arm is swivelled from the shoulder so its fist, at its usual turn and with the wrist straight, faces its back out to the body's side. Its eyes are on the screen and the club out of the hand. Each arm is moved so its deltoid stays on the
    // shoulder as it reaches (as crew.js `keepDeltoid` keeps a cut's), a move this takes off again on the next frame,
    // and the lean and the lever as they leave; the rest is laid over the frame's pose, which the next frame's pose
    // replaces. Allocates nothing once a body has played.
    const CABINET_SPOT = 1.25, CABINET_STEP = 0.15, CABINET_BEAT = 0.24, CABINET_TAPS = [0, 1, 2, 1, 0, 0, 2, 1, 2, 0, 1, 1];
    const CABINET_LEAN = 0.55, CABINET_REACH = 0.9, SMASH_LIFT = 0.1, SMASH_HIT = 0.03;
    const JOY_BEAT = 0.34, JOY_TILT = 0.3, JOY_GRIP = 0.11;
    const JOY_MOVES = [0, 1, 0, 0, 1, -1, -1, 0, 1, 1, -1, 1, 0, -1, 1, 0, -1, -1, 0, 1];
    const seatOf = (id) => {
      if (!net.cabinetSeats) return null;
      for (const seat of net.cabinetSeats.values()) if (seat.player === id) return seat;
      return null;
    };
    // A point on the panel, in the deck's frame (`dy` over it), in the frame the arms hang in (the root's) for a body
    // leant `lean` forward from its hips: the root faces the cabinet, which turns its x and z round.
    const PANEL_AT = new Float64Array(3), DELTOID_AT = new Float64Array(3), DELTOID_REST = new Float64Array(3), REST = quat.create();
    const panelPoint = (entry, lean, dx, dy, dz) => {
      const P = BL.arcadeModels.PANEL, c = Math.cos(P.lean), sn = Math.sin(P.lean), cl = Math.cos(lean), sl = Math.sin(lean);
      const y = P.y - BL.arcadeModels.PLATFORM.h - entry.baseY + dy * c - dz * sn;
      const z = CABINET_SPOT - CABINET_STEP - P.z - (dy * sn + dz * c);
      PANEL_AT[0] = -dx; PANEL_AT[1] = cl * y + sl * z; PANEL_AT[2] = -sl * y + cl * z;
      return PANEL_AT;
    };
    // How far a point in the arm's frame is from its shoulder, as a share of the arm's whole reach.
    const reachShare = (cave, arm, at) => Math.hypot(at[0] - arm.position.x, at[1] - arm.position.y, at[2] - arm.position.z)
      / ((Math.hypot(cave.elbow.y, cave.elbow.z) + cave.elbow.length) * cave.armScale);
    // Turns the whole arm from the shoulder about its own line to the hand by `turn` (as crew.js `swivelArm` does), so
    // the hand stays where it is and turns with the forearm, the wrist straight.
    const SWIVEL_AXIS = new Float64Array(3), SWIVEL = quat.create();
    const swivel = (cave, arm, forearm, q, turn) => {
      const e = cave.elbow, k = cave.armScale, flex = -forearm.rotation.x;
      quat.rotateVec(SWIVEL_AXIS, q, 0, (e.y - e.length * Math.cos(flex)) * k, (e.z + e.length * Math.sin(flex)) * k);
      const l = Math.hypot(SWIVEL_AXIS[0], SWIVEL_AXIS[1], SWIVEL_AXIS[2]);
      if (l < 1e-6) return;
      quat.fromAxisAngle(SWIVEL, -SWIVEL_AXIS[0] / l, -SWIVEL_AXIS[1] / l, -SWIVEL_AXIS[2] / l, turn);
      quat.multiply(q, SWIVEL, q);
      arm.quaternion = q;
    };
    // Reaches `arm` for (tx, ty, tz) and swivels it until the fist, at its usual turn on the forearm, faces its back out
    // to the body's side `side`; then moves it so its deltoid lies where it does on the arm at rest, keeping the move in
    // `off` to be taken off again, and reaches and swivels once more from where it now hangs.
    const reachKept = (cave, arm, forearm, fingers, q, off, armZ, pole, side, tx, ty, tz) => {
      const d = cave.elbow.deltoid * cave.armScale, usual = 2 * Math.atan2(fingers.quaternion[1], fingers.quaternion[3]);
      for (let pass = 0; pass < 3; pass++) {
        BL.crew.reachArm(cave, arm, forearm, q, tx, ty, tz, pole, -0.5, -0.2);
        const turn = backOut(arm, forearm, side) - usual;
        swivel(cave, arm, forearm, q, Math.atan2(Math.sin(turn), Math.cos(turn)));
        if (pass === 2) break;
        quat.fromEuler(REST, -0.2, 0, armZ);
        quat.rotateVec(DELTOID_REST, REST, 0, -d, 0);
        quat.rotateVec(DELTOID_AT, q, 0, -d, 0);
        const dx = DELTOID_REST[0] - DELTOID_AT[0], dy = DELTOID_REST[1] - DELTOID_AT[1], dz = DELTOID_REST[2] - DELTOID_AT[2];
        arm.position.x += dx - off[0]; arm.position.y += dy - off[1]; arm.position.z += dz - off[2];
        off[0] = dx; off[1] = dy; off[2] = dz;
      }
    };
    const unshift = (arm, off) => {
      arm.position.x -= off[0]; arm.position.y -= off[1]; arm.position.z -= off[2];
      off[0] = off[1] = off[2] = 0;
    };
    // Takes the deltoid moves, the lean and the lever's tilt off again: before each frame's reach, and once as they leave.
    const unplayCabinet = (entry) => {
      const play = entry.cabinet, parts = entry.cave.parts;
      if (!play || !play.on) return;
      unshift(parts.armL, play.offL); unshift(parts.armR, play.offR);
      entry.cave.root.rotation.x = 0;
      if (play.stick) { play.stick.rotation.x = play.stick.rotation.z = 0; play.stick = null; }
      play.on = false;
    };
    // The turn of a fist about its forearm (crew.js `poseFingers`) that would face its back, which lies along the hand's
    // -z (an arm hanging at the side, at its usual turn, has it facing out), out to the body's side `side` (+1 its left,
    // -1 its right), whatever way the arm reaches; the arm is swivelled by what that differs from its usual turn.
    const BACK_INVERSE = quat.create(), BACK_AT = new Float64Array(3);
    const backOut = (arm, forearm, side) => {
      const q = arm.quaternion, flex = forearm.rotation.x, c = Math.cos(flex), sn = Math.sin(flex);
      BACK_INVERSE[0] = -q[0]; BACK_INVERSE[1] = -q[1]; BACK_INVERSE[2] = -q[2]; BACK_INVERSE[3] = q[3];
      quat.rotateVec(BACK_AT, BACK_INVERSE, side, 0, 0);
      return Math.atan2(-BACK_AT[0], -(-BACK_AT[1] * sn + BACK_AT[2] * c));
    };
    const smooth = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    const playCabinet = (entry, seat, dt) => {
      const cave = entry.cave, parts = cave.parts, P = BL.arcadeModels.PANEL, root = cave.root;
      if (!cave.modelled) return;
      const play = entry.cabinet || (entry.cabinet = { t: Math.random() * 8, on: false, stick: null, tx: 0, tz: 0,
        armL: quat.create(), armR: quat.create(), offL: new Float64Array(3), offR: new Float64Array(3) });
      unplayCabinet(entry);
      play.on = true;
      play.t += dt;
      const t = play.t;
      // The lever: toward this beat's direction (x tips it toward the screen, z to the side), eased.
      const j = Math.floor(t / JOY_BEAT) * 2 % JOY_MOVES.length, ease = 1 - Math.exp(-16 * dt);
      play.tx += (JOY_MOVES[j] * JOY_TILT - play.tx) * ease; play.tz += (JOY_MOVES[j + 1] * JOY_TILT - play.tz) * ease;
      play.stick = sticks.get(seat.id) || null;
      if (play.stick) { play.stick.rotation.x = play.tx; play.stick.rotation.z = play.tz; }
      const ux = -Math.sin(play.tz), uy = Math.cos(play.tz) * Math.cos(play.tx), uz = Math.cos(play.tz) * Math.sin(play.tx);
      const kx = P.pivot[0] + ux * JOY_GRIP, ky = P.pivot[1] + uy * JOY_GRIP, kz = P.pivot[2] + uz * JOY_GRIP;
      // The buttons: this beat's hit, then up off it, over to the next and down on that.
      const n = Math.floor(t / CABINET_BEAT), f = t / CABINET_BEAT - n, L = CABINET_TAPS.length;
      const a = CABINET_TAPS[n % L] * 2, b = CABINET_TAPS[(n + 1) % L] * 2, s = smooth((f - 0.1) / 0.5);
      const bx = P.buttons[a] + (P.buttons[b] - P.buttons[a]) * s, bz = P.buttons[a + 1] + (P.buttons[b + 1] - P.buttons[a + 1]) * s;
      const lift = f < 0.6 ? 1 - (1 - f / 0.6) * (1 - f / 0.6) : 1 - ((f - 0.6) / 0.4) * ((f - 0.6) / 0.4);
      const by = P.top + SMASH_HIT + SMASH_LIFT * lift;
      // The least lean that brings both hands within reach.
      let lean = 0;
      for (; lean < CABINET_LEAN; lean += 0.05) {
        if (reachShare(cave, parts.armL, panelPoint(entry, lean, kx, ky, kz)) > CABINET_REACH) continue;
        if (reachShare(cave, parts.armR, panelPoint(entry, lean, bx, by + SMASH_LIFT, bz)) <= CABINET_REACH) break;
      }
      root.position.x += Math.sin(root.rotation.y) * CABINET_STEP;
      root.position.y += BL.arcadeModels.PLATFORM.h;
      root.position.z += Math.cos(root.rotation.y) * CABINET_STEP;
      root.rotation.x = lean;
      parts.legL.rotation.x -= lean; parts.legR.rotation.x -= lean;
      let at = panelPoint(entry, lean, kx, ky, kz);
      reachKept(cave, parts.armL, parts.forearmL, parts.fingersL, play.armL, play.offL, cave.armLZ, 1, 1, at[0], at[1], at[2]);
      at = panelPoint(entry, lean, bx, by, bz);
      reachKept(cave, parts.armR, parts.forearmR, parts.fingersR, play.armR, play.offR, cave.armRZ, -1, -1, at[0], at[1], at[2]);
      parts.head.rotation.x = -lean + 0.1;
      if (parts.club && parts.club.parent === parts.armR) parts.club.visible = false;
    };

    // Another player's banana flies as the crew's replayed shots do, with no hits; their strike swings the arm.
    const shotHeard = (id, a) => {
      const entry = bodies.get(id);
      if (entry && !entry.gorilla) entry.shotAt = net.serverNow();
      if (entry && !entry.gorilla && entry.cave.root.visible && crew && crew.showShot) crew.showShot(null, a[0], a[1], a[2], a[3], a[4], a[5]);
    };
    const swingHeard = (id) => {
      const entry = bodies.get(id);
      if (entry && !entry.gorilla) entry.swing = SWING_TIME;
    };

    const drawEffects = (dt) => {
      const preference = CALM.matches ? 0 : BL.characterPower?.detail ?? 2;
      if (emitting > 3) BL.math.sortByKey(order, 0, emitting, keys, 1, 0, scratch);
      let shown = 0;
      for (let rank = 0; rank < emitting; rank++) {
        const id = order[rank], entry = emitters[id], cave = entry.cave, parts = cave.parts;
        emitters[id] = null;
        const fade = clearance(cave, fx?.camera);
        const level = !fade ? 0 : Math.min(preference, shown < 3 ? 2 : shown < 11 ? 1 : 0);
        if (fade) shown++;
        // The spin itself remains visible. Only its trailing copies compete with other effects.
        if (cave.twirlActive && level < 2) for (let i = level; i < parts.chukTrail.length; i++) parts.chukTrail[i].visible = false;
        if (entry.jetFlame?.visible && fx && level && (entry.puff -= dt) <= 0) {
          entry.puff = BL.crew.JET_PUFF * (level === 2 ? 1 : 4);
          BL.crew.jetSparks(fx, cave, cave.presentationJet.power || 1);
        }
        if (cave.traits.gasMask || cave.maskBreath) BL.bitcoinSmoke.breathe(cave, root, fx, jetClock, true, level, fade);
        if (parts.torch || parts.sigil || parts.gills || cave.traits.pixieDust)
          BL.characterAura.update(cave, fx, dt, jetClock, true, cave.presentationJet?.power > 0, level);
        if (cave.traits.power || cave.power)
          BL.characterPower.update(cave, !!cave.powered, dt, crew ? crew.headCeiling(cave) : Infinity, level, fade);
      }
      emitting = 0;
    };
    const update = (dt) => {
      jetClock += dt;
      activePool = pool;
      if (selfReactT > 0) selfReactT = Math.max(0, selfReactT - dt);
      if (fx && !unheard) unheard = net.subscribeChat(heard);
      if (!unreacted && net.subscribeReactions) unreacted = net.subscribeReactions(reacted);
      if (!unshot && net.subscribeShots) { unshot = net.subscribeShots(shotHeard); unswung = net.subscribeSwings(swingHeard); }
      if (cloudSeat && !unaudience && net.subscribeAudience) unaudience = net.subscribeAudience(cloudReacted);
      // A packed casino chooses bodies before admitting anyone. Free old
      // slots first so the nearest arrivals can be shown on this same frame.
      let selected = shortlist && net.remotes.size > MAX ? shortlist(net.remotes, bodies, visible) : null;
      // Retain the venue's own near selection, including camera and floor
      // preferences. The same visibility predicate applies to both tiers.
      if (net.remotes.size > MAX) {
        crowd ||= BL.remoteCrowd.create(root, MAX, hideLocal, restoreLocal, worldY, overflowVisible, localOffset);
        const self = net.state.self;
        const eye = player?.()?.root.position || crew?.player?.root.position || (Number.isFinite(self?.x) ? self : origin);
        selected ||= crowd.select(net.remotes, bodies, visible, eye, cloudSeat ? net.state.clouds.length : 0,
          net.state.interactions?.encounters, BL.duel?.active?.duel);
      }
      for (const entry of bodies.values()) {
        if (entry.cloud) {
          const c = cloudOf(entry.id);
          if (!c || !cloudSeat || canonical(c.character) !== entry.body) { drop(entry); if (cloudsShown) cloudsShown(); }
          continue;
        }
        const rec = net.remotes.get(entry.id);
        if (!rec || rec.body !== entry.body || selected && !selected.includes(rec)) drop(entry);
      }
      const eye = (player ? player() : crew?.player)?.root?.position;
      const k = 1 - Math.exp(-EASE * dt);
      let n = 0;
      for (const rec of selected || net.remotes.values()) {
        if (!rec.body) continue;
        let entry = bodies.get(rec.id);
        if (!entry) {
          if (bodies.size >= MAX) continue;
          crowd?.promote(rec.id);
          entry = build(rec);
        }
        if (entry.broadcast) entry.broadcast.restore();
        if (!entry.gorilla && BL.characterLive?.outdated(entry.cave)) renew(entry);
        if (!entry.gorilla) {
          const cave = entry.cave;
          BL.equipment?.applyRemote(cave, rec.id, entry.ghosted);
          const v = rec.visual, gait = v && rec.visualBody ? v[17] : 0;
          const seated = gait === 1002 || gait === 1003 || gait >= 1100 && gait <= 1199;
          cave.remoteSeated = seated;
          if (BL.crew.stretches(cave)) {
            const long = !!(rec.signature & 1);
            const before = cave.baseY;
            // A beanbag sleeper keeps the leg length it sat down with.
            const bag = rec.rest && rec.rest[0] > 0 && cave.bedroll?.interior?.sleepSeat;
            BL.appleLegs.remote(cave, long && (!rec.rest || !!bag), seated || !!rec.rest, dt);
            // The wire position is hip minus baseY. Keep the chair fixed while that offset changes.
            if (seated && entry.legSeated) entry.y += before - cave.baseY;
            entry.legSeated = seated;
            cave.parts.legR.seatHeight = long && seated ? v[22] * .015 : undefined;
          }
        }
        // A copy this page drove when the body arrived (another tab's takeover) becomes its ghost once let go.
        if (ghost && crew && !entry.gorilla && !entry.ghosted) {
          const cave = crew.cavemen.get(entry.name);
          if (cave && cave !== crew.player && !cave.localBody) { entry.ghosted = cave; ghost(cave, true); }
        }
        const restPhase = rec.rest ? rec.rest[1] : 0;
        if (!entry.gorilla && entry.restPhase === 2 && restPhase !== 2) {
          // Settled rest is reported at a canonical seat, but rendered at the body's cloth offset.
          // Start exit/interruption from that visible body, rather than jumping back to the seat.
          entry.x = entry.cave.root.position.x; entry.y = entry.cave.root.position.y - entry.baseY; entry.z = entry.cave.root.position.z;
        }
        entry.restPhase = restPhase;
        const o = BL.zoneMap.offsetOf(rec.poseZone || rec.zone), shift = localOffset && localOffset(rec);
        const rx = rec.x + o.x - (shift ? shift.x : 0), rz = rec.z + o.z - (shift ? shift.z : 0);
        const y = rec.y - (shift ? shift.y : 0), ry = worldY ? worldY(rx, y, rz) : y;
        const far = entry.generation !== rec.outsideGeneration || Math.hypot(rx - entry.x, ry - entry.y, rz - entry.z) > SNAP;
        entry.generation = rec.outsideGeneration;
        const t = far ? 1 : k;
        entry.dx = (rx - entry.x) * t;
        entry.dz = (rz - entry.z) * t;
        entry.x += entry.dx;
        entry.cave.hopV = far || !(dt > 0) ? 0 : (ry - entry.y) * t / dt;
        entry.y += (ry - entry.y) * t;
        entry.z += entry.dz;
        entry.yaw += Math.atan2(Math.sin(rec.yaw - entry.yaw), Math.cos(rec.yaw - entry.yaw)) * t;
        if (far) entry.dx = entry.dz = 0;
        if (entry.reactT > 0) entry.reactT = Math.max(0, entry.reactT - dt);
        entry.cave.root.visible = visible(rec) && !(!entry.gorilla && crew && crew.player && crew.player.traits.name === entry.name);
        if (entry.gorilla) poseGorilla(entry, rec, dt);
        else {
          BL.characterLoads?.view(entry.name, entry.cave.root.visible, entry.cave.root.position, eye);
          pose(entry, rec, dt);
          showJet(entry, rec, dt);
          showWeapon(entry, rec, dt);
          skate(entry, rec, dt);
          signature(entry, rec);
          if (unarmed) {
            const { club, gun } = entry.cave.parts;
            if (club && !club.geometry.keptInHand) club.visible = false;
            if (gun) gun.visible = false;
          }
          if (posed) posed(entry.cave, entry.cave.root.position.y - entry.baseY, rec, dt);
          const seat = seatOf(rec.id);
          if (seat) playCabinet(entry, seat, dt);
          else unplayCabinet(entry);
          const cave = entry.cave, parts = cave.parts, power = cave.power;
          const mask = cave.traits.gasMask && !fx?.smokeFree && (!parts.nativeHeadgear?.length || parts.nativeHeadgear[0].visible);
          const active = mask || parts.sigil || parts.torch || cave.twirlActive || cave.traits.pixieDust || entry.jetFlame?.visible ||
            (power && (power.t < BL.characterPower.END || !power.blocked && !power.cooldown && power.on !== !!cave.powered));
          if (active && cave.root.visible) {
            const at = eye || (Number.isFinite(net.state?.self?.x) ? net.state.self : fx?.camera?.position || origin);
            keys[emitting] = (entry.x - at.x) ** 2 + (entry.y - at.y) ** 2 + (entry.z - at.z) ** 2;
            order[emitting] = emitting;
            emitters[emitting++] = entry;
          } else {
            if (cave.maskBreath) cave.maskBreath.hide();
            if (parts.gills) BL.characterAura.update(cave, fx, dt, jetClock, false, false, 0);
            if (cave.traits.power || power)
              BL.characterPower.update(cave, !!cave.powered, dt, crew ? crew.headCeiling(cave) : Infinity, 0, clearance(cave, fx?.camera));
          }
          if (entry.cave.pet) {
            const p = entry.cave.root.position, riding = entry.cave.riding;
            riding.x = p.x; riding.y = p.y; riding.z = p.z;
            const pet = entry.cave.pet;
            if (pet.remote && !rec.pet) {
              pet.node.rotation.x = pet.restPitch;
              const spaceAt = BL.mainRoom?.spaceAt;
              if (spaceAt && spaceAt(pet.node.position) !== spaceAt(p)) pet.warm = false;
            }
            pet.remote = rec.pet;
            // Reported from its area's own middle, as its Ooga is.
            if (rec.pet && (o.x || o.z)) {
              const at = pet.remote = entry.petAt || (entry.petAt = new Float64Array(5));
              at.set(rec.pet); at[0] += o.x; at[2] += o.z;
            }
            if (rec.pet || pet.remoteRide || pet.remoteFlight) BL.petControl.remoteRider(entry.cave, rec.visualBody && rec.visual, t);
            pets.update(entry.cave, dt, !!entry.cave.hammockRest && (!rec.rest || rec.rest[1] === 2));
          } else entry.cave.root.poseOffset = null;
          if (entry.cave.jet || entry.cave.root.poseOffset === entry.cave.flightOffset) crew?.fitFlight?.(entry.cave);
        }
        if (rec.camera || entry.broadcast) {
          const rig = entry.broadcast ||= BL.broadcastGear.observer(root);
          rig.update(entry.cave,rec,dt,entry.gorilla);
        }
        // The top's move carries a player standing on it; a snap carries nobody.
        const height = entry.gorilla ? entry.cave.bodyHeight : entry.height, top = entry.y + height;
        entry.dTop = far || Number.isNaN(entry.top) ? 0 : top - entry.top;
        entry.top = top;
        if (!entry.cave.root.visible) continue;
        const actor = actorPool[n++];
        actor.id = entry.id;
        actor.x = entry.x; actor.y = entry.y; actor.z = entry.z;
        actor.dx = entry.dx; actor.dy = entry.dTop; actor.dz = entry.dz;
        actor.radius = entry.gorilla ? entry.cave.bodyRadius : BODY_RADIUS;
        actor.height = height;
      }
      drawEffects(dt);
      actorList.length = 0;
      for (let i = 0; i < n; i++) actorList.push(actorPool[i]);
      if (cloudSeat) seatClouds(dt);
      if (crowd) crowd.draw(net.remotes, bodies, visible, crew?.player?.traits.name, k);
    };
    // The cloud speakers, seated where the scene says this frame, or hidden where it can't (its clouds are put away).
    // `cloudsShown()` hears whenever a cloud body comes into view or goes out of it (a crosshair aimed at it can work).
    const seatClouds = (dt) => {
      const list = net.state.clouds;
      let changed = false;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        let entry = bodies.get(c.id);
        if (!entry) {
          if (bodies.size >= MAX) continue;
          entry = build({ id: c.id, body: canonical(c.character), bodyKind: "ooga", x: 0, y: 0, z: 0, yaw: 0 });
          entry.cloud = true;
          // A cloud speaker sits empty-handed: no primary weapon (club, axe, stick, nunchaku), as the gun already is.
          const parts = entry.cave.parts;
          for (const key of ["club", "chuk"]) if (parts[key]) parts[key].visible = false;
          changed = true;
        }
        if (entry.reactT > 0) entry.reactT = Math.max(0, entry.reactT - dt);
        const seated = cloudSeat(c, CLOUD_AT) && !(crew && crew.player && crew.player.traits.name === entry.name);
        if (entry.cave.root.visible !== seated) changed = true;
        entry.cave.root.visible = seated;
        if (seated) poseCloud(entry);
      }
      if (changed && cloudsShown) cloudsShown();
    };
    // Sitting on the cloud as an idle Ooga sits by a fire (crew.js `poseGroundSit`): legs out before it, arms hanging
    // with the fists resting on the cloud, the head straight, the root a little over the seat's surface (`sitPlayer`),
    // facing where the scene turned the seat.
    const poseCloud = (entry) => {
      const cave = entry.cave, parts = cave.parts, p = cave.root.position;
      BL.crew.poseGroundSit(cave);
      parts.head.quaternion = null;
      parts.head.rotation.x = parts.head.rotation.y = 0;
      cave.shownLean = 0;
      p.x = entry.x = CLOUD_AT.x; entry.y = CLOUD_AT.y; p.z = entry.z = CLOUD_AT.z;
      p.y = CLOUD_AT.y + cave.traits.height * 0.08;
      cave.root.rotation.y = entry.yaw = CLOUD_AT.yaw;
    };
    // A reaction an Ooga Chat speaker sent, over their cloud body.
    const cloudReacted = (msg) => {
      if (msg.kind !== "react" || typeof msg.id !== "string") return;
      const entry = bodies.get(msg.id), c = entry && entry.cloud ? cloudOf(msg.id) : null;
      if (c && c.zone === msg.zone && BL.reactionPolicy.valid(msg.e)) { entry.react = msg.e; entry.reactT = REACT_TIME; }
    };

    const actors = () => actorList;

    // The nearest shown live body along the ray within `maxDistance` (`out` as a weapon-target hit, its owner's `kind`
    // "player", `id` and `cave`), or false. With `clear(x, y, z, toX, toY, toZ)` a body is found only when the line to
    // just short of its surface is clear.
    // A miss leaves nothing behind in `out`: no node or body to outlive the pool.
    const missed = (out) => {
      out.node = out.owner = null; out.type = "none"; out.distance = Infinity;
      return false;
    };
    const pick = (out, ox, oy, oz, dx, dy, dz, maxDistance, clear = null) => {
      syncPicks();
      if (!pickCount || !picker.ray(out, ox, oy, oz, dx, dy, dz, maxDistance, null, null, true)) return missed(out);
      if (out.node.pickSource) out.node = out.node.pickSource;
      if (clear) {
        const near = Math.max(0, out.distance - PICK_MARGIN) / Math.hypot(dx, dy, dz);
        if (!clear(ox, oy, oz, ox + dx * near, oy + dy * near, oz + dz * near)) return missed(out);
      }
      return true;
    };

    // Combat uses a closed, upright cylinder at the feet. Keep mesh picking
    // for clicks. Intersect the unit ray's horizontal and vertical intervals,
    // including vertical shots, grazes and shots starting inside a body.
    const target = (out, ox, oy, oz, dx, dy, dz, maxDistance, clear) => {
      const { height, radius } = BL.crew.PLAY_BODY, a = dx * dx + dz * dz;
      let best = maxDistance, owner = null;
      for (const entry of bodies.values()) {
        const cave = entry.cave, node = cave.root;
        if (entry.cloud || !node.visible || node.parent !== root) continue;
        const p = node.position, x = ox - p.x, z = oz - p.z, y = oy - (p.y - (cave.baseY || 0));
        const c = x * x + z * z - radius * radius;
        let lo = 0, hi = best;
        if (a > 0) {
          const b = x * dx + z * dz, d = b * b - a * c;
          if (d < 0) continue;
          const r = Math.sqrt(d);
          lo = Math.max(lo, (-b - r) / a); hi = Math.min(hi, (-b + r) / a);
        } else if (c > 0) continue;
        if (dy) {
          const bottom = -y / dy, top = (height - y) / dy;
          lo = Math.max(lo, Math.min(bottom, top)); hi = Math.min(hi, Math.max(bottom, top));
        } else if (y < 0 || y > height) continue;
        if (lo > hi || owner && lo === best) continue;
        best = lo; owner = entry.pickOwner;
      }
      const near = Math.max(0, best - PICK_MARGIN);
      if (!owner || clear && !clear(ox, oy, oz, ox + dx * near, oy + dy * near, oz + dz * near)) return missed(out);
      out.owner = owner; out.node = owner.cave.root; out.distance = best;
      out.x = ox + dx * best; out.y = oy + dy * best; out.z = oz + dz * best;
      return true;
    };

    // The head's top on screen and its middle across, from the corners of every visible mesh under the head as the
    // last frame drew them, through the scene's `project` (which may refuse a hidden point); false when none projects.
    let headMinX = Infinity, headMaxX = -Infinity, headTop = Infinity;
    // The plates laid out this frame (left, top, right, bottom each), so a plate that would overlap one already drawn
    // stands over it instead (seated speakers side by side on a bench), at most PLATES of them.
    const PLATES = 64, placed = new Float64Array(PLATES * 4);
    let placedN = 0;
    const projectHead = (node, project) => {
      if (!node.visible) return;
      if (node.geometry) {
        const b = boundsOf(node.geometry), m = node.world;
        for (let i = 0; i < 8; i++) {
          const x = i & 1 ? b.max[0] : b.min[0], y = i & 2 ? b.max[1] : b.min[1], z = i & 4 ? b.max[2] : b.min[2];
          const pos = project(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
          if (!pos) continue;
          headMinX = Math.min(headMinX, pos.x); headMaxX = Math.max(headMaxX, pos.x); headTop = Math.min(headTop, pos.y);
        }
      }
      for (const child of node.children) projectHead(child, project);
    };
    // A shown head's nameplate stands where an NPC's name does (character-visibility.js's anchor): over the top of its
    // own vertices, every one of every visible mesh, centred between the outermost, projected as drawn.
    const anchorHead = (node, project) => {
      if (!node.visible || node.cameraHidden) return;
      const v = node.geometry && node.geometry.verts;
      if (v) {
        const m = node.world;
        for (let i = 0; i + 2 < v.length; i += 3) {
          const x = v[i], y = v[i + 1], z = v[i + 2];
          const pos = project(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
          if (!pos) continue;
          headMinX = Math.min(headMinX, pos.x); headMaxX = Math.max(headMaxX, pos.x); headTop = Math.min(headTop, pos.y);
        }
      }
      for (const child of node.children) anchorHead(child, project);
    };

    // Nameplates on the overlay, just over each head, in the order the room sent them: the online dot, the name and,
    // in voice, the speaker in one row, with the health bar under the name when the game shows it.
    // A reaction `emoji` `left` seconds before it goes, and the raised hand, over the point (x, y). The hand never moves;
    // a reaction starts on it, drawn after it so in front, and rises clear of it. Emoji stand centred with no letter
    // spacing, in a state of their own, so a nameplate's type around them is left as it was.
    // One emoji, or a custom reaction's picture once it has loaded, `size` pixels across, centred on (x, y).
    const glyph = (ctx, emoji, x, y, size) => {
      if (!BL.reactionPolicy.custom(emoji)) return ctx.fillText(emoji, x, y);
      const art = BL.reactionPolicy.image(emoji);
      if (art) ctx.drawImage(art, x - size / 2, y - size / 2, size, size);
    };
    const drawReaction = (ctx, x, y, emoji, left, hand) => {
      ctx.save();
      ctx.letterSpacing = "0px";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (hand) {
        ctx.font = HAND_FONT;
        glyph(ctx, hand, x, y - REACT_LIFT, 20);
      }
      if (left > 0) {
        const age = REACT_TIME - left, calm = CALM.matches, k = 1 - age / REACT_TIME;
        const pop = calm ? 1 : Math.min(1, age / REACT_POP), scale = calm ? 1 : 0.4 + 0.6 * (1 - (1 - pop) * (1 - pop)) + 0.12 * Math.sin(Math.PI * pop);
        // From a raised hand it starts on the hand and goes further; under Calm it stands clear of the hand from the start.
        const start = hand ? 0 : 4, reach = hand ? REACT_RISE + REACT_OVER : REACT_RISE;
        const rise = calm ? (hand ? reach : 0) : reach * (1 - k * k);
        ctx.globalAlpha = Math.min(1, left / REACT_FADE);
        ctx.font = EMOJI_FONT;
        ctx.translate(x, y - REACT_LIFT - start - rise);
        ctx.scale(scale, scale);
        glyph(ctx, emoji, 0, 0, 26);
      }
      ctx.restore();
    };
    const setPlateType = ctx => {
      measurePlate();
      ctx.font = nameFont;
      ctx.letterSpacing = NAME_SPACING;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
    };
    const drawNames = (ctx, project, showHealth = false) => {
      const ownHand = net.state && net.state.hand ? (net.state.handEmoji || BL.reactionPolicy.HANDS[net.state.handTone]) : "";
      // The visitor's own line stands over their raised hand, on whichever body they drive now.
      const own = player ? player() : crew && crew.player, speaker = ownHand && own || null;
      if (lifted !== speaker) {
        if (lifted) lifted.speechLift = 0;
        lifted = speaker;
        if (lifted) lifted.speechLift = HAND_ROOM;
      }
      if (!bodies.size && selfReactT <= 0 && !ownHand) return;
      if (selfReactT > 0 || ownHand) {
        const rig = own && (own.parts ? own : own.gorilla);
        headMinX = Infinity; headMaxX = -Infinity; headTop = Infinity;
        if (rig && rig.parts && rig.parts.head && rig.root.visible) projectHead(rig.visualHead || rig.parts.head, project);
        if (headTop !== Infinity) {
          const x = Math.round((headMinX + headMaxX) / 2), y = Math.round(headTop);
          drawReaction(ctx, x, y, selfReact, selfReactT, ownHand);
        }
      }
      const boxH = showHealth ? NAME_BOX_HEALTH : NAME_BOX, exact = fx && fx.projectRaw || project;
      let viewW, viewH;
      placedN = 0;
      for (const entry of bodies.values()) {
        // Until laid out again, a body has no plate to report.
        entry.plateLeft = NaN;
        const rec = entry.cloud ? cloudOf(entry.id) : net.remotes.get(entry.id);
        if (!rec || !entry.cave.root.visible) continue;
        if (!entry.cloud && BL.mainRoom?.labelsVisible && !BL.mainRoom.labelsVisible(entry)) {
          entry.cave.speechLift = 0;
          continue;
        }
        headMinX = Infinity; headMaxX = -Infinity; headTop = Infinity;
        projectHead(entry.cave.visualHead || entry.cave.parts.head, project);
        if (headTop === Infinity) continue;
        headMinX = Infinity; headMaxX = -Infinity; headTop = Infinity;
        anchorHead(entry.cave.visualHead || entry.cave.parts.head, exact);
        if (headTop === Infinity) continue;
        // A speaker seated on a cloud whose head is wholly out of the view has no plate: clamped to the edge, a bench's
        // names would float there in a stack over nobody. (A walking player's plate keeps to the edge, as an NPC's does.)
        if (viewW === undefined) { viewW = winW; viewH = winH; }
        if (entry.cloud && (headMaxX < 0 || headMinX > viewW || headTop > viewH)) continue;
        // Setting a canvas font can force style resolution. Wait until a plate will actually draw.
        if (!placedN) { ctx.save(); setPlateType(ctx); }
        // Over the box as over an NPC's name tooltip (hud.js speechSpace), and over a raised hand.
        entry.cave.speechLift = boxH + SPEECH_GAP + (rec.hand ? HAND_ROOM : 0);
        // Measured once a name: measureText allocates.
        if (entry.label !== rec.display) { entry.label = rec.display; entry.labelW = ctx.measureText(rec.display).width; }
        // The tooltip's box, rounded as its offset size and translate are, centred across the head and standing on it,
        // kept EDGE inside the view's sides and top as hud.js keeps it. A health bar wider than the dot and name widens it.
        const inner = Math.max(DOT_D + DOT_GAP + entry.labelW, showHealth ? BAR_W : 0), boxW = Math.round(NAME_PAD_X * 2 + inner);
        const mid = (headMinX + headMaxX) / 2;
        const left = Math.round(Math.max(EDGE, Math.min(viewW - boxW - EDGE, mid - boxW / 2)));
        let top = Math.round(Math.max(EDGE, headTop - NAME_BOTTOM - boxH));
        top = stack(placed, placedN, left, top, boxW, boxH, viewH);
        if (placedN < PLATES) { const o = placedN++ * 4; placed[o] = left; placed[o + 1] = top; placed[o + 2] = left + boxW; placed[o + 3] = top + boxH; }
        // Speech stands over the plate wherever it went.
        entry.cave.speechLift += Math.max(0, Math.round(headTop - NAME_BOTTOM - boxH) - top);
        const line = top + NAME_PAD_Y;
        const textX = left + NAME_PAD_X + DOT_D + DOT_GAP, lineMid = line + NAME_LINE / 2;
        entry.screenX = mid; entry.plateLeft = left; entry.plateTop = top; entry.plateW = boxW; entry.plateH = boxH;
        entry.plateTextX = textX; entry.plateBaseline = line + nameBaseline;
        // A reaction and the raised hand over the plate's box, centred on it (clamped with it at the view's edge).
        const hand = entry.cloud ? rec.hand : rec.hand ? rec.handEmoji || BL.reactionPolicy.HANDS[rec.handTone] : "";
        if (entry.reactT > 0 || hand) drawReaction(ctx, left + boxW / 2, top, entry.react, entry.reactT, hand);
        ctx.strokeStyle = NAME_STROKE;
        ctx.fillStyle = NAME_FILL;
        ctx.strokeText(rec.display, textX, line + nameBaseline);
        ctx.fillText(rec.display, textX, line + nameBaseline);
        ctx.beginPath();
        ctx.arc(left + NAME_PAD_X + DOT_D / 2, lineMid, DOT_D / 2, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.fillStyle = entry.cloud ? CLOUD_DOT : ONLINE;
        ctx.fill();
        if (showHealth) {
          // The tooltip's second row: centred under the name's row, after the row gap less the bar's top margin.
          const left = Math.round(textX - DOT_D - DOT_GAP + (inner - BAR_W) / 2), top = Math.round(line + NAME_LINE + BAR_ROW);
          entry.plateBarLeft = left; entry.plateBarTop = top;
          ctx.fillStyle = NAME_STROKE;
          ctx.fillRect(left - 1, top - 1, BAR_W + 2, BAR_H + 2);
          ctx.fillStyle = BAR_TRACK;
          ctx.fillRect(left, top, BAR_W, BAR_H);
          ctx.fillStyle = rec.ko ? BAR_KO : BAR_FILL;
          ctx.fillRect(left, top, Math.round(BAR_W * Math.max(0, Math.min(100, rec.hp)) / 100), BAR_H);
        }
        // A player in a hosted chat's voice (net.js `call`) has their island voice paused: no mark.
        if (!entry.cloud && rec.call) continue;
        // A cloud speaker is always in voice; the room says only whether their microphone is muted.
        if (!entry.cloud && !rec.voice) continue;
        const muted = entry.cloud ? rec.mic === "muted" : rec.muted;
        // Speaking as the page hears it, a cloud speaker's voice keyed by their account (the number in their `gh:` id): the
        // roster's microphone (native-icons.js `drawMic`), filled with their voice's level while they talk.
        const voiceId = entry.cloud ? cloudVoice(rec.id) : rec.id, talking = !muted && !!voiceId && BL.voice.speaking(voiceId);
        BL.nativeIcons.drawMic(ctx, Math.round(textX + entry.labelW + ICON_GAP), Math.round(lineMid - MIC / 2), MIC,
          muted ? ICON_MUTED : talking ? ICON_SPEAKING : ICON_IDLE, muted, talking ? BL.voice.level(voiceId) : 0, NAME_STROKE);
      }
      if (placedN) ctx.restore();
    };

    // A line of Ooga Chat as it is said (never the history a join brings), over its speaker if they are here.
    const heard = (lines, joined) => {
      if (joined) return;
      for (const line of lines) {
        const me = net.state.me;
        if (me && line.login === me.login) {
          const speaker = player ? player() : crew && crew.player;
          if (speaker) fx.say(speaker, line.text, CHAT_SAY);
          continue;
        }
        for (const entry of bodies.values()) {
          const rec = net.remotes.get(entry.id);
          if (rec && rec.login === line.login) { fx.say(entry.cave, line.text, CHAT_SAY); break; }
        }
      }
    };

    // A reaction from player `id`, or 0 for the visitor's own, over that body while it shows.
    const reacted = (id, emoji) => {
      if (id === 0) { selfReact = emoji; selfReactT = REACT_TIME; return; }
      const entry = bodies.get(id);
      if (entry) { entry.react = emoji; entry.reactT = REACT_TIME; }
    };

    const liveGeometry = (set) => {
      for (const entry of bodies.values()) {
        if (entry.gorilla) entry.cave.liveGeometry(set);
        else set.add(entry.cave.headOpen).add(entry.cave.headClosed);
      }
      if (crowd) crowd.liveGeometry(set);
    };

    const stats = () => ({ remotePlayers: actorList.length, reservedPlayers: bodies.size,
      ...crowd?.counts, visiblePlayers: actorList.length + (crowd?.counts.simplifiedPlayers || 0) });

    const dispose = () => {
      if (activePool === pool) activePool = null;
      if (unheard) unheard();
      if (unshot) { unshot(); unswung(); }
      if (unreacted) unreacted();
      if (unaudience) unaudience();
      unheard = unshot = unswung = unreacted = unaudience = null;
      selfReact = ""; selfReactT = 0;
      if (lifted) { lifted.speechLift = 0; lifted = null; }
      for (const entry of [...bodies.values()]) drop(entry);
      if (crowd) { crowd.dispose(); crowd = null; }
      actorList.length = 0;
    };

    // The override an Ooga hidden for its remote driver goes back to when they let go, for a scene that changed it
    // meanwhile; false when nobody remote holds it.
    const setUnderlying = (cave, override) => {
      for (const entry of bodies.values()) if (entry.hidden === cave) { entry.hiddenOverride = override; return true; }
      return false;
    };

    // Where a body's nameplate was last laid out, in CSS pixels, and its type: for a check, never a frame.
    const nameplate = (id) => {
      const entry = bodies.get(id);
      return entry && Number.isFinite(entry.plateLeft) ? { left: entry.plateLeft, top: entry.plateTop, width: entry.plateW, height: entry.plateH,
        textX: entry.plateTextX, baseline: entry.plateBaseline, barLeft: entry.plateBarLeft, barTop: entry.plateBarTop, barWidth: BAR_W,
        headX: entry.screenX, textWidth: entry.labelW, font: nameFont, spacing: NAME_SPACING } : null;
    };
    // The top middle of a body's nameplate as last laid out, written into `out` (x, y in CSS pixels): for a mark drawn
    // over it each frame (a duel's health bar). False while it has none.
    const plateTop = (id, out) => {
      const entry = bodies.get(id);
      if (!entry || !Number.isFinite(entry.plateLeft)) return false;
      out.x = entry.plateLeft + entry.plateW / 2; out.y = entry.plateTop;
      return true;
    };
    // Each cloud speaker shown now, as `fn(x, y, z, id)` at the seat's surface under them.
    const cloudSpots = (fn) => {
      for (const entry of bodies.values()) if (entry.cloud && entry.cave.root.visible) fn(entry.x, entry.y, entry.z, entry.id);
    };
    // Where cloud speaker `id` sits now (`out` at the seat's surface), or false while they are not shown.
    const cloudSpot = (id, out) => {
      const entry = bodies.get(id);
      if (!entry || !entry.cloud || !entry.cave.root.visible) return false;
      out.x = entry.x; out.y = entry.y; out.z = entry.z;
      return true;
    };
    const pool = { update, actors, pick, target, drawNames, measurePlate, liveGeometry, stats, setUnderlying, nameplate, plateTop, cloudSpots, cloudSpot, dispose, body: id => bodies.get(id)?.cave || null };
    return pool;
  };

  const nameplate = (id) => activePool ? activePool.nameplate(id) : null;
  const body = (id) => activePool ? activePool.body(id) : null;
  BL.remotePlayers = { create, nameplate, body, joystick, onIsland, sameZone, stack, MAX, BODY_HEIGHT };
})();
