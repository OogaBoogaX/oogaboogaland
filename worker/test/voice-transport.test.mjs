// Private service-binding client (#1489), with delayed and lost replies. Never contact a network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceTransport } from "../src/voice-transport.js";

function fixture(n = 1) {
  const calls = [], signalled = [], waits = [], local = new Map();
  const state = { eligible: Array.from({ length: n }, (_, i) => ({ id: i + 1, gen: 1 })), subscriptions: [] };
  const key = { id: 300, session: "private-session-300", owner: 1, generation: 1, zone: "outside" };
  const lease = { key, epoch: "fixture-epoch", expiresAt: 11000 };
  const f = { calls, waits, signalled, local, state, lease, now: 1000,
    async command(q) {
      calls.push(q);
      if (q.op === "delivery") return { ok: true, value: structuredClone(state) };
      if (q.op === "pull") {
        state.subscriptions.push({ id: q.id, gen: q.version });
        return { ok: true, value: { id: q.id, version: q.version, mid: "m" + q.id, offer: f.offer } };
      }
      if (q.op === "drop") state.subscriptions = state.subscriptions.filter(s => s.id !== q.id);
      return { ok: true, value: true };
    } };
  const env = { ENVIRONMENT: "staging", VOICE_DEMAND: "1", VOICE_RECEIVER: { command: q => f.command(q) } };
  f.env = env;
  f.client = voiceTransport(env, { preferences: () => local, suppress: () => true,
    signal: async (t, abort) => { signalled.push(t); return f.signal ? f.signal(abort) : "fixture-answer"; },
    delay: async ms => { waits.push(ms); }, now: () => f.now });
  assert.ok(f.client.install(lease));
  return f;
}

test("contract: a transfer retains mapped sources and fences delayed replies from the former owner", async () => {
  const f = fixture(2), { client, lease, calls, signalled } = f;
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  const command = f.command;
  f.command = async q => {
    const response = await command(q);
    if (q.op === "pull" && q.id === 2 && q.key.owner === 1) {
      started.resolve();
      await gate.promise;
    }
    return response;
  };
  const first = client.sync();
  await started.promise;
  assert.equal((await client.sync()).status, "busy");
  assert.ok(client.install({ ...lease, key: { ...lease.key, generation: 3, owner: 4 } }));
  assert.ok(!client.install(lease));
  assert.ok(!client.install({ ...lease, epoch: "other" }));
  assert.equal((await first).status, "ready");
  gate.resolve();
  assert.deepEqual(signalled.map(t => t.id), [1, 2]);
  assert.deepEqual(calls.filter(q => q.op === "pull").map(q => [q.key.owner, q.id]), [[1, 1], [1, 2], [4, 2]]);
  assert.deepEqual(calls.filter(q => q.op === "drop").map(q => q.id), [2]);
});

test("rule: uncertain allocations require cleanup before a retry and preferences never leave this receiver", async () => {
  const f = fixture(), command = f.command;
  let lost = true;
  f.command = async q => {
    const response = await command(q);
    if (q.op === "pull" && lost) { lost = false; throw new Error("lost reply"); }
    return response;
  };
  const recovered = await f.client.sync();
  assert.equal(recovered.status, "ready");
  assert.equal(recovered.pulls, 2);
  assert.equal(recovered.closes, 1);
  assert.deepEqual(f.calls.map(q => q.op), ["delivery", "pull", "delivery", "drop", "delivery", "pull", "delivery"]);
  assert.equal(f.waits.length, 1);
  f.local.set(1, { muted: true });
  assert.equal((await f.client.sync()).withheld, 1);
  assert.doesNotMatch(JSON.stringify(f.calls), /muted|volume/);
  f.local.clear();
  f.offer = { ticket: "ticket", sdp: "offer" };
  assert.equal((await f.client.sync()).status, "ready");
  assert.equal(f.calls.find(q => q.op === "answer").sdp, "fixture-answer");
});

test("rule: the service is opt-in and staging only, with bounded retries, lease expiry and immediate stop", async () => {
  const f = fixture();
  f.env.ENVIRONMENT = "production";
  assert.equal((await f.client.sync()).status, "disabled");
  f.env.ENVIRONMENT = "staging";
  f.env.VOICE_DEMAND = "0";
  assert.equal((await f.client.sync()).status, "disabled");
  f.env.VOICE_DEMAND = "1";
  f.command = async () => { throw new Error("service offline"); };
  const result = await f.client.sync();
  assert.equal(result.calls, 4);
  assert.equal(result.status, "retry");
  assert.equal(f.waits.length, 3);
  assert.ok(f.waits.every((ms, i) => ms >= (50 << i) && ms < (50 << i) + 50));
  f.now = f.lease.expiresAt;
  assert.equal((await f.client.sync()).status, "stale");
  assert.ok(f.client.install({ ...f.lease, expiresAt: f.now + 5000 }));
  f.command = async () => new Promise(() => {});
  const pending = f.client.sync();
  f.client.stop();
  assert.equal((await pending).status, "stale");
  assert.ok(!f.client.install({ ...f.lease, expiresAt: f.now + 6000 }));
});

test("rule: yielding between network batches never strands an offer or silently accepts a subset", async () => {
  const f = fixture(64);
  f.offer = { ticket: "fixture", sdp: "offer" };
  let result;
  for (let pass = 0; pass < 10; pass++) {
    result = await f.client.sync();
    assert.ok(result.calls <= 32);
    assert.equal(f.calls.filter(q => q.op === "answer").length, f.calls.filter(q => q.op === "pull").length);
    if (result.status === "ready") break;
    assert.equal(result.status, "retry");
  }
  assert.equal(result.status, "ready");
  assert.equal(f.signalled.length, 64);
  f.state.eligible.push({ id: 65, gen: 1 });
  assert.equal((await f.client.sync()).status, "capacity");
  assert.equal(f.signalled.length, 64);
});

test("rule: a stopped receiver aborts outstanding device signalling", async () => {
  const f = fixture(), started = Promise.withResolvers();
  f.signal = async abort => {
    started.resolve(abort);
    return new Promise(resolve => abort.addEventListener("abort", resolve, { once: true }));
  };
  const work = f.client.sync();
  const abort = await started.promise;
  f.client.stop();
  assert.ok(abort.aborted);
  assert.equal((await work).status, "stale");
});
