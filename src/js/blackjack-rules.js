// The same blackjack table in practice and on the game host. Only dump() includes the shoe and hole card.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window, BL = scope.BL;
  const TABLES = 4, SEATS = 7, BUY = BL.pokerRules.BUY_IN;
  // What a table's host chooses from, poker's own choices where the two games share one. Every minimum and maximum is
  // even, so a blackjack's 3:2 is always whole chips. `PACES`: seconds from a round's result to the next deal, at most.
  const MINS = Object.freeze([10, 20, 50, 100]), MAXS = Object.freeze([100, 500, 1000, 5000]), STACKS = BL.pokerRules.STACKS;
  const highValues = values => Object.freeze(values.map(n => n * BL.pokerRules.HIGH_MULTIPLIER));
  const HIGH_MINS = highValues(MINS), HIGH_MAXS = Object.freeze([5000, 25000, 50000, 100000]);
  const ACTS = Object.freeze([10, 15, 20, 30, 45]), PACES = Object.freeze([15, 20, 30]), BOTS_MAX = SEATS - 2;
  const DEFAULTS = Object.freeze({ min: 10, max: 1000, stack: BUY, act: 30, pace: 15 });
  const validSetup = (r, high = false) => !!r && (high ? HIGH_MINS : MINS).includes(r.min) && (high ? HIGH_MAXS : MAXS).includes(r.max) && (high ? BL.pokerRules.HIGH_STACKS : STACKS).includes(r.stack) &&
    ACTS.includes(r.act) && PACES.includes(r.pace) && Number.isInteger(r.bots) && r.bots >= 0 && r.bots <= BOTS_MAX;
  // Where computer players sit, in the order they arrive.
  const BOT_SEATS = Object.freeze([1, 5, 3, 0, 6, 2, 4]);
  // A round's result stands this long before betting opens; with every bet down the deal comes this soon after.
  const RESULT_MS = 5000, DEAL_MS = 4000;
  // A shoe of six decks, dealt round after round until the cut card comes out: the round it comes out in is finished, then
  // all six are shuffled. The cut card goes in CUT to CUT + CUT_SPAN cards from the back. `SHUFFLE_S`: the dealer's shuffle
  // (blackjack-dealer.js), RIFFLES riffles of it, which no deal comes before.
  const SHOE = 312, CUT = 65, CUT_SPAN = 27, RIFFLES = 6, D = BL.pokerRules.DEAL;
  // The six short passes on the cloth keep their own pace as the poker hands riffle in the air.
  const RIFFLE_S = .45, PASS_S = D.SPLIT + RIFFLE_S + D.BRIDGE + D.SQUARE;
  const SHUFFLE_S = D.GATHER + RIFFLES * PASS_S + D.CUT + D.HOME;
  // Seat numbers run along an open semicircle. The two ends are separated by the dealer.
  const inRound = (phase,p) => p && (p.wager || phase !== "bets" && phase !== "result" && p.hands?.length);
  const canTake = (state,j,practice) => {
    if (!state || !Number.isInteger(j) || j < 0 || j >= SEATS) return false;
    const p = state.seats[j];
    return !p || !!p.bot && (practice || !inRound(state.phase,p));
  };
  const fits = (seats, j, friend = 0, pair = false) => {
    if (!Number.isInteger(j) || j < 0 || j >= seats.length || seats[j]) return false;
    const left = seats[j-1], right = seats[j+1];
    return (!friend || left?.person === friend || right?.person === friend) &&
      (!pair || j > 0 && !left || j+1 < seats.length && !right);
  };
  const SIGNAL_MS = 740;
  // With an ace showing, insurance is open to every player at once for INSURE_MS after the last card lands, closing as soon
  // as everyone has answered; whoever hasn't by then has declined.
  const INSURE_MS = 9000;
  const value = card => card % 13 === 12 ? 11 : Math.min(10, card % 13 + 2);
  const score = cards => {
    let total = 0, aces = 0;
    for (const card of cards) { const n = value(card); total += n; if (n === 11) aces++; }
    while (total > 21 && aces) { total -= 10; aces--; }
    return total;
  };
  // A soft hand can count one ace as either 1 or 11 without busting.
  const totalLabel = cards => {
    const total = score(cards);
    const low = cards.reduce((sum, c) => sum + (value(c) === 11 ? 1 : value(c)), 0);
    return low < total && total < 21 ? low + " / " + total : String(total);
  };
  // Every card of the shoe but those lying on the table, shuffled.
  const shuffled = out => {
    const left = new Uint8Array(52).fill(SHOE / 52);
    for (const card of out) left[card]--;
    const cards = [];
    left.forEach((n, card) => { for (; n > 0; n--) cards.push(card); });
    for (let i = cards.length - 1; i > 0; i--) {
      const j = BL.pokerRules.randomInt(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  };
  // Showing an ace or a ten, the dealer looks at the hole card before anyone plays, for PEEK_S.
  const PEEK_S = 1.2, peeks = up => value(up) >= 10;
  // The side bets, each as much as the table's minimum: on the player's first two cards being a pair, and on those two and
  // the dealer's first card making a poker hand. What each makes and pays to one, or null.
  const SIDES = Object.freeze(["Perfect Pairs", "21+3"]), HANDS = 4;
  const red = card => card >= 13 && card < 39;
  const pairs = (a, b) => a % 13 !== b % 13 ? null : a === b ? ["Perfect pair", 25] : red(a) === red(b) ? ["Coloured pair", 12] : ["Mixed pair", 6];
  const threes = (...cards) => {
    const [a, b, c] = cards.map(n => n % 13).sort((x, y) => x - y), flush = cards.every(n => Math.floor(n / 13) === Math.floor(cards[0] / 13));
    const straight = b === a + 1 && (c === b + 1 || a === 0 && c === 12);
    return a === c ? flush ? ["Suited trips", 100] : ["Three of a kind", 30] : straight ? flush ? ["Straight flush", 40] : ["Straight", 10] : flush ? ["Flush", 5] : null;
  };
  // A player's chips on the table still to be settled, everything a settled round paid them, and what they made of it.
  const sum = list => list.reduce((n, v) => n + v, 0);
  // (a seat from a server before side bets has none)
  const staked = p => p.wager + sum(p.sides || []) + sum([...p.hands, ...p.extras || []].map(h => h.bet));
  const paid = p => sum([...p.hands, ...p.extras || []].map(h => h.paid));
  // What of that was paid as each bet was decided, before the round's end: a casino settles a bust, a blackjack, a
  // surrender, the side bets and insurance on the spot (`settled`).
  const early = p => sum([...p.hands, ...p.extras || []].map(h => h.settled ? h.paid : 0));
  const natural = (p, h) => p.hands.length === 1 && h.cards.length === 2 && score(h.cards) === 21;
  const hand = bet => ({ cards: [], bet, done: false, outcome: "", paid: 0 });
  const create = (high = false) => {
    const defaults = high ? { ...DEFAULTS, min: HIGH_MINS[0], max: DEFAULTS.max * BL.pokerRules.HIGH_MULTIPLIER, stack: BL.pokerRules.HIGH_STACKS[0] } : DEFAULTS;
    let s = { seats: Array(SEATS).fill(null), dealer: [], deck: [], phase: "bets", round: 0, version: 0, turn: -1, part: 0, due: 0, called: false, rules: { ...defaults }, shoes: 0, cut: CUT, ready: 0 };
    const betLimit = max => high ? Math.min(max, HIGH_MAXS.at(-1)) : max;
    const touch = () => { s.version++; return true; };
    // A new shoe, its first card burned. The table can be bet on while it is shuffled.
    const newShoe = now => {
      s.deck = shuffled([]); s.deck.pop(); s.shoes++;
      s.cut = CUT + BL.pokerRules.randomInt(CUT_SPAN); s.ready = now ? now + Math.ceil(SHUFFLE_S * 1000) + 800 : 0;
    };
    const join = (index, name, bot, stack, now = 0) => {
      if (!Number.isInteger(index) || index < 0 || index >= SEATS || s.seats[index] || !Number.isSafeInteger(stack) || stack < 0) return false;
      s.seats[index] = { name, bot, stack, wager: 0, sides: [0, 0], hands: [], extras: [] };
      if (!bot && !s.deck.length) newShoe(now);
      return touch();
    };
    const occupied = p => inRound(s.phase,p);
    // A wager is still the player's own until the cards come out: standing up before the deal takes it back.
    const withdraw = index => {
      const p = s.seats[index];
      if (!p || s.phase !== "bets" || !staked(p)) return false;
      p.stack += staked(p); p.wager = 0; p.sides = [0, 0];
      if (!s.seats.some(q => q?.wager)) { s.called = false; s.due = 0; }
      return touch();
    };
    const leave = index => {
      if (!s.seats[index] || occupied(s.seats[index])) return false;
      s.seats[index] = null; return touch();
    };
    // A chair kept for someone whose page is gone, until `until` (ms, 0 once they are back): a round never waits on its bet.
    const hold = (index, until) => { s.seats[index].held = until; return touch(); };
    // The table's rules, changed only while nobody has chips down.
    const setRules = r => {
      if (s.phase !== "bets" || s.seats.some(p => p?.wager)) return false;
      const { min, max, stack, act, pace } = r;
      s.rules = { min, max: betLimit(max), stack, act, pace };
      for (const p of s.seats) if (p?.bot) p.stack = stack;
      return touch();
    };
    // Computer players up to `n`, whoever is between hands making way; one chair stays open for a person.
    const setBots = (n, name) => {
      const bots = () => s.seats.filter(p => p?.bot).length;
      for (let k = SEATS - 1; k >= 0 && bots() > n; k--) if (s.seats[BOT_SEATS[k]]?.bot) leave(BOT_SEATS[k]);
      for (const i of BOT_SEATS) if (bots() < n && s.seats.filter(p => !p).length > 1) join(i, name(i), true, s.rules.stack);
      return bots();
    };
    const bet = (index, amount, now, sides = [0, 0]) => {
      const p = s.seats[index];
      if (sides.some(n => n && n !== s.rules.min)) return false;
      if (!p || s.phase !== "bets" || !Number.isInteger(amount) || amount < s.rules.min || amount > s.rules.max || amount % 2 || p.stack + staked(p) < amount + sum(sides)) return false;
      if (!s.deck.length) newShoe(now);
      p.stack += staked(p) - amount - sum(sides); p.wager = amount; p.sides = sides.slice();
      // Everyone who can bet has: no reason to wait out the clock. A changed bet never puts the deal back.
      if (!s.called && s.seats.every(q => !q || q.bot || q.wager || q.held || q.stack < s.rules.min)) {
        s.called = true; s.due = Math.max(s.ready, Math.min(s.due || Infinity, now + DEAL_MS));
      } else if (!s.due) s.due = Math.max(s.ready, now + s.rules.pace * 1000);
      return touch();
    };
    // Should a table ever play past the cut card to the last one, the cards already played are shuffled to finish the round.
    const draw = cards => {
      if (!s.deck.length) s.deck = shuffled([...s.dealer, ...s.seats.flatMap(p => p ? p.hands.flatMap(h => h.cards) : [])]);
      cards.push(s.deck.pop());
    };
    const next = now => {
      for (let i = 0; i < SEATS; i++) {
        const p = s.seats[i];
        if (!p) continue;
        const k = p.hands.findIndex(h => !h.done);
        if (k >= 0) { s.turn = i; s.part = k; s.due = now + (p.bot ? 1050 : s.rules.act * 1000); return; }
      }
      // The hole card turns over. A dealer with nothing to draw settles there and then, so the result comes with the card.
      s.phase = "dealer"; s.turn = -1; s.part = 0;
      if (drawing()) s.due = now + 900; else settle(now);
    };
    // Whether the dealer draws again: under 17, with a hand still in play against them.
    const drawing = () => score(s.dealer) < 17 && s.seats.some(p => p && p.hands.some(h => !h.gave && !h.lost && score(h.cards) <= 21 && !(score(h.cards) === 21 && h.cards.length === 2 && p.hands.length === 1)));
    const settle = now => {
      const dealer = score(s.dealer), dealerNatural = dealer === 21 && s.dealer.length === 2;
      for (const p of s.seats) if (p) for (const h of p.hands) {
        if (h.settled) continue;
        const n = score(h.cards), natural = p.hands.length === 1 && h.cards.length === 2 && n === 21;
        let pay = 0, outcome = "Lose";
        if (h.lost) outcome = "Forfeit";
        else if (h.gave) { pay = h.bet / 2; outcome = "Surrender"; }
        else if (n > 21) outcome = "Bust";
        else if (natural && !dealerNatural) { pay = h.bet * 5 / 2; outcome = "Blackjack"; }
        else if (!dealerNatural && (dealer > 21 || n > dealer)) { pay = 2 * h.bet; outcome = "Win"; }
        else if (n === dealer && (!dealerNatural || natural)) { pay = h.bet; outcome = "Push"; }
        h.done = true; h.paid = pay; h.outcome = outcome;
      }
      for (const p of s.seats) if (p) p.stack += paid(p) - early(p);
      s.phase = "result"; s.turn = -1; s.due = now + RESULT_MS;
    };
    // The dealer has looked at the hole card: a blackjack ends the round, else the players play.
    const looked = now => {
      if (score(s.dealer) === 21) { settle(now); return; }
      s.phase = "players";
      for (const p of s.seats) if (p && p.hands.length) {
        const h = p.hands[0];
        h.done = score(h.cards) === 21;
        // The dealer has no blackjack: a player's is paid 3:2 now and its cards taken.
        if (natural(p, h) && !h.settled) decide(p, h, h.bet * 5 / 2, "Blackjack");
      }
      next(now);
    };
    const start = now => {
      s.dealer = []; s.signal = null; s.round++; s.phase = "players";
      for (const p of s.seats) if (p) { p.hands = p.wager ? [hand(p.wager)] : []; p.wager = 0; }
      for (let i = 0; i < 2; i++) {
        for (const p of s.seats) if (p && p.hands.length) draw(p.hands[0].cards);
        draw(s.dealer);
      }
      for (const p of s.seats) if (p) {
        const cards = p.hands[0]?.cards;
        p.extras = p.sides.flatMap((bet, k) => {
          if (!bet) return [];
          const made = k ? threes(...cards, s.dealer[0]) : pairs(...cards);
          return [{ kind: SIDES[k], bet, paid: made ? bet * (1 + made[1]) : 0, outcome: made ? made[0] : "Lose", settled: true }];
        });
        p.sides = [0, 0];
        // (the side bets are decided by the first cards: paid or taken as soon as they are out)
        p.stack += early(p);
      }
      // Give the opening pitches and the last card's flight their time before the first decision clock.
      const timing = BL.pokerRules.DEAL, recipients = 1 + s.seats.filter(p => p?.hands.length).length;
      const landed = now + Math.ceil(1000 * (2 * recipients * (timing.TAKE + timing.BEAT_HOLE) + timing.FLY + 3 * timing.FLY_M));
      s.dealt = landed;
      if (value(s.dealer[0]) !== 11) { looked(landed + (peeks(s.dealer[0]) ? PEEK_S * 1000 : 0)); return; }
      // An ace showing: insurance first (`insure`), every player answering at once, a computer player always declining. One
      // who can't afford it (half the bet) isn't asked, nor anyone without a hand; one with blackjack is offered even money.
      s.phase = "insurance"; s.turn = -1;
      for (const p of s.seats) if (p) p.insure = p.hands.length && !p.bot && (natural(p, p.hands[0]) || p.stack >= p.hands[0].bet / 2) ? null : false;
      s.due = s.seats.some(p => p && p.insure === null) ? landed + INSURE_MS : landed;
    };
    // A player's answer to insurance: half their bet on it (it pays 2 to 1 if the dealer has blackjack), or with a blackjack of
    // their own, even money, paid 1 to 1 at once. The window closes as soon as nobody is left to answer.
    const insure = (index, take, now) => {
      const p = s.seats[index];
      if (s.phase !== "insurance" || !p || p.insure !== null) return false;
      p.insure = !!take;
      const h = p.hands[0];
      if (take && natural(p, h)) decide(p, h, 2 * h.bet, "Even money");
      else if (take) { p.stack -= h.bet / 2; p.extras.push({ kind: "Insurance", bet: h.bet / 2, paid: 0, outcome: "" }); }
      if (!s.seats.some(q => q && q.insure === null)) s.due = Math.max(now, s.dealt || 0);
      return touch();
    };
    // A hand decided before the round's end: what it pays, to the stack at once.
    const decide = (p, h, pay, outcome) => { h.done = h.settled = true; h.paid = pay; h.outcome = outcome; p.stack += pay; };
    const legal = index => {
      if (s.phase !== "players" || s.turn !== index) return [];
      const p = s.seats[index], h = p.hands[s.part], actions = ["hit", "stand"];
      if (h.cards.length === 2 && p.stack >= h.bet) {
        actions.push("double");
        if (p.hands.length < HANDS && value(h.cards[0]) === value(h.cards[1])) actions.push("split");
      }
      if (h.cards.length === 2 && p.hands.length === 1) actions.push("surrender");
      return actions;
    };
    const act = (index, action, now, signal = true) => {
      if (!legal(index).includes(action)) return false;
      const p = s.seats[index], h = p.hands[s.part];
      if (action === "split") {
        // (`from`: the hand it was split from, for the dealer to move its card)
        const second = { ...hand(h.bet), from: s.part }, aces = value(h.cards[0]) === 11;
        p.stack -= h.bet; second.cards.push(h.cards.pop()); p.hands.push(second);
        for (const branch of [h, second]) { draw(branch.cards); branch.done = aces || score(branch.cards) >= 21; }
      } else if (action === "stand") h.done = true;
      // Surrender is settled on the spot, as a casino does: half the bet back to the stack now, the other half to the house.
      else if (action === "surrender") { h.gave = true; decide(p, h, h.bet / 2, "Surrender"); }
      else {
        if (action === "double") { p.stack -= h.bet; h.bet *= 2; h.doubled = true; }
        draw(h.cards); h.done = action === "double" || score(h.cards) >= 21;
        // Busted: the dealer takes the bet and the cards there and then.
        if (score(h.cards) > 21) decide(p, h, 0, "Bust");
      }
      if (signal && (action === "hit" || action === "stand")) {
        s.signal = { seq: s.version + 1, seat: index, action };
        now += SIGNAL_MS;
      }
      next(now); return touch();
    };
    // A player who walks away from a hand in play gives up every hand of theirs this round, side bets apart (already settled
    // on the deal): nothing is paid back on them. Whether there was a hand to give up.
    const playing = p => !!p && (s.phase === "players" || s.phase === "dealer" || s.phase === "insurance") && p.hands.length > 0;
    const forfeit = (index, now) => {
      const p = s.seats[index];
      if (!playing(p)) return false;
      for (const h of p.hands) if (!h.settled) { h.done = true; h.lost = true; }
      if (s.phase === "insurance" && p.insure === null) { p.insure = false; if (!s.seats.some(q => q && q.insure === null)) s.due = Math.max(now, s.dealt || 0); }
      if (s.phase === "players" && s.turn === index) next(now);
      return touch();
    };
    const step = now => {
      if (!s.due || now < s.due) return false;
      if (s.phase === "bets") {
        // Betting closed with nothing down: the table waits for the next bet.
        if (!s.seats.some(p => p?.wager)) { s.due = 0; return touch(); }
        start(now);
      }
      else if (s.phase === "insurance") {
        // Finish a round saved by an older host. The normal settlement path records any committed chips.
        // Insurance closes: the dealer looks under the ace, and the insurance bets are paid or taken there and then.
        const dealerNatural = score(s.dealer) === 21;
        for (const p of s.seats) if (p && p.insure === null) p.insure = false;
        for (const p of s.seats) if (p) for (const x of p.extras) if (x.kind === "Insurance" && !x.settled) {
          x.paid = dealerNatural ? 3 * x.bet : 0; x.outcome = dealerNatural ? "Pays 2 to 1" : "Lose"; x.settled = true; p.stack += x.paid;
        }
        looked(now + PEEK_S * 1000);
      } else if (s.phase === "players") {
        const p = s.seats[s.turn], h = p.hands[s.part], n = score(h.cards);
        return act(s.turn, p.bot && n < 17 && (n < 12 || value(s.dealer[0]) >= 7) ? "hit" : "stand", now, p.bot);
      } else if (s.phase === "dealer") {
        // (settling with the card that ends the dealer's hand, as at the hole card)
        if (drawing()) draw(s.dealer);
        if (drawing()) s.due = now + 850; else settle(now);
      } else {
        s.phase = "bets"; s.dealer = []; s.called = false;
        for (const p of s.seats) if (p) { p.hands = []; p.extras = []; }
        if (s.deck.length <= s.cut) newShoe(now);
        s.due = s.seats.some(p => p && !p.bot) ? Math.max(s.ready, now + s.rules.pace * 1000 - RESULT_MS) : 0;
      }
      return touch();
    };
    const botsBet = now => {
      let changed = false;
      if (s.phase === "bets") s.seats.forEach((p, i) => {
        if (p && p.bot && !p.wager) { if (p.stack < s.rules.min) p.stack = s.rules.stack; changed = bet(i, s.rules.min, now) || changed; }
      });
      return changed;
    };
    const credit = (i, n) => {
      if (!s.seats[i] || !Number.isSafeInteger(n) || n < 0) return false;
      s.seats[i].stack += n; return touch();
    };
    const snapshot = () => ({ version: s.version, round: s.round, phase: s.phase, turn: s.turn, part: s.part, due: s.due, dealt: s.dealt || 0, rules: { ...s.rules },
      signal: s.signal ? { ...s.signal } : null,
      // As anyone at the table sees it: which shoe this is, how full it stands, and whether its cut card is out.
      shoe: { n: s.shoes, left: s.deck.length || (s.shoes ? 0 : SHOE), last: s.shoes > 0 && s.deck.length <= s.cut },
      dealer: s.phase === "players" || s.phase === "insurance" ? [s.dealer[0], null] : s.dealer.slice(),
      seats: s.seats.map(p => p && { ...p, sides: p.sides.slice(), extras: p.extras.map(x => ({ ...x })), hands: p.hands.map(h => ({ ...h, cards: h.cards.slice() })) }),
      actions: s.turn < 0 ? [] : legal(s.turn) });
    return { join, leave, hold, withdraw, forfeit, setRules, setBots, bet, act, insure, step, botsBet, credit, snapshot, get state() { return s; },
      dump: () => structuredClone(s), restore: data => {
        s = { called: false, rules: { ...defaults }, shoes: 0, cut: CUT, ready: 0, ...structuredClone(data) };
        s.rules.max = betLimit(s.rules.max);
        s.seats = s.seats.map(p => p && { sides: [0, 0], extras: [], ...p });
        // (a round saved by a host from before insurance was offered again closes at once)
        if (s.phase === "insurance" && !s.seats.some(p => p && "insure" in p)) s.due = Math.min(s.due || Infinity, s.dealt || 1);
      } };
  };
  BL.blackjackRules = Object.freeze({ TABLES, SEATS, BUY, MINS, MAXS, HIGH_MINS, HIGH_MAXS, STACKS, ACTS, PACES, BOTS_MAX, DEFAULTS, validSetup, SHOE, RIFFLES, RIFFLE_S, PASS_S, SHUFFLE_S, PEEK_S, peeks, SIGNAL_MS, INSURE_MS, SIDES, HANDS, pairs, threes, staked, paid, fits, canTake, value, score, totalLabel, create });
})();
