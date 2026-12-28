# Review of the split backend (#1900 and follow-ups)

A review of the merged multiplayer rearchitecture (#1900 and its follow-ups), for maintainers to discuss before any fix
is started. It looks for problems that cross PR boundaries. Nothing here is approved work, and no code has changed.

The code reviewed is `47c1281a`, which production runs with the `partitioned` profile. Its split code is unchanged in
`4c2970c6`, where this document starts. Line links are for that commit. The findings date from 2026-12-27.

**Main conclusion:** two players online are normally put on different servers ("homes"), and only the `outside` zone was joined back together. In Valhodl, the factory, the lab, DSB Land, Merge Rock and on the bridges, players on different homes cannot see each other. This happens with as few as two players.

A **home** is one of the numbered island Rooms (`island:1` to `island:32`) that holds a player's connection.

How each finding was checked:
- **Reproduced:** ran the real Worker modules offline with stand-in surroundings.
- **Traced:** followed through the code, not run.

No live site, staging, browser or repo test runs were used.

## Findings, by player impact

### 1. Players on different homes are invisible to each other outside the hub's open ground. Critical, reproduced

- **Cause:** arrivals go to the emptier of homes 1 and 2 ([socket-seats.js:252](../worker/src/socket-seats.js#L252)). Six arrivals landed on 1, 2, 1, 2, 1, 2. Cross-home movement accepts only `outside` ([island-motion.js:14](../worker/src/island-motion.js#L14)). Six venues have a shared Room ([room.js:114](../worker/src/room.js#L114)); other lands have none.
- **Reproduced in:** Valhodl yard and halls, Merge Rock, the bridges, rainforest, ₿IFRÖST, the disc, factory, lab and DSB outside. Same home: visible. Other home: not visible.
- **Also lost there:** proximity voice (only linked friends are heard), reactions, shots and health. The Online list still shows the player, so it looks like a broken game.
- **At a bridge,** a player vanishes for the other home on stepping from `outside` to `between`, though the page treats both as one world ([voice-blend.js:29](../src/js/voice-blend.js#L29)).
- #1485 and #1487 require nearby friends to stay visible and audible. #1488 still lists these lands as unrouted, but production was activated first.

**ShipWars and Valhodl.** Ships, foes, matches and results are safe, because they live in one shared game object. The people come from the split Room, so for a teammate on another home (traced):
- Their ship shows but cannot be boarded: "That ship is gone. Choose another." ([scene-keep.js:8840](../src/js/scene-keep.js#L8840), [8869](../src/js/scene-keep.js#L8869)).
- Their ship sails with no visible crew, and the captain is "Another player".
- Foes appear to chase and hit nobody.
- Teammates cannot hear each other unless linked.

**Fix**
- **Now:** fill home 1 to its soft limit of 28 before opening home 2. This restores the old behaviour at ordinary crowd sizes. It does not help above that, and seated players stay where they are.
- **Proper:** give Valhodl, DSB Land, factory and lab shared venue Rooms through the existing destination admission. Extend the movement graph to the connected outdoor zones.
- **ShipWars:** make `joinable` and captain names use the game's own data or the site roster, not nearby players.

### 2. Walking back from a land reached by menu teleports the player. High, reproduced; PR #1991 does not fix it

- **Trigger:** use the menu to go to Merge Rock, ₿IFRÖST, the Sphere or the rainforest, then walk back over the bridge.
- **Cause:** the server is told only about mainland stops ([scene-hub.js:8538](../src/js/scene-hub.js#L8538)). It keeps the old position and restores it on return ([room.js:2405](../worker/src/room.js#L2405)).
- **Result:** in the probe the player was put back 57 m away.
- **PR #1991** (open when this was written, tested at `8217712a`) fixes flights that start from the mainland. Run against its code, this trip still snaps back. The Room also holds the player at the old spot for the whole bridge walk, so others on the same home would see them there.
- **Fix:** when a player enters `between` or `outside` from a land, re-anchor at that land's known bridge end, chosen by the server. Reset flight time and burn there. Worth settling on #1991 before it merges.
- **Related:** time away counts as jetpack burn. Five seconds away took the tank from 0.89 to 0.25, and ten emptied it. #1991 covers this for `between` only.

### 3. Voice links go stale when a player changes Room. High, reproduced

- **Trigger:** someone is already in the Arcade. Two friends link outdoors, then one walks in.
- **Cause:** a Room reads the link list once and does not re-read it on arrivals ([site-voice.js:428](../worker/src/site-voice.js#L428)). The five-second check runs only if someone there already hears another Room ([site-voice.js:240](../worker/src/site-voice.js#L240)). Only the casino and aquarium refresh on entry ([room.js:1677](../worker/src/room.js#L1677)).
- **Result:** six seconds after entry the friend's voice was still missing, and the listener count was 0, which mutes the friend's own microphone. It can last the whole visit.
- **Fix:** compare `linkRevision()` on every admission before the welcome, and refresh the Rooms in use after a link changes.

### 4. One slow Room cuts cross-Room voice for the whole site. High impact, reproduced; frequency unknown

- **Cause:** the roster reads Rooms with `Promise.all` ([site-directory.js:83](../worker/src/site-directory.js#L83)), so one failure rejects the batch. `publish()` then marks every Room unavailable ([site-roster.js](../worker/src/site-roster.js)).
- **Result:** with only the Arcade slow, all 39 Rooms were told "unavailable". From the code, each then closes its cross-Room voices and the Online list falls back to local players.
- **Recovery:** retries stop after three failures, until the next roster change.
- **Fix:** use `allSettled`, keep the failed Room's last good view for a bounded time, and degrade only that Room.

### 5. Other voice failures. Medium to high, traced

- **A failed link read clears every link in the Room** ([site-voice.js:401](../worker/src/site-voice.js#L401)) and has no retry timer. The panel still says "linked". Fix: retry with backoff while players are present.
- **Joining voice near a speaker on another home usually fails the first time.** The page asks before the other Room knows it is listening, which takes about 0.6 s. It then waits 2 s and rebuilds the whole receiver, cutting voices that already worked ([voice.js:1841](../src/js/voice.js#L1841)). The same rebuild follows one slow home. Fix: return "not ready" per speaker and retry only those.
- **Leaving voice mid-crossing** can leave a silent ghost speaker. Fix: send `leave` again after the welcome.

### 6. Shared things that are now one per home. Medium

| What | Effect | Checked |
| --- | --- | --- |
| Outdoor arcade cabinets ([room.js:2671](../worker/src/room.js#L2671)) | Two players get the same seat | Reproduced |
| Chalkboard ([room.js:4059](../worker/src/room.js#L4059)) | A separate drawing per home; the old drawing is stranded on `island`. The docs promise one board | Traced |
| Hosted chats ([audience.js:1085](../worker/src/audience.js#L1085)) | Updates go only to the empty `island` Room, so homes lose chat titles, speaker counts and Go Live cameras | Traced |
| Saved hats and wardrobe ([equipment.js:246](../src/js/equipment.js#L246)) | Missing on players from another home | Traced |
| Health and held items | Not carried across homes | Traced |
| Tess's queue ([tess-queue.js](../worker/src/tess-queue.js)) | One turn per home, not one for the site | Traced |

**Fix:** keep the chalkboard, cabinets and Tess's queue in the single `island` Room, as voice links already are. Send chat updates through `occupiedRooms`. Add equipment, health and hand to the cross-home player row.

### 7. Movement freezes under churn. Medium, traced; duration not measured

- Every join, leave or venue trip rebuilds the shared movement graph. Players on other homes pause, then jump.
- Every zone change also discards that home's current plan, even inside Valhodl where the player is not in the graph ([room.js:2600](../worker/src/room.js#L2600)). ShipWars crosses 300 m zones often.
- One failed renewal puts the whole home in doubt, and members then recover one at a time ([island-motion.js](../worker/src/island-motion.js)).
- **Fix:** skip the invalidation when the player was not in the graph before or after. Retry only the named member, and batch recovery.

## Checked and sound

- Bans, account deletion, renames, high scores and ShipWars results reach all homes.
- Two tabs, lost welcomes, lost departures and retried crossings recover without a loop.
- Voice transfer claims are single-use, and leaked tracks are cleaned up with retries.
- Steady-state movement has no per-player directory call.
- Left out as already known: #1989, #1978, and the fixed #1957, #1971 and #1973.

## Suggested order, for discussion

1. **Home 1 first.** Small change in [socket-seats.js](../worker/src/socket-seats.js) and [partition-policy.js](../worker/src/partition-policy.js). It hides most of findings 1 and 6 at normal crowd sizes. Check movement-owner load at 28 players first.
2. **Re-anchor on return,** coordinated on #1991.
3. **Voice links on admission, roster isolation and link-read retry,** in [site-voice.js](../worker/src/site-voice.js), [room.js](../worker/src/room.js) and [site-directory.js](../worker/src/site-directory.js).
4. **ShipWars boarding and names,** in [scene-keep.js](../src/js/scene-keep.js).
5. **Shared Rooms for Valhodl and the other lands,** then the outdoor zones. Largest piece; belongs under #1488.
6. **Single authority for shared objects, per-speaker voice retry and churn fixes.**

Each step would be its own PR.

## Verification for the fixes

- **Two-home test for every zone:** place two players on homes 1 and 2 and assert each sees and hears the other. Extend `worker/test/place-note.test.mjs`'s harness. Today's tests use two homes only for `outside`.
- **Placement:** arrivals 1 to 28 land on home 1, and 29 opens home 2.
- **Re-entry:** extend `worker/test/movement-authority.test.mjs` with menu travel to each land and a walk back. Invalid jumps must still be refused.
- **Voice:** link outdoors then enter a Room already in use; one slow Room leaves the others' voices up. Extend `worker/test/site-roster.test.mjs`.
- **Play-test on staging with two accounts on different homes:** ShipWars boarding and voice, a bridge walk both ways, the chalkboard and one outdoor cabinet.

## Questions for maintainers

1. Should home 1 fill first as a stopgap, or should we go straight to shared Rooms for the other lands?
2. Which land comes first? Valhodl is suggested, because ShipWars needs teammates to see, hear and board each other.
3. Should #1991 also cover walking back after menu travel, or should that be a follow-up?
4. Should the chalkboard, cabinets and Tess's queue be one per site again, or is one per home acceptable?
