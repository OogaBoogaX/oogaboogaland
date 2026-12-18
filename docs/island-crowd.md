# Rehearse the island crowd offline

The first local step for [#1482](https://github.com/OogaBoogaX/oogaboogaland/issues/1482)
under [#1480](https://github.com/OogaBoogaX/oogaboogaland/issues/1480) exercises the island's
input protocol. It opens no sockets, reads no credentials, sends zero network bytes and costs
zero in provider usage. It accepts no endpoint, grant or budget override.

```sh
node scripts/island-crowd.mjs --seed 1482 --players 200 --arrival steady
node scripts/island-crowd.mjs --seed 1482 --players 200 --arrival burst
node --test scripts/island-crowd.test.mjs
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
per group. The current 64-track ceiling in `worker/src/room.js` blocks full subscriptions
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
