// Reports and moderation of players' Oogas (docs/open-joining.md). Nobody approves a character before it shows, so what
// the validator cannot judge (a crude shape, a name's meaning, a line of speech) is handled after, and so is how somebody
// behaves in chat or voice (`behaviour`; nothing said is kept with it):
//   POST /api/characters/report       any signed-in player: `{ handle, reason }`, one kept a player and Ooga, the newest
//                                     reason, at most REPORTS_PER_DAY a day. A report by itself hides nothing.
//   GET  /api/characters/moderation   Team Ooga Booga (TEAM_IDS, poker-hosting.js): what is paused, the reported Oogas
//                                     with the most reporters first, and the blocked accounts.
//   POST /api/characters/moderation   `{ action, handle?, what?, reason? }`: `block` (take the account's character off
//                                     the island and publish no more of it: it wears the default Ooga), `unblock`, `ban`
//                                     (out of the island at once and no more signing in), `unban`, `dismiss` (its
//                                     reports), `pause` and `resume` (`what`: `joining` or `publishing`).
// No action here reaches another team member's account.

import { announce, withdrawAll } from "./character-repos.js";
import { revokeChats } from "./chat-revoke.js";
import { revokeHome } from "./socket-home.js";
import { deleteAllSessions } from "./db.js";
import { allowed, fromSite, getSessionFromRequest, json, readBody } from "./http.js";
import { PAUSES } from "./open-joining.js";
import { teamMember } from "./poker-hosting.js";
import CAST_ROWS from "./characters.gen.json" with { type: "json" };

export const REASONS = Object.freeze(["look", "words", "behaviour", "impersonation", "other"]), REPORTS_PER_DAY = 20, REPORT_KEEP_S = 90 * 86400;
const HANDLE = /^[A-Za-z0-9-]{1,39}$/, LIST_MAX = 50;
const CAST = new Map(CAST_ROWS.map((row) => [row.handle.toLowerCase(), row.github_login || row.handle]));

// The account behind an Ooga: the cast's owner, else the login it is named by.
const accountOf = (env, handle) => env.DB.prepare("SELECT id, login, banned_at FROM players WHERE lower(login) = lower(?) ORDER BY last_login_at DESC LIMIT 1")
  .bind(CAST.get(handle.toLowerCase()) || handle).first();

const report = async (env, me, body, now) => {
  if (!REASONS.includes(body.reason)) return json({ error: "unknown reason" }, 400);
  const them = await accountOf(env, body.handle);
  if (!them) return json({ error: "not found" }, 404);
  if (them.id === me.id) return json({ error: "That is your own Ooga" }, 400);
  const { n } = await env.DB.prepare("SELECT count(*) AS n FROM character_reports WHERE reporter_id = ? AND created_at > ?").bind(me.id, now - 86400).first();
  if (n >= REPORTS_PER_DAY) return json({ error: "That is all the reports for today" }, 429, { "retry-after": "3600" });
  await env.DB.prepare(`INSERT INTO character_reports (player_id, reporter_id, reason, digest, created_at)
    VALUES (?1, ?2, ?3, (SELECT digest FROM character_published WHERE player_id = ?1 LIMIT 1), ?4)
    ON CONFLICT(player_id, reporter_id) DO UPDATE SET reason = excluded.reason, digest = excluded.digest, created_at = excluded.created_at`)
    .bind(them.id, me.id, body.reason, now).run();
  return json({ ok: true });
};

const overview = async (env) => {
  const [pauses, reports, blocks] = await Promise.all([
    env.DB.prepare("SELECT name, paused_by AS pausedBy, paused_at AS pausedAt FROM island_pauses").all(),
    env.DB.prepare(`SELECT p.login, count(*) AS reporters, group_concat(DISTINCT r.reason) AS reasons, max(r.created_at) AS newest
      FROM character_reports r JOIN players p ON p.id = r.player_id GROUP BY r.player_id ORDER BY reporters DESC, newest DESC LIMIT ${LIST_MAX}`).all(),
    env.DB.prepare(`SELECT b.player_id AS id, p.login, b.reason, b.blocked_at AS blockedAt FROM character_blocks b
      LEFT JOIN players p ON p.id = b.player_id ORDER BY b.blocked_at DESC LIMIT ${LIST_MAX}`).all(),
  ]);
  return json({ pauses: pauses.results, reports: reports.results, blocks: blocks.results });
};

const act = async (env, me, body, now) => {
  const { action } = body;
  if (action === "pause" || action === "resume") {
    if (!PAUSES.includes(body.what)) return json({ error: "pause joining or publishing" }, 400);
    if (action === "pause") await env.DB.prepare("INSERT INTO island_pauses (name, paused_by, paused_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING").bind(body.what, me.id, now).run();
    else await env.DB.prepare("DELETE FROM island_pauses WHERE name = ?").bind(body.what).run();
    return overview(env);
  }
  if (!["block", "unblock", "ban", "unban", "dismiss"].includes(action)) return json({ error: "unknown action" }, 400);
  if (typeof body.handle !== "string" || !HANDLE.test(body.handle)) return json({ error: "whose Ooga?" }, 400);
  const them = await accountOf(env, body.handle);
  if (!them) return json({ error: "not found" }, 404);
  if (teamMember(env, them.id)) return json({ error: "A team member's account" }, 403);
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 200) : "moderated";
  const dismiss = () => env.DB.prepare("DELETE FROM character_reports WHERE player_id = ?").bind(them.id).run();
  if (action === "block" || action === "ban") {
    await env.DB.prepare(`INSERT INTO character_blocks (player_id, reason, blocked_by, blocked_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(player_id) DO UPDATE SET reason = excluded.reason, blocked_by = excluded.blocked_by, blocked_at = excluded.blocked_at`).bind(them.id, reason, me.id, now).run();
    await announce(env, await withdrawAll(env, them.id));
    // Read anew, and refused, rather than taken as unchanged, should the block be lifted.
    await env.DB.prepare("UPDATE character_repos SET head = NULL WHERE player_id = ?").bind(them.id).run();
    await dismiss();
  }
  if (action === "ban") {
    await env.DB.prepare("UPDATE players SET banned_at = ?, ban_reason = ? WHERE id = ?").bind(now, `${reason} (by ${me.id})`, them.id).run();
    await deleteAllSessions(env.DB, them.id);
    await revokeHome(env, them.id);
    // Out of both rooms now; one that cannot be reached puts them out at its next sweep.
    if (env.ROOM) await Promise.allSettled(["island", "emberden-aquarium"].map(async (name) => env.ROOM.getByName(name).forgetEquipment(them.id)));
    await revokeChats(env, { id: `ob_${them.id}` }, "logout-all").catch(() => 0);
  }
  if (action === "unban") await env.DB.prepare("UPDATE players SET banned_at = NULL, ban_reason = NULL WHERE id = ?").bind(them.id).run();
  if (action === "unban" || action === "unblock") await env.DB.prepare("DELETE FROM character_blocks WHERE player_id = ?").bind(them.id).run();
  if (action === "dismiss") await dismiss();
  return overview(env);
};

export const handleCharacterModeration = async (request, env, url) => {
  if (!env.DB) return json({ error: "unavailable" }, 503);
  let found;
  try { found = await getSessionFromRequest(request, env, true); } catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
  if (!found) return json({ error: "unauthenticated" }, 401);
  const me = found.player, reporting = url.pathname === "/api/characters/report";
  // A stranger is told no more than that there is nothing here.
  if (!reporting && (url.pathname !== "/api/characters/moderation" || !teamMember(env, me.id))) return json({ error: "not found" }, 404);
  if (request.method === "GET" && !reporting) return overview(env);
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: reporting ? "POST" : "GET, POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
  if (!(await allowed(env.EQUIPMENT_LIMITER, `${me.id}:moderation`))) return json({ error: "limited" }, 429, { "retry-after": "60" });
  let body;
  try { body = JSON.parse(await readBody(request, 2048) || "null"); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "bad json" }, 400);
  const now = Math.floor(Date.now() / 1000);
  if (!reporting) return act(env, me, body, now);
  return typeof body.handle === "string" && HANDLE.test(body.handle) ? report(env, me, body, now) : json({ error: "whose Ooga?" }, 400);
};

/** Daily (index.js): reports nobody acted on go after REPORT_KEEP_S. */
export const pruneCharacterReports = (db) =>
  db.prepare("DELETE FROM character_reports WHERE created_at < ?").bind(Math.floor(Date.now() / 1000) - REPORT_KEEP_S).run();
