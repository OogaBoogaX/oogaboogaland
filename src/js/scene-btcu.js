// ₿TCU Phase 2 (#1251). Outdoor walkthrough, with the return to ₿IFRÖST through South Gate.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, { clamp } = BL.math;
  const NO_ACTORS = [];
  const { bounds, destinations, isPath } = BL.btcuLayout;
  const names = Object.keys(destinations), labels = Object.fromEntries(names.map(k => [k, destinations[k][0]]));
  const points = names.map(name => ({ name, x: destinations[name][1], z: destinations[name][2] }));
  const light = {
    clear: [], horizon: [], zenith: [], sky: [], ground: [], sun: [], direct: [],
    light: {}, sunDirection: {}, moon: {}, starMatrix: new Float32Array(9),
    shadowCenter: { x: 0, y: 14, z: 278 }, shadowExtent: 86, fogNear: 450, fogFar: 1350, clouds: 0.38
  };
  light.fog = light.horizon;
  let prepared, land, root, camera, input, hud, crew, avatar, pilot, fx, remotes, footsteps, unsubscribe, world, game, go;
  let leaving = false, inside = false, canvasOnly = false;
  function* buildSteps() {
    prepared = yield* BL.btcuModels.buildSteps();
  }
  const exit = () => {
    if (leaving) return;
    world.pilot = pilot.player?.traits.name || null;
    leaving = go("bifrost");
  };
  const mayPossess = cave => BL.net.mayDrive(cave.traits.name);
  const accountChanged = () => {
    const c = pilot.player;
    if (!c) return;
    const denied = mayPossess(c) || (BL.net.state.released?.name === c.traits.name && "That Ooga is no longer yours to drive");
    BL.net.state.released = null;
    if (denied) {
      pilot.release(true);
      hud.toast(denied);
      exit();
    }
  };
  const clampTarget = p => {
    p.x = clamp(p.x, bounds.minX, bounds.maxX);
    p.z = clamp(p.z, bounds.minZ, bounds.maxZ);
    p.y = Math.max(p.y, land.groundAt(p.x, p.z) + 0.4);
  };
  const clampCamera = p => {
    const ground = land.groundAt(p.x, p.z);
    p.y = Math.max(p.y, ground + 0.45);
    // The passage is open at walking height. Keep a raised follow camera below the arch and pendant.
    if (Math.abs(p.z - destinations.gate[2]) < 3.5 && Math.abs(p.x) < 6 && p.y < ground + 14.2) {
      p.y = Math.min(p.y, ground + Math.min(8.25, 11.4 - 0.92 * Math.abs(p.x)));
    }
    const b = land.solid(p.x, p.z, 0.25, p.y);
    if (b) {
      const dx = p.x - b.x, dz = p.z - b.z;
      if (b.round) {
        const dist = Math.hypot(dx, dz);
        p.x = b.x + (dist ? dx / dist : 1) * (b.hw + 0.3);
        p.z = b.z + (dist ? dz / dist : 0) * (b.hw + 0.3);
      } else if (b.hw - Math.abs(dx) < b.hd - Math.abs(dz)) p.x = b.x + Math.sign(dx || 1) * (b.hw + 0.3);
      else p.z = b.z + Math.sign(dz || 1) * (b.hd + 0.3);
    }
  };
  const preset = name => {
    if (leaving || !Object.hasOwn(destinations, name)) return false;
    if (name === "fountain") land.presets.fountain.dist = innerWidth < innerHeight * 0.8 ? 33 : destinations.fountain[3];
    pilot.goPreset(name);
    hud.setDetachedView(name, true);
    return true;
  };
  const action = (name, value) => {
    if (name === "leave") exit();
    else if (name === "mode-preset") return preset(value);
    else if (name === "reset-view") pilot.resetCamera();
    else if (name === "act") pilot.action();
    else if (name.startsWith("mode-")) pilot.modeAction(name);
  };
  const onKey = e => {
    if (BL.controls.matches(e, "escape")) return pilot.escape();
    if (leaving || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return false;
    if (BL.controls.matches(e, "resetView")) return pilot.resetCamera();
    if (BL.controls.matches(e, "view")) return pilot.modeAction("mode-toggle");
    return BL.crew.signatureKeyDown(e, crew);
  };
  const tips = {
    quadBench: ["Oak bench", "The best seat for watching the fountain."],
    quadLamp: ["Quad lantern", "Follow the lamps from South Gate to the library."],
    quadBed: ["College garden", "The gardeners plant these beds in the university colours."],
    quadPlinth: ["Founders’ plinth", "A place for a pioneer of Bitcoin."]
  };
  const hover = (hit, p) => {
    if (hit?.owner.kind === "piece") hud.tooltip.show(tips[hit.owner.piece][0], p.x, p.y);
    else hud.tooltip.hide();
  };
  const enter = ctx => {
    ({ world, game, go } = ctx);
    land = prepared;
    prepared = null;
    leaving = inside = false;
    root = land.root;
    canvasOnly = ctx.renderer.kind === "canvas2d";
    camera = S.createCamera({ fov: 55, near: 0.18, far: 1900 });
    const query = new URLSearchParams(location.search);
    const hour = query.has("debug") ? parseFloat(query.get("hour")) : NaN;
    // A repeatable afternoon survey, including when the reviewer visits at night.
    BL.daylight.sample(Number.isFinite(hour) ? hour : 15.5, light, 245, 42);
    hud = BL.hud.create({ signal: ctx.signal, roster: BL.contributors.roster });
    hud.setDestinations(names, labels);
    hud.setAreaLabel("₿TCU");
    const hooks = {}, { canvas, renderer } = ctx;
    input = BL.interact.create({ canvas, renderer, camera, hooks });
    pilot = BL.pilot.create({
      carry: true, canvas, renderer, camera, hud, presets: land.presets, landing: "gate",
      pitch: [-0.1, 1.48], dist: [3, 900], follow: { y: 1.2, min: 3, max: 10, pitch: [0.1, 0.8] },
      clampTarget, clampCamera: BL.pilot.lineClamp(clampCamera, () => pilot?.orbit.target),
      coarse: matchMedia("(pointer: coarse)").matches, mayPossess,
      close: { eyeHeight: 1.65, eyeRatio: 0.92, eyeForward: 0.12, maxStep: 0.6, pitch: [-1.25, 1.25],
        trailingDist: 6, orbitDist: 8, groundAt: land.groundAt }
    });
    Object.assign(hooks, pilot.hooks, { onHover: hover, onHoverMove: hover, onTap(hit) {
      if (hit?.owner.kind !== "piece") return;
      const at = hit.node.position;
      fx.burst(at.x, at.y + 1, at.z, 6, hit.owner.particles, 1.1);
      hud.toast(tips[hit.owner.piece][1]);
    } });
    const sparks = [BL.models.particleGeometry("#ffce70", 0.08, 1)];
    const leaves = [BL.models.particleGeometry("#8eb646", 0.1, 0)];
    for (const { node, kind, radius } of land.pieces)
      input.add(node, { kind: "piece", piece: kind, particles: kind === "quadBed" ? leaves : sparks }, { radius });
    hud.onAction(action);
    fx = BL.fx.create({ root, input, hooks, hud, game, world, renderer, camera, overlay: ctx.overlay, tickerAt: { x: 0, y: 24, z: 138 } });
    const roster = BL.contributors.roster;
    const requested = world.pilot || query.get("character") || "";
    const allowed = c => !BL.net.mayDrive(c.name);
    const preferred = BL.net.preferredCharacter()?.handle;
    const picked = roster.find(c => c.name.toLowerCase() === requested.toLowerCase() && allowed(c))
      || roster.find(c => c.name === preferred && allowed(c)) || roster.find(allowed);
    world.pilot = null;
    if (picked) {
      const shared = { root, input, hud, game, world: { level: 0, weapons: world.weapons, magazine: world.magazine },
        playerName: picked.name, weaponsEnabled: true, fx, viewYaw: 0,
        outsideActors: () => remotes ? remotes.actors() : NO_ACTORS, outsideActorHeight: BL.remotePlayers.BODY_HEIGHT,
        groundAt: land.groundAt, walkable: land.walkable,
        useNear: (x, z) => {
          if (Math.abs(x) > 5 || Math.abs(z - 278) > 3) return false;
          exit();
          return true;
        } };
      crew = shared.crew = BL.crew.create(shared);
      world.weapons = shared.world.weapons;
      world.magazine = shared.world.magazine;
      pilot.bind(shared);
      avatar = crew.cavemen.get(picked.name);
      const position = { x: 0, y: land.groundAt(0, 302), z: 302 };
      Object.assign(avatar.root.position, position);
      avatar.root.position.y += avatar.baseY;
      avatar.root.rotation.y = Math.PI;
      pilot.arrive(avatar);
      crew.parkWeapons(avatar);
      pilot.refreshCombat();
      pilot.navigate({ position, yaw: 0, pitch: 0.1, dist: 10 });
    }
    remotes = BL.remotePlayers.create({ root, crew, fx, unarmed: true, visible: rec => BL.zoneMap.groupOf(rec.zone) === "btcu" });
    footsteps = BL.footsteps.create();
    unsubscribe = BL.net.subscribe(accountChanged);
    Object.assign(scene, { root, camera, input, debug: { hud, camera, controls: pilot.controls, pilot, crew,
      cavemen: crew?.cavemen, island: { surfaceAt: land.groundAt }, btcu: land } });
  };
  const update = (dt, elapsed) => {
    pilot.readInput(dt);
    if (crew) crew.update(dt, elapsed);
    pilot.update(dt);
    const actor = crew?.player;
    BL.net.setBody(actor ? actor.traits.name : null);
    if (actor) {
      const p = actor.root.position;
      const zone = BL.zoneMap.frameZone("btcu", p.x, p.z, BL.net.state.zone), at = BL.zoneMap.originOf(zone);
      BL.net.setZone(zone);
      BL.net.sendPose(p.x - at.x, p.y - actor.baseY, p.z - at.z, actor.root.rotation.y, null, 0, 0, BL.crew.visualState(actor));
      BL.net.setHealth(actor.health.value, actor.health.stunned);
      if (p.z < 278) inside = true;
      else if (inside) {
        inside = false;
        if (Math.abs(p.x) < 6) exit();
      }
    }
    remotes.update(dt);
    footsteps.update(actor);
    const focus = camera.target;
    light.shadowCenter.x = focus.x;
    light.shadowCenter.y = focus.y;
    light.shadowCenter.z = focus.z;
    light.time = light.windTime = elapsed;
    land.updateFountain(elapsed, camera.position);
    // Canvas projects faces on the CPU. Bound its ground pass around the current view.
    if (canvasOnly) {
      const eye = camera.position;
      const reach = Math.max(240, Math.hypot(eye.x - focus.x, eye.y - focus.y, eye.z - focus.z) * 1.5);
      for (let i = 0; i < land.tiles.length; i++) {
        const { tile, cx, cz } = land.tiles[i];
        tile.visible = (focus.x - cx) ** 2 + (focus.z - cz) ** 2 < reach * reach;
      }
    }
    S.stepTweens(dt);
    fx.update(dt, elapsed);
  };
  const drawNames = (ctx, project) => remotes.drawNames(ctx, project);
  const onDonation = (donation, counted) => {
    game.recordDonation(donation, counted && counted.exact);
    world.level = Math.min(BL.pile.MAX_BANANAS, world.level + (counted ? counted.exact : BL.game.bananasFor(donation.sats)));
  };
  const leave = () => {
    if (!leaving) world.pilot = pilot.player?.traits.name || null;
    unsubscribe();
    BL.net.setBody(null);
    remotes.dispose();
    footsteps.dispose();
    if (avatar) crew.unparkWeapons(avatar);
    crew?.dispose();
    fx.dispose();
    pilot.dispose();
    while (root.children.length) S.removeChild(root, root.children[root.children.length - 1]);
    for (const piece of land.pieces) input.remove(piece.node);
    const targets = input.targetCount;
    input.dispose();
    hud.dispose();
    scene.input = scene.debug = scene.camera = null;
    land = root = camera = input = hud = crew = avatar = pilot = fx = remotes = footsteps = unsubscribe = world = game = go = null;
    return { targets };
  };
  const stats = () => {
    let visibleNodes = 0;
    S.traverseVisible(root, () => visibleNodes++);
    const count = node => 1 + node.children.reduce((n, child) => n + count(child), 0);
    return { visibleNodes, allNodes: count(root), tweens: S.tweenCount(), targets: input.targetCount, ...fx.stats(), ...remotes.stats() };
  };
  const scene = BL.deferred.scene("btcu", {
    id: "btcu", wip: true, voiceZone: "btcu", buildSteps, enter, update, leave, stats, onKey, onDonation,
    renderOpts: light, overlay: dt => fx.drawOverlay(dt, drawNames), stay: () => { leaving = false; },
    get inMotion() { return !!pilot && (leaving || !!pilot.controls.axes.x || !!pilot.controls.axes.y || !!pilot.player?.hop); },
    liveGeometry(set) {
      const c = pilot.player;
      if (c) set.add(c.headOpen).add(c.headClosed);
      remotes.liveGeometry(set);
    },
    navigationMap: () => ({ title: "Bitcoin University", bounds, points, origin: pilot.orbit.target, isPath,
      surfaceAt: (x, z) => { const y = land.groundAt(x, z); return y > BL.btcuTerrain.WATER ? y : NaN; } }),
    navigationWaypoint(name, out) {
      if (!Object.hasOwn(destinations, name)) return false;
      const [, x, z] = destinations[name];
      out.x = x; out.z = z; out.y = land.groundAt(x, z); out.note = labels[name];
      return true;
    },
    navigationLooking: () => !!pilot?.looking, navigationReturn: () => pilot?.endLook(),
    controlsHelp: touch => BL.crew.signatureHelp(pilot.controlsHelp(touch), pilot.player, touch),
    controlsHelpHold: on => { pilot.controls.reset(); pilot.setMenuOpen(on, false); }
  });
})();
