// FUD Island's runs on the page (the keep's halls' scene, scene-keep-halls.js): what a visitor inside the island sees
// and does of a party's run, which the Keep's object holds and decides (src/js/keep-fud.js; every rule and number is
// its and keep-fud-stages.js's). The page says where it stands and what it does (`BL.keepLink`: `fudStand`, and the
// messages `fudready`, `fuddown`, `fudrevive`, `fudthrough`, `fudretry`, `fudleave`, `fudhit`) and shows what comes
// back: the lobby's marker and who is ready on it, the door to the stages, its run's room, the room's enemies as the
// object moves them (a foe world of their own, scene-keep.js `BL.keepFoes`, following the run's rows), the stage's
// own doings (stage 2's tombstones and its obituaries' count), the gathering circle, the way on, and the fail card.
//
// What is the page's own: its visitor's health (a blow that lands is worked out here, as all the Keep's are), so its
// word that they are down; the view each stage is played in (`cam`, which the scene's pilot asks); the jetpack, off in
// a stage and back as it was after; a clod of dirt slowing whoever it hits; and the experience a stage or a run pays,
// taken when the object says so.
//
// `create(env)`: `root`, `layout` (keep-halls-layout.js), `nodes` (the scene's `s.fud`: the lobby, its marker and
// door, each room and its exit door), `hud`, `fx`, `input`, `renderer`, `pilot()`, `crew()`, `audio()`, `leaving()`,
// `walk`, `ground`, `air` (the halls' own, for the enemies), `foes(world)` (the scene takes the room's foe world while
// it stands, and its own back with null), `toLobby()`. Then, a frame: `update(dt, elapsed, here)` after the crew has
// moved, `draw(ctx2d, project)` in the overlay; `act()` on the act button, `prompt()` its word, `dispose()`.
(() => {
  "use strict";
  const BL = window.BL;
  if (BL.keepFudRun) return;
  const { createNode, addChild, removeChild } = BL.scene, FS = BL.keepFudStages, SIM = BL.keepFud, KM = BL.keepModels, { STATE } = SIM, C = FS.CONFIG;
  const COARSE = matchMedia("(pointer: coarse)").matches;
  // Who a run row is: [id, name, frozen, circle, through, retry, away, revive].
  const W = { id: 0, name: 1, frozen: 2, circle: 3, through: 4, retry: 5, away: 6, revive: 7 };
  // The views a stage is played in (pilot.js `adopt`), the top-down one from `TOP` over the floor.
  const TOP = 14, VIEWS = { topdown: { view: "birds-eye", combat: true, relYaw: 0, pitch: Math.PI / 2, distance: TOP, height: TOP, side: 1 }, third: { view: "orbit", combat: false, relYaw: Math.PI, pitch: 0.42, distance: 6.5, height: 3, side: 1 } };
  // Thrown dirt: how long it slows whoever it hits, and to what share of their pace.
  const DIRT = { time: 2.6, pace: 0.42 };
  // A tombstone: how long it stands where it landed, and how far it falls to get there.
  const TOMB = { stand: 2.4, fall: 9, pool: 14 };
  const SACKS = 14, POSTERS = 4;
  // The circles to stand in together (the lobby's ready marker, each stage's gathering circle): the boarding ring's own
  // white ring with its fence of white light turning round its edge (scene-keep.js `BL.keepMarks`), larger, with more
  // beams, each about 1.6 m tall.
  const CIRCLE = { tone: 0, beam: 3, beams: 22, tall: 0.26, wide: 0.09 };
  // Whether the stages are open to play. Until they are, the lobby's marker is gone (COMING SOON is painted where it
  // stood, scene-keep-halls.js), nobody can ready up on it and no run starts.
  // A debug page opens them with `fudopen=1`, for the playthrough.
  const OPEN = (() => { const q = new URLSearchParams(location.search); return q.get("debug") === "1" && q.get("fudopen") === "1"; })();
  // A doorway's iron fence sinking into the floor as the way opens, and rising as it shuts, over `FENCE_S` s (the Ghost
  // Hunter arena's hallway's `FENCE_S`).
  const FENCE_S = 1.4;
  const tomb = () => BL.models.merge(BL.models.bevelBox({ w: 1.5, h: 2.1, d: 0.5, bevel: 0.2, color: "#4a4d52", offset: { y: 1.05 } }), BL.models.box({ w: 1.9, h: 0.3, d: 0.9, color: "#2e3034", offset: { y: 0.15 } }),
    BL.models.box({ w: 0.7, h: 0.12, d: 0.06, color: "#17181b", offset: { y: 1.45, z: 0.27 } }), BL.models.box({ w: 0.12, h: 0.7, d: 0.06, color: "#17181b", offset: { y: 1.45, z: 0.27 } }));
  const sack = () => BL.models.merge(BL.models.bevelBox({ w: 0.6, h: 0.55, d: 0.5, bevel: 0.14, color: "#7a6238", offset: { y: 0.28 } }), BL.models.box({ w: 0.24, h: 0.16, d: 0.24, color: "#5a4628", offset: { y: 0.62 } }),
    BL.models.box({ w: 0.3, h: 0.3, d: 0.04, color: "#d2a94a", emissive: 0.4, offset: { y: 0.3, z: 0.26 } }));
  let tombGeo = null, sackGeo = null, warnGeo = null;

  const create = (env) => {
    const L = env.layout, N = env.nodes, LOBBY = L.FUD_LOBBY, END = L.FUD_END, hud = env.hud;
    // Where the run is held: the Keep's object for a signed-in visitor on a site that has it (`BL.keepLink`), else
    // this page itself, alone (`solo`: the same rules, src/js/keep-fud.js, stepped here ten times a second for a
    // party of one, so the island is played signed out and from the portable page too).
    const remote = { get fud() { return BL.keepLink.fud; }, row: (f) => BL.keepLink.fudRow(f), get age() { return BL.keepLink.fudAge; }, send: (t, fields) => BL.keepLink.send(t, fields), stand: (dt, x, z) => BL.keepLink.fudStand(dt, x, z),
      me: () => { const m = BL.net.state.me; return m ? m.id : 0; } };
    const solo = (() => {
      const ID = 1, TICK = 0.1, rows = new Map(), people = [{ id: ID, x: 0, z: 0, name: "" }], none = [];
      let sim = null, state = null, at = 0, acc = 0, ticks = 0, on = false, runId = 0, seq = 0, fseq = 0;
      const level = () => BL.keepProgressStore.progress.level;
      const refresh = () => {
        const run = sim.runState(ID);
        state = { lobby: sim.lobby(), run }; at = performance.now();
        rows.clear();
        if (!run) { runId = 0; return; }
        if (run.id !== runId) { runId = run.id; seq = fseq = 0; }
        if (run.rows) for (const r of run.rows) rows.set(r[0], r);
        for (const e of run.ev) if (e[0] > seq) { seq = e[0]; onFud(e, run); }
        if (run.fev) for (const e of run.fev) if (e[0] > fseq) { fseq = e[0]; onFudFoe(e); }
      };
      return {
        get fud() { return state; }, row: (f) => rows.get(f) || null, get age() { return (performance.now() - at) / 1000; }, me: () => ID,
        stand(dt, x, z) {
          if (!sim) { if (x === null) return; sim = SIM.create({ seed: (Date.now() & 0x7fffffff) || 1 }); }
          on = x !== null;
          if (on) { people[0].x = x; people[0].z = z; const cave = env.crew() && env.crew().player; people[0].name = cave ? cave.traits.display || cave.traits.name : "Ooga"; }
          for (acc += Math.min(dt, 0.25); acc >= TICK; acc -= TICK) { sim.step(TICK, on ? people : none, level); if (++ticks % 2 === 0) refresh(); }
        },
        send(t, f) {
          if (!sim) return false;
          if (t === "fudready") sim.ready(ID, !!f.on); else if (t === "fuddown") sim.down(ID); else if (t === "fudrevive") sim.revive(ID, f.id, !!f.on); else if (t === "fudthrough") sim.through(ID);
          else if (t === "fudretry") sim.retry(ID); else if (t === "fudleave") sim.leave(ID); else if (t === "fudhit") sim.hit(ID, f.f, f.n, !!f.mine, f.push || 0, f.dx || 0, f.dz || 0, f.hold || 0, !!f.ash);
          return true;
        }
      };
    })();
    const K = () => BL.gameNet.offers("keep") ? remote : solo;
    const me = () => K().me();
    const send = (t, fields) => K().send(t, fields);
    tombGeo = tombGeo || tomb(); sackGeo = sackGeo || sack();
    warnGeo = warnGeo || BL.models.box({ w: 1, h: 0.04, d: 1, color: "#ff3b2e", emissive: 1 });
    const S = { run: 0, n: -1, state: -1, room: null, world: null, group: null, targets: [], built: "", frozen: false, down: 0, stun: 0, slow: 0, lastX: 0, lastZ: 0, lastOk: false, view: null, cam: null, jet: false, readySent: false, onMarker: false,
      reviving: 0, through: false, failed: false, clock: 0, tombs: [], sacks: [], sackAt: 0, posters: [], signs: null, hint: -Infinity, left: false, seen: new Set() };
    // What a stage's room wears, made once a room it is first played in and kept: its headline's plaque, the block
    // height over its exit, its truth rune (lit once it is passed), its gathering circle, and for the crypt its
    // obituaries' count.
    const dress = (R) => {
      if (R.dress) return R.dress;
      const stage = R.fud.stage, node = N.rooms.find((q) => q.R === R).node, half = stage.room.d / 2, wall = -half + 0.14, put = (geometry, x, y, z, ry = 0) => { const n = createNode({ geometry, position: { x, y, z }, rotation: { x: 0, y: ry, z: 0 }, sightHidden: true }); addChild(node, n); return n; };
      const D = R.dress = { rune: null, circle: null, fill: null, count: null, counted: -1 };
      put(KM.wordSign(stage.headline.toUpperCase(), 0.62), stage.exit.x, L.FUD_PASS.tall + 3.2, wall);
      put(KM.wordSign("BLOCK " + stage.blockHeight, 0.34), stage.exit.x, L.FUD_PASS.tall + 0.5, wall + 0.62);
      D.rune = put(KM.wordSign(stage.truthRune.toUpperCase(), 0.5), stage.exit.x, L.FUD_PASS.tall + 4.6, wall); D.rune.visible = false;
      D.circle = BL.keepMarks.mark(node, stage.circle.x, 0.07, stage.circle.z, stage.circle.r / BL.keepMarks.R, CIRCLE);
      D.fill = put(KM.glowDisc(), stage.circle.x, 0.09, stage.circle.z); D.fill.rotation.x = -Math.PI / 2; D.fill.visible = false;
      if (stage.script.kind === "obits") D.count = put(KM.wordSign("OBITUARIES 0", 0.5), -stage.room.w / 2 + 0.14, 5.2, 0, Math.PI / 2);
      return D;
    };
    // The room's enemies: a foe world of its own under a group in the room, each enemy the object's index for it,
    // following the run's rows. Made again for every stage and every restart.
    const link = { get live() { return !!K().fud; }, row: (f) => K().row(f), get age() { return K().age; }, hit: (fields) => send("fudhit", fields) };
    const unbuild = () => {
      if (!S.world) return;
      S.world.undarken(env.renderOpts); S.world.settleFlights();
      env.foes(null);
      for (const t of S.targets) env.input.remove(t);
      S.targets.length = 0;
      removeChild(env.root, S.group);
      S.world = S.group = null; S.built = "";
    };
    const goDown = () => {
      const F = K().fud, run = F && F.run;
      // Outside play nothing freezes anyone: back on their feet at once.
      if (!run || run.state !== STATE.play) { BL.keepHealth.fill(); return; }
      if (S.frozen) return;
      S.frozen = true; S.down = 0; S.stun = 0;
      send("fuddown");
      hud.toast("You're down. A teammate can revive you.");
    };
    const build = (run, R) => {
      unbuild();
      S.group = createNode({});
      addChild(env.root, S.group);
      S.world = BL.keepFoes.create({ root: S.group, input: env.input, targets: S.targets, fx: env.fx, renderer: env.renderer, audio: env.audio, crew: env.crew, leaving: env.leaving, step: L.STEP, walk: env.walk, ground: env.ground, air: env.air,
        link, chase: () => false, down: goDown, dirt: () => { S.slow = DIRT.time; hud.hint("Dirt in your eyes: you're slowed", 2200); } });
      const posts = R.fud.stage.posts;
      run.foes.forEach(([kind, level], f) => { const q = posts[f % posts.length]; S.world.add(BL.keepFoes.fudSpec(kind, level, f, { x: R.x + q.x, z: q.z, y: 0, yaw: Math.atan2(-q.x, -q.z) })); });
      for (const k of S.world.foes) k.root.visible = false;
      S.seen.clear();
      S.built = run.id + ":" + run.n + ":" + run.foes.length;
      env.foes(S.world);
    };
    // Where the member standing `i`th in the run starts a stage.
    const stand = (R, who) => { const cave = env.crew().player, i = Math.max(0, who.findIndex((w) => w[W.id] === me())), q = R.fud.stage.spawn[i % R.fud.stage.spawn.length]; place(cave, R.x + q.x, q.z, Math.PI); };
    const place = (cave, x, z, yaw) => {
      const p = cave.root.position;
      p.x = x; p.z = z; p.y = cave.baseY; cave.hop = cave.hopV = 0; cave.root.rotation.y = yaw;
      const pilot = env.pilot();
      pilot.orbit.yaw = pilot.orbit.tYaw = yaw + Math.PI;
      S.lastOk = false;
    };
    // The view a stage is played in, and the jetpack off in it; both as they were once out of the run.
    const enterStage = (stage) => {
      const pilot = env.pilot(), people = env.crew(), cave = people.player;
      if (!S.view) { S.view = pilot.viewState(); S.jet = !!cave.jet; }
      S.cam = stage.cam;
      if (cave.jet) people.removeJetpack(cave);
      if (VIEWS[stage.cam] && (stage.cam === "topdown" || pilot.view === "first-person" || pilot.view === "birds-eye")) pilot.adopt(VIEWS[stage.cam]);
      pilot.refreshCombat();
    };
    const leaveStages = () => {
      const pilot = env.pilot(), people = env.crew(), cave = people && people.player;
      S.cam = null;
      if (S.view && pilot && cave) { pilot.adopt(S.view); if (S.jet && !cave.jet) people.wearJetpack(cave, BL.hubModels.jetpack(), BL.hubModels.jetFlame()); pilot.refreshCombat(); }
      S.view = null;
    };
    const unfreeze = (share) => { S.frozen = false; S.reviving = 0; if (share >= 1) BL.keepHealth.fill(); else BL.keepHealth.part(share); };
    const closeFail = () => { if (S.failed) { S.failed = false; if (BL.keepTalk.open) BL.keepTalk.shut(); } };
    const reset = () => {
      unbuild();
      closeFail();
      for (const t of S.tombs) { t.at = -1; t.node.visible = t.warn.visible = false; }
      for (const k of S.sacks) k.visible = false;
      S.frozen = false; S.reviving = 0; S.through = false; S.slow = 0; S.clock = 0;
    };
    // The run's events, each once.
    const onFud = (e, run) => {
      const kind = e[1], audio = env.audio(), mine = me();
      if (kind === "start") { hud.toast("Your party is in. The door is open: go through together."); if (audio) audio.quest(); }
      else if (kind === "play") { const stage = FS.STAGES[e[2]]; if (stage) BL.keepArea.show(stage.title); }
      else if (kind === "wave") { if (S.room && S.room.fud.stage.script.kind === "waves") hud.toast(`Wave ${e[2]} of ${e[3]}`); }
      else if (kind === "obit") hud.toast(e[2] >= e[3] ? `Obituary ${e[2]} of ${e[3]}: survived` : `Obituary ${e[2]} of ${e[3]} survived. The next is being written.`);
      else if (kind === "tomb") {
        const t = S.tombs.find((q) => q.at < 0) || S.tombs[0], R = S.room, G = R && R.fud.stage.script.tiles;
        if (!G) return;
        t.at = e[3]; t.landed = false; t.x = R.x + G.x0 + (e[2] % G.nx + 0.5) * G.size; t.z = G.z0 + (Math.floor(e[2] / G.nx) + 0.5) * G.size; t.size = G.size;
      } else if (kind === "pass") {
        const r = BL.keepProgressStore.progress.fud(e[3]);
        hud.toast(`Stage passed · +${r.xp} XP. Gather in the circle.`);
        if (audio) audio.quest();
        for (const t of S.tombs) { t.at = -1; t.node.visible = t.warn.visible = false; }
      } else if (kind === "open") { hud.toast("The way on is open."); if (audio) audio.item(); }
      else if (kind === "down") { if (e[2] !== mine) { const w = run.who.find((q) => q[W.id] === e[2]); hud.toast(`${w ? w[W.name] : "A teammate"} is down. Stand by them and revive them.`); } }
      else if (kind === "revive") { if (e[2] === mine) { unfreeze(e[4]); hud.toast("Revived!"); if (audio) audio.item(); } }
      else if (kind === "fail") {
        S.failed = true;
        BL.keepTalk.show("FUD Island", [{ text: e[3] === "time" ? "Time ran out. The whole party starts this stage again, at full health." : "Everyone is down. The whole party starts this stage again, at full health.",
          choices: [{ label: "Try again", value: "retry", main: true }, { label: "Leave", value: "leave" }] }], (v) => { S.failed = false; send(v === "leave" ? "fudleave" : "fudretry"); }, () => { if (S.failed) { S.failed = false; send("fudretry"); } });
      } else if (kind === "restart") {
        closeFail();
        for (const t of S.tombs) { t.at = -1; t.node.visible = t.warn.visible = false; }
        S.built = ""; S.through = false; S.slow = 0;
        unfreeze(1);
        if (S.room) stand(S.room, run.who);
        hud.toast("The stage starts again.");
      } else if (kind === "left") { if (e[2] !== mine) { hud.toast("A teammate has left the run."); } }
      else if (kind === "done") {
        const r = BL.keepProgressStore.progress.fud(e[2]);
        BL.keepArea.show("FUD Island");
        hud.toast(`Every stage built so far is behind you · +${r.xp} XP. The way out is ahead.`);
        if (audio) audio.quest();
      }
    };
    // The run's enemies' events: the foe world's own, and a sack where a banker fell.
    const onFudFoe = (e) => {
      if (!S.world) return;
      if (e[1] === "die") { const k = S.world.foes.find((q) => q.S.share === e[2]); if (k && k.S.kind !== "keep-gravedigger") { const n = S.sacks[S.sackAt++ % S.sacks.length]; n.position.x = k.x + 0.5; n.position.y = k.y; n.position.z = k.z; n.rotation.y = Math.random() * 6; n.visible = true; } }
      S.world.land(e);
    };
    BL.keepLink.onFud = onFud; BL.keepLink.onFudFoe = onFudFoe;
    for (let i = 0; i < TOMB.pool; i++) {
      const node = createNode({ geometry: tombGeo, visible: false }), warn = createNode({ geometry: warnGeo, visible: false, sightHidden: true });
      addChild(env.root, node); addChild(env.root, warn);
      S.tombs.push({ node, warn, at: -1, landed: false, x: 0, z: 0, size: 3 });
    }
    for (let i = 0; i < SACKS; i++) { const n = createNode({ geometry: sackGeo, visible: false, sightHidden: true }); addChild(env.root, n); S.sacks.push(n); }
    for (let i = 0; i < POSTERS; i++) { const n = createNode({ visible: false, sightHidden: true }); addChild(env.root, n); S.posters.push({ n, name: "" }); }

    // Stage 1's wanted posters: each member's name on the hall's side walls.
    const posters = (run, R) => {
      const stage = R.fud.stage, wanted = stage.id === "criminals";
      for (let i = 0; i < S.posters.length; i++) {
        const q = S.posters[i], w = wanted ? run.who[i] : null;
        if (!w) { q.n.visible = false; continue; }
        const text = "WANTED " + String(w[W.name]).toUpperCase().slice(0, 18);
        if (q.name !== text) { q.name = text; q.n.geometry = KM.wordSign(text, 0.4); }
        const side = i & 1 ? 1 : -1;
        q.n.position.x = R.x + side * (stage.room.w / 2 - 0.14); q.n.position.y = 4.4; q.n.position.z = i < 2 ? 4.5 : -4.5; q.n.rotation.y = -side * Math.PI / 2; q.n.visible = true;
      }
    };
    const tombs = (run, dt, cave) => {
      const R = S.room, warnFor = R && R.fud.stage.script.tomb ? R.fud.stage.script.tomb.warn : 1.5, p = cave.root.position, feet = p.y - cave.baseY;
      for (let i = 0; i < S.tombs.length; i++) {
        const t = S.tombs[i];
        if (t.at < 0) continue;
        const left = t.at - S.clock;
        if (left > 0) {
          // Named: its tile glows, quicker as it comes, and it hangs over it coming down.
          const k = 1 - Math.min(1, left / warnFor);
          t.warn.visible = true; t.warn.position.x = t.x; t.warn.position.y = 0.05; t.warn.position.z = t.z; t.warn.scale.x = t.warn.scale.z = t.size * (0.55 + 0.4 * k);
          t.warn.glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(S.clock * (8 + 16 * k)));
          t.node.visible = left < 0.7; t.node.position.x = t.x; t.node.position.z = t.z; t.node.position.y = TOMB.fall * Math.min(1, left / 0.7);
          continue;
        }
        if (!t.landed) {
          t.landed = true; t.warn.visible = false; t.node.visible = true; t.node.position.y = 0;
          const audio = env.audio();
          if (audio) audio.smash(t.x, 0, t.z);
          // On whoever stands under it: the blow of an enemy of the run's level, twice over.
          if (!S.frozen && feet < 2.5 && Math.abs(p.x - t.x) < t.size / 2 && Math.abs(p.z - t.z) < t.size / 2 && !BL.keepHealth.warded) { if (BL.keepHealth.hit(FS.LEVELS[run.level].blow * 2)) goDown(); else hud.hint("A tombstone! Watch the red tiles", 2200); }
        }
        if (left < -TOMB.stand) { t.at = -1; t.node.visible = false; } else if (left < -TOMB.stand + 0.6) t.node.position.y = (left + TOMB.stand - 0.6) * 4;
      }
    };

    const update = (dt, elapsed, here) => {
      const people = env.crew(), cave = people && people.player;
      if (!cave) return;
      const p = cave.root.position, feet = p.y - cave.baseY, inside = !!(here && here.fud), mine = me();
      K().stand(dt, inside && mine ? p.x : null, p.z);
      // Read after `stand`, which a run held on this page steps.
      const F = K().fud;
      doorsUpdate(dt, inside);
      const run = F && F.run, lobby = inside && here.fud.lobby;
      // The lobby's door stands open only for a party whose run waits for it beyond.
      L.setFudDoor(LOBBY, !!run && run.n === 0 && run.state === STATE.enter);
      S.onMarker = OPEN && lobby && Math.hypot(p.x - LOBBY.x - LOBBY.marker.x, p.z - LOBBY.marker.z) < LOBBY.marker.r;
      if (!S.onMarker) S.readySent = false;
      // At the dock, in the white ring beside the vessel they came in: BOARD.
      const B = N.board;
      S.onBoard = lobby && !!B && !cave.camp.seat && feet < 1 && Math.hypot(p.x - B.x, p.z - B.z) < B.r + 0.3;
      if (lobby) { if (OPEN) BL.keepMarks.turn(N.marker, LOBBY.x + LOBBY.marker.x, LOBBY.marker.z, 0, elapsed, env.eye()); if (B) BL.keepMarks.turn(N.ring, B.x, B.z, 0, elapsed, env.eye()); }
      if (lobby && S.onBoard && elapsed - S.hint > 4) { S.hint = elapsed; hud.hint(COARSE ? "Tap BOARD to sail out" : "Space: board and sail out", 3200); }
      // The way out, after the last stage: through its door to the dock, before the vessel they came in.
      const end = inside && !!here.fud.end;
      if (end && p.z < END.exit.z - L.FUD_PASS.through) {
        const V = L.VESSELS[N.vessel] || L.VESSELS.row;
        place(cave, LOBBY.x + V.arrive.x, V.arrive.z + 2.5, 0);
        hud.hint(COARSE ? "Your vessel is at the dock: tap BOARD in the white ring" : "Your vessel is at the dock: stand in the white ring and press Space", 5000);
        return;
      }
      // The run done: each member stood in the way out, in the view and with the jetpack they came with.
      // Once only: a member who walks on out of it while the run is still finishing (`CONFIG.done` s) is not put back.
      if (run && run.state === STATE.done) {
        if (S.ended !== run.id) { S.ended = run.id; reset(); leaveStages(); BL.keepHealth.fill(); place(cave, END.x + FS.END.arrive.x, FS.END.arrive.z, Math.PI); BL.keepArea.show("The Way Out"); }
        return;
      }
      if (!run) {
        // No run (none begun, or it is over or left): out of its rooms, back in the lobby as they came.
        if (S.run) { S.run = 0; S.n = -1; S.state = -1; S.room = null; reset(); leaveStages(); if (inside && !lobby && !end) { place(cave, LOBBY.x + FS.LOBBY.back.x, FS.LOBBY.back.z, 0); BL.keepHealth.fill(); } }
        else if (inside && !lobby && !end && F) { place(cave, LOBBY.x + FS.LOBBY.back.x, FS.LOBBY.back.z, 0); }
        return;
      }
      const R = L.fudRoom(run.slot, run.n), stage = R.fud.stage, who = run.who, row = who.find((w) => w[W.id] === mine);
      if (run.id !== S.run) { S.run = run.id; S.n = -1; S.left = false; reset(); }
      // A new stage: whoever waits in the dark behind the last one's door, or has gone through the lobby's, stands in it.
      const changed = run.n !== S.n;
      if (changed) { S.n = run.n; S.room = R; S.through = false; S.built = ""; for (const t of S.tombs) { t.at = -1; t.node.visible = t.warn.visible = false; } for (const k of S.sacks) k.visible = false; }
      if (here !== R) {
        const prev = run.n > 0 ? L.fudRoom(run.slot, run.n - 1) : null;
        if (lobby && run.n === 0 && run.state === STATE.enter && p.z < FS.LOBBY.door.z - L.FUD_PASS.through && Math.abs(p.x - LOBBY.x - FS.LOBBY.door.x) < FS.LOBBY.door.half + 0.5) { stand(R, who); enterStage(stage); }
        else if (prev && here === prev) { stand(R, who); enterStage(stage); }
        // Left behind in the lobby with the run gone on: it goes on without them.
        else if (lobby && !(run.n === 0 && run.state === STATE.enter) && !S.left) { S.left = true; send("fudleave"); }
        if (here !== R && !(prev && here === prev)) return;
      }
      if (S.cam !== stage.cam) enterStage(stage);
      if (cave.jet) people.removeJetpack(cave);
      // The stage clock between the object's words, so a tombstone falls smoothly.
      S.clock = Math.abs(run.t - S.clock) > 0.5 ? run.t : S.clock + dt;
      const D = dress(R);
      posters(run, R);
      // Its enemies, once the object has named them; each stands out of sight until it has come up.
      const key = run.id + ":" + run.n + ":" + run.foes.length;
      if (run.state === STATE.play && run.foes.length && S.built !== key) build(run, R);
      if (S.world) for (const k of S.world.foes) {
        const up = !!K().row(k.S.share);
        if (up && !S.seen.has(k.S.share)) { S.seen.add(k.S.share); k.root.visible = true; for (let i = 0; i < 10; i++) env.fx.spawnParticle(KM.smash().dust[i % 3], k.x, k.y + 0.3, k.z, (Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 0.5, 1.2); }
        else if (!up && k.dead < 0) k.root.visible = false;
      }
      if (run.state !== STATE.play && run.state !== STATE.failed && S.world) unbuild();
      // The stage's own doings.
      if (stage.script.kind === "obits") {
        if (run.state === STATE.play) tombs(run, dt, cave);
        if (D.count && D.counted !== run.count[0]) { D.counted = run.count[0]; D.count.geometry = KM.wordSign("OBITUARIES " + run.count[0], 0.5); }
      }
      // Frozen where they fell until a teammate revives them or the stage starts again.
      if (row && !row[W.frozen] && S.frozen && (S.down += dt) > 1.5) S.frozen = false;
      if (S.frozen) { S.down += dt; if ((S.stun -= dt) <= 0) { S.stun = 0.7; people.stun(cave, 1.2); } }
      // Slowed by thrown dirt: most of each step taken back.
      if (S.slow > 0) { S.slow -= dt; if (S.lastOk && !cave.camp.seat) { p.x = S.lastX + (p.x - S.lastX) * DIRT.pace; p.z = S.lastZ + (p.z - S.lastZ) * DIRT.pace; } }
      S.lastX = p.x; S.lastZ = p.z; S.lastOk = true;
      // Reviving: let go once they are up or out of reach.
      if (S.reviving) { const mate = who.find((w) => w[W.id] === S.reviving), at = mate && spotOf(mate[W.id]); if (!mate || !mate[W.frozen] || S.frozen || !at || Math.hypot(p.x - at.x, p.z - at.z) > C.revive.r + 0.4) { send("fudrevive", { id: S.reviving, on: 0 }); S.reviving = 0; } }
      // The truth rune and the circle once the stage is passed; the door once the circle is full.
      const passed = run.state === STATE.pass || run.state === STATE.open || run.state === STATE.done;
      D.rune.visible = passed; D.rune.glow = 0.75 + 0.25 * Math.sin(elapsed * 3);
      // Dim, its fence down, until the stage is passed.
      // The gathering circle out of sight while the round is played, and there once it is passed.
      D.circle.visible = passed;
      if (passed) BL.keepMarks.turn(D.circle, R.x + stage.circle.x, stage.circle.z, 0, elapsed, env.eye());
      D.fill.visible = run.state === STATE.pass && run.gather > 0.01; D.fill.scale.x = D.fill.scale.y = stage.circle.r * 2 * Math.max(0.05, run.gather);
      L.setFudDoor(R, run.state === STATE.open || run.state === STATE.done);
      if (run.state === STATE.pass && elapsed - S.hint > 4) { const inC = who.filter((w) => w[W.circle]).length, all = who.filter((w) => !w[W.away]).length; S.hint = elapsed; hud.hint(who.some((w) => w[W.frozen]) ? "Revive your teammate, then gather in the circle" : `Stand in the circle together · ${inC} of ${all}`, 3600); }
      if (run.state === STATE.open && !S.through && p.z < stage.exit.z - L.FUD_PASS.through && feet < 2) { S.through = true; send("fudthrough"); if (who.some((w) => !w[W.through] && w[W.id] !== mine && !w[W.away])) hud.hint("Waiting for your party to come through", 4000); }
    };
    // The doorways (the scene's `doors`): each fence sinking as its region's door opens and rising as it shuts, with a
    // grinding thud as it starts to sink; the lit veil at the passage's end and the arrow before it once it is down.
    const doorsUpdate = (dt, inside) => {
      const doors = N.doors, tall = L.FUD_PASS.tall + 0.3, audio = env.audio();
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i], want = d.sealed || d.R.fud.shut ? 0 : 1;
        if (d.k === want) continue;
        if (d.k === 0 && want === 1 && inside && audio) audio.smash(d.wx, 0, d.wz);
        d.k = Math.max(0, Math.min(1, d.k + Math.sign(want - d.k) * dt / FENCE_S));
        d.fence.position.y = -tall * d.k; d.fence.visible = d.k < 1;
        d.veil.visible = d.arrow.visible = d.k > 0.5;
      }
    };
    // Where a teammate stands, as the room last put them (the halls' coordinates), or null.
    const AT = { x: 0, z: 0, y: 0 };
    const spotOf = (id) => {
      for (const rec of BL.net.remotes.values()) {
        if (rec.id !== id || !rec.body) continue;
        const at = BL.zoneMap.offsetOf(rec.zone);
        AT.x = rec.x + at.x; AT.y = rec.y; AT.z = rec.z + at.z;
        return AT;
      }
      return null;
    };
    // The frozen teammate within reach of the visitor, or 0.
    const mateNear = () => {
      const F = K().fud, run = F && F.run, cave = env.crew() && env.crew().player;
      if (!run || !cave || S.frozen || run.state !== STATE.play) return 0;
      const p = cave.root.position;
      for (const w of run.who) { if (!w[W.frozen] || w[W.id] === me()) continue; const at = spotOf(w[W.id]); if (at && Math.hypot(p.x - at.x, p.z - at.z) < C.revive.r) return w[W.id]; }
      return 0;
    };
    /** The act button's word here ("" for none of this module's). */
    const prompt = () => {
      if (S.onBoard) return "BOARD";
      if (S.onMarker) { const F = K().fud, mine = me(), row = F && F.lobby.on.find((q) => q[0] === mine); return !mine ? "" : row && row[1] ? "UNREADY" : "READY"; }
      return S.reviving ? "REVIVING" : mateNear() ? "REVIVE" : "";
    };
    /** The act button pressed: true when it was this module's to take. */
    const act = () => {
      const F = K().fud, mine = me();
      if (S.onBoard) { env.board(); return true; }
      if (S.onMarker) {
        if (!mine) { hud.toast("Sign in to run FUD Island's stages with a party."); return true; }
        if (!F) { hud.toast("The island isn't answering. Try again in a moment."); return true; }
        if (F.lobby.over.includes(mine)) { hud.toast("The marker is full: four to a party."); return true; }
        const row = F.lobby.on.find((q) => q[0] === mine), on = !(row && row[1]);
        send("fudready", { on: on ? 1 : 0 });
        hud.toast(on ? "Ready. The run starts once everyone on the marker is." : "Not ready.");
        return true;
      }
      if (S.frozen) return true;
      if (S.reviving) { send("fudrevive", { id: S.reviving, on: 0 }); S.reviving = 0; return true; }
      const mate = mateNear();
      if (mate) { S.reviving = mate; send("fudrevive", { id: mate, on: 1 }); hud.hint("Reviving: stay beside them", 3200); return true; }
      return false;
    };
    // Over the marker, who stands on it and whether the run is counting or waiting; over each frozen member, the
    // revive's ring; in a stage, the wave or the obituary it is on.
    const P = { x: 0, y: 0, depth: 0 };
    const text = (ctx2d, s, x, y, color = "#f3efe4") => { ctx2d.fillStyle = "rgba(0,0,0,0.72)"; ctx2d.fillText(s, x + 1, y + 1); ctx2d.fillStyle = color; ctx2d.fillText(s, x, y); };
    const draw = (ctx2d, project) => {
      const F = K().fud, dpr = window.devicePixelRatio || 1;
      if (!F) return;
      ctx2d.save();
      ctx2d.font = `${Math.round(13 * dpr)}px 'Uncial Antiqua', Georgia, serif`; ctx2d.textAlign = "center"; ctx2d.textBaseline = "middle";
      const run = F.run, lobby = F.lobby;
      if (OPEN && N.lobby.visible && project(LOBBY.x + LOBBY.marker.x, 3.2, LOBBY.marker.z, P) && P.depth > 0) {
        let y = P.y;
        const line = (s, color) => { text(ctx2d, s, P.x, y, color); y += 18 * dpr; };
        line(lobby.count >= 0 ? `Starting in ${Math.ceil(lobby.count)}` : lobby.wait ? "Every room is taken: waiting for one" : lobby.on.length ? "Ready up on the marker" : "Stand here to form a party (1 to 4)", "#ffd24a");
        for (const q of lobby.on) line(`${q[2] || "Ooga"} · ${q[1] ? "ready" : "not ready"}`, q[1] ? "#7dffae" : "#f3efe4");
        if (lobby.over.length) line("The marker is full", "#ff8a7a");
      }
      if (run && S.room) {
        for (const w of run.who) {
          if (!w[W.frozen]) continue;
          const at = w[W.id] === me() ? env.crew().player.root.position : spotOf(w[W.id]);
          if (!at || !project(at.x, (at === AT ? at.y : at.y - env.crew().player.baseY) + 2.6, at.z, P) || P.depth <= 0) continue;
          const r = 15 * dpr;
          ctx2d.lineWidth = 4 * dpr; ctx2d.strokeStyle = "rgba(0,0,0,0.6)"; ctx2d.beginPath(); ctx2d.arc(P.x, P.y, r, 0, Math.PI * 2); ctx2d.stroke();
          ctx2d.strokeStyle = "#7dffae"; ctx2d.beginPath(); ctx2d.arc(P.x, P.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * w[W.revive]); ctx2d.stroke();
          text(ctx2d, w[W.revive] > 0 ? "Reviving" : "Down", P.x, P.y + r + 12 * dpr, "#ff8a7a");
        }
        if (run.state === STATE.play || run.state === STATE.enter) {
          const stage = S.room.fud.stage, w = ctx2d.canvas.width;
          const s = run.state === STATE.enter ? (run.left > 0 ? `${stage.title} · begins in ${Math.ceil(run.left)}` : "Waiting for your party") : stage.script.kind === "obits" ? `Obituaries ${run.count[0]} of ${run.count[1]}${run.cap > 0 ? ` · ${Math.ceil(run.cap)} s` : ""}` : `Wave ${run.count[0]} of ${run.count[1]}`;
          text(ctx2d, s, w / 2, 86 * dpr, "#ffd24a");
        }
      }
      ctx2d.restore();
    };
    const dispose = () => {
      BL.keepLink.onFud = BL.keepLink.onFudFoe = null;
      K().stand(0, null, 0);
      if (S.reviving) send("fudrevive", { id: S.reviving, on: 0 });
      closeFail();
      unbuild();
      for (const R of L.FUD_AT) if (R) { R.dress = null; if (!R.fud.end) L.setFudDoor(R, false); }
    };
    /** Every enemy of the room that has come up, brought down (for a check). */
    const sweep = () => { if (S.world) for (const k of S.world.foes) if (K().row(k.S.share) && k.dead < 0) send("fudhit", { f: k.S.share, n: 999, push: 0, dx: 0, dz: 1, hold: 0, ash: false, mine: true }); };
    return { update, draw, act, prompt, dispose, sweep, get state() { return K().fud; }, get cam() { return S.cam; }, get frozen() { return S.frozen; }, get world() { return S.world; }, get inStage() { return !!S.cam; }, debug: S };
  };
  BL.keepFudRun = { create, COARSE, CIRCLE, OPEN };
})();
