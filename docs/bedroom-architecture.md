# Personal bedroom architecture

See the [personal bedroom customization rules](personal-bedroom-rules.md)
for the fixed footprint and the requirements for any future custom room format.

Personal bedrooms run on the [hosted island](auth-and-presence.md#personal-bedroom-access)
and in the [local HQ preview](debug.md). The editor owns the complete layout and its byte
limit. Before accepting the architecture member, run
`BL.bedroomDesign.valid(architecture)` on both the Worker and the page.
Reject the entire update on failure and retain the last authorized layout.
Never accept a URL, geometry, numeric opening size or permission in this member.

A sample architecture member for the editor is

```json
{
  "window": { "material": "stained", "cover": "curtains", "trim": "#e7a24d" },
  "door": { "material": "timber", "pattern": "bands" },
  "partition": {
    "material": "stone",
    "door": { "material": "bronze", "pattern": "steps", "studs": true },
    "airlock": true
  },
  "master": "side",
  "lights": [
    { "kind": "wall", "at": "window", "switch": "window", "color": "#ffb752", "brightness": 1 }
  ]
}
```

## Entrances

The island owns the corridor and window dimensions. For an installed layout
the gate controller calls `BL.bedroomArchitecture.fromLayout(root, hq, row, controls)`.
The resolved row carries the island room object, public owner handle and
`row.layout.architecture` from the active slot. The call returns null when
that member is absent. The installed site is also available on
`row.architecture` for interior cover motion and firelight. Keep one site
per installed room. The controller calls
`site.dispose()` when the claim changes or the visit ends. This releases the
walls, lighting and visual nodes. Only one site can reserve light slots.
Use the eye for lighting and the player for switches and circuit updates.
Each lookup first checks the floor, ceiling and rotated footprint of the room
and its narrower corridor. Outside installed rooms, use the nearest centre
so a nearby window can still cast light outside.

For the private cutaway call
`BL.bedroomArchitecture.create(root, room, aperture, design, controls)`
with the editor's room and aperture in the same local frame. Preserve the
island radius and entrance for the partition depth. Omit the prop registry.
This preview has no world collision, no live registration and no socket.
Dispose the site when switching slots or closing the preview. The private
builder defaults to read-only with lights on. An installed circuit with
a public revision waits for a snapshot from the island.

The entrance controller keeps the usual LifeHash panel when there is no
`doorFace`. Otherwise it supplies the dimensions to that builder and keeps its
own core, mount and blocker. For an operable window the controller supplies
eased motion to `pose(slide)` instead of mounting a second window. An
optional second argument sets the cover at the same time. Omitting it
preserves the current cover. `cover(amount)` changes the cover even when
the leaves are stationary. Both values run from zero to one.
Keep a wall permanently solid and exclude it
from the window controls and acoustic openings.

The partition leaves a corridor-width centre. Its depth runs from the room
centre toward the hall. Use `BL.bedroomDesign.partitionDepth(room)` to
reserve standing room between the panels in short basement passages.
Keep the vestibule aisle clear in the editor. In furniture coordinates the
wall centre is at negative partition depth. Reserve `partitionHalf` on each
side of this plane for both furniture and its standing space. Use
`BL.bedroomDesign.anchors(width, depth, partitionDepth)` for the switch
positions, passing zero for an undivided room. The inner wall carries
the near and entry switches above the seats. Only players on the room
side can operate them. The short basement layout also shifts the side
switch clear of the monitor. Lamp mounts stay in place.

The installed partition registers its
two fixed walls with the island prop registry and removes them on disposal.
Pass the camera sweep in the gate controller's radial frame to
`partition.wallClear`, including when the centre is open.
When there is a panel, the controller registers a separate threshold and
feeds its normalized slide to `partition.pose`. Both entrances inherit the
room's permissions. Closed panels
and walls must obstruct the camera and sound. Never grant passage on the
strength of a visual slide.

For a pair, feed authorized requests, moving or open thresholds and occupied
thresholds as OUTER and INNER bit masks to `BL.bedroomDesign.targets`.
An empty mask asks both to close. The requested side waits for the other to
close. Occupancy holds a moving or open panel clear. Someone waiting at a
closed panel cannot start it while the opposite panel is closing. Leave
Door Open overrides pairing. The controller must detect a
retreat to the hall, keep the exit available after a revocation or disconnect,
and never close across a body.

The [offline presets](debug.md) use the Stage 2 entrance controller when
available. Create the architecture first so the controller can find the
partition and window. The fixture steps one local player and installs the
controller's camera sweep and sound filter until disposal. The standalone
static inner panel has no access effect. Multiplayer acceptance is pending.

## Lighting

Use a single light reservation in the hub for architecture and interiors.
After pickups, keep one slot for the island and one for the first active
fire source, with the hearth first. Pass the remaining budget to
`site.wanted(eye, budget)`. Lamps take priority over daylight and then
exterior spill. Any spare slots go to the other burning fixtures.
Call each light writer once with its reservation, even on the fallback renderer.

The interiors controller calls `site.firelight(level)` independently of
electrical power. The spill samples the window mouth. Drawing the cover
cuts both spill and incoming daylight without moving the panes. A closed
cover does not silence an open window. Sound uses the gate controller's
transmission at the listener and the source.

Live rooms start with fitted covers drawn. The interiors controller applies
the first saved position directly with `cover(amount)` after joining,
reconnecting or changing slots. Only subsequent operations animate.
The island saves which fires are burning and which covers are closed.
Each page samples the current hub sky and animates its own flame flicker.
Compare clients at the same hub hour and day, with the same window position.
After a reconnect, a closed cover must admit no daylight and leak no
hearth glow even if the panes slide.

The sunlight and spill are local point-light approximations. They do not trace
individual shadows. Validate the provisional lamp budget on both device sizes
before enabling multiple rooms.

## Multiplayer

The integrated visit needs the bedroom migrations and the shared island
controller. On the local Worker use a loopback HTTP `SITE_ORIGIN`,
`ENVIRONMENT=local` and set `BEDROOM_ACCESS`, `BEDROOM_PRIVACY`,
`BEDROOM_LIGHTING`, `BEDROOM_INTERIORS` and `BEDROOM_EDITOR` to `1`.
On the hosted island, visit a furnished room without any debug parameters.
The standalone preview uses in-memory controls for one visit.

The island socket advertises `lighting`. The page watches one nearby
room by key and public appearance revision. It sends only a watch number,
switch index, requested position and expected circuit version on a tap.
The Worker checks the live player, admission, reach and rate. At commit D1
rechecks the owner, active slot, library version, publication, moderation,
guest grant and suspension. Bit zero is owner-only power. The other bits
follow layout order. In live rooms with a circuit the supply also controls
the preset shelf strip and window lanterns. When the editor separates
the cabinet, attach its strip to the cabinet and expose that node as
`row.group.shelfAccent`. Keep the fixed lanterns in `row.group.accents`.
The desk monitor stays on.
Approved guests can use those switches with Do Not
Disturb on unless the owner also suspends them.

Nearby subscribed players apply committed updates with
`site.circuit.apply(bits, index)`. Only a changed rocker plays a cue through
the interior's spatial sound path. Snapshots use `apply(bits)` and stay
silent. A rejected command triggers a fresh read. Never replay a tap after
a disconnect. Call `room.refreshBedroomLighting(key, true)` for each
replaced room on selection, restore, active resolution or transfer. Clear
the old circuit silently until the new watch confirms its state, even at
version zero. Other library edits, including copies and slot compaction,
use `room.refreshBedroomLighting(key, false)` to renew permissions while
keeping the current lights steady. Moves and swaps
keep the owner's active slot, breaker and rocker positions. A lost claim
reserves those values until the owner selects a saved design at the new
door. Refresh watches after guest changes too. Two slots may share a public
revision and still have different switch positions. Test on staging before
any public activation.
