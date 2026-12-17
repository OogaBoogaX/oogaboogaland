// Characters read from a contributor's own repository (character-repos.js), against the migrations' own SQL in memory
// and a GitHub stood in for: finding <login>/ooga-characters by itself, publishing, the conditional read, keeping the
// last good revision, ownership, withdrawal.
import { memoryD1 } from "./cloudflare-host.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const { syncRepository, syncOnVisit, sweepRepositories, handleCharacterRepos } = await import("../src/character-repos.js");
const { CAP, createReviewsHandler, storeNotice } = await import("../src/review-notices.js");
const BAKED = readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8");
const CANONICAL = JSON.stringify(JSON.parse(BAKED)), DIGEST = createHash("sha256").update(CANONICAL).digest("hex");
const SHA = (n) => String(n).repeat(40).slice(0, 40);

globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => false } };

const bothRooms = digest => ["island", "emberden-aquarium"].map(name => ({ name, changes: [{ handle: "w-s-bitcoin", digest }] }));
const setup = (t) => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url)), told = [];
  DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (100, 'w-s-bitcoin', 0, 0), (200, 'someone', 0, 0)").run();
  const gh = { exists: true, owner: 100, login: "w-s-bitcoin", head: SHA(1), manifest: '{"standard":1,"characters":["w-s-bitcoin"]}', files: { [SHA(1)]: CANONICAL }, calls: [] };
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    gh.calls.push(String(url));
    const u = new URL(url), headers = init.headers || {};
    if (u.host === "api.github.com") {
      if ((u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters") && !gh.exists) return new Response("{}", { status: 404 });
      if (u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters")
        return Response.json({ id: 555, full_name: "w-s-bitcoin/ooga-characters", private: false, visibility: "public", default_branch: "main",
          owner: { type: "User", id: gh.owner, login: gh.login } });
      if (u.pathname === "/repositories/555/commits/HEAD") {
        if (!gh.exists) return new Response("{}", { status: 404 });
        if (!gh.head) return new Response("{}", { status: 409 });
        if (headers["if-none-match"] === `"${gh.head}"`) return new Response(null, { status: 304 });
        return new Response(gh.head);
      }
    }
    if (u.host === "raw.githubusercontent.com") {
      const [, , , sha, ...rest] = u.pathname.split("/"), path = rest.join("/");
      if (path === "ooga.json" && gh.manifest) return new Response(gh.manifest);
      if (path === "characters/w-s-bitcoin/character.json" && gh.files[sha]) return new Response(gh.files[sha]);
    }
    return new Response("missing", { status: 404 });
  };
  t.after(() => { globalThis.fetch = saved; });
  const env = { DB, CHARACTER_REPOS: "1", ROOM: { getByName: name => ({ charactersPublished: async changes => told.push({ name, changes }) }) } };
  return { DB, env, gh, told, me: { id: 100, login: "w-s-bitcoin" } };
};

test("character repos: <login>/ooga-characters is found by itself and publishes its baked character by digest and tells the room", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  const result = await syncRepository(env, me, { force: true });
  assert.equal(result.error, null);
  assert.deepEqual(told, bothRooms(DIGEST));
  const row = DB.raw.prepare("SELECT digest, commit_sha, body, data FROM character_published WHERE handle = 'W-S-BITCOIN'").get();
  assert.equal(row.digest, DIGEST); assert.equal(row.commit_sha, SHA(1)); assert.equal(row.body, "hero-1");
  assert.equal(gunzipSync(row.data).toString(), CANONICAL);
  // The page's built copy carries the same digest (scripts/characters.mjs), so a page built from this file fetches nothing.
  const gen = readFileSync(new URL("../../src/js/characters.gen.js", import.meta.url), "utf8");
  assert.ok(gen.includes(`"${DIGEST}"`), "the build names the digest the Worker publishes");

  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, 555);
  // Unchanged: one conditional request for its head commit by id, a 304, nothing else read or told.
  gh.calls.length = 0; told.length = 0;
  await syncRepository(env, me);
  assert.deepEqual(gh.calls, ["https://api.github.com/repositories/555/commits/HEAD"]);
  assert.deepEqual(told, []);
  // A page's look at /api/me just after asks GitHub nothing.
  await syncOnVisit(env, me);
  assert.equal(gh.calls.length, 1);

  const list = await (await handleCharacterRepos(new Request("https://site.test/api/characters/published"), env, new URL("https://site.test/api/characters/published"))).json();
  assert.deepEqual(list.characters, [{ handle: "w-s-bitcoin", digest: DIGEST, body: "hero-1" }]);
  const url = new URL(`https://site.test/api/characters/published/${DIGEST}`), file = await handleCharacterRepos(new Request(url), env, url);
  assert.equal(file.headers.get("content-encoding"), null);
  assert.match(file.headers.get("cache-control"), /immutable/);
  assert.equal(await file.text(), CANONICAL);
  const freshPath = new URL(`https://site.test/api/characters/published/json/${DIGEST}`);
  const fresh = await handleCharacterRepos(new Request(freshPath), env, freshPath);
  assert.equal(fresh.headers.get("content-encoding"), null);
  assert.equal(await fresh.text(), CANONICAL);
  const off = await handleCharacterRepos(new Request(url), { ...env, CHARACTER_REPOS: "0" }, url);
  assert.equal(off.status, 404);
});

test("character repos: only accepted changed revisions add a private bell receipt", async (t) => {
  const { DB, env, gh, me } = setup(t), notices = [];
  DB.raw.prepare("UPDATE players SET last_login_at = 1").run();
  const notify = (_env, player, notice) => notices.push([player, notice]);
  const sync = () => syncRepository(env, me, { force: true, notify });
  const site = "https://site.test";
  env.SITE_ORIGIN = site;
  let viewer = me.id;
  const handler = createReviewsHandler(async () => ({ player: { id: viewer } }));
  const call = (path = "/api/reviews", method = "GET", body) => {
    const url = new URL(path, site);
    return handler(new Request(url, { method, headers: { origin: site, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, url);
  };
  const list = async () => (await (await call()).json()).reviews;

  await sync();
  const first = notices[0][1];
  assert.equal(notices[0][0], me.id);
  assert.equal(first.state, "character");
  assert.ok(first.id < 0);
  assert.equal(first.title, "w-s-bitcoin");
  assert.equal(first.url, `https://github.com/w-s-bitcoin/ooga-characters/commit/${SHA(1)}`);
  assert.deepEqual(await list(), [first]);

  // A different commit can carry unchanged content; a broken file keeps the last good version.
  Object.assign(gh, { head: SHA(2) }); gh.files[SHA(2)] = CANONICAL;
  await sync();
  const bad = JSON.parse(CANONICAL); bad.geometries[0].verts = "!!!";
  Object.assign(gh, { head: SHA(3) }); gh.files[SHA(3)] = JSON.stringify(bad);
  assert.match((await sync()).error, /^w-s-bitcoin: character:/);
  assert.equal(notices.length, 1);
  assert.deepEqual(await list(), [first]);

  // A valid change relays a second receipt, not a replacement for the first.
  const changed = JSON.parse(CANONICAL); changed.character.lastCommit += 1;
  Object.assign(gh, { head: SHA(4) }); gh.files[SHA(4)] = JSON.stringify(changed);
  assert.equal((await sync()).error, null);
  await sync();
  assert.equal(notices.length, 2);
  const second = notices[1][1];
  assert.ok(second.id < first.id);
  assert.deepEqual((await list()).map((n) => n.id), [second.id, first.id]);

  viewer = 200;
  assert.deepEqual(await list(), []);
  assert.equal((await call("/api/reviews/seen", "POST", { ids: [first.id] })).status, 200);
  assert.equal((await call(`/api/reviews/${second.id}`, "DELETE")).status, 204);
  viewer = me.id;
  assert.ok((await list()).every((n) => !n.seen), "another account cannot read, mark or dismiss either update");
  assert.equal((await call("/api/reviews/seen", "POST", { ids: [first.id] })).status, 200);
  assert.equal((await list()).find((n) => n.id === first.id).seen, true);
  assert.equal((await call(`/api/reviews/${second.id}`, "DELETE")).status, 204);
  assert.deepEqual((await list()).map((n) => n.id), [first.id]);

  gh.manifest = '{"standard":1,"characters":[]}';
  await sync();
  assert.equal(notices.length, 2, "withdrawal does not ring");
  assert.equal((await call("/api/reviews", "DELETE")).status, 204);
  assert.deepEqual(await list(), []);
});

test("character repos: publications and reviews keep a shared 30, in the bell's exact order", async (t) => {
  const now = 1796820000;
  t.mock.method(Date, "now", () => now * 1000);
  const { DB, env, me } = setup(t), pushed = [];
  DB.raw.prepare("UPDATE players SET last_login_at = 1 WHERE id = ?").run(me.id);
  const review = (id) => ({
    id, player: me.id, repo: "oogaboogaland", number: id, title: "Review fixture",
    reviewer: "reviewer", reviewerId: 200, state: "approved", verdict: "", url: "https://github.com/o/repo"
  });
  const character = DB.raw.prepare(`INSERT INTO character_update_notices (id, player_id, created_at, handle, commit_sha, digest, url)
    VALUES (?, ?, ?, 'w-s-bitcoin', ?, ?, 'https://github.com/player/repo/commit/1')`);
  for (let id = 100; id < 100 + CAP; id++) await storeNotice(DB, review(id));
  // An actual publication inherits sequence ID 110, matching a review ID in the same second.
  character.run(109, me.id, now, SHA(6), "temporary");
  DB.raw.prepare("DELETE FROM character_update_notices WHERE id = 109").run();
  await syncRepository(env, me, { force: true, notify: (_env, _id, n) => pushed.push(n.id) });
  const stored = () => DB.raw.prepare(`SELECT id, seen FROM review_notices WHERE player_id = ?1
    UNION ALL SELECT -id, seen FROM character_update_notices WHERE player_id = ?1`).all({ 1: me.id });
  assert.deepEqual(pushed, [-110]);
  assert.equal(stored().length, CAP);
  assert.ok(!stored().some((n) => n.id === 100), "publication writer prunes the oldest review, not just a character row");

  const site = env.SITE_ORIGIN = "https://site.test";
  const handler = createReviewsHandler(async () => ({ player: me }));
  const call = async (path, method = "GET", body) => {
    const url = new URL(path, site);
    return handler(new Request(url, { method, headers: { origin: site, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, url);
  };
  const list = async () => (await (await call("/api/reviews")).json()).reviews;
  const all = await list(), ordered = all.map((n) => n.id);
  assert.equal(all.length, CAP);
  assert.equal(ordered[ordered.indexOf(110) + 1], -110, "equal timestamp and absolute ID have a deterministic tie-break");
  assert.deepEqual([...ordered].sort((a, b) => a - b), stored().map((n) => n.id).sort((a, b) => a - b));

  await call("/api/reviews/seen", "POST", { ids: ordered });
  await call("/api/reviews/129", "DELETE");
  const afterDismiss = await list();
  assert.equal(afterDismiss.length, CAP - 1);
  assert.ok(afterDismiss.every((n) => n.seen), "a dismissal must not reveal previously hidden, unseen rows");

  character.run(111, me.id, now - 1, SHA(7), "older");
  await storeNotice(DB, review(500));
  assert.equal(stored().length, CAP);
  assert.ok(stored().some((n) => n.id === -110));
  assert.ok(!stored().some((n) => n.id === -111), "review writer prunes the oldest character receipt");
});

test("character repos: a broken revision keeps the last good one and says why", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  await syncRepository(env, me, { force: true });
  told.length = 0;
  const broken = JSON.parse(CANONICAL); broken.geometries[0].verts = "!!!";
  Object.assign(gh, { head: SHA(2), etag: '"e2"' }); gh.files[SHA(2)] = JSON.stringify(broken);
  const result = await syncRepository(env, me);
  assert.match(result.error, /^w-s-bitcoin: character: /);
  assert.deepEqual(told, []);
  assert.equal(DB.raw.prepare("SELECT digest FROM character_published").get().digest, DIGEST);
  assert.equal(DB.raw.prepare("SELECT head FROM character_repos").get().head, SHA(2));
});

test("character repos: only the owner's own characters, from a repository that is still theirs", async (t) => {
  const { DB, env, gh, me } = setup(t);
  gh.owner = 999;
  assert.match((await syncRepository(env, me, { force: true })).error, /must be public and belong to your own account/);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  // A repository whose owner is not the character's login.
  Object.assign(gh, { owner: 100, login: "someone-else" });
  assert.match((await syncRepository(env, me, { force: true })).error, /belongs to w-s-bitcoin, not someone-else/);
  // A handle another account has already published.
  gh.login = "w-s-bitcoin";
  DB.raw.prepare("INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at) VALUES ('w-s-bitcoin', 200, ?, 'hero-1', ?, x'00', 0)").run("0".repeat(64), SHA(9));
  assert.match((await syncRepository(env, me, { force: true })).error, /published by another account/);
  // A manifest past the standard.
  DB.raw.prepare("DELETE FROM character_published").run();
  gh.manifest = '{"standard":1,"characters":["a","b","c","d","e"]}';
  assert.match((await syncRepository(env, me, { force: true })).error, /ooga\.json must be/);
});

test("character repos: an owner's repository that still names their Ooga's former handle publishes it under the new one", async (t) => {
  const { DB, env, gh, told, me } = setup(t), data = JSON.parse(BAKED);
  const text = JSON.stringify({ ...data, character: { ...data.character, handle: "Bitcoin-Bill", github: "Bitclank-Bill" } });
  let served = text;
  DB.raw.prepare("UPDATE players SET login = 'Bitclank-Bill' WHERE id = 100").run();
  me.login = gh.login = "Bitclank-Bill";
  gh.manifest = '{"standard":1,"characters":["Bitcoin-Bill"]}';
  const through = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url).endsWith("/characters/Bitcoin-Bill/character.json") ? new Response(served)
    : through(String(url).replace("/repos/Bitclank-Bill/", "/repos/w-s-bitcoin/"), init);
  assert.equal((await syncRepository(env, me, { force: true })).error, null);
  const cast = JSON.parse(readFileSync(new URL("../src/characters.gen.json", import.meta.url), "utf8")), bill = cast.find((c) => c.github_login === "Bitclank-Bill").handle;
  assert.equal(DB.raw.prepare("SELECT handle FROM character_published").get().handle, bill);
  assert.equal(told[0].changes[0].handle, bill);
  // A file from before the owner's account was renamed, with no `github` line or the login they had then.
  for (const github of [undefined, "Bitcoin-Bill"]) {
    const { github: _, ...character } = JSON.parse(text).character;
    served = JSON.stringify({ ...data, character: { ...character, ...(github ? { github } : {}) } });
    assert.equal((await syncRepository(env, me, { force: true })).error, null);
    assert.equal(DB.raw.prepare("SELECT digest FROM character_published").get().digest, createHash("sha256").update(served).digest("hex"));
  }
  // Published under the name the cast does not have, either side of the file's own rename: moved with nothing pushed.
  const digest = DB.raw.prepare("SELECT digest FROM character_published").get().digest;
  for (const name of ["Bitcoin-Bill", "Bitclank-Bill"]) {
    DB.raw.prepare("UPDATE character_published SET handle = ?").run(name);
    told.length = 0;
    await syncRepository(env, me);
    assert.deepEqual(DB.raw.prepare("SELECT handle, digest FROM character_published").all().map((r) => [r.handle, r.digest]), [[bill, digest]]);
    assert.deepEqual(told, name === bill ? [] : ["island", "emberden-aquarium"].map((room) => ({ name: room, changes: [{ handle: bill, digest }] })));
  }
  served = text;
  // The former handle is that owner's alone: somebody else whose login it is has no claim on the Ooga.
  DB.raw.prepare("DELETE FROM character_published").run();
  gh.login = me.login = "bc1gui"; gh.manifest = '{"standard":1,"characters":["Bitcoin-Bill"]}';
  assert.match((await syncRepository(env, me, { force: true })).error, /belongs to Bitclank-Bill, not bc1gui/);
});

test("character repos: a character the manifest stops naming is withdrawn", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  await syncRepository(env, me, { force: true });
  told.length = 0;
  Object.assign(gh, { head: SHA(3), etag: '"e3"', manifest: '{"standard":1,"characters":["kortik-ii"]}' });
  const result = await syncRepository(env, me);
  assert.match(result.error, /kortik-ii/);
  assert.deepEqual(told, bothRooms(null));
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  // Deleting the account deletes its link and anything it published.
  DB.raw.prepare("DELETE FROM players WHERE id = 100").run();
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_repos").get().n, 0);
});

test("character repos: no repository costs one look a day, and one that goes away withdraws what it published", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  gh.exists = false;
  await syncOnVisit(env, me);
  assert.deepEqual(gh.calls, ["https://api.github.com/repos/w-s-bitcoin/ooga-characters"]);
  assert.deepEqual({ ...DB.raw.prepare("SELECT repo_id, error FROM character_repos").get() }, { repo_id: null, error: null });
  await syncOnVisit(env, me);
  assert.equal(gh.calls.length, 1, "looked for again only after a day");
  // Made since: found the next day.
  gh.exists = true;
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 86400").run();
  await syncOnVisit(env, me);
  assert.deepEqual(told, bothRooms(DIGEST));
  // Deleted (or turned private): everything it published is withdrawn and it is looked for again by name.
  told.length = 0; gh.exists = false;
  await syncRepository(env, me, { force: true });
  assert.deepEqual(told, bothRooms(null));
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, null);
});

// A new revision at a new commit: the same Ooga with another display name.
const revise = (gh, n) => {
  const data = JSON.parse(CANONICAL); data.character.display = `Wicked ${n}`;
  const text = JSON.stringify(data);
  gh.head = SHA(n); gh.files[SHA(n)] = text;
  return createHash("sha256").update(text).digest("hex");
};
const push = (env, headers, body = "{}") => {
  const waits = [], url = new URL("https://site.test/api/characters/push");
  const reply = handleCharacterRepos(new Request(url, { method: "POST", headers: { "x-github-event": "push", ...headers }, body }), env, url, { waitUntil: (p) => waits.push(p) });
  return Promise.resolve(reply).then(async (r) => { await Promise.all(waits); return r; });
};

test("character repos: a push's webhook nudge reads the repository at once, believing nothing it says", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  // Pushed before the Worker had found it: a nudge naming any player's ooga-characters asks GitHub nothing (finding a
  // repository costs the island's token; sign-in does it), so nobody can spend the token by naming accounts.
  const unknown = await push(env, {}, JSON.stringify({ repository: { id: 555, name: "ooga-characters", owner: { id: 100 } } }));
  assert.equal(unknown.status, 202);
  assert.deepEqual(gh.calls, []);
  assert.deepEqual(told, []);
  await syncRepository(env, me);
  assert.deepEqual(told, bothRooms(DIGEST));
  // A later push, named by GitHub's header: read again from GitHub, by its head commit.
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 11").run();
  told.length = 0;
  const digest = revise(gh, 4);
  await push(env, { "x-github-hook-installation-target-id": "555" });
  assert.deepEqual(told, bothRooms(digest));
  // Nudges closer together than NUDGE_GAP_S ask GitHub nothing; one for a repository nobody has asks nothing either.
  gh.calls.length = 0;
  await push(env, { "x-github-hook-installation-target-id": "555" });
  await push(env, { "x-github-hook-installation-target-id": "777" }, JSON.stringify({ repository: { name: "other", owner: { id: 100 } } }));
  assert.deepEqual(gh.calls, []);
  assert.equal((await push(env, { "x-github-event": "ping" })).status, 200);
  // The App's own delivery names the App in its header and the repository in its body, by id.
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 11").run();
  told.length = 0;
  const later = revise(gh, 6);
  await push(env, { "x-github-hook-installation-target-id": "6122782" }, JSON.stringify({ repository: { id: 555 } }));
  assert.deepEqual(told, bothRooms(later));
  // Too many nudges from one address are refused before anything is read.
  let left = 1;
  const limited = { ...env, CHARACTER_PUSH_LIMITER: { limit: async () => ({ success: left-- > 0 }) } };
  assert.equal((await push(limited, { "x-github-hook-installation-target-id": "555" })).status, 202);
  assert.equal((await push(limited, { "x-github-hook-installation-target-id": "555" })).status, 429);
});

test("character repos: nudges never keep a player's Save or Check now refusing", async (t) => {
  const { DB, env, me } = setup(t);
  await syncRepository(env, me, { force: true });
  // A nudge moves checked_at to now; the player's own throttles keep a timestamp of their own.
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 11").run();
  await push(env, { "x-github-hook-installation-target-id": "555" });
  const row = DB.raw.prepare("SELECT checked_at, acted_at FROM character_repos WHERE player_id = 100").get();
  assert.ok(row.checked_at >= Math.floor(Date.now() / 1000) - 1, "the nudge read it");
  assert.equal(row.acted_at, 0, "and left the player's own throttle alone");
});

test("character repos: the room's minute sweep reads connected players' repositories, each at most once a minute", async (t) => {
  const { DB, env, gh, me } = setup(t);
  await syncRepository(env, me, { force: true });
  const heard = [], tell = (_env, changes) => heard.push(...changes);
  assert.equal(await sweepRepositories(env, [100, 200], tell), 0, "read just now");
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 60").run();
  const digest = revise(gh, 5);
  assert.equal(await sweepRepositories(env, [100, 200], tell), 1);
  assert.deepEqual(heard, [{ handle: "w-s-bitcoin", digest }]);
  gh.calls.length = 0;
  assert.equal(await sweepRepositories(env, [100], tell), 0);
  assert.deepEqual(gh.calls, []);
});

test("character repos: deleting the account deletes what was kept for its repository", async (t) => {
  const { DB, env, me } = setup(t);
  await syncRepository(env, me, { force: true });
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM character_published WHERE player_id = 100").get().n, 1);
  DB.raw.prepare("DELETE FROM players WHERE id = 100").run();
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM character_repos WHERE player_id = 100").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM character_published WHERE player_id = 100").get().n, 0);
});

test("character repos: a sweep reads at most a few accounts, the longest unread first", async (t) => {
  const { DB, env } = setup(t);
  const now = Math.floor(Date.now() / 1000);
  for (let i = 1; i <= 7; i++) {
    DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?, ?, 0, 0)").run(1000 + i, `p${i}`);
    DB.raw.prepare("INSERT INTO character_repos (player_id, repo_id, repo, head, verified_at, checked_at) VALUES (?, ?, ?, ?, ?, ?)").run(1000 + i, 9000 + i, `p${i}/ooga-characters`, SHA(1), now, now - 100 - i);
  }
  const read = await sweepRepositories(env, [1001, 1002, 1003, 1004, 1005, 1006, 1007], () => {});
  assert.equal(read, 4);
  const untouched = DB.raw.prepare("SELECT player_id FROM character_repos WHERE player_id > 1000 AND checked_at < ? ORDER BY player_id").all(now - 50).map((r) => r.player_id);
  assert.deepEqual(untouched, [1001, 1002, 1003], "the four read longest ago went first");
});

// The island's GitHub App, stood in for: its JWT checked, a token for one repository, the contents API written to.
const { generateKeyPairSync, createVerify } = await import("node:crypto");
const { saveCharacter } = await import("../src/character-repos.js");
const KEY = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const withApp = (t, setupResult) => {
  const { env, gh } = setupResult, inner = globalThis.fetch;
  Object.assign(gh, { installed: true, blob: "b1", writes: [], jwts: [], tokens: [] });
  Object.assign(env, { CHARACTER_APP_ID: "7", CHARACTER_APP_KEY: KEY.privateKey, CHARACTER_APP_SLUG: "ooga-booga-land", SITE_ORIGIN: "https://site.test" });
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), auth = init.headers?.authorization || "";
    if (u.host === "api.github.com" && u.pathname === "/repos/w-s-bitcoin/ooga-characters/installation") {
      gh.jwts.push(auth.slice(7));
      return gh.installed ? Response.json({ id: 9 }) : new Response("{}", { status: 404 });
    }
    if (u.host === "api.github.com" && u.pathname === "/app/installations/9/access_tokens") { gh.tokens.push(JSON.parse(init.body)); return Response.json({ token: "t1" }); }
    if (u.host === "api.github.com" && u.pathname.startsWith("/repos/w-s-bitcoin/ooga-characters/contents/")) {
      assert.equal(auth, "Bearer t1");
      const path = u.pathname.slice("/repos/w-s-bitcoin/ooga-characters/contents/".length);
      if (init.method === "PUT") {
        const body = JSON.parse(init.body), text = Buffer.from(body.content, "base64").toString();
        gh.writes.push({ path, sha: body.sha || null, author: body.author, message: body.message });
        if (path === "ooga.json") gh.manifest = text;
        else { if ((body.sha || null) !== gh.blob) return new Response("{}", { status: 409 }); gh.head = SHA(gh.writes.length + 6); gh.files[gh.head] = text; gh.blob = "b" + gh.writes.length; }
        return Response.json({ commit: { sha: gh.head } });
      }
      if (!(path === "ooga.json" ? gh.manifest : gh.blob)) return new Response("{}", { status: 404 });
      if (path === "ooga.json") return Response.json({ type: "file", sha: "m1", encoding: "base64", content: Buffer.from(gh.manifest).toString("base64") });
      return Response.json({ type: "file", sha: gh.blob, encoding: "base64", content: "" });
    }
    return inner(url, init);
  };
  t.after(() => { globalThis.fetch = inner; });
};
const saving = (env, me, body) => saveCharacter(new Request("https://site.test/api/characters/repo/save", { method: "POST", body: JSON.stringify(body) }), env, me);

test("character repos: the studio's Save commits through the island's App, as the player, and publishes it at once", async (t) => {
  const s = setup(t), { DB, env, gh, told, me } = s;
  withApp(t, s);
  await syncRepository(env, me, { force: true });
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 60").run();
  told.length = 0;
  const next = JSON.parse(CANONICAL); next.character.display = "Dressed";
  const text = JSON.stringify(next), digest = createHash("sha256").update(text).digest("hex");
  const reply = await saving(env, me, { handle: "w-s-bitcoin", base: DIGEST, character: next });
  assert.equal(reply.status, 200);
  const body = await reply.json();
  assert.equal(body.saved, digest);
  assert.deepEqual(told, bothRooms(digest));
  assert.deepEqual(gh.writes.map((w) => [w.path, w.sha, w.author.email]), [["characters/w-s-bitcoin/character.json", "b1", "100+w-s-bitcoin@users.noreply.github.com"]]);
  // The App's JWT is its own, signed with its key; the token asked for is one repository's contents.
  const [head, claims, signature] = gh.jwts[0].split(".");
  assert.equal(JSON.parse(Buffer.from(claims, "base64url")).iss, "7");
  assert.ok(createVerify("RSA-SHA256").update(`${head}.${claims}`).verify(KEY.publicKey, Buffer.from(signature, "base64url")));
  assert.deepEqual(gh.tokens, [{ repository_ids: [555], permissions: { contents: "write" } }]);
  // Too soon for another save.
  assert.equal((await saving(env, me, { handle: "w-s-bitcoin", base: digest, character: next })).status, 429);
});

test("regression: a repository naming an Ooga by its former handle and its own publishes its own, and Save drops the former one", async (t) => {
  const s = setup(t), { DB, env, gh, told, me } = s, identities = globalThis.BL.contributorIdentities, formerOf = identities.formerOf;
  identities.formerOf = (login) => login === "w-s-bitcoin" ? "old-name" : formerOf(login);
  t.after(() => { identities.formerOf = formerOf; });
  withApp(t, s);
  const before = JSON.stringify({ ...JSON.parse(CANONICAL), character: { ...JSON.parse(CANONICAL).character, handle: "old-name", display: "Before" } });
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url).endsWith("/characters/old-name/character.json") ? new Response(before) : inner(url, init);
  t.after(() => { globalThis.fetch = inner; });
  for (const order of [["w-s-bitcoin", "old-name"], ["old-name", "w-s-bitcoin"]]) {
    gh.manifest = JSON.stringify({ standard: 1, characters: order });
    assert.equal((await syncRepository(env, me, { force: true })).error, null);
    assert.equal(DB.raw.prepare("SELECT digest FROM character_published").get().digest, DIGEST, order.join());
  }
  assert.equal(told.length, 2, "published once, to both rooms");
  const next = JSON.parse(CANONICAL); next.character.display = "Dressed";
  const reply = await saving(env, me, { handle: "w-s-bitcoin", base: DIGEST, character: next }), body = await reply.json();
  assert.equal(reply.status, 200, body.error);
  assert.deepEqual(JSON.parse(gh.manifest), { standard: 1, characters: ["w-s-bitcoin"] });
  assert.deepEqual(body.characters.map((c) => c.digest), [body.saved]);
});

test("rule: a look baked from a character's file before it was renamed can still be made again from it, until the file changes", () => {
  const { reproducible } = globalThis.BL.characterBaked, [now, [before]] = Object.entries(globalThis.BL.contributorIdentities.SOURCES)[0];
  const of = (source, made) => reproducible({ source, baked: { made: { source: made, worn: {} } } });
  assert.deepEqual([of(now, now), of(now, before), of(before, now), of("0".repeat(64), before)], [true, true, false, false]);
});

test("character repos: Save refuses a stale base, a push the island has not read, a file not the player's, and a repository without the App", async (t) => {
  const s = setup(t), { DB, env, gh, me } = s;
  withApp(t, s);
  await syncRepository(env, me, { force: true });
  const again = () => DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 60, acted_at = acted_at - 60, saved_at = saved_at - 60").run();
  const next = JSON.parse(CANONICAL); next.character.display = "Dressed";
  again();
  assert.equal((await saving(env, me, { handle: "w-s-bitcoin", base: "0".repeat(64), character: next })).status, 409);
  // Pushed meanwhile: read first, and the page's base is no longer the newest.
  again();
  const pushed = revise(gh, 3);
  const stale = await saving(env, me, { handle: "w-s-bitcoin", base: DIGEST, character: next });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).digest, pushed);
  assert.equal(gh.writes.length, 0);
  // Someone else's character.
  again();
  const theirs = JSON.parse(CANONICAL); theirs.character.github = "someone";
  assert.equal((await saving(env, me, { handle: "w-s-bitcoin", base: pushed, character: theirs })).status, 422);
  // The App not installed: where to install it.
  again(); gh.installed = false;
  const install = await saving(env, me, { handle: "w-s-bitcoin", base: pushed, character: next });
  assert.equal(install.status, 403);
  assert.equal((await install.json()).install, "https://github.com/apps/ooga-booga-land/installations/new");
  // Not set up at all.
  assert.equal((await saving({ ...env, CHARACTER_APP_KEY: "" }, me, { handle: "w-s-bitcoin", base: pushed, character: next })).status, 503);
});

test("playthrough: moving an Ooga to a repository just made: empty it is refused with what to do, and with only a README the first Save publishes it", async (t) => {
  const s = setup(t), { DB, env, gh, me } = s;
  withApp(t, s);
  Object.assign(gh, { head: null, manifest: null, blob: null, files: {} });
  const next = JSON.parse(CANONICAL), save = () => saving(env, me, { handle: "w-s-bitcoin", base: null, character: next });
  const empty = await save();
  assert.equal(empty.status, 409);
  assert.match((await empty.json()).error, /no commits yet\. Add a README/);
  gh.head = SHA(1);
  DB.raw.prepare("UPDATE character_repos SET saved_at = 0").run();
  // The notice's last step has just checked for the repository: that never holds back the Save after it.
  DB.raw.prepare("UPDATE character_repos SET acted_at = ?").run(Math.floor(Date.now() / 1000));
  // What the notice's last step reads: found, nothing published yet, and the App to save with.
  const sync = await handleCharacterRepos(new Request("https://site.test/api/characters/repo"), env, new URL("https://site.test/api/characters/repo"));
  assert.equal(sync.status, 401, "only for a signed-in account");
  const reply = await save(), body = await reply.json();
  assert.equal(reply.status, 200, body.error);
  assert.equal(body.error, null);
  assert.deepEqual(gh.writes.map((w) => w.path), ["characters/w-s-bitcoin/character.json", "ooga.json"]);
  assert.deepEqual(JSON.parse(gh.manifest), { standard: 1, characters: ["w-s-bitcoin"] });
  assert.equal(body.characters[0].digest, DIGEST);
});

test("rule: the move notice is asked of an Ooga not yet published where the island can save, and says what is missing", async () => {
  globalThis.window = { BL: {} };
  await import("../../src/js/character-move.js");
  const { read, blocked, promptOf } = globalThis.window.BL.characterMove;
  delete globalThis.window;
  const save = { available: true, install: "https://github.com/apps/obl-characters/installations/new" };
  const of = (more) => read({ repository: null, error: null, characters: [], save, ...more }, "Ooga");
  assert.equal(of().needed, true);
  assert.equal(of({ characters: [{ handle: "ooga" }] }).needed, false, "moved");
  assert.deepEqual([of({ save: { available: false, install: null } }).needed, of({ save: { available: false, install: null } }).install], [true, ""], "an agent needs no App");
  assert.equal(read(null, "Ooga").needed, false);
  assert.equal(of({ save: { available: true, install: "javascript:alert(1)" } }).install, "");
  assert.match(blocked(of(), "ooga"), /Do step 1/);
  assert.match(blocked(of({ repository: "ooga/ooga-characters", error: "The repository has no commits yet" }), "ooga"), /is empty/);
  assert.equal(blocked(of({ repository: "ooga/ooga-characters", error: "ooga.json is missing" }), "ooga"), "", "the first Save writes it");
  // The manifest the message dictates is one the reader takes, and its path the one the reader reads.
  const message = promptOf("Ooga", "ooga"), manifest = message.split("\n").find((line) => line.startsWith("{"));
  assert.deepEqual(JSON.parse(manifest), { standard: 1, characters: ["Ooga"] });
  assert.ok(message.includes("characters/Ooga/character.json") && message.includes("ooga/ooga-characters"));
});

test("regression: a page loaded after the message was copied looks for the repository itself; any other asks for nothing", async (t) => {
  const saved = new Map(), stored = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) };
  const node = () => ({ dataset: {}, append() {}, setAttribute() {}, addEventListener() {} });
  const published = { repository: "me/ooga-characters", error: null, characters: [{ handle: "Ooga" }] }, missing = { repository: null, error: null, characters: [] };
  const was = Object.fromEntries(["window", "document", "localStorage", "fetch"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  t.after(() => { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const calls = [];
  set("window", { BL: { net: { state: { me: { id: 7, login: "me" }, characterRepos: true }, ownCharacter: () => ({ handle: "Ooga", source: "x" }), subscribe: () => () => {} } }, setTimeout, clearTimeout });
  set("document", { hidden: false, createElement: node });
  set("localStorage", stored);
  set("fetch", async (path, init) => { calls.push(init.method || "GET"); return Response.json(init.method === "POST" ? published : missing); });
  await import("../../src/js/character-move.js?load");
  const load = async () => { calls.length = 0; const notice = window.BL.characterMove.create({ onChange() {} }); await new Promise((r) => setTimeout(r, 40)); notice.dispose(); return [notice.needed, ...calls]; };
  assert.deepEqual(await load(), [true, "GET"]);
  saved.set("oogaboogaland.move-asked.7", String(Date.now() - 3 * 86400000));
  assert.deepEqual(await load(), [true, "GET"], "long ago");
  saved.set("oogaboogaland.move-asked.7", String(Date.now() - 3600000));
  assert.deepEqual(await load(), [false, "GET", "POST"]);
  assert.equal(saved.size, 0, "and forgotten once it has moved");
});
