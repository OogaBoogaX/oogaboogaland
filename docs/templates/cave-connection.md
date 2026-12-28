# Cave connection submission template

Copy this into the independent land's repository. Start with the concept
questions for the issue. Complete the release details when the land is
playable. Follow the [connection contract](../cave-connections.md). OBL
does not discover or execute this file remotely.

A land is a place in the Ooga Booga Land world that a visitor explores, running
on its own site. A project website, landing page, dashboard, or download or
donation page is out of scope, and so is a page that mainly links on to one.

## Concept for the proposal issue

You may build and play-test the entire experience in your own fork. Use
local stand-ins for live OBL services unless authorized. Share an idea or
an unofficial demo. Both [proposal routes](../cave-connections.md#proposing-a-land)
lead to the same release review.

- Proposal issue and maintainer's concept decision when available:
- Meaningful OBL work beyond this land with links, or what makes the concept exceptional:
- Larger purpose, intended visitors and what they will learn or gain:
- What is distinct from existing lands, and why it merits its own place:
- Walk through a visit. What ties it together? Why return, or what stays with visitors after one trip?
- Who will maintain the land, respond to bugs and keep it working?
- Optional unofficial demo and play-test findings:

## Project and playable release

Link this record and the playable release on the issue for review. A yes
to the concept alone does not authorize a Map submission.

- Name and one-sentence description:
- What a visitor explores and does there (the place, not the project):
- Public repository and responsible GitHub account:
- License and source revision (full commit SHA):
- Production origin, entry URL and one representative deep link:
- Run/build instructions and deployment owner:
- Confirm the land runs on its own origin. For an integrated scene, follow
  the [separate scene rules](../cave-connections.md#two-kinds-of-connection).
- Desktop and phone play-through, accessibility and performance evidence:
- Outbound links, any promotional placements and explicit exceptions:
- Proposed existing OBL return route:
- If the land draws OBL players' Oogas, record [body versions](../character-repos.md#body-versions-and-lands)
  (`oldest`, `newest`) and the `older` and `newer` choices here. Keep the
  schema-1 registry entry below to its six supported fields.

## Minimal independent repository

```text
README.md                  Run/build, ownership, release and support instructions
LICENSE                    Applicable source and asset licenses
cave-connection.json        Public connection entry to submit in an OBL PR
public/index.html          Standalone entry; works without an OBL visit
public/style.css           Local styling
src/                       The land's own optional source and assets
```

No runtime or dependencies are required for the link boundary. A minimal
`public/index.html` starts with a reachable return link and no scripts:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'">
  <title>Example land</title>
  <link rel="stylesheet" href="./style.css">
</head>
<body>
  <main>
    <h1>Example land</h1>
    <p>This is an independent site. Your OBL account and game state are not imported.</p>
    <a href="https://oogabooga.land/" rel="noopener noreferrer"
       referrerpolicy="no-referrer">Return to Ooga Booga Land</a>
  </main>
</body>
</html>
```

A minimal `public/style.css`:

```css
body { margin: 0; font: 1rem/1.5 system-ui, sans-serif; background: #fff; color: #17251c; }
main { max-width: 42rem; margin: 0 auto; padding: 1.5rem; }
a { display: inline-block; padding: .75rem; color: #164e9a; }
a:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
```

Add the land's own runtime deliberately, with local assets and a narrowly scoped
content policy. Document new network destinations and permissions. This entry
page is only a navigation starter; it supplies no renderer, Ooga, SSO or voice,
and is not a land to submit until the place itself is built.
Use a separate origin with its own credentials and storage. Do not share OBL's
cookie scope, Worker bindings or service-worker control.

## Registry entry

```json
{
  "id": "example-land",
  "name": "Example land",
  "description": "A short public description.",
  "repository": "OWNER/REPOSITORY",
  "url": "https://example.invalid/",
  "status": "open"
}
```

Replace the placeholder hostname before submitting. After written Map approval,
add the approved object to `registry.entries` in `src/js/cave-directory.js`.
The enclosing registry already has `schema: 1`. This lists the land at the stable ID
without allocating a physical cave or changing NPC work. The field names must
match exactly. No remote manifest fetch or runtime registration call is needed.

The build accepts at most 64 entries. IDs have 1–48 lowercase letters/digits
separated by single hyphens; names 1–64 characters; descriptions 1–240; GitHub
`owner/repo` strings 1–140; and canonical HTTPS URLs at most 2048 characters.
No blank, padded or control-character text, duplicate IDs, extra fields,
credentials, custom ports or URL query/fragment payloads. Use the final canonical
URL, including its trailing slash when it is an origin root. Paths may deep-link
to the independent site's own places. Status is `open`, `unavailable` or
`retired`; the last two have no travel link. Unapproved proposals stay outside
shared OBL's registry. A live URL is not a code-release approval; record the
reviewed source revision, operator and evidence in the PR, not a fake revision
in the directory. Do not add visitor data, API keys or deployment secrets.

## Data and operation review

- List every network origin, purpose, data sent and activation condition:
- For [live data](../cave-connections.md#live-data), which features share each feed?
  Describe its endpoints, sockets, polling, retries and behaviour during outages.
- List local/server storage, retention and deletion behavior:
- Confirm no OBL identity, cookies, credentials, pose, inventory, chat or voice is imported:
- Explain sign-in, microphone or payment flows if the independent land has them:
- Describe page-hide disposal, back/forward-cache restoration and interrupted startup:
- How will you report material changes in purpose, services, privacy or promotion, and seek fresh review for owner or destination changes?
- How will you handle an unavailable or retired destination?

## Finished-land review

- [ ] The release delivers the proposed purpose and a coherent, explorable world on desktop and phone.
- [ ] The operator has disclosed outside links and removed all unapproved promotion.
- [ ] Repository, operator, release revision and destination match this record.
- [ ] Direct entry, deep link and reload work independently of OBL.
- [ ] The return link works without an opener, passed token or dynamic return URL.
- [ ] Navigation does not add OBL state to the destination URL or send a referrer.
- [ ] No remote code or live preview is fetched by OBL before an explicit visit.
- [ ] Browsing the Map adds no traffic for this land. Show that revisiting
  attractions leaves no duplicate sockets or polling loops on the land's own page.
- [ ] Keyboard, phone/touch, cancel, repeated activation, Back/Forward and failed loads are covered.
- [ ] Leaving stops the previous client's active work, voice and connections; cached restoration is checked.
- [ ] Measured boot/runtime cost and repeated-visit results are attached with revisions and conditions.
- [ ] Tests run are named; unrun, blocked or physical-device checks are listed separately.

## Map submission

Wait for a maintainer to approve the Map listing in writing on the issue
before opening even a draft OBL PR. Submit the Map entry only.

- [ ] The PR links the Map decision and release review, identifies the external boundary and names the fixed return link.
- [ ] The registry build/unit checks and focused directory browser checks pass.

Unresolved decisions and missing evidence:

## After listing

Follow the [ongoing requirements](../cave-connections.md#keeping-a-listing).
Maintainers can reconsider a listing if the land falls short.

Once a listed land has shown lasting value, you can make a
[separate physical portal proposal](../cave-connections.md#1-placement-and-discovery).
Include the following only for that proposal.

- Evidence of sustained quality, maintenance and community feedback:
- What a physical entrance adds beyond the Map:
- Proposed parent area, footprint, approach and safe return point:
- Link to the separate maintainer decision and placement review when available:

Approval of this template does not publish a site, enable a listing, accept a new
service agreement or authorize OBL account/state sharing.
