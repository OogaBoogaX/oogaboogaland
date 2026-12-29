// In-process Worker bindings. Each socket dispatches asynchronously to its opposite endpoint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { readJsonc } from "./cloudflare-host.mjs";
import { routesFor } from "../motion/routes.js";
import { pack, unpack } from "../motion/envelope.js";
import { MAX_GROUPS, nodeOf } from "../motion/groups.js";
import { channel } from "../motion/channel.js";
import { linkTo } from "../crowd/link.js";
import { motionLinks } from "../src/motion-links.js";
import { unpackView } from "../crowd/view.js";
import { outsideLook } from "../src/outside-look.js";
const { MotionControl, MotionNode, MotionTopology, default: worker } = await import("../motion/transport.js");
const actor = id => ({ ok: true, owner: id, id, generation: id, session: "test-connection-" + id,
  state: "active", awaiting: false, expiresAt: Date.now() + 45000, zone: "outside" });
const at = { x: 1, y: 0, z: 2, yaw: 0 };
const batch = accepted => ({ ok: true, accepted });
const until = async f => {
  for (let n = 0; n < 100; n++) { if (f()) return; await wait(20); }
  assert.fail("missing transport event");
};

async function network(t) {
  const pairs = [], members = [actor(1), actor(2)], nodes = new Map(), stores = new Map(), poses = new Map();
  const original = globalThis.Response, previous = globalThis.WebSocketPair;
  globalThis.Response = class extends original {
    constructor(body, options) {
      if (options.status !== 101) { super(body, options); return; }
      super(null);
      Object.defineProperty(this, "status", { value: 101 });
      this.webSocket = options.webSocket;
    }
  };
  class Socket extends EventTarget {
    readyState = 1;
    accepted = 0;
    accept() { this.accepted++; }
    send(data) { queueMicrotask(() => this.peer.dispatchEvent(new MessageEvent("message", { data }))); }
    close() {
      // As in workerd: only an accepted end can close.
      if (!this.accepted) throw new TypeError("Not accepted");
      if (this.readyState !== 1) return;
      this.readyState = this.peer.readyState = 3;
      this.dispatchEvent(new Event("close"));
      this.peer.dispatchEvent(new Event("close"));
    }
  }
  globalThis.WebSocketPair = class {
    constructor() {
      const a = new Socket(), b = new Socket();
      a.peer = b;
      b.peer = a;
      pairs.push(a);
      return [a, b];
    }
  };
  let epoch = 0;
  const directory = {
    revision: 1,
    command(q) {
      if (q.op === "revision") return { ok: true, revision: this.revision };
      if (q.op === "snapshot") return { ok: true, epoch: ++epoch, revision: this.revision, members };
      if (q.op === "renew") return { ok: true, moved: members[0] };
      return { revision: this.revision, ...members.find(p => p.id === q.id && p.session === q.session) };
    },
    input(owner, moves) { poses.set(owner, moves); return batch(moves); },
    baseline(owner, generations) {
      const rows = poses.get(owner) || [];
      return batch(structuredClone(generations ? rows.filter(p => generations.includes(p.generation)) : rows));
    }
  };
  const env = { ENVIRONMENT: "staging", MOTION_STREAMS: "1", MOVEMENT_CONTROL: directory,
    MOTION: { getByName: name => nodes.get(name) } };
  const control = new MotionControl({}, env);
  const saved = new Map();
  const topology = new MotionTopology({ id: { name: "outside" }, storage: {
    get: k => saved.get(k), put: (k, v) => saved.set(k, v), setAlarm: at => saved.set("alarm", at)
  } }, env);
  env.MOTION_TOPOLOGY = { getByName: () => topology };
  async function wake(owner) {
    const name = "motion-" + owner;
    const storage = stores.get(owner) || { async get(k) { return this[k]; }, async delete(k) { delete this[k]; },
      async setAlarm(at) { this.alarm = at; }, async put(k, v) { if (typeof k === "string") this[k] = v; else Object.assign(this, k); } };
    stores.set(owner, storage);
    const held = new Map();
    const ctx = { storage, id: { name }, blockConcurrencyWhile(f) { return this.ready = f(); },
      getWebSockets: tag => [...held.keys()].filter(ws => !tag || held.get(ws) === tag),
      acceptWebSocket(ws, [tag]) {
        ws.accept();
        held.set(ws, tag);
        ws.addEventListener("message", e => node.webSocketMessage(ws, e.data));
        ws.addEventListener("close", () => { node.webSocketClose(ws); held.delete(ws); });
      } };
    const node = new MotionNode(ctx, env);
    await ctx.ready;
    nodes.set(name, node);
    return node;
  }
  t.after(async () => {
    for (const node of nodes.values()) await node.abort(node.stats().epoch ?? epoch);
    globalThis.Response = original;
    if (previous) globalThis.WebSocketPair = previous;
    else delete globalThis.WebSocketPair;
  });
  return { a: await wake(1), b: await wake(2), members, control, pairs, wake, directory, stores };
}

test("regression: neither publication nor a peer frame calls back into a socket home", async t => {
  const { control, members, a, b } = await network(t);
  const callbacks = [];
  a.env.ISLAND_ROOMS = { getByName(name) { return { async motionReady() { callbacks.push(name); } }; } };
  a.ctx.waitUntil = b.ctx.waitUntil = () => {};
  for (const member of members) member.home = member.id;
  const { epoch } = await control.shared();
  assert.equal((await control.input(1, epoch, [{ ...members[0], ...at, sequence: 1 }])).accepted, 1);
  await until(() => a.stats().transport.replies === 1);
  const result = await control.pickHome(epoch, [{ key: members[1], position: at, ack: 0 }]);
  assert.equal(result.views[0].rows[0].id, members[0].id);
  assert.deepEqual(callbacks, []);
});

test("contract: a rebalanced home checks one revision across owners and still rejects stale listeners", async t => {
  const { control, members, directory } = await network(t);
  const { epoch } = await control.shared();
  const read = t.mock.method(directory, "command");
  const listeners = members.map(key => ({ key, position: at }));
  const result = await control.pickHome(epoch, listeners);
  assert.deepEqual(result.views.map(v => v.id), [1, 2]);
  assert.equal(read.mock.callCount(), 1);
  assert.equal((await control.pickHome(epoch, [listeners[0], listeners[0]])).code, "stale");
  const late = structuredClone(listeners);
  late[1].key.generation++;
  assert.equal((await control.pickHome(epoch, late)).code, "stale");
  directory.revision++;
  assert.equal((await control.pickHome(epoch, listeners)).code, "resync");
});

test("contract: socket homes share one epoch and a delayed recovery cannot replace its successor", async t => {
  const { control, members, directory } = await network(t);
  for (const p of members) Object.assign(p, { home: p.id, login: "actor" + p.id, display: "player", body: "actor" + p.id });
  const first = await Promise.all(Array.from({ length: 32 }, () => control.shared()));
  assert.ok(first.every(x => x.ok && x.epoch === first[0].epoch));
  assert.equal(first[0].profiles.length, 2);
  assert.ok(!JSON.stringify(first[0]).includes(members[0].session));
  assert.equal((await control.shared()).epoch, first[0].epoch);
  const request = { id: crypto.randomUUID(), until: Date.now() + 2400 };
  const cached = await control.shared(0, [], request);
  assert.deepEqual((await control.shared(0, [], request)).profiles, cached.profiles);
  members[0].display = "new profile";
  const recovered = await control.shared(first[0].epoch);
  // A delayed copy gets the graph in force without another rotation, never the retired one.
  const copy = await control.shared(0, [], request);
  assert.equal(copy.epoch, recovered.epoch);
  assert.equal(copy.profiles[0].display, "new profile");
  assert.equal(copy.copies, cached.copies);
  assert.equal((await control.shared()).epoch, recovered.epoch);
  assert.ok(recovered.epoch > first[0].epoch);
  assert.equal((await control.shared(first[0].epoch)).epoch, recovered.epoch);
  members.pop();
  directory.revision++;
  assert.deepEqual((await control.shared()).owners, [1]);
  assert.deepEqual(await control.drained(2), { ok: true, active: false, incoming: 0, outgoing: 0 });
  assert.equal((await control.drained(1)).active, true);
});

for (const op of ["snapshot", "install", "baseline", "publish"]) test(
  "regression: a delayed shared " + op + " reply seeds one graph without reinstalling it", async t => {
    const { a, members, control, directory, stores } = await network(t);
    members.pop();
    let now = Date.now(), calls = 0, release, started;
    t.mock.method(Date, "now", () => now);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const held = new Promise(resolve => { release = resolve; });
    const waiting = new Promise(resolve => { started = resolve; });
    const target = op === "snapshot" || op === "baseline" ? directory : a;
    const name = op === "snapshot" ? "command" : op;
    const invoke = target[name].bind(target);
    let first;
    t.mock.method(target, name, async (...args) => {
      if (++calls === 1) {
        first = await invoke(...args);
        started();
        await held;
        return first;
      }
      return op === "snapshot" ? first : invoke(...args);
    });
    const request = { id: crypto.randomUUID(), until: now + 2000 };
    const pending = control.shared(0, [], request);
    // A second home joins the round that is running.
    const joined = control.shared(0, [], { ...request, id: crypto.randomUUID() });
    now += 80;
    t.mock.timers.tick(80);
    await waiting;
    now += 1000;
    t.mock.timers.tick(1000);
    assert.equal(calls, 2);
    const reply = await pending;
    release();
    assert.ok(reply.ok);
    assert.deepEqual([reply.copies, (await joined).copies], [1, 1]);
    assert.deepEqual(await control.shared(0, [], { ...request }), reply);
    assert.equal((await control.shared(1, [], request)).code, "routes");
    // The next round made none, whether or not the service kept its memory.
    const later = control.shared(0, [], { ...request, id: crypto.randomUUID() });
    now += 80;
    t.mock.timers.tick(80);
    assert.equal((await later).copies, 0);
    const saved = stores.get(1).plan;
    assert.equal(await a.install({ ...saved, revision: saved.revision + 1 }, request), false);
    assert.equal(await a.install(structuredClone(saved), request), true);
    await a.abort(reply.epoch);
    assert.equal(await a.install(saved, request), false);
  });

test("regression: a venue departure cannot strand the other outdoor homes until the old pose expires", async t => {
  const { control, members, directory, wake, a } = await network(t);
  const visitor = { ...actor(3), owner: 1 };
  members.push(visitor);
  const first = await control.shared();
  const moves = [members[0], visitor].map(p => ({ ...p, ...at, sequence: 1 }));
  assert.equal((await control.input(1, first.epoch, moves)).accepted, 2);
  // socketMove removes the directory entry before the movement owner's lease elapses.
  members.pop();
  directory.revision++;
  const next = await control.shared();
  assert.ok(next.ok, next.code);
  assert.ok(next.epoch > first.epoch);
  const read = async () => {
    const result = await control.pickHome(next.epoch, [{ key: members[1], position: at, ack: 0 }]);
    return result.views?.[0].rows.map(p => p.id);
  };
  await until(() => a.stats().transport.replies === 1);
  assert.deepEqual(await read(), [1]);
  for (const owner of [1, 2]) assert.ok((await wake(owner)).stats().ok);
  assert.deepEqual(await read(), [1]);
});

test("rule: no public upgrades, mixed audiences, repeated edges or partially installed epochs", async t => {
  const { a, b, control, members, stores, directory } = await network(t);
  const config = readJsonc(new URL("../../wrangler.motion.staging.jsonc", import.meta.url));
  assert.equal(config.vars.MOTION_STREAMS, "0");
  assert.equal(config.workers_dev, false);
  assert.equal(worker.fetch().status, 404);
  assert.equal((await new MotionControl({}, config.vars).sync()).code, "disabled");
  assert.equal((await control.sync([[1, 2], [1, 2]])).code, "routes");
  members[0].suite = { index: 2 };
  assert.equal((await control.sync()).code, "directory");
  delete members[0].suite;
  const first = await control.sync();
  assert.ok(first.ok);
  assert.equal(b.fetch(new Request("https://motion.internal/stream", { headers: {
    Upgrade: "websocket", "x-owner": "1", "x-epoch": String(first.epoch), "x-grant": "wrong"
  } })).status, 404);
  directory.baseline = () => { throw new Error("owner unreachable"); };
  assert.equal((await control.sync()).code, "resync");
  assert.equal(a.stats().ok, false);
  assert.equal(b.stats().ok, false);
  assert.equal(stores.get(1).plan, undefined);
  assert.equal(await a.install({ epoch: first.epoch, owner: 1, retired: true }), false);
});

test("rule: a transferred actor still shares the local Room path with players on its original home", async t => {
  const { control, members, a } = await network(t);
  const [source, viewer] = members;
  source.home = viewer.home = 1;
  const { epoch } = await control.sync();
  assert.equal((await control.input(1, epoch, [{ ...source, ...at, sequence: 1 }])).accepted, 1);
  await until(() => a.stats().transport.replies === 1);
  const result = await control.pickHome(epoch, [{ key: viewer, position: at, ack: 0 }]);
  assert.deepEqual(result.views, [{ id: viewer.id, rows: [], cursor: 0 }]);
});

test("contract: links are off unless set, and a linked home gets RPC's answers but never publishes past its owner", async t => {
  const { control, members, directory, a, pairs } = await network(t);
  for (const p of members) p.home = 1;
  const request = (owner, home, upgrade = "websocket") => new Request("https://motion.internal/link",
    { headers: { Upgrade: upgrade, "x-owner": String(owner), "x-home": String(home) } });
  assert.equal((await control.shared()).links, undefined);
  assert.equal((await control.shared()).nodes, undefined);
  assert.equal(control.fetch(request(1, 1)).status, 404);
  assert.equal((await a.fetch(request(1, 1))).status, 404);
  a.env.MOTION_LINKS = "1";
  const { epoch, links } = await control.shared(1);
  assert.equal(links, true);
  for (const args of [[65, 1], [1.5, 1], [1, 0], [1, 33], [1, 1, "none"]]) assert.equal(control.fetch(request(...args)).status, 404);

  // The owner's own link: the node opens it on the first linked input and uses RPC until then.
  const opened = [], linked = [];
  directory.fetch = r => {
    const [client, server] = Object.values(new WebSocketPair());
    opened.push([r.headers.get("x-owner"), client]);
    server.addEventListener("message", e => {
      const [n, op, owner, moves] = JSON.parse(e.data);
      linked.push([op, owner]);
      server.send(JSON.stringify([n, directory.input(owner, moves)]));
    });
    return { webSocket: client };
  };
  const link = linkTo(() => control.fetch(request(1, 1)));
  await link.open();
  const rpc = t.mock.method(directory, "input"), move = { ...members[0], ...at, sequence: 1 };
  assert.deepEqual(await link.ask("input", epoch, [move]), { ok: true, accepted: 1, inputBatches: 1 });
  assert.equal(linked.length, 0);
  await until(() => a.stats().transport.replies === 1);
  assert.equal((await link.ask("input", epoch, [{ ...move, sequence: 2 }])).accepted, 1);
  assert.deepEqual(linked, [["input", 1]]);
  assert.deepEqual(opened.map(o => o[0]), ["1"]);

  // A pose the owner refuses never reaches a listener, whatever the home sent.
  const count = a.stats().transport.batches;
  rpc.mock.mockImplementationOnce(() => batch([]));
  assert.deepEqual([(await link.ask("input", epoch, [{ ...move, sequence: 3, x: 9 }])).accepted], [0]);
  rpc.mock.mockImplementationOnce(() => ({ ok: false }));
  assert.deepEqual(await link.ask("input", epoch, [{ ...move, sequence: 4, x: 9 }]), { ok: false, code: "input" });
  await wait(120);
  assert.equal(a.stats().transport.batches, count + 1);
  const written = rpc.mock.callCount();
  assert.equal((await link.ask("input", epoch + 1, [{ ...move, sequence: 5 }])).code, "resync");
  assert.equal(rpc.mock.callCount(), written);

  const listeners = [{ key: members[0], position: at }];
  assert.deepEqual(await link.ask("pick", epoch, listeners, 1), await control.pickHome(epoch, listeners));
  assert.equal((await link.ask("pick", epoch, listeners, 2)).code, "resync");
  // One link per home. The last to close takes the owner's link with it, so the node can sleep.
  const next = linkTo(() => control.fetch(request(1, 1)));
  await next.open();
  assert.equal(link.ready, false);
  assert.equal(opened[0][1].readyState, 1);
  await assert.rejects(next.ask("install", { owner: 1 }), /connection lost/);
  await wait(0);
  assert.equal(opened[0][1].readyState, 3);
  assert.ok(pairs.length >= 3);
});

test("regression: a node never repeats an owner's call, and an errored home link frees the owner's", async t => {
  const { control, members, directory, a } = await network(t);
  for (const p of members) p.home = 1;
  a.env.MOTION_LINKS = "1";
  const { epoch } = await control.shared(1), asked = [], owners = [], clock = Date.now;
  let ahead = 0;
  t.mock.method(Date, "now", () => clock() + ahead);
  directory.fetch = () => {
    const [client, server] = Object.values(new WebSocketPair());
    owners.push(client);
    server.addEventListener("message", e => asked.push(JSON.parse(e.data)[1]));
    return { webSocket: client };
  };
  const rpc = t.mock.method(directory, "input"), move = { ...members[0], ...at };
  const open = async () => {
    const link = linkTo(() => control.fetch(new Request("https://motion.internal/link",
      { headers: { Upgrade: "websocket", "x-owner": "1", "x-home": "1" } })));
    await link.open();
    return link;
  };
  // The owner is slow. The home's copy goes by RPC and it leaves, or the owner's link is lost.
  for (const [n, end] of [[1, link => link.drop()], [2, () => owners.at(-1).close()]]) {
    const link = await open();
    await link.ask("input", epoch, [{ ...move, sequence: 10 * n }]);
    await wait(0);
    const calls = rpc.mock.callCount(), slow = link.ask("input", epoch, [{ ...move, sequence: 10 * n + 1 }]);
    await wait(0);
    end(link);
    await assert.rejects(slow, /connection lost/);
    await wait(0);
    assert.equal(asked.length, n);
    assert.equal(rpc.mock.callCount(), calls, "Only the home may send it again");
    assert.equal(link.ready, false);
    ahead += 6000;
  }
  const link = await open();
  await link.ask("input", epoch, [{ ...move, sequence: 30 }]);
  await wait(0);
  assert.equal(owners.at(-1).readyState, 1);
  a.webSocketError(a.ctx.getWebSockets("home:1:1").at(-1));
  assert.equal(owners.at(-1).readyState, 3);
});

test("regression: a delayed identical input gets its publication receipt without a second delivery", async t => {
  const { control, directory, members, a } = await network(t), { epoch } = await control.sync();
  const move = { ...members[0], ...at, sequence: 9 };
  const write = t.mock.method(directory, "input");
  assert.equal((await control.input(1, epoch, [move])).accepted, 1);
  await until(() => a.stats().transport.replies === 1);
  write.mock.mockImplementationOnce(() => ({ ...batch([move]), frameWrites: 0, confirmedPriorWrite: true }));
  const copy = await control.input(1, epoch, [{ ...move }]);
  assert.deepEqual([copy.inputBatches, copy.frameWrites], [1, 1]);
  assert.equal(copy.accepted, 1);
  assert.equal(write.mock.calls[1].arguments[2], true);
  assert.equal(a.stats().transport.batches, 1);
  const late = patch => a.publish(epoch, batch([{ ...move, ...patch }]));
  for (const patch of [{ session: "different" }, { generation: 2 }, { x: 7 }, { sequence: 8 }, { owner: 2 }])
    assert.equal(late(patch).ok, false);
  assert.equal(a.publish(epoch + 1, batch([move])).ok, false);
  assert.equal((await control.input(1, epoch, [{ ...move, sequence: 10 }])).accepted, 1);
  assert.equal(late({}).ok, false);
});

test("regression: losing a home reply cannot suppress the last resting pose for that listener", async t => {
  const { control, members, a, wake } = await network(t);
  const [source, viewer] = members, { epoch } = await control.sync();
  assert.equal((await control.input(1, epoch, [{ ...source, ...at, sequence: 1 }])).accepted, 1);
  await until(() => a.stats().transport.replies === 1);
  const request = { key: viewer, position: at, ack: 0, target: source.id };
  const read = async () => (await control.pickHome(epoch, [request])).views[0];
  const lost = await read(), repaired = await read();
  assert.deepEqual(repaired.rows.map(p => p.id), [source.id]);
  assert.ok(repaired.cursor > lost.cursor);
  request.ack = repaired.cursor;
  assert.deepEqual((await read()).rows, []);
  request.ack = lost.cursor;
  assert.equal((await read()).rows[0].sequence, 1);
  // The home kept the first cursor. Lose the first reply after a cold
  // start in the same epoch, then have the home retry its unchanged ack.
  await wake(2);
  assert.equal((await read()).rows[0].sequence, 1);
  const retry = await read();
  assert.equal(retry.rows[0].sequence, 1);
  request.ack = retry.cursor;
  assert.deepEqual((await read()).rows, []);
  for (const patch of [{ ack: -1 }, { target: [1, 2] }])
    assert.equal((await control.pickHome(epoch, [{ ...request, ...patch }])).code, "stale");
});

test("contract: reconnect from a full frame, rebuild quiet views and fence the old sender on automatic transfer", async t => {
  const { control, members, pairs, a, wake, stores, directory } = await network(t);
  const [source, viewer] = members;
  const { epoch } = await control.sync();
  assert.equal(JSON.stringify(stores.get(2).plan).includes(source.session), false);
  assert.equal((await control.input(1, epoch, [{ ...source, ...at, sequence: 1 }])).accepted, 1);
  await until(() => a.stats().transport.replies === 1);
  const one = { key: viewer, position: at };
  assert.equal((await control.pickMany(epoch, [one, one])).code, "stale");
  assert.equal((await control.pickMany(epoch, [one, { key: source, position: at }])).code, "stale");
  assert.equal((await control.pick(epoch, viewer, at)).rows[0].id, source.id);
  pairs[0].close();
  await until(() => a.stats().transport.replies === 2);
  assert.equal(a.stats().transport.baselines, 2);
  assert.equal(a.stats().transport.reconnects, 1);
  pairs[1].close();
  await wake(2);
  assert.equal((await control.pick(epoch, viewer, at)).rows[0].sequence, 1);
  const moved = { ...source, owner: 2, generation: 3 };
  members[0] = moved;
  directory.revision++;
  assert.equal((await control.pick(epoch, viewer, at)).code, "resync");
  directory.input(2, [{ ...moved, ...at, sequence: 1 }]);
  const { streams } = await control.renew({ owner: 1 });
  assert.ok(streams.ok);
  assert.equal(stores.get(1).plan, undefined);
  assert.equal((await control.pick(epoch, source, at)).code, "stale");
  assert.equal((await control.pick(streams.epoch, viewer, at)).rows[0].generation, 3);
  assert.equal(a.publish(epoch, batch([])).code, "resync");
});

test("regression: a link that no longer wants its upgrade closes it, so the other node lets it go", async t => {
  const { control, members, b, pairs, stores } = await network(t);
  const { epoch } = await control.sync();
  const { plan } = stores.get(1), [{ grant, sources }] = plan.outgoing;
  const upgrade = () => b.fetch(new Request("https://motion.internal/stream", { headers: {
    Upgrade: "websocket", "x-owner": "1", "x-epoch": String(epoch), "x-grant": grant } }));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const late of [
    // Stopped while the answer is under way, or once it is here and nobody has taken it over yet.
    (link, answer) => { link.stop(); answer.resolve(upgrade()); },
    (link, answer) => { answer.promise.then(() => link.stop()); answer.resolve(upgrade()); },
    // Given up after two seconds by a link that is still in use.
    async (link, answer) => {
      t.mock.timers.tick(2000);
      await new Promise(setImmediate);
      assert.equal(link.stats().failures, 1);
      answer.resolve(upgrade());
    }
  ]) {
    const answer = Promise.withResolvers(), link = channel(plan, sources, () => answer.promise);
    link.offer(1, batch([{ ...members[0], ...at, sequence: 1 }]));
    t.mock.timers.tick(50);
    await late(link, answer);
    await new Promise(setImmediate);
    assert.deepEqual([pairs.at(-1).accepted, pairs.at(-1).readyState, b.drained().incoming], [1, 3, 0]);
    link.stop();
  }
  assert.equal(pairs.length, 3);
});

test("rule: every size through 64 owners has one authorized path per pair in at most two hops", () => {
  for (let n = 1; n <= 64; n++) {
    const owners = Array.from({ length: n }, (_, i) => 64 - i);
    const routes = routesFor(owners, null);
    for (const [id, r] of routes) {
      assert.ok(r.outgoing.length <= 8 && r.incoming.length <= 8);
      const seen = new Set([id]);
      for (const edge of r.incoming) for (const source of edge.sources) {
        assert.ok(!seen.has(source));
        seen.add(source);
        const via = routes.get(edge.owner);
        assert.ok(via.outgoing.some(p => p.owner === id && p.grant === edge.grant && p.sources.includes(source)));
        if (source !== via.owner) assert.ok(via.incoming.some(p => p.owner === source && p.sources.includes(source)));
      }
      assert.deepEqual(seen, new Set(owners));
    }
  }
  const narrow = routesFor([1, 2, 3], [[1, 2], [2, 3]]);
  assert.deepEqual(narrow.get(3).incoming[0].sources, [2]);
});

test("rule: reject malformed envelopes, duplicate origins and stale grants before routing", () => {
  const packet = id => {
    const view = new DataView(new ArrayBuffer(16));
    view.setUint8(0, 1);
    view.setUint8(1, id);
    view.setFloat64(4, 7, true);
    return view.buffer;
  };
  const a = packet(32), b = packet(1), both = pack([a, b]);
  assert.equal(pack([a]), a);
  assert.deepEqual(unpack(both, [1, 32], 7).map(p => p.origin), [32, 1]);
  assert.equal(unpack(both, [2, 32], 7), null);
  assert.equal(unpack(both, [1, 32], 8), null);
  assert.equal(unpack(pack([a, a]), [1, 32], 7), null);
  const high = packet(64);
  assert.deepEqual(unpack(pack([a, high]), [32, 64], 7).map(p => p.origin), [32, 64]);
  assert.equal(unpack(pack([high, high]), [32, 64], 7), null);
  assert.equal(unpack(both.slice(0, -1), [1, 32], 7), null);
  assert.throws(() => pack(Array(9).fill(a)), RangeError);
});

for (const size of [32, 64]) test("contract: multiplex " + size + " origins, reconnect shared edges and deliver a final pose through the relay", async t => {
  const { a, b, wake, members, control, pairs } = await network(t);
  const nodes = [a, b];
  for (let i = 3; i <= size; i++) {
    members.push(actor(i));
    nodes.push(await wake(i));
  }
  const { epoch } = await control.sync();
  for (const key of members) await control.input(key.owner, epoch, [{ ...key, ...at, sequence: 1 }]);
  await until(() => nodes.every(node => node.stats().receivedBatches === size - 1));
  const total = key => nodes.reduce((sum, node) => sum + node.stats().transport[key], 0);
  const physical = nodes.reduce((sum, node) => sum + node.stats().receivedMessages, 0);
  assert.equal(total("batches"), size * (size - 1));
  assert.equal(total("messages"), physical);
  assert.ok(physical < total("batches"));
  await until(() => total("replies") === physical);
  assert.ok(pairs.length <= size * Math.ceil(Math.sqrt(size)));
  for (const key of members) {
    const { rows } = await control.pick(epoch, key, at);
    assert.equal(rows.length, size - 1);
    assert.equal(new Set(rows.map(p => p.id)).size, size - 1);
    assert.ok(rows.every(p => p.id !== key.id && !p.session));
  }
  const first = pairs.length;
  for (const socket of pairs.slice()) socket.close();
  await until(() => pairs.length === first * 2 && nodes.every(node => node.stats().receivedBatches >= 2 * (size - 1)));
  await control.input(1, epoch, [{ ...members[0], ...at, sequence: 2 }]);
  await until(() => nodes.slice(1).every(node => node.stats().receivedBatches >= 2 * (size - 1) + 1));
  for (const key of members.slice(1)) {
    const { rows } = await control.pick(epoch, key, at);
    assert.equal(rows[0].sequence, 2);
  }
});

test("rule: a group is three homes' owners and the one they share, and no owner is left out", () => {
  const seen = new Map();
  for (let owner = 1; owner <= 64; owner++) {
    assert.equal(nodeOf({}, owner), owner);
    for (const off of ["", "0", "1.5", String(MAX_GROUPS + 1)]) assert.equal(nodeOf({ MOTION_GROUPS: off }, owner), owner);
    const node = nodeOf({ MOTION_GROUPS: "1" }, owner);
    assert.ok(node >= 1 && node <= 64);
    seen.set(node, (seen.get(node) || 0) + 1);
    assert.equal(nodeOf({ MOTION_GROUPS: "2" }, owner), Math.ceil(node / 2));
  }
  assert.equal(Math.max(...seen.values()), 4);
  // partition-policy.js (#1485) numbers a home's overflow owner this way.
  for (let home = 1; home <= 32; home++)
    assert.equal(nodeOf({ MOTION_GROUPS: "1" }, home), nodeOf({ MOTION_GROUPS: "1" }, 33 + Math.floor((home - 1) / 3)));
  // A home of 64 has three owners to itself: its number, 16 above and 32 above.
  for (let home = 1; home <= 16; home++) for (const owner of [home, home + 16, home + 32]) {
    assert.equal(nodeOf({ MOTION_GROUPS: "1", HOME_SEATS: "64" }, owner), home);
    assert.equal(nodeOf({ MOTION_GROUPS: "4", HOME_SEATS: "64" }, owner), Math.ceil(home / 4));
    assert.equal(nodeOf({ HOME_SEATS: "64" }, owner), owner);
  }
});

test("rule: a home of 64 can read its whole view at once and no caller can ask for more", async t => {
  const { control, members } = await network(t), { epoch } = await control.sync();
  const ask = n => Array.from({ length: n }, () => ({ key: members[0], position: at }));
  // The same player twice is refused by the node, which is past the count.
  assert.equal((await control.pickHome(epoch, ask(64))).code, "stale");
  assert.equal((await control.pickHome(epoch, ask(65))).code, "listeners");
});

test("contract: owners that share a node need one link per neighbour, and every pose still reaches every other player", async t => {
  const { a, b, wake, members, control, pairs, directory, stores } = await network(t);
  members.length = 0;
  for (const owner of [1, 2, 3, 33, 4, 5, 34, 7]) members.push({ ...actor(owner), home: owner });
  for (const id of [3, 4, 5, 7, 33, 34]) await wake(id);
  const apart = await control.shared();
  assert.equal((await control.drained(33)).active, true);
  a.env.MOTION_GROUPS = "1";
  const { epoch } = await control.shared(apart.epoch);
  assert.deepEqual(stores.get(1).plan.owners, [1, 2, 3, 33]);
  // The nodes no longer used stop serving with the graph that replaces them.
  for (const id of [4, 5, 7, 33, 34]) assert.equal((await control.drained(id)).active, false);
  assert.equal((await control.sync([[1, 2]])).code, "routes");

  const first = pairs.length, read = async (at, held = {}) => {
    const { views } = await control.pickHome(at, members.map(key => ({ key, position: at0, ack: held[key.id] })));
    return new Map(views.map(v => [v.id, v]));
  };
  const at0 = { ...at };
  for (const key of members) assert.equal((await control.input(key.owner, epoch, [{ ...key, ...at, sequence: 1 }])).accepted, 1);
  let views, held = {};
  const all = members.map(p => p.id);
  const got = new Map(all.map(id => [id, new Set()]));
  const gather = async () => {
    views = await read(epoch, held);
    for (const [id, v] of views) { held[id] = v.cursor; for (const p of v.rows) if (p.x !== 2) got.get(id).add(p.id); }
  };
  for (let n = 0; n < 50 && [...got.values()].some(s => s.size < all.length - 1); n++) { await gather(); await wait(20); }
  for (const [id, others] of got) assert.deepEqual([...others].sort(), all.filter(other => other !== id).sort());
  // A step too soon after the last waits for a read, whichever of the node's owners has it.
  for (const p of got.values()) p.clear();
  for (const x of [2, 3]) for (const key of members) assert.equal((await control.input(key.owner, epoch, [{ ...key, ...at, x, sequence: x }])).accepted, 1);
  for (let n = 0; n < 50 && [...got.values()].some(s => s.size < all.length - 1); n++) { await gather(); await wait(20); }
  for (const [id, others] of got) assert.deepEqual([...others].sort(), all.filter(other => other !== id).sort());
  // Three nodes. Two owners in one node never cross a socket.
  assert.equal(pairs.length - first, 6);

  // A restarted node rebuilds all of its owners from their baselines.
  await wake(1);
  assert.deepEqual((await control.pickHome(epoch, [{ key: members[0], position: at }])).views[0].rows.map(p => p.id).sort(),
    all.filter(id => id !== 1).sort());
  // A batch belongs to one owner that this node runs.
  const move = key => ({ ...key, ...at, x: 4, sequence: 4 });
  assert.equal(b.publish(epoch, batch([move(members[0])])).code, "resync");
  assert.equal(b.publish(epoch, batch([move(members[4]), move(members[5])])).code, "resync");
  directory.revision++;
  assert.equal((await control.pickHome(epoch, [{ key: members[0], position: at }])).code, "resync");
});

test("contract: a home's link to a shared node takes input for each owner it runs and no other", async t => {
  const { control, members, a, directory } = await network(t);
  members[1] = { ...actor(33), home: 1 };
  members[0].home = 1;
  Object.assign(a.env, { MOTION_LINKS: "1", MOTION_GROUPS: "1" });
  const { epoch, nodes } = await control.shared(), owners = [];
  // What the home needs to open one link and not two.
  assert.deepEqual([...nodes], [[1, 1], [33, 1]]);
  directory.fetch = r => { owners.push(r.headers.get("x-owner")); throw new Error("offline"); };
  const open = owner => linkTo(() => control.fetch(new Request("https://motion.internal/link",
    { headers: { Upgrade: "websocket", "x-owner": String(owner), "x-home": "1" } })));
  const link = open(1), other = open(33);
  await link.open();
  await other.open();
  assert.ok(link.ready && other.ready, "A second owner's link leaves the first in place");
  for (const key of members) assert.equal((await link.ask("input", epoch, [{ ...key, ...at, sequence: 1 }])).accepted, 1);
  assert.deepEqual(owners, ["1", "33"]);
  const written = t.mock.method(directory, "input");
  assert.equal((await link.ask("input", epoch, [{ ...actor(2), ...at, sequence: 1 }])).code, "resync");
  assert.equal(written.mock.callCount(), 0);
  const listeners = members.map(key => ({ key, position: at }));
  assert.equal((await link.ask("pick", epoch, listeners, 1)).views.length, 2);
});

test("regression: a metered home can receive a view without sending any movement batches", async t => {
  const { control, members, a } = await network(t);
  members[0].home = 1;
  Object.assign(a.env, { MOTION_LINKS: "1", MOTION_GROUPS: "1", MOTION_PASS: "1" });
  const { epoch } = await control.shared(1);
  // A stationary home still needs its view. Its meter only accepts
  // positive charges and must not reset the link on an idle pass.
  const charges = [], home = motionLinks(control, "1", (kind, n) => {
    assert.ok(n > 0, "no zero charge for " + kind);
    charges.push([kind, n]);
  }, () => {});
  t.after(() => home.close());
  home.keep([1]);
  await wait(0);
  const groups = new Map([[1, [{ key: members[0], position: at }]]]);
  const idle = await home.pass(epoch, new Map(), groups);
  assert.ok(idle?.[0].view.ok);
  assert.deepEqual(charges, [["picks", 2]]);
  const next = await home.pass(epoch, new Map([[1, [{ ...members[0], ...at, sequence: 1 }]]]), groups);
  assert.ok(next[0].view.ok && next[0].inputs[0].ok);
  assert.deepEqual(charges.slice(1), [["batches", 1], ["picks", 2]]);
});

test("contract: with MOTION_PASS one message brings a home's poses and takes back the view its own reads would get", async t => {
  const { control, members, a, directory } = await network(t);
  members[1] = { ...actor(33), home: 2 };
  members[0].home = 1;
  Object.assign(a.env, { MOTION_LINKS: "1", MOTION_GROUPS: "1" });
  const open = async () => {
    const link = linkTo(() => control.fetch(new Request("https://motion.internal/link",
      { headers: { Upgrade: "websocket", "x-owner": "1", "x-home": "1" } })));
    await link.open();
    return link;
  };
  const listeners = members.map(key => ({ key, position: at })), move = (key, sequence, x = at.x) => ({ ...key, ...at, x, sequence });
  assert.equal((await control.shared()).passes, undefined);
  await assert.rejects((await open()).ask("pass", 1, [], listeners), /connection lost/);
  a.env.MOTION_PASS = "1";
  const { epoch, passes } = await control.shared(1);
  assert.equal(passes, true);
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const link = await open(), rpc = t.mock.method(directory, "input"), read = t.mock.method(directory, "command");
  const look = outsideLook({ body: "fixture-1", w: 6, j: 7, f: 0 });
  const first = await link.ask("pass", epoch, [[{ ...move(members[0], 1), look }], [move(members[1], 1)]], listeners);
  assert.deepEqual(first.inputs, [{ ok: true, accepted: 1, inputBatches: 1 }, { ok: true, accepted: 1, inputBatches: 1 }]);
  const { views } = unpackView(first.view);
  assert.deepEqual(views.map(v => [v.id, v.cursor, v.rows.map(p => p.id)]), [[1, 1, [33]], [33, 1, [1]]]);
  // Nothing a home uses is lost on the way: the same row by RPC, for a listener whose reply never came.
  const [plain] = (await control.pickHome(epoch, [{ ...listeners[0], ack: 0 }])).views[0].rows;
  assert.deepEqual(views[0].rows[0], Object.fromEntries(Object.keys(views[0].rows[0]).map(k => [k, plain[k]])));
  assert.deepEqual(Object.keys(views[0].rows[0]), ["id", "owner", "generation", "x", "y", "z", "yaw"]);
  assert.equal(views[1].rows[0].look, look);
  assert.equal(first.view.looks.length, 2);

  // The next home within 50 ms shares the revision read. A change of membership is seen after that.
  const reads = () => read.mock.calls.filter(c => c.arguments[0].op === "revision").length, before = reads();
  clock += 40;
  assert.ok((await link.ask("pass", epoch, [], listeners)).view.ok);
  assert.equal(reads(), before);
  directory.revision++;
  clock += 20;
  assert.equal((await link.ask("pass", epoch, [], listeners)).view.code, "resync");
  assert.equal(reads(), before + 1);
  directory.revision--;
  // A read that failed is not kept for the next home.
  clock += 60;
  read.mock.mockImplementationOnce(() => ({ ok: false }));
  assert.equal((await link.ask("pass", epoch, [], listeners)).view.code, "directory");
  assert.ok((await link.ask("pass", epoch, [], listeners)).view.ok);

  // No view until every pose was taken, and none for a stranger.
  rpc.mock.mockImplementationOnce(() => ({ ok: false }));
  assert.deepEqual(await link.ask("pass", epoch, [[move(members[0], 2)]], listeners), { inputs: [{ ok: false, code: "input" }], view: null });
  assert.equal((await link.ask("pass", epoch, [[move(actor(2), 1)]], listeners)).inputs[0].code, "resync");
  assert.equal((await link.ask("pass", epoch, [], [{ key: actor(2), position: at }])).view.code, "stale");
});

test("regression: a refused installation leaves the node on the epoch it is serving", async t => {
  const { a, control } = await network(t);
  const first = await control.sync();
  assert.ok(first.ok);
  assert.deepEqual([a.stats().ok, a.stats().epoch], [true, first.epoch]);
  // A later epoch whose plan has already lapsed, or carries no usable expiry, is refused.
  for (const expiresAt of [Date.now() - 1, undefined]) {
    assert.equal(await a.install({ epoch: first.epoch + 1, owner: 1, expiresAt }), false);
    assert.deepEqual([a.stats().ok, a.stats().epoch], [true, first.epoch]);
  }
  // Kept behaviour: a retirement the node accepts still stops it.
  assert.equal(await a.install({ epoch: first.epoch + 1, owner: 1, retired: true }), true);
  assert.equal(a.stats().ok, false);
});
