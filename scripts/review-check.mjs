// "Watchtower review", the status rock can require: a PR touching a protected area (sign-in, saves, payments,
// workflows, production config) or the page's own code needs a clean Watchtower review of the change it merges. Every
// other PR passes at once. Run from rock alone by .github/workflows/review-check.yml with the character App's token; PR files are read
// as text through the API and never executed. See docs/review-check.md.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createGitHub } from "./character-github.mjs";
import { isMaintainer } from "./character-submissions.mjs";
import { OPERATORS } from "./character-operators.mjs";

export const CONTEXT = "Watchtower review";
// The switch an admin pauses automated reviews with: the App's own newest status of this name on rock's first
// commit, which no one else can post as the App.
export const SWITCH = "Watchtower review switch", SWITCH_COMMIT = "43412ba0bb5e31a4114ebc9d48ce300f2f009765";
const OFF = "Turned off by ";
const NEEDS_MAINTAINER = "Watchtower's verdict on this change needs a maintainer";

const PROTECTED = [
  /^\.github\//,
  // Settings that npm, Wrangler and its bundler read on their own, any of which can name code to run or where to send.
  /(^|\/)(package(-lock)?|npm-shrinkwrap|[jt]sconfig[^/]*)\.json$/,
  /(^|\/)\.(npmrc|env[^/]*|dev\.vars[^/]*)$/,
  /(^|\/)(node_modules|\.wrangler)\//,
  /^wrangler[^/]*$/,
  /^scripts\/partition-config\.mjs$/,
  /(^|\/)_headers$/,
  /^worker\/(chat\/)?(src|migrations)\//,
  /^worker\/motion\//,
  /^src\/js\/(donations|donation-popup|donation-rate|factory-kiosk[^/]*|qr|dsb-tv|net|character-profile|profile-island)\.js$/, // the last two show and hand over players' tip addresses
  /^(worker\/chat\/stage|test\/browser)\.mjs$/,
  /^src\/ooga-chat\/(service-worker|ooga-chat-(app|auth|http|donor))\.js$/,
  /^src\/js\/native-icons\.js$/, // run by scripts/ooga-chat.mjs
];
// Generated data, with no code in it.
const GENERATED = [/^worker\/src\/[^/]+\.gen\.json$/];
const ROUTES = "worker/src/rescue-routes.js";
const ROUTE_DATA = /^(export const RESCUE_ROUTE_(SOURCE|REVISION) = '[0-9a-f]{64}';|export const RESCUE_ROUTE_LIMITED = Object\.freeze\(\[[\d,]*\]\);|[\s[\]\d,-]*)$/;

// Equipment generators wrap JSON in a single known registration call. Their payloads can exceed GitHub's patch cap,
// so verify the entire ordinary blob on both sides, never a truncated patch or a filename alone.
const EQUIPMENT = new Map([
  ["src/js/equipment-hats.gen.js", ["hats", "globalThis.BL.equipmentHats.register(", ["array", "object"]]],
  ["src/js/equipment-hat-data.gen.js", ["hats", "window.BL.characterEquipment.seed(", ["object", "object"]]],
  ["src/js/equipment-wardrobe.gen.js", ["wardrobe", "globalThis.BL.equipmentWardrobe.register(", ["array"]]],
  ["src/js/equipment-wardrobe-data.gen.js", ["wardrobe", "globalThis.BL.equipmentWardrobe.seed(", ["object"]]],
]);
const equipmentData = (source, [kind, call, types]) => {
  const header = kind === "hats" ? "// Generated from immutable src/equipment/hats archives by scripts/equipment-hats.mjs; do not edit."
    : "// Generated from src/equipment/wardrobe by scripts/equipment-wardrobe.mjs; do not edit.";
  const prefix = header + "\n" + call;
  if (!source?.startsWith(prefix) || !source.endsWith(");\n")) return false;
  const data = source.slice(prefix.length, -3);
  try {
    const values = JSON.parse(`[${data}]`, (key, value) => {
      if (key === "__proto__") throw new Error("Not a plain JSON property");
      return value;
    });
    return values.length === types.length && values.every((value, i) =>
      types[i] === "array" ? Array.isArray(value) : value && typeof value === "object" && !Array.isArray(value))
      && JSON.stringify(values).slice(1, -1) === data;
  } catch { return false; }
};
const generatedEquipment = async (gh, pr, files) => {
  const data = new Set();
  for (const file of files) {
    const format = EQUIPMENT.get(file.filename);
    if (!format || file.status !== "modified" || file.previous_filename || !pr.base?.sha) continue;
    try {
      const max = 8 * 1024 * 1024;
      const before = await gh.file(pr.base.sha, file.filename, max);
      const after = await gh.file(pr.head.sha, file.filename, max);
      if (before && after && after.sha === file.sha && equipmentData(before.source, format) && equipmentData(after.source, format))
        data.add(file.filename);
    } catch { /* Missing, oversized, nonregular or unreadable files remain protected. */ }
  }
  return data;
};

const PAGE = "src/index.html";
// Character submissions have their own ownership and review checks. Styles count: one can cover or replace what a screen shows.
const PAGE_CODE = /^src\/(?!characters\/).+\.(?:[cm]?js|html?|css)$/i;

// The code that runs with a Worker's secrets or a workflow's token, or builds the site and its content policy, followed
// through its imports and the page files its scripts run. Read from this checkout, which is rock's: a PR that adds an import changes a file already here.
const root = new URL("../", import.meta.url);
let reached = null;
export const reachable = () => {
  if (reached) return reached;
  reached = new Set();
  const text = (path) => readFileSync(new URL(path, root), "utf8");
  const page = new Set(readdirSync(new URL("src/js/", root)));
  const follow = (path) => {
    if (reached.has(path) || !existsSync(new URL(path, root))) return;
    reached.add(path);
    if (!/\.m?js$/.test(path)) return;
    const source = text(path);
    // The release renderer starts this script in a child process. Follow
    // its imports just as we do for an ES module in the deployment job.
    if (path === "scripts/multiplayer-release.mjs") follow("scripts/partition-config.mjs");
    // A script that runs the page's files through `vm` names them, and names more than it runs. Ooga Chat's build is
    // the exception: it names the files it copies, and the one it runs is in PROTECTED.
    if (path.startsWith("scripts/") && path !== "scripts/ooga-chat.mjs" && source.includes("node:vm"))
      for (const [, name] of source.matchAll(/["'/]([\w.-]+?)(?:\.js)?["'`]/g)) if (page.has(`${name}.js`)) reached.add(`src/js/${name}.js`);
    for (const [, from] of source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"']+)["']/g)) follow(new URL(from, new URL(path, root)).pathname.slice(root.pathname.length));
  };
  for (const dir of ["worker/src/", "worker/chat/src/", "worker/motion/"]) for (const name of readdirSync(new URL(dir, root), { recursive: true })) if (/\.m?js$/.test(name)) follow(dir + name);
  for (const name of readdirSync(new URL(".github/workflows/", root))) for (const [path] of text(`.github/workflows/${name}`).matchAll(/scripts\/[\w-]+\.mjs/g)) follow(path);
  for (const [name, command] of Object.entries(JSON.parse(text("package.json")).scripts)) if (/^build(:|$)/.test(name)) for (const [path] of command.matchAll(/scripts\/[\w-]+\.mjs/g)) follow(path);
  return reached;
};

const changedLines = (file) => (file.patch || "").split("\n").filter((line) => /^[+-]/.test(line));
// The page from its first byte to the end of its one policy element, so nothing can be slipped in ahead of it either.
// Null when there is not exactly one.
export const policyOf = (html) => {
  const at = [...html.matchAll(/<meta\b[^>]*\bhttp-equiv\s*=\s*["']?Content-Security-Policy\b[^>]*>/gi)];
  return at.length === 1 ? html.slice(0, at[0].index + at[0][0].length) : null;
};

// The first protected file a PR changes, or null. A rename counts by both its names.
export const protectedFile = (files, equipment = new Set()) => {
  for (const file of files) {
    if (equipment.has(file.filename) && file.status === "modified" && !file.previous_filename) continue;
    const lines = changedLines(file);
    if (file.filename === ROUTES && file.status === "modified" && lines.length && lines.every((line) => ROUTE_DATA.test(line.slice(1)))) continue;
    for (const path of [file.filename, file.previous_filename])
      if (path && (reachable().has(path) || PROTECTED.some((rule) => rule.test(path))) && !GENERATED.some((rule) => rule.test(path))) return path;
  }
  return null;
};

// The first of the page's own code files a PR changes, or null. A rename counts by both its names.
export const pageFile = (files) => files.flatMap((file) => [file.filename, file.previous_filename]).find((path) => path && PAGE_CODE.test(path)) || null;

// Whether the page's policy differs between the PR and the rock it left. One that cannot be read counts as different.
const policyChanged = async (gh, files, sha) => {
  if (!files.some((file) => file.filename === PAGE || file.previous_filename === PAGE)) return false;
  const read = async (ref) => {
    const page = await gh.api(`contents/${PAGE}?ref=${ref}`, "GET", undefined, true);
    return page?.encoding === "base64" ? policyOf(Buffer.from(page.content, "base64").toString("utf8")) : null;
  };
  const was = await read((await gh.api(`compare/rock...${sha}?per_page=1`)).merge_base_commit.sha);
  return was === null || was !== await read(sha);
};

// What a head changes against rock, with the lines around each change but not their numbers: the same before and after
// rock is merged in, or the branch is rebased, unless rock changed something right beside it. Null when GitHub does
// not show all of it.
const ownChange = async (gh, sha) => {
  const { files } = await gh.api(`compare/rock...${sha}`);
  if (!files || files.length >= 300) return null;
  return JSON.stringify(files.map((file) => [file.filename, file.previous_filename || "", file.status, file.patch?.replace(/^@@ -[\d,]+ \+[\d,]+ @@/gm, "@@") ?? file.sha]).sort());
};

const overrideMark = (head) => `<!-- review-check:override=${head} -->`;

// Only a formal approval on this exact head counts. Watchtower posts comments from a maintainer's account.
// A later change request or dismissal supersedes that person's approval. Never count the PR author's own review.
const approved = async (gh, pr, reviews) => {
  const seen = new Set();
  let yes = false;
  for (let i = reviews.length - 1; i >= 0; i--) {
    const { user, state, commit_id } = reviews[i];
    if (user?.type !== "User" || !user.id || !user.login || user.id === pr.user?.id || seen.has(user.id)
      || !["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(state)) continue;
    seen.add(user.id);
    if (state === "DISMISSED" || state === "APPROVED" && commit_id !== pr.head.sha || !await isMaintainer(gh, user.login)) continue;
    if (state === "CHANGES_REQUESTED") return false;
    yes = true;
  }
  return yes;
};

export const decide = async (gh, pr, bot, off = null) => {
  const files = await gh.list(`pulls/${pr.number}/files`, 30);
  if (files.length >= 3000 || pr.changed_files != null && files.length !== pr.changed_files)
    return { state: "failure", description: "Cannot verify every changed file. Split the PR or recheck the file list" };
  const protectedPath = protectedFile(files, await generatedEquipment(gh, pr, files)) || (await policyChanged(gh, files, pr.head.sha) ? PAGE : null);
  const path = protectedPath || pageFile(files);
  if (!path) return { state: "success", description: "Not needed: no protected files or page code changed" };
  const head = pr.head.sha;
  const override = (await gh.list(`issues/${pr.number}/comments`)).find((row) => row.user?.login === bot && row.body?.startsWith(overrideMark(head)));
  if (override) return { state: "success", description: "Review requirement overridden by an admin; see the PR's comments" };

  const [watchtower] = OPERATORS;
  const reviews = await gh.list(`pulls/${pr.number}/reviews`);
  const pass = async (description, needsApproval = !!protectedPath) => {
    if (needsApproval && !await approved(gh, pr, reviews))
      return { state: "pending", description: `Waiting for maintainer approval on #${pr.number}: ${head.slice(0, 7)}` };
    return { state: "success", description };
  };
  const reports = reviews.filter((review) => review.user?.id === watchtower.id && review.state === "COMMENTED"
    && review.body?.split(/\r?\n/).includes(`<!-- watchtower:reviewed=${review.commit_id} -->`)).reverse().map((review) => {
    const verdict = (review.body.match(/^\*\*Verdict:\*\*.*$/gm) || []).map((line) => line.slice(12).replace(/`/g, "").trim()).join("; ");
    return { commit: review.commit_id, verdict, clean: verdict === "No required fixes", fixes: /^\d+ required fix(es)?$/.test(verdict) };
  });
  // A warning of malicious code, or a verdict that cannot be read, holds through later pushes and never expires.
  if (reports.length && !reports[0].clean && !reports[0].fixes) return { state: "failure", description: NEEDS_MAINTAINER };
  // The newest review of this change speaks for it, even after reviews of others: a push can put an earlier change back.
  let change, asked = false, unknown = false, cleared = false;
  const compared = new Map();
  for (const report of reports) {
    let covers = report.commit === head;
    if (!covers) {
      if (change === undefined) change = await ownChange(gh, head);
      if (change !== null && !compared.has(report.commit)) compared.set(report.commit, await ownChange(gh, report.commit));
      const reviewed = change === null ? null : compared.get(report.commit);
      covers = reviewed !== null && reviewed === change;
      // A clean review answers the fixes asked before it, but not a warning.
      unknown ||= reviewed === null && !report.clean && !(report.fixes && cleared);
    }
    if (covers && report.fixes) return { state: "failure", description: `Watchtower asked for ${report.verdict.replace("required ", "").replace(/^1 fixes$/, "1 fix")}` };
    if (covers && !report.clean) return { state: "failure", description: NEEDS_MAINTAINER };
    // Fixes asked of a later change may be about what this one has too, so that one needs a new look.
    if (covers && !asked) return pass(`Reviewed #${pr.number} at ${report.commit.slice(0, 7)}`);
    if (covers) break;
    asked ||= !report.clean;
    cleared ||= report.clean;
  }
  if (pr.draft) return { state: "pending", description: `Draft on #${pr.number}: Watchtower reviews it once it is ready` };
  // An unresolved finding might still apply when GitHub cannot compare the changes.
  if (unknown) return { state: "pending", description: `Needs a new review on #${pr.number}: too many files to compare with the last` };
  // During a Watchtower outage a maintainer still has to approve every change.
  if (off) return pass(off.replace(/:.*/, `: maintainer approved ${head.slice(0, 7)}`), true);
  return { state: "pending", description: `Waiting for Watchtower on #${pr.number}: ${path}`.slice(0, 140) };
};

export const createCheck = (gh, bot) => {
  const post = (sha, result) => gh.api(`statuses/${sha}`, "POST", { context: CONTEXT, ...result });
  const statusesOf = (sha) => gh.list(`commits/${sha}/statuses`);
  let off;
  const switchedOff = async () => {
    if (off === undefined) {
      const last = (await statusesOf(SWITCH_COMMIT)).find((row) => row.context === SWITCH && row.creator?.login === bot);
      off = last?.description?.startsWith(OFF) ? last.description : null;
    }
    return off;
  };
  const inspect = async (pr) => {
    if (pr.state !== "open" || pr.base.ref !== "rock") return null;
    const statuses = await statusesOf(pr.head.sha), last = statuses.find((row) => row.context === CONTEXT && row.creator?.login === bot);
    const result = await decide(gh, pr, bot, await switchedOff());
    if (last?.state !== result.state || last.description !== result.description) await post(pr.head.sha, result);
    // The queue may be testing this PR on a commit that passed before this review: that commit has to fail too.
    if (result.state !== "success") {
      const sha = (await gh.queue("rock"))?.find((row) => row.pullRequest.number === pr.number && row.pullRequest.headRefOid === pr.head.sha)?.headCommit?.oid;
      if (sha) await post(sha, { ...result, state: "failure" });
    }
    return result;
  };
  // Re-evaluate passes from the old policy once, including expired waits and previously exempt page files.
  // One PR that cannot be read does not stop the others.
  const sweep = async (head) => {
    const failed = [];
    for (const pr of await gh.list("pulls?state=open&base=rock")) {
      try {
        const last = (await statusesOf(pr.head.sha)).find((row) => row.context === CONTEXT && row.creator?.login === bot);
        if (!last || last.state === "pending" || last.description?.startsWith(OFF) || pr.head.sha === head
          || /^(Expired on #|Not needed: no protected files changed|Clean review of )/.test(last.description)) await inspect(pr);
      } catch (error) { failed.push(`#${pr.number}: ${error.message}`); }
    }
    if (failed.length) throw new Error(`Could not check ${failed.join("; ")}`);
  };
  // rock's merge queue tests a commit of its own, which needs the status too. It is decided again here, so a review
  // asking for fixes or dismissed since then stops the merge.
  const queued = async (run) => {
    const number = Number(/^gh-readonly-queue\/rock\/pr-([1-9][0-9]{0,8})-[0-9a-f]{40}$/.exec(run.head_branch || "")?.[1]);
    if (!number || run.head_repository?.full_name !== gh.repo) throw new Error("Not a merge queue run on rock");
    const sha = run.head_sha, pr = await gh.api(`pulls/${number}`);
    const entry = (await gh.queue("rock"))?.find((row) => row.pullRequest.number === number);
    if (!entry || entry.headCommit?.oid !== sha || entry.pullRequest.headRefOid !== pr.head.sha) return console.log(`PR #${number} is no longer queued at ${sha}`);
    const commit = await gh.api(`commits/${sha}?per_page=1`);
    if (commit.parents.length !== 2 || commit.parents[1].sha !== pr.head.sha) return post(sha, { state: "failure", description: "The queued commit does not merge this PR's head" });
    const result = await decide(gh, pr, bot, await switchedOff());
    // Nothing looks at this commit again, so one still waiting leaves the queue now instead of timing out.
    return post(sha, { ...result, state: result.state === "success" ? "success" : "failure" });
  };
  const adminsOnly = async (actors, what) => {
    for (const login of actors) {
      const access = await gh.api(`collaborators/${encodeURIComponent(login)}/permission`, "GET", undefined, true);
      if (access?.permission !== "admin") throw new Error(`Only an admin may ${what}`);
    }
  };
  // Switch to maintainer review during an outage. Recheck waiting PRs in both directions.
  const turn = async (to, actors) => {
    if (!["off", "on"].includes(to)) throw new Error("The switch is off or on");
    await adminsOnly(actors, "turn the review requirement off or on");
    const description = to === "off" ? `${OFF}${actors[0]}: maintainer approval required` : `Turned on by ${actors[0]}`;
    await gh.api(`statuses/${SWITCH_COMMIT}`, "POST", { context: SWITCH, state: "success", description });
    off = to === "off" ? description : null;
    await sweep();
  };
  // An admin lets one head through. The comment is the record, and what decide reads: a later push needs its own.
  // The admin names that head: one pushed while the run waited its turn is not the one they looked at.
  const override = async (number, head, reason, actors) => {
    await adminsOnly(actors, "override the review requirement");
    const why = reason.replace(/\s+/g, " ").replace(/[<>@`]/g, "").trim().slice(0, 300);
    if (!why) throw new Error("An override needs a reason");
    const pr = await gh.api(`pulls/${number}`);
    if (pr.state !== "open" || pr.base.ref !== "rock") throw new Error("Not an open PR on rock");
    if (head !== pr.head.sha) throw new Error(`PR #${number} is now at ${pr.head.sha}, not ${head || "a named commit"}: look again, and give that full SHA`);
    await gh.api(`issues/${number}/comments`, "POST", { body: `${overrideMark(pr.head.sha)}\n**Watchtower review overridden** by ${actors[0]} for ${pr.head.sha.slice(0, 7)}: ${why}` });
    return inspect(pr);
  };
  return { inspect, sweep, queued, override, turn };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { env } = process, event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
  const gh = createGitHub(env.GITHUB_REPOSITORY, env.REVIEW_CHECK_TOKEN), check = createCheck(gh, `${env.REVIEW_CHECK_APP}[bot]`);
  const run = event.workflow_run, { pr, head, reason, switch: to } = event.inputs || {}, actors = [env.GITHUB_ACTOR, env.GITHUB_TRIGGERING_ACTOR];
  if (pr && !/^[1-9][0-9]{0,8}$/.test(pr)) throw new Error("pr must be a PR number");
  if (run?.event === "merge_group") {
    await check.queued(run);
    await check.sweep();
  }
  else if (to === "off" || to === "on") {
    if (pr || head || reason) throw new Error("The switch is for every PR: leave the other inputs empty");
    await check.turn(to, actors);
  }
  else if (reason && !pr) throw new Error("An override needs a PR number");
  else if (reason) await check.override(Number(pr), head, reason, actors);
  else if (pr) await check.inspect(await gh.api(`pulls/${pr}`));
  else {
    if (event.pull_request) await check.inspect(await gh.api(`pulls/${event.pull_request.number}`));
    await check.sweep(run?.head_sha);
  }
}
