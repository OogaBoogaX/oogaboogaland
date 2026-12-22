// Characters read from contributors' own repositories (docs/character-repos.md), on while CHARACTER_REPOS is "1".
// New players publish in <login>/ooga. Existing ooga-characters repositories keep working.
// Nothing is linked by hand. Once found it is followed by GitHub's numeric id, so a rename keeps it and a transfer drops
// it. The Worker reads it at its default branch's head commit from a signed-in page's look at /api/me (a found one at
// most every READ_EVERY_S, one conditional request when nothing was pushed; an account with none looked for again at
// most every LOOK_EVERY_S), on Check now, from the island room's minute sweep while its owner is connected, and at once on
// a push its webhook reports (POST /api/characters/push, a nudge only). Each character the manifest names passes `character-baked.js`'s validator,
// the one the page and the bake tool run, and the ownership rule (its GitHub login is the repository owner's, and it is
// in the island's cast as that login's or, with open joining, is named by that login), then is kept gzipped by the
// SHA-256 of its JSON: in the CHARACTERS bucket where there is one, else in D1. An account publishes at most
// PUBLISH_PER_DAY revisions a UTC day, and none while a moderator pauses publishing or blocks it (open-joining.js).
// Main-room decorations follow the verified account and repository at a door assigned by OBL.
// Optional named outfits are cached on the owner's link for Studio previews only.
// Validated pet collections and free-arm loops travel with the public handle and can change without replacing its baked body.
// Nothing in a repository is run. A repository that goes away, turns private or changes hands withdraws everything it
// published. GET /api/characters/published lists what the cast's Oogas published, with ?handles=a,b the ones a page
// names (the players it meets: the whole list would grow with them), GET /api/characters/published/<digest> serves one
// (immutable; as JSON, or under /pack/<digest> packed, character-baked.js `pack`), and the island room tells every live page of a change, which swaps that Ooga in place (character-live.js).

import { MAIN_ROOM_PATH, MAIN_ROOM_BYTES, parseMainRoom, publishRoom, reserveRoom, releaseRoom, inactiveRooms, roomKeys, roomRows } from "./main-room.js";
import { equipmentWardrobe } from "./equipment-wardrobe.js";
import { OUTFITS_PATH, OUTFITS_BYTES, OUTFITS_MAX, parseOutfits } from "./repository-outfits.js";
import { MANIFEST_BYTES, CHARACTERS_PER_REPO, parseManifest, characterPath } from "./ooga-manifest.js";
import { characterNotice, pushNoticeToRoom, retainNoticeStatements } from "./review-notices.js";
import "../../src/js/character-baked.js";
import "../../src/js/character-movements.js";
import CAST_ROWS from "./characters.gen.json" with { type: "json" };
import { allowed, clientIp, fromSite, getSessionFromRequest, json, readBody } from "./http.js";
import { accountDecision, openJoining, paused, publishingBlocked } from "./open-joining.js";
import { excludedContributor } from "./contributor-policy.js";
import { appConfigured, appJwt, appRead, branchOf, installUrl, readFile, repositoryToken, writeFile, writeLook } from "./character-app.js";

const baked = globalThis.BL.characterBaked;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, SHA = /^[a-f0-9]{40}$/, DIGEST = /^[a-f0-9]{64}$/;
export { MANIFEST_BYTES, CHARACTERS_PER_REPO, parseManifest } from "./ooga-manifest.js";
export const REPO_NAME = "ooga", READ_EVERY_S = 300, LOOK_EVERY_S = 86400, CHECK_EVERY_S = 15,
  SWEEP_EVERY_S = 55, SWEEP_MAX = 4, SWEEP_BUDGET_MS = 20000, NUDGE_GAP_S = 10, VERIFY_EVERY_S = 86400, PUSH_BYTES = 1024 * 1024, FETCH_MS = 8000, SAVE_EVERY_S = 10,
  PUBLISH_PER_DAY = 20, ASK_MAX = 40;
const LIST_KEY = "https://characters.invalid/published", LIST_S = 30;
const MOVEMENT_LIST = LIST_KEY + "?movements=1";
const CAST = new Map(CAST_ROWS.map((row) => [row.handle.toLowerCase(), row]));

export const characterReposEnabled = (env) => !!env.DB && env.CHARACTER_REPOS === "1";

const clearLists = () => Promise.all([LIST_KEY, MOVEMENT_LIST].map(key => caches.default.delete(key).catch(() => false)));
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
const gzip = async (data) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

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
  return Promise.allSettled(["island", "emberden-aquarium"].map(async name => env.ROOM.getByName(name).charactersPublished(changes)));
};

// Every published character of an account back to the island's own copy (a repository gone, private or no longer theirs).
export const withdrawAll = async (env, playerId) => {
  await env.DB.prepare("DELETE FROM main_room_backups WHERE player_id = ?").bind(playerId).run();
  await env.DB.prepare("UPDATE main_room_claims SET layout = NULL WHERE player_id = ? AND layout IS NOT NULL").bind(playerId).run();
  await env.DB.prepare("UPDATE character_repos SET outfits = NULL WHERE player_id = ? AND outfits IS NOT NULL").bind(playerId).run();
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
  await clearLists();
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

const PETS_PATH = "pets/pets.json";
const readPets = async (repo, sha) => {
  const text = await file(repo, sha, PETS_PATH, 512);
  try {
    const book = JSON.parse(text);
    equipmentWardrobe.repositoryPet(book);
    return equipmentWardrobe.encode(book);
  } catch { throw refusal(`${PETS_PATH}: check format 1, active and the saved sizes`); }
};

const readMovements = async (repo, sha, handle) => {
  const path = `movements/${handle}.json`, text = await file(repo, sha, path, 2048);
  let data;
  try { data = JSON.parse(text); } catch { throw refusal(`${path}: invalid JSON`); }
  if (!globalThis.BL.characterMovements.valid(data))
    throw refusal(`${path}: check format 1 or 2, idleSeconds and the idle, walk and run keys`);
  return JSON.stringify(data);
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

// A repository called ooga might be unrelated. Require a valid manifest
// before linking it. A linked repository is always followed by id instead.
const discover = async (env, player) => {
  const found = await github(env, `repos/${player.login}/${REPO_NAME}`);
  const info = found.body;
  if (info && !info.private && info.visibility === "public" && info.owner?.type === "User" && info.owner.id === player.id) {
    try {
      const { sha } = await headOf(env, info.id, null);
      const manifest = parseManifest(await file(info.full_name, sha, "ooga.json", MANIFEST_BYTES));
      return { body: info, sha, manifest };
    } catch (e) {
      if (!e.refusal) throw e;
      const legacy = await github(env, `repos/${player.login}/ooga-characters`);
      if (!legacy.missing) return legacy;
      throw e;
    }
  }
  return github(env, `repos/${player.login}/ooga-characters`);
};

// Reads an account's repository, finding it by name when none is known.
// A known one costs one conditional request for its head commit; who owns it and whether it is public is checked again
// when that moves, and at least every VERIFY_EVERY_S. `force` reads everything (Check now). `tell` hears what changed
// (the island room passes its own broadcast). Never throws for GitHub's sake: what went wrong is kept in `error`.
export const syncRepository = async (env, player, { force = false, tell = tellRoom, notify = pushNoticeToRoom, selected = null } = {}) => {
  const playerId = player.id, now = Math.floor(Date.now() / 1000);
  const link = await env.DB.prepare(`SELECT r.repo_id, r.repo, r.head, r.verified_at, r.error, m.room_key, w.installation_id, p.last_login_at
    FROM players p LEFT JOIN character_repos r ON r.player_id = p.id
    LEFT JOIN character_installations w ON w.player_id = p.id
    LEFT JOIN main_room_claims m ON m.player_id = p.id
    WHERE p.id = ?`).bind(playerId).first() || {};
  if (selected && (link.installation_id !== selected.installation || link.repo_id && link.repo_id !== selected.body.id)) return;
  if (!selected && !link.last_login_at) return;
  // A file read can outlive the grant. Each publication transaction must
  // still have the exact installation, or its independent signed-in path.
  const grant = selected?.installation ?? null;
  const authority = (player, installation) => `EXISTS (SELECT 1 FROM players p WHERE p.id = ${player} AND
    ((${installation} IS NULL AND p.last_login_at > 0) OR EXISTS
      (SELECT 1 FROM character_installations WHERE player_id = p.id AND installation_id = ${installation})))`;
  let error = link.error ?? null, head = link.head ?? null, repo = link.repo ?? null, repoId = link.repo_id ?? null, verified = link.verified_at ?? 0;
  // undefined keeps the previous snapshot, null withdraws it.
  let outfits, decoration;
  const changes = await moveToCast(env, player), notices = [];
  const forget = async () => { changes.push(...await withdrawAll(env, playerId)); repoId = repo = head = outfits = null; verified = 0; };
  try {
    let sha = null, missing = false, settled = false;
    if (repoId && !force && !selected && now - verified < (link.room_key ? ROOM_CHECK_S : VERIFY_EVERY_S)) {
      const h = await headOf(env, repoId, head);
      if (h.missing) missing = true;
      else if (h.unchanged || h.sha === head) settled = true;
      else sha = h.sha;
    }
    if (missing) { await forget(); error = null; }
    else if (!settled) {
      const found = selected || (repoId ? await github(env, `repositories/${repoId}`) : await discover(env, player));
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
        if (!sha) {
          const h = found.sha ? found : await headOf(env, info.id, selected && !force ? head : null);
          sha = h.unchanged ? head : h.sha;
        }
        if (!sha) throw refusal("The repository has no commits yet");
        if (force || sha !== head) {
          // Held back, nothing new is published and the old head is kept, so the same commit is read once it may be. What
          // its owner took out of the manifest still goes: a limit on publishing never keeps a character up.
          let held = await heldBack(env, playerId);
          const { standard, characters: handles, wardrobe, mainRoom, movements, pets } = found.manifest || parseManifest(await file(info.full_name, sha, "ooga.json", MANIFEST_BYTES));
          const problems = [], kept = new Set();
          let presets, layout, collection = null;
          // Opting out is a withdrawal even while a publication limit is in force.
          if (!movements || !pets) {
            const cleared = await env.DB.prepare(`UPDATE character_published SET
              movements = CASE WHEN ?2 THEN movements END, pets = CASE WHEN ?3 THEN pets END
              WHERE player_id = ?1 AND ((NOT ?2 AND movements IS NOT NULL) OR (NOT ?3 AND pets IS NOT NULL))
              RETURNING handle, digest`).bind(playerId, movements ? 1 : 0, pets ? 1 : 0).all();
            for (const row of cleared.results) if (handles.some(name => castName(name, info.owner.login) === row.handle)) changes.push(row);
          }
          if (pets && handles.length && !held) {
            try { collection = await readPets(info.full_name, sha); }
            catch (e) { if (!e.refusal) throw e; problems.push(e.message); }
          }
          if (!mainRoom) decoration = null;
          else if (!held) {
            try {
              layout = parseMainRoom(await file(info.full_name, sha, MAIN_ROOM_PATH, MAIN_ROOM_BYTES));
            } catch (e) { if (!e.refusal) throw e; problems.push(e.message); }
          }
          if (!wardrobe || !handles.length) outfits = null;
          else if (!held) {
            try { presets = parseOutfits(await file(info.full_name, sha, OUTFITS_PATH, OUTFITS_BYTES)); }
            catch (e) { if (!e.refusal) throw e; problems.push(e.message); }
          }
          for (const named of handles) {
            const handle = castName(named, info.owner.login);
            // Named by its former handle and its own: its own is the one that counts.
            if (handle !== named && handles.some((h) => h.toLowerCase() === handle.toLowerCase())) continue;
            if (held || pets && !collection || wardrobe && !presets || mainRoom && !layout) { kept.add(handle.toLowerCase()); continue; }
            try {
              const { text, body } = checkCharacter(await file(info.full_name, sha, characterPath(standard, named), baked.LIMITS.bytes), named, info.owner.login, openJoining(env));
              const digest = await digestOf(text);
              const old = await env.DB.prepare("SELECT player_id, digest, movements, pets FROM character_published WHERE handle = ?").bind(handle).first();
              if (old && old.player_id !== playerId) throw refusal(`${handle}: published by another account`);
              kept.add(handle.toLowerCase());
              const motion = movements ? await readMovements(info.full_name, sha, named) : null;
              if (old?.digest === digest) {
                if (old.movements === motion && old.pets === collection) continue;
                // Changing companions or loops leaves the immutable body, its receipt and its pet timestamp alone.
                const [written] = await env.DB.batch([
                  env.DB.prepare(`UPDATE character_published SET movements = ?1, pets = ?7 WHERE player_id = ?2 AND handle = ?3
                    AND digest = ?4 AND movements IS ?5 AND pets IS ?8 AND ${authority("?2", "?6")}
                    AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)`)
                    .bind(motion, playerId, handle, digest, old.movements, grant, collection, old.pets),
                  env.DB.prepare(`UPDATE character_repos SET publish_count = CASE WHEN publish_day = ?2 THEN publish_count + 1 ELSE 1 END,
                    publish_day = ?2 WHERE player_id = ?1 AND changes() > 0`).bind(playerId, today()),
                ]);
                if (written.meta.changes && !changes.some(row => row.handle === handle)) changes.push({ handle, digest });
                continue;
              }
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
                env.DB.prepare(`INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at, movements, pets) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?9, ?10
                  WHERE ${authority("?2", "?8")} AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)
                  ON CONFLICT(handle) DO UPDATE SET digest = excluded.digest, body = excluded.body, commit_sha = excluded.commit_sha, data = excluded.data, published_at = excluded.published_at, movements = excluded.movements, pets = excluded.pets
                  WHERE character_published.player_id = excluded.player_id AND character_published.digest <> excluded.digest`)
                  .bind(handle, playerId, digest, body, sha, env.CHARACTERS ? EMPTY : packed, now, grant, motion, collection),
                env.DB.prepare(`INSERT INTO character_repos (player_id, publish_day, publish_count)
                  SELECT ?1, ?2, 1 WHERE changes() > 0 ON CONFLICT(player_id) DO UPDATE
                  SET publish_count = CASE WHEN publish_day = ?2 THEN publish_count + 1 ELSE 1 END, publish_day = ?2`).bind(playerId, today()),
                ...retainNoticeStatements(env.DB, playerId, now),
              ]).catch(async (e) => { await dropUnnamed(env, digest).catch(() => {}); throw e; });
              if (result[1].meta.changes) {
                // A withdrawal and a replacement body in one push need one notice.
                const pending = changes.find(row => row.handle === handle);
                if (pending) pending.digest = digest;
                else changes.push({ handle, digest });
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
          if (layout && !held && !problems.length) decoration = layout;
          if (presets && !held && !problems.length) outfits = JSON.stringify(presets);
          if (!held) head = sha;
          error = held || (problems.length ? problems.join("; ").slice(0, 500) : null);
        }
      }
    }
  } catch (e) {
    error = e.refusal ? e.message.slice(0, 500) : "GitHub could not be read just now; trying again later";
  }
  const update = env.DB.prepare(`INSERT INTO character_repos (player_id, repo_id, repo, head, verified_at, checked_at, error, outfits)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE ${authority("?1", "?9")}
    ON CONFLICT(player_id) DO UPDATE SET repo_id = excluded.repo_id, repo = excluded.repo,
    head = CASE WHEN EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = excluded.player_id) THEN NULL ELSE excluded.head END, verified_at = excluded.verified_at,
    checked_at = excluded.checked_at, error = excluded.error,
    outfits = CASE WHEN EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = excluded.player_id) THEN NULL
      WHEN ? THEN excluded.outfits ELSE character_repos.outfits END`)
    .bind(playerId, repoId, repo, head, verified, now, error, outfits ?? null, grant, outfits === undefined ? 0 : 1);
  if (decoration !== undefined && repoId) {
    const key = decoration?.room;
    const replacing = key && !link.room_key ? (await inactiveRooms(env, key, playerId)).get(key) : null;
    const result = await env.DB.batch([update, ...publishRoom(env.DB, playerId, repoId, decoration, replacing?.id)]);
    if (decoration && !result[2].meta.changes && !result[4].meta.changes) {
      error = "This door is taken or you already have a room or a pending claim.";
      await env.DB.prepare("UPDATE character_repos SET error = ? WHERE player_id = ? AND head = ?").bind(error, playerId, head).run();
    }
  } else await update.run();
  if (changes.length) await clearLists();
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
// Only a GitHub-confirmed installation can introduce a player before sign-in.
// Never enumerate its repositories. Test only the personal names, or the
// owner's one existing link by id, including after a repository rename.
const positive = n => Number.isSafeInteger(n) && n > 0;
const PAGE_SIZE = 5;
const candidate = async (env, jwt, installation, repoId) => {
  const owner = installation.account;
  for (const path of repoId ? ["repositories/" + repoId] : ["repos/" + owner.login + "/ooga", "repos/" + owner.login + "/ooga-characters"]) {
    const { body } = await github(env, path);
    if (!positive(body?.id) || body.private !== false || body.visibility !== "public" || body.owner?.type !== "User" ||
      body.owner.id !== owner.id || body.owner.login.toLowerCase() !== owner.login.toLowerCase() ||
      !body.full_name.startsWith(body.owner.login + "/") || repoId && repoId !== body.id) continue;
    const selected = await appRead(jwt, "repos/" + body.full_name + "/installation");
    if (selected?.id !== installation.id || selected.suspended_at) continue;
    if (repoId) return { body, installation: installation.id };
    try {
      const { sha } = await headOf(env, body.id, null);
      if (!sha) continue;
      const manifest = parseManifest(await file(body.full_name, sha, "ooga.json", MANIFEST_BYTES));
      return { body, sha, manifest, installation: installation.id };
    } catch (e) { if (!e.refusal) throw e; }
  }
  return null;
};

// A login establishes its own public link. Losing App access only removes
// publications that depend on the App alone. Preserve any Commons name.
const stopWatching = async (env, id) => {
  const db = env.DB;
  const only = "SELECT p.id FROM character_installations w JOIN players p ON p.id = w.player_id WHERE w.installation_id = ? AND p.last_login_at = 0";
  const [gone] = await db.batch([
    db.prepare("SELECT handle, digest FROM character_published WHERE player_id IN (" + only + ")").bind(id),
    db.prepare("DELETE FROM character_published WHERE player_id IN (" + only + ")").bind(id),
    db.prepare(`INSERT OR REPLACE INTO character_detached_budget
      SELECT player_id, publish_day, publish_count FROM character_repos
      WHERE publish_day = unixepoch() / 86400 AND publish_count > 0 AND player_id IN (${only})`).bind(id),
    db.prepare("DELETE FROM character_repos WHERE player_id IN (" + only + ")").bind(id),
    db.prepare(`DELETE FROM players WHERE banned_at IS NULL AND display IS NULL AND id IN (${only})
      AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE player_id = players.id)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = players.id)`).bind(id),
    db.prepare("DELETE FROM character_installations WHERE installation_id = ?").bind(id),
  ]);
  if (gone.results.length) {
    await dropFiles(env, gone.results.map(row => row.digest));
    await announce(env, gone.results.map(row => ({ handle: row.handle, digest: null })));
  }
};

const watchInstallation = async (env, jwt, id, installation) => {
  if (!positive(id)) return;
  const db = env.DB;
  const previous = await db.prepare("SELECT player_id FROM character_installations WHERE installation_id = ?").bind(id).first();
  if (installation === undefined) installation = await appRead(jwt, "app/installations/" + id);
  if (!installation) {
    if (previous) await stopWatching(env, id);
    return;
  }
  const owner = installation.account;
  if (installation.id !== id || !positive(owner?.id) || owner.type !== "User" || typeof owner.login !== "string" || !NAME.test(owner.login) ||
      excludedContributor(owner.login, owner.id) || previous?.player_id && previous.player_id !== owner.id) return;
  if (previous && !previous.player_id) {
    await db.prepare("UPDATE character_installations SET checked_at = unixepoch() WHERE installation_id = ?").bind(id).run();
    return;
  }
  const row = await db.prepare(`SELECT p.login, p.banned_at, p.last_login_at, r.repo_id FROM players p
    LEFT JOIN character_repos r ON r.player_id = p.id
    WHERE p.id = ?`).bind(owner.id).first();
  if (row?.banned_at != null || await publishingBlocked(env, owner.id)) {
    if (previous) await stopWatching(env, id);
    return;
  }
  const found = !installation.suspended_at && await candidate(env, jwt, installation, row?.repo_id);
  if (!found) {
    if (previous) await stopWatching(env, id);
    return;
  }
  const decision = await accountDecision(env, owner);
  if (!decision.character || decision.joined && !row?.last_login_at && await paused(env, "joining")) {
    if (previous && decision.fresh && !decision.character) await stopWatching(env, id);
    return;
  }
  const { body } = found;
  // Old installations predate deletion tracking. Only an existing island
  // account can adopt one. Repeat this gate in the write in case of erasure.
  const installed = Math.floor(Date.parse(installation.created_at) / 1000) || 0;
  // Do not replace an existing link or recreate an erased player during
  // discovery. First island login upgrades the same row in place.
  const now = Math.floor(Date.now() / 1000);
  const result = await db.batch([
    db.prepare(`INSERT INTO players (id, login, created_at, last_login_at)
      SELECT ?1, ?2, ?3, 0 WHERE NOT EXISTS (SELECT 1 FROM character_installations WHERE installation_id = ?4 AND player_id IS NULL)
      AND NOT EXISTS (SELECT 1 FROM character_pending_erasure WHERE player_id = ?1)
      AND (?6 > (SELECT started_at FROM character_app_scan) OR EXISTS (SELECT 1 FROM players WHERE id = ?1 AND last_login_at > 0))
      AND NOT EXISTS (SELECT 1 FROM character_repos WHERE repo_id = ?5 AND player_id <> ?1)
      ON CONFLICT(id) DO UPDATE SET login = excluded.login WHERE players.banned_at IS NULL AND players.login <> excluded.login`)
      .bind(owner.id, owner.login, now, id, body.id, installed),
    db.prepare(`INSERT INTO character_installations (installation_id, player_id, checked_at)
      SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM players WHERE id = ?2 AND banned_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM character_pending_erasure WHERE player_id = ?2)
      AND (?5 > (SELECT started_at FROM character_app_scan) OR EXISTS (SELECT 1 FROM players WHERE id = ?2 AND last_login_at > 0))
      AND NOT EXISTS (SELECT 1 FROM character_repos WHERE player_id = ?2 AND repo_id <> ?4 OR repo_id = ?4 AND player_id <> ?2)
      AND NOT EXISTS (SELECT 1 FROM character_installations WHERE installation_id = ?1 AND player_id IS NULL)
      ON CONFLICT(player_id) DO UPDATE SET installation_id = excluded.installation_id, checked_at = excluded.checked_at`)
      .bind(id, owner.id, now, body.id, installed),
  ]);
  if (!result[1].meta.changes) return;
  if (row && row.login !== owner.login) await dropRenamed(env, owner);
  if (await claim(env, owner.id, now, now - NUDGE_GAP_S))
    await syncRepository(env, owner, { selected: found });
};

// If an account was erased before its first scan, turn the temporary
// suppression into the same installation-only record a linked deletion leaves.
const settleErasure = async (env, jwt, row) => {
  const db = env.DB, { player_id: id, erased_at: at } = row;
  await db.prepare("UPDATE character_pending_erasure SET checked_at = unixepoch() WHERE player_id = ?").bind(id).run();
  const { body } = await github(env, "user/" + id);
  if (body && (body.id !== id || !NAME.test(body.login))) return;
  const grant = body && await appRead(jwt, "users/" + body.login + "/installation");
  if (grant && (grant.account?.id !== id || !positive(grant.id))) return;
  const writes = [];
  if (grant && !(Date.parse(grant.created_at) >= (at + 1) * 1000)) {
    writes.push(db.prepare(`INSERT OR IGNORE INTO character_installations (installation_id, checked_at)
      SELECT ?, unixepoch() FROM character_pending_erasure WHERE player_id = ? AND erased_at = ?`).bind(grant.id, id, at));
  }
  writes.push(db.prepare("DELETE FROM character_pending_erasure WHERE player_id = ? AND erased_at = ?").bind(id, at));
  await db.batch(writes);
};

// Bound the work even when a player has not visited in months. Recheck an
// old link separately so missed uninstall events cannot leave it behind.
export const scanInstallations = async env => {
  if (!characterReposEnabled(env) || !appConfigured(env)) return;
  const db = env.DB, jwt = await appJwt(env);
  const { page } = await db.prepare("SELECT page FROM character_app_scan").first();
  const list = await appRead(jwt, "app/installations?per_page=" + PAGE_SIZE + "&page=" + page);
  if (!Array.isArray(list) || list.length > PAGE_SIZE) throw new Error("Invalid installation list");
  const stale = await db.prepare("SELECT installation_id FROM character_installations WHERE checked_at < unixepoch() - 600 ORDER BY checked_at LIMIT 1").first();
  await db.prepare("DELETE FROM character_detached_budget WHERE publish_day < unixepoch() / 86400").run();
  const pending = await db.prepare("SELECT player_id, erased_at FROM character_pending_erasure ORDER BY checked_at LIMIT 1").first();
  const jobs = list.map(item => watchInstallation(env, jwt, item.id, item));
  if (pending) jobs.push(settleErasure(env, jwt, pending));
  // Rotate even when this page already checks the oldest grant. A paused
  // account or a failed lookup must not starve missed uninstalls behind it.
  if (stale) {
    await db.prepare("UPDATE character_installations SET checked_at = unixepoch() WHERE installation_id = ?").bind(stale.installation_id).run();
    if (!list.some(item => item.id === stale.installation_id)) jobs.push(watchInstallation(env, jwt, stale.installation_id));
  }
  const results = await Promise.allSettled(jobs);
  await db.prepare("UPDATE character_app_scan SET page = ?, scanned_at = unixepoch() WHERE page = ?")
    .bind(list.length === PAGE_SIZE ? page + 1 : 1, page).run();
  if (results.some(result => result.status === "rejected")) throw new Error("An installation check failed");
};

const nudgeInstallation = async (env, id) => {
  if (!positive(id) || !appConfigured(env)) return;
  const slot = await env.DB.prepare("UPDATE character_app_scan SET nudged_at = unixepoch() WHERE nudged_at <= unixepoch() - 10").run();
  if (slot.meta.changes) await watchInstallation(env, await appJwt(env), id);
};

// An unsigned nudge can request a fresh read, never supply a login, a
// repository path or a revision. Unknown App hints share one global limit.
const handlePush = async (request, env, ctx) => {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
  if (env.CHARACTER_PUSH_LIMITER) {
    const { success } = await env.CHARACTER_PUSH_LIMITER.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
    if (!success) return json({ error: "Too many nudges" }, 429, { "retry-after": "60" });
  }
  const event = request.headers.get("x-github-event");
  if (event === "ping") return json({ ok: true });
  if (event !== "push" && event !== "installation" && event !== "installation_repositories") return json({ ignored: true }, 202);
  const target = Number(request.headers.get("x-github-hook-installation-target-id"));
  const known = id => positive(id) ? env.DB.prepare(`SELECT p.id, p.login, p.last_login_at, w.installation_id
    FROM character_repos r JOIN players p ON p.id = r.player_id LEFT JOIN character_installations w ON w.player_id = p.id
    WHERE r.repo_id = ?`).bind(id).first() : null;
  let row = event === "push" && target !== Number(env.CHARACTER_APP_ID) && await known(target), body;
  if (!row) {
    try { body = JSON.parse(await readBody(request, PUSH_BYTES) || "null"); } catch { /* Ignore malformed hints. */ }
    if (event === "push") row = await known(body?.repository?.id);
  }
  if (row?.last_login_at) {
    const now = Math.floor(Date.now() / 1000);
    if (await claim(env, row.id, now, now - NUDGE_GAP_S)) ctx?.waitUntil(syncRepository(env, row).catch(() => {}));
  } else if (ctx) ctx.waitUntil(nudgeInstallation(env, row?.installation_id || body?.installation?.id).catch(() => {}));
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
  const link = await env.DB.prepare("SELECT repo_id, repo, head, checked_at, error, outfits FROM character_repos WHERE player_id = ?").bind(playerId).first();
  const { results } = await env.DB.prepare("SELECT handle, digest, commit_sha, published_at, pets FROM character_published WHERE player_id = ? ORDER BY handle").bind(playerId).all();
  return { repository: link?.repo || null, repositoryId: link?.repo_id || null, head: link?.head || null, checkedAt: link?.checked_at || null, error: link?.error || null,
    characters: results.map((r) => ({ handle: r.handle, digest: r.digest, commit: r.commit_sha, publishedAt: r.published_at, ...(r.pets ? { pets: JSON.parse(r.pets) } : null) })),
    outfits: link?.outfits && results.length ? JSON.parse(link.outfits) : null, outfitLimit: OUTFITS_MAX,
    save: { available: appConfigured(env), install: installUrl(env) } };
};

// POST /api/characters/repo/save: the studio's Save for a character its owner publishes from their repository. The page
// bakes the Ooga as it is now dressed (character-baked.js, with `made` naming the island's code and the look it wears)
// and sends `{ handle, base, character }`, `base` the digest it was editing (null: none published yet). The Worker checks
// the file as it checks one read from the repository, reads the repository first if it has moved since (so a push the
// island has not read yet is never written over), refuses with 409 when the character is no longer at `base`, and
// commits it through the island's GitHub App. A collection edit also pins the branch head
// and can be saved on its own without baking or replacing the body. Then it reads the repository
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
  const preset = !!body && Object.hasOwn(body, "outfit"), petEdit = !!body && Object.hasOwn(body, "pet");
  if (petEdit && (preset || typeof body.head !== "string" || !SHA.test(body.head)
    || typeof body.base !== "string" || !DIGEST.test(body.base)))
    return json({ error: "Refresh your pet collection before saving" }, 400);
  if (!body || typeof body.handle !== "string" || !NAME.test(body.handle)
    || (preset ? typeof body.base !== "string" || !SHA.test(body.base) || Object.keys(body).length !== 3
      : !(body.base === null || DIGEST.test(body.base || "")) || (!body.character && !petEdit)))
    return json({ error: "Send a handle, base and either a character or an outfit" }, 400);
  let checked;
  try {
    checked = preset ? parseOutfits(JSON.stringify({ format: 1, outfits: [body.outfit] }))[0]
      : body.character ? checkCharacter(JSON.stringify(body.character), body.handle, player.login, openJoining(env)) : null;
  }
  catch (e) { if (e.refusal) return json({ error: e.message }, 422); throw e; }
  const handle = body.handle, held = await heldBack(env, player.id);
  // Said before anything is committed to their repository.
  if (held) return json({ error: held }, 429, { "retry-after": "3600" });
  let link = await env.DB.prepare("SELECT repo_id, repo, head FROM character_repos WHERE player_id = ?").bind(player.id).first();
  if (!link?.repo_id) { await syncRepository(env, player, { force: true }); link = await env.DB.prepare("SELECT repo_id, repo, head FROM character_repos WHERE player_id = ?").bind(player.id).first(); }
  if (!link?.repo_id) return json({ error: `Make ${player.login}/${REPO_NAME} first (public, on your own account)`, repository: null }, 409);
  let token;
  try {
    // A name-only change can leave the cached name stale until verification.
    // Resolve the installation by the current name of the linked repository.
    const { body: info } = await github(env, `repositories/${link.repo_id}`);
    if (!info || info.private || info.visibility !== "public" || info.owner?.type !== "User" || info.owner.id !== player.id)
      return json({ error: "Your repository must still be public and belong to your account" }, 409);
    link.repo = info.full_name;
    token = await repositoryToken(env, link.repo, link.repo_id);
  }
  catch { return json({ error: "GitHub could not be reached; try again" }, 502); }
  if (!token) return json({ error: `Install the island's GitHub App on ${link.repo} to save from here`, install: installUrl(env) }, 403);
  try {
    const { branch, full, owner, visible } = await branchOf(token, link.repo_id);
    if (!visible || owner !== player.id) return json({ error: "Your repository must still be public and belong to your account" }, 409);
    // A push the island has not read yet is read first, so what the page was editing is compared with the newest.
    const head = (await headOf(env, link.repo_id, null)).sha;
    if (head !== link.head) await syncRepository(env, player, { force: true });
    const current = await env.DB.prepare("SELECT digest, pets FROM character_published WHERE handle = ? AND player_id = ?").bind(handle, player.id).first();
    if (petEdit && (!current || head !== body.head)) return json({ error: "Your repository changed. Reload your pets before saving." }, 409);
    if (preset && (!current || head !== body.base)) return json({ error: "Your repository changed. Refresh the outfits and try again." }, 409);
    if (!preset && (current?.digest ?? null) !== body.base) return json({ error: "Your repository changed since you opened this; its newest look is shown now", digest: current?.digest ?? null }, 409);
    // Choose the path from this commit before writing either file. Never
    // repair a malformed or newer manifest by replacing the player's work.
    const manifest = await readFile(token, full, "ooga.json", head);
    let layout;
    if (manifest) {
      try { layout = parseManifest(manifest.text); }
      catch { return json({ error: "Check ooga.json before saving. No files changed." }, 409); }
    } else if (full.toLowerCase().endsWith("/ooga-characters")) layout = { standard: 1, characters: [] };
    else return json({ error: "Create ooga.json before saving to this repository" }, 409);
    const { standard, characters: handles } = layout;
    const others = handles.filter((h) => h.toLowerCase() !== handle.toLowerCase() && castName(h, player.login) !== handle);
    if (layout.movements) {
      // A body save names the current handle in the manifest. Validate
      // exactly the paths the next sync will read, including a renamed Ooga.
      const names = preset || !checked ? handles : [...others, handle];
      try { for (const named of names) await readMovements(full, head, named); }
      catch (e) { if (e.refusal) return json({ error: e.message }, 409); throw e; }
      if (!handles.some(h => castName(h, player.login) === handle))
        return json({ error: "Add movements for the new character in your repository before saving" }, 409);
    }
    let book;
    if (layout.pets) {
      try { book = JSON.parse(await readPets(full, head)); }
      catch (e) { if (e.refusal) return json({ error: e.message }, 409); throw e; }
    }
    if (layout.mainRoom) {
      try { parseMainRoom(await file(full, head, MAIN_ROOM_PATH, MAIN_ROOM_BYTES)); }
      catch (e) { if (e.refusal) return json({ error: e.message }, 409); throw e; }
    }
    const author = { name: player.login, email: `${player.id}+${player.login}@users.noreply.github.com` };
    if (preset) {
      if (!layout.wardrobe || !handles.some(h => castName(h, player.login) === handle))
        return json({ error: "This Ooga has no repository wardrobe" }, 409);
      const previous = await readFile(token, full, OUTFITS_PATH, head);
      if (!previous?.sha || !previous.text) return json({ error: `Check ${OUTFITS_PATH} before saving` }, 409);
      // Append to the validated file at this commit. Never replace another
      // name or write back a cached list over a newer edit.
      let text;
      try {
        parseOutfits(previous.text);
        const book = JSON.parse(previous.text);
        book.outfits.push(checked);
        text = JSON.stringify(book, null, 2) + "\n";
        parseOutfits(text);
      } catch (e) { if (e.refusal) return json({ error: e.message }, 422); throw e; }
      const wrote = await writeFile(token, full, OUTFITS_PATH, branch, text, previous.sha, `Add an outfit for ${handle}`, author);
      if (wrote.conflict) return json({ error: "Your wardrobe changed. Refresh the outfits and try again." }, 409);
      const result = await syncRepository(env, player, { force: true });
      const latest = await status(env, player.id);
      if (result.error || !latest.outfits?.some(row => row.name === checked.name))
        return json({ error: "Committed on GitHub. Check your repository before trying again." }, 409);
      return json(latest);
    }
    // A broken wardrobe would prevent publication of this character too.
    // Refuse before writing over the owner's current file.
    if (layout.wardrobe) {
      try { parseOutfits(await file(full, head, OUTFITS_PATH, OUTFITS_BYTES)); }
      catch (e) { if (e.refusal) return json({ error: e.message }, 409); throw e; }
    }
    // Both kinds of body save must protect files outside the manifest and
    // name the new path when an owner still publishes under a former handle.
    let path, old, naming;
    if (checked) {
      if (others.length >= CHARACTERS_PER_REPO) return json({ error: `ooga.json already names ${CHARACTERS_PER_REPO} characters` }, 409);
      path = characterPath(standard, handle);
      if (!petEdit || !handles.includes(handle)) {
        old = await readFile(token, full, path, head);
        if (old?.directory) return json({ error: `${path} is a folder in your repository` }, 409);
        if (old && !handles.includes(handle)) return json({ error: `${path} exists outside the manifest. Check it before saving.` }, 409);
      }
      if (others.length !== handles.length - 1 || !handles.includes(handle))
        naming = JSON.stringify({ ...layout, characters: [...others, handle] }) + "\n";
    }
    if (petEdit) {
      if (!book || current.pets !== equipmentWardrobe.encode(book) || !handles.some(h => castName(h, player.login) === handle))
        return json({ error: "Check the published character and pets in ooga.json before saving." }, 409);
      // Keep the other companions exactly as the owner left them. The
      // client chooses only the active companion and that companion's size.
      try {
        if (body.pet === null) book.active = null;
        else {
          const pet = equipmentWardrobe.choice("pet", body.pet);
          book.active = pet.species || "original";
          book.sizes[book.active] = pet.size;
        }
        equipmentWardrobe.repositoryPet(book);
      } catch { return json({ error: "Invalid pet choice" }, 422); }
      const files = [{ path: PETS_PATH, text: JSON.stringify(book, null, 2) + "\n" }];
      if (checked) files.push({ path, text: checked.text });
      if (naming) files.push({ path: "ooga.json", text: naming });
      const commit = await writeLook(token, full, branch, head, files, `Update ${handle}'s companion in Ooga Booga Land`);
      if (!commit) return json({ error: "GitHub declined the update. Refresh your look and check the branch before trying again." }, 409);
      const result = await syncRepository(env, player, { force: true });
      const latest = await status(env, player.id), saved = checked ? await digestOf(checked.text) : current.digest;
      const shown = latest.characters.find(row => row.handle === handle);
      if (result.error || shown?.digest !== saved || !shown.pets || equipmentWardrobe.encode(shown.pets) !== equipmentWardrobe.encode(book))
        return json({ ...latest, error: "Saved on GitHub. Reload to check the latest published look." }, 409);
      return json({ ...latest, saved });
    }
    const wrote = await writeFile(token, full, path, branch, checked.text, old?.sha || null, `Dress ${handle} in the Ooga Booga Land studio`, author);
    if (wrote.conflict) return json({ error: "Your repository changed while saving; try again", digest: current?.digest ?? null }, 409);
    if (naming) {
      const named = await writeFile(token, full, "ooga.json", branch, naming, manifest?.sha || null, `Name ${handle} in ooga.json`, author);
      if (named.conflict) return json({ error: "Your manifest changed during saving. Check ooga.json before retrying." }, 409);
    }
  } catch (e) {
    // An empty repository has no branch to write to.
    if (e.refusal) return json({ error: `${e.message}. Add a README to it on GitHub, then save again` }, 409);
    return json({ error: "GitHub could not be written to just now; try again" }, 502);
  }
  const result = await syncRepository(env, player, { force: true });
  // The App already committed. Report a publication delay separately so Studio can still save equipment.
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
  const room = url.pathname === "/api/characters/repo/room";
  const custom = room && CAST.get(castHandleOf(player.login)?.toLowerCase())?.custom_character === true;
  if (room && request.method === "GET") {
    const published = await env.DB.prepare("SELECT 1 FROM character_published WHERE player_id = ?").bind(player.id).first();
    const backup = await env.DB.prepare("SELECT room_key FROM main_room_backups WHERE player_id = ?").bind(player.id).first();
    return json({ custom: custom || !!published, backup: backup?.room_key || null });
  }
  if (!room && url.pathname !== "/api/characters/repo/sync" && url.pathname !== "/api/characters/repo/save") return json({ error: "not found" }, 404);
  const release = room && request.method === "DELETE";
  if (!release && request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: room ? "GET, POST, DELETE" : "POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
  if (room) {
    if (!await allowed(env.ROOM_LIMITER, "reserve:" + player.id)) return json({ error: "Try again in a minute." }, 429);
    let body;
    try { body = JSON.parse(await readBody(request, 128)); } catch { /* checked below */ }
    const key = body?.room;
    if (!roomKeys.includes(key)) return json({ error: "Choose an open bedroom." }, 400);
    if (release) {
      if (!Number.isSafeInteger(body.expiresAt)) return json({ error: "Choose a current reservation." }, 400);
      if (!await releaseRoom(env.DB, player.id, key, body.expiresAt))
        return json({ error: "This reservation is no longer yours to release." }, 409);
      return json({ released: true });
    }
    const held = await heldBack(env, player.id);
    if (held) return json({ error: held }, 403);
    const replacing = (await inactiveRooms(env, key, player.id)).get(key);
    if (!await reserveRoom(env.DB, player.id, key, custom, replacing?.id))
      return json({ error: "Only a custom Ooga can reserve one open room at a time." }, 409);
    return json({ reserved: true });
  }
  if (url.pathname === "/api/characters/repo/save") return saveCharacter(request, env, player);
  const now = Math.floor(Date.now() / 1000);
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at, acted_at) VALUES (?, 0, ?)
    ON CONFLICT(player_id) DO UPDATE SET acted_at = excluded.acted_at WHERE character_repos.acted_at <= ?`).bind(player.id, now, now - CHECK_EVERY_S).run();
  if (!claimed.meta?.changes) return json({ error: "Checked a moment ago; try again shortly" }, 429, { "retry-after": String(CHECK_EVERY_S) });
  await syncRepository(env, player, { force: true });
  return json(await status(env, player.id));
};

// Recover a missed webhook even while the owner is away. Only already
// assigned repositories can be checked, at most one per read, once per
// interval across visitors. Keep the last snapshot on a network error.
const ROOM_CHECK_S = 300;
const roomList = async (env, ctx) => {
  const results = await roomRows(env.DB);
  const now = Math.floor(Date.now() / 1000), first = results.find(row => row.login && row.checked_at !== null);
  if (ctx && first && first.checked_at <= now - ROOM_CHECK_S) {
    const refresh = async () => {
      if (await claim(env, first.id, now, now - ROOM_CHECK_S)) await syncRepository(env, first);
    };
    ctx.waitUntil(refresh().catch(() => {}));
  }
  const rooms = [];
  const available = results.length >= roomKeys.length ? await inactiveRooms(env) : null;
  for (const row of results) if (row.login) {
    const entry = { key: row.room_key, owner: row.login, layout: JSON.parse(row.layout) };
    const vacant = available?.get(row.room_key);
    if (row.expires_at) Object.assign(entry, { expiresAt: row.expires_at, waiting: !!row.waiting, occupant: row.occupant });
    else if (vacant?.id === row.id) entry.daysAway = vacant.days;
    rooms.push(entry);
  }
  const keys = roomKeys.filter(key => available?.has(key) || !results.some(row => row.room_key === key && !row.login));
  return json({ rooms, now, keys }, 200, { "cache-control": "no-store" });
};

// Public: what is published, at the edge for LIST_S, and one published file by its digest, for good.
const handlePublished = async (request, env, url, ctx) => {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
  const digest = url.pathname.slice("/api/characters/published/".length).replace(/^(?:json|pack)\//, ""), packed = url.pathname.startsWith("/api/characters/published/pack/");
  // Only what the edge does not hold costs a read here, and an address gets so many a minute.
  const spend = () => allowed(env.CHARACTER_READ_LIMITER, clientIp(request));
  if (url.pathname === "/api/characters/published" && url.searchParams.get("rooms") === "1") {
    if (!(await spend())) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    return roomList(env, ctx);
  }
  // Repository wardrobe owners opt in to showing the currently worn look
  // on the roster track too. Never return account IDs, choices declined or presets.
  if (url.pathname === "/api/characters/published" && url.searchParams.get("worn") === "1") {
    if (env.EQUIPMENT_ENABLED !== "1") return json({ worn: [] });
    const key = LIST_KEY + "?worn=1", hit = await caches.default.match(key);
    if (hit) return hit;
    if (!(await spend())) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    const { results } = await env.DB.prepare(`SELECT c.handle, e.item, e.version, e.size, e.wardrobe
      FROM character_published c JOIN character_repos r USING(player_id) JOIN player_equipment e USING(player_id)
      JOIN players p ON p.id = c.player_id
      WHERE r.outfits IS NOT NULL AND r.repo_id IS NOT NULL AND p.banned_at IS NULL
        AND c.handle IN (SELECT value FROM json_each(?)) ORDER BY c.handle LIMIT 256`)
      .bind(JSON.stringify(CAST_ROWS.map(row => row.handle))).all();
    const worn = results.map(({ handle, item, version, size, wardrobe }) => ({
      handle, selection: item === null ? null : { item, version }, size, wardrobe: wardrobe ? JSON.parse(wardrobe) : null
    }));
    const reply = json({ worn }, 200, { "cache-control": "public, max-age=15" });
    ctx?.waitUntil(caches.default.put(key, reply.clone()).catch(() => {}));
    return reply;
  }
  // Older pages retain the small digest list. Opted-in pages can ask
  // for motion and companions with the same cast or bounded set of encountered players.
  const motion = url.searchParams.get("movements") === "1";
  const columns = motion ? "handle, digest, body, movements, pets" : "handle, digest, body";
  if (url.pathname === "/api/characters/published" && url.searchParams.has("handles")) {
    const handles = [...new Set(url.searchParams.get("handles").toLowerCase().split(","))];
    if (handles.length > ASK_MAX || !handles.every((h) => NAME.test(h))) return json({ error: "bad handles" }, 400);
    if (!(await spend())) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    const { results } = await env.DB.prepare(`SELECT ${columns} FROM character_published WHERE handle IN (${handles.map(() => "?").join(",")})`).bind(...handles).all();
    return json({ standard: baked.STANDARD, characters: results }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/characters/published") {
    const key = motion ? MOVEMENT_LIST : LIST_KEY;
    const hit = await caches.default.match(key);
    if (hit) return hit;
    const { results } = await env.DB.prepare(`SELECT ${columns} FROM character_published
      WHERE handle IN (SELECT value FROM json_each(?)) ORDER BY handle`).bind(JSON.stringify(CAST_ROWS.map((row) => row.handle))).all();
    const reply = json({ standard: baked.STANDARD, characters: results }, 200, { "cache-control": `public, max-age=${LIST_S}` });
    ctx?.waitUntil(caches.default.put(key, reply.clone()).catch(() => {}));
    return reply;
  }
  if (!DIGEST.test(digest)) return json({ error: "not found" }, 404);
  const cache = new Request(`https://characters.invalid/published/${packed ? "pack" : "json"}/${digest}`);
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
  // Packed from the JSON as asked for, kept only at the edge: gzipped here, since the edge compresses no binary. A file
  // that would not unpack to the same bytes has no packed copy, and its JSON answers there too.
  const whole = packed ? await new Response(jsonBody).json() : null, small = whole && baked.pack(whole);
  const reply = new Response(small ? await gzip(small) : whole ? JSON.stringify(whole) : jsonBody, { headers: { "content-type": small ? "application/octet-stream" : "application/json; charset=utf-8",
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
