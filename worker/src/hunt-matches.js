// Opt-in staging Ghost Hunt pilot. Only the Arcade Room can allocate seats.
// A privileged fixture may reserve a complete, consenting party before it
// enters. Browsers supply neither a group, a match, a role nor a ticket.
import { GHOST_WATCH_ZONES } from "./protocol.js";

const GAME = "ghost-hunt:arena:v1", SEATS = 16, TICKET_MS = 5000;
export const enabled = env => env.ENVIRONMENT === "staging" && env.HUNT_MATCHES === "1" &&
  env.DESTINATION_ADMISSION === "1" && env.DESTINATION_ARCADE === "1" &&
  (env.MOVEMENT_HOST === "partitioned" || env.MOVEMENT_HOST === "drain");
const active = (room, p) => room.venue === "arcade" && enabled(room.env) && p?.body &&
  !p.held && !p.departure && !room.arrivals.has(p.id);
const watching = p => GHOST_WATCH_ZONES.includes(p.zone);
const instance = () => GAME + ":" + crypto.randomUUID();

function seat(room, p, match, role, party) {
  p.huntSeat = { match, role, party, key: crypto.randomUUID() };
  p.ws.serializeAttachment(room.attachment(p));
}

export function reserve(room, hunters, watchers) {
  if (!Array.isArray(hunters) || !hunters.length || hunters.length > SEATS ||
      !Array.isArray(watchers) || watchers.length > SEATS) return null;
  const ids = hunters.concat(watchers);
  if (new Set(ids).size !== ids.length) return null;
  const members = ids.map(id => room.players.get(id));
  if (members.some(p => !active(room, p))) return null;
  const prior = members[0].huntSeat;
  const role = i => i < hunters.length ? "play" : "watch";
  if (members.some(p => p.huntSeat)) {
    if (!prior?.party || !members.every((p, i) => p.huntSeat?.match === prior.match &&
        p.huntSeat.role === role(i))) return null;
    let size = 0;
    for (const p of room.players.values()) if (p.huntSeat?.match === prior.match) size++;
    return size === ids.length ? prior.match : null;
  }
  if (room.env.MOVEMENT_HOST === "drain") return null;
  const match = instance();
  for (let i = 0; i < members.length; i++) seat(room, members[i], match, role(i), true);
  return match;
}

// Public groups fill in order. The index is rebuilt once after a Room wake.
// An empty group retires its name so a later hunt cannot inherit a saved round.
function groups(room) {
  if (!room.huntGroups) {
    const index = room.huntGroups = new Map();
    for (const { huntSeat: s } of room.players.values()) {
      if (s && !s.party) index.set(s.match, (index.get(s.match) || 0) + 1);
    }
  }
  return room.huntGroups;
}

export function offer(room, id, game) {
  const p = room.players.get(id);
  if (game !== GAME || !active(room, p) || !watching(p)) return null;
  if (!p.huntSeat) {
    if (room.env.MOVEMENT_HOST === "drain") return null;
    const index = groups(room);
    let match;
    for (const [name, count] of index) if (count < SEATS) { match = name; break; }
    if (!match) match = instance();
    seat(room, p, match, "play", false);
    index.set(match, (index.get(match) || 0) + 1);
  }
  const s = p.huntSeat;
  const ticket = p.huntOffer = { token: crypto.randomUUID(), connection: p.connectionToken, until: Date.now() + TICKET_MS };
  return { match: s.match, token: ticket.token };
}

export function consume(room, id, game, match, token) {
  const p = room.players.get(id);
  if (game !== GAME || !active(room, p) || !watching(p) || !p.huntSeat || p.huntSeat.match !== match) return null;
  const t = p.huntOffer;
  if (!t || t.connection !== p.connectionToken || t.token !== token || t.until <= Date.now()) return null;
  p.huntOffer = null;
  return { key: p.huntSeat.key, role: p.huntSeat.role };
}

export function visitors(room, match, seats) {
  return seats.filter(([id, key]) => {
    const p = room.players.get(id);
    return p?.huntSeat?.match === match && p.huntSeat.key === key && watching(p) &&
      (p.held || active(room, p));
  }).map(([id]) => id);
}

export function leave(room, p, dropped) {
  if (!dropped && watching(p)) return;
  const s = p.huntSeat;
  p.huntSeat = p.huntOffer = null;
  if (!s.party && room.huntGroups) {
    const n = room.huntGroups.get(s.match);
    if (n > 1) room.huntGroups.set(s.match, n - 1);
    else room.huntGroups.delete(s.match);
  }
  const games = room.env.GAMES;
  room.background(games.get(games.idFromName(s.match)).endHuntVisit(p.id, s.key));
}
