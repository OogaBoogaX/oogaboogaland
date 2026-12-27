// Valhodl's land enemies as the server runs them (worker/src/games/keep.js), so every player in the land sees the same
// ones: Shards' skeletons, blue and green skeletons and its two
// roaming goblin sorcerers and its blue Ooga, the ember and ice wraiths of Outpost Island's courtyard, and the Skull
// Ogre on the bridge into Cold Storj, in `posts()`'s order, each one's
// index there the `f` every message names (the islet's skeletons and the keep's halls stay each page's own). Pure and loadable in Node
// (keep-layout.js's queries), seeded (`mulberry32`) and stepped in fixed `STEP`s.
//
// `AI` is how each kind moves and fights, scene-keep.js's specs' numbers (the page checks its own against these at
// load and throws on a difference); the page keeps how each looks. Each enemy comes after the nearest player its rules
// allow (`chase`: Shards' near it, Outpost's courtyard near it, Cold Storj's on its bridge or inside its wall near it, Outpost's outside its courtyard near it), walking or running, turns to them,
// and within reach swings, chains its cuts, takes them in its jaws (a wolf) or fires (a
// goblin); what lands on a player is each page's to work out from what it shows (a blow as the swing comes down, a
// shot's flight), but for a wolf's grab, which names whom it took (`grab`). A shot is an event
// (`shot`: the point it is aimed at). A page's hit comes back as `hit`
// (`hurt(f, n, by, push, dx, dz, hold, ash)`), and the one that brings it down names whose blow it was (`die`'s `by`,
// 0 for none), for that page's experience and bananas; `home` once it stands at its post again.
//
// `create({ seed })`, then `step(dt, players)` (players: `{ id, x, y, z }`, y the feet, for every player on foot in the
// land's yard), `hurt`, `rows()` (a row an enemy near anyone: f, x, z, y, yaw, v, swing, cut, hp, dead, whom it
// hunts, flags: 2 grabbing), `busy(players)` (whether any needs stepping), `events` (each `[seq, kind, ...]`) and `since(seq)`.
//
// The caves beneath Cold Storj (src/js/keep-beneath-foes.js) use the same rules for enemies of their own:
// `create({ seed, seq, posts, world })` takes its own list in place of `posts()` (each `{ kind, chase, lazy, post }`,
// with `spec` laid over its kind's rules, and `off` for one that waits:
// neither stepped, sent nor hit until `wake(f)` stands it at its post, a `home`) and the place they are in (`world`:
// `walk(ax, az, bx, bz, feet, r)` and `ground(x, z, feet)` in place of the land's, `route(ax, az, bx, bz, r, out)`
// for the way round what stands there, `hunts(k, x, y, z, mine)` whom a `chase: "beneath"` one comes after, `awake` when all of them are always worked and `bury`, how long a fallen one
// is still sent). A kind with `quake` (the Frost Warden) slams the ground at them from a way off, a
// `quake` as it rears up and another, with the line its ice comes up along, as the mace lands; and one with `roar` roars when it is told to (`roar(f)`, a
// `roar`), as others are let fall round it (`drop`), stood back at its post (`stand`) or taken away (`clear`), all by
// keep-boss.js, which also says when it may be hurt at all (`k.safe`, unseen till then too; `k.still`, seen).
(() => {
  "use strict";
  const scope = typeof window !== "undefined" ? window : globalThis;
  const BL = scope.BL = scope.BL || {};
  const L = BL.keepLayout;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mulberry32 = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const STEP = 0.1, EVENTS = 64;
  // How far a player may be from an enemy for it to be worked (beyond, it stands as it is) and to be sent.
  const AWAKE = 160;
  // As scene-keep.js has them: Shards' chase, the knock-back's reel, the walk's step.
  const SHARDS_CHASE = { aggro: 12, leash: 26 }, REEL = 0.4, STEP_UP = L.STEP;
  const LEVELS = [null, { hp: 3, blow: 1 }, { hp: 6, blow: 1 }, { hp: 10, blow: 2 }, { hp: 16, blow: 3 }, { hp: 24, blow: 3 }, { hp: 32, blow: 4 }, { hp: 42, blow: 4 }];
  const at = (level, spec) => ({ ...spec, level, ...LEVELS[level] });
  // A skeleton (`ready`) keeps its wait between swings counting down as it runs after someone, so one that runs them
  // down swings as it reaches them; the rest count it down only within reach.
  const SKEL = at(1, { respawn: 20, ready: true, sprint: true, walk: 2.3, run: 5.6, near: 1.7, far: 6, accel: 9, turn: 6, r: 0.38, swing: 0.9, every: [0.7, 1.3], reach: 2.3, arc: 0.9, at: 0.5, grace: 5, tall: 2 });
  // The green skeleton is the white one half again as large (keep-models.js `GREEN_SCALE`).
  const G = 1.5;
  /** Each shared kind's rules, by the name `posts()` gives it. */
  const AI = {
    skeleton: SKEL,
    blue: at(2, { ...SKEL }),
    green: at(3, { ...SKEL, near: SKEL.near * G, far: SKEL.far * G, r: SKEL.r * G, reach: SKEL.reach * G, tall: SKEL.tall * G, run: SKEL.run * 1.1 }),
    // The frost skeleton: the green one's size and pace at level 6 (no island has one now; kept for its kind).
    frost: at(6, { ...SKEL, near: SKEL.near * G, far: SKEL.far * G, r: SKEL.r * G, reach: SKEL.reach * G, tall: SKEL.tall * G, run: SKEL.run * 1.1 }),
    wolf: at(3, { respawn: 45, sprint: true, walk: 2.2, run: 9.6, near: 2.6, far: 7, accel: 14, turn: 5, r: 1, swing: 0.6, every: [1.6, 2.6], reach: 3.9, arc: 0.75, at: 0.45, grace: 4, tall: 3,
      grab: { reach: 3.6, arc: 0.6, wait: 1, time: 2 }, prowl: { roam: 10, pause: [1.6, 4.6], aggro: 24, leash: 60, sleep: 110 } }),
    goblin: at(4, { respawn: 40, walk: 2.2, run: 5.2, near: 10, far: 16, accel: 8, turn: 4.2, r: 0.84, swing: 1.15, every: [1.4, 2.6], reach: 18, arc: 0.35, at: 0.5, grace: 4, tall: 3.2, shot: { range: 50, close: 5 }, muzzle: 3.1 }),
    // The ember wraith: level 4 with a level 2 sword, a level 2 enemy's blow; its pause between chains short.
    wraith: { ...at(4, { respawn: 60, sprint: true, walk: 2.4, run: 5.8, near: 2, far: 7, accel: 10, turn: 6.5, r: 0.5, swing: 0.55, every: [0.5, 1], reach: 3.1, arc: 0.9, at: 0.5, grace: 4, tall: 2.4,
      combo: { cuts: [{ swing: 0.6, at: 0.5 }, { swing: 0.5, at: 0.5, arc: 1.5 }, { swing: 0.9, at: 0.5, all: true }] } }), blow: LEVELS[2].blow }
  };
  // The ice wraith: the ember wraith in light blue and white at level 3, with a level 3 sword, its own level's blow.
  AI.icewraith = at(3, { ...AI.wraith });
  // The blue Ooga: the island's default Ooga in blue, white haired and bearded, with our own level 2 sword, at level 3
  // with a level 2 enemy's blow (as the ember wraith's sword is). It runs as fast as a player walks (pilot.js `WALK.speed`) and swings our
  // sword's three cuts as a level 2 sword swings them: each as long as its strike and recovery (crew.js `COMBO`'s
  // `strike` with `MELEE_RECOVER`), landing when ours lands (scene-keep.js `CUTS`' `after`) over our arc, the spin
  // all round. scene-keep.js checks these against crew.js as it loads.
  const OUR_CUTS = [[0.2, 0.15, 1.05], [0.22, 0.16, 1.75], [0.85, 0.4, 0]].map(([strike, after, arc]) => {
    const swing = strike + 0.112;
    return arc ? { swing, at: after / swing, arc } : { swing, at: after / swing, all: true };
  });
  AI.blueooga = { ...at(3, { ...AI.wraith, walk: 2.6, run: 7.75, near: 2.6, accel: 20, r: 0.45, tall: 2.2, combo: { cuts: OUR_CUTS } }), blow: LEVELS[2].blow };
  // The Large Spiked Skeleton in the Frost Warden's arena: the blue Ooga's rules, level, blow and chain of three with twice its
  // hit points (`tough`), four times its size
  // (`r`, `tall`) with an axe's reach to match, and each cut twice as long, since he heaves a great axe through it.
  AI.spikedlarge = { ...AI.blueooga, tough: 2, hp: AI.blueooga.hp * 2, near: 5.5, far: 14, accel: 10, turn: 4, r: 1.8, reach: 10, tall: 8.8, combo: { cuts: OUR_CUTS.map((c) => ({ ...c, swing: c.swing * 2 })) } };
  // The Frost Warden at the far end of the caves beneath Cold Storj: the Large Spiked Skeleton's rules at four fifths of
  // its size (its hit points, blow and speed its own), with a slam of his own at whoever is
  // out of his mace's reach (`quake`, `quakeStep`), between `from` and `to` m off with clear level ground between them. He
  // rears up for `wind` s, turning after them, and the mace comes down: from it shards of ice burst up out of the ground
  // toward where they are then, `past` m beyond them, fanning out as they go, each striking within `half` m of itself. `hold` s after it
  // he rears up and slams again, aimed anew, `slams` in all, and after the last lunges at them, `speed` m/s for up to `lunge` s, and goes straight into his chain; then not again for `every` s.
  // He runs three quarters as fast as they do. In his arena (keep-boss.js) he cannot be hurt till the fight begins (`safe`), and comes out for it (`entry`, s into that) at `quake.comes` times his run:
  // running at whoever is nearest until they are `meet` m off, or for `late` s, then his slams, a roar in place of the lunge, and on as ever; a blow rocks him and cuts his own short
  // no more than once in `steady` s, or a few players would never let him strike; he rests `rest` times as long as his
  // kind between attacks; and he roars (`roar`: standing `time` s, his Draugr let fall `at` s into it).
  AI.frostwarden = { ...AI.spikedlarge, run: AI.spikedlarge.run * 0.75, steady: 2.5, roar: { at: 0.9, time: 1.9 }, near: 4.4, far: 11.2, r: 1.44, reach: 8, tall: 7.04, quake: { from: 11, to: 24, wind: 1.1, hold: 0.3, slams: 3, speed: 17, lunge: 1.2, past: 4, half: 1.15, first: 0.5, every: [6, 9], meet: 15, late: 18, comes: 2 } };
  // The Draugr in the caves beneath Cold Storj: the Large Spiked Skeleton's rules, hit
  // points and blow at half its size. Once it has taken after someone it never gives up
  // (`tireless`) while they are in its reach (`AWAKE`) and on its own level (keep-beneath-foes.js `hunts`).
  AI.draugr = { ...AI.spikedlarge, near: 2.75, far: 7, r: 0.9, reach: 5, tall: 4.4, tireless: true };
  // The Skull Ogre on Cold Storj's bridge: the Draugr's rules at a third again his size (`near`, `far`, `r`, `reach`,
  // `tall`), but that he leaves off as the bridge's others do.
  AI.skullogre = { ...AI.draugr, near: 3.6, far: 9.1, r: 1.17, reach: 6.5, tall: 5.72, tireless: false };
  // The Small Spiked Skeletons in the caves beneath Cold Storj (keep-beneath-foes.js) and inside its wall of dice: the blue Ooga's rules, at a
  // third again its size (`r`, `tall`) and the reach its axe has at that.
  AI.spikedsmall = { ...AI.blueooga, r: 0.52, reach: 3.3, tall: 2.9 };
  // Outpost Island's skeletons, outside its courtyard: the white skeleton under a kind of its own, for the page to
  // dress (scene-keep.js `OUTWARD_SKEL`, heard struck as the other enemies are).
  AI.outskeleton = SKEL;
  // One that waited (`from`) lies `LAID` s once it falls and is gone for good; left alone, no player near, it is gone after `LEFT` s, and
  // a `tireless` first one, led off and then left, is back at its post.
  const LAID = 6, LEFT = 20;
  // A place kept twice over (keep-beneath-foes.js): once the last of those that keep it (a post's `keeps`, the place's
  // name) has been down `after` s, those that wait on it (`off`, `from` that name) come out at their posts. None of the
  // first is back while any of the second is about, or a player within `held` m of its post.
  const WAVE = { after: 1, held: 70 };
  // How long one let fall out of the air (`drop`) is coming down and finding its feet, s.
  const FALL = 1.5;
  let postList = null;
  /** The shared enemies, in order: `{ kind, chase, lazy, post }`, each `kind` a key of `AI`. Built once. */
  const posts = () => {
    if (postList) return postList;
    const out = [], put = (kind, chase, lazy, post) => { if (post) out.push({ kind, chase, lazy, post }); };
    // Shards': its skeletons, then its blue and green skeletons.
    L.SHARDS.skeletons.forEach((post) => put("skeleton", "shards", true, post));
    const F = L.SHARDS.foes;
    F.blues.forEach((post) => put("blue", "shards", true, post)); F.greens.forEach((post) => put("green", "shards", true, post));
    // And its two goblin sorcerers, each roaming its half of the island's outside (its post's `patrol`).
    F.goblins.forEach((post) => put("goblin", "shards", false, post));
    // And its blue Ooga.
    F.oogas.forEach((post) => put("blueooga", "shards", true, post));
    // Outpost Island's courtyard's: its ember wraiths, then its ice wraiths.
    L.OUTPOST.foes.wraiths.forEach((post) => put("wraith", "outpost", true, post));
    L.OUTPOST.foes.iceWraiths.forEach((post) => put("icewraith", "outpost", true, post));
    // Outpost Island's skeletons outside its courtyard, each standing at its spot, after them.
    L.OUTPOST.foes.skeletons.forEach((post) => put("outskeleton", "outward", true, post));
    // The five Small Spiked Skeletons that walk the inside of Cold Storj's wall of dice (their posts' `patrol`).
    L.STORJ.foes.guards.forEach((post) => put("spikedsmall", "storjbridge", false, post));
    // And the Skull Ogre on the bridge into it.
    put("skullogre", "storjbridge", false, L.STORJ.foes.ogre);
    return postList = out;
  };
  const clampTo = (v, a) => Math.max(-a, Math.min(a, v)), gapTo = (k, x, z) => { const g = Math.atan2(x - k.x, z - k.z) - k.yaw; return Math.atan2(Math.sin(g), Math.cos(g)); };
  /** `dt` s of the far slam of `k` (`S.quake`), here and on a page that runs its own (scene-keep.js `foeUpdate`): `p`,
   *  `d` m off with their feet at `py`, is whoever it hunts if it does (`here`); `E` its place's `walk`, `ground` and `rand`, told
   *  as it rears up (`rear(k)`) and as the mace lands (`land(k, long)`, the ice's line along its yaw, `long` m), and to `roar(k)` once one coming out has struck. True while
   *  that is all it does. */
  const quakeStep = (k, dt, here, p, py, d, E) => {
    const S = k.S, W = S.quake, coming = k.entry >= 0;
    if (k.quakeT < 0) {
      k.quakeNext = Math.max(0, k.quakeNext - dt);
      if (coming) { k.next = Math.max(k.next, 0.5); if ((k.entry += dt) > W.late) { k.entry = -1; E.roar(k); return true; } }
      if (!here || k.quakeNext > 0 || k.stagger > 0 || k.swing >= 0 || d < (coming ? 0 : W.from) || d > (coming ? W.meet : W.to) || !coming && Math.abs(py - k.y) > 1.6) return false;
      const n = Math.ceil(d - S.near), ux = (p.x - k.x) / d, uz = (p.z - k.z) / d;
      for (let i = 0; i < n; i++) if (!E.walk(k.x + ux * i, k.z + uz * i, k.x + ux * (i + 1), k.z + uz * (i + 1), k.y, S.r, S.tall)) { k.quakeNext = 0.4; return false; }
      k.quakeT = 0; k.quakes = 1; k.v = 0; E.rear(k);
      return true;
    }
    const was = k.quakeT, go = W.wind + W.hold;
    if (was < W.wind && !here) { k.quakeT = -1; k.quakeNext = 1; return false; }
    k.quakeT += dt; k.v = 0;
    if (was < W.wind) {
      k.yaw += clampTo(gapTo(k, p.x, p.z), S.turn * dt);
      if (k.quakeT >= W.wind) { k.yaw = Math.atan2(p.x - k.x, p.z - k.z); E.land(k, Math.min(W.to, d) + W.past); }
      return true;
    }
    if (k.quakeT < go) return true;
    // Again, at wherever they are now, before he comes for them.
    if (here && k.quakes < W.slams) { k.quakes++; k.quakeT = 0; E.rear(k); return true; }
    if (coming) { k.entry = -1; k.quakeT = -1; k.quakeNext = W.every[0]; k.next = 0; E.roar(k); return true; }
    if (here) k.yaw += clampTo(gapTo(k, p.x, p.z), S.turn * dt);
    const step = W.speed * dt, x = k.x + Math.sin(k.yaw) * step, z = k.z + Math.cos(k.yaw) * step;
    if (here && d > S.near && k.quakeT < go + W.lunge && E.walk(k.x, k.z, x, z, k.y, S.r, S.tall)) { k.x = x; k.z = z; k.y = E.ground(x, z, k.y + 0.3); k.v = W.speed; return true; }
    // There, or as near as it could come: the chain at once.
    k.quakeT = -1; k.quakeNext = (W.every[0] + E.rand() * (W.every[1] - W.every[0])) * (k.rest || 1); k.next = 0;
    if (here && d < S.reach - 0.3) { k.swing = 0; k.cut = 0; }
    return true;
  };
  const landWalk = (ax, az, bx, bz, feet, r) => L.walkClear(ax, az, bx, bz, feet, r, true, true) && !L.lavaAt(bx, bz, feet);
  const landGround = (x, z, feet) => L.supportAt(x, z, feet, true, true);

  const create = ({ seed = 1, seq: from = 0, posts: list = null, world = null } = {}) => {
    const rand = mulberry32(seed), events = [], WAY = { x: 0, z: 0 };
    // The land's own ground and walking, or the place these enemies were made for (`world`).
    const walk = world ? world.walk : landWalk, ground = world ? world.ground : landGround, awake = !!(world && world.awake), bury = (world && world.bury) || Infinity;
    let seq = from, carry = 0;
    const say = (e) => { e.unshift(++seq); events.push(e); if (events.length > EVENTS) events.shift(); };
    const foes = (list || posts()).map((q, f) => {
      const S = { ...AI[q.kind], ...q.spec, chase: q.chase, lazy: q.lazy, post: q.post };
      const k = { f, S, x: 0, z: 0, y: 0, yaw: 0, v: 0, swing: -1, cut: 0, next: 1, grace: 0, hp: S.hp, dead: -1, stagger: 0, stuck: 0, shove: 0, shoveX: 0, shoveZ: 0, held: 0, off: !!q.off, from: q.from, keeps: q.keeps, idle: 0,
        quakeT: -1, quakeNext: 0, quakes: 0, grabT: -1, grabWait: 0, roarT: -1, entry: -1, firm: 0, rest: 1, safe: false, still: false, target: 0, hunting: false, blind: false, near: false,
        quad: S.prowl ? { pause: 1, goX: 0, goZ: 0, walkT: 0 } : null };
      home(k);
      return k;
    });
    function home(k) {
      const S = k.S;
      k.x = S.post.x; k.z = S.post.z; k.y = ground(k.x, k.z, S.post.y === undefined ? 4 : S.post.y + 0.5); k.yaw = S.post.yaw; k.v = 0; k.swing = -1; k.cut = 0; k.grace = S.grace; k.next = 1;
      k.hp = S.hp; k.dead = -1; k.stagger = 0; k.blind = false; k.quakeT = -1; k.quakeNext = S.quake ? S.quake.first : 0; k.grabT = -1; k.roarT = -1; k.entry = -1; k.firm = 0; k.target = 0; k.hunting = false; k.shove = 0; k.held = 0;
      if (k.quad) { k.quad.pause = 1; k.quad.goX = k.x; k.quad.goZ = k.z; }
      // One whose post says `eager` takes after whoever comes near at once, with no grace.
      if (S.post && S.post.eager) k.grace = 0;
      const R = S.post && S.post.patrol;
      if (R) { k.pat = k.pat || {}; k.pat.i = R.length >> 1; k.pat.dir = 1; k.pat.goX = k.x; k.pat.goZ = k.z; }
    }
    const waving = (id) => { for (const c of foes) if (c.from === id && !c.off) return true; return false; };
    const callUp = (id) => {
      for (const c of foes) if (c.keeps === id && c.dead < 0) return;
      if (!waving(id)) for (const c of foes) if (c.from === id) { c.off = false; c.idle = 0; home(c); }
    };
    const kept = (k, players) => {
      if (k.keeps === undefined) return false;
      for (const p of players) if (Math.hypot(p.x - k.S.post.x, p.z - k.S.post.z) < WAVE.held) return true;
      return waving(k.keeps);
    };
    // A patroller left alone (its post's `patrol`): on to the next point of its stretch once at this one (or held up),
    // turning back at either end.
    const patrolStep = (k) => {
      const R = k.S.post.patrol, Q = k.pat;
      if (Math.hypot(k.x - Q.goX, k.z - Q.goZ) > 0.8 && k.stuck <= 0.8) return;
      Q.i += Q.dir;
      if (Q.i < 0 || Q.i >= R.length) { Q.dir = -Q.dir; Q.i += 2 * Q.dir; }
      Q.goX = R[Q.i][0]; Q.goZ = R[Q.i][1]; k.stuck = 0;
    };
    // Whether `k` comes after the player `p` (scene-keep.js's `chase` for these three).
    const chases = (k, p) => {
      const S = k.S, mine = k.hunting && k.target === p.id;
      // The caves' beneath Cold Storj: as their own place says.
      if (S.chase === "beneath") return world.hunts(k, p.x, p.y, p.z, mine);
      if (S.chase === "shards") {
        const W = S.post;
        if (L.shardsDist(p.x, p.z) < 0.5 || Math.abs(p.y - k.y) > 4 || Math.hypot(p.x - W.x, p.z - W.z) > (W.leash || SHARDS_CHASE.leash)) return false;
        return mine || Math.hypot(p.x - k.x, p.z - k.z) < (W.aggro || SHARDS_CHASE.aggro);
      }
      // Outpost's outside its courtyard: whoever walks there within the post's `aggro`, until they are its `leash` from
      // the post or go into the courtyard or off the island.
      if (S.chase === "outward") {
        const W = S.post;
        return L.outsideCourtyard(p.x, p.z) && Math.abs(p.y - k.y) < 4 && Math.hypot(p.x - W.x, p.z - W.z) < W.leash && (mine || Math.hypot(p.x - k.x, p.z - k.z) < W.aggro);
      }
      // The Large Spiked Skeleton's and the small ones' inside the wall of dice: whoever is on Cold Storj's bridge or inside its wall within
      // the post's `aggro` of it.
      if (S.chase === "storjbridge") {
        const W = S.post;
        return (L.inStorjWall(p.x, p.z) || L.onStorjBridge(p.x, p.z)) && Math.abs(p.y - k.y) < 6 && Math.hypot(p.x - k.x, p.z - k.z) < W.aggro;
      }
      // Outpost's courtyard's: whoever walks it within the post's `aggro`, until they leave it.
      return L.inCourtyard(p.x, p.z) && Math.abs(p.y - k.y) < 4 && (mine || Math.hypot(p.x - k.x, p.z - k.z) < S.post.aggro);
    };
    // Whom it follows: whoever it hunts while it still may, else the nearest it may.
    const pick = (k, players) => {
      let best = null, bd = Infinity;
      for (const p of players) {
        if (!chases(k, p)) continue;
        if (k.hunting && k.target === p.id) return p;
        const d = Math.hypot(p.x - k.x, p.z - k.z);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    // A straight line from its muzzle to their chest clear of the ground and of what stands in the air's way.
    const sighted = (k, p) => {
      if (world) return !world.sight || world.sight(k, p);
      const mx = k.x + Math.sin(k.yaw) * 0.8, my = k.y + k.S.muzzle, mz = k.z + Math.cos(k.yaw) * 0.8, ty = p.y + 0.9, dx = p.x - mx, dy = ty - my, dz = p.z - mz, n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.9));
      for (let i = 1; i < n; i++) {
        const x = mx + dx * i / n, y = my + dy * i / n, z = mz + dz * i / n;
        if (ground(x, z, y) > y || !L.flyClear(x, z, x, z, y, 0.1, true, true, true)) return false;
      }
      return true;
    };
    const prowl = (k, dt) => {
      const W = k.S.prowl, Q = k.quad;
      if (Q.pause > 0) {
        Q.pause -= dt;
        if (Q.pause > 0) return;
        const a = rand() * Math.PI * 2, r = W.roam * Math.sqrt(rand());
        Q.goX = k.S.post.x + Math.cos(a) * r; Q.goZ = k.S.post.z + Math.sin(a) * r; Q.walkT = 0;
      } else if ((Q.walkT += dt) > 14 || k.stuck > 0.8 || Math.hypot(k.x - Q.goX, k.z - Q.goZ) < 0.6) {
        Q.pause = W.pause[0] + rand() * (W.pause[1] - W.pause[0]); Q.goX = k.x; Q.goZ = k.z;
      }
    };
    const QUAKE = { walk, ground, rand, roar: (k) => roar(k.f), rear: (k) => say(["quake", k.f]), land: (k, long) => say(["quake", k.f, r2(k.x), r2(k.z), r2(k.y), r2(k.yaw), r2(long)]) };
    const wait = (k) => (k.S.every[0] + rand() * (k.S.every[1] - k.S.every[0])) * k.rest;
    const one = (k, dt, players) => {
      const S = k.S;
      if (k.dead >= 0) {
        const was = k.dead;
        k.dead += dt;
        if (k.keeps !== undefined && was < WAVE.after && k.dead >= WAVE.after) callUp(k.keeps);
        // One that waited is gone; the rest are back at their posts once their time is up.
        if (k.from !== undefined) { if (k.dead > LAID) k.off = true; }
        else if (k.dead > S.respawn && !kept(k, players)) { home(k); say(["home", k.f]); }
        return;
      }
      if (k.shove > 0) {
        const step = Math.min(k.shove, (3 + 3 * k.shove) * dt), nx = k.x + k.shoveX * step, nz = k.z + k.shoveZ * step;
        if (walk(k.x, k.z, nx, nz, k.y, S.r, S.tall)) { k.x = nx; k.z = nz; k.shove -= step; } else k.shove = 0;
      }
      if (k.held > 0) { k.held -= dt; k.v = 0; k.swing = -1; k.grabT = -1; return; }
      if (k.firm > 0) k.firm -= dt;
      if (k.roarT >= 0) { k.v = 0; if ((k.roarT += dt) >= S.roar.time) k.roarT = -1; return; }
      if (k.stagger > 0) { k.stagger -= dt; k.v = 0; }
      // A wolf with someone in its jaws stands until it lets go.
      if (k.grabT >= 0) {
        k.grabT += dt; k.v = 0;
        if (k.grabT >= S.grab.time) { k.grabT = -1; k.next = wait(k); k.grace = Math.max(k.grace, 1.2); }
        return;
      }
      k.grace = Math.max(0, k.grace - dt);
      const p = k.grace <= 0 ? pick(k, players) : null, here = !!p;
      // One whose post says `eager` strikes as soon as it comes within reach of whoever it has just taken after.
      if (here && !k.hunting && S.post && S.post.eager) k.next = 0;
      k.hunting = here; k.target = here ? p.id : 0;
      if (!here && S.lazy && k.v === 0 && k.swing < 0 && Math.hypot(k.x - S.post.x, k.z - S.post.z) < 0.6) return;
      if (!here && S.prowl) {
        let near = false;
        for (const q of players) if (Math.hypot(q.x - k.x, q.z - k.z) <= S.prowl.sleep) { near = true; break; }
        if (!near) { k.v = 0; return; }
        prowl(k, dt);
      }
      if (!here && k.pat) patrolStep(k);
      const homeTo = S.prowl ? k.quad : k.pat || null;
      const tx = here ? p.x : homeTo ? homeTo.goX : S.post.x, tz = here ? p.z : homeTo ? homeTo.goZ : S.post.z, dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz);
      if (S.quake && quakeStep(k, dt, here, p, here ? p.y : 0, d, QUAKE)) return;
      const near = S.shot && k.blind ? S.shot.close : S.near;
      const want = k.stagger > 0 ? 0 : here && S.sprint ? (d > near ? (S.grab ? Math.min(S.run, (d - near) * 3 + 1.2) : S.run * (k.entry >= 0 ? S.quake.comes : 1)) : 0) : here ? (d > S.far ? S.run : d > near ? Math.min(S.walk, (d - near) * 3 + 0.9) : 0) : d > 0.5 ? S.walk : 0;
      k.v += clamp(want - k.v, -S.accel * dt, S.accel * dt);
      // Outpost's go round the keep in their courtyard's middle.
      WAY.x = tx; WAY.z = tz;
      if (S.chase === "outpost") L.courtyardRoute(k.x, k.z, tx, tz, WAY);
      else if (world && world.route) world.route(k.x, k.z, tx, tz, S.r, WAY, k.y);
      const aim = !here && d <= 0.5 ? (homeTo ? k.yaw : S.post.yaw) : Math.atan2(WAY.x - k.x, WAY.z - k.z);
      if (d > 0.3 || !here) { let gap = aim - k.yaw; gap = Math.atan2(Math.sin(gap), Math.cos(gap)); k.yaw += clamp(gap, -S.turn * dt, S.turn * dt); }
      if (k.v > 0.01) {
        const sx = Math.sin(k.yaw) * k.v * dt, sz = Math.cos(k.yaw) * k.v * dt, lift = k.stuck > 0.6 ? STEP_UP : 0;
        if (walk(k.x, k.z, k.x + sx, k.z + sz, k.y + lift, S.r, S.tall)) { k.x += sx; k.z += sz; k.stuck = 0; }
        else if (walk(k.x, k.z, k.x + sx, k.z, k.y + lift, S.r, S.tall)) { k.x += sx; k.stuck += dt * 0.5; }
        else if (walk(k.x, k.z, k.x, k.z + sz, k.y + lift, S.r, S.tall)) { k.z += sz; k.stuck += dt * 0.5; }
        else { k.v = 0; k.stuck += dt; }
        k.y = ground(k.x, k.z, k.y + 0.3 + lift);
      } else k.stuck = 0;
      let off = Math.atan2(dx, dz) - k.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
      if (k.swing >= 0) {
        const was = k.swing, C = S.combo ? S.combo.cuts[k.cut] : null;
        k.swing += dt / (C ? C.swing : S.swing);
        if (S.shot && was < S.at && k.swing >= S.at && here) say(["shot", k.f, p.x, p.y + 0.9, p.z]);
        if (k.swing >= 1) {
          if (C && k.cut < S.combo.cuts.length - 1) { k.cut++; k.swing = 0; }
          else { k.swing = -1; k.next = wait(k); }
        }
      } else if (S.grab && (k.next > 0 || !(here && d < S.reach - 0.3))) { k.next = Math.max(0, k.next - dt); k.grabWait = 0; }
      else if (here && k.stagger <= 0 && d < S.reach - 0.3) {
        k.next -= dt;
        if (k.next <= 0) {
          if (S.grab) {
            if (d < S.grab.reach && Math.abs(off) < S.grab.arc) { if ((k.grabWait += dt) >= S.grab.wait) { k.grabT = 0; k.grabWait = 0; k.v = 0; k.swing = -1; say(["grab", k.f, p.id]); } } else k.grabWait = 0;
            k.next = 0;
          } else if (!S.shot) { k.swing = 0; k.cut = 0; }
          else if (Math.abs(off) < S.arc) { k.blind = !sighted(k, p); if (k.blind) k.next = 0.4; else k.swing = 0; }
        }
      } else if (S.ready && here) k.next = Math.max(0, k.next - dt);
      else if (S.shot) k.blind = false;
    };
    const step = (dt, players) => {
      carry = Math.min(carry + dt, 1);
      while (carry >= STEP) {
        carry -= STEP;
        for (const k of foes) {
          if (k.off) continue;
          k.near = awake;
          if (!awake) for (const p of players) if (Math.abs(p.x - k.x) < AWAKE && Math.abs(p.z - k.z) < AWAKE) { k.near = true; break; }
          if (k.from !== undefined) { k.idle = k.near ? 0 : k.idle + STEP; if (k.idle > LEFT && k.dead < 0) { k.off = true; continue; } }
          else if (k.S.tireless && k.dead < 0) { k.idle = k.near ? 0 : k.idle + STEP; if (k.idle > LEFT) { k.idle = 0; home(k); say(["home", k.f]); } }
          if (k.near || k.dead >= 0) one(k, STEP, players);
        }
        // They keep apart, each shouldered out of another's way half the overlap, where it may step.
        for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) {
          const a = foes[i], b = foes[j];
          if (a.dead >= 0 || b.dead >= 0 || !a.near || b.off) continue;
          const dx = b.x - a.x, dz = b.z - a.z;
          if (dx > 4 || dx < -4 || dz > 4 || dz < -4) continue;
          const d = Math.hypot(dx, dz), gap = a.S.r + b.S.r + 0.1 - d;
          if (gap <= 0 || d < 1e-4 || Math.abs(a.y - b.y) > 4) continue;
          const ux = dx / d * gap / 2, uz = dz / d * gap / 2;
          if (walk(a.x, a.z, a.x - ux, a.z - uz, a.y, a.S.r, a.S.tall)) { a.x -= ux; a.z -= uz; }
          if (walk(b.x, b.z, b.x + ux, b.z + uz, b.y, b.S.r, b.S.tall)) { b.x += ux; b.z += uz; }
        }
      }
    };
    /** A page's blow on `f`: `n` hit points, `by` the player it is credited to (0 for none), pushed `push` m along
     *  (`dx`, `dz`), held `hold` s; brought down, it says so (`die`). */
    const hurt = (f, n, by, push = 0, dx = 0, dz = 0, hold = 0, ash = false) => {
      const k = foes[f];
      if (!k || k.off || k.dead >= 0 || k.safe || k.still) return false;
      if (hold > 0) { k.held = Math.max(k.held, hold); k.grabT = -1; }
      if (!(n > 0)) return false;
      k.hp -= n;
      if (!(k.firm > 0 || k.entry >= 0)) { k.swing = -1; k.cut = 0; k.stagger = Math.max(k.stagger, REEL); k.v = 0; k.firm = k.S.steady || 0; }
      const d = Math.hypot(dx, dz);
      if (push > k.shove && d > 1e-3) { k.shove = push; k.shoveX = dx / d; k.shoveZ = dz / d; }
      if (k.hp > 0) return false;
      k.hp = 0; k.dead = 0; k.grabT = -1; k.quakeT = -1; k.roarT = -1; k.hunting = false; k.target = 0;
      say(["die", f, by || 0, ash ? 1 : 0]);
      return true;
    };
    const r2 = (v) => Math.round(v * 100) / 100;
    const rows = () => {
      const out = [];
      for (const k of foes) if (!k.off && (k.near || k.dead >= 0) && !(k.dead > bury)) out.push([k.f, r2(k.x), r2(k.z), r2(k.y), r2(k.yaw), r2(k.v), r2(k.swing), k.cut, r2(k.hp), r2(k.dead), k.target, (k.leapT >= 0 ? 1 : 0) | (k.grabT >= 0 ? 2 : 0)]);
      return out;
    };
    /** Whether anything here needs stepping: an enemy fallen and due back, or one of `players` near any. */
    const busy = (players) => {
      for (const k of foes) {
        if (k.off) continue;
        if (k.dead >= 0) return true;
        for (const p of players) if (Math.abs(p.x - k.x) < AWAKE && Math.abs(p.z - k.z) < AWAKE) return true;
      }
      return false;
    };
    /** One that waited (`off`) stands at its post, live. */
    const wake = (f) => {
      const k = foes[f];
      if (!k || !k.off) return false;
      k.off = false; home(k);
      say(["home", f]);
      return true;
    };
    /** `f` back whole at its post, as one whose time is up is. */
    const stand = (f) => { home(foes[f]); say(["home", f]); };
    /** `f` begins its roar (`S.roar`), a `roar`; breaking off a swing or a flinch; false when it cannot now. */
    const roar = (f) => {
      const k = foes[f];
      if (k.dead >= 0 || k.quakeT >= 0 || k.roarT >= 0 || k.held > 0) return false;
      k.roarT = 0; k.swing = -1; k.stagger = 0; k.v = 0; say(["roar", f]);
      return true;
    };
    /** One that waited falls out of the air to (x, z), that place its post, and stands `FALL` s before it does anything. */
    const drop = (f, x, z, yaw) => { const k = foes[f]; k.S.post = { ...k.S.post, x, z, yaw }; k.off = false; k.idle = 0; home(k); k.stagger = FALL; };
    /** `f` gone, as one that waits is. */
    const clear = (f) => { foes[f].off = true; };
    return { foes, events, step, hurt, rows, busy, wake, stand, roar, drop, clear, get seq() { return seq; }, since: (after) => events.filter((e) => e[0] > after) };
  };
  BL.keepFoesSim = { create, posts, quakeStep, WAVE, FALL, AI, STEP, AWAKE };
})();
