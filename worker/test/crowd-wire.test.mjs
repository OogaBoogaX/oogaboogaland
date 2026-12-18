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
  const lease = { run: "a".repeat(32), serial: 1, until: 11000, machine: 4, limit: { private: true } };
  const link = browserLink(a, () => losses++);
  t.after(link.stop);
  const options = { publish: true, listen: [], reserve: {}, continuous: true,
    broker: { begin(key) { return key.slot === 5; }, renew(key, next) { return next.serial === 2; } } };
  browserAgent(b, async (current, budget, slot, { broker }) => {
    assert.equal(current.limit, undefined);
    if (!await broker.begin({ ...current, slot })) return null;
    return { subscribe: () => true, speak: on => on, sample: expected => ({ expected: expected.length }),
      prepare: () => true, renew: next => broker.renew(current, next), close: () => stops++, rtpBytes: () => 512 };
  });
  const call = await link.open(lease, meter(old), 5, options);
  assert.ok(await call.subscribe());
  assert.ok(await call.speak(true));
  assert.equal(await call.rtpBytes(), 512);
  assert.deepEqual(await call.sample([]), { expected: 0 });
  assert.equal(await call.prepare(), true);
  old.abort();
  now += 6000;
  assert.equal(await call.renew({ ...lease, serial: 2, until: 17000 }, meter(active)), true);
  assert.equal(charges, 2);
  assert.equal(stops, 0);
  b.send(JSON.stringify({ id: 3, op: "fence", args: [] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stops, 1);
  assert.equal(losses, 1);
});
