// FUD Island's runs as the server holds them (worker/src/games/keep.js): a party of 1 to `CONFIG.party` readies up on
// the lobby's marker and plays the stages of src/js/keep-fud-stages.js in order, in a row of rooms of its own (a
// slot, `SLOTS` at once), so parties never meet. Pure and loadable in Node (keep-fud-stages.js and keep-foes-sim.js),
// seeded (`mulberry32`), its clock the time it is stepped. Nothing of it is saved.
//
// Where everybody stands is each page's word (`step`'s `people`: `{ id, x, z, name }` in the halls' coordinates, for
// every player in the lobby or a run). A member not heard from for `CONFIG.away` s has left their run.
//
// The lobby: whoever stands on the marker, in the order they came, the first `CONFIG.party` the party and the rest
// told the marker is full (`over`); each says `ready`. Once the whole party is ready the count runs `CONFIG.countdown`
// s and the run starts in the lowest free slot, or waits for one (`wait`). Stepping off, or anyone on the marker not
// ready, calls it off.
//
// A run: its members, their levels as it started (`level`, its enemies': `enemyLevel(partyLevel(levels))`), how many
// it started with (`size`, which fixes its multiplier whoever leaves) and the stage it is in, which is in one of
// `STATE`:
//   `enter`   until every member stands in the stage's room (`CONFIG.arrive` s at most), then `CONFIG.setup` s;
//   `play`    its script runs (keep-fud-stages.js) and its enemies (keep-foes-sim.js, one sim a stage of a run, in the
//             halls' coordinates) come for the members still standing;
//   `pass`    the script is done, the enemies are gone and the stage's experience is said (`pass`); the gathering
//             circle fills while every member stands in it, and empties otherwise;
//   `open`    the circle is full and the exit open: each member's page says `through` as it walks into the doorway,
//             and once all have the next stage begins (`enter`), or after the last the run is `done`;
//   `failed`  every member was frozen at once (`wipe`) or the stage's own limit ran out (`time`): each answers
//             `retry` or `leave`, and the stage starts again, whole, once all who remain have asked to or after
//             `CONFIG.retry` s (`restart`: everyone unfrozen, back at its entry at full health);
//   `done`    the last stage is behind them: `done` says the run's experience, and `CONFIG.done` s later the run is
//             gone and its slot free. (The reward chamber and the Galleon's unlock hang here: `finish`.)
// A member whose health runs out in `play` says `down` and is frozen where they stand; a teammate still standing
// holds `revive` on them, which counts only within `CONFIG.revive.r` of that spot and frees them after
// `CONFIG.revive.hold` s (`revive`, with the share of their health they are back with). Outside `play` nothing
// freezes anyone: their page puts their health back itself.
//
// Events, a ring a run, each `[seq, kind, ...]`: `start` slot level size · `stage` n · `play` n · `wave` i of ·
// `obit` count of · `tomb` tile at (the stage clock, `t`, it lands at) · `pass` n xp · `open` n · `down` id ·
// `revive` id by health · `fail` n reason · `restart` n · `left` id · `done` xp. The enemies' own events are the
// sim's (`home` as one comes up, `shot` for a gravedigger's thrown dirt, `die` naming whose blow it was).
//
// `create({ seed, seq })`, then `step(dt, people, levelOf)` (`levelOf(id)`: a player's level), `ready(id, on)`,
// `down(id)`, `revive(by, id, on)`, `through(id)`, `retry(id)`, `leave(id)`, `hit(id, f, n, mine, push, dx, dz,
// hold, ash)`, `active()`, and what the pages get:
//   `lobby()`      { on: [[id, ready, name]], over: [id], count (s left, -1 while not counting), free, wait }
//   `runState(id)` the run `id` is a member of and no other, or null:
//     { id, slot, n, state, t, left (s: of the setup, of a failed stage's wait, of a finished run), level, size,
//       gather (0 to 1), count: [done, of] (waves begun, or obituaries survived), cap (s left of an obituary, else 0),
//       who: [[id, name, frozen, circle, through, retry, away, revive (0 to 1)]],
//       foes: [[kind, level]] (the stage's enemies, each one's index its `f`), rows (the sim's, while in `play`),
//       fev (the sim's latest events), ev (the run's) }
(() => {
  "use strict";
  const scope = typeof window !== "undefined" ? window : globalThis;
  const BL = scope.BL = scope.BL || {};
  const F = BL.keepFudStages, SIM = BL.keepFoesSim;
  const { CONFIG, STAGES, LOBBY, SLOTS, FLOOR, LEVELS } = F;
  const mulberry32 = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  const STATE = { enter: 0, play: 1, pass: 2, open: 3, failed: 4, done: 5 }, EVENTS = 32;
  // How far outside a thing an enemy's way round it passes, and how near it a mark may stand before it is gone
  // straight for.
  const ROUND = 0.5;

  /** A party's level from its members': `CONFIG.blend` of their average and their highest. */
  const partyLevel = (levels) => {
    let sum = 0, top = 0;
    for (const l of levels) { sum += l; if (l > top) top = l; }
    return levels.length ? CONFIG.blend[0] * sum / levels.length + CONFIG.blend[1] * top : 1;
  };
  /** The level of the enemies a party of that level meets. */
  const enemyLevel = (level) => clamp(Math.round(level), CONFIG.levels[0], CONFIG.levels[1]);
  /** What a party of `size` multiplies counts and rates by. */
  const multiplier = (size) => CONFIG.size[clamp(size, 1, CONFIG.size.length) - 1];

  // A stage's room as its enemies meet it, about `ox` in the halls: inside its walls, off its pillars and graves, on
  // its floor, and round whatever stands between one and its mark.
  const worldOf = (stage, ox) => {
    const R = stage.room, hw = R.w / 2, hd = R.d / 2, solids = stage.solids;
    const reach = (s) => s.r !== undefined ? s.r : Math.hypot(s.w, s.d) / 2;
    const inside = (x, z, r) => {
      if (x < -hw + r || x > hw - r || z < -hd + r || z > hd - r) return false;
      for (const s of solids) {
        if (s.r !== undefined) { if (Math.hypot(x - s.x, z - s.z) < s.r + r) return false; }
        else if (Math.abs(x - s.x) < s.w / 2 + r && Math.abs(z - s.z) < s.d / 2 + r) return false;
      }
      return true;
    };
    return {
      awake: true, bury: CONFIG.bury, inside,
      walk: (ax, az, bx, bz, feet, r) => inside(bx - ox, bz, r),
      ground: () => FLOOR,
      // The way from a to b: past the nearest thing the straight line would cross, on the side the line passes it.
      route: (ax, az, bx, bz, r, out) => {
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 1e-3) return;
        const ux = dx / len, uz = dz / len;
        let best = len, bs = null, bside = 1, bR = 0;
        for (const s of solids) {
          const cx = s.x + ox - ax, cz = s.z - az, R2 = reach(s) + r + 0.3, along = cx * ux + cz * uz, side = cx * uz - cz * ux;
          if (along <= 0 || along >= best || Math.abs(side) >= R2) continue;
          // One it already leans on is slid round, and a mark standing by one is gone straight for.
          if (Math.hypot(cx, cz) < R2 || Math.hypot(bx - s.x - ox, bz - s.z) < R2 + ROUND) continue;
          best = along; bs = s; bside = side >= 0 ? -1 : 1; bR = R2;
        }
        if (!bs) return;
        out.x = bs.x + ox + uz * bside * (bR + ROUND); out.z = bs.z - ux * bside * (bR + ROUND);
      }
    };
  };

  const create = ({ seed = 1, seq: from = 0 } = {}) => {
    const rand = mulberry32(seed);
    let seq = from, fseq = from, runId = 0, count = 0, waiting = false;
    // The lobby: id → { id, name, ready, seen }, in the order they stepped on. The runs, one a slot, and whose is whose.
    const lobby = new Map(), runs = new Array(SLOTS).fill(null), inRun = new Map(), at = new Map();
    const say = (run, e) => { e.unshift(++seq); run.events.push(e); if (run.events.length > EVENTS) run.events.shift(); };
    const freeSlot = () => runs.indexOf(null);

    // ---------- a stage ----------
    // The stage's enemies, all of them, each waiting (`off`) for its wave: `scaled` by the run's multiplier, stood at
    // the stage's posts in turn, a little off one already taken, facing the room's middle.
    const scaled = (n, run) => Math.max(1, Math.round(n * run.mult));
    const postsFor = (run, stage, world) => {
      const list = [], S = stage.script, lv = LEVELS[run.level];
      const put = (kind, wave) => {
        const A = SIM.AI[kind], spot = stage.posts[list.length % stage.posts.length], lap = Math.floor(list.length / stage.posts.length);
        let x = spot.x, z = spot.z;
        for (let i = 0; lap > 0 && i < 8; i++) {
          const a = rand() * Math.PI * 2, d = 0.8 + lap * 0.5, nx = spot.x + Math.cos(a) * d, nz = spot.z + Math.sin(a) * d;
          if (world.inside(nx, nz, A.r)) { x = nx; z = nz; break; }
        }
        list.push({ kind, chase: "all", lazy: false, off: true, wave, post: { x: run.ox + x, z, y: FLOOR, yaw: Math.atan2(-x, -z) },
          spec: { level: run.level, hp: lv.hp * (A.tough || 1), blow: lv.blow + (A.hard || 0), respawn: Infinity } });
      };
      if (S.kind === "waves") S.waves.forEach((w, i) => { for (const kind of Object.keys(w)) { const n = kind === "chairman" ? w[kind] : scaled(w[kind], run); for (let j = 0; j < n; j++) put(kind, i); } });
      else S.waves.forEach((n, i) => { for (let j = scaled(n, run); j > 0; j--) put("gravedigger", i); });
      return list;
    };
    // A stage begun, or begun again: the room empty, its enemies waiting, everyone on their feet.
    const stageStart = (run, n, again) => {
      if (run.foes) fseq = Math.max(fseq, run.foes.seq);
      const stage = STAGES[n];
      run.n = n; run.state = STATE.enter; run.t = 0; run.wait = 0; run.setup = 0; run.gather = 0; run.left = 0;
      run.ox = F.originX(run.slot, n); run.world = worldOf(stage, run.ox);
      run.posts = postsFor(run, stage, run.world);
      run.list = run.posts.map((q) => [q.kind, q.spec.level]);
      run.foes = SIM.create({ seed: ((rand() * 0x7fffffff) | 0) || 1, seq: fseq, posts: run.posts, world: run.world });
      run.sc = { wave: -1, rest: 0, t: 0, done: 0, tomb: 0 };
      run.holds.clear();
      for (const m of run.members) { m.frozen = false; m.circle = false; m.through = false; m.retry = false; }
      say(run, [again ? "restart" : "stage", n]);
    };
    // How many of wave `i` still stand.
    const standing = (run, i) => { let n = 0; for (let f = 0; f < run.posts.length; f++) if (run.posts[f].wave === i && run.foes.foes[f].dead < 0) n++; return n; };
    const wake = (run, i) => { for (let f = 0; f < run.posts.length; f++) if (run.posts[f].wave === i) run.foes.wake(f); };
    const pass = (run) => {
      run.state = STATE.pass; run.gather = 0; run.holds.clear();
      say(run, ["pass", run.n, STAGES[run.n].xp]);
    };
    const fail = (run, reason) => {
      run.state = STATE.failed; run.left = CONFIG.retry; run.holds.clear();
      for (const m of run.members) m.retry = false;
      say(run, ["fail", run.n, reason]);
    };
    // The scripts (keep-fud-stages.js): a stage's rules while it is played.
    const SCRIPTS = {
      // Wave after wave, each `gap` s after the last is down; the last one down passes it.
      waves(run, S, dt) {
        const sc = run.sc;
        if (sc.wave >= 0 && standing(run, sc.wave) > 0) return;
        if (sc.wave === S.waves.length - 1) { pass(run); return; }
        if (sc.wave >= 0 && (sc.rest += dt) < S.gap) return;
        sc.wave++; sc.rest = 0;
        wake(run, sc.wave);
        say(run, ["wave", sc.wave + 1, S.waves.length]);
      },
      // An obituary a wave: over once its gravediggers are down or its time is up, and survived; tombstones fall
      // while one runs.
      obits(run, S, dt) {
        const sc = run.sc;
        if (sc.wave < 0 || sc.rest > 0) {
          if (sc.wave >= 0 && (sc.rest -= dt) > 0) return;
          sc.wave++; sc.rest = 0; sc.t = 0; sc.tomb = S.tomb.every[0] / run.mult;
          wake(run, sc.wave);
          say(run, ["wave", sc.wave + 1, S.of]);
          return;
        }
        sc.t += dt;
        if ((sc.tomb -= dt) <= 0) {
          const T = S.tiles, alive = run.alive;
          sc.tomb = (S.tomb.every[0] + rand() * (S.tomb.every[1] - S.tomb.every[0])) / run.mult;
          let tile = Math.floor(rand() * T.nx * T.nz);
          if (alive.length && rand() < S.tomb.aim) {
            const p = alive[Math.floor(rand() * alive.length)];
            tile = clamp(Math.floor((p.x - run.ox - T.x0) / T.size), 0, T.nx - 1) + clamp(Math.floor((p.z - T.z0) / T.size), 0, T.nz - 1) * T.nx;
          }
          say(run, ["tomb", tile, r1(run.t + S.tomb.warn)]);
        }
        if (standing(run, sc.wave) > 0 && sc.t < S.cap) return;
        sc.done++;
        say(run, ["obit", sc.done, S.of]);
        if (sc.done >= S.of) pass(run); else sc.rest = S.gap;
      }
    };

    // ---------- a run ----------
    const end = (run) => {
      if (run.foes) fseq = Math.max(fseq, run.foes.seq);
      runs[run.slot] = null;
      for (const m of run.members) inRun.delete(m.id);
      run.members.length = 0;
    };
    // The last stage is behind them. The reward chamber and the Galleon's unlock go here, before the run is let go.
    const finish = (run) => {
      run.state = STATE.done; run.left = CONFIG.done;
      say(run, ["done", CONFIG.runXp]);
    };
    const drop = (run, m) => {
      run.members.splice(run.members.indexOf(m), 1);
      inRun.delete(m.id);
      run.holds.delete(m.id);
      for (const [by, h] of run.holds) if (h.id === m.id) run.holds.delete(by);
      say(run, ["left", m.id]);
    };
    const begin = (party, slot, levelOf) => {
      const levels = party.map((p) => clamp(Math.round(levelOf ? levelOf(p.id) || 1 : 1), 1, 99));
      const run = { id: ++runId, slot, n: 0, state: STATE.enter, t: 0, wait: 0, setup: 0, gather: 0, left: 0, ox: 0, world: null, posts: null, list: null, foes: null, sc: null,
        level: enemyLevel(partyLevel(levels)), size: party.length, mult: multiplier(party.length), events: [], holds: new Map(), alive: [],
        members: party.map((p, i) => ({ id: p.id, name: p.name, lv: levels[i], x: 0, z: 0, away: 0, frozen: false, fx: 0, fz: 0, circle: false, through: false, retry: false, mark: { id: p.id, x: 0, y: FLOOR, z: 0 } })) };
      runs[slot] = run;
      for (const p of party) { lobby.delete(p.id); inRun.set(p.id, run); }
      say(run, ["start", slot, run.level, run.size]);
      stageStart(run, 0, false);
    };
    const member = (run, id) => { for (const m of run.members) if (m.id === id) return m; return null; };
    const everyone = (run, test) => { for (const m of run.members) if (!test(m)) return false; return true; };
    const isFrozen = (m) => m.frozen, isThrough = (m) => m.through, asked = (m) => m.retry;
    const runStep = (run, dt) => {
      const stage = STAGES[run.n], R = stage.room;
      run.t += dt;
      for (const m of run.members) {
        const q = at.get(m.id);
        if (q) { m.x = q.x; m.z = q.z; m.away = 0; if (q.name) m.name = q.name; } else m.away += dt;
      }
      for (let i = run.members.length - 1; i >= 0; i--) if (run.members[i].away >= CONFIG.away) drop(run, run.members[i]);
      if (!run.members.length) { end(run); return; }
      if (run.state === STATE.done) { if ((run.left -= dt) <= 0) end(run); return; }
      if (run.state === STATE.failed) { if ((run.left -= dt) <= 0 || everyone(run, asked)) stageStart(run, run.n, true); return; }
      // The revives held: each runs only while its holder stands by the one they free.
      for (const [by, h] of run.holds) {
        const a = member(run, by), b = member(run, h.id);
        if (!a || !b || a.frozen || !b.frozen) { run.holds.delete(by); continue; }
        if (a.away > CONFIG.absent || Math.hypot(a.x - b.fx, a.z - b.fz) > CONFIG.revive.r) { h.t = 0; continue; }
        if ((h.t += dt) < CONFIG.revive.hold) continue;
        b.frozen = false;
        run.holds.delete(by);
        say(run, ["revive", b.id, by, CONFIG.revive.health]);
      }
      if (run.state === STATE.enter) {
        let here = true;
        for (const m of run.members) if (Math.abs(m.x - run.ox) > R.w / 2 || Math.abs(m.z) > R.d / 2) { here = false; break; }
        run.wait += dt;
        if (!here && run.wait < CONFIG.arrive) { run.setup = 0; return; }
        if ((run.setup += dt) < CONFIG.setup) return;
        run.state = STATE.play; run.playAt = run.t;
        say(run, ["play", run.n]);
        return;
      }
      if (run.state === STATE.play) {
        run.alive.length = 0;
        for (const m of run.members) if (!m.frozen && m.away <= CONFIG.absent) { m.mark.x = m.x; m.mark.z = m.z; run.alive.push(m.mark); }
        run.foes.step(dt, run.alive);
        SCRIPTS[stage.script.kind](run, stage.script, dt);
        if (run.state !== STATE.play) return;
        if (everyone(run, isFrozen)) fail(run, "wipe");
        else if (stage.script.limit && run.t - run.playAt >= stage.script.limit) fail(run, "time");
        return;
      }
      if (run.state === STATE.pass) {
        const C = stage.circle;
        let all = true;
        for (const m of run.members) { m.circle = !m.frozen && m.away <= CONFIG.absent && Math.hypot(m.x - run.ox - C.x, m.z - C.z) <= C.r; if (!m.circle) all = false; }
        run.gather = all ? run.gather + dt : Math.max(0, run.gather - dt * CONFIG.drain);
        if (run.gather < CONFIG.gather) return;
        run.gather = CONFIG.gather; run.state = STATE.open;
        say(run, ["open", run.n]);
        return;
      }
      // Open: on once everyone still in the run is through the doorway.
      if (everyone(run, isThrough)) { if (run.n + 1 < STAGES.length) stageStart(run, run.n + 1, false); else finish(run); }
    };

    // ---------- the lobby ----------
    const onMarker = (q) => Math.hypot(q.x - LOBBY.x - LOBBY.marker.x, q.z - LOBBY.z - LOBBY.marker.z) <= LOBBY.marker.r;
    const party = () => { const out = []; for (const p of lobby.values()) { if (out.length >= CONFIG.party) break; out.push(p); } return out; };
    const lobbyStep = (dt, people, levelOf) => {
      for (const p of lobby.values()) p.seen = false;
      for (const q of people) {
        if (inRun.has(q.id) || !onMarker(q)) continue;
        let p = lobby.get(q.id);
        if (!p) { p = { id: q.id, name: q.name || "", ready: false, seen: true }; lobby.set(q.id, p); }
        p.seen = true;
        if (q.name) p.name = q.name;
      }
      for (const [id, p] of lobby) if (!p.seen) lobby.delete(id);
      if (!lobby.size) { count = 0; waiting = false; return; }
      let n = 0, ready = true;
      for (const p of lobby.values()) { if (n++ >= CONFIG.party) break; if (!p.ready) { ready = false; break; } }
      if (!ready) { count = 0; waiting = false; return; }
      if ((count += dt) < CONFIG.countdown) return;
      const slot = freeSlot();
      if (slot < 0) { waiting = true; return; }
      count = 0; waiting = false;
      begin(party(), slot, levelOf);
    };

    return {
      get seq() { return seq; },
      runs,
      /** Everything runs `dt` s on. `people`: `{ id, x, z, name }` for every player in the lobby or a run. */
      step(dt, people, levelOf) {
        at.clear();
        for (const q of people) at.set(q.id, q);
        for (const run of runs) if (run) runStep(run, dt);
        lobbyStep(dt, people, levelOf);
      },
      /** One of the party on the marker says they are ready, or not. */
      ready(id, on) {
        const p = lobby.get(id);
        if (!p || p.ready === !!on) return false;
        let n = 0;
        for (const o of lobby.values()) { if (n++ >= CONFIG.party) return false; if (o === p) break; }
        p.ready = !!on;
        return true;
      },
      /** A member's health ran out, in play: frozen where they stand. */
      down(id) {
        const run = inRun.get(id), m = run && run.state === STATE.play ? member(run, id) : null;
        if (!m || m.frozen) return false;
        m.frozen = true; m.fx = m.x; m.fz = m.z;
        run.holds.delete(id);
        say(run, ["down", id]);
        return true;
      },
      /** A member still standing holds a revive on a frozen teammate (`on`), or lets it go. */
      revive(by, id, on) {
        const run = inRun.get(by);
        if (!run || inRun.get(id) !== run) return false;
        if (!on) return run.holds.delete(by);
        const a = member(run, by), b = member(run, id);
        if (!a || !b || a.frozen || !b.frozen) return false;
        const h = run.holds.get(by);
        if (!h || h.id !== id) run.holds.set(by, { id, t: 0 });
        return true;
      },
      /** A member's page says they have walked into the open exit's doorway. */
      through(id) {
        const run = inRun.get(id), m = run && run.state === STATE.open ? member(run, id) : null;
        if (!m || m.through) return false;
        m.through = true;
        return true;
      },
      /** A member asks for the failed stage again. */
      retry(id) {
        const run = inRun.get(id), m = run && run.state === STATE.failed ? member(run, id) : null;
        if (!m || m.retry) return false;
        m.retry = true;
        return true;
      },
      /** A member leaves their run, or steps out of the lobby's list: the rest go on without them. */
      leave(id) {
        const run = inRun.get(id);
        if (!run) return lobby.delete(id);
        drop(run, member(run, id));
        if (!run.members.length) end(run);
        return true;
      },
      /** A member's blow on enemy `f` of their run's stage (`mine`: theirs to be credited with). */
      hit(id, f, n, mine, push, dx, dz, hold, ash) {
        const run = inRun.get(id), m = run && run.state === STATE.play ? member(run, id) : null;
        if (!m || m.frozen) return false;
        return run.foes.hurt(f, n, mine ? id : 0, push, dx, dz, hold, ash);
      },
      runOf: (id) => inRun.get(id) || null,
      /** Whether anything here needs stepping: a run under way, or somebody on the marker. */
      active: () => lobby.size > 0 || inRun.size > 0,
      /** The lobby, for everyone. */
      lobby() {
        const on = [], over = [];
        let ready = lobby.size > 0, free = 0;
        for (const p of lobby.values()) { if (on.length < CONFIG.party) { on.push([p.id, p.ready ? 1 : 0, p.name]); if (!p.ready) ready = false; } else over.push(p.id); }
        for (const r of runs) if (!r) free++;
        return { on, over, count: ready ? r1(Math.max(0, CONFIG.countdown - count)) : -1, free, wait: waiting ? 1 : 0 };
      },
      /** The run `id` is in, as its members' pages get it, or null. */
      runState(id) {
        const run = inRun.get(id);
        if (!run) return null;
        const S = STAGES[run.n].script, sc = run.sc, play = run.state === STATE.play;
        return {
          id: run.id, slot: run.slot, n: run.n, state: run.state, t: r1(run.t), level: run.level, size: run.size,
          left: r1(run.state === STATE.enter ? CONFIG.setup - run.setup : run.state === STATE.failed || run.state === STATE.done ? Math.max(0, run.left) : 0),
          gather: r2(run.gather / CONFIG.gather),
          count: S.kind === "obits" ? [sc.done, S.of] : [sc.wave + 1, S.waves.length],
          cap: S.kind === "obits" && play && sc.wave >= 0 && sc.rest <= 0 ? r1(Math.max(0, S.cap - sc.t)) : 0,
          who: run.members.map((m) => {
            let rev = 0;
            if (m.frozen) for (const h of run.holds.values()) if (h.id === m.id && h.t > rev) rev = h.t;
            return [m.id, m.name, m.frozen ? 1 : 0, m.circle ? 1 : 0, m.through ? 1 : 0, m.retry ? 1 : 0, m.away > CONFIG.absent ? 1 : 0, r2(rev / CONFIG.revive.hold)];
          }),
          foes: run.list, rows: play ? run.foes.rows() : [], fev: run.foes.events.slice(-24), ev: run.events.slice(-24)
        };
      }
    };
  };

  BL.keepFud = { create, STATE, partyLevel, enemyLevel, multiplier, worldOf };
})();
