// Offline multiplayer forecast (#1490). Aggregate one account-month before applying allowances.
// Workloads and prices are editable planning inputs. Nothing here issues grants or starts a run.
import { pathToFileURL } from "node:url";
import { readFileSync, statSync } from "node:fs";
import { egressGB, COST_PER_GB } from "./ooga-chat-capacity.mjs";

export const prices = {
  month: "2026-12", account: 5, objectMillion: 0.15, durationMillion: 12.50, workerMillion: 0.30,
  cpuMillion: 0.02, voiceGB: COST_PER_GB, vmHour: 0.25,
  included: { objectRequests: 1e6, durationGBs: 400000, workerRequests: 10e6, cpuMs: 30e6, voiceGB: 1000 }
};
export const voice = {
  light: { share: 0.2, tracks: 2, kbps: 16 },
  moderate: { share: 0.3, tracks: 4, kbps: 24 },
  heavy: { share: 0.4, tracks: 8, kbps: 32 }
};
export const empty = () => ({ playerHours: 0, objectRequests: 0, durationGBs: 0, workerRequests: 0,
  cpuMs: 0, voiceGB: 0, vmHours: 0, transferUsd: 0, otherUsd: 0 });
const fields = Object.keys(empty());
const nonnegative = (n, key) => {
  if (!Number.isFinite(n) || n < 0) throw new RangeError("Invalid " + key);
  return n;
};
const fraction = (n, key) => {
  if (nonnegative(n, key) > 1) throw new RangeError("Invalid " + key);
  return n;
};

export function sum(rows) {
  const total = empty();
  for (const row of rows) {
    for (const key of Object.keys(row)) if (!fields.includes(key)) throw new Error("Unknown meter " + key);
    for (const key of fields) total[key] = nonnegative(total[key] + nonnegative(row[key], key), key);
  }
  return total;
}

// DO overages start whole blocks. Workers requests and CPU use proportional excess.
function charges(units, rates) {
  const excess = key => Math.max(0, units[key] - rates.included[key]);
  return {
    objects: Math.ceil(excess("objectRequests") / 1e6) * rates.objectMillion,
    duration: Math.ceil(excess("durationGBs") / 1e6) * rates.durationMillion,
    worker: excess("workerRequests") * rates.workerMillion / 1e6,
    cpu: excess("cpuMs") * rates.cpuMillion / 1e6,
    media: excess("voiceGB") * rates.voiceGB,
    machines: units.vmHours * rates.vmHour, transfer: units.transferUsd, other: units.otherUsd
  };
}

// prior includes other environments, OC and earlier runs. Subtracting invoices also credits
// unused space in an already-open block. Include the plan fee once for a whole-account forecast.
export function quote(units, { prior = empty(), includePlan = false, rates = prices } = {}) {
  for (const key of Object.keys(prices.included)) nonnegative(rates.included[key], key);
  for (const key of Object.keys(prices)) if (key !== "month" && key !== "included") nonnegative(rates[key], key);
  const combined = sum([prior, units]);
  const before = charges(prior, rates), after = charges(combined, rates);
  const breakdown = { account: includePlan ? rates.account : 0 };
  for (const key of Object.keys(after)) breakdown[key] = nonnegative(after[key] - before[key], key);
  const usd = nonnegative(Object.values(breakdown).reduce((a, b) => a + b), "cost");
  return { units, breakdown, usd, usdPerPlayerHour: units.playerHours ? usd / units.playerHours : null };
}

const destinations = ["emberden-aquarium", "emberden-casino", "timechain-sphere", "dsb-studio", "arcade"];

// Venue players retain their island seats. Count their existing inputs and
// voice once. Add a single physical authority per enabled venue and the
// extra received RPCs separately from any observed outbound payload volume.
export function venueCosts(venues, players, seconds) {
  if (!Array.isArray(venues) || venues.length > destinations.length) throw new Error("Invalid venues");
  const seen = new Set();
  let occupants = 0, objectRequests = 0, transferUsd = 0;
  for (const v of venues) {
    if (!destinations.includes(v?.name) || seen.has(v.name) || !Number.isInteger(v.capacity) ||
        v.capacity < 32 || v.capacity > 1000 || !Number.isInteger(v.players) || v.players < 0 || v.players > v.capacity)
      throw new Error("Invalid venue authority or occupancy");
    seen.add(v.name);
    occupants += v.players;
    objectRequests += seconds * (nonnegative(v.gameplayRpcHz, "gameplayRpcHz") +
      nonnegative(v.crossingRpcHz, "crossingRpcHz") + nonnegative(v.observationHz, "observationHz"));
    transferUsd += nonnegative(v.transferUsd, "venue transfer");
  }
  if (occupants > players) throw new Error("Duplicate venue occupancy");
  return { occupants, rooms: seen.size, objectRequests, durationGBs: seen.size * seconds * 0.128, transferUsd };
}

// Count one fan-out stream per partition. Only received WebSocket messages get the billing ratio.
export function production({ players, hours = 720, partitions = Math.ceil(players / 25), awake = partitions + 4,
  rpcShare = 1, moving = 0.5, hz = 10, otherHz = 0.5, relayHz = 20, audio = voice.moderate, venues = [] }) {
  for (const [key, value] of Object.entries({ players, hours, partitions, awake, hz, otherHz, relayHz, tracks: audio.tracks, kbps: audio.kbps }))
    nonnegative(value, key);
  fraction(rpcShare, "rpcShare");
  fraction(moving, "moving");
  fraction(audio.share, "share");
  if (!Number.isInteger(partitions) || !Number.isInteger(awake) || awake < partitions || players > partitions * 32)
    throw new RangeError("Invalid production occupancy");
  const seconds = hours * 3600, playerHours = players * hours;
  const relay = partitions * relayHz * seconds, input = players * (moving * hz + otherHz) * seconds;
  const workerRequests = playerHours * 120;
  const extra = venueCosts(venues, players, seconds);
  return { ...empty(), playerHours, workerRequests, cpuMs: workerRequests * 5,
    objectRequests: (input + relay * (1 - rpcShare)) / 20 + relay * rpcShare + playerHours * 20 + extra.objectRequests,
    durationGBs: awake * seconds * 0.128 + extra.durationGBs, transferUsd: extra.transferUsd,
    voiceGB: egressGB(players * audio.share, audio.tracks, audio.kbps * 1000, seconds) };
}

export function monthly() {
  const rows = [];
  for (const players of [100, 200, 500, 1000]) {
    for (const [mix, audio] of Object.entries(voice)) {
      for (const rpcShare of [1, 0.1, 0]) {
        const cost = quote(production({ players, audio, rpcShare }), { includePlan: true });
        rows.push({ players, mix, rpcShare, monthlyUsd: cost.usd, ...cost });
      }
    }
  }
  return rows;
}

// One possible reconstruction of the #1490 staging totals. The first five workloads
// deliberately probe one owner. Later packed runs assume 40 per owner. Neither raises a cap.
export function workloads(lastTracks = 199, respectSeats = false) {
  const job = (id, players, minutes, owners, tracks = 8, receivers = Math.ceil(players / 5)) =>
    ({ id, players, minutes, owners: respectSeats ? Math.max(owners, Math.ceil(players / 32)) : owners, tracks, receivers });
  return [
    ...[16, 32, 48, 64, 100].map(n => job("baseline-" + n, n, 15, 1)),
    job("crossing", 100, 30, 2), job("pile", 200, 60, 5, 12),
    job("distributed", 500, 30, 13), job("candidate", 1000, 15, 25), job("soak", 200, 480, 5),
    ...[3, 12, 25, 1, 4, lastTracks].map((tracks, i) => job("audio-" + (i + 1), 200, 10, 5, tracks, 200))
  ];
}

export function stage(job, { kbps = 48, setupMinutes = 10, lightweight = 200, media = 10 } = {}) {
  const { players, minutes, owners, tracks, receivers } = job;
  if (![players, minutes, owners, tracks, receivers, lightweight, media].every(n => Number.isSafeInteger(n) && n > 0) ||
      receivers > players || tracks >= players || !(nonnegative(kbps, "kbps") > 0)) throw new RangeError("Invalid workload");
  nonnegative(setupMinutes, "setupMinutes");
  const mediaPerVM = Math.max(1, Math.floor(media * Math.min(1, 20 / tracks)));
  const machines = Math.ceil((players - receivers) / lightweight) + Math.ceil(receivers / mediaPerVM);
  const seconds = minutes * 60;
  const units = { ...empty(), playerHours: players * minutes / 60,
    objectRequests: players * 10 + seconds * (players * 10 / 20 + owners * 20),
    durationGBs: (owners + 4) * seconds * 0.128, vmHours: machines * (minutes + setupMinutes) / 60,
    voiceGB: egressGB(receivers, tracks, kbps * 1000, seconds) };
  return { job, machines, units, exceedsSeats: players > 32 * owners, exceedsTracks: tracks > 64 };
}

// Each run gets its own conservative review point. The total is priced once over the
// whole campaign, never as a sum of separately rounded per-run prices.
export function campaign({ jobs = workloads(), prior = empty(), rates = prices, ...generator } = {}) {
  const exhausted = { ...empty(), ...rates.included };
  const runs = jobs.map(job => {
    const run = stage(job, generator);
    const standalone = quote(run.units, { prior: exhausted, rates });
    return { ...run, standaloneUsd: standalone.usd, review25: standalone.usd >= 25 };
  });
  const units = sum(runs.map(run => run.units));
  const incremental = quote(units, { prior, rates });
  const conservative = quote(units, { prior: exhausted, rates });
  return { hours: jobs.reduce((n, job) => n + job.minutes, 0) / 60, runs, incremental, conservative,
    review150: conservative.usd >= 150 };
}

// Convert disjoint received counters to billable request units. Ordinary requests include
// handshakes. Count retries, replies and relay hops once each, by the transport actually received.
export function metered({ ordinary, rpc, received, otherUnits }) {
  if (![ordinary, rpc, received].every(n => Number.isSafeInteger(n) && n >= 0) || "objectRequests" in otherUnits)
    throw new Error("Expected disjoint request counts");
  return sum([{ ...otherUnits, objectRequests: ordinary + rpc + received / 20 }]);
}

// The forecast and observation must cover the same period and run. Keep only totals.
export function reconcile({ forecast, observed, prior, rates = prices }) {
  if (!forecast?.runId || typeof forecast.runId !== "string" || forecast.runId !== observed?.runId ||
      !Number.isSafeInteger(forecast.startMs) || !Number.isSafeInteger(forecast.endMs) ||
      forecast.startMs < 0 || forecast.startMs >= forecast.endMs ||
      forecast.startMs !== observed.startMs || forecast.endMs !== observed.endMs || !prior)
    throw new Error("Expected matching run, window and account baseline");
  if (observed.units && observed.counters) throw new Error("Choose one source of observed units");
  const units = observed.counters ? metered(observed.counters) : sum([observed.units]);
  const expected = quote(forecast.units, { prior, rates });
  const actual = quote(units, { prior, rates });
  const delta = {};
  for (const key of fields) delta[key] = units[key] - forecast.units[key];
  const deltaUsd = actual.usd - expected.usd;
  return { runId: forecast.runId, startMs: forecast.startMs, endMs: forecast.endMs, rates, prior, expected, actual,
    delta, deltaUsd, review25: Math.max(actual.usd, expected.usd) >= 25 };
}

// Join closed #1482 controller records to independently measured provider windows.
// The only shortcut is a labelled offline rehearsal. Generated frames are never treated
// as received messages in the staging path. Charge one baseline across ordered runs.
const positive = n => Number.isSafeInteger(n) && n > 0;
function validateSettlement(s) {
  if (s?.version !== 1 || !["offline", "crowd-staging"].includes(s.source) ||
      typeof s.runId !== "string" || !/^[0-9a-f]{32}$/.test(s.runId) ||
      !Number.isSafeInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff ||
      !positive(s.players) || s.players > 1000 || !positive(s.machines) ||
      s.machines > Math.min(200, s.players) || s.participating !== s.machines ||
      !positive(s.startMs) || !positive(s.endMs) || s.endMs <= s.startMs ||
      s.reason !== "drained" || s.releaseMs !== s.endMs)
    throw new Error("Expected a complete drained controller settlement");
  const elapsed = s.endMs - s.startMs;
  if (elapsed > 28920000 || !positive(s.playerMs) || s.playerMs > elapsed * s.players ||
      !positive(s.machineMs) || s.machineMs > elapsed * s.machines ||
      s.playerMs > s.machineMs * Math.ceil(s.players / s.machines) ||
      !positive(s.actual?.frames) || !positive(s.actual?.bytes) || !positive(s.forecastMicros) ||
      s.forecastMicros > s.limit?.micros)
    throw new Error("Invalid controller meters");
  for (const key of ["frames", "bytes", "micros"]) {
    if (s.reserved?.[key] !== 0 || !positive(s.limit?.[key]) || !Number.isSafeInteger(s.actual[key]) ||
        s.actual[key] < 0 || s.actual[key] > s.limit[key]) throw new Error("Unresolved controller budget");
  }
}

// Explicit sensitivity for the dense relay. One directed link can multiplex several
// origins. A full round still delivers one batch from every owner to every other owner.
// Compare equal logical work with the same awake objects and client traffic.
export function denseCosts({ outside, owners, peakLinks }, rates = prices) {
  if (!positive(owners) || owners < 2 || owners > 64 || !positive(outside) || outside > 1000 ||
      outside < owners || outside > owners * 32 || !positive(peakLinks) || peakLinks > owners * (owners - 1))
    throw new Error("Invalid dense routing dimensions");
  const pairs = owners * (owners - 1);
  const base = production({ players: outside, partitions: owners, awake: 2 * owners + 4, relayHz: 0 });
  // The earlier illustration only has movement and motion owners. A partitioned
  // socket home also stays awake. Show its effect separately from packet packing.
  const awake = 2 * owners + Math.min(32, owners) + 4;
  const homes = production({ players: outside, partitions: owners, awake, relayHz: 0 });
  const withRequests = (n, units = base) =>
    quote({ ...units, objectRequests: units.objectRequests + n }, { includePlan: true, rates }).usd;
  const minimumMessages = Math.max(peakLinks, Math.ceil(pairs / 8));
  return { pairs, peakLinks, awake: 2 * owners + 4, monthly: [1, 5, 10, 20].map(hz => {
    const batches = pairs * hz * 720 * 3600;
    // One received batch and one received reply, plus one initial upgrade for each link.
    const streamUnits = peakLinks + 2 * batches / 20;
    const packedUnits = peakLinks + 2 * minimumMessages * hz * 720 * 3600 / 20;
    return { hz, batches, streamUnits, streamUsd: withRequests(streamUnits), rpcUsd: withRequests(batches),
      partitioned: { awake, minimumMessages, packedUnits, packedUsd: withRequests(packedUnits, homes),
        streamUsd: withRequests(streamUnits, homes), rpcUsd: withRequests(batches, homes) } };
  }) };
}

const lifecycleFields = ["outside", "owners", "observers", "minOthers", "peakLinks", "maxIncoming",
  "maxOutgoing", "restoredObservers", "linkRecoveryMs", "linksLeft", "seatsLeft", "resumes", "replacements",
  "staleRejected", "repaired", "repairMs"];
function lifecycleWindow(s, data) {
  const l = counters(data, lifecycleFields), elapsed = s.endMs - s.startMs;
  if (!l.owners || l.owners > 64 || l.outside > s.players || l.owners > l.outside ||
      l.outside > l.owners * 32 || l.minOthers >= l.outside || l.observers > l.owners ||
      l.restoredObservers > l.observers || l.linkRecoveryMs > elapsed || l.repairMs > elapsed ||
      l.linksLeft > l.peakLinks || l.seatsLeft > s.players)
    throw new Error("Invalid lifecycle window");
  return l;
}

function rehearsal(s) {
  validateSettlement(s);
  const { runId, startMs, endMs, players } = s, hours = (endMs - startMs) / 3600000;
  const link = s.network ? networkWindow(s, s.network, null, null) : null;
  const offlineRouting = link && { runId, ...link, sensitivity: denseCosts(link.lifecycle) };
  const forecast = { runId, startMs, endMs, units: { ...empty(), playerHours: players * hours,
    objectRequests: players * hours * 3600 * 10 / 20 } };
  const observed = { runId, startMs, endMs, units: { ...empty(), playerHours: s.playerMs / 3600000,
    objectRequests: s.actual.frames / 20 + (link?.units ?? 0) } };
  return { offlineRouting, prior: empty(), runs: [{ settlement: s, forecast, observed }], month: [{ players, hours: 720 }] };
}

// A sender's enqueue count is not a billable receive count. Join both ends of a
// complete run, including replies and fallback RPC, without adding to provider usage.
const linkFields = ["opens", "messages", "bytes", "replies", "failures", "baselines", "reconnects"];
const placementFields = ["repairs", "moves", "overflows"];
const counter = n => Number.isSafeInteger(n) && n >= 0;
function counters(input, names) {
  if (!names.every(k => counter(input?.[k]))) throw new Error("Incomplete network counters");
  return Object.fromEntries(names.map(k => [k, input[k]]));
}

function networkWindow(s, network, observed, actual) {
  if (network?.runId !== s.runId || network.startMs !== s.startMs || network.endMs !== s.endMs)
    throw new Error("Unmatched network window");
  const transport = counters(network.transport, linkFields);
  const balancing = counters(network.balancing, placementFields);
  const { receivedBatches, fallbackRpc } = counters(network, ["receivedBatches", "fallbackRpc"]);
  const { opens, reconnects, messages, bytes, replies } = transport;
  // Legacy runs had exactly one batch per data message. Mixed versions cannot
  // establish the receiver count. Charge received envelopes, including reply envelopes.
  const packed = network.receivedMessages !== undefined || network.transport.batches !== undefined;
  const receivedMessages = packed ? network.receivedMessages : receivedBatches;
  if (packed) {
    const batches = network.transport.batches;
    if (!counter(receivedMessages) || !counter(batches) || receivedMessages > messages ||
        receivedMessages > receivedBatches || receivedBatches > receivedMessages * 8 ||
        messages > batches || batches > messages * 8 || receivedBatches > batches ||
        batches - receivedBatches < messages - receivedMessages ||
        batches - receivedBatches > (messages - receivedMessages) * 8)
      throw new Error("Inconsistent physical and logical traffic");
    transport.batches = batches;
  }
  const received = receivedMessages + replies;
  const units = opens + fallbackRpc + received / 20;
  const provider = observed?.counters;
  if (reconnects > opens || receivedMessages > messages || !!messages !== !!bytes ||
      !counter(received) || !counter(opens + fallbackRpc + receivedBatches) ||
      (actual && units > actual.units.objectRequests) || (provider &&
      (opens > provider.ordinary || fallbackRpc > provider.rpc || received > provider.received)))
    throw new Error("Network totals disagree with provider counters");
  // Hold delivered work, fallback RPC and all non-request costs fixed.
  const rpcUnits = receivedBatches + fallbackRpc;
  const lifecycle = network.lifecycle == null ? null : lifecycleWindow(s, network.lifecycle);
  return { transport, balancing, receivedBatches, ...(packed ? { receivedMessages } : {}),
    fallbackRpc, units, rpcUnits, lifecycle };
}

// Price an in-progress campaign against a fixed account baseline. Unbilled usage
// follows the observed units so a partially used block isn't charged a second time.
export function costSample({ runId, startMs, at, prior, rates = prices, counters, tail }) {
  if (typeof runId !== "string" || !/^[0-9a-f]{32}$/.test(runId) || !positive(startMs)
      || !positive(at) || at < startMs || at - startMs > 28920000 || !prior || !tail)
    throw new Error("Invalid cost observation");
  const units = metered(counters);
  const spentMicros = Math.ceil(quote(units, { prior, rates }).usd * 1e6);
  const tailMicros = Math.ceil(quote(tail, { prior: sum([prior, units]), rates }).usd * 1e6);
  if (!counter(spentMicros + tailMicros)) throw new Error("Invalid spend");
  return { run: runId, startMs, at, spentMicros, tailMicros };
}

// A failed delivery cannot be treated as a heartbeat. Let the controller expire
// unattended campaigns, even if the adapter cannot reach its stop method.
export async function reportCost(controller, sample) {
  const reading = costSample(sample);
  if (await controller.observe(reading) !== true) throw new Error("Cost reading refused");
  return reading;
}

// Durable Object SQLite rows are independent of Workers CPU and request
// discounts. Only charge the provider's count. Lost acknowledgments can make
// the observed motion counters lower than the corresponding provider usage.
// An owner saves many input batches as one frame, and a transfer without any.
export function poseStorage({ inputBatches, frameWrites, rowsWritten, rowsRead, freeWrites, freeReads,
  writeMillion, readMillion }) {
  if (![inputBatches, frameWrites, rowsWritten, rowsRead, freeWrites, freeReads].every(counter) ||
      frameWrites > rowsWritten)
    throw new Error("Invalid pose storage counters");
  const cost = (n, free, rate) => nonnegative(Math.max(0, n - free) * nonnegative(rate, "row rate") / 1e6, "storage");
  const writesUsd = cost(rowsWritten, freeWrites, writeMillion);
  const readsUsd = cost(rowsRead, freeReads, readMillion);
  return { inputBatches, frameWrites, rowsWritten, rowsRead, writesUsd, readsUsd,
    unassignedWrites: rowsWritten - frameWrites, usd: writesUsd + readsUsd };
}

// One instance per already-authorized campaign. The provider supplies window
// deltas by physical home and cumulative run totals. Never treat a missing
// sample or a partial Inspector delivery as permission to renew the run.
// Price every authorised delivery until the independent cutoff, including
// billing lag and teardown. RTP is a lower bound and overlaps the invoice.
export function mediaReserve(policy, sample, through, end, totals, tail) {
  const { publishers, kbps, shutdownMs, machines } = policy;
  if (!positive(publishers) || publishers > 200 || !positive(machines) || machines > 200 ||
      !positive(kbps) || !positive(shutdownMs) || shutdownMs < 10000 || shutdownMs > 3600000 ||
      !sample || sample.at !== end || sample.receivers !== 200 || sample.publishers !== publishers ||
      !counter(sample.rtpBytes) || !counter(sample.providerBytes) || !counter(sample.billedThrough) ||
      sample.billedThrough > end || !positive(through) || end < through || sample.unknown !== 0 ||
      !counter(sample.sessions) || sample.sessions > 1600 || !counter(sample.tracks) ||
      sample.tracks > 200 * publishers || totals.voiceGB < sample.providerBytes / 1e9)
    throw new Error("Invalid media observation");
  const span = shutdownMs + end - sample.billedThrough;
  const outstanding = Math.max(0, sample.rtpBytes - sample.providerBytes);
  const bytes = Math.ceil(199 * publishers * kbps * span / 8);
  if (!counter(bytes)) throw new Error("Invalid media allowance");
  return { ...tail, voiceGB: Math.max(tail.voiceGB, (bytes + outstanding) / 1e9),
    vmHours: Math.max(tail.vmHours, machines * span / 3600000) };
}

export function operationsFeed(controller, inspector, { runId, startMs, prior, rates = prices, storage, media }) {
  let through = startMs, previous, stopped = false, busy = false;
  let lastAudio, unsaved = Infinity;
  return async function deliver({ run, start, end, owners, counters, rows, tail, audio }) {
    if (stopped || busy) throw new Error("Feed unavailable");
    busy = true;
    let timer;
    try {
      const now = Date.now();
      if (run !== runId || !positive(start) || !positive(end) || start !== through ||
          end - start < 1000 || end - start > 5000 || end > now || now - end >= 5000 ||
          !Array.isArray(owners) || !owners.length || owners.length > 32)
        throw new Error("Invalid provider window");
      const seen = new Set(), samples = [];
      let requests = 0, cpuMs = 0, durationGBs = 0, reads = 0, writes = 0;
      for (const o of owners) {
        if (!o || !positive(o.owner) || o.owner > 32 || seen.has(o.owner) || !positive(o.requests) ||
            ![o.errors, o.rowsRead, o.rowsWritten].every(counter) || o.errors > o.requests ||
            ![o.cpuMs, o.wallMs, o.durationGBs].every(n => Number.isFinite(n) && n >= 0) || o.cpuMs > o.wallMs)
          throw new Error("Invalid physical home");
        seen.add(o.owner);
        const { owner, requests: n, errors, rowsRead, rowsWritten, cpuMs: cpu, wallMs, durationGBs: duration } = o;
        samples.push({ owner, requests: n, errors, rowsRead, rowsWritten, cpuMs: cpu, wallMs, durationGBs: duration });
        requests += n;
        cpuMs += cpu;
        durationGBs += duration;
        reads += rowsRead;
        writes += rowsWritten;
      }
      const { inputBatches, frameWrites, rowsRead, rowsWritten } = rows;
      const sqlite = poseStorage({ ...storage, inputBatches, frameWrites, rowsRead, rowsWritten });
      const totals = { ...metered(counters), ordinary: counters.ordinary, rpc: counters.rpc,
        received: counters.received, inputBatches, frameWrites, rowsRead, rowsWritten };
      const delta = key => totals[key] - (previous?.[key] ?? 0);
      if (Object.keys(totals).some(k => delta(k) < 0) || delta("rowsRead") < reads || delta("rowsWritten") < writes ||
          delta("ordinary") + delta("rpc") + delta("received") < requests || delta("durationGBs") + 1e-9 < durationGBs)
        throw new Error("Incomplete cumulative provider totals");
      // An owner saves its first batch at once and then within five seconds (SAVE_MS in partition-policy.js).
      // The first receipt can be lost, so only batches that arrive later with still no save are a fault.
      if (inputBatches && !frameWrites) {
        if (start >= unsaved + 5000 && delta("inputBatches")) throw new Error("Missing pose saves");
        unsaved = Math.min(unsaved, end);
      }
      const otherUnits = { ...counters.otherUnits, otherUsd: totals.otherUsd + sqlite.usd };
      if (media || audio) {
        if (!media || !audio || audio.billedThrough < startMs ||
            lastAudio && ["rtpBytes", "providerBytes", "billedThrough"].some(k => audio[k] < lastAudio[k]))
          throw new Error("Missing or reset media observation");
        tail = mediaReserve(media, audio, start, end, totals, tail);
        lastAudio = { rtpBytes: audio.rtpBytes, providerBytes: audio.providerBytes, billedThrough: audio.billedThrough };
      }
      const sample = { runId, startMs, at: end, prior, rates, counters: { ordinary: totals.ordinary, rpc: totals.rpc, received: totals.received, otherUnits }, tail };
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Late provider delivery")), Math.min(4000, end + 5000 - now));
      });
      const [reading, delivered] = await Promise.race([Promise.all([reportCost(controller, sample),
        inspector.reportIslandUsage({ startMs: start, endMs: end, owners: samples })]), timeout]);
      if (delivered?.status !== "ready" || delivered.accepted !== samples.length || delivered.expected !== samples.length)
        throw new Error("Incomplete CPU delivery");
      through = end;
      previous = totals;
      return { reading, sqlite, homes: samples.length, cpuMs, requests, durationGBs, counters: sample.counters };
    } catch (e) { stopped = true; throw e; }
    finally { clearTimeout(timer); busy = false; }
  };
}

function supervision(s, actual) {
  const { samples, at, maxGapMs, spentMicros, tailMicros, drainAt, mode } = s.monitor || {};
  const charged = Math.ceil(actual.usd * 1e6);
  if (!positive(samples) || !positive(at) || !positive(drainAt) || at < s.startMs || at > s.endMs ||
      drainAt < s.startMs || drainAt > s.endMs || !["operator", "deadline", "cost"].includes(mode) ||
      !counter(maxGapMs) || maxGapMs >= 15000 || s.endMs - at >= 15000 ||
      samples > at - s.startMs + 1 || at - s.startMs > samples * maxGapMs ||
      !counter(spentMicros) || !counter(tailMicros) || spentMicros + tailMicros > s.limit.micros ||
      !counter(charged) || charged < spentMicros)
    throw new Error("Inconsistent cost supervision");
  return { samples, at, maxGapMs, spentMicros, tailMicros, drainAt, mode,
    uncoveredMicros: Math.max(0, charged - spentMicros - tailMicros) };
}

function verifiedDrain(s, cleanup, receipt) {
  if (receipt == null) return null;
  const { runId, firstMs, confirmedMs, homes, passes, venues = [] } = receipt;
  const allowed = destinations;
  if (!Array.isArray(venues) || venues.length > allowed.length || new Set(venues).size !== venues.length ||
      venues.some(name => !allowed.includes(name))) throw new Error("Invalid island drain venues");
  if (runId !== s.runId || homes !== 32 || passes !== 2 || !positive(firstMs) || !positive(confirmedMs)
      || firstMs < cleanup.confirmedMs || confirmedMs - firstMs < 1000 || confirmedMs - firstMs > 10000)
    throw new Error("Unconfirmed island drain");
  return { runId, firstMs, confirmedMs, homes, passes, venues: [...venues] };
}

// Reprice each alternative from the same pre-run account position. These
// are three separate drained runs, not a counterfactual derived from a
// single transfer. Keep actual usage differences, including duration.
export function compareLinks({ prior, rates, runs, month }) {
  if (!prior || !rates || !Array.isArray(runs) || runs.length !== 3)
    throw new Error("Expected three measured transports and one price sheet");
  const kinds = ["rpc", "stream", "hybrid"], result = {}, seen = new Set();
  const reference = runs[0]?.settlement, detail = runs[0]?.detail;
  const digest = v => typeof v === "string" && /^sha256:[0-9a-f]{64}$/.test(v);
  let next = 0, baseline = prior;
  for (const run of runs) {
    const { kind, settlement: s, detail: d } = run;
    if (!kinds.includes(kind) || result[kind] || seen.has(s?.runId) || s?.source !== "crowd-staging" ||
        s.seed !== reference.seed || s.players !== reference.players || s.startMs < next ||
        !digest(d?.trace) || !digest(d.review) || !positive(d.deliveredRows) || !positive(d.deliveredBytes) ||
        !counter(d.subscribedMs) || d.qualityPassed !== true || d.unauthorized !== 0 || d.missing !== 0 ||
        !["trace", "deliveredRows", "deliveredBytes", "subscribedMs"].every(k => d[k] === detail[k]))
      throw new Error("Transport evidence does not match");
    seen.add(s.runId);
    const receipt = settle({ runs: [run], prior: baseline, rates, month });
    const row = receipt.cases[0], { network: n, monitor } = row;
    const stream = n.receivedBatches > 0, rpc = n.fallbackRpc > 0;
    if (rpc !== (kind !== "stream") || stream !== (kind !== "rpc") ||
        !run.observed.counters || stream && (!n.receivedMessages || !n.transport.batches) ||
        !stream && (n.transport.opens || n.transport.messages || n.transport.replies) ||
        receipt.exceedsCap || monitor.mode === "cost" || monitor.uncoveredMicros || n.balancing.repairs)
      throw new Error("Incomplete or mislabelled transport run");
    next = (row.islandDrain || row.cleanup).confirmedMs;
    const { units } = receipt.reports[0].actual;
    baseline = sum([baseline, units]);
    const { usd, usdPerPlayerHour } = quote(units, { prior, rates });
    result[kind] = { runId: row.runId, review: d.review, requests: units.objectRequests,
      motionRequests: n.units, rpc: n.fallbackRpc, received: n.receivedMessages ?? 0,
      replies: n.transport.replies, durationGBs: units.durationGBs, cpuMs: units.cpuMs, voiceGB: units.voiceGB,
      vmHours: units.vmHours, usd, usdPerPlayerHour };
  }
  return { source: "crowd-staging", trace: detail.trace, deliveredRows: detail.deliveredRows,
    alternatives: result, streamDifferenceUsd: result.rpc.usd - result.stream.usd,
    hybridDifferenceUsd: result.rpc.usd - result.hybrid.usd };
}

// Compare matching local bursts rather than using timer-dependent total
// output as an hourly throughput estimate. These are sends to clients. They
// do not create billable incoming WebSocket messages or media track egress.
export function compareVenueBursts({ before, after, burstsPerMonth, transferUsdPerGB }) {
  if (before?.source !== "offline" || after?.source !== "offline" || !destinations.includes(before.name) ||
      ![64, 200, 500, 1000].includes(before.players) || !positive(before.frames) || !positive(before.bytes) ||
      !["name", "players", "frames", "bytes", "blocked", "homes"].every(k => before[k] === after[k]) ||
      before.homes !== 32 || before.blocked !== (before.name === "timechain-sphere" ? before.players - 1 : 0) ||
      !!before.voice !== !!after.voice || !positive(burstsPerMonth)) throw new Error("Unmatched venue bursts");
  nonnegative(transferUsdPerGB, "transfer rate");
  function measure(report) {
    if (report.refused !== 1 || report.remaining !== 0) throw new Error("Incomplete venue drain");
    const phases = {};
    let sends = 0, sentBytes = 0;
    function add(name, item, minimum) {
      if (!counter(item?.sends) || !counter(item?.sentBytes) || item.sends < minimum || item.sentBytes < item.sends ||
          !item.sends && item.sentBytes) throw new Error("Invalid venue phase");
      phases[name] = { sends: item.sends, sentBytes: item.sentBytes };
      sends += item.sends;
      sentBytes += item.sentBytes;
    }
    add("admission", report.admission, report.players);
    add("changes", report.changes, report.players);
    add("departures", report.departures, 1);
    if (report.voice) {
      if (report.name !== "arcade" || report.voice.unchanged?.sends !== 0 || report.voice.unchanged?.sentBytes !== 0)
        throw new Error("Unexpected voice control repeat");
      for (const key of ["initial", "unpublished", "published"]) add(key, report.voice[key], report.players - 1);
    }
    if (!counter(report.sends) || !counter(report.sentBytes) || sends > report.sends || sentBytes > report.sentBytes)
      throw new Error("Venue phases exceed totals");
    const monthlyGB = nonnegative(sentBytes * burstsPerMonth / 1e9, "payload");
    return { phases, sends, sentBytes, monthlyGB, transferUsd: nonnegative(monthlyGB * transferUsdPerGB, "transfer") };
  }
  const a = measure(before), b = measure(after);
  return { source: "offline", name: before.name, players: before.players, burstsPerMonth, transferUsdPerGB,
    before: a, after: b, savedSends: a.sends - b.sends, savedBytes: a.sentBytes - b.sentBytes,
    monthlyTransferDifferenceUsd: a.transferUsd - b.transferUsd };
}

const wireKeys = ["sends", "sentBytes", "failed", "welcome", "welcomeBytes", "legacy", "legacyBytes",
  "roster", "rosterBytes", "site", "siteBytes", "voice", "voiceBytes"];
function outputCounters(row) {
  const w = row.wire;
  if (!wireKeys.every(k => counter(w?.[k]))) throw new Error("Incomplete venue counters");
  let sends = row.receivers, bytes = row.bytes;
  for (const key of ["welcome", "roster", "legacy", "site", "voice"]) {
    const n = w[key], size = w[key + "Bytes"];
    if (n > size || !n && size) throw new Error("Invalid venue frame counts");
    sends += n;
    bytes += size;
  }
  if (w.sentBytes < bytes || w.sends < sends || w.sentBytes < w.sends || !w.sends && w.sentBytes)
    throw new Error("Venue groups exceed totals");
  return Object.fromEntries(wireKeys.map(k => [k, w[k]]));
}

// Authority readings cover a contiguous interval inside the campaign.
// They are already in provider totals. Keep observed failures and overfull
// Rooms visible for the separate rollout decision.
function observedVenue(s, drain, row, actual) {
  if (row == null) return null;
  const keys = ["capacity", "startMs", "endMs", "samples", "maxGapMs", "peakConnected", "peakOccupied",
    "peakDoors", "peakLocks", "ticks", "receivers", "rows", "deferred", "bytes", "failures"];
  if (row.runId !== s.runId || !drain?.venues.includes(row.name) || !keys.every(k => counter(row[k])) ||
      row.capacity < 33 || row.capacity > 1000 || row.startMs < s.startMs || row.endMs > s.endMs ||
      row.samples < 2 || row.samples > actual.units.objectRequests || row.peakConnected > s.players ||
      row.peakConnected > row.peakOccupied || row.peakOccupied > 1000 ||
      row.maxGapMs < 1 || row.maxGapMs >= 15000 || row.endMs - row.startMs < row.samples - 1 ||
      row.endMs - row.startMs > (row.samples - 1) * row.maxGapMs || row.maxGapMs > row.endMs - row.startMs)
    throw new Error("Unverified venue window");
  return { runId: s.runId, name: row.name, wire: outputCounters(row), ...Object.fromEntries(keys.map(k => [k, row[k]])) };
}

function cleanupWindow(s) {
  const { attempts, confirmedMs } = s.cleanup || {};
  if (!positive(attempts) || attempts > 6 || !positive(confirmedMs) || confirmedMs < s.endMs)
    throw new Error("Unconfirmed resource cleanup");
  return { attempts, confirmedMs };
}

export function settle(input) {
  const offline = input?.source === "offline";
  const prepared = offline ? rehearsal(input) : input;
  const { prior, rates = prices, runs, month } = prepared;
  if (!prior || !Array.isArray(runs) || !runs.length || runs.length > 2 ||
      !Array.isArray(month) || !month.length || month.length > 744 ||
      month.some(row => !(row?.hours > 0)) || month.reduce((n, row) => n + row.hours, 0) !== 720)
    throw new Error("Expected a gate, account baseline and 720-hour projection");
  const source = offline ? "offline" : "crowd-staging";
  const projection = quote(sum(month.map(production)), { includePlan: true, rates });
  if (!projection.units.playerHours) throw new Error("Empty production workload");
  const cases = [], reports = [];
  let baseline = prior;
  for (const { settlement: s, forecast, observed, network, islandDrain, venue } of runs) {
    validateSettlement(s);
    if (s.source !== source || cases.some(c => c.runId === s.runId) ||
        (cases.length && ((cases.at(-1).islandDrain || cases.at(-1).cleanup).confirmedMs > s.startMs || cases[0].seed !== s.seed)) ||
        forecast?.runId !== s.runId || forecast.startMs !== s.startMs || forecast.endMs !== s.endMs)
      throw new Error("Inconsistent source, seed, run or window");
    const report = reconcile({ forecast, observed, prior: baseline, rates });
    const { actual, expected } = report;
    let generators;
    if (s.generatorHost !== undefined || observed.generators !== undefined) {
      const g = observed.generators;
      if (offline || s.generatorHost !== "durable-object" || g?.machines !== s.machines ||
          !positive(g.pulses) || g.pulses < s.machines || g.pulses > actual.units.objectRequests ||
          !Number.isFinite(g.durationGBs) || g.durationGBs + 1e-9 < s.machineMs * 0.128 / 1000 ||
          g.durationGBs > actual.units.durationGBs)
        throw new Error("Unverified private generator activity");
      generators = { machines: s.machines, pulses: g.pulses, durationGBs: g.durationGBs };
    }
    if (Math.round(actual.units.playerHours * 3600000) !== s.playerMs || !actual.units.objectRequests ||
        (!offline && !generators && Math.round(actual.units.vmHours * 3600000) < s.machineMs))
      throw new Error("Provider window disagrees with controller activity");
    const cleanup = offline ? null : cleanupWindow(s);
    const link = offline ? null : networkWindow(s, network, observed, actual);
    const capUsd = s.limit.micros / 1e6;
    const monitor = offline ? null : supervision(s, actual);
    const drain = offline ? null : verifiedDrain(s, cleanup, islandDrain);
    cases.push({ ...(generators ? { generators } : {}), network: link, cleanup, monitor, islandDrain: drain, venue: observedVenue(s, drain, venue, actual),
      runId: s.runId, seed: s.seed, startMs: s.startMs, endMs: s.endMs, players: s.players,
      frames: s.actual.frames, bytes: s.actual.bytes, playerMs: s.playerMs, machineMs: s.machineMs,
      estimateUsd: s.actual.micros / 1e6, forecastUsd: s.forecastMicros / 1e6, capUsd,
      expectedUsd: expected.usd, actualUsd: actual.usd });
    reports.push(report);
    baseline = sum([baseline, actual.units]);
  }
  const runUsd = cases.reduce((n, c) => n + c.actualUsd, 0);
  let comparison = null;
  if (!offline) {
    // Price both alternatives once over the whole group. Opening a block during
    // one layout changes the marginal price of the second.
    const rpc = sum(reports.map(({ actual }, i) => {
      const { units, rpcUnits } = cases[i].network;
      return { ...actual.units, objectRequests: actual.units.objectRequests - units + rpcUnits };
    }));
    const hypothetical = quote(rpc, { prior, rates });
    comparison = { rpcUsd: hypothetical.usd, rpcRequestUnits: rpc.objectRequests,
      differenceUsd: hypothetical.usd - runUsd };
  }
  return { version: 2, source, cases, runUsd, monthlyUsd: projection.usd, reports, projection, comparison,
    offlineRouting: offline ? prepared.offlineRouting : null,
    exceedsCap: cases.some(c => Math.max(c.actualUsd, c.expectedUsd) > c.capUsd),
    review150: runUsd >= 150 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, file, extra] = process.argv.slice(2);
  let result;
  if (!mode || (mode === "--json" && !file)) {
    result = { prices, production: monthly(), illustration: campaign(), seats32: campaign({ jobs: workloads(199, true) }),
      reducedAudio: campaign({ jobs: workloads(16) }), seats32Reduced: campaign({ jobs: workloads(16, true) }) };
  } else if (["--reconcile", "--settle", "--observe", "--compare-links", "--compare-venue"].includes(mode) && file && !extra) {
    const info = statSync(file);
    if (!info.isFile() || info.size > 1024 * 1024) throw new Error("Expected local JSON up to 1 MiB");
    const input = JSON.parse(readFileSync(file, "utf8"));
    result = mode === "--compare-links" ? compareLinks(input) : mode === "--compare-venue" ? compareVenueBursts(input)
      : mode === "--observe" ? costSample(input) : mode === "--settle" ? settle(input) : reconcile(input);
  } else throw new Error("Usage: node scripts/island-costs.mjs [--json | --reconcile FILE | --observe FILE | --settle FILE | --compare-links FILE | --compare-venue FILE]");
  if (mode) console.log(JSON.stringify(result, null, 2));
  else {
    console.log("Offline USD scenarios, " + prices.month + ". No spend or capacity authorized.");
    console.log("Players    RPC    10% RPC    Streams    Monthly production with moderate voice");
    for (const n of [100, 200, 500, 1000]) {
      const totals = result.production.filter(r => r.players === n && r.mix === "moderate");
      console.log(String(n).padStart(5), ...totals.map(r => r.usd.toFixed(2).padStart(9)));
    }
    console.log("Staging campaign      Fresh   Exhausted   Runs above 32 seats / 64 tracks");
    for (const key of ["illustration", "seats32", "reducedAudio", "seats32Reduced"]) {
      const { incremental, conservative, runs } = result[key];
      console.log(key.padEnd(19), incremental.usd.toFixed(2), conservative.usd.toFixed(2).padStart(10),
        String(runs.filter(r => r.exceedsSeats).length).padStart(10), "/", runs.filter(r => r.exceedsTracks).length);
    }
    console.log("Use --json for individual workloads, price inputs, capacity flags and operator review points.");
  }
}
