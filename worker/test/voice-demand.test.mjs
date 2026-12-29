// Contract between the optional receiver planner and a versioned authority. Synthetic traffic only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceDelivery } from "../src/voice-demand.js";

function fixture(count = 2) {
  const local = new Map(), calls = [];
  const f = { enabled: false, local, calls, signal: async () => "answer", live: true,
    state: { eligible: Array.from({ length: count }, (_, i) => ({ id: i + 1, gen: 1 })),
      subscriptions: [], pending: false, closing: false } };
  const authority = {
    delivery: () => f.live ? f.state : null,
    async drop(key, id, gen) {
      calls.push(["drop", id, gen]);
      if (f.state.closing) return false;
      f.state.subscriptions = f.state.subscriptions.filter(s => s.id !== id || s.gen !== gen);
      return true;
    },
    async pull(key, id, gen) {
      calls.push(["pull", id, gen]);
      f.state.subscriptions.push({ id, gen });
      f.state.pending = !f.noOffer;
      return { id, mid: "private", version: gen, offer: f.noOffer ? null : { ticket: "ticket", sdp: "offer" } };
    },
    async answer(key, ticket, sdp) {
      calls.push(["answer", ticket, sdp]);
      f.state.pending = false;
      return f.live && ticket === "ticket" && sdp === "answer";
    }
  };
  f.sync = voiceDelivery(authority, { preferences: () => local, suppress: () => f.enabled, signal: t => f.signal(t) });
  return f;
}

test("contract: serialize a receiver, recheck after signalling and undo suppression immediately on rollback", async () => {
  const f = fixture(), started = Promise.withResolvers(), resume = Promise.withResolvers();
  f.enabled = true;
  f.signal = async t => {
    started.resolve(t);
    await resume.promise;
    return "answer";
  };
  const first = f.sync();
  assert.deepEqual(await started.promise, { id: 1, gen: 1, mid: "private", offer: "offer" });
  assert.equal((await f.sync()).status, "busy");
  f.local.set(1, { muted: true });
  f.local.set(2, { volume: 0 });
  resume.resolve();
  assert.deepEqual(await first, { status: "ready", pulls: 1, closes: 1, answers: 1,
    eligible: 2, demand: 0, withheld: 2, allEligibleExceedLimit: false });
  assert.deepEqual(f.state.subscriptions, []);
  f.enabled = false;
  assert.equal((await f.sync()).pulls, 2);
  assert.deepEqual(f.state.subscriptions, f.state.eligible);
  assert.equal((await f.sync()).pulls, 0);
});

test("rule: close replaced and revoked generations first, refuse partial delivery and respect cleanup", async () => {
  const f = fixture(199);
  f.state.subscriptions.push({ id: 2, gen: 0 }, { id: 201, gen: 1 }, { id: 1, gen: 1 });
  const limit = await f.sync();
  assert.equal(limit.status, "capacity");
  assert.equal(limit.demand, 199);
  assert.deepEqual(f.calls, [["drop", 2, 0], ["drop", 201, 1]]);
  assert.deepEqual(f.state.subscriptions, [{ id: 1, gen: 1 }]);
  f.state.eligible.length = 2;
  f.state.closing = true;
  assert.equal((await f.sync()).status, "cleanup");
  f.state.closing = false;
  assert.equal((await f.sync()).status, "ready");
  assert.deepEqual(f.calls[2], ["pull", 2, 1]);
});

test("rule: a lost mapping or stale assignment cannot report success or leak provider state", async () => {
  const f = fixture(1);
  f.noOffer = true;
  f.signal = async () => { throw new Error("private SDP"); };
  assert.deepEqual(await f.sync(), { status: "retry", pulls: 1, closes: 1, answers: 0 });
  assert.deepEqual(f.state.subscriptions, []);
  f.noOffer = false;
  f.signal = async () => { f.live = false; return "answer"; };
  assert.equal((await f.sync()).status, "retry");
  assert.equal((await f.sync()).status, "stale");
});

test("rule: constant publication churn yields after one full receiver replacement budget", async () => {
  const f = fixture(1);
  f.noOffer = true;
  f.signal = async () => { f.state.eligible[0].gen++; };
  const attempt = await f.sync();
  assert.deepEqual(attempt, { status: "retry", pulls: 64, closes: 64, answers: 0 });
});
