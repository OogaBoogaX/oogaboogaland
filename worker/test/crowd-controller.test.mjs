// A dedicated namespace in memory. Import the same controller and grant gate a Worker would run.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { sha256Hex } from "../src/crypto.js";
import { meter, watchLease } from "../src/crowd-budget.js";
import { islandDrain, venueDrain, venueWindow } from "../src/island-drain.js";
const { CrowdCleanup } = await import("../src/crowd-cleanup.js");
const { default: edge, CrowdController, CrowdGuard } = await import("../src/crowd-controller.js");

const origin = "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev";
const bearer = "x".repeat(43), operatorSha256 = await sha256Hex(bearer);
const plan = {
  run: "a".repeat(32), seed: 1482, players: 1000, publishers: 200, machines: 200, opens: 100000, startBefore: 150000,
  deadline: 3700000, maxLagMs: 500, forecastMicros: 2000000, limit: { frames: 100000, bytes: 10000000, micros: 3000000 }
};
const want = { frames: 500, bytes: 50000, micros: 15000 };
const ask = machine => ({ run: plan.run, machine, serial: 0, want, lagMs: 1 });

const host = (t, config = plan, feed = true) => {
  let now = plan.opens, stored, alarmAt, controller, queue = Promise.resolve();
  t.mock.method(Date, "now", () => now);
  const ctx = {
    id: { name: "campaign" },
    blockConcurrencyWhile(fn) { queue = queue.then(fn); return queue; },
    storage: {
      async get() { return structuredClone(stored); },
      async put(key, value) { stored = structuredClone(value); },
      async delete() { stored = undefined; },
      async getAlarm() { return alarmAt ?? null; },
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
      async getAlarm() { return guardDue ?? null; },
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
  const send = (action, changes = {}, init = {}) => edge.fetch(new Request(origin + "/" + action, {
    method: "POST", headers: { origin, authorization: "Bearer " + bearer }, ...init
  }), { ...env, ...changes });
  const observe = fields => controller.observe({ run: config.run, startMs: plan.opens, at: now,
    spentMicros: 0, tailMicros: 0, ...fields });
  const post = async (...args) => {
    const response = await send(...args);
    if (feed && args[0] === "start" && response.ok) await observe();
    return response;
  };
  return { post, observe, alerts: run => guard.alerts(run), wake, calls, remaining, env, loseCampaign() { stored = undefined; }, guardDue: () => guardDue,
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

test("contract: only the isolated private generator lease can issue and consume its own fixture slots once", async t => {
  const h = host(t), controller = () => h.env.CROWD_CONTROLLER.getByName("campaign");
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan, fixtures: true });
  assert.equal((await h.post("start")).status, 200);
  assert.equal((await h.post("issueFixtures")).status, 404);
  assert.equal((await h.post("redeemFixtures")).status, 404);
  const lease = await h.reserve(ask(0));
  const request = { run: plan.run, machine: 0, serial: lease.serial, items: [{ slot: 0 }, { slot: 1 }] };
  const issue = args => controller().issueFixtures({ ...request, ...args });
  const redeem = batch => controller().redeemFixtures(batch);
  assert.equal(await issue({ items: [{ slot: 5 }] }), null);
  assert.equal(await issue({ items: [{ slot: 0 }, { slot: 0 }] }), null);
  assert.equal(await issue({ delivery: crypto.randomUUID() }), null);
  const batch = await issue();
  assert.equal(batch.until, lease.until);
  assert.equal(await issue(), null);
  assert.ok(!JSON.stringify(h.stored()).includes(batch.items[0].ticket));
  assert.ok(!(await (await h.post("status")).text()).includes("proofs"));
  assert.ok(!(await (await h.post("status")).text()).includes(h.stored().fixtureKey));
  const swapped = structuredClone(batch);
  [swapped.items[0].ticket, swapped.items[1].ticket] = [swapped.items[1].ticket, swapped.items[0].ticket];
  assert.equal(await redeem(swapped), null);
  const bad = structuredClone(batch);
  bad.items[1].ticket = "q".repeat(43);
  assert.equal(await redeem(bad), null);
  assert.equal(await redeem({ ...batch, machine: 1 }), null);
  h.wake();
  const [first, second] = await Promise.all([redeem(batch), redeem(batch)]);
  assert.equal(second, null);
  assert.deepEqual(first.items[0], { slot: 0, fixture: "fixture-1", display: "Test Ooga 1", publisherSlot: true });
  assert.equal(await issue(), null);
  const pending = await issue({ items: [{ slot: 3 }] });
  const next = await h.reserve({ ...meter(lease).retire(), lagMs: 1, want });
  assert.ok(next.serial > lease.serial);
  assert.equal(await redeem(pending), null);
  // An identical private renewal can read back its own tickets and
  // redemption across a wake. An upgrade has no such receipt.
  const renew = { serial: next.serial, delivery: crypto.randomUUID() };
  const issued = await issue(renew);
  h.wake();
  assert.deepEqual(await issue(renew), issued);
  assert.equal(await issue({ ...renew, items: request.items.slice(1) }), null);
  assert.equal(await issue({ ...renew, delivery: crypto.randomUUID() }), null);
  const take = { ...issued, delivery: crypto.randomUUID() };
  const receipt = await redeem(take);
  assert.equal(receipt.items.length, 2);
  h.wake();
  assert.deepEqual(await redeem(take), receipt);
  assert.equal(await redeem(issued), null);
  assert.equal(await redeem({ ...take, delivery: crypto.randomUUID() }), null);
  assert.equal(await redeem({ ...take, items: take.items.slice(1) }), null);
  assert.equal(await redeem({ ...take, items: take.items.map(item => ({ ...item, ticket: "x".repeat(43) })) }), null);
  assert.equal(await issue(renew), null);
  assert.ok(!JSON.stringify(h.stored()).includes(issued.items[0].ticket));
  const last = await h.reserve(ask(199));
  const audience = await issue({ machine: 199, serial: last.serial, items: [{ slot: 999 }] });
  assert.equal((await redeem(audience)).items[0].publisherSlot, false);
  const stop = await issue({ serial: next.serial, items: [{ slot: 4 }] });
  await h.post("drain");
  assert.equal(await redeem(stop), null);
  assert.equal(await issue({ serial: next.serial }), null);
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
  assert.equal(await h.env.CROWD_CONTROLLER.getByName("campaign").issueFixtures({
    run: plan.run, machine: 0, serial: leases[0].serial, items: [{ slot: 1 }] }), null);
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

test("rule: a private renewal cannot move its deadline, repeat a refusal or copy early", async t => {
  const { copyOnce } = await import("../crowd/copy.js");
  const h = host(t), until = Date.now() + 3500;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let sent = 0, copies = 0;
  const count = () => { copies++; };
  assert.equal(await copyOnce(() => { sent++; return false; }, until, count), false);
  const late = Promise.withResolvers();
  const pending = copyOnce(() => { sent++; return late.promise; }, until, count);
  h.advance(999);
  t.mock.timers.tick(1000);
  assert.equal(sent, 2);
  h.advance(1);
  t.mock.timers.tick(1);
  assert.deepEqual([sent, copies], [3, 1]);
  h.advance(2500);
  late.resolve(true);
  await assert.rejects(pending, /Renewal deadline/);
  await assert.rejects(copyOnce(() => { sent++; }, until, count), /Renewal deadline/);
  assert.equal(sent, 3);
  const silent = copyOnce(() => new Promise(() => {}), until + 500, count);
  h.advance(500);
  t.mock.timers.tick(500);
  await assert.rejects(silent, /Renewal deadline/);
  assert.equal(copies, 1);
});

test("rule: only an unused, identical lease renewal can be collected once after a wake", async t => {
  const h = host(t);
  await h.post("start");
  const renewal = crypto.randomUUID();
  assert.equal(await h.reserve({ ...ask(0), renewal }), null);
  const first = await h.reserve(ask(0)), local = meter(first);
  assert.ok(local.take(0, false, want));
  h.advance(6000);
  const req = { ...local.retire(), lagMs: 15, want, renewal };
  const lease = await h.reserve(req);
  h.wake();
  h.advance(1000);
  for (const bad of [{ renewal: crypto.randomUUID() }, { renewal: undefined }, { lagMs: 16 }, { playerMs: 1 },
    { want: { ...want, frames: 1 } }, { used: { ...want, bytes: 1 } }])
    assert.equal(await h.reserve({ ...req, ...bad }), null);
  assert.deepEqual(await h.reserve(structuredClone(req)), lease);
  assert.equal(await h.reserve(req), null);
  assert.equal(h.stored().machineMs, 6000);
  assert.equal(h.stored().serial, 2);
  assert.deepEqual(h.stored().reserved, want);
  assert.deepEqual(h.stored().actual, want);
  // A newer cost sample lets the next lease outlive the previous one's cap.
  assert.ok(await h.observe());
  const next = { ...meter(lease).retire(), lagMs: 2, want, renewal: crypto.randomUUID() };
  const third = await h.reserve(next);
  h.advance(lease.until - Date.now());
  assert.ok(Date.now() < third.until);
  assert.equal(await h.reserve(next), null);
});

for (const late of ["request", "reply"]) test("regression: a delayed reserve " + late +
    " settles once and creates exactly one new meter", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let issued = 0, fresh = 0, slow;
  const controller = {
    issueFixtures() { issued++; return { items: [] }; },
    reserve(req) {
      slow = (async () => {
        const wait = new Promise(resolve => setTimeout(resolve, 2500));
        if (late === "request") await wait;
        const reply = await h.reserve(req);
        if (late === "reply") await wait;
        return reply;
      })();
      return slow;
    }
  };
  const driver = fixtureDriver(controller, { getByName: () => ({}) }, lease, 1, {
    getByName(name) { fresh++; return h.env.CROWD_CONTROLLER.getByName(name); }
  });
  t.after(driver.stop);
  assert.ok(await driver.advance());
  h.advance(6000);
  t.mock.timers.tick(6000);
  const pending = driver.advance(want, 0);
  await new Promise(resolve => setImmediate(resolve));
  h.advance(1000);
  t.mock.timers.tick(1000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(issued, 2);
  assert.equal(await pending, true);
  assert.equal(driver.stats().reserveCopies, 1);
  assert.equal(fresh, 1);
  const saved = driver.window();
  h.advance(1500);
  t.mock.timers.tick(1500);
  await slow;
  assert.deepEqual(driver.window(), saved);
  assert.equal(issued, 2);
  assert.equal(h.stored().serial, 2);
  assert.deepEqual(h.stored().reserved, want);
  await h.post("drain");
  const final = driver.advance(undefined, 0);
  await new Promise(resolve => setImmediate(resolve));
  h.advance(2500);
  t.mock.timers.tick(2500);
  assert.equal(await final, false);
  assert.equal(h.stored().reason, "drained");
  assert.equal(fresh, 1);
});

test("regression: status and its copy leave the live watchdog alone but persist expiry", async t => {
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  h.wake();
  const controller = h.env.CROWD_CONTROLLER.getByName("campaign"), storage = controller.ctx.storage;
  const alarm = t.mock.method(storage, "setAlarm"), put = t.mock.method(storage, "put");
  const read = () => controller.command(plan.run, "status");
  h.advance(lease.until - Date.now() - 1);
  const [first, copy] = await Promise.all([read(), read()]);
  assert.deepEqual(copy, first);
  assert.equal(first.reason, null);
  assert.equal(first.machines, 1);
  assert.equal(h.due(), lease.until);
  assert.equal(alarm.mock.callCount(), 0);
  assert.equal(put.mock.callCount(), 0);
  h.advance(1);
  assert.equal((await read()).reason, "generator-lost");
  assert.equal(h.stored().reason, "generator-lost");
  assert.equal(h.guardState().cause, "stopped");
  assert.ok(h.due() > plan.deadline);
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

test("regression: the stop that ends a run names its cause, and no later or unknown one replaces it", async t => {
  // Series 55 case 2. A lost page, an alarm, a restart and a failed step
  // all left the same word, and only the logs could tell them apart.
  const start = async t => {
    const h = host(t);
    await h.post("start");
    return { h, stop: cause => h.env.CROWD_CONTROLLER.getByName("campaign").command(plan.run, "stop", cause) };
  };
  const { h, stop } = await start(t), first = await stop("page");
  assert.deepEqual([first.reason, first.stoppedBy], ["emergency", "page"]);
  assert.equal((await stop("step")).stoppedBy, "page");
  h.wake();
  assert.equal((await (await h.post("status")).json()).stoppedBy, "page");
  assert.equal((await h.result()).stoppedBy, "page");
  // Every case has its own clock.
  for (const cause of [undefined, null, "", "other", "page\n", ["page"], 101000]) await t.test("unnamed " + JSON.stringify(cause), async t => {
    const { stop } = await start(t), stopped = await stop(cause);
    assert.equal(stopped.reason, "emergency");
    assert.ok(!Object.hasOwn(stopped, "stoppedBy"));
    assert.ok(!Object.hasOwn(await stop("page"), "stoppedBy"));
  });
  // A run that had already ended was not ended by the stop.
  await t.test("over", async t => {
    const { h, stop } = await start(t);
    h.advance(30000);
    const late = await stop("page");
    assert.deepEqual([late.reason, Object.hasOwn(late, "stoppedBy")], ["controller-lost", false]);
  });
});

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

for (const stage of ["issue", "renew", "upgrade"]) {
  test("regression: drain after reserve settles kept socket time even when a fixture fails at " + stage, async t => {
    const { fixtureDriver } = await import("../crowd/driver.js");
    const h = host(t);
    await h.post("start");
    const lease = await h.reserve(ask(0)), reports = [];
    const controller = {
      reserve(request) { reports.push(request); return h.reserve(request); },
      command: (run, action) => h.env.CROWD_CONTROLLER.getByName("campaign").command(run, action),
      async issueFixtures(q) {
        if (q.serial !== lease.serial) {
          h.advance(100);
          await h.post("drain");
          if (stage === "issue") return null;
        }
        return { items: [{ slot: 0, ticket: "local" }] };
      }
    };
    const room = {
      fetch() {
        if (reports.length) return { status: 403 };
        const ws = new EventTarget();
        ws.accept = ws.close = () => {};
        return { status: 101, webSocket: ws };
      },
      renew() { return false; }
    };
    const driver = fixtureDriver(controller, { getByName: () => room }, lease, 1);
    t.after(driver.stop);
    assert.ok(await driver.advance());
    h.advance(250);
    assert.equal(await driver.advance(want, 1, () => stage === "upgrade"), false);
    assert.equal(driver.stats().online, 0);
    assert.equal(reports.length, 2);
    assert.equal(reports[1].want, undefined);
    assert.equal(reports[1].playerMs, 100);
    assert.equal(h.stored().reason, "drained");
    assert.equal(h.stored().playerMs, 350);
  });
}

test("regression: clock skew cannot spend an early slice or renew past the previous deadline", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  let issued = 0, advance = 4, requests = 0;
  const rooms = { getByName: () => ({ renew: () => true }) };
  const controller = {
    issueFixtures() { issued = Date.now(); return { items: [] }; },
    reserve() {
      requests++;
      return { ...lease, serial: lease.serial + 1, issued: lease.until - 1, until: lease.until + 9999 };
    }
  };
  t.mock.method(globalThis, "setTimeout", (fn, ms) => {
    if (ms === 4) { h.advance(advance); fn(); }
  });
  h.advance(-4);
  const driver = fixtureDriver(controller, rooms, lease, 1);
  t.after(driver.stop);
  const first = await driver.advance();
  assert.equal(issued, lease.issued);
  assert.equal(first, true);
  assert.equal(driver.window().until, lease.until);
  advance = 5;
  h.advance(9995);
  assert.equal(await driver.advance(want, 0), false);
  assert.equal(driver.stats().failure, "expired-lease");
  assert.equal(issued, lease.issued);
  assert.equal(requests, 1);
  const early = fixtureDriver(controller, rooms, { ...lease, issued: Date.now() + 101, until: Date.now() + 10101 }, 1);
  assert.equal(await early.advance(), false);
  assert.equal(early.stats().failure, "early-lease");
  assert.equal(issued, lease.issued);
});

test("regression: a fixture kick identifies the failing gate without copying arbitrary socket text", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  for (const [type, reason, expected] of [
    ["kick", "stale", "kick-stale"], ["kick", "replaced", "kick-replaced"], ["kick", "expired", "kick-expired"],
    ["kick", "revoked", "kick-revoked"], ["kick", "flood", "kick-flood"], ["kick", "fixture protocol", "kick-protocol"],
    ["kick", "sensitive text", "kick-other"], ["kick", "__proto__", "kick-other"], ["refused", "stale", "socket-refused"]
  ]) {
    const ws = Object.assign(new EventTarget(), { accept() {}, close() {} });
    const driver = fixtureDriver({ issueFixtures: () => ({ items: [{ slot: 0, ticket: "local" }] }) },
      { getByName: () => ({ fetch: () => ({ status: 101, webSocket: ws }) }) }, lease, 1);
    t.after(driver.stop);
    assert.ok(await driver.advance());
    ws.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ t: type, reason }) }));
    ws.dispatchEvent(new Event("close"));
    assert.equal(driver.stats().failure, expected);
    assert.equal(driver.stats().online, 0);
  }
  // A kick on one lane can end the driver while another upgrade is in flight.
  // workerd requires accept before close even when we never use the socket.
  const active = new EventTarget(), order = [];
  active.accept = () => active.dispatchEvent(new MessageEvent("message", { data: '{"t":"kick","reason":"expired"}' }));
  active.close = () => {};
  const late = { accept() { order.push("accept"); }, close(code, reason) { order.push(code, reason); } };
  const room = { fetch: request => ({ status: 101, webSocket: request.headers.get("x-slot") === "0" ? active : late }) };
  const driver = fixtureDriver({ issueFixtures: () => ({ items: [0, 1].map(slot => ({ slot, ticket: "local" })) }) },
    { getByName: () => room }, lease, 1);
  t.after(driver.stop);
  assert.equal(await driver.advance(), false);
  assert.deepEqual(order, ["accept", 1000, "expired"]);
  const { failure, opened, closed, online } = driver.stats();
  assert.deepEqual([failure, opened, closed, online], ["kick-expired", 1, 1, 0]);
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
  const { fixtureDriver } = await import("../crowd/driver.js");
  const driver = fixtureDriver({ issueFixtures: () => ({ items: [] }) },
    { getByName: () => ({ renew: () => true }) }, lease, 1);
  assert.equal(await driver.advance(), true);
  callback();
  assert.equal(driver.stats().failure, "lease");
  assert.equal(driver.stats().ended, true);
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
  assert.equal((await h.alerts(plan.run)).cause, "controller-expired");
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

test("rule: both authorities must see an unused grant and may never expose its bearer", async t => {
  const h = host(t), key = "a".repeat(36);
  const read = () => Promise.all([h.env.CROWD_CONTROLLER.getByName("campaign"), h.env.CROWD_GUARD.getByName("guard")]
    .map(service => service.admission(plan.run, key)));
  const grant = JSON.stringify({ plan, fixtures: true, operatorSha256 });
  delete h.env.CROWD_GRANT;
  assert.ok((await read()).every(r => r.empty && r.alarm === null && r.state === "absent"));
  h.env.CROWD_GRANT = grant;
  const results = await read();
  assert.ok(results.every(r => r.empty && r.state === "ready" && r.challenge === key && r.plan.run === plan.run));
  const proof = await sha256Hex(key + operatorSha256);
  assert.ok(results.every(r => r.proof === proof));
  assert.ok(!JSON.stringify(results).includes(operatorSha256));
  assert.ok((await h.post("start")).ok);
  h.wake();
  delete h.env.CROWD_GRANT;
  assert.ok((await read()).every(r => !r.empty && r.alarm > 0 && r.state === "used"));
});

test("contract: a late media closure can still be verified by the last guard pass", async t => {
  const config = { ...plan, machines: 2, players: 4, publishers: 2 };
  const h = host(t, config);
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan: config, fixtures: true,
    media: { scenario: "phase-b", continuous: true, unit: want } });
  assert.ok((await h.post("start")).ok);
  await h.post("stop");
  h.remaining.sessions = 1;
  for (const delay of [0, 1000, 2000]) {
    h.advance(delay);
    await h.cleanup();
  }
  assert.equal(h.guardDue(), plan.opens + 92000);
  h.wake();
  h.advance(60000);
  await h.cleanup();
  assert.equal(h.guardState().attempts, 3);
  for (const due of [92000, 101000]) {
    h.advance(plan.opens + due - Date.now());
    await h.cleanup();
  }
  assert.equal(h.guardState().attempts, 5);
  assert.equal(h.guardDue(), plan.opens + 110000);
  h.advance(9000);
  h.remaining.sessions = 0;
  await h.cleanup();
  assert.equal((await h.alerts(plan.run)).confirmedMs, Date.now());
});

test("regression: one lost cleanup reply after the resources clear does not strand the run", async t => {
  const config = { ...plan, machines: 2, players: 4, publishers: 2 };
  const h = host(t, config);
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan: config, fixtures: true,
    media: { scenario: "phase-b", continuous: true, unit: want } });
  assert.ok((await h.post("start")).ok);
  await h.post("stop");
  const service = h.env.CROWD_CLEANUP, release = service.release;
  h.remaining.sessions = 1;
  let lost = 0;
  for (let pass = 0; pass < 6 && !h.guardState().confirmedMs; pass++) {
    h.advance(h.guardDue() - Date.now());
    // The registry's eighth and last provider read starts 85 seconds after the fence.
    if (Date.now() >= plan.opens + 87000) h.remaining.sessions = 0;
    service.release = h.remaining.sessions || lost ? release :
      async run => { lost++; await release(run); throw new Error("reply lost"); };
    await h.cleanup();
  }
  assert.equal(lost, 1);
  assert.deepEqual((await h.result()).cleanup, { attempts: 5, confirmedMs: plan.opens + 101000 });
});

test("rule: the protocol guard leaves three passes after the longest socket seat and blocks 32 seconds after the last", async t => {
  const config = { ...plan, machines: 2, players: 4, publishers: 0 };
  const h = host(t, config);
  h.env.CROWD_RUN = config.run;
  h.env.CROWD_GENERATORS = "2";
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan: config, fixtures: true });
  assert.ok((await h.post("start")).ok);
  await h.post("stop");
  h.remaining.machines = 1;
  const passes = [];
  while (h.guardState().attempts < 6) {
    h.advance(h.guardDue() - Date.now());
    await h.cleanup();
    passes.push(Date.now() - plan.opens);
  }
  assert.deepEqual(passes, [0, 1000, 3000, 57000, 66000, 75000]);
  assert.equal((await h.alerts(plan.run)).cleanupBlocked, false);
  h.advance(32000);
  assert.equal((await h.alerts(plan.run)).cleanupBlocked, true);
});

test("rule: a stale run receipt never frees a namespace and cleanup retries are bounded", async t => {
  const h = host(t);
  await h.post("start");
  await h.post("stop");
  const service = h.env.CROWD_CLEANUP, release = service.release;
  service.release = async run => ({ ...await release(run), run: "b".repeat(32) });
  for (let i = 0; i < 8; i++) { await h.cleanup(); h.advance(32000); }
  assert.equal(h.calls.length, 6);
  assert.equal((await h.alerts(plan.run)).cleanupBlocked, true);
  assert.equal(h.guardState().confirmedMs, null);
  h.configure({ ...plan, run: "b".repeat(32), opens: Date.now(), startBefore: Date.now() + 10000 });
  assert.equal((await h.post("start")).status, 404);
});

test("rule: a hung adapter cannot block retries or apply a late receipt", async t => {
  const h = host(t), late = Promise.withResolvers(), service = h.env.CROWD_CLEANUP;
  await h.post("start");
  await h.post("stop");
  const release = service.release;
  service.release = () => late.promise;
  await h.cleanup();
  assert.equal(h.guardDue(), plan.opens + 1000);
  late.resolve(await release(plan.run));
  await Promise.resolve();
  assert.equal(h.guardState().confirmedMs, null);
  service.release = release;
  h.advance(1000);
  h.wake();
  await h.cleanup();
  assert.equal(h.guardState().attempts, 2);
  assert.equal(h.guardState().confirmedMs, Date.now());
});

test("rule: manual recovery verifies a fresh readback without reissuing cleanup or approving the failed case", async t => {
  const h = host(t), service = h.env.CROWD_CLEANUP;
  const verify = () => h.env.CROWD_GUARD.getByName("guard").reconcile(plan.run);
  let checks = 0;
  service.verify = async (run, challenge) => ({ run, challenge: ++checks === 1 ? "old" : challenge,
    at: Date.now(), fenced: true, remaining: h.remaining });
  await h.post("start");
  await h.post("stop");
  assert.equal((await h.post("reconcile")).status, 404);
  assert.equal(await verify(), false);
  assert.equal(checks, 0);
  h.remaining.sessions = 1;
  for (let i = 0; i < 6; i++) { await h.cleanup(); h.advance(32000); }
  h.remaining.sessions = 0;
  assert.equal(await verify(), false, "stale answer");
  h.wake();
  assert.equal(await verify(), false, "rate limit survives restart");
  assert.equal(checks, 1);
  h.advance(60000);
  h.remaining.machines = 1;
  assert.equal(await verify(), false);
  h.advance(60000);
  h.remaining.machines = 0;
  assert.ok(await verify());
  assert.equal(h.calls.length, 6);
  assert.equal((await h.alerts(plan.run)).recoveredMs, Date.now());
  assert.equal((await h.result()).cleanup.confirmedMs, null);
  assert.equal(await verify(), false);
  h.configure({ ...plan, run: "b".repeat(32), opens: Date.now(), startBefore: Date.now() + 10000 });
  assert.equal((await h.post("start")).status, 200);
});

test("rule: a private cumulative observation fences leases, late packets and lost cost supervision", async t => {
  const h = host(t, plan, false);
  await h.post("start");
  assert.equal((await h.post("observe")).status, 404);
  assert.equal(await h.reserve(ask(0)), null);
  assert.equal(await h.observe({ at: plan.opens + 1 }), false);
  assert.equal(await h.observe({ startMs: plan.opens - 1 }), false);
  assert.ok(await h.observe({ spentMicros: 10 }));
  h.advance(10000);
  assert.equal(await h.observe({ at: plan.opens }), false);
  assert.equal((await h.reserve(ask(0))).until, plan.opens + 15000);
  h.wake();
  h.advance(5000);
  await h.alarm();
  assert.equal(await h.observe({}), false);
  assert.equal(await h.reserve(ask(1)), null);
  assert.ok(h.stored().reason);
});

test("contract: budget alerts are guard-owned and persist after controller and grant loss", async t => {
  const h = host(t, { ...plan, limit: { ...plan.limit, micros: 30000000 } });
  await h.post("start");
  assert.equal((await h.post("alerts")).status, 404);
  assert.equal(await h.alerts("0".repeat(32)), null);
  h.advance(1);
  assert.ok(await h.observe({ spentMicros: 10000000, tailMicros: 15000000 }));
  h.advance(1);
  assert.ok(await h.observe({ spentMicros: 11000000, tailMicros: 0 }));
  h.loseCampaign();
  h.wake();
  delete h.env.CROWD_GRANT;
  const alert = await h.alerts(plan.run);
  assert.equal(alert.forecastExceeded, true);
  assert.equal(alert.review25, true);
  assert.equal(alert.peakMicros, 25000000);
  assert.equal(alert.cleanupPending, false);
  h.advance(30000);
  assert.equal((await h.alerts(plan.run)).cleanupPending, true);
  await h.cleanup();
  assert.equal((await h.alerts(plan.run)).cleanupPending, false);
});

test("regression: one early cost packet waits for both clocks without changing its time or being redelivered", async t => {
  const h = host(t);
  await h.post("start");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const guard = h.env.CROWD_GUARD.getByName("guard"), cost = guard.cost.bind(guard);
  let writes = 0;
  guard.cost = (...args) => {
    writes++;
    h.advance(-3);
    return cost(...args);
  };
  const tick = async ms => {
    h.advance(ms);
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
  h.advance(2000);
  const at = Date.now() + 5;
  const pending = h.observe({ at, spentMicros: 10, tailMicros: 4 });
  await tick(0);
  assert.equal(writes, 0);
  assert.equal(h.stored().monitor.samples, 1);
  await tick(5);
  assert.equal(writes, 1);
  assert.equal(h.guardState().lastCostMs, plan.opens);
  await tick(3);
  assert.equal(await pending, true);
  h.wake();
  assert.equal(h.stored().monitor.at, at);
  assert.equal(h.stored().monitor.samples, 2);
  assert.equal(h.guardState().lastCostMs, at);
  assert.equal(h.guardState().lastCostRecordedMs, at);
  assert.equal(await h.observe({ at }), false);
  assert.equal(writes, 1);
});

test("rule: an early reading cannot cross the previous cost deadline or revive an expired guard", async t => {
  const h = host(t);
  await h.post("start");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  assert.equal(await h.observe({ at: Date.now() + 101 }), false);
  h.advance(14999);
  const pending = h.observe({ at: Date.now() + 1, spentMicros: 1 });
  await new Promise(resolve => setImmediate(resolve));
  h.advance(1);
  t.mock.timers.tick(1);
  assert.equal(await pending, false);
  assert.equal(h.stored().reason, "meter-lost");
  assert.equal(h.guardState().lastCostMs, plan.opens);
  assert.equal(await h.env.CROWD_GUARD.getByName("guard").cost(plan.run, Date.now(), 1, 0), false);
});

for (const late of ["request", "reply"]) test("regression: a delayed heartbeat " + late +
    " cannot starve a live generator renewal", async t => {
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0)), local = meter(lease);
  const guard = h.env.CROWD_GUARD.getByName("guard"), arm = guard.arm.bind(guard);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const tick = async ms => {
    h.advance(ms);
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
  let writes = 0;
  guard.arm = async (...args) => {
    if (++writes === 2) return arm(...args);
    const wait = new Promise(resolve => setTimeout(resolve, 5707));
    if (late === "request") await wait;
    const until = await arm(...args);
    if (late === "reply") await wait;
    return until;
  };
  // Series 40 window 159. The generator needed its renewal while the
  // protocol heartbeat was waiting for the watchdog's response.
  await tick(4300);
  const beat = h.env.CROWD_CONTROLLER.getByName("campaign").command(plan.run, "heartbeat");
  await tick(0);
  await tick(1700);
  const renew = h.reserve({ ...local.retire(), want, lagMs: 1 });
  await tick(0);
  const early = h.stored().slots[0]?.serial;
  await tick(4007);
  const reply = await beat, next = await renew;
  assert.equal(h.stored().reason, null);
  assert.equal(writes, 2);
  assert.equal(reply.heartbeatUntil, plan.opens + 34300);
  assert.equal(reply.heartbeatUntil, h.guardDue());
  assert.equal(early, lease.serial + 1);
  assert.equal(next.issued, lease.issued + 6000);
  assert.equal(reply.monitor.heartbeatCopies, 1);
});

test("rule: a copied guard arm cannot lengthen a shortened expiry or overtake a later arm", async t => {
  const h = host(t);
  await h.post("start");
  const guard = h.env.CROWD_GUARD.getByName("guard");
  h.advance(2000);
  const issued = Date.now() + 30, shortened = Date.now() + 30000;
  const copy = () => guard.arm(plan.run, issued + 30000, true, issued);
  assert.equal(await copy(), shortened);
  h.advance(1000);
  h.wake();
  assert.equal(await h.env.CROWD_GUARD.getByName("guard").arm(plan.run, issued + 30000, true, issued), shortened);
  assert.equal(h.guardDue(), shortened);
  assert.ok(await guard.arm(plan.run, Date.now() + 30000, true, Date.now()));
  assert.equal(await copy(), false);
  await h.post("stop");
  assert.equal(await copy(), false);
});

test("rule: two missing arm replies still stop within the original deadline", async t => {
  const h = host(t);
  await h.post("start");
  h.advance(2000);
  const previous = await (await h.post("heartbeat")).json();
  assert.equal(previous.heartbeatUntil, h.guardDue());
  assert.equal(previous.monitor.heartbeatCopies, undefined);
  const guard = h.env.CROWD_GUARD.getByName("guard");
  let writes = 0;
  guard.arm = () => { writes++; return new Promise(() => {}); };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  h.advance(2000);
  const pending = h.env.CROWD_CONTROLLER.getByName("campaign").command(plan.run, "heartbeat");
  await new Promise(resolve => setImmediate(resolve));
  h.advance(1000);
  t.mock.timers.tick(1000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.stored().heartbeatUntil, previous.heartbeatUntil);
  h.advance(2500);
  t.mock.timers.tick(2500);
  const result = await pending;
  assert.equal(result.reason, "emergency");
  assert.equal(result.heartbeatUntil, previous.heartbeatUntil);
  assert.equal(result.stopped, Date.now());
  assert.equal(writes, 2);
  assert.equal(result.monitor.heartbeatCopies, 1);
  assert.equal(await h.reserve(ask(0)), null);
});

test("contract: duplicate operator calls acknowledge one cost window and arm once across a wake", async t => {
  const h = host(t);
  await h.post("start");
  h.advance(2000);
  const reading = { at: Date.now(), spentMicros: 23, tailMicros: 14 };
  assert.equal(await h.observe(reading), true);
  const beat = () => h.env.CROWD_CONTROLLER.getByName("campaign").command(plan.run, "heartbeat", reading.at);
  const initial = await beat(), saved = h.guardState();
  assert.equal(initial.heartbeatUntil, reading.at + 30000);
  assert.deepEqual([initial.since, (await h.alerts(plan.run)).since], [plan.opens, plan.opens]);
  h.wake();
  h.advance(1000);
  assert.equal(await h.observe({ ...reading }), true);
  for (const bad of [{ startMs: plan.opens - 1 }, { spentMicros: 24 }, { tailMicros: 13 }])
    assert.equal(await h.observe({ ...reading, ...bad }), false);
  // Only the time each object started shows that it was a new one that answered.
  assert.deepEqual(await beat(), { ...initial, since: reading.at });
  assert.equal((await h.alerts(plan.run)).since, reading.at);
  assert.equal(h.stored().monitor.samples, 2);
  assert.deepEqual(h.guardState(), saved);
  h.advance(2500);
  assert.equal(await h.observe(reading), false);
  assert.ok(await h.observe({ spentMicros: 24 }));
  assert.equal(await beat(), null);
  assert.equal(h.guardDue(), initial.heartbeatUntil);
});

test("rule: a cost reading and heartbeat sent again around a newer pair record and renew once in any order", async t => {
  // The operations service asks a silent controller again. A send that was stuck still arrives, after later ones.
  // Each step is sent only once the one before it is answered, so first arrivals keep their order.
  const orders = [];
  function extend(order) {
    const seen = new Set(order).size;
    if (order.length === 8) return orders.push(order);
    if (seen < 4) extend([...order, seen]);
    for (let step = 0; step < seen; step++) if (order.filter(s => s === step).length === 1) extend([...order, step]);
  }
  extend([]);
  assert.equal(orders.length, 105);
  for (const order of orders) {
    const h = host(t);
    await h.post("start");
    const guard = h.env.CROWD_GUARD.getByName("guard"), cost = t.mock.method(guard, "cost"), arm = t.mock.method(guard, "arm");
    const beat = at => h.env.CROWD_CONTROLLER.getByName("campaign").command(plan.run, "heartbeat", at);
    const readings = [23, 24].map(spentMicros => ({ at: 0, spentMicros, tailMicros: 14 }));
    for (const [i, step] of order.entries()) {
      const reading = readings[step >> 1], renewal = step & 1, first = order.indexOf(step) === i;
      if (first && !renewal) {
        h.advance(2000);
        reading.at = Date.now();
      }
      const before = structuredClone([h.stored(), h.guardState(), h.guardDue()]);
      const answer = await (renewal ? beat(reading.at) : h.observe(reading));
      const newest = step > 1 || !order.slice(0, i).includes(2);
      assert.equal(!!answer, first || newest, order + " at " + i);
      if (!first) assert.deepEqual([h.stored(), h.guardState(), h.guardDue()], before, order + " at " + i);
    }
    const { monitor, heartbeatUntil } = h.stored();
    assert.deepEqual([cost.mock.callCount(), arm.mock.callCount(), monitor.samples, monitor.spentMicros, heartbeatUntil],
      [2, 2, 3, 24, readings[1].at + 30000]);
    t.mock.restoreAll();
  }
});

test("regression: a cost reading whose request or reply stalls is recorded once through one identical second write", async t => {
  // Series 40 lost a heartbeat whose request reached the guard late. A copy that only read the guard could
  // not have saved a cost reading from the same stall.
  for (const late of ["request", "reply"]) {
    const h = host(t);
    await h.post("start");
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const guard = h.env.CROWD_GUARD.getByName("guard"), cost = guard.cost.bind(guard), sends = [];
    // Calls on one stub keep their order, so the second write needs a stub of its own.
    let stubs = 0;
    h.env.CROWD_GUARD = { getByName() { stubs++; return guard; } };
    const run = async ([, ...args]) => {
      h.advance(17);
      return cost(plan.run, ...args);
    };
    guard.cost = async (...args) => {
      sends.push(args);
      if (sends.length === 2) return run(args);
      if (late === "reply") await run(args);
      return new Promise(() => {});
    };
    h.advance(10);
    const at = Date.now(), pending = h.observe({ spentMicros: 2, tailMicros: 3 });
    const tick = async ms => {
      h.advance(ms);
      t.mock.timers.tick(ms);
      await new Promise(resolve => setImmediate(resolve));
    };
    await tick(0);
    await tick(999);
    assert.equal(sends.length, 1);
    await tick(1);
    assert.equal(await pending, true);
    assert.deepEqual(sends[1], sends[0]);
    assert.equal(stubs, 2);
    const m = h.stored().monitor, saved = structuredClone(h.guardState());
    assert.deepEqual([m.samples, m.costCopies, saved.lastCostMs, saved.lastSpentMicros, saved.lastTailMicros], [2, 1, at, 2, 3]);
    // The guard keeps the time of the one write it made. The late request finds it and changes nothing.
    assert.equal(saved.lastCostRecordedMs, at + (late === "reply" ? 17 : 1017));
    assert.equal(await run(sends[0]), true);
    for (const args of [[at, 3, 2], [at, 2, 4], [at - 1, 2, 3]]) assert.equal(await run([, ...args]), false);
    assert.equal(await cost("b".repeat(32), at, 2, 3), false);
    assert.deepEqual(h.guardState(), saved);
    guard.cost = cost;
    assert.ok(await h.observe({ spentMicros: 4 }));
    assert.equal(await run(sends[0]), false);
    assert.equal(h.guardState().lastSpentMicros, 4);
    await h.post("stop");
    assert.equal(await run([, h.guardState().lastCostMs, 4, 0]), false);
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

test("rule: two unanswered cost writes cannot use the prior guard receipt or extend the cost deadline", async t => {
  const h = host(t);
  await h.post("start");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const guard = h.env.CROWD_GUARD.getByName("guard");
  let sends = 0;
  guard.cost = () => { sends++; return new Promise(() => {}); };
  h.advance(10);
  const pending = h.observe({});
  for (const ms of [0, 1000, 2000]) {
    h.advance(ms);
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(await pending, false);
  assert.equal(h.stored().reason, "emergency");
  assert.deepEqual([sends, h.stored().monitor.costCopies], [2, 1]);
  assert.equal(await h.reserve(ask(0)), null);
});

test("rule: losing the guard receipt while recording a reading ends future spend authority", async t => {
  const h = host(t);
  await h.post("start");
  const guard = h.env.CROWD_GUARD.getByName("guard"), cost = guard.cost.bind(guard);
  guard.cost = async (...args) => { await cost(...args); throw new Error("lost receipt"); };
  h.advance(10);
  assert.equal(await h.observe({ spentMicros: 1 }), false);
  h.wake();
  assert.equal(await h.reserve(ask(0)), null);
  assert.equal(h.stored().reason, "emergency");
  assert.equal((await h.alerts(plan.run)).cause, "stopped");
});

// Model only the remote call's clock, leaving observations and the operator alone.
function lagGuard(h, ms) {
  const guard = h.env.CROWD_GUARD.getByName("guard"), arm = guard.arm;
  guard.arm = async function (...args) {
    h.advance(-ms);
    try { return await arm.apply(this, args); }
    finally { h.advance(ms); }
  };
}

test("regression: a guard one millisecond behind cannot cancel a healthy heartbeat or extend it past either clock", async t => {
  const h = host(t);
  assert.equal((await h.post("start")).status, 200);
  lagGuard(h, 1);
  h.advance(2000);
  const next = await (await h.post("heartbeat")).json();
  assert.equal(next.reason, null);
  assert.equal(next.heartbeatUntil, h.guardDue());
  assert.equal(next.heartbeatUntil, Date.now() + 29999);
  h.wake();
  assert.equal(h.stored().heartbeatUntil, h.guardState().until);
  assert.ok(await h.observe());
  assert.ok(await h.reserve(ask(0)));
});

test("rule: start and renewal require a live guard expiry bounded by both clocks and the plan", async t => {
  const h = host(t, plan, false), guard = h.env.CROWD_GUARD.getByName("guard");
  h.advance(2000);
  const issued = Date.now();
  assert.equal(await guard.arm(plan.run, issued + 30001, false, issued), false);
  assert.equal(await guard.arm(plan.run, issued + 30101, false, issued + 101), false);
  assert.equal(h.guardState(), undefined);
  lagGuard(h, 100);
  const first = await (await h.post("start")).json();
  assert.equal(first.heartbeatUntil, issued + 29900);
  assert.equal(h.guardDue(), first.heartbeatUntil);
  assert.ok(await h.observe({ startMs: issued }));
  h.advance(2000);
  guard.arm = () => Date.now() + 30001;
  assert.equal((await (await h.post("heartbeat")).json()).reason, "emergency");
  assert.equal(await h.reserve(ask(0)), null);
});

test("rule: independent cost alarm survives wake while operator heartbeat continues", async t => {
  const h = host(t);
  await h.post("start");
  h.advance(12000);
  await h.post("heartbeat");
  h.wake();
  h.advance(3000);
  await h.alarm();
  assert.equal(h.stored().reason, "meter-lost");
  await h.cleanup();
  assert.equal((await h.result()).cleanup.confirmedMs, Date.now());
});

test("contract: observed cost and unbilled tail can drain a healthy run before the next slice", async t => {
  const h = host(t);
  await h.post("start");
  const lease = await h.reserve(ask(0));
  h.advance(1000);
  assert.ok(await h.observe({ spentMicros: 2950000, tailMicros: 30000 }));
  assert.equal(await h.reserve(ask(1)), null);
  assert.equal(h.stored().phase, "drain");
  h.wake();
  await h.reserve({ ...meter(lease).retire(), lagMs: 0 });
  await h.cleanup();
  const result = await h.result();
  assert.equal(result.reason, "drained");
  assert.deepEqual(result.monitor, { samples: 2, at: plan.opens + 1000, maxGapMs: 1000, spentMicros: 2950000,
    tailMicros: 30000, mode: "cost", drainAt: plan.opens + 1000 });
});

test("rule: nearing the deadline starts an irreversible drain before outstanding leases expire", async t => {
  const h = host(t, { ...plan, startBefore: 101000, deadline: 116000 });
  await h.post("start");
  const lease = await h.reserve(ask(0));
  assert.equal(h.due(), 106000);
  h.advance(6000);
  await h.alarm();
  await h.post("gather");
  assert.equal(h.stored().phase, "drain");
  await h.reserve({ ...meter(lease).retire(), lagMs: 0 });
  assert.equal((await h.result()).monitor.mode, "deadline");
});

test("rule: provider overrun and counter reset each stop the campaign", async t => {
  for (const [value, reason] of [[3000001, "provider-budget"], [0, "invalid-spend"]])
    await t.test(reason, async child => {
      const h = host(child, plan, false);
      await h.post("start");
      await h.observe({ spentMicros: 5 });
      h.advance(1);
      await h.observe({ spentMicros: value });
      assert.equal(h.stored().reason, reason);
    });
});

test("contract: guard coordinates independent cleanup after campaign loss and checks all providers again", async t => {
  const h = host(t);
  const calls = new Set(), run = plan.run;
  let tracks = 1, machines = 2, leaked = true, reads = 0;
  const env = { SITE_ORIGIN: origin, ENVIRONMENT: "crowd-staging", CROWD_GUARD: h.env.CROWD_GUARD,
    CROWD_MACHINES: {
      fence(id) { assert.equal(id, run); machines = 0; return this.status(id); },
      status(id) { return { run: id, fenced: true, machines }; }
    },
    CROWD_MEDIA: {
      fence() { throw new Error("provider unavailable"); },
      status(id) { return { run: id, fenced: true, sessions: 0, tracks }; }
    },
    CROWD_ROOMS: { getByName(name) { return {
      stopFixtures(id) { calls.add(name); return this.fixtureCounts(id); },
      fixtureCounts(id) { reads++; return { run: id, fenced: true, players: 0,
        sockets: leaked && name.endsWith(":32") ? 1 : 0 }; }
    }; } }
  };
  const cleanup = h.env.CROWD_CLEANUP = new CrowdCleanup({}, env);
  await h.post("start");
  assert.ok(await h.reserve(ask(1)));
  assert.equal(await cleanup.release(run), null);
  assert.equal(calls.size, 0);
  await h.post("stop");
  h.loseCampaign();
  await h.cleanup();
  assert.equal(machines, 0);
  assert.equal(calls.size, 32);
  assert.ok(calls.has("fixtures:" + run + ":32"));
  assert.equal(h.guardState().confirmedMs, null);
  env.CROWD_MEDIA.fence = env.CROWD_MEDIA.status;
  leaked = false;
  assert.equal(await cleanup.release(run), null, "lease is still outstanding");
  h.advance(10000);
  leaked = true;
  assert.equal(await cleanup.release(run), null, "one Room has a socket");
  leaked = false;
  await h.cleanup();
  assert.equal(h.guardState().confirmedMs, null, "one track remains");
  tracks = 0;
  h.advance(2000);
  await h.cleanup();
  assert.equal(h.guardState().confirmedMs, Date.now());
  calls.clear();
  reads = 0;
  const challenge = crypto.randomUUID();
  assert.equal((await cleanup.verify(run, challenge)).challenge, challenge);
  assert.equal(calls.size, 0);
  assert.equal(reads, 32);
  assert.equal(await cleanup.release("b".repeat(32)), null);
  env.ROOM = {};
  assert.equal(await cleanup.release(run), null);
});

test("rule: venue evidence must cover one enabled Room, one wake and complete motion counters", async t => {
  let at = 10000;
  t.mock.method(Date, "now", () => at);
  const active = { ok: true, venue: "timechain-sphere", home: 0, capacity: 200, connected: 198, held: 1,
    occupied: 200, doors: 2, locks: 1, since: 100, draining: false,
    wire: { sends: 900, sentBytes: 75000, failed: 0, welcome: 200, welcomeBytes: 10000,
      legacy: 0, legacyBytes: 0, roster: 200, rosterBytes: 5000, site: 0, siteBytes: 0,
      voice: 0, voiceBytes: 0, extra: "secret" },
    venueMotion: { ticks: 100, receivers: 500, rows: 8000, deferred: 10, failures: 0, bytes: 60000, key: "secret" } };
  const env = { ENVIRONMENT: "staging", DESTINATION_ADMISSION: "1", DESTINATION_CAPACITY: "200",
    DESTINATION_SPHERE: "1", MOVEMENT_HOST: "partitioned", ROOM: { getByName(name) {
      assert.equal(name, active.venue);
      return { islandOperations: () => ({ ...active, at }) };
    } } };
  for (const change of [{ DESTINATION_CAPACITY: "0200" }, { DESTINATION_CAPACITY: "1001" },
    { DESTINATION_SPHERE: "0" }, { MOVEMENT_HOST: "drain" }, { ENVIRONMENT: "production" }])
    assert.throws(() => venueWindow({ ...env, ...change }, plan.run, active.venue), /enabled/i);
  assert.throws(() => venueWindow(env, plan.run, "island:1"), /enabled/i);
  const observe = venueWindow(env, plan.run, active.venue);
  await observe();
  at += 1000;
  active.venueMotion.rows += 300;
  active.wire.sends += 20;
  active.wire.sentBytes += 5000;
  active.wire.voice += 20;
  active.wire.voiceBytes += 5000;
  active.connected = 190;
  const row = await observe();
  assert.equal(row.rows, 300);
  assert.equal(row.wire.voiceBytes, 5000);
  assert.equal(row.wire.sends, 20);
  assert.equal(row.wire.welcome, 0);
  assert.equal(row.samples, 2);
  assert.equal(row.maxGapMs, 1000);
  assert.equal(row.peakConnected, 198);
  assert.doesNotMatch(JSON.stringify(row), /secret/);
  const regressed = venueWindow(env, plan.run, active.venue);
  await regressed();
  at += 1000;
  active.wire.voice--;
  await assert.rejects(regressed(), /reset/);
  active.wire.voice++;
  active.since = at++;
  await assert.rejects(observe(), /reset/);
  await assert.rejects(observe(), /unavailable/);
});

test("contract: only a fenced, empty directory and two complete physical and motion scans confirm drain", async () => {
  const homes = Array.from({ length: 32 }, (_, i) => ({ home: i + 1, seats: 0 }));
  const owners = homes.map(({ home }) => ({ owner: home, seats: 0, active: 0, held: 0, pending: 0, returning: 0 }));
  const empty = { sockets: 0, connected: 0, held: 0, reserved: 0, pending: 0, joining: 0,
    releasing: 0, upgrading: 0, cleanup: 0, busy: 0 };
  let reads = 0, leak = 1;
  const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "drain",
    MOVEMENT_CONTROL: { command: ({ op }) => op === "socketCounts" ? { ok: true, homes, total: 0 } :
      { ok: true, owners, balancing: { enabled: true, repairs: 0 } } },
    ROOM: { getByName: name => ({ islandOperations() {
      reads++;
      if (!name.startsWith("island:")) return { ...empty, ok: true, at: Date.now(),
        home: 0, venue: name, draining: true, pending: leak, occupied: 0, doors: 0, locks: 0 };
      const home = Number(name.slice(7));
      return { ok: true, at: Date.now(), home, draining: true, ...empty, held: home === 32 ? leak : 0 };
    } }) },
    MOTION_CONTROL: { drained: () => ({ ok: true, active: false, incoming: 0, outgoing: 0 }) }
  };
  assert.equal(await islandDrain({ ...env, ENVIRONMENT: "production" }, plan.run), null);
  assert.equal(await islandDrain({ ...env, MOVEMENT_HOST: "partitioned" }, plan.run), null);
  homes[0].home = 2;
  assert.equal(await islandDrain(env, plan.run), null);
  assert.equal(reads, 0);
  homes[0].home = 1;
  assert.equal(await islandDrain(env, plan.run), null);
  leak = 0;
  reads = 0;
  const result = await islandDrain(env, plan.run);
  assert.equal(reads, 64);
  assert.equal(result.passes, 2);
  assert.equal(result.homes, 32);
  assert.equal(result.runId, plan.run);
  assert.ok(result.confirmedMs >= result.firstMs + 1000);
  // More than one simulation owner per home. No extra Room exists.
  for (let n = 33; n <= 48; n++) owners.push({ ...owners[0], owner: n });
  env.MOVEMENT_OWNER_LIMIT = "48";
  let motion = 0;
  env.MOTION_CONTROL.drained = owner => {
    motion++;
    return { ok: true, active: false, incoming: 0, outgoing: owner === 48 ? leak : 0 };
  };
  leak = 1;
  assert.equal(await islandDrain(env, plan.run), null);
  leak = motion = 0;
  const all = { ...env, DESTINATION_ADMISSION: "1", DESTINATION_SPHERE: "1", DESTINATION_STUDIO: "1" };
  const some = { ...all, MOVEMENT_HOST: "partitioned", DESTINATION_DRAIN: "dsb-studio, timechain-sphere" };
  for (const invalid of ["arcade", "dsb-studio,dsb-studio", "", "island:3"])
    assert.equal(await venueDrain({ ...some, DESTINATION_DRAIN: invalid }, plan.run), null);
  leak = 1;
  assert.equal(await venueDrain(some, plan.run), null);
  leak = 0;
  reads = 0;
  const [global, selective] = await Promise.all([islandDrain(all, plan.run), venueDrain(some, plan.run)]);
  assert.equal(reads, 74);
  assert.equal(motion, 96);
  assert.deepEqual(global.venues, ["emberden-aquarium", "timechain-sphere", "dsb-studio"]);
  assert.equal(selective.homes, 0);
  assert.deepEqual(selective.venues, ["dsb-studio", "timechain-sphere"]);
});

test("contract: leased synthetic WebRTC uses no microphone, charges before negotiation and closes on retirement", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const h = host(t);
  await h.post("start");
  const first = await h.reserve(ask(0)), meter = watchLease(first);
  t.after(() => meter.cancel());
  let closed = 0, peers = 0, oscillator, sent, ended;
  const wires = [], track = () => ({ kind: "audio", readyState: "live", stop() { this.readyState = "ended"; } });
  const node = () => ({ connect(n) { return n; }, disconnect() {} });
  const browser = {
    Audio: class {
      async play() { assert.ok(this.srcObject && this.muted); }
      pause() { assert.ok(this.muted); }
    },
    MediaStream: class {},
    AudioContext: class {
      sampleRate = 48000;
      currentTime = 0;
      async resume() {}
      async close() { closed++; }
      createOscillator() { return oscillator = { ...node(), frequency: {}, start() {}, stop(t) { ended = t; } }; }
      createGain() { return { ...node(), gain: {} }; }
      createMediaStreamDestination() { return { ...node(), stream: { getAudioTracks: () => [sent = track()] } }; }
      createMediaStreamSource() { return node(); }
      createAnalyser() { return { ...node(), frequencyBinCount: 4096, getFloatFrequencyData(b) {
        b.fill(-Infinity);
        b[55] = -12;
      } }; }
    },
    RTCPeerConnection: class {
      iceGatheringState = "complete";
      constructor() { peers++; }
      addTransceiver(source, opts) {
        const t = { source, ...opts };
        wires.push(t);
        return t;
      }
      async createOffer() { return { sdp: "test-offer" }; }
      async setLocalDescription(offer) { this.localDescription = offer; }
      async setRemoteDescription() {
        for (const transceiver of wires) if (transceiver.direction === "recvonly")
          this.ontrack({ transceiver, track: track() });
      }
      close() { peers--; }
    }
  };
  for (const [key, stub] of Object.entries(browser)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    globalThis[key] = stub;
    t.after(() => { if (prior) Object.defineProperty(globalThis, key, prior); else delete globalThis[key]; });
  }
  const releases = [], reserve = { frames: 1, bytes: 2048, micros: 100 };
  const broker = { environment: "crowd-staging", answer: q => ({ ...q, sdp: "test-answer" }),
    close: key => releases.push(key) };
  const request = { publish: true, listen: [1], reserve, broker };
  for (const fields of [{ broker: { ...broker, environment: "production" } }, { listen: [0] },
    { pilot: true }, { pilot: "false" },
    { reserve: want, listen: [200] }, { reserve: { ...reserve, micros: 999999 } }])
    assert.equal(await fixtureMedia(first, meter, 0, { ...request, ...fields }), null);
  assert.equal(peers, 0);
  const call = await fixtureMedia(first, meter, 0, request);
  assert.equal(oscillator.frequency.value, 300);
  assert.equal(ended, 10);
  assert.equal(sent.enabled, false);
  assert.ok(call.speak(true));
  assert.deepEqual(call.sample(), { expected: 1, received: 1, matching: 1, publishing: true });
  assert.deepEqual(meter.retire().used, reserve);
  await Promise.resolve();
  assert.equal(peers, 0);
  assert.equal(closed, 1);
  assert.equal(sent.readyState, "ended");
  assert.equal(releases[0].serial, first.serial);
  assert.equal(call.speak(true), false);
  const silent = await h.reserve(ask(40)), observer = watchLease(silent);
  t.after(() => observer.cancel());
  assert.equal(await fixtureMedia(silent, observer, 200, request), null);
  broker.answer = q => ({ ...q, serial: first.serial });
  assert.equal(await fixtureMedia(silent, observer, 200, { ...request, publish: false }), null);
  assert.equal(peers, 0);
});

// Exercise the real Worker Room and protocol. The host only supplies Worker
// globals, generated JSON module handling and paired in-memory WebSockets.
let roomModule;
async function loadRoom() {
  if (roomModule) return roomModule;
  const { register } = await import("node:module");
  const loader = `import { readFile } from "node:fs/promises";
    export async function load(url, ctx, next) {
      if (!url.endsWith(".json")) return next(url, ctx);
      return { format: "module", shortCircuit: true, source: "export default " + await readFile(new URL(url), "utf8") };
    }`;
  register("data:text/javascript," + encodeURIComponent(loader));
  roomModule = import("../src/crowd-room.js");
  return roomModule;
}

test("regression: delayed copies of a grouped tick can neither replay movement nor fence a later tick", async t => {
  const { orderedTicks } = await import("../crowd/generator.js");
  let replies = 0, complete, now = 5000;
  t.mock.method(Date, "now", () => now);
  const tick = orderedTicks(plan.run, 0, () => {
    replies++;
    return new Promise(resolve => { complete = resolve; });
  });
  assert.equal(await tick("wrong", 1), null);
  for (const bad of [0, 2, -1, 1.5, undefined]) assert.equal(await tick(plan.run, bad), null);
  const first = tick(plan.run, 1);
  now = 6000;
  const copy = tick(plan.run, 1);
  assert.equal(await tick(plan.run, 2), null);
  assert.equal(replies, 1);
  complete({ sequence: 1 });
  const receipt = await first;
  // The receipt carries when the machine began the ordinal, not when a copy joined it.
  assert.deepEqual(receipt, { sequence: 1, ordinal: 1, at: 5000 });
  assert.equal(await copy, receipt);
  assert.equal(await tick(plan.run, 1), receipt);
  const next = tick(plan.run, 2);
  assert.deepEqual(await tick(plan.run, 1), { run: plan.run, machine: 0, ordinal: 1, stale: true });
  assert.equal(replies, 2);
  complete({ stopped: true, failure: "lease" });
  assert.equal((await next).failure, "lease");
  assert.equal((await tick(plan.run, 2)).failure, "lease");
  assert.equal(replies, 2);
});

test("regression: generator loss distinguishes an unstarted, restarted and fenced machine without exposing state", async () => {
  await loadRoom();
  const { GeneratorMachine } = await import("../crowd/host.js");
  let state;
  const ctx = { id: { name: "generator:1" }, storage: { get: async () => state, put: async (_, v) => { state = v; } } };
  const wake = () => new GeneratorMachine(ctx, { CROWD_RUN: plan.run });
  const stopped = failure => ({ run: plan.run, machine: 1, stopped: true, failure });
  const machine = wake();
  assert.equal(await machine.pulse("wrong"), null);
  assert.equal(await machine.tick("wrong", 1), null);
  assert.deepEqual(await machine.pulse(plan.run), stopped("unstarted"));
  assert.deepEqual(await machine.tick(plan.run, 1), { ...stopped("unstarted"), ordinal: 1 });
  state = "started";
  const restarted = wake();
  assert.deepEqual(await restarted.pulse(plan.run), stopped("restarted"));
  assert.deepEqual(await restarted.tick(plan.run, 2), { ...stopped("restarted"), ordinal: 2 });
  await restarted.fence(plan.run);
  assert.deepEqual(await restarted.pulse(plan.run), stopped("fenced"));
  assert.deepEqual(await restarted.tick(plan.run, 3), { ...stopped("fenced"), ordinal: 3 });
  assert.deepEqual(await wake().pulse(plan.run), stopped("fenced"));
});

test("regression: a refused renewal survives later calls and keeps only bounded command diagnostics", async () => {
  const { observedMovement } = await loadRoom();
  const error = new Error("Network connection lost on private-123");
  const refused = { ok: false, code: "recover" };
  const wrapper = observedMovement({ command(q) {
    if (q.op === "renew") return Promise.resolve(refused);
    if (q.op === "read") return { ok: true, recover: 1234 };
    if (q.op === "admit") throw error;
    return Promise.reject(error);
  } });
  assert.equal(await wrapper.command({ op: "renew" }), refused);
  assert.equal(wrapper.command({ op: "read" }).recover, 1234);
  assert.throws(() => wrapper.command({ op: "admit" }), e => e === error);
  for (const op of ["read-other", "socketRenew", "release", "private-123", "recover"])
    await assert.rejects(wrapper.command({ op }), e => e === error);
  const { rejected, refused: log } = wrapper.diagnostics();
  assert.equal(log.first.op, "renew");
  assert.equal(log.first.code, "recover");
  assert.equal(log.recent[0].recover, true);
  assert.equal(rejected.count, 6);
  assert.equal(rejected.first.source, "call");
  assert.deepEqual(rejected.recent.map(r => r.method), ["release", "other", "recover"]);
  assert.doesNotMatch(JSON.stringify(wrapper.diagnostics()), /private|1234"/);
});

test("regression: each home reports dispatched units and burns unused credit on wake without charging observations", async t => {
  const { limitedMotion } = await loadRoom();
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let queries = 0;
  const storage = { sql: { exec(text, ...values) {
    queries++;
    const rows = db.prepare(text).all(...values);
    return { toArray: () => rows };
  } } };
  const service = { input() { throw new Error("lost reply"); }, pickHome() {}, pickMany() {} };
  const wake = () => limitedMotion(storage, service, { homes: 2, batches: 128, picks: 256 }, 1);
  const live = wake();
  const before = live.used();
  assert.throws(() => live.input(), /lost reply/);
  assert.equal(live.rejections().first.source, "call");
  assert.equal(live.rejections().first.method, "input");
  assert.equal(live.rejections().first.message, "lost reply");
  live.pickHome(1, [2, 2, 3].map(owner => ({ key: { owner } })));
  for (let i = 0; i < 63; i++) live.pickMany();
  const count = queries;
  assert.deepEqual(before, { batches: 0, picks: 0 });
  for (let i = 0; i < 3; i++) assert.deepEqual(live.used(), { batches: 1, picks: 129 });
  assert.equal(queries, count);
  const next = wake();
  assert.deepEqual(next.used(), { batches: 128, picks: 256 });
  assert.throws(() => next.input(), /allowance/);
  assert.throws(() => next.pickMany(), /allowance/);
  assert.equal(next.rejections().first.source, "budget");
  assert.equal(next.rejections().first.method, "input");

  // regression: both homes reported "other" at 100 s without naming the rejected operation.
  const error = Object.assign(new Error("The RPC was canceled: fixture-7 /private/secret abcdef0123456789 " +
    "connection ".repeat(20)), { remote: true, retryable: true });
  service.sync = () => Promise.reject(error);
  const fresh = wake();
  assert.equal(fresh.rejections(), null);
  // workerd rejects then(undefined, onRejected) before the RPC response arrives.
  const response = { value: 1 };
  service.shared = () => ({ then(resolve, reject) {
    assert.equal(typeof resolve, "function");
    return Promise.resolve(response).then(resolve, reject);
  } });
  assert.equal(await fresh.shared(), response);
  assert.equal(fresh.rejections(), null);
  await assert.rejects(fresh.sync(), e => e === error);
  const first = fresh.rejections().first;
  assert.equal(first.method, "sync");
  assert.equal(first.source, "reply");
  assert.equal(first.name, "Error");
  assert.deepEqual([first.remote, first.retryable, first.overloaded, first.disconnected], [true, true, false, false]);
  assert.match(first.message, /^the rpc was canceled/);
  assert.doesNotMatch(first.message, /fixture|secret|abcdef|[0-9]/);
  assert.ok(first.message.length <= 120 && first.at > 0);
  assert.throws(() => fresh.input(), /allowance/);
  // A linked call reaches no method here, so the home charges it from the same balance.
  assert.throws(() => fresh.charge("batches", 1), /allowance/);
  assert.throws(() => fresh.charge("picks", 3), /allowance/);
  assert.deepEqual(fresh.rejections().first, first);
  assert.equal(fresh.rejections().recent[0].source, "budget");
  assert.deepEqual(next.used(), { batches: 128, picks: 256 });
});

test("contract: private generator sockets use real Room admission, body claims, movement, renewal and expiry", async t => {
  const { CrowdRoom } = await loadRoom();
  const { fixtureDriver } = await import("../crowd/driver.js");
  const { generator } = await import("../crowd/generator.js");
  const globals = { Response, WebSocketPair: globalThis.WebSocketPair,
    WebSocketRequestResponsePair: globalThis.WebSocketRequestResponsePair };
  t.after(() => Object.assign(globalThis, globals));
  globalThis.WebSocketRequestResponsePair = (await import("cloudflare:workers")).WebSocketRequestResponsePair;
  globalThis.Response = class extends globals.Response {
    constructor(body, options) {
      if (options?.status !== 101) { super(body, options); return; }
      super(null);
      Object.defineProperty(this, "status", { value: 101 });
      this.webSocket = options.webSocket;
    }
  };
  class Wire extends EventTarget {
    readyState = 1;
    pending = [];
    serializeAttachment(value) { this.stored = structuredClone(value); }
    deserializeAttachment() { return structuredClone(this.stored); }
    send(data) {
      if (this.peer.server) room.webSocketMessage(this.peer, data);
      else if (this.peer.accepted) this.peer.dispatchEvent(new MessageEvent("message", { data }));
      else this.peer.pending.push(data);
    }
    accept() {
      this.accepted = true;
      for (const data of this.pending.splice(0)) this.dispatchEvent(new MessageEvent("message", { data }));
    }
    close() {
      if (this.readyState !== 1) return;
      this.readyState = this.peer.readyState = 3;
      this.peer.dispatchEvent(new Event("close"));
      if (this.peer.server) room.webSocketClose(this.peer, 1000, "", true);
    }
  }
  globalThis.WebSocketPair = class {
    constructor() {
      const client = new Wire(), server = new Wire();
      client.peer = server;
      server.peer = client;
      server.server = true;
      return [client, server];
    }
  };
  const h = host(t), controller = h.env.CROWD_CONTROLLER.getByName("campaign");
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan, fixtures: true });
  await h.post("start");
  let room, alarm, queue = Promise.resolve(), confirmed = Promise.resolve();
  const stored = new Map(), accepted = [];
  const ctx = { id: { name: "fixtures:" + plan.run + ":1" }, setWebSocketAutoResponse() {}, waitUntil() {},
    getWebSocketAutoResponseTimestamp: () => null,
    acceptWebSocket: ws => accepted.push(ws), getWebSockets: () => accepted.filter(ws => ws.readyState === 1),
    blockConcurrencyWhile(fn) { return queue = queue.then(fn); },
    storage: {
      async get(k) { return Array.isArray(k) ? new Map() : structuredClone(stored.get(k)); },
      async put(k, value) { stored.set(k, structuredClone(value)); }, async delete(k) { stored.delete(k); },
      async setAlarm(at) { alarm = at; }, async getAlarm() { return alarm ?? null; }, sync: () => confirmed
    } };
  // The media Worker binds its own private namespace alongside the controller.
  const rooms = { getByName(name) { assert.equal(name, ctx.id.name); return room; } };
  const env = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: origin, CROWD_ROOM_MODE: "isolated",
    CROWD_CONTROLLER: h.env.CROWD_CONTROLLER, CROWD_ROOMS: rooms };
  for (const change of [{ ENVIRONMENT: "staging" }, { ENVIRONMENT: "production" }, { SITE_ORIGIN: "" },
    { DB: {} }, { ROOM: {} }, { REALTIME_SECRET: "x" }, { CROWD_ROOM_MODE: "enabled" }])
    assert.throws(() => new CrowdRoom(ctx, { ...env, ...change }), /Isolated/);
  // Count private dispatches before rejection, including platform events.
  // Calls made inside the Room must not inflate the external RPC total.
  const { CrowdRoom: Entry } = await import("../crowd/room.js");
  const entry = new Entry(ctx, env);
  await queue;
  assert.equal(entry.acceptPlayer, undefined);
  assert.equal((await entry.fetch(new Request(origin))).status, 404);
  const wire = new Wire();
  entry.webSocketMessage(wire, "{}");
  entry.webSocketClose(wire, 1000, "", true);
  entry.webSocketError(wire, new Error());
  await entry.alarm();
  const before = entry.fixtureView(plan.run);
  assert.equal(entry.fixtureCounts(plan.run).sockets, 0);
  assert.equal(await entry.renew({ run: "wrong" }), false);
  assert.equal(await entry.stopFixtures("wrong"), null);
  assert.equal(entry.outsideEvents([]), 0);
  entry.motionReady(0);
  const snapshot = entry.fixtureView(plan.run);
  assert.equal(before.inbound.rpc, 1);
  assert.equal(snapshot.callbacks.motionReady, 1);
  assert.deepEqual(snapshot.inbound, { fixtureView: 2, renew: 1, outsideEvents: 1, duelPose: 0, duelDelivery: 0,
    hubFrame: 0, hubProp: 0, reportIslandCpu: 0, inspectWatch: 0, rpc: 7, propsUpdate: 0,
    fixtureCounts: 1, stopFixtures: 1, fetch: 1, alarm: 1, messages: 1, closes: 1, errors: 1 });
  // Regression: in series 47 home 3 counted both sides of a local duel as
  // inbound RPCs. Exercise the same methods through the binding and directly.
  const pose = t.mock.method(CrowdRoom.prototype, "duelPose");
  entry.duelPose(1, 2, 3);
  const local = pose.mock.calls[0].this;
  pose.mock.restore();
  entry.duelDelivery({ id: 1 }, { id: 2 }, 1, []);
  local.duelPose(1, 2, 3);
  local.duelDelivery({ id: 1 }, { id: 2 }, 1, []);
  const duels = entry.fixtureView(plan.run).inbound;
  assert.deepEqual([duels.duelPose, duels.duelDelivery, duels.rpc - snapshot.inbound.rpc], [1, 1, 3]);
  // regression: in series 31 a home held a status reply for six seconds and no counter said why. A slow
  // confirmation of its writes shows while it is still pending, then leaves its size and its end. So does
  // a long pause between two messages.
  const clock = Date.now;
  let at = clock(), confirm;
  Date.now = () => at;
  confirmed = new Promise(resolve => { confirm = resolve; });
  at += 200;
  entry.webSocketMessage(wire, "{}");
  at += 6200;
  const since = snapshot.gauges.since;
  assert.deepEqual(entry.fixtureView(plan.run).gauges, { since, confirm: 0, confirmSlow: 0, confirmLast: 0,
    confirmAt: 0, confirmPending: 6200, gap: 200, gapSlow: 0, gapLast: 0, gapAt: 0, alarmSets: 0, alarmEarlier: 0 });
  confirm();
  await confirmed;
  entry.webSocketMessage(wire, "{}");
  const settled = { since, confirm: 6200, confirmSlow: 1, confirmLast: 6200, confirmAt: at,
    confirmPending: 0, gap: 6200, gapSlow: 1, gapLast: 6200, gapAt: at, alarmSets: 0, alarmEarlier: 0 };
  assert.deepEqual(entry.fixtureView(plan.run).gauges, settled);
  // The counts are the one read left after a stop fences the home, so they carry the same record.
  const counts = entry.fixtureCounts(plan.run);
  assert.deepEqual([counts.sockets, counts.gauges, counts.outbound], [0, settled, { propsReads: 0, propsSends: 0 }]);
  // regression: a home pulled its alarm earlier about once a second and nothing counted those writes. Every
  // alarm write is counted where it reaches storage, with the ones that moved the alarm ahead of the one in
  // place or set one where there was none.
  const writes = () => { const g = entry.fixtureView(plan.run).gauges; return [alarm, g.alarmSets, g.alarmEarlier]; };
  await ctx.storage.setAlarm(at + 3000);
  await ctx.storage.setAlarm(at + 800);
  await ctx.storage.setAlarm(at + 1600);
  assert.deepEqual(writes(), [at + 1600, 3, 2]);
  // An alarm run that sets none leaves none in place, so the next write is of that kind again.
  await entry.alarm();
  await ctx.storage.setAlarm(at + 5000);
  assert.deepEqual(writes(), [at + 5000, 4, 3]);
  alarm = undefined;
  confirmed = Promise.resolve();
  Date.now = clock;
  // A home's calls to the props room are counted on their way out. Any other room is the binding's own.
  const sent = { propsReads: 0, propsSends: 0 }, reached = [];
  const binding = Entry.counted({ getByName: name => ({ propsUpdate: q => reached.push([name, q]) }),
    idFromName(name) { return this.getByName && name; } }, sent);
  binding.getByName("island-props").propsUpdate({ after: 0 });
  binding.getByName("island-props").propsUpdate({ request: 1 });
  binding.getByName("island:1").propsUpdate({});
  assert.deepEqual([sent, reached.length, binding.idFromName("island:2"), snapshot.outbound],
    [{ propsReads: 1, propsSends: 1 }, 3, "island:2", { propsReads: 0, propsSends: 0 }]);
  const wake = async () => { room = new CrowdRoom(ctx, env); await queue; };
  await wake();
  assert.equal((await room.fetch(new Request(origin + "/fixture", {
    headers: { Upgrade: "websocket", "x-player-id": "1", "x-player-login": "someone" } }))).status, 404);
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const lease = await h.reserve(ask(0)), driver = fixtureDriver(controller, rooms, lease, 1, h.env.CROWD_CONTROLLER);
  t.after(() => driver.stop());
  // regression: every player of a case joins in the first tick, and a home took the joins one at a time,
  // each behind its own ticket and seat checks. The checks of the driver's four lanes now overlap.
  let redeeming = 0, together = 0;
  controller.redeemFixtures = async function (...args) {
    together = Math.max(together, ++redeeming);
    try { return await Object.getPrototypeOf(this).redeemFixtures.apply(this, args); }
    finally { redeeming--; }
  };
  assert.equal(await driver.advance(), true);
  delete controller.redeemFixtures;
  assert.equal(together, 4);
  assert.equal(driver.stats().welcomes, 5);
  assert.equal(alarm, lease.until);
  assert.equal(driver.send(5, "{}"), false);
  assert.ok(driver.send(0, JSON.stringify({ t: "body", name: "fixture-2" })));
  const actor = [...room.players.values()][0];
  assert.equal(actor.body, null);
  assert.ok(driver.send(0, JSON.stringify({ t: "body", name: "fixture-1" })));
  assert.equal(actor.body, "fixture-1");
  assert.equal(actor.contributor, false);
  assert.ok(driver.send(0, JSON.stringify({ t: "pose", x: 3, y: 0, z: 2, yaw: 1 })));
  assert.equal(actor.x, 3);
  h.advance(1000);
  // A slow storage read must not be charged to the browser round or redemption.
  const timing = {}, readAlarm = ctx.storage.getAlarm, renew = room.renew, dispatched = Date.now();
  // A delay before dispatch or after the answer must stay separate from
  // the time spent in the room. Preserve both clocks in the receipt.
  room.renew = async function (...args) {
    h.advance(67);
    t.mock.timers.tick(50); // The caller's first beat ran 17 ms late.
    const reply = await renew.call(this, ...args);
    h.advance(13);
    return reply;
  };
  // The room's writes are confirmed 37 ms after the renewal arrived, and its reply says so.
  confirmed = new Promise(resolve => { confirm = resolve; });
  ctx.storage.getAlarm = async () => { h.advance(37); confirm(); return readAlarm(); };
  assert.equal(await driver.advance(want, 0, undefined, timing), true);
  ctx.storage.getAlarm = readAlarm;
  room.renew = renew;
  assert.deepEqual(timing, { prepareMs: 0, reserveMs: 0, issueMs: 0, roomMs: 117,
    redeemMs: 0, saveMs: 0, alarmMs: 37, mediaMs: 0,
    longest: { sent: dispatched, entered: dispatched + 67, left: dispatched + 104, received: dispatched + 117,
      since: dispatched - 1000, alarms: 0, confirm: 37, confirming: 0, stall: 17 } });
  assert.equal(h.stored().actual.frames, 3);
  assert.equal(driver.stats().opened, 5);
  assert.equal(actor.fixtureUntil, lease.until + 1000);
  // The staging media cohort was evicted as silent at Room's second sweep.
  // Advance real leases and alarms with no pose or interaction messages.
  for (let n = 1; n <= 24; n++) {
    h.advance(5000);
    assert.ok(await h.observe());
    assert.equal((await h.post("heartbeat")).status, 200);
    if (n <= 6) {
      // Each RPC can stall on the way in or after the work commits.
      // A slow redemption also makes the enclosing Room call need a copy.
      const op = ["issueFixtures", "renew", "redeemFixtures"][(n - 1) % 3];
      const target = op === "renew" ? room : controller, original = target[op];
      const late = Promise.withResolvers(), sent = Promise.withResolvers();
      let calls = 0, first;
      target[op] = function (...args) {
        if (++calls > 1) return original.apply(this, args);
        return first = (async () => {
          if (n <= 3) { sent.resolve(); await late.promise; }
          const reply = await original.apply(this, args);
          if (n > 3) { sent.resolve(); await late.promise; }
          return reply;
        })();
      };
      const round = {}, advancing = driver.advance(want, 0, undefined, round);
      await sent.promise;
      h.advance(999);
      t.mock.timers.tick(999);
      assert.equal(calls, 1);
      h.advance(1);
      t.mock.timers.tick(1);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(calls, 2);
      assert.ok(await advancing);
      const serial = actor.fixtureSerial;
      late.resolve();
      await first;
      target[op] = original;
      assert.equal(actor.fixtureSerial, serial);
      assert.equal(actor.fixtureUntil, driver.window().until);
      assert.equal(driver.stats().opened, 5);
      const count = op === "issueFixtures" ? "issueCopies" : op === "renew" ? "roomCopies" : "redeemCopies";
      assert.equal(round[count], driver.stats()[count]);
    } else assert.ok(await driver.advance(want, 0));
    if (n === 24) await wake();
    if (n % 12 === 0) await room.alarm();
  }
  assert.equal(driver.stats().online, 5);
  assert.equal(driver.stats().opened, 5);
  assert.ok(h.stored().actual.frames > 3);
  assert.equal(room.players.size, 5);
  const { issueCopies, roomCopies, redeemCopies } = driver.stats();
  assert.deepEqual([issueCopies, roomCopies, redeemCopies], [2, 4, 2]);
  const restored = room.fixtureView(plan.run).rows;
  assert.equal(restored.find(p => p.slot === 0).poses, 1);
  assert.ok(restored.filter(p => p.slot !== 0).every(p => p.poses === 0));
  const hostEnv = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: origin, CROWD_CONTROLLER: env.CROWD_CONTROLLER,
    CROWD_ROOMS: rooms };
  const config = { plan, machine: 1, want, micros: 2, latencyTicks: 1, lossPerThousand: 0,
    arrivalMs: 0, x: 0, z: 0, radius: 4 };
  const project = frame => { frame.z = 4; };
  assert.throws(() => generator({ ...hostEnv, ENVIRONMENT: "production" }, config, project));
  assert.throws(() => generator(hostEnv, config, null));
  const machine = generator(hostEnv, config, project);
  t.after(() => machine.stop());
  assert.equal((await machine.pulse()).welcomes, 5);
  assert.equal(room.fixtureView("wrong"), null);
  assert.ok(room.fixtureView(plan.run).rows.slice(5).every(p => p.body && !p.poses));
  h.advance(100);
  assert.equal((await machine.pulse()).sequence, 2);
  const view = room.fixtureView(plan.run);
  assert.equal(view.owner, 1);
  assert.equal(view.rows.length, 10);
  // Regression: a callback can lend the home its request depth even if ignored.
  assert.deepEqual(view.callbacks, { motionReady: 0, propsFrame: 0 });
  room.motionReady(0);
  assert.equal(room.propsFrame("unknown", 1, null), false);
  room.motionReady(0);
  assert.deepEqual(room.fixtureView(plan.run).callbacks, { motionReady: 2, propsFrame: 1 });
  assert.equal(view.callbacks.motionReady, 0);
  // Distinguish the operator's inspections and rejected socket renewals
  // from unsolicited deliveries. An earlier snapshot must stay immutable.
  assert.equal(await room.renew({ run: "wrong" }), false);
  assert.equal(room.outsideEvents([]), 0);
  const after = room.fixtureView(plan.run).inbound;
  assert.equal(after.fixtureView, view.inbound.fixtureView + 2);
  assert.equal(after.renew, view.inbound.renew + 1);
  assert.equal(after.outsideEvents, 1);
  assert.equal(view.inbound.outsideEvents, 0);
  assert.ok(view.rows.slice(5).every(p => p.z === 4 && p.poses === 1));
  assert.doesNotMatch(JSON.stringify(view), /ticket|fixture-|login|lease/);
  // A snapshot must not split the lab return from the admission it has already started: it waits for the
  // first pass to begin after the return. It never waits for passes to stop, which a busy home's do not.
  const traveller = room.players.get(2 ** 40);
  const priorMotion = room.motion;
  let owner = null, flight = null, taken = false;
  const begin = () => { let end; flight = new Promise(resolve => { end = resolve; }); return end; };
  const turns = async () => { for (let i = 0; i < 20; i++) await null; };
  room.motion = { changed() {}, stats: () => ({}), assignment: () => owner, passing: () => flight };
  const early = begin();
  assert.ok(driver.send(0, '{"t":"zone","name":"lab"}'));
  assert.equal(traveller.zone, "lab");
  assert.ok(driver.send(0, '{"t":"zone","name":"outside"}'));
  const taking = room.fixtureView(plan.run);
  taking.then(() => { taken = true; });
  const admitting = begin();
  early();
  await turns();
  assert.equal(taken, false, "the pass in flight may have begun before the return");
  owner = { owner: 1 };
  const busy = begin();
  admitting();
  await turns();
  assert.equal(taken, true, "later passes on a busy home cannot hold the snapshot");
  const returned = (await taking).rows.find(row => row.slot === 0);
  assert.equal(returned.movementOwner, 1);
  assert.equal(returned.lab, false);
  assert.equal(returned.visits, 1);
  assert.equal(traveller.ws.deserializeAttachment().visits, 1);
  // A return made while a snapshot waits is admitted by a later pass, and the snapshot follows it there.
  owner = null;
  taken = false;
  assert.ok(driver.send(0, '{"t":"zone","name":"lab"}'));
  const again = room.fixtureView(plan.run);
  again.then(() => { taken = true; });
  const releasing = begin();
  busy();
  await turns();
  assert.ok(driver.send(0, '{"t":"zone","name":"outside"}'));
  const readmitting = begin();
  releasing();
  await turns();
  assert.equal(taken, false);
  owner = { owner: 1 };
  readmitting();
  const second = (await again).rows.find(row => row.slot === 0);
  assert.deepEqual([second.movementOwner, second.lab, second.visits], [1, false, 2]);
  // A failed alarm write at the end of a pass must reach the reader without an unhandled rejection.
  const background = [], waitUntil = ctx.waitUntil;
  ctx.waitUntil = task => background.push(task.catch(error => error));
  flight = Promise.reject(new Error("Alarm write failed"));
  assert.ok(driver.send(0, '{"t":"zone","name":"lab"}'));
  await assert.rejects(room.fixtureView(plan.run), /Alarm write failed/);
  assert.ok((await Promise.all(background)).some(error => error?.message === "Alarm write failed"));
  ctx.waitUntil = waitUntil;
  room.motion = priorMotion;
  await wake();
  assert.equal(room.players.size, 10);
  h.advance(10000);
  await room.alarm();
  assert.equal(room.players.size, 0);
  assert.equal(driver.stats().online, 0);
  assert.equal(driver.stats().failure, "kick-expired");
  // From here a stub answers for the tickets, and each join waits for its alarm read until the test lets it go on.
  {
    const read = ctx.storage.getAlarm, set = ctx.storage.setAlarm, held = [], start = Date.now();
    const next = async () => { held.shift()(); await new Promise(resolve => setImmediate(resolve)); };
    const upgrade = async (slot, serial, lease = 60000) => {
      controller.redeemFixtures = async () => ({ serial, until: start + lease,
        items: [{ slot, fixture: "fixture-" + (slot + 1), display: "Test Ooga " + (slot + 1) }] });
      const reply = room.fetch(new Request(origin + "/fixture", { headers: { Upgrade: "websocket",
        "x-run": plan.run, "x-machine": "0", "x-slot": "" + slot, "x-serial": "" + serial, "x-ticket": "stub" } }));
      reply.catch(() => {});
      await new Promise(resolve => setImmediate(resolve));
      return { reply };
    };
    const serial = slot => room.players.get(2 ** 40 + slot)?.fixtureSerial;
    alarm = undefined;
    ctx.storage.getAlarm = async () => { const value = await read(); return new Promise(resolve => held.push(() => resolve(value))); };
    // regression: a home let its players in one at a time and kept every reply back until the whole burst was
    // in. Three that arrive together are all in while the first still waits. The earliest lease has the alarm.
    const burst = [await upgrade(0, 9), await upgrade(1, 9, 20000), await upgrade(2, 9, 40000)];
    assert.deepEqual([held.length, room.players.size], [3, 3]);
    while (held.length) await next();
    assert.deepEqual((await Promise.all(burst.map(b => b.reply))).map(r => r.status), [101, 101, 101]);
    assert.equal(alarm, start + 20000);
    // rule: one player's upgrades keep their order. Each newer one waits, then replaces the connection before
    // it, and one that comes after them with an older lease changes nothing.
    const older = await upgrade(0, 10), newer = await upgrade(0, 11);
    assert.deepEqual([held.length, serial(0)], [1, 10]);
    await next();
    const newest = await upgrade(0, 12);
    assert.deepEqual([held.length, serial(0)], [1, 11]);
    await next();
    assert.deepEqual([held.length, serial(0)], [1, 12]);
    await next();
    const replies = await Promise.all([older, newer, newest].map(u => u.reply));
    assert.deepEqual(replies.map(r => r.webSocket.readyState), [3, 3, 1]);
    assert.equal((await (await upgrade(0, 11)).reply).status, 404);
    assert.deepEqual([serial(0), room.players.size, room.joins.size], [12, 3, 0]);
    // rule: a join that fails is its own caller's error. Its player leaves at once, and the next upgrade of
    // that player still gets in.
    ctx.storage.setAlarm = async () => { throw new Error("Alarm write failed"); };
    alarm = undefined;
    const alone = await upgrade(3, 8, 10000);
    assert.equal(serial(3), 8);
    await next();
    await assert.rejects(alone.reply, /Alarm write failed/);
    assert.deepEqual([serial(3), room.players.size, room.joins.size], [undefined, 3, 0]);
    const failed = await upgrade(3, 9, 10000), again = await upgrade(3, 10, 10000);
    await next();
    await assert.rejects(failed.reply, /Alarm write failed/);
    ctx.storage.setAlarm = set;
    await next();
    assert.deepEqual([(await again.reply).status, serial(3), alarm], [101, 10, start + 10000]);
    // rule: a lease that ends and a stop that lands while a join waits both refuse it. Its ticket was good when
    // checked, so the join looks again before it lets the player in.
    const first = await upgrade(4, 9), lapsed = await upgrade(4, 10, 5000);
    h.advance(5000);
    await next();
    assert.deepEqual([(await first.reply).status, (await lapsed.reply).status, serial(4)], [101, 404, 9]);
    const last = await upgrade(4, 11), late = await upgrade(4, 12);
    assert.equal((await room.stopFixtures(plan.run)).sockets, 0);
    await next();
    assert.equal((await last.reply).webSocket.readyState, 3);
    assert.equal((await late.reply).status, 404);
    assert.deepEqual([room.players.size, room.joins.size, held.length], [0, 0, 0]);
    delete controller.redeemFixtures;
    ctx.storage.getAlarm = read;
  }
  await wake();
  assert.ok(room.fixtureCounts(plan.run).fenced);
  assert.equal(room.fixtureView(plan.run), null);
  await assert.rejects(machine.pulse(), /lease lost/);
});

// No service, browser, network or credentials. The real controller and
// broker negotiate through deliberately reordered provider responses.
async function voiceHost(t, scenario = "all", publishers = 200, continuous = false, players = 200) {
  const { mediaBroker } = await import("../crowd/broker.js");
  const { mediaPlan } = await import("../crowd/matrix.js");
  const config = { ...plan, players, publishers, machines: 1 };
  const media = { scenario, continuous, unit: { frames: 2, bytes: 100, micros: 8 } };
  const h = host(t, config), controller = h.env.CROWD_CONTROLLER.getByName("campaign");
  h.env.CROWD_GRANT = JSON.stringify({ operatorSha256, plan: config, fixtures: true, media });
  assert.equal((await h.post("start")).status, 200);
  // Continuous runs must leave headroom for the next provider observation.
  const lease = await h.reserve({ ...ask(0), want: continuous ? want : config.limit });
  const key = (slot, l = lease) => ({ slot, run: config.run, machine: l.machine, serial: l.serial, until: l.until });
  const redeem = async (l, ids) => {
    for (let i = 0; i < ids.length; i += 32) {
      const batch = await controller.issueFixtures({ ...key(ids[i], l), items: ids.slice(i, i + 32).map(slot => ({ slot })) });
      assert.ok(await controller.redeemFixtures(batch));
    }
  };
  const sessions = new Map(), offers = new Map(), counts = { opened: 0, closed: 0, answers: 0 };
  const owners = new Map();
  const client = {
    async newSession() { return { sessionId: "private-" + ++counts.opened }; },
    async newTracks(session, { tracks, sessionDescription }) {
      assert.ok(tracks.length && tracks.length <= 32);
      const rows = tracks.map((track, i) => ({ ...track, mid: "" + i })).reverse();
      sessions.set(session, rows);
      if (sessionDescription) return { sessionDescription: { type: "answer", sdp: "v=0" }, tracks: rows };
      const sdp = "v=0\r\ns=" + offers.size;
      offers.set(sdp, rows.map(r => ({ mid: r.mid, slot: owners.get(r.sessionId) })));
      return { sessionDescription: { type: "offer", sdp }, tracks: rows };
    },
    async renegotiate(session) { assert.ok(sessions.has(session)); counts.answers++; },
    async getSession(session) { return { tracks: sessions.get(session) }; },
    async closeTracks(session, mids) {
      for (const t of sessions.get(session)) assert.ok(mids.includes(t.mid));
      sessions.delete(session);
      counts.closed++;
    }
  };
  const inventory = run => ({ run, fenced: true, sessions: sessions.size, tracks: [...sessions.values()].flat().length });
  const provider = { environment: "crowd-staging", run: config.run, client,
    arm: q => q.run === config.run && q.until > Date.now(),
    register(q, session) { owners.set(session, q.slot); return true; }, fence: inventory, status: inventory };
  const args = { environment: provider.environment, origin, run: config.run, controller, provider, players,
    paced: scenario === "phase-b" };
  const commit = {};
  const broker = mediaBroker({ ...args, commit });
  t.after(() => broker.fence(config.run));
  return { ...h, broker, commit, controller, lease, key, redeem, provider, offers, counts, options: n => mediaPlan({ ...media, players }, n), args };
}

function fakeMedia(t, h) {
  const speaking = new Set(), wrong = new Set(), muted = new Set(), shifts = new Map(), receivers = [];
  let peers = 0;
  const tones = [];
  const node = () => ({ connect(n) { return n; }, disconnect() {} });
  const track = slot => ({ kind: "audio", id: "track-" + slot, slot, readyState: "live", stop() { this.readyState = "ended"; },
    get muted() { return muted.has(slot); } });
  const browser = {
    Audio: class {
      async play() { assert.ok(this.srcObject && this.muted); }
      pause() { assert.ok(this.muted); }
    },
    MediaStream: class { constructor([input]) { this.input = input; } addTrack(track) { assert.ok(track); } },
    AudioContext: class {
      sampleRate = 48000;
      currentTime = 0;
      async resume() {}
      async close() {}
      createOscillator() { const frequency = {}; tones.push(frequency); return { ...node(), frequency, start() {}, stop() {} }; }
      createGain() { return { ...node(), gain: {} }; }
      createMediaStreamDestination() { return { ...node(), stream: { getAudioTracks: () => [track()] } }; }
      createMediaStreamSource(stream) {
        return { ...node(), connect(analyser) { analyser.slot = stream.input.slot; } };
      }
      createAnalyser() { return { ...node(), frequencyBinCount: 4096, getFloatFrequencyData(bins) {
        bins.fill(-Infinity);
        const marker = tones[this.slot].value + (shifts.get(this.slot) || 0);
        if (speaking.has(this.slot)) bins[wrong.has(this.slot) ? 5 : Math.round(marker * 8192 / 48000)] = -12;
      } }; }
    },
    RTCPeerConnection: class extends EventTarget {
      iceGatheringState = "complete";
      connectionState = "connected";
      constructor() { super(); peers++; }
      addTransceiver() { return { mid: "0" }; }
      async createOffer() { return { sdp: "v=0" }; }
      async createAnswer() { return { sdp: "v=0" }; }
      async setLocalDescription(d) { this.localDescription = d; }
      async setRemoteDescription(d) {
        assert.doesNotMatch(JSON.stringify(d), /private-/);
        if (d.type === "offer") for (const { slot, mid } of h.offers.get(d.sdp)) {
          const receiver = { jitterBufferTarget: null };
          receivers.push(receiver);
          this.ontrack({ transceiver: { mid }, track: track(slot), receiver });
        }
        this.tracks = d.type === "offer" ? h.offers.get(d.sdp).length : 0;
      }
      async getStats() {
        return Array.from({ length: this.tracks }, () => ({
          type: "inbound-rtp", kind: "audio", bytesReceived: 90, headerBytesReceived: 10 }));
      }
      close() { peers--; }
    }
  };
  for (const [key, stub] of Object.entries(browser)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    globalThis[key] = stub;
    t.after(() => { if (prior) Object.defineProperty(globalThis, key, prior); else delete globalThis[key]; });
  }
  return { speaking, wrong, muted, shifts, receivers, peers: () => peers };
}

test("contract: two concurrent 199-source listeners detect suppression, recovery and wrong tones across seven peers each", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const h = await voiceHost(t), ids = Array.from({ length: 200 }, (_, n) => n);
  await h.redeem(h.lease, ids);
  const meter = watchLease(h.lease);
  t.after(() => meter.cancel());
  const { speaking, wrong, muted, shifts, peers, receivers } = fakeMedia(t, h);
  const calls = await Promise.all(ids.map(n => fixtureMedia(h.lease, meter, n,
    { ...h.options(n), broker: h.broker.bind(h.lease, n) })));
  assert.ok(calls.every(Boolean));
  assert.deepEqual(await Promise.all([calls[0].subscribe(), calls[199].subscribe()]), [true, true]);
  assert.equal(await calls[0].subscribe(), false);
  assert.equal(peers(), 214);
  assert.ok(receivers.length === 398 && receivers.every(r => r.jitterBufferTarget === null));
  assert.equal(await calls[0].rtpBytes(), 19900);
  assert.equal(await calls[100].rtpBytes(), null);
  assert.equal(h.counts.answers, 14);
  assert.equal(calls[0].sample([]).unexpected, 0);
  for (const n of ids) { assert.ok(calls[n].speak(true)); speaking.add(n); }
  for (const n of [0, 199]) assert.equal(calls[n].sample().matching, 199);
  // Both directions must match within one bin (5 Hz) and fail just
  // beyond it (7 Hz) or at a neighbour's nominal spacing (20 Hz).
  for (const offset of [-5, 5, -7, 7, -20, 20]) {
    for (const id of ids) shifts.set(id, offset);
    for (const n of [0, 199]) assert.equal(calls[n].sample().matching, Math.abs(offset) === 5 ? 199 : 0);
  }
  shifts.clear();
  const targets = ids.slice(1);
  speaking.delete(1);
  wrong.add(33);
  muted.add(199);
  assert.deepEqual(calls[0].sample(targets), { expected: 199, matching: 196, wrong: 1, unexpected: 0, missing: 2,
    received: 198, mutedOrAbsent: 1 });
  assert.equal(calls[0].sample([]).unexpected, 197);
  wrong.clear();
  muted.clear();
  speaking.add(1);
  assert.equal(calls[0].sample(targets).matching, 199);
  assert.equal(calls[0].sample([0]), null);
  const report = meter.retire();
  assert.deepEqual(report.used, h.stored().slots[0].mediaCost);
  assert.equal(peers(), 0);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.counts.closed, 214);
  assert.deepEqual(await h.broker.fence(plan.run), { run: plan.run, fenced: true, sessions: 0, tracks: 0 });
  assert.equal(h.broker.bind(h.lease, 0), null);
});

test("regression: a publisher waits for transport before discovery and retires while connecting", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const h = await voiceHost(t, "phase-b", 2, true, 4);
  await h.redeem(h.lease, [0, 1]);
  h.provider.renew = assert.fail;
  const budget = watchLease(h.lease), { peers } = fakeMedia(t, h);
  t.after(() => budget.cancel());
  const pc = RTCPeerConnection.prototype, apply = pc.setRemoteDescription;
  const answers = [Promise.withResolvers(), Promise.withResolvers()];
  let count = 0, advertised = 0;
  t.mock.method(pc, "setRemoteDescription", async function (description) {
    await apply.call(this, description);
    this.connectionState = "connecting";
    answers[count++].resolve(this);
  });
  const calls = [0, 1].map(slot => {
    const broker = h.broker.bind(h.lease, slot), ready = broker.ready;
    broker.ready = key => { advertised++; return ready(key); };
    return fixtureMedia(h.lease, budget, slot, { ...h.options(slot), continuous: true, broker });
  });
  const [first, second] = await Promise.all(answers.map(a => a.promise));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(advertised, 0, "a remote answer alone cannot publish a track");
  first.dispatchEvent(new Event("connectionstatechange"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(advertised, 0);
  first.connectionState = "connected";
  first.dispatchEvent(new Event("connectionstatechange"));
  assert.ok(await Promise.race(calls));
  assert.equal(advertised, 1);
  budget.cancel();
  assert.equal((await Promise.all(calls)).filter(Boolean).length, 1);
  second.connectionState = "connected";
  second.dispatchEvent(new Event("connectionstatechange"));
  assert.equal(advertised, 1);
  assert.equal(peers(), 0);
});

test("regression: a listener gets the provider's address only once the provider has its answer", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const h = await voiceHost(t, "phase-b", 2, true, 4), slots = [0, 1, 2, 3];
  await h.redeem(h.lease, slots);
  h.provider.renew = assert.fail;
  const budget = watchLease(h.lease), { peers } = fakeMedia(t, h);
  t.after(() => budget.cancel());
  const pc = RTCPeerConnection.prototype, apply = pc.setRemoteDescription, applied = [], added = [];
  t.mock.method(pc, "setRemoteDescription", function (description) {
    applied.push(description.sdp);
    return apply.call(this, { ...description, sdp: description.sdp.split("\r\n").slice(0, 2).join("\r\n") });
  });
  pc.addIceCandidate = async candidate => { added.push(candidate); };
  const host = "candidate:1 1 udp 2130706431 192.0.2.1 1473 typ host", next = host.replace("192.0.2.1", "2001:db8::1");
  const section = (mid, line) => "m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" + line +
    "a=mid:" + mid + "\r\na=ssrc:" + (mid + 1) + " cname:test\r\n";
  const asked = Promise.withResolvers(), reply = Promise.withResolvers();
  const calls = await Promise.all(slots.map(n => {
    const broker = h.broker.bind(h.lease, n), { pull, accept } = broker;
    if (n > 1) broker.pull = async q => {
      const offer = await pull(q);
      return { ...offer, sdp: offer.sdp + "\r\n" + section(0, "a=" + host + "\r\na=" + next + "\r\n") + section(1, "a=" + host + "\r\n") };
    };
    if (n === 2) broker.accept = q => { asked.resolve(); return reply.promise.then(() => accept(q)); };
    if (n === 3) broker.accept = () => false;
    return fixtureMedia(h.lease, budget, n, { ...h.options(n), continuous: true, broker });
  }));
  assert.ok(calls.every(Boolean));
  applied.length = 0;
  const joining = calls[2].subscribe(true);
  await asked.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(applied[0].split("\r\n").slice(2).join("\r\n"), section(0, "") + section(1, ""), "only the addresses are held back");
  assert.deepEqual(added, [], "no handshake while the provider cannot answer it");
  reply.resolve();
  assert.equal(await joining, true);
  assert.equal(await calls[2].prime(), true);
  const all = [[host, 0], [next, 0], [host, 1]].map(([candidate, sdpMLineIndex]) => ({ candidate, sdpMLineIndex }));
  assert.deepEqual(added, all);
  const open = peers();
  assert.equal(await calls[3].subscribe(true), false);
  assert.deepEqual([added, peers()], [all, open], "a refused answer connects nothing");
});

test("regression: the pilot reuses the page's running audio context after the broker accepts", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const { peers } = fakeMedia(t, {});
  for (const [state, sampleRate] of [["running", 48000], ["suspended", 48000], ["closed", 48000], ["running", 44100]]) {
    const audio = new AudioContext();
    let closed = 0, claimed = 0;
    Object.assign(audio, { state, sampleRate, resume: assert.fail, async close() { closed++; } });
    const broker = { environment: "crowd-staging", protocol: "isolated-sfu-v1",
      begin() { claimed++; return true; }, close() {} };
    const meter = { signal: new AbortController().signal, take: () => true };
    const call = await fixtureMedia({ run: "f".repeat(32), serial: 1, machine: 0, until: Date.now() + 10000 },
      meter, 2, { broker, publish: false, listen: [0, 1], reserve: { micros: 1 }, pilot: true, continuous: true }, audio);
    assert.equal(!!call, state === "running" && sampleRate === 48000);
    call?.close();
    assert.deepEqual([claimed, closed, peers()], [1, state === "closed" ? 0 : 1, 0]);
  }
});

test("regression: an offer without an audio SSRC gets its buffer locally from the first payload", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const offers = new Map(), { peers } = fakeMedia(t, { offers });
  const proto = RTCPeerConnection.prototype, apply = proto.setRemoteDescription, stats = proto.getStats;
  const answer = proto.setLocalDescription, tone = ssrc => "a=ssrc:" + ssrc + " cname:tone\r\n";
  const head = "v=0\r\nm=audio 9 RTP/AVP 111\r\na=mid:A\r\n", first = "a=ssrc:101 cname:source\r\n";
  const second = "m=audio 9 RTP/AVP 111\r\na=mid:B\r\n", last = "a=ssrc:202 cname:second\r\n";
  let input, local, reads, replies, mode;
  t.mock.method(proto, "setRemoteDescription", function (d) {
    if (this.tracks) { local.push(d.sdp); return; }
    return apply.call(this, d);
  });
  t.mock.method(proto, "setLocalDescription", function (d) {
    if (local.length) local.push("answered");
    return answer.call(this, d);
  });
  t.mock.method(proto, "getStats", async function () {
    reads++;
    const rows = await stats.call(this);
    for (const row of rows) Object.assign(row, { concealedSamples: 0, packetsLost: 0,
      jitterBufferDelay: 1, jitterBufferEmittedCount: 1000 });
    Object.assign(rows[0], { mid: "B", ssrc: 202, trackIdentifier: "track-1" });
    Object.assign(rows[1], { mid: "A", ssrc: 101, trackIdentifier: "track-0", ...mode });
    return rows;
  });
  for (const [a, b, bad, pilot = true] of [[first, ""], ["", ""], ["", "", undefined, false], [first, last],
    [first, "", { mid: "B" }], [first, "", { ssrc: 202 }], [first, "", { ssrc: -1 }], [first, "", { ssrc: 2 ** 32 }],
    [first, "", { trackIdentifier: "track-1" }]]) {
    const named = pilot && !bad && !(a && b);
    mode = bad;
    input = head + a + second + b;
    offers.set(input, [{ mid: "A", slot: 0 }, { mid: "B", slot: 1 }]);
    local = [];
    reads = replies = 0;
    const meter = { signal: new AbortController().signal, take: () => true };
    const broker = { environment: "crowd-staging", protocol: "isolated-sfu-v1", begin: () => true, close() {},
      pull: q => ({ ...q, sdp: input, mids: ["A", "B"] }), accept() { replies++; return true; } };
    const call = await fixtureMedia({ run: "f".repeat(32), serial: 1, machine: 0, until: Date.now() + 10000 },
      meter, 2, { broker, publish: false, listen: [0, 1], reserve: { micros: 1 }, pilot, continuous: true });
    assert.equal(await call.subscribe(), !bad);
    assert.deepEqual(local, named ? [head + (a || tone(101)) + second + (b || tone(202)), "answered"] : []);
    assert.deepEqual([reads, replies], [1, 1]);
    if (named) {
      assert.equal(await call.rtpBytes({ expected: 0, missing: 0 }, []), 200);
      mode = { ssrc: 303 };
      assert.equal(await call.rtpBytes({ expected: 0, missing: 0 }, []), null, "source changed");
    }
    call.close();
    assert.equal(peers(), 0);
  }
});

test("regression: continuous receivers require payload on every inbound track before admission", async t => {
  const { fixtureMedia } = await import("../crowd/media.js");
  const h = await voiceHost(t, "phase-b", 2, true, 4), slots = [0, 1, 2, 3];
  await h.redeem(h.lease, slots);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  h.provider.renew = assert.fail;
  const budget = watchLease(h.lease), { peers, speaking, shifts, muted, receivers } = fakeMedia(t, h);
  t.after(() => budget.cancel());
  let peersAtPull;
  const calls = await Promise.all(slots.map(async n => {
    const broker = h.broker.bind(h.lease, n), pull = broker.pull, options = { ...h.options(n), continuous: true, broker };
    if (n === 2) broker.pull = key => { peersAtPull = peers(); return pull(key); };
    assert.equal(await fixtureMedia(h.lease, budget, n, { ...options, pilot: 1 }), null);
    return fixtureMedia(h.lease, budget, n, options);
  }));
  assert.ok(calls.every(Boolean));
  const pc = RTCPeerConnection.prototype, stats = pc.getStats;
  let mode = "short";
  // The other track, then the expected one: its packet's age, then what Chrome has counted since the start.
  const readings = {
    gap: [[3, 0, 1, 90000, 100000], [577, 50000, 4, 100000, 100000]],
    recent: [[3, 30000, 1, 190000, 200000], [4, 58191, 3, 200000, 200000]],
    late: [[3, 30000, 13, 269000, 300000], [4, 66383, 3, 300000, 300000]],
    overlap: [[3, 30000, 13, 369000, 400000], [-.5, 90383, 3, 400000, 400000]],
    "overlap-quiet": [[3, 30000, 13, 469000, 500000], [-.5, 90383, 3, 400000, 400000]],
    track: [[3, 30000, 13, 569000, 600000], [4, 90383, 3, 500000, 500000]]
  };
  t.mock.method(pc, "getStats", async function () {
    const rows = await stats.call(this);
    if (rows.length) {
      if (mode === "short") rows.pop();
      if (mode === "empty") rows[0].bytesReceived = 0;
      if (mode === "extra") rows.push(rows[0]);
      if (readings[mode]) for (const [i, [age, concealedSamples, packetsLost, jitterBufferDelay, jitterBufferEmittedCount]] of
        readings[mode].entries()) Object.assign(rows[i], { trackIdentifier: "track-" + (1 - i), timestamp: 1000,
          lastPacketReceivedTimestamp: 1000 - age, concealedSamples, packetsLost, jitterBufferDelay, jitterBufferEmittedCount });
      if (mode === "duplicate") rows[1].trackIdentifier = rows[0].trackIdentifier;
    }
    return rows;
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  let ready;
  const joining = calls[2].subscribe().then(ok => { ready = ok; });
  await flush();
  assert.equal(peersAtPull, 3, "both senders and the first receiver exist before the broker requests tracks");
  assert.equal(ready, undefined);
  mode = "empty";
  t.mock.timers.tick(50);
  await flush();
  assert.equal(ready, undefined);
  mode = "full";
  t.mock.timers.tick(50);
  await joining;
  assert.equal(ready, true);
  assert.equal(await calls[2].rtpBytes(), 200);
  // A wrong signal always fails. Only its broad relation to the two
  // expected markers can leave the browser.
  speaking.add(0);
  for (const [offset, band] of [[-7, "near"], [7, "near"], [20, "publisher"], [-12, "other"], [60, "other"]]) {
    shifts.set(0, offset);
    const sample = calls[2].sample([0]);
    assert.equal(sample.wrong, 1);
    assert.equal(sample.wrongBand, band);
  }
  speaking.clear();
  shifts.clear();
  // A second active transport obscured a gap on the expected track. The three figures take the
  // worst of both since the reading before. The first reading has only the wait of its sound.
  for (const [input, kind, ...figures] of [["gap", "gap", 0, 0, 900], ["recent", "recent", 30000, 0, 1000],
    ["late", "late", 8192, 12, 790], ["overlap", "late", 24000, 0, 1000], ["overlap-quiet", "unknown", 0, 0, 0],
    ["track", "track", 0, 0, 1000]]) {
    mode = input;
    if (kind === "track") muted.add(0);
    const row = calls[2].sample([0]);
    assert.equal(await calls[2].rtpBytes(row, [0]), 200);
    assert.equal(row.missing, 1);
    assert.equal(row.missingKind, kind);
    assert.deepEqual([row.concealed, row.lost, row.buffered], figures);
    muted.clear();
  }
  // Half a second of late sound silenced a listener at a sample. Each now keeps a second in hand.
  assert.deepEqual(receivers.map(r => r.jitterBufferTarget), [1000, 1000]);
  // The right row count alone cannot prove that each track was measured.
  readings.duplicate = [readings.track[0], readings.track[0]];
  mode = "duplicate";
  assert.equal(await calls[2].rtpBytes(calls[2].sample([]), []), null);
  for (const k of [1, 3, 4]) {
    readings.reset = readings.track.map(r => r.with(k, r[k] - 1));
    mode = "reset";
    assert.equal(await calls[2].rtpBytes(calls[2].sample([]), []), null, "counter went backwards");
  }
  for (const k of [1, 2, 3, 4]) {
    readings.partial = readings.track.map(r => r.with(k, undefined));
    mode = "partial";
    assert.equal(await calls[2].rtpBytes(calls[2].sample([]), []), null, "a missing counter is not a zero");
  }
  mode = "short";
  assert.equal(await calls[2].rtpBytes(), null, "no waiting or cached counters during sampling");
  mode = "extra";
  assert.equal(await calls[3].subscribe(), false);
  assert.equal(calls[3].sample([]), null);
  mode = "short";
  assert.equal(await calls[0].subscribe(true), true);
  assert.equal(calls[0].prepare(), true);
  const pending = calls[0].prime();
  await flush();
  const remaining = h.lease.until - Date.now();
  h.advance(remaining);
  t.mock.timers.tick(remaining);
  assert.equal(await pending, false);
  assert.equal(calls[0].sample([]), null);
  assert.equal(peers(), 0);
});

test("contract: the small voice profile authenticates the exact group and refuses partial renewals", async t => {
  const { mediaGrant } = await import("../crowd/matrix.js");
  const input = { scenario: "phase-b", unit: want, continuous: true };
  assert.equal(mediaGrant({ ...plan, players: 16 }, input), null);
  assert.equal(mediaGrant({ ...plan, players: 200, publishers: 2 }, input), null);
  assert.equal(mediaGrant({ ...plan, players: 16, publishers: 2 }, { ...input, continuous: false }), null);
  const h = await voiceHost(t, "phase-b", 2, true, 16);
  const slots = Array.from({ length: 16 }, (_, n) => n);
  assert.equal((await (await h.post("status")).json()).mediaScenario, "phase-b");
  await h.redeem(h.lease, slots);
  assert.equal(h.options(16), null);
  assert.deepEqual(h.options(0).listen, [1]);
  assert.deepEqual(h.options(15).listen, [0, 1]);
  const keys = slots.map(n => h.key(n));
  const renew = keys => h.controller.renewMedia({ run: plan.run, keys });
  assert.equal(await renew(keys.slice(1)), null);
  assert.equal(await renew([...keys.slice(0, 15), keys[0]]), null);
  assert.equal(await renew(keys), true);
  assert.equal(await renew(keys), null);
});

test("regression: a voice round sent twice is charged once in either order and never against a newer lease", async t => {
  const h = await voiceHost(t, "phase-b", 2, true, 16), slots = Array.from({ length: 16 }, (_, n) => n);
  const renew = (lease, round, verify) =>
    h.controller.renewMedia({ run: plan.run, keys: slots.map(n => h.key(n, lease)), round, verify });
  const cost = () => h.stored().slots[0].mediaCost;
  await h.redeem(h.lease, slots);
  assert.equal(await renew(h.lease, "one"), true);
  const once = structuredClone(cost());
  // Whichever send came first, the other finds the round charged. Another round on this lease is refused.
  h.wake();
  assert.equal(await renew(h.lease, "one"), true);
  assert.equal(await renew(h.lease, undefined, true), true);
  assert.equal(await renew(h.lease, "two"), null);
  assert.deepEqual(cost(), once);
  const next = await h.reserve({ ...ask(0), serial: h.lease.serial, used: once, playerMs: 0 });
  await h.redeem(next, slots);
  // A first send this late can neither charge the new lease nor make its own round fail.
  assert.equal(await renew(h.lease, "one"), null);
  assert.equal(cost(), undefined);
  assert.equal(await renew(next, "two"), true);
  assert.equal(await renew(h.lease, "one"), null);
  assert.equal(await renew(next, "two"), true);
  assert.deepEqual(cost(), once);
  // The repeat is still held to its lease.
  h.advance(next.until - Date.now());
  assert.equal(await renew(next, "two"), null);
});

for (const late of ["request", "reply"]) test("regression: a delayed " + late +
    " at any leg of a voice round keeps every call through one identical second send", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const { mediaBroker } = await import("../crowd/broker.js");
  const h = await voiceHost(t, "phase-b", 2, true, 16), { controller, lease } = h, { speaking } = fakeMedia(t, h);
  const slots = Array.from({ length: 16 }, (_, n) => n), sends = [];
  let stall, release, first;
  // Hold the first send of one leg, before or after the work it asks for.
  const leg = (kind, work) => {
    sends.push(kind);
    if (stall !== kind) return work();
    stall = null;
    const held = new Promise(resolve => { release = resolve; });
    first = late === "request" ? held.then(work) : Promise.resolve(work()).then(reply => held.then(() => reply));
    return first;
  };
  const renewMedia = controller.renewMedia.bind(controller), requests = [], rounds = [];
  controller.renewMedia = q => {
    requests.push(structuredClone(q));
    return leg(q.verify ? "verify" : "claim", () => renewMedia(q));
  };
  h.provider.renew = (run, changes, round) => leg("registry", () => { rounds.push([round, structuredClone(changes)]); return true; });
  let fresh = 0;
  const commit = {}, broker = mediaBroker({ ...h.args, commit, controllers: { getByName(name) {
    assert.equal(name, "campaign");
    fresh++;
    return controller;
  } } });
  t.after(() => broker.fence(lease.run));
  const room = {
    async fetch(req) {
      const get = k => req.headers.get("x-" + k);
      assert.ok(await controller.redeemFixtures({ run: get("run"), serial: +get("serial"), machine: +get("machine"),
        items: [{ slot: +get("slot"), ticket: get("ticket") }] }));
      return { status: 101, webSocket: { addEventListener() {}, accept() {}, close() {}, send() {} } };
    },
    renew: q => controller.redeemFixtures(q)
  };
  const driver = fixtureDriver(controller, { getByName: () => room }, lease, 1);
  t.after(driver.stop);
  assert.ok(await driver.advance());
  const calls = await Promise.all(slots.map(n => driver.matrixAudio(n, { ...h.options(n), continuous: true }, broker)));
  assert.ok((await Promise.all(calls.map(c => c.subscribe(true)))).every(Boolean));
  assert.ok(calls[0].speak(true));
  speaking.add(0);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const tick = async ms => {
    h.advance(ms);
    t.mock.timers.tick(ms);
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  };
  // Tickets are signed for real, and a slow machine needs more turns for that than a quick one.
  const reach = async ready => {
    for (let i = 0; i < 100000 && !ready(); i++) await new Promise(resolve => setImmediate(resolve));
    assert.ok(ready());
  };
  for (const [i, kind] of ["claim", "registry", "verify"].entries()) {
    sends.length = requests.length = rounds.length = 0;
    await tick(5000);
    assert.ok(await h.observe());
    assert.equal((await h.post("heartbeat")).status, 200);
    stall = kind;
    let done;
    const sent = () => sends.filter(k => k === kind).length;
    driver.advance(want, 0).then(ok => { done = ok; });
    await reach(() => sent() === 1);
    await tick(999);
    assert.deepEqual([done, sent()], [undefined, 1]);
    await tick(1);
    await reach(() => done !== undefined);
    assert.equal(done, true);
    assert.deepEqual(sends, ["claim", "registry", "verify"].flatMap(k => k === kind ? [k, k] : [k]));
    assert.match(requests[0].round, /^[0-9a-f-]{36}$/);
    assert.ok(rounds.every(([id]) => id === requests[0].round));
    const charged = structuredClone(h.stored().slots[0].mediaCost);
    release();
    await first;
    // The late first send changes nothing. Both sends were the same, and only this leg went twice.
    assert.deepEqual(h.stored().slots[0].mediaCost, charged);
    assert.equal(charged.frames, 36);
    if (kind !== "registry") {
      const [a, b] = requests.filter(q => !!q.verify === (kind === "verify"));
      assert.deepEqual(b, a);
    } else assert.deepEqual(rounds[1], rounds[0]);
    assert.equal(commit[kind === "registry" ? "registryMs" : kind === "claim" ? "authorizeMs" : "verifyMs"], 1000);
    assert.equal(commit[kind + "Copies"], 1);
    assert.equal(fresh, [1, 1, 2][i]);
    assert.equal(calls[15].sample([0]).matching, 1);
  }
  // Two silent sends of one leg end the calls no later than the leases they would have replaced.
  await tick(5000);
  assert.ok(await h.observe());
  const until = driver.window().until;
  let silent = 0;
  h.provider.renew = () => { silent++; return new Promise(() => {}); };
  const last = driver.advance(want, 0);
  await reach(() => silent === 1);
  await tick(1000);
  await reach(() => silent === 2);
  await tick(until - Date.now());
  assert.equal(await last, false);
  assert.equal(commit.registryCopies, 2);
  assert.equal(calls[0].speak(true), false);
});

// In series 45 six connections opened together and the provider let the last one in too late.
test("regression: Phase B listeners join over later leases, and none renews halfway through joining", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const { mediaBroker } = await import("../crowd/broker.js");
  async function open(t, paced) {
    const h = await voiceHost(t, "phase-b", 2, true, 4), { controller, lease } = h, { peers } = fakeMedia(t, h);
    const rounds = [], room = {
      async fetch(req) {
        const get = k => req.headers.get("x-" + k);
        assert.ok(await controller.redeemFixtures({ run: get("run"), serial: +get("serial"), machine: +get("machine"),
          items: [{ slot: +get("slot"), ticket: get("ticket") }] }));
        return { status: 101, webSocket: { addEventListener() {}, accept() {}, close() {}, send() {} } };
      },
      renew: q => controller.redeemFixtures(q)
    };
    h.provider.renew = (run, rows) => { rounds.push(rows.map(r => r.next.slot + "/" + r.next.batch).join(" ")); return true; };
    const driver = fixtureDriver(controller, { getByName: () => room }, lease, 1);
    t.after(driver.stop);
    assert.ok(await driver.advance());
    const broker = mediaBroker({ ...h.args, paced });
    t.after(() => broker.fence(lease.run));
    const calls = await Promise.all([0, 1, 2, 3].map(n =>
      driver.matrixAudio(n, { ...h.options(n), continuous: true }, broker)));
    assert.ok(calls.every(Boolean));
    return { calls, client: h.provider.client, driver, peers, rounds, async renew() {
      h.advance(6000);
      assert.ok(await h.observe());
      assert.equal((await h.post("heartbeat")).status, 200);
      return driver.advance(want, 0);
    } };
  }
  await t.test("paced", async t => {
    const { calls, client, peers, renew, rounds } = await open(t, true);
    const join = pair => Promise.all(pair.map(n => calls[n].subscribe(true)));
    // Pages 2 and 3 outlive two whole leases before their turn.
    assert.equal(await renew(), true);
    assert.deepEqual(await join([0, 1]), [true, true]);
    assert.equal(await renew(), true);
    const { newTracks } = client, held = Promise.withResolvers();
    client.newTracks = async (...args) => { await held.promise; return newTracks(...args); };
    const joining = join([2, 3]);
    assert.deepEqual([calls[2].prepare(), calls[3].prepare()], [false, false]);
    held.resolve();
    assert.deepEqual(await joining, [true, true]);
    assert.equal(await renew(), true);
    assert.deepEqual(rounds, ["0/-1 1/-1", "0/-1 0/0 1/-1 1/0", "0/-1 0/0 1/-1 1/0 2/0 3/0"]);
    assert.deepEqual(await Promise.all(calls.map(c => c.prime())), [true, true, true, true]);
    assert.equal(peers(), 6);
  });
  await t.test("all at once", async t => {
    const { driver, peers, renew, rounds } = await open(t, false);
    assert.equal(await renew(), false);
    assert.deepEqual([rounds, driver.stats().failure, peers()], [[], "media", 0]);
  });
});

test("regression: a voice step sent twice runs once, and one overtaken by a later step does nothing", async () => {
  const { orderedSteps } = await import("../crowd/steps.js");
  const ran = [];
  let finish;
  const step = orderedSteps((action, config) => {
    ran.push([action, config]);
    return new Promise(resolve => { finish = resolve; });
  });
  for (const bad of [0, 2, 1.5, undefined]) assert.equal(step(bad, "renew"), null);
  assert.deepEqual(ran, []);
  const first = step(1, "renew", { lagMs: 4 });
  assert.equal(step(1, "renew", { lagMs: 4 }), first);
  // A number stands for one action. Another action under it is refused.
  assert.equal(step(1, "rotate"), null);
  finish({ result: true });
  assert.deepEqual(await first, { result: true });
  assert.equal(step(1, "renew", { lagMs: 4 }), first);
  const second = step(2, "rotate");
  assert.deepEqual(step(1, "renew", { lagMs: 4 }), { ordinal: 1, stale: true });
  finish({ failure: "missing" });
  assert.deepEqual(await step(2, "rotate"), { failure: "missing" });
  assert.equal(await second, await step(2, "rotate"));
  assert.deepEqual(ran, [["renew", { lagMs: 4 }], ["rotate", undefined]]);
});

test("contract: ten simulated minutes renew a 200-slot announcement in place until the independent fence refuses", async t => {
  const { fixtureDriver } = await import("../crowd/driver.js");
  const h = await voiceHost(t, "announcement", 1, true), { controller, lease } = h;
  const { speaking, peers, receivers } = fakeMedia(t, h);
  let active = 0, peak = 0;
  const room = {
    async fetch(req) {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      const get = k => req.headers.get("x-" + k);
      if (!await controller.redeemFixtures({ run: get("run"), serial: +get("serial"), machine: +get("machine"),
        items: [{ slot: +get("slot"), ticket: get("ticket") }] })) return { status: 403 };
      return { status: 101, webSocket: { addEventListener() {}, accept() {}, close() {},
        send(data) { assert.deepEqual(JSON.parse(data), { t: "here" }); } } };
    },
    renew: q => controller.redeemFixtures(q)
  };
  let rotations = 0;
  h.provider.renew = (run, rows) => {
    assert.equal(run, lease.run);
    assert.equal(rows.length, 200);
    assert.equal(new Set(rows.map(r => r.id)).size, 200);
    for (const { previous, next } of rows) {
      assert.equal(previous.serial, rotations + 1);
      assert.equal(next.serial, previous.serial + 1);
      assert.equal(next.until, previous.until + 6000);
      assert.equal(next.slot, previous.slot);
    }
    if (!rotations) h.advance(17);
    return ++rotations <= 100;
  };
  const driver = fixtureDriver(controller, { getByName: () => room }, lease, 1);
  t.after(driver.stop);
  assert.ok(await driver.advance());
  assert.equal(peak, 4);
  const calls = await Promise.all(Array.from({ length: 200 }, (_, n) =>
    driver.matrixAudio(n, { ...h.options(n), continuous: true }, h.broker)));
  assert.ok((await Promise.all(calls.map(c => c.subscribe()))).every(Boolean));
  assert.ok(receivers.length === 199 && receivers.every(r => r.jitterBufferTarget === null));
  assert.ok(calls[0].speak(true));
  speaking.add(0);
  for (let i = 0; i <= 100; i++) {
    // The first registry call already consumed 17 ms of the second interval.
    h.advance(i === 1 ? 5983 : 6000);
    assert.ok(await h.observe());
    assert.equal((await h.post("heartbeat")).status, 200);
    assert.equal(await driver.advance(want, 0), i < 100);
    if (i < 100) assert.equal(h.commit.registryMs, i === 0 ? 17 : 0);
    if (i < 100) {
      assert.equal(peers(), 200);
      assert.equal(h.counts.opened, 200);
      assert.equal(h.counts.closed, 0);
      const row = calls[199].sample([0]);
      assert.equal(row.matching, 1);
      assert.equal(await calls[199].rtpBytes(row, [0]), 100);
      assert.equal(row.concealed, undefined);
      assert.equal(h.stored().slots[0].mediaCost.frames, 400);
    }
  }
  assert.equal(rotations, 101);
  assert.equal(peers(), 0);
  assert.equal(calls[0].speak(true), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.counts.closed, 200);
  assert.equal((await h.broker.status(lease.run)).sessions, 0);
});

test("rule: media burns only redeemed slots, checks linked sources, reopens on renewal and rejects understated usage", async t => {
  const { mediaBroker } = await import("../crowd/broker.js");
  const h = await voiceHost(t, "linked", 100), { controller, lease, key, broker } = h;
  assert.equal((await h.post("claimMedia")).status, 404);
  assert.equal((await h.post("renewMedia")).status, 404);
  assert.equal(await controller.renewMedia({ run: lease.run, keys: Array.from({ length: 200 }, (_, i) => key(i)) }), null);
  assert.equal(mediaBroker({ ...h.args, environment: "production" }), null);
  assert.equal(mediaBroker({ ...h.args, provider: { ...h.provider, fence: null } }), null);
  assert.equal(await controller.claimMedia(key(0)), null);
  await h.redeem(lease, [0, 5, 100, 105]);
  assert.deepEqual(h.options(100).listen, [0, 1, 2, 3, 4]);
  assert.equal(await controller.claimMedia({ ...key(0), machine: 3 }), null);
  const sender = broker.bind(lease, 0), listener = broker.bind(lease, 100);
  assert.ok(await sender.begin({ ...key(0), ...h.options(0) }));
  assert.equal(await controller.claimMedia(key(0)), null);
  assert.ok(await listener.begin({ ...key(100), ...h.options(100) }));
  assert.equal(await controller.checkMedia({ ...key(100), sources: [key(0)] }), true);
  assert.ok(await controller.claimMedia(key(5)));
  assert.equal(await controller.checkMedia({ ...key(100), sources: [key(5)] }), null);
  const unauthorized = broker.bind(lease, 105);
  assert.equal(await unauthorized.begin({ ...key(105), ...h.options(105), listen: [0] }), null);
  assert.equal(h.counts.opened, 0);
  sender.close(key(0));
  listener.close(key(100));
  const next = await h.reserve({ ...ask(0), serial: lease.serial, used: h.stored().slots[0].mediaCost, playerMs: 0 });
  assert.equal(await controller.checkMedia({ ...key(100), sources: [key(0)] }), null);
  assert.equal(await controller.claimMedia(key(0, next)), null);
  await h.redeem(next, [0]);
  const fresh = broker.bind(next, 0);
  assert.ok(await fresh.begin({ ...key(0, next), ...h.options(0) }));
  sender.close(key(0));
  const offer = { ...key(0, next), type: "offer", sdp: "v=0", mid: "0" };
  assert.ok(await fresh.publish(offer));
  assert.ok(await fresh.ready(key(0, next)));
  assert.equal(await h.reserve({ ...ask(0), serial: next.serial, used: { frames: 0, bytes: 0, micros: 0 }, playerMs: 0 }), null);
  assert.equal(h.stored().reason, "invalid-report");
});

test("regression: late synthetic sessions are swept after a fence and cannot produce a zero receipt in flight", async t => {
  const h = await voiceHost(t, "announcement", 1), { broker, lease, key } = h;
  await h.redeem(lease, [0]);
  const sender = broker.bind(lease, 0);
  assert.ok(await sender.begin({ ...key(0), ...h.options(0) }));
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  h.provider.client.newSession = () => delayed;
  let inspected;
  h.provider.client.getSession = async id => { inspected = id; return { tracks: [] }; };
  const reply = sender.publish({ ...key(0), type: "offer", sdp: "v=0", mid: "0" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await broker.fence("b".repeat(32)), null);
  assert.equal(await broker.fence(plan.run), null);
  finish({ sessionId: "late" });
  assert.equal(await reply, null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(inspected, "late");
  assert.equal(h.counts.answers, 0);
  assert.equal((await broker.status(plan.run)).sessions, 0);
});
