# Open joining

People with a GitHub account can play: they sign in and have an Ooga at once, with no pull request, no invite and no
wait. A custom look comes from a repository of their own ([character-repos.md](character-repos.md)), with no pull
request either. This page is the design, its limits, and how it is turned on.

Status: on behind `OPEN_JOINING` (Wrangler config), `"1"` on staging and in production since 2026-12-17. The island holds 32
players at once for now ([A full island](#a-full-island)).

## Who is who

- **The cast** (`src/characters/`, `src/characters-baked/`) is the crew that lives on the island whether or not its
  owners are here. It ships in the page, so it stays bounded (`MAX_CHARACTERS`, 128). Joining no longer adds to it.
- **Everyone else** is a player whose Ooga exists while they are here. It is named by their GitHub login in lower case.
  Its default look is hashed from that name, and a published one is fetched by the pages that meet it.
  They are in no Contributing Oogas list and have no bed, cave or clanker at work: those mean contributing.
- **Contributing turns a player into crew.** Once Oogatron counts a commit of theirs in an OogaBoogaX repository
  (`contributorRows`; issues and comments alone do not), the job that follows each merge into `rock`
  (`scripts/sync-characters.mjs`) gives them a place in the cast, which the next deploy brings to the island. From then on any activity there counts: they clank within an hour of
  it, chill for a day, sleep for 30 and are away after that, here or not, as everyone in the cast does. Their
  published look comes with them. The cast holds 128; past it, a newer contributor stays a player.
- **Ooga Chat** keeps its own rule: speaking there by a GitHub account alone still takes a contributor
  (`chat-capability.js`).

An account is decided by `accountDecision` (`worker/src/open-joining.js`): the cast's owner, else a contributor Oogatron
vouches for, else open joining. Known automated accounts cannot receive an Ooga by any of these paths. An Oogatron outage cannot stop a newcomer. Display names are free
to match; only the GitHub login tells two accounts apart. Every Ooga in the cast is named for its owner's login
too (`scripts/character-rename.mjs` follows a rename), so a clash needs an owner who renamed their GitHub account and a
stranger who then took the old login before the cast followed. That stranger gets no Ooga until it has
(`?signin=name-taken`), since the island would take the two for one.

## What grows with the players, and what does not

| | Cost |
|---|---|
| The page | Nothing. It ships the cast alone. |
| `GET /api/characters/published` | The cast's rows alone, at the edge for 30 s. |
| `GET /api/characters/published?handles=a,b` | What a page asks for the players it meets, one request for those of a moment, 40 handles at most, one indexed read. |
| A character's file | In R2 (`CHARACTERS`) by its digest, a year in browsers and a day at the edge. D1 keeps the row. A replaced file is deleted. |
| A page's memory | The players met, with those gone forgotten past 96 (`character-live.js` `MET_KEEP`). |
| GitHub's limit (5,000 requests an hour on one token) | One request a sign-in, then free conditional reads. Once GitHub says the limit is spent, nothing asks again until it lifts. |
| `GET /api/profiles/sayings` | The cast's alone. |

## Limits

| Limit | Value | Where |
|---|---|---|
| Sign-in attempts | 10 a minute an address | `AUTH_LIMITER` |
| Revisions published | 20 a UTC day an account; the newest is read the day after | `PUBLISH_PER_DAY` |
| Detail of a character outside the cast | 40,000 vertices, 30,000 faces drawn (a mesh used twice counts twice, each node at the heaviest mesh it can show: its poses, colourway twin, heads, weapons), 1 MiB | `characterBaked.JOIN_LIMITS` |
| How far any published character reaches from its root | 12 units, every scale counted, each part at the largest scale and heaviest mesh the page can give it, a pet at the 150% the wardrobe allows, with its jetpack, and the stock rifle where the page swaps it in; turns are restored at unit length (the cast's reach 3.2 at most) | `characterBaked.LIMITS.extent` |
| What places a part (grip, sling, hip, a hanging charm's drop) | 3 units, a laid charm 0.5 | `characterBaked.LIMITS.measure`, `drop` |
| Its name | The account's login; the file may name no other | `checkCharacter` |
| Public character reads the edge does not hold | 120 a minute an address | `CHARACTER_READ_LIMITER` |
| Reports | 20 a day a player, one kept for each Ooga | `REPORTS_PER_DAY` |

There is no account age limit and no daily cap on joining, on purpose: many players make their GitHub account to play.

## Moderation

Nobody approves a character first, so what the validator cannot judge is handled after. A player's profile has **Report
this player**, for a character or for abuse in chat or voice (only the reason chosen is kept, nothing that was said). For Team Ooga Booga (the `TEAM_IDS` secret) it also has **Remove character**, which takes the character off
every page and publishes no more of it (they play on as a default Ooga, or, for an Ooga in the cast, as the island's own
copy of it, which only a change to the island takes out), and **Ban account**, which puts them out at
once and refuses their next sign-in. A report alone hides nothing. A removal outlives a deleted account.

The rest is `/api/characters/moderation` (`worker/src/character-moderation.js`). From the browser console on the island,
signed in as a team member:

```js
const moderate = (body) => fetch("/api/characters/moderation", body && { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
await moderate();                                           // what is paused, what is reported, who is blocked
await moderate({ action: "pause", what: "joining" });       // no new accounts; everyone who has joined still plays
await moderate({ action: "pause", what: "publishing" });    // no new characters or changes
await moderate({ action: "resume", what: "joining" });
await moderate({ action: "unblock", handle: "someone" });   // also: block, ban, unban, dismiss (their reports)
```

## Turning it on

1. Make the buckets once, private, before the first deploy that names them (a deploy fails without): from `worker/`,
   `npx wrangler r2 bucket create oogaboogaland-production-characters`. Staging's, `oogaboogaland-staging-characters`,
   has existed since November with a few old files nothing reads; it is used as it is. Characters already in D1 stay there and are
   served from there until their next revision.
2. Deploy staging (migrations `0028_open_joining.sql` and `0029_match_ooga_names.sql`). Sign in with an account that has never contributed, publish a
   repository for it, and meet it from a second account.
3. Production: set `OPEN_JOINING` to `"1"` and deploy.
4. Set the repository variable `CHARACTER_OPEN_JOINING` to `true` to turn away joining
   files. New custom designs always come from personal repositories. The
   [grandfathered cast](character-bundles.md#which-designs-can-be-hosted-here) can still
   use bundles. Later generated defaults do not extend that exception.

To go back, set `OPEN_JOINING` to `"0"`: newcomers' sessions read as signed out, and nothing of theirs is deleted.

## A full island

One Durable Object holds the island and takes 32 players at once (`MAX_PLAYERS`). The next is told it is full, can look
around alone, and joins by itself within about 20 s of somebody leaving (`net.js` `FULL_MS`).

The maintainer's decision of 2026-11-15 is one plaza shared by everyone, 150 at once, and not several islands side by
side. The room's own work allows it: 150 players all walking took about 5% of a processor core in the plaza and 24% in
the Ember Den, where every listener has a snapshot of its own, sending each page some 50 KB and 22 KB a second (the Room class run in Node on a
laptop against stand-in sockets, 2026-12-17, so without the network's own cost). Before `MAX_PLAYERS` is raised:

- **The page.** Nobody has measured a browser drawing 150 players, a phone above all. The NPC crowd has to thin as
  players arrive, and names, bubbles and far players need less detail.
- **Voice.** Each listener should hear at most 12 voices, the nearest, with links, seated circles and the stage first.
- **Movement in the plaza.** It should go by distance as the Ember Den's does (`TIERED_GROUPS`).
- **A load test on staging** with real connections, a step at a time.

Draft pull request #645 plans the larger re-architecture and has work of its own under way.
