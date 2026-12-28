// ShipWars, Valhodl's faction sea battle, as the server runs it (worker/src/games/keep.js) and a page alone does for a
// practice match (keep-shipwars-hud.js): two factions, FIAT and BITCOIN, fight in match ships out in the arena. Pure and
// loadable in Node (keep-layout.js's `SHIPWARS`), seeded (`mulberry32`), its clock the time it is stepped.
//
// Phases: `idle` (nobody has joined), `lobby` (someone has), `countdown`, `battle`, `results`, then idle again (or the
// lobby, of whoever has joined the next one meanwhile).
// Joining is a page's word (`join`: a faction, or -1 for the one with fewer players), wherever its visitor is in the
// land, and they may go on wandering. The countdown starts `T.wait` s after the first joined, or once everyone who has
// joined says to start (`ready`); more may join until it is out, and after it into the match itself: at the helm of a
// computer's ship of their faction's, else as crew of the ship with the fewest.
// The fleet: every ship is of one class (`CLASS`), as many a side as the fuller side needs (`CREW` to a ship) and never
// under `FLEET_MIN`, the same for both. A side's players captain a ship each, in the order they came, the rest crew them;
// a ship left over has a computer for a captain (`captain` 0). Ships are the match's own (index `s`).
// A computer sails a ship with no captain, and one whose captain's page has not said where she is for `T.quiet` s (they
// are not aboard yet, have left her helm for a gun, or their page sleeps; `auto` in her row), until it does. A player not
// aboard within `T.arrive` s, or whose page says nothing (`here`) for `T.lost`, is let go. A computer keeps inside the arena, makes for the island worth most to its side (`choose`; the last of each side's keeps nearer home), goes
// for a shard near it, fights whoever comes near, broadside on, and keeps clear of the islands and the other ships; its balls are flown here (`balls`, each a `shot` for
// the pages to show) and land on whatever hull lies where they come down, so no page has a say in them.
// The battle: a captain's page says where their ship is (`move`); a page's ball that met an enemy ship is a `hit`,
// checked here (the shooter in the match and the ship they fire from afloat: the one whose gun they man, else their
// own; the target an enemy afloat and in range, or an enemy's fort (`i`); no faster than that ship's guns load) and taken off the target's hull
// here, which alone says how each ship stands. A ship with no hull sinks, a point for the other faction, and is back
// `T.respawn` s later as far out as her harbour on her own side, as far from the enemy as it allows (`spawnSpot`).
// The islands (keep-layout.js `SHIPWARS.reef`, the five with a `ring`; `isles` here, in that order): a side's ships lying in one's ring
// raise their colour on it (`ISLE.take` s from nobody's to theirs, sooner with a second ship), an enemy's first brought down to nobody's in as long again;
// with both sides in the ring it stands still, and left alone it goes back to whoever holds it. Each block a side's island
// mines while it holds it is a point for it: one in `T.mine` s to begin with, and at each of `T.halvings` (the Halvings) the time to one
// doubles (`mineFor`), so the islands pay half as much and sinking a ship, always one block, is worth the more. Its fort fires on that side's enemies in reach, one ball each `FORT.each` s, and `FORT.hp` hits
// silence it for `FORT.down` s; nobody's fires at nobody.
// The lightning currents (`currentAt`) carry a ship along with them and hold her back against them (`carried`), a computer's
// here and a player's on their page alike.
// The arena is the same size from start to end: a ship outside it loses `STORM_HURT` of her hull every `T.stormEvery` s. The first
// faction to `TARGET` points, of blocks and sinkings, wins, else the one ahead when `T.battle` runs out, level a draw. With no player left in it
// the match is over. A player may mend any ship of their faction, a point no sooner than `MEND_EACH` s after their last.
// A captain's own upgrades sail with them: their ranks of hull, guns and sails, the best they have on any ship
// (keep-progress.js `UPGRADES`), are fitted to her once a captaincy (`fit`), damage and all, and come off as another has her; and the helm's five
// (`ACTS`) are worked here as asked (`act`, a ram's blow `ram`), each player's wait for each running on whatever becomes of their ship.
// Shards hover in the arena: the first ship whose hull touches one takes it and its effect at once (`KINDS`): `health` a quarter
// of her hull back; `shield` and `ghost` no hit lands on her (a ghost fires none either, and her enemies' maps lose her); `fire` her hits 1.5
// times and a burn on whoever they land on; `sail` and `reload` her page's to apply (faster sailing; guns loading twice
// as fast, the hit limit here loosened to match); `thor` three bolts on the nearest enemy, a tenth of her hull each;
// `ink` a cloud where she was (`clouds`) in which no enemy ship or fort fires; `mines` three in a row astern (`mines`), each for the first
// enemy to touch it; and for her whole side `hash`, its islands mining `rate` times as fast, and `cold`, its nearest island (or the
// next it takes, with none held) not to be brought down.
// A match is `ranked` if both factions had a player for at least half of it. The result, once (`takeResult`): a ranked
// match's winning faction and those of its players as it ended who were in at least `WIN_PART` of it, for the leaderboard;
// a draw names nobody, an unranked match
// gives none. Each player's row (`who`) then says the share of it they were in (`part`, 0 till it ends), which with
// their sinkings and the islands they took is what it pays them (keep-progress.js `shipwarsPay`). What each is owed is kept
// (`due(id)`) until their page says it has paid them (`paid(id, n)`) or the next match ends, so a page asleep or out of
// reach as it ended pays them once it is back.
//
// While the arena is `closed` (the countdown and the battle) no other ship may be in it; `clearOf` is where one is moved to.
//
// `create({ seed, seq })` (`seq`, the number its events count on from), `step(dt)`, `join(id, f, name)`, `leave(id)`,
// `ready(id, on)`, `move(id, s, x, z, yaw, v)`, `fit(id, s, hull, guns, sails)`, `act(id, s, kind)`, `ram(id, s, o)`, `hit(id, s, n, f, i)`, `mend(id, s, n)`, `gun(id, s, g)` / `ungun(id)`,
// `here(id)` (heard from, once they are aboard), `gone(id)` / `back(id)`, `factionOf(id)`, `inMatch(id)`, `active()` (a match under
// way), `state()` (what the pages get), `takeResult()`, `due(id)` / `paid(id, n)`, `events`.
(() => {
  "use strict";
  const scope = typeof window !== "undefined" ? window : globalThis;
  const BL = scope.BL = scope.BL || {};
  const L = BL.keepLayout;
  const mulberry32 = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const turnOf = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const FACTIONS = ["fiat", "bitcoin"], NAMES = ["FIAT", "BITCOIN"];
  // The computer captains, by faction and berth.
  const BOTS = [["The Printer", "The Treasurer", "The Chairman", "The Regulator"], ["The Miner", "The Node Runner", "The Stacker", "The Builder"]];
  const PHASE = { idle: 0, lobby: 1, countdown: 2, battle: 3, results: 4 };
  const T = { wait: 30, countdown: 10, battle: 480, results: 12, respawn: 12, halvings: [120, 240, 360], mine: 25, stormEvery: 2, leave: 20, arrive: 20, quiet: 2.5, lost: 40, spawnGrace: 1 };
  // The fewest seconds between one player's points of mending, as the page mends (scene-keep.js `REPAIR.each`).
  const MEND_EACH = 4.5;
  // The longest a ball flies (the guns' reach at their muzzle speed), for a hit that lands after its gunner stepped off.
  const FLIGHT = 8;
  const MAX_SIDE = 8, CREW = 3, FLEET_MIN = 4, TARGET = 21, STORM_HURT = 0.06, RANGE = 175, MOVE_SPEED = 45, TAKE_BACK = 12, EVENTS = 48;
  // The most ships a side is ever dealt: as many of each as a page builds (scene-keep.js `s.swRigs`), or one would sail unseen.
  const FLEET_MAX = Math.max(FLEET_MIN, Math.ceil(MAX_SIDE / CREW));
  // The match ship: her hull, her guns, how long one takes to load (as scene-keep.js `SAIL.large`), how fast she sails, gathers way and turns (scene-keep.js reads these for a player's too), how far fore and aft (`bow`) and either side (`half`) of her middle a ball strikes, the same for both
  // sides' ships, which are of a size (keep-layout.js `SHIPWARS.ships`), and the half breadth a computer keeps clear (`sail`).
  const CLASS = { hull: 14, guns: 8, cool: 4, speed: 13, accel: 3.6, turn: 0.6, bow: 29.5, half: 7, sail: 7 };
  // The shards: how many hover at once, how far off a hull (`r`) one is taken, how long a spot waits to refill, how
  // near the arena's edge and each other they come, each kind's weight and how long its effect lasts (0: at once); `one`, no more than one of it
  // afloat at a time; `most`, how many clouds or mines there are at once, the oldest gone first.
  const SHARD = { live: 28, r: 3, wait: [14, 22], edge: 0.9, apart: 60, tries: 40, reef: 14 };
  const KINDS = { health: { w: 5, for: 0, part: 0.25 }, shield: { w: 4, for: 10 }, fire: { w: 3, for: 15, harm: 1.5, burn: 3, tick: 1, bite: 0.5 }, sail: { w: 3, for: 10 }, reload: { w: 3, for: 12 }, ink: { w: 3, for: 10, r: 80, most: 4 }, ghost: { w: 2, for: 10 },
    hash: { w: 2, for: 20, rate: 2, one: true }, cold: { w: 3, for: 30 }, mines: { w: 3, for: 60, n: 3, gap: 14, harm: 2.5, r: 1.5, most: 24 }, thor: { w: 1.5, for: 0, one: true, reach: 130, bolts: 3, gap: 0.6, part: 0.1 } };
  const KIND_IDS = Object.keys(KINDS), FX = ["shield", "fire", "sail", "reload", "ghost", "smoke", "ram"];
  // The helm's five as a match has them, timed as at sea (scene-keep.js `SHIP_ACTS`; `for` s at work and `cool` s after): `sail` the sail
  // shard's; `mend` a `part` of her hull back; `smoke` neither forts nor computers fire on her; `ram` her bow within `touch` m of an enemy's
  // hull (`slack` more, for how far both have come since a page saw it) takes `part` of a hull off it; `thor` `bolts` on each enemy within `reach`.
  const ACTS = { sail: { for: 10.5, cool: 30 }, mend: { for: 0, cool: 180, part: 0.5 }, smoke: { for: 7, cool: 120 }, ram: { for: 5.25, cool: 30, touch: 3.6, slack: 12, part: 0.25 }, thor: { for: 0, cool: 300, reach: 130, bolts: 3, gap: 0.22, first: 0.35, part: 0.1 } };
  const ACT_IDS = Object.keys(ACTS), EARLY = 1;
  // What ranks of hull, guns and sails come to: `code` the three as one number, -1 for none fitted.
  const ranksOf = (code) => { const c = Math.max(0, code), U = BL.keepProgress.UPGRADES; return { hull: Math.floor(c / 100) * U.hull.add, reload: 1 - Math.floor(c / 10) % 10 * U.guns.cut, speed: 1 + c % 10 * U.sails.gain }; };
  // An island taken (`more`, how much quicker with a second ship; `ebb`, how much slower it goes back by itself), and its fort: how far it
  // reaches, its ball's `spread` m off at 100 m, and how high over the water it is fired from.
  const ISLE = { take: 8, more: 1.6, ebb: 0.5 }, FORT = { hp: 6, down: 45, each: 5, reach: 140, spread: 13, y: L.SW_TOWER.low + L.SW_TOWER.rise + 1.2, clear: 6.4 };
  // How much of her speed a current adds to a ship running with it, or takes from one heading against it.
  const FLOW = { on: 0.9, against: 0.5, most: 32 }, LANE = { x: 0, z: 0 };
  /** The speed of a ship at (x, z) heading `yaw` that sails `v` in still water. */
  const carried = (x, z, yaw, v) => {
    const k = L.currentAt(x, z, LANE);
    if (!k) return v;
    const c = (LANE.x * Math.sin(yaw) + LANE.z * Math.cos(yaw)) * Math.sign(v || 1), w = v * (1 + k * c * (c > 0 ? FLOW.on : FLOW.against));
    return Math.abs(w) > FLOW.most ? Math.sign(w) * Math.max(FLOW.most, Math.abs(v)) : w;
  };
  // How a computer sails and fights: the great longship's way on her (scene-keep.js `SAIL.large`, `full` times it with a
  // sail shard); how near it comes (`stand`, turning off nearer than `near`); its guns' `range`, how square on (`abeam`),
  // each loading in `cool` s and going off `ripple` apart, `spread` m off its mark at 100 m; how near another ship it gives her
  // room (`off`: hardest at the first, none past both) and how fast two locked together are parted (`part`),
  // backing for `hold` s; how far it goes for a shard (`shard`), how near an enemy it leaves an island's way to fight (`meet`), how often it thinks again where to go
  // (`think`), how near a current must run its way to be sailed for (`lane`), and `safe` m inside the arena's edge it keeps. Its balls fly as the raiders' do.
  const BOT = { speed: CLASS.speed, accel: CLASS.accel, turn: CLASS.turn, full: 1.7, stand: 84, meet: 130, think: 3, lane: 80, near: 50, range: 116, abeam: 0.55, cool: 8.5, ripple: 0.4, spread: 15, shard: 100, safe: 30, clear: 28, off: [28, 36], mine: 90, part: 4, hold: 1.5, ports: L.SHIPWARS.ships.map((D) => D.ports.map((a) => a * D.scale)), muzzle: 8.4, y: L.SHIPWARS.ships.map((D) => (D.kind === "cursed" ? L.CURSED : L.GALLEON).portY * D.scale), shot: 40, g: 12 };
  const CIRCLES = [-0.8, -0.4, 0, 0.4, 0.8];
  /** How long a held island takes to a block after `epoch` Halvings, s. */
  const mineFor = (epoch) => T.mine * 2 ** epoch;

  // Whether the arena is closed to every ship but the match's: from the countdown until the battle is over.
  const closed = (phase) => phase === PHASE.countdown || phase === PHASE.battle;
  /** Where a ship `reach` m long either way, lying at (x, z), is moved to out of the closed arena: straight out from its middle
   *  (`turn` rad round it), clear of the buoys at any heading. */
  const clearOf = (x, z, reach, out, turn = 0) => {
    const A = L.SHIPWARS.arena, a = Math.atan2(z - A.z, x - A.x) + turn, d = A.r + reach + 14;
    out.x = r1(A.x + Math.cos(a) * d); out.z = r1(A.z + Math.sin(a) * d); return out;
  };
  // The least share of a match a winning player must have been in for the win to go to their name.
  const WIN_PART = 0.5;
  // How long an event stays in what the pages get, s.
  const HEARD = 2;

  const create = ({ seed = 1, seq: from = 0 } = {}) => {
    const S = L.SHIPWARS, A = S.arena, REEF = S.reef, rand = mulberry32(seed), events = [], stamps = [];
    let seq = from, clock = 0, phase = PHASE.idle, t = 0, order = 0, stormNext = 0, epoch = 0, flip = false, both = 0, result = null, pending = null, shardId = 0;
    // The lobby: id → { id, name, f, ready, at }. The match: id → { id, name, f, s, away, ... }, the ships, the score.
    const lobby = new Map(), players = new Map(), ships = [], score = [0, 0], shards = [], bolts = [], balls = [], isles = [], clouds = [], mines = [];
    // Each side's hash boost, until when; and whether its next island is to be kept cold.
    const boost = [0, 0], owed = [false, false];
    // What the last match owes each player who was in it to the end: id → { n, f, winner, ranked, score, sinks, takes, part }.
    const dues = new Map();
    const clear = () => { shards.length = 0; bolts.length = 0; balls.length = 0; isles.length = 0; clouds.length = 0; mines.length = 0; boost[0] = boost[1] = 0; owed[0] = owed[1] = false; };
    const say = (e) => { e.unshift(++seq); events.push(e); stamps.push(clock); if (events.length > EVENTS) { events.shift(); stamps.shift(); } };
    const NEAR = [0, 0], afloat = (w) => !!w && w.sink < 0;
    const has = (w, kind) => w.fx[kind] > t;
    const safe = (w) => has(w, "shield") || has(w, "ghost");
    // Whether an enemy's ink lies over side `f` at (x, z).
    const inked = (f, x, z) => { for (const c of clouds) if (c.f !== f && Math.hypot(c.x - x, c.z - z) < KINDS.ink.r) return true; return false; };
    // Neither a fort nor a computer fires on a ship no ball would hurt, or one in smoke.
    const hidden = (w) => safe(w) || has(w, "smoke");
    // Whether a computer has her helm now.
    const auto = (w) => !w.captain || t - w.heard > T.quiet;
    // The ship a ball of a player's left from, named by their page (`from`): one of their faction whose helm is theirs,
    // whose gun they man, or on which they let go of a gun no longer ago than a ball flies (`FLIGHT`). An older page
    // names none: then the ship whose gun they man, else their own.
    const manned = (p, w) => { for (const id of w.guns.values()) if (id === p.id) return true; return false; };
    const firing = (p, from) => {
      if (Number.isInteger(from)) {
        const w = ships[from];
        if (!w || w.f !== p.f) return null;
        return w.captain === p.id || manned(p, w) || t - (p.let.get(w.s) ?? -Infinity) < FLIGHT ? w : null;
      }
      for (const w of ships) if (w.f === p.f && manned(p, w)) return w;
      return ships[p.s];
    };
    // Whoever lets go of a gun on ship `w` is remembered as having fired from her a moment longer.
    const letGo = (id, w) => { const p = players.get(id); if (p) p.let.set(w.s, t); };

    // ---------- the lobby ----------
    const count = (list) => { const n = [0, 0]; for (const p of list.values()) n[p.f]++; return n; };
    const sideFor = (f, n) => f === 0 || f === 1 ? f : n[0] < n[1] ? 0 : n[1] < n[0] ? 1 : rand() < 0.5 ? 0 : 1;
    const lobbyStep = (dt) => {
      if (!lobby.size) { phase = PHASE.idle; t = 0; return; }
      if (phase === PHASE.idle) { phase = PHASE.lobby; t = 0; }
      t += dt;
      let all = true;
      for (const p of lobby.values()) if (!p.ready) all = false;
      if (!all && t < T.wait) return;
      phase = PHASE.countdown; t = 0;
      say(["count"]);
    };

    // ---------- the fleet ----------
    const harbour = (f, slot, n) => {
      const H = S.harbours[f], off = (slot - (n - 1) / 2) * S.berth;
      return { x: H.x + Math.cos(H.yaw) * off, z: H.z - Math.sin(H.yaw) * off, yaw: H.yaw };
    };
    const place = (w, at) => {
      w.x = at.x; w.z = at.z; w.yaw = at.yaw; w.v = 0; w.w = 0; w.hp = w.max; w.sink = -1; w.spawned = t; w.movedAt = -1; w.burn = 0; w.held = 0; w.tokens = CLASS.guns; w.rip = -1;
      for (const k of FX) w.fx[k] = 0;
    };
    // Where a sunk ship comes back: as far out as the harbours, round from her own side's middle wherever
    // the enemy lies furthest, clear of the other ships and the reef, her bow to the middle.
    const spawnSpot = (w) => {
      const H = S.harbours[w.f], base = Math.atan2(H.z - A.z, H.x - A.x), r = S.home;
      let best = null, bs = -Infinity;
      for (let i = 0; i < 13; i++) {
        const off = Math.ceil(i / 2) * 0.18 * (i & 1 ? 1 : -1), a = base + off, x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r;
        let s = -Math.abs(off) * 12;
        for (const o of ships) if (o !== w && afloat(o)) { const d = Math.hypot(o.x - x, o.z - z); s -= o.f === w.f ? Math.max(0, 55 - d) * 3 : Math.max(0, 220 - d) + Math.max(0, 55 - d) * 3; }
        for (const q of REEF) s -= Math.max(0, q.r + 40 - Math.hypot(q.x - x, q.z - z)) * 20;
        for (const o of isles) if (o.f === 1 - w.f) s -= Math.max(0, FORT.reach - Math.hypot(o.q.x - x, o.q.z - z)) * 0.5;
        if (s > bs) { bs = s; best = { x, z, yaw: Math.atan2(A.x - x, A.z - z) }; }
      }
      return best;
    };
    // Her hull and reload as ranks `code` make them, whatever damage she has kept.
    const refit = (w, code) => { const F = ranksOf(code), max = CLASS.hull + F.hull; if (afloat(w)) w.hp = Math.max(0.5, w.hp + max - w.max); w.max = max; w.reload = F.reload; w.fit = code; };
    const enlist = (p, w) => {
      players.set(p.id, { id: p.id, name: p.name, f: w.f, s: w.s, away: -1, heard: t, at: t, part: 0, aboard: false, mended: -Infinity, let: new Map(), ready: {}, sinks: 0, hits: 0, mends: 0, takes: 0 });
      w.crew.push(p.id);
      if (!w.captain) { w.captain = p.id; w.heard = -Infinity; refit(w, -1); say(["captain", w.s, p.id]); }
    };
    const deal = () => {
      players.clear(); ships.length = 0; score[0] = score[1] = 0; clear();
      const n = count(lobby), each = Math.max(FLEET_MIN, Math.ceil(Math.max(n[0], n[1]) / CREW));
      for (let f = 0; f < 2; f++) for (let slot = 0; slot < each; slot++) {
        ships.push({ s: ships.length, f, slot, of: each, max: CLASS.hull, reload: 1, fit: -1, captain: 0, crew: [], fx: {}, guns: new Map(), x: 0, z: 0, yaw: 0, v: 0, w: 0, hp: 0, sink: -1, back: T.respawn, spawned: 0, movedAt: -1, heard: -Infinity, burn: 0, burnNext: 0, burnBy: -1, tokens: 0,
          rip: -1, ripSide: 0, ripT: 0, ripAt: -1, to: -1, think: 0, load: new Float64Array(CLASS.guns) });
      }
      for (let f = 0; f < 2; f++) [...lobby.values()].filter((p) => p.f === f).sort((a, b) => a.at - b.at).forEach((p, i) => enlist(p, ships[f * each + i % each]));
      // Whose it is (`f`, -1 nobody's), how far up whose colour is (`v`: -1 FIAT's to 1 BITCOIN's), how much of the next
      // block it has mined (0 to 1), and its fort's strength, or the s until it stands again.
      for (const q of REEF) if (q.ring) isles.push({ i: isles.length, q, f: -1, v: 0, mine: 0, hp: FORT.hp, down: 0, load: 0, by: -1, stuck: false, cold: 0 });
      lobby.clear();
    };
    const begin = () => {
      t = 0; both = 0; epoch = 0;
      deal();
      phase = PHASE.battle; stormNext = T.stormEvery;
      for (const w of ships) place(w, harbour(w.f, w.slot, w.of));
      for (let i = 0; i < SHARD.live; i++) shards.push({ id: 0, kind: "", x: 0, z: 0, on: false, wait: 2 + i });
      say(["start"]);
    };

    // ---------- the battle ----------
    const finish = (winner) => {
      phase = PHASE.results;
      const ranked = both >= t / 2, won = [];
      for (const p of players.values()) p.part = 1 - p.at / t;
      t = 0;
      if (winner >= 0) for (const p of players.values()) if (p.f === winner && p.part >= WIN_PART) won.push({ id: p.id, name: p.name });
      result = { winner, ranked, captains: won.map((c) => c.name), score: [score[0], score[1]] };
      pending = ranked ? { winner: winner < 0 ? null : FACTIONS[winner], loser: winner < 0 ? null : FACTIONS[1 - winner], captains: won } : null;
      say(["end", winner]);
      dues.clear();
      for (const p of players.values()) dues.set(p.id, { n: seq, f: p.f, winner, ranked, score: result.score, sinks: p.sinks, takes: p.takes, part: r2(p.part) });
    };
    const sinkShip = (w, byShip, byId) => {
      w.hp = 0; w.sink = 0; w.back = T.respawn; w.v = w.w = 0; w.burn = 0; w.rip = -1; w.guns.clear();
      for (const k of FX) w.fx[k] = 0;
      const p = players.get(byId);
      if (p) p.sinks++;
      say(["sink", w.s, byShip, byId || 0]);
      point(1 - w.f);
    };
    const point = (f) => { if (++score[f] >= TARGET) finish(f); };
    const hurt = (w, n, byShip, byId) => {
      if (!afloat(w) || !(n > 0)) return false;
      w.hp = Math.max(0, w.hp - n);
      if (w.hp <= 0.01) sinkShip(w, byShip, byId);
      return true;
    };
    // ---------- the islands ----------
    const fortHurt = (o, n) => { if (o.down > 0) return false; o.hp -= n; if (o.hp > 0.01) return true; o.hp = 0; o.down = FORT.down; say(["fort", o.i, 0]); return true; };
    const chill = (o) => { o.cold = t + KINDS.cold.for; say(["cold", o.i, o.f]); };
    const isleStep = (o, dt) => {
      const n = NEAR; n[0] = n[1] = 0;
      for (const w of ships) if (afloat(w) && Math.hypot(w.x - o.q.x, w.z - o.q.z) < o.q.ring) n[w.f]++;
      o.stuck = n[0] > 0 && n[1] > 0; o.by = o.stuck || !n[0] && !n[1] ? -1 : n[0] ? 0 : 1;
      // Kept cold, nobody brings it down.
      if (o.by >= 0 && !(o.cold > t && o.by !== o.f)) {
        const s = o.by ? 1 : -1, was = o.v;
        o.v = clamp(o.v + s * dt / ISLE.take * (n[o.by] > 1 ? ISLE.more : 1), -1, 1);
        // An enemy's comes down to nobody's before it goes up again.
        if (o.f === 1 - o.by && was * s < 0 && o.v * s >= 0) { say(["lost", o.i, o.f, o.by]); o.f = -1; o.mine = 0; }
        if (o.f !== o.by && o.v === s) { o.f = o.by; o.mine = 0; o.load = t + 2; for (const w of ships) if (w.f === o.f && afloat(w) && Math.hypot(w.x - o.q.x, w.z - o.q.z) < o.q.ring) for (const id of w.crew) { const p = players.get(id); if (p) p.takes++; } say(["isle", o.i, o.f]); if (owed[o.f]) { owed[o.f] = false; chill(o); } }
      } else if (!o.stuck) { const home = o.f < 0 ? 0 : o.f ? 1 : -1, k = dt / ISLE.take * ISLE.ebb; o.v += clamp(home - o.v, -k, k); }
      if (o.down > 0 && (o.down -= dt) <= 0) { o.down = 0; o.hp = FORT.hp; say(["fort", o.i, 1]); }
      if (o.f < 0) return;
      if ((o.mine += dt / mineFor(epoch) * (boost[o.f] > t ? KINDS.hash.rate : 1)) >= 1) { o.mine -= 1; say(["block", o.i, o.f]); point(o.f); if (phase !== PHASE.battle) return; }
      if (o.down > 0 || o.load > t) return;
      let mark = null, bd = FORT.reach;
      for (const w of ships) if (w.f !== o.f && afloat(w) && !hidden(w)) { const d = Math.hypot(w.x - o.q.x, w.z - o.q.z); if (d < bd) { bd = d; mark = w; } }
      if (!mark || inked(o.f, o.q.x, o.q.z)) { o.load = t + 0.5; return; }
      o.load = t + FORT.each;
      const an = Math.atan2(mark.x - o.q.x, mark.z - o.q.z);
      shoot(o.q.x + Math.sin(an) * FORT.clear, FORT.y, o.q.z + Math.cos(an) * FORT.clear, mark, FORT.spread, o.f, -2 - o.i, -1, 0, o.q);
    };
    // A ball of `from`'s landed on `w`.
    const strike = (from, w, n, id) => {
      const fire = has(from, "fire");
      if (fire) { w.burn = t + KINDS.fire.burn; w.burnNext = t + KINDS.fire.tick; w.burnBy = from.s; }
      return hurt(w, n * (fire ? KINDS.fire.harm : 1), from.s, id);
    };
    // A free place for a shard: inside the arena, clear of the others, of every ship and of the reef.
    const shardSpot = (out) => {
      const reach = A.r * SHARD.edge;
      for (let i = 0; i < SHARD.tries; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * reach, x = A.x + Math.cos(a) * d, z = A.z + Math.sin(a) * d;
        let ok = true;
        for (const q of REEF) if (Math.hypot(q.x - x, q.z - z) < q.r + SHARD.reef) { ok = false; break; }
        if (ok) for (const o of shards) if (o.on && Math.hypot(o.x - x, o.z - z) < SHARD.apart) { ok = false; break; }
        if (ok) for (const w of ships) if (afloat(w) && Math.hypot(w.x - x, w.z - z) < SHARD.apart) { ok = false; break; }
        if (ok) { out.x = r1(x); out.z = r1(z); return true; }
      }
      return false;
    };
    const shardKind = () => {
      let total = 0;
      const out = (k) => !!KINDS[k].one && shards.some((o) => o.on && o.kind === k);
      for (const k of KIND_IDS) if (!out(k)) total += KINDS[k].w;
      let pick = rand() * total;
      for (const k of KIND_IDS) { if (out(k)) continue; pick -= KINDS[k].w; if (pick <= 0) return k; }
      return "health";
    };
    const take = (w, kind) => {
      const K = KINDS[kind];
      say(["take", w.s, kind]);
      if (kind === "health") { w.hp = Math.min(w.max, w.hp + w.max * K.part); return; }
      if (kind === "thor") {
        let best = null, bd = K.reach;
        for (const o of ships) if (o.f !== w.f && afloat(o)) { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; best = o; } }
        say(["thor", w.s, best ? best.s : -1]);
        if (best) for (let i = 0; i < K.bolts; i++) bolts.push({ at: t + i * K.gap, s: best.s, by: w.s });
        return;
      }
      if (kind === "hash") { boost[w.f] = t + K.for; say(["hash", w.f]); return; }
      if (kind === "cold") {
        let best = null, bd = Infinity;
        for (const o of isles) if (o.f === w.f) { const d = Math.hypot(o.q.x - w.x, o.q.z - w.z) + (o.cold > t ? 1e5 : 0); if (d < bd) { bd = d; best = o; } }
        if (best) chill(best); else { owed[w.f] = true; say(["cold", -1, w.f]); }
        return;
      }
      if (kind === "ink") { if (clouds.length >= K.most) clouds.shift(); clouds.push({ id: ++shardId, f: w.f, x: r1(w.x), z: r1(w.z), until: t + K.for }); return; }
      if (kind === "mines") {
        for (let i = 0; i < K.n; i++) {
          const d = CLASS.bow + 10 + i * K.gap, x = w.x - Math.sin(w.yaw) * d, z = w.z - Math.cos(w.yaw) * d;
          if (REEF.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 4)) continue;
          if (mines.length >= K.most) mines.shift();
          mines.push({ id: ++shardId, f: w.f, by: w.s, x: r1(x), z: r1(z), until: t + K.for });
        }
        return;
      }
      w.fx[kind] = t + K.for;
      if (kind === "reload") w.tokens = CLASS.guns * 2;
    };
    // Whether (x, z) is within `pad` m of her hull.
    const touches = (w, x, z, pad) => { const dx = x - w.x, dz = z - w.z, sn = Math.sin(w.yaw), cs = Math.cos(w.yaw); return Math.abs(dx * sn + dz * cs) <= CLASS.bow + pad && Math.abs(dx * cs - dz * sn) <= CLASS.half + pad; };
    const shardStep = (dt) => {
      for (let i = 0; i < shards.length; i++) {
        const o = shards[i];
        if (!o.on) {
          if ((o.wait -= dt) > 0) continue;
          if (!shardSpot(o)) { o.wait = 1; continue; }
          o.on = true; o.id = ++shardId; o.kind = shardKind();
          continue;
        }
        for (const w of ships) {
          if (!afloat(w) || !touches(w, o.x, o.z, SHARD.r)) continue;
          o.on = false; o.wait = SHARD.wait[0] + rand() * (SHARD.wait[1] - SHARD.wait[0]);
          take(w, o.kind);
          break;
        }
      }
    };

    // The ink clears, and each mine goes off under the first enemy to touch it, or sinks when its time is up.
    const seaStep = () => {
      while (clouds.length && clouds[0].until <= t) clouds.shift();
      for (let i = mines.length - 1; i >= 0; i--) {
        const m = mines[i];
        if (m.until <= t) { mines.splice(i, 1); continue; }
        const w = ships.find((o) => o.f !== m.f && afloat(o) && touches(o, m.x, m.z, KINDS.mines.r));
        if (!w) continue;
        mines.splice(i, 1);
        say(["boom", m.x, m.z, w.s]);
        if (!safe(w)) hurt(w, KINDS.mines.harm, m.by, ships[m.by].captain);
        if (phase !== PHASE.battle) return;
      }
    };

    // ---------- the computer captains ----------
    // How far her hull at (x, z) turned `yaw` stands into the reef and the other ships.
    const foul = (w, x, z, yaw) => {
      const sn = Math.sin(yaw), cs = Math.cos(yaw), r = CLASS.sail;
      let out = 0;
      for (const c of CIRCLES) {
        const px = x + sn * c * CLASS.bow, pz = z + cs * c * CLASS.bow;
        for (const q of REEF) { const dx = q.x - px, dz = q.z - pz, d = q.r + r + 1.5; if (dx < d && dx > -d && dz < d && dz > -d) out += Math.max(0, d - Math.hypot(dx, dz)); }
        for (const o of ships) {
          if (o === w || !afloat(o) || Math.abs(o.x - x) > 66 || Math.abs(o.z - z) > 66) continue;
          const osn = Math.sin(o.yaw), ocs = Math.cos(o.yaw);
          for (const b of CIRCLES) out += Math.max(0, 2 * r + 1 - Math.hypot(px - o.x - osn * b * CLASS.bow, pz - o.z - ocs * b * CLASS.bow));
        }
      }
      return out;
    };
    // Whether a ball from (x0, z0) to (x1, z1) meets an island on its way, but for `but`.
    const blocked = (x0, z0, x1, z1, but = null) => {
      const dx = x1 - x0, dz = z1 - z0, len = dx * dx + dz * dz || 1;
      for (const q of REEF) { if (q === but) continue; const k = clamp(((q.x - x0) * dx + (q.z - z0) * dz) / len, 0, 1); if (Math.hypot(x0 + dx * k - q.x, z0 + dz * k - q.z) < q.r * 0.8) return true; }
      return false;
    };
    // A ball fired from (x, y over the water, z) at `o` (a ship, or an island for its fort), `spread` m off its mark at 100 m, by side `f`: `by` the ship it
    // left, or -2 less the island's number; `isle` the island it is meant for, or -1. False out of reach.
    const shoot = (x, y, z, o, spread, f, by, isle, hot, but) => {
      const time = Math.hypot(o.x - x, o.z - z) / (BOT.shot * 0.94), an = rand() * Math.PI * 2, m = Math.sqrt(rand()) * spread * Math.hypot(o.x - x, o.z - z) / 100, v = o.v || 0;
      const tx = o.x + Math.sin(o.yaw || 0) * v * time + Math.cos(an) * m, tz = o.z + Math.cos(o.yaw || 0) * v * time + Math.sin(an) * m, flat = Math.max(6, Math.hypot(tx - x, tz - z)), v2 = BOT.shot * BOT.shot, rise = (isle >= 0 ? L.SW_TOWER.low + L.SW_TOWER.rise * 0.6 : 1) - y, root2 = v2 * v2 - BOT.g * (BOT.g * flat * flat + 2 * rise * v2);
      if (root2 < 0) return false;
      const up = Math.atan2(v2 - Math.sqrt(root2), BOT.g * flat), ce = Math.cos(up) * BOT.shot / flat;
      say(["shot", by, r2(x), r2(L.SEA + y), r2(z), r2((tx - x) * ce), r2(Math.sin(up) * BOT.shot), r2((tz - z) * ce), hot]);
      if (!blocked(x, z, tx, tz, but)) balls.push({ at: t + flat / (Math.cos(up) * BOT.shot), x: tx, z: tz, f, by, isle });
      return true;
    };
    const fire = (w, i, side, o, isle) => {
      const sn = Math.sin(w.yaw), cs = Math.cos(w.yaw), a = BOT.ports[w.f][i];
      w.load[i + (side > 0 ? 0 : 4)] = t + BOT.cool * (has(w, "reload") ? 0.5 : 1);
      if (!has(w, "ghost")) shoot(w.x + sn * a + cs * side * BOT.muzzle, BOT.y[w.f], w.z + cs * a - sn * side * BOT.muzzle, o, BOT.spread, w.f, w.s, isle, has(w, "fire") ? 1 : 0, isle >= 0 ? o : null);
    };
    const land = (b) => {
      const from = b.by >= 0 ? ships[b.by] : null;
      if (b.isle >= 0) { const o = isles[b.isle]; if (o.f === 1 - b.f && Math.hypot(b.x - o.q.x, b.z - o.q.z) < L.SW_TOWER.r + 3) fortHurt(o, 1); return; }
      for (const o of ships) {
        if (o.f === b.f || !afloat(o)) continue;
        const dx = b.x - o.x, dz = b.z - o.z, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw);
        if (Math.abs(dx * sn + dz * cs) > CLASS.bow || Math.abs(dx * cs - dz * sn) > CLASS.half) continue;
        if (!safe(o)) { if (from) strike(from, o, 1, 0); else hurt(o, 1, b.by, 0); }
        return;
      }
    };
    // Where a computer's ship is best sent: the island worth most to her side for how far off it is, those another of hers makes for
    // left to them, or -1 with none.
    const choose = (w) => {
      const keeper = w.slot === w.of - 1, H = S.harbours[w.f];
      let best = -1, bs = -Infinity;
      for (let i = 0; i < isles.length; i++) {
        // BITCOIN's looks them over as they lie half way round, so that of two alike each side takes the one its own current runs to.
        const o = isles[w.f && i ? (i - 1 ^ 1) + 1 : i];
        const mine = o.f === w.f, under = o.stuck || o.by === 1 - w.f;
        let s = (mine ? under ? 1.5 : 0.1 : o.f < 0 ? 1.25 : 1.15) - Math.hypot(o.q.x - w.x, o.q.z - w.z) / 840 + (w.to === o.i ? 0.15 : 0);
        if (keeper) s -= Math.hypot(o.q.x - H.x, o.q.z - H.z) / 1000;
        for (const q of ships) if (q !== w && q.f === w.f && afloat(q) && (auto(q) ? q.to === o.i : Math.hypot(q.x - o.q.x, q.z - o.q.z) < o.q.ring)) s -= 0.45;
        if (s > bs) { bs = s; best = o.i; }
      }
      return best;
    };
    const sail = (w, dt) => {
      let mark = null, bd = Infinity;
      for (const o of ships) if (o.f !== w.f && afloat(o)) { const d = Math.hypot(o.x - w.x, o.z - w.z) + o.hp * 2 + (hidden(o) ? 40 : 0); if (d < bd) { bd = d; mark = o; } }
      if ((w.think -= dt) <= 0) { w.think = BOT.think; w.to = choose(w); }
      const cx = w.x - A.x, cz = w.z - A.z, out = Math.hypot(cx, cz), held = A.r - BOT.safe, dx = mark ? mark.x - w.x : 0, dz = mark ? mark.z - w.z : 0, d = Math.hypot(dx, dz), I = w.to >= 0 ? isles[w.to] : null;
      const ix = I ? I.q.x - w.x : 0, iz = I ? I.q.z - w.z : 0, id = Math.hypot(ix, iz), inRing = !!I && id < I.q.ring - 6, work = inRing && (I.f !== w.f || I.stuck);
      let want = w.yaw, speed = BOT.speed * 0.5, rel = 0;
      if (mark) rel = turnOf(Math.atan2(dx, dz) - w.yaw);
      // Under way to her island she leaves it only for an enemy near by; taking it she rounds it inside its ring, and one with
      // nothing to take goes after whoever is nearest.
      if (I && (work || (I.f !== w.f || I.stuck) && !(mark && d < BOT.meet))) {
        const b = Math.atan2(ix, iz), hand = ix * Math.cos(w.yaw) - iz * Math.sin(w.yaw) > 0 ? 1 : -1, lie = I.q.ring - 16;
        want = inRing ? b - hand * (Math.PI / 2 + clamp((lie - id) / 14, -0.9, 0.9)) : b; speed = inRing ? BOT.speed * 0.5 : BOT.speed;
      } else if (mark) {
        const bearing = Math.atan2(dx, dz);
        want = d > BOT.stand ? bearing : bearing - (rel > 0 ? 1 : -1) * (d < BOT.near ? 2 : Math.PI / 2);
        speed = d > BOT.stand ? BOT.speed : BOT.speed * 0.6;
      }
      let near = w.hp < w.max * 0.5 ? BOT.shard * 1.8 : BOT.shard, prize = null;
      if (!work) for (const o of shards) if (o.on && Math.hypot(o.x - A.x, o.z - A.z) < held) { const q = Math.hypot(o.x - w.x, o.z - w.z); if (q < near) { near = q; prize = o; } }
      if (prize) { want = Math.atan2(prize.x - w.x, prize.z - w.z); speed = BOT.speed; }
      // A current running her way is sailed for.
      else if (!inRing && speed === BOT.speed) for (const c of S.currents) {
        let ld = BOT.lane, li = 0;
        for (let i = 1; i < c.pts.length; i++) { const q = Math.hypot(c.pts[i][0] - w.x, c.pts[i][1] - w.z); if (q < ld) { ld = q; li = i; } }
        if (!li) continue;
        const p = c.pts[li - 1], q = c.pts[Math.min(li + 1, c.pts.length - 1)], along = Math.atan2(q[0] - p[0], q[1] - p[1]);
        if (Math.cos(along - want) > 0.6) { want = Math.atan2(c.pts[li][0] - w.x + Math.sin(along) * 45, c.pts[li][1] - w.z + Math.cos(along) * 45); break; }
      }
      if (out > held) { want = Math.atan2(-cx, -cz); speed = BOT.speed; }
      // Off the edge, the reef and the other ships, harder the nearer.
      // One ahead is passed on the same hand by both, so two never meet bow to bow.
      const sn0 = Math.sin(w.yaw), cs0 = Math.cos(w.yaw);
      let px = Math.sin(want), pz = Math.cos(want);
      if (out > held - 14 && out > 1) { const k = (out - held + 14) / 14 * 1.4; px -= cx / out * k; pz -= cz / out * k; }
      for (const q of REEF) { const ox = w.x - q.x, oz = w.z - q.z, dd = Math.hypot(ox, oz) || 1, k = 1 - (dd - q.r - CLASS.sail) / (BOT.clear + CLASS.bow * 0.6); if (k > 0 && !(q.ring && I && q === I.q && dd > q.r + 22)) { const s = ox * pz - oz * px > 0 ? 1 : -1; px += ox / dd * k * 1.5 + oz / dd * -s * k; pz += oz / dd * k * 1.5 + ox / dd * s * k; } }
      // Round an enemy's mine, seen `mine` m off.
      for (const m of mines) { if (m.f === w.f) continue; const ox = w.x - m.x, oz = w.z - m.z, dd = Math.hypot(ox, oz) || 1; if (dd > BOT.mine || ox * sn0 + oz * cs0 > 0) continue; const s = ox * pz - oz * px > 0 ? 1 : -1, k = 1.6 * (1 - dd / BOT.mine); px += oz / dd * -s * k; pz += ox / dd * s * k; }
      for (const o of ships) { if (o === w || !afloat(o)) continue; const ox = w.x - o.x, oz = w.z - o.z, dd = Math.hypot(ox, oz) || 1, k = 1 - (dd - BOT.off[0]) / BOT.off[1]; if (k <= 0) continue; px += ox / dd * k * 1.8; pz += oz / dd * k * 1.8; if (ox * sn0 + oz * cs0 < -0.6 * dd) { px += cs0 * k; pz -= sn0 * k; } }
      want = Math.atan2(px, pz);
      const gap = turnOf(want - w.yaw), full = has(w, "sail") ? BOT.full : 1, goal = w.held > t ? -BOT.speed * 0.4 : speed * full * Math.max(0.25, Math.cos(gap));
      w.v += clamp(goal - w.v, -BOT.accel * dt, BOT.accel * full * dt);
      const yaw = w.yaw + clamp(gap * 1.5, -BOT.turn, BOT.turn) * (0.4 + 0.6 * Math.min(1, Math.abs(w.v) / BOT.speed)) * dt, go = carried(w.x, w.z, yaw, w.v), x = w.x + Math.sin(yaw) * go * dt, z = w.z + Math.cos(yaw) * go * dt, was = foul(w, w.x, w.z, w.yaw) + 1e-6;
      if (foul(w, x, z, yaw) <= was) { w.x = x; w.z = z; w.yaw = yaw; }
      else {
        // Held: turned where she lies if she can, shouldered straight apart from the nearest ship, and backed off for a while.
        if (foul(w, w.x, w.z, yaw) <= was) w.yaw = yaw;
        if (w.held <= t) w.held = t + BOT.hold;
        w.v = Math.max(-2, w.v - 6 * dt);
        let o = null, od = 2 * (CLASS.bow + CLASS.sail);
        for (const q of ships) if (q !== w && afloat(q)) { const dd = Math.hypot(w.x - q.x, w.z - q.z); if (dd < od && dd > 0) { od = dd; o = q; } }
        if (o) { const k = BOT.part * dt / od, sx = w.x + (w.x - o.x) * k, sz = w.z + (w.z - o.z) * k; if (foul(w, sx, sz, w.yaw) <= was) { w.x = sx; w.z = sz; } }
      }
      const dark = inked(w.f, w.x, w.z);
      if (dark) w.rip = -1;
      // A broadside on whatever lies square off a side, a gun after another; none on a ship no ball would hurt.
      if (w.rip < 0 && !dark && mark && !hidden(mark) && !has(w, "ghost") && d < BOT.range && Math.abs(Math.abs(rel) - Math.PI / 2) < BOT.abeam) { w.rip = 0; w.ripSide = rel > 0 ? 1 : -1; w.ripT = 0; w.ripAt = mark.s; }
      // Else one on the fort of an enemy's island she makes for.
      else if (w.rip < 0 && !dark && I && I.f === 1 - w.f && !I.down && !has(w, "ghost") && id < BOT.range) { const r = turnOf(Math.atan2(ix, iz) - w.yaw); if (Math.abs(Math.abs(r) - Math.PI / 2) < BOT.abeam) { w.rip = 0; w.ripSide = r > 0 ? 1 : -1; w.ripT = 0; w.ripAt = -2 - I.i; } }
      if (w.rip >= 0 && (w.ripT -= dt) <= 0) {
        while (w.rip < 4 && w.load[w.rip + (w.ripSide > 0 ? 0 : 4)] > t) w.rip++;
        const F = w.ripAt < 0 ? isles[-2 - w.ripAt] : null, o = F ? F.q : ships[w.ripAt];
        if (w.rip >= 4 || (F ? F.down > 0 || F.f !== 1 - w.f : !afloat(o) || has(o, "smoke"))) w.rip = -1; else { fire(w, w.rip++, w.ripSide, o, F ? F.i : -1); w.ripT = BOT.ripple; }
      }
    };

    // A player gone too long, or leaving, is out of the match: a captain's ship goes to the next of her crew, or a computer.
    const drop = (p) => {
      players.delete(p.id);
      const w = ships[p.s];
      w.crew = w.crew.filter((id) => id !== p.id);
      for (const o of ships) for (const [g, id] of o.guns) if (id === p.id) o.guns.delete(g);
      if (w.captain !== p.id) return;
      w.captain = w.crew[0] || 0; w.heard = -Infinity; refit(w, -1);
      if (w.captain) say(["captain", w.s, w.captain]);
    };
    const battleStep = (dt) => {
      t += dt;
      for (const p of [...players.values()]) {
        if (p.away >= 0 && (p.away += dt) >= T.leave) { drop(p); continue; }
        if (t - p.heard > (p.aboard ? T.lost : T.arrive)) drop(p);
      }
      if (!players.size) { finish(-1); return; }
      const n = count(players);
      if (n[0] && n[1]) both += dt;
      if (epoch < T.halvings.length && t >= T.halvings[epoch]) say(["halving", ++epoch]);
      for (const o of isles) { isleStep(o, dt); if (phase !== PHASE.battle) return; }
      const hurts = t >= stormNext;
      if (hurts) stormNext += T.stormEvery;
      // Each side's ships first by turns, so neither has the better of a close thing.
      flip = !flip;
      for (let i = 0; i < ships.length; i++) {
        const w = ships[flip ? ships.length - 1 - i : i];
        if (w.sink >= 0) { w.sink += dt; if (w.sink >= w.back) { place(w, spawnSpot(w)); say(["spawn", w.s]); } continue; }
        const quick = has(w, "reload") ? 2 : 1;
        if (!inked(w.f, w.x, w.z)) w.tokens = Math.min(CLASS.guns * quick, w.tokens + dt * CLASS.guns / (CLASS.cool * w.reload) * quick);
        if (w.burn > t && t >= w.burnNext) { w.burnNext += KINDS.fire.tick; hurt(w, KINDS.fire.bite, w.burnBy, 0); if (phase !== PHASE.battle) return; }
        if (hurts && afloat(w) && t - w.spawned > T.spawnGrace && Math.hypot(w.x - A.x, w.z - A.z) > A.r) { hurt(w, w.max * STORM_HURT, -1, 0); if (phase !== PHASE.battle) return; }
        if (afloat(w) && auto(w)) sail(w, dt);
      }
      for (let i = balls.length - 1; i >= 0; i--) if (balls[i].at <= t) { const b = balls[i]; balls.splice(i, 1); land(b); if (phase !== PHASE.battle) return; }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        if (b.at > t) continue;
        bolts.splice(i, 1);
        const o = ships[b.s];
        if (!afloat(o) || safe(o)) continue;
        say(["bolt", o.s]);
        hurt(o, o.max * KINDS.thor.part, b.by, ships[b.by].captain);
        if (phase !== PHASE.battle) return;
      }
      shardStep(dt);
      seaStep();
      if (phase !== PHASE.battle) return;
      if (t >= T.battle) finish(score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1);
    };

    // How long her captain waits for each of the helm's five, s, for a page come back to the match.
    const waits = (w) => { const p = w.captain ? players.get(w.captain) : null; return p ? ACT_IDS.map((k) => Math.ceil(Math.max(0, (p.ready[k] || 0) - t))) : []; };
    const captained = (id, s) => { const w = phase === PHASE.battle ? ships[s] : null; return w && w.captain === id && afloat(w) ? w : null; };
    const row = (w) => [w.s, w.f, "large", w.captain, r1(w.x), r1(w.z), r2(w.yaw), r1(w.v), r1(w.hp), w.max, w.sink < 0 ? -1 : r1(w.sink), FX.map((k) => w.fx[k] > t ? r1(w.fx[k] - t) : 0), w.crew,
      [...w.guns].map(([g, id]) => [g, id]), w.burn > t ? 1 : 0, auto(w) ? 1 : 0, w.slot, w.fit, waits(w)];
    return {
      events,
      get phase() { return phase; },
      get seq() { return seq; },
      /** The match runs `dt` s on. */
      step(dt) {
        clock += dt;
        if (phase === PHASE.idle || phase === PHASE.lobby) lobbyStep(dt);
        else if (phase === PHASE.countdown) {
          if (!lobby.size) { phase = PHASE.idle; t = 0; say(["off"]); }
          else if ((t += dt) >= T.countdown) begin();
        }
        else if (phase === PHASE.battle) battleStep(dt);
        else if ((t += dt) >= T.results) { phase = lobby.size ? PHASE.lobby : PHASE.idle; t = 0; players.clear(); ships.length = 0; clear(); result = null; }
      },
      /** A player joins faction `f` (-1: the one with fewer players): the next match, or the one under way. False when
       *  they are in it already or it is full. */
      join(id, f, name = "") {
        if (phase === PHASE.battle) {
          if (players.has(id)) return false;
          const n = count(players), side = sideFor(f, n);
          if (n[side] >= MAX_SIDE) return false;
          let to = null;
          for (const w of ships) if (w.f === side && (!to || w.crew.length < to.crew.length)) to = w;
          if (to.crew.length >= CREW) return false;
          enlist({ id, name }, to);
          return true;
        }
        const was = lobby.get(id), n = count(lobby);
        if (was) n[was.f]--;
        const side = sideFor(f, n);
        if (was && was.f === side || n[side] >= MAX_SIDE) return false;
        lobby.set(id, { id, name, f: side, ready: false, at: was ? was.at : ++order });
        if (phase === PHASE.idle) { phase = PHASE.lobby; t = 0; }
        return true;
      },
      /** A player gives up their place, in the next match or the one under way. */
      leave(id) { if (lobby.delete(id)) return true; const p = phase === PHASE.battle ? players.get(id) : null; if (p) drop(p); return !!p; },
      /** A player who has joined says to start now, or not. */
      ready(id, on) {
        const p = phase === PHASE.lobby ? lobby.get(id) : null;
        if (!p || p.ready === !!on) return false;
        p.ready = !!on;
        return true;
      },
      /** Heard from: their page has put them aboard, and runs. */
      here(id) { const p = players.get(id); if (p) { p.aboard = true; p.heard = t; } },
      /** A captain's word on where their ship is. One a computer has sailed meanwhile is theirs again once they say she
       *  is where it has her. */
      move(id, s, x, z, yaw, v, now = t) {
        const w = phase === PHASE.battle ? ships[s] : null;
        if (!w || w.captain !== id || !afloat(w)) return false;
        const off = Math.hypot(x - w.x, z - w.z);
        if (auto(w)) { if (off > TAKE_BACK) return false; w.movedAt = -1; w.rip = -1; }
        // Just put at her place, she is there until her captain's page has her there too.
        if (t - w.spawned < T.spawnGrace && off > 20) return false;
        if (w.movedAt >= 0) { const dt = Math.max(0.05, now - w.movedAt); if (off > MOVE_SPEED * dt + 6) return false; }
        w.x = x; w.z = z; w.yaw = yaw; w.v = v; w.movedAt = now; w.heard = t;
        const p = players.get(id);
        p.aboard = true; p.heard = t;
        return true;
      },
      /** A captain's ranks of hull, guns and sails onto their ship, once while they have her. */
      fit(id, s, hull, guns, sails) {
        const w = phase === PHASE.battle ? ships[s] : null, U = BL.keepProgress.UPGRADES, fair = (n, k) => Number.isInteger(n) && n >= 0 && n <= U[k].ship.length;
        if (!w || w.captain !== id || w.fit >= 0 || !fair(hull, "hull") || !fair(guns, "guns") || !fair(sails, "sails")) return false;
        refit(w, hull * 100 + guns * 10 + sails);
        return true;
      },
      /** One of the helm's five (`ACTS`), by her captain, once their wait for it is over (`EARLY` s sooner, as their page may count). */
      act(id, s, kind) {
        const w = captained(id, s), K = Object.hasOwn(ACTS, kind) ? ACTS[kind] : null, p = players.get(id);
        if (!w || !K || t < (p.ready[kind] || 0) - EARLY) return false;
        if (kind === "mend") { if (w.hp >= w.max) return false; w.hp = Math.min(w.max, w.hp + Math.ceil(w.max * K.part)); }
        else if (kind === "thor") {
          const struck = [];
          for (const o of ships) if (o.f !== w.f && afloat(o) && Math.hypot(o.x - w.x, o.z - w.z) < K.reach) for (let i = 0; i < K.bolts; i++) struck.push(o.s);
          if (!struck.length) return false;
          for (let i = struck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), q = struck[i]; struck[i] = struck[j]; struck[j] = q; }
          say(["thor", w.s, struck[0]]);
          for (let i = 0; i < struck.length; i++) bolts.push({ at: t + K.first + i * K.gap, s: struck[i], by: w.s });
        } else w.fx[kind] = Math.max(w.fx[kind] || 0, t + K.for);
        p.ready[kind] = t + K.for + K.cool;
        return true;
      },
      /** A captain's page has her bow against enemy ship `o` at ramming speed: one blow, and the ram is over. */
      ram(id, s, o) {
        const w = captained(id, s), b = ships[o], K = ACTS.ram;
        if (!w || !b || b.f === w.f || !afloat(b) || !has(w, "ram") || has(w, "ghost")) return false;
        if (!touches(b, w.x + Math.sin(w.yaw) * CLASS.bow, w.z + Math.cos(w.yaw) * CLASS.bow, K.touch + K.slack)) return false;
        w.fx.ram = 0; players.get(id).ready.ram = t + K.cool;
        say(["ram", w.s, b.s]);
        if (safe(b)) return false;
        return hurt(b, CLASS.hull * K.part, w.s, id);
      },
      /** A page's ball met ship `s`: `n` points, from ship `f`, the one the ball left from (`firing`); or the fort of island `i`. True when it landed. */
      hit(id, s, n, f, i) {
        const p = phase === PHASE.battle ? players.get(id) : null, from = p ? firing(p, f) : null, w = ships[s];
        // On an island's fort.
        if (i !== undefined) {
          const o = isles[i];
          if (!from || !o || !afloat(from) || o.f !== 1 - from.f || o.down > 0 || has(from, "ghost") || !(n > 0) || from.tokens < 1 || Math.hypot(from.x - o.q.x, from.z - o.q.z) > RANGE) return false;
          from.tokens -= 1; p.hits++;
          return fortHurt(o, 1);
        }
        if (!from || !w || !afloat(from) || !afloat(w) || from.f === w.f || !(n > 0)) return false;
        if (has(from, "ghost") || safe(w)) return false;
        if (Math.hypot(from.x - w.x, from.z - w.z) > RANGE) return false;
        if (from.tokens < 1) return false;
        from.tokens -= 1; p.hits++;
        return strike(from, w, Math.min(2, n), id);
      },
      /** A player's mending of a ship of their faction: a point, no sooner than `MEND_EACH` s after their last. */
      mend(id, s, n) {
        const p = phase === PHASE.battle ? players.get(id) : null, w = ships[s];
        if (!p || !w || p.f !== w.f || !afloat(w) || !(n > 0) || t - p.mended < MEND_EACH) return false;
        p.mended = t; p.mends++;
        w.hp = Math.min(w.max, w.hp + 1);
        return true;
      },
      /** A gun of their own faction's ship a player mans: one player a gun, the first to claim it keeping it. */
      gun(id, s, g) {
        const p = phase === PHASE.battle ? players.get(id) : null, w = ships[s];
        if (!p || !w || p.f !== w.f || !afloat(w) || !(g >= 0 && g < CLASS.guns)) return false;
        const by = w.guns.get(g);
        if (by && by !== id) return false;
        for (const o of ships) for (const [k, who] of o.guns) if (who === id) { o.guns.delete(k); if (o !== w) letGo(id, o); }
        w.guns.set(g, id);
        return true;
      },
      ungun(id) { let any = false; for (const o of ships) for (const [k, who] of o.guns) if (who === id) { o.guns.delete(k); letGo(id, o); any = true; } return any; },
      /** A player's page has gone, or is back. */
      gone(id) {
        // Out of the next match at once; `T.leave` s to come back to one under way.
        lobby.delete(id);
        const p = players.get(id); if (p && p.away < 0) p.away = 0;
      },
      back(id) { const p = players.get(id); if (p) p.away = -1; },
      factionOf(id) { const p = players.get(id) || lobby.get(id); return p ? p.f : -1; },
      inMatch: (id) => players.has(id),
      shipOf(id) { const p = players.get(id); return p ? p.s : -1; },
      /** A match under way, from the countdown to the results. */
      active: () => phase >= PHASE.countdown,
      /** The ships afloat, for whatever must keep clear of them. */
      ships,
      get epoch() { return epoch; },
      /** What the pages get. */
      state: () => ({
        phase, t: r1(phase === PHASE.countdown ? T.countdown - t : phase === PHASE.battle ? T.battle - t : phase === PHASE.results ? T.results - t : phase === PHASE.lobby ? Math.max(0, T.wait - t) : 0),
        lobby: [...lobby.values()].map((p) => [p.id, p.f, p.ready ? 1 : 0, p.name]),
        who: [...players.values()].map((p) => [p.id, p.f, p.s, p.name, p.sinks, p.hits, p.mends, p.takes, r2(p.part)]),
        ships: ships.map(row), score: [score[0], score[1]], target: TARGET, isles: isles.map((o) => [o.f, r2(o.v), o.hp, o.stuck ? 2 : o.by >= 0 ? 1 : 0, o.cold > t ? Math.ceil(o.cold - t) : 0]), epoch, every: mineFor(epoch),
        halvingIn: phase === PHASE.battle && epoch < T.halvings.length ? r1(Math.max(0, T.halvings[epoch] - t)) : -1,
        shards: shards.filter((o) => o.on).map((o) => [o.id, o.kind, o.x, o.z]),
        clouds: clouds.map((c) => [c.id, c.f, c.x, c.z, r1(c.until - t)]), mines: mines.map((m) => [m.id, m.f, m.x, m.z]), boost: boost.map((b) => Math.max(0, Math.ceil(b - t))),
        ev: events.filter((e, i) => clock - stamps[i] < HEARD), result
      }),
      /** What a page gets whose visitor is neither in it nor near it: enough for the word of it at its dock. */
      brief: (st) => ({ phase: st.phase, t: st.t, lobby: st.lobby, who: [], ships: [], score: st.score, target: TARGET, isles: st.isles, epoch: st.epoch, every: st.every, halvingIn: st.halvingIn, shards: [], clouds: [], mines: [], boost: st.boost, ev: [], result: st.result }),
      debug: { shards, score, balls, isles, clouds, mines, boost, take },
      /** The match's result for the leaderboard, once. */
      takeResult() { const r = pending; pending = null; return r; },
      /** What the last match owes player `id`, or null; and their page's word that it has paid them match `n`'s. */
      due: (id) => dues.get(id) || null,
      paid(id, n) { const d = dues.get(id); return !!d && d.n === n && dues.delete(id); }
    };
  };

  BL.keepShipWars = { closed, clearOf, create, FACTIONS, NAMES, BOTS, PHASE, T, CLASS, KINDS, ACTS, ACT_IDS, ranksOf, FX, SHARD, MAX_SIDE, CREW, FLEET_MIN, FLEET_MAX, RANGE, TARGET, ISLE, FORT, carried, mineFor };
})();
