// Private operator adapter on the staging island side (#1482). Never bind the crowd
// controller to the island. No caller-supplied object names, writes, kicks or automatic retries.
const N = 32;
const roomWork = ["sockets", "connected", "held", "reserved", "pending", "joining",
  "releasing", "upgrading", "cleanup", "busy"];
const ownership = ["active", "held", "returning", "pending", "seats"];
const zero = (row, keys) => keys.every(k => row?.[k] === 0);

const flags = { CASINO: "emberden-casino", SPHERE: "timechain-sphere", STUDIO: "dsb-studio", ARCADE: "arcade", HQ: "island-hq" };
function enabled(env) {
  if (env.DESTINATION_ADMISSION !== "1") return [];
  const venues = ["emberden-aquarium"];
  for (const flag in flags) if (env["DESTINATION_" + flag] === "1") venues.push(flags[flag]);
  return venues;
}

const wireKeys = ["sends", "sentBytes", "failed", "welcome", "welcomeBytes", "legacy", "legacyBytes",
  "roster", "rosterBytes", "site", "siteBytes", "voice", "voiceBytes"];
const deliveryKeys = ["ticks", "receivers", "rows", "deferred", "bytes", "failures"];
const count = n => Number.isSafeInteger(n) && n >= 0;

// Private observation of exactly one approved high-occupancy venue per
// campaign. Read counters only, without starting a watch or retaining rows.
// A wake or a missing measurement prevents joining unrelated counter epochs.
export function venueWindow(env, runId, name) {
  const raw = env?.DESTINATION_CAPACITY;
  if (env?.ENVIRONMENT !== "staging" || env.MOVEMENT_HOST !== "partitioned" ||
      typeof runId !== "string" || !/^[a-f0-9]{32}$/.test(runId) || !enabled(env).includes(name) ||
      name === "emberden-aquarium" && env.DESTINATION_CASINO !== "1" ||
      typeof raw !== "string" || !/^[1-9]\d{1,3}$/.test(raw) || +raw <= 32 || +raw > 1000)
    throw new Error("Enabled high-capacity venue required");
  const capacity = +raw;
  let since, first, prior, busy = false, closed = false;
  const receipt = { runId, name, capacity, startMs: 0, endMs: 0, samples: 0, maxGapMs: 0,
    peakConnected: 0, peakOccupied: 0, peakDoors: 0, peakLocks: 0 };
  return async () => {
    if (closed || busy) throw new Error("Venue observation unavailable");
    busy = true;
    const start = Date.now();
    let timer;
    try {
      const room = await Promise.race([env.ROOM.getByName(name).islandOperations(),
        new Promise(resolve => { timer = setTimeout(resolve, 3000, null); })]);
      if (room?.ok !== true || room.venue !== name || room.home !== 0 || room.capacity !== capacity ||
          room.draining !== false || ![room.at, room.since, room.occupied, room.connected, room.held,
            room.doors, room.locks].every(count) || room.at < start || room.at > Date.now() ||
          room.since > room.at || room.occupied < room.connected + room.held ||
          !deliveryKeys.every(k => count(room.venueMotion?.[k])) || !wireKeys.every(k => count(room.wire?.[k])) ||
          prior && (room.since !== since || room.at <= receipt.endMs || room.at - receipt.endMs >= 15000 ||
            deliveryKeys.some(k => room.venueMotion[k] < prior[k]) || wireKeys.some(k => room.wire[k] < prior.wire[k])))
        throw new Error("Missing or reset venue reading");
      if (!prior) {
        receipt.startMs = room.at;
        since = room.since;
        first = { wire: {} };
        for (const k of wireKeys) first.wire[k] = room.wire[k];
        for (const k of deliveryKeys) first[k] = room.venueMotion[k];
      } else receipt.maxGapMs = Math.max(receipt.maxGapMs, room.at - receipt.endMs);
      receipt.endMs = room.at;
      receipt.samples++;
      receipt.peakConnected = Math.max(receipt.peakConnected, room.connected);
      receipt.peakOccupied = Math.max(receipt.peakOccupied, room.occupied);
      receipt.peakDoors = Math.max(receipt.peakDoors, room.doors);
      receipt.peakLocks = Math.max(receipt.peakLocks, room.locks);
      prior = { wire: {} };
      const wire = {};
      for (const k of wireKeys) {
        prior.wire[k] = room.wire[k];
        wire[k] = prior.wire[k] - first.wire[k];
      }
      for (const k of deliveryKeys) {
        prior[k] = room.venueMotion[k];
        receipt[k] = prior[k] - first[k];
      }
      return { ...receipt, wire };
    } catch (error) { closed = true; throw error; }
    finally { clearTimeout(timer); busy = false; }
  };
}

async function scan(env, venues, whole) {
  const start = Date.now();
  const owners = whole ? Number(env.MOVEMENT_OWNER_LIMIT ?? N) : N;
  let next = whole ? 1 : owners + 1, cancelled = false, timer;
  // At most three Room and three Motion reads in flight. A stuck peer cannot start
  // the second pass or clear a previous failure after the deadline.
  async function lane() {
    while (next <= owners + venues.length && !cancelled) {
      const home = next++;
      if (home > owners) {
        const name = venues[home - owners - 1];
        const room = await env.ROOM.getByName(name).islandOperations();
        if (room?.ok !== true || room.home !== 0 || room.venue !== name || room.draining !== true ||
            !Number.isSafeInteger(room.at) || room.at < start || room.at > Date.now() ||
            !zero(room, roomWork) || !zero(room, ["occupied", "doors", "locks"])) throw new Error();
        continue;
      }
      const [room, node] = await Promise.all([
        // Socket homes stop at 32. Additional owners have motion links only.
        home <= N ? env.ROOM.getByName("island:" + home).islandOperations() : null,
        env.MOTION_CONTROL.drained(home)
      ]);
      if (home <= N && (room?.ok !== true || room.home !== home || room.draining !== true ||
          !Number.isSafeInteger(room.at) || room.at < start || room.at > Date.now() ||
          !zero(room, roomWork)) || node?.ok !== true || node.active !== false ||
          node.incoming !== 0 || node.outgoing !== 0) throw new Error();
    }
  }
  async function books() {
    // Read both authoritative books before probing even an apparently empty shard.
    const [seats, movement] = await Promise.all(["socketCounts", "counts"].map(op =>
      env.MOVEMENT_CONTROL.command({ op })));
    if (!Number.isInteger(owners) || owners < N || owners > 64 || cancelled || seats?.ok !== true || seats.total !== 0 || movement?.ok !== true ||
        movement.balancing?.enabled !== true || movement.balancing.repairs !== 0 ||
        !Array.isArray(seats.homes) || seats.homes.length !== N ||
        !Array.isArray(movement.owners) || movement.owners.length !== owners) return false;
    for (let i = 0; i < N; i++) {
      if (seats.homes[i]?.home !== i + 1 || seats.homes[i].seats !== 0) return false;
    }
    for (let i = 0; i < owners; i++) {
      if (movement.owners[i]?.owner !== i + 1 || !zero(movement.owners[i], ownership)) return false;
    }
    return true;
  }
  async function check() {
    if (whole && !await books()) return false;
    await Promise.all([lane(), lane(), lane()]);
    return !cancelled;
  }
  try {
    return await Promise.race([check(), new Promise(resolve => { timer = setTimeout(resolve, 4000, false); })]);
  } catch { return false; }
  finally { cancelled = true; clearTimeout(timer); }
}

// Run only after admissions have been fenced and generators stopped. Two independent
// empty scans separated by a pause, never a claim that a future admission is impossible.
export const islandDrain = (env, runId) => confirm(env, runId, true);
export const venueDrain = (env, runId) => confirm(env, runId, false);

async function confirm(env, runId, whole) {
  if (env?.ENVIRONMENT !== "staging" || env.MOVEMENT_HOST !== (whole ? "drain" : "partitioned") ||
      typeof runId !== "string" || !/^[a-f0-9]{32}$/.test(runId)) return null;
  const names = enabled(env);
  let venues = names;
  if (!whole) {
    if (typeof env.DESTINATION_DRAIN !== "string" || env.DESTINATION_DRAIN.length > 160) return null;
    venues = env.DESTINATION_DRAIN.split(",").map(name => name.trim());
    if (venues.some(name => !names.includes(name)) || new Set(venues).size !== venues.length) return null;
  }
  const firstMs = Date.now();
  if (!await scan(env, venues, whole)) return null;
  // A timer may return before the wall clock has advanced a full second.
  // Recheck once before beginning the independent second scan.
  const due = Date.now() + 1000;
  await new Promise(resolve => setTimeout(resolve, 1000));
  const left = due - Date.now();
  if (left > 1000) return null;
  if (left > 0) await new Promise(resolve => setTimeout(resolve, left + 1));
  if (Date.now() < due) return null;
  if (!await scan(env, venues, whole)) return null;
  const confirmedMs = Date.now();
  if (confirmedMs - firstMs < 1000 || confirmedMs - firstMs > 10000) return null;
  return { runId, firstMs, confirmedMs, homes: whole ? N : 0, venues, passes: 2 };
}
