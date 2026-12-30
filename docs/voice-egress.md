# Voice delivery experiment

[Issue #1489](https://github.com/OogaBoogaX/oogaboogaland/issues/1489) explores whether a listener can save traffic on voices they explicitly silenced. The browser can participate on staging. The pilot is disabled by default.

The separate island admission hook requires staging, `VOICE_VERIFY_ROOM=1`, #1484 island leases and the private `VOICE_RECEIVER` binding. All switches remain off by default. For active outside participants the island verifies listener and source grants before a provider pull and again before releasing its result. The island retains sole control of media. Only the current assignment keys and publication generations accompany the lookup. A failed lookup rejects the request, and an in-flight grant change sends newly allocated tracks through the existing retry queue. The island's consent checks remain authoritative across all venues and links. Passive sessions, Ooga Chat and other venues stay on the existing path. No player preferences enter this check.

Run `node scripts/voice-egress-demo.mjs` for the deterministic comparison and `node --test worker/test/voice-egress.test.mjs worker/test/voice-demand.test.mjs` for the contracts. Neither command requires a network or credentials.

## Answer validation

When a multiplayer release enables any of `VOICE_WIDE`, `VOICE_VERIFY_ROOM`, `VOICE_SUPPRESS` or `SITE_VOICE`,
the Room adds a one-use offer token to each pull requiring an answer. The existing page answers
through its serialized renegotiation request and echoes that token. Deploy the compatible page first.
The receiver keeps one pending offer in memory for 15 seconds. It checks the socket, receiver,
publication generations, live MIDs and current hearing plan before and after the provider accepts
the answer. A speaker who left, walked away or published again since the pull loses only that
track, and the provider must confirm its close before the answer can stand. Any other failure, a
timeout or, with `VOICE_VERIFY_ROOM=1`, any change retires that receiver through normal cleanup. A failed answer
or a pull or close without a usable reply gets a fresh receiver on retry, even if the Room has since
sent an empty peer list. An explicit capacity refusal, too many requests or a cleanup backlog keeps
the working tracks and retries the rest on the same session when the list changes or the slow timer fires.
The edge limits an account's voice requests (`VOICE_LIMITER`). Past `PASS_FREE` of them in a minute the
page leaves a gap after its last request before it takes up the next changes, all of them at once. Each
further request adds `PASS_STEP_MS` to the gap, up to `PASS_GAP_MS`.
A receiver just rebuilt takes its voices without that gap, and a publication that changed during its pull rebuilds nothing.
A pass that waited leaves a lost receiver to its rebuild and asks nothing while the socket is down.
A replacement with an empty list keeps the slower retry delay until a nonempty plan
succeeds. No audio is sampled.

A pause by itself changes only the private Room routes. It sends no public roster update.

In verification mode both local and remote outside sources require a live movement grant. The
publishing Room in #1497 supplies the remote proof with its authorized publication and the receiving
Room independently confirms it with the private authority. The browser sees neither grant nor
provider session. A renewal can complete during allocation only with the same movement
key, epoch, listener role, publication version and voice revision. Until its reply the grant
being renewed counts to its own end. A remote proof is a copy that no renewal reaches, so the
authority's reply decides whether its grant has ended. An answer is checked with proofs fetched
for it. Linked partners on different floors still require reciprocal consent. A pause silences
links in both directions.

## The nearest voices

`VOICE_NEAREST` (24 in both configs) limits how many voices each listener receives at once, not whom they may hear.
See **The nearest 24** in [auth-and-presence.md](auth-and-presence.md). Traffic then grows with the crowd rather than
with its square. Each change costs a pull with its answer and later a close. The page chooses every two seconds and when
the room's list changes, and its queue spaces the requests out (`paced`), so walking through a crowd stays inside
`VOICE_LIMITER`. `worker/test/voice-nearest.test.mjs` holds that.

## Explicit listener silence on staging

Set `VOICE_SUPPRESS=1` only for an authorized staging trial. An active outside receiver gets
`suppress:true` on its normal voice plan. The browser keeps the entire authorized peer list for
microphone gating. Its existing local mute, per-speaker volume zero and all-players volume zero
take effect immediately. The same serialized receiver queue then closes those tracks. Undoing
silence requests every newly audible source on the next pass. A low positive level, distance,
publisher silence, duel state or movement owner never removes a subscription. Passive receivers
and other venues keep the default delivery policy.

An active stream stays subscribed for five seconds after explicit silence. A quick unmute
therefore uses the same track without negotiation. Loss of authorization or a new generation
always overrides this grace period. When a removed voice becomes wanted again, failure to
receive its media stream within 750 ms disables suppression for this page and restores all
eligible subscriptions. These times are experiment settings. Stream arrival cannot prove
intelligible audio or recover speech missed while unsubscribed. Leave suppression off for
continuous media until controlled listening confirms first-syllable and meter behavior.

Use `VOICE_SUPPRESS=drain` or switch off and reconnect to restore full subscriptions. A Room
wake reissues the plan to surviving pilot sockets even with no change of speakers. Playback still
honors the local controls. A withdrawn subscription has no live speaking meter. Unmute may need
an extra negotiation before speech resumes. Verify both with real devices before enabling.

## Large island receivers

A Room with wide receivers enabled sends `wideVoice: true` in its welcome.
`worker/src/room-voice-receiver.js` checks which outside tracks the account
may pull. `worker/src/receiver-state.js` keeps a checkpoint per receiving
session outside the WebSocket attachment. It stores no audio or provider answers.
Individual cleanup records keep their retry order across a wake, so sessions
that used up the previous pass wait behind those it never reached.
The page accepts audience totals through 2,304 for that connection and through 1,024
otherwise. Each welcome replaces this choice. The audience count controls whether a
lone microphone stays silent and grants no right to subscribe.

With `VOICE_WIDE=1` on staging or an opted-in production release, the island can admit up to 1,200 subscriptions on an existing
receiver. The page negotiates each batch of at most 64 before requesting the next, rechecks
withdrawals between batches and closes in batches too. A refused publication remains an error
and uses the existing retry path. The default Room and the isolated service still admit 64.

With the #1497 planner, each pull and SDP answer checks only its own batch of source IDs
before and after provider work. These are live authorization checks even when the listener
has a shared venue list. The browser maps each arriving MID directly to its subscription.
Repeated tracks replace their audio nodes. Closing a track removes its lookup and blocked
playback state. A burst of list changes queues one follow-up behind the active negotiation.
The newest list still mutes withdrawn sources immediately.

To keep the socket attachment bounded the staging Room stores the receiver's current MID map
separately by opaque receiver key. Pose writes reuse the checkpoint. A wake restores the map
before any socket can store over it. If the checkpoint is missing, the Room retires the unknown
session and tells that listener to reopen on the next retry. Stop and disconnect
queue cleanup before removing the record. Retirement drops the per-speaker generation
bumps with the track map before the socket is saved. One cleanup pass closes every batch of 64 tracks within
its 20-second budget. A voice request waits for one batch and the rest follow it. A cleanup record
that cannot be read resets the Room, so a later save cannot drop the closes it still owes.
Small Rooms store a manifest and one slot per receiver in the same write. An enlarged destination
uses one cleanup record per outstanding session and a threshold of two jobs per admitted seat.
Only changed sessions are written. Recovery reads 32 records at a time, even during a drain.
When an alarm runs out of time partway through the cleanup queue, the
Room requests another pass in two seconds for the sessions it has yet
to reach. After that round, outstanding failures keep the usual sweep
interval. A timeout or a 425 response leaves the job pending.
Use `VOICE_WIDE=drain` to recover outstanding records before disabling.
A local 999-source test covers allocation, wake, close and retirement. Another verifies recovery
of 2,000 synthetic cleanup jobs and a one-record update. A separate page check exercises sequential
SDP answers with a fake peer connection. Neither establishes browser, relay, SDP size or provider
capacity. Keep the staging switch off pending resource and privacy review.

## Why separate eligibility and delivery

In `src/js/voice.js`, `setPeers` keeps the room's eligible IDs and publication generations. `gate` uses that list or the room's listener count along with outdoor audience state to decide whether to enable the local microphone. `apply` reconciles receive subscriptions against the list. `heard` controls playback for the current generation, local mute and duel preferences. `withinRange` handles links, table and rail behavior, crossings and radius. `setPreference` updates playback and gain while keeping the subscription. Silencing playback alone gives no byte count.

`receivePlan` in `scripts/voice-egress.mjs` compares the current authorized publications with the receiver's subscriptions. The default control requests every eligible source. Passing `true` as the fourth argument withholds only a per-listener explicit mute or exact zero volume. Reverting that argument restores the control. The next plan requests newly audible sources immediately. Publisher mute, quiet speech, duel mute, master gain, distance, venue and owner never remove an eligible track in this experiment.

Never feed reduced packet demand into `gate` or a server authorization check. Keep immediate local muting and gain on every change. Close obsolete generations before pulling replacements and check the latest plan after asynchronous work, before playback. A short-lived overlap of the same source and generation counts once. Conflicting generations require a fresh authoritative snapshot. A plan over the receiver limit reports the full demand and cannot be executed as a partial success.

## Reconcile a receiver

`worker/src/voice-demand.js` owns the shared planner. Construct `voiceDelivery(authority, { preferences, suppress, signal })` once per receiver. The authority exposes the private #1484 methods `delivery`, `drop`, `pull` and `answer`. The resulting function takes the current authenticated assignment key. It obtains fresh demand after every provider operation and closes obsolete generations before replacements. The page cannot supply a provider reference or a grant.

The pilot uses only synthetic preferences. `preferences()` returns the current projection and `suppress()` enables withholding only on literal true. Revert the switch and sync again to restore all eligible demand. Keep real preferences on the device. The signalling callback maps an ID, generation and MID and returns an SDP answer if an offer is present. It must observe the receiver deadline and leave playback gated until current permissions and device choices are checked.

The result contains status and aggregate counts. `ready` means the plan agrees with the current subscriptions. It cannot prove intelligible audio. `busy` and `cleanup` require the host to finish pending work. On `stale`, recover the committed assignment. On `retry`, back off with jitter and honor the original test deadline. Each call allows at most 128 operations to replace a receiver once. `capacity` preserves legitimate existing subscriptions and rejects a partial fill. A separate flag reports when restoring all silenced tracks would exceed capacity.

## Private movement transport

Run `node --test worker/test/voice-transport.test.mjs` for delayed replies, handoff, partial failures, expiry and capacity. The tests use a local binding double. There is no route or binding in the public page Worker.

The staging caller may wrap the planner with `voiceTransport(env, { preferences, suppress, signal })` from `worker/src/voice-transport.js`. It requires `ENVIRONMENT=staging`, the explicit `VOICE_DEMAND=1` switch and a private `VOICE_RECEIVER` binding targeting the `VoiceReceiver` entrypoint of `oogaboogaland-voice-staging` in #1497. This receiver-only binding cannot grant access or publish a microphone. Keep the control entrypoint and all provider references with the trusted opt-in host.

1. Construct one instance for the receiving connection. The host uses the confirmed directory assignment and voice service epoch to call `install({ key, epoch, expiresAt })` after each successful refresh. A repeated owner generation renews the deadline. A new generation supersedes the previous one and fences late replies. A different authenticated session or service epoch needs a fresh transport.
2. Run `sync()` after install and whenever an assignment or preference changes. A move during a sync cancels the pending wait and rechecks the new owner. The client keeps already mapped publications across a transfer. On a missing acknowledgement, it reads subscriptions before retrying and closes unmapped tracks. The provider may still finish a cancelled call, so the authority also guards its own commits.
3. `signal(track, abortSignal)` must abandon stale device work on abort. It only handles signalling. Continue to check current grants and local controls before enabling playback. Never transmit volume or mute settings. The staging fixture uses a synthetic preference projection. Real device preferences remain outside the service.
4. A sync spends at most 32 service calls and four attempts, with jittered backoff. The call budget reserves space for an offer answer. Yielding reports `retry`, so schedule another sync while the lease remains valid. The returned aggregate counts include attempts whose replies were lost. A full receiver may require multiple syncs. A capacity failure remains explicit.
5. On teardown call `stop()` and independently revoke the authorized binding through the trusted host. Stop immediately fences signalling. The server alarm remains responsible for abandoned sessions.

## Interpreting the fixture

One receiver has seven eligible sources for four simulated seconds. It locally mutes one and turns a second down to zero, restoring them separately. The fake provider takes no time to close or pull a track.

| Synthetic quantity | Control | Candidate |
| --- | ---: | ---: |
| Eligible track seconds | 28 | 28 |
| Subscribed track seconds | 28 | 25 |
| Audible track seconds | 9 | 9 |
| RTP payload plus header bytes | 139,200 | 119,400 |
| Pull batches | 1 | 3 |
| Close batches | 0 | 1 |

The difference comes entirely from fabricated counters. It establishes that the accounting sees both the removed traffic and added setup work. The fixture cannot establish a saving, absence of clipping, or restoration time for real listeners.

For capacity sensitivity, `deliveryModel` takes distinct publisher and receiver populations and subtracts only participants in both roles. With 200 in both, each needs 199 incoming tracks. The existing 64-track receiver guard prevents this case even if an API could split the requests. Delivering all 39,800 subscriptions at an assumed 48 kbps continuously would move 859.68 decimal GB in an hour before additional overhead. A temporary mute that drops demand below 64 does nothing to establish capacity after unmute.

## Measurement contract for synthetic runs

1. Create one `egressWindow` per fixed trial with millisecond start and end times and independent publisher and receiver counts. Split an observation whenever eligibility, generation, subscription, preferences, audibility or synthetic speech changes. Keep the same seed, participant layout, devices and network profile for the control and candidate.
2. Supply `observe(state, before, after)` with interval duration `ms`, explicit booleans `eligible`, `subscribed`, `audible` and `speech`, and only the classification flags needed for that interval. Derive audibility from a controlled listening check independently of inbound counters. The harness owns stream matching and must submit each interval once. Never collect human audio, speaking histories, SDP, network addresses or preference profiles.
3. Pass inbound RTP counter projections from the same stream, using cumulative payload and header byte counts, packets received and lost, concealed samples and the most recent jitter in seconds. Omit both projections for an unsubscribed track with no traffic. An interval with a reset payload counter or replaced stream is invalid. Missing headers or invalid intervals prevent reconciliation. Loss and concealment coverage are explicit. Arrival means a positive payload delta anywhere in the interval.
4. Each interval has one reason, in priority order of ineligible, explicit local mute, zero volume, duel mute, publisher mute, range, speech and quiet. Linked sources bypass range. Context is a second breakdown in priority order of linked, OC, venue and local. Never sum across both breakdowns. The report retains only aggregates.
5. Call `report({ start, end, bytes })` only with the matching provider window and the same traffic scope. Browser RTP totals exclude other protocol and relay overhead. A discrepancy is a reconciliation task. No provider reading means unknown egress. Incomplete coverage, duplicate playback, forbidden audio or traffic, or missing expected speech invalidates the comparison.

## Isolated browser matrix

With the combined #1482 deployment the trusted host creates a
`voiceRun({run, scenario, machines, deadline, environment, controller, inventory})`
from `worker/crowd/voice-run.js`. Pass the isolated operator bindings and the
exact immutable plan. Its `begin(open)` calls the supplied private
`open(machine, slot)` for each slot, waits for all 200 publishers or listeners
to be ready and only then starts subscriptions. The host opens each assigned
driver's `matrixAudio` using the approved media plan and its slot capability.
Renew every generator concurrently under the ordinary controller budget.

Call `change()` on the operator schedule to rotate active synthetic speakers
every three seconds. Call `change(true)` for full silence. After allowing for
the analyser and the measured link delay, await `sample()` for aggregate tone
counts and cumulative RTP payload plus header bytes. Missing or reset counters,
wrong tones, unexpected sound and missed deadlines stop the run. Log only
aggregate results, account for missing speech and never retain browser stats
identifiers. After ten minutes end the measurement and drain the controller.
Use `stop()` on cancellation and verify the independent cleanup receipt in
either case. None of this code runs in a player's page.

For Phase B each synthetic marker sits halfway between its two accepted
frequency bins. A wrong marker still ends the run immediately. The operator
sees one aggregate category. `wrong-near` means the peak was one bin outside
the accepted pair. `wrong-publisher` puts it in the other publisher's band, which
alone cannot identify its source. `wrong-other` covers the remainder and
`wrong-mixed` means the receivers saw different categories. No receiver,
source number, frequency or level is recorded.

## Release gates

Run the independent #1482 and #669 matrices with real encoded synthetic signals before activation. Verify first intelligible audio after unmute, low-volume starts, double talk, interruptions, speaking marks, levels, per-player controls, stage and table boundaries, repeated setup and teardown, and publication replacement on weak links. Include Safari, Chrome, phones, Bluetooth, device switches and battery and thermal measurements. Preserve continuous subscriptions if restoration or speaker indicators regress. Publisher suspension, distance-based prefetch, codec changes and a new transport are outside this experiment.

## Phase B browser subset

The private `phase-b` scenario accepts 2, 4, 8, 16, 32, 48, 64, 80 or 100 independently leased browsers. Exactly two publish distinguishable synthetic sources. Here `begin(open)` subscribes nobody. Each `join()` subscribes the next two browsers, the second 200 ms after the first, and returns `joined` and `late`, the joined browsers still without a packet. Once all have joined it waits up to 1,500 ms for those. Repeat it until all have joined and none is late. Rotate the active source every three seconds, allow the decoder to settle, then sample every receiver including the silent publisher. Include a quiet interval for unwanted audio. Missing, unexpected and wrong sources stop the drill. Renew the underlying leases separately. A deadline or a lost renewal closes peers, and the private inventory must independently confirm cleanup.

Failed samples can report a fixed category for a clock violation, invalid RTP
counters, an unexpected signal, a wrong source or a missing signal. No slot
identity or browser error text is included. The speaker and silence checks
remain mandatory.

Phase B listeners share the operator's network connection. Each asks Chrome
for a 1,000 ms `jitterBufferTarget` to keep playing during a brief stall.
Chrome ignores the target for a stream that the offer does not name. When an
audio section has no `a=ssrc` line, the page takes the number from the report
that shows the first payload and applies the completed offer to itself once
more. The provider sees no second exchange. If the number changes later, the
reading is invalid.
Chrome can buffer less, especially at startup. One local trial measured
635 ms on the fourth reading and another measured 983 ms on the tenth.
All checks apply from the start. The 200-receiver scenarios and normal
player audio retain their original settings. These trials cannot establish
the latency a player hears.

A tone check looks at the last 8,192 samples a page has played. Each sample also
covers all the time since the one before it, on every track, in quiet intervals
too. A track whose decoder made up at least 8,192 samples in that time stops the
run with `concealed`, even if its tone is back. It makes up sound that came too
late and sound that never came.

Each Phase B browser must supply the combined observation. Separate tone and byte
readings cannot certify playback quality. Each receipt gives the highest count of concealed samples (`concealed`),
the highest increase in packets lost (`lost`) and the lowest average wait
for playout in milliseconds (`buffered`) across all tracks. The first read
sets the baseline for the two counts. A repeated or missing track, missing
counters, or a decrease in cumulative concealment, emitted samples or buffer
delay invalidates the reading. Loss can decrease when a packet arrives late.

Review every increase of nine or more lost packets. Nine 20 ms packets span
180 ms. The decoder may only report the gap on the next observation. If the
last reading shows nine or more lost, accept the case only with evidence
that reordering alone caused that count. Never add another observation.

For a missing marker, the browser checks the expected track in the same
RTP report used to count bytes. The operator sees `missing-<kind>-<extent>`
when details are available. For example, `missing-gap-one` means one
listener missed the tone and its last packet was at least one analyser
span old (8,192 samples, about 171 ms at 48 kHz). A fresh packet on a
different track cannot hide that gap.

If no gap is visible, `late` means the decoder concealed at least 8,192
samples on that track since the previous observation. A packet can arrive
during the stats read and carry a time just after the report timestamp.
The concealment count still applies. Otherwise `recent` requires a known,
nonnegative packet age shorter than one analyser span.
`track` means the track was absent, ended or muted. `context`
means the audio context was not running. `unknown` covers unavailable
details and `mixed` combines different reports. The extent is `one`,
`some` or `all` of the expected listeners, with `one` taking precedence.
The browser keeps track identifiers and timestamps local. Every missing
marker stops the run on its first observation.

Allow up to 31 minutes for the long crossing drill. The six original scenarios still require 200 receivers and their original ten-minute limit. A virtual browser verifies routing and decoded synthetic audio. Microphone quality, physical devices, human intelligibility and public zone permissions need separate evidence.
