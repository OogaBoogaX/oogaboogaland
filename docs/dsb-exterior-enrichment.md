# DSB Land exterior enrichment

Original checkpoint: `03bc3c55149595240ac9ecd6db8ecedef3b08780` — Add Maxis Club media theater.

The original enrichment was additive scenery on the approved heightfield. `dsb-geography.js`, water,
weather, daylight, nature placement, all interiors, and the Noderunner controller
were unchanged at that checkpoint. The scene owns one additional dressing group, updates it only
outside, and disposes it on leaving DSB. No inputs, audio, requests, listeners,
timers, collision engine, dependencies, or multiplayer were added.

## Concept translation

The four approved references drive flowering Cycladic facades, blue shutters,
shaded terraces, fishing-port details, a sandy front shore and a small eastern
ruin overlook. The existing island silhouette, building spacing, terrain and
road positions remain intact; the steeper, densely stacked town in the concept
is not substituted for this approved geography. These are OogaBoogaLand block
models, not photorealistic reproductions.

- Chora: 186 flower boxes, 62 flowering vines, 62 rear shuttered windows,
  124 warm window panes, terraces on flat roofs, courtyard planters,
  benches, olives and agaves. Facade additions avoid existing venue signs/doors.
- Harbor fishing equipment stays on the quay and along the service buildings.
  Decorative caiques follow the berths in `dsb-harbor.js`. The timber piles,
  lanterns and cleats leave the walking lanes open, including access from shore.
- Beach: 295 sand/wet-sand triangles follow the original terrain with a 16 mm
  visual offset, striped parasols, eight loungers, two shaded bars,
  individually terrain-seated canopy posts, and driftwood. The approach skirts
  the existing central coastal inlet. No beach is added behind Olympus.
- Ruins: two fluted standing columns with broken lintels, two broken columns,
  fragments, plants and small lanterns on the eastern shelf. An open approach
  joins the existing Chora district; no archaeological park or terrain platform.
- Rocky coast: seven deeply seated shoreline outcrops plus small rocks, agaves,
  herbs and grass. Land props conform to terrain, with upright trees/columns.
- Trail/clearing: nine cypress and low stone/herb framing in accepted pockets,
  leaving the summit, trail width, clearing centre and Chora sightline open.
- 568 flush stone insets enrich existing streets and the ruin approach. They
  do not modify movement/support heights. Small wayfinding boards use free pockets.

## Chora and the block sky

A glazed door with a brass handle marks a shop or venue. Homes have painted
louvres. Bespoke storefronts keep their own doors. Both roof builders read
the same roof plan so a terrace only goes on an open flat roof. Rooftop
linen moves in the wind on medium and high WebGL quality. Windows come on
at different times as the sun sets.

Outdoors, the world’s 30-second block event colours the sky, the Aegean
and the light falling on the whitewash. A wave of lamps travels downhill
from the Portara. Reduced motion holds the curtains still and skips the
wave and flutter. Interiors keep their own lighting. Coming outside during
a block joins the event at its current age.

Use Map → Guide me there to get a bearing and distance to a destination
on foot. It points directly at the destination, so follow the lanes around
buildings. View → Sea watch looks out between the beacons. Movement returns
the camera to the player. Neither action moves the player. When you open a view
while following directions, Return to my Ooga keeps your route active. Tap the
directions separately to stop following it.

## A day on the island

The same local solar clock sets the lighting and the routines. Just before
06:00 the fishing boat leaves the west pier. It works beyond the breakwater
during the day and lands the catch just after 17:00. Watch from Fishing berth.
In Chora the shutters open in the morning, a resident waters the terrace flowers
and neighbors meet for rooftop coffee. The Waves control also adjusts the local
cicadas, rigging and distant bell. All use the existing weather audio context.
Entering a shop or muting the game silences them.

Portara sunset frames the real setting sun near the summer solstice. The
alignment varies with the season. From 18:00 to 01:00 the lanterns and tables
around Noderunners come alive. Stand by the booth and choose Join the Dance.
The existing radio and dance circle supply the music and choreography.

Select Sea rose trail in Map. Follow the arrow to the mosaic above the eastern
cove. Use the action at the mosaic, the seal beneath the arch and the amphora
in the shallows, in that order. The arrow then points to the festival. You can
still view the mosaic from Map, but walking directions to the completed trail
stay off until the next visit. The reward lasts for the visit. After dark,
footsteps in shallow water, breaking waves and the fishing boat stir up blue
light. It also appears every third
day of the year. Reduced motion disables the sparkles and freezes the village
animation. All finds remain available.

The arch stands on the tidal shelf beyond the rescue dogs' patrols. The
offline route builder includes the passage and village furniture in its
collision check. Moving either calls for a fresh bake and comparison of
the route revision before shipping. This layout preserves all 300 routes.

For local review use the query below with `day=171` and these combinations.

| View | Time | Look for |
| --- | --- | --- |
| `fishers` | `1745` | Catch landing beside the pier |
| `evening-gate` | `1906` | Sun framed by the Portara in clear weather |
| `panigyri` | `2100` | Festival tables and the existing dance floor |
| `sea-rose` | `1200` | Mosaic and the passage to the cove |
| `fishers` | `2200` | Light stirring around the hull |

## Apollo’s Cove

Approach the watermelon and ice pop carts or either pergola bar and use the
context button or the action key to sample the house special. Four loungers
have sunbathers. Take an empty one to order lime fizz or reef punch. A server
brings it to the chair. Stand before the handoff to cancel. On the open sand,
hit the ball again as it drops to keep a rally going.

`dressing-beach.js` builds the props and people. `dsb-beach.js` moves plants
clear of the counters, registers solid footprints, and runs the deliveries.
The carts share the existing night light budget. Orders and rally scores
are local to this visit.

## Rendering and shoreline

`dressing-coastal.js` extends the existing shared `BL.dressing` kit with cached
opaque geometry. `dsb-enrichment.js` places fixed-capacity instanced fields.
Repeated props share geometry; leaf geometry has a simpler cached low-tier form.
Small plants and paving thin by tier, and small plants cull by camera distance.
Large architectural landmarks stay present at low quality.

At the original checkpoint the full-island view displayed 1,779 / 1,392 / 1,198
instances at high / medium / low. There were 40 instanced/surface batches, plus
small wayfinding meshes. Low-tier flower/vine geometry also removes two thirds
of their foliage blocks. No new real lights, transparent effects, textures or
render targets. Lantern/window emissive intensity is quantized and written to
the renderer's existing per-instance glow field when the dusk factor changes or the block wave advances.

211 bounded foam segments follow the existing mean-water contour and selected
rock contacts. They are discontinuous opaque ribbons, with a small 6 Hz width
variation on high/medium and static presentation on low/Canvas. This is a visual
shoreline layer, not a tide, flood, wave-physics or water-engine replacement.
The water shader now samples the same aurora function as the horizon along
the reflected wave normal. The existing spectrum and two textures remain.

## Review views

After building, open `oogaboogaland.html?scene=dsb&debug=1&nosim=1&chain=0&oogatron=0`
and append a view. For a local block rehearsal, append
`&view=sea-watch&day=80&time=2200&weather=clear&rehearsal=900001`.
Use `rehearsal=1050000` for the gold halving palette.

- `view=coastal-overview`
- `view=coastal-chora`
- `view=coastal-harbor`
- `view=coastal-beach`
- `view=coastal-ruins`
- `view=coastal-trail`

Append `day=80&time=1200&weather=clear`, `time=1730`, `time=2200`, or
`weather=storm` using the existing daylight/weather debug controls. Normal play
still begins at Portara. Review views are temporary looks; any movement
ends one and returns to Yellow's own camera at its actual position. Quality remains governed by the existing renderer.

## Original checkpoint verification and limitations

`node test/run.mjs exterior-unit` checks real transformed ground contacts,
finite geometry, complete corridor bounds, the real Yellow body size and actual
land walkability, byte-identical original terrain, no rear beach, tiered buffers,
rendered emissive attributes and repeated disposal/rebuild. The initial run found
an approach crossing an inlet and two deeply inset rope coils; both were fixed.
`node test/run.mjs maxis-unit` additionally checks all existing Maxis seating and
media rules. Build, changed-JavaScript syntax and whitespace checks also pass.

Pre-publish visual inspection uses the project's actual Canvas renderer at noon,
late day, night, storm and low quality, covering overview, Chora, harbor, beach,
ruins and trail. Work's browser blocks the local preview URL. Canvas has existing
painter-order limitations around the large water tiles and building faces; it
cannot establish WebGL water/foam/bloom quality or hardware performance.

Required device checks: WebGL coastline/foam appearance, the seven deployed
review views, Pixel/Android frame rate and touch walking, real street/door/harbor
approaches, and extended renderer/GPU memory after scene re-entry. CPU scene
cleanup and stable instance buffers are tested; actual long-run GPU residency
and device FPS are not certified here. The unrelated baseline global-suite
failures documented in `dsb-master-layout.md` were not rerun or changed.
