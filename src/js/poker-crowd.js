// The Ember Den's crowd: its router, then the pool of members walking, watching, sitting and reacting. The router: a lattice of half-metre cells over the room, open where a body of
// `PROBE` may stand on the floor `walkable` answers for, searched 8-way by A* (octile heuristic, no corner cutting,
// typed arrays and a binary heap, as `scene-arcade.js`'s `findPath`) and pulled taut with `walkable` sweeps into at
// most `WAYPOINTS` waypoints. The staff walk theirs bent into a curve (`bend`). Nothing allocates per route.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, { lerp } = BL.math;
  const CELL = 0.5, X0 = -23 - BL.pokerFloor.WEST_EXTENSION, Z0 = -35.5, GW = 92 + BL.pokerFloor.WEST_EXTENSION / CELL, GH = 142, NEAR = 3, WAYPOINTS = 24;
  const PROBE = { bodyRadius: 0.7 }, LEG = { bodyRadius: 0.4 };
  // The staff are full-sized gorillas (clankers.js's scale, 1), which step and give way at GORILLA's radius: the 0.4 they
  // kept at nine tenths of that size, grown with them.
  const GORILLA_SCALE = 1, GORILLA = { bodyRadius: 0.45 }, GORILLA_SAY_Y = 2.33;
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

  // The staff's routes are bent into curves (`bend`): sampled every `BEND_STEP` m, at most `BEND_MAX` samples, and blurred
  // `BEND_PASSES` times while they drift toward the middle of the aisle, up to `BEND_ROOM` m off whatever stands there
  // (the last passes only blur).
  const BEND_STEP = 0.5, BEND_MAX = 256, BEND_PASSES = 100, BEND_ROOM = 1.5, LEAD = 2.5;

  // Only the casino's permanent collision layout can share a grid across visits. Custom walkability
  // functions used by callers may change between searches made with separate routers.
  // The December tree is the one seasonal blocker: the grid is laid again when the room's tree set changes (a page held
  // open across 1 December or 1 January), so routes neither pass through the tree nor avoid its empty corner.
  let hallGrid = null, hallTrees = null;
  const gridFor = (walkable, permanent, size, cellX, cellZ) => {
    const trees = permanent ? BL.pokerModels.holidays() : null;
    if (permanent && hallGrid && hallTrees === trees) return hallGrid;
    // The hall's lattice lasts the page, so it is laid with every chair drawn out (`planWalkable`), whatever the tables do.
    const open = new Uint8Array(size), test = permanent ? BL.pokerModels.planWalkable : walkable;
    let cells = 0;
    for (let c = 0; c < size; c++) {
      const x = cellX(c), z = cellZ(c);
      open[c] = test(x, z, x, z, 0, 2, PROBE) ? 1 : 0;
      cells += open[c];
    }
    const grid = { open, cells, room: null };
    if (permanent) { hallGrid = grid; hallTrees = trees; }
    return grid;
  };

  // How far each cell's middle stands from the nearest closed cell, in metres, laid by two passes over the lattice and
  // then softened, so a row of chairs reads as one edge. Closed cells stay 0 and open ones above it.
  const roomFor = (open, width, height) => {
    const room = new Float32Array(open.length);
    for (let c = 0; c < room.length; c++) room[c] = open[c] ? BEND_ROOM * 2 : 0;
    for (const way of [1, -1]) for (let k = 0; k < room.length; k++) {
      const c = way > 0 ? k : room.length - 1 - k, i = c % width, j = Math.floor(c / width);
      for (let n = 0; n < 8; n++) {
        const ni = i + DI[n], nj = j + DJ[n];
        if (ni >= 0 && nj >= 0 && ni < width && nj < height) room[c] = Math.min(room[c], room[nj * width + ni] + DC[n] * CELL);
      }
    }
    for (let soften = 0; soften < 4; soften++) {
      const was = room.slice();
      for (let j = 1; j < height - 1; j++) for (let i = 1; i < width - 1; i++) {
        const c = j * width + i;
        if (open[c]) room[c] = (4 * was[c] + was[c - 1] + was[c + 1] + was[c - width] + was[c + width]) / 8;
      }
    }
    return room;
  };

  const router = (walkable, bounds = null) => {
    const x0 = bounds ? bounds.x0 : X0, z0 = bounds ? bounds.z0 : Z0;
    const width = bounds ? Math.ceil((bounds.x1-x0)/CELL) : GW;
    const height = bounds ? Math.ceil((bounds.z1-z0)/CELL) : GH, size = width * height;
    const cellX = c => x0 + (c % width + .5) * CELL, cellZ = c => z0 + (Math.floor(c / width) + .5) * CELL;
    // The room and terrace grids both fit in 16 bits. A search stamps discovered cells positive and closed cells negative.
    const grid = gridFor(walkable, !bounds && walkable === BL.pokerModels?.walkable, size, cellX, cellZ), { open, cells } = grid;
    const cost = new Float32Array(size), from = new Int16Array(size), mark = new Int32Array(size);
    const heap = new Uint16Array(size * 3), f = new Float32Array(size * 3);
    let search = 0, heapN = 0;
    // The open cell nearest (x, z) within 1.5 m, or -1.
    const nearOpen = (x, z) => {
      const i0 = Math.floor((x - x0) / CELL), j0 = Math.floor((z - z0) / CELL);
      let best = -1, bestD = (NEAR * CELL) ** 2;
      for (let j = j0 - NEAR; j <= j0 + NEAR; j++) for (let i = i0 - NEAR; i <= i0 + NEAR; i++) {
        if (i < 0 || j < 0 || i >= width || j >= height || !open[j * width + i]) continue;
        const c = j * width + i, d = (cellX(c) - x) ** 2 + (cellZ(c) - z) ** 2;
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
    // A* from cell s to cell t; `from` then leads back from t to s.
    const findPath = (s, t) => {
      if (search === 0x7fffffff) { mark.fill(0); search = 0; }
      const id = ++search, ti = t % width, tj = Math.floor(t / width), cap = heap.length - 8;
      heapN = 0;
      mark[s] = id; cost[s] = 0; from[s] = -1;
      heapPush(s, 0);
      while (heapN > 0) {
        const c = heapPop();
        if (mark[c] === -id) continue;
        mark[c] = -id;
        if (c === t) return true;
        const ci = c % width, cj = Math.floor(c / width);
        for (let k = 0; k < 8; k++) {
          const ni = ci + DI[k], nj = cj + DJ[k];
          if (ni < 0 || nj < 0 || ni >= width || nj >= height) continue;
          const nc = nj * width + ni, g = cost[c] + DC[k];
          if (mark[nc] === -id || (mark[nc] === id && cost[nc] <= g) || !open[nc]) continue;
          if (k >= 4 && (!open[cj * width + ni] || !open[nj * width + ci])) continue;
          mark[nc] = id; cost[nc] = g; from[nc] = c;
          const di = Math.abs(ni - ti), dj = Math.abs(nj - tj);
          if (heapN < cap) heapPush(nc, g + Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj));
        }
      }
      return false;
    };
    // From (ax, az) to (bx, bz) as waypoints in `out` (x, z pairs), the start left out: from each point it heads for
    // the furthest cell of the path a `PROBE` body sweeps to, and the last leg runs on to the end itself when a walker
    // gets there. Returns the count, 0 with no route; a route longer than the cap stops at the cap.
    const find = (ax, az, bx, bz, out) => {
      const s = nearOpen(ax, az), t = nearOpen(bx, bz);
      if (s < 0 || t < 0 || !findPath(s, t)) return 0;
      // The search is finished, so the heap's cell storage can hold the route back to the start.
      const trail = heap;
      let n = 0;
      for (let c = t; c !== -1; c = from[c]) trail[n++] = c;
      let w = 0, at = n - 1, px = ax, pz = az;
      while (at >= 0 && w < WAYPOINTS) {
        let far = -1;
        for (let m = at; m >= 0; m--) {
          if (walkable(px, pz, cellX(trail[m]), cellZ(trail[m]), 0, 2, PROBE)) far = m;
          else if (far >= 0) break;
        }
        if (far < 0) far = at;
        px = cellX(trail[far]); pz = cellZ(trail[far]);
        out[w * 2] = px; out[w * 2 + 1] = pz; w++;
        at = far - 1;
      }
      if (at < 0 && w < WAYPOINTS && (px !== bx || pz !== bz) && walkable(px, pz, bx, bz, 0, 2, LEG)) { out[w * 2] = bx; out[w * 2 + 1] = bz; w++; }
      return w;
    };
    // The room at (x, z) between the four cells round it, or 0 where one of them is closed or off the lattice.
    const roomAt = (x, z) => {
      const u = (x - x0) / CELL - .5, v = (z - z0) / CELL - .5, i = Math.floor(u), j = Math.floor(v);
      if (i < 0 || j < 0 || i + 1 >= width || j + 1 >= height) return 0;
      const c = j * width + i, r = grid.room, a = r[c], b = r[c + 1], d = r[c + width], e = r[c + width + 1];
      return a && b && d && e ? lerp(lerp(a, b, u - i), lerp(d, e, u - i), v - j) : 0;
    };
    // How far a walker at (x, z) has open floor straight ahead along (hx, hz), up to `LEAD` m: its next route is found
    // from there, so the curve has that far to come round.
    const lead = (x, z, hx, hz) => {
      grid.room ||= roomFor(open, width, height);
      let on = 0;
      if (hx || hz) while (on < LEAD && roomAt(x + hx * (on + BEND_STEP), z + hz * (on + BEND_STEP))) on += BEND_STEP;
      return on;
    };
    // The route of `n` waypoints in `route` from (ax, az), bent into a curve in `out` (x, z pairs, the start included);
    // returns its samples. A walker already in stride along (hx, hz) keeps that heading into it (both 0 from a stand), the
    // route being the one found from where `lead` had it.
    // A sample that would leave the open floor stays where it is, so the curve keeps every clearance the route has.
    const bend = (ax, az, hx, hz, route, n, out) => {
      let total = 0, px = ax, pz = az, count = 1, held = 1;
      for (let i = 0; i < n; i++) { total += Math.hypot(route[i * 2] - px, route[i * 2 + 1] - pz); px = route[i * 2]; pz = route[i * 2 + 1]; }
      const step = Math.max(BEND_STEP, total / (BEND_MAX - n - 8)), on = lead(ax, az, hx, hz);
      out[0] = px = ax; out[1] = pz = az;
      if (on) held = 2;
      for (; count * BEND_STEP <= on; count++) { out[count * 2] = px = ax + hx * count * BEND_STEP; out[count * 2 + 1] = pz = az + hz * count * BEND_STEP; }
      for (let i = 0; i < n; i++) {
        const x = route[i * 2], z = route[i * 2 + 1], parts = Math.ceil(Math.hypot(x - px, z - pz) / step);
        for (let k = 1; k <= parts && count < BEND_MAX; k++) { out[count * 2] = lerp(px, x, k / parts); out[count * 2 + 1] = lerp(pz, z, k / parts); count++; }
        px = x; pz = z;
      }
      for (let pass = 0; pass < BEND_PASSES; pass++) {
        let lx = out[held * 2 - 2], lz = out[held * 2 - 1];
        for (let i = held; i < count - 1; i++) {
          const cx = out[i * 2], cz = out[i * 2 + 1];
          let x = (lx + 2 * cx + out[i * 2 + 2]) / 4, z = (lz + 2 * cz + out[i * 2 + 3]) / 4;
          lx = cx; lz = cz;
          const room = roomAt(x, z);
          if (!room) continue;
          // Toward more room, less so near the ends, where it comes up to a table or the bar.
          if (room < BEND_ROOM && pass < BEND_PASSES * .85) {
            const push = .1 * (BEND_ROOM - room) * Math.min(1, i / 4, (count - 1 - i) / 4);
            const gx = roomAt(x + CELL, z) - roomAt(x - CELL, z), gz = roomAt(x, z + CELL) - roomAt(x, z - CELL), g = Math.hypot(gx, gz);
            if (g > .01 && roomAt(x + gx / g * push, z + gz / g * push)) { x += gx / g * push; z += gz / g * push; }
          }
          // In stride, the first few metres come round more slowly, so the walker's heading leads into the bend.
          const ease = on ? Math.min(1, (i - held + 1) / 10) : 1;
          out[i * 2] = lerp(cx, x, ease); out[i * 2 + 1] = lerp(cz, z, ease);
        }
      }
      return count;
    };
    // Whether a route can end exactly at (x, z): an open cell near it from which a walker's leg reaches it.
    const ends = (x, z) => { const c = nearOpen(x, z); return c >= 0 && walkable(cellX(c), cellZ(c), x, z, 0, 2, LEG); };
    return { find, ends, lead, bend, cells };
  };

  // Mask breath and cigar smoke share the room's wisps and the forming Bitcoin mark.
  const smoke = options => BL.bitcoinSmoke.create({ ...options, tip: BL.pokerCrowdModels.CIGAR_TIP });

  // ---- the pool --------------------------------------------------------------------------------------------------

  // Walking pace (m/s) by type; staff walk at the gorilla's upright pace.
  const SPEED = { highRoller: 0.9, businessman: 1.6, lady: 1.1, drunk: 0.7 };
  // The staff turn at `STAFF_TURN` radians a second, heading for the point of their curve `AHEAD` m on, and a patrol asks
  // for its next route `STRIDE_ON` m before the end of this one, so it flows from one into the other.
  const STAFF_TURN = 2.2, AHEAD = 0.9, STRIDE_ON = 4;
  const TURN = 4, LOOK = 1.1, WAIT = 1.5, REACH = 0.6, ARRIVE = 0.35, STRIDE = 6.5;
  const DRUNK_PERIOD = 2.3, DRUNK_SWAY = 0.35, TAU = Math.PI * 2;
  // The router serves pending routes in turn round the pool, at least one a frame and at most `ROUTES_MAX`, stopping
  // once `ROUTE_BUDGET` ms have gone. Members are built between frames, a slice of `BUILD_SLICE` ms a task
  // (BL.buildTasks), each whole and dressed before it joins the room; a frame builds one itself (at least one, while
  // `BUILD_BUDGET` ms allow) only once `BUILD_STARVED` frames have passed without a slice between them (a debug advance,
  // a starved task queue).
  const ROUTES_MAX = 6, ROUTE_BUDGET = 1.5, BUILD_BUDGET = 3, BUILD_SLICE = 8, BUILD_STARVED = 4;
  // Giving way looks at the members in the 3 by 3 cells of `GRID` m round each walker, bucketed once a frame.
  const GRID = 2, GX0 = -24 - BL.pokerFloor.WEST_EXTENSION, GZ0 = -36, GCOLS = 24 + BL.pokerFloor.WEST_EXTENSION / GRID, GROWS = 36;
  const STEP = { bodyRadius: 0.3 };
  const ground = () => 0, turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  // Seats: the height sat on, each seat's top (the floor where a spot has no seat), the 0.4 s blend in and out, the
  // bots' legs, how far a short skirt tips forward over the lap. A sitter's hip rests `pokerModels.SIT_HIP` of its
  // height over the seat, as the card players' do (`sitLift`).
  const SEAT_Y = { stool: 0.62, lounge: 0.4 }, FLOOR_SEAT = 0, SIT_BLEND = 0.4, SIT_LEGS = -1.35, SKIRT_SIT = -0.8;
  const sitLift = who => (who.parts?.shinR ? .08 : BL.pokerModels.SIT_HIP) * who.traits.height;
  // Reactions and speech: tables read twice a second, a pot of 400 or more is big, two crowd bubbles at most.
  const POLL = 0.5, BIG_POT = 400, LEAN_IN = 0.2, CHEER = 1.2, GASP = 2, SAY = 2.4, TALK = 2.5, BUBBLES = 2;
  // A guest making room for a player vanishes only outside this cone round the view (the cosine of 75 degrees). Anyone in
  // it walks out through the arrival mirror, `DOOR_X` to one side (coming back in, to the other), from `DOOR_IN` before
  // the glass to `DOOR_OUT` behind it.
  const VIEW_COS = 0.26, DOOR_X = 0.7, DOOR_IN = 2.2, DOOR_OUT = 0.7;
  const RETURN_LINE = "Who threw me out?";
  // At the gaming tables (poker-games.js): a guest stands leaning on the rail by `GAME_LEAN` and further in by
  // `GAME_IN` while the wheel slows or the dice fly; reaching in to bet brings the right arm to `BET_ARM`; a shrug lifts
  // both arms out by `SHRUG`; the shooter shakes the dice overhead and throws (`TOSS` s). The cues, by number:
  // bet, lean, split (one or two cheer, the rest groan or shrug), cheer, groan, shake, toss.
  const GAME_LEAN = 0.08, GAME_IN = 0.16, BET_ARM = -1.25, SHRUG = 0.45, SHRUG_TIME = 1.6, TOSS = 0.55;
  const GAME = Object.freeze({ BET: 1, LEAN: 2, SPLIT: 3, CHEER: 4, GROAN: 5, SHAKE: 6, TOSS: 7 });
  const REGULARS = {
    "lady-1": ["Count the chandeliers with me.", "Next block, watch them light in order."],
    "suit-1": ["I keep my eye on the hourglass.", "Some minutes are longer than others."],
    "highroller-1": ["I always ask for the same tune.", "Still waiting. Save me a dance?"],
    "highroller-3": ["You can see my cousins from the bridge.", "Try the bench. Give them a minute."],
    "highroller-15": ["I know a quiet spot past the olives.", "Did you find the cats in the chapel?"]
  };
  const GREET_R = 2.5, GREET_EVERY = 60, STAGGER = 1.2, STUMBLES = 3, ESCORT_SIT = 30, SERVE = 4, WAIT_OUT = 1.6, TRAIL = 1.6, TRAIL_GO = 2.4;
  // The lounges' residents: a sip every `SIP_GAP` to twice that, taking `SIP` s (up, at the lips, down), the glass held
  // at the lap between; the head turns to whoever speaks within `HEED_TALK` m, else whoever passes within `HEED_PASS`,
  // looked for again every `HEED_EVERY` s, never more than `HEED_TURN` off the body's facing.
  const SIP_GAP = 6, SIP = 2.6, SIP_REST = -0.75, SIP_UP = -2.25, HEED_TALK = 6, HEED_PASS = 3.5, HEED_EVERY = 0.5, HEED_TURN = 1;
  // Where a guest goes next, by weight; a kind with no free place falls to a stroll.
  const dest = pairs => Object.freeze({ kinds: pairs.map(p => p[0]), weights: pairs.map(p => p[1]), sum: pairs.reduce((n, p) => n + p[1], 0) });
  const DEST = Object.freeze({
    highRoller: dest([["rail", 5], ["stool", 2], ["stroll", 1], ["rope", 1], ["group", 3], ["glass", 2], ["bar", 2], ["game", 6]]),
    businessman: dest([["cage", 3], ["rail", 3], ["stroll", 2], ["stool", 1], ["group", 3], ["glass", 1], ["bar", 2], ["game", 6]]),
    lady: dest([["stool", 3], ["rail", 2], ["stroll", 1], ["group", 4], ["glass", 3], ["bar", 1], ["game", 5]]),
    drunk: dest([["stool", 3], ["rail", 2], ["stroll", 4], ["bar", 2], ["game", 3]])
  });
  const KINDS = ["rail", "stool", "cage", "rope", "door", "stroll", "group", "glass", "bar", "lounge", "game"];

  const loadTray = (m, tray, places) => {
    m.drinks = places.map((position, kind) => {
      // The waiter faces the bartender, so counter left is tray right.
      const glass = BL.pokerTerrace.makeCocktail(kind, { ...position, x: -position.x });
      glass.visible = false;
      S.addChild(tray, glass);
      return glass;
    });
  };
  const dressStaff = (m, largeTray = false) => {
    const C = BL.pokerCrowdModels, d = C.staffDress(m.type, largeTray), p = m.parts, W = m.agent.wear;
    // The new body (clanker-dress.js): the jacket and sleeves painted on, the head's piece from the old face to the new
    // one, the waiter's tray held level in the right fist with its drinks on it.
    if (W.fitted) {
      W.outfit(m.type);
      if (d.head) W.piece("head", d.head, BL.clankerDress.FACE, "head");
      if (d.arm) loadTray(m, W.hold("R", d.arm, "level"), d.drinks);
      return;
    }
    if (d.head) S.addChild(p.head, S.createNode({ geometry: d.head }));
    S.addChild(p.torso, S.createNode({ geometry: d.torso }));
    if (d.arm) {
      const tray = S.createNode({ geometry: d.arm, position: { x: 0, y: -C.TRAY_HAND, z: 0 } });
      tray.rotation.x = -C.TRAY_ARM;
      S.addChild(p.armR, tray);
      loadTray(m, tray, d.drinks);
    }
    for (const arm of [p.armR, p.armL]) S.addChild(arm, S.createNode({ geometry: d.sleeve }));
  };
  // A caveman's model with nothing of the island's kit showing: no rifle, snack or jetpack, the club only for an item.
  const dressed = (who, traits) => {
    const model = BL.models.caveman(traits), p = model.parts;
    who.root = model.root; who.parts = p; who.baseY = model.root.position.y;
    who.armRZ = p.armR.rotation.z; who.armLZ = p.armL.rotation.z;
    p.gun.visible = false;
    if (p.snack) p.snack.visible = false;
    if (p.jetpack) p.jetpack.visible = false;
    if (p.jetFlame) p.jetFlame.visible = false;
    p.club.visible = !!traits.outfit.item;
    return model;
  };
  const seatResident = r => {
    const s = r.spot;
    r.root.visible = !!s;
    if (!s) return;
    const p = r.parts;
    r.root.position.x = s.x; r.root.position.z = s.z; r.root.rotation.y = s.yaw;
    r.root.position.y = (s.top ?? SEAT_Y.lounge) + sitLift(r);
    BL.pokerModels.bendKnees(p,true);
    if (!p.shinR) { p.legR.rotation.x = SIT_LEGS; p.legL.rotation.x = SIT_LEGS + 0.08; }
    p.legR.rotation.z = -0.04; p.legL.rotation.z = 0.04;
    p.armL.rotation.x = -0.55; p.armR.rotation.x = SIP_REST;
    p.armR.rotation.z = r.armRZ; p.armL.rotation.z = r.armLZ;
    if (p.skirt) p.skirt.rotation.x = SKIRT_SIT;
  };
  const sipPose = (p, up) => {
    p.armR.rotation.x = SIP_REST + (SIP_UP - SIP_REST) * up;
    p.club.rotation.x = -p.armR.rotation.x + 0.5 * up * up;
    p.head.rotation.x = -0.18 * up;
  };
  const barGuest = (root, spot, traits) => {
    const guest = { spot, traits };
    const model = dressed(guest, traits);
    guest.elbow = model.elbow; guest.armScale = model.armScale;
    guest.parts.club.visible = false;
    S.addChild(root, guest.root);
    seatResident(guest);
    return guest;
  };

  // `create` keeps a fixed pool of everyone the day could put on the floor (`castFor(day, Infinity)`), built as the
  // cap needs them and shown up to it: `castFor(day, n)` is a subset of that pool, so a cap change only parks or
  // brings back members, and `makeRoom` sends a guest away for each other player here. A member walks a route from the router (a few `find`s a frame across the whole pool, inside
  // a time budget), walks through players (`others()` only keeps it from choosing a spot one stands on), gives way to members ahead of it in `TYPES`, and arrives `reached` or short of
  // its target. Seats are reached by `approach(spot)` and a straight scripted move (`slideIn`, then `slideOut` the
  // same way). What a member does there is its state: `watch` a table, the cage, a rope or the view through the
  // glass, `chat` in a group or at the bar, `sit`, staff on patrol or at a `serve` stop, the drunk waiting for his
  // `escort`. Its only view of a table is `publicState(table, out)`, read from the `out` it passed in: `pot`, `phase`,
  // `hand`, `winner` and `allIn`, nothing else. The lounges' seats (`lounge` spots) hold residents, outside the cap:
  // one a seat (on the lite set the sofas' seats only), seated for good, sipping and watching the room. The smokers
  // among the members (`traits.outfit.cigar`) each carry a `smoke` batch.
  const create = ({ root, fx, walkable, spots, publicState, others, day, cap, barService = null, visitor = null, arrival = false, crossing = false, lite = false }) => {
    const C = BL.pokerCrowdModels, Cr = BL.crew, GAIT = Cr.GAIT, TYPES = C.TYPES, LINES = C.LINES, Mth = BL.math;
    const TABLE_N = BL.pokerModels.TABLES.length, doorZ = BL.pokerModels.EXIT_Z;
    const paths = router(walkable), cast = C.castFor(day, Infinity);
    const members = cast.map((c, index) => {
      const wp = { x: 0, z: 0 }, rand = Mth.mulberry32(Mth.fnv1a(c.id) + day);
      return {
        id: c.id, type: c.type, rig: c.rig, traits: c.traits, index, rank: TYPES.indexOf(c.type), rand,
        root: null, parts: null, agent: null, x: 0, z: 0, yaw: 0, want: 0, speed: SPEED[c.type] || BL.agent.GAITS.upright.speed,
        state: "parked", on: false, away: false, clock: 0, phase: 0, cycle: 0, route: new Float32Array(48), n: 0, i: 0,
        curve: c.rig === "gorilla" ? new Float32Array(BEND_MAX * 2) : null, curveN: 0, curveAt: 0,
        spot: null, tx: 0, tz: 0, pending: false, reached: false, stuck: 0, armRZ: 0, armLZ: 0, baseY: 0, bodyRadius: 0.4,
        rest: new Float32Array(8), sway: 0, backX: 0, backZ: 0, trailing: false, smoke: null, gesture: rand() * TAU,
        heed: 0, look: 0, lookX: 0, lookZ: 0, looking: false,
        server: null, customer: null, serving: null, slotX: 0, slotY: 0, slotZ: 0,
        social: false, wagered: false, favorite: -1, visits: 0, lastLine: -1,
        slide: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, fromYaw: 0, toYaw: 0, t: 0, time: 0, next: "", seat: 0 },
        waypoint: [wp], gait: 0, gaitPhase: 0, gaitMix: 0, closeSide: 0, closeBack: false,
        // What it is about: `job` (serve, patrol, boss, and the escort's fetch, await, escort and escorted), the table it
        // watches and the hand it waits out, its escort partner, the seat's height, the waiter's round of stops.
        job: "", table: -1, hand: -1, partner: null, seatY: 0, loop: 0, stops: [null, null, null],
        lean: 0, cheer: 0, gasp: 0, armUp: 0, handUp: 0, talk: 0, greet: 0, met: 0, mutter: 12 + 13 * rand(),
        // Walking time to the drunk's next stumble, the stumble under way and how many so far.
        walked: 0, restAt: 20 + 20 * rand(), stagger: 0, stumbles: 0,
        // At a gaming table: which (-1 none), and the cues' timers and blends.
        game: -1, gameLean: 0, bet: 0, betK: 0, shrug: 0, shrugK: 0, shake: 0, toss: 0
      };
    });
    const waiters = members.filter(m => m.type === "waiter");
    // The residents: one record a lounge seat the floor offers (filled by `setSpots`), each a lounge cast member in turn.
    const residents = [];
    let strolls = null, capNow = -1, gone = 0, buildPending = true, cursor = 0, routes = 0, bubbles = 0, pollClock = 0, railsBy = null, loungeSeats = null, barWait = null, serviceSpot = null;
    const approaches = new Map(), byKind = {};
    let listener=null;
    // Table talk carries to the next rail. A distant guest still reacts in the room.
    const withinEarshot=m=>!listener || (m.x-listener.x)**2+(m.z-listener.z)**2+(1.5-(listener.y??1.5))**2<9**2;
    const stat = { crowd: 0, walking: 0, sitting: 0, crowdBubbles: 0, routes: 0, lounge: 0, smokers: 0, built: 0 };
    // What the crowd last read of each table, and the hand each reaction last fired for.
    const pots = new Float64Array(TABLE_N), hands = new Float64Array(TABLE_N).fill(-1), winners = new Int32Array(TABLE_N).fill(-1);
    const bigHand = new Float64Array(TABLE_N).fill(-1), allInHand = new Float64Array(TABLE_N).fill(-1), live = new Uint8Array(TABLE_N);
    const view = { pot: 0, phase: "waiting", hand: 0, winner: -1, allIn: false };
    // The give-way grid: the first member in each cell and the next in the same cell, rebuilt at the top of `update`.
    const cellHead = new Int16Array(GCOLS * GROWS), cellNext = new Int16Array(members.length);
    const cellOf = (x, z) => {
      const i = Math.min(GCOLS - 1, Math.max(0, Math.floor((x - GX0) / GRID))), j = Math.min(GROWS - 1, Math.max(0, Math.floor((z - GZ0) / GRID)));
      return j * GCOLS + i;
    };
    const bucket = dt => {
      cellHead.fill(-1);
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        // A line expires on the same clock, including while its speaker is parked.
        if (m.talk > 0 && (m.talk -= dt) <= 0) { m.talk = 0; bubbles--; }
        if (!m.on || !m.root) continue;
        const c = cellOf(m.x, m.z);
        cellNext[k] = cellHead[c]; cellHead[c] = k;
      }
    };

    // ---- places ----
    const near = (x, z, px, pz, r) => (x - px) * (x - px) + (z - pz) * (z - pz) < r * r;
    const spotFree = (s, me) => {
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m !== me && m.on && m.root && (m.spot === s || near(m.x, m.z, s.x, s.z, 1))) return false;
      }
      const bodies = others();
      for (let k = 0; k < bodies.length; k++) if (near(bodies[k].x, bodies[k].z, s.x, s.z, bodies[k].radius + 1)) return false;
      return true;
    };
    // A free spot of the list from a random start, or null.
    const freeIn = (m, list) => {
      const n = list.length, start = Math.floor(m.rand() * n);
      for (let k = 0; k < n; k++) { const s = list[(start + k) % n]; if (s !== m.spot && spotFree(s, m)) return s; }
      return null;
    };
    const freeStroll = m => freeIn(m, strolls) || strolls[Math.floor(m.rand() * strolls.length)];
    // A free stroll a patrol can walk on to without turning back: some way off and, as near as chance allows, ahead.
    const strollOn = m => {
      const ux = Math.sin(m.yaw), uz = Math.cos(m.yaw);
      let best = null, bestScore = -Infinity;
      for (let k = 0; k < strolls.length; k++) {
        const s = strolls[k], dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz);
        if (s === m.spot || d < 9) continue;
        const score = Math.min(.5, (dx * ux + dz * uz) / d) + .6 * m.rand();
        if (score > bestScore && spotFree(s, m)) { bestScore = score; best = s; }
      }
      return best || freeStroll(m);
    };
    const nearest = (list, x, z) => {
      let best = null, bestD = Infinity;
      for (let k = 0; k < list.length; k++) { const s = list[k], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bestD) { bestD = d; best = s; } }
      return best;
    };
    // Where a route to a seat-like spot (stool, cage) ends: the spot when one can, else the nearest point round it, on
    // rings a quarter metre apart out to 4 m, that a walker stands on and a route ends at. Worked out for every such
    // spot whenever the spots change, so nothing a frame calls allocates or searches; any other spot is its own.
    const SEATS = { stool: true, cage: true };
    const findApproach = s => {
      const a = { x: s.x, z: s.z };
      if (walkable(s.x, s.z, s.x, s.z, 0, 2, LEG) && paths.ends(s.x, s.z)) return a;
      for (let ring = 1; ring <= 16; ring++) for (let k = 0; k < 16; k++) {
        const ang = k * Math.PI / 8, x = s.x + Math.sin(ang) * ring * 0.25, z = s.z + Math.cos(ang) * ring * 0.25;
        if (walkable(x, z, x, z, 0, 2, LEG) && paths.ends(x, z)) { a.x = x; a.z = z; return a; }
      }
      return a;
    };
    const approach = s => approaches.get(s) || s;
    const setSpots = list => {
      for (const k of KINDS) byKind[k] = list.filter(s => s.kind === k);
      railsBy = Array.from({ length: TABLE_N }, (_, t) => byKind.rail.filter(s => s.table === t));
      strolls = byKind.stroll;
      approaches.clear();
      for (const s of list) if (SEATS[s.kind]) approaches.set(s, findApproach(s));
      // Where a waiter waits for a place at the bar to come free: a step out into the room from the bar place nearest the
      // service end, on floor a route ends at.
      const pickup = nearest(byKind.bar, BL.pokerTerrace.serviceX, -31.95);
      barWait = pickup ? Object.freeze({ kind: "wait", ...findApproach({ x: pickup.x, z: pickup.z + WAIT_OUT }), yaw: pickup.yaw, table: -1 }) : null;
      if (pickup && barService) {
        // Leave just enough room for the outstretched tray at the counter lip.
        serviceSpot = Object.freeze({ ...pickup, z: pickup.z + .54 });
        // Keep the aquarium mat and its approach free for the four-drink tray.
        byKind.bar = byKind.bar.filter(s => s !== pickup && Math.abs(s.x - BL.pokerTerrace.aquariumMat.x) > .75);
        let n = 0;
        for (const m of waiters) {
          // The fourth waiter queues behind the middle of the line,
          // leaving the lane at the east end of the counter open.
          n++;
          const offset = n === 4 ? 0 : (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 1.65;
          const depth = n === 4 ? 3.8 : n <= 2 ? WAIT_OUT + .55 : .68;
          m.barWait = Object.freeze({ ...barWait, ...findApproach({ x: pickup.x + offset, z: serviceSpot.z + depth }) });
        }
      }
      loungeSeats = lite ? byKind.lounge.filter(s => s.seat === "sofa") : byKind.lounge;
      while (residents.length < loungeSeats.length) {
        const c = C.LOUNGE[residents.length % C.LOUNGE.length], rand = Mth.mulberry32(Mth.fnv1a(c.id) + residents.length);
        residents.push({ id: c.id, traits: c.traits, index: residents.length, root: null, parts: null, baseY: 0, armRZ: 0, armLZ: 0, spot: null,
          poseTime: 0, sip: SIP_GAP * (0.3 + 1.7 * rand()), sipping: -1, heed: rand() * HEED_EVERY, look: 0, lookX: 0, lookZ: 0, looking: false, rand });
      }
      for (let k = 0; k < residents.length; k++) {
        const r = residents[k];
        r.spot = k < loungeSeats.length ? loungeSeats[k] : null;
        if (r.root) seatResident(r);
      }
    };
    const place = (m, x, z, yaw) => {
      m.x = x; m.z = z; m.yaw = m.want = yaw;
      if (m.agent) { m.agent.place(x, z, yaw); return; }
      m.root.position.x = x; m.root.position.y = m.baseY; m.root.position.z = z; m.root.rotation.y = yaw;
    };
    const idle = (m, seconds) => { m.state = "idle"; m.clock = seconds; m.pending = false; m.stuck = 0; m.want = m.yaw; if (m.agent) m.agent.place(m.x, m.z, m.yaw); };
    // Stopped at its place in `state` for `seconds`, turning to face `yaw`.
    const settle = (m, yaw, state, seconds) => {
      m.state = state; m.clock = seconds; m.pending = false; m.stuck = 0; m.want = yaw;
      if (m.agent) { m.yaw = yaw; m.agent.place(m.x, m.z, yaw); }
    };
    const standAt = (m, s) => { place(m, s.x, s.z, s.yaw); m.spot = s; idle(m, 0.5 + m.rand() * 2.5); };

    // ---- building and the cap ----
    // Fill the quietest rail first, counting guests still walking to their places.
    // Leave at least one rail position free for a player to approach the game.
    const gameRails = new Int8Array(BL.pokerModels.GAMES.length);
    const quietRail = m => {
      gameRails.fill(0);
      for (const other of members) if(other!==m && other.on && other.spot?.kind==="game") gameRails[other.spot.game]++;
      const target=Math.min(4,Math.floor((capNow-gone)/8));
      let best=null, count=target;
      const spots=byKind.game, start=Math.floor(m.rand()*spots.length);
      for(let i=0;i<spots.length;i++){
        const s=spots[(start+i)%spots.length];
        if(gameRails[s.game]<count && spotFree(s,m)){
          best=s; count=gameRails[s.game]; if(!count) break;
        }
      }
      return best;
    };
    // A pair from the existing cast meets inside the olive trees. Only the
    // straight, clear promenade lies outside the hall's routing grid.
    const west = BL.pokerGlazing.WEST_X + 3.7;
    const lane = side => ({ kind: "meet", x: west, z: side * .68, yaw: -Math.PI / 2 });
    const lanes = [lane(-1), lane(1)], pair = [null, null];
    let outing = 0, meetTime = 0, departure = 45;
    const available = m => m.on && !m.away && m.root && !m.agent && !m.pending && !m.partner &&
      !m.job && !m.server && m.type !== "drunk" && m.game < 0 && m.table < 0 &&
      (m.state === "idle" || m.state === "walk" || m.state === "chat");
    const invitePair = initial => {
      let a = null, b = null, da = Infinity, db = Infinity;
      for (const m of members) {
        if (initial ? !m.on : !available(m)) continue;
        const d = (m.x - west) ** 2 + m.z ** 2;
        if (m.type === "lady" && d < da) { a = m; da = d; }
        if ((m.type === "businessman" || m.type === "highRoller") && d < db) { b = m; db = d; }
      }
      if (!a || !b) { outing = 8; return; }
      pair[0] = a; pair[1] = b; meetTime = 38;
      for (let i = 0; i < 2; i++) {
        pair[i].job = "promenade";
        if (!initial) go(pair[i], lanes[i]);
      }
    };
    const promenade = dt => {
      if (!pair[0]) { if ((outing -= dt) <= 0) invitePair(false); return; }
      const a = pair[0], b = pair[1];
      if (a.job !== "promenade" || b.job !== "promenade" || a.away || b.away || (meetTime -= dt) <= 0) {
        for (const m of pair) if (m.job === "promenade") {
          m.job = "";
          if (m.state === "meet") idle(m, .5);
          if (m.state === "strollWest") m.want = Math.PI / 2;
        }
        pair[0] = pair[1] = null; outing = 35;
      } else if (a.state === "meet" && b.state === "meet") {
        a.state = b.state = "strollWest";
        a.want = b.want = -Math.PI / 2;
        meetTime = 60;
      }
    };
    const strollWest = (m, dt) => {
      const out = m.want < 0, end = BL.pokerCrossing.HEAD_Z - 14;
      faceTo(m, dt);
      const distance = Math.abs(turnTo(m.yaw,m.want)) < .4 ? 1.25 * dt : 0;
      m.x = Math.max(end, Math.min(west, m.x + (out ? -distance : distance)));
      m.phase = (m.phase + distance * STRIDE) % TAU;
      Cr.poseGait(m, GAIT.walk, m.phase); style(m, true);
      m.root.position.x = m.x; m.root.position.y = m.baseY + BL.pokerGlazing.westSillHeight(m.x);
      if (!quiet && m.job) m.parts.head.rotation.y = Math.sign(m.z) * (out ? -1 : 1) * .33 * Math.max(0,Math.sin(m.gesture));
      if (out && m.x <= end) m.want = Math.PI / 2;
      if (!out && m.x >= west) { m.job = ""; idle(m,.4); }
    };
    const enterFloor=(m,s) => {
      if (m.job === "promenade") {
        const start = lanes[m === pair[0] ? 0 : 1];
        place(m, start.x, start.z, start.yaw); m.state = "meet"; return;
      }
      if (m.barWait && (m.id === "waiter-1" || m.id === "waiter-2") && spotFree(m.barWait, m)) {
        standAt(m, m.barWait);
        return;
      }
      if(m.type==="waiter" && m.id==="waiter-1"){
        const pickup=serveStop(m);
        if(pickup){
          standAt(m,pickup); m.job="serve"; m.loop=1; m.stops[1]=null;
          settle(m,pickup.yaw,"serve",SERVE); return;
        }
      }
      // One arriving guest crosses the sightline to the near dealer, then joins the ordinary rail crowd.
      if(arrival && m.rig==="caveman"){
        arrival=false;
        const rail=nearest(railsBy[1],13,26);
        if(rail && walkable(7.4,27.8,7.4,27.8,0,2,LEG)){
          place(m,7.4,27.8,0);go(m,rail);return;
        }
      }
      if(m.rig==="caveman"){
        const rail=quietRail(m);
        if(rail){ standAt(m,rail); m.game=rail.game; settle(m,rail.yaw,"watch",24+32*m.rand()); return; }
      }
      if(m.type==="security" || m.type==="pitBoss"){
        place(m,s.x,s.z,s.yaw);m.spot=s;next(m);return;
      }
      standAt(m,s);
    };
    // A gorilla's own steps, at its radius.
    const gorillaWalkable = (ax, az, bx, bz, y, height) => walkable(ax, az, bx, bz, y, height, GORILLA);
    const build = m => {
      const s = freeStroll(m);
      if (m.rig === "gorilla") {
        m.agent = BL.agent.create({ groundAt: ground, walkable: gorillaWalkable, form: "ape", x: s.x, z: s.z, heading: s.yaw, scale: GORILLA_SCALE, turnRate: STAFF_TURN });
        m.root = m.agent.root; m.parts = m.agent.parts; m.bodyRadius = GORILLA.bodyRadius;
        dressStaff(m);
        // (the floor's watchers, security and the pit boss, keep a bare head; the waiters wear December's hat)
        if (m.type !== "security" && m.type !== "pitBoss") BL.pokerHoliday.santa(m.agent);
      } else {
        dressed(m, m.traits);
        const p = m.parts, r = m.rest;
        r[0] = p.torso.position.y; r[1] = p.torso.position.z; r[2] = p.head.position.y; r[3] = p.head.position.z;
        r[4] = p.armR.position.y; r[5] = p.armR.position.z; r[6] = p.armL.position.y; r[7] = p.armL.position.z;
        if (p.cigar) m.smoke = smoke({ root, lite, seed: Mth.fnv1a(m.id) });
      }
      S.addChild(root, m.root);
      enterFloor(m, s);
    };
    // A resident sits in her seat for good: the legs forward, the hips at the seat, the skirt over the lap.
    const buildResident = r => {
      dressed(r, r.traits);
      S.addChild(root, r.root);
      seatResident(r);
    };
    const park = m => {
      clearOrder(m);
      if (m.partner) cancelEscort(m);
      // Its bubble goes with it: a caveman's line is hushed, and the count is released at once.
      if (m.talk > 0) { m.talk = 0; bubbles--; stat.crowdBubbles = bubbles; if (!m.agent) fx.hush(m); }
      if(m.drinks) for(const glass of m.drinks) glass.visible=false;
      if(m.parts && !m.agent) BL.pokerModels.bendKnees(m.parts,false);
      m.state = "parked"; m.pending = false; m.n = 0; m.spot = null; m.job = ""; m.table = -1; m.game = -1; m.loop = 0; m.stops.fill(null); m.slide.seat = 0; m.stagger = 0;
      if (m.smoke) m.smoke.hide();
      if (m.root) { m.root.visible = false; if (m.agent) m.agent.place(m.x, m.z, m.yaw); }
    };
    const setCap = n => {
      if (n === capNow) return;
      capNow = n; buildPending = true;
      const on = C.castFor(day, n);
      for (let k = 0; k < members.length; k++) {
        const m = members[k], dealt = on.includes(cast[k]);
        // A guest away for a player stays so, or goes on walking out.
        if (m.away) { if (dealt) continue; m.away = false; gone--; }
        if (dealt === m.on) continue;
        m.on = dealt;
        if (!dealt) park(m);
        else if (m.root) { m.root.visible = true; enterFloor(m, freeStroll(m)); }
      }
    };
    // Whether the view may show m: within a wide cone, so it holds for any lens and screen shape.
    const inView = (m, eye) => {
      const p = eye.position, t = eye.target, fx = t.x - p.x, fy = t.y - p.y, fz = t.z - p.z, dx = m.x - p.x, dy = 1 - p.y, dz = m.z - p.z;
      return fx * dx + fy * dy + fz * dz > VIEW_COS * Math.hypot(fx, fy, fz) * Math.hypot(dx, dy, dz);
    };
    // One guest fewer on the floor for each of the `players` here, never the staff. Out of view of `eye` (the camera) a
    // guest goes at once; with nobody left there, the one in view nearest the arrival mirror walks out through it (`away`
    // and still `on`). As players leave, whoever is still walking out turns back, then one a call comes back in.
    const makeRoom = (players, eye) => {
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m.away && m.on && !inView(m, eye)) { m.on = false; park(m); }
      }
      while (gone < players) {
        let best = null, bestD = Infinity;
        for (let k = members.length - 1; k >= 0; k--) {
          const m = members[k];
          if (!m.on || m.away || m.rig !== "caveman" || m.partner) continue;
          const d = !m.root || !inView(m, eye) ? -1 : m.x * m.x + (m.z - doorZ) ** 2;
          if (d < bestD) { best = m; bestD = d; }
        }
        if (!best) return;
        best.away = true; gone++;
        if (bestD < 0) { best.on = false; park(best); } else recall(best);
      }
      for (let k = 0; k < members.length && gone > players; k++) {
        const m = members[k];
        if (!m.away || !m.on) continue;
        m.away = false; gone--;
        if (m.state === "out") m.state = "in"; else recall(m);
      }
      for (let k = 0; k < members.length && gone > players; k++) {
        const m = members[k];
        if (!m.away) continue;
        m.away = false; gone--; m.on = true;
        if (m.root) { m.root.visible = true; enterFloor(m, freeStroll(m)); } else build(m);
        if (inView(m, eye)) { park(m); m.root.visible = true; place(m, DOOR_X, doorZ + DOOR_OUT, Math.PI); m.state = "in"; }
        return;
      }
    };
    // Its mind changed: it sets off again now, or as soon as it is up from its seat.
    const recall = m => { if (m.state === "walk" || m.state === "idle") next(m); else m.clock = 0; };
    // Who is still to be built, the members on the floor first, then the residents, a piece a step: a staff gorilla's
    // outfit made ready a piece at a time first (clanker-dress.js `outfitSteps`), so the step that builds and dresses it
    // only finds its cloth cached. A member is added to the room only once built and dressed, in one step.
    const slice = { until: 0, budget: BUILD_SLICE, work: 0 }, pause = BL.buildTasks.pause;
    let made = 0;
    const buildSteps = function* () {
      // (BL.buildTasks.run takes its first step at once, inside the frame asking)
      yield;
      slice.until = performance.now() + slice.budget;
      for (;;) {
        let m = null;
        for (let k = 0; k < members.length && !m; k++) if (members[k].on && !members[k].root) m = members[k];
        if (m) {
          if (m.rig === "gorilla" && BL.clankerDress) { yield* BL.clankerDress.outfitSteps(m.type, slice); if (!m.on || m.root) continue; }
          build(m); made++;
        } else {
          for (let k = 0; k < residents.length && !m; k++) if (residents[k].spot && !residents[k].root) m = residents[k];
          if (!m) { buildPending = false; return; }
          buildResident(m); made++;
        }
        yield* pause(slice);
      }
    };
    // The build under way (`building`), stepped between frames by its runner, which marks each step it takes.
    let building = null, starved = 0;
    const buildStop = new AbortController();
    const runner = function* (steps) { for (;;) { starved = 0; if (steps.next().done) return; yield; } };
    const startBuild = () => {
      const steps = building = buildSteps(); starved = 0;
      BL.buildTasks.run(runner(steps), "poker", buildStop.signal).then(() => { if (building === steps) building = null; },
        e => { if (building === steps) building = null; if (!buildStop.signal.aborted) throw e; });
    };
    // A frame's own step, after BUILD_STARVED frames without one between them: one member (or more, within BUILD_BUDGET).
    const buildInFrame = () => {
      const budget = slice.budget;
      slice.budget = BUILD_BUDGET; slice.until = performance.now() + BUILD_BUDGET;
      // at least one whole member a frame, as before the build moved between frames, however many outfit pieces it takes
      const was = made;
      try { while (building && (made === was || performance.now() < slice.until)) if (building.next().done) building = null; }
      finally { slice.budget = budget; }
    };

    // ---- routes ----
    // Ask for a route to (x, z) at `spot`; the router serves a few requests a frame, in turn round the pool.
    let routesWaiting = false;
    const send = (m, x, z, spot) => { routesWaiting = true; m.tx = x; m.tz = z; m.spot = spot; m.pending = true; m.reached = false; };
    // To a spot: a seat-like one by its approach, any other to the spot itself.
    const go = (m, s) => { const a = approach(s); send(m, a.x, a.z, s); };
    const planOne = () => {
      for (let k = 0; k < members.length; k++) {
        const m = members[(cursor + k) % members.length];
        if (!m.pending) continue;
        cursor = (m.index + 1) % members.length;
        m.pending = false; routes++;
        const hx = m.agent?.walking ? Math.sin(m.yaw) : 0, hz = m.agent?.walking ? Math.cos(m.yaw) : 0, on = hx || hz ? paths.lead(m.x, m.z, hx, hz) : 0;
        m.n = paths.find(m.x + hx * on, m.z + hz * on, m.tx, m.tz, m.route); m.i = 0;
        // No route: it goes somewhere else instead, letting go of an escort.
        if (m.n === 0 && m.job === "patrol") next(m);
        else if (m.n === 0) { if (m.partner) cancelEscort(m); m.spot = null; m.job = m.job === "boss" ? "" : m.job; idle(m, 0.5); }
        else { m.state = "walk"; if (m.agent) setOff(m); }
        return true;
      }
      routesWaiting = false;
      return false;
    };
    const plan = () => {
      if (!routesWaiting) return;
      const t0 = performance.now();
      for (let k = 0; k < ROUTES_MAX; k++) if (!planOne() || performance.now() - t0 > ROUTE_BUDGET) return;
    };
    // The next spot by the guest's weights, for the high roller the busiest table's rail.
    const guestSpot = m => {
      // The regulars keep different first stops on different nights.
      if (!m.wagered && !m.social && REGULARS[m.id] && ((day+m.index+m.visits)&1)) {
        const stop = freeIn(m,byKind.bar);
        if (stop) return stop;
      }
      // Guests remember their last bet across visits. Social guests stop to
      // talk first, regulars try their familiar rail before a quieter game.
      if (m.type !== "drunk") {
        if (!m.social && (m.wagered || m.type === "lady")) {
          const chat = freeIn(m, byKind.group) || freeIn(m, byKind.bar);
          if (chat) return chat;
        }
        if (m.favorite >= 0 && !m.wagered && m.rand() < .7) {
          for (const s of byKind.game) if (s.game === m.favorite && spotFree(s,m)) return s;
        }
      }
      const rail=quietRail(m);
      if(rail) return rail;
      const d = DEST[m.type];
      let r = m.rand() * d.sum, kind = "stroll";
      for (let k = 0; k < d.kinds.length; k++) { r -= d.weights[k]; if (r < 0) { kind = d.kinds[k]; break; } }
      let s = null;
      if (kind === "rail" && m.type === "highRoller") {
        let best = 0;
        for (let t = 1; t < TABLE_N; t++) if (pots[t] > pots[best]) best = t;
        s = freeIn(m, railsBy[best]);
      }
      if (!s && kind !== "stroll") s = freeIn(m, byKind[kind]);
      return s || freeStroll(m);
    };
    // The waiter's round: collect the two drinks at the Whale Watch's service end, then a free
    // rail place at each of two different tables, a drink at each, `SERVE` s at every stop, and back to the bar. `stops[k]`
    // is where stop k was last sent, cleared as the stop before it is reached, so a stop asked for again with its place
    // still set was not got to (no route, a route that stopped short, held up): that place, and at a table that table,
    // is passed over. Null with nowhere free.
    // Reserve the adjacent rail for a customer. The waiter and guest both
    // use the ordinary route queue. No empty table gets a floating glass.
    const clearOrder = m => {
      const waiter = m.server || m, guest = waiter.customer;
      if (!guest) return;
      if (guest.state === "watch" && guest.spot) guest.want = guest.spot.yaw;
      guest.server = waiter.customer = null;
      const glass = waiter.serving;
      if (glass) {
        guest.parts.armL.rotation.y = 0;
        glass.position.x = waiter.slotX; glass.position.y = waiter.slotY; glass.position.z = waiter.slotZ;
        glass.rotation.x = 0;
        BL.pokerTerrace.fillGlass(glass,0); glass.top.visible = false;
        waiter.serving = null;
      }
    };
    const orderAt = (m, s) => {
      let seat = null, pick = null, best = 13*13;
      for (const rail of railsBy[s.table]) {
        if (rail === s || !near(rail.x,rail.z,s.x,s.z,1.6)) continue;
        for (const g of members) {
          if (g.on && !g.away && !g.server && !g.agent && g.type !== "drunk" && g.spot === rail && g.state === "watch" && !g.pending) {
            pick = g; seat = rail; break;
          }
        }
        if (pick) break;
        if (spotFree(rail,m)) seat = rail;
      }
      if (!seat) return;
      if (!pick) {
        for (const g of members) if (available(g)) {
          const d = (g.x-seat.x)**2 + (g.z-seat.z)**2;
          if (d < best) { best = d; pick = g; }
        }
        if (!pick) return;
        go(pick,seat);
      }
      m.customer = pick; pick.server = m;
    };
    // Only a glass in flight needs the two transforms. Keep its original
    // tray parent and slot so a canceled visit can unwind without reparenting.
    const inverse = Mth.mat4.create(), grip = new Float32Array(3);
    const exchange = (m, calm) => {
      const g = m.customer;
      if (!g || (g.state !== "watch" && g.state !== "sit") || g.pending || g.away || !near(m.x,m.z,g.x,g.z,1.85)) return;
      const glass = m.drinks[m.spot === m.stops[1] ? 0 : 1];
      if (!m.serving) {
        if (!glass.visible || m.clock < 3.2) return;
        m.serving = glass;
        m.slotX = glass.position.x; m.slotY = glass.position.y; m.slotZ = glass.position.z;
        g.want = Math.atan2(m.x-g.x,m.z-g.z);
      }
      const t = SERVE - m.clock;
      const mix = Math.max(0,Math.min(1,(t-.4)/.68,(3.55-t)/.68));
      const k = calm ? +(mix > .5) : mix*mix*(3-2*mix);
      const sip = calm ? 0 : Math.sin(Math.PI*Math.max(0,Math.min(1,(t-1.16)/1.54)));
      g.parts.armL.rotation.x = -.77 - .54*k - .46*sip;
      g.parts.armL.rotation.y = -.54*sip;
      g.parts.head.rotation.x = -.14*sip;
      // The free hand can bend at the elbow independently of the other arm.
      const h = g.parts.fingersL.world;
      Mth.mat4.invert(inverse,glass.parent.world);
      Mth.mat4.transformPoint(grip,inverse,h[12],h[13],h[14]);
      glass.position.x = m.slotX + (grip[0]-m.slotX)*k;
      glass.position.y = m.slotY + (grip[1]-.09-m.slotY)*k + .43*k*(1-k);
      glass.position.z = m.slotZ + (grip[2]-m.slotZ)*k;
      glass.rotation.x = -.36*sip;
      const level = Math.max(0,Math.min(1,(2.48-t)/.86));
      BL.pokerTerrace.fillGlass(glass,level);
      if (!level) glass.top.visible = false;
      if (t >= 3.55) clearOrder(m);
    };
    const serveStop = m => {
      const k = m.loop, failed = m.stops[k];
      let s = null;
      if (k === 0 && serviceSpot) {
        // Only reserve the counter from nearby. A blocked waiter who is
        // already at its waiting place must release the old reservation too.
        if (m.spot === serviceSpot) m.spot = null;
        if (barService.callWaiter && serviceSpot !== failed && near(m.x, m.z, serviceSpot.x, serviceSpot.z, 4.5) && spotFree(serviceSpot, m)) s = serviceSpot;
      } else if (k === 0) {
        let best = Infinity;
        for (const b of byKind.bar) {
          const d = (b.x - BL.pokerTerrace.serviceX) ** 2 + (b.z + 31.95) ** 2;
          if (d < best && b !== failed && spotFree(b, m)) { best = d; s = b; }
        }
      } else {
        // The second tray glass can go to a seated patron. Reserve only a
        // reachable bar stop and leave the stool and its occupant in place.
        if (k === 2 && barService && !failed) {
          for (const guest of members) {
            if (!guest.on || guest.away || guest.pending || guest.server || guest.agent || guest.job ||
                guest.state !== "sit" || guest.spot?.kind !== "stool" || guest.clock < 5) continue;
            for (const b of byKind.bar) {
              if (!near(b.x,b.z,guest.x,guest.z,1.78) || !spotFree(b,m)) continue;
              m.customer=guest; guest.server=m;
              m.stops[k]=b;
              return b;
            }
          }
        }
        // Never the table it served just before, nor one it could not get to.
        const skip = failed ? failed.table : -1, before = m.stops[3 - k], prior = before ? before.table : -1;
        for (let n = 0, t = Math.floor(m.rand() * TABLE_N); n < TABLE_N && !s; n++, t = (t + 1) % TABLE_N) if (t !== skip && t !== prior) s = freeIn(m, railsBy[t]);
      }
      if (k && s && barService) orderAt(m,s);
      m.stops[k] = s;
      return s;
    };
    // Where to go next, by type.
    const next = m => {
      if (m.server || m.customer) clearOrder(m);
      m.stuck = 0; m.game = -1;
      if (m.partner) cancelEscort(m);
      if (m.job !== "boss") m.table = -1;
      if (m.away) { m.job = "leave"; send(m, -DOOR_X, doorZ - DOOR_IN, null); return; }
      // Stagger departures. The guest remains in the pool during the
      // crossing, separate from the places surrendered to live players.
      if (m.social && m.wagered && departure <= 0 && m.type !== "drunk") {
        departure = 24 + m.rand()*18;
        m.job = "depart"; send(m,-DOOR_X,doorZ-DOOR_IN,null); return;
      }
      let s;
      // With no bar place free it waits a step from the bar, not where its last stop left it.
      if (m.type === "waiter") {
        const wait = m.barWait || barWait;
        m.job = "serve";
        s = serveStop(m) || (m.loop === 0 && wait && !near(m.x, m.z, wait.x, wait.z, REACH) ? wait : null);
      }
      else if (m.type === "security" || m.type === "pitBoss") {
        if (m.job === "boss") s = freeIn(m, railsBy[m.table]) || railsBy[m.table][0];
        if (!s) { m.job = "patrol"; s = m.agent.walking ? strollOn(m) : freeStroll(m); }
      } else { m.job = ""; s = guestSpot(m); }
      if(s) go(m, s); else idle(m,2+m.rand());
    };
    // At the end of its route: `reached` when the route ended at the target, else it stopped short of it and goes on.
    const arrive = m => {
      const last = (m.n - 1) * 2, s = m.spot;
      m.reached = near(m.route[last], m.route[last + 1], m.tx, m.tz, REACH);
      if (m.job === "patrol") { next(m); return; }
      if (m.job === "fetch") { escortGo(m); return; }
      if (m.away) { if (m.reached && m.job === "leave") m.state = "out"; else idle(m, 0.5); return; }
      if (m.job === "escort") { if (m.partner) m.partner.partner = null; m.partner = null; m.job = ""; next(m); return; }
      if (m.job === "depart" && m.reached) { m.state = "out"; return; }
      if (!m.reached || !s) {
        if (m.job === "escorted") { if (m.partner) cancelEscort(m); m.job = ""; }
        idle(m, m.reached ? 2 + m.rand() * 4 : 0.5);
        return;
      }
      if (m.job === "promenade" && s.kind === "meet") {
        settle(m, s.yaw, "meet", 0); return;
      }
      if (m.job === "serve") {
        // Come to wait by the bar: no stop of the round, so it looks again shortly.
        if (s !== m.stops[m.loop]) idle(m, 1 + m.rand());
        else {
          m.loop = (m.loop + 1) % 3; m.stops[m.loop] = null;
          if (s === serviceSpot) {
            // Finish the last fraction of a step square to the bar, within arm's reach.
            m.clock = SERVE;
            slideTo(m, s.x, s.z, s.yaw, .42, "serve");
          } else {
            const g = m.customer;
            turnIn(m, g ? Math.atan2(g.x-m.x,g.z-m.z) : s.yaw, "serve", SERVE);
          }
        }
      }
      else if (m.job === "boss") { m.table = s.table; turnIn(m, s.yaw, "watch", Infinity); }
      else if (m.job === "escorted" || SEAT_Y[s.kind] !== undefined) sitDown(m, s, m.job === "escorted" ? ESCORT_SIT : 15 + 25 * m.rand());
      else if (s.kind === "game") { m.table = -1; m.game = s.game; settle(m, s.yaw, "watch", 18 + 24 * m.rand()); }
      else if (s.kind === "rail" || s.kind === "cage" || s.kind === "rope") {
        // With no gaming table to bet at, a poker rail watched counts as the guest's outing, so it still goes home.
        if (s.kind === "rail" && !gameRails.length) m.wagered = true;
        m.table = s.table; settle(m, s.yaw, "watch", s.kind === "cage" ? 5 + 4 * m.rand() : 6 + 14 * m.rand());
      }
      else if (s.kind === "glass") settle(m, s.yaw, "watch", 8 + 12 * m.rand());
      else if (s.kind === "group" || s.kind === "bar") {
        m.social = true;
        settle(m, s.yaw, "chat", s.kind === "group" ? 10 + 15 * m.rand() : 6 + 10 * m.rand());
      }
      else idle(m, 2 + m.rand() * 4);
    };
    // Straight to (x, z) over `seconds`, eased, with no walkable test, then into state `next`: a seat's last gap.
    const slideTo = (m, x, z, yaw, seconds, next) => {
      const s = m.slide;
      s.fromX = m.x; s.fromZ = m.z; s.toX = x; s.toZ = z; s.fromYaw = m.yaw; s.toYaw = yaw; s.t = 0; s.time = seconds; s.next = next;
      m.state = "slide"; m.pending = false; m.n = 0;
    };
    const slideIn = (m, x, z, yaw, seconds, next) => { m.backX = m.x; m.backZ = m.z; slideTo(m, x, z, yaw, seconds, next); };
    const slideOut = (m, seconds, next) => slideTo(m, m.backX, m.backZ, Math.atan2(m.backX - m.x, m.backZ - m.z), seconds, next);
    // A member of staff turns where it stands to face `yaw`, at its walking turn, then into state `next` for `seconds`.
    const turnIn = (m, yaw, next, seconds) => { m.clock = seconds; slideTo(m, m.x, m.z, yaw, Math.abs(turnTo(m.yaw, yaw)) * 1.5 / STAFF_TURN, next); };
    // Off along the route just found, bent into a curve from wherever it is heading.
    const setOff = m => {
      const on = m.agent.walking;
      m.curveN = paths.bend(m.x, m.z, on ? Math.sin(m.yaw) : 0, on ? Math.cos(m.yaw) : 0, m.route, m.n, m.curve);
      m.curveAt = 0; aimAhead(m); walkAgent(m);
    };
    const aimAhead = m => {
      const c = m.curve, w = m.waypoint[0];
      while (m.curveAt < m.curveN - 1 && near(c[m.curveAt * 2], c[m.curveAt * 2 + 1], m.x, m.z, AHEAD)) m.curveAt++;
      w.x = c[m.curveAt * 2]; w.z = c[m.curveAt * 2 + 1];
    };
    const walkAgent = m => {
      m.agent.walk(m.waypoint);
      // As in the Arcade, gallop keeps steer from re-rolling the gait mid-stride. Staff walk upright over it.
      m.agent.setGait("gallop"); m.agent.setGait("upright");
    };
    // Sitting down blends from where the route ended onto the seat in 0.4 s, and standing up back the same way.
    const sitDown = (m, s, seconds) => {
      // `seatY` is where the hip comes to rest: the seat's top and the sitter's lift over it.
      m.seatY = (SEAT_Y[s.kind] ?? FLOOR_SEAT) + sitLift(m); m.clock = seconds;
      slideIn(m, s.x, s.z, s.yaw, SIT_BLEND, "sit"); m.slide.seat = 1;
    };
    const standUp = m => {
      if (m.job === "escorted") { m.job = ""; m.stumbles = 0; if (m.partner) cancelEscort(m); }
      slideOut(m, SIT_BLEND, "idle"); m.slide.seat = -1;
    };

    // ---- the drunk's escort ----
    // After his third stumble the nearest security comes over, walks him to a bar stool to sober up, and resumes its patrol once he is on his way to the seat's end of the route.
    // It comes up on his far side from that seat, so he never walks through it as they set off.
    const escortTo = d => nearest(byKind.stool, d.x, d.z);
    const startEscort = d => {
      let sec = null, best = Infinity;
      for (let k = 0; k < members.length; k++) {
        const o = members[k];
        if (o.type !== "security" || !o.on || !o.root || o.partner) continue;
        const dd = (o.x - d.x) ** 2 + (o.z - d.z) ** 2;
        if (dd < best) { best = dd; sec = o; }
      }
      if (!sec) { d.stumbles = 0; return; }
      d.partner = sec; sec.partner = d; d.job = "wait"; d.spot = null; d.n = 0; d.pending = false; d.state = "escort";
      const to = escortTo(d), dx = d.x - to.x, dz = d.z - to.z, l = Math.hypot(dx, dz) || 1;
      sec.job = "fetch"; send(sec, d.x + dx / l * 1.1, d.z + dz / l * 1.1, null);
    };
    const escortGo = sec => {
      const d = sec.partner;
      d.job = "escorted"; go(d, escortTo(d));
      sec.job = "await"; settle(sec, sec.yaw, "escort", 0);
    };
    // Once the drunk has his route, security walks the same one behind him.
    const follow = sec => {
      const d = sec.partner;
      if (d.state !== "walk" || d.pending || d.job !== "escorted") return;
      sec.route.set(d.route); sec.n = d.n; sec.i = 0; sec.tx = d.tx; sec.tz = d.tz; sec.spot = null;
      sec.job = "escort"; sec.state = "walk"; sec.stuck = 0; setOff(sec);
    };
    const cancelEscort = m => {
      const o = m.partner, d = m.type === "drunk" ? m : o, sec = d === m ? o : m;
      m.partner = o.partner = null; d.stumbles = 0; d.job = sec.job = "";
      if (o === sec) next(sec);
      else if (o.state === "escort") idle(o, 0.5);
    };

    // ---- giving way ----
    // Whether a body of radius r at (x, z) stands within `LOOK` m ahead of m along (ux, uz).
    const inPath = (m, ux, uz, x, z, r) => {
      const rx = x - m.x, rz = z - m.z, t = rx * ux + rz * uz;
      return t > 0 && t <= LOOK + r && Math.abs(rx * uz - rz * ux) < r + m.bodyRadius;
    };
    // The members bucketed in the 3 by 3 cells round m: `LOOK` plus two bodies' radii is under a cell, so nothing in its
    // path stands further out. Players' bodies never hold a member up: it walks on through them.
    const blocked = (m, ux, uz) => {
      const ci = Math.min(GCOLS - 1, Math.max(0, Math.floor((m.x - GX0) / GRID))), cj = Math.min(GROWS - 1, Math.max(0, Math.floor((m.z - GZ0) / GRID)));
      for (let j = Math.max(0, cj - 1); j <= Math.min(GROWS - 1, cj + 1); j++) for (let i = Math.max(0, ci - 1); i <= Math.min(GCOLS - 1, ci + 1); i++) {
        for (let k = cellHead[j * GCOLS + i]; k >= 0; k = cellNext[k]) {
          const o = members[k];
          if (o === m || o === m.partner || !o.on || !o.root || (o.rank > m.rank || o.rank === m.rank && o.index > m.index)) continue;
          if (inPath(m, ux, uz, o.x, o.z, o.bodyRadius)) return true;
        }
      }
      return false;
    };
    // Stopped: after `WAIT` it asks for the route again, after twice that it goes somewhere else.
    const hold = (m, dt) => {
      // A patrol takes another aisle as soon as a body or a drawn-out chair blocks this one.
      if (m.job === "patrol") { next(m); return; }
      const was = m.stuck;
      m.stuck += dt;
      if (m.stuck >= 2 * WAIT) {
        // On its way out it tries another place first, then the mirror again from there.
        if (m.job === "leave") { m.stuck = 0; m.job = ""; go(m, guestSpot(m)); }
        else next(m);
      }
      else if (was < WAIT && m.stuck >= WAIT) send(m, m.tx, m.tz, m.spot);
    };

    // ---- speech and reactions ----
    // A line from the member's type, only while fewer than two crowd bubbles are up and its own is down.
    const sayLine = (m, line) => {
      if (bubbles >= BUBBLES || m.talk > 0 || !withinEarshot(m)) return false;
      if (m.agent) fx.sayAt(m.x, GORILLA_SAY_Y, m.z, line, SAY); else fx.say(m, line, SAY);
      m.talk = TALK; bubbles++;
      return true;
    };
    const speak = m => {
      if (bubbles >= BUBBLES || m.talk > 0) return false;
      const lines = LINES[m.type];
      let i = Math.floor(m.rand() * lines.length);
      if (i === m.lastLine) i = (i + 1) % lines.length;
      if (!sayLine(m, lines[i])) return false;
      m.lastLine = i; return true;
    };
    const greet = m => {
      const lines = REGULARS[m.id];
      if (!lines || m.met >= lines.length) return speak(m);
      if (!sayLine(m, lines[m.met])) return false;
      m.met++;
      return true;
    };
    // The rail has its own reaction. Up to three nearby bystanders join in.
    const celebrate = (t,royal = false) => {
      const p = BL.pokerModels.TABLES[t];
      let count = 0;
      for (const m of members) {
        if (!available(m) || m.state === "walk" || !near(m.x,m.z,p.x,p.z,royal ? 9 : 6)) continue;
        m.cheer = royal ? 2*CHEER : CHEER;
        if (!count && royal) sayLine(m,"A royal flush!");
        if (++count === (royal ? 6 : 3)) break;
      }
    };
    // The guests watching table t cheer or put a hand to their head, and one of them says something.
    const react = (t, cheer) => {
      let said = false;
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (!m.on || !m.root || m.agent || m.state !== "watch" || m.table !== t) continue;
        if (cheer) m.cheer = CHEER; else m.gasp = GASP;
        if (!said) said = speak(m);
      }
    };
    // ---- the gaming tables ----
    // Whether m stands watching gaming table g.
    const atGame = (m, g) => m.on && m.root && !m.agent && m.game === g && m.state === "watch";
    // A cue from gaming table g to the guests standing at it (see `GAME`), lasting `seconds` where it lasts; returns how
    // many took it (for a bet, how many reached in).
    const gameCue = (g, cue, seconds) => {
      let n = 0, cheered = 0;
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (!atGame(m, g)) continue;
        if (cue === GAME.BET) { if (m.rand() < 0.75) { m.bet = seconds; m.wagered = true; m.favorite = g; n++; } continue; }
        n++;
        if (cue === GAME.LEAN) m.gameLean = seconds;
        else if (cue === GAME.CHEER) m.cheer = CHEER;
        else if (cue === GAME.GROAN) m.gasp = GASP;
        else if (cue === GAME.SPLIT) {
          if (cheered < 1 || cheered < 2 && m.rand() < 0.35) { m.cheer = CHEER; cheered++; }
          else if (m.rand() < 0.5) m.gasp = GASP; else m.shrug = SHRUG_TIME;
        } else if ((cue === GAME.SHAKE || cue === GAME.TOSS) && m.spot && m.spot.role === "shooter") {
          if (cue === GAME.SHAKE) m.shake = seconds; else { m.shake = 0; m.toss = TOSS; }
        } else if (cue === GAME.SHAKE || cue === GAME.TOSS) n--;
      }
      return n;
    };
    // One guest at gaming table g says `line` (one cheering, when `cheering`, if any is), within the bubbles' cap.
    const gameSay = (g, line, cheering) => {
      let pick = null;
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (!atGame(m, g) || m.talk > 0 || !withinEarshot(m)) continue;
        if (!pick || cheering && m.cheer > 0 && !(pick.cheer > 0)) pick = m;
      }
      return !!pick && sayLine(pick, line);
    };
    // The guest standing at gaming table g's shooter's place, or null; whether its place `slot` is taken; how many stand at it.
    const gameShooter = g => { for (let k = 0; k < members.length; k++) { const m = members[k]; if (atGame(m, g) && m.spot && m.spot.role === "shooter") return m; } return null; };
    const gameAt = (g, slot) => { for (let k = 0; k < members.length; k++) { const m = members[k]; if (atGame(m, g) && m.spot && m.spot.slot === slot) return true; } return false; };
    const gameCount = g => { let n = 0; for (let k = 0; k < members.length; k++) if (atGame(members[k], g)) n++; return n; };
    // A big pot: the pit boss walks to that table's rail and watches until the hand is over.
    const bossTo = (t, hand) => {
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m.type !== "pitBoss" || !m.on || !m.root || m.job === "boss") continue;
        m.job = "boss"; m.table = t; m.hand = hand; next(m);
      }
    };
    // Invite at most two nearby guests once per significant hand. Their
    // existing route slots and the normal rail reservations bound the work.
    const gather = t => {
      const table = BL.pokerModels.TABLES[t];
      for (let n = 0; n < 2; n++) {
        let guest = null, best = 11*11;
        for (const m of members) if (available(m)) {
          const d = (m.x-table.x)**2 + (m.z-table.z)**2;
          if (d < best) { best = d; guest = m; }
        }
        if (!guest) return;
        const s = freeIn(guest,railsBy[t]);
        if (!s) return;
        go(guest,s);
      }
    };
    const poll = () => {
      for (let t = 0; t < TABLE_N; t++) {
        publicState(t, view);
        const pot = view.pot, phase = view.phase, hand = view.hand, winner = view.winner, allIn = view.allIn, playing = phase !== "waiting";
        live[t] = playing ? 1 : 0;
        if (playing && winner < 0 && (pot >= BIG_POT || allIn) && bigHand[t] !== hand && allInHand[t] !== hand) gather(t);
        if (playing && pot >= BIG_POT && bigHand[t] !== hand) { bigHand[t] = hand; bossTo(t, hand); }
        if (playing && allIn && allInHand[t] !== hand) { allInHand[t] = hand; react(t, false); }
        if (hand === hands[t] && winners[t] < 0 && winner >= 0) react(t, true);
        pots[t] = pot; hands[t] = hand; winners[t] = winner;
      }
    };
    // Whether table t's hand is a big pot still being played: not won, and not cancelled back to waiting.
    const bigLive = t => t >= 0 && live[t] === 1 && bigHand[t] === hands[t] && winners[t] < 0;

    // ---- poses ----
    // The body leaned forward by `lean` from the hips: the torso turns, and the head and arms, which hang from the
    // root beside it, move round the torso's pivot with it.
    const leanBody = (m, lean) => {
      const p = m.parts, r = m.rest, c = Math.cos(lean), s = Math.sin(lean), ty = r[0], tz = r[1];
      p.torso.rotation.x = lean;
      p.head.position.y = ty + (r[2] - ty) * c - (r[3] - tz) * s; p.head.position.z = tz + (r[2] - ty) * s + (r[3] - tz) * c;
      p.armR.position.y = ty + (r[4] - ty) * c - (r[5] - tz) * s; p.armR.position.z = tz + (r[4] - ty) * s + (r[5] - tz) * c;
      p.armL.position.y = ty + (r[6] - ty) * c - (r[7] - tz) * s; p.armL.position.z = tz + (r[6] - ty) * s + (r[7] - tz) * c;
    };
    const roll = (m, angle) => { const p = m.parts; p.torso.poseLean = p.head.poseLean = p.armR.poseLean = p.armL.poseLean = angle; };
    // The type's style over the gait the crew posed, walking or standing, then the reactions: leaning in, both arms up
    // for a cheer (settling back as the crew's does), the free hand to the head at an all in, and in a group or at the
    // bar the free hand talking now and then.
    let conversation = 0, quiet = false;
    const style = (m, walking) => {
      const p = m.parts, ph = m.phase, swing = walking ? Math.sin(ph) : 0;
      let lean = 0, headX = 0;
      p.head.rotation.z = m.root.rotation.z = 0;
      p.head.rotation.y = m.look;
      if (!quiet && m.state === "sit") {
        const settle = .5 + .5*Math.sin(.81*m.gesture + m.index);
        lean += .055*settle;
        p.armL.rotation.x -= .2 + .16*settle;
        headX -= .03*settle;
      }
      if (m.type === "highRoller") {
        lean = -0.08;
        p.armR.rotation.x = -0.2 - swing * 0.06; p.armL.rotation.x = -0.2 + swing * 0.06;
      } else if (m.type === "businessman") {
        lean = 0.12; p.armR.rotation.x = -0.05;
      } else if (m.type === "lady") {
        p.legR.rotation.x *= 0.55; p.legL.rotation.x *= 0.55;
        m.root.rotation.z = 0.04 * swing;
      } else if (m.type === "drunk") {
        const w = m.cycle * TAU / DRUNK_PERIOD;
        roll(m, (m.stagger > 0 ? 0.4 : 0.18) * Math.sin(w));
        p.head.rotation.z = 0.22 * Math.sin(w * 1.3 + 1); headX = 0.12;
      }
      if (!walking && m.state === "chat" && !quiet) {
        // Opposite seats take turns. Listeners acknowledge the end of a
        // phrase while the speaker uses the free hand, keeping glasses level.
        const phase = m.spot?.kind === "group" ? conversation + m.spot.yaw : m.gesture;
        const voice = Math.max(0, Math.sin(phase)), listen = Math.max(0, -Math.sin(phase));
        const beat = .5 + .5 * Math.sin(3.1 * m.gesture + m.index);
        const accent = Math.max(0, Math.sin(m.gesture * .83 + m.index));
        const talk = voice * voice * (.35 + .46 * beat + .19 * accent);
        p.armL.rotation.x -= .72 * talk;
        p.armL.rotation.z += .18 * talk * beat;
        const nod = listen * listen * beat * (.55 + .45 * accent);
        p.head.rotation.z = .072 * listen * Math.sin(m.gesture + m.index);
        headX += .16 * nod - .067 * talk;
        lean += .052 * listen + .026 * nod;
      }
      lean += m.lean;
      // At a gaming table, leaning on its rail, further in while the wheel slows or the dice fly.
      if (!walking && m.game >= 0 && m.state === "watch") {
        const rest = .5 + .5*Math.sin(m.gesture*.4 + m.index);
        lean += GAME_LEAN + .08*rest + (m.gameLean > 0 ? GAME_IN : 0);
        p.armL.rotation.x -= .22 + .36*rest;
      }
      if (!quiet && m.armUp > .01) lean -= .06 * m.armUp;
      leanBody(m, lean);
      if (m.betK > 0.01) p.armR.rotation.x += (BET_ARM - p.armR.rotation.x) * m.betK;
      if (m.shrugK > 0.01) { p.armR.rotation.z -= SHRUG * m.shrugK; p.armL.rotation.z += SHRUG * m.shrugK; p.armL.rotation.x += (-0.7 - p.armL.rotation.x) * m.shrugK; headX += 0.1 * m.shrugK; }
      // The shooter shakes the dice overhead, then throws them down the table.
      if (m.shake > 0) p.armR.rotation.x = -2.3 + 0.28 * Math.sin(m.shake * 30);
      else if (m.toss > 0) { const k = 1 - m.toss / TOSS; p.armR.rotation.x = -2.3 + 1.5 * k * k * (3 - 2 * k); }
      if (m.armUp > 0.01) {
        // Let spectators react at different speeds to the same win.
        const k = m.armUp, wave = quiet ? 0 : Math.sin(m.cheer * (11 + m.index % 5) + m.index) * .35;
        p.armR.rotation.x += (-2.6 + wave - p.armR.rotation.x) * k; p.armL.rotation.x += (-2.6 - wave - p.armL.rotation.x) * k;
        if (!quiet) p.head.rotation.z = k * wave * .24;
        headX -= 0.15 * k;
      } else if (m.handUp > 0.01) {
        p.armL.rotation.x += (-2.7 - p.armL.rotation.x) * m.handUp;
        headX += 0.15 * m.handUp;
      }
      // A glass stays upright whatever the arm holding it does.
      if (m.traits.outfit.item === "glass" || m.traits.outfit.item === "martini") p.club.rotation.x = -p.armR.rotation.x;
      if (!quiet && !walking && m.met && m.greet > GREET_EVERY-.75) headX += .15*Math.sin((GREET_EVERY-m.greet)*Math.PI/.75);
      p.head.rotation.x = headX;
    };
    const stand = m => { Cr.poseGait(m, GAIT.stand); style(m, false); };
    // Seated by k (0 standing, 1 sitting): the legs forward as the room's bots sit, the hips at the seat's height, a
    // short skirt tipped over the lap.
    const sitPose = (m, k) => {
      const p = m.parts;
      BL.pokerModels.bendKnees(p,k>=.55);
      if (!p.shinR || k < .55) {
        p.legR.rotation.x += (SIT_LEGS - p.legR.rotation.x) * k; p.legL.rotation.x += (SIT_LEGS - p.legL.rotation.x) * k;
      }
      m.root.position.y = m.baseY + (m.seatY - m.baseY) * k;
      if (p.skirt) p.skirt.rotation.x = SKIRT_SIT * k;
    };
    const faceTo = (m, dt) => { m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, m.want))); m.root.rotation.y = m.yaw; };

    // ---- walking ----
    const walkCaveman = (m, dt, poseDue) => {
      if (m.pending) { stand(m); return; }
      const tx = m.route[m.i * 2], tz = m.route[m.i * 2 + 1], d = Math.hypot(tx - m.x, tz - m.z);
      const ux = d > 1e-6 ? (tx - m.x) / d : Math.sin(m.yaw), uz = d > 1e-6 ? (tz - m.z) / d : Math.cos(m.yaw);
      const v = m.speed;
      if (blocked(m, ux, uz)) { hold(m, dt); stand(m); return; }
      let step = v * dt, nx = m.x, nz = m.z, i = m.i;
      while (step > 0 && i < m.n) {
        const ax = m.route[i * 2] - nx, az = m.route[i * 2 + 1] - nz, left = Math.hypot(ax, az);
        if (left <= step) { nx += ax; nz += az; step -= left; i++; } else { nx += ax / left * step; nz += az / left * step; step = 0; }
      }
      if (!walkable(m.x, m.z, nx, nz, 0, 2, STEP)) { hold(m, dt); stand(m); return; }
      if (nx !== m.x || nz !== m.z) m.stuck = 0;
      m.x = nx; m.z = nz; m.i = i;
      m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, Math.atan2(ux, uz))));
      m.phase += dt * v * STRIDE;
      if (m.phase > 2 * TAU) m.phase -= 2 * TAU;
      if (poseDue) { Cr.poseGait(m, GAIT.walk, m.phase); style(m, true); }
      // The drunk weaves across his route, never into anything.
      let ox = 0, oz = 0;
      if (m.type === "drunk") {
        m.cycle = (m.cycle + dt) % DRUNK_PERIOD;
        const o = DRUNK_SWAY * Math.sin(m.cycle * TAU / DRUNK_PERIOD), sx = m.x + uz * o, sz = m.z - ux * o;
        m.sway = Mth.damp(m.sway, walkable(sx, sz, sx, sz, 0, 2, STEP) ? 1 : 0, 4, dt);
        ox = uz * o * m.sway; oz = -ux * o * m.sway;
      }
      m.root.position.x = m.x + ox; m.root.position.z = m.z + oz; m.root.rotation.y = m.yaw;
      if (m.i >= m.n) arrive(m);
    };
    const walkGorilla = (m, dt) => {
      const a = m.agent, o = m.partner;
      // Escorting, security keeps a step behind the drunk while he walks: it stops within `TRAIL` of him and walks on
      // only once he is `TRAIL_GO` ahead, so it does not stop and start at every step of his slower pace.
      m.trailing = m.job === "escort" && !!o && o.state === "walk" && near(m.x, m.z, o.x, o.z, m.trailing ? TRAIL_GO : TRAIL);
      if (m.trailing) { if (a.walking) a.place(m.x, m.z, a.heading); }
      else if (!m.pending) {
        const end = (m.curveN - 1) * 2, d = Math.hypot(m.curve[end] - m.x, m.curve[end + 1] - m.z);
        if (!a.walking && d < ARRIVE) { arrive(m); a.update(dt); return; }
        aimAhead(m);
        if (m.job === "patrol" && a.walking && d < STRIDE_ON) next(m);
        const wx = m.waypoint[0].x - m.x, wz = m.waypoint[0].z - m.z, w = Math.hypot(wx, wz) || 1;
        if (blocked(m, wx / w, wz / w)) { if (a.walking) a.place(m.x, m.z, a.heading); hold(m, dt); }
        // Not walking short of its waypoint: walled in on the last step, or let go after giving way. It tries again.
        else if (!a.walking) { hold(m, dt); if (!m.pending && m.state === "walk") walkAgent(m); }
      }
      a.update(dt);
      const p = a.root.position;
      if (p.x !== m.x || p.z !== m.z) m.stuck = 0;
      m.x = p.x; m.z = p.z; m.yaw = a.heading;
    };
    // A caveman's walk, paused by the drunk's stumble every so often.
    const walk = (m, dt, poseDue) => {
      if (m.agent) { walkGorilla(m, dt); return; }
      if (!m.pending && m.job === "" && m.type === "drunk") {
        if (m.stagger > 0) {
          m.stagger -= dt; m.cycle = (m.cycle + dt * 1.5) % DRUNK_PERIOD;
          stand(m);
          if (m.stagger <= 0 && m.stumbles >= STUMBLES) startEscort(m);
          return;
        }
        m.walked += dt;
        if (m.walked >= m.restAt) {
          m.walked = 0; m.restAt = 20 + 20 * m.rand(); m.stagger = STAGGER; m.stumbles++; stand(m); return;
        }
      }
      walkCaveman(m, dt, poseDue);
    };
    // Straight through the arrival mirror's glass, out or in, waiting for anyone in the way.
    const cross = (m, dt) => {
      const way = m.state === "out" ? 1 : -1;
      if (blocked(m, 0, way)) { stand(m); return; }
      m.z += way * m.speed * dt; m.want = way > 0 ? 0 : Math.PI;
      m.phase = (m.phase + dt * m.speed * STRIDE) % TAU;
      faceTo(m, dt); m.root.position.x = m.x; m.root.position.z = m.z;
      Cr.poseGait(m, GAIT.walk, m.phase); style(m, true);
      if (way > 0 && m.z >= doorZ + DOOR_OUT) {
        if (m.away) { m.on = false; park(m); }
        else {
          m.social = m.wagered = false; m.visits++;
          place(m, DOOR_X, doorZ + DOOR_OUT, Math.PI); m.state = "in";
        }
      }
      else if (way < 0 && m.z <= doorZ - DOOR_IN) {
        m.job = "";
        if (m.type === "highRoller") {
          let best = 0;
          for (let t = 1; t < TABLE_N; t++) if (pots[t] > pots[best]) best = t;
          const rail = freeIn(m,railsBy[best]);
          if (rail) {
            if (pots[best] > 0) sayLine(m,"What's happening at table "+(best+1)+"?");
            go(m,rail);
            return;
          }
        }
        next(m);
      }
    };
    const slideStep = (m, dt) => {
      const s = m.slide;
      s.t = Math.min(s.time, s.t + dt);
      const k = s.time > 0 ? s.t / s.time : 1, e = k * k * (3 - 2 * k);
      place(m, s.fromX + (s.toX - s.fromX) * e, s.fromZ + (s.toZ - s.fromZ) * e, s.fromYaw + turnTo(s.fromYaw, s.toYaw) * e);
      if (m.agent) m.agent.update(dt);
      else { stand(m); if (s.seat) sitPose(m, s.seat > 0 ? e : 1 - e); }
      if (k >= 1) { s.seat = 0; m.state = s.next; if (s.next === "idle") idle(m, 1 + m.rand() * 2); }
    };
    // Standing at its place: a caveman turns to face it and holds the pose, a gorilla stands as its agent does.
    const standing = (m, dt, poseDue) => { if (m.agent) m.agent.update(dt); else { faceTo(m, dt); if (poseDue) stand(m); } };

    // ---- the lounges ----
    // Who a resident heeds: the nearest member talking within `HEED_TALK`, else the nearest walking within `HEED_PASS`,
    // else the visitor within `HEED_PASS`; found through the give-way grid, the cells within `HEED_TALK`.
    const heed = (r, vis) => {
      const s = r.spot, ci = Math.floor((s.x - GX0) / GRID), cj = Math.floor((s.z - GZ0) / GRID), reach = Math.ceil(HEED_TALK / GRID);
      let best = -1, bestD = Infinity, talking = false;
      for (let j = Math.max(0, cj - reach); j <= Math.min(GROWS - 1, cj + reach); j++) for (let i = Math.max(0, ci - reach); i <= Math.min(GCOLS - 1, ci + reach); i++) {
        for (let k = cellHead[j * GCOLS + i]; k >= 0; k = cellNext[k]) {
          const o = members[k], d = (o.x - s.x) ** 2 + (o.z - s.z) ** 2, says = o.talk > 0;
          if (o === r || o.away || !o.on) continue;
          const partner = r.state === "chat" && o.state === "chat";
          if (says ? d > HEED_TALK * HEED_TALK : (!partner && o.state !== "walk") || d > HEED_PASS * HEED_PASS) continue;
          if (says && !talking || says === talking && d < bestD) { best = k; bestD = d; talking = says; }
        }
      }
      r.looking = true;
      if (best >= 0) { r.lookX = members[best].x; r.lookZ = members[best].z; }
      else if (vis && near(vis.x, vis.z, s.x, s.z, HEED_PASS)) { r.lookX = vis.x; r.lookZ = vis.z; }
      else r.looking = false;
    };
    const resident = (r, dt, vis, lookMix) => {
      const p = r.parts, s = r.spot;
      if ((r.heed -= dt) <= 0) { r.heed = HEED_EVERY; heed(r, vis); }
      const want = r.looking ? Math.max(-HEED_TURN, Math.min(HEED_TURN, turnTo(s.yaw, Math.atan2(r.lookX - s.x, r.lookZ - s.z)))) : 0;
      r.look = Mth.lerp(r.look, want, lookMix);
      p.head.rotation.y = r.look;
      // A sip: up over the first third, at the lips the middle, down the last; the head tips back as she drinks.
      let up = 0;
      if (r.sipping >= 0) {
        r.sipping += dt;
        const k = r.sipping / SIP;
        up = k < 1 / 3 ? k * 3 : k < 2 / 3 ? 1 : Math.max(0, 3 - k * 3);
        up = up * up * (3 - 2 * up);
        if (k >= 1) { r.sipping = -1; r.sip = SIP_GAP * (1 + r.rand()); }
      } else if ((r.sip -= dt) <= 0) r.sipping = 0;
      sipPose(p, up);
      // Return to the glass for the sip. A seated listener looks slightly up.
      p.head.rotation.y *= 1-up;
      if (!quiet && r.looking) p.head.rotation.x -= .11*(1-up);
    };

    const update = (dt, elapsed = 0, eye = null, compact = false, calm = false) => {
      let collecting = null;
      listener=eye?.position || eye;
      conversation = elapsed * 1.13; quiet = calm;
      if (buildPending) { if (!building) startBuild(); else if (++starved > BUILD_STARVED) buildInFrame(); }
      if (crossing) promenade(dt);
      departure -= dt;
      bucket(dt);
      pollClock += dt;
      if (pollClock >= POLL) { pollClock = 0; poll(); }
      plan();
      const vis = visitor && visitor();
      // All guests share the same time step and gesture rates.
      const cheerMix = Mth.damp(0, 1, 10, dt), handMix = Mth.damp(0, 1, 8, dt);
      const leanMix = Mth.damp(0, 1, 6, dt), lookMix = Mth.damp(0, 1, 3, dt);
      let crowd = 0, walking = 0, sitting = 0, smokers = 0, built = 0;
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m.root) built++;
        if (!m.on || !m.root) continue;
        crowd++;
        if (m.cheer > 0) m.cheer -= dt;
        if (m.gasp > 0) m.gasp -= dt;
        m.gesture += dt * 1.4;
        m.armUp = Mth.lerp(m.armUp, m.cheer > 0 ? 1 : 0, cheerMix); m.handUp = Mth.lerp(m.handUp, m.gasp > 0 ? 1 : 0, handMix);
        if (m.game >= 0 || m.betK > 0.001 || m.shrugK > 0.001 || m.shake > 0 || m.toss > 0) {
          if (m.gameLean > 0) m.gameLean -= dt;
          if (m.bet > 0) m.bet -= dt;
          if (m.shrug > 0) m.shrug -= dt;
          if (m.shake > 0) m.shake -= dt;
          if (m.toss > 0) m.toss -= dt;
          m.betK = Mth.lerp(m.betK, m.bet > 0 ? 1 : 0, handMix); m.shrugK = Mth.lerp(m.shrugK, m.shrug > 0 ? 1 : 0, handMix);
        }
        m.lean = Mth.lerp(m.lean, m.state === "watch" && bigLive(m.table) ? LEAN_IN : 0, leanMix);
        if (m.greet > 0) m.greet -= dt;
        else if (vis && near(m.x, m.z, vis.x, vis.z, GREET_R) && greet(m)) m.greet = GREET_EVERY;
        if (m.type === "drunk" && (m.mutter -= dt) <= 0) { m.mutter = 12 + 13 * m.rand(); speak(m); }
        // Navigation, speech and the action clocks continue every frame. Sample distant poses without skipping footsteps or movement.
        const far = listener && (m.x-listener.x)**2+(m.z-listener.z)**2 > 36*36;
        const hz = far ? (compact ? 5 : 8) : compact ? 10 : 15, phase = elapsed * hz + k * .382;
        const poseDue = !listener || m.armUp > .01 || m.handUp > .01 || m.shake > 0 || m.toss > 0 ||
          (m.x-listener.x)**2 + (m.z-listener.z)**2 <= (compact ? 16*16 : 24*24) ||
          Math.floor(phase) !== Math.floor(phase - dt*hz);
        const st = m.state;
        if (!m.agent) {
          let aim = 0;
          if (!quiet && (st === "chat" || st === "sit") && m.spot && !m.pending) {
            if ((m.heed -= dt) <= 0) { m.heed = HEED_EVERY; heed(m, vis); }
            if (m.looking) aim = Math.max(-.79, Math.min(.79, turnTo(m.yaw, Math.atan2(m.lookX-m.x, m.lookZ-m.z))));
          } else m.heed = 0;
          m.look = Mth.lerp(m.look, aim, leanMix);
        }
        if (st === "strollWest") { walking++; strollWest(m, dt); }
        else if (st === "meet") { faceTo(m,dt); stand(m); }
        else if (st === "walk") { walking++; walk(m, dt, poseDue); }
        else if (st === "out" || st === "in") { walking++; cross(m, dt); }
        else if (st === "idle") {
          m.clock -= dt;
          if (m.clock <= 0 && !m.pending) next(m);
          if (m.agent) m.agent.update(dt); else if (poseDue) stand(m);
        } else if (st === "slide") slideStep(m, dt);
        else if (st === "sit") {
          sitting++; if (!m.server) m.clock -= dt;
          if (poseDue) { stand(m); sitPose(m, 1); }
          if (m.clock <= 0) standUp(m);
        } else if (st === "watch") {
          // Leaning in over a big pot, a guest stays till the hand is won; the pit boss goes back when it is over.
          if (!bigLive(m.table) && !m.server) m.clock -= dt;
          if (m.job === "boss" && (!live[m.table] || hands[m.table] !== m.hand || winners[m.table] >= 0)) { m.job = ""; next(m); }
          else if (m.clock <= 0 && !m.pending) next(m);
          standing(m, dt, poseDue);
        } else if (st === "serve" && serviceSpot && m.spot === serviceSpot) {
          // Hold the route until the bartender has actually placed both glasses.
          standing(m, dt, true);
          if (m.drinks[0].visible && m.drinks[0].fluid.visible) {
            if ((m.clock -= dt) <= 0 && !m.pending) next(m);
          } else {
            m.clock = Math.max(.58, m.clock - dt);
            if (m.clock <= SERVE - .5) collecting = m;
          }
        } else if (st === "serve" || st === "chat") {
          const handoff=st==="serve" && m.clock>SERVE-1;
          m.clock -= dt;
          if(handoff && m.clock<=SERVE-1 && !m.serving){
            if(m.spot===m.stops[0]) {
              for(const glass of m.drinks) glass.visible=true;
            } else if(m.spot===m.stops[1]) m.drinks[0].visible=false;
            else if(m.spot===m.stops[2]) m.drinks[1].visible=false;
          }
          if (m.clock <= 0 && !m.pending) next(m);
          standing(m, dt, poseDue);
        } else if (st === "escort") {
          if (m.job === "await") follow(m);
          if (m.agent) m.agent.update(dt); else stand(m);
        }
        // Whatever the agent's arms do, a waiter's right one holds the tray out level, however its chest leans.
        if (m.type === "waiter") {
          // Keep the idle knuckle-walk crouch from dipping the tray into the bar.
          const chest = m.agent.chest;
          if (chest.rotation.x > .40) {
            chest.rotation.x = .40;
            m.parts.armL.rotation.x = -.40;
            m.parts.head.rotation.x = -.28;
          }
          // Offer the drink with the free arm, then withdraw at the handoff.
          // The loaded wrist remains level through the entire gesture.
          if (!calm && m.state === "serve" && m.clock > SERVE - 1.45) {
            const reach = Math.sin(Math.PI * (SERVE - m.clock) / 1.45);
            m.parts.armL.rotation.x = -chest.rotation.x - .77 * reach * reach;
            m.parts.head.rotation.x += .19 * reach;
          }
          m.parts.armR.rotation.x = C.TRAY_ARM - chest.rotation.x;
        }
        if (m.smoke) { m.smoke.update(elapsed, m.parts.cigar, eye, m.root); smokers++; }
      }
      if (barService) {
        barService.update(dt, calm, collecting);
        barService.fizz?.(elapsed,calm,listener);
        for (const m of waiters) if (m.customer && m.state === "serve") exchange(m,calm);
      }
      let lounge = 0;
      for (let k = 0; k < residents.length; k++) {
        const r = residents[k];
        if (!r.root || !r.spot) continue;
        lounge++;
        r.poseTime += dt;
        const phase = elapsed * 10 + k * .382;
        if (compact && listener && (r.spot.x-listener.x)**2 + (r.spot.z-listener.z)**2 > 16*16 &&
            Math.floor(phase) === Math.floor(phase - dt*10)) continue;
        resident(r, r.poseTime, vis, r.poseTime === dt ? lookMix : Mth.damp(0, 1, 3, r.poseTime));
        r.poseTime = 0;
      }
      stat.crowd = crowd; stat.walking = walking; stat.sitting = sitting; stat.routes = routes; stat.crowdBubbles = bubbles;
      stat.lounge = lounge; stat.smokers = smokers; stat.built = built;
    };
    const liveGeometry = set => { for (let k = 0; k < members.length; k++) if (members[k].agent) members[k].agent.liveGeometry(set); };
    const dispose = () => {
      // the build under way stops where it is: a member it has not added to the room yet never is
      buildStop.abort();
      if (building) { building.return(); building = null; }
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        park(m);
        if (m.smoke) { m.smoke.dispose(); m.smoke = null; }
        if (m.agent) m.agent.dispose();
        else if (m.root && m.root.parent) S.removeChild(m.root.parent, m.root);
        m.root = m.parts = m.agent = null; m.on = false;
      }
      for (let k = 0; k < residents.length; k++) {
        const r = residents[k];
        if (r.root && r.root.parent) S.removeChild(r.root.parent, r.root);
        r.root = r.parts = null;
      }
    };
    // A guest walks back in through the arrival mirror (Ask Ooga To Move's thrown-out guest come home): of the guests
    // on the floor with nothing in hand (no escort, seat or job), the one farthest from `eye` stands at (x, z) facing
    // `yaw`, a hand up to dust itself off and a word, then goes about its evening. Returns it, or null.
    const returnGuest = (x, z, yaw, eye) => {
      let best = null, bestD = -1;
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (!m.on || m.away || !m.root || m.agent || m.partner || m.server || m.job || m.pending || m.type === "drunk" || (m.state !== "walk" && m.state !== "idle" && m.state !== "watch" && m.state !== "chat")) continue;
        const d = eye ? (m.x - eye.x) ** 2 + (m.z - eye.z) ** 2 : k;
        if (d > bestD) { bestD = d; best = m; }
      }
      if (!best) return null;
      best.n = 0; best.spot = null; best.table = -1; best.game = -1;
      place(best, x, z, yaw); idle(best, 2.2);
      best.gasp = GASP;
      if (bubbles < BUBBLES && best.talk <= 0) { fx.say(best, RETURN_LINE, SAY); best.talk = TALK; bubbles++; }
      return best;
    };
    setSpots(spots);
    setCap(cap);
    if (crossing) invitePair(true);
    return { update, celebrate, setCap, makeRoom, buildSteps, liveGeometry, stats: () => stat, dispose, members, residents, send, approach, returnGuest, find: paths.find, gameCue, gameSay, gameShooter, gameAt, gameCount };
  };

  BL.pokerCrowd = { BIG_POT, GAME, router, create, dressStaff, barGuest, sipPose, smoke, smokeTargets: BL.bitcoinSmoke.targets, SMOKE: BL.bitcoinSmoke.constants };
})();
