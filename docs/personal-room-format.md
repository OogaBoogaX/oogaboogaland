# Personal bedroom interior data

This draft is for local design review. Keep the data outside the live
manifest. The 2 KiB `main-room/room.json` format, editor, assignment and
publication paths are unchanged. No new room is activated by these tools.

## Try a design

Keep the design, artwork and optional builder in your own repository.
Only its author runs the builder. From an OBL checkout, inspect the
resulting UTF-8 JSON locally.

```sh
node scripts/room-format.mjs /path/to/room-data.json
```

A successful report lists the cost and proposed interactions. An error
names the first field to fix. Every report says `activation: false`.
This checks structure and preliminary budgets only. It cannot certify
that a design fits a door or is safe to render. No personal script, URL,
HTML, permission, door identifier or network action is part of this format.

## Check a destination and preview the room

Build the game and Worker data as for the [room editor preview](character-repos.md#preparing-a-room-change).
With Chrome available, choose an ordinary bedroom key and a new directory.

```sh
node scripts/interior-preview.mjs HQ-13 /path/to/room-data.json untracked/study
```

The tool reads the door from the built island and checks it against the
Worker's eligible bedrooms. It uses the plain shell and default bed. It
does not look up who owns the room or load anyone's live furnishings.

- `scripts/room-geometry.mjs` checks all transformed vertices, even those
  hidden or unused, against the room. It limits the sum of vertex and
  index counts across instances to 400,000. It checks each face and the
  full arc of each proposed turn against the entry, walking path, switches,
  window, bed and exits. At most one turn per node is allowed.
- Look in `review.json` for the part or anchor and the space it touches.
  The checks use conservative boxes. One part can raise several flags.
  For a design with clearance flags, the tool exits with status 1 and
  does not render. Change the source and check again at the intended door.
- On a clear result, `scripts/room-canvas.mjs` draws the design in the
  same detached editor as the existing layout preview. Compare
  `day.png` and `night.png` for the two part brightness settings under
  fixed editor lighting. If requested, `turn.png` shows the final angles
  in daylight. Water stays still. Seat and feeding requests are inert.

These static views cannot certify playability. They do not simulate
occupancy, collisions between furnishings, partitions, custom bed positions,
motion or interaction reach. The output never grants access or activates a room.

## The document

Use `format` equal to `"obl-interior-1"`, a plain `name` (1–64 UTF-16
units), `frame`, `pictures`, `geometries`, `nodes` and `interactions`.
Only `bed` is optional. Unknown fields fail. Use empty lists for absent
pictures and interactions. These limits are for prototype review, not
production entitlements.

- The frame is `{"width":7.5,"depth":9,"height":4.25}` in metres. Origin
  is floor centre. Positive x points to the bed, y up and z toward the
  window. The actual assigned boundary always takes precedence. Passage,
  floor level, door, window and partitions belong to OBL.
- Maximum 2 MiB of JSON, 96 geometries, 1–96 nodes, 40,000 stored vertices,
  30,000 stored faces and 60,000 triangles after instancing. Count even
  hidden nodes and the bed decoration. Each polygon costs its size minus two.
- Use up to 16 pictures with integer `width` and `height` of 1–256,
  65,536 pixels total. `channels` is 3 (RGB) or 4 (RGBA). `pixels` is
  the matching byte array, row major, top first.
- Arrays below and pixel bytes use canonical padded base64, little-endian.
  All indices start at zero. Numbers must be finite.

### Meshes

Use the existing Ooga mesh representation. No personal shaders or textures
from another site.

| Required field | Element type | Contents |
| --- | --- | --- |
| verts | Float32 | xyz triples in mesh space, each coordinate within ±16 m |
| sizes | Uint8 | One vertex count per face, 3–64 |
| index | Uint32 | Vertex indices in face order, exactly the sum of sizes |
| colors | Uint8 | One RGB triple per face |
| emissive | Float64 | One value per face, −1 for ordinary shading or 0–1 |

Optional material hints are boolean `smooth`, `castShadow`, `water`,
`glass` from 0 to 1, `beam` from 0 to 8, and `picture`. A picture has
an `image` index, a `rect` array of x, y, positive width and positive
height (each within ±16), and optional `add` from 0 to 1.

### Parts

Each node has a unique `name`, `place` equal to `"room"`, a `geometry`
index, `position`, `rotation` and `scale` triples, and `day` and `night`
brightnesses in 0–1. Optional `visible` is boolean. Use local scale
(positive, up to 16), rotation as x, y, z angles in radians (within ±8, applied in the
engine’s Z, X, Y order), then
translation (within ±16 m). There is no parent graph. Optional `bed`
takes a decoration geometry index and `mattress` equal to `"plain"`.
Its frame is the existing OBL bed. The island defines sleep and wake.

### Proposed interactions

Up to 16 anchors, each with a unique `id`, a `kind` and an `at` xyz
point in the nominal frame. IDs and node names are 1–40 lowercase ASCII
letters, digits or hyphens starting with a letter. These are requests for
shared behavior. They confer no ability to move or occupy anything.

| Kind | Other fields | Meaning |
| --- | --- | --- |
| seat | yaw | One proposed seat facing an absolute heading |
| turn | node, yaw | Turn a named part about its local vertical axis by this angle |
| feed | reach, eaters, treats, label, hint, seenBy | Local visual response only |

Yaw is in radians from −π to π. Feeding has reach 0.1–2 m, one to
16 distinct node names in each disjoint group, label `FEED`, a plain
hint of 1–80 UTF-16 units and `seenBy` equal to `"self"`. No media,
persistent state, rewards or player messages.

## Pilot handoff

- [Cenote](https://github.com/OogaBoogaX/oogaboogaland/issues/1834).
  Inspect the original draft 0 with
  `node scripts/room-format.mjs --pilot /path/to/room-data.json`.
  Add a destination check with
  `node scripts/interior-preview.mjs --pilot HQ-13 /path/to/room-data.json untracked/cenote`.
  This always produces diagnostics only. The report flags passage parts, the proposed standing mesh, suggested
  motions and excess brightness. It ignores the contents of the draft's
  stand and motion proposals. It never converts or clips the design.
  Keep the level floor and shared entrance. Review the side walls, pool,
  wildlife and every moving extremity with the owner.
- [HQ 4](https://github.com/OogaBoogaX/oogaboogaland/pull/1822).
  Four proposed seats, a picture on a pivot and a bed decoration exercise
  the same format. The reference remains on hold. A painted picture
  supplies no media capability. HQ 4 is excluded from ordinary claims.
  Its assignment requires separate review before activation.

Before any publication, follow the [bedroom rules](personal-bedroom-rules.md).
Validate every transformed vertex, swept motion, occupancy and collision
shape, bed and exit path against each actual destination in the reader,
preview and game. Recheck on moves and swaps. Require explicit owner choice
for a slot and preserve private designs, protected originals and the last
good layout. A rejected file must never replace it. In-game rendering, moderation,
revocation, reduced motion and live sync require separate implementation.
