# The island's world on the server

The island's Oogas nobody drives run on a server-owned Durable Object (`worker/src/games/island.js`).
Signed-in pages run copies of that world, set right by the server about once a minute over `game-net.js`. They moved there from one elected browser page,
the room's host (`npc-sync.js`), the way the ghost hunt moved (`docs/game-host.md`). That host still keeps the loose
props in step (`prop-sync.js`) and carries the crew for a page opened with `?islandworld=0`.
Players stay out of it: each page still owns its own Ooga, and the room still relays it.

## Why

A browser host costs every follower its own frame time and its tab's whims. A hidden or busy host stalls the
crew, a host that leaves hands the crew over mid-walk, and a host on another build leaves its followers frozen.
The ghost hunt showed what a server host gives instead: one clock, frames that arrive evenly, and nobody's tab in
the way.

## What runs where

| Piece | Where | What it does |
|---|---|---|
| `src/js/island-layout.js` | page and Worker, baked | The hub's routine tables: the meadow's paths, fire seats, stroll spots, each work cave's fan of places that every Ooga may shoot from, and the sealed caves' fronts. `scripts/island-layout.mjs` bakes it from the real hub in the suite's Chrome, because those tables depend on props and geometry only the page builds. The hub's "island layout" check fails when the hub and the file disagree. |
| `src/js/island-sim.js` | page and Worker | The passive routine (below) over those tables, with no terrain, props or collision. It runs fixed 50 ms steps, is seeded and allocates nothing per step. `save` gives the whole world as plain data and `restore` takes it up exactly, so the same steps after it give the same crew. Its output is one `game-wire.js` row per Ooga. |
| `worker/src/games/island.js` | Worker | Kind `island`, venue `crew`, on `game-host.js`. It takes the cast from `characters.gen.json`, and states and caves from Oogatron's stats through the `OOGATRON` binding. Until the first reading it starts from the snapshot every deploy bakes into the page (`jumbotron-data.js`), as a page does, so a world that cannot reach Oogatron shows what a page would. The snapshot stays the page script the bot rebakes; the Worker lends it a `window` for its evaluation alone (`lend-window.js`, `return-window.js`). It sleeps between updates (next section). |
| `src/js/island-world.js` | page | Runs the world on the island, a copy of the server's or its own, on every visit unless `?islandworld=0` (The page, below). |

### An update

The server's object is billed for as long as it is awake, so it sleeps. About once a minute while any page follows,
the host's alarm wakes it (`wakeAt`). It then:

1. reads who is active from Oogatron, and every 5 minutes the pile from bananapayserver;
2. runs the routine on to one second from now, which takes a few milliseconds for a minute of it;
3. takes the readings in at that moment, and only there, so nothing else ever changes the world's course;
4. keeps the whole world in its record and sends it to every page: `{ v: 2, at, world }`, `at` the server's time it
   stands for. That is a few KB with a few Oogas at work, and about 35 KB with twenty.

Sleeping clears the object's memory, so it takes the world up from its record when it wakes. A page that joins wakes
it too, and gets the world run on to about now. A record nobody has followed for 10 minutes goes, and the next page
starts a new world. A reading that fails leaves the last one standing (it is kept with the world).

### The routine

This reproduces the hub crew's passive routine (`npcPassive` in `crew.js`, mapped in this PR's notes):

- **Working.** The Ooga takes the caves it is active at in turn. On each trip it walks out along the meadow
  planner's paths (`npc-paths.js` `fixed`, the same planner) to the cave's trail, then straight to the first free
  place in the cave's fan. It aims, fires a magazine (10 bursts, 0.44 s apart) and walks back to the nearest free
  slot of the reload fan round the pile. There it eats the magazine back (6 s). The moment its contributor stops
  being active at a cave, it heads back. Walking speed is 2.8 m/s.
- **Chilling.** The Ooga idles a staggered 120–240 s at a fire seat, a spot by the HQ ramps or a meadow spot, then
  strolls to another at 1.3–1.8 m/s. Nobody idles inside a working cave's zone or within the pile's ring. A worker
  that stops working walks back by its cave's trail and round the pile first.
- **Sleeping and away.** Nothing is shown. The page's own crew beams a sleeper into its bed, which it chooses
  deterministically, as it does today.
- Every other change of state is a beam, as the passive crew's is.

### The row

Each row is a `game-wire.js` row: type 0, the Ooga's roster index, the low 16 bits of its name's hash, then x and
z. **y carries the cave its gorilla goes ahead to, plus one, in metres**; the page stands the Ooga on its own
ground. Then come the heading and the flags. The flags hold what the Ooga does in the low three bits (hidden,
stand, sit, walk, aim, fire, reload), its state in the next two, and the cave it works, plus one, in the top
three. A frame for 60 Oogas is about 750 bytes.

## Known approximations

- **The pile's size.** The ring, reload fan and starting spots depend on the pile's platform radius.
  On a resize, a returning worker keeps its bearing and walks to the new loading radius. A small adjustment
  keeps the planned fork. The planner rebuilds the route once the ring moves more than 0.375 m from the last plan.
  The server
  reads the pile from bananapayserver (its `pile` message, `{ bananas, at, eatPerHour }`) through the `DONATIONS`
  binding when the world starts and every 5 minutes while a page follows it, and sizes it from a table baked from the hub
  (`island-layout.js` `pile`). Between donations the pile only shrinks at its stated rate, so a reading is exact
  until the next donation, and at most 5 minutes behind after one. Without the binding (donations simulated) it keeps
  a nominal pile (`PLATFORM`, 2.4 m, about 30,000 bananas). A signed-out page's own world takes the page's pile.
- **The gorillas.** On a page, a worker waits to fire until its gorilla is in the cave. The server cannot see the
  gorillas, so its workers fire on their own schedule. Pages still run their own gorillas from the trips each row
  names.
- **Static checks only.** Spots and places are baked with the checks that never change. The loose props' and other
  bodies' checks are left out, so an Ooga can stand where a knocked-over prop now lies.
- **Night.** At night the page crew leans towards the fire (`RENDER_OPTS.stars`). The server keeps no visitor's
  hour, so it does not.

## The page

`island-world.js` runs in the hub on every visit (`?islandworld=0` turns it off, leaving the crew to the room's browser host as before):

- **Signed in, with the Worker offering `island`.** It runs a copy of the server's world, taken from the server's
  updates over `game-net.js`.
- **Otherwise.** It runs `island-sim.js` itself, from the page's own contributors (`stateFor`) and the crew's own
  cave rule (`siteActive`). The crew has already placed its Oogas by then, so each Ooga the crew shows goes to the
  world only once the crew has placed it, with where it stands (`place`): the world takes it up from there, and a
  chiller on a seat or spot stays on it. One the crew has not placed within 2 s goes regardless. Its rows are ignored
  until then, so it is never hidden as away meanwhile.

Either way the rows go into one `game-timeline.js`, eased between steps, as the ghost hunt draws, and are drawn two
steps behind the world's clock.

A copy runs on the server's time, judged from its last five messages (the one that came quickest says most nearly
what it is) and followed at most 8% faster or slower than real time, jumping only when a second or more out. An update
stands for a moment a second after it was sent, so it is there before the page reaches that moment. The page then takes
it up in place of its copy: the same crew, but for what the server has since heard of and anything the copy had
drifted (Chrome's and Safari's engines stayed within a rounding error over an hour's run). A page shown again after a
few minutes runs its copy straight to now; one more than 3 minutes behind holds still until the next update.
If the server cannot be reached, the copy runs on with what it last knew.

A page loaded before this change expected the server's rows ten times a second from venue `main`. The Worker answers
that venue with a kick, and the page runs its own world until it is loaded again.

Each Ooga is then handled according to its row:

- **Working or chilling, and shown.** The Ooga is followed. `island-world.js` writes its `follow` (where it stands,
  its heading, what it does, the cave it works) before the crew's update. The crew's `runFollow` then poses it with
  the crew's own code: `walkPose` for walking, the idle pose for standing and sitting (with its lines and the
  donation cheer), and for working, aiming into the cave, `fireWeapon`'s bursts there, and `startReload` at the
  pile. Its tint, nunchaku, pumpkin glow and weapon pose come from the crew's per-frame update as they always have.
  At EntropyLab and B.C.A. each Ooga sweeps its rifle along a figure eight, oval, banana curve or triple loop.
  Its name and the first world frame seen at the station choose the path, starting point and direction.
  Pages that saw the same arrival follow the same path on the world clock. Joining mid-trip can give a
  visitor a different path until the next arrival. The wire format and the server's routine stay the same.
- **Sleeping or away.** The Ooga takes the row's state as `worldState`, which `stateOf` reads first. The page's own
  crew beds a sleeper and hides the away, as it always has. An Ooga leaving bed is beamed to its routine
  (`refreshStates`) before it is followed.
- **Gorillas.** Each working Ooga's gorilla is told the cave it goes ahead to, whenever that changes.

While the world runs, a page never follows the room's crew host (`npc-sync.js`), since the world places its
Oogas. The room sends it none of the host's crew frames. While it is the host itself, it sends the crew as the
world moves it only while a page opened with `?islandworld=0` follows (`crew` in the room's `host`), so that page sees the same crew. The props still sync through the room's host (`prop-sync.js`).

### Left to do

- **Retiring the host's Oogas.** Only `?islandworld=0` still uses them. Once that flag goes, `npc-sync.js` can stop
  carrying the Oogas.

## Cost

A page follows the world only while it is on the island. The object is awake for each update's readings and for a page
joining, a fraction of a second each, and sleeps the rest, however many pages follow. It used to be awake the whole
time any page did. Each update writes its record once and sets its alarm once. Between updates pages hear nothing.

Whatever keeps the object awake undoes this: a timer, or a socket or read left open. `readPile`'s socket closes only
once bananapayserver answers the close.
