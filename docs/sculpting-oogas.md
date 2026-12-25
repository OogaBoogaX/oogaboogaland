# Sculpting an Ooga for movement

Start with [Make your Ooga](make-your-ooga.md) for the player’s design and
[fit the body to the island](custom-character-fit.md) for scale, joints and seats.
Use this guide when a drawing needs a custom mesh or something looks right from
only one angle. The examples come from two sculpted Oogas, one broad and one
slim. Keep the player’s own silhouette, expression and style.

## Try both studies

From the repository root, run the local Studio with the examples enabled.

```sh
npm run character:studio -- --studies
```

Choose **Ooga Study Male** or **Ooga Study Female** in the character list.
To start with the slim study, run
`npm run character:studio -- ooga-study-female --studies`.
Add `--no-open` to print the address without opening a browser.
Press **1** for the club, **2** for the rifle, **X** to switch between
carry and combat and **J** for the jetpack. Walk with **W A S D** and
try the **Bed** and **Hammock** buttons. Use **Free cam** for low angles.

The local examples have fixed sample stones and more triangles for close
inspection. The island uses the same [sculpt](../src/js/ooga-sculpt.js) and
[rig](../src/js/ooga-rig.js) with fewer triangles for the crowd. Only the
two sample names require the flag. Open a real generated handle without it
to see that contributor’s colours, height and stone. Stop with **Ctrl+C**.

Both default builds get their skin tone, hair and iris colour from the
handle. The eyebrows match the hair, including when a player changes
hair colour in the Studio. Worn eyes and colour choices take precedence.

**What travels with a character?** A character can supply shapes, colours,
pivots, measurements and supported poses. Use the stock body or
[Body Frame V2](make-your-ooga.md#body-frame-v2) where it fits. The studies also
used game code to bend elbows, curl a trigger finger, drape cloth and settle
sleeping poses. A bake cannot install those behaviours. Give every piece a
good resting shape and check the poses the game actually plays. See
[the limits of a character file](make-your-ooga.md#6-what-a-character-file-cannot-do).

## Start with the silhouette

1. Match the reference head at its original angle. Check the same face in
   profile, straight on and at portrait size. Brow weight, lid opening, nose
   projection and the corners of the mouth carry most of the expression.
   Compare the closed-eye shape too. A line under a subtle smile
   can read as a second mouth. Use a small shift at one corner instead.
2. Establish the hips, ribcage, shoulders and neck before adding detail. Shape
   the chest with a broad plane that rolls into the ribs. Continue the neck
   through the collar on connected rings. Look along the shoulder as the arm
   lifts. The top should roll into the torso without a ball or a hollow.
3. Turn sideways. Give the biceps and triceps different peaks and blend both
   into the elbow. Keep a little fullness below it, then taper to the wrist.
   Vary the depth as well as the width between builds. Reducing the whole
   limb to soften a muscle can leave an undersized forearm.
4. Carry the weight through the thighs, knees, calves and ankles. Check the
   knee bend on both steps. Flatten the sole, narrow the heel and broaden
   the ball of the foot. Mirror one toe layout in each foot’s local frame.
   Keep the big toes inside and the smallest toes supported by the outer
   edge. Check from below and during push-off. The studies use simple pads
   on fingers and toes, without nails.

## Smooth skin and keep edges crisp

A stripe across an arm can be a lighting seam. Orbit in side light. If the
outline also has a step, fix the rings first. If the silhouette is continuous,
inspect how the triangles share vertices.

- In [WebGL](../src/js/gl-renderer.js), `geometry.smooth = true` averages
  adjacent face normals by area **at each shared vertex index**. Two corners
  at identical coordinates with different indices still shade independently.
  After cutting a V2 leg into moving pieces, share matching corners within
  each continuous skin surface. Leave the knee, ankle and toe pieces free to
  rotate. Match the boundary loops and their shading in the straight pose.
- For a mesh mixing skin with hair, eyes, tusks or hide, split indices along
  material boundaries. Another option is to supply `geometry.normals`, three
  components per vertex. A nonzero direction overrides the computed normal.
  On the study heads and torsos we left `smooth` off, supplied skin normals
  and used zero vectors for flat faces. With `smooth` on, zero vectors fall
  back to the averaged normals.
  Keep sharp bevels, seams and the two sides of a thin sheet independent.
- Compare face, neck, torso, arms, hands, legs and feet together. Check open
  and closed eyes, the raised arm and the bent knee in sun, shade and at
  night. Preserve the skin colour. Emission on the skin hides the shape in
  shadow. Compare the silhouette and coverage in the fallback renderer too.

## Hands that keep their size

Use one palm and one set of finger lengths per build. Measure wrist width,
palm thickness, thumb reach and each segment once. In these studies three
fingers grow from a shallow arc across the palm and an opposing thumb starts
lower on its side. Blend the roots into the palm, leave a small web between
digits and separate the pads. Subtle knuckles read better than a row of
spheres. A thumb observed end-on can look short. Compare both hands from the
same distance with the thumb edges facing the camera.

Keep the wrist origin and scale fixed across the
[open hand and fist](custom-character-fit.md#a-glove-that-bends-at-the-wrist).
Curl each finger from its own base around the **outside** of the grip. Stop
when the pad meets it. A complete loop can bury a fingertip in the palm.
Move the contact point or turn the forearm if the wrist kinks. Recheck the
palm against the cuff at full extension and the shoulder at full lift.

| Pose | Contact to inspect |
| --- | --- |
| Idle and release | Fingers relax toward the thigh. The thumb stays on the correct side. Check the free hand during a swing too. |
| Club | Put the wrapped handle through the palm on a straight axis, heavy end up. Allow for the leather thickness. Check the butt below the hand and the full swing. |
| Rifle carry | In the study the right hand holds the stock and the left supports the wood up front. Follow each forearm straight into its palm. |
| Rifle combat | In the study the right hand holds the pistol grip and the left drops free. Only the index finger reaches the trigger. Fit the fingers and elbows after the camera updates the aim. Check the guard, recoil, reload and return to carry. |

## Fitting a seat or a prop

Give a chair all three armrest measurements in metres. Set `armTop` above
`seat.floor`, `armX` from the seat centre to the centre of either pad, and
`armFront` to the forward edge of the pad from the seat centre. For a
table, set `counterHeight` above the floor and `counterEdge` to its near
edge measured forward from the seat centre. The rig accounts for the
sitter sliding forward. Check the elbows and fingertips at both ends of
the height range, including fingers curling over the lip. Free hands
rest on the lap if there's no support in reach. A held prop or active
grip takes priority on that hand.

For a fixed bar, give the seat a `grip` with `x` (half the
distance between palms), `z` (forward from the rider) and `above` (height
above the cushion). A wheel can offset both hands with `shift` and give the
rim tangent with `ay` and `az`. Use `overhand: true` on horizontal gym bars.

For moving handles set `grip.moving`. After the crew update, limit the
stroke with `BL.oogaRig.barReach` and pass the same contact point to the
prop and `BL.oogaRig.bar`. Those helpers use the character's local frame,
so subtract the root height from the bar height. Use `BL.oogaRig.grasp`
for independent hands. For a tool carried in the right hand, set
`seat.handProp` and mount the handle along local X through `fingersR`.
Keep the existing pose for characters without the sculpted rig.

Check both builds and the extremes of player height. Look along the handle
at both ends of its travel. Check the thumb underneath, the wrist against
the rail, and the elbow against the chair. Check the free hand, the feet
and the bottom of any carried item against the ground too.

## Hair and clothing from both sides

**Find the kind of hole first.** A whole surface disappearing as you turn
usually means you are looking at its back face. A narrow wedge of scalp or
sky between two visible pieces needs geometry. A flash of colour during
motion can be two nearly coincident outer surfaces or a lining left behind.

- **Thin pieces.** For an opaque, flat-shaded sheet, emit the same colour
  with the reverse winding too. A triangle `[a, b, c]` gets a partner
  `[c, b, a]`. Reverse a copy so the original survives. With smooth normals,
  give the back its own indices and opposite normals or the two contributions
  can cancel. Check mirrored pieces for reversed winding. Apply this to loose
  locks, beard tips, body hair, torn edges and visible garment interiors.
- **Volume.** Where an edge can be seen, build a slightly inset inner
  surface and join the boundaries. Close the roots of locks and the rims of
  collars, armholes, waistbands and hems. A reverse face cannot span a gap
  between pieces. Avoid adding a second outer layer on the same plane.
- **Hairline.** Inspect from above each ear and behind the temples. Fill
  small openings beneath the existing locks with hair-coloured volume.
  Keep the outer contour and the ear clear. Seat a hair bone at the base of
  the raised tuft and turn hoops through the lobe. Check with hats on and
  off. Group short body hairs in small clusters following the body, downward
  on the chest and back, with a little variation in spacing.
- **Fit.** Build the top over the finished ribcage and continue it over the
  shoulder and down the back. Project both edges of a strap onto the body.
  Check the sides and underside with an arm raised. Fit the necklace cord
  in the same way, with the stone resting on the chest. Keep any glow or
  translucency on the stone alone.

For a default Ooga’s LifeHash pendant, the pattern covers the cut stone, including
the bevel. Both sides meet at the same rim. Fit its slope to the chest and
test the cord in profile. For repeatable details, keep the seed independent
of the outfit and body. Use a stable, namespaced owner key where one is
already available. For example, `gh:42` and `x:42` are different sample
identities even if the display name matches. A sign-in time or a handle can
collide or change. A pattern identifies no one reliably and grants no access.
Use sample keys in previews. A bake can carry the coloured faces. It cannot
look up an account or install the study’s glass effect.

## Cloth through a stride and a roll

Start with a continuous opaque lining around the hips. The studies used a
longer torn skirt and a shorter wrap made from overlapping pieces. Stagger
the points so the next panel covers each cut even at full stride. Inspect
the underside directly. A top can have an open bottom even when the skirt
is closed.

1. Pin the waistband to the hips. Let each front section follow its own
   thigh, blending across the centre. Keep the sides close and allow a
   small delayed motion at the hem. Watch from the side as each leg leads.
   A single rigid flap kicks the whole front out on every step.
2. Move the lining, trim and spots with the same surface. In the study,
   the walking deformation starts from the rest mesh each frame with
   weights prepared once. Keep moving vertices private to each wearer.
   Share immutable shapes and avoid allocations in the frame loop.
3. Inspect both the chair and the ground sit. V2 selects a fitted shape
   for each. Keep the whole lined wrap pinned to the tie, close around the
   hips and over both thighs. Check the back and sides against the cushion
   and allow for the higher knee on the ground.
   On a bed or hammock, let the centre fold settle between the
   legs with continuous coverage underneath. Check midway through a roll
   as well as at rest. Repair openings on the mesh even if the normal
   orbit camera cannot reach them.

## Gear and rest poses

Measure `back` at the part of the torso the mount touches. Check the
jetpack plate in profile on each build. With the pack off, check the
rifle receiver or thick end of the club against the back. The thinner
handle can angle toward the waist. With the pack on, check the side of
the tank against the slung item from behind and at three quarters. If
only one item floats, inspect its thickness and sling angle before moving
the common mount. Draw and stow both ways, then take off and land.

In bed, let hair sink into the pillow enough for the head to rest on it.
Check the nose and cheek from the side. The studies lie face down with
palms up when prone. On either side stack the legs with a slight knee
offset, support the lower arm and let the upper arm fall toward the ribs.
Check wrists against the face, chest and other arm. Repeat in the hammock.
Roll over in first person. Fit the head to the pillow before the camera
reads it each frame so the view stays with the head throughout the roll.
Switch back to third person while reclining, then stand and re-equip the
gear. Look for an inherited camera roll or a stuck limb.

## Compare the result

Save matching Studio views before and after a change. Include both profiles,
a high three-quarter view, a low view, a close grip and a full stride. Compare
the same pose in different light and the same light across poses. Show
the player actual game views alongside any concept art.

Bake a small version early. Extra surfaces, normals, hand poses and both
eye states all cost space. Recheck [what survives the bake](character-repos.md#the-baked-format)
and [compare the published shape with the source](custom-character-fit.md#share-what-you-checked).
A still render can show the design. The restored character in motion tells
you whether the joints, clothing and gear still work together.
