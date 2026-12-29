// Achievements (src/js/achievements.js names them; D1 `player_achievements` and `achievement_steps`, migration 0040):
// one system for every land, game and lesson, kept on the signed-in account so it follows them to any device. Only this
// file awards one, once an account. They show on the player's profile (profiles.js, `collection`).
//   GET  /api/achievements   the visitor's own: `{ earned: [{ id, at }], progress: { <id>: { <step>: <parts> } } }`.
//   POST /api/achievements   `{ achievement, step, parts }`: parts of a step seen in this sitting, a bit each. Answers
//                            `{ parts, done, at, fresh }`: the step's parts as kept, how many of the steps are whole,
//                            when the achievement was earned (null: not yet) and whether this report earned it.
// A page can only say what was opened, so a report is held to what opening it takes: a step starts with its first part
// alone, and each part after that costs `pace` since the step's last report (409 `early`, with `wait` in milliseconds,
// sooner). Someone set on it can still script a visit; an achievement is a keepsake and proves nothing.
// A server that decides a result itself calls `award` instead, for an achievement with no steps.
import "../../src/js/achievements.js";
import { allowed, fromSite, getSessionFromRequest, json, readBody } from "./http.js";

const A = globalThis.BL.achievements;

const AWARD = "INSERT INTO player_achievements (player_id, achievement, earned_at)";
/** Awards `id` to an account: true the first time, false when it already had it. */
export const award = async (db, player, id, now = Date.now()) => {
  if (!A.get(id)) throw new Error(`No achievement ${id}`);
  const { meta } = await db.prepare(`${AWARD} VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING`).bind(player, id, now).run();
  return meta.changes === 1;
};

/** A subquery of `players p` for what an account earned, as JSON `[[id, earned_at], …]` for `collectionOf`. */
export const EARNED = "(SELECT json_group_array(json_array(a.achievement, a.earned_at)) FROM player_achievements a WHERE a.player_id = p.id) AS achievements";
/** That JSON as a profile's collection, `{ <section>: [{ id, at }] }`, oldest first; one no longer listed is left out. */
export const collectionOf = (raw) => {
  const out = { badges: [] };
  for (const [id, at] of JSON.parse(raw || "[]").sort((a, b) => a[1] - b[1])) {
    const entry = A.get(id);
    if (entry) (out[entry.section] ||= []).push({ id, at });
  }
  return out;
};

const bits = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c; };

export const createAchievementsHandler = (session = getSessionFromRequest, clock = () => Date.now()) => async (request, env) => {
  if (request.method !== "GET" && request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "GET, POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
  let found;
  try { found = await session(request, env, true); } catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
  if (!found) return json({ error: "unauthenticated" }, 401);
  if (!env.DB) return json({ error: "unavailable" }, 503);
  const player = found.player.id;
  if (!(await allowed(env.EQUIPMENT_LIMITER, `${player}:achievements`))) return json({ error: "limited" }, 429, { "retry-after": "60" });
  try {
    if (request.method === "GET") {
      const [earned, steps] = await env.DB.batch([
        env.DB.prepare("SELECT achievement, earned_at FROM player_achievements WHERE player_id = ?1").bind(player),
        env.DB.prepare("SELECT achievement, step, parts FROM achievement_steps WHERE player_id = ?1").bind(player)
      ]);
      const progress = {};
      for (const row of steps.results) (progress[row.achievement] ||= {})[row.step] = row.parts;
      return json({ earned: earned.results.map((row) => ({ id: row.achievement, at: row.earned_at })), progress });
    }
    const raw = await readBody(request, 512);
    if (raw === null) return json({ error: "too large" }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: "invalid" }, 400); }
    const a = body && typeof body.achievement === "string" ? A.get(body.achievement) : null;
    if (!a || !a.steps || !a.steps.includes(body.step) || !Number.isInteger(body.parts) || body.parts < 1 || body.parts > A.full(a)) return json({ error: "invalid" }, 400);
    const now = clock();
    const kept = await env.DB.prepare("SELECT parts, updated_at FROM achievement_steps WHERE player_id = ?1 AND achievement = ?2 AND step = ?3").bind(player, a.id, body.step).first();
    if (!kept && body.parts !== 1) return json({ error: "start" }, 409);
    const fresh = body.parts & ~(kept ? kept.parts : 0), wait = kept && fresh ? kept.updated_at + bits(fresh) * a.pace - now : 0;
    if (wait > 0) return json({ error: "early", wait }, 409);
    let earned = false;
    if (fresh) {
      const [, given] = await env.DB.batch([
        env.DB.prepare(`INSERT INTO achievement_steps (player_id, achievement, step, parts, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
          ON CONFLICT DO UPDATE SET parts = parts | excluded.parts, updated_at = excluded.updated_at`).bind(player, a.id, body.step, fresh, now),
        // With the last step whole, the achievement: in the same transaction, and never a second time.
        env.DB.prepare(`${AWARD} SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM achievement_steps
          WHERE player_id = ?1 AND achievement = ?2 AND parts = ?4 AND step IN (SELECT value FROM json_each(?5))) = ?6
          ON CONFLICT DO NOTHING`).bind(player, a.id, now, A.full(a), JSON.stringify(a.steps), a.steps.length)
      ]);
      earned = given.meta.changes === 1;
    }
    const [steps, had] = await env.DB.batch([
      env.DB.prepare("SELECT step, parts FROM achievement_steps WHERE player_id = ?1 AND achievement = ?2").bind(player, a.id),
      env.DB.prepare("SELECT earned_at FROM player_achievements WHERE player_id = ?1 AND achievement = ?2").bind(player, a.id)
    ]);
    const progress = Object.fromEntries(steps.results.map((row) => [row.step, row.parts]));
    return json({ parts: progress[body.step], done: A.done(a, progress), at: had.results.length ? had.results[0].earned_at : null, fresh: earned });
  } catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
};

export const handleAchievements = createAchievementsHandler();
