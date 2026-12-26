# Shared Studio video and voice (#192)

The Studio screen and its accessible panel share one HTML video element. The reviewed catalogue in `src/js/studio-catalogue.js` is shared by the client, Worker and staging build. It includes original synthetic twelve-second and eight-second clips, captions and plain-text transcripts at same-origin `/media/` paths. Click the in-world screen or **Studio screen / audio** control to open the panel. The implementation uses the existing island Durable Object, GitHub sessions and Cloudflare Realtime SFU. There is no meeting SDK, screen capture, external video embed, recording or new paid service.

## User behavior

In DSB Studio, **Join voice** opens the same controls as **Studio screen / audio**. Choose **Enable Studio sound** to listen. An approved host starts the session with **Become host**. As a guest, take a public seat and choose **Join conversation** during open discussion or after a Q&A invitation. ON AIR reserves the stage and grants no microphone rights.

An outdoor microphone closes on entry. If the browser refuses the microphone on a first join, the Studio still tries to connect you as a listener. Listeners can use **Retry sound** without requesting microphone access. **Leave voice** and **Leave Studio audio** both stop the Studio session’s audio and cancel pending requests.

Listening does not request microphone access. The personal sound choice takes priority over host program volume. Microphone publication requires a separate click and browser permission; a host cannot activate another person's microphone. Muting/leaving Studio sound stops voice and silences the program. Sound and mic failures remain visible in the panel. Readiness distinguishes a receive session ready with no speakers from actual connecting/connected media; requesting sound does not claim successful listening. The panel reports buffering, autoplay blocking and microphone permission, offers retry, and explains disabled speaking.

### ON AIR

Inside DSB Studio, Yellow opens **Studio screen / audio** and chooses **Go ON AIR**. If someone is on stage and Yellow has motion enabled, the panel closes when the Room confirms the switch so Yellow can see the throw. The red tally replaces the small Studio lettering and a gorilla patrols the deck. Choosing **Go off air**, leaving the Studio, releasing the body or losing the connection reopens the stage.

The Room accepts the `air` command with a boolean `on` only from YellowBrokeIt's authenticated GitHub ID (328493845) with a body in the Studio. Neither the avatar, a matching display name nor hosting gives control. The panel follows the Room's `onAir` and per-connection `stageOwner` flags. This switch starts no broadcast and changes no speaking or host rules.

While live, the Room returns other stage occupants to the rear landing, checks incoming poses and refuses the three stage seats. Leaving a chair ends its existing seated privileges. The audience, galleries and upstairs loft stay accessible. The visitor and anyone who saw them on the stage or its approach see the gorilla toss them over the audience. Each viewer’s reduced motion setting skips the throw on their own screen. The Room shares the landing immediately, so the flight never blocks anyone in the audience. Disconnected solo visits have no shared stage.

### Program and microphone controls

An approved host claims the session. **Present** permits only host speech, while **Open discussion** permits seated attendees who explicitly join conversation. Pausing a program does not change the speaking mode. Host controls play/pause, seek and program volume. Host source selection and Next choose only reviewed catalogue IDs; seek bounds and synchronization use that source’s declared duration. Captions can be toggled and the transcript is available in the panel. Native captions are displayed in that accessible panel; the in-world video texture does not rasterize them. Production content requires reviewed rights, durations and captions before adding an entry; arbitrary URLs are never accepted. Host transfer is limited to another approved account in the Studio and requires renewed microphone consent. Speaking revocation is separate from personal browser mute.

`STUDIO_HOST_IDS` is a comma-separated list of stable numeric GitHub account IDs. It has no implicit default: missing, empty or malformed configuration authorizes nobody. It is independent of NPC simulation election and contributor/body ownership. Operators set it through the normal reviewed Worker configuration once a host is approved; no service configuration is changed by this PR.

The Room owns seat assignment and speaking eligibility. It checks the body, zone, proximity and exclusive occupancy against the original Studio coordinates. Older and newer pages share one ordered list of seat IDs, from the audience through the lounge, host and guests. Walking positions remain local scene coordinates. The private desk chair and bed never request a public seat.

Each public chair stores the translation from its local floor anchor to the original room anchor. After the normal proximity check and successful sit, the page sends the fitted avatar’s feet with that translation before claiming the seat. Subsequent seated poses use the same translation. A receiving Studio uses the Room’s assignment to undo it before smoothing the body, so the nameplate and collision body follow the same chair. Hearing range and the Players tab measure both visitors in the local layout. The crosshair points at the chair the visitor sees. When standing, the page releases the chair before sending the unmodified aisle position. The old and new rooms still differ away from chairs, so a walking visitor can appear inside scenery on a page with a different floor plan.

A refusal matching the pending command returns the visitor to the aisle. A delayed reply from a previous seat cannot cancel a new sit. Reconnecting requires a fresh assignment. The Room’s existing pose trust model and microphone rules are unchanged.

Optional **Moderated Q&A** keeps a raised-hand queue. The host invites a seated eligible attendee, who must still explicitly choose to unmute. Lowering a hand, standing, leaving, revocation and host transfer remove invitation authority. **Restore speaking** reverses an accidental session restriction; restoration never turns on hardware or publishes a microphone. Open discussion remains available and is the initial claimed-session mode.

Before joining, microphone selection and preflight only capture and meter locally. During a call, a successful device switch replaces the outgoing track and keeps the current mute. An ended test or held track is discarded before joining again. Leaving releases preview hardware and invalidates pending permission results. Personal program and voice sliders are separate from the host’s room program volume; host changes never override personal silence.

## State and media authority

Studio commands use the existing authenticated WebSocket. A command id is page-wide and only names the command in its `studio-result`: nothing resends a command, so the Room replays none. Host transport (play, pause, seek, source) carries the sender's view of `playbackRevision`, which only transport, a host transfer and a suspension move, and is refused when that view is stale; seats, stands and hands never refuse it, and seat and hand commands keep their own checks. The Room supplies host identity, mode, playback anchor/time, volume and per-recipient permission state, and sends Studio state to players in the Studio alone. The NPC `hostId` protocol remains separate. Accepted command state is persisted for Durable Object hibernation, and stored media cleanup retries from an alarm due at wake, never inside the constructor's `blockConcurrencyWhile`. Browser state rejects older epoch/revision snapshots.

Clients derive program position from the server playback anchor and estimated server time; normal drift beyond 450 ms seeks to the target. Playback starts muted where possible, reports gesture rejection, and resynchronizes after visibility/reconnect. Browser buffering is local and does not pause everyone's program.

SFU signaling remains server-side with the existing app secret. A per-room-connection token binds operations to the current tab. Publisher and receiver changes are serialized; publication permission is checked before and after upstream awaits. The Room owns track MID records and forcibly closes disallowed publications/subscriptions instead of trusting client mute or peer-list compliance. Pending/uncertain cleanup identifiers are persisted and retried on the existing Room alarm. Failed closure cannot be described as immediate successful revocation; diagnostics/real-SFU acceptance must verify the actual result. Provider buffering may briefly play already received packets.

Host departure suspends presentation immediately and pauses the program. No attendee is automatically promoted. An approved host explicitly reclaims the session. Sign-out, account deletion/ban, replacement, zone departure and revoked speaking reconcile server media ownership. Existing other-zone voice keeps its previous speaking rules.

Studio voice snapshots also carry the number of other receive sessions in the room. A receive-only attendee is an audience member even without a published microphone, so a host must not infer that nobody is listening from an empty list of speakers. A linked partner's receive session counts anywhere in the island room. Players in Ember Den Aquarium are in a separate room and cannot hear the Studio. The client uses the bounded server count for its existing alone gate, preserves personal mute, and clears the count on stop or zone departure. Other voice zones retain their existing behavior. Opening a fresh receiver forces a current voice snapshot even when the publisher list and audience count are unchanged.

The Studio panel can explicitly unmute an existing publication muted through the global voice control. It does not try to recapture a microphone while that publication is already active. Its normal mute action still releases publication and hardware.

## Coverage

One Worker scenario runs the real Room handlers with 8, 16 and 32 synthetic authenticated player records and a mocked SFU. It exercises receive-only presentation, all seated participants explicitly publishing in discussion, 56/240/992 directed subscriptions, forced return to presentation, Q&A invitation without automatic publication, question completion, approved host transfer with fresh consent, suspension and cleanup. It checks retained ownership during the existing late-allocation inspection window before advancing that window and requiring complete cleanup. This is simulated state/permission coverage, not live SFU transport, bandwidth, audible output or a measured provider-capacity result.

## Rendering and sound

Both WebGL2 and Canvas2D support the same dynamic image surface backed by the video element. WebGL updates the existing texture and avoids per-frame mipmap generation; video surfaces are capped at 1280×720. The native panel remains the accessible fallback. The video has one audio path, avoiding duplicate sound between the panel and the world. Received voice never enters the microphone publication. Existing echo-cancellation/noise-suppression constraints are retained; headphones are recommended for live acceptance.

Studio ambience omits the workshop hum and buzz and ducks while the shared program is playing. The DSB Spaces archive that once played from the cabinet left `rock` with its external host (the cabinet is set dressing now), so nothing else in the room has to stop when a presentation starts. No arbitrary media proxy is introduced. CSP adds only same-origin media; existing script/style restrictions remain intact.

## Acceptance limits

The island remains capped at 32 signed-in accounts, including visitors outside Studio. This is not 32 attendees plus a host. All opted-in seated speakers are eligible in discussion; there is no hidden active-speaker cap. A full-room discussion can produce 31 received audio tracks per listener and needs physical-device/load acceptance.

Physical iOS/Android sound, background/lock-screen behavior, real multi-account SFU closure, constrained-network latency and large-room audio balance require controlled staging acceptance. A tab left alone still leaves (**Are you still there?** in `docs/auth-and-presence.md`: asked after 20 minutes in voice, gone at 30, shown or hidden); uninterrupted background listening is not promised. A deployment can interrupt sockets and media. No automatic staging/production deployment accompanies this PR.

Provider contracts: https://developers.cloudflare.com/realtime/sfu/api/ ; https://developers.cloudflare.com/realtime/sfu/get-started/connection-patterns/#stop-forwarding-without-negotiation ; https://developers.cloudflare.com/realtime/sfu/concepts/negotiation/#retry-and-reconnect . Forced closure uses no SDP; inspect individual track results and retain unresolved ownership. Do not retry uncertain creation blindly.

## Open decisions

Production use still needs explicitly approved host/cohost IDs and reviewed content with distribution rights, accurate duration, captions and transcripts. The current scope is synchronized hosted clips with discussion as the initial claimed-session mode; live screen capture is a separate product decision. Live account/SFU termination, audible mixing/echo/ducking, physical iPhone/Android lifecycle and actual 8/16/32-account capacity require the corresponding environment and human/device access. Those requirements do not prevent completing and testing the implementation locally.

Outstanding product decisions: explicit approved host/cohost numeric GitHub IDs; production clips, distribution rights and captions/transcripts; whether hosted clips meet the video requirement or live screen capture is required; and whether open discussion or optional moderated Q&A should be the default. Current safe defaults are a synthetic reviewed hosted catalogue, no implicitly authorized host, explicit consent and open discussion after an approved host claims.
