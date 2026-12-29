// The partitioned path of the Room's motion adapter (island-motion.js) under injected failures: one shared plan
// and batched views per home, remote views, resync counting, several players and owners in one home. A fake
// Room, directory, owners and transport, each with a switch that fails one call. room-guards.test.mjs drives
// the older single-Room path. The clock is mocked, and nothing here reaches the network or storage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { islandMotion } from "../src/island-motion.js";
import { propHome } from "../src/prop-world.js";
import { pieces } from "../src/prop-catalog.js";

// A socket home with only what the adapter touches. `ownerOf` places a player on a movement owner.
function home(t, ownerOf = () => 1, { env, streams } = {}) {
  let now = 100000, epoch = 0, revision = 1, generation = 0;
  t.mock.method(Date, "now", () => now);
  const leases = new Map(), calls = [], voice = [], frames = [], players = new Map();
  const fail = { view: 0, error: null, refuse: 0, resync: 0, bump: false, reads: false,
    renew: new Set(), admit: new Set() };
  let picks = 0;
  const room = {
    islandName: "island:1", players,
    env: {
      MOVEMENT_HOST: "partitioned", ...env,
      MOVEMENT_CONTROL: { async command(q) {
        calls.push(q.op);
        if (q.op === "renew") {
          if (fail.renew.delete(q.owner)) throw new Error("simulated lost reply");
          return { ok: true, accepted: q.members.map(m => m.id), expiresAt: now + 45000 };
        }
        if (fail.reads && (q.op === "read" || q.op === "recover")) throw new Error("simulated network loss");
        if (q.op === "admit") {
          if (fail.admit.has(q.id)) return { ok: false, code: "full" };
          if (!leases.has(q.id)) leases.set(q.id, { ok: true, id: q.id, state: "active", owner: ownerOf(q.id),
            generation: ++generation, expiresAt: now + 45000 });
        }
        return { ...(leases.get(q.id) || { ok: false, code: "stale" }) };
      } },
      MOTION_CONTROL: {
        async shared() {
          if (fail.bump) revision++;
          return { ok: true, epoch: ++epoch, revision, expiresAt: now + 45000, profiles: [] };
        },
        async input(owner, at, updates) { return { ok: true, accepted: updates.length, inputBatches: 1, frameWrites: 1 }; },
        async pickHome(at, listeners) {
          picks++;
          if (fail.view) { fail.view--; throw fail.error || new Error("simulated lost reply"); }
          if (fail.refuse) { fail.refuse--; return { ok: false, code: "stale" }; }
          if (fail.resync) { fail.resync--; return { ok: false, code: "resync" }; }
          return { ok: true, views: listeners.map(l => ({ id: l.key.id, rows: [], cursor: epoch })) };
        },
        ...streams
      }
    },
    send(ws, frame) { frames.push(frame); return true; },
    saveAttachment() {}, background() {}, async scheduleAlarm() {},
    voiceMovement(p, lease) { voice.push([p.id, lease ? lease.owner : null]); }
  };
  const motion = islandMotion(room);
  return {
    room, motion, calls, voice, frames, fail, streams: room.env.MOTION_CONTROL, picks: () => picks,
    advance(ms) { now += ms; },
    async join(id) {
      const p = { id, body: "fixture-" + id, zone: "outside", x: 0, y: 0, z: 0, yaw: 0, poseSeq: 1,
        seat: { until: now + 45000 }, ws: {} };
      players.set(id, p);
      motion.changed(p);
      await motion.settled();
      return p;
    },
    async pass(ms = 0) {
      now += ms;
      motion.tick();
      await motion.settled();
    },
    lost: () => voice.filter(v => v[1] === null).map(v => v[0]),
    resets: () => frames.filter(f => f.outside?.reset).length
  };
}

// The far side of a home's links: each call's owner and name, in order. A hook can keep an answer back.
// `offer` is what the topology adds, `answer` what a node changes in its reply to a pass.
function linked(h, hook = () => true, offer = {}, answer = () => ({})) {
  const calls = [], open = new Set(), shared = h.streams.shared;
  let opened = 0;
  h.streams.shared = async () => ({ ...await shared(), links: true, copies: 0, ...offer });
  h.streams.fetch = async request => {
    const owner = Number(request.headers.get("x-owner")), on = { message: [], close: [], error: [] };
    assert.equal(request.headers.get("x-home"), "1");
    opened++;
    const ws = { accept() { open.add(ws); }, addEventListener(type, f) { on[type].push(f); },
      close() { if (open.delete(ws)) for (const f of on.close) f(); },
      send(data) {
        const [n, op, ...args] = JSON.parse(data);
        calls.push(owner + ":" + op);
        if (!hook(ws, op)) return;
        const value = op === "pass" ? { inputs: args[1].map(moves => ({ ok: true, accepted: moves.length, inputBatches: 1, frameWrites: 0 })),
          view: { ok: true, poses: [], lists: args[2].map(l => [l.key.id, 1]) }, ...answer(args) } :
          op === "revision" ? { ok: true, revision: 1 } :
          op === "input" ? { ok: true, accepted: args[1].length, inputBatches: 1, frameWrites: 0 } :
          { ok: true, views: args[1].map(l => ({ id: l.key.id, rows: [], cursor: 1 })) };
        queueMicrotask(() => { for (const f of on.message) f({ data: JSON.stringify([n, value]) }); });
      } };
    return { webSocket: ws };
  };
  return { calls, open, opened: () => opened };
}
async function stroll(h, p, passes) {
  for (let i = 0; i < passes; i++) { p.x += .1; p.poseSeq++; await h.pass(100); }
}

test("rule: a busy home repeats its calls over links, keeps to RPC without an offer and closes them at rest", async t => {
  const plain = home(t, id => id);
  let asked = 0;
  plain.streams.fetch = () => { asked++; };
  await stroll(plain, await plain.join(1), 5);
  assert.equal(asked, 0);

  const h = home(t, id => id), link = linked(h), rpc = t.mock.method(h.streams, "input");
  const p = await h.join(1);
  await h.join(2);
  await stroll(h, p, 3);
  assert.equal(link.open.size, 3, "Two nodes and the directory");
  const inputs = rpc.mock.callCount(), picks = h.picks();
  link.calls.length = 0;
  await stroll(h, p, 5);
  assert.equal(rpc.mock.callCount(), inputs);
  assert.equal(h.picks(), picks);
  assert.deepEqual(link.calls.slice(0, 4), ["1:input", "0:revision", "1:pick", "2:pick"]);
  assert.equal(link.calls.length, 20);
  assert.equal(link.opened(), 3);
  await h.pass(1300);
  assert.equal(link.open.size, 0, "An open socket would hold a resting home awake");
  assert.equal(h.motion.stats().failures, 0);
});

test("rule: a link that closes under a call costs one RPC, never the pass", async t => {
  let cut = null;
  const h = home(t), link = linked(h, (ws, op) => op !== cut || void ws.close());
  const rpc = t.mock.method(h.streams, "input"), p = await h.join(1);
  await stroll(h, p, 3);
  const inputs = rpc.mock.callCount(), picks = h.picks();
  cut = "input";
  await stroll(h, p, 1);
  assert.equal(rpc.mock.callCount(), inputs + 1);
  cut = null;
  await stroll(h, p, 10);
  assert.equal(link.opened(), 2, "A lost link is not opened again at once");
  assert.equal(rpc.mock.callCount(), inputs + 11);
  assert.ok(h.picks() > picks);
  await stroll(h, p, 45);
  assert.equal(link.opened(), 3);
  const s = h.motion.stats(), calls = link.calls.filter(call => !call.endsWith("pick")).length;
  assert.deepEqual([s.failures, s.linkRepeats, s.inputHedges, s.viewHedges, s.linkOpens, s.linkCalls], [0, 1, 0, 0, 3, calls]);
});

test("contract: offered passes, a busy home sends each node one message a pass, and takes poses, view and refusals from its reply", async t => {
  let reply = {};
  const nodes = new Map([[1, 1], [2, 1], [3, 3]]), h = home(t, id => id);
  const link = linked(h, () => true, { passes: true, nodes }, args => {
    // Each reply is for one pass that brings poses.
    const once = args[1].length ? reply : {};
    if (args[1].length) reply = {};
    return once;
  });
  const p = await h.join(1), q = await h.join(2);
  await h.join(3);
  await stroll(h, p, 3);
  const rpc = t.mock.method(h.streams, "input"), picks = h.picks(), before = h.motion.stats();
  link.calls.length = 0;
  for (let i = 0; i < 5; i++) { q.poseSeq++; await stroll(h, p, 1); }
  assert.deepEqual(link.calls, Array(5).fill(["1:pass", "3:pass"]).flat());
  assert.deepEqual([rpc.mock.callCount(), h.picks()], [0, picks]);
  const after = h.motion.stats();
  assert.deepEqual([after.moves - before.moves, after.inputBatches - before.inputBatches, after.failures], [10, 10, 0]);

  // What the reply holds reaches the page.
  h.frames.length = 0;
  h.streams.shared = (shared => async () => ({ ...await shared(), profiles: [{ id: 9, generation: 4, owner: 3, home: 2, login: "nine", display: "Nine", body: "nine" }] }))(h.streams.shared);
  h.motion.changed(p);
  await h.motion.settled();
  reply = { view: { ok: true, poses: [9, 3, 4, 1, 2, 3, .5], lists: [[1, 7, 0], [2, 7]] } };
  await stroll(h, p, 1);
  assert.deepEqual(h.frames.at(-1).ps, [9, 1, 2, 3, .5]);
  // A resync asks for a new graph. A refused pose or view puts its players in doubt, as by RPC.
  const plans = after.resyncs;
  reply = { inputs: [{ ok: false, code: "resync" }], view: null };
  await stroll(h, p, 1);
  assert.equal(h.motion.stats().resyncs, plans + 1);
  await stroll(h, p, 2);
  assert.equal(h.motion.stats().failures, 0);
  reply = { inputs: [{ ok: false, code: "input" }], view: null };
  await stroll(h, p, 1);
  assert.deepEqual([h.motion.stats().failures, h.motion.stats().firstReason], [1, "pose"]);
});

test("rule: a pass that is late or lost goes by RPC once, and never once membership has changed", async t => {
  const flush = () => new Promise(resolve => setImmediate(resolve));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const mode of ["late", "lost", "changed"]) {
    let hold = false;
    const h = home(t), link = linked(h, ws => !hold || mode === "lost" && void ws.close(), { passes: true });
    const p = await h.join(1), sent = t.mock.method(h.streams, "input");
    await stroll(h, p, 3);
    const calls = sent.mock.callCount(), picks = h.picks(), before = h.motion.stats();
    // Nothing answers after the first send, the copies included: a third would be one too many.
    hold = true;
    let answer = null;
    const real = h.streams.input;
    h.streams.input = (...call) => new Promise(resolve => { answer = () => resolve(real(...call)); });
    p.poseSeq++;
    const pass = h.pass(100);
    await flush();
    assert.equal(link.calls.at(-1), "1:pass");
    if (mode === "changed") h.motion.changed({ ...p, id: 5 });
    if (mode !== "lost") {
      assert.equal(link.open.size, 2);
      t.mock.timers.tick(1000);
      await flush();
      if (mode === "late") assert.equal(link.open.size, 1, "Only the directory's link is left");
    }
    if (mode === "changed") {
      hold = false;
      await pass;
      assert.equal(answer, null);
      assert.equal(h.motion.stats().linkRepeats, before.linkRepeats);
      continue;
    }
    assert.ok(answer);
    t.mock.timers.tick(1100);
    await flush();
    const s = h.motion.stats();
    assert.deepEqual([s.linkRepeats - before.linkRepeats, s.inputHedges, s.viewHedges], [1, 0, 0]);
    hold = false;
    answer();
    await pass;
    assert.equal(sent.mock.callCount(), calls + 1);
    assert.equal(h.picks(), picks + 1);
    assert.equal(h.motion.stats().failures, 0);
  }
});

test("rule: a linked call is sent twice at most, late or lost, and never again once membership has changed", async t => {
  const flush = () => new Promise(resolve => setImmediate(resolve));
  // The next linked input is left silent, or loses its link. RPC answers wait for answer().
  async function held(mode) {
    let hold = false;
    const h = home(t), link = linked(h, ws => !hold || mode === "lost" && void ws.close());
    const p = await h.join(1), input = h.streams.input, sent = [], waiting = [];
    await stroll(h, p, 3);
    const before = h.motion.stats();
    h.streams.input = (...call) => {
      sent.push(structuredClone(call));
      return new Promise(resolve => waiting.push(() => resolve(input(...call))));
    };
    hold = true;
    p.x = 7;
    p.poseSeq++;
    const pass = h.pass(100);
    await flush();
    assert.equal(link.calls.at(-1), "1:input");
    return { h, link, p, sent, pass, answer() { hold = false; for (const f of waiting) f(); },
      counts() {
        const s = h.motion.stats();
        return [sent.length, s.linkRepeats - before.linkRepeats, s.inputHedges - before.inputHedges, s.failures];
      } };
  }
  t.mock.timers.enable({ apis: ["setTimeout"] });

  const late = await held("silent");
  assert.deepEqual(late.counts(), [0, 0, 0, 0]);
  t.mock.timers.tick(1000);
  await flush();
  // Dropping the late link repeats nothing. The directory's owed no answer and stays.
  assert.deepEqual(late.counts(), [1, 0, 1, 0]);
  assert.equal(late.link.open.size, 1);
  late.answer();
  await late.pass;
  assert.deepEqual(late.counts(), [1, 0, 1, 0]);

  const lost = await held("lost");
  assert.deepEqual(lost.counts(), [1, 1, 0, 0]);
  t.mock.timers.tick(1000);
  await flush();
  assert.deepEqual(lost.counts(), [1, 1, 0, 0], "The repeat gets no copy of its own");
  lost.answer();
  await lost.pass;
  assert.equal(lost.sent[0][2][0].x, 7);

  for (const cut of [true, false]) {
    const old = await held("silent");
    old.h.motion.changed(old.p);
    if (cut) for (const ws of old.link.open) ws.close();
    t.mock.timers.tick(2000);
    await flush();
    assert.deepEqual(old.counts(), [0, 0, 0, 1], "An old membership's call is not sent again");
    old.answer();
  }
});

test("rule: a metered home pays for each linked call first, and stays on RPC if it cannot", async t => {
  const env = { ENVIRONMENT: "staging", CROWD_MOTION_LIMITS: "{}" }, paid = { batches: 0, picks: 0 };
  const unpaid = home(t, () => 1, { env }), never = linked(unpaid);
  await stroll(unpaid, await unpaid.join(1), 5);
  assert.equal(never.opened(), 0);

  const h = home(t, () => 1, { env, streams: { charge(key, units) { paid[key] += units; } } }), link = linked(h);
  await stroll(h, await h.join(1), 8);
  const count = op => link.calls.filter(call => call.endsWith(op)).length;
  assert.ok(count("input") >= 5);
  assert.deepEqual(paid, { batches: count("input"), picks: count("revision") + count("pick") });
});

test("regression: a player who stops is sent once more after the owner's save, so an owner that restarted before it cannot leave them behind", async t => {
  const h = home(t), sent = [], input = h.streams.input;
  h.streams.input = (owner, epoch, updates) => { sent.push(updates); return input(owner, epoch, updates); };
  const p = await h.join(1);
  for (let i = 0; i < 80; i++) {
    p.x = i / 10;
    p.poseSeq++;
    await h.pass(100);
  }
  const count = sent.length, [last] = sent.at(-1);
  assert.ok(count <= 82, "A moving player is never sent twice");
  for (let i = 0; i < 7; i++) await h.pass(800);
  assert.equal(sent.length, count);
  await h.pass(800);
  assert.equal(sent.length, count + 1);
  assert.equal(sent.at(-1)[0].x, last.x);
  assert.ok(sent.at(-1)[0].sequence > last.sequence);
  for (let i = 0; i < 40; i++) await h.pass(800);
  assert.equal(sent.length, count + 1);
});

test("regression: on a busy home a change is applied by the pass behind the one in flight, which passing() names while settled() waits for traffic to stop", async t => {
  const h = home(t), first = await h.join(1);
  const idle = () => new Promise(resolve => setImmediate(resolve));
  // Hold every pick open, and tick as a Room snapshot does while each pass is in flight.
  const open = [], pick = h.streams.pickHome;
  h.streams.pickHome = (...args) => new Promise(resolve => open.push(() => resolve(pick(...args))));
  first.poseSeq++;
  h.motion.tick();
  await idle();
  assert.equal(open.length, 1);
  const p = { id: 2, body: "fixture-2", zone: "outside", x: 0, y: 0, z: 0, yaw: 0, poseSeq: 1,
    seat: { until: Date.now() + 45000 }, ws: {} };
  h.room.players.set(2, p);
  const applied = Promise.resolve(h.motion.passing()).then(() => h.motion.passing());
  h.motion.changed(p);
  let settled = false, done = false;
  h.motion.settled().then(() => { settled = true; });
  applied.then(() => { done = true; });
  assert.equal(h.motion.assignment(p), null);
  for (let i = 0; i < 2; i++) {
    assert.equal(done, false);
    h.motion.tick();
    open.shift()();
    await idle();
  }
  assert.equal(done, true);
  assert.ok(h.motion.assignment(p));
  assert.equal(settled, false);
  assert.equal(open.length, 1);
  open.shift()();
  await idle();
  assert.equal(settled, true);
  assert.equal(h.motion.passing(), null);
  assert.equal(h.motion.stats().failures, 0);
});

test("regression: a motion hint cannot carry its request chain back into movement or directory RPCs", async t => {
  const h = home(t), player = await h.join(1);
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const context = new AsyncLocalStorage(), calls = [], alarms = [], timers = [];
  const before = h.picks();
  h.room.scheduleAlarm = async () => { alarms.push(h.motion.deadline()); };
  for (const [service, method] of [[h.streams, "input"], [h.streams, "pickHome"], [h.room.env.MOVEMENT_CONTROL, "command"]]) {
    const original = service[method];
    service[method] = (...args) => {
      calls.push([method, context.getStore()]);
      if (context.getStore() === "hint") throw new Error("Loop depth limit exceeded");
      return original(...args);
    };
  }
  const schedule = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", (callback, ms, ...args) => {
    if (ms !== 75) return schedule(callback, ms, ...args);
    const origin = context.getStore();
    timers.push(() => context.run(origin, callback));
    return timers.length;
  });
  // A pose arrives while a remote notification is due. A poll in the
  // notification's own timer context used to publish another notification.
  player.poseSeq++;
  context.run("hint", () => {
    h.motion.ready(1);
    h.motion.ready(1);
  });
  h.advance(75);
  if (timers.length) timers.shift()();
  if (h.motion.deadline() <= Date.now()) context.run("alarm", () => h.motion.tick());
  await h.motion.settled();
  assert.equal(h.motion.stats().failures, 0);
  assert.deepEqual(calls, [["input", "alarm"], ["pickHome", "alarm"]]);
  assert.deepEqual(alarms, [100075]);
  assert.equal(h.picks(), before + 1);
  // A second hint during an active poll burst just extends the read window.
  context.run("hint", () => h.motion.ready(1));
  assert.equal(alarms.length, 1);
  h.advance(75);
  timers.shift()();
  await h.motion.settled();
  assert.deepEqual(calls.at(-1), ["pickHome", "alarm"]);
  assert.equal(h.picks(), before + 2);
  h.advance(1300);
  timers.shift()();
  await h.motion.settled();
  assert.equal(timers.length, 0);
  assert.equal(h.motion.deadline(), 102250);
  assert.deepEqual(alarms, [100075, 102250]);
  // An ordinary pass can serve an idle hint first and must consume the deadline.
  context.run("hint", () => h.motion.ready(1));
  assert.deepEqual(alarms, [100075, 102250, 101525]);
  await h.pass(10);
  assert.equal(h.motion.deadline(), 102250);
  assert.equal(h.motion.stats().failures, 0);
});

test("regression: an idle home finds a new neighbour and its final pose without a node callback", async t => {
  const h = home(t), timers = [];
  const schedule = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", (fn, delay, ...args) => {
    if (delay !== 75) return schedule(fn, delay, ...args);
    timers.push(fn);
    return timers.length;
  });
  const p = await h.join(1);
  assert.equal(h.motion.deadline(), Date.now() + 800);
  assert.equal(timers.length, 0);
  const other = { id: 2, owner: 2, generation: 1, home: 2, login: "b", body: "fixture-2" };
  const shared = h.streams.shared;
  h.streams.shared = async () => ({ ...await shared(), profiles: [other] });
  let x = 4;
  h.streams.pickHome = async epoch => epoch === 1 ? { ok: false, code: "resync" } :
    { ok: true, views: [{ id: p.id, rows: x ? [{ ...other, x, y: 0, z: 0, yaw: 0 }] : [], cursor: x || 5 }] };
  await h.pass(800);
  assert.equal(h.motion.stats().served, 1);
  assert.equal(timers.length, 1);
  for (const next of [5, 0]) {
    x = next;
    h.advance(next ? 75 : 1300);
    timers.shift()();
    await h.motion.settled();
  }
  assert.equal(h.motion.stats().served, 2);
  assert.equal(h.motion.stats().failures, 0);
  assert.equal(timers.length, 0);
  assert.equal(h.motion.deadline(), Date.now() + 800);
  h.room.players.delete(1);
  h.motion.changed(p);
  await h.motion.settled();
  assert.equal(h.motion.deadline(), Infinity);
});

// The Room's side of the adapter's alarm, as room.js has it. An alarm run starts a due adapter and registers
// what the adapter gives while that pass is still running. A later scheduleAlarm() moves the alarm only when
// it is too late, and `earlier` keeps each time the adapter needed that.
function alarmed(h) {
  const earlier = [], runs = [];
  let registered = h.motion.deadline();
  h.room.scheduleAlarm = async () => { if (h.motion.deadline() < registered) earlier.push(registered = h.motion.deadline()); };
  return { earlier, runs, registered: () => registered,
    alarm() {
      h.advance(registered - Date.now());
      runs.push(Date.now());
      if (h.motion.deadline() <= Date.now()) h.motion.tick();
      registered = h.motion.deadline();
    },
    // Holds the next view reply open until the returned function is called.
    slow() {
      const view = h.streams.pickHome;
      let reply;
      h.streams.pickHome = (...args) => new Promise(resolve => {
        h.streams.pickHome = view;
        reply = () => resolve(view(...args));
      });
      return () => reply();
    } };
}
const reached = () => new Promise(resolve => setImmediate(resolve));
const renewals = h => h.calls.filter(op => op === "renew").length;

test("regression: a home run by its alarm alone keeps its probes and renewals without pulling the alarm earlier", async t => {
  const h = home(t);
  await h.join(1);
  const a = alarmed(h);
  for (let i = 0; i < 5; i++) {
    a.alarm();
    await h.motion.settled();
  }
  // Probes 800 ms apart, and the renewal on its own three seconds.
  assert.deepEqual(a.runs, [100800, 101600, 102400, 103000, 103200]);
  assert.deepEqual([h.picks(), renewals(h)], [6, 2]);
  assert.deepEqual(a.earlier, []);
  // A pass slower than the probe. The alarm keeps its pace, and the probe it met runs as the slow pass ends.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const release = a.slow();
  a.alarm();
  await reached();
  a.alarm();
  assert.deepEqual(a.runs.slice(5), [104000, 104800]);
  release();
  await h.motion.settled();
  assert.deepEqual([h.picks(), h.motion.deadline()], [8, a.registered()]);
  assert.deepEqual(a.earlier, []);
  assert.equal(h.motion.stats().failures, 0);
});

test("contract: with PROBE_TIMER a home probes as often from its own timer, and its alarm runs for renewals alone", async t => {
  const h = home(t, undefined, { env: { PROBE_TIMER: "1" } });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await h.join(1);
  const a = alarmed(h), first = h.picks(), probes = [];
  const until = async at => {
    while (Date.now() < at) {
      h.advance(100);
      const before = h.picks();
      t.mock.timers.tick(100);
      await h.motion.settled();
      if (h.picks() > before) probes.push(Date.now());
      if (a.registered() <= Date.now()) { a.alarm(); await h.motion.settled(); }
    }
  };
  await until(106000);
  assert.deepEqual(a.runs, [103000, 106000]);
  assert.deepEqual(probes, [100800, 101600, 102400, 103200, 104000, 104800, 105600]);
  assert.deepEqual([h.picks() - first, renewals(h), a.earlier.length], [9, 3, 0]);
  // Everyone gone: nothing left to wake for.
  h.room.players.clear();
  h.motion.tick();
  await h.motion.settled();
  const last = h.picks();
  h.advance(5000);
  t.mock.timers.tick(5000);
  await h.motion.settled();
  assert.deepEqual([h.picks(), h.motion.deadline()], [last, Infinity]);
  assert.equal(h.motion.stats().failures, 0);
});

for (const moving of [false, true]) test("regression: a renewal that falls due while a slow pass runs is made as that pass ends, " +
  (moving ? "with" : "without") + " movement", async t => {
  const h = home(t);
  await h.join(1);
  const a = alarmed(h);
  for (let i = 0; i < 2; i++) {
    a.alarm();
    await h.motion.settled();
  }
  // The 2.4 s pass checks the renewal, then its view reply is held past the three seconds.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const release = a.slow();
  a.alarm();
  await reached();
  // Movement keeps flushing into the adapter while the pass is slow.
  if (moving) {
    h.advance(380);
    h.motion.tick();
  }
  a.alarm();
  assert.deepEqual(a.runs, [100800, 101600, 102400, 103000]);
  h.advance(50);
  release();
  await h.motion.settled();
  // One more pass, and it renews 50 ms after the three seconds, not at the 3.2 s probe.
  assert.deepEqual([Date.now(), h.picks(), renewals(h), a.registered(), h.motion.deadline()], [103050, 5, 2, 103200, 103200]);
  a.alarm();
  await h.motion.settled();
  assert.deepEqual([a.runs.at(-1), h.picks(), renewals(h), a.registered()], [103200, 6, 2, 104000]);
  assert.deepEqual(a.earlier, []);
  assert.equal(h.motion.stats().failures, 0);
});

test("regression: one slow input gets an exact copy within the same deadline, two slow replies still stop", async t => {
  const h = home(t), a = await h.join(1), calls = [], replies = [];
  h.streams.input = (owner, epoch, moves) => new Promise(resolve => {
    calls.push({ owner, epoch, moves: structuredClone(moves) });
    replies.push(resolve);
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const receipt = { ok: true, accepted: 1, inputBatches: 1, frameWrites: 1 };
  a.poseSeq++;
  const first = h.pass();
  await flush();
  assert.equal(calls.length, 1);
  a.x = 7;
  a.poseSeq++;
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  replies[1](receipt);
  await first;
  replies[0](receipt);
  await flush();
  assert.equal(h.motion.stats().failures, 0);
  assert.equal(h.motion.stats().inputBatches, 2);
  assert.equal(h.motion.stats().inputHedges, 1);
  const second = h.pass();
  await flush();
  assert.equal(calls[2].moves[0].x, 7);
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls.length, 4);
  t.mock.timers.tick(1000);
  await second;
  assert.equal(h.motion.stats().firstReason, "timeout");
  assert.equal(h.motion.stats().firstStage, "input");
  assert.equal(h.motion.stats().failures, 1);
  replies[2](receipt);
  replies[3](receipt);
  await flush();
  assert.equal(h.motion.stats().inputBatches, 2);
});

test("rule: a synchronous allowance refusal on the second dispatch is still a failure", async t => {
  const h = home(t), a = await h.join(1);
  let finish;
  h.streams.input = () => {
    if (finish) throw new Error("Private motion allowance exhausted");
    return new Promise(resolve => { finish = resolve; });
  };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  a.poseSeq++;
  const pass = h.pass();
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(1000);
  await pass;
  assert.equal(h.motion.stats().firstReason, "allowance");
  finish({ ok: true, accepted: 1 });
});

test("regression: one pending home view gets an identical copy and only the winning cursor advances", async t => {
  const h = home(t), a = await h.join(1), calls = [], replies = [];
  h.streams.pickHome = (epoch, listeners) => new Promise(resolve => {
    calls.push({ epoch, listeners: structuredClone(listeners) });
    replies.push(cursor => resolve({ ok: true, views: [{ id: a.id, rows: [], cursor }] }));
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const pass = h.pass();
  await flush();
  a.x = 7;
  t.mock.timers.tick(999);
  assert.equal(calls.length, 1);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  replies[1](9);
  await pass;
  const next = h.pass();
  await flush();
  assert.equal(calls[2].listeners[0].ack, 9);
  assert.equal(calls[2].listeners[0].position.x, 7);
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls.length, 3, "no new copy while the first pair is outstanding");
  replies[2](10);
  await next;
  replies[0](8);
  await flush();
  const last = h.pass();
  await flush();
  assert.equal(calls[3].listeners[0].ack, 10);
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls.length, 5);
  assert.equal(h.motion.stats().failures, 0);
  t.mock.timers.tick(1000);
  await last;
  const s = h.motion.stats();
  assert.deepEqual([s.firstStage, s.firstReason, s.failures, s.viewHedges, s.inputHedges],
    ["view", "timeout", 1, 2, 0]);
  replies[3](11);
  replies[4](12);
  await flush();
});

test("regression: one lost view reply keeps every assignment and remote view in the home", async t => {
  const h = home(t), a = await h.join(1), b = await h.join(2);
  assert.equal(h.motion.stats().failures, 0);
  const calls = h.calls.length, resets = h.resets();
  h.fail.view = 1;
  await h.pass(100);
  const s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage, s.firstReason, s.failureStage], [1, "view", "other", "view"]);
  // The directory still holds both assignments, so voice and actions keep theirs.
  assert.equal(h.motion.assignment(a)?.owner, 1);
  assert.equal(h.motion.assignment(b)?.owner, 1);
  assert.deepEqual(h.lost(), []);
  assert.equal(s.notified, 2);
  assert.equal(h.resets(), resets, "a first failure does not wipe the page's remote view");
  // The retry needs no directory command at all: nothing was in doubt.
  await h.pass(600);
  assert.equal(h.calls.length, calls);
  assert.equal(h.motion.stats().failures, 1);
});

test("regression: a poke and a walk queued as the home renews its leases still reach the loose pieces", async t => {
  const h = home(t), p = await h.join(1), sent = [];
  h.room.motion = h.motion;
  h.room.npcEligible = () => true;
  h.room.env.ROOM = { getByName: () => ({ propsUpdate: q => sent.push(q) }) };
  const props = propHome(h.room);
  Object.assign(p, { props: true, x: pieces[0].x - 1, z: pieces[0].z });
  props.walk(p);
  await h.pass(2990);
  p.x += .1;
  props.walk(p);
  props.input(p, { k: "k", a: [0] });
  const lease = h.motion.assignment(p), renewals = h.calls.filter(op => op === "renew").length;
  await h.pass(20);
  assert.equal(h.calls.filter(op => op === "renew").length, renewals + 1);
  assert.notEqual(h.motion.assignment(p), lease);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(sent.map(q => [q.actions.length, q.walkers.length]), [[1, 1]]);
});

test("regression: a second failure in a row still clears every remote view", async t => {
  const h = home(t);
  await h.join(1); await h.join(2);
  const resets = h.resets();
  h.fail.view = 2;
  await h.pass(100);
  await h.pass(600);
  assert.equal(h.motion.stats().failures, 2);
  assert.equal(h.resets(), resets + 2);
  assert.deepEqual(h.lost(), [], "and still no assignment was withdrawn");
});

test("contract: an explicit refusal of the view still withdraws every listener and reads each one back", async t => {
  const h = home(t), a = await h.join(1), b = await h.join(2);
  h.fail.refuse = 1;
  await h.pass(100);
  const s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage, s.firstReason], [1, "view", "view"]);
  // The service answered and said no. An assignment may have changed, so fail closed.
  assert.deepEqual(h.lost().sort(), [1, 2]);
  assert.equal(h.motion.assignment(a), null);
  assert.equal(h.motion.assignment(b), null);
  const before = h.calls.length;
  await h.pass(600);
  const after = h.calls.slice(before);
  assert.equal(after.filter(op => op === "read").length, 2);
  assert.equal(h.motion.assignment(a)?.owner, 1);
  assert.equal(h.motion.assignment(b)?.owner, 1);
});

test("contract: an unreachable directory is asked once per pass, not once per player", async t => {
  const h = home(t);
  for (const id of [1, 2, 3, 4]) await h.join(id);
  // Put all four leases in doubt, then make the directory stop answering.
  h.fail.renew.add(1);
  await h.pass(3001);
  assert.deepEqual(h.lost().sort(), [1, 2, 3, 4]);
  h.fail.reads = true;
  const before = h.calls.length;
  await h.pass(600);
  assert.equal(h.calls.slice(before).filter(op => op === "read").length, 1);
  assert.equal(h.motion.stats().failures, 2);
  // When it answers again every player is read back and nobody was admitted twice.
  h.fail.reads = false;
  await h.pass(1100);
  assert.equal(h.motion.stats().notified, 4);
  assert.equal(h.calls.filter(op => op === "admit").length, 4);
});

test("regression: a player the directory cannot admit does not stop the others", async t => {
  const h = home(t), a = await h.join(1), b = await h.join(2);
  const picks = h.picks();
  h.fail.admit.add(3);
  const c = await h.join(3);
  const s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage, s.firstReason], [1, "reconcile", "admission"]);
  assert.equal(h.picks(), picks + 1, "the pass still delivered a view to the admitted players");
  assert.equal(h.motion.assignment(a)?.owner, 1);
  assert.equal(h.motion.assignment(b)?.owner, 1);
  assert.equal(h.motion.assignment(c), null);
  assert.deepEqual(h.lost(), []);
  // Back off only the rejected player. A second refusal must not clear
  // the other listeners or stop their polls during the longer delay.
  const resets = h.resets();
  assert.equal(h.motion.deadline(), Date.now() + 500);
  await h.pass(250);
  assert.equal(h.calls.filter(op => op === "admit").length, 3);
  assert.equal(h.picks(), picks + 2);
  await h.pass(250);
  assert.equal(h.motion.stats().failures, 2);
  assert.equal(h.resets(), resets);
  h.fail.admit.clear();
  await h.pass(999);
  assert.equal(h.motion.assignment(c), null);
  assert.equal(h.picks(), picks + 4);
  assert.equal(h.motion.deadline(), Date.now() + 1);
  await h.pass(1);
  assert.equal(h.motion.assignment(c)?.owner, 1);
  assert.equal(h.motion.stats().failures, 2);
});

test("regression: a home replaces the membership a lost connection left, without a failed pass", async t => {
  const h = home(t), control = h.room.env.MOVEMENT_CONTROL, answer = control.command, replaced = [];
  control.command = async q => {
    if (q.op === "admit") replaced.push(q.replace);
    return q.op === "admit" && q.replace !== 7 ? { ok: false, code: "stale", generation: 7 } : answer(q);
  };
  const p = await h.join(1);
  assert.deepEqual(replaced, [0, 7]);
  assert.equal(h.motion.assignment(p)?.owner, 1);
  assert.equal(h.motion.stats().failures, 0);
});

test("rule: a late or losing replacement never takes a newer membership back", async t => {
  const h = home(t), control = h.room.env.MOVEMENT_CONTROL, answer = control.command, asked = [];
  let reply = null, left = 7;
  control.command = async q => {
    if (q.op !== "admit") return answer(q);
    asked.push([q.session, q.replace]);
    if (reply === null) await new Promise(resolve => { reply = resolve; });
    if (q.replace && q.replace === left) return answer(q);
    return { ok: false, code: "stale", ...(q.replace ? {} : left ? { generation: left } : {}) };
  };
  // The page opens a newer connection while the first answer is still on its way.
  const joining = h.join(1), first = h.room.players.get(1), session = first.motionSession;
  await new Promise(setImmediate);
  const next = { ...first, motionSession: null, ws: {} };
  h.room.players.set(1, next);
  h.motion.changed(next);
  reply();
  await joining;
  await h.pass(600);
  assert.deepEqual(asked, [[session, 0], [next.motionSession, 0], [next.motionSession, 7]]);
  assert.equal(h.motion.assignment(first), null);
  assert.equal(h.motion.assignment(next)?.owner, 1);
  // The seat goes to another home between the two commands: one refused replacement, then no other.
  asked.length = 0;
  const wait = control.command;
  control.command = async q => { if (q.op === "admit" && q.replace) left = 0; return wait(q); };
  const other = await h.join(2);
  await h.pass(600);
  await h.pass(1100);
  assert.deepEqual(asked.map(a => a[1]), [0, 7, 0, 0]);
  assert.equal(h.motion.assignment(other), null);
  assert.equal(h.motion.assignment(next)?.owner, 1, "the others keep theirs");
});

test("regression: a partial renewal keeps accepted peers on voice and reads back only the missing member", async t => {
  const h = home(t), first = await h.join(1), second = await h.join(2);
  const control = h.room.env.MOVEMENT_CONTROL, answer = control.command, reads = [];
  control.command = async q => {
    if (q.op === "read") reads.push(q.id);
    const result = await answer(q);
    if (q.op === "renew") result.accepted = [second.id];
    return result;
  };
  const picks = h.picks();
  await h.pass(3001);
  assert.deepEqual(h.lost(), [first.id]);
  assert.equal(h.motion.assignment(first), null);
  assert.equal(h.motion.assignment(second)?.expiresAt, Date.now() + 45000);
  assert.equal(h.picks(), picks + 1);
  assert.equal(h.motion.stats().firstReason, "renewal");
  await h.pass(499);
  assert.deepEqual(reads, []);
  await h.pass(1);
  assert.deepEqual(reads, [first.id]);
  assert.equal(h.motion.assignment(first)?.owner, 1);
  assert.deepEqual(h.lost(), [first.id]);
});

test("contract: a lost renewal withdraws only that owner's group, and reads it back before use", async t => {
  const h = home(t, id => id <= 2 ? 1 : 2);
  const p = [];
  for (const id of [1, 2, 3, 4]) p.push(await h.join(id));
  h.fail.renew.add(1);
  await h.pass(3001);
  const s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage], [1, "renew"]);
  assert.deepEqual(h.lost().sort(), [1, 2]);
  assert.equal(h.motion.assignment(p[0]), null);
  assert.equal(h.motion.assignment(p[2])?.owner, 2);
  assert.equal(h.motion.assignment(p[3])?.owner, 2);
  const before = h.calls.length;
  await h.pass(600);
  const after = h.calls.slice(before);
  assert.equal(after.filter(op => op === "read").length, 2);
  assert.equal(after.filter(op => op === "recover").length, 2);
  assert.equal(h.motion.assignment(p[0])?.owner, 1);
  assert.equal(h.motion.stats().failures, 1);
});

test("regression: membership changes are not counted as repeated topology loss", async t => {
  const h = home(t);
  await h.join(1); await h.join(2);
  // Three reads in a row each find a newer membership revision, as an arrival burst produces.
  h.fail.bump = true;
  h.fail.resync = 3;
  await h.pass(100);
  let s = h.motion.stats();
  assert.deepEqual([s.failures, s.resyncs], [0, 3]);
  // The same membership lost three times is still a failure.
  h.fail.bump = false;
  h.fail.resync = 3;
  await h.pass(100);
  s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage, s.firstReason], [1, "resync", "resync"]);
});

test("contract: resyncs with no view served are bounded even when membership keeps changing", async t => {
  const h = home(t);
  await h.join(1); await h.join(2);
  // Every read finds a newer membership revision and no view is ever served.
  h.fail.bump = true;
  h.fail.resync = 9;
  await h.pass(100);
  const s = h.motion.stats();
  assert.deepEqual([s.failures, s.firstStage, s.firstReason, s.resyncs], [1, "resync", "resync", 9]);
});

test("contract: the first fault has a fixed label, a time and the adapter's start, and no error text", async t => {
  for (const [error, label] of [[new Error("Private motion allowance exhausted"), "allowance"],
    [new TypeError("simulated internal detail"), "type"], [new Error("simulated internal detail"), "other"],
    [Object.assign(new Error("simulated internal detail"), { overloaded: true }), "overload"],
    // regression: the platform's own texts for a reset object and a throttled account read "other",
    // and a storage timeout, which the runtime marks overloaded, lost the fact that the object was reset.
    [Object.assign(new Error("Durable Object storage operation exceeded timeout which caused object to be reset."),
      { overloaded: true }), "reset"],
    [new Error("A call to blockConcurrencyWhile() in a Durable Object waited for too long. " +
      "The call was canceled and the Durable Object was reset."), "reset"],
    [new Error("Internal error in Durable Object storage write caused object to be reset; reference = 0"), "reset"],
    [new Error("Your account is generating too much load on Durable Objects. Please back off and try again later."), "overload"],
    [new Error("Your account is doing too many concurrent storage operations. Please back off and try again later."), "overload"],
    [new Error("Loop depth limit exceeded"), "depth"],
    [new Error("Durable Object reset because its code was updated."), "deploy"]]) {
    const h = home(t);
    await h.join(1);
    h.fail.error = error;
    h.fail.view = 1;
    await h.pass(100);
    const s = h.motion.stats();
    assert.deepEqual([s.firstStage, s.firstReason, s.firstAt, s.since], ["view", label, 100100, 100000]);
    assert.ok(!JSON.stringify(s).includes("simulated") && !JSON.stringify(s).includes("exhausted"));
    t.mock.restoreAll();
  }
});
