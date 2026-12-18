// Private placement ledger. The socket's home is stable across movement-owner changes.
// Every socket including a spectator or a returning traveller occupies one admission seat.
// A disappearing edge cannot pin a seat permanently. Never expose the lease key to a page.
import { OWNERS, SEATS, SOFT, place } from "./partition-policy.js";

const LIFE = 45000, OPEN = 15000;
const valid = n => Number.isSafeInteger(n) && n > 0;
const no = code => ({ ok: false, code });

export class SocketSeats {
  constructor(storage) {
    this.storage = storage;
    storage.sql.exec(`create table if not exists socket_home (
      id integer primary key, home integer not null, token text not null,
      login text not null, display text not null, until integer not null)`);
    storage.sql.exec("create index if not exists socket_deadline on socket_home(until)");
  }

  sweep(now, book) {
    const sql = this.storage.sql;
    // Never make a previous socket's still-live movement visible under a new home.
    if (sql.exec(`delete from member where id in (select id from socket_home where until<=?)
        returning id`, now).toArray().length) book.changed();
    sql.exec("delete from socket_home where until<=?", now);
  }

  command(q, book, now) {
    return this.storage.transactionSync(() => {
      const sql = this.storage.sql;
      this.sweep(now, book);
      if (q.op === "socketRenew") {
        if (!Array.isArray(q.seats) || q.seats.length > SEATS) return no("batch");
        const accepted = [];
        for (const s of q.seats) {
          if (!valid(s?.id) || !valid(s.home) || typeof s.key !== "string") continue;
          const rows = sql.exec("update socket_home set until=? where id=? and home=? and token=? returning id",
            now + LIFE, s.id, s.home, s.key).toArray();
          if (rows.length) accepted.push(s.id);
        }
        return { ok: true, accepted, expiresAt: now + LIFE };
      }
      if (q.op !== "socketCounts" && !valid(q.id)) return no("identity");
      if (q.op === "socketRevoke" || q.op === "socketRename") {
        if (q.op === "socketRename" && (typeof q.display !== "string" || q.display.length > 128)) return no("identity");
        const row = q.op === "socketRevoke" ?
          sql.exec("delete from socket_home where id=? returning home", q.id).toArray()[0] :
          sql.exec("update socket_home set display=? where id=? returning home", q.display, q.id).toArray()[0];
        if (!row) return no("stale");
        if (q.op === "socketRevoke") {
          sql.exec("delete from member where id=?", q.id);
          sql.exec("delete from repair where id=?", q.id);
        }
        book.changed();
        return { ok: true, home: row.home };
      }
      if (q.op === "socketLookup" || q.op === "socketRoute") {
        const old = sql.exec("select * from socket_home where id=?", q.id).toArray()[0];
        if (q.op === "socketLookup") return old ? { ok: true, home: old.home } : no("stale");
        if (typeof q.login !== "string" || !q.login.length || q.login.length > 64 ||
            typeof q.display !== "string" || q.display.length > 128) return no("identity");
        if (old) {
          if (old.login !== q.login || old.display !== q.display) {
            sql.exec("update socket_home set login=?,display=? where id=?", q.login, q.display, q.id);
            book.changed();
          }
          return { ok: true, home: old.home, key: old.token };
        }
        if (q.drain || !book.balance) return no("drain");
      } else if (q.op !== "socketCounts") return no("operation");

      const pool = Array.from({ length: OWNERS }, (_, i) => ({ owner: i + 1, seats: 0 }));
      let total = 0;
      for (const r of sql.exec("select home,count(*) as n from socket_home group by home")) {
        pool[r.home - 1].seats = r.n;
        total += r.n;
      }
      if (q.op === "socketCounts") return { ok: true, total, homes: pool.map(p => ({ home: p.owner, seats: p.seats })) };
      if (total >= 1000) return no("full");
      const loads = book.balance.loads(now);
      const candidates = pool.filter(p => loads.get(p.owner)?.decision !== "divert");
      const open = candidates.filter(p => p.owner <= 2 || p.seats);
      const spare = candidates.find(p => !p.seats);
      const home = spare && !open.some(p => p.seats < SOFT) ? spare.owner : place(open);
      if (!home) return no("full");
      const key = crypto.randomUUID();
      sql.exec("insert into socket_home values (?,?,?,?,?,?)", q.id, home, key, q.login, q.display, now + OPEN);
      return { ok: true, home, key };
    });
  }
}
