// The true deadlines of leases that renew: an island membership or a connection seat (#1485). They live in
// memory. The stored deadline runs `ahead` of them, so a renewal writes only when its answer would promise more
// than the row holds. A new object may give a lease more time than its holder was promised, never less.
// With `ahead` at 0 every renewal is written and a restart changes nothing.
const LIMIT = 300000;
// Clock difference between two machines, and an answer a replaced object is still finishing.
const MARGIN = 5000;

/** How far ahead of a renewal to store its deadline, in milliseconds: LEASE_AHEAD_MS, or 0. */
export const leaseAhead = env => /^\d{1,6}$/.test(env.LEASE_AHEAD_MS ?? "") ? Math.min(LIMIT, +env.LEASE_AHEAD_MS) : 0;

export class LeaseClock {
  #sql; #table; #key; #life; #ahead; #exact;
  // By account: the row's key and stored deadline when it was read, and the deadline promised since.
  #leases = new Map();
  // No lease ends before this. 0 until the table has been read once.
  #first = 0;

  // `key` is the column that changes with the holder. `exact` names a row whose stored deadline is the true one.
  constructor(sql, table, key, life, ahead, exact = () => false) {
    this.#sql = sql;
    this.#table = table;
    this.#key = key;
    this.#life = life;
    this.#ahead = ahead;
    this.#exact = exact;
  }

  // The true deadline of a row just read. An entry counts only while the row still holds what it was made from.
  // A restart, a rollback or another write leaves none, and then nobody was promised more than one life from now.
  // Never count that from the object's start: a rollback much later would end a lease that is being renewed.
  until(row, now) {
    let lease = this.#leases.get(row.id);
    if (!lease || lease.key !== row[this.#key] || lease.stored !== row.until) {
      lease = this.wrote(row.id, row[this.#key], row.until);
      if (!this.#exact(row)) lease.until = Math.min(row.until, now + this.#life + MARGIN);
      this.#first = Math.min(this.#first, lease.until);
    }
    return lease.until;
  }

  // The caller has just stored this deadline itself, so it is the true one.
  wrote(id, key, until) {
    const lease = { key, stored: until, until };
    this.#leases.set(id, lease);
    this.#first = Math.min(this.#first, until);
    return lease;
  }

  // One more life from now. The same command has just read this row through until().
  extend(id, now) {
    const lease = this.#leases.get(id);
    lease.until = now + this.#life;
    if (lease.until <= lease.stored) return;
    lease.stored = now + Math.max(this.#life, this.#ahead);
    this.#sql.exec(`update ${this.#table} set until=? where id=?`, lease.stored, id);
  }

  // The accounts whose leases have ended. The caller deletes their rows, and a rollback finds them here again.
  ended(now) {
    if (now < this.#first) return [];
    const ended = [], leases = new Map();
    this.#first = Infinity;
    for (const row of this.#sql.exec(`select * from ${this.#table}`)) {
      const until = this.until(row, now);
      leases.set(row.id, this.#leases.get(row.id));
      this.#first = Math.min(this.#first, until);
      if (until <= now) ended.push(row.id);
    }
    this.#leases = leases;
    return ended;
  }

  // When the next lease ends, for the alarm.
  due(now) {
    this.ended(now);
    return this.#first;
  }

  // Store the true deadlines, for an object about to lose its memory.
  settle(now) {
    for (const row of this.#sql.exec(`select * from ${this.#table}`).toArray()) {
      const until = this.until(row, now);
      if (until >= row.until) continue;
      this.#sql.exec(`update ${this.#table} set until=? where id=?`, until, row.id);
      this.#leases.get(row.id).stored = until;
    }
  }
}
