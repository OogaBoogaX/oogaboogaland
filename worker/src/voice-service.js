// Private outside-only staging service (#1484). MovementControl owns placement. The trusted host
// owns opt-in, confirmed SFU sessions and the privilege to change grants. No HTTP voice surface.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { createVoiceCoordinator } from "./voice-coordinator.js";
import { voiceMedia } from "./voice-media.js";
import { sfuClient } from "./sfu.js";

const NAME = "outside-voice-v1", LEASE_MS = 10000, LIMIT = 2048;
const enabled = env => env.ENVIRONMENT === "staging" && env.VOICE_PILOT === "1";
const positive = n => Number.isSafeInteger(n) && n > 0;
const opaque = s => typeof s === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(s);
// Match the movement directory's owner range. Socket home numbers are independent.
const valid = k => positive(k?.id) && positive(k.owner) && k.owner <= 64 && positive(k.generation) &&
  opaque(k.session) && k.zone === "outside";
const same = (p, k) => p && p.session === k.session && p.owner === k.owner && p.generation === k.generation;
const fail = code => ({ ok: false, code });
const receive = op => ["delivery", "pull", "drop", "answer", "verify"].includes(op);

async function route(env, q) {
  if (env.ENVIRONMENT !== "staging" || !env.VOICE_AUTHORITY || !enabled(env) && q?.op !== "deleteAccount") return fail("disabled");
  try { return await env.VOICE_AUTHORITY.getByName(NAME).command(q); }
  catch { return fail("recover"); }
}

export class VoiceControl extends WorkerEntrypoint {
  command(q) { return route(this.env, q); }
}

// Give the demand reconciler only this binding. It cannot install movement, bind a microphone,
// change consent, assume stage privileges or choose its own target object.
export class VoiceReceiver extends WorkerEntrypoint {
  command(q) { return receive(q?.op) ? route(this.env, q) : fail("operation"); }
}

export class VoiceAuthority extends DurableObject {
  #members = new Map();
  #pending = new Map();
  #voice;
  #scheduled = 0;
  #epoch = crypto.randomUUID();

  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const sfu = sfuClient(env);
      if (!sfu || ctx.id.name !== NAME || env.ENVIRONMENT !== "staging") return;
      this.#voice = await createVoiceCoordinator({
        storage: ctx.storage, media: voiceMedia(sfu), committed: id => this.#members.get(id),
        canHear: (a, b) => a.local && b.local, canLink: (a, b) => a.links && b.links, studio: () => null
      });
      await this.#schedule();
    });
  }

  // The alarm outlives both caller and instance. Never replace an earlier wake with a later one.
  async #arm(at) {
    if (this.#scheduled && this.#scheduled <= at) return;
    this.#scheduled = at;
    try { await this.ctx.storage.setAlarm(at); }
    catch (e) { this.#scheduled = 0; throw e; }
  }

  async #schedule(id) {
    let at = this.#voice.nextSweep(id) ?? Infinity;
    if (id === undefined) {
      for (const p of this.#members.values()) at = Math.min(at, p.until);
    } else at = Math.min(at, this.#members.get(id)?.until ?? Infinity);
    if (Number.isFinite(at)) await this.#arm(Math.max(Date.now() + 100, at));
  }

  // Only a fresh, committed directory read can renew this lease. The grant serial orders policy
  // changes within a movement generation. A cold wake invalidates grants issued to the old epoch.
  async #refresh(k, grant) {
    const old = this.#members.get(k.id), now = Date.now();
    if (!this.env.MOVEMENT_CONTROL || !positive(grant?.serial) || !positive(grant.until) ||
        grant.until <= now || grant.until > now + LEASE_MS ||
        ![grant.local, grant.links, grant.canPublish].every(v => typeof v === "boolean")) return fail("grant");
    const room = grant.room === true;
    if (room && (!grant.local || grant.links || typeof grant.listener !== "boolean" ||
        (grant.canPublish ? !positive(grant.version) : grant.version !== 0))) return fail("grant");
    if (!old && this.#members.size + this.#pending.size >= LIMIT) return fail("busy");
    if (old && (k.generation < old.generation || k.generation === old.generation &&
        (!same(old, k) || room !== old.room || !old.eligible && !room || grant.serial <= old.serial))) return fail("stale");
    const pending = this.#pending.get(k.id);
    if (pending && !(room && pending.room && (k.generation > pending.generation ||
        same(pending, k) && grant.serial > pending.serial))) return fail("busy");
    const token = { ...k, room, serial: grant.serial, until: grant.until };
    this.#pending.set(k.id, token);
    try {
      await this.#arm(token.until);
      if (this.#pending.get(k.id) !== token) return fail("stale");
      const a = await this.env.MOVEMENT_CONTROL.command({ op: "read", id: k.id, session: k.session });
      if (this.#pending.get(k.id) !== token || !enabled(this.env)) return fail("stale");
      if (!a?.ok || a.id !== k.id || a.generation !== k.generation || a.owner !== k.owner ||
          a.zone !== "outside" || a.state !== "active" || a.awaiting !== false ||
          !positive(a.expiresAt) || !a.body || typeof a.body !== "string") {
        if (same(old, k) && a?.ok && a.id === k.id && a.state !== "active") await this.#revoke(old);
        return fail("unconfirmed");
      }
      const expiresAt = Math.min(a.expiresAt, grant.until);
      if (expiresAt <= Date.now()) return fail("expired");
      const p = { id: k.id, session: k.session, owner: a.owner, generation: a.generation, zone: a.zone,
        body: a.body, expiresAt, until: grant.until, serial: grant.serial, eligible: true,
        room, listener: room && grant.listener, version: room ? grant.version : 0,
        canPublish: grant.canPublish, local: grant.local, links: grant.links };
      if (old?.eligible && old.expiresAt <= Date.now()) {
        await this.#voice.revoke(k.id);
        if (this.#pending.get(k.id) !== token || expiresAt <= Date.now()) return fail("expired");
      }
      this.#members.set(k.id, p);
      if (!same(old, p) || old.local !== p.local || old.links !== p.links || old.canPublish !== p.canPublish) {
        await this.#voice.changed(k.id);
        if (old) await this.#arm(Date.now() + 1000);
      }
      return this.#members.get(k.id) === p ? { ok: true, expiresAt } : fail("stale");
    } finally {
      if (this.#pending.get(k.id) === token) this.#pending.delete(k.id);
    }
  }

  // Room remains the only writer to its SFU sessions. This additional membership check contains
  // no session or track references, and cannot independently authorize a pull.
  #verify(p, sources) {
    if (!p.room || !p.listener || !Array.isArray(sources) || !sources.length || sources.length > 64) return fail("grant");
    let expiresAt = p.expiresAt;
    for (const s of sources) {
      const source = this.#members.get(s?.key?.id);
      if (!valid(s?.key) || !same(source, s.key) || source.id === p.id || !source.eligible ||
          !source.room || !source.canPublish || source.version !== s.version) return fail("stale");
      expiresAt = Math.min(expiresAt, source.expiresAt);
    }
    return expiresAt > Date.now() ? { ok: true, expiresAt } : fail("expired");
  }

  async #revoke(p) {
    this.#pending.delete(p.id);
    // Keep a short tombstone to reject delayed grants until they have expired.
    this.#members.set(p.id, { ...p, eligible: false, expiresAt: 0, until: Date.now() + LEASE_MS });
    await this.#arm(Date.now() + 1000);
    await this.#voice.revoke(p.id);
    return { ok: true };
  }

  async command(q) {
    if (!this.#voice || !enabled(this.env) && q?.op !== "deleteAccount") return fail("disabled");
    if (q?.op === "epoch") return { ok: true, epoch: this.#epoch };
    // The trusted deletion hook runs after invalidating the account at the directory. It must
    // also work when the account has disconnected and has no remaining movement assignment.
    if ((q?.op === "deleteAccount" || q?.op === "forget" && q.epoch === this.#epoch) && positive(q.id)) {
      this.#pending.delete(q.id);
      this.#members.delete(q.id);
      await this.#arm(Date.now() + 1000);
      await this.#voice.forget(q.id);
      return { ok: true };
    }
    const k = q?.key;
    if (q?.epoch !== this.#epoch || !valid(k)) return fail("stale");
    const p = this.#members.get(k.id);
    try {
      if (q.op === "refresh") return await this.#refresh(k, q.grant);
      if (q.op === "retire" && positive(q.serial)) {
        const pending = this.#pending.get(k.id);
        const active = pending || p;
        if (!same(active, k) || !active.room || active.serial > q.serial) return fail("stale");
        return await this.#revoke({ ...active, serial: q.serial });
      }
      // The first directory read has no active member yet. Fence that exact request as well as renewals.
      // A provider notification still needs an owned resource, which an unbound grant cannot have.
      if (q.op === "revoke") {
        const pending = this.#pending.get(k.id);
        if (same(pending, k) && !pending.room) return await this.#revoke(pending);
      }
      if (!same(p, k) || !p.eligible || p.expiresAt <= Date.now()) return fail("stale");
      if (q.op === "verify") return this.#verify(p, q.sources);
      if (p.room) return fail("operation");
      // Trusted provider adapter only. A delayed disconnect for a retired
      // resource must never silence a replacement on the same account.
      if (q.op === "providerEnded") {
        if (!opaque(q.resource) || !this.#voice.owns(k, q.resource)) return fail("stale");
        return await this.#revoke(p);
      }
      if (q.op === "revoke") return await this.#revoke(p);
      if (q.op === "bind") {
        if (!opaque(q.receiver) || q.publication != null && !opaque(q.publication)) return fail("session");
        // A crash after the journal write must still have an independent wake.
        await this.#arm(p.expiresAt);
        if (this.#members.get(k.id) !== p) return fail("stale");
        return this.#voice.bind(k, { receiver: q.receiver, publication: q.publication, version: q.version })
          ? { ok: true } : fail("unavailable");
      }
      if (q.op === "view") return { ok: true, value: this.#voice.view(k) };
      if (q.op === "link" && q.message) {
        await this.#arm(Date.now() + 1000);
        return { ok: true, value: await this.#voice.link(k, q.message) };
      }
      if (!receive(q.op)) return fail("operation");
      let value;
      if (q.op === "delivery") value = this.#voice.delivery(k);
      else if (q.op === "answer") value = await this.#voice.answer(k, q.ticket, q.sdp);
      else if (!positive(q.id) || !positive(q.version)) return fail("source");
      else if (q.op === "pull") value = await this.#voice.pull(k, q.id, q.version);
      else value = await this.#voice.drop(k, q.id, q.version);
      return { ok: true, value };
    } catch { return fail("recover"); }
    finally { await this.#schedule(k.id); }
  }

  async alarm() {
    this.#scheduled = 0;
    if (!this.#voice) throw new Error("Voice cleanup unavailable");
    if (!enabled(this.env)) {
      this.#members.clear();
      this.#pending.clear();
    }
    const now = Date.now();
    for (const [id, token] of this.#pending) if (token.until <= now) this.#pending.delete(id);
    for (const [id, p] of this.#members) if (p.until <= now) this.#members.delete(id);
    try { await this.#voice.sweep(); }
    finally {
      await this.#schedule();
      for (const token of this.#pending.values()) await this.#arm(token.until);
    }
  }
}

export default { fetch: () => new Response("Not found", { status: 404 }) };
