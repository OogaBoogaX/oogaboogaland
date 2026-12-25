// One waterfront table per GameHost, sharing the poker cashier. Persist each pending bank operation
// before sending it. A recovered buy or cash uses the same sitting id and draw number.
//
// The first person to sit hosts the table, as at a poker table: they choose its bets, starting stack, clocks and computer
// players (`setup`) and nothing is bet, and no chips drawn, until they have (`awaiting`). A host who keeps others waiting
// SETUP_MS, or leaves, hands the table to whoever has sat longest; with nobody left it goes back to its defaults.
//
// A player whose page has been gone AWAY_MS keeps the chair HOLD_MS more (ten minutes in all), its ghost and the time left shown to everyone signed
// in (`held`): a hand in play plays out on its clocks, no round waits on their bet, and a host so gone hands the table on.
// Their page back, they play on; not back in time, they are stood up and paid. With no chips of theirs on the table, as
// before its rules are chosen, the chair is let go at once.
import "../../../src/js/poker-rules.js";
import "../../../src/js/blackjack-rules.js";
import { BIG, IDLE_MS, LINE, run } from "./poker-bank.js";

const R = globalThis.BL.blackjackRules;
const venues = Array.from({ length: R.TABLES }, (_, i) => `blackjack-${i + 1}`);
const moves = new Set(["hit", "stand", "double", "split", "surrender"]);
const sittingToken = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const parse = (m, high = false) => {
  if (!m || typeof m.t !== "string") return false;
  if (m.t === "sit") {
    if (!Number.isInteger(m.seat) || m.seat < 0 || m.seat >= R.SEATS) return null;
    if (m.open === undefined) return { t: m.t, seat: m.seat };
    if (m.open !== true || m.friend !== 0 && (typeof m.friend !== "string" || !sittingToken.test(m.friend)) || typeof m.pair !== "boolean") return null;
    return { t: m.t, seat: m.seat, open: true, friend: m.friend, pair: m.pair };
  }
  if (m.t === "leave") return m.forfeit === true ? { t: m.t, forfeit: true } : { t: m.t };
  if (m.t === "refill") return { t: m.t };
  if (m.t === "setup") return R.validSetup(m, high) ? { t: m.t, min: m.min, max: m.max, stack: m.stack, act: m.act, pace: m.pace, bots: m.bots } : null;
  if (!Number.isSafeInteger(m.v) || m.v < 0) return null;
  const mins = high ? R.HIGH_MINS : R.MINS, maxs = high ? R.HIGH_MAXS : R.MAXS;
  if (m.t === "bet" && Number.isInteger(m.n) && m.n >= mins[0] && m.n <= maxs.at(-1) && !(m.n % 2)) {
    if (m.round !== undefined && (!Number.isSafeInteger(m.round) || m.round < 0)) return null;
    const sides = m.sides === undefined ? [0, 0] : m.sides;
    if (!Array.isArray(sides) || sides.length !== R.SIDES.length || !sides.every(n => n === 0 || mins.includes(n))) return null;
    return { t: m.t, n: m.n, v: m.v, round: m.round, sides };
  }
  if (m.t === "insure") return typeof m.take === "boolean" ? { t: m.t, take: m.take, v: m.v } : null;
  return m.t === "act" && moves.has(m.a) ? { t: m.t, a: m.a, v: m.v } : null;
};

const SETUP_MS = 60000, BOTS = 2;
export const AWAY_MS = 30000, HOLD_MS = 600000 - AWAY_MS;
const botName = i => "Ooga " + (i + 1);
const create = (now, env, name) => {
  const venue = name, game = R.create(/^blackjack:hr-b/.test(name)), people = new Map(), writes = new Map();
  const online = new Set(), queued = [];
  game.setBots(BOTS, botName);
  // `want`: rules chosen while a round plays, for when it is over.
  let setup = { host: 0, awaiting: false, due: 0, bots: BOTS, want: null };
  // Last settled stack also survives expiry of the hand. A stale hand is void and pays that stack back.
  const keep = q => writes.set(q.id, { sid: q.sid, op: q.op, done: q.done, stack: q.kept, ends: q.ends, job: q.job });
  // (`ends`: what the seat held as each round ended that the database has not heard of, poker-bank.js)
  const stackOf = () => (setup.want || game.state.rules).stack;
  const job = (q, t) => {
    const data = { t, id: q.id, venue, sid: q.sid, op: q.op, ...(q.ends.length ? { ends: q.ends } : null) };
    if (t === "buy") Object.assign(data, { hold: q.kept, want: Math.max(0, stackOf() - q.kept) });
    if (t === "cash") Object.assign(data, { stack: q.kept, op: q.done });
    q.job = data; keep(q); queued.push(data);
  };
  // What a seat holds between rounds: told as each ends, and every IDLE_MS with none, until the player has unlocked BIG.
  const tell = (q, at) => {
    q.kept = game.state.seats[q.seat].stack; q.ends = [...q.ends, [at, q.kept]].slice(-LINE); q.tell = q.big ? 0 : at + IDLE_MS; keep(q);
    queued.push({ t: "hold", venue, id: q.id, sid: q.sid, op: q.done, hold: q.kept, ends: q.ends });
  };
  const cash = (q, at) => {
    if (q.job) return;
    if (q.seat >= 0) {
      game.withdraw(q.seat);
      const stack = game.state.seats[q.seat].stack;
      if (!game.leave(q.seat)) return;
      q.kept = stack; q.seat = -1;
    }
    job(q, "cash"); rehost(at);
  };
  const seated = q => q.seat >= 0 && !q.leaving, heldFor = q => q.seat >= 0 && game.state.seats[q.seat].held || 0;
  // Whether a player's chair is held for them once their page is gone: the game is on, with chips of theirs in it.
  const keeps = q => !setup.awaiting && seated(q) && game.state.seats[q.seat].stack + R.staked(game.state.seats[q.seat]) > 0;
  // When something is due for a player whose page is gone (`away`, AWAY_MS on): their chair is held from then, and let go
  // HOLD_MS later. With nobody here to see it held, only the letting go wakes the table.
  const goneAt = q => heldFor(q) || q.away + (keeps(q) && !online.size ? HOLD_MS : 0);
  const apply = () => {
    if (!setup.want || !game.setRules(setup.want)) return false;
    setup.bots = game.setBots(setup.want.bots, botName); setup.want = null; return true;
  };
  // Someone seated other than the host, waiting on their choice.
  const waiting = () => setup.awaiting ? [...people.values()].find(q => q.id !== setup.host && seated(q) && !q.away) : null;
  const rehost = at => {
    const host = people.get(setup.host);
    if (setup.host && !(host && seated(host) && !(heldFor(host) && [...people.values()].some(q => seated(q) && !q.away)))) {
      const next = [...people.values()].find(q => seated(q) && !heldFor(q)) || [...people.values()].find(seated);
      if (next) setup.host = next.id;
      else setup = { host: 0, awaiting: false, due: 0, bots: BOTS, want: { ...R.DEFAULTS, bots: BOTS } };
      setup.due = waiting() ? at + SETUP_MS : 0;
    }
    apply();
  };
  // A chair taken by `p`: an account already here keeps its seat, and one whose last sitting is still being paid in has it after.
  const take = (p, m, at) => {
    const q = people.get(p.id);
    if (q) {
      if (q.seat < 0) q.again = { ...m, login: p.login, display: p.display };
      else if (q.leaving) { q.leaving = false; q.away = 0; if (!setup.host) { setup.host = q.id; setup.want = null; } }
      return;
    }
    if (m.open && !R.fits(namedView().seats, m.seat, m.friend, m.pair)) return;
    const occupant = game.state.seats[m.seat];
    if (occupant && (!occupant.bot || !game.leave(m.seat))) return;
    if (occupant) setup.bots--;
    if (!game.join(m.seat, String(p.display || p.login).slice(0, 32), false, 0, at)) return;
    const mine = { id: p.id, login: p.login, seat: m.seat, token: crypto.randomUUID(), sid: crypto.randomUUID(), op: 1, done: 0, kept: 0, ends: [], rest: -1, afar: 0, given: -1, own: -1, full: 0, elsewhere: false, job: null, away: 0, leaving: false, big: false, tell: at + IDLE_MS };
    people.set(p.id, mine);
    if (!setup.host) Object.assign(setup, { host: p.id, awaiting: true, due: 0 });
    // Until the rules are chosen only the player's total is read.
    job(mine, setup.awaiting ? "read" : "buy");
    if (!setup.due && waiting()) setup.due = at + SETUP_MS;
  };
  const release = (q, at) => {
    q.leaving = true;
    if (game.state.turn === q.seat && q.seat >= 0) game.act(q.seat, "stand", at, false);
    cash(q, at);
  };
  const recover = (id, kept) => {
    if (!kept?.sid || people.has(id)) return false;
    const q = { id, sid: kept.sid, op: kept.op, done: kept.done, kept: kept.stack, ends: kept.ends || [], seat: -1, away: 0, leaving: true, job: null };
    people.set(id, q);
    // cash() includes an unacknowledged buy if D1 applied it before the object stopped.
    job(q, "cash"); return true;
  };
  const due = () => {
    let next = Math.min(game.state.due || Infinity, setup.due || Infinity);
    for (const q of people.values()) if (q.away && !q.leaving) next = Math.min(next, goneAt(q));
    return Number.isFinite(next) ? next : 0;
  };
  const changed = (before, at) => {
    const settled = before !== "result" && game.state.phase === "result";
    for (const q of people.values()) {
      if (q.seat < 0 || q.job) continue;
      if (settled) tell(q, at);
      if (q.leaving) {
        if (game.state.turn === q.seat) game.state.due = Math.min(game.state.due, at + 300);
        cash(q, at);
      }
    }
    apply();
  };
  // What a player could still bring here: their own chips off the tables, and free ones up to their total (-1 not yet known).
  const purse = q => {
    if (!q || !(q.own >= 0)) return -1;
    const p = game.state.seats[q.seat], held = p ? p.stack + R.staked(p) : 0;
    return q.own + (q.elsewhere ? 0 : Math.max(0, q.full - q.own - held));
  };
  const publicView = () => {
    const state = game.snapshot();
    state.seats.forEach((p, i) => { if (p && !p.bot) { p.name = "Player " + (i+1); delete p.held; } });
    return state;
  };
  const namedView = () => {
    const state = game.snapshot();
    for (const q of people.values()) if (q.seat >= 0 && state.seats[q.seat]) {
      state.seats[q.seat].person = q.token;
      if (q.login) state.seats[q.seat].login = q.login;
    }
    return state;
  };
  return {
    join(p, at, kept) { online.add(p.id); recover(p.id, kept); const q = people.get(p.id); if (q) { q.away = 0; q.login = p.login; if (heldFor(q)) { game.hold(q.seat, 0); return true; } } },
    leave(p, at) { online.delete(p.id); const q = people.get(p.id); if (q) q.away = at + AWAY_MS; },
    message(p, m, at) {
      if (p.watcher) return false;
      const q = people.get(p.id), before = game.state.phase;
      if (m.t === "sit") { take(p, m, at); return true; }
      if (!q || q.seat < 0) return false;
      // (standing up from a hand in play, once the player has agreed to, forfeits it; a dropped connection never does)
      // (each of these may end a round: a stand on the last turn against a dealer with nothing to draw settles it at once)
      if (m.t === "leave") { if (m.forfeit) game.forfeit(q.seat, at); release(q, at); changed(before, at); return true; }
      if (m.t === "setup") {
        if (setup.host !== q.id || q.leaving) return true;
        setup.want = m;
        if (!setup.awaiting) { apply(); return true; }
        apply(); setup.awaiting = false; setup.due = 0;
        // (a total still being read is followed by the draw: `ran`)
        for (const k of people.values()) if (seated(k) && !k.job) job(k, "buy");
        return true;
      }
      if (q.leaving || q.job || setup.awaiting) return true;
      if (m.t === "refill" && before === "bets" && !game.state.seats[q.seat].wager && q.kept < stackOf()) { q.op++; job(q, "buy"); }
      else if (m.t === "bet") {
        // Another seat can wager from the same snapshot. Only amendments need the latest revision.
        const first = !game.state.seats[q.seat].wager && m.round === game.state.round && m.v <= game.state.version;
        if ((first || m.v === game.state.version) && game.bet(q.seat, m.n, at, m.sides)) game.botsBet(at);
      }
      else if (m.t === "act" && m.v === game.state.version) game.act(q.seat, m.a, at);
      // (answered by everyone at once, so it never waits on the latest revision)
      else if (m.t === "insure") game.insure(q.seat, m.take, at);
      changed(before, at); return true;
    },
    step(at) {
      const before = game.state.phase;
      let moved = game.step(at);
      for (const q of people.values()) if (q.away && at >= q.away && !q.leaving) {
        if (!keeps(q) || at >= q.away + HOLD_MS) release(q, at);
        else if (!heldFor(q)) { game.hold(q.seat, q.away + HOLD_MS); rehost(at); }
        else continue;
        moved = true;
      }
      if (setup.due && at >= setup.due) {
        const next = waiting();
        if (next) setup.host = next.id;
        setup.due = next && waiting() ? at + SETUP_MS : 0; moved = true;
      }
      for (const q of people.values()) if (q.tell && at >= q.tell) {
        const idle = q.seat >= 0 && !q.job && !q.leaving && game.state.phase === "bets" && !game.state.seats[q.seat].wager;
        if (idle) tell(q, at); else q.tell = q.seat >= 0 ? at + IDLE_MS : 0;
        moved = true;
      }
      if (moved) changed(before, at);
      return moved;
    },
    running: () => online.size > 0 && !!due(), 
    // (an idle seat is told of by the alarm, never a running table)
    wakeAt() { let next = due() || Infinity; for (const q of people.values()) if (q.tell) next = Math.min(next, q.tell); return next < Infinity ? next : 0; },
    motion: () => false,
    /** Until when (ms) account `id`'s chair is kept with their page gone, 0 for none. */
    seatKept(id) { const q = people.get(id); return !q || !keeps(q) ? 0 : heldFor(q) || (q.away || Date.now() + AWAY_MS) + HOLD_MS; },
    ownedStack(id,sid){
      const q=people.get(id);
      if(!q || q.sid!==sid || q.job || q.seat<0)return null;
      return game.state.seats[q.seat]?.stack ?? null;
    },
    stateFor(p) {
      const q = people.get(p.id), state = p.watcher ? publicView() : namedView();
      return { game: state, seat: q?.seat ?? -1, rest: q?.rest ?? -1, afar: q?.afar || 0, given: q?.given ?? -1, purse: purse(q), pending: !!q?.job, leaving: !!q?.leaving,
        setup: { host: !!q && setup.host === q.id, awaiting: setup.awaiting, waiting: !!waiting(), bots: setup.bots, next: !!setup.want, ...game.state.rules } };
    },
    summary: (_at, named) => named ? namedView() : publicView(),
    save: () => people.size ? { game: game.dump(), people: [...people.values()], setup } : null,
    restore(data, at) {
      game.restore(data.game);
      // (a record from before tables had hosts: its game goes on, hosted by whoever has sat longest)
      setup = data.setup || { host: data.people.find(q => q.seat >= 0)?.id || 0, awaiting: false, due: 0, bots: BOTS, want: null };
      for (const q of data.people) { q.token ||= crypto.randomUUID(); q.ends ||= []; q.away ||= at + AWAY_MS; q.tell ??= at + IDLE_MS; people.set(q.id, q); if (q.job) queued.push(q.job); }
    },
    accountWrites() { const out = [...writes]; writes.clear(); return out; },
    jobs: () => queued.splice(0),
    ran(j, result, at) {
      const q = people.get(j.id), before = game.state.phase;
      if (q && q.sid === j.sid && result && j.ends) { q.ends = q.ends.filter(([time]) => time > j.ends.at(-1)[0]); keep(q); }
      if (q && q.sid === j.sid && result && result.full >= BIG) { q.big = true; q.tell = 0; }
      // (a round's end tells of it too, so chips that came home from another table are known of here)
      if (q && q.sid === j.sid && result) Object.assign(q, { rest: result.chips + result.out, afar: result.out, given: result.given, own: result.chips, full: result.full, elsewhere: result.away });
      if (j.t === "hold" || !q || q.sid !== j.sid || q.job?.t !== j.t || q.op !== j.op && j.t !== "cash") return false;
      q.job = null;
      if (j.t === "cash") {
        people.delete(q.id); writes.set(q.id, null);
        if (q.again && online.has(q.id)) take({ ...q.again, id: q.id }, q.again, at);
      }
      else if (j.t === "read") {
        keep(q);
        if (q.leaving) { release(q, at); changed(before, at); } else if (!setup.awaiting && q.seat >= 0) job(q, "buy");
      }
      else {
        q.done = j.op;
        if (result && q.seat >= 0) { game.credit(q.seat, result.got); q.kept = game.state.seats[q.seat].stack; }
        keep(q); if (q.leaving) { release(q, at); changed(before, at); }
      }
      return true;
    },
    owes: recover,
    forget(id, at) {
      const q = people.get(id), before = game.state.phase;
      if (!q) return false;
      if (q.seat >= 0) {
        const p = game.state.seats[q.seat]; p.name = "Departed Ooga"; p.bot = true;
        if (!game.leave(q.seat) && game.state.turn === q.seat) game.act(q.seat, "stand", at, false);
      }
      people.delete(id); writes.set(id, null); rehost(at); changed(before, at); return true;
    }
  };
};
export const blackjack = { id: "blackjack", version: 1, code: 5, publicVenues:venues, venues:[...venues,"blackjack-5","blackjack-6","blackjack-7","hr-b1","hr-b2"], retiredVenues:["hr-b3","hr-b4"], tickMs: 500, stateEvery: 40,
  watchers: true, accounts: true, lobby: true, durable: true, limits: { sockets: 48, watchers: 24, chars: 120 },
  buckets: { table: { rate: 4, burst: 8 } }, bucketOf: () => "table", parse, create,
  run: (env, job) => run(env.DB, job) };
