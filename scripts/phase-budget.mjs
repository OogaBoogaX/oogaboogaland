// Private operator only. One serial ledger for the entire five-hour campaign.
// Use integer billing units, including setup, failed runs and teardown. A
// process crash leaves the whole outstanding job charged and blocks a restart.
import { closeSync, fsyncSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { MOST } from "../worker/src/fresh-call.js";

const fields = ["http", "rpc", "alarms", "upgrades", "received", "objectMs", "rowsRead", "rowsWritten",
  "byteMonths", "workerRequests", "workerCpuMs", "mediaBytes", "machineMicros", "otherMicros"];
const valid = x => Number.isSafeInteger(x) && x >= 0;
const fail = reason => { throw new Error(reason); };
const row = fn => Object.fromEntries(fields.map(k => [k, fn(k)]));
export const zeroUsage = () => row(() => 0);
export const limits = Object.freeze({ warn: 18000000, hold: 20000000, drain: 22000000, stop: 25000000 });
const expanded = Object.freeze({ warn: 32000000, hold: 40000000, drain: 44000000, stop: 48000000 });
const extended = Object.freeze({ ...expanded, drain: 56000000, stop: 60000000 });
const twoBlocks = Object.freeze({ ...extended, hold: 54000000 });
// Only for fully reserved private cases under a separately reviewed
// campaign ceiling. Each peak already includes the entire cleanup tail.
const prepaid200 = Object.freeze({ warn: 32000000, hold: 200000000, drain: 200000000, stop: 200000000 });
export function campaignLimits(policy) {
  if (policy === "prepaid200") return prepaid200;
  if (policy === undefined) return limits;
  if (policy === "reviewed48") return expanded;
  if (policy === "reviewed60") return extended;
  if (policy === "reviewed60-two-blocks") return twoBlocks;
  fail("Unknown campaign policy");
}
function check(a) {
  if (!a || !fields.every(k => Object.hasOwn(a, k) && valid(a[k])) || Object.keys(a).length !== fields.length)
    fail("Missing or unknown billing counter");
  return a;
}
function add(a, b) {
  check(a);
  check(b);
  return check(row(k => a[k] + b[k]));
}
const fits = (a, b) => fields.every(k => a[k] <= b[k]);
const ceil = (n, d) => (n + d - 1n) / d;

// No credit for shared allowances or already-open blocks. Charge a storage
// block even for a single additional SQLite write. Count alarms both as a
// request when fired and a row written every time they are scheduled.
export function exposure(usage) {
  const u = Object.fromEntries(Object.entries(check(usage)).map(([k, n]) => [k, BigInt(n)]));
  const requests = u.http + u.rpc + u.alarms + u.upgrades + ceil(u.received, 20n);
  const total = ceil(requests, 1000000n) * 150000n +
    ceil(u.objectMs * 128n, 1000000000000n) * 12500000n +
    ceil(u.rowsRead, 1000000n) * 1000n + ceil(u.rowsWritten, 1000000n) * 1000000n +
    ceil(u.byteMonths, 1000000000n) * 200000n +
    ceil(u.workerRequests * 3n, 10n) + ceil(u.workerCpuMs, 50n) +
    ceil(u.mediaBytes, 20000n) + u.machineMicros + u.otherMicros;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) fail("Cost overflow");
  return Number(total);
}

// Bound a complete interval, including silence, from enforced ceilings.
// Count all activated objects for the entire interval. Include protocol
// overhead, retransmissions and relay copies in the approved wire rate.
export function boundWindow({ ms, objects, tracks, wireKbps, machines, hourlyMicros, calls, cpuLimitMs }) {
  check(calls);
  if (![ms, objects, tracks, wireKbps, machines, hourlyMicros, cpuLimitMs].every(valid) ||
      !ms || !objects || tracks && !wireKbps || machines && !hourlyMicros ||
      calls.workerRequests && !cpuLimitMs) fail("Invalid exposure window");
  const u = { ...calls };
  u.objectMs = Math.max(u.objectMs, objects * ms);
  u.workerCpuMs = Math.max(u.workerCpuMs, calls.workerRequests * cpuLimitMs);
  u.mediaBytes = Math.max(u.mediaBytes, Number(ceil(BigInt(ms) * BigInt(tracks) * BigInt(wireKbps), 8n)));
  u.machineMicros = Math.max(u.machineMicros, Number(ceil(BigInt(ms) * BigInt(machines) * BigInt(hourlyMicros), 3600000n)));
  return check(u);
}

function save(file, record, first = false) {
  const fd = openSync(file, first ? "wx" : "a", 0o600);
  try {
    writeFileSync(fd, JSON.stringify(record) + "\n");
    fsyncSync(fd);
  } finally { closeSync(fd); }
}

// The caller holds the independent review and evidence for these bounds.
// Open once in a fresh private directory. Never replace an existing ledger.
export function openCampaign(file, setup, policy) {
  const limits = campaignLimits(policy);
  if (exposure(setup) >= limits.hold) fail("Setup already at hold threshold");
  save(file, { kind: "setup", usage: setup, policy }, true);
}

// Keep the real observer private for jobs that require prepaidMeter.
// A failed window leaves that reservation outstanding.
const prepaidJobs = new WeakMap();
export function reserveJob(file, run, maximum, policy) {
  const limits = campaignLimits(policy);
  if (typeof run !== "string" || !/^[0-9a-f]{32}$/.test(run)) fail("Bad run ID");
  const prepaid = policy === "prepaid200";
  const lock = file + ".active";
  const data = readFileSync(file, "utf8");
  if (!data.endsWith("\n")) fail("Incomplete budget ledger");
  const records = data.trimEnd().split("\n").map(line => JSON.parse(line));
  if (records.length > 38 || records.length % 2 !== 1 || records[0].kind !== "setup") fail("Unsettled campaign");
  if (records[0].policy !== policy) fail("Changed campaign policy");
  let prior = check(records[0].usage);
  for (let i = 1; i < records.length; i += 2) {
    const a = records[i], b = records[i + 1];
    if (a.kind !== "reserve" || b.kind !== "settle" || a.run !== b.run || a.run === run ||
        !fits(check(b.usage), check(a.maximum)) || prepaid && !fits(a.maximum, b.usage)) fail("Invalid or repeated settlement");
    prior = add(prior, b.usage);
  }
  const before = exposure(prior);
  maximum = { ...check(maximum) };
  if (!exposure(maximum)) fail("Empty job reservation");
  const peak = exposure(add(prior, maximum));
  if (before >= limits.hold || peak > limits.stop || prepaid && peak >= limits.stop) fail("Insufficient campaign budget");
  // A competing process with the same ledger length cannot reserve again,
  // even if it resumes after this process has already settled.
  save(lock + "." + records.length, { run }, true);
  save(file, { kind: "reserve", run, maximum, peak });
  let previous = zeroUsage(), at = 0, sealed = false, draining = false, first;
  const reservation = prepaid ? { run, maximum, bound: false, pending: false } : null;
  const job = {
    peak, before,
    observe(window) {
      if (sealed) fail("Budget closed");
      sealed = true;
      const { start, end, cumulative, tail } = window;
      if (window.run !== run || !valid(start) || !valid(end) || !start || end - start < 1000 ||
          end - start > 5000 || end > Date.now() || Date.now() - end >= 5000 || at && start !== at ||
          !fits(previous, check(cumulative)) || !fits(add(cumulative, tail), maximum))
        fail("Invalid, stale or unreserved usage");
      first ??= start;
      const spentMicros = exposure(add(prior, cumulative));
      const total = exposure(add(add(prior, cumulative), tail));
      at = end;
      previous = { ...cumulative };
      draining ||= total >= limits.drain;
      sealed = total >= limits.stop;
      return { action: sealed ? "stop" : draining ? "drain" : "watch", warn: total >= limits.warn,
        reading: { run, startMs: first, at, spentMicros, tailMicros: total - spentMicros } };
    },
    settle(usage, cleanup) {
      if (sealed || !at || cleanup?.run !== run || !cleanup.fenced ||
          !["machines", "grants", "leases", "sessions", "tracks"].every(k => cleanup.remaining?.[k] === 0) ||
          !fits(previous, check(usage)) || !fits(usage, maximum) ||
          prepaid && (reservation.pending || !fits(maximum, usage))) fail("Incomplete cleanup or settlement");
      sealed = true;
      save(file, { kind: "settle", run, usage });
      return exposure(add(prior, usage));
    }
  };
  if (prepaid) {
    reservation.observe = job.observe;
    job.observe = () => fail("Use the prepaid meter");
    prepaidJobs.set(job, reservation);
  }
  return job;
}

// Collect *deltas* from the private operator's separate owner readers. Each
// has a fixed roster and time interval. Recompute elapsed costs from start so
// splitting a window or reporting no messages never saves machine time.
export function meter(job, { run, start, owners, bounds, tail }) {
  if (prepaidJobs.has(job)) fail("Use the prepaid meter");
  if (!valid(start) || !start || !Array.isArray(owners) || !owners.length ||
      !owners.every(id => typeof id === "string" && id.length) || new Set(owners).size !== owners.length ||
      !exposure(tail)) fail("Incomplete meter configuration");
  const expected = new Set(owners);
  const rates = { ...bounds };
  const reserve = { ...tail };
  let at = start, calls = zeroUsage(), closed = false;
  return window => {
    if (closed) fail("Meter closed");
    closed = true;
    const { end, readings } = window;
    if (window.run !== run || window.start !== at || !Array.isArray(readings) ||
        readings.length !== expected.size) fail("Missing usage window");
    const pending = new Set(expected);
    for (const row of readings) {
      if (!pending.delete(row.owner) || row.run !== run || row.start !== at || row.end !== end ||
          row.complete !== true) fail("Incomplete owner reading");
      calls = add(calls, row.delta);
    }
    const cumulative = boundWindow({ ...rates, ms: end - start, calls });
    const result = job.observe({ run, start: at, end, cumulative, tail: reserve });
    at = end;
    closed = result.action === "stop";
    return { ...result, cumulative };
  };
}

// Fallback for delayed provider reports. Only a separately reviewed, enforced
// ceiling may be used. Keep the *entire* allowance reserved from launch until
// settlement. Counters are observations, never interpolated provider data.
export function prepaidMeter(job, { run, media, start, maximum, owners }) {
  const ceiling = { ...check(maximum) };
  const expected = new Set(owners);
  if (!valid(start) || !start || !Array.isArray(owners) || expected.size !== owners.length || !expected.size ||
      !owners.every(id => typeof id === "string" && id.length) ||
      !/^[0-9a-f]{32}$/.test(media) || media === run ||
      !fields.every(k => ceiling[k] > 0 || k === "machineMicros"))
    fail("Incomplete prepaid ceiling");
  const reservation = prepaidJobs.get(job);
  if (reservation) {
    if (reservation.bound || reservation.run !== run || !fits(ceiling, reservation.maximum) ||
        !fits(reservation.maximum, ceiling)) fail("Unmatched prepaid reservation");
    reservation.bound = true;
  }
  const previous = new Map();
  let at = start, closed = false;
  return window => {
    if (closed) fail("Prepaid meter closed");
    closed = true;
    if (reservation) reservation.pending = true;
    const { readings, end } = window;
    if (window.run !== run || window.start !== at || !Array.isArray(readings) || readings.length !== expected.size)
      fail("Missing prepaid observations");
    const pending = new Set(expected);
    let actual = zeroUsage();
    for (const r of readings) {
      if (!pending.delete(r.owner) || r.start !== at || r.end !== end || r.run !== run ||
          r.media !== media || r.at < at || r.at > end || !valid(r.at) || !r.observed ||
          !Object.keys(r.observed).length) fail("Unmatched prepaid observation");
      const last = previous.get(r.owner);
      if (last && Object.keys(last).some(k => !Object.hasOwn(r.observed, k) || r.observed[k] < last[k]))
        fail("Prepaid owner counter regression");
      previous.set(r.owner, { ...r.observed });
      for (const [k, value] of Object.entries(r.observed)) {
        if (!fields.includes(k) || !valid(value)) fail("Unknown observation");
        actual[k] += value;
      }
    }
    if (!fits(check(actual), ceiling)) fail("Prepaid ceiling exceeded");
    const tail = row(k => ceiling[k] - actual[k]);
    const result = (reservation || job).observe({ run, start: at, end, cumulative: actual, tail });
    if (reservation) reservation.pending = false;
    at = end;
    closed = result.action === "stop";
    return { ...result, cumulative: actual, reserved: { ...ceiling } };
  };
}

// Per-case reserve worksheet. A candidate is only a quote. A separate
// reviewer must verify every envelope against the deployed resource owners.
// Include idle time during startup and final guard and provider readbacks.
export function phaseReserve(spec, limits) {
  const { players, receivers, machines, minutes } = spec;
  const { seconds, homes, batches, picks, links = false } = limits;
  if (![players, receivers, machines, minutes, seconds, homes, batches, picks].every(n => valid(n) && n) ||
      typeof links !== "boolean" || seconds !== minutes * 60 + 120 || homes < Math.ceil(players / 32) ||
      machines !== Math.ceil(players / 16) || receivers > 16 || receivers < 4)
    fail("Incomplete case limits");
  const span = seconds + 180, windows = Math.ceil(span / 2);
  // Only the signed live interval can dispatch observations. Charge two
  // extra rotations for opening and draining, plus full tail polls below.
  const monitors = Math.ceil(seconds / 2);
  const sessions = receivers + 2, tracks = (receivers - 1) * 2;
  // Active ticks stop at the signed deadline. Include another 20 seconds
  // per machine for the ten-second individual drain and timer jitter.
  // A slow group can use one extra ingress and one copy per machine.
  // The host caps these at the number of minutes in the hold.
  const pulses = (10 * seconds + 200 + minutes) * machines;
  const polls = 4 * span;
  // One private ingress per tick, still one DO call per generator.
  const operator = 10 * seconds + 14 * Math.ceil(seconds / 2) + 1000 + minutes;
  // Inside a request of the hold the service may ask silent objects again.
  // Prepay one such request a minute, and six for those out at once.
  const repeats = MOST * (minutes + 6);
  const inputs = homes * batches, selections = homes * picks;
  const membership = players * (Math.ceil(seconds / 3) + 1);
  // Combined checkout with #1485. Keep the full three-second control
  // allowance, including one pressure write per member. A 45-second
  // assignment cannot extend again for 15 seconds. Budget the directory
  // row, its expiry index, the owner row and a spare write per extension.
  // New generations from transfers are counted separately below.
  const extensions = players * (Math.ceil(seconds / 15) + 1);
  const sockets = players * (Math.ceil(seconds / 18) + 1);
  // Seed 1482 assigns five of the 100 crossing players to the lab.
  const moves = spec.layout === "cross" ? 5 * (Math.ceil(seconds / 12) + 1) : 0;
  const frames = players * (seconds * 11 + 32);
  const leases = machines * (Math.ceil(seconds / 5) + 2);
  const calls = zeroUsage();
  // Two movement dispatches per accepted input, and a directory lookup
  // plus a dispatch per selection group. Include admission, inventory,
  // repeated control and renewal, interaction and cleanup calls separately.
  calls.rpc = 2 * inputs + selections + pulses + 2 * polls + (80 + homes) * windows +
    8 * leases + 3 * membership + 2 * sockets + 30 * moves + 60 * players +
    Math.ceil(frames / 10) + repeats + 10000;
  calls.alarms = (12 + homes * 2) * span + 2000;
  calls.http = 1000 + players + sessions;
  calls.upgrades = players + 2 * receivers + 1024;
  calls.received = 2 * frames + 32 * inputs + 16 * receivers * windows;
  // A linked call is a message and a reply: one pair to the node and one to its owner for an
  // input, one for a selection. Each can open a link or repeat by RPC, so keep those in full.
  if (links) {
    calls.received += 4 * inputs + 2 * selections;
    calls.upgrades += inputs + selections;
  }
  // Each input reads its motion frame and at most one indexed pose
  // per member. A home selection checks one membership revision. Keep
  // a larger allowance for the other RPCs and inventory scans.
  calls.rowsRead = 100 * (calls.rpc - 2 * inputs - selections) +
    33 * inputs + selections + 10000 * windows;
  // Separate indexed membership/seat renewals, registry rotation,
  // durable batch reservations and worst-case retries at teardown.
  calls.rowsWritten = inputs + Math.ceil((inputs + selections) / 128) +
    membership + 4 * extensions + 2 * sockets + 24 * moves + (3 * sessions + 32) * (monitors + 2) +
    12 * leases + calls.alarms + 64 * players + 4000;
  calls.byteMonths = 40000000;
  calls.workerRequests = operator + polls;
  calls.otherMicros = 1000;
  const bounds = { ms: span * 1000, objects: 177 + machines, tracks, wireKbps: 256,
    machines: 0, hourlyMicros: 0, cpuLimitMs: 30 };
  const maximum = boundWindow({ ...bounds, calls });
  return { bounds, maximum, frames, operator, pulses, repeats, monitors, polls, inputs, selections, membership, extensions, sockets, leases };
}

// Aggregate raw units before rounding. Never add 19 independently rounded
// prices. A prepaid job burns its entire maximum even after clean teardown.
export function phaseQuote(cases, setup, policy) {
  const limits = campaignLimits(policy);
  let cumulative = { ...check(setup) };
  const rows = cases.map(({ spec, limits: caps }) => {
    const budget = phaseReserve(spec, caps);
    const before = exposure(cumulative);
    cumulative = add(cumulative, budget.maximum);
    const peak = exposure(cumulative);
    const gate = peak >= limits.stop ? "stop" : before >= limits.hold ? "hold" :
      peak >= limits.drain ? "drain" : peak >= limits.warn ? "warn" : "watch";
    return { spec, limits: caps, budget, before, peak, gate };
  });
  return { rows, cumulative, total: exposure(cumulative),
    firstBlocked: rows.find(row => !["watch", "warn"].includes(row.gate))?.spec.id ?? null };
}
