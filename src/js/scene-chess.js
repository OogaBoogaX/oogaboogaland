(() => {
  "use strict";
  // The Gambit Cave, off ₿IFRÖST's east window: a torch-lit cavern round a board of life-size caveman chess. The
  // visitor walks the board (or looks down on it from overhead) and plays the casual CPU; the game is this page's
  // own, and other players in the cave see the pieces stand in their starting files. The room's models, rules, CPU
  // and HUD are deferred on a hosted page and arrive in `prepare`. A game left unfinished is kept on `world.chess`
  // and picked up again on the next visit; its clocks run on this scene's own time, so nothing ticks while away.
  const BL = window.BL, S = BL.scene;
  // The Overview looks down over the head of the stair into the pit; the board is sunk FLOOR (-4) under the entry floor.
  const presets = { entrance: { yaw: 0, pitch: 0.5, dist: 22, target: { x: 0, y: -2.5, z: 4 } },
    practice: { yaw: 0, pitch: 1.26, dist: 3.7, target: { x: -15, y: 1.18, z: 25 } },
    board: { yaw: 0, pitch: 1.48, dist: 10, target: { x: 0, y: -4, z: 0 } } };
  const VIEW_NAMES = { entrance: "Overview", board: "Board", practice: "Practice tables" };
  // The Board view frames the board's rim and letters (`BOARD_FRAME` past the board's edge, on the floor) and the tops of
  // its tallest corner pieces (`BOARD_TOPS` past the corner squares' middles, `BOARD_TOP_Y` up), with `BOARD_PAD` to spare.
  // A drag up or down there swings its eye along an arc `BOARD_ARC` out from the board, between `BOARD_PITCH`'s angles,
  // from straight down to low behind the pieces, refitted as it goes; a drag never turns it. The cave is too small for
  // an eye that far out, so the real one stands inside it (no further back than `BOARD_EYE_BACK` from the middle) and
  // the projection draws what the far one would see.
  const BOARD_PITCH = [0.12, 1.48], BOARD_TILT = 4e-3, BOARD_EYE_BACK = 11.6, BOARD_ARC = 30;
  const BOARD_FRAME = 1.3, BOARD_TOPS = 0.6, BOARD_TOP_Y = 1.95, BOARD_PAD = 1.07;
  const renderOpts = { clear: [0.06, 0.05, 0.04], sky: [0.42, 0.33, 0.24], ground: [0.2, 0.16, 0.12],
    direct: [0.95, 0.66, 0.38], directStrength: 0.16, ambientFloor: 0.42, sun: { x: -0.2, y: 1, z: 0.25 },
    shadowCenter: { x: 0, y: 1.5, z: 0 }, shadowExtent: 30, bloomStrength: 0.42,
    lights: new Float32Array(BL.glRenderer.POINT_LIGHT_CAPACITY * 8), lightCount: 0 };
  const FIRE = [1, 0.6, 0.28], BRAZIER_REACH = 11, TORCH_REACH = 8.5, LAMP = [1.45, 1.2, 0.88], LAMP_REACH = 30;
  const CPU_DELAY = 1, CPU_SLICE = 3, FOV = 55 * Math.PI / 180;
  const clamp = BL.math.clamp;
  let root, camera, input, hud, panel, pilot, fx, people, avatar, room, mirror, pieces, game, world, go, ctxGame, renderer;
  let gallery = null, club = null;
  let remotes = null, footsteps = null, audio = null, unsubscribeAccount = null, leaving = false, boardView = false, actPrompt = false;
  // The game: this page's own, against the CPU. `side` is the visitor's; `gameTime` the scene's seconds while it runs.
  // Against a regular of the club (`play.bot`) the search runs at once and its move waits out the regular's own think
  // (`cpuThink`), the clock running all the while; against the house CPU it waits CPU_DELAY first.
  let play = null, cpu = null, cpuChoice = null, cpuWait = 0, cpuThink = 0, gameTime = 0, selected = -1, shownResult = null;
  // The legal moves' lists, made the first time a piece is picked up or a move written down (the rules arrive with
  // the deferred bundle).
  let moveList = null, noteList = null;
  const legal = new Uint8Array(64), targets = [], NO_ACTORS = [], NO_NOTES = [];
  const torchOrder = new Int8Array(32), torchDist = new Float32Array(32);
  const ahead = { x: 0, z: 0 }, local = { x: 0, z: 0 }, self = { x: 0, z: 0, radius: 0.45 }, bodies = [];
  const mayPossess = cave => BL.net.mayDrive(cave.traits.name, BL.contributors.stateFor(cave.contributor) === "working");
  const mayPick = c => !BL.net.mayDrive(c.name, BL.contributors.stateFor(c) === "working");
  const accountChanged = () => {
    if (!avatar) return;
    const released = BL.net.state.released;
    const denied = mayPossess(avatar) || (released && released.name === avatar.traits.name ? "That Ooga is no longer yours to drive" : null);
    BL.net.state.released = null;
    if (denied && people.player === avatar) { pilot.release(true); hud.toast(denied); leaveFloor(); }
  };
  const clampTarget = p => { const CM = BL.chessModels; p.x = clamp(p.x, -CM.HALF_X + 0.5, CM.HALF_X - 0.5); p.z = clamp(p.z, CM.FRONT_Z + 0.5, CM.REAR_WALL_Z - 0.5); p.y = clamp(p.y, CM.FLOOR, CM.CEILING - 1); };
  // The eye stays in the cave and over the floor under it, so it never sinks into the rock under the balcony.
  const boxCamera = p => {
    const CM = BL.chessModels, x = p.x, y = p.y, z = p.z;
    p.x = clamp(x, -CM.HALF_X + 0.3, CM.HALF_X - 0.3); p.z = clamp(z, CM.FRONT_Z + 0.3, CM.REAR_WALL_Z - 0.3); p.y = clamp(y, CM.groundAt(p.x, p.z) + 0.8, CM.CEILING - 0.4);
    return p.x !== x || p.y !== y || p.z !== z;
  };
  // Following the driven Ooga, the eye comes in along its line to the Ooga's head until no floor, wall or step stands
  // between them (the pit's walls, its landing and the stair hide whoever is down there from an eye behind them).
  const BOOM_STEP = 0.25, BOOM_CLEAR = 0.3;
  const shortenBoom = p => {
    const cave = people && people.player;
    if (!cave || boardView || pilot.looking) return;
    const CM = BL.chessModels, r = cave.root.position, hx = r.x, hy = r.y - cave.baseY + 0.9, hz = r.z;
    const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, len = Math.hypot(dx, dy, dz), n = Math.ceil(len / BOOM_STEP);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (CM.groundAt(hx + dx * t, hz + dz * t) + BOOM_CLEAR <= hy + dy * t) continue;
      const k = Math.max(0, (i - 1) / n - 0.05 / Math.max(len, 1e-3));
      p.x = hx + dx * k; p.y = hy + dy * k; p.z = hz + dz * k;
      return;
    }
  };
  const clampCamera = p => {
    const x = p.x, y = p.y, z = p.z;
    shortenBoom(p);
    return boxCamera(p) || p.x !== x || p.y !== y || p.z !== z;
  };
  // Held off a wall or the roof, the view keeps its line; lifted off a floor, it looks back down at what it looked at.
  // An eye brought in toward the Ooga keeps looking at it.
  const keepCameraInside = () => {
    const p = camera.position;
    shortenBoom(p);
    const x = p.x, y = p.y, z = p.z;
    if (!boxCamera(p)) return;
    camera.target.x += p.x - x; camera.target.z += p.z - z;
    if (p.y < y) camera.target.y += p.y - y;
  };
  const leaveFloor = () => { if (!leaving && go("bifrost", null, true)) leaving = true; };

  // ---- the game ----
  const seedFrom = () => {
    const params = new URLSearchParams(location.search), pinned = params.has("debug") ? Number(params.get("chessseed")) : 0;
    return Number.isInteger(pinned) && pinned > 0 ? pinned : BL.math.randomInt(0x7fffffff) + 1;
  };
  const freshCaptured = () => ({ w: [0, 0, 0, 0, 0, 0, 0], b: [0, 0, 0, 0, 0, 0, 0] });
  const dropCpu = () => { if (cpu) cpu.cancel(); cpu = null; cpuChoice = null; cpuWait = 0; };
  const opponent = () => play && play.bot ? play.bot.display : "The CPU";
  const deselect = () => { selected = -1; legal.fill(0); };
  const showTable = () => {
    if (!play) return;
    const board = play.view < 0 ? game.state().board : replay(play.view).state().board;
    gallery.display(play.table, board, selected, legal);
  };
  const showGame = () => {
    const s = game.state();
    panel.update({ phase: s.result ? "over" : "playing", side: play.side, opponent: opponent(), turn: s.turn, thinking: !!(cpu || cpuChoice), check: !s.result && game.inCheck(),
      paused: play.paused, undo: undoTo() >= 0, resume: play.view >= 0 && mayCut(), view: play.view, note: play.view > 0 ? play.notes[play.view - 1] : "" });
    panel.captured(play.captured);
    panel.moves(play.notes, play.view);
    showTable();
  };
  // A move as the score sheet writes it, read from the position before it: the piece's letter (none for a pawn, whose
  // file stands in when it takes), its file or rank where another of its kind could go there too, x for a take, and
  // the promotion. The check or mate after it is added once it is played.
  const LETTER = " PNBRQK";
  const noteFor = (g, from, to, promo) => {
    const SIM = BL.chessSim, F = SIM.FLAG, board = g.state().board, type = Math.abs(board[from]);
    const list = noteList || (noteList = new Int32Array(SIM.MAX_MOVES)), n = g.allMoves(list);
    let flags = 0, other = false, sameFile = false, sameRank = false;
    for (let i = 0; i < n; i++) {
      const m = list[i], f = SIM.moveFrom(m);
      if (SIM.moveTo(m) !== to) continue;
      if (f === from) { flags |= SIM.moveFlags(m); continue; }
      if (type === SIM.PAWN || Math.abs(board[f]) !== type) continue;
      other = true; if ((f & 7) === (from & 7)) sameFile = true; if ((f >> 3) === (from >> 3)) sameRank = true;
    }
    if (flags & F.CASTLE) return to > from ? "O-O" : "O-O-O";
    const take = flags & (F.CAPTURE | F.EP) ? "x" : "", at = SIM.algebraic(to);
    if (type === SIM.PAWN) return (take ? "abcdefgh"[from & 7] + take : "") + at + (flags & F.PROMO ? "=" + promo.toUpperCase() : "");
    const by = !other ? "" : !sameFile ? "abcdefgh"[from & 7] : !sameRank ? String((from >> 3) + 1) : SIM.algebraic(from);
    return LETTER[type] + by + take + at;
  };
  const checkMark = g => g.state().result?.kind === "mate" ? "#" : g.inCheck() ? "+" : "";
  // The board as it stood after the first `ply` moves, played over on a game of its own.
  const replay = ply => {
    const g = BL.chessSim.create(0, play.start);
    for (let i = 0; i < ply; i++) { const m = play.moves[i]; g.move(0, m.from, m.to, m.promo); }
    return g;
  };
  // Looking back: the figures stand as they did after that move while the game goes on (a CPU move meanwhile is only
  // written down); the last move, or `live`, puts them back where the game stands. Nothing may be moved meanwhile.
  const review = ply => {
    if (!play || ply < 0 || ply >= play.moves.length) { live(); return; }
    deselect();
    play.view = ply;
    pieces.setup(replay(ply).state());
    showGame();
  };
  const live = () => {
    if (!play || play.view < 0) return;
    play.view = -1;
    pieces.setup(game.state());
    showGame();
  };
  // The Board view looks down from the visitor's own side; a game that changes the side turns a Board view already up.
  const faceBoard = side => {
    presets.board.yaw = side === "b" ? Math.PI : 0;
    if (boardView) pilot.goPreset("board");
  };
  const begin = (side, fen, table = -1, bot = null) => {
    dropCpu(); deselect();
    if (play && play.table >= 0 && play.table !== table) club.release(play.table);
    gameTime = 0;
    game = BL.chessSim.create(0, fen);
    play = { side, table, bot, player: fen ? null : (people.player || avatar).traits.name, seed: seedFrom(), captured: freshCaptured(), start: fen || BL.chessSim.START, moves: [], notes: [], view: -1, paused: false };
    pieces.setup(game.state());
    faceBoard(side);
    shownResult = null; panel.results(null); showGame();
  };
  const restore = saved => {
    dropCpu();
    gameTime = 0;
    game = BL.chessSim.load(saved.snapshot, gameTime * 1000);
    play = { side: saved.side, table: saved.table ?? -1, bot: club.byId(saved.bot), player: saved.player === undefined ? avatar.traits.name : saved.player, seed: saved.seed, captured: saved.captured, start: saved.snapshot.start, moves: [], notes: [], view: -1, paused: false };
    // The score sheet, written again from the snapshot's moves.
    const SIM = BL.chessSim, g = SIM.create(0, play.start);
    for (const m of saved.snapshot.moves) {
      const from = SIM.moveFrom(m), to = SIM.moveTo(m), t = SIM.movePromo(m), promo = t ? "pnbrqk"[t - 1] : "q";
      const note = noteFor(g, from, to, promo);
      g.move(0, from, to, promo);
      play.moves.push({ from, to, promo }); play.notes.push(note + checkMark(g));
    }
    pieces.setup(game.state());
    faceBoard(saved.side);
    shownResult = null; showGame();
  };
  const idle = () => {
    dropCpu(); deselect();
    game = null; play = null; shownResult = null;
    pieces.setup(BL.chessSim.create(0).state());
    panel.results(null); panel.update({ phase: "idle", side: "w", turn: "w", thinking: false, check: false });
    panel.captured(freshCaptured());
    panel.moves(NO_NOTES, -1);
  };
  const running = () => !!game && !game.state().result;
  const myTurn = () => running() && game.state().turn === play.side;
  // The visitor may pick up a piece: their turn, the game not paused, the board as it stands now.
  const mayMove = () => myTurn() && !play.paused && play.view < 0;
  const RESULT_WORDS = { mate: "Checkmate", stalemate: "Stalemate", fifty: "Fifty quiet moves", threefold: "Threefold repetition", material: "Not enough to mate", flag: "Out of time", resign: "Resigned" };
  const finished = () => {
    const r = game.state().result;
    if (!r || shownResult) return;
    shownResult = r;
    if (play.player) gallery.result(play.player, r.winner ? Number(r.winner === play.side) : 0.5);
    dropCpu(); deselect();
    const words = RESULT_WORDS[r.kind] || r.kind, won = r.winner === play.side;
    hud.toast(r.winner ? `${words} · ${won ? "you win" : (play.bot ? play.bot.display : "the CPU") + " wins"}` : `${words} · a draw`);
    if (play.bot) club.finished(play.table, r.winner ? !won : null);
    panel.results({ kind: r.kind, winner: r.winner, side: play.side, words, opponent: opponent() });
    showGame();
  };
  // The one way a move is made: the sim checks it and plays it, then the figures act it out from its record.
  const order = (from, to, promo = "q") => {
    const note = noteFor(game, from, to, promo);
    const record = game.move(gameTime * 1000, from, to, promo);
    if (!record) throw new Error(`chess: ${BL.chessSim.algebraic(from)}${BL.chessSim.algebraic(to)} refused`);
    if (record.captured) play.captured[record.piece > 0 ? "w" : "b"][Math.abs(record.captured)]++;
    play.moves.push({ from, to, promo }); play.notes.push(note + checkMark(game));
    // Looking back, the figures keep the old position; the move is acted out only on the board as it stands.
    if (play.view < 0) pieces.enqueue(record);
    if (game.state().result) finished();
    else if (game.inCheck()) hud.toast(game.state().turn === play.side ? "Check! Your king is under attack" : "Check!");
    showGame();
  };
  // A press on a square, by tap or by Space where the Ooga faces: picks up one of the visitor's pieces, orders it to
  // a lit square, or puts it down. Only the visitor's own running game, on their turn, ever answers.
  const actAt = square => {
    if (square < 0 || !mayMove()) return false;
    const s = game.state(), p = s.board[square], own = p && (p > 0) === (play.side === "w");
    if (selected >= 0 && legal[square]) { const from = selected; deselect(); order(from, square, "q"); return true; }
    if (own && square !== selected) {
      deselect();
      const list = moveList || (moveList = new Int32Array(BL.chessSim.MAX_MOVES)), n = game.movesFrom(square, list);
      if (!n) { showTable(); hud.hint("That piece has nowhere to go"); return true; }
      const take = BL.chessSim.FLAG.CAPTURE | BL.chessSim.FLAG.EP;
      for (let i = 0; i < n; i++) legal[BL.chessSim.moveTo(list[i])] = BL.chessSim.moveFlags(list[i]) & take ? 2 : 1;
      selected = square; showTable();
      return true;
    }
    if (selected >= 0) { deselect(); showTable(); return true; }
    return false;
  };
  // Cutting the game back to its first `ply` moves and playing on from there: Undo cuts back to the visitor's own last
  // turn (their move and the CPU's answer to it, or only their move while the CPU still thinks), and Play on from here
  // to the move being looked back at, whoever moves next. Either works as often as the visitor likes, even after the
  // game has ended, but for a lost flag: the clocks keep the time already spent. The game is rebuilt from its own
  // snapshot cut short, and the figures stand at once where it now stands.
  const turnAt = ply => (ply + (play.start.split(/\s+/)[1] === "b" ? 1 : 0)) % 2 ? "b" : "w";
  const mayCut = () => !!play && !!game && game.state().result?.kind !== "flag";
  const undoTo = () => {
    if (!mayCut()) return -1;
    let ply = play.moves.length - 1;
    if (ply >= 0 && turnAt(ply) !== play.side) ply--;
    return ply;
  };
  const cutTo = (ply, words) => {
    if (!mayCut() || ply < 0 || ply >= play.moves.length) return;
    dropCpu(); deselect();
    const snap = game.save();
    snap.moves.length = ply; snap.result = null;
    game = BL.chessSim.load(snap, gameTime * 1000);
    play.moves.length = ply; play.notes.length = ply; play.view = -1;
    const captured = freshCaptured(), g = BL.chessSim.create(0, play.start);
    for (const m of play.moves) {
      const record = g.move(0, m.from, m.to, m.promo);
      if (record.captured) captured[record.piece > 0 ? "w" : "b"][Math.abs(record.captured)]++;
    }
    play.captured = captured;
    pieces.setup(game.state());
    shownResult = null; panel.results(null);
    hud.toast(words);
    showGame();
  };
  const action = (name, value) => {
    if (name === "start") { if (!running()) begin(value === "b" ? "b" : "w"); return; }
    if (name === "again") {
      const table = play ? play.table : -1, opp = table >= 0 ? club.claim(table) : null;
      begin(opp ? opp.side : play ? play.side : "w", undefined, table, opp ? opp.bot : null);
      return;
    }
    if (name === "resign") { if (running()) { game.resign(play.side, gameTime * 1000); finished(); } return; }
    if (name === "undo") { cutTo(undoTo(), "Move taken back"); return; }
    if (name === "resume") { if (play && play.view >= 0) cutTo(play.view, "Playing on from there"); return; }
    if (name === "close") { panel.results(null); return; }
    if (name === "pause") { if (running()) { play.paused = !play.paused; if (play.paused) deselect(); showGame(); } return; }
    if (name === "view") { if (play) review(Number(value)); return; }
    if (name === "step") { if (play) review(Math.max(0, (play.view < 0 ? play.moves.length : play.view) + Number(value))); return; }
    if (name === "live") { live(); return; }
    if (name === "exit") leaveFloor();
  };
  // The CPU: a fresh search each turn, sliced a few milliseconds a frame, its move ordered once and the search let go.
  const thinkCpu = dt => {
    if (!running() || myTurn() || play.paused) return;
    const bot = play.bot;
    if (!cpu && !cpuChoice) {
      if (pieces.busy()) { cpuWait = 0; return; }
      if (!bot && (cpuWait += dt) < CPU_DELAY) return;
      const moveCount = game.state().moveCount;
      cpu = BL.chessCpu.create({ game, seed: (play.seed + moveCount * 7919) >>> 0, maxDepth: bot ? bot.depth : 3 });
      cpuWait = 0; cpuThink = bot ? club.thinkTime(bot, moveCount) : 0;
      showGame();
    } else if (bot) cpuWait += dt;
    if (cpu) {
      const choice = cpu.step(CPU_SLICE);
      if (!choice) return;
      cpu = null; cpuChoice = choice;
    }
    if (bot && cpuWait < cpuThink) return;
    const c = cpuChoice;
    cpuChoice = null; cpuWait = 0;
    order(c.from, c.to, c.promo);
    if (bot) club.moved(bot);
  };
  const keep = () => {
    if (!world) return;
    world.chess = game && !game.state().result ? { snapshot: game.save(), seed: play.seed, side: play.side, captured: play.captured, player: play.player, table: play.table, bot: play.bot ? play.bot.id : null } : null;
  };

  // ---- the room's light ----
  const lightUp = elapsed => {
    const CM = BL.chessModels, L = renderOpts.lights, flames = room.flames, nt = CM.TORCHES.length;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i], k = BL.blaze.flare(elapsed, i * 1.7);
      f.node.scale.y = f.size * (1 + k); f.node.scale.x = f.node.scale.z = f.size * (1 - k * 0.4); f.node.glow = 1 + k * 1.5;
    }
    let n = 0;
    // The crystals over the board first, then the braziers by the stations, then the torches nearest the view.
    for (const l of CM.LAMPS) {
      const o = n++ * 8;
      L[o] = l.x; L[o + 1] = l.y; L[o + 2] = l.z; L[o + 3] = LAMP_REACH; L[o + 4] = LAMP[0]; L[o + 5] = LAMP[1]; L[o + 6] = LAMP[2]; L[o + 7] = 0;
    }
    for (let i = 0; i < CM.BRAZIERS.length; i++) {
      const f = flames[nt + i].node, o = n++ * 8, k = BL.blaze.flare(elapsed, (nt + i) * 1.7);
      L[o] = f.position.x; L[o + 1] = f.position.y + 0.6; L[o + 2] = f.position.z; L[o + 3] = BRAZIER_REACH * (1 + k * 0.4);
      L[o + 4] = FIRE[0] * 1.15; L[o + 5] = FIRE[1] * 1.15; L[o + 6] = FIRE[2] * 1.15; L[o + 7] = 0;
    }
    // The two tables' pendants nearest the view, so the fixed lights stay within the Low tier's ten.
    const cx = camera.target.x, cz = camera.target.z, G = BL.chessGallery.LIGHTS;
    let first = -1, second = -1, d1 = Infinity, d2 = Infinity;
    for (let i = 0; i < G.length; i++) {
      const d = (G[i].x - cx) ** 2 + (G[i].z - cz) ** 2;
      if (d < d1) { second = first; d2 = d1; first = i; d1 = d; } else if (d < d2) { second = i; d2 = d; }
    }
    for (let k = 0; k < 2; k++) {
      const l = G[k ? second : first], o = n++ * 8;
      L[o] = l.x; L[o + 1] = l.y; L[o + 2] = l.z; L[o + 3] = 12;
      L[o + 4] = 1.35; L[o + 5] = 1.14; L[o + 6] = 0.85; L[o + 7] = 0;
    }
    for (let i = 0; i < nt; i++) {
      const t = CM.TORCHES[i];
      torchDist[i] = (t.x - cx) * (t.x - cx) + (t.z - cz) * (t.z - cz);
      let j = i;
      while (j > 0 && torchDist[torchOrder[j - 1]] > torchDist[i]) { torchOrder[j] = torchOrder[j - 1]; j--; }
      torchOrder[j] = i;
    }
    for (let r = 0; r < nt && n < BL.glRenderer.POINT_LIGHT_CAPACITY; r++) {
      const i = torchOrder[r], f = flames[i].node, o = n++ * 8, k = BL.blaze.flare(elapsed, i * 1.7);
      L[o] = f.position.x; L[o + 1] = f.position.y + 0.3; L[o + 2] = f.position.z; L[o + 3] = TORCH_REACH * (1 + k * 0.5);
      L[o + 4] = FIRE[0]; L[o + 5] = FIRE[1]; L[o + 6] = FIRE[2]; L[o + 7] = 0;
    }
    renderOpts.lightCount = n;
  };
  // A lit square glows and wears a pulsing border: gold where the piece picked up can go, red where it takes.
  const glowSquares = elapsed => {
    const wave = Math.sin(elapsed * 5), pulse = 0.5 + wave * 0.2, ring = 1.1 + wave * 0.6, R = room.ringGeometry;
    // The last move played, or the one looked back at.
    const ply = play ? (play.view < 0 ? play.moves.length : play.view) : 0, last = ply ? play.moves[ply - 1] : null;
    const lastFrom = last ? last.from : -1, lastTo = last ? last.to : -1;
    for (let i = 0; i < 64; i++) {
      // A light square's pale slab blooms out at the dark ones' glow, so it takes a fifth of it.
      const tone = ((i & 7) + (i >> 3)) % 2 ? 0.2 : 1;
      room.squares[i].glow = tone * (i === selected ? 0.9 : legal[i] ? pulse : i === lastFrom || i === lastTo ? 0.2 : 0);
      const r = room.rings[i];
      r.visible = i === selected || legal[i] > 0;
      if (!r.visible) continue;
      r.geometry = i === selected ? R.pick : legal[i] === 2 ? R.take : R.move;
      r.glow = i === selected ? 1.3 : ring;
    }
  };
  // The square in front of the driven Ooga, else the one it stands on.
  const facing = cave => {
    const CM = BL.chessModels, p = cave.root.position, yaw = cave.root.rotation.y;
    ahead.x = p.x + Math.sin(yaw) * CM.SQUARE * 0.7; ahead.z = p.z + Math.cos(yaw) * CM.SQUARE * 0.7;
    const s = CM.squareAt(ahead.x, ahead.z);
    return s >= 0 ? s : CM.squareAt(p.x, p.z);
  };
  const stationNear = (x, z, reach) => {
    for (const s of BL.chessModels.STATIONS) if ((x - s.x) ** 2 + (z - s.stand) ** 2 < reach * reach) return s;
    return null;
  };
  const practiceNear = (x, z, reach) => {
    const G = BL.chessGallery, tables = G.TABLES;
    for (let i = 0; i < tables.length; i++) {
      G.toLocal(tables[i], x, z, local);
      if (Math.abs(local.x) < reach && Math.abs(local.z) < reach + 1.4) return i;
    }
    return -1;
  };
  // A table's view, from the side `side` plays (white's chair stands at the table's local +z).
  const tableView = (i, side) => {
    const t = BL.chessGallery.TABLES[i];
    presets.practice.target.x = t.x; presets.practice.target.z = t.z;
    presets.practice.yaw = t.yaw + (side === "b" ? Math.PI : 0);
    boardView = false; pilot.goPreset("practice"); hud.setDetachedView("practice", true); pilot.freeCursor();
    return true;
  };
  // At a table: a game of two regulars is watched; one waiting plays the visitor; an empty table is a game against
  // the house CPU. A game already under way at another table moves here only where nobody of the club sits.
  const practice = (i, square) => {
    const G = BL.chessGallery, t = G.TABLES[i], ours = !!play && play.table === i;
    if (running() && ours && square >= 0) return actAt(square);
    const players = ours ? null : club.playersAt(i);
    if (players) {
      hud.toast(`${players[0].display} and ${players[1].display} are playing`);
      G.toLocal(t, (people.player || avatar).root.position.x, (people.player || avatar).root.position.z, local);
      return tableView(i, local.z < 0 ? "b" : "w");
    }
    if (!running()) {
      const opp = club.claim(i);
      G.toLocal(t, (people.player || avatar).root.position.x, (people.player || avatar).root.position.z, local);
      begin(opp ? opp.side : local.z < 0 ? "b" : "w", undefined, i, opp ? opp.bot : null);
      if (opp) hud.toast(`${opp.bot.display} plays you`);
    } else if (!ours) {
      if (play.bot || club.waitingAt(i) || club.opponentAt(i)) { hud.toast("Finish the game you're playing first"); return play.table >= 0 ? tableView(play.table, play.side) : true; }
      if (play.table >= 0) club.release(play.table);
      club.claim(i);
      play.table = i; live(); showTable();
    }
    return tableView(i, play.side);
  };
  const useNear = (x, z, reach) => {
    const table = practiceNear(x, z, reach);
    if (table >= 0) return practice(table, -1);
    if (!running()) { const s = stationNear(x, z, reach); if (s) { action("start", s.side); return true; } return false; }
    return avatar ? actAt(facing(avatar)) : false;
  };
  const actLabel = drivenHere => {
    if (!drivenHere) return null;
    const p = drivenHere.root.position;
    const table = practiceNear(p.x, p.z, 2.4);
    if (table >= 0) {
      if (play && play.table === table) return "PRACTICE";
      if (club.playersAt(table)) return "WATCH";
      const taken = club.waitingAt(table) || club.opponentAt(table);
      return running() ? (play.bot || taken ? null : "PRACTICE") : taken ? "PLAY" : "PRACTICE";
    }
    if (!running()) return stationNear(p.x, p.z, 2.4) ? "PLAY CHESS" : null;
    if (!mayMove()) return null;
    const square = facing(drivenHere);
    if (square < 0) return null;
    if (selected >= 0 && legal[square]) return "MOVE";
    const v = game.state().board[square];
    return v && (v > 0) === (play.side === "w") ? square === selected ? "PUT DOWN" : "PICK UP" : selected >= 0 ? "PUT DOWN" : null;
  };
  const squarePick = i => ray => {
    if (ray.dy >= 0) return NaN;
    const CM = BL.chessModels, t = (CM.FLOOR + 0.05 - ray.oy) / ray.dy, half = CM.SQUARE / 2;
    const x = ray.ox + ray.dx * t, z = ray.oz + ray.dz * t, cx = ((i & 7) - 3.5) * CM.SQUARE, cz = (3.5 - (i >> 3)) * CM.SQUARE;
    return Math.abs(x - cx) <= half && Math.abs(z - cz) <= half ? t : NaN;
  };
  // The return mirror answers only through its own arch. Its broad sphere takes in the view by the entrance, where an
  // unrefined hit would come out behind the eye and win every press in the cave.
  const exitPick = ray => {
    const BM = BL.bifrostModels;
    if (ray.dz <= 1e-6) return NaN;
    const t = (BL.chessModels.EXIT_Z - ray.oz) / ray.dz, x = ray.ox + ray.dx * t, y = ray.oy + ray.dy * t;
    return t >= 0 && Math.abs(x) <= BM.WINDOW.halfW + BM.FRAME.band && y >= 0 && y <= BM.WINDOW_TOP + BM.FRAME.band ? t : NaN;
  };
  const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
  // The Board view's camera, every corner of the board on screen.
  const fitBoard = () => {
    const CM = BL.chessModels, frame = CM.BOARD_HALF + BOARD_FRAME, tops = 3.5 * CM.SQUARE + BOARD_TOPS;
    const c = camera.position, t = camera.target, B = presets.board;
    // Placed from the preset each frame, so a drag swings it live (a new look would cut the drag short).
    const sy = Math.sin(B.yaw), cy = Math.cos(B.yaw), sp = Math.sin(B.pitch), cp = Math.cos(B.pitch);
    // Back is from the board toward the eye; right is level across the view; up is right across the line of sight.
    const bx = sy * cp, by = sp, bz = cy * cp, rx = cy, rz = -sy, ux = -sy * sp, uy = cp, uz = -cy * sp;
    const aspect = renderer.size.width / Math.max(1, renderer.size.height);
    // How far off the line of sight the board and its tallest pieces stand, seen from the arc: up (low and high) and
    // across, as the tangents of their angles. Measured twice, the second time with the sight line through their middle.
    t.x = B.target.x; t.y = B.target.y; t.z = B.target.z;
    let need = 0;
    for (let pass = 0; pass < 2; pass++) {
      const vx = t.x + bx * BOARD_ARC, vy = t.y + by * BOARD_ARC, vz = t.z + bz * BOARD_ARC;
      let lo = Infinity, hi = -Infinity, wide = 0;
      for (let i = 0; i < 8; i++) {
        const h = i < 4 ? frame : tops, px = (i & 1 ? h : -h) - vx, py = CM.FLOOR + (i < 4 ? 0 : BOARD_TOP_Y) - vy, pz = (i & 2 ? h : -h) - vz;
        const depth = -(px * bx + py * by + pz * bz), up = (px * ux + py * uy + pz * uz) / depth;
        lo = Math.min(lo, up); hi = Math.max(hi, up); wide = Math.max(wide, Math.abs(px * rx + pz * rz) / depth);
      }
      const mid = (lo + hi) / 2 * BOARD_ARC;
      t.x += ux * mid; t.y += uy * mid; t.z += uz * mid;
      need = Math.max((hi - lo) / 2, wide / aspect) * BOARD_PAD;
    }
    // The real eye stands on the same line, under the ceiling overhead and between the board's rim and the stations
    // low down, so neither a station nor the visitor stands in front of the near rank.
    const shift = (t.x - B.target.x) * sy + (t.z - B.target.z) * cy;
    const dist = Math.min((BOARD_EYE_BACK - shift) / Math.max(cp, 1e-3), (CM.CEILING - 0.5 - t.y) / Math.max(sp, 1e-3));
    c.x = t.x + bx * dist; c.y = t.y + by * dist; c.z = t.z + bz * dist;
    // The projection divides by `k` times the real eye's depth plus `m D0`; with `m D0 / k` the distance on out to the
    // arc that is the far eye's depth, and `k` sets its lens to `need`.
    // A screen too narrow for the cave's own lens (a phone held upright) widens it, keeping `k` under 1 so the far eye
    // stays out on the arc.
    camera.fov = 2 * Math.atan(Math.max(Math.tan(FOV / 2), need / 0.7));
    const tanHalf = Math.tan(camera.fov / 2), k = Math.min(1, need / tanHalf), m = 1 - k, out = Math.max(0, BOARD_ARC - dist);
    camera.orthoMix = m; camera.orthoHeight = m > 1e-6 ? 2 * (out * k / m) * tanHalf : 0;
  };
  const tableTip = o => {
    if (running() && play.table === o.table) return BL.chessSim.algebraic(o.square);
    const players = club.playersAt(o.table), waiting = club.waitingAt(o.table) || club.opponentAt(o.table);
    return players ? `${players[0].display} vs ${players[1].display}` : waiting ? `${waiting.display} waits for a game` : "Play at this table";
  };
  const tapOwner = o => {
    if (o?.kind === "practice-table") return practice(o.table, o.square);
    if (o?.kind === "chess-ratings") { gallery.page(); return true; }
    if (o?.kind === "chess-piece") return o.piece.square >= 0 && actAt(o.piece.square);
    if (o?.kind === "chess-square") return actAt(o.square);
    if (o?.kind === "chess-exit") { leaveFloor(); return true; }
    return false;
  };
  // In combat the mouse is captured and a click is a weapon's press, and the cave parks every weapon: the press picks
  // what is under the reticle instead, and the click that captures a free cursor what the cursor was on.
  const clickAt = (x, y) => tapOwner(input.pick(x, y)?.owner);
  const reticleClick = down => {
    if (!down) return false;
    const r = document.getElementById("weapon-reticle").getBoundingClientRect();
    return clickAt(r.left + r.width / 2, r.top + r.height / 2);
  };

  const enter = ctx => {
    const CM = BL.chessModels, BM = BL.bifrostModels;
    world = ctx.world; go = ctx.go; ctxGame = ctx.game; leaving = false; boardView = false; actPrompt = false;
    if (ctx.from === "bifrost") document.querySelector('[data-intro="chess"]').hidden = true;
    root = S.createNode(); camera = S.createCamera({ fov: 55, near: 0.2, far: 120 });
    hud = BL.hud.create({ signal: ctx.signal, roster: BL.contributors.activeRoster });
    const hooks = {};
    renderer = ctx.renderer;
    input = BL.interact.create({ canvas: ctx.canvas, renderer: ctx.renderer, camera, hooks });
    pilot = BL.pilot.create({ carry: true, renderer: ctx.renderer, canvas: ctx.canvas, camera, hud, presets, landing: "entrance", pitch: [-0.1, 1.5], dist: [3, 24],
      follow: { y: 0.9, min: 3, max: 7, pitch: [0.25, 0.8] },
      clampTarget, clampCamera, observeOrbit: keepCameraInside, ceilingAt: () => CM.CEILING - 0.4, coarse: matchMedia("(pointer: coarse)").matches, mayPossess,
      primaryAction: reticleClick, captureClick: clickAt,
      // The Board view is played with the cursor, so combat leaves the mouse free there.
      lookClicks: () => boardView,
      close: { eyeHeight: 1.1, eyeRatio: 0.95, eyeForward: 0.16, pitch: [-1.35, 1.35], trailingDist: 4, orbitDist: 5, maxStep: 0.6, groundAt: (x, z) => CM.groundAt(x, z) } });
    Object.assign(hooks, pilot.hooks, {
      onHover: (hit, p) => {
        const o = hit?.owner;
        if (o?.kind === "chess-piece") hud.tooltip.show(`${CM.SIDES[o.piece.side].name} ${NAMES[o.piece.type]}`, p.x, p.y);
        else if (o?.kind === "chess-square") hud.tooltip.show(BL.chessSim.algebraic(o.square), p.x, p.y);
        else if (o?.kind === "practice-table") hud.tooltip.show(tableTip(o), p.x, p.y);
        else if (o?.kind === "chess-ratings") hud.tooltip.show("Character Elo", p.x, p.y);
        else if (o?.kind === "chess-exit") hud.tooltip.show("Back to ₿IFRÖST", p.x, p.y);
        else hud.tooltip.hide();
      },
      onTap: hit => { tapOwner(hit?.owner); },
      // The Board view is one framing of the whole board: the wheel and a pinch leave it be rather than end it.
      onZoom: (...zoom) => { if (!boardView || !pilot.looking) pilot.hooks.onZoom(...zoom); },
      onOrbit: (dx, dy) => {
        if (!boardView || !pilot.looking) { pilot.hooks.onOrbit(dx, dy); return; }
        if (!dy) return;
        presets.board.pitch = clamp(presets.board.pitch + dy * BOARD_TILT, BOARD_PITCH[0], BOARD_PITCH[1]);
      }
    });
    hud.setDestinations(Object.keys(VIEW_NAMES), VIEW_NAMES);
    hud.setAreaLabel("The Gambit Cave");
    hud.el.modeDestination.title = "The Gambit Cave · views";
    hud.el.modeDestinationLabel.textContent = "The Gambit Cave views. Press to cycle them";
    const presetView = name => {
      if (leaving || !VIEW_NAMES[name] || name === "board" && boardView && pilot.looking) return;
      boardView = name === "board";
      pilot.goPreset(name); hud.setDetachedView(name, true);
      if (boardView) pilot.freeCursor();
    };
    hud.onPreset(presetView);
    hud.onAction((a, v) => { if (a === "leave") leaveFloor(); else if (a === "reset-view") pilot.resetCamera(); else if (a === "act") pilot.action(); else if (a === "mode-preset") presetView(v); else if (!leaving && a.startsWith("mode-")) pilot.modeAction(a); });
    fx = BL.fx.create({ root, input, hooks, hud, game: ctx.game, world, renderer: ctx.renderer, camera, overlay: ctx.overlay, tickerAt: { x: 0, y: 6, z: CM.FRONT_Z + 1 } });
    room = CM.build(); S.addChild(root, room.root);
    gallery = BL.chessGallery.create(room.root, (node, owner) => { input.add(node, owner); targets.push(node); }, CM.REAR_WALL_Z, i => club.release(i));
    for (let i = 0; i < 64; i++) { input.add(room.squares[i], { kind: "chess-square", square: i, pickRay: squarePick(i) }); targets.push(room.squares[i]); }
    // The return mirror is set into the rear wall behind white's station, as the Ember Den's is.
    const face = BM.mirror(4), portalZ = CM.PORTAL_Z;
    const frame = S.createNode({ position: { x: 0, y: 0, z: portalZ }, rotation: { x: 0, y: Math.PI, z: 0 } });
    const stone = S.createNode({ geometry: BM.archStone() });
    const glass = S.createNode({ geometry: face.glass, position: { x: 0, y: 0, z: -BM.MIRROR_Z }, sightHidden: true, rippleTint: [0.3, 0.62, 1] });
    const label = BL.factoryModels.label("BIFROST", "", { height: 1.1 });
    const board = S.createNode({ position: { x: 0, y: BM.WINDOW_TOP + BM.FRAME.band + 1.15, z: portalZ - CM.REAR_WALL_Z + 0.07 } });
    S.addChild(board, S.createNode({ geometry: label.back }), S.createNode({ geometry: label.face }));
    S.addChild(frame, stone, S.createNode({ geometry: BM.archGlow(), sightHidden: true }), S.createNode({ geometry: face.backing }), glass, board);
    S.addChild(root, frame);
    const opening = { minX: -BM.WINDOW.halfW, maxX: BM.WINDOW.halfW, floorY: 0, ceilingY: BM.WINDOW_TOP };
    const phase = BL.labPhase.create(frame, { x: 0, z: portalZ, ry: Math.PI, floorY: 0, room: { w: 2 * BM.WINDOW.halfW, h: BM.WINDOW_TOP, from: 0, to: 1 } }, opening, -BM.MIRROR_Z, [0.3, 0.62, 1]);
    phase.node.visible = false;
    glass.mirrorRipples = phase.ripples;
    mirror = { phase, glass, body: BL.mirrorBody.create(glass, new Map()) };
    input.add(stone, { kind: "chess-exit", pickRay: exitPick }); targets.push(stone);
    audio = BL.chessAudio.create();
    pieces = BL.chessPieces.create({ root, fx, groundAt: () => CM.FLOOR, input, sound: audio.cue });
    const requested = new URLSearchParams(location.search).get("character");
    const name = [world.pilot, requested, BL.net.preferredCharacter()?.handle].find(n => BL.contributors.activeRoster.some(c => c.name === n && mayPick(c))) || (BL.contributors.activeRoster.find(mayPick) || BL.contributors.activeRoster[0]).name;
    world.pilot = null;
    // The visitor's weapons and rounds are the page's; the cave has none, so they wait parked until the Ooga leaves.
    const playerWorld = { level: 0, weapons: world.weapons, magazine: world.magazine };
    const walkable = (ax, az, bx, bz, y, height, actor) => CM.walkable(ax, az, bx, bz, y, height, actor) && !pieces.blockAt(ax, az, bx, bz, actor?.bodyRadius || 0.4);
    const shared = { root, input, hud, game: ctx.game, world: playerWorld, playerName: name, weaponsEnabled: true, fx, viewYaw: 0, outsideActors: () => remotes ? remotes.actors() : NO_ACTORS, outsideActorHeight: BL.remotePlayers.BODY_HEIGHT, groundAt: (x, z) => CM.groundAt(x, z), walkable, useNear };
    people = shared.crew = BL.crew.create(shared);
    world.weapons = playerWorld.weapons; world.magazine = playerWorld.magazine;
    pilot.bind(shared); avatar = people.cavemen.get(name);
    const inZ = CM.PORTAL_Z - 3.2;
    avatar.root.position.x = 0; avatar.root.position.y = avatar.baseY; avatar.root.position.z = inZ;
    avatar.root.rotation.y = Math.PI;
    pilot.arrive(avatar);
    people.parkWeapons(avatar);
    pilot.refreshCombat();
    pilot.navigate({ position: { x: 0, y: 0, z: inZ }, yaw: 0, pitch: 0.2, dist: 4 });
    keepCameraInside();
    unsubscribeAccount = BL.net.subscribe(accountChanged);
    remotes = BL.remotePlayers.create({ root, crew: people, fx, unarmed: true });
    footsteps = BL.footsteps.create();
    mirror.body.track(avatar.root, avatar.traits.height * 2, Math.max(avatar.headOpen.verts.length, avatar.headClosed.verts.length));
    // The club's regulars, a table kept for a game against one of them brought back from an earlier visit.
    const kept = world.chess, hold = kept && kept.table >= 0 ? { table: kept.table, bot: kept.bot ?? null, side: kept.side } : null;
    club = BL.chessClub.create({ root, fx, others: () => bodies, visitor: () => people.player ? people.player.root.position : null, gallery, hold });
    panel = BL.chessHud.create(action);
    if (world.chess) restore(world.chess); else idle();
    lightUp(0);
    scene.root = root; scene.camera = camera; scene.input = input;
    scene.debug = { camera, pilot, hud, crew: people, cavemen: people.cavemen, controls: pilot.controls, chess: {
      get game() { return game; }, get play() { return play; }, get selected() { return selected; }, legal, pieces, room, action, actAt, order, get audio() { return audio; },
      get cpu() { return cpu; }, get gameTime() { return gameTime; }, review, live, club, practice,
      // A position of the test's own, played as `side` (a mate in one, say).
      position: (fen, side = "w") => begin(side, fen)
    } };
  };
  const update = (dt, elapsed) => {
    pilot.readInput(dt);
    people.update(dt, elapsed);
    pilot.update(dt);
    if (boardView && pilot.player && !pilot.looking) {
      boardView = false;
      document.getElementById("weapon-reticle").hidden = !pilot.player.weapon.aiming;
    }
    // No crosshair over the board: it is played with the cursor.
    if (boardView) document.getElementById("weapon-reticle").hidden = true;
    if (boardView) fitBoard();
    else { camera.orthoMix = 0; camera.fov = FOV; }
    // The roof and the crystals stand between the Board view's eye and the board, so they are put away while it is up.
    for (let i = 0; i < room.lamps.length; i++) room.lamps[i].visible = !boardView;
    room.roof.visible = !boardView;
    keepCameraInside();
    const drivenHere = people.player;
    BL.net.setBody(drivenHere ? drivenHere.traits.name : null);
    if (drivenHere) { const p = drivenHere.root.position; BL.net.sendPose(p.x, p.y - drivenHere.baseY, p.z, drivenHere.root.rotation.y, null, 0, 0, BL.crew.visualState(drivenHere)); BL.net.setHealth(drivenHere.health.value, drivenHere.health.stunned); }
    remotes.update(dt);
    footsteps.update(drivenHere);
    // The club gives way to the visitor's Ooga and the other players.
    bodies.length = 0;
    if (drivenHere) { self.x = drivenHere.root.position.x; self.z = drivenHere.root.position.z; bodies.push(self); }
    for (let i = 0, list = remotes.actors(); i < list.length; i++) bodies.push(list[i]);
    club.update(dt);
    // Walked well away from a table whose game is over, the visitor lets it go.
    if (drivenHere && play && play.table >= 0 && !running()) {
      BL.chessGallery.toLocal(BL.chessGallery.TABLES[play.table], self.x, self.z, local);
      if (local.x * local.x + local.z * local.z > 64) { club.release(play.table); play.table = -1; play.bot = null; showTable(); }
    }
    mirror.phase.update(dt, elapsed); mirror.body.update(dt); mirror.body.time = mirror.phase.ripples.time;
    if (pilot.player && Math.abs(avatar.root.position.x) < BL.bifrostModels.WINDOW.halfW
      && avatar.root.position.z + avatar.bodyRadius > BL.chessModels.EXIT_Z && !leaving) leaveFloor();
    if (running()) {
      // The clocks run on the side to move's thinking alone: never while the pieces act a move out, nor through the
      // CPU's pause before it searches, only while the visitor may move or the CPU's search runs. `gameTime` only
      // stops, never jumps, so `move` and `advance` always see it rising.
      if (!play.paused && !pieces.busy() && (myTurn() || cpu || cpuChoice)) gameTime += dt;
      game.advance(gameTime * 1000);
      if (game.state().result) finished();
      else thinkCpu(dt);
      if (game) { const s = game.state(); panel.clocks(s.clocks.w, s.clocks.b, s.result ? null : s.turn); }
    }
    // The figures are heard from where the view looks, facing the way it looks: the Ooga, or the board from above.
    { const c = camera.position, t = camera.target; audio.listen(t.x, t.z, t.x - c.x, t.z - c.z); }
    pieces.update(dt, elapsed);
    glowSquares(elapsed);
    lightUp(elapsed);
    const label = actLabel(drivenHere);
    if (label) { hud.setAct(label); actPrompt = true; }
    else if (actPrompt) { actPrompt = false; pilot.showAct(); }
    S.stepTweens(dt); fx.update(dt, elapsed);
  };
  const extra = (c, project) => remotes.drawNames(c, project);
  const onKey = e => {
    if (BL.controls.matches(e, "view") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving && pilot.modeAction("mode-toggle")) { e.preventDefault(); return true; }
    // Escape only steps back: out of the resign question, the piece picked up, a look such as the Board view (back to
    // the Ooga's own view as it was), or a captured cursor. It never leaves the cave; the mirror and Leave do that.
    if (BL.controls.matches(e, "escape")) { if (panel.asking) panel.cancel(); else if (selected >= 0) { deselect(); showTable(); } else pilot.escape(); return true; }
    if (BL.controls.matches(e, "resetView") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return pilot.resetCamera();
    return false;
  };
  const leave = () => {
    // A search in progress holds the game mid-move, so it is let go before the game is saved.
    dropCpu(); deselect();
    keep();
    presets.board.yaw = 0; presets.board.pitch = BOARD_PITCH[1];
    world.pilot = pilot.player ? pilot.player.traits.name : null;
    unsubscribeAccount(); unsubscribeAccount = null; BL.net.setBody(null);
    remotes.dispose(); remotes = null; footsteps.dispose(); footsteps = null;
    club.dispose(); club = null;
    pieces.dispose(); audio.dispose(); audio = null;
    if (avatar) people.unparkWeapons(avatar);
    people.dispose(); fx.dispose(); pilot.dispose();
    for (const n of targets) input.remove(n); targets.length = 0;
    mirror.phase.dispose(); mirror.body.dispose(); mirror.glass.mirrorRipples = null;
    panel.dispose(); hud.dispose();
    while (root.children.length) S.removeChild(root, root.children[root.children.length - 1]);
    const count = input.targetCount; input.dispose();
    scene.input = scene.debug = null;
    hud = panel = pilot = fx = people = avatar = room = gallery = mirror = pieces = input = game = play = world = go = ctxGame = renderer = null;
    return { targets: count };
  };
  const liveGeometry = set => {
    if (room) set.add(room.ringGeometry.move).add(room.ringGeometry.take).add(room.ringGeometry.pick);
    if (pieces) pieces.liveGeometry(set); if (avatar) set.add(avatar.headOpen).add(avatar.headClosed); if (remotes) remotes.liveGeometry(set);
  };
  const stats = () => { let allNodes = 0, visibleNodes = 0; const walk = n => { allNodes++; for (const c of n.children) walk(c); }; walk(root); S.traverseVisible(root, () => visibleNodes++); return { allNodes, visibleNodes, targets: input.targetCount, tweens: S.tweenCount(), ...fx.stats(), ...pieces.stats(), ...club.stats(), ...(remotes ? remotes.stats() : {}) }; };
  // Voice zone: the Gambit Cave, a portal of its own off the ₿IFRÖST chamber.
  const scene = { id: "chess", wip: true, voiceZone: "chess-cavern", micKey: true, enter, update, overlay: dt => fx.drawOverlay(dt, extra), onKey, leave, liveGeometry, stats, renderOpts,
    onDonation(donation, counted = null) {
      ctxGame.recordDonation(donation, counted && counted.exact);
      world.level = Math.min(BL.pile.MAX_BANANAS, world.level + (counted ? counted.exact : BL.game.bananasFor(donation.sats)));
    }, root: null, camera: null, input: null, debug: null,
    agent: null, agentView: null, agentControls: null, agentHandoff: null, get inMotion() { return !!room; } };
  scene.prepare = () => { const loading = BL.deferred.load("chess"); return loading ? loading.then(() => null) : null; };
  scene.controlsHelp = touch => { const help = pilot.controlsHelp(touch); help.title = "The Gambit Cave · " + help.title; return help; };
  scene.controlsHelpHold = on => { pilot.controls.reset(); pilot.setMenuOpen(on, false); };
  BL.scenes.chess = scene;
})();
