# Resolving an interaction across movement owners

This is the offline interaction pilot for [#1487](https://github.com/OogaBoogaX/oogaboogaland/issues/1487). Run `node --test worker/test/interaction-book.test.mjs` locally. The only caller is a synthetic fixture with two owners and in-memory SQLite. There is no endpoint, persistent player data or rollout switch. Removing the fixture and module restores the previous tree.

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
6. The contact receipt records a decision only. Never apply damage just because a response arrived. For live combat, commit the decision and HP transition together at the duel owner or persist an idempotent handoff keyed by encounter, actor, connection and action. Until then keep the current duel path. If the authority is unavailable, allow local movement and suspend disputed effects.

## Remaining evidence

The rendering review must account for the 32 remote bodies in `remote-players.js`, the 48 actors in `physics.js`, label placement, picking, pets, effects, ghost restoration and visibility across the whole crowd. Preserve near interaction priority across owners. Measure visible, simplified, missing and interactive bodies independently on desktop and a physical phone. The local tests establish neither a 200-player rendering budget nor real distributed timing. Repeat with the #1482 crowd, the #645 driver and crew recovery cases, late spectators and actual transfers before considering rollout.
