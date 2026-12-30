// Ephemeral public actions between numbered island Rooms. The local message handler
// already checked identity, payload, zone and rate. No private chat, table, suite,
// NPC frame, hit, account secret, audience or durable write crosses this path.
import { linkedZone } from "./linked-zones.js";
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { OUTSIDE, seenTogether } from "./protocol.js";
// A home holds up to 64 players (`HOME_SEATS`), and `to` names each by id and generation.
const LIMIT = 64, HOME = 64, LIFETIME = 2000;
const active = room => multiplayerRuntime(room.env) && room.env.INTERACTION_PILOT === "1" &&
  !!room.islandName && !room.copy && !!room.motion;
const eligible = (room, p) => p && p.body && linkedZone(p.zone, room.env) && !p.suite && !p.pokerVoice &&
  !p.held && !p.travel && !p.cabinet && room.motion.assignment(p);
const cue = (id, m) => {
  if (m.t === "react") return { t: "react", id, e: m.e };
  if (m.t === "shot") return { t: "shot", id, a: m.a };
  if (m.t === "swing") return { t: "swing", id };
  if (m.t === "chat") return { t: "chat", id: m.id, at: m.at, login: m.login, name: m.name, text: m.text };
  return null;
};

// Do not attach IDs, recipients or generation metadata to the browser frame.
export function receiveOutside(room, events) {
  if (!active(room) || !Array.isArray(events) || events.length > LIMIT) return 0;
  let sent = 0;
  const now = Date.now();
  for (const event of events) {
    const { actor, generation, to, at, zone = OUTSIDE } = event;
    if (at > now + 1000 || now - at >= LIFETIME || !Array.isArray(to) || to.length > 2 * HOME) continue;
    const message = cue(actor, event.message);
    if (!message) continue;
    const text = JSON.stringify(message);
    for (let i = 0; i < to.length; i += 2) {
      const p = room.players.get(to[i]), lease = eligible(room, p);
      if (!lease || lease.generation !== to[i + 1] || p.pm.blocked.includes(actor) ||
          !seenTogether(p.zone, zone) || !room.motion.sees(p, actor, generation)) continue;
      room.send(p.ws, text);
      sent++;
    }
  }
  return sent;
}

// Use the motion graph already in memory. One short batch to each eligible destination.
// A down peer cannot keep unwritten events in memory or trigger a retry storm.
async function flush(room, state) {
  let deadline;
  try {
    await new Promise(resolve => setTimeout(resolve, 80));
    const now = Date.now(), profiles = room.motion.outsideProfiles();
    const packets = new Map(), batch = state.pending;
    state.pending = [];
    for (const event of batch) {
      const { actor, generation } = event;
      const p = room.players.get(actor), lease = eligible(room, p);
      if (!lease || lease.generation !== generation || now - event.at >= LIFETIME) continue;
      const recipients = new Map();
      for (const other of profiles) {
        if (other.id === actor || !Number.isInteger(other.home) || other.home < 1 || other.home > 32 ||
            "island:" + other.home === room.islandName || p.pm.blocked.includes(other.id)) continue;
        if (!recipients.has(other.home)) recipients.set(other.home, []);
        recipients.get(other.home).push(other.id, other.generation);
      }
      for (const [home, to] of recipients) {
        if (!packets.has(home)) packets.set(home, []);
        packets.get(home).push({ ...event, to });
      }
    }
    if (!packets.size) return;
    // One message on the home's socket to the props room, which passes each home its own (#1485). Shut, call each.
    if (room.islandRelay?.post("events", [...packets])) return;
    const calls = [];
    for (const [home, events] of packets)
      calls.push(room.env.ROOM.getByName("island:" + home).outsideEvents(events));
    await Promise.race([Promise.allSettled(calls), new Promise(resolve => { deadline = setTimeout(resolve, LIFETIME); })]);
  } finally {
    clearTimeout(deadline);
    state.busy = false;
    if (state.pending.length) start(room, state);
  }
}
function start(room, state) {
  state.busy = true;
  room.background(flush(room, state));
}

export function shareOutside(room, p, msg) {
  if (!active(room) || room.players.get(p.id) !== p) return;
  const lease = eligible(room, p);
  if (!lease) return;
  const message = cue(p.id, msg);
  if (!message) return;
  const state = room.publicEvents ||= { pending: [], busy: false };
  // Reserve sixteen slots for public lines even in a burst of cosmetics.
  if (state.pending.length >= (msg.t === "chat" ? LIMIT : LIMIT - 16)) return;
  state.pending.push({ actor: p.id, generation: lease.generation, zone: p.zone, at: Date.now(), message });
  if (!state.busy) start(room, state);
}
