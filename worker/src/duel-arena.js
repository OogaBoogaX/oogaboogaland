// Only the composed staging directory constructs this host. The Rooms have already
// checked mutual visibility and blocks. Recheck BOTH movement leases in the same
// transaction as the duel. No remote reads, timers or per-pose traffic in that lock.
import { duel } from "./duel.js";
import { contact, PLAY_BODY } from "./interaction-book.js";
import { rockClear } from "./duel-sight.js";
const R = globalThis.BL.duelRules;
const fail = code => ({ ok: false, code });
const active = (m, p, now) => m && m.id === p.id && m.session === p.session && m.owner === p.owner &&
  m.generation === p.generation && m.state === "active" && !m.awaiting && m.expiresAt > now &&
  m.zone === "outside" && m.body === p.body && !m.body.startsWith("gorilla:") &&
  [p.x, p.y, p.z].every(Number.isFinite) && Number.isSafeInteger(p.at) && p.at <= now && now - p.at <= 500;

// Server shots are instantaneous. A peer lookup can finish after another
// pose arrives. Interpolate only the overlap with the trusted sample pair,
// never the distance along the ray or a path through solid cover.
function targetAt(b, at) {
  const prev = b.before;
  if (!prev || !(prev.at < prev.end && prev.end <= b.at && at < prev.end) ||
      !rockClear(prev.x, prev.y + 1, prev.z, b.x, b.y + 1, b.z)) return b;
  const t = Math.max(0, (at - prev.at) / (prev.end - prev.at));
  return { x: prev.x + (b.x - prev.x) * t, y: prev.y + (b.y - prev.y) * t, z: prev.z + (b.z - prev.z) * t };
}

export function duelArena(storage, movement, authority = false) {
  const sql = storage.sql;
  sql.exec(`create table if not exists arena (
    id integer primary key, session text not null, peer integer not null, other text not null,
    until integer not null, rev integer not null, data text not null)`);
  sql.exec("create index if not exists arena_expiry on arena(until)");
  sql.exec("create table if not exists arena_serial (k integer primary key, rev integer not null)");
  sql.exec("insert or ignore into arena_serial values(1,0)");
  // Reserve a terminal receipt for each accepted pair. One result survives
  // either participant acknowledging independently and the writer waking.
  sql.exec(`create table if not exists arena_result (
    duel integer primary key, a integer not null, b integer not null, sa text, sb text,
    until integer not null, frame text)`);
  sql.exec("create index if not exists arena_result_a on arena_result(a,sa)");
  sql.exec("create index if not exists arena_result_b on arena_result(b,sb)");
  sql.exec("create index if not exists arena_result_due on arena_result(until)");
  const row = id => sql.exec("select * from arena where id=?", id).toArray()[0];
  const finish = (end, now) => {
    sql.exec("update arena_result set frame=?,until=? where duel=? and frame is null",
      JSON.stringify(end), now + 30000, end.id);
  };
  // Sweep before the replacement snapshot so a departure or expired countdown
  // has a definite result even when nobody sends a final hit.
  function stage(now) {
    const pairs = [];
    for (const r of sql.exec("select * from arena_result where frame is null").toArray()) {
      const a = movement.current(r.a), b = movement.current(r.b);
      const left = a?.session !== r.sa || a.expiresAt <= now;
      const right = b?.session !== r.sb || b.expiresAt <= now;
      if (left || right || r.until <= now) {
        const winner = left === right || r.until <= now ? 0 : left ? r.b : r.a;
        finish({ t: "duel", op: "end", id: r.duel, winner, loser: !winner ? 0 : left ? r.a : r.b,
          reason: winner ? "left" : "draw" }, now);
        sql.exec("delete from arena where id in (?,?) and json_extract(data,'$.duelRec.id')=?", r.a, r.b, r.duel);
        sql.exec("update arena_serial set rev=rev+1 where k=1");
        continue;
      }
      if (a.state !== "active" || b.state !== "active" || a.awaiting || b.awaiting) continue;
      const d = JSON.parse(row(r.a).data).duelRec;
      pairs.push({ id: d.id, a: d.a, b: d.b, ga: a.generation, gb: b.generation, x: d.x, z: d.z, at: d.at, hp: d.hp });
    }
    const ended = sql.exec("select frame from arena_result where frame is not null and until>?", now + 20000)
      .toArray().map(r => JSON.parse(r.frame));
    return { pairs, ended };
  }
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
    if (message.op === "hit" && !a.canHit) return fail("motion");
    if (message.op === "hit" && authority && (q.admitted !== true || !Number.isFinite(a.yaw))) return fail("authority");
    let melee = ar?.data.melee || 0;
    if (message.op === "hit" && (message.kind === "head" || message.kind === "shot")) {
      const path = q.shot?.path, claimed = q.shot?.claimed;
      if (!Array.isArray(path) || path.length !== 6 || !path.every(Number.isFinite) ||
          !Number.isSafeInteger(claimed) || claimed < fighting.at || claimed > a.at || a.at - claimed > 250)
        return fail("projectile");
      const from = { x: path[0], y: path[1], z: path[2] }, to = { x: path[3], y: path[4], z: path[5] };
      if (authority) {
        const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
        const horizontal = Math.hypot(dx, dz);
        if (from.x !== a.x || from.y !== a.y + 1 || from.z !== a.z || horizontal < .001 ||
            Math.hypot(horizontal, dy) > 120.000001 || Math.abs(Math.atan2(dy, horizontal)) > 1.400001 ||
            dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) < horizontal * .999999) return fail("aim");
      }
      if (Math.hypot(from.x - a.x, from.y - a.y, from.z - a.z) > 3) return fail("muzzle");
      const target = authority ? targetAt(b, claimed) : b;
      const before = authority ? target : b.before || b, t = contact(from, to, before, target);
      if (t === null) return fail("miss");
      // Test up to first contact only. A wall beyond the target is harmless.
      if (!rockClear(a.x, a.y + 1, a.z, from.x, from.y, from.z) ||
          !rockClear(from.x, from.y, from.z, from.x + (to.x - from.x) * t,
            from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t)) return fail("rock");
      const height = from.y + (to.y - from.y) * t - (before.y + (target.y - before.y) * t);
      if (authority) message.kind = height > PLAY_BODY.height * .78 ? "head" : "shot";
      else if (message.kind === "head" && height <= PLAY_BODY.height * .78) message.kind = "shot";
    } else if (message.op === "hit") {
      const target = authority ? targetAt(b, a.at) : b;
      if (Math.hypot(a.x - target.x, a.z - target.z) > 3.2 || Math.abs(a.y - target.y) > 1.8 ||
          !rockClear(a.x, a.y + 1, a.z, target.x, target.y + 1, target.z)) return fail("reach");
      const bash = message.kind === "bash";
      if (authority && (target.x - a.x) * Math.sin(a.yaw) + (target.z - a.z) * Math.cos(a.yaw) <= 0) return fail("aim");
      if (a.at - melee < (bash ? 280 : 140)) return fail("recovery");
      if (!bash || authority) {
        const { at, wind } = q.swing || {};
        if (!Number.isSafeInteger(at) || at < fighting.at || at > a.at || a.at - at > 250) return fail("swing");
        // crew.js reaches half charge after the 240 ms delay + 500 ms.
        if (message.kind === "charged" && (!Number.isSafeInteger(wind) || wind < fighting.at - R.COUNTDOWN_MS ||
            wind < melee || at - wind < 740)) message.kind = "swing";
      }
      melee = a.at;
    }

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
    if (!fighting && p.duelRec) {
      if (sql.exec("select count(*) as n from arena_result").toArray()[0].n >= 1024) return fail("busy");
      const d = p.duelRec;
      sql.exec("insert into arena_result values(?,?,?,?,?,?,null)", d.id, d.a, d.b,
        a.id === d.a ? a.session : b.session, a.id === d.b ? a.session : b.session, d.at + R.MAX_MS);
    }
    const end = frames[0].find(m => m.op === "end");
    if (end) finish(end, now);
    sql.exec("update arena_serial set rev=? where k=1", serial);
    function save(who, source, target, prior) {
      const d = who.duelRec, inv = who.duelInvite;
      if (!d && !inv) {
        sql.exec("delete from arena where id=?", who.id);
        return;
      }
      if (inv && inv.to !== target.id) return; // unrelated outgoing challenge
      const data = JSON.stringify({ duelRec: d, duelInvite: inv, duelControl: who.duelControl,
        melee: who === p ? melee : prior?.data.melee || 0,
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
    stage(now) { return storage.transactionSync(() => stage(now)); },
    acknowledge(p, ids) {
      if (!Array.isArray(ids) || !ids.length || ids.length > 32 || !ids.every(Number.isSafeInteger)) return;
      const slots = ids.map(() => "?").join(",");
      for (const side of ["a", "b"])
        sql.exec(`update arena_result set s${side}=null where ${side}=? and s${side}=? and frame is not null and duel in (${slots})`,
          p.id, p.session, ...ids);
    },
    resume(p, now) {
      const r = read(p, now), d = r?.data.duelRec;
      const rev = sql.exec("select rev from arena_serial where k=1").toArray()[0].rev;
      const results = sql.exec(`select frame from arena_result where until>? and frame is not null
        and ((a=? and sa=?) or (b=? and sb=?)) order by duel limit 32`, now, p.id, p.session, p.id, p.session)
        .toArray().map(r => JSON.parse(r.frame));
      if (!d) return { rev, results, challenge: r?.data.duelInvite?.to || 0 };
      const generation = movement.current(r.peer).generation;
      return { rev, results, generation, outside: !!d.out[d.a === p.id ? 0 : 1],
        start: { t: "duel", op: "start", id: d.id, a: d.a, b: d.b, x: d.x, z: d.z, at: d.at, hp: d.hp, now } };
    },
    sweep(now) {
      storage.transactionSync(() => {
        stage(now);
        sql.exec("delete from arena where until<=?", now);
        sql.exec("delete from arena_result where until<=?", now);
      });
    },
    deadline() {
      return sql.exec(`select min(due) as due from (select min(until) as due from arena
        union all select min(until) from arena_result)`).toArray()[0].due ?? Infinity;
    }
  };
}
