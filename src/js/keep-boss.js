// The fight in the Frost Warden's arena at the end of the caves beneath Cold Storj (keep-beneath-layout.js `ARENA`): its
// rules alone, pure and loadable in Node. The Keep object runs one for everyone down there (worker/src/games/keep.js), and
// with no object scene-keep-halls.js runs its own, each over the enemies it steps, through `E` below.
//
// It goes by `PHASE`s. `waiting`: the gate stands open, he is in the dark at the end of the hallway behind, neither
// seen nor to be hurt, and a Large Spiked Skeleton (`guard`) stands in the middle of the arena, seen but not to be hurt
// yet (`still`). `gathering`: somebody is in, the guard goes for them, and the gate stays up `GATHER` s more for others.
// `horde`: it is down. Once the guard has fallen, in either, the first of his Draugr (`HERALDS`) come down out of the roof
// one at a time, and the last of those down, with the gate, `fighting`: he comes out (keep-foes-sim.js `quakeStep`'s
// `entry`), the hallway's own gate falling behind him once he is in the arena (`sealed`), and has `HP` hit points for each who
// is in as he does (`BLOWS` plain blows each, whatever their level), rests less between his attacks the more they are,
// and from `SUMMON.under` of his health on roars Draugr down out of the roof, so many for so many players. With nobody
// left in, it is all as it was before they came. `won`: his Draugr fall with him, and an ice die floats up for each who is
// in and has none (`owed`), one to a player. The gate stays shut: whoever is in leaves by the die's portal. He is back,
// and the gate open, once they are all gone and he has lain `BACK` s; at `STAY` s a page sees its own player out
// (scene-keep-halls.js `arenaLife`), so that nobody keeps the rest from him.
(() => {
  "use strict";
  const BL = (typeof window !== "undefined" ? window : globalThis).BL, LOW = BL.keepBeneathLayout, { cos, sin, hypot, min, max, PI } = Math;
  const PHASE = { waiting: 0, gathering: 1, horde: 2, fighting: 3, won: 4 };
  const GATHER = 10, HP = 30, BLOWS = 9, BACK = 60, STAY = 180, EMPTY = 1.5;
  // How little he rests with more than one in (`rest` off for each more, never under `least` of it), and his Draugr: `n` and one more
  // for each more player, never more than `most` up at once, `every` s apart, `from` to `to` m from him.
  const REST = { each: 0.1, least: 0.6 }, SUMMON = { under: 0.75, n: 2, most: 6, every: 20, from: 4, to: 7 };
  // The Draugr he sends before him: `n`, the first `first` s after the guard falls and each `every` s after the last, `from` to
  // `to` m from the arena's middle, and he `pause` s after the last of them falls.
  const HERALDS = { n: 4, first: 1, every: 0.7, from: 5, to: 12, pause: 1.2 };
  // How far into the arena from the hallway's mouth he is as its gate falls behind him.
  const SEAL = 3;
  // How near a die a player takes it from; when they are about to be seen out, from anywhere.
  const NEAR = 3.5, LAST = 6;
  /** `E`: the enemies this is run over. `boss` him; `guard` the one in the arena before him; `summons` the Draugr that wait on him; `isUp(k)` whether one of them is
   *  about; `rand`; `stand(k)` puts him back whole at his post, `roar(k)` starts his roar (false when he cannot now),
   *  `drop(k, x, z, yaw)` lets one fall there, `fell(k)` brings one down, `clear(k)` takes one away. */
  const create = (E) => {
    const { boss, guard, summons } = E, AT = { x: 0, z: 0 };
    let phase = PHASE.waiting, t = 0, n = 0, most = HP, empty = 0, next = 0, roaring = -1, sent = 0, clear = 0, fallen = 0, sealed = false, dice = [], owed = [], who = [];
    const up = () => { let c = 0; for (const k of summons) if (E.isUp(k)) c++; return c; };
    const go = (to) => { phase = to; t = 0; empty = 0; roaring = -1; boss.safe = to < PHASE.fighting; guard.still = to === PHASE.waiting; };
    const reset = () => { for (const k of summons) E.clear(k); E.stand(boss); E.stand(guard); boss.rest = 1; sealed = false; fallen = 0; dice = []; owed = []; who = []; n = 0; most = HP; sent = 0; clear = 0; go(PHASE.waiting); };
    const begin = (inside) => { n = inside.length; most = HP * n; go(PHASE.fighting); boss.hp = most; boss.rest = max(REST.least, 1 - REST.each * (n - 1)); boss.entry = 0; next = 0; };
    // The next of the heralds, falling somewhere about the middle.
    const herald = () => {
      const a = E.rand() * 2 * PI, r = HERALDS.from + E.rand() * (HERALDS.to - HERALDS.from), A = LOW.ARENA;
      for (const k of summons) if (E.free(k)) { sent++; E.drop(k, E.x + A.x + cos(a) * r, E.z + A.z + sin(a) * r, -PI / 2); return; }
    };
    const rain = () => {
      const m = min(SUMMON.n + n - 1, SUMMON.most - up()), turn = E.rand() * 2 * PI, A = LOW.ARENA, bx = boss.x - E.x, bz = boss.z - E.z;
      let i = 0;
      for (const k of summons) {
        if (i >= m) return;
        if (!E.free(k)) continue;
        const a = turn + i++ / m * 2 * PI, r = SUMMON.from + E.rand() * (SUMMON.to - SUMMON.from);
        let x = bx + cos(a) * r, z = bz + sin(a) * r;
        // Never in the wall: one that would be falls as far in from it.
        const d = hypot(x - A.x, z - A.z), edge = A.r - 2.5;
        if (d > edge) { x = A.x + (x - A.x) / d * edge; z = A.z + (z - A.z) / d * edge; }
        E.drop(k, E.x + x, E.z + z, Math.atan2(bx - x, bz - z) + PI);
      }
    };
    /** `dt` s on, `inside` everyone in the arena now (`{ id, own }`, `own` whether they have an ice die). */
    const step = (dt, inside) => {
      t += dt;
      if (phase === PHASE.waiting) { if (inside.length) go(PHASE.gathering); }
      else if (phase === PHASE.gathering || phase === PHASE.horde) {
        empty = inside.length ? 0 : empty + dt;
        if (empty > EMPTY) { reset(); return; }
        if (!E.isUp(guard)) { fallen += dt; if (sent < HERALDS.n && fallen >= HERALDS.first + sent * HERALDS.every) herald(); }
        if (phase === PHASE.gathering) { if (t >= GATHER && inside.length) go(PHASE.horde); }
        else { clear = sent < HERALDS.n || up() ? 0 : clear + dt; if (clear >= HERALDS.pause && inside.length) begin(inside); }
      } else if (phase === PHASE.fighting) {
        if (boss.dead >= 0) {
          go(PHASE.won);
          who = inside.map((p) => p.id); owed = inside.filter((p) => !p.own).map((p) => p.id); dice = owed.map(() => 0);
          for (const k of summons) if (E.isUp(k)) E.fell(k);
          return;
        }
        if (boss.x - E.x < LOW.ARENA.hall.x0 - SEAL) sealed = true;
        empty = inside.length ? 0 : empty + dt;
        if (empty > EMPTY) { reset(); return; }
        if (roaring >= 0) { const was = roaring; roaring += dt; if (was < boss.S.roar.at && roaring >= boss.S.roar.at) { rain(); roaring = -1; next = SUMMON.every; } }
        else if (boss.entry < 0 && boss.hp <= most * SUMMON.under && (next -= dt) <= 0) { if (up() >= SUMMON.most) next = 2; else if (E.roar(boss)) roaring = 0; }
      } else if (!inside.length && t >= BACK) reset();
    };
    /** Player `id`, at (`x`, `z`) in the caves' frame, asks for a die: which one is theirs now, or -1. */
    const take = (id, x, z) => {
      const i = owed.indexOf(id);
      if (phase !== PHASE.won || i < 0) return -1;
      let best = -1, bd = t > STAY - LAST ? Infinity : NEAR;
      for (let j = 0; j < dice.length; j++) if (!dice[j]) { LOW.dieAt(j, dice.length, AT); const d = hypot(AT.x - x, AT.z - z); if (d <= bd) { bd = d; best = j; } }
      if (best < 0) return -1;
      dice[best] = id; owed.splice(i, 1);
      return best;
    };
    boss.safe = guard.still = true; boss.rest = 1;
    const seen = { p: 0, t: 0, n: 0, max: 0, hall: 0, dice, owed, who };
    return { step, take, reset, get phase() { return phase; }, get busy() { return phase !== PHASE.waiting; }, get sealed() { return sealed; },
      /** As a page is told it: the phase, how long it has lasted, how many he fights and his full health, whether the hallway is shut behind him (`hall`), each die's taker
       *  (0 while it floats there), who has yet to take one, and who was in as he fell. */
      state: () => ({ p: phase, t: Math.round(t * 10) / 10, n, max: most, hall: sealed ? 1 : 0, dice: dice.slice(), owed: owed.slice(), who: who.slice() }),
      /** The same for a page that runs it itself, each frame: one object, filled in place, its lists the rules' own. */
      look() { seen.p = phase; seen.t = t; seen.n = n; seen.max = most; seen.hall = sealed ? 1 : 0; seen.dice = dice; seen.owed = owed; seen.who = who; return seen; },
      /** A page's own look at it before anyone has come: he lies beaten, and `ids` are owed a die (`?castle=die`). */
      win: (ids) => { go(PHASE.won); sealed = true; who = ids.slice(); owed = ids.slice(); dice = ids.map(() => 0); } };
  };
  BL.keepBoss = { create, PHASE, GATHER, HP, BLOWS, BACK, STAY, LAST, SUMMON, REST, HERALDS };
})();
