// Ooga's Gambit's panel: the start buttons (a side against the CPU), whose move it is, both clocks, what each side
// has taken, the score sheet (each move a button that shows the board as it stood after it), Pause, Resign, and how
// the game ended (`results`: its words faded in over the upper view, never over the board or the panel, so the game
// stays there to look back over). The scene calls it every frame; it writes the page only when what it shows changes.
// Its buttons go to the scene's `action(name, value)`: start (with a side), pause, resign, undo, view (a move's number
// of plies), step (one back or on), live, resume, again, close. Once the game is over the row of Undo, Pause and Resign
// holds Play again, Take back (Undo's button, while the clocks leave time to take back), and the ways out instead.
// Undo and Play on from here are offered only while the scene's view says the game may be cut back (`undo`, `resume`). Resign asks first, here: the panel's Resign only opens the question, and the
// scene hears resign only from its answer. A practice table's card (`card`: a modal dialog with the table's name, what is
// going on there, the time control to choose and what the visitor may do) sends its choices on as `table-…` actions and
// `control` (the time control's id); the panel's waiting line (`wait`) says what the visitor waits for at the tables, with
// `wait-ready` (a regular sat down across and asks whether the visitor is ready), `wait-call` and `wait-stop`.
// The start row chooses the time control too (`control(id)` lights the one chosen); an untimed game's clocks (a time under
// 0) are put away, and a coached one shows its coach's line (`coach`: the words, how the last move was graded,
// whether Hint may be asked for), whose Hint sends `hint`.
(() => {
  "use strict";
  const BL = window.BL;
  const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"], PLURAL = ["", "pawns", "knights", "bishops", "rooks", "queens", "kings"];
  const SIDE = { w: "Bone", b: "Charcoal" };
  // Build the intro emblem once. Each strip joins two octagonal rings of the pawn.
  const buildEmblem = (board) => {
    if (board.childElementCount) return;
    const face = (width, height, transform, color) => {
      const node = document.createElement("i");
      node.style.width = width + "px"; node.style.height = height + "px";
      node.style.marginLeft = -width / 2 + "px";
      node.style.transform = transform; node.style.backgroundColor = color;
      board.append(node);
      return node;
    };
    const edges = ["#946432", "#79512d", "#a67542", "#81552f"];
    for (let side = 0; side < 4; side++) {
      face(52, 5, `rotateZ(${side * 90}deg) translateY(26px) rotateX(-90deg)`, edges[side]);
    }
    // Radius and height from the foot, through the collar, to the top of the head.
    const profile = [[9, 0], [9, 2], [7, 4], [6, 5], [3, 12], [5, 13], [5, 15], [3, 16], [5, 18], [6, 21], [5, 24], [3, 26], [0, 27]];
    const shades = ["#e5c89a", "#cfac7e", "#bc986d", "#d6b78c", "#ebd2aa", "#fff0cc", "#f8e4bf", "#eed8b1"];
    const halfSide = Math.sin(Math.PI / 8), apothem = Math.cos(Math.PI / 8);
    for (let ring = 1; ring < profile.length; ring++) {
      const [r, z] = profile[ring - 1], [next, top] = profile[ring];
      const width = 2 * halfSide * Math.max(r, next), run = (next - r) * apothem;
      const height = Math.hypot(top - z, run), pitch = Math.atan2(top - z, run);
      const inset = radius => (width / 2 - radius * halfSide) + "px";
      for (let side = 0; side < 8; side++) {
        const transform = `translate3d(13px, -13px, ${z}px) rotateZ(${45 * side}deg) translateY(${r * apothem}px) rotateX(${pitch}rad)`;
        const node = face(width, height, transform, shades[side]);
        node.style.clipPath = `polygon(${inset(r)} 0, calc(100% - ${inset(r)}) 0, calc(100% - ${inset(next)}) 100%, ${inset(next)} 100%)`;
      }
    }
  };
  const create = (action) => {
    const host = document.getElementById("chess"), stop = new AbortController();
    const q = (name) => host.querySelector(`[data-chess="${name}"]`);
    buildEmblem(q("emblem"));
    const el = { card: q("card"), cardTitle: q("card-title"), cardLine: q("card-line"), cardControl: q("card-control"), cardActions: q("card-actions"),
      wait: q("wait"), waitLine: q("wait-line"), waitReady: q("wait-ready"), waitCall: q("wait-call"), waitStop: q("wait-stop"), status: q("status"), start: q("start"), game: q("game"), clockW: q("clock-w"), clockB: q("clock-b"), timeW: q("time-w"), timeB: q("time-b"), first: q("first"),
      takenW: q("taken-w"), takenB: q("taken-b"), moves: q("moves"), live: q("live"), pause: q("pause"), undo: q("undo"), resign: q("ask-resign"), again: q("again"), leave: q("leave"), resume: q("resume"), controls: q("controls"), confirm: q("confirm"), results: document.getElementById("chess-results"), resultTitle: q("result-title"), line: q("result-line"), resultClose: q("result-close"),
      startControl: q("start-control"), clocks: q("clocks"), clocksHead: q("clocks-head"), title: q("title"), coach: q("coach"), coachLine: q("coach-line"), hint: q("hint") };
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-chess-action]");
      if (!b) return;
      b.blur();
      const name = b.dataset.chessAction;
      if (name === "ask-resign") { ask(true); return; }
      if (name === "keep") { ask(false); return; }
      if (name === "resign") ask(false);
      action(name, b.dataset.chessSide ?? b.dataset.chessPly ?? b.dataset.chessControl ?? b.dataset.chessValue);
    }, { signal: stop.signal });
    // The card: rebuilt each time it opens (and when its time control changes), its first offer focused. An offer may
    // carry a `value` handed on with its action; an entry with a `heading` is a caption over the offers after it, and
    // `list` lets a long list of offers scroll under the card's title.
    const card = (view) => {
      el.cardTitle.textContent = view.title;
      el.cardLine.textContent = view.line;
      el.cardControl.hidden = !view.control;
      for (const b of el.cardControl.querySelectorAll("[data-chess-control]")) b.setAttribute("aria-pressed", String(b.dataset.chessControl === view.chosen));
      el.cardActions.replaceChildren();
      el.cardActions.classList.toggle("chess-card-list", !!view.list);
      let first = null;
      for (const o of view.options) {
        if (o.heading) { const h = document.createElement("p"); h.className = "chess-card-caption"; h.textContent = o.heading; el.cardActions.append(h); continue; }
        const b = document.createElement("button"), label = document.createElement("b"), note = document.createElement("small");
        b.type = "button"; b.dataset.chessAction = o.action;
        if (o.value !== undefined) b.dataset.chessValue = String(o.value);
        if (o.primary) b.classList.add("chess-card-primary");
        label.textContent = o.label; note.textContent = o.disabled || o.note;
        b.disabled = !!o.disabled;
        b.append(label, note);
        el.cardActions.append(b);
        if (!first && !b.disabled) first = b;
      }
      // Opened or turned to another page, its first offer takes the focus; changed while open for a time control
      // chosen (`view.keep`), the choice keeps it.
      if (!el.card.open) el.card.showModal();
      if (view.keep && !el.cardControl.hidden) el.cardControl.querySelector('[aria-pressed="true"]')?.focus();
      else (first || el.card.querySelector(".modal-close")).focus();
    };
    const closeCard = () => { if (el.card.open) el.card.close(); };
    // What the visitor waits for, or null: its line, whether a regular may be called meanwhile, whether one sat down
    // across asks if they are ready, and the stop's label.
    const shownWait = { text: null, call: null, ready: null, stop: null };
    const wait = (view) => {
      const text = view ? view.text : "", call = !!(view && view.call), ready = view && view.ready ? view.go || "Ready" : "", label = view ? view.stop : "";
      if (shownWait.text === text && shownWait.call === call && shownWait.ready === ready && shownWait.stop === label) return;
      shownWait.text = text; shownWait.call = call; shownWait.ready = ready; shownWait.stop = label;
      if (ready) el.waitReady.textContent = ready;
      el.wait.hidden = !view;
      el.waitLine.textContent = text;
      el.waitCall.hidden = !call;
      el.waitReady.hidden = !ready;
      el.waitStop.textContent = label || "Stop waiting";
    };
    // The question before a resignation: it stands in for Pause and Resign until answered, or until the game ends.
    let asking = false;
    const ask = (on) => {
      if (asking === on) return;
      asking = on;
      el.confirm.hidden = !on;
      el.controls.hidden = on || shown.phase === "idle";
      if (on) el.confirm.querySelector('[data-chess-action="keep"]').focus();
    };
    const shown = { status: "", phase: "", w: -1, b: -1, active: "", takenW: "", takenB: "", paused: null, undo: null, resume: null, notes: -1, at: -2, first: null, last: null };
    const plies = [];
    const setText = (node, key, text) => { if (shown[key] !== text) { shown[key] = text; node.textContent = text; } };
    let notice = "", noticeFor = "";
    // The row's buttons by the game's phase: Undo, Pause and Resign while it runs; Play again, Take back (only while it
    // may be done) and the ways out once it is over.
    // The side buttons start a game against the CPU on the main board, from nothing: never while a game is on or over
    // (Play again stands in for them then), nor while the visitor sits at a practice table, which they would leave.
    let seatedAt = false;
    const start = () => { el.start.hidden = shown.phase !== "idle" || seatedAt; };
    const seated = (on) => { if (seatedAt !== on) { seatedAt = on; start(); } };
    const row = () => {
      const over = shown.phase === "over";
      // Looking back over a finished game there is no Now: its way back is to the final position.
      el.live.textContent = over ? "Final position" : "Now";
      el.controls.dataset.phase = over ? "over" : "playing";
      el.undo.textContent = over ? "Take back" : "Undo";
      el.undo.disabled = !shown.undo;
      el.undo.hidden = over && !shown.undo;
      el.pause.hidden = el.resign.hidden = over;
      el.again.hidden = el.resultClose.hidden = el.leave.hidden = !over;
    };
    const update = (view) => {
      const undo = !!view.undo;
      if (shown.phase !== view.phase || shown.undo !== undo) {
        const phase = shown.phase !== view.phase;
        shown.phase = view.phase; shown.undo = undo;
        if (phase) {
          start();
          el.game.hidden = view.phase === "idle";
          if (view.phase !== "playing") ask(false);
          el.controls.hidden = asking || view.phase === "idle";
        }
        row();
      }
      const paused = !!view.paused;
      if (shown.paused !== paused) { shown.paused = paused; el.pause.textContent = paused ? "Resume" : "Pause"; el.pause.classList.toggle("on", paused); }
      const resume = !!view.resume;
      if (shown.resume !== resume) { shown.resume = resume; el.resume.hidden = !resume; }
      const ply = view.view ?? -1;
      // Looking back puts the result's words away for good.
      if (ply >= 0 && !el.results.hidden) el.results.hidden = true;
      const back = view.phase === "over" ? "Press Final position to return." : "Press Now to return.";
      const status = ply >= 0 ? (ply ? `Looking back: after ${Math.ceil(ply / 2)}${ply % 2 ? "." : "…"} ${view.note}. ${back}` : `Looking back: the opening position. ${back}`)
        : view.phase === "idle" ? "Walk to a station or a practice table, or choose a side."
        : view.phase === "over" ? "Game over."
          : view.adjourned ? `Adjourned. Both clocks are stopped; sit back down at ${view.adjourned} to play on.`
          : paused ? "Paused. Both clocks are stopped."
          : view.turn === view.side ? (view.check ? "Check! Your move." : `Your move, ${SIDE[view.side]}.`)
            : view.thinking ? `${view.opponent || "The CPU"} is thinking…` : view.check ? `Check! ${view.opponent || "The CPU"}'s move.` : `${view.opponent || "The CPU"}'s move.`;
      // A notice holds until the position it was given in moves on.
      if (notice && noticeFor !== status) notice = "";
      setText(el.status, "status", notice || status);
      noticeFor = status;
    };
    const time = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const { MINUTE_MS, COUNTDOWN_MS } = BL.chessAudio;
    const clockText = (side, clock, text, ms) => {
      const sec = ms < 0 ? -1 : Math.ceil(ms / 1000);
      if (shown[side] === sec) return;
      shown[side] = sec;
      text.textContent = sec < 0 ? "Untimed" : time(ms);
      clock.classList.toggle("low", sec >= 0 && sec * 1000 <= MINUTE_MS);
      clock.classList.toggle("critical", sec >= 0 && sec * 1000 <= COUNTDOWN_MS);
    };
    const control = (id) => { for (const b of el.startControl.querySelectorAll("[data-chess-control]")) b.setAttribute("aria-pressed", String(b.dataset.chessControl === id)); };
    const shownCoach = { text: null, grade: null, hint: null };
    const coach = (view) => {
      const text = view ? view.text : "", grade = view ? view.grade || "" : "", hint = !!(view && view.hint);
      if (shownCoach.text === text && shownCoach.grade === grade && shownCoach.hint === hint) return;
      shownCoach.text = text; shownCoach.grade = grade; shownCoach.hint = hint;
      el.coach.hidden = !view;
      el.coachLine.textContent = text;
      if (grade) el.coach.dataset.grade = grade; else delete el.coach.dataset.grade;
      el.hint.disabled = !hint;
    };
    const clocks = (w, b, active) => {
      // An untimed game has no clocks to show.
      const none = w < 0;
      if (el.clocks.hidden !== none) el.clocks.hidden = el.clocksHead.hidden = none;
      clockText("w", el.clockW, el.timeW, w);
      clockText("b", el.clockB, el.timeB, b);
      const a = active || "";
      if (shown.active !== a) { shown.active = a; el.clockW.classList.toggle("active", a === "w"); el.clockB.classList.toggle("active", a === "b"); }
    };
    // Before each side's first move no clock runs: the seconds the side to move has left for it (`ms` -1 once the
    // clocks run), whether that side is the visitor's, and who the other is.
    let firstShown = -2, firstWho = null;
    const first = (ms, mine, opponent) => {
      const key = ms < 0 ? -1 : Math.ceil(ms / 1000) * 2 + (mine ? 1 : 0);
      const who = opponent || "";
      if (key === firstShown && who === firstWho) return;
      firstShown = key; firstWho = who;
      el.first.hidden = ms < 0;
      if (ms < 0) return;
      const left = Math.ceil(ms / 1000);
      el.first.textContent = mine ? `Make your first move · ${left} s, or the game is aborted` : `${opponent || "The CPU"} has ${left} s to make a first move`;
    };
    const tally = (counts) => {
      const parts = [];
      for (let t = 5; t >= 1; t--) if (counts[t]) parts.push(counts[t] === 1 ? `a ${NAMES[t]}` : `${counts[t]} ${PLURAL[t]}`);
      return parts.length ? parts.join(", ") : "nothing yet";
    };
    const captured = (c) => { setText(el.takenW, "takenW", tally(c.w)); setText(el.takenB, "takenB", tally(c.b)); };
    // How the game ended, `r.me` and `r.opponent` the two players' names; shown again (a fresh fade) for each result.
    const results = (r) => {
      el.results.hidden = !r;
      if (!r) return;
      sign(el.resultTitle, r.words.toUpperCase());
      // At a practice table the way out gets the visitor up from it; in the pit it only leaves the game there.
      el.resultClose.textContent = r.table ? "Leave the table" : "Walk the board";
      // Every word in capitals but the players' names, which stand as they are written.
      const them = r.opponent && r.opponent !== "The CPU" ? r.opponent : "THE CPU", me = r.me || "YOU";
      el.results.dataset.result = r.kind === "abort" ? "none" : !r.winner ? "draw" : r.winner === r.side ? "won" : "lost";
      sign(el.line, r.kind === "abort" ? `${r.mine ? me : them} DIDN'T MAKE A FIRST MOVE IN TIME. NOBODY WINS. NOTHING IS RATED.`
        : !r.winner ? `${me} AND ${them} DRAW`
        : r.winner === r.side ? `${me} DEFEATS ${them}` : `${them} DEFEATS ${me}`);
    };
    // Words in the carved signs' lettering where the signs spell every letter of them (a name may not), else as text.
    const signable = (raw) => {
      for (const ch of String(raw)) if (ch !== " " && !BL.signGlyphs.SIGN_GLYPHS[ch]) return false;
      return true;
    };
    const sign = (node, words) => {
      if (signable(words)) { BL.signGlyphs.letter(node, words); return; }
      node.removeAttribute("role"); node.removeAttribute("aria-label");
      node.textContent = words;
    };
    // The panel's carved title: the Gambit Pit's, or a practice table's while the visitor plays or sits at one.
    let titleShown = "GAMBIT PIT";
    const title = (words) => { if (words !== titleShown) { titleShown = words; sign(el.title, words); } };
    // The score sheet: a row a move pair, each move a button; the one shown is lit, the board as it stands when none is.
    const moves = (notes, view) => {
      if (shown.notes !== notes.length || shown.first !== notes[0] || shown.last !== notes[notes.length - 1]) {
        shown.notes = notes.length; shown.first = notes[0]; shown.last = notes[notes.length - 1]; shown.at = -2;
        el.moves.replaceChildren(); plies.length = 0;
        for (let i = 0; i < notes.length; i += 2) {
          const row = document.createElement("li");
          const n = document.createElement("span"); n.textContent = `${i / 2 + 1}.`; row.append(n);
          for (let k = i; k < Math.min(i + 2, notes.length); k++) {
            const b = document.createElement("button");
            b.type = "button"; b.dataset.chessAction = "view"; b.dataset.chessPly = String(k + 1); b.textContent = notes[k];
            row.append(b); plies.push(b);
          }
          el.moves.append(row);
        }
      }
      const at = view < 0 ? notes.length : view;
      if (shown.at === at) return;
      if (shown.at > 0 && plies[shown.at - 1]) plies[shown.at - 1].classList.remove("on");
      shown.at = at;
      el.live.hidden = view < 0;
      const b = plies[at - 1];
      // Only the score sheet scrolls to it: scrollIntoView would scroll the page too, bringing a folded panel back.
      if (b) {
        b.classList.add("on");
        const box = el.moves.getBoundingClientRect(), r = b.getBoundingClientRect();
        if (r.top < box.top) el.moves.scrollTop += r.top - box.top;
        else if (r.bottom > box.bottom) el.moves.scrollTop += r.bottom - box.bottom;
      }
      else if (!at) el.moves.scrollTop = 0;
    };
    const setNotice = (text) => { notice = text; shown.status = ""; };
    const dispose = () => {
      stop.abort();
      el.results.hidden = true;
      el.timeW.textContent = el.timeB.textContent = time(BL.chessSim.CLOCK_MS);
      el.clocks.hidden = el.clocksHead.hidden = false;
      title("GAMBIT PIT");
      el.clockW.classList.remove("active", "low", "critical"); el.clockB.classList.remove("active", "low", "critical");
      el.first.hidden = true;
      ask(false);
      el.moves.replaceChildren(); el.live.hidden = true; el.resume.hidden = true; el.pause.textContent = "Pause"; el.pause.classList.remove("on");
      shown.phase = ""; shown.undo = false; row();
      closeCard(); el.cardActions.replaceChildren(); wait(null); coach(null);
    };
    return { update, seated, clocks, control, coach, title, first, captured, moves, results, notice: setNotice, card, closeCard, wait, dispose,
      get asking() { return asking; }, cancel: () => ask(false), get cardOpen() { return el.card.open; }, cardNode: el.card };
  };
  BL.chessHud = { create };
})();
