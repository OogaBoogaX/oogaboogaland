# Multiplayer cost forecast and reconciliation

[Issue #1490](https://github.com/OogaBoogaX/oogaboogaland/issues/1490) tracks this part of
[the scaling plan](https://github.com/OogaBoogaX/oogaboogaland/issues/1480). All examples use
synthetic data and USD. The calculator only reads local files and prints results. It has no
provider credentials, grant issuer, spending authority or stop mechanism.

```sh
node scripts/island-costs.mjs
node scripts/island-costs.mjs --json
node --test scripts/island-costs.test.mjs
node scripts/island-costs.mjs --reconcile /path/to/local-record.json
```

## Price sheet and account scope

The December 2026 scenario in [the model](../scripts/island-costs.mjs) uses the following inputs.
Verify the account contract, region, quotas and other users of the allowance before each decision.

| Meter | Planning rate and allocation |
| --- | --- |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | First 1M requests and 400,000 GB-s included. Round each positive excess up to whole millions at $0.15 and $12.50 respectively. Count ordinary requests and RPC individually, each received WebSocket message as 1/20 for billing. |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | $5 per account-month. $0.30 per million requests above 10M and $0.02 per million CPU ms above 30M, proportional to excess. |
| [Realtime](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) | $0.05 per decimal GB of billed egress beyond 1,000 GB shared across SFU and TURN. Use the provider's billed path. Exclude SFU ingress. |
| [Generators](https://www.digitalocean.com/pricing/droplets) | The issue assumes $0.25 per VM-hour. Replace it with a quote and add [billable transfer](https://docs.digitalocean.com/platform/billing/bandwidth/) separately. |

Use one account baseline per billing period across island, OC, staging, production and other projects.
Split at month boundaries. `sum` combines raw meters before rounding. `quote(units, { prior })`
prices the account with and without those units, so partially used blocks count correctly. For the
whole account use `includePlan: true` once. For an incremental campaign leave it off. The cost per
player-hour uses actual player-hours for that window and is null when nobody was connected.

## Make a forecast

Production defaults to a 720-hour month, average occupancy of 25 per partition and four additional
awake objects. Half the players move at 10 Hz. Each player sends 0.5 other messages per second,
uses 20 ordinary object requests and 120 Worker requests per hour, with 5 ms CPU per Worker request.
Each partition sends 20 batches per second to one relay. RPC shares of 1, 0.1 and 0 model three
alternative transports. Keep delivered detail constant. The billing ratio never reduces modeled CPU.
Measure downstream hops, reconnects and any extra awake time caused by sockets.

The JSON report includes light, moderate and heavy voice scenarios. Moderate means 30% receiving
four delivered tracks at 24 kbps each, averaged over quiet and speech. Replace the defaults with
measured occupancy buckets. For example, to model a month with shorter busy periods, import
the functions from a local module or run Node with `--input-type=module`.

```js
import { production, quote, sum, voice } from "./scripts/island-costs.mjs";
const units = sum([
  production({ players: 100, hours: 690, rpcShare: 0.1 }),
  production({ players: 500, hours: 30, rpcShare: 0.1, audio: voice.heavy })
]);
console.log(quote(units, { includePlan: true }));
```

The #1482 campaign illustration excludes the optional 80-player step. The following placement
reconstructs the quoted 9,421,600 object requests and 52,992 GB-s. The issue does not uniquely
specify that placement. It uses one owner for each initial 15-minute step, two for the 100-player
crossing, then one per 40 players rounded up. The 32-seat comparison adds owners where needed.
Four shared objects remain awake in each run. Allow 10 setup requests per player, 10 incoming
messages per second per player and 20 coordination RPC per owner per second.

| 12.5-hour alternative | Unused allowances | Exhausted allowances | Limitation |
| --- | ---: | ---: | --- |
| Illustration | $44.68 | $70.47 | 14 runs exceed 32 seats per owner. One needs 199 incoming tracks. |
| 32 seats | $44.98 | $70.77 | Still needs 199 tracks. |
| Reduced last audio case | $29.68 | $48.88 | 16 tracks instead of 199. Still exceeds 32 seats. |
| 32 seats and reduced audio | $29.98 | $49.18 | Changes both workloads. Cannot demonstrate full delivery. |

The voice case with 199 incoming tracks exceeds the current 64-track receiver limit. Reducing it
is a separate comparison. The generator assumptions are 200 lightweight clients or 10 media
clients per VM, reducing media density above 20 tracks. Round each pool up separately, include ten
minutes of setup per machine per job and count local devices separately in the run record. The
illustration needs 173.33 VM-hours, including up to 200 machines at once. Recheck actual supply.
For a slower generator try `campaign({ media: 5, kbps: 64 })`. No scenario proves capacity.

## Reconcile a local run

The following complete example uses fabricated aggregate observations. Save it outside the repository.
Use a synthetic run ID, matching epoch millisecond boundaries and the same prior usage for both estimates.
A missing meter makes the comparison incomplete. Only enter zero when known or explicitly assumed
for a forecast. Do not include identities, audio or per-connection logs.

```json
{
  "prior": { "playerHours": 0, "objectRequests": 1000000, "durationGBs": 0, "workerRequests": 0,
    "cpuMs": 0, "voiceGB": 999, "vmHours": 0, "transferUsd": 0, "otherUsd": 0 },
  "forecast": { "runId": "fixture", "startMs": 100, "endMs": 3600100,
    "units": { "playerHours": 10, "objectRequests": 0, "durationGBs": 0, "workerRequests": 0,
      "cpuMs": 0, "voiceGB": 1, "vmHours": 2, "transferUsd": 0, "otherUsd": 0 } },
  "observed": { "runId": "fixture", "startMs": 100, "endMs": 3600100,
    "counters": { "ordinary": 3, "rpc": 7, "received": 100,
      "otherUnits": { "playerHours": 8, "durationGBs": 0, "workerRequests": 0,
        "cpuMs": 0, "voiceGB": 3, "vmHours": 3, "transferUsd": 2, "otherUsd": 1 } } }
}
```

The example forecasts $0.50 and observes $4.00 across eight player-hours. The $3.50 difference
covers $0.15 in requests, $0.10 in media, $0.25 in VM time, $2 in transfer and $1 in other charges.
Use either `observed.units` with already billed request units or the disjoint counters shown above.
Count handshakes in ordinary requests. Attribute retries, replies and relay hops to the actual
transport. Include cold starts, idle sockets, failed attempts, recovery and teardown in measured
duration, CPU and machine uptime. Keep a separate breakdown of [D1](https://developers.cloudflare.com/d1/platform/pricing/),
SQLite, R2, logging, game, private venue and other costs behind `otherUsd`. Avoid counting a
metered cost again. The staging illustration assumes no incremental charges for these or for
Worker requests, CPU and generator transfer. Unmodeled costs can exceed either estimate.

## Operator review

- Attach the run ID, seed, build, identical delivered detail, price sheet, account allocation,
  forecasts and cleanup plan. Compare #1481 traffic, #1486 delivery and #1489 provider windows.
  Investigate differences before crediting savings. Reject a cheaper result that loses quality.
- Review each standalone run at $25 and campaigns at $150. These are proposed review points.
  Each standalone estimate assumes exhausted allowances and a fresh block. Never add these
  rounded estimates together. Review larger runs, real media and quota changes separately.
- Before any live test, verify #1482's independent deadline, budget stop, identity and grant expiry,
  orphan machine cleanup and spend alerts under controller loss. Preserve aggregate evidence and
  report test spend, monthly projection and unresolved costs to #1491. No live run is authorized here.

## Reconcile the controller with rollout evidence

`node scripts/island-costs.mjs --settle FILE` accepts the version 1 JSON produced by #1482's
`--metered` offline rehearsal. This shortcut keeps `source` set to `offline`. It compares a
10 Hz fully occupied minute against the local parser's accepted frames and active player time.
The rehearsal has zero provider charges. Its illustrative monthly projection uses the player
count and standard production defaults. It can exercise imports in #1491 and cannot clear a gate.

For a future staged gate supply a JSON object with these fields.

- `prior` is the account baseline shown above. `rates` may override the full price sheet.
- `month` is an array of production inputs with explicit `hours` adding to 720. The monthly quote
  uses its own full account allowance and plan fee. Keep the production projection separate
  from the incremental cost of a staging attempt.
- `runs` contains one or two chronological entries, each with `settlement` from the private
  controller, a `network` window and `forecast` and `observed` in the reconciliation format above. Supply the
  distributed layout first when comparing two cases. Match the run ID, seed, window and
  settled active player time. Use metered provider traffic, including handshakes and retries.
  Supply paid machine hours covering at least the settled lease time, with setup and cleanup
  allocated to that run. Local unpaid fixtures belong in the offline path.

For #1494's separate protocol-only Worker configuration the controller records
`generatorHost: "durable-object"`. Include `observed.generators` with the assigned
`machines`, counted `pulses` and provider `durationGBs` for those generators.
The counters are subsets of the observed totals. Their object duration must
cover the leased time at 0.128 GB and each pulse must have a measured request.
Keep any additional control, admission, monitoring, teardown and bootstrap usage
in the full provider totals. Do not add VM hours for a Durable Object. Forecast
one pulse RPC per generator every 100 ms in addition to socket traffic,
coordinator requests and any private service charges. For example, two generators
for 15 minutes need 18,000 pulse requests plus 230.4 GB-s of generator uptime,
before setup, idle tails and other service costs.

Only fully participating drained runs without pending reservations can produce evidence.
Archive interrupted runs separately and include their billed usage in the next baseline.
Use one billing month and account for a pair. The second comparison starts from prior usage
plus the first observation. `reports` preserves the price sheet, units and deltas. `cases`
keeps controller estimates and ceilings alongside independently quoted forecast and observed
costs. Investigate discrepancies, including controller underestimates. `exceedsCap` records
an overrun even if credits keep the combined gate under budget. The CLI reports evidence
for review. It neither enforces a live stop nor authenticates provider records.

## Private live cost observation

`node scripts/island-costs.mjs --observe FILE` prices one local JSON input without sending
anything. On a trusted host, `reportCost(controller, input)` forwards the same allowlisted
aggregate to #1494's private `observe` method. There is no token, grant, HTTP route or
provider connection in this module. The operator must verify account entitlements, choose
the run baseline and supply trusted measurements. Never use a public client as the source.

- Supply `runId` (32 lowercase hex characters), the controller's `startMs`, measurement
  time `at` in epoch milliseconds, the same `prior` and optional `rates` as settlement.
  Use cumulative `counters` from run start in the disjoint provider format above. Include
  setup allocated to this run. Do not add outbound frames to received totals.
- Supply `tail` in the same units as `prior`. Include conservative unbilled usage through
  the next update and a safe stop, e.g. delayed provider charges, retries and machine
  teardown. Reprice the reserve after observed usage. Each quote rounds up to integer
  millionths of a dollar. Never deduct estimated future credits.
- Send before the first lease and frequently enough that the most recent accepted reading
  stays under 15 seconds old, including during graceful drain. A refusal is an error.
  The receipt confirms observation only. The controller may have stopped on a hard breach.
  If the provider feed is too slow, keep the system disabled.
- The final staged settlement requires the controller's `monitor` summary. Reconcile the
  last sample against the final provider quote. Positive `uncoveredMicros` means final
  spend exceeded the last observed spend plus reserve. Revisit the reserve before advancing.
  A cost-triggered drain is also flagged separately from a completed planned workload.
- For partitioned rollback, add the two-pass `islandDrain` receipt beside the matching
  run's `settlement`. Begin after the independent cleanup receipt. Wait for all scans to
  finish before starting the next case. Include this control traffic in provider totals.

## Account for network failure and recovery

A staged settlement needs the independent guard's positive `cleanup.attempts` and
`cleanup.confirmedMs` at or after the end of the run and before the next case starts.
Bill setup and recovery to the same run even when teardown finishes later. Keep synthetic
inputs on the offline path. Version 2 reports leave cleanup and network evidence null
for that path.

Provide this shape in each staged run's `network` field. The numbers below are fixtures.

```json
{
  "runId": "11111111111111111111111111111111", "startMs": 60000, "endMs": 120000,
  "transport": { "opens": 2, "messages": 110, "batches": 410, "bytes": 7000, "replies": 120,
    "failures": 1, "baselines": 3, "reconnects": 1 },
  "balancing": { "repairs": 0, "moves": 1, "overflows": 1 },
  "receivedMessages": 100, "receivedBatches": 400, "fallbackRpc": 2
}
```

- Cover the same complete run at both ends. Collect the sender's link counters, including
  reconnects within successful opens, enqueue failures and full snapshots. Replies can include
  resynchronization requests. Count `receivedMessages` at the receiving objects. Keep failed
  sends separate. Set each counter to zero only when verified, including a disabled transport.
- A physical WebSocket message carries one through eight logical batches. The receiving
  side counts each envelope once for billing, even if it holds eight updates. `messages`
  and `receivedMessages` count physical data messages sent and received. `replies` is
  also physical. `batches` and `receivedBatches` count logical updates. Capture the
  whole drained window. Reject partial counters or unexplained losses. Older uncombined
  records may omit both `receivedMessages` and `batches` together only for comparison.
- Read `counts.balancing` at drain for outstanding repairs. Include successful automatic moves
  and new overflow owners over the run. Never sum repeated snapshots of the pending repair count.
  A positive repair count is preserved so the release gate can stop promotion.
- The example accounts for two opens, two fallback RPC calls and 220 received messages in
  both directions, or 15 request units already inside provider usage. The 110 enqueued sends
  are diagnostic. Reconnects, snapshots and failed attempts receive no extra assumed charge.
  When using provider counters each category must cover the corresponding network subset.
- The comparison replaces just those 15 units with 402 hypothetical RPC units (one per
  delivered batch plus two fallback calls), preserving all other usage and the same prior
  account baseline. A positive `comparison.differenceUsd` means the RPC alternative costs more.
  Both layouts share the same rounded blocks. Verify CPU, connection duration, idle wakes,
  recovery and delivered quality independently before treating that difference as savings.

## Account for large venues

A production interval can include a `venues` array with at most one row per
enabled public destination. For example, a hypothetical Arcade interval adds
`{"name":"arcade","capacity":200,"players":150,"gameplayRpcHz":3,"crossingRpcHz":2,"observationHz":0.2,"transferUsd":0}`.
Supply the actual additional received RPC rates per second and incremental
transfer charge in USD for that interval, including explicit zeroes.
One Room remains awake for each listed venue throughout the interval.
Split intervals to represent idle periods. Exclude those Rooms from `awake`.
Keep all numbered island seats and the original total player count. Voice,
player-hours and incoming movement are counted once. A venue's outbound
motion bytes do not receive an extra inbound request charge.

For measured staging cases include the last private #1494 observation as
`runs[i].venue`. Its single-authority window must fit the run, match a venue
in the full drain receipt and have continuous observations. The settlement
keeps motion and occupancy totals, including failures and excess occupancy.
Do not add these reads to actual usage a second time. Use the provider totals.
The observed payload volume and deferred work cannot establish latency or
a steady rate without separate measurements.

The `wire` subrecord preserves measured output. Failed sends remain separate
from successfully sent application payloads. The sum of movement deliveries
and the welcome, legacy, venue roster, site roster and voice control categories
cannot exceed the measured send or byte totals. Unknown fields are discarded.

### Compare three measured transport runs

`node scripts/island-costs.mjs --compare-links /path/to/triple.json` accepts
a common `prior`, explicit `rates`, a production `month` and three chronologically
ordered `runs` in settlement format. Label them once each with `kind` set to
`rpc`, `stream` or `hybrid`. Count all movement RPCs in `network.fallbackRpc`
including the RPC-only case. Use actual provider counters on all three, with
physical and logical envelope counts for both streaming modes. Require separate
cleanup for each run. This command reads existing evidence only.

Add a `detail` object per run. Use SHA-256 references (`sha256:` plus 64 lowercase
hex digits) for the common seeded workload `trace` and each quality `review`.
Compare the same `deliveredRows`, decoded logical `deliveredBytes` and total
`subscribedMs` across receivers. Require measured `missing` and `unauthorized`
counts of zero and a reviewed `qualityPassed` boolean. If volume or reviewed
quality differs, keep the trials separate. Audit the referenced artifacts
before using any result. The command checks their shape only.

Check each monitor, tail and cap against the account after all earlier runs.
Then price each alternative from the same initial allowance position using
its measured units. Use ordinary settlement
with actual prior usage for each invoice. Positive differences mean lower
cost than the RPC run. All charges including machine time and measured CPU
can differ. Report cost per player-hour when actual durations differ.

### Compare two offline venue bursts

Use `node scripts/island-costs.mjs --compare-venue /path/to/pair.json` with
`before` and `after` objects from the same #1494 venue command on two builds.
Set `burstsPerMonth` to a count of equivalent bursts and `transferUsdPerGB`
to the explicit incremental charge, including zero if the path is free. This
is a sensitivity estimate based on uncompressed decimal gigabytes. It excludes
timer-dependent gameplay traffic and uses only the disjoint admission, change,
departure and optional publication phases. The comparison shows how fewer
messages can still transmit substantial bytes. A negative saving means traffic
increased. No outgoing payload receives the incoming 20-to-1 discount. Provider
observations remain required for CPU, invoices and media egress.

## Feed provider and SQLite counters

Create `operationsFeed(controller, inspector, {runId, startMs, prior, rates, storage})`
only for an already authorized run. Keep the feed in trusted operations. It takes
a controller observer and a restricted Inspector proxy, never a user-supplied URL.
Each call supplies `run`, adjacent epoch millisecond `start` and `end`, one to five
seconds of `owners` deltas matching the private Inspector CPU window, cumulative
`counters`, cumulative `rows` and a fresh worst-case `tail` including storage.
A partial or stale delivery disables further submissions. Stop the run and investigate.
Neither operation renews the controller heartbeat.

Supply the actual remaining included rows at run start as `storage.freeReads` and
`storage.freeWrites`, and the contracted USD per million as `readMillion` and
`writeMillion`. No default contract is assumed. Read `inputBatches` and
`frameWrites` from physical home operations, summing acknowledged deltas since the
run began. Detect wakes and resets before aggregation. An owner saves its poses at
most once every five seconds, so `frameWrites` is normally far below `inputBatches`,
and a save outside an input is named by the next receipt. The two are separate counts.
`rowsWritten` below `frameWrites` is refused. So are batches that keep arriving more than five
seconds after the first with no save at all. Every alarm an owner sets is billed as
a row too. Check whether the provider's `rowsWritten` includes it. Use actual account-attributable Durable
Object SQLite `rowsRead` and `rowsWritten` for the entire run including movement
objects. Other writes and lost responses can leave `unassignedWrites`. Keep
storage out of input `otherUsd`. Use the returned `counters` for final reconciliation,
where the adapter has already added the priced storage once. Physical home CPU is
diagnostic only. Keep billable Workers CPU separate.

The settlement preserves the enabled venue names from a full island drain. A
selective drain with zero homes cannot be substituted.

## Compare dense routing with the single-relay illustration

When the #1482, #1485 and #1486 draft tools are available, save the aggregate output of
`node scripts/island-routing.mjs --combined --players 1000` outside the checkout and pass
it to `--settle`. Also compare 280 and 500. The command adds the link upgrades, received
data messages, replies and fallback calls to the simulated input request units once. It keeps
these counters under `offlineRouting`, separate from real staging evidence. A rehearsal
has zero provider spend.

The original production illustration budgets one stream per partition to a shared relay.
The dense implementation multiplexes many origins over each directed link. With 32 owners
a full update still needs 992 directed origin-to-destination batches. A smaller number of
sockets does not reduce that delivery count. In an earlier uncombined 1,000-fixture check
there were 186 simultaneous links, 187 opens including a reconnect, 1,024 received batches
and 1,024 replies. That represents 289.4 modeled link request units before client traffic.
One full baseline plus reconnect and a final update cannot establish a sustained rate.

`offlineRouting.sensitivity` compares 1, 5, 10 and 20 complete rounds per second over
720 hours. Both alternatives use one movement and one motion object per active owner plus
four shared objects continuously awake, the standard player workload and moderate voice.
Each round sends one batch per ordered pair. The stream scenario counts a reply for every
delivery plus one initial upgrade per observed simultaneous link. The RPC scenario counts
one call per delivery. The scenarios hold costs outside relay requests equal. They do not
estimate provider limits, retries after startup, additional persistent pose writes, CPU
pressure, location-dependent transfer or idle savings. Reconcile these separately. Do not
replace an approved monthly forecast with a synthetic sensitivity row.

The additional `partitioned` scenario includes one awake Room per owner up to
32 physical homes and allows up to 64 movement owners. Compare its RPC
and unpacked stream totals against its own `packedUsd`. This optimistic case assumes one
data message per active directed link per round, at least the ceiling of logical deliveries
divided by eight, and one physical acknowledgment per data message. It assumes all links
carry work in a full round. Timers, uneven route lengths and batch size limits may prevent
this degree of packing. The illustration excludes membership renewal and other control
traffic. Measure those separately before projecting production cost.

For a staged run with a dense outside drill include `network.lifecycle` from the same window.
Record the outside population, active owners, distinct owners observed, smallest complete
remote view, maximum link counts, observed recovery times, stale connection refusals and
remaining resources. Use the #1482 field names. Per-run evidence keeps the aggregate fields
only. Known leaks remain visible for #1491 to flag. A synthetic rehearsal cannot supply
the staging receipt, approvals or provider counters.

For private media runs supply `media` to `operationsFeed` with approved
`publishers`, `machines`, conservative wire `kbps` per delivered track and
`shutdownMs` covering forced teardown, at least the ten-second lease.
Every window must include `audio` with matching `at`, 200 receivers, publisher
count, cumulative `rtpBytes` and `providerBytes`, the provider's
`billedThrough` time and the independent registry's sessions, tracks and
unknown count. The provider bytes must already be included in the invoice
counters. The observer reserves the full fan-out through shutdown plus billing
lag and unaccounted RTP bytes. It keeps the larger of this floor and the
submitted reserve on each resource. Missing readings, lost handles or counter
resets stop the feed. Stop the generators on refusal and withhold heartbeats.

## Private Phase B campaign meter

Use `scripts/phase-budget.mjs` only on the trusted operator. Hold one ledger outside the checkout for the full campaign. Call `openCampaign` once with conservative prior charges including deployment and diagnostics. Store each cost as integer microdollars or raw units. Reserve a complete run including delays, cleanup and stranded resources with `reserveJob` before granting any lease. A crash leaves that reservation outstanding. Never open another file to retry.

The meter uses the [Durable Objects paid price sheet](https://developers.cloudflare.com/durable-objects/platform/pricing/) with whole overage blocks and no free allowance. It also charges Worker CPU, Worker requests, SFU wire bytes, machine time and other provider charges. Include alarm scheduling writes, index updates, every RPC and every relay copy. Only inbound WebSocket messages get the 20 to 1 adjustment. Sum raw counters across runs before rounding. Recheck rates, billing period, storage retention, taxes and any other charges before launch. A billing period change requires a new baseline including the previous period's full charge.

Supply a fixed owner list, enforced duration and bandwidth bounds and a worst-case shutdown tail. Every one-to-five second window needs complete deltas for every owner. The meter charges every potentially active object and every reserved media stream even during silence. It rejects gaps, duplicate owners, stale time and reservations it cannot cover. These inputs require independent evidence and review. Missing counters cannot be filled from a forecast.

Warn at $18, admit no new job from $20, drain at $22 and stop at $25. Only settle a run after the independent fence and zero grants, leases, machines, sessions and tracks. Include the last gap through teardown in the final counters. Run `node --test scripts/phase-budget.test.mjs` locally to exercise the ledger.

### Delayed usage reports

The optional `prepaidMeter` path requires a previously reconciled ledger and independent review of enforced per-job ceilings across both private deployments. It measures only the identified counters available directly to the operator. The full residual allowance remains in the tail, including unreported categories, from the first window through shutdown. Settle at the **entire** reviewed maximum after both independent readbacks. Keep every cumulative counter reported by each owner. An omitted or stale reader, a missing or decreasing counter on any one owner, lost cleanup or a ceiling breach leaves the reservation open. Do not reuse unmeasured headroom. A live read or a local estimate alone cannot establish the maximum or the remaining account balance.

### Quote the full manifest before approval

In the combined checkout pass `phaseCases().map(spec => ({ spec, limits: phaseLimits(spec) }))`
and a complete setup allowance to `phaseQuote` in `scripts/phase-budget.mjs`.
Each quote includes two minutes for setup, three minutes for cleanup and a
single billing period. Check each prefix, including the cost before each
start. A final forecast under $25 can still hit the hold or drain gates.
All dollar fields are integer millionths. The worksheet assumes 30 ms
per ingress call, local media hosts, two publishers and a 256 kbps wire
allowance per subscription. Check service CPU, storage lifetime, indexed
writes, retries, earlier spending and actual network limits independently.
A quote has no authority to issue a grant or initialize a real ledger.

The default $25 policy remains in force unless the operator and independent
reviewer approve a named policy before opening the ledger. For `reviewed48` the thresholds
are $32 warning, $40 hold on new starts, $44 drain and $48 stop. For an additional
rounded duration block during the final case, a separately reviewed
`reviewed60` ledger retains the $32 warning and $40 hold and uses a $56
drain and $60 stop. If retained reservations move the second duration
block into an earlier case, `reviewed60-two-blocks` requires a separate
approval for a $54 hold with the same $56 drain and $60 stop.

For fully prepaid private cases only, `prepaid200` requires separate approval
of the entire campaign and independent review of each enforced maximum,
including the full cleanup tail. Warn at $32. Hold, drain and stop are all
$200. Every reservation must leave cumulative exposure strictly below $200.
Bind one `prepaidMeter` to the run and its exact maximum. The ledger refuses
ordinary readings and charges the full maximum on settlement, including
after an early stop. A failed window leaves the reservation open.

Include the exact policy in the series digest, setup row and every reservation call.
Carry prior raw usage and all retained reserves forward once, before rounding.
The operator sends one group pulse per 100 ms. The signed case duration
includes two minutes for startup and drain. The operator caps individual
generator calls at ten per second per machine over this duration plus 200
per machine for drain and timer jitter. A group consumes one call per
machine before dispatch. The separate ingress ceiling includes 1,000 extra
calls and four polls per second through the full three-minute cleanup tail.
Keep the entire tail for provider, alarm, control and object costs.
The two-second observations have a separate counter. Reserve 510 observations
for a 15-minute case and 960 for the crossing, including the two startup
minutes. Charge before dispatch even if the reply is lost. Reserve two
additional sets of registry and controller writes for opening and draining.
The remaining cleanup reads poll the guards without rotating subscriptions.
