// The same GitHub client as the scheduled job, with a local timeline and a clock in days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createGitHub } from "../../scripts/character-github.mjs";
import { sweepDrafts, writesEnabled } from "../../scripts/draft-prs.mjs";

const time = days => Date.UTC(2026, 0, 1) + days * 86400000;
const stamp = days => new Date(time(days)).toISOString();
const label = { name: "keep-draft" };
const actions = { type: "Bot", login: "github-actions[bot]" };
const event = (event, day) => ({ event, created_at: stamp(day), node_id: event + day });

function fixture() {
  const pr = { number: 42, state: "open", draft: true, user: { type: "User" }, labels: [],
    base: { ref: "rock" }, head: { sha: "a" }, created_at: stamp(0), updated_at: stamp(0) };
  const f = { pr, events: [], fresh: {}, writes: [], logs: [] };
  const gh = createGitHub("example/land", "fixture", async (url, { method, body }) => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.slice("/repos/example/land/".length);
    const page = (searchParams.get("page") - 1) * 100;
    if (method === "GET") {
      if (path === "labels/keep-draft") return Response.json(label, { status: f.noLabel ? 404 : 200 });
      if (path === "pulls") return Response.json([pr]);
      if (path === "pulls/42") return Response.json({ ...pr, ...f.fresh });
      if (path === "issues/42/timeline") {
        if (page && f.failPage) return Response.json({}, { status: 503 });
        return Response.json(f.events.slice(page, page + 100));
      }
    }
    const value = JSON.parse(body);
    if (method === "POST" && path === "issues/42/comments") {
      if (f.failPost) return Response.json({}, { status: 403 });
      f.events.push({ ...event("commented", f.day), user: actions, body: value.body });
    } else if (method === "PATCH" && path === "pulls/42") {
      assert.deepEqual(value, { state: "closed" });
      pr.state = value.state;
    } else assert.fail(`Unexpected request ${method} ${path}`);
    f.writes.push(method);
    return Response.json(value);
  });
  f.run = (day, apply = true) => {
    f.day = day;
    f.writes.length = 0;
    return sweepDrafts(gh, { apply, now: () => time(day), log: msg => f.logs.push(msg) });
  };
  return f;
}

test("rule: only an enabled schedule on official rock can change a PR", () => {
  const env = { GITHUB_REPOSITORY: "OogaBoogaX/oogaboogaland", GITHUB_REF: "refs/heads/rock", GITHUB_EVENT_NAME: "schedule" };
  assert.equal(writesEnabled(env), false);
  env.DRAFT_PR_AUTOCLOSE = "true";
  assert.equal(writesEnabled(env), true);
  assert.equal(writesEnabled({ ...env, GITHUB_EVENT_NAME: "workflow_dispatch" }), false);
  assert.throws(() => writesEnabled({ ...env, GITHUB_REPOSITORY: "other/fork" }), /official rock/);
  assert.throws(() => writesEnabled({ ...env, GITHUB_REF: "refs/heads/topic" }), /official rock/);
});

test("rule: one reminder at seven days, close at fourteen even after pushes and comments", async () => {
  const f = fixture();
  await f.run(6.999);
  assert.deepEqual(f.writes, []);
  await f.run(7);
  assert.deepEqual(f.writes, ["POST"]);
  assert.match(f.events[0].body, /2026-01-15 00:00 UTC/);
  assert.match(f.events[0].body, /keep-draft/);
  f.events.push(event("committed", 11), { ...event("commented", 13), user: f.pr.user, body: "Still here" });
  f.pr.updated_at = stamp(13);
  f.pr.head.sha = "b";
  await f.run(13.999);
  assert.deepEqual(f.writes, []);
  await f.run(14);
  assert.deepEqual(f.writes, ["PATCH", "POST"]);
  assert.match(f.events.at(-1).body, /administrative closure/);
  await f.run(15);
  assert.deepEqual(f.writes, []);
});

test("rule: old drafts get a full week after a delivered notice, even after a failed run or a copied marker", async () => {
  const f = fixture();
  await f.run(20, false);
  assert.deepEqual(f.logs, ["#42 would remind"]);
  assert.deepEqual(f.writes, []);
  f.failPost = true;
  await assert.rejects(f.run(21), AggregateError);
  f.failPost = false;
  await f.run(25);
  assert.match(f.events[0].body, /2026-02-02/);
  f.events[0].user = f.pr.user;
  await f.run(32);
  assert.deepEqual(f.writes, ["POST"]);
  await f.run(38.999);
  assert.deepEqual(f.writes, []);
  await f.run(39, false);
  assert.deepEqual(f.writes, []);
  assert.equal(f.logs.at(-1), "#42 would close");
  await f.run(39);
  assert.equal(f.pr.state, "closed");
});

test("rule: becoming ready ends the period, a return to draft or reopening starts a new one", async () => {
  const f = fixture();
  await f.run(7);
  f.events.push(event("ready_for_review", 9));
  f.pr.draft = false;
  await f.run(20);
  assert.deepEqual(f.writes, []);
  f.pr.draft = true;
  f.events.push(event("convert_to_draft", 21));
  await f.run(27);
  assert.deepEqual(f.writes, []);
  await f.run(28);
  assert.deepEqual(f.writes, ["POST"]);
  await f.run(35);
  f.pr.state = "open";
  f.events.push(event("closed", 35), event("reopened", 40));
  await f.run(46);
  assert.deepEqual(f.writes, []);
  await f.run(47);
  assert.deepEqual(f.writes, ["POST"]);
});

test("rule: maintainers get a review reminder every 30 days on hold and release gives fresh notice", async () => {
  const f = fixture();
  await f.run(7);
  f.pr.labels = [label];
  f.events.push({ ...event("labeled", 10), label });
  for (const day of [14, 39, 40, 41, 69, 70]) {
    await f.run(day);
    assert.deepEqual(f.writes, day === 40 || day === 70 ? ["POST"] : []);
  }
  assert.match(f.events.at(-1).body, /still blocked/);
  f.pr.labels = [];
  f.events.push({ ...event("unlabeled", 72), label });
  await f.run(72);
  assert.deepEqual(f.writes, ["POST"]);
  await f.run(79);
  assert.equal(f.pr.state, "closed");
});

test("rule: only open user drafts against rock qualify, including at the last read before closure", async () => {
  for (const change of [{ user: actions }, { state: "closed" }, { base: { ref: "other" } }, { draft: false }]) {
    const f = fixture();
    Object.assign(f.pr, change);
    await f.run(15);
    assert.deepEqual(f.writes, []);
  }
  for (const change of [{ draft: false }, { labels: [label] }, { head: { sha: "new" } }, { updated_at: stamp(14) }]) {
    const f = fixture();
    await f.run(7);
    f.fresh = change;
    await f.run(14);
    assert.deepEqual(f.writes, []);
  }
});

test("contract: read the entire timeline and make no changes if the history or exemption label is unavailable", async () => {
  const f = fixture();
  f.events.push(...Array.from({ length: 100 }, () => event("committed", 1)), event("convert_to_draft", 18));
  f.failPage = true;
  await assert.rejects(f.run(19), AggregateError);
  assert.deepEqual(f.writes, []);
  f.failPage = false;
  await f.run(19);
  assert.deepEqual(f.writes, []);
  await f.run(25);
  assert.deepEqual(f.writes, ["POST"]);
  f.noLabel = true;
  await assert.rejects(f.run(32), /404/);
  assert.deepEqual(f.writes, []);
});
