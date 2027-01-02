import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CONTEXT, SWITCH, SWITCH_COMMIT, createCheck, pageFile, policyOf, protectedFile, reachable } from "../../scripts/review-check.mjs";
import { OPERATORS } from "../../scripts/character-operators.mjs";

const BOT = "private-app[bot]", HEAD = "a".repeat(40), OLD = "b".repeat(40), BASE = "c".repeat(40), QUEUED = "d".repeat(40);
const file = (filename, lines = ["+x"], more = {}) => ({ filename, status: "modified", sha: "1", patch: ["@@ -1 +1 @@", " context", ...lines].join("\n"), ...more });
const review = (verdict, commit = HEAD, more = {}) => ({ user: { id: OPERATORS[0].id, login: OPERATORS[0].login }, state: "COMMENTED", commit_id: commit,
  body: `**Verdict:** \`${verdict}\`\n<!-- watchtower:reviewed=${commit} -->`, ...more });

const approval = (commit_id = HEAD) => ({ user: { type: "User", login: "helper", id: 10 }, state: "APPROVED", commit_id });

// One PR in a fake repository. `time` is its clock, in hours.
const world = (files = [file("worker/src/auth.js")]) => {
  const f = { files, reviews: [], comments: [], rows: [], time: 0, permission: { boss: "admin", helper: "maintain" }, changes: {}, pages: {}, blobs: {},
    pr: { user: { id: 42 }, number: 7, state: "open", draft: false, base: { ref: "rock", sha: BASE }, head: { sha: HEAD } },
    entries: [{ headCommit: { oid: QUEUED }, pullRequest: { number: 7, headRefOid: HEAD } }], parents: [BASE, HEAD] };
  const gh = { repo: "example/land", file: async (ref, path) => f.blobs[ref]?.[path] ?? null, queue: async () => f.entries,
    list: async (url) => {
      if (url === "pulls?state=open&base=rock") return [f.pr];
      if (url === "pulls/7/files") return f.files;
      if (url === "pulls/7/reviews") return f.reviews;
      if (url === "issues/7/comments") return f.comments;
      const sha = /^commits\/(\w+)\/statuses$/.exec(url)?.[1];
      return sha ? f.rows.filter((row) => row.sha === sha).reverse() : assert.fail(url);
    },
    api: async (url, method = "GET", data) => {
      if (url === "pulls/7") return f.pr;
      if (url === "issues/7/comments") return f.comments.push({ user: { login: BOT }, body: data.body });
      if (url === `commits/${QUEUED}?per_page=1`) return { parents: f.parents.map((sha) => ({ sha })) };
      if (url.startsWith("compare/rock...")) return { files: f.changes[url.slice(15).split("?")[0]] ?? f.files, merge_base_commit: { sha: BASE } };
      if (url.startsWith("contents/src/index.html?ref=")) { const page = f.pages[url.slice(28)]; return page === undefined ? null : { encoding: "base64", content: Buffer.from(page).toString("base64") }; }
      if (url.startsWith("collaborators/")) return { permission: f.permission[url.split("/")[1]] || "read", role_name: f.permission[url.split("/")[1]] };
      if (url.startsWith("statuses/") && method === "POST") return f.rows.push({ sha: url.slice(9), creator: { login: BOT }, created_at: new Date(f.time * 3600000).toISOString(), ...data });
      return assert.fail(url);
    } };
  // A run of its own, as each event gets.
  f.renew = () => { f.check = createCheck(gh, BOT); };
  f.renew();
  f.look = async (time = f.time) => { f.time = time; return (await f.check.inspect(f.pr)).state; };
  f.push = (sha, files, time = f.time) => { f.pr.head.sha = sha; f.files = files; return f.look(time); };
  return f;
};

test("protected files are told from the rest", () => {
  const needs = (...files) => protectedFile(files);
  for (const path of [".github/workflows/tests.yml", ".github/character-bundles/daily.json", "worker/src/auth.js", "worker/src/games/keep.js", "worker/motion/next.js", "worker/crowd/copy.js", "worker/chat/migrations/0001.sql", "wrangler.production.jsonc", "worker/_headers",
    "package.json", "worker/package-lock.json", ".npmrc", "worker/.npmrc", "npm-shrinkwrap.json", ".env.production", "tsconfig.json", "worker/node_modules/a/index.js", ".wrangler/deploy/config.json", "src/js/donations.js", "src/js/character-profile.js", "src/js/profile-island.js", "src/js/factory-kiosk-model.js", "scripts/review-check.mjs"]) assert.equal(needs(file("README.md"), file(path)), path);
  assert.equal(needs(file("src/js/hud.js"), file("worker/test/auth.test.mjs"), file("worker/src/equipment-hat-data.gen.json")), null);
  assert.equal(needs(file("docs/old.js", [], { status: "renamed", previous_filename: "worker/src/auth.js" })), "worker/src/auth.js", "moving a protected file out");
  const routes = (...lines) => needs(file("worker/src/rescue-routes.js", lines));
  assert.equal(routes(`-export const RESCUE_ROUTE_SOURCE = '${"1".repeat(64)}';`, `+export const RESCUE_ROUTE_SOURCE = '${"2".repeat(64)}';`, "+  [[-108,397,5431],[-236,388,5469]],"), null, "regenerated data");
  assert.equal(routes("+fetch('https://example.com');"), "worker/src/rescue-routes.js", "code in the generated file");
});

test("page and protected files keep waiting on the PR and the merge queue", async () => {
  const run = { head_branch: `gh-readonly-queue/rock/pr-7-${BASE}`, head_sha: QUEUED, head_repository: { full_name: "example/land" } };
  for (const path of ["src/js/hud.js", "src/js/scene-hub.js", "src/index.html", "src/map/map.js", "src/map/index.html", "src/js/later.mjs",
    "src/ooga-chat/ooga-chat-app.js", "src/ooga-chat/service-worker.js", "src/ooga-chat/index.html", "src/js/dsb-tv.js",
    "src/style.css", "src/map/map.css", "src/ooga-chat/ooga-chat.css"]) {
    assert.equal(pageFile([file("README.md"), file(path)]), path);
    const f = world([file(path)]);
    assert.equal(await f.look(0), "pending");
    assert.equal(await f.look(4), "pending");
    assert.equal(await f.look(900), "pending");
    f.rows.push({ sha: HEAD, context: CONTEXT, state: "success", description: "Expired on #7: no Watchtower review in 4 hours", creator: { login: BOT } });
    await f.check.queued(run);
    assert.equal(f.rows.at(-1).state, "failure");
    await f.check.sweep();
    assert.equal(f.rows.findLast(row => row.sha === HEAD).state, "pending");
  }
  assert.equal(pageFile([file("docs/hud.js", [], { status: "renamed", previous_filename: "src/js/hud.js" })]), "src/js/hud.js", "moving page code out");
  assert.equal(pageFile(["docs/debug.md", "docs/style.css", "src/characters/someone.js", "test/run.mjs", "worker/test/auth.test.mjs", "cards/home.jpg"].map(path => file(path))), null);
  for (const description of ["Not needed: no protected files changed", "Clean review of aaaaaaa"]) {
    const f = world([file("src/js/hud.js")]);
    f.rows.push({ sha: HEAD, context: CONTEXT, state: "success", description, creator: { login: BOT } });
    await f.check.sweep();
    assert.equal(f.rows.findLast(row => row.sha === HEAD).state, "pending");
  }
});

test("generated equipment retains Watchtower review without a second human unless its full source contains code", async () => {
  const paths = ["equipment-hats", "equipment-wardrobe", "equipment-hat-data", "equipment-wardrobe-data"]
    .map((name) => `src/js/${name}.gen.js`);
  for (const path of paths) {
    const original = text(path), source = original.replace(/"([^"]+)":"([^"]+)"/, '"$1":"$2-reviewed"');
    assert.notEqual(source, original, path);
    const f = world([file(path, [], { patch: undefined })]);
    f.blobs[BASE] = { [path]: { source: original, sha: "base" } };
    f.blobs[HEAD] = { [path]: { source, sha: "1" } };
    assert.equal(await f.look(), "pending", path);
    f.reviews = [review("No required fixes")];
    assert.equal(await f.look(), "success", path);
    const run = { head_branch: `gh-readonly-queue/rock/pr-7-${BASE}`, head_sha: QUEUED, head_repository: { full_name: "example/land" } };
    await f.check.queued(run);
    assert.equal(f.rows.at(-1).state, "success", path);
    for (const unsafe of [
      { source: source + "fetch('https://example.invalid');\n", sha: "1" },
      { source: source.replace(/(register|seed)\(/, "$1((()=>[1])(),"), sha: "1" },
      { source, sha: "different" },
      null,
    ]) {
      f.blobs[HEAD][path] = unsafe;
      assert.equal(await f.look(), "pending", path);
      await f.check.queued(run);
      assert.equal(f.rows.at(-1).state, "failure", path);
    }
    f.blobs[HEAD][path] = { source, sha: "1" };
    f.files.push(file("src/js/qr.js"));
    assert.equal(await f.look(), "pending", "unrelated protected code needs the second approval");
    f.files = [file(path, [], { status: "renamed", previous_filename: "src/js/another.js" })];
    assert.equal(await f.look(), "pending", "renames are not exempt");
  }
});

test("a missing or capped file list cannot certify a PR", async () => {
  const f = world([file("docs/debug.md")]);
  f.pr.changed_files = 2;
  assert.equal(await f.look(), "failure");
  assert.equal(await world(Array(3000).fill(file("README.md"))).look(), "failure");
});

test("a protected change needs both Watchtower and a current maintainer approval", async () => {
  for (const path of ["src/js/qr.js", "src/js/dsb-tv.js", "src/js/net.js", "src/ooga-chat/ooga-chat-app.js", "src/ooga-chat/ooga-chat-auth.js",
    "src/ooga-chat/service-worker.js", "scripts/review-check.mjs", ".github/workflows/pages.yml", "worker/src/auth.js"]) {
    const f = world([file("src/js/hud.js"), file(path)]);
    const clean = review("No required fixes"), ok = approval();
    f.reviews = [ok];
    assert.equal(await f.look(), "pending");
    for (const other of [approval(OLD), { ...ok, state: "DISMISSED" }, { ...ok, user: { ...ok.user, type: "Bot" } },
      { ...ok, user: { ...ok.user, id: 42 } }, { ...ok, user: { ...ok.user, login: "reader" } }]) {
      f.reviews = [clean, other];
      assert.equal(await f.look(), "pending", path);
    }
    f.reviews = [clean, ok];
    assert.equal(await f.look(), "success");
    f.reviews.push({ ...ok, state: "CHANGES_REQUESTED" });
    assert.equal(await f.look(), "pending");
    f.reviews.push(ok);
    assert.equal(await f.look(), "success");
    f.permission.helper = "read";
    assert.equal(await f.look(), "pending");
  }
});

const root = new URL("../../", import.meta.url), text = (path) => readFileSync(new URL(path, root), "utf8");

test("what runs with a secret or builds the site is protected, through its imports", () => {
  const open = (paths) => paths.filter((path) => !protectedFile([file(path)]));
  const named = readdirSync(new URL(".github/workflows/", root)).flatMap((name) => [...text(`.github/workflows/${name}`).matchAll(/\bnode (?:(?:tooling|workflow)\/)?([\w./-]+\.mjs)/g)].map(([, path]) => path));
  assert.ok(named.length > 20);
  assert.deepEqual(open(named), [], "every script a workflow runs");
  assert.deepEqual(open(["scripts/multiplayer-release.mjs", "scripts/multiplayer-tree.mjs", "scripts/partition-config.mjs"]), [], "deployment profile and preview checks");
  // The companion PR supplies the child. Check the import walk independently of the filename rule.
  if (readdirSync(new URL("scripts/", root)).includes("partition-config.mjs"))
    assert.ok(reachable().has("scripts/partition-config.mjs"), "follow the release renderer's child process");
  assert.deepEqual(open(["scripts/character-identity.mjs", "scripts/character-account-rename.mjs", "src/js/contributor-identities.js", "src/js/profile-policy.js",
    "scripts/distribution-modules.mjs", "scripts/distribution-audio.mjs", "scripts/ooga-chat.mjs"]), [], "what they and the Workers import");
  assert.deepEqual(open(["src/js/equipment-hats.js", "src/js/equipment-wardrobe.js"]), [], "run by name");
  for (const name of readFileSync(new URL("scripts/distribution-keep.mjs", root), "utf8").match(/MODULES = \[(.*?)\]/s)[1].match(/[\w-]+\.js/g)) assert.ok(protectedFile([file(`src/js/${name}`)]), name);
  assert.deepEqual(open(["cave-directory", "routes", "studio-catalogue", "terrain", "caves", "bifrost-models", "characters", "hub-guide", "native-icons"].map((name) => `src/js/${name}.js`)), [], "run by the build");
  assert.equal(open(["src/js/hud.js", "src/style.css", "scripts/serve.mjs", "test/run.mjs"]).length, 4, "and nothing else");
});

test("a change to the page's content policy waits for its review, however it is made", async () => {
  const page = text("src/index.html"), needs = async (html) => {
    const f = world([file("src/index.html")]);
    Object.assign(f.pages, { [BASE]: page, [HEAD]: html });
    f.reviews = [review("No required fixes")];
    return await f.look() === "pending"; // Only the policy also needs a maintainer.
  };
  assert.match(policyOf(page), /script-src 'self'.*>$/s, "the page's own two-line element");
  assert.equal(await needs(page.replace("</head>", "<script src=\"js/new.js\"></script></head>")), false, "the rest of the page");
  assert.equal(await needs(page.replace("script-src 'self'", "script-src 'self' 'unsafe-eval'")), true, "its directives alone");
  assert.equal(await needs(page.replace('<meta charset="utf-8">', '<meta charset="utf-8"><!--')), true, "commented out from the line above");
  assert.equal(await needs(page.replace("Content-Security-Policy", "Nothing")), true);
  assert.equal(await needs(undefined), true, "a page that cannot be read");
});

test("a protected PR passes on Watchtower's clean review of its change, and on nothing else", async () => {
  const f = world();
  assert.equal(await f.look(), "pending");
  f.reviews = [review("No required fixes", HEAD, { user: { id: 1, login: "someone" } })];
  assert.equal(await f.look(), "pending", "someone else's review");
  f.reviews = [review("2 required fixes")];
  assert.equal(await f.look(), "failure");
  f.reviews.push(approval(), review("No required fixes"));
  assert.equal(await f.look(), "success");
  f.pr.user = { id: OPERATORS[0].id, login: OPERATORS[0].login };
  assert.equal(await f.look(), "success", "Watchtower posts from a maintainer's account, and its reviews of that maintainer's own PRs count too");
  const posted = f.rows.length;
  await f.look();
  assert.equal(f.rows.length, posted, "the same result is not posted again");
  f.reviews.at(-1).state = "DISMISSED";
  assert.equal(await f.look(), "failure", "a dismissed review no longer counts");
  assert.equal(await world([file("docs/debug.md")]).look(), "success", "nothing protected, and no page code");
});

test("a clean review still covers the PR when only rock was merged in", async () => {
  const f = world();
  f.reviews = [review("No required fixes", OLD), approval()];
  f.changes[OLD] = [file("worker/src/auth.js", ["+x"], { patch: "@@ -9,2 +9,3 @@\n context\n+x" })];
  assert.equal(await f.look(), "success", "the same lines further down the file");
  f.changes[OLD][0].patch = "@@ -1 +1 @@\n another function\n+x";
  assert.equal(await f.look(), "pending", "the same line put somewhere else");
  f.files = [file("worker/src/auth.js", ["+y"])];
  assert.equal(await f.look(), "pending", "a change of its own since the review");
  f.files = f.changes[OLD] = Array.from({ length: 300 }, (_, i) => file(`worker/src/${i}.js`));
  assert.equal(await f.look(), "pending", "more files than GitHub lists");
});

test("waiting offline never clears a missing review or an outstanding finding", async () => {
  const f = world([file("src/js/hud.js")]);
  f.pr.draft = true;
  assert.equal(await f.look(0), "pending");
  f.pr.draft = false;
  assert.equal(await f.look(50), "pending");
  f.rows.push({ sha: HEAD, context: CONTEXT, state: "success", description: "Expired on #7: no Watchtower review in 4 hours", creator: { login: "someone" } });
  assert.equal(await f.look(90), "pending");
  f.reviews = [review("1 required fix")];
  assert.equal(await f.look(), "failure", "a review that arrives before the merge counts again");
  assert.equal(await f.look(900), "failure", "fixes asked never expire");
  assert.equal(f.rows.at(-1).description, "Watchtower asked for 1 fix");
  f.reviews = [review("Possible malicious code", OLD)];
  f.changes[OLD] = [file("src/js/hud.js", ["+evil"])];
  assert.equal(await f.look(1900), "failure", "nor does a warning of malicious code, whatever is pushed after it");
});

test("each push waits again, and an earlier change keeps the fixes asked of it", async () => {
  const f = world(), a = [file("src/js/hud.js", ["+a"])], b = [file("src/js/hud.js", ["+b"])];
  f.changes = { [HEAD]: a, [OLD]: b };
  assert.equal(await f.push(HEAD, a, 0), "pending");
  assert.equal(await f.look(4), "pending");
  assert.equal(await f.push(OLD, b, 5), "pending");
  assert.equal(await f.push(HEAD, a, 6), "pending", "pushed back to a previous commit");
  assert.equal(await f.look(9.9), "pending");
  assert.equal(await f.look(10), "pending");
  f.reviews = [review("2 required fixes", HEAD), review("No required fixes", OLD)];
  assert.equal(await f.look(900), "failure", "a clean review of another change does not clear this one's fixes");
  for (const warned of ["Possible malicious code: do not merge", "Something new"]) {
    f.reviews = [review(warned, HEAD), review("No required fixes", OLD)];
    assert.equal(await f.look(), "failure", "nor a warning of malicious code, or a verdict nobody can read");
  }
  f.reviews = [review("No required fixes", HEAD), review("1 required fix", OLD)];
  assert.equal(await f.push(HEAD, a, 901), "pending", "a later review found something, so the earlier clean one is not enough");
});

test("fixes asked of a PR too large to compare do not expire", async () => {
  const big = Array.from({ length: 300 }, (_, i) => file(`src/js/${i}.js`)), f = world(big);
  f.changes[OLD] = big;
  f.reviews = [review("2 required fixes", OLD)];
  assert.equal(await f.push(HEAD, big, 0), "pending");
  assert.equal(await f.look(900), "pending");
  f.reviews = [review("No required fixes", OLD)];
  assert.equal(await f.push(HEAD, big, 901), "pending");
  assert.equal(await f.look(905), "pending", "a clean review of an uncomparable change cannot clear this head");
  f.reviews.unshift(review("2 required fixes", "e".repeat(40)), review("2 required fixes", OLD));
  assert.equal(await f.push(HEAD, big, 906), "pending");
  assert.equal(await f.look(9010), "pending", "fixed since, and reviewed clean");
  f.reviews.unshift(review("Possible malicious code: do not merge", "f".repeat(40)));
  assert.equal(await f.push(HEAD, big, 907), "pending");
  assert.equal(await f.look(900 + 907), "pending", "but a warning is never answered by a review of something else");
  f.reviews.shift();
  f.reviews.push(review("No required fixes"));
  assert.equal(await f.push(HEAD, big, 910), "success", "its own review");
});

test("a queued commit is decided again, and only for the PR the queue holds", async () => {
  const f = world(), run = { head_branch: `gh-readonly-queue/rock/pr-7-${BASE}`, head_sha: QUEUED, head_repository: { full_name: "example/land" } };
  const queued = async () => { await f.check.queued(run); return f.rows.filter((row) => row.sha === QUEUED).at(-1)?.state; };
  assert.equal(await queued(), "failure", "still waiting");
  f.reviews = [review("No required fixes"), approval()];
  assert.equal(await queued(), "success");
  f.reviews[1].state = "DISMISSED";
  assert.equal(await queued(), "failure");
  f.reviews[1].state = "APPROVED";
  assert.equal(await queued(), "success");
  f.reviews.push(review("1 required fix"));
  await f.check.sweep(HEAD);
  assert.equal(f.rows.filter((row) => row.sha === QUEUED).at(-1).state, "failure", "a review asking for fixes while the queue is testing");
  f.reviews.pop();
  f.parents = [BASE, OLD];
  assert.equal(await queued(), "failure", "a commit that merges something else");
  f.entries = [];
  const posted = f.rows.length;
  await queued();
  assert.equal(f.rows.length, posted, "no longer queued");
  await assert.rejects(f.check.queued({ ...run, head_branch: "gh-readonly-queue/main/pr-7-x" }), /Not a merge queue run/);
});

test("an admin's override is recorded on the PR and covers one head", async () => {
  const f = world();
  await assert.rejects(f.check.override(7, HEAD, "urgent", ["helper", "helper"]), /Only an admin/);
  await assert.rejects(f.check.override(7, HEAD, "urgent", ["boss", "helper"]), /Only an admin/, "a re-run by someone else");
  await assert.rejects(f.check.override(7, HEAD, " <> ", ["boss", "boss"]), /needs a reason/);
  for (const other of [OLD, "", undefined, HEAD.slice(0, 7)]) await assert.rejects(f.check.override(7, other, "urgent", ["boss", "boss"]), /look again/, "any commit but the PR's own head");
  assert.equal((await f.check.override(7, HEAD, "Site is down @everyone", ["boss", "boss"])).state, "success");
  assert.match(f.comments[0].body, /overridden\*\* by boss for aaaaaaa: Site is down everyone$/);
  f.pr.head.sha = OLD;
  assert.equal(await f.look(), "pending", "a later push needs its own");
  f.comments = [{ user: { login: "someone" }, body: `<!-- review-check:override=${OLD} -->` }];
  assert.equal(await f.look(), "pending", "someone else's comment");
});

test("an admin can switch to maintainer review during an outage and back", async () => {
  const f = world([file("src/js/hud.js")]), last = () => f.rows.filter((row) => row.sha === HEAD).at(-1);
  const switched = async (time = f.time) => { f.renew(); return f.look(time); };
  assert.equal(await f.look(0), "pending");
  await assert.rejects(f.check.turn("off", ["helper", "helper"]), /Only an admin/);
  await assert.rejects(f.check.turn("off", ["boss", "helper"]), /Only an admin/, "a re-run by someone else");
  f.rows.push({ sha: SWITCH_COMMIT, context: SWITCH, state: "success", description: "Turned off by someone", creator: { login: "someone" } });
  assert.equal(await switched(), "pending", "a status the App did not post");
  await f.check.turn("off", ["boss", "boss"]);
  assert.equal(last().state, "pending", "a maintainer must cover for Watchtower");
  f.reviews = [approval()];
  await switched();
  assert.deepEqual([last().state, last().description], ["success", "Turned off by boss: maintainer approved aaaaaaa"]);
  assert.equal(await f.push(OLD, f.files, 1), "pending", "an approval covers one head");
  f.reviews.push(approval(OLD));
  assert.equal(await f.push(OLD, f.files, 1), "success", "a later run reads it back");
  await f.push(HEAD, f.files, 2);
  assert.equal(await switched(2), "pending", "a newer approval on another head supersedes this one");
  f.reviews.push(approval());
  assert.equal(await switched(2), "success");
  for (const verdict of ["1 required fix", "Possible malicious code"]) {
    f.reviews = [review(verdict)];
    assert.equal(await f.look(), "failure", verdict);
  }
  f.reviews = [approval()];
  assert.equal(await f.look(), "success");
  f.time = 100;
  f.renew();
  await f.check.turn("on", ["boss", "boss"]);
  assert.equal(last().state, "pending", "at once");
  assert.equal(await switched(104), "pending");
  f.reviews.push(review("No required fixes"));
  assert.equal(await switched(105), "success");
});
