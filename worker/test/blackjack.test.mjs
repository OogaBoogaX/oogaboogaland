import test from "node:test";
import assert from "node:assert/strict";
import { blackjack, AWAY_MS, HOLD_MS } from "../src/games/blackjack.js";
import { createGameSummaries, keptSeat } from "../src/game-summaries.js";
import { memoryBank } from "../src/games/poker-bank.js";

const R = globalThis.BL.blackjackRules;
const ace = 12, ten = 8, seven = 5, six = 4, nine = 7, two = 0;
const deal = (cards, stack = 100, stake = 10) => {
  const game = R.create();
  game.join(0, "Ooga", false, stack);
  assert.ok(game.bet(0, stake, 1));
  // Arrange the private shoe in deal order. Every decision and settlement goes through the shared engine.
  const record = game.dump();
  record.deck = cards.slice().reverse(); game.restore(record);
  game.step(game.state.due);
  return game;
};
const rules = { min: 10, max: 1000, stack: 1000, act: 30, pace: 15, bots: 2 };
// The host chooses the rules, then everyone seated draws their chips.
const open = (host, p, bank, at, more) => {
  const settle = () => { for (let l = host.jobs(); l.length; l = host.jobs()) for (const j of l) host.ran(j, bank.run(j, at), at); };
  settle(); host.message(p, blackjack.parse({ t: "setup", ...rules, ...more }), at);
  const jobs = host.jobs();
  for (const j of jobs) host.ran(j, bank.run(j, at), at);
  settle(); return jobs.find(j => j.t === "buy");
};
const finish = game => {
  for (let i = 0; i < 32 && game.state.phase !== "result"; i++) game.step(game.state.due);
  assert.equal(game.state.phase, "result");
  return game.state.seats[0];
};

test("natural blackjack pays 3:2, two naturals push, and a soft 17 stands", () => {
  assert.equal(finish(deal([ace, ten, ten, nine])).stack, 115);
  assert.equal(finish(deal([ace, ten, ten, ace])).stack, 100);
  const game = deal([ten, ace, seven, six, two]);
  assert.deepEqual(game.snapshot().dealer, [ace, null]);
  assert.ok(!("deck" in game.snapshot()));
  assert.deepEqual(finish(game).hands.map(h => [h.outcome, h.paid]), [["Push", 10]]);
  assert.deepEqual(game.snapshot().dealer, [ace, six]);
});

test("split aces get a single card and ordinary odds; doubles need funds and stop after one card", () => {
  const split = deal([ace, ten, ace, nine, ten, ten]);
  assert.ok(split.act(0, "split", 5100));
  assert.equal(split.state.phase, "result", "a dealer standing on 19 settles with the hole card");
  assert.deepEqual(finish(split).hands.map(h => [h.outcome, h.paid]), [["Win", 20], ["Win", 20]]);
  const game = deal([seven, ten, seven, seven, two, two, ten, ten]);
  assert.ok(game.act(0, "split", 5200));
  assert.ok(!game.snapshot().actions.includes("split"));
  assert.ok(game.act(0, "double", 5300));
  assert.ok(game.act(0, "double", 5400));
  assert.equal(finish(game).stack, 140);
  const short = deal([six, ten, six, nine, ten], 10);
  assert.deepEqual(short.snapshot().actions, ["hit", "stand", "surrender"]);
  assert.equal(short.act(1, "hit", 5500), false);
  assert.ok(short.act(0, "hit", 5500));
  assert.equal(finish(short).stack, 0);
});

test("the dealer draws below 17, multiple aces soften, and bets use whole-chip payouts", () => {
  const game = deal([ten, ten, nine, six, ten]);
  assert.equal(game.leave(0), false);
  assert.equal(finish(game).stack, 110);
  assert.deepEqual(game.state.dealer, [ten, six, ten]);
  assert.equal(R.score([ace, ace, ace, nine]), 12);
  assert.equal(R.totalLabel([ace,six]), "7 / 17");
  assert.equal(R.totalLabel([ace,ace,six]), "8 / 18");
  assert.equal(R.totalLabel([ace,six,ten]), "17");
  assert.equal(R.totalLabel([ace,ten]), "21");
  assert.equal(R.totalLabel([ten,ten,six]), "26");
  const table = R.create();
  table.join(0, "Ooga", false, 30);
  for (const amount of [0, -2, 3, 9.5, 32, 1002]) assert.equal(table.bet(0, amount, 1), false);
  table.bet(0, 12, 100); table.bet(0, 20, 101);
  assert.equal(table.state.seats[0].stack, 10);
  assert.equal(table.state.due, 4100);
});

test("cash-out across a restart settles once and the same chips can fund a poker seat", () => {
  const name = "blackjack:blackjack-1:v1", account = { id: 7, login: "seven", display: "Seven" };
  const host = blackjack.create(10, {}, name), bank = memoryBank();
  host.join(account, 10); host.message(account, { t: "sit", seat: 0 }, 20);
  const buy = open(host, account, bank, 30);
  assert.equal(buy.venue, name);
  const v = host.stateFor(account).game.version;
  host.message(account, { t: "bet", n: 10, v }, 40);
  host.message(account, { t: "bet", n: 20, v }, 50);
  assert.equal(host.stateFor(account).game.seats[0].wager, 10);
  const stored = host.save(), again = blackjack.create(80, {}, name);
  again.restore(stored, 80); again.join(account, 80);
  again.message(account, { t: "leave" }, 90);
  let cash;
  for (let i = 0; i < 40 && !cash; i++) {
    again.step(again.wakeAt());
    for (const j of again.jobs()) {
      if (j.t === "cash") cash = j;
      else again.ran(j, bank.run(j), 100 + i);
    }
  }
  assert.ok(cash && [990, 1000, 1010, 1015].includes(cash.stack));
  const restart = blackjack.create(150, {}, name);
  restart.restore(again.save(), 150);
  bank.run(cash);
  const [retry] = restart.jobs();
  assert.deepEqual(retry, cash);
  restart.ran(retry, bank.run(retry), 160);
  assert.equal(bank.wallets.get(7).chips, cash.stack);
  assert.deepEqual(bank.wallets.get(7).play, {});
  assert.equal(bank.run({ ...buy, venue: "poker:table-1:v1", sid: "poker-seat", hold: 0, want: cash.stack }).got, cash.stack);
});


test("a round that brings a player to 10,000 unlocks it though the database is away, they lose chips after and the table restarts", () => {
  const name = "blackjack:blackjack-1:v1", account = { id: 9, login: "birch" }, bank = memoryBank(new Map([[9, { chips: 9500, play: {}, free: 0, unlocked: 0 }]]));
  const host = blackjack.create(10, {}, name);
  host.join(account, 10); host.message(account, { t: "sit", seat: 0 }, 20);
  open(host, account, bank, 30);
  host.message(account, { t: "bet", n: 100, v: host.stateFor(account).game.version }, 40);
  let hold;
  for (let i = 0; i < 60 && !hold; i++) { host.step(host.wakeAt()); hold = host.jobs().find((j) => j.t === "hold"); }
  assert.equal(hold.ends.at(-1)[1], hold.hold, "what the round left them with, never answered");
  // The round as a win of 600, then all but 50 lost, and the table started again.
  const stored = JSON.parse(JSON.stringify(host.save()));
  Object.assign(stored.people[0], { kept: 50, ends: [[4000, 1600], [4500, 50]] }); stored.game.seats[0].stack = 50;
  const again = blackjack.create(5000, {}, name);
  again.restore(stored, 5000); again.join(account, 5000); again.message(account, { t: "leave" }, 5010);
  for (let i = 0; i < 60 && Object.keys(bank.wallets.get(9).play).length; i++) { again.step(again.wakeAt()); for (const j of again.jobs()) again.ran(j, bank.run(j, 6000 + i), 6000 + i); }
  assert.deepEqual([bank.wallets.get(9).unlocked, bank.wallets.get(9).chips], [1, 8550]);
});

test("friends can place their first wagers together without accepting a stale amendment or prior round", () => {
  const host = blackjack.create(0, {}, "blackjack:blackjack-2:v1"), bank = memoryBank();
  const players = [{ id: 21, login: "cedar" }, { id: 22, login: "juniper" }];
  for (const [i, p] of players.entries()) {
    host.join(p, 0); host.message(p, { t: "sit", seat: i+2 }, 1);
    if (!i) open(host, p, bank, 2); else { const [buy] = host.jobs(); host.ran(buy, bank.run(buy), 2); }
  }
  const s = host.stateFor(players[0]).game;
  const wager = (n, round) => blackjack.parse({ t: "bet", n, v: s.version, round });
  host.message(players[0], wager(10, s.round), 3);
  host.message(players[1], wager(50, s.round+1), 3);
  assert.equal(host.stateFor(players[1]).game.seats[3].wager, 0);
  host.message(players[1], wager(50, s.round), 4);
  host.message(players[1], wager(100, s.round), 5);
  const seats = host.stateFor(players[0]).game.seats;
  assert.deepEqual(seats.slice(2,4).map(p => [p.wager,p.stack]), [[10,990],[50,950]]);
});

test("a hit or stand carries its accepted seat and revision, including after a restart", () => {
  const game = deal([two, ten, two, seven, two]);
  assert.equal(game.snapshot().signal, null);
  assert.ok(game.act(0, "hit", 6000));
  const signal = game.snapshot().signal;
  assert.deepEqual(signal, {seat:0, action:"hit", seq:game.state.version});
  assert.equal(game.act(1, "stand", 6100), false);
  const resumed = R.create(); resumed.restore(game.dump());
  assert.deepEqual(resumed.snapshot().signal, signal);
  assert.ok(resumed.act(0,"stand",7000));
  assert.deepEqual(resumed.snapshot().signal,{seat:0,action:"stand",seq:signal.seq+1});
});

test("joining beside a friend rechecks the seat and a neighbouring opening at the host", () => {
  const host = blackjack.create(0,{}, "blackjack:blackjack-2:v1");
  const alice = {id:8, login:"alice", display:"Alice"}, bob = {id:9,login:"bob",display:"Bob"};
  host.join(alice,0); host.join(bob,0);
  host.message(alice,{t:"sit",seat:2},1);
  const seat = host.summary(2,true).seats[2];
  assert.equal(typeof seat.person,"string"); assert.notEqual(seat.person,host.save().people[0].sid); assert.equal(seat.login,"alice");
  assert.equal(host.summary(2).seats[2].name,"Player 3");
  assert.equal(host.summary(2).seats[2].person,undefined);
  const restored=blackjack.create(2,{},"blackjack-1"), saved=structuredClone(host.save());
  restored.restore(saved,2); assert.equal(restored.summary(2,true).seats[2].person,seat.person);
  delete saved.people[0].token; restored.restore(saved,2);
  assert.match(restored.summary(2,true).seats[2].person,/^[a-f0-9-]{36}$/);
  assert.equal(host.stateFor({id:-1,watcher:true}).game.seats[2].person,undefined);
  assert.equal(blackjack.parse({t:"sit",seat:3,open:true,friend:alice.id,pair:true}),null);
  const request = j => blackjack.parse({t:"sit",seat:j,open:true,friend:seat.person,pair:true});
  host.message(bob,request(6),3);
  assert.equal(host.stateFor(bob).seat,-1);
  host.message(bob,request(1),4);
  assert.equal(host.stateFor(bob).seat,-1);
  host.message(bob,request(3),5);
  assert.equal(host.stateFor(bob).seat,3);
  const charlie = {id:10,login:"charlie"};
  host.join(charlie,6); host.message(charlie,request(3),7);
  assert.equal(host.stateFor(charlie).seat,-1);
  assert.equal(host.stateFor(bob).seat,3);
  const ends = [null,{},null,null,null,{}, {person:8}];
  assert.equal(R.fits(ends,0,8),false);
  assert.equal(R.fits(ends,0,0,true),false);
});

test("the named directory authenticates and limits each caller before reusing its separate edge entry", async () => {
  const entries = new Map(), waits = [];
  const cache = { match: async k => entries.get(k.url)?.clone(), put: async (k,r) => entries.set(k.url,r) };
  let id = 0, reads = 0, limited = false;
  const handle = createGameSummaries(() => cache, async () => id && { player:{id} });
  const env = { GAME_LIMITER:{limit:({key}) => { assert.equal(key,"seating:"+id); return {success:!limited}; }},
    GAMES:{idFromName:n=>n,get:()=>({summary:(_name,named)=>{ reads++; return {named}; }})} };
  const read = async (query="?seating=1") => {
    const url = new URL("https://island.example/api/games/blackjack"+query);
    const response = await handle(new Request(url),env,url,{waitUntil:p=>waits.push(p)});
    await Promise.all(waits);
    return response;
  };
  assert.equal((await read()).status,401); assert.equal(reads,0);
  for (id of [1,2]) {
    const response = await read();
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.equal((await response.json()).venues["blackjack-1"].named,true);
    assert.equal(reads,R.TABLES);
  }
  let admitted = true;
  env.ROOM = { getByName: () => ({ deckGuest: async () => admitted }) };
  const terrace = await read("?seating=high-rollers");
  assert.deepEqual(Object.keys((await terrace.json()).venues), ["hr-b1","hr-b2"]);
  assert.equal(terrace.headers.get("cache-control"),"private, no-store");
  admitted = false;
  assert.equal((await read("?seating=high-rollers")).status,403);
  limited=true; assert.equal((await read()).status,429);
  id=0; assert.equal((await read()).status,401);
  const publicRead=await read("");
  assert.equal((await publicRead.json()).venues["blackjack-1"].named,false);
  assert.equal(reads,2*R.TABLES+2);
});

test("the first to sit hosts: nothing is bet and no chips drawn until they choose the rules, which then hold", () => {
  const host = blackjack.create(0, {}, "blackjack:blackjack-3:v1"), bank = memoryBank(new Map([[31, { chips: 6000, play: {}, free: 0, unlocked: 0 }]]));
  const ash = { id: 31, login: "ash" }, elm = { id: 32, login: "elm" }, s = p => host.stateFor(p);
  for (const p of [ash, elm]) host.join(p, 0);
  host.message(ash, { t: "sit", seat: 2 }, 1); for (const j of host.jobs()) host.ran(j, bank.run(j, 1), 1);
  assert.deepEqual([s(ash).setup.host, s(ash).setup.awaiting, s(ash).game.seats[2].stack, s(ash).purse], [true, true, 0, 6000]);
  host.message(ash, blackjack.parse({ t: "bet", n: 10, v: s(ash).game.version, round: 0 }), 2);
  assert.equal(s(ash).game.seats[2].wager, 0);
  assert.equal(blackjack.parse({ t: "setup", ...rules, min: 15 }), null);
  open(host, elm, bank, 3); assert.equal(s(elm).setup.awaiting, true, "only the host chooses");
  open(host, ash, bank, 3, { min: 50, max: 500, stack: 5000, bots: 4 });
  const state = s(ash).game;
  assert.deepEqual([state.seats[2].stack, state.seats.filter(p => p?.bot).length, state.rules.min], [5000, 4, 50]);
  const bet = n => { host.message(ash, blackjack.parse({ t: "bet", n, v: s(ash).game.version, round: 0 }), 4); return s(ash).game.seats[2].wager; };
  assert.deepEqual([bet(10), bet(600), bet(500)], [0, 0, 500]);
  // Rules changed during a round wait for it to end.
  host.message(ash, blackjack.parse({ t: "setup", ...rules, min: 20 }), 5);
  assert.deepEqual([s(ash).game.rules.min, s(ash).setup.next], [50, true]);
});

test("a host who keeps others waiting hands the choice on, and an empty table forgets its rules", () => {
  const host = blackjack.create(0, {}, "blackjack:blackjack-3:v1"), bank = memoryBank();
  const ash = { id: 41, login: "ash" }, elm = { id: 42, login: "elm" };
  const pay = at => { for (let l = host.jobs(); l.length; l = host.jobs()) for (const j of l) host.ran(j, bank.run(j, at), at); };
  for (const [i, p] of [ash, elm].entries()) { host.join(p, 0); host.message(p, { t: "sit", seat: 2 + i }, 10); pay(10); }
  host.step(60009); assert.equal(host.stateFor(ash).setup.host, true);
  host.step(60010); assert.deepEqual([host.stateFor(ash).setup.host, host.stateFor(elm).setup.host], [false, true]);
  open(host, elm, bank, 60020, { min: 100 });
  host.message(elm, { t: "leave" }, 60030); pay(60030);
  assert.deepEqual([host.stateFor(ash).setup.host, host.stateFor(ash).game.rules.min], [true, 100]);
  host.message(ash, { t: "leave" }, 60040); pay(60040);
  assert.deepEqual([host.stateFor(ash).game.rules.min, host.save()], [10, null]);
});

test("rule: a blackjack player whose page goes keeps the chair ten minutes, their hand played out and no round waiting on them", () => {
  for (const back of [true, false]) {
    let at = 1.7e12;
    const bank = memoryBank(), host = blackjack.create(at, {}, "blackjack:blackjack-1:v1");
    const a = { id: 1, login: "a", display: "A" }, b = { id: 2, login: "b", display: "B" };
    const settle = () => { for (let l = host.jobs(); l.length; l = host.jobs()) for (const j of l) host.ran(j, bank.run(j, at), at); };
    const run = (ms) => { for (const end = at + ms; at < end;) { at += 250; host.step(at); settle(); } };
    const say = (p, m) => { host.message(p, blackjack.parse(m), at); settle(); };
    const bet = (p) => { const s = host.stateFor(p).game; say(p, { t: "bet", v: s.version, round: s.round, n: 10 }); };
    host.join(a, at); host.join(b, at);
    say(a, { t: "sit", seat: 0 }); say(b, { t: "sit", seat: 2 }); open(host, a, bank, at, { bots: 0 });
    const chair = () => host.stateFor(b).game.seats[0];
    assert.deepEqual([host.stateFor(a).setup.host, host.wakeAt() > 0], [true, true]);
    bet(a); bet(b);
    const gone = at;
    host.leave(a, at);
    run(AWAY_MS - 1000);
    assert.ok(!chair().held, "not held yet: a reload is back by now");
    run(2000);
    assert.deepEqual([chair().held, chair().login, host.stateFor({ watcher: true }).game.seats[0].held], [gone + 600000, "a", undefined], "shown to signed-in pages alone");
    assert.deepEqual([host.stateFor(b).setup.host, host.seatKept(1)], [true, gone + 600000], "the table goes to whoever is still at it");
    // The round they were in ends on its clocks, and the next is dealt as soon as those here have bet.
    for (let i = 0; i < 400 && host.stateFor(b).game.phase !== "bets"; i++) run(250);
    bet(b);
    assert.ok(host.stateFor(b).game.due - at < 10000, "no round waits for a held chair's bet");
    const saved = JSON.parse(JSON.stringify(host.save()));
    run(gone + 540000 - at);
    assert.ok(chair().held);
    if (back) {
      assert.equal(host.join(a, at), true, "the others hear of it at once");
      assert.deepEqual([host.stateFor(a).seat, !!chair().held, host.stateFor(b).setup.host], [0, false, true]);
      run(120000);
      assert.equal(host.stateFor(a).seat, 0, "and is not let go after");
    } else {
      const chips = chair().stack;
      run(gone + 600000 - at - 250);
      assert.ok(chair(), "kept to the last");
      run(500);
      assert.deepEqual([chair(), host.seatKept(1), bank.wallets.get(1).chips], [null, 0, chips]);
      // Started again from its record with nobody there, the table lets both chairs go in their time.
      const asleep = blackjack.create(at, {}, "blackjack:blackjack-1:v1"), from = gone + 60000;
      asleep.restore(saved, from);
      assert.equal(asleep.seatKept(1), gone + 600000);
      const broke = blackjack.create(at, {}, "blackjack:blackjack-1:v1"), bare = structuredClone(saved);
      Object.assign(bare.game.seats[0], { stack: 0, wager: 0, sides: [0, 0], hands: [] });
      broke.restore(bare, from);
      assert.equal(broke.seatKept(1), 0, "a chair with nothing on it is kept for nobody");
      for (let t = asleep.wakeAt(), guard = 0; t && t < 2e12 && guard < 200; t = asleep.wakeAt(), guard++) { asleep.step(t); for (let l = asleep.jobs(); l.length; l = asleep.jobs()) for (const j of l) asleep.ran(j, bank.run(j, t), t); }
      assert.equal(asleep.save(), null);
    }
  }
  // Before the rules are chosen no chips are on the table, and the chair is let go at once.
  const host = blackjack.create(1, {}, "blackjack:blackjack-1:v1"), p = { id: 3, login: "c", display: "C" }, bank = memoryBank();
  const settle = (at) => { for (let l = host.jobs(); l.length; l = host.jobs()) for (const j of l) host.ran(j, bank.run(j, at), at); };
  host.join(p, 1); host.message(p, blackjack.parse({ t: "sit", seat: 1 }), 1); settle(1); host.leave(p, 1);
  assert.equal(host.wakeAt(), 1 + AWAY_MS);
  host.step(1 + AWAY_MS); settle(1 + AWAY_MS);
  assert.deepEqual([host.stateFor(p).seat, host.seatKept(3)], [-1, 0]);
  assert.equal(AWAY_MS + HOLD_MS, 600000);
});

test("rule: signing in finds the chair a table keeps, asking only tables the player's own chips are at", async () => {
  const asked = [];
  let play = {}, until = 0;
  const env = { DB: { prepare: () => ({ bind: (id) => ({ first: async () => id === 7 ? { play: JSON.stringify(play) } : null }) }) },
    GAMES: { idFromName: (name) => name, get: (name) => ({ seatKept: async (own, id) => { asked.push([own === name, name, id]); return name.startsWith("blackjack") ? until : 0; } }) } };
  assert.equal(await keptSeat(env, 8), null);
  assert.equal(await keptSeat(env, 7), null);
  assert.deepEqual(asked, [], "nobody without chips on a table wakes one");
  play = { "slots:b2:v1": {}, "poker:table-3:v1": {}, "blackjack:hr-b1:v1": {} };
  assert.equal(await keptSeat(env, 7), null);
  until = Date.now() + 90000;
  const found = await keptSeat(env, 7);
  assert.deepEqual([found.kind, found.venue, found.left > 89000 && found.left <= 90000], ["blackjack", "hr-b1", true], "the time left, whatever the page's clock says");
  assert.deepEqual(asked.slice(0, 2), [[true, "poker:table-3:v1", 7], [true, "blackjack:hr-b1:v1", 7]]);
  // A table that never answers holds nobody's sign-in up.
  env.GAMES.get = () => ({ seatKept: () => new Promise(() => {}) });
  assert.equal(await keptSeat(env, 7, 20), null);
});

test("a player who stands up before the deal keeps their bet and can sit back down and bet again", () => {
  const host = blackjack.create(0, {}, "blackjack:blackjack-4:v1"), bank = memoryBank(), oak = { id: 51, login: "oak" };
  const pay = at => { for (let l = host.jobs(); l.length; l = host.jobs()) for (const j of l) host.ran(j, bank.run(j, at), at); };
  host.join(oak, 0); host.message(oak, { t: "sit", seat: 3 }, 1); open(host, oak, bank, 2);
  const chips = host.stateFor(oak).game.seats[3].stack + bank.wallets.get(51).chips;
  const bet = at => { const s = host.stateFor(oak); host.message(oak, { t: "bet", n: 10, v: s.game.version, round: s.game.round }, at); return host.stateFor(oak).game.seats[3].wager; };
  assert.equal(bet(3), 10);
  // Standing up before the deal takes the bet back with the rest of the stack: nothing is lost.
  host.message(oak, { t: "leave" }, 4); pay(4);
  assert.deepEqual([host.stateFor(oak).seat, bank.wallets.get(51).chips], [-1, chips]);
  host.message(oak, { t: "sit", seat: 3 }, 5); open(host, oak, bank, 5);
  assert.equal(host.stateFor(oak).seat, 3);
  assert.equal(bet(6), 10);
  // Back while the last sitting is still being paid in: seated again as soon as it is.
  const again = blackjack.create(0, {}, "blackjack:blackjack-4:v1"); again.join(oak, 0);
  again.message(oak, { t: "sit", seat: 3 }, 1); open(again, oak, bank, 2); again.message(oak, { t: "leave" }, 3);
  again.message(oak, { t: "sit", seat: 3 }, 4);
  for (let l = again.jobs(); l.length; l = again.jobs()) for (const j of l) again.ran(j, bank.run(j, 5), 5);
  assert.equal(again.stateFor(oak).seat, 3);
});

test("a round that settles when a player's account goes on the last turn is told to the others", () => {
  const name = "blackjack:blackjack-3:v1", bank = memoryBank(), cedar = { id: 21, login: "cedar" }, juniper = { id: 22, login: "juniper" };
  const first = blackjack.create(0, {}, name);
  first.join(cedar, 0); first.message(cedar, { t: "sit", seat: 2 }, 1); open(first, cedar, bank, 2, { bots: 0 });
  first.join(juniper, 3); first.message(juniper, { t: "sit", seat: 3 }, 3);
  for (let l = first.jobs(); l.length; l = first.jobs()) for (const j of l) first.ran(j, bank.run(j, 4), 4);
  // Both stand on 17 and the dealer shows an 8 over a ten: nothing to draw once the last turn ends.
  const stored = JSON.parse(JSON.stringify(first.save()));
  const eight = 6; stored.game.deck = [ten, ten, eight, seven, seven, ten].reverse();
  const host = blackjack.create(5, {}, name); host.restore(stored, 5); host.join(cedar, 5); host.join(juniper, 5);
  for (const p of [cedar, juniper]) { const s = host.stateFor(p).game; host.message(p, blackjack.parse({ t: "bet", n: 10, v: s.version, round: s.round }), 6); }
  let at = 6;
  for (let i = 0; i < 40 && host.stateFor(cedar).game.turn !== 2; i++) host.step(at = Math.max(at + 1, host.wakeAt()));
  host.jobs();
  host.message(cedar, blackjack.parse({ t: "act", a: "stand", v: host.stateFor(cedar).game.version }), at + 1);
  assert.equal(host.stateFor(cedar).game.turn, 3);
  host.forget(juniper.id, at + 2);
  const game = host.stateFor(cedar).game, hold = host.jobs().find(j => j.t === "hold" && j.id === cedar.id);
  assert.equal(game.phase, "result");
  assert.ok(hold, "the player left at the table is told the round's end");
  assert.equal(hold.hold, game.seats[2].stack);
});

test("chips that come home from another table can be drawn at a seat that had none of them", () => {
  const bank = memoryBank(new Map([[61, { chips: 1000, play: {}, free: 1000, unlocked: 0 }]])), fir = { id: 61, login: "fir" };
  bank.run({ t: "buy", id: 61, venue: "poker:table-1:v1", sid: "poker-seat", op: 1, hold: 0, want: 1000 });
  const host = blackjack.create(0, {}, "blackjack:blackjack-6:v1");
  host.join(fir, 0); host.message(fir, { t: "sit", seat: 3 }, 1); open(host, fir, bank, 2);
  const s = () => host.stateFor(fir);
  assert.deepEqual([s().game.seats[3].stack, s().purse, s().afar], [0, 0, 1000]);
  bank.run({ t: "cash", id: 61, venue: "poker:table-1:v1", sid: "poker-seat", op: 1, stack: 1000 });
  host.message(fir, { t: "refill" }, 3); for (const j of host.jobs()) host.ran(j, bank.run(j, 4), 4);
  assert.deepEqual([s().game.seats[3].stack, s().afar], [1000, 0]);
});

test("a shoe of six decks is dealt hand after hand and shuffled only once its cut card is out", () => {
  const game = R.create(); let now = 1000, shoes = 1, hands = 0;
  game.join(0, "Ooga", false, 1e6, now); game.setBots(5, i => "Ooga " + i);
  assert.ok(game.state.ready - now > R.SHUFFLE_S * 1000);
  game.bet(0, 10, now); game.botsBet(now);
  assert.ok(game.state.due >= game.state.ready, "nothing is dealt before the shuffle is done");
  for (let last = game.snapshot().shoe.left; hands < 60; hands++) {
    game.step(now = game.state.due);
    while (game.state.phase !== "bets") { const s = game.snapshot(); if (s.turn === 0) game.act(0, "stand", now); else game.step(now = s.due); }
    const s = game.snapshot();
    if (s.shoe.n === shoes) {
      assert.ok(s.shoe.left < last && s.shoe.left > game.state.cut, "the shoe carries over");
    } else {
      assert.equal(s.shoe.n, ++shoes); assert.ok(last - s.shoe.left < 0); assert.equal(s.shoe.left, R.SHOE - 1);
    }
    last = s.shoe.left;
    game.bet(0, 10, now); game.botsBet(now);
  }
  assert.ok(shoes > 3 && shoes < 12, shoes + " shoes in 60 hands");
});

test("a shoe played to its last card finishes the round from the cards already played", () => {
  const game = R.create(); game.join(0, "Ooga", false, 1000); game.bet(0, 10, 1);
  const record = game.dump(); record.deck = [six, seven, ten, ten, six, seven].reverse(); game.restore(record);
  game.step(game.state.due);
  assert.ok(game.act(0, "hit", 5000)); if (game.state.phase === "players") game.act(0, "hit", 6000);
  finish(game);
  const on = [...game.state.dealer, ...game.state.seats[0].hands[0].cards], all = [...on, ...game.state.deck];
  for (let c = 0; c < 52; c++) assert.ok(all.filter(x => x === c).length <= 6);
});

test("the first decision waits for the dealer to look under a ten, and under an ace once insurance closes", () => {
  const due = up => deal([nine, up, ten, six]).state.due;
  assert.equal(due(ten) - due(nine), R.PEEK_S * 1000);
  const game = deal([nine, ace, ten, six]), s = game.state;
  assert.equal(s.phase, "insurance"); assert.equal(s.due - s.dealt, R.INSURE_MS);
  assert.ok(game.insure(0, false, s.dealt)); assert.equal(s.due, s.dealt, "the window closes once everyone has answered");
  game.step(s.due);
  assert.equal(s.phase, "players"); assert.equal(s.due - s.dealt, R.PEEK_S * 1000 + s.rules.act * 1000);
});

test("an ace up opens insurance to everyone at once: 2 to 1 on a dealer blackjack, even money on a player's", () => {
  const insured = deal([ten, ace, nine, ten]), s = insured.state;
  assert.deepEqual(insured.snapshot().dealer, [ace, null]);
  assert.ok(insured.insure(0, true, s.dealt)); assert.equal(s.seats[0].stack, 85);
  assert.equal(insured.insure(0, false, s.dealt), false, "answered once");
  insured.step(s.due);
  assert.equal(s.phase, "result"); assert.equal(s.seats[0].stack, 100, "the insurance makes up the lost hand");
  const declined = deal([ten, ace, nine, ten]);
  declined.step(declined.state.due);
  assert.equal(declined.state.seats[0].stack, 90, "no answer is no insurance");
  const even = deal([ace, ace, ten, six]);
  assert.ok(even.insure(0, true, even.state.dealt));
  assert.equal(even.state.seats[0].hands[0].outcome, "Even money"); assert.equal(even.state.seats[0].stack, 110);
  const lapsed = deal([ten, ace, nine, six, ten]);
  assert.ok(lapsed.insure(0, true, lapsed.state.dealt)); lapsed.step(lapsed.state.due);
  assert.equal(lapsed.state.phase, "players"); assert.equal(lapsed.state.seats[0].stack, 85, "taken at once without a dealer blackjack");
  assert.equal(finish(lapsed).stack, 105);
});

test("a restored insurance decision honours a committed wager once on the host's next step", () => {
  const game = deal([seven, ace, six, nine]);
  const old = game.dump(), p = old.seats[0];
  old.phase = "insurance"; old.dealer = [ace, ten]; old.dealt = 5000;
  p.stack -= 5; p.extras.push({ kind: "Insurance", bet: 5, paid: 0 });
  game.restore(old);
  assert.deepEqual(game.snapshot().dealer, [ace, null]);
  assert.equal(game.act(0, "insure", 5000), false);
  assert.ok(game.step(game.state.due));
  assert.equal(game.state.phase, "result"); assert.equal(game.state.seats[0].stack, 100);
  game.restore(game.dump()); game.step(game.state.due);
  assert.equal(game.state.seats[0].stack, 100);
});

test("a bust, a blackjack and a surrender are settled the moment they happen, not at the round's end", () => {
  const bust = deal([ten, nine, six, seven, ten]);
  assert.ok(bust.act(0, "hit", 5000)); assert.equal(bust.state.seats[0].hands[0].outcome, "Bust"); assert.equal(bust.state.seats[0].stack, 90);
  assert.equal(finish(bust).stack, 90, "nothing more at the end");
  const natural = deal([ace, nine, ten, seven]);
  assert.equal(natural.state.seats[0].hands[0].outcome, "Blackjack"); assert.equal(natural.state.seats[0].stack, 115);
  assert.equal(finish(natural).stack, 115);
  const gave = deal([ten, ten, six, seven]);
  assert.ok(gave.act(0, "surrender", 5000)); assert.equal(gave.state.seats[0].stack, 95);
});

test("late surrender returns half, and pairs split again up to four hands", () => {
  const gave = deal([ten, ten, six, seven]);
  assert.ok(gave.act(0, "surrender", 5000)); assert.deepEqual(finish(gave).hands.map(h => [h.outcome, h.paid]), [["Surrender", 5]]);
  assert.equal(gave.state.dealer.length, 2, "no hand left to draw against");
  const eights = deal([six, ten, six, seven, six, six, six, ten, ten, ten], 1000);
  assert.ok(eights.act(0, "split", 5000)); assert.ok(eights.act(0, "split", 5100)); assert.ok(eights.act(0, "split", 5200));
  assert.equal(eights.state.seats[0].hands.length, 4); assert.ok(!eights.snapshot().actions.includes("split"));
  assert.deepEqual(eights.state.seats[0].hands.map(h => h.from), [undefined, 0, 0, 0]);
});

test("Perfect Pairs and 21+3 pay on the first cards, and their stakes are checked", () => {
  const C = (rank, suit) => suit * 13 + rank;
  assert.deepEqual(R.pairs(C(5, 2), C(5, 2)), ["Perfect pair", 25]); assert.deepEqual(R.pairs(C(5, 1), C(5, 2)), ["Coloured pair", 12]);
  assert.deepEqual(R.pairs(C(5, 0), C(5, 2)), ["Mixed pair", 6]); assert.equal(R.pairs(C(5, 0), C(6, 0)), null);
  assert.deepEqual(R.threes(C(12, 3), C(0, 3), C(1, 3)), ["Straight flush", 40]); assert.deepEqual(R.threes(C(4, 0), C(4, 1), C(4, 2)), ["Three of a kind", 30]);
  assert.deepEqual(R.threes(C(2, 1), C(9, 1), C(5, 1)), ["Flush", 5]); assert.equal(R.threes(C(11, 0), C(12, 1), C(0, 2)), null);
  const game = R.create(); game.join(0, "Ooga", false, 100);
  assert.equal(game.bet(0, 10, 1, [20, 0]), false); assert.ok(game.bet(0, 10, 1, [10, 10])); assert.equal(game.state.seats[0].stack, 70);
  const record = game.dump(); record.deck = [C(5, 2), C(9, 0), C(5, 2), C(2, 1), ten].reverse(); game.restore(record); game.step(game.state.due);
  assert.deepEqual(game.state.seats[0].extras.map(x => [x.kind, x.outcome, x.paid]), [["Perfect Pairs", "Perfect pair", 260], ["21+3", "Lose", 0]]);
  assert.equal(blackjack.parse({ t: "bet", n: 10, v: 1, sides: [10, 7] }), null);
  assert.deepEqual(blackjack.parse({ t: "bet", n: 10, v: 1, sides: [10, 0] }).sides, [10, 0]);
});
