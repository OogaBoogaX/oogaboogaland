// Private placement ledger. The socket's home is stable across movement-owner changes.
// Every socket including a spectator or a returning traveller occupies one admission seat.
// A disappearing edge cannot pin a seat permanently. Never expose the lease key to a page.
import { LeaseClock } from "./lease-clock.js";
import { HOMES, MOST, SEATS, SOFT, homesOf, place } from "./partition-policy.js";
import { homeName, venueName } from "./socket-home.js";
import { randomToken } from "./crypto.js";

const LIFE = 45000, OPEN = 15000;
const valid = n => Number.isSafeInteger(n) && n > 0;
const no = code => ({ ok: false, code });

// The page in each home that could run the crew. A home reports again within three seconds, so when nothing is `stored`
// a new object only has to hear from them, and elects a host from the first report.
class Candidates {
  #sql;
  rows = new Map();
  constructor(sql, stored) {
    sql.exec(`create table if not exists hub_home (
      home integer primary key, id integer not null, roster text not null, viewers integer not null,
      crew integer not null, props integer not null, epoch text, until integer not null)`);
    if (!stored) return;
    this.#sql = sql;
    for (const row of sql.exec("select * from hub_home")) this.rows.set(row.home, row);
  }
  set(row) {
    this.rows.set(row.home, row);
    this.#sql?.exec("insert or replace into hub_home values (?,?,?,?,?,?,?,?)",
      row.home, row.id, row.roster, row.viewers, row.crew, row.props, row.epoch, row.until);
  }
  drop(gone) {
    for (const [home, row] of this.rows) if (gone(row)) {
      this.rows.delete(home);
      this.#sql?.exec("delete from hub_home where home=?", home);
    }
  }
  due() {
    let due = Infinity;
    for (const row of this.rows.values()) due = Math.min(due, row.until);
    return due;
  }
}

// Reviewed release profiles always supply a limit. The standalone staging
// campaigns predate profiles and exercise the full placement pool.
function siteLimit(env) {
  const n = env.SITE_PLAYER_LIMIT;
  if (n === undefined && env.ENVIRONMENT === "staging") return 1000;
  return typeof n === "string" && /^[1-9]\d{1,3}$/.test(n) && +n >= 32 && +n <= 1000 ? +n : 0;
}

export class SocketSeats {
  // A home beyond a lowered limit keeps its players and takes no more.
  constructor(storage, homeLimit = HOMES, ahead = 0, seats = SEATS) {
    this.homeLimit = Math.min(homeLimit, homesOf(seats));
    this.seats = seats;
    this.storage = storage;
    storage.sql.exec(`create table if not exists socket_home (
      id integer primary key, home integer not null, token text not null,
      login text not null, display text not null, until integer not null)`);
    storage.sql.exec(ahead ? "drop index if exists socket_deadline" : "create index if not exists socket_deadline on socket_home(until)");
    this.leases = new LeaseClock(storage.sql, "socket_home", "token", LIFE, ahead);
    // A pre-travel lease remains at its original numbered home until its
    // first successful handoff. No migration of a live connection is needed.
    const columns = storage.sql.exec("pragma table_info(socket_home)").toArray();
    if (!columns.some(c => c.name === "source")) storage.sql.exec("alter table socket_home add column source text");
    if (!columns.some(c => c.name === "revision")) storage.sql.exec("alter table socket_home add column revision integer not null default 0");
    if (!columns.some(c => c.name === "anchor")) storage.sql.exec("alter table socket_home add column anchor text");
    if (!columns.some(c => c.name === "connection")) storage.sql.exec("alter table socket_home add column connection integer not null default 0");
    this.hubs = new Candidates(storage.sql, !ahead);
    // Signs the notes of place-note.js. Every home reads the same one, since a player may come back to another.
    storage.sql.exec("create table if not exists place_key (k integer primary key, value text not null)");
  }

  sweep(now, book) {
    const sql = this.storage.sql;
    // Never make a previous socket's still-live movement visible under a new home.
    let changed = false;
    for (const id of this.leases.ended(now)) {
      if (sql.exec("delete from member where id=? returning id", id).toArray().length) changed = true;
      sql.exec("delete from socket_home where id=?", id);
    }
    if (changed) book.changed();
    this.hubs.drop(p => p.until <= now);
  }

  // Whether a call can end a membership: by leaving for a venue, by a revocation, or by the
  // sweep of a lapsed seat that every call starts with.
  ends(q, now) {
    return q.op === "socketRevoke" || q.op === "socketMove" && q.destination !== homeName(q.home) ||
      this.leases.due(now) <= now;
  }

  // The unexpired seat of an account, with its true deadline.
  seat(id, now) {
    const p = this.storage.sql.exec("select * from socket_home where id=?", id).toArray()[0];
    if (p) p.until = this.leases.until(p, now);
    return p?.until > now ? p : undefined;
  }

  // The same, for a caller that names its home, key and revision. A seat visiting a venue is not `here`.
  held(q, now, here) {
    const p = this.seat(q.id, now);
    return p && p.home === q.home && p.token === q.key && p.revision === (q.revision ?? 0) &&
      (!here || p.source === null || p.source === homeName(q.home)) ? p : undefined;
  }

  // One candidate per active socket home. Only the reporting home can
  // obtain or extend the host lease. Peers cannot renew an absent host.
  hub(q, now) {
    if (!valid(q.home) || q.home > HOMES) return no("home");
    if (!q.id) {
      this.hubs.drop(p => p.home === q.home);
      return { ok: true, id: 0 };
    }
    if (!valid(q.id) || typeof q.key !== "string" || typeof q.term !== "string" || typeof q.followsCrew !== "boolean" ||
        q.term.length !== 36 || typeof q.roster !== "string" ||
        q.roster && !/^[a-f0-9]{64}$/.test(q.roster) || !valid(q.viewers) || q.viewers > MOST ||
        ![q.crew, q.props].every(n => Number.isInteger(n) && n >= 0 && n <= q.viewers)) return no("candidate");
    const seat = this.held(q, now, true);
    if (!seat) return no("stale");
    const prior = [...this.hubs.rows.values()].find(p => p.epoch !== null);
    const epoch = prior && prior.home !== q.home ? null :
      prior?.id === q.id && prior.roster === q.roster && prior.epoch.startsWith(q.term) ?
        prior.epoch : q.term + crypto.randomUUID();
    const until = Math.min(now + 9000, seat.until);
    const crew = q.crew - (epoch && q.followsCrew ? 1 : 0);
    if (crew < 0) return no("candidate");
    this.hubs.set({ home: q.home, id: q.id, roster: q.roster, viewers: q.viewers, crew, props: q.props, epoch, until });
    const host = epoch ? { id: q.id, home: q.home, epoch, until, roster: q.roster } : prior;
    if (q.roster !== host.roster) return { ok: true, id: 0 };
    const homes = [...this.hubs.rows.values()].filter(p => p.roster === q.roster).sort((a, b) => a.home - b.home)
      .map(({ home, viewers, crew, props }) => ({ home, viewers, crew, props }));
    return { ok: true, id: host.id, home: host.home, epoch: host.epoch, until: host.until, homes };
  }

  command(q, book, now, env) {
    return this.storage.transactionSync(() => {
      const sql = this.storage.sql;
      this.sweep(now, book);
      if (q.op === "socketHub") return this.hub(q, now);
      if (q.op === "socketRenew") {
        if (!Array.isArray(q.seats) || q.seats.length > SEATS) return no("batch");
        const accepted = [], elsewhere = [];
        for (const s of q.seats) {
          if (!valid(s?.id) || !valid(s.home) || typeof s.key !== "string") continue;
          if (!this.held(s, now)) {
            if (this.seat(s.id, now)) elsewhere.push(s.id);
            continue;
          }
          this.leases.extend(s.id, now);
          accepted.push(s.id);
        }
        return { ok: true, accepted, elsewhere, expiresAt: now + LIFE };
      }
      if (q.op === "socketPlaceKey") {
        sql.exec("insert or ignore into place_key values (1,?)", randomToken());
        return { ok: true, value: sql.exec("select value from place_key").one().value };
      }
      if (q.op !== "socketCounts" && !valid(q.id)) return no("identity");
      // Save the departing island Room's accepted pose and fuel. A
      // delayed write cannot move a visitor after a subsequent crossing.
      if (q.op === "socketAnchor" || q.op === "socketHqExit") {
        const name = homeName(q.home), a = q.anchor;
        if (!name || typeof q.key !== "string" || !Number.isSafeInteger(q.revision) ||
            !Array.isArray(a) || a.length !== 4 && a.length !== 7 || !a.every(Number.isFinite) ||
            a.length === 7 && (a[4] < 0 || a[4] > 1 || a[5] !== 0 && a[5] !== 1 || !Number.isSafeInteger(a[6]) || a[6] < 0) ||
            Math.abs(a[0]) > 360 || Math.abs(a[2]) > 360 || a[1] < -130 || a[1] > 100 || Math.abs(a[3]) > 3.142) return no("anchor");
        let source = name, kept = a.length === 4 ? [1, 0, 0] : a.slice(4);
        if (q.op === "socketHqExit") {
          // HQ returns only a public pose. The old home still owns fuel
          // and travel limits, even if the other mouth was used.
          source = "island-hq";
          const row = sql.exec("select anchor from socket_home where id=? and home=? and token=? and revision=? and source=?",
            q.id, q.home, q.key, q.revision, source).toArray()[0];
          if (!row || a.length !== 4) return no("stale");
          const old = row.anchor && JSON.parse(row.anchor);
          if (old?.length >= 7) kept = old.slice(4, 7);
        }
        // Keep the save time for comparing reconnect notes. A window flight
        // started earlier, at the last body sample on the HQ socket.
        const anchor = [a[0], a[1], a[2], a[3], ...kept, now];
        if (q.op === "socketHqExit" && a[1] < -1 && Number.isSafeInteger(q.poseAt)) anchor.push(Math.min(now, q.poseAt));
        const saved = sql.exec("update socket_home set anchor=? where id=? and home=? and token=? and revision=? and (source is null or source=?) returning id",
          JSON.stringify(anchor), q.id, q.home, q.key, q.revision, source).toArray();
        return saved.length ? { ok: true } : no("stale");
      }
      if (q.op === "socketVerify" || q.op === "socketMove") {
        if (!homeName(q.home) || typeof q.key !== "string") return no("stale");
        const row = sql.exec("select source,revision,anchor,connection from socket_home where id=? and home=? and token=?",
          q.id, q.home, q.key).toArray()[0];
        if (!row) return no("stale");
        let source = row.source || homeName(q.home), revision = row.revision;
        // Count the account's connections, so the latest can be told from one that a replaced home still holds.
        const connection = row.connection + (q.connecting ? 1 : 0);
        if (q.op === "socketMove") {
          if (source !== q.source || revision !== q.revision ||
              q.destination !== homeName(q.home) && !venueName(q.destination)) return no("stale");
          source = q.destination;
          revision++;
          if (source !== homeName(q.home)) {
            this.hubs.drop(p => p.id === q.id);
            if (sql.exec("delete from member where id=? returning id", q.id).toArray().length) book.changed();
            sql.exec("delete from repair where id=?", q.id);
          }
        }
        sql.exec("update socket_home set until=?,source=?,revision=?,connection=? where id=?", now + LIFE, source, revision, connection, q.id);
        this.leases.wrote(q.id, q.key, now + LIFE);
        if (q.op === "socketMove" && source === homeName(q.home) && row.anchor)
          return { ok: true, source, revision, expiresAt: now + LIFE, anchor: JSON.parse(row.anchor) };
        return { ok: true, source, revision, connection, expiresAt: now + LIFE };
      }
      if (q.op === "socketRevoke" || q.op === "socketRename") {
        if (q.op === "socketRename" && (typeof q.display !== "string" || q.display.length > 128)) return no("identity");
        const row = q.op === "socketRevoke" ?
          sql.exec("delete from socket_home where id=? returning home", q.id).toArray()[0] :
          sql.exec("update socket_home set display=? where id=? returning home", q.display, q.id).toArray()[0];
        if (!row) return no("stale");
        if (q.op === "socketRevoke") {
          this.hubs.drop(p => p.id === q.id);
          sql.exec("delete from member where id=?", q.id);
          sql.exec("delete from repair where id=?", q.id);
        }
        book.changed();
        return { ok: true, home: row.home };
      }
      if (q.op === "socketLookup" || q.op === "socketRoute") {
        const old = sql.exec("select * from socket_home where id=?", q.id).toArray()[0];
        if (q.op === "socketLookup") return old ? { ok: true, home: old.home, source: old.source || homeName(old.home) } : no("stale");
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

      const pool = Array.from({ length: HOMES }, (_, i) => ({ owner: i + 1, seats: 0 }));
      let total = 0;
      for (const r of sql.exec("select home,count(*) as n from socket_home group by home")) {
        pool[r.home - 1].seats = r.n;
        total += r.n;
      }
      if (q.op === "socketCounts") return { ok: true, total, homes: pool.map(p => ({ home: p.owner, seats: p.seats })) };
      // Count pending, held and away accounts in the same transaction as
      // insertion. A reconnect or return has already reused its original row.
      if (total >= siteLimit(env)) return no("full");
      const loads = book.balance.loads(now);
      const candidates = pool.filter(p => p.owner <= this.homeLimit && loads.get(p.owner)?.decision !== "divert");
      const open = candidates.filter(p => p.owner <= 2 || p.seats);
      const spare = candidates.find(p => !p.seats);
      const home = spare && !open.some(p => p.seats < SOFT * this.seats / SEATS) ? spare.owner : place(open, {}, this.seats);
      if (!home) return no("full");
      const key = crypto.randomUUID();
      sql.exec("insert into socket_home(id,home,token,login,display,until) values (?,?,?,?,?,?)", q.id, home, key, q.login, q.display, now + OPEN);
      this.leases.wrote(q.id, key, now + OPEN);
      return { ok: true, home, key };
    });
  }
}
