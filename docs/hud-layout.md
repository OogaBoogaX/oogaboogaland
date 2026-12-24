# The new HUD layout

The new layout replaces the banner, on every page. A page opened with `?ui=classic` runs the old banner instead, as the
character studio and most suite pages do. The runner respects explicit `ui=next` coverage. The flag is not remembered: the
`ooga-ui` choice the early version kept in localStorage is cleared on load.

## What goes where

- **Top left**: the equipment row (the driven Ooga's face first, a square with the face in its middle, which
  opens its Character Profile (signed out: the visitor's own read-only, or a first visit's welcome with the default
  Ooga; `profile-island.js`); on a touch screen the carry/combat target; then the jetpack and the weapons; the club
  a square as tall as the row), on every screen. It
  sits beside the rail when it fits and under it when it doesn't (all of it where not even its first two buttons fit). Where the place has its own strip of buttons (its
  views, a game's buttons), the strip follows it on the same row, or goes under it. The title, the zone line, the clock
  and the block height are gone from the screen; the menu says where the visitor is and when. No shade runs behind
  the buttons: the view goes up to the screen's top edge. The buttons stand one small gap (6px, style.css `--ui-gap`)
  in from the screen's top and sides. They are as tall as the
  rail's buttons on every screen (hud.js `fitNext`). The face and the
  touch screen's target, which switches between carry and combat, show only where the player can switch: not in a game with no Ooga to walk (Drop, Orbit, Mine, the hall's
  machines and cabinets), while a game keeps the Ooga in combat (the ghost hunt), or at a card table; Cloud Hopper keeps
  it. In either layout.
- **Top centre** starts level with the rail, inside the safe area. Music, the microphone note, pet control,
  the folded room action and duel controls take only the rows they show. Each line centres where it fits
  between equipment and rail or drops under the controls. On touch screens the optional corner map
  stays below the visible actions. The folded action leaves room for the drawer
  and the expanded room panel scrolls below the controls. Classic keeps its title above the room action.
- **Temporary messages** share a stack at the bottom centre. The newest message pushes older ones up. The stack
  fits ten lines of text or half the visible screen height, whichever is smaller. Wrapped lines count separately.
  Timed hints and dropout notices share this space with gameplay and Commons messages. If a new entry
  needs more room, the oldest entries leave first. Reload and character setup prompts stay separate.
- **Top right**, the rail, left to right:
  - Sign in, a primary button as tall as the others, shown only while signed out where the page has a backend;
    on a phone (720px or narrower) its icon alone
  - a live player's microphone: grey before voice, where a press joins it, then green while open, filling with their
    voice, and red and crossed while muted, where a press mutes or unmutes it. A desktop without touch also has the mic
    note in the middle of the top: Join voice, a button too (not over an arcade game), then whether the mic is muted
  - during pet control, Dismount or Return to Ooga below the microphone note, with the P shortcut on desktop
  - the bell, with every notification (`docs/review-notices.md`); signed out it shows too, and its list says what signing
    in brings, with Sign in where the page can
  - the menu, which holds Map, so the rail has no Map of its own and no place shows the classic Map tile
- **Touch minimap** shows just the round radar, aligned with Menu’s right edge. It shrinks to fit above
  Jump when combat or the drawer lifts the controls. Tap it to open the full map. The controls beside
  the Corner minimap switch change the radar’s range independently of the full map.
- **New notifications**, on a desktop (wider than 720px, with a mouse), pop up under the rail as cards in its glass,
  newest on top, at most three: whatever the bell would list (someone signing in or out, a run of new lines in The
  Commons, a review of the visitor's pull request). Each goes after six seconds, or stays while the pointer rests on
  the cards; a click opens it as its row under the bell would, × puts the card away and leaves it unread there, and
  opening the bell puts every card away. The bell stays the place for what was missed. The "… is online" line that
  would otherwise appear in the bottom stack stays off it when there is a card. A phone, a tablet and the classic layout have no cards.
- **The menu**, under its button. Its header names the place, carved in the island's letters as the panels' titles
  are, and gives the time and block height. Below that it lists:
  - Map, which in ₿IFRÖST also lists the other lands and the independent sites
  - Controls
  - Sound
  - the panels (Bananas, Contributing Oogas, Online Oogas, The Commons, Ooga Chat), each with its tab's pixel icon, its
    name, a line on what it holds and its unread count, the panels that are up lit and, signed out, the ones that need a
    sign-in greyed out. The Ember Den's own panel comes first among them, in the Ember Den. Choosing one opens it
    and puts the menu away. In the Ember Den's table view, where the panels lie under the table, they are left out.
  - Leave, where the place still has its banner Leave, pressing it, named for where it goes. Every portal and
    doorway is walked through, so there is none on the island and its lands, in ₿IFRÖST, DSB Land, the Ember Den or
    Ooga Arcade (each scene's `wayOut` returns null). A game keeps its Leave, back to where it was opened; a walked
    place that still has a banner Leave gives directions rather than moving the Ooga. The banner's own Leave is kept
    out of sight.
  - the account: who is signed in, with Sign out, or Sign in with GitHub

  Each item presses the control it stands for, so no scene's wiring changes. Escape, × or a press outside closes it.
  The menu names a game with no zone line of its own (Ooga Drop, Orbit, Mine, Block Frenzy) by its title card.
- **Shared controls.** Online Oogas, Contributing Oogas and Ooga Chat share one footer. It follows the lowest
  visible bottom edge among those windows, with the frontmost winning a tie. The smile opens reactions for the
  active voice session. The row reserves space for Mute/Unmute, the microphone picker and Join/Leave voice.
  If a profile fails to load, the selected handle stays visible alongside the player's voice controls.
  Unavailable actions stay disabled, including when signed out on a hosted island. The Commons and Room chat
  keep their own composer buttons. In the classic layout, which has no menu, the footer also offers sign-in or sign-out.
- **The panels' windows** have no tabs. A row of the list opens its panel, as its tab did, and clears its count: in the
  drawer while the drawer is down, else in a window of its own a step down and left of the window in front, the same
  size, so several panels can be up at once; the menu opens the next. A row whose panel is
  up brings its window to the front, and a notification opens its panel the same way. Each panel keeps its carved
  title, with an × after it that closes its window alone, in place of a phone's lower button; a window stays up until
  then, or until Escape closes the window in front. A closed window keeps its place and size, and its panel opens there
  again; the windows are remembered in this browser. A window moves by its title row, anywhere on the screen but never
  past its edge or over the buttons at the top, and resizes from its edges and, diagonally, its corners, with no marks
  on any. Each lights orange on the mainland and green elsewhere when focused, pointed at or dragged.
  Only the × answers the pointer where a resize handle overlaps it. On a phone the panels share one bottom
  drawer, resized only from its top edge, which carries a small pull bar. A window or the drawer goes up no
  further than leaves the same gap under the buttons as above them, to the screen's top.
  On phones the default Online Oogas drawer makes room for your row and the first other player's link above
  the voice footer. On short screens the movement and action controls step aside while that drawer is open.
  The classic layout keeps its one drawer, with its tabs.
- **The poker seat's panel** (the players, the board and, on the visitor's turn, the betting panel under them) is a
  window too wherever the two stand as one (wider than 560px and taller than 520px, outside the Table view): its
  Players heading (or a watched table's name) or its bare glass moves both together, kept on the screen and under the
  buttons, remembered in this browser, and let go near where it stands by default it goes back there; its edges and
  corners resize it with the windows' green lines, the top and bottom the players list's height, the sides its width.
- **The Ember Den's table view** (the 2D table, seated or watching) covers the screen, the rail standing over it with
  only the bell and the menu (the panels lie under the table, so their button stands aside). The table's own buttons
  are in the menu instead, above Map, while the table view is up (the scene's `menuItems`, game-menu.js): seated, Hand
  history, Options, and the 3D view and the 2D table side by side in one row, the one shown marked; watching, Table
  tools, Emote (its emotes open under the rail) and Walk the floor. The table's title starts on the rail's row and
  leaves the rail its corner.
- **DSB Land's arrival card** stands in the middle under the rail's row, as wide as its lines, and the menu opens over
  it.
- **The bottom** keeps only what is pressed: the Space action, and on a touch screen the move stick. A drag
  looks, so where an Ooga is driven there is no look stick: the Space action (JUMP and the rest) stands centred in its
  place under the right thumb. In combat Shoot! or Hit! stands under it, the pair centred on the same middle (dark
  glass, jump edged in amber and an attack in red, filled while pressed), the weapon in hand held to fire or charge (the
  club taken out when nothing is in hand; Cloud Hopper's hook first while it holds one), shown only where the weapon
  buttons are; both rise with the stick over an open drawer. The classic layout has no Shoot! button. Ooga Orbit and
  Ooga Drop keep the right stick, which flies them.

## The look

It follows the Ember Den's den pages (the poker tab): dark glass with a hairline edge, system lettering, quiet
translucent buttons and a distinct color for what is switched on. The classic wood and stone come
from tokens (`--planks`, `--wood`, `--stone`, `--ink` and their kin in `src/native.css`), and the new layout sets those
tokens to glass on `body[data-ui="next"]`, so every panel follows. The rest of its rules in `src/style.css` take off
what glass has no use for (nail heads, drop shadows) and place the rail, the menu, the drawer and the equipment row.
The panels keep the classic look's own type: their carved titles, the classic font for their figures and labels, and
Feed the Oogas as the classic amber button in carved lettering (`.feed-open` and `.panel-primary` keep the classic
`--ink`, `--wood-edge` and `--nail`, and their carved signs).

The island, World Map and standalone Ooga Chat share the SVG dropdown triangle in `src/native.css`. It is 10px wide,
12px from the right edge, with at least 6px clear of the label. Expandable sections point up while open.
Single-choice dropdowns keep their native keyboard behavior and use the browser's arrow in forced colors.

On the mainland, the controls and controller guides, Tess's choices, map, donation and setup dialogs,
voice picker and interaction prompts use the same glass, text and button states as the rail. Lagoon teal identifies
selected tools, tabs, enabled settings and slider levels. Green still signals presence, a live microphone
or success. Primary buttons use the orange gradient from Feed the Oogas. Highlighted borders and focus rings
use its deeper orange. Standalone Ooga Chat uses the same colours on a plain near-black page. The Ember Den keeps gold for primary buttons and focus rings and green for selections.
The chalkboard keeps its wooden frame, tool ledge and lettering. The donation screen, board art and character
portraits keep their own artwork.

On small screens the chalkboard reserves room for tools before fitting its 8 by 5 canvas. In phone landscape
the tools sit beside it. The controller editor scrolls between its header and footer. Selecting a map destination
expands the phone sheet to leave room for its settings. In short landscape windows the list sits beside the map
with the switches below the map.

Someone else's Ooga or gorilla, tapped, simply stays put: the refusal that it is not the visitor's own goes unsaid
(`net.unsaid`, checked where `pilot.js`, `clanker-play.js` and the hub would toast it). Every other refusal is still said.

## Menu reference

Use the live menus from the top-right menu button. They exercise the same markup that players use.
[Building a menu](adding-things.md#a-pop-up-or-menu) covers the shared classes.

| Open | Compare |
| --- | --- |
| Sound | Panel, close button, labelled sliders, changing values and reset |
| Controls | Selected mode, keyboard focus and touch targets |
| Map | Selected tools, long labels and the narrow layout |
| HQ room card | Fold and reopen, with a voice notice and without it |

For an authorized play-test use the built page at 1280px wide, 390×844 and in short landscape.
Start with the default HUD. Try an isolated action, a second action appearing and disappearing,
wrapped equipment, the drawer, long labels and a keyboard or touch dismissal. Check that only visible
actions take space and that focus and the last control stay reachable. Repeat in `?ui=classic`.
Record any unplayed cases in the PR. The hub's desktop and phone sessions explicitly select
`ui=next` for the room banner and shared footer. The HQ office sessions exercise the classic room card.

## Files

- `src/js/game-menu.js`: `choose(params)` (the director's, before any HUD is made) and `create()` (the rail and the
  menu; it does nothing under the classic layout)
- `src/js/hud.js` `fitNext`: places the equipment row, the place's strip and the drawer's top under the
  new layout
- `src/js/sheet.js` `toggle`, `opened`, `names` (the panels on offer), `unread` (one panel's count) and `selectTab`'s
  `viewed`
- `src/js/sound-panel.js`: opens under the menu button when its own button is not shown
- a scene's optional `menuItems()` (game-menu.js): items of its own the menu lists above Map, each `{ label, pressed,
  pair, take }`; the Ember Den's table view (`scene-poker.js`) is the one so far

## Not yet done

- The games' own HUDs, title cards and dialogs keep their wood. Only what reads the shared tokens has turned to glass.
- Escape does not open the menu.
