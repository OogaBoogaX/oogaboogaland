// FUD Island's runs (src/js/keep-fud.js over src/js/keep-fud-stages.js): the lobby's marker and its party of four,
// the slots, a stage's pass, gather and doorway, frozen members and their revive, a wipe's restart, a member leaving,
// runs kept apart, and what the Keep's object sends each page.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../../src/js/keep-layout.js";
import "../../src/js/keep-foes-sim.js";
import "../../src/js/keep-fud-stages.js";
import "../../src/js/keep-fud.js";
import { keep } from "../src/games/keep.js";

const A = globalThis.BL.keepFudStages, FUD = globalThis.BL.keepFud, { CONFIG, STAGES, LOBBY, SLOTS } = A, S = FUD.STATE;
// Where a player stands: on the lobby's marker, off it, and in a stage's room of a slot (local `x`, `z`).
const onMarker = (id, dx = 0) => ({ id, name: "p" + id, x: LOBBY.x + LOBBY.marker.x + dx, z: LOBBY.z + LOBBY.marker.z });
const inRoom = (id, slot, n, x = 0, z = 10) => ({ id, name: "p" + id, x: A.originX(slot, n) + x, z });
const inCircle = (id, slot, n) => { const C = STAGES[n].circle; return inRoom(id, slot, n, C.x, C.z); };
const run = (m, seconds, people, levelOf, dt = 0.1) => { for (let i = 0; i < Math.round(seconds / dt); i++) m.step(dt, typeof people === "function" ? people() : people, levelOf); };
const kinds = (state, kind) => state.ev.filter((e) => e[1] === kind);
// A run begun by players `ids`, each standing in its first room; returns the people list the test moves about.
const started = (m, ids, levelOf) => {
  const people = ids.map((id, i) => onMarker(id, i * 0.5 - 0.5));
  m.step(0.1, people, levelOf);
  for (const id of ids) assert.ok(m.ready(id, true));
  run(m, CONFIG.countdown + 0.2, people, levelOf);
  const r = m.runOf(ids[0]);
  assert.ok(r, "the run starts once the count is out");
  for (const p of people) Object.assign(p, inRoom(p.id, r.slot, 0, p.id % 4 - 1.5));
  return people;
};
// Plays on until the run is in `state`, striking down every enemy that comes up with `by`'s blows.
const fight = (m, people, by, state, seconds = 240) => {
  for (let i = 0; i < seconds * 10; i++) {
    m.step(0.1, people);
    const r = m.runOf(by);
    if (!r || r.state === state) return r;
    if (r.state === S.play) for (const k of r.foes.foes) if (!k.off && k.dead < 0) m.hit(by, k.f, 999, true);
  }
  assert.fail("the run never reached state " + state);
};

test("rule: the marker lists whoever stands on it, and the party is its first four", () => {
  const m = FUD.create({ seed: 3 }), people = [1, 2, 3, 4, 5].map((id, i) => onMarker(id, i * 0.4 - 0.8));
  m.step(0.1, people.slice(0, 2));
  assert.deepEqual(m.lobby().on.map((r) => r[0]), [1, 2]);
  assert.equal(m.lobby().count, -1, "nobody is ready: no count");
  m.step(0.1, people);
  const lobby = m.lobby();
  assert.deepEqual(lobby.on.map((r) => r[0]), [1, 2, 3, 4], "four at most");
  assert.deepEqual(lobby.over, [5], "the fifth is told the marker is full");
  assert.equal(m.ready(5, true), false, "and is not counted");
  for (const id of [1, 2, 3]) assert.ok(m.ready(id, true));
  run(m, CONFIG.countdown + 1, people);
  assert.equal(m.runOf(1), null, "one of the four not ready: nothing starts");
  assert.ok(m.ready(4, true));
  m.step(0.1, people);
  assert.ok(m.lobby().count > 0, "all four ready: the count runs");
  assert.ok(m.ready(4, false));
  m.step(0.1, people);
  assert.equal(m.lobby().count, -1, "unreadying calls it off");
  assert.ok(m.ready(4, true));
  run(m, CONFIG.countdown - 0.5, people);
  // Stepping off calls it off too: the three left are ready, so their own count starts afresh.
  run(m, 0.3, people.filter((p) => p.id !== 2));
  assert.equal(m.runOf(1), null);
  run(m, CONFIG.countdown + 0.2, people.filter((p) => p.id !== 2 && p.id !== 5));
  const r = m.runOf(1);
  assert.deepEqual(r.members.map((q) => q.id), [1, 3, 4], "the run locks whoever was on the marker");
  assert.equal(m.runOf(5), null);
  assert.equal(r.size, 3);
  assert.equal(r.mult, CONFIG.size[2]);
});

test("rule: a party's level blends its average and its highest, and its enemies take the nearest level 1 to 7", () => {
  assert.equal(FUD.partyLevel([4]), 4);
  assert.equal(FUD.partyLevel([2, 10]), 0.6 * 6 + 0.4 * 10);
  assert.equal(FUD.enemyLevel(FUD.partyLevel([2, 10])), 7, "7.6 is past the top");
  assert.equal(FUD.enemyLevel(FUD.partyLevel([1, 2, 3])), 2);
  assert.equal(FUD.enemyLevel(0.2), 1);
  const m = FUD.create({ seed: 5 }), levels = { 1: 3, 2: 8 };
  started(m, [1, 2], (id) => levels[id]);
  const r = m.runOf(1);
  assert.equal(r.level, FUD.enemyLevel(0.6 * 5.5 + 0.4 * 8));
  // Every enemy of the stage carries that level's hit points; the chairman several times a banker's.
  const banker = r.foes.foes.find((k) => r.posts[k.f].kind === "banker"), chair = r.foes.foes.find((k) => r.posts[k.f].kind === "chairman");
  assert.equal(banker.S.hp, A.LEVELS[r.level].hp);
  assert.ok(chair.S.hp > banker.S.hp);
  assert.equal(r.posts.filter((q) => q.kind === "chairman").length, 1, "one chairman whatever the party's size");
  assert.equal(r.posts.filter((q) => q.kind === "banker").length, [4, 6, 5].reduce((n, c) => n + Math.round(c * 1.5), 0), "bankers by the party's size");
});

test("rule: each run takes the lowest free slot, and a seventh party waits for one", () => {
  const m = FUD.create({ seed: 9 }), all = [];
  for (let i = 0; i < SLOTS; i++) {
    const p = onMarker(10 + i);
    m.step(0.1, [...all, p]);
    assert.ok(m.ready(p.id, true));
    run(m, CONFIG.countdown + 0.2, () => [...all, p]);
    assert.equal(m.runOf(p.id).slot, i, "slot " + i);
    Object.assign(p, inRoom(p.id, i, 0));
    all.push(p);
  }
  assert.equal(m.lobby().free, 0);
  const late = onMarker(99);
  m.step(0.1, [...all, late]);
  assert.ok(m.ready(99, true));
  run(m, CONFIG.countdown + 2, () => [...all, late]);
  assert.equal(m.runOf(99), null, "no slot: it waits");
  assert.equal(m.lobby().wait, 1);
  // The party in slot 2 leaves: the one waiting starts there.
  assert.ok(m.leave(12));
  run(m, 0.2, () => [...all.filter((p) => p.id !== 12), late]);
  assert.equal(m.runOf(99).slot, 2, "and starts in the slot that came free");
});

test("playthrough: a stage is passed, the circle fills only with everyone in it, the doorway leads to the next stage and the last to the end", () => {
  const m = FUD.create({ seed: 11 }), people = started(m, [1, 2]);
  let r = m.runOf(1);
  assert.equal(r.state, S.enter);
  run(m, CONFIG.setup + 0.3, people);
  assert.equal(r.state, S.play, "everyone in the room, then the setup's wait");
  assert.equal(m.runState(1).rows.length > 0, true, "the first wave is up");
  fight(m, people, 1, S.pass);
  let st = m.runState(1);
  assert.deepEqual(kinds(st, "pass")[0].slice(1), ["pass", 0, STAGES[0].xp], "the stage's experience is said");
  assert.deepEqual(st.rows, [], "its enemies are gone");
  assert.deepEqual(st.count, [3, 3]);
  // One in the circle alone fills nothing.
  Object.assign(people[0], inCircle(1, r.slot, 0));
  run(m, CONFIG.gather + 1, people);
  assert.equal(r.state, S.pass);
  assert.equal(m.runState(1).gather, 0);
  Object.assign(people[1], inCircle(2, r.slot, 0));
  run(m, CONFIG.gather / 2, people);
  const half = m.runState(1).gather;
  assert.ok(half > 0.3 && half < 0.7, "both in it: it fills");
  assert.deepEqual(m.runState(1).who.map((w) => w[3]), [1, 1]);
  Object.assign(people[1], inRoom(2, r.slot, 0));
  run(m, 0.5, people);
  assert.ok(m.runState(1).gather < half, "one steps out: it empties");
  assert.equal(m.through(1), false, "no doorway before it is open");
  Object.assign(people[1], inCircle(2, r.slot, 0));
  run(m, CONFIG.gather + 1.2, people);
  assert.equal(r.state, S.open);
  assert.ok(m.through(1));
  m.step(0.1, people);
  assert.equal(r.n, 0, "one through: the other is waited for");
  assert.ok(m.through(2));
  m.step(0.1, people);
  assert.equal(r.n, 1, "both through: the next stage");
  assert.equal(r.state, S.enter);
  run(m, CONFIG.setup + 1, people);
  assert.equal(r.state, S.enter, "nobody is in its room yet");
  for (const p of people) Object.assign(p, inRoom(p.id, r.slot, 1));
  run(m, CONFIG.setup + 0.3, people);
  assert.equal(r.state, S.play);
  fight(m, people, 1, S.pass);
  for (const p of people) Object.assign(p, inCircle(p.id, r.slot, 1));
  run(m, CONFIG.gather + 0.3, people);
  assert.ok(m.through(1) && m.through(2));
  m.step(0.1, people);
  st = m.runState(1);
  assert.equal(st.state, S.done, "after the last stage the run is done");
  assert.deepEqual(kinds(st, "done")[0].slice(1), ["done", CONFIG.runXp]);
  assert.equal(m.lobby().free, SLOTS - 1, "its slot is kept for its last word");
  run(m, CONFIG.done + 0.3, people);
  assert.equal(m.runOf(1), null);
  assert.equal(m.runState(1), null);
  assert.equal(m.lobby().free, SLOTS, "then freed");
});

test("rule: a wipe fails the stage, and the retry starts that stage again, not the run", () => {
  const m = FUD.create({ seed: 13 }), people = started(m, [1, 2]);
  const r = m.runOf(1);
  run(m, CONFIG.setup + 0.3, people);
  fight(m, people, 1, S.pass);
  for (const p of people) Object.assign(p, inCircle(p.id, r.slot, 0));
  run(m, CONFIG.gather + 0.3, people);
  m.through(1); m.through(2);
  for (const p of people) Object.assign(p, inRoom(p.id, r.slot, 1));
  run(m, CONFIG.setup + 0.5, people);
  assert.equal(r.n, 1);
  assert.equal(r.state, S.play);
  assert.ok(m.down(1));
  m.step(0.1, people);
  assert.equal(r.state, S.play, "one still stands");
  assert.equal(m.down(1), false, "nobody falls twice");
  assert.ok(m.down(2));
  m.step(0.1, people);
  assert.equal(r.state, S.failed, "everyone frozen: the stage is failed");
  assert.deepEqual(kinds(m.runState(1), "fail")[0].slice(1), ["fail", 1, "wipe"]);
  assert.ok(m.retry(1));
  m.step(0.1, people);
  assert.equal(r.state, S.failed, "the other has not answered");
  assert.ok(m.retry(2));
  m.step(0.1, people);
  assert.equal(r.n, 1, "the same stage");
  assert.equal(r.state, S.enter);
  const st = m.runState(1);
  assert.deepEqual(kinds(st, "restart")[0].slice(1), ["restart", 1]);
  assert.deepEqual(st.who.map((w) => w[2]), [0, 0], "everyone on their feet");
  assert.deepEqual(st.count, [0, STAGES[1].script.of], "its counters back at none");
  // Left unanswered, it starts again by itself.
  run(m, CONFIG.setup + 0.5, people);
  m.down(1); m.down(2);
  m.step(0.1, people);
  assert.equal(r.state, S.failed);
  run(m, CONFIG.retry + 0.3, people);
  assert.equal(r.state, S.enter);
  assert.equal(r.n, 1);
});

test("rule: a revive counts only held beside the frozen member for its whole time", () => {
  const m = FUD.create({ seed: 17 }), people = started(m, [1, 2]);
  const r = m.runOf(1);
  run(m, CONFIG.setup + 0.3, people);
  // Player 2 falls at the room's middle; the stage's enemies are put back to waiting so the test's players stand alone.
  for (const k of r.foes.foes) k.off = true;
  Object.assign(people[1], inRoom(2, r.slot, 0, 0, 0));
  m.step(0.1, people);
  assert.equal(m.revive(1, 2, true), false, "nobody is frozen yet");
  assert.ok(m.down(2));
  assert.equal(m.revive(2, 2, true), false, "not by the frozen one");
  // Held from across the room: nothing.
  Object.assign(people[0], inRoom(1, r.slot, 0, 9, 9));
  assert.ok(m.revive(1, 2, true));
  run(m, CONFIG.revive.hold + 1, people);
  assert.equal(r.members[1].frozen, true, "out of range");
  assert.equal(m.runState(1).who[1][7], 0);
  // Beside them, but let go before the time is up.
  Object.assign(people[0], inRoom(1, r.slot, 0, 1, 0));
  run(m, CONFIG.revive.hold - 0.6, people);
  assert.ok(m.runState(1).who[1][7] > 0.5, "the hold shows");
  assert.ok(m.revive(1, 2, false));
  run(m, 1, people);
  assert.equal(r.members[1].frozen, true, "let go too soon");
  // Held again, stepping away part-way empties it.
  assert.ok(m.revive(1, 2, true));
  run(m, CONFIG.revive.hold - 0.6, people);
  Object.assign(people[0], inRoom(1, r.slot, 0, 9, 9));
  run(m, 0.3, people);
  Object.assign(people[0], inRoom(1, r.slot, 0, 1, 0));
  run(m, 1, people);
  assert.equal(r.members[1].frozen, true);
  run(m, CONFIG.revive.hold, people);
  assert.equal(r.members[1].frozen, false, "held the whole time beside them");
  assert.deepEqual(kinds(m.runState(2), "revive")[0].slice(1), ["revive", 2, 1, CONFIG.revive.health]);
});

test("rule: a member who leaves or goes quiet gives up the run, and the rest go on", () => {
  const m = FUD.create({ seed: 19 }), people = started(m, [1, 2, 3]);
  const r = m.runOf(1), mult = r.mult;
  run(m, CONFIG.setup + 0.3, people);
  assert.ok(m.leave(2));
  assert.equal(m.runOf(2), null);
  assert.equal(m.runState(2), null, "they get nothing more of it");
  assert.deepEqual(kinds(m.runState(1), "left")[0].slice(1), ["left", 2]);
  assert.equal(r.mult, mult, "the run's size stays as it started");
  // Player 3's page goes quiet: after the wait they are let go too.
  const rest = people.filter((p) => p.id === 1);
  run(m, CONFIG.away - 1, rest);
  assert.ok(m.runOf(3), "not before the time is up");
  run(m, 1.3, rest);
  assert.equal(m.runOf(3), null);
  assert.deepEqual(r.members.map((q) => q.id), [1]);
  assert.equal(r.state, S.play, "the run goes on");
  // The last one leaving ends it and frees its slot.
  assert.ok(m.leave(1));
  assert.equal(m.lobby().free, SLOTS);
});

test("rule: two runs never see each other's enemies or events", () => {
  const m = FUD.create({ seed: 23 }), a = started(m, [1]);
  const b = [onMarker(2)];
  m.step(0.1, [...a, ...b]);
  m.ready(2, true);
  run(m, CONFIG.countdown + 0.2, () => [...a, ...b]);
  Object.assign(b[0], inRoom(2, m.runOf(2).slot, 0));
  const both = () => [...a, ...b];
  run(m, CONFIG.setup + 2, both);
  const ra = m.runOf(1), rb = m.runOf(2), sa = m.runState(1), sb = m.runState(2);
  assert.notEqual(ra.slot, rb.slot);
  assert.notEqual(sa.id, sb.id);
  assert.deepEqual(sa.who.map((w) => w[0]), [1]);
  assert.deepEqual(sb.who.map((w) => w[0]), [2]);
  assert.ok(sa.rows.length && sb.rows.length);
  const half = A.SPAN / 2;
  assert.ok(sa.rows.every((row) => Math.abs(row[1] - A.originX(ra.slot, 0)) < half), "run 1's enemies stand in its own room");
  assert.ok(sb.rows.every((row) => Math.abs(row[1] - A.originX(rb.slot, 0)) < half), "run 2's in its own");
  const seen = new Set(sa.ev.map((e) => e[0]));
  assert.ok(sb.ev.every((e) => !seen.has(e[0])), "no event of one is in the other's");
  // A blow lands only on one's own run's enemy: bringing run 1's first down leaves run 2's standing.
  assert.equal(m.hit(1, sa.rows[0][0], 999, true), true);
  assert.equal(rb.foes.foes[sa.rows[0][0]].dead, -1);
  // Run 1's enemies hunt player 1 alone.
  run(m, 3, both);
  assert.ok(m.runState(1).rows.every((row) => row[10] === 0 || row[10] === 1));
  assert.ok(m.runState(2).rows.every((row) => row[10] === 0 || row[10] === 2));
});

test("rule: a seed replays a run", () => {
  const play = () => {
    const m = FUD.create({ seed: 31, seq: 100 }), people = started(m, [1, 2]), out = [];
    run(m, CONFIG.setup + 0.3, people);
    for (let i = 0; i < 200; i++) {
      // The two circle the room's middle so the enemies have something to chase.
      people[0].x = A.originX(0, 0) + Math.cos(i / 9) * 4; people[0].z = Math.sin(i / 9) * 4;
      m.step(0.1, people);
      if (i === 60) m.hit(1, 0, 999, true);
      if (i % 20 === 0) out.push(JSON.stringify(m.runState(1)));
    }
    return out;
  };
  assert.deepEqual(play(), play());
});

test("rule: Bitcoin is dead counts five obituaries, each over when its gravediggers are down or its time is up, with tombstones named before they land", () => {
  const m = FUD.create({ seed: 37 }), people = started(m, [1]), r = m.runOf(1), sc = STAGES[1].script;
  run(m, CONFIG.setup + 0.3, people);
  fight(m, people, 1, S.pass);
  Object.assign(people[0], inCircle(1, r.slot, 0));
  run(m, CONFIG.gather + 0.3, people);
  m.through(1);
  Object.assign(people[0], inRoom(1, r.slot, 1, 0, 0));
  run(m, CONFIG.setup + 0.5, people);
  assert.equal(r.state, S.play);
  assert.deepEqual(m.runState(1).count, [0, sc.of]);
  assert.ok(m.runState(1).foes.every((f) => f[0] === "gravedigger"));
  // The first obituary is left to run out its time: nobody strikes a gravedigger.
  const tombs = new Map();
  const watch = () => { for (const e of m.runState(1).ev) if (e[1] === "tomb" && !tombs.has(e[0])) tombs.set(e[0], { tile: e[2], at: e[3], said: r.t }); };
  for (let i = 0; i < (sc.cap + 1) * 10 && m.runState(1).count[0] < 1; i++) { m.step(0.1, people); watch(); }
  assert.deepEqual(m.runState(1).count, [1, sc.of], "its time up, it is survived");
  assert.ok(r.t - r.playAt >= sc.cap - 0.5, "not before its time");
  assert.ok(m.runState(1).fev.some((e) => e[1] === "shot"), "a gravedigger threw its dirt");
  assert.ok(tombs.size >= 5, "tombstones fell");
  const T = sc.tiles;
  for (const t of tombs.values()) {
    assert.ok(Number.isInteger(t.tile) && t.tile >= 0 && t.tile < T.nx * T.nz, "on a tile of the floor");
    assert.ok(t.at - t.said >= sc.tomb.warn - 0.25, "named before it lands");
  }
  // The rest are fought: each over as its gravediggers go down.
  let seen = 1;
  for (let i = 0; i < 3000 && r.state === S.play; i++) {
    m.step(0.1, people);
    for (const k of r.foes.foes) if (!k.off && k.dead < 0) m.hit(1, k.f, 999, true);
    const n = m.runState(1).count[0];
    assert.ok(n === seen || n === seen + 1, "one at a time");
    seen = n;
  }
  assert.equal(r.state, S.pass);
  assert.equal(seen, sc.of);
  assert.equal(kinds(m.runState(1), "obit").at(-1)[2], sc.of);
});

test("rule: a run's enemies keep inside their room, off its pillars, and go round them", () => {
  const m = FUD.create({ seed: 41 }), people = started(m, [1]), r = m.runOf(1), stage = STAGES[0], ox = A.originX(r.slot, 0);
  // Player 1 stands behind a pillar from the far end's posts.
  Object.assign(people[0], inRoom(1, r.slot, 0, -7.5, 4));
  run(m, CONFIG.setup + 0.3, people);
  let reached = false;
  for (let i = 0; i < 300; i++) {
    m.step(0.1, people);
    for (const k of r.foes.foes) {
      if (k.off || k.dead >= 0) continue;
      assert.ok(Math.abs(k.x - ox) <= stage.room.w / 2 && Math.abs(k.z) <= stage.room.d / 2, "inside the walls");
      for (const s of stage.solids) assert.ok(Math.hypot(k.x - ox - s.x, k.z - s.z) >= s.r + k.S.r - 0.05, "off the pillars");
      if (Math.hypot(k.x - people[0].x, k.z - people[0].z) < k.S.reach) reached = true;
    }
  }
  assert.ok(reached, "one comes round to them");
});

test("rule: the Keep gives each page the lobby and its own run, never another's", () => {
  const game = keep.create(), a = { id: 1, display: "Ann" }, b = { id: 2, display: "Bo" }, c = { id: 3, display: "Cy" };
  let now = 1e6;
  for (const p of [a, b, c]) game.join(p, now);
  assert.equal(game.running(now), false, "nobody on FUD Island: no tick");
  assert.equal(keep.parse({ t: "fudpos", x: "a", z: 0 }), null, "a stand is checked");
  assert.ok(keep.parse({ t: "fudpos", x: 0, z: 0 }).x > 3000, "and held to FUD Island's rooms");
  assert.equal(keep.parse({ t: "fudhit", f: 9999, n: 1 }), null);
  assert.equal(keep.parse({ t: "fudrevive", id: "x", on: 1 }), null);
  const say = (p, m) => game.message(p, keep.parse(m), now);
  const stand = (p, q) => say(p, { t: "fudpos", x: q.x, z: q.z });
  game.message(a, keep.parse({ t: "lv", lv: 6 }), now);
  stand(a, onMarker(1));
  assert.equal(game.running(now), true, "someone in the lobby: it ticks");
  game.step(now += 100);
  assert.deepEqual(game.stateFor(c, now).fud.lobby.on, [[1, 0, "Ann"]], "everyone sees the lobby");
  say(a, { t: "fudready", on: 1 });
  for (let i = 0; i < (CONFIG.countdown + 0.3) * 10; i++) { stand(a, onMarker(1)); game.step(now += 100); }
  const ra = game.stateFor(a, now).fud.run;
  assert.ok(ra, "player 1's run");
  assert.equal(ra.level, 6, "at the level their page said");
  assert.equal(game.stateFor(b, now).fud.run, null, "nobody else gets it");
  assert.equal(game.state().fud.run, null);
  assert.ok(game.stateFor(b, now).lv, "with the rest of the land's state");
  // A second run beside it.
  stand(b, onMarker(2));
  game.step(now += 100);
  say(b, { t: "fudready", on: 1 });
  for (let i = 0; i < (CONFIG.countdown + 0.3) * 10; i++) { stand(a, inRoom(1, 0, 0)); stand(b, onMarker(2)); game.step(now += 100); }
  for (let i = 0; i < (CONFIG.setup + 1) * 10; i++) { stand(a, inRoom(1, 0, 0)); stand(b, inRoom(2, 1, 0)); game.step(now += 100); }
  const sa = game.stateFor(a, now).fud.run, sb = game.stateFor(b, now).fud.run;
  assert.equal(sa.slot, 0); assert.equal(sb.slot, 1);
  assert.deepEqual(sa.who.map((w) => w[0]), [1]);
  assert.deepEqual(sb.who.map((w) => w[0]), [2]);
  assert.equal(sa.state, S.play);
  assert.ok(sa.rows.length > 0);
  // A blow goes to one's own run, and its fall names whose it was.
  say(a, { t: "fudhit", f: sa.rows[0][0], n: 64, mine: true });
  assert.ok(game.stateFor(a, now).fud.run.fev.some((e) => e[1] === "die" && e[3] === 1));
  assert.ok(!game.stateFor(b, now).fud.run.fev.some((e) => e[1] === "die"));
  // A page gone is out of its run once its time is up, and the land stops ticking when nobody is left there.
  say(b, { t: "fudleave" });
  assert.equal(game.stateFor(b, now).fud.run, null);
  game.leave(a);
  for (let i = 0; i < (CONFIG.away + 4) * 10; i++) game.step(now += 100);
  assert.equal(game.debug.fud.runOf(1), null);
  assert.equal(game.debug.fud.active(), false);
});

test("rule: the zones the halls report FUD Island's rooms under stand where the stages' own layout puts them", async () => {
  globalThis.window = globalThis;
  await import("../../src/js/zone-map.js");
  const halls = globalThis.BL.zoneMap.FRAME_SETS["keep-halls"], at = (zone) => halls.find((f) => f.zone === zone);
  assert.equal(at("byzantine-keep.hfudlobby").x, LOBBY.x);
  for (let slot = 0; slot < SLOTS; slot++) for (let n = 0; n < STAGES.length; n++) assert.equal(at(`byzantine-keep.hfud${slot}s${n}`).x, A.originX(slot, n), `slot ${slot} stage ${n}`);
  assert.equal(at("byzantine-keep.hfudend").x, A.END.x);
  assert.equal(halls.filter((f) => f.zone.startsWith("byzantine-keep.hfud")).length, 2 + SLOTS * STAGES.length);
});
