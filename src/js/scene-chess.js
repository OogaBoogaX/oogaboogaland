(() => {
  "use strict";
  // Ooga's Gambit, off ₿IFRÖST's east window: a torch-lit cavern round a board of life-size caveman chess. The
  // visitor walks the board (or looks down on it from overhead) and plays the casual CPU; the game is this page's
  // own, and other players in the cave see the pieces stand in their starting files. The room's models, rules, CPU
  // and HUD are deferred on a hosted page and arrive in `prepare`. A game left unfinished is kept on `world.chess`
  // and picked up again on the next visit; its clocks run on this scene's own time, so nothing ticks while away.
  //
  // A game at a practice table is played as the club's house rules have it (chess-club.js): always two Oogas sitting
  // across from each other, the visitor's in its chair and a regular in the other, its clocks running only while both
  // sit. Walking up to a table opens its card (`tableCard`), which offers what the table allows: call a regular or wait
  // for a challenger at an empty one, play the regular waiting at one, and at one where two regulars play, watch,
  // play the winner, or a new game at a free table a regular goes to. The visitor's time control for it is chosen on
  // the card and kept in localStorage `ooga-chess-control`. Getting up mid-game adjourns it: both clocks stop and the
  // regular waits in its chair until the visitor sits back down (or resigns). A move at a table is acted out on it, the
  // mover's hand pressing the table's clock once the piece is down (chess-gallery.js), and the clock waits for that.
  const BL = window.BL, S = BL.scene;
  // The Overview looks down over the head of the stair into the pit; the board is sunk FLOOR (-4) under the entry floor.
  const presets = { entrance: { yaw: 0, pitch: 0.5, dist: 22, target: { x: 0, y: -2.5, z: 4 } },
    practice: { yaw: 0, pitch: 1.2, dist: 3, target: { x: -12.5, y: 0.84, z: 30 } },
    board: { yaw: 0, pitch: 1.48, dist: 10, target: { x: 0, y: -4, z: 0 } } };
  const VIEW_NAMES = { entrance: "Overview", board: "Board", practice: "Practice tables" };
  // The Board view frames the board's rim and letters (`BOARD_FRAME` past the board's edge, on the floor) and the tops of
  // its tallest corner pieces (`BOARD_TOPS` past the corner squares' middles, `BOARD_TOP_Y` up), with `BOARD_PAD` to spare.
  // A drag up or down there swings its eye along an arc `BOARD_ARC` out from the board, between `BOARD_PITCH`'s angles,
  // from straight down to low behind the pieces, refitted as it goes; a drag never turns it. The cave is too small for
  // an eye that far out, so the real one stands inside it (no further back than `BOARD_EYE_BACK` from the middle) and
  // the projection draws what the far one would see.
  const BOARD_PITCH = [0.12, 1.48], BOARD_TILT = 4e-3, BOARD_EYE_BACK = 15.4, BOARD_ARC = 30;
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
  let remotes = null, footsteps = null, audio = null, unsubscribeAccount = null, leaving = false, boardView = false, actPrompt = false, reticleHeld = false;
  // The game: this page's own, against the CPU. `side` is the visitor's; `gameTime` the scene's seconds while it runs.
  // Against a regular of the club (`play.bot`) the search runs at once and its move waits out the regular's own think
  // (`cpuThink`), the clock running all the while; against the house CPU it waits CPU_DELAY first.
  let play = null, cpu = null, cpuChoice = null, cpuWait = 0, cpuThink = 0, gameTime = 0, selected = -1, shownResult = null;
  // In check, reaching for a piece that cannot help the king pulses the king's square red (`kingAlarm` s left of it).
  const ALARM_TIME = 1.2;
  let kingAlarm = 0, kingAlarmAt = -1;
  // The coach of a coached game: a search of the position on the visitor's turn (`coach`, for the game and move count
  // in `coachGame` and `coachAt`), its window wide enough (COACH_SLACK) to score every sensible move exactly. Its best is
  // the hint (`hintFrom`, `hintTo`, whose landing pulses while that piece is picked up) and it grades the move made there.
  const COACH_DEPTH = 3, COACH_SLACK = 400, COACH_HELLO = "Your coach grades each move you make. Stuck? Ask for a hint.";
  let coach = null, coachGame = null, coachAt = -1, coachLine = COACH_HELLO, coachGrade = "", hintFrom = -1, hintTo = -1;
  // The legal moves' lists, made the first time a piece is picked up or a move written down (the rules arrive with
  // the deferred bundle).
  let moveList = null, noteList = null;
  // A takeback is free for UNDO_GRACE s after the visitor's own move (`play.grace`, counted down while the game is not
  // paused), so a piece let go on the wrong square costs nothing; any other costs the visitor UNDO_COST rating points.
  const UNDO_GRACE = 5, UNDO_COST = 8;
  const legal = new Uint8Array(64), targets = [], NO_ACTORS = [], NO_NOTES = [];
  const torchOrder = new Int8Array(32), torchDist = new Float32Array(32);
  const ahead = { x: 0, z: 0 }, local = { x: 0, z: 0 }, self = { x: 0, z: 0, radius: 0.45 }, bodies = [], spot = { x: 0, z: 0 };
  // The visitor's Ooga in its chair at a practice table, as the Ember Den seats its players: { table, k (0 white's
  // chair, 1 black's), cave, wait, armed }. Sat down, the pilot lets go of it and the scene poses it (`seatedPose`),
  // reading the controls itself meanwhile (the inactive pilot does not): once SEAT_SETTLE has passed, a movement (once
  // whatever was held to sit down has been let go), the act (Space, the pad's A, the act button) or Escape gets it up.
  let seated = null;
  const SEAT_SETTLE = 0.5, SIT_ARMS = -0.9, mo = { side: "", glide: -1, press: -1 };
  // The table the visitor waits at, sat for a regular to come or kept for them by one (-1 none), and the table whose
  // winner they wait to play (-1 none). The club keeps what each waits for; these are the visitor's side of it.
  let standHere = null, standOffer = null, pitWait = null;
  let waitAt = -1, queueAt = -1, cardTable = -1, cardMode = "";
  // A regular sat down across from the visitor waiting at `waitAt`, and asks whether they are ready: the game begins
  // on their word, and the regular gets up again after `READY_WAIT` seconds without it.
  let readyBot = null, readyT = 0;
  const READY_WAIT = 60;
  // Whoever sits down second at a practice table chooses the colours: a colour outright, or one of the other's two
  // fists, one hiding a Bone pawn and the other a Charcoal one. `choose` is the visitor sat down second, choosing
  // ({ table, bot }); `draw` the fists held out ({ table, bot, me: the visitor's own Ooga holds them, pick: the fist
  // chosen and bone: the one holding Bone, each the holder's own (0 right, 1 left), t: seconds in, open }). Held out
  // DRAW_HOLD (DRAW_THINK while a regular makes up its mind), then opened DRAW_OPEN, the pawns (`drawPawns`, Bone's
  // first) standing on the fists, before the game begins. The board turns so each colour plays from its chair.
  let choose = null, draw = null;
  const drawPawns = [], fistTargets = [null, null], DRAW_HOLD = 0.7, DRAW_THINK = 1.8, DRAW_OPEN = 2, DRAW_REACH = 0.35;
  const PICKED = ["That one!", "This one.", "Hmm... that one."];
  // The glowing arrows that lead the visitor to a table waiting for them (`guideTable`), on the scene's clock.
  let guideTime = 0, calm = false;
  // The table a table view looks down on, while that look lasts (-1 none).
  let lookAt = -1;
  // Seated at a practice table, the scene holds the camera itself (the pilot under `setExternalControl`), as the pit's
  // Board view does: `tableCam` is { mode, zoom, lookYaw, lookPitch, pitch, scale, on, eye and target eased }.
  // The seat view ("seat") looks through the Ooga's eyes at the board: the wheel draws it back a little behind and over
  // its head (`zoom`, 0 to 1, SEAT_BACK and SEAT_UP at 1) and a drag looks about (SEAT_LOOK). The Board button's view
  // ("over") looks down on the table from the visitor's side, the board and the table across in view (`fitTable`,
  // `scale` times that), a drag up or down tilting it between OVER_PITCH's angles as the pit's Board view tilts. Another view (the
  // Overview) lets go of the camera (`on` false) with the Ooga still in its chair.
  let tableCam = null;
  const tiltAt = { x: 0, z: 0 };
  // The Board button, which seated at a table reads as the view it switches to (`boardLabel` the words it shows).
  let boardButton = null, boardLabel = "Board";
  const SEAT_BACK = 0.95, SEAT_UP = 0.55, SEAT_LOOK = [0.75, 0.55], SEAT_TURN = 0.004, OVER_PITCH = [0.5, 1.5], OVER_SCALE = [0.6, 1.6];
  // The Board view tilts only for a drag that starts on open ground, its press at least TILT_CLEAR squares from every
  // piece on the table (`tiltOpen`, set at each press), so reaching for a piece never swings the board instead.
  const TILT_CLEAR = 0.75;
  let tiltOpen = true;
  // A table game starts in the Board view tilted this far (radians up from level), the far side of the board in view.
  const OVER_TILT = 1.1;
  const TABLE_REACH = 1.12, CAM_EASE = 10;
  const camEye = { x: 0, y: 0, z: 0 }, camAt = { x: 0, y: 0, z: 0 };
  // The time control chosen for the visitor's next game at a table (a `chessClub.CONTROLS` id).
  const CONTROL_KEY = "ooga-chess-control";
  let control = "blitz";
  const controlOf = id => BL.chessClub.CONTROLS.find(c => c.id === id) || BL.chessClub.HOUSE;
  const readControl = () => { try { const v = localStorage.getItem(CONTROL_KEY); if (v && BL.chessClub.CONTROLS.some(c => c.id === v)) control = v; } catch { /* storage unavailable */ } };
  const keepControl = () => { if (panel) panel.control(control); try { localStorage.setItem(CONTROL_KEY, control); } catch { /* the choice lasts the visit */ } };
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
  const dropCoach = (line = COACH_HELLO) => {
    if (coach) coach.cancel();
    coach = coachGame = null; coachAt = -1; hintFrom = hintTo = -1; coachLine = line; coachGrade = "";
  };
  // A few ms of the coach's search a frame on the visitor's turn; `settleCoach` finishes it at once (a hint asked for, a
  // move made before it was done) and returns it, or null where there is no coaching to be had.
  const stepCoach = budget => {
    if (!play || !play.coach || !running() || !myTurn() || play.view >= 0) return null;
    const moveCount = game.state().moveCount;
    if (!coach || coachGame !== game || coachAt !== moveCount) {
      if (coach) coach.cancel();
      coach = BL.chessCpu.create({ game, seed: 1, maxDepth: COACH_DEPTH, slack: COACH_SLACK, queenOnly: true });
      coachGame = game; coachAt = moveCount; hintFrom = hintTo = -1;
    }
    if (!coach.done) coach.step(budget);
    return coach;
  };
  const settleCoach = () => {
    const c = stepCoach(0);
    for (let n = 0; c && !c.done && n < 400; n++) c.step(25);
    return c && c.done ? c : null;
  };
  // The coach's word on the visitor's move from `from` to `to`, worked out before it is played.
  const gradeMove = (from, to, promo) => {
    const c = settleCoach(), r = c && c.rate(from, to, promo), best = c && c.best;
    if (!r || !best) return;
    const M = BL.chessCpu.MATE_BOUND, cap = v => v >= M ? 5000 : v <= -M ? -5000 : Math.max(-3000, Math.min(3000, v));
    const loss = cap(r.top) - cap(r.score), top = best.from === from && best.to === to && (best.promo || "q") === (promo || "q");
    const better = top ? "" : noteFor(game, best.from, best.to, best.promo || "q");
    const say = (line, grade) => { coachLine = line; coachGrade = grade; };
    if (top) say(r.top >= M ? "Best move: it leads to mate." : "Best move.", "good");
    else if (loss <= 20) say("Excellent move.", "good");
    else if (loss <= 60) say(`Good move. ${better} was a touch better.`, "good");
    else if (r.score <= -M && r.top > -M) say(`Blunder: that lets ${opponent()} mate. ${better} was better.`, "bad");
    else if (r.top >= M && r.score < M) say(`Missed a mate: ${better} wins by force.`, "bad");
    else if (loss <= 150) say(`Inaccuracy. ${better} was better.`, "slip");
    else if (loss <= 300) say(`Mistake. ${better} was better.`, "bad");
    else say(`Blunder. ${better} was much better.`, "bad");
    if (coachGrade === "bad") hud.toast(`Coach: ${coachLine}`);
  };
  const hint = () => {
    if (!play || !play.coach || !mayMove()) return;
    const c = settleCoach(), best = c && c.best;
    if (!best) return;
    hintFrom = best.from; hintTo = best.to;
    coachLine = `Hint: try ${noteFor(game, best.from, best.to, best.promo || "q")}.`; coachGrade = "";
    if (selected !== best.from) actAt(best.from);
  };
  const coachView = { text: "", grade: "", hint: false };
  const showCoach = () => {
    if (!play || !play.coach) { panel.coach(null); return; }
    coachView.text = coachLine; coachView.grade = coachGrade; coachView.hint = mayMove();
    panel.coach(coachView);
  };
  const alarmKing = () => {
    const k = play.side === "w" ? BL.chessSim.KING : -BL.chessSim.KING;
    kingAlarmAt = game.state().board.indexOf(k); kingAlarm = ALARM_TIME;
  };
  const opponent = () => play && play.bot ? play.bot.display : "The CPU";
  // A regular named with its rating, wherever the visitor chooses whom to play; the pit's CPU plays at CPU_RATING.
  const rated = m => `${m.display} (${m.rating})`;
  // Worked out on first use: the club's module is in the deferred group, not yet loaded when this shell is.
  let CPU = null;
  const cpuStrength = () => CPU || (CPU = BL.chessClub.strength(BL.chessClub.CPU_RATING));
  const deselect = () => { selected = -1; legal.fill(0); };
  const showTable = () => {
    if (!play) return;
    const board = play.view < 0 ? game.state().board : replay(play.view).state().board;
    gallery.display(play.table, board, selected, legal);
  };
  const showGame = () => {
    showWait();
    if (!play) return;
    const s = game.state();
    panel.update({ phase: s.result ? "over" : "playing", side: play.side, opponent: opponent(), turn: s.turn, thinking: !!(cpu || cpuChoice), check: !s.result && game.inCheck(),
      paused: play.paused, adjourned: adjourned() ? BL.chessGallery.WHERE[play.table] : "", undo: undoTo() >= 0, resume: play.view >= 0 && mayCut(), view: play.view, note: play.view > 0 ? play.notes[play.view - 1] : "" });
    gallery.match(play, opponent(), play.bot?.rating ?? BL.chessClub.CPU_RATING, s);
    panel.captured(play.captured);
    panel.moves(play.notes, play.view);
    showTable();
  };
  // What the visitor waits for at the tables, in the panel: written only when it changes (`waitKey`), checked each
  // frame, so a regular sitting down or a winner decided shows at once.
  let waitKey = -1;
  const MODES = ["", "call", "wait", "invite", "pick"];
  const showWait = () => {
    const pend = waitAt >= 0 ? club.pendingAt(waitAt) : null, bot = pend && pend.bot;
    const away = !!bot && (bot.state === "play" || bot.state === "over") && !!bot.seat && bot.seat.table !== waitAt;
    const key = waitAt + 1 + 10 * (queueAt + 1) + 80000 * (readyBot ? 1 : 0) + 100 * MODES.indexOf(pend ? pend.mode : "") + 1000 * (bot ? bot.index + 1 : 0) + 20000 * (pend && pend.seated ? 1 : 0) + 40000 * (seated ? 1 : 0)
      + 160000 * (choose ? 1 : 0) + 320000 * (draw ? 1 : 0) + 640000 * (away ? 1 : 0) + 1280000 * (draw && draw.pick < 0 ? 1 : 0);
    if (key === waitKey) return;
    waitKey = key;
    const W = BL.chessGallery.WHERE;
    if (draw && draw.pick < 0) { panel.wait({ text: `${draw.bot.display} holds out both fists. Click one (or press ← or →): the pawn in it is your colour.`, stop: "Stand up" }); return; }
    if (draw) { panel.wait({ text: draw.me ? `${draw.bot.display} picks one of your fists: whatever pawn it holds is their colour.` : `${draw.bot.display} opens their fists.`, stop: "Stand up" }); return; }
    if (choose) { panel.wait({ text: `${choose.bot.display} waits across from you. ${choose.again ? "A rematch" : "You sat down second"}: choose a colour, or one of their fists.`, ready: true, go: "Choose", stop: "Stand up" }); return; }
    if (readyBot && waitAt >= 0) { panel.wait({ text: `${rated(readyBot)} sits down across from you, ready to play ${controlOf(control).name}. Ready?`, ready: true, stop: "Not now" }); return; }
    if (queueAt >= 0) { panel.wait({ text: `You're next at ${W[queueAt]}: once its game ends, the winner plays you.`, call: false, stop: "Leave the line" }); return; }
    if (!pend) { panel.wait(null); return; }
    const here = !!seated && seated.table === waitAt;
    if (here && pend.mode === "pick") { panel.wait({ text: "Choose an Ooga to challenge. They come and sit down across from you.", ready: true, go: "Challenge…", stop: "Stop waiting" }); return; }
    const text = !here ? (bot && pend.seated ? `${bot.display} waits for you at ${W[waitAt]}. Follow the arrows and sit down.` : `${bot ? bot.display : "A regular"} is on the way to ${W[waitAt]} to meet you. Follow the arrows.`)
      : away ? `${bot.display} takes up your challenge and comes over once their game at ${W[bot.seat.table]} is over.`
      : pend.mode === "wait" ? (bot ? `${bot.display} takes up your challenge and comes over.` : "Waiting for a challenger. The next regular looking for a game sits down.")
        : bot ? `${bot.display} is coming over to play you.` : "Waiting for a regular to come free.";
    panel.wait({ text, call: here && pend.mode === "wait" && !bot, stop: here ? "Stop waiting" : "Cancel" });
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
    cancelDrag();
    clearPitGestures();
    deselect();
    play.view = ply;
    pieces.setup(replay(ply).state());
    showGame();
  };
  const live = () => {
    if (!play || play.view < 0) return;
    cancelDrag();
    clearCheer();
    play.view = -1;
    pieces.setup(game.state());
    showGame();
  };
  // The Board view looks down from the visitor's own side; a game that changes the side turns a Board view already up.
  const faceBoard = side => {
    presets.board.yaw = side === "b" ? Math.PI : 0;
    if (boardView) pilot.goPreset("board");
  };
  const pitView = () => {
    boardView = true; pilot.goPreset("board"); hud.setDetachedView("board", true); pilot.freeCursor();
  };
  let pitVisitor = null, housePlayer = null, wasInPit = false;
  const pitJoints = ["head", "armR", "armL", "forearmR", "forearmL"];
  const pitGestures = Array.from({ length: 2 }, () => ({
    time: -1, loss: false, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, posed: null, pose: new Float64Array(pitJoints.length * 3)
  }));
  const restorePitPose = g => {
    if (!g.posed) return;
    for (let i = 0; i < pitJoints.length; i++) {
      const node = g.posed[pitJoints[i]], j = i * 3;
      if (node) { const r = node.rotation; r.x = g.pose[j]; r.y = g.pose[j + 1]; r.z = g.pose[j + 2]; }
    }
    g.posed = null;
  };
  const clearPitGestures = () => {
    clearCheer();
    for (const g of pitGestures) { restorePitPose(g); g.time = -1; }
  };
  // The main board's celebration (`cheer`): a game there won, the winning side's king walks off the board up onto its
  // player's stand, to their right, takes their right hand in his left and lifts it high (his club kept down) while they
  // raise their other arm, and both look about, nodding, for CHEER.hold s; then the arms come down and the king walks
  // back to his square. The visitor's own Ooga, in the pit and not on its stand, walks there first; any move of theirs
  // lets it go (`out`), and the king lifts his hand beside where it would have stood all the same. The view looks at the
  // stand from over the board until they move. Posed over the crew's and the pieces' own poses each frame, and put back
  // at the top of the next (`restoreCheer`), as the pit's gestures are.
  // Nothing starts until the winning move has been acted out on the board and CHEER.beat more has passed, so it is seen.
  const CHEER = { gap: 1.05, rate: 5, hold: 5.5, walk: 6, arrive: 0.3, reach: 0.9, beat: 1 };
  let cheer = null;
  const cheerView = { yaw: 0, pitch: 0.3, dist: 7.5, target: { x: 0, y: 0, z: 0 } };
  const cheerSlots = Array.from({ length: 2 }, () => ({ parts: null, hx: 0, hy: 0, fl: 0, fr: 0, ql: new Float32Array(4), qr: new Float32Array(4) }));
  const cheerInverse = BL.math.mat4.create(), cheerAt = new Float32Array(3), shoulderP = new Float32Array(3), shoulderK = new Float32Array(3), cheerOut = new Float32Array(3);
  const restoreCheer = () => {
    for (const c of cheerSlots) {
      const p = c.parts;
      if (!p) continue;
      p.head.rotation.x = c.hx; p.head.rotation.y = c.hy;
      if (p.forearmL) p.forearmL.rotation.x = c.fl;
      if (p.forearmR) p.forearmR.rotation.x = c.fr;
      if (p.armL.quaternion === c.ql) p.armL.quaternion = null;
      if (p.armR.quaternion === c.qr) p.armR.quaternion = null;
      c.parts = null;
    }
  };
  const clearCheer = () => {
    restoreCheer();
    if (cheer && cheer.walking && people) people.steer(0, 0, 0, 0, 0);
    cheer = null;
  };
  const startCheer = (side) => {
    const st = BL.chessModels.STATIONS[side === "w" ? 0 : 1], CM = BL.chessModels, rx = -Math.cos(st.yaw), rz = Math.sin(st.yaw);
    const mine = side === play.side, me = mine ? people.player : null, p = me && me === pitVisitor ? me.root.position : null;
    const inPit = !!p && (CM.groundAt(p.x, p.z) < CM.FLOOR + 0.1 || !!CM.standAt(p.x, p.z));
    cheer = { side, station: st, yaw: st.yaw, px: st.x, pz: st.z, kx: st.x + rx * CHEER.gap, kz: st.z + rz * CHEER.gap, rx, rz,
      partner: mine ? (inPit ? me : null) : play.bot || housePlayer, mine, walking: inPit, out: mine && !inPit, walkT: 0,
      phase: "wait", t: 0, pw: 0, kw: 0, king: null };
  };
  // The view looks at the stand from over the board, the stand's own way round.
  const lookAtCheer = () => {
    const c = cheer, v = cheerView, CM = BL.chessModels;
    v.yaw = c.yaw; v.target.x = (c.px + c.kx) / 2; v.target.z = (c.pz + c.kz) / 2; v.target.y = CM.groundAt(c.px, c.pz) + 1.4;
    if (tableCam && tableCam.on) return;
    boardView = false;
    pilot.look(v);
  };
  // After the pilot reads the visitor's input: their Ooga walks itself to its stand, unless they move it themselves.
  const steerCheer = (dt) => {
    if (!cheer || !cheer.mine || cheer.out) return;
    if (pilot.controls.moving() || people.player !== cheer.partner) {
      if (cheer.walking) people.steer(0, 0, 0, 0, 0);
      cheer.walking = false; cheer.out = true;
      return;
    }
    if (!cheer.walking || cheer.phase === "wait") return;
    const p = cheer.partner.root.position, dx = cheer.px - p.x, dz = cheer.pz - p.z, d = Math.hypot(dx, dz);
    cheer.walkT += dt;
    if (d < CHEER.arrive || cheer.walkT > CHEER.walk) {
      people.steer(0, 0, 0, 0, 0);
      cheer.walking = false;
      if (d >= CHEER.arrive) cheer.out = true;
      return;
    }
    people.steer(dx / d, dz / d, 0, 1, 0, 1);
  };
  // A shoulder's place in the world, and how far its hand reaches there.
  const shoulder = (frame, arm, out) => { BL.math.mat4.transformPoint(out, frame.world, arm.position.x, arm.position.y, arm.position.z); };
  const reachOf = (rig, frame) => {
    const e = rig.elbow, w = frame.world;
    return (Math.hypot(e.y, e.z) + e.length) * rig.armScale * Math.hypot(w[0], w[1], w[2]);
  };
  // One arm's hand toward the world point (x, y, z), `w` of the way from hanging at its side, its elbow out to `px`.
  const raiseArm = (rig, frame, arm, forearm, q, sh, reach, x, y, z, w, px) => {
    const hx = sh[0], hy = sh[1] - reach * 0.95, hz = sh[2];
    BL.math.mat4.invert(cheerInverse, frame.world);
    BL.math.mat4.transformPoint(cheerAt, cheerInverse, hx + (x - hx) * w, hy + (y - hy) * w, hz + (z - hz) * w);
    BL.crew.reachArm(rig, arm, forearm, q, cheerAt[0], cheerAt[1], cheerAt[2], px, 0, -0.4);
  };
  const keepSlot = (slot, parts) => {
    slot.parts = parts; slot.hx = parts.head.rotation.x; slot.hy = parts.head.rotation.y;
    slot.fl = parts.forearmL ? parts.forearmL.rotation.x : 0; slot.fr = parts.forearmR ? parts.forearmR.rotation.x : 0;
  };
  const nod = (parts, t, w, seed) => {
    parts.head.rotation.y += w * 0.55 * Math.sin(t * 1.1 + seed);
    parts.head.rotation.x += w * 0.18 * Math.max(0, Math.sin(t * 6 + seed));
  };
  const stepCheer = (dt) => {
    if (!cheer) return;
    const c = cheer, CM = BL.chessModels;
    c.t += dt;
    if (c.phase === "wait") {
      // The game's last move acted out first, and a beat to see it.
      if (pieces.busy()) { c.t = 0; return; }
      if (c.t < CHEER.beat) return;
      c.king = pieces.kingOf(c.side);
      if (!c.king || !pieces.stroll(c.king, c.kx, c.kz, CM.groundAt(c.kx, c.kz), c.yaw)) { cheer = null; return; }
      c.phase = "walk"; c.t = 0;
      lookAtCheer();
    }
    const k = c.king;
    if (c.phase === "walk" && !pieces.walking(k)) { c.phase = "raise"; c.t = 0; }
    else if (c.phase === "raise" && c.t >= CHEER.hold) { c.phase = "lower"; c.t = 0; }
    else if (c.phase === "lower" && c.kw < 0.02) {
      CM.squareCenter(k.square, spot);
      pieces.stroll(k, spot.x, spot.z, CM.FLOOR);
      c.phase = "back"; c.t = 0;
    } else if (c.phase === "back" && !pieces.walking(k)) { cheer = null; return; }
    const partner = c.out ? null : c.partner;
    // Joined: on the stand and done walking (the visitor's Ooga), or an opponent standing there all along.
    const joined = !!partner && !c.walking && partner.root.visible;
    const up = c.phase === "raise", e = Math.min(1, dt * CHEER.rate);
    c.kw += ((up ? 1 : 0) - c.kw) * e;
    c.pw += ((up && joined ? 1 : 0) - c.pw) * e;
    if (c.kw < 0.01 && c.pw < 0.01) return;
    const K = k.man, KP = K.parts, frameK = K.root;
    S.updateWorld(k.root);
    shoulder(frameK, KP.armL, shoulderK);
    const reachK = reachOf(K, frameK);
    // Where the joined hands meet: over the middle of the two shoulders, as high as both arms reach.
    let mx = shoulderK[0] - c.rx * 0.35 * reachK, my = shoulderK[1] + CHEER.reach * reachK, mz = shoulderK[2] - c.rz * 0.35 * reachK;
    const P = partner && c.pw > 0.01 ? partner.parts : null;
    let reachP = 0;
    if (P) {
      if (partner.elbow && P.forearmR && P.forearmL) partner.root.rotation.y = c.yaw;
      S.updateWorld(partner.root);
      shoulder(partner.root, P.armR, shoulderP);
      reachP = reachOf(partner, partner.root);
      const dh = Math.hypot(shoulderK[0] - shoulderP[0], shoulderK[2] - shoulderP[2]) / 2, top = (s, r) => s + Math.sqrt(Math.max(0, (CHEER.reach * r) ** 2 - dh * dh));
      mx = (shoulderK[0] + shoulderP[0]) / 2; mz = (shoulderK[2] + shoulderP[2]) / 2;
      my = Math.min(top(shoulderP[1], reachP), top(shoulderK[1], reachK));
    }
    if (c.kw > 0.01 && K.elbow && KP.forearmL) {
      keepSlot(cheerSlots[0], KP);
      raiseArm(K, frameK, KP.armL, KP.forearmL, cheerSlots[0].ql, shoulderK, reachK, mx, my, mz, c.kw, 1);
      nod(KP, c.t, c.kw, 0);
    }
    if (P && partner.elbow && P.forearmR && P.forearmL) {
      const slot = cheerSlots[1];
      keepSlot(slot, P);
      raiseArm(partner, partner.root, P.armR, P.forearmR, slot.qr, shoulderP, reachP, mx, my, mz, c.pw, -1);
      // The other arm straight up and a little out, away from the king.
      shoulder(partner.root, P.armL, cheerOut);
      raiseArm(partner, partner.root, P.armL, P.forearmL, slot.ql, cheerOut, reachP, cheerOut[0] - c.rx * 0.3 * reachP, cheerOut[1] + CHEER.reach * reachP, cheerOut[2] - c.rz * 0.3 * reachP, c.pw, 1);
      nod(P, c.t, c.pw, 1.7);
    }
  };
  const placeOnStand = (cave, station) => {
    const p = cave.root.position;
    p.x = station.x; p.z = station.z; p.y = cave.baseY + BL.chessModels.groundAt(p.x, p.z);
    cave.root.rotation.y = station.yaw;
  };
  const placePitPlayers = (visitor, moveVisitor) => {
    pitVisitor = visitor;
    const stations = BL.chessModels.STATIONS;
    if (moveVisitor) placeOnStand(visitor, stations[play.chair]);
    const opposite = stations[1 - play.chair];
    if (play.bot) { club.occupyPit(play.bot, opposite); return; }
    if (!housePlayer) {
      housePlayer = BL.models.caveman(BL.contributors.traitsFor("cpu/oogas-gambit"));
      for (const name of ["gun", "club", "snack", "jetpack", "jetFlame"]) {
        if (housePlayer.parts[name]) housePlayer.parts[name].visible = false;
      }
      housePlayer.baseY = housePlayer.root.position.y;
      S.addChild(root, housePlayer.root);
    }
    placeOnStand(housePlayer, opposite);
    housePlayer.root.visible = true;
  };
  const pitGesture = (side, from, to) => {
    if (!play || play.table >= 0 || play.letGo || play.view >= 0) return;
    const g = pitGestures[side === "w" ? 0 : 1], CM = BL.chessModels;
    g.time = 0; g.loss = from === undefined;
    if (!g.loss) { CM.squareCenter(from, g.from); CM.squareCenter(to, g.to); }
  };
  const stepPitGestures = dt => {
    if (!play || play.table >= 0 || play.view >= 0) return;
    const own = play.side === "w" ? 0 : 1;
    for (let i = 0; i < pitGestures.length; i++) {
      const g = pitGestures[i], carried = i === own && drag.on && drag.table < 0 && drag.lifted ? pieces.heldPiece : null;
      if (g.time < 0 && !carried) continue;
      const t = g.time, duration = g.loss ? 1.65 : 1.45;
      if (t >= 0) g.time = t + dt >= duration ? -1 : t + dt;
      const cave = i === own ? pitVisitor : play.bot || housePlayer;
      if (!cave?.root.visible) continue;
      const weight = carried ? 1 : Math.min(1, (t + dt) / 0.18, (duration - t) / 0.38);
      const p = g.posed = cave.parts;
      for (let j = 0; j < pitJoints.length; j++) {
        const node = p[pitJoints[j]], k = j * 3;
        if (node) { const r = node.rotation; g.pose[k] = r.x; g.pose[k + 1] = r.y; g.pose[k + 2] = r.z; }
      }
      const head = p.head.rotation;
      if (g.loss && !carried) {
        // Both fists come up, then fall as the player shakes their head at the loss.
        const raise = weight * (1 - clamp((t - 0.55) / 0.62, 0, 1));
        p.armR.rotation.x -= 2 * raise; p.armL.rotation.x -= 2 * raise;
        p.armR.rotation.z -= 0.32 * raise; p.armL.rotation.z += 0.32 * raise;
        if (p.forearmR) p.forearmR.rotation.x -= 0.6 * raise;
        if (p.forearmL) p.forearmL.rotation.x -= 0.6 * raise;
        head.x += 0.45 * weight; head.y += 0.5 * Math.sin(t * 16) * weight;
        continue;
      }
      // Follow a piece in hand. Once a move starts, sweep from its starting square to its destination.
      const target = carried || g.to;
      const sweep = carried ? 1 : clamp((t - 0.18) / 0.68, 0, 1), pos = cave.root.position;
      const x = g.from.x + (target.x - g.from.x) * sweep - pos.x;
      const z = g.from.z + (target.z - g.from.z) * sweep - pos.z;
      const y = carried ? carried.y + carried.height * 0.55 : BL.chessModels.FLOOR;
      const facing = cave.root.rotation.y, yaw = Math.atan2(x, z) - facing;
      const aim = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const right = (target.x - pos.x) * Math.cos(facing) - (target.z - pos.z) * Math.sin(facing) < 0;
      const shoulder = right ? p.armR : p.armL, arm = shoulder.rotation, forearm = right ? p.forearmR : p.forearmL;
      const pitch = -Math.atan2(Math.hypot(x, z), pos.y + shoulder.position.y - y);
      arm.x += (pitch - arm.x) * weight;
      arm.y += (clamp(aim, -1.3, 1.3) - arm.y) * weight;
      arm.z *= 1 - weight;
      if (forearm) forearm.rotation.x *= 1 - weight;
      head.y += (clamp(aim, -0.75, 0.75) - head.y) * weight;
      head.x += 0.18 * weight;
    }
  };
  const begin = (side, fen, table = -1, bot = null, timing = null) => {
    cancelDrag();
    pitWait = null;
    clearPitGestures();
    pitVisitor = null;
    if (housePlayer) housePlayer.root.visible = false;
    if (table >= 0 || !bot) club.clearPit();
    dropCpu(); deselect();
    if (play && play.table >= 0 && play.table !== table) club.release(play.table);
    dropWaits(table);
    if (seated && seated.table !== table) standUp();
    // A choice of colours or a draw still held there is over: this game is the one played.
    if (choose || draw) { choose = draw = null; hidePawns(); }
    gameTime = 0;
    game = BL.chessSim.create(0, fen, timing);
    // At a table the visitor plays from the chair they sit in, the board turned so their colour plays from it.
    const chair = table >= 0 && seated && seated.table === table ? seated.k : side === "b" ? 1 : 0;
    if (table >= 0) gallery.orient(table, (side === "b" ? 1 : 0) !== chair);
    play = { side, chair, table, bot, player: fen ? null : (people.player || avatar).traits.name, seed: seedFrom(), captured: freshCaptured(), start: fen || BL.chessSim.START, moves: [], notes: [], view: -1, paused: false,
      control: timing && timing.id || null, coach: !!(timing && timing.coach) };
    dropCoach(); kingAlarm = 0;
    pieces.setup(game.state());
    faceBoard(side);
    if (table < 0) {
      placePitPlayers(people.player || avatar, true);
      pitView();
    }
    // Every game at a table starts looking down on it, tilted.
    if (table >= 0 && seated && seated.table === table && tableCamOn("over")) { tableCam.pitch = OVER_TILT; tableCam.scale = 1; }
    shownResult = null; panel.results(null); showGame();
  };
  const restore = saved => {
    dropCpu();
    gameTime = 0;
    game = BL.chessSim.load(saved.snapshot, gameTime * 1000);
    const chair = saved.chair ?? (saved.side === "b" ? 1 : 0);
    if (saved.table >= 0) gallery.orient(saved.table, (saved.side === "b" ? 1 : 0) !== chair);
    play = { side: saved.side, chair, table: saved.table ?? -1, bot: club.byId(saved.bot), player: saved.player === undefined ? avatar.traits.name : saved.player, seed: saved.seed, captured: saved.captured, start: saved.snapshot.start, moves: [], notes: [], view: -1, paused: !!saved.paused,
      control: saved.control || null, coach: !!saved.coach, grace: saved.grace || 0 };
    dropCoach(); kingAlarm = 0;
    if (play.table < 0) placePitPlayers(people.player || avatar, false);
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
    cancelDrag();
    if (play && play.table < 0) club.clearPit();
    else if (play) {
      const held = choose || draw;
      if (waitAt !== play.table && !(seated && seated.table === play.table) && !(held && held.table === play.table)) gallery.display(-1);
    }
    clearPitGestures();
    pitVisitor = null;
    if (housePlayer) housePlayer.root.visible = false;
    dropCpu(); deselect();
    game = null; play = null; shownResult = null;
    dropCoach(); kingAlarm = 0;
    pieces.setup(BL.chessSim.create(0).state());
    panel.results(null); panel.first(-1); panel.update({ phase: "idle", side: "w", turn: "w", thinking: false, check: false });
    gallery.match(null);
    panel.captured(freshCaptured());
    panel.moves(NO_NOTES, -1);
    showWait();
  };
  const running = () => !!game && !game.state().result;
  const myTurn = () => running() && game.state().turn === play.side;
  // A game at a practice table, and whether the visitor sits at it; one that runs with the visitor up is adjourned.
  const atTable = () => !!play && play.table >= 0;
  const seatedHere = () => !!seated && atTable() && seated.table === play.table;
  const adjourned = () => atTable() && running() && !seatedHere();
  // The visitor may pick up a piece: their turn, the game not paused or adjourned, the board as it stands now.
  const mayMove = () => myTurn() && !play.paused && play.view < 0 && !adjourned() && !(atTable() && gallery.animating(play.table));
  // Whatever the visitor waits for at the tables let go, but at table `keep` (the one a game begins at).
  const letTableGo = () => { play.table = -1; play.bot = null; play.letGo = true; showGame(); };
  const dropWaits = (keep = -1) => {
    const held = choose || draw;
    if (held && held.table !== keep) { choose = draw = null; hidePawns(); if (!(atTable() && play.table === held.table)) club.release(held.table); }
    if (waitAt >= 0 && waitAt !== keep && !(atTable() && play.table === waitAt)) club.release(waitAt);
    if (waitAt !== keep) { waitAt = -1; readyBot = null; if (gallery) gallery.beacon(-1); }
    if (queueAt >= 0) { club.queue(queueAt, false); queueAt = -1; }
  };
  const RESULT_WORDS = { mate: "Checkmate", stalemate: "Stalemate", fifty: "Fifty quiet moves", threefold: "Threefold repetition", material: "Not enough to mate", flag: "Out of time", resign: "Resigned", abort: "Game aborted" };
  const finished = () => {
    const r = game.state().result;
    if (!r || shownResult) return;
    shownResult = r;
    cancelDrag();
    // An aborted game (a first move not made in time) is no game: nobody's rating moves.
    const aborted = r.kind === "abort", mine = aborted && game.state().turn === play.side;
    // A coached game is never rated.
    if (play.player && !aborted && !play.coach) play.award = gallery.result(play.player, r.winner ? Number(r.winner === play.side) : 0.5, play.bot ? play.bot.rating : BL.chessClub.CPU_RATING);
    dropCpu(); deselect();
    const words = RESULT_WORDS[r.kind] || r.kind, won = r.winner === play.side;
    hud.toast(aborted ? `${words} · ${mine ? "you didn't" : `${opponent()} didn't`} make a first move in time` : r.winner ? `${words} · ${won ? "you win" : (play.bot ? play.bot.display : "the CPU") + " wins"}` : `${words} · a draw`);
    // An aborted game is no game to the regular either: nothing said for it (`undefined`), as for neither a win nor a draw.
    if (play.bot && play.table >= 0) club.finished(play.table, aborted ? undefined : r.winner ? !won : null);
    panel.first(-1);
    if (r.winner && play.table < 0 && !play.letGo && play.view < 0) startCheer(r.winner);
    panel.results({ kind: r.kind, winner: r.winner, side: play.side, words, opponent: opponent(), me: play.player ? BL.characters.displayOf(play.player) : "", mine, table: play.table >= 0 });
    showGame();
  };
  // The one way a move is made: the sim checks it and plays it, then the figures act it out from its record.
  const order = (from, to, promo = "q") => {
    if (play.coach && game.state().turn === play.side && play.view < 0) gradeMove(from, to, promo);
    hintFrom = hintTo = -1;
    const note = noteFor(game, from, to, promo);
    const record = game.move(gameTime * 1000, from, to, promo);
    if (!record) throw new Error(`chess: ${BL.chessSim.algebraic(from)}${BL.chessSim.algebraic(to)} refused`);
    if (record.captured) play.captured[record.piece > 0 ? "w" : "b"][Math.abs(record.captured)]++;
    play.moves.push({ from, to, promo }); play.notes.push(note + checkMark(game));
    if ((record.piece > 0) === (play.side === "w")) play.grace = UNDO_GRACE;
    // Looking back, the figures keep the old position; the move is acted out only on the board as it stands, and at a
    // practice table on the table too, its mover's hand pressing the clock.
    if (play.view < 0) { pieces.enqueue(record); if (play.table >= 0) gallery.move(play.table, record, game.state().board); }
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
      if (!n) {
        showTable();
        if (game.inCheck()) { alarmKing(); hud.hint("Your king is in check · that piece can't save it"); }
        else hud.hint("That piece has nowhere to go");
        return true;
      }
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
  // game has ended, but for a lost flag: the clocks keep the time already spent. A takeback within UNDO_GRACE (5 s) of the visitor's own move is free; any later one costs UNDO_COST (8) rating points. The game is rebuilt from its own
  // snapshot cut short, and the figures stand at once where it now stands.
  const turnAt = ply => (ply + (play.start.split(/\s+/)[1] === "b" ? 1 : 0)) % 2 ? "b" : "w";
  const mayCut = () => !!play && !!game && !play.letGo && game.state().result?.kind !== "flag";
  // A finished table game the visitor has left: the table is let go (`showTable` showing none any more releases it to
  // the club), and the game is never cut back, since its regular has gone.
  // The clocks cut back to `ply` keep the time spent thinking, the increments of the moves taken back given up: false
  // where that leaves either side no time, so no takeback is offered.
  const cutClocks = (clocks, inc, ply) => {
    const removed = play.moves.length - ply, first = turnAt(ply), other = first === "w" ? "b" : "w";
    clocks[first] -= Math.ceil(removed / 2) * inc;
    clocks[other] -= Math.floor(removed / 2) * inc;
    return clocks.w > 0 && clocks.b > 0;
  };
  const left = { w: 0, b: 0 };
  const undoTo = () => {
    if (!mayCut()) return -1;
    let ply = play.moves.length - 1;
    if (ply >= 0 && turnAt(ply) !== play.side) ply--;
    if (ply < 0) return ply;
    const s = game.state();
    left.w = s.clocks.w; left.b = s.clocks.b;
    return cutClocks(left, s.inc, ply) ? ply : -1;
  };
  const cutTo = (ply, words) => {
    if (!mayCut() || ply < 0 || ply >= play.moves.length) return;
    const snap = game.save();
    if (!cutClocks(snap.clocks, snap.inc, ply)) {
      hud.hint("Too little time left to take back those moves");
      return;
    }
    const free = play.grace > 0 && ply === undoTo();
    play.grace = 0;
    cancelDrag();
    clearPitGestures();
    dropCpu(); deselect();
    { const held = choose || draw; if (held) { choose = draw = null; hidePawns(); if (held.table !== play.table) club.release(held.table); } }
    snap.moves.length = ply; snap.result = null; snap.firstElapsed = 0;
    game = BL.chessSim.load(snap, gameTime * 1000);
    if (play.coach) dropCoach();
    if (play.award) { gallery.undoResult(play.player, play.award); play.award = null; }
    if (!free && play.player && !play.coach) { gallery.penalize(play.player, UNDO_COST); words += ` · ${UNDO_COST} rating points`; }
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
    if (name === "start") { if (!running()) begin(value === "b" ? "b" : "w", undefined, -1, null, controlOf(control)); return; }
    if (name === "hint") { hint(); return; }
    if (name === "again") {
      // A table game the visitor has left is played again only by sitting at a table, never in the pit.
      if (play && play.letGo) { panel.results(null); hud.hint("Sit at a practice table to play a regular again"); return; }
      const table = play ? play.table : -1;
      if (table < 0) { begin(play ? play.side : "w", undefined, -1, play?.bot, controlOf(play?.control || control)); return; }
      // At a table: the regular still there plays again, else one is called over, the visitor in their chair.
      if (!seated || seated.table !== table) { hud.hint(`Sit at ${BL.chessGallery.WHERE[table]} to play again`); return; }
      // A rematch: the visitor chooses the colours again, outright or by a fist.
      const opp = club.claim(table);
      if (opp) { panel.results(null); choose = { table, bot: opp.bot, again: true }; colourCard(table); showGame(); }
      else { gallery.display(-1); idle(); waitFor(table, "call"); }
      return;
    }
    if (name.startsWith("table-") || name === "control" || name === "wait-call" || name === "wait-stop" || name === "wait-ready") { tableAction(name, value); return; }
    if (name === "resign") {
      if (!running()) return;
      game.resign(play.side, gameTime * 1000); finished();
      // Resigned from away from its table, the game is let go there at once.
      if (atTable() && !seatedHere()) letTableGo();
      return;
    }
    if (name === "undo") { cutTo(undoTo(), "Move taken back"); return; }
    if (name === "resume") { if (play && play.view >= 0) cutTo(play.view, "Playing on from there"); return; }
    // Done with a finished game: up from its chair and its table let go, and the board and panel cleared for the next.
    if (name === "close") {
      if (play && !running()) { if (play.table >= 0 && seated) standUp(); idle(); } else panel.results(null);
      return;
    }
    if (name === "pause") { if (running() && !adjourned()) { play.paused = !play.paused; if (play.paused) { cancelDrag(); deselect(); } showGame(); } return; }
    if (name === "view") { if (play) review(Number(value)); return; }
    if (name === "step") { if (play) review(Math.max(0, (play.view < 0 ? play.moves.length : play.view) + Number(value))); return; }
    if (name === "live") { live(); return; }
    if (name === "exit") leaveFloor();
  };
  // The CPU: a fresh search each turn, sliced a few milliseconds a frame, its move ordered once and the search let go.
  // Its move waits for the figures (the board's theatre in the pit, a table's own show at a table) and for a game
  // adjourned to go on; a regular thinks no longer than its clock allows.
  const showing = () => atTable() ? gallery.animating(play.table) : pieces.busy();
  const thinkCpu = dt => {
    if (!running() || myTurn() || play.paused || adjourned()) return;
    const bot = play.bot;
    if (!cpu && !cpuChoice) {
      if (showing()) { cpuWait = 0; return; }
      if (!bot && (cpuWait += dt) < CPU_DELAY) return;
      const s = game.state(), moveCount = s.moveCount;
      cpu = BL.chessCpu.create({ game, seed: (play.seed + moveCount * 7919) >>> 0, maxDepth: bot ? bot.depth : cpuStrength().depth, slack: bot ? bot.slack : cpuStrength().slack });
      cpuWait = 0; cpuThink = bot ? club.thinkTime(bot, moveCount, s.clocks[s.turn], s.inc) : 0;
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
  };
  const keep = () => {
    if (!world) return;
    world.chess = game && !game.state().result ? { snapshot: game.save(), paused: play.paused, seed: play.seed, side: play.side, chair: play.chair, captured: play.captured, player: play.player, table: play.table, bot: play.bot ? play.bot.id : null, control: play.control, coach: play.coach, grace: play.grace || 0 } : null;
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
      L[o + 4] = 0.7; L[o + 5] = 0.59; L[o + 6] = 0.44; L[o + 7] = 0;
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
  // All legal moves remain marked. Only the current legal landing pulses, on the board being played.
  const glowSquares = elapsed => {
    const table = play ? play.table : -1, pit = table < 0;
    const over = drag.on ? (drag.moved && drag.table === table ? drag.destination : -1) : hoverTable === table ? hoverSquare : -1;
    const destination = selected < 0 || !mayMove() ? -1 : legal[over] ? over : selected === hintFrom && legal[hintTo] ? hintTo : -1;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5), R = room.ringGeometry;
    gallery.destination(pit ? -1 : destination, pulse);
    // The king's alarm: three red pulses fading over ALARM_TIME.
    const ak = kingAlarm / ALARM_TIME, alarm = kingAlarm > 0 ? ak * (0.5 - 0.5 * Math.cos((1 - ak) * Math.PI * 6)) : 0;
    gallery.warn(pit || !alarm ? -1 : kingAlarmAt, alarm);
    const ply = play && pit ? (play.view < 0 ? play.moves.length : play.view) : 0, last = ply ? play.moves[ply - 1] : null;
    const lastFrom = last ? last.from : -1, lastTo = last ? last.to : -1;
    for (let i = 0; i < 64; i++) {
      const light = ((i & 7) + (i >> 3)) % 2, picked = pit && i === selected, move = pit && legal[i];
      const landing = pit && i === destination, tone = light ? 0.22 : 1.85;
      const slab = room.squares[i];
      slab.glow = tone * (landing ? 0.25 + 0.75 * pulse : picked ? 0.9 : move ? 0.5 : i === lastFrom || i === lastTo ? 0.2 : 0);
      slab.highlight = landing ? (light ? 0.45 : 1) * pulse : move && !light ? 0.18 : 0;
      const r = room.rings[i], warned = pit && alarm > 0 && i === kingAlarmAt;
      r.visible = !!(picked || move || warned);
      if (!r.visible) continue;
      if (warned) { r.geometry = R.alarm; r.glow = 0.2 + 1.6 * alarm; continue; }
      r.geometry = picked ? R.pick : move === 2 ? R.take : R.move;
      r.glow = landing ? 0.15 + 0.85 * pulse : picked ? 1.3 : 0.45;
    }
  };
  // The square in front of the driven Ooga, else the one it stands on.
  const facing = cave => {
    const CM = BL.chessModels, p = cave.root.position, yaw = cave.root.rotation.y;
    ahead.x = p.x + Math.sin(yaw) * CM.SQUARE * 0.7; ahead.z = p.z + Math.cos(yaw) * CM.SQUARE * 0.7;
    const s = CM.squareAt(ahead.x, ahead.z);
    return s >= 0 ? s : CM.squareAt(p.x, p.z);
  };
  const practiceNear = (x, z, reach) => {
    const G = BL.chessGallery, tables = G.TABLES;
    for (let i = 0; i < tables.length; i++) {
      G.toLocal(tables[i], x, z, local);
      if (Math.abs(local.x) < reach && Math.abs(local.z) < reach + 1.4) return i;
    }
    return -1;
  };
  // The seated pose over the crew's, every frame it sits: the hip where its chair now stands (sliding in under it), the
  // thighs over the seat and the shins folded down (crew.js `bendKnees`), the arms forward to the table.
  const seatedPose = cave => {
    const G = BL.chessGallery, p = cave.parts;
    gallery.hip(seated.table, seated.k, spot);
    cave.root.position.x = spot.x; cave.root.position.z = spot.z; cave.root.position.y = G.sitY(cave.traits.height);
    cave.root.rotation.y = G.seatYaw(G.TABLES[seated.table], seated.k);
    BL.crew.poseGait(cave, BL.crew.GAIT.stand);
    BL.crew.bendKnees(p, true);
    if (!p.shinR) p.legL.rotation.x = p.legR.rotation.x = BL.crew.SIT_LEGS;
    p.armL.rotation.x = p.armR.rotation.x = SIT_ARMS;
    p.head.rotation.x = 0.25; p.head.rotation.y = 0;
    if (draw && draw.me && draw.table === seated.table) { holdOut(p, draw); return; }
    G.hands(p, seated.k ^ gallery.flipped(seated.table), gallery.motion(seated.table, mo), cave.armRZ, cave.armLZ);
  };
  // A draw for the colours: both fists held out over the table, opened once the choice is made.
  const holdOut = (p, d) => {
    const hold = d.me ? DRAW_THINK : DRAW_HOLD, k = Math.min(1, d.t / DRAW_REACH), open = d.t > hold ? Math.min(1, (d.t - hold) / 0.3) : 0;
    p.armL.rotation.x = p.armR.rotation.x = -0.9 - (0.42 + 0.16 * open) * k;
    p.head.rotation.x = 0.25 + 0.12 * k; p.head.rotation.y = 0;
  };
  // The pawns stand on the opened fists (as last drawn: a frame behind costs nothing at rest).
  const hidePawns = () => { for (const n of drawPawns) n.visible = false; dropFists(); };
  const placePawns = (p, open) => {
    for (let c = 0; c < 2; c++) {
      const n = drawPawns[c], hand = c ? 1 - draw.bone : draw.bone, w = (hand ? p.fingersL || p.armL : p.fingersR || p.armR).world;
      n.visible = open > 0 && !!w;
      if (!n.visible) continue;
      const s = 0.55 + 0.45 * open;
      n.position.x = w[12]; n.position.y = w[13] + 0.03; n.position.z = w[14];
      n.scale.x = n.scale.y = n.scale.z = s;
    }
  };
  // The draw moved on: the regular across holds out its fists (posed here over the club's pose) or picks one of the
  // visitor's, the fists open, and the game begins with each colour as drawn.
  const stepDraw = dt => {
    const d = draw;
    if (!d) return;
    if (!seated || seated.table !== d.table) { draw = null; hidePawns(); return; }
    const hold = d.me ? DRAW_THINK : DRAW_HOLD;
    // The visitor's own pick waits with the fists held out, until a fist is clicked (or ← or →).
    d.t = d.pick < 0 ? Math.min(d.t + dt, DRAW_REACH) : d.t + dt;
    if (d.me && !d.said && d.t > hold * 0.6) { d.said = true; fx.say(d.bot, PICKED[Math.floor(d.bot.rand() * PICKED.length)], 2); }
    const holder = d.me ? seated.cave : d.bot;
    if (!d.me) holdOut(holder.parts, d);
    const open = d.t > hold ? Math.min(1, (d.t - hold) / 0.3) : 0;
    // Whoever chose takes the colour of the pawn in the fist chosen.
    const chooserBone = d.pick === d.bone, side = d.me ? (chooserBone ? "b" : "w") : chooserBone ? "w" : "b";
    if (open > 0 && !d.open) { d.open = true; hud.toast(`${d.me ? `${d.bot.display} drew ${chooserBone ? "Bone" : "Charcoal"}` : `You drew ${chooserBone ? "Bone" : "Charcoal"}`} · you play ${BL.chessModels.SIDES[side].name}`); showWait(); }
    placePawns(holder.parts, open);
    if (d.t < hold + DRAW_OPEN) return;
    draw = null; hidePawns();
    beginAt(d.table, side, d.bot);
  };
  const startDraw = (i, bot, me, pick) => {
    choose = null;
    draw = { table: i, bot, me, pick, bone: BL.math.randomInt(2), t: 0, said: false, open: false };
    if (pick < 0) {
      // Each fist a press target of its own, ahead of the table and its pieces (the focused table's priority is 1),
      // until one is picked.
      const p = bot.parts;
      for (let h = 0; h < 2; h++) {
        const n = h ? p.fingersL || p.armL : p.fingersR || p.armR;
        input.add(n, { kind: "chess-fist", hand: h, priority: 2 }, { radius: 0.16 });
        fistTargets[h] = n;
      }
      hud.toast(`Click one of ${bot.display}'s fists`);
    }
    showGame();
  };
  // The visitor's pick: hand 0 is the holder's right, on the visitor's left.
  const pickFist = h => {
    const d = draw;
    if (!d || d.me || d.pick >= 0) return false;
    d.pick = h; d.t = DRAW_HOLD;
    dropFists();
    if (seated) seated.armed = false;
    showWait();
    return true;
  };
  const dropFists = () => { for (let h = 0; h < 2; h++) if (fistTargets[h]) { input.remove(fistTargets[h]); fistTargets[h] = null; } };
  // The visitor's game with `bot` at table i begins, the visitor playing `side` from the chair they sit in.
  const beginAt = (i, side, bot) => {
    if (!seated || seated.table !== i) { club.release(i); showGame(); return; }
    begin(side, undefined, i, bot, controlOf(control));
    hud.toast(`${bot.display} plays you · you play ${BL.chessModels.SIDES[side].name} · ${controlOf(control).name}`);
  };
  const sitDown = (i, k) => {
    const cave = people.player;
    if (seated && seated.table === i && seated.k === k) return true;
    if (!cave || cave.camp.seat || cave.hop > 0) return false;
    if (seated) standUp(false);
    club.vacate(i, k);
    gallery.seat(i, k, true);
    seated = { table: i, k, cave, wait: SEAT_SETTLE, armed: false };
    pilot.setActive(false);
    holdTableCam();
    seatedPose(cave);
    return true;
  };
  // Up from the chair: behind it, else beside it, facing the table; `keepInput` hands a movement held on to the Ooga.
  // Up from a game under way, it is adjourned (its clocks stop, the regular stays); up from a wait, the wait is over.
  const standUp = (keepInput = false) => {
    if (!seated) return;
    cancelDrag();
    const G = BL.chessGallery, { table, k, cave } = seated, t = G.TABLES[table], r = cave.bodyRadius || 0.45, p = cave.parts;
    const wasPlaying = atTable() && play.table === table && running(), held = choose || draw;
    seated = null;
    // A choice or draw given up: the table let go, unless it still holds the visitor's last game there.
    if (held && held.table === table) { choose = draw = null; hidePawns(); if (!(atTable() && play.table === table)) club.release(table); hud.toast("You get up from the table"); showGame(); }
    else if (wasPlaying) { deselect(); hud.toast(`Game adjourned · ${opponent()} waits for you to sit back down`); showGame(); }
    else if (waitAt === table && club.pendingAt(table)?.mode !== "invite") { club.release(table); waitAt = -1; readyBot = null; gallery.beacon(-1); hud.toast("You stop waiting"); }
    if (gallery) gallery.seat(table, k, false);
    BL.crew.bendKnees(p, false);
    p.legL.rotation.x = p.legR.rotation.x = 0; p.armL.rotation.x = p.armR.rotation.x = -0.2; p.head.rotation.x = 0;
    let found = false;
    for (let n = 0; n < 5 && !found; n++) {
      if (n < 3) gallery.behind(table, k, n === 0 ? 0 : n === 1 ? 1.3 : -1.3, spot);
      else G.toWorld(t, n === 3 ? 1.3 : -1.3, (k ? -1 : 1) * G.CHAIR, spot);
      found = BL.chessModels.standable(spot.x, spot.z, 0, r);
    }
    if (!found) gallery.behind(table, k, 0, spot);
    cave.root.position.x = spot.x; cave.root.position.z = spot.z; cave.root.position.y = cave.baseY;
    cave.root.rotation.y = G.seatYaw(t, k);
    pilot.setActive(true, keepInput);
    if (tableCam) { const was = tableCam.on; tableCam = null; if (was) { pilot.setExternalControl(false); pilot.resetCamera(); } }
  };
  // The scene takes the camera for the Ooga just sat down, starting in the seat view, eased from where the camera
  // stands now (`fresh`: eased until it has arrived, then held to the Ooga's head as it moves).
  const holdTableCam = () => {
    const c = camera.position, t = camera.target;
    tableCam = { mode: "seat", zoom: 0, lookYaw: 0, lookPitch: 0, pitch: OVER_TILT, scale: 1, on: true, fresh: true };
    camEye.x = c.x; camEye.y = c.y; camEye.z = c.z; camAt.x = t.x; camAt.y = t.y; camAt.z = t.z;
    boardView = false;
    pilot.setExternalControl(true);
  };
  const tableCamOn = (mode) => {
    if (!tableCam) return false;
    if (tableCam.mode !== mode || !tableCam.on) tableCam.fresh = true;
    tableCam.mode = mode;
    if (!tableCam.on) {
      // Back from a view of the pilot's: eased from where that left the camera, not from the table camera's last.
      const c = camera.position, t = camera.target;
      camEye.x = c.x; camEye.y = c.y; camEye.z = c.z; camAt.x = t.x; camAt.y = t.y; camAt.z = t.z;
      tableCam.on = true; pilot.setExternalControl(true);
    }
    boardView = false;
    hud.setDetachedView(mode === "over" ? "board" : "practice", true);
    return true;
  };
  // How far out the Board view's eye stands to hold the board and the table across (TABLE_REACH, with a margin) in
  // view; the deeper wood toward the chairs, where the seated fists rest, may fall off the view's edges.
  // A press on the table the visitor sits at keeps the view it has.
  const overView = () => !!tableCam && tableCam.on && tableCam.mode === "over";
  const fitTable = () => {
    const aspect = renderer.size.width / Math.max(1, renderer.size.height);
    return TABLE_REACH * 1.18 / (Math.tan(FOV / 2) * Math.min(1, aspect));
  };
  // The highest the Board view's eye goes, under the table's pendant (its crystals hang to about 5 m), and the
  // distance that leaves at a pitch.
  const OVER_TOP = 4.7;
  const overReach = p => (OVER_TOP - BL.chessGallery.TOP) / Math.max(0.05, Math.sin(p));
  // The table camera's eye and target this frame, eased toward where its mode puts them. Allocates nothing.
  const placeTableCam = dt => {
    const G = BL.chessGallery, t = G.TABLES[seated.table], cave = seated.cave, Y = t.yaw + (seated.k ? Math.PI : 0);
    const sy = Math.sin(Y), cy = Math.cos(Y);
    let ex, ey, ez, ax = t.x, ay = G.TOP, az = t.z, fov = FOV;
    if (tableCam.mode === "over") {
      // A narrow screen wants the eye higher than the pendant lets it: held under it, the view widens instead.
      const want = fitTable() * tableCam.scale, p = tableCam.pitch, cp = Math.cos(p), d = Math.min(want, overReach(p));
      if (d < want) fov = Math.min(1.9, 2 * Math.atan(Math.tan(FOV / 2) * want / d));
      ex = t.x + sy * cp * d; ey = G.TOP + Math.sin(p) * d; ez = t.z + cy * cp * d;
    } else {
      // The Ooga's eyes: its head as last drawn, a little forward of its middle toward the board.
      const w = cave.parts.head.world, z = tableCam.zoom;
      ex = w[12] - sy * 0.05; ey = w[13] + 0.04; ez = w[14] - cy * 0.05;
      ex += sy * SEAT_BACK * z; ey += SEAT_UP * z; ez += cy * SEAT_BACK * z;
      // Looking about: the line to the board turned by the look's yaw and pitch about the eye.
      const lx = ax - ex, ly = ay - ey, lz = az - ez, flat = Math.hypot(lx, lz), len = Math.hypot(flat, ly);
      const yaw = Math.atan2(lx, lz) + tableCam.lookYaw, pitch = Math.atan2(ly, flat) + tableCam.lookPitch;
      ax = ex + Math.sin(yaw) * Math.cos(pitch) * len; ay = ey + Math.sin(pitch) * len; az = ez + Math.cos(yaw) * Math.cos(pitch) * len;
    }
    const k = tableCam.fresh ? 1 - Math.exp(-CAM_EASE * dt) : 1;
    if (tableCam.fresh && Math.hypot(camEye.x - ex, camEye.y - ey, camEye.z - ez) < 0.01) tableCam.fresh = false;
    camEye.x += (ex - camEye.x) * k; camEye.y += (ey - camEye.y) * k; camEye.z += (ez - camEye.z) * k;
    camAt.x += (ax - camAt.x) * k; camAt.y += (ay - camAt.y) * k; camAt.z += (az - camAt.z) * k;
    const c = camera.position, tg = camera.target;
    c.x = camEye.x; c.y = camEye.y; c.z = camEye.z; tg.x = camAt.x; tg.y = camAt.y; tg.z = camAt.z;
    camera.up = null; camera.orthoMix = 0; camera.fov = fov;
  };
  // A table's view, from chair k's side (chair 0 stands at the table's local +z).
  const tableView = (i, k, overhead = false) => {
    if (seated && seated.table === i && tableCamOn(overhead ? "over" : "seat")) return true;
    if (tableCam && tableCam.on) { tableCam.on = false; pilot.setExternalControl(false); }
    const t = BL.chessGallery.TABLES[i];
    presets.practice.pitch = overhead ? OVER_PITCH[1] - 0.05 : 1.2; presets.practice.dist = overhead ? Math.min(fitTable(), overReach(presets.practice.pitch)) : 3;
    presets.practice.target.x = t.x; presets.practice.target.z = t.z; presets.practice.target.y = BL.chessGallery.TOP;
    presets.practice.yaw = t.yaw + (k ? Math.PI : 0);
    boardView = false; pilot.goPreset("practice"); hud.setDetachedView("practice", true); pilot.freeCursor();
    lookAt = i;
    return true;
  };
  // The visitor's Ooga on foot beside table i, close enough to sit down there.
  const besideTable = i => {
    const me = people.player;
    return !!me && Math.abs(me.root.position.y - me.baseY) < 0.5 && practiceNear(me.root.position.x, me.root.position.z, 2.4) === i;
  };
  // The chair at table i on the side the visitor's Ooga stands (0 white's, at the table's +z).
  const nearChair = i => {
    const me = people.player || avatar;
    BL.chessGallery.toLocal(BL.chessGallery.TABLES[i], me.root.position.x, me.root.position.z, local);
    return local.z < 0 ? 1 : 0;
  };
  // Whether the visitor's Ooga may sit down now (not on another seat, not in the air): asked before a table is
  // claimed, so a table is never held for an Ooga that cannot sit at it.
  const maySit = () => { const cave = people.player; return !!cave && !cave.camp.seat && !(cave.hop > 0); };
  // The visitor sits down in chair k across from `bot`, which sat first: the visitor chooses the colours.
  const seatVersus = (i, k, bot) => {
    readyBot = null;
    if (!sitDown(i, k)) { club.release(i); return false; }
    dropWaits(i); waitAt = -1; gallery.beacon(-1);
    panel.results(null);
    choose = { table: i, bot };
    tableView(i, k);
    colourCard(i);
    showGame();
    return true;
  };
  // The colours, for the visitor sat down second across from `choose.bot`. The fist on the visitor's left is the
  // holder's right (0).
  const colourCard = (i, keep = false) => {
    if (!choose || choose.table !== i) return false;
    const name = choose.bot.display;
    cardTable = i; cardMode = "colour";
    const lead = choose.again ? `A rematch with ${rated(choose.bot)}. You choose` : `${rated(choose.bot)} sits across from you. You sat down second, so you choose`;
    panel.card({ title: BL.chessGallery.NAMES[i], line: `${lead}: a colour, or one of ${name}'s fists. One hides a Bone pawn, the other a Charcoal one.`,
      control: true, chosen: control, keep, options: [
        { action: "table-colour", value: "w", label: "Play Bone", note: "You move first.", primary: true },
        { action: "table-colour", value: "b", label: "Play Charcoal", note: `${name} moves first.` },
        { action: "table-fist", value: -1, label: "Pick a fist", note: `${name} holds out both: click one. The pawn in it is your colour.` }] });
    return true;
  };
  // Whom the visitor sat at table i may challenge: each regular with what it is doing, and every other player in the
  // cave, where they are (challenging another player needs the room to carry the game, which it does not yet).
  const challengeCard = (i, keep = false) => {
    const pend = club.pendingAt(i);
    if (!seated || seated.table !== i || !pend || pend.mode !== "pick") return false;
    cardTable = i; cardMode = "challenge";
    const options = challengeOptions(false);
    panel.card({ title: BL.chessGallery.NAMES[i], line: "Whom do you challenge? They come to this table, and whoever sits down second chooses the colours.", list: true, keep, options });
    return true;
  };
  const challengeOptions = pit => {
    const available = pit ? m => club.mayChallenge(m) || club.pitAvailable(m) : club.mayChallenge;
    const W = BL.chessGallery.WHERE, options = [{ heading: "The club's regulars" }];
    const regulars = club.members.slice().sort((a, b) => Number(available(b)) - Number(available(a)) || a.display.localeCompare(b.display));
    for (const m of regulars) options.push({ action: "table-challenge", value: m.id, label: rated(m), note: club.statusOf(m), disabled: !available(m) && club.statusOf(m) });
    const players = [];
    for (const rec of BL.net.remotes.values()) if (rec.zone === "chess-cavern" && rec.body) players.push(rec);
    if (players.length) {
      options.push({ heading: "Players in the cave" });
      for (const rec of players) {
        const placed = rec.poseZone === rec.zone && Number.isFinite(rec.x), at = placed ? practiceNear(rec.x, rec.z, 2.4) : -1;
        const where = !placed ? "In the cave" : at >= 0 ? `At ${W[at]}` : BL.chessModels.groundAt(rec.x, rec.z) < -0.5 ? "Down in the pit" : "On the balcony";
        options.push({ action: "table-challenge", value: "", label: rec.display || rec.login || "A player", note: "", disabled: `${where}. Challenging a player isn't possible yet.` });
      }
    }
    options.push({ action: "table-pick-wait", label: "Wait for anyone", note: "The next Ooga looking for a game sits down." });
    return options;
  };
  // The visitor sits at table i to choose an Ooga to challenge (`mode` "pick") or to wait for anyone ("wait").
  const sitToChallenge = (i, k, mode) => {
    if ((!seated || seated.table !== i) && !sitDown(i, k)) { club.release(i); return false; }
    dropWaits(i);
    waitAt = i;
    if (mode === "pick") club.pick(i, k);
    else { club.challenge(i, k); hud.toast("You wait for a challenger · the next Ooga looking for a game sits down"); }
    tableView(i, k);
    if (mode === "pick") challengeCard(i);
    showGame();
    return true;
  };
  // The visitor sits at table i to wait there: for a regular called over ("call") or the next challenger ("wait").
  // A regular who sat down there meanwhile plays them at once (`claim` sends any still walking to it elsewhere).
  const waitFor = (i, mode, chair = -1) => {
    if (club.playersAt(i) || (!seated || seated.table !== i) && !maySit()) return false;
    const opp = club.claim(i);
    if (opp) return seatVersus(i, 1 - opp.bot.seat.k, opp.bot);
    const k = seated && seated.table === i ? seated.k : chair >= 0 ? chair : nearChair(i);
    if (!seated || seated.table !== i) { if (!sitDown(i, k)) return false; }
    dropWaits(i);
    waitAt = i;
    if (mode === "call") {
      const coming = club.call(i, k), bot = club.pendingAt(i)?.bot;
      hud.toast(coming && bot ? `${bot.display} is coming over to play you` : "Every regular is busy · the next one free will come");
    } else { club.challenge(i, k); hud.toast("You wait for a challenger · the next regular looking for a game sits down"); }
    showGame();
    return tableView(i, k);
  };
  // The visitor's word that they are ready for the regular sat across from them (false with none asking): it sat down
  // second, so it chooses: a colour outright, or one of the visitor's fists.
  const startReady = () => {
    if (!readyBot || !seated || seated.table !== waitAt || running()) return false;
    const i = waitAt, bot = readyBot;
    readyBot = null; waitAt = -1;
    if (bot.rand() < 0.5) { const side = bot.rand() < 0.5 ? "w" : "b"; fx.say(bot, side === "w" ? "Charcoal for me." : "I'll take Bone!", 2.4); beginAt(i, side, bot); }
    else { fx.say(bot, "Hold out your fists!", 2); startDraw(i, bot, true, bot.rand() < 0.5 ? 0 : 1); }
    return true;
  };
  // Sat down at a table kept for the visitor: the regular there plays them, or one still on the way is waited for.
  const takeKept = i => {
    if (!maySit()) return false;
    const pend = club.pendingAt(i), k = pend ? pend.k : nearChair(i), opp = club.claim(i);
    gallery.beacon(-1);
    if (opp) { waitAt = -1; return seatVersus(i, 1 - opp.bot.seat.k, opp.bot); }
    if (!sitDown(i, k)) return false;
    showGame();
    return tableView(i, k);
  };
  // A table's card: what the visitor may do at table i as it stands now.
  // `mode` "buttin" asks which side the visitor takes at a table where two regulars play.
  const emptyOffers = [
    { action: "table-call", label: "Call a regular", note: "The nearest free regular comes over to play you.", primary: true },
    { action: "table-wait", label: "Wait for a challenger", note: "The next available regular plays you." },
    { action: "table-challenge-pick", label: "Challenge an Ooga", note: "Choose an Ooga in the cave to play you." },
  ];
  const standCard = (station, mode = "", keep = false) => {
    pitWait = null; standOffer = station; cardTable = -1; cardMode = mode;
    pilot.freeCursor();
    const picking = mode === "challenge";
    panel.card({ title: "Gambit Pit · " + BL.chessModels.SIDES[station.side].name,
      line: picking ? "Whom do you challenge?" : "Choose a time control and an opponent.",
      control: !picking, chosen: control, list: picking, keep, options: picking ? challengeOptions(true) : emptyOffers });
    return true;
  };
  const standAction = (name, value) => {
    const station = standOffer;
    if (name === "control") {
      if (BL.chessClub.CONTROLS.some(c => c.id === value)) { control = value; keepControl(); standCard(station, cardMode, true); }
      return;
    }
    if (name === "table-challenge-pick") { standCard(station, "challenge"); return; }
    standOffer = null; panel.closeCard();
    if (running() || name === "table-close") return;
    const bot = name === "table-challenge" ? club.byId(value) : name === "table-call" ? club.freeRegular(station.x, station.z) : null;
    if (bot && club.pitAvailable(bot)) { begin(station.side, undefined, -1, bot, controlOf(control)); return; }
    if (name === "table-challenge" && (!bot || !club.mayChallenge(bot))) { standCard(station, "challenge"); return; }
    pitWait = { station, bot, delay: 1 };
    hud.toast(`Waiting for ${bot ? bot.display : "a regular"} · step off the stand to cancel`);
  };
  const tableCard = (i, mode = "", keep = false) => {
    const G = BL.chessGallery, players = club.playersAt(i), waiting = club.waitingAt(i) || club.opponentAt(i), options = [];
    let line;
    cardMode = players ? mode : "";
    if (cardMode === "buttin") {
      line = `Butt in, and ${rated(players[0])} and ${rated(players[1])} lose their game. Then what?`;
      options.push({ action: "table-buttin-play", label: "Play a regular", note: "One of them stays to play you; the other gets up.", primary: true });
      options.push({ action: "table-buttin-challenge", label: "Challenge an Ooga and wait", note: "Both get up. Choose an Ooga in the cave to come and play you." });
      options.push({ action: "table-buttin-wait", label: "Wait for a challenger", note: "Both get up. The next Ooga looking for a game sits down." });
      options.push({ action: "table-back", label: "Back", note: "Leave them to their game." });
      cardTable = i;
      panel.card({ title: G.NAMES[i], line, control: true, chosen: control, options, keep });
      return true;
    }
    if (cardMode === "buttin-play") {
      line = "Who stays to play you? The other gets up, and you choose the colours once you sit down.";
      for (let k = 0; k < 2; k++) options.push({ action: "table-buttin-stay", value: players[k].id, label: `Play ${rated(players[k])}`, note: `${players[1 - k].display} gets up.`, primary: !k });
      options.push({ action: "table-back", label: "Back", note: "The other ways to butt in." });
      cardTable = i;
      panel.card({ title: G.NAMES[i], line, control: true, chosen: control, options, keep });
      return true;
    }
    if (players) {
      const g = club.tables[i].game, c = g && g.sim.state().clocks;
      line = `${rated(players[0])}, Bone, and ${rated(players[1])}, Charcoal, are playing${c ? `, ${clockText(c.w)} to ${clockText(c.b)}` : ""}.`;
      options.push(queueAt === i ? { action: "table-unqueue", label: "Leave the line", note: "Stop waiting for the winner." }
        : { action: "table-winner", label: "Play the winner", note: "Winner stays on: once this game ends, the winner plays you here.", primary: true });
      options.push({ action: "table-buttin", label: "Butt in and…", note: "Call off their game: play one of them, challenge an Ooga, or wait for a challenger." });
      options.push({ action: "table-new", label: "New game with a regular", note: "A free regular meets you at the nearest free table.", disabled: !club.mayInvite() && "Every table or every regular is busy just now." });
      options.push({ action: "table-watch", label: "Watch", note: "Look down on their game." });
    } else if (waiting) {
      line = `${rated(waiting)} waits for a game.`;
      options.push({ action: "table-play", label: `Play ${rated(waiting)}`, note: "Sit down across the board.", primary: true });
      // Someone else instead: the regular sat here gets up first.
      options.push({ action: "table-call", label: "Call a different regular", note: `${waiting.display} gets up, and the nearest free regular comes over.` });
      options.push({ action: "table-wait", label: "Wait for a challenger", note: `${waiting.display} gets up, and the next available regular plays you.` });
      options.push({ action: "table-challenge-pick", label: "Challenge an Ooga", note: `${waiting.display} gets up. Choose an Ooga in the cave to play you.` });
    } else if (queueAt === i && club.tables[i].over > 0) {
      // The game the visitor waits on has just ended: its winner sits down for them in a moment.
      line = "The game here has ended. Its winner stays on to play you in a moment.";
      options.push({ action: "table-unqueue", label: "Leave the line", note: "Stop waiting for the winner." });
    } else {
      line = club.tables[i].over > 0 ? "A game just ended here, and its players are getting up." : "An empty table. Nobody sits here yet.";
      options.push(...emptyOffers);
    }
    cardTable = i;
    panel.card({ title: G.NAMES[i], line, control: !players, chosen: control, options, keep });
    return true;
  };
  const clockText = ms => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const tableAction = (name, value) => {
    if (standOffer && panel.cardOpen) { standAction(name, value); return; }
    const i = cardTable;
    if (name === "control") {
      if (BL.chessClub.CONTROLS.some(c => c.id === value)) { control = value; keepControl(); if (i >= 0 && !(cardMode === "colour" ? colourCard(i, true) : cardMode === "challenge" ? challengeCard(i, true) : false)) tableCard(i, cardMode, true); }
      return;
    }
    if (name === "table-buttin" || name === "table-buttin-play" || name === "table-back") {
      if (i >= 0) tableCard(i, name === "table-buttin" || cardMode === "buttin-play" && name === "table-back" ? "buttin" : name === "table-buttin-play" ? "buttin-play" : "");
      return;
    }
    if (name === "wait-ready") {
      if (choose) colourCard(choose.table);
      else if (seated && waitAt === seated.table && club.pendingAt(waitAt)?.mode === "pick") challengeCard(waitAt);
      else startReady();
      return;
    }
    if (name === "wait-stop") { const held = choose || draw; if (seated && (waitAt === seated.table || held && held.table === seated.table)) standUp(); else dropWaits(); showGame(); return; }
    if (name === "wait-call") { if (seated && waitAt === seated.table) waitFor(seated.table, "call"); return; }
    panel.closeCard(); cardTable = -1; cardMode = "";
    if (i < 0 || name === "table-close") return;
    // Seated choosing: the colours, a fist, or whom to challenge.
    if (name === "table-colour") { if (choose && choose.table === i) { const bot = choose.bot; choose = null; beginAt(i, value === "b" ? "b" : "w", bot); } return; }
    if (name === "table-fist") { if (choose && choose.table === i) startDraw(i, choose.bot, false, -1); return; }
    if (name === "table-challenge" || name === "table-pick-wait") {
      if (!seated || seated.table !== i || waitAt !== i || club.pendingAt(i)?.mode !== "pick") return;
      if (name === "table-pick-wait") { club.challenge(i, seated.k); hud.toast("You wait for a challenger · the next Ooga looking for a game sits down"); showGame(); return; }
      const m = club.byId(value);
      if (!m || !club.challengeBot(i, seated.k, m)) { hud.toast(m ? `${m.display} can't come just now` : "That Ooga can't be challenged"); challengeCard(i); return; }
      hud.toast(m.state === "play" || m.state === "over" ? `${m.display} accepts · they come once their game is over` : `${m.display} accepts and comes over`);
      showGame();
      return;
    }
    if (running()) { hud.toast("Finish the game you're playing first"); return; }
    if (name === "table-watch") { tableView(i, nearChair(i)); return; }
    if (name === "table-unqueue") { dropWaits(); hud.toast("You leave the line"); showGame(); return; }
    if (name === "table-winner") {
      if (!club.playersAt(i)) { hud.toast("That game has ended"); return; }
      dropWaits(); queueAt = i; club.queue(i, true);
      hud.toast("You're next · the winner plays you here");
      showGame();
      return;
    }
    if (name === "table-new") {
      const me = people.player || avatar;
      dropWaits();
      const kept = club.invite(me.root.position.x, me.root.position.z);
      if (!kept) { hud.toast("Every table or every regular is busy just now"); return; }
      waitAt = kept.table; gallery.beacon(kept.table);
      hud.toast(`${kept.bot.display} will meet you at ${BL.chessGallery.WHERE[kept.table]}`);
      showGame();
      return;
    }
    if (!besideTable(i)) { hud.hint(`Walk up to ${BL.chessGallery.WHERE[i]} to sit down`); return; }
    if (name === "table-buttin-stay" || name === "table-buttin-challenge" || name === "table-buttin-wait") {
      // Their game may have ended while the card was open: the card as the table stands now.
      if (!club.playersAt(i)) { tableCard(i); return; }
      if (!maySit()) { hud.hint("Land on your feet to sit down"); return; }
      dropWaits();
      if (name === "table-buttin-stay") {
        // The regular chosen stays, sat down first; the visitor takes the other's chair, whose regular gets up. One no
        // longer at this game (the card left open meanwhile) shows the card as the table stands now.
        const sat = club.tables[i].sat, stay = club.byId(value), k = sat[0] === stay ? 1 : sat[1] === stay ? 0 : -1, opp = stay && k >= 0 ? club.buttIn(i, k) : null;
        if (opp) seatVersus(i, k, opp.bot); else tableCard(i);
        return;
      }
      const k = nearChair(i);
      if (!club.buttIn(i, k, true)) { tableCard(i); return; }
      sitToChallenge(i, k, name === "table-buttin-challenge" ? "pick" : "wait");
      return;
    }
    // The card may be stale: regulars may have begun a game here, or the one waiting left, while it was open.
    if (club.playersAt(i)) { tableCard(i); return; }
    if (!maySit()) { hud.hint("Land on your feet to sit down"); return; }
    if (name === "table-play") {
      if (!club.waitingAt(i) && !club.opponentAt(i)) { tableCard(i); return; }
      const opp = club.claim(i);
      if (opp) seatVersus(i, 1 - opp.bot.seat.k, opp.bot);
      return;
    }
    // Asked for someone else at a table where a regular sits: it gets up, and the visitor takes the other chair.
    const sitting = club.waitingAt(i) || club.opponentAt(i), chair = sitting ? 1 - sitting.seat.k : -1;
    if (sitting) club.dismiss(i);
    if (name === "table-challenge-pick") {
      // Nobody sat down meanwhile: one who did plays the visitor as `claim` finds it.
      const opp = club.claim(i);
      if (opp) seatVersus(i, 1 - opp.bot.seat.k, opp.bot); else sitToChallenge(i, chair >= 0 ? chair : nearChair(i), "pick");
      return;
    }
    if (name === "table-call") waitFor(i, "call", chair);
    else if (name === "table-wait") waitFor(i, "wait", chair);
  };
  // At a table: the visitor's own game there is played (or, adjourned, sat back down to), a table kept for them sat
  // at, and any other offered on its card once the visitor stands beside it; a tap from afar only looks.
  const practice = (i, square) => {
    const G = BL.chessGallery, ours = !!play && play.table === i, near = besideTable(i);
    if (ours && running()) {
      if (seatedHere()) return square >= 0 ? actAt(square) : tableView(i, play.chair, overView());
      if (near && sitDown(i, play.chair)) { hud.toast(`Game on · ${opponent()} plays on`); showGame(); }
      else hud.hint(near ? "Land on your feet to sit down" : `Your game waits at ${G.WHERE[i]}`);
      return tableView(i, play.chair);
    }
    if (seated && seated.table === i) {
      if (choose && choose.table === i && square < 0) colourCard(i);
      return tableView(i, seated.k, overView());
    }
    if (running()) { hud.toast("Finish the game you're playing first"); return atTable() ? tableView(play.table, play.chair) : true; }
    if (!near) {
      if (waitAt === i) hud.hint(`Walk up to ${G.WHERE[i]} to sit down`);
      return tableView(i, nearChair(i));
    }
    // A finished game elsewhere is put away as the visitor turns to this table.
    if (play && play.table !== i) idle();
    if (waitAt === i && club.pendingAt(i)?.mode === "invite") return takeKept(i);
    return tableCard(i);
  };
  // The act seated: nothing during a draw; the colours while choosing them, whom to challenge while choosing that,
  // the game when a regular asks whether the visitor is ready; else up from the chair once settled in it.
  const seatedAct = () => {
    if (draw) return;
    if (choose) { colourCard(choose.table); return; }
    if (waitAt === seated.table && club.pendingAt(waitAt)?.mode === "pick") { challengeCard(waitAt); return; }
    if (!startReady() && seated.wait <= 0) standUp();
  };
  const useNear = (x, z, reach) => {
    if (seated) { seatedAct(); return true; }
    const table = practiceNear(x, z, reach);
    if (table >= 0) return practice(table, -1);
    if (!running()) { const s = BL.chessModels.standAt(x, z); if (s) { standCard(s); return true; } return false; }
    return !!avatar && !atTable() && actAt(facing(avatar));
  };
  const actLabel = drivenHere => {
    if (!drivenHere) return null;
    if (seated) return draw ? null : readyBot ? "READY" : choose ? "CHOOSE" : waitAt === seated.table && club.pendingAt(waitAt)?.mode === "pick" ? "CHALLENGE" : "STAND UP";
    const p = drivenHere.root.position;
    const table = practiceNear(p.x, p.z, 2.4);
    if (table >= 0) {
      if (play && play.table === table && running()) return "SIT DOWN";
      if (running()) return null;
      if (waitAt === table && club.pendingAt(table)?.mode === "invite") return "PLAY";
      if (club.playersAt(table)) return "WATCH";
      return club.waitingAt(table) || club.opponentAt(table) ? "PLAY" : "SIT DOWN";
    }
    if (!running()) return BL.chessModels.standAt(p.x, p.z) ? "PLAY CHESS" : null;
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
  // The Board view fits every corner of the board and both players' stands during a match.
  const fitBoard = () => {
    const CM = BL.chessModels, frame = CM.BOARD_HALF + BOARD_FRAME, tops = 3.5 * CM.SQUARE + BOARD_TOPS;
    const corners = play && play.table < 0 && !play.letGo ? 16 : 8, standEnd = CM.STATIONS[0].z + 1;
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
      for (let i = 0; i < corners; i++) {
        const stand = i >= 8, halfX = stand ? 1.5 : i < 4 ? frame : tops, halfZ = stand ? standEnd : halfX;
        const top = i & 4 ? (stand ? 2.8 : BOARD_TOP_Y) : 0;
        const px = (i & 1 ? halfX : -halfX) - vx, py = CM.FLOOR + top - vy, pz = (i & 2 ? halfZ : -halfZ) - vz;
        const depth = -(px * bx + py * by + pz * bz), up = (px * ux + py * uy + pz * uz) / depth;
        lo = Math.min(lo, up); hi = Math.max(hi, up); wide = Math.max(wide, Math.abs(px * rx + pz * rz) / depth);
      }
      const mid = (lo + hi) / 2 * BOARD_ARC;
      t.x += ux * mid; t.y += uy * mid; t.z += uz * mid;
      need = Math.max((hi - lo) / 2, wide / aspect) * BOARD_PAD;
    }
    // The real eye stands on the same line, under the ceiling overhead and behind the player stands
    // low down, so the near plane clears a player on either platform.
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
  // A piece under the pointer is named with its square; the board alone gives the square at the visitor's own table
  // and what is going on at any other.
  const tableTip = o => {
    const at = BL.chessSim.algebraic(o.square);
    if (o.piece) return `${BL.chessModels.SIDES[o.piece > 0 ? "w" : "b"].name} ${NAMES[Math.abs(o.piece)]} · ${at}`;
    if (running() && play.table === o.table) return seatedHere() ? at : "Your game, adjourned · sit down to play on";
    const players = club.playersAt(o.table), waiting = club.waitingAt(o.table) || club.opponentAt(o.table), pend = club.pendingAt(o.table);
    if (players) { const c = club.tables[o.table].game.sim.state().clocks; return `${players[0].display} ${clockText(c.w)} · ${players[1].display} ${clockText(c.b)}${queueAt === o.table ? " · you're next" : ""}`; }
    if (pend && pend.bot) return `${pend.bot.display} ${pend.seated ? "waits for you" : "is on the way"}`;
    return waiting ? `${waiting.display} waits for a game` : "An empty table";
  };
  // A piece dragged by hand (with a free cursor: carry, the Board view or a table's camera; with the mouse at once, a
  // finger after a long press): pressed, it is picked up as a click picks it up and its squares light; carried, it
  // follows the pointer over the board; let go on a lit square it moves there, going on from where it was let go, and
  // anywhere else it goes back to its square, still picked up. Let go where it was pressed, it is a click (a second
  // click on a piece already picked up puts it down).
  let hoverTable = -1, hoverSquare = -1;
  const hoverBoard = o => {
    hoverTable = o?.kind === "practice-table" ? o.table : -1;
    hoverSquare = o?.kind === "chess-piece" ? o.piece.square : o?.kind === "chess-square" || hoverTable >= 0 ? o.square : -1;
  };
  const drag = { on: false, table: -1, square: -1, destination: -1, sx: 0, sy: 0, x: 0, y: 0, moved: false, was: false, lifted: false };
  const cancelDrag = () => { if (drag.on) input.reset(); };
  const stroke = { x: 0, y: 0, time: 0, dx: 0, dy: 0, fast: false };
  // Sample travel in screen pixels so zoom and the suspended figure's own sway cannot
  // trigger a cry. One brisk stroke sounds once, then a reversal or slowdown rearms it.
  const shakeStrength = (x, y) => {
    const dx = x - stroke.x, dy = y - stroke.y, distance = Math.hypot(dx, dy);
    if (distance < 8) return 0;
    const now = performance.now(), ms = now - stroke.time;
    const speed = distance / Math.max(4, ms); // pixels per millisecond
    const reversed = dx * stroke.dx + dy * stroke.dy < -0.35 * distance;
    if (reversed || speed < 0.14 || ms > 160) stroke.fast = false;
    stroke.x = x; stroke.y = y; stroke.time = now;
    stroke.dx = dx / distance; stroke.dy = dy / distance;
    if (stroke.fast || speed < 0.30) return 0;
    stroke.fast = true;
    return Math.min(1, speed / 1.2);
  };
  const dragAt = { x: 0, z: 0 }, dragRay = {}, dragView = new Float32Array(16), up = { x: 0, y: 1, z: 0 };
  const own = square => { const v = game.state().board[square]; return !!v && (v > 0) === (play.side === "w"); };
  const grabbable = square => square >= 0 && !!game && mayMove() && own(square);
  // Use the current camera even between draws. A stationary hand stays on the upper back
  // as the figure changes pose or the camera settles.
  const carryTo = (x, y, pointerMoved) => {
    if (drag.table >= 0) {
      if (!input.groundPoint(x, y, BL.chessGallery.TOP, dragAt)) return -1;
      gallery.hold(dragAt.x, dragAt.z);
      return gallery.squareAt(drag.table, dragAt.x, dragAt.z);
    }
    BL.math.mat4.lookAt(dragView, camera.position, camera.target, camera.up || up);
    BL.math.mat4.rayFromView(dragRay, dragView, renderer.size.width, renderer.size.height, camera.fov, camera.position, x, y, camera.orthoMix, camera.orthoHeight);
    return pieces.carry(dragRay, pointerMoved, pointerMoved ? shakeStrength(x, y) : 0);
  };
  const dropDrag = () => { if (drag.table >= 0) gallery.lower(); else pieces.lower(); };
  const grabStart = (hit, p) => {
    const o = hit && hit.owner;
    const square = o?.kind === "chess-piece" ? o.piece.square : o?.kind === "practice-table" ? o.square : -1;
    if (!grabbable(square) || (o.kind === "practice-table" ? o.table : -1) !== play.table) return false;
    const table = o.kind === "practice-table" ? o.table : -1, was = selected === square;
    if (!was) actAt(square);
    drag.on = true; drag.table = table; drag.square = square; drag.x = drag.sx = p.x; drag.y = drag.sy = p.y; drag.destination = -1; drag.moved = false; drag.was = was;
    stroke.x = p.x; stroke.y = p.y; stroke.time = performance.now();
    stroke.dx = stroke.dy = 0; stroke.fast = false;
    // A piece with nowhere to go is not lifted (`actAt` has said so).
    drag.lifted = selected === square && (table >= 0 ? gallery.lift(table, square) : pieces.lift(square));
    if (drag.lifted) drag.destination = carryTo(p.x, p.y, false);
    hud.tooltip.hide();
    return true;
  };
  const grabMove = (hit, p) => {
    if (!drag.on) return;
    if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 7) drag.moved = true;
    if (drag.lifted) drag.destination = carryTo(p.x, p.y, drag.moved && (drag.x !== p.x || drag.y !== p.y));
    drag.x = p.x; drag.y = p.y;
  };
  const walkingPit = () => people?.player && !boardView && !pilot.looking && !seated && !atTable();
  const pound = { time: 0, posed: null, shoulder: 0, elbow: 0 };
  const restorePound = () => {
    if (!pound.posed) return;
    pound.posed.armR.rotation.x = pound.shoulder;
    if (pound.posed.forearmR) pound.posed.forearmR.rotation.x = pound.elbow;
    pound.posed = null;
  };
  const poke = f => {
    if (!f?.shown || !walkingPit()) return false;
    const me = people.player, p = me.root.position, feet = p.y - me.baseY;
    if (feet > f.y + f.height || feet + me.bodyHeight < f.y ||
        Math.hypot(p.x - f.x, p.z - f.z) > me.bodyRadius + f.radius + 0.85) return false;
    if (pound.time <= 0) {
      pound.time = 0.32;
      pieces.provoke(f);
    }
    return true;
  };
  const stepPound = dt => {
    if (!pound.time) return;
    pound.time = Math.max(0, pound.time - dt);
    if (!walkingPit()) { pound.time = 0; return; }
    const p = pound.posed = people.player.parts, t = 1 - pound.time / 0.32;
    const lift = Math.sin(Math.PI * Math.min(1, t / 0.65));
    const drive = Math.sin(Math.PI * clamp((t - 0.2) / 0.8, 0, 1));
    pound.shoulder = p.armR.rotation.x;
    p.armR.rotation.x -= 1.3 * lift + 0.7 * drive;
    if (p.forearmR) {
      pound.elbow = p.forearmR.rotation.x;
      p.forearmR.rotation.x -= 0.9 * lift;
    }
  };
  const grabEnd = (hit, p, dropHit, cancelled) => {
    if (!drag.on) return;
    drag.on = false;
    if (cancelled || !game) { if (drag.lifted) dropDrag(); return; }
    if (!drag.moved) {
      if (drag.lifted) dropDrag();
      // A mouse click on one's own figure arrives as a grab with no travel.
      if (drag.table < 0) poke(pieces.pieceAt(drag.square));
      if (drag.lifted && drag.was && selected === drag.square) { deselect(); showTable(); }
      return;
    }
    if (!drag.lifted) return;
    const to = carryTo(p.x, p.y, false);
    if (to < 0 || to === drag.square || selected !== drag.square || !legal[to] || !mayMove()) { dropDrag(); return; }
    // A figure that would wait its turn behind the CPU's move still walking stands back on its square to set off.
    if (drag.table < 0 && pieces.busy()) pieces.lower();
    actAt(to);
    if (drag.table >= 0 ? gallery.holding : pieces.holding) dropDrag();
  };
  const tapOwner = o => {
    if (o?.kind === "chess-fist") return pickFist(o.hand);
    if (o?.kind === "practice-table") return practice(o.table, o.square);
    if (o?.kind === "chess-ratings") { gallery.page(); return true; }
    if (o?.kind === "chess-piece" || o?.kind === "chess-square") {
      const poked = o.piece && poke(o.piece);
      if (poked && !(mayMove() && (own(o.piece.square) || selected >= 0 && legal[o.piece.square]))) return true;
      if (!running()) {
        const p = (people.player || avatar).root.position, station = BL.chessModels.standAt(p.x, p.z);
        if (station) standCard(station);
        else { pitView(); hud.hint("Step onto a player stand to join"); }
        return true;
      }
      return !atTable() && actAt(o.piece ? o.piece.square : o.square);
    }
    if (o?.kind === "chess-exit") { leaveFloor(); return true; }
    return false;
  };
  // In combat the mouse is captured and a click is a weapon's press, and the cave parks every weapon: the press picks
  // what is under the reticle instead, and the click that captures a free cursor what the cursor was on.
  const clickAt = (x, y) => tapOwner(input.pick(x, y)?.owner);
  const reticleClick = down => {
    if (!down) return false;
    const reticle = document.getElementById("weapon-reticle");
    if (reticle.hidden) return false;
    const r = reticle.getBoundingClientRect();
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
    tiltOpen = true;
    ctx.canvas.addEventListener("pointerdown", e => {
      tiltOpen = true;
      if (!tableCam || !tableCam.on || tableCam.mode !== "over" || !seated) return;
      const r = ctx.canvas.getBoundingClientRect(), locked = document.pointerLockElement === ctx.canvas;
      const x = locked ? r.width / 2 : e.clientX - r.left, y = locked ? r.height / 2 : e.clientY - r.top;
      if (input.groundPoint(x, y, BL.chessGallery.TOP, tiltAt)) tiltOpen = !gallery.nearPiece(seated.table, tiltAt.x, tiltAt.z, TILT_CLEAR);
    }, { signal: ctx.signal, capture: true });
    pilot = BL.pilot.create({ carry: true, renderer: ctx.renderer, canvas: ctx.canvas, camera, hud, presets, landing: "entrance", pitch: [-0.1, 1.5], dist: [3, 24],
      follow: { y: 0.9, min: 3, max: 7, pitch: [0.25, 0.8] },
      clampTarget, clampCamera, observeOrbit: keepCameraInside, ceilingAt: () => CM.CEILING - 0.4, coarse: matchMedia("(pointer: coarse)").matches, mayPossess,
      primaryAction: reticleClick, captureClick: clickAt, onPlayerAction: () => { if (!seated) return false; seatedAct(); return true; },
      // The Board view is played with the cursor, so combat leaves the mouse free there.
      lookClicks: () => boardView,
      close: { eyeHeight: 1.1, eyeRatio: 0.95, eyeForward: 0.16, pitch: [-1.35, 1.35], trailingDist: 4, orbitDist: 5, maxStep: 0.6, groundAt: (x, z) => CM.groundAt(x, z) } });
    Object.assign(hooks, pilot.hooks, {
      onHover: (hit, p) => {
        const o = hit?.owner; hoverBoard(o);
        if (o?.kind === "chess-piece") hud.tooltip.show(`${CM.SIDES[o.piece.side].name} ${NAMES[o.piece.type]}`, p.x, p.y);
        else if (o?.kind === "chess-square") hud.tooltip.show(BL.chessSim.algebraic(o.square), p.x, p.y);
        else if (o?.kind === "practice-table") hud.tooltip.show(tableTip(o), p.x, p.y);
        else if (o?.kind === "chess-ratings") hud.tooltip.show("Leaders", p.x, p.y);
        else if (o?.kind === "chess-exit") hud.tooltip.show("Back to ₿IFRÖST", p.x, p.y);
        else if (o?.kind === "chess-fist") hud.tooltip.show("Pick this fist", p.x, p.y);
        else hud.tooltip.hide();
      },
      // A table is one pick target for all its squares and pieces: its tip follows the square under the pointer.
      onHoverMove: (hit, p) => { const o = hit?.owner; hoverBoard(o); if (o?.kind === "practice-table") hud.tooltip.show(tableTip(o), p.x, p.y); },
      onTap: hit => { tapOwner(hit?.owner); },
      onGrabStart: grabStart, onGrabMove: grabMove, onGrabEnd: grabEnd,
      // The Board view is one framing of the whole board: the wheel and a pinch leave it be rather than end it.
      onZoom: (...zoom) => {
        if (tableCam && tableCam.on) {
          const f = zoom[0];
          if (tableCam.mode === "over") tableCam.scale = clamp(tableCam.scale * f, OVER_SCALE[0], OVER_SCALE[1]);
          else tableCam.zoom = clamp(tableCam.zoom + Math.log(f) * 1.6, 0, 1);
          tableCam.fresh = true;
          return;
        }
        if (!boardView || !pilot.looking) pilot.hooks.onZoom(...zoom);
      },
      onOrbit: (dx, dy) => {
        if (tableCam && tableCam.on) {
          if (tableCam.mode === "over") { if (dy && tiltOpen) tableCam.pitch = clamp(tableCam.pitch + dy * BOARD_TILT, OVER_PITCH[0], OVER_PITCH[1]); return; }
          tableCam.lookYaw = clamp(tableCam.lookYaw - dx * SEAT_TURN, -SEAT_LOOK[0], SEAT_LOOK[0]);
          tableCam.lookPitch = clamp(tableCam.lookPitch - dy * SEAT_TURN, -SEAT_LOOK[1], SEAT_LOOK[1]);
          return;
        }
        if (!boardView || !pilot.looking) { pilot.hooks.onOrbit(dx, dy); return; }
        if (!dy) return;
        presets.board.pitch = clamp(presets.board.pitch + dy * BOARD_TILT, BOARD_PITCH[0], BOARD_PITCH[1]);
      }
    });
    hud.setDestinations(Object.keys(VIEW_NAMES), VIEW_NAMES);
    hud.setAreaLabel("Ooga's Gambit");
    hud.el.modeDestination.title = "Ooga's Gambit · views";
    hud.el.modeDestinationLabel.textContent = "Ooga's Gambit views. Press to cycle them";
    // `toggle` is the panel's Board button: seated, it goes back and forth between looking down on the table and the
    // Ooga's own eyes. The Map names its view outright, Board the overhead and Practice tables the seat.
    const presetView = (name, toggle = false) => {
      if (leaving || !VIEW_NAMES[name]) return false;
      if ((name === "board" || name === "practice") && seated) { tableCamOn(name === "board" && !(toggle && overView()) ? "over" : "seat"); return true; }
      if (name === "board" && atTable()) { tableView(play.table, play.chair, true); hud.setDetachedView("board", true); return true; }
      // Any other view lets go of the table's camera, the Ooga still in its chair.
      if (tableCam && tableCam.on) { tableCam.on = false; pilot.setExternalControl(false); }
      if (name === "board" && boardView && pilot.looking) return true;
      boardView = name === "board";
      pilot.goPreset(name); hud.setDetachedView(name, true);
      if (boardView) pilot.freeCursor();
      return true;
    };
    boardButton = document.querySelector('#chess-panel [data-chess="view"]');
    hud.onAction((a, v) => { if (a === "leave") leaveFloor(); else if (a === "reset-view") pilot.resetCamera(); else if (a === "act") pilot.action(); else if (a === "mode-preset") return presetView(v); else if (!leaving && a.startsWith("mode-")) pilot.modeAction(a); });
    fx = BL.fx.create({ root, input, hooks, hud, game: ctx.game, world, renderer: ctx.renderer, camera, overlay: ctx.overlay, tickerAt: { x: 0, y: 6, z: CM.FRONT_Z + 1 } });
    room = CM.build(); S.addChild(root, room.root);
    audio = BL.chessAudio.create();
    gallery = BL.chessGallery.create(room.root, (node, owner) => { input.add(node, owner); targets.push(node); }, CM.REAR_WALL_Z, i => club.release(i), (name, x, z, i) => { if (play && play.table === i) audio.cue(name, 0, x, z); },
      (i, square) => seatedHere() && play.table === i && grabbable(square));
    for (let i = 0; i < 64; i++) { input.add(room.squares[i], { kind: "chess-square", square: i, pickRay: squarePick(i) }); targets.push(room.squares[i]); }
    // The two pawns a draw for the colours hides in a pair of fists, Bone's first.
    for (const v of [1, -1]) { const n = S.createNode({ geometry: BL.chessGallery.piece(v), sightHidden: true }); n.visible = false; drawPawns.push(n); S.addChild(root, n); }
    calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    choose = draw = null; guideTime = 0;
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
    pieces = BL.chessPieces.create({ root, fx, groundAt: () => CM.FLOOR, input, sound: audio.cue,
      grabbable: f => !atTable() && grabbable(f.square), onOrder: pitGesture, onCapture: pitGesture });
    const requested = new URLSearchParams(location.search).get("character");
    const name = [world.pilot, requested, BL.net.preferredCharacter()?.handle].find(n => BL.contributors.activeRoster.some(c => c.name === n && mayPick(c))) || (BL.contributors.activeRoster.find(mayPick) || BL.contributors.activeRoster[0]).name;
    world.pilot = null;
    // The visitor's weapons and rounds are the page's; the cave has none, so they wait parked until the Ooga leaves.
    const playerWorld = { level: 0, weapons: world.weapons, magazine: world.magazine };
    const walkable = (ax, az, bx, bz, y, height, actor) => {
      if (!CM.walkable(ax, az, bx, bz, y, height, actor)) return false;
      const bump = actor && actor === people?.player && walkingPit() &&
        ax === actor.root.position.x && az === actor.root.position.z;
      return !pieces.blockAt(ax, az, bx, bz, actor?.bodyRadius || 0.4, y, height, bump);
    };
    const shared = { headCeiling: () => CM.CEILING, root, input, hud, game: ctx.game, world: playerWorld, playerName: name, weaponsEnabled: true, fx, viewYaw: 0, outsideActors: () => remotes ? remotes.actors() : NO_ACTORS, outsideActorHeight: BL.remotePlayers.BODY_HEIGHT, groundAt: (x, z) => CM.groundAt(x, z), walkable, useNear,
      residentPose: cave => { if (!seated || cave !== seated.cave) return false; seatedPose(cave); return true; } };
    people = shared.crew = BL.crew.create(shared);
    world.weapons = playerWorld.weapons; world.magazine = playerWorld.magazine;
    pilot.bind(shared); avatar = people.cavemen.get(name);
    // Nothing here answers a press on the visitor's own Ooga, and its parts' broad spheres sit in front of whatever it
    // plays on: its hands over a practice table, its body over the pit's squares. They are let go as targets, so a
    // square or a piece that shows round the Ooga is always the one pressed.
    for (const cave of people.cavemen.values()) for (const node of cave.hitNodes) input.remove(node);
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
    const kept = world.chess, hold = kept ? { table: kept.table, bot: kept.bot ?? null, chair: kept.chair ?? (kept.side === "b" ? 1 : 0) } : null;
    club = BL.chessClub.create({ root, fx, others: () => bodies, visitor: () => people.player ? people.player.root.position : null, gallery, hold, hooks: {
      // A regular sat across from the visitor waiting at table i: their game begins.
      joined: (i, bot) => {
        if (waitAt !== i || !seated || seated.table !== i || running()) { club.release(i); return; }
        readyBot = bot; readyT = READY_WAIT; gallery.beacon(-1);
        hud.toast(`${bot.display} sits down across from you · ready?`);
        showGame();
      },
      // The winner of the game the visitor waited on keeps its chair for them; beside the table, they sit at once.
      winner: (i, bot) => {
        if (queueAt !== i || running()) { club.release(i); return; }
        queueAt = -1; waitAt = i; gallery.beacon(i);
        if (besideTable(i) && maySit()) { takeKept(i); return; }
        hud.toast(`${bot.display} won and waits for you at ${BL.chessGallery.WHERE[i]}`);
        showGame();
      },
      gaveUp: (i, bot) => {
        if (waitAt !== i) return;
        waitAt = -1; gallery.beacon(-1);
        hud.toast(`${bot.display} stopped waiting for you`);
        showGame();
      }
    } });
    readControl();
    panel = BL.chessHud.create((name, value) => name === "view" ? presetView("board", true) : action(name, value));
    panel.control(control);
    document.querySelector('[data-chess="cpu-head"]').textContent = `Gambit Pit · the CPU (${BL.chessClub.CPU_RATING})`;
    hud.dismissOutside(panel.cardNode, () => { panel.closeCard(); cardTable = -1; cardMode = ""; });
    if (world.chess) restore(world.chess); else idle();
    lightUp(0);
    scene.root = root; scene.camera = camera; scene.input = input;
    scene.debug = { camera, pilot, hud, crew: people, cavemen: people.cavemen, controls: pilot.controls, chess: { view: presetView,
      get game() { return game; }, get play() { return play; }, get selected() { return selected; }, legal, pieces, room, action, actAt, order, get audio() { return audio; },
      get cpu() { return cpu; }, get gameTime() { return gameTime; }, review, live, club, practice, gallery, tableAction, get seated() { return seated; },
      get waitAt() { return waitAt; }, get queueAt() { return queueAt; }, get control() { return control; },
      // A position of the test's own, played as `side` (a mate in one, say).
      position: (fen, side = "w") => begin(side, fen)
    } };
  };
  const advanceClock = () => {
    const s = game.state(), side = s.turn, before = s.clocks[side];
    game.advance(gameTime * 1000);
    // The first-move deadline can abort a match, but never drains either game clock.
    const left = s.clocks[side];
    if (left >= before) return;
    if (!left) { audio.cue("clock-flag"); return; }
    const { MINUTE_MS, COUNTDOWN_MS } = BL.chessAudio;
    if (before > MINUTE_MS && left <= MINUTE_MS) {
      audio.cue("clock-minute");
      hud.toast(`${BL.chessModels.SIDES[side].name} has one minute left`);
    } else if (left <= COUNTDOWN_MS && Math.ceil(left / 1000) < Math.ceil(before / 1000)) {
      audio.cue("clock-second");
    }
  };
  const update = (dt, elapsed) => {
    restorePound();
    restoreCheer();
    for (const g of pitGestures) restorePitPose(g);
    if (seated) {
      if (seated.cave !== people.player) standUp();
      else {
        // The act's press reaches `onPlayerAction` from here, and a tap is taken up so it cannot hold `moving` for good.
        const a = pilot.controls.read(), moved = a.x !== 0 || a.y !== 0;
        if (!seated) { /* the act stood it up */ } else if (draw && draw.table === seated.table) { if (a.x && !draw.me && draw.pick < 0) pickFist(a.x < 0 ? 0 : 1); seated.armed = false; }
        else if (seated.wait > 0) seated.wait -= dt;
        else if (!moved) seated.armed = true;
        else if (seated.armed) standUp(true);
      }
    }
    gallery.step(dt);
    // The table the visitor is at answers presses first: the one it sits at, looks down on, or stands beside.
    if (lookAt >= 0 && !pilot.looking) lookAt = -1;
    { const me = people.player; gallery.focus(seated ? seated.table : lookAt >= 0 ? lookAt : me ? practiceNear(me.root.position.x, me.root.position.z, 2.4) : -1); }
    pilot.readInput(dt);
    steerCheer(dt);
    people.update(dt, elapsed);
    pilot.update(dt);
    if (boardView && pilot.player && !pilot.looking) boardView = false;
    // No crosshair over the board: it is played with the cursor, and given back however the board view ends.
    if (boardView) { document.getElementById("weapon-reticle").hidden = true; reticleHeld = true; }
    else if (reticleHeld) { reticleHeld = false; document.getElementById("weapon-reticle").hidden = !(pilot.player && pilot.player.weapon.aiming); }
    const tableHeld = !!tableCam && tableCam.on && !!seated;
    const boardWords = seated && tableCam ? overView() ? "FPV" : "Overhead" : "Board";
    if (boardWords !== boardLabel && boardButton) { boardLabel = boardWords; boardButton.textContent = boardWords; }
    if (tableHeld) placeTableCam(dt);
    else if (boardView) fitBoard();
    else { camera.orthoMix = 0; camera.fov = FOV; }
    // The roof and the crystals stand between the Board view's eye and the board, so they are put away while it is up.
    for (let i = 0; i < room.lamps.length; i++) room.lamps[i].visible = !boardView;
    room.roof.visible = !boardView;
    if (!tableHeld) keepCameraInside();
    const drivenHere = people.player;
    const pos = drivenHere?.root.position, CM = BL.chessModels;
    const onStand = pos && Math.abs(pos.y - drivenHere.baseY - CM.groundAt(pos.x, pos.z)) < 0.12 ? CM.standAt(pos.x, pos.z) : null;
    if (onStand !== standHere) {
      standHere = onStand; pitWait = null;
      if (onStand && !running() && !panel.cardOpen && !cheer) standCard(onStand);
    }
    if (!panel.cardOpen) standOffer = null;
    if (pitWait && pitWait.station === onStand && !running() && (pitWait.delay -= dt) <= 0) {
      const bot = pitWait.bot || club.freeRegular(onStand.x, onStand.z);
      if (bot && club.pitAvailable(bot)) { panel.closeCard(); begin(onStand.side, undefined, -1, bot, controlOf(control)); }
      else pitWait.delay = 1;
    }
    BL.net.setBody(drivenHere ? drivenHere.traits.name : null);
    if (drivenHere) { const p = drivenHere.root.position; BL.net.sendPose(p.x, p.y - drivenHere.baseY, p.z, drivenHere.root.rotation.y, null, 0, 0, BL.crew.visualState(drivenHere)); BL.net.setHealth(drivenHere.health.value, drivenHere.health.stunned); }
    remotes.update(dt);
    footsteps.update(drivenHere);
    // The club gives way to the visitor's Ooga and the other players.
    bodies.length = 0;
    if (drivenHere) { self.x = drivenHere.root.position.x; self.z = drivenHere.root.position.z; bodies.push(self); }
    for (let i = 0, list = remotes.actors(); i < list.length; i++) bodies.push(list[i]);
    club.update(dt);
    stepDraw(dt);
    guideTime += dt;
    if (readyBot && (readyT -= dt) <= 0) {
      // Not answered: the visitor stands up from the table, which lets it go, as Not now does.
      const bot = readyBot;
      readyBot = null;
      if (seated && seated.table === waitAt) standUp(); else { club.release(waitAt); waitAt = -1; gallery.beacon(-1); }
      hud.toast(`${bot.display} got tired of waiting`);
      showGame();
    }
    showWait();
    panel.seated(!!seated);
    // Walked well away from a table whose game is over, or up out of the pit onto the stair from a finished game on
    // the main board, the visitor is done with it: the board and panel are cleared for the next.
    if (drivenHere && play && play.table >= 0 && !running() && !seatedHere()) {
      BL.chessGallery.toLocal(BL.chessGallery.TABLES[play.table], self.x, self.z, local);
      if (local.x * local.x + local.z * local.z > 64) idle();
    }
    const inPit = !!pos && (CM.groundAt(pos.x, pos.z) < CM.FLOOR + 0.1 || !!CM.standAt(pos.x, pos.z));
    if (pos && !inPit && wasInPit && play && play.table < 0 && !play.letGo && !running()) idle();
    wasInPit = inPit;
    mirror.phase.update(dt, elapsed); mirror.body.update(dt); mirror.body.time = mirror.phase.ripples.time;
    if (pilot.player && Math.abs(avatar.root.position.x) < BL.bifrostModels.WINDOW.halfW
      && avatar.root.position.z + avatar.bodyRadius > BL.chessModels.EXIT_Z && !leaving) leaveFloor();
    if (play && play.grace > 0 && !play.paused) play.grace -= dt;
    if (running()) {
      // The clocks run on the side to move's thinking alone: never while the pieces act a move out, nor through the
      // CPU's pause before it searches, only while the visitor may move or the CPU's search runs. `gameTime` only
      // stops, never jumps, so `move` and `advance` always see it rising.
      // At a table they run only while both sit, and wait for the mover's hand on the clock rather than the pit.
      if (!play.paused && !adjourned() && !showing() && (myTurn() || cpu || cpuChoice)) gameTime += dt;
      advanceClock();
      if (game.state().result) finished();
      else { thinkCpu(dt); stepCoach(2); }
    }
    if (kingAlarm > 0) kingAlarm = Math.max(0, kingAlarm - dt);
    showCoach();
    panel.title(seated || atTable() ? "PRACTICE TABLE" : "GAMBIT PIT");
    if (game) {
      // Before each side's first move no clock runs: neither is lit, and the side to move's window counts down instead.
      const s = game.state(), active = s.result || play.paused || adjourned() || s.first >= 0 ? "" : s.turn;
      panel.clocks(s.untimed ? -1 : s.clocks.w, s.untimed ? -1 : s.clocks.b, active);
      panel.first(adjourned() ? -1 : s.first, s.turn === play.side, opponent());
      if (atTable()) gallery.clock(play.table, s.untimed ? -1 : s.clocks.w, s.untimed ? -1 : s.clocks.b, active);
      else if (!play.letGo) gallery.matchClocks(s);
    }
    // The figures are heard from where the view looks, facing the way it looks: the Ooga, or the board from above.
    { const c = camera.position, t = camera.target; audio.listen(t.x, t.z, t.x - c.x, t.z - c.z); }
    pieces.update(dt, elapsed);
    if (drag.on && drag.lifted) drag.destination = carryTo(drag.x, drag.y, false);
    stepPitGestures(dt);
    stepCheer(dt);
    stepPound(dt);
    glowSquares(elapsed);
    lightUp(elapsed);
    const label = actLabel(drivenHere);
    if (label) { hud.setAct(label); actPrompt = true; }
    else if (actPrompt) { actPrompt = false; pilot.showAct(); }
    S.stepTweens(dt); fx.update(dt, elapsed);
  };
  // The table the visitor is to walk to: one kept for them (a regular waits or comes there), else their own game
  // adjourned there. -1 for none, or once they sit at it.
  const guideTable = () => {
    if (waitAt >= 0 && !(seated && seated.table === waitAt)) return waitAt;
    return adjourned() && !seated ? play.table : -1;
  };
  // Glowing arrows to it: over the table, bobbing, where it shows on screen; else at the screen's edge, pointing the
  // way to turn. Allocates nothing.
  const GUIDE_INSET = 58;
  const chevron = (c, x, y, w, h) => { c.beginPath(); c.moveTo(x - w, y - h); c.lineTo(x, y); c.lineTo(x + w, y - h); c.lineTo(x + w, y - h + 7); c.lineTo(x, y + 7); c.lineTo(x - w, y - h + 7); c.closePath(); c.fill(); };
  const drawGuide = (c, project) => {
    const i = guideTable();
    if (i < 0 || !camera) return;
    const G = BL.chessGallery, t = G.TABLES[i], W = renderer.size.width, H = renderer.size.height;
    const bob = calm ? 0 : Math.sin(guideTime * 4) * 6, pulse = calm ? 1 : 0.72 + 0.28 * Math.sin(guideTime * 5);
    const p = project(t.x, G.TOP + 2.2, t.z);
    c.save();
    c.shadowColor = "rgba(255, 170, 60, 0.95)"; c.shadowBlur = 18; c.fillStyle = "#ffc260"; c.globalAlpha = pulse;
    if (p && p.x > GUIDE_INSET && p.x < W - GUIDE_INSET && p.y > GUIDE_INSET && p.y < H - GUIDE_INSET) {
      for (let n = 0; n < 3; n++) { c.globalAlpha = pulse * (0.45 + 0.275 * n); chevron(c, p.x, p.y + bob + n * 15, 15, 13); }
      c.restore();
      return;
    }
    // Off screen: the way to it on the screen, from where it projects, or (behind the eye) from the view's own axes.
    let dx, dy;
    if (p) { dx = p.x - W / 2; dy = p.y - H / 2; }
    else {
      const e = camera.position, g = camera.target;
      let fx = g.x - e.x, fy = g.y - e.y, fz = g.z - e.z;
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const rl = Math.hypot(fx, fz) || 1, rx = -fz / rl, rz = fx / rl;
      const vx = t.x - e.x, vy = G.TOP - e.y, vz = t.z - e.z;
      dx = vx * rx + vz * rz; dy = -(vx * -rz * fy + vy * (rz * fx - rx * fz) + vz * rx * fy);
      if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = 1;
    }
    const a = Math.atan2(dy, dx), ca = Math.cos(a), sa = Math.sin(a);
    const reach = Math.min((W / 2 - GUIDE_INSET) / Math.max(Math.abs(ca), 1e-3), (H / 2 - GUIDE_INSET) / Math.max(Math.abs(sa), 1e-3));
    c.translate(W / 2 + ca * reach, H / 2 + sa * reach); c.rotate(a - Math.PI / 2);
    for (let n = 0; n < 2; n++) { c.globalAlpha = pulse * (0.55 + 0.45 * n); chevron(c, 0, bob + n * 15, 17, 15); }
    c.restore();
  };
  const extra = (c, project) => { remotes.drawNames(c, project); drawGuide(c, project); };
  const onKey = e => {
    if (BL.controls.matches(e, "view") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !leaving && pilot.modeAction("mode-toggle")) { e.preventDefault(); return true; }
    // Escape only steps back: out of the resign question, the piece picked up, a look such as the Board view (back to
    // the Ooga's own view as it was), or a captured cursor. It never leaves the cave; the mirror and Leave do that.
    if (BL.controls.matches(e, "escape")) { if (drag.on) { input.reset(); deselect(); showTable(); return true; } if (panel.cardOpen) { panel.closeCard(); cardTable = -1; cardMode = ""; } else if (panel.asking) panel.cancel(); else if (selected >= 0) { deselect(); showTable(); } else { if (seated) standUp(); pilot.escape(); } return true; }
    if (BL.controls.matches(e, "resetView") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return pilot.resetCamera();
    return !leaving && !seated && BL.crew.signatureKeyDown(e, people);
  };
  const leave = () => {
    // A search in progress holds the game mid-move, so it is let go before the game is saved. A piece in hand is
    // forgotten with the figures it stands among.
    drag.on = false; hoverSquare = hoverTable = -1; waitKey = -1; cardMode = ""; shownResult = null; reticleHeld = false;
    restorePound(); pound.time = 0; clearCheer();
    clearPitGestures(); pitVisitor = housePlayer = null; wasInPit = false;
    dropCpu(); dropCoach(); deselect();
    if (seated) { BL.crew.bendKnees(seated.cave.parts, false); seated = null; }
    standHere = standOffer = pitWait = null;
    dropFists(); waitAt = queueAt = cardTable = lookAt = -1; readyBot = null; choose = draw = null; drawPawns.length = 0;
    tableCam = null;
    if (boardButton) boardButton.textContent = "Board";
    boardButton = null; boardLabel = "Board";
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
    if (room) set.add(room.ringGeometry.move).add(room.ringGeometry.take).add(room.ringGeometry.pick).add(room.ringGeometry.alarm);
    if (pieces) pieces.liveGeometry(set); if (avatar) set.add(avatar.headOpen).add(avatar.headClosed); if (remotes) remotes.liveGeometry(set);
  };
  const stats = () => { let allNodes = 0, visibleNodes = 0; const walk = n => { allNodes++; for (const c of n.children) walk(c); }; walk(root); S.traverseVisible(root, () => visibleNodes++); return { allNodes, visibleNodes, targets: input.targetCount, tweens: S.tweenCount(), ...fx.stats(), ...pieces.stats(), ...club.stats(), ...(remotes ? remotes.stats() : {}) }; };
  // Voice zone: Ooga's Gambit, a portal of its own off the ₿IFRÖST chamber.
  const scene = BL.deferred.scene("chess", { id: "chess", wip: true, voiceZone: "chess-cavern", micKey: true, enter, update, overlay: dt => fx.drawOverlay(dt, extra), onKey, leave, liveGeometry, stats, renderOpts,
    onDonation(donation, counted = null) {
      ctxGame.recordDonation(donation, counted && counted.exact);
      world.level = Math.min(BL.pile.MAX_BANANAS, world.level + (counted ? counted.exact : BL.game.bananasFor(donation.sats)));
    }, root: null, camera: null, input: null, debug: null,
    agent: null, agentView: null, agentControls: null, agentHandoff: null, get inMotion() { return !!room; } });
  scene.controlsHelp = touch => { const help = pilot.controlsHelp(touch); if (!seated) BL.crew.signatureHelp(help, pilot.player, touch); help.title = "Ooga's Gambit · " + help.title; return help; };
  scene.controlsHelpHold = on => { pilot.controls.reset(); pilot.setMenuOpen(on, false); };
})();
