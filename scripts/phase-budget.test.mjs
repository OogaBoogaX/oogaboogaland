// Exercise the private operator's real filesystem ledger with disjoint synthetic counters.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { boundWindow, exposure, phaseQuote, phaseReserve, prepaidMeter, meter, openCampaign, reserveJob, zeroUsage } from "./phase-budget.mjs";

const run = "a".repeat(32), second = "b".repeat(32);
const window = (start, n, tail = 0) => ({ run, start, end: start + 1000,
  cumulative: { ...zeroUsage(), otherMicros: n }, tail: { ...zeroUsage(), otherMicros: tail } });
const cleared = { run, fenced: true, remaining: { grants: 0, leases: 0, machines: 0, tracks: 0, sessions: 0 } };
function ledger(t, prior = 0, policy) {
  const dir = mkdtempSync(join(tmpdir(), "phase-budget-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "budget.jsonl");
  openCampaign(file, { ...zeroUsage(), otherMicros: prior }, policy);
  return file;
}

test("rule: absolute exposure counts awake objects, received frames, rows, CPU and media without allowances", () => {
  const u = zeroUsage();
  assert.equal(exposure(u), 0);
  assert.equal(exposure({ ...u, received: 20000000 }), 150000);
  assert.equal(exposure({ ...u, received: 20000000, upgrades: 1 }), 300000);
  assert.equal(exposure({ ...u, objectMs: 7812500000 }), 12500000);
  assert.equal(exposure({ ...u, objectMs: 7812500001 }), 25000000);
  assert.equal(exposure({ ...u, rowsWritten: 1000001, rowsRead: 3 }), 2001000);
  const bounded = boundWindow({ ms: 1000, objects: 4, tracks: 2, wireKbps: 96, machines: 1,
    hourlyMicros: 250000, calls: { ...u, workerRequests: 2 }, cpuLimitMs: 10 });
  assert.equal(bounded.mediaBytes, 24000);
  assert.equal(bounded.objectMs, 4000);
  assert.equal(bounded.workerCpuMs, 20);
  assert.equal(bounded.machineMicros, 70);
  assert.throws(() => exposure({ ...u, rowsRead: undefined }));
});

test("contract: precharge before first lease, reject concurrent or repeated starts and require a clean inventory", t => {
  const file = ledger(t, 17000000), now = Date.now();
  const max = { ...zeroUsage(), otherMicros: 8000000 };
  assert.throws(() => openCampaign(file, zeroUsage()));
  assert.throws(() => reserveJob(file, run, { ...max, http: 1 }));
  assert.throws(() => reserveJob(file, run, max, "reviewed48"), /policy/);
  const job = reserveJob(file, run, max);
  assert.throws(() => reserveJob(file, second, max));
  assert.equal(job.observe(window(now - 3000, 1000000)).warn, true);
  assert.equal(job.observe(window(now - 2000, 3000000, 2000000)).action, "drain");
  assert.equal(job.observe(window(now - 1000, 3000000)).action, "drain");
  const actual = { ...zeroUsage(), otherMicros: 3000000 };
  assert.throws(() => job.settle(actual, { ...cleared, fenced: false }));
  assert.equal(job.settle(actual, cleared), 20000000);
  assert.throws(() => reserveJob(file, second, zeroUsage()));
});

test("rule: gaps, regression and stale evidence latch shutdown before another lease", t => {
  const now = Date.now();
  for (const bad of [window(now - 1000, 0), window(now - 1500, 1), window(now - 7000, 1), window(now - 1000, 1, 2)]) {
    const file = ledger(t), job = reserveJob(file, run, { ...zeroUsage(), otherMicros: 2 });
    job.observe(window(now - 2000, 1));
    assert.throws(() => job.observe(bad));
    assert.throws(() => job.observe(window(now - 1000, 2)));
    assert.throws(() => reserveJob(file, second, zeroUsage()));
  }
});

test("contract: every interval charges quiet peers and requires each owner exactly once", t => {
  const start = Date.now() - 3000, owners = ["motion", "media"];
  const bounds = { objects: 5, tracks: 2, wireKbps: 128, machines: 0, hourlyMicros: 0, cpuLimitMs: 10 };
  const tail = { ...zeroUsage(), otherMicros: 100000 };
  const maximum = { ...tail, objectMs: 15000, mediaBytes: 96000, rowsWritten: 8 };
  const open = () => meter(reserveJob(ledger(t), run, maximum), { run, start, owners, bounds, tail });
  const sample = (start, ids = owners) => ({ run, start, end: start + 1000, readings: ids.map(owner =>
    ({ owner, run, start, end: start + 1000, complete: true, delta: { ...zeroUsage(), rowsWritten: 1 } })) });
  const next = open();
  assert.equal(next(sample(start)).cumulative.objectMs, 5000);
  const second = next(sample(start + 1000));
  assert.equal(second.cumulative.mediaBytes, 64000);
  assert.equal(second.cumulative.rowsWritten, 4);
  for (const ids of [["motion"], ["motion", "motion"], ["media", "other"]]) {
    const read = open();
    assert.throws(() => read(sample(start, ids)));
    assert.throws(() => read(sample(start)));
  }
});

test("contract: delayed provider reporting keeps the full reviewed ceiling and rejects stale owner reads", t => {
  const now = Date.now(), start = now - 2000, media = second;
  const maximum = Object.fromEntries(Object.keys(zeroUsage()).map(k => [k, 100]));
  const file = ledger(t), job = reserveJob(file, run, maximum);
  const observe = prepaidMeter(job, { run, media, start, maximum, owners: ["room", "registry"] });
  const sample = (start, frames) => ({
    run, start, end: start + 1000,
    readings: ["room", "registry"].map(owner => ({ owner, run, media, at: start + 999, start, end: start + 1000,
      observed: owner === "room" ? { received: frames } : { mediaBytes: 10 } }))
  });
  const first = observe(sample(start, 10));
  assert.equal(first.reading.spentMicros + first.reading.tailMicros, exposure(maximum));
  const bad = sample(start + 1000, 12);
  bad.readings[0].at = start;
  assert.throws(() => observe(bad));
  assert.throws(() => observe(sample(start + 1000, 20)));
  assert.throws(() => reserveJob(file, media, maximum));
});

test("regression: prepaid200 binds one meter to the entire reservation through settlement", t => {
  const start = Date.now() - 1000, policy = "prepaid200";
  const maximum = Object.fromEntries(Object.keys(zeroUsage()).map(k => [k, 100]));
  const file = ledger(t, 30000000, policy);
  const job = reserveJob(file, run, maximum, policy);
  const setup = { run, start, media: second, maximum, owners: ["room"] };
  assert.throws(() => meter(job, { ...setup, tail: maximum, bounds: {} }), /prepaid/);
  assert.throws(() => job.observe(window(start, 1)), /prepaid/);
  assert.throws(() => prepaidMeter(job, { ...setup, maximum: { ...maximum, rpc: 99 } }), /reservation/);
  const observe = prepaidMeter(job, setup);
  assert.throws(() => prepaidMeter(job, setup));
  const reading = observe({ run, start, end: start + 1000, readings: [
    { owner: "room", run, media: second, at: start, start, end: start + 1000, observed: { received: 1 } }
  ] });
  assert.equal(reading.reading.spentMicros + reading.reading.tailMicros, job.peak);
  assert.throws(() => job.settle(reading.cumulative, cleared));
  assert.equal(job.settle(maximum, cleared), job.peak);
  assert.equal(reserveJob(file, second, maximum, policy).before, job.peak);
});

test("regression: one prepaid owner cannot hide another owner’s reset or missing counter", t => {
  const start = Date.now() - 2000, policy = "prepaid200";
  const maximum = Object.fromEntries(Object.keys(zeroUsage()).map(k => [k, 250]));
  const owners = ["room", "registry"];
  const sample = (start, a, b) => ({ run, start, end: start + 1000,
    readings: owners.map((owner, i) => ({ owner, run, media: second, at: start, start, end: start + 1000,
      observed: i ? { received: b } : a })) });
  for (const change of [{ received: 0 }, { rpc: 1 }]) {
    const file = ledger(t, 0, policy), job = reserveJob(file, run, maximum, policy);
    const read = prepaidMeter(job, { run, start, media: second, maximum, owners });
    const first = sample(start, { received: 100 }, 100);
    read(first);
    first.readings[0].observed.received = 0;
    assert.throws(() => read(sample(start + 1000, change, 210)), /regression/);
    assert.throws(() => job.settle(maximum, cleared));
    assert.throws(() => reserveJob(file, second, maximum, policy));
  }
});

test("rule: a prepaid series checks earlier holds even if its final price fits the stop limit", () => {
  const spec = { players: 16, receivers: 4, machines: 1, minutes: 15, id: "first" };
  const limits = { seconds: 1020, homes: 2, batches: 24576, picks: 49024 };
  const cases = [{ spec, limits }, { spec: { ...spec, id: "second" }, limits }];
  const initial = phaseQuote(cases, zeroUsage());
  const setup = { ...zeroUsage(), otherMicros: 20000000 - initial.rows[0].peak };
  const proposed = phaseQuote(cases, setup);
  assert.equal(proposed.rows[0].peak, 20000000);
  assert.equal(proposed.rows[1].before, proposed.rows[0].peak);
  assert.equal(proposed.rows[1].gate, "hold");
  assert.equal(proposed.firstBlocked, "second");
  assert.ok(proposed.total < 25000000);
  assert.equal(phaseQuote(cases, setup, "reviewed48").firstBlocked, null);
  // The extended final-case allowance never opens a new job at $40.
  const held = { ...setup, otherMicros: 40000000 - initial.rows[0].peak };
  assert.equal(phaseQuote(cases, held, "reviewed60").firstBlocked, "second");
  assert.equal(phaseQuote(cases, held, "reviewed60-two-blocks").firstBlocked, null);
  const secondBlock = { ...held, otherMicros: 54000000 - initial.rows[0].peak };
  assert.equal(phaseQuote(cases, secondBlock, "reviewed60-two-blocks").firstBlocked, "second");
  assert.equal(phaseQuote(cases, secondBlock, "prepaid200").firstBlocked, null);
  const atCeiling = { ...setup, otherMicros: 200000000 - initial.rows[0].peak };
  assert.equal(phaseQuote(cases, atCeiling, "prepaid200").firstBlocked, "first");
  const larger = { ...spec, players: 32, machines: 2 };
  const pair = phaseQuote([{ spec: larger, limits }], zeroUsage()).rows[0].budget;
  assert.equal(pair.operator, initial.rows[0].budget.operator);
  // A delayed group charges one more ingress and a pulse on every machine,
  // at most once per hold minute, even if one reply never arrives.
  assert.equal(pair.operator, 18340 + 15);
  assert.equal(pair.pulses, 20800 + 2 * 15);
  // One request a minute may use all the calls the service can add, and six more can be out.
  assert.equal(pair.repeats, 10 * 21);
  assert.equal(pair.monitors, 510);
  assert.equal(pair.membership, 10912);
  assert.equal(pair.extensions, 2208);
  assert.equal(pair.polls, 4800);
  assert.equal(pair.maximum.workerRequests, 23140 + 15);
  assert.equal(pair.bounds.ms, 1200000);
  assert.equal(pair.maximum.rpc, 363863);
  assert.ok(pair.maximum.rpc > initial.rows[0].budget.maximum.rpc);
  assert.equal(proposed.total, exposure(proposed.cumulative));
  assert.throws(() => phaseQuote([{ spec, limits: { ...limits, homes: 0 } }], setup));
});

test("rule: a linked case reserves both paths for every repeated call", () => {
  const spec = { players: 32, receivers: 4, machines: 2, minutes: 15 };
  const limits = { seconds: 1020, homes: 2, batches: 24576, picks: 49024 };
  const plain = phaseReserve(spec, limits).maximum, linked = phaseReserve(spec, { ...limits, links: true }).maximum;
  assert.deepEqual(phaseReserve(spec, { ...limits, links: false }).maximum, plain);
  assert.equal(linked.received - plain.received, 4 * 49152 + 2 * 98048);
  assert.equal(linked.upgrades - plain.upgrades, 49152 + 98048);
  assert.deepEqual({ ...linked, received: 0, upgrades: 0 }, { ...plain, received: 0, upgrades: 0 });
  assert.throws(() => phaseReserve(spec, { ...limits, links: 1 }), /limits/);
});
