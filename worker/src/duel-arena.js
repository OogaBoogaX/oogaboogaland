// Only the composed staging directory constructs this host. The Rooms have already
// checked mutual visibility and blocks. Recheck BOTH movement leases in the same
// transaction as the duel. No remote reads, timers or per-pose traffic in that lock.
import { duel } from "./duel.js";
const R = globalThis.BL.duelRules;
const fail = code => ({ ok: false, code });
const active = (m, p, now) => m && m.id === p.id && m.session === p.session && m.owner === p.owner &&
  m.generation === p.generation && m.state === "active" && !m.awaiting && m.expiresAt > now &&
  m.zone === "outside" && m.body === p.body && !m.body.startsWith("gorilla:") &&
  [p.x, p.y, p.z].every(Number.isFinite) && Number.isSafeInteger(p.at) && p.at <= now && now - p.at <= 500;

export function duelArena(storage, movement) {
  const sql = storage.sql;
  sql.exec(`create table if not exists arena (
    id integer primary key, session text not null, peer integer not null, other text not null,
    until integer not null, rev integer not null, data text not null)`);
  sql.exec("create index if not exists arena_expiry on arena(until)");
  sql.exec("create table if not exists arena_serial (k integer primary key, rev integer not null)");
  sql.exec("insert or ignore into arena_serial values(1,0)");
  const row = id => sql.exec("select * from arena where id=?", id).toArray()[0];
  function read(p, now) {
    const r = row(p.id);
    if (!r || r.session !== p.session || r.until <= now) return null;
    const other = movement.current(r.peer);
    if (!other || other.session !== r.other || other.expiresAt <= now) return null;
    return { ...r, data: JSON.parse(r.data) };
  }
  function restore(p, r) {
    return { id: p.id, body: p.body, x: p.x, y: p.y, z: p.z, zone: "outside", ws: p.id,
      duelRec: r?.data.duelRec, duelInvite: r?.data.duelInvite, duelControl: r?.data.duelControl };
  }
  function resolve(q, now) {
    const a = q.actor, b = q.peer, message = q.frame?.op === "bounds" ? { op: "bounds" } : duel.parse(q.frame || {});
    if (!message || !a || !b || a.id === b.id || message.to && message.to !== b.id ||
        !active(movement.current(a.id), a, now) || !active(movement.current(b.id), b, now)) return fail("owner");
    const ar = read(a, now), br = read(b, now);
    if ((ar?.peer !== b.id && ar?.data.duelRec) || (br?.peer !== a.id && br?.data.duelRec)) return fail("busy");
    // A challenge may stand against one target. Receiving it cannot tie up that target.
    const fighting = ar?.data.duelRec;
    if (fighting || br?.data.duelRec) {
      if (!fighting || br?.data.duelRec?.id !== fighting.id || q.duel !== fighting.id) return fail("busy");
      if (!["bounds", "hit", "forfeit"].includes(message.op)) return fail("busy");
    } else if (["bounds", "hit", "forfeit"].includes(message.op)) return fail("lost");
    if (message.op === "cancel" && ar?.peer !== b.id) return fail("withdrawn");
    if (message.op === "decline" && br?.peer !== a.id) return fail("withdrawn");
    if (message.op === "challenge" && ar && ar.peer !== b.id) return fail("busy");
    if (message.op === "accept" && br?.data.duelInvite?.exp - R.INVITE_MS > a.at) return fail("withdrawn");
    if (ar && ar.data.last >= a.at) return fail("duplicate");

    if (!fighting && (message.op === "challenge" || message.op === "accept")) {
      const used = sql.exec("select count(*) as n from arena").toArray()[0].n;
      if (used > 1022 && used + (row(a.id) ? 0 : 1) + (row(b.id) ? 0 : 1) > 1024) return fail("busy");
    }
    const p = restore(a, ar), o = restore(b, br), frames = [[], []];
    const serial = sql.exec("select rev from arena_serial where k=1").toArray()[0].rev + 1;
    const host = {
      players: new Map([[a.id, p], [b.id, o]]), duels: new Map(), duelInvites: new Map(),
      duelSerial: serial - 1, saveAttachment() {},
      send(id, m) { frames[id === a.id ? 0 : 1].push(m); },
      broadcast(m) { frames[0].push(m); frames[1].push(m); }
    };
    if (fighting) {
      o.duelRec = fighting;
      host.duels.set(fighting.id, fighting);
      duel.sweep(host);
    }
    for (const who of [p, o]) if (who.duelInvite) host.duelInvites.set(who.id, who.duelInvite);
    if (message.op !== "bounds" && (!fighting || p.duelRec)) duel.message(host, p, message);
    // A rejected accept must not replace either outstanding invitation.
    if (frames[0].some(frame => frame.op === "refused")) return { ok: true, frames, rev: serial - 1 };
    sql.exec("update arena_serial set rev=? where k=1", serial);
    function save(who, source, target, prior) {
      const d = who.duelRec, inv = who.duelInvite;
      if (!d && !inv) {
        sql.exec("delete from arena where id=?", who.id);
        return;
      }
      if (inv && inv.to !== target.id) return; // unrelated outgoing challenge
      const data = JSON.stringify({ duelRec: d, duelInvite: inv, duelControl: who.duelControl,
        last: who === p ? source.at : prior?.data.last || 0 });
      sql.exec("insert or replace into arena values(?,?,?,?,?,?,?)", who.id, source.session, target.id,
        target.session, d ? d.at + R.MAX_MS : inv.exp, serial, data);
    }
    save(p, a, b, ar);
    save(o, b, a, br);
    if (!fighting && p.duelRec) {
      // The local host clears all invitations involving either new duelist.
      sql.exec("delete from arena where peer in (?,?) and id not in (?,?)", a.id, b.id, a.id, b.id);
    }

    return { ok: true, frames, rev: serial };
  }

  return {
    command(q, now) { return storage.transactionSync(() => resolve(q, now)); },
    resume(p, now) {
      const r = read(p, now), d = r?.data.duelRec;
      const rev = sql.exec("select rev from arena_serial where k=1").toArray()[0].rev;
      if (!d) return { rev, challenge: r?.data.duelInvite?.to || 0 };
      const generation = movement.current(r.peer).generation;
      return { rev, generation, start: { t: "duel", op: "start", id: d.id, a: d.a, b: d.b, x: d.x, z: d.z, at: d.at, hp: d.hp, now } };
    },
    sweep(now) { sql.exec("delete from arena where until<=?", now); },
    deadline() { return sql.exec("select min(until) as due from arena").toArray()[0].due ?? Infinity; }
  };
}
