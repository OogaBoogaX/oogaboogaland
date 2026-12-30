// Room-only detail for a continuous Inspector watch, discarded on sleep or at the end of the lease. No timers,
// retained player or socket references, account IDs or message contents. Fixed names bound malformed traffic.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { venueName } from "./socket-home.js";
const TYPES = new Set(["pose", "here", "visible", "hub", "body", "zone", "back", "travel", "hp", "prop", "hand",
  "react", "chat", "pm", "link", "link-all", "call", "mute", "studio", "chalk", "gallery-lift", "suite",
  "binary", "community", "site-roster-resync", "rejected", "unknown"]);
const TICKS = 256;
const NON_ASCII = /[^\x00-\x7f]/;

// Count WebSocket payload bytes before compression, without allocating an encoded copy. An isolated surrogate
// becomes the three-byte replacement character, a pair a single four-byte code point.
export function payloadBytes(data) {
  if (typeof data !== "string") return data.byteLength;
  let bytes = data.length;
  if (!NON_ASCII.test(data)) return bytes;
  for (let i = 0; i < data.length; i++) {
    const c = data.codePointAt(i);
    if (c > 0xffff) { bytes += 2; i++; }
    else if (c >= 0x800) bytes += 2;
    else if (c >= 0x80) bytes++;
  }
  return bytes;
}

// Aggregate physical sends for enlarged staging venues. The Room owns
// serialization. Recognize only its fixed frame prefixes, without parsing
// or retaining any player, recipient, payload or remote session data.
export function venueWire(env, name) {
  const cap = env?.DESTINATION_CAPACITY;
  if (!multiplayerRuntime(env) || !["drain", "partitioned"].includes(env.MOVEMENT_HOST) ||
      env.DESTINATION_ADMISSION !== "1" || typeof cap !== "string" ||
      !/^[1-9]\d{1,3}$/.test(cap) || +cap <= 32 || +cap > 1000) return null;
  const flag = name === "emberden-aquarium" || name === "emberden-casino" ? "CASINO" :
    name === "timechain-sphere" ? "SPHERE" : name === "dsb-studio" ? "STUDIO" : name === "arcade" ? "ARCADE" : name === "island-hq" ? "HQ" : "";
  if (!flag || env["DESTINATION_" + flag] !== "1") return null;
  const counts = { sends: 0, sentBytes: 0, failed: 0, welcome: 0, welcomeBytes: 0, legacy: 0, legacyBytes: 0,
    roster: 0, rosterBytes: 0, site: 0, siteBytes: 0, voice: 0, voiceBytes: 0 };
  return {
    failed() { counts.failed++; },
    sent(data) {
      const n = payloadBytes(data);
      counts.sends++;
      counts.sentBytes += n;
      if (typeof data !== "string") return;
      if (data.startsWith('{"t":"venue-roster"')) { counts.roster++; counts.rosterBytes += n; }
      else if (data.startsWith('{"t":"site-roster"')) { counts.site++; counts.siteBytes += n; }
      else if (data.startsWith('{"t":"voice"') || data.startsWith('{"t":"voice-shared"')) {
        counts.voice++;
        counts.voiceBytes += n;
      } else if (data.startsWith('{"t":"welcome"')) { counts.welcome++; counts.welcomeBytes += n; }
      else if (data.startsWith('{"t":"join"') || data.startsWith('{"t":"body"') ||
          data.startsWith('{"t":"leave"') || data.startsWith('{"t":"zone"')) {
        counts.legacy++;
        counts.legacyBytes += n;
      }
    },
    read() { return { ...counts }; }
  };
}

export function roomMetrics(from) {
  const late = new Float64Array(TICKS);
  let ticks = 0, lastTick = 0;
  const changed = new WeakMap();
  let pending = 0, oldest = 0;
  const messages = {}, bytes = {};
  const counts = { from, sends: 0, sentBytes: 0, failedSends: 0, snapshots: 0, snapshotBytes: 0, largest: 0,
    joins: 0, holds: 0, resumes: 0, leaves: 0, full: 0, sweeps: 0, accountReads: 0, readFailures: 0,
    coalesced: 0, refusedPoses: 0, highWater: 0, waited: 0 };
  return {
    payloadBytes,
    incoming(type, data) {
      const key = TYPES.has(type) ? type : "other";
      messages[key] = (messages[key] || 0) + 1;
      bytes[key] = (bytes[key] || 0) + payloadBytes(data);
    },
    sent(data, snapshot) {
      const n = payloadBytes(data);
      counts.sends++;
      counts.sentBytes += n;
      if (snapshot) {
        counts.snapshots++;
        counts.snapshotBytes += n;
        counts.largest = Math.max(counts.largest, n);
      }
    },
    failed() { counts.failedSends++; },
    event(kind) {
      if (kind === "join") counts.joins++;
      else if (kind === "hold") counts.holds++;
      else if (kind === "resume") counts.resumes++;
      else if (kind === "leave") counts.leaves++;
      else if (kind === "full") counts.full++;
    },
    sweep() { counts.sweeps++; },
    read() { counts.accountReads++; },
    readFailed() { counts.readFailures++; },
    refusedPose() { counts.refusedPoses++; },
    // The pose path overwrites a record in place. Measure changes per flush, never store the pose itself.
    pose(p, at) {
      if (changed.get(p) === ticks) { counts.coalesced++; return; }
      changed.set(p, ticks);
      if (!pending) oldest = at;
      counts.highWater = Math.max(counts.highWater, ++pending);
    },
    cancel() { oldest = pending = 0; },
    tick(at, due) {
      if (pending) counts.waited = Math.max(counts.waited, at - oldest);
      oldest = pending = 0;
      late[ticks++ % TICKS] = Math.max(0, at - due);
      lastTick = at;
    },
    // Nearest-rank lateness over the most recent flush timers. Copy on report only, leaving the ring intact.
    report() {
      const sorted = late.slice(0, Math.min(ticks, TICKS)).sort();
      const n = sorted.length;
      return { ...counts, messages: { ...messages }, bytes: { ...bytes }, ticks, lastTick, pending, oldest, samples: n,
        p50: sorted[Math.ceil(n * .5) - 1], p95: sorted[Math.ceil(n * .95) - 1], p99: sorted[Math.ceil(n * .99) - 1] };
    },
  };
}

// Staging-only routing counters for the physical socket home. Unlike the detailed Inspector
// watch these feed renewals without a viewer. No storage, extra tick or reference to a player.
const budgets = ["cpuMsPerSecond", "tickLateMs", "incomingBytesPerSecond", "outgoingBytesPerSecond",
  "pendingPoses", "snapshotAgeMs"];
export function islandPressure(env, name, from) {
  if (!multiplayerRuntime(env) || env.MOVEMENT_HOST !== "partitioned"
      || !/^island:([1-9]|[12]\d|3[0-2])$/.test(name) || typeof env.ISLAND_PRESSURE_LIMITS !== "string"
      || env.ISLAND_PRESSURE_LIMITS.length > 1024) return null;
  let limits;
  try { limits = JSON.parse(env.ISLAND_PRESSURE_LIMITS); } catch { return null; }
  if (!budgets.every(k => Number.isFinite(limits?.[k]) && limits[k] > 0)) return null;
  const owner = Number(name.slice(7)), dirty = new WeakMap();
  let incoming = 0, outgoing = 0, tickLate = 0, high = 0, waited = 0, pending = 0, oldest = 0, epoch = 0;
  let latest, cpu, cpuAt = 0;
  function clear() { oldest = pending = 0; epoch++; }
  return {
    incoming(data) { incoming += payloadBytes(data); },
    sent(data) { outgoing += payloadBytes(data); },
    pose(player, at) {
      if (dirty.get(player) === epoch) return;
      dirty.set(player, epoch);
      if (!pending) oldest = at;
      high = Math.max(high, ++pending);
    },
    cancel: clear,
    tick(at, due) {
      tickLate = Math.max(tickLate, at - due);
      if (pending) waited = Math.max(waited, at - oldest);
      clear();
    },
    // Only the private provider adapter can supply CPU. Never substitute the map's estimate.
    ingest(reading, now) {
      if (reading?.owner !== owner || !Number.isSafeInteger(reading.at) || reading.at > now
          || reading.at <= cpuAt || now - reading.at > 5000 || !Number.isFinite(reading.cpuMsPerSecond)
          || reading.cpuMsPerSecond < 0) return false;
      if (reading.startMs !== undefined && (!Number.isSafeInteger(reading.startMs) || reading.startMs < cpuAt ||
          reading.at - reading.startMs < 1000 || reading.at - reading.startMs > 5000)) return false;
      const ratio = reading.cpuMsPerSecond / limits.cpuMsPerSecond;
      if (!Number.isFinite(ratio)) return false;
      cpuAt = reading.at;
      cpu = ratio;
      return true;
    },
    sample(source, now) {
      const elapsed = now - from;
      if (source !== owner || elapsed < 1000) return;
      const partial = !cpuAt || now < cpuAt || now - cpuAt > 5000;
      // A late renewal cannot turn a long idle window into proof of spare capacity.
      latest = elapsed > 5000 ? undefined : {
        at: now, partial, cpu: partial ? null : cpu, tickLate: tickLate / limits.tickLateMs,
        incoming: incoming * 1000 / elapsed / limits.incomingBytesPerSecond,
        outgoing: outgoing * 1000 / elapsed / limits.outgoingBytesPerSecond,
        backlog: high / limits.pendingPoses,
        snapshotAge: Math.max(waited, pending ? now - oldest : 0) / limits.snapshotAgeMs,
      };
      from = now;
      incoming = outgoing = tickLate = waited = 0;
      high = pending;
      return latest;
    },
    read(now) { return latest && now >= latest.at && now - latest.at <= 5000 ? latest : undefined; },
  };
}

// A player's crossing between Rooms, or an upgrade that failed, as one `move` line: from which Room to which, how it
// ended and how long this Room took over it. `open()` is the upgrade itself. A destination tells what opened a socket.
// What never did is told by the numbered home, which every upgrade passes first and which alone hears a destination
// that does not answer. A reconnect that ends where it began has its own `join`, `resume` or `full` line.
export async function crossing(room, request, who, open) {
  // An upgrade held by the lease of a home. Without one, a single Room has nowhere else to come from.
  who.from = who.seat?.source;
  if (!room.inspect.on || !who.from) return open();
  // Where a home sends an upgrade (room.js `joinRoom`); a venue keeps all it is sent.
  const own = room.ctx.id.name, params = new URL(request.url).searchParams;
  const asked = params.get("zone") === "emberden-aquarium" ? "emberden-aquarium" : params.get("room");
  const sent = room.islandName && venueName(asked) ? asked : own;
  const began = Date.now(), here = sent === own;
  const tell = (result, why) => {
    // Read now: an upgrade that waited behind another of its account starts from where that one ended (`joinRoom`).
    // So does one a drain's home sent on to HQ (`who.to`).
    const { from, to = sent } = who;
    if (from === to && (result === "arrived" || result === "full")) return;
    room.inspect.event("move", who, { from, to, home: "island:" + who.seat.home, result, ms: Date.now() - began, ...(why ? { why } : {}) });
  };
  let reply;
  try { reply = await open(); }
  catch (error) {
    if (room.islandName) tell("failed", String(error?.name || "error"));
    throw error;
  }
  if (reply.status !== 101) {
    // One of the Room's own fixed answers.
    if (room.islandName) tell("refused", await reply.clone().text());
  } else if (here) {
    const p = room.players.get(who.id);
    // Nobody here: a drain's home sent a reload on to HQ, which tells its own.
    if (who.refused || p) tell(who.refused || (p.seat === who.seat ? "arrived" : "replaced"));
  }
  return reply;
}

// How many other bodies this Room shows a player in each zone, by the rule its own pages draw by (`together`).
export function othersHere(zones, together) {
  const totals = new Map();
  return (zone, own) => {
    if (!totals.has(zone)) {
      let n = 0;
      for (const [other, bodies] of zones) if (together(zone, other)) n += bodies;
      totals.set(zone, n);
    }
    return totals.get(zone) - (own ? 1 : 0);
  };
}
