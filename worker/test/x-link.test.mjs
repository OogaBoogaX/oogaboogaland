// Linking X (src/x-link.js) over the real migrations, X's own replies stood in for: a profile shows an X account only
// once its owner has signed in with it.
import { memoryD1 } from "./cloudflare-host.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { createXLink } = await import("../src/x-link.js");
const { readProfile, saveProfile } = await import("../src/profiles.js");
const SITE = "https://site.test";

const setup = () => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  for (const [id, login] of [[7, "zz-alice"], [8, "zz-bob"]]) DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?, ?, 1, 1)").run(id, login);
  const env = { DB, SITE_ORIGIN: SITE, X_CLIENT_ID: "client", X_CLIENT_SECRET: "secret" };
  const at = { player: { id: 7, login: "zz-alice" }, character: { handle: "zz-alice" } };
  const calls = [];
  const handle = createXLink({ session: async () => at.player ? at : null, fetcher: async (url) => {
    calls.push(String(url));
    return String(url).includes("/users/me") ? Response.json({ data: { id: "42", username: "satoshi", name: "S" } }) : Response.json({ access_token: "token" });
  } });
  const ask = (path, method = "GET", headers = {}) => handle(new Request(SITE + path, { method, headers }), env, new URL(SITE + path), null);
  const start = async () => {
    const res = await ask("/auth/x/link", "POST", { origin: SITE });
    return { cookie: res.headers.get("set-cookie").split(";")[0], url: new URL((await res.json()).url) };
  };
  const back = async ({ cookie, url }, query = `code=code&state=${url.searchParams.get("state")}`) => (await ask(`/auth/x/callback?${query}`, "GET", { cookie })).headers.get("location");
  return { env, at, ask, start, back, calls };
};

test("rule: a typed X handle is never kept, and one signed in with is shown until it is disconnected", async () => {
  const { env, ask, start, back } = setup();
  const typed = await saveProfile(env, { id: 7, login: "zz-alice", character: "zz-alice" }, { revision: 0, bio: "Hi", x: "someone_else" });
  assert.equal(typed.status, 200);
  assert.equal(typed.profile.x, undefined);
  const went = await start();
  assert.equal(went.url.origin, "https://x.com");
  assert.equal(went.url.searchParams.get("redirect_uri"), `${SITE}/auth/x/callback`);
  assert.equal(await back(went), "/?xlink=linked");
  assert.equal((await readProfile(env, "zz-alice")).x, "satoshi");
  const removed = await (await ask("/auth/x/link", "DELETE", { origin: SITE })).json();
  assert.equal(removed.profile.x, undefined);
  assert.equal(removed.profile.bio, "Hi");
});

test("rule: a link finishes only for the player and the browser that started it", async () => {
  const { env, at, ask, start, back, calls } = setup();
  assert.equal((await ask("/auth/x/link", "POST", { origin: "https://evil.example" })).status, 403);
  const went = await start();
  assert.equal(await back(went, "code=code&state=other"), "/?xlink=failed");
  assert.equal(await back({ ...went, cookie: "" }), "/?xlink=failed");
  assert.equal(await back(went, `error=access_denied&state=${went.url.searchParams.get("state")}`), "/?xlink=denied");
  at.player = { id: 8, login: "zz-bob" };
  assert.equal(await back(went), "/?xlink=failed");
  assert.equal(calls.length, 0, "X is not asked");
  assert.equal((await readProfile(env, "zz-bob")).x, undefined);
});

test("rule: the callback is limited as the start is, so a made-up cookie can't spend calls to X", async () => {
  const { env, start, back, calls } = setup();
  const went = await start();
  env.AUTH_LIMITER = { limit: async () => ({ success: false }) };
  assert.equal(await back(went), "/?xlink=rate-limited");
  assert.equal(calls.length, 0);
});

test("rule: a custom link shows no X account, only a post", () => {
  const error = (url) => globalThis.BL.profilePolicy.clean({ links: [{ url }] }).errors["links.0"];
  for (const url of ["https://x.com/satoshi", "https://x.com/satoshi/with_replies", "https://x.com/i/user/42", "https://x.com/intent/user?screen_name=satoshi",
    "https://mobile.twitter.com/satoshi", "https://X.com./satoshi", "https://x.com/satoshi/status/1/../.."]) assert.ok(error(url), url);
  for (const url of ["https://x.com/satoshi/status/123", "https://twitter.com/satoshi/status/123/photo/1?s=20", "https://x.com/i/web/status/123", "https://netflix.com/satoshi"])
    assert.equal(error(url), undefined, url);
});

test("rule: one X account shows on one profile, the last to sign in with it", async () => {
  const { env, at, start, back } = setup();
  await back(await start());
  at.player = { id: 8, login: "zz-bob" };
  assert.equal(await back(await start()), "/?xlink=linked");
  assert.equal((await readProfile(env, "zz-bob")).x, "satoshi");
  assert.equal((await readProfile(env, "zz-alice")).x, undefined);
});
