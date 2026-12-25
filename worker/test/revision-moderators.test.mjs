// The island's scheduled read, the real migration and its private permission view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { routeFixture } from "./routes.mjs";
import { syncRevisionModerators } from "../src/revision-moderators.js";

const environment = () => ({ DB: memoryD1(new URL("../migrations/", import.meta.url)), REVISION_MODERATORS_TOKEN: "fixture" });
const user = (id, role_name = "triage") => ({ id, type: "User", role_name, permissions: { admin: role_name === "admin" } });
const roster = env => env.DB.raw.prepare("SELECT github_id FROM active_revision_moderators ORDER BY github_id").all().map(row => row.github_id);
const link = (page, rel) => `<https://api.github.com/repositories/1/collaborators?page=${page}>; rel="${rel}"`;
const page = (rows, links) => Response.json(rows, { headers: links ? { link: links } : {} });

test("contract: the scheduled read includes direct and inherited effective roles even when the separate chat sync fails", async () => {
  const env = environment(), requests = [];
  const people = Array.from({ length: 100 }, (_, i) => user(i + 1));
  people[0] = user(1, "maintain");
  people[1] = user(2, "write");
  people[2] = { ...user(3, "admin"), type: "Bot" };
  const pages = [page([people[0]], link(101, "last")), page(people, link(2, "next")), page([user(101, "admin")], link(1, "prev"))];
  const { worker } = routeFixture({ fetcher: async (url, init) => { requests.push({ url, init }); return pages.shift(); } });
  const pending = [];
  await worker.scheduled({ cron: "3,13,23,33,43,53 * * * *", scheduledTime: Date.now() }, env, { waitUntil: task => pending.push(task) });
  const results = await Promise.allSettled(pending);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.match(results.find(r => r.status === "rejected").reason.message, /Chat host roster refresh failed/);
  assert.deepEqual(roster(env), [1, 101]);
  assert.equal(requests.length, 3);
  for (const { url, init } of requests) {
    assert.ok(url.startsWith("https://api.github.com/repos/OogaBoogaX/oogaboogaland/collaborators?affiliation=all&"));
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.authorization, "Bearer fixture");
  }
  assert.equal(env.DB.raw.prepare("SELECT count(*) FROM chat_host_roster").get()["count(*)"], 0);
});

test("rule: incomplete, failed and late reads cannot replace or extend a grant, and a complete read recovers or revokes it", async () => {
  const env = environment(), now = Date.now(), keeper = user(1, "admin");
  const sync = (at, ...pages) => syncRevisionModerators(env, at, async () => pages.shift());
  const start = now - 60000;
  await sync(start, page([keeper]), page([keeper]));
  assert.deepEqual(roster(env), [1]);
  const stored = () => env.DB.raw.prepare("SELECT * FROM revision_moderators").get();
  const good = stored();
  for (const pages of [
    [new Response(null, { status: 302 })],
    [page([keeper], link(2, "last")), page([keeper])],
    [page([keeper], link(2, "last")), page([keeper, keeper])],
    [page([keeper]), page([user(0, "admin")])],
    [page([keeper]), page([{}])],
    [page([keeper]), page([keeper], link(2, "next"))],
    [page([keeper], link(101, "last")), page(Array.from({ length: 100 }, (_, i) => user(i + 1)), link(2, "next")), new Response(null, { status: 503 })],
  ]) {
    await assert.rejects(sync(now, ...pages), /Revision moderator refresh failed/);
    assert.deepEqual(stored(), good);
  }
  await syncRevisionModerators({ DB: env.DB }, now, () => assert.fail("no fetch without credentials"));
  await sync(start - 1000, page([]), page([]));
  assert.deepEqual(stored(), good);
  env.DB.raw.exec("UPDATE revision_moderators SET checked_at = unixepoch() - 1800");
  assert.deepEqual(roster(env), []);
  await sync(now - 1000, page([keeper]), page([keeper]));
  assert.deepEqual(roster(env), [1]);
  await sync(now, page([]), page([]));
  assert.deepEqual(roster(env), []);
  await sync(now - 1000, page([keeper]), page([keeper]));
  assert.deepEqual(roster(env), []);
});
