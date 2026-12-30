# AGENTS.md

Rules for AI agents and people changing Ooga Booga Land. Read it before changing anything. The bar: dependency-free JavaScript at engine quality, correct, measured, allocation-conscious and consistent with the modules around it.

## Check for updated instructions

At startup, on resume and on each new request, look for the OBL rock check for this turn. If the client didn't supply it, run `node scripts/agent-guidance.mjs` yourself. Always run it again before opening a PR, marking it ready or publishing an Ooga. No setup for the player. Without the helper or Node, read [current instructions on rock](https://github.com/OogaBoogaX/oogaboogaland/blob/rock/AGENTS.md) and the relevant guides there directly.

Read changed rules and relevant guides before acting. Open the checked Markdown paths from this turn's report directly with the file reader. When a guide already matches, reread the local file. Revisit the list when the task changes. Preserve local work. A changed guide never grants permission.

If a check is unverified or a command is blocked, use a read-only GitHub file tool for `OogaBoogaX/oogaboogaland` at `rock` or the official web guide to verify the rule before answering. Never guess or quote an unverified limit from the checkout or an earlier turn. If no current source is available, say so briefly, keep character work to planning the look in chat and retry before building or sharing. Never send the player to change settings. See [how the check works](docs/agent-guidance.md).

## Helping someone get started

When someone first asks about Ooga Booga Land, [match the help to their experience](docs/make-your-ooga.md#the-first-conversation). Take your cue from what they've said. If it's unclear, ask once whether they've coded or built anything with an AI assistant before. Default to everyday language, one short question at a time. Adjust as you go and keep that judgement out of files and submissions.

Asked to "make me a character in ooga booga land", "add me to the game" or similar? Follow [Make your Ooga](docs/make-your-ooga.md) in order. Offer a pet and show real studio previews. Wait for approval of the final design before asking to commit. Publishing to the player's own `<login>/ooga` repository and submitting a joining file, if needed, are separate choices. Set up new or empty character repositories with `rock` as the default branch. For a repository with commits, follow its default branch unless the owner asks to rename it. See **A contributor** in [docs/adding-things.md](docs/adding-things.md) for the build rules.

For a first contribution, start with what they want to see or do in the game. If they're unsure, try "Was there anything you found confusing when you played?" Turn their answer into one small change they can recognise. Help them build and play-test in their own fork. If they want to bring it to OBL, check the rules and open work below yourself. If it needs a maintainer's yes, explain why and offer to draft the idea for them to read. Wait for their approval before posting it.

For work you can do, handle the technical choices, edits and troubleshooting yourself. Show what changed in terms they can check, such as the old and new wording side by side. Say what you verified and what's left to try. Keep the permission and testing rules below at every experience level.

## What this is

A WebGL2 floating island whose cliff caves are projects. The page lands on the hub. The open caves are the EntropyLab lab, where donated bananas feed voxel cavemen who stand for its contributors, and whose sliding doors at the back lead into EntropyLab's hall: a glazed viewing deck round a bright lab, a gowning airlock where an Ooga suits up, and a station for each of the EntropyLab app's tools that teaches it; B.C.A. (Banana Certified Accounting) at 10 o'clock, an office inside the hub where the gorillas put on suits through its veil and count bananas at two desks; the Lightning Factory, a Lightning node at work, at 2 o'clock; and Ooga Arcade at 3 o'clock, whose cabinets open the games (Cloud Hopper, Ooga Drop, Ooga Orbit, Ooga Mine; Block Frenzy is reached down the upper hall by its zipline; Rally is beside Invaders across the fire bowl, under repair and out of order) and whose back door opens Ooga Raid, which have no other entrance on the island. A vine bridge at 4 o'clock reaches the Mempool island, a rainforest round a lake that stands as deep as the transaction backlog, with a chamber under the lake, walked into down a tunnel, whose wall paintings read the chain out. ₿IFRÖST is a gateway islet past an arch over the north pass, whose chamber has a window through to DSB Land and mirrors for the worlds still to come. The Timechain Sphere off the southwest rim is one doorway with a keypad to ten rooms, each its own kind of place under a dome that is all screen (0 the Conference Room of live block and mining charts and the one that locks, 1 the Lecture Hall, 2 the Mining Museum, 3 Satoshi's Temple, 4 Proof of Work-out, 5 the Movie Theater, 6 the Block Party, 7 the Planetarium, 8 the Genesis Museum, the road to Bitcoin from 1974 to 2009, and 9 the Bitcoin Observatory, where Oogas walk around a floating curve and check a signed payment), a scene of their own, shared signed in and solo signed out. A stone bridge from the top of the south stairs, under the Oogatron, reaches Merge Rock: a carved totem for each of 171 open-source Bitcoin and Bitcoin-adjacent repositories, in sections, sized by repository importance and lit for a day after a merge and thicker as they matter more, the island slowly turning under a stone lip its bridge meets. Pile, crew and effects are shared systems, and the pile level is shared everywhere.

The page is static with four live feeds: the mempool.space socket (`mempool.js`), the chain snapshot (`chain.js`: REST from mempool.space or Esplora, plus the Coinbase price socket and its REST fallbacks), the oogatron stats poller (`oogatron-live.js`: the jumbotron every minute) and Merge Rock's (`repo-feed.js`: every island repository's latest merge into its default branch in one reply from the Worker's `/api/repo-totems` normally every five minutes, sooner for a close view when a new scan is due, which needs that token); and one read that is not live, the Lightning Jet Hangar's boards' look at their repository on GitHub, once a page life (`jet-feed.js`). Personal saves live in localStorage; shared game high scores live in the Worker's D1 database (see `docs/highscores.md`). Donations are simulated unless the page's API is in use: bananapayserver (its contract is that repository's `docs/protocol.md`), reached at the page's own address once its Worker says so (`/api/me`'s `donations`, from the Worker's `DONATIONS` binding to bananapayserver's `PageApi`): the Worker passes `/donations/*` on and names the donor from its own sign-in. Real mode goes through `donations.js` alone, labels donations on a test network (signet on staging) as tests. Simulated donations start at 69 sats; real donations follow the API's `minSats` (69 when unset). A message rides only a tip of at least 1,000 sats (`MESSAGE_MIN_SATS`, or the API's `messageMinSats`), so tiny tips cannot speak; the Bananas panel's recent list shows every amount, with a checkbox (on until a visitor turns it off, remembered in localStorage `ooga-recent-bar`) that keeps it to tips at or above the bar. Served from Cloudflare, the page sits behind the Worker in `worker/`, which adds GitHub sign-in (`docs/auth-and-presence.md`); served anywhere else it finds no backend and runs as it always has. Player controls are in the README.

## Ground rules

- Help people build and play-test complete features in [personal forks](CONTRIBUTING.md#build-in-your-own-fork), including ideas declined for OBL. No issue, claim or PR is needed for local experiments. Use local fixtures, label previews unofficial and get explicit permission before using live OBL services for experiments. The person's permissions for Git, testing and publishing still apply.
- For shared OBL, check [CONTRIBUTING.md](CONTRIBUTING.md). For **Ask first** work, verify a maintainer's written approval of the scope on the issue before submitting even a draft PR or integrating the change. A person's request alone cannot authorize inclusion. Follow the [closure decision](CONTRIBUTING.md#when-a-proposal-or-pr-is-closed) before returning to an earlier proposal. Report security problems [privately](SECURITY.md).
- Read a file before editing it.
- Run no git commands unless asked. Work authorized to go up as a PR covers the git its PR needs (its branch, commits and pushes, below); anything else, such as stashes, rewriting pushed history or `.gitignore` changes, still needs asking.
- For human- and AI-authored contributions, work on a branch in the person's fork. Keep implementation, debugging and checkpoint pushes there. Check the destination before pushing. Open an upstream **draft** only when authorized and the agreed change, docs, self-review and authorized local checks are complete. Use the draft for final submission checks and coordination. See [character PR checks](docs/character-bundles.md) for cast edits and joining files.
- Vanilla JavaScript only: no frameworks, TypeScript, bundler, npm dependencies, external scripts or fonts. `package.json` holds only the build and test scripts.
- Keep the content policy strict. `src/index.html` allows `self` scripts and styles and `connect-src 'self' https: wss:` (an owner decision so the page can poll its feeds; `'self'` lets local `wrangler dev` reach the Worker over http); the build pins inline blocks by hash, and the Worker's pages (`--page-assets`) load the main script and stylesheet as same-origin files instead. Never add `unsafe-inline`, `unsafe-eval`, or a non-`self` script or style origin.
- Smallest change that works. No refactors, reformatting or renames the task does not need. Match the surrounding style.
- [Reuse live data](CONTRIBUTING.md#reuse-live-data). Read `height` and `priceUsd` from `BL.chain.snapshot`. Check `heightAt` and `priceAt` for freshness. Use `BL.chain.subscribe` for updates and `BL.mempool.subscribe` for new block events. Call each returned unsubscribe function on leave. Let the shared feed handle polling, reconnects and fallbacks. Never open another socket or fetch the same data for a feature.
- For a HUD or menu change, read [the HUD layout](docs/hud-layout.md) and [A pop-up or menu](docs/adding-things.md#a-pop-up-or-menu). Reuse Sound, Controls and Map components and theme tokens. Keep feature CSS to layout. Record default desktop and phone coverage in the PR and list unplayed cases for the maintainer.
- No console noise. The suite fails a check if the console is not clean.
- Testing follows the Testing section. Never weaken or skip a check.

## Before preparing an OBL PR

These steps apply to submissions to shared OBL. Preserve any local experiment and bring just the intended change to a clean branch in the contributor's fork. Check which remote is the fork and which is the official repository. Target the official repository explicitly for issue and PR searches (`-R OogaBoogaX/oogaboogaland`).

For a new PR, once Git work is authorized, fetch `rock` from [the official repository](https://github.com/OogaBoogaX/oogaboogaland), even in a fork. Start a clean branch at that fetched commit. Before editing, run `node scripts/agent-guidance.mjs --base` and record the matching SHA in Scope. [If it differs](docs/agent-guidance.md#starting-a-branch), preserve local work. For an existing PR keep its branch, refresh guidance normally and let the queue handle updates.

Many people's agents work on this repository at once. Before editing for a new OBL PR, find out whether the change is built, being built, or would collide with something being built, and tell the person what you found before you start. Follow-ups inside a PR you already own can skip this search.

1. **What exists.** Search the code and docs for the feature's words (`grep -rn` over `src/`, `worker/`, `docs/` and this file) and the history (`git log --oneline -S '<name>'`, `git log --oneline --grep '<word>'`). [docs/modules.md](docs/modules.md) names most systems; a "new" idea is often a flag, a debug key or a module already listed there.
2. **What is in flight.** Read the open PRs, drafts included, and the open issues: `gh pr list --state open --search '<words>'` and `gh issue list --state open --search '<words>'`, then `gh pr list --state open --json number,title,author,isDraft,files` for every open PR's files. Search more than one wording.
3. **What you would touch.** List the files you expect to change and compare them with those PRs' files. Sharing a file is not by itself a conflict, but sharing one of the hotspots (`scene-hub.js`, `crew.js`, `director.js`, `net.js`, `hud.js`, `pilot.js`, `src/style.css`, `worker/src/room.js`, `worker/src/protocol.js`) with an open PR means reading that PR's diff (`gh pr diff N`) before planning.
4. **Tell the person, then let them choose.** If an open PR or issue does the same work, overlaps it, or changes the code you would build on, stop and say so: name it, its author, whether it is a draft, and what overlaps. Offer the choices: build on it (a PR against its branch, or a comment there offering help), coordinate in that PR first, or pick other work. Never duplicate an open PR's work, edit its branch, or race it without the person's say, and their say is not a maintainer's: work another contributor has claimed is theirs to share. If nothing overlaps, say that in one line and go on.
5. **Coordinate on the issue.** With permission, record who is working on which systems and files, any overlaps and any change of plans. Use an issue for large or **Ask first** work. A small **Go ahead** change with no overlap or existing issue needs no new issue. Check open work again before submission.
6. **Submit the finished change.** From the fork, open one draft against the official `rock` using `gh pr create --repo OogaBoogaX/oogaboogaland --base rock --head <login>:<branch> --draft`. Fill in **Scope**, link decisions and record checks and outstanding acceptance work. Update the existing PR for review fixes.

Watchtower comments on any open PR, draft or ready, that shares files with another open PR, listing them; a PR's own agent reads that comment and coordinates as in step 4.

## After you open a PR: stay with it

A PR is yours until it merges or closes. Read [docs/pull-requests.md](docs/pull-requests.md) before you open one. It covers issues, reviews, the merge queue and deploys.

- Finish the [submission checks](docs/pull-requests.md#before-you-mark-it-ready) promptly. Mark the PR **ready for review** (`gh pr ready`) when authorized and it can proceed to review and merge. If substantial work comes up, return it to draft. Small review fixes can stay ready.
- Drafts get a reminder after 7 days and close automatically after 14, with at least a week's notice. For a blocker, explain the [`keep-draft` exception](docs/pull-requests.md#keeping-drafts-short) to the person. Never mark a PR ready just to avoid closure.
- Watchtower reviews a PR once it is **ready**, usually within 10 minutes, and again after each push. Start the watch when you mark it ready and after every push, without being asked.
- Check each finding against the code, fix all that hold in one push, and watch again. Work authorized to go up as a PR covers these fixes. Ask the person only about a change to what they asked for.
- A maintainer's PR merges by itself minutes after a clean review. Keep it a draft while anything must happen before it merges.
- The merge queue brings a PR up to date. Do not push a merge of `rock` unless there is a conflict or you need something from it.
- Merging deploys nothing. Staging is deployed by hand for a change worth trying there first (always one with a D1 migration), and production only when a maintainer asks for it, each time.
- If your session must end while something is pending, say what it is and how to resume.

## Deploying OBL to production

Deploy only when a maintainer asks for that release. Complete [required staging](docs/pull-requests.md#after-the-merge) first. For a [routine release](docs/multiplayer-rollout.md#routine-production-releases) with unchanged multiplayer settings, **never dispatch `cloudflare-production.yml` directly**.

1. Run `npm run release:production -- --dry-run`. Review the changes since the last successful production run and verify the saved multiplayer settings.
2. Run `npm run release:production` interactively. Confirm only the full `rock` SHA the maintainer approved. The command records approval on [#1480](https://github.com/OogaBoogaX/oogaboogaland/issues/1480), pins `MULTIPLAYER_PRODUCTION_PROFILE` to that commit and starts the workflow.
3. Watch the run to completion. After success, do the [post-deploy checks](README.md#deploying-to-cloudflare) and report anything still unverified.

If `rock` advances before dispatch, stop and get fresh approval for the new revision. Never bypass preflight or clear the profile to make a retry pass. For settings changes, cutovers, drains or recovery, follow the [separately reviewed manual procedure](docs/multiplayer-rollout.md#manual-production-dispatch).

## Where the details live

Start with the file's header comment. Read the relevant reference when you need more detail.

- [docs/modules.md](docs/modules.md): the repository map and the per-module reference.
- [docs/architecture.md](docs/architecture.md): load-order constraints, the visibility stack, the renderer surface, the scene contract and the director, sound exceptions.
- [docs/adding-things.md](docs/adding-things.md): a contributor, a prop, a scene, a zone, a HUD element, a pop-up, a game's title card.
- [docs/testing.md](docs/testing.md): which scenes to run for which files, what each scene proves, lanes, failures.
- [docs/pull-requests.md](docs/pull-requests.md): from issue to production: reviews, the watch command, the merge queue, deploys.
- [docs/debug.md](docs/debug.md): `__ooga`, URL flags and fixtures; combat and the mirror.
- [docs/open-joining.md](docs/open-joining.md): how players join without a pull request, its limits, moderation and pauses.
- [docs/privacy.md](docs/privacy.md): everything the game and the Worker keep, about whom, and for how long.

A change that alters what one of those says updates it in the same commit. Before a PR is ready, and after each round of fixes, run `npm run docs:stale` and read every line it lists against the new code ([Docs go with the code](docs/pull-requests.md#docs-go-with-the-code)). Write what a part is for and what must hold; leave out sizes, counts and export lists that the code already states.

## Testing

**When to test.** The maintainer play-tests every change, so a test run is never automatic. Default to "wait". Run "fast" or "full" only when the task says so. With "wait", a change ends with `npm run build` and `node --check` on every touched file (the build never parses JS, so a stray brace otherwise blanks the page) and nothing else: no scenes, no probe scripts, no screenshots. "fast" means the scenes you touched; "full" means `npm run test:full`. Batch the work first and test once at the end, never after each edit.

**Scenes are the unit of testing.** `npm test -- race mine` runs the global tier plus those two scenes, one Chrome each, side by side. Use the [scene table](docs/testing.md) or let `npm test -- changed` pick scenes from the files you touched.

**The value rule, enforced.** Every step declares why it exists, and the runner refuses to start without it:
- `regression: …` reproduces a real bug that was found and fixed; it stays.
- `playthrough: …` proves the game reaches its result, shown and saved.
- `rule: …` guards something a player would feel break: saves, scoring, the economy, determinism, a gate.
- `contract: …` is the round trip.

A new check must not repeat an existing one: extend that check or leave it. No per-feature pixel checks, no check per `?debug=` flag, and no probe that re-implements a formula from `src/` as its oracle; measure the app through its own functions and controls. A removed feature takes its checks with it in the same change. Hub camera checks use ordinary scene capabilities, never `birdseye=1`; test a game's overhead exception in that game (Ghost Hunt), while retaining shared renderer and supported close-view coverage. A scene over `SCENE_BUDGET_S` (25 s) prints `SLOW`.

**Failures and hangs.** A pass prints nothing, a failure prints one `FAIL` line, and the run ends with `N/M checks passed`; `VERBOSE=1` prints every `PASS` and the per-session `TIME` lines.
- A session over two minutes has its Chrome killed and fails; a DevTools command with no reply in 90 s (10 s while Chrome starts) fails its step. A driver error before any assertion reruns the session once on a fresh Chrome and prints `RETRY`. An assertion failure is never retried.
- `untracked/test-ledger.json` records every failing check: its streak, since when and its last detail. A pass clears it. Read it before touching a failure.
- One failure, one attempt: read the check and the code it measures, fix the code (never the threshold), and rerun that scene only.
- When the same check fails a second run in a row, the runner prints `STOP`. Do not try again: report the ledger entry to the maintainer and move on. A handover saying checks fail is not a request to run them.
- A step marked `open` is a known, unfixed bug: it prints `OPEN` with the reason and does not fail the run. Fixing the bug removes the `open`.

The rest is in [docs/testing.md](docs/testing.md).

## Privacy

No analytics. Limit external requests to the [listed sources](docs/external-sources.md). Keep personal data off the page except as described in [docs/privacy.md](docs/privacy.md), including the opt-in rules. Anything new that keeps or sends data about a person updates `docs/privacy.md` in the same PR, and needs a maintainer's yes first.

## Before you finish

1. `npm run build` is clean and every touched file passes `node --check`; the scenes you touched pass when the task asked for tests.
2. No new per-frame allocations, no new unbounded arrays, nothing left registered or on the GPU after removal.
3. Both renderers still expose the same surface if you touched one.
4. A scene you touched still keeps the leave contract.
5. Keys, phone layout, and the built `oogaboogaland.html` still work in the scenes you touched: shown by the suite when tests were asked for, otherwise listed under Found for the maintainer's play-test.
6. Your change is the smallest that does the job, and it reads like the code around it.

Shared ghost appearance (`ghost-style.js`) loads eagerly for `npc-ghosts.js`; Cloud Hopper replay code stays deferred and uses the same helper.

## Checks and trust

Validate at boundaries: localStorage on load (`game.load`), donation text (`donations.sanitize`), browser capability (renderer fallback, context loss, program failure) and pointer input (cancellation, second finger, stale targets). Inside those boundaries trust the code. No guards for states our own code cannot produce; a thrown error beats a silent fallback.

## Engine patterns to keep

- **Allocation-free frame loop.** Nothing in `frame`, `updateCaveman`, `drawOverlay` or the renderers allocates per frame. Hoist literals, write into scratch objects (`setVec`, `SCREEN`, `MUZZLE`), reuse arrays. Director simulation, input and overlay work goes in `step`, shared by `frame` and the debug `advance`, so fixed-step checks exercise the displayed-frame path.
- **Pool and cap.** Particles, bullets, bubbles, sleep marks and the pile have fixed capacities. Anything spawned repeatedly needs a pool or a cap; if in doubt, spawn it in a loop and read `stats()`.
- **Instance by geometry.** Nodes sharing a geometry object are one draw call. Reuse geometry; cache builders with `cached()` or a `Map` keyed by parameters. Cached character clones share immutable geometry but own their nodes, quaternions and part arrays; remap every array member to the clone.
- **Shared builders and index sorts.** Voxel props use `makeVox`, `voxCoords` and `voxelGeometry`. Bounding-volume indexes use `BL.math.sortByKey` with one `sortScratch` allocation, never comparator sorts. Geometry and island-query changes claimed to preserve behaviour need before/after golden hashes.
- **Corners are placed from the eye.** A new shader writes `uViewProj * vec4(fromEye(model, position), 1.0)`, never a world position times the camera, or thin layers (eyes) flicker far from the origin. Keep a land within 10 km of its scene's origin. See [docs/architecture.md](docs/architecture.md).
- **Release what you stop using.** Nodes removed from the graph leave picking and the GPU at the next housekeeping pass. Call `input.remove` for anything you registered.
- **Deterministic cosmetics.** Contributor traits hash from the handle via `fnv1a`. `Math.random` only for throwaway effects; `randomInt` (crypto) only where fairness matters, such as the die.
- **Frame rate is capped, then sacred.** The director draws at most 60 frames a second while focused (30 on a laptop running on its battery, where the browser says so through `navigator.getBattery`; 30 when another window is in front), since a 120 Hz screen otherwise asks for frames no scene keeps up with and the GPU never rests. `?fps=N` sets the cap for a page and `?fps=0` takes it off (`scripts/profile-baseline.mjs` opens with it, so its figures are headroom). Under the cap, reduce work through the quality tiers (pixel density, effects), never by throttling frames further.
- **Camera moves only on input.** No auto-orbit, drift or inertia. Held keys and sticks move the target or the driven caveman while held; damping settles within a few frames.
- **A driven head is judged from the camera as it is drawn.** First person hides the driven Ooga's or gorilla's head (`cameraHidden`), and anything can move the view after the pilot has run: a booth, a tour, a doorway's walk, a shake, a clamp. So the director calls `BL.pilot.settle(camera)` just before every draw, and every live pilot judges the heads its camera shows from the final view (`headInView`: the eye or the near plane touching the head's subtree; a driven gorilla through `pilot.onSettle` and `judgeHead`). A scene that moves the camera needs nothing more (one that draws the world turned from the view the pilot sets, until it turns the view to match, hands the pilot that turn with `setViewFrame`, as Cloud Hopper's flip does, and the range test reads the body's drawn place); never hide or show a driven head by view mode alone, by a judgement from an earlier view, or by `cameraHidden = …` with a saved value to put back. Whatever hides a head for its own reasons (a walk into the eyes, a view's handoff) goes through `BL.scene.hideFromCamera(node, owner, on)`: the head stays hidden while any owner holds it and shows as it was once the last lets go, so owners may let go in any order. A head judged from the pilot's own eye before a booth moved the view left the moon portrait headless (#922), and owners saving and restoring the flag in turn can leave a head hidden for good; the hub's `held view head` check guards the first.
- **Games run on a fixed step.** The rally, the drop, the orbit, the raid, Block Frenzy and the loose props accumulate frame time into 1/120 s substeps (at most six a frame, so the frame cap's uneven 40 ms frames on battery lose no time), so handling is identical at any frame rate; `pose` and the camera run once per frame. Track data lives in typed arrays or preallocated objects, decor bakes into one merged geometry per sector so the renderer culls a sector at a time, and dynamic batches are fixed-capacity `instanceData`. The drop's course is laid once per visit by flying the diver's own physics without frames.
- **Sound is synthesized and pooled.** Every node is built once; a cue only schedules automation on a pooled voice. The context is created only from a gesture the browser has activated, and `leave` closes it. The few recorded or streamed exceptions (radio streams, DSB's entrance, the casino's music and foley, the Genesis Museum's read-aloud clips, the Observatory's acoustics) are described in [docs/architecture.md](docs/architecture.md); a new one is added there.
- **The clock is the hub's.** `daylight.sample` writes the hub's `RENDER_OPTS` in place every frame; its phases drive lamps, critters, quotes and toasts. The lab passes no sky; the drop samples the same clock so its sky matches. Working, chilling and sleeping come from contribution age, never from the clock.
- **Free rotation is a quaternion.** Bodies that turn about all three axes (the plane, the diver) carry `node.quaternion` and integrate a world-frame angular velocity with `quat.integrate`; Euler `rotation` stays for anything that only yaws or swings.

## Modules and load order

Classic scripts, each an IIFE with `"use strict"`, sharing `window.BL`. A file exposes `BL.<name>` after its file name (`gl-renderer.js` is `BL.glRenderer`), a scene registers on `BL.scenes.<id>`, and `director.js` exposes `window.__ooga` under debug only. The `<script>` tags in `src/index.html` are the dependency and build order: a new module goes after everything it uses, and `director.js` loads last. Load-order constraints beyond "after what it uses", the visibility stack and the renderer surface both renderers implement are in [docs/architecture.md](docs/architecture.md).

## Scenes and the director

One scene is active at a time. A scene builds its root, camera, input, HUD and systems in `enter` and drops them in `leave`, which must clear timers, dispose its systems, input and HUD, and null the visit's references (`?debug=1` throws when it doesn't). `update`, `overlay` and the renderers allocate nothing. The full scene contract, `ctx`, transitions, the quality auto-tier and what lives on `world` are in [docs/architecture.md](docs/architecture.md).
