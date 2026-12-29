// Trusted-base GitHub Actions coordinator. No checkout/build of submitted code.
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createGitHub } from "./character-github.mjs";
import { BOT, OPERATORS, isOperator } from "./character-operators.mjs";
import { CharacterRejection, touchesCharacters } from "./character-safety.mjs";
import { inspectAccountRename } from "./character-account-rename.mjs";
import { OWN_REPOSITORY, digest, inspectSubmission, checkRegistry, cleanReview, isMaintainer } from "./character-submissions.mjs";
import { OVERRIDE_VERIFIED, isOverride, inspectOverride, overrideAudit } from "./character-override.mjs";

const STATUS = "Character intake";
const BUNDLE_STATUS = "Character bundle safety";
const IDENTITY_STATUS = "Character identity ownership";
const IDENTITY_WORKFLOW = ".github/workflows/character-identities.yml";

// One a player, on their newest refused PR, with a message for the assistant that made it. `numbers` are all
// the PRs it covers, oldest first.
const MOVE_MARKER = "<!-- obl-character-bundle:own-repository -->";
export const moveNotice = (repo, login, numbers) => {
  const many = numbers.length > 1, link = (number) => `https://github.com/${repo}/pull/${number}`, guide = `https://github.com/${repo}/blob/rock/docs/make-your-ooga.md#10-your-own-character-repository`;
  return `${MOVE_MARKER}
Hi @${login}, thanks for the update${many ? "s" : ""}. ${many ? "They" : "It"} can't be merged here: Oogas are now changed in their owner's own GitHub repository instead of by pull request. Your changes are safe in ${many ? numbers.map((number) => `#${number}`).join(", ") : "this PR"}, and any Ooga you already have stays on the island.

Once yours is set up, your changes show on the island within seconds or minutes, with no review to wait for.

**Give this to your clanker:**

\`\`\`text
Please move my Ooga Booga Land character, with my latest changes, into my own GitHub repository.

- My GitHub login is ${login}. Check that you are signed in to GitHub as me.
- My latest changes are in ${many ? "these pull requests, oldest first" : link(numbers[0])}, under src/characters.${many ? ` Combine them, and where they disagree use the newest:
${numbers.map((number) => `  - ${link(number)}`).join("\n")}` : ""}
- Follow section 10 of ${guide}
- If I already have a character repository named ooga or ooga-characters, use it. Otherwise make a public one named ooga. If ooga is taken by something else, stop and tell me.
- Bake my character, run its check and show me a preview.
- Ask me before you create a public repository or push anything.
- Then tell me how to install the island's GitHub App on that one repository, and to sign in at https://oogabooga.land to see my Ooga.
- When I say it looks right there, offer to close ${many ? "any of those pull requests that are" : "that pull request if it is"} still open.
\`\`\`

Prefer to do it yourself? [The guide has every step](${guide}).`;
};

export const createCoordinator = (gh, bot) => {
  if (!/^[A-Za-z0-9-]+\[bot\]$/.test(bot || "")) throw new Error("Set CHARACTER_BOT_LOGIN to the automation's bot login");
  const ref = async (branch) => (await gh.api(`git/ref/heads/${encodeURIComponent(branch)}`)).object.sha;
  const status = (sha, context, state, description) => gh.api(`statuses/${sha}`, "POST", { context, state, description: description.slice(0, 140) });
  const comment = async (number, key, message) => {
    const marker = `<!-- obl-character-bundle:${key} -->`;
    const comments = await gh.list(`issues/${number}/comments`);
    if (!comments.some((row) => row.user.login === bot && row.body.includes(marker))) await gh.api(`issues/${number}/comments`, "POST", { body: `${marker}\n${message}` });
  };
  // Ordinary PRs need statuses only. Character changes need a full inspection.
  const needsInspection = async (number) => {
    const pr = await gh.api(`pulls/${number}`);
    if (pr.base.ref !== "rock" || pr.state !== "open") return false;
    if (isOverride(pr)) return true;
    if (pr.draft) {
      for (const context of [STATUS, BUNDLE_STATUS]) await status(pr.head.sha, context, "pending", "Draft character submissions wait until ready for review");
      return false;
    }
    try {
      for (const context of [STATUS, BUNDLE_STATUS]) await status(pr.head.sha, context, "pending", "Checking whether character reconciliation is needed");
      const rock = await ref("rock"), diff = await gh.api(`compare/${rock}...${pr.head.sha}`);
      if (!diff.merge_base_commit?.sha || !Array.isArray(diff.files)) throw new Error("Incomplete character comparison");
      // A comparison lists at most 300 files; the PR's own list goes to 3,000,
      // past which `list` refuses. A head that moves meanwhile is caught below.
      const files = diff.files.length >= 300 ? await gh.list(`pulls/${number}/files`, 30) : diff.files;
      if (files.some(touchesCharacters)) return true;
      const latest = await gh.api(`pulls/${pr.number}`);
      if (latest.state !== "open" || latest.draft || latest.head.sha !== pr.head.sha || latest.base.ref !== "rock"
        || await ref("rock") !== rock) return true;
      for (const context of [STATUS, BUNDLE_STATUS]) await status(pr.head.sha, context, "success", "No character changes in this PR");
      return false;
    } catch (error) {
      for (const context of [STATUS, BUNDLE_STATUS]) await status(pr.head.sha, context, "failure", "Character inspection unavailable; retry or ask a maintainer");
      throw error;
    }
  };
  const checkAccountRename = async (pr, rock) => {
    let identified = false;
    try {
      const rename = await inspectAccountRename(gh, pr, rock, () => { identified = true; });
      if (!rename) return false;
      await status(pr.head.sha, BUNDLE_STATUS, "pending", "Verifying account rename against the registry");
      await checkRegistry(gh, rock, [rename]);
      const latest = await gh.api(`pulls/${pr.number}`);
      if (latest.head.sha !== pr.head.sha || latest.state !== "open" || latest.draft) throw new Error("Account rename changed during verification");
      await status(pr.head.sha, STATUS, "success", "Pinned numeric account and github-only signed history verified; separate PR retained");
      await status(pr.head.sha, BUNDLE_STATUS, "success", `Verified account rename PR #${pr.number}; merge manually`);
      return true;
    } catch (error) {
      if (!identified) throw error;
      await status(pr.head.sha, STATUS, "failure", "Account rename not verified; inspect the trusted workflow log");
      await status(pr.head.sha, BUNDLE_STATUS, "failure", "Account rename verification failed");
      throw error;
    }
  };
  const accountRename = async (number) => {
    const pr = await gh.api(`pulls/${number}`);
    // A maintainer override owns its own statuses, even for a pinned account's file.
    if (isOverride(pr)) return false;
    return checkAccountRename(pr, await ref("rock"));
  };
  // Verify and audit an open override; never extract, close, approve or merge it.
  const checkOverride = async (pr, rock) => {
    if (pr.draft) {
      for (const context of [STATUS, BUNDLE_STATUS]) await status(pr.head.sha, context, "pending", "Draft maintainer override waits until ready for review");
      return;
    }
    let audit;
    const unchanged = async () => {
      const latest = await gh.api(`pulls/${pr.number}`);
      if (latest.state !== "open" || latest.draft || latest.head.sha !== pr.head.sha || latest.user.id !== pr.user.id
        || latest.base.ref !== "rock" || await ref("rock") !== rock) throw new Error("Maintainer override or rock changed during verification; retry");
    };
    try {
      audit = await inspectOverride(gh, pr, rock);
      await unchanged();
      const text = overrideAudit(pr, rock, audit);
      // GitHub comments hold 65,536 characters; a larger batch is split, never truncated.
      if (text.length > 60000) throw new CharacterRejection("The override audit is too large; split it into smaller batches.");
      // Comment again when the head or its changes differ.
      await comment(pr.number, `override-${pr.head.sha}-${digest(JSON.stringify(audit)).slice(0, 16)}`, text);
      // Role loss or a push during the scan fails closed instead of passing.
      if (!await isMaintainer(gh, pr.user.login)) throw new CharacterRejection("The override PR's author lacks current Maintain/Admin permission.");
      await unchanged();
    } catch (error) {
      await status(pr.head.sha, STATUS, "failure", error instanceof CharacterRejection ? error.message : "Maintainer override not verified; inspect the trusted workflow log");
      await status(pr.head.sha, BUNDLE_STATUS, "failure", "Maintainer override verification failed");
      if (error instanceof CharacterRejection) return;
      throw error;
    }
    await status(pr.head.sha, STATUS, "success", `${OVERRIDE_VERIFIED}: ${audit.changes.length} files`);
    await status(pr.head.sha, BUNDLE_STATUS, "success", `Verified override PR #${pr.number}; merge manually`);
  };
  const refreshAccountRenames = async () => {
    const failures = [];
    for (const pr of await gh.list("pulls?state=open&base=rock")) {
      try { await accountRename(pr.number); }
      catch (error) { failures.push(`#${pr.number}: ${error.message}`); }
    }
    if (failures.length) throw new Error(failures.join("\n"));
  };
  // What is left to write so a player has one full notice, on their newest refused PR, and a line pointing to it
  // where an older one was. An edit notifies nobody. A closed PR counts only if it was given the notice, by the
  // bot or an operator, so changes a player withdrew stay withdrawn.
  const moveWrites = async (pr) => {
    const rows = new Map([[pr.number, pr]]), notices = new Map(), covered = [];
    for (const row of [...await gh.list("pulls?state=open&base=rock"), ...await gh.api("pulls?state=closed&base=rock&sort=updated&direction=desc&per_page=100")])
      if (row.user?.id === pr.user.id && !row.draft && !row.merged_at) rows.set(row.number, row);
    for (const number of [...rows.keys()].sort((a, b) => a - b)) {
      const notice = (await gh.list(`issues/${number}/comments`)).find((row) => row.body.includes(MOVE_MARKER) && (row.user.login === bot || isOperator(row.user)));
      if (notice) notices.set(number, notice);
      if (notice || number === pr.number || rows.get(number).state === "open" && (await gh.list(`pulls/${number}/files`, 30)).some(touchesCharacters)) covered.push(number);
    }
    const newest = covered.at(-1), writes = [];
    for (const number of covered) {
      const notice = notices.get(number), body = number === newest ? moveNotice(gh.repo, pr.user.login, covered)
        : `${MOVE_MARKER}\nThe notice on #${newest} now covers this PR too, with one message for your clanker.`;
      if (!notice && number === newest) writes.push([`issues/${number}/comments`, "POST", { body }]);
      else if (notice?.user.login === bot && notice.body !== body) writes.push([`issues/comments/${notice.id}`, "PATCH", { body }]);
    }
    return writes;
  };
  // Standalone intake owns statuses, and one notice to each refused player. Even rejected or superseded
  // revisions stay on the original PR, with their review history intact. The inspector cannot comment, so
  // it returns true while that notice is still to be written and the writer runs this again.
  const standalone = async (number, refresh = false, writer = false) => {
    const pr = await gh.api(`pulls/${number}`);
    if (pr.state !== "open" || pr.base.ref !== "rock") return;
    const head = pr.head.sha, rock = await ref("rock");
    if (refresh && (pr.draft || isOverride(pr))) return;
    if (isOverride(pr)) return checkOverride(pr, rock);
    if (pr.draft) {
      for (const context of [STATUS, BUNDLE_STATUS]) await status(head, context, "pending", "Draft waiting for review");
      return;
    }
    // Review signals may omit the PR (especially forks). Never rewrite
    // unrelated checks during recovery, or exhaust GitHub's per-SHA cap.
    if (refresh && !(await gh.list(`pulls/${number}/files`, 30)).some(touchesCharacters)) return;
    const previous = new Map();
    if (refresh) for (const row of await gh.list(`commits/${head}/statuses`)) {
      if (!previous.has(row.context)) previous.set(row.context, row);
    }
    const publish = async (context, state, description) => {
      const old = previous.get(context);
      if (old?.creator?.login === bot && old.state === state && old.description === description) return;
      await status(head, context, state, description);
    };
    try {
      if (await checkAccountRename(pr, rock)) return;
      const result = await inspectSubmission(gh, { pr: number, head }, rock);
      if (!result.hasCharacters) {
        if (!refresh) await needsInspection(number);
        return;
      }
      if (result.mixed) throw new CharacterRejection("Separate character changes from other work in their own PR.");
      if (!result.entries.length) throw new CharacterRejection("These characters are already on rock.");
      await checkRegistry(gh, rock, result.entries);
      const reviewed = await cleanReview(gh, pr);
      const latest = await gh.api(`pulls/${number}`);
      if (latest.state !== "open" || latest.draft || latest.base.ref !== "rock" || latest.head.sha !== head
        || latest.user.id !== pr.user.id || await ref("rock") !== rock) throw new Error("Character PR or rock changed during inspection");
      await publish(STATUS, "success", `Standalone character PR #${number}: ownership and source verified`);
      await publish(BUNDLE_STATUS, reviewed ? "success" : "pending", reviewed
        ? `Standalone character PR #${number}: clean Watchtower review` : "Waiting for a clean Watchtower review of this commit");
    } catch (error) {
      await publish(STATUS, "failure", error instanceof CharacterRejection ? error.message : "Character inspection unavailable or conflicted. Retry on current rock.");
      await publish(BUNDLE_STATUS, "failure", "Standalone character validation failed");
      if (!(error instanceof CharacterRejection)) throw error;
      if (error.message !== OWN_REPOSITORY) return;
      const writes = await moveWrites(pr);
      if (!writer) return writes.length > 0;
      for (const write of writes) await gh.api(...write);
    }
  };
  const standaloneEvent = async (event, writer = false) => {
    if (event.pull_request) return standalone(event.pull_request.number, false, writer);
    const run = event.workflow_run;
    if (run?.event === "push") {
      if (run.head_branch === "rock") await auditRock(run.head_sha);
      return;
    }
    if (run && run.event !== "pull_request_review") return;
    const prs = run?.pull_requests?.length ? run.pull_requests : await gh.list("pulls?state=open&base=rock");
    const errors = [];
    let notice = false;
    for (const pr of prs) {
      if (pr.draft || isOverride(pr)) continue;
      try { if (await standalone(pr.number, true, writer)) notice = true; }
      catch (error) { errors.push(`#${pr.number}: ${error.message}`); }
    }
    if (errors.length) throw new Error(errors.join("\n"));
    return notice;
  };
  const auditRock = async (sha) => {
    const prs = await gh.list(`commits/${sha}/pulls`);
    if (prs.some((pr) => pr.merged_at && pr.base.ref === "rock" && pr.merge_commit_sha === sha)) return;
    const commit = await gh.api(`commits/${sha}?per_page=100`);
    if (!commit.files || commit.files.length >= 100 || commit.files.some(touchesCharacters)) {
      await status(sha, STATUS, "failure", "Direct rock character push bypassed intake; maintainer action required");
      throw new Error("Direct rock character changes cannot be quarantined after a push. Require PRs and the character checks in branch rules.");
    }
  };
  // Only installations without the character App use the Actions check.
  const actionsIdentity = async (head, actions) => {
    const runs = (await gh.api(`commits/${head}/check-runs?check_name=${encodeURIComponent(IDENTITY_STATUS)}&filter=latest`)).check_runs
      .filter((check) => check.app?.slug === "github-actions");
    // Newer events can cancel older runs on this head. Every other run from the trusted checker must pass.
    const checker = [];
    for (const check of runs) {
      const origin = (await actions.api(`actions/runs?check_suite_id=${check.check_suite.id}&per_page=1`)).workflow_runs[0];
      if (origin?.path === IDENTITY_WORKFLOW && origin.event === "pull_request_target") checker.push(check);
    }
    const settled = checker.filter((check) => check.conclusion !== "cancelled");
    return settled.length > 0 && settled.every((check) => check.conclusion === "success");
  };
  // rock's merge queue tests each PR merged onto the latest rock, and rock requires the character statuses on that
  // commit too. The PR's own changes are what its head was checked for, so its passing results carry over: only to a
  // commit GitHub's queue holds for that PR at that head, and for a PR changing characters only once it already
  // contains the commit it is queued on, since those checks read rock. Anything else fails the entry with the reason.
  // `actions` reads workflow runs (the App has no Actions permission): the inspect job's own read-only token.
  const forwardMergeGroup = async (run, actions) => {
    const number = Number(/^gh-readonly-queue\/rock\/pr-([1-9][0-9]{0,8})-[0-9a-f]{40}$/.exec(run.head_branch || "")?.[1]);
    if (!number || run.head_repository?.full_name !== gh.repo) throw new Error("Not a merge queue run on rock");
    const sha = run.head_sha, pr = await gh.api(`pulls/${number}`);
    const entry = (await gh.queue("rock"))?.find((row) => row.pullRequest.number === number);
    if (!entry || entry.headCommit.oid !== sha || entry.pullRequest.headRefOid !== pr.head.sha) return console.log(`PR #${number} is no longer queued at ${sha}`);
    const refuse = async (reason) => {
      for (const context of [STATUS, BUNDLE_STATUS, IDENTITY_STATUS]) await status(sha, context, "failure", reason);
    };
    const commit = await gh.api(`commits/${sha}?per_page=1`);
    if (commit.parents.length !== 2 || commit.parents[1].sha !== pr.head.sha) return refuse("The queued commit does not merge this PR's head");
    const latest = new Map();
    for (const row of await gh.list(`commits/${pr.head.sha}/statuses`)) if (!latest.has(row.context)) latest.set(row.context, row);
    const passed = (context) => latest.get(context)?.state === "success" && latest.get(context).creator?.login === bot;
    const identity = bot === BOT ? await actionsIdentity(pr.head.sha, actions)
      : passed(IDENTITY_STATUS) && latest.get(IDENTITY_STATUS).description === `Character identity for PR #${number}`;
    if (!passed(STATUS) || !passed(BUNDLE_STATUS) || !identity) return refuse(`PR #${number}'s head has not passed the character checks`);
    // Statuses are commit-wide. A second PR at the same SHA cannot
    // borrow a review, and a later dismissal or hold still stops the queue.
    const current = ["ahead", "identical"].includes((await gh.api(`compare/${commit.parents[0].sha}...${pr.head.sha}?per_page=1`)).status);
    if ((await gh.list(`pulls/${number}/files`, 30)).some(touchesCharacters)) {
      if (!current) return refuse("Character changes are checked against rock as it is: Update branch, then queue again");
      const intake = latest.get(STATUS).description, safety = latest.get(BUNDLE_STATUS).description;
      const manual = pr.head.repo?.full_name === gh.repo && (isOverride(pr)
        ? intake?.startsWith(OVERRIDE_VERIFIED) && safety === `Verified override PR #${number}; merge manually`
        : isOperator(pr.user) && safety === `Verified account rename PR #${number}; merge manually`) && await isMaintainer(gh, pr.user.login);
      if (pr.draft || pr.state !== "open" || pr.labels?.some(label => label.name === "hold")
        || !manual && (intake !== `Standalone character PR #${number}: ownership and source verified`
          || safety !== `Standalone character PR #${number}: clean Watchtower review`
          || !await cleanReview(gh, pr)))
        return refuse("Character PR needs its own current verification and no hold");
    }
    for (const context of [STATUS, BUNDLE_STATUS, IDENTITY_STATUS]) await status(sha, context, "success", `Carried from PR #${number} at ${pr.head.sha.slice(0, 7)}`);
  };
  return { standaloneEvent, accountRename, refreshAccountRenames, needsInspection, forwardMergeGroup };
};

export const runAccountRenameChecks = async (coordinator, event) => {
  if (event.pull_request) return coordinator.accountRename(event.pull_request.number);
  return coordinator.refreshAccountRenames();
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const gh = createGitHub(process.env.GITHUB_REPOSITORY, process.env.CHARACTER_TOKEN);
  const coordinator = createCoordinator(gh, process.env.CHARACTER_BOT_LOGIN);
  const standalone = process.env.CHARACTER_STANDALONE_PRS === "true";
  const expectedBot = process.env.CHARACTER_APP_SLUG ? `${process.env.CHARACTER_APP_SLUG}[bot]` : BOT;
  if (process.env.CHARACTER_BOT_LOGIN !== expectedBot) throw new Error("Configured bot does not match the workflow's token identity");
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  if (process.env.GITHUB_EVENT_NAME === "workflow_dispatch" && (!isOperator(event.sender)
    || !OPERATORS.some((operator) => operator.login === process.env.GITHUB_TRIGGERING_ACTOR))) throw new Error("Only w-s-bitcoin and 2140data may operate manual automation runs");
  if (process.argv.includes("--inspect") && event.workflow_run?.event === "merge_group") {
    // Statuses only: a queued commit never needs the writer.
    await coordinator.forwardMergeGroup(event.workflow_run, createGitHub(process.env.GITHUB_REPOSITORY, process.env.ACTIONS_TOKEN));
    appendFileSync(process.env.GITHUB_OUTPUT, "write=false\n");
  } else if (standalone && process.argv.includes("--inspect")) {
    // The read-only inspector handles routine checks and review signals.
    // Only an override's audit comment and a refused player's notice need the privileged writer.
    const pr = event.pull_request;
    let write = isOverride(pr);
    if (!write && (!pr || await coordinator.needsInspection(pr.number)))
      write = await coordinator.standaloneEvent(event) === true;
    appendFileSync(process.env.GITHUB_OUTPUT, `write=${write}\n`);
  } else if (standalone) {
    await coordinator.standaloneEvent(event, true);
  } else {
    // Rename-only maintenance mode writes statuses, never comments.
    await runAccountRenameChecks(coordinator, event);
    appendFileSync(process.env.GITHUB_OUTPUT, "write=false\n");
  }
}
