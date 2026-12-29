// Staging only. Evaluate trusted resource samples against actual reserved seats. A new owner is
// just an unused slot in the directory until a real admission or a committed move needs its DO.
import { SEATS, SOFT, CALM, advice, ownersFor, pressure, place } from "./partition-policy.js";

export class Balance {
  // With `keep` the readings stay in memory, since each heartbeat replaces one. A new object has none, so it waits out
  // the full span of pressure or quiet again before it advises a move. When an owner last changed is always stored.
  constructor(sql, target, limit, keep = false, seats = SEATS) {
    this.sql = sql;
    this.homeSeats = seats;
    this.target = target;
    this.limit = limit;
    this.kept = keep ? new Map() : null;
    sql.exec("create table if not exists pressure (owner integer primary key, sample text, changed integer not null default 0)");
    sql.exec("create table if not exists totals (id integer primary key, moves integer, overflows integer)");
    sql.exec("insert or ignore into totals values (1,0,0)");
    sql.exec("create table if not exists opening (k integer primary key, owner integer, started integer, arrivals integer)");
  }

  loads(now) {
    const readings = new Map();
    const read = (owner, load, changed) => {
      if (owner <= this.limit) readings.set(owner, { load, decision: advice(load, null, now, changed), changed });
    };
    if (this.kept) for (const [owner, load] of this.kept) read(owner, load, 0);
    for (const row of this.sql.exec("select * from pressure"))
      read(row.owner, this.kept ? this.kept.get(row.owner) ?? null : JSON.parse(row.sample), row.changed);
    return readings;
  }

  summary(now, repairs) {
    const owners = [];
    for (const [owner, { load, decision }] of this.loads(now)) if (load)
      owners.push({ owner, at: load.at, peak: load.peak, occupancyOnly: !!load.occupancyOnly, decision });
    const { moves, overflows } = this.sql.exec("select moves,overflows from totals").one();
    return { enabled: true, limit: this.limit, target: this.target, repairs, moves, overflows, owners };
  }

  // Admit on measured occupancy without waiting for telemetry. Never route into sustained overload.
  admit(pool, hints, now) {
    if (pool.reduce((n, p) => n + p.seats, 0) >= 1000) return 0;
    const loads = this.loads(now);
    // A first claim takes its home's own owner, then the home's others. None is filled into the
    // split band: occupancy would unpack it again, one player to a new owner at a time. A party, a prior
    // owner, and a claim whose home's owners are full, diverted or beyond the pool use the shared pool below.
    if (hints.near && !hints.party && !hints.last) for (const id of ownersFor(hints.near, this.homeSeats)) {
      const p = id <= this.target ? pool[id - 1] : null;
      if (!p || p.seats >= CALM || loads.get(id)?.decision === "divert") continue;
      if (!p.seats && id > 2) this.sql.exec("update totals set overflows=overflows+1 where id=1");
      return id;
    }
    const open = [], spare = [];
    for (const p of pool) {
      if (p.owner > this.target || loads.get(p.owner)?.decision === "divert") continue;
      if (p.seats || p.owner <= 2) open.push(p);
      else spare.push(p);
    }
    if (spare.length && !open.some(p => p.seats < SOFT)) {
      this.sql.exec("update totals set overflows=overflows+1 where id=1");
      return spare[0].owner;
    }
    return place(open, hints);
  }

  // One sample can move at most one eligible actor. Never use a reported seat count, accept
  // a caller's destination, or infer that a stale sample means a busy target is safe.
  sample(pool, owner, reading, now, home) {
    const from = pool.find(p => p.owner === owner);
    if (!from || !from.active) return null;
    const loads = this.loads(now), prev = loads.get(owner);
    // Several homes may renew the same owner. Never overwrite a current
    // resource sample with the fallback from a different socket home.
    const occupancyOnly = !reading;
    if (occupancyOnly && prev?.load && now - prev.load.at <= (prev.load.occupancyOnly ? 1000 : 5000)) return null;
    const load = pressure(prev?.load, { ...(reading || { at: now }), seats: from.seats }, now, occupancyOnly);
    if (!load) return null;
    if (this.kept) this.kept.set(owner, load);
    else this.sql.exec(`insert into pressure(owner,sample) values (?,?)
      on conflict(owner) do update set sample=excluded.sample`, owner, JSON.stringify(load));
    const changed = prev?.changed ?? 0;
    const action = advice(load, null, now, changed);
    if (now - changed < 30000) return { decision: action };
    const split = action === "split" || action === "divert";
    // Concurrent occupancy splits can share a newly opened owner. Limit
    // this to one sample window and eight admissions. A telemetry sample,
    // unrelated admission or missed move ends the exception immediately.
    if (split && occupancyOnly) {
      const opening = this.sql.exec("select * from opening where k=1").toArray()[0];
      if (opening && now >= opening.started && now - opening.started < 5000 && opening.arrivals < 8) {
        const to = pool.find(p => p.owner === opening.owner);
        const dest = loads.get(opening.owner);
        if (to && to.owner <= this.target && to.owner !== owner && to.active === opening.arrivals && to.seats === to.active &&
            !dest?.load && to.seats + 2 < from.seats)
          return { decision: action, destination: to.owner, opening: opening.started };
      }
    }
    // A split tries the owners its mover's home keeps to before the rest, under the same rules: any
    // other owner would be one more input stream for that home. home() is asked only here.
    const h = split && home ? home() : 0;
    for (const to of h ? [...ownersFor(h, this.homeSeats).map(n => pool[n - 1]), ...pool].filter(Boolean) : pool) {
      if (to.owner === owner || to.owner > this.target || to.seats >= SOFT) continue;
      const dest = loads.get(to.owner);
      if (dest && now - dest.changed < 30000) continue;
      if (split) {
        if (to.seats && (!dest || dest.decision === "unknown" || dest.load.occupancyOnly || dest.load.peak >= 0.7 ||
            to.seats + 2 >= from.seats)) continue;
        if (!to.seats && from.active <= 1) continue;
        return { decision: action, destination: to.owner, opening: occupancyOnly && !to.seats ? now : null };
      }
      if (owner > 2 && to.owner < owner && to.seats && dest && to.seats + from.seats < SEATS &&
          advice(load, dest.load, now, changed) === "merge") return { decision: "merge", destination: to.owner };
    }
    return { decision: action };
  }

  moved(source, destination, now, opening) {
    if (opening != null) this.sql.exec(`insert into opening values(1,?,?,1) on conflict(k) do update set
      arrivals=case when owner=excluded.owner and started=excluded.started then arrivals+1 else 1 end,
      owner=excluded.owner, started=excluded.started`, destination, opening);
    for (const n of [source, destination]) {
      this.kept?.delete(n);
      this.sql.exec(`insert into pressure(owner,changed) values(?,?)
        on conflict(owner) do update set changed=excluded.changed, sample=null`, n, now);
    }
    this.sql.exec("update totals set moves=moves+1 where id=1");
  }
}
