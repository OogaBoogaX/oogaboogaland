import { createOwnedCharacterLookup } from "./contributor-policy.js";
import CAST_ROWS from "./characters.gen.json" with { type: "json" };

// The cast ships with the Worker. Only the contribution feed varies by environment.
const environments = new WeakMap();
export const contributorForEnv = (env) => {
  if (!environments.has(env)) environments.set(env, createOwnedCharacterLookup(CAST_ROWS));
  return environments.get(env);
};

// Existing injected lookups keep their small interface; runtime lookups return the atomic decision above.
export const contributorDecision = async (lookup, login, id, via) => {
  if (typeof lookup.check === "function") return lookup.check(login, id, via);
  const character = await lookup(login, id, via);
  return { character, fresh: !!character || typeof lookup.fresh !== "function" || lookup.fresh() };
};
