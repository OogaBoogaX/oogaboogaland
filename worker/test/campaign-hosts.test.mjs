// Private ingress only. No browser processes, requests to providers or live credentials.
import test from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-host.mjs";
import { sha256Hex } from "../src/crypto.js";
import { machineClient } from "../../scripts/campaign-browser.mjs";
const { default: gateway, CampaignHosts } = await import("../src/campaign-hosts.js");

test("contract: a browser machine consumes only its own slots, two connections each, and all hosts must exit before the zero receipt", async () => {
  const run = "a".repeat(32), creds = ["b".repeat(43), "c".repeat(43)];
  const store = new Map();
  let ready, sealed = false, receipt = null, owner, lanes = [];
  const ctx = { id: { name: run }, blockConcurrencyWhile: fn => (ready = fn()),
    storage: { get: k => store.get(k), put: (k, v) => store.set(k, v), setAlarm() {},
      list: ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix))) } };
  const state = { plan: { run, players: 200, machines: 2, publishers: 1, deadline: Date.now() + 60000 },
    monitor: { samples: 1, at: Date.now() } };
  const env = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev",
    CROWD_RUN: run, HOST_DIGESTS: (await Promise.all(creds.map(sha256Hex))).join(","),
    HOSTS: { getByName: () => owner }, CONTROLLER: { getByName: () => ({ command: () => state }) },
    INVENTORY: { async fence() { sealed = true; } },
    READBACK: { async confirm(name, row) { assert.ok(sealed); assert.equal(name, run); receipt = row; return true; } },
    BROWSERS: { fetch(req) {
      assert.equal(req.headers.get("authorization"), null);
      assert.equal(req.headers.get("origin"), null);
      assert.equal(req.headers.get("x-slot"), "99");
      assert.equal(req.headers.get("x-run"), run);
      lanes.push(req.headers.get("x-lane"));
      return new Response("authorized");
    } } };
  const wake = async () => { owner = new CampaignHosts(ctx, env); await ready; };
  const send = (path, machine = 0, extra, config = env) => gateway.fetch(new Request("https://private.invalid/" + path, {
    method: path === "closed" ? "POST" : "GET", headers: { "x-run": run, "x-machine": String(machine),
      authorization: "Bearer " + creds[machine], upgrade: "websocket", "x-lane": "0", ...extra }
  }), config);
  await wake();
  assert.equal((await send("claim")).status, 404);
  state.heartbeatUntil = Date.now() + 25000;
  assert.equal((await send("claim", 0, {}, { ...env, ENVIRONMENT: "production" })).status, 404);
  assert.equal((await send("claim", 0, { authorization: "Bearer " + creds[1] })).status, 404);
  assert.equal((await send("claim", 0, { origin: "https://private.invalid" })).status, 404);
  assert.equal((await (await send("claim")).json()).end, 100);
  assert.equal((await (await send("claim", 1)).json()).first, 100);
  assert.equal((await send("peer/100")).status, 404);
  assert.equal(await owner.consume(0, NaN, 0), false);
  assert.equal((await send("peer/099")).status, 404);
  for (const lane of ["", "2", "00", "0, 1", "-1"]) assert.equal((await send("peer/99", 0, { "x-lane": lane })).status, 404);
  for (const lane of [undefined, 2, "0", NaN]) assert.equal(await owner.consume(0, 99, lane), false);
  assert.equal((await send("peer/99")).status, 200);
  assert.equal((await send("peer/99")).status, 404);
  assert.equal((await send("peer/99", 0, { "x-lane": "1" })).status, 200);
  assert.deepEqual(lanes, ["0", "1"]);
  await wake();
  assert.equal((await send("claim")).status, 404);
  // Neither connection opens again, whichever of the two went.
  for (const lane of ["0", "1"]) assert.equal((await send("peer/99", 0, { "x-lane": lane })).status, 404);
  state.heartbeatUntil = Date.now() - 1;
  assert.equal((await send("watch")).status, 404);
  assert.equal((await send("peer/1")).status, 404);
  assert.equal((await send("closed")).status, 200);
  assert.equal(receipt, null);
  await wake();
  assert.equal((await send("closed", 1)).status, 200);
  assert.equal(receipt.machines, 0);
  assert.equal(receipt.fenced, true);
  assert.throws(() => machineClient("http://private.invalid", run, 0, creds[0]));
  assert.throws(() => machineClient("https://user:pw@private.invalid", run, 0, creds[0]));
});

test("contract: small browser assignments require a signed Phase B plan and partition the last slot", async () => {
  const run = "a".repeat(32), now = Date.now(), store = new Map();
  const state = { plan: { run, players: 16, machines: 3, publishers: 2, deadline: now + 60000 },
    heartbeatUntil: now + 30000, monitor: { at: now, samples: 1 } };
  let ready;
  const owner = new CampaignHosts({ id: { name: run }, blockConcurrencyWhile: fn => (ready = fn()),
    storage: { get: k => store.get(k), put: (k, v) => store.set(k, v), setAlarm() {} } },
  { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev",
    CROWD_RUN: run, HOST_DIGESTS: "a,b,c", CONTROLLER: { getByName: () => ({ command: () => state }) } });
  await ready;
  assert.equal(await owner.claim(0, 3), null);
  state.mediaScenario = "phase-b";
  for (let n = 0; n < 3; n++) {
    const { first, end } = await owner.claim(n, 3);
    assert.deepEqual([first, end], [[0, 5], [5, 10], [10, 16]][n]);
  }
  assert.equal(await owner.consume(2, 16, 0), false);
  assert.equal(await owner.consume(2, 15, 0), true);
  assert.equal(await owner.consume(2, 15, 0), false);
});
