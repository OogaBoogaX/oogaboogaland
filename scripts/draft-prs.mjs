// Daily on rock. The timeline records draft periods and our delivered reminders.
// Read only GitHub metadata. No branch, linked issue or contributor code is changed.
import { fileURLToPath } from "node:url";
import { createGitHub } from "./character-github.mjs";

const REPO = "OogaBoogaX/oogaboogaland";
const DAY = 86400000;
const HOLD = "keep-draft";
const isDraft = pr => pr.state === "open" && pr.draft === true && pr.base.ref === "rock" && pr.user.type === "User";
const held = pr => pr.labels.some(label => label.name === HOLD);
const date = time => new Date(time).toISOString().slice(0, 16).replace("T", " ") + " UTC";

const closed = "This draft reached the time limit and was closed automatically. " +
  "Your branch and the discussion are still available. Keep building in your fork and link this PR when the change is ready. " +
  "This is an administrative closure. Existing ownership and maintainer decisions still stand.";

export function planDraft(pr, events, now) {
  if (!isDraft(pr)) return;
  const transition = events.findLast(e => ["convert_to_draft", "ready_for_review", "reopened", "closed"].includes(e.event));
  if (transition?.event === "ready_for_review" || transition?.event === "closed") return;
  const start = Date.parse(transition ? transition.created_at : pr.created_at);
  const label = events.findLast(e => (e.event === "labeled" || e.event === "unlabeled") && e.label.name === HOLD);
  const pause = held(pr);
  // Wait for the PR and timeline to agree, including when a label changes during the run.
  if (pause !== (label?.event === "labeled")) return;
  const since = label ? Math.max(start, Date.parse(label.created_at)) : start;
  if (!Number.isFinite(since) || now < start + 7 * DAY) return;

  // A reopened PR, a return to draft or lifting a hold invalidates every previous warning.
  const marker = `<!-- obl-draft-v1 ${pr.number} ${transition?.node_id ?? "opened"} ${label?.node_id ?? "none"} -->`;
  const notice = events.findLast(e => e.event === "commented" && e.user?.login === "github-actions[bot]" &&
    e.user.type === "Bot" && e.body?.startsWith(marker) && Date.parse(e.created_at) >= since);
  const sent = notice && Date.parse(notice.created_at);
  if (pause) {
    if (now < (sent ?? since) + 30 * DAY) return;
    return { action: "review", body: marker + "\nMaintainers, is this draft still blocked? " +
      "Please update the reason for `keep-draft` or remove the label. It stays exempt while labelled." };
  }
  if (!notice) {
    const deadline = Math.max(start + 14 * DAY, now + 7 * DAY);
    return { action: "remind", body: marker + "\nThis PR has been in draft for at least a week. " +
      `If it stays in draft, it will close automatically **no earlier than ${date(deadline)}**, at least seven days after this reminder.\n\n` +
      "Mark it ready when it can proceed to review and merge, or close it and continue in your fork. " +
      "If you're waiting on a blocker, explain it here and ask a maintainer for `keep-draft`. " +
      "Comments and pushes don't extend the deadline. A timeout leaves your branch and earlier decisions intact. " +
      "[How drafts work](https://github.com/OogaBoogaX/oogaboogaland/blob/rock/docs/pull-requests.md#keeping-drafts-short)" };
  }
  if (now >= start + 14 * DAY && now >= sent + 7 * DAY) return { action: "close", body: closed };
}

export async function sweepDrafts(gh, { apply = false, now = Date.now, log = console.log } = {}) {
  // A missing exemption label must never make every held PR eligible at once.
  if (apply) await gh.api("labels/" + HOLD);
  const prs = await gh.list("pulls?state=open&base=rock");
  const failures = [];
  for (const pr of prs) {
    if (!isDraft(pr) || now() < Date.parse(pr.created_at) + 7 * DAY) continue;
    const n = pr.number;
    try {
      const events = await gh.list(`issues/${n}/timeline`);
      const plan = planDraft(pr, events, now());
      if (!plan) continue;
      if (!apply) {
        log(`#${n} would ${plan.action}`);
        continue;
      }
      // Compare with a fresh PR immediately before writing. Activity during this scan
      // defers the decision to tomorrow without changing the draft's start date.
      const fresh = await gh.api(`pulls/${n}`);
      if (!isDraft(fresh) || held(fresh) !== held(pr) || fresh.head.sha !== pr.head.sha ||
          fresh.updated_at !== pr.updated_at) {
        log(`#${n} changed during the scan, skipping`);
        continue;
      }
      if (plan.action === "close") await gh.api(`pulls/${n}`, "PATCH", { state: "closed" });
      await gh.api(`issues/${n}/comments`, "POST", { body: plan.body });
      log(`#${n} ${plan.action}`);
    } catch (error) {
      failures.push(new Error(`#${n}: ${error.message}`));
    }
  }
  if (failures.length) throw new AggregateError(failures, "Could not finish the draft check");
}

export function writesEnabled(env) {
  if (env.GITHUB_REPOSITORY !== REPO || env.GITHUB_REF !== "refs/heads/rock") throw new Error("Run on official rock only");
  return env.GITHUB_EVENT_NAME === "schedule" && env.DRAFT_PR_AUTOCLOSE === "true";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apply = writesEnabled(process.env);
  console.log(apply ? "Checking drafts" : "Preview only, no changes");
  await sweepDrafts(createGitHub(REPO, process.env.GH_TOKEN), { apply });
}
