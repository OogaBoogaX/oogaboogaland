// Characters read from contributors' own repositories (docs/character-repos.md), on while CHARACTER_REPOS is "1".
// The repository is found by the standard's name alone: `<login>/ooga-characters`, public, on the player's own account.
// Nothing is linked by hand. Once found it is followed by GitHub's numeric id, so a rename keeps it and a transfer drops
// it. The Worker reads it at its default branch's head commit from a signed-in page's look at /api/me (a found one at
// most every READ_EVERY_S, one conditional request when nothing was pushed; an account with none looked for again at
// most every LOOK_EVERY_S), on Check now, from the island room's minute sweep while its owner is connected, and at once on
// a push its webhook reports (POST /api/characters/push, a nudge only). Each character the manifest names passes `character-baked.js`'s validator,
// the one the page and the bake tool run, and the ownership rule (its GitHub login is the repository owner's, and it is
// in the island's cast as that login's or, with open joining, is named by that login), then is kept gzipped by the
// SHA-256 of its JSON: in the CHARACTERS bucket where there is one, else in D1. An account publishes at most
// PUBLISH_PER_DAY revisions a UTC day, and none while a moderator pauses publishing or blocks it (open-joining.js).
// Nothing in a repository is run. A repository that goes away, turns private or changes hands withdraws everything it
// published. GET /api/characters/published lists what the cast's Oogas published, with ?handles=a,b the ones a page
// names (the players it meets: the whole list would grow with them), GET /api/characters/published/<digest> serves one
// (immutable), and the island room tells every live page of a change, which swaps that Ooga in place (character-live.js).

import { characterNotice, pushNoticeToRoom, retainNoticeStatements } from "./review-notices.js";
import { occupiedRooms } from "./world-homes.js";
import "../../src/js/character-baked.js";
import CAST_ROWS from "./characters.gen.json" with { type: "json" };
import { allowed, clientIp, fromSite, getSessionFromRequest, json, readBody } from "./http.js";
import { openJoining, paused, publishingBlocked } from "./open-joining.js";
import { appConfigured, branchOf, installUrl, readFile, repositoryToken, writeFile } from "./character-app.js";

const baked = globalThis.BL.characterBaked;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, SHA = /^[a-f0-9]{40}$/, DIGEST = /^[a-f0-9]{64}$/;
export const REPO_NAME = "ooga-characters", MANIFEST_BYTES = 4096, CHARACTERS_PER_REPO = 4, READ_EVERY_S = 300, LOOK_EVERY_S = 86400, CHECK_EVERY_S = 15,
  SWEEP_EVERY_S = 55, SWEEP_MAX = 4, SWEEP_BUDGET_MS = 20000, NUDGE_GAP_S = 10, VERIFY_EVERY_S = 86400, PUSH_BYTES = 1024 * 1024, FETCH_MS = 8000, SAVE_EVERY_S = 10,
  PUBLISH_PER_DAY = 20, ASK_MAX = 40;
const LIST_KEY = "https://characters.invalid/published", LIST_S = 30;
const CAST = new Map(CAST_ROWS.map((row) => [row.handle.toLowerCase(), row]));

export const characterReposEnabled = (env) => !!env.DB && env.CHARACTER_REPOS === "1";

const refusal = (message) => Object.assign(new Error(message), { refusal: true });

// GitHub's limit on the island's one token is everyone's: once it says so, no read asks again until it lifts.
let quietUntil = 0;
const ask = async (url, init) => {
  if (Date.now() < quietUntil) throw new Error("GitHub asked for quiet");
  const reply = await fetch(url, init);
  if (reply.status === 429 || reply.status === 403 && (reply.headers.get("retry-after") || reply.headers.get("x-ratelimit-remaining") === "0")) {
    const wait = Number(reply.headers.get("retry-after")) * 1000 || Number(reply.headers.get("x-ratelimit-reset")) * 1000 - Date.now() || 60000;
    quietUntil = Date.now() + Math.min(3600000, Math.max(1000, wait));
  }
  return reply;
};

// Where a published file's bytes are: the bucket by digest, or the row itself (an older row, or no bucket bound).
const fileKey = (digest) => `published/${digest}.json.gz`, EMPTY = new Uint8Array(0);
const deleteFiles = async (env, digests) => {
  if (env.CHARACTERS && digests.length) await env.CHARACTERS.delete(digests.map(fileKey));
};
// One left behind by a replacement or a withdrawal is never served again, so a failure there is let be.
export const dropFiles = (env, digests) => deleteFiles(env, digests).catch(() => {});
// One put for a row that was then not written (a block, an account deleted meanwhile), unless a row names it after all.
const dropUnnamed = async (env, digest) => {
  if (!await env.DB.prepare("SELECT 1 FROM character_published WHERE digest = ?").bind(digest).first()) await dropFiles(env, [digest]);
};
/** The statement that lists an account's files' digests. */
export const publishedDigests = (env, playerId) => env.DB.prepare("SELECT digest FROM character_published WHERE player_id = ?").bind(playerId);
/** An account's files, before its rows go with it (api.js): the rows are all that names them, so a failure throws and
 *  the account stays to be deleted again. */
export const forgetFiles = async (env, playerId) => {
  const { results } = await publishedDigests(env, playerId).all();
  await deleteFiles(env, results.map((r) => r.digest));
};

const github = async (env, path) => {
  const headers = { accept: "application/vnd.github+json", "user-agent": "oogaboogaland-character-repos", "x-github-api-version": "2022-11-28" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  const reply = await ask(`https://api.github.com/${path}`, { headers, redirect: "manual", signal: AbortSignal.timeout(FETCH_MS) });
  if (reply.status === 404) return { missing: true };
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  return { body: await reply.json() };
};

// A file at an exact commit from GitHub's raw host, read no further than `limit` bytes.
const file = async (full, sha, path, limit) => {
  const reply = await fetch(`https://raw.githubusercontent.com/${full}/${sha}/${path}`, { redirect: "manual", signal: AbortSignal.timeout(FETCH_MS) });
  if (reply.status === 404) throw refusal(`${path} is missing`);
  if (!reply.ok) throw new Error(`${path}: GitHub answered ${reply.status}`);
  const text = await readBody(reply, limit);
  if (text === null) throw refusal(`${path} is larger than ${limit} bytes`);
  return text;
};

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const digestOf = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const gzip = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

// The handles `ooga.json` names. None is how an owner takes their only character off the island.
export const parseManifest = (text) => {
  let manifest;
  try { manifest = JSON.parse(text); } catch { manifest = null; }
  if (!manifest || manifest.standard !== 1 || !Array.isArray(manifest.characters)
    || manifest.characters.length > CHARACTERS_PER_REPO || Object.keys(manifest).some((k) => k !== "standard" && k !== "characters")
    || !manifest.characters.every((h) => typeof h === "string" && NAME.test(h))
    || new Set(manifest.characters.map((h) => h.toLowerCase())).size !== manifest.characters.length)
    throw refusal(`ooga.json must be { "standard": 1, "characters": [up to ${CHARACTERS_PER_REPO} handles] }`);
  return manifest.characters;
};

// The handle the cast has for a name in an account's repository: the name itself, or the owner's Ooga where it is the
// handle that Ooga had before (contributor-identities.js `FORMER`), so a rename never waits on the repository.
const castHandleOf = (login) => {
  for (const row of CAST.values()) if ((row.github_login || row.handle).toLowerCase() === login.toLowerCase()) return row.handle;
  return null;
};
const castName = (handle, login) => handle === globalThis.BL.contributorIdentities.formerOf(login) ? castHandleOf(login) || handle : handle;

// What an account published under its Ooga's other name, the former one or the new one a deploy has not brought the
// cast to yet, moves to the name the cast has now, so a rename never leaves a published look unworn.
const moveToCast = async (env, player) => {
  const former = globalThis.BL.contributorIdentities.formerOf(player.login), now = former && castHandleOf(player.login);
  if (!now) return [];
  const changes = [];
  for (const other of [former, player.login]) if (other !== now) {
    const row = await env.DB.prepare("SELECT digest FROM character_published WHERE handle = ? AND player_id = ?").bind(other, player.id).first();
    if (!row) continue;
    const moved = await env.DB.prepare("UPDATE OR IGNORE character_published SET handle = ? WHERE handle = ? AND player_id = ?").bind(now, other, player.id).run();
    if (moved.meta?.changes) changes.push({ handle: now, digest: row.digest });
  }
  return changes;
};

// One character's file, checked: the validator, then whose it is. Returns the canonical JSON or throws a refusal.
// `open` (open joining) lets in an Ooga the cast does not have, under its owner's own login.
export const checkCharacter = (text, handle, login, open = false) => {
  if (new TextEncoder().encode(text).length > baked.LIMITS.bytes) throw refusal(`${handle}: larger than ${baked.LIMITS.bytes} bytes`);
  let data;
  try { data = JSON.parse(text); } catch { throw refusal(`${handle}: not JSON`); }
  const name = castName(handle, login), row = CAST.get(name.toLowerCase()), budget = row || !open ? baked.LIMITS : baked.JOIN_LIMITS;
  const problem = baked.validate(data, budget);
  if (problem) throw refusal(`${handle}: ${problem}`);
  const c = data.character;
  if (c.handle !== handle) throw refusal(`${handle}: its file names ${c.handle}`);
  // A file under the Ooga's former handle, in its owner's own repository, may name the login they had then or none.
  if (handle !== globalThis.BL.contributorIdentities.formerOf(login) && (c.github || c.handle).toLowerCase() !== login.toLowerCase())
    throw refusal(`${handle}: belongs to ${c.github || c.handle}, not ${login}`);
  if (!row && open) {
    if (handle !== login.toLowerCase()) throw refusal(`${handle}: name it ${login.toLowerCase()}, your GitHub login in lower case`);
    if (new TextEncoder().encode(text).length > budget.bytes) throw refusal(`${handle}: larger than ${budget.bytes} bytes`);
    // Its name on the island is the account's, which the island's own rule checks, never the file's.
    if (c.display !== undefined && c.display.toLowerCase() !== handle) throw refusal(`${handle}: leave "display" out; set your display name on the island`);
    return { text: JSON.stringify(data), body: data.body };
  }
  if (!row) throw refusal(`${handle}: not in the island's cast yet; a new Ooga joins with its joining pull request (docs/make-your-ooga.md, section 8)`);
  if (row.handle !== name || (row.github_login || row.handle).toLowerCase() !== login.toLowerCase()) throw refusal(`${handle}: the island's cast has it as someone else's`);
  return { text: JSON.stringify(data), body: data.body };
};

const tellRoom = (env, changes) => {
  if (!changes.length || !env.ROOM) return Promise.resolve();
  return occupiedRooms(env).then(names => Promise.allSettled(names.map(async name =>
    env.ROOM.getByName(name).charactersPublished(changes)))).catch(() => []);
};

// Every published character of an account back to the island's own copy (a repository gone, private or no longer theirs).
export const withdrawAll = async (env, playerId) => {
  const { results } = await env.DB.prepare("SELECT handle, digest FROM character_published WHERE player_id = ?").bind(playerId).all();
  if (results.length) await env.DB.prepare("DELETE FROM character_published WHERE player_id = ?").bind(playerId).run();
  await dropFiles(env, results.map((r) => r.digest));
  return results.map(({ handle }) => ({ handle, digest: null }));
};

/** A signed-in account's characters under a login it no longer holds, withdrawn (auth.js): the cast's handles are kept
 *  through a rename, but any other was its old login, which someone else may take. */
export const dropRenamed = async (env, player) => {
  const { results } = await env.DB.prepare("SELECT handle, digest FROM character_published WHERE player_id = ?").bind(player.id).all();
  const gone = results.filter((r) => !CAST.has(r.handle.toLowerCase()) && r.handle.toLowerCase() !== player.login.toLowerCase());
  for (const { handle } of gone) await env.DB.prepare("DELETE FROM character_published WHERE handle = ? AND player_id = ?").bind(handle, player.id).run();
  await dropFiles(env, gone.map((r) => r.digest));
  await announce(env, gone.map(({ handle }) => ({ handle, digest: null })));
};

/** Tells the edge's list and the rooms of changes made outside a read. */
export const announce = async (env, changes) => {
  if (!changes.length) return;
  await caches.default.delete(LIST_KEY).catch(() => false);
  await tellRoom(env, changes);
};

// Why an account may publish nothing now, or null. Asked only when there is something new to read.
const today = () => Math.floor(Date.now() / 86400000), BLOCKED = "A moderator has stopped this account publishing characters";
const heldBack = async (env, playerId) => {
  if (await publishingBlocked(env, playerId)) return BLOCKED;
  if (await paused(env, "publishing")) return "Publishing is paused on the island for now; your newest is read once it resumes";
  const row = await env.DB.prepare("SELECT publish_day, publish_count FROM character_repos WHERE player_id = ?").bind(playerId).first();
  if (row && row.publish_day === today() && row.publish_count >= PUBLISH_PER_DAY)
    return `Published ${PUBLISH_PER_DAY} times today, the most a day; your newest is read after midnight UTC`;
  return null;
};

// A repository's head commit by its id: one request, and with `head` a conditional one that GitHub answers 304 (not
// counted against the token's limit) while nothing was pushed. `missing` for a repository gone or private.
const headOf = async (env, repoId, head) => {
  const headers = { accept: "application/vnd.github.sha", "user-agent": "oogaboogaland-character-repos", "x-github-api-version": "2022-11-28" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  if (head) headers["if-none-match"] = `"${head}"`;
  const reply = await ask(`https://api.github.com/repositories/${repoId}/commits/HEAD`, { headers, redirect: "manual", signal: AbortSignal.timeout(FETCH_MS) });
  if (reply.status === 304) return { unchanged: true };
  if (reply.status === 404) return { missing: true };
  if (reply.status === 409) throw refusal("The repository has no commits yet");
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  const sha = (await reply.text()).trim();
  if (!SHA.test(sha)) throw new Error("No head commit");
  return { sha };
};

// Reads an account's repository, finding it first by the standard's name (`<login>/ooga-characters`) when none is known.
// A known one costs one conditional request for its head commit; who owns it and whether it is public is checked again
// when that moves, and at least every VERIFY_EVERY_S. `force` reads everything (Check now). `tell` hears what changed
// (the island room passes its own broadcast). Never throws for GitHub's sake: what went wrong is kept in `error`.
export const syncRepository = async (env, player, { force = false, tell = tellRoom, notify = pushNoticeToRoom } = {}) => {
  const playerId = player.id, now = Math.floor(Date.now() / 1000);
  const link = await env.DB.prepare("SELECT repo_id, repo, head, verified_at, error FROM character_repos WHERE player_id = ?").bind(playerId).first() || {};
  let error = link.error ?? null, head = link.head ?? null, repo = link.repo ?? null, repoId = link.repo_id ?? null, verified = link.verified_at ?? 0;
  const changes = await moveToCast(env, player), notices = [];
  const forget = async () => { changes.push(...await withdrawAll(env, playerId)); repoId = repo = head = null; verified = 0; };
  try {
    let sha = null, missing = false, settled = false;
    if (repoId && !force && now - verified < VERIFY_EVERY_S) {
      const h = await headOf(env, repoId, head);
      if (h.missing) missing = true;
      else if (h.unchanged || h.sha === head) settled = true;
      else sha = h.sha;
    }
    if (missing) { await forget(); error = null; }
    else if (!settled) {
      const found = repoId ? await github(env, `repositories/${repoId}`) : await github(env, `repos/${player.login}/${REPO_NAME}`);
      const info = found.body;
      if (found.missing) { await forget(); error = null; }
      else if (info.private || info.visibility !== "public" || info.owner?.type !== "User" || info.owner.id !== playerId) {
        await forget();
        error = `${info.full_name} must be public and belong to your own account`;
      } else {
        const taken = await env.DB.prepare("SELECT player_id FROM character_repos WHERE repo_id = ? AND player_id <> ?").bind(info.id, playerId).first();
        if (taken) throw refusal(`${info.full_name} is already read for another account`);
        if (info.id !== repoId) head = null;
        repoId = info.id; repo = info.full_name; verified = now;
        if (!sha) sha = (await headOf(env, info.id, null)).sha;
        if (!sha) throw refusal("The repository has no commits yet");
        if (force || sha !== head) {
          // Held back, nothing new is published and the old head is kept, so the same commit is read once it may be. What
          // its owner took out of the manifest still goes: a limit on publishing never keeps a character up.
          let held = await heldBack(env, playerId);
          const handles = parseManifest(await file(info.full_name, sha, "ooga.json", MANIFEST_BYTES));
          const problems = [], kept = new Set();
          for (const named of handles) {
            const handle = castName(named, info.owner.login);
            // Named by its former handle and its own: its own is the one that counts.
            if (handle !== named && handles.some((h) => h.toLowerCase() === handle.toLowerCase())) continue;
            if (held) { kept.add(handle.toLowerCase()); continue; }
            try {
              const { text, body } = checkCharacter(await file(info.full_name, sha, `characters/${named}/character.json`, baked.LIMITS.bytes), named, info.owner.login, openJoining(env));
              const digest = await digestOf(text);
              const old = await env.DB.prepare("SELECT player_id, digest FROM character_published WHERE handle = ?").bind(handle).first();
              if (old && old.player_id !== playerId) throw refusal(`${handle}: published by another account`);
              kept.add(handle.toLowerCase());
              if (old?.digest === digest) continue;
              // Record a receipt in the same transaction as the actual publication, not for a webhook or an
              // unchanged file. Recheck the row inside the write to handle a push and a sweep racing, and the block, which
              // a moderator may have set since `heldBack`.
              const packed = await gzip(text);
              if (env.CHARACTERS) await env.CHARACTERS.put(fileKey(digest), packed);
              const url = `https://github.com/${repo.split("/").map(encodeURIComponent).join("/")}/commit/${sha}`;
              const result = await env.DB.batch([
                env.DB.prepare(`INSERT OR IGNORE INTO character_update_notices (player_id, created_at, handle, commit_sha, digest, url)
                  SELECT ?1, ?2, ?3, ?4, ?5, ?6
                  WHERE EXISTS (SELECT 1 FROM players WHERE id = ?1 AND last_login_at > 0 AND banned_at IS NULL)
                    AND NOT EXISTS (SELECT 1 FROM character_published WHERE handle = ?3 AND (player_id <> ?1 OR digest = ?5))
                    AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?1)`)
                  .bind(playerId, now, handle, sha, digest, url),
                env.DB.prepare(`INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
                  WHERE EXISTS (SELECT 1 FROM players WHERE id = ?2) AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)
                  ON CONFLICT(handle) DO UPDATE SET digest = excluded.digest, body = excluded.body, commit_sha = excluded.commit_sha, data = excluded.data, published_at = excluded.published_at
                  WHERE character_published.player_id = excluded.player_id AND character_published.digest <> excluded.digest`)
                  .bind(handle, playerId, digest, body, sha, env.CHARACTERS ? EMPTY : packed, now),
                ...retainNoticeStatements(env.DB, playerId, now),
              ]).catch(async (e) => { await dropUnnamed(env, digest).catch(() => {}); throw e; });
              if (result[1].meta.changes) {
                changes.push({ handle, digest });
                await env.DB.prepare(`INSERT INTO character_repos (player_id, publish_day, publish_count) VALUES (?1, ?2, 1) ON CONFLICT(player_id) DO UPDATE
                  SET publish_count = CASE WHEN publish_day = ?2 THEN publish_count + 1 ELSE 1 END, publish_day = ?2`).bind(playerId, today()).run();
                if (old) await dropFiles(env, [old.digest]);
              } else {
                await dropUnnamed(env, digest);
                if (await publishingBlocked(env, playerId)) held = BLOCKED;
              }
              if (result[0].meta.changes) {
                const row = await env.DB.prepare(`SELECT id, handle, url, created_at FROM character_update_notices
                  WHERE player_id = ? AND handle = ? AND commit_sha = ? AND digest = ?`).bind(playerId, handle, sha, digest).first();
                if (row) notices.push(characterNotice(row));
              }
            } catch (e) {
              if (!e.refusal) throw e;
              problems.push(e.message);
              // An invalid file changes nothing: its last good revision stays published.
              const old = await env.DB.prepare("SELECT player_id FROM character_published WHERE handle = ?").bind(handle).first();
              if (old?.player_id === playerId) kept.add(handle.toLowerCase());
            }
          }
          // A character the manifest no longer names goes back to the island's own copy.
          const { results } = await env.DB.prepare("SELECT handle, digest FROM character_published WHERE player_id = ?").bind(playerId).all();
          for (const { handle, digest } of results) if (!kept.has(handle.toLowerCase())) {
            await env.DB.prepare("DELETE FROM character_published WHERE handle = ? AND player_id = ?").bind(handle, playerId).run();
            await dropFiles(env, [digest]);
            changes.push({ handle, digest: null });
          }
          if (!held) head = sha;
          error = held || (problems.length ? problems.join("; ").slice(0, 500) : null);
        }
      }
    }
  } catch (e) {
    error = e.refusal ? e.message.slice(0, 500) : "GitHub could not be read just now; trying again later";
  }
  await env.DB.prepare(`INSERT INTO character_repos (player_id, repo_id, repo, head, verified_at, checked_at, error) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(player_id) DO UPDATE SET repo_id = excluded.repo_id, repo = excluded.repo,
    head = CASE WHEN EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = excluded.player_id) THEN NULL ELSE excluded.head END, verified_at = excluded.verified_at,
    checked_at = excluded.checked_at, error = excluded.error`).bind(playerId, repoId, repo, head, verified, now, error).run();
  if (changes.length) await caches.default.delete(LIST_KEY).catch(() => false);
  await tell(env, changes);
  for (const notice of notices) await Promise.resolve().then(() => notify(env, playerId, notice)).catch(() => {});
  return { repo, head, error, checkedAt: now, changes };
};

// Claims an account's next read: true when it was last read at or before `before`, so two callers at once read it once.
const claim = async (env, playerId, now, before) => !!(await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at) VALUES (?, ?)
  ON CONFLICT(player_id) DO UPDATE SET checked_at = excluded.checked_at WHERE character_repos.checked_at <= ?`).bind(playerId, now, before).run()).meta?.changes;

// The island room's one-minute sweep, while players are connected: each connected account with a repository is read
// again (one conditional request) at most every SWEEP_EVERY_S, so a push shows for its owner and the players around
// them within about a minute, with no timer of its own and nothing while the room is empty. A sweep reads at most
// SWEEP_MAX accounts, the longest unread first, and starts none past SWEEP_BUDGET_MS, so a slow GitHub never holds
// the room's alarm for long.
export const sweepRepositories = async (env, ids, tell, notify) => {
  if (!characterReposEnabled(env) || !ids.length) return 0;
  const started = Date.now(), now = Math.floor(started / 1000), list = ids.slice(0, 64);
  const { results } = await env.DB.prepare(`SELECT r.player_id AS id, p.login FROM character_repos r JOIN players p ON p.id = r.player_id
    WHERE r.repo_id IS NOT NULL AND r.checked_at <= ? AND r.player_id IN (${list.map(() => "?").join(",")})
    ORDER BY r.checked_at LIMIT ${SWEEP_MAX}`).bind(now - SWEEP_EVERY_S, ...list).all();
  let read = 0;
  for (const row of results) {
    if (Date.now() - started > SWEEP_BUDGET_MS) break;
    if (await claim(env, row.id, now, now - SWEEP_EVERY_S)) { await syncRepository(env, { id: row.id, login: row.login }, { tell, notify }); read++; }
  }
  return read;
};

// POST /api/characters/push: a repository webhook's or the island App's nudge (docs/make-your-ooga.md section 10).
// Unsigned and never believed: it only names a repository the Worker already reads, by its id, and the Worker reads
// it from GitHub as it always does (a conditional request, free while nothing was pushed), at most once every
// NUDGE_GAP_S for an account. A repository the Worker has not found yet is found on sign-in, never from a nudge, so
// nobody can spend the island's GitHub token by naming accounts.
const handlePush = async (request, env, ctx) => {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
  if (env.CHARACTER_PUSH_LIMITER) {
    const { success } = await env.CHARACTER_PUSH_LIMITER.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
    if (!success) return json({ error: "Too many nudges" }, 429, { "retry-after": "60" });
  }
  const event = request.headers.get("x-github-event");
  if (event === "ping") return json({ ok: true });
  if (event !== "push") return json({ ignored: true }, 202);
  const target = Number(request.headers.get("x-github-hook-installation-target-id"));
  let row = Number.isSafeInteger(target) && target > 0
    ? await env.DB.prepare("SELECT p.id, p.login FROM character_repos r JOIN players p ON p.id = r.player_id WHERE r.repo_id = ?").bind(target).first() : null;
  if (!row) {
    // The island's App's own webhook names the App, not the repository: the body names it, by its id.
    let body = null;
    try { body = JSON.parse(await readBody(request, PUSH_BYTES) || "null"); } catch { /* Not one. */ }
    const r = body?.repository;
    if (Number.isSafeInteger(r?.id) && r.id > 0)
      row = await env.DB.prepare("SELECT p.id, p.login FROM character_repos c JOIN players p ON p.id = c.player_id WHERE c.repo_id = ?").bind(r.id).first();
  }
  if (row) {
    const now = Math.floor(Date.now() / 1000);
    if (await claim(env, row.id, now, now - NUDGE_GAP_S)) ctx?.waitUntil(syncRepository(env, row).catch(() => {}));
  }
  return json({ ok: true }, 202);
};

// From /api/me: a found repository is read again at most every READ_EVERY_S, and an account without one is looked for
// at most every LOOK_EVERY_S, so a player who never makes one costs one GitHub request a day.
export const syncOnVisit = async (env, player) => {
  if (!characterReposEnabled(env)) return;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT repo_id, checked_at FROM character_repos WHERE player_id = ?").bind(player.id).first();
  if (row && now - row.checked_at < (row.repo_id ? READ_EVERY_S : LOOK_EVERY_S)) return;
  // Claimed first, so two pages at once read it once.
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at) VALUES (?, ?)
    ON CONFLICT(player_id) DO UPDATE SET checked_at = excluded.checked_at WHERE character_repos.checked_at = ?`).bind(player.id, now, row ? row.checked_at : -1).run();
  if (claimed.meta?.changes) await syncRepository(env, player);
};

const status = async (env, playerId) => {
  const link = await env.DB.prepare("SELECT repo, head, checked_at, error FROM character_repos WHERE player_id = ?").bind(playerId).first();
  const { results } = await env.DB.prepare("SELECT handle, digest, commit_sha, published_at FROM character_published WHERE player_id = ? ORDER BY handle").bind(playerId).all();
  return { repository: link?.repo || null, head: link?.head || null, checkedAt: link?.checked_at || null, error: link?.error || null,
    characters: results.map((r) => ({ handle: r.handle, digest: r.digest, commit: r.commit_sha, publishedAt: r.published_at })),
    save: { available: appConfigured(env), install: installUrl(env) } };
};

// POST /api/characters/repo/save: the studio's Save for a character its owner publishes from their repository. The page
// bakes the Ooga as it is now dressed (character-baked.js, with `made` naming the island's code and the look it wears)
// and sends `{ handle, base, character }`, `base` the digest it was editing (null: none published yet). The Worker checks
// the file as it checks one read from the repository, reads the repository first if it has moved since (so a push the
// island has not read yet is never written over), refuses with 409 when the character is no longer at `base`, and
// commits it through the island's GitHub App, as the player, with the manifest naming it. Then it reads the repository
// at once, so the new revision is published and every page around shows it without waiting for the webhook.
export const saveCharacter = async (request, env, player) => {
  if (!appConfigured(env)) return json({ error: "Saving to repositories is not set up here" }, 503);
  const now = Math.floor(Date.now() / 1000);
  // At most one save every SAVE_EVERY_S an account, claimed so two tabs at once save once. Its own timestamp, which
  // only the player's own saves move, so neither a check just before it nor anything anyone else sends keeps it refusing.
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at, saved_at) VALUES (?, 0, ?)
    ON CONFLICT(player_id) DO UPDATE SET saved_at = excluded.saved_at WHERE character_repos.saved_at <= ?`).bind(player.id, now, now - SAVE_EVERY_S).run();
  if (!claimed.meta?.changes) return json({ error: "Saved a moment ago; try again shortly" }, 429, { "retry-after": String(SAVE_EVERY_S) });
  let body;
  try { body = JSON.parse(await readBody(request, baked.LIMITS.bytes + 4096) || "null"); } catch { body = null; }
  if (!body || typeof body.handle !== "string" || !NAME.test(body.handle) || !(body.base === null || DIGEST.test(body.base || "")) || !body.character)
    return json({ error: "Send { handle, base, character }" }, 400);
  let checked;
  try { checked = checkCharacter(JSON.stringify(body.character), body.handle, player.login, openJoining(env)); }
  catch (e) { if (e.refusal) return json({ error: e.message }, 422); throw e; }
  const handle = body.handle, held = await heldBack(env, player.id);
  // Said before anything is committed to their repository.
  if (held) return json({ error: held }, 429, { "retry-after": "3600" });
  let link = await env.DB.prepare("SELECT repo_id, repo, head FROM character_repos WHERE player_id = ?").bind(player.id).first();
  if (!link?.repo_id) { await syncRepository(env, player, { force: true }); link = await env.DB.prepare("SELECT repo_id, repo, head FROM character_repos WHERE player_id = ?").bind(player.id).first(); }
  if (!link?.repo_id) return json({ error: `Make ${player.login}/${REPO_NAME} first (public, on your own account)`, repository: null }, 409);
  let token;
  try { token = await repositoryToken(env, link.repo, link.repo_id); }
  catch { return json({ error: "GitHub could not be reached; try again" }, 502); }
  if (!token) return json({ error: `Install the island's GitHub App on ${link.repo} to save from here`, install: installUrl(env) }, 403);
  try {
    const { branch, full } = await branchOf(token, link.repo_id);
    // A push the island has not read yet is read first, so what the page was editing is compared with the newest.
    const head = (await headOf(env, link.repo_id, null)).sha;
    if (head !== link.head) await syncRepository(env, player, { force: true });
    const current = await env.DB.prepare("SELECT digest FROM character_published WHERE handle = ? AND player_id = ?").bind(handle, player.id).first();
    if ((current?.digest ?? null) !== body.base) return json({ error: "Your repository changed since you opened this; its newest look is shown now", digest: current?.digest ?? null }, 409);
    const path = `characters/${handle}/character.json`, author = { name: player.login, email: `${player.id}+${player.login}@users.noreply.github.com` };
    const old = await readFile(token, full, path, branch);
    if (old?.directory) return json({ error: `${path} is a folder in your repository` }, 409);
    const wrote = await writeFile(token, full, path, branch, checked.text, old?.sha || null, `Dress ${handle} in the Ooga Booga Land studio`, author);
    if (wrote.conflict) return json({ error: "Your repository changed while saving; try again", digest: current?.digest ?? null }, 409);
    // The manifest names it after its file is there, so no commit names a file that is missing.
    const manifest = await readFile(token, full, "ooga.json", branch);
    let handles = [];
    if (manifest?.text) { try { handles = parseManifest(manifest.text); } catch { handles = null; } }
    // The name it had before gives way to the new one.
    const others = handles?.filter((h) => h.toLowerCase() !== handle.toLowerCase() && castName(h, player.login) !== handle);
    if (handles && (others.length < handles.length - 1 || !handles.some((h) => h.toLowerCase() === handle.toLowerCase()))) {
      handles = others;
      if (handles.length >= CHARACTERS_PER_REPO) return json({ error: `ooga.json already names ${CHARACTERS_PER_REPO} characters` }, 409);
      const text = JSON.stringify({ standard: 1, characters: [...handles, handle] }) + "\n";
      await writeFile(token, full, "ooga.json", branch, text, manifest?.sha || null, `Name ${handle} in ooga.json`, author);
    }
  } catch (e) {
    // An empty repository has no branch to write to.
    if (e.refusal) return json({ error: `${e.message}. Add a README to it on GitHub, then save again` }, 409);
    return json({ error: "GitHub could not be written to just now; try again" }, 502);
  }
  const result = await syncRepository(env, player, { force: true });
  return json({ ...await status(env, player.id), saved: await digestOf(checked.text), error: result.error });
};

// GET /api/characters/repo: what the island has read for the signed-in account. POST /api/characters/repo/sync: Check
// now, at most every CHECK_EVERY_S.
const handleRepo = async (request, env, url) => {
  let found;
  try { found = await getSessionFromRequest(request, env, true); }
  catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
  if (!found) return json({ error: "unauthenticated" }, 401);
  const player = found.player;
  if (url.pathname === "/api/characters/repo") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET" });
    return json(await status(env, player.id));
  }
  if (url.pathname !== "/api/characters/repo/sync" && url.pathname !== "/api/characters/repo/save") return json({ error: "not found" }, 404);
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
  if (url.pathname === "/api/characters/repo/save") return saveCharacter(request, env, player);
  const now = Math.floor(Date.now() / 1000);
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at, acted_at) VALUES (?, 0, ?)
    ON CONFLICT(player_id) DO UPDATE SET acted_at = excluded.acted_at WHERE character_repos.acted_at <= ?`).bind(player.id, now, now - CHECK_EVERY_S).run();
  if (!claimed.meta?.changes) return json({ error: "Checked a moment ago; try again shortly" }, 429, { "retry-after": String(CHECK_EVERY_S) });
  await syncRepository(env, player, { force: true });
  return json(await status(env, player.id));
};

// Public: what is published, at the edge for LIST_S, and one published file by its digest, for good.
const handlePublished = async (request, env, url, ctx) => {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
  const digest = url.pathname.slice("/api/characters/published/".length).replace(/^json\//, "");
  // Only what the edge does not hold costs a read here, and an address gets so many a minute.
  const spend = () => allowed(env.CHARACTER_READ_LIMITER, clientIp(request));
  if (url.pathname === "/api/characters/published" && url.searchParams.has("handles")) {
    const handles = [...new Set(url.searchParams.get("handles").toLowerCase().split(","))];
    if (handles.length > ASK_MAX || !handles.every((h) => NAME.test(h))) return json({ error: "bad handles" }, 400);
    if (!(await spend())) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    const { results } = await env.DB.prepare(`SELECT handle, digest, body FROM character_published WHERE handle IN (${handles.map(() => "?").join(",")})`).bind(...handles).all();
    return json({ standard: baked.STANDARD, characters: results }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/characters/published") {
    const hit = await caches.default.match(LIST_KEY);
    if (hit) return hit;
    const { results } = await env.DB.prepare(`SELECT handle, digest, body FROM character_published
      WHERE handle IN (SELECT value FROM json_each(?)) ORDER BY handle`).bind(JSON.stringify(CAST_ROWS.map((row) => row.handle))).all();
    const reply = json({ standard: baked.STANDARD, characters: results }, 200, { "cache-control": `public, max-age=${LIST_S}` });
    ctx?.waitUntil(caches.default.put(LIST_KEY, reply.clone()).catch(() => {}));
    return reply;
  }
  if (!DIGEST.test(digest)) return json({ error: "not found" }, 404);
  const cache = new Request(`https://characters.invalid/published/json/${digest}`);
  const hit = await caches.default.match(cache);
  if (hit) return hit;
  if (!(await spend())) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
  const row = await env.DB.prepare("SELECT data FROM character_published WHERE digest = ? LIMIT 1").bind(digest).first();
  if (!row) return json({ error: "not found" }, 404);
  let data = new Uint8Array(row.data);
  if (!data.length) {
    const kept = env.CHARACTERS ? await env.CHARACTERS.get(fileKey(digest)) : null;
    if (!kept) return json({ error: "not found" }, 404);
    data = new Uint8Array(await kept.arrayBuffer());
  }
  // Compressed at rest; serve JSON bytes and let the edge negotiate transport compression once.
  const jsonBody = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  const reply = new Response(jsonBody, { headers: { "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  // A day at the edge, not for good, so one a moderator took off the island is soon nowhere on it.
  const held = new Response(reply.clone().body, reply);
  held.headers.set("cache-control", "public, max-age=86400");
  ctx?.waitUntil(caches.default.put(cache, held).catch(() => {}));
  return reply;
};

export const handleCharacterRepos = (request, env, url, ctx) => {
  if (!characterReposEnabled(env)) return json({ error: "not found" }, 404);
  if (url.pathname === "/api/characters/published" || url.pathname.startsWith("/api/characters/published/")) return handlePublished(request, env, url, ctx);
  if (url.pathname === "/api/characters/push") return handlePush(request, env, ctx);
  return handleRepo(request, env, url);
};
