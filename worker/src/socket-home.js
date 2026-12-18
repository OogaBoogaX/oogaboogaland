// Private staging socket admission. The edge supplies authenticated account data. Query
// parameters, resume keys, cookies and client headers never select a numbered Room.
export const splitIsland = env => env?.ENVIRONMENT === "staging" &&
  (env.MOVEMENT_HOST === "partitioned" || env.MOVEMENT_HOST === "drain");
const valid = home => Number.isInteger(home) && home >= 1 && home <= 32;
export const homeName = home => valid(home) ? "island:" + home : null;
// Only these physical destinations share the island admission lease. Never
// treat a query parameter, token prefix or logical zone as an object name.
const venues = [
  ["emberden-casino", "DESTINATION_CASINO", "casino:"],
  ["timechain-sphere", "DESTINATION_SPHERE", "sphere:"],
  ["dsb-studio", "DESTINATION_STUDIO", "studio:"],
  ["arcade", "DESTINATION_ARCADE", "arcade:"]
];
export const venueName = name => name === "emberden-aquarium" || venues.some(v => v[0] === name);
export const openVenues = env => venues.filter(v => env.ENVIRONMENT === "staging" && env[v[1]] === "1").map(v => v[0]);
export const voiceVenue = (env, token) => token.startsWith("aquarium:") ? "emberden-aquarium" :
  venues.find(v => token.startsWith(v[2]) && env.ENVIRONMENT === "staging" && env[v[1]] === "1")?.[0];

// Private record-only calls cannot contain capabilities. Release the RPC
// wrapper even on a response that arrives after the caller timed out.
export async function rpcValue(call) {
  const value = await call;
  value?.[Symbol.dispose]?.();
  return value;
}

// Fail closed during an outage. Falling back to the original Room would allow duplicate drivers.
export async function seatCommand(env, q) {
  let timer;
  try {
    return await Promise.race([rpcValue(env.MOVEMENT_CONTROL.command(q)), new Promise(resolve => {
      timer = setTimeout(() => resolve({ ok: false, code: "timeout" }), 2000);
    })]);
  } catch { return { ok: false, code: "unavailable" }; }
  finally { clearTimeout(timer); }
}

export async function accountRoom(env, id, offline = false, returnHome = false) {
  if (!splitIsland(env)) return "island";
  const route = await seatCommand(env, { op: "socketLookup", id });
  if (offline && route.code === "stale") return "island";
  if (!route.ok) return null;
  return !returnHome && venueName(route.source) ? route.source : homeName(route.home);
}

// Revoke directory visibility first. A disconnected Room cannot renew the old
// lease. A failed directory call still attempts to reach every possible home.
export async function revokeHome(env, id, deleted = false) {
  if (!splitIsland(env)) return;
  const reply = await seatCommand(env, { op: "socketRevoke", id });
  const names = reply.ok ? [homeName(reply.home)] : Array.from({ length: 32 }, (_, i) => homeName(i + 1));
  names.push("emberden-aquarium", ...venues.map(v => v[0]));
  await Promise.allSettled(names.map(async name => {
    const stub = env.ROOM.getByName(name);
    await stub.forgetEquipment(id);
    if (deleted) await stub.forgetVoiceLinks(id);
  }));
}

export async function routeUpgrade(env, player) {
  if (!splitIsland(env)) return { name: "island", headers: {} };
  if (!env.MOTION_CONTROL) return { code: "unavailable" };
  const route = await seatCommand(env, { op: "socketRoute", id: player.id, login: player.login,
    display: player.display || player.login, drain: env.MOVEMENT_HOST === "drain" });
  if (!route.ok || !valid(route.home) || !route.key) return { code: route.code || "unavailable" };
  return { name: homeName(route.home), headers: {
    "x-player-home": String(route.home), "x-player-home-key": route.key
  } };
}

export function socketHome(room) {
  let next = Infinity, busy = false;
  const now = Date.now;
  function canEnter(who, destination) {
    const s = who.seat;
    if (!s || s.id !== who.id || s.until <= now()) return false;
    if (destination === homeName(s.home)) return true;
    if (destination !== "emberden-aquarium" && !openVenues(room.env).includes(destination)) return false;
    if (s.source === destination) return true;
    return room.env.MOVEMENT_HOST !== "drain" &&
      !room.env.DESTINATION_DRAIN?.split(",").some(name => name.trim() === destination);
  }
  function changed(p) {
    if (!p.seat || room.players.get(p.id) !== p) return;
    next = Math.min(next, p.seat.until - 25000);
  }
  return {
    changed,
    canEnter,
    async verify(who, headers) {
      const home = Number(headers.get("x-player-home")), key = headers.get("x-player-home-key");
      if (!valid(home) || !key || room.islandName && room.islandName !== homeName(home)) return false;
      const seat = { id: who.id, home, key };
      const r = await seatCommand(room.env, { op: "socketVerify", ...seat });
      if (!r.ok) return false;
      who.seat = { ...seat, source: r.source, revision: r.revision, until: r.expiresAt };
      return true;
    },
    async move(who, destination) {
      const s = who.seat;
      if (!canEnter(who, destination)) return false;
      const r = await seatCommand(room.env, { ...s, op: "socketMove", destination });
      if (!r.ok) return false;
      who.seat = { ...s, source: destination, revision: r.revision, until: r.expiresAt };
      return true;
    },
    deadline() { return busy ? now() + 2500 : next; },
    async tick() {
      if (busy || now() < next) return;
      const players = [...room.players.values()].filter(p => p.seat && !p.held);
      next = Infinity;
      if (!players.length) return;
      busy = true;
      try {
        const r = await seatCommand(room.env, { op: "socketRenew", seats: players.map(p => p.seat) });
        for (const p of players) {
          if (room.players.get(p.id) !== p || p.held) continue;
          if (r.ok && r.accepted.includes(p.id)) {
            p.seat.until = r.expiresAt;
            changed(p);
            room.saveAttachment(p);
          } else if (r.ok || p.seat.until <= now()) room.evict(p, "replaced");
          else next = Math.min(next, now() + 2000, p.seat.until);
        }
      } finally { busy = false; }
    }
  };
}
