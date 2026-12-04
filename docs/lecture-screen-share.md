# Lecture Hall screen share

The approved first step of #719 (w-s-bitcoin, 2026-11-29): a bounded prototype that lets one approved presenter show a
browser tab or window on the Lecture Hall's dome (Timechain Sphere room 1, zone `sphere-1`). Drawing tools, museum
exhibit presentations and the Ooga Chat venue of #952 are later, separately scoped work.

## What a visitor sees

- **A presenter** (an account the maintainer lists) standing in the hall sees **Present** in the room's banner. Pressing
  it opens the browser's own capture prompt; nothing is shared until the presenter picks a tab or window there. The dome's
  slide, the big screen facing the seats, then shows that tab or window, fitted to the slide with a LIVE tag, and the
  caption under it says who is presenting. **Stop presenting** (or the browser's own Stop sharing bar) ends it.
- **Everyone else in the hall** sees the same picture on the slide. A tap or click on the slide or its caption opens it
  close up at the share's own size (up to 1920 pixels wide), the same board dialog the lecture's screens use, which is the
  enlarged view on a phone.
- **A moderator** standing in the hall sees **Stop share** while someone else presents, or is on the way to (a share
  started but not yet live), which ends that share for everyone. The presenter it stopped may not present again in that
  room for a minute (`SHARE_HOLD_MS`, kept in the Room's memory only); taking them off `LECTURE_PRESENTER_IDS` is the
  lasting control.
- **A presenter's own tab** is usually hidden while they share another one. While a page presents, the island's
  hidden-tab rule (a tab hidden five minutes leaves the room and voice) waits; it starts over once they stop.
- A lecture playing on a page when a share starts is paused, and no lecture can be started or resumed while it runs;
  when the share ends the lecture's own slide and caption come back and the lecture plays on from where it was. The board, the outline and the block ribbon stay the lecture's
  throughout.
- Voice is unchanged and runs beside the share: the presenter speaks through island voice as anyone in the hall does.
  When the presenter's browser shares the tab's sound (Chromium-based browsers offer this for tabs), viewers hear it too.

## How it works

`src/js/lecture-share.js` (the page) and `worker/src/room-share.js` (the island Room) follow voice's pattern
(`docs/net-inventory.md`, Voice): media goes from the page to the environment's Realtime SFU app and back, never through
the Room, and the Room alone holds the SFU secret and decides who may publish and pull.

| Step | Page → Worker | Room |
|---|---|---|
| Present | `POST /api/voice/share-start` | presenter listed, standing in a share room, nobody else presenting there: a new SFU session, the room's one slot taken |
| Publish | `share-publish { sdp, video, audio? }` | the page's offer to the SFU with local tracks `screen` (and `screen-audio`) |
| Live | `share-live` | the connection is up: every page in the room hears `{ t: "share", id, name, gen, audio, may }` |
| View | `share-view { gen }` | a page in the same room, not the presenter: a receive session of its own, pulling that presenter's tracks by the Room's reference |
| Answer | `share-answer { sdp }` | the viewer's answer to the SFU's offer (`renegotiate`) |
| Stop | `share-stop { id? }` | the presenter's own, or a listed moderator in the room stopping `id`'s |
| Leave | `share-leave` | the viewer's receive session closed |

The routes are the voice routes' own (`handleVoice` in `worker/src/index.js`): same-origin, signed in, the room
connection's `x-room-token`, `VOICE_LIMITER`, the 256 KiB body cap. `share-stop` and `share-leave` are cleanup calls,
like `leave`, and need no fresh character grant. A share never touches anyone's voice sessions.

A share ends, its sessions closed through the Room's voice cleanup queue (`queueClose`), when:

- its presenter presses Stop presenting or the browser's Stop sharing;
- a moderator in the room stops it (`ended: "moderator"`);
- the presenter walks out of the room (`left`);
- the presenter's socket is lost, which holds the record (`disconnected`), or the presenter leaves the island or is
  evicted (`left`, `revoked`);
- or, after a deploy that changed the lists, the woken Room finds the presenter no longer listed (`revoked`).

A viewer's receive session closes when it leaves the room, loses its socket or the share ends. Presenter and viewer
sessions ride the players' socket attachments, so a hibernating Room keeps them; nothing else is stored.

## Configuration for the maintainers

Nothing here was deployed and no Cloudflare resource was created or changed. To try it on staging:

| Setting | Where | Meaning |
|---|---|---|
| `LECTURE_PRESENTER_IDS` | Worker var (like `STUDIO_HOST_IDS`) | comma-separated numeric GitHub ids that may present. Missing, empty or malformed: nobody, and Present never shows |
| `LECTURE_MODERATOR_IDS` | Worker var | comma-separated numeric GitHub ids that may stop anyone's share in the room. Missing, empty or malformed: nobody |
| `REALTIME_APP_ID`, `REALTIME_SECRET` | already set for voice | the same SFU app carries the share; without it every share call answers 503 |

`--var LECTURE_PRESENTER_IDS:<id>` on `wrangler dev`, or the dashboard's variables, sets them; a change takes effect on
the next deploy. Rooms opt in through `SHARE_ZONES` in `room-share.js` (`sphere-1` alone today).

## Bandwidth and limits

- The presenter's page asks for at most 1920×1080 at 15 frames a second, marks the track as `detail` (text over motion),
  caps the encoder at 2.5 Mbit/s and prefers keeping resolution when bandwidth is short.
- These caps are the presenter's page's own; the Room cannot enforce them on the media, which is acceptable for an
  account the maintainer lists. Likewise each `share-view` opens a fresh receive session and closes the last, bounded
  only by `VOICE_LIMITER` (120 calls a minute per player, shared with voice); the page asks once a share.
- The SFU forwards one copy a viewer: a full room of 32 is up to about 80 Mbit/s out of the SFU at the cap, and one
  upload from the presenter. Each viewer downloads one stream. This has not been measured on the real SFU.
- Each page copies the share onto the dome's slide six times a second, and onto its close-up twelve times a second while
  that is open, so a phone uploads one 2048-wide texture six times a second during a share.
- The share pages use the STUN server only. The optional TURN relay (`/api/voice/ice`) is not requested, so a viewer
  behind a network that needs TURN gets no picture; that would reuse voice's relay in a follow-up.

## Validation and what is outstanding

See the PR for the exact runs. In short: the Room's rules are checked in `worker/test/lecture-share.test.mjs` against a
fake SFU; the two pages were driven together in one headless Chrome on Linux (a desktop presenter, a 390×844 touch viewer)
against the real `room-share.js` with a WebRTC relay standing in for the SFU, the capture itself stubbed with a canvas
stream so no real screen or desktop portal was asked. Not yet validated: a real browser capture prompt and tab or window
capture, the real Cloudflare SFU and Worker on staging, Firefox and Safari presenters, iOS Safari and Android Chrome
viewers on real devices, tab-sound capture, TURN-only networks, a full room's bandwidth and phone frame rate.
