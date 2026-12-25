// Multiplayer rollout record (#1491). Local evidence checks only. Never fetch evidence, deploy,
// issue permissions or publish a capacity claim. See docs/multiplayer-rollout.md for the runbook.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PHASES = [
  { cases: { baseline: 2 }, drills: ["instrumentation1481", "safety1482", "budget1490", "ordinaryMovement",
    "crowdedPile", "quietAndEmpty", "fakeVsRealMedia", "reconnectHold", "fullRoom"] },
  { cases: { twoRooms: 2 }, drills: ["singleRosterMove1483", "mutualLinks1484", "privateIsolation",
    "audioAtCurrentLimits1489", "chat669", "casinoOwner"] },
  { cases: { twoOwners: 3 }, drills: ["transfer1485", "delivery1486", "twoObserversAndDriver", "lastSeatRace",
    "hostLoss", "coldWake", "staleSnapshot", "preCommitFailure", "lostCommitAck", "travelAndVoiceRestored"] },
  { cases: { distributed: 200, pile: 200 }, drills: ["interaction1487", "destinations1488", "movingBoundary",
    "overlappingOwners", "propAndDuelConflict", "hearing", "tableContinuity1025", "liveHand962"] },
  { cases: { distributed: 500, hubConcentration: 500 }, drills: ["burstJoins", "crossings", "reconnectSurge",
    "busyVenue", "directoryOutage", "relayOutage", "realtimeDeploy", "quietDrain", "degradationAndHeadroom"] },
  { cases: { thousand: 1000 }, drills: ["directory", "rosterRelay", "accountLimits", "realSfuLoad",
    "operatingBudget", "largestHotRegion", "overCapacityAdmission"] }
];
const SWITCHES = ["roster", "voice", "transfers", "transport", "placement"];
const DRILLS = ["oldClient", "rollbackClient", "featureNegotiation", "shadowReconciled", "failedRoom",
  "slowConsumer", "backlog", "storageLoss", "staleGrant", "revokedAccount", "replacementTab",
  "controlOutage", "controllerLoss", "boundedRetries", "drainGamesLocksAndPrivateSessions", "coldReopen", "soak", "cleanup"];
const HAZARDS = ["unauthorizedMedia", "duplicateOwners", "lostSettlements", "unboundedQueues",
  "shadowWrites", "overloadErrors", "ordinaryAudioRestarts", "leftoverResources"];
const COUNTS = ["signedIn", "hotRegion", "voiceSessions", "talkers", "receivedStreams", "visible", "interactive"];
const EVIDENCE = ["resourceBudgets", "canaryScope", "resetTimeline", "failureTimeline", "largestPassAndFirstFailure",
  "rawUnits", "monthlyProjection", "phoneMatrix", "chatDecision", "pokerDecision", "rollbackProcedure"];
const fields = (keys, make) => Object.fromEntries(keys.map(k => [k, make(k)]));
const blank = () => null;
const tails = () => ({ p95: null, p99: null, worst: null });
const drills = phase => [...DRILLS, ...phase.drills];
const approvals = gate => ["operator", "spend", "data", "thresholds", ...(gate === 5 ? ["thousandRun"] : [])];
const scenario = () => ({
  recovery: { ref: null, linkMs: null, placementMs: null },
  venue: null, runId: null, evidence: null, target: fields(COUNTS, blank), actual: fields(COUNTS, blank),
  tickLateMs: tails(), mirrorMs: tails(), joinMs: null, inputMs: tails(), audioGapMs: tails(),
  phones: [{ model: null, frameMs: tails() }], resetMs: { linkA: null, linkB: null, voice: null }
});

export const template = gate => {
  if (!Number.isInteger(gate) || !PHASES[gate]) throw new RangeError("Gate must be 0 through 5");
  const phase = PHASES[gate];
  return {
    version: 3, gate, accounting: null, environment: null, previousReview: null, startedAt: null, finishedAt: null, seed: null,
    clientBuild: null, workerBuild: null, regions: [], topology: null, ownerCap: gate === 2 ? 32 : null,
    movementOwnerLimit: 48, destinationCapacity: 32, drainVenues: null, updateStrategy: null, rollbackOwner: null, stopConditions: null, flags: fields(SWITCHES, blank),
    approvals: fields(approvals(gate), () => ({ at: null, ref: null })),
    // Candidate thresholds from #1491. Blank local limits require a pre-run decision.
    limits: { tickLateMs: 50, mirrorMs: 400, joinMs: 2000, linkResetMs: 30000, voiceResetMs: 90000,
      placementMs: null, repairMs: null, inputMs: null, audioGapMs: null, frameMs: null, runUsd: null, monthlyUsd: null },
    joinOffered: null, cases: fields(Object.keys(phase.cases), scenario),
    hazards: fields(HAZARDS, blank), drills: fields(drills(phase), () => ({ passed: null, ref: null })),
    evidence: fields(EVIDENCE, blank), runUsd: null, monthlyUsd: null,
    review: { at: null, ref: null, decision: "hold", capacity: "deferred", release: "deferred" }
  };
};

const count = v => Number.isSafeInteger(v) && v >= 0;
const finite = v => Number.isFinite(v) && v >= 0;
const label = v => typeof v === "string" && v.length <= 512 && !!v.trim() && !/^(?:tbd|todo|pending|unknown|n\/a|-)$/i.test(v.trim());
// Accept HTTPS evidence or an immutable content digest. Do not follow URLs or echo input fields.
const evidence = v => {
  if (!label(v)) return false;
  if (/^sha256:[0-9a-f]{64}$/.test(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && u.pathname !== "/";
  } catch { return false; }
};
const time = v => {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)) return NaN;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v.slice(0, -1) + ".000Z" ? ms : NaN;
};

const priceFields = ["estimateUsd", "forecastUsd", "capUsd", "expectedUsd", "actualUsd"];
const meterFields = ["seed", "startMs", "endMs", "players", "frames", "bytes", "playerMs", "machineMs"];
const validRow = row => typeof row?.runId === "string" && /^[0-9a-f]{32}$/.test(row.runId)
  && priceFields.every(k => finite(row[k])) && row.capUsd > 0 && row.forecastUsd > 0
  && meterFields.every(k => count(row[k])) && row.players > 0 && row.players <= 1000
  && row.startMs < row.endMs && row.frames > 0 && row.bytes > 0 && row.machineMs > 0
  && row.playerMs > 0 && row.playerMs <= (row.endMs - row.startMs) * row.players;

const linkFields = ["opens", "messages", "bytes", "replies", "failures", "baselines", "reconnects"];
const balancingFields = ["repairs", "moves", "overflows"];
const lifecycleFields = ["outside", "owners", "observers", "minOthers", "peakLinks", "maxIncoming",
  "maxOutgoing", "restoredObservers", "linkRecoveryMs", "linksLeft", "seatsLeft", "resumes", "replacements",
  "staleRejected", "repaired", "repairMs"];
function lifecycleSummary(data) {
  if (!lifecycleFields.every(k => count(data?.[k]))) throw new Error("Incomplete lifecycle evidence");
  return fields(lifecycleFields, k => data[k]);
}

// Compare observers in one authorized outside cohort only. Never require private visitors
// to appear or infer that a device drew everyone from a successful backend delivery.
function checkLifecycle(row, c, r, path, require, breach) {
  const l = row.network?.lifecycle, limits = r.limits;
  const dense = r.gate >= 4 && r.flags?.transport === "canary" && r.flags?.placement === "canary";
  if (l == null && !dense) return;
  breach(l?.linksLeft > 0 || l?.seatsLeft > 0, path + "drain");
  for (const [elapsed, limit] of [["linkRecoveryMs", "linkResetMs"], ["repairMs", "repairMs"]]) {
    require(finite(limits?.[limit]) && limits[limit] > 0 && count(l?.[elapsed])
      && l[elapsed] <= row.endMs - row.startMs, path + elapsed);
    breach(finite(limits?.[limit]) && l?.[elapsed] > limits[limit], path + elapsed);
  }
  if (!lifecycleFields.every(k => count(l?.[k]))) {
    require(false, path + "counters");
    return;
  }
  require(l.owners >= (dense ? 10 : 2) && l.owners <= r.movementOwnerLimit && l.outside >= l.owners
    && l.outside <= c?.actual?.signedIn && l.outside <= l.owners * Math.min(32, r.ownerCap)
    && l.observers === l.owners && l.minOthers === l.outside - 1, path + "coverage");
  const degree = Math.min(l.owners - 1, 8);
  require(l.maxIncoming > 0 && l.maxOutgoing > 0 && l.maxIncoming <= degree && l.maxOutgoing <= degree
    && l.peakLinks >= l.owners && l.peakLinks <= l.owners * Math.min(l.maxIncoming, l.maxOutgoing)
    && l.peakLinks <= row.network.transport?.opens, path + "links");
  require(l.restoredObservers === l.owners - 1 && l.linkRecoveryMs <= c?.recovery?.linkMs
    && l.repaired > 0 && l.resumes > 0 && l.replacements > 0 && l.staleRejected >= 2, path + "recovery");
}

const monitorKeys = ["samples", "at", "maxGapMs", "spentMicros", "tailMicros", "drainAt", "uncoveredMicros"];
const drainKeys = ["homes", "passes", "firstMs", "confirmedMs"];
function validMonitor(row) {
  const m = row.monitor;
  return monitorKeys.every(k => count(m?.[k])) && ["operator", "cost", "deadline"].includes(m.mode)
    && m.samples > 0 && m.samples <= m.at - row.startMs + 1 && m.at <= row.endMs
    && m.maxGapMs <= m.at - row.startMs && m.at - row.startMs <= m.samples * m.maxGapMs
    && m.drainAt >= row.startMs && m.drainAt <= row.endMs
    && m.spentMicros <= Math.ceil(row.actualUsd * 1e6)
    && m.uncoveredMicros === Math.max(0, Math.ceil(row.actualUsd * 1e6) - m.spentMicros - m.tailMicros);
}

// Optional trusted observer, never instantiated by the CLI. It can reduce
// authority only. Call after recording each private provider window. Keep
// independent controller, generator and guard deadlines even if this process dies.
export function superviseRun(controller, guard, { environment, runId, capMicros, drainMicros, venue }) {
  if (environment !== "crowd-staging" || typeof runId !== "string" || !/^[0-9a-f]{32}$/.test(runId) ||
      !count(capMicros) || !count(drainMicros) || !drainMicros || drainMicros > capMicros)
    throw new Error("Dedicated run and approved thresholds required");
  if (venue != null && (!venueNames.has(venue.name) || !count(venue.capacity) || venue.capacity <= 32 ||
      venue.capacity > 1000 || !venueBudget(venue))) throw new Error("Approved venue limits required");
  let venueStart, priorVenue;
  let last = 0, peak = 0, action = "watch", reason = null, busy = false;
  async function read(fn) {
    let timer;
    try {
      return await Promise.race([fn(), new Promise(resolve => { timer = setTimeout(resolve, 2000, null); })]);
    } catch { return null; }
    finally { clearTimeout(timer); }
  }
  function stop(why) { action = "stop"; reason = why; }

  function acceptVenue(sample) {
    const v = sample.venue;
    if (v?.name !== venue.name || v.runId !== runId || v.capacity !== venue.capacity ||
        !venueFields.every(k => count(v[k])) || v.failures || v.peakConnected > v.peakOccupied ||
        v.peakOccupied > venue.capacity || !validWire(v) || overBudget(v, venue) || v.maxGapMs >= 15000 ||
        v.startMs > v.endMs || v.endMs > sample.at || sample.at - v.endMs >= 15000 || !v.samples ||
        priorVenue && (v.startMs !== venueStart || v.samples <= priorVenue.samples || v.endMs <= priorVenue.endMs ||
          venueFields.some(k => v[k] < priorVenue[k]) || wireKeys.some(k => v.wire[k] < priorVenue.wire[k]))) return false;
    venueStart = v.startMs;
    priorVenue = fields(venueFields, k => v[k]);
    priorVenue.wire = fields(wireKeys, k => v.wire[k]);
    return true;
  }

  return async sample => {
    if (busy) throw new Error("Observation already pending");
    busy = true;
    try {
      // The campaign already rejected this window. Do not delay its stop for more reads.
      if (sample == null && action !== "stop") stop("missing-evidence");
      if (action !== "stop") {
        const [s, a] = await Promise.all([read(() => controller.command(runId, "status")), read(() => guard.alerts(runId))]);
        const now = Date.now(), m = s?.monitor;
        if (sample?.runId !== runId || !count(sample.at) || sample.at <= last || sample.at > now || now - sample.at >= 15000 ||
            last && sample.at - last >= 15000 || !HAZARDS.every(k => count(sample.hazards?.[k]))) stop("missing-evidence");
        else if (HAZARDS.some(k => sample.hazards[k])) stop("hazard");
        else if (venue && !acceptVenue(sample)) stop("venue");
        else if (a?.run !== runId || s?.plan?.run !== runId || s.plan.limit?.micros !== capMicros ||
            a.capMicros !== capMicros || a.attempts !== 0 || !count(a.until) || a.until <= now ||
            a.cleanupPending !== false || s.reason !== null || !count(m?.samples) || m.samples === 0 ||
            ![m.spentMicros, m.tailMicros, s.actual?.micros, s.reserved?.micros, a.peakMicros].every(count) ||
            a.peakMicros < peak || a.peakMicros < m.spentMicros + m.tailMicros ||
            a.lastCostMs !== sample.at || m.at !== sample.at) stop("unverified-control");
        else {
          last = sample.at;
          peak = a.peakMicros;
          const exposure = Math.max(peak, Math.max(s.actual.micros, m.spentMicros) + s.reserved.micros + m.tailMicros);
          if (exposure > capMicros) stop("cap");
          else if (action === "watch" && (s.phase === "drain" || exposure >= drainMicros)) {
            action = "drain";
            reason = s.phase === "drain" ? "controller" : "reserve";
          }
        }
      }
      if (action === "watch") return { runId, action, at: last, peakMicros: peak };
      const reply = await read(() => controller.command(runId, action));
      const confirmed = reply?.plan?.run === runId && (reply.phase === "stopped" ||
        action === "drain" && reply.phase === "drain");
      if (!confirmed && action === "drain") {
        stop("unconfirmed-drain");
        const halted = await read(() => controller.command(runId, action));
        return { runId, action, reason, confirmed: halted?.plan?.run === runId && halted.phase === "stopped" };
      }
      return { runId, action, reason, confirmed };
    } finally { busy = false; }
  };
}

// Join an already-approved cost feed to the guard and generator watchdog.
// The first (pre-lease) window has no machine reports. Subsequent windows
// require every assigned machine, even during quiet poses. Never issue a
// start, grant, heartbeat or lease. Failure latches the emergency stop.
export function watchCampaign(controller, guard, limits, deliver) {
  const { runId, startMs, machines, maxLagMs, arrivalMs = 0 } = limits;
  if (!count(startMs) || !startMs || !count(machines) || machines < 1 || machines > 200 ||
      !count(arrivalMs) || arrivalMs > 60000 || !count(maxLagMs) || !maxLagMs || maxLagMs > 5000 || typeof deliver !== "function")
    throw new Error("Approved campaign required");
  const supervise = superviseRun(controller, guard, limits);
  let previous, busy = false, terminal, through = startMs, admitted = false;
  return async ({ usage, generators, hazards, venue, preparing = false } = {}) => {
    if (busy) throw new Error("Observation already pending");
    if (terminal?.confirmed) return terminal;
    busy = true;
    let timer, fault = "window";
    try {
      if (terminal) return terminal = await supervise(null);
      const now = Date.now();
      if (usage?.run !== runId || usage.start !== through || !count(usage.end) || usage.end <= through ||
          usage.end > now || now - usage.end >= 5000 || usage.end - through > 5000 ||
          !Array.isArray(generators) ||
          (preparing && (admitted || usage.end - startMs > 30000)) ||
          generators.length !== (previous && !preparing ? machines : 0)) throw new Error("Incomplete window");
      // Only fixed diagnostic labels leave the watchdog. Never pass a
      // transport exception or caller-supplied field into campaign logs.
      const hazard = HAZARDS.find(k => hazards?.[k] !== 0);
      if (hazard) {
        fault = hazard;
        throw new Error("Unsafe window");
      }
      fault = "generator";
      const rows = new Array(machines);
      let peakLagMs = 0, online = 0;
      for (const row of generators) {
        const id = row?.machine;
        if (row?.run !== runId || !count(id) || id >= machines || rows[id] !== undefined || row.stopped !== false ||
            row.saturated !== false || row.ended === true || !count(row.sequence) || !count(row.peakLag) ||
            row.peakLag > maxLagMs) throw new Error("Generator unavailable");
        if (!row.sequence && !previous[id] && usage.end < startMs + Math.floor(arrivalMs * id / machines)) {
          rows[id] = 0;
          continue;
        }
        if (!count(row.online) || row.online > 1000 ||
            row.sequence <= (previous[id] ?? 0)) throw new Error("Generator unavailable");
        rows[id] = row.sequence;
        online += row.online;
        peakLagMs = Math.max(peakLagMs, row.peakLag);
      }
      if (online > 1000) throw new Error("Unexpected occupancy");
      fault = "cost-delivery";
      const { reading } = await Promise.race([deliver(usage), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Cost timeout")), 4500);
      })]);
      if (reading?.run !== runId || reading.startMs !== startMs || reading.at !== usage.end ||
          !count(reading.spentMicros) || !count(reading.tailMicros))
        throw new Error("Unmatched reading");
      fault = "supervision";
      const decision = await supervise({ runId, at: usage.end, hazards, venue });
      through = usage.end;
      if (generators.length) admitted = true;
      previous = rows;
      const result = { ...decision, peakLagMs, online, spentMicros: reading.spentMicros, tailMicros: reading.tailMicros };
      if (decision.action === "stop") terminal = result;
      return result;
    } catch {
      terminal = { ...await supervise(null), fault };
      return terminal;
    } finally { clearTimeout(timer); busy = false; }
  };
}

const venueNames = new Set(["emberden-aquarium", "emberden-casino", "timechain-sphere", "dsb-studio", "arcade"]);
const inventory = names => Array.isArray(names) && names.length <= venueNames.size &&
  names.every(name => venueNames.has(name)) && new Set(names).size === names.length;

const venueFields = ["capacity", "startMs", "endMs", "samples", "maxGapMs", "peakConnected", "peakOccupied",
  "peakDoors", "peakLocks", "ticks", "receivers", "rows", "deferred", "bytes", "failures"];

const wireKeys = ["sends", "sentBytes", "failed", "welcome", "welcomeBytes", "legacy", "legacyBytes",
  "roster", "rosterBytes", "site", "siteBytes", "voice", "voiceBytes"];

// Recheck the disjoint groups on import and on live observations. A shared
// serialization still produces one outbound frame per receiving socket.
function validWire(v) {
  const w = v.wire;
  if (!wireKeys.every(k => count(w?.[k]))) return false;
  let sends = v.receivers, bytes = v.bytes;
  for (const key of ["welcome", "legacy", "roster", "site", "voice"]) {
    const n = w[key], size = w[key + "Bytes"];
    if (n > size || !n && size) return false;
    sends += n;
    bytes += size;
  }
  return w.sends >= sends && w.sentBytes >= bytes && w.sentBytes >= w.sends && (w.sends > 0 || w.sentBytes === 0);
}

function venueBudget(plan) {
  return count(plan?.maxDeferred) && count(plan.maxSends) && plan.maxSends > 0 &&
    count(plan.maxSentBytes) && plan.maxSentBytes >= plan.maxSends;
}

function overBudget(v, plan) {
  return v?.wire?.failed > 0 || count(plan?.maxDeferred) && v?.deferred > plan.maxDeferred ||
    count(plan?.maxSends) && v?.wire?.sends > plan.maxSends ||
    count(plan?.maxSentBytes) && v?.wire?.sentBytes > plan.maxSentBytes;
}

function validVenue(v, row) {
  return venueNames.has(v?.name) && v.runId === row.runId && validDrain(row) && row.islandDrain.venues.includes(v.name)
    && venueFields.every(k => count(v[k])) && validWire(v) && v.capacity > 32 && v.capacity <= 1000
    && v.startMs >= row.startMs && v.endMs <= row.endMs && v.samples >= 2 && v.maxGapMs > 0 && v.maxGapMs < 15000
    && v.endMs - v.startMs >= v.samples - 1 && v.endMs - v.startMs >= v.maxGapMs
    && v.endMs - v.startMs <= (v.samples - 1) * v.maxGapMs
    && v.peakConnected <= row.players && v.peakConnected <= v.peakOccupied && v.peakOccupied <= 1000;
}

const validCapacity = n => count(n) && n >= 32 && n <= 1000;

function checkVenue(row, plan, capacity, path, require, breach) {
  const v = row.venue;
  if (plan == null && v == null) return;
  require(validVenue(v, row) && v.capacity === capacity && v.name === plan?.name, path + "authority");
  require(evidence(plan?.gameplay) && evidence(plan?.lastSeatRace) && venueBudget(plan), path + "evidence");
  require(evidence(plan?.roster) && v?.wire?.welcome >= v?.peakConnected &&
    v?.wire?.roster >= v?.peakConnected, path + "roster");
  if (v?.wire?.voice > 0) require(evidence(plan?.voice), path + "voice");
  require(count(plan?.targetConnected) && plan.targetConnected > 32 && plan.targetConnected <= capacity &&
    v?.peakConnected >= plan.targetConnected, path + "population");
  require(v?.ticks > 0 && v?.receivers > 0 && v?.rows > 0 && v?.bytes > 0, path + "motion");
  // The plan and the measured venue each supply a ceiling. Exceeding
  // either is a breach, even when the other cannot be checked.
  const overfull = [v?.peakOccupied, v?.peakConnected].some(n => finite(n) &&
    (n > capacity || validCapacity(v?.capacity) && n > v.capacity));
  breach(overfull || v?.failures > 0 || overBudget(v, plan), path + "limits");
}

function validDrain(row) {
  const d = row.islandDrain;
  return inventory(d?.venues) && drainKeys.every(k => count(d?.[k])) && d.runId === row.runId && d.homes === 32 && d.passes === 2
    && d.firstMs >= row.cleanup?.confirmedMs && d.confirmedMs - d.firstMs >= 1000
    && d.confirmedMs - d.firstMs <= 10000;
}

function checkOperations(row, { flags, drainVenues }, path, require, breach) {
  const m = row.monitor;
  require(validMonitor(row), path + "monitor");
  require(m?.mode !== "cost" && m?.uncoveredMicros === 0, path + "reserve");
  breach(m?.maxGapMs >= 15000 || count(m?.at) && row.endMs - m.at >= 15000, path + "meterLost");
  const spent = count(m?.spentMicros) ? m.spentMicros : 0;
  const tail = count(m?.tailMicros) ? m.tailMicros : 0;
  breach(finite(row.capUsd) && spent + tail > Math.round(row.capUsd * 1e6), path + "providerBudget");
  if (row.islandDrain != null || flags?.transport === "canary" && flags?.placement === "canary")
    require(validDrain(row) && inventory(drainVenues) && drainVenues.length === row.islandDrain.venues.length &&
      drainVenues.every(name => row.islandDrain.venues.includes(name)), path + "islandDrain");
}

function validDelivery(network, t) {
  const batches = t.batches, delivered = network.receivedBatches, received = network.receivedMessages;
  if (!count(delivered)) return false;
  if (batches === undefined && received === undefined) return delivered <= t.messages;
  const missing = t.messages - received;
  return count(batches) && count(received) && missing >= 0 && delivered >= received && delivered <= 8 * received
    && batches >= t.messages && batches <= 8 * t.messages && batches - delivered >= missing
    && batches - delivered <= 8 * missing;
}

function validRecovery(row) {
  const { cleanup, network } = row;
  const t = network?.transport, b = network?.balancing;
  return count(cleanup?.attempts) && cleanup.attempts > 0 && cleanup.attempts <= 6
    && count(cleanup.confirmedMs) && cleanup.confirmedMs >= row.endMs
    && linkFields.every(k => count(t?.[k])) && balancingFields.every(k => count(b?.[k]))
    && validDelivery(network, t) && count(network.fallbackRpc)
    && t.reconnects <= t.opens && !!t.messages === !!t.bytes;
}

// A transport failure can be part of a planned drill. Require evidence of recovery.
// An unresolved ownership repair or side effect in read-only mode is always a breach.
function checkRecovery(row, c, flags, limits, path, require, breach) {
  const b = row.network?.balancing;
  breach(count(b?.repairs) && b.repairs > 0, path + "pendingRepairs");
  const readonly = flags?.placement === "shadow" || flags?.placement === "off";
  breach(readonly && (b?.moves > 0 || b?.overflows > 0), path + "placementWrites");
  if (!validRecovery(row)) {
    require(false, path + "receipt");
    return;
  }
  const t = row.network.transport;
  const active = flags?.transport === "canary" || linkFields.some(k => t[k] > 0);
  const placed = flags?.placement === "canary" || b.moves > 0 || b.overflows > 0;
  const evidenceFor = (name, limit) => {
    const ms = c?.recovery?.[name];
    require(evidence(c?.recovery?.ref) && count(ms) && ms <= row.endMs - row.startMs
      && finite(limit) && limit > 0, path + name);
  };
  if (active) {
    require(flags?.transport !== "off" && t.reconnects > 0 && t.baselines > 0 && t.replies > 0
      && row.network.receivedBatches > 0, path + "restoredDelivery");
    if (flags?.transport === "canary")
      require(t.batches > 0 && row.network.receivedMessages > 0, path + "physicalCounts");
    evidenceFor("linkMs", limits?.linkResetMs);
  }
  if (placed) {
    require(b.moves > 0 || b.overflows > 0, path + "automaticPlacement");
    evidenceFor("placementMs", limits?.placementMs);
  }
}

// Import a #1490 settlement report into a new, held record. Keep aggregate case fields only.
// Index the original file by digest for human review. No operator decision is inferred.
export const importCosts = (gate, json) => {
  const costs = JSON.parse(json), r = template(gate), names = Object.keys(r.cases);
  if (costs?.version !== 2 || !["offline", "crowd-staging"].includes(costs.source)
      || !Array.isArray(costs.cases) || costs.cases.length !== names.length
      || !Array.isArray(costs.reports) || costs.reports.length !== names.length
      || !finite(costs.runUsd) || !finite(costs.monthlyUsd) || costs.projection?.usd !== costs.monthlyUsd
      || typeof costs.exceedsCap !== "boolean") throw new Error("Invalid settlement report");
  const rows = costs.cases.map((row, i) => {
    const report = costs.reports[i];
    if (!validRow(row) || row.runId !== report?.runId || row.startMs !== report.startMs
        || row.endMs !== report.endMs || report.expected?.usd !== row.expectedUsd
        || report.actual?.usd !== row.actualUsd
        || Math.round(report.actual?.units?.playerHours * 3600000) !== row.playerMs)
      throw new Error("Inconsistent settlement report");
    r.cases[names[i]].runId = row.runId;
    const summary = fields(["runId", ...meterFields, ...priceFields], k => row[k]);
    if (costs.source === "offline") {
      if (row.network !== null || row.cleanup !== null || row.monitor != null || row.islandDrain != null || row.venue != null) throw new Error("Unexpected live evidence");
      return { ...summary, network: null, cleanup: null };
    }
    if (!validRecovery(row)) throw new Error("Incomplete network or cleanup evidence");
    if (!validMonitor(row) || row.islandDrain != null && !validDrain(row))
      throw new Error("Incomplete supervision or drain evidence");
    const monitor = { ...fields(monitorKeys, k => row.monitor[k]), mode: row.monitor.mode };
    const islandDrain = row.islandDrain == null ? null :
      { runId: row.runId, venues: [...row.islandDrain.venues], ...fields(drainKeys, k => row.islandDrain[k]) };
    if (row.venue != null && !validVenue(row.venue, row)) throw new Error("Invalid venue evidence");
    const venue = row.venue == null ? null : { runId: row.runId, name: row.venue.name,
      wire: fields(wireKeys, k => row.venue.wire[k]), ...fields(venueFields, k => row.venue[k]) };
    return { ...summary, monitor, islandDrain, venue, cleanup: { attempts: row.cleanup.attempts, confirmedMs: row.cleanup.confirmedMs },
      network: { lifecycle: row.network.lifecycle == null ? null : lifecycleSummary(row.network.lifecycle),
        transport: fields(row.network.transport.batches === undefined ? linkFields : [...linkFields, "batches"],
          k => row.network.transport[k]),
        receivedMessages: row.network.receivedMessages,
        balancing: fields(balancingFields, k => row.network.balancing[k]),
        receivedBatches: row.network.receivedBatches, fallbackRpc: row.network.fallbackRpc } };
  });
  if (costs.offlineRouting != null) {
    if (costs.source !== "offline" || rows.length !== 1 || costs.offlineRouting.runId !== rows[0].runId)
      throw new Error("Mismatched rehearsal");
    r.rehearsal = lifecycleSummary(costs.offlineRouting.lifecycle);
  }
  const digest = "sha256:" + createHash("sha256").update(json).digest("hex");
  r.evidence.rawUnits = digest;
  r.evidence.monthlyProjection = digest;
  r.accounting = { source: costs.source, rows, monthlyUsd: costs.monthlyUsd, exceedsCap: costs.exceedsCap };
  r.seed = rows[0].seed;
  r.runUsd = costs.runUsd;
  r.monthlyUsd = costs.monthlyUsd;
  return r;
};

function checkCosts(r, names, started, finished, path, require, breach) {
  const a = r.accounting;
  require(r.rehearsal == null, path + "rehearsal");
  require(a?.source === "crowd-staging", path + "source");
  require(a?.monthlyUsd === r.monthlyUsd, path + "monthlyUsd");
  breach(finite(a?.monthlyUsd) && finite(r.limits?.monthlyUsd) && a.monthlyUsd > r.limits.monthlyUsd, path + "monthlyUsd");
  require(typeof a?.exceedsCap === "boolean", path + "exceedsCap");
  breach(a?.exceedsCap === true, path + "exceedsCap");
  const rows = Array.isArray(a?.rows) ? a.rows : [];
  require(rows.length === names.length, path + "rows");
  // A missing receipt cannot hide a slow recovery, even if the entire row is absent.
  for (const name of names) {
    const recovery = r.cases?.[name]?.recovery;
    for (const [key, limit] of [["linkMs", r.limits?.linkResetMs], ["placementMs", r.limits?.placementMs]])
      breach(finite(recovery?.[key]) && finite(limit) && recovery[key] > limit, path + name + "." + key);
  }
  const limit = r.destinationCapacity;
  // A missing capacity is not a capacity of zero.
  const capacity = validCapacity(limit) ? limit : undefined;
  require(capacity !== undefined, path + "destinationCapacity");
  if (capacity > 32) require(names.some(name => r.cases?.[name]?.venue != null), path + "venue");
  const caseFor = id => typeof id === "string" && id ? names.find(k => r.cases?.[k]?.runId === id) : undefined;
  let total = 0, previous = started;
  for (const [i, row] of rows.entries()) {
    // Keep the order check below. For incomplete reports associate failures with
    // the recorded run when possible, and never print an untrusted identifier.
    const name = caseFor(row?.runId) ?? caseFor(row?.venue?.runId) ?? caseFor(row?.islandDrain?.runId) ?? names[i] ?? "extra";
    const c = r.cases?.[name];
    if (row && a.source !== "offline") {
      checkOperations(row, r, path + name + ".", require, breach);
      checkVenue(row, c?.venue, capacity, path + name + ".venue.", require, breach);
      checkLifecycle(row, c, r, path + name + ".lifecycle.", require, breach);
      checkRecovery(row, c, r.flags, r.limits, path + name + ".", require, breach);
    }
    breach(finite(row?.capUsd) && priceFields.some(k => finite(row[k]) && row[k] > row.capUsd), path + name + ".capUsd");
    // A missing measurement cannot erase a recorded charge.
    if (finite(row?.actualUsd)) total += row.actualUsd;
    if (!validRow(row)) {
      require(false, path + name);
      continue;
    }
    require(name === names[i] && row.runId === c?.runId && row.seed === r.seed && row.players >= c?.actual?.signedIn
      && row.startMs >= previous && row.endMs <= finished, path + name);
    previous = row.islandDrain?.confirmedMs ?? row.cleanup?.confirmedMs ?? row.endMs;
    require(previous <= finished, path + name + ".cleanupWindow");
  }
  require(total === r.runUsd, path + "runUsd");
  breach(finite(r.limits?.runUsd) && total > r.limits.runUsd, path + "runUsd");
}

// A verdict describes the submitted chain of records only. Inspect every gate for known breaches,
// even when a missing prerequisite already prevents advancement. Only fixed field paths are reported.
export const assess = (records, now = Date.now()) => {
  const missing = [], breaches = [], runs = new Set(), reviews = new Set();
  const require = (ok, key) => { if (!ok) missing.push(key); };
  const breach = (yes, key) => { if (yes) breaches.push(key); };
  if (!Array.isArray(records) || !records.length || records.length > PHASES.length)
    return { decision: "hold", missing: ["Provide gates 0 through the requested gate in order"], breaches };
  for (let i = 0; i < records.length; i++) {
    const r = records[i] ?? {}, path = "gate" + i + ".", expected = PHASES[i];
    // Misplaced records still fail identity. Inspect both sets of known cases and drills.
    const declared = Number.isInteger(r.gate) && PHASES[r.gate];
    const phase = !declared || declared === expected ? expected : {
      cases: { ...expected.cases, ...declared.cases }, drills: [...expected.drills, ...declared.drills]
    };
    require(r.version === 3 && r.gate === i && r.environment === "staging", path + "identity");
    const started = time(r.startedAt), finished = time(r.finishedAt), reviewed = time(r.review?.at);
    require(started < finished && finished <= reviewed && reviewed <= now, path + "timeline");
    const previous = records[i - 1]?.review;
    require(i === 0 ? r.previousReview === null : started >= time(previous?.at) && r.previousReview === previous?.ref, path + "previousReview");
    for (const k of ["clientBuild", "workerBuild", "topology", "updateStrategy", "rollbackOwner", "stopConditions"])
      require(label(r[k]), path + k);
    require(count(r.seed) && r.seed <= 0xffffffff, path + "seed");
    require(Array.isArray(r.regions) && r.regions.length && r.regions.every(label), path + "regions");
    require(count(r.ownerCap) && r.ownerCap > 0 && (i !== 2 || r.ownerCap === 32), path + "ownerCap");
    require(count(r.movementOwnerLimit) && r.movementOwnerLimit >= 32 && r.movementOwnerLimit <= 64,
      path + "movementOwnerLimit");
    for (const k of SWITCHES) require(["off", "current", "shadow", "canary"].includes(r.flags?.[k]), path + "flags." + k);
    for (const k of approvals(i)) {
      const approval = r.approvals?.[k];
      require(evidence(approval?.ref) && time(approval.at) < started, path + "approvals." + k);
    }
    if (i === 5) {
      const extra = r.approvals?.thousandRun;
      require(time(extra?.at) >= time(previous?.at) && extra?.ref !== previous?.ref
        && extra?.ref !== r.approvals?.operator?.ref, path + "separateThousandApproval");
    }
    for (const k of EVIDENCE) require(evidence(r.evidence?.[k]), path + "evidence." + k);
    for (const k of HAZARDS) {
      const n = r.hazards?.[k];
      require(count(n), path + "hazards." + k);
      breach(finite(n) && n > 0, path + "hazards." + k);
    }
    for (const k of drills(phase)) {
      const drill = r.drills?.[k];
      require(drill?.passed === true && evidence(drill.ref), path + "drills." + k);
      breach(drill?.passed === false, path + "drills." + k);
    }
    checkCosts(r, Object.keys(phase.cases), started, finished, path + "accounting.", require, breach);
    const limits = r.limits ?? {};
    for (const k of ["runUsd", "monthlyUsd"]) {
      require(finite(limits[k]) && finite(r[k]), path + k);
      breach(finite(r[k]) && finite(limits[k]) && r[k] > limits[k], path + k);
    }
    require(typeof r.joinOffered === "boolean", path + "joinOffered");
    require(r.cases && Object.keys(r.cases).length === Object.keys(phase.cases).length, path + "cases");
    if (i === 3) {
      // Check the two layouts against each other as well as each run's own minimum.
      for (const k of ["target", "actual"])
        require(r.cases?.distributed?.[k]?.signedIn === r.cases?.pile?.[k]?.signedIn, path + "population." + k);
      const rows = r.accounting?.rows;
      require(Array.isArray(rows) && rows.length === 2 && rows[0]?.players === rows[1]?.players,
        path + "population.players");
    }
    const crowded = i === 3 ? "pile" : i === 4 ? "hubConcentration" : null;
    if (crowded) for (const k of ["target", "actual"])
      require(r.cases?.[crowded]?.[k]?.hotRegion > r.cases?.distributed?.[k]?.hotRegion, path + crowded + "." + k);
    for (const [name, minimum] of Object.entries(phase.cases)) {
      const c = r.cases?.[name] ?? {}, prefix = path + name + ".";
      require(label(c.runId) && c.runId === c.runId.trim() && !runs.has(c.runId), prefix + "runId");
      runs.add(c.runId);
      require(evidence(c.evidence), prefix + "evidence");
      for (const k of COUNTS) {
        const target = c.target?.[k], actual = c.actual?.[k];
        require(count(target) && count(actual) && actual >= target, prefix + k);
      }
      for (const key of ["actual", "target"]) {
        const a = c[key] ?? {};
        // Count remote people at one observing phone, excluding itself. A quiet publisher
        // can still send media. A linked publisher can be outside the observer's region.
        require(a.signedIn >= minimum && a.hotRegion >= (name === "pile" ? 200 : 2) && a.hotRegion <= a.signedIn
          && a.voiceSessions <= a.signedIn && a.talkers > 0 && a.talkers <= a.voiceSessions
          && a.receivedStreams > 0 && a.receivedStreams < a.voiceSessions
          && a.interactive > 0 && a.interactive <= a.visible && a.visible < a.hotRegion, prefix + key);
      }
      const metric = (key, samples, ceiling, strict = false, worst = false) => {
        const m = samples ?? {};
        const samplesMs = [m.p95, m.p99, m.worst], bounded = finite(ceiling) && (worst || ceiling > 0);
        require(bounded && samplesMs.every(finite) && m.p95 <= m.p99 && m.p99 <= m.worst, prefix + key);
        // A percentile above an absolute gap limit proves the worst exceeded it too.
        // Only the p95 can establish a breach of a p95 limit.
        if (bounded) breach(worst ? samplesMs.some(ms => finite(ms) && ms > ceiling)
          : finite(m.p95) && (strict ? m.p95 >= ceiling : m.p95 > ceiling), prefix + key);
      };
      metric("tickLateMs", c.tickLateMs, limits.tickLateMs, true);
      metric("mirrorMs", c.mirrorMs, limits.mirrorMs, true);
      metric("inputMs", c.inputMs, limits.inputMs);
      metric("audioGapMs", c.audioGapMs, limits.audioGapMs, false, true);
      if (r.joinOffered !== true) require(c.joinMs === null, prefix + "joinMs");
      if (r.joinOffered === true || c.joinMs != null) metric("joinMs", c.joinMs, limits.joinMs, true);
      require(Array.isArray(c.phones) && c.phones.length > 0 && c.phones.length <= 32, prefix + "phones");
      if (Array.isArray(c.phones)) for (const [j, phone] of c.phones.slice(0, 32).entries()) {
        require(label(phone?.model), prefix + "phones." + j + ".model");
        metric("phones." + j + ".frameMs", phone?.frameMs, limits.frameMs);
      }
      // Bound the diagnostic list even for an oversized record. A known
      // failure beyond the allowed 32 devices still requires recovery.
      if (Array.isArray(c.phones) && c.phones.length > 32 && finite(limits.frameMs) && limits.frameMs > 0)
        breach(c.phones.some((p, j) => j >= 32 && finite(p?.frameMs?.p95) && p.frameMs.p95 > limits.frameMs),
          prefix + "phones");
      for (const k of ["linkA", "linkB", "voice"]) {
        const ms = c.resetMs?.[k], limit = k === "voice" ? limits.voiceResetMs : limits.linkResetMs;
        require(finite(ms) && finite(limit) && limit > 0, prefix + "resetMs." + k);
        breach(finite(ms) && finite(limit) && ms > limit, prefix + "resetMs." + k);
      }
    }
    const review = r.review ?? {};
    require(evidence(review.ref) && !reviews.has(review.ref), path + "review.ref");
    reviews.add(review.ref);
    require(review.decision === "advance", path + "review.decision");
    breach(review.decision === "revert", path + "review.decision");
    for (const k of ["capacity", "release"])
      require(review[k] === "deferred" || evidence(review[k]), path + "review." + k);
  }
  return { decision: breaches.length ? "revert" : missing.length ? "hold" : "advance",
    through: records.length - 1, missing, breaches };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const read = file => {
    const info = statSync(file);
    if (!info.isFile() || info.size > 1024 * 1024) throw new Error();
    return readFileSync(file, "utf8");
  };
  try {
    if (args[0] === "--template" && args.length === 2 && /^[0-5]$/.test(args[1])) {
      console.log(JSON.stringify(template(Number(args[1])), null, 2));
    } else if (args[0] === "--import" && args.length === 3 && /^[0-5]$/.test(args[1])) {
      console.log(JSON.stringify(importCosts(Number(args[1]), read(args[2])), null, 2));
    } else {
      if (!args.length || args.length > PHASES.length || args.some(a => a.startsWith("-"))) throw new Error();
      const records = args.map(file => JSON.parse(read(file)));
      const result = assess(records);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.decision === "advance" ? 0 : result.decision === "hold" ? 1 : 2;
    }
  } catch {
    console.error("Hold. Supply --template N, --import N FILE (N=0..5), or one local JSON file per gate from 0 in order (1 MiB each).");
    process.exitCode = 1;
  }
}
