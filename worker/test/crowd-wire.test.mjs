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
  const options = { publish: true, listen: [], reserve: {}, continuous: true, pilot: true,
    broker: { begin(key) { return key.slot === 5; }, renew(key, next) { return next.serial === 2; } } };
  browserAgent(b, async (current, budget, slot, { broker, pilot }) => {
    assert.equal(pilot, true);
    assert.equal(current.limit, undefined);
    if (!await broker.begin({ ...current, slot })) return null;
    return { subscribe: defer => defer, prime: () => true, speak: on => on, sample: expected => ({ expected: expected.length }),
      prepare: () => true, renew: next => broker.renew({ ...current, slot }, { ...next, slot }),
      close: () => stops++, rtpBytes: () => 512 };
  });
  const call = await link.open(lease, meter(old), 5, options);
  assert.ok(await call.subscribe(true));
  assert.equal(await call.prime(), true);
  assert.ok(await call.speak(true));
  assert.equal(await call.rtpBytes(), 512);
  assert.deepEqual(await call.sample([]), { expected: 0 });
  assert.deepEqual(await call.observe([1]), [{ expected: 1 }, 512]);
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
  // The server is 185 ms ahead of the page and every message takes 25 ms. The
  // first renewal arrives 100 ms after issue, with 10085 ms apparent life.
  let now = 1000, behind = 185, page = false, early;
  t.mock.method(Date, "now", () => page ? now - behind : now);
  t.mock.method(performance, "now", () => now - 600);
  const a = new Socket(), b = new Socket();
  a.other = b;
  b.other = a;
  for (const socket of [a, b]) {
    const send = socket.send.bind(socket);
    socket.send = data => { now += 25; page = socket === a; send(data); };
  }
  const link = browserLink(a, () => {});
  t.after(link.stop);
  const meter = () => ({ signal: new AbortController().signal, take: () => true });
  let lease = { run: "b".repeat(32), serial: 1, machine: 0, issued: 885, until: 10885 };
  const options = { continuous: true, publish: true, listen: [], reserve: {},
    broker: { renew: (old, next) => old.serial + 1 === next.serial } };
  browserAgent(b, async (current, budget, slot, { broker }) => ({
    prepare: () => true, close() {},
    renew(next, budget) {
      early = next.until - now - (budget.deadline - Date.now());
      const old = current;
      current = next;
      return broker.renew({ ...old, slot }, { ...next, slot });
    }
  }));
  const call = await link.open(lease, meter(), 0, options);
  for (const at of [5160, 7360]) {
    now = at;
    lease = { ...lease, serial: lease.serial + 1, issued: at - 75, until: at + 9925 };
    assert.equal(call.prepare(), true);
    assert.equal(await call.renew(lease, meter()), true);
    assert.equal(early, 26);
    // Setting the page's clock back after its reply gives it no more time.
    behind += 300;
  }
  assert.equal(call.prepare(), true);
  assert.equal(await call.renew({ ...lease, serial: 4, issued: 7385, until: 17386 }, meter()), null);
});

test("regression: a slow page costs a renewal one trip and the sample still fits its window", async t => {
  // Series 53 case 5. Four trips in a row to the slowest page and a fifth for
  // the sample, at more than a second each, missed the five seconds they share.
  let now = 1000, delay = 0, messages = 0, commits = 0, next;
  t.mock.method(Date, "now", () => now);
  t.mock.method(performance, "now", () => now);
  class Slow extends Socket {
    send(data) { now += delay; messages++; super.send(data); }
  }
  const a = new Slow(), b = new Slow();
  a.other = b;
  b.other = a;
  const link = browserLink(a, () => {});
  t.after(link.stop);
  const meter = () => ({ signal: new AbortController().signal, take: () => true });
  const lease = { run: "c".repeat(32), serial: 1, issued: now, until: now + 10000, machine: 3 };
  const options = { continuous: true, publish: true, listen: [], reserve: {}, broker: { renew(old, fresh) {
    assert.deepEqual([old.slot, old.serial, old.until], [4, 1, lease.until]);
    assert.deepEqual([fresh.slot, fresh.serial, fresh.until], [4, 2, next.until]);
    commits++;
    now += 50;
    return true;
  } } };
  browserAgent(b, async (current, budget, slot, { broker }) => ({
    prepare: () => true, close() {}, sample: () => 1, rtpBytes: () => 91,
    renew(next, budget) {
      assert(budget.deadline <= next.until && budget.deadline > now);
      return broker.renew({ ...current, slot }, { ...next, slot });
    }
  }));
  const call = await link.open(lease, meter(), 4, options);
  const start = now;
  messages = 0;
  delay = 565;
  assert.equal(await call.prepare(), true);
  now += 80;
  next = { ...lease, serial: 2, issued: now, until: now + 10000 };
  assert.equal(await call.renew(next, meter()), true);
  const renewal = messages;
  now += 93;
  assert.deepEqual(await call.observe([]), [1, 91]);
  now += 115;
  assert(now - start < 5000, "Expired voice sample window");
  assert.deepEqual([commits, renewal], [1, 2]);
});

// One open slot whose page can misbehave.
async function slot(t, peer, { agent = browserAgent, committed = () => {} } = {}) {
  const a = new Socket(), b = new Socket(), seen = { charges: 0, commits: 0, losses: 0 };
  a.other = b;
  b.other = a;
  const link = browserLink(a, () => seen.losses++);
  t.after(link.stop);
  const meter = { signal: new AbortController().signal, take() { seen.charges++; return true; } };
  const issued = Date.now(), lease = { run: "d".repeat(32), serial: 1, issued, until: issued + 9000, machine: 2 };
  const broker = { renew() { seen.commits++; committed(); return true; }, close: () => true };
  agent(b, async (current, budget, slot, options) => ({ prepare: () => true, close() {}, ...peer({ ...current, slot }, options.broker) }));
  const call = await link.open(lease, meter, 7, { continuous: true, publish: true, listen: [], reserve: {}, broker });
  return { call, seen, socket: b, renew: () => call.renew({ ...lease, serial: 2, until: issued + 10000 }, meter) };
}

test("contract: the link turns away a joining, closed or clockless page before a charge or a commit", async t => {
  for (const late of [false, true]) {
    const joined = Promise.withResolvers();
    let close;
    const { call, seen, renew } = await slot(t, (key, broker) => {
      close = () => broker.close(key);
      return { subscribe: () => joined.promise };
    });
    const joining = call.subscribe(true);
    assert.equal(call.prepare(), false);
    joined.resolve(true);
    assert.equal(await joining, true);
    // The page closes before or after the driver hands off its meter.
    if (late) {
      assert.equal(call.prepare(), true);
      assert.equal(call.prepare(), false);
    }
    await close();
    assert.equal(call.prepare(), false);
    assert.equal(await renew(), false);
    assert.deepEqual(seen, { charges: 1, commits: 0, losses: 0 });
  }

  // Without the page's clock nothing bounds its next cutoff.
  const mute = await slot(t, () => {}, { agent: socket => socket.addEventListener("message", ({ data }) =>
    socket.send(JSON.stringify({ reply: JSON.parse(data).id, value: true }))) });
  assert.equal(mute.call.prepare(), true);
  assert.equal(await mute.renew(), null);
  assert.deepEqual(mute.seen, { charges: 1, commits: 0, losses: 1 });
});

test("contract: a page keeps its old cutoff until it has taken the next slice", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  t.mock.method(performance, "now", () => Date.now());
  for (const hangs of [true, false]) {
    let closed = 0;
    const { renew, call, seen } = await slot(t, (old, broker) => ({ close: () => closed++,
      renew: next => hangs ? new Promise(() => {}) : broker.renew(old, { ...next, slot: old.slot }) }));
    t.mock.timers.tick(5000);
    assert.equal(call.prepare(), true);
    const renewed = renew();
    if (!hangs) assert.equal(await renewed, true);
    await new Promise(resolve => setImmediate(resolve));
    // The first slice ends after 9000 ms. The second ends after 10000, less one for rounding.
    t.mock.timers.tick(hangs ? 3999 : 4998);
    assert.equal(closed, 0);
    t.mock.timers.tick(1);
    assert.equal(closed, 1);
    assert.equal(await renewed, !hangs);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(seen.losses, 1);
  }
});

test("contract: a commit or an answer that comes after the old expiry fails the renewal", async t => {
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  for (const slow of ["commit", "answer"]) {
    now = 1000;
    let asked = 0;
    const { call, seen, renew } = await slot(t, (old, broker) => ({ renew(next) {
      asked++;
      now = 10000;
      return broker.renew(old, { ...next, slot: old.slot });
    } }), { committed() { if (slow === "commit") now = 10000; } });
    assert.equal(call.prepare(), true);
    assert.equal(await renew(), false);
    assert.deepEqual([seen.commits, asked], [1, slow === "commit" ? 0 : 1]);
  }
});

test("contract: a page takes the committed slice once and cannot ask the broker for one", async t => {
  const faults = {
    refused: () => false,
    "wrong old slice": (broker, old, next) => broker.renew({ ...old, serial: 9 }, next),
    "wrong new slice": (broker, old, next) => broker.renew(old, { ...next, until: next.until + 1 }),
    "taken twice": (broker, old, next) => broker.renew(old, next) && broker.renew(old, next),
    "not taken": () => true
  };
  for (const [name, renewal] of Object.entries(faults)) {
    const { call, seen, renew } = await slot(t, (old, broker) => ({
      renew: next => renewal(broker, old, { ...next, slot: old.slot }) }));
    assert.equal(call.prepare(), true);
    // A plain refusal is an answer. Anything else also ends the page.
    assert.equal(await renew(), false, name);
    assert.deepEqual(seen, { charges: 2, commits: 1, losses: name === "refused" ? 0 : 1 }, name);
  }
  const { seen, socket } = await slot(t, () => {});
  socket.send(JSON.stringify({ id: 2, op: "renew", args: [{}, {}] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(seen, { charges: 1, commits: 0, losses: 1 });
});
