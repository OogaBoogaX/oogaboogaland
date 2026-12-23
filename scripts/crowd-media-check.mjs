// Combined private profile rehearsal. Real controller, supervisor, slot
// channels, broker and SQLite registry. No browser, network, SFU or secrets.
import "../worker/test/cloudflare-host.mjs";
import assert from "node:assert/strict";
const { DatabaseSync } = await import("node:sqlite");
const { CrowdController, CrowdGuard } = await import("../worker/src/crowd-controller.js");
const { BrowserSupervisor } = await import("../worker/crowd/supervisor.js");
const { CrowdMediaRegistry } = await import("../worker/crowd/registry.js");
const { browserAgent, WirePair } = await import("../worker/crowd/browser-wire.js");
const { CROWD_ORIGIN } = await import("../worker/src/crowd-fixtures.js");

const db = new DatabaseSync(":memory:");
function context(name) {
  const data = new Map();
  return { id: { name }, waitUntil() {}, blockConcurrencyWhile(fn) {
    return this.ready = (this.ready || Promise.resolve()).then(fn);
  }, storage: {
    sql: { exec(q, ...p) {
      const rows = db.prepare(q).all(...p);
      return { one() { assert.equal(rows.length, 1); return rows[0]; }, toArray: () => rows };
    } },
    transactionSync(fn) {
      db.exec("begin");
      try { fn(); db.exec("commit"); }
      catch (e) { db.exec("rollback"); throw e; }
    },
    async sync() {}, async setAlarm(at) { this.alarm = at; },
    async get(k) { return structuredClone(data.get(k)); },
    async put(k, v) { data.set(k, structuredClone(v)); },
    async delete(k) { data.delete(k); }
  } };
}
class Socket extends EventTarget {
  accept() {}
  send(data) { queueMicrotask(() => this.peer.dispatchEvent(new MessageEvent("message", { data }))); }
  close(code = 1005, reason = "") {
    if (this.closed) return;
    this.closed = this.peer.closed = true;
    this.peer.dispatchEvent(Object.assign(new Event("close"), { code, reason }));
  }
  // The network ends it. Both ends hear so, and neither said goodbye.
  cut() {
    this.closed = this.peer.closed = true;
    for (const end of [this, this.peer]) end.dispatchEvent(Object.assign(new Event("close"), { code: 1006, reason: "" }));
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
const Reply = globalThis.Response;
globalThis.Response = class extends Reply {
  constructor(body, opts) {
    if (opts?.status !== 101) { super(body, opts); return; }
    super(null);
    Object.defineProperty(this, "status", { value: 101 });
    this.webSocket = opts.webSocket;
  }
};
let now = 100000, opens = 0, stopped = 0, taken = 0;
Date.now = () => now;
const sessions = new Map();
globalThis.fetch = async (url, init) => {
  if (url.endsWith("/sessions/new")) {
    const sessionId = "fake-" + ++opens;
    sessions.set(sessionId, []);
    return Reply.json({ sessionId });
  }
  const id = url.split("/sessions/")[1].split("/")[0];
  if (!sessions.has(id)) return Reply.json({}, { status: 410 });
  if (url.endsWith("/tracks/new")) {
    const { tracks, sessionDescription } = JSON.parse(init.body);
    const rows = tracks.map((r, n) => ({ ...r, mid: String(n) }));
    sessions.set(id, rows);
    return Reply.json({ tracks: rows, sessionDescription: { sdp: "v=0", type: sessionDescription ? "answer" : "offer" } });
  }
  return Reply.json({ tracks: sessions.get(id) });
};

const run = "a".repeat(32), common = { SITE_ORIGIN: CROWD_ORIGIN, ENVIRONMENT: "crowd-staging" };
// Without a lost page or a failed step, each of these ends a run too.
const cause = process.argv.find(arg => arg.startsWith("--end="))?.slice(6);
// The small profile, whose listeners join two to a step.
const pairs = process.argv.includes("--pairs") || !!cause;
const plan = { run, ...(pairs ? { players: 4, publishers: 2, machines: 2 } : { players: 200, publishers: 1, machines: 10 }),
  opens: now, startBefore: now + 5000,
  deadline: now + 120000, seed: 1482, maxLagMs: 200, forecastMicros: 500,
  limit: { micros: 100000, bytes: 1000000, frames: 100000 } };
const media = { scenario: pairs ? "phase-b" : "announcement", continuous: true, unit: { frames: 2, bytes: 100, micros: 5 } };
const env = { ...common, CROWD_GRANT: JSON.stringify({ plan, media, fixtures: true, operatorSha256: "0".repeat(64) }),
  CROWD_CLEANUP: { release: async () => null } };
const controller = new CrowdController(context("campaign"), env), guard = new CrowdGuard(context("guard"), env);
env.CROWD_CONTROLLER = { getByName: () => controller };
env.CROWD_GUARD = { getByName: () => guard };
const registry = new CrowdMediaRegistry(context(run), { ...common, CROWD_RUN: run,
  CROWD_SFU_APP: "b".repeat(32), CROWD_SFU_SECRET: "fake", CROWD_MACHINES: { fence: name => host.fence(name) } });
const ctx = context(run), players = [];
const room = {
  async fetch(req) {
    const get = k => req.headers.get("x-" + k);
    assert.ok(await controller.redeemFixtures({ run, serial: +get("serial"), machine: +get("machine"),
      items: [{ slot: +get("slot"), ticket: get("ticket") }] }));
    players.push(new SocketPairEnd());
    return { status: 101, webSocket: players.at(-1) };
  },
  async renew(q, measure) {
    if (!await controller.redeemFixtures(q)) return false;
    return measure ? { ok: true, redeemMs: 0, saveMs: 0, alarmMs: 0, redeemCopies: 0,
      entered: now, left: now, since: plan.opens, alarms: 0, confirm: 0, confirming: 0 } : true;
  }
};
class SocketPairEnd extends EventTarget { accept() {} close() {} }
const supervised = { ...common, CROWD_RUN: run, CROWD_CONTROLLER: env.CROWD_CONTROLLER,
  CROWD_REGISTRY: { getByName: () => registry }, CROWD_ROOMS: { getByName: () => room } };
const host = new BrowserSupervisor(ctx, supervised);
await ctx.ready;
assert.equal((await controller.command(run, "start")).heartbeatUntil, now + 30000);
const observe = () => controller.observe({ run, at: now, startMs: plan.opens, spentMicros: 0, tailMicros: 5 });
assert.ok(await observe());

// A renewal one browser refuses, or during which its page leaves.
const leave = process.argv.includes("--close-page"), refuse = leave || process.argv.includes("--reject-renewal");
// Each page's own end of its two connections.
const wires = [];
let page;
// The last page's first packet is late.
const packet = Promise.withResolvers();
async function peer(lease, budget, slot, options) {
  const { broker, publish, listen } = options;
  let key = { ...lease, slot };
  assert.ok(await broker.begin({ ...key, ...options }));
  if (publish) {
    assert.ok(await broker.publish({ ...key, mid: "0", type: "offer", sdp: "v=0" }));
    assert.ok(await broker.ready(key));
  }
  return {
    async subscribe() {
      if (!listen.length) return true;
      assert.ok(await broker.pull({ ...key, batch: 0 }));
      return broker.accept({ ...key, batch: 0, type: "answer", sdp: "v=0" });
    },
    prepare: () => true, prime: () => slot < 3 || packet.promise,
    async renew(next) {
      if (leave && !slot) { page.close(); return new Promise(() => {}); }
      const fresh = { ...next, slot };
      assert.ok(await broker.renew(key, fresh));
      key = fresh;
      return !refuse || slot !== 0;
    },
    sample(list) {
      if (!slot) taken++;
      return { expected: list.length, matching: list.length, received: listen.length, mutedOrAbsent: 0,
        missing: 0, wrong: 0, unexpected: 0, concealed: 0, lost: 0, buffered: 1000 };
    },
    rtpBytes: () => slot ? 100 : 0, speak: () => true, close() { stopped++; }
  };
}

const connection = headers => host.fetch(new Request(CROWD_ORIGIN + "/browser", { headers: { "x-run": run, ...headers } }));
const start = { media, speech: true, micros: 1, want: { bytes: 6000, frames: 500, micros: 1000 } };
async function attach(missing = false) {
  for (let slot = 0; slot < plan.players; slot++) {
    const both = new WirePair();
    wires.push([]);
    for (const lane of missing && !slot ? [0] : [0, 1]) {
      const response = await connection({ "x-slot": String(slot), "x-lane": String(lane) });
      assert.equal(response.status, 101);
      wires[slot].push(response.webSocket);
      both.add(response.webSocket);
    }
    page ??= both;
    browserAgent(both, peer);
  }
  // Each opens once, and nothing else opens.
  for (const headers of [{ "x-slot": "1", "x-lane": "1" }, { "x-slot": "0" }, { "x-slot": "0", "x-lane": "2" }])
    assert.equal((await connection(headers)).status, 404);
}
async function open(missing = false) {
  await attach(missing);
  const begun = await host.step(run, "begin", start, 1);
  assert.deepEqual([begun?.result, begun?.cut], [true, missing ? 1 : 0]);
  return begun.until;
}

async function rehearsePairs() {
  await open();
  let ordinal = 1;
  const step = async (action, config) => (await host.step(run, action, config, ++ordinal))?.result;
  const renew = async () => {
    now += 2000;
    assert.ok(await observe());
    assert.equal(await step("renew", { lagMs: 0 }), true);
  };
  const counts = () => ({ ...registry.counts(run) });
  assert.deepEqual(counts(), { sessions: 2, tracks: 2, unknown: 0 });
  for (const row of [{ joined: 2, late: 2 }, { joined: 4, late: 1 }, { joined: 4, late: 0 }]) {
    await renew();
    if (!row.late) packet.resolve(true);
    assert.deepEqual(await step("join"), row);
    assert.deepEqual(counts(), { sessions: row.joined + 2, tracks: 2 * row.joined, unknown: 0 });
  }
  await renew();
  assert.equal(await step("rotate"), 1);
  await renew();
  assert.equal(await step("prime"), true);
  const { matching, sessions, tracks } = await step("sample");
  assert.deepEqual([matching, sessions, tracks, opens], [3, 6, 8, 6]);
  assert.equal(await host.step(run, "drain", { lagMs: 0 }, ++ordinal), true);
  assert.equal(stopped, 4);
}

// What the controller keeps about the end of a run.
const ended = async cause => {
  const { reason, stoppedBy } = await controller.command(run, "status");
  assert.deepEqual([reason, stoppedBy], ["emergency", cause]);
};
async function rehearseEnd() {
  if (cause === "alarm") {
    // Every page attaches and no step follows for a minute.
    await attach();
    const due = ctx.storage.alarm;
    assert.equal(due, now + 60000);
    while (now < due) {
      now += 10000;
      await controller.command(run, "heartbeat");
      assert.ok(await observe());
    }
    await host.alarm();
    return ended(cause);
  }
  const until = await open();
  if (cause === "fence") await host.fence(run);
  // Its Room ends one player's socket between two steps.
  else if (cause === "room") players[0].dispatchEvent(new Event("close"));
  else if (process.argv.includes("--idle")) {
    // Nobody renews. The pages stop themselves shortly before their lease ends.
    now = until - 100;
    page.close();
  }
  else if (cause === "wake") {
    // The object restarts. Nothing it held survives, and its storage says a run had begun.
    new BrowserSupervisor(ctx, supervised);
    await ctx.ready;
  } else {
    // A joined listener reports, after the step has ended, that no sound came.
    assert.equal((await host.step(run, "join", undefined, 2))?.result.late, 2);
    assert.equal((await host.step(run, "join", undefined, 3))?.result.late, 1);
    packet.resolve(false);
  }
  await new Promise(resolve => setImmediate(resolve));
  await ended(cause);
}
async function rehearseCut() {
  await open();
  let ordinal = 1;
  const step = async (action, config) => {
    const reply = await host.step(run, action, config, ++ordinal);
    return reply && [reply.result?.matching ?? reply.result, reply.cut];
  };
  assert.deepEqual(await step("rotate"), [1, 0]);
  // Series 55 case 2. One connection ends between a good rotation and the
  // next reading. The page answers on its other one, and the reply says so.
  wires[3][0].cut();
  assert.equal((await connection({ "x-slot": "3", "x-lane": "0" })).status, 404);
  assert.deepEqual(await step("sample"), [199, 1]);
  now += 6000;
  assert.ok(await observe());
  assert.deepEqual(await step("renew", { lagMs: 0 }), [true, 1]);
  wires[7][1].cut();
  assert.deepEqual(await step("sample"), [199, 2]);
  assert.equal(stopped, 0);
  // The page's last one ends the run at once. The voice run stops first and
  // the supervisor after it, and both name the page.
  wires[3][1].cut();
  assert.equal(stopped, 200);
  assert.equal(await step("sample"), null);
  await ended("page");
}

// The first page's second connection never opened. It takes part with one,
// nothing can be added later, and it has none to spare.
async function rehearseOne() {
  await open(true);
  assert.equal((await connection({ "x-slot": "0", "x-lane": "1" })).status, 404);
  assert.equal((await host.step(run, "rotate", undefined, 2))?.cut, 1);
  const sampled = await host.step(run, "sample", undefined, 3);
  assert.deepEqual([sampled?.result.matching, sampled?.cut, stopped], [199, 1, 0]);
  wires[0][0].cut();
  assert.equal(await host.step(run, "sample", undefined, 4), null);
  await ended("page");
}

async function rehearse() {
  await open();
  // The operator may send a numbered step twice. The next speaker is chosen once.
  const rotations = await Promise.all([host.step(run, "rotate", undefined, 2), host.step(run, "rotate", undefined, 2)]);
  assert.deepEqual(rotations.map(r => r.result), [1, 1]);
  now += 6000;
  assert.ok(await observe());
  assert.equal(host.step(run, "sample", undefined, 4), null);
  const renewal = await host.step(run, "renew", { lagMs: 0 }, 3);
  if (refuse) {
    assert.deepEqual(renewal, { failure: leave ? "renew-browser-closed" : "renew-media" });
    assert.equal(await host.step(run, "renew", { lagMs: 0 }, 3), renewal);
    assert.equal(await host.step(run, "rotate", undefined, 4), null);
    assert.equal(stopped, 200);
    await ended(leave ? "page" : "step");
    return;
  }
  assert.equal(renewal?.result, true);
  assert.deepEqual(renewal.timing, { machines: Array.from({ length: plan.machines }, () => ({
    prepareMs: 0, reserveMs: 0, issueMs: 0, roomMs: 0, redeemMs: 0, saveMs: 0, alarmMs: 0, mediaMs: 0,
    longest: { sent: now, entered: now, left: now, received: now, since: plan.opens, alarms: 0,
      confirm: 0, confirming: 0, stall: 0 }
  })), beforeCommitMs: 0, authorizeMs: 0, registryMs: 0, verifyMs: 0, replyMs: 0, alarmMs: 0 });
  assert.deepEqual(await host.step(run, "rotate", undefined, 2), { ordinal: 2, stale: true });
  // Hold the first inventory read. A second one answers after one second, and the sample says so.
  const counts = registry.counts.bind(registry);
  let reads = 0;
  registry.counts = name => {
    if (++reads > 1) return counts(name);
    now += 1000;
    return new Promise(() => {});
  };
  const sampled = await host.step(run, "sample", undefined, 4), { result: sample } = sampled;
  assert.deepEqual([reads, sampled.timing], [2, { countCopies: 1 }]);
  assert.equal(await host.step(run, "sample", undefined, 4), sampled);
  assert.deepEqual([reads, taken], [2, 1]);
  assert.equal(sample.matching, 199);
  assert.equal(sample.rtpBytes, 19900);
  assert.equal(sample.sessions, 200);
  assert.equal(sample.tracks, 200);
  assert.equal(opens, 200);
  assert.equal(await host.step(run, "drain", { lagMs: 0 }, 5), true);
  assert.equal(stopped, 200);
  assert.equal(host.status(run), null);
  assert.equal(await host.confirm(run, { run, at: now - 1, fenced: true, machines: 0 }), false);
  assert.ok(await host.confirm(run, { run, at: now, fenced: true, machines: 0 }));
  assert.equal(host.status(run).machines, 0);
  sessions.clear();
  for (let i = 0; i < 5; i++) await registry.alarm();
  assert.equal(registry.status(run).sessions, 0);
  console.log(JSON.stringify({ source: "offline", opens, stopped, matching: sample.matching, renewed: true, repeated: true }));
}
try {
  await (cause ? rehearseEnd() : pairs ? rehearsePairs() : process.argv.includes("--one-wire") ? rehearseOne() :
    process.argv.includes("--cut-page") ? rehearseCut() : rehearse());
} finally {
  await host.fence(run);
  db.close();
}
