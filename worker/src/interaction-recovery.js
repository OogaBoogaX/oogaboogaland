// Staging Room adapter. Send replacement state over the participant's own socket.
// Only a matching browser receipt can acknowledge the server-selected batch.
import { restoreDuel } from "./outside-duels.js";
const same = (a, b) => a && b && a.owner === b.owner && a.generation === b.generation && a.session === b.session;
const assigned = (room, p, entry) => room.players.get(p.id) === p &&
  !p.held && p.ws === entry.ws && same(room.motion?.assignment(p), entry.key);
const current = (room, p, entry) => entry && p.actionRecovery === entry && assigned(room, p, entry);

async function reconcile(room, entries) {
  let timer;
  try {
    const request = { op: "interaction", mode: "resumeBatch", assignments: entries.map(item => item.entry.key) };
    // No live capabilities in the batch. Dispose its RPC wrapper even when
    // the Room times out before the private service completes.
    const read = Promise.resolve(room.env.MOVEMENT_CONTROL.command(request)).then(value => {
      value?.[Symbol.dispose]?.();
      return value;
    });
    const reply = await Promise.race([read,
      new Promise(resolve => { timer = setTimeout(resolve, 2000); })]);
    if (!reply?.ok || reply.states?.length !== entries.length) return;
    for (let i = 0; i < entries.length; i++) {
      const { p, entry } = entries[i], result = reply.states[i];
      if (p.actionPending !== entry || !assigned(room, p, entry)) continue;
      try {
        if (result?.state?.code === "owner") {
          recoverInteractions(room, p, null);
          continue;
        }
        if (!result?.state?.ok || result.id !== p.id) continue;
        const state = result.state;
        if (state.duel) restoreDuel(room, p, state.duel, reply.stage);
        entry.state = state;
        entry.batch = crypto.randomUUID();
        p.actionRecovery = entry;
        const { action, held, encounters, results, practice } = state;
        const duelResults = state.duel?.results.length || 0;
        room.send(p.ws, { t: "action-state", batch: entry.batch, state: { action, held, encounters, results, practice, duelResults } });
      } catch { /* A closing socket cannot strand its neighbours. */ }
    }
  } catch { /* Keep the last confirmed snapshot. The next renewal repairs a lost read. */ }
  finally {
    clearTimeout(timer);
    for (const { p, entry } of entries) if (p.actionPending === entry) p.actionPending = null;
  }
}

// Movement may await several admissions and owner renewals in a single pass.
// Keep only the newest assignment per socket seat until that pass ends.
export function actionBatch(room, open) {
  room.collectActions = open;
  if (!open && room.actionQueue?.size) room.background(flush(room));
}

async function flush(room) {
  const queued = room.actionQueue;
  room.actionQueue = null;
  const entries = [];
  for (const item of queued.values()) {
    const { p, entry } = item;
    if (p.actionPending === entry && assigned(room, p, entry)) entries.push(item);
    else if (p.actionPending === entry) p.actionPending = null;
  }
  if (entries.length) return reconcile(room, entries);
}

export function recoverInteractions(room, p, assignment) {
  const control = room.env.MOVEMENT_CONTROL;
  if (!assignment || !control || p.id !== assignment.id || room.players.get(p.id) !== p || p.held) {
    if ((p.sharedFight || p.watchedDuels?.size) && !p.held && room.players.get(p.id) === p) {
      room.send(p.ws, { t: "duel", op: "lost" });
      p.sharedFight = null;
    }
    p.watchedDuels = null;
    if (p.actionRecovery && !p.held && p.ws && room.players.get(p.id) === p)
      room.send(p.ws, { t: "action-state", state: null });
    p.actionRecovery = null;
    p.actionPending = null;
    if (room.actionQueue?.get(p.id)?.p === p) {
      room.actionQueue.delete(p.id);
      if (!room.actionQueue.size) room.actionQueue = null;
    }
    return;
  }
  const { id, session, generation, owner } = assignment;
  const key = { id, session, generation, owner };
  const old = p.actionRecovery;
  if (same(old?.key, key) && old.ws === p.ws && old.busy && old.started + 5000 > Date.now()) return;
  if (same(p.actionPending?.key, key) && p.actionPending.ws === p.ws) return;
  const first = !room.actionQueue, queued = room.actionQueue ||= new Map();
  if (queued.size >= 32 && !queued.has(id)) return;
  const entry = p.actionPending = { key, ws: p.ws };
  queued.set(id, { p, entry });
  // A practice action or isolated membership notification can arrive outside
  // the movement loop. Coalesce synchronous calls without a persistent timer.
  if (first && !room.collectActions) {
    room.background(Promise.resolve().then(() => {
      if (room.actionQueue === queued && !room.collectActions) return flush(room);
    }));
  }
}

export function interactionMessage(room, p, msg) {
  const e = p.actionRecovery;
  if (!current(room, p, e) || !e.state || msg.batch !== e.batch) return;
  const command = args => room.env.MOVEMENT_CONTROL.command({ op: "interaction", ...e.key, ...args });
  if (msg.op === "ack") {
    const duels = e.state.duel?.results.map(r => r.id);
    if (e.acked || !e.state.results.length && !duels?.length) return;
    e.acked = true;
    room.background((async () => {
      try {
        const result = await command({ mode: "ack", deliveries: e.state.results.map(r => r.delivery), duels });
        if (result?.ok && current(room, p, e)) e.confirmed = true;
      } catch { /* Redelivery follows the next renewal. */ }
    })());
    return;
  }
  const at = Date.now();
  if (e.busy || e.used || p.cabinet || !p.poseSeq || p.zone !== "outside" || at < (p.practiceAfter || 0)) return;
  if (room.authority && (!room.authority.current(p) || p.travel || p.suite || p.ko ||
      !(p.seat?.until > at) || at < p.outsideAnchor.armed)) return;
  e.used = true;
  p.actionPending = null; // A concurrent pre-action read cannot replace the post-action snapshot.
  e.busy = true;
  e.started = at;
  p.practiceAfter = at + 250;
  room.background((async () => {
    try {
      await command({ mode: "practice", intent: msg.op, version: e.state.practice.version,
        at, action: e.state.action + 1, step: p.poseSeq, x: p.x, y: p.y, z: p.z, admitted: !!room.authority });
    } catch { /* The writer may already have committed. Read, never blindly repeat. */ }
    finally {
      e.busy = false;
      if (current(room, p, e)) recoverInteractions(room, p, e.key);
    }
  })());
}
