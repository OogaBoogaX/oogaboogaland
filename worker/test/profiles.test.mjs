// Character Profiles (src/profiles.js) over the real migrations: a profile belongs to the account that owns the Ooga,
// so a renamed GitHub login takes it along and the login given up leads to none of it.
import { memoryD1 } from "./cloudflare-host.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { readProfile, profileOps } = await import("../src/profiles.js");
const MIGRATIONS = new URL("../migrations/", import.meta.url);

const setup = () => {
  const DB = memoryD1(MIGRATIONS);
  const add = (id, login, last = 0) => DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?, ?, 1, ?)").run(id, login, last);
  // An account only Ooga Chat has made (last_login_at 0), with a saved profile, and another island account.
  add(7, "zz-alice");
  DB.raw.prepare("INSERT INTO player_profiles (player_id, character, body, revision, updated_at) VALUES (7, 'zz-alice', ?, 2, 1)")
    .run(JSON.stringify({ bio: "Alice's", lnurl: "alice@getalby.com" }));
  add(8, "zz-bob", 100);
  return { DB };
};
const ops = profileOps({ contributorForEnv: () => async () => null });
const as = (id, login) => ({ provider: "github", providerUserId: String(id), login });
const read = (env, handle, principal = null) => ops.profile.run(env, { payload: { handle }, principal });

test("a renamed Ooga Chat contributor's profile follows their verified login", async () => {
  const env = setup();
  assert.equal((await readProfile(env, "zz-alice")).lnurl, "alice@getalby.com");
  const { profile } = await read(env, "zz-alice2", as(7, "zz-alice2"));
  assert.equal(profile.handle, "zz-alice2");
  assert.equal(profile.revision, 2);
  assert.equal(profile.lnurl, "alice@getalby.com");
  await assert.rejects(read(env, "zz-alice"), { code: "not_found" });
});

test("a login another account holds is left be, and the read still answers", async () => {
  const env = setup();
  await assert.rejects(read(env, "zz-bob-none", as(7, "zz-bob")), { code: "not_found" });
  assert.equal(env.DB.raw.prepare("SELECT login FROM players WHERE id = 7").get().login, "zz-alice");
  assert.equal((await readProfile(env, "zz-alice")).bio, "Alice's");
});
