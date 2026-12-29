# DSB Studio (Milestone 9A)

Only DSB Studio is added to the reusable DSB interior registry. The Meme Factory builder and exterior geography are unchanged.

## Visit and controls

Use Space or the action button at the Studio door. The landing has a decorative jukebox to the left and an open passage to the right. Take the centre stairs to the flat audience floor, lounge and stage. The west stair leads up to the loft.

When the red **ON AIR** light is on, the stage and its three chairs are reserved for Yellow. The gorilla returns other visitors to the rear landing. The audience, lounges and loft stay open. See [ON AIR controls](dsb-studio-session.md#on-air).

Approach an open seat and use the same action to sit. The view comes forward, walking locks and looking around and throwing tomatoes remain available. Space or the single touch stand button returns the player to the aisle. The host stands to the right of the desk and the guests stand on the outside of their chairs. See [shared Studio seating](dsb-studio-session.md#user-behavior) for how a sitter appears across different versions of the room.

## DSB Spaces archive (removed)

Removed on 2026-10-21. The jukebox used to open a player for the DSB Spaces recordings, listed by a third-party WordPress page (`hodlerhiq.net`, a PHP endpoint) and played from that site. The project no longer calls any external PHP page, so the dialog, its fetch and its media permission (`media-src https://hodlerhiq.net`) were taken out. The cabinet and its sign stay as set dressing with no prompt. The validation notes below predate the removal.

## Rendering and lifecycle

Room geometry builds lazily on the first visit. Repeated seats share meshes. The first ten lights cover the low graphics tier. The window, ferry and moving highlights use the normal scene pass. The disconnected preview uses a still on the program screen. Audio and projectiles stay in the room, and leaving DSB disposes the room.

## Review views

With `net=0` on the Studio route, use `view=studio-reveal`, `studio-records`, `studio-harbour`, `studio-seat`, `studio-host` or `studio-private-bed`. These are local views for inspection. Networked visits use the ordinary entrance.

## Earlier Studio design and validation

The notes below describe previous layouts and their checks.

## Correction design references

The host desk adapts the broad wooden front, shallow top and host-behind-desk arrangement from the [Carson set](https://entertainment.ha.com/itm/movie-tv-memorabilia/memorabilia/johnny-carson-s-iconic-home-base-interview-desk-swivel-chair-guest-chair-guest-couch-coffee-table-and-full-array-of-set-el-total-17/a/7318-89236.s), [Leno desk](https://entertainment.ha.com/itm/movie-tv-memorabilia/props/jay-leno-s-home-base-interview-desk-from-the-tonight-show-with-jay-leno-nbc-tv-1992-2014-/a/7318-89237.s) and [Conan interview composition](https://www.newscaststudio.com/2018/01/16/conan-new-set/). It uses original block geometry, not copied set imagery.


## Concept polish — pending browser validation

The supplied concept board guides the lower dark ceiling and corridor, burgundy runner, dark balcony lattice rails, smaller maroon seat backs, warm aisle lights, folded curtains, stacked gold DSB / STUDIO lettering and microphone emblem directly against brick. The guest conversation area sits to the left, the lowered wooden host desk to its right, and the stand-up mic at the far right. Furniture remains original cached block geometry. The stage rig is lowered to frame the backdrop; the room retains its existing walk surfaces and three lights.

Measured Yellow: body height 1.370, body radius 0.697, standing face/head range approximately 0.881–1.288 above the floor. The ticket opening is 0.75–1.40 above the booth floor. The mic head is 0.949 above the stage, at the model's lower face. Desk top is 1.04 above the stage; seated host face starts at 1.279 above it. The host chair shares the existing seat interaction, with an audience-facing initial view and a clear stand point behind the desk. There are 39 seat anchors: 32 audience, four balcony, two guest and one host.

Available validation: normal build, syntax checks and whitespace checks pass. A headless geometry audit using the real room builder and interior collision function passes ten checks, including all stand points, booth/corridor/balcony access, host approach, window/desk scale and light budget. The existing browser checkpoint is updated to include the host in repeated seated weapon/archive cycles.

Browser validation is **not complete** for this polish. Chrome could not start because required local sockets were denied; the environment rejected escalated execution. No current visual captures, touch/gameplay, live media, or repeated renderer/listener lifecycle results are claimed. The user authorized publishing this existing correction after rerunning the available build/static/geometry checks, with interactive browser validation remaining manual. Manual review covers concept similarity; booth face alignment; microphone, desk and chair scale; host Sit / single Stand Up; seated gun/tomato actions; touch controls; jukebox playback/attenuation; and repeated entry/exit isolation and cleanup. Prior results below describe the earlier correction only.

## Previous correction validation

- Build and syntax/static checks pass.
- 25/25 focused touch checks pass at 390×844, including three complete seated gun/tomato/archive cycles, one stand-up control, sound cues, attenuation/return, exit cleanup and full DSB departure/re-entry.
- Desktop interaction/lifecycle checks pass. An initial navigation fixture aimed beyond the safe room edge for Yellow's measured 0.697-unit body radius; the fixture now targets the balcony aisle. The final desktop navigation audit confirms both complete balcony aisles, all seat approaches, corridor and ticket-booth access.
- All 28 seats sit and stand successfully; held movement reaches the stage and returns to the entrance. Standing and seated tomato throws trigger the generated throw/splat sounds. Renderer records and listener counts stay bounded across repeated visits.
- Meme Factory passes movement, current-weather restoration, ten room cycles and AudioContext disposal. Noderunner TV/radio/jukebox regression checks pass. The one console-only failure is the known software-GPU ReadPixels stall warning; no application error was logged.
- A real Year-five MP3 decoded under the Pages origin and CSP. Playback advanced from 4.85 to 7.70 seconds across silent theater / audible cabinet positions without replay; pause and exit disposal passed. The public archive returned 32 entries.
- Final corridor, upper reveal, balconies, stage, booth and mobile seated views were inspected. No lighting UI remains; three authored point lights remain.

## Original implementation validation (before correction)

- Normal build, JavaScript syntax checks and whitespace checks pass.
- Studio focused lifecycle: 17/17 desktop and 17/17 at 390×844 with real touch events. Three complete enter/sit/fire/throw/stand/play/exit cycles, then a full DSB departure/re-entry; no listener or warmed renderer-record growth.
- All 24 seats sit and stand successfully. Held movement traverses the center stairs down to the stage and back to the corridor. Seated look changes direction; keyboard V fires three existing gun rounds and T throws from the shared projectile pool.
- Live Year-five JSON supplies 32 entries. A real MP3 decoded and advanced with duration 42:07; exit left zero media elements, requests or cached archive items in the controller. Other archive routes and public CORS headers were verified with small requests.
- Existing Meme Factory functional checks pass, including ten door cycles and restoration of current night/rain. Noderunner radio/TV/jukebox correction checks pass. One Meme Factory console-only assertion encountered the known software-GPU ReadPixels stall warning; no application error was logged.
- The global unit run still encounters the pre-existing cave-dimension and mirror failures, then the unrelated breakables fixture exception. These were not changed.
- Desktop/phone layout inspection keeps all player controls visible with an independently scrolling archive list. Visuals were inspected in clear light, low quality and storm/late-day exterior conditions.

Physical-device sound balance, hardware GPU performance and final artistic approval remain human review items. No other venue interior is implemented.

## Stage-chair correction

All three stage chairs register with the existing crew seat system; no new UI or seating implementation is introduced. The browser checkpoint now exercises each stage chair individually through its existing seated gun, tomato, single stand-control and lifecycle checks. Browser interaction remains a manual review item because local Chrome IPC is unavailable. Deterministic seat checks cover the real crew sit/stand functions with the room collision function, all 39 anchors, stage approaches and chair-facing alignment.
