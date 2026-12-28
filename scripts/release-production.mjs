// Routine OBL releases only. The maintainer's terminal records the decision and
// dispatches Actions. In Actions, "verify" only checks the two reviewed inputs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const repo = "OogaBoogaX/oogaboogaland", url = "https://github.com/" + repo;
const workflow = "/actions/workflows/cloudflare-production.yml";
const variable = "/actions/variables/MULTIPLAYER_PRODUCTION_PROFILE";
const revision = /^[0-9a-f]{40}$/;

function digest(sha, value) {
  return createHash("sha256").update(sha + "\n" + value).digest("hex");
}

export function verify({ RELEASE_SHA, MULTIPLAYER_PROFILE, PROFILE_DIGEST }) {
  if (!MULTIPLAYER_PROFILE || !revision.test(RELEASE_SHA) || digest(RELEASE_SHA, MULTIPLAYER_PROFILE) !== PROFILE_DIGEST)
    throw new Error("The approved commit or profile changed at dispatch. Review the release again.");
}

// Ask GitHub for this dispatch's run ID. Never guess by looking up the newest run.
function api(path, method = "GET", body) {
  const args = ["api", "--hostname", "github.com", "-H", "X-GitHub-Api-Version: 2026-03-10",
    "--method", method, "repos/" + repo + path];
  if (body) args.push("--input", "-");
  const data = execFileSync("gh", args, { input: JSON.stringify(body), encoding: "utf8", timeout: 30000,
    maxBuffer: 8 << 20, stdio: ["pipe", "pipe", "inherit"] });
  return data.trim() ? JSON.parse(data) : null;
}

// Use the release's own preflight, even from an older or busy working copy.
// Fetch from the official repository regardless of which fork is origin.
function checkout(base, sha) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  git("fetch", "--no-tags", "--no-write-fetch-head", url + ".git", sha);
  git("merge-base", "--is-ancestor", base, sha);
  const changes = git("log", "--first-parent", "--format=%h %s", base + ".." + sha);
  const cwd = mkdtempSync(join(tmpdir(), "obl-release-"));
  git("worktree", "add", "--quiet", "--detach", cwd, sha);
  return {
    changes: changes.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ""),
    preflight(value) {
      if (git("-C", cwd, "rev-parse", "HEAD") !== sha) throw new Error("The release checkout changed.");
      execFileSync(process.execPath, ["scripts/multiplayer-release.mjs", "production", "preflight"],
        { cwd, stdio: "inherit", env: { PATH: process.env.PATH, RELEASE_SHA: sha, MULTIPLAYER_PROFILE: value } });
    },
    close() { git("worktree", "remove", cwd); }
  };
}

async function ask(prompt) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  terminal.on("SIGINT", () => terminal.close());
  try {
    process.stdout.write(prompt);
    for await (const line of terminal) return line;
  } finally { terminal.close(); }
}

function watch(id) {
  execFileSync("gh", ["run", "watch", String(id), "--repo", "github.com/" + repo, "--exit-status", "--interval", "10"],
    { stdio: "inherit" });
}

export async function release({ api, checkout, ask, watch, log }, preview) {
  const rock = () => api("/git/ref/heads/rock").object.sha;
  const profile = () => api(variable).value;
  const latest = () => {
    const { workflow_runs: runs } = api(workflow + "/runs?branch=rock&event=workflow_dispatch&per_page=30");
    if (runs.some(run => run.status !== "completed")) throw new Error("Another OBL production run is pending. Check Actions.");
    const last = runs.find(run => run.conclusion === "success");
    if (!revision.test(last?.head_sha)) throw new Error("Cannot establish the last successful OBL release. Check Actions.");
    return last.head_sha;
  };
  const { permissions } = api("");
  if (!permissions?.admin && !permissions?.maintain) throw new Error("Sign in to gh as an OBL maintainer.");
  const base = latest(), original = profile(), sha = rock();
  if (!revision.test(sha)) throw new Error("Cannot resolve rock.");
  if (base === sha) throw new Error("This rock revision already has a successful production run.");
  const saved = JSON.parse(original);
  if (typeof saved?.sha !== "string" || !revision.test(saved.sha)) throw new Error("Expected an existing profile with a full SHA. Review it separately.");
  if (saved.mode === "drain" || saved.drainVenues?.length) throw new Error("A drain needs the manual recovery procedure.");
  const value = saved.sha === sha ? original : JSON.stringify({ ...saved, sha });
  const check = expected => {
    if (latest() !== base || profile() !== expected || rock() !== sha)
      throw new Error("Production, the profile or rock changed. Stop and review again.");
  };

  const target = checkout(base, sha);
  try {
    log("Last successful OBL production run at " + base + "\n" + url + "/compare/" + base + "..." + sha);
    log(target.changes);
    log("Saved multiplayer profile\n" + JSON.stringify(saved, null, 2));
    log("Proposed rock commit " + sha + "\nOnly the profile SHA may change. Check staging requirements first.");
    target.preflight(value);
    if (preview) return log("Preview complete. No GitHub changes or dispatch.");
    const answer = await ask("To record approval on #1480, pin the profile and deploy OBL production, type the full commit SHA\n> ");
    if (answer !== sha) throw new Error("Approval cancelled. No GitHub changes.");
    check(original);
    const body = "Approved routine OBL production release from `rock` at [" + sha + "](" + url + "/commit/" + sha +
      "). [Changes since the last successful release](" + url + "/compare/" + base + "..." + sha +
      "). Keep all multiplayer settings unchanged. Only the profile SHA is approved for update.";
    const comment = api("/issues/1480/comments", "POST", { body });
    log("Approval recorded at " + comment.html_url);
    if (value !== original) {
      check(original);
      api(variable, "PATCH", { value });
      log("Updated MULTIPLAYER_PRODUCTION_PROFILE for " + sha);
    }
    const pinned = profile();
    if (pinned !== value) throw new Error("Could not verify the saved profile. Inspect it before retrying.");
    target.preflight(pinned);
  } finally { target.close(); }

  check(value);
  log("Dispatching once. If interrupted, check Actions before retrying.");
  const run = api(workflow + "/dispatches", "POST", { ref: "rock", inputs: { profile_digest: digest(sha, value) } });
  if (!Number.isSafeInteger(run?.workflow_run_id)) throw new Error("Dispatch result unknown. Inspect Actions before retrying.");
  log(url + "/actions/runs/" + run.workflow_run_id);
  await watch(run.workflow_run_id);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === "verify") verify(process.env);
    else {
      const preview = args.length === 1 && args[0] === "--dry-run";
      if (args.length && !preview) throw new Error("Usage: npm run release:production [-- --dry-run]");
      if (process.env.GITHUB_ACTIONS || !preview && (!process.stdin.isTTY || !process.stdout.isTTY))
        throw new Error("A maintainer must approve the release in an interactive terminal.");
      await release({ api, checkout, ask, watch, log: console.log }, preview);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
