// Linking an X account to a signed-in player's Character Profile (profiles.js): the only way an X handle gets there, so
// a handle shown is one its owner signed in with. Off until the Worker has `X_CLIENT_ID` and `X_CLIENT_SECRET`
// (docs/cloudflare-setup.md); `/api/me` says so as `xLink`.
//   POST   /auth/x/link      `{ url }`, X's authorization page for this player, and a ten-minute cookie holding the
//                            state, the PKCE verifier and the player who asked. A POST from the site, so no other page
//                            can start a link for a visitor.
//   GET    /auth/x/callback  X's answer: keeps the account's id and username and returns to the island with
//                            `?xlink=linked|denied|failed|unavailable|rate-limited` (profile-island.js `xReturned`).
//   DELETE /auth/x/link      removes the link: `{ profile }`.
// Planned: once the island has X sign-in, a linked X account opens the same player as their GitHub account does. The link
// already holds what that needs, `x_id` (X's lasting id, unique, proved by a sign-in) to `player_id`; look players up by
// `x_id`, never by the username, which can change hands.
// The X half (scopes, the one profile read, the token revoked at once) is Ooga Chat's sign-in's, providers.js.

import { authorizeUrl, profileFor } from "../chat/src/providers.js";
import { cookieNames, isSecureOrigin, parseCookies, serializeCookie } from "./cookies.js";
import { randomToken, sameString } from "./crypto.js";
import { allowed, clientIp, fromSite, getSessionFromRequest, json, redirect, text } from "./http.js";
import { readProfile } from "./profiles.js";

const STATE_SECONDS = 600;
const RESULTS = ["denied", "failed", "unavailable", "rate-limited"];

const configured = (env) => !!(env.DB && env.X_CLIENT_ID && env.X_CLIENT_SECRET);

// The last to sign in with an X account has it: a link another player held to it goes.
const keep = (env, playerId, x) => env.DB.batch([
  env.DB.prepare("DELETE FROM player_x_links WHERE x_id = ?1 AND player_id <> ?2").bind(x.providerUserId, playerId),
  env.DB.prepare(`INSERT INTO player_x_links (player_id, x_id, username, linked_at) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT(player_id) DO UPDATE SET x_id = excluded.x_id, username = excluded.username, linked_at = excluded.linked_at`)
    .bind(playerId, x.providerUserId, x.login, Math.floor(Date.now() / 1000)),
]);

/** `session` and `fetcher` stand in for the island's sign-in and the network in a test. */
export const createXLink = ({ session = getSessionFromRequest, fetcher = (...args) => fetch(...args) } = {}) => {
  const callback = async (request, env, url, ctx) => {
    const name = cookieNames(env.SITE_ORIGIN).xlink;
    const clear = serializeCookie(name, "", { maxAge: 0, secure: isSecureOrigin(env.SITE_ORIGIN) });
    const back = (result) => redirect(`/?xlink=${result}`, [clear]);
    const [state, verifier, playerId] = (parseCookies(request.headers.get("cookie")).get(name) || "").split(".");
    if (!state || !verifier || !playerId || !sameString(url.searchParams.get("state"), state)) return back("failed");
    if (url.searchParams.get("error") === "access_denied") return back("denied");
    const code = url.searchParams.get("code");
    if (!code || !configured(env)) return back("failed");
    // A browser can write its own cookie and state, so this is limited too: each code tried is a call to X.
    if (!(await allowed(env.AUTH_LIMITER, clientIp(request)))) return back("rate-limited");
    try {
      // The player who asked, still signed in: an account switched meanwhile never takes the other's X account.
      const found = await session(request, env, true);
      if (!found || String(found.player.id) !== playerId) return back("failed");
      const answer = await profileFor(env, "x", code, verifier, fetcher, ctx && ((promise) => ctx.waitUntil(promise)));
      if (!answer.profile) {
        console.error("x link failed", answer.result, answer.reason);
        return back(RESULTS.includes(answer.result) ? answer.result : "failed");
      }
      await keep(env, found.player.id, answer.profile);
      return back("linked");
    } catch (error) {
      console.error("x link failed", error);
      return back("unavailable");
    }
  };

  const link = async (request, env) => {
    if (request.method !== "POST" && request.method !== "DELETE") return json({ error: "method not allowed" }, 405, { allow: "POST, DELETE" });
    if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
    if (!env.DB || request.method === "POST" && !configured(env)) return json({ error: "unavailable" }, 503);
    if (!(await allowed(env.AUTH_LIMITER, clientIp(request)))) return json({ error: "limited" }, 429, { "retry-after": "60" });
    let found;
    try { found = await session(request, env, true); } catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
    if (!found) return json({ error: "unauthenticated" }, 401);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM player_x_links WHERE player_id = ?1").bind(found.player.id).run();
      return json({ profile: await readProfile(env, found.character.handle) });
    }
    const state = randomToken(), verifier = randomToken();
    return json({ url: await authorizeUrl(env, "x", state, verifier) }, 200, {
      "set-cookie": serializeCookie(cookieNames(env.SITE_ORIGIN).xlink, `${state}.${verifier}.${found.player.id}`,
        { maxAge: STATE_SECONDS, secure: isSecureOrigin(env.SITE_ORIGIN) }) });
  };

  return (request, env, url, ctx) => {
    if (url.pathname === "/auth/x/link") return link(request, env);
    if (url.pathname === "/auth/x/callback" && request.method === "GET") return callback(request, env, url, ctx);
    return text("Not found", 404);
  };
};

export const handleXLink = createXLink();
