// A dedicated namespace in memory. Import the same controller and grant gate a Worker would run.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { sha256Hex } from "../src/crypto.js";
import { meter, watchLease } from "../src/crowd-budget.js";
const { default: edge, CrowdController, CrowdGuard } = await import("../src/crowd-controller.js");

const origin = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";
const bearer = "x".repeat(43), operatorSha256 = await sha256Hex(bearer);
const plan = {
  run: "a".repeat(32), seed: 1482, players: 1000, publishers: 200, machines: 200, opens: 100000, startBefore: 150000,
  deadline: 3700000, maxLagMs: 500, forecastMicros: 2000000, limit: { frames: 100000, bytes: 10000000, micros: 3000000 }
};
const want = { frames: 500, bytes: 50000, micros: 15000 };
const ask = machine => ({ run: plan.run, machine, serial: 0, want, lagMs: 1 });

const host = (t, config = plan) => {
  let now = plan.opens, stored, alarmAt, controller, queue = Promise.resolve();
  t.mock.method(Date, "now", () => now);
  const ctx = {
    id: { name: "campaign" },
    blockConcurrencyWhile(fn) { queue = queue.then(fn); return queue; },
    storage: {
      async get() { return structuredClone(stored); },
      async put(key, value) { stored = structuredClone(value); },
      async delete() { stored = undefined; },
      async setAlarm(at) { alarmAt = at; }
    }
  };
  let guardState, guardDue, guard, guardQueue = Promise.resolve();
  const guardCtx = {
    id: { name: "guard" },
    blockConcurrencyWhile(fn) { guardQueue = guardQueue.then(fn); return guardQueue; },
    storage: {
      async get() { return structuredClone(guardState); },
      async put(key, value) { guardState = structuredClone(value); },
      async delete() { guardState = undefined; },
      async setAlarm(at) { guardDue = at; }
    }
  };
  const calls = [], remaining = { machines: 0, grants: 0, leases: 0, sessions: 0, tracks: 0 };
  const env = {
    CROWD_GUARD: { getByName(name) { assert.equal(name, "guard"); return guard; } },
    CROWD_CLEANUP: { async release(run) {
      calls.push(run);
      return { run, fenced: true, remaining };
    } },
    SITE_ORIGIN: origin, ENVIRONMENT: "crowd-staging", CROWD_GRANT: JSON.stringify({ operatorSha256, plan: config }),
    CROWD_CONTROLLER: { getByName(name) { assert.equal(name, ctx.id.name); return controller; } }
  };
  const wake = () => { controller = new CrowdController(ctx, env); guard = new CrowdGuard(guardCtx, env); };
  wake();
  const post = (action, changes = {}, init = {}) => edge.fetch(new Request(origin + "/" + action, {
    method: "POST", headers: { origin, authorization: "Bearer " + bearer }, ...init
  }), { ...env, ...changes });
  return { post, wake, calls, remaining, env, loseCampaign() { stored = undefined; }, guardDue: () => guardDue,
    guardState: () => guardState, cleanup: () => guard.alarm(), result: () => controller.result(config.run), configure(p) { env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan: p }); }, advance(ms) { now += ms; }, alarm: () => controller.alarm(), due: () => alarmAt,
    stored: () => stored, reserve: req => controller.reserve(req) };
};

test("rule: production, shared staging, unknown callers and invalid budgets cannot obtain authority", async t => {
  const h = host(t);
  for (const changes of [{ ENVIRONMENT: "production" }, { ENVIRONMENT: "staging" }, { SITE_ORIGIN: "https://example.org" },
    { CROWD_GUARD: null }, { CROWD_CLEANUP: {} }, { CROWD_GRANT: "oops" }, { DB: {} }, { ROOM: {} }, { REALTIME_SECRET: "placeholder" }]) {
    assert.equal((await h.post("start", changes)).status, 404);
  }
  for (const invalid of [{ publishers: 201 }, { players: 1001 }, { machines: 0 }, { forecastMicros: 3000001 },
    { startBefore: 999999 }, { deadline: 999999999 }, { limit: { ...plan.limit, bytes: -1 } }]) {
    const grant = JSON.stringify({ operatorSha256, plan: { ...plan, ...invalid } });
    assert.equal((await h.post("start", { CROWD_GRANT: grant })).status, 404);
  }
  for (const init of [{ headers: { origin } }, { headers: { origin: "https://example.org", authorization: "Bearer " + bearer } },
    { headers: { origin, authorization: "Bearer " + "z".repeat(43) } }, { body: "{}" }]) {
    assert.equal((await h.post("start", {}, init)).status, 404);
  }
  assert.equal((await h.post("reserve")).status, 404);
  assert.equal(await h.reserve(ask(0)), null);
  assert.equal(h.stored(), undefined);
  h.advance(50000);
  assert.equal((await h.post("start")).status, 404);
});

test("contract: a thousand disjoint slots, 200 publisher slots and one shared budget across wakes", async t => {
  const h = host(t);
  assert.equal((await h.post("start")).status, 200);
  const leases = await Promise.all(Array.from({ length: 200 }, (_, i) => h.reserve(ask(i))));
  const slots = [], publishers = [];
  for (const lease of leases) {
    for (let i = lease.first; i < lease.end; i++) slots.push(i);
    for (let i = lease.first; i < lease.publisherEnd; i++) publishers.push(i);
  }
  assert.deepEqual(slots, Array.from({ length: 1000 }, (_, i) => i));
  assert.deepEqual(publishers, slots.slice(0, 200));
  assert.deepEqual(h.stored().reserved, plan.limit);
  assert.ok(!JSON.stringify(h.stored()).includes(operatorSha256));
  h.wake();
  assert.equal(await h.reserve(ask(0)), null);
  assert.equal(await h.reserve(ask(200)), null);
  const local = meter(leases[199]);
  assert.equal(local.take(999, true, want), false);
  assert.equal(local.take(0, false, want), false);
  assert.equal(local.take(999, false, want), true);
  assert.equal(local.take(999, false, want), false);
  const report = local.retire();
  assert.equal(local.take(999, false, want), false);
  assert.equal(await h.reserve({ ...report, lagMs: 1, want }), null);
  assert.equal(h.stored().reason, "budget-frames");
  assert.deepEqual(h.stored().actual, want);
});

test("contract: renew once, switch phases and drain with final usage instead of spendable slots", async t => {
  const h = host(t);
  await h.post("start");
  const first = await h.reserve(ask(0)), local = meter(first);
  assert.ok(local.take(0, true, want));
  await h.post("gather");
  const renew = { ...local.retire(), want, lagMs: 100 };
  const second = await h.reserve(renew);
  assert.equal(second.phase, "gather");
  assert.equal(await h.reserve(renew), null);
  await h.post("drain");
  assert.equal(await h.reserve(ask(1)), null);
  assert.equal(await h.reserve({ ...meter(second).retire(), lagMs: 1 }), null);
  const final = await (await h.post("status")).json();
  assert.equal(final.reason, "drained");
  assert.equal(final.machines, 0);
  assert.deepEqual(final.actual, want);
  assert.equal(final.reserved.bytes, 0);
  assert.equal((await h.post("start")).status, 404);
});

test("rule: a lost generator cannot renew or spend past its lease, even before the alarm arrives", async t => {
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0)), local = meter(lease);
  assert.equal(h.due(), lease.until);
  h.advance(10000);
  assert.equal(local.take(0, false, want), false);
  assert.equal(await h.reserve(ask(1)), null);
  assert.equal(h.stored().reason, "generator-lost");
  assert.deepEqual(h.stored().reserved, want);
  h.advance(25 * 3600000);
  await h.alarm();
  assert.equal(h.stored(), undefined);
});

for (const reason of ["deadline", "controller-lost", "saturated", "emergency", "invalid-report", "budget-bytes", "budget-micros"]) {
  test("rule: stop the entire run on " + reason, async t => {
    const h = host(t, reason === "deadline" ? { ...plan, startBefore: 101000, deadline: 105000 } : plan);
    await h.post("start");
    if (reason === "emergency") await h.post("stop");
    else if (reason === "saturated") await h.reserve({ ...ask(0), lagMs: 501 });
    else if (reason === "invalid-report") {
      const lease = await h.reserve(ask(0));
      await h.reserve({ ...ask(0), serial: lease.serial, used: { ...want, bytes: 50001 } });
    } else if (reason.startsWith("budget-")) {
      const key = reason.slice(7);
      await h.reserve({ ...ask(0), want: { ...want, [key]: plan.limit[key] + 1 } });
    } else {
      h.advance(reason === "deadline" ? 5000 : 30000);
      await h.alarm();
    }
    assert.equal(h.stored().reason, reason);
    assert.equal(await h.reserve(ask(1)), null);
  });
}

test("rule: a replacement grant waits for the previous run to release its last outstanding lease", async t => {
  const h = host(t, { ...plan, startBefore: 101000 });
  await h.post("start");
  const lease = await h.reserve(ask(1));
  const stopped = await (await h.post("stop")).json();
  assert.equal(stopped.releaseAt, lease.until);
  h.advance(2000);
  h.configure({ ...plan, run: "b".repeat(32) });
  assert.equal((await h.post("start")).status, 404);
  h.advance(8000);
  assert.equal((await h.post("start")).status, 404);
  await h.cleanup();
  assert.equal((await h.post("start")).status, 200);
  assert.equal(await h.reserve(ask(1)), null);
});

test("contract: only a private terminal result exposes settled machine and occupancy time", async t => {
  const h = host(t);
  await h.post("start");
  assert.equal(await h.result(), null);
  const local = meter(await h.reserve(ask(0)));
  local.occupancy(3);
  h.advance(100);
  local.occupancy(2);
  h.advance(200);
  await h.post("drain");
  await h.reserve({ ...local.retire(), lagMs: 1 });
  h.wake();
  assert.equal((await h.result()).cleanup.confirmedMs, null);
  await h.cleanup();
  const closed = await h.result();
  assert.deepEqual(closed.cleanup, { attempts: 1, confirmedMs: plan.opens + 300 });
  assert.equal(closed.source, "crowd-staging");
  assert.equal(closed.playerMs, 700);
  assert.equal(closed.machineMs, 300);
  assert.equal(closed.participating, 1);
  assert.equal((await h.post("result")).status, 404);
  assert.ok(!JSON.stringify(closed).includes(operatorSha256));
});

test("rule: idle leases abort on the deadline and cancelled reports cannot settle", async t => {
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  let callback, delay;
  t.mock.method(globalThis, "setTimeout", (fn, ms) => { callback = fn; delay = ms; });
  const guard = watchLease(lease);
  assert.equal(delay, 10000);
  assert.equal(guard.signal.aborted, false);
  callback();
  assert.ok(guard.signal.aborted);
  assert.equal(guard.take(0, false, want), false);
  await h.reserve({ ...guard.retire(), lagMs: 0 });
  assert.equal(h.stored().reason, "invalid-report");
});

test("rule: changing the immutable plan ends outstanding authority even if the old grant returns", async t => {
  const h = host(t);
  await h.post("start");
  h.configure({ ...plan, seed: plan.seed + 1 });
  await h.alarm();
  h.configure(plan);
  assert.equal(await h.reserve(ask(0)), null);
  assert.equal((await h.result()).reason, "emergency");
});

test("rule: the independent alarm survives campaign loss, blocks replay and cleans after grant removal", async t => {
  const h = host(t);
  await h.post("start");
  h.advance(12000);
  await h.post("heartbeat");
  assert.equal(h.guardDue(), plan.opens + 42000);
  h.loseCampaign();
  h.wake();
  assert.equal((await h.post("start")).status, 404);
  delete h.env.CROWD_GRANT;
  h.advance(17999);
  await h.cleanup();
  assert.deepEqual(h.calls, []);
  h.advance(12001);
  await h.cleanup();
  h.wake();
  await h.cleanup();
  assert.deepEqual(h.calls, [plan.run]);
  assert.equal(h.guardState().confirmedMs, plan.opens + 42000);
  h.advance(25 * 3600000);
  await h.cleanup();
  assert.equal(h.guardState(), undefined);
});

test("rule: lost replies and remaining resources retry the same fence across wakes", async t => {
  const h = host(t);
  await h.post("start");
  await h.post("stop");
  const service = h.env.CROWD_CLEANUP, release = service.release;
  service.release = async run => { await release(run); throw new Error("reply lost"); };
  await h.cleanup();
  h.wake();
  assert.equal(h.guardDue(), plan.opens + 1000);
  service.release = release;
  h.remaining.tracks = 1;
  h.advance(1000);
  await h.cleanup();
  assert.equal((await h.result()).cleanup.confirmedMs, null);
  h.remaining.tracks = 0;
  h.advance(2000);
  await h.cleanup();
  assert.deepEqual(h.calls, Array(3).fill(plan.run));
  assert.deepEqual((await h.result()).cleanup, { attempts: 3, confirmedMs: plan.opens + 3000 });
});

test("rule: a stale run receipt never frees a namespace and cleanup retries are bounded", async t => {
  const h = host(t);
  await h.post("start");
  await h.post("stop");
  const service = h.env.CROWD_CLEANUP, release = service.release;
  service.release = async run => ({ ...await release(run), run: "b".repeat(32) });
  for (let i = 0; i < 8; i++) { await h.cleanup(); h.advance(32000); }
  assert.equal(h.calls.length, 6);
  assert.equal(h.guardState().confirmedMs, null);
  h.configure({ ...plan, run: "b".repeat(32), opens: Date.now(), startBefore: Date.now() + 10000 });
  assert.equal((await h.post("start")).status, 404);
});
