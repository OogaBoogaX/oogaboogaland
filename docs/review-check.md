# The Watchtower review check

Every PR on `rock` gets a **Watchtower review** status. A PR that changes a protected file or the page's own code passes
only when Watchtower's last review covers the change and asks for no fixes. Any other passes at once. The difference
between the two is what happens when nobody reviews it: page code stops waiting after a while, a protected file doesn't.

`scripts/review-check.mjs` decides and `.github/workflows/review-check.yml` runs it, from `rock`'s own copy, so a PR
cannot change the check that judges it. The character App posts the status.

## Protected files

- **By name** (`PROTECTED` in the script): the Workers' source and migrations, the payment files, `.github/`, the
  Wrangler, header and package files, and any settings file npm or Wrangler would read (`.npmrc`, `.env`, `tsconfig.json`).
- **By what uses it** (`reachable`): every script a workflow runs, the scripts that build the site, all that those
  and the Workers import, and the page files those scripts run or name. It is followed afresh on each run, so nothing has to be added by hand.
- **The page's content policy**, and anything before it in `src/index.html`.

Generated data is left out (`GENERATED`, and the coordinates and fingerprints in `worker/src/rescue-routes.js`).

## Page code

`PAGE_CODE` in the script: the rest of what the island and Ooga Chat run in a visitor's browser. It shares a page with
the payment screens and the visitor's session, so it needs a review too. Styles, tests, docs and pictures don't, and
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
| Passes | No protected file or page code, a clean review of this change, an expired wait on page code, an admin's override, or the requirement is off |
| Waits | A draft, or a ready PR whose change has no review yet |
| Fails | Watchtower asked for fixes, warned of malicious code, or gave a verdict the check cannot read |

- **It reads reviews from Watchtower's account only**, whoever wrote the PR, that account's owner included.
- **Merging `rock` in keeps the review**, as long as the PR's own changes and the lines around them come out the same. If
  `rock` changed something right beside them and Watchtower has nothing new to post, the wait below or an admin settles it.
- **Putting an earlier change back** brings back the fixes asked of it. A clean review of it counts only if no later
  review asked for fixes, and a malicious code warning on it stays until a maintainer settles it.
- **A PR of 300 files or more** cannot be compared with its last review, since GitHub does not list them all. If fixes
  were asked of it and no clean review has come since, it waits for a new review, with no expiry.
- **The merge queue's commit is decided again**, when it is queued and whenever a review changes the answer, so a review
  that asks for fixes while the queue is still testing stops the merge.

## When the reviewer is offline

Watchtower runs on one laptop. A ready PR that changes page code but no protected file, and has waited `EXPIRES_HOURS`
with no review of its change, stops needing one, and the status says it expired. Each push starts the wait again, even one that puts back a commit that had already
expired, and time as a draft does not count. The wait is
timed by the App's own statuses, not by commit dates.

It is the wait that is measured, not the laptop: a reviewer that is paused or out of usage counts as offline too.

A PR that changes a protected file keeps waiting. When it is urgent, an admin can let it through or turn the requirement
off, both below.

Fixes already asked for never expire on the change they were asked of, and a malicious code warning never expires. A
review that arrives before the merge counts again.

GitHub runs few of a workflow's scheduled events, so an expiry can show up late: every PR push, review and queued merge
looks for one too. To look now, anyone with write access can run the workflow by hand:

```sh
gh workflow run review-check.yml
```

## Turning it off

For a longer spell offline, an admin can turn the requirement off for every PR and on again later. It works from any
device: Actions → Check Watchtower reviews → Run workflow, then choose `off` or `on`. Or:

```sh
gh workflow run review-check.yml -f switch=off
gh workflow run review-check.yml -f switch=on
```

It stays off until it is turned on. Waiting PRs pass within a minute or so, and their status says who turned it off.
Fixes already asked of a change and malicious code warnings still hold; an override lets one of those through. Turned on
again, open PRs it had let through wait their full time for a review.

The App keeps the setting as a status of its own (`SWITCH`) on `rock`'s first commit, so nobody else can change it.

## Letting a PR through

An admin can override the check for one commit, named by its full SHA, so a push in the meantime is not let through in
its place. The App posts who did it and why on the PR, and a later push needs its own.

```sh
gh workflow run review-check.yml -f pr=1234 -f head=<full SHA> -f reason="Sign-in is down; this restores it"
```

## Making it required

The status is only information until `rock`'s branch protection requires it. To require it, add **Watchtower review** to
the required checks, bound to the character App, once open PRs carry the status. `site-artifact.yml` already posts it on the
generated commits it pushes to `rock`. To stop requiring it, take it off that list.

It stops accidents, not a maintainer set on getting round it: an admin can change the rule, and anyone who can push a
workflow to the repository could misuse the App's key.
