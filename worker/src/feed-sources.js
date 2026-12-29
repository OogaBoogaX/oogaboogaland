// Where a room's shared readings come from (room-feeds.js): the Worker's own handlers for the same paths a page asks,
// with their edge caches and limits, so a reading is what the page would have got. The stats are Oogatron's, through its
// binding, as a Worker cannot fetch another of this account's workers.dev addresses. The casino lobbies are the named
// ones, for signed-in accounts only: every player in a room is one.
import { handleCharacterRepos } from "./character-repos.js";
import { oogatron, STATS_URL } from "./contributor-policy.js";
import { createGameSummaries } from "./game-summaries.js";
import { handleRepoTotems } from "./repo-totems.js";

const textOf = (kind, response) => {
  if (!response.ok) throw new Error(`${kind} returned ${response.status}`);
  return response.text();
};
const lobby = (request, env, url, ctx) => createGameSummaries(undefined, async () => ({ player: { id: request.headers.get("cf-connecting-ip") } }))(request, env, url, ctx);
const PATHS = {
  worn: ["/api/characters/published?worn=1", handleCharacterRepos],
  rooms: ["/api/characters/published?rooms=1&revisions=1", handleCharacterRepos],
  "rooms-v2": ["/api/characters/published?rooms=1&revisions=1&unified=1", handleCharacterRepos],
  decisions: ["/api/characters/published?decisions=1", handleCharacterRepos],
  merges: ["/api/repo-totems", (request, env, url, ctx) => handleRepoTotems(request, url, env, ctx)],
  poker: ["/api/games/poker?seating=1", lobby],
  blackjack: ["/api/games/blackjack?seating=1", lobby]
};

const STATS_WAIT_MS = 10000;
const stats = async (env) => {
  const fetcher = oogatron(env);
  if (!fetcher) throw new Error("no stats binding");
  // (a timer cleared once read, as contributor-policy.js has it: AbortSignal.timeout's own would keep the room awake)
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), STATS_WAIT_MS);
  try { return await textOf("stats", await fetcher(STATS_URL, { headers: { accept: "application/json" }, signal: stop.signal })); }
  finally { clearTimeout(timer); }
};

/** The reading as JSON text. */
export const readFeed = async (kind, { env, ctx }) => {
  if (kind === "stats") return stats(env);
  const [path, handler] = PATHS[kind], url = new URL(path, env.SITE_ORIGIN);
  // The limiters count by address: a room is one asker of its own.
  return textOf(kind, await handler(new Request(url, { headers: { "cf-connecting-ip": "room:" + ctx.id } }), env, url, ctx));
};
