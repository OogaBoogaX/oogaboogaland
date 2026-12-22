// Private extension for the #1485 directory. Compose only on the staging movement service.
// No caller-supplied simulation, clock, positions, health change or accepted duel.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import { InteractionBook } from "./interaction-book.js";
import { duelArena } from "./duel-arena.js";
import { rockClear } from "./duel-sight.js";

const canReach = (actor, prop) => rockClear(actor.x, actor.y + 1, actor.z, prop.x, prop.y + .2, prop.z);

export function interactionService(storage, movement, env) {
  const book = new InteractionBook(storage, movement), sql = storage.sql;
  const arena = duelArena(storage, movement, env.MOVEMENT_AUTHORITY === "1");
  return {
    command(q) {
      if (!multiplayerRuntime(env) || env.INTERACTION_PILOT !== "1" ||
          env.MOVEMENT_PILOT !== "1" || !env.MOVEMENT_OWNERS) return { ok: false, code: "disabled" };
      if (q?.op !== "interaction") return { ok: false, code: "operation" };
      const now = Date.now();
      if (q.mode === "duel" && env.DUEL_PILOT === "1") return arena.command(q, now);
      if (q.mode === "resume" || q.mode === "resumeBatch") {
        let practice, stage;
        const resume = key => {
          const state = book.resume(key, now);
          if (!state.ok) return state;
          if (env.DUEL_PILOT === "1") {
            stage ||= arena.stage(now);
            state.duel = arena.resume(key, now);
          }
          practice ||= book.prop(0, now);
          state.practice = practice;
          return state;
        };
        if (q.mode === "resume") return resume(q);
        const keys = q.assignments;
        if (!Array.isArray(keys) || !keys.length || keys.length > 64) return { ok: false, code: "batch" };
        // Each read independently checks session, owner, generation, active state
        // and expiry. Only an authorized slot gets a player ID or snapshot back.
        const states = keys.map(key => {
          const state = resume(key);
          return state.ok ? { id: key.id, state } : { state };
        });
        return { ok: true, states, stage };
      }
      // The Room supplies accepted feet. An outdated home cannot provide
      // the proof needed by the combined movement-authority profile.
      if (q.mode === "practice" && (q.intent === "grab" || q.intent === "release")) {
        if (env.MOVEMENT_AUTHORITY === "1" && q.admitted !== true) return { ok: false, code: "authority" };
        const p = movement.current(q.id);
        if (!p || q.action > p.action + 1 || ![q.x, q.y, q.z].every(Number.isFinite)) return { ok: false, code: "practice" };
        const actor = { ...p, x: q.x, y: q.y, z: q.z };
        const frame = { step: q.step, at: q.at, actors: new Map([[p.id, actor]]), clear: canReach,
          props: new Map([[0, { x: 0, y: 0, z: 0, version: q.version }]]) };
        return book.command({ ...q, op: q.intent, slot: 0 }, null, frame, now);
      }
      if (q.mode === "ack") {
        const result = q.duels?.length && q.deliveries?.length === 0 ?
          book.pending(q, now) : book.acknowledge(q, q.deliveries, now);
        if (result.ok && q.duels) arena.acknowledge(q, q.duels);
        return result.ok ? { ok: true, removed: result.removed || 0 } : result;
      }
      return { ok: false, code: "operation" };
    },
    sweep(now) { book.sweep(now); arena.sweep(now); },
    deadline() {
      const row = sql.exec(`select min(t) as due from (
        select min(until) as t from prop union all select min(until) from encounter
        union all select min(until) from action_delivery)`).toArray()[0];
      // A final release can remove the last movement lease after every result was acknowledged.
      return Math.min(arena.deadline(), row.due ??
        (sql.exec("select 1 from last_action limit 1").toArray().length ? Date.now() + 30000 : Infinity));
    }
  };
}

export const withInteractions = Directory => class extends Directory {
  static interactions = interactionService;
};
