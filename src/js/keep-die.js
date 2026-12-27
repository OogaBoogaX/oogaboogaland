// The two dice that travel (scene-keep.js `WARES`), each thrown as a spell is cast: the ice die (`die`), won from the Frost
// Warden in his arena, whose portal lets out on Cold Storj's dock, and the orange Citadel Dice (`cdie`), brewed in the
// Alchemy Room (keep-alchemy.js), whose portal lets out on Citadel Island. One flies in an arc until it meets a wall or the ground, and there eight more fly out of it into an upright ring
// that turns slowly about it. Whoever threw it walks in and is there, and nobody else can use it. It shuts once used, or `LIFE` s after it
// opened, drawing in to a small light that is gone `EMBER` s later, and the die is back in the hand. One at a time each, whichever it is.
//
// `create(env)` is a scene's own, the yard's and the halls' alike: `cast(cave, aimAt)` as the throw leaves the visitor's hand,
// true when one of the dice was what they held; `echo(id, cave, m)` another player's throw, portal and its shutting, told by
// their page (`atk`: `cast`, `portal`, `portalshut`); `arrive(x, y, z, yaw, kind)` the portal that shuts behind whoever steps
// out where it leads; `update(dt, elapsed)` once a frame; `stop()` in the scene's `leave`. `env`: `root`, `fx`, `camera`,
// `renderer`, `audio()`, `crew()`, `leaving()`, `toast(text)`, the scene's `ground(x, z, feet)` and `air(ax, az, bx, bz,
// y)` as its enemies have them, `stands(x, z, y)` whether that ground will hold a portal (no water, lava or abyss),
// `deck(x, z, y)` the ship whose deck it is on (`{ x, z, yaw }`, moving), if any, `through(cave, kind)` the visitor walking
// in, and `dock(kind)` where one steps out, in a scene that has it.
// `is(id)` whether a weapon is one of the dice; `hold(cave, id)` puts the one `id` says in an Ooga's hand, on this page's or
// another player's, and neither for any other; `out(id)` whether that player's is thrown.
(() => {
  "use strict";
  const BL = window.BL, KM = BL.keepModels, { createNode, addChild } = BL.scene, { sin, cos, min, max, abs, hypot, atan2, PI } = Math, TAU = PI * 2;
  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v, ease = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
  const LIFE = 10, OPEN = 0.55, SHUT = 0.5, EMBER = 2;
  // The ring: `n` dice `die` on a side, `r` m from the middle, which stands `up` m over the ground; the one in the middle
  // `heart` on a side; the whole turning at `turn` rad/s and each die about itself at `spin`.
  // The name of where it leads takes the middle one's place once it is open, within `word` m of the middle.
  // `pool` portals at most stand at once, and `flights` dice are in the air.
  const RING = { n: 8, r: 2.08, up: 2.43, die: 0.5, heart: 0.36, word: 0.8, turn: 0.45, spin: 0.7, pool: 6, flights: 4 };
  // The throw: from the hand `ahead`, `side` and `chest` (of the Ooga's height) off its middle, at `speed` m/s and a
  // little up (`loft`), falling at `g`, in steps of at most `step` m, for `far` s at most.
  const THROW = { speed: 17, loft: 2.4, g: 15, step: 0.2, far: 4, ahead: 0.45, side: 0.28, chest: 0.62, size: 0.34 };
  // Where a portal stands by a wall: this far out from it, in steps of `back` further until it has room (`wide` either side).
  const ROOM = { wall: 0.95, back: 0.35, tries: 9, wide: 2, near: 2.4 };
  // Each of the dice: its cube, its dots, its portal's light, the name in it and the motes it sheds.
  const bits = (...list) => list.map((c) => BL.models.particleGeometry(c, 0.05, 1));
  const KINDS = {
    die: { cube: KM.iceDie, pips: KM.iceDiePips, sheet: () => KM.portalSheet(0), word: () => KM.portalWord("0|Cold Storj"), bits: bits("#ffffff", "#bfe9ff", "#56c6f9") },
    cdie: { cube: KM.citadelDie, pips: KM.citadelDiePips, sheet: () => KM.portalSheet(1), word: () => KM.portalWord("1|Citadel Island"), bits: bits("#fff3d6", "#ffc46a", "#f7931a") }
  };
  // The dust off the visitor's own, in the hand and in flight (keep-beneath.js `risingDust`), from `r` m about it.
  const DUST = { count: 60, lite: 14, up: 0.95, slow: 2, near: 40, big: 0.42, r: 0.17 }, IDS = Object.keys(KINDS), CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  const is = (id) => id === "die" || id === "cdie";

  // One of the dice, its dots with it, `size` on a side.
  const dieNode = (kind, lite, size) => { const K = KINDS[kind], n = createNode({ geometry: K.cube(lite), scale: { x: size, y: size, z: size } }); addChild(n, createNode({ geometry: K.pips(lite), sightHidden: true })); return n; };
  const sized = (n, s) => { n.scale.x = n.scale.y = n.scale.z = s; };

  /** The die `id` in `cave`'s hand, hung on the fist as the weapon's model leaves room for it (keep-models.js `DIE_HELD`); any
   *  other `id` or none puts both away. */
  const holdKind = (cave, kind, slot, on) => {
    let n = cave[slot];
    if (!n || n.parent !== cave.parts.club) {
      if (!on) { if (n) n.visible = false; return; }
      const h = cave.traits.height;
      n = cave[slot] = dieNode(kind, 0, KM.DIE_HELD.size * h);
      n.position.y = KM.DIE_HELD.up * h; n.rotation.y = 0.5;
      addChild(cave.parts.club, n);
    }
    if (n.visible !== on) n.visible = on;
  };
  const hold = (cave, id) => { holdKind(cave, "die", "keepDie", id === "die"); holdKind(cave, "cdie", "keepCitadelDie", id === "cdie"); };

  // Until when each other player's die is out of their hand, by their id: put there as they throw it and as its portal
  // opens, and forgotten as that shuts.
  const OUT = new Map(), out = (id) => { const t = OUT.get(id); if (t === undefined) return false; if (t > performance.now()) return true; OUT.delete(id); return false; };

  const create = (env) => {
    const lite = env.renderer.kind === "canvas2d" ? 1 : 0, rings = [], flights = [], AIM = { x: 0, y: 0, z: 0 }, SPOT = { x: 0, y: 0, z: 0, wall: false };
    const dusts = { die: null, cdie: null };
    let motes = 0, heldKind = null;
    const ringMake = (kind) => {
      const root = createNode({ visible: false, sightHidden: true }), wheel = createNode({}), face = createNode({}), dice = [];
      addChild(root, wheel, face);
      for (let i = 0; i < RING.n; i++) { const n = dieNode(kind, lite, RING.die); addChild(wheel, n); dice.push(n); }
      const heart = dieNode(kind, lite, RING.heart), sheet = createNode({ geometry: KINDS[kind].sheet() }), light = createNode({ geometry: KM.whiteDisc() });
      const word = createNode({ geometry: KINDS[kind].word(), position: { x: 0, y: 0, z: 0.08 } }), top = BL.scene.boundsOf(word.geometry).max;
      addChild(root, heart); addChild(face, sheet, word, light);
      addChild(env.root, root);
      return { kind, root, wheel, face, dice, heart, sheet, word, tall: RING.word / hypot(top[0], top[1]), light, t: -1, shut: -1, id: 0, mine: false, end: false, x: 0, y: 0, z: 0, yaw: 0, ship: null, sa: 0, sc: 0, syaw: 0, front: 0 };
    };
    // One of its `kind` not in use, or the oldest that is not the visitor's own; `pool` of a kind.
    const ringNext = (kind) => {
      let old = null, n = 0;
      for (let i = 0; i < rings.length; i++) { const r = rings[i]; if (r.kind !== kind) continue; n++; if (r.t < 0) return r; if (!r.mine && (!old || r.t > old.t)) old = r; }
      if (n < RING.pool || !old) { const r = ringMake(kind); rings.push(r); return r; }
      return old;
    };
    const place = (r) => {
      if (r.ship) { const g = r.ship, s = sin(g.yaw), c = cos(g.yaw); r.x = g.x + s * r.sa + c * r.sc; r.z = g.z + c * r.sa - s * r.sc; r.yaw = g.yaw + r.syaw; }
      r.root.position.x = r.x; r.root.position.y = r.y + RING.up; r.root.position.z = r.z; r.root.rotation.y = r.yaw;
    };
    const open = (kind, id, mine, x, y, z, yaw) => {
      const r = ringNext(kind);
      r.t = 0; r.shut = -1; r.id = id; r.mine = mine; r.end = false; r.x = x; r.y = y; r.z = z; r.yaw = yaw; r.front = 0;
      const g = r.ship = env.deck ? env.deck(x, z, y) : null;
      if (g) { const s = sin(g.yaw), c = cos(g.yaw), dx = x - g.x, dz = z - g.z; r.sa = dx * s + dz * c; r.sc = dx * c - dz * s; r.syaw = yaw - g.yaw; }
      r.root.visible = true;
      place(r);
      return r;
    };
    // `used`: walked into, or the far end of one that was, which is heard as that and not as one shutting.
    const shutRing = (r, used = r.end) => { if (r.t >= 0 && r.shut < 0) { r.shut = 0; if (!used) env.audio().portalShut(r.x, r.y + RING.up, r.z); } };
    const flightNext = (kind) => {
      let old = null, count = 0;
      for (let i = 0; i < flights.length; i++) { const f = flights[i]; if (f.kind !== kind) continue; count++; if (!f.live) return f; if (!f.mine && (!old || f.t > old.t)) old = f; }
      if (count < RING.flights || !old) { const n = dieNode(kind, lite, THROW.size), f = { kind, n, live: false, mine: false, id: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; n.visible = false; addChild(env.root, n); flights.push(f); return f; }
      return old;
    };
    const handOf = (cave, yaw, out) => {
      const p = cave.root.position, h = cave.traits.height, s = sin(yaw), c = cos(yaw);
      out.x = p.x + s * THROW.ahead - c * THROW.side; out.y = p.y - cave.baseY + h * THROW.chest; out.z = p.z + c * THROW.ahead + s * THROW.side;
    };
    const FROM = { x: 0, y: 0, z: 0 };
    const launch = (kind, mine, id, dx, dy, dz) => {
      const f = flightNext(kind);
      f.live = true; f.mine = mine; f.id = id; f.t = 0; f.x = FROM.x; f.y = FROM.y; f.z = FROM.z;
      f.vx = dx * THROW.speed; f.vy = dy * THROW.speed + THROW.loft; f.vz = dz * THROW.speed;
      f.n.visible = true; f.n.position.x = f.x; f.n.position.y = f.y; f.n.position.z = f.z;
      env.audio().dieThrow(f.x, f.y, f.z);
    };
    // Whether the visitor's own die is away from their hand: in the air, or a portal not yet drawn in.
    const away = () => {
      for (let i = 0; i < flights.length; i++) if (flights[i].live && flights[i].mine) return true;
      for (let i = 0; i < rings.length; i++) { const r = rings[i]; if (r.mine && r.t >= 0 && r.shut < SHUT) return true; }
      return false;
    };
    const tell = (kind, k, x, y, z, yaw, fields) => { yaw = atan2(sin(yaw), cos(yaw)); BL.keepLink.send("atk", { k, x, y, z, yaw, w: kind, lv: 1, ...fields }); };
    const cast = (cave, aimAt) => {
      const kind = BL.keepArms.active;
      if (!is(kind)) return false;
      const people = env.crew();
      if (!people || cave !== people.player || env.leaving()) return true;
      if (away()) { env.toast("The die is still out. It comes back when its portal shuts."); return true; }
      const yaw = cave.root.rotation.y + (cave.weapon.aiming ? cave.weapon.aimYaw : 0), s = sin(yaw), c = cos(yaw);
      handOf(cave, yaw, FROM);
      // At the crosshair in combat; otherwise the way the Ooga faces.
      let dx = s, dy = 0, dz = c;
      if (aimAt && cave.weapon.aiming) {
        aimAt(AIM);
        const ax = AIM.x - FROM.x, ay = AIM.y - FROM.y, az = AIM.z - FROM.z, l = hypot(ax, ay, az);
        if (l > 0.5 && ax * s + az * c > 0.2 * hypot(ax, az)) { dx = ax / l; dy = ay / l; dz = az / l; }
      }
      launch(kind, true, 0, dx, dy, dz);
      const p = cave.root.position;
      tell(kind, "cast", p.x, p.y - cave.baseY, p.z, yaw, { dx, dy, dz });
      return true;
    };
    // The floor a portal's foot would stand on at (x, z) from `y`, or NaN where nothing will hold one.
    const footAt = (x, z, y) => { const g = env.ground(x, z, y); return g > -1e3 && env.stands(x, z, g) ? g : NaN; };
    // Room for one there, facing along (ux, uz): open air and floor out to both of its sides.
    const roomy = (x, z, g, ux, uz) => {
      for (let e = -1; e <= 1; e += 2) {
        const sx = x + uz * e * ROOM.wide, sz = z - ux * e * ROOM.wide;
        if (!env.air(x, z, sx, sz, g + 1.2) || !env.air(x, z, sx, sz, g + RING.up)) return false;
        const f = env.ground(sx, sz, g + 0.5);
        if (!(abs(f - g) < 0.9)) return false;
      }
      return true;
    };
    // Where the portal of a die that struck at (x, y, z) stands, into `SPOT`: there, or as far back toward whoever threw it
    // as gives it room; false over water, lava or the abyss.
    const spotFor = (x, y, z, wall, px, pz) => {
      let ux = x - px, uz = z - pz; const d = hypot(ux, uz);
      if (d < 0.05) return false;
      ux /= d; uz /= d;
      // Thrown down at their own feet, it opens a step ahead of them where it can.
      let from = max(0.3, d - (wall ? ROOM.wall : 0));
      if (!wall && d < ROOM.near && env.air(px, pz, px + ux * ROOM.near, pz + uz * ROOM.near, y + 1) && roomy(px + ux * ROOM.near, pz + uz * ROOM.near, y, ux, uz)) from = ROOM.near;
      let found = false;
      for (let i = 0; i < ROOM.tries; i++) {
        const at = from - i * ROOM.back;
        if (i && at < 1.6) break;
        const ax = px + ux * at, az = pz + uz * at, g = footAt(ax, az, y + 0.3);
        if (g !== g) continue;
        const good = roomy(ax, az, g, ux, uz);
        if (!found || good) { SPOT.x = ax; SPOT.y = g; SPOT.z = az; found = true; }
        if (good) break;
      }
      return found;
    };
    const landed = (f, wall) => {
      f.live = false; f.n.visible = false;
      if (!f.mine) return;
      const people = env.crew(), cave = people && people.player;
      if (!cave) return;
      const p = cave.root.position;
      if (!spotFor(f.x, f.y, f.z, wall, p.x, p.z)) { env.toast("No portal can open there. The die comes back to your hand."); return; }
      const yaw = atan2(p.x - SPOT.x, p.z - SPOT.z);
      open(f.kind, 0, true, SPOT.x, SPOT.y, SPOT.z, yaw);
      tell(f.kind, "portal", SPOT.x, SPOT.y, SPOT.z, yaw);
    };
    const flightsUpdate = (dt) => {
      for (let i = 0; i < flights.length; i++) {
        const f = flights[i];
        if (!f.live) continue;
        const steps = max(1, Math.ceil(hypot(f.vx, f.vy, f.vz) * dt / THROW.step)), h = dt / steps;
        for (let j = 0; j < steps && f.live; j++) {
          const ax = f.x, ay = f.y, az = f.z;
          f.vy -= THROW.g * h; f.x += f.vx * h; f.y += f.vy * h; f.z += f.vz * h; f.t += h;
          const g = env.ground(f.x, f.z, max(ay, f.y));
          // Into the ground it lies on it, a wall's foot or a step in its way counted as the wall it is.
          if (g > f.y) { const up = g - ay > 0.35; if (up) { f.x = ax; f.y = ay; f.z = az; } else f.y = g; landed(f, up); }
          else if (!env.air(ax, az, f.x, f.z, f.y)) { f.x = ax; f.y = ay; f.z = az; landed(f, true); }
          else if (f.t > THROW.far) { f.live = false; f.n.visible = false; if (f.mine) env.toast("The die found nothing to land on, and comes back to your hand."); }
        }
        if (!f.live) continue;
        f.n.position.x = f.x; f.n.position.y = f.y; f.n.position.z = f.z; f.n.rotation.x += dt * 11; f.n.rotation.y += dt * 7;
      }
    };
    const pose = (r, elapsed) => {
      // `s` how far it is out: springing a little past as it opens, drawn in to nothing as it shuts.
      const o = clamp01(r.t / OPEN), q = o - 1, spring = 1 + 2.4 * q * q * q + 1.4 * q * q, k = r.shut < 0 ? spring : spring * (1 - ease(r.shut / SHUT)), s = max(0, k), on = s > 0.001;
      const cam = env.camera.position, facing = (cam.x - r.x) * sin(r.yaw) + (cam.z - r.z) * cos(r.yaw) >= 0;
      r.wheel.visible = r.heart.visible = r.sheet.visible = on; r.word.visible = false;
      r.face.rotation.y = facing ? 0 : PI;
      if (on) {
        const a = r.t * RING.turn;
        for (let i = 0; i < r.dice.length; i++) {
          const n = r.dice[i], b = a + i / RING.n * TAU, e = r.t * RING.spin + i * 0.8;
          n.position.x = cos(b) * RING.r * s; n.position.y = sin(b) * RING.r * s;
          n.rotation.x = e; n.rotation.y = e * 0.8 + i; sized(n, RING.die * (0.3 + 0.7 * min(1, s)) * min(1, s * 4));
        }
        const told = r.end ? 0 : ease((r.t - OPEN * 0.7) / 0.45);
        r.word.visible = told > 0.01; r.heart.visible = told < 0.99;
        r.word.scale.x = r.word.scale.y = max(1e-3, r.tall * told * min(1, s)); r.word.smokeOpacity = told * min(1, s);
        sized(r.heart, max(1e-3, RING.heart * min(1, s * 1.6) * (1 - told))); r.heart.rotation.x = r.t * 0.9; r.heart.rotation.y = r.t * 1.3;
        sized(r.sheet, 2 * RING.r * s); r.sheet.smokeOpacity = (0.5 + 0.08 * sin(elapsed * 2.6)) * min(1, s);
      }
      // What is left once it has drawn in: a small light, gone at the end of `EMBER` s.
      const e = r.shut - SHUT, lit = r.shut >= 0 && e > -SHUT * 0.6;
      r.light.visible = lit;
      if (lit) { const left = clamp01((EMBER - max(0, e)) / 0.5); sized(r.light, (0.5 + 0.07 * sin(elapsed * 9)) * (0.4 + 0.6 * left) * ease((e + SHUT * 0.6) / (SHUT * 0.6))); r.light.smokeOpacity = left; }
    };
    // The visitor walking into their own: up to its face from either side, or across it in one stride.
    const entered = (r, cave) => {
      const p = cave.root.position, dx = p.x - r.x, dz = p.z - r.z, s = sin(r.yaw), c = cos(r.yaw), front = dx * s + dz * c, was = r.front, up = p.y - cave.baseY - r.y;
      r.front = front;
      if (r.t < OPEN || cave.camp.seat || abs(dx * c - dz * s) > RING.r - 0.1 || up < -1 || up > RING.up + RING.r - 0.6) return false;
      return abs(was) >= 0.55 && abs(was) < 4 && (abs(front) < 0.55 || was * front < 0);
    };
    // The dust off the visitor's die, wherever it is: from the flight, or the hand (where it was last drawn there), and what
    // has left it rising on after it is gone.
    const dust = (dt, elapsed, cave) => {
      let kind = null, x = 0, y = 0, z = 0, seen = null;
      for (let i = 0; i < flights.length; i++) { const f = flights[i]; if (f.live && f.mine) { kind = f.kind; x = f.x; y = f.y; z = f.z; } }
      if (!kind && cave && cave.parts.club.visible) {
        const n = cave.keepDie && cave.keepDie.visible ? cave.keepDie : cave.keepCitadelDie && cave.keepCitadelDie.visible ? cave.keepCitadelDie : null;
        if (n) { seen = n === cave.keepDie ? "die" : "cdie"; if (seen === heldKind) { kind = seen; x = n.world[12]; y = n.world[13]; z = n.world[14]; } }
      }
      heldKind = seen;
      for (let i = 0; i < IDS.length; i++) {
        const k = IDS[i], on = k === kind;
        let D = dusts[k];
        if (!D) { if (!on) continue; D = dusts[k] = { cloud: BL.keepBeneath.risingDust(env.root, !!lite, DUST, k === "cdie"), left: 0 }; }
        const at = D.cloud.at;
        if (on) { at.x = x; at.y = y; at.z = z; at.r = DUST.r; D.left = DUST.slow; } else if (D.left > 0) D.left -= dt;
        at.on = on;
        D.cloud.update(env.camera, elapsed, D.left > 0 && !CALM.matches);
      }
    };
    const update = (dt, elapsed) => {
      const people = env.crew(), cave = people && people.player;
      if (cave) hold(cave, away() ? null : BL.keepArms.active);
      flightsUpdate(dt);
      dust(dt, elapsed, cave);
      motes -= dt;
      const shed = motes <= 0;
      if (shed) motes = 0.06;
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        if (r.t < 0) continue;
        r.t += dt;
        if (r.shut >= 0) { if ((r.shut += dt) > SHUT + EMBER) { r.t = -1; r.root.visible = false; continue; } }
        else if (r.t > LIFE) shutRing(r);
        place(r); pose(r, elapsed);
        if (shed && r.shut < 0) { const a = Math.random() * TAU, d = RING.r * (0.9 + Math.random() * 0.3), x = cos(a) * d; env.fx.spawnParticle(KINDS[r.kind].bits[(Math.random() * 3) | 0], r.x + x * cos(r.yaw), r.y + RING.up + sin(a) * d, r.z - x * sin(r.yaw), (Math.random() - 0.5) * 0.3, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.5, 3, -0.2, -1e3); }
        if (r.mine && r.shut < 0 && cave && !env.leaving() && entered(r, cave)) {
          shutRing(r, true); env.audio().portalEnter(r.x, r.y + RING.up, r.z);
          tell(r.kind, "portalshut", r.x, r.y, r.z, r.yaw, { step: 1 });
          env.through(cave, r.kind);
        }
      }
    };
    /** The far end of a portal, standing open behind whoever steps out facing `yaw` at (x, y, z), and shutting at once. */
    const arrive = (x, y, z, yaw, kind) => { const r = open(kind, 0, false, x - sin(yaw) * 1.1, y, z - cos(yaw) * 1.1, yaw); r.t = LIFE - 0.45; r.end = true; };
    const echo = (id, cave, m) => {
      if (m.k === "portalshut") {
        OUT.delete(id);
        for (let i = 0; i < rings.length; i++) if (rings[i].id === id && rings[i].t >= 0) { const r = rings[i]; if (m.step === 1 && r.shut < 0) env.audio().portalEnter(r.x, r.y + RING.up, r.z); shutRing(r, m.step === 1); }
        // Gone through (`step` 1), they step out where it leads wherever they went in.
        if (m.step === 1 && env.dock) { const kind = is(m.w) ? m.w : "die", d = env.dock(kind); env.audio().portalEnter(d.x, d.y + RING.up, d.z); arrive(d.x, d.y, d.z, d.yaw, kind); }
        return;
      }
      if (!cave || cave.root.visible === false || !is(m.w)) return;
      if (m.k === "portal") {
        for (let i = 0; i < rings.length; i++) if (rings[i].id === id) shutRing(rings[i]);
        for (let i = 0; i < flights.length; i++) if (flights[i].id === id) { flights[i].live = false; flights[i].n.visible = false; }
        OUT.set(id, performance.now() + (LIFE + SHUT) * 1000); open(m.w, id, false, m.x, m.y, m.z, m.yaw);
      } else if (m.k === "cast" && m.dx !== undefined) {
        OUT.set(id, performance.now() + THROW.far * 1000); handOf(cave, m.yaw, FROM); launch(m.w, false, id, m.dx, m.dy, m.dz);
      }
    };
    /** Leaving the scene: the visitor's portal here is shut for the others too. */
    const stop = () => {
      const people = env.crew();
      for (let i = 0; i < rings.length; i++) { const r = rings[i]; if (r.mine && r.t >= 0 && r.shut < 0) tell(r.kind, "portalshut", r.x, r.y, r.z, r.yaw, { step: 0 }); }
      if (people && people.player) hold(people.player, null);
    };
    return { cast, echo, arrive, update, stop, get away() { return away(); }, get rings() { return rings; }, get flights() { return flights; } };
  };
  BL.keepDie = { create, is, hold, out, LIFE, OPEN, SHUT, EMBER, RING };
})();
