// Rank every authorized source together. A recipient has one budget across owners. The timebase
// is 30 ticks/second so 15, 10, 5, 2 and 1 Hz are exact; no timer or simulation clock is installed.
import { poseTier, POSE_HELD, POSE_REDUCED } from "./protocol.js";
import { receiver } from "./motion-batches.js";

const interval = rank => rank < 12 ? 2 : rank < 32 ? 3 : rank < 72 ? 6 : rank < 132 ? 15 : 30;
const compare = (a, b) => b.important - a.important || a.distance - b.distance || a.p.id - b.p.id;

export const motionView = (subscription, shared = null) => {
  const listener = { ...subscription.listener };
  const sources = new Map(), slots = [], ranked = [], selected = [];
  for (const owner of subscription.owners.keys()) {
    const source = shared ? shared.get(owner) : receiver(subscription, owner);
    if (!shared) sources.set(owner, source);
    for (const p of source.rows) {
      // The socket Room already supplies these bodies, even after a move
      // to another motion owner. Only the directory can assert this fact.
      if (p.id === listener.id || listener.home && listener.home === subscription.members?.get(p.id)?.home) continue;
      slots.push({ p, sent: -1, tick: -Infinity, every: 30 });
    }
  }
  let due = Infinity, cursor = 0, lastRevision, lastTarget;
  return {
    get cursor() { return cursor; },
    receive(owner, bytes) { return sources.get(owner)?.receive(bytes) ?? null; },
    // On interest, authority, session or seat change retire the old view before making a new epoch.
    close() {
      for (const source of sources.values()) source.close();
      sources.clear();
      slots.length = ranked.length = selected.length = 0;
      due = Infinity;
    },
    get due() { return due; },
    // A borrowed list for immediate serialization. Call on new data, a listener change or a pending
    // final step at 'due'. A quiet view has no outstanding tick. Priority is a trusted set of ids.
    pick(tick, position, priority = null, acknowledged = cursor, revision) {
      if (!Number.isSafeInteger(tick) || tick < 0 || !Number.isFinite(position.x)
          || !Number.isFinite(position.y) || !Number.isFinite(position.z)) throw new RangeError("Invalid motion tick");
      // Shared sources advance a local counter only after committing a new
      // pose. An unchanged view still runs when its last tiered step is due.
      selected.length = 0;
      if (revision !== undefined && revision === lastRevision && tick < due && acknowledged === cursor &&
          (priority === null || typeof priority === "number") && priority === lastTarget &&
          listener.x === position.x && listener.y === position.y && listener.z === position.z) return selected;
      lastRevision = revision;
      lastTarget = priority;
      listener.x = position.x; listener.y = position.y; listener.z = position.z;
      // A group RPC may fail after this listener was read. Rebuild from
      // the current authorized poses, never from an old response buffer.
      const replay = acknowledged !== cursor;
      due = Infinity;
      ranked.length = 0;
      for (const slot of slots) {
        const p = slot.p;
        if (p.sequence < 0) continue;
        const tier = poseTier(listener, p);
        if (tier === POSE_HELD) {
          // Another table's chair gets only changes of spot, including its first placement.
          if (replay || slot.x !== p.x || slot.y !== p.y || slot.z !== p.z) {
            slot.x = p.x; slot.y = p.y; slot.z = p.z;
            slot.sent = p.sequence;
            selected.push(p);
          }
          continue;
        }
        const x = p.x - position.x, y = p.y - position.y, z = p.z - position.z;
        // Slightly favour a current higher tier at its edge. A new target wins immediately.
        slot.distance = (x * x + y * y + z * z) * (0.9 + slot.every / 300);
        const target = typeof priority === "number" ? priority === p.id : priority?.has(p.id);
        slot.important = target || p.pokerVoice !== null ? 1 : 0;
        slot.reduced = tier === POSE_REDUCED;
        ranked.push(slot);
      }
      ranked.sort(compare);
      for (let rank = 0; rank < ranked.length; rank++) {
        const slot = ranked[rank], p = slot.p;
        const every = Math.max(interval(rank), slot.reduced && !slot.important ? 6 : 0);
        const promoted = every < slot.every;
        slot.every = every;
        if (!replay && slot.sent === p.sequence) continue;
        if (!replay && !promoted && tick < slot.tick + every) {
          due = Math.min(due, slot.tick + every);
          continue;
        }
        slot.tick = tick;
        slot.sent = p.sequence;
        selected.push(p);
      }
      // After a wake the home can still acknowledge the old view. Never
      // issue that same cursor for a reply the home might lose.
      if (selected.length) {
        cursor++;
        if (cursor === acknowledged) cursor++;
      }
      return selected;
    }
  };
};
