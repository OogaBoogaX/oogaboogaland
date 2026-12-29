// The enemies of the caves beneath Cold Storj (keep-beneath-layout.js): a Draugr in the tunnel that comes for whoever drops
// down the hole, the Small Spiked Skeletons and more Draugr through the stone halls, over the bridge and in the village,
// those that come down the bridge's flights once its first are beaten, and at the far end the Frost Warden's arena, a Large
// Spiked Skeleton waiting in it, and himself with the Draugr he calls down (keep-boss.js runs that fight): where each
// stands, whom it comes after and the ground they walk, in the Keep's halls' coordinates (keep-halls-layout.js
// `BENEATH`). Pure and loadable in Node. The Keep object runs them for everyone down there (worker/src/games/keep.js, a `keepFoesSim.create` of their
// own over `posts()` and `world`), and scene-keep-halls.js shows them, or with no object there runs its own by the same
// posts and rules. An enemy's index in `posts()` is the `f` every message names.
(() => {
  "use strict";
  const BL = (typeof window !== "undefined" ? window : globalThis).BL, H = BL.keepHallsLayout, LOW = BL.keepBeneathLayout, C = H.BENEATH;
  const TALL = 2.9, B = LOW.BRIDGE, V = LOW.VILLAGE;
  // How near a player comes before one takes after them, and how far from its post they get away; one on the bridge
  // follows along it. A Spiked Skeleton comes from 20 m. A Draugr never gives up.
  const NEAR = { aggro: 20, leash: 40 }, SPAN = { aggro: 20, leash: 48 }, FAR = { aggro: 14, leash: Infinity };
  // [x, z] in the caves' own frame: the stone halls, on their floor, terrace and dais; the bridge's two
  // banks; the village; and five along the bridge.
  const HALLS = [[154, 2], [160, -13], [175, -13], [189, -13], [163, 4.5], [175, 14.5], [191, 15.5], [193, 0], [198, 0]];
  const BANKS = [[204, 1.5], [204, -1.5], [B.x1 + 5, 0]];
  const HOMES = [[-13, 3], [-13, -3], [-5, 5], [-5, -5], [5, 5], [5, -5], [-9, 0]].map(([x, z]) => [V.x + x, z]);
  const BRIDGE = [[0.14, 1.6], [0.32, -1.6], [0.5, 1.2], [0.68, -1.6], [0.86, 1.6]].map(([t, z]) => [B.x0 + (B.x1 - B.x0) * t, z]);
  // The Draugr among them: two in the stone halls (one just inside, short of the sunken pool), one on the bridge and two in the village.
  const DRAUGR = [[158, -3], [186, -5], [B.x0 + (B.x1 - B.x0) * 0.59, 0], [V.x, -6], [V.x, 6]];
  // The Frost Warden in the dark at the end of the hallway behind his arena (keep-beneath-layout.js `ARENA`), and the Draugr that wait
  // on him (`WITH`), each half as hard to bring down as those of the caves. Neither he nor they come back of themselves:
  // keep-boss.js says when. What is `arena` comes after whoever is in there, wherever, and nobody else.
  // And the Large Spiked Skeleton that waits in the middle of the arena (`guard`).
  const A = LOW.ARENA, WITH = "boss", SUMMONED = 6;
  // The one at the tunnel's far end, by the stone halls, that sets out for whoever drops down the hole as soon as they do,
  // into the pool after them.
  const FIRST = [146, 0], DROP = { aggro: 80, leash: Infinity, drop: true };
  // The second of the bridge's (`BRIDGE.id`): once every one that keeps it (`keeps`) is down, these come out of the
  // gatehouses over its middle (keep-beneath-layout.js `STAIRS`), two small and a Draugr down either flight, and none of
  // the first is back until they are gone and nobody is near (keep-foes-sim.js `WAVE`).
  const ON = "bridge", G = LOW.STAIRS, COMING = { aggro: 75, leash: 110 };
  const SECOND = [1, -1].flatMap((s) => [["spikedsmall", -0.95, 29.6], ["spikedsmall", 0.95, 30.4], ["draugr", 0, 32.4]].map(([kind, x, z]) => [kind, G.x + x, s * z]));
  const floorAt = (x, z) => { LOW.airOver(x, z); return LOW.AIR.deck === LOW.AIR.deck ? LOW.AIR.deck : LOW.AIR.floor; };
  let list = null;
  const post = ([x, z], near) => ({ x: C.x + x, z: C.z + z, y: floorAt(x, z), yaw: -Math.PI / 2, ...near, eager: true });
  /** The enemies in order, as keep-foes-sim.js `create` takes them. Each faces the way in. */
  const posts = () => list || (list = [...[...HALLS, ...BANKS, ...HOMES, ...BRIDGE].map((at, i, all) => { const on = i >= all.length - BRIDGE.length; return { kind: "spikedsmall", chase: "beneath", lazy: true, post: post(at, on ? SPAN : NEAR), ...(on ? { keeps: ON } : {}) }; }),
    ...DRAUGR.map((at, i) => ({ kind: "draugr", chase: "beneath", lazy: true, post: post(at, FAR), ...(i === 2 ? { keeps: ON } : {}) })),
    { kind: "frostwarden", chase: "beneath", lazy: true, spec: { respawn: Infinity }, post: post([A.hall.edge - A.hall.post, A.z], { arena: true }) },
    { kind: "draugr", chase: "beneath", lazy: true, post: post(FIRST, DROP) },
    ...SECOND.map(([kind, x, z]) => ({ kind, chase: "beneath", lazy: false, off: true, from: ON, post: { ...post([x, z], COMING), yaw: z > 0 ? Math.PI : 0 } })),
    ...Array.from({ length: SUMMONED }, () => ({ kind: "draugr", chase: "beneath", lazy: false, off: true, from: WITH, spec: { hp: 10 }, post: post([A.x, A.z], { arena: true }) })),
    { kind: "spikedlarge", chase: "beneath", lazy: true, guard: true, spec: { respawn: Infinity }, post: post([A.x, A.z], { arena: true }) }]);
  /** Whether (x, z), its feet at `feet`, is in the caves and past the pool, where nobody is hunted. */
  const past = (x, z, feet) => feet < C.under && x > C.x + LOW.X0 + 2 && H.caveNear(x, z) !== null;
  // The way up the winding tunnel and about the stone halls (keep-beneath-layout.js `HALL`), among their pillars, down into the sunken pool and up on
  // the terrace and the dais by their steps: a grid of `CELL` m squares over them, `links` the neighbours a Draugr can
  // walk to from each, found as each is first asked for, and `fields` the last few places made for, each with every
  // square's steps from it (`FAR_OFF` where there is no way).
  const CELL = 1, G0 = { x: Math.floor(LOW.X0), z: -20 }, NX = LOW.HALL.x1 + 2 - Math.floor(LOW.X0), NZ = 41, FAR_OFF = 65535, BODY = { r: 0.9, tall: 4.4 };
  const links = new Int16Array(NX * NZ).fill(-1), queue = new Uint16Array(NX * NZ), SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const fields = Array.from({ length: 4 }, () => ({ to: -1, used: 0, steps: new Uint16Array(NX * NZ) }));
  let uses = 0;
  const cellOf = (x, z) => { const i = Math.floor((x - C.x - G0.x) / CELL), j = Math.floor((z - C.z - G0.z) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
  const midX = (c) => C.x + G0.x + (c % NX + 0.5) * CELL, midZ = (c) => C.z + G0.z + (Math.floor(c / NX) + 0.5) * CELL;
  const stands = (c) => LOW.airOver(midX(c) - C.x, midZ(c) - C.z) ? LOW.AIR.floor : null;
  // A bit for each side of `c` one can walk both out by and back in by.
  const linksOf = (c) => {
    if (links[c] >= 0) return links[c];
    let bits = 0;
    const y = stands(c), i = c % NX, j = Math.floor(c / NX);
    if (y !== null && H.clearAt(midX(c), midZ(c), y, BODY.r, BODY.tall)) for (let s = 0; s < 4; s++) {
      const a = i + SIDE[s][0], b = j + SIDE[s][1], o = b * NX + a;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
      const to = stands(o);
      if (to !== null && Math.abs(to - y) <= 0.8 && world.walk(midX(c), midZ(c), midX(o), midZ(o), y, BODY.r, BODY.tall) && world.walk(midX(o), midZ(o), midX(c), midZ(c), to, BODY.r, BODY.tall)) bits |= 1 << s;
    }
    return links[c] = bits;
  };
  // The nearest square to (x, z) on the floor `y` that has a way out of it, up to two off.
  const openBy = (x, z, y) => {
    const c = cellOf(x, z), i = c % NX, j = Math.floor(c / NX);
    let best = -1, bd = Infinity;
    for (let b = Math.max(0, j - 2); b <= Math.min(NZ - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(NX - 1, i + 2); a++) {
      const o = b * NX + a, d = Math.hypot(midX(o) - x, midZ(o) - z);
      if (d < bd && linksOf(o) && Math.abs(stands(o) - y) < 0.6) { bd = d; best = o; }
    }
    return best;
  };
  const fieldTo = (c) => {
    let F = fields[0];
    for (const f of fields) { if (f.to === c) { f.used = ++uses; return f.steps; } if (f.used < F.used) F = f; }
    const S = F.steps.fill(FAR_OFF);
    F.to = c; F.used = ++uses; S[c] = 0; queue[0] = c;
    for (let a = 0, n = 1; a < n; a++) { const o = queue[a], bits = linksOf(o); for (let s = 0; s < 4; s++) if (bits & 1 << s) { const p = o + SIDE[s][0] + SIDE[s][1] * NX; if (S[p] === FAR_OFF) { S[p] = S[o] + 1; queue[n++] = p; } } }
    return S;
  };
  // `out`, the way from (ax, az) for one `r` across with its feet at `feet`, led about the halls: straight on when that is
  // near and clear, else to the furthest of the next few squares on its way that it can walk straight to.
  const throughHalls = (ax, az, r, out, feet) => {
    if (cellOf(ax, az) < 0) return;
    // Someone past either end of the halls is come at by that end.
    const lx = out.x - C.x, far = lx < G0.x ? G0.x + 0.5 : lx >= G0.x + NX ? G0.x + NX - 0.5 : NaN;
    if (far === far) { LOW.passage(far); out.x = C.x + far; out.z = C.z + LOW.P.mid; }
    if (cellOf(out.x, out.z) < 0 || !LOW.airOver(out.x - C.x, out.z - C.z) || Math.hypot(out.x - ax, out.z - az) < 6 && world.walk(ax, az, out.x, out.z, feet, r, BODY.tall)) return;
    const to = openBy(out.x, out.z, floorAt(out.x - C.x, out.z - C.z)), at = openBy(ax, az, feet);
    if (to < 0 || at < 0) return;
    const S = fieldTo(to);
    if (S[at] === FAR_OFF) return;
    let c = at, go = at;
    for (let k = 0; k < 5 && S[c] > 0; k++) {
      const bits = linksOf(c);
      let next = c;
      for (let s = 0; s < 4; s++) if (bits & 1 << s) { const p = c + SIDE[s][0] + SIDE[s][1] * NX; if (S[p] < S[next]) next = p; }
      c = next;
      if (world.walk(ax, az, midX(c), midZ(c), feet, r, BODY.tall)) go = c;
    }
    out.x = midX(go); out.z = midZ(go);
  };
  // `out`, the way from (ax, az), led in and out of the pool cavern by its door (`POOL`).
  const throughPool = (ax, az, out) => {
    const Q = LOW.POOL, x = ax - C.x - Q.x, z = az - C.z, tx = out.x - C.x - Q.x, tz = out.z - C.z;
    const to = (x, z) => { out.x = C.x + Q.x + x; out.z = C.z + z; };
    if (Math.hypot(x, z) >= Q.r) { if (tx < Q.r) to(Q.steps.from - 1, 0); }
    else if (Math.hypot(tx, tz) >= Q.r) { if (x < Q.steps.from - 1.5 || Math.abs(z) > Q.door - 1.2) to(Q.steps.from - 1, 0); else to(Q.r + 2, 0); }
  };
  // `out`, the way from (ax, az), led on and off the flights over the bridge by its middle (`STAIRS`).
  const byStairs = (ax, az, out) => {
    const x = ax - C.x, z = az - C.z, tz = out.z - C.z, side = (x, z) => LOW.stairsAt(x, z) === LOW.stairsAt(x, z) ? Math.sign(z) : 0, mine = side(x, z), theirs = side(out.x - C.x, tz), mid = Math.abs(x - G.x) < 0.8;
    if (mine === theirs) return;
    if (mine) { out.x = C.x + G.x; out.z = C.z + (mid || Math.abs(z) < G.z1 - 0.5 ? mine : mine * (G.z1 + 1.6)); }
    else if (mid) out.x = C.x + G.x;
    else { out.x = C.x + G.x; out.z = C.z; }
  };
  // `out`, the way from (ax, az) for one `r` across, led through the gateway between the bridge and the village (`GATE_IN`)
  // and round whichever of its huts stands first in the way, by the side nearer to where they are.
  const GATE_IN = { x0: B.x1 + 0.5, x1: B.x1 + 9.5, half: 1 };
  const throughVillage = (ax, az, r, out) => {
    const x = ax - C.x, z = az - C.z, tx = out.x - C.x, tz = out.z - C.z;
    if (x < GATE_IN.x1 !== tx < GATE_IN.x1 && Math.abs(z) > GATE_IN.half && Math.abs(z + (tz - z) * (GATE_IN.x1 - x) / (tx - x)) > GATE_IN.half) { out.x = C.x + (x < GATE_IN.x1 ? x : GATE_IN.x1); out.z = C.z; return; }
    if (x < GATE_IN.x1 && tx < x || x < GATE_IN.x1 && tx > GATE_IN.x1) { out.z = C.z + Math.max(-GATE_IN.half, Math.min(GATE_IN.half, tz)); return; }
    const dx = tx - x, dz = tz - z, len = Math.hypot(dx, dz);
    if (len < 1) return;
    let hut = null, near = Infinity;
    for (const h of V.huts) {
      const along = ((h.x - x) * dx + (h.z - z) * dz) / len, on = Math.max(0, Math.min(len - 1, along));
      if (along > 0 && along < near && Math.hypot(x + dx / len * on - h.x, z + dz / len * on - h.z) < h.r + r + 0.15) { hut = h; near = along; }
    }
    if (!hut) return;
    const hx = hut.x - x, hz = hut.z - z, turn = Math.asin(Math.min(1, (hut.r + r + 0.35) / Math.hypot(hx, hz))) * (hx * dz - hz * dx < 0 ? -1 : 1), a = Math.atan2(hz, hx) + turn;
    out.x = ax + Math.cos(a) * 3; out.z = az + Math.sin(a) * 3;
  };
  // `out`, the way from (ax, az) for one `r` across, led in and out of the hallway behind the arena by its mouth.
  const byMouth = (ax, az, r, out) => {
    const M = A.hall.x0, lim = A.hall.half - r - 0.3, x = ax - C.x, z = az - C.z, tx = out.x - C.x, tz = out.z - C.z, inside = (x, z) => x > M - 2 && Math.abs(z) < A.hall.half;
    const mine = inside(x, z);
    if (mine === inside(tx, tz)) return;
    // Before the mouth first, unless they are already.
    const go = mine ? M - 2.5 : Math.abs(z) > lim ? M - 3 : M + 1.5, at = Math.abs(tx - x) > 0.1 ? z + (tz - z) * (go - x) / (tx - x) : z;
    out.x = C.x + go; out.z = C.z + Math.max(-lim, Math.min(lim, at));
  };
  const world = {
    /** Whether the enemy `k` comes after whoever stands at (x, y, z), `mine` when it already does: a `tireless` one then
     *  as far as `AWAKE`, on its own level. */
    hunts: (k, x, y, z, mine) => {
      const W = k.S.post;
      if (W.arena) return !k.safe && y < C.under && LOW.inArena(x - C.x, z - C.z);
      // Nobody is hunted by the rest into the arena behind the last gate, nor in the gateway to it.
      if (y > C.under || x > C.x + A.front) return false;
      if (k.S.tireless && mine) return Math.hypot(x - k.x, z - k.z) < BL.keepFoesSim.AWAKE;
      // One that waits for whoever drops in (`drop`) has them from the moment they fall; the bridge's follow up its flights.
      if (!(W.drop ? H.caveNear(x, z) !== null : past(x, z, y)) || Math.abs(y - k.y) > (W.drop ? 30 : k.x < C.x + LOW.BRIDGE.x0 || k.x > C.x + LOW.BRIDGE.x1 ? 4 : 14)) return false;
      return Math.hypot(x - W.x, z - W.z) < W.leash && (mine || Math.hypot(x - k.x, z - k.z) < W.aggro);
    },
    /** Whether a body `r` across and `tall`, its feet at `feet`, may walk from (ax, az) to (bx, bz), up or down any flight
     *  between. */
    walk: (ax, az, bx, bz, feet, r, tall = TALL) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
      for (let i = 1; i <= n; i++) {
        const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = H.supportAt(x, z, feet);
        if (f > feet + H.STEP || f < feet - 1.3 || !H.clearAt(x, z, f, r, tall)) return false;
        feet = f;
      }
      return true;
    },
    ground: (x, z, feet) => H.supportAt(x, z, feet),
    /** The way for one `r` across with its feet at `feet` from (ax, az) to (bx, bz), into `out`, which already holds that
     *  end: straight there, but in the tunnel and the stone halls about what stands in them (`throughHalls`), through the
     *  pool cavern by its door, on and off the flights over the bridge, in the village round its huts, and between the
     *  arena and the hallway behind it by its mouth. */
    route: (ax, az, bx, bz, r, out, feet) => {
      const x = ax - C.x;
      if (x > A.front) { byMouth(ax, az, r, out); return; }
      if (x < G0.x + 0.5) throughPool(ax, az, out);
      else if (x < LOW.HALL.x1 + 2) throughHalls(ax, az, r, out, feet);
      else if (x > LOW.BRIDGE.x0 && x < LOW.BRIDGE.x1) byStairs(ax, az, out);
      else if (x >= LOW.BRIDGE.x1) throughVillage(ax, az, r, out);
    }
  };
  /** The bounds of a player's place in them, for the object's checks. */
  const BOX = { x0: C.x + LOW.POOL.x - LOW.POOL.r - 2, x1: C.x + A.x1 + 2, z: C.z + C.z1 };
  /** The halls' squares found ahead of any chase, a row at a time, so the first is no hitch (scene-keep-halls.js `buildSteps`). */
  const survey = function* () { for (let c = 0; c < NX * NZ; c++) { linksOf(c); if (c % NX === NX - 1) yield; } };
  BL.keepBeneathFoes = { posts, world, past, BOX, survey, WITH };
})();
