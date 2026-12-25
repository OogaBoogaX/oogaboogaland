# Standalone character updates

Players [publish their designs](make-your-ooga.md#10-your-own-character-repository) in
their own public `ooga` repository. Existing `ooga-characters` repositories still work.
With [open joining](open-joining.md), sign in and play immediately. If joining is
closed, a new player can send a [joining file](make-your-ooga.md#8-send-it-the-repository-and-the-joining-pr).

Only maintainers change hosted designs. A player's design PR is refused, even
for their own Ooga in the cast, and stays open. The App comments with a message the player can give their clanker to move
the Ooga and those changes to [their own repository](make-your-ooga.md#10-your-own-character-repository).
A player has one such notice, on their newest refused PR, covering all of them; an older
one is edited to point to it.

A maintainer's changes go through the original PR against `rock`. Start in draft, change only
`src/characters/<login>.js` files and mark the PR ready when it is finished.
Plain data, display names and custom code all follow this path. The checker
reads every revision as text and leaves the PR open even on failure. A push
without a PR submits nothing. If the change includes unrelated files, split it.
For a rejected earlier revision, start a fresh branch with just the corrected file.

- **Character intake** checks the author, history, source, hosting eligibility
  and registry. Use the owner's GitHub login as the handle. Identity checks
  run separately. The reviewed file lands unchanged.
- **Character bundle safety** keeps its existing branch protection name.
  It waits for Watchtower's clean verdict and security report for the current
  commit from the pinned maintainer account. A new commit needs its own review.
  A request for changes from an operator blocks queueing.
- The maintainer's Watchtower job rechecks the PR, App statuses, review and CI
  before adding the original PR to the merge queue. Use the `hold` label to
  pause it. If the queue needs a branch update, update from `rock` and wait
  for fresh checks. Merging and deploying remain separate.
- [Maintainer overrides](#maintainer-override-prs) and verified account
  migrations keep their separate rules. Equipment publishing is unchanged.

## How checks run

**Check character PRs** runs trusted code from `rock`. It reads submissions
through GitHub as text. A draft waits for review. A ready PR with no character
files gets its statuses after a complete comparison and a fresh check of
the PR head and base. A character PR also needs an attributable history,
a valid source and a unique handle and owner in the resulting cast.
The checker inspects earlier revisions and conflict resolutions, including
changes from a branch update against its verified `rock` parent.

Review signals and scheduled checks recover missed events, including fork
reviews. Only a player notice or override audit needs a comment writer.
The workflow cannot push a branch or dispatch a page build. On a merge,
the push to `rock` starts [contributor reconciliation](contributor-onboarding.md).
A manual page build produces a download for that run without changing the cast.

The [former batch procedure](https://github.com/OogaBoogaX/oogaboogaland/blob/6800a384b851c698b21cf4916cf43bd88a346195/docs/character-bundles.md#legacy-batch-mode)
and its [manifests](https://github.com/OogaBoogaX/oogaboogaland/tree/6800a384b851c698b21cf4916cf43bd88a346195/.github/character-bundles)
are historical records. They no longer reserve names, trigger merges or
control the checks on an open PR.

## Which designs can be hosted here

The cast through [#1175](https://github.com/OogaBoogaX/oogaboogaland/pull/1175), including
Nobyar (Raybon), stays hosted here, and maintainers can still change it. Its owners publish
their changes from their own repositories. `HOSTED_CAST` pins that tree. Later
automatic contributor defaults do not expand it. This limit also applies to maintainer overrides. Deletion remains available.
A [verified account rename](account-rename-operator-path.md) carries the exception
to the same owner under their new login. The operator records the first handle in
`FORMER` before the file moves. A new holder of the old login gains no exception.

Publish every custom Ooga, and every change to one, from [your own repository](make-your-ooga.md#10-your-own-character-repository).
This covers plain data, custom code and baked JSON. With `CHARACTER_OPEN_JOINING=true`,
join by signing in. Otherwise a new player can send only a joining file named for their
login containing `handle`, `joined` and `lastCommit`.

## Maintainer override PRs

For a correction, revert, deletion, rename or ownership repair, open a
`character-override/<topic>` branch in this repository. The PR must be
opened by a human with current Maintain or Admin permission. Keep the
change to at most 32 character files. Include both sides of each rename.
Put policy and application changes in their own PRs.

Old files are compared by blob ID, so a maintainer can repair even an
unreadable file. Every new or changed source must pass screening and
declare a literal identity. The checker verifies the resulting registry
and hosting eligibility. It posts an audit identifying the PR head, base,
author, changed files, blob IDs and new identities, then rechecks the
author's permission, PR and base before posting success. Update the
branch if a touched file changed on `rock`. A new head needs a new audit.
After review and CI, a maintainer must put it in the merge queue.

A [verified account rename](account-rename-operator-path.md) has its own
checks for the signed operator history and the account's numeric ID.
An operator must put it in the merge queue.

## Operators and repository configuration

Keep `CHARACTER_STANDALONE_PRS=true` for ordinary checks. During an
authorized pause, switching that off with `CHARACTER_ACCOUNT_RENAMES_ENABLED=true`
keeps only the rename checks active for new PRs. Manual runs and reruns
are restricted to the operators pinned in `scripts/character-operators.mjs`.
Keep `CHARACTER_OPEN_JOINING` aligned with the island.

The repository App is installed on this repository alone. Configure
`CHARACTER_APP_CLIENT_ID`, `CHARACTER_BOT_LOGIN` (`<app-slug>[bot]`) and
the `CHARACTER_APP_PRIVATE_KEY` secret. The inspector reads contents,
PRs and checks and writes statuses. The comment job needs PR write access.
The separate page artifact writer still needs contents write access.

Keep **Character intake** and **Character bundle safety** bound to the App,
and **Character identity ownership** required. With the App configured,
two jobs without a checkout report pending and the final result on the PR
head. Each requests only status write access for this repository. Between
them the checker runs from the trusted base with read-only access. Without
the App, the Actions check keeps the required name.

The queue takes the latest identity status from the configured App only
when it passed for this PR. Older open PRs with only an Actions result
need a new event under the updated workflow before queueing. Verify the
provider on a fork PR, a queued commit and a generated page commit before
considering any change to the required source.

The queue checks that the PR head, GitHub's queued commit and the status
authors match. A character PR must already contain the queue base.
The queue verifies the PR number on
the statuses, checks for a late hold and rechecks the current review or
the authority for a manual merge. The generated page artifact commit
retains its own required checks.

## Release-first admission and recovery

`scripts/ci-priority.mjs` gives pending/running post-merge page builds on `rock`
and manually requested staging/production deployments priority over new PR work.
It recognizes fixed workflow paths and their events, not display titles. Waiting
deployment approvals also hold lower-priority work. Deployment workflows and their
manual triggers are unchanged; recovery cannot dispatch or approve a deployment.

The unit workflow's first job reads its admission gate from trusted `rock` before
any job checks out PR code. The lane's parts, the site build and the Worker checks
then run side by side, and the required **Unit · the browser-free lane** job passes
only if all of them did. A missing gate on `rock` lets this policy's
initial PR run the full old lane; other API errors fail closed. Character
inspection still completes ordinary PRs outside the shared lock. When inspection
needs a writer, it checks release priority before queuing. The writer checks again
after acquiring `character-bundles`, before obtaining its App token or mutating
anything. A queued writer that finds release work yields the lock. A writer or
test job already doing work finishes normally; nothing cancels an active write.
Explicit manual CI/intake runs remain operator-controlled and do not defer.

Deferred comment jobs skip App-token creation and release the shared lock.
Recovery can retry them when the release finishes.

For units, the trusted **Report PR test status** workflow publishes a commit
status named **Unit · the browser-free lane**, matching the existing required
Actions check. GitHub requires **both** the check and the commit status to pass
when they share a required name ([GitHub documentation](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)).
No branch-protection change is needed. The reporter runs on unit-workflow start
and completion, reads only GitHub metadata and the coordinator from `rock`, and
holds the status pending through deferral. Only successful unit, site-build,
dependency-installation and Worker steps together produce success. Actual failed,
cancelled or incomplete validation produces failure. Older heads, runs and
attempts cannot overwrite newer validation. The PR job keeps its read-only token;
only the separate reporter has `statuses: write`, and it never checks out PR code.

Before skipping tests, the gate waits up to one minute for the reporter's pending
status on this exact head, run and attempt, from `github-actions[bot]`. During
rollout, if the old coordinator is still on `rock`, or if reporting is unavailable,
the yield step still fails closed. Thus a missing reporter can never turn skipped
tests into merge approval. A normal run with no release does all its checks as
before. Workflows still based on the old implementation may show red deferrals
until their branch includes the updated workflow.

Recovery runs after release completion (success, failure or cancellation), at
minutes 7, 27 and 47, and through the manual recovery button. It waits until no
release remains active and reruns only a job with the explicit yield step after a
successful priority inspection: successful deferrals and legacy failing deferrals
are both recognized. Real test/build failures and fully completed validation are
not retried. Successful sibling jobs remain intact. PR checks resume only at the
current head of an open, non-draft PR, and only its latest run; a fresh head,
run-attempt and latest-run read precede each retry. A new release stops recovery.
The scheduled/manual reporter also repairs missed status events, without
reposting unchanged statuses. Deployment triggers remain manual.

Recovery reads the latest run for each current PR head and the latest character
schedule/signal run, rather than scanning thousands of historical successes.
Metadata lists remain bounded at 1,000 rows, runs must be within GitHub's 30-day
rerun window, and each pass resumes at most 20 jobs. A run gets at most four total
attempts (the initial run plus three retries; manual retries count too). After
that, inspect it and rerun manually once release work finishes. API failures and
incomplete metadata fail closed. A late yield or missed release event is picked
up by the next scheduled pass. Recovery only calls the job-rerun endpoint; status
reporting only writes the unit context. Neither reads PR code, logs, artifacts or
caches, dispatches a deployment, or cancels an active writer.

## Plain data and custom code

`scripts/character-safety.mjs` recognizes plain data by parsing the whole file.
The original PR keeps its exact bytes. Use this wrapper:

```js
(() => {
  "use strict";
  const BL = window.BL;
  BL.characters.add({
    handle: "your-login",
    joined: 1700000000,
    lastCommit: 1700000000,
    look: { skin: "#c98a5b", bald: true },
    voice: { poke: "Ooga!", idle: ["Ooga build."] }
  });
})();
```

Optional `github` and `display` follow existing conventions. Appearance accepts
the policy's explicit colors, boolean flags, face/build choices (every face the body
draws: `none`, `nose`, `beard`, `smirk`), bounded stature,
hat position, eye glow and portrait bounds. Voice requires a nonempty `poke` and
1–24 `idle` lines, each at most 160 plain-text characters. Arrays, nesting, dates
and source size are bounded. Statements, callbacks, getters, expressions, spreads,
templates and prototype keys fall outside the plain data format. No parser dependency
is installed.

Every Ooga, data-only or not, is drawn at four times its authored voxel detail
with the shared refined body (see `FINE` in `src/js/models.js`): a head rounded
behind its unchanged face, a longer torso, narrow at the waist and full through the
chest into the shoulders, a hip band fitted to the thighs with a close loincloth
wrap, even rounded limbs and plain block fists and feet. Head cells and `portrait` bounds stay on the authored grid.
Painting at the finer detail itself is a `refine` dress hook, which is custom code.

Custom `dress` hooks and drawing helpers count as custom code. The screen
rejects known instruction-injection markers, invisible direction controls,
network access, dynamic execution, encoded code and ambient browser or
process access. Passing this screen cannot prove arbitrary JavaScript safe.
Treat comments as data. Review the exact code that will land.

Run `npm run character:check -- <handle>` to see the same classification
as Studio. The internal names `daily` and `manual` mean plain data and
custom code. Both follow the same review path for eligible cast changes.

## Reviewing workflow dependencies

Keep action references pinned to full upstream commits. Review a pin update
separately from changes to permission scopes or publication code. Check the
upstream repository, the release tag and the intervening diff. Keep checkout
credential persistence and package caches disabled. Only writer steps use the
GitHub CLI credential helper for pushes. Character authors and portrait
renderers run without publication credentials. Personal builders, the browser
baker and Node authoring contexts belong outside those writer steps.
