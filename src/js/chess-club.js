// The Gambit Cave's club: nine regulars, invented Oogas under a name no GitHub login can hold (`<id>/gambit-cave`), so
// none is ever registered in `BL.characters` or joins the roster. They play at the practice tables at a human pace
// (`thinkTime`), against each other or against the visitor, who finds them sitting at a table waiting for a game.
// After a game a regular wanders the balcony a while, watching the games under way at the tables and in the pit, then
// sits down to play one who waits or to wait itself. They keep to the balcony (the floor at 0), routed over a lattice
// searched by A* as the Ember Den's crowd is (`poker-crowd.js`), give way to the visitor and other players, and are
// nobody's walk block. Each page has its own club; nothing of it is sent. Nothing allocates a frame but the searches'
// own `chessCpu.create`, one a regular's move.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene;
  const TAG = "/gambit-cave";
  // id, the name shown, how long it thinks against the others (a share of `thinkTime`'s) and how deep it searches.
  const REGULARS = [["flint", "Grandmaster Flint", 1.25, 3], ["pebble", "Pebble", 0.7, 2], ["ochre", "Ochre", 1, 3],
    ["basalt", "Old Basalt", 1.4, 3], ["moss", "Moss", 0.85, 2], ["tusk", "Tusk", 0.9, 2], ["ember", "Ember", 0.75, 3],
    ["quartz", "Quartz", 1.1, 3], ["fern", "Fern", 0.95, 2]];
  const LINES = {
    hello: ["Fancy a game?", "Sit down, I'll go easy.", "Pick a side!", "Care for a game?"],
    start: ["Good luck.", "Let's play.", "Your move.", "Ooga!"],
    win: ["Checkmate. Good game!", "Good game!", "Ha! Well fought.", "That's the game."],
    lose: ["Well played.", "You got me.", "Good game.", "Ugh. Again sometime?"],
    draw: ["A draw, then.", "Nobody wins today.", "Fair enough. Draw."]
  };

  // ---- the lattice ----
  // Half-metre cells over the cave, open where a regular half a metre round may stand on the balcony (`stand`); 8-way
  // A* with no corner cutting, pulled taut into at most WAYPOINTS waypoints along lines whose every sample lies among
  // open cells (`lineOpen`), and the last leg to a spot off the lattice walked by `clear` itself.
  const CELL = 0.5, NEAR = 3, WAYPOINTS = 24, OPEN_R = 0.5, LEG_R = 0.35, STEP_R = 0.3, SAMPLE = 0.25;
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
  const router = (stand, clear, X0, Z0, GW, GH) => {
    const GN = GW * GH, cellX = c => X0 + (c % GW + 0.5) * CELL, cellZ = c => Z0 + (Math.floor(c / GW) + 0.5) * CELL;
    const open = new Uint8Array(GN), cost = new Float32Array(GN), from = new Int32Array(GN), seen = new Uint32Array(GN), done = new Uint32Array(GN);
    const trail = new Int32Array(GN), heap = new Int32Array(GN * 3), f = new Float32Array(GN * 3);
    let search = 0, heapN = 0;
    for (let c = 0; c < GN; c++) open[c] = stand(cellX(c), cellZ(c), OPEN_R) ? 1 : 0;
    // A line among open cells: each sample's surrounding cell centres are open (only those it does not sit square on).
    const openAt = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && open[j * GW + i] === 1;
    const lineOpen = (ax, az, bx, bz) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SAMPLE));
      for (let k = 1; k <= n; k++) {
        const fi = (ax + (bx - ax) * k / n - X0) / CELL - 0.5, fj = (az + (bz - az) * k / n - Z0) / CELL - 0.5;
        const i = Math.floor(fi), j = Math.floor(fj), wi = fi - i > 1e-6, wj = fj - j > 1e-6;
        if (!openAt(i, j) || wi && !openAt(i + 1, j) || wj && !openAt(i, j + 1) || wi && wj && !openAt(i + 1, j + 1)) return false;
      }
      return true;
    };
    const nearOpen = (x, z) => {
      const i0 = Math.floor((x - X0) / CELL), j0 = Math.floor((z - Z0) / CELL);
      let best = -1, bestD = (NEAR * CELL) ** 2;
      for (let j = j0 - NEAR; j <= j0 + NEAR; j++) for (let i = i0 - NEAR; i <= i0 + NEAR; i++) {
        if (i < 0 || j < 0 || i >= GW || j >= GH || !open[j * GW + i]) continue;
        const c = j * GW + i, d = (cellX(c) - x) ** 2 + (cellZ(c) - z) ** 2;
        if (d <= bestD) { bestD = d; best = c; }
      }
      return best;
    };
    const heapPush = (c, v) => {
      let k = heapN++;
      while (k > 0) { const up = (k - 1) >> 1; if (f[up] <= v) break; heap[k] = heap[up]; f[k] = f[up]; k = up; }
      heap[k] = c; f[k] = v;
    };
    const heapPop = () => {
      const top = heap[0], last = heap[--heapN], lf = f[heapN];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heapN) break;
        if (c + 1 < heapN && f[c + 1] < f[c]) c++;
        if (f[c] >= lf) break;
        heap[k] = heap[c]; f[k] = f[c]; k = c;
      }
      heap[k] = last; f[k] = lf;
      return top;
    };
    const findPath = (s, t) => {
      const id = ++search, ti = t % GW, tj = Math.floor(t / GW), cap = heap.length - 8;
      heapN = 0; seen[s] = id; cost[s] = 0; from[s] = -1;
      heapPush(s, 0);
      while (heapN > 0) {
        const c = heapPop();
        if (done[c] === id) continue;
        done[c] = id;
        if (c === t) return true;
        const ci = c % GW, cj = Math.floor(c / GW);
        for (let k = 0; k < 8; k++) {
          const ni = ci + DI[k], nj = cj + DJ[k];
          if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
          const nc = nj * GW + ni, g = cost[c] + DC[k];
          if (done[nc] === id || (seen[nc] === id && cost[nc] <= g) || !open[nc]) continue;
          if (k >= 4 && (!open[cj * GW + ni] || !open[nj * GW + ci])) continue;
          seen[nc] = id; cost[nc] = g; from[nc] = c;
          const di = Math.abs(ni - ti), dj = Math.abs(nj - tj);
          if (heapN < cap) heapPush(nc, g + Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj));
        }
      }
      return false;
    };
    const find = (ax, az, bx, bz, out) => {
      const s = nearOpen(ax, az), t = nearOpen(bx, bz);
      if (s < 0 || t < 0 || !findPath(s, t)) return 0;
      let n = 0;
      for (let c = t; c !== -1; c = from[c]) trail[n++] = c;
      let w = 0, at = n - 1, px = ax, pz = az;
      while (at >= 0 && w < WAYPOINTS) {
        let far = -1;
        for (let m = at; m >= 0; m--) {
          if (lineOpen(px, pz, cellX(trail[m]), cellZ(trail[m]))) far = m;
          else if (far >= 0) break;
        }
        if (far < 0) far = at;
        px = cellX(trail[far]); pz = cellZ(trail[far]);
        out[w * 2] = px; out[w * 2 + 1] = pz; w++;
        at = far - 1;
      }
      if (at < 0 && w < WAYPOINTS && (px !== bx || pz !== bz) && clear(px, pz, bx, bz, LEG_R)) { out[w * 2] = bx; out[w * 2 + 1] = bz; w++; }
      return w;
    };
    const ends = (x, z) => { const c = nearOpen(x, z); return c >= 0 && clear(cellX(c), cellZ(c), x, z, LEG_R); };
    return { find, ends };
  };

  // ---- a human's pace ----
  // Seconds a regular takes over the move at `ply` of its game: quick through the opening, longer in the middlegame
  // with now and then a long think, quicker again in the ending; `pace` its own share of all of it.
  const thinkTime = (pace, ply, rand) => {
    const n = ply >> 1;
    let t = n < 4 ? 1.2 + rand() * 2.6 : n < 14 ? 3 + rand() * rand() * 16 : n < 30 ? 2.5 + rand() * rand() * 12 : 1.8 + rand() * 6;
    if (n >= 6 && rand() < 0.1) t += 10 + rand() * 18;
    return t * pace;
  };
  // Material in pawns, white's less black's, from a board of signed piece types (1 pawn ... 6 king).
  const WORTH = [0, 1, 3, 3, 5, 9, 0];
  const material = board => { let m = 0; for (let i = 0; i < 64; i++) { const p = board[i]; m += p > 0 ? WORTH[p] : -WORTH[-p]; } return m; };

  // ---- the club ----
  const SPEED = 1.25, TURN = 4, STRIDE = 6.5, LOOK = 1.1, WAIT = 1.5, REACH = 0.6, SIT_BLEND = 0.5, SIT_LEGS = -1.35, SIT_LIFT = 0.06;
  const SAY = 2.6, TALK = 3, BUBBLES = 2, HELLO_R = 3.2, HELLO_EVERY = 40, SEARCH_MS = 2, MAX_PLIES = 200, REMATCH = 14;
  const TAU = Math.PI * 2, turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  // `others()` the bodies regulars give way to ({ x, z, radius }); `visitor()` where the
  // visitor's Ooga stands, or null; `gallery` the tables, painted through its `paint`. `hold` keeps a table for a game
  // of the visitor's brought back from an earlier visit ({ table, bot, side }: the regular it was played against, by
  // id, sat across from the visitor's `side` again), out of the opening deal.
  const create = ({ root, fx, others, visitor, gallery, hold = null }) => {
    const CM = BL.chessModels, G = BL.chessGallery, SIM = BL.chessSim, Cr = BL.crew, GAIT = Cr.GAIT, Mth = BL.math;
    // The balcony's floor alone, short of the mirror: never the stair or the pit.
    const stand = (x, z, r) => CM.groundAt(x, z) === 0 && z < CM.PORTAL_Z - 1.5 && CM.standable(x, z, 0, r);
    const clear = (ax, az, bx, bz, r) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SAMPLE));
      for (let k = 1; k <= n; k++) if (!stand(ax + (bx - ax) * k / n, az + (bz - az) * k / n, r)) return false;
      return true;
    };
    const X0 = -CM.HALF_X, Z0 = CM.FRONT_Z, paths = router(stand, clear, X0, Z0, Math.ceil(2 * CM.HALF_X / CELL), Math.ceil((CM.REAR_WALL_Z - CM.FRONT_Z) / CELL));
    const rand = Mth.mulberry32(Mth.fnv1a("gambit-cave") ^ (Date.now() & 0xffff));
    const at = { x: 0, z: 0 };
    // The tables: each chair's sitting place and the spot beside it a route ends at, and the spots to watch it from.
    const tables = G.TABLES.map((t, index) => {
      const seats = [0, 1].map((k) => {
        const lz = k ? -G.CHAIR : G.CHAIR;
        G.toWorld(t, 0, lz, at);
        const seat = { table: index, k, x: at.x, z: at.z, yaw: t.yaw + (k ? 0 : Math.PI), ax: at.x, az: at.z };
        for (const lx of [1.25, -1.25]) { G.toWorld(t, lx, lz, at); if (stand(at.x, at.z, LEG_R) && paths.ends(at.x, at.z)) { seat.ax = at.x; seat.az = at.z; break; } }
        return seat;
      });
      const watch = [];
      for (const lx of [2.25, -2.25]) for (const lz of [0.8, -0.8]) {
        G.toWorld(t, lx, lz, at);
        if (stand(at.x, at.z, LEG_R) && paths.ends(at.x, at.z)) watch.push({ x: at.x, z: at.z, yaw: Math.atan2(t.x - at.x, t.z - at.z), table: index, taken: null });
      }
      return { index, seats, watch, sat: [null, null], visitor: false, game: null, over: 0, rematch: 0 };
    });
    // Where the board in the pit is watched from: along the balcony's rails, looking in.
    const rails = [];
    const rail = (x, z) => { if (stand(x, z, LEG_R) && paths.ends(x, z)) rails.push({ x, z, yaw: Math.atan2(-x, -z), table: -1, taken: null }); };
    for (const x of [-11, -7, 7, 11]) rail(x, CM.PIT.near + 0.95);
    for (const z of [-13, 0, 13]) { rail(-(CM.PIT.x + 0.95), z); rail(CM.PIT.x + 0.95, z); }
    for (const x of [-11, 0, 11]) rail(x, CM.PIT.far - 0.95);
    for (const r of rails) r.yaw = Math.abs(r.x) > CM.PIT.x ? (r.x > 0 ? -Math.PI / 2 : Math.PI / 2) : r.z > 0 ? Math.PI : 0;

    const members = REGULARS.map(([id, display, pace, depth], index) => {
      const traits = { ...BL.contributors.traitsFor(id + TAG), display };
      const model = BL.models.caveman(traits), p = model.parts;
      for (const name of ["gun", "club", "snack", "jetpack", "jetFlame"]) if (p[name]) p[name].visible = false;
      S.addChild(root, model.root);
      return {
        id, display, pace, depth, index, traits, root: model.root, parts: p, baseY: model.root.position.y, armRZ: p.armR.rotation.z, armLZ: p.armL.rotation.z,
        rand: Mth.mulberry32(Mth.fnv1a(id) ^ index), x: 0, z: 0, yaw: 0, want: 0, bodyRadius: 0.4,
        state: "idle", clock: 0, phase: 0, route: new Float32Array(WAYPOINTS * 2), n: 0, i: 0, tx: 0, tz: 0, pending: false, stuck: 0,
        gait: 0, gaitPhase: 0, gaitMix: 0, closeSide: 0, closeBack: false,
        // What it is about: `plan` (wander, seek, play), the seat it holds or heads for, the spot it watches from, how
        // long it wanders yet, and its looks: a reach for a piece, the head bowed over a board.
        plan: "wander", seat: null, spot: null, wander: 0, reach: 0, bow: 0, talk: 0, hello: 0,
        slide: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, fromYaw: 0, toYaw: 0, t: 0, time: 0, next: "", sit: 0 }
      };
    });
    let bubbles = 0, cursor = 0, searching = null, games = 0, moves = 0;

    // ---- poses ----
    const place = (m, x, z, yaw) => { m.x = x; m.z = z; m.yaw = m.want = yaw; m.root.position.x = x; m.root.position.z = z; m.root.position.y = m.baseY; m.root.rotation.y = yaw; };
    const look = m => { const p = m.parts; p.head.rotation.x = m.bow; };
    const standPose = m => { Cr.poseGait(m, GAIT.stand); m.root.position.y = m.baseY; look(m); };
    // Seated by k (0 standing, 1 sitting): the legs forward, the hips on the seat, the forearms toward the board, the
    // right one reaching further for a piece by `reach`.
    const sitPose = (m, k) => {
      const p = m.parts;
      Cr.poseGait(m, GAIT.stand);
      p.legR.rotation.x = p.legL.rotation.x = SIT_LEGS * k;
      p.armL.rotation.x = -0.2 - 0.75 * k;
      p.armR.rotation.x = -0.2 - (0.75 + 0.6 * m.reach) * k;
      m.root.position.y = m.baseY + (G.SEAT_Y + SIT_LIFT - m.baseY) * k;
      look(m);
    };
    const faceTo = (m, dt) => { m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, m.want))); m.root.rotation.y = m.yaw; };
    const speak = (m, kind) => {
      if (bubbles >= BUBBLES || m.talk > 0) return;
      const list = LINES[kind];
      fx.say(m, list[Math.floor(m.rand() * list.length)], SAY);
      m.talk = TALK; bubbles++;
    };

    // ---- going places ----
    const send = (m, x, z) => { m.tx = x; m.tz = z; m.pending = true; m.n = 0; m.state = "walk"; };
    const idle = (m, seconds) => { m.state = "idle"; m.clock = seconds; m.pending = false; m.n = 0; m.stuck = 0; };
    const letGo = m => {
      if (m.spot) { m.spot.taken = null; m.spot = null; }
      if (m.seat) { const t = tables[m.seat.table]; if (t.sat[m.seat.k] === m) t.sat[m.seat.k] = null; m.seat = null; }
    };
    const freeSpot = (list, m) => {
      const n = list.length, start = Math.floor(m.rand() * n);
      for (let k = 0; k < n; k++) { const s = list[(start + k) % n]; if (!s.taken) return s; }
      return null;
    };
    const busy = t => !!t.game || t.visitor;
    // Where to watch from: a free spot at a game under way, now and then the pit from a rail.
    const watchSpot = m => {
      const pick = Math.floor(m.rand() * tables.length);
      if (m.rand() < 0.7) for (let k = 0; k < tables.length; k++) {
        const t = tables[(pick + k) % tables.length];
        if (!busy(t)) continue;
        const s = freeSpot(t.watch, m);
        if (s) return s;
      }
      return freeSpot(rails, m);
    };
    // A table for a regular ready to play: one where another waits (always while two or more wait, so one is left for
    // the visitor; else one time in three), or else an empty one, the nearest of three it looks at.
    const seatFor = m => {
      let waiting = 0, join = null;
      for (const t of tables) {
        if (busy(t) || t.over > 0) continue;
        const a = t.sat[0], b = t.sat[1];
        if (a && !b && a.state === "wait" || b && !a && b.state === "wait") { waiting++; if (!join || m.rand() < 0.5) join = t; }
      }
      if (join && (waiting >= 2 || m.rand() < 0.35)) return join.seats[join.sat[0] ? 1 : 0];
      let best = null, bestD = Infinity;
      for (let k = 0; k < 3; k++) {
        const t = tables[Math.floor(m.rand() * tables.length)];
        if (busy(t) || t.over > 0 || t.sat[0] || t.sat[1]) continue;
        const d = (t.seats[0].x - m.x) ** 2 + (t.seats[0].z - m.z) ** 2;
        if (d < bestD) { bestD = d; best = t; }
      }
      return best ? best.seats[Math.floor(m.rand() * 2)] : null;
    };
    const next = m => {
      letGo(m);
      m.stuck = 0;
      if (m.plan === "wander" && m.wander <= 0) m.plan = "seek";
      if (m.plan === "seek") {
        const s = seatFor(m);
        if (s) { m.seat = s; tables[s.table].sat[s.k] = m; send(m, s.ax, s.az); return; }
        m.plan = "wander"; m.wander = 15 + 20 * m.rand();
      }
      const s = watchSpot(m);
      if (s) { s.taken = m; m.spot = s; send(m, s.x, s.z); } else idle(m, 2 + 3 * m.rand());
    };
    const plan = () => {
      for (let k = 0; k < members.length; k++) {
        const m = members[(cursor + k) % members.length];
        if (!m.pending) continue;
        cursor = (m.index + 1) % members.length;
        m.pending = false; m.i = 0;
        m.n = paths.find(m.x, m.z, m.tx, m.tz, m.route);
        if (!m.n) { letGo(m); idle(m, 0.5); }
        return;
      }
    };
    const slideTo = (m, x, z, yaw, next, sit) => {
      const s = m.slide;
      s.fromX = m.x; s.fromZ = m.z; s.toX = x; s.toZ = z; s.fromYaw = m.yaw; s.toYaw = yaw; s.t = 0; s.time = SIT_BLEND; s.next = next; s.sit = sit;
      m.state = "slide"; m.n = 0;
    };
    const standUp = m => { const s = m.seat; slideTo(m, s.ax, s.az, s.yaw, "up", -1); };
    const arrive = m => {
      const last = (m.n - 1) * 2, reached = Math.hypot(m.route[last] - m.tx, m.route[last + 1] - m.tz) < REACH;
      if (!reached) { next(m); return; }
      if (m.seat) { const s = m.seat; slideTo(m, s.x, s.z, s.yaw, "sit", 1); return; }
      if (m.spot) { m.state = "watch"; m.want = m.spot.yaw; m.clock = 10 + 22 * m.rand(); return; }
      idle(m, 1 + 2 * m.rand());
    };
    const inPath = (m, ux, uz, x, z, r) => {
      const rx = x - m.x, rz = z - m.z, t = rx * ux + rz * uz;
      return t > 0 && t <= LOOK + r && Math.abs(rx * uz - rz * ux) < r + m.bodyRadius;
    };
    const blocked = (m, ux, uz) => {
      const bodies = others();
      for (let k = 0; k < bodies.length; k++) if (inPath(m, ux, uz, bodies[k].x, bodies[k].z, bodies[k].radius)) return true;
      for (let k = 0; k < m.index; k++) { const o = members[k]; if ((o.state === "walk" || o.state === "idle" || o.state === "watch") && inPath(m, ux, uz, o.x, o.z, o.bodyRadius)) return true; }
      return false;
    };
    // Held up: a fresh route after WAIT, somewhere else after twice that.
    const holdUp = (m, dt) => {
      m.stuck += dt;
      if (m.stuck >= 2 * WAIT) next(m);
      else if (m.stuck - dt < WAIT && m.stuck >= WAIT) send(m, m.tx, m.tz);
      if (m.state === "walk") standPose(m);
    };
    const walk = (m, dt) => {
      if (m.pending || !m.n) { standPose(m); return; }
      const tx = m.route[m.i * 2], tz = m.route[m.i * 2 + 1], d = Math.hypot(tx - m.x, tz - m.z);
      const ux = d > 1e-6 ? (tx - m.x) / d : Math.sin(m.yaw), uz = d > 1e-6 ? (tz - m.z) / d : Math.cos(m.yaw);
      if (blocked(m, ux, uz)) { holdUp(m, dt); return; }
      let step = SPEED * dt, nx = m.x, nz = m.z, i = m.i;
      while (step > 0 && i < m.n) {
        const ax = m.route[i * 2] - nx, az = m.route[i * 2 + 1] - nz, left = Math.hypot(ax, az);
        if (left <= step) { nx += ax; nz += az; step -= left; i++; } else { nx += ax / left * step; nz += az / left * step; step = 0; }
      }
      if (!stand(nx, nz, STEP_R)) { holdUp(m, dt); return; }
      m.stuck = 0; m.x = nx; m.z = nz; m.i = i;
      m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, Math.atan2(ux, uz))));
      m.phase = (m.phase + dt * SPEED * STRIDE) % (2 * TAU);
      Cr.poseGait(m, GAIT.walk, m.phase); look(m);
      m.root.position.x = m.x; m.root.position.z = m.z; m.root.position.y = m.baseY; m.root.rotation.y = m.yaw;
      if (m.i >= m.n) arrive(m);
    };
    const slideStep = (m, dt) => {
      const s = m.slide;
      s.t = Math.min(s.time, s.t + dt);
      const k = s.t / s.time, e = k * k * (3 - 2 * k);
      m.x = s.fromX + (s.toX - s.fromX) * e; m.z = s.fromZ + (s.toZ - s.fromZ) * e; m.yaw = m.want = s.fromYaw + turnTo(s.fromYaw, s.toYaw) * e;
      m.root.position.x = m.x; m.root.position.z = m.z; m.root.rotation.y = m.yaw;
      sitPose(m, s.sit > 0 ? e : 1 - e);
      if (k < 1) return;
      if (s.next === "sit") seated(m);
      else { letGo(m); m.bow = 0; idle(m, 0.5 + m.rand()); }
    };

    // ---- the games ----
    // A regular sits: across from another who waits they play, else it waits for whoever comes.
    const seated = m => {
      const t = tables[m.seat.table], o = t.sat[1 - m.seat.k];
      m.state = "wait"; m.plan = "play"; m.clock = 70 + 80 * m.rand(); m.bow = 0.15;
      if (o && o.state === "wait") begin(t);
    };
    const begin = t => {
      const w = t.sat[0], b = t.sat[1], sim = SIM.create(0);
      t.game = { sim, time: 0, ply: 0, think: thinkTime(w.pace, 0, w.rand), choice: null, cpu: null, steps: 0, seed: (w.rand() * 0x7fffffff) >>> 0 };
      w.state = b.state = "play"; w.bow = b.bow = 0.35;
      speak(m2(w, b), "start");
      gallery.paint(t.index, sim.state().board);
      games++;
    };
    const m2 = (a, b) => (a.rand() < 0.5 ? a : b);
    const end = (t, winner) => {
      const g = t.game, w = t.sat[0], b = t.sat[1];
      if (searching === g) { g.cpu.cancel(); searching = null; }
      t.game = null; t.over = 4 + 3 * rand();
      if (!winner) speak(m2(w, b), "draw");
      else { const won = winner === "w" ? w : b; speak(won, "win"); }
      for (const m of [w, b]) { m.state = "over"; m.bow = 0.1; }
    };
    // The game under way at table t: the side to move thinks as long as it would, its search running in the
    // meantime (one search across the club at a time), and plays its move once both are done.
    const playOn = (t, dt) => {
      const g = t.game, sim = g.sim;
      const turn = sim.state().turn, mover = t.sat[turn === "w" ? 0 : 1];
      g.time += dt * 1000;
      sim.advance(g.time);
      const r = sim.state().result;
      if (r) { end(t, r.winner); return; }
      g.think -= dt;
      if (!g.choice && !g.cpu && !searching) {
        g.cpu = BL.chessCpu.create({ game: sim, seed: (g.seed + g.ply * 7919) >>> 0, maxDepth: mover.depth });
        searching = g;
      }
      if (!g.choice || g.think > 0) return;
      const c = g.choice;
      g.choice = null;
      if (!sim.move(g.time, c.from, c.to, c.promo)) throw new Error("chess club: a regular's move was refused");
      g.ply++; moves++;
      mover.reach = 1;
      gallery.paint(t.index, sim.state().board);
      const s = sim.state(), rr = s.result;
      if (rr) { end(t, rr.winner); return; }
      if (g.ply >= MAX_PLIES) { end(t, null); return; }
      const nextMover = t.sat[s.turn === "w" ? 0 : 1];
      // A side well down late in a game sometimes resigns.
      const down = (s.turn === "w" ? 1 : -1) * material(s.board);
      if (g.ply > 30 && down <= -9 && nextMover.rand() < 0.25) { sim.resign(s.turn, g.time); end(t, s.turn === "w" ? "b" : "w"); return; }
      g.think = thinkTime(nextMover.pace, g.ply, nextMover.rand);
    };
    // A search that gave up (or ran far too long) plays a legal move at random instead.
    const spare = new Int32Array(SIM.MAX_MOVES);
    const search = () => {
      if (!searching) return;
      const g = searching, c = g.cpu.step(SEARCH_MS);
      if (!c && !g.cpu.done && ++g.steps < 900) return;
      g.steps = 0; g.cpu.cancel(); g.cpu = null; searching = null;
      if (c) { g.choice = c; return; }
      const n = g.sim.allMoves(spare);
      if (!n) return;
      const pick = spare[Math.floor(rand() * n)];
      g.choice = { from: SIM.moveFrom(pick), to: SIM.moveTo(pick), promo: undefined };
    };

    // ---- the frame ----
    const update = dt => {
      for (let k = 0; k < members.length; k++) { const m = members[k]; if (m.talk > 0 && (m.talk -= dt) <= 0) { m.talk = 0; bubbles--; } }
      plan();
      for (const t of tables) {
        if (t.game) playOn(t, dt);
        else if (t.over > 0 && (t.over -= dt) <= 0) {
          if (!t.visitor) gallery.paint(t.index, null);
          for (const m of t.sat) if (m && m.state === "over") { m.plan = "wander"; m.wander = 45 + 90 * m.rand(); standUp(m); }
        }
        if (t.rematch > 0 && (t.rematch -= dt) <= 0 && !t.visitor) for (const m of t.sat) if (m && m.state === "versus") { m.plan = "wander"; m.wander = 40 + 80 * m.rand(); standUp(m); }
      }
      search();
      const v = visitor();
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m.reach > 0) m.reach = Math.max(0, m.reach - dt * 1.6);
        if (m.hello > 0) m.hello -= dt;
        const st = m.state;
        if (st === "walk") walk(m, dt);
        else if (st === "slide") slideStep(m, dt);
        else if (st === "idle") { m.clock -= dt; m.wander -= dt; standPose(m); faceTo(m, dt); if (m.clock <= 0) next(m); }
        else if (st === "watch") {
          m.bow = m.spot && m.spot.table < 0 ? 0.45 : 0.25;
          m.clock -= dt; m.wander -= dt; faceTo(m, dt); standPose(m);
          if (m.clock <= 0) { m.bow = 0; next(m); }
        } else if (st === "wait") {
          sitPose(m, 1);
          if (v && m.hello <= 0 && (v.x - m.x) ** 2 + (v.z - m.z) ** 2 < HELLO_R * HELLO_R) { m.hello = HELLO_EVERY; speak(m, "hello"); }
          // Nobody came: it gets up and wanders a little before trying again.
          if ((m.clock -= dt) <= 0 && !tables[m.seat.table].visitor) { m.plan = "wander"; m.wander = 15 + 25 * m.rand(); standUp(m); }
        } else sitPose(m, 1);
      }
    };

    // ---- the visitor at the tables ----
    // The visitor sits down at table i: the regular waiting there plays them (returned, with the side the visitor
    // takes), and no regular comes to the table while the visitor holds it. One on its way to it goes elsewhere.
    const claim = i => {
      const t = tables[i];
      t.visitor = true; t.rematch = 0; t.over = 0;
      let opp = null;
      for (const m of t.sat) {
        if (!m) continue;
        if (m.state === "wait" || m.state === "versus") { opp = m; m.state = "versus"; m.bow = 0.35; }
        else if (m.state === "over") { m.plan = "wander"; m.wander = 45 + 90 * m.rand(); standUp(m); }
        // One getting up finishes getting up; one sitting down gets up again, so neither walks off from in the chair.
        else if (m.state === "slide") { if (m.slide.next === "sit") { m.plan = "wander"; m.wander = 10 + 20 * m.rand(); standUp(m); } }
        else if (m.state === "walk") { letGo(m); m.plan = "seek"; next(m); }
      }
      if (opp && !t.game) speak(opp, "start");
      return opp ? { bot: opp, side: opp.seat.k ? "w" : "b" } : null;
    };
    // The visitor's game at table i is over (`botWon` true, false, or null for a draw): its regular says so and stays
    // a while for a rematch.
    const finished = (i, botWon) => {
      const t = tables[i];
      for (const m of t.sat) if (m && m.state === "versus") { speak(m, botWon === null ? "draw" : botWon ? "win" : "lose"); m.bow = 0.1; }
      t.rematch = REMATCH;
    };
    // The visitor has left table i; its regular gets up once the rematch is past, and the table is free again.
    const release = i => {
      const t = tables[i];
      t.visitor = false;
      if (t.rematch <= 0) t.rematch = 1 + rand() * 2;
      gallery.paint(i, null);
    };
    // The regular across from the visitor reaches for its piece.
    const moved = bot => { bot.reach = 1; };
    const waitingAt = i => { for (const m of tables[i].sat) if (m && m.state === "wait") return m; return null; };
    const playersAt = i => { const t = tables[i]; return t.game ? t.sat : null; };
    const opponentAt = i => { for (const m of tables[i].sat) if (m && m.state === "versus") return m; return null; };

    // ---- the opening deal ----
    // Two games already under way, two regulars waiting, the rest about the balcony.
    const order = tables.map((t) => t.index);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); const x = order[k]; order[k] = order[j]; order[j] = x; }
    const sitAt = (m, seat) => { m.seat = seat; tables[seat.table].sat[seat.k] = m; place(m, seat.x, seat.z, seat.yaw); m.state = "wait"; m.plan = "play"; m.clock = 70 + 80 * m.rand(); m.bow = 0.15; sitPose(m, 1); };
    let o = 0, first = 0;
    if (hold && hold.table >= 0 && hold.table < tables.length) {
      const t = tables[hold.table], k = order.indexOf(hold.table), m = members.find((r) => r.id === hold.bot);
      order[k] = order[0]; order[0] = hold.table; o = 1;
      t.visitor = true;
      if (m) { members.splice(members.indexOf(m), 1); members.unshift(m); first = 1; sitAt(m, t.seats[hold.side === "w" ? 1 : 0]); m.state = "versus"; m.bow = 0.35; }
      members.forEach((r, i) => { r.index = i; });
    }
    for (let g = 0; g < 2; g++) { const t = tables[order[o++]]; sitAt(members[first + 2 * g], t.seats[0]); sitAt(members[first + 2 * g + 1], t.seats[1]); begin(t); }
    for (let w = first + 4; w < first + 6; w++) sitAt(members[w], tables[order[o++]].seats[Math.floor(rand() * 2)]);
    for (let k = first + 6; k < members.length; k++) {
      const m = members[k], s = freeSpot(rails, m) || rails[0];
      place(m, s.x, s.z, s.yaw); s.taken = m; m.spot = s; m.plan = "wander"; m.wander = 20 + 60 * m.rand(); idle(m, 1 + 4 * m.rand()); standPose(m);
    }

    const dispose = () => {
      if (searching) { searching.cpu.cancel(); searching = null; }
      for (const m of members) { if (m.talk > 0) fx.hush(m); if (m.root.parent) S.removeChild(m.root.parent, m.root); }
      members.length = 0;
    };
    const stats = () => ({ regulars: members.length, games: tables.reduce((n, t) => n + (t.game ? 1 : 0), 0), started: games, moves,
      waiting: members.filter((m) => m.state === "wait").length, walking: members.filter((m) => m.state === "walk").length });
    return { update, claim, finished, release, moved, waitingAt, playersAt, opponentAt, byId: id => members.find((m) => m.id === id) || null, thinkTime: (bot, ply) => thinkTime(bot.pace, ply, bot.rand), members, tables, stats, dispose };
  };

  BL.chessClub = { REGULARS, LINES, thinkTime, material, create };
})();
