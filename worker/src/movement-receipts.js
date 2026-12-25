// Private control RPCs only. Remember the exact result, including a refusal, until
// the caller's two seconds end. Persist only a time fence. After a restart refuse
// any request that could already have changed this object, even with no reply.
export class MovementReceipts {
  #answers = new Map();
  #prior;
  #through;

  run(sql, request, body, apply) {
    const { id, until } = request, now = Date.now();
    if (typeof id !== "string" || id.length !== 36 || !Number.isSafeInteger(until) ||
        until <= now || until > now + 2500) throw new Error("Movement service timeout");
    if (this.#prior === undefined) {
      sql.exec("create table if not exists control_fence (k integer primary key, until integer)");
      this.#prior = this.#through = sql.exec("select until from control_fence where k=1").toArray()[0]?.until ?? 0;
    }
    if (until <= this.#prior) throw new Error("Lost movement receipt");
    const found = this.#answers.get(id);
    if (found) {
      if (found.until !== until || JSON.stringify(body) !== JSON.stringify(found.body))
        throw new Error("Changed movement request");
      return found.reply;
    }
    // Bound even a burst of individual admissions from all 32 homes. Keep the
    // original data only in memory and never evict an unexpired receipt.
    for (const [key, row] of this.#answers) if (row.until <= now) this.#answers.delete(key);
    if (this.#answers.size >= 2048) throw new Error("Movement receipt capacity");
    if (until > this.#through) {
      sql.exec("insert or replace into control_fence values(1,?)", until);
      this.#through = until;
    }
    const reply = Promise.resolve().then(apply);
    this.#answers.set(id, { until, body, reply });
    return reply;
  }
}
