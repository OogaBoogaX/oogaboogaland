// The island's world on the page (docs/island-world.md): every Ooga nobody drives goes where the island's world puts
// it. The page runs the world itself (island-sim.js). Signed in, and offered the `island` game by the Worker, it runs a
// copy of the server's (worker/src/games/island.js, over game-net.js), so everyone sees the same crew; otherwise one of
// its own, from this page's own contributors. Either way the rows go into one timeline and are drawn a little behind
// the newest, eased between steps, as the ghost hunt draws its enemies.
//
// The server sends its whole world as a page joins and about once a minute, each time as it will stand a moment from
// now. The page runs its copy on the server's clock until that moment, then takes the new one up in its place: the same
// crew, but for what the server has since heard of (who is active, the pile) and anything this page's copy had drifted.
// The server's clock is judged from its last few messages, the quickest to arrive, and followed a little at a time
// (`SLEW`) rather than jumped.
//
// A working or chilling Ooga the world shows is followed: its `follow` (where it stands, its heading, what it does and
// the cave it works) is written here before the crew's update, and the crew poses it as it poses its own (crew.js
// `runFollow`), gear and lines and all. Every other Ooga takes the world's state (`worldState`, which crew.js
// `stateOf` reads first), so the page's own crew beds a sleeper and hides the away as it always has; one taken out of
// bed is beamed to its routine (`refreshStates`) before it is followed. Each working Ooga's gorilla is told the cave
// it goes ahead to when that changes (`clankers.plan`).
//
// On for every visit; `?islandworld=0` turns it off, and then the room's browser host (npc-sync.js) carries the crew
// as before. While it runs, the hub leaves that host's crew be.
(() => {
  "use strict";
  const BL = window.BL;
  const SIM = BL.islandSim, W = BL.gameWire, TIMELINE = BL.gameTimeline;
  const { ACT, STATES } = SIM;
  // A row in the timeline: the Ooga's id, x, z, its heading's cosine and sine, its gorilla's cave plus one, aim start, flags.
  const WIDTH = 8, DEPTH = 24, KEEP_STEPS = 4, LOCAL_DELAY_MS = 2 * SIM.STEP * 1000, ACTIVITY_S = 1, REFRESH_S = 0.5, SEED_S = 2;
  // The server's clock: judged from its last `HEARD` messages, run at most `SLEW` faster or slower than real time, and
  // jumped only past `SNAP_MS` out. A copy more than `CATCH_UP_MS` behind (a tab long hidden) waits for the server's next
  // world rather than run all that way with old news.
  const HEARD = 5, SLEW = 0.08, SNAP_MS = 1000, CATCH_UP_MS = 3 * 60000, STEP_MS = Math.round(SIM.STEP * 1000);

  const enabled = () => !/(?:^|[?&])islandworld=0(?:&|$)/.test(location.search.slice(1));
  // The account this page was kicked from the server's world as, if it was, for the page's life: it stays on its own
  // world, however often the hub builds its world again, until the account changes, or two tabs of one account would
  // keep taking the world from each other.
  let kickedAs = null;

  const create = ({ crew, clankers = null, contributors = BL.contributors, platform = null, net = BL.net }) => {
    // The cast the world runs: every roster Ooga but a guest's own likeness, in the crew's order.
    const caves = crew.list.filter((cave) => !cave.avatar), byName = new Map(caves.map((cave) => [cave.traits.name, cave]));
    const n = Math.min(caves.length, W.MAX_ROWS);
    const timeline = TIMELINE.create({ slots: n, width: WIDTH, depth: DEPTH, lerp: [1, 2, 3, 4] });
    const table = new Float64Array(n * WIDTH), shown = new Float64Array(n * WIDTH);
    const slots = new Array(n).fill(null), plans = new Int16Array(n).fill(-1);
    // `copy` is this page's run of the server's world, `coming` the server's newest not yet taken up.
    let link = null, sim = null, copy = null, coming = null, frame = null, activityIn = 0, live = false, refresh = false, refreshIn = 0, age = 0, unseeded = 0;
    // When each Ooga went to the local world, in its clock's ms (Infinity before): its rows before then are not its.
    const seededAt = new Float64Array(n).fill(Infinity);
    const stats = { mode: "", frames: 0, followed: 0, refused: "", worlds: 0 };
    // `clock` is the server's time as this page follows it, `copyAt` the time its copy has been run to, and `epoch` when
    // the world's own clock read 0.
    const leads = new Float64Array(HEARD);
    let heardCount = 0, clock = NaN, ranAt = NaN, copyAt = 0, epoch = 0;

    // A frame's rows into the timeline at `t` (ms), in the slots the cast puts them.
    const take = (f, t) => {
      table.fill(0, f.count * WIDTH);
      for (let i = 0; i < f.count && i < n; i++) {
        const r = f.rows, k = i * 8, o = i * WIDTH;
        // Remember the first world frame at the station, including when a page joins mid-burst. The seed
        // travels with the row through interpolation, independent of when this browser draws that frame.
        const act = r[k + 7] & 7;
        if (act !== ACT.AIM && act !== ACT.FIRE) table[o + 6] = -1;
        else if (!live || !table[o + 7] || table[o + 6] < 0 || table[o] !== r[k + 2]) table[o + 6] = t;
        table[o] = r[k + 2]; table[o + 1] = r[k + 3]; table[o + 2] = r[k + 5];
        table[o + 3] = Math.cos(r[k + 6]); table[o + 4] = Math.sin(r[k + 6]); table[o + 5] = r[k + 4]; table[o + 7] = r[k + 7] + 1;
      }
      timeline.push(t, table);
      stats.frames++;
      live = true;
    };
    // The cast in row order. The server's comes with every world; only a changed one starts the timeline afresh, or each
    // would stop the crew until the next step.
    const cast = (names) => {
      let changed = false;
      for (let i = 0; i < n; i++) {
        const cave = i < names.length ? byName.get(names[i]) || null : null;
        if (slots[i] !== cave) { slots[i] = cave; changed = true; }
      }
      if (changed) { timeline.clear(); live = false; }
    };
    // The page's own world: signed out, not offered the game, or kicked from it. It starts from where the crew
    // stands, as `activity` hands each Ooga over.
    const startLocal = () => {
      stats.mode = "local";
      copy = coming = null;
      sim = SIM.create({ seed: (Math.random() * 0x100000000) >>> 0 });
      sim.setCast(caves.slice(0, n).map((cave) => ({ name: cave.traits.name, maintainer: !!cave.traits.maintainer })));
      frame = W.frame();
      cast(caves.slice(0, n).map((cave) => cave.traits.name));
      timeline.clear(); live = false;
      seededAt.fill(Infinity); unseeded = n; age = 0; activityIn = 0;
    };

    // The server's world, for a signed-in page the Worker offers it to.
    const startServer = () => {
      stats.mode = "server";
      sim = copy = coming = null; heardCount = 0; clock = ranAt = NaN;
      frame = W.frame();
      timeline.clear(); live = false;
      link = BL.gameNet.open("island", "crew", {
        state: (msg) => {
          leads[heardCount++ % HEARD] = msg.now - performance.now();
          if (msg.s && msg.s.world) { coming = msg.s; stats.worlds++; }
        }
      });
    };
    // The server's time now. The message that came quickest says most nearly what it is. The clock moves by the real time
    // since it last ran, never the scene's `dt`, which the director caps at 0.1 s: under 10 fps the Oogas would walk slow
    // and then jump.
    const serverClock = () => {
      const now = performance.now(), step = ranAt === ranAt ? now - ranAt : 0;
      ranAt = now;
      let lead = -Infinity;
      for (let k = 0; k < heardCount && k < HEARD; k++) if (leads[k] > lead) lead = leads[k];
      const target = now + lead;
      if (!(Math.abs(target - clock) < SNAP_MS)) clock = target;
      else {
        clock += step;
        const err = target - clock, most = SLEW * step;
        clock += err > most ? most : err < -most ? -most : err;
      }
    };
    // Takes up the server's newest world. One whose own clock is not this copy's started afresh (its object lost it), so
    // what is kept of the old one goes.
    const takeUp = () => {
      const world = coming.world, began = coming.at - world.t * 1000;
      cast(world.oogas.map((o) => o[0]));
      if (Math.abs(began - epoch) > STEP_MS / 2) { timeline.clear(); live = false; }
      if (!copy) copy = SIM.create();
      copy.restore(world);
      copyAt = coming.at; epoch = began; coming = null;
    };
    // The copy's rows into the timeline, unless it already holds that moment (a world that came after the page had run
    // past where it stands).
    const keep = () => {
      const t = copy.t * 1000;
      if (timeline.newest > t - STEP_MS / 2) return;
      copy.motion(frame, 0); take(frame, t);
    };
    // Runs the copy up to the server's time, keeping only the last few steps: all the drawing needs after a catch-up.
    const runCopy = () => {
      serverClock();
      if (coming && (!copy || clock >= coming.at)) { takeUp(); keep(); }
      if (!copy || clock - copyAt > CATCH_UP_MS) return;
      const steps = Math.floor((clock - copyAt) / STEP_MS), kept = Math.min(steps, KEEP_STEPS);
      if (steps <= 0) return;
      copy.advance(steps - kept);
      for (let k = 0; k < kept; k++) { copy.advance(1); keep(); }
      copyAt += steps * STEP_MS;
    };
    const offered = () => {
      const id = net.state.me ? net.state.me.id : null;
      if (kickedAs !== null && id !== kickedAs) kickedAs = null;
      return !!BL.gameNet && BL.gameNet.offers("island") && id !== kickedAs;
    };
    // On every account change: signed out, the page runs the world itself from where the crew stands; signed in (or
    // in late, after a failed first look), it follows the server's.
    const reconcile = () => {
      const want = offered();
      if (want && !link) startServer();
      else if (!want && link) { link.close(); link = null; startLocal(); }
    };
    if (offered()) startServer(); else startLocal();
    const unsubscribe = net.subscribe(reconcile);
    // A local world's states and caves, as the page's own crew reads them (contributors.js `stateFor`, crew.js
    // `siteActive`, whose caves are the layout's in the same order), once a second. An Ooga the crew shows goes to the
    // world only once the crew has placed it, with where it stands (`place`), so the world takes it up from there
    // rather than beaming it; one the crew has not placed within `SEED_S` goes anyway.
    const activity = () => {
      const at = Date.now(), sites = crew.workSites || [];
      for (let i = 0; i < n; i++) {
        const cave = caves[i], state = contributors.stateFor(cave.contributor, at);
        if (seededAt[i] === Infinity) {
          const shows = state === "working" || state === "chilling", placed = cave.root.visible && !cave.bedTravel.mode;
          if (shows && !placed && age < SEED_S) continue;
          if (shows && placed) sim.place(cave.traits.name, cave.root.position.x, cave.root.position.z, cave.root.rotation.y);
          seededAt[i] = (sim.t + 2 * SIM.STEP) * 1000; unseeded--;
        }
        let mask = 0;
        for (let s = 0; s < sites.length; s++) if (crew.siteActive(cave, sites[s])) mask |= 1 << s;
        sim.setActivity(cave.traits.name, state, mask);
      }
      if (platform) sim.setPile(platform());
    };

    const unfollow = (cave) => {
      if (cave.follow) { cave.follow = null; cave.followAct = -1; }
    };
    /** Once a frame, before the crew's update: the world's rows into each Ooga's `follow` and `worldState`. */
    const update = (dt) => {
      // Kicked for good (another tab of this account took the world, or it is full): the page runs it itself from here,
      // as it would signed out, rather than holding the crew where the last frame left it.
      if (link && link.state === "refused") {
        stats.refused = link.refused; kickedAs = net.state.me ? net.state.me.id : null;
        link.close(); link = null; startLocal();
      }
      if (sim) {
        age += dt;
        // Every frame until each Ooga has gone to the world, then once a second.
        if ((activityIn -= dt) <= 0 || unseeded > 0) { activityIn = ACTIVITY_S; activity(); }
        const before = sim.t;
        sim.step(dt);
        if (sim.t !== before) { sim.motion(frame, 0); take(frame, sim.t * 1000); }
      }
      else if (heardCount) runCopy();
      // The world steps 20 times a second; drawn by `t` alone, every Ooga would stand still for frames and then jump.
      const at = sim ? sim.clock * 1000 - LOCAL_DELAY_MS : clock - epoch - LOCAL_DELAY_MS;
      if (!live || at !== at) return;
      if (Number.isNaN(timeline.sample(at, shown))) return;
      let followed = 0, readied = false;
      for (let i = 0; i < n; i++) {
        const cave = slots[i], o = i * WIDTH;
        if (!cave || !shown[o + 7] || sim && at < seededAt[i]) continue;
        const flags = shown[o + 7] - 1, act = flags & 7, state = STATES[flags >> 3 & 3], site = (flags >> 5) - 1;
        const plan = Math.round(shown[o + 5]) - 1;
        if (plan !== plans[i]) { plans[i] = plan; if (plan >= 0 && clankers) clankers.plan(cave, plan); }
        // One coming back from away has its own body before it takes the world's state: one Ooga at a time, while hidden.
        if (cave.standIn && state !== "away") {
          if (!readied) { readied = true; crew.readyBody(cave); }
          continue;
        }
        if (cave.worldState !== state) { cave.worldState = state; refresh = true; }
        const shows = act !== ACT.HIDDEN && (state === "working" || state === "chilling");
        if (!shows) { if (cave.follow) { unfollow(cave); refresh = true; } continue; }
        // Out of bed, or another state, first: the crew beams it to its routine, then it is followed.
        if (!cave.follow && (cave.state !== state || cave.bedTravel.mode)) { refresh = true; continue; }
        if (cave.state !== state) { cave.state = state; crew.refreshRosterRow(cave); }
        const f = cave.follow || (cave.follow = { x: 0, z: 0, heading: 0, act: 0, site: -1, aimAt: -1, clock: 0 });
        f.aimAt = shown[o + 6]; f.clock = at / 1000;
        f.x = shown[o + 1]; f.z = shown[o + 2]; f.heading = Math.atan2(shown[o + 4], shown[o + 3]); f.act = act; f.site = site;
        cave.root.visible = true;
        followed++;
      }
      stats.followed = followed;
      // At most every REFRESH_S: an Ooga the crew cannot place yet asks again then, not every frame.
      if ((refreshIn -= dt) <= 0 && refresh) { refresh = false; refreshIn = REFRESH_S; crew.refreshStates(true); }
    };
    const dispose = () => {
      unsubscribe();
      if (link) link.close();
      link = sim = copy = coming = null;
      for (const cave of caves) { unfollow(cave); cave.worldState = null; }
      crew.refreshStates(true);
    };
    return { update, dispose, stats, get live() { return live; }, get link() { return link; }, get sim() { return sim; }, get copy() { return copy; } };
  };

  BL.islandWorld = { enabled, create };
})();
