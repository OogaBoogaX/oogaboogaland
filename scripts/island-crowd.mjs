// #1482, docs/island-crowd.md. One bounded, in-process minute of island inputs, plus a separate voice forecast.
// No client connections or test credentials. The only destination for a frame is the Room's own parser.
import { HZ, pose, roster, round } from "../worker/crowd/paths.js";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { CONTROL_BURST, CONTROL_FRAMES, CONTROL_HZ, flooding, MAX_PLAYERS, MOVE_HZ, OUTSIDE,
  parseClientMessage, REACT_BURST, REACT_HZ, takeToken, voicePeers } from "../worker/src/protocol.js";
import { control, exchange, meter, settlement, start, validPlan } from "../worker/src/crowd-budget.js";
import { COST_PER_GB, egressGB } from "./ooga-chat-capacity.mjs";

const PHASES = { arrive: 10, gather: 8, hold: 12, scatter: 8, cross: 6, reconnect: 5, quiet: 6, drain: 5 };
const LIMITS = { seconds: 60, frames: 700000, bytes: 100000000, networkBytes: 0, spendUsd: 0 };

const options = (args) => {
  const { values } = parseArgs({ args, options: {
    players: { type: "string", default: "200" }, seed: { type: "string", default: "1482" },
    arrival: { type: "string", default: "steady" }
  } });
  const players = Number(values.players), seed = Number(values.seed);
  if (String(players) !== values.players || ![16, 32, 48, 64, 80, 100, 200, 500, 1000].includes(players))
    throw new Error("Choose 16, 32, 48, 64, 80, 100, 200, 500 or 1000 players");
  if (!/^\d{1,10}$/.test(values.seed) || seed > 0xffffffff) throw new Error("Expected an unsigned 32-bit seed");
  if (!["steady", "burst"].includes(values.arrival)) throw new Error("Choose steady or burst arrivals");
  return { players, seed, arrival: values.arrival };
};

const bucket = (tokens, at) => ({ tokens, at });
const connect = (p, ms) => {
  p.online = true;
  p.last = "";
  p.move = bucket(MOVE_HZ, ms);
  p.control = bucket(CONTROL_BURST, ms);
  p.react = bucket(REACT_BURST, ms);
  p.flood = null;
};

const check = (p, text, ms) => {
  const msg = parseClientMessage(text);
  if (!msg || flooding(p, text, ms)) throw new Error("Invalid frame or flood at " + ms);
  const ok = msg.t === "pose" ? takeToken(p.move, MOVE_HZ, ms)
    : msg.t === "react" ? takeToken(p.react, REACT_HZ, ms, REACT_BURST)
    : CONTROL_FRAMES.has(msg.t) && takeToken(p.control, CONTROL_HZ, ms, CONTROL_BURST);
  if (!ok) throw new Error("Unexpected or over-rate " + msg.t + " at " + ms);
  return msg.t;
};

const counts = (crowd, field) => {
  const result = {};
  for (const p of crowd) result[p[field]] = (result[p[field]] || 0) + 1;
  return result;
};

export const replay = (args = [], observer) => {
  const config = options(args), crowd = roster(config), hash = createHash("sha256");
  const totals = { frames: 0, bytes: 0, peakOnline: 0, online: 0 };
  const phases = {};
  let tick = 0;
  for (const [phase, seconds] of Object.entries(PHASES)) {
    const result = phases[phase] = { connects: 0, disconnects: 0, frames: {}, bytes: 0 };
    for (let t = 0; t < seconds * HZ; t++, tick++) {
      if (tick >= LIMITS.seconds * HZ) throw new Error("Time limit");
      const ms = tick * 1000 / HZ;
      observer?.tick(ms, phase);
      const input = (p, text) => {
        const kind = check(p, text, ms), bytes = Buffer.byteLength(text);
        observer?.charge(p.id - 1, bytes);
        totals.bytes += bytes;
        if (++totals.frames > LIMITS.frames || totals.bytes > LIMITS.bytes) throw new Error("Traffic limit");
        result.frames[kind] = (result.frames[kind] || 0) + 1;
        result.bytes += bytes;
        hash.update(ms + " " + p.id + " " + text + "\n");
      };
      for (const p of crowd) {
        const slot = Math.floor((p.id - 1) * seconds * HZ / crowd.length);
        const churn = phase === "reconnect" && p.id % 10 === 0;
        if ((phase === "drain" && t === slot) || (churn && t === 0)) {
          p.online = false;
          result.disconnects++;
          totals.online--;
          hash.update(ms + " " + p.id + " leave\n");
        }
        if ((phase === "arrive" && t === (config.arrival === "burst" ? 0 : slot)) || (churn && t === 2 * HZ)) {
          connect(p, ms);
          result.connects++;
          totals.peakOnline = Math.max(totals.peakOnline, ++totals.online);
          input(p, JSON.stringify({ t: "zone", name: p.zone }));
          const tag = (p.role === "gorilla" ? "gorilla:" : "") + "fixture-" + p.id;
          input(p, JSON.stringify({ t: "body", name: tag }));
        }
        if (!p.online || phase === "quiet" || phase === "drain") continue;
        if (phase === "cross" && p.role === "traveller" && (t === 0 || t === 3 * HZ)) {
          p.zone = t === 0 ? "emberden" : OUTSIDE;
          input(p, JSON.stringify({ t: "zone", name: p.zone }));
          p.last = "";
        }
        const text = pose(p, phase, tick);
        if (text !== p.last) { input(p, text); p.last = text; }
        if (phase === "hold" && t === 5 * HZ) input(p, '{"t":"react","e":"👍"}');
      }
      observer?.occupancy(totals.online);
    }
    result.online = totals.online;
  }
  if (totals.online || totals.peakOnline !== crowd.length) throw new Error("Incomplete replay");
  return {
    manifest: { version: 1, mode: "offline", ...config, hz: HZ, phasesSeconds: PHASES, limits: LIMITS,
      roles: counts(crowd, "role"), clients: counts(crowd, "client"),
      duelPairs: crowd.filter(p => p.id < p.pair).map(p => [p.id, p.pair]), roomLimit: MAX_PLAYERS,
      minimumRooms: Math.ceil(crowd.length / MAX_PLAYERS) },
    phases, totals, traceSha256: hash.digest("hex"), stop: "drained"
  };
};

// A virtual generator exercises the same reservation, heartbeat and final settlement paths.
// The simulated clock never issues real authority. All prices here are zero-spend placeholders.
export const meteredReplay = args => {
  const config = options(args), opens = 1000;
  const run = createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 32);
  const plan = { run, seed: config.seed, players: config.players, machines: 1, publishers: 0,
    opens, startBefore: opens + 1, deadline: opens + 61000, maxLagMs: 1, forecastMicros: 1,
    limit: { frames: LIMITS.frames, bytes: LIMITS.bytes, micros: 1 } };
  if (!validPlan(plan)) throw new Error("Invalid replay plan");
  const state = start(plan, opens);
  let now = opens, local;
  const result = replay(args, {
    tick(ms, phase) {
      now = opens + ms;
      if (ms % 15000 === 0) control(state, "heartbeat", now);
      // Let the simulator's last five seconds drain connections before closing the coordinator.
      if (phase !== "drain") control(state, phase === "quiet" ? "hold" : phase, now);
      if (ms % 5000 !== 0) return;
      const report = local ? local.retire() : { run, machine: 0, serial: 0 };
      const want = { frames: plan.limit.frames - state.actual.frames - (report.used?.frames || 0),
        bytes: plan.limit.bytes - state.actual.bytes - (report.used?.bytes || 0), micros: 1 };
      const lease = exchange(state, { ...report, lagMs: 0, want }, now);
      if (!lease) throw new Error("Replay lease refused");
      local = meter(lease, () => now);
    },
    charge(slot, bytes) {
      if (!local.take(slot, false, { frames: 1, bytes, micros: 0 })) throw new Error("Replay budget exhausted");
    },
    occupancy(online) {
      if (!local.occupancy(online)) throw new Error("Invalid occupancy");
    }
  });
  now = opens + LIMITS.seconds * 1000;
  control(state, "drain", now);
  exchange(state, { ...local.retire(), lagMs: 0 }, now);
  const closed = settlement(state, "offline");
  if (closed?.reason !== "drained" || closed.actual.frames !== result.totals.frames ||
      closed.actual.bytes !== result.totals.bytes) throw new Error("Incomplete metering");
  return closed;
};

// Separate ten-minute, 200-receiver plans from #1482. Compare Room's subscription demand against room.js's
// 64-mid ceiling. The #1490 planning track equivalents describe bandwidth, never the number of subscriptions.
const VOICE = [
  ["quiet", 20, 3, 3], ["social", 80, 12, 12], ["busy", 120, 25, 25],
  ["announcement", 1, 1, 1], ["linked", 100, 30, 4], ["all", 200, 200, 199]
];
export const voicePlans = () => VOICE.map(([name, publishers, speaking, trackEquivalents]) => {
  const receivers = 200, seconds = 600, kbps = 48, trackLimit = 64;
  const linked = name === "linked", links = new Map();
  const people = Array.from({ length: receivers }, (_, i) => {
    // Twenty groups of ten with five publishers each. Separate places leave only reciprocal links audible.
    const id = i + 1, start = i - i % 10 + 1;
    if (linked) links.set(id, new Set(Array.from({ length: 10 }, (_, k) => start + k).filter(n => n !== id)));
    return { id, zone: linked ? "fixture-" + id : OUTSIDE, body: "fixture-" + id,
      voice: { sub: true, track: linked ? i % 10 < 5 : i < publishers } };
  });
  const peers = voicePeers(people, null, links);
  const peakTracks = Math.max(...Array.from(peers.values(), ids => ids.length));
  const gb = egressGB(receivers, trackEquivalents, kbps * 1000, seconds);
  return { name, receivers, publishers, speaking, seconds, kbps, trackEquivalents, gb: round(gb),
    marginalUsd: round(gb * COST_PER_GB), peakTracks, trackLimit, blockedByTrackLimit: peakTracks > trackLimit };
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const output = args[0] === "--metered" ? meteredReplay(args.slice(1)) :
    { ...replay(args), separateVoicePlans: voicePlans() };
  console.log(JSON.stringify(output, null, 2));
}
