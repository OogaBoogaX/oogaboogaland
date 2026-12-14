// Ooga's Gambit's 32 figures and the theatre that plays each move out on the board. Monkeys are pawns, gorillas
// rooks, maned jaguars knights, mitred cavemen bishops, a crowned cave-woman the queen and a crowned caveman with his
// club the king, in bone for white and charcoal for black. A move record from chess-sim.js is copied into a
// queue of at most QUEUE slots and played in order: the mover walks (a knight straight for its square, leaping any piece in its way), strikes its victim, which
// staggers and bursts into chips of its colours, and steps onto the square; a castle's rook walks beside the king; a
// promoted pawn vanishes in a puff and its new piece stands in. The pieces keep their own copy of where everything
// will stand (`at`), so a record is read once, never the board; a queue that overflows snaps every figure there.
// Walkers are held off a piece only where a step would take them deeper in (`blockAt`), so nobody is ever trapped.
// Nothing allocates per frame; a figure is built only when setup or a promotion needs more than the pool holds.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, M = BL.models, CM = BL.chessModels;
  const SIM = BL.chessSim, FLAG = SIM.FLAG;
  const QUEUE = 8, MAX_FIGURES = 64, TAU = Math.PI * 2;
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
  // How big each kind stands, how wide it blocks a walker, and how tall its burst is.
  const SIZE = { 1: 2.0, 2: 1.75, 3: 1.1, 4: 1.2, 5: 1.12, 6: 1.25 };
  const RADIUS = { 1: 0.42, 2: 0.55, 3: 0.45, 4: 0.6, 5: 0.45, 6: 0.5 };
  const HEIGHT = { 1: 1.1, 2: 1.5, 3: 2.1, 4: 1.9, 5: 2.0, 6: 2.4 };
  const STRIKE = 0.9, HIT = 0.45, PROMO = 0.45, STAGGER = 0.4;
  // Forward reach beyond the walking radius, from the posed mesh at the end of the approach.
  const REACH = [0, 0.91, 1.03, 0.31, 1.24, 0.1, 0.62];
  // A knight leaps a piece standing within `CLEAR` of its line (one on the two squares the line crosses), its feet
  // `OVER` above the piece's top.
  const CLEAR = 1.65, OVER = 0.65;
  // In a castle the king and rook pass each other: the king steps KING_BOW toward the board, the rook ROOK_BOW out
  // behind him, both bowing most where they pass (`bk`, the share of the walk), which they take in step.
  const KING_BOW = 0.3, ROOK_BOW = 2.65;
  // A figure's kind as the sound knows it, and its footfalls each stride (four for those on all fours).
  const VOICE = { monkey: 0, jaguar: 1, agent: 2, man: 3 }, FALLS = { monkey: 4, jaguar: 4, agent: 2, man: 2 };
  const IDLE = 0, WALK = 1, ACT = 2;
  const smooth = (t) => t * t * (3 - 2 * t);
  // A figure's drawn heading eases to the one it wants at `TURN` a second; a lion settles onto its haunches or rises
  // at `SIT_RATE`. Sitting, its body tips back `SIT_PITCH`, drops `SIT_DROP` and its hind legs fold (`SEAT_HIND`).
  const TURN = 9, SIT_RATE = 5, SIT_PITCH = 0.5, SIT_DROP = 0.2;
  // Where a seated lion's hock rests: behind its hip and above the floor, and the angle its paw lies at from there.
  const SEAT_HOCK = [0.066, 0.06, 0.05];
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const clamp = BL.math.clamp;
  const wrap = (a) => a - TAU * Math.round(a / TAU);

  // Jointed limbs in place of the rainforest rigs' rigid ones, so the monkeys' knuckles and feet and the lions' hind
  // paws lie flat on the floor however the limb bends. Each limb is a chain of three nodes in rig units (x forward,
  // y up), the first at the rig's own joint and each next at the end of the one before; a station is the rigs' own
  // [x, y, z, half-depth, half-width]. `paint` names how a segment is coloured.
  const MONKEY_ARM = [
    { at: [0, 0, 0], paint: "fur", st: [[0, 0.03, 0, 0.07, 0.065], [0, 0, 0, 0.065, 0.06], [0.025, -0.125, 0, 0.058, 0.053], [0.05, -0.25, 0, 0.05, 0.048]] },
    { at: [0.05, -0.25, 0], paint: "fur", st: [[0, 0.012, 0, 0.05, 0.048], [0.025, -0.11, 0, 0.046, 0.044], [0.05, -0.22, 0, 0.042, 0.04]] },
    { at: [0.05, -0.22, 0], paint: "skin", st: [[-0.03, -0.004, 0, 0.026, 0.032], [-0.005, -0.022, 0, 0.028, 0.045], [0.035, -0.022, 0, 0.028, 0.046], [0.06, -0.02, 0, 0.02, 0.036], [0.07, -0.02, 0, 0.01, 0.02]] }
  ];
  const MONKEY_LEG = [
    { at: [0, 0, 0], paint: "fur", st: [[0, 0.03, 0, 0.08, 0.075], [0, 0, 0, 0.075, 0.07], [0.04, -0.085, 0, 0.062, 0.058], [0.08, -0.17, 0, 0.052, 0.05]] },
    { at: [0.08, -0.17, 0], paint: "fur", st: [[0, 0.012, 0, 0.05, 0.048], [-0.035, -0.09, 0, 0.044, 0.042], [-0.07, -0.19, 0, 0.036, 0.036]] },
    { at: [-0.07, -0.19, 0], paint: "skin", st: [[-0.035, -0.004, 0, 0.026, 0.034], [0, -0.02, 0, 0.022, 0.045], [0.07, -0.02, 0, 0.02, 0.05], [0.11, -0.018, 0, 0.015, 0.045], [0.125, -0.018, 0, 0.008, 0.028]] }
  ];
  // A monkey sits back on its haunches: its slimmer torso (`MONKEY_BODY`, the rig's own stations drawn in) tips up
  // `pitch` about the hip, which sits `hip` off the floor, so its rump is just clear of it; its knees splay out and its
  // feet stand forward and a little out, and its arms come down inside the knees to knuckles on the floor. Each limb
  // is solved once, in 3D, for the turns of its root and middle joint (z, the bend, then x, a roll) that put its middle
  // joint at `mid` (out to its z, and toward its x) and its end at `end` (from the hip; the shoulder's from `SHOULDER`), and its hand or foot
  // turned flat on the floor, pointing `yaw` off straight ahead. The right side mirrors the left.
  const MONKEY_BODY = [[-0.06, 0, 0, 0.09, 0.1], [0.04, 0.05, 0, 0.16, 0.15], [0.16, 0.11, 0, 0.18, 0.18], [0.27, 0.15, 0, 0.17, 0.2], [0.34, 0.16, 0, 0.12, 0.14], [0.37, 0.16, 0, 0.06, 0.07]]
    .map(([x, y, z, ry, rz]) => [x, y, z, ry * 0.72, rz * 0.8]);
  // Where the arms and legs join it: the shoulders a little in from the rig's, the hips down at the rump it sits on.
  const SHOULDER = [0.28, 0.12, 0.13], HIP = [-0.03, -0.04, 0.085];
  // The head sits back over the chest, 0.06 behind the rig's once the torso tips up (at the same height).
  const MONKEY_HEAD = [0.36 - 0.06 * Math.cos(1.15), 0.2 + 0.06 * Math.sin(1.15), 0];
  const SQUAT = (() => {
    const pitch = 1.15, hip = 0.13;
    const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    const app = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const add = (u, v) => u.map((x, i) => x + v[i]);
    const rx = (t) => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
    const ry = (t) => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]];
    const rz = (t) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
    const body = rz(pitch);
    // The nodes' own order: a vector turns by z, then x, then y.
    const turn = (q) => mul(rx(q[1]), rz(q[0]));
    const solve = ([, B, C], from, mid, end, guess, yaw) => {
      const fk = (q) => {
        const A = mul(body, turn([q[0], q[2]])), K = add(from, app(A, B.at)), Bm = mul(A, turn([q[1], q[3]]));
        return { K, E: add(K, app(Bm, C.at)), Bm };
      };
      const res = (q) => { const { K, E } = fk(q); return [E[0] - end[0], E[1] - end[1], E[2] - end[2], K[2] - mid[1], 0.3 * (K[0] - mid[0])]; };
      const q = guess.slice();
      for (let it = 0; it < 60; it++) {
        const r = res(q), J = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0]);
        for (let j = 0; j < 4; j++) { const d = q.slice(); d[j] += 1e-5; const rd = res(d); for (let i = 0; i < 5; i++) J[i][j] = (rd[i] - r[i]) / 1e-5; }
        // Damped least squares: (JᵀJ + λI) dq = -Jᵀr.
        const N = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => J.reduce((s, row) => s + row[i] * row[j], 0) + (i === j ? 1e-4 : 0)));
        const g = [0, 1, 2, 3].map((i) => -J.reduce((s, row, k) => s + row[i] * r[k], 0));
        for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) { const f = N[k][i] / N[i][i]; for (let j = i; j < 4; j++) N[k][j] -= f * N[i][j]; g[k] -= f * g[i]; }
        for (let i = 3; i >= 0; i--) { let s = g[i]; for (let j = i + 1; j < 4; j++) s -= N[i][j] * g[j]; g[i] = s / N[i][i]; }
        for (let i = 0; i < 4; i++) q[i] += g[i];
      }
      // The hand or foot flat on the floor: its own turn undoes the chain's, less the yaw, read back as z, x and y.
      const Bt = fk(q).Bm, inv = [0, 1, 2].map((i) => [0, 1, 2].map((j) => Bt[j][i])), R = mul(inv, ry(yaw));
      const x = Math.asin(-clamp(R[1][2], -1, 1));
      return { a: [wrap(q[0]), wrap(q[2])], b: [wrap(q[1]), wrap(q[3])], c: [Math.atan2(R[1][0], R[1][1]), x, Math.atan2(R[0][2], R[2][2])] };
    };
    const shoulder = app(body, SHOULDER);
    const leg = solve(MONKEY_LEG, app(body, HIP), [0.11, 0.2], [0.17, 0.04 - hip, 0.15], [0.55, -1.2, 0.5, 0], -0.35);
    const arm = solve(MONKEY_ARM, shoulder, [0.14, 0.095], [0.27, 0.045 - hip, 0.065], [-pitch, 0, 0, 0], 0.15);
    return { pitch, drop: 0.4 - hip, leg, arm };
  })();
  // The jaguar's hind leg cut at the stifle and the hock from the rig's own stations.
  const LION_HIND = [
    { at: [0, 0, 0], paint: "thigh", st: [[0, 0.1, 0, 0.14, 0.07], [0, 0, 0, 0.126, 0.047], [-0.006, -0.055, 0, 0.106, 0.045], [-0.033, -0.11, 0, 0.101, 0.044]] },
    { at: [-0.033, -0.11, 0], paint: "shin", st: [[0, 0.01, 0, 0.1, 0.045], [-0.029, -0.055, 0, 0.091, 0.04], [-0.059, -0.11, 0, 0.074, 0.036], [-0.08, -0.165, 0, 0.052, 0.034]] },
    { at: [-0.08, -0.165, 0], paint: "paw", st: [[0, 0.008, 0, 0.05, 0.034], [0.033, -0.055, 0, 0.064, 0.029], [0.054, -0.11, 0, 0.069, 0.041], [0.058, -0.137, 0, 0.06, 0.036]] }
  ];
  const segEnd = (seg) => { const e = seg.st[seg.st.length - 1]; return Math.atan2(e[1], e[0]); };
  // Seated, a lion's hind leg folds as a cat's does: the thigh forward along its flank, the shin back down to the
  // hock on the floor and the paw lying forward from it. Worked out once from the seated body: the angles each
  // joint turns from its rest, by a two-bone solve from the hip to the hock.
  const SEAT_HIND = (() => {
    const T = SIT_PITCH, y0 = 0.58 - SIT_DROP, bx = -0.285, by = -0.168;
    const hx = bx * Math.cos(T) - by * Math.sin(T), hy = y0 + bx * Math.sin(T) + by * Math.cos(T);
    const [A, B, C] = LION_HIND, L1 = Math.hypot(B.at[0], B.at[1]), L2 = Math.hypot(C.at[0], C.at[1]);
    const kx = hx - SEAT_HOCK[0], ky = SEAT_HOCK[1], dx = kx - hx, dy = ky - hy, D = Math.hypot(dx, dy);
    const t1 = Math.atan2(dy, dx) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const t2 = Math.atan2(ky - (hy + L1 * Math.sin(t1)), kx - (hx + L1 * Math.cos(t1))), t3 = SEAT_HOCK[2];
    const a1 = Math.atan2(B.at[1], B.at[0]), a2 = Math.atan2(C.at[1], C.at[0]), a3 = segEnd(C);
    return [wrap(t1 - T - a1), wrap(t2 - t1 - (a2 - a1)), wrap(t3 - t2 - (a3 - a2))];
  })();

  // The cavemen's dress: hair in the side's colour over the kept block head, the side's cloth at the hips, and the
  // crown or mitre over it all (midy-machete's head and crown, the same grid and offsets).
  const HEAD = 0.85, NECK = 0.7;
  const mix = (x, y, z) => ((Math.imul(x + 11, 73856093) ^ Math.imul(y + 29, 19349663) ^ Math.imul(z + 7, 83492791)) >>> 0) % 100;
  const shortHair = (put) => {
    for (let x = -1; x <= 7; x++) for (let z = -1; z <= 5; z++) put(x, 7, z);
    for (let x = -1; x <= 7; x++) for (let y = 3; y <= 6; y++) put(x, y, -1);
    for (const x of [-1, 7]) for (let y = 4; y <= 6; y++) for (let z = 0; z <= 3; z++) put(x, y, z);
  };
  // The king's and queen's heads, drawn at half a block a cell in the block head's own frame (x 0..13 across, y 0..11
  // up, z 0..11 back to the face, which looks along +z) over a block head left empty: the king's long hair, heavy
  // brows drawn down in a glare, a broad nose, a moustache and a thick beard; the queen's curls falling past her
  // shoulders, arched brows, lashes, rosy cheeks and red lips. Their hair is dark on both sides, as royals' is.
  const ROYAL_HAIR = { w: ["#4a2814", "#6b3c1e", "#2e170a"], b: ["#161413", "#2e2a28", "#0a0909"] };
  const ROYAL = M.scopedMap();
  const royalHead = (type, side, u) => {
    const key = `${type}/${side}/${u}`;
    let geo = ROYAL.get(key);
    if (geo) return geo;
    const P = CM.SIDES[side], H = BL.heroBody, hair = ROYAL_HAIR[side];
    const SKIN = 0, SKIN_DK = 1, HAIR = 2, HAIR_LT = 3, WHITE = 4, PUPIL = 5, MOUTH = 6, LIP = 7, CHEEK = 8, BROW = 9, LIP_LT = 10;
    const palette = [P.skin, H.shade(P.skin, 0.8), hair[0], hair[1], "#f6f0e2", "#1a0f08", "#3a1410", "#a82a2a", side === "w" ? "#e8a088" : "#9c7c76", hair[2], "#c84848"];
    const v = M.makeVox(), tone = (x, y, z) => mix(x, y, z) < 34 ? HAIR_LT : HAIR;
    const fill = (x0, x1, y0, y1, z0, z1, c) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const k = typeof c === "function" ? c(x, y, z) : c; if (k !== null) v.set(x, y, z, k); } };
    const both = (x0, x1, y0, y1, z0, z1, c) => { fill(x0, x1, y0, y1, z0, z1, c); fill(13 - x1, 13 - x0, y0, y1, z0, z1, c); };
    fill(0, 13, 0, 11, 0, 11, SKIN);
    if (type === KING) {
      fill(-1, 14, 12, 15, -1, 11, tone); fill(0, 13, 16, 16, 0, 10, tone); fill(0, 13, 12, 13, 12, 12, tone);
      // Long hair down the back and the sides, its ends ragged.
      fill(-1, 14, -6, 11, -2, -1, (x, y, z) => y < -4 && mix(x, y, z) < 40 ? null : tone(x, y, z));
      both(-2, -1, -5, 11, -1, 8, (x, y, z) => y < -3 && mix(x, y, z) < 45 ? null : tone(x, y, z));
      both(0, 1, 2, 9, 8, 11, tone);
      // The glare: brows heavy and drawn down toward the nose, the eyes deep under them.
      both(2, 5, 6, 7, 11, 11, WHITE); both(3, 4, 6, 7, 11, 11, PUPIL); both(4, 4, 7, 7, 11, 11, WHITE); both(2, 5, 5, 5, 11, 11, SKIN_DK);
      both(1, 2, 10, 10, 12, 12, BROW); both(3, 4, 9, 9, 12, 12, BROW); both(5, 6, 8, 8, 12, 12, BROW); both(1, 6, 8, 9, 11, 11, SKIN_DK);
      fill(5, 8, 3, 5, 12, 12, SKIN); fill(6, 7, 6, 8, 12, 12, SKIN); fill(5, 8, 3, 4, 13, 13, SKIN); both(5, 5, 3, 3, 12, 12, SKIN_DK);
      // The beard from the cheeks down over the chin, broad and pointed, the moustache over a dark mouth.
      for (let y = -7; y <= 2; y++) {
        const w = y >= -3 ? 7 : Math.round(7 - (-3 - y) * 1.3), front = y >= -5 ? 13 : 12;
        fill(7 - w, 6 + w, y, y, y < 0 ? 6 : 9, front, (x, yy, z) => y < -5 && mix(x, y, z) < 30 ? null : tone(x, yy, z));
      }
      fill(5, 8, 1, 1, 13, 13, MOUTH);
      fill(2, 11, 2, 3, 13, 14, tone); both(1, 2, 0, 1, 14, 14, tone);
    } else {
      // The queen's chin is narrower than the head over it.
      for (const x of [0, 1, 12, 13]) for (const y of [0, 1]) for (let z = 7; z <= 11; z++) v.del(x, y, z);
      for (const x of [2, 11]) for (let z = 9; z <= 11; z++) v.del(x, 0, z);
      fill(-2, 15, 12, 15, -2, 11, tone); fill(-1, 14, 16, 18, -1, 10, tone);
      // Curls: a full fall of hair past the shoulders, each outer cell now and then standing a cell proud.
      fill(-2, 15, -10, 11, -3, -1, (x, y, z) => y < -8 && mix(x, y, z) < 45 ? null : tone(x, y, z));
      both(-2, -1, -9, 11, -2, 9, (x, y, z) => y < -7 && mix(x, y, z) < 45 ? null : tone(x, y, z));
      for (let y = -8; y <= 15; y++) for (let z = -3; z <= 9; z++) {
        if (mix(-3, y, z) < 22) v.set(-3, y, z, tone(-3, y, z));
        if (mix(16, y, z) < 22) v.set(16, y, z, tone(16, y, z));
      }
      for (let y = -9; y <= 15; y++) for (let x = -2; x <= 15; x++) if (mix(x, y, -4) < 22) v.set(x, y, -4, tone(x, y, -4));
      // Bangs swept to the sides of a parting, over the brow.
      both(0, 5, 11, 11, 11, 12, tone); both(0, 3, 10, 10, 12, 12, tone);
      both(2, 5, 6, 7, 11, 11, WHITE); both(3, 4, 6, 7, 11, 11, HAIR); both(4, 4, 7, 7, 11, 11, WHITE); both(2, 5, 8, 8, 11, 11, PUPIL); both(1, 1, 8, 8, 11, 11, PUPIL);
      both(3, 5, 9, 9, 11, 11, BROW); both(2, 2, 8, 8, 11, 11, BROW);
      fill(6, 7, 3, 5, 12, 12, SKIN); fill(6, 7, 3, 3, 13, 13, SKIN);
      both(1, 3, 3, 4, 11, 11, CHEEK);
      fill(5, 8, 2, 2, 12, 12, LIP); fill(5, 8, 1, 1, 12, 12, LIP_LT); fill(6, 7, 1, 1, 12, 12, LIP);
    }
    geo = M.characterGeometry(M.voxelGeometry(v, { unit: u / 2, palette, origin: { x: -3.5 * u, y: 0, z: -3 * u } }));
    ROYAL.set(key, geo);
    return geo;
  };
  // The king's ermine over his shoulders and a string of teeth round both royals' necks, on the modelled trunk.
  const ERMINE = ["#f2ead8", "#e4d8c0", "#1a1614"];
  const royalBody = (type, slim, u) => {
    const H = BL.heroBody, t = H.trunk(slim), g = M.geometry();
    const top = t.top, neck = top - 1.3;
    if (type === KING) {
      const at = (y, grow, cut) => { const [hx, hz, c, cz] = t.ring(Math.min(y, top)); return [y, hx * grow + 0.4, hz * grow + 0.4, c + cut, 0, cz]; };
      H.loft(g, [at(top - 2.6, 1.02, 0.2), at(top - 1.6, 1.1, 0.3), at(top - 0.4, 1.12, 0.3), at(top + 0.5, 0.62, 0.1)], [ERMINE[0], ERMINE[1], ERMINE[0]], [false, false]);
      // Its black tails, a dark tuft here and there round the fur.
      for (let i = 0; i < 10; i++) {
        const a = (i + 0.5) / 10 * TAU, y = top - 1.6 + (i & 1) * 0.7, [hx, hz, , cz] = t.ring(y);
        const x = Math.cos(a) * (hx * 1.1 + 0.42), z = cz + Math.sin(a) * (hz * 1.1 + 0.42);
        H.loft(g, [[y - 0.35, 0.12, 0.12, 0.04, x, z], [y + 0.12, 0.1, 0.1, 0.03, x, z]], ERMINE[2]);
      }
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.42, y = (type === KING ? top - 2.7 : neck) - Math.abs(i) * -0.12, z = t.face(x, y, 1) + 0.16, long = i === 0 ? 0.85 : 0.6;
      H.loft(g, [[y - long, 0.02, 0.02, 0, x, z], [y - long * 0.4, 0.12, 0.09, 0.03, x, z], [y, 0.1, 0.08, 0.03, x, z]], "#f4efe0");
    }
    return H.scaled(g, u);
  };
  // The bishop's staff: a tall shaft of dark wood through his fist to the floor, bound at the grip, a gold collar and
  // a spearhead of bone. In club units from the grip, along +y.
  const STAFF_HOLD = { x: 0.24, z: 0 };
  const staff = (u) => {
    const H = BL.heroBody, g = M.geometry();
    H.loft(g, [[-8.4, 0.34, 0.34, 0.1], [-8.1, 0.42, 0.42, 0.12], [7.6, 0.42, 0.42, 0.12]], "#6b4423");
    H.loft(g, [[-1.2, 0.47, 0.47, 0.14], [1.2, 0.47, 0.47, 0.14]], "#3a2312");
    H.loft(g, [[7.3, 0.5, 0.5, 0.15], [7.45, 0.66, 0.66, 0.2], [7.9, 0.66, 0.66, 0.2], [8.05, 0.5, 0.5, 0.15]], CM.GOLD[0]);
    H.loft(g, [[8, 0.45, 0.26, 0.12], [8.7, 0.88, 0.36, 0.26], [9.9, 0.7, 0.3, 0.2], [11.3, 0.26, 0.14, 0.08], [12, 0.03, 0.03, 0.01]], ["#efe6cf", "#e2d6b8", "#efe6cf", "#f6efdc"]);
    return M.characterGeometry(H.scaled(g, u));
  };
  const traitsOf = (type, side) => {
    const P = CM.SIDES[side], name = `chess/${P.name.toLowerCase()}-${NAMES[type]}`, queen = type === QUEEN, royal = type !== BISHOP;
    const dress = {
      headgear(k) {
        const u = k.u, crown = side === "w" ? CM.GOLD : CM.SILVER;
        if (royal) {
          S.addChild(k.parts.head, S.createNode({ geometry: royalHead(type, side, u) }));
          S.addChild(k.parts.head, S.createNode({ position: { x: 0, y: (queen ? 0.1 : -0.25) * u, z: 0 }, geometry: CM.crownGeometry(u, crown) }));
          return;
        }
        S.addChild(k.parts.head, S.createNode({ position: { x: 0, y: -u * (HEAD - NECK), z: 0 }, scale: { x: HEAD, y: HEAD, z: HEAD }, geometry: CM.mitreGeometry(u) }));
      }
    };
    if (royal) {
      // The block head is left empty but for a cell inside the drawn one, which stands in its place.
      dress.skull = (k, v) => { v.set(3, 2, 2, k.color(P.skin)); return true; };
      dress.eyes = () => true;
      dress.model = (k, wear) => { const body = wear(); body.torso = M.merge(body.torso, royalBody(type, !!k.traits.slim, k.u)); return body; };
      if (type === KING) dress.club = (k) => ({ default: BL.heroBody.club(k.u * 1.3, ["#7a4a24", "#4e2c12"]) });
    } else {
      dress.crown = (k, v) => { const hair = [k.color(P.hair), k.color(P.mane[1])]; shortHair((x, y, z) => v.set(x, y, z, hair[mix(x, y, z) < 30 ? 1 : 0])); };
      dress.club = (k) => ({ default: staff(k.u), rest: STAFF_HOLD, carry: STAFF_HOLD });
    }
    return {
      ...BL.contributors.traitsFor(name), name, display: `${P.name} ${NAMES[type]}`, skin: P.skin, hair: P.hair, fur: P.cloth,
      height: 1, slim: queen, face: royal ? "none" : "beard", dress, ...(royal ? { bald: true, noBrow: true, noPupils: true } : {})
    };
  };
  const TRAITS = new Map();
  const traits = (type, side) => {
    const key = type * 2 + (side === "w" ? 0 : 1);
    let t = TRAITS.get(key);
    if (!t) TRAITS.set(key, t = traitsOf(type, side));
    return t;
  };
  // A rook's battlements over the gorilla's crest and a tabard in its side's colours.
  const rookGear = M.scopedMap();
  const rookParts = (side) => {
    let g = rookGear.get(side);
    if (g) return g;
    const P = CM.SIDES[side], U = 0.086, v = M.makeVox();
    for (let x = -8; x <= 7; x++) for (let z = -5; z <= 9; z++) {
      const edge = x === -8 || x === 7 || z === -5 || z === 9;
      if (!edge) continue;
      for (let y = 13; y <= 16; y++) v.set(x, y, z, y === 13 ? 1 : 0);
      if (((x + z) & 3) < 2) for (let y = 17; y <= 18; y++) v.set(x, y, z, 0);
    }
    g = {
      crown: M.characterGeometry(M.voxelGeometry(v, { unit: U / 2, palette: [P.light, P.dark], origin: { x: 0, y: 0, z: 0 } })),
      tabard: M.characterGeometry(M.merge(
        block(0, 0.49, 0.34, 0.5, 0.92, 0.035, P.light),
        block(0, 0.49, -0.34, 0.5, 0.92, 0.035, P.light),
        ...[-0.18, 0.18].flatMap(x => [
          block(x, 1.04, 0.34, 0.14, 0.18, 0.035, P.light),
          block(x, 1.04, -0.34, 0.14, 0.18, 0.035, P.light),
          block(x, 1.14, 0, 0.14, 0.02, 0.715, P.light)
        ]))),
      belt: M.characterGeometry(block(0, 0.14, 0, 0.92, 0.10, 0.74, P.dark))
    };
    rookGear.set(side, g);
    return g;
  };
  // The rainforest rigs through the pieces' smooth loft, each coat's mosaic of tones folded into one (`FOLD`: a rig
  // colour to the one it reads as; a jaguar's black spot under the belly to its pale, so the knight is a plain lion).
  const rgb = BL.math.hexToRgb;
  const FUR = rgb("#8e4a1a"), FUR_DK = rgb("#7a3e16"), PEACH = rgb("#f0c090");
  const TAWNY = rgb("#f0a860"), PALE = rgb("#f0c0a8");
  const FOLD = {
    monkey: (c) => c[0] === FUR_DK[0] && c[1] === FUR_DK[1] && c[2] === FUR_DK[2] ? FUR : c,
    jaguar: (c, ny) => { const h = c[0] << 16 | c[1] << 8 | c[2]; return h === 0x0e0a07 ? (ny < -0.4 ? PALE : TAWNY) : h === 0xd8c090 || h === 0x906030 ? TAWNY : c; }
  };
  const rigs = M.scopedMap();
  const smoothRig = (kind) => {
    let rig = rigs.get(kind);
    if (!rig) {
      const fold = FOLD[kind];
      rig = BL.poolModels.beastRigWith(kind, (g, st, sides, paint) => CM.smoothLoft(g, st, sides, (x, y, z, nx, ny, nz) => fold(paint(x, y, z, nx, ny, nz), ny)));
      rigs.set(kind, rig);
    }
    return rig;
  };
  // A capuchin's cap, face mask and ears in the rig's palette, seen against the board from above.
  const EYE = { white: "#f4ecdc", pupil: "#100a06" };
  const block = (x, y, z, w, h, d, color) => M.box({ w, h, d, color, offset: { x, y, z } });
  const monkeyHead = () => {
    const pieces = [
      block(0.095, 0.035, 0, 0.21, 0.196, 0.215, "#8e4a1a"),
      block(0.159, 0.128, 0, 0.112, 0.035, 0.186, "#7a3e16"),
      block(0.2, 0.043, 0, 0.044, 0.113, 0.19, "#784848"),
      block(0.211, -0.018, 0, 0.069, 0.075, 0.145, "#f0c090"),
      block(0.245, 0.008, 0, 0.009, 0.015, 0.04, "#141010")
    ];
    for (const s of [-1, 1]) pieces.push(
      block(0.074, 0.049, s * 0.116, 0.065, 0.076, 0.045, "#8e4a1a"),
      block(0.079, 0.051, s * 0.14, 0.038, 0.046, 0.008, "#f0c090"),
      block(0.222, 0.058, s * 0.054, 0.009, 0.029, 0.03, EYE.white),
      block(0.228, 0.056, s * 0.05, 0.005, 0.025, 0.019, EYE.pupil));
    return M.merge(...pieces);
  };
  // The lion's own head, in the rig's colours so its side's palette takes it: a broad skull, heavy brows over amber
  // eyes, small round ears, a broad pale muzzle with a dark nose and its whisker pads. The jaw is a part of its own
  // (`LION_JAW`, hinged under the muzzle), shut over its fangs but while the lion strikes.
  const LION_JAW = [0.16, -0.068, 0];
  const LION_INK = { w: { nose: "#6e3a2c", eye: "#d89a2a", mouth: "#4a1612" }, b: { nose: "#141110", eye: "#c8a040", mouth: "#2a0e0c" } };
  const lionHead = (side) => {
    const g = { verts: [], faces: [], lines: [] }, ink = LION_INK[side];
    CM.smoothLoft(g, [[-0.03, 0.03, 0, 0.1, 0.1], [0.04, 0.05, 0, 0.13, 0.125], [0.12, 0.05, 0, 0.13, 0.12], [0.18, 0.045, 0, 0.11, 0.1], [0.23, 0.04, 0, 0.07, 0.075], [0.245, 0.035, 0, 0.03, 0.04]], 14, () => TAWNY);
    for (const s of [-1, 1]) {
      CM.blob(g, 0.226, 0.086, s * 0.05, 0.02, 0.014, 0.034, "#906030");
      CM.blob(g, 0.24, 0.062, s * 0.052, 0.011, 0.015, 0.016, ink.eye);
      CM.blob(g, 0.25, 0.062, s * 0.053, 0.004, 0.011, 0.005, EYE.pupil);
      CM.blob(g, 0.115, 0.102, s * 0.118, 0.023, 0.032, 0.031, "#f0a860");
      CM.blob(g, 0.133, 0.102, s * 0.12, 0.009, 0.021, 0.02, "#906030");
      CM.blob(g, 0.255, -0.069, s * 0.022, 0.005, 0.01, 0.005, EYE.white);
    }
    const pale = CM.SIDES[side].jaguar["#f0c0a8"];
    // The forelock turns with the skull. Its broad root sits inside the shoulder mane,
    // and the shorter side locks leave the ears and brows exposed.
    const hair = M.makeVox();
    for (let x = -3; x <= 8; x++) {
      const half = x < 5 ? 4 : x < 7 ? 3 : 2;
      const top = x < 3 ? 8 : x < 6 ? 7 : x < 8 ? 6 : 5;
      for (let z = -half; z < half; z++) {
        const edge = z === -half || z === half - 1;
        for (let y = top - 3; y <= top - edge; y++) hair.set(x, y, z, y === top && x < 6 ? 2 : 0);
      }
    }
    const forelock = M.voxelGeometry(hair, { unit: 0.025, palette: CM.SIDES[side].mane });
    return M.merge(g, forelock, muzzleBlock(0.204, -0.029, 0, 0.154, 0.095, 0.151, pale),
      muzzleBlock(0.262, -0.029, -0.032, 0.071, 0.077, 0.08, pale),
      muzzleBlock(0.262, -0.029, 0.032, 0.071, 0.077, 0.08, pale),
      muzzleBlock(0.282, 0.009, 0, 0.045, 0.033, 0.071, ink.nose));
  };
  const muzzleBlock = (x, y, z, w, h, d, color) => M.bevelBox({ w, h, d, color, offset: { x, y, z } });
  const lionJaw = (side) => M.merge(
    muzzleBlock(0.052, 0.005, 0, 0.158, 0.044, 0.13, CM.SIDES[side].jaguar["#f0c0a8"]),
    block(0.075, 0.027, 0, 0.105, 0.009, 0.093, LION_INK[side].mouth));
  const beastParts = M.scopedMap();
  const beast = (kind, side) => {
    const key = `${kind}/${side}`;
    let parts = beastParts.get(key);
    if (parts) return parts;
    const rig = smoothRig(kind), map = CM.SIDES[side][kind], P = CM.SIDES[side];
    parts = {};
    const head = kind === "monkey" ? monkeyHead() : lionHead(side);
    for (const name in rig) parts[name] = { at: rig[name].at, parent: rig[name].parent, geometry: CM.recolour(name === "head" ? head : rig[name].geometry, map) };
    if (kind === "jaguar") {
      // The tuft at its tail's end in a colour of its own, the jaw on its hinge and the mane round it all.
      CM.blob(parts.tail.geometry, -0.35, -0.585, 0, 0.055, 0.04, 0.04, P.mane[1]);
      parts.jaw = { at: LION_JAW, parent: "head", geometry: M.characterGeometry(CM.recolour(lionJaw(side), map)) };
      parts.mane = { at: rig.head.at, parent: "body", geometry: CM.maneFor(P.mane) };
    }
    if (kind === "monkey") {
      const g = { verts: [], faces: [], lines: [] };
      CM.smoothLoft(g, MONKEY_BODY, 14, () => FUR);
      parts.body.geometry = CM.recolour(g, map);
      parts.armL.at = SHOULDER; parts.armR.at = [SHOULDER[0], SHOULDER[1], -SHOULDER[2]];
      parts.legL.at = HIP; parts.legR.at = [HIP[0], HIP[1], -HIP[2]];
      parts.head.at = MONKEY_HEAD;
    }
    for (const name in rig) parts[name].geometry = M.characterGeometry(parts[name].geometry);
    const PAINT = kind === "monkey" ? { fur: () => FUR, skin: () => PEACH } : { thigh: () => TAWNY, shin: () => TAWNY, paw: (x, y) => y < -0.095 ? PALE : TAWNY };
    const chain = (name, segs) => segs.forEach((seg, i) => {
      const g = { verts: [], faces: [], lines: [] };
      CM.smoothLoft(g, seg.st, 12, PAINT[seg.paint]);
      const own = i ? name + i : name, parent = i ? (i > 1 ? name + (i - 1) : name) : rig[name].parent;
      parts[own] = { at: i ? seg.at : parts[name].at, parent, geometry: M.characterGeometry(CM.recolour(g, map)) };
    });
    if (kind === "monkey") { for (const n of ["armL", "armR"]) chain(n, MONKEY_ARM); for (const n of ["legL", "legR"]) chain(n, MONKEY_LEG); }
    else for (const n of ["legBL", "legBR"]) chain(n, LION_HIND);
    beastParts.set(key, parts);
    return parts;
  };

  // `grabbable(f)` says whether the visitor may pick a figure up by hand (its target's `grab`, read at a press); then
  // `lift`, `hold` and `lower` carry it, HOLD_UP over the board.
  // Let go, it eases down from there over HOLD_EASE s (`drop`), wherever it walks.
  const HOLD_UP = 0.8, HOLD_EASE = 0.3;
  const create = ({ root, fx, groundAt, input = null, sound = null, grabbable = null, onOrder = null, onCapture = null }) => {
    const say = (name, f, strength = 0) => { if (sound) sound(name, VOICE[f.kind], f.x, f.z, f.type === QUEEN ? 1.55 : 1, strength); };
    const group = S.createNode();
    S.addChild(root, group);
    const figures = [], at = new Int16Array(64).fill(-1);
    // The figure the visitor carries by hand, or null.
    let held = null, heldFloor = 0, heldTime = 0, stillTime = 0, trailX = 0, trailZ = 0, swingX = 0, swingZ = 0, glance = 0;
    // Only one hand can carry a figure. Keep the normal pose of its four limb roots and head
    // so a release, a new position or the next animation frame starts with the rig's own pose.
    const joints = new Array(5), beforeHold = new Float64Array(15);
    let posedHand = false, nextGrunt = 0;
    const restoreJoints = () => {
      if (!posedHand) return;
      for (let i = 0; i < joints.length; i++) {
        const r = joints[i].rotation;
        r.x = beforeHold[i * 3]; r.y = beforeHold[i * 3 + 1]; r.z = beforeHold[i * 3 + 2];
      }
      posedHand = false;
    };
    // The queue: each slot a copied record, the figures it moves resolved when it was enqueued.
    const slots = Array.from({ length: QUEUE }, () => ({ mover: -1, from: 0, to: 0, victim: -1, victimSq: -1, rook: -1, rookFrom: -1, rookTo: -1, promo: -1 }));
    let head = 0, count = 0, stage = 0, stageT = 0, stageDur = 0, struck = false, overhead = false, strikeOffset = 0;
    const centre = { x: 0, z: 0 }, seen = { x: 0, z: 0 };

    // A figure: its outer node stands on the board facing +z at rotation 0; `body` is what each kind poses.
    const build = (type, side) => {
      const outer = S.createNode({ visible: false });
      const f = { type, side, kind: "", root: outer, body: null, parts: null, agent: null, man: null, radius: RADIUS[type], height: HEIGHT[type],
        x: 0, z: 0, y: 0, heading: 0, yaw: 0, sit: 1, rest: side === "w" ? Math.PI : 0, square: -1, shown: false, seed: figures.length * 1.37,
        mode: IDLE, sx: 0, sz: 0, ex: 0, ez: 0, bx: 0, bz: 0, bk: 0.5, t: 0, dur: 1, hop: 0, air: -1, speed: 0, phase: 0, act: 0, actT: 0, targetHeight: 0, stagger: 0, bumpTime: 0, drop: 0, beatAt: 6 + (figures.length * 2.3) % 9,
        stroll: false, sy: 0, ey: 0 };
      const scale = SIZE[type];
      if (type === PAWN || type === KNIGHT) {
        const kind = type === PAWN ? "monkey" : "jaguar", rig = beast(kind, side), inner = S.createNode({ rotation: { x: 0, y: -Math.PI / 2, z: 0 }, scale: { x: scale, y: scale, z: scale } }), parts = {};
        for (const name in rig) parts[name] = S.createNode({ position: { x: rig[name].at[0], y: rig[name].at[1], z: rig[name].at[2] }, geometry: rig[name].geometry });
        for (const name in rig) S.addChild(rig[name].parent ? parts[rig[name].parent] : inner, parts[name]);
        S.addChild(outer, inner);
        f.kind = kind; f.body = inner; f.parts = parts; f.bodyY = rig.body.at[1];
      } else if (type === ROOK) {
        const agent = BL.agent.create({ groundAt: () => 0, managed: true, scale });
        agent.poseManaged(1, 0, 0, 0, 0, 0, false, false);
        const gear = rookParts(side);
        S.addChild(agent.parts.head, S.createNode({ geometry: gear.crown }));
        agent.wear.vest(gear.tabard, { gap: 0.022, drape: false, surfaceNormals: true });
        if (agent.wear.fitted) agent.wear.belt({ color: CM.SIDES[side].dark, off: 0.06, h: 0.085, buckle: false });
        else S.addChild(agent.parts.torso, S.createNode({ geometry: gear.belt }));
        S.addChild(outer, agent.root);
        f.kind = "agent"; f.agent = agent; f.body = agent.root; f.parts = agent.parts;
      } else {
        const man = BL.models.caveman(traits(type, side)), body = man.root;
        body.scale.x = body.scale.y = body.scale.z = scale;
        body.position.y *= scale;
        man.parts.gun.visible = false;
        man.parts.club.visible = type !== QUEEN;
        S.addChild(outer, body);
        f.kind = "man"; f.man = man; f.body = body; f.parts = man.parts; f.hipY = body.position.y;
        f.armR = { x: man.parts.armR.rotation.x, z: man.parts.armR.rotation.z };
      }
      S.addChild(group, outer);
      if (input) input.add(pickNode(f), { kind: "chess-piece", piece: f, get grab() { return !!grabbable && grabbable(f); }, pickRay: (ray) => pickRay(f, ray) });
      let nodes = 0;
      const countParts = (node) => {
        nodes++;
        if (node.geometry) S.boundsOf(node.geometry);
        for (const child of node.children) countParts(child);
      };
      countParts(outer);
      if (f.man) { S.boundsOf(f.man.headOpen); S.boundsOf(f.man.headClosed); }
      f.boxes = new Float32Array(nodes * 6);
      figures.push(f);
      return f;
    };
    // The node a figure is picked by: one with geometry, picked by the figure's standing cylinder.
    const pickNode = (f) => f.kind === "agent" ? f.parts.torso : f.kind === "man" ? f.parts.torso : f.parts.body;
    // A figure acting a move out is drawn where it is not yet ordered from, so the square under it takes the tap.
    const pickRay = (f, ray) => {
      if (!f.shown || f.square < 0) return NaN;
      CM.squareCenter(f.square, seen);
      if (Math.abs(f.x - seen.x) > 0.05 || Math.abs(f.z - seen.z) > 0.05) return NaN;
      const ox = ray.ox - f.x, oz = ray.oz - f.z, a = ray.dx * ray.dx + ray.dz * ray.dz, b = ox * ray.dx + oz * ray.dz, c = ox * ox + oz * oz - f.radius * f.radius;
      if (a < 1e-9) return c <= 0 ? Math.max(0, (f.y + f.height - ray.oy) / ray.dy) : NaN;
      const disc = b * b - a * c;
      if (disc < 0) return NaN;
      const t = (-b - Math.sqrt(disc)) / a, y = ray.oy + ray.dy * t;
      if (t >= 0 && y >= f.y && y <= f.y + f.height) return t;
      // Seen from above, the top of the cylinder.
      if (ray.dy < 0) { const tt = (f.y + f.height - ray.oy) / ray.dy, x = ray.ox + ray.dx * tt - f.x, z = ray.oz + ray.dz * tt - f.z; if (tt >= 0 && x * x + z * z <= f.radius * f.radius) return tt; }
      return NaN;
    };
    const free = (type, side) => {
      for (let i = 0; i < figures.length; i++) { const f = figures[i]; if (f.type === type && f.side === side && f.square < 0 && !f.shown) return i; }
      if (figures.length >= MAX_FIGURES) throw new Error("chess pieces: figure pool full");
      build(type, side);
      return figures.length - 1;
    };
    const show = (f, on) => { f.shown = on; f.root.visible = on; };
    const place = (f, square) => {
      if (held === f) held = null;
      f.drop = f.bumpTime = 0;
      f.rest = f.side === "w" ? Math.PI : 0; f.stroll = false;
      CM.squareCenter(square, centre);
      f.x = centre.x; f.z = centre.z; f.heading = f.yaw = f.rest; f.sit = 1; f.mode = IDLE; f.speed = 0; f.hop = 0; f.air = -1; f.act = 0; f.stagger = 0;
      if (f.body && f.kind !== "agent") f.body.position.y = f.kind === "man" ? f.hipY : 0;
      show(f, true);
    };
    const snap = () => {
      count = 0; stage = 0;
      for (const f of figures) { if (f.square >= 0) place(f, f.square); else show(f, false); }
    };

    for (const side of ["w", "b"]) for (const type of [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN]) build(type, side);

    const setup = (state) => {
      count = 0; stage = 0; at.fill(-1); held = null;
      for (const f of figures) { f.square = -1; show(f, false); }
      const board = state.board;
      for (let s = 0; s < 64; s++) {
        const p = board[s];
        if (!p) continue;
        const i = free(p > 0 ? p : -p, p > 0 ? "w" : "b");
        at[s] = i; figures[i].square = s; place(figures[i], s);
      }
    };
    const enqueue = (record) => {
      const m = at[record.from];
      if (m < 0) throw new Error(`chess pieces: no figure on ${SIM.algebraic(record.from)}`);
      const slot = slots[(head + count) % QUEUE];
      slot.mover = m; slot.from = record.from; slot.to = record.to; slot.victim = -1; slot.victimSq = -1; slot.rook = -1; slot.promo = -1;
      if (record.flags & FLAG.CAPTURE) {
        slot.victimSq = record.victim; slot.victim = at[record.victim];
        figures[slot.victim].square = -1; at[record.victim] = -1;
      }
      at[record.from] = -1; at[record.to] = m; figures[m].square = record.to;
      if (record.rookFrom >= 0) {
        const r = at[record.rookFrom];
        slot.rook = r; slot.rookFrom = record.rookFrom; slot.rookTo = record.rookTo;
        at[record.rookFrom] = -1; at[record.rookTo] = r; figures[r].square = record.rookTo;
      }
      if (record.promo) {
        const p = free(record.promo, figures[m].side);
        figures[m].square = -1; at[record.to] = p; figures[p].square = record.to; slot.promo = p;
      }
      // A queue that overflows plays nothing more: every figure goes straight to where it now stands.
      if (count === QUEUE) { snap(); return; }
      if (count++ === 0) begin();
    };

    // ---- the theatre ----
    const walkTo = (f, square, stop, leap, skip) => {
      CM.squareCenter(square, centre);
      let ex = centre.x, ez = centre.z;
      const dx = ex - f.x, dz = ez - f.z, d = Math.hypot(dx, dz) || 1;
      if (stop) { stop = Math.min(d, stop); ex -= dx / d * stop; ez -= dz / d * stop; }
      return walkToPoint(f, ex, ez, leap, skip);
    };
    const walkToPoint = (f, ex, ez, leap, skip) => {
      const dx = ex - f.x, dz = ez - f.z;
      // A figure carried there by hand walks on from where it was let go.
      if (held === f) { held = null; f.drop = HOLD_UP; }
      f.sx = f.x; f.sz = f.z; f.ex = ex; f.ez = ez; f.hop = 0; f.bx = f.bz = 0; f.bk = 0.5;
      // Rise before crossing the occupied squares, then descend over the landing spot.
      if (leap) {
        const vx = ex - f.x, vz = ez - f.z, len2 = vx * vx + vz * vz || 1;
        for (let i = 0; i < figures.length; i++) {
          const o = figures[i];
          if (o === f || o === skip || !o.shown || o === held) continue;
          const t = ((o.x - f.x) * vx + (o.z - f.z) * vz) / len2;
          if (t <= 0 || t >= 1) continue;
          const px = f.x + vx * t - o.x, pz = f.z + vz * t - o.z;
          if (px * px + pz * pz < CLEAR * CLEAR) f.hop = Math.max(f.hop, o.height + OVER);
        }
      }
      // It turns to its way first, then sets off.
      f.heading = Math.atan2(dx, dz);
      f.t = 0; f.dur = clamp(0.9 + Math.hypot(ex - f.x, ez - f.z) * 0.18 + (f.hop ? 0.4 : 0), 1.5, 2.9); f.mode = WALK;
      return f.dur;
    };
    // Off the board and back (the main board's celebration): figure `f` walks to (x, z), whose floor is `y`, rising or
    // falling to it evenly along the way and leaping any figure in its path, and there faces `rest` (null, its own
    // side's way). It stands there until it is walked again or the figures are set up afresh.
    const stroll = (f, x, z, y, rest = null) => {
      if (count || !f.shown || held === f) return 0;
      const dur = walkToPoint(f, x, z, true, null);
      f.stroll = true; f.sy = f.y; f.ey = y;
      f.rest = rest === null ? (f.side === "w" ? Math.PI : 0) : rest;
      return dur;
    };
    const kingOf = side => {
      for (const f of figures) if (f.type === KING && f.side === side && f.shown) return f;
      return null;
    };
    const begin = () => {
      const s = slots[head], f = figures[s.mover];
      struck = false; stageT = 0;
      if (onOrder) onOrder(f.side, s.from, s.to);
      const v = s.victim >= 0 ? figures[s.victim] : null;
      strikeOffset = 0;
      // If the knight must cross a piece to capture, finish the leap over the victim.
      // Stopping short there could put the landing spot inside the intervening piece.
      overhead = false;
      if (v && f.type === KNIGHT) {
        stageDur = walkTo(f, s.to, 0, true, v);
        overhead = f.hop > 0;
        if (overhead) f.hop = Math.max(f.hop, v.height + OVER);
      }
      if (!overhead) stageDur = walkTo(f, v ? s.victimSq : s.to, v ? f.radius + REACH[f.type] + v.radius + REACH[v.type] : 0, f.type === KNIGHT, v);
      if (s.rook >= 0) {
        const r = figures[s.rook];
        walkTo(r, s.rookTo, 0, false);
        // King toward the board's middle rank, the rook away from it, so neither walks through the other.
        const vx = f.ex - f.sx, vz = f.ez - f.sz, len = Math.hypot(vx, vz) || 1;
        let nx = -vz / len, nz = vx / len;
        if (nx * (CM.squareCenter(27, centre).x - f.sx) + nz * (centre.z - f.sz) < 0) { nx = -nx; nz = -nz; }
        f.bx = nx * KING_BOW; f.bz = nz * KING_BOW; r.bx = -nx * ROOK_BOW; r.bz = -nz * ROOK_BOW;
        const ux = vx / len, uz = vz / len, d0 = (r.sx - f.sx) * ux + (r.sz - f.sz) * uz;
        f.bk = r.bk = Math.min(0.85, Math.max(0.15, d0 / (len - ((r.ex - r.sx) * ux + (r.ez - r.sz) * uz))));
        f.dur = r.dur = stageDur = Math.max(f.dur, r.dur) + 0.3;
      }
      stage = 1;
    };
    const finish = () => {
      head = (head + 1) % QUEUE; count--;
      stage = 0;
      if (count) begin();
    };
    const burst = (v) => {
      const set = CM.pixelsFor(v.type, v.side), h = v.height;
      for (let k = 0; k < 28; k++) {
        const a = Math.random() * TAU, r = Math.random() * v.radius, py = v.y + (0.1 + Math.random() * 0.85) * h;
        const ox = Math.cos(a) * r, oz = Math.sin(a) * r, oy = py - v.y - h * 0.5, len = Math.hypot(ox, oy, oz) || 1, speed = (2 + Math.random() * 2.6) * h / 1.3;
        fx.spawnParticle(set[k % set.length], v.x + ox, py, v.z + oz, ox / len * speed, oy / len * speed + 1.4, oz / len * speed, 0.55 + Math.random() * 0.5, 9, 2.6, v.y + 0.04);
      }
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; fx.puff(v.x + Math.cos(a) * 0.3, v.y + 0.15, v.z + Math.sin(a) * 0.3, Math.cos(a) * 0.6, 0.25, Math.sin(a) * 0.6, 0.9); }
    };
    const strike = (f, victim) => {
      f.mode = ACT; f.act = STRIKE; f.actT = 0; f.targetHeight = victim.height;
      say("attack", f);
      if (f.kind === "agent") f.agent.pound();
    };
    const facePoint = (f, x, z) => { f.heading = Math.atan2(x - f.x, z - f.z); };
    const play = (dt) => {
      if (!count) return;
      const s = slots[head], f = figures[s.mover];
      stageT += dt;
      if (stage === 1) {
        // Walking: the castle's rook keeps pace; done when both have arrived.
        if (f.mode === WALK || s.rook >= 0 && figures[s.rook].mode === WALK) return;
        if (s.victim >= 0) {
          const v = figures[s.victim];
          if (!overhead) { facePoint(f, v.x, v.z); facePoint(v, f.x, f.z); }
          strike(f, v); stage = 2; stageT = 0;
        } else if (s.promo >= 0) { stage = 4; stageT = 0; }
        else finish();
      } else if (stage === 2) {
        const v = figures[s.victim];
        if (!struck && stageT >= HIT - STAGGER && v.stagger <= 0) v.stagger = STAGGER;
        if (!struck && stageT >= HIT) {
          struck = true; say("hit", f); say("hurt", v); burst(v); show(v, false);
          if (onCapture) onCapture(v.side);
        }
        if (stageT >= STRIKE) {
          if (overhead) { f.heading = f.rest; say("land", f); finish(); return; }
          f.x = f.root.position.x; f.z = f.root.position.z;
          walkTo(f, s.to, 0, f.type === KNIGHT); stage = 3; stageT = 0;
        }
      } else if (stage === 3) {
        if (f.mode === WALK) return;
        if (s.promo >= 0) { stage = 4; stageT = 0; } else stage = 5;
      } else if (stage === 4) {
        if (stageT >= PROMO) {
          fx.puff(f.x, f.y + 0.3, f.z, 0, 0.4, 0, 1.1); fx.puff(f.x + 0.3, f.y + 0.6, f.z, 0.3, 0.3, 0, 1); fx.puff(f.x - 0.3, f.y + 0.6, f.z, -0.3, 0.3, 0, 1);
          show(f, false);
          say("promote", f);
          place(figures[s.promo], s.to);
          stage = 5;
        }
      }
      if (stage === 5) finish();
    };

    // ---- posing ----
    // A monkey's limb, `k` of the way from standing on all fours to its sitting pose `Q` (`s` 1 on its left, -1 on
    // its right, mirroring the rolls), swung `swing` at its root and bent `bend` at its middle joint, its hand or
    // foot turned back level.
    const limb = (a, b, c, Q, s, k, swing, bend) => {
      a.rotation.z = Q.a[0] * k + swing; a.rotation.x = s * Q.a[1] * k;
      b.rotation.z = Q.b[0] * k + bend; b.rotation.x = s * Q.b[1] * k;
      c.rotation.z = Q.c[0] * k - swing - bend; c.rotation.x = s * Q.c[1] * k; c.rotation.y = s * Q.c[2] * k;
    };
    // A lion's hind leg: its stride, eased into the seated fold as it sits.
    const hind = (a, b, c, swing, bend, sit) => {
      const k = 1 - sit;
      a.rotation.z = swing * k + SEAT_HIND[0] * sit;
      b.rotation.z = bend * k + SEAT_HIND[1] * sit;
      c.rotation.z = -(swing + bend) * 0.5 * k + SEAT_HIND[2] * sit;
    };
    const poseBeast = (f, dt, elapsed) => {
      const P = f.parts, monkey = f.kind === "monkey", moving = f.mode === WALK, air = moving ? f.air : -1;
      const sw = moving && air < 0 ? 0.55 : 0, ph = f.phase, act = f.mode === ACT ? f.actT / STRIKE : -1;
      const stride = Math.sin(TAU * ph), cross = Math.cos(TAU * ph);
      let lift = 0, front = 0, pitch = 0;
      // In a leap the lion stretches out, forelegs reaching ahead and hind legs back, nose up as it rises and down as it lands.
      if (air >= 0) { const k = Math.sin(Math.PI * air); front = 0.8 * k; pitch = 0.35 * Math.cos(Math.PI * air); }
      if (act >= 0) {
        const k = Math.sin(Math.PI * act);
        if (monkey) { lift = k * 0.1 * f.targetHeight; front = k * (0.2 + 0.43 * f.targetHeight); }
        else { pitch = -0.5 * Math.sin(TAU * act) * (1 - act); front = 0.9 * k; }
      }

      if (monkey) {
        const flail = act >= 0 ? Math.sin(elapsed * 24) * 0.15 * Math.sin(Math.PI * act) : 0;
        // Sitting (`sit` 1) it is the squat; walking it is up on all fours, the rig's own stance.
        const k = f.sit, T = SQUAT.pitch * k, A = SQUAT.arm, L = SQUAT.leg;
        limb(P.armL, P.armL1, P.armL2, A, 1, k, front + sw * cross + flail, -sw * 0.5 * Math.max(0, -stride));
        limb(P.armR, P.armR1, P.armR2, A, -1, k, front - sw * cross - flail, -sw * 0.5 * Math.max(0, stride));
        limb(P.legL, P.legL1, P.legL2, L, 1, k, sw * stride, -sw * 0.9 * Math.max(0, cross));
        limb(P.legR, P.legR1, P.legR2, L, -1, k, -sw * stride, -sw * 0.9 * Math.max(0, -cross));
        P.tail.rotation.z = (0.6 - SQUAT.pitch) * k + Math.sin(elapsed * 0.9 + f.seed) * 0.15;
        P.body.rotation.z = T;
        P.body.position.y = f.bodyY - SQUAT.drop * k - HIP[1] * (1 - k) + (moving ? Math.abs(stride) * 0.012 : Math.sin(elapsed * 1.7 + f.seed) * 0.004) + lift / SIZE[PAWN];
        P.head.rotation.z = -T;
        P.head.rotation.y = moving ? 0 : Math.sin(elapsed * 0.6 + f.seed) * 0.35;
      } else {
        // Seated, the forelegs stand straight under the raised chest and the hind legs lie folded along the ground.
        const sit = f.sit, tip = SIT_PITCH * sit;
        P.legFL.rotation.z = front + sw * cross - tip;
        P.legFR.rotation.z = front - sw * cross - tip;
        const tuck = air >= 0 ? 0.6 * Math.sin(Math.PI * air) : 0;
        hind(P.legBL, P.legBL1, P.legBL2, sw * stride - tuck, -sw * 0.7 * Math.max(0, cross), sit);
        hind(P.legBR, P.legBR1, P.legBR2, -sw * stride - tuck, -sw * 0.7 * Math.max(0, -cross), sit);
        P.body.rotation.z = pitch + tip;
        P.body.position.y = f.bodyY - SIT_DROP * sit + (moving ? Math.abs(stride) * 0.015 : Math.sin(elapsed * 1.6 + f.seed) * 0.004);
        P.head.rotation.z = -tip * 0.7;
        P.tail.rotation.y = Math.sin(elapsed * 1.2 + f.seed) * 0.35;
        P.head.rotation.y = moving ? 0 : Math.sin(elapsed * 0.5 + f.seed) * 0.3;
        // The jaw stays shut but for the strike, when it gapes wide on the roar and snaps down on the victim.
        P.jaw.rotation.z = act >= 0 ? -0.6 * Math.sin(Math.PI * Math.min(1, act * 1.6)) : 0;
      }
    };
    const poseMan = (f, dt, elapsed) => {
      const P = f.parts, moving = f.mode === WALK, sw = moving ? 0.55 : 0, s = Math.sin(TAU * f.phase);
      P.legL.rotation.x = sw * s; P.legR.rotation.x = -sw * s;
      P.armL.rotation.x = -sw * 0.7 * s;
      let armR = sw * 0.7 * s;
      if (f.mode === ACT) {
        // The club: raised high, then brought down hard; the king lifts it over his head with both shoulders.
        const t = f.actT, wind = f.type === KING ? -2.9 : -2.3;
        const contact = -0.5 - 0.35 * f.targetHeight, ready = HIT * 0.52;
        if (t < ready) armR = wind * smooth(t / ready);
        else if (t < HIT) armR = wind + (contact - wind) * smooth((t - ready) / (HIT - ready));
        else armR = contact * (1 - smooth((t - HIT) / (STRIKE - HIT)));
        if (f.type === KING) P.armL.rotation.x = armR * 0.8;
      }
      P.armR.rotation.x = f.armR.x + armR;
      f.body.position.y = f.hipY + (moving ? Math.abs(s) * 0.03 : Math.sin(elapsed * 1.4 + f.seed) * 0.006);
      P.head.rotation.y = moving ? 0 : Math.sin(elapsed * 0.45 + f.seed) * 0.25;
    };
    const poseHeld = (f, dt) => {
      const animal = f.kind === "monkey" || f.kind === "jaguar";
      const yaw = f.yaw + (animal ? -Math.PI / 2 : 0), c = Math.cos(yaw), s = Math.sin(yaw);
      // The suspended limbs follow a point trailing the hand in board space. Turn its offset
      // into joint space: rotating a downward limb about z sends its end toward +x, about x toward -z.
      const dx = trailX - f.x, dz = trailZ - f.z, follow = ease(8, dt), respond = ease(18, dt);
      swingZ += (clamp((c * dx - s * dz) * 0.7, -0.8, 0.8) - swingZ) * respond;
      swingX += (clamp(-(s * dx + c * dz) * 0.7, -0.8, 0.8) - swingX) * respond;
      trailX -= dx * follow; trailZ -= dz * follow;
      heldTime += dt; stillTime += dt;
      const settle = smooth(Math.min(1, heldTime / 0.22));
      // Each animal has a quiet interval between short bouts of twisting and kicking.
      const monkey = f.kind === "monkey", cycle = monkey ? 2.7 : 3.8;
      const beat = (heldTime + f.seed % (cycle * 0.5)) % cycle;
      const burst = animal && beat < 0.85 ? Math.sin(Math.PI * beat / 0.85) ** 2 : 0;
      const kick = burst * Math.sin(beat * (monkey ? 22 : 15));
      for (let i = 0; i < joints.length; i++) {
        const r = joints[i].rotation;
        beforeHold[i * 3] = r.x; beforeHold[i * 3 + 1] = r.y; beforeHold[i * 3 + 2] = r.z;
      }
      posedHand = true;
      for (let i = 0; i < 4; i++) {
        const r = joints[i].rotation, arm = i < 2, side = i % 2 ? -1 : 1;
        const reach = arm ? 0.8 : 1;
        r.x += settle * (swingX * reach + (animal ? side * (0.08 + 0.22 * kick) : arm ? 0.10 : -0.12));
        r.z += settle * (swingZ * reach + (animal ? (arm ? 1 : -1) * side * kick * 0.6 : side * (arm ? 0.14 : 0.06)));
      }
      // Face forward during a drag, then turn the head to inspect either side after a pause.
      const look = stillTime > 0.75 ? Math.sin((stillTime - 0.75) * 1.8 + f.seed) * 0.65 : 0;
      glance += (look - glance) * ease(4, dt);
      const head = joints[4].rotation;
      head.y = glance + 0.18 * kick;
      // The animals face +x in their rigs, the people and gorilla +z.
      if (animal) head.z -= 0.75;
      else head.x += 0.75;
    };
    // Part boxes in strike coordinates (forward, sideways, up). A staff can pass above a
    // pawn, so only parts sharing height and width limit the step into contact.
    const projectParts = (node, dx, dz, out, n) => {
      if (node.geometry && node.geometry.verts.length) {
        const b = S.boundsOf(node.geometry), m = node.world;
        for (let axis = 0; axis < 3; axis++) {
          const x = axis === 0 ? dx : axis === 1 ? -dz : 0;
          const y = axis === 2 ? 1 : 0, z = axis === 0 ? dz : axis === 1 ? dx : 0;
          let lo = m[12] * x + m[13] * y + m[14] * z, hi = lo;
          for (let i = 0; i < 3; i++) {
            const a = m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z;
            lo += a * (a > 0 ? b.min[i] : b.max[i]); hi += a * (a > 0 ? b.max[i] : b.min[i]);
          }
          out[n++] = lo; out[n++] = hi;
        }
      }
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child.visible) n = projectParts(child, dx, dz, out, n);
      }
      return n;
    };
    const spaceCapture = () => {
      const s = slots[head];
      if (s.victim < 0 || stage > 2) return;
      const f = figures[s.mover], v = figures[s.victim];
      const x = v.x - f.x, z = v.z - f.z, d = Math.hypot(x, z);
      if (d > 5 || !d && !overhead) return;
      const dx = d ? x / d : 0, dz = d ? z / d : 1;
      if (v.shown) {
        S.updateWorld(f.root); S.updateWorld(v.root);
        const a = f.boxes, b = v.boxes;
        const an = projectParts(f.root, dx, dz, a, 0), bn = projectParts(v.root, dx, dz, b, 0);
        let gap = Infinity;
        for (let i = 0; i < an; i += 6) for (let j = 0; j < bn; j += 6) {
          if (a[i + 2] > b[j + 3] || b[j + 2] > a[i + 3]) continue;
          if (overhead) {
            if (a[i] <= b[j + 1] && b[j] <= a[i + 1]) gap = Math.min(gap, a[i + 4] - b[j + 5]);
          } else if (a[i + 4] <= b[j + 5] && b[j + 4] <= a[i + 5]) gap = Math.min(gap, b[j] - a[i + 1]);
        }
        if (!Number.isFinite(gap)) gap = 0;
        // Stop on the near side throughout the approach. Close the remaining space on the beat.
        const reach = stage === 2 ? smooth(Math.min(1, stageT / (HIT - 0.035))) : 0;
        if (overhead && d < 0.02) gap -= 0.25 * (1 - reach);
        strikeOffset = gap < 0 ? gap : gap * reach;
      }
      if (overhead) {
        const settle = struck ? 1 - smooth(clamp((stageT - HIT) / (STRIKE - HIT), 0, 1)) : 1;
        f.root.position.y -= strikeOffset * settle;
      } else {
        f.root.position.x += dx * strikeOffset; f.root.position.z += dz * strikeOffset;
      }
    };
    const update = (dt, elapsed) => {
      restoreJoints();
      play(dt);
      for (let i = 0; i < figures.length; i++) {
        const f = figures[i];
        if (!f.shown) continue;
        f.bumpTime = Math.max(0, f.bumpTime - dt);
        let turn = f.heading - f.yaw;
        turn -= TAU * Math.round(turn / TAU);
        // A walk waits on its first step until the figure faces its way and a seated lion is up.
        if (f.mode === WALK && (f.t > 0 || Math.abs(turn) < 0.3 && (f.kind !== "jaguar" && f.kind !== "monkey" || f.sit < 0.25))) {
          f.t += dt;
          const u = Math.min(1, f.t / f.dur), k = f.hop ? smooth(clamp((u - 0.2) / 0.6, 0, 1)) : smooth(u), bow = smooth(k < f.bk ? k / f.bk : (1 - k) / (1 - f.bk));
          const x = f.sx + (f.ex - f.sx) * k + f.bx * bow, z = f.sz + (f.ez - f.sz) * k + f.bz * bow;
          const dx = x - f.x, dz = z - f.z, step = Math.hypot(dx, dz);
          if (step > 1e-4) f.heading = Math.atan2(dx, dz);
          f.speed = dt > 0 ? step / dt : 0;
          const was = f.air;
          f.air = f.hop && u > 0 && u < 1 ? u : -1;
          if (was < 0 && f.air >= 0) say("leap", f);
          else if (was >= 0 && f.air < 0 && !overhead) say("land", f);
          if (f.air < 0) {
            const n = FALLS[f.kind], before = Math.floor(f.phase * n);
            f.phase = (f.phase + step / (f.type === PAWN ? 1.1 : 1.4)) % 1;
            if (Math.floor(f.phase * n) !== before) say("step", f);
          }
          f.x = x; f.z = z;
          f.y = (f.stroll ? f.sy + (f.ey - f.sy) * k : groundAt(x, z)) + (f.air >= 0 ? smooth(Math.min(1, u / 0.24, (1 - u) / 0.24)) * f.hop : 0);
          if (u >= 1) { f.mode = IDLE; f.speed = 0; if (!overhead || f.stroll) f.heading = f.rest; f.y = f.stroll ? f.ey : groundAt(x, z); f.hop = 0; f.air = -1; }
        } else {
          f.y = held === f ? heldFloor + HOLD_UP : f.stroll ? f.ey : groundAt(f.x, f.z);
          if (f.mode === ACT && (f.actT += dt) >= f.act) { f.mode = IDLE; f.act = 0; }
        }
        if (f.drop > 0) { f.drop = Math.max(0, f.drop - dt * HOLD_UP / HOLD_EASE); f.y += f.drop; }
        turn = f.heading - f.yaw;
        turn -= TAU * Math.round(turn / TAU);
        f.yaw += turn * ease(TURN, dt);
        // A lion rises for anything but resting; a monkey drops onto all fours only to walk, and sits up to fight.
        if (f.kind === "jaguar") f.sit += ((held !== f && f.mode === IDLE && f.stagger <= 0 ? 1 : 0) - f.sit) * ease(SIT_RATE, dt);
        else if (f.kind === "monkey") f.sit += ((held === f || f.mode === WALK ? 0 : 1) - f.sit) * ease(SIT_RATE, dt);
        let wobble = 0;
        if (f.stagger > 0) { f.stagger = Math.max(0, f.stagger - dt); wobble = Math.sin(f.stagger * 38) * 0.22; }
        const r = f.root;
        r.position.x = f.x; r.position.y = f.y; r.position.z = f.z;
        r.rotation.y = f.yaw; r.rotation.z = wobble;
        if (f.kind === "agent") {
          if (held !== f && f.mode === IDLE && !count && elapsed >= f.beatAt) { f.agent.beat(); f.beatAt = elapsed + 9 + (f.seed * 7) % 8; }
          f.agent.poseManaged(dt, 0, 0, 0, 0, f.mode === WALK ? Math.min(f.speed, 2.4) : 0, false, false);
        } else if (f.kind === "man") poseMan(f, dt, elapsed);
        else poseBeast(f, dt, elapsed);
        if (held === f) poseHeld(f, dt);
      }
      if (count) spaceCapture();
    };

    // True when a walker's step from (ax, az) to (bx, bz) would take it deeper into a standing piece: a step that
    // leaves a piece's reach as deep or shallower is always allowed, so a piece walking onto someone never traps them.
    const provoke = f => say("hurt", f);
    const blockAt = (ax, az, bx, bz, r, feet, height, bump = false) => {
      const vx = bx - ax, vz = bz - az, dd = vx * vx + vz * vz;
      for (let i = 0; i < figures.length; i++) {
        const f = figures[i];
        if (!f.shown || f === held || feet >= f.y + f.height || feet + height <= f.y) continue;
        const R = f.radius + r, d0 = (ax - f.x) ** 2 + (az - f.z) ** 2, d1 = (bx - f.x) ** 2 + (bz - f.z) ** 2;
        if (d1 > d0) continue;
        const k = dd ? clamp(((f.x - ax) * vx + (f.z - az) * vz) / dd, 0, 1) : 0;
        if ((ax + k * vx - f.x) ** 2 + (az + k * vz - f.z) ** 2 < R * R) {
          // Sliding tests both axes, and a held movement key keeps testing every frame.
          // Let one approach sound once, rearming after the visitor stops pushing.
          if (bump && dd > 0) {
            if (!f.bumpTime) provoke(f);
            f.bumpTime = 0.22;
          }
          return true;
        }
      }
      return false;
    };
    const pieceAt = (square) => at[square] >= 0 ? figures[at[square]] : null;
    // The visitor's hand on a figure: `lift` takes the one standing on `square` (none walking), `hold` carries it over
    // the world point (x, z), kept over the board, and `lower` stands it back on its square.
    let back = null, backX = 0, backY = 0, backZ = 0;
    const grip = new Float64Array(3);
    const lift = (square) => {
      const f = pieceAt(square);
      if (!f || !f.shown || f.mode === WALK) return false;
      restoreJoints();
      const p = f.parts, lion = f.kind === "jaguar";
      joints[0] = lion ? p.legFL : p.armL; joints[1] = lion ? p.legFR : p.armR;
      joints[2] = lion ? p.legBL : p.legL; joints[3] = lion ? p.legBR : p.legR;
      joints[4] = p.head;
      if (lion || f.kind === "monkey") {
        back = p.body; backX = lion ? 0.232 : 0.24; backY = lion ? 0.181 : 0.26; backZ = 0;
      } else {
        back = f.agent ? f.agent.drawn("torso") : p.torso;
        const mesh = f.agent?.body?.rig.chestGeo || back.geometry;
        const b = S.boundsOf(mesh);
        backX = b.center[0]; backY = b.min[1] + 0.78 * (b.max[1] - b.min[1]); backZ = b.min[2];
      }
      held = f; heldFloor = groundAt(f.x, f.z); trailX = f.x; trailZ = f.z;
      heldTime = stillTime = swingX = swingZ = glance = 0;
      nextGrunt = 1.3;
      f.drop = 0;
      say("lift", f);
      return true;
    };
    const hold = (x, z) => {
      if (!held) return;
      stillTime = 0;
      const edge = 4 * CM.SQUARE;
      held.x = clamp(x, -edge, edge); held.z = clamp(z, -edge, edge);
    };
    // Put the posed upper back on the pointer ray. The square beneath the figure's feet
    // is both the preview and the move requested on release, including in a tilted view.
    const carry = (ray, moved, strength = 0) => {
      const f = held;
      if (!f) return -1;
      if (moved) stillTime = 0;
      S.updateWorld(f.root);
      BL.math.mat4.transformPoint(grip, back.world, backX, backY, backZ);
      const p = f.root.position, liftY = heldFloor + HOLD_UP;
      const y = liftY + grip[1] - p.y;
      const t = (y - ray.oy) / ray.dy;
      // A ray along or above the carrying plane still holds the back under the cursor.
      // Keep it at the board's depth there, with no destination outside the playable plane.
      CM.squareCenter(f.square, centre);
      const depth = (centre.x - ray.ox) * ray.dx + (y - ray.oy) * ray.dy + (centre.z - ray.oz) * ray.dz;
      const onPlane = t > 0.2 && Math.abs(t - depth) <= CM.BOARD_HALF * 3;
      const reach = onPlane ? t : Math.max(0.21, depth);
      f.x = p.x + (ray.ox + reach * ray.dx - grip[0]);
      f.z = p.z + (ray.oz + reach * ray.dz - grip[2]);
      f.y = onPlane ? liftY : p.y + (ray.oy + reach * ray.dy - grip[1]);
      p.x = f.x; p.y = f.y; p.z = f.z;
      if (moved && (strength > 0 || heldTime >= nextGrunt)) {
        say("drag", f, strength);
        nextGrunt = heldTime + 1.3 + Math.random() * 0.7;
      }
      return onPlane ? CM.squareAt(f.x, f.z) : -1;
    };
    const lower = () => {
      if (!held) return;
      const f = held;
      held = null;
      f.drop = HOLD_UP;
      if (f.square < 0) return;
      CM.squareCenter(f.square, centre);
      f.x = centre.x; f.z = centre.z;
    };
    const busy = () => count > 0;
    const liveGeometry = (set) => {
      for (const f of figures) {
        if (f.agent) f.agent.liveGeometry(set);
        else if (f.man) set.add(f.man.headOpen).add(f.man.headClosed);
      }
    };
    const stats = () => {
      let shown = 0;
      for (const f of figures) if (f.shown) shown++;
      return { figures: figures.length, shown, queued: count };
    };
    const dispose = () => {
      for (const f of figures) {
        if (input) input.remove(pickNode(f));
        if (f.agent) f.agent.dispose();
      }
      S.removeChild(root, group);
      figures.length = 0;
    };
    return { setup, enqueue, update, pieceAt, blockAt, provoke, busy, lift, hold, carry, lower, stroll, kingOf, walking: f => f.mode === WALK,
      get holding() { return !!held; }, get heldPiece() { return held; }, liveGeometry, stats, dispose, figures, QUEUE };
  };

  BL.chessPieces = { create, QUEUE };
})();
