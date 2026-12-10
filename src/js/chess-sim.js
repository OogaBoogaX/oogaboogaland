// Caveman chess: the rules. Pure and loadable in Node and the Worker (which will import it unchanged for the hosted
// 1v1): no DOM, no clock, no Math.random. Time comes in as `now`, monotonic milliseconds on the clock of whoever runs
// the game (the scene's own accumulated time on a page, so a hidden tab or a scene left never charges a clock).
//
// The board is an Int8Array(64), a1 = 0, b1 = 1 ... h8 = 63 (`sq(file, rank)`); a square holds 0, or a piece type
// (PAWN 1, KNIGHT 2, BISHOP 3, ROOK 4, QUEEN 5, KING 6), positive for white and negative for black.
// A move is one integer: from | to << 6 | flags << 12, where flags are FLAG bits with the promoted type in bits 5..7
// (`moveFrom`, `moveTo`, `moveFlags`, `movePromo`, which all take an encoded move, never a move record).
// `movesFrom`, `allMoves` write legal moves into a caller's Int32Array of MAX_MOVES and return the count;
// `make`/`unmake` play one on the board without the clocks, for search. Neither allocates. `move(now, from, to,
// promo)` is the game's own move: it checks the move is legal, charges the clock, plays it and declares a result (mate, stalemate, the fifty-move rule, threefold repetition, insufficient
// material); `advance(now)` charges the side to move and lets a flag fall. The time control is the game's own: each side
// starts with `limit` ms and gains `inc` ms on every move it makes (Fischer's increment), CLOCK_MS and none unless the
// game was made with another (`create(now, fen, { limit, inc })`, CONTROL_LIMITS its bounds). A snapshot (`save`, module `load`) is the
// start position and the moves since, so a loaded game repeats positions exactly as the original did.
// As on chess.com, no clock runs until each side has made its first move: each has FIRST_MS for it instead (from the
// game's start, then from the first move), and a side that lets that pass aborts the game (`abort`, no winner);
// `state().first` is the ms that side has left, -1 once the clocks run. An untimed game (`{ untimed: true }`, kept in
// its snapshot and on `state().untimed`) runs neither: its clocks stand still and no first-move window runs out.
// `state()` fills and returns one live object (its `board` is the game's own), so a reader copies what it keeps.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};

  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const FLAG = { CAPTURE: 1, EP: 2, CASTLE: 4, DOUBLE: 8, PROMO: 16 };
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const CLOCK_MS = 600000, FIRST_MS = 30000;
  // The longest start a time control may give each side and the most it may add a move, which a snapshot is held to.
  const CONTROL_LIMITS = Object.freeze({ limit: 3 * 3600000, inc: 60000 });
  const control = (c) => {
    const limit = c && c.limit !== undefined ? c.limit : CLOCK_MS, inc = c && c.inc !== undefined ? c.inc : 0;
    if (!Number.isFinite(limit) || limit <= 0 || limit > CONTROL_LIMITS.limit || !Number.isFinite(inc) || inc < 0 || inc > CONTROL_LIMITS.inc) throw new Error("chess: bad time control");
    return { limit, inc, untimed: !!(c && c.untimed) };
  };
  // More than any position's pseudo-legal moves, which are written into the caller's list before the illegal ones go.
  const MAX_MOVES = 320;
  // Plies a game can hold: the fifty-move rule ends any game well inside it, with room for a search on top.
  const MAX_PLY = 12416;
  // Castling rights: white king side, white queen side, black king side, black queen side.
  const WK = 1, WQ = 2, BK = 4, BQ = 8;
  const LETTERS = "pnbrqk", PROMOS = { n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN };

  const sq = (file, rank) => rank * 8 + file;
  const validSquare = (s) => Number.isInteger(s) && s >= 0 && s < 64;
  const algebraic = (i) => validSquare(i) ? "abcdefgh"[i & 7] + ((i >> 3) + 1) : "-";
  const parse = (text) => {
    if (typeof text !== "string" || text.length !== 2) return -1;
    const f = text.charCodeAt(0) - 97, r = text.charCodeAt(1) - 49;
    return f >= 0 && f < 8 && r >= 0 && r < 8 ? sq(f, r) : -1;
  };
  const moveFrom = (m) => m & 63, moveTo = (m) => (m >> 6) & 63, moveFlags = (m) => (m >> 12) & 255, movePromo = (m) => (m >> 17) & 7;
  const encode = (from, to, flags) => from | to << 6 | flags << 12;

  // Directions 0-3 run along ranks and files, 4-7 along diagonals. RAY holds how many steps each direction has from
  // each square to the edge; KNIGHT_TO and KING_TO each square's targets, -1 after the last.
  const DELTA = [8, -8, 1, -1, 9, 7, -7, -9], DF = [0, 0, 1, -1, 1, -1, 1, -1], DR = [1, -1, 0, 0, 1, 1, -1, -1];
  const RAY = new Int8Array(64 * 8), KNIGHT_TO = new Int8Array(64 * 9).fill(-1), KING_TO = new Int8Array(64 * 9).fill(-1);
  const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  for (let s = 0; s < 64; s++) {
    const f = s & 7, r = s >> 3;
    for (let d = 0; d < 8; d++) {
      let n = 0;
      for (let x = f + DF[d], y = r + DR[d]; x >= 0 && x < 8 && y >= 0 && y < 8; x += DF[d], y += DR[d]) n++;
      RAY[s * 8 + d] = n;
    }
    let k = 0;
    for (const [df, dr] of KN) if (f + df >= 0 && f + df < 8 && r + dr >= 0 && r + dr < 8) KNIGHT_TO[s * 9 + k++] = sq(f + df, r + dr);
    k = 0;
    for (let d = 0; d < 8; d++) if (RAY[s * 8 + d]) KING_TO[s * 9 + k++] = s + DELTA[d];
  }
  // A move from or to these squares keeps only the rights left set.
  const CASTLE_MASK = new Uint8Array(64).fill(15);
  CASTLE_MASK[0] = 15 & ~WQ; CASTLE_MASK[7] = 15 & ~WK; CASTLE_MASK[4] = 15 & ~(WK | WQ);
  CASTLE_MASK[56] = 15 & ~BQ; CASTLE_MASK[63] = 15 & ~BK; CASTLE_MASK[60] = 15 & ~(BK | BQ);

  // Zobrist keys in two 32-bit halves from a fixed seed, so every runner hashes a position alike.
  const mulberry32 = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0);
  };
  const KEYS = 12 * 64 + 1 + 16 + 8, ZH = new Int32Array(KEYS), ZL = new Int32Array(KEYS);
  { const r = mulberry32(0x0c4e55); for (let i = 0; i < KEYS; i++) { ZH[i] = r(); ZL[i] = r(); } }
  const Z_SIDE = 12 * 64, Z_CASTLE = Z_SIDE + 1, Z_EP = Z_CASTLE + 16;
  const pieceKey = (p, s) => ((p > 0 ? p - 1 : 5 - p) << 6) + s;

  const KINDS = ["mate", "stalemate", "flag", "resign", "fifty", "threefold", "material", "abort"];

  // The game and, for `load` alone, the way to fill it from a snapshot.
  const build = (now, fen, timing) => {
    const { limit, inc, untimed } = control(timing);
    const board = new Int8Array(64);
    let side = 1, castling = 0, ep = -1, halfmove = 0, fullmove = 1, ply = 0, moveCount = 0, hi = 0, lo = 0;
    const kings = new Int8Array(2); // white's square, black's
    // The undo stack, one entry a ply: the move, what it took, and the state it changed.
    const uMove = new Int32Array(MAX_PLY), uCaptured = new Int8Array(MAX_PLY), uCastling = new Uint8Array(MAX_PLY), uEp = new Int8Array(MAX_PLY);
    const uHalf = new Int32Array(MAX_PLY), uHi = new Int32Array(MAX_PLY), uLo = new Int32Array(MAX_PLY);
    const clocks = { w: limit, b: limit };
    // `since` is when the side to move's turn began, for its first move's window.
    let last = now, since = now, result = null;
    const scratch = new Int32Array(MAX_MOVES);
    const view = { board, turn: "w", castling: 0, ep: -1, halfmove: 0, fullmove: 1, clocks, limit, inc, untimed, result: null, hash: 0, moveCount: 0, first: -1 };

    const toggle = (i) => { hi ^= ZH[i]; lo ^= ZL[i]; };
    const rehash = () => {
      hi = 0; lo = 0;
      for (let s = 0; s < 64; s++) if (board[s]) toggle(pieceKey(board[s], s));
      if (side < 0) toggle(Z_SIDE);
      toggle(Z_CASTLE + castling);
      if (ep >= 0) toggle(Z_EP + (ep & 7));
    };

    const setup = (text) => {
      const parts = String(text).trim().split(/\s+/), rows = parts[0].split("/");
      if (rows.length !== 8) throw new Error("chess: bad FEN " + text);
      board.fill(0);
      for (let r = 0; r < 8; r++) {
        let f = 0;
        for (const ch of rows[7 - r]) {
          if (ch >= "1" && ch <= "8") { f += +ch; continue; }
          const t = LETTERS.indexOf(ch.toLowerCase()) + 1;
          if (!t || f > 7) throw new Error("chess: bad FEN " + text);
          board[sq(f++, r)] = ch === ch.toLowerCase() ? -t : t;
        }
        if (f !== 8) throw new Error("chess: bad FEN " + text);
      }
      side = parts[1] === "b" ? -1 : 1;
      castling = 0;
      for (const ch of parts[2] || "-") castling |= ch === "K" ? WK : ch === "Q" ? WQ : ch === "k" ? BK : ch === "q" ? BQ : 0;
      ep = -1;
      halfmove = parts[4] ? parts[4] | 0 : 0;
      fullmove = parts[5] ? Math.max(1, parts[5] | 0) : 1;
      kings[0] = board.indexOf(KING); kings[1] = board.indexOf(-KING);
      if (kings[0] < 0 || kings[1] < 0) throw new Error("chess: a king is missing in " + text);
      ply = 0;
      rehash();
      const e = parse(parts[3] || "-");
      if (e >= 0 && epLegal(e)) { ep = e; toggle(Z_EP + (e & 7)); } else ep = -1;
      judge();
      refresh();
    };

    // Whether `s` is attacked by the side whose sign is `by`.
    const attacked = (s, by) => {
      const f = s & 7;
      if (by > 0) {
        if (s >= 8 && ((f > 0 && board[s - 9] === PAWN) || (f < 7 && board[s - 7] === PAWN))) return true;
      } else if (s < 56 && ((f > 0 && board[s + 7] === -PAWN) || (f < 7 && board[s + 9] === -PAWN))) return true;
      for (let k = s * 9; KNIGHT_TO[k] >= 0; k++) if (board[KNIGHT_TO[k]] === by * KNIGHT) return true;
      for (let k = s * 9; KING_TO[k] >= 0; k++) if (board[KING_TO[k]] === by * KING) return true;
      for (let d = 0; d < 8; d++) {
        const straight = d < 4;
        for (let n = RAY[s * 8 + d], t = s + DELTA[d]; n > 0; n--, t += DELTA[d]) {
          const p = board[t];
          if (!p) continue;
          if (p * by > 0) { const a = p * by; if (a === QUEEN || a === (straight ? ROOK : BISHOP)) return true; }
          break;
        }
      }
      return false;
    };
    const inCheck = () => attacked(kings[side > 0 ? 0 : 1], -side);

    const make = (m) => {
      if (ply >= MAX_PLY) throw new Error("chess: the game is longer than its undo stack");
      const from = m & 63, to = (m >> 6) & 63, flags = (m >> 12) & 255, p = board[from];
      let captured = board[to];
      uMove[ply] = m; uCastling[ply] = castling; uEp[ply] = ep; uHalf[ply] = halfmove; uHi[ply] = hi; uLo[ply] = lo;
      if (ep >= 0) toggle(Z_EP + (ep & 7));
      toggle(Z_CASTLE + castling);
      toggle(pieceKey(p, from));
      board[from] = 0;
      if (flags & FLAG.EP) {
        const victim = to - side * 8;
        captured = board[victim];
        toggle(pieceKey(captured, victim));
        board[victim] = 0;
      } else if (captured) toggle(pieceKey(captured, to));
      const placed = flags & FLAG.PROMO ? side * ((m >> 17) & 7) : p;
      board[to] = placed;
      toggle(pieceKey(placed, to));
      if (flags & FLAG.CASTLE) {
        const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1, rook = board[rf];
        board[rf] = 0; board[rt] = rook;
        toggle(pieceKey(rook, rf)); toggle(pieceKey(rook, rt));
      }
      if (p === side * KING) kings[side > 0 ? 0 : 1] = to;
      uCaptured[ply] = captured;
      castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
      toggle(Z_CASTLE + castling);
      halfmove = p === side * PAWN || captured ? 0 : halfmove + 1;
      if (side < 0) fullmove++;
      side = -side;
      toggle(Z_SIDE);
      ply++;
      const target = (from + to) >> 1;
      if (flags & FLAG.DOUBLE && epLegal(target)) { ep = target; toggle(Z_EP + (target & 7)); } else ep = -1;
    };
    // An en passant square counts only when the side to move can legally take on it: a pawn beside the one that
    // passed, and no pin or check left by the capture. Tried on the board, which the trial leaves as it was.
    const epLegal = (target) => {
      const f = target & 7, passed = target - side * 8, taker = side * PAWN, mover = side;
      if ((target >> 3) !== (side > 0 ? 5 : 2) || board[target] || board[passed] !== -taker) return false;
      for (let df = -1; df <= 1; df += 2) {
        if ((df < 0 && f === 0) || (df > 0 && f === 7) || board[passed + df] !== taker) continue;
        ep = target;
        make(encode(passed + df, target, FLAG.CAPTURE | FLAG.EP));
        const bad = attacked(kings[mover > 0 ? 0 : 1], -mover);
        unmake();
        if (!bad) return true;
      }
      return false;
    };
    const unmake = () => {
      if (ply <= 0) throw new Error("chess: nothing to unmake");
      ply--;
      const m = uMove[ply], from = m & 63, to = (m >> 6) & 63, flags = (m >> 12) & 255, captured = uCaptured[ply];
      side = -side;
      if (side < 0) fullmove--;
      const placed = board[to], p = flags & FLAG.PROMO ? side * PAWN : placed;
      board[from] = p;
      if (flags & FLAG.EP) { board[to] = 0; board[to - side * 8] = captured; } else board[to] = captured;
      if (flags & FLAG.CASTLE) {
        const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1;
        board[rf] = board[rt]; board[rt] = 0;
      }
      if (p === side * KING) kings[side > 0 ? 0 : 1] = from;
      castling = uCastling[ply]; ep = uEp[ply]; halfmove = uHalf[ply]; hi = uHi[ply]; lo = uLo[ply];
    };

    // Pseudo-legal moves from `s` appended to `out` at `n`; returns the new count.
    const push = (out, n, m) => { if (n >= out.length) throw new Error("chess: move list too short, give it MAX_MOVES"); out[n] = m; return n + 1; };
    const pawnTo = (out, n, s, to, flags, promote) => {
      if (!promote) return push(out, n, encode(s, to, flags));
      for (let q = QUEEN; q >= KNIGHT; q--) n = push(out, n, encode(s, to, flags | FLAG.PROMO | q << 5));
      return n;
    };
    const pawnTake = (out, n, s, to, promote) => board[to] * side < 0 ? pawnTo(out, n, s, to, FLAG.CAPTURE, promote)
      : to === ep ? push(out, n, encode(s, to, FLAG.CAPTURE | FLAG.EP)) : n;
    const pseudo = (s, out, n) => {
      const p = board[s], t = p * side;
      if (!(t > 0)) return n;
      if (t === PAWN) {
        const fwd = side * 8, r = s >> 3, f = s & 7, one = s + fwd, promote = r === (side > 0 ? 6 : 1);
        if (!board[one]) {
          n = pawnTo(out, n, s, one, 0, promote);
          if (r === (side > 0 ? 1 : 6) && !board[one + fwd]) n = push(out, n, encode(s, one + fwd, FLAG.DOUBLE));
        }
        if (f > 0) n = pawnTake(out, n, s, one - 1, promote);
        if (f < 7) n = pawnTake(out, n, s, one + 1, promote);
        return n;
      }
      if (t === KNIGHT || t === KING) {
        const table = t === KNIGHT ? KNIGHT_TO : KING_TO;
        for (let k = s * 9; table[k] >= 0; k++) {
          const to = table[k], q = board[to] * side;
          if (q <= 0) n = push(out, n, encode(s, to, q < 0 ? FLAG.CAPTURE : 0));
        }
        if (t === KING) {
          const home = side > 0 ? 4 : 60, ks = side > 0 ? WK : BK, qs = side > 0 ? WQ : BQ;
          if (s === home && castling & (ks | qs) && !attacked(s, -side)) {
            if (castling & ks && !board[s + 1] && !board[s + 2] && board[s + 3] === side * ROOK && !attacked(s + 1, -side)) n = push(out, n, encode(s, s + 2, FLAG.CASTLE));
            if (castling & qs && !board[s - 1] && !board[s - 2] && !board[s - 3] && board[s - 4] === side * ROOK && !attacked(s - 1, -side)) n = push(out, n, encode(s, s - 2, FLAG.CASTLE));
          }
        }
        return n;
      }
      const d0 = t === BISHOP ? 4 : 0, d1 = t === ROOK ? 4 : 8;
      for (let d = d0; d < d1; d++) {
        for (let k = RAY[s * 8 + d], to = s + DELTA[d]; k > 0; k--, to += DELTA[d]) {
          const q = board[to] * side;
          if (q > 0) break;
          n = push(out, n, encode(s, to, q < 0 ? FLAG.CAPTURE : 0));
          if (q < 0) break;
        }
      }
      return n;
    };
    // Drops the moves in out[start..n) that leave the mover's king attacked; returns the new count.
    const legal = (out, start, n) => {
      let k = start;
      for (let i = start; i < n; i++) {
        const m = out[i], mover = side;
        make(m);
        const bad = attacked(kings[mover > 0 ? 0 : 1], -mover);
        unmake();
        if (!bad) out[k++] = m;
      }
      return k;
    };
    const movesFrom = (s, out) => validSquare(s) ? legal(out, 0, pseudo(s, out, 0)) : 0;
    const allMoves = (out) => {
      let n = 0;
      for (let s = 0; s < 64; s++) if (board[s] * side > 0) n = pseudo(s, out, n);
      return legal(out, 0, n);
    };

    // Positions since the last capture or pawn move that match this one, the side to move included.
    const repeats = () => {
      let count = 0;
      for (let k = ply - 2, stop = Math.max(0, ply - halfmove); k >= stop; k -= 2) if (uHi[k] === hi && uLo[k] === lo) count++;
      return count;
    };
    // Neither side can mate: bare kings, one minor piece, or bishops all on one colour of square.
    const insufficient = () => {
      let minors = 0, knights = 0, light = 0, dark = 0;
      for (let s = 0; s < 64; s++) {
        const t = Math.abs(board[s]);
        if (t === PAWN || t === ROOK || t === QUEEN) return false;
        if (t === KNIGHT) { minors++; knights++; }
        if (t === BISHOP) { minors++; if (((s & 7) + (s >> 3)) & 1) light++; else dark++; }
      }
      return minors <= 1 || (!knights && (!light || !dark));
    };
    // Whether the side `by` (a sign) has nothing but its king.
    const bare = (by) => {
      for (let s = 0; s < 64; s++) if (board[s] * by > 0 && board[s] * by !== KING) return false;
      return true;
    };
    const end = (kind, winner) => { result = { kind, winner }; };
    // Called on the live board and on positions reached by make/unmake during search.
    const drawKind = () => {
      if (insufficient()) return "material";
      if (repeats() >= 2) return "threefold";
      return halfmove >= 100 ? "fifty" : null;
    };
    const judge = () => {
      if (!allMoves(scratch)) end(inCheck() ? "mate" : "stalemate", inCheck() ? (side > 0 ? "b" : "w") : null);
      else { const draw = drawKind(); if (draw) end(draw, null); }
    };

    const charge = (t) => {
      if (result || !Number.isFinite(t) || !(t > last)) return;
      if (untimed) { last = t; return; }
      // Before each side's first move no clock runs; the first move's window may run out instead.
      if (moveCount < 2) { last = t; if (t - since >= FIRST_MS) end("abort", null); return; }
      const key = side > 0 ? "w" : "b";
      clocks[key] -= t - last;
      last = t;
      if (clocks[key] <= 0) {
        clocks[key] = 0;
        // A fallen flag loses, unless the other side has only its king left to win with.
        end("flag", bare(-side) ? null : side > 0 ? "b" : "w");
      }
    };
    const advance = (t) => { charge(t); refresh(); };
    // The game's own move: checked before the clock, so a refused one costs nothing. The record carries every square
    // the theatre needs (the board has moved on by the time it is read): `flags` is FLAG bits alone, `promo` the
    // promoted type or 0, `victim` the taken piece's square or -1, `rookFrom`/`rookTo` a castle's rook or -1.
    const move = (t, from, to, promo = "q") => {
      if (result || !validSquare(from) || !validSquare(to)) return null;
      const n = movesFrom(from, scratch), want = PROMOS[promo] || QUEEN;
      let m = -1;
      for (let i = 0; i < n && m < 0; i++) {
        const c = scratch[i];
        if (((c >> 6) & 63) === to && (!((c >> 12) & FLAG.PROMO) || ((c >> 17) & 7) === want)) m = c;
      }
      if (m < 0) return null;
      charge(t);
      if (result) { refresh(); return null; }
      const piece = board[from], flags = (m >> 12) & 31, castle = flags & FLAG.CASTLE, kingSide = to > from;
      const victim = flags & FLAG.EP ? to - side * 8 : board[to] ? to : -1;
      make(m);
      moveCount++;
      since = last;
      clocks[piece > 0 ? "w" : "b"] += inc;
      const record = { from, to, piece, captured: uCaptured[ply - 1], flags, promo: (m >> 17) & 7, victim,
        rookFrom: castle ? (kingSide ? from + 3 : from - 4) : -1, rookTo: castle ? (kingSide ? from + 1 : from - 1) : -1 };
      judge();
      refresh();
      return record;
    };
    const resign = (who, t) => {
      charge(t);
      const ok = !result && (who === "w" || who === "b");
      if (ok) end("resign", who === "w" ? "b" : "w");
      refresh();
      return ok;
    };

    // Brings the one state object up to date; every game-level call ends with it, so a reader holding it stays current.
    const refresh = () => {
      view.turn = side > 0 ? "w" : "b"; view.castling = castling; view.ep = ep; view.halfmove = halfmove; view.fullmove = fullmove;
      view.result = result; view.moveCount = moveCount;
      view.first = !result && !untimed && moveCount < 2 ? Math.max(0, FIRST_MS - (last - since)) : -1;
      // 53 bits of the 64, a whole number JavaScript holds exactly.
      view.hash = (hi & 0x1fffff) * 4294967296 + (lo >>> 0);
      return view;
    };
    const state = refresh;
    const save = () => {
      if (ply !== moveCount) throw new Error("chess: save during a search");
      return { v: 1, start: fen, moves: Array.from(uMove.subarray(0, ply)), clocks: { w: clocks.w, b: clocks.b }, limit, inc, untimed, at: last, firstElapsed: moveCount < 2 ? Math.min(FIRST_MS, last - since) : 0, result: result ? { kind: result.kind, winner: result.winner } : null };
    };
    // Load's replay: each move must be legal where it stands.
    const replay = (m) => {
      const n = movesFrom(m & 63, scratch);
      for (let i = 0; i < n; i++) if (scratch[i] === m) { make(m); moveCount++; return; }
      throw new Error("chess: snapshot move " + m + " is not legal");
    };
    const restore = (snap, t) => {
      for (const m of snap.moves) replay(m);
      for (const k of ["w", "b"]) {
        const v = snap.clocks && snap.clocks[k];
        if (!Number.isFinite(v) || v < 0 || v > limit + inc * MAX_PLY) throw new Error("chess: bad snapshot clock");
        clocks[k] = v;
      }
      const elapsed = snap.firstElapsed ?? 0;
      if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > FIRST_MS) throw new Error("chess: bad first-move clock");
      last = t; since = t - elapsed;
      const r = snap.result;
      if (r && (!KINDS.includes(r.kind) || (r.winner !== null && r.winner !== "w" && r.winner !== "b"))) throw new Error("chess: bad snapshot result");
      result = r ? { kind: r.kind, winner: r.winner } : null;
      if (!result) judge();
      refresh();
    };

    setup(fen);
    return { game: { state, movesFrom, allMoves, move, advance, resign, inCheck, drawKind, make, unmake, save }, restore };
  };
  // `fen` is a starting position other than the usual one (a puzzle, a test).
  const create = (now, fen = START, timing = null) => build(Number.isFinite(now) ? now : 0, fen, timing).game;

  // A game from a snapshot; `now` rebases its clock onto the loader's own (the snapshot's `at` when left out).
  const load = (snap, now) => {
    if (!snap || snap.v !== 1 || typeof snap.start !== "string" || !Array.isArray(snap.moves) || !Number.isFinite(snap.at)) throw new Error("chess: bad snapshot");
    // A snapshot from before time controls carries neither, and was CLOCK_MS a side with no increment.
    const t = Number.isFinite(now) ? now : snap.at, built = build(t, snap.start, { limit: snap.limit, inc: snap.inc, untimed: snap.untimed });
    built.restore(snap, t);
    return built.game;
  };

  BL.chessSim = { create, load, sq, algebraic, parse, moveFrom, moveTo, moveFlags, movePromo, FLAG, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, MAX_MOVES, CLOCK_MS, FIRST_MS, CONTROL_LIMITS, START };
})();
