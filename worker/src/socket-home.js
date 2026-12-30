// Private staging socket admission. The edge supplies authenticated account data. Query
// parameters, resume keys, cookies and client headers never select a numbered Room.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { SEATS } from "./partition-policy.js";

export const splitIsland = env => multiplayerRuntime(env) &&
  (env.MOVEMENT_HOST === "partitioned" || env.MOVEMENT_HOST === "drain");
const valid = home => Number.isInteger(home) && home >= 1 && home <= 32;
export const homeName = home => valid(home) ? "island:" + home : null;
// Only these physical destinations share the island admission lease. Never
// treat a query parameter, token prefix or logical zone as an object name.
const venues = [
  ["emberden-casino", "DESTINATION_CASINO", "casino:"],
  ["timechain-sphere", "DESTINATION_SPHERE", "sphere:"],
  ["dsb-studio", "DESTINATION_STUDIO", "studio:"],
  ["arcade", "DESTINATION_ARCADE", "arcade:"],
  ["island-hq", "DESTINATION_HQ", "hq:"]
];
export const venueName = name => name === "emberden-aquarium" || venues.some(v => v[0] === name);
export const openVenues = env => venues.filter(v => multiplayerRuntime(env) && env[v[1]] === "1").map(v => v[0]);
export const voiceVenue = (env, token) => token.startsWith("aquarium:") ? "emberden-aquarium" :
  venues.find(v => token.startsWith(v[2]) && multiplayerRuntime(env) && env[v[1]] === "1")?.[0];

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
      const r = await seatCommand(room.env, { op: "socketVerify", ...seat, connecting: true });
      if (!r.ok) return false;
      who.seat = { ...seat, source: r.source, revision: r.revision, connection: r.connection, until: r.expiresAt };
      // This home may still refuse the socket. The one it has stays the account's latest.
      const p = room.players.get(who.id);
      if (p?.seat) {
        p.seat.connection = r.connection;
        room.saveAttachment(p);
      }
      return true;
    },
    async exitHq(p) {
      const landing = room.constructor.propSurface.arrival("hq-exit", p);
      if (!landing) return false;
      const { x, y, z, yaw } = landing;
      // The pilot keeps flying while the two sockets change over. Use HQ's
      // receipt time for the last pose, before the departure RPCs began.
      return (await seatCommand(room.env, { ...p.seat, op: "socketHqExit", anchor: [x, y, z, yaw], poseAt: p.va || p.seenAt })).ok;
    },
    async move(who, destination) {
      const s = who.seat;
      if (!canEnter(who, destination)) return false;
      const r = await seatCommand(room.env, { ...s, op: "socketMove", destination });
      if (!r.ok) return false;
      who.seat = { ...s, source: destination, revision: r.revision, until: r.expiresAt };
      if (room.authority && r.anchor && destination === room.islandName) {
        const [x, y, z, yaw, fuel = 1, recovering = 0, nextTravel = 0, saved, windowAt] = r.anchor;
        // Retain the landing through a lost welcome. Once home, a later
        // accepted position on the page supersedes that departure.
        if (s.source === destination && who.placeAt > saved) return true;
        const a = room.authority.returned(who, { x, y, z, yaw }, { fuel, recovering: !!recovering, nextTravel });
        if (s.source === "island-hq" && y < -1) a.windowAt = windowAt ?? saved;
        // The first cached pose precedes the zone message. Use the seat's
        // departure time for the same crossing check as an unsplit Sphere.
        if (s.source === "timechain-sphere") { room.authority.ashore(who, "sphere"); a.at = saved; }
      }
      return true;
    },
    deadline() { return busy ? now() + 2500 : next; },
    async tick() {
      if (busy || now() < next) return;
      next = Infinity;
      const due = [], cutoff = now() + 27000;
      for (const p of room.players.values()) {
        if (!p.seat || p.held) continue;
        if (p.seat.until > cutoff) changed(p);
        else due.push({ p, seat: p.seat });
      }
      if (!due.length) return;
      // A venue can contain 32 homes' worth of seats. At most four small
      // renewals in flight, leaving time to retry even a full wave of timeouts.
      let cursor = 0;
      const current = ({ p, seat }) => room.players.get(p.id) === p && !p.held && p.seat === seat;
      async function renew() {
        while (cursor < due.length) {
          const batch = due.slice(cursor, cursor + SEATS).filter(current);
          cursor += SEATS;
          if (!batch.length) continue;
          const r = await seatCommand(room.env, { op: "socketRenew", seats: batch.map(row => row.seat) });
          for (const row of batch) {
            if (!current(row)) continue;
            const { p, seat } = row;
            if (r.ok && r.accepted.includes(p.id)) {
              seat.until = r.expiresAt;
              changed(p);
              room.saveAttachment(p);
            } else if (seat.until <= now() && !r.elsewhere?.includes(p.id)) {
              // The seat lapsed, unanswered or while this home was held up. `stale` lets the page dial
              // again, where the directory decides admission afresh; `replaced` stops it for good.
              room.evict(p, "stale");
            } else if (r.ok) {
              // Answered and not accepted: the account holds another seat, or this one was revoked.
              room.evict(p, "replaced");
            } else next = Math.min(next, now() + 2000, seat.until);
          }
        }
      }
      busy = true;
      try { await Promise.all(Array.from({ length: Math.min(4, Math.ceil(due.length / SEATS)) }, renew)); }
      finally { busy = false; }
    }
  };
}
