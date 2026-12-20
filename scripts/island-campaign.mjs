// Combined-checkout private campaign rehearsal. No credentials or external endpoints.
// Real socket homes, directory, movement owners, topology and motion codec.
import "../worker/test/cloudflare-host.mjs";
import { phaseCase, phaseLimits } from "./phase-cases.mjs";
import { register } from "node:module";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
globalThis.fetch = () => { throw new Error("Offline only"); };
globalThis.WebSocketRequestResponsePair = (await import("cloudflare:workers")).WebSocketRequestResponsePair;
register("data:text/javascript," + encodeURIComponent(`import { readFile } from "node:fs/promises";
  export async function load(url, ctx, next) {
    if (!url.endsWith(".json")) return next(url, ctx);
    return { format: "module", shortCircuit: true, source: "export default " + await readFile(new URL(url), "utf8") };
  }`));
const { DatabaseSync } = await import("node:sqlite");
const { CrowdRoom, CrowdInspector, limitedMotion } = await import("../worker/src/crowd-room.js");
const { CrowdCleanup } = await import("../worker/src/crowd-cleanup.js");
const { GeneratorMachine, MachineInventory } = await import("../worker/crowd/host.js");
const { CrowdController, CrowdGuard } = await import("../worker/src/crowd-controller.js");
const { CROWD_ORIGIN } = await import("../worker/src/crowd-fixtures.js");
const { MovementControl, MovementDirectory, MovementOwner } = await import("../worker/crowd/placement.js");
const { MotionControl, MotionTopology, MotionNode } = await import("../worker/motion/transport.js");

const stores = new Map();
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
    async get(key) {
      if (!Array.isArray(key)) return structuredClone(data.get(key));
      return new Map(key.filter(k => data.has(k)).map(k => [k, structuredClone(data.get(k))]));
    },
    async list({ prefix = "", limit, startAfter = "" }) {
      return this.get([...data.keys()].filter(k => k.startsWith(prefix) && k > startAfter).sort().slice(0, limit));
    },
    async put(key, value) {
      if (typeof key === "string") data.set(key, structuredClone(value));
      else for (const [k, v] of Object.entries(key)) data.set(k, structuredClone(v));
    },
    async delete(key) { data.delete(key); }
  };
  const sockets = new Set();
  const ctx = { id: { name }, storage, ready: Promise.resolve(),
    blockConcurrencyWhile(fn) { return this.ready = this.ready.then(fn); },
    setWebSocketAutoResponse() {}, getWebSocketAutoResponseTimestamp: () => null, waitUntil() {},
    getWebSockets: () => [...sockets].filter(s => s.readyState === 1),
    acceptWebSocket(ws) { sockets.add(ws); ws.room = rooms.getByName(name); } };
  stores.set(name, ctx);
  return ctx;
}


class Socket extends EventTarget {
  bufferedAmount = 0;
  readyState = 1;
  queued = [];
  accept() {
    this.accepted = true;
    for (const data of this.queued.splice(0)) this.dispatchEvent(new MessageEvent("message", { data }));
  }
  serializeAttachment(value) { this.value = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.value); }
  send(data) {
    const target = this.peer;
    if (target.room) target.room.webSocketMessage(target, data);
    else if (!target.accepted) target.queued.push(data);
    else queueMicrotask(() => target.dispatchEvent(new MessageEvent("message", { data })));
  }
  close() {
    if (this.readyState !== 1) return;
    this.readyState = this.peer.readyState = 3;
    this.dispatchEvent(new Event("close"));
    this.peer.dispatchEvent(new Event("close"));
    if (this.peer.room) this.peer.room.webSocketClose(this.peer, 1000, "", true);
  }
}
globalThis.WebSocketPair = class {
  constructor() {
    const a = new Socket(), b = new Socket();
    a.peer = b;
    b.peer = a;
    return [a, b];
  }
};
globalThis.Response = class extends Response {
  constructor(body, init) {
    if (init?.status !== 101) { super(body, init); return; }
    super(null);
    Object.defineProperty(this, "status", { value: 101 });
    this.webSocket = init.webSocket;
  }
};
function namespace(Type, env) {
  const instances = new Map();
  return { getByName(name) {
    if (!instances.has(name)) instances.set(name, new Type(context(name), env));
    return instances.get(name);
  }, instances };
}

// rule: a lost dispatch and a wake cannot spend the same private block twice.
{
  const { storage } = context("private-dispatch");
  const service = { input() { throw new Error("Lost reply"); }, pickHome() { return true; } };
  const limited = () => limitedMotion(storage, service, { homes: 2, batches: 128, picks: 128 }, 1);
  const cross = phaseLimits(phaseCase("100-cross"));
  limitedMotion(storage, service, cross, 1);
  for (const key of ["batches", "picks"])
    assert.throws(() => limitedMotion(storage, service, { ...cross, [key]: cross[key] + 128 }, 1), /limits/);
  const calls = limited();
  assert.throws(() => calls.input(), /Lost reply/);
  assert.throws(() => limited().input(), /allowance/);
  for (let i = 0; i < 64; i++) assert.equal(calls.pickHome(1, [{ key: { owner: 1 } }]), true);
  assert.throws(() => calls.pickHome(1, [{ key: { owner: 1 } }]), /allowance/);
}
const job = process.argv[2] === "--case" ? phaseCase(process.argv[3]) : null;
const run = "a".repeat(32), opens = Date.now(), players = job?.players ?? 33;
const crossing = job?.layout === "cross";
const gameplay = process.argv[2] === "--gameplay";
if (process.argv.length > (job ? 4 : gameplay ? 3 : 2)) throw new Error("Expected --gameplay or --case ID");
const plan = { run, opens, startBefore: opens + 30000, deadline: opens + 120000, players, machines: 1, seed: 1482,
  publishers: 0, maxLagMs: 1500, forecastMicros: 1000, limit: crossing ? { frames: 24000, bytes: 3200000, micros: 30000 } : { frames: 5000, bytes: 500000, micros: 10000 } };
const common = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: CROWD_ORIGIN };
const scope = { ...common, CROWD_RUN: run, CROWD_GENERATORS: "1" };
const control = { ...scope, CROWD_GRANT: JSON.stringify({ plan, fixtures: true, operatorSha256: "0".repeat(64) }),
  CROWD_CLEANUP: { release: id => cleanup.release(id) } };
control.CROWD_CONTROLLER = namespace(CrowdController, control);
control.CROWD_GUARD = namespace(CrowdGuard, control);
const controller = control.CROWD_CONTROLLER.getByName("campaign");
const started = await controller.command(run, "start");
assert.ok(await controller.observe({ run, startMs: started.started, at: Date.now(), spentMicros: 0, tailMicros: 1 }));

const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1",
  MOVEMENT_AUTHORITY: "1", MOTION_STREAMS: "1", MOVEMENT_OWNER_LIMIT: "48", INTERACTION_PILOT: "1", DUEL_PILOT: "1" };
if (job) env.CROWD_LAYOUT = job.layout;
env.MOVEMENT = namespace(MovementDirectory, env);
env.MOVEMENT_OWNERS = namespace(MovementOwner, env);
env.MOTION = namespace(MotionNode, env);
env.MOTION_TOPOLOGY = namespace(MotionTopology, env);
const movement = env.MOVEMENT_CONTROL = new MovementControl({}, env);
const base = { ...common, CROWD_CONTROLLER: control.CROWD_CONTROLLER, CROWD_RUN: run, MOVEMENT_CONTROL: movement };
const settings = { ...base, CROWD_ROOM_MODE: "partitioned", MOTION_CONTROL: new MotionControl({}, env), MOVEMENT_OWNER_LIMIT: "48" };
if (job) settings.CROWD_MOTION_LIMITS = JSON.stringify(phaseLimits(job));
if (job?.inspect) settings.CROWD_INSPECTOR = namespace(CrowdInspector, settings);
// The runtime holds the first incoming upgrade until constructor restoration finishes.
// Ticket redemption now runs before the join's own blockConcurrencyWhile.
class LocalRoom extends CrowdRoom {
  async fetch(request) {
    await this.ctx.ready;
    return super.fetch(request);
  }
}
const rooms = settings.CROWD_ROOMS = namespace(LocalRoom, settings);
// A real cross-Worker RPC wraps even a synchronous notification in a promise.
env.ISLAND_ROOMS = { getByName: name => ({ motionReady: async epoch => rooms.getByName(name).motionReady(epoch) }) };
for (const change of [{ ENVIRONMENT: "production" }, { ROOM: {} }, { DB: {} }, { CROWD_RUN: "" }])
  assert.throws(() => new CrowdRoom(context("island:1"), { ...settings, ...change }));
const machineEnv = { ...base, CROWD_GENERATORS: "1", CROWD_ROOMS: rooms };
machineEnv.GENERATORS = namespace(GeneratorMachine, machineEnv);
const generator = machineEnv.GENERATORS.getByName("generator:0");
const inventory = new MachineInventory({}, machineEnv);
const cleanup = new CrowdCleanup({}, { ...common, CROWD_RUN: run, CROWD_MACHINES: inventory, MOVEMENT_OWNER_LIMIT: "48",
  CROWD_ROOMS: rooms, CROWD_GUARD: control.CROWD_GUARD, MOTION_CONTROL: settings.MOTION_CONTROL,
  MOVEMENT_CONTROL: movement });
const guard = control.CROWD_GUARD.getByName("guard");
assert.equal(await cleanup.release(run), null);
assert.equal(await generator.start({ plan: { ...plan, publishers: 1 }, machine: 0 }), false);
if (gameplay || job) assert.ok(await controller.command(run, crossing ? "cross" : "hold"));
assert.ok(await generator.start({ plan, gameplay, machine: 0, want: crossing ? { frames: 11000, bytes: 1500000, micros: 12000 } : { frames: 3000, bytes: 300000, micros: 5000 },
  micros: 1, arrivalMs: 0, latencyTicks: 0, lossPerThousand: 0, x: 0, z: 0, radius: job?.radius ?? 5 }));
let summary;
try {
  let batch;
  for (let i = 0; i < (crossing ? 68 : gameplay ? 22 : 8); i++) {
    batch = await generator.pulse(run);
    assert.ok(!batch?.failure, "Generator stopped at tick " + (i + 1) + " with " + batch?.failure);
    assert.equal(batch?.online, players, "All seats admitted");
    if (crossing && i === 27) {
      const visiting = await Promise.all([...rooms.instances.values()].filter(r => r.socketHome).map(r => r.fixtureView(run)));
      const all = visiting.flatMap(view => view.rows);
      assert.equal(all.filter(row => !row.outside).length, 5);
      assert.equal(all.filter(row => row.lab && row.visits === 1).length, 5, "All five travellers reached the lab");
    }
    await wait(105);
  }
  if (gameplay) assert.ok(batch.attempts > 0);
  const homes = [...rooms.instances.values()].filter(r => r.socketHome);
  const views = await Promise.all(homes.map(r => r.fixtureView(run)));
  assert.ok(views.every(view => view.inspected === !!job?.inspect));
  const rows = views.flatMap(view => view.rows);
  if (!job) assert.ok(views.length > 1);
  else assert.ok(views.length >= Math.ceil(players / 32));
  if (job?.layout === "two-homes") assert.equal(views.length, 2);
  assert.equal(rows.length, players);
  assert.ok(rows.every(row => row.poses > 1 && row.body && row.movementOwner));
  if (crossing) {
    assert.ok(rows.every(row => row.outside), "All travellers returned");
    assert.equal(rows.filter(row => row.visits === 1).length, 5);
  }
  const owners = new Set(rows.map(r => r.movementOwner));
  if (!job) assert.ok(owners.size > 1);
  else assert.ok(owners.size >= Math.ceil(players / 32));
  if (job?.layout === "two-owners") assert.equal(owners.size, 2);
  if (job?.inspect) assert.ok(settings.CROWD_INSPECTOR.getByName("global").rows.size >= views.length);
  // regression: the first post-wake read saw populated homes with
  // zero owners while their asynchronous directory claims were in flight.
  if (!job && !gameplay) {
    for (const room of homes) {
      await room.motion.settled();
      room.savePoses();
      const name = "island:" + room.home;
      rooms.instances.delete(name);
      const restored = rooms.getByName(name);
      for (const ws of context(name).getWebSockets()) ws.room = restored;
    }
    for (const room of homes) {
      const name = "island:" + room.home;
      await context(name).ready;
      const fresh = await rooms.getByName(name).fixtureView(run);
      assert.equal(fresh.rows.length, room.players.size);
      assert.ok(fresh.rows.every(p => p.movementOwner && p.poses));
      assert.equal(fresh.motion.failures, 0);
    }
  }
  const counts = await movement.command({ op: "socketCounts" });
  assert.equal(counts.total, players);
  const motion = homes.map(room => room.motion.stats());
  assert.ok(motion.every(m => m.inputBatches > 0 && m.routed > 0));
  summary = { source: "offline", ...(job && { rehearsal: job.id }), players, homes: views.length, owners: owners.size, attempts: batch.attempts,
    poses: rows.reduce((n, p) => n + p.poses, 0), batches: motion.reduce((n, m) => n + m.inputBatches, 0) };
} finally {
  await controller.command(run, "stop");
  await guard.alarm();
}
assert.equal((await controller.result(run)).generatorHost, "durable-object");
assert.equal((await inventory.status(run)).machines, 0);
assert.equal((await guard.alerts(run)).confirmedMs, null, "unexpired lease cannot clear");
await wait(450);
// Advance beyond the longest socket reservation. Cloudflare would wake the
// directory and motion nodes on their own alarms.
const later = Date.now() + 65000;
Date.now = () => later;
for (const node of env.MOTION.instances.values()) await node.alarm();
await guard.alarm();
assert.equal((await guard.alerts(run)).confirmedMs, later);
assert.equal((await movement.command({ op: "socketCounts" })).total, 0);
console.log(JSON.stringify({ ...summary, drained: true }));
