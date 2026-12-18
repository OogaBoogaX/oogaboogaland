// Private extension for the #1485 directory. Compose only on the staging movement service.
// No caller-supplied simulation, clock, positions, health change or accepted duel.
import { InteractionBook } from "./interaction-book.js";

export function interactionService(storage, movement, env) {
  const book = new InteractionBook(storage, movement), sql = storage.sql;
  return {
    command(q) {
      if (env.ENVIRONMENT !== "staging" || env.INTERACTION_PILOT !== "1" ||
          env.MOVEMENT_PILOT !== "1" || !env.MOVEMENT_OWNERS) return { ok: false, code: "disabled" };
      if (q?.op !== "interaction") return { ok: false, code: "operation" };
      const now = Date.now();
      if (q.mode === "resume") return book.resume(q, now);
      if (q.mode === "ack") return book.acknowledge(q, q.deliveries, now);
      return { ok: false, code: "operation" };
    },
    sweep(now) { book.sweep(now); },
    deadline() {
      const row = sql.exec(`select min(t) as due from (
        select min(until) as t from prop union all select min(until) from encounter
        union all select min(until) from action_delivery)`).toArray()[0];
      // A final release can remove the last movement lease after every result was acknowledged.
      return row.due ?? (sql.exec("select 1 from last_action limit 1").toArray().length ? Date.now() + 30000 : Infinity);
    }
  };
}

export const withInteractions = Directory => class extends Directory {
  static interactions = interactionService;
};
