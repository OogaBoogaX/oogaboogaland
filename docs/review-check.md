# The Watchtower review check

Every PR on `rock` gets a **Watchtower review** status. Page code needs a clean Watchtower review. Protected files
also need another maintainer to approve the current commit on GitHub. Neither wait expires. Other changes pass this
check immediately. The outage procedure and the emergency override are below.

`scripts/review-check.mjs` decides and `.github/workflows/review-check.yml` runs it, from `rock`'s own copy, so a PR
cannot change the check that judges it. The character App posts the status.

## Protected files

- **By name** (`PROTECTED` in the script): the Workers' source (including `worker/motion/`) and migrations, the payment screens (including DSB TV and the players' tip addresses, `character-profile.js` and `profile-island.js`), the island session, Ooga Chat’s entry, auth, HTTP, donor and service worker files, `.github/`, the
  Wrangler, header and package files, and any settings file npm or Wrangler would read (`.npmrc`, `.env`, `tsconfig.json`).
- **By what uses it** (`reachable`): every script a workflow runs, the scripts that build the site, all that those
  and the Workers import, and the page files those scripts run or name. It is followed afresh on each run, so nothing has to be added by hand.
- **The page's content policy**, and anything before it in `src/index.html`.

The multiplayer release renderer starts `scripts/partition-config.mjs` in a separate Node process.
Its path is protected by name, and the import walk follows the helper's dependencies.

Generated data is left out (`GENERATED`, and the coordinates and fingerprints in `worker/src/rescue-routes.js`).
For the four generated equipment JavaScript catalogs and payloads, only a modified regular file whose complete base
and head contents match the exact generator's single registration or seed call with JSON arguments is treated as
data rather than protected code. A missing, oversized or unreadable blob, rename, new file or executable change
still needs a second maintainer. The page-code Watchtower review and equipment-specific checks still apply.

## Page code

`PAGE_CODE` in the script: JavaScript, HTML and styles under `src/`, including the island, World Map and Ooga Chat. It shares a page with
the payment screens and the visitor's session, so it needs a review too, and a style can cover or replace what a payment screen shows. Tests, docs and pictures don't, and
character files have a check of their own ([character-bundles.md](character-bundles.md)).

Page code and the tests are not trusted with more than the page. Three things keep them away from the Workers and from
`rock`, so keep them:

- **Tests run in jobs of their own**, with no secret, a read-only token and nothing passed on (`check` in the deploy
  workflows, `unit` in `site-artifact.yml`).
- **What is deployed is built by protected code only**, and the deploy job takes just the files and data from that build,
  into a fresh checkout (`scripts/deploy-inputs.mjs`). A build script runs a page file only by a name written in the
  script; one the page's markup picks is read as text (`stageHuntTrack`).
- **Character files run with nothing of Node's** in reach (`scripts/characters.mjs`), so the build can read the cast.

## What it says

| Status | When |
|---|---|
| Passes | No relevant files, all required reviews, or an admin override for this head |
| Waits | A draft awaiting review, a missing review or a maintainer change request on a protected PR |
| Fails | A Watchtower finding, unreadable verdict or an incomplete file list |

- **Watchtower** comments from the configured reviewer's account, even on that account's own PRs.
- **Maintainer approval** means a formal GitHub approval from a different user with Maintain or Admin access.
  The latest decision per reviewer counts. A dismissal withdraws approval, and an outstanding maintainer change
  request holds the check. A push needs a fresh approval even if the automated review still covers it.
- **File lists** at GitHub's 3,000-file limit or inconsistent with the reported count fail closed. Split large PRs.
- **Merging `rock` in keeps the review**, as long as the PR's own changes and the lines around them come out the same. If
  `rock` changed something right beside them and Watchtower has nothing new to post, request a fresh review.
- **Putting an earlier change back** brings back the fixes asked of it. A clean review of it counts only if no later
  review asked for fixes, and a malicious code warning on it stays until a maintainer settles it.
- **A PR of 300 files or more** cannot be compared with its last review, since GitHub does not list them all. If fixes
  were asked of it and no clean review has come since, it waits for a new review, with no expiry.
- **The merge queue's commit is decided again**, when it is queued and whenever a review changes the answer, so a review
  that asks for fixes while the queue is still testing stops the merge.

## When the reviewer is offline

An urgent change can use the single-commit override below. For a longer outage, an admin can switch from
Watchtower to formal maintainer approval for every PR that would need Watchtower. The switch does not clear
existing findings. Use Actions → Check Watchtower reviews → Run workflow, or run:

```sh
gh workflow run review-check.yml -f switch=off
gh workflow run review-check.yml -f switch=on
```

Turning Watchtower back on rechecks the PRs that passed under the outage procedure. Anyone with write access
can run `gh workflow run review-check.yml` to refresh pending checks and passes from the previous policy.

The App keeps the setting as a status of its own (`SWITCH`) on `rock`'s first commit, so nobody else can change it.

## Letting a PR through

An admin can override the check for one commit, named by its full SHA, so a push in the meantime is not let through in
its place. The App posts who did it and why on the PR, and a later push needs its own.

```sh
gh workflow run review-check.yml -f pr=1234 -f head=<full SHA> -f reason="Sign-in is down; this restores it"
```

## Rollout

1. After merge, run the workflow and check outstanding PRs, including old passes and a queued commit. Verify
   a protected change waits for an approval and a later dismissal withdraws it.
2. Require **Watchtower review** from the character App. Check the generated site commit too.
3. Coordinate **Character identity ownership** separately with the identity operators. Use one App to post
   that status for PRs, the queue and generated commits. Verify each before binding the required check to it.
4. Enable private vulnerability reporting and verify the form in `SECURITY.md` from a contributor account.

## Making it required

The status is only information until `rock`'s branch protection requires it. To require it, add **Watchtower review** to
the required checks, bound to the character App, once open PRs carry the status. `site-artifact.yml` already posts it on the
generated commits it pushes to `rock`. To stop requiring it, take it off that list.

It stops accidents, not a maintainer set on getting round it: an admin can change the rule, and anyone who can push a
workflow to the repository could misuse the App's key.
