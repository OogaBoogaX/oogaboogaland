// Ooga's Gambit's practice tables and wall of local results. Two tables stand along each side of the balcony round
// the pit, either side of the side walls' middle piers, along the far wall, and across the entry floor either side of
// the way from the mirror to the stair's head, which they leave clear. Each is square to its own stretch of balcony: its
// frame is turned by `yaw` (`c`, `s` its cosine and sine), white's chair at its +z and black's at its -z, so its two
// players sit along the balcony rather than across it.
//
// Every table has a chess clock on its +x edge, its two times on one face leaning up and out to the balcony (white's on
// its +z half, by white's chair) and a button over each, the running side's raised. A move is acted out on the table:
// the piece lifts and glides to its square (`GLIDE`, a knight hopping higher, a castle's rook gliding with its king), a
// piece taken rises and shrinks away, and once the piece is down the mover's hand on the clock's side presses its
// button (`PRESS`), which only then starts the other side's clock. Pieces taken stand small along the far edge, each
// side's by the chair of the one who took them. `motion(i, out)` says where table i is in that, which `hands` poses a
// seated player's arms by; whoever runs the game stops its clock meanwhile (`animating`), so a move's show costs no time.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const TABLES = Object.freeze([
    ...[-1, 1].flatMap((side) => [-7, 7].map((z) => ({ x: side * 17.5, z, yaw: 0 }))),
    ...[-8, 8].map((x) => ({ x, z: -22, yaw: Math.PI / 2 })),
    ...[-12.5, 12.5].map((x) => ({ x, z: 30, yaw: 0 }))
  ].map((t) => Object.freeze({ ...t, c: Math.cos(t.yaw), s: Math.sin(t.yaw) })));
  const LIGHTS = Object.freeze(TABLES.map((t) => Object.freeze({ x: t.x, y: 5.7, z: t.z })));
  // Each table's name as seen from the mirror (+x on the right): a card's title, and `WHERE` for a sentence.
  const NAMES = Object.freeze(TABLES.map((t) => Math.abs(t.x) > 15 ? `${t.x < 0 ? "Left" : "Right"} wall, ${t.z < 0 ? "far" : "near"}`
    : t.z < 0 ? `Far wall, ${t.x < 0 ? "left" : "right"}` : `Entrance, ${t.x < 0 ? "left" : "right"}`));
  const WHERE = Object.freeze(TABLES.map((t) => Math.abs(t.x) > 15 ? `the ${t.z < 0 ? "far" : "near"} table on the ${t.x < 0 ? "left" : "right"} wall`
    : t.z < 0 ? `the ${t.x < 0 ? "left" : "right"} table on the far wall` : `the ${t.x < 0 ? "left" : "right"} table by the entrance`));
  // The tables and chairs are built for the Ember Den's seated Ooga (poker-models.js), at its heights: the board's face
  // at TOP, HALF either side of the middle (SQUARE a square), on a top TABLE either side across and DEPTH toward each
  // chair, deep enough that a seated Ooga's fists rest on the wood short of the board; a chair's seat at SEAT_TOP, a
  // seated figure's root at `sitY(height)`, SIT_HIP of its height over the seat, where its folded legs hang clear of it.
  const HALF = 0.8, SQUARE = HALF / 4, TOP = 0.84, TABLE = 1, DEPTH = 1.15, W = 512, PAGE = 6, KEY = "ooga-chess-elo/";
  const SEAT_TOP = 0.47, SIT_HIP = 0.155, sitY = height => SEAT_TOP + SIT_HIP * height;
  // A chair stands square to its side of the table, its centre CHAIR_TUCK, CHAIR_SEATED or CHAIR_OUT out from the table's
  // edge; a seated Ooga's hip sits HIP_FWD ahead of the chair's centre. CHAIR is where a seated chair's centre stands
  // from the table's middle. A chair is drawn out for an Ooga to sit or stand, as the Ember Den's are (`seat`).
  const CHAIR_TUCK = 0.22, CHAIR_SEATED = 0.52, CHAIR_OUT = 0.7, HIP_FWD = 0.1, CHAIR = DEPTH + CHAIR_SEATED;
  const CHAIR_SPEED = 0.9, CHAIR_HOLD = 0.45, SEAT_FRONT = 0.27, SEAT_HALF = 0.39;
  // A move acted out: the piece's glide (LIFT high, a knight HOP), then the press, whose hand meets the button CLICK of
  // the way through it. TAKEN_K is how small a piece taken stands, in rows TAKEN_STEP apart in two columns on the edge.
  const GLIDE = 0.45, PRESS = 0.32, CLICK = 0.45, LIFT = 0.09, HOP = 0.2, TAKEN_K = 0.55, TAKEN_STEP = 0.095;
  // The clock: its middle CLOCK_X out on the table's +x edge, its face CW by CH pixels, a button BUTTON_DROP lower down.
  const CLOCK_X = 0.92, CW = 200, CH = 40, FACE_W = 0.3, BUTTON_DROP = 0.012, BUTTON_SPEED = 0.2;
  // A point in table t's frame (`toLocal`) and back (`toWorld`), into `out`.
  const toLocal = (t, x, z, out) => { const dx = x - t.x, dz = z - t.z; out.x = dx * t.c - dz * t.s; out.z = dx * t.s + dz * t.c; return out; };
  const toWorld = (t, lx, lz, out) => { out.x = t.x + lx * t.c + lz * t.s; out.z = t.z - lx * t.s + lz * t.c; return out; };
  // Chair k 0 at the table's +z, chair 1 at its -z; each sitter faces the table. White plays from chair 0 unless the
  // table's board is turned round (`orient`), when white plays from chair 1: a chair's colour is k ^ the turn.
  const seatYaw = (t, k) => t.yaw + (k ? 0 : Math.PI);
  // The hip of an Ooga seated at table t's chair k, the chair `d` out from the table's edge, into `out` (world).
  const hipAt = (t, k, d, out) => toWorld(t, 0, (k ? -1 : 1) * (DEPTH + d - HIP_FWD), out);
  const at = { x: 0, z: 0 };
  // The table and both chairs wherever they slide, so nothing walks into a chair as it comes out.
  const blocks = (x, z, r) => {
    for (const t of TABLES) {
      toLocal(t, x, z, at);
      const dx = Math.abs(at.x), dz = Math.abs(at.z);
      if (dx < TABLE + 0.02 + r && dz < DEPTH + 0.02 + r || dx < SEAT_HALF + 0.05 + r && Math.abs(dz - DEPTH - 0.485) < 0.565 + r) return true;
    }
    return false;
  };
  const box = (w, h, d, color, x, y, z) => M.bevelBox({ w, h, d, color, offset: { x, y, z } });
  const WALNUT = "#70432e", COPPER = "#ce9760", SLATE = "#353a39", MOSS = "#426660";
  const furniture = () => M.merge(box(2.9, 0.035, 2.5 + 2 * DEPTH, COPPER, 0, 0.016, 0), box(2.76, 0.035, 2.36 + 2 * DEPTH, MOSS, 0, 0.04, 0),
    box(0.9, 0.12, 0.9, SLATE, 0, 0.1, 0), box(0.46, TOP - 0.28, 0.46, WALNUT, 0, (TOP - 0.28) / 2 + 0.16, 0),
    box(2 * TABLE, 0.12, 2 * DEPTH, WALNUT, 0, TOP - 0.07, 0), box(2 * HALF + 0.12, 0.03, 2 * HALF + 0.12, COPPER, 0, TOP - 0.02, 0));
  // The clock's case, in the table's frame: a low base and a raised back whose front the face leans on, and a button.
  const CLOCK_BASE = TOP - 0.01, CLOCK_BACK = TOP + 0.055;
  const clockCase = () => M.merge(box(0.11, 0.03, 0.34, "#2a2320", CLOCK_X, CLOCK_BASE + 0.015, 0),
    box(0.055, CLOCK_BACK - CLOCK_BASE - 0.03, 0.34, "#2a2320", CLOCK_X - 0.0275, (CLOCK_BASE + 0.03 + CLOCK_BACK) / 2, 0),
    box(0.006, 0.012, 0.32, COPPER, CLOCK_X + 0.057, CLOCK_BASE + 0.015, 0));
  const button = () => M.shaded([M.turn([[0, 0], [0.022, 0], [0.022, 0.018], [0.016, 0.026], [0, 0.026]], 10, "#b8402e")]);
  // A chair about its centre, its seat's front toward -z (the table), its back at +z.
  const chair = () => {
    const parts = [box(2 * SEAT_HALF, 0.08, 0.6, WALNUT, 0, SEAT_TOP - 0.08, 0), box(2 * SEAT_HALF - 0.08, 0.05, 0.54, MOSS, 0, SEAT_TOP - 0.025, 0),
      box(2 * SEAT_HALF - 0.04, 0.62, 0.08, WALNUT, 0, SEAT_TOP + 0.3, 0.27), box(2 * SEAT_HALF - 0.2, 0.36, 0.06, MOSS, 0, SEAT_TOP + 0.32, 0.22)];
    for (const x of [-0.33, 0.33]) for (const z of [-0.24, 0.24]) parts.push(box(0.07, SEAT_TOP - 0.1, 0.07, WALNUT, x, (SEAT_TOP - 0.1) / 2, z));
    return M.merge(...parts);
  };
  // The pieces in the Staunton pattern, turned in ivory and ebony and sized to the squares (a king 1.65 squares tall):
  // each a profile turned about its axis ([radius, height] in squares from the foot), the knight's horse's head and
  // the king's cross and the rook's merlons in blocks over it. A knight faces its local +z. Cached for the page.
  const PIECE_INK = ["#ddd0b4", "#6a625b"];
  // Each piece's height in squares, the cross and merlons included, and the round it is picked by, so a press on a tall
  // piece picks its own square rather than the one behind it.
  const PIECE_TALL = [0, 0.8, 1.0, 1.3, 1.1, 1.5, 1.7];
  const PROFILES = {
    1: [[0, 0], [0.34, 0], [0.34, 0.05], [0.29, 0.08], [0.27, 0.11], [0.18, 0.14], [0.12, 0.2], [0.1, 0.42], [0.2, 0.46], [0.2, 0.49], [0.1, 0.52],
      [0.16, 0.58], [0.17, 0.65], [0.14, 0.73], [0.07, 0.79], [0, 0.8]],
    2: [[0, 0], [0.38, 0], [0.38, 0.06], [0.31, 0.1], [0.29, 0.14], [0.2, 0.18], [0.17, 0.24], [0, 0.24]],
    3: [[0, 0], [0.36, 0], [0.36, 0.06], [0.3, 0.1], [0.28, 0.14], [0.18, 0.19], [0.13, 0.3], [0.1, 0.68], [0.22, 0.72], [0.22, 0.76], [0.12, 0.8],
      [0.17, 0.88], [0.2, 0.98], [0.17, 1.08], [0.1, 1.16], [0.04, 1.2], [0.06, 1.24], [0.06, 1.28], [0, 1.3]],
    4: [[0, 0], [0.38, 0], [0.38, 0.06], [0.32, 0.1], [0.3, 0.14], [0.22, 0.18], [0.19, 0.3], [0.18, 0.72], [0.25, 0.76], [0.27, 0.8], [0.27, 1.0], [0, 1.0]],
    5: [[0, 0], [0.4, 0], [0.4, 0.06], [0.33, 0.11], [0.31, 0.15], [0.2, 0.2], [0.14, 0.36], [0.1, 0.86], [0.26, 0.9], [0.26, 0.94], [0.13, 0.98],
      [0.2, 1.1], [0.27, 1.26], [0.22, 1.3], [0.12, 1.31], [0.12, 1.36], [0.06, 1.38], [0.08, 1.42], [0.08, 1.47], [0, 1.5]],
    6: [[0, 0], [0.42, 0], [0.42, 0.06], [0.35, 0.11], [0.33, 0.15], [0.21, 0.2], [0.15, 0.36], [0.11, 0.92], [0.27, 0.96], [0.27, 1.0], [0.14, 1.04],
      [0.2, 1.14], [0.26, 1.3], [0.22, 1.34], [0.1, 1.36], [0.1, 1.42], [0, 1.42]]
  };
  // The blocks over a piece's turned profile, in squares: [w, h, d, x, y, z, turn, axis] each (axis 0 a tilt about x,
  // 1 a turn about y): the knight's neck, head, muzzle, ears and mane (its head toward +z), the rook's six merlons and
  // the king's cross. The pieces are built from them and picked by them, so a press meets what is drawn.
  const BLOCKS = [null, null,
    [[0.26, 0.56, 0.32, 0, 0.5, -0.04, -0.3, 0], [0.24, 0.22, 0.46, 0, 0.78, 0.1, 0.38, 0], [0.2, 0.15, 0.18, 0, 0.67, 0.3, 0, 0],
      [0.05, 0.12, 0.06, -0.06, 0.92, -0.04, 0, 0], [0.05, 0.12, 0.06, 0.06, 0.92, -0.04, 0, 0], [0.07, 0.52, 0.08, 0, 0.56, -0.2, -0.3, 0]],
    null,
    Array.from({ length: 6 }, (_, k) => { const a = k * Math.PI / 3; return [0.12, 0.1, 0.08, Math.sin(a) * 0.23, 1.05, Math.cos(a) * 0.23, a, 1]; }),
    null,
    [[0.08, 0.26, 0.08, 0, 1.55, 0, 0, 0], [0.24, 0.07, 0.08, 0, 1.58, 0, 0, 0]]];
  // What a press on a piece meets: the piece as drawn, so the board between pieces answers wherever it shows: its
  // profile turned about its axis, read exactly (`outline`), and its blocks, each a box met exactly in its own frame
  // (`PICK`: half sizes, middle, cosine and sine of its turn, and its axis, flat for a pick that allocates nothing).
  // PICK_R is a round enclosing every piece, which a ray is looked at inside.
  const MARCH = 96, PICK_R = 0.46, OUTLINES = [null], PICK = [null];
  // A press that misses every piece as drawn still takes one the visitor may pick up when it passes within GRAB_R
  // squares of its axis at half its height, so a piece is easy to lift from any view; never over a square lit for the
  // piece already chosen, which a click there moves to.
  const GRAB_R = 0.65;
  for (let type = 1; type <= 6; type++) {
    OUTLINES.push(Float64Array.from(PROFILES[type].flat()));
    const b = BLOCKS[type];
    PICK.push(b ? Float64Array.from(b.flatMap(([w, h, d, x, y, z, turn, axis]) => [w / 2, h / 2, d / 2, x, y, z, Math.cos(turn), Math.sin(turn), axis])) : null);
  }
  // The profile's radius (m) `h` metres up a piece of `type`: the widest it is at that height, -1 where it has none.
  const outline = (type, h) => {
    const y = h / SQUARE, p = OUTLINES[type];
    let r = -1;
    for (let j = 2; j < p.length; j += 2) {
      const ra = p[j - 2], ya = p[j - 1], rb = p[j], yb = p[j + 1];
      if (y < Math.min(ya, yb) - 1e-9 || y > Math.max(ya, yb) + 1e-9) continue;
      r = Math.max(r, yb === ya ? Math.max(ra, rb) : ra + (rb - ra) * (y - ya) / (yb - ya));
    }
    return r < 0 ? -1 : r * SQUARE;
  };
  const pieceGeometry = (type, ink) => {
    const u = SQUARE, color = PIECE_INK[ink], round = [M.turn(PROFILES[type].map(([r, y]) => [r * u, y * u]), 16, color)], flat = [];
    const block = (w, h, d) => M.bevelBox({ w: w * u, h: h * u, d: d * u, color, bevel: Math.min(w, h, d) * u * 0.2 });
    for (const [w, h, d, x, y, z, turn, axis] of BLOCKS[type] || []) flat.push(M.moved((axis ? M.turnedY : M.turnedX)(block(w, h, d), turn), x * u, y * u, z * u));
    return M.shaded(round, flat);
  };
  const pieceCache = M.scopedMap();
  const pieceOf = (v) => {
    const key = v > 0 ? v : 6 - v;
    let g = pieceCache.get(key);
    if (!g) { g = pieceGeometry(Math.abs(v), v > 0 ? 0 : 1); pieceCache.set(key, g); }
    return g;
  };
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c.getContext("2d");
  };
  // The board's face: its squares, the square picked up and where it may go. The pieces stand on it.
  const tableInk = (ctx, selected, legal) => {
    const cell = W / 8;
    for (let i = 0; i < 64; i++) {
      const x = (i & 7) * cell, y = (7 - (i >> 3)) * cell;
      const light = ((i & 7) + (i >> 3)) % 2, move = legal && legal[i];
      ctx.fillStyle = i === selected ? "#d9aa48" : move === 2 ? "#c77f69" : move ? (light ? "#a7b97e" : "#88aa60") : light ? "#b3a586" : "#544a42";
      ctx.fillRect(x, y, cell, cell);
    }
  };
  // The pieces missing from a side of `board` (a standard set's sixteen), a pawn promoted counted as the pawn it was,
  // most valuable first, into `out`; the count.
  const SET = [0, 8, 2, 2, 2, 1, 1], ORDER = [5, 4, 3, 2, 1], have = new Int8Array(7);
  const missing = (board, sign, out, off = 0) => {
    have.fill(0);
    for (let s = 0; s < 64; s++) { const v = board[off + s] * sign; if (v > 0) have[v]++; }
    let extra = 0, n = 0;
    for (let t = 2; t <= 5; t++) extra += Math.max(0, have[t] - SET[t]);
    for (const t of ORDER) {
      const gone = t === 1 ? 8 - have[1] - extra : SET[t] - have[t];
      for (let k = 0; k < gone && n < 15; k++) out[n++] = t * sign;
    }
    return n;
  };
  // A seated player's arms over its sitting pose, as table motion `mo` has them, for the player of colour `c` (0
  // white, 1 black; its chair's k ^ the table's turn): through the glide its right hand out to the piece; through the press the hand on the clock's side (the table's
  // +x, or -x with the board turned: white's right, black's left) out and down onto the button, the head turned to it. `rz`, `lz` the arms' resting
  // turn about z (the crew's `armRZ`, `armLZ`), which the pose is set from.
  const hands = (p, c, mo, rz, lz) => {
    if (mo.side !== (c ? "b" : "w")) return;
    if (mo.glide >= 0) { const e = Math.sin(Math.PI * mo.glide); p.armR.rotation.x -= 0.75 * e; p.head.rotation.x += 0.12 * e; return; }
    if (mo.press < 0) return;
    const e = Math.sin(Math.PI * mo.press), arm = c ? p.armL : p.armR;
    arm.rotation.x -= 0.6 * e; arm.rotation.z = (c ? lz + 0.5 * e : rz - 0.5 * e);
    p.head.rotation.y = (c ? 0.35 : -0.35) * e;
  };
  const read = key => {
    try { const raw = localStorage.getItem(key); if (raw !== null && raw.trim() !== "") { const n = Number(raw); if (Number.isSafeInteger(n)) return n; } } catch { /* storage unavailable */ }
    return null;
  };
  // `release(i)` is asked to paint table i when the visitor's game leaves it; without one it goes back to the start.
  // `sound(name, x, z, i)` plays table i's `place` and `clock` cues where they happen.
  // `grabbable(i, square, piece)` says whether the visitor may pick up the piece under the pointer on table i by hand
  // (its owner's `grab`, which interact.js reads at a press), and then `lift`, `hold` and `lower` carry it.
  const create = (root, register, rear, release = null, sound = null, grabbable = null) => {
    const tables = [], mesh = furniture(), caseMesh = clockCase(), seatMesh = chair(), ctx = canvas(W, W), ink = canvas(960, 552), ratings = new Map(), hit = { x: 0, z: 0 };
    const clockInk = canvas(CW, CH), buttonMesh = button(), F = BL.jumbotronFont;
    const { MINUTE_MS, COUNTDOWN_MS } = BL.chessAudio;
    const start = BL.chessSim.create(0).state().board;
    const N = TABLES.length;
    let active = -1, page = 0, beaconAt = -1, time = 0, focusAt = -1;
    // What each table shows: the position its figures stand in (`shown`), the one a move under way ends in (`target`),
    // which figure stands on each square (`nodeAt`), and the move acted out: its time (-1 none), the mover's side (1
    // white, 2 black), the figures that glide or shrink (-1 none) and where from and to, and whether its press is done.
    const lit = new Uint8Array(64), shown = new Int8Array(N * 64), target = new Int8Array(N * 64), nodeAt = new Int8Array(N * 64).fill(-1);
    const animT = new Float64Array(N).fill(-1), mover = new Uint8Array(N), pressed = new Uint8Array(N), knight = new Uint8Array(N);
    const glider = new Int8Array(N * 2).fill(-1), victim = new Int8Array(N).fill(-1), path = new Float64Array(N * 8);
    // How high over the board a piece carried by hand was let go, eased out over its glide.
    const rise = new Float64Array(N);
    // The clocks: each side's time (ms) and the side running (0 none, 1 white, 2 black) as given, and as last painted.
    const clockMs = new Float64Array(N * 2), clockRun = new Uint8Array(N), paintedSec = new Int32Array(N * 2).fill(-1), paintedRun = new Uint8Array(N).fill(9);
    const buttonY = new Float64Array(N * 2), faces = [], cases = [], buttons = [], pendants = [], taken = [], gone = new Int8Array(16);
    // Each table's two chairs, table i's chair k at i * 2 + k: its centre's distance out from the table's edge, how long
    // it is held drawn out, and whether an Ooga sits on it. Doubles, so a chair reaches its goal exactly and stops.
    const chairAt = new Float64Array(TABLES.length * 2).fill(CHAIR_TUCK), chairHold = new Float64Array(TABLES.length * 2);
    const chairTaken = new Uint8Array(TABLES.length * 2), chairs = [], figures = [];
    // Each table's board, its pieces, clock and the pieces taken, on a node of its own (`decks`) turned half round
    // while `flip` says white plays from chair 1.
    const decks = [], flip = new Uint8Array(TABLES.length);
    // The piece the visitor carries by hand (`lift`): its node in the pool, its table and its square, -1 for none.
    let held = -1, heldTable = -1, heldSquare = -1;
    const deckAt = { x: 0, z: 0 };
    // A world point on table i in its board's own frame (the table's, turned half round with the board).
    const toDeck = (i, wx, wz, out) => { toLocal(TABLES[i], wx, wz, out); if (flip[i]) { out.x = -out.x; out.z = -out.z; } return out; };
    // One emissive inset on the visitor's board. Moving or pulsing it never uploads the board texture.
    const landing = S.createNode({ visible: false, geometry: M.box({ w: SQUARE * 0.82, d: SQUARE * 0.82,
      h: 0.001, color: "#ffd978", emissive: 1 }) });
    landing.geometry.castShadow = false;
    // The same in red: the visitor's king in check, when they reach for a piece that cannot help it.
    const alarm = S.createNode({ visible: false, geometry: M.box({ w: SQUARE * 0.82, d: SQUARE * 0.82, h: 0.001, color: "#ff3a24", emissive: 1 }) });
    alarm.geometry.castShadow = false;
    tableInk(ctx, -1, null);
    for (const [i, t] of TABLES.entries()) {
      const surface = BL.poolModels.panelFrom(ctx, W, W, 2 * HALF / W, 2 * HALF / W, null);
      const group = S.createNode({ position: { x: t.x, y: 0, z: t.z }, rotation: { x: 0, y: t.yaw, z: 0 } });
      const face = S.createNode({ geometry: surface, position: { x: -HALF, y: TOP, z: HALF }, rotation: { x: -Math.PI / 2, y: 0, z: 0 } });
      const deck = S.createNode({});
      decks.push(deck);
      // The clock's case is a node of its own, put away with its face and buttons for an untimed game.
      const caseNode = S.createNode({ geometry: caseMesh });
      cases.push(caseNode);
      S.addChild(group, S.createNode({ geometry: mesh }), deck);
      S.addChild(deck, face, caseNode);
      for (let k = 0; k < 2; k++) {
        const c = S.createNode({ geometry: seatMesh, position: { x: 0, y: 0, z: (k ? -1 : 1) * (DEPTH + CHAIR_TUCK) }, rotation: { x: 0, y: k ? Math.PI : 0, z: 0 } });
        chairs.push(c); S.addChild(group, c);
      }
      // Its pieces: a node for each of the 32, dressed and stood on their squares as the board changes.
      const pool = [];
      for (let n = 0; n < 32; n++) { const f = S.createNode({ geometry: pieceOf(1), position: { x: 0, y: TOP, z: 0 } }); f.visible = false; pool.push(f); S.addChild(deck, f); }
      figures.push(pool);
      // Its clock's face, leaning back from the case's front edge, and its two buttons (white's at +z).
      const clockFace = S.createNode({ geometry: BL.poolModels.panelFrom(clockInk, CW, CH, FACE_W / CW, FACE_W / CW, null),
        position: { x: CLOCK_X + 0.053, y: CLOCK_BASE + 0.032, z: FACE_W / 2 }, rotation: { x: -1.05, y: Math.PI / 2, z: 0 } });
      faces.push(clockFace); S.addChild(deck, clockFace);
      for (let k = 0; k < 2; k++) {
        const b = S.createNode({ geometry: buttonMesh, position: { x: CLOCK_X - 0.0275, y: CLOCK_BACK, z: k ? -0.09 : 0.09 } });
        buttons.push(b); S.addChild(deck, b);
      }
      // The pieces taken, small, along the table's -x edge.
      const off = [];
      for (let n = 0; n < 30; n++) { const f = S.createNode({ geometry: pieceOf(1), position: { x: 0, y: TOP - 0.005, z: 0 }, scale: { x: TAKEN_K, y: TAKEN_K, z: TAKEN_K } }); f.visible = false; off.push(f); S.addChild(deck, f); }
      taken.push(off);
      S.addChild(root, group);
      // The ray in the table's frame, met first by the pieces (an upright round each, closed at its top) and else by the
      // board's face.
      // The table the visitor is at (`focus`) answers ahead of anything nearer the eye where its own pick meets it
      // (`priority`): the seated Ooga's hands and arms, a regular reaching across, never cover a square or a piece that
      // shows round them. Any other table takes its turn by distance, so it never takes a press meant for the pit.
      const owner = { kind: "practice-table", table: i, square: -1, piece: 0, get priority() { return focusAt === i ? 1 : 0; },
        get grab() { return !!grabbable && owner.piece !== 0 && owner.square >= 0 && grabbable(i, owner.square, owner.piece); }, pickRay: ray => {
        // In the board's own frame: the table's, turned half round with the board.
        toLocal(t, ray.ox, ray.oz, hit);
        const f = flip[i] ? -1 : 1, ox = f * hit.x, oz = f * hit.z, dx = f * (ray.dx * t.c - ray.dz * t.s), dz = f * (ray.dx * t.s + ray.dz * t.c);
        let best = Infinity, square = -1;
        for (let sq = 0; sq < 64; sq++) {
          const v = shown[i * 64 + sq];
          if (!v) continue;
          const k = pieceHit(Math.abs(v), v > 0, ox - ((sq & 7) - 3.5) * SQUARE, oz - (3.5 - (sq >> 3)) * SQUARE, ray.oy, dx, ray.dy, dz, best);
          if (k < best) { best = k; square = sq; }
        }
        if (square >= 0) { owner.square = square; owner.piece = shown[i * 64 + square]; return best; }
        owner.piece = 0;
        if (ray.dy >= 0) return NaN;
        const k = (TOP - ray.oy) / ray.dy;
        if (k <= 0) return NaN;
        toLocal(t, ray.ox + k * ray.dx, ray.oz + k * ray.dz, hit);
        if (flip[i]) { hit.x = -hit.x; hit.z = -hit.z; }
        const on = Math.abs(hit.x) < HALF && Math.abs(hit.z) < HALF;
        const under = on ? Math.floor(4 + 4 * hit.x / HALF) + 8 * Math.floor(4 - 4 * hit.z / HALF) : -1;
        if (grabbable && !(active === i && under >= 0 && lit[under])) {
          let near = GRAB_R * SQUARE, at = Infinity;
          for (let sq = 0; sq < 64; sq++) {
            const v = shown[i * 64 + sq];
            if (!v || !grabbable(i, sq, v)) continue;
            const m = (TOP + PIECE_TALL[Math.abs(v)] * SQUARE / 2 - ray.oy) / ray.dy;
            if (m <= 0) continue;
            const qx = ox + m * dx - ((sq & 7) - 3.5) * SQUARE, qz = oz + m * dz - (3.5 - (sq >> 3)) * SQUARE, d = Math.hypot(qx, qz);
            if (d < near) { near = d; square = sq; at = m; }
          }
          if (square >= 0) { owner.square = square; owner.piece = shown[i * 64 + square]; return at; }
        }
        if (!on) return NaN;
        owner.square = under;
        return k;
      } };
      register(face, owner); tables.push(face);
    }
    // An amber pendant hangs from a forged hoop above each table.
    const hoop = M.lathe({ segments: 12, profile: [[1.16, 0], [1.3, 0], [1.3, 0.18], [1.16, 0.18], [1.16, 0]], color: "#946b42" });
    const lamps = [hoop, box(2.5, 0.1, 0.12, "#785a3e", 0, 0.12, 0), box(0.12, 0.1, 2.5, "#785a3e", 0, 0.12, 0)];
    const chain = BL.chessModels.CEILING - LIGHTS[0].y;
    lamps.push(box(0.085, chain, 0.085, "#735d49", 0, chain / 2, 0));
    for (let i = 0; i < 6; i++) {
      const crystal = M.lathe({ segments: 5, profile: [[0, -0.68], [0.18, -0.24], [0.13, 0], [0, 0.04]], color: "#ffca79" });
      for (const f of crystal.faces) f.emissive = 0.85;
      lamps.push(M.moved(crystal, 1.2 * Math.cos(i * Math.PI / 3), 0, 1.2 * Math.sin(i * Math.PI / 3)));
    }
    const pendant = M.merge(...lamps);
    for (const l of LIGHTS) { const n = S.createNode({ geometry: pendant, position: l }); pendants.push(n); S.addChild(root, n); }
    // The tablet faces back into the room from the rear wall, behind the entry floor's left table.
    const wall = S.createNode({ position: { x: -14.5, y: 1.05, z: rear - 0.8 }, rotation: { x: 0, y: Math.PI, z: 0 } });
    const face = S.createNode({ position: { x: -6, y: 0.2, z: 0.28 } });
    S.addChild(wall, S.createNode({ geometry: M.merge(box(12.7, 7.45, 0.48, "#51423a", 0, 3.65, 0),
      box(12.25, 7.14, 0.15, "#c19560", 0, 3.65, 0.15)) }), face);
    S.addChild(root, wall);
    const matchInk = canvas(768, 192);
    // The boards are lettered and coloured as the island's Oogatron is: its 5x7 capitals (`jumbotronFont`) on its dark
    // screen, headings in its orange, names in white, ranks dim and ratings in its blue. `say` draws words `scale` pixels
    // a font pixel from `top` down, aligned on `x`, a step smaller (to half, then cut short) where they would pass `max`.
    const INK = { bg: "#0a0c0a", text: "#f3efe4", dim: "#a6a6a2", accent: "#d8892b", blue: "#6f9fca", red: "#e5533d", amber: "#f5c542" };
    const say = (c, raw, x, top, scale, align, max, color) => {
      const J = BL.jumbotronFont, min = Math.max(1, Math.ceil(scale / 2));
      let s = scale;
      while (s > min && J.measureText(raw, s) > max) s--;
      const text = J.fitText(raw, max, s), w = J.measureText(text, s);
      J.drawText(c, text, align === "center" ? Math.round(x - w / 2) : align === "right" ? x - w : x, top + (scale - s) * 3.5, color, s);
    };
    const displayFace = (x, y, z, yaw, width, height) => {
      const n = S.createNode({ position: { x, y, z }, rotation: { x: 0, y: yaw, z: 0 } });
      S.addChild(root, n);
      return { n, width, height, key: null };
    };
    const CM = BL.chessModels;
    const plates = CM.STATIONS.map(s => displayFace(-1.45 * Math.cos(s.yaw), CM.FLOOR + 0.03,
      s.z + Math.cos(s.yaw) * 1.01, s.yaw, 2.9, 0.38));
    // Each eight-metre screen fits between the middle torch and the next one eleven metres along the wall.
    const screens = [-1, 1].map(side => displayFace(side * (CM.PIT.x - 0.25), CM.FLOOR + 0.55,
      side * (5.5 - 4), -side * Math.PI / 2, 8, 2.4));
    const uploadDisplay = face => {
      face.n.geometry = BL.poolModels.panelFrom(matchInk, 768, 192, face.width / 768, face.height / 192, null, face.n.geometry);
    };
    const clearDisplay = () => {
      matchInk.fillStyle = INK.bg; matchInk.fillRect(0, 0, 768, 192);
    };
    // `head` letters the top line as a heading (the idle screen's name), else as a name; `turn` lights it.
    const paintDisplay = (face, top, bottom, turn = false, head = false) => {
      const key = top + "\n" + bottom + "\n" + turn;
      if (key === face.key) return;
      face.key = key;
      clearDisplay();
      if (turn) { matchInk.fillStyle = INK.accent; matchInk.fillRect(8, 8, 752, 84); }
      say(matchInk, top, 384, 22, 7, "center", 740, turn ? INK.bg : head ? INK.accent : INK.text);
      say(matchInk, bottom, 384, 116, 6, "center", 740, head ? INK.dim : INK.blue);
      uploadDisplay(face);
    };
    const sides = ["w", "b"], names = ["", ""], captures = ["", ""];
    let whiteSec = -1, blackSec = -1, lastTurn = "";
    // Both walls share a surface. A ticking clock only uploads it when a displayed second changes.
    const matchClocks = (state, changed = false) => {
      const w = state.untimed ? -1 : Math.ceil(state.clocks.w / 1000), b = state.untimed ? -1 : Math.ceil(state.clocks.b / 1000), turn = state.result ? "" : state.turn;
      if (!changed && whiteSec === w && blackSec === b && lastTurn === turn) return;
      whiteSec = w; blackSec = b; lastTurn = turn;
      clearDisplay();
      matchInk.fillStyle = INK.dim; matchInk.fillRect(383, 8, 2, 176);
      for (let i = 0; i < 2; i++) {
        const left = i * 384, x = left + 192, side = sides[i], on = side === turn;
        if (on) { matchInk.fillStyle = INK.accent; matchInk.fillRect(left + 8, 6, 368, 51); }
        say(matchInk, names[i], x, 14, 5, "center", 348, on ? INK.bg : INK.text);
        const ms = state.untimed ? -1 : state.clocks[side], low = ms >= 0 && ms <= MINUTE_MS, critical = ms >= 0 && ms <= COUNTDOWN_MS;
        if (low) { matchInk.fillStyle = critical ? "#3a1410" : "#2e2410"; matchInk.fillRect(left + 8, 63, 368, 69); }
        if (ms >= 0) say(matchInk, fmt(ms), x, 74, 7, "center", 354, critical ? INK.red : low ? INK.amber : INK.text);
        say(matchInk, captures[i], x, 148, 4, "center", 354, INK.dim);
      }
      screens[0].key = null;
      uploadDisplay(screens[0]);
      screens[1].n.geometry = screens[0].n.geometry;
    };
    const match = (play, rival, rivalRating, state) => {
      const active = play && play.table < 0 && !play.letGo;
      let changed = whiteSec < 0;
      for (let i = 0; i < 2; i++) {
        const side = sides[i], own = active && side === play.side, name = active ? (own ? play.player || "Challenger" : rival) : "";
        paintDisplay(plates[i], name || (i ? "Black" : "White"), active ? String(own ? ratings.get(name) ?? 1200 : rivalRating) + " Elo" : "Open",
          !!active && !state.result && state.turn === side);
        // What the side took, heaviest first, by its letters: "Q 2N 3P".
        let taken = "";
        if (active) for (let t = 5; t >= 1; t--) { const n = play.captured[side][t]; if (n) taken += (taken ? " " : "") + (n > 1 ? n : "") + "PNBRQ"[t - 1]; }
        if (!taken) taken = "-";
        if (name !== names[i] || taken !== captures[i]) changed = true;
        names[i] = name; captures[i] = taken;
      }
      if (active) matchClocks(state, changed);
      else {
        whiteSec = blackSec = -1;
        paintDisplay(screens[0], "Gambit Pit", "Awaiting players", false, true);
        screens[1].n.geometry = screens[0].n.geometry;
      }
    };
    const paintWall = () => {
      const rows = Array.from(ratings).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const pages = Math.max(1, Math.ceil(rows.length / PAGE));
      page %= pages;
      ink.fillStyle = INK.bg; ink.fillRect(0, 0, 960, 552);
      say(ink, "Leaders", 48, 44, 6, "left", 520, INK.accent);
      say(ink, "Elo · This browser", 912, 62, 3, "right", 360, INK.dim);
      ink.fillStyle = INK.dim; ink.fillRect(40, 102, 880, 3);
      if (!rows.length) say(ink, "Finish a game to earn a place here.", 50, 140, 4, "left", 860, INK.dim);
      for (let i = page * PAGE; i < Math.min(rows.length, (page + 1) * PAGE); i++) {
        const y = 128 + (i % PAGE) * 53;
        say(ink, String(i + 1), 50, y, 5, "left", 50, i === 0 ? INK.accent : INK.dim);
        say(ink, rows[i][0], 110, y, 5, "left", 640, INK.text);
        say(ink, String(rows[i][1]), 908, y, 5, "right", 160, INK.blue);
      }
      if (pages > 1) say(ink, `Tap for next page · ${page + 1}/${pages}`, 50, 508, 3, "left", 860, INK.dim);
      face.geometry = BL.poolModels.panelFrom(ink, 960, 552, 1 / 80, 1 / 80, null, face.geometry);
    };
    const currentRating = name => read(KEY + name) ?? ratings.get(name) ?? null;
    const setRating = (name, value) => {
      if (value === null) ratings.delete(name); else ratings.set(name, value);
      try {
        if (value === null) localStorage.removeItem(KEY + name);
        else localStorage.setItem(KEY + name, String(value));
      } catch { /* keep the result on the wall */ }
      paintWall();
    };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(KEY)) { const rating = read(k); if (rating !== null) ratings.set(k.slice(KEY.length), rating); }
      }
    } catch { /* session-only standings */ }
    paintWall(); register(face, { kind: "chess-ratings" });
    // The position on table i: a piece on each square that holds one (a knight facing the far side from its own).
    // `board` read from `off` on, so a table's own stretch of `target` is read in place.
    const stand = (i, board, off = 0) => {
      const pool = figures[i];
      if (heldTable === i) held = heldTable = heldSquare = -1;
      let n = 0;
      for (let sq = 0; sq < 64; sq++) {
        const v = board[off + sq];
        shown[i * 64 + sq] = v;
        nodeAt[i * 64 + sq] = v ? n : -1;
        if (!v) continue;
        const f = pool[n++];
        f.geometry = pieceOf(v); f.visible = true;
        f.position.x = ((sq & 7) - 3.5) * SQUARE; f.position.y = TOP; f.position.z = (3.5 - (sq >> 3)) * SQUARE; f.rotation.y = v > 0 ? Math.PI : 0;
        f.scale.x = f.scale.y = f.scale.z = 1;
      }
      for (; n < pool.length; n++) pool[n].visible = false;
      // Black's pieces taken stand by white's chair (+z), white's by black's.
      const small = taken[i];
      let used = 0;
      for (let side = 0; side < 2; side++) {
        const count = missing(board, side ? 1 : -1, gone, off), toward = side ? -1 : 1;
        for (let k = 0; k < count; k++) {
          const f = small[used++], v = gone[k];
          f.geometry = pieceOf(v); f.visible = true; f.rotation.y = v > 0 ? Math.PI : 0;
          f.position.x = k < 8 ? -0.885 : -0.955; f.position.z = toward * (0.72 - (k % 8) * TAKEN_STEP);
        }
      }
      for (; used < small.length; used++) small[used].visible = false;
    };
    // Where a ray (in the table's frame, `px`, `pz` from the piece's square's middle) first meets the piece of `type`
    // standing there, white's turned half round as `stand` turns it, before `limit`; Infinity if it misses. Its blocks
    // are met exactly; its turned profile by walking the ray MARCH steps through the round enclosing the piece and
    // finding the first step inside it more closely by halving. Allocates nothing.
    const span = new Float64Array(2);
    const slab = (o, d, half) => {
      if (Math.abs(d) < 1e-12) return Math.abs(o) <= half;
      let u = (-half - o) / d, w = (half - o) / d;
      if (u > w) { const q = u; u = w; w = q; }
      if (u > span[0]) span[0] = u;
      if (w < span[1]) span[1] = w;
      return span[0] <= span[1];
    };
    const pieceHit = (type, white, px, pz, oy, dx, dy, dz, limit) => {
      const R = PICK_R * SQUARE, high = PIECE_TALL[type] * SQUARE;
      let t0 = 0, t1 = limit;
      const a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - R * R;
      if (a > 1e-12) {
        const disc = b * b - a * c;
        if (disc < 0) return Infinity;
        const s = Math.sqrt(disc);
        t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a);
      } else if (c > 0) return Infinity;
      if (Math.abs(dy) > 1e-12) {
        const ya = (TOP - oy) / dy, yb = (TOP + high - oy) / dy;
        t0 = Math.max(t0, Math.min(ya, yb)); t1 = Math.min(t1, Math.max(ya, yb));
      } else if (oy < TOP || oy > TOP + high) return Infinity;
      if (!(t0 < t1)) return Infinity;
      let found = Infinity;
      const blocks = PICK[type];
      if (blocks) {
        // The piece's frame is the table's turned half round for white; each block's, the piece's undone by its turn.
        const f = white ? -1 : 1;
        for (let k = 0; k < blocks.length; k += 9) {
          const cx = blocks[k + 3] * SQUARE, cy = blocks[k + 4] * SQUARE, cz = blocks[k + 5] * SQUARE, co = blocks[k + 6], si = blocks[k + 7];
          let qx = f * px - cx, qy = oy - TOP - cy, qz = f * pz - cz, vx = f * dx, vy = dy, vz = f * dz;
          if (blocks[k + 8]) {
            const x1 = qx * co - qz * si, z1 = qx * si + qz * co, u1 = vx * co - vz * si, w1 = vx * si + vz * co;
            qx = x1; qz = z1; vx = u1; vz = w1;
          } else {
            const y1 = qy * co + qz * si, z1 = -qy * si + qz * co, u1 = vy * co + vz * si, w1 = -vy * si + vz * co;
            qy = y1; qz = z1; vy = u1; vz = w1;
          }
          span[0] = t0; span[1] = Math.min(t1, found);
          if (slab(qx, vx, blocks[k] * SQUARE) && slab(qy, vy, blocks[k + 1] * SQUARE) && slab(qz, vz, blocks[k + 2] * SQUARE)) found = span[0];
        }
      }
      let prev = t0;
      for (let n = 0; n <= MARCH; n++) {
        const at = t0 + (t1 - t0) * n / MARCH;
        if (at >= found) break;
        const qx = px + at * dx, qz = pz + at * dz, r = outline(type, oy + at * dy - TOP);
        if (r < 0 || qx * qx + qz * qz > r * r) { prev = at; continue; }
        if (n === 0) return Math.min(found, at);
        let lo = prev, hi = at;
        for (let m = 0; m < 8; m++) {
          const mid = (lo + hi) / 2, mx = px + mid * dx, mz = pz + mid * dz, mr = outline(type, oy + mid * dy - TOP);
          if (mr >= 0 && mx * mx + mz * mz <= mr * mr) hi = mid; else lo = mid;
        }
        return Math.min(found, hi);
      }
      return found;
    };
    // Whether the figures stand where the move starts: its piece on its square, and the rook too for a castle.
    const sameExcept = (i, record) => shown[i * 64 + record.from] === record.piece && (record.rookFrom < 0 || nodeAt[i * 64 + record.rookFrom] >= 0);
    const same = (i, board) => { for (let s = 0; s < 64; s++) if (shown[i * 64 + s] !== board[s]) return false; return true; };
    const sameTarget = (i, board) => { for (let s = 0; s < 64; s++) if (target[i * 64 + s] !== board[s]) return false; return true; };
    // Where a table's sound is heard from, and what it is.
    const at2 = { x: 0, z: 0 };
    const cue = (i, name) => { if (sound) { toWorld(TABLES[i], 0, 0, at2); sound(name, at2.x, at2.z, i); } };
    // A move under way cut short: its position stood at once and its button pressed.
    const finish = i => {
      if (animT[i] < 0) return;
      const t = animT[i];
      animT[i] = -1;
      if (t < GLIDE) standTarget(i);
      pressed[i] = mover[i];
    };
    const standTarget = i => stand(i, target, i * 64);
    // Puts table i's figures where `board` has them, unless a move under way is already bringing them there.
    const settle = (i, board) => {
      if (animT[i] >= 0) { if (sameTarget(i, board)) return; finish(i); }
      if (!same(i, board)) stand(i, board);
    };
    const paintTable = (i, board, selected, legal) => {
      tableInk(ctx, selected, legal);
      BL.poolModels.panelFrom(ctx, W, W, 2 * HALF / W, 2 * HALF / W, null, tables[i].geometry);
      settle(i, board);
    };
    // A clock's face: each side's time in the jumbotron's letters, the running side's lit, a fallen flag red. An untimed
    // game's times are under 0, and read as none.
    const fmt = ms => { if (ms < 0) return "--:--"; const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const secOf = ms => ms < 0 ? -1 : Math.ceil(ms / 1000);
    const paintClock = (i, run) => {
      const c = clockInk, half = CW / 2;
      c.fillStyle = "#15110d"; c.fillRect(0, 0, CW, CH);
      for (let k = 0; k < 2; k++) {
        const ms = clockMs[i * 2 + k], on = run === k + 1, text = fmt(ms), x0 = k * half;
        const low = ms >= 0 && ms <= MINUTE_MS, critical = ms >= 0 && ms <= COUNTDOWN_MS;
        if (on || low) { c.fillStyle = critical ? "#542921" : "#3a2a12"; c.fillRect(x0 + 3, 3, half - 6, CH - 6); }
        F.drawText(c, text, x0 + Math.round((half - F.measureText(text, 3)) / 2), 9, critical ? "#ff8b72" : low || on ? "#ffd27a" : "#8a7656", 3);
        paintedSec[i * 2 + k] = secOf(ms);
      }
      c.fillStyle = "#4a3c2c"; c.fillRect(half - 1, 4, 2, CH - 8);
      faces[i].geometry = BL.poolModels.panelFrom(c, CW, CH, FACE_W / CW, FACE_W / CW, null, faces[i].geometry);
      paintedRun[i] = run;
    };
    // The side a table's clock shows running: its own, but the mover's until the mover's press.
    const shownRun = i => animT[i] >= 0 && !pressed[i] ? mover[i] : clockRun[i];
    const resetClock = (i, ms) => { clockMs[i * 2] = clockMs[i * 2 + 1] = ms; clockRun[i] = 0; pressed[i] = 0; };
    const DEFAULT_MS = 300000;
    for (let i = 0; i < N; i++) { stand(i, start); resetClock(i, DEFAULT_MS); paintClock(i, 0); }
    const scratch = { side: "", glide: -1, press: -1 };
    const placeChair = j => { chairs[j].position.z = (j & 1 ? -1 : 1) * (DEPTH + chairAt[j]); };
    return {
      destination(square, pulse) {
        landing.visible = active >= 0 && square >= 0;
        if (!landing.visible) return;
        if (landing.parent !== decks[active]) {
          if (landing.parent) S.removeChild(landing.parent, landing);
          S.addChild(decks[active], landing);
        }
        landing.position.x = ((square & 7) - 3.5) * SQUARE;
        landing.position.z = (3.5 - (square >> 3)) * SQUARE;
        landing.position.y = TOP + 0.002;
        landing.glow = 0.1 + 0.9 * pulse;
        landing.highlight = pulse;
      },
      // The red inset over `square` of the visitor's board at `level` (0 hides it).
      warn(square, level) {
        alarm.visible = active >= 0 && square >= 0 && level > 0;
        if (!alarm.visible) return;
        if (alarm.parent !== decks[active]) {
          if (alarm.parent) S.removeChild(alarm.parent, alarm);
          S.addChild(decks[active], alarm);
        }
        alarm.position.x = ((square & 7) - 3.5) * SQUARE;
        alarm.position.z = (3.5 - (square >> 3)) * SQUARE;
        alarm.position.y = TOP + 0.003;
        alarm.glow = level;
        alarm.highlight = level;
      },
      page() { page++; paintWall(); },
      // The visitor's own game, on the table it is played at.
      display(table, board, selected, legal) {
        if (active !== table && active >= 0) { const was = active; active = -1; if (release) release(was); else paintTable(was, start, -1, null); }
        active = table;
        for (let s = 0; s < 64; s++) lit[s] = legal && legal[s] ? 1 : 0;
        if (active >= 0) paintTable(active, board, selected, legal);
      },
      // Anyone else's game, or the starting files, on table i; none sets its clock back to `ms` (5:00 unless given).
      paint(i, board, ms = DEFAULT_MS) { if (!board) { finish(i); resetClock(i, ms); } paintTable(i, board || start, -1, null); },
      // A move on table i (the sim's record) acted out, ending in `board`, the game's position after it.
      move(i, record, board) {
        finish(i);
        const base = i * 64, from = nodeAt[base + record.from];
        target.set(board, base);
        if (from < 0 || !sameExcept(i, record)) { stand(i, board); pressed[i] = record.piece > 0 ? 1 : 2; return; }
        mover[i] = record.piece > 0 ? 1 : 2; pressed[i] = 0; knight[i] = Math.abs(record.piece) === 2 ? 1 : 0;
        glider[i * 2] = from; glider[i * 2 + 1] = record.rookFrom >= 0 ? nodeAt[base + record.rookFrom] : -1;
        victim[i] = record.victim >= 0 ? nodeAt[base + record.victim] : -1;
        const sx = sq => ((sq & 7) - 3.5) * SQUARE, sz = sq => (3.5 - (sq >> 3)) * SQUARE, o = i * 8;
        path[o] = sx(record.from); path[o + 1] = sz(record.from); path[o + 2] = sx(record.to); path[o + 3] = sz(record.to);
        // A piece carried there by hand goes on from where it was let go, not from its square.
        rise[i] = 0;
        if (heldTable === i && held === from) { const f = figures[i][from]; path[o] = f.position.x; path[o + 1] = f.position.z; rise[i] = f.position.y - TOP; held = heldTable = heldSquare = -1; }
        if (record.rookFrom >= 0) { path[o + 4] = sx(record.rookFrom); path[o + 5] = sz(record.rookFrom); path[o + 6] = sx(record.rookTo); path[o + 7] = sz(record.rookTo); }
        animT[i] = 0;
      },
      animating: i => animT[i] >= 0,
      // The visitor's hand on a piece of table i: `lift` takes the one on `square` (false while a move is acted out
      // there), `hold` carries it over the world point (x, z), a little over the board and kept on the table's top,
      // and `lower` puts it back on its square. `squareAt` is the square under a world point, -1 off the board.
      lift(i, square) {
        if (animT[i] >= 0 || nodeAt[i * 64 + square] < 0) return false;
        held = nodeAt[i * 64 + square]; heldTable = i; heldSquare = square;
        return true;
      },
      hold(x, z) {
        if (held < 0) return;
        const f = figures[heldTable][held], edge = HALF + SQUARE / 2;
        toDeck(heldTable, x, z, deckAt);
        f.position.x = Math.max(-edge, Math.min(edge, deckAt.x)); f.position.z = Math.max(-edge, Math.min(edge, deckAt.z)); f.position.y = TOP + LIFT * 1.6;
      },
      lower() {
        if (held < 0) return;
        const f = figures[heldTable][held], sq = heldSquare;
        f.position.x = ((sq & 7) - 3.5) * SQUARE; f.position.y = TOP; f.position.z = (3.5 - (sq >> 3)) * SQUARE;
        held = heldTable = heldSquare = -1;
      },
      get holding() { return held >= 0; },
      // Whether any piece on table i stands within `squares` squares of the world point (x, z), its middle to the point.
      nearPiece(i, x, z, squares) {
        toDeck(i, x, z, deckAt);
        const r = squares * SQUARE;
        for (let sq = 0; sq < 64; sq++) {
          if (!shown[i * 64 + sq]) continue;
          if (Math.hypot(deckAt.x - ((sq & 7) - 3.5) * SQUARE, deckAt.z - (3.5 - (sq >> 3)) * SQUARE) < r) return true;
        }
        return false;
      },
      squareAt(i, x, z) {
        toDeck(i, x, z, deckAt);
        if (Math.abs(deckAt.x) >= HALF || Math.abs(deckAt.z) >= HALF) return -1;
        return Math.floor(4 + 4 * deckAt.x / HALF) + 8 * Math.floor(4 - 4 * deckAt.z / HALF);
      },
      // Where table i is in a move's show, into `out`: the mover ("w", "b" or ""), and how far through the glide and
      // the press (0 to 1, -1 when not in it).
      motion(i, out = scratch) {
        const t = animT[i];
        out.side = t < 0 ? "" : mover[i] === 1 ? "w" : "b";
        out.glide = t >= 0 && t < GLIDE ? t / GLIDE : -1;
        out.press = t >= GLIDE ? Math.min(1, (t - GLIDE) / PRESS) : -1;
        return out;
      },
      // Table i's clock: each side's time and the side to move ("w", "b", or "" when no game runs).
      clock(i, w, b, run) { clockMs[i * 2] = w; clockMs[i * 2 + 1] = b; clockRun[i] = run === "w" ? 1 : run === "b" ? 2 : 0; },
      // The table the visitor sits at, looks down on or stands beside (-1 none), whose pick comes first.
      focus(i) { focusAt = i; },
      // The table whose pendant glows for the visitor to find (-1 none).
      beacon(i) { if (beaconAt >= 0 && beaconAt !== i) pendants[beaconAt].glow = 1; beaconAt = i; },
      get active() { return active; },
      // An Ooga sits on table i's chair k (`taken`) or gets up from it: the chair is drawn out at once to sit on, held
      // there CHAIR_HOLD and slid in with the Ooga on it; left, it slides out, is held and slides fully in. `snap` puts it
      // where it belongs at once.
      seat(i, k, taken, snap = false) {
        const j = i * 2 + k, was = chairTaken[j] === 1;
        chairTaken[j] = taken ? 1 : 0;
        if (snap) { chairHold[j] = 0; chairAt[j] = taken ? CHAIR_SEATED : CHAIR_TUCK; }
        else if (taken !== was) { chairHold[j] = CHAIR_HOLD; if (taken) chairAt[j] = CHAIR_OUT; }
        placeChair(j);
      },
      // The chairs, the moves acted out, the clocks' buttons and faces and the beacon moved on by dt. Allocates nothing
      // but a clock face's repaint, at most two a frame and only when a time shown changes.
      step(dt) {
        time += dt;
        for (let i = 0; i < N; i++) {
          if (animT[i] < 0) continue;
          const was = animT[i], t = animT[i] = was + dt, pool = figures[i], o = i * 8;
          if (t < GLIDE) {
            const u = t / GLIDE, e = u * u * (3 - 2 * u), up = Math.sin(Math.PI * u);
            const f = pool[glider[i * 2]];
            f.position.x = path[o] + (path[o + 2] - path[o]) * e; f.position.z = path[o + 1] + (path[o + 3] - path[o + 1]) * e;
            f.position.y = TOP + up * (knight[i] ? HOP : LIFT) + rise[i] * (1 - e);
            if (glider[i * 2 + 1] >= 0) { const r = pool[glider[i * 2 + 1]]; r.position.x = path[o + 4] + (path[o + 6] - path[o + 4]) * e; r.position.z = path[o + 5] + (path[o + 7] - path[o + 5]) * e; r.position.y = TOP + up * LIFT * 0.6; }
            if (victim[i] >= 0) { const v = pool[victim[i]], k = Math.max(0, 1 - u * 1.6); v.scale.x = v.scale.y = v.scale.z = k; v.position.y = TOP + (1 - k) * 0.12; if (!k) v.visible = false; }
            continue;
          }
          if (was < GLIDE) { standTarget(i); cue(i, "place"); }
          // No clock to press in an untimed game: the move is over once the piece is down.
          if (clockMs[i * 2] < 0) { pressed[i] = mover[i]; animT[i] = -1; continue; }
          if (!pressed[i] && t >= GLIDE + PRESS * CLICK) { pressed[i] = mover[i]; cue(i, "clock"); }
          if (t >= GLIDE + PRESS) animT[i] = -1;
        }
        let repaints = 0;
        for (let i = 0; i < N; i++) {
          // An untimed game's clock (its times under 0) stands put away.
          const timed = clockMs[i * 2] >= 0;
          if (cases[i].visible !== timed) cases[i].visible = faces[i].visible = buttons[i * 2].visible = buttons[i * 2 + 1].visible = timed;
          if (!timed) continue;
          const run = shownRun(i);
          for (let k = 0; k < 2; k++) {
            const up = run === k + 1 ? 0 : run ? -BUTTON_DROP : -BUTTON_DROP / 2, j = i * 2 + k, d = up - buttonY[j];
            if (d) { buttonY[j] += Math.sign(d) * Math.min(Math.abs(d), BUTTON_SPEED * dt); buttons[j].position.y = CLOCK_BACK + buttonY[j]; }
          }
          if (repaints >= 2) continue;
          if (paintedRun[i] !== run || paintedSec[i * 2] !== secOf(clockMs[i * 2]) || paintedSec[i * 2 + 1] !== secOf(clockMs[i * 2 + 1])) { paintClock(i, run); repaints++; }
        }
        if (beaconAt >= 0) pendants[beaconAt].glow = 1.4 + 0.9 * Math.sin(time * 4);
        for (let j = 0; j < chairAt.length; j++) {
          const d = chairAt[j], goal = chairHold[j] > 0 ? CHAIR_OUT : chairTaken[j] ? CHAIR_SEATED : CHAIR_TUCK;
          if (d === goal) { if (chairHold[j] > 0) chairHold[j] = Math.max(0, chairHold[j] - dt); continue; }
          chairAt[j] = goal > d ? Math.min(goal, d + CHAIR_SPEED * dt) : Math.max(goal, d - CHAIR_SPEED * dt);
          placeChair(j);
        }
      },
      // Where the hip of an Ooga seated on table i's chair k stands as the chair stands now, into `out`.
      hip(i, k, out) { return hipAt(TABLES[i], k, chairAt[i * 2 + k], out); },
      // Where an Ooga stands to sit down or once up, `lx` across and as far out as the chair goes, behind it.
      behind(i, k, lx, out) { return toWorld(TABLES[i], lx, (k ? -1 : 1) * (DEPTH + CHAIR_OUT + 0.9), out); },
      // Table i's board turned so white plays from chair 1 (`on`), or back; and whether it is.
      orient(i, on) { flip[i] = on ? 1 : 0; decks[i].rotation.y = on ? Math.PI : 0; },
      match, matchClocks,
      flipped: i => flip[i],
      reset() { for (let i = 0; i < N; i++) finish(i); },
      // A finished game's `score` (1, 0.5 or 0) for `name` against an opponent rated `against`.
      result(name, score, against = 1200) {
        const previous = currentRating(name);
        const rating = previous ?? 1200;
        const expected = 1 / (1 + 10 ** ((against - rating) / 400));
        const next = Math.round(rating + 32 * (score - expected));
        setRating(name, next);
        return { previous, next };
      },
      // `points` taken off `name`'s rating: a takeback past its grace.
      penalize(name, points) { setRating(name, (currentRating(name) ?? 1200) - points); },
      undoResult(name, award) {
        // Other games in this browser may have changed the rating since this award.
        const current = currentRating(name) ?? 1200;
        const delta = award.next - (award.previous ?? 1200);
        setRating(name, current === award.next ? award.previous : current - delta);
      }
    };
  };
  BL.chessGallery = { TABLES, LIGHTS, NAMES, WHERE, CHAIR, DEPTH, TOP, HALF, piece: pieceOf, GLIDE, PRESS, sitY, seatYaw, toLocal, toWorld, blocks, hands, create };
})();
