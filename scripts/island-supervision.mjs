// Local-only cross-draft contract. No network or grant material. Fake the
// clock, provider deltas, storage and inventory. Never export a staged record.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assess, importCosts, template, watchCampaign } from "./multiplayer-rollout.mjs";

const [, , campaign, costs = campaign, inspect = campaign] = process.argv;
if (!campaign) throw new Error("Pass one trusted combined checkout or the campaign, cost and Inspector checkouts");
globalThis.fetch = () => { throw new Error("Offline only"); };
const load = (root, path) => import(pathToFileURL(resolve(root, path)));
await load(campaign, "worker/test/cloudflare-host.mjs");
const { CrowdController, CrowdGuard } = await load(campaign, "worker/src/crowd-controller.js");
const { CROWD_ORIGIN } = await load(campaign, "worker/src/crowd-fixtures.js");
const { empty, operationsFeed, settle } = await load(costs, "scripts/island-costs.mjs");
const { deliverUsage } = await load(inspect, "worker/src/inspect-owners.js");

function context(name) {
  const data = new Map();
  return { id: { name }, blockConcurrencyWhile: work => work(),
    storage: { get: k => structuredClone(data.get(k)), put: (k, v) => data.set(k, structuredClone(v)), setAlarm() {} } };
}
const startMs = 60000, run = "a".repeat(32), limit = { frames: 1000, bytes: 200000, micros: 100000 };
let now = startMs;
Date.now = () => now;
const plan = { run, opens: now, startBefore: now + 1000, deadline: now + 60000, seed: 1, players: 2, machines: 1,
  publishers: 0, maxLagMs: 100, forecastMicros: 10000, limit };
const env = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: CROWD_ORIGIN,
  CROWD_GRANT: JSON.stringify({ plan, operatorSha256: "0".repeat(64) }),
  CROWD_CONTROLLER: { getByName: () => controller }, CROWD_GUARD: { getByName: () => guard },
  CROWD_CLEANUP: { release: run => ({ run, fenced: true,
    remaining: { grants: 0, leases: 0, sessions: 0, tracks: 0, machines: 0 } }) } };
const controller = new CrowdController(context("campaign"), env), guard = new CrowdGuard(context("guard"), env);
assert.equal((await controller.command(run, "start")).phase, "arrive");
let cpu = 0;
const privateHost = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", ISLAND_PRESSURE_LIMITS: "fixture",
  ROOM: { getByName: () => ({ reportIslandCpu(sample) { cpu += sample.cpuMs; return true; } }) } };
const prior = empty(), storage = { freeWrites: 0, freeReads: 0, writeMillion: 1, readMillion: 1 };
const deliver = operationsFeed(controller, { reportIslandUsage: w => deliverUsage(privateHost, w) },
  { runId: run, startMs, prior, storage });
const watch = watchCampaign(controller, guard, { environment: env.ENVIRONMENT, runId: run, startMs,
  machines: 1, maxLagMs: 100, capMicros: limit.micros, drainMicros: 500 }, deliver);
const hazards = Object.fromEntries(Object.keys(template(0).hazards).map(k => [k, 0]));
const { objectRequests, ...otherUnits } = empty();
const observed = { runId: run, startMs, counters: { ordinary: 0, rpc: 0, received: 0, otherUnits } };
const sample = async i => {
  now += 2000;
  observed.counters.ordinary += 2;
  Object.assign(otherUnits, { vmHours: i * 2000 / 3600000, playerHours: (i - 1) * 4000 / 3600000,
    durationGBs: i * 0.256 });
  const usage = { run, start: now - 2000, end: now, owners: [{ owner: 1, requests: 2, errors: 0, cpuMs: 1,
    wallMs: 2, rowsRead: 0, rowsWritten: 0, durationGBs: 0.256 }], counters: observed.counters,
    rows: { inputBatches: 0, frameWrites: 0, rowsRead: 0, rowsWritten: 0 }, tail: empty() };
  const generators = i === 1 ? [] : [{ run, machine: 0, sequence: i, peakLag: 5, online: 2, stopped: false, saturated: false }];
  return watch({ usage, generators, hazards });
};
assert.equal((await sample(1)).action, "watch");
const lease = await controller.reserve({ run, machine: 0, serial: 0, lagMs: 0,
  want: { frames: 100, bytes: 2000, micros: 100 } });
assert.equal((await sample(2)).action, "watch");
assert.equal((await sample(3)).action, "drain");
assert.equal(cpu, 3);
assert.equal(await controller.reserve({ run, machine: 0, serial: lease.serial, playerMs: 8000,
  used: { frames: 16, bytes: 1000, micros: 40 }, lagMs: 5 }), null);
await guard.alarm();
const settlement = await controller.result(run);
assert.equal(settlement.reason, "drained");
assert.equal(settlement.cleanup.confirmedMs, now);
observed.endMs = now;
const forecast = { runId: run, startMs, endMs: now, units: { ...otherUnits, objectRequests: 6 } };
const network = { runId: run, startMs, endMs: now, fallbackRpc: 0, receivedBatches: 0,
  transport: { opens: 0, messages: 0, bytes: 0, replies: 0, failures: 0, baselines: 0, reconnects: 0 },
  balancing: { moves: 0, repairs: 0, overflows: 0 } };
const report = settle({ prior, runs: [{ settlement, observed, forecast, network }], month: [{ players: 2, hours: 720 }] });
const held = importCosts(0, JSON.stringify(report));
assert.equal(assess([held]).decision, "hold");
console.log("Offline contract passed. Three windows, one automatic drain, cleanup verified, rollout held.");
