// Optional staging receiver. WebSocket attachment space is independent of audience size.
// One checkpoint per receiving session. Never serialize provider answers, preferences or audio.
const PREFIX = "wideReceiver:";
const checkpoints = new WeakMap();

// One busy Room can retire 32 receivers at once. Keep the manifest and each job within
// a single value's storage budget. Replacing the manifest and all its slots is atomic.
const slot = index => "voiceCleanup:" + index;
export async function saveVoiceJobs(room) {
  const jobs = room.cleanupJobs, old = room.voiceSlots || 0, fields = {};
  const slots = jobs.reduce((n, job) => n + job.mids.length, 0) > 2048 ? jobs.length : 0;
  fields.voiceCleanup = slots ? { slots } : jobs;
  for (let i = 0; i < slots; i++) fields[slot(i)] = jobs[i];
  for (let i = slots; i < old; i++) fields[slot(i)] = null;
  room.voiceSlots = slots;
  await room.ctx.storage.put(fields);
}

export async function loadVoiceJobs(room, slots) {
  const keys = Array.from({ length: slots }, (_, i) => slot(i));
  const values = await room.ctx.storage.get(keys);
  room.voiceSlots = slots;
  return keys.map(key => values.get(key));
}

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
