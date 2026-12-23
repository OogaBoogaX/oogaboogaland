// Exercise the private browser channel without Chrome, network or a provider.
import assert from "node:assert/strict";
import { test } from "node:test";
import { browserLink, browserAgent, WirePair } from "../crowd/browser-wire.js";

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
async function slot(t, peer, { agent = browserAgent, committed = () => {}, ends = [new Socket(), new Socket()] } = {}) {
  const [a, b] = ends, seen = { charges: 0, commits: 0, losses: 0 };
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

// Half of one connection. It can stall, be cut by the network or hang up.
class Wire extends Socket {
  ended = [];
  sent = 0;
  held = null;
  bufferedAmount = 0;
  send(data) {
    if (this.closed) throw new Error();
    this.sent++;
    if (this.held) this.held.push(data);
    else queueMicrotask(() => this.pass(data));
  }
  pass(data) { if (!this.closed) this.other.dispatchEvent(new MessageEvent("message", { data })); }
  resume() {
    for (const data of this.held) this.pass(data);
    this.held = null;
  }
  close(code = 1005, reason = "") {
    if (this.closed) return;
    this.closed = this.other.closed = true;
    this.ended.push([code, reason]);
    this.other.dispatchEvent(Object.assign(new Event("close"), { code, reason }));
  }
  // Neither end sent a close frame. What was on its way is lost.
  cut() {
    this.closed = this.other.closed = true;
    for (const end of [this, this.other]) {
      end.dispatchEvent(new Event("error"));
      end.dispatchEvent(Object.assign(new Event("close"), { code: 1006, reason: "" }));
    }
  }
}
// Both ends of a page's two connections. The supervisor's end comes first.
function lanes() {
  const wires = [0, 1].map(() => {
    const pair = [new Wire(), new Wire()];
    pair[0].other = pair[1];
    pair[1].other = pair[0];
    return pair;
  });
  const ends = [0, 1].map(end => {
    const pair = new WirePair();
    for (const wire of wires) pair.add(wire[end]);
    return pair;
  });
  return { wires, ends };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test("regression: a page outlives either of its connections at any moment of a step, and each step still counts once", async t => {
  // Series 55 case 2. The provider ended one connection of sixteen after
  // 560 seconds. Its page had no other, so all hundred players went.
  for (const gone of [0, 1]) for (const moment of ["asked", "answering", "answered"]) for (const end of [0, 1]) {
    const { wires, ends } = lanes(), asked = [], answer = Promise.withResolvers();
    const cut = () => wires[gone][end].cut();
    let closed = 0;
    const { call, seen, renew } = await slot(t, (old, broker) => ({ close: () => closed++,
      sample(list) { asked.push(list); return list.length === 1 ? answer.promise : list.length; },
      renew: next => broker.renew(old, { ...next, slot: old.slot }) }), { ends });
    const first = call.sample([1]);
    if (moment === "asked") cut();
    await settle();
    if (moment === "answering") cut();
    answer.resolve("late");
    if (moment === "answered") {
      // The other connection brings the reply. This one still holds its copy.
      wires[gone][1].held = [];
      assert.equal(await first, "late");
      cut();
    }
    assert.equal(await first, "late");
    assert.equal(await call.sample([1, 2]), 2);
    assert.equal(call.prepare(), true);
    assert.equal(await renew(), true);
    assert.deepEqual(asked, [[1], [1, 2]]);
    assert.deepEqual([ends.map(pair => pair.size), closed], [[1, 1], 0]);
    assert.deepEqual(seen, { charges: 2, commits: 1, losses: 0 });
    // Without the second one, the page and its supervisor both stop at once.
    const last = call.sample([1, 2, 3]);
    wires[1 - gone][1 - end].cut();
    assert.equal(await last, null);
    assert.deepEqual([ends.map(pair => pair.size), closed, seen.losses], [[0, 0], 1, 1]);
  }
});

test("rule: a stalled connection delays nothing, and its late copies repeat no step and move no expiry", async t => {
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  t.mock.method(performance, "now", () => now);
  for (const stalled of [0, 1]) for (const ways of [[0], [1], [0, 1]]) {
    now = 1000;
    const { wires, ends } = lanes(), cutoffs = [], heard = [];
    let lease = { run: "e".repeat(32), serial: 1, machine: 0, issued: now, until: now + 9000 }, commits = 0, losses = 0, closed = 0;
    const link = browserLink(ends[0], () => losses++);
    t.after(link.stop);
    const meter = () => ({ signal: new AbortController().signal, take: () => true });
    browserAgent(ends[1], async (current, budget, slot, { broker }) => ({ prepare: () => true, close: () => closed++,
      sample: list => heard.push(list), speak: on => heard.push(on),
      renew(next, budget) {
        cutoffs.push(next.until - budget.deadline);
        const old = current;
        current = next;
        return broker.renew({ ...old, slot }, { ...next, slot });
      } }));
    const call = await link.open(lease, meter(), 0, { continuous: true, publish: true, listen: [], reserve: {},
      broker: { renew(old, next) { commits++; return next.serial === old.serial + 1; } } });
    await settle();
    // As much unsent as a connection may have.
    for (const way of ways) Object.assign(wires[stalled][way], { held: [], bufferedAmount: 2 ** 20 });
    const before = wires.map(wire => wire[1].sent);
    for (let window = 0; window < 3; window++) {
      now += 2000;
      lease = { ...lease, serial: lease.serial + 1, issued: now, until: now + 9000 };
      assert.equal(call.prepare(), true);
      assert.equal(await call.renew(lease, meter()), true);
      await call.sample([window]);
      await call.speak(false);
      await call.speak(true);
    }
    // Four replies a window on each. The reserve allows a page sixteen messages.
    assert.deepEqual(wires.map((wire, lane) => wire[1].sent - before[lane]), [12, 12]);
    // Everything the stalled connection held arrives, three windows late.
    const steps = structuredClone(heard);
    now += 1000;
    for (const way of ways) wires[stalled][way].resume();
    await settle();
    lease = { ...lease, serial: lease.serial + 1, issued: now, until: now + 9000 };
    assert.equal(call.prepare(), true);
    assert.equal(await call.renew(lease, meter()), true);
    assert.deepEqual(heard, steps);
    assert.deepEqual([commits, cutoffs], [4, [1, 1, 1, 1]]);
    assert.deepEqual([ends.map(pair => pair.size), losses, closed], [[2, 2], 0, 0]);
  }
});

test("regression: a connection with too much unsent is given up alone, and nothing it brings later counts", async t => {
  // It took every further message for as long as the other one drained.
  for (const full of [0, 1]) for (const end of [0, 1]) {
    const { wires, ends } = lanes(), wire = wires[full][end], said = [];
    const { call, seen } = await slot(t, () => ({ sample: list => list.length }), { ends });
    await settle();
    const before = wire.sent;
    // Its close waits behind the rest, so the other side still uses it.
    Object.assign(wire, { bufferedAmount: 2 ** 20 + 1, close: (...why) => said.push(why) });
    assert.equal(await call.sample([1]), 1);
    assert.equal(await call.sample([1, 2]), 2);
    assert.deepEqual([wire.sent - before, said], [0, [[]]]);
    for (const data of ["0 {}", "{}"]) wire.dispatchEvent(new MessageEvent("message", { data }));
    wire.dispatchEvent(new Event("error"));
    wire.dispatchEvent(Object.assign(new Event("close"), { code: 1000, reason: "finished" }));
    assert.equal(await call.sample([1, 2, 3]), 3);
    assert.deepEqual([ends[end].size, ends[1 - end].size, seen.losses], [1, 2, 0]);
  }
  // With both that full, the page and its supervisor stop at once.
  for (const end of [0, 1]) {
    const { wires, ends } = lanes(), { call, seen } = await slot(t, () => ({ sample: () => 5 }), { ends });
    for (const pair of wires) pair[end].bufferedAmount = 2 ** 20 + 1;
    const last = call.sample([]);
    await settle();
    assert.deepEqual([ends.map(pair => pair.size), seen.losses], [[0, 0], 1]);
    assert.equal(await last, null);
  }
});

test("contract: a hang-up on one connection ends both, and any other end only that one", async t => {
  for (const end of [0, 1]) {
    const { wires, ends } = lanes();
    let closed = 0;
    const { call, seen } = await slot(t, () => ({ close: () => closed++ }), { ends });
    // One of the two never hears it.
    wires[0][end].close = () => {};
    const open = call.sample([]);
    if (end) ends[1].close(); else call.close();
    // Both sides stop at once, not when the open call or the lease runs out.
    await settle();
    assert.deepEqual([ends.map(pair => pair.size), closed, seen.losses], [[0, 0], 1, 1]);
    assert.equal(await open, null);
    assert.deepEqual(wires[1][end].ended, [[1000, "finished"]]);
    assert.ok(wires[0][1 - end].closed);
  }
  for (const end of [0, 1]) for (const [code, reason] of [[1000, ""], [1001, "finished"], [1012, ""]]) {
    const { wires, ends } = lanes(), { call, seen } = await slot(t, () => ({ sample: () => 5 }), { ends });
    wires[1][end].dispatchEvent(Object.assign(new Event("close"), { code, reason }));
    assert.equal(await call.sample([]), 5);
    assert.deepEqual([ends[end].size, seen.losses], [1, 0]);
  }
});

test("rule: a connection that skips, repeats or drops a number ends the page", async t => {
  for (const bad of ["3 {}", "1 {}", "02 {}", " {}", "{}", new ArrayBuffer(4)]) {
    const { wires, ends } = lanes(), { call, seen } = await slot(t, () => ({ sample: () => 5 }), { ends });
    await settle();
    wires[0][1].send(bad);
    await settle();
    assert.equal(await call.sample([]), null);
    assert.deepEqual([ends[0].size, seen.losses], [0, 1], String(bad));
  }
});
