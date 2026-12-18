# Voice delivery experiment

[Issue #1489](https://github.com/OogaBoogaX/oogaboogaland/issues/1489) explores whether a listener can save traffic on voices they explicitly silenced. The Worker module runs privately with synthetic preferences and counters. No public route, browser, codec, provider or permission changes.

Run `node scripts/voice-egress-demo.mjs` for the deterministic comparison and `node --test worker/test/voice-egress.test.mjs worker/test/voice-demand.test.mjs` for the contracts. Neither command requires a network or credentials.

## Why separate eligibility and delivery

In `src/js/voice.js`, `setPeers` keeps the room's eligible IDs and publication generations. `gate` uses that list or the room's listener count along with outdoor audience state to decide whether to enable the local microphone. `apply` reconciles receive subscriptions against the list. `heard` controls playback for the current generation, local mute and duel preferences. `withinRange` handles links, table and rail behavior, crossings and radius. `setPreference` updates playback and gain while keeping the subscription. Silencing playback alone gives no byte count.

`receivePlan` in `scripts/voice-egress.mjs` compares the current authorized publications with the receiver's subscriptions. The default control requests every eligible source. Passing `true` as the fourth argument withholds only a per-listener explicit mute or exact zero volume. Reverting that argument restores the control. The next plan requests newly audible sources immediately. Publisher mute, quiet speech, duel mute, master gain, distance, venue and owner never remove an eligible track in this experiment.

Never feed reduced packet demand into `gate` or a server authorization check. Keep immediate local muting and gain on every change. Close obsolete generations before pulling replacements and check the latest plan after asynchronous work, before playback. A short-lived overlap of the same source and generation counts once. Conflicting generations require a fresh authoritative snapshot. A plan over the receiver limit reports the full demand and cannot be executed as a partial success.

## Reconcile a receiver

`worker/src/voice-demand.js` owns the shared planner. Construct `voiceDelivery(authority, { preferences, suppress, signal })` once per receiver. The authority exposes the private #1484 methods `delivery`, `drop`, `pull` and `answer`. The resulting function takes the current authenticated assignment key. It obtains fresh demand after every provider operation and closes obsolete generations before replacements. The page cannot supply a provider reference or a grant.

The pilot uses only synthetic preferences. `preferences()` returns the current projection and `suppress()` enables withholding only on literal true. Revert the switch and sync again to restore all eligible demand. Keep real preferences on the device. The signalling callback maps an ID, generation and MID and returns an SDP answer if an offer is present. It must observe the receiver deadline and leave playback gated until current permissions and device choices are checked.

The result contains status and aggregate counts. `ready` means the plan agrees with the current subscriptions. It cannot prove intelligible audio. `busy` and `cleanup` require the host to finish pending work. On `stale`, recover the committed assignment. On `retry`, back off with jitter and honor the original test deadline. Each call allows at most 128 operations to replace a receiver once. `capacity` preserves legitimate existing subscriptions and rejects a partial fill. A separate flag reports when restoring all silenced tracks would exceed capacity.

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

## Release gates

Run the independent #1482 and #669 matrices with real encoded synthetic signals before activation. Verify first intelligible audio after unmute, low-volume starts, double talk, interruptions, speaking marks, levels, per-player controls, stage and table boundaries, repeated setup and teardown, and publication replacement on weak links. Include Safari, Chrome, phones, Bluetooth, device switches and battery and thermal measurements. Preserve continuous subscriptions if restoration or speaker indicators regress. Publisher suspension, distance-based prefetch, codec changes and a new transport are outside this experiment.
