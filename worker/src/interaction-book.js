// Outside interaction pilot (#1487). One SQLite writer across movement owners. No Worker route.
// The host supplies a synchronous committed assignment lookup and an authoritative simulation step.
// Only q is a request. Neither poses, visibility, nor the server clock come from the requesting player.
import "../../src/js/voice-blend.js";
import "../../src/js/duel-rules.js";
const R = globalThis.BL.duelRules;

const positive = n => Number.isSafeInteger(n) && n > 0;
const serial = n => Number.isSafeInteger(n) && n >= 0;
const slot = n => serial(n) && n < 64;
const fail = code => ({ ok: false, code });
const active = (p, q, now) => p && p.state === "active" && !p.awaiting && p.zone === "outside" && p.expiresAt > now &&
  p.id === q.id && p.session === q.session && p.owner === q.owner && p.generation === q.generation;
const matches = (p, pose) => pose && pose.id === p.id && pose.session === p.session &&
  pose.owner === p.owner && pose.generation === p.generation && pose.zone === p.zone && pose.body === p.body;

// Intersect a point projectile with the moving outside Ooga cylinder (remote-players.js).
// In the target's frame, the horizontal disc and the height interval must overlap at the same time.
function contact(from, to, before, after) {
  const x = from.x - before.x, y = from.y - before.y, z = from.z - before.z;
  const dx = to.x - after.x - x, dy = to.y - after.y - y, dz = to.z - after.z - z;
  let start = 0, end = 1;
  if (dy === 0) {
    if (y < 0 || y > 2.2) return null;
  } else {
    const feet = -y / dy, head = (2.2 - y) / dy;
    start = Math.max(start, Math.min(feet, head));
    end = Math.min(end, Math.max(feet, head));
  }
  const a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - 0.3 * 0.3;
  if (a === 0) {
    if (c > 0) return null;
  } else {
    const root = Math.sqrt(b * b - a * c);
    start = Math.max(start, (-b - root) / a);
    end = Math.min(end, (-b + root) / a);
  }
  return start <= end ? start : null;
}

// The host supplies only admitted projectiles and still-live accepted duels. Return a contact
// receipt, never a health mutation. The live Room remains the sole owner of HP and outcomes.
function shot(q, p, actor, current, frame, now) {
  const d = frame.duels.get(q.duel), target = frame.actors.get(q.target), other = current(q.target);
  if (d?.id !== q.duel || !(d.a === p.id && d.b === q.target || d.b === p.id && d.a === q.target) ||
      !(frame.at >= d.at && now < d.at + R.MAX_MS) || !target || !active(other, target, now) ||
      !matches(other, target) || !p.body || !other.body || p.body.startsWith("gorilla:") ||
      other.body.startsWith("gorilla:") || !R.zoneOk(p.zone)) return fail("duel");
  const path = frame.shots.get(q.id);
  if (!path || path.action !== q.action || path.duel !== q.duel || !matches(p, path) ||
      !matches(other, target.before) || !(path.firedAt >= d.at && path.firedAt <= frame.at)) return fail("projectile");
  if (!(Math.hypot(actor.x - target.x, actor.z - target.z) <= R.RANGE.shot &&
        Math.abs(actor.y - target.y) <= R.RANGE.shot)) return fail("range");
  const at = contact(path.from, path.to, target.before, target);
  if (at === null || frame.clear(path.from, path.to, at) !== true) return fail("miss");
  return { ok: true, duel: d.id, by: q.id, target: q.target, action: q.action, step: q.step, kind: "shot" };
}

export class InteractionBook {
  constructor(storage) {
    this.storage = storage;
    const sql = storage.sql;
    sql.exec(`create table if not exists prop (
      slot integer primary key, version integer not null, holder integer unique, session text, until integer)`);
    sql.exec(`create table if not exists last_action (
      id integer primary key, session text not null, action integer not null, request text not null, result text not null)`);
  }

  // The host must retire disconnected sessions. Never evict a live high-water mark to make room.
  retire(id, session) {
    this.storage.transactionSync(() => {
      const sql = this.storage.sql;
      sql.exec("delete from last_action where id=? and session=?", id, session);
      sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where holder=? and session=?", id, session);
    });
  }

  // Expiry advances the version even for a late observer. A delayed release cannot undo the next grab.
  prop(key, now) {
    if (!slot(key) || !serial(now)) return null;
    const sql = this.storage.sql;
    sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where slot=? and until<=?", key, now);
    const row = sql.exec("select version,holder from prop where slot=?", key).toArray()[0];
    return { slot: key, version: row?.version ?? 0, holder: row?.holder ?? null };
  }

  command(q, current, frame, now) {
    if (!positive(q?.id) || !positive(q.owner) || !positive(q.generation) || !positive(q.action) || !serial(q.step) ||
        !serial(now) || typeof q.session !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(q.session)) return fail("identity");
    const firing = q.op === "shot";
    if (firing ? !positive(q.duel) || !positive(q.target) || q.target === q.id :
        (q.op !== "grab" && q.op !== "release") || !slot(q.slot) || !serial(q.version)) return fail("request");
    const request = JSON.stringify(firing ? [q.op, q.duel, q.target, q.step] : [q.op, q.slot, q.version, q.step]);
    return this.storage.transactionSync(() => {
      const p = current(q.id);
      if (!active(p, q, now) || !serial(p.action)) return fail("owner");
      const sql = this.storage.sql;
      const last = sql.exec("select * from last_action where id=?", q.id).toArray()[0];
      if (last?.session === q.session) {
        if (last.action === q.action) {
          if (last.request !== request) return fail("reused");
          return { ...JSON.parse(last.result), replay: true };
        }
        if (last.action > q.action) return fail("old");
      }
      if (p.action >= q.action) return fail("old");
      if (!last && sql.exec("select count(*) as n from last_action").toArray()[0].n >= 1024) return fail("busy");
      const actor = frame?.actors.get(q.id);
      if (!matches(p, actor) || frame.step !== q.step || !serial(frame.at) || now < frame.at || now - frame.at > 250) return fail("step");
      const result = firing ? shot(q, p, actor, current, frame, now) : this.changeProp(q, actor, frame, now);
      // No matching authoritative projectile yet. Leave the same request retryable.
      if (result.code === "projectile") return result;
      sql.exec("insert or replace into last_action values (?,?,?,?,?)", q.id, q.session, q.action, request, JSON.stringify(result));
      return result;
    });
  }

  changeProp(q, actor, frame, now) {
    const state = this.prop(q.slot, now);
    if (state.version !== q.version) return fail("version");
    const sql = this.storage.sql;
    if (q.op === "grab") {
      const prop = frame.props.get(q.slot);
      if (state.holder !== null) return fail("held");
      if (prop?.version !== q.version || !(Math.hypot(actor.x - prop.x, actor.y - prop.y, actor.z - prop.z) <= 2) ||
          frame.clear(actor, prop) !== true) return fail("reach");
      sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where holder=? and until<=?", q.id, now);
      if (sql.exec("select slot from prop where holder=?", q.id).toArray().length) return fail("occupied");
      sql.exec("insert or replace into prop values (?,?,?,?,?)", q.slot, q.version + 1, q.id, q.session, now + 10000);
    } else {
      if (state.holder !== q.id || !sql.exec("select slot from prop where slot=? and session=?", q.slot, q.session).toArray().length)
        return fail("holder");
      sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where slot=?", q.slot);
    }
    return { ok: true, ...this.prop(q.slot, now) };
  }
}
