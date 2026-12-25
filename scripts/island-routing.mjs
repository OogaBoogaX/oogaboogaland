// Offline integration for #1482, #1485 and #1486. Load trusted local checkouts only.
// SQLite owns the leases. EventTarget pairs exercise the Worker upgrade and message handlers.
import "../worker/test/cloudflare-host.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { control, exchange, meter, settlement, start, validPlan } from "../worker/src/crowd-budget.js";

const { DatabaseSync } = await import("node:sqlite");
const { values } = parseArgs({ options: { combined: { type: "boolean" }, owners: { type: "string" },
  motion: { type: "string" }, players: { type: "string", default: "280" } } });
const players = Number(values.players);
if (![280, 500, 1000].includes(players) || (values.combined ? values.owners || values.motion : !values.owners))
  throw new Error("Choose --combined or --owners PATH [--motion PATH], with --players 280|500|1000");
const load = (root, file) => import(pathToFileURL(resolve(root, "worker", file)));
const { MovementControl, MovementDirectory, MovementOwner } = await load(values.owners || ".", "src/movement-directory.js");
const motion = values.combined || values.motion ? await load(values.motion || ".", "motion/transport.js") : null;

const stores = new Map(), nodes = new Map(), sockets = new Set();
const incoming = new Uint8Array(65), outgoing = new Uint8Array(65);
const delivered = { messages: 0, replies: 0 };
let peakLinks = 0, maxIncoming = 0, maxOutgoing = 0, loseFreeze = false;
function context(name) {
  if (stores.has(name)) return stores.get(name);
  const db = new DatabaseSync(":memory:"), data = new Map();
  const storage = {
    db, sql: { exec(query, ...args) {
      const rows = db.prepare(query).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { const result = fn(); db.exec("commit"); return result; }
      catch (error) { db.exec("rollback"); throw error; }
    },
    async getAlarm() { return this.alarm ?? null; },
    async setAlarm(at) { this.alarm = at; },
    async get(key) { return structuredClone(data.get(key)); },
    async put(key, value) {
      if (typeof key === "string") data.set(key, structuredClone(value));
      else for (const [k, v] of Object.entries(key)) data.set(k, structuredClone(v));
    },
    async delete(key) { data.delete(key); }
  };
  const ctx = { id: { name }, storage, blockConcurrencyWhile(fn) { return this.ready = fn(); } };
  stores.set(name, ctx);
  return ctx;
}

const env = {
  ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", MOTION_STREAMS: "1", MOVEMENT_OWNER_LIMIT: "48",
  MOVEMENT: { getByName: name => new MovementDirectory(context(name), env) },
  MOVEMENT_OWNERS: { getByName(name) {
    const object = new MovementOwner(context(name), env);
    if (loseFreeze) object.freeze = () => { loseFreeze = false; throw new Error("Injected disconnect"); };
    return object;
  } },
  MOTION: { getByName: name => nodes.get(name) }
};
const service = env.MOVEMENT_CONTROL = new MovementControl({}, env);
const command = q => service.command(q);
const position = { x: 0, y: 0, z: 0, yaw: 0 };
const original = globalThis.Response, pair = globalThis.WebSocketPair;
class Socket extends EventTarget {
  readyState = 1;
  bufferedAmount = 0;
  accept() {}
  send(payload) {
    const data = structuredClone(payload);
    queueMicrotask(() => { if (this.readyState === 1) this.peer.dispatchEvent(new MessageEvent("message", { data })); });
  }
  close() {
    if (this.readyState !== 1) return;
    this.readyState = this.peer.readyState = 3;
    this.dispatchEvent(new Event("close"));
    this.peer.dispatchEvent(new Event("close"));
  }
}

async function connect(owners) {
  globalThis.Response = class extends original {
    constructor(body, options) {
      if (options?.status !== 101) { super(body, options); return; }
      super(null);
      Object.defineProperty(this, "status", { value: 101 });
      this.webSocket = options.webSocket;
    }
  };
  globalThis.WebSocketPair = class {
    constructor() {
      const a = new Socket(), b = new Socket();
      a.peer = b;
      b.peer = a;
      return [a, b];
    }
  };
  for (const owner of owners) {
    const ctx = context("motion-" + owner), node = new motion.MotionNode(ctx, env);
    await ctx.ready;
    const upgrade = node.fetch.bind(node);
    node.fetch = async request => {
      const source = Number(request.headers.get("x-owner")), reply = await upgrade(request);
      if (reply.status !== 101) return reply;
      const socket = reply.webSocket;
      socket.source = source;
      // Count physical deliveries on both socket endpoints independently of
      // the logical motion decoder. Multiple origins may share one message.
      socket.peer.addEventListener("message", () => { delivered.messages++; });
      socket.addEventListener("message", () => { delivered.replies++; });
      sockets.add(socket);
      peakLinks = Math.max(peakLinks, sockets.size);
      maxIncoming = Math.max(maxIncoming, ++incoming[owner]);
      maxOutgoing = Math.max(maxOutgoing, ++outgoing[source]);
      socket.addEventListener("close", () => {
        sockets.delete(socket);
        incoming[owner]--;
        outgoing[source]--;
      }, { once: true });
      return reply;
    };
    nodes.set(ctx.id.name, node);
  }
  return new motion.MotionControl({}, env);
}

const snapshot = () => command({ op: "snapshot" });
const counts = () => command({ op: "counts" });
const until = async test => {
  for (let i = 0; i < 100; i++) { if (await test()) return; await wait(20); }
  assert.fail("Timed out waiting for local motion delivery");
};
function counters() {
  const transport = { opens: 0, messages: 0, bytes: 0, replies: 0, failures: 0, baselines: 0, reconnects: 0 };
  let receivedBatches = 0, receivedMessages = 0, batches = 0, measured = 0;
  for (const node of nodes.values()) {
    const stats = node.stats();
    assert.ok(stats.ok);
    for (const key of Object.keys(transport)) transport[key] += stats.transport[key];
    receivedBatches += stats.receivedBatches;
    if (stats.receivedMessages !== undefined || stats.transport.batches !== undefined) {
      assert.ok(Number.isSafeInteger(stats.receivedMessages) && Number.isSafeInteger(stats.transport.batches));
      measured++;
      receivedMessages += stats.receivedMessages;
      batches += stats.transport.batches;
    }
  }
  if (!measured) return { transport, receivedBatches, fallbackRpc: 0 };
  assert.equal(measured, nodes.size);
  assert.ok(transport.messages <= batches && batches <= 8 * transport.messages);
  assert.ok(receivedMessages <= receivedBatches && receivedBatches <= 8 * receivedMessages);
  transport.batches = batches;
  return { transport, receivedBatches, receivedMessages, fallbackRpc: 0 };
}

let epoch;
async function exercise() {
  const seed = 1482, opens = Date.now();
  const run = createHash("sha256").update("outside-" + players + "-" + opens).digest("hex").slice(0, 32);
  const plan = { run, seed, players, opens, startBefore: opens + 1000, deadline: opens + 30000,
    machines: 1, publishers: 0, maxLagMs: 1000, forecastMicros: 1, limit: { frames: players + 1, bytes: players * 4096, micros: 1 } };
  assert.ok(validPlan(plan));
  const state = start(plan, opens);
  const local = meter(exchange(state, { run, machine: 0, serial: 0, want: plan.limit, lagMs: 0 }, opens));
  for (let id = 1; id <= players; id++) {
    assert.ok((await command({ op: "admit", id, session: "synthetic-player-" + id,
      zone: "outside", body: "fixture-" + id, replace: 0 })).ok);
    assert.ok(local.occupancy(id));
  }
  const [a, b] = (await snapshot()).members;
  const held = await command({ ...a, op: "hold" });
  assert.ok(local.occupancy(players - 1));
  assert.equal((await snapshot()).held.length, 1);
  assert.ok((await command({ ...held, session: a.session, op: "resume" })).generation > a.generation);
  assert.ok(local.occupancy(players));
  assert.ok((await command({ ...b, op: "admit", session: "replacement-tab-" + b.id, replace: b.generation })).generation > b.generation);
  for (const old of [a, b])
    assert.deepEqual((await service.input(old.owner, [{ ...old, ...position, sequence: 1 }])).accepted, []);

  const { members } = await snapshot();
  assert.equal(members.length, players);
  const owners = [...new Set(members.map(p => p.owner))];
  assert.equal(owners.length, players === 280 ? 10 : players === 500 ? 18 : 36);
  const relay = motion && await connect(owners);
  if (relay) {
    const synced = await relay.sync();
    assert.ok(synced.ok, synced.code);
    epoch = synced.epoch;
  }
  const charge = frame => {
    assert.ok(local.take(frame.id - 1, false, { frames: 1, bytes: Buffer.byteLength(JSON.stringify(frame)), micros: 0 }));
    return frame;
  };
  const views = [];
  let restoredObservers = 0, linkRecoveryMs = 0;
  for (const owner of owners) {
    const moves = members.filter(p => p.owner === owner).map(p => {
      const angle = (p.id + seed) * 2 * Math.PI / players;
      return charge({ ...p, ...position, x: Math.cos(angle), z: Math.sin(angle), sequence: 1 });
    });
    if (relay) assert.equal((await relay.input(owner, epoch, moves)).accepted, moves.length);
    else assert.equal((await service.input(owner, moves)).accepted.length, moves.length);
    views.push({ key: moves[0], seen: new Set() });
  }
  if (relay) {
    await until(async () => {
      for (const { key, seen } of views) {
        if (seen.size === players - 1) continue;
        const result = await relay.pick(epoch, key, position);
        assert.ok(result.ok);
        for (const p of result.rows) {
          assert.ok(p.id !== key.id && p.id >= 1 && p.id <= players && p.sequence === 1 && !p.session);
          seen.add(p.id);
        }
      }
      return views.every(v => v.seen.size === players - 1);
    });
    assert.ok(maxIncoming <= 8 && maxOutgoing <= 8 && sockets.size > 0);
    const before = counters().transport;
    const broken = sockets.values().next().value, disconnected = Date.now();
    broken.close();
    await until(() => {
      const t = counters().transport;
      return t.reconnects > before.reconnects && t.baselines > before.baselines && t.replies > before.replies;
    });
    const source = views.find(v => v.key.owner === broken.source).key;
    const update = charge({ ...source, x: 2, sequence: 2 });
    assert.equal((await relay.input(source.owner, epoch, [update])).accepted, 1);
    await until(async () => {
      for (const view of views) {
        if (view.key === source || view.restored) continue;
        const picked = await relay.pick(epoch, view.key, position);
        assert.ok(picked.ok);
        if (picked.rows.some(p => p.id === source.id && p.sequence === 2)) {
          view.restored = true;
          restoredObservers++;
        }
      }
      return restoredObservers === views.length - 1;
    });
    linkRecoveryMs = Date.now() - disconnected;
  }
  const victim = members[2], repairStart = Date.now();
  loseFreeze = true;
  assert.equal((await command({ ...victim, op: "release" })).code, "recover");
  assert.ok(local.occupancy(players - 1));
  assert.equal((await counts()).balancing.repairs, 1);
  if (relay) assert.equal((await relay.pick(epoch, members[0], position)).code, "resync");
  await wait(1010);
  await env.MOVEMENT.getByName("outside-v1").alarm();
  const repairMs = Date.now() - repairStart;
  assert.equal((await command({ ...victim, op: "read" })).code, "stale");
  const { balancing } = await counts();
  assert.equal(balancing.repairs, 0);
  const network = relay && counters();
  if (network) {
    assert.equal(network.receivedMessages ?? network.receivedBatches, delivered.messages);
    assert.equal(network.transport.replies, delivered.replies);
  }
  assert.ok(maxIncoming <= 8 && maxOutgoing <= 8);
  let remaining = players - 1;
  for (const p of members) if (p.id !== victim.id) {
    assert.ok((await command({ ...p, op: "release" })).ok);
    assert.ok(local.occupancy(--remaining));
  }
  if (relay) {
    assert.ok((await relay.sync(null, owners)).ok);
    if (relay.drained) for (const owner of owners) {
      const state = await relay.drained(owner);
      assert.deepEqual(state, { ok: true, active: false, incoming: 0, outgoing: 0 });
    }
  }
  const seatsLeft = (await counts()).owners.reduce((n, p) => n + p.seats, 0);
  assert.equal(seatsLeft, 0);
  assert.equal(sockets.size, 0);
  const now = Date.now();
  control(state, "drain", now);
  exchange(state, { ...local.retire(), lagMs: 0 }, now);
  const result = settlement(state, "offline");
  assert.equal(result?.reason, "drained");
  const lifecycle = { outside: players, owners: owners.length, observers: relay ? views.length : 0,
    minOthers: Math.min(...views.map(v => v.seen.size)), peakLinks, maxIncoming, maxOutgoing,
    restoredObservers, linkRecoveryMs, linksLeft: sockets.size, seatsLeft, resumes: 1, replacements: 1, staleRejected: 2, repaired: 1, repairMs };
  if (!network) return { ...result, lifecycle };
  return { ...result, network: { ...network, runId: run, startMs: opens, endMs: now, lifecycle,
    balancing: { moves: balancing.moves, repairs: balancing.repairs, overflows: balancing.overflows } } };
}

try {
  const report = await exercise();
  console.log(JSON.stringify(report, null, 2));
} finally {
  for (const node of nodes.values()) await node.abort(epoch);
  for (const socket of sockets) socket.close();
  for (const ctx of stores.values()) ctx.storage.db.close();
  globalThis.Response = original;
  if (pair) globalThis.WebSocketPair = pair;
  else delete globalThis.WebSocketPair;
}
