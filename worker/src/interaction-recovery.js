// Staging Room shadow. Install the complete committed state before acknowledging exact
// receipts. Lost replies are safe to repeat. No health, wallet or player-visible mutations.
const same = (a, b) => a && b && a.owner === b.owner && a.generation === b.generation && a.session === b.session;

export function recoverInteractions(room, p, assignment) {
  const control = room.env.MOVEMENT_CONTROL;
  if (!assignment || !control || p.id !== assignment.id || room.players.get(p.id) !== p) {
    p.actionRecovery = null;
    return;
  }
  const { id, session, generation, owner } = assignment;
  const key = { id, session, generation, owner, op: "interaction" };
  const old = p.actionRecovery;
  if (same(old?.key, key) && old.busy && old.started + 5000 > Date.now()) return;
  const entry = p.actionRecovery = { key, busy: true, started: Date.now(), state: null };
  const current = () => p.actionRecovery === entry && room.players.get(p.id) === p &&
    same(room.motion?.assignment(p), key);
  async function reconcile() {
    try {
      const state = await control.command({ ...key, mode: "resume" });
      if (!state?.ok || !current()) return;
      entry.state = state;
      if (!state.results.length) return;
      const deliveries = state.results.map(r => r.delivery);
      const result = await control.command({ ...key, mode: "ack", deliveries });
      if (result?.ok && current()) entry.confirmed = true;
    } catch { /* A renewal or reassignment fetches a complete replacement, even after a lost ack. */ }
    finally { entry.busy = false; }
  }
  room.background(reconcile());
}
