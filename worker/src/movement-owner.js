// Outside staging owners (#1485). Control comes only from the single directory. Input bypasses
// that directory and is accepted only under a live, unfrozen lease. Keep one absolute pose per seat.
import { MovementReceipts } from "./movement-receipts.js";
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { DurableObject } from "cloudflare:workers";
import { SEATS, OWNERS } from "./partition-policy.js";

export const enabled = env => multiplayerRuntime(env) && env.MOVEMENT_PILOT === "1";
export const ownerName = n => "outside-owner-" + n;
const same = (p, q) => p && p.generation === q.generation && p.session === q.session;
const position = p => Number.isFinite(p.x) && Math.abs(p.x) <= 360 && Number.isFinite(p.z) && Math.abs(p.z) <= 360 &&
  Number.isFinite(p.y) && p.y >= -130 && p.y <= 100 && Number.isFinite(p.yaw);
const snapshot = p => ({ sequence: p.sequence, motion: { x: p.x, y: p.y, z: p.z, yaw: p.yaw } });

// Generations are unique across the directory. A frame has no identity,
// session, lease or authority of its own. The pose table supplies those and
// the starting checkpoint for a new arrival or a pre-frame installation.
function latest(p, frame) {
  const row = frame[p.generation];
  if (row && row[0] > p.sequence) [p.sequence, p.x, p.y, p.z, p.yaw] = row;
  return p;
}

export class MovementOwner extends DurableObject {
  #receipts = new MovementReceipts();

  // A second freeze after rollback or install after retirement would silently
  // change the writer. Join the in-flight operation even across later changes.
  transition(request, op, args) {
    if (this.env.ENVIRONMENT !== "staging" || !["install", "freeze", "retire", "extend"].includes(op))
      throw new Error("Private movement operation required");
    return this.#receipts.run(this.ctx.storage.sql, request, [op, args], () => this[op](...args));
  }

  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(`create table if not exists pose (
      id integer primary key, session text not null, generation integer not null, until integer not null,
      live integer not null, sequence integer not null, x real, y real, z real, yaw real)`);
    ctx.storage.sql.exec("create table if not exists motion_frame (k integer primary key, poses text not null)");
  }

  #frame() {
    const value = this.ctx.storage.sql.exec("select poses from motion_frame where k=1").toArray()[0];
    return value ? JSON.parse(value.poses) : {};
  }

  #save(frame) {
    this.ctx.storage.sql.exec("insert into motion_frame values(1,?) on conflict(k) do update set poses=excluded.poses",
      JSON.stringify(frame));
  }

  #forget(retired) {
    if (!retired.length) return;
    const frame = this.#frame();
    let changed = false;
    for (const p of retired) if (frame[p.generation]) {
      delete frame[p.generation];
      changed = true;
    }
    if (changed) this.#save(frame);
  }

  #allowed(owner) {
    return enabled(this.env) && Number.isInteger(owner) && owner >= 1 && owner <= OWNERS && this.ctx.id.name === ownerName(owner);
  }

  // A repeat after losing an RPC reply must preserve any newer input. An unconfirmed arrival
  // is written with live=0, then activated only after the directory confirms the checkpoint.
  async install(q) {
    if (!this.#allowed(q.owner) || q.expiresAt <= Date.now()) return false;
    const { sql } = this.ctx.storage;
    this.#forget(sql.exec("delete from pose where until<=? returning generation", Date.now()).toArray());
    const p = sql.exec("select * from pose where id=?", q.id).toArray()[0];
    if (p && (p.generation > q.generation || p.generation === q.generation && p.session !== q.session)) return false;
    if (same(p, q)) {
      sql.exec("update pose set until=?,live=? where id=?", q.expiresAt, q.awaiting ? 0 : 1, q.id);
    } else {
      const m = q.motion;
      if (m && !position(m)) return false;
      if (p) this.#forget([p]);
      sql.exec("insert or replace into pose values (?,?,?,?,?,?,?,?,?,?)", q.id, q.session, q.generation, q.expiresAt,
        q.awaiting ? 0 : 1, q.sequence, m?.x ?? null, m?.y ?? null, m?.z ?? null, m?.yaw ?? null);
    }
    await this.#schedule();
    return true;
  }

  freeze(q) {
    if (!this.#allowed(q.owner)) return null;
    const sql = this.ctx.storage.sql;
    const p = sql.exec("select * from pose where id=? and until>?", q.id, Date.now()).toArray()[0];
    if (!same(p, q)) return null;
    sql.exec("update pose set live=0 where id=?", q.id);
    latest(p, this.#frame());
    return p.x === null ? null : snapshot(p);
  }

  retire(q) {
    if (this.#allowed(q.owner)) this.#forget(this.ctx.storage.sql.exec(
      "delete from pose where id=? and session=? and generation=? returning generation",
      q.id, q.session, q.generation).toArray());
  }

  extend(owner, members, until) {
    if (!this.#allowed(owner)) return [];
    return this.ctx.storage.transactionSync(() => {
      const accepted = [];
      for (const q of members) {
        const sql = this.ctx.storage.sql;
        const row = sql.exec("select until from pose where id=? and generation=? and session=? and live=1 and until>?",
          q.id, q.generation, q.session, Date.now()).toArray()[0];
        if (!row) continue;
        // The group deadline is the earliest member expiry. A late
        // heartbeat cannot shorten or revive the installed generation.
        const deadline = q.until ?? until;
        if (deadline > row.until) sql.exec("update pose set until=? where id=?", deadline, q.id);
        accepted.push(q.id);
      }
      return accepted;
    });
  }

  // Private validated input, never a client-supplied owner or session. A stale entry cannot
  // overwrite a newer one even when two batches race. Return only the latest accepted row per id.
  input(owner, moves, repeatable = false) {
    if (!this.#allowed(owner) || !Array.isArray(moves) || moves.length > SEATS) return { ok: false, code: "batch" };
    const sql = this.ctx.storage.sql, now = Date.now();
    return this.ctx.storage.transactionSync(() => {
      const accepted = new Map(), frame = this.#frame();
      let changed = false;
      for (const q of moves) {
        if (!q || q.owner !== owner || q.zone !== "outside" || !Number.isSafeInteger(q.id) || !Number.isSafeInteger(q.generation) ||
            typeof q.session !== "string" || !Number.isSafeInteger(q.sequence) || !position(q)) continue;
        const p = sql.exec(`select sequence from pose where id=? and generation=? and session=?
          and live=1 and until>?`, q.id, q.generation, q.session, now).toArray()[0];
        if (!p || q.sequence <= p.sequence) continue;
        const prior = frame[q.generation];
        if (prior && q.sequence <= prior[0]) {
          // A slow call and its copy can arrive in either order. Only the exact
          // live frame earns a second receipt. Never acknowledge a checkpoint.
          if (repeatable === true && q.sequence === prior[0] && q.x === prior[1] &&
              q.y === prior[2] && q.z === prior[3] && q.yaw === prior[4])
            accepted.set(q.id, this.#row(q, owner));
          continue;
        }
        changed = true;
        frame[q.generation] = [q.sequence, q.x, q.y, q.z, q.yaw];
        accepted.set(q.id, this.#row(q, owner));
      }
      // One durable write regardless of how many coalesced samples arrived.
      if (changed) this.#save(frame);
      return { ok: true, accepted: [...accepted.values()], frameWrites: changed ? 1 : 0,
        confirmedPriorWrite: !changed && accepted.size > 0 };
    });
  }

  #row(p, owner) {
    return { id: p.id, owner, session: p.session, generation: p.generation, zone: "outside",
      sequence: p.sequence, x: p.x, y: p.y, z: p.z, yaw: p.yaw };
  }

  // Seed a new delivery epoch even if a transferred player has stopped moving.
  baseline(owner) {
    if (!this.#allowed(owner)) return { ok: false, code: "disabled" };
    const frame = this.#frame();
    const poses = this.ctx.storage.sql.exec("select * from pose where live=1 and until>? order by id limit ?",
      Date.now(), SEATS).toArray();
    const accepted = [];
    for (const p of poses) if (latest(p, frame).x !== null) accepted.push(this.#row(p, owner));
    return { ok: true, accepted };
  }

  async alarm() {
    this.#forget(this.ctx.storage.sql.exec("delete from pose where until<=? returning generation", Date.now()).toArray());
    await this.#schedule();
  }

  async #schedule() {
    const storage = this.ctx.storage;
    const alarm = await storage.getAlarm();
    const due = storage.sql.exec("select min(until) as due from pose").one().due;
    if (due && (!alarm || due < alarm)) await storage.setAlarm(due);
  }
}
