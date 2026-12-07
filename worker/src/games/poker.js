// Ember Den's live tables as the server runs them (#962), hosted by game-host.js as kind "poker" with one venue a table
// ("table-1" on), so each table is a Durable Object of its own. It runs the page's own Hold'em rules
// (src/js/poker-rules.js) and seats the practice tables' NPCs where a practice table seats them (src/js/poker-carry.js
// `preseat`), so a page that walks up to a table and goes live sees the same chairs filled. The server deals: the rules
// shuffle with crypto.getRandomValues (`shuffledDeck`); the deck is kept only in this object's own storage (`save`), never
// sent to a page.
//
// Who sees what: every page gets its own state (`stateFor`), the rules' snapshot as its seat sees it. A player gets their
// own hole cards and nobody else's; a watcher (signed out, or signed in and standing) gets every hole card face down.
// Names: the rules know a person only by a seat label ("Player 3", `label`), which is all a signed-out watcher and the
// public lobby ever see; a signed-in page has the players' display names and logins (as the room gives it) laid over the labels (`named`). No page gets
// another person's account id: a person's seat id (`u<id>`) goes only to that person, everyone else gets `seat-<n>`.
// Cards turn up only when the rules make them public: the board as it is dealt, the contenders' hands at a showdown.
// Nothing here logs or reports a card (only the table's own record in storage holds them, `save`), and an NPC's think
// time (which would hint at its decision) is never sent.
//
// The table's rules (`setup`): the first person to sit at a table nobody sits at hosts it and chooses its blinds (one of
// the rules' BLINDS), its action clock (ACT_CHOICES seconds) and how many NPCs play (0 to the carry's NPC_MAX), with
// `setup { blinds, act, bots, stack }` (`stack` the starting stack, one of the rules' STACKS: the most a person sits down
// with or tops up to, and what the host's NPCs bring); the blinds and NPCs change between hands, the clock from the next turn. Until someone
// hosts, the table keeps the practice tables' NPCs (`preseat`) and deals nothing: a table of NPCs alone is played by each
// page for itself (poker-live.js), so it costs the object nothing. The first host's table deals only once they have
// chosen its rules (`setup.awaiting`), however long that takes; others may sit meanwhile, and a host gone AWAY_MS while
// choosing hands the choice to the person seated longest, as does one who leaves others waiting (`passChoice`). A host who stands hands the table to the person seated
// longest; with nobody left the table goes back to its defaults. A table whose host sent its NPCs away deals only once
// two people are funded: the rules refuse to start with fewer, and the host tries again HAND_GAP_MS on.
// `pace` is the time between hands (the rules' PACES); `deal`, from DEAL_NOW of the players, deals the next one now.
// `style { style }` (or `sit`'s `style`) is a person's chip stacking style, shown on their seat at once: it is laid over
// the rules' snapshot (`stateFor`), never put in the rules, so it bumps no version and voids no move in flight.
//
// A page sends `sit { seat }` (signed in only; an empty chair at once, a hand under way or not, as is an NPC's who is out of
// the hand; one playing it, at the next one's start), `stand` (at once unless dealt into the hand under way, else at the next hand's
// start, its remaining turns checked or folded at once, until a `sit` takes it back), `refill` (back to the table's starting stack between hands) and `act { a, n, h, v }` (fold, check, call, or raise to `n`, in hand
// `h`, chosen at the table's version `v`). An act whose version is not the table's now is refused, so a repeated tap or a
// late message never plays a later turn (the seat that closes a street often opens the next); the page hears a refusal
// as the state again with `you.ack` set to that version, and holds its buttons until then. One token bucket, POKER.
//
// Presentation (poker-play.js): each state carries `play`, the hand's public events (deal, burns, board, folds, reveals,
// result, collect, shuffle) with their ids and the server times they start and end at, the page's own timings. A turn's
// clock opens only once the cards dealt for it are down, so nobody spends decision time on the dealer's; the timeline is
// kept with the hand, so a page that comes late, or back after a restart, gets the same one.
//
// Time (#959 part 12): every turn has an action clock (ACTION_MS) and, behind it, the player's time bank (BANK_MS,
// carried between hands, BANK_REFILL_MS back every BANK_EVERY hands), drawn on only if their page is connected when the
// action clock runs out. A clock that runs out checks if it may, else folds. An NPC decides at its turn's start with the rules' `botAction`, which reads only its own seat's view, and
// acts after a think time drawn for the spot, always inside its action clock. Hands come HAND_GAP_MS apart. All of it
// runs only while a page follows the table (`running`). With nobody connected the host keeps no timer. A hand with
// nobody but NPCs dealt in sleeps where it stood, and its clocks carry on from there when someone comes back. A hand a
// person is dealt into keeps its absolute deadlines: the host wakes on an alarm as each comes due (`wakeAt`), the
// disconnected people's clocks check or fold for them and the NPCs act, until the hand ends; then nothing is due and no
// alarm is set. A page that comes back finds the clocks where they would have been.
//
// Chips: free, one total a player, kept in the Worker's database (poker-bank.js) between sessions and across tables. The
// server alone counts them: a page only says how many it would like to sit with. A seat starts empty and draws from the
// total (`draw`); standing pays the seat's chips back (`pay`). Both are jobs the host runs in order (`jobs`, `ran`), so a
// draw is seated only once the database has made it. A sitting (`sid`) numbers its draws (`op`), so one asked for twice, by
// a table that restarted, gives its chips once. Free chips only ever bring a total up to poker-bank.js FREE,
// or, for a player who has had BIG of them, to BIG (`full`).
// While a person is seated the account's record here (`account:<id>`, `{ sid, op, stack, owed }`) says what the seat owes,
// written at every draw and every hand's end, and which earlier sittings are not paid in yet, until the database has them
// (`owes` settles any left behind), and the
// table keeps its own record (`save`): the rules' whole state (deck, position in it, board, bets, accepted actions), the
// people, and the open turn's clock with an NPC's decision, so a restarted object carries on with the same hand, neither
// replaying nor losing a decision. The kind is `durable`: the host writes the record and the accounts' records in one
// storage put, confirmed before the state goes out, so a hand's settlement lands whole or not at all (a failed write
// resets the object to its last record, from which the hand goes on). A hand is lost only when its record is older than
// the host's RESUME_MS when the object starts again, which the wakes above make unlikely; it is then void, its players'
// records holding their stacks from before it. An NPC-only table keeps no record. `forget` drops an account's seat and its
// record (DELETE /api/me). A player whose page has gone stands at a hand's start once it has been gone AWAY_MS (with
// nobody left at the table, an alarm stands them EMPTY_MS on, so their chips are free for another table), as one whose account is
// deleted does, and the chair stays open: no NPC takes a chair a player has left.
//
// Sitting out: `sitout` and `back`. Between hands either applies at once; during a hand it is a wish (`out`: 1 to sit
// out, 2 to come back) applied as the next hand starts, so the rules' version, and with it the clock of the turn under
// way, never moves for it; asking again takes the wish back. A seat sitting out is dealt nothing, and the blinds passing
// over it are owed (the rules' `owe`), posted when it comes back. One sitting out SIT_OUT_MS stands as the next hand
// starts, its chair empty and its chips kept (`outAt`, sent as `you.releaseAt`).
//
// Watching from a chair: a sit takes the chair alone (`look`), with no chips and nothing dealt or owed, until `plan { plan:
// post | wait, chips }` (or `refill`, or `back`) draws the chips asked for and joins the game by that plan. A host's come as
// they choose the table's rules, up to its starting stack. (A `sit { post | wait }`, an older page's, draws at once.) One who never does is let go SIT_OUT_MS after sitting, as any seat sitting out is; one
// whose page has gone AWAY_MS leaves the chair empty. A chair asked for is the only one ever given.
//
// Claiming an NPC's chair: a `sit` in one still playing its hand at a table someone hosts claims it (`pending`), for that
// player alone, and the table says so (`claimed`, their name). The NPC plays its hand out, and the moment it folds, or its
// hand's result has been seen, it goes, its stack with it, and the chair is theirs (`seatClaims`); until then they watch. A
// player who sits in an NPC's chair leaves the table one NPC fewer, so nobody takes its place until the host adds one. A table
// nobody hosts keeps its NPCs (each page plays those for itself); the first person to sit there, in any of its chairs, ends
// their hand and hosts.
import "../../../src/js/math.js";
import "../../../src/js/poker-rules.js";
import "../../../src/js/poker-carry.js";
import "../../../src/js/poker-proof.js";
import { createPlay } from "./poker-play.js";
import { BIG, FREE, run, IDLE_MS, LINE } from "./poker-bank.js";
import { createBlind, parseBlind } from "./poker-blind.js";

const RULES = globalThis.BL.pokerRules, CARRY = globalThis.BL.pokerCarry, PROOF = globalThis.BL.pokerProof;
/** The floor's tables: the rules' one count of them (poker-rules.js `TABLES`). */
export const TABLE_COUNT = RULES.TABLES;
export const VENUES = Object.freeze(Array.from({ length: TABLE_COUNT }, (_, i) => `table-${i + 1}`));
const SEATS = RULES.SEATS, BUY_IN = RULES.BUY_IN, MAX_STACK = 1000000000;
export const TICK_MS = 500, ACTION_MS = 15000, BANK_MS = 30000, BANK_REFILL_MS = 5000, BANK_EVERY = 5;
export const HAND_GAP_MS = RULES.PACES[0] * 1000, FIRST_DEAL_MS = 2000, AWAY_MS = 30000, SIT_OUT_MS = 600000, EMPTY_MS = 120000, SETUP_MS = 60000, DEBTS = 4;
// An NPC's think time by the spot, ms (#959): an easy fold or check, a call, and a raise, an all in or a river call;
// now and then a tank on a big spot. Every range ends inside ACTION_MS, so no NPC ever times out.
const THINK_EASY = [400, 1200], THINK_CALL = [800, 2000], THINK_BIG = [1600, 4000], TANK = [4000, 5800], TANK_CHANCE = 0.08;
const ACTIONS = new Set(["fold", "check", "call", "raise"]);
/** The action clocks a table's host may choose, seconds; the default is ACTION_MS's. */
export const ACT_CHOICES = Object.freeze([10, 15, 20, 30, 45]);
const ACT_DEFAULT = ACTION_MS / 1000;
const styleOf = (v) => Number.isInteger(v) && v >= 0 && v < RULES.STYLES ? v : -1;
// Verifiable dealing (#962, docs/poker-verifiable-deal.md), only for a hand two or more people would be dealt into.
// From PROOF_LEAD before the deal the table lays its cards out (poker-proof.js `lay`) and publishes the hash of their
// fingerprints; each seated person's connected page commits to a seed (`seed`) within COMMIT_MS, or passes while its
// tab is hidden, then reveals it (`reveal`) within REVEAL_MS; the seeds set the deal order. A commitment that comes late
// is left out. A reveal that never comes, or does not match, throws the hand away before anything is dealt (a misdeal),
// since carrying on without it would let the table choose between deals it can already see; so does a deal no
// commitment came for while someone was asked. A seat whose seed caused a misdeal is not asked again for PAUSE_HANDS
// hands, doubling with every repeat (at most PAUSE_MAX), and plays on meanwhile. Each hand's public record (the
// fingerprints, the seeds, every card opened with its salt) is kept HAND_KEEP_MS, at most HANDS_KEPT a table; each
// misdeal or void hand, MISDEAL_KEEP_MS, at most MISDEALS_KEPT, under a reason from REASONS alone (game-host.js `kept`).
export const COMMIT_MS = 3000, REVEAL_MS = 3000, PROOF_LEAD = COMMIT_MS + REVEAL_MS, PAUSE_HANDS = 3, PAUSE_MAX = 96;
export const HAND_KEEP_MS = 86400000, HANDS_KEPT = 500, MISDEAL_KEEP_MS = 30 * 86400000, MISDEALS_KEPT = 1000;
export const REASONS = Object.freeze(["reveal-missing", "reveal-invalid", "no-seeds", "restored-stale", "save-failed", "deploy", "blind-missing", "blind-proof", "roster-changed"]);
// The experimental encrypted tables (by index). A modified table can still induce disclosure through unsigned
// game state; see poker-blind-deal.md. The environment opts in to new blind hands with POKER_BLIND_DEAL.
export const BLIND_TABLES = Object.freeze([6, 7]);
// How many clean hands wear one setup miss away (`blindMisses`, whose sit-outs double).
export const BLIND_CLEAN = 10;
/** A moment in a kept key: fixed width, so keys sort by time. */
export const stamp = (at) => String(Math.max(0, Math.floor(at))).padStart(15, "0");
// No seat asked for (`pending`), and any seat.
const NONE = -2, ANY = -1;

/** A page's message as a table reads it: false for one that is not a message at all, null for one to ignore. */
const parse = (m) => {
  if (!m || typeof m !== "object" || Array.isArray(m) || typeof m.t !== "string") return false;
  // A sit may say whether to post the big blind or wait for it (poker-rules.js `PLANS`); `plan` changes that while waiting.
  if (m.t === "sit") return { t: "sit", seat: Number.isInteger(m.seat) && m.seat >= 0 && m.seat < SEATS ? m.seat : ANY, plan: m.plan === "wait" || m.plan === "look" ? m.plan : "post", style: styleOf(m.style) };
  if (m.t === "style") { const style = styleOf(m.style); return style < 0 ? null : { t: "style", style }; }
  if (m.t === "setup") {
    if (!Number.isInteger(m.blinds) || m.blinds < 0 || m.blinds >= RULES.BLINDS.length || !ACT_CHOICES.includes(m.act)
      || !Number.isInteger(m.bots) || m.bots < 0 || m.bots > CARRY.NPC_MAX) return null;
    if (!RULES.STACKS.includes(m.stack)) return null;
    // (`pace`, the time between hands, one of the rules' PACES; an older page names none and leaves it)
    return { t: "setup", blinds: m.blinds, act: m.act, bots: m.bots, stack: m.stack, ...(Number.isInteger(m.pace) && m.pace >= 0 && m.pace < RULES.PACES.length ? { pace: m.pace } : null) };
  }
  if (m.t === "plan") return m.plan === "post" || m.plan === "wait" ? { t: "plan", plan: m.plan, chips: Number.isSafeInteger(m.chips) && m.chips > 0 && m.chips <= MAX_STACK ? m.chips : 0 } : null;
  if (m.t === "balance" || m.t === "stand" || m.t === "refill" || m.t === "sitout" || m.t === "back" || m.t === "show" || m.t === "deal") return { t: m.t };
  if (m.t.startsWith("bl-")) return parseBlind(m);
  // A seed's commitment (null: the page passes, its tab hidden) and its reveal, for the hand laid out under nonce `n`.
  if (m.t === "seed") return PROOF.isHex(m.n, PROOF.NONCE) && (m.c === null || PROOF.isHex(m.c, PROOF.HASH)) ? { t: "seed", n: m.n, c: m.c } : null;
  if (m.t === "reveal") return PROOF.isHex(m.n, PROOF.NONCE) && PROOF.isHex(m.s, PROOF.SEED) ? { t: "reveal", n: m.n, s: m.s } : null;
  if (m.t === "act") {
    if (!ACTIONS.has(m.a) || !Number.isSafeInteger(m.h) || m.h < 1 || !Number.isSafeInteger(m.v) || m.v < 0) return null;
    if (m.a === "raise" && !(Number.isSafeInteger(m.n) && m.n > 0 && m.n <= MAX_STACK)) return null;
    return { t: "act", a: m.a, n: m.a === "raise" ? m.n : 0, h: m.h, v: m.v };
  }
  return null;
};

/** Whether an account's record is a sitting's, with chips the database may be owed (one from before it kept them is not). */
const isSitting = (kept) => !!kept && typeof kept.sid === "string" && !!kept.sid && Number.isSafeInteger(kept.stack) && kept.stack >= 0 && kept.stack <= MAX_STACK && Number.isSafeInteger(kept.op);
const within = (range) => range[0] + Math.random() * (range[1] - range[0]);
/** A person's name in the rules and wherever a signed-out page looks: their seat's label. */
const label = (at) => `Player ${at + 1}`;
const PERSON = ["id", "seatId", "name", "connected", "awayAt", "stack", "bank", "hands", "standing", "forgotten", "pending", "ack", "plan", "style", "since", "out", "outAt", "look",
  "sid", "op", "done", "want", "due", "purse", "away", "rest", "full", "ends", "given", "seedPause", "seedMisses", "blindOut", "blindMisses", "blindSkip", "blindClean"];

const create = (now, env, name = "", host = null) => {
  const venue = String(name).split(":")[1], index = Math.max(0, VENUES.indexOf(venue));
  // With racks: chips of a person's own that do not fit on the felt under TABLE_MAX wait beside it (poker-rules.js).
  const proofsEnabled = env?.POKER_DEAL_PROOF === "1";
  const blindEnabled = env?.POKER_BLIND_DEAL === "1" && BLIND_TABLES.includes(index);
  const rules = RULES.create({ racks: true, draw: true });
  CARRY.preseat(rules, index);
  // Account id → { id, seatId, name, connected, awayAt, stack (while standing), bank, hands, standing, forgotten, pending }.
  const people = new Map(), watchers = new Set();
  const publicBlind = msg => ({ ...msg, e: msg.e.map(e => { if (e.k !== "key") return e; const { login, id, ids, ...key } = e; return key; }) });
  // Account id → its record to write (null to drop it), taken by the host (`accountWrites`), and the changes to players'
  // chips for it to run (`jobs`).
  const writes = new Map();
  let queue = [];
  // What each account's record says: the seat they hold now as last kept (`held`), and every sitting here not paid in yet,
  // oldest first (`debts`), each `{ sid, op, stack }`. Both go with the table's record, so a restart pays in the same order.
  const held = new Map(), debts = new Map();
  const recordAccount = (id) => {
    const owed = debts.get(id) || [], seat = held.get(id), person = people.get(id);
    const seed = person && (person.seedMisses || person.seedPause) ? { seedMisses: person.seedMisses | 0, seedPause: person.seedPause | 0 } : null;
    writes.set(id, seat || owed.length || seed ? { ...seat, owed, ...seed } : null);
  };
  let connected = 0, pausedAt = 0, nextHandAt = 0, live = false;
  // The table's rules as its host chose them: `host` their account id (0, nobody), `blinds` an index into the rules'
  // BLINDS, `act` the action clock, s, and `bots` the NPCs wanted (-1: the practice tables' own, `preseat`).
  // (`reset`: the last host has gone and the practice tables' own NPCs are owed, from the next time no hand plays)
  // (`applied`: the count last seated; `bots` over it, the host has asked for more since, still to be seated)
  // (`awaiting`: when the first person sat at a table of NPCs alone, any hand under way ended for them, and nothing is
  // dealt until its host chooses the rules; the time the wait began, 0 for no wait)
  const setup = { host: 0, blinds: 0, act: ACT_DEFAULT, bots: -1, stack: BUY_IN, pace: 0, reset: false, awaiting: 0, applied: -1, opening: false, due: 0 };
  // (`opening`: the first host has chosen, and the table opens once their chips come; `due`: when the choice passes to the
  // next player, with one waiting)
  // Who wants the next hand dealt now (`deal`), and the hand dealt that way, whose pages cut their dealer short (`cut`).
  // It takes DEAL_NOW of the players in the game and here, with chips on the felt; the result is always seen first.
  const DEAL_NOW = 0.51, hurried = new Set();
  let cutHand = -1;
  const dealers = () => [...people.values()].filter((q) => { const s = q.connected && !q.forgotten && !q.standing && !q.look ? seatFor(q) : null; return !!s && s.state !== "sittingOut" && s.stack > 0; });
  const hurry = () => { const all = dealers(); return { votes: all.filter((q) => hurried.has(q.id)).length, need: Math.max(1, Math.ceil(all.length * DEAL_NOW)) }; };
  const dealNow = (at) => {
    const h = hurry();
    if (rules.playing || setup.awaiting || !nextHandAt || !hurried.size || h.votes < h.need) return false;
    nextHandAt = Math.max(at, shown.over ? shown.over.seen : at); cutHand = rules.snapshot(null).hand + 1;
    return true;
  };
  // When each person sat down, for who hosts next (`since`).
  let sat = 0;
  // The turn on the clock: the table's version it began at, its seat and seat id, whether an NPC holds it, when its
  // clock opens (its cards down, `shown.down`), when its action clock and bank run out, and when it is played (an NPC's decision `act`/`amount` after its think time, or a
  // person's clock running out). `from` is the version it opened at: `version` follows the table's while the turn stands (`still`).
  const turn = { version: -1, from: -1, seat: -1, id: "", npc: false, startAt: 0, actionAt: 0, bankAt: 0, dueAt: 0, act: "", amount: 0 };
  // What every page's dealer shows, on this clock (poker-play.js).
  const shown = createPlay();
  // The next hand's deal being proved (`proof`: its private layout, the windows and each asked seat's part), the hand in
  // play's private layout and order (`dealt`, for opening its cards) and public record (`record`); the last hand
  // recorded and the last misdeal, for the pages; the kept records' keys, oldest first, and writes for the host.
  let buttonDeck = null, proof = null, dealt = null, record = null, lastHand = "", misdealAt = 0, misdealReason = "", misdealSeq = 0;
  let lastMisdeal = null;
  const misdealTimes = [], keptOut = [];
  // A blind table's dealing (poker-blind.js), set up once `misdeal` and the people are defined (below).
  let blind = null;
  const blindOut = [];
  // An NPC's decision: the rules' own botAction against a table that only records what it would do.
  const decision = { a: "", n: 0 };
  const proxy = { snapshot: (viewer) => rules.snapshot(viewer), act: (_id, a, n) => { decision.a = a; decision.n = n || 0; } };

  const seatOf = (q) => rules.snapshot(null).seats.findIndex((s) => s && s.id === q.seatId);
  // A seated person's chips are their stack on the felt and their rack beside it; `feltOf` the stack alone.
  const seatFor = (q) => rules.snapshot(null).seats.find((x) => x && x.id === q.seatId);
  const stackOf = (q) => { const s = seatFor(q); return s ? s.stack + (s.rack || 0) + q.due : 0; };
  const feltOf = (q) => { const s = seatFor(q); return s ? s.stack : 0; };
  const personAt = (seatId) => typeof seatId === "string" && seatId[0] === "u" ? people.get(Number(seatId.slice(1))) || null : null;
  // A change that plays no turn (someone sits, joins or stands during a hand they are not in): the turn under way, its
  // clock and a move already chosen in it all stand.
  const still = (change) => { const v = rules.version, r = change(); if (turn.version === v) turn.version = rules.version; return r; };
  const dealtIn = (q) => { const s = seatFor(q); return rules.playing && !!s && s.inHand; };
  // What the seat owes the player's total, kept until it is paid, with what the seat held as each hand ended that the database
  // has not heard of (`ends`, `[time, chips]`, poker-bank.js): every change sent carries it, so a write that fails, or a restart, never loses what it unlocks (BIG).
  const keep = (q, now = 0) => {
    if (q.forgotten || !q.done) return;
    if (now && q.full < BIG) q.ends = [...q.ends, [now, stackOf(q)]].slice(-LINE);
    held.set(q.id, { sid: q.sid, op: q.done, stack: stackOf(q), ...(q.ends.length ? { ends: q.ends } : null) }); recordAccount(q.id);
  };
  const heard = (q, last) => {
    const seat = held.get(q.id);
    q.ends = q.ends.filter(([at]) => at > last);
    if (seat && seat.ends) { seat.ends = q.ends; recordAccount(q.id); }
  };
  // A sitting that is over, to be paid in: the host runs it, again until the database has answered.
  const owe = (id, sid, op, stack, ends = []) => {
    const owed = debts.get(id) || [];
    if (owed.some((d) => d.sid === sid)) return;
    debts.set(id, [...owed, { sid, op, stack, ...(ends.length ? { ends } : null) }]);
    queue.push({ t: "cash", id, venue: name, sid, op, hold: 0, stack, ...(ends.length ? { ends } : null) });
  };
  const job = (t, q, more) => queue.push({ t, id: q.id, venue: name, sid: q.sid, op: q.op, hold: stackOf(q) + (seatFor(q)?.totalBet || 0), ...(q.ends.length ? { ends: q.ends } : null), ...more });
  // Chips from the player's total for their seat: as many as they ask for, between the table's least and its starting
  // stack. One draw at a time.
  const draw = (q, chips) => {
    // (nor any more while the database is too far behind to have paid in their last few)
    if (q.want || (debts.get(q.id) || []).length >= DEBTS) return false;
    const s = seatFor(q), have = s.stack + (s.rack || 0) + q.due, least = RULES.buyRange(setup.stack, RULES.BLINDS[setup.blinds][1])[0];
    const want = Math.min(setup.stack, Math.max(least, chips || setup.stack)) - have;
    if (want <= 0) return false;
    q.op++; q.want = want;
    job("buy", q, { want });
    return true;
  };
  // The seat's chips, gone back to the player's total: the host pays them in, and the record of them goes once it has.
  const pay = (q, stack) => {
    held.delete(q.id);
    if (!q.forgotten && (q.done || q.want)) { owe(q.id, q.sid, q.done, stack, q.ends); recordAccount(q.id); }
    q.sid = ""; q.op = q.done = q.want = q.due = 0; q.ends = []; q.away = false; q.purse = -1;
  };

  // An NPC out of the hand under way (or with none under way) gives its chair to whoever sits down in it.
  const idle = (s) => !rules.playing || !s.inHand || s.folded;
  // And one the table shows out of it: a hand that is over is still the NPC's until its result has been seen.
  const finished = (s, now) => !s.inHand || s.folded || !rules.playing && !(shown.over && now < shown.over.seen);
  // Who else has claimed a chair.
  const claimant = (seat, q) => [...people.values()].find((o) => o !== q && o.pending === seat && o.connected && !o.forgotten && seatOf(o) < 0);
  // The host's NPC count down by one, for one about to leave: one fewer than sit here, since a count past those would put
  // one back in its place; or, where the host has asked for more since they were seated, one fewer than that and the chairs allow.
  const oneFewer = () => {
    const seats = rules.snapshot(null).seats, more = setup.bots > setup.applied;
    setup.bots = Math.max(0, Math.min(setup.bots, seats.filter((x) => more && !x || x && x.bot).length) - 1);
    setup.applied = more ? setup.applied - 1 : setup.bots;
  };
  const npcLeaves = (s) => { if (setup.host) oneFewer(); if (rules.playing) rules.quit(s.id); else rules.leave(s.id); };
  const sitDown = (q, wanted, now) => {
    const seats = rules.snapshot(null).seats;
    let at = wanted >= 0 && !seats[wanted] ? wanted : -1;
    // A chair asked for is the only one given: nobody is ever put in another (an NPC's is given up between hands).
    const look = !!q.look, only = wanted >= 0;
    if (only && claimant(wanted, q)) { q.pending = NONE; return false; }
    if (at < 0 && only && seats[wanted] && !seats[wanted].bot) { q.pending = NONE; return false; }
    // A chair an NPC holds is given up to a person who asks for it, or when none was asked for and no chair is free.
    if (at < 0 && wanted >= 0 && seats[wanted] && seats[wanted].bot && idle(seats[wanted])) { npcLeaves(seats[wanted]); at = wanted; }
    if (at < 0 && !only) at = seats.findIndex((s, k) => !s && !claimant(k, q));
    if (at < 0 && !only) { const bot = seats.findIndex((s, k) => s && s.bot && !claimant(k, q)); if (bot >= 0 && CARRY.freeSeat(rules, bot)) at = bot; }
    if (at < 0) return false;
    rules.join(q.seatId, label(at), false, at, undefined, 0, "post");
    rules.sitOut(q.seatId);
    q.pending = NONE; q.standing = false; q.since = ++sat; q.out = 0; q.look = true;
    q.sid = crypto.randomUUID(); q.op = q.done = q.want = q.due = 0; q.away = false; q.purse = -1;
    // (a host choosing the table's rules takes as long as they like)
    q.outAt = setup.host ? now : 0;
    // The first person at a table nobody sits at hosts it, its rules as they stand, its NPCs as many as sit now.
    // A host of a table nobody sat at chooses its rules before anything is dealt (`setup.awaiting`), however they came
    // to the chair: a sit between hands, or a seat asked for during one and given at the next start.
    if (!setup.host) { setup.host = q.id; setup.bots = rules.snapshot(null).seats.filter((x) => x && x.bot).length; setup.applied = setup.bots; setup.awaiting = now; nextHandAt = 0; }
    if (look || !draw(q, 0)) job("read", q);
    return true;
  };
  // The chairs claimed, each given as its NPC is done. True when anything changed.
  const seatClaims = (now) => {
    let any = false;
    if (setup.host) for (const q of people.values()) {
      if (q.pending < 0 || !q.connected || q.forgotten || seatOf(q) >= 0) continue;
      const s = rules.snapshot(null).seats[q.pending];
      if (s && s.bot && !finished(s, now)) continue;
      still(() => sitDown(q, q.pending, now));
      any = true;
    }
    return any;
  };
  // Chips drawn for a seat come to it: one watching joins the game with them, and one playing is topped up between hands.
  const enterWithChips = (q, got) => {
    still(() => rules.buyIn(q.seatId, got, q.plan));
    q.look = false; q.out = 0; q.outAt = 0;
  };
  const seatChips = (q, got) => {
    if (blind?.active && (!rules.playing || q.look)) { q.due += got; return; }
    if (q.look) enterWithChips(q, got);
    else if (rules.playing) q.due += got;
    else rules.topUp(q.seatId, got, setup.stack);
  };
  // The host gone from their seat: the person playing longest hosts (else the one watching longest), or with nobody seated the table is as it was made.
  const rehost = () => {
    const host = people.get(setup.host);
    if (host && seatOf(host) >= 0) return;
    let next = null;
    for (const q of people.values()) if (seatOf(q) >= 0 && !q.forgotten && (!next || !!q.look === !!next.look && q.since < next.since || next.look && !q.look)) next = q;
    if (next) { setup.host = next.id; setup.opening = false; setup.due = 0; if (setup.awaiting) next.outAt = 0; return; }
    setup.host = 0; setup.blinds = 0; setup.act = ACT_DEFAULT; setup.bots = -1; setup.stack = BUY_IN; setup.pace = 0; setup.reset = true; setup.awaiting = setup.due = 0; setup.opening = false;
    applySetup();
  };
  // One table has one host, however many sit down at once: the first whose sit the server takes. With someone else here
  // waiting on their choice, a host has SETUP_MS to make it, then it passes to whoever has waited longest and they go to the
  // back of the line. True when anything changed.
  const passChoice = (now) => {
    let next = null;
    if (setup.awaiting && !setup.opening) for (const q of people.values()) if (q.id !== setup.host && q.connected && !q.forgotten && seatOf(q) >= 0 && (!next || q.since < next.since)) next = q;
    if (!next) { const had = !!setup.due; setup.due = 0; return had; }
    if (!setup.due) { setup.due = now + SETUP_MS; return true; }
    if (now < setup.due) return false;
    const old = people.get(setup.host);
    if (old) { old.since = ++sat; if (old.look) old.outAt = now; }
    setup.host = next.id; next.outAt = 0; setup.due = now + SETUP_MS;
    return true;
  };
  // The blinds and NPCs the setup asks for, between hands: NPCs sent away or seated to its count (the practice tables'
  // own without a host), and the blinds from the next hand.
  // The felt's limit follows the starting stack at once, hand or no hand (it reads no hand), so a seat taken or a refill
  // before the next deal racks nothing under the old one.
  const applySetup = () => {
    rules.setStack(setup.stack);
    if (rules.playing) return;
    const asked = setup.bots > setup.applied;
    setup.applied = setup.bots;
    const [small, big] = RULES.BLINDS[setup.blinds];
    rules.setBlinds(small, big);
    if (setup.bots < 0) {
      // The last host gone: the NPCs a host added, and any holding other than a buy-in, leave, once, and the practice
      // tables' own are seated, so the next host starts from those.
      if (setup.reset) {
        setup.reset = false;
        const list = CARRY.npcSeats[index % CARRY.npcSeats.length];
        rules.snapshot(null).seats.forEach((s, k) => { if (s && s.bot && (!list.includes(k) || s.stack + (s.rack || 0) !== BUY_IN)) rules.leave(s.id); });
      }
      CARRY.preseat(rules, index); return;
    }
    // NPCs past the count leave; more sit down only as the host asks for them (`applied`), so the chair of a player who has
    // left stays open for the next player. The count is then those seated.
    const bots = () => rules.snapshot(null).seats.filter((x) => x && x.bot).length;
    for (let n = bots(); n > setup.bots; n--) if (!CARRY.removeBot(rules, index)) break;
    if (asked && bots() < setup.bots) CARRY.addBots(rules, index, setup.bots - bots(), setup.stack);
    setup.bots = setup.applied = bots();
  };
  const standUp = (q) => {
    const stack = stackOf(q);
    rules.leave(q.seatId);
    pay(q, stack);
    q.standing = false; q.out = 0; q.outAt = 0; q.look = false;
    if (q.id === setup.host) rehost();
  };
  // A seat's sitting out, `on` or back, at once (between hands, or as one starts).
  const sitOutNow = (q, on, now) => {
    q.out = 0;
    if (on) { rules.sitOut(q.seatId); if (!q.outAt) q.outAt = now; } else { rules.back(q.seatId); q.outAt = 0; }
  };
  const sittingOut = (q) => { const s = seatFor(q); return !!s && s.state === "sittingOut"; };
  // A seat sitting out, or watching from its chair, is let go SIT_OUT_MS on, hand or no hand; one watching whose page has
  // gone, AWAY_MS on; never one coming back at the next deal (`out` 2). `releaseAt`: when the next of them is due.
  // Anyone gone EMPTY_MS from a table nobody follows is too, where no next hand comes to stand them.
  const releaseOf = (q) => Math.min(q.outAt && q.out !== 2 ? q.outAt + SIT_OUT_MS : Infinity, q.connected ? Infinity : q.look ? q.awayAt + AWAY_MS : connected ? Infinity : q.awayAt + EMPTY_MS);
  const release = (now) => {
    let any = false;
    for (const q of [...people.values()]) {
      if (releaseOf(q) > now || seatOf(q) < 0 || dealtIn(q)) continue;
      still(() => standUp(q));
      any = true;
      if (!q.connected) people.delete(q.id);
    }
    return any;
  };
  const releaseAt = () => { let at = Infinity; for (const q of people.values()) if (seatOf(q) >= 0 && !dealtIn(q)) at = Math.min(at, releaseOf(q)); return at; };
  // What each seat holds after the last hand, for the chip leaderboard (poker-chips.js), each change once, and each
  // hand's end for their unlock (`ends`), or every IDLE_MS with none. Told once the hand's result has been seen, never as it ends: its cards may still be turning over.
  const told = new WeakMap();
  const tell = (now) => {
    for (const q of people.values()) {
      if (q.forgotten || !q.done || seatOf(q) < 0) continue;
      const was = told.get(q), hold = stackOf(q), key = `${q.sid}:${q.done}:${hold}`;
      if (was && now - was.at >= IDLE_MS) keep(q, now);
      const last = Math.max(was ? was.last : 0, q.ends.length ? q.ends.at(-1)[0] : 0);
      if (was && was.key === key && was.last === last) continue;
      told.set(q, { key, last, at: now });
      job("hold", q, { op: q.done, hold });
    }
  };

  // An action at the table, written into the hand's record when it is one being proved.
  const act = (id, a, n) => {
    const seat = rules.snapshot(null).turn;
    rules.act(id, a, n);
    if (record) record.actions.push([seat, a, a === "raise" ? n : 0]);
  };
  const store = (key, value) => keptOut.push([key, value]);
  // People the next hand would deal in: seated with chips on the felt, not standing or sitting out.
  const nextDeal = () => {
    const s = rules.snapshot(null), d = rules.previewDeal(buttonDeck);
    return { dealer: d.dealer, seats: s.seats.map((x, i) => d.inHand[i] ? x.id : null) };
  };
  const dealable = () => nextDeal().seats.filter(id => personAt(id)).length;
  const sameProofDeal = () => proof && JSON.stringify(proof.deal) === JSON.stringify(nextDeal());
  const beginProof = (at) => {
    const asked = [], deal = nextDeal();
    for (const q of people.values()) {
      const seat = seatOf(q);
      if (seat < 0 || deal.seats[seat] !== q.seatId || q.standing || q.forgotten) continue;
      asked.push({ seat, id: q.id, state: !q.connected ? "away" : q.seedPause > 0 ? "paused" : "asked", commitment: null, seed: null });
    }
    asked.sort((a, b) => a.seat - b.seat);
    proof = { deal, lay: PROOF.lay(index), phase: "commit", commitEnd: at + COMMIT_MS, revealEnd: 0, asked, mix: null, perm: null };
  };
  // A seat whose seed threw a hand away is not asked again for a while; its pause doubles with each repeat.
  const pause = (e) => {
    const q = people.get(e.id);
    if (!q) return;
    q.seedMisses = (q.seedMisses | 0) + 1;
    q.seedPause = Math.min(PAUSE_MAX, PAUSE_HANDS * 2 ** (q.seedMisses - 1));
    recordAccount(q.id);
  };
  /** A misdeal or a void hand, into the table's public log under one of REASONS; anything else throws. */
  const misdeal = (at, reason, stage, seats, voided = null) => {
    if (!REASONS.includes(reason)) throw new Error(`No such misdeal: ${reason}`);
    const key = `misdeal:${stamp(at)}:${misdealSeq++}`;
    // A void hand names the hand it was and opens its whole deck (`voided`: hand, nonce, openings).
    store(key, { v: 1, at, table: index, hand: rules.snapshot(null).hand + (stage === "before-deal" ? 1 : 0), stage, reason, seats, nonce: proof ? proof.lay.nonce : null, ...voided });
    lastMisdeal = { at, reason, seats, nonce: proof ? proof.lay.nonce : null };
    misdealTimes.push(at);
    while (misdealTimes.length && at - misdealTimes[0] > 86400000) misdealTimes.shift();
    misdealAt = at; misdealReason = reason;
  };
  const blindDrop = (seat) => {
    const s = rules.snapshot(null).seats[seat], q = s ? personAt(s.id) : null;
    if (!q) return;
    rules.sitOut(q.seatId); q.blindOut = true;
    q.blindMisses = (q.blindMisses | 0) + 1; q.blindSkip = Math.min(32, 2 ** (q.blindMisses - 1) - 1);
  };
  if (BLIND_TABLES.includes(index)) blind = createBlind({ table: index, rules, preview: () => rules.previewDeal(buttonDeck),
    changed: () => { if (host) host.changed(); },
    misdeal: (at, reason, stage, seats) => misdeal(at, reason, stage, seats),
    // A person who stopped answering while a blind hand was set up sits out of it, and is back once their page is.
    // Each repeat doubles how many hands they sit out (`blindSkip`), so failing setups on purpose only costs them.
    drop: (seat) => blindDrop(seat),
    finished: r => { store(`hand:${stamp(r.at)}:${r.nonce}`, r); lastHand = `${r.at}-${r.nonce}`; if (live && !rules.playing) afterChange(r.endedAt); },
    away: (seat) => { const s = rules.snapshot(null).seats[seat], q = s ? personAt(s.id) : null; return q && !q.connected ? q.awayAt : null; },
    // The login a seat's own socket signed in as: what each page pins that seat's identity under.
    who: (seat) => { const s = rules.snapshot(null).seats[seat], q = s ? personAt(s.id) : null; return q ? q.login : ""; } });
  // A person a blind hand's setup sat out, back once their page answers again (between hands).
  const backIn = (q) => { if (q.blindOut && !(q.blindSkip > 0) && !rules.playing && !(blind && blind.active)) { q.blindOut = false; rules.back(q.seatId); } };
  // Who a blind hand is set up for: every funded seat not sitting out, and whether a person holds it.
  const blindRoster = () => { const s = rules.snapshot(null), d = rules.previewDeal(buttonDeck); return s.seats.flatMap((x, seat) => d.inHand[seat] ? [{ seat, person: !x.bot }] : []); };
  const settleProof = () => {
    const seeds = [];
    for (const e of proof.asked) if (e.state === "revealed") { seeds.push([e.seat, e.seed]); const q = people.get(e.id); if (q) { q.seedMisses = 0; recordAccount(q.id); } }
    proof.mix = PROOF.mix(index, proof.lay.nonce, proof.lay.deck, seeds);
    proof.perm = PROOF.permutation(proof.mix);
    proof.phase = "done";
  };
  // The windows run on: true when the proof moved (a window closed, a misdeal, the order settled).
  const advanceProof = (at) => {
    if (!proof || proof.phase === "done") return false;
    if (proof.phase === "commit") {
      if (at < proof.commitEnd && proof.asked.some((e) => e.state === "asked")) return false;
      const committed = proof.asked.filter((e) => e.state === "committed"), silent = proof.asked.filter((e) => e.state === "asked");
      if (!committed.length) {
        // Asked, and not one commitment came: the table may not deal by itself while someone could have given a seed.
        if (silent.length) { for (const e of silent) pause(e); misdeal(at, "no-seeds", "before-deal", silent.map((e) => e.seat)); beginProof(at); return true; }
        settleProof();
        return true;
      }
      for (const e of silent) e.state = "late";
      proof.phase = "reveal"; proof.revealEnd = at + REVEAL_MS;
      return true;
    }
    if (at < proof.revealEnd && proof.asked.some((e) => e.state === "committed")) return false;
    const bad = proof.asked.filter((e) => e.state === "committed" || e.state === "invalid");
    if (bad.length) {
      for (const e of bad) pause(e);
      misdeal(at, bad.some((e) => e.state === "invalid") ? "reveal-invalid" : "reveal-missing", "before-deal", bad.map((e) => e.seat));
      beginProof(at);
      return true;
    }
    settleProof();
    return true;
  };
  // An opening of the card dealt `card`: its deal slot, the layout position the order took it from, and its salt.
  const openSlot = (card) => { const slot = dealt.order.indexOf(card), position = dealt.perm[slot]; return { slot, position, card, salt: dealt.lay.salts[position] }; };
  // Every card gone public since the last look (the board, the hands shown at a showdown) opened in the record.
  const openNew = () => {
    if (!record) return;
    const s = rules.snapshot(null), have = new Set(record.openings.map((o) => o.card));
    const add = (c) => { if (c !== null && !have.has(c)) { record.openings.push(openSlot(c)); have.add(c); } };
    for (const c of s.board) add(c);
    if (s.phase === "showdown" && s.result && s.result.revealed) for (const x of s.seats) if (x && x.inHand && !x.folded) for (const c of x.cards) add(c);
  };
  const openRecord = (now) => {
    const s = rules.snapshot(null);
    return { v: PROOF.VERSION, table: index, hand: s.hand, at: now, nonce: dealt.lay.nonce, fingerprints: dealt.lay.fingerprints.slice(), deck: dealt.lay.deck,
      mix: dealt.mix, seedless: dealt.mix === null, seeds: dealt.seeds,
      button: s.dealer, blinds: { small: s.smallBlind, big: s.bigBlind, amounts: RULES.BLINDS[setup.blinds].slice() },
      // People by seat alone: no name or account id is kept with a record.
      seats: s.seats.map((x) => x ? { name: x.bot ? x.name : null, bot: x.bot, stack: x.stack + x.totalBet, inHand: x.inHand } : null),
      actions: [], openings: [], result: null };
  };
  const closeRecord = () => {
    if (!record) return;
    openNew();
    const s = rules.snapshot(null);
    record.result = s.result ? { revealed: s.result.revealed, awards: s.result.awards.slice(), pots: s.result.pots.map((p) => ({ amount: p.amount, winners: p.winners.slice() })) } : null;
    const key = `hand:${stamp(record.at)}:${record.nonce}`;
    store(key, record);

    lastHand = `${record.at}-${record.nonce}`;
    record = null; dealt = null;
  };

  // Between hands: who stands, who sits, plans applied, the NPCs seated and refilled, before a deal is set up.
  const prepareSeats = (now) => {
    tell(now);
    // A reset owed since the last host left mid-hand, before anyone waiting sits down and hosts.
    if (setup.reset) applySetup();
    // The wishes made during the last hand, then anyone sitting out SIT_OUT_MS stands (`release`), their chair let go.
    for (const q of people.values()) {
      if (q.out && seatOf(q) >= 0) sitOutNow(q, q.out === 1, now);
    }
    release(now);
    // Everyone leaving stands first, then the seats asked for are given, so who hosts never depends on the order the
    // people are kept in: a seat given at a table everyone else has just left makes its taker the host, who chooses.
    for (const q of people.values()) {
      const seated = seatOf(q) >= 0;
      if (seated && (q.forgotten || !q.standing && !q.connected && now - q.awayAt >= AWAY_MS)) standUp(q);
      else if (seated && q.standing) standUp(q);
    }
    for (const q of people.values()) {
      if (seatOf(q) < 0 && q.pending !== NONE && q.connected) sitDown(q, q.pending, now);
      if ((q.forgotten || !q.connected) && seatOf(q) < 0 && !proof?.asked.some(e => e.id === q.id)) people.delete(q.id);
    }
    // A post or wait chosen during the last hand, applied before this one is dealt.
    for (const q of people.values()) if (q.plan && seatOf(q) >= 0) rules.choose(q.seatId, q.plan);
    applySetup();
    topUps();
    for (const s of rules.snapshot(null).seats) if (s && s.bot && s.stack === 0) rules.refill(s.id, setup.stack);
  };
  const startHand = (now, mode = "") => {
    nextHandAt = 0;
    if (mode === "blind") {
      try { rules.start("blind", buttonDeck); buttonDeck = null; hurried.clear(); live = true; } catch { blind.end(); nextHandAt = now + HAND_GAP_MS; return; }
      dealt = null; record = null;
      blind.dealt(now);
      return;
    }
    const proved = proof && proof.phase === "done" ? proof : null;
    proof = null;
    const order = proved ? PROOF.dealOrder(proved.lay.cards, proved.perm) : undefined;
    if (cutHand === rules.snapshot(null).hand + 1) shown.cut(now);
    try { rules.start(order, proved ? buttonDeck : undefined); buttonDeck = null; live = true; hurried.clear(); } catch { nextHandAt = now + HAND_GAP_MS; return; }
    for (const q of people.values()) if (q.seedPause > 0 && rules.snapshot(null).seats.some(s => s && s.id === q.seatId && s.inHand)) { q.seedPause--; recordAccount(q.id); }
    if (!proved) { dealt = null; record = null; return; }
    dealt = { lay: proved.lay, perm: proved.perm, order, mix: proved.mix,
      seeds: proved.asked.map((e) => ({ seat: e.seat, state: e.state, commitment: e.commitment, seed: e.state === "revealed" ? e.seed : null })) };
    record = openRecord(now);
  };
  // The first host's table opens: every NPC on the starting stack they chose, then the first hand is dealt at once.
  const openTable = (now) => {
    setup.awaiting = setup.due = 0; setup.opening = false;
    applySetup();
    // (a host the chips never came for watches, as any other does)
    for (const q of people.values()) if (q.look && !q.outAt && seatOf(q) >= 0) q.outAt = now;
    // Every NPC brought down to the stack first, then every NPC topped up: a top-up makes room by cashing the richest
    // NPC down to its buy-in, which would undo one already rebought. With nobody over the stack, nine stacks fit.
    const seated = rules.snapshot(null).seats.filter((x) => x && x.bot);
    for (const x of seated) if (x.stack > setup.stack) rules.rebuy(x.id, setup.stack);
    for (const x of seated) if (x.stack < setup.stack) rules.rebuy(x.id, setup.stack);
    // (a new game on the host's rules: its first hand draws for the button)
    rules.newGame();
    prepareSeats(now);
    if (blindEnabled && blindRoster().filter(r => r.person).length >= 2) { nextHandAt = now; }
    else if (proofsEnabled && !blindEnabled && dealable() >= 2) { buttonDeck = RULES.shuffledDeck(); beginProof(now); nextHandAt = now; }
    else startHand(now);
  };
  // Chips that came during a hand, onto the felt.
  const topUps = () => {
    for (const q of people.values()) if (q.due && seatOf(q) >= 0) {
      const got = q.due; q.due = 0;
      if (q.look) enterWithChips(q, got);
      else rules.topUp(q.seatId, got, setup.stack);
    }
  };
  const handEnded = (now) => {
    live = false;
    topUps();
    closeRecord();
    if (blind) {
      blind.end(now);
      // Whoever a blind setup sat out comes back once their hands sat out are done, if their page is still here; anyone
      // dealt this hand has a clean slate.
      const dealtIn = rules.snapshot(null).seats;
      for (const q of people.values()) {
        if (q.blindOut && q.blindSkip > 0) { q.blindSkip--; continue; }
        // A clean hand played wears one miss away every BLIND_CLEAN hands, so alternating stalls never wipe the slate.
        if (q.blindMisses > 0 && dealtIn.some((x) => x && x.id === q.seatId && x.inHand) && (q.blindClean = (q.blindClean | 0) + 1) >= BLIND_CLEAN) { q.blindMisses--; q.blindClean = 0; }
        if (q.connected) backIn(q);
      }
    }
    // (a runout's waits come before the result is shown, so the gap is counted past them: the result gets its time)
    nextHandAt = now + RULES.PACES[setup.pace] * 1000 + shown.paused;
    for (const q of people.values()) {
      if (seatOf(q) < 0 || q.look) continue;
      if (++q.hands % BANK_EVERY === 0) q.bank = Math.min(BANK_MS, q.bank + BANK_REFILL_MS);
      keep(q, now);
    }
  };

  // The clock for the turn now open, set when the table's version moves on to a new turn: it opens once the cards dealt
  // for it are on the felt. Absolute, so nothing that comes later (a reconnect, a restart) moves it.
  const syncTurn = (now) => {
    // A blind hand waiting on card shares: no turn is open, so no clock runs and nobody acts.
    if (!rules.playing || blind && blind.active && blind.waiting) { turn.version = -1; turn.seat = -1; turn.id = ""; return; }
    if (rules.version === turn.version) return;
    const s = rules.snapshot(null), who = s.seats[s.turn];
    turn.version = turn.from = rules.version; turn.seat = s.turn; turn.id = who ? who.id : ""; turn.npc = !!who && who.bot;
    turn.startAt = Math.max(now, shown.down); turn.actionAt = turn.startAt + setup.act * 1000; turn.bankAt = turn.actionAt;
    if (!who) return;
    if (who.bot) {
      decision.a = "";
      RULES.botAction(proxy, who.id);
      const view = rules.snapshot(who.id), l = view.legal, own = view.seats[view.turn];
      const big = decision.a === "raise" || decision.a === "call" && (l.call >= own.stack || view.board.length === 5);
      const range = decision.a === "fold" || decision.a === "check" ? THINK_EASY : big ? Math.random() < TANK_CHANCE ? TANK : THINK_BIG : THINK_CALL;
      turn.act = decision.a; turn.amount = decision.n; turn.dueAt = turn.startAt + within(range);
      return;
    }
    const q = personAt(who.id);
    turn.bankAt = turn.actionAt + (q ? q.bank : 0);
    turn.dueAt = !q || q.standing || q.forgotten ? now : turn.actionAt;
  };
  const afterChange = (now) => {
    shown.read(rules.snapshot(null), now);
    openNew();
    if (blind && blind.active && rules.playing) blind.moved(now);
    if (live && !rules.playing) handEnded(now);
    seatClaims(now);
    syncTurn(now);
  };
  // Checks if the seat may, else folds: a clock run out, or a player who has asked to stand.
  const passive = (id) => { const l = rules.snapshot(id).legal; if (l) act(id, l.check ? "check" : "fold"); };
  // The turn come due: an NPC's decision, a connected player's action clock running into their bank, or a clock run out
  // (or a stand asked for) checking or folding. True when the table moved.
  const play = (now) => {
    if (turn.npc) {
      try { act(turn.id, turn.act, turn.amount); } catch { passive(turn.id); }
      return true;
    }
    const q = personAt(turn.id), mine = q && !q.standing && !q.forgotten;
    if (mine && q.connected && now < turn.bankAt) { turn.dueAt = turn.bankAt; return false; }
    if (mine) q.bank = Math.max(0, q.bank - Math.max(0, now - turn.actionAt));
    passive(turn.id);
    return true;
  };
  // A person is dealt into the hand under way: its deadlines are absolute and never shifted.
  const peopleInHand = () => rules.playing && rules.snapshot(null).seats.some((s) => s && !s.bot && s.inHand);
  const shift = (d) => {
    if (nextHandAt) nextHandAt += d;
    // A hand that is over stays shown when it was: nobody who comes back sees its payout again.
    if (rules.playing) shown.shift(d);
    if (turn.seat >= 0) { turn.startAt += d; turn.actionAt += d; turn.bankAt += d; turn.dueAt += d; }
  };

  // A signed-in page's view of the labels: each seated person's display name in their place.
  const named = (game) => {
    const names = new Map();
    // (and whose Ooga they are, and whether they are leaving as the hand ends, or their page has `gone` and the seat is held for it)
    for (const s of game.seats) {
      const q = s && !s.bot ? personAt(s.id) : null;
      if (!q) continue;
      names.set(s.name, q.name);
      if (q.login) s.login = q.login;
      if (q.standing || q.forgotten) s.leaving = true; else if (!q.connected) s.gone = true;
    }
    if (!names.size) return;
    const swap = (text) => text.replace(/Player [1-9]/g, (m) => names.get(m) ?? m);
    for (const s of game.seats) if (s && names.has(s.name)) s.name = names.get(s.name);
    game.history = game.history.map(swap);
    if (game.result) game.result.names = game.result.names.map((n) => n && names.has(n) ? names.get(n) : n);
  };
  // An account's record of sittings that are over here (the table's own record lost, or everyone gone before the database
  // answered): what they owe is paid in. True while there is something to pay.
  const owes = (id, kept) => {
    const q = people.get(id);
    for (const d of kept ? [...(Array.isArray(kept.owed) ? kept.owed : []), kept] : []) if (isSitting(d) && !(q && q.sid === d.sid)) owe(id, d.sid, d.op, d.stack, d.ends);
    return debts.has(id);
  };
  // The free chips the database would give them now (poker-bank.js says the same as it gives them).
  const freeOf = (q) => { const s = seatFor(q); return q.away ? 0 : Math.max(0, q.full - q.purse - stackOf(q) - s.totalBet); };
  // What a page sees of the dealing's proof: the next hand's windows and who was asked (and this page's own part), the
  // hand in play's deck hash and, for its player, their own two cards' openings; the last record's id; the last misdeal.
  const proofState = (q, seat) => {
    const out = { last: lastHand || null, misdeal: lastMisdeal || (misdealAt ? { at: misdealAt, reason: misdealReason } : null), next: null, hand: null };
    if (proof) {
      const mine = q ? proof.asked.find((e) => e.id === q.id) : null;
      out.next = { phase: proof.phase === "done" ? "ready" : proof.phase, nonce: proof.lay.nonce, deck: proof.lay.deck, commitEnd: proof.commitEnd, revealEnd: proof.revealEnd,
        seats: proof.asked.map((e) => ({ seat: e.seat, state: e.state })), you: mine ? { seat: mine.seat, state: mine.state } : null };
    }
    if (dealt && record) {
      const own = seat >= 0 ? rules.snapshot(q.seatId).seats[seat] : null;
      out.hand = { nonce: record.nonce, deck: record.deck, seedless: record.seedless, you: record.seeds.find(e => e.seat === seat) || null,
        mine: own && own.inHand ? own.cards.filter((c) => c !== null).map(openSlot) : null };
    }
    return out;
  };
  const stateFor = (p) => {
    const q = p && !p.watcher ? people.get(p.id) || null : null;
    const game = rules.snapshot(q ? q.seatId : null), seat = q ? game.seats.findIndex((s) => s && s.id === q.seatId) : -1;
    if (p && !p.watcher) named(game);
    // Each person's chosen stacking style over the rules' own (`style`), then no account id but the viewer's own leaves the table.
    game.seats.forEach((s, k) => { const o = s && !s.bot ? personAt(s.id) : null; if (o && o.style >= 0) s.style = o.style; });
    for (const o of people.values()) if (o.pending >= 0 && o.connected && seatOf(o) < 0 && game.seats[o.pending]?.bot) game.seats[o.pending].claimed = p && !p.watcher ? o.name : label(o.pending);
    game.seats.forEach((s, k) => { if (s && !s.bot && (!q || s.id !== q.seatId)) s.id = `seat-${k}`; });
    return {
      v: 1, table: index, game, watching: connected, nextHandAt: rules.playing ? 0 : nextHandAt,
      // The open turn's clocks; for an NPC only its action clock, never when it will act.
      clock: turn.seat >= 0 ? { seat: turn.seat, startAt: turn.startAt, actionAt: turn.actionAt, bankAt: turn.npc ? turn.actionAt : turn.bankAt } : null,
      // Between hands, how many have asked for the next one now and how many it takes; and a hand dealt that way.
      ...(rules.playing ? null : { hurry: hurry() }), ...(rules.playing && cutHand === game.hand ? { cut: true } : null),
      // The presentation's events with their ids and times (poker-play.js), so a page starts at the moment shown now.
      play: shown.events,
      proof: proofState(q, seat),
      blind: blind ? blind.view(seat) : null,
      // The table's rules (`setup`): its blinds, action clock (s) and NPC count, whether someone hosts it, and to its
      // host that they do.
      // (`hostSeat`: the host's chair, so the others seated while they choose see who the table waits on)
      setup: { blinds: setup.blinds, act: setup.act, bots: setup.bots, stack: setup.stack, pace: setup.pace, hosted: !!setup.host, awaiting: !!setup.awaiting, waiting: !!setup.due,
        hostSeat: setup.host && people.has(setup.host) ? seatOf(people.get(setup.host)) : -1 },
      // `out`: a wish to sit out (1) or come back (2) at the next deal; `releaseAt`: when a seat sitting out is let go.
      you: q ? { hurried: hurried.has(q.id), host: q.id === setup.host, seat, stack: seat >= 0 ? game.seats[seat].stack : 0, bank: q.bank,
        // The chips they may still bring to this seat (-1 not counted yet), how many of those are free, and one draw under way.
        chips: seat >= 0 && q.purse >= 0 ? q.purse + freeOf(q) : -1, free: seat >= 0 && q.purse >= 0 ? freeOf(q) : 0, buying: !!q.want,
        // All their chips but those on this seat, -1 not counted yet, and how many of those are at another table: as they last
        // drew there, since a table tells the database nothing of its hands until it pays a seat back.
        rest: q.purse >= 0 ? q.purse + q.rest + q.due : -1, afar: q.rest, pending: q.pending !== NONE, look: seat >= 0 && !!q.look, standing: q.standing, ack: q.ack,
        // Every free chip they were ever given, which the leaderboard takes off their total (-1 not known yet).
        given: q.purse >= 0 ? q.given ?? -1 : -1,
        // The total they are topped up to for free, 0 not known yet.
        full: q.purse >= 0 ? q.full : 0,
        // The cashier's answers to this connection, and what the last one gave.
        tops: q.tops || 0, topped: q.topped || 0,
        out: q.out || 0, releaseAt: q.outAt ? q.outAt + SIT_OUT_MS : 0 } : null
    };
  };

  return {
    largeLimit(p, type) {
      const q = !p.watcher && people.get(p.id), seat = q ? seatOf(q) : -1;
      if (seat < 0) return 0;
      if (type === "seed" || type === "reveal") return proof ? 256 : 0;
      if (!blind?.acceptsLarge(seat, type)) return 0;
      switch (type) {
        case "bl-shuffle": return 400000;
        case "bl-bundle": return 40000;
        case "bl-partials": case "bl-bshares": case "bl-own": case "bl-allin": return 22000;
        case "bl-escrow": return 6000;
        case "bl-key": return 2048;
        case "bl-ack": case "bl-piece": case "bl-bad": case "bl-check": return 1024;
        default: return 0;
      }
    },
    join(p, at, kept = null) {
      if (connected++ === 0 && pausedAt) { if (!peopleInHand()) shift(at - pausedAt); pausedAt = 0; }
      if (!rules.playing && !nextHandAt) nextHandAt = at + FIRST_DEAL_MS;
      if (p.watcher) { watchers.add(p.id); if (blind && blind.active) blindOut.push([[p.id], publicBlind(blind.history())]); return; }
      let q = people.get(p.id);
      if (!q) people.set(p.id, q = { id: p.id, seatId: `u${p.id}`, name: String(p.display || p.login).slice(0, 32), connected: false, awayAt: 0,
        stack: 0, seedPause: (writes.get(p.id) || kept)?.seedPause | 0, seedMisses: (writes.get(p.id) || kept)?.seedMisses | 0, bank: BANK_MS, hands: 0, standing: false, forgotten: false, pending: NONE, ack: -1, plan: "post", style: -1, since: 0, out: 0, outAt: 0, look: false,
        sid: "", op: 0, done: 0, want: 0, due: 0, purse: -1, away: false, rest: 0, full: FREE, ends: [], given: -1 });
      q.connected = true; q.awayAt = 0; q.tops = q.topped = 0;
      owes(p.id, kept);
      // (kept while their page is here, never in the table's record)
      q.login = p.login;
      backIn(q);
      if (blind && blind.active) blindOut.push([[q.id], seatOf(q) >= 0 ? blind.history() : publicBlind(blind.history())]);
      // (their total, for the page to show as they walk the floor)
      if (seatOf(q) < 0) { job("read", q); return false; }
      return true;
    },
    leave(p, at) {
      connected = Math.max(0, connected - 1);
      if (!connected) pausedAt = at;
      if (p.watcher) { watchers.delete(p.id); return; }
      const q = people.get(p.id);
      if (!q) return;
      q.connected = false; q.awayAt = at;
      // Gone while drawing on the bank: the turn is played now.
      if (turn.id === q.seatId && at >= turn.actionAt) turn.dueAt = at;
      if (seatOf(q) >= 0) { dealNow(at); return true; }
      if (!proof?.asked.some(e => e.id === q.id)) people.delete(p.id);
    },
    /** A page's message, read by `parse`; true when the table's state should go out now. */
    message(p, m, at) {
      const q = p.watcher ? null : people.get(p.id);
      if (!q) return false;
      const seated = seatOf(q) >= 0;
      if (m.t === "balance") { job("read", q); return false; }
      if (m.t === "style") { const changed = q.style !== m.style; q.style = m.style; return changed && seated; }
      if (m.t === "setup") {
        if (blind?.active) return false;
        if (q.id !== setup.host || !seated) return false;
        // (never more NPCs than the chairs nobody sits in: the same count asked for again asks for nobody new)
        setup.blinds = m.blinds; setup.act = m.act; setup.stack = m.stack;
        if (m.pace !== undefined) setup.pace = m.pace;
        setup.bots = Math.min(m.bots, rules.snapshot(null).seats.filter((x) => !x || x.bot).length);
        if (setup.awaiting && !rules.playing) {
          q.plan = "post"; rules.setStack(setup.stack);
          if (q.want || draw(q, 0)) { setup.opening = true; return true; }
          openTable(at); afterChange(at); return true;
        }
        applySetup();
        return true;
      }
      if (m.t === "sit") {
        if (m.style >= 0) q.style = m.style;
        // Seated, but asking for another chair (one held since a page before this, or asked for and thought better of):
        // they move to it, unless they are in the hand under way or it is taken.
        const from = seated ? seatOf(q) : -1;
        if (seated && m.seat >= 0 && m.seat !== from && !blind?.active && !dealtIn(q)) {
          const to = rules.snapshot(null).seats[m.seat];
          if (to && (!to.bot || !finished(to, at)) || claimant(m.seat, q)) return true;
          const stack = stackOf(q);
          still(() => { rules.leave(q.seatId); pay(q, stack); q.look = m.plan === "look"; q.plan = q.look ? "post" : m.plan; sitDown(q, m.seat, at); });
          return true;
        }
        // Seated: a sit takes back a stand asked for in this hand.
        if (seated) {
          if (!q.standing) return false;
          q.standing = false;
          if (turn.id === q.seatId) turn.dueAt = Math.max(at, turn.actionAt);
          return true;
        }
        q.look = m.plan === "look"; q.plan = q.look ? "post" : m.plan;
        if (blind && blind.active) { q.pending = m.seat; return true; }
        // The first person at a table only its NPCs play: their hand ends now (every stack refunded), the person sits
        // and hosts at once, and the table waits for their rules (`openTable`).
        const first = !setup.host && ![...people.values()].some((o) => seatOf(o) >= 0);
        if (first && rules.playing && !peopleInHand()) { try { rules.abort(); afterChange(at); } catch { /* no record of the deal (a restarted object): the hand plays out */ } }
        if (first && rules.playing) { q.pending = m.seat; return true; }
        // An NPC's chair, still playing its hand: claimed, unless someone else has (the page hears whose it is).
        const npc = m.seat >= 0 ? rules.snapshot(null).seats[m.seat] : null;
        if (npc && npc.bot && setup.host && !finished(npc, at)) { q.pending = claimant(m.seat, q) ? NONE : m.seat; return true; }
        if (still(() => sitDown(q, m.seat, at))) return true;
        // No chair now: an NPC's comes free between hands (one another person has taken is told to the page at once).
        const there = m.seat >= 0 ? rules.snapshot(null).seats[m.seat] : null;
        if (rules.playing && !(there && !there.bot) && !claimant(m.seat, q)) q.pending = m.seat;
        return true;
      }
      // Watching from the chair: any of these draws the chips and joins.
      if (seated && q.look && (m.t === "plan" || m.t === "refill" || m.t === "back")) {
        if (q.want || blind?.active) return false;
        q.plan = m.t === "plan" ? m.plan : "post";
        return draw(q, m.chips || 0);
      }
      // Post or wait for the big blind: kept with the person and applied between hands (here, or as the next hand
      // starts), never during one, where a change to the rules' version would restart the turn's clock.
      if (m.t === "plan") {
        const changed = q.plan !== m.plan;
        q.plan = m.plan;
        // While a blind hand is set up the seats are frozen (the deal every page signs is fixed at its start): the choice
        // is kept and applied before the next one.
        if (!seated || rules.playing || blind && blind.active) return changed;
        rules.choose(q.seatId, m.plan);
        return true;
      }
      if (m.t === "stand") {
        if (!seated) { const asked = q.pending !== NONE; q.pending = NONE; return asked; }
        if (!dealtIn(q) && !blind?.active) { still(() => standUp(q)); dealNow(at); return true; }
        q.standing = true;
        if (turn.id === q.seatId) turn.dueAt = at;
        return true;
      }
      // A hand over with the player's cards face down: they may show them to the table (the rules' `show`).
      if (m.t === "show") return seated && rules.show(q.seatId);
      // The next hand dealt now, once enough of the players ask for it.
      if (m.t === "deal") {
        if (rules.playing || setup.awaiting || hurried.has(q.id) || !dealers().includes(q)) return false;
        hurried.add(q.id);
        dealNow(at);
        return true;
      }
      // Sitting out and back: at once between hands, else a wish for the next deal (asked again, taken back).
      if (m.t === "sitout" || m.t === "back") {
        if (!seated) return false;
        const on = m.t === "sitout";
        if (q.out) { q.out = 0; return true; }
        if (sittingOut(q) === on) return false;
        if (rules.playing || blind?.active) { q.out = on ? 1 : 2; return true; }
        sitOutNow(q, on, at); dealNow(at);
        return true;
      }
      if (m.t === "refill") {
        // On their feet, at the Ember Den's cashier: their total, up to what they are topped up to for free.
        if (!seated) { if (q.pending === NONE && !(q.purse >= q.full)) job("top", q); return false; }
        if (rules.playing || blind?.active || feltOf(q) >= setup.stack) return false;
        // Their own chips beside the felt first, then from their total.
        rules.topUp(q.seatId, 0, setup.stack);
        draw(q, 0);
        return true;
      }
      if (m.t.startsWith("bl-")) {
        const seat = seatOf(q);
        backIn(q);
        if (blind && seat >= 0) blind.message(seat, m, at);
        return false;
      }
      if (m.t === "seed" || m.t === "reveal") {
        const e = proof && proof.lay.nonce === m.n ? proof.asked.find((x) => x.id === q.id) : null;
        if (!e) return false;
        if (m.t === "seed") {
          if (proof.phase !== "commit" || e.state !== "asked") return false;
          if (m.c === null) e.state = "passed"; else { e.state = "committed"; e.commitment = m.c; }
        } else {
          if (proof.phase !== "reveal" || e.state !== "committed") return false;
          if (PROOF.seedCommit(index, proof.lay.nonce, proof.lay.deck, e.seat, m.s) === e.commitment) { e.state = "revealed"; e.seed = m.s; } else e.state = "invalid";
        }
        advanceProof(at);
        return true;
      }
      if (!seated) return false;
      // Read: the page hears the state again (`you.ack`), whether the act was taken or refused.
      q.ack = m.v;
      if (m.v < turn.from || m.v > rules.version || m.h !== rules.snapshot(null).hand || turn.id !== q.seatId || q.standing) return true;
      try { act(q.seatId, m.a, m.n); } catch { return true; }
      if (at > turn.actionAt) q.bank = Math.max(0, q.bank - (at - turn.actionAt));
      afterChange(at);
      return true;
    },
    /** The table to `at`: hands dealt, NPCs played and clocks run out as they come due; true on any change. */
    step(at) {
      let changed = release(at);
      if (changed) dealNow(at);
      if (!blind?.active && seatClaims(at)) changed = true;
      for (let guard = 0; guard < 64; guard++) {
        if (!rules.playing) {
          // Woken with nobody here (`wakeAt`): the hand is over, and no other is dealt.
          if (!connected) break;
          // A host gone while choosing the rules stands, their chair left empty: the choice passes to the person seated
          // longest (`rehost`), or with nobody seated the table is its NPCs' again. Nothing is dealt until a host chooses.
          if (setup.awaiting) {
            const host = people.get(setup.host);
            if (host && (host.forgotten || !host.connected && at - host.awayAt >= AWAY_MS)) { standUp(host); people.delete(host.id); changed = true; continue; }
            if (passChoice(at)) changed = true;
            break;
          }
          // Nobody seated: the NPCs alone deal nothing here (each page plays them for itself).
          // A seat asked for during the last hand by someone still here is given now (its taker hosting and choosing):
          // the hand's start that would have given it never comes to a table nobody sits at.
          if (!setup.host) {
            let given = false;
            for (const q of people.values()) if (seatOf(q) < 0 && q.pending !== NONE && q.connected && sitDown(q, q.pending, at)) given = true;
            if (!given) break;
            changed = true;
            continue;
          }
          if (!nextHandAt) nextHandAt = at + FIRST_DEAL_MS;
          if (!blind?.active && at < nextHandAt - (proofsEnabled || proof ? PROOF_LEAD : 0)) { if (shown.over && at >= shown.over.seen) tell(at); break; }
          if (!(blind && blind.active)) {
            prepareSeats(at);
            if (setup.awaiting || !setup.host) break;
            // A changed button or dealt roster invalidates even a completed proof.
            if (proof && !sameProofDeal()) {
              const seats = nextDeal().seats;
              const left = proof.asked.filter(e => e.state === "committed" && seats[e.seat] !== `u${e.id}`);
              for (const e of left) pause(e);
              misdeal(at, "roster-changed", "before-deal", left.map(e => e.seat));
              proof = null; changed = true;
            }
          }
          // A blind table sets up its hand for two or more people (poker-blind.js); it deals once every page agrees the deck.
          if (blind && (blind.active || blindEnabled && at >= nextHandAt && dealable() >= 2)) {
            if (!blind.active) {
              prepareSeats(at);
              buttonDeck = RULES.shuffledDeck();
              const roster = blindRoster();
              if (roster.filter((r) => r.person).length >= 2) { blind.begin(at, roster); changed = true; }
            }
            if (blind.active) {
              if (blind.step(at)) { changed = true; nextHandAt = at + FIRST_DEAL_MS; continue; }
              if (!blind.ready) break;
              startHand(at, "blind");
              changed = true;
              afterChange(at);
              continue;
            }
          }
          // The next hand's deal is proved first when two or more people would be dealt in (`beginProof`).
          if (!blindEnabled && proofsEnabled && !proof && at >= nextHandAt - PROOF_LEAD && dealable() >= 2) { buttonDeck = RULES.shuffledDeck(); beginProof(at); changed = true; }
          if (advanceProof(at)) changed = true;
          if (at < nextHandAt || proof && proof.phase !== "done") { if (shown.over && at >= shown.over.seen) tell(at); break; }
          startHand(at);
          changed = true;
          afterChange(at);
          continue;
        }
        if (blind && blind.active && blind.step(at)) { changed = true; afterChange(at); continue; }
        syncTurn(at);
        if (turn.seat < 0 || at < turn.dueAt) break;
        if (!play(at)) continue;
        changed = true;
        afterChange(at);
      }
      // Moved with nobody here (an alarm): the pause a return shifts by is from now, not from when the last page left.
      if (changed && !connected) pausedAt = at;
      return changed;
    },
    running: () => connected > 0,
    nextTickIn(at) {
      // (waiting on a host's rules, or with nobody seated, nothing comes due but a host going away)
      let due = rules.playing ? turn.seat >= 0 ? turn.dueAt : at + TICK_MS : setup.awaiting ? at + AWAY_MS : !setup.host ? at + AWAY_MS : nextHandAt || at + FIRST_DEAL_MS;
      // (a claimed chair is given as its NPC's result has been seen)
      const claim = !rules.playing && shown.over && shown.over.seen > at && [...people.values()].some((q) => q.pending >= 0 && q.connected) ? shown.over.seen : Infinity;
      // (and so is what each seat holds told, for the leaderboard)
      const result = !rules.playing && setup.host && shown.over && shown.over.seen > at ? shown.over.seen : Infinity;
      if (!rules.playing && !setup.awaiting && setup.host) {
        if (proof && proof.phase !== "done") due = proof.phase === "commit" ? proof.commitEnd : proof.revealEnd;
        else if (proofsEnabled && !proof && nextHandAt && at < nextHandAt - PROOF_LEAD) due = Math.min(due, nextHandAt - PROOF_LEAD);
      }
      if (blind?.active) due = rules.playing ? Math.min(due, at + TICK_MS) : at + TICK_MS;
      return Math.max(1, Math.min(due, releaseAt(), claim, result) - at);
    },
    stateFor,
    state: () => stateFor(null),
    motion: () => false,
    /** When a hand a person is dealt into next comes due while nobody follows the table, or a seat is let go there (the host's alarm), else 0. */
    wakeAt(at) {
      if (connected) return 0;
      if (!peopleInHand()) { const due = releaseAt(); return due < Infinity ? Math.max(due, 1) : 0; }
      syncTurn(at);
      if (blind?.active) return Math.max(1, Math.min(blind.wakeAt(), turn.seat >= 0 ? turn.dueAt : Infinity));
      return turn.seat >= 0 ? Math.max(turn.dueAt, 1) : at;
    },
    /** The table's record while a person is seated (null otherwise): enough to carry on the same hand after a restart. */
    save() {
      if (![...people.values()].some((q) => seatOf(q) >= 0)) return null;
      return { v: 1, rules: rules.dump(), people: [...people.values()].map((q) => PERSON.map((k) => q[k])), turn: { ...turn }, nextHandAt, live, pausedAt, shown: shown.dump(), setup: { ...setup }, sat, held: [...held], debts: [...debts],
        blind: blind ? blind.dump() : null, buttonDeck, proof, dealt, record, lastHand, misdealAt, misdealReason, lastMisdeal };
    },
    restore(data, at) {
      if (!data || data.v !== 1) return;
      rules.load(data.rules);
      people.clear();
      for (const row of data.people) {
        const q = Object.fromEntries(PERSON.map((k, i) => [k, row[i]]));
        // Every socket went with the old object: whoever was here is away from now, until their page joins again.
        if (q.connected) q.awayAt = at;
        q.connected = false;
        q.seedPause |= 0; q.seedMisses |= 0;
        people.set(q.id, q);
      }
      Object.assign(turn, data.turn);
      // (a record from before a turn kept the version it opened at)
      if (!Number.isSafeInteger(data.turn.from)) turn.from = turn.version;
      if (data.shown) shown.load(data.shown);
      nextHandAt = data.nextHandAt; live = data.live; pausedAt = data.pausedAt || at;
      // A record from before tables had rules: nobody hosts, and the first to sit again does.
      if (data.setup) Object.assign(setup, data.setup);
      // (nor had one kept before `applied` any NPCs still to be seated)
      if (data.setup && data.setup.applied === undefined) setup.applied = setup.bots;
      hurried.clear(); cutHand = -1;
      sat = Number.isSafeInteger(data.sat) ? data.sat : 0;
      // What the host had still to run is asked for again in its order: every sitting paid in before anyone draws anew.
      held.clear(); debts.clear(); queue = [];
      for (const [id, seat] of data.held || []) held.set(id, seat);
      for (const [id, owed] of data.debts || []) for (const d of owed) owe(id, d.sid, d.op, d.stack, d.ends);
      for (const q of people.values()) {
        if (!Number.isInteger(q.style)) q.style = -1; if (!Number.isSafeInteger(q.since)) q.since = 0;
        if (!q.full) q.full = FREE;
        if (!Array.isArray(q.ends)) q.ends = [];
        if (q.out !== 1 && q.out !== 2) q.out = 0; if (!Number.isSafeInteger(q.outAt)) q.outAt = 0;
        // Seated since before players had a total (their chips there go with the seat), or a draw under way: asked for again.
        if (typeof q.sid !== "string" || !q.sid) { q.sid = crypto.randomUUID(); q.op = q.done = q.want = q.due = 0; q.away = false; q.purse = -1; }
        if (seatOf(q) >= 0) { if (q.want) job("buy", q, { want: q.want }); else if (q.purse < 0) job("read", q); }
      }
      if (!data.setup) rehost();
      proof = data.proof || null; dealt = data.dealt || null; record = data.record || null; lastHand = data.lastHand || "";
      misdealAt = data.misdealAt || 0; misdealReason = data.misdealReason || "";
      lastMisdeal = data.lastMisdeal || null;
      if (blind) blind.load(data.blind || null, at);
      // A blind hand not yet dealt is set up again with the pages that come back.
      // Every page went with the old object: a proof under way starts over with them.
      if (proof && proof.phase !== "done") proof = null;
      buttonDeck = proof ? data.buttonDeck || null : null;
    },
    /** Messages for particular pages, as [[account ids], message] (a blind table's events, game-host.js `outbox`). */
    outbox() {
      const out = blindOut.splice(0);
      if (blind) for (const [seats, msg] of blind.outbox()) {
        const ids = [];
        for (const seat of seats) { const st = rules.snapshot(null).seats[seat], q = st ? personAt(st.id) : null; if (q && q.connected) ids.push(q.id); }
        if (ids.length) out.push([ids, msg]);
        const observers = [...watchers, ...[...people.values()].filter(q => q.connected && !ids.includes(q.id)).map(q => q.id)];
        if (observers.length) out.push([observers, publicBlind(msg)]);
      }
      return out;
    },
    /** The kept records written or dropped since the last call, as [key, value or null] pairs (game-host.js `kept`). */
    keptWrites: () => keptOut.splice(0),
    /** A record too old to resume (game-host.js): a hand it had dealt verifiably is void, and the log opens its whole
     * deck, so nobody has to trust that it was not thrown away for how it would have run. */
    voided(data, at) {
      if (data && data.blind && blind) {
        const fresh = rules.dump();
        rules.load(data.rules); blind.load(data.blind, at); blind.expire(at); rules.load(fresh);
        return;
      }
      if (!data || !data.dealt || !data.record) return;
      const d = data.dealt;
      lastMisdeal = data.lastMisdeal || null;
      misdeal(at, "restored-stale", "after-deal", [], { ...data.record, at,
        openings: d.perm.map((position, slot) => ({ slot, position, card: d.lay.cards[position], salt: d.lay.salts[position] })) });
    },
    /** The accounts' records changed since the last call, as [account id, record] pairs (game-host.js writes them). */
    accountWrites() {
      const out = [...writes];
      writes.clear();
      return out;
    },
    /** The changes to players' chips since the last call, for the host to run in order (`run`), and each one's answer. */
    jobs() { const out = queue; queue = []; return out; },
    ran(j, r, at) {
      // (a page walking the floor holds no sitting, nor does its balance)
      const q = people.get(j.id), here = !!q && q.sid === j.sid, read = (r) => { q.purse = r ? r.chips : 0; q.away = !!r && r.away; q.rest = r ? r.out : 0; q.full = r ? r.full : FREE; q.given = r ? r.given : 0; };
      if (here && r && j.ends) heard(q, j.ends.at(-1)[0]);
      // (a hand's winnings may have raised what they are topped up to)
      if (j.t === "hold") { const more = here && !!r && r.full > q.full; if (more) q.full = r.full; return more; }
      if (j.t === "cash") {
        const owed = (debts.get(j.id) || []).filter((d) => d.sid !== j.sid);
        if (owed.length) debts.set(j.id, owed); else debts.delete(j.id);
        if (!q || !q.forgotten) recordAccount(j.id);
        if (!q || q.sid) return false;
        read(r);
        return true;
      }
      if (!here) return false;
      read(r);
      if (j.t === "top") { q.tops++; q.topped = r ? r.got : 0; }
      if (j.t === "buy") {
        if (!q.want || j.op !== q.op) return false;
        q.want = 0; q.done = j.op;
        if (r && r.got) { seatChips(q, r.got); keep(q); }
        // (the host whose chips have come: the table opens)
        if (setup.opening && q.id === setup.host && !rules.playing) { openTable(at); afterChange(at); }
      }
      return true;
    },
    owes,
    /** Drops an account (DELETE /api/me): its seat at once between hands, else at the next hand's start, its turns
     * checked or folded meanwhile, and nothing more written for it. True when the table changed. */
    forget(id, at) {
      writes.delete(id); held.delete(id); debts.delete(id);
      const q = people.get(id);
      if (!q) return false;
      q.forgotten = true; q.pending = NONE;
      if (seatOf(q) < 0) { people.delete(id); return false; }
      if (!rules.playing && !(blind && blind.active)) { standUp(q); people.delete(id); return true; }
      if (turn.id === q.seatId) turn.dueAt = at;
      return true;
    },
    /** The table's public summary for the lobby: who sits where with what, the pot and the phase; never a card in hand. */
    summary(at) {
      const s = rules.snapshot(null);
      let seated = 0, free = 0;
      const seats = s.seats.map((x) => {
        if (!x) { free++; return null; }
        if (!x.bot) seated++;
        const o = !x.bot ? personAt(x.id) : null;
        return { name: x.name, bot: x.bot, style: o && o.style >= 0 ? o.style : x.style, stack: x.stack, roundBet: x.roundBet, totalBet: x.totalBet, inHand: x.inHand, folded: x.folded };
      });
      return { v: 1, table: index, hand: s.hand, phase: s.phase, pot: s.pot, board: s.board, blinds: s.blinds, seats, people: seated, free, watching: connected, at };
    },
    /** What the Inspector shows of a table: never a card. */
    inspect() {
      const s = rules.snapshot(null);
      return { hand: s.hand, phase: s.phase, people: s.seats.filter((x) => x && !x.bot).length, npcs: s.seats.filter((x) => x && x.bot).length, watching: connected,
        // Misdeals and void hands in the last day: an unusual rate is the owner's to look into.
        misdeals: misdealTimes.length, proving: proof ? proof.phase : null };
    },
    debug: { rules, people, turn, setup, get proof() { return proof; }, get record() { return record; }, misdeal, get blind() { return blind; }, blindDrop }
  };
};

export const poker = {
  id: "poker", code: 3, version: 1, venues: VENUES, tickMs: TICK_MS, stateEvery: 40,
  // Anyone may watch (a signed-out page follows as a watcher); the host keeps a record for each account (`accounts`);
  // the Worker serves the tables' summaries for the lobby (`lobby`, game-summaries.js).
  // `durable`: the host writes the game's record and the accounts' records together, confirmed before the state goes out.
  watchers: true, accounts: true, lobby: true, durable: true,
  // Kept records (game-host.js `kept`), each prefix swept that long after the moment in its key.
  kept: { "hand:": HAND_KEEP_MS, "misdeal:": MISDEAL_KEEP_MS },
  keptLimits: { "hand:": HANDS_KEPT, "misdeal:": MISDEALS_KEPT },
  // At most 24 watchers a table; the other sockets are signed-in players', and a player takes a watcher's place.
  // A blind table's shuffle transcript is a few hundred KB (260 proved switches); every other message is short.
  limits: { sockets: 48, watchers: 24, chars: 96 },
  buckets: { poker: { rate: 4, burst: 8 } },
  bucketOf: () => "poker",
  // The host runs the tables' changes to players' chips (poker-bank.js). What a seat holds is only for the leaderboard: one
  // the database does not take is let go, never holding up the changes behind it.
  run: (env, job) => job.t === "hold" ? run(env.DB, job).catch(() => null) : run(env.DB, job),
  parse, create
};
