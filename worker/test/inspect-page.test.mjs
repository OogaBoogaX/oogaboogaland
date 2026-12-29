// Regression #1481. Drive the private page's own snapshot and update handlers with the Inspector's wire rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { PAGE } from "../src/inspect-page.js";
import { roomMetrics } from "../src/inspect-room.js";
import { absorb, cleanReport, LIMITS, STALE_MS } from "../src/inspector-logic.js";

const at = 1000000;
const report = (name, state, seen = at, cls = "Room") => absorb(null, cleanReport({ cls, name, version: "build123", state }), seen).row;
const player = (id, login, zone) => ({ id, login, zone, since: at - 1000, heard: at, voice: "off" });
const room = (name, rows, seen) => report(name, { status: rows.length ? "live" : "empty", rows, players: rows.length,
  maxPlayers: 32, sockets: rows.length, speaking: 0, listening: 0 }, seen);

function page(objects, events = []) {
  let socket;
  const elements = {};
  const document = {
    documentElement: { getAttribute: () => null, removeAttribute() {} },
    getElementById: (id) => elements[id] ||= { value: "", querySelectorAll: () => [], addEventListener() {} },
  };
  const script = [...PAGE.matchAll(/<script [^>]+>([\s\S]*?)<\/script>/g)].at(-1)[1];
  runInNewContext(script, { document, location: {}, WebSocket: class { constructor() { socket = this; } }, setInterval() {} });
  const send = (msg) => socket.onmessage({ data: JSON.stringify({ now: at, events: [], ...msg }) });
  send({ t: "snapshot", objects, events, limits: LIMITS });
  return { elements, send, update: (upsert, remove = [], now = at) => send({ t: "update", upsert, remove, now }) };
}

test("the private counts frame shows separate authorities without overwriting Room reports", () => {
  const { elements, send } = page([room("island", [player(1, "one", "outside")])]);
  send({ t: "owner-counts", counts: { at, roster: { status: "ready", revision: 8, at, accounts: 3, chatOnline: 0,
    owners: [{ name: "island", sampled: at, connected: 1, held: 1, pending: 1 }] }, movement: { status: "disabled" } } });
  assert.match(elements.owners.innerHTML, /island.*1 connected · 1 held · 1 transferring.*disabled/);
  const seats = owner => ({ owner, active: 4, held: 1, returning: 0, pending: 0, seats: 5 });
  send({ t: "owner-counts", counts: { at, roster: { status: "timed out" },
    sockets: { status: "ready", draining: true, homes: [{ home: 2, seats: 3 }], total: 3 }, movement: { status: "ready", owners: [seats(2), seats(1)],
    balancing: { status: "ready", limit: 32, moves: 3, repairs: 2, overflows: 1, owners: [
      { owner: 1, at: at - 5000, peak: 1.25, decision: "divert" }] } } } });
  assert.match(elements.owners.innerHTML, /timed out.*5 seats.*Density balancing.*2 \/ 32.*moves.*repairs.*overflows/);
  assert.match(elements.owners.innerHTML, /Socket homes.*3 seats · draining.*island:2.*3 \/ 32/);
  assert.match(elements.owners.innerHTML, /owner 2.*no sample.*owner 1.*divert · 1.25× peak pressure · 5s old at read/);
  assert.match(elements.zones.innerHTML, />one</);
});

test("contract: the page distinguishes new seats, recovered arrivals and independent roster revisions", () => {
  const r = room("island", [player(1, "one", "outside")]);
  r.state.draining = true;
  r.state.pressure = { at, cpu: null, partial: true, tickLate: 1.2, incoming: .1, outgoing: .5, backlog: .25, snapshotAge: .7 };
  r.state.crossing = { attempts: 4, recovered: 2, reconciled: 1, conflicts: 0, failed: 0, pending: 3, upgrading: 4, releasing: 1 };
  r.state.relay = { ready: true, revision: 10, checks: 3, repairs: 1, outages: 0 };
  const { elements, send } = page([r]);
  assert.match(elements.cards.innerHTML, /4 upgrading · 3 new seats · 1 releasing.*2 recovered.*3 checks · 1 repair requests/);
  assert.match(elements.cards.innerHTML, /draining · no new arrivals.*measured CPU.*unavailable.*socket bytes.*flush pressure/);
  for (const [revision, status] of [[11, "earlier"], [10, "same"], [9, "later"]]) {
    send({ t: "owner-counts", counts: { at, roster: { status: "ready", revision, at, accounts: 1, chatOnline: 0,
      owners: [{ name: "island", sampled: at, connected: 1, held: 0, pending: 0 }] }, movement: { status: "disabled" } } });
    assert.ok(elements.owners.innerHTML.includes(status + " revision · 10"));
  }
});

test("equal-time Room reports retain their own zones and count an account once across Rooms, games and voice", () => {
  const island = room("island", [player(1, "one", "casino"), player(2, "two", "factory")]);
  const aquarium = room("aquarium", [player(1, "one", "aquarium")]);
  aquarium.state.rows[0].voice = "speaking";
  aquarium.state.speaking = 1;
  const game = report("table", { status: "open", sockets: 1 }, at, "GameHost");
  const { elements: { zones, tiles }, update } = page([island, game, aquarium, room("copy:9", [])]);
  assert.match(zones.innerHTML, /Room:aquarium.*build123.*>aquarium<.*>one<.*Room:copy:9.*No players.*Room:island.*>casino<.*>one<.*>factory<.*>two</);
  assert.match(tiles.innerHTML, /<b>2<\/b><span>Room accounts.*<b>3<\/b><span>Room sockets.*<b>1<\/b><span>Room voice records.*<b>1<\/b><span>game sockets/);
  update([room("island", [], at - 1)]);
  assert.match(zones.innerHTML, /Room:island.*>casino</);
  assert.doesNotMatch(zones.innerHTML, /sock moved/);
  update([room("island", [player(2, "two", "casino")])], ["Room:copy:9"]);
  assert.match(zones.innerHTML, /Room:aquarium.*>one<.*Room:island.*sock moved.*>two</);
  assert.doesNotMatch(zones.innerHTML, /Room:copy:9/);
});

test("missing detail prevents an account total and stale detail stays visible but leaves the totals", () => {
  const { elements: { zones, tiles }, update } = page([room("island", [player(1, "one", "casino")]),
    report("aquarium", { status: "live", players: 1, sockets: 1 })]);
  assert.match(zones.innerHTML, /Room:aquarium.*Player detail unavailable.*Room:island.*>one</);
  assert.match(tiles.innerHTML, /<b>—<\/b><span>Room accounts/);
  const later = at + STALE_MS;
  update([room("aquarium", [player(2, "two", "aquarium")], later)], [], later);
  assert.match(zones.innerHTML, /Room:island.*stale \(live\).*5m\d+s ago.*>one</);
  assert.match(tiles.innerHTML, /<b>1<\/b><span>Room accounts.*<b>1<\/b><span>Room sockets/);
});

test("regression: one public venue preserves all 1000 bounded player rows while other report arrays stay capped", () => {
  const name = "timechain-sphere";
  const rows = Array.from({ length: 1000 }, (_, i) => ({ ...player(i + 1, "fixture" + i, "sphere:1"), home: "island:2", linked: true, here: 7, across: 3,
    unexpected: "private value" }));
  const state = { status: "live", maxPlayers: 1000, players: 1000, sockets: 1000, rows,
    seats: { venue: name, occupied: 1000, locks: 2,
      wire: { sends: 1000, sentBytes: 5000, failed: 0, roster: 500, rosterBytes: 3000, voice: 500, voiceBytes: 2000 },
      motion: { ticks: 4, receivers: 23, bytes: 5000, rows: 230, deferred: 3, failures: 1 } } };
  const sample = report(name, state);
  assert.equal(sample.state.rows.length, 1000);
  assert.doesNotMatch(JSON.stringify(sample), /private value/);
  const { elements: { zones, tiles, cards } } = page([sample]);
  assert.match(zones.innerHTML, />fixture999</);
  assert.match(zones.innerHTML, /seated by island:2 · sent 7 here \+ 3 from other homes/);
  assert.equal(sample.state.rows[999].home, "island:2");
  assert.match(tiles.innerHTML, /<b>1000<\/b><span>Room accounts/);
  assert.match(cards.innerHTML, /one Room · 2 room locks.*230 sent · 3 deferred · 1 failures.*1000 \/ 1000/);
  assert.match(cards.innerHTML, /venue roster.*500 sends · 3000 B.*voice control.*500 sends · 2000 B/);
  const reduced = page([report(name, { ...state, maxPlayers: 32 })]);
  assert.match(reduced.elements.cards.innerHTML, /968 over capacity/);
  assert.match(reduced.elements.zones.innerHTML, />fixture999</);
  assert.equal(report("island:1", state).state.rows.length, 64);
  assert.equal(report(name, { ...state, maxPlayers: 1001 }).state.rows, undefined);
  rows[999].id = 1;
  assert.equal(report(name, state).state.rows, undefined);
});

test("connected accounts exclude held rows and capacity includes unexpired traveller seats", () => {
  const r = room("island", [{ ...player(1, "one", "casino"), held: true }, { ...player(2, "two", "factory"), held: false }]);
  const meter = roomMetrics(at - 1000);
  meter.incoming("chat", "🐒");
  r.state.sample = meter.report();
  r.state.seats = { connected: 1, activeBodies: 0, held: 1, reserved: 1, expired: 0, commons: 0, otherSockets: 0, occupied: 3 };
  const { elements: { zones, cards, tiles } } = page([r]);
  assert.match(tiles.innerHTML, /<b>2<\/b><span>Room accounts.*<b>1<\/b><span>connected accounts/);
  assert.match(cards.innerHTML, /chat 1 \(4 B\).*admission.*3 \/ 32/);
  assert.match(zones.innerHTML, />one<.*>held</);
});

test("contract: the log names a move's two Rooms, its result and the time it took", () => {
  const fields = { from: "island:1", to: "arcade", home: "island:1", result: "refused", why: "Venue draining", ms: 40 };
  const { events } = cleanReport({ cls: "Room", name: "island:1", events: [{ at, kind: "move", id: 1, login: "one", fields }] });
  assert.deepEqual(events[0].fields, fields);
  const lines = page([], [{ seq: 1, cls: "Room", name: "island:1", key: "Room:island:1", ...events[0] }]).elements;
  assert.match(Object.values(lines).map(e => e.innerHTML || "").join(""), /island:1 → arcade · refused \(Venue draining\) · 40 ms · home island:1/);
});
