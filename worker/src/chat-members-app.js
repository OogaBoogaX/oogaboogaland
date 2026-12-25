// The island's scheduled read only. A single secret binds the credential to its environment.
// Never follow a pagination URL with a bearer token or include a GitHub reply in an error.
import { signAppJwt } from "./character-app.js";

const ORG = "OogaBoogaX", PAGE = 100, MAX = 2000;
const RENEW_MS = 11 * 60 * 1000; // Cover the next ten-minute interval plus clock skew.
const rejected = new Error("Installation token rejected");
const validId = id => Number.isSafeInteger(id) && id > 0;
const readOnly = p => p?.members === "read" &&
  Object.keys(p).every(k => k === "members" || (k === "metadata" && p[k] === "read"));

// One completed token per warm isolate. No in-flight request or response crosses events.
let cached = null;

const request = async (fetcher, signal, path, token, body) => {
  const headers = { authorization: "Bearer " + token, "user-agent": "OogaBoogaLand", accept: "application/vnd.github+json" };
  if (body) headers["content-type"] = "application/json";
  const res = await fetcher("https://api.github.com/" + path, {
    method: body ? "POST" : "GET", headers, body, redirect: "error", signal
  });
  if (res.status === 401) throw rejected;
  if (res.status !== (body ? 201 : 200)) throw new Error("GitHub membership unavailable");
  return res;
};

const pageNumber = (links, rel) => {
  const match = links?.match(new RegExp('<([^>]+)>; rel="' + rel + '"'));
  return match ? Number(new URL(match[1]).searchParams.get("page")) : null;
};

// As for revision moderators, the last page at one account per page gives an independent total.
const count = async (get, list) => {
  const res = await get(list + "?per_page=1&page=1");
  const rows = await res.json(), links = res.headers.get("link");
  if (!Array.isArray(rows) || rows.length > 1 || (rows.length && !validId(rows[0]?.id))) return null;
  if (!links) return rows.length;
  const last = pageNumber(links, "last");
  return rows.length === 1 && pageNumber(links, "next") === 2 && validId(last) && last >= 2 && last <= MAX ? last : null;
};

const readMembers = async get => {
  const total = await count(get, "members");
  if (!total) return null;
  // GitHub also serves a public-only list. Require evidence of private coverage
  // even if the reduced list would otherwise pass every pagination check.
  const visible = await count(get, "public_members");
  if (visible === null || visible >= total) return null;
  const ids = new Set();
  for (let page = 1; ids.size < total; page++) {
    const res = await get("members?per_page=" + PAGE + "&page=" + page);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== Math.min(PAGE, total - ids.size)) return null;
    for (const row of rows) {
      if (!validId(row?.id) || ids.has(row.id)) return null;
      ids.add(row.id);
    }
    const next = pageNumber(res.headers.get("link"), "next");
    if (next !== (ids.size < total ? page + 1 : null)) return null;
  }
  // A join or departure during a multi-page read can move the page boundaries.
  if (total > PAGE && await count(get, "members") !== total) return null;
  return [...ids];
};

export const readAppRoster = async (env, fetcher) => {
  const config = env.CHAT_MEMBERS_APP;
  const { environment, appId, installationId, privateKey } = JSON.parse(config);
  if ((environment !== "production" && environment !== "staging") || environment !== env.ENVIRONMENT ||
      !validId(appId) || !validId(installationId) || typeof privateKey !== "string" || !privateKey ||
      String(appId) === String(env.CHARACTER_APP_ID)) return null;

  const signal = AbortSignal.timeout(30000);
  const jwt = await signAppJwt(appId, privateKey);
  const path = "app/installations/" + installationId;
  const installation = await (await request(fetcher, signal, path, jwt)).json();
  if (installation?.id !== installationId || installation.app_id !== appId || installation.target_type !== "Organization" ||
      installation.account?.login !== ORG || installation.suspended_at !== null || !readOnly(installation.permissions)) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (cached?.config !== config || cached.expires <= Date.now() + RENEW_MS) {
      const body = JSON.stringify({ permissions: { members: "read" } });
      const made = await (await request(fetcher, signal, path + "/access_tokens", jwt, body)).json();
      const expires = typeof made?.expires_at === "string" ? Date.parse(made.expires_at) : NaN;
      if (!readOnly(made?.permissions) || typeof made.token !== "string" || !made.token.trim() ||
          !Number.isFinite(expires) || expires <= Date.now() + RENEW_MS) return null;
      cached = { config, token: made.token, expires };
    }
    const entry = cached;
    try {
      return await readMembers(list => request(fetcher, signal, "orgs/" + ORG + "/" + list, entry.token));
    } catch (error) {
      if (error !== rejected) throw error;
      if (cached === entry) cached = null;
      // Restart from page one with a new token, never combine two partial reads.
    }
  }
  return null;
};
