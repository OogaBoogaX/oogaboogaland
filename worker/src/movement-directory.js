// Private staging service (#1485). All trusted callers share one authority, including for two identical
// coordinate ranges. There is no public upgrade, socket, login or caller-chosen object name here.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { MovementBook } from "./movement-book.js";
import { enabled, ownerName } from "./movement-owner.js";
export { MovementOwner } from "./movement-owner.js";

const NAME = "outside-v1";
const disabled = () => ({ ok: false, code: "disabled" });
const recover = () => ({ ok: false, code: "recover" });

export class MovementControl extends WorkerEntrypoint {
  command(request) {
    if (!enabled(this.env) || !this.env.MOVEMENT) return disabled();
    return this.env.MOVEMENT.getByName(NAME).command(request);
  }

  input(owner, moves) {
    if (!enabled(this.env) || !this.env.MOVEMENT_OWNERS || (owner !== 1 && owner !== 2)) return disabled();
    return this.env.MOVEMENT_OWNERS.getByName(ownerName(owner)).input(owner, moves);
  }

  baseline(owner) {
    if (!enabled(this.env) || !this.env.MOVEMENT_OWNERS || (owner !== 1 && owner !== 2)) return disabled();
    return this.env.MOVEMENT_OWNERS.getByName(ownerName(owner)).baseline(owner);
  }
}

export class MovementDirectory extends DurableObject {
  #book;
  #scheduled = 0;

  async command(request) {
    if (!enabled(this.env) || this.ctx.id.name !== NAME) return disabled();
    this.#book ||= new MovementBook(this.ctx.storage);
    if (!this.env.MOVEMENT_OWNERS) return this.#local(request);
    // Serialize low-frequency control transitions, never the pose stream. Owner RPCs do
    // not call back into the directory. On an uncertain reply recover from SQLite.
    return this.ctx.blockConcurrencyWhile(async () => {
      try { return await this.#route(request); }
      catch { return recover(); }
      finally { await this.#schedule(); }
    });
  }

  async #local(q) {
    const answer = this.#book.command(q, Date.now());
    await this.#schedule();
    return answer;
  }

  #owner(n) { return this.env.MOVEMENT_OWNERS.getByName(ownerName(n)); }

  async #install(a, session) {
    if (!a.ok || a.state !== "active") return a;
    const owner = this.#owner(a.owner);
    if (!await owner.install({ ...a, session })) return recover();
    if (!a.awaiting) return a;
    const confirmed = this.#book.command({ ...a, session, op: "confirm", transfer: a.committed }, Date.now());
    if (!confirmed.ok || !await owner.install({ ...confirmed, session })) return recover();
    return { ...confirmed, committed: a.committed };
  }

  async #route(q) {
    const issue = request => this.#book.command(request, Date.now());
    if (q?.op === "counts" || q?.op === "snapshot" || q?.op === "read") return issue(q);
    if (q?.op === "renew") {
      const answer = issue(q);
      if (!answer.ok || !answer.accepted.length) return answer;
      const rows = answer.accepted.map(id => this.#book.row(id));
      answer.accepted = await this.#owner(q.owner).extend(q.owner,
        rows.map(p => ({ id: p.id, generation: p.generation, session: p.session })), answer.expiresAt);
      return answer;
    }
    if (!Number.isSafeInteger(q?.id) || q.id <= 0 || typeof q.session !== "string") return { ok: false, code: "identity" };
    const prior = this.#book.row(q.id);
    if (q.op === "admit") {
      if (prior && q.replace === prior.generation && prior.session !== q.session && prior.until > Date.now()) {
        await this.#owner(prior.owner).freeze(prior);
        const result = issue(q);
        if (!result.ok) await this.#install(issue({ op: "read", id: prior.id, session: prior.session }), prior.session);
        return this.#install(result, q.session);
      }
      return this.#install(issue(q), q.session);
    }
    if (q.op === "resume") return this.#install(issue(q), q.session);
    const a = issue({ ...q, op: "read" });
    if (!a.ok) return a;
    if (q.op === "recover" || q.op === "move" && a.committed && a.committed === q.transfer) {
      if (a.pending) issue({ ...a, ...a.pending, session: q.session, op: "cancel" });
      return this.#install(issue({ ...q, op: "read" }), q.session);
    }
    if (a.generation !== q.generation || a.owner !== q.owner) return { ok: false, code: "stale" };
    const source = this.#owner(a.owner);
    if (["hold", "travel", "release"].includes(q.op)) {
      await source.freeze(q);
      const result = issue(q);
      if (result.ok) await source.retire(q);
      return result;
    }
    if (q.op !== "move") return { ok: false, code: "operation" };
    const reserved = issue({ ...q, op: "reserve" });
    if (!reserved.ok) return reserved;
    const prepared = issue({ ...q, op: "prepare", ticket: reserved.ticket });
    if (!prepared.ok) return recover();
    const last = await source.freeze(q);
    const result = last && issue({ ...q, op: "commit", ready: prepared.ready, ...last, action: a.action });
    if (!result?.ok) {
      issue({ ...q, op: "cancel" });
      const restored = await this.#install(issue({ ...q, op: "read" }), q.session);
      return restored.ok ? result || { ok: false, code: "no-pose" } : recover();
    }
    const installed = await this.#install(result, q.session);
    await source.retire(q);
    return installed;
  }

  // A disable still permits cleanup. Each read enforces expiry even when delivery of an alarm was delayed.
  async alarm() {
    this.#scheduled = 0;
    this.#book ||= new MovementBook(this.ctx.storage);
    this.#book.sweep(Date.now());
    await this.#schedule();
  }

  async #schedule() {
    const storage = this.ctx.storage;
    const due = storage.sql.exec(`select min(t) as due from
      (select min(until) as t from member union all select min(deadline) as t from member)`).one().due;
    if (!due || this.#scheduled && this.#scheduled <= due) return;
    this.#scheduled = due;
    try { await storage.setAlarm(due); }
    catch (error) { this.#scheduled = 0; throw error; }
  }
}

export default { fetch: () => new Response("Not found", { status: 404 }) };
