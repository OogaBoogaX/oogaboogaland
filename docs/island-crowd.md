# Island crowd rehearsal and run controls

The first local step for [#1482](https://github.com/OogaBoogaX/oogaboogaland/issues/1482)
under [#1480](https://github.com/OogaBoogaX/oogaboogaland/issues/1480) exercises the island's
input protocol. It opens no sockets, reads no credentials, sends zero network bytes and costs
zero in provider usage. It accepts no endpoint, grant or budget override.

```sh
npm run build:worker-data
node scripts/island-crowd.mjs --seed 1482 --players 200 --arrival steady
node scripts/island-crowd.mjs --seed 1482 --players 200 --arrival burst
node --test scripts/island-crowd.test.mjs worker/test/crowd-controller.test.mjs worker/test/crowd-speech.test.mjs
```

Each invocation of the simulator prints one JSON record. Keep it alongside the commit and
Node version. Compare `traceSha256` across identical inputs on the same runtime to spot
differences in ordered player IDs, simulated times, frames and departures. Changing the
arrival mode preserves the seeded cast and starting positions. The allowed sizes are
16, 32, 48, 64, 80, 100, 200, 500 and 1,000. The seed is an unsigned 32-bit integer.

## Reading the replay

The default 200 slots include 160 protocol, 35 media and five browser roles. These are
assignments for a future generator. Every slot here runs in Node. The nine behaviours use
the issue's reference counts, scaled by largest remainder for other sizes. A spare duellist
watches. Pair IDs reserve a workload assignment only.

| Simulated time | Work offered |
| --- | --- |
| 0–10 s | Spread joins across 100 ticks or bring everyone in at tick zero. Send zone and fixture body. |
| 10–18 s | Gather from radii 12–16 to 4–8 around the pile at the origin. |
| 18–30 s | Hold density. Walk, run, jump, circle, fly or face inward. Everyone reacts together once. |
| 30–38 s | Scatter back out. |
| 38–44 s | Travellers report the Ember Den and return to the surface. |
| 44–49 s | Every tenth player disconnects for two seconds and rejoins. |
| 49–55 s | Hold still with zero inputs. |
| 55–60 s | Drain all slots and check the final count. |

Changed poses are sampled at the page's 10 Hz. The script checks UTF-8 payload sizes,
the Room parser, flood protection and movement, reaction and control token buckets.
It stops on a refusal or an overrun of 60 simulated seconds, 700,000 frames or 100 MB.
The results count locally validated inputs. The Room still has its own admission cap.
`minimumRooms` is arithmetic based on that cap. The replay never creates a room.
No result establishes capacity, fan-out, successful handoffs or actual admission.

## Voice forecast

Each record also includes six independent ten-minute scenarios with 200 receivers, regardless
of the movement sample size. The Room's `voicePeers` computes subscriptions assuming every
published microphone stays available. The linked case puts twenty groups of ten into
separate per-player fixture zones with mutual links within each group and five publishers
per group. The baseline 64-track ceiling in `worker/src/room.js` blocks full subscriptions
for social, busy and all-speaking even though speech can be intermittent. A reduced test
would need its own label. Other limits, including room size, still apply.

The [#1490 planning assumptions](https://github.com/OogaBoogaX/oogaboogaland/issues/1490)
use 48 kbps and 3, 12, 25, 1, 4 and 199 delivered track equivalents, respectively.
`marginalUsd` uses the existing Ooga Chat egress model before shared allowances,
protocol overhead, TURN, compute and generator costs. No audio is published or decoded.
The estimate grants no spending authority.

## Before staging

This sample uses synthetic paths. Real collision and terrain checks, prop and duel actions,
controlled travel, loss, delay and sustained holds still need game clients. Verify media
with generated signals and physical devices. Record expected and received tracks separately.

Keep live work gated on separate approval for disposable identities, speaking bots and
spend. Require isolated staging rooms and media, production rejection, expiring grants,
server-enforced ceilings, generator lag detection, emergency stop and independent cleanup.
Attach measured admissions, transfer failures, timing, voice gaps, costs, device results
and cleanup evidence to the eventual run. No staging acceptance criteria are satisfied
by this offline rehearsal alone.

## Isolated coordinator

`worker/src/crowd-controller.js` is a separate, unbound Worker entry. Neither island
deployment imports it. No route, credentials, grant, provider resources or test identities
are installed. The local checks run its real control logic with an in-memory storage host.

The entry accepts only a dedicated `crowd-staging` environment, its exact pinned origin
(both request URL and Origin), private `CROWD_CONTROLLER` and `CROWD_GUARD` namespaces, a
private `CROWD_CLEANUP` service and a
`CROWD_GRANT` secret. Any extra binding fails closed. The grant pairs a run-specific
operator token digest with the following immutable plan. The controller stores the
plan, counters and short-lived synthetic ticket hashes. It never stores the operator
bearer or its digest.

| Grant field | Meaning |
| --- | --- |
| `run`, `seed` | Unique 32-hex run ID and unsigned 32-bit workload seed |
| `opens`, `startBefore`, `deadline` | Epoch milliseconds. Up to two minutes to start and an absolute stop within eight hours plus that window |
| `players`, `publishers`, `machines` | At most 1,000 slots, 200 publisher slots and 200 generators. These counts do not alter Room or receiver limits |
| `limit` | Positive integer ceilings for `frames`, `bytes` and `micros` (millionths of a US dollar) |
| `forecastMicros`, `maxLagMs` | Positive forecast within budget and maximum acceptable generator delay, up to 5,000 ms |

Bodyless authenticated POSTs select `start`, `gather`, `hold`, `scatter`, `cross`,
`reconnect`, `quiet`, `drain` or emergency `stop`. Only `heartbeat` renews the 30-second
watchdog. Reading `status` leaves it unchanged. The deadline never slides. An alarm
checks the earliest outstanding expiry, and every operation checks again after a wake.
An unanswered renewal gets one copy on a fresh watchdog stub after one
second, inside the original 3,500 ms bound. Both carry the same issue time
and offer. A second delivery returns the saved expiry, including any clock
adjustment, without writing the alarm again. The monitor counts each send
of a copy in `heartbeatCopies`. Start has a single delivery.

The private operator can key a heartbeat to the current cost timestamp.
Another delivery for that window returns the existing decision. A stale
key cannot arm a newer window. An exact repeat of a live cost reading
within 3,500 ms acknowledges the same sample without changing its time,
the totals or the guard. A changed amount, tail or start time is refused.
A missing controller, lost generator, excess lag, impossible report or exhausted resource
ends the run. A terminal record expires 24 hours after the run deadline or is replaced
by the next distinct grant after confirmed cleanup, the old start window and all lease expiries. Collect
the result before changing grants.

Only a trusted service with the private namespace can call `reserve`. The controller
assigns each machine a disjoint half-open range of fixture slots and the publisher
subset. It reserves the full next batch against all three limits before returning a
lease valid for at most ten seconds. A generator seeing an issue time up to 100 ms
ahead waits once for its clock, then checks issuance and both the previous and
new expiries before use. A larger offset, early wake or late reply stops the
generator. The initial reservation is never repeated. After one second
without a reply to a renewal, the driver may send one copy on a fresh
stub inside the old lease. Both calls share one request key and retired
meter report. Only the first successful exchange reserves a slice. An
identical delivery can collect the same unused lease once, before the
old expiry and before ticket issuance or a phase change. Only the first
response reaches the meter. An explicit refusal stops the exchange.
The driver reports cumulative `reserveCopies` in its stats and on media
renewals that needed a copy.
Use one `meter` per lease and call `take` before
each batch. Retire the meter before exchanging its serial, measured usage, lag and
next request. Replaying an old serial grants nothing. A drain accepts final reports
without issuing new leases. Kept sockets count during ticket and renewal calls.
When a drain fences a newly granted slice, the driver closes its sockets and
reports the final meter inside the original deadline. Status distinguishes reported usage from still-reserved
amounts. Monetary usage depends on a trusted generator's conservative cost estimates.
It cannot measure the provider invoice.

Emergency stop denies renewals immediately. A disconnected consumer can retain its
existing slice until `releaseAt`, at most ten seconds. Live use still needs bounded clock skew, immediate cancellation and a verified
provider adapter for all live resources. No machine provisioning, island authentication,
room admission or media adapter is connected to a public deployment.

### Private partitioned profile for a protocol-only campaign

Use an integrated checkout with #1485–#1487 and its generated terrain. First run
`node scripts/island-campaign.mjs` locally. This binds the real controller,
generator, Room admission, socket homes, terrain authority, movement directory,
movement owners and streaming motion services to in-memory SQLite and socket
pairs. Thirty-three leased fixtures must take more than one home and movement
owner, claim bodies without contributor fallback, submit accepted terrain steps,
route traffic and lose authority on shutdown. The real guard cannot mark cleanup
complete until the old seats expire. The check advances its local clock to
exercise that final pass. No external requests, deployment, grant or media
resources are created.

Render one private configuration at a time. The following example IDs are for
offline inspection only. Replace them with the same approved unique run ID and
generator count across **all six** roles when preparing an authorized drill.

```sh
node scripts/crowd-config.mjs controller aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1 --bootstrap
node scripts/crowd-config.mjs controller aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
node scripts/crowd-config.mjs room aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
node scripts/crowd-config.mjs movement aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
node scripts/crowd-config.mjs motion aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
node scripts/crowd-config.mjs generator aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
node scripts/crowd-config.mjs cleanup aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1
```

The renderer prints JSON only. Resolve its paths from the repository root.
For review from a separate checkout, pass a trusted combined checkout as the
fourth argument before the optional `--bootstrap`. The six scripts are named
uniquely per run. None exposes a route, workers.dev endpoint or preview URL.
To break circular namespace references, an authorized deployment owner first
prepares every role with `--bootstrap` (no cross-service bindings, environment
disabled). Only after confirming all namespaces exist can the owner apply the
full set, verify each remote binding names the same run, and obtain a separate
activation decision. Never bind these roles to the island, shared staging
services or production. Adding a public route voids the isolation boundary.

The configuration omits `CROWD_GRANT`. The private controller cannot start
without a separately authorized operator grant matching the exact run and
generator count. The protocol profile requires zero publishers. It contains
no SFU service, secrets, D1, audience, media broker or host provisioning.
Machine inventory covers the generated `GeneratorMachine` objects only.
It cannot account for external VMs or real media. Those require the separate
provider-backed profile below and a distinct grant.

Use a private operations service binding to the controller's default entrypoint
for operator POSTs. Use the private controller and guard namespaces for the
cost observer, and the generator's `GeneratorControl` entrypoint for
`start(config)`, `pulse(run, machine)` and `stop(run, machine)`. Use the
config below once per generator. Start it **only** after the initial cost
observation. A start configures the lease consumer, and pulses drive all
traffic. Keep one pulse in flight per machine. A missing reply or cold restart
invalidates the run. Include control, namespace lookup, final shutdown
and every pulse in real provider measurements. See #1491's operator runbook.

In this mode, the directory's `socketRoute` selects a numbered Room. The
destination validates the ticket and seat with `socketVerify` before normal
admission. Renewals group slots by actual socket home. The real movement
pilot assigns owners independently. The generator follows the authoritative
welcome and corrections and projects grounded steps through the build's own
floor and swept collision tests. A blocked step may slide or stay still.
The generated profile sets 48 movement owners and 32 independent socket homes.
The flight and running roles request collision-checked changes of height. The
server still decides thrust, landing, corrections and fuel. With `gameplay: true`
the driver also joins the hub, issues a shared die poke, challenges a paired
synthetic duellist, accepts, aims, fires, swings and forfeits. During `cross`
travellers use the island's approved arcade and pile landmarks. The private
profile uses the same interaction directory and server prop owner as the
combined pilot, in the private namespace. No live game or real account is
reachable. The `attempts` metric measures submitted actions. Review accepted
results separately. Physical room crossings still require the combined
journey or a game browser. The protocol campaign never publishes speech.
Run `node scripts/island-campaign.mjs --gameplay` for the local action drill.
Measure actual convergence from the private fixture view before accepting any
target-density claim.

Stop freezes every numbered Room and all assigned machines. Cleanup verifies
the machine fences, socket counts, movement repairs and both directions of
every motion link. The final retry leaves time for the longest 45-second
seat after the ten-second lease. Missing verification blocks the result.
Retire all six per-run namespaces only after cleanup and evidence collection.
Never reuse an earlier run ID.

### Run a private protocol generator

`worker/crowd/generator.js` exports `generator(env, config, constrain)`. This is a
private host library. Do not expose it as a route. Supply exactly the dedicated
`ENVIRONMENT`, `SITE_ORIGIN`, `CROWD_CONTROLLER` and `CROWD_ROOMS` bindings.
Use one trusted instance per zero-based machine. Give each the same immutable
approved `plan`, plus its own `machine`, `want` reservation and positive per-frame
`micros`. Set `arrivalMs` to 0 for a burst or up to 60,000 to stagger groups by
machine. Set the pile centre `x`, `z` and movement scale `radius` in game units.
Set `latencyTicks` from 0 to 20 and `lossPerThousand` from 0 to 1,000. Those
impair only outbound poses before transport. They cannot model TCP stalls,
TURN or packet loss on voice links. Bound the private host's own RPC waits and
clock offset independently. Kill its process on any missed watchdog.

Provide a synchronous `constrain(frame, role, zone, slot)` that places the
proposed position on the approved build's navigable terrain, in place. Use the
game browser for collisions, duels, props and real travel when a terrain adapter
is unavailable. Never label a no-op projection as collision coverage. Call
`await machine.pulse()` every 100 ms without overlap. The first call checks the
plan and initial spend sample. Renewals adopt the controller's latest phase,
replace each tenth socket on entering reconnect, and skip obsolete delayed poses.
Hold each command through at least one renewal on every machine. The generator
reports actual issued sends, successful welcomes, delayed tick peak, selected
losses and saturation. A failed pulse ends the local group. Stop the whole run
and call `machine.stop()` in the host's teardown path even if the controller is
unreachable. Never retry a lost initial lease.

The generator uses the same seeded profiles as the local replay. Its automatic
traffic covers body, pose, reaction and logical-zone changes only. The isolated
Room rejects other messages and grants no contributor fallback. Browser and
media coverage need actual clients. A private observer can read
`room.fixtureView(run)` during an approved run. This returns current synthetic
slots, home, X/Z, crossing, outside, held, body and accepted pose counts, with
no user identities, tokens or prior samples. The corresponding Room is fixed
at 32 places. Its home is never proof of dynamic movement assignment.

### Private synthetic identities

Only the separate grant's top-level `fixtures: true` enables slot tickets.
Neither public POSTs nor either island deployment can issue or accept them.
After a generator has reserved a metered slice, the private controller
accepts `issueFixtures({run, machine, serial, items})` for up to 32 unique
zero-based slots in that generator's assigned interval. Each item supplies
only a slot. Pass the returned batch to `redeemFixtures` on the same private
namespace. The result labels each synthetic Ooga and identifies whether its
slot is in the publisher allocation. No real account or media grant follows.

A stored ticket is a digest or a spent marker. Both expire with the slice.
The first connection and every upgrade use a single delivery. For existing
sockets only, a call still unanswered after one second gets one copy inside
both the previous and new deadlines. The private controller can return a
receipt for the same delivery key and ordered slots. It checks each ticket
again on redemption. A spent ticket cannot authorize a new join. The Room
generates its own key for redemption and coalesces an identical batch with
its pending or completed operation. It retains one digest and result per
live batch leader and rechecks every socket before returning a receipt.
Each home receives copies only for its own missing responses. The driver
reports cumulative `issueCopies`, `roomCopies` and `redeemCopies` when
positive, with the corresponding counts on affected media renewals.
The driver overlaps at most four route and upgrade requests per machine in
one home batch. A failure stops new requests and closes late upgrades. Existing
sockets renew in one group per home without reopening. The driver sends the
ordinary metered `here` frame to keep quiet participants present, alternating
even and odd slots at the first renewal after each 20-second interval.
The private Room counts the last saved activity after a wake. It still
removes silent sockets and expires missing leases. The saved fixture pose
sequence lets the reader distinguish a quiet player after wake from a slot
that never supplied a pose. A private home waking with live sockets waits
up to 1.5 seconds for its first ownership pass before serving requests.
The first inspection still requires actual assignments. The wait grants
no extra measurement time and cannot turn a failed pass into a success.
A failed generator
pulse fences the machine and returns a fixed failure code distinguishing
a refused renewal, lost socket or failed RPC without logging ticket contents.
An abandoned response requires waiting for the next slice. Drain, loss of
authorization, serial replacement or expiry blocks redemption.

The private `CrowdRoom` namespace and trusted `fixtureDriver` are separate, unbound
adapters. The client driver and browser media adapter live in `worker/crowd/`.
Neither island entry imports them. Keep them out of every public route.
The Room requires the dedicated crowd origin, `ENVIRONMENT=crowd-staging`,
`CROWD_ROOM_MODE=isolated` and only the private controller binding. It refuses any
additional binding, including the island database or media credentials.

Outside the partitioned profile the driver takes a private lease and an explicit per-frame cost. Call `advance()`
to open and `advance(nextSlice, lagMs)` to renew or retire. Each fixed-home private
`fixtures:<run>:<home>` holds at most 32 deterministic slots. The Room redeems each
proof once and supplies its own disposable identities and cast to the ordinary
Room admission path. Client-provided player headers cannot name an account.
Only the lease serial and expiry join the normal synthetic socket attachment.
Reads at wake, a message check and the Room alarm all enforce expiry. A fresh proof
renews an existing socket without clearing movement rate limits. Closing the run
persists a per-run fence and drops its synthetic sockets. Never forward these
records to public authentication.

The driver charges UTF-8 bytes and frames before each send and stops the group on
failed renewal or socket loss. Count controller, upgrade and cleanup traffic separately.

### Isolated browser matrix

Keep the generated protocol-only campaign at zero publishers. Browser runs require
their own private coordinator, provider app and explicit grant. Nothing here attaches
them, creates a credential, contacts a service or enables public signaling.

1. For a separately approved run use exactly 200 players and `fixtures: true`. A
   top-level `media` object selects `scenario` and `unit`. The six scenarios
   `quiet`, `social`, `busy`, `announcement`, `linked` and `all` require respectively
   20, 80, 120, 1, 100 and 200 publisher slots. Publishers occupy the first slots.
   Linked groups pair five consecutive publishers with the corresponding five
   listener slots 100 places later. Each listener hears its own group only.
   Keep the approved schedule of active speakers separate from these subscriptions.
2. Set `unit` to an independently reviewed worst-case slice cost in positive
   integer `frames`, `bytes` and `micros` for **one peer**, including setup,
   signaling, up to 32 streams, transport overhead, retries and cleanup. Reserve
   additional headroom for the generator, game and observer. The all-speaking
   case needs eight peer allowances per participant, 1,600 peers total, before
   any renewals. Both the generator meter and the controller charge before
   negotiation. A report below the committed floor stops the campaign. The
   cost observer must still account for measured provider usage and billing lag.
3. Construct one private `mediaBroker({environment, origin, run, controller, provider})`
   from `worker/crowd/broker.js` on the trusted coordinator. Use the isolated
   `crowd-staging` environment and `CROWD_ORIGIN`. The controller must be the
   private campaign namespace stub. Redeem fresh Room tickets first. The controller
   checks machine, serial, slot, expiry, source grants and budget. Only the slot
   endpoint returned by `bind(lease, slot)` can cross the private browser bridge.
   Keep the lease issuer, provider handles, app credentials, raw SDP and track
   identifiers out of public requests, analytics, logs and evidence.
4. Use `mediaPlan(media, slot)` from `worker/crowd/matrix.js`. For a trusted
   co-located browser host call `driver.matrixAudio(slot, options, coordinator)`
   with that plan as options and the broker as coordinator. A separate runner
   can use `fixtureMedia` with the same lease meter and slot-bound endpoint.
   Publishers start silent. Wait for **all** opens to finish before invoking
   `subscribe()` on every handle. Abort the slice if any open returns null or
   a subscription fails. One send-only peer and up to seven receiving peers
   support 199 remote tones. The broker checks each provider session and track
   name and maps reordered responses to approved source slots before returning
   the offer and media IDs. No browser can nominate a provider session.
5. Drive `speak(true)` and `speak(false)` from the approved schedule. The optional
   `speech: true` mixes three generated syllables with the identity tone. The
   1.2-second loop includes a quieter middle syllable and 400 ms of syllable
   rest. The tone continues during that rest. To test complete suppression,
   disable the track, then re-enable it and record time to the first matching
   sample. No microphone, recording or speaker is used.
6. Compare `sample()` with `sample(expectedActiveRemoteSlots)` before silence,
   during suppression and after recovery. Record expected, matching, wrong,
   missing, unexpected and muted-or-absent counts. A muted or missing track
   can also be a missing expected tone. The analyser uses an 8,192-point FFT,
   a one-bin tolerance and a −60 dB peak floor for the synthetic signal.
   This detects dominant tones only. Calibrate on actual devices and measure
   onset, mixed audio, intelligibility, gaps and denied-source leakage separately.
   These fixtures do not exercise game permission changes, TURN, public Room
   routing, browser autoplay policy or physical device quality.
7. By default close every handle before rotating. Each provider deadline is
   the earliest source or listener expiry, at most ten seconds. Exchange the
   lease, redeem fresh slots, bind fresh handles and repeat the publication
   barrier. Report each restart, receiving time, gaps and repeated setup costs.

For a separately approved continuous matrix set `media.continuous` to true
in the immutable grant and pass the resulting `mediaPlan` to every driver.
Call all machines' `advance` concurrently with headroom before the earliest
expiry. Keep cost observations and operator heartbeats ahead of renewals.
Do not combine a replacement socket drill with this continuity measurement.
All 200 participants must finish subscribing before the first exchange.
Each renewal redeems fresh Room tickets and charges the full peer allowance
again. The broker waits for every slot and the controller validates the new
serials and reservations together before any deadline changes.

This mode requires a trusted provider implementing `renew(run, changes)`.
Atomically compare the exact active inventory against each session's
`{id, previous}` and replace the stored arm with `next` only if every old arm
is current, unexpired and unfenced. Return true only after durable success.
The broker rechecks authority before acknowledging a new deadline to the
browsers. Any refusal, lost participant or late acknowledgement stops the
round. The existing deadlines protect against lost requests and the independent
provider must honor fences even if a renewal reply goes missing. A fake clock
and provider cover a ten-minute announcement with 199 listeners locally.
Real audio continuity still needs provider, network and device measurements.

The provider must implement the `worker/src/sfu.js` client interface for a
dedicated app, declare its matching `environment` and `run`, and independently
persist `arm(key)` before allocation and `register(key, sessionId)` afterward.
Both return true only on success. The key includes the run, machine, slot,
serial, batch (−1 for publication) and hard expiry. Require a sweep even after
coordinator loss or a missing allocation response. The broker attempts bounded
parallel inspection and forced track closure. Its `fence(run)` and `status(run)`
consume the provider's independently verified `{run, fenced, sessions, tracks}`
and refuse a receipt while work is outstanding. The provider must permanently
deny further allocation on a fenced run and cover unknown sessions in its
inventory. Track closure alone cannot assert a session has disappeared. Supply
that private service as the media inventory for cleanup only after verifying
those guarantees.

### Independent media registry

Render `node scripts/crowd-media-config.mjs ROLE RUN` for each of
`registry`, `supervisor`, `controller`, `room` and `cleanup` from the combined
checkout with #1499. Use the bootstrap option
`--bootstrap` first to create disabled namespaces. These roles belong to a
different deployment from the six protocol roles. The independent browser
supervisor named `obl-media-supervisor-RUN` must expose a private
`BrowserInventory` service with `fence(run)` and `status(run)`. The controller
must get its own matching grant. Put `CROWD_SFU_APP` and `CROWD_SFU_SECRET`
only on the registry, for a disposable app dedicated to this run. Never reuse
an app, run ID or namespace. The registry rejects both checked-in shared app
IDs and refuses changing apps after its first wake.

Bind the registry namespace as `CROWD_REGISTRY` on the trusted supervisor.
Pass `mediaProvider(env)` from `worker/crowd/registry.js` to the broker with
the matching `CROWD_RUN`, origin and environment. Only the registry creates
sessions. It journals an intent before the request and stores the returned
handle before the browser gets an offer. SQLite compares the complete set of
live handles and renews their deadlines in one transaction. This updates our
leases, not an SFU setting. The earliest missed renewal fences the entire run,
asks the browser supervisor to terminate its machines and starts a bounded
four-lane alarm sweep. Each pass inspects up to 40 sessions and closes known
tracks. A session disappears from inventory only on a terminal session lookup.
Failed lookups stop after eight attempts and leave cleanup unresolved.

A timeout on session creation is ambiguous. The
[provider API](https://developers.cloudflare.com/realtime/sfu/api/) cannot
recover an unknown session by creation label. Unknown allocations remain on
hold even after machine shutdown. A disposable app needs independent operator
reconciliation before retirement. Never clear the registry to pass a gate.
After fencing and confirming browser shutdown, a private operator binding can
call `recheck(run)` for up to 40 known handles that exhausted all eight retries.
Each handle gets one final background GET, even across concurrent calls or a
cold wake. The alarm and recovery use the eight-second background timeout so
a five-second provider response can arrive. Older registries that spent only
the previous short probe can still make this one background check.
Only a 404 or 410 retires it. A live session with no tracks, an error or a
missing handle still blocks cleanup. Recheck returns aggregate counts only.
Only synthetic slot numbers, lease metadata and provider handles are retained
for cleanup. No audio, SDP, real account or payment data enters the registry.
The run stores at most 6,400 outstanding rows, with at most 1,600 renewed
peers. A live campaign still needs a dedicated app and verified browser host.

### Start and stop a supervised matrix

Run `node scripts/crowd-media-check.mjs` locally from the combined checkout
before considering activation. It drives an announcement through the controller,
slot links, supervisor and SQLite registry using mock browser and provider
responses. It verifies renewed slots, repeated steps, aggregate observations, planned drain,
late machine readback rejection and final inventory. It sends no packets.

1. Use a new run and disposable SFU app. Supply the immutable controller
   grant with `fixtures: true`, approved `plan` and `media.continuous: true`.
   For this profile choose exactly 200 players. No operator token, application
   key or run-grant secret belongs on a browser. Arrange an independent
   deadline for all managed browser processes before opening any slots.
2. On the isolated operations service, invoke the controller's authorized
   `start` and initial `observe`. Keep heartbeats and cost readings current.
   The private controller status includes `heartbeatUntil`. End the machine
   lease at the earliest of this value, the run deadline and sample expiry.
   Upgrade two connections per browser slot via the supervisor's default
   private service binding at `CROWD_ORIGIN + "/browser"` with `x-run`,
   canonical decimal `x-slot` from 0 through 199, `x-lane` 0 and 1,
   `Upgrade: websocket` and no Origin. The trusted host supplies these
   requests internally. Never proxy arbitrary caller headers. On each
   isolated, activated page add both sockets to one `WirePair` from
   `browser-wire.js` and run `browserAgent(pair)` once each has opened or
   failed. A page needs one. Attach all 200 within 60 seconds. After `begin`
   none can be added.
   Both connections carry every message under the same number. The first
   copy counts and the second is dropped, so a page goes on without a
   pause when one of them ends. In series 55 the provider ended one page's
   only connection after 560 seconds and the case with it. Nothing opens a
   lost connection again. Losing both, a hang-up on either or a wrong
   number ends the page and fences the run. No lease, limit or answer
   changes with the number of connections. A connection that stalls without
   ending delays nothing and is not counted. A sender that sees more than
   1 MiB unsent gives that one up and ignores what it still brings. A whole
   case sends one page less than that. If the page loses its other one
   first, the next call or the lease ends the run.
3. Bind the named `BrowserControl` entrypoint to the operator only. Call
   `step(run, "begin", {media, speech: true, micros, want}, 1)` once. Use the
   grant's media object, positive per-frame micros and one complete machine
   reservation per slice. This opens isolated Room sockets and waits for a
   common publisher barrier before subscribing. Session negotiation caps
   active allocations at 96. The initial slice keeps its hard deadline.
   Phase B subscribes in later steps, described under its fixtures.
   If network setup cannot fit, report a failed workload and stop.
4. Serialize control steps and number them from one, without a gap. The
   last argument is that number. Sending the latest number again joins its
   step or returns its answer, so no speaker, sample or renewal happens
   twice. A lower number returns `{ordinal, stale: true}` and does nothing.
   Any other number returns null. The reply gives `result`, the earliest
   `until` in epoch milliseconds and `cut`, the connections that have ended
   or never opened.
   Call `step(run, "renew", {lagMs}, n)` with
   measured scheduling lag at least four seconds before that deadline.
   Call `rotate` every three seconds, `quiet` for silence and `sample` for
   aggregate verification. Sample after onset so that every expected track
   has a receiver counter. Merge the result with provider `billedThrough`
   and `providerBytes` in the audio field for the #1501 operations feed.
   Registry counts describe requested tracks. Compare those with actual
   endpoint totals separately. Missing observations, refusal, wrong tones,
   lost slots or a late step require immediate stop. A failed step returns
   null. No result certifies intelligibility.
   A renewal is one round over all calls: the controller charges it, the
   registry replaces every session's lease and the controller verifies it.
   Each page then gets its slice in one message and confirms it, so the
   slowest page adds one trip. Until then it keeps its old cutoff. The new
   one is set on the page's steady clock from its last reply and can only
   come early.
   A leg unanswered after one second goes out once more on a fresh stub,
   inside the leases it replaces. The round's id lets the controller charge
   once, and the registry's repeat waits for the replacement already made.
   A sample's inventory read may be repeated the same way. The renewal's
   `timing` counts these as `claimCopies`, `registryCopies`, `verifyCopies`
   and `countCopies` since the start, when positive. A sample reports its
   own `countCopies`.
5. For a planned stop call `step(run, "drain", {lagMs}, n)` instead of the
   next renewal. Require true. In an emergency issue controller `stop`
   and invoke `BrowserInventory.fence(run)`. The alarm path also fences
   disconnected or restarted supervisors. The supervisor's own stop leaves
   its first cause in the controller's status and result as `stoppedBy`:
   `page` when a page's connections ended, `step` for a failed step, `room`
   when a Room ended a player's socket between two steps, `lapse` for a
   limit that ran out there, `alarm` when no step came, `wake` after a
   restart, `fence` when another service asked and `drain` when a planned
   stop did not settle. A lease that has run out at the controller by then
   gives `generator-lost` as its reason, without a cause. Independently terminate every
   managed browser process and deny further launches. Only the trusted
   machine-management service may call the separate `BrowserReadback`
   entrypoint's `confirm(run, {run, at, machines: 0, fenced: true})` after
   this shutdown. Use a fresh observation after the fence within five
   seconds. Closing a socket alone cannot release a machine.
6. Verify guard and controller results, independent inventory and cost
   reconciliation. Require zero machine, lease, grant, session and track
   counts. A bad receipt keeps the run blocked. Keep billing and watchdog
   records until independent review and retire all five namespaces.
   These private roles have no route to production or the public island.

The original single-offer `driver.audio` interface remains limited to 64
sources. Local contracts use browser and SFU stand-ins. Two simultaneous
receivers each check 199 source identities from 200 simulated publications.
This does not measure 200 real receivers or establish device or service capacity.

The focused Node check exercises the actual Room class with paired in-memory sockets.
It opens no listener and uses no provider. This small test proves admission and lease
handling only. The full distributed motion check below exercises separate components.

## Settle the local workload

`node scripts/island-crowd.mjs --metered --seed 1482 --players 16` runs a single virtual
generator through the coordinator's budget functions. It renews every five simulated seconds,
reports occupancy at each tick and reconciles frames and UTF-8 bytes with the parser before
returning a drained settlement. Equal inputs share a deterministic fixture run ID. The
one-microdollar ceiling and forecast are placeholders for this no-spend exercise. Pass the
JSON to #1490's `--settle` command when available. Its `offline` source cannot establish a
staging result. No network or provider counters are measured.

The independent Worker entry exposes `result(run)` only on its private namespace after stop.
Use `watchLease` in trusted generators, attach local cancellation to its abort signal, report
the count of active slots through `occupancy` whenever it changes, and retire once. An idle
generator receives a deadline abort even without another batch. Cancelling invalidates
settlement. A backwards clock, invalid count or impossible occupancy report fails closed.
Observed plan replacement also stops an active run. Neither a timer nor an abort signal can
guarantee external cleanup after a process dies.

A version 1 settlement preserves the run ID, seed, source, time window, stop reason, release
deadline, machine participation, peak lag, settled and outstanding counters and ceilings.
`playerMs` integrates active slots over settled slices. `machineMs` counts the elapsed time
of those leases. The per-run protocol profile sets `generatorHost` to
`durable-object`. Reconcile it against generator request and duration counters,
including setup and teardown. For external VM generators record the actual
billed VM hours including setup, waits and teardown.
Unsettled slices stay reserved. An orderly drain alone proves neither full participation
nor external resource cleanup.

## Independent cleanup

The unbound `CrowdGuard` object has separate storage and a separate alarm. Start must arm
it before a campaign is admitted. A heartbeat must extend both clocks, subject to the same
absolute deadline. Losing the campaign object or its state cannot replay the original start
or erase the independent alarm. A stop asks for immediate cleanup. A missing controller
leaves the last armed deadline in force for at most 30 seconds. Generator leases still
expire in at most ten seconds.

A private adapter must implement idempotent `release(run)`. First permanently reject new
resources for that exact run ID. Revoke grants and leases, close sessions, end tracks and
stop machines. Verify those five remaining counts independently. Return the same run ID,
`fenced: true` and zero for each key of `remaining` (`grants`, `leases`, `sessions`,
`tracks`, `machines`). The guard accepts no partial, stale or ambiguous receipt. The
controller's private terminal result exposes only attempt count and confirmation time.
The adapter must be dedicated and capable of cleanup after the run grant is gone.

The private `CrowdCleanup` entry in `worker/src/crowd-cleanup.js` confirms the alarm's
persisted claim with `CROWD_GUARD` before any action. The guard prevents replay and
renewal, and cannot attest zero leases before the final expiry. Four lanes fence and
inspect the 32 isolated `CROWD_ROOMS`. In parallel `CROWD_MACHINES` and `CROWD_MEDIA`
must implement `fence(run)` and read-only `status(run)`. Require each service to bind
its response to that run and permanent fence. Machine inventory supplies `machines`,
media inventory supplies `sessions` and `tracks`. Obtain these from independent
authoritative inventories. Local worker shutdown alone cannot verify remote deletion.
Manual verification repeats every read without sending a shutdown. Missing providers,
an unknown lease count or an occupied Room cannot complete the cleanup.

The alarm persists its attempt before calling the adapter and retries after 1, 2, 4, 8
and 16 seconds. A hung release gets at most three seconds, bounded by the next retry.
Ignore late replies. After six unsuccessful attempts block further runs until verified
manual recovery. Keep the failed guard record for incident response.

After manually fencing and cleaning the original run, a trusted operations service can
ask the guard to `reconcile(run)`. The guard requests a read-only verification from the
independent cleanup adapter through `verify(run, challenge)`. Return the challenge, a
fresh epoch millisecond `at`, run ID, permanent fence and the same five resource counts
as above. Check the actual resources again. The caller cannot provide this receipt.
A stale, missing or nonzero answer keeps the block in place. Verification can run
at most once a minute after the final retry interval and last lease have elapsed.
A successful readback records `recoveredMs` and permits a distinct future grant.
It leaves `confirmedMs` null so the failed run cannot advance a rollout gate.
Confirmed records expire 24 hours after the later of the plan deadline and recovery,
or on safe replacement. This branch exercises
the adapter contract in memory only. It supplies no deployment, provider integration
or authority to create or delete external resources.

## Rehearse one large venue locally

Use `node scripts/island-venue.mjs --players 200 --name timechain-sphere` in a combined
checkout. From this draft add `--rooms /trusted/local/checkout` to load a Room
with both #1496 motion and #1500 admission after generating Worker data there. Choose 64, 200, 500 or 1000 and
one of `timechain-sphere`, `dsb-studio`, `arcade`, `emberden-casino` or
`emberden-aquarium`. The script runs in its own offline Node process.
It supplies in-memory socket pairs, storage and preverified seat fixtures from
32 numbered homes, then invokes real destination acceptance and gameplay code.
An extra local challenger races for the final seat. The winner count cannot
exceed the venue's limit. This skips actual edge seat assignment.

Every member claims a synthetic body and submits movement. In the Sphere all
other occupants try to enter a locked conference room, receive the denial and
remain outside. One then enters after unlock. Every socket and seat must drain.
The output measures physical sends and UTF-8 or binary payload bytes separately.
Admission, body and zone changes, and departures are separate. The changes are
already part of `inRoom`. The first connected observer consumes the roster
baseline and subsequent changes, including every departure. With coalesced updates
the aquarium also checks redaction across private suite generations. For comparisons
use the same arguments, capacities, host and branch set. The script flushes the
venue roster at phase boundaries. Motion timers are real and can yield different
tick counts, so use the individual frame categories to compare roster work.
With #1493 installed, the private venue collector also samples the empty Room,
peak occupancy and drain. Its cumulative output must match the socket counts.
The script discards the synthetic run ID and timestamps.

Use `--name arcade --voice` with a combined build to compare the initial voice
list against one publication disappearing and returning at a new generation.
Every listener must retain the other eligible speakers. The observer checks
delivered speaker generations against the Room's ordinary authorization map.
An unchanged repeat must send nothing. These are synthetic publication records
and control frames only. The comparison excludes SFU traffic, browser rendering
and actual audio. The full send count includes voice controls and departure.
No listener is opened and no fixture is recognized on a deployment. This does
not test sustained performance, actual seat migration, player audio or devices.
Never submit its output as a staging receipt.

## Exercise dense routing locally

`scripts/island-routing.mjs` is the combined check for #1485 and #1486. In a checkout with
both drafts run the commands below. Alternatively replace `--combined` with
`--owners PATH --motion PATH` pointing to trusted local Git checkouts. Omit `--motion PATH`
for the explicit ownership-only check. Missing motion support in combined mode is an error.

```sh
node scripts/island-routing.mjs --combined --players 280
node scripts/island-routing.mjs --combined --players 500
node scripts/island-routing.mjs --combined --players 1000
```

The three profiles fill 10, 18 and 32 outside owners. Each uses the actual movement directory,
separate SQLite databases in memory, the private movement owners and a local budget meter.
The full check also runs the motion service's upgrade, forwarding, resynchronization and
receiver code over paired in-memory endpoints. It opens no external socket and issues no
login, identity or run grant. Every private binding is created inside this process.

- Hold and resume one connection, replace a second tab and reject input from both old
  generations. Place every fixture around the pile and verify a single sample observer
  per owner receives every other pose. Check both link directions against the eight-link bound.
- Break one link. Wait for a fresh baseline and acknowledgment. Publish one more pose from
  that source and verify its new sequence reaches every other sampled owner.
- Drop a release before the owner receives it. An outstanding repair must invalidate an
  unrelated observer's delivery plan. Recreate the directory over the same database, run its
  alarm and verify the old connection is stale. Drain all seats and retire all links.

Each result is a version 1 offline settlement. The full check adds `network` counters and
a `lifecycle` summary for #1490 and #1491. The owner-only result omits network counters and
reports zero observers. The paired sockets independently count delivered physical data
and reply messages. Compare these counts to service meters. When a relay packs multiple
updates, `transport.batches` and `receivedBatches` count the logical work. `transport.messages`,
`receivedMessages` and `transport.replies` count physical envelopes for billing. Older
single-message transports omit both new counts. The drill also verifies every retired
motion node reports no active plan or links when that private read is available.
`actual.bytes` measures serialized fixture inputs and
`network.transport.bytes` counts the encoded inter-owner traffic. Private identifiers stay
inside the harness. The clock, retries and run ID vary by run. This short exercise measures
logical pose delivery and local recovery. It cannot establish sustained capacity, device
rendering, audibility, public authentication, geographic latency or provider charges.

## Supervise a private run and verify island drain

The isolated controller requires an independent cumulative cost sample before the first
lease. A trusted adapter sends `observe({run, startMs, at, spentMicros, tailMicros})` on
the private controller stub. Use #1490's cumulative quote against one fixed account
baseline. Include setup, lagging charges and teardown in the unbilled reserve. The
HTTP commands cannot supply readings. The observation must match this run and start
time, advance monotonically and be under 15 seconds old. Keep sending during drain.
Replayed readings never extend a lease. A missing feed stops the run independently of
operator heartbeats. The lease deadline never exceeds the current observation expiry.

The remaining allowance subtracts the larger of measured spend and settled generator
estimates, the full sum of outstanding slices and the unbilled reserve. Include any
independent generator expense missing from both estimates in that reserve. Preserve the
raw provider observations externally. Regressing cumulative spend or an observed overrun
stops the campaign. Zero remaining allowance or an unaffordable next slice starts
irreversible drain. The controller also initiates drain ten seconds before its deadline
(or immediately after start for shorter windows). Observations cannot preclude a
provider billing delay or an inaccurate reserve. A private terminal settlement carries
the last totals, sample count, longest interval and drain cause. A truncated workload
is not evidence of a successful capacity run.

Each accepted observation also updates the independent guard before the controller
confirms it. If that write is unanswered after one second, the controller sends the
same reading once more through a fresh stub, inside the original three-second limit.
The guard answers an exact repeat of its latest reading as it did the first time and
stores nothing. It refuses an older reading or a changed amount. The first answer
decides, a refusal included. The monitor counts these second sends as `costCopies`
when nonzero.
A private operations consumer can read `alerts(run)` from the guard stub
even after grant removal or campaign loss. It reports the peak observed spend plus
unbilled reserve, whether that peak exceeded the forecast or reached the $25 review
point, the last reading time, the guard's own time when it recorded that reading
(`lastCostRecordedMs`), terminal cause and cleanup status. A failed cleanup
stays pending, and after the final retry interval it is also marked blocked. A fresh
independent recovery readback can still clear it. The alert state follows the guard's retention
and expires on successful replacement or collection. Read it before replacing the grant.
There is no public alert route or delivery integration. A future authorized deployment
must supply the independent alert reader and budget for its polling and cost updates.

In the private staging operations host, create `venueWindow(env, runId, name)`
for a planned single-Room concentration. The named venue must be enabled with
`DESTINATION_CAPACITY` set to a decimal string from 33 through 1000. Only that
Room can report its actual seat limit. Numbered island homes remain at 32.
Call the returned sampler before arrival and after each observation, less than
15 seconds apart. Submit the final aggregate as the run's `venue` in #1490.
The `wire` counters include successful sends and application bytes with welcome,
legacy presence, venue roster, site roster and voice control subsets. Do not
sum the subsets into the total again. Retain failed send counts separately.
A changed wake, invalid scope, stale sample, missing field or counter reset
invalidates the window. Stop and retain the failed attempt. No socket names,
game contents, PINs or other private details belong in the receipt. Count the
reads in the provider total.

The separate `worker/src/island-drain.js` adapter belongs on the staging island side only.
After the operator fences admissions, stops generators, verifies cleanup and puts all
island shards in `MOVEMENT_HOST=drain`, call `islandDrain(env, runId)` privately. Each
of two passes checks both seat books, outstanding repairs, the 32 physical Rooms and
all configured motion nodes (32 to 64). It requires no remaining sockets, held or travelling seats, arrivals,
releases, cleanup tasks, active peers or links. There are at most six concurrent reads,
a four-second deadline per pass and a one-second pause. Budget for waking empty objects
and 132 direct calls at 32 owners. Add two per extra owner and two per enabled venue, plus any forwarding.
Keep the admission and venue flags enabled throughout both passes. The receipt names
the aquarium when admission is enabled, plus casino, sphere, studio and arcade when
enabled. Compare it with the pre-drain inventory. For a selective drain, leave
`MOVEMENT_HOST=partitioned`, set `DESTINATION_DRAIN` to the comma-separated Room names
and call `venueDrain(env, runId)`. This reads just those enabled venues and returns
zero homes. Both types require every sampled venue to have no remaining
occupants, pending doors or active locks. Never use that receipt for an island transition. A null result blocks the transition.
Reconcile actual providers and operator records separately. A receipt describes two
observations during an already fenced window and grants no right to redeploy or admit.
No island binding is available to the generator controller. No adapter is deployed.

## Phase B fixtures

`worker/src/crowd-budget.js` checks the run limits. `worker/src/crowd-fixtures.js`
issues a one-use proof for a leased slot. The private Room in
`worker/src/crowd-room.js` provides its own cast and checks admission.
`scripts/crowd-loopback.mjs` exercises the browser adapter locally with
in-memory signaling. It cannot establish provider quality or cost.

`scripts/phase-cases.mjs` lists the 19 cases in order. In the combined checkout, `node scripts/island-campaign.mjs --case 16-packed-inspect` rehearses a short local admission, movement, private Inspector and fence cycle. The crossing case verifies lab entry and return on the same socket. The lab cannot establish a casino or aquarium destination handoff. Rehearsals are offline and do not count toward the 15 or 30 minute holds. Record actual layout and occupancy independently of the requested radius. The two 64-player drills require separate socket-home and movement-owner observations.

The private controller binds each one-use ticket to its run, machine, lease, slot and publishing role with a per-run signing key. Only the private fixture Room may redeem it. The optional `--inspect` configuration adds a private Inspector namespace to a fresh partitioned Room deployment. Use the same flag throughout bootstrap and connection. No public viewer or island binding is provided.

The dedicated media deployment accepts the continuous `phase-b` profile with two publishers and a bounded receiver count. Use a different run ID and private grant from the protocol generator. Both consume the same campaign budget. A media slot is an independent synthetic identity. Its evidence does not prove that a public player's voice link follows a destination transfer.

Pass `--two-homes` or `--two-owners` after the checkout path and before optional `--inspect` and `--bootstrap` flags to select the corresponding private movement entrypoint. Use a fresh namespace for each. The unconstrained pool must still follow the normal soft threshold.

Chrome may count inbound RTP while delivering zero decoded samples. The private receiver keeps one muted media element per peer batch to drive the decoder, releases it on close and still requires each track's expected tone. No microphone, audible output or recording is used.

The private broker advertises a publisher only after the browser reports a connected transport. A lease expiring during the handshake closes the peer. Each continuous receiver starts gathering one set of local candidates while the broker requests the remote tracks. A receiver holds back the provider's addresses until the provider has accepted its answer, so a handshake never starts before it can be answered. No step extends the startup window.

For Phase B, `begin` opens every page under its lease and connects only the two publishers. In one run six connections opened together. The connection checks of three were answered at once and those of the others about a second apart, too late for a single five-second window. What held them back is not known. So each following `join` step lets the next two pages, in slot order, request their tracks and answer. It returns `joined`, the pages that have joined, and `late`, those of them still without a packet. A pair just joined usually counts as late, and no pair waits for another. Once all have joined, the step waits up to 1,500 ms for the missing packets, enough for a connection that comes a second late. Another `join` only waits again. The start is complete when all have joined and `late` is zero. Before that `rotate`, `prime`, `sample` and `quiet` end the run, and after it `join` does.

Renewals cover every slot from the first one on, so a page waiting for its turn holds the same ten-second lease as the others. A page halfway through joining refuses one. Between steps the registry holds `joined` plus two sessions and twice `joined` tracks, at least two. These runs show sustained voice after staggered joins. They do not show that all pages can connect at once.

For Phase B, accepting the SDP answer starts a check for inbound payload on every requested track. The first lease renewal can finish while that check is pending. After renewal, the private operator calls `prime` once, requires every browser to confirm and allows a full 1,600 ms of tone before the first sample. The five-second observation window still applies. Every sample reads fresh counters and fails immediately on a missing row.

For a metered Phase B deployment, pass `--case ID` after the layout and
Inspector flags and before `--bootstrap` to every protocol role. The renderer
checks the generator count and topology. Each eligible socket home persists
a reservation before forwarding each block of 128 input or selection units.
Input reserves one possible frame write and selection reserves a directory
read plus one call per owner group. A lost reply or a cold wake cannot
recover spent blocks. Exceeding a limit fails the exercise. Other writes,
including renewals and cleanup, still need their own allowances.

Each occupied home's private view reports cumulative input batches and
selection units used, including failed dispatches. On wake any unused
credit in a reserved block counts as spent. Reading the view consumes no
credit. A home that sends these calls over private links pays the same units
from the same blocks before each send, and again if it repeats one by RPC. A lost generator reports its machine number and a fixed reason,
including `restarted` when its durable start survived but its sockets did
not. It cannot resume a lost lease.

The per-home input and selection budgets are separate. At 16–48, 64,
80 and 100 players the budgets allow 18/80, 28/96, 34/112 and 40/128
units per second respectively. For the 15-minute holds the input allowance
covers 900 seconds plus 50 seconds for approach and teardown. The longer
crossing uses 48/144 for the entire signed interval. Selections always use
the full signed interval. Round each total up to a block of 128. These
are whole-run ceilings. They do not change generator cadence or discard
updates to stay within budget.

The private Worker configurations set a 30 ms CPU limit per invocation.
A failed media sample fences its cohort before returning an optional
failure category to the private operator. A failure has no result or lease.
Continuous synthetic senders request 32 kbps. This encoder setting cannot
bound all SFU egress. Include network overhead and cleanup in the independent
review. The protocol guard leaves a minute between its last two automatic
passes for expiring seats. The media guard waits 95 seconds between those
passes. For a fenced cohort below 40 pending sessions, the last two of
eight lookup attempts use 30-second intervals. This leaves time for delayed
provider responses before the last guard scan. Only terminal lookups count.
