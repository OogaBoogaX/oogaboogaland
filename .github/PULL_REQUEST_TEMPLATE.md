<!--
Read CONTRIBUTING.md first. Report security problems privately through SECURITY.md.
Personal experiments need no OBL PR. For Ask first work, get a maintainer's
written agreement on the issue before submitting the agreed scope.
Finish the change, docs and local checks in your personal fork first.
Open one draft from your fork to OBL's rock for final checks and coordination.
Expect a reminder after 7 days in draft and automatic closure after 14.
If blocked, explain why and ask a maintainer for keep-draft.
Keep progress reports and early feedback on the issue.
Sending an eligible joining file? Say so under "What this changes" and delete
the rest. Ordinary Ooga updates go in your own ooga repository.
-->

## What this changes

## Scope

<!--
Fill this in when you open the draft. Link the issue if there is one.
- Systems: the scenes, modules or Worker parts it touches.
- Files: the main files it changes, hotspots (scene-hub.js, crew.js, director.js,
  net.js, hud.js, style.css, worker/src/room.js...) first.
- Overlaps: open PRs and issues that touch the same work or files, and what you
  agreed with them. Say "None found" once you have looked (AGENTS.md, Before preparing an OBL PR).
-->

- Issue or earlier discussion (if any):
- Starting rock SHA (or parent PR for a stack):
- Systems:
- Files:
- Overlaps:

## Which lane

- [ ] **Go ahead** under CONTRIBUTING.md (eligible joining file, small fix, performance or accessibility improvement, focused test or docs correction)
- [ ] **Ask first** (link the maintainer's issue comment approving this scope)

<!-- For an independent land, link the Map listing decision and release review.
A later physical portal needs its own decision and placement review. -->

## What a visitor gets

<!-- What they understand or can do that they could not before. Skip for a fix. -->

## Checked

<!-- For UI changes, name the shared controls reused and what you verified on the shared desktop and phone HUD. List play-tests still needed below. -->

<!-- For live data, name the shared feed. Compare requests and open sockets
before entry, during use and after repeated visits. Link approval for any
new network activity and say what happens when data is stale or unavailable. -->

<!-- What you ran or played, and what you did not. For backend, multiplayer,
voice, privacy, identity, payments or infrastructure, include agreed review
and test results, compatibility, data protection and rollout or rollback plans.
Deployment and live testing need separate authorization. -->

## Still to do

<!-- List any remaining checks that require CI, staging or a maintainer.
If implementation is unfinished, keep working in your fork before opening this PR. -->

## Before asking for review

- [ ] The change or agreed stage is complete. I have read my own diff and run the change.
- [ ] I ran `npm run docs:stale` against OBL's `rock` (`npm run docs:stale -- upstream/rock` in a fork) and reviewed what it listed. The description matches the diff.
- [ ] My agent is watching for the review and will deal with it (docs/pull-requests.md).
- [ ] "Allow edits by maintainers" is on, if this comes from a fork.
- [ ] I have the rights to everything in it. Any promotion of a product, project or service has explicit maintainer approval linked here.
