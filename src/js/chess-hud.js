// Ooga's Gambit's panel: the start buttons (a side against the CPU), whose move it is, both clocks, what each side
// has taken, the score sheet (each move a button that shows the board as it stood after it), Pause, Resign, and the
// results card. The scene calls it every frame; it writes the page only when what it shows changes. Its buttons go to
// the scene's `action(name, value)`: start (with a side), pause, resign, undo, view (a move's number of plies), step
// (one back or on), live, resume, again, close. Undo and Play on from here are offered only while the scene's view
// says the game may be cut back (`undo`, `resume`). Resign asks first, here: the panel's Resign only opens the question, and the
// scene hears resign only from its answer. A practice table's card (`card`: a modal dialog with the table's name, what is
// going on there, the time control to choose and what the visitor may do) sends its choices on as `table-…` actions and
// `control` (the time control's id); the panel's waiting line (`wait`) says what the visitor waits for at the tables, with
// `wait-ready` (a regular sat down across and asks whether the visitor is ready), `wait-call` and `wait-stop`.
(() => {
  "use strict";
  const BL = window.BL;
  const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"], PLURAL = ["", "pawns", "knights", "bishops", "rooks", "queens", "kings"];
  const SIDE = { w: "Bone", b: "Charcoal" };
  const LOW_MS = 60000;
  const create = (action) => {
    const host = document.getElementById("chess"), stop = new AbortController();
    const q = (name) => host.querySelector(`[data-chess="${name}"]`);
    const el = { card: q("card"), cardTitle: q("card-title"), cardLine: q("card-line"), cardControl: q("card-control"), cardActions: q("card-actions"),
      wait: q("wait"), waitLine: q("wait-line"), waitReady: q("wait-ready"), waitCall: q("wait-call"), waitStop: q("wait-stop"), status: q("status"), start: q("start"), game: q("game"), clockW: q("clock-w"), clockB: q("clock-b"), timeW: q("time-w"), timeB: q("time-b"), first: q("first"),
      takenW: q("taken-w"), takenB: q("taken-b"), moves: q("moves"), live: q("live"), pause: q("pause"), undo: q("undo"), resultUndo: q("result-undo"), resume: q("resume"), controls: q("controls"), confirm: q("confirm"), results: document.getElementById("chess-results"), title: q("result-title"), line: q("result-line"), resultClose: q("result-close") };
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
    // Before each side's first move no clock runs: the seconds the side to move has left for it (`ms` -1 once the
    // clocks run), whether that side is the visitor's, and who the other is.
    let firstShown = -2;
    const first = (ms, mine, opponent) => {
      const key = ms < 0 ? -1 : Math.ceil(ms / 1000) * 2 + (mine ? 1 : 0);
      if (key === firstShown) return;
      firstShown = key;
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
    const results = (r) => {
      el.results.hidden = !r;
      if (!r) return;
      BL.signGlyphs.letter(el.title, r.words);
      // At a practice table the card's way out gets the visitor up from it; in the pit it only steps off the card.
      el.resultClose.textContent = r.table ? "Leave the table" : "Walk the board";
      el.line.textContent = r.kind === "abort" ? (r.mine ? "You didn't make your first move in time. Nobody wins, nothing is rated." : `${r.opponent || "The CPU"} didn't make a first move in time. Nobody wins, nothing is rated.`)
        : !r.winner ? "A draw. Nobody's king falls today."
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
      closeCard(); el.cardActions.replaceChildren(); wait(null);
    };
    return { update, clocks, first, captured, moves, results, notice: setNotice, card, closeCard, wait, dispose,
      get asking() { return asking; }, cancel: () => ask(false), get cardOpen() { return el.card.open; }, cardNode: el.card };
  };
  BL.chessHud = { create };
})();
