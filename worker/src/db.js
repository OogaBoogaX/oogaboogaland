// D1 access. Players are keyed by the GitHub numeric id, which survives a login rename; sessions
// are stored by the SHA-256 of their token, so a leaked table holds nothing a browser could replay.

import { randomToken, sha256Hex } from "./crypto.js";
import "../../src/js/profile-policy.js";

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const TOUCH_SECONDS = 10 * 60;
export const DISPLAY_MIN = 3;
export const DISPLAY_MAX = 24;
const USER_AGENT_MAX = 120;

export const nowSeconds = () => Math.floor(Date.now() / 1000);

/** The island's display name rule (src/js/profile-policy.js), refused characters dropped; null when too short. */
export const sanitizeDisplay = (text) => globalThis.BL.profilePolicy.displayLoose(text);

export const isExpired = (session, now) => session.expires_at <= now;

/** A session is touched at most once per TOUCH_SECONDS so `/api/me` is not a write per call. */
export const needsTouch = (session, now) => !session.last_used_at || now - session.last_used_at >= TOUCH_SECONDS;

const parseLook = (text) => {
  if (!text) return null;
  try {
    const look = JSON.parse(text);
    return look && typeof look === "object" && !Array.isArray(look) ? look : null;
  } catch {
    return null;
  }
};

/** The fields the page may see. `avatar_url` stays server-side until the CSP allows GitHub images. */
export const publicPlayer = (row) => ({
  id: row.id,
  login: row.login,
  display: row.display || row.login,
  look: parseLook(row.look),
  createdAt: row.created_at,
});

export const upsertPlayerFromGitHub = async (db, { id, login, avatar_url }) => {
  const now = nowSeconds();
  await db.prepare(
    `INSERT INTO players (id, login, avatar_url, created_at, last_login_at) VALUES (?1, ?2, ?3, ?4, ?4)
     ON CONFLICT(id) DO UPDATE SET login = ?2, avatar_url = ?3, last_login_at = ?4`,
  ).bind(id, login, avatar_url || null, now).run();
  return db.prepare("SELECT * FROM players WHERE id = ?1").bind(id).first();
};

/** A row Ooga Chat's Commons name made (chat-display.js) for an account that never signed in on the island, marked by
 * `last_login_at` 0 so its Ooga Chat deletion can take it back (`deleteChatOnlyPlayer`); a first island sign-in
 * (`upsertPlayerFromGitHub`) sets the time and makes it an ordinary account. */
export const ensureChatPlayer = (db, { id, login }) =>
  db.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?1, ?2, ?3, 0) ON CONFLICT(id) DO NOTHING")
    .bind(id, login, nowSeconds()).run();

export const deleteChatOnlyPlayer = (db, id) =>
  db.batch([
    db.prepare(`DELETE FROM player_profiles WHERE player_id = ?1
      AND EXISTS (SELECT 1 FROM players WHERE id = ?1 AND last_login_at = 0)`).bind(id),
    db.prepare(`DELETE FROM players WHERE id = ?1 AND last_login_at = 0 AND banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?1)
      AND NOT EXISTS (SELECT 1 FROM character_installations WHERE player_id = ?1)`).bind(id),
    // A player who also published through the App still owns their files.
    db.prepare("UPDATE players SET display = NULL WHERE id = ?1 AND last_login_at = 0").bind(id),
  ]);

export const getPlayer = (db, id) => db.prepare("SELECT * FROM players WHERE id = ?1").bind(id).first();

export const updateDisplay = (db, id, display) =>
  db.prepare("UPDATE players SET display = ?2 WHERE id = ?1").bind(id, display).run();

export const createSession = async (db, playerId, userAgent) => {
  const token = randomToken();
  const now = nowSeconds();
  await db.prepare(
    "INSERT INTO sessions (token_hash, player_id, created_at, expires_at, last_used_at, user_agent) VALUES (?1, ?2, ?3, ?4, ?3, ?5)",
  ).bind(await sha256Hex(token), playerId, now, now + SESSION_SECONDS, String(userAgent || "").slice(0, USER_AGENT_MAX)).run();
  return token;
};

/** `{ player, session }` for a live session of a player who is not banned; null otherwise. */
export const getSession = async (db, token) => {
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await db.prepare(
    `SELECT s.token_hash, s.expires_at, s.last_used_at, p.*
     FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = ?1`,
  ).bind(hash).first();
  if (!row) return null;
  const now = nowSeconds();
  const session = { token_hash: row.token_hash, expires_at: row.expires_at, last_used_at: row.last_used_at };
  if (isExpired(session, now)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(hash).run();
    return null;
  }
  if (row.banned_at) return null;
  if (needsTouch(session, now)) {
    // Bookkeeping: a failed stamp must not read as a failed sign-in.
    try {
      await db.batch([
        db.prepare("UPDATE sessions SET last_used_at = ?2 WHERE token_hash = ?1").bind(hash, now),
        db.prepare("UPDATE players SET last_seen_at = ?2 WHERE id = ?1").bind(row.id, now),
      ]);
    } catch (err) {
      console.error("session touch failed", err);
    }
  }
  return { player: row, session };
};

export const deleteSession = async (db, token) =>
  db.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await sha256Hex(token)).run();

export const deleteAllSessions = (db, playerId) =>
  db.prepare("DELETE FROM sessions WHERE player_id = ?1").bind(playerId).run();

/** Sessions go first: D1 enforces the foreign key, but the explicit order keeps the delete obvious. */
// `first` runs in the same transaction, before the account's rows go.
// A deletion already in flight when a ban lands must preserve the banned id.
export const deletePlayer = (db, id, first = []) => db.batch([
  ...first,
  db.prepare("DELETE FROM sessions WHERE player_id = ?1").bind(id),
  db.prepare("DELETE FROM players WHERE id = ?1 AND banned_at IS NULL").bind(id),
]);

export const purgeExpiredSessions = (db) =>
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?1").bind(nowSeconds()).run();
