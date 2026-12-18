// Optional staging receiver. WebSocket attachment space is independent of audience size.
// One checkpoint per receiving session. Never serialize provider answers, preferences or audio.
const PREFIX = "wideReceiver:";
const checkpoints = new WeakMap();

export function wideAttachment(room, p, fields) {
  fields.sent = null;
  const v = p.voice;
  if (!v.sub) return;
  const prior = checkpoints.get(v);
  if (!v.wide) v.wide = crypto.randomUUID();
  if (!prior || prior.serial !== v.wideRevision) {
    const state = { session: v.sub, mids: v.mids, reopened: v.reopened || {} };
    room.background(room.ctx.storage.put(PREFIX + v.wide, state));
    checkpoints.set(v, { serial: v.wideRevision });
  }
  fields.voice = { ...v, mids: {}, reopened: {} };
}

export function retireReceiver(room, v) {
  if (!v.wide) return;
  const key = v.wide;
  delete v.wide;
  checkpoints.delete(v);
  room.background(room.ctx.storage.delete(PREFIX + key));
}

export async function restoreReceivers(room) {
  const storage = room.ctx.storage;
  const stored = await storage.list({ prefix: PREFIX });
  for (const p of room.players.values()) {
    const v = p.voice;
    if (!v.wide) continue;
    const row = stored.get(PREFIX + v.wide);
    if (!row || row.session !== v.sub) {
      // A missing checkpoint cannot authorize a pull on a partially known receiver.
      const session = v.sub;
      v.sub = null;
      delete v.wide;
      p.sent = null;
      room.saveAttachment(p);
      await room.queueClose(session, [], true, true);
      continue;
    }
    v.mids = row.mids;
    v.reopened = row.reopened;
    checkpoints.set(v, { serial: v.wideRevision });
    stored.delete(PREFIX + v.wide);
  }
  for (const [key, row] of stored) {
    await room.queueClose(row.session, Object.keys(row.mids), true, true);
    await storage.delete(key);
  }
}
