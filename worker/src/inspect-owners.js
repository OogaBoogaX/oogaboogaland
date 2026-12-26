// Optional operator reads on staging. The allowlisted Inspector chooses the RPCs and sends only
// counts and balancing decisions over its existing socket. No polling, caller-selected names, user ids or cached player rows.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
export const canInspectOwners = env => multiplayerRuntime(env) &&
  !!(env.SITE_ROSTER_ENABLED === "1" && env.ROSTER || env.MOVEMENT_CONTROL);

const count = n => Number.isSafeInteger(n) && n >= 0;
const unavailable = { status: "unavailable" };
const disabled = { status: "disabled" };
const statuses = ["warming", "updating", "ready", "stale", "degraded", "disabled"];
const decisions = ["unknown", "stay", "prepare", "split", "divert", "merge"];

// Treat the optional pressure samples separately. Bad telemetry must never
// conceal the authoritative seats or reveal an arbitrary field from the peer.
function balancing(data, known) {
  if (!data || data.enabled === false) return disabled;
  const { limit, target = limit, repairs, moves, overflows } = data;
  if (data.enabled !== true || ![limit, target, repairs, moves, overflows].every(count) ||
      limit < known.size || limit > 64 || target < 2 || target > limit ||
      !Array.isArray(data.owners) || data.owners.length > known.size) return unavailable;
  const seen = new Set(), owners = [];
  for (const sample of data.owners) {
    if (!sample) return unavailable;
    const { owner, at, peak, decision } = sample;
    if (!known.has(owner) || seen.has(owner) || !count(at) || at > Date.now() + 5000 ||
        !Number.isFinite(peak) || peak < 0 || !decisions.includes(decision)) return unavailable;
    seen.add(owner);
    owners.push({ owner, at, peak, decision });
  }
  return { status: "ready", limit, target, repairs, moves, overflows, owners };
}

const venues = new Set(["island", "emberden-casino", "emberden-aquarium", "timechain-sphere", "dsb-studio", "arcade", "island-hq"]);
async function roster(env) {
  if (env.SITE_ROSTER_ENABLED !== "1" || !env.ROSTER) return disabled;
  const r = await env.ROSTER.getByName("site").inspectorSummary();
  if (!statuses.includes(r.status)) return unavailable;
  if (!r.owners && r.status !== "ready") return { status: r.status };
  if (!Array.isArray(r.owners) || !r.owners.length || r.owners.length > 32 + venues.size ||
      ![r.revision, r.at, r.accounts, r.chatOnline].every(count)) return unavailable;
  const seen = new Set(), owners = [];
  let total = 0;
  for (const { name, sampled, connected, held, pending } of r.owners) {
    if (typeof name !== "string" || !(venues.has(name) || /^island:([1-9]|[12]\d|3[0-2])$/.test(name)) || seen.has(name) ||
        ![sampled, connected, held, pending].every(count)) return unavailable;
    seen.add(name);
    total += connected + held + pending;
    owners.push({ name, sampled, connected, held, pending });
  }
  if (total !== r.accounts) return { status: "inconsistent" };
  return { status: r.status, at: r.at, revision: r.revision, accounts: total, chatOnline: r.chatOnline, owners };
}

// The socket stays at its physical home through a logical movement transfer.
// Read the central seat book once, without waking 32 Rooms to enumerate sockets.
async function sockets(env) {
  if (!env.MOVEMENT_CONTROL || !["partitioned", "drain"].includes(env.MOVEMENT_HOST)) return disabled;
  const result = await env.MOVEMENT_CONTROL.command({ op: "socketCounts" });
  if (result?.ok !== true || !count(result.total) || result.total > 1000 ||
      !Array.isArray(result.homes) || result.homes.length !== 32) return unavailable;
  const homes = [];
  let total = 0;
  for (const { home, seats } of result.homes) {
    if (home !== homes.length + 1 || !count(seats) || seats > 32) return unavailable;
    total += seats;
    homes.push({ home, seats });
  }
  if (total !== result.total) return { status: "inconsistent" };
  return { status: "ready", total, homes, draining: env.MOVEMENT_HOST === "drain" };
}

async function movement(env) {
  if (!env.MOVEMENT_CONTROL) return disabled;
  const result = await env.MOVEMENT_CONTROL.command({ op: "counts" });
  if (result.ok !== true) return result.code === "disabled" ? disabled : unavailable;
  if (!Array.isArray(result.owners) || !result.owners.length || result.owners.length > 64) return unavailable;
  const seen = new Set(), owners = [];
  for (const { owner, active, held, returning, pending, seats } of result.owners) {
    if (![owner, active, held, returning, pending, seats].every(count) || !owner || owner > 64 || seats > 32 || seen.has(owner)) return unavailable;
    if (active + held + returning + pending !== seats) return { status: "inconsistent" };
    seen.add(owner);
    owners.push({ owner, active, held, returning, pending, seats });
  }
  return { status: "ready", owners, balancing: balancing(result.balancing, seen) };
}

// Neither a stalled directory nor an owner restart can lock the shared read
// indefinitely. A late reply has no write path into the Inspector's cache.
async function read(call, timeout) {
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => resolve({ status: "timed out" }), timeout);
  });
  try { return await Promise.race([call, deadline]); }
  catch { return unavailable; }
  finally { clearTimeout(timer); }
}


// Private provider adapter. Only complete, disjoint, recent per-object windows
// can establish CPU pressure. Never convert elapsed wall time into CPU time.
export async function deliverUsage(env, window) {
  if (!multiplayerRuntime(env) || env.MOVEMENT_HOST !== "partitioned" ||
      !env.ISLAND_PRESSURE_LIMITS || !env.ROOM) return disabled;
  const { startMs, endMs, owners } = window ?? {}, now = Date.now();
  if (!count(startMs) || !count(endMs) || endMs > now || now - endMs >= 5000 ||
      endMs - startMs < 1000 || endMs - startMs > 5000 ||
      !Array.isArray(owners) || !owners.length || owners.length > 32) return unavailable;
  const samples = [], seen = new Set();
  for (const row of owners) {
    if (!row) return unavailable;
    const { owner, cpuMs, wallMs, requests, errors, rowsRead, rowsWritten, durationGBs } = row;
    if (![owner, requests, errors, rowsRead, rowsWritten].every(count) ||
        ![cpuMs, wallMs, durationGBs].every(n => Number.isFinite(n) && n >= 0) ||
        !owner || owner > 32 || seen.has(owner) || !requests || errors > requests || cpuMs > wallMs)
      return unavailable;
    seen.add(owner);
    samples.push({ owner, at: endMs, cpuMsPerSecond: cpuMs * 1000 / (endMs - startMs),
      startMs, cpuMs, wallMs, requests, errors, rowsRead, rowsWritten, durationGBs });
  }
  let index = 0, accepted = 0;
  async function lane() {
    while (index < samples.length && Date.now() - now < 3000) {
      const sample = samples[index++];
      const left = 3000 - (Date.now() - now);
      const call = async () => env.ROOM.getByName("island:" + sample.owner).reportIslandCpu(sample);
      if (await read(call(), left) === true) accepted++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, samples.length) }, lane));
  return { status: accepted === samples.length ? "ready" : "partial", accepted, expected: samples.length };
}

export async function inspectOwners(env, timeout = 3000) {
  if (!canInspectOwners(env)) return { roster: disabled, movement: disabled };
  const at = Date.now();
  const [directory, pool, homes] = await Promise.all([
    read(roster(env), timeout), read(movement(env), timeout), read(sockets(env), timeout)
  ]);
  return { at, roster: directory, movement: pool, sockets: homes };
}
