import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CONTEXT, EXPIRES_HOURS, SWITCH, SWITCH_COMMIT, createCheck, pageFile, policyOf, protectedFile } from "../../scripts/review-check.mjs";
import { OPERATORS } from "../../scripts/character-operators.mjs";

const BOT = "private-app[bot]", HEAD = "a".repeat(40), OLD = "b".repeat(40), BASE = "c".repeat(40), QUEUED = "d".repeat(40);
const file = (filename, lines = ["+x"], more = {}) => ({ filename, status: "modified", sha: "1", patch: ["@@ -1 +1 @@", " context", ...lines].join("\n"), ...more });
const review = (verdict, commit = HEAD, more = {}) => ({ user: { id: OPERATORS[0].id, login: OPERATORS[0].login }, state: "COMMENTED", commit_id: commit,
  body: `**Verdict:** \`${verdict}\`\n<!-- watchtower:reviewed=${commit} -->`, ...more });

// One PR in a fake repository. `time` is its clock, in hours.
const world = (files = [file("worker/src/auth.js")]) => {
  const f = { files, reviews: [], comments: [], rows: [], time: 0, permission: { boss: "admin", helper: "maintain" }, changes: {}, pages: {},
    pr: { number: 7, state: "open", draft: false, base: { ref: "rock" }, head: { sha: HEAD } },
    entries: [{ headCommit: { oid: QUEUED }, pullRequest: { number: 7, headRefOid: HEAD } }], parents: [BASE, HEAD] };
  const gh = { repo: "example/land", queue: async () => f.entries,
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
      if (url.startsWith("collaborators/")) return { permission: f.permission[url.split("/")[1]] || "read" };
      if (url.startsWith("statuses/") && method === "POST") return f.rows.push({ sha: url.slice(9), creator: { login: BOT }, created_at: new Date(f.time * 3600000).toISOString(), ...data });
      return assert.fail(url);
    } };
  // A run of its own, as each event gets.
  f.renew = () => { f.check = createCheck(gh, BOT, () => f.time * 3600000); };
  f.renew();
  f.look = async (time = f.time, restart = false) => { f.time = time; return (await f.check.inspect(f.pr, restart)).state; };
  f.push = (sha, files, time = f.time) => { f.pr.head.sha = sha; f.files = files; return f.look(time, true); };
  return f;
};

test("protected files are told from the rest", () => {
  const needs = (...files) => protectedFile(files);
  for (const path of [".github/workflows/tests.yml", "worker/src/auth.js", "worker/src/games/keep.js", "worker/chat/migrations/0001.sql", "wrangler.production.jsonc", "worker/_headers",
    "package.json", "worker/package-lock.json", ".npmrc", "worker/.npmrc", "npm-shrinkwrap.json", ".env.production", "tsconfig.json", "worker/node_modules/a/index.js", ".wrangler/deploy/config.json", "src/js/donations.js", "src/js/factory-kiosk-model.js", "scripts/review-check.mjs"]) assert.equal(needs(file("README.md"), file(path)), path);
  assert.equal(needs(file("src/js/hud.js"), file("worker/test/auth.test.mjs"), file(".github/character-bundles/daily.json"), file("worker/src/equipment-hat-data.gen.json")), null);
  assert.equal(needs(file("docs/old.js", [], { status: "renamed", previous_filename: "worker/src/auth.js" })), "worker/src/auth.js", "moving a protected file out");
  const routes = (...lines) => needs(file("worker/src/rescue-routes.js", lines));
  assert.equal(routes(`-export const RESCUE_ROUTE_SOURCE = '${"1".repeat(64)}';`, `+export const RESCUE_ROUTE_SOURCE = '${"2".repeat(64)}';`, "+  [[-108,397,5431],[-236,388,5469]],"), null, "regenerated data");
  assert.equal(routes("+fetch('https://example.com');"), "worker/src/rescue-routes.js", "code in the generated file");
});

test("page code needs a review, and only its wait expires", async () => {
  for (const path of ["src/js/hud.js", "src/js/scene-hub.js", "src/index.html", "src/ooga-chat/ooga-chat-app.js", "src/ooga-chat/index.html"]) assert.equal(pageFile([file("README.md"), file(path)]), path);
  assert.equal(pageFile([file("docs/hud.js", [], { status: "renamed", previous_filename: "src/js/hud.js" })]), "src/js/hud.js", "moving page code out");
  assert.equal(pageFile(["docs/debug.md", "src/style.css", "src/characters/someone.js", "test/run.mjs", "worker/test/auth.test.mjs", "cards/home.jpg"].map((path) => file(path))), null);
  const page = world([file("src/js/hud.js")]), payment = world([file("src/js/hud.js"), file("src/js/qr.js")]);
  for (const f of [page, payment]) assert.equal(await f.look(0), "pending");
  assert.equal(await page.look(EXPIRES_HOURS), "success");
  assert.equal(await payment.look(EXPIRES_HOURS), "pending", "a protected file beside it");
  assert.equal(await payment.look(900), "pending", "however long it takes");
  payment.rows.push({ sha: HEAD, context: CONTEXT, state: "success", description: `Expired on #7: no Watchtower review in ${EXPIRES_HOURS} hours`, creator: { login: BOT }, created_at: new Date(0).toISOString() });
  assert.equal(await payment.look(), "pending", "one that expired under the old rule waits again");
  assert.equal((await payment.check.override(7, HEAD, "Site is down", ["boss", "boss"])).state, "success", "an admin can still let it through");
  payment.comments = [];
  await payment.check.turn("off", ["boss", "boss"]);
  assert.equal(await payment.look(), "success", "or turn the requirement off");
});

const root = new URL("../../", import.meta.url), text = (path) => readFileSync(new URL(path, root), "utf8");

test("what runs with a secret or builds the site is protected, through its imports", () => {
  const open = (paths) => paths.filter((path) => !protectedFile([file(path)]));
  const named = readdirSync(new URL(".github/workflows/", root)).flatMap((name) => [...text(`.github/workflows/${name}`).matchAll(/\bnode (?:(?:tooling|workflow)\/)?([\w./-]+\.mjs)/g)].map(([, path]) => path));
  assert.ok(named.length > 20);
  assert.deepEqual(open(named), [], "every script a workflow runs");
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
    await f.look(0);
    return await f.look(EXPIRES_HOURS) === "pending"; // The rest of the page is page code, whose wait expires.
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
  f.reviews.push(review("No required fixes"));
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
  f.reviews = [review("No required fixes", OLD)];
  f.changes[OLD] = [file("worker/src/auth.js", ["+x"], { patch: "@@ -9,2 +9,3 @@\n context\n+x" })];
  assert.equal(await f.look(), "success", "the same lines further down the file");
  f.changes[OLD][0].patch = "@@ -1 +1 @@\n another function\n+x";
  assert.equal(await f.look(), "pending", "the same line put somewhere else");
  f.files = [file("worker/src/auth.js", ["+y"])];
  assert.equal(await f.look(), "pending", "a change of its own since the review");
  f.files = f.changes[OLD] = Array.from({ length: 300 }, (_, i) => file(`worker/src/${i}.js`));
  assert.equal(await f.look(), "pending", "more files than GitHub lists");
});

test("with Watchtower offline the requirement expires, by the App's own clock", async () => {
  const f = world([file("src/js/hud.js")]);
  f.pr.draft = true;
  assert.equal(await f.look(0), "pending");
  f.pr.draft = false;
  assert.equal(await f.look(50), "pending", "time spent as a draft does not count");
  assert.equal(await f.look(50 + EXPIRES_HOURS - 0.1), "pending");
  f.rows.push({ sha: HEAD, context: CONTEXT, state: "pending", description: "Waiting for Watchtower on #7: x", creator: { login: "someone" }, created_at: new Date(0).toISOString() });
  assert.equal(await f.look(), "pending", "another account's status does not start the clock");
  f.time = 50 + EXPIRES_HOURS;
  await f.check.sweep();
  assert.equal(f.rows.at(-1).state, "success");
  assert.match(f.rows.at(-1).description, /^Expired/);
  assert.equal(await f.look(90), "success", "it stays expired");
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
  assert.equal(await f.look(EXPIRES_HOURS), "success");
  assert.equal(await f.push(OLD, b, 5), "pending");
  assert.equal(await f.push(HEAD, a, 6), "pending", "pushed back to a commit that had expired");
  assert.equal(await f.look(6 + EXPIRES_HOURS - 0.1), "pending");
  assert.equal(await f.look(6 + EXPIRES_HOURS), "success");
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
  assert.equal(await f.look(901 + EXPIRES_HOURS), "success", "nothing was asked of it");
  f.reviews.unshift(review("2 required fixes", "e".repeat(40)), review("2 required fixes", OLD));
  assert.equal(await f.push(HEAD, big, 906), "pending");
  assert.equal(await f.look(906 + EXPIRES_HOURS), "success", "fixed since, and reviewed clean");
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
  f.reviews = [review("No required fixes")];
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

test("an admin turns the requirement off for every PR, and on again", async () => {
  const f = world([file("src/js/hud.js")]), last = () => f.rows.filter((row) => row.sha === HEAD).at(-1);
  const switched = async (time = f.time) => { f.renew(); return f.look(time); };
  assert.equal(await f.look(0), "pending");
  await assert.rejects(f.check.turn("off", ["helper", "helper"]), /Only an admin/);
  await assert.rejects(f.check.turn("off", ["boss", "helper"]), /Only an admin/, "a re-run by someone else");
  f.rows.push({ sha: SWITCH_COMMIT, context: SWITCH, state: "success", description: "Turned off by someone", creator: { login: "someone" } });
  assert.equal(await switched(), "pending", "a status the App did not post");
  await f.check.turn("off", ["boss", "boss"]);
  assert.deepEqual([last().state, last().description], ["success", "Turned off by boss: Watchtower reviews are not required"], "at once");
  assert.equal(await f.push(OLD, f.files, 1), "success", "a later run reads it back");
  await f.push(HEAD, f.files, 2);
  assert.equal(await switched(2), "success");
  for (const verdict of ["1 required fix", "Possible malicious code"]) {
    f.reviews = [review(verdict)];
    assert.equal(await f.look(), "failure", verdict);
  }
  f.reviews = [];
  assert.equal(await f.look(), "success");
  f.time = 100;
  f.renew();
  await f.check.turn("on", ["boss", "boss"]);
  assert.equal(last().state, "pending", "at once");
  assert.equal(await switched(100 + EXPIRES_HOURS - 0.1), "pending", "waits its full time, not from before it was off");
  assert.equal(await switched(100 + EXPIRES_HOURS), "success");
  assert.match(last().description, /^Expired/);
});
