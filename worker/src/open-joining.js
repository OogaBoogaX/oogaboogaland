// Joining without a pull request (docs/open-joining.md), on while OPEN_JOINING is "1": eligible GitHub accounts may sign in, and
// one the cast and Oogatron do not know drives an Ooga named by its own login, as a newly merged contributor always has.
// Nothing here waits on a list that grows with the players: an account's Ooga is decided from its own session row.
// Not here: Ooga Chat's speaking rule (chat-capability.js), which still asks for a contributor.

import { contributorDecision, contributorForEnv } from "./contributor-access.js";
import { oogatron } from "./contributor-policy.js";

export const openJoining = (env) => !!env.DB && env.OPEN_JOINING === "1";

// The page takes a newcomer's dates only when they are in its past (contributors.js `addTemporary`), so an account made
// a moment ago is dated a day back: a visitor's clock running behind must not cost them their Ooga.
const DATED_BACK_S = 86400;

/** The Ooga an account owns, as `contributorDecision` answers it, with `joined: true` for one it has by open joining
 *  alone, whose `character.player` says it has contributed nothing yet (contributors.js `addTemporary`). A login that is another Ooga's name on the island gets none. */
export const accountDecision = async (env, { id, login, created_at: createdAt }) => {
  const decision = await contributorDecision(contributorForEnv(env), login, id, oogatron(env));
  if (decision.character || !decision.open || !openJoining(env)) return decision;
  const at = (createdAt || Math.floor(Date.now() / 1000)) - DATED_BACK_S;
  return { character: { handle: login.toLowerCase(), joined: at, lastCommit: at, player: true }, fresh: true, joined: true };
};

export const PAUSES = Object.freeze(["joining", "publishing"]);
/** Whether a moderator has paused `name` (character-moderation.js). */
export const paused = async (env, name) =>
  !!(await env.DB.prepare("SELECT 1 AS yes FROM island_pauses WHERE name = ?").bind(name).first());
/** Whether the account's characters are kept off the island by a moderator. */
export const publishingBlocked = async (env, id) =>
  !!(await env.DB.prepare("SELECT 1 AS yes FROM character_blocks WHERE player_id = ?").bind(id).first());
