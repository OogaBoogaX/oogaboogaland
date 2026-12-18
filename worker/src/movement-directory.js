// Private staging service (#1485). All trusted callers share one authority, including for two identical
// coordinate ranges. There is no public upgrade, socket, login or caller-chosen object name here.
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { MovementBook } from "./movement-book.js";

const NAME = "outside-v1";
const enabled = env => env.ENVIRONMENT === "staging" && env.MOVEMENT_PILOT === "1";
const disabled = () => ({ ok: false, code: "disabled" });

export class MovementControl extends WorkerEntrypoint {
  command(request) {
    if (!enabled(this.env) || !this.env.MOVEMENT) return disabled();
    return this.env.MOVEMENT.getByName(NAME).command(request);
  }
}

export class MovementDirectory extends DurableObject {
  #book;
  #scheduled = 0;

  async command(request) {
    if (!enabled(this.env) || this.ctx.id.name !== NAME) return disabled();
    this.#book ||= new MovementBook(this.ctx.storage);
    const answer = this.#book.command(request, Date.now());
    await this.#schedule();
    return answer;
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
