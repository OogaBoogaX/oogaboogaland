// The high roller tables' NPCs (src/js/poker-mind.js): a table's mind learns how each seat plays from the public
// actions alone, keeps it across a save, plays only legal moves, and beats the Ember Den's other NPCs.
import { test as check } from "node:test";
import assert from "node:assert/strict";
import "../../src/js/math.js";
import "../../src/js/poker-rules.js";
import "../../src/js/poker-mind.js";

const RULES = globalThis.BL.pokerRules, MIND = globalThis.BL.pokerMind;
// Every test deals the same cards and makes the same choices every run.
const test = (name, body) => check(name, () => {
  const random = Math.random;
  Math.random = globalThis.BL.math.mulberry32(7);
  globalThis.crypto.getRandomValues = (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 0x100000000; return a; };
  try { body(); } finally { Math.random = random; delete globalThis.crypto.getRandomValues; }
});
// A table of `ids`, each played by `play(table, id)` until `hands` hands are over, every stack back to `stack` before each.
const session = (ids, play, hands, stack = 1000, mind = MIND.create()) => {
  const t = RULES.create(), net = Object.fromEntries(ids.map((id) => [id, 0]));
  t.watch(mind.hear);
  ids.forEach((id, i) => t.join(id, id, true, i));
  const settle = () => { for (const s of t.snapshot().seats) if (s) { net[s.id] += s.stack - stack; t.rebuy(s.id, stack); } };
  for (let n = 0; n < hands; n++) {
    settle();
    t.start();
    while (t.playing) { const v = t.snapshot(), p = v.seats[v.turn]; play(t, p.id, mind); }
  }
  settle();
  return { net, mind };
};

test("a mind counts each seat's play from the table's public actions", () => {
  // A maniac who always raises, a rock who folds whatever it faces, and two players who only call.
  const style = { maniac: "raise", rock: "fold", a: "call", b: "call" };
  const { mind } = session(Object.keys(style), (t, id) => {
    const l = t.snapshot(id).legal, want = style[id];
    if (want === "raise" && l.canRaise) t.act(id, "raise", l.max > l.min * 3 ? l.min : l.max);
    else if (want === "fold" && l.call) t.act(id, "fold");
    else t.act(id, l.check ? "check" : "call");
  }, 60);
  const maniac = mind.read("maniac"), rock = mind.read("rock"), caller = mind.read("a");
  assert.equal(maniac.hands, 60);
  assert.ok(maniac.pfr > 0.8 && maniac.aggr > 0.8, `the maniac reads as one: ${JSON.stringify(maniac)}`);
  assert.ok(rock.vpip < 0.15 && rock.pfr < 0.1, `the rock reads as one: ${JSON.stringify(rock)}`);
  assert.ok(caller.vpip > 0.8 && caller.pfr < 0.1 && caller.aggr < 0.2 && caller.fold < 0.2, `a caller reads as one: ${JSON.stringify(caller)}`);
  assert.equal(mind.read("stranger").hands, 0, "someone never dealt in reads as the prior");
});

test("a mind's memory goes into the table's record and comes back whole, and a damaged record is left out", () => {
  const { mind } = session(["x", "y", "z"], (t, id) => RULES.botAction(t, id), 40);
  const again = MIND.create();
  again.load(JSON.parse(JSON.stringify(mind.dump())));
  assert.deepEqual(again.dump(), mind.dump());
  for (const id of ["x", "y", "z"]) assert.deepEqual(again.read(id), mind.read(id));
  const bad = mind.dump();
  bad.people[0][1][3] = -1; bad.people[1] = ["w", [1, 2]]; bad.hand = { raises: "no" };
  again.load(bad);
  assert.equal(again.size, 1, "only the sound row is kept");
  again.load(null);
  assert.equal(again.size, 0);
});

test("a mind keeps at most MEMORY people, forgetting whoever it saw least recently", () => {
  const mind = MIND.create();
  for (let i = 0; i < MIND.MEMORY + 5; i++) mind.hear({ t: "deal", ids: [`p${i}`, "regular"], big: 10 });
  assert.equal(mind.size, MIND.MEMORY);
  assert.equal(mind.read("p0").hands, 0, "the oldest is forgotten");
  assert.equal(mind.read("regular").hands, MIND.MEMORY + 5, "one seen every hand is kept");
});

test("high roller NPCs play only legal moves and beat the Ember Den's other NPCs", () => {
  const ids = ["den-0", "mind-1", "den-2", "mind-3", "den-4", "mind-5"];
  const { net } = session(ids, (t, id, mind) => {
    if (!id.startsWith("mind")) return RULES.botAction(t, id);
    const d = mind.decide(t, id);
    assert.ok(d, "a decision on its turn");
    t.act(id, d.action, d.amount);
  }, 1500);
  const minds = ids.filter((id) => id.startsWith("mind")).reduce((n, id) => n + net[id], 0);
  assert.ok(minds > 0, `the minds come out ahead: ${JSON.stringify(net)}`);
  assert.equal(MIND.create().decide(RULES.create(), "nobody"), null, "off turn, no decision");
});

test("a hand's standing and its fit to a board", () => {
  // Card numbers: rank r of suit s is s * 13 + r - 2.
  const c = (r, s) => s * 13 + r - 2;
  assert.ok(MIND.standing(c(14, 0), c(14, 1)) < 0.01, "aces are the top");
  assert.ok(MIND.standing(c(7, 0), c(2, 1)) > 0.95, "seven-two offsuit is near the bottom");
  const board = [c(13, 0), c(8, 1), c(3, 2)];
  assert.equal(MIND.fit(c(13, 1), c(9, 3), board, 3), 3, "top pair is strong");
  assert.equal(MIND.fit(c(8, 0), c(9, 3), board, 3), 2, "middle pair is weaker");
  assert.equal(MIND.fit(c(10, 0), c(4, 0), [c(13, 0), c(8, 0), c(3, 2)], 3), 1, "four to a flush is a draw");
  assert.equal(MIND.fit(c(10, 0), c(4, 0), [c(13, 0), c(8, 0), c(3, 2), c(2, 3), c(5, 1)], 5), 0, "a missed draw on the river is nothing");
});

test("a mind forgets a seat whole, its part in the hand under way too, and dumps only the ids it is told to keep", () => {
  const mind = MIND.create();
  mind.hear({ t: "deal", ids: ["u9", "bot-1", "u8"], big: 10 });
  mind.hear({ t: "act", id: "u9", street: 0, kind: "raise", call: 10, pot: 15 });
  mind.hear({ t: "act", id: "bot-1", street: 0, kind: "call", call: 20, pot: 45 });
  const kept = mind.dump((id) => id !== "u8");
  assert.deepEqual(kept.people.map(([id]) => id).sort(), ["bot-1", "u9"]);
  assert.ok(!JSON.stringify(kept).includes("u8"), "a seat not kept is in neither the counts nor the hand");
  mind.forget("u9");
  assert.equal(mind.read("u9").hands, 0);
  assert.ok(!JSON.stringify(mind.dump()).includes("u9"), "nor anywhere after it is forgotten, though it raised");
  mind.hear({ t: "act", id: "u9", street: 0, kind: "raise", call: 10, pot: 60 });
  assert.equal(mind.read("u9").hands, 0, "and it learns nothing more of that seat in the hand");
});
