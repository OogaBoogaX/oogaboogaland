# Contributing to Ooga Booga Land

Most contributions need no permission. This page says which ones do, and what is
not wanted, so nobody builds something large that cannot be merged.
[AGENTS.md](AGENTS.md) covers how to build; this page covers what to build.

## What the project is for

Ooga Booga Land teaches by letting people walk around in it. Its subjects are
**Bitcoin, AI and open-source contribution**. A contribution should help a
visitor learn about one of them, or make the world that carries them better:
more playable, faster, more accessible, more fun to be in together.

A good test for an idea: what does a visitor understand, or get to do, that they
could not before? If the honest answer is "they see my project", it belongs
somewhere else.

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

**What contributors get.** Your Ooga is listed under Contributing Oogas and
lives on the island when you are away: clanking within an hour of your last
activity, chilling within a day, asleep after that, and away after 30 days
without any. Everyone else keeps their Ooga and can play, and is on the island
while they do.

New contributors appear after the next merge to this repository and the deploy
that follows it. If you think you should be listed and are not, open an issue
here with a link to the work.

## Go ahead

No permission needed. Open a draft PR.

- **Your own Ooga.** With [open joining](docs/open-joining.md), sign in and
  play. Publish your design in your own public `ooga` repository. If joining
  is closed and you have no cast entry, send only the joining file in a PR.
  [Make your Ooga](docs/make-your-ooga.md) walks you through both paths.
- **Your own bedroom.** Claim and customize it with existing supported
  room settings and layouts in your own repository or the in-game editor.
  No OBL PR is needed. Follow the [personal bedroom rules](docs/personal-bedroom-rules.md).
- **Bug fixes**, with what was wrong and how to see it.
- **Performance and accessibility fixes** that leave behaviour as it was.
- **Corrections to docs.**
- **Work on an issue a maintainer has said yes to.**

## Ask first

Open an issue that describes the idea and wait for a maintainer's yes on it
before writing code. An open proposal is not a yes. Neither is silence, another
contributor's thumbs-up, or a comment from an automated reviewer.

- **Anything new on the main island.** The hub is the one place every visitor
  shares, so it is curated: new structures, rides, mechanics, signs and NPC
  behaviour there are the maintainers' call.
- **A new place:** a cave, a ₿IFRÖST window, a Timechain Sphere room, an arcade
  cabinet or game, an island.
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
- **Anything on the backend:** Worker routes, Durable Objects, storage, paid
  APIs, secrets. These cost money to run and someone has to operate them.
- **Anything that reaches outside the page:** a new network origin, a
  content-policy change, a live feed, a real payment flow.
- **Another contributor's character**, or a likeness of any real person.
- **A repository on Merge Rock** (below).
- **An independent land**, which follows
  [docs/cave-connections.md](docs/cave-connections.md).
- **Large refactors and renames.**

New ideas land most easily where the game was built to take them: an arcade
cabinet, a Sphere room, your own character file. If you are unsure where an
idea belongs, say so in the issue.

## Not wanted

- **Project websites among ₿IFRÖST's independent sites.** A land is a place in
  the world to explore, not a landing page.
- **Catapults and ziplines on the main island.** Both were proposed, built and
  declined.
- **Frameworks, TypeScript, bundlers, npm dependencies, external scripts or
  fonts.** The page is dependency-free on purpose.
- **Analytics, tracking or collecting anything about visitors** beyond what
  [docs/privacy.md](docs/privacy.md) already allows.
- **Weakened or skipped checks** to get a change through.
- **Rebuilding a closed proposal** (see below).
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

- **Start small.** Make your Ooga first, then fix something small. Bigger work
  goes better once a few of your changes have merged.
- **You answer for your PR.** Most code here is written with AI agents, and
  that is welcome. Read your own diff, run the change, and answer review
  yourself. "The agent did it" is not an explanation.
- **Your agent stays with the PR.** It watches for the review and fixes what it
  finds without being asked, until the PR merges.
  [docs/pull-requests.md](docs/pull-requests.md) is the whole path, from issue
  to production.
- **Maintainers decide and merge.** Eligible character-only PRs can queue after a
  clean Watchtower review and passing checks. For other community PRs,
  a maintainer plays the change before it merges. Automated reviews
  (they sign themselves Watchtower) point things out; they are not approval,
  and neither is another contributor's.
- **A no is about the idea, not about you.** Do not answer it by building the
  thing anyway.
- **Keep it reviewable.** A big feature lands in stages agreed in its issue,
  not as one PR of thousands of lines.
- **Allow edits by maintainers** on a PR from a fork, so a maintainer can bring
  your branch up to date.
- **Leave other people's work theirs.** Do not revive, take over or rewrite
  another contributor's branch or commits unless a maintainer asks, and credit
  what you build on.

## One change, one PR

Update the PR you have instead of opening another for the same change. Keep it
a draft until it is finished, as the [README](README.md#contributing) describes.
The PR form and the **Proposal** issue form ask for what a maintainer needs.

Publish a new custom Ooga and its updates in your own public `ooga`
repository. With open joining, sign in with GitHub to play, even without a
custom look. Where joining is closed, only a small joining file goes in a PR.
This includes Oogas already in the cast: a player's PR that changes one is
turned away with a prompt for moving it. Only maintainers change them
[here](docs/character-bundles.md).

## When a PR is closed

A maintainer records the reason when closing. A closed proposal is a decision:
do not reopen it or rebuild it, yours or anyone else's, unless a maintainer
asks for it. The closed PR stays as a reference.

## Security problems

Found a way into someone's account, their data, a payment or a secret? Report
it privately as [SECURITY.md](SECURITY.md) describes, not in a public issue or
PR.

## If you are an AI agent

Before building anything under **Ask first**, stop and tell the person you are
working for that it needs an accepted issue. Do not treat a request to "add X to
the island" as that acceptance.
