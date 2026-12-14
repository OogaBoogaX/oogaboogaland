// Caveman chess: the casual CPU. Material and piece-square tables, alpha-beta to `maxDepth` plies with a capture
// search past it, over the game's own make/unmake. The search is a machine of fixed per-ply arrays rather than
// recursion, so `step(budgetMs)` runs it for about that long and stops wherever it is: between steps the board is put
// back where it started (the clocks and anything reading the game see the real position), and the next step plays
// the path back on. How the search is sliced never changes what it finds. Moves within EPS of the best are equals,
// one picked by mulberry32(seed); a mate is never traded for a slower one. Nothing allocates after `create`.
// `slack` (centipawns) makes a weaker player: every root move within it of the best keeps an exact score, and the one
// played is the best after each is given a random handicap of up to `slack` (seeded as ever), so it misses the best
// move more often the more it gives away, and never anything worse than `slack` behind it, nor a mate.
// Once done it also says what it found for a coach: `best` (the top-scoring root move, whatever was played) and
// `rate(from, to, promo)` (a root move's score and the top's, in centipawns for the side to move; a move more than
// `slack` behind the top scores at most that far behind, and null for a move it did not search). With `queenOnly`,
// for a player who can promote to a queen alone, `best` and the top are the best of the moves that player can make.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const S = BL.chessSim;

  const VALUE = [0, 100, 320, 330, 500, 900, 0];
  const INF = 1e9, MATE = 1e6, MATE_BOUND = MATE - 1000, EPS = 10, QDEPTH = 6;
  // Piece-square tables from white's side, a8 first: pawn, knight, bishop, rook, queen, king, then the king's endgame.
  const PST = new Int16Array(8 * 64);
  PST.set([
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0
  ], 64);
  PST.set([
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50
  ], 128);
  PST.set([
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20
  ], 192);
  PST.set([
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0
  ], 256);
  PST.set([
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20
  ], 320);
  PST.set([
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20
  ], 384);
  PST.set([
    -50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50
  ], 448);
  // Under this much material besides kings and pawns, the kings come out to the middle.
  const ENDGAME = 1300;
  const PROMO = "  nbrq";

  const mulberry32 = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const clock = () => performance.now();
  const DESCEND = 0, PICK = 1, ASCEND = 2;

  const create = ({ game, seed, maxDepth = 3, slack = 0, queenOnly = false }) => {
    if (!(maxDepth >= 1)) throw new Error("chess cpu: maxDepth must be at least 1");
    if (!(slack >= 0)) throw new Error("chess cpu: slack must not be negative");
    const band = Math.max(EPS, slack);
    const M = S.MAX_MOVES, plies = maxDepth + QDEPTH + 1;
    const moves = new Int32Array(plies * M), order = new Int32Array(plies * M), lists = [], ranks = [];
    for (let p = 0; p < plies; p++) { lists.push(moves.subarray(p * M, p * M + M)); ranks.push(order.subarray(p * M, p * M + M)); }
    const count = new Int32Array(plies), next = new Int32Array(plies), alpha = new Int32Array(plies), beta = new Int32Array(plies);
    const best = new Int32Array(plies), depth = new Int32Array(plies), made = new Int32Array(plies), rootScore = new Int32Array(M);
    const st = game.state(), board = st.board, rootSign = st.turn === "w" ? 1 : -1, key = st.hash, moveCount = st.moveCount;
    const rng = mulberry32(seed);
    let ply = 0, mode = DESCEND, ret = 0, done = false, dead = !!st.result, choice = null, best0 = null, topScore = 0;
    depth[0] = maxDepth; alpha[0] = -INF; beta[0] = INF;

    // The position's worth to the side `sign`.
    const evaluate = (sign) => {
      let score = 0, heavy = 0, wk = 0, bk = 0;
      for (let s = 0; s < 64; s++) {
        const p = board[s];
        if (!p) continue;
        if (p === S.KING) { wk = s; continue; }
        if (p === -S.KING) { bk = s; continue; }
        const t = p > 0 ? p : -p, row = p > 0 ? 7 - (s >> 3) : s >> 3;
        if (t !== S.PAWN) heavy += VALUE[t];
        const v = VALUE[t] + PST[t * 64 + row * 8 + (s & 7)];
        score += p > 0 ? v : -v;
      }
      const table = heavy <= ENDGAME ? 448 : 384;
      score += PST[table + (7 - (wk >> 3)) * 8 + (wk & 7)] - PST[table + (bk >> 3) * 8 + (bk & 7)];
      return score * sign;
    };
    // Sets node `p` up: true with its moves listed and ranked, or false with its value in `ret`.
    const open = (p) => {
      const list = lists[p], rank = ranks[p], sign = p & 1 ? -rootSign : rootSign;
      let n = game.allMoves(list);
      // Mate and stalemate are seen at every depth, the capture search's included.
      const checked = game.inCheck();
      if (!n) { ret = checked ? -(MATE - p) : 0; return false; }
      if (game.drawKind()) { ret = 0; return false; }
      if (depth[p] > 0 || checked) {
        // Past the depth, a side in check searches every way out rather than standing pat.
        if (p >= plies - 1) { ret = evaluate(sign); return false; }
        best[p] = -INF;
      } else {
        const stand = evaluate(sign);
        if (p >= plies - 1 || stand >= beta[p]) { ret = stand; return false; }
        best[p] = stand;
        if (stand > alpha[p]) alpha[p] = stand;
        const all = n;
        n = 0;
        for (let i = 0; i < all; i++) if (S.moveFlags(list[i]) & (S.FLAG.CAPTURE | S.FLAG.PROMO)) list[n++] = list[i];
        if (!n) { ret = stand; return false; }
      }
      for (let i = 0; i < n; i++) {
        const m = list[i], f = S.moveFlags(m);
        let r = 0;
        if (f & S.FLAG.CAPTURE) {
          const victim = f & S.FLAG.EP ? S.PAWN : Math.abs(board[S.moveTo(m)]);
          r = 100000 + VALUE[victim] * 10 - VALUE[Math.abs(board[S.moveFrom(m)])] / 10;
        }
        if (f & S.FLAG.PROMO) r += 90000 + VALUE[S.movePromo(m)];
        rank[i] = r;
      }
      count[p] = n; next[p] = 0;
      return true;
    };
    // The best-ranked move not yet searched at `p`, moved into place in its list.
    const pick = (p) => {
      const list = lists[p], rank = ranks[p], i0 = next[p];
      let at = i0;
      for (let i = i0 + 1; i < count[p]; i++) if (rank[i] > rank[at]) at = i;
      const m = list[at], r = rank[at];
      list[at] = list[i0]; rank[at] = rank[i0]; list[i0] = m; rank[i0] = r;
      next[p] = i0 + 1;
      return m;
    };
    const margin = (score) => Math.abs(score) >= MATE_BOUND ? 0 : band;
    // A root move the coach's player can make: every move but a promotion to less than a queen, with `queenOnly`.
    const playable = (m) => !queenOnly || !S.movePromo(m) || PROMO[S.movePromo(m)] === "q";
    const finish = () => {
      const n = count[0], list = lists[0];
      let top = -INF, k = 0;
      for (let i = 0; i < n; i++) if (rootScore[i] > top) top = rootScore[i];
      const spread = margin(top), floor = top - spread;
      for (let i = 0; i < n; i++) if (rootScore[i] >= floor) k++;
      let m = 0;
      if (spread > EPS) {
        // A weaker player: the best after a random handicap each.
        let pickScore = -INF;
        for (let i = 0; i < n; i++) if (rootScore[i] >= floor) { const v = rootScore[i] - rng() * spread; if (v > pickScore) { pickScore = v; m = list[i]; } }
      } else {
        let r = Math.floor(rng() * k);
        for (let i = 0; i < n; i++) if (rootScore[i] >= floor && r-- === 0) { m = list[i]; break; }
      }
      const promo = S.movePromo(m);
      choice = { from: S.moveFrom(m), to: S.moveTo(m), promo: promo ? PROMO[promo] : undefined };
      let shown = -INF;
      for (let i = 0; i < n; i++) if (playable(list[i]) && rootScore[i] > shown) shown = rootScore[i];
      for (let i = 0; i < n; i++) if (playable(list[i]) && rootScore[i] === shown) { const b = list[i], bp = S.movePromo(b); best0 = { from: S.moveFrom(b), to: S.moveTo(b), promo: bp ? PROMO[bp] : undefined }; break; }
      topScore = shown;
      done = true;
    };

    const step = (budgetMs) => {
      if (done) return choice;
      if (dead) return null;
      const now = game.state();
      if (now.result || now.hash !== key || now.moveCount !== moveCount) { dead = true; return null; }
      for (let p = 0; p < ply; p++) game.make(made[p]);
      const stop = clock() + budgetMs;
      for (let n = 1; ; n++) {
        if (mode === DESCEND) {
          if (open(ply)) mode = PICK;
          else if (ply === 0) { dead = true; break; }
          else mode = ASCEND;
        } else if (mode === PICK) {
          if (next[ply] >= count[ply]) {
            if (ply === 0) { finish(); break; }
            ret = best[ply]; mode = ASCEND;
          } else {
            const m = pick(ply), c = ply + 1;
            made[ply] = m;
            game.make(m);
            depth[c] = depth[ply] - 1;
            alpha[c] = -beta[ply];
            // At the root every move near the best keeps an exact score, for the even pick.
            beta[c] = ply ? -alpha[ply] : best[0] === -INF ? INF : -Math.min(MATE_BOUND - 1, best[0] - margin(best[0]) - 1);
            ply = c; mode = DESCEND;
          }
        } else {
          game.unmake();
          ply--;
          const score = -ret;
          if (!ply) rootScore[next[0] - 1] = score;
          // The root's best narrows the window for the moves after it: with `queenOnly`, only a move the player can make.
          if (score > best[ply] && (ply || playable(made[0]))) best[ply] = score;
          if (score > alpha[ply]) alpha[ply] = score;
          if (ply && alpha[ply] >= beta[ply]) ret = best[ply];
          else mode = PICK;
        }
        if ((n & 7) === 0 && clock() >= stop) break;
      }
      for (let p = ply; p > 0; p--) game.unmake();
      return done ? choice : null;
    };
    // Gives up the search; the board is already home.
    const cancel = () => { if (!done) dead = true; };

    const rated = { score: 0, top: 0 };
    const rate = (from, to, promo) => {
      if (!done) return null;
      const list = lists[0];
      for (let i = 0; i < count[0]; i++) {
        const m = list[i], p = S.movePromo(m);
        if (S.moveFrom(m) === from && S.moveTo(m) === to && (!p || PROMO[p] === (promo || "q"))) { rated.score = rootScore[i]; rated.top = topScore; return rated; }
      }
      return null;
    };

    return { step, cancel, rate, get done() { return done; }, get best() { return best0; } };
  };

  BL.chessCpu = { create, MATE_BOUND };
})();
