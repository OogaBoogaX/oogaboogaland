# Movement ownership

[Issue #1485](https://github.com/OogaBoogaX/oogaboogaland/issues/1485) starts with two movement owners serving the same
`outside` coordinate frame. The logical zone stays the same when a player changes owner. One SQLite authority
decides which owner can write for each account. No new island socket or live server currently uses this pilot.

## Boundary

`wrangler.movement.staging.jsonc` describes an isolated Worker with public routes disabled. Its HTTP handler
returns 404. Only the named `MovementControl` service entrypoint can forward trusted commands to the singleton
`outside-v1` through its private binding. The entrypoint and object both require staging and `MOVEMENT_PILOT=1`.
The checked-in value is zero. The island has no binding to this service. A setting alone cannot route players.

The future caller must verify the authenticated account, character ownership, current sign-in and access to the
place before admission and again before commit. Never pass a player-supplied command to this service. The
`session` field is an opaque server-assigned connection ID of 16–64 URL-safe characters. It cannot be a cookie,
resume key, provider credential or login token. Names of objects and the pool size come from server configuration.
The directory accepts only the public outside zone. Private venues, games, locked rooms and chat copies keep
their existing admission paths. A directory row grants no voice, pose visibility or permission to enter a venue.

## Admission and liveness

* `admit` takes the verified `id`, `session`, `body`, `zone` and `replace` (zero for a new arrival, exact prior generation
  for a replacement). The account and the case-insensitive character claim are unique. A gorilla and its Ooga
  share one claim. Retrying for the same session reads the existing assignment.
* `counts` reports active, held, returning and pending slots per owner. Each owner has 32 seats. A destination
  reservation already costs one seat. A held player or a returning traveller also occupies one seat.
* The trusted pool prefers a party member's owner, then a previous healthy owner and a nearby owner within a fill
  band. It balances the rest by occupancy. The soft fill of 28 is a provisional comparison point. Full owners,
  drains and the source of a transfer are excluded. When every eligible seat is taken, the directory returns
  `full`. The current owner keeps its assignment.
* Active leases last 45 seconds. An owner sends a bounded `renew` batch for its current members before expiry.
  Only the returned IDs have the new `expiresAt`. A writer must stop before its local safe deadline, allowing
  for clock uncertainty. Never infer renewal from sending a request. `hold` keeps a disconnected seat for ten
  seconds and `travel` keeps a return seat for a minute. Both cancel pending transfers. `resume` fences the
  prior generation. Sign-out and revocation use `release` on the exact assignment.
* The service sweeps expired records on each command and schedules the earliest outstanding expiry. An alarm
  can still clean up after disable. No idle polling or pose traffic reaches the directory.

## Transferring a player

All mutating steps after admission use the verified account ID, session, numeric owner and generation.
Use a new random transfer ID for each attempt. Keep all grant fields between trusted services.

| Step | Caller obligation and authoritative result |
| --- | --- |
| Reserve | Choose a healthy numeric destination. `reserve` binds it to the source, transfer ID and a single-use ticket. Retries share the slot. It expires after five seconds or at the source lease deadline, whichever comes first. |
| Prepare | Check destination admission and buffer eligible state without publishing it. `prepare` consumes the ticket once and returns the private readiness value. If this reply is lost, cancel or let the reservation expire. |
| Commit | The source must freeze input at a known sequence before sending `commit` with readiness, final absolute motion, last accepted input sequence and action watermark. SQLite atomically changes the owner, advances generation, removes the reservation and saves the handoff checkpoint. |
| Recover | If the reply is lost, retry the same commit or issue a session-scoped `read`. Only the matching committed receipt authorizes the destination to recover. On uncertainty, keep the source frozen until authoritative confirmation. A failed prepare can be cancelled while the source continues normally. |
| Confirm | After the destination durably accepts its state, `confirm` clears the temporary pose. A retry remains safe. A destination that never confirms cannot renew, hold or transfer the seat. The lease expires. |

## Coordination and limits

With the private `MOVEMENT_OWNERS` binding, use `MovementControl.command` for admission and lifecycle requests.
The directory serializes these changes while `input(owner, moves)` goes directly to the assigned object. Its
batch of up to 32 validated outside inputs returns only the most recent accepted pose for each changed account.
Sequence numbers start above zero. The current prototype persists each accepted pose to exercise cold recovery.
Measure write cost and batching before any live use. Do not forward private session fields to the page.

Send `move` with the source identity, a fresh transfer ID and destination. The directory performs the table above,
freezes the source before reading its final pose, installs an inactive copy, confirms, then activates the destination.
It ignores caller-supplied poses and action counters. A `recover` response requires a session-scoped `recover` command.
This cancels a pending reservation, or reinstalls the committed owner after an uncertain reply. It never promotes
an unverified destination. If the source has yet to send a pose, the move returns `no-pose` in place.

The private `snapshot` operation returns an epoch and active, confirmed assignments for the #1486 relay.
Held assignments appear separately in `held`. `outsideMembership(identity)` projects one private committed
lookup for voice and a session-free roster view for the aggregate outside source. Feed it a trusted lookup
by account and connection. Use a stable join time for that connection. On a newer snapshot, `replace`
returns the IDs to notify via voice `changed`. Invalidate the roster source once per swap. Null means the
snapshot was rejected. Revoke grants immediately on local policy changes and sweep leases on schedule.
No polling or automatic live binding is installed.
Replace the entire subscription after an assignment or membership change. Expire it at the earliest lease.
Seed senders with `MovementControl.baseline(owner)` after each new snapshot. This restores stationary players
from confirmed, unexpired positions even after a restart. The sender still checks the generation and session.
Colocated #1487 actions use `current` and `advance` synchronously in the receipt transaction, preserving the
action watermark across moves. These interfaces still require a trusted host to link the independent pilots.

The control adapter must install the new generation in the roster, movement subscriptions and voice membership
together. Keep the authenticated session stable. Invalidate the previous stream epoch. A stale source must lose
write permission even if its socket remains connected. The sequence and action watermarks are recovery inputs.
Exactly-once grabs, damage and other shared actions still need the authorities in #1487.

The pressure helper expects measured CPU, tick lateness, ingress, egress, transfer backlog and snapshot age as
fractions of their respective budgets. It rejects missing, stale or out-of-order samples. A gap over five seconds
resets continuity. The trial bands are 70% to prepare, 80% to split and 90% to divert after ten sustained seconds.
Two neighbours must both stay below 25% for three minutes for a merge recommendation. A 30-second cooldown
limits topology changes. This returns advice only. It still needs calibrated budgets and the #1481 adapter.

Before any live use, integrate the source freeze and destination recovery with real movement sockets. Validate
roster continuity, voice grants and cross-owner interactions. A drain must refuse new placements, move or expire
remaining assignments, and verify every seat and pending slot released before restoring ordinary routing.
Never start a second authority to recover a failed directory.

## Inexpensive checks

Run `node --test worker/test/partition-policy.test.mjs worker/test/movement-directory.test.mjs` with Node 22.
The offline host runs the actual SQL in memory. It covers the final seat, held and returning players, tab replacement,
single-use grants, interrupted commits, wake, expiry and disabled environments. The same book was exercised with
200 accounts across seven owners, 500 across 16 and 1,000 across 32. These are allocation checks. They establish
no capacity, latency, audio or rendering guarantee for real users.
