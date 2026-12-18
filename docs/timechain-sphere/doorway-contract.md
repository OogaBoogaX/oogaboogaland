# Timechain Sphere doorway contract

The shared doorway for [issue #235](https://github.com/OogaBoogaX/oogaboogaland/issues/235), implemented by `src/js/net.js`, `src/js/timechain-gate.js`, `worker/src/room.js` and `worker/src/protocol.js`. Older Workers that do not advertise the capability keep the local fallback.

## What it is for

The Sphere has one doorway on the island (zone `sphere`) and its rooms behind it (zones `sphere-0` … `sphere-9`; 9 has no room yet). Signed-in players share it, so its short crossing is serialized and shown: an outside observer sees the doors part and the traveler walk into the dim passage and out of sight behind its curtain, and the doors close again. Only the crossing is serialized, never keypad use or loading: a page asks for the doorway only once its room is prepared (code loaded, picture taken), from the waiting spot square to the doors. The reservation coordinates presentation; the room does not simulate anyone's walk.

Signed-out (solo) visits never send any of this: their crossings are local and invisible to everyone else.

## Capability

In numbered staging with `DESTINATION_ADMISSION=1` and `DESTINATION_SPHERE=1`,
the exterior and all ten rooms share one `timechain-sphere` Room. The socket moves
on entering the exterior. A scene's intermediate `none` keeps that socket, so an accepted
pass reaches the admission check. No PIN or pass goes to another Room. An upgrade
to this venue always starts at the exterior unless resuming an existing occupant.
Shared entry waits for this specific Room's welcome. If it is full or unavailable,
the keypad remains usable for cancellation. The usual local grace fallback cannot
start an inbound shared crossing. The server checks a queued pass again at grant,
at the start of the walk and on entry to the numbered zone.

When numbered staging has no shared Sphere authority, `welcome.privateDoorClosed`
closes shared Conference Room entry. The keypad reports this before asking for a PIN.
The server advertises a lock to older clients and rejects PINs, grants and direct zone entry
even if a home held a pass. A waking home retires old private occupants and inbound reservations.
Signed-out visits, hosted copies and the other nine room numbers keep their existing rules.

`welcome` carries `features: ["door", …]` when the room speaks this contract. The page keeps it as `net.state.doorway`; every send below returns `false` and sends nothing without it, and a socket's close clears it.

When a page enters a matching zone, and when a hibernated room wakes, the room replays any live `transit` so that page opens its doors too.

## Messages

Client → room (each under `MESSAGE_MAX`):

| Message | When |
|---|---|
| `{ t: "door", op: "ask", dir: "in" \| "out", room: 0…9 }` | Prepared and standing at the source-side waiting point: outside on the bridge for `in`, hidden behind the passage's curtain (already in zone `sphere`, with a valid pose there) for `out`. |
| `{ t: "door", op: "go", cycle }` | A `grant` arrived and the page rechecked that it is still ready and still where it asked from; the walk starts now. |
| `{ t: "door", op: "done", cycle }` | The traveler is through: behind the curtain at the scene handoff (`in`), or clear of the threshold on the bridge (`out`). |
| `{ t: "door", op: "cancel" }` | Withdraws a pending ask or gives back a grant not yet used (Cancel, a failed recheck, a stale tab). |
| `{ t: "door", op: "pass", door: "sphere-<id>", dir }` | Announces a walk through a room's own doors (arriving in it, or leaving it), so others in that room see them open. Not reserved. |

Room → client:

| Message | Meaning |
|---|---|
| `{ t: "door", op: "wait", ahead? }` | Busy; the request is queued. The page shows "Door in use · waiting" and keeps Cancel. |
| `{ t: "door", op: "grant", cycle, exp }` | The doorway is this page's until `exp` (room clock, ms) if it sends `go` first. |
| `{ t: "door", op: "started", cycle, exp }` | `go` was accepted. This new `exp` bounds the complete crossing; only now does the page open the doors and walk. |
| `{ t: "door", op: "denied", reason }` | Refused (for example, a second pending request). |
| `{ t: "transit", cycle, actor, door, dir, at, exp }` | A crossing started (`go`) or a room door was passed (`pass`): `actor` is the player id, `door` is `sphere` or `sphere-<id>`, `at`/`exp` are room-clock ms. Sent to every page in the doorway's zone (`sphere`) or in that room's zone. The traveler's own page ignores it. |
| `{ t: "transit-end", cycle }` | The crossing finished (`done`), was cancelled, expired, or its traveler disconnected. |

`cycle` is an opaque id of 1–64 characters from `[A-Za-z0-9_-]`, issued by the room.

## Locking a room

A signed-in player inside the Conference Room (room 0, the only room with a lock) can lock it with a 4-digit PIN from the keypad beside its doors; the room refuses `lock`, `unlock` and `try` for any other room. `welcome` lists `room-lock-v1` in `features` and the rooms already locked in `locks`.

| Message | When |
|---|---|
| `{ t: "door", op: "lock", room, pin }` | From inside that room: lock it. Refused if it is already locked. |
| `{ t: "door", op: "unlock", room }` | From inside that room: open it. Anyone inside may. |
| `{ t: "door", op: "try", room, pin }` | From the doorway's zone: the PIN for a locked room. |
| `{ t: "door", op: "lock-result", action, room, ok, reason }` | The answer to any of those, to the sender alone; `reason` is `wrong`, `wait`, `wrong-room`, `not-at-door` or `already-locked`. |
| `{ t: "door", op: "locks", rooms }` | Which rooms are locked now, to every page, whenever that changes. |
| `{ t: "door", op: "room-pin", room, pin }` | A locked room's PIN, to each player inside it as it is locked and to each who walks in while it is. The page shows it on the inside keypad while it is in use and forgets it on leaving the room. |

The room enforces it, not the page. A locked room refuses `ask` with `dir: "in"` and the `zone` message for its name (`denied`, reason `locked`) unless the player holds a pass: a right PIN gives one for a minute, spent on walking in, and a socket dropped inside gives one so a reconnect can come back. Leaving by the door needs the PIN to return. Five wrong tries make a player wait a minute; the tally is the player's, so a reconnect or the room's hibernation does not start it again. The PIN reaches only the players inside that room, is kept only while the room is locked and in the occupants' socket attachments, so hibernation keeps it, and the room opens by itself when its last occupant goes.

On the island a locked room's number wears a padlock. Pressing it scrolls `ENTER 4-DIGIT PIN` in the window until a digit is typed; a right PIN crosses as Enter would, and a wrong one says so and goes back to choosing with no room selected. A solo copy has nothing to lock.

## Rules the room keeps

- One pending request per socket; a second `ask` while one is pending is `denied`. Requests from signed-out or bodiless sockets are ignored.
- Serve requests in order, one crossing of the shared doorway (`door: "sphere"`) at a time, whichever its direction. A grant that is not followed by `go` within a few seconds lapses and the next request is served.
- A started crossing ends at `done`, `cancel`, body loss, the traveler's disconnect or leaving `sphere`, or its independent crossing `exp`; each sends `transit-end`. A request also drops when its socket closes or is replaced.
- The earliest grant, crossing or room-pass expiry shares the Durable Object alarm with the ordinary minute sweep. A short door alarm expires only door state, so it does not turn account and stale checks into a high-frequency poll. No idle timer keeps the room awake.
- Door queue, active lease and room passes live in hibernatable socket attachments. A wake reconstructs one active exterior lease, its FIFO and all unexpired exact-room passes, then replays matching transits.
- `pass` needs no reservation; the room accepts it only from a bodied player already in that exact room and relays it only there.
- Every operation is rate limited and every queue is bounded by the room's player limit.

## What the page does with it (`timechain-gate.js`)

- Space beside the keypad (or a click on one of its buttons) glides the view into the Ooga's own first person as the Ooga turns to face the physical keypad; nothing loads. Back or Escape glides the view back to the camera the player had.
- Enter on the keypad needs a resolved account (`net.state.resolved`). Signed in, the visit is shared; signed out, solo; unresolved, pressing the selected room retries (`net.recheck`), Enter continues solo, Back returns to room choice and the client never guesses.
- Preparation starts only at Enter and happens before any `ask`, while the Ooga turns to the doors' seam: the room's deferred code, then the room built and painted a slice a frame (`timechain-interior.js` `prepare`), then one picture of it from its handover point and one of the island's passage for the way back. It is bounded at 15 s; a room slower than usual sets the sphere's heartbeat going on the doors. Back cancels it and returns to the keypad with the room still chosen; a failure does the same.
- With `state.doorway`, a shared crossing asks and waits facing the doors; without it (or with no live socket for 6 s), it crosses locally. A lost socket while waiting falls back to the keypad. A grant first receives a server `started` acknowledgement and a fresh crossing deadline; a denial or lapsed grant never opens the doors locally.
- The plug across the doorway (`timechain-models.js`) is lifted only for this page's own guided walk, so nobody tailgates through doors another player opened.
- The walk goes through the doorway onto the passage's axis, and the room's scene takes over without a fade a step past the doors (out of sight from the bridge), from the same eye: the zone goes to `none` there and to the room's once its Ooga stands in it.
- The no-fade return applies when the hub is kept. Under the release policy the way out uses the ordinary fade while the island is rebuilt, then resumes the same guided walk; `timechain doorway release` covers that exception. An instant transition keeps the left scene playing during preparation and holds its last frame during construction; it is not a promise that loading takes no time.
- On the way out the room hands over in its vestibule; the hub enters with the Ooga in the passage in front of the curtain, behind the shut doors, in zone `sphere`, waits a beat, asks for `out` when shared, then walks onto the bridge and sends `done` once the doors can close. The island's ordinary camera returns only after they have.

## From one room into another

The Genesis Museum (room 8) has a way of its own into the Mining Museum (room 2), a portal a visitor opens by a puzzle that is per viewer and local to the page. It adds nothing to this contract: the island's shared doorway is not crossed, so nothing is asked, granted or reserved; the page leaves room 8's zone and, once room 2 stands, sends the ordinary `zone` message for `sphere-2`, which the room checks as it checks any other (a locked room refuses it; only room 0 locks). A solo visit sends nothing, as ever. The room entered plays its ordinary guided arrival, and announces it with the ordinary `pass`.

## Zones, presence and voice

`sphere-0` … `sphere-9` match `ZONE_NAME`, have no dot, and are ten separate voice groups, apart from each other and from `sphere`. The page sends the destination body and bounded pose before its zone, and filters remote players by exact zone. A solo visit publishes `none` with no body for its whole length. The Worker rechecks voice eligibility after each asynchronous SFU pull and closes any track whose socket, body, zone, receiving session or publication changed while that call was in flight.
