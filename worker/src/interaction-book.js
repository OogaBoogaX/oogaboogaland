// Outside interaction pilot (#1487). One SQLite writer across movement owners. No Worker route.
// The host supplies a synchronous committed assignment lookup and an authoritative simulation step.
// Only q is a request. Neither poses, visibility, nor the server clock come from the requesting player.
const positive = n => Number.isSafeInteger(n) && n > 0;
const serial = n => Number.isSafeInteger(n) && n >= 0;
const slot = n => serial(n) && n < 64;
const fail = code => ({ ok: false, code });
const active = (p, q, now) => p && p.state === "active" && !p.awaiting && p.zone === "outside" && p.expiresAt > now &&
  p.id === q.id && p.session === q.session && p.owner === q.owner && p.generation === q.generation;
const matches = (p, pose) => pose && pose.id === p.id && pose.session === p.session &&
  pose.owner === p.owner && pose.generation === p.generation && pose.zone === p.zone;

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
    if ((q.op !== "grab" && q.op !== "release") || !slot(q.slot) || !serial(q.version)) return fail("request");
    const request = JSON.stringify([q.op, q.slot, q.version, q.step]);
    return this.storage.transactionSync(() => {
      const p = current(q.id);
      if (!active(p, q, now) || !serial(p.action)) return fail("owner");
      const sql = this.storage.sql;
      const last = sql.exec("select * from last_action where id=?", q.id).toArray()[0];
      if (last?.session === q.session) {
        if (last.action === q.action) return last.request === request ? JSON.parse(last.result) : fail("reused");
        if (last.action > q.action) return fail("old");
      }
      if (p.action >= q.action) return fail("old");
      if (!last && sql.exec("select count(*) as n from last_action").toArray()[0].n >= 1024) return fail("busy");
      const actor = frame?.actors.get(q.id);
      if (!matches(p, actor) || frame.step !== q.step || !serial(frame.at) || now < frame.at || now - frame.at > 250) return fail("step");
      const result = this.changeProp(q, actor, frame, now);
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
