// Embedded owners, reserved names and the live contributor fallback.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { routeFixture } from "./routes.mjs";
import { cookieNames } from "../src/cookies.js";
import { createSession, upsertPlayerFromGitHub } from "../src/db.js";

const { contributorDecision, contributorForEnv } = await import("../src/contributor-access.js");
const { capabilityOps, decideCapability } = await import("../src/chat-capability.js");
const { publicOps } = await import("../src/chat-public.js");
const { displayOps } = await import("../src/chat-display.js");
const { createOwnedCharacterLookup, oogatron } = await import("../src/contributor-policy.js");

const row = (handle, login = handle) => ({ handle, github_login: login, joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-01T00:00:00Z" });
const principal = (login = "Alice", id = "101") => ({ provider: "github", providerUserId: id, login });
const fallback = (rows = {}, fresh = true) => Object.assign(async (login) => rows[login] || null, { fresh: () => fresh });

test("AI accounts do not get an Ooga from a stale cast, contributor fallback, or open joining", async () => {
  const lookup = createOwnedCharacterLookup([row("cursoragent"), row("cursor-human")], fallback());
  const denied = { character: null, fresh: true };
  assert.deepEqual(await lookup.check("CursorAgent", 1), denied);
  assert.deepEqual(await lookup.check("renamed-agent", "199161495"), denied);
  assert.equal((await lookup.check("cursor-human", 2)).character.handle, "cursor-human");
  assert.equal((await lookup.check("another-person", 3)).open, true);
});

test("rule: pinned accounts and aliases stay reserved when the contribution feed is unavailable", async () => {
  let release, reads = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const lookup = createOwnedCharacterLookup([row("Artist", "Bob"), row("Bitclank-Bill")],
    Object.assign(() => { reads++; return pending; }, { fresh: () => false }));
  const waiting = contributorDecision(lookup, "Alice", 101);
  assert.equal((await lookup("Bob", 102)).handle, "Artist");
  assert.deepEqual(await lookup.check("Artist", 103), { character: null, fresh: true });
  assert.equal((await lookup("renamed-owner", 185141343)).handle, "Bitclank-Bill");
  assert.deepEqual(await lookup.check("Bitclank-Bill", 999), { character: null, fresh: true });
  assert.equal(reads, 1);
  release(null);
  assert.deepEqual(await waiting, { character: null, fresh: false, open: true });
  assert.equal((await decideCapability({}, principal(), lookup)).state, "unknown");
  const missing = createOwnedCharacterLookup([], fallback());
  assert.deepEqual(await missing.check("renamed-owner", 185141343), { character: null, fresh: true });
});

test("environment lookups keep their contribution feeds and availability separate", async () => {
  let productionReads = 0, stagingReads = 0;
  const feed = (who, count) => ({ fetch: async () => {
    count(); const now = new Date().toISOString();
    return Response.json({ meta: { org: "OogaBoogaX", schema_version: 3, generated_at: now }, contributors: [
      { login: who, counts: { commits: 1 }, first_seen_at: "2026-09-01T00:00:00Z", last_seen_at: "2026-10-01T00:00:00Z" }
    ] });
  } });
  const prod = { ENVIRONMENT: "production", OOGATRON: feed("prod-only", () => productionReads++) };
  const staging = { ENVIRONMENT: "staging", OOGATRON: feed("stage-only", () => stagingReads++) };
  const a = contributorForEnv(prod), b = contributorForEnv(staging);
  assert.equal(a, contributorForEnv(prod)); assert.notEqual(a, b);
  assert.equal((await a("prod-only", 1, oogatron(prod))).handle, "prod-only");
  assert.equal(await b("prod-only", 1, oogatron(staging)), null);
  assert.equal((await b("stage-only", 2, oogatron(staging))).handle, "stage-only");
  assert.equal(productionReads, 1); assert.equal(stagingReads, 1);
});

test("contract: the public cast caches the sorted embedded contributors and omits excluded accounts", async () => {
  const op = publicOps({ cast: [row("Zoe"), row("Agent", "CursorAgent"), row("Alice")] }).cast;
  const first = await op.run({});
  assert.deepEqual(first.rows.map(c => c.handle), ["Alice", "Zoe"]);
  assert.equal(first, await op.run({}));
  assert.notEqual(first.revision, (await publicOps({ cast: [row("Alice")] }).cast.run({})).revision);
});

test("capability and display operations resolve the environment-specific lookup and leave unknown eligibility unwritten", async () => {
  const prod = { OOGA_CHAT_FEATURES: "bridge,commons" }, staging = { OOGA_CHAT_FEATURES: "bridge,commons" };
  const a = createOwnedCharacterLookup([row("Alice")], fallback());
  const b = createOwnedCharacterLookup([], fallback({}, false));
  const forEnv = (env) => env === prod ? a : b;
  const op = capabilityOps({ contributorForEnv: forEnv }).capability;
  assert.equal((await op.run(prod, { principal: principal() })).state, "eligible");
  assert.equal((await op.run(staging, { principal: principal() })).state, "unknown");
  const DB = memoryD1(new URL("../migrations/", import.meta.url)); staging.DB = DB;
  await assert.rejects(displayOps({ contributorForEnv: forEnv }).display.run(staging, { principal: principal(), payload: { display: "Alice Ooga" } }),
    (error) => error.code === "unavailable");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM players").get().n, 0);
  DB.raw.close();
});

test("OAuth and existing sessions report contribution feed unavailability while logout remains available", async () => {
  const SITE = "https://island.test", DB = memoryD1(new URL("../migrations/", import.meta.url));
  let available = false;
  const lookup = Object.assign(async () => available ? { handle: "Alice" } : null, { fresh: () => available });
  const routes = routeFixture({ lookup, fetcher: async (url) => url === "https://github.com/login/oauth/access_token"
    ? Response.json({ access_token: "fixture" }) : Response.json({ id: 101, login: "Alice", type: "User" }) });
  const env = { SITE_ORIGIN: SITE, DB }, callback = new Request(`${SITE}/auth/callback?code=fixture&state=held`,
    { headers: { cookie: `${cookieNames(SITE).oauth}=held.${btoa(encodeURIComponent("/"))}` } });
  const unavailable = await routes.handleAuth(callback, env, new URL(callback.url));
  assert.equal(unavailable.status, 503); assert.equal(unavailable.headers.get("retry-after"), "60");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM players").get().n, 0);
  await upsertPlayerFromGitHub(DB, { id: 101, login: "Alice" }); const token = await createSession(DB, 101, "fixture");
  const cookie = `${cookieNames(SITE).session}=${token}`, me = new Request(`${SITE}/api/me`, { headers: { cookie } });
  const response = await routes.handleApi(me, env, new URL(me.url));
  assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: "unavailable" });
  available = true;
  const recovered = await routes.handleApi(me, env, new URL(me.url));
  assert.equal(recovered.status, 200); assert.equal((await recovered.json()).player.login, "Alice");
  available = false;
  const logout = new Request(`${SITE}/auth/logout`, { method: "POST", headers: { cookie, origin: SITE } });
  assert.equal((await routes.handleAuth(logout, env, new URL(logout.url))).status, 204);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
  DB.raw.close();
});

test("public voice cleanup survives a contribution feed outage without bypassing account or request guards", async () => {
  const SITE = "https://island.test", DB = memoryD1(new URL("../migrations/", import.meta.url));
  try {
    await upsertPlayerFromGitHub(DB, { id: 101, login: "Alice" });
    const token = await createSession(DB, 101, "fixture"), cookie = `${cookieNames(SITE).session}=${token}`;
    let calls = 0;
    const lookup = Object.assign(async () => { calls++; return null; }, { fresh: () => false });
    const { worker } = routeFixture({ lookup }), forwarded = [], limited = [];
    let allow = true;
    const env = { SITE_ORIGIN: SITE, DB,
      VOICE_LIMITER: { limit: async ({ key }) => { limited.push(key); return { success: allow }; } },
      ROOM: { getByName: (name) => { assert.equal(name, "island"); return { fetch: async (request) => {
        forwarded.push({ path: new URL(request.url).pathname, id: request.headers.get("x-player-id"),
          connection: request.headers.get("x-room-token"), body: await request.text() });
        return new Response(null, { status: 204 });
      } }; } },
    };
    const request = (op, headers = {}, method = "POST", body = "{}") => new Request(`${SITE}/api/voice/${op}`, {
      method, headers: { cookie, origin: SITE, "x-room-token": "current-connection", "x-player-id": "999", ...headers },
      ...(method === "POST" ? { body } : {}),
    });
    for (const op of ["session", "publish", "pull", "ice", "leave/extra"])
      assert.equal((await worker.fetch(request(op), env)).status, 503, `${op} still needs contributor eligibility`);
    assert.equal(forwarded.length, 0);
    const reads = calls;
    for (const op of ["leave", "unpublish", "close"]) {
      assert.equal((await worker.fetch(request(op), env)).status, 204);
      assert.deepEqual(forwarded.at(-1), { path: `/voice/${op}`, id: "101", connection: "current-connection", body: "{}" });
    }
    assert.equal(calls, reads, "cleanup never waits for unavailable authority");
    assert.deepEqual(limited, ["101", "101", "101"], "cleanup keeps the authenticated account's rate limit");
    assert.equal((await worker.fetch(request("leave", { cookie: "" }), env)).status, 401);
    assert.equal((await worker.fetch(request("leave", { origin: "https://other.test" }), env)).status, 403);
    assert.equal((await worker.fetch(request("leave", {}, "GET"), env)).status, 405);
    allow = false;
    assert.equal((await worker.fetch(request("leave"), env)).status, 429);
    allow = true;
    assert.equal((await worker.fetch(request("leave", {}, "POST", "x".repeat(256 * 1024 + 1)), env)).status, 413);
    DB.raw.prepare("UPDATE sessions SET expires_at = 0 WHERE player_id = 101").run();
    assert.equal((await worker.fetch(request("leave"), env)).status, 401);
    assert.equal(forwarded.length, 3, "refused cleanup requests never reach the Room");
    assert.equal(calls, reads);
  } finally { DB.raw.close(); }
});
