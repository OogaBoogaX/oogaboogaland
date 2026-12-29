// Ooga Chat's edge Worker (`ooga-chat-<env>`, docs/ooga-chat-backend.md): the staged app (`npm run build:ooga-chat`)
// from static assets, server routes and canonical room links. Unknown API paths retain JSON 404s.
// Identity never passes through: identity headers a caller sent are dropped (`scrubbed`), and whatever this Worker
// hands the island Worker over its private bridge (`OBL`, worker/src/chat-bridge.js) it writes itself, from its own
// session. Routes: the public configuration (config.js), sign-in and the account (#663, auth.js, avatar.js), the public
// panels and donations (#664, public.js, donations.js), the audience socket (#665, audience.js) and its media (#666,
// media.js), and the Commons with Online Oogas (#670, commons.js).

import { handleAudienceSocket } from "./audience.js";
import { handleAuth } from "./auth.js";
import { handleCommonsName, handleCommonsSocket } from "./commons.js";
import { handleAvatar } from "./avatar.js";
import { bootstrap, effective, health, version } from "./config.js";
import { handleDonations } from "./donations.js";
import { handleMedia } from "./media.js";
import { handleChats } from "./chats.js";
import { handlePublic } from "./public.js";
import { handleProfile } from "./profile.js";
import { allowed, clientIp, json, refusal } from "./http.js";
import { metricLine } from "./metrics.js";
import { purgeExpired } from "./session.js";

const PUBLIC_GET = {
  "/api/bootstrap": bootstrap,
  "/api/chat/config": bootstrap,
  "/api/chat/health": health,
  "/api/chat/version": version,
};

// What a route may reach beyond `env`: the network, background work, the edge cache and, for a real request, Workers
// Logs (`log`, metrics.js), so the checks can supply their own.
const hostDeps = (ctx) => ({
  fetch: (...args) => fetch(...args),
  waitUntil: ctx && ctx.waitUntil ? (task) => ctx.waitUntil(task) : null,
  cache: typeof caches !== "undefined" ? caches.default : null,
  log: ctx ? (line) => console.log(line) : null,
});

export const route = async (request, env, deps = hostDeps(null)) => {
  const res = await dispatch(request, env, deps);
  if (deps.log) { const line = metricLine(env, new URL(request.url).pathname, res); if (line) deps.log(line); }
  return res;
};

const dispatch = async (request, env, deps) => {
  const url = new URL(request.url);
  const path = url.pathname;
  // Serve the same app without redirecting. Its ordinary sign-in and room preview decide access.
  if (/^\/[\w-]{16}$/.test(path) && (request.method === "GET" || request.method === "HEAD"))
    return env.ASSETS.fetch(new Request(new URL("/", url), request));
  const read = PUBLIC_GET[path];
  if (read) {
    if (request.method !== "GET" && request.method !== "HEAD") return refusal("method_not_allowed", 405);
    if (!(await allowed(env.CHAT_PUBLIC_LIMITER, clientIp(request)))) return refusal("rate_limited", 429, { retryable: true, retryAfter: 60 });
    return json(await read(env));
  }
  if (path === "/api/chat/audience") return handleAudienceSocket(request, env, deps);
  if (path === "/api/chat/chats") return handleChats(request, env, deps);
  if (path === "/api/chat/commons/name") return handleCommonsName(request, env, deps);
  if (path === "/api/chat/commons") return handleCommonsSocket(request, env, deps);
  if (path === "/api/chat/profile" || path.startsWith("/api/chat/profile/")) return handleProfile(request, env, url);
  if (path.startsWith("/api/chat/media/")) return handleMedia(request, env, url, deps);
  if (path.startsWith("/api/chat/avatar/")) return handleAvatar(request, env, url, deps);
  if (path.startsWith("/api/chat/public/")) return handlePublic(request, env, url, deps);
  if (path.startsWith("/donations/")) return handleDonations(request, env, url, { ...deps, feed: effective(env, null).feed });
  if (path.startsWith("/auth/") || path === "/api/chat/me" || path === "/api/chat/logout" || path === "/api/chat/native/token") return handleAuth(request, env, url, deps);
  if (path.startsWith("/api/")) return refusal("not_found", 404);
  return env.ASSETS.fetch(request);
};

export default {
  fetch: (request, env, ctx) => route(request, env, hostDeps(ctx)),
  // Daily: expired sessions and abandoned sign-ins are already refused on read; this keeps the tables small.
  async scheduled(_controller, env, ctx) {
    if (env.DB) ctx.waitUntil(purgeExpired(env.DB));
  },
};
