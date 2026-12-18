// Multiplayer rollout record (#1491). Local evidence checks only. Never fetch evidence, deploy,
// issue permissions or publish a capacity claim. See docs/multiplayer-rollout.md for the runbook.
import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PHASES = [
  { cases: { baseline: 2 }, drills: ["instrumentation1481", "safety1482", "budget1490", "ordinaryMovement",
    "crowdedPile", "quietAndEmpty", "fakeVsRealMedia", "reconnectHold", "fullRoom"] },
  { cases: { twoRooms: 2 }, drills: ["singleRosterMove1483", "mutualLinks1484", "privateIsolation",
    "audioAtCurrentLimits1489", "chat669", "casinoOwner"] },
  { cases: { twoOwners: 3 }, drills: ["transfer1485", "delivery1486", "twoObserversAndDriver", "lastSeatRace",
    "hostLoss", "coldWake", "staleSnapshot", "preCommitFailure", "lostCommitAck", "travelAndVoiceRestored"] },
  { cases: { distributed: 2, pile: 200 }, drills: ["interaction1487", "destinations1488", "movingBoundary",
    "overlappingOwners", "propAndDuelConflict", "hearing", "tableContinuity1025", "liveHand962"] },
  { cases: { distributed: 500, hubConcentration: 500 }, drills: ["burstJoins", "crossings", "reconnectSurge",
    "busyVenue", "directoryOutage", "relayOutage", "realtimeDeploy", "quietDrain", "degradationAndHeadroom"] },
  { cases: { thousand: 1000 }, drills: ["directory", "rosterRelay", "accountLimits", "realSfuLoad",
    "operatingBudget", "largestHotRegion", "overCapacityAdmission"] }
];
const SWITCHES = ["roster", "voice", "transfers", "transport", "placement"];
const DRILLS = ["oldClient", "rollbackClient", "featureNegotiation", "shadowReconciled", "failedRoom",
  "slowConsumer", "backlog", "storageLoss", "staleGrant", "revokedAccount", "replacementTab",
  "controlOutage", "boundedRetries", "drainGamesLocksAndPrivateSessions", "coldReopen", "soak", "cleanup"];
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
  runId: null, evidence: null, target: fields(COUNTS, blank), actual: fields(COUNTS, blank),
  tickLateMs: tails(), mirrorMs: tails(), joinMs: null, inputMs: tails(), audioGapMs: tails(),
  phones: [{ model: null, frameMs: tails() }], resetMs: { linkA: null, linkB: null, voice: null }
});

export const template = gate => {
  if (!Number.isInteger(gate) || !PHASES[gate]) throw new RangeError("Gate must be 0 through 5");
  const phase = PHASES[gate];
  return {
    version: 1, gate, environment: null, previousReview: null, startedAt: null, finishedAt: null, seed: null,
    clientBuild: null, workerBuild: null, regions: [], topology: null, ownerCap: gate === 2 ? 32 : null,
    updateStrategy: null, rollbackOwner: null, stopConditions: null, flags: fields(SWITCHES, blank),
    approvals: fields(approvals(gate), () => ({ at: null, ref: null })),
    // Candidate thresholds from #1491. Blank local limits require a pre-run decision.
    limits: { tickLateMs: 50, mirrorMs: 400, joinMs: 2000, linkResetMs: 30000, voiceResetMs: 90000,
      inputMs: null, audioGapMs: null, frameMs: null, runUsd: null, monthlyUsd: null },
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

// A verdict describes the submitted chain of records only. Inspect every gate for known breaches,
// even when a missing prerequisite already prevents advancement. Only fixed field paths are reported.
export const assess = (records, now = Date.now()) => {
  const missing = [], breaches = [], runs = new Set(), reviews = new Set();
  const require = (ok, key) => { if (!ok) missing.push(key); };
  const breach = (yes, key) => { if (yes) breaches.push(key); };
  if (!Array.isArray(records) || !records.length || records.length > PHASES.length)
    return { decision: "hold", missing: ["Provide gates 0 through the requested gate in order"], breaches };
  for (let i = 0; i < records.length; i++) {
    const r = records[i] ?? {}, path = "gate" + i + ".", phase = PHASES[i];
    require(r.version === 1 && r.gate === i && r.environment === "staging", path + "identity");
    const started = time(r.startedAt), finished = time(r.finishedAt), reviewed = time(r.review?.at);
    require(started < finished && finished <= reviewed && reviewed <= now, path + "timeline");
    const previous = records[i - 1]?.review;
    require(i === 0 ? r.previousReview === null : started >= time(previous?.at) && r.previousReview === previous?.ref, path + "previousReview");
    for (const k of ["clientBuild", "workerBuild", "topology", "updateStrategy", "rollbackOwner", "stopConditions"])
      require(label(r[k]), path + k);
    require(count(r.seed) && r.seed <= 0xffffffff, path + "seed");
    require(Array.isArray(r.regions) && r.regions.length && r.regions.every(label), path + "regions");
    require(count(r.ownerCap) && r.ownerCap > 0 && (i !== 2 || r.ownerCap === 32), path + "ownerCap");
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
    const limits = r.limits ?? {};
    for (const k of ["runUsd", "monthlyUsd"]) {
      require(finite(limits[k]) && finite(r[k]), path + k);
      breach(finite(r[k]) && finite(limits[k]) && r[k] > limits[k], path + k);
    }
    require(typeof r.joinOffered === "boolean", path + "joinOffered");
    require(r.cases && Object.keys(r.cases).length === Object.keys(phase.cases).length, path + "cases");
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
        const valid = [m.p95, m.p99, m.worst].every(finite) && m.p95 <= m.p99 && m.p99 <= m.worst
          && finite(ceiling) && (worst || ceiling > 0);
        require(valid, prefix + key);
        if (valid) breach(strict ? m.p95 >= ceiling : (worst ? m.worst : m.p95) > ceiling, prefix + key);
      };
      metric("tickLateMs", c.tickLateMs, limits.tickLateMs, true);
      metric("mirrorMs", c.mirrorMs, limits.mirrorMs, true);
      metric("inputMs", c.inputMs, limits.inputMs);
      metric("audioGapMs", c.audioGapMs, limits.audioGapMs, false, true);
      if (r.joinOffered === true) metric("joinMs", c.joinMs, limits.joinMs, true);
      else require(c.joinMs === null, prefix + "joinMs");
      require(Array.isArray(c.phones) && c.phones.length > 0 && c.phones.length <= 32, prefix + "phones");
      if (Array.isArray(c.phones)) for (const [j, phone] of c.phones.slice(0, 32).entries()) {
        require(label(phone?.model), prefix + "phones." + j + ".model");
        metric("phones." + j + ".frameMs", phone?.frameMs, limits.frameMs);
      }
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
  try {
    if (args[0] === "--template" && args.length === 2 && /^[0-5]$/.test(args[1])) {
      console.log(JSON.stringify(template(Number(args[1])), null, 2));
    } else {
      if (!args.length || args.length > PHASES.length || args.some(a => a.startsWith("-"))) throw new Error();
      const records = args.map(file => {
        const info = statSync(file);
        if (!info.isFile() || info.size > 1024 * 1024) throw new Error();
        return JSON.parse(readFileSync(file, "utf8"));
      });
      const result = assess(records);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.decision === "advance" ? 0 : result.decision === "hold" ? 1 : 2;
    }
  } catch {
    console.error("Hold. Supply --template 0..5 or one local JSON file per gate from 0 in order (1 MiB each).");
    process.exitCode = 1;
  }
}
