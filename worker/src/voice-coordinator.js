// Internal cross-Room voice authority (#1484). No route, binding or automatic publication. The host supplies
// authenticated movement assignments, explicit access policy, confirmed SFU sessions and the island's consent
// store. Never accept these inputs from a page. Pages can ask for another account by id alone.
import { VOICE_TRACK, voicePeers } from "./protocol.js";
import { STUDIO_ZONE, studioCanSpeak } from "./studio-policy.js";
import { voiceConsent } from "./voice-consent.js";
import { validSdp } from "./voice-media.js";
import { cleanupPass } from "./sfu.js";

const MAX_SESSIONS = 2048, MAX_TRACKS = 64;
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const token = (s) => typeof s === "string" && s.length > 0 && s.length <= 256;
const matches = (key, p) => !!p && key.id === p.id && key.session === p.session && key.generation === p.generation
  && key.owner === p.owner && key.zone === p.zone;

// committed(id) is a local read of leased, committed membership. A pending move never replaces it. The
// caller must notify changed(id) on commit or revocation and run sweep() at lease deadlines and on retries.
// media.pull(receiver, {session, track}) returns a confirmed mid or {mid, sdp} for renegotiation. close and retire must be idempotent,
// throwing on failure. retire must reclaim unknown allocations after a lost provider response too.
export async function createVoiceCoordinator({ storage, committed, canLink, canHear, studio, media, now = Date.now }) {
  const sessions = new Map(), resources = new Set();
  // The optional dedicated SQLite store contains only opaque provider references. A cold owner cannot
  // reconstruct authenticated voice grants from them. Drain orphan sessions before any fresh binding.
  const sql = storage.sql;
  const orphans = [];
  let draining = false;
  if (sql) {
    sql.exec("create table if not exists voice_cleanup (receiver text primary key, publication text)");
    const inspectUntil = now() + (media.inspectMs || 0);
    for (const row of sql.exec("select receiver,publication from voice_cleanup"))
      orphans.push({ receiver: row.receiver, publication: row.publication, inspectUntil });
  }

  async function recover() {
    if (draining) return;
    draining = true;
    try {
      await cleanupPass(orphans, async job => {
        try {
          await media.retire(job.receiver, job.publication);
          if (now() < job.inspectUntil) return;
          sql.exec("delete from voice_cleanup where receiver=?", job.receiver);
          orphans.splice(orphans.indexOf(job), 1);
        } catch { /* Never release a resource on an uncertain retirement. */ }
      }, now);
    } finally { draining = false; }
  }

  function current(id) {
    if (!positive(id)) return null;
    let p;
    try { p = committed(id); } catch { return null; }
    return p && p.id === id && token(p.session) && positive(p.generation) && positive(p.owner) && token(p.zone)
      && Number.isSafeInteger(p.expiresAt) && p.expiresAt > now() && p.eligible === true && !p.held && !p.stage
      && (p.state === undefined || p.state === "active") ? p : null;
  }
  const mayLink = (a, b) => canLink(a, b) === true;
  const consent = await voiceConsent(storage, current, mayLink, now);
  function speaker(p) {
    if (p.canPublish !== true) return false;
    if (p.zone !== STUDIO_ZONE) return true;
    try { return studioCanSpeak(studio(), p); } catch { return false; }
  }

  // The voice session follows the same authenticated session through owner and generation changes.
  // A second device must retire the first before binding, even if cleanup needs another attempt.
  function bind(key, { receiver, publication = null, version = 0, passive = false }) {
    if (orphans.length || draining) return false;
    const p = current(key.id);
    if (!matches(key, p) || !token(receiver) || resources.has(receiver) || sessions.has(p.id) || sessions.size >= MAX_SESSIONS) return false;
    if (publication !== null && (!speaker(p) || !token(publication) || publication === receiver || resources.has(publication)
      || !positive(version) || passive)) return false;
    const entry = { id: p.id, session: p.session, receiver, publication, version, passive,
      tracks: new Map(), listeners: new Set(), busy: false, recheck: false, retiring: false, revision: 0,
      pending: null, inspectUntil: 0 };
    sql?.exec("insert into voice_cleanup values (?,?)", receiver, publication);
    sessions.set(p.id, entry);
    resources.add(receiver);
    if (publication) resources.add(publication);
    return true;
  }

  function member(entry) {
    if (!entry || entry.retiring || sessions.get(entry.id) !== entry) return null;
    const p = current(entry.id);
    return p && p.session === entry.session && (!entry.publication || speaker(p)) ? p : null;
  }

  function allowed(listener, source) {
    if (listener === source || !source?.publication) return false;
    const a = member(listener), b = member(source);
    if (!a || !b) return false;
    let policy;
    try {
      if (consent.linked(a.id, b.id) && mayLink(a, b)) return true;
      if (canHear(a, b) !== true) return false;
      policy = studio();
    } catch { return false; }
    // Reuse the island's actual asymmetric crossing, rail, table, suite and Studio policy for this pair.
    // The host additionally enforces venue admission, hearing settings and other private thresholds.
    const p = { ...a, voice: { sub: true, passive: listener.passive, pub: listener.publication, track: listener.publication } };
    const q = { ...b, voice: { track: VOICE_TRACK } };
    return voicePeers([p, q], policy).get(a.id).includes(b.id);
  }

  // Invalidate first. No further pulls can use a retiring publication or a slot awaiting cleanup.
  function retire(entry) {
    entry.retiring = true;
    entry.pending = null;
    for (const listener of entry.listeners) listener.tracks.get(entry.id).closing = true;
  }

  // Only the receiver owns its mutations. A failure leaves the exact work in place for the next sweep.
  async function clean(entry) {
    if (sessions.get(entry.id) !== entry) return;
    if (entry.busy) { entry.recheck = true; return; }
    entry.busy = true;
    entry.recheck = false;
    try {
      // Never continue signalling on a receiver whose outstanding offer is no longer authorized.
      const pending = entry.pending;
      if (pending && (pending.deadline <= now() || pending.slot.closing || !allowed(entry, pending.slot.source))) retire(entry);
      for (const [id, slot] of entry.tracks) {
        if (!slot.closing && allowed(entry, slot.source)) continue;
        slot.closing = true;
        if (!entry.retiring) {
          try { await media.close(entry.receiver, slot.mid); }
          catch { continue; } // Keep this slot for retry without blocking another revoked track.
        }
        slot.source.listeners.delete(entry);
        entry.tracks.delete(id);
      }
      if (entry.retiring) {
        await media.retire(entry.receiver, entry.publication);
        if (now() < entry.inspectUntil) return;
        sql?.exec("delete from voice_cleanup where receiver=?", entry.receiver);
        sessions.delete(entry.id);
        resources.delete(entry.receiver);
        if (entry.publication) resources.delete(entry.publication);
      }
    } catch { /* A failed retirement still owns the account. */ }
    finally { entry.busy = false; }
    // A policy change during close may affect an earlier slot. Coalesce such changes into one more pass.
    if (entry.recheck) await clean(entry);
  }

  async function changed(id) {
    const entry = sessions.get(id);
    if (!entry) return;
    entry.revision++;
    if (!member(entry)) retire(entry);
    const work = [clean(entry)];
    for (const listener of entry.listeners) work.push(clean(listener));
    await Promise.all(work);
  }

  async function pull(key, id, version) {
    const listener = sessions.get(key.id), source = sessions.get(id);
    if (!matches(key, member(listener)) || !allowed(listener, source)) return null;
    if (version !== undefined && version !== source.version) return null;
    if (listener.busy || listener.pending || listener.tracks.has(id) || listener.tracks.size >= MAX_TRACKS) return null;
    const before = member(source), revision = listener.revision, pubRevision = source.revision;
    if (!before) return null;
    const sourceKey = { id, session: source.session, owner: before.owner, generation: before.generation, zone: before.zone };
    listener.busy = true;
    let slot, offer;
    try {
      const answer = await media.pull(listener.receiver, { session: source.publication, track: VOICE_TRACK });
      const mid = typeof answer === "string" ? answer : answer.mid;
      if (!token(mid)) throw new Error("unconfirmed subscription");
      for (const other of listener.tracks.values()) if (other.mid === mid) throw new Error("duplicate receiver mid");
      if (typeof answer !== "string") {
        if (!validSdp(answer.sdp)) throw new Error("invalid offer");
        offer = { ticket: crypto.randomUUID(), sdp: answer.sdp };
      }
      slot = { mid, source, closing: false };
      listener.tracks.set(id, slot);
      source.listeners.add(listener);
      if (offer) listener.pending = { slot, ticket: offer.ticket, deadline: now() + 10000 };
    } catch {
      // An SFU timeout can mean a successful but unacknowledged allocation. Abandon the receiver before retry.
      listener.inspectUntil = now() + (media.inspectMs || 0);
      retire(listener);
    } finally { listener.busy = false; }
    if (!slot) { await changed(listener.id); return null; }
    const valid = () => !slot.closing && revision === listener.revision && pubRevision === source.revision
      && matches(key, member(listener)) && matches(sourceKey, member(source)) && allowed(listener, source);
    if (!valid()) slot.closing = true;
    await clean(listener);
    if (valid()) return { id, mid: slot.mid, version: source.version, ...(offer ? { offer } : {}) };
    if (listener.tracks.get(id) === slot) { slot.closing = true; await clean(listener); }
    return null;
  }

  // The receiver can answer only its latest outstanding offer. Never persist the offer or answer.
  async function answer(key, ticket, sdp) {
    const entry = sessions.get(key.id), pending = entry?.pending;
    if (!pending || entry.busy || ticket !== pending.ticket || !validSdp(sdp) || !matches(key, member(entry))) return false;
    const valid = () => entry.pending === pending && now() < pending.deadline && !pending.slot.closing &&
      allowed(entry, pending.slot.source);
    if (!valid()) { await changed(entry.id); return false; }
    entry.busy = true;
    try {
      await media.answer(entry.receiver, sdp);
      if (valid()) entry.pending = null;
      else retire(entry);
    } catch { retire(entry); }
    finally { entry.busy = false; }
    if (entry.retiring || !member(entry)) await changed(entry.id);
    else await clean(entry);
    return matches(key, member(entry)) && !pending.slot.closing && allowed(entry, pending.slot.source);
  }

  // Explicit per-receiver snapshot. No provider references or MIDs. Neither eligibility nor the
  // listener's microphone gate depends on packet demand. Never truncate the wanted set to 64 here.
  function delivery(key) {
    const entry = sessions.get(key.id);
    if (!matches(key, member(entry))) return null;
    const eligible = [], subscriptions = [];
    for (const source of sessions.values()) {
      if (allowed(entry, source)) eligible.push({ id: source.id, gen: source.version });
    }
    let closing = false;
    for (const [id, slot] of entry.tracks) {
      if (slot.closing) closing = true;
      else subscriptions.push({ id, gen: slot.source.version });
    }
    return { eligible, subscriptions, pending: !!entry.pending || entry.busy, closing };
  }

  async function drop(key, id, version) {
    const entry = sessions.get(key.id), slot = entry?.tracks.get(id);
    if (!slot || !matches(key, member(entry)) || slot.source.version !== version || entry.busy || entry.pending) return false;
    slot.closing = true;
    await clean(entry);
    return matches(key, member(entry)) && !entry.tracks.has(id);
  }

  async function link(key, msg) {
    const p = current(key.id);
    if (!matches(key, p)) return { refused: "unavailable" };
    let cutoff;
    try {
      const reply = await consent.change(p, msg, () => { cutoff = changed(p.id); });
      await cutoff;
      return matches(key, current(key.id)) ? reply : { refused: "unavailable" };
    } catch (error) {
      // Consent becomes unavailable for every account after an ambiguous storage error.
      await sweep();
      throw error;
    }
  }

  async function revoke(id) {
    const entry = sessions.get(id);
    if (entry) retire(entry);
    await changed(id);
  }

  let resumeAt;
  async function sweep() {
    if (orphans.length) return recover();
    // Expired sessions all lose authority before the first network await. Bound slow provider
    // work just like Room cleanup and rotate so failures cannot starve late receivers.
    const queue = [...sessions.values()];
    for (const entry of queue) if (!member(entry)) retire(entry);
    const start = queue.findIndex(entry => entry.id === resumeAt);
    if (start > 0) queue.push(...queue.splice(0, start));
    const attempted = await cleanupPass(queue, clean, now);
    resumeAt = attempted < queue.length ? queue.find(entry => sessions.has(entry.id))?.id : undefined;
  }

  // The host can arm its alarm for the first deadline even when every client has disconnected.
  function nextSweep(id) {
    if (orphans.length) return now() + 1000;
    let at = Infinity;
    if (id !== undefined && !sessions.has(id)) return null;
    for (const entry of id === undefined ? sessions.values() : [sessions.get(id)]) {
      const p = member(entry);
      if (!p || entry.retiring) at = Math.min(at, now() + 1000);
      else at = Math.min(at, p.expiresAt);
      if (entry.pending) at = Math.min(at, entry.pending.deadline);
      for (const slot of entry.tracks.values()) if (slot.closing) at = Math.min(at, now() + 1000);
    }
    return Number.isFinite(at) ? at : null;
  }

  return { bind, pull, answer, drop, delivery, link, changed, revoke, sweep, nextSweep,
    owns(key, resource) {
      const entry = sessions.get(key.id);
      return matches(key, member(entry)) && (entry.receiver === resource || entry.publication === resource);
    },
    view: (key) => matches(key, current(key.id)) ? consent.view(key.id) : null,
    async forget(id) { await revoke(id); await consent.forget(id); },
  };
}
