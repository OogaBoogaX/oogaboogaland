// Exercise the private browser channel without Chrome, network or a provider.
import assert from "node:assert/strict";
import { test } from "node:test";
import { browserLink, browserAgent } from "../crowd/browser-wire.js";

class Socket extends EventTarget {
  send(data) {
    if (this.closed) throw new Error();
    queueMicrotask(() => this.other.dispatchEvent(new MessageEvent("message", { data })));
  }
  close() {
    if (this.closed) return;
    this.closed = this.other.closed = true;
    this.other.dispatchEvent(new Event("close"));
  }
}

test("contract: private browser bridge meters renewals locally and rejects an unknown command", async t => {
  let now = 1000, stops = 0, losses = 0, charges = 0;
  t.mock.method(Date, "now", () => now);
  const a = new Socket(), b = new Socket();
  a.other = b;
  b.other = a;
  const old = new AbortController(), active = new AbortController();
  const meter = source => ({ signal: source.signal, take() { charges++; return true; } });
  const lease = { run: "a".repeat(32), serial: 1, issued: 1000, until: 11000, machine: 4, limit: { private: true } };
  const link = browserLink(a, () => losses++);
  t.after(link.stop);
  const options = { publish: true, listen: [], reserve: {}, continuous: true, early: true,
    broker: { begin(key) { return key.slot === 5; }, establish: q => q.sdp + " answered",
      renew(key, next) { return next.serial === 2; } } };
  browserAgent(b, async (current, budget, slot, { broker, early }) => {
    assert.equal(current.limit, undefined);
    assert.equal(early, true);
    if (!await broker.begin({ ...current, slot })) return null;
    assert.equal(await broker.establish({ sdp: "own offer" }), "own offer answered");
    return { subscribe: defer => defer, prime: () => true, speak: on => on, sample: expected => ({ expected: expected.length }),
      prepare: () => true, renew: next => broker.renew(current, next), close: () => stops++, rtpBytes: () => 512 };
  });
  const call = await link.open(lease, meter(old), 5, options);
  assert.ok(await call.subscribe(true));
  assert.equal(await call.prime(), true);
  assert.ok(await call.speak(true));
  assert.equal(await call.rtpBytes(), 512);
  assert.deepEqual(await call.sample([]), { expected: 0 });
  assert.equal(await call.prepare(), true);
  old.abort();
  now += 6000;
  assert.equal(await call.renew({ ...lease, serial: 2, issued: 7000, until: 17000 }, meter(active)), true);
  assert.equal(charges, 2);
  assert.equal(stops, 0);
  b.send(JSON.stringify({ id: 3, op: "fence", args: [] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stops, 1);
  assert.equal(losses, 1);
});

test("regression: a fast renewal reaches a slow browser clock before ten seconds remain locally", async t => {
  let now = 1000, deadline, received;
  t.mock.method(Date, "now", () => now);
  const a = new Socket(), b = new Socket();
  a.other = b;
  b.other = a;
  // The server is 185 ms ahead. A slow open hides the difference. The
  // first renewal arrives 100 ms after issue, with 10085 ms apparent life.
  const link = browserLink(a, () => {});
  t.after(link.stop);
  const meter = () => ({ signal: new AbortController().signal, take: () => true });
  const lease = { run: "b".repeat(32), serial: 1, machine: 0, issued: 885, until: 10885 };
  const options = { continuous: true, publish: true, listen: [], reserve: {}, broker: {} };
  const send = b.send.bind(b);
  b.send = data => {
    if (JSON.parse(data).op === "clock") now += 210;
    send(data);
  };
  const reply = a.send.bind(a);
  a.send = data => {
    if (JSON.parse(data).reply) now -= 160;
    reply(data);
  };
  browserAgent(b, async () => ({
    prepare: () => true, close() {},
    renew(next, budget) { received = next.until; deadline = budget.deadline; return true; }
  }));
  const call = await link.open(lease, meter(), 0, options);
  assert.equal(await call.prepare(), true);
  now = 5000;
  const next = { ...lease, serial: 2, issued: 5085, until: 15085 };
  assert.equal(await call.renew(next, meter()), true);
  assert.equal(received, next.until);
  assert.equal(deadline, 14875);
  assert.equal(await call.prepare(), true);
  now = 7000;
  assert.equal(await call.renew({ ...next, serial: 3, issued: 7085, until: 17086 }, meter()), null);
});
