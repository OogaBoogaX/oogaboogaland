# Maxis Club media theater

Starting checkpoint: `4d592e34b43362358e9c2425111484a6426148df` — `Fix DSB Studio stage seating`, on `feature/dsb-land-master`.

## Room and concept comparison

The supplied Maxis concept board is the composition reference: a narrow timber entrance with framed frog/Bitcoin art and a patterned runner; an upper rear reveal onto dense red seating; a large curtain-framed screen; side galleries with brass/dark timber railings, green lounge chairs and table lamps; a separate rear-right timber bar with bottle shelves, stools, low lounge tables, rugs and plants. The screen has original pixel frog artwork and green/orange accents. Paneled walls, brick inserts, ceiling trusses, lights, speakers, curtain folds and small brass details carry the private-club theme.

The room follows the board's composition in OogaBoogaLand's block style: the lobby is compact, the screen dominates the stepped room, the side galleries look into the auditorium, and the bar occupies the rear-right social area. The side galleries are raised platforms connected to the rear landing, rather than a second stacked floor with an accessible room beneath. Cushioned bevelled seats, diamond-patterned rugs, amber/green bottles, glasses, a drinks board, brass details, brick inserts and suspended practicals complete the dressing. Five views were rendered with the project's actual Canvas 2D renderer in Node and compared to the board again before commit. Large shell faces were subdivided to improve fallback visibility of wall art and the lighting rig. This checks composition and physical geometry; it does **not** validate WebGL lighting, touch controls, live providers or runtime camera behavior. Final visual approval remains with Yellow.

The auditorium has 40 chairs in rows A through E and six chairs marked L and R angled toward the screen. The rear landing opens onto the top of the stairs. The bar stools are decorative. All 46 places use the crew’s normal sit, stand and movement lock. The map sends the visitor to the seat’s existing approach point. A seated visitor takes one place from the simulated crowd.

Walk left behind the final row to find the lift beside the poster passage. At any door, use the two destination buttons or press **1** for the rear lounge, **2** for the lower gallery or **3** for the upper gallery. The arrow keys move your Ooga off the landing. When a lift button has keyboard focus, Up and Down ride one level. Both galleries are open for walking. Return to the lounge for the theater stairs, bar or exit.

### Standing walkthrough

Open `?scene=dsb&debug=1&nosim=1&net=0&chain=0&pos=0&interior=maxis-club&view=maxis-gallery` to start by the lower lift. The 46 chairs fill with local extras. Nineteen more guests roam and take turns using the lift. You are the twentieth standing visitor. The rear lounge is open to the stair edge and the exit remains accessible. Outside this walkthrough the stairs stay open for ordinary visits. This preview has no live standing tickets or shared movement.

In regular visits the screen shows the club artwork. The popcorn machine, eating poses, tomato impacts, sound cues and splashes are local. The previous provider player was removed because it loaded remote scripts in a same-origin frame. The rehearsal uses local files and adds no provider SDK, upload or URL input.

## Ticketed local screening

Try [Wicked’s seating and voice design](https://github.com/OogaBoogaX/oogaboogaland/issues/1647#issuecomment-7932712573) with two browser windows on one computer. Run `npm run serve -- --maxis` and open [the screening](http://127.0.0.1:8080/maxis) in both. If you set `PORT`, use that port instead. The room runs only with the explicit flag and the server bound to 127.0.0.1. No account is required.

1. Choose a free chair or use **Best available**. You can navigate with the arrow keys. Select **Preview seat** to see the screen through that chair’s centered camera. **Seat map** or Escape takes you back. The preview never holds a chair. Eighteen extras occupy fixed chairs. Select **Add popcorn** for a bucket on the way in. Skipping the walk still delivers it. **Reserve** claims it on the server for this connection. If the house fills, keep the map open. It announces and highlights a suggestion when a chair opens. You still choose whether to reserve it.
2. Watch your guest come down the aisle. The room shares the seat, start time and arrival, so everyone sees the same route without streaming movement. **Skip to seat** finishes it for everyone. Reduced motion skips the walk automatically.
3. In **Private voice**, find the other guest by seat number and request a link. They must accept. Both microphones start off. Use headphones and choose **Turn on mic** to speak. Try walking and watching the film with another, unlinked guest seated beside you. Only mutual links carry voice. **Speaking** indicates incoming audio activity. Adjust the volume or mute each linked guest for yourself. Unmuting restores their previous level. Unlinking discards their settings. A change to the group stops capture until you opt in again.
4. Press **Play** for the sample or load your own film. **Seat view** and **Center view** change the camera without standing up. The controls fold during playback. **Controls** brings them back. **Mute mic** stays available in fullscreen while transmitting.
5. Choose **Exit** on the ticket and confirm to free your chair. Closing the tab or losing the preview connection also releases it. The preview tries to reclaim the seat three times without reloading the film. If someone else took it, pick a new chair. Use **Retry** after longer outages. Your mic stops on disconnect and both guests must link again.

The preview server keeps reservations in memory and relays short microphone packets over loopback after checking each recipient. It saves no audio. The film and its controls stay local to each viewer. This exercises concurrent guests on a single machine. It does not establish production identity, event permissions, synchronized media, or capacity for 50 live connections. The normal club and offline host desk do not join the room.

### Rehearse a full house

Run `node scripts/maxis-rehearsal.mjs`. It opens a separate temporary loopback server without extras. Forty-six clients race for one chair, then take the remaining seats. Groups of up to ten disconnect and return until every guest has rejoined. The run checks agreement across all seat maps, rejection of expired tickets and removal of voice links. It reports local timings and shuts down. This measures the ticket protocol on one machine. It does not simulate rendering, microphone traffic or a production network.

## Offline screening

Run `npm run build` and open `oogaboogaland.html?scene=dsb&debug=1&net=0&nosim=1&chain=0&pos=0&interior=maxis-club&screening=1&view=maxis-host`. Try `view=maxis-seat` or `view=maxis-popcorn` for another starting position. The screening requires debug mode with networking off.

1. Select **Local file** and choose `src/media/studio-sample.mp4` or a supported MP4 or WebM up to 1280 × 720. **Host desk** → **Playlist & captions** accepts up to 12 films in selection order. The next film starts automatically when the current one ends. Attach an optional WebVTT file up to 1 MB to the current film. Set size and contrast locally. Changing film clears its captions and connection rehearsal.
2. Press **Play** to open the curtains and dim the lights. The remote folds after three seconds of playback. Press **Controls** to bring it back. Pausing or buffering brings back an automatically folded remote. The desk stays open while you use it. The room and fullscreen use the same player. Picture in picture uses the browser’s video window where supported. The custom captions are part of the page. Film volume and simulated voices are independent. Move between the galleries to hear the crowd shift across the stereo field. A soft projector tick fades in during playback. Popcorn bites have a separate crunch so a tomato impact cannot interrupt them. No microphone is opened.
3. Under **Book a show**, enter a title, duration and local start time, or use **Start in 10s**. Overlaps are rejected. The entrance board shows the next booking. The physical screen counts down during the last five minutes. Select a 1, 5 or 10 minute break before pressing **Intermission**. Playback resumes at the deadline or on **Resume show**. The booking still expires at its original end. **End show** closes early. Bookings last for this DSB visit. Leaving the club releases media and controls.
4. Under **Choose a seat**, free alternate seats and pick a gold place. **Center view** frames the screen from your side of the room, pulling back above the audience on narrow phones. **Return to my Ooga** restores your own viewpoint. When the remote folds during a centered view, **Controls** also brings back the map and tomato buttons. **Walk out** and **Walk in** move the extras between their seats and the lobby. Try **Ovation** or run **Tomato test** with a full house and the host standing for nine volleys of 46. Watch for ducking, spills and fading splashes. **Low detail** reduces idle updates and omits the beam, dust, simulated guests’ spills and camera splash.
5. During playback choose **Connection rehearsal** → **Join late**. The viewer starts behind the local host clock. Try 0, 180 or 800 ms delay and 0, 20 or 50% simulated snapshot loss. Disconnect and reconnect the viewer, then **Drop host**, **Take over** and press **Play**. A blocked browser resume may require a gesture. This models one viewer on one device.

## Proposed room contract

For discussion on [#1647](https://github.com/OogaBoogaX/oogaboogaland/issues/1647). No Worker handler or live permission change ships with this rehearsal.

- **Authority.** The service derives identity from the session, checks membership and scopes every command to the club and event. A core maintainer can grant or revoke scheduling privileges. An event owner may nominate a backup. Revalidate permissions for each command and invalidate old grants on revocation.
- **Bookings.** A request includes a unique request ID, title, bounded description, UTC start and end, access policy and an ordered list of approved media IDs. Only the service resolves asset IDs and caption tracks. Reject overlaps atomically using half-open intervals. Return the original result on a retry. Keep local file names, bytes and object URLs on the device.
- **State.** Join and reconnect return a snapshot with event ID, server time, host ID, host epoch, revision, phase, end and optional resume times, media ID, queue index, position in seconds, anchor time in milliseconds, playing flag, lights, audience policy and occupied seat IDs. Clients send intents with request ID, event ID, epoch and expected revision. On a conflict return fresh state. Ignore stale epochs, duplicates and older revisions. Request a snapshot on a gap.
- **Playback.** Only the current host may play, pause, seek, change film, set lights, take a break or close the show. While playing, add elapsed server time since the anchor to the position and clamp to the film duration. A paused anchor stays fixed. The prototype tolerates drift through 55 ms, nudges playback by 3.5% through 320 ms, then seeks. Recheck after buffering and visibility changes. Fullscreen, picture in picture, captions, volume and local mute belong to each viewer.
- **Handoff.** On host loss, freeze the position and advance the epoch. Permit only the nominated backup or an authorized replacement to claim control atomically. Publish a fresh paused anchor in a new epoch. Require explicit play. Reject commands from the previous host even if they arrive late.
- **Seats and audience.** Check capacity, seat ID and player presence before atomically assigning one place per person. Hold the seat until exit or expiry. Synchronize arrival and skip by seat and clock. Require mutual links for voice from entrance through playback, regardless of proximity. Respect self-mute and never enable a microphone remotely. The host can close the floor or disable throws. Validate gestures, rate-limit throws to three per player per second, and derive throw origins and impacts from room poses and geometry. Send short-lived effects once. Rejoining viewers get current state without replaying old splashes.
- **Lifecycle.** Close expired shows, release leases and discard transient effects. Use state changes, deadlines and the existing clock for recovery. Avoid idle room timers and per-frame playback messages.

Decisions for Wicked and maintainers include shared versus dedicated presence, 50 total versus 50 plus host, eligible grantors, backup policy, open versus invited attendance, booking fees, moderation and throw rules, media approval and rights, and whether to include streams. A local audience of 46 cannot establish live room capacity.

## Validation and manual review

Run `node test/run.mjs unit maxis-unit` for seat and actor checks, screen framing across all 46 seats, guest routes, booking boundaries, stale host state, timing and pooled effects. Run `npm run test:unit` for the full local unit suite. Verify production permissions, capacity and audio separately before rollout.

Manual GitHub Pages checks still required:

- Compare lobby, main reveal, screen, side galleries and bar to the supplied board in WebGL; check brightness, furniture scale and frame rate on phone.
- Walk the corridor, all stairs, rear landing, both galleries, every row and the screen console. Check camera wall/ceiling clipping and wide-character movement.
- Sit in main/gallery/lounge seats; free look; verify one Stand Up control; equip, aim and fire; throw tomatoes; stand safely. Repeat using touch.

Review query: `?scene=dsb&debug=1&interior=maxis-club`, with `view=maxis-lobby`, `maxis-theater`, `maxis-balcony`, `maxis-bar`, `maxis-screen` or `maxis-seat`.
