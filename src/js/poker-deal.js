// The Ember Den's dealer at work (#955): every card comes off one deck held in the dealer's left hand and flies to where
// it rests, in the order the rules engine dealt it. `poker-models.js` makes one deal a table in `build` (`create`), whose
// root takes the place of the old loose dealt card under the table's group; `scene-poker.js` feeds it each snapshot
// (`sync`) and steps it once a frame (`update`). Nothing here reads a card a viewer may not see: a hole card is a back
// until the snapshot shows its face at showdown, and a burn or a folded hand is never turned over.
//
// What a table shows is the hand's own presentation sequence (`poker-rules.js` `PLAY`, the snapshot's `sequence`: what
// the engine did, in its order, with no card in it), played back event by event, each queued once with the hand it
// belongs to and the faces it shows (a board card's from the snapshot's public board, a revealed hand's from its
// showdown cards), so a hand queued behind another never shows or loses that other's faces:
// - a new hand: if the felt still holds the last one, it is collected and shuffled first; then the hole cards one at a
//   time as the engine dealt them, from the first seat in the hand left of the button, round twice (`HOLE`), each
//   flying from the deck's top to that seat's first or second hole place (`ZONES.seats[j].hole`);
// - a fold (`FOLD`): the seat's two cards pushed face down onto the burn pile;
// - each street: a burn (`BURN`, the rules' `cursor++`) onto the burn pile, then the flop's three, the turn or the
//   river (`BOARD`), each to its own board slot, turned face up on the way; an all-in runout burns each street the same,
//   and since the rules run its streets out in one go, the dealer waits RUNOUT (`PAUSE`) before each street after the
//   first of them, so the flop, the turn and the river each get their moment;
// - the result: at a contested showdown each live hand turned face up where it lies (`REVEAL`, the engine's public
//   reveal: every hand not folded), then (`RESULT`) a hold, its first DECK_DOWN the deck set down by the left hand on
//   top of the burn pile, the collect (the scramble: the board, the hands at the seats, the burn pile and the deck slid
//   face down onto the felt before the dealer, washed round under both hands, squared into one deck between them and
//   lifted into the left hand) and the shuffle (two riffles with the inner ends curled up, each closed by a
//   cascading bridge and a square, then one cut), after which the table is `ready` for its next hand. `restTime()` is how long
//   that still takes, which the scene's next-hand countdown waits out.
// - the wait before a deal: while the scene says a hand is awaited (`expect`), with the felt clear and the deck whole,
//   at most three riffles including the two after collection. The dealer cuts once and waits with the deck in hand.
//   A new event can hurry the current riffle to its end (IDLE_OUT times as fast) before the cut.
// A card flies straight from where it is to where it rests, turning to its resting angle and turning over on the way,
// and lands exactly where the card left on the felt is drawn: a hole card on its seat's back (`table.backs[j]`'s two
// children), a board card on its slot (`table.board[k]`), a burn or a folded card as a pool card at its own spot on the
// pile. The burn pile is messy and bounded: each card's spot and angle hashed from the table, the hand and its place in
// the pile, wholly inside `ZONES.burn`, each a few millimetres (`GAP`) above every card under it. The cards on the felt,
// those in flight and the deck always add up to 52.
//
// The card nodes are made once in `create`: `POOL` (52) pool cards on the card backs' and faces' shared geometries, and three
// stacks on one cached deck geometry. For the riffle and bridge the halves show thin groups on shared curved backs.
// `update` allocates nothing. A queue running behind its snapshots plays faster (`rate`), and one more than `LAG`
// seconds behind, or a first look or a session switch (`sync`'s `snap`), starts from the snapshot as a checkpoint: what
// has played is in place at once, never replayed, and what has not goes on from where it stands. How much is still to
// play is the caller's to say (`left`); unknown, everything dealt is in place and a result's public showdown is held from
// the start. Reduced motion plays the deal as ever: a card dealt or a hand folded is the game itself.
//
// The dealer: a full-sized gorilla (`pokerModels.DEALER_SCALE`, 1) leaning over its rail (`LEAN`) with both hands at the
// table's edge. The left cradles the deck and pushes the top card across to the right thumb and fingers. During a
// shuffle each hand follows its packet. The chest leans farther for the spread and the return of the board.
// `pokerGames.aim` puts the wrists in place. `gesture(kind, x, z, seconds)` queues a reach of the
// free hand over the felt for others to use: "sweep" from (x, z) in to the pot, "push" from the pot out to (x, z).
// `chipGesture` is the chips' own (poker-chips.js): its clock runs with the chips, and the cards have first use of the hands.
// `look(seat)` turns the dealer's head to the seat whose turn it is (-1: back to its work), eased, and only while its
// hands are not dealing, gathering or shuffling, when it watches the cards.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, M = BL.models, P = BL.pokerModels, Z = P.ZONES;
  const SEATS = BL.pokerRules.SEATS, PLAY = BL.pokerRules.PLAY, TAU = Math.PI * 2;
  const K = P.CARD_K, CARD_W = P.CARD_W, CARD_L = P.CARD_L, FELT_Y = P.FELT_Y;
  // A card's paper's half thickness (poker-cards.js's 0.004 at CARD_K), and where the felt's cards stand (the table's
  // backs and board, poker-models.js): a seat's first hole card, a board card and the burn pile's lowest card flat on
  // the felt (CARD_LIFT), a seat's first a card's STACK over its second, each pile card GAP (a STACK) over every card
  // it overlaps. Like
  // the felt's own, each card's height and every STACK are raised by the table's `rise` (poker-models.js `cardRise`),
  // so no print layer flickers at any distance; on Canvas 2D the burn pile sorts as one stack (`layerAnchor`, its
  // cards' `layerBase` by height), as the hole pairs do.
  const HALF = 0.004 * K, STACK = BL.pokerCards.STACK, LEVELS = BL.pokerCards.LEVELS, GAP = STACK * K;
  // All three lie flat on the felt (poker-models.js `CARD_LIFT`), raised with the rise as the felt's own cards are.
  const LIFT = P.CARD_LIFT;
  const POOL = 52, Q = 128;
  // The deck in hand: its bottom's middle at DECK, its long side pointing out across the felt (DECK_YAW 0), PER of height a card (a deck
  // drawn as a block, far thinner than 52 of the felt's cards laid on each other), wholly inside ZONES.deck.
  const DECK_YAW = 0, PER = 0.0012;
  const DECK = Object.freeze({ x: Z.deck.x, y: 0.97, z: Z.deck.z });
  // The dealer leans over its rail by LEAN of chest pitch (agent.js's upright stance stands at 0.16), which brings its
  // shoulders 0.2 m nearer the felt; its belly still clears the rail's outer edge (the unit tier measures it).
  const LEAN = 0.3;
  // Targets for the wrists in the table frame. The palm reaches forward from the cuff under the deck.
  const PALM_DOWN = .084, GRIP_X = .182, GRIP_Z = -CARD_W / 2 - .015;
  const GRIP = Object.freeze({ x: DECK.x + GRIP_X, y: DECK.y - PALM_DOWN, z: DECK.z + GRIP_Z });
  const REST_R = Object.freeze({ x: -0.34, y: P.RAIL_TOP + 0.09, z: -P.RAIL_B }), REST_L = Object.freeze({ x: 0.34, y: REST_R.y, z: REST_R.z });
  const TAKE_X = DECK.x - .338, TAKE_Z = DECK.z - .046, TAKE_UP = -.142;
  const PEEL_X = -.112, PEEL_Y = .019, PEEL_Z = .078;
  // The shuffle, in the air over the felt's edge before the dealer: the halves' bottoms' middles at SHUF +-HALF_X (their
  // short ends toward the middle), the hands at their outer ends.
  // The fists hold each half flat at its outer end, FIST from its edge to the fist's middle, halfway up it.
  // The deck and its halves lie turned SHUF_YAW through the shuffle, long side across the table and short ends to the
  // fists (SHUF_HW the half length so turned). CUT_X keeps the halves clear as they trade places.
  const SHUF = Object.freeze({ x: -0.06, y: 0.95, z: -1.56 }), FIST = 0.03, SHUF_YAW = Math.PI / 2, SHUF_HW = CARD_L / 2, HALF_X = SHUF_HW + 0.02, CUT_X = 2 * SHUF_HW + 0.04;
  // The hands' reach from the new body's shoulders as it leans (measured in the unit tier): a gesture's target is held
  // inside it. The hands ease to their targets at EASE a second.
  const SHOULDER_X = 0.488, SHOULDER_Y = 1.7, SHOULDER_Z = P.DEALER_Z + 0.21, REACH = 1.06, EASE = 24;
  // Event kinds.
  const HOLE = 1, BURN = 2, BOARD = 3, FOLD = 4, REVEAL = 5, HOLD = 6, COLLECT = 7, SHUFFLE = 8, GESTURE = 9, PAUSE = 10, SPREAD = 11, GATHER = 12;
  const KIND = Object.freeze({ HOLE, BURN, BOARD, FOLD, REVEAL, HOLD, COLLECT, SHUFFLE, GESTURE, PAUSE, SPREAD, GATHER });
  // The deck spread face up in order in an arch before the dealer while a table waits for its game (`spread`): turned
  // over and slid out to the arch's left end (SPREAD_MOVE), then run out along it card by card (the rest of SPREAD_T);
  // gathered back the same way in GATHER_T. ARCH_Z is the crown of the ribbon, near the centre of the felt.
  const SPREAD_T = 1.8, SPREAD_MOVE = .4, GATHER_T = BL.pokerRules.DEAL.GATHER_ARCH, GATHER_MOVE = .35;
  const ARCH_R = 1.25, ARCH_A = .86, ARCH_Z = -.215, ARCH_REACH = .22;
  const SPREAD_RUN = SPREAD_T - SPREAD_MOVE - ARCH_REACH, GATHER_RUN = GATHER_T - GATHER_MOVE - ARCH_REACH;
  // The wait before each further street of a runout (s), the rules' own (`DEAL.RUNOUT`), which a hosted table's server
  // times its next hand by too (worker/src/games/poker-play.js).
  const RUNOUT = BL.pokerRules.DEAL.RUNOUT;
  // Timings (s, at rate 1): the dealer's pace the server times its clocks by too (poker-rules.js `DEAL`), and the page's
  // own a fold's slide and a hand turned over. The shuffle's stages are each the end of its time: gather into both hands,
  // then twice split, riffle, bridge and square, then a cut (lift the top half aside, set the rest on it, back to the
  // middle), then the deck back to the left hand.
  const { TAKE, BEAT_HOLE, BEAT_BURN, BEAT_BOARD, FLY, FLY_M, BEAT_FOLD, BEAT_REVEAL, SHOW, FOLD_WIN, PICK, BACK, DECK_DOWN, BEAT_DRAW, DRAW_HOLD } = BL.pokerRules.DEAL;
  const { MUCK_SPREAD, MUCK_WASH, MUCK_SQUARE, MUCK_LIFT } = BL.pokerRules.DEAL, MUCK = MUCK_SPREAD + MUCK_WASH + MUCK_SQUARE + MUCK_LIFT;
  // Hands draw the muck off the pile into a loose oval on the felt. Each
  // card slides and spins independently, in fixed steps of the deal clock.
  const MUCK_AT = Object.freeze({ x: .025, z: -1.025 }), MUCK_HX = .65, MUCK_HZ = .33, MUCK_THIN = .21;
  const WASH_HZ = 120, WASH_N = Math.round(MUCK_WASH * WASH_HZ);
  // A flat hand bears on the felt at the fingertips, forward of the wrist.
  const PAD_Y = .078, PAD_Z = .205, RECEIVE = .21, RECEIVE_Z = -.285, WIND_UP = .15;
  const SLIDE = 0.45, TURN = 0.35;
  const { GATHER: SH_GATHER, SPLIT: SH_SPLIT, RIFFLE: SH_RIFFLE, BRIDGE: SH_BRIDGE, SQUARE: SH_SQUARE, CUT: SH_CUT, HOME: SH_HOME } = BL.pokerRules.DEAL;
  const SH_ROUND = SH_SPLIT + SH_RIFFLE + SH_BRIDGE + SH_SQUARE, SH_TIME = SH_GATHER + 2 * SH_ROUND + SH_CUT + SH_HOME;
  const CUT_START = SH_GATHER + 2 * SH_ROUND;
  const LAST_RIFFLE = SH_GATHER + 3 * SH_ROUND;
  // A queue more than LAG seconds behind snaps; behind by more than CATCH it plays up to MAX_RATE times as fast.
  // A complete showdown hold, collection and shuffle can still be on screen when the next hand arrives.
  const LAG = SHOW + MUCK + SH_TIME, CATCH = 1.2, MAX_RATE = 4;
  // The wait's shuffle is left IDLE_OUT times as fast as it plays. The dealer's head turns at most LOOK_MAX either way
  // toward a seat, eased at LOOK_EASE a second; LOOK_FROM is how far ahead of its feet its head leans over the rail.
  const IDLE_OUT = 3, LOOK_MAX = 1.25, LOOK_EASE = 6, LOOK_FROM = 0.25;
  // The farthest a hole card flies (m), for the deal's time left before its last card is down.
  const FLY_REACH = 3;
  // An event's whole time, added up here once (a sum made as an event starts would be a new heap number each time).
  const DUR_HOLE = TAKE + BEAT_HOLE, DUR_BURN = TAKE + BEAT_BURN, DUR_BOARD = TAKE + BEAT_BOARD, DUR_DRAW = TAKE + BEAT_DRAW;
  // Where the cards lie on the felt, flat: each seat's two hole cards and its bet and each board slot, x and z, and each seat's yaw.
  const HOLE_XZ = new Float64Array(SEATS * 4), SEAT_YAW = new Float64Array(SEATS), SLOT_XZ = new Float64Array(10), BET_XZ = new Float64Array(SEATS * 2);
  for (let j = 0; j < SEATS; j++) { BET_XZ[j * 2] = Z.seats[j].bet.x; BET_XZ[j * 2 + 1] = Z.seats[j].bet.z; SEAT_YAW[j] = Z.seats[j].cards.yaw; for (let k = 0; k < 2; k++) { HOLE_XZ[j * 4 + k * 2] = Z.seats[j].hole[k].x; HOLE_XZ[j * 4 + k * 2 + 1] = Z.seats[j].hole[k].z; } }
  for (let k = 0; k < 5; k++) { SLOT_XZ[k * 2] = Z.slots[k].x; SLOT_XZ[k * 2 + 1] = Z.slots[k].z; }
  // The turn of the dealer's head toward each seat's sitter (+ to its left, the table's +x), and of its eyes (-1 to 1, the
  // same way). The head turns at most HEAD_MAX, so it never cranks round to the seats beside it or a couple along; the
  // eyes slide the rest of the way, all of it by EYE_FULL past that.
  const HEAD_MAX = 0.45, EYE_FULL = 0.6;
  const SEAT_LOOK = new Float64Array(SEATS), SEAT_EYE = new Float64Array(SEATS);
  for (let j = 0; j < SEATS; j++) {
    const a = Math.atan2(P.SEATS[j].hipX, P.SEATS[j].hipZ - P.DEALER_Z - LOOK_FROM), m = Math.abs(a);
    SEAT_LOOK[j] = Math.sign(a) * Math.min(m, HEAD_MAX, LOOK_MAX);
    SEAT_EYE[j] = Math.sign(a) * Math.min(1, Math.max(0, (m - HEAD_MAX) / EYE_FULL));
  }
  // The dealer's eyes, as parts that can slide: the head draws its irises and their glints into its own face, so a plate
  // in the socket's own colour is laid just proud of each socket and the irises and glints, copied from the face, just
  // proud of that, on a node that moves along the head's x. Found from the head's own faces, once a head geometry; null
  // for a head with no such eyes. EYE_SLIDE is how far the irises go to either side, inside the socket.
  const EYE_SLIDE = 0.04, EYE_PROUD = 0.002, eyeParts = new WeakMap();
  const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const eyesOf = geo => {
    if (eyeParts.has(geo)) return eyeParts.get(geo);
    const V = geo.verts, boxes = new Map();
    // Every face square to the head's forward axis, gathered by its colour and its plane into its bounds.
    for (const f of geo.faces) {
      const z = V[3 * f.i[0] + 2];
      let flat = true;
      for (const i of f.i) if (Math.abs(V[3 * i + 2] - z) > 1e-4) { flat = false; break; }
      if (!flat || f.i.length < 3) continue;
      const key = f.color.join() + "@" + z.toFixed(4); let b = boxes.get(key);
      if (!b) boxes.set(key, b = { color: f.color, emissive: f.emissive || 0, z, lo: [Infinity, Infinity], hi: [-Infinity, -Infinity], parts: [null, null] });
      // Its two sides kept apart (`parts`: left of the head's middle, right of it), each the bounds of its faces there.
      let x0 = Infinity, x1 = -Infinity;
      for (const i of f.i) { x0 = Math.min(x0, V[3 * i]); x1 = Math.max(x1, V[3 * i]); }
      const part = b.parts[x0 + x1 < 0 ? 0 : 1] || (b.parts[x0 + x1 < 0 ? 0 : 1] = [Infinity, Infinity, -Infinity, -Infinity]);
      for (const i of f.i) {
        const x = V[3 * i], y = V[3 * i + 1];
        part[0] = Math.min(part[0], x); part[1] = Math.min(part[1], y); part[2] = Math.max(part[2], x); part[3] = Math.max(part[3], y);
        b.lo[0] = Math.min(b.lo[0], x); b.lo[1] = Math.min(b.lo[1], y); b.hi[0] = Math.max(b.hi[0], x); b.hi[1] = Math.max(b.hi[1], y);
      }
    }
    // The iris: a coloured (not grey) pair, one square each side, mirrored about the head's middle; the socket the
    // colour on the same plane that holds them with room to slide; the glint a colour on that plane inside the irises.
    let iris = null, socket = null, glint = null;
    for (const b of boxes.values()) {
      const [l, r] = b.parts, c = b.color;
      if (!l || !r || Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 24 || Math.abs(l[0] + r[2]) > 1e-3 || Math.abs(l[2] + r[0]) > 1e-3) continue;
      if (Math.abs((l[2] - l[0]) - (l[3] - l[1])) > 1e-3 || l[2] - l[0] > 0.1) continue;
      for (const s of boxes.values()) if (s !== b && s.z === b.z && s.lo[0] <= b.lo[0] - EYE_SLIDE && s.hi[0] >= b.hi[0] + EYE_SLIDE && s.lo[1] <= b.lo[1] + 1e-4 && s.hi[1] >= b.hi[1] - 1e-4 && s.hi[1] - s.lo[1] < 0.1) { iris = b; socket = s; }
      if (iris) break;
    }
    if (iris) for (const b of boxes.values()) if (b !== iris && b !== socket && b.z === iris.z && b.lo[0] >= iris.lo[0] - 1e-4 && b.hi[0] <= iris.hi[0] + 1e-4 && b.lo[1] >= iris.lo[1] - 1e-4 && b.hi[1] <= iris.hi[1] + 1e-4) glint = b;
    let out = null;
    if (iris) {
      const flat = (b, z, [x0, y0, x1, y1]) => M.box({ w: x1 - x0, h: y1 - y0, d: EYE_PROUD, color: hex(b.color), emissive: b.emissive, offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: iris.z + z } });
      const plate = M.characterGeometry(flat(socket, EYE_PROUD / 2, [socket.lo[0], socket.lo[1], socket.hi[0], socket.hi[1]]));
      const pupils = M.characterGeometry(M.merge(...iris.parts.map(r => flat(iris, 1.5 * EYE_PROUD, r)), ...(glint ? glint.parts.filter(Boolean).map(r => flat(glint, 2.5 * EYE_PROUD, r)) : [])));
      out = { plate, pupils };
    }
    eyeParts.set(geo, out);
    return out;
  };
  // A table its players deal (`table.players`, a private room's): the deck is dealt by whoever holds the button, in the
  // same frame as a gorilla's, stood PLAYER_AHEAD behind where that frame has its dealer so the deck comes to their own
  // hands. Between the cards the deck lies by them on the felt (`REST_DECK`, beside their hole cards), lifted in LIFT_T
  // s, and after each hand it goes round to the next dealer in PASS_T s. What is dealt, and when, is the server's as ever.
  const PLAYER_AHEAD = 2.063, LIFT_T = .2, PASS_T = .7, TAKE_IN = .42, TAKE_GAP = .05;
  // While the table waits for its game the deck is spread as on the hall's tables, from the middle of the long side (MID's
  // place, whoever deals), and goes back to the dealer once gathered.
  const MID = 4;
  const REST_DECK = new Float64Array(SEATS * 2);
  for (let j = 0; j < SEATS; j++) {
    const q = Z.seats[j].cards, right = q.hw + CARD_W / 2 + .07;
    REST_DECK[j * 2] = q.x - Math.cos(q.yaw) * right; REST_DECK[j * 2 + 1] = q.z + Math.sin(q.yaw) * right;
  }
  // Each table's live deal by the table's index (`chipGesture`), from the playing scene's `register` to its `dispose`.
  const live = new Array(BL.pokerRules.TABLES || 8).fill(null);
  const ACTION = { take: 1, follow: 2, chips: 3, rest: 0 };
  const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const bump = u => u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
  // Two opposing circles with the hands out of phase so one pushes
  // through the middle while the other sweeps up the outside. Store the
  // contact point and wrist yaw for both hands at each step, shared by all tables.
  const strokes = new Float32Array((WASH_N + 1) * 6);
  for (let j = 0; j <= WASH_N; j++) {
    const w = j / WASH_N, start = smooth(w / .16), end = smooth((w - .83) / .17);
    for (let o = 0; o <= 3; o += 3) {
      const side = o ? -1 : 1, q = j * 6 + o;
      const a = TAU * 2 * w - 1.76 + side * 1.2 + .24 * Math.sin(TAU * w);
      const x = .288 + .301 * Math.cos(a), z = .238 * Math.sin(a);
      strokes[q] = MUCK_AT.x + side * (.24 * (1 - start) + x * (start - end) + .59 * end);
      strokes[q + 1] = MUCK_AT.z - .24 * (1 - start) + z * (start - end);
      strokes[q + 2] = -side * ((.18 - .22 * Math.cos(a)) * (start - end) + .45 * end);
    }
  }
  // Each viewer sees the same pile and the same strokes.
  const hash = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

  // ---- the deck's one geometry ------------------------------------------------------------------------------------
  // A block a card's size round its rounded outline, from y 0 to 1 (a node scales it to its height), its sides banded
  // like the edges of a stack, open on top: each stack wears a real card back there (`stack` in `create`), the one every
  // dealt card shows, at a dealt card's size. Built at room size, so a deck node scales only its height.
  const deckGeometry = M.cached(() => {
    const g = M.geometry(), W = CARD_W / 2, L = CARD_L / 2, R = 0.034 * K, ring = [];
    const rgb = BL.math.hexToRgb, PAPER = rgb("#fffdf6"), EDGE = rgb("#ddd4c2");
    for (let c = 0; c < 4; c++) {
      const cx = c === 0 || c === 3 ? W - R : -(W - R), cz = c < 2 ? L - R : -(L - R);
      for (let s = 0; s <= 4; s++) { const a = c * Math.PI / 2 + s * Math.PI / 8; ring.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); }
    }
    const n = ring.length, at = (p, y) => M.pushVert(g, p[0], y, p[1]);
    // A face looking up wants its outline clockwise seen from above (the card's own print's winding), down the other way.
    const up = (pts, y, color) => { const idx = pts.map(p => at(p, y)); let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - a[1] * b[0]; } if (area > 0) idx.reverse(); M.face(g, idx, color); };
    const down = (pts, y, color) => { const idx = pts.map(p => at(p, y)); let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - a[1] * b[0]; } if (area < 0) idx.reverse(); M.face(g, idx, color); };
    down(ring, 0, PAPER);
    const bands = [0, 0.3, 0.36, 0.64, 0.7, 1];
    for (let b = 0; b + 1 < bands.length; b++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, c = b % 2 ? EDGE : PAPER;
      M.face(g, [at(ring[i], bands[b]), at(ring[i], bands[b + 1]), at(ring[j], bands[b + 1]), at(ring[j], bands[b])], c);
    }
    // Outline faces would cost thousands of targets for nothing: the deck is never pickable or outlined.
    return g;
  });

  // ---- the arm aim (poker-games.js's, which poses its croupiers with it) ----------------------------------------------
  const aim = BL.pokerGames.aim;

  // ---- the shuffle, baked once ---------------------------------------------------------------------------------------
  // The shuffle's poses sampled SH_RATE times a second over SH_TIME, each sample SH_S numbers: the deck in hand's, then
  // the two halves' (bottom middle x y z, yaw, roll, cards), then the left fist's and the right's targets (x y z). A table
  // reads them back with straight-line steps between samples, so a frame of the shuffle calls nothing.
  const SH_RATE = 120, SH_S = 24, SH_N = Math.ceil(SH_TIME * SH_RATE) + 2;
  // The flat packets interlock over just the last tenth of a card.
  const LOCK_X = SHUF_HW * .9;
  const buildShuffleTable = (surfaceY, riffle = SH_RIFFLE) => {
    const round = SH_SPLIT + riffle + SH_BRIDGE + SH_SQUARE;
    const duration = SH_GATHER + 2 * round + SH_CUT + SH_HOME, samples = Math.ceil(duration * SH_RATE) + 2;
    const supported = surfaceY !== undefined, baseY = supported ? surfaceY : SHUF.y;
    // The blackjack table still uses its original closed hand.
    const home = supported ? { x: DECK.x, y: DECK.y - .1, z: DECK.z - CARD_L / 2 - .05 } : GRIP;
    const T = new Float32Array(samples * SH_S), POSE = new Float64Array(5), want = new Float64Array(6);
    const mock = () => ({ visible: false, n: 0, position: { x: 0, y: 0, z: 0 }, rotation: { y: 0, z: 0 } });
    const deck = mock(), halfA = mock(), halfB = mock();
    const place = (node, n) => { node.visible = n > 0; node.n = n > 0 ? n : 0; node.position.x = POSE[0]; node.position.y = POSE[1]; node.position.z = POSE[2]; node.rotation.y = POSE[3]; node.rotation.z = POSE[4]; };
    const pose = t => {
      const L = 0, R = 3; let topHalf = 0, a = 26, bN = 26, mid = 0, ax = SHUF.x + HALF_X, bx = SHUF.x - HALF_X, y = baseY, ra = 0, rb = 0, lift = 0;
      if (t < SH_GATHER) {
        // The deck from the hand to the middle, turning its long side toward the table's middle.
        const u = smooth(t / SH_GATHER);
        POSE[0] = DECK.x + (SHUF.x - DECK.x) * u; POSE[1] = DECK.y + (baseY - DECK.y) * u + 0.04 * bump(u); POSE[2] = DECK.z + (SHUF.z - DECK.z) * u; POSE[3] = DECK_YAW + (SHUF_YAW - DECK_YAW) * u; POSE[4] = 0; place(deck, 52);
        halfA.visible = halfB.visible = false;
        want[L] = deck.position.x + SHUF_HW + 0.05; want[L + 1] = deck.position.y + 0.02; want[L + 2] = deck.position.z - 0.02;
        want[R] = deck.position.x - SHUF_HW - 0.05; want[R + 1] = deck.position.y + 0.02; want[R + 2] = deck.position.z - 0.02;
        return;
      }
      let s = t - SH_GATHER;
      if (s < 2 * round) {
        s %= round;
        if (s < SH_SPLIT) {
          const u = smooth(s / SH_SPLIT);
          ax = SHUF.x + HALF_X * u; bx = SHUF.x - HALF_X * u;
          if (!supported) {
            lift = .03 * bump(u);
            topHalf = (26 * PER + GAP) * (1 - smooth((s / SH_SPLIT - .8) / .2));
          }
        } else if (!supported) {
          const u = (s - SH_SPLIT) / riffle, v = (s - SH_SPLIT - riffle) / SH_BRIDGE;
          const gap = (HALF_X + (LOCK_X - HALF_X) * smooth(u / .4)) * (1 - smooth((v - .48) / .78));
          ax = SHUF.x + gap; bx = SHUF.x - gap;
          if (s >= SH_SPLIT + riffle + SH_BRIDGE + SH_SQUARE * .6) { mid = 52; a = bN = 0; }
        } else if (s < SH_SPLIT + riffle) {
          // The halves tip in and their cards fall together, interleaved, into one stack between them.
          const u = (s - SH_SPLIT) / riffle, k = smooth(u);
          mid = Math.round(52 * k); a = Math.ceil((52 - mid) / 2); bN = 52 - mid - a;
          ax = SHUF.x + HALF_X * (1 - 0.35 * k); bx = SHUF.x - HALF_X * (1 - 0.35 * k);
          // Raise the inner ends to release the cards. Both outer ends stay planted on the cloth.
          ra = .19 * bump(u); rb = -ra; lift = SHUF_HW * Math.sin(ra);
        } else if (s < SH_SPLIT + riffle + SH_BRIDGE) {
          // The bridge: the stack arched up between the hands and let fall.
          const u = (s - SH_SPLIT - riffle) / SH_BRIDGE; mid = 52; a = bN = 0; ra = 0.12 * bump(u); y = baseY + SHUF_HW * Math.sin(ra);
        } else { mid = 52; a = bN = 0; }
      } else if (!supported && s < 2 * round + SH_CUT) {
        // In-hand cut. Peel the top packet to the right, pass it below
        // the other only once the inside edges clear, then close and square.
        const u = (s - 2 * round) / SH_CUT;
        const open = smooth((u - .03) / .42), close = smooth((u - .46) / .42);
        const apart = open - close, swap = smooth((u - .29) / .33);
        const height = 26 * PER + .043 * (smooth(u / .29) - smooth((u - .62) / .28));
        const centre = SHUF.x - .045 * apart, reach = (CUT_X / 2 + .02) * apart;
        ax = centre + reach; bx = centre - reach;
        lift = height * swap;
        topHalf = height * (1 - 2 * swap);
        if (u >= .9) { mid = 52; a = bN = 0; }
      } else if (s < 2 * round + SH_CUT) {
        // The cut: the top half lifted aside to the right, the rest set on it, and back to the middle.
        const u = (s - 2 * round) / SH_CUT;
        if (u < 0.4) { const k = smooth(u / 0.4); POSE[0] = SHUF.x - CUT_X * k; POSE[1] = baseY + 26 * PER * (1 - k) + 0.06 * bump(k); POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = 0; place(halfB, 26); POSE[0] = SHUF.x; POSE[1] = baseY; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = 0; place(deck, 26); halfA.visible = false; }
        else if (u < 0.75) { const k = smooth((u - 0.4) / 0.35); POSE[0] = SHUF.x - CUT_X; POSE[1] = baseY; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = 0; place(halfB, 26); POSE[0] = SHUF.x - CUT_X * k; POSE[1] = baseY + 26 * PER * k + 0.06 * bump(k); POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = 0; place(deck, 26); halfA.visible = false; }
        else { const k = smooth((u - 0.75) / 0.25); halfB.visible = halfA.visible = false; POSE[0] = SHUF.x - CUT_X * (1 - k); POSE[1] = baseY; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = 0; place(deck, 52); }
        want[L] = deck.position.x + SHUF_HW + 0.05; want[L + 1] = deck.position.y + 0.02; want[L + 2] = SHUF.z - 0.02;
        want[R] = halfB.visible ? halfB.position.x - SHUF_HW - 0.05 : deck.position.x - SHUF_HW - 0.05; want[R + 1] = baseY + 0.04; want[R + 2] = SHUF.z - 0.02;
        return;
      } else {
        // Home: back into the left hand's grip, its long side across the table again.
        const u = smooth((s - 2 * round - SH_CUT) / SH_HOME);
        POSE[0] = SHUF.x + (DECK.x - SHUF.x) * u; POSE[1] = baseY + (DECK.y - baseY) * u; POSE[2] = SHUF.z + (DECK.z - SHUF.z) * u; POSE[3] = SHUF_YAW + (DECK_YAW - SHUF_YAW) * u; POSE[4] = 0; place(deck, 52);
        halfA.visible = halfB.visible = false;
        want[L] = SHUF.x + HALF_X + SHUF_HW + 0.05 + (home.x - SHUF.x - HALF_X - SHUF_HW - 0.05) * u; want[L + 1] = baseY + 0.02 + (home.y - baseY - 0.02) * u; want[L + 2] = SHUF.z + (home.z - SHUF.z) * u;
        want[R] = deck.position.x - SHUF_HW - 0.05 + (REST_R.x - deck.position.x + SHUF_HW + 0.05) * u; want[R + 1] = baseY + 0.04 + (REST_R.y - baseY - 0.04) * u; want[R + 2] = SHUF.z + (REST_R.z - SHUF.z) * u;
        return;
      }
      POSE[0] = ax; POSE[1] = y + lift; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = ra; place(halfA, a); POSE[0] = bx; POSE[1] = y + lift + topHalf; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = rb; place(halfB, bN); POSE[0] = SHUF.x; POSE[1] = y; POSE[2] = SHUF.z; POSE[3] = SHUF_YAW; POSE[4] = mid === 52 ? ra : 0; place(deck, mid);
      // Each fist against its half's outer end, halfway up it (the whole stack's once the halves are one).
      const hA = (a || mid) * PER / 2, hB = (bN || mid) * PER / 2;
      want[L] = (a ? ax : SHUF.x) + SHUF_HW + FIST; want[L + 1] = y + lift + hA; want[L + 2] = SHUF.z;
      want[R] = (bN ? bx : SHUF.x) - SHUF_HW - FIST; want[R + 1] = y + lift + hB; want[R + 2] = SHUF.z;
    };
    for (let i = 0; i < samples; i++) {
      deck.visible = halfA.visible = halfB.visible = false;
      pose(Math.min(duration, i / SH_RATE));
      const o = i * SH_S;
      [deck, halfA, halfB].forEach((n, k) => { const q = o + k * 6; T[q] = n.position.x; T[q + 1] = n.position.y; T[q + 2] = n.position.z; T[q + 3] = n.rotation.y; T[q + 4] = n.rotation.z; T[q + 5] = n.visible ? n.n : 0; });
      if (supported) {
        // Keep the knuckles just above the cloth when the fingertips meet the packet edges.
        want[1] = Math.max(want[1], baseY + .07);
        want[4] = Math.max(want[4], baseY + .07);
      }
      for (let k = 0; k < 6; k++) T[o + 18 + k] = want[k];
    }
    return T;
  };
  const shuffleTable = M.cached(() => buildShuffleTable());

  // Thin groups of cards alternate between the two hands. Bake the bend of each group
  // at the packet clock's sample rate, shared across tables and repeated shuffles.
  const LEAVES = 24, PITCH = 52 * PER / LEAVES, STEPS = 20, CURL = .78, ARCH = 1.32;
  const shuffleBends = M.cached(() => {
    const { backs, edgeReach, height } = BL.pokerCards.shuffleBacks(STEPS, CURL, ARCH, PITCH / K, LOCK_X / K);
    const bends = new Uint8Array(SH_N * LEAVES), spread = new Float32Array(SH_N);
    const over = new Float32Array(SH_N), hook = new Float32Array(SH_N);
    for (let j = 0; j < SH_N; j++) {
      const t = j / SH_RATE - SH_GATHER;
      // Start turning the left hand under as the packets close. The right still holds the deck.
      over[j] = smooth((t + .15) / .15) * (1 - smooth((t - 2 * SH_ROUND - .74 * SH_CUT) / .2));
      hook[j] = 1;
      if (t < 0 || t >= 2 * SH_ROUND) continue;
      const s = t % SH_ROUND, u = (s - SH_SPLIT) / SH_RIFFLE, v = (s - SH_SPLIT - SH_RIFFLE) / SH_BRIDGE;
      hook[j] = 1 - smooth(s / SH_SPLIT) + smooth((u - .83) / .23);
      if (u <= 0) continue;
      spread[j] = smooth(u / .4);
      for (let i = 0; i < LEAVES; i++) {
        const rank = i / (LEAVES - 1);
        const curl = smooth(u / .31) * (1 - smooth((u - .29 - .5 * rank) / .15));
        const bridge = smooth(v / .45) + smooth((v - .48 - .42 * rank) / .36);
        bends[j * LEAVES + i] = STEPS + Math.round(STEPS * (bridge - curl));
      }
    }
    return { backs, edgeReach, height, bends, spread, over, hook };
  });

  const dealerEyes = agent => {
    const eyes = agent.visualHead && agent.visualHead.geometry ? eyesOf(agent.visualHead.geometry) : null;
    const pupils = eyes ? S.createNode({ geometry: eyes.pupils }) : null;
    if (eyes) S.addChild(agent.visualHead, S.createNode({ geometry: eyes.plate }), pupils);
    return pupils;
  };
  const stack = (root, back) => {
    const n = S.createNode(), body = S.createNode({ geometry: deckGeometry() });
    const top = S.createNode({ geometry: back, scale: { x: K, y: K, z: K } });
    n.body = body; n.top = top; n.visible = false;
    S.addChild(n, body, top); S.addChild(root, n); return n;
  };
  const stackHeight = (node, h, rise = 1) => { node.body.scale.y = h; node.top.position.y = h + HALF * rise; };
  // Both casino games sample the same deck, packet and fist poses through the riffles, bridge and cut.
  const bindShuffle = (T, stacks, want, clock, timeIndex, riseIndex, riffle = SH_RIFFLE) => () => {
    const pass = SH_SPLIT + riffle + SH_BRIDGE + SH_SQUARE;
    const time = clock[timeIndex], rise = clock[riseIndex];
    const st = time - SH_GATHER, round = st >= 0 && st < 2 * pass ? Math.floor(st / pass) : -1;
    const key = round >= 0 && st - round * pass >= SH_SPLIT && st - round * pass < SH_SPLIT + riffle ? round : -1;
    const f = time * SH_RATE;
    let i = f | 0; if (i > T.length / SH_S - 2) i = T.length / SH_S - 2;
    const w = f - i, a = i * SH_S, b = a + SH_S;
    for (let k = 0; k < 3; k++) {
      const node = stacks[k], q = a + k * 6, r = b + k * 6, n = T[q + 5];
      node.visible = n > 0; node.position.x = T[q] + (T[r] - T[q]) * w; node.position.y = T[q + 1] + (T[r + 1] - T[q + 1]) * w; node.position.z = T[q + 2] + (T[r + 2] - T[q + 2]) * w;
      node.rotation.y = T[q + 3] + (T[r + 3] - T[q + 3]) * w; node.rotation.z = T[q + 4] + (T[r + 4] - T[q + 4]) * w;
      const h = (n > 0 ? n : 1) * PER; node.body.scale.y = h; node.top.position.y = h + HALF * rise;
    }
    for (let k = 0; k < 6; k++) want[k] = T[a + 18 + k] + (T[b + 18 + k] - T[a + 18 + k]) * w;
    return key;
  };

  // The quartet's broad knuckle ridge and rounded pads. Two jointed segments per digit.
  const SPAN = .079, KNUCKLE = [.075, .092, .092, .075], LENGTH = [1, 1.04, .95, .83];
  const handParts = M.cached(() => {
    const { bolster, curvedFinger } = BL.pokerConcert, local = (x, y, z) => [x, y, z];
    const bone = joints => curvedFinger(joints, "#342c29", local);
    const palm = [bolster(local, 0, 0, -.046, .312, .206, .236, "#211e20"),
      bolster(local, 0, 0, .044, .346, .166, .19, "#282426")];
    for (let j = 0; j < 4; j++) palm.push(bolster(local, (1.5 - j) * SPAN, .005, KNUCKLE[j], .099, .118, .113, "#292424"));
    return {
      palm: M.characterGeometry(M.merge(...palm)),
      base: M.characterGeometry(M.merge(bone([[0, 0, -.022, .039], [0, .006, .018, .043], [0, .005, .073, .039], [0, 0, .103, .036]]),
        bolster(local, 0, 0, .101, .085, .089, .08, "#342c29"))),
      tip: M.characterGeometry(bone([[0, 0, -.016, .034], [0, .005, .016, .035], [0, .01, .049, .032],
        [0, .007, .075, .03], [0, .003, .092, .025], [0, 0, .102, .016], [0, -.001, .106, .006]])),
      ball: M.characterGeometry(bolster(local, 0, 0, 0, .156, .188, .118, "#252122")),
      thumb: M.characterGeometry(M.merge(bolster(local, 0, -.008, -.021, .115, .115, .124, "#282426"),
        bolster(local, 0, 0, .072, .09, .09, .083, "#342c29"),
        bone([[0, 0, -.03, .052], [0, .007, .014, .055], [0, .006, .052, .046], [0, 0, .077, .039]])))
    };
  });
  // The old closed fist was part of the fitted forearm. Keep the sleeve and cuff
  // intact, rounding the heel of the new hand all the way back to the cuff.
  // The hand bends and reaches away from the arm where the fist did not, so the
  // sleeve and cuff run SLEEVE further down it and the wrist fills the cuff.
  const SLEEVE = .06, SLEEVE_FROM = -.23, SLEEVE_TO = -.39;
  const wrists = new WeakMap();
  const freeWrist = fore => {
    const src = fore.geometry;
    if (!wrists.has(src)) {
      const sleeve = M.merge(src);
      // The round cuff ends at -.485. The first square fist ring at -.499
      // also picked up the shirt colour on the fitted arm.
      const v = sleeve.verts;
      sleeve.faces = sleeve.faces.filter(f => f.i.length !== 8 && f.i.every(i => v[3 * i + 1] >= -.49));
      // Tuck the inner corners of the shirt back under the round sleeve end.
      for (let i = 0; i < v.length; i += 3) {
        if (v[i + 1] > -.45 && v[i + 1] < -.44) { v[i] *= .94; v[i + 2] *= .94; }
        v[i + 1] -= SLEEVE * Math.min(1, Math.max(0, (SLEEVE_FROM - v[i + 1]) / (SLEEVE_FROM - SLEEVE_TO)));
      }
      const heel = M.lathe({ profile: [[0, -.712], [.092, -.677], [.128, -.618], [.131, -.572],
        [.118, -.54], [.112, -.5], [0, -.47]], color: "#211e20", emissive: .43, segments: 16 });
      wrists.set(src, M.characterGeometry(M.merge(sleeve, heel)));
    }
    fore.geometry = wrists.get(src);
    // (the suit's sleeve end, over the cuff)
    for (const end of fore.children) end.position.y = -SLEEVE;
  };
  const wristPoint = new Float32Array(3), toTable = BL.math.mat4.create();
  // Roll around the outer knuckles as the arch rises, keeping the palm
  // above the paper and the last finger joints free to catch it below.
  const palmTilt = (lift, hook) => .36 + 3.96 * lift * hook;
  const palmX = (span, tilt) => Math.max(.148, span - .082 * Math.cos(tilt) + .016 * Math.sin(tilt));
  const palmY = tilt => .119 + .108 * Math.sin(tilt);
  // Joint controls shared between the two hands. Write the frame once
  // and read each side from the same pose, without passing boxed fractions.
  const HOLD_L = 0, HOLD_R = 1, HIGH_L = 2, HIGH_R = 3, FEED = 4, PINCH = 5, FLICK = 6, TURN_R = 7;
  const WASH_L = 8, WASH_R = 9, OVER_L = 10, OVER_R = 11, BEND_INDEX = 12, EDGE_Y = 13, EDGE_X = 14, SWEEP_L = 15, SWEEP_R = 16;
  const makeHand = (root, fore, side, hand, joints) => {
    const left = side > 0, o = left ? 0 : 3;
    freeWrist(fore);
    const g = handParts(), part = (parent, geometry, x, y, z) => {
      const n = S.createNode({ geometry, position: { x, y, z } }); S.addChild(parent, n); return n;
    };
    const palm = part(root, g.palm, 0, 0, 0), bases = [], tips = [];
    // The dealer is posed before the cards in the table's child order. Limit
    // the heel against the actual bent forearm on every draw, including frames
    // between deal steps. Keep the target separate so the limit never accumulates.
    const target = new Float64Array(4);
    palm.beforeWorld = parent => {
      const m = BL.math.mat4, w = wristPoint;
      const px = target[0], py = target[1], pz = target[2], support = target[3];
      m.transformPoint(w, fore.world, 0, -.608, 0);
      m.invert(toTable, parent);
      m.transformPoint(w, toTable, w[0], w[1], w[2]);
      // With the deck in the palm the wrist meets the ball of the thumb
      // outside the long edge, leaving the entire card stack clear.
      const heel = .046 + .13 * support;
      const dx = px - heel * Math.sin(palm.rotation.y) - w[0], dy = py + .056 * support - w[1];
      const dz = pz - heel * Math.cos(palm.rotation.y) - .107 * support - w[2];
      // Keep the two rounded volumes overlapping even at full extension.
      const d2 = dx * dx + dy * dy + dz * dz;
      const pull = d2 > .125 * .125 ? 1 - .125 / Math.sqrt(d2) : 0;
      palm.position.x = px - dx * pull;
      palm.position.y = py - dy * pull;
      palm.position.z = pz - dz * pull;
    };
    for (let j = 0; j < 4; j++) {
      const base = part(palm, g.base, -side * (1.5 - j) * SPAN, .005, KNUCKLE[j]);
      const size = LENGTH[j];
      base.scale.x = base.scale.y = base.scale.z = size;
      bases.push(base); tips.push(part(base, g.tip, 0, 0, .101));
    }
    const thumb = part(palm, g.thumb, -side * .14, 0, .025);
    const ball = part(palm, g.ball, 0, 0, 0);
    // The heel curves back from the thumb to the wrist at the near corner.
    const heel = part(palm, g.ball, 0, 0, 0);
    heel.scale.y = .65;
    const pad = part(thumb, g.tip, 0, 0, .075);
    pad.scale.x = pad.scale.y = 1.22; pad.scale.z = .64;
    // In the left palm one finger curls around the short end, the other
    // three around the long edge. Drop the pads just below the card being pushed.
    const pose = () => {
      const grip = joints[left ? HOLD_L : HOLD_R], height = joints[left ? HIGH_L : HIGH_R];
      const cradle = left ? grip - joints[HOLD_R] : 0, push = left ? joints[FEED] : 0;
      const pitch = left ? 0 : joints[PINCH], release = left ? 0 : joints[FLICK], turn = left ? 0 : joints[TURN_R];
      const wash = joints[left ? WASH_L : WASH_R], sweep = joints[left ? SWEEP_L : SWEEP_R];
      const over = joints[left ? OVER_L : OVER_R], hook = joints[BEND_INDEX], lift = joints[EDGE_Y], span = joints[EDGE_X];
      target[3] = cradle;
      target[0] = hand[o] - (GRIP_X + .01) * cradle + .04 * turn;
      target[1] = hand[o + 1] - .011 * cradle - .009 * turn;
      target[2] = hand[o + 2] + (.032 - GRIP_Z) * cradle + .026 * turn;
      // Roll the pitching hand inward. The index supports the card opposite
      // the thumb while the three trailing fingers fold into the palm.
      palm.rotation.y = -side * (.32 + (Math.PI / 2 - .32) * grip + .86 * turn - .45 * release - .35 * wash);
      const tilt = palmTilt(lift, hook) * over;
      palm.rotation.y += side * Math.PI * over + sweep;
      palm.rotation.x = tilt;
      palm.rotation.z = 2.08 * turn - .17 * release;
      for (let j = 0; j < 4; j++) {
        const index = j === 0 ? turn : 0, tuck = turn - index;
        const brace = j === 3 ? cradle : 0;
        // The near finger turns around the short edge. Leave its first
        // segment under the deck until the joint clears the corner.
        bases[j].rotation.y = -side * (1.5 - j) * (.045 + .04 * wash) + brace * 1.19 - index * .23 - tuck * .12 - release * .095;
        bases[j].rotation.x = (1 - grip) * (.24 + .075 * j - index * .17 + tuck * .13 - release * .11)
          - grip * .19 - cradle * (.09 - .08 * push);
        tips[j].rotation.x = (1 - grip) * (.56 + .09 * j - index * .43 + tuck * .59 - release * (j === 0 ? .18 : .36))
          - grip * (.21 + .018 * j) - cradle * (.76 + height * 3 - .26 * push);
        // Wash with the fingers splayed and the pads nearly flat on the cards.
        bases[j].rotation.x += (.38 - bases[j].rotation.x) * wash;
        tips[j].rotation.x += (-.17 - tips[j].rotation.x) * wash;
        // Index knuckle presses on the back while the other three grip the far
        // short end. It joins them underneath once the thumbs pin the seam.
        const press = j === 0 ? 1 - hook : 0;
        if (!j) bases[j].position.x = -side * (1.5 * SPAN + .042 * bump(hook) * over);
        bases[j].rotation.x += (1.17 + (1.26 + 1.55 * lift) * press - tilt - bases[j].rotation.x) * over;
        tips[j].rotation.x += (.98 + .52 * hook - .29 * press - tips[j].rotation.x) * over;
      }
      // The thumb rides the packet down and sweeps across the back to feed the pitch.
      const packet = grip - cradle;
      thumb.position.x = -side * (.14 - .183 * cradle - .009 * turn - .125 * packet);
      thumb.position.y = (PALM_DOWN + height + .006) * grip + .023 * cradle - .099 * turn + .017 * push;
      thumb.position.z = .025 - .218 * cradle + .018 * push + .069 * turn + .04 * packet;
      ball.position.x = thumb.position.x * .84;
      ball.position.y = thumb.position.y * .47 - .029 * cradle;
      ball.position.z = -.18 * cradle + .019 * turn;
      heel.visible = cradle > 0;
      heel.position.x = -.082 * cradle;
      heel.position.y = .029 * cradle;
      heel.position.z = -.144 * cradle;
      thumb.rotation.y = side * (-.42 + .63 * grip - .55 * cradle + .2 * push + .47 * turn - .31 * release);
      thumb.rotation.x = .22 - grip * .72 + turn * .49 - pitch * .16 - push * .09;
      pad.rotation.x = .24 + grip * .65 + .29 * cradle - turn * .66 - pitch * .27;
      if (over) {
        // The pad rides the inside edge up, then stays on the join while the
        // outer fingers squeeze the arch and let the cards spring into place.
        const angle = .67 - 4.4 * lift, c = Math.cos(tilt), s = Math.sin(tilt);
        const z = .054 + .1 * Math.cos(angle) - palmX(span, tilt);
        const y = .094 + lift + .1 * Math.sin(angle) - palmY(tilt);
        thumb.position.x += (-side * .016 - thumb.position.x) * over;
        thumb.position.y += (y * c + z * s - thumb.position.y) * over;
        thumb.position.z += (z * c - y * s - thumb.position.z) * over;
        thumb.rotation.x += (angle + tilt - thumb.rotation.x) * over;
        thumb.rotation.y += (side * 2.94 - thumb.rotation.y) * over;
        pad.rotation.x += (-.47 - pad.rotation.x) * over;
        ball.position.x += (-side * .026 - ball.position.x) * over;
        ball.position.y += (thumb.position.y * .5 - ball.position.y) * over;
        ball.position.z += (.67 * thumb.position.z - ball.position.z) * over;
      }
    };
    return pose;
  };

  // ---- one table's deal -------------------------------------------------------------------------------------------
  const create = table => {
    const geo = P.geometry(), back = geo.back, root = S.createNode(), index = table.index;
    S.addChild(table.root, root);
    // At a table its players deal, every card in the air, the pile and the deck hang under `rig`, the dealer's frame at
    // the seat of whoever deals (`stand`), and the places on the felt are kept in it.
    const st = !!table.players, rig = st ? S.createNode() : root;
    if (st) S.addChild(root, rig);
    const holeXZ = st ? new Float64Array(HOLE_XZ) : HOLE_XZ, slotXZ = st ? new Float64Array(SLOT_XZ) : SLOT_XZ, seatYaw = st ? new Float64Array(SEAT_YAW) : SEAT_YAW;
    // The seat dealing (-1 none yet), the one the scene would have deal before a button is known, and where the fists of
    // whoever deals belong, in the table's frame: the left's and the right's x y z, and how far (0 to 1) they are there.
    let dealer = -1, host = -1, at = -1;
    const fists = new Float64Array(7);
    // The pool: each card's geometry while it flies (`face`: its face's, or -1 for a back), and its state.
    const nodes = new Array(POOL), FREE = 0, FLYING = 1, RESTING = 2, MUCKED = 3, SPREADC = 4;
    for (let n = 0; n < POOL; n++) { const c = S.createNode({ geometry: back, scale: { x: K, y: K, z: K } }); c.visible = false; nodes[n] = c; S.addChild(rig, c); }
    // A stack: its banded body scaled to its height (`sizeDeck`) and a card back on top, as large as a dealt card and as thick
    // for the table's rise, so the deck in hand reads as the cards it deals.
    const sizeDeck = () => {
      const h = Math.max(deckN, 1) * PER;
      deck.body.scale.y = h; deck.top.position.y = h + HALF * F[RISE];
    };
    const deck = stack(rig, back), halfA = stack(rig, back), halfB = stack(rig, back);
    const flex = shuffleBends(), leaves = new Array(LEAVES);
    for (let i = 0; i < LEAVES; i++) {
      const leaf = leaves[i] = S.createNode({ geometry: flex.backs[STEPS], scale: { x: K, y: K, z: K } });
      leaf.visible = false;
      if (i & 1) leaf.rotation.y = Math.PI;
      if (i) leaf.layerAnchor = leaves[0];
      leaf.layerBase = i * (LEVELS + 1);
      S.addChild(i & 1 ? halfB : halfA, leaf);
    }
    // The next back is exposed as the dealing fingers slide the top card off.
    const under = S.createNode({ geometry: back, scale: { x: K, y: K, z: K } });
    under.visible = false; S.addChild(deck, under);
    const joints = new Float64Array(17);
    let hands = null, leftHand = null, rightHand = null;
    // Per pool card: state, its flight (from x y z yaw flip, to x y z yaw flip, arc, time, duration), what it lands as
    // (L_* and an argument), its card (-1 unknown), and for a resting pile card its spot.
    const state = new Uint8Array(POOL), from = new Float32Array(POOL * 5), to = new Float32Array(POOL * 5), arc = new Float32Array(POOL);
    const ft = new Float32Array(POOL), fd = new Float32Array(POOL), land = new Uint8Array(POOL), landA = new Int8Array(POOL), landB = new Int8Array(POOL), cardOf = new Int8Array(POOL);
    // The hand each flying pool card was dealt in (a board card's face learnt later goes only to its own hand's card).
    const flyHand = new Float64Array(POOL).fill(-1);
    // Each burn pile card's height in the pile (the cards it lies over, resting or on their way), its y CARD_LIFT + GAP
    // a level, times the table's rise.
    const pileLvl = new Uint8Array(POOL);
    // A card just launched (`born`, `bornN` of them) flies from where its source says: the deck's top (`srcA` cards under
    // it), a seat's hole place (`srcA` twice the seat and the card), a board slot or its own place on the pile, face up at
    // its start or end as `faceUp`'s bits 1 and 2 say; `topTo` is a gathered card's place in the deck. `update` works the
    // poses out with every other fraction: what a card's launch runs is too seldom called to be compiled, and there each
    // fraction it touched would be a new heap number.
    const born = new Uint8Array(POOL), src = new Uint8Array(POOL), srcA = new Uint8Array(POOL), faceUp = new Uint8Array(POOL), topTo = new Uint8Array(POOL);
    // 'to' holds the sliding pose. Each pool card keeps its own velocity
    // in x, z and yaw, and how much of a stroke it picks up from the hand.
    const muck = new Uint8Array(POOL), slide = new Float32Array(POOL * 4);
    let washTick = 0;
    const mSrc = new Uint8Array(POOL), mArg = new Int8Array(POOL), mUp = new Uint8Array(POOL), M_PILE = 1, M_BOARD = 2, M_SEAT = 3, M_DECK = 4;
    let muckN = 0, muckDone = false, muckBorn = false;
    let bornN = 0;
    const S_DECK = 1, S_SEAT = 2, S_SLOT = 3, S_PILE = 4;
    const L_HOLE = 1, L_BOARD = 2, L_PILE = 3, L_DECK = 4, L_FACE = 5;
    // What the felt shows: each seat's cards landed (bit k for hole card k) and in flight to it, whether they show
    // their faces and which; each board slot's card (-1 unknown) and whether it has landed; the pile's cards in order
    // (pool indices, `pile`), and the deck's count. All of it belongs to the one hand on the felt, `feltHand` (-1 for none).
    const seatOn = new Uint8Array(SEATS), seatFly = new Uint8Array(SEATS), seatFace = new Uint8Array(SEATS), seatCard = new Int8Array(SEATS * 2).fill(-1);
    // A seat whose card on the felt is its draw for the button (cleared as it is collected).
    const seatDraw = new Uint8Array(SEATS);
    const boardCard = new Int8Array(5).fill(-1), boardOn = new Uint8Array(5), pile = new Int16Array(POOL);
    let pileN = 0, deckN = 52, toDeck = 0, toPile = 0, feltHand = -1;
    // How far the queue has read the sequence: its hand, how many of its numbers (three an event) are queued, that
    // hand's button (the collect gathers from left of it), and whether the felt will be clear once the queue has played.
    let qHand = -1, qSeen = 0, qDealer = 0, qClear = true;
    // The queue: a ring of events (kind, three arguments, a time, the hand it belongs to), with the one playing at `head`.
    // A board card carries its face in `qB` (-1 not yet public), a reveal its seat's two in `qB` and `qC`, a collect its
    // hand's button in `qA`.
    const qKind = new Uint8Array(Q), qA = new Int8Array(Q), qB = new Int8Array(Q), qC = new Int8Array(Q), qT = new Float32Array(Q), qH = new Float64Array(Q);
    // `fresh` is how many at the queue's end the latest snapshot queued: what is queued before them is behind.
    let head = 0, count = 0, fresh = 0, playing = false, launched = 0, evSource = 0;
    // The frame's fractions kept in a typed array, so none is boxed into a new heap number as it changes: the event's
    // time and length, the queue's rate, the shuffle's time (-1 while none), pending's answer; and a pose handed over a call.
    // The deck set down: how far (F[DOWN], 0 in hand to 1 on the pile) and where (DOWN_X..DOWN_W, its yaw).
    const F = new Float64Array(34), EVT = 0, EVDUR = 1, RATE = 2, SHUFT = 3, PEND = 4, RISE = 5, LEFT = 6, IDLE = 7, IDLE_END = 8, LOOK = 9, EYE = 10, EYE_AT = 11, POSE = new Float64Array(5);
    const DOWN = 12, DOWN_X = 13, DOWN_Y = 14, DOWN_Z = 15, DOWN_W = 16, SPREAD_HX = 17, SPREAD_HY = 18, SPREAD_HZ = 19, WRIST = 20, FOLD_X = 21, FOLD_Y = 22, FOLD_Z = 23;
    // The players' deck: how far it is up in hand, its way round to the next dealer (1 to 0) and where from, the rig's
    // place and yaw, and the board's yaw in it.
    const UP = 24, PASS = 25, FROM_X = 26, FROM_Z = 27, FROM_W = 28, RIG_X = 29, RIG_Z = 30, RIG_W = 31, BOARD_W = 32;
    F[RATE] = 1; F[SHUFT] = -1; F[RISE] = 1; F[IDLE] = -1; F[BOARD_W] = Math.PI;
    // The wait's shuffle: its clock in F[IDLE] (-1 while none), whether a hand is awaited (`expect`), and once it is
    // being left, where its last riffle ends (F[IDLE_END]). The head: the turn asked for in F[LOOK].
    let awaited = false, idleOut = false, shuffled = false;
    // The spread: asked for (`spreadWant`, from the scene each frame), and queued or lying on the felt (`spreadOn`).
    let spreadWant = false, spreadOn = false;
    let agent = null, head0 = null, restPitch = 0, pupils = null;
    let greeted = false, nod = 0, welcome = 0;
    // The hands: where each fist is now and where it is going, the free hand's action, and a gesture's path.
    const hand = new Float32Array(6), want = new Float32Array(6), dest = new Float32Array(4);
    // The chips' gesture on the free hand: its time and length (0 for none), and its path's start and end, x and z.
    const chip = new Float64Array(6), CT = 0, CDUR = 1;
    let chipNew = false, chipPush = false, chipSeat = -1;
    let action = ACTION.rest, posedRest = false;
    // Scratch for the collect's sources (kind and argument a card) and a pile spot.
    const srcKind = new Uint8Array(POOL), srcArg = new Int8Array(POOL), spot = new Float32Array(4);
    let srcN = 0, spotLvl = 0, burnLvl = 0;

    // -- poses --
    const pileY = level => FELT_Y + (LIFT + level * GAP) * F[RISE];
    // The burn pile's next spot, into `spot` (x level z yaw): hashed from the table, the hand and its place in the pile,
    // its rotated card wholly inside ZONES.burn, a level over the highest pile card (resting or on its way) it overlaps.
    const pileSpot = place => {
      if (st) {
        // (on the same part of the felt, out of the players' reach, each card over all those under it)
        const b = Z.burn, seed = (index * 7919 + Math.max(0, feltHand) * 104729 + place * 31) | 0, c = Math.cos(F[RIG_W]), sn = Math.sin(F[RIG_W]);
        const dx = b.x + (hash(seed + 1) - .5) * .05 - F[RIG_X], dz = b.z + (hash(seed + 2) - .5) * .05 - F[RIG_Z];
        let under = 0;
        for (let n = 0; n < POOL; n++) if (state[n] === RESTING || state[n] === FLYING && land[n] === L_PILE) under++;
        spotLvl = under; spot[0] = dx * c - dz * sn; spot[2] = dx * sn + dz * c; spot[3] = Math.PI / 2 + (hash(seed) - .5) * .36 - F[RIG_W];
        return;
      }
      const seed = (index * 7919 + Math.max(0, feltHand) * 104729 + place * 31) | 0, b = Z.burn;
      const yaw = Math.PI / 2 + (hash(seed) - 0.5) * 0.36, c = Math.abs(Math.cos(yaw)), sn = Math.abs(Math.sin(yaw));
      const hx = c * CARD_W / 2 + sn * CARD_L / 2, hz = sn * CARD_W / 2 + c * CARD_L / 2;
      const x = b.x + (hash(seed + 1) * 2 - 1) * (b.hw - hx), z = b.z + (hash(seed + 2) * 2 - 1) * (b.hd - hz);
      let level = 0;
      for (let n = 0; n < POOL; n++) {
        const under = state[n] === RESTING || state[n] === FLYING && land[n] === L_PILE;
        if (!under) continue;
        const o = n * 5, px = state[n] === RESTING ? nodes[n].position.x : to[o], pz = state[n] === RESTING ? nodes[n].position.z : to[o + 2];
        const dx = px > x ? px - x : x - px, dz = pz > z ? pz - z : z - pz;
        if (dx < hx + CARD_L / 2 && dz < hz + CARD_L / 2 && pileLvl[n] + 1 > level) level = pileLvl[n] + 1;
      }
      spotLvl = level; spot[0] = x; spot[2] = z; spot[3] = yaw;
    };
    // A pool card drawn: its flip (0 face up, pi face down) as the face's geometry turned by it, or past the edge-on
    // half the back's turned by the rest, so it never shows a face's blank underside.
    // (its pose in POSE: x y z yaw flip)
    const drawCard = n => {
      const c = nodes[n], flip = POSE[4]; c.position.x = POSE[0]; c.position.y = POSE[1]; c.position.z = POSE[2]; c.rotation.y = POSE[3]; c.scale.y = K * F[RISE];
      if (flip < Math.PI / 2 && cardOf[n] >= 0) { c.geometry = P.card(cardOf[n]); c.rotation.z = flip; }
      else { c.geometry = back; c.rotation.z = flip - Math.PI; }
      c.visible = true;
    };
    const take = () => { for (let n = 0; n < POOL; n++) if (state[n] === FREE) return n; return -1; };
    // Flies a pool card from its source (`S_*`, its argument, `up` its faces' bits) to where it lands as `kind` with (a, b),
    // over `fd[n]` with an arc `arc[n]` high (set first; no time is a dealt card's, by how far it goes).
    const fly = (n, kind, a, b, source, arg, up) => {
      state[n] = FLYING; ft[n] = 0; land[n] = kind; landA[n] = a; landB[n] = b;
      src[n] = source; srcA[n] = arg; faceUp[n] = up; born[n] = 1; bornN++;
      if (kind === L_DECK) toDeck++;
      if (kind === L_PILE) toPile++;
    };
    // A flying card drawn where its time has it, eased out (its arc too, so it settles onto its place with no last drop).
    const glide = n => {
      const o = n * 5, u = ft[n] < 0 ? 0 : ft[n] < fd[n] ? ft[n] / fd[n] : 1, e = 1 - (1 - u) * (1 - u);
      // (a pile or a seat's first card, which lies on its second, lands at its height for the table's rise this frame)
      if (land[n] === L_PILE) to[o + 1] = FELT_Y + (LIFT + pileLvl[n] * GAP) * F[RISE]; else if (land[n] === L_HOLE || land[n] === L_FACE) to[o + 1] = FELT_Y + (LIFT + (1 - landB[n]) * GAP) * F[RISE];
      POSE[0] = from[o] + (to[o] - from[o]) * e; POSE[1] = from[o + 1] + (to[o + 1] - from[o + 1]) * e + (u < 1 ? arc[n] * Math.sin(Math.PI * e) : 0); POSE[2] = from[o + 2] + (to[o + 2] - from[o + 2]) * e;
      // A pitch across the holding hand clears the deck on the felt side.
      if (src[n] === S_DECK && to[o] > DECK.x) {
        const lead = Math.min(1, e / .16);
        POSE[0] = from[o] + (POSE[0] - from[o]) * lead * lead * (3 - 2 * lead);
        POSE[2] += .36 * lead * (2 - lead) * (1 - e) * (1 - e);
      }
      POSE[3] = from[o + 3] + (to[o + 3] - from[o + 3]) * e; POSE[4] = from[o + 4] + (to[o + 4] - from[o + 4]) * u * u * (3 - 2 * u);
      drawCard(n);
    };
    // The felt's own cards shown as they are.
    const showSeat = j => { const g = table.backs[j], on = seatOn[j]; g.visible = on !== 0; for (let k = 0; k < 2; k++) { const c = g.children[k]; c.visible = (on & (1 << k)) !== 0; c.geometry = seatFace[j] && seatCard[j * 2 + k] >= 0 ? P.card(seatCard[j * 2 + k]) : back; } };
    const showBoard = k => { const b = table.board[k]; b.visible = boardOn[k] === 1; if (b.visible) b.geometry = boardCard[k] >= 0 ? P.card(boardCard[k]) : back; };
    const showDeck = () => {
      deck.visible = deckN > 0 && F[SHUFT] < 0;
      if (st) { poseDeck(); return; }
      // Keep fractional values in the hot path, as in the HOLD pose below.
      const d = F[DOWN], k = d * d * (3 - 2 * d), up = d > 0 && d < 1 ? 0.05 * Math.sin(Math.PI * d) : 0;
      deck.position.x = DECK.x + (F[DOWN_X] - DECK.x) * k; deck.position.y = DECK.y + (F[DOWN_Y] - DECK.y) * k + up; deck.position.z = DECK.z + (F[DOWN_Z] - DECK.z) * k;
      deck.rotation.y = DECK_YAW + (F[DOWN_W] - DECK_YAW) * k; deck.rotation.z = 0;
      sizeDeck();
    };
    // The players' deck, in the dealer's hands by `UP` and else on the felt beside their cards, or on its way there.
    const poseDeck = () => {
      const u = F[UP], k = u * u * (3 - 2 * u), w = F[PASS], v = w * w * (3 - 2 * w), j = Math.max(0, dealer) * 2;
      const c = Math.cos(F[RIG_W]), sn = Math.sin(F[RIG_W]), dx = REST_DECK[j] - F[RIG_X], dz = REST_DECK[j + 1] - F[RIG_Z];
      const mid = at !== dealer, x = mid ? DECK.x : dx * c - dz * sn, z = mid ? DECK.z : dx * sn + dz * c, p = deck.position;
      p.x = x + (F[FROM_X] - x) * v; p.z = z + (F[FROM_Z] - z) * v; p.y = (mid ? DECK.y * (1 - v) + FELT_Y * v : FELT_Y) + .004 + .12 * Math.sin(Math.PI * v);
      p.x += (DECK.x - p.x) * k; p.y += (DECK.y - p.y) * k; p.z += (DECK.z - p.z) * k;
      deck.rotation.y = F[FROM_W] * v; deck.rotation.z = 0;
      sizeDeck();
    };
    // The deck taken up by seat `j`, every card in it: `pass` goes round to them, else it is there (`mid`: laid before the
    // middle of the long side instead, for the spread).
    const stand = (j, pass, mid = false) => {
      at = mid ? MID : j;
      const q = P.SEATS[at], yaw = q.yaw, c = Math.cos(yaw), sn = Math.sin(yaw);
      // (where the deck lies now, in the table's frame)
      const c0 = Math.cos(F[RIG_W]), s0 = Math.sin(F[RIG_W]), px = F[RIG_X] + c0 * deck.position.x + s0 * deck.position.z, pz = F[RIG_Z] - s0 * deck.position.x + c0 * deck.position.z, pw = F[RIG_W] + deck.rotation.y;
      F[RIG_X] = q.hipX + sn * PLAYER_AHEAD; F[RIG_Z] = q.hipZ + c * PLAYER_AHEAD; F[RIG_W] = yaw; F[BOARD_W] = Math.PI - yaw;
      rig.position.x = F[RIG_X]; rig.position.z = F[RIG_Z]; rig.rotation.y = yaw;
      for (let k = 0; k < holeXZ.length; k += 2) { const dx = HOLE_XZ[k] - F[RIG_X], dz = HOLE_XZ[k + 1] - F[RIG_Z]; holeXZ[k] = dx * c - dz * sn; holeXZ[k + 1] = dx * sn + dz * c; }
      for (let k = 0; k < slotXZ.length; k += 2) { const dx = SLOT_XZ[k] - F[RIG_X], dz = SLOT_XZ[k + 1] - F[RIG_Z]; slotXZ[k] = dx * c - dz * sn; slotXZ[k + 1] = dx * sn + dz * c; }
      for (let k = 0; k < SEATS; k++) seatYaw[k] = SEAT_YAW[k] - yaw;
      const dx = px - F[RIG_X], dz = pz - F[RIG_Z];
      F[FROM_X] = dx * c - dz * sn; F[FROM_Z] = dx * sn + dz * c; F[FROM_W] = Math.atan2(Math.sin(pw - yaw), Math.cos(pw - yaw));
      F[PASS] = pass && dealer >= 0 ? 1 : 0; F[UP] = 0; dealer = j;
      showDeck();
    };
    // A card coming to rest on the burn pile: on Canvas 2D sorted as one stack with the pile's first card, after every
    // card lower in the pile.
    const restPile = n => { const c = nodes[n]; c.layerAnchor = pileN ? nodes[pile[0]] : null; c.layerBase = pileLvl[n] * (LEVELS + 1); pile[pileN++] = n; };
    const unPile = n => { const c = nodes[n]; c.layerAnchor = null; c.layerBase = 0; };
    // A card arriving where it rests.
    const arrive = n => {
      const kind = land[n], a = landA[n], b = landB[n];
      if (born[n]) { born[n] = 0; bornN--; }
      if (kind === L_PILE) { state[n] = RESTING; toPile--; restPile(n); return; }
      const card = cardOf[n];
      state[n] = FREE; nodes[n].visible = false; cardOf[n] = -1; flyHand[n] = -1;
      if (kind === L_HOLE) { seatFly[a]--; seatOn[a] |= 1 << b; showSeat(a); }
      else if (kind === L_FACE) { seatFly[a]--; seatOn[a] |= 1 << b; seatFace[a] = 1; showSeat(a); }
      else if (kind === L_BOARD) { boardCard[a] = card; boardOn[a] = 1; showBoard(a); }
      else if (kind === L_DECK) { toDeck--; deckN++; deck.visible = F[SHUFT] < 0; }
    };

    // -- the queue --
    const push = (kind, a = 0, b = 0, t = 0, c = 0) => {
      if (count >= Q) return false;
      const i = (head + count) % Q; qKind[i] = kind; qA[i] = a; qB[i] = b; qC[i] = c; qT[i] = t; qH[i] = qHand; count++;
      return true;
    };
    // How long the queue's first `upto` events, past the first `skip` of them, still have to play at rate 1 (the event
    // playing counted from where it stands), into F[PEND]. A collect takes as long as the cards out by then.
    const pending = (upto, skip = 0) => {
      let t = 0, out = 52 - deckN;
      for (let k = 0; k < upto; k++) {
        const i = (head + k) % Q, kind = qKind[i], on = playing && k === 0, sum = k >= skip;
        if (on) { if (sum && F[EVDUR] > F[EVT]) t += F[EVDUR] - F[EVT]; }
        else if (sum) t += kind === HOLE ? (qC[i] > 0 ? DUR_DRAW : DUR_HOLE) : kind === BURN ? DUR_BURN : kind === BOARD ? DUR_BOARD : kind === FOLD ? BEAT_FOLD : kind === REVEAL ? BEAT_REVEAL
          : kind === HOLD || kind === GESTURE || kind === PAUSE ? qT[i] : kind === COLLECT ? (out > 0 ? MUCK : 0) : kind === SHUFFLE ? SH_TIME
          : kind === SPREAD ? SPREAD_T : kind === GATHER ? GATHER_T : 0;
        if (kind === COLLECT) out = 0;
        else if ((kind === HOLE || kind === BURN || kind === BOARD) && !(on && launched)) out++;
      }
      F[PEND] = t;
    };

    // -- the snapshot --
    // Clears the felt and the queue at once: every card back in the deck, squared and shuffled.
    const clearAll = () => {
      head = count = fresh = 0; playing = false; F[EVT] = F[EVDUR] = 0; F[SHUFT] = -1; F[IDLE] = -1; idleOut = false; chip[CDUR] = 0; muckN = 0; muckDone = false; muckBorn = false;
      under.visible = false; deck.top.position.x = deck.top.position.z = 0;
      clearFelt();
    };
    const clearFelt = () => {
      for (let n = 0; n < POOL; n++) { state[n] = FREE; born[n] = 0; nodes[n].visible = false; cardOf[n] = -1; flyHand[n] = -1; unPile(n); }
      spreadOn = false; bornN = 0; feltHand = -1; seatOn.fill(0); seatFly.fill(0); seatFace.fill(0); seatDraw.fill(0); seatCard.fill(-1); boardOn.fill(0); boardCard.fill(-1);
      pileN = 0; toDeck = toPile = 0; deckN = 52; halfA.visible = halfB.visible = false; F[DOWN] = 0;
      for (let j = 0; j < SEATS; j++) showSeat(j);
      for (let k = 0; k < 5; k++) showBoard(k);
      showDeck();
    };
    // A pile card laid at once (a snap).
    const layPile = () => {
      const n = take(); if (n < 0) return;
      const o = n * 5; pileSpot(pileN); pileLvl[n] = spotLvl; to.set(spot, o); to[o + 1] = pileY(spotLvl); to[o + 4] = Math.PI;
      state[n] = RESTING; cardOf[n] = -1; for (let k = 0; k < 5; k++) POSE[k] = to[o + k]; drawCard(n); restPile(n); deckN--;
    };
    // The event at the head done at once, with no motion, and dropped.
    const skipHead = () => {
      const kind = qKind[head], a = qA[head], b = qB[head];
      if (kind <= REVEAL) feltHand = qH[head];
      if (kind === HOLE) {
        shuffled = false;
        if (qC[head] > 0) { seatCard[a * 2 + b] = qC[head] - 1; seatFace[a] = seatDraw[a] = 1; }
        seatOn[a] |= 1 << b; deckN--; showSeat(a);
      }
      else if (kind === BURN) layPile();
      else if (kind === BOARD) { boardCard[a] = b; boardOn[a] = 1; deckN--; showBoard(a); }
      else if (kind === FOLD) { for (let k = 0; k < 2; k++) if (seatOn[a] & (1 << k)) { deckN++; layPile(); } seatOn[a] = 0; showSeat(a); }
      else if (kind === REVEAL) { seatCard[a * 2] = b; seatCard[a * 2 + 1] = qC[head]; seatFace[a] = 1; showSeat(a); }
      else if (kind === COLLECT) clearFelt();
      else if (kind === SHUFFLE) shuffled = true;
      head = (head + 1) % Q; count--;
    };
    // Starts from snapshot `s` as a checkpoint with `left` seconds of its presentation still to play: a late arrival, a
    // reconnect or a queue too far behind. Every event that has run out is done at once and never played, the one
    // playing is taken up where it stands, and the rest are queued. With `left` unknown (below 0) everything dealt is in
    // place, and a hand with its result shows its public showdown from the hold's start: no card dealt again, no hand
    // turned over again. (`left` rides in F[LEFT], so no fraction is handed over.)
    const snapTo = s => {
      clearAll();
      qHand = -1; qSeen = 0; qClear = true;
      if (s.sequence) queue(s); else snapOld(s);
      let drop = 0;
      if (F[LEFT] < 0) { if (s.result) while (drop < count && qKind[drop] !== HOLD) drop++; else drop = count; }
      else for (let k = 1; k <= count; k++) { pending(count, k); if (F[PEND] >= F[LEFT] - 1e-9) drop = k; }
      if (st) {
        // (whoever holds the button deals, but for the draw for it, whose winner is not given away)
        let drawing = false;
        for (let k = drop; k < count; k++) { const i = (head + k) % Q; if (qKind[i] === HOLE && qC[i] > 0 || qKind[i] === HOLD && qA[i] === 1) drawing = true; }
        const j = !drawing && s.dealer >= 0 ? s.dealer : dealer >= 0 ? dealer : Math.max(0, host);
        const last = (head + count - 1) % Q, spreads = count > 0 && (qKind[last] === SPREAD);
        if (j !== dealer || at !== j && !spreadOn && !spreads) stand(j, false);
      }
      for (; drop > 0; drop--) skipHead();
      pending(count);
      if (count && F[LEFT] >= 0 && F[PEND] > F[LEFT]) {
        // The event under way.
        start(); F[EVT] = Math.min(F[EVDUR], F[PEND] - F[LEFT]);
        if (qKind[head] === HOLD) { if (!st) F[DOWN] = Math.min(1, F[EVT] / DECK_DOWN); showDeck(); }
        else if (qKind[head] === COLLECT) { if (!st) poseMuck(); }
        else if (qKind[head] === SHUFFLE) { F[SHUFT] = F[EVT]; applyShuffle(true); }
      }
      fresh = count;
      if (F[SHUFT] < 0) showDeck();
    };
    // A snapshot with no sequence (a host older than it) put in place from what it shows, its result still to be held.
    const snapOld = s => {
      qHand = s.hand; qDealer = s.dealer;
      if (s.phase === "waiting") return;
      qClear = false; feltHand = s.hand;
      for (let j = 0; j < SEATS; j++) {
        const p = s.seats[j];
        if (!p || !p.inHand) continue;
        if (p.folded) { layPile(); layPile(); continue; }
        seatOn[j] = 3; deckN -= 2;
        if (s.result && s.result.revealed && faceOf(p.cards[0]) >= 0 && faceOf(p.cards[1]) >= 0) { seatCard[j * 2] = p.cards[0]; seatCard[j * 2 + 1] = p.cards[1]; seatFace[j] = 1; }
        showSeat(j);
      }
      const shown = s.board.length < 5 ? s.board.length : 5;
      for (let k = 0; k < shown; k++) { boardCard[k] = faceOf(s.board[k]); boardOn[k] = 1; deckN--; showBoard(k); }
      for (let n = shown >= 5 ? 3 : shown >= 4 ? 2 : shown >= 3 ? 1 : 0; n > 0; n--) layPile();
      if (s.result) { push(HOLD, 0, 0, s.result.revealed ? SHOW : FOLD_WIN); push(COLLECT, qDealer); push(SHUFFLE); qClear = true; }
    };
    /**
     * Queues the events of snapshot `s`'s presentation sequence the queue has not read: a new hand's deal (after
     * collecting and shuffling the last), folds, burns and board cards, and the result's reveal, hold, collect and
     * shuffle. `snap` (a first look, a session switch) starts from `s` as a checkpoint. `was` is the table's previous
     * snapshot; `left`, for a checkpoint only, how many seconds of `s`'s presentation are still to play, if the caller knows
     * (`restTime()` as it was, less the time since). A snapshot with no sequence (a host older than it) is only ever a checkpoint.
     */
    const sync = (s, was, snap, left = -1) => {
      F[LEFT] = left;
      if (snap || !was || qHand < 0 || !s.sequence) { snapTo(s); return; }
      const before = count;
      queue(s);
      // (a snapshot that adds nothing, a version moved by a note or a clock, leaves what is queued as fresh as it was: only
      // something new behind it makes it late)
      if (count > before) fresh = count - before;
      if (count - fresh > 0) pending(count - fresh); else F[PEND] = 0;
      if (F[PEND] > LAG || count >= Q - 2) { F[LEFT] = -1; snapTo(s); }
    };
    const faceOf = c => Number.isInteger(c) ? c : -1;
    const queue = s => {
      const seq = s.sequence;
      if (s.hand !== qHand) {
        // A new hand: the last one's cards collected (from left of its own button) and shuffled first.
        if (spreadOn) { push(GATHER); push(SHUFFLE); spreadOn = false; qClear = true; }
        if (!qClear) { push(COLLECT, qDealer); push(SHUFFLE); qClear = true; }
        qHand = s.hand; qSeen = 0; qDealer = s.dealer;
      }
      // A board face the table learns after its card was queued or dealt (a sealed table opens it later) goes to that
      // hand's own card only: still queued, in the air, or on the felt while that hand is.
      for (let k = 0; k < s.board.length && k < 5; k++) {
        const c = faceOf(s.board[k]);
        if (c < 0) continue;
        for (let q = 0; q < count; q++) { const i = (head + q) % Q; if (qKind[i] === BOARD && qH[i] === s.hand && qA[i] === k && qB[i] < 0) qB[i] = c; }
        for (let n = 0; n < POOL; n++) if (state[n] === FLYING && land[n] === L_BOARD && landA[n] === k && flyHand[n] === s.hand && cardOf[n] < 0) { cardOf[n] = c; faceUp[n] |= 2; to[n * 5 + 4] = 0; }
        if (feltHand === s.hand && boardOn[k] && boardCard[k] < 0) { boardCard[k] = c; showBoard(k); }
      }
      // A street that comes with an earlier one in the same reading is a runout's: nobody acted between them.
      let street = false, ran = false;
      for (; qSeen + 3 <= seq.length; qSeen += 3) {
        const kind = seq[qSeen], a = seq[qSeen + 1], b = seq[qSeen + 2];
        // A runout's last card lies half that wait before the hands are turned over or the result shown.
        if (ran && (kind === PLAY.REVEAL || kind === PLAY.RESULT)) { ran = false; push(PAUSE, 0, 0, RUNOUT / 2); }
        if (kind === PLAY.HOLE) { push(HOLE, a, b, s.dealer); qClear = false; }
        // The draw for the button: a HOLE dealt face up to the seat's first place (its card + 1 in `c`), then a hold
        // (HOLD with `a` 1) while the cards lie up, collected and shuffled before the deal.
        else if (kind === PLAY.DRAW) { push(HOLE, a, 0, 0, (s.draw ? faceOf(s.draw[a]) : -1) + 1); qClear = false; }
        else if (kind === PLAY.DRAWN) { push(HOLD, 1, 0, DRAW_HOLD); push(COLLECT, a); push(SHUFFLE); qClear = true; }
        else if (kind === PLAY.FOLD) push(FOLD, a);
        else if (kind === PLAY.BURN) { if (street) { push(PAUSE, 0, 0, RUNOUT); ran = true; } push(BURN); }
        else if (kind === PLAY.BOARD) { push(BOARD, a, faceOf(s.board[a])); street = true; }
        else if (kind === PLAY.REVEAL) { const p = s.seats[a], c0 = p ? faceOf(p.cards[0]) : -1, c1 = p ? faceOf(p.cards[1]) : -1; if (c0 >= 0 && c1 >= 0) push(REVEAL, a, c0, 0, c1); }
        else if (kind === PLAY.RESULT) { push(HOLD, 0, 0, a ? SHOW : FOLD_WIN); push(COLLECT, qDealer); push(SHUFFLE); qClear = true; }
        // A hand called off (the sealed table's refund): its cards collected, nothing settled.
        else if (kind === PLAY.CANCEL && !qClear) { push(COLLECT, qDealer); push(SHUFFLE); qClear = true; }
      }
    };
    /** Queues a reach of the free hand: "sweep" from (x, z) in to the pot, "push" from the pot out to (x, z), over `seconds`. */
    const gesture = (kind, x, z, seconds) => {
      const i = (head + count) % Q;
      if (!push(GESTURE, kind === "push" ? 1 : 0, 0, Math.max(0.2, seconds))) return false;
      gx[i] = x; gz[i] = z;
      return true;
    };
    /**
     * Starts the chips' own clock at once. The free hand follows for `seconds`: "sweep" from seat
     * `seat`'s bet (-1: from beside (x, z), across the bets) in to (x, z), or "push" from the pot out to (x, z), in the world.
     * The cards' queue plays on under it. A point past the arm's reach is reached toward. One already running gives way to it.
     */
    const chipGesture = (kind, seat, x, z, seconds) => {
      if (!(seconds > 0)) return false;
      // (kept as it came: `update` works the path out, so nothing here makes a fraction)
      chip[CT] = 0; chip[CDUR] = seconds; chip[4] = x; chip[5] = z; chipNew = true;
      chipPush = kind === "push"; chipSeat = seat >= 0 && seat < SEATS ? seat : -1;
      return true;
    };
    const gx = new Float32Array(Q), gz = new Float32Array(Q);
    // Table sounds play the difference since they last looked, with a separate count for each release.
    let riffles = 0, bridges = 0, cards = 0, folds = 0, release = 0;

    // -- playing an event --
    const deckDraw = kind => kind === HOLE || kind === BURN || kind === BOARD;
    // Whether the event at the head may start: a fold or a reveal waits for the seat's cards to land, the collect for
    // every flight.
    const canStart = () => {
      const kind = qKind[head], a = qA[head];
      if (st) {
        if (dealer < 0) stand(Math.max(0, host), false);
        if (kind === SPREAD) { if (at !== MID) stand(dealer, true, true); return F[PASS] <= 0; }
        if (kind !== GATHER && at !== dealer) { if (deckN < 52 || toDeck) return false; stand(dealer, true); return false; }
        // The deck goes round to the hand's dealer before its first card, and is in hand before any card leaves it.
        if (kind === HOLE && !qC[head] && qT[head] >= 0 && qT[head] !== dealer && deckN === 52 && !toDeck) { if (F[UP] <= 0) stand(qT[head], true); return false; }
        if (F[PASS] > 0 || (deckDraw(kind) || kind === COLLECT || kind === SHUFFLE) && F[UP] < 1) return false;
      }
      if (kind === FOLD || kind === REVEAL) return seatFly[a] === 0;
      if (kind === COLLECT || kind === SHUFFLE) { for (let n = 0; n < POOL; n++) if (state[n] === FLYING) return false; return true; }
      return true;
    };
    const start = () => {
      const kind = qKind[head], a = qA[head], b = qB[head];
      playing = true; F[EVT] = 0; launched = 0;
      // A card event puts its hand on the felt (the one before it collected already).
      if (kind <= REVEAL) feltHand = qH[head];
      if (kind === HOLE) { shuffled = false; F[EVDUR] = qC[head] > 0 ? DUR_DRAW : DUR_HOLE; seatFly[a]++; }
      else if (kind === BURN) { F[EVDUR] = DUR_BURN; pileSpot(pileN + toPile); dest.set(spot); burnLvl = spotLvl; }
      else if (kind === BOARD) { F[EVDUR] = DUR_BOARD; }
      else if (kind === FOLD) {
        F[EVDUR] = BEAT_FOLD;
        for (let k = 0; k < 2; k++) {
          if (!(seatOn[a] & (1 << k))) continue;
          const n = take(); if (n < 0) continue;
          cardOf[n] = -1; pileSpot(pileN + toPile); pileLvl[n] = spotLvl; to.set(spot, n * 5);
          seatOn[a] &= ~(1 << k);
          fd[n] = SLIDE; arc[n] = 0.04; fly(n, L_PILE, a, 0, S_SEAT, a * 2 + k, 0);
        }
        showSeat(a);
      } else if (kind === REVEAL) {
        F[EVDUR] = BEAT_REVEAL;
        for (let k = 0; k < 2; k++) {
          if (!(seatOn[a] & (1 << k))) continue;
          const n = take(); if (n < 0) continue;
          seatCard[a * 2 + k] = k ? qC[head] : qB[head];
          cardOf[n] = seatCard[a * 2 + k];
          seatOn[a] &= ~(1 << k); seatFly[a]++;
          fd[n] = TURN; arc[n] = 0.08; fly(n, L_FACE, a, k, S_SEAT, a * 2 + k, 2);
        }
        showSeat(a);
      } else if (kind === HOLD || kind === GESTURE || kind === PAUSE) {
        F[EVDUR] = qT[head];
        // The hold's deck goes down on top of the burn pile, square to it, over its highest card.
        if (kind === HOLD && F[DOWN] === 0 && !st) {
          let top = -1; for (let i = 0; i < pileN; i++) if (pileLvl[pile[i]] > top) top = pileLvl[pile[i]];
          F[DOWN_X] = Z.burn.x; F[DOWN_Z] = Z.burn.z; F[DOWN_Y] = pileY(top + 1) - HALF * F[RISE]; F[DOWN_W] = Math.PI / 2;
        }
      } else if (kind === COLLECT) {
        // The board from the river back, the hands left of the button round, the burn pile from its top, then the deck.
        srcN = 0;
        for (let k = 4; k >= 0; k--) if (boardOn[k]) { srcKind[srcN] = L_BOARD; srcArg[srcN++] = k; }
        for (let k = 1; k <= SEATS; k++) { const j = (a + k + SEATS) % SEATS; for (let c = 0; c < 2; c++) if (seatOn[j] & (1 << c)) { srcKind[srcN] = L_HOLE; srcArg[srcN++] = j * 2 + c; } }
        for (let k = pileN - 1; k >= 0; k--) { srcKind[srcN] = L_PILE; srcArg[srcN++] = k; }
        F[EVDUR] = srcN ? MUCK : 0;
        if (srcN) { if (st) takeIn(); else startMuck(); }
      } else if (kind === SHUFFLE) { F[EVDUR] = SH_TIME; F[SHUFT] = 0; deck.visible = false; }
      else if (kind === SPREAD) {
        // Every card off the deck onto the felt, face up, the deck's order its place in the arch.
        F[EVDUR] = SPREAD_T; deckN = 0; deck.visible = false;
        for (let n = 0; n < POOL; n++) { state[n] = SPREADC; cardOf[n] = n; }
      } else if (kind === GATHER) F[EVDUR] = GATHER_T;
    };
    // The card of a deck-drawing event leaving the deck's top.
    const launch = () => {
      const kind = qKind[head], a = qA[head], b = qB[head], n = take();
      launched = 1; cards++;
      deckN--; deck.visible = deckN > 0 && F[SHUFT] < 0;
      // (the pool never runs dry, at most 19 cards on the pile and the rest in flight; were it to, a hole or board card
      // would land at once)
      const up = kind === HOLE ? qC[head] - 1 : -1;
      if (n < 0) { if (kind === HOLE) { seatFly[a]--; seatOn[a] |= 1 << b; if (up >= 0) { seatCard[a * 2 + b] = up; seatFace[a] = 1; seatDraw[a] = 1; } showSeat(a); } else if (kind === BOARD) { boardCard[a] = b; boardOn[a] = 1; showBoard(a); } return; }
      flyHand[n] = qH[head]; fd[n] = 0;
      if (kind === HOLE && up >= 0) { seatCard[a * 2 + b] = up; seatDraw[a] = 1; cardOf[n] = up; arc[n] = 0.1; fly(n, L_FACE, a, b, S_DECK, deckN + 1, 2); }
      else if (kind === HOLE) { cardOf[n] = -1; arc[n] = 0.1; fly(n, L_HOLE, a, b, S_DECK, deckN + 1, 0); }
      else if (kind === BURN) { cardOf[n] = -1; pileLvl[n] = burnLvl; to.set(dest, n * 5); arc[n] = 0.08; fly(n, L_PILE, -1, 0, S_DECK, deckN + 1, 0); }
      else { cardOf[n] = b; arc[n] = 0.12; fly(n, L_BOARD, a, 0, S_DECK, deckN + 1, b >= 0 ? 2 : 0); }
    };
    // The players' way of it: every card on the felt back into the dealer's hand, one after another.
    const takeIn = () => {
      for (let i = 0; i < srcN; i++) {
        const kind = srcKind[i], arg = srcArg[i];
        let n, up = 0, source = S_PILE, at = 0;
        if (kind === L_PILE) { n = pile[arg]; unPile(n); }
        else {
          n = take(); if (n < 0) continue;
          at = arg;
          if (kind === L_BOARD) { cardOf[n] = boardCard[arg]; source = S_SLOT; boardOn[arg] = 0; showBoard(arg); }
          else { const j = arg >> 1; cardOf[n] = seatFace[j] ? seatCard[arg] : -1; source = S_SEAT; seatOn[j] &= ~(1 << (arg & 1)); if (!seatOn[j]) seatFace[j] = seatDraw[j] = 0; showSeat(j); }
          up = cardOf[n] >= 0 ? 1 : 0;
        }
        fd[n] = TAKE_IN; arc[n] = .1; topTo[n] = deckN + i + 1; fly(n, L_DECK, 0, 0, source, at, up); ft[n] = -i * TAKE_GAP;
      }
      pileN = 0;
    };
    // The scramble's start: every card on the felt and every card of the deck (where it lies, set down or in hand) a pool
    // card, each noted with where it comes from (`mSrc`: M_PILE, M_BOARD, M_SEAT or M_DECK, and `mArg`), whose poses
    // `update` works out (`muckBorn`), with every other fraction, so nothing here makes one.
    const startMuck = () => {
      muckN = 0; muckDone = false;
      for (let i = 0; i < srcN; i++) {
        const kind = srcKind[i], arg = srcArg[i];
        let n;
        if (kind === L_PILE) { n = pile[arg]; unPile(n); mSrc[n] = M_PILE; mArg[n] = n; mUp[n] = 0; }
        else {
          n = take(); if (n < 0) continue;
          if (kind === L_BOARD) { cardOf[n] = boardCard[arg]; mSrc[n] = M_BOARD; mArg[n] = arg; mUp[n] = boardCard[arg] >= 0 ? 1 : 0; boardOn[arg] = 0; showBoard(arg); }
          else { const j = arg >> 1, c = arg & 1; mUp[n] = seatFace[j]; cardOf[n] = seatFace[j] ? seatCard[arg] : -1; mSrc[n] = M_SEAT; mArg[n] = arg; seatOn[j] &= ~(1 << c); if (!seatOn[j]) seatFace[j] = seatDraw[j] = 0; showSeat(j); }
        }
        state[n] = MUCKED; muck[muckN++] = n;
      }
      // The deck, a card at a time from its top down, as it lies.
      for (let i = deckN - 1; i >= 0; i--) {
        const n = take(); if (n < 0) break;
        cardOf[n] = -1; mSrc[n] = M_DECK; mArg[n] = i; mUp[n] = 0; state[n] = MUCKED; muck[muckN++] = n;
      }
      deckN = 0; muckBorn = true;
    };
    // Apply palm motion only within reach. A glancing touch near a corner
    // spins the card. Friction stops it after the hand moves on, leaving it
    // where either hand can pick it up next. Velocities are per fixed step.
    const washStep = () => {
      const q = washTick++ * 6;
      for (let i = 0; i < muckN; i++) {
        const n = muck[i], o = n * 5, v = n * 4;
        let vx = slide[v] * .93, vz = slide[v + 1] * .93, spin = slide[v + 2] * .92;
        for (let h = q; h <= q + 3; h += 3) {
          const dx = strokes[h] - to[o], dz = strokes[h + 1] - to[o + 2];
          const pressure = 1 - (dx * dx + dz * dz) / (.365 * .365);
          if (pressure <= 0) continue;
          const grip = pressure * pressure * slide[v + 3];
          const turn = strokes[h + 8] - strokes[h + 2];
          const x = strokes[h + 6] - strokes[h] - turn * dz;
          const z = strokes[h + 7] - strokes[h + 1] + turn * dx;
          vx += (x - vx) * grip; vz += (z - vz) * grip;
          spin += (turn + 38 * (x * dz - z * dx) - spin) * grip;
        }
        // The outside edges of the hands keep strays inside the wash.
        const x = to[o] - MUCK_AT.x, z = to[o + 2] - MUCK_AT.z;
        const d = x * x / (MUCK_HX * MUCK_HX) + z * z / (MUCK_HZ * MUCK_HZ);
        if (d > 1) {
          const drag = .1 * (1 - 1 / Math.sqrt(d));
          vx = .7 * vx - x * drag; vz = .7 * vz - z * drag;
        }
        to[o] += vx; to[o + 2] += vz; to[o + 3] += spin;
        slide[v] = vx; slide[v + 1] = vz; slide[v + 2] = spin;
      }
    };
    // A checkpoint advances exactly the same strokes as a live deal.
    const poseMuck = () => {
      const t = F[EVT], rest = FELT_Y + LIFT * F[RISE];
      if (muckBorn) {
        // Where each card lies now, and its spot on the felt hashed from the table, the hand and its place.
        muckBorn = false; washTick = 0; slide.fill(0);
        const gap = GAP * F[RISE], seed = (index * 7919 + Math.max(0, feltHand) * 104729) | 0;
        for (let i = 0; i < muckN; i++) {
          const n = muck[i], o = n * 5, kind = mSrc[n], a = mArg[n];
          if (kind === M_PILE) { const c = nodes[n]; from[o] = c.position.x; from[o + 1] = c.position.y; from[o + 2] = c.position.z; from[o + 3] = c.rotation.y; }
          else if (kind === M_BOARD) { from[o] = slotXZ[a * 2]; from[o + 1] = rest; from[o + 2] = slotXZ[a * 2 + 1]; from[o + 3] = F[BOARD_W]; }
          else if (kind === M_SEAT) { from[o] = holeXZ[a * 2]; from[o + 1] = rest + (1 - (a & 1)) * gap; from[o + 2] = holeXZ[a * 2 + 1]; from[o + 3] = seatYaw[a >> 1]; }
          else { from[o] = deck.position.x; from[o + 1] = deck.position.y + a * PER + HALF; from[o + 2] = deck.position.z; from[o + 3] = deck.rotation.y; }
          from[o + 4] = mUp[n] ? 0 : Math.PI;
          const side = from[o] > MUCK_AT.x ? 1 : -1;
          const out = kind === M_SEAT || kind === M_BOARD;
          to[o] = MUCK_AT.x + (out ? side * .23 : 0) + (hash(seed + i * 5) - .5) * (out ? .34 : .75);
          to[o + 1] = rest + i * gap * MUCK_THIN;
          to[o + 2] = MUCK_AT.z + (out ? -.08 : -.22) + (hash(seed + i * 5 + 1) - .5) * .28;
          to[o + 3] = hash(seed + i * 5 + 2) * TAU; to[o + 4] = Math.PI;
          slide[n * 4 + 3] = .064 + .26 * hash(seed + i * 5 + 3);
          // A turn of the yaw toward the spot's by the short way round.
          to[o + 3] = from[o + 3] + Math.atan2(Math.sin(to[o + 3] - from[o + 3]), Math.cos(to[o + 3] - from[o + 3]));
        }
        deck.visible = false; F[DOWN] = 0;
      }
      if (t < MUCK_SPREAD + MUCK_WASH + MUCK_SQUARE) {
        const receive = smooth(t / RECEIVE), pull = smooth((t - RECEIVE) / (MUCK_SPREAD - RECEIVE));
        const tick = Math.min(WASH_N, Math.floor((t - MUCK_SPREAD) * WASH_HZ));
        while (washTick < tick) washStep();
        const sq = smooth((t - MUCK_SPREAD - MUCK_WASH) / MUCK_SQUARE);
        const carry = smooth((sq - .12) / .88);
        const spacing = GAP * F[RISE] * MUCK_THIN * (1 - sq) + PER * sq;
        for (let i = 0; i < muckN; i++) {
          const n = muck[i], o = n * 5;
          if (t < MUCK_SPREAD) {
            // Returned cards meet the hands before the inward stroke. The pile
            // stays put until that stroke reaches it, then fans out under the pads.
            const seat = mSrc[n] === M_SEAT, out = seat || mSrc[n] === M_BOARD;
            const delay = .4 + .26 * i / muckN;
            const u = out ? pull : smooth((pull - delay) / (1 - delay));
            const x = seat ? from[o] + (MUCK_AT.x + (from[o] < MUCK_AT.x ? -.36 : .36) + (to[o] - MUCK_AT.x) * .35 - from[o]) * receive : from[o];
            const z = seat ? from[o + 2] + (RECEIVE_Z + (to[o + 2] - MUCK_AT.z + .08) * .6 - from[o + 2]) * receive : from[o + 2];
            const turn = seat ? receive : u;
            POSE[0] = x + (to[o] - x) * u; POSE[2] = z + (to[o + 2] - z) * u;
            POSE[1] = from[o + 1] + (to[o + 1] - from[o + 1]) * turn + (mUp[n] ? CARD_W / 2 * bump(turn) : 0);
            POSE[3] = from[o + 3] + (to[o + 3] - from[o + 3]) * turn; POSE[4] = from[o + 4] + (to[o + 4] - from[o + 4]) * turn;
          } else {
            // Bring the strays in first. Square the edges only as the
            // loose pile reaches the deck's place between the two hands.
            const dx = to[o] - MUCK_AT.x, dz = to[o + 2] - MUCK_AT.z;
            const far = Math.min(1, Math.abs(dx) / MUCK_HX + Math.abs(dz) / MUCK_HZ);
            const u = sq * (1 - .75 * (1 - far) * (1 - sq));
            const align = smooth((sq - .21 + .16 * far) / .79);
            POSE[0] = to[o] - dx * u + (DECK.x - MUCK_AT.x) * carry;
            POSE[2] = to[o + 2] - dz * u + (DECK.z - MUCK_AT.z) * carry;
            POSE[3] = to[o + 3] + (DECK_YAW + Math.round((to[o + 3] - DECK_YAW) / Math.PI) * Math.PI - to[o + 3]) * align;
            POSE[4] = Math.PI;
            // Stack bottom to top, with a card resting only on those close
            // enough to overlap it. Preserve that order as cards change hands.
            let below = 0;
            for (let k = i - 1; k >= 0; k--) {
              const p = nodes[muck[k]].position;
              if (p.y <= below) continue;
              const x = p.x - POSE[0], z = p.z - POSE[2];
              if (x * x + z * z < CARD_W * CARD_W + CARD_L * CARD_L) below = p.y;
            }
            POSE[1] = below ? below + spacing : rest;
          }
          drawCard(n);
          // Thin through the spread and the wash; in the squaring, down to a card's share of the deck (PER a card).
          nodes[n].scale.y = K * spacing / GAP;
        }
        return;
      }
      // Squared: the pool cards become the deck, lifted from the felt into the left hand.
      if (!muckDone) {
        muckDone = true;
        for (let i = 0; i < muckN; i++) { const n = muck[i]; state[n] = FREE; nodes[n].visible = false; cardOf[n] = -1; }
        muckN = 0; deckN = 52;
      }
      const u = smooth((t - MUCK_SPREAD - MUCK_WASH - MUCK_SQUARE) / MUCK_LIFT);
      deck.visible = true; deck.position.x = DECK.x; deck.position.y = rest - HALF * F[RISE] + (DECK.y - rest + HALF * F[RISE]) * u; deck.position.z = DECK.z; deck.rotation.y = DECK_YAW; deck.rotation.z = 0;
      sizeDeck();
    };
    const finish = () => {
      const kind = qKind[head];
      if (kind === COLLECT) {
        if (st) for (let n = 0; n < POOL; n++) if (state[n] === FLYING) arrive(n);
        for (let i = 0; i < muckN; i++) { const n = muck[i]; state[n] = FREE; nodes[n].visible = false; cardOf[n] = -1; }
        if (muckN || muckDone) deckN = 52;
        muckN = 0; muckDone = false; F[DOWN] = 0;
        pileN = 0; feltHand = -1; for (let j = 0; j < SEATS; j++) seatCard[j * 2] = seatCard[j * 2 + 1] = -1; boardCard.fill(-1); showDeck();
      }
      if (kind === SHUFFLE) { shuffled = true; F[SHUFT] = -1; halfA.visible = halfB.visible = false; showDeck(); }
      if (kind === GATHER) { for (let n = 0; n < POOL; n++) if (state[n] === SPREADC) { state[n] = FREE; nodes[n].visible = false; cardOf[n] = -1; } deckN = 52; showDeck(); }
      // (a table past the view poses no hands, nor the deck on its way down: it lies on the pile by the hold's end)
      if (kind === HOLD && F[DOWN] > 0) { F[DOWN] = 1; showDeck(); }
      playing = false; head = (head + 1) % Q; count--; if (fresh > count) fresh = count;
    };

    // -- the shuffle's pose at F[SHUFT], read from its baked samples --
    const sampleShuffle = bindShuffle(shuffleTable(), [deck, halfA, halfB], want, F, SHUFT, RISE);
    // Keep fractional pose values in the table's scratch space across calls,
    // as for the event clock. No heap numbers passed to or returned by each hand.
    const packetPose = new Float64Array(6), OVER = 0, HOOK = 1, WIDTH = 2, LIFT_EDGE = 3, BOTH = 4, RIGHT_OVER = 5;
    const applyShuffle = (silent = false) => {
      sampleShuffle();
      const j = Math.min(SH_N - 2, F[SHUFT] * SH_RATE | 0);
      const bend = halfA.visible && halfB.visible && flex.spread[j] > 0;
      halfA.body.visible = halfA.top.visible = halfB.body.visible = halfB.top.visible = !bend;
      const top = flex.bends[j * LEAVES + LEAVES - 1];
      const over = flex.over[j], hook = flex.hook[j], thumbLift = bend ? flex.height[top] * K : 0;
      let span = flex.edgeReach[top] * K || SHUF_HW + (halfA.visible ? halfA.position.x - SHUF.x : 0);
      for (let i = 0; i < LEAVES; i++) {
        const leaf = leaves[i];
        leaf.visible = bend;
        if (!bend) continue;
        const level = i >> 1, pose = flex.bends[j * LEAVES + i];
        const reach = flex.edgeReach[pose] * K;
        leaf.position.z = reach ? (i & 1 ? -1 : 1) * (reach - SHUF_HW - (halfA.position.x - SHUF.x)) : 0;
        leaf.position.y = HALF + PITCH * (level + (i - level) * flex.spread[j]);
        leaf.geometry = flex.backs[pose];
      }
      // The first group springs free when its bend diverges from the top group's.
      // Both move together during the wind-up. A checkpoint only sets the baseline.
      const phase = !bend || flex.bends[j * LEAVES] === top ? 0 : top < STEPS ? 1 : 2;
      if (!silent && phase !== release) {
        if (phase === 1) riffles++;
        if (phase === 2) bridges++;
      }
      release = phase;
      const u = Math.min(1, F[SHUFT] / SH_GATHER, (SH_TIME - F[SHUFT]) / SH_HOME);
      const both = u * u * (3 - 2 * u);
      const L = 0, R = 3, l = halfA.visible ? halfA : deck, r = halfB.visible ? halfB : deck;
      want[L] = l.position.x + GRIP_X + (SHUF_HW + .084 - GRIP_X) * both;
      want[L + 1] = l.position.y - PALM_DOWN;
      want[L + 2] = l.position.z + GRIP_Z * (1 - both);
      want[R] = REST_R.x + (r.position.x - SHUF_HW - .084 - REST_R.x) * both;
      want[R + 1] = REST_R.y + (r.position.y - PALM_DOWN - REST_R.y) * both;
      want[R + 2] = REST_R.z + (r.position.z - REST_R.z) * both;
      // Swing the palms behind and over the packets. Keep the wrists outside the
      // falling cards as the fingertips turn underneath for the bridge.
      const cut = F[SHUFT] - CUT_START;
      const turn = Math.min(1, Math.max(0, (cut - SH_CUT) / .21));
      const rightOver = cut < 0 ? over : 1 - turn * turn * (3 - 2 * turn);
      if (over || rightOver) {
        // Each hand follows its own packet once the bridge is closed.
        if (cut >= 0) span = SHUF_HW;
        const tilt = palmTilt(thumbLift, hook), x = palmX(span, tilt), y = palmY(tilt);
        const centre = (l.position.x + r.position.x) / 2;
        const pinchDown = cut > 0 && cut < SH_CUT ? .016 * Math.sin(Math.PI * cut / SH_CUT) : 0;
        want[L] += ((cut >= 0 ? l.position.x : centre) + x - want[L]) * over;
        want[R] += ((cut >= 0 ? r.position.x : centre) - x - want[R]) * rightOver;
        want[L + 1] += (y + PALM_DOWN - pinchDown) * over;
        want[R + 1] += (y + PALM_DOWN - pinchDown) * rightOver;
        want[L + 2] += .009 * over - .16 * Math.sin(Math.PI * over);
        want[R + 2] += .009 * rightOver - .16 * Math.sin(Math.PI * rightOver);
      }
      packetPose[OVER] = over; packetPose[HOOK] = hook; packetPose[WIDTH] = span;
      packetPose[LIFT_EDGE] = thumbLift; packetPose[BOTH] = both; packetPose[RIGHT_OVER] = rightOver;
    };

    // -- the free hand's reach, held inside the shoulder's reach --
    const reachR = (o) => {
      const dx = want[o] + SHOULDER_X, dy = want[o + 1] - SHOULDER_Y, dz = want[o + 2] - SHOULDER_Z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > REACH) { const k = REACH / d; want[o] = -SHOULDER_X + dx * k; want[o + 1] = SHOULDER_Y + dy * k; want[o + 2] = SHOULDER_Z + dz * k; }
    };

    // Reach before contact, then follow the paper without another easing pass.
    const contactPoint = new Float64Array(4);
    const press = o => {
      const weight = contactPoint[3];
      want[o] += (contactPoint[0] - want[o]) * weight;
      want[o + 1] += (contactPoint[1] + PAD_Y - want[o + 1]) * weight + .075 * Math.sin(Math.PI * weight);
      want[o + 2] += (contactPoint[2] - PAD_Z - want[o + 2]) * weight;
    };
    const washPose = new Float64Array(5), LEFT_SWEEP = 0, RIGHT_SWEEP = 1, PICKUP = 2, PRESSURE = 3, BEND = 4;
    const muckHands = reaching => {
      const t = reaching ? F[EVT] - F[EVDUR] : F[EVT];
      const lift = smooth((t - MUCK_SPREAD - MUCK_WASH - MUCK_SQUARE) / MUCK_LIFT);
      const weight = smooth((t + WIND_UP) / (RECEIVE + WIND_UP));
      const pull = smooth((t - RECEIVE) / (MUCK_SPREAD - RECEIVE));
      const square = smooth((t - MUCK_SPREAD - MUCK_WASH) / MUCK_SQUARE);
      const carry = smooth((square - .12) / .88);
      washPose[PICKUP] = lift;
      washPose[PRESSURE] = weight * (1 - lift);
      washPose[BEND] = (.36 + .25 * (1 - pull)) * smooth((t + WIND_UP) / .2) * (1 - lift);
      const palm = smooth((t - MUCK_SPREAD) / .16) * (1 - square);
      const swing = .24 * Math.sin(Math.PI * square);
      for (let o = 0; o <= 3; o += 3) {
        const side = o ? -1 : 1, q = (t < MUCK_SPREAD ? 0 : washTick) * 6 + o;
        const x = MUCK_AT.x + (DECK.x - MUCK_AT.x) * carry + side * (.41 * (1 - pull) + .178 * square)
          + (strokes[q] - MUCK_AT.x) * (pull - square);
        const z = RECEIVE_Z + (strokes[q + 1] - RECEIVE_Z) * pull + (DECK.z - MUCK_AT.z) * carry;
        const yaw = strokes[q + 2] * (1 - square) - side * swing;
        // Each hand rests on the highest card under its own fingers.
        let y = FELT_Y + LIFT * F[RISE];
        for (let i = 0; i < muckN; i++) {
          const card = nodes[muck[i]], p = card.position;
          if (Math.abs(p.x - x) < .22 && Math.abs(p.z - z) < .21) {
            const edge = p.y + CARD_W / 2 * Math.abs(Math.sin(card.rotation.z));
            if (edge > y) y = edge;
          }
        }
        if (muckDone) y += (POOL - 1) * PER;
        // Place the heel over the cards during the wash, keeping the
        // fingertips forward for the first reach and the final pickup.
        contactPoint[0] = x - .135 * Math.sin(yaw); contactPoint[1] = y;
        contactPoint[2] = z + .085 * palm; contactPoint[3] = weight;
        press(o);
        if (muckDone) {
          const home = side > 0 ? GRIP : REST_R, u = side > 0 ? lift : smooth((lift - .35) / .65);
          want[o] += (home.x - want[o]) * u;
          want[o + 1] += (home.y - want[o + 1]) * u + .05 * Math.sin(Math.PI * u);
          want[o + 2] += (home.z - want[o + 2]) * u;
        }
        washPose[o ? RIGHT_SWEEP : LEFT_SWEEP] = yaw;
      }
    };
    // The spread at `t` of `total` (a gather plays it backward): over its first `move` the deck, turned face up, slides
    // from its place to the arch's left end; then the run reaches card by card to the right end, every card short of it
    // lying where the run has got to. Allocates nothing.
    const poseSpread = (t, total, move) => {
      const rest = FELT_Y + LIFT * F[RISE], gap = GAP * F[RISE], cz = ARCH_Z - ARCH_R, run = t <= move ? 0 : smooth((t - move) / (total - move - ARCH_REACH)) * (POOL - 1);
      const m = smooth(t / move), turn = Math.PI * (1 - m), roll = Math.sin(turn);
      const c = Math.cos(turn), yaw = -ARCH_A * m;
      for (let n = 0; n < POOL; n++) {
        if (state[n] !== SPREADC) continue;
        const a = (n < run ? n : run) / (POOL - 1), th = -ARCH_A + 2 * ARCH_A * a;
        const ax = ARCH_R * Math.sin(th), az = cz + ARCH_R * Math.cos(th), ay = rest + (n < run ? n : run) * gap * 0.35 + (n > run ? (n - run) * PER : 0);
        // Rotate the packet about its centre as a unit and clear the felt with its low edge.
        const layer = (n - (POOL - 1) / 2) * PER;
        POSE[0] = DECK.x + (ax - DECK.x) * m - layer * roll * Math.cos(yaw);
        POSE[1] = DECK.y + n * PER + (ay - DECK.y - n * PER) * m + .09 * roll + layer * (c - 1);
        POSE[2] = DECK.z + (az - DECK.z) * m + layer * roll * Math.sin(yaw);
        POSE[3] = th * m; POSE[4] = turn;
        drawCard(n);
      }
      // The last card leads the ribbon in either direction.
      F[SPREAD_HX] = POSE[0]; F[SPREAD_HY] = POSE[1] + Math.max(0, -c) * (POOL - 1) * PER + CARD_W / 2 * roll; F[SPREAD_HZ] = POSE[2];
    };
    /** Spreads the deck face up in an arch before the dealer while `on` (a table waiting for its game), once the felt is
     *  clear and the deck whole; off, gathers it, shuffles, and plays on. A new hand gathers it first by itself. */
    const spread = on => {
      spreadWant = !!on;
      if (on && !spreadOn && !count && !playing && deckN === 52 && toDeck === 0 && F[SHUFT] < 0 && F[IDLE] < 0) { push(SPREAD); spreadOn = true; }
      else if (!on && spreadOn && !count && !playing) { push(GATHER); push(SHUFFLE); spreadOn = false; }
    };
    // The players' deck taken up for the cards, the shuffle or the last hand's cards, and set down when done.
    const liftDeck = (dt, shuffling) => {
      const kind = count ? qKind[head] : 0;
      // (a deck on its way to another dealer is set down first)
      const moving = kind === HOLE && !qC[head] && qT[head] >= 0 && qT[head] !== dealer && deckN === 52 && !toDeck;
      if (F[PASS] > 0) F[PASS] = Math.max(0, F[PASS] - dt / PASS_T);
      else if (F[SHUFT] >= 0) F[UP] = 1;
      else if (dealer >= 0 && !moving && (shuffling || deckDraw(kind) || kind === COLLECT || kind === SHUFFLE)) F[UP] = Math.min(1, F[UP] + dt / LIFT_T);
      else F[UP] = Math.max(0, F[UP] - dt / LIFT_T);
      if (dealer < 0 && (host >= 0 || kind)) stand(Math.max(0, host), false);
    };
    // Where the dealing player's fists are: round the deck, at the packets' ends as they shuffle, and the right one after
    // each card as it goes. Written into `fists`, in the table's frame.
    const playHands = () => {
      let lx = DECK.x + .05, ly = DECK.y - .04, lz = DECK.z - .06, rx = DECK.x - .17, ry = DECK.y + .03, rz = DECK.z - .05;
      if (F[SHUFT] >= 0) {
        applyShuffle();
        const both = packetPose[BOTH], l = halfA.visible ? halfA.position : deck.position, r = halfB.visible ? halfB.position : deck.position;
        lx += (l.x + SHUF_HW + .05 - lx) * both; ly += (l.y + .02 - ly) * both; lz += (l.z - lz) * both;
        rx += (r.x - SHUF_HW - .05 - rx) * both; ry += (r.y + .02 - ry) * both; rz += (r.z - rz) * both;
      } else {
        poseDeck();
        const kind = playing ? qKind[head] : 0, d = deck.position;
        if (deckDraw(kind)) {
          const top = DECK.y + deckN * PER, a = qA[head];
          if (!launched) { const u = Math.min(1, F[EVT] / TAKE), k = u * u * (3 - 2 * u); rx += (DECK.x - .1 - rx) * k; ry += (top + .05 - ry) * k; rz += (DECK.z - .02 - rz) * k; }
          else {
            // After the card, toward whoever it is for, and back.
            const slot = a * 4 + qB[head] * 2, tx = kind === HOLE ? holeXZ[slot] : kind === BOARD ? slotXZ[a * 2] : dest[0], tz = kind === HOLE ? holeXZ[slot + 1] : kind === BOARD ? slotXZ[a * 2 + 1] : dest[2];
            const f = (F[EVT] - TAKE) / (F[EVDUR] - TAKE), out = Math.sin(Math.PI * Math.min(1, f)), dx = tx - DECK.x, dz = tz - DECK.z, k = .24 * out / Math.max(.4, Math.sqrt(dx * dx + dz * dz));
            rx = DECK.x - .12 + dx * k; ry = top + .05 + .04 * out; rz = DECK.z - .03 + dz * k;
          }
        }
        // (with the deck as it is lifted or set down)
        const x = d.x - DECK.x, y = d.y - DECK.y, z = d.z - DECK.z;
        lx += x; ly += y; lz += z; rx += x; ry += y; rz += z;
      }
      const c = Math.cos(F[RIG_W]), sn = Math.sin(F[RIG_W]), u = F[UP];
      fists[0] = F[RIG_X] + c * lx + sn * lz; fists[1] = ly; fists[2] = F[RIG_Z] - sn * lx + c * lz;
      fists[3] = F[RIG_X] + c * rx + sn * rz; fists[4] = ry; fists[5] = F[RIG_Z] - sn * rx + c * rz;
      fists[6] = F[PASS] > 0 || at !== dealer ? 0 : u * u * (3 - 2 * u);
    };
    /** Plays the queue and the flights on by dt, and poses the dealer's hands (left alone past the view, `far`). */
    const update = (dt, far, calm = false, guest = null) => {
      // Only what earlier snapshots queued counts as behind: the latest one's own deals, result and shuffle play at their pace.
      if (count > fresh) pending(count - fresh); else F[PEND] = 0;
      F[RATE] = F[PEND] > CATCH ? Math.min(MAX_RATE, 1 + (F[PEND] - CATCH) * 0.5) : 1;
      const step = dt * F[RATE];
      // Flights.
      let receiving = 0;
      for (let n = 0; n < POOL; n++) {
        if (state[n] !== FLYING || born[n]) continue;
        ft[n] += step;
        // Follow the highest of the pair into the muck, never out to a seat.
        if (land[n] === L_PILE && src[n] === S_SEAT) {
          const o = n * 5, f = Math.min(1, ft[n] / fd[n]);
          if (f > receiving || f === receiving && to[o + 1] > F[FOLD_Y]) {
            receiving = f;
            F[FOLD_X] = to[o]; F[FOLD_Y] = to[o + 1]; F[FOLD_Z] = to[o + 2];
          }
        }
        if (ft[n] < fd[n]) { glide(n); continue; }
        // (a card landing on the pile stays drawn as itself, where it lands)
        if (land[n] === L_PILE) glide(n);
        arrive(n);
      }
      // Keep the elapsed time across all three riffles. Only the pose wraps for the extra round.
      // Once cut, the deck stays in hand until the next deal, even if the clock is extended.
      const wanted = awaited && !spreadWant && !spreadOn && !count && !far && chip[CDUR] <= 0;
      const shuffling0 = F[IDLE] < 0 && !shuffled && wanted && !playing && deckN === 52 && toDeck === 0 && F[SHUFT] < 0;
      if (st) liftDeck(dt, shuffling0);
      if (shuffling0 && (!st || F[UP] >= 1)) { F[IDLE] = 0; idleOut = false; }
      if (F[IDLE] >= 0) {
        let t = F[IDLE];
        if (!idleOut && !wanted) { idleOut = true; F[IDLE_END] = t < SH_GATHER ? SH_GATHER : SH_GATHER + Math.ceil((t - SH_GATHER) / SH_ROUND - 1e-6) * SH_ROUND; }
        if (!idleOut) t += dt;
        else if (t < F[IDLE_END]) { t += dt * IDLE_OUT; if (t > F[IDLE_END]) t = F[IDLE_END]; }
        else t += dt;
        if (!idleOut && t >= LAST_RIFFLE) { idleOut = true; F[IDLE_END] = LAST_RIFFLE; }
        if (idleOut && t >= F[IDLE_END] + SH_CUT + SH_HOME) { shuffled = true; F[IDLE] = -1; F[SHUFT] = -1; halfA.visible = halfB.visible = false; showDeck(); }
        else { F[IDLE] = t; F[SHUFT] = idleOut && t >= F[IDLE_END] ? SH_GATHER + 2 * SH_ROUND + (t - F[IDLE_END]) : t < SH_GATHER ? t : SH_GATHER + (t - SH_GATHER) % SH_ROUND; }
      }
      // Events.
      let left = step;
      while (left > 0) {
        if (!playing) {
          if (!count || F[IDLE] >= 0 || !canStart()) break;
          // One sound for the pair as it leaves the seat. Resuming a checkpoint in mid-slide is silent.
          if (qKind[head] === FOLD && seatOn[qA[head]]) folds++;
          start();
        }
        const kind = qKind[head], use = Math.min(left, F[EVDUR] - F[EVT]);
        F[EVT] += use; left -= use;
        if (deckDraw(kind) && !launched && F[EVT] >= TAKE) launch();
        if (kind === HOLD && F[DOWN] < 1 && !st) F[DOWN] = F[EVT] < DECK_DOWN ? F[EVT] / DECK_DOWN : 1;
        if (kind === COLLECT && !st) poseMuck();
        if (kind === SPREAD || kind === GATHER) poseSpread(kind === SPREAD ? F[EVT] : GATHER_T - F[EVT], kind === SPREAD ? SPREAD_T : GATHER_T, kind === SPREAD ? SPREAD_MOVE : GATHER_MOVE);
        if (kind === SHUFFLE) {
          F[SHUFT] = F[EVT];
          // A hand awaited with nothing else queued: the shuffle runs on into the wait's from its last riffle, so the deck
          // is cut once, when the shuffling ends.
          if (awaited && count === 1 && !far && F[EVT] >= SH_GATHER + 2 * SH_ROUND) { const t = F[EVT]; finish(); F[IDLE] = t; idleOut = false; F[SHUFT] = t - 2 * SH_ROUND; break; }
        }
        if (F[EVT] >= F[EVDUR] - 1e-9) finish();
        else break;
      }
      // The cards launched: where each comes from and goes to, and drawn at its start.
      const gap = GAP * F[RISE], rest = FELT_Y + LIFT * F[RISE];
      if (bornN) for (let n = 0; n < POOL; n++) {
        if (!born[n]) continue;
        const o = n * 5, a = srcA[n], kind = land[n], lb = landB[n], la = landA[n];
        born[n] = 0; bornN--;
        if (src[n] === S_DECK) { from[o] = DECK.x + PEEL_X; from[o + 1] = DECK.y + a * PER + HALF * F[RISE] + PEEL_Y; from[o + 2] = DECK.z + PEEL_Z; from[o + 3] = DECK_YAW; }
        else if (src[n] === S_SEAT) { from[o] = holeXZ[a * 2]; from[o + 1] = rest + (1 - (a & 1)) * gap; from[o + 2] = holeXZ[a * 2 + 1]; from[o + 3] = seatYaw[a >> 1]; }
        else if (src[n] === S_SLOT) { from[o] = slotXZ[a * 2]; from[o + 1] = rest; from[o + 2] = slotXZ[a * 2 + 1]; from[o + 3] = F[BOARD_W]; }
        else { from[o] = to[o]; from[o + 1] = rest + pileLvl[n] * gap; from[o + 2] = to[o + 2]; from[o + 3] = to[o + 3]; }
        if (kind === L_HOLE || kind === L_FACE) { to[o] = holeXZ[la * 4 + lb * 2]; to[o + 1] = rest + (1 - lb) * gap; to[o + 2] = holeXZ[la * 4 + lb * 2 + 1]; to[o + 3] = seatYaw[la]; }
        else if (kind === L_BOARD) { to[o] = slotXZ[la * 2]; to[o + 1] = rest; to[o + 2] = slotXZ[la * 2 + 1]; to[o + 3] = F[BOARD_W]; }
        // Into the deck: its top flush with the deck's top as it lands (the cards already on their way under it).
        else if (kind === L_DECK) { to[o] = DECK.x; to[o + 1] = DECK.y + topTo[n] * PER - HALF; to[o + 2] = DECK.z; to[o + 3] = DECK_YAW; }
        else to[o + 1] = rest + pileLvl[n] * gap;
        from[o + 4] = faceUp[n] & 1 ? 0 : Math.PI; to[o + 4] = faceUp[n] & 2 ? 0 : Math.PI;
        const turn = to[o + 3] - from[o + 3];
        to[o + 3] = from[o + 3] + Math.atan2(Math.sin(turn), Math.cos(turn));
        if (fd[n] === 0) { const dx = to[o] - from[o], dz = to[o + 2] - from[o + 2]; fd[n] = FLY + FLY_M * Math.sqrt(dx * dx + dz * dz); }
        glide(n);
      }
      if (F[SHUFT] < 0) sizeDeck();
      if (st) { playHands(); return; }
      // The hands.
      const L = 0, R = 3;
      want[L] = GRIP.x; want[L + 1] = GRIP.y; want[L + 2] = GRIP.z;
      want[R] = REST_R.x; want[R + 1] = REST_R.y; want[R + 2] = REST_R.z;
      action = ACTION.rest;
      const drop = Math.max(0, F[DOWN] * 2 - 1), releaseDeck = drop * drop * (3 - 2 * drop);
      let pinch = 0, flick = 0, feed = 0;
      under.visible = false; deck.top.position.x = deck.top.position.z = 0;
      if (F[DOWN] >= 1 || spreadOn && !playing && !deck.visible) { want[L] = REST_L.x; want[L + 1] = REST_L.y; want[L + 2] = REST_L.z; }
      const kind = playing ? qKind[head] : 0;
      if (playing) {
        const u = F[EVDUR] > 0 ? F[EVT] / F[EVDUR] : 1;
        if (deckDraw(kind)) {
          const top = DECK.y + deckN * PER;
          if (!launched) {
            action = ACTION.take;
            // The left thumb feeds the edge out before the index slips underneath.
            const a = Math.min(1, F[EVT] / (.62 * TAKE)), b = Math.max(0, (F[EVT] / TAKE - .34) / .66);
            const reach = a * a * (3 - 2 * a), peel = b * b * (3 - 2 * b);
            pinch = reach; feed = peel;
            under.visible = peel > 0; under.position.y = deck.top.position.y;
            deck.top.position.x = PEEL_X * peel; deck.top.position.y += PEEL_Y * peel; deck.top.position.z = PEEL_Z * peel;
            want[R] = hand[R] + (TAKE_X - hand[R]) * reach + PEEL_X * peel;
            want[R + 1] = hand[R + 1] + (top + TAKE_UP - hand[R + 1]) * reach + PEEL_Y * peel;
            want[R + 2] = hand[R + 2] + (TAKE_Z - hand[R + 2]) * reach + PEEL_Z * peel;
          } else {
            action = ACTION.follow;
            const a = qA[head], slot = a * 4 + qB[head] * 2;
            const tx = kind === HOLE ? holeXZ[slot] : kind === BOARD ? slotXZ[a*2] : dest[0];
            const tz = kind === HOLE ? holeXZ[slot+1] : kind === BOARD ? slotXZ[a*2+1] : dest[2];
            const f = (F[EVT] - TAKE) / (F[EVDUR] - TAKE), out = 1 - f * f * (3 - 2 * f);
            const open = Math.min(1, f * 2.6), pitch = Math.min(1, f * 3);
            // Let the card clear the pads before opening the hand into the follow-through.
            pinch = 1 - open * open * (3 - 2 * open);
            flick = Math.sin(Math.PI * f) * pitch * pitch * (3 - 2 * pitch); feed = out;
            const dx = tx - DECK.x, dz = tz - DECK.z;
            const k = (calm ? .05 : .095) * flick / Math.max(.6, Math.sqrt(dx * dx + dz * dz));
            want[R] = TAKE_X + PEEL_X + (tx - DECK.x) * k - .046 * flick;
            want[R + 1] = top + TAKE_UP + PEEL_Y * out + .094 * flick;
            want[R + 2] = TAKE_Z + PEEL_Z * out + (tz - DECK.z) * k + .108 * flick;
          }
        } else if (kind === SPREAD || kind === GATHER) action = ACTION.follow;
        else if (kind === HOLD) {
          showDeck();
          // Keep the packet in the left palm until its edge settles on the pile.
          const a = Math.min(1, Math.max(0, (F[EVT] - DECK_DOWN) / .32));
          const release = releaseDeck, away = a * a * (3 - 2 * a);
          want[L] = deck.position.x + GRIP_X + .038 * release;
          want[L + 1] = Math.max(FELT_Y + PAD_Y, deck.position.y - PALM_DOWN + .13 * release);
          want[L + 2] = deck.position.z + GRIP_Z - .13 * release;
          want[L] += (REST_L.x - want[L]) * away;
          want[L + 1] += (REST_L.y - want[L + 1]) * away + .08 * Math.sin(Math.PI * away);
          want[L + 2] += (REST_L.z - want[L + 2]) * away;
        } else if (kind === GESTURE) {
          // A sweep reaches out to (x, z) and draws in to the pot; a push starts at the pot and goes out to (x, z).
          const i = head, pushOut = qA[i] === 1, ox = pushOut ? Z.pot.x : gx[i], oz = pushOut ? Z.pot.z : gz[i], tx = pushOut ? gx[i] : Z.pot.x, tz = pushOut ? gz[i] : Z.pot.z;
          const y = FELT_Y + 0.1;
          // (smoothstep written out: a frame here calls nothing that hands a fraction over)
          if (u < 0.2) { const f = u / 0.2, k = f * f * (3 - 2 * f); want[R] = REST_R.x + (ox - REST_R.x) * k; want[R + 1] = REST_R.y + (y - REST_R.y) * k; want[R + 2] = REST_R.z + (oz - REST_R.z) * k; }
          else if (u < 0.85) { const f = (u - 0.2) / 0.65, k = f * f * (3 - 2 * f); want[R] = ox + (tx - ox) * k; want[R + 1] = y; want[R + 2] = oz + (tz - oz) * k; }
          else { const f = u < 1 ? (u - 0.85) / 0.15 : 1, k = f * f * (3 - 2 * f); want[R] = tx + (REST_R.x - tx) * k; want[R + 1] = y + (REST_R.y - y) * k; want[R + 2] = tz + (REST_R.z - tz) * k; }
        } else if (kind === SHUFFLE) applyShuffle();
      } else if (F[IDLE] >= 0) applyShuffle();
      const spreading = kind === SPREAD || kind === GATHER, collecting = kind === COLLECT;
      const reaching = kind === HOLD && F[EVDUR] - F[EVT] < WIND_UP && count > 1 && qKind[(head + 1) % Q] === COLLECT;
      const setting = kind === HOLD && F[EVT] < DECK_DOWN + .32;
      const handlingCards = deckDraw(kind) || spreading || collecting || reaching || setting || receiving > 0;
      // The head: to the seat on turn while the hands are still, else back to the cards.
      if (head0) {
        const busy = handlingCards || F[SHUFT] >= 0;
        // Follow the recipient before the pitch. Shuffle and collection stay
        // centred, and the hand and card paths still use the deal clock alone.
        const seat = !far && !calm && playing && qKind[head] === HOLE ? qA[head] : -1;
        // Give a walker one nod on approach. Dealing and chip work take priority.
        const handling = !calm && !far && chip[CDUR] > 0;
        const dx = guest ? guest.x - table.root.position.x : 0;
        const dz = guest ? guest.z - table.root.position.z - P.DEALER_Z : 0;
        const range = dx*dx + dz*dz;
        if (!guest || far || calm || range > 36 || dz < -.5) { greeted = false; nod = 0; }
        else if (!greeted && dz > 0 && range < 22 && !busy && !handling) {
          greeted = true; nod = 1;
          welcome = Math.max(-HEAD_MAX, Math.min(HEAD_MAX, Math.atan2(dx, dz)));
        }
        if (busy || handling) nod = 0;
        else if (nod > 0) nod = Math.max(0, nod - dt);
        const turn = seat >= 0 ? .42 * SEAT_LOOK[seat] : busy ? 0 : nod > 0 ? welcome :
          handling && chipSeat >= 0 ? .65 * SEAT_LOOK[chipSeat] : F[LOOK];
        // Eyes lead the turn. Dip towards the deck only while handling it.
        const turnEase = 1 - Math.exp(-LOOK_EASE * dt);
        head0.rotation.y = far ? turn : head0.rotation.y + (turn - head0.rotation.y) * turnEase;
        const pitch = restPitch + (busy ? (seat >= 0 ? .065 : .14) :
          handling ? .19 : nod > 0 ? .31 * Math.sin(Math.PI * nod) ** 4 - .08 : 0);
        head0.rotation.x = far || calm ? restPitch : head0.rotation.x + (pitch - head0.rotation.x) * turnEase;
        if (pupils) {
          const eye = seat >= 0 ? .66 * SEAT_EYE[seat] : busy || nod > 0 || handling ? 0 : F[EYE];
          F[EYE_AT] = far ? eye : F[EYE_AT] + (eye - F[EYE_AT]) * turnEase * (2 - turnEase);
          pupils.position.x = F[EYE_AT] * EYE_SLIDE;
        }
      }
      // The chips' gesture runs on its own clock. When free, the hand follows its
      // path as the chips move, and back to what the cards have it doing.
      if (chip[CDUR] > 0) {
        if (chipNew) {
          chipNew = false;
          const m = table.root.world, dx = chip[4] - m[12], dz = chip[5] - m[14], x = m[0] * dx + m[2] * dz, z = m[8] * dx + m[10] * dz, b = chipSeat * 2;
          chip[4] = x; chip[5] = z;
          chip[2] = chipPush ? Z.pot.x : b >= 0 ? BET_XZ[b] : x - 0.4; chip[3] = chipPush ? Z.pot.z : b >= 0 ? BET_XZ[b + 1] : z;
        }
        chip[CT] += dt;
        const u = chip[CT] / chip[CDUR];
        if (u >= 1) chip[CDUR] = 0;
        else if (deckDraw(kind) || !handlingCards && F[SHUFT] < 0) {
          action = ACTION.chips;
          // Only a free hand can brace the chips. The other keeps its grip on the deck.
          if (!playing && F[IDLE] < 0 && !deck.visible && !far && !calm) {
            const gather = Math.sin(Math.PI * u);
            want[L] += (Z.pot.x + .16 - want[L]) * .58 * gather;
            want[L + 2] += (Z.pot.z - want[L + 2]) * .38 * gather;
          }
          const a = u < 0.2 ? u / 0.2 : 1, b = u < 0.15 ? 0 : u < 0.85 ? (u - 0.15) / 0.7 : 1, c = u < 0.85 ? 0 : (u - 0.85) / 0.15;
          // Follow the sweep between pitches. A card pinned between the
          // fingers stays on its path until the instant of release.
          const free = deckDraw(kind) ? 1 - pinch : 1;
          const w = free * a * a * (3 - 2 * a) * (1 - c * c * (3 - 2 * c)), k = b * b * (3 - 2 * b);
          want[R] += (chip[2] + (chip[4] - chip[2]) * k - want[R]) * w; want[R + 1] += (FELT_Y + .1 + (far || calm ? 0 : .065 * (1 - w)) - want[R + 1]) * w; want[R + 2] += (chip[3] + (chip[5] - chip[3]) * k - want[R + 2]) * w;
        }
      }
      // Follow the actual packet at each end, including the lifted half of the cut.
      // Easing a second time here would leave the fingers chasing a moving card.
      const shuffling = F[SHUFT] >= 0, dealing = deckDraw(kind);
      const l = halfA.visible ? halfA : deck, r = halfB.visible ? halfB : deck;
      let washL = 0, washR = 0, lean = LEAN;
      let grip = deck.visible ? 1 - releaseDeck : 0, both = 0;
      const over = packetPose[OVER], hook = packetPose[HOOK], thumbLift = packetPose[LIFT_EDGE], span = packetPose[WIDTH];
      let rightOver = 0, pivot = 0, sweep = 0, leftSweep = 0;
      if (shuffling) {
        both = packetPose[BOTH]; rightOver = packetPose[RIGHT_OVER];
        grip = 1;
      } else if (spreading) {
        // The right hand runs the whole ribbon. Turn into the reach
        // with the shoulder and brace the free hand on the rail.
        const t = kind === SPREAD ? F[EVT] : GATHER_T - F[EVT];
        const move = kind === SPREAD ? SPREAD_MOVE : GATHER_MOVE;
        const x = F[SPREAD_HX], y = F[SPREAD_HY], z = F[SPREAD_HZ];
        const enter = smooth((t / move - .22) / .36), leave = smooth((F[EVDUR] - t) / ARCH_REACH);
        const across = smooth((x + 1) / 1.96);
        pivot = (.06 + .71 * across) * enter * leave;
        want[L] += x - DECK.x;
        want[L + 1] += .09 * Math.sin(Math.PI * smooth(t / move));
        want[L] += (REST_L.x + .54 * pivot - want[L]) * enter;
        want[L + 1] += (REST_L.y - want[L + 1]) * enter;
        want[L + 2] += (REST_L.z + .09 * pivot - want[L + 2]) * enter;
        grip = 1 - enter;
        washL = pivot;
        washR = smooth(t / (.29 * move)) * leave;
        sweep = (-.22 + .96 * across) * enter * leave;
        const hx = Math.min(-.05, x - .036);
        contactPoint[0] = hx + (x - .045 - PAD_Z * Math.sin(sweep) - hx) * enter;
        contactPoint[1] = y;
        contactPoint[2] = z + .065 * bump(t / move) - .082 * enter + PAD_Z * (1 - Math.cos(sweep));
        contactPoint[3] = washR;
        press(R);
        lean += (.5 + .16 * smooth((z + .76) / .5)) * smooth((t / move - .1) / .63) * leave;
      } else if (collecting || reaching) {
        want[L] = REST_L.x; want[L + 1] = REST_L.y; want[L + 2] = REST_L.z;
        muckHands(reaching);
        leftSweep = washPose[LEFT_SWEEP]; sweep = washPose[RIGHT_SWEEP];
        grip = washPose[PICKUP]; washL = washR = washPose[PRESSURE]; lean += washPose[BEND];
      } else if (setting || receiving && !dealing) {
        // One contact point for the descending deck or an incoming fold.
        const t = Math.min(1, setting ? F[DOWN] / .62 : receiving / .85);
        const off = setting ? Math.max(0, (F[EVT] - DECK_DOWN) / .32) : 0;
        washR = t * t * (3 - 2 * t) * (1 - off * off * (3 - 2 * off));
        if (setting) washL = washR * (1 - grip);
        contactPoint[0] = setting ? deck.position.x - .1 : F[FOLD_X];
        contactPoint[1] = setting ? deck.position.y + deckN * PER : F[FOLD_Y];
        contactPoint[2] = setting ? deck.position.z : F[FOLD_Z];
        contactPoint[3] = washR;
        press(R);
        lean += (setting ? .2 : .17) * washR;
      } else if (!dealing || action === ACTION.chips) reachR(R);
      const contact = shuffling || handlingCards;
      if (far) {
        // Past the view the hands rest where they belong, posed once.
        if (posedRest) return;
        for (let k = 0; k < 6; k++) hand[k] = want[k];
        posedRest = true;
      } else {
        posedRest = false;
        const e = 1 - Math.exp(-EASE * dt);
        for (let k = 0; k < 6; k++) hand[k] += (want[k] - hand[k]) * (contact || k < 3 && grip > 0 ? 1 : e);
      }
      if (!agent) return;
      // Aim after turning the shoulders so the wrist still meets the card.
      agent.root.rotation.y = pivot;
      const chest = agent.chest.rotation;
      chest.x += (lean - chest.x) * (far ? 1 : 1 - Math.exp(-14 * dt));
      aim(agent, "armL", hand, 0);
      aim(agent, "armR", hand, 3);
      if (leftHand) {
        F[WRIST] = shuffling || far ? 0 : dealing ? Math.max(pinch, F[WRIST]) : F[WRIST] * Math.exp(-EASE * dt);
        joints[HOLD_L] = grip; joints[HOLD_R] = both;
        joints[HIGH_L] = l.body.scale.y; joints[HIGH_R] = r.body.scale.y;
        joints[FEED] = feed; joints[PINCH] = pinch; joints[FLICK] = flick; joints[TURN_R] = F[WRIST];
        joints[WASH_L] = washL; joints[WASH_R] = washR;
        joints[OVER_L] = shuffling ? over : 0; joints[OVER_R] = rightOver;
        joints[BEND_INDEX] = hook; joints[EDGE_Y] = thumbLift; joints[EDGE_X] = span;
        joints[SWEEP_L] = leftSweep; joints[SWEEP_R] = sweep;
        leftHand(); rightHand();
      }
    };
    /** Raises every card's height and the burn pile's levels by `k` (poker-models.js `riseCards`, every frame). */
    const rise = k => {
      F[RISE] = k;
      for (let n = 0; n < POOL; n++) nodes[n].scale.y = K * k;
      under.scale.y = deck.top.scale.y = halfA.top.scale.y = halfB.top.scale.y = K * k;
      for (let i = 0; i < pileN; i++) { const n = pile[i]; nodes[n].position.y = pileY(pileLvl[n]); }
    };
    // The hands start where they rest, the deck whole in the left.
    hand[0] = GRIP.x; hand[1] = GRIP.y; hand[2] = GRIP.z; hand[3] = REST_R.x; hand[4] = REST_R.y; hand[5] = REST_R.z;
    // The deal keeps its clock while the upstairs dealer is away. Attach the
    // palms after its rig so their wrist limit always reads this frame’s pose.
    const setAgent = next => {
      if (hands) {
        S.removeChild(root, hands);
        hands = leftHand = rightHand = null;
      }
      agent = next;
      head0 = agent?.parts?.head;
      pupils = agent ? dealerEyes(agent) : null;
      if (!agent) { greeted = false; nod = 0; return; }
      restPitch = head0?.rotation.x || 0;
      if (head0) head0.rotation.y = F[LOOK];
      if (pupils) pupils.position.x = F[EYE_AT] * EYE_SLIDE;
      agent.chest.rotation.x = LEAN;
      if (agent.wear?.fitted && BL.clankerDress) BL.clankerDress.prepareLean("poker", LEAN);
      posedRest = false;
      aim(agent, "armL", hand, 0);
      aim(agent, "armR", hand, 3);
      if (agent.body) {
        hands = S.createNode();
        // Deferred staff arrive after the cards. Traverse their arms first.
        if (table.root.children.at(-1) === agent.root) {
          S.removeChild(table.root, root);
          S.addChild(table.root, root);
        }
        S.addChild(root, hands);
        leftHand = makeHand(hands, agent.drawn("foreL"), 1, hand, joints);
        rightHand = makeHand(hands, agent.drawn("foreR"), -1, hand, joints);
        joints.fill(0); joints[HOLD_L] = 1; joints[HIGH_L] = 52 * PER;
        leftHand(); rightHand();
      }
    };
    clearAll(); setAgent(table.agent);
    // Every card at the table, for the unit tier: the deck, the felt's and the pool's, which must make 52.
    const tally = () => {
      let felt = 0, flying = 0, resting = 0;
      for (let j = 0; j < SEATS; j++) felt += (seatOn[j] & 1) + ((seatOn[j] >> 1) & 1);
      for (let k = 0; k < 5; k++) felt += boardOn[k];
      for (let n = 0; n < POOL; n++) { if (state[n] === FLYING || state[n] === MUCKED) flying++; else if (state[n] === RESTING) resting++; }
      return { deck: deckN, felt, flying, pile: resting, total: deckN + felt + flying + resting };
    };
    // The queue as events, oldest first (for the unit tier).
    const events = () => { const out = []; for (let k = 0; k < count; k++) { const i = (head + k) % Q; out.push({ kind: qKind[i], a: qA[i], b: qB[i], c: qC[i], t: qT[i], hand: qH[i] }); } return out; };
    /** The scene that plays this room takes its deal; a room only built (₿IFRÖST's picture) leaves nothing behind. */
    const register = () => { live[index] = api; };
    /** The table's deal is gone with its room: no chip gesture reaches it any more. */
    const dispose = () => { if (live[index] === api) live[index] = null; };
    /** Whether a hand is awaited at the table (the scene's, each frame): the dealer may finish shuffling once per hand. */
    const expect = on => { awaited = !!on; };
    /** Turns the dealer's head (and, for a seat right beside it, its eyes) to seat `seat`'s sitter, the seat on turn (-1 for none). */
    const look = seat => { const on = seat >= 0 && seat < SEATS; F[LOOK] = on ? SEAT_LOOK[seat] : 0; F[EYE] = on ? SEAT_EYE[seat] : 0; };
    const api = {
      root, deck, setAgent, sync,
      /** At a table its players deal: the seat dealing (-1 none), who deals before a button is known, and the dealer's fists (`fists`). */
      get dealer() { return dealer; }, hostedBy: j => { host = j; if (dealer < 0 || !spreadOn && !count && !playing && deckN === 52 && F[UP] <= 0 && feltHand < 0 && !table.seated?.(dealer)) { if (j >= 0 && j !== dealer) stand(j, false); } }, fists,
      update, gesture, chipGesture, register, dispose, rise, events, tally, nodes, expect, look,
      /** Seat j's card k (0 or 1) as it lies face up on the felt now (turned over at a showdown), or -1, for the rail. */
      faceAt: (j, k) => seatFace[j] ? seatCard[j * 2 + k] : -1,
      // The ribbon slides only during the run in poseSpread. The gather
      // plays it backwards, starting with the reach and ending with the lift.
      get slideTime() {
        if (!playing) return -1;
        const kind = qKind[head], t = F[EVT];
        if (kind === SPREAD) return t < SPREAD_T - ARCH_REACH ? t - SPREAD_MOVE : -1;
        if (kind === GATHER) return t < GATHER_T - GATHER_MOVE ? t - ARCH_REACH : -1;
        return kind === COLLECT && t < MUCK - MUCK_LIFT ? t - RECEIVE : -1;
      },
      get ribbonDuration() { return qKind[head] === SPREAD ? SPREAD_RUN : qKind[head] === GATHER ? GATHER_RUN : 0; },
      get ribbonX() { return F[SPREAD_HX]; },
      /** Each audible release follows the packet clock, including a hurried finish to the waiting shuffle. */
      get riffles() { return riffles; }, get bridges() { return bridges; },
      get shuffleRate() { return F[IDLE] < 0 ? F[RATE] : idleOut ? IDLE_OUT : 1; },
      get cards() { return cards; }, get folds() { return folds; },
      /** Whether the dealer is shuffling through the wait before a deal. */
      get idling() { return F[IDLE] >= 0; },
      /** The last hand's cards gathered and the deck shuffled at once, with no motion: the next hand is wanted now. */
      hurry: () => { clearAll(); qClear = true; },
      /** Whether the felt is clear, the deck whole and shuffled and nothing queued: the next hand may be dealt. */
      get ready() { return !count && !playing && deckN === 52; },
      // A hand event or its cards and chips still moving after the table clock stops.
      get animating() {
        if (count || chip[CDUR] > 0 || (F[IDLE] >= 0 && idleOut)) return true;
        for (let n = 0; n < POOL; n++) if (state[n] === FLYING) return true;
        return false;
      },
      /** Whether a card is being dealt or is queued to be (bots wait for it before acting). */
      get dealing() { for (let k = 0; k < count; k++) if (deckDraw(qKind[(head + k) % Q])) return true; for (let n = 0; n < POOL; n++) if (state[n] === FLYING && land[n] !== L_DECK && land[n] !== L_PILE) return true; return false; },
      /** Whether the hand's result is still to come: its hold is queued behind events not yet played (poker-chips.js waits
       *  for it before pushing a pot, so no award flies before the board and the hands are shown). */
      get beforeResult() { for (let k = playing ? 1 : 0; k < count; k++) if (qKind[(head + k) % Q] === HOLD) return true; return false; },
      /** What the dealer's hands are at for the table's labels: 1 gathering and shuffling the last hand's cards (a collect
       *  or a shuffle at the queue's head), 2 dealing (a hole card, a burn, a board card or a runout's pause at the head, or
       *  a hole or board card still in the air), 0 else. The wait's extra riffle and cut count as 1 too. */
      spread,
      /** Whether the deck lies spread in its arch, or is being spread or gathered. */
      get spreading() { if (spreadOn) return true; for (let k = 0; k < count; k++) { const q = qKind[(head + k) % Q]; if (q === SPREAD || q === GATHER) return true; } return false; },
      /** Whether a draw for the button is still to come or under way (its cards queued, held or lying on the felt). */
      get drawAhead() {
        for (let k = 0; k < count; k++) { const i = (head + k) % Q; if (qKind[i] === HOLE && qC[i] > 0 || qKind[i] === HOLD && qA[i] === 1) return true; }
        for (let j = 0; j < SEATS; j++) if (seatDraw[j]) return true;
        return false;
      },
      // Count only through the draw's hold, excluding the wash, shuffle and hole cards.
      drawLeft() {
        for (let k = 0; k < count; k++) {
          const i = (head + k) % Q;
          if (qKind[i] === HOLD && qA[i] === 1) { pending(k + 1); return F[PEND] / F[RATE]; }
        }
        return 0;
      },
      /** Whether the draw for the button's cards are all out (its winner may be named): none still to be dealt. */
      get drawDealt() {
        for (let k = 0; k < count; k++) { const i = (head + k) % Q; if (qKind[i] === HOLE && qC[i] > 0) return false; }
        for (let j = 0; j < SEATS; j++) if (seatDraw[j] && seatFly[j]) return false;
        return true;
      },
      /** Whether seat `j`'s draw for the button has landed face up in front of it (the rail shows it then). */
      drawLanded: j => seatDraw[j] === 1 && (seatOn[j] & 1) === 1,
      /** Whether seat `j`'s card on the felt is its draw for the button, not a hole card. */
      drawn: j => seatDraw[j] === 1,
      /** Whether the draw for the button is under way: its cards being dealt or lying face up. */
      get drawing() {
        if (count && (qKind[head] === HOLE && qC[head] > 0 || qKind[head] === HOLD && qA[head] === 1)) return true;
        for (let j = 0; j < SEATS; j++) if (seatDraw[j]) return true;
        return false;
      },
      get stage() {
        if (F[IDLE] >= 0) return 1;
        const kind = count ? qKind[head] : 0;
        if (kind === COLLECT || kind === SHUFFLE || kind === SPREAD || kind === GATHER) return 1;
        if (kind === HOLE || kind === BURN || kind === BOARD || kind === PAUSE) return 2;
        for (let n = 0; n < POOL; n++) if (state[n] === FLYING && (land[n] === L_HOLE || land[n] === L_BOARD)) return 2;
        return 0;
      },
      /** Seconds until the stage at the head (`stage`) is done at the present rate: its run of events, and for the deal the
       *  last hole card's flight (allowed its longest, FLY_REACH metres). 0 with no stage under way. */
      stageLeft: () => {
        if (F[IDLE] >= 0) return Math.max(0, (idleOut ? F[IDLE_END] : LAST_RIFFLE) + SH_CUT + SH_HOME - F[IDLE]);
        const kind = count ? qKind[head] : 0, deal = !(kind === COLLECT || kind === SHUFFLE || kind === SPREAD || kind === GATHER);
        let upto = 0;
        while (upto < count) { const k = qKind[(head + upto) % Q]; if (deal ? k !== HOLE && k !== BURN && k !== BOARD && k !== PAUSE : k !== COLLECT && k !== SHUFFLE && k !== SPREAD && k !== GATHER) break; upto++; }
        pending(upto);
        let left = F[PEND] / F[RATE];
        if (deal) { let fly = 0; for (let n = 0; n < POOL; n++) if (state[n] === FLYING && (land[n] === L_HOLE || land[n] === L_BOARD) && fd[n] - ft[n] > fly) fly = fd[n] - ft[n]; left += (upto ? FLY + FLY_M * FLY_REACH : fly) / F[RATE]; }
        return left;
      },
      /** Seconds until the queue has played at its present rate. */
      restTime: () => { pending(count); return F[PEND] / F[RATE]; },
      get rate() { return F[RATE]; }, get action() { return action; }, get pileCount() { return pileN; },
      /** The seat whose folded cards are on their way to the burn pile (a burn's landA is -1), -1 for none, -2 for more than one. */
      get foldSeat() { let seat = -1; for (let n = 0; n < POOL; n++) if (state[n] === FLYING && land[n] === L_PILE && landA[n] >= 0) seat = seat === -1 || seat === landA[n] ? landA[n] : -2; return seat; },
      /** How many folded cards are on their way to the burn pile. */
      get foldCards() { let k = 0; for (let n = 0; n < POOL; n++) if (state[n] === FLYING && land[n] === L_PILE && landA[n] >= 0) k++; return k; }
    };
    return api;
  };
  /** Queues a reach of table `table`'s dealer's free hand ("sweep" or "push", to or from (x, z) in the table's frame). */
  const gesture = (table, kind, x, z, seconds) => table.deal.gesture(kind, x, z, seconds);
  /**
   * The dealer's free hand with the chips as they move (poker-chips.js, #957), started at once: `kind` "sweep" of seat
   * `seat`'s bet (-1: the bets, across them) in to (x, z), the target in the world, for `seconds`. An award's "push" to its
   * winner is refused: those chips go on their own, with no reach. `table` is the table's index (or the table). False,
   * and nothing happens, when that table has no deal or the move is not a sweep. Allocates nothing.
   */
  const chipGesture = (table, kind, seat, x, z, seconds) => {
    const index = typeof table === "number" ? table : table ? table.index : -1, deal = live[index];
    if (!deal || kind !== "sweep") return false;
    return deal.chipGesture(kind, seat, x, z, seconds);
  };
  BL.pokerDeal = Object.freeze({ create, aim, gesture, chipGesture, deckGeometry, dealerEyes, stack, stackHeight, buildShuffleTable, shuffleTable, bindShuffle, KIND, POOL, PER, GAP, DECK, GRIP, REST_R, SHUF, LEAN, SH_TIME, SH_ROUND, SHOW, FOLD_WIN, TAKE, PICK, BACK, RUNOUT,
    // The longest a table waits after a contested showdown's result before its next deal may start: the reveal, the
    // hold, the collect and the shuffle (nine hands turned over, 42 cards gathered).
    BETWEEN: 9 * BEAT_REVEAL + TURN + SHOW + MUCK + SH_TIME, MUCK });
})();
