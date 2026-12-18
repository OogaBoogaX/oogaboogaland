// Staging Room adapter. Send replacement state over the participant's own socket.
// Only a matching browser receipt can acknowledge the server-selected batch.
import { restoreDuel } from "./outside-duels.js";
const same = (a, b) => a && b && a.owner === b.owner && a.generation === b.generation && a.session === b.session;
const current = (room, p, entry) => entry && p.actionRecovery === entry && room.players.get(p.id) === p &&
  !p.held && p.ws === entry.ws && same(room.motion?.assignment(p), entry.key);

export function recoverInteractions(room, p, assignment) {
  const control = room.env.MOVEMENT_CONTROL;
  if (!assignment || !control || p.id !== assignment.id || room.players.get(p.id) !== p || p.held) {
    if (p.sharedFight && !p.held && room.players.get(p.id) === p) {
      room.send(p.ws, { t: "duel", op: "lost" });
      p.sharedFight = null;
    }
    if (p.actionRecovery && !p.held && p.ws && room.players.get(p.id) === p)
      room.send(p.ws, { t: "action-state", state: null });
    p.actionRecovery = null;
    return;
  }
  const { id, session, generation, owner } = assignment;
  const key = { id, session, generation, owner, op: "interaction" };
  const old = p.actionRecovery;
  if (same(old?.key, key) && old.ws === p.ws && old.busy && old.started + 5000 > Date.now()) return;
  const entry = p.actionRecovery = { key, ws: p.ws, busy: true, started: Date.now(), state: null };
  async function reconcile() {
    try {
      const state = await control.command({ ...key, mode: "resume" });
      if (!state?.ok || !current(room, p, entry)) return;
      entry.state = state;
      if (state.duel) restoreDuel(room, p, state.duel);
      entry.batch = crypto.randomUUID();
      const { action, held, encounters, results, practice } = state;
      room.send(p.ws, { t: "action-state", batch: entry.batch, state: { action, held, encounters, results, practice } });
    } catch { /* A renewal or reassignment fetches a complete replacement, even after a lost ack. */ }
    finally { entry.busy = false; }
  }
  room.background(reconcile());
}

export function interactionMessage(room, p, msg) {
  const e = p.actionRecovery;
  if (!current(room, p, e) || !e.state || msg.batch !== e.batch) return;
  const command = args => room.env.MOVEMENT_CONTROL.command({ ...e.key, ...args });
  if (msg.op === "ack") {
    if (e.acked || !e.state.results.length) return;
    e.acked = true;
    room.background((async () => {
      try {
        const result = await command({ mode: "ack", deliveries: e.state.results.map(r => r.delivery) });
        if (result?.ok && current(room, p, e)) e.confirmed = true;
      } catch { /* Redelivery follows the next renewal. */ }
    })());
    return;
  }
  const at = Date.now();
  if (e.busy || e.used || p.cabinet || !p.poseSeq || p.zone !== "outside" || at < (p.practiceAfter || 0)) return;
  e.used = true;
  e.busy = true;
  e.started = at;
  p.practiceAfter = at + 250;
  room.background((async () => {
    try {
      await command({ mode: "practice", intent: msg.op, version: e.state.practice.version,
        at, action: e.state.action + 1, step: p.poseSeq, x: p.x, y: p.y, z: p.z });
    } catch { /* The writer may already have committed. Read, never blindly repeat. */ }
    finally {
      e.busy = false;
      if (current(room, p, e)) recoverInteractions(room, p, e.key);
    }
  })());
}
