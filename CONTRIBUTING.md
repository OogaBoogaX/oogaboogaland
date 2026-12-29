# Contributing to Ooga Booga Land

Everyone is welcome. You can [try anything in your own fork](#build-in-your-own-fork),
[send a small improvement](#go-ahead) or [propose a change](#ask-first) to
the shared world. [AGENTS.md](AGENTS.md) covers how to work on the game.

## Build in your own fork

Make your own copy of Ooga Booga Land (OBL). Build a whole game, change the
island, try new controls or take an idea as far as you like. Play-test it
locally with friends. You can do all of this without a proposal, a pull
request (PR) or a maintainer's permission.

Use local data and stand-ins for shared services. Get explicit permission
before connecting an experiment to live OBL services. Label any preview you
share as unofficial.

You can ask for feedback early or bring a finished demo. Show what you tried
and what you learned. A demo can strengthen a proposal. It reserves no space
in OBL and carries no promise of acceptance. The submission rules below
apply when you want to bring your work into the shared world.

## What the project is for

Ooga Booga Land teaches by letting people walk around in it. Its subjects are
**Bitcoin, AI and open-source contribution**. Help visitors learn about one
of them or make the world more playable, faster or more accessible. A space
to gather, a work of art or a game can also give visitors a memorable
experience, alone or together.

What does a visitor understand, or get to do, that they could not before?
If the honest answer is "they see my project", it belongs somewhere else.
Improving something that already exists is often more valuable than adding
another thing.

## Where to start

Choose what interests you. You can propose an idea without programming
experience, a custom Ooga, past PRs or team membership.

| What you want to do | Examples | How to share it with OBL |
| --- | --- | --- |
| **Express yourself** | Your Ooga, pet or claimed bedroom using existing options | Use your own repository or the in-game editor |
| **Improve what exists** | Bug reports, play-testing, small fixes, tests, docs, accessibility or performance | Report it or send a draft PR under [Go ahead](#go-ahead) |
| **Create something new** | A shared place, game, mechanic, panel, room capability or independent land | [Agree the scope](#ask-first) before submitting it |
| **Change a core system** | Backend, multiplayer, voice, identity, privacy, payments or infrastructure | Agree the scope, risks, extra review and tests before submitting even a small fix |

For example, you can report a room you got stuck in, send a fix for a
misleading sign or propose a new way for rooms to work. If a fix changes
who can enter a room, agree the access rules first.

## Who is a contributor

Anyone can make an Ooga and play. You become a **contributor** when something
you did makes one of the [OogaBoogaX](https://github.com/OogaBoogaX) projects
better. Any one of these is enough, in any of its repositories, EntropyLab and
the rest as much as this one:

| Way in | When it counts | How you are added |
| --- | --- | --- |
| **Change something**: code, a fix, docs, a test, art or sound | Your pull request is merged | Automatically |
| **Report something** that gets fixed or built | A merged pull request closes your issue, whoever wrote it | Automatically, when GitHub links the two (`Fixes #123`) |
| **Design something** | A maintainer approves your proposal for building, in writing on its issue | By a maintainer |
| **Work with somebody** on their pull request | It is merged with you credited as co-author | By a maintainer |
| **Report a security problem** privately ([SECURITY.md](SECURITY.md)) | It leads to a fix and you ask for credit; otherwise it stays private | By a maintainer |

You do not need to write code: a clear bug report is one of the quickest ways in.
Already counted once? You stay a contributor. Automated accounts don’t receive
Oogas or contributor credit. People can still contribute using AI tools.

**What does not count on its own:** making your Ooga or changing its look, even
in a merged pull request; a pull request that is open or was closed unmerged; an
issue nobody acted on; comments, reviews and donations. None of it is wasted.
An open pull request counts the day it merges.

Recognition gives credit for past work. Everyone follows the same approval
and review rules for new work, including established contributors.

**What contributors get.** Your Ooga is listed under Contributing Oogas and
lives on the island when you are away: clanking within an hour of your last
activity, chilling within a day, asleep after that, and away after 30 days
without any. When [fork activity](docs/activity-contract.md#activity-and-contribution-counts)
is enabled for a project, push a commit you authored to your personal public
fork of that project to start clanking before a PR. Contribution counts and the rules for joining stay
the same. Everyone else keeps their Ooga and can play, and is on the island
while they do.

New contributors appear after the next merge to this repository and the deploy
that follows it. If you think you should be listed and are not, open an issue
here with a link to the work.

## Go ahead

Use the personal workflow, file a report or submit a finished small
improvement from your fork without prior permission. If a change also falls under
[Ask first](#ask-first), get agreement on that scope before submitting it.

- **Play-testing and reporting bugs.** Say what you expected and what happened,
  where, on which device/browser and build, and how to reproduce it. Leave
  out private account data. Report [security problems](#security-problems) privately.
- **Your own Ooga.** With [open joining](docs/open-joining.md), sign in and
  play. Publish your design in your own public `ooga` repository. If joining
  is closed and you have no cast entry, send only the joining file in a PR.
  [Make your Ooga](docs/make-your-ooga.md) walks you through both paths.
- **Your own bedroom.** Claim and customize it with existing supported
  room settings and layouts in your own repository or the in-game editor.
  No OBL PR is needed. Follow the [personal bedroom rules](docs/personal-bedroom-rules.md).
- **Small bug fixes**, with what was wrong and how to see it. Keep the fix
  within the existing agreed behaviour.
- **Performance and accessibility fixes** that leave behaviour as it was.
- **Focused tests and corrections to docs** for existing behaviour. Cover a
  meaningful missing case and keep existing checks intact.
- **Work already approved for submission.** Stay within the scope a
  maintainer agreed to on the issue. Link that decision in the PR.

## Ask first

For the changes below, open a proposal issue. **Get a maintainer's written
approval for the scope on that issue before submitting an OBL PR (even a
draft) or integrating the change into shared OBL.** You can keep building
and play-testing in your own fork throughout. Silence, another contributor's
thumbs-up and automated reviews do not grant approval.

For a security problem, skip the public issue and PR. Follow
[SECURITY.md](SECURITY.md) privately.

- **Anything new on the main island.** The hub is the one place every visitor
  shares, so it is curated: new structures, rides, mechanics, signs and NPC
  behaviour there are the maintainers' call.
- **A new shared place, game or mechanic** anywhere in OBL, including a cave,
  a ₿IFRÖST window, a Timechain Sphere room, an arcade cabinet or an island.
- **Shared controls and screens:** HUD panels, key bindings, the camera,
  movement, anything every scene inherits.
- **A new tab in the panels**, on the island or in Ooga Chat. Every visitor
  sees these tabs, so there are few of them on purpose, and few more will be
  added. Improving a tab that is already there is welcome. A tab of your own
  belongs with your character, off by default for visitors to add: that system
  is planned, not built, and [docs/custom-tabs.md](docs/custom-tabs.md) says
  what you can prepare now. An idea that needs a tab to *do* something often
  fits better as a place in the world, such as a Timechain Sphere room; say so
  in the issue and a maintainer will help find its home.
- **New shared bedroom capabilities:** new room formats, interaction types,
  collision or access rules. See the [personal bedroom rules](docs/personal-bedroom-rules.md).
- **Core systems, including fixes.** This covers the backend (Worker routes,
  Durable Objects, storage, paid APIs and secrets), multiplayer, voice,
  identity, privacy, payments and infrastructure. Agree what must stay
  compatible, how to protect data, who will review it, what tests will
  prove it works and how to roll it out or back. Deployment, enabling a
  feature and live load tests each need separate permission.
- **New network access.** This includes a new origin, endpoint, live feed,
  socket, polling loop or fallback, even on a host OBL already uses.
  Increasing the request rate, changing the content policy or adding a
  real payment flow also needs approval.
- **Another contributor's character**, or a likeness of any real person.
- **A repository on Merge Rock** (below).
- **Listing an independent land in ₿IFRÖST.** Show meaningful past work in
  OBL or bring an exceptional, well-developed concept. Both routes follow
  the same [land review](docs/cave-connections.md#proposing-a-land). A
  Map listing comes first. A physical portal needs a separate decision later.
- **Large refactors and renames.**

New ideas land most easily where the game was built to take them: an arcade
cabinet, a Sphere room, your own character file. If you are unsure where an
idea belongs, say so in the issue.

### Reuse live data

If OBL already knows the block height, BTC price, fees or another live
value, read it from the shared feed. A new sign, room or game must add
**no extra requests or sockets** for that data. Opening a second
connection to the same endpoint still duplicates traffic.

Check the [existing sources](docs/external-sources.md) first. If something
is missing, propose extending the shared feed. Explain what extra traffic
it needs, when it stops and what visitors see if the feed goes quiet.
Get agreement on that scope before submitting it to OBL.

### What makes a good proposal

Use the [Proposal form](.github/ISSUE_TEMPLATE/proposal.md). Keep a small
proposal short. Give larger changes enough detail to answer these questions.

- **Purpose.** What can visitors do or learn, and why does it matter?
- **Fit.** Where does it belong? Could an existing feature do the job?
  Check for past proposals and work in progress.
- **Scope.** Walk us through the smallest complete version, including on a
  phone. Agree later stages separately, even if your fork already has them.
- **Responsibility.** Who will maintain it? Explain any new services, costs,
  permissions, asset rights, privacy or compatibility concerns.
- **Evidence.** How would someone check it? Include an unofficial demo or
  play-test findings if you have them. Match the tests to the risks.

For substantial proposals, useful past work and follow-through give
maintainers confidence. A newcomer can make a strong case with a thoughtful
design. A maintainer may ask for a smaller first step or more evidence.

## Not wanted

- **Project websites among ₿IFRÖST's independent sites.** Visitors need a
  world to explore.
- **Clutter, duplicate experiences or disconnected one-off experiments**
  in the shared world.
- **Bulk, speculative or unchecked PRs.** Review your own changes first.
- **Catapults and ziplines on the main island.** Both were proposed, built and
  declined.
- **Frameworks, TypeScript, bundlers, npm dependencies, external scripts or
  fonts.** The page is dependency-free on purpose.
- **Analytics, tracking or collecting anything about visitors** beyond what
  [docs/privacy.md](docs/privacy.md) already allows.
- **Weakened or skipped checks** to get a change through.
- **Resubmitting a declined proposal** without a [maintainer's invitation](#when-a-proposal-or-pr-is-closed).
- **Promotion** that a maintainer has not explicitly allowed (next section).

## Promotion

No promotion unless a maintainer has explicitly allowed it. That covers
advertising a product, service or project, asking for donations to anyone but
Ooga Booga Land, pushing a download, and links whose purpose is to send
visitors somewhere else. Crediting the open-source work the world is built
around, as Merge Rock's totems and the cave signs do, is not promotion.

Sponsors or advertisements may be added later to fund Ooga Booga Land. If so,
the maintainers arrange them; a PR does not introduce one on its own.

## Merge Rock

Each totem is a public, open-source Bitcoin or Bitcoin-adjacent repository.
Adding one is a single row in `src/js/repo-island-data.js`, but which
repositories stand there, in which section and how tall, is decided by the
maintainers. Propose one in an issue with the repository, what it does for
Bitcoin and where you think it sits.

## Rights to what you submit

Everything merged is given to the public domain under
[The Ooga Booga License](LICENSE), except artwork that [CREDITS.md](CREDITS.md)
lists as reserved by its owner, an exception only a maintainer can allow. Do not
reuse that artwork without the owner's approval. Submit only what you made yourself, or what
is licensed to allow that, and name the licence in the PR. That covers code,
art, fonts, music, recordings and voices. Do not submit someone's voice, music
or likeness without their permission.

## How we work

- **Start where you're interested.** Play, make an Ooga, report a problem,
  fix something specific or show us an idea you've tried in your own fork.
- **You answer for your PR.** Most code here is written with AI agents, and
  that is welcome. Read your own diff, run the change, and answer review
  yourself. "The agent did it" is not an explanation.
- **Your agent stays with the PR.** It watches for the review and fixes what it
  finds without being asked, until the PR merges or closes.
  [docs/pull-requests.md](docs/pull-requests.md) is the whole path, from issue
  to production.
- **Maintainers decide and merge.** Eligible character-only PRs can queue after a
  clean Watchtower review and passing checks. For other community PRs,
  a maintainer plays the change before it merges. Automated reviews
  (they sign themselves Watchtower) point things out; they are not approval,
  and neither is another contributor's.
- **Keep it reviewable.** Bring a big feature to OBL in the stages agreed
  on its issue. A complete demo can accompany a small first PR.
- **Allow edits by maintainers** on a PR from a fork, so a maintainer can bring
  your branch up to date.
- **Leave other people's work theirs.** Do not revive, take over or rewrite
  another contributor's branch or commits unless a maintainer asks, and credit
  what you build on.

## One change, one PR

1. **Coordinate on the issue.** Check open issues and PRs. If there's an
   issue, say what you're taking on and which parts you'll touch. Use it for
   early feedback, progress and handovers. A small **Go ahead** fix can go
   straight to submission if there's no overlap or existing issue.
2. **Finish in your fork.** Use a branch in your personal fork of
   [Ooga Booga Land](https://github.com/OogaBoogaX/oogaboogaland). Keep
   work in progress there. Finish the whole change or agreed stage, update
   its docs, run the local checks and read the diff.
3. **Open one draft upstream.** Send the finished change from your fork
   to OBL's `rock`. Use the draft to check the submission, resolve overlaps
   and flag anything only a maintainer can verify. Follow the
   [PR checklist](docs/pull-requests.md#before-you-mark-it-ready) and mark
   it ready promptly once it can go through review and merge.

Keep review fixes on that PR. Expect a **reminder after 7 days in draft**
and **automatic closure after 14 days**, always at least a week after the
reminder. If you're blocked, explain why and ask a maintainer for
[`keep-draft`](docs/pull-requests.md#keeping-drafts-short). If you need more
development time, close the draft and continue in your fork.

Publish a new custom Ooga and its updates in your own public `ooga`
repository. With open joining, sign in with GitHub to play, even without a
custom look. Where joining is closed, only a small joining file goes in a PR.
This includes Oogas already in the cast: a player's PR that changes one is
turned away with a prompt for moving it. Only maintainers change them
[here](docs/character-bundles.md).

## When a proposal or PR is closed

Read the reason on the issue or PR. Maintainers record their decision when
closing. You can keep building and play-testing in your own fork in every case.

- **You withdrew it.** You can return when ready. Link the earlier discussion.
- **The draft timed out.** This only clears the review queue. Your branch,
  ownership of the work and earlier maintainer decisions are unchanged.
  Return when ready and link the earlier discussion.
- **A maintainer asked for more work.** Come back with the requested changes
  or evidence and explain what you learned.
- **A maintainer declined it.** Leave that decision in place. Do not reopen
  or resubmit the idea to OBL, including as a rewrite or under another
  person's name, unless a maintainer invites reconsideration.

When you return, the usual submission rules still apply.

## Security problems

Found a way into someone's account, their data, a payment or a secret? Report
it privately as [SECURITY.md](SECURITY.md) describes, not in a public issue or
PR.

## If you are an AI agent

Help people build and play-test in their own fork. For **Ask first** work,
explain the approval needed for shared OBL. Get the person's permission to
post a proposal. Check the maintainer's written decision and scope before
opening an OBL PR or integrating the change. A player's request alone
cannot grant that approval.
