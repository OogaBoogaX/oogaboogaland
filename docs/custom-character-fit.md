# Fitting a custom Ooga to the island

A short apple can look right standing still and lose both shoes inside the
first chair it sits on. Use this checklist when you change the proportions of
a character, especially the distance from hip to foot, shoulder to hand or
hip to eye. Start with [Make your Ooga](make-your-ooga.md) for setup, design
and publishing. Come back here while trying the design in the studio.

[Studio checklist](#a-first-pass-in-the-studio) ·
[Body measurements](#what-to-revisit-when-a-proportion-changes) ·
[Skin, grips, hair and cloth](sculpting-oogas.md) ·
[Island seats and controls](#check-the-island-after-the-studio) ·
[A pose that sticks](#when-a-chair-looks-wrong-check-the-previous-pose)

**Keep the character and game changes separate.** Your character file builds
the shape, joints and attachments. Try the built-in `look` options first.
[Body Frame V2](make-your-ooga.md#body-frame-v2) gives you articulated legs
and separate chair and ground poses. A custom `dress.model` can build on
`BL.bodyFrameV2.build(k)`. New movements, camera rules, seat adjustments and
changes to shared physics need [separate game review](make-your-ooga.md#6-what-a-character-file-cannot-do).
Try them in your own fork. Follow [Ask first](../CONTRIBUTING.md#ask-first)
before submitting those game changes to OBL.
The apple examples below cover both the owner's model and pose work in the
game. A bake stores geometry and measurements. It cannot install camera
code, a new grip solver or an animation for a particular table.

## A first pass in the studio

Replace `<handle>` with your GitHub login. From the island repository, run
`npm run character:studio -- <handle>`. Use **Free cam** to inspect contact
points and **1st person** to see what the player sees. Keep a picture of the
starting shape so you can compare the same angle after each change.

- [ ] **Stand and turn.** Check front, profile, back and above. Both soles
  meet the floor. The legs sit under the weight of the body. Check the two
  feet separately for toe angle, mirrored details and stray colours.
- [ ] **Look above and below.** Check both temples, loose hair, collars,
  armholes and hems. Inspect the inside colour and the space between panels.
  [Reverse faces and closed edges](sculpting-oogas.md#hair-and-clothing-from-both-sides)
  solve different problems. Blink and repeat with headwear removed.
- [ ] **Walk, run, stop and turn.** Watch a whole stride from the front and
  side. Look for sliding soles, crossing knees, hands cutting through the
  belly and shoulders pulling away. Let empty arms settle with a soft bend.
  Follow each thigh through the cloth. Watch for a stiff flap or a lining
  that stays put. Check the change from walking to running and back to idle.
- [ ] **Equip and stow.** Switch weapons with **1** and **2**. Check the grip,
  the item on the back and the draw in both directions. Repeat with the
  jetpack (**J**), then take off and land. Check the pack, straps, exhaust,
  slung item and any pet or hat from behind and in profile. Compare
  [hand size, thumb reach and wrist angle](sculpting-oogas.md#hands-that-keep-their-size)
  at the same zoom while carrying, aiming and releasing.
- [ ] **Chair and Fire.** Compare the chair with the ground sit. Look under
  the thighs and at the heels. Check knees, clothing and hands. Get up,
  walk away and sit again with gear equipped.
- [ ] **Bed and Hammock.** Turn onto the back, front and both sides in bed.
  Look down from above to see whether the whole head fits on the pillow.
  Check the face, hair, hat, back, parked gear and pet against the mattress
  or sling. Check the nearer arm, stacked legs and coverage beneath the
  [folding cloth](sculpting-oogas.md#cloth-through-a-stride-and-a-roll)
  during the turn. Get up and check that everything comes back.
- [ ] **Change views.** Look up, down and sideways in first person. Switch
  back and check that the head, face and headwear return. Check the portrait
  and try night lighting for any glowing pieces. Repeat the camera change
  lying down. The roll of the head should clear when you return to orbit.

## What to revisit when a proportion changes

The apple needed more depth while keeping its face and shoulders together.
Moving the whole character forward would also have moved its feet. Instead,
we kept the hips as the reference, adjusted the shell around them and checked
the rear clearance again. Apply the same reasoning to a long snout, a wide
coat or a large backpack.

| What changed | What to check or update |
| --- | --- |
| Height or leg length | Measure hip to sole with shoes on. In V2, keep the leg rings and knee, ankle and toe pivots aligned. Check both seated meshes as well as the standing legs. Recheck floor contact, stairs, jumps, landings and low doorways. |
| Width or depth | Check shoulder and hip spacing independently. Keep the hips centred under the finished silhouette. Measure the back again where the pack and slung gear sit. Walk beside a wall and through a narrow gap. |
| Arm length or shoulder position | Place the shoulders on the sides in both front and top views. Follow shoulder, elbow, wrist and fist through the swing. Check both hands on a two-handed item, then aim and reload. A relaxed empty hand and a hand holding a tool need different poses. |
| Head, eyes or headwear | Compare open and closed eyes, portrait, actual eye line and the head’s turn. Check the clean-room visor, hats and hair. If the head forms much of the body, inspect what remains visible when first person hides the head. |
| Hands, clothes or accessories | Check the grip after scaling a hand. Attach wrist and hand pieces to the part that moves. Try the [wardrobe](character-equipment.md), including taking the piece off, and recheck the body beneath it. |
| Pet | Walk, sprint, fly, land and rest. Check the pet’s feet, follow distance, pack or perch and space beside a hammock. Watch it catch up after a turn. |

### For people writing the model

The [contributor reference](adding-things.md) describes the hooks. These are
useful places to look when two views of the same model disagree.

- [The model builder](../src/js/models.js) uses `k.u = k.h / 16` as the size
  of one model unit. On the returned V2 body, `armX`, `armDrop`, `legX` and
  `back` are distances. `armScale` is a multiplier. The builder multiplies
  `legExtra` by the unit size when lifting the standing hip. Check the
  [V2 builder](../src/js/body-frame-v2.js) before changing those values.
  Preserve the leg rings and torso markers used to split the moving parts.
- [The crew](../src/js/crew.js) measures visual width from the torso in
  `bodyRadiusOf`. `bodyHeightOf` includes the head’s turning clearance,
  its visible children and the closed-eye mesh. Compare the silhouette
  with the [standard movement cylinder](character-repos.md#gameplay-measurements).
  A wide head or an outstretched arm can pass through a wall.
- The pack and slung gear use the model’s `back` distance. If both sink into
  a deeper body, check that distance before adjusting individual items. If
  only a blade sticks out, inspect its `slingTurn` and `slingHiltUp`.
- If the hand reaches the wrong spot, check the elbow and fist dimensions
  against the mesh. The shared `reachArm` solver has a finite reach. When a
  grip is too far away, check the seat and the control together. Stretching
  a wrist to meet one wheel can spoil every weapon grip.
- If only moving poses look wrong, compare `poseGait`, `poseEquipment`
  and `poseHands` in the crew. A held item can take control of an arm.
  The V2 `elbow.relaxed` value affects a free hand. Giving the walk and
  run different elbow bends was a separate animation change in the preview.
- If a large head hangs over the bed, compare the head pivot with the
  outer edge of the hair or shell in each sleeping pose. The crew places
  the sleeper relative to `bed.sleep.pillowZ`. A fix for one bed belongs
  with its placement code. Moving the head pivot affects every pose.

### Fitting a rounded body and its face

Compare the front and side at the same scale, then look down from above.
On the apple, a good front outline hid a dent behind each shoulder. Keep
width and front-to-back depth independent as you shape each horizontal
ring. A dip for a stem can stay local to the crown. Turn the model slowly
through the rear three-quarter view to catch flat spots between profiles.

Fit each lid and brow with a smooth curve. If the drawing is asymmetric,
fit the sides separately. Project the details onto the **finished** surface
and check them edge-on as well as straight ahead. On a curved cheek, a flat
patch can float at its ends and disappear in the middle. Check closed eyes
too. Recheck the side view after changing depth or moving the nose.

For a block head, `look.portrait.min` and `max` select cells on the voxel grid.
For a sculpted head, [frame the character button](character-repos.md#framing-the-character-button)
using the finished head's local coordinates. On the apple we measured the
fruit before adding the stem and leaf, then applied the head's offset and
scale to those corners. Leave room on both sides at button size. Changing
the crop leaves the first-person camera and collision measurements alone.

### A glove that bends at the wrist

Build the sleeve around the shoulder pivot with enough overlap to cover the
joint when the arm lifts. Line up the cuff and the palm in the forearm's
frame. In `dress.model(k)`, once you have built the two open meshes and
the body's gripping hands, give each hand both shapes.

```js
const { fingersL, fingersR } = k.parts;
fingersL.skins = { ...fingersL.skins, fist: body.handL, open: openL };
fingersR.skins = { ...fingersR.skins, fist: body.handR, open: openR };
```

An empty hand opens at a standstill. Keep the wrist origin, cuff diameter
and palm thickness the same in both shapes. If you change `armScale`, it
scales the hand too. When resizing the grip, remeasure `body.fist.palm`,
`span` and the thumb outline in `tip`. A larger mesh with the old grip
measurements can put a handle through the thumb.

Watch a full reach, contact and release from the front and side. For a
magazine swap check that the spare starts against the hip, meets the hand
before it moves and clears the belly on the return. For a rower or bike,
watch both thumbs through the full stroke. A reversed wrist can hide behind
a handle in a still picture.

For custom game animation, start from the resting mesh and bend each finger
from its own base. Keep the wrist aligned with the forearm as it turns.
Compare the first and last frames of a card peek or chip shuffle against
idle. If a seam appears only on entry, check which mesh the animation
selects before moving any vertices. The apple's moving fingers are specific
to its model. The two skins above supply the open hand and grip.

## Check the island after the studio

The studio has one chair. For a local island preview, open the built
`oogaboogaland.html` with `?debug=1&nosim=1&character=<handle>` appended to
its address. See [debug options](debug.md) for scene selection. Check that
the intended character loaded. Pick examples from the rows affected by your
changes. Try a normal approach, action and exit as well as any direct preview.

| Try | Look for |
| --- | --- |
| Headquarters bench, mirror room swivel chair, DSB audience and guest chairs | Hips supported, knees at the front edge, shoes clear of the cushion, elbows clear of the arms. Swivel through a turn and check that the body stays with the chair. |
| Poker, blackjack, DSB host desk | Check each surface from the side and through the player’s eyes. Can you see the cards or worktop and reach what you use? Compare a low table with a high counter. |
| Ember Den sectional, chaise, terrace booth and train window | Check deep cushions, reclining, nearby guests and the view after the scene moves the camera. Return to sitting and then stand. |
| EntropyLab stools and the Keep’s alchemy stations (small dragon thrones before lecterns) | Check gloves, visor, bench or lectern edge and instruments. If a suit hides gear, make sure any support beneath the character stays visible. |
| Timechain lecture hall, theater, planetarium, temple and museum ledge | Compare a low cushion, a recliner and a ledge. Look toward the screen or exhibit. Check whether the row ahead blocks the view. |
| Proof of Work-out bike and rower, hangar forklift | Watch the full pedal turn or rowing stroke from the side. Check both hands at the farthest reach, both feet at the closest point and the view past the wheel while moving. |
| Rowboat, ship’s wheel, tower cannon, ship gun and arcade rail | Check movement with the seat, aiming over nearby obstacles and where the feet land on exit. |

**Try both lengths on the articulated apple.** Press B in the studio, hub or
lab. The standing eye reaches 1.71 m, about 12 cm below the 1.83 m crown.
Walk, sprint and reverse the growth in first person. The view should follow
the eyes through the change and stay at chair height if you toggle while
seated. Check the hip joints from the side and watch the shoes roll from
heel to toe. Mount a crocodile and check both soles beside the saddle
through the hop on and off. Reduced motion switches lengths immediately.
Press again to shorten the legs. The choice lasts for the page. A bed,
chaise or hammock folds the legs away until the Ooga gets up.

**Fit the knees to the seat.** For a static chair, set `seatFront` to the
distance in metres from its anchor to the front edge. The crew checks
both V2 seated skins below the cushion and leaves a centimetre in front.
The extended apple bends its articulated legs to the floor, using
`footFloor` when the footwell and exit have different heights. Keep
moving seats aligned with their controls. Check full extension beside
the table rail, then stand and walk to catch a stale ankle or knee.

Thanks to @stacktoshi for identifying the shared knee-bend path in
[#1172](https://github.com/OogaBoogaX/oogaboogaland/pull/1172). Its
poker and chess work can call the same V2 seated pose.

**Separate seat depth from eye height.** If the shoes disappear into a deep
chair, inspect the hip’s distance from the front edge first. A short
character’s feet can dangle naturally. If the table hides the face, compare
the seated eye height with the top of the rail. Raising only the camera
leaves other players looking at a buried character.

At the poker table, [the seating model](../src/js/poker-models.js) uses
`tableSitY` to set hip height and `seatFwd` to find forward clearance.
Check [the poker scene](../src/js/scene-poker.js) and blackjack separately.
They have different seat and camera code.

**Example from the apple prototype.** We tried an automatic booster as a
local game change. A hat or a tall stem can change overall height without
moving the eyes, so we measured the seated eye line. If the eyes are 0.95 m
above the floor and the desired sightline is 1.20 m above that same floor,
the cushion needs to add 0.25 m. The rule was
`lift = max(0, target eye height − supported seated eye height)`.
Move the visible support, sitter and view together. Recheck the fit after a
wardrobe change and make sure the empty chair loses its booster.

## When a chair looks wrong, check the previous pose

![Apple lying sideways in the mirror room chair, then upright with feet clear, followed by the seated view of the screens](images/custom-character-mirror-chair.png)

In the apple preview, jumping directly from a hammock to the mirror room
left the body rotated onto its back. The chair looked fine on a fresh visit.
Moving the chair would have hidden the cause.

1. Sit from standing on a fresh visit. Save a side view and a player view.
2. Lie in the hammock, get up normally and sit in the same chair.
3. If the problem occurred during a shortcut or a scene transfer, repeat
   that exact route. Compare the three arrivals.
4. If only the transfer fails, inspect the previous pose’s cleanup. In
   [crew.js](../src/js/crew.js), compare `standPlayer` and `relocatePlayer`.
   Check the root and head rotations, including any quaternion still in
   control, the old seat’s occupant, limb poses and parked equipment.
   For a missing head, check the final camera through
   [pilot.js](../src/js/pilot.js) and `BL.pilot.settle`.

## Share what you checked

Keep matching before and after views, a short movement clip and a seated
player view. For a problem, record the character and outfit, room and seat,
what you did immediately before it, what you expected and what happened.
Say whether it also happens with a standard Ooga. If another player can
observe, compare their view with yours. Mark anything you could only stage
locally or could not verify.

Follow [Show, check, repeat](make-your-ooga.md#7-show-check-repeat) for
the preview and final checks. Compare the baked character with the source
preview before publishing. In a scratch copy, rebuild with the new bake in
`src/characters-baked/<handle>.json` and compare the same angles, including
the button. Check that you are viewing the baked revision. If only the bake
differs, inspect what [the baker](../src/js/character-baked.js) actually
stores. A custom property set on a mesh can disappear when it is restored.
Keep screenshots and proposed engine fixes
separate from the character submission.
