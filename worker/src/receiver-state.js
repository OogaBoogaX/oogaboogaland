// Optional staging receiver. WebSocket attachment space is independent of audience size.
// One checkpoint per receiving session. Never serialize provider answers, preferences or audio.
const PREFIX = "wideReceiver:";
const checkpoints = new WeakMap();

// The original 32-seat Rooms use compact slots. An enlarged venue can retire
// thousands of sessions together, so update just the affected session records.
const slot = index => "voiceCleanup:" + index;
const JOB = "voiceRetire:", PAGE = 32;

async function* records(storage, prefix) {
  let startAfter;
  for (;;) {
    const page = await storage.list({ prefix, limit: PAGE, ...(startAfter ? { startAfter } : {}) });
    for (const [key, value] of page) {
      startAfter = key;
      yield [key, value];
    }
    if (page.size < PAGE) return;
  }
}

const checkpoint = (key, job, order) => ({ key, order, mids: job.mids, revision: job.revision, inspect: job.inspect });
async function saveIndividual(room) {
  const storage = room.ctx.storage, initial = !room.voiceLedger, ledger = room.voiceLedger ||= new Map();
  const kept = new Set(), writes = [], expired = [];
  let fields = {}, count = 0, order = 0;
  for (const job of room.cleanupJobs) {
    const old = ledger.get(job.session);
    kept.add(job.session);
    // cleanupPass moves tried jobs to the tail. Preserve gaps when a
    // session closes so only new or rotated jobs need a new position.
    order = old?.order > order ? old.order : order + 1;
    if (old?.order === order && old.mids === job.mids && old.revision === job.revision && old.inspect === job.inspect) continue;
    const key = old?.key || JOB + crypto.randomUUID();
    fields[key] = { ...job, order };
    ledger.set(job.session, checkpoint(key, job, order));
    if (++count === PAGE) {
      writes.push(storage.put(fields));
      fields = {};
      count = 0;
    }
  }
  for (const [session, old] of ledger) if (!kept.has(session)) {
    expired.push(old.key);
    ledger.delete(session);
  }
  if (initial) {
    for (let i = 0; i < room.voiceSlots; i++) expired.push(slot(i));
    room.voiceSlots = 0;
    fields.voiceCleanup = { individual: true };
  }
  // Issue all mutations before the first await so the storage transaction
  // includes migration, new references and removal of completed jobs.
  if (count || initial) writes.push(storage.put(fields));
  for (let i = 0; i < expired.length; i += PAGE) writes.push(storage.delete(expired.slice(i, i + PAGE)));
  await Promise.all(writes);
}

export async function saveVoiceJobs(room) {
  if (room.voiceLedger || room.capacity > 32) return saveIndividual(room);
  const jobs = room.cleanupJobs, old = room.voiceSlots || 0, fields = {};
  const slots = jobs.reduce((n, job) => n + job.mids.length, 0) > 2048 ? jobs.length : 0;
  fields.voiceCleanup = slots ? { slots } : jobs;
  for (let i = 0; i < slots; i++) fields[slot(i)] = jobs[i];
  for (let i = slots; i < old; i++) fields[slot(i)] = null;
  room.voiceSlots = slots;
  await room.ctx.storage.put(fields);
}

export async function loadVoiceJobs(room, slots) {
  if (slots === "individual") {
    const jobs = [];
    room.voiceLedger = new Map();
    for await (const [key, { order = 0, ...job }] of records(room.ctx.storage, JOB)) {
      room.voiceLedger.set(job.session, checkpoint(key, job, order));
      jobs.push(job);
    }
    // Earlier records have only their creation time. First save assigns
    // their positions without changing the expiry clock.
    return jobs.sort((a, b) => room.voiceLedger.get(a.session).order - room.voiceLedger.get(b.session).order || a.at - b.at);
  }
  const keys = Array.from({ length: slots }, (_, i) => slot(i));
  const values = await room.ctx.storage.get(keys);
  room.voiceSlots = slots;
  return keys.map(key => values.get(key));
}

export function wideAttachment(room, p, fields) {
  fields.sent = null;
  const v = p.voice;
  if (!v.sub) return;
  // A woken socket brings its key without the MIDs. Until `restoreReceivers` has read them, saving
  // that socket must not store its empty map over the checkpoint.
  const prior = checkpoints.get(v), unread = v.wide && room.receiversReady === false;
  if (!v.wide) v.wide = crypto.randomUUID();
  if (!unread && (!prior || prior.serial !== v.wideRevision)) {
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
  const missing = new Map();
  for (const p of room.players.values()) if (p.voice.wide) missing.set(PREFIX + p.voice.wide, p);
  for await (const [key, row] of records(storage, PREFIX)) {
    const p = missing.get(key);
    if (!p || row.session !== p.voice.sub) {
      await room.queueClose(row.session, Object.keys(row.mids), true, true);
      await storage.delete(key);
      continue;
    }
    const v = p.voice;
    v.mids = row.mids;
    v.reopened = row.reopened;
    checkpoints.set(v, { serial: v.wideRevision });
    missing.delete(key);
  }
  for (const p of missing.values()) {
    // A missing checkpoint cannot authorize a partially known receiver.
    const v = p.voice, session = v.sub;
    v.sub = null;
    v.mids = {};
    delete v.reopened;
    v.answerPending = false;
    delete v.wide;
    p.sent = null;
    room.saveAttachment(p);
    if (session) {
      // No page request failed to tell the listener it needs a new receiver.
      room.send(p.ws, { t: "voice", peers: [], resetReceiver: true });
      await room.queueClose(session, [], true, true);
    }
  }
}
