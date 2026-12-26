// Outside interaction pilot (#1487). One SQLite writer across movement owners. No Worker route.
// The host supplies a synchronous committed assignment lookup and an authoritative simulation step.
// Only q is a request. Neither poses, visibility, nor the server clock come from the requesting player.
import "../../src/js/voice-blend.js";
import "../../src/js/duel-rules.js";
const R = globalThis.BL.duelRules;

const positive = n => Number.isSafeInteger(n) && n > 0;
const serial = n => Number.isSafeInteger(n) && n >= 0;
const slot = n => serial(n) && n < 64;
const DELIVERY_WINDOW = 32, DELIVERY_MS = 30000, DELIVERY_MAX = 1024 * DELIVERY_WINDOW;
const identity = q => positive(q?.id) && positive(q.owner) && positive(q.generation) &&
  typeof q.session === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(q.session);
const fail = code => ({ ok: false, code });
const active = (p, q, now) => p && p.state === "active" && !p.awaiting && p.zone === "outside" && p.expiresAt > now &&
  p.id === q.id && p.session === q.session && p.owner === q.owner && p.generation === q.generation;
const matches = (p, pose) => pose && pose.id === p.id && pose.session === p.session &&
  pose.owner === p.owner && pose.generation === p.generation && pose.zone === p.zone && pose.body === p.body;

// The standing cylinder used by BL.crew.PLAY_BODY, regardless of costume.
export const PLAY_BODY = Object.freeze({ height: 1.6, radius: .3 });

// Intersect a point projectile with the moving outside Ooga cylinder (remote-players.js).
// In the target's frame, the horizontal disc and the height interval must overlap at the same time.
export function contact(from, to, before, after) {
  const x = from.x - before.x, y = from.y - before.y, z = from.z - before.z;
  const dx = to.x - after.x - x, dy = to.y - after.y - y, dz = to.z - after.z - z;
  let start = 0, end = 1;
  if (dy === 0) {
    if (y < 0 || y > PLAY_BODY.height) return null;
  } else {
    const feet = -y / dy, head = (PLAY_BODY.height - y) / dy;
    start = Math.max(start, Math.min(feet, head));
    end = Math.min(end, Math.max(feet, head));
  }
  const a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - PLAY_BODY.radius * PLAY_BODY.radius;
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
  constructor(storage, movement = null) {
    if (movement && movement.storage !== storage) throw new Error("Movement and effects need the same transaction");
    this.movement = movement;
    this.storage = storage;
    const sql = storage.sql;
    sql.exec(`create table if not exists prop (
      slot integer primary key, version integer not null, holder integer unique, session text, until integer)`);
    sql.exec(`create table if not exists last_action (
      id integer primary key, session text not null, action integer not null, request text not null, result text not null)`);
    // Never recycle a delivery number, even if the whole window was acknowledged before a wake.
    sql.exec(`create table if not exists action_delivery (
      delivery integer primary key autoincrement, id integer not null, session text not null,
      actor integer not null, action integer not null, result text not null, until integer not null)`);
    sql.exec("create index if not exists delivery_recipient on action_delivery(id,session,delivery)");
    sql.exec("create index if not exists delivery_due on action_delivery(until)");
    sql.exec(`create table if not exists encounter (
      id integer primary key, until integer not null, state text not null)`);
    sql.exec("create index if not exists encounter_due on encounter(until)");
    sql.exec("create index if not exists encounter_a on encounter(json_extract(state,'$.sides[0].id'))");
    sql.exec("create index if not exists encounter_b on encounter(json_extract(state,'$.sides[1].id'))");
  }

  // Internal owner reads only. A new owner of the same session can catch up
  // without re-running the simulation or learning the previous owner's credentials.
  pending(q, now) {
    if (!this.movement || !identity(q) || !serial(now)) return fail("identity");
    return this.storage.transactionSync(() => {
      if (!active(this.movement.current(q.id), q, now)) return fail("owner");
      const rows = this.storage.sql.exec(`select delivery,actor,action,result from action_delivery
        where id=? and session=? and until>? order by delivery limit ?`, q.id, q.session, now, DELIVERY_WINDOW).toArray();
      return { ok: true, results: rows.map(row => ({
        delivery: row.delivery, by: row.actor, action: row.action, result: JSON.parse(row.result)
      })) };
    });
  }

  // A resume is a replacement snapshot, including after the delivery window expires.
  // No await between the receipt read and snapshot. Never replay a hit into current HP.
  resume(q, now) {
    const pending = this.pending(q, now);
    if (!pending.ok) return pending;
    const sql = this.storage.sql, encounters = [];
    const rows = sql.exec(`select id,state,until from encounter where until>? and
      (json_extract(state,'$.sides[0].id')=? or json_extract(state,'$.sides[1].id')=?)`, now, q.id, q.id);
    for (const row of rows.toArray()) {
      const state = JSON.parse(row.state);
      if (state.sides.some(p => {
        const member = this.movement.current(p.id);
        return member?.session !== p.session || member.expiresAt <= now;
      })) continue;
      encounters.push({ id: row.id, until: row.until, revision: state.revision,
        sides: state.sides.map(p => ({ id: p.id, hp: p.hp })) });
    }
    const held = sql.exec("select slot,version,until from prop where holder=? and session=? and until>?",
      q.id, q.session, now).toArray()[0];
    return { ...pending, action: this.movement.current(q.id).action, held: held || null, encounters };
  }

  // A late or repeated acknowledgement can never skip another result.
  ack(q, delivery, now) {
    const result = this.acknowledge(q, [delivery], now);
    return result.ok ? { ok: true, removed: !!result.removed } : result;
  }

  acknowledge(q, deliveries, now) {
    if (!this.movement || !identity(q) || !serial(now) || !Array.isArray(deliveries) ||
        !deliveries.length || deliveries.length > DELIVERY_WINDOW || !deliveries.every(positive)) return fail("identity");
    return this.storage.transactionSync(() => {
      if (!active(this.movement.current(q.id), q, now)) return fail("owner");
      const placeholders = deliveries.map(() => "?").join(",");
      const rows = this.storage.sql.exec(`delete from action_delivery
        where id=? and session=? and until>? and delivery in (${placeholders}) returning delivery`,
        q.id, q.session, now, ...deliveries).toArray();
      return { ok: true, removed: rows.length };
    });
  }

  #capacity(sender, target, now) {
    const sql = this.storage.sql;
    sql.exec("delete from action_delivery where until<=?", now);
    const count = sql.exec("select count(*) as n from action_delivery").toArray()[0].n;
    if (count + (target ? 2 : 1) > DELIVERY_MAX) return false;
    const room = p => sql.exec("select count(*) as n from action_delivery where id=? and session=?",
      p.id, p.session).toArray()[0].n < DELIVERY_WINDOW;
    return room(sender) && (!target || room(target));
  }

  // Trusted accepted duel, never received from a player. Preserve the consent boundary across
  // owner changes but never transfer it to a replacement tab. A repeated start cannot reset HP.
  start(d, now) {
    if (!this.movement || !positive(d?.id) || !positive(d.a) || !positive(d.b) || d.a === d.b ||
        !serial(now) || !serial(d.at) || d.at < now || d.at > now + R.COUNTDOWN_MS) return false;
    return this.storage.transactionSync(() => {
      const a = this.movement.current(d.a), b = this.movement.current(d.b);
      if (!active(a, a, now) || !active(b, b, now) || !a.body || !b.body ||
          a.body.startsWith("gorilla:") || b.body.startsWith("gorilla:")) return false;
      const sql = this.storage.sql;
      sql.exec("delete from encounter where until<=?", now);
      if (sql.exec("select count(*) as n from encounter").toArray()[0].n >= 512) return false;
      const side = p => ({ id: p.id, session: p.session, hp: R.HP, tokens: R.HIT_BURST, last: d.at });
      const state = JSON.stringify({ at: d.at, sides: [side(a), side(b)], revision: 0 });
      return sql.exec("insert or ignore into encounter values (?,?,?) returning id", d.id, d.at + R.MAX_MS, state).toArray().length === 1;
    });
  }

  // Isolated encounter owner. Apply only a verified contact, inside the receipt transaction.
  // Never publish an effect until commit. The live Room continues to own its separate duels.
  #hit(hit, frame, now) {
    const sql = this.storage.sql;
    const row = sql.exec("select state from encounter where id=? and until>?", hit.duel, now).toArray()[0];
    if (!row) return fail("duel");
    const d = JSON.parse(row.state);
    if (d.at !== frame.duels.get(hit.duel).at || d.sides.some(p => !p.hp || frame.actors.get(p.id)?.session !== p.session))
      return fail("duel");
    const actor = d.sides.find(p => p.id === hit.by), other = d.sides.find(p => p.id === hit.target);
    if (!actor || !other || now < actor.last) return fail("duel");
    actor.tokens = Math.min(R.HIT_BURST, actor.tokens + (now - actor.last) * R.HIT_HZ / 1000);
    if (actor.tokens < 1) return fail("rate");
    actor.tokens--;
    actor.last = now;
    other.hp = Math.max(0, other.hp - R.DAMAGE.shot);
    d.revision++;
    sql.exec("update encounter set state=? where id=?", JSON.stringify(d), hit.duel);
    return { ...hit, revision: d.revision, hp: d.sides.map(p => p.hp), defeated: other.hp === 0 };
  }

  // Run on directory cleanup, even when no one is moving. Release only permanently lost
  // sessions. Holds and same-session transfers preserve their action watermarks.
  sweep(now) {
    if (!this.movement || !serial(now)) throw new Error("Missing authoritative cleanup clock");
    this.storage.transactionSync(() => {
      const sql = this.storage.sql;
      sql.exec("delete from encounter where until<=?", now);
      sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where until<=?", now);
      sql.exec("delete from action_delivery where until<=?", now);
      const people = sql.exec(`select id,session from last_action union select holder,session from prop where holder is not null
        union select id,session from action_delivery`).toArray();
      for (const p of people) {
        const live = this.movement.current(p.id);
        if (!live || live.session !== p.session || live.expiresAt <= now) this.#retire(p.id, p.session);
      }
    });
  }

  // The host must retire disconnected sessions. Never evict a live high-water mark to make room.
  retire(id, session) {
    this.storage.transactionSync(() => this.#retire(id, session));
  }

  #retire(id, session) {
    const sql = this.storage.sql;
    sql.exec(`delete from encounter where
      (json_extract(state,'$.sides[0].id')=? and json_extract(state,'$.sides[0].session')=?) or
      (json_extract(state,'$.sides[1].id')=? and json_extract(state,'$.sides[1].session')=?)`,
      id, session, id, session);
    sql.exec("delete from last_action where id=? and session=?", id, session);
    sql.exec("delete from action_delivery where id=? and session=?", id, session);
    sql.exec("update prop set holder=null,session=null,until=null,version=version+1 where holder=? and session=?", id, session);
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
    if (this.movement) current = id => this.movement.current(id);
    if (!identity(q) || !positive(q.action) || !serial(q.step) || !serial(now)) return fail("identity");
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
      let result = firing ? shot(q, p, actor, current, frame, now) : null;
      // No matching authoritative projectile yet. Leave the same request retryable.
      if (result?.code === "projectile") return result;
      const target = result?.ok && this.movement ? current(q.target) : null;
      if (this.movement && !this.#capacity(p, target, now)) return fail("delivery-full");
      if (!firing) result = this.changeProp(q, actor, frame, now);
      if (this.movement) {
        if (firing && result.ok) result = this.#hit(result, frame, now);
        this.movement.advance(q);
      }
      const encoded = JSON.stringify(result);
      sql.exec("insert or replace into last_action values (?,?,?,?,?)", q.id, q.session, q.action, request, encoded);
      if (this.movement) {
        const enqueue = recipient => sql.exec(`insert into action_delivery(id,session,actor,action,result,until)
          values (?,?,?,?,?,?)`, recipient.id, recipient.session, p.id, q.action, encoded, now + DELIVERY_MS);
        enqueue(p);
        if (target && result.ok) enqueue(target);
      }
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
