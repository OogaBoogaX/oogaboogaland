// Regenerates src/js/jumbotron-data.js: node scripts/jumbotron-data.mjs <path-or-url-to-stats.json>.
// Build/refresh time only - the page's first paint comes from this bake; oogatron-live.js
// refreshes the board at runtime.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2];
if (!source) {
  console.error("usage: node scripts/jumbotron-data.mjs <path-or-url-to-stats.json>");
  process.exit(2);
}

const text = /^https?:/.test(source)
  ? await (await fetch(source)).text()
  : readFileSync(source, "utf8");
let stats = JSON.parse(text);
// Only an org-wide v3 snapshot (the worker's /v2/stats) carries what this bake
// needs. While the worker still answers with an older shape, keep the
// committed bake instead of failing the deploy: the page paints from that
// file and oogatron-live.js refreshes the board at runtime.
if (stats?.meta?.schema_version !== 3 || typeof stats.meta.org !== "string" || !Array.isArray(stats.repos) || !Array.isArray(stats.recent)) {
  console.warn(`keeping the committed bake: expected an org-wide v3 snapshot, got schema_version ${stats?.meta?.schema_version}`);
  process.exit(0);
}
// Repo contributor rows must actually be repo-scoped: identical sets across
// every repo (the signature of org-copied placeholder data) or rows
// exceeding a repo's own contributor total would fan bogus activity onto
// every repository key and mis-route the island's workers.
const rowsOf = (r) => (Array.isArray(r.contributors) ? r.contributors : []).map((c) => `${c.login}@${c.last_seen_at}`).sort().join("|");
if (stats.repos.some((r) => (Array.isArray(r.contributors) ? r.contributors : []).length > r.totals.contributors) ||
    (stats.repos.length > 1 && new Set(stats.repos.map(rowsOf)).size === 1)) {
  console.warn("keeping the committed bake: repos[].contributors are not repo-scoped");
  process.exit(0);
}

const context = { window: {} };
vm.runInNewContext(readFileSync(join(root, "src", "js", "contributor-identities.js"), "utf8"), context);
vm.runInNewContext(readFileSync(join(root, "src", "js", "activity-repos.js"), "utf8"), context);
stats = context.window.BL.activityRepos.normalizeStats(stats);

// Ship public handles and activity only, never profile names or metadata.
// merges come only from an Oogatron that counts them apart from commits; an older one's snapshot has none.
const withMerges = (merges) => (merges === undefined ? {} : { merges });
const counts = ({ commits, prs, reviews, issues, comments, merges }) => ({ commits, prs, reviews, issues, comments, ...withMerges(merges) });
const weekly = (rows) => rows.map(({ week, commits, prs, reviews, issues, comments, merges }) => ({ week, commits, prs, reviews, issues, comments, ...withMerges(merges) }));
const boards = (lb) => Object.fromEntries(["commits", "prs", "reviews", "comments", "issues", "merges"].filter((kind) => kind !== "merges" || Array.isArray(lb.merges)).map((kind) => [kind,
  (lb[kind] || []).map(({ login, count }) => ({ login, count }))
]));
const snapshot = {
  meta: { generated_at: stats.meta.generated_at, org: stats.meta.org, schema_version: stats.meta.schema_version },
  totals: { contributors: stats.totals.contributors, ...counts(stats.totals) },
  leaderboards: boards(stats.leaderboards),
  // Only the activity readers use these times. Never extend a leaderboard or repo membership.
  ...(Array.isArray(stats.obl_fork_activity) ? {
    obl_fork_activity: stats.obl_fork_activity.map(({ login, last_seen_at }) => ({ login, last_seen_at }))
  } : {}),
  ...(Array.isArray(stats.repo_fork_activity) ? {
    repo_fork_activity: stats.repo_fork_activity.map(({ repo, login, last_seen_at }) => ({ repo, login, last_seen_at }))
  } : {}),
  repos: stats.repos.map((r) => ({
    name: r.name,
    totals: { contributors: r.totals.contributors, ...counts(r.totals) },
    weekly: weekly(r.weekly),
    last_activity_at: r.last_activity_at,
    leaderboards: boards(r.leaderboards),
    // Per-repo last activity: the island routes each Ooga to their repo's cave.
    contributors: (r.contributors || []).map(({ login, last_seen_at }) => ({ login, last_seen_at }))
  })),
  // draft rides along on pr rows so the ticker can tag them DRAFT PR.
  recent: stats.recent.map(({ login, repo, type, occurred_at, draft, event_key }) => ({
    login, repo, type, occurred_at,
    ...(draft === true ? { draft: true } : {}),
    ...(typeof event_key === "string" ? { event_key } : {})
  })),
  // The jumbotron needs logins for leaderboard labels; the caveman roster
  // needs last_seen_at for sleep states and first_seen_at for each stats
  // strip's first contribution. Nothing else ships.
  contributors: stats.contributors.map((c) => ({
    login: c.login,
    first_seen_at: c.first_seen_at,
    last_seen_at: c.last_seen_at
  }))
};

const out = join(root, "src", "js", "jumbotron-data.js");
writeFileSync(
  out,
  `// Generated by scripts/jumbotron-data.mjs from an oogatron /v2/stats snapshot.
// Do not edit by hand.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  BL.jumbotronData = ${JSON.stringify(snapshot)};
})();
`,
);
console.log(`wrote ${out} (${stats.repos.length} repos, ${stats.contributors.length} contributors, generated_at ${stats.meta.generated_at})`);
