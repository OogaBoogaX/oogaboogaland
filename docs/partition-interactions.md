# Resolving an interaction across movement owners

This is the offline interaction pilot for [#1487](https://github.com/OogaBoogaX/oogaboogaland/issues/1487). Run `node --test worker/test/interaction-book.test.mjs` locally. The pilot uses synthetic identities, trusted simulation frames and in-memory SQLite. There is no public route or change to live duel health.

## Integrated local check

Run `npm run build:worker-data` in the delivery checkout, then `node scripts/partition-flow.mjs <movement-checkout> <delivery-checkout>` here. Supply trusted local roots of drafts #1495 and #1496. In a combined checkout omit both paths. This instantiates the actual private entrypoint, singleton directory and two movement owners with separate SQLite stores. The encounter book shares the directory's store. The local link passes packed bytes and the real acknowledgement between movement publisher and destination.

Two actors race for one prop. The winner changes owner while stationary. The old input is refused, the new owner restores the last accepted pose and the same action recovers the original receipt. Both actors leave and cleanup verifies that the seat and prop are free.

A second pair on different owners accepts a duel. The test uses the real movement envelope, aim-only parser,
terrain and duel Room adapters. It drops the hit reply after commit, discards the first transfer reply, then
replays the stale hit twice. Both sides recover the same single health change. A subsequent walk reaches
only the new movement owner. The fixture recreates the objects over in-memory SQLite, with direct calls
between simulated Rooms. Physical phones, live sockets, provider latency, concurrent failures and production
resource limits remain outside this check.

With the drafts combined, run `node scripts/partition-flow.mjs --combined` from the checkout root. This also uses #1492's roster directory, #1493's Inspector reader, #1497's voice coordinator and #1499's delivery planner. It requires an unchanged public roster revision through the same-zone transfer, matching aggregate occupancy, rejection of old voice credentials, and a single fake media pull across the transfer. Muting the speaker must then close that pull. This fixture supplies synthetic profiles and authorization, an in-memory roster relay and a fake media provider. It cannot establish real audio quality or authorize live routing.

## Who decides

| Decision | Owner | What the pilot exercises |
| --- | --- | --- |
| Signed-in body, hold and movement generation | The directory in #1485 | A trusted, synchronous lookup of the active outside assignment, including the connection identifier. Hold, return and pending checkpoint confirmation block new effects. |
| Two players want the same prop | One writer per stable prop slot | First valid grab wins. The other player reads the new version. The action never spends bananas. |
| An admitted shot crosses a moving duelist | One resolver for the encounter | The server step supplies the accepted duel, both poses, shot path and visibility. The resolver returns a contact receipt. The existing Room owns consent, rate limits, HP, defeat and forfeit. |
| Loose physics, crew and world | Existing elected simulation host and world feeds | No second simulation. Current loose props relay blows and throws. The pickup fixture represents a future interaction. |
| Pile, wallets, seats, hands and games | Existing ledger, venue and game owners | No writes. Keep #492, #493, #1477 and #962 authoritative for their respective work. |

Stable regional ownership works for a stationary pile. A duel can cross a regional border every step, so keep its resolver with the accepted encounter until it ends. Both designs need a stable resource key independent of movement assignment. This experiment uses one writer for both kinds of resource. Throughput and routing among many writers are open questions.

## Commands and recovery

1. The trusted host binds account, connection, owner and generation to the request. Assign strictly increasing action numbers per connection across both operations and transfers. Limit each actor to one unresolved command at a time. The player cannot supply trusted poses, damage, sight lines, a clock or permission to duel.
2. Check the current assignment even for a retry. The pilot assumes a synchronous lookup serialized with the effect. A cached remote directory read alone cannot prevent a transfer between validation and commit. Before deployment, colocate that decision or make the source drain outstanding commands at the transfer barrier and fence it at the resolver before switching writers.
3. Match the actor to the authoritative common step. Reject future or older-than-250-ms frames. A prop grab checks a two-metre reach and unobstructed path. A shot uses the target's start and end poses over the same interval as the projectile. Solve horizontal contact and height together, then check visibility only up to the first contact. Discard segments that span a teleport, discontinuity or generation change when constructing the frame. The 250 ms window, two metres and ten-second prop hold are fixture parameters awaiting play tests.
4. The SQLite transaction writes the prop change and receipt together. The same request under the new owner returns the stored result marked `replay`. Reusing a number with changed arguments fails. A newer committed action makes older numbers stale. On a lost reply, first recover the committed assignment, then retry the exact action. A receipt describes the original outcome. A late spectator reads current prop state and ignores older versions.
5. A lost owner cannot release another connection's hold. An expired hold clears on access and advances the version. Retire a connection only after the directory invalidates it permanently. Retirement clears its receipt and holdings, including after an abandoned transfer. There are at most 64 prop slots and 1,024 latest receipts. Exhaustion blocks new actors. A live adapter would also need cleanup on invalidation and recovery after a missed notification.
6. With a movement book on the same storage, the resolver records a verified shot, its damage, the current HP revision and the movement action watermark in one transaction. Injecting a failed receipt write must roll back all four. Only the trusted duel owner may call `start` with an accepted duel. This pilot assumes a fresh unique duel ID, an active consent list per frame and an initial full health bar. It binds each side to its session, uses the existing shot damage and burst limits, and blocks later hits after defeat. The fallback without a movement book retains the original contact-only behavior. Never mirror these writes into the live Room.
7. The host calls `sweep` on directory cleanup. It clears expired holds, checks receipt and holder sessions against current movement assignments, and removes expired encounters. The 512-entry encounter cap fails closed. Keep the pilot isolated until trusted frame generation, cancellation, forfeit, alarms and recovery across actual service failures are proven.

## Recovering committed results

With the movement directory on the same SQLite storage, the transaction also records a delivery for the
actor for every committed command. A successful duel hit records a separate copy for the target. Failure
to write either rolls back damage, the prop change if any, the retry receipt and the action watermark.
An exact retry returns the latest receipt without creating another delivery. The contact-only fixture
without the movement book has no delivery service.

The trusted host reads `pending(assignment, now)` after reconnect or transfer. The assignment includes
the authenticated account, session, owner and generation. The directory must still consider it active
and have confirmed its checkpoint. Results are ordered by delivery number and contain only that number,
the actor ID, action number and outcome. Neither side receives the other session. Apply only newer
prop versions or encounter revisions, then call `ack(assignment, delivery, now)` for that specific result.
A lost acknowledgement can cause redelivery. It cannot repeat the underlying effect or discard another
result. Each recipient acknowledges independently. A held connection retains its window until expiry
but cannot use it while held. A replacement session cannot inherit it.

The pilot allows 32 outstanding results per recipient session and 32,768 overall. Before any new
effect, lack of space returns `delivery-full` without advancing the action number. Drain and retry
against a fresh authoritative step. Results expire after 30 seconds. Cleanup also removes permanently
retired sessions, including targets that never sent a command. Expiry leaves the action watermark
in place. After a longer outage the host recovers the current held slot and encounter HP from a
replacement snapshot. Only synthetic accounts participate in the local checks.

## Staging connection recovery

In a combined checkout the staging movement service can use `worker/src/movement-interactions.js`
as its main module in `wrangler.movement.staging.jsonc`. Enable `INTERACTION_PILOT=1` on both sides only alongside
the #1485 staging movement pilot with its owner binding. Nothing enables this in deployment config.
Each confirmed assignment calls `Room.actionMovement`. The Room collects the newest assignment
per seat across the movement pass, including awaited admissions and renewals on different owners.
One `resumeBatch` call to `MOVEMENT_CONTROL` reads up to 64 snapshots, a whole home. The writer checks every
assignment independently and reads the practice marker once. The Room validates each returned ID,
assignment and socket again before delivering that participant's snapshot. A rejected owner loses
access. A failed call or two-second timeout preserves the previous snapshot until renewal. A practice
action can request a fresh read outside that loop. The browser replaces
`BL.net.state.interactions` before replying with the batch ID. The Room checks the socket, assignment,
generation and outstanding batch, then acknowledges just those receipts. A lost reply causes another
replacement on renewal. No action increments HP or prop state on the client.

For local exercises only, `BL.net.practiceProp("grab")` and `BL.net.practiceProp("release")` request
slot zero, an invisible non-economic practice marker in an empty test circle within two metres of
the origin. Each batch allows one intent. The Room limits requests to four per second and supplies
the accepted pose and step, current version and next action. The combined authority profile checks
the socket's current anchor and seat. The writer checks static sight and distance. This isolated
marker cannot authorize changes to the real props, inventory or a wallet.
The browser cannot choose a participant, owner, version, position, damage or target in the request.

A transfer or loss invalidates the previous read immediately. Renewals repair lost replies. No hit
is applied twice because the shadow replaces its state with the current authoritative HP. The
directory alarm sweeps due leases, receipts and encounters even when new commands are disabled.
The staging marker remains distinct from combat HP and loose prop simulation.

## Outside public events

With the staging pilot enabled, an authenticated player whose outside body is
assigned can send an ordinary public line, reaction or cosmetic attack to
other island homes. Local validation and rate limits run first. The Room
groups accepted messages for 80 ms, one call per eligible home using the
existing movement profiles. Each side checks blocks, zone, audience and
generation. The recipient must already see this incarnation of the actor.
A fresh assignment, private entrance or unconfirmed motion plan stops delivery.
The browser receives only the ordinary public frame. A shot here cannot hit.
A home with an open relay socket to the props Room (`HOME_RELAY=1`, #1485) sends
one message holding every home's batch instead, and that Room passes each on.

This is best-effort delivery for the current outside audience. Each pending
batch is capped at 64 events with 16 reserved for public chat, and each call
has a two-second delivery window. Remote chat is not replayed to late arrivals.
The home acknowledges acceptance locally. Transaction receipts use their
separate durable mechanism. Direct messages, venue chat, NPCs, loose props,
and late spectator state still require their respective owners.

## Duels on numbered islands

With the composed service, `DUEL_PILOT=1` on both the Room and the movement
directory adds a separate staging path. Drain old duels before changing modes.
All numbered homes route duel messages, including same-home pairs, to one writer.
Only active outside Oogas with a mutual view can fight. Each home checks blocks,
zone, body and membership before forwarding an accepted pose. A block stops
new attacks. A participant can still yield or leave the ring in the same
accepted duel. Spectators leaving range drop the flag without ending the fight.
Each sender has
eight queue slots and the existing hit and control rates. The directory does no
remote work under its lock. It validates both movement leases and both samples
(500 ms), checks a monotonic per-sender timestamp and the current duel ID, then
executes the existing `duel.js` consent, range, countdown, hit, HP and forfeit
rules in one transaction. A repeated delivery cannot deal damage again.

With #1495 and `MOVEMENT_AUTHORITY=1` on both staging services, the numbered
Room ignores client damage claims. After weapon rate admission the server
constructs the shot from its accepted anchor, turning and elevation limits
and the first solid obstacle. The same path drives duel contact, prop impulses
and effects. Strikes use one admitted swing or bash. A snapshot at admission
fixes the attacker's position and heading even if the peer read waits. The
Room rechecks both leases and visibility after that read. The writer checks
muzzle, azimuth, pitch envelope, forward strike arc, contact height and
cover. The target home settles unsupported idle feet before answering.
For a delayed read, the writer uses the two accepted target samples around
attack admission, interpolating by server time. It uses the latest position
when the target already crossed the ray before firing. Neither a transfer,
physics correction nor a path through rock can bridge two poses. The writer
uses the standing body (1.6 m high and 0.3 m in radius) and counts head damage
only above 78% of its height. The client can still
challenge another player by attacking. Consent remains mandatory.

Without that setting, the client sends a projectile claim before the cosmetic shot. The
socket pairs it once with the next rate-admitted segment within 250 ms on the
same lease and duel. The writer requires a muzzle within three metres and
intersection with the opponent's standing cylinder. It sweeps between the
two most recent accepted positions only within 250 ms and five metres. A low
contact downgrades a head claim to body damage.

An active attacker gets four metres of movement slack, refilling at 16 m/s
on the server clock. Overspeed suspends outgoing damage until the debt clears.
It never blocks incoming damage or freezes the player. A reconnect or Room
wake reinitializes this in-memory check. It bounds implausible movement without
replacing the physics simulation or verifying every client input.

Club damage needs a distinct, rate-admitted swing in the last 250 ms.
The writer counts each fighter’s consecutive accepted cuts using the
[shared duel rules](auth-and-presence.md#duels). Only the third earns
double damage. Older pages can still send `wind`, `relax` and `charged`
without changing that count or bonus. A rifle bash has its own 280 ms recovery. The resolver checks
3.2 m horizontal and 1.8 m vertical reach before applying melee damage.

The staging writer checks torso to muzzle, muzzle to first contact and melee
segments against the hub's full quarter-metre terrain voxels. Rebuild with
`node scripts/duel-terrain.mjs` after changing the terrain, caves or bridges.
`worker/test/duel-terrain.test.mjs` compares with the current build and fails
until that is done (`node scripts/duel-terrain.mjs --check` by hand).
Both the resolver and the Worker prop surface include permanent cave frames,
lintels and sealed stone faces in their original rotated coordinates. The
bake packs the game's clipped window fragments and both sloping ramp layers
into a shared plane table. The check compares sampled solid and open rays
against the browser terrain query. Rays clip to each convex piece. Body
clearance conservatively expands its planes, so a grazing corner may block
movement. Loose pieces are separate from the static cover query. As in
the browser's projectile hook, #1495 clips the accepted shot at the first
oriented body in the latest physics frame before duel resolution. The writer
checks the original segment and body before applying an impulse. Dynamic gates, changing
scenery, other islands and exact rig picking are outside this terrain bake.

The shared rigid body solver can use `Room.propSurface` on the composed
Worker. Its `ground(x, z, y)` uses a 30 cm step allowance and selects the
supporting run in a stacked cave, with no floor beyond land. Inside rock
the enclosing run's top exposes a cliff to the clearance check. The
`clear(x, feet, z, toX, toY, toZ, radius, height)` callback checks displacement
against terrain height and the swept cylinder against permanent masonry.
An overlapping prop can move out. A ray cannot use that exception. The
server movement pilot also uses `sweep` to check the complete body cylinder
against each intersected solid span and doorway, including vertical travel,
and `ray` to trim the shared projectile path against static cover. Only
public landmarks get `arrival(name, previous)` coordinates. Leave from
the four bridged lands uses the main island ends of the same bridges.
HQ uses the mouth nearest the previous trusted anchor. The hub's bounded
navigation rows resolve stairs and the result must pass a stationary
30 cm radius sweep. A scene name, private room, arbitrary coordinates or
browser-saved location cannot select a position. Run
`node --test worker/test/prop-ground.test.mjs` for fixed-step contacts and
clearance. This adapter does not start a simulation or change the elected
host by itself.

One slot per participant holds an outgoing invitation or a duel. An unrelated
invitation cannot reserve another person. A new target needs cancellation or
expiry of the previous challenge. Lease renewal restores current HP and checks
flag bounds for a player outside the radius. On reentry, renewal keeps
checking until the writer confirms an inside position. A lost update is never retried as a
hit. The writer reserves a result slot on acceptance, with 1,024 total slots
for active pairs and results combined. Defeat, forfeit and fleeing commit the
result in the same transaction. Renewal or alarm settles a departed partner or
draw. Each participant has 30 seconds to recover a missed result and acknowledge
it with their own batch. The browser suppresses duplicate end effects.

One shared view per recovery batch lets a late spectator follow up to 15 other
duels within 60 metres. Both participants must be visible to that listener and
unblocked. Flag, health and recent endings update on movement renewal. A brief
fight between renewals can pass unseen. Spectators have no result mailbox.
One flag slot stays free for the listener's own fight. Other surface zones
remain outside this pilot.
Keep it separate from the synthetic projectile resolver above. No production
flag, server collision claim or throughput result follows from this pilot.

## Rendering the outside crowd

Above 32 remote records the hub reserves cloud seats and selects full rigs by distance
to the driven actor, with a metre of slack for incumbents. Active duel opponents and
practice encounters take priority. A raised hand, jet or weapon gives a smaller preference. Ghost management
continues for the remaining participants while a fixed pool of 1,024 simpler figures uses
seven instanced batches. These carry heading, stature, a skin palette or gorilla silhouette
and moving legs. A generation change or a jump over eight metres resets smoothing.

Destination scenes use that same pool without requiring a hub NPC ghost.
The casino retains its camera shortlist, floor height mapping and disputed
chair filter. The ordinary zone and scene visibility rules apply to both
tiers. Poker and blackjack chairs with their own seated figure hide the
extra silhouette. An empty chair can still show its distant owner as a
simplified standing figure until the table catches up.
Promoting it to a full rig restores the detailed seat pose and interactions.

The full rigs retain the existing nameplates, picks, pets, actor collisions and equipment.
The simpler tier has none of those and does not reproduce custom clothing or all colours.
The hub pool reports `remotePlayers` for interactive bodies, `simplifiedPlayers` for extra
figures, `visiblePlayers` for both before camera culling, `culledPlayers` for suppressed
overflow and `missingPlayers` for exhaustion. The two local contracts exercise scene nodes,
poses and release with simulated full rigs. They do not measure real frame rate.

## Remaining evidence

The rendering review must account for the 32 full rigs in `remote-players.js`, the 48 actors in `physics.js`, label placement, picking, pets, effects, ghost restoration and visibility across the whole crowd. Measure visible, simplified, missing and interactive bodies independently on desktop and a physical phone. Repeat with the #1482 crowd, the #645 driver and crew recovery cases, late spectators and actual transfers before considering rollout.
