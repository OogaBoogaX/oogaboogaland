// World Map aggregation is separate from gameplay. A numbered home and
// the public destinations share one map. Only answerFor applies the viewer tier.
import { homeName, splitIsland, seatCommand, openVenues } from "./socket-home.js";

export function worldNames(env) {
  const names = ["island", "emberden-aquarium"];
  if (splitIsland(env)) {
    names.push(...openVenues(env));
    for (let i = 1; i <= 32; i++) names.push(homeName(i));
  }
  return names;
}

// The first live watch registers every source, including an empty home that
// previously went quiet. Polls and ordinary public notifications need only
// occupied homes. A stale seat can cause an extra read, never disclosure.
export async function occupiedRooms(env) {
  const names = worldNames(env);
  if (!splitIsland(env)) return names;
  const counts = await seatCommand(env, { op: "socketCounts" });
  if (!counts.ok) throw new Error("Room list unavailable");
  const active = new Set(counts.homes.filter(p => p.seats).map(p => homeName(p.home)));
  return names.filter(n => !n.startsWith("island:") || active.has(n));
}

export function worldOf(views) {
  const island = views.get("island"), aquarium = views.get("emberden-aquarium");
  if (views.size === 2 && !island.transfers && !aquarium?.transfers) return { ...island, aquarium };
  // Repeated logins across two asynchronous handoff samples count once.
  // A named floor takes priority over an outdated surface sample.
  const seen = new Set(), zones = {}, rates = {};
  const now = Date.now();
  let transfers;
  let players = 0, seconds = 0;
  for (const value of views.values()) {
    // A release and its arrival reach us in separate Room reports. A
    // current occupant always wins, in either reporting order. For rapid
    // crossings the seat revision orders releases and arrival receipts
    // even if the two reports arrive out of order or their clocks differ.
    if (value.transfers) for (const row of value.transfers) {
      if (row.until <= now) continue;
      transfers ??= new Map();
      const old = transfers.get(row.login);
      if (!old || row.revision > old.revision ||
          row.revision === old.revision && row.until > old.until) transfers.set(row.login, row);
    }
    seconds = Math.max(seconds, value.load?.seconds || 0);
    for (const [zone, r] of Object.entries(value.load?.zones || {})) {
      const sum = rates[zone] ||= { in: 0, out: 0 };
      sum.in += r.in;
      sum.out += r.out;
    }
    for (const [zone, list] of Object.entries(value.zones)) for (const p of list) {
      if (seen.has(p.login)) continue;
      seen.add(p.login);
      (zones[zone] ||= []).push(p);
      players++;
    }
  }
  if (transfers) for (const { login, display, zone } of transfers.values()) {
    if (!zone || seen.has(login)) continue;
    (zones[zone] ||= []).push({ login, display });
    players++;
  }
  const { transfers: _, ...physical } = island;
  return { ...physical, physicalPlayers: island.players, players, zones, load: { seconds, zones: rates } };
}
