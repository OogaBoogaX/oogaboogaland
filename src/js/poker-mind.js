// The high roller tables' NPCs (worker/src/games/poker.js, its `hr-p` venues): a table's memory of how everyone who
// sits at it plays, and decisions made from that memory, stronger than the rules' own `botDecide` the Ember Den's other
// tables keep.
//
// Memory. `create()` makes a table's mind; the host hands it what the table does in public (`hear`, from the rules'
// `watch`): who is dealt in, every action, and the hands turned up at a showdown. From those it keeps, for each seat id
// it has seen (an NPC's, or `u<account>` for a person), how
// often they put chips in preflop (VPIP), raise preflop (PFR) and reraise a raise, how often they fold to a bet after the
// flop, how much of their postflop play is betting and raising rather than calling, and, from what they showed down
// after betting, how often that betting was a bluff. The host lets go of a person's counts when their account is
// deleted (`forget`), and its saved record holds a person's only while they sit at the table (`dump`'s `keep`). Each reads as its count blended with a prior until it has enough
// hands to stand alone (`read`). It keeps at most MEMORY people, forgetting whoever it saw least recently, and goes
// into the table's saved record (`dump`, `load`), so a restarted table remembers.
//
// Decisions. `decide(table, id)` reads only that NPC's own view of the table (`table.snapshot(id)`), as `botDecide`
// does, and returns `{ action, amount }` or null off turn. Preflop it plays ranges by how many players are left to act
// (wider against tight players behind, an isolation raise over limpers), opens to 2.5 big blinds and a big blind a
// limper, reraises for value with the top of the raiser's range as its memory reads that range, reraises suited hands
// as bluffs against wide openers, and calls with equity against the ranges it puts everyone in. After the flop it puts
// each opponent on a range: their preflop action narrows their hands by their own VPIP, PFR and reraise rates, and each
// street's action weighs every hand by how it fit that street's board (a bet leans on made hands and draws, as much on
// air as that player has been caught bluffing; a call keeps air only as far as they are loath to fold). Its equity is
// the share of ROLLOUTS deals it wins against those ranges, and from it, the pot odds and what it remembers it bets for
// value (thinner against players who never fold), continuation-bets and bluffs as often as its opponents fold, semi-
// bluffs with draws, check-raises strong hands against aggressive players, and calls down lighter against bluffers.
// Each NPC keeps a little of its own style (the rules' `botStyle`, at a sixth of its reach), so no two play alike.
// `randomInt` is its only chance, as in the rules.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const R = BL.pokerRules;
  const { SEATS, strength, randomInt, chen, botStyle } = R;
  const rank = c => c % 13 + 2, suit = c => (c / 13) | 0;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const MEMORY = 48, ROLLOUTS = 700;
  // Every two-card hand (`CA`, `CB`), `INDEX` from a pair of cards to it, and `PCT` its preflop standing: the share of
  // all hands at least as strong, by the Chen formula with ties broken by the high card, the low card and suitedness.
  const N = 1326, CA = new Uint8Array(N), CB = new Uint8Array(N), PCT = new Float32Array(N), INDEX = new Int16Array(52 * 52);
  {
    const power = new Float64Array(N), order = [];
    let k = 0;
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) {
      CA[k] = a; CB[k] = b; INDEX[a * 52 + b] = INDEX[b * 52 + a] = k;
      const hi = Math.max(rank(a), rank(b)), lo = Math.min(rank(a), rank(b));
      power[k] = chen(a, b) + hi * 0.01 + lo * 0.0005 + (suit(a) === suit(b) ? 0.00025 : 0);
      order.push(k++);
    }
    order.sort((x, y) => power[y] - power[x]);
    for (let i = 0; i < N;) {
      let j = i;
      while (j < N && power[order[j]] === power[order[i]]) j++;
      for (let m = i; m < j; m++) PCT[order[m]] = j / N;
      i = j;
    }
  }
  const standing = (a, b) => PCT[INDEX[a * 52 + b]];
  // How two hole cards fit the first `n` cards of a board: 3 a strong made hand (top pair or an overpair, or two pair or
  // better the hole cards make), 2 a weaker pair they make, 1 a draw (four to a flush or a straight with a hole card,
  // never on the river), 0 nothing.
  const HAND = new Uint8Array(7), BOARD = new Uint8Array(5);
  const category = v => Math.floor(v / 1048576);
  const fit = (a, b, board, n) => {
    let top = 0;
    for (let i = 0; i < n; i++) { HAND[2 + i] = BOARD[i] = board[i]; if (rank(board[i]) > top) top = rank(board[i]); }
    HAND[0] = a; HAND[1] = b;
    const all = strength(HAND, n + 2), alone = strength(BOARD, n), cat = category(all);
    if (cat > category(alone)) {
      if (cat >= 2) return 3;
      return (Math.floor(all / 65536) & 15) >= top ? 3 : 2;
    }
    if (n >= 5) return 0;
    let hearts = 0, mask = 0, mine = 1 << rank(a) | 1 << rank(b);
    for (let s = 0; s < 4; s++) {
      let count = 0;
      for (let i = 0; i < n + 2; i++) if (suit(HAND[i]) === s) count++;
      if (count === 4 && (suit(a) === s || suit(b) === s)) hearts = 1;
    }
    if (hearts) return 1;
    for (let i = 0; i < n + 2; i++) mask |= 1 << rank(HAND[i]);
    if (mask & 1 << 14) mask |= 2;
    if (mine & 1 << 14) mine |= 2;
    for (let lo = 1; lo <= 10; lo++) {
      const run = 0x1f << lo, have = mask & run;
      let bits = 0;
      for (let x = have; x; x &= x - 1) bits++;
      if (bits === 4 && have & mine) return 1;
    }
    return 0;
  };
  const AIR = 0, DRAW = 1, STRONG = 3;
  const est = (n, d, prior, weight) => (n + prior * weight) / (d + weight);
  const FIELDS = ["hands", "vpip", "pfr", "tbOpp", "tb", "faced", "folds", "agg", "pas", "aggShows", "bluffs", "seen"];
  const blank = () => ({ hands: 0, vpip: 0, pfr: 0, tbOpp: 0, tb: 0, faced: 0, folds: 0, agg: 0, pas: 0, aggShows: 0, bluffs: 0, seen: 0 });
  const NOBODY = Object.freeze(blank());
  // What a player's counts say about them, each blended with a prior until it has enough behind it.
  const read = p => ({
    hands: p.hands,
    vpip: est(p.vpip, p.hands, 0.3, 8), pfr: est(p.pfr, p.hands, 0.15, 8), tb: est(p.tb, p.tbOpp, 0.07, 6),
    fold: est(p.folds, p.faced, 0.45, 6), aggr: est(p.agg, p.agg + p.pas, 0.45, 6), bluff: est(p.bluffs, p.aggShows, 0.3, 4)
  });
  // A hand's preflop weight in a player's range, by its standing and what they did preflop (0 no chips in by choice, 1
  // called, 2 raised, 3 reraised).
  const top = (pct, f) => pct <= f ? 1 : pct <= f * 1.35 ? 0.35 : 0.03;
  const preWeight = (pct, pre, r) => {
    if (pre === 3) return top(pct, clamp(r.tb * 0.9, 0.02, 0.22));
    if (pre === 2) return top(pct, clamp(r.pfr, 0.04, 0.6));
    if (pre === 1) { const v = clamp(r.vpip, 0.08, 0.9); return pct <= v ? pct <= r.pfr * 0.4 ? 0.4 : 1 : pct <= v * 1.35 ? 0.3 : 0.03; }
    return pct <= r.pfr * 0.6 ? 0.3 : 1;
  };
  // A hand's weight for one street's action, by how it fit that street's board.
  const streetWeight = (tier, act, river, r) => {
    if (act === 3) return tier === STRONG ? 1 : tier === 2 ? 0.45 : tier === DRAW && !river ? 0.6 : clamp(r.bluff, 0.05, 0.8);
    if (act === 2) return tier === STRONG ? 0.9 : tier === 2 ? 1 : tier === DRAW && !river ? 0.85 : clamp(0.55 - r.fold, 0.04, 0.5);
    if (act === 1) return tier === STRONG ? 1 - 0.45 * r.aggr : 1;
    return 1;
  };

  // The rollouts' scratch, shared by every mind (a decision runs to its end before another begins).
  const CUM = new Float64Array(SEATS * N), TOTAL = new Float64Array(SEATS), TIERS = new Uint8Array(3 * N);
  const USED = new Uint8Array(52), DEAD = new Uint8Array(52), SEVEN = new Uint8Array(7), OTHER = new Uint8Array(7), OPP = new Uint8Array(2 * SEATS);
  let x = 1;
  const next = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  const unused = () => { for (;;) { const c = (next() * 52) | 0; if (!USED[c]) return c; } };
  // The share of the pot `hole` wins against each opponent's range (`opps`: `{ pre, acts, r }`), by `rollouts` deals.
  const equityVs = (hole, board, opps, rollouts) => {
    x = randomInt(0x100000000) | 1;
    DEAD.fill(0); DEAD[hole[0]] = DEAD[hole[1]] = 1;
    for (const c of board) DEAD[c] = 1;
    for (let n = 3; n <= board.length; n++) for (let k = 0; k < N; k++) TIERS[(n - 3) * N + k] = fit(CA[k], CB[k], board, n);
    for (let j = 0; j < opps.length; j++) {
      const o = opps[j], base = j * N;
      let sum = 0;
      for (let k = 0; k < N; k++) {
        if (!DEAD[CA[k]] && !DEAD[CB[k]]) {
          let w = preWeight(PCT[k], o.pre, o.r);
          if (o.acts) for (let st = 1; st <= 3 && st + 2 <= board.length; st++) if (o.acts[st]) w *= streetWeight(TIERS[(st - 1) * N + k], o.acts[st], st === 3, o.r);
          sum += w;
        }
        CUM[base + k] = sum;
      }
      TOTAL[j] = sum;
    }
    const known = board.length, need = 5 - known;
    SEVEN[0] = hole[0]; SEVEN[1] = hole[1];
    for (let i = 0; i < known; i++) SEVEN[2 + i] = OTHER[2 + i] = board[i];
    let won = 0;
    for (let n = 0; n < rollouts; n++) {
      USED.set(DEAD);
      for (let j = 0; j < opps.length; j++) {
        let a = -1, b = -1;
        if (TOTAL[j] > 0) for (let tries = 0; tries < 24; tries++) {
          const u = next() * TOTAL[j], base = j * N;
          let lo = 0, hi = N - 1;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (CUM[base + mid] > u) hi = mid; else lo = mid + 1; }
          if (!USED[CA[lo]] && !USED[CB[lo]]) { a = CA[lo]; b = CB[lo]; break; }
        }
        if (a < 0) { a = unused(); USED[a] = 1; b = unused(); }
        USED[a] = USED[b] = 1; OPP[2 * j] = a; OPP[2 * j + 1] = b;
      }
      for (let i = 0; i < need; i++) { const c = unused(); USED[c] = 1; SEVEN[2 + known + i] = OTHER[2 + known + i] = c; }
      const mine = strength(SEVEN, 7);
      let best = 0, ties = 0;
      for (let j = 0; j < opps.length; j++) {
        OTHER[0] = OPP[2 * j]; OTHER[1] = OPP[2 * j + 1];
        const theirs = strength(OTHER, 7);
        if (theirs > best) { best = theirs; ties = 0; if (best > mine) break; }
        if (theirs === mine) ties++;
      }
      if (best < mine) won++; else if (best === mine) won += 1 / (ties + 1);
    }
    return won / rollouts;
  };
  // A raise to `to`, on the table's step inside the legal range; one that would leave less than a third of the stack
  // behind goes all in.
  const raiseTo = (l, me, to) => {
    const step = l.step || 1, amount = Math.ceil(Math.max(l.min, to) / step) * step;
    if (amount >= l.max || l.max - amount < me.stack / 3) return { action: "raise", amount: l.max };
    return { action: "raise", amount };
  };
  const streetOf = n => n === 0 ? 0 : n - 2;

  const create = () => {
    const people = new Map();
    // The hand under way as the table has shown it: its big blind, raises by street, the last preflop raiser and, by
    // seat id, what each did preflop (`pre`), on each street (`acts`: 1 checked, 2 called, 3 bet or raised) and which
    // of their counts this hand has already moved (`flags`: 1 VPIP, 2 PFR, 4 faced a raise preflop).
    let hand = null, seq = 0;
    const profile = id => {
      let p = people.get(id);
      if (!p) {
        if (people.size >= MEMORY) {
          let old = null;
          for (const [k, q] of people) if (!old || q.seen < people.get(old).seen) old = k;
          people.delete(old);
        }
        p = blank(); people.set(id, p);
      }
      return p;
    };
    const hear = e => {
      if (e.t === "deal") {
        seq++;
        hand = { big: e.big, raises: [0, 0, 0, 0], preAgg: "", pre: {}, acts: {}, flags: {} };
        for (const id of e.ids) { const p = profile(id); p.hands++; p.seen = seq; hand.pre[id] = 0; hand.acts[id] = [0, 0, 0, 0]; hand.flags[id] = 0; }
        return;
      }
      if (!hand) return;
      if (e.t === "act") {
        const acts = hand.acts[e.id];
        if (!acts) return;
        const p = profile(e.id), st = streetOf(e.street), k = e.kind, aggressive = k === "bet" || k === "raise";
        if (st === 0) {
          const facing = hand.raises[0] > 0;
          if (facing && !(hand.flags[e.id] & 4)) { hand.flags[e.id] |= 4; p.tbOpp++; if (k === "raise") p.tb++; }
          if ((k === "call" || aggressive) && !(hand.flags[e.id] & 1)) { hand.flags[e.id] |= 1; p.vpip++; }
          if (aggressive && !(hand.flags[e.id] & 2)) { hand.flags[e.id] |= 2; p.pfr++; }
          if (aggressive) { hand.pre[e.id] = facing ? 3 : 2; hand.raises[0]++; hand.preAgg = e.id; }
          else if (k === "call" && !hand.pre[e.id]) hand.pre[e.id] = 1;
          return;
        }
        if (e.call > 0) { p.faced++; if (k === "fold") p.folds++; }
        if (aggressive) { p.agg++; acts[st] = 3; hand.raises[st]++; }
        else if (k === "call") { p.pas++; acts[st] = Math.max(acts[st], 2); }
        else if (k === "check") acts[st] = Math.max(acts[st], 1);
        return;
      }
      if (e.t === "end") {
        const board = e.view.board;
        for (const s of e.view.seats) {
          const acts = s && hand.acts[s.id];
          if (!acts || !s.cards || s.cards.length !== 2 || s.cards[0] === null) continue;
          let last = 0;
          for (let st = 1; st <= 3; st++) if (acts[st] === 3) last = st;
          if (!last || board.length < last + 2) continue;
          const p = profile(s.id);
          p.aggShows++;
          if (fit(s.cards[0], s.cards[1], board, last + 2) <= DRAW) p.bluffs++;
        }
        hand = null;
      }
    };
    const readOf = id => read(people.get(id) || NOBODY);

    const decide = (table, id) => {
      const s = table.snapshot(id), l = s.legal;
      if (!l) return null;
      const me = s.seats[s.turn], bb = s.blinds ? s.blinds[1] : R.BIG, roll = randomInt(1000) / 1000;
      const style = botStyle(id), j = { loose: style.loose / 6, aggr: style.aggr / 6, bluff: style.bluff / 6 };
      const passive = { action: l.check ? "check" : "call", amount: undefined }, fold = { action: "fold", amount: undefined };
      const canRaise = l.canRaise;
      const h = hand && hand.acts[id] ? hand : null;
      const opps = [];
      let behind = 0, limpers = 0, most = 0, foldSum = 0, aggrSum = 0, vpipSum = 0;
      for (let k = 1; k < SEATS; k++) {
        const i = (s.turn + k) % SEATS, p = s.seats[i];
        if (!p || !p.inHand || p.folded) continue;
        const r = readOf(p.id);
        opps.push({ pre: h ? h.pre[p.id] || 0 : 0, acts: h ? h.acts[p.id] || null : null, r });
        foldSum += r.fold; aggrSum += r.aggr; vpipSum += r.vpip;
        if (p.stack + p.roundBet > most) most = p.stack + p.roundBet;
        if (s.turn !== s.dealer && (i - s.turn + SEATS) % SEATS <= (s.dealer - s.turn + SEATS) % SEATS) behind++;
        if (s.board.length === 0 && i !== s.bigBlind && p.roundBet === bb && s.currentBet === bb) limpers++;
      }
      const live = opps.length;
      if (!live) return passive;
      const eff = Math.min(me.stack + me.roundBet, most), price = l.call / (s.pot + l.call);
      const avgFold = foldSum / live, avgAggr = aggrSum / live, rollouts = Math.round(clamp(ROLLOUTS / Math.sqrt(live), 200, ROLLOUTS));
      const a = me.cards[0], b = me.cards[1], pct = standing(a, b), suited = suit(a) === suit(b), pair = rank(a) === rank(b);

      if (s.board.length < 3) {
        const raises = Math.max(h ? h.raises[0] : 0, s.currentBet > bb ? 1 : 0);
        if (!raises) {
          // Players left to act, and how tight they are.
          const left = live - limpers, tight = vpipSum / live;
          let open = [0.3, 0.5, 0.42, 0.3, 0.22, 0.18, 0.15, 0.13, 0.12][Math.min(8, left)];
          open *= (tight < 0.22 ? 1.15 : tight > 0.4 ? 0.85 : 1) * (limpers ? 0.7 : 1) * (1 + j.loose);
          const to = bb * (2.5 + limpers + (left === 1 && s.turn === s.smallBlind ? 0.5 : 0));
          if (canRaise && (pct <= open || pct <= open * 1.25 && roll < 0.35)) return raiseTo(l, me, to);
          if (l.check) return passive;
          if (left === 1 && s.turn === s.smallBlind && pct <= 0.6 && roll < 0.3) return passive;
          if (limpers && pct <= open * 1.8 && price < 0.25 && (pair || suited)) return passive;
          return fold;
        }
        // Facing a raise: the last raiser's range, as the table remembers them.
        const raiser = readOf(h ? h.preAgg : ""), range = raises >= 2 ? clamp(raiser.tb * 0.9, 0.02, 0.22) : clamp(raiser.pfr, 0.04, 0.6);
        const value = raises >= 2 ? Math.max(0.012, range * 0.35) : Math.max(0.025, range * 0.28);
        const inPosition = behind === 0;
        if (canRaise && pct <= value) return raiseTo(l, me, raises >= 2 ? s.currentBet * 2.3 : s.currentBet * (inPosition ? 3 : 3.6));
        if (canRaise && raises === 1 && suited && range >= 0.12 && pct > range * 0.6 && pct <= range * 2.2 && roll < 0.18 * (1 + 2 * j.bluff)) return raiseTo(l, me, s.currentBet * (inPosition ? 3 : 3.6));
        // (against those who have put chips in: the players still to act mostly fold)
        const against = opps.filter(o => o.pre > 0);
        const e = equityVs(me.cards, s.board, against.length ? against : opps, rollouts);
        const implied = (pair || suited && Math.abs(rank(a) - rank(b)) <= 2) && eff >= 15 * l.call ? 0.07 : 0;
        if (e >= price + 0.02 - implied - j.loose * 0.1 && !(raises >= 2 && pct > 0.06 && price > 0.3)) return passive;
        return fold;
      }

      const st = streetOf(s.board.length), river = st === 3, mine = fit(a, b, s.board, s.board.length), draw = mine === DRAW;
      const e = equityVs(me.cards, s.board, opps, rollouts);
      const station = avgFold < 0.33, after = me.stack - l.call;
      if (!l.call) {
        const value = 0.56 + 0.05 * (live - 1) - (station ? 0.05 : 0) - j.aggr;
        // A trap: check a monster to an aggressive player still to act, to raise their bet.
        if (canRaise && e > 0.86 && !river && behind > 0 && avgAggr > 0.5 && roll < 0.35) return passive;
        if (canRaise && e >= value) return raiseTo(l, me, s.pot * (river ? e > 0.8 ? 0.8 : 0.6 : e > 0.75 ? 0.66 : 0.5));
        if (canRaise && h && h.preAgg === id && st === 1 && live <= 2 && roll < avgFold * (live === 1 ? 1.2 : 0.7) + j.bluff) return raiseTo(l, me, s.pot * 0.4);
        if (canRaise && draw && roll < (live === 1 ? 0.45 : 0.25) + j.aggr) return raiseTo(l, me, s.pot * 0.55);
        if (canRaise && e < 0.3 && live === 1 && st >= 2 && roll < clamp(avgFold - 0.25 + j.bluff, 0, 0.4)) return raiseTo(l, me, s.pot * (river ? 0.75 : 0.55));
        return passive;
      }
      const need = price + 0.015 - (draw && after > s.pot ? 0.06 : 0) - j.loose * 0.05;
      const strong = (river ? 0.8 : 0.72) - (station ? 0.04 : 0) + 0.04 * (live - 1) - j.aggr;
      if (canRaise && e >= strong) return raiseTo(l, me, s.currentBet + 0.85 * (s.pot + l.call));
      if (canRaise && draw && live === 1 && roll < 0.5 * avgFold + j.bluff) return raiseTo(l, me, s.currentBet + 0.75 * (s.pot + l.call));
      if (e >= need || after < s.pot * 0.25 && e >= price * 0.85) return passive;
      if (canRaise && river && live === 1 && e < 0.1 && roll < 0.06 * avgFold) return raiseTo(l, me, s.currentBet + 0.8 * (s.pot + l.call));
      return fold;
    };

    // Everything kept about `id` let go: its counts and its part in the hand under way, which it no longer learns from.
    const forget = id => {
      people.delete(id);
      if (!hand) return;
      delete hand.pre[id]; delete hand.acts[id]; delete hand.flags[id];
      if (hand.preAgg === id) hand.preAgg = "";
    };
    // The memory for the table's record, holding only the ids `keep` allows (the host keeps a person only while seated).
    const dump = (keep = () => true) => {
      const h = hand ? JSON.parse(JSON.stringify(hand)) : null;
      if (h) {
        for (const id of Object.keys(h.acts)) if (!keep(id)) { delete h.pre[id]; delete h.acts[id]; delete h.flags[id]; }
        if (h.preAgg && !keep(h.preAgg)) h.preAgg = "";
      }
      return { v: 1, seq, people: [...people].filter(([id]) => keep(id)).map(([id, p]) => [id, FIELDS.map(k => p[k])]), hand: h };
    };
    // A record put back, checked as it comes: anything not as `dump` made it is left out.
    const load = d => {
      people.clear(); hand = null; seq = 0;
      if (!d || d.v !== 1 || !Array.isArray(d.people)) return;
      seq = Number.isSafeInteger(d.seq) && d.seq >= 0 ? d.seq : 0;
      for (const row of d.people.slice(-MEMORY)) {
        if (!Array.isArray(row) || typeof row[0] !== "string" || !Array.isArray(row[1]) || row[1].length !== FIELDS.length || !row[1].every(n => Number.isSafeInteger(n) && n >= 0)) continue;
        const p = blank();
        FIELDS.forEach((k, i) => { p[k] = row[1][i]; });
        people.set(row[0], p);
      }
      const x = d.hand;
      if (x && typeof x === "object" && Array.isArray(x.raises) && x.raises.length === 4 && typeof x.preAgg === "string" && x.pre && x.acts && x.flags
        && Object.values(x.acts).every(a => Array.isArray(a) && a.length === 4)) hand = x;
    };
    return { hear, decide, forget, dump, load, read: readOf, get size() { return people.size; } };
  };
  BL.pokerMind = { create, MEMORY, ROLLOUTS, standing, fit };
})();
