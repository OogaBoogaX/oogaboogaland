// A preflight must reject incomplete private inventory before starting either controller.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { liveHost, reviewDigest } from "./phase-live.mjs";
import { phaseBindings } from "./phase-bindings.mjs";
import controls from "../worker/src/phase-control.js";
import { preflight } from "./phase-b.mjs";

test("rule: a different layout or an absent cost review cannot authorize the next Phase B case", () => {
  const spec = { id: "32-packed", machines: 2, receivers: 8, inspect: false };
  const evidence = { priorReceipt: "baseline", reviewedReserve: "review", ownerFeed: true, hazardFeed: true,
    privateBrowsers: true, caseId: spec.id, machines: 2, receivers: 8, inspector: false };
  assert.deepEqual(preflight(spec, evidence), []);
  for (const key of Object.keys(evidence)) assert.ok(preflight(spec, { ...evidence, [key]: null }).length);
  assert.ok(preflight({ ...spec, inspect: true }, evidence).length);
  assert.ok(preflight({ ...spec, id: "32-distributed" }, evidence).length);
});

const protocol = "a".repeat(32), media = "b".repeat(32);
test("contract: only the correct private key can operate its assigned lane", async () => {
  const reader = "r".repeat(43), operator = "o".repeat(43);
  const hash = key => createHash("sha256").update(key).digest("hex");
  const config = phaseBindings(protocol, media, hash(reader));
  assert.ok(!config.vars.OPERATOR_HASH && !config.services.some(s => s.binding === "GENERATORS"));
  const calls = [];
  const env = { ...config.vars, P_CONTROL: { getByName: () => ({
    command(run, op) { calls.push(op); return { run }; }
  }) } };
  async function request(key, op, run = protocol) {
    const req = new Request("https://private.invalid/protocol", { method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({ run, op }) });
    return (await controls.fetch(req, env)).status;
  }
  assert.equal(await request(reader, "status"), 200);
  assert.equal(await request(operator, "start"), 404);
  env.OPERATOR_HASH = hash(operator);
  assert.equal(await request(reader, "start"), 404);
  assert.equal(await request(operator, "start", media), 404);
  assert.equal(await request(operator, "start"), 200);
  env.ENVIRONMENT = "production";
  assert.equal(await request(operator, "start"), 404);
  assert.deepEqual(calls, ["status", "start"]);
});

test("rule: live observations require paired guards, a reviewed ledger and measured placement", async t => {
  const now = 10000, start = now - 2000;
  t.mock.method(Date, "now", () => now);
  const spec = { receivers: 4, radius: 5, layout: "packed", players: 16 };
  const observed = { players: 16, homes: 1, owners: 1, outside: 16, moving: 16, inner: 14, outer: 2,
    inspect: false, duplicates: 0, excess: 0, failures: 0, repairs: 0 };
  const inventory = { sessions: 6, tracks: 8, unknown: 0 };
  const side = (run, counters) => ({ run, at: now, counters,
    state: { plan: { run }, reason: null, heartbeatUntil: now + 1000, actual: { micros: 1 },
      reserved: { micros: 1 }, monitor: { samples: 1, at: start } },
    guard: { run, until: now + 1000, attempts: 0, cleanupPending: false, lastCostMs: start } });
  const p = side(protocol, observed), m = side(media, inventory);
  const link = { protocol, media, requests: () => 8, p: { inspect: () => p },
    m: { inspect: () => m, browser: { step: (_, action) => ({ result: action === "begin" ||
      { ...inventory, rtpBytes: 654 } }) } }, probe: () => ({ authenticatedMachines: 2, controlKey: true }) };
  const profile = { protocol: { plan: { run: protocol }, config: { x: 0, z: 0, arrivalMs: 0 } },
    media: { plan: { run: media, machines: 2 } }, tree: "e".repeat(40), operator: "fixture",
    evidence: { isolated: true, shadowWriteBindings: 0, priorReceipt: "offline", reviewedReserve: "test" } };
  const review = { reviewer: "fixture2", digest: reviewDigest(spec, profile, new URL(import.meta.url)) };
  const host = liveHost(link, profile, review, () => {});
  await assert.rejects(host.verify(spec, new URL("./phase-live.mjs", import.meta.url)), /Unreviewed/);
  await host.verify(spec, new URL(import.meta.url));
  await host.media.browser.step(media, "begin");
  await host.media.browser.step(media, "sample");
  const sample = () => host.window(protocol, start, now - 5, [{ opened: 16, frames: 12 }], true);
  const report = await sample();
  assert.deepEqual(report.readings.map(r => r.observed), [{ upgrades: 16, received: 12 },
    { mediaBytes: 654 }, { workerRequests: 8 }]);
  observed.duplicates++;
  assert.equal((await sample()).hazards.duplicateOwners, 1);
  observed.inner = 2;
  observed.outer = 14;
  const approach = await host.window(protocol, start, now - 5, [{ opened: 16, frames: 12 }], false);
  assert.equal(approach.placement.ready, false);
  assert.equal(approach.placement.layout, null);
  await assert.rejects(sample(), /layout/);
  delete inventory.sessions;
  await assert.rejects(sample(), /counters/);
  m.guard.lastCostMs--;
  await assert.rejects(sample(), /Stale/);
});
