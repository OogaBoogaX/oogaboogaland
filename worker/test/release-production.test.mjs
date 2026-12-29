// Simulate both GitHub and the maintainer. No command in this fixture can
// contact GitHub, publish a decision or launch a workflow.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { release, verify } from "../../scripts/release-production.mjs";
import { validateProfile } from "../../scripts/multiplayer-release.mjs";

const base = "a".repeat(40), sha = "b".repeat(40), moved = "c".repeat(40);
const saved = { mode: "partitioned", owners: 48, siteLimit: 128, capacity: 128, transfer: false,
  venues: ["casino", "arcade", "studio", "sphere", "hq"], sha: base };
const workflow = "/actions/workflows/cloudflare-production.yml", variable = "/actions/variables/MULTIPLAYER_PRODUCTION_PROFILE";

function fixture() {
  const f = {
    rock: sha, permissions: { maintain: true }, value: JSON.stringify(saved), logs: [], events: [],
    runs: [{ status: "completed", conclusion: "failure", head_sha: sha },
      { status: "completed", conclusion: "success", head_sha: base }],
    api(path, method = "GET", data) {
      if (method === "GET") {
        if (!path) return { permissions: f.permissions };
        if (path === workflow + "/runs?branch=rock&event=workflow_dispatch&per_page=30") return { workflow_runs: f.runs };
        if (path === "/git/ref/heads/rock") return { object: { sha: f.rock } };
        if (path === variable) return { value: f.value };
      }
      if (method === "POST" && path === "/issues/1480/comments") {
        assert.match(data.body, new RegExp(sha));
        f.events.push("record");
        f.onRecord?.();
        return { html_url: "https://example.org/approval" };
      }
      if (method === "PATCH" && path === variable) {
        f.events.push("pin");
        f.value = data.value;
        f.onPin?.();
        return null;
      }
      if (method === "POST" && path === workflow + "/dispatches") {
        f.events.push("dispatch");
        f.dispatch = data;
        return f.result;
      }
      assert.fail(method + " " + path);
    },
    checkout(from, to) {
      assert.equal(from, base);
      assert.equal(to, sha);
      return {
        changes: "New island change",
        preflight(value) {
          f.events.push("preflight");
          validateProfile("production", JSON.parse(value), sha);
          f.onCheck?.();
        },
        close() { f.events.push("close"); }
      };
    },
    log(line) { f.logs.push(line); },
    ask() { f.events.push("prompt"); f.onAsk?.(); return f.answer; },
    answer: sha, result: { workflow_run_id: 326 },
    watch(id) { f.events.push("watch " + id); }
  };
  return f;
}

test("regression: a failed attempt leaves the prior success as the base, only the approved SHA changes and we watch that dispatch", async () => {
  const f = fixture();
  await release(f);
  assert.deepEqual(f.events, ["preflight", "prompt", "record", "pin", "preflight", "close", "dispatch", "watch 326"]);
  assert.deepEqual(JSON.parse(f.value), { ...saved, sha });
  assert.equal(f.dispatch.ref, "rock");
  assert.deepEqual(Object.keys(f.dispatch.inputs), ["profile_digest"]);
  const input = { RELEASE_SHA: sha, MULTIPLAYER_PROFILE: f.value, PROFILE_DIGEST: f.dispatch.inputs.profile_digest };
  verify(input);
  for (const changed of [{ RELEASE_SHA: moved }, { MULTIPLAYER_PROFILE: "" },
    { MULTIPLAYER_PROFILE: JSON.stringify({ ...saved, sha, transfer: true }) }])
    assert.throws(() => verify({ ...input, ...changed }), /changed/);
});

test("rule: a preview, short SHA, wrong SHA or cancellation cannot approve a deployment", async () => {
  const preview = fixture();
  await release(preview, true);
  assert.deepEqual(preview.events, ["preflight", "close"]);
  for (const line of [base, sha, "New island change", '"transfer": false']) assert.ok(preview.logs.join("\n").includes(line));
  for (const answer of ["yes", "", undefined, sha.slice(0, 8), moved]) {
    const f = fixture();
    f.answer = answer;
    await assert.rejects(release(f), /cancelled/);
    assert.deepEqual(f.events, ["preflight", "prompt", "close"]);
  }
});

test("rule: require a maintainer, a successful baseline, an idle workflow and a valid routine profile before prompting", async () => {
  for (const change of [{ permissions: { push: true } }, { runs: [] }, { rock: base },
    { value: "" }, { value: "{}" }, { value: JSON.stringify({ ...saved, mode: "drain" }) },
    { value: JSON.stringify({ ...saved, owners: 0 }) }, { runs: [{ status: "queued" }, ...fixture().runs] }]) {
    const f = Object.assign(fixture(), change);
    await assert.rejects(release(f));
    assert.ok(f.events.every(e => e === "preflight" || e === "close"));
  }
});

test("rule: stale approval never follows a moving branch, another release or a changed profile", async () => {
  for (const change of [f => { f.rock = moved; }, f => { f.value += " "; }, f => { f.runs[1].head_sha = moved; }]) {
    const f = fixture();
    f.onAsk = () => change(f);
    await assert.rejects(release(f), /changed/);
    assert.deepEqual(f.events, ["preflight", "prompt", "close"]);
  }
  const concurrent = fixture();
  concurrent.onRecord = () => concurrent.runs.unshift({ status: "queued" });
  await assert.rejects(release(concurrent), /pending/);
  assert.deepEqual(concurrent.events, ["preflight", "prompt", "record", "close"]);
  for (const step of ["onRecord", "onPin", "onCheck"]) {
    const f = fixture();
    f[step] = () => {
      if (step === "onRecord" || step === "onPin") f.value = JSON.stringify({ ...saved, sha, owners: 64 });
      else if (f.events.includes("pin")) f.rock = moved;
    };
    await assert.rejects(release(f), /changed|verify/);
    assert.equal(f.events.includes("pin"), step !== "onRecord");
    assert.equal(f.events.at(-1), "close");
  }
});

test("rule: a failed write or preflight blocks dispatch, an unknown dispatch or failed watch is never retried", async () => {
  const fail = () => { throw new Error("interrupted"); };
  for (const stage of ["onRecord", "onPin", "onCheck", "watch"]) {
    const f = fixture();
    f[stage] = () => { if (stage !== "onCheck" || f.events.includes("pin")) fail(); };
    await assert.rejects(release(f), /interrupted/);
    assert.equal(f.events.filter(e => e === "dispatch").length, stage === "watch" ? 1 : 0);
    assert.equal(f.events.includes("close"), true);
  }
  const f = fixture();
  f.value = JSON.stringify({ ...saved, sha });
  f.result = null;
  await assert.rejects(release(f), /unknown/);
  assert.deepEqual(f.events, ["preflight", "prompt", "record", "preflight", "close", "dispatch"]);
});

test("rule: piped approval cannot dispatch and the Actions verifier never needs gh", () => {
  const script = fileURLToPath(new URL("../../scripts/release-production.mjs", import.meta.url));
  const run = args => spawnSync(process.execPath, [script, ...args], { input: sha + "\n", env: { PATH: "" }, encoding: "utf8" });
  assert.match(run([]).stderr, /interactive terminal/);
  assert.match(run(["verify"]).stderr, /commit or profile changed/);
});
