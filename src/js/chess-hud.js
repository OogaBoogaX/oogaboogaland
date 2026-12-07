// The Gambit Cave's panel: the start buttons (a side against the CPU), whose move it is, both clocks, what each side
// has taken, the score sheet (each move a button that shows the board as it stood after it), Pause, Resign, and the
// results card. The scene calls it every frame; it writes the page only when what it shows changes. Its buttons go to
// the scene's `action(name, value)`: start (with a side), pause, resign, undo, view (a move's number of plies), step
// (one back or on), live, resume, again, close. Undo and Play on from here are offered only while the scene's view
// says the game may be cut back (`undo`, `resume`). Resign asks first, here: the panel's Resign only opens the question, and the
// scene hears resign only from its answer.
(() => {
  "use strict";
  const BL = window.BL;
  const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"], PLURAL = ["", "pawns", "knights", "bishops", "rooks", "queens", "kings"];
  const SIDE = { w: "Bone", b: "Charcoal" };
  const LOW_MS = 60000;
  const create = (action) => {
    const host = document.getElementById("chess"), stop = new AbortController();
    const q = (name) => host.querySelector(`[data-chess="${name}"]`);
    const el = { status: q("status"), start: q("start"), game: q("game"), clockW: q("clock-w"), clockB: q("clock-b"), timeW: q("time-w"), timeB: q("time-b"),
      takenW: q("taken-w"), takenB: q("taken-b"), moves: q("moves"), live: q("live"), pause: q("pause"), undo: q("undo"), resultUndo: q("result-undo"), resume: q("resume"), controls: q("controls"), confirm: q("confirm"), results: document.getElementById("chess-results"), title: q("result-title"), line: q("result-line") };
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-chess-action]");
      if (!b) return;
      b.blur();
      const name = b.dataset.chessAction;
      if (name === "ask-resign") { ask(true); return; }
      if (name === "keep") { ask(false); return; }
      if (name === "resign") ask(false);
      action(name, b.dataset.chessSide ?? b.dataset.chessPly);
    }, { signal: stop.signal });
    // The question before a resignation: it stands in for Pause and Resign until answered, or until the game ends.
    let asking = false;
    const ask = (on) => {
      if (asking === on) return;
      asking = on;
      el.confirm.hidden = !on;
      el.controls.hidden = on || shown.phase !== "playing";
      if (on) el.confirm.querySelector('[data-chess-action="keep"]').focus();
    };
    const shown = { status: "", phase: "", w: -1, b: -1, active: "", lowW: false, lowB: false, takenW: "", takenB: "", paused: null, undo: null, resume: null, notes: -1, at: -2, first: null };
    const plies = [];
    const setText = (node, key, text) => { if (shown[key] !== text) { shown[key] = text; node.textContent = text; } };
    let notice = "", noticeFor = "";
    const update = (view) => {
      if (shown.phase !== view.phase) {
        shown.phase = view.phase;
        el.start.hidden = view.phase === "playing";
        el.game.hidden = view.phase === "idle";
        if (view.phase !== "playing") ask(false);
        el.controls.hidden = asking || view.phase !== "playing";
      }
      const paused = !!view.paused;
      if (shown.paused !== paused) { shown.paused = paused; el.pause.textContent = paused ? "Resume" : "Pause"; el.pause.classList.toggle("on", paused); }
      const undo = !!view.undo;
      if (shown.undo !== undo) { shown.undo = undo; el.undo.disabled = !undo; el.resultUndo.hidden = !undo; }
      const resume = !!view.resume;
      if (shown.resume !== resume) { shown.resume = resume; el.resume.hidden = !resume; }
      const ply = view.view ?? -1;
      const status = ply >= 0 ? (ply ? `Looking back: after ${Math.ceil(ply / 2)}${ply % 2 ? "." : "…"} ${view.note}. Press Now to return.` : "Looking back: the opening position. Press Now to return.")
        : view.phase === "idle" ? "Walk to a station, or choose a side."
        : view.phase === "over" ? "Game over."
          : paused ? "Paused. Both clocks are stopped."
          : view.turn === view.side ? (view.check ? "Check! Your move." : `Your move, ${SIDE[view.side]}.`)
            : view.thinking ? `${view.opponent || "The CPU"} is thinking…` : view.check ? `Check! ${view.opponent || "The CPU"}'s move.` : `${view.opponent || "The CPU"}'s move.`;
      // A notice holds until the position it was given in moves on.
      if (notice && noticeFor !== status) notice = "";
      setText(el.status, "status", notice || status);
      noticeFor = status;
    };
    const time = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const clocks = (w, b, active) => {
      const sw = Math.ceil(Math.max(0, w) / 1000), sb = Math.ceil(Math.max(0, b) / 1000);
      if (shown.w !== sw) { shown.w = sw; el.timeW.textContent = time(w); }
      if (shown.b !== sb) { shown.b = sb; el.timeB.textContent = time(b); }
      const a = active || "";
      if (shown.active !== a) { shown.active = a; el.clockW.classList.toggle("active", a === "w"); el.clockB.classList.toggle("active", a === "b"); }
      const lowW = w < LOW_MS, lowB = b < LOW_MS;
      if (shown.lowW !== lowW) { shown.lowW = lowW; el.clockW.classList.toggle("low", lowW); }
      if (shown.lowB !== lowB) { shown.lowB = lowB; el.clockB.classList.toggle("low", lowB); }
    };
    const tally = (counts) => {
      const parts = [];
      for (let t = 5; t >= 1; t--) if (counts[t]) parts.push(counts[t] === 1 ? `a ${NAMES[t]}` : `${counts[t]} ${PLURAL[t]}`);
      return parts.length ? parts.join(", ") : "nothing yet";
    };
    const captured = (c) => { setText(el.takenW, "takenW", tally(c.w)); setText(el.takenB, "takenB", tally(c.b)); };
    const results = (r) => {
      el.results.hidden = !r;
      if (!r) return;
      el.title.textContent = r.words;
      el.line.textContent = !r.winner ? "A draw. Nobody's king falls today."
        : r.winner === r.side ? `You win, playing ${SIDE[r.side]}.` : `${r.opponent || "The CPU"} wins, playing ${SIDE[r.winner]}.`;
      el.results.querySelector('[data-chess-action="again"]').focus();
    };
    // The score sheet: a row a move pair, each move a button; the one shown is lit, the board as it stands when none is.
    const moves = (notes, view) => {
      if (shown.notes !== notes.length || shown.first !== notes[0]) {
        shown.notes = notes.length; shown.first = notes[0]; shown.at = -2;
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
      if (b) { b.classList.add("on"); b.scrollIntoView({ block: "nearest" }); }
      else if (!at) el.moves.scrollTop = 0;
    };
    const setNotice = (text) => { notice = text; shown.status = ""; };
    const dispose = () => {
      stop.abort();
      el.results.hidden = true;
      el.timeW.textContent = el.timeB.textContent = time(BL.chessSim.CLOCK_MS);
      el.clockW.classList.remove("active", "low"); el.clockB.classList.remove("active", "low");
      ask(false);
      el.moves.replaceChildren(); el.live.hidden = true; el.undo.disabled = true; el.resultUndo.hidden = true; el.resume.hidden = true; el.pause.textContent = "Pause"; el.pause.classList.remove("on");
    };
    return { update, clocks, captured, moves, results, notice: setNotice, dispose,
      get asking() { return asking; }, cancel: () => ask(false) };
  };
  BL.chessHud = { create };
})();
