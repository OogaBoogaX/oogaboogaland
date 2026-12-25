// Browser contract for the site roster. No Worker, room, account or map connection is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../../src/js/site-roster.js";

const bea = { id: 2, generation: 1, display: "Bea", zone: "emberden" };
const fixture = () => {
  const events = [];
  const roster = globalThis.BL.siteRoster.create(1, () => events.push("resync"), (row, joined) => events.push([row.id, joined]));
  const send = (revision, changes, full = false) => roster.apply({ revision, changes, full });
  return { roster, send, events };
};

test("contract: a lift, a replacement tab and a rename keep one entry and never ring the bell", () => {
  const { roster, send, events } = fixture();
  send(1, [{ ...bea, id: 1 }, { ...bea, x: 23, voice: true, token: "private" }], true);
  assert.deepEqual([...roster.rows.values()], [bea]);
  const downstairs = { ...bea, zone: "emberden-aquarium", generation: 2 };
  send(2, [downstairs]);
  send(3, [{ id: 2, generation: 1, left: true }]);
  assert.deepEqual([...roster.rows.values()], [downstairs]);
  send(4, [{ ...downstairs, display: "Bee" }]);
  assert.equal(roster.rows.get(2).display, "Bee");
  assert.deepEqual(events, []);
  send(5, [{ id: 2, generation: 2, left: true }]);
  send(6, [downstairs]);
  assert.equal(roster.rows.size, 0);
  send(7, [{ ...bea, generation: 3 }]);
  assert.deepEqual(events, [[2, false], [2, true]]);
  send(8, [{ ...bea, generation: 3, profile: "../other", outfit: 3 }]);
  assert.equal(roster.rows.get(2).profile, undefined);
  assert.equal(roster.rows.get(2).outfit, undefined);
  send(9, [{ ...bea, generation: 3, profile: "bea", outfit: 0, equipment: { item: "private" } }]);
  assert.deepEqual(roster.rows.get(2), { ...bea, generation: 3, profile: "bea", outfit: 0 });
});

test("contract: replay, gaps and malformed batches cannot publish partial membership", () => {
  const { roster, send, events } = fixture();
  send(6, [bea], true);
  assert.equal(send(6, [], true), false);
  assert.equal(roster.rows.size, 1);
  send(8, []);
  send(9, [bea]);
  send(7, [], true);
  assert.equal(roster.rows, null);
  assert.deepEqual(events, ["resync"]);
  send(9, [bea], true);
  assert.equal(roster.rows.size, 1);
  send(10, [{ ...bea, id: 3 }, { ...bea, zone: {} }]);
  assert.equal(roster.rows, null);
  assert.deepEqual(events, ["resync", "resync"]);
});

test("rule: pending welcomes retry on a budget and a disconnected page cannot resync through the next socket", () => {
  const timers = new Map(), attempts = [];
  const roster = globalThis.BL.siteRoster.create(1, () => attempts.push(true), () => assert.fail("unexpected bell"), {
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  });
  roster.apply({ pending: true });
  for (const delay of [2500, 5000, 10000]) {
    roster.apply({ unavailable: true });
    assert.equal(timers.size, 1);
    const [[fn, ms]] = timers;
    assert.equal(ms, delay);
    timers.delete(fn);
    fn();
  }
  assert.equal(timers.size, 0);
  assert.equal(attempts.length, 3);
  roster.apply({ verify: true, revision: 8 });
  assert.equal(attempts.length, 4);
  const [old] = timers.keys();
  roster.dispose();
  assert.equal(timers.size, 0);
  old();
  assert.equal(attempts.length, 4);
  assert.equal(roster.apply({ full: true, revision: 9, changes: [bea] }), false);
});
