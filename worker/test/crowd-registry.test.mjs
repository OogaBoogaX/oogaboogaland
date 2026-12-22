// Real SQLite plus offline Realtime replies. Never send an HTTP request.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";
const { CrowdMediaRegistry, mediaProvider } = await import("../crowd/registry.js");
const { DatabaseSync } = await import("node:sqlite");

const run = "b".repeat(32);
function local(t) {
  let now = 10000, alarm, current, machineStops = 0, serial = 0, lost = false;
  t.mock.method(Date, "now", () => now);
  const db = new DatabaseSync(":memory:"), active = new Map(), closed = new Set();
  t.after(() => db.close());
  const ctx = { id: { name: run }, waitUntil() {}, storage: {
    sql: { exec(q, ...params) {
      const rows = db.prepare(q).all(...params);
      return { one() { assert.equal(rows.length, 1); return rows[0]; }, toArray: () => rows };
    } },
    transactionSync(fn) {
      db.exec("BEGIN");
      try { fn(); db.exec("COMMIT"); }
      catch (e) { db.exec("ROLLBACK"); throw e; }
    },
    async sync() {}, async setAlarm(at) { alarm = at; }
  } };
  const env = { CROWD_RUN: run, SITE_ORIGIN: CROWD_ORIGIN, ENVIRONMENT: "crowd-staging",
    CROWD_SFU_APP: "d".repeat(32), CROWD_SFU_SECRET: "fixture",
    CROWD_REGISTRY: { getByName(n) { assert.equal(n, run); return current; } },
    CROWD_MACHINES: { async fence(name) { assert.equal(name, run); machineStops++; } } };
  t.mock.method(globalThis, "fetch", async (url, req) => {
    assert.equal(req.headers.authorization, "Bearer fixture");
    if (url.endsWith("/sessions/new")) {
      if (lost) throw new Error("ambiguous");
      const sessionId = "s" + ++serial;
      active.set(sessionId, []);
      return Response.json({ sessionId });
    }
    const id = url.split("/sessions/")[1].split("/")[0];
    if (!active.has(id)) return Response.json({}, { status: 410 });
    if (url.endsWith("/datachannels/establish")) {
      assert.deepEqual([req.method, JSON.parse(req.body), active.get(id)], ["POST", {
        dataChannel: { location: "remote", dataChannelName: "server-events" },
        sessionDescription: { type: "offer", sdp: "offer" } }, []]);
      return Response.json({ requiresImmediateRenegotiation: false, dataChannel: { dataChannelName: "server-events", id: 0 },
        sessionDescription: { type: "answer", sdp: "answer" } });
    }
    if (url.endsWith("/tracks/new")) active.set(id, [{ mid: "0", status: "active" }]);
    if (url.endsWith("/tracks/close")) {
      assert.equal(JSON.parse(req.body).force, true);
      closed.add(id);
      active.set(id, []);
    }
    return Response.json({ tracks: active.get(id) });
  });
  const wake = () => current = new CrowdMediaRegistry(ctx, env);
  wake();
  return { env, ctx, wake, provider: mediaProvider(env), active, closed, machineStops: () => machineStops,
    advance(ms) { now += ms; }, alarm() { return alarm; }, lose() { lost = true; } };
}

const key = slot => ({ run, slot, machine: 0, serial: 1, until: 20000, batch: -1 });
test("contract: isolated SFU ownership survives wake, atomically renews the entire inventory and independently expires", async t => {
  const h = local(t), p = h.provider;
  for (const override of [{ ENVIRONMENT: "production" }, { ROOM: {} }, { CROWD_SFU_SECRET: "" },
    { CROWD_SFU_APP: "7a612c25157c668f433c6167adb3887e" }])
    assert.throws(() => new CrowdMediaRegistry(h.ctx, { ...h.env, ...override }));
  assert.equal(await p.client.newSession(key(0)), null);
  const changes = [];
  for (let i = 0; i < 2; i++) {
    const k = key(i);
    assert.ok(await p.arm(k));
    assert.equal(await p.arm(k), false);
    const { sessionId: id } = await p.client.newSession(k);
    h.wake();
    assert.ok(await p.register(k, id));
    assert.equal(await p.client.newSession(k), null);
    assert.equal((await p.client.establish(id, "offer")).sessionDescription.sdp, "answer");
    assert.deepEqual({ ...h.wake().counts(run) }, { sessions: i + 1, tracks: i, unknown: 0 }, "a transport alone is no track");
    assert.ok(await p.client.newTracks(id, { tracks: [{ location: "local", trackName: "tone", mid: "0" }] }));
    changes.push({ id, previous: k, next: { ...k, serial: 2, until: 26000 } });
  }
  // Only a session of this run, and never by a name that an object's stub answers itself.
  for (const [id, sdp] of [["other", "offer"], [changes[0].id, null], [changes[0].id, "v".repeat(131073)]])
    assert.equal(await p.client.establish(id, sdp), null);
  assert.equal(CrowdMediaRegistry.prototype.connect, undefined);
  h.advance(6000);
  assert.equal(await p.renew(run, changes.slice(0, 1)), false);
  assert.equal(await p.renew(run, [changes[0], changes[0]]), false);
  assert.equal(h.alarm(), 20000);
  assert.ok(await p.renew(run, changes));
  assert.equal(await p.renew(run, changes), false);
  assert.equal(h.alarm(), 26000);
  h.advance(10000);
  await h.wake().alarm();
  assert.ok(h.machineStops());
  assert.equal(h.closed.size, 2);
  assert.equal(await p.client.establish(changes[0].id, "offer"), null);
  assert.equal(await p.status(run), null);
  h.active.clear();
  await h.wake().alarm();
  assert.deepEqual(await p.status(run), { run, fenced: true, sessions: 0, tracks: 0 });
  assert.equal(await p.arm({ ...key(0), until: 31000 }), false);
});

test("regression: a copied registry renewal joins the swap its first send made and keeps the deadlines that swap replaced", async t => {
  const h = local(t), p = h.provider;
  await p.arm(key(0));
  const { sessionId: id } = await p.client.newSession(key(0));
  const change = (serial, until, next = 26000) => [{ id, previous: { ...key(0), serial, until }, next: { ...key(0), serial: serial + 1, until: next } }];
  const settle = () => new Promise(resolve => setImmediate(resolve));
  // The swap is stored and its alarm is not confirmed yet. Neither send may be answered before it is.
  const { setAlarm } = h.ctx.storage;
  let confirm, alarms = 0;
  h.ctx.storage.setAlarm = at => { alarms++; return new Promise(resolve => { confirm = () => resolve(setAlarm(at)); }); };
  h.advance(6000);
  const replies = [], send = (...args) => p.renew(run, ...args).then(ok => replies.push(ok));
  const first = change(1, 20000);
  send(first, "one");
  await settle();
  send(structuredClone(first), "one");
  await settle();
  assert.deepEqual([replies, alarms], [[], 1]);
  confirm();
  await settle();
  assert.deepEqual([replies, h.alarm()], [[true, true], 26000]);
  // The same round cannot carry other changes, and another round cannot repeat this one's.
  for (const bad of [change(1, 20001), change(1, 20000, 25999), change(2, 26000, 26001), [...first, ...first], []]) assert.equal(await p.renew(run, bad, "one"), false);
  assert.equal(await p.renew("c".repeat(32), first, "one"), false);
  assert.equal(await p.renew(run, first, "two"), false);
  // The old deadline still binds the repeat, though the renewed session lives on.
  h.advance(3999);
  assert.equal(await p.renew(run, first, "one"), true);
  h.advance(1);
  assert.equal(await p.renew(run, first, "one"), false);
  h.ctx.storage.setAlarm = setAlarm;
  const second = change(2, 26000, 30000);
  assert.equal(await p.renew(run, second, "two"), true);
  // A late first send of an older round, and a repeat to a registry that restarted, change nothing.
  assert.equal(await p.renew(run, first, "one"), false);
  h.wake();
  assert.equal(await p.renew(run, second, "two"), false);
  assert.equal(await p.register({ ...key(0), serial: 3, until: 30000 }, id), true);
});

test("regression: after eight retries only a terminal provider GET retires an exhausted fenced handle", async t => {
  const h = local(t), p = h.provider;
  for (let i = 0; i < 2; i++) {
    assert.ok(await p.arm(key(i)));
    assert.ok(await p.client.newSession(key(i)));
  }
  assert.equal(await h.wake().recheck(run), null);
  await p.fence(run);
  assert.equal((await h.wake().recheck(run)).checked, 0);
  const first = h.alarm();
  for (let i = 0; i < 8; i++) {
    h.advance(h.alarm() - Date.now());
    await h.wake().alarm();
    assert.equal(await p.status(run), null);
  }
  assert.equal(Date.now() - first, 85000);
  assert.equal(await h.wake().recheck("wrong"), null);
  h.active.delete("s1");
  const timeout = AbortSignal.timeout;
  const deadlines = t.mock.method(AbortSignal, "timeout", ms => timeout(ms));
  const owner = h.wake();
  const reports = await Promise.all([owner.recheck(run), owner.recheck(run)]);
  assert.deepEqual(deadlines.mock.calls.map(c => c.arguments[0]), [8000, 8000]);
  assert.equal(reports[0].checked + reports[1].checked, 2);
  assert.equal(reports[0].gone + reports[1].gone, 1);
  assert.equal(reports[0].present + reports[1].present, 1);
  assert.equal((await h.wake().recheck(run)).checked, 0);
  assert.equal(await p.status(run), null);
});

test("rule: an allocation with no session response blocks zero cleanup even after a cold wake", async t => {
  const h = local(t), p = h.provider;
  assert.ok(await p.arm(key(0)));
  h.lose();
  await assert.rejects(p.client.newSession(key(0)), /ambiguous/);
  assert.equal(await p.fence(run), null);
  assert.equal((await h.wake().recheck(run)).unknown, 1);
  await h.wake().alarm();
  assert.equal(await p.status(run), null);
});
