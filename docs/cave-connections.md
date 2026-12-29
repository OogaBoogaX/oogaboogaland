# Connecting caves and independent lands

Connection contract for [#85](https://github.com/OogaBoogaX/oogaboogaland/issues/85).
Map in ₿IFRÖST lists the integrated worlds through its windows (Other lands) and the
independent sites; the island's Map links each project cave's repository. `/bifrost` opens the chamber directly; the portable
page uses `#/bifrost`. The first external entry reuses the EntropyLab site already
linked from the lab display.

The default is reversible: a source-controlled directory, separate-site travel
without player-state transfer, and no new cave geometry or displaced mirrors.
Use the [submission template](templates/cave-connection.md) to add a land. This
connection layer does not implement cross-site SSO, shared voice or an economy.

## Two kinds of connection

| Kind | Runs where | Trust and loading |
|---|---|---|
| Integrated scene | Inside OBL's page, through `BL.scenes` | Reviewed OBL code, with access to the page's shared systems. Hosted builds can defer its same-origin code until needed. |
| Independent land | Its own HTTPS site, reached by an explicit link | Separate document and origin, its own renderer, saves, permissions and services. No executable code is imported into OBL. |

Use an independent land for a separately maintained repository that must be able
to change without changing mainland behavior. Use an integrated scene only when
the maintainers want to own and review that code as part of OBL. A separate Git
repository, an IIFE, or a deferred script is not a security boundary.

Today DSB is an integrated scene. `deferred.js` downloads same-origin scripts and
runs them in OBL's realm. `scene-deferred.js` registers shells for several other
scenes. These reduce initial loading; they do not sandbox a contributor's code.
Do not migrate existing scenes as a side effect of adding this connection layer.

**What counts as an independent land:** a place in the Ooga Booga Land world
that runs on its own site. The visitor arrives somewhere to be and to explore,
drawn by the land's own renderer, with things to do there. It is built for
visitors arriving from OBL, not adapted from a project's existing website.

The registry is not a list of outbound links. A project home page,
documentation, a welcome or landing page, a dashboard, or a download or donation
page is out of scope, however well it follows the link rules below. So is a page
whose main job is to send the visitor on to one of those. A repository that wants
a presence without building a land has other homes: a totem on Merge Rock
(`src/js/repo-island-data.js`) or a sign's repository link.

The EntropyLab entry is Team Ooga Booga's own project site, kept from the lab
display's existing link. It is not a precedent for third-party listings.

## Proposing a land

₿IFRÖST is a curated collection of worlds. What makes yours worth a journey
of its own? It might teach Bitcoin, AI or open-source contribution, or offer
an exceptional place to gather, experience art or play together. A small
world with a clear purpose can qualify. A game needs a reason to have its
own world. Unrelated minigames and promotional displays do not qualify.

Build and play-test as much as you like in your own repository, including
the full crossing [in a local fork of OBL](../CONTRIBUTING.md#build-in-your-own-fork).
You can bring an idea early or show a finished unofficial demo. Keep
experiments independent of live OBL services unless explicitly authorized.

### Concept

Open a proposal issue describing who the land serves, what visitors do,
why it needs its own world and who will maintain it. Make one of these cases.

- **Meaningful contributions to OBL.** Link work beyond this land that helped
  the community, such as fixes, design, art, documentation or testing. Explain
  what you did and how you followed through.
- **An exceptional concept.** Anyone can take this route, including a first-time
  contributor. Walk us through a visit, what ties the experience together,
  what makes it distinct and how you will deliver and care for it.

There is no PR quota or team membership requirement. A maintainer's written
agreement on the concept means the land can move to release review. It
reserves no space on the Map or in the chamber.

### Finished land and Map listing

Both routes have the same standard. Link the [release details](templates/cave-connection.md#project-and-playable-release)
and playable release on the issue so a maintainer can check the following.

- **Lasting value.** What will visitors come back for, or take away from
  a single visit? A self-contained journey with a memorable ending can
  qualify without repeat visits or endless new content.
- **Playable design.** The activities form a coherent whole. Visitors can
  arrive, find their way, play and return on desktop and phone. Review the
  actual release for accessibility and performance.
- **Stewardship.** A named operator looks after the source and releases,
  responds to bugs and has a plan to keep the land working.
- **Connection and trust.** Check that the source matches the release and
  the services, data practices and navigation meet this contract. Disclose outbound
  links and follow the rules on [rights](../CONTRIBUTING.md#rights-to-what-you-submit)
  and [promotion](../CONTRIBUTING.md#promotion). Remove promotional placements
  unless a maintainer explicitly allows an exception.

Wait for a maintainer's written **Map listing** approval on the issue before
submitting even a draft OBL PR. The first submission covers only the Map
entry. A physical portal needs a [later decision](#1-placement-and-discovery).
Existing integrated worlds and links keep their current status.

**Independent-land contract:** ordinary same-tab navigation with
no player-state transfer. This avoids running two active worlds by default and
needs neither an iframe nor a cross-origin message protocol. It gives up seamless
avatar/voice continuity. If that continuity is required, agree a separate,
server-authorized handoff before submitting a change to shared OBL.

## 1. Placement and discovery

A new repository does not automatically consume a mainland cave. Entrance
allocation is an OBL-maintained map, not a formula based on a repository name,
creation date or GitHub activity. Existing identifiers and positions remain stable.

Current physical entries, from `src/js/caves.js` and `bifrost-models.js`:

| Entry | Current use |
|---|---|
| `c11`, 11 o'clock | EntropyLab; integrated hub work site |
| `c10`, 10 o'clock | B.C.A.; a room within the hub |
| `c9`, 9 o'clock | Dark, without a scene or repository; not reserved by the directory |
| `c730`, 7.25 o'clock; `c5`, 4.75 o'clock | Headquarters |
| `c1`, 1 o'clock | OBL's Matrix mirror cave |
| `c2`, 2 o'clock | Lightning Factory; Lightning Foundry and Banana Pay Server |
| `c3`, 3 o'clock | Ooga Arcade; its repository link does not make it an NPC work site |
| ₿IFRÖST `keep`, `dsb`, `poker` windows | Integrated Valhodl, DSB Land and The Ember Den |
| Other ₿IFRÖST windows | Linked mirrors take walkers to the next mirror in the chamber until a world opens there |

Independent lands appear under **Independent sites** in ₿IFRÖST's Map. Each
listing shows its name and hostname or status. Selecting it shows a description,
a **Source** link and, for an open land, a **Visit** action. Listing an external
site never fetches its code or builds a remote preview.

**Physical portals are optional.** Once a listed land has shown lasting value,
open a separate proposal. Show sustained quality, responsive maintenance and
what visitors appreciate, using examples such as feedback and resolved
problems. Explain what a physical entrance adds to the journey beyond the Map.
There is no minimum waiting period or traffic target. Do not add tracking.

A maintainer must approve the portal and review its footprint and approach
before an OBL PR. Propose a parent area and slot. Maintainers assign the
stable slot ID, position, facing and safe return point.
Check walking clearance, existing NPC work lanes, camera visibility and both
renderers. Never move another entrance or replace a mirror automatically. If no
slot is agreed, use the Map listing without reserving a physical slot.

Keep repository identity separate from scenery: `caves.js`'s `repo` participates
in NPC work-site logic, while `link` is only a sign's repository link. Adding an
external listing must not silently create or reassign contributor work.

## 2. Repository and release template

Copy [the connection template](templates/cave-connection.md) into the land's
repository. It supplies a minimal standalone page, a metadata record and the
review checklist. That page is only a starting point for the link boundary; it
is not a land to submit. The land owns its source, build/run instructions, license,
service inventory, storage/retention policy and release evidence. OBL owns the
reviewed directory entry and mainland entrance, if one is approved.

Record source/release review in the connection PR, separately from the runtime
link. The existing EntropyLab entry reuses a current link, not a newly audited
release. The operator can update the independent site. A listing does not
certify its code.

### Keeping a listing

The review standard continues after launch. Tell maintainers on the issue
about material changes to purpose, services, privacy or promotion. Changes
of owner or destination origin require fresh OBL review.
Maintainers can revisit the listing or portal if the land changes direction,
adds unapproved promotion, compromises privacy, breaks the connection contract
or falls out of maintenance. Record the reason and what would address it.
Use the existing [unavailable or retired statuses](#4-what-obl-stores) to
disable travel when needed.

### Integrated scenes

An integrated scene follows [Adding things](adding-things.md) and **Scenes and the
director** in [AGENTS.md](../AGENTS.md). Keep a new scene WIP until approved. Use
the existing `prepare`/`enter`/`leave` contract, same-origin deferred groups and
bounded scene resources. Do not import a remote script or relax CSP to make a
separate repository look like a plugin.

### Live data

Integrated scenes [reuse OBL's live feeds](../CONTRIBUTING.md#reuse-live-data).
An independent land runs on a separate page and manages its own connections.
Share each feed across that land. For example, a train and a street sign
that react to new blocks should use the same connection. A Map listing or
portal must add no requests, sockets or background polling in OBL for the
destination's data. No live feed crosses the navigation boundary.

## 3. Data permitted across the boundary

The first contract transfers **no application payload**. OBL uses only an
approved static destination URL. It does not append its current query, fragment,
identity, pose, or saved game state. The land's return link is also a reviewed
literal URL, not a visitor-supplied `returnTo` value.

| Data | Rule |
|---|---|
| Public project name, repository, description and destination | Reviewed metadata, kept in OBL's source; copied locally for signs/directory, not fetched from arbitrary manifests at runtime |
| OBL account, GitHub login, avatar/look, presence and poses | Not transferred; a land that needs accounts provides its own sign-in |
| Chat, private messages, voice/audio, microphone access | Not transferred or inherited; ask separately on the destination if needed |
| Session cookies/tokens, SFU/TURN credentials, OAuth data | Never passed in URLs, messages, storage copies or scripts |
| Inventory, tickets, donations, balances, achievements | Remain with their current authority; no cross-world rewards or writes |
| Browser/device preferences | Not copied; the land can independently honor standard browser preferences |

A normal navigation still contacts the destination, exposing the connection's IP
address and ordinary browser request metadata. The UI must name the external
hostname. Use `referrerpolicy="no-referrer"`; if the visitor opens a new tab, use
`rel="noopener noreferrer"`. Do not claim navigation is anonymous. Do not
prefetch remote HTML, scripts, pictures or connection manifests just because a
visitor walks near the entrance.

Do not accept `postMessage`, a URL parameter or a GitHub handle as proof of OBL
identity. Cross-origin authentication, shared economies, voice, or remote world
state would need a new threat model and an explicit protocol, server validation,
limits and deletion rules. They are outside this zero-payload contract.

## 4. What OBL stores

`src/js/cave-directory.js` owns a schema-1 registry, capped at 64 external entries.
Each entry has exactly `id`, `name`, `description`, `repository`, `url` and `status`.
The repository names its public owner; placement is ₿IFRÖST's Map, keyed by the
stable ID. No per-visitor record, visit history, database or poll is added.

`npm run build` evaluates the registry's validator before producing the page.
It rejects unknown schemas/fields, duplicate IDs, oversized/control-character
labels, invalid repository names, noncanonical URLs, non-HTTPS schemes,
credentials, custom ports and query/fragment payloads. The validated registry is
frozen. The template gives the exact shape and limits. Text is rendered through
`textContent`, never as HTML. No external manifest is discovered or executed.

Statuses are **open**, **unavailable** and **retired**. The last two keep the
listing and source link, but omit its travel action. Do not reuse a retired ID
for a different operator. These are reviewed statuses, not claims that an
unpolled remote site is currently healthy. Keep unapproved proposals out of
shared OBL's runtime registry. A physical entrance later needs its own
reviewed assignment.

## 5. Addresses, navigation and return

- An independent land's canonical entry is its approved absolute HTTPS URL.
  Its own deep links use paths below that origin, for example
  `https://example.invalid/observatory/`. That hostname is a placeholder, never
  a destination to publish. Direct entry, reload and internal Back/Forward must
  work without first visiting OBL.
- A connection ID is an OBL catalogue key, not a new mainland route. This
  implementation adds no `/worlds/<id>` or redirect endpoint. `/bifrost` is the
  ordinary scene route to the chamber whose Map lists them. If aliases are wanted
  later, design and test them in `routes.js`, the router and site generator.
- Existing OBL path routes and portable `#/<route>` routes remain unchanged.
  For example, `/entropylab` is the hub's lab view, not an external redirect.
- A new land follows the template and offers **Return to Ooga Booga Land**, using
  a literal approved route such as `https://oogabooga.land/`. The existing
  EntropyLab site is not changed by this PR; its Map listing tells visitors
  to use browser Back. A later physical-entry PR may choose a more specific
  existing route. Never concatenate the current location, an arbitrary return
  parameter or an untrusted manifest value into that link.
- Travel requires a deliberate accessible action, not automatic navigation on
  collision. Display the destination before activation. A cancel leaves the
  current Ooga and input state unchanged. Keep repository browsing separate
  from visiting the land; existing repository signs open GitHub in a new tab.
- For the default same-tab crossing, the old document must stop rendering,
  timers, voice and networking. Existing `director.js` destroys on non-persisted
  `pagehide`, closing voice, networking and scene resources. A browser-cached
  document is frozen by the browser and resumes through normal Back behavior.
  Map's listing adds no alternate renderer, timer, iframe or background bridge.
  Test real signed-in voice/device behavior separately from offline fixtures.
- Browser Back and the visible return link are both valid. Returning establishes
  a normal OBL visit and its own authentication; it does not import remote state
  or promise to restore the exact actor pose. Destination failure leaves the
  browser's Back available; OBL cannot reliably detect a cross-origin load failure.

## 6. Visual and functional ecosystem map

Map is the scalable map: the island's lists the project caves at their actual
mainland entrances, ₿IFRÖST's the integrated worlds and the independent lands,
and repository links are clearly marked as source rather than travel.
A listing and a physical sign must resolve the same reviewed record; do not keep
two competing destination URLs. A land may link to another land, but that does
not register the latter in OBL or give it OBL permissions.

Show **Integrated**, **External**, **Unavailable** or **Retired** in text. External
entries name their hostname and zero-transfer boundary. Keep keyboard focus,
touch targets, reduced motion and Canvas 2D fallbacks usable without a live 3D
preview. No remote page, renderer, scene graph or audio runs to draw the listing.

## 7. Adding and validating a connection

1. Follow [Proposing a land](#proposing-a-land). For release review, supply the
   [record](templates/cave-connection.md), real HTTPS destination, operator,
   source, network use and return link. The land owns its data and services.
2. Link the written Map approval and release review in the OBL draft PR.
   Add one reviewed row to `registry.entries` in
   `src/js/cave-directory.js`. No scene, character, terrain or NPC work-site change
   is necessary. Use the next free stable ID, not an index-based placement.
3. Run the build and syntax checks. Under an authorized test scope, run the unit
   lane and the focused ₿IFRÖST Map lands checks in `test/run.mjs` (desktop and
   emulated phone). They cover schema boundaries, held input, repeated opening,
   travel, navigation with an intercepted external fixture and Back.
4. Check the real site's direct entry/deep links, return, failure behavior and
   accessibility before publishing a new destination. The fixture is not a
   certificate of the live service. Review destination or ownership changes.
5. For an integrated scene or physical entrance, follow AGENTS.md's scene,
   route/card, lifecycle and renderer contracts and run its applicable checks.
   Do not confuse the zero-payload link contract with a sandboxed plugin API.

No external code, renderer or polling is added to OBL's per-frame work. The
small registry module loads with the page; Map builds its rows only when it opens
in ₿IFRÖST and drops them when it closes. The registry adds no network
requests while browsing. No measured FPS, real-phone, live voice or heap saving
is claimed. Current verification and remaining gates are recorded in the PR.

## 8. Drawing players' Oogas

A land need not draw OBL's characters at all. One that does (an integrated scene, or an
independent land reading the public published files) follows Body versions and lands in
[character-repos.md](character-repos.md), the same rule as every place on the island:

- **Declare** the body versions it draws (`oldest`, `newest`) and its two choices for a
  character outside them (`older`: `upgrade` or `default`; `newer`: `previous` or `default`).
  An integrated scene sets `bodies` on its scene object. For an independent land,
  include the declaration in the [release details](templates/cave-connection.md#project-and-playable-release).
  The planned declaration in `cave-connection.json` and its directory row needs
  schema support. Today's [schema 1](#4-what-obl-stores) rejects extra fields.
- **Resolve** every Ooga through the shared `resolve(shelf, land)` and draw what it returns.
  Never pick a revision, a fallback or a default look any other way, so a player looks the
  same in every land whose range is the same.
- **Keep up, or say so.** A land behind the island's newest body still works: players who
  have moved on show their previous Ooga there. A land that drops an old body version shows
  those players upgraded or as their default Ooga; announce it with the date, as the island
  does.
- **Tell the player** when it draws a fallback, as the island does.

Sources: [cave slots](../src/js/caves.js),
[₿IFRÖST windows](../src/js/bifrost-models.js),
[routes](../src/js/routes.js), [router](../src/js/router.js),
[deferred loading](../src/js/deferred.js),
[director lifecycle](../src/js/director.js), and
[authentication/presence](auth-and-presence.md).
