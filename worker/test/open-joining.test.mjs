// Joining without a pull request (open-joining.js), over the migrations' own SQL: who may sign in, whose name is whose,
// publishing from a newcomer's repository with its limits, the lists a page reads, reports, moderation and pauses.
import { memoryD1 } from "./cloudflare-host.mjs";
import { routeFixture } from "./routes.mjs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const { deletePlayer } = await import("../src/db.js");
const { syncRepository, forgetFiles, handleCharacterRepos, checkCharacter, dropRenamed, PUBLISH_PER_DAY } = await import("../src/character-repos.js");
const SITE = "https://site.test", MIGRATIONS = new URL("../migrations/", import.meta.url);
const CAST = [{ handle: "Cave-Name", github_login: "real-owner", display: "Grug", joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-01T00:00:00Z" }];
globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => false } };

const callback = () => new Request(`${SITE}/auth/callback?code=code&state=held`, { headers: { cookie: `__Host-obl_oauth=held.${btoa("%2F")}` } });
const github = (login, id) => async (url) => url.includes("access_token") ? Response.json({ access_token: "t" }) : Response.json({ id, login, type: "User" });
const signIn = async (env, login, id) => {
  const routes = routeFixture({ cast: CAST, fetcher: github(login, id) }), request = callback();
  const reply = await routes.handleAuth(request, env, new URL(request.url));
  const token = /__Host-obl_session=([A-Za-z0-9_-]{43})/.exec(reply.headers.get("set-cookie") || "")?.[1] || null;
  return { location: reply.headers.get("location"), token, status: reply.status, worker: routes.worker };
};
const call = async (who, env, path, method = "GET", body) => {
  const reply = await who.worker.fetch(new Request(SITE + path, { method, headers: { origin: SITE, cookie: `__Host-obl_session=${who.token}` },
    ...(body ? { body: JSON.stringify(body) } : {}) }), env, { waitUntil: () => {} });
  return { status: reply.status, body: await reply.json() };
};
const environment = (extra = {}) => ({ SITE_ORIGIN: SITE, DB: memoryD1(MIGRATIONS), OPEN_JOINING: "1", ...extra });

test("rule: anyone with a GitHub account signs in and has an Ooga named by their login; a cast Ooga's name stays its own", async () => {
  const env = environment();
  const me = await signIn(env, "Brand-New", 501);
  assert.equal(me.location, "/");
  const answer = (await call(me, env, "/api/me")).body;
  assert.equal(answer.character.handle, "brand-new");
  assert.equal(answer.character.player, true, "a player, not a contributor");
  assert.ok(answer.character.lastCommit * 1000 < Date.now() - 3600000, "a visitor's slow clock still takes it");
  assert.equal(answer.openJoining, true);
  assert.equal((await signIn(env, "cave-name", 502)).location, "/?signin=name-taken");
  assert.equal((await signIn(environment({ OPEN_JOINING: "0" }), "Brand-New", 501)).location, "/?signin=contributor-required");
});

test("rule: pausing joining stops new accounts and nobody who has joined", async () => {
  const env = environment({ TEAM_IDS: "900" });
  const team = await signIn(env, "keeper", 900);
  await signIn(env, "early", 501);
  assert.equal((await call(team, env, "/api/characters/moderation", "POST", { action: "pause", what: "joining" })).status, 200);
  assert.equal((await signIn(env, "late", 502)).location, "/?signin=joining-paused");
  assert.equal((await signIn(env, "early", 501)).location, "/");
  await call(team, env, "/api/characters/moderation", "POST", { action: "resume", what: "joining" });
  assert.equal((await signIn(env, "late", 502)).location, "/");
});

const BAKED = JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8"));
// Use the cast rig with small stand-ins for its detailed head and pet meshes.
// The newcomer budget is smaller than the one for the original cast file.
const small = BAKED.geometries[BAKED.nodes[BAKED.parts.snack].geometry];
for (const id of [BAKED.build.headOpen, BAKED.build.headClosed, BAKED.nodes[BAKED.parts.dog].geometry]) BAKED.geometries[id] = small;
const character = (handle, poke = "hi") => {
  const data = structuredClone(BAKED);
  data.character = { ...data.character, handle, voice: { ...data.character.voice, poke } };
  delete data.character.github; delete data.character.display;
  return JSON.stringify(data);
};
const repository = (t, { bucket = false } = {}) => {
  const DB = memoryD1(MIGRATIONS), told = [], files = new Map(), state = { head: 1, text: character("newcomer"), calls: 0 };
  DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (501, 'Newcomer', 0, 1)").run();
  const sha = () => state.head.toString(16).padStart(40, "0"), saved = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    state.calls++;
    const path = new URL(url).pathname;
    if (path.endsWith("/commits/HEAD")) return init.headers["if-none-match"] === `"${sha()}"` ? new Response(null, { status: 304 }) : new Response(sha());
    if (path.endsWith("/ooga.json")) { state.onManifest?.(); return new Response(JSON.stringify({ standard: 1, characters: state.names || ["newcomer"] })); }
    if (path.endsWith("/character.json")) return new Response(state.text);
    return Response.json({ id: 77, full_name: "Newcomer/ooga-characters", private: false, visibility: "public", owner: { type: "User", id: 501, login: "Newcomer" } });
  };
  t.after(() => { globalThis.fetch = saved; });
  const env = { DB, CHARACTER_REPOS: "1", OPEN_JOINING: "1", ROOM: { getByName: () => ({ charactersPublished: async (c) => told.push(...c) }) } };
  if (bucket) env.CHARACTERS = { put: async (k, v) => { files.set(k, v); }, get: async (k) => files.has(k) ? { arrayBuffer: async () => files.get(k).slice().buffer } : null,
    delete: async (keys) => { for (const k of [].concat(keys)) files.delete(k); } };
  const get = (path) => handleCharacterRepos(new Request(SITE + path), env, new URL(SITE + path));
  return { DB, env, state, told, files, get, me: { id: 501, login: "Newcomer" } };
};

test("playthrough: a newcomer's repository publishes their Ooga with no pull request, asked for by name and never in everyone's list", async (t) => {
  const { env, state, files, get, me } = repository(t, { bucket: true });
  assert.equal((await syncRepository(env, me)).error, null);
  const asked = await (await get("/api/characters/published?handles=newcomer,nobody")).json();
  assert.equal(asked.characters.length, 1);
  assert.deepEqual((await (await get("/api/characters/published")).json()).characters, []);
  const file = await get(`/api/characters/published/json/${asked.characters[0].digest}`);
  assert.equal(await file.text(), state.text);
  assert.equal(files.size, 1);
  state.head = 2; state.text = character("newcomer", "hello again");
  await syncRepository(env, me);
  assert.equal(files.size, 1, "the replaced file is gone");
  await dropRenamed(env, { id: 501, login: "renamed" });
  assert.equal(files.size, 0, "a login given up keeps nothing for whoever takes it");
  assert.equal((await get(`/api/characters/published?handles=${Array.from({ length: 41 }, (_, i) => "a" + i)}`)).status, 400);
});

test("rule: a newcomer publishes only under their own login, with no display name and within the joining budget", () => {
  const refused = (text, handle, login) => { try { checkCharacter(text, handle, login, true); return null; } catch (e) { return e.message; } };
  assert.equal(refused(character("newcomer"), "newcomer", "Newcomer"), null);
  assert.match(refused(character("newcomer"), "newcomer", "thief"), /belongs to/);
  assert.match(refused(character("Newcomer"), "Newcomer", "Newcomer"), /lower case/);
  const named = JSON.parse(character("newcomer")); named.character.display = "w-s-bitcoin";
  assert.match(refused(JSON.stringify(named), "newcomer", "newcomer"), /display/);
  const heavy = JSON.parse(character("newcomer")), g = heavy.geometries.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
  while (heavy.geometries.length < 90) heavy.geometries.push(g);
  const verts = heavy.geometries.reduce((n, x) => n + Buffer.from(x.verts, "base64").length / 12, 0);
  assert.ok(verts > 40000);
  assert.match(refused(JSON.stringify(heavy), "newcomer", "newcomer"), /too detailed|larger/);
  assert.throws(() => checkCharacter(character("newcomer"), "newcomer", "newcomer"), /not in the island's cast/);
});

test("rule: an account publishes so many revisions a day, and its newest is read the day after", async (t) => {
  const { DB, env, state, me } = repository(t);
  for (let i = 1; i <= PUBLISH_PER_DAY; i++) { state.head = i; state.text = character("newcomer", `line ${i}`); assert.equal((await syncRepository(env, me)).error, null); }
  state.head++; state.text = character("newcomer", "one too many");
  assert.match((await syncRepository(env, me)).error, /the most a day/);
  DB.raw.prepare("UPDATE character_repos SET publish_day = publish_day - 1").run();
  const next = await syncRepository(env, me);
  assert.equal(next.error, null); assert.equal(next.changes.length, 1);
});

test("rule: once GitHub's limit is spent no read asks it again until it lifts", async (t) => {
  const { env, state, me } = repository(t), real = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = async () => { asked++; return new Response("", { status: 429, headers: { "retry-after": "1" } }); };
  await syncRepository(env, me); await syncRepository(env, me);
  assert.equal(asked, 1);
  globalThis.fetch = real;
  await new Promise((done) => setTimeout(done, 1050));
  assert.equal((await syncRepository(env, me)).error, null);
  assert.ok(state.calls > 0);
});

test("rule: players report, only the team acts, and a block takes the character off until it is lifted", async (t) => {
  const { DB, env: base, told, me } = repository(t);
  await syncRepository(base, me);
  const env = { ...base, SITE_ORIGIN: SITE, TEAM_IDS: "900, 901" };
  const saved = globalThis.fetch;
  const team = await signIn(env, "keeper", 900), player = await signIn(env, "bystander", 502);
  DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (901, 'other-keeper', 0, 1)").run();
  assert.equal((await call(player, env, "/api/characters/report", "POST", { handle: "newcomer", reason: "look" })).status, 200);
  assert.equal((await call(player, env, "/api/characters/report", "POST", { handle: "newcomer", reason: "words" })).status, 200);
  assert.equal((await call(player, env, "/api/characters/moderation")).status, 404);
  assert.equal((await call(player, env, "/api/characters/moderation", "POST", { action: "ban", handle: "newcomer" })).status, 404);
  assert.deepEqual((await call(team, env, "/api/characters/moderation")).body.reports.map((r) => [r.login, r.reporters, r.reasons]), [["Newcomer", 1, "words"]]);
  assert.equal((await call(team, env, "/api/characters/moderation", "POST", { action: "ban", handle: "other-keeper" })).status, 403);
  await call(team, env, "/api/characters/moderation", "POST", { action: "block", handle: "newcomer", reason: "words" });
  assert.deepEqual(told.at(-1), { handle: "newcomer", digest: null });
  globalThis.fetch = saved;
  assert.match((await syncRepository(env, me)).error, /moderator/);
  await call(team, env, "/api/characters/moderation", "POST", { action: "unblock", handle: "newcomer" });
  assert.equal((await syncRepository(env, me)).changes.length, 1);
  await call(team, env, "/api/characters/moderation", "POST", { action: "ban", handle: "bystander" });
  assert.equal((await call(player, env, "/api/me")).body.player, null);
  assert.equal((await signIn(env, "bystander", 502)).status, 403);
});

test("rule: what the page poses every frame is checked before a character is published", () => {
  const { validate } = globalThis.BL.characterBaked, broken = (change) => { const data = JSON.parse(character("newcomer")); change(data); return validate(data); };
  assert.equal(broken(() => {}), null);
  // A mesh reaching six units, of as many corners and faces as asked; its index in the file.
  const wide = (d, corners = 3, faces = 1) => {
    const v = new Float32Array(corners * 3); v.set([6, 0, 0, 0, 6, 0, 0, 0, 6]);
    const b64 = (a) => Buffer.from(a.buffer).toString("base64");
    d.geometries.push({ verts: b64(v), sizes: b64(new Uint8Array(faces).fill(3)), index: b64(Uint32Array.from({ length: faces * 3 }, (_, i) => i % 3)), colors: b64(new Uint8Array(faces * 3)) });
    return d.geometries.length - 1;
  };
  for (const [name, change] of Object.entries({
    "gunBananas as a node": (d) => { d.parts.gunBananas = 5; }, "a missing arm": (d) => { delete d.parts.forearmL; }, "a list for a node": (d) => { d.parts.club = [d.parts.club]; },
    "a head off the root": (d) => { d.parts.head = d.parts.snack; }, "an unknown part": (d) => { d.parts.wing = 1; }, "a bodiless torso": (d) => { delete d.nodes[d.parts.torso].geometry; },
    "a jetpack with no flame": (d) => { d.parts.jetpack = d.parts.gun; }, "a nunchaku with no chain": (d) => { d.character.look.nunchaku = true; },
    "no elbow": (d) => { delete d.build.elbow; }, "a short fist": (d) => { d.build.fist.tip.pop(); }, "no club rest": (d) => { d.build.clubRest = {}; }, "no club skin": (d) => { d.build.skins.club = {}; },
    "a height in words": (d) => { d.character.look.height = "tall"; }, "a colour in words": (d) => { d.character.look.skin = "url(x)"; }, "a gun with no rotation": (d) => { delete d.nodes[d.parts.gun].quaternion; }, "fingers with no rotation": (d) => { delete d.nodes[d.parts.fingersL].quaternion; },
    "one node for two parts": (d) => { d.parts.sigil = d.parts.head; }, "a node twice in a list": (d) => { d.parts.nativeHat = [d.parts.face, d.parts.face]; }, "the root as a part": (d) => { d.parts.sigil = 0; },
    "an arm trailing from itself": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: d.parts.club }); d.parts.chuk = d.nodes.length - 1; d.parts.chukTrail = [d.parts.armR]; },
    "a trail off the hand": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: d.parts.club }, { ...d.nodes[d.parts.snack], parent: 0 }); d.parts.chuk = d.nodes.length - 2; d.parts.chukTrail = [d.nodes.length - 1]; },
    "a pet shrunk to nothing": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, scale: [1e-9, 1e-9, 1e-9] }); d.parts.dog = d.nodes.length - 1; },
    "a part turned inside out": (d) => { d.nodes[d.parts.armR].scale[0] = -1; }, "a rotation that is none": (d) => { d.nodes[d.parts.gun].quaternion = [0, 0, 0, 0]; },
    "gear scaled out of sight": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: d.parts.head, scale: [50, 50, 50] }, { ...d.nodes[d.parts.snack], parent: d.nodes.length, scale: [50, 50, 50] }); d.parts.nativeHeadgear = [d.nodes.length - 2]; },
    "one heavy mesh drawn many times": (d) => { const g = wide(d, 3, 9000); while (d.nodes.length < 90) d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, geometry: g }); },
    "a small circle the page opens wide": (d) => { const g = wide(d); d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, scale: [0.02, 0.02, 0.02] }, { ...d.nodes[d.parts.snack], parent: d.nodes.length, position: [0, 0, 0], scale: [50, 50, 50], geometry: g }); d.parts.sigil = d.nodes.length - 2; },
    "a weapon shrunk in the file": (d) => { const g = wide(d); d.nodes[d.parts.club].scale = [0.02, 0.02, 0.02]; d.nodes.push({ ...d.nodes[d.parts.snack], parent: d.parts.club, scale: [50, 50, 50], geometry: g }); },
    "a weapon too big for the other hand": (d) => { d.nodes[d.parts.armL].scale = [50, 50, 50]; },
    "one mesh of many corners drawn many times": (d) => { const g = wide(d, 9000); while (d.nodes.length < 90) d.nodes.push({ ...d.nodes[d.parts.snack], parent: d.parts.head, geometry: g }); },
    "a light mesh with a heavy twin": (d) => { const g = wide(d), twin = wide(d, 3, 9000); d.build.tint = [[g, twin]]; while (d.nodes.length < 90) d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, geometry: g }); },
    "a twin of a twin": (d) => { const g = wide(d), via = wide(d), twin = wide(d, 3, 9000); d.build.tint = [[g, via], [via, twin]]; while (d.nodes.length < 90) d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, geometry: g }); },
    "a rifle slung a mile behind": (d) => { d.build.back = 900; }, "a weapon held a mile off": (d) => { d.build.clubRest.z = -900; }, "a charm that drops a mile": (d) => { d.nodes[d.parts.snack].flatDrop = 9; },
    "a big pet's pack set far off": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, scale: [8, 8, 8], packAt: { y: 3, z: 3, scale: 3 } }); d.parts.dog = d.nodes.length - 1; },
    "a pet's pack turned inside out": (d) => { d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, scale: [8, 8, 8], packAt: { y: 0, z: 0, scale: -3 } }); d.parts.dog = d.nodes.length - 1; },
    "a pet the wardrobe enlarges past the reach": (d) => { const g = wide(d); d.nodes.push({ ...d.nodes[d.parts.snack], parent: 0, position: [0, 0, 0], scale: [1.8, 1.8, 1.8], geometry: g, packAt: { y: 0, z: 0, scale: 0.01 } }); d.parts.dog = d.nodes.length - 1; },
    "a stock rifle swapped onto a scaled node": (d) => { d.hooks = d.hooks.filter((h) => h !== "gear"); d.nodes[d.parts.gunBody].scale = [20, 20, 20]; d.nodes[d.parts.gunBody].position = [0, 0, 0]; d.geometries[d.nodes[d.parts.gunBody].geometry].verts = Buffer.from(new Float32Array([0.01, 0, 0, 0, 0.01, 0, 0, 0, 0.01]).buffer).toString("base64"); d.geometries[d.nodes[d.parts.gunBody].geometry].sizes = Buffer.from([3]).toString("base64"); d.geometries[d.nodes[d.parts.gunBody].geometry].index = Buffer.from(new Uint32Array([0, 1, 2]).buffer).toString("base64"); d.geometries[d.nodes[d.parts.gunBody].geometry].colors = Buffer.from([1, 1, 1]).toString("base64"); delete d.geometries[d.nodes[d.parts.gunBody].geometry].emissive; delete d.geometries[d.nodes[d.parts.gunBody].geometry].normals; },
    "half a bare head": (d) => { d.bare = { headOpen: d.build.headOpen }; },
  })) assert.ok(broken(change), name);
});

test("rule: a held-back account still withdraws what its manifest no longer names, and nothing new is published", async (t) => {
  const { DB, env, state, files, me } = repository(t, { bucket: true });
  await syncRepository(env, me);
  DB.raw.prepare("UPDATE character_repos SET publish_count = ?").run(PUBLISH_PER_DAY);
  state.head = 2; state.text = character("newcomer", "later");
  assert.match((await syncRepository(env, me)).error, /the most a day/);
  assert.equal(files.size, 1, "the last good one stays");
  state.head = 3; state.names = ["someone-else"];
  const gone = await syncRepository(env, me);
  assert.deepEqual(gone.changes, [{ handle: "newcomer", digest: null }]);
  assert.match(gone.error, /the most a day/);
  assert.equal(files.size, 0);
  state.names = null;
  DB.raw.prepare("UPDATE character_repos SET publish_day = publish_day - 1").run();
  assert.equal((await syncRepository(env, me)).changes.length, 1, "the same commit is read once it may be");
});

test("rule: taking the only character out of the manifest withdraws it, and naming it again brings it back", async (t) => {
  const { DB, env, state, files, me } = repository(t, { bucket: true });
  await syncRepository(env, me);
  state.head = 2; state.names = [];
  const gone = await syncRepository(env, me);
  assert.deepEqual([gone.changes, gone.error, files.size], [[{ handle: "newcomer", digest: null }], null, 0]);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM character_published").get().n, 0);
  state.head = 3; state.names = null;
  assert.equal((await syncRepository(env, me)).changes.length, 1);
});

test("rule: a block set while a repository is being read publishes nothing from it", async (t) => {
  const { DB, env, state, files, me } = repository(t, { bucket: true });
  state.onManifest = () => DB.raw.prepare("INSERT OR IGNORE INTO character_blocks (player_id, reason, blocked_by, blocked_at) VALUES (501, 'look', 900, 1)").run();
  const read = await syncRepository(env, me);
  assert.deepEqual([read.changes, files.size], [[], 0]);
  assert.match(read.error, /moderator/);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM character_published").get().n + DB.raw.prepare("SELECT count(*) AS n FROM character_update_notices").get().n, 0);
  state.onManifest = null;
  DB.raw.prepare("DELETE FROM character_blocks").run();
  assert.equal((await syncRepository(env, me)).changes.length, 1, "read again once the block is lifted");
});

test("rule: an account whose files cannot be deleted stays, to be deleted again", async (t) => {
  const { DB, env: base, files, me } = repository(t, { bucket: true }), env = { ...base, SITE_ORIGIN: SITE, ROOM: { getByName: () => ({ charactersPublished: async () => {}, forgetVoiceLinks: async () => {}, forgetEquipment: async () => {} }) } };
  await syncRepository(env, me);
  const saved = globalThis.fetch, who = await signIn(env, "Newcomer", 501), remove = env.CHARACTERS.delete;
  globalThis.fetch = saved;
  const ask = () => who.worker.fetch(new Request(`${SITE}/api/me`, { method: "DELETE", headers: { origin: SITE, cookie: `__Host-obl_session=${who.token}` } }), env, { waitUntil: () => {} });
  env.CHARACTERS.delete = async () => { throw new Error("away"); };
  assert.equal((await ask()).status, 503);
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM players WHERE id = 501").get().n, 1);
  env.CHARACTERS.delete = remove;
  assert.equal((await ask()).status, 204);
  assert.deepEqual([files.size, DB.raw.prepare("SELECT count(*) AS n FROM players WHERE id = 501").get().n], [0, 0]);
});

test("rule: a file published while its account is being deleted goes with the account, whichever is first", async (t) => {
  const { DB, env: base, state, files, me } = repository(t, { bucket: true }), env = { ...base, SITE_ORIGIN: SITE, ROOM: { getByName: () => ({ charactersPublished: async () => {}, forgetVoiceLinks: async () => {}, forgetEquipment: async () => {} }) } };
  await syncRepository(env, me);
  // The account goes while the new revision is being stored.
  const put = env.CHARACTERS.put.bind(env.CHARACTERS);
  env.CHARACTERS.put = async (...args) => { await put(...args); await forgetFiles(env, me.id); await deletePlayer(DB, me.id); };
  state.head = 2; state.text = character("newcomer", "later");
  await syncRepository(env, me).catch(() => {});
  assert.equal(files.size, 0, "stored after the account went");
});

test("rule: a revision published between an account's files and its rows being deleted goes too", async (t) => {
  const { DB, env: base, state, files, me } = repository(t, { bucket: true }), env = { ...base, SITE_ORIGIN: SITE, ROOM: { getByName: () => ({ charactersPublished: async () => {}, forgetVoiceLinks: async () => {}, forgetEquipment: async () => {} }) } };
  await syncRepository(env, me);
  const saved = globalThis.fetch, who = await signIn(env, "Newcomer", 501), remove = env.CHARACTERS.delete.bind(env.CHARACTERS);
  globalThis.fetch = saved;
  env.CHARACTERS.delete = async (keys) => {
    env.CHARACTERS.delete = remove;
    await remove(keys);
    state.head = 2; state.text = character("newcomer", "later");
    assert.equal((await syncRepository(env, me, { force: true })).changes.length, 1);
  };
  const reply = await who.worker.fetch(new Request(`${SITE}/api/me`, { method: "DELETE", headers: { origin: SITE, cookie: `__Host-obl_session=${who.token}` } }), env, { waitUntil: () => {} });
  assert.deepEqual([reply.status, files.size, DB.raw.prepare("SELECT count(*) AS n FROM character_published").get().n], [204, 0, 0]);
});

test("rule: only the cast's sayings are read, whatever case their login is kept in", async () => {
  const { readSayings } = await import("../src/profiles.js"), DB = memoryD1(MIGRATIONS);
  const [own] = (await import("../src/characters.gen.json", { with: { type: "json" } })).default, login = own.github_login || own.handle;
  for (const [id, name] of [[1, login.toUpperCase()], [2, "newcomer"]]) {
    DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?, ?, 1, 1)").run(id, name);
    DB.raw.prepare("INSERT INTO player_profiles (player_id, character, body, revision, updated_at) VALUES (?, ?, ?, 1, 1)").run(id, name, JSON.stringify({ sayings: ["hm"] }));
  }
  assert.deepEqual(await readSayings({ DB }), { [own.handle.toLowerCase()]: ["hm"] });
});

// A body load includes asynchronous Web Crypto work. Wait for that read and the
// registry microtasks it starts, except when the test deliberately holds a reply.
const turn = () => new Promise(done => setImmediate(done));
const settleReads = BL => {
  const read = BL.characterBaked.read;
  let last;
  BL.characterBaked = { ...BL.characterBaked, read: (...args) => (last = read(...args)) };
  return async () => {
    await turn();
    if (last) await Promise.allSettled([last]);
    await turn();
  };
};
const hash = text => createHash("sha256").update(text).digest("hex");
test("rule: the page shares, cancels and prioritizes personal reads, admitting only one expensive turn each frame", async () => {
  const frames = [], reads = [];
  const context = createContext({ AbortController, requestAnimationFrame: fn => frames.push(fn), navigator: { deviceMemory: 4 } });
  context.window = context;
  context.BL = { net: { ownCharacter: () => ({ handle: "self" }) }, characterBaked: {
    read: async (pack, json, expected, digest, job) => {
      reads.push(job);
      await context.BL.characterLoads.turn(job);
      return digest;
    }
  } };
  runInContext(readFileSync(new URL("../../src/js/character-loads.js", import.meta.url), "utf8"), context);
  const lane = context.BL.characterLoads;
  const request = (handle, d = handle) => lane.request("/pack", "/json", { handle }, d);
  const step = async () => { assert.equal(frames.length, 1); frames.shift()(); await turn(); };
  const old = request("old"), far = request("far"), near = request("near"), self = request("self");
  const gone = request("gone");
  assert.equal(request("near"), near);
  assert.equal(lane.stats().active, 1);
  assert.equal(lane.stats().waiting, 4);
  lane.view("far", true, { x: 20, z: 0 }, { x: 0, z: 0 });
  lane.view("near", true, { x: 1, z: 0 }, { x: 0, z: 0 });
  lane.forget("gone");
  const fresh = request("old", "updated");
  assert.ok(reads[0].signal.aborted);
  assert.equal(await gone, null);
  assert.equal(await old, null);
  await turn();
  for (const handle of ["self", "near", "far", "old"]) {
    assert.equal(reads.at(-1).handle, handle);
    await step();
    assert.equal(lane.stats().turns, 1);
    await step();
  }
  assert.deepEqual(await Promise.all([self, near, far, fresh]), ["self", "near", "far", "updated"]);
  assert.equal(reads.length, 5);
  assert.equal(lane.stats().active + lane.stats().waiting + frames.length, 0);
});

test("rule: personal model budgets protect the wearer and account for replacement and release", () => {
  const retired = [], frames = [];
  const context = createContext({ navigator: { deviceMemory: 4 }, requestAnimationFrame: fn => frames.push(fn) });
  context.window = context;
  context.BL = { net: { ownCharacter: () => ({ handle: "wearer" }) },
    characterLive: { retire(name) { retired.push(name); lane.release(name); } } };
  runInContext(readFileSync(new URL("../../src/js/character-loads.js", import.meta.url), "utf8"), context);
  const lane = context.BL.characterLoads, { limits } = lane.stats();
  for (const field of ["bytes", "faces", "verts"]) {
    const body = {}, other = {};
    lane.measure(body, { bytes: 1, faces: 1, verts: 1, [field]: limits[field] });
    lane.measure(other, { bytes: 1, faces: 1, verts: 1 });
    assert.ok(lane.admit("visitor", body));
    assert.ok(lane.admit("visitor", body), "the same slot is replaced");
    assert.equal(lane.admit("another", other), false);
    assert.equal(lane.admit("wearer", other, () => false), false, "a failed build cannot displace a good one");
    assert.equal(lane.stats()[field], limits[field]);
    assert.ok(lane.admit("wearer", other));
    assert.equal(lane.admit("visitor", body), false);
    lane.forget("wearer"); lane.forget("visitor"); lane.forget("another");
    assert.equal(lane.stats()[field], 0);
  }
  assert.deepEqual(retired, ["visitor", "visitor", "visitor"]);
  assert.ok(lane.rebuild());
  assert.equal(lane.rebuild(), false);
  frames.shift()();
  assert.ok(lane.rebuild());
});

test("contract: hosted bodies keep the last good revision and only live updates can use a confirmed former handle", async () => {
  let body = character("bitclank-bill");
  const context = createContext({ crypto, TextDecoder, TextEncoder, AbortController, AbortSignal, fetch: async () => new Response(body) });
  context.window = context;
  for (const name of ["math", "contributor-identities", "characters", "character-catalog-schema", "character-baked", "character-loads"])
    runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const { characters, characterBaked } = context.BL, handle = "bitclank-bill", first = hash(body);
  characters.add(JSON.parse(body).character);
  const current = characters.get(handle);
  const stage = (digest = hash(body)) => characterBaked.publishDeferred(handle, "/art/body.json", digest);
  await stage();
  assert.equal(current.digest, first);
  const before = current.baked;
  // Some browsers have a timeout signal but cannot combine signals natively.
  let deadline, transfer;
  context.AbortSignal = { timeout: () => (deadline = new AbortController()).signal };
  const respond = context.fetch;
  context.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    transfer = signal;
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const timed = stage();
  deadline.abort();
  assert.ok(transfer.aborted);
  await timed;
  const withdrawn = stage();
  context.BL.characterLoads.cancel(handle);
  assert.ok(transfer.aborted);
  await withdrawn;
  context.fetch = respond;
  assert.equal(current.baked, before);

  body = character(handle, "another");
  await stage("0".repeat(64));
  assert.equal(current.baked, before);
  body = character("Bitcoin-Bill");
  const live = () => characterBaked.read("/pack", "/json", current, hash(body));
  assert.equal((await live()).character.handle, "Bitcoin-Bill");
  await stage();
  assert.equal(current.baked, before);
  const renamed = JSON.parse(body);
  renamed.character.github = "unrelated";
  body = JSON.stringify(renamed);
  assert.equal(await live(), null);
  body = character(handle, "late");
  const pending = stage();
  context.BL.characterLive = { accepts: () => false };
  await pending;
  assert.equal(current.baked, before);
  assert.equal(current.digest, first);
  delete context.BL.characterLive;
  await stage();
  assert.equal(current.digest, hash(body));
});

test("rule: a newcomer's own character is asked for again when the room returns, and one that cannot be built is never shown", async () => {
  const asked = [], heard = [], subscribers = [];
  const legacy = JSON.parse(character("newcomer"));
  Object.assign(legacy.character.look, { eyeColor: "#abcdef", eyeGlow: 0.5, futureFlag: true, maintainer: true, jetTank: 3, wardrobeKey: "other" });
  let body = JSON.stringify(legacy), build = () => ({}), digest = hash(body), changes = null, movements = null, pets = null, delay = null;
  const me = { handle: "newcomer" }, net = { characterRepos: true, room: "connecting" };
  const context = createContext({ window: {}, crypto, TextDecoder, TextEncoder, URLSearchParams, AbortController, AbortSignal, setTimeout: (fn) => { queueMicrotask(fn); }, fetch: async (url) => {
    asked.push(url);
    if (delay && url.includes("/json/")) await delay;
    return new Response(url.includes("?handles=") ? JSON.stringify({ characters: [{ handle: "newcomer", digest, movements, pets }] }) : url.includes("/json/") ? body : '{"characters":[]}');
  } });
  context.window = context;
  context.BL = { models: { templateFor: () => build(), forgetBaked() {}, forgetCharacter() {} }, net: { remotes: new Map(), ownCharacter: () => context.BL.characters.get(me.handle),
    subscribe: (fn) => subscribers.push(fn), subscribeCharacters: (fn) => { changes = fn; } } };
  for (const name of ["math", "contributor-identities", "characters", "character-catalog-schema", "character-baked", "character-loads", "character-movements", "equipment-wardrobe", "character-live"])
    runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const { characters, characterLive } = context.BL, settle = settleReads(context.BL);
  characters.meet("newcomer");
  characterLive.subscribe((handle) => heard.push(handle));
  const tell = async (room) => { net.room = room; for (const fn of subscribers) fn(net); await settle(); };
  const times = () => asked.filter((url) => url.includes("?handles=")).length;
  await tell("live");
  assert.equal(characters.get("newcomer").digest, digest);
  const baked = characters.get("newcomer").baked;
  const priorTag = characterLive.owner(me.handle, baked);
  assert.equal(JSON.stringify(baked), body, "the original revision is retained");
  const traits = characters.traitsFor(me.handle);
  assert.equal(traits.eyeColor, "#abcdef");
  assert.equal(traits.eyeGlow, 0.5);
  for (const key of ["futureFlag", "maintainer", "jetTank", "wardrobeKey"]) {
    assert.ok(!Object.hasOwn(characters.get(me.handle).look, key));
    assert.ok(!Object.hasOwn(traits, key));
  }
  const budget = context.BL.characterLoads.stats();
  assert.equal(budget.bodies, 1);
  assert.equal(budget.bytes, Buffer.byteLength(body));
  assert.ok(budget.faces > 0 && budget.verts > 0);
  const loop = [[0,0,0,0], [2,3,1,4], [0,0,0,0], [-1,0,1,0]];
  pets = JSON.stringify({ format: 1, active: "crocodile", sizes: { crocodile: 110 } });
  movements = JSON.stringify({ format: 1, idleSeconds: 6, idle: loop, walk: loop, run: loop });
  changes([{ handle: "newcomer", digest }]);
  await settle();
  assert.equal(characterLive.movements(baked).idleSeconds, 6);
  assert.equal(characterLive.pet(baked).species, "crocodile");
  pets = JSON.stringify({ format: 1, active: null, sizes: { crocodile: 110 } });
  changes([{ handle: "newcomer", digest }]);
  await settle();
  assert.equal(characterLive.pet(baked).item, "none");
  assert.equal(characters.get("newcomer").baked, baked, "motion updates leave the rig alone");
  let release;
  delay = new Promise(resolve => { release = resolve; });
  digest = hash(body = character("newcomer", "hello"));
  changes([{ handle: "newcomer", digest }]);
  await turn();
  release();
  await settle();
  assert.equal(asked.filter(url => url.endsWith("/json/" + digest)).length, 1);
  assert.equal(characterLive.movements(characters.get("newcomer").baked).idleSeconds, 6);
  // A Studio save announces a body locally without a room notice.
  digest = hash(body = character("newcomer", "saved"));
  await characterLive.want(me.handle, digest);
  await settle();
  const saved = characters.get("newcomer").baked;
  assert.equal(characters.get("newcomer").digest, digest);
  assert.equal(characterLive.movements(saved).idleSeconds, 6);
  assert.equal(characterLive.pet(saved).item, "none");
  pets = movements = null;
  const first = times();
  await tell("connecting"); await tell("live");
  assert.equal(times(), first + 1);
  assert.equal(characterLive.movements(saved), undefined);
  assert.equal(characterLive.pet(saved), undefined);
  const shown = characters.get("newcomer"), before = heard.length;
  // A valid body for the right owner still has to match the announced revision.
  body = character("newcomer", "different");
  await characterLive.want(me.handle, hash(character("newcomer", "announced")));
  assert.equal(characters.get("newcomer"), shown);
  assert.equal(heard.length, before);
  let tried = false;
  build = () => { tried = true; throw new Error("no"); };
  digest = hash(body);
  changes([{ handle: "newcomer", digest }]);
  await settle();
  assert.ok(tried);
  assert.equal(characters.get("newcomer"), shown);
  assert.equal(heard.length, before);
  // A GPU record can outlive its body. Only the failing revision retires,
  // once and outside traversal. A later publication can still replace it.
  characterLive.failMesh(priorTag);
  await turn();
  assert.equal(characters.get(me.handle), shown);
  const currentTag = characterLive.owner(me.handle, shown.baked);
  characterLive.failMesh(currentTag);
  characterLive.failMesh(currentTag);
  assert.equal(characters.get(me.handle), shown);
  await turn();
  assert.equal(characters.get(me.handle).baked, undefined);
  assert.equal(heard.length, before + 1);
  assert.equal(context.BL.characterLoads.stats().bodies, 0);
  const count = asked.length;
  await characterLive.want(me.handle, shown.digest);
  assert.equal(asked.length, count);
  build = () => ({});
  digest = hash(body = character("newcomer", "recovered"));
  await characterLive.want(me.handle, digest);
  assert.equal(characters.get(me.handle).digest, digest);
  await settle();
});

test("a published character whose first read fails is read again, and one withdrawn meanwhile is not", async () => {
  const file = readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8"), digest = hash(JSON.stringify(JSON.parse(file))), asked = [], waits = [];
  let down = true;
  const net = { characterRepos: true }, subscribers = [];
  const context = createContext({ console, crypto, AbortController, AbortSignal: { timeout: ms => AbortSignal.timeout(ms) }, TextDecoder, TextEncoder, atob, btoa, setTimeout: (fn, ms, ...args) => waits.push({ ms, go: () => fn(...args) }),
    fetch: async (url) => {
      asked.push(url);
      if (down) return { ok: false, status: 429, text: async () => "" };
      return new Response(url.includes("/json/") ? file : JSON.stringify({ characters: [{ handle: "w-s-bitcoin", digest }] }));
    } });
  context.window = context;
  context.BL = { models: { templateFor: () => ({}), forgetBaked() {}, forgetCharacter() {} }, net: { remotes: new Map(), ownCharacter: () => null,
    subscribe: (fn) => subscribers.push(fn), subscribeCharacters() {} } };
  for (const name of ["math", "contributor-identities", "characters", "character-catalog-schema", "character-baked", "character-loads"])
    runInContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const { characters } = context.BL, settle = settleReads(context.BL);
  const own = JSON.parse(file).character;
  characters.add({ ...own, dress: {} });
  runInContext(readFileSync(new URL("../../src/js/character-live.js", import.meta.url), "utf8"), context);
  for (const fn of subscribers) fn(net);
  await settle();
  assert.equal(characters.get(own.handle).digest, undefined);
  assert.deepEqual(waits.map((w) => w.ms), [3000]);
  waits.shift().go(); await settle();
  assert.deepEqual(waits.map((w) => w.ms), [15000], "longer each time");
  // The list is back, and then the file is not.
  down = false; waits.shift().go(); await settle();
  assert.equal(characters.get(own.handle).digest, digest);
  down = true;
  context.BL.characterLive.want(own.handle, "b".repeat(64)); await settle();
  assert.equal(waits.length, 1);
  const before = asked.length;
  context.BL.characterLive.want(own.handle, null);
  waits.shift().go(); await settle();
  assert.equal(asked.length, before, "withdrawn: no longer wanted");
});

test("rule: only a signed-in custom Ooga can reserve an eligible room from the island", async () => {
  const env = environment(), who = await signIn(env, "Brand-New", 501);
  env.CHARACTER_REPOS = "1";
  const path = "/api/characters/repo/room";
  const reserve = room => call(who, env, path, "POST", { room, custom: true });
  assert.equal((await call(who, env, path)).body.custom, false);
  assert.equal((await reserve("HQ-13")).status, 409);
  env.DB.raw.exec("INSERT INTO character_published (handle,player_id,digest,body,commit_sha,data,published_at) VALUES ('brand-new',501,'digest','hero-1','head',X'00',1)");
  assert.equal((await call(who, env, path)).body.custom, true);
  for (const key of ["0,-7,23.25", "10.065472,-12.5,14.922676", "-3.434562,-12.5,14.922676", "HQ-99"])
    assert.equal((await reserve(key)).status, 400);
  assert.equal((await reserve("HQ-13")).status, 200);
  assert.equal((await reserve("HQ-14")).status, 409);
  const feed = (await call(who, env, "/api/characters/published?rooms=1")).body;
  assert.equal(feed.rooms[0].owner, "Brand-New");
  assert.ok(feed.rooms[0].expiresAt > feed.now);
  assert.equal(feed.rooms[0].player_id, undefined);
  // Advance the first hold into its hour. Only the owner may end that exact hold.
  env.DB.raw.exec("UPDATE main_room_holds SET expires_at = expires_at - 600");
  const expiresAt = feed.rooms[0].expiresAt - 600;
  const release = (user, room = "HQ-13") => call(user, env, path, "DELETE", { room, expiresAt });
  const visitor = await signIn(env, "Visitor-Other", 502);
  assert.equal((await release(visitor)).status, 409);
  assert.equal((await release(who, "HQ-14")).status, 409);
  assert.equal((await call(who, env, path, "DELETE", { room: "HQ-13" })).status, 400);
  assert.equal((await release(who)).body.released, true);
  assert.equal((await reserve("HQ-13")).status, 200);
  assert.equal((await release(who)).status, 409, "a stale card cannot give up the new hour");
  const fresh = (await call(who, env, "/api/characters/published?rooms=1")).body;
  assert.ok(fresh.rooms[0].expiresAt > expiresAt && Math.abs(fresh.rooms[0].expiresAt - fresh.now - 3600) < 3);
});
