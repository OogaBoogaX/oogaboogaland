// Achievements (src/achievements.js) over the real migrations: who may report, what a report may claim, that one is
// awarded once an account, and that it shows on the profile.
import { memoryD1 } from "./cloudflare-host.mjs";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";
import assert from "node:assert/strict";

const { award, createAchievementsHandler } = await import("../src/achievements.js");
const { readProfile } = await import("../src/profiles.js");
const SITE = "https://obl.example", A = globalThis.BL.achievements, LAB = A.get("lab-explorer"), WHOLE = A.full(LAB);

const setup = (player = 7) => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url)), env = { SITE_ORIGIN: SITE, DB };
  let at = 1_000_000;
  for (const [id, login] of [[7, "zz-alice"], [8, "zz-bob"]]) DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (?, ?, 1, 1)").run(id, login);
  const handler = createAchievementsHandler(async () => player ? { player: { id: player } } : null, () => at);
  const call = async (method, body, origin = SITE) => {
    const res = await handler(new Request(`${SITE}/api/achievements`, { method, headers: { origin, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, ...await res.json() };
  };
  const report = (step, parts) => call("POST", { achievement: LAB.id, step, parts });
  const read = async (step) => { await report(step, 1); at += LAB.pace * LAB.parts; return report(step, WHOLE); };
  return { env, call, report, read, wait: (ms) => { at += ms; } };
};

test("rule: achievements are read and reported only by a signed-in account, from the site", async () => {
  assert.equal((await setup(0).call("GET")).status, 401);
  assert.equal((await setup(0).report("seed", 1)).status, 401);
  assert.equal((await setup().call("GET", null, "https://evil.example")).status, 403);
});

test("rule: a report names a real step and its parts, starts at the first and keeps a reader's pace", async () => {
  const { call, report, wait } = setup();
  for (const bad of [{}, { achievement: "nope", step: "seed", parts: 1 }, { achievement: LAB.id, step: "nope", parts: 1 }, { achievement: LAB.id, step: "seed", parts: 0 }, { achievement: LAB.id, step: "seed", parts: WHOLE + 1 }])
    assert.equal((await call("POST", bad)).status, 400);
  assert.deepEqual(await report("seed", WHOLE), { status: 409, error: "start" });
  assert.equal((await report("seed", 1)).parts, 1);
  const early = await report("seed", WHOLE);
  assert.equal(early.error, "early");
  assert.equal(early.wait, LAB.pace * (LAB.parts - 1));
  wait(early.wait);
  assert.deepEqual(await report("seed", WHOLE), { status: 200, parts: WHOLE, done: 1, at: null, fresh: false });
  // Another device, with fewer of its parts seen, takes none away.
  assert.equal((await report("seed", 3)).parts, WHOLE);
});

test("rule: the last step earns the achievement once, for that account alone, and its profile shows it", async () => {
  const { env, call, read, report } = setup();
  assert.deepEqual((await readProfile(env, "zz-alice")).collection, { badges: [] });
  for (const step of LAB.steps.slice(1)) assert.equal((await read(step)).fresh, false);
  const last = await read(LAB.steps[0]);
  assert.equal(last.fresh, true);
  assert.equal(last.done, LAB.steps.length);
  assert.equal((await report(LAB.steps[0], WHOLE)).fresh, false);
  assert.equal(await award(env.DB, 7, LAB.id), false);
  const own = await call("GET");
  assert.deepEqual(own.earned, [{ id: LAB.id, at: last.at }]);
  assert.equal(A.done(LAB, own.progress[LAB.id]), LAB.steps.length);
  assert.deepEqual((await readProfile(env, "zz-alice")).collection, { badges: [{ id: LAB.id, at: last.at }] });
  assert.deepEqual((await readProfile(env, "zz-bob")).collection, { badges: [] });
  env.DB.raw.prepare("DELETE FROM players WHERE id = 7").run();
  for (const table of ["player_achievements", "achievement_steps"]) assert.equal(env.DB.raw.prepare(`SELECT count(*) n FROM ${table}`).get().n, 0);
});

test("contract: Lab Explorer's steps are the hall's lessons and their pages", () => {
  const context = createContext({ window: {} });
  context.window.BL = {};
  runInContext(readFileSync(new URL("../../src/js/cleanroom-lessons.js", import.meta.url), "utf8"), context);
  const { LESSONS } = context.window.BL.cleanroomLessons;
  assert.deepEqual([...LAB.steps].sort(), Object.keys(LESSONS).sort());
  for (const lesson of Object.values(LESSONS)) assert.equal(lesson.pages.length, LAB.parts);
});
