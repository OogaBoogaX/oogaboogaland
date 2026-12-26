// The chip leaderboard the banner's chips button opens in the Ember Den: everyone who has ever played, highest first, each
// total less the free chips they were given and have not paid back (the Worker's /api/poker-chips), beside their Ooga's face
// (drawn as its row scrolls into view), opening at the visitor's own row, with their own chips under the list. Read as it
// opens and every REFRESH_MS while it stays open. A result just seen at the visitor's own seat shows in their row at once,
// marked as saving (and read every SAVING_MS) until the server's list has it.
// Settling up, in the footer: a player on their feet pays back the free chips they were given, as many as they hold, after
// a confirmation that says what their chips become. Their score never moves: chips and borrowed chips fall together.
// In a private room with a game (`open`'s `room`) it is that game's own standings instead, as the table's page has them:
// nothing is read from the Worker, and there is nothing to settle.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const WAIT_MS = 300, REFRESH_MS = 10000, SAVING_MS = 3000, FACE_PX = 96;
  const say = (n) => BL.pokerPrefs.chips(n).replace("-", "−");
  // An Ooga's face is drawn once per revision, on its own canvas, and kept while they are on the board.
  const faces = new Map();
  const nameOf = (login) => BL.net.characterOf(login)?.handle || login;
  // `recount` asks the server for the visitor's chips again; `settle` asks it to settle them up.
  const create = (hud, recount, settle) => {
    const dialog = document.querySelector('[data-poker="chips-board"]');
    const list = dialog.querySelector("ol"), status = dialog.querySelector('[role="status"]');
    const total = dialog.querySelector("footer > output"), note = dialog.querySelector("footer > small"), debt = dialog.querySelector('[data-poker="settle"]');
    let request = null, presented = null, frame = 0, timer = 0, shown = "", own = null, heard = null, saving = false, agreed = 0;
    let aim = false, asking = false, debtShown = "", local = null;
    const title = dialog.querySelector("#poker-chips-title"), detail = dialog.querySelector("#poker-chips-detail"), TITLE = title.textContent, DETAIL = detail.textContent;
    const cell = (tag, text, kind = "") => { const n = document.createElement(tag); n.textContent = text; n.className = kind; return n; };
    // One face a frame, as its row comes into view, so a long list is up at once.
    const due = [];
    const paint = () => {
      const canvas = due.shift();
      if (!canvas) { frame = 0; return; }
      if (canvas.isConnected && !canvas.dataset.drawn) {
        BL.hud.renderFaceIcon(canvas, BL.models.caveman(BL.contributors.traitsFor(canvas.dataset.name)), null, FACE_PX);
        canvas.dataset.drawn = "1";
      }
      frame = requestAnimationFrame(paint);
    };
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); due.push(e.target); }
      if (due.length && !frame) frame = requestAnimationFrame(paint);
    }, { root: list, rootMargin: "200px 0px" });
    const offFaces = BL.characterLive.subscribe(handle => {
      for (const [name, canvas] of faces) if (name.toLowerCase() === handle.toLowerCase()) {
        delete canvas.dataset.drawn;
        if (dialog.open) seen.observe(canvas);
      }
    });
    // The visitor's own row, in the middle of the list, once each time the board opens.
    const aimAt = () => {
      const row = aim && dialog.open && list.querySelector(".yours");
      if (row) { aim = false; row.scrollIntoView({ block: "center" }); }
    };
    // The server's list, with a result of the visitor's it has yet to hear of in its place. One it never agrees to is let
    // go, and this page's count, which may be the one behind, read again.
    const withOwn = (leaders) => {
      const me = BL.net.state.me, result = own()[2], was = saving;
      saving = false;
      if (!me || !result) { if (was) recount(); return leaders; }
      if (result.at === agreed) return leaders;
      const balance = result.balance;
      const login = me.login.toLowerCase(), old = leaders.find((p) => p.login.toLowerCase() === login);
      if (old && old.balance === balance) { agreed = result.at; return leaders; }
      saving = true;
      return [...leaders.filter((p) => p !== old), { login: me.login, name: me.display || me.login, ...old, balance, saving }]
        .sort((a, b) => b.balance - a.balance);
    };
    const refresh = () => {
      const leaders = local ? heard : withOwn(heard), key = JSON.stringify(leaders);
      if (key !== shown) { show(leaders); shown = key; }
    };
    const show = (leaders) => {
      const me = BL.net.state.me?.login.toLowerCase();
      list.replaceChildren(...leaders.map((p, i) => {
        const row = document.createElement("li"), name = nameOf(p.login), n = p.balance;
        if (p.login.toLowerCase() === me) row.className = "yours";
        let face = faces.get(name);
        if (!face) { face = document.createElement("canvas"); face.setAttribute("aria-hidden", "true"); face.dataset.name = name; faces.set(name, face); }
        if (!face.dataset.drawn) seen.observe(face);
        const net = p.words !== undefined ? cell("strong", p.words) : cell("strong", (n > 0 ? "+" : "") + say(n), n > 0 ? "up" : n < 0 ? "down" : "");
        if (p.saving) { const mark = cell("i", ""); mark.title = "Saving"; mark.setAttribute("role", "img"); mark.setAttribute("aria-label", "Saving"); net.prepend(mark); }
        row.append(cell("span", String(i + 1)), face, cell("b", p.name), net);
        return row;
      }));
      const names = new Set(leaders.map((p) => nameOf(p.login)));
      for (const [name, face] of faces) if (!names.has(name)) { seen.unobserve(face); faces.delete(name); }
      status.textContent = leaders.length ? "" : local ? "Nobody has bought in yet." : "Nobody has played yet.";
      aimAt();
    };
    const fail = (words) => { list.replaceChildren(); shown = ""; heard = null; saving = false; status.textContent = words; };
    // Settling up: `{ owed, rest, score, why, busy, failed }` from `own`, or null for nobody known to have borrowed.
    const button = (text, act, kind = "") => { const b = cell("button", text, kind); b.type = "button"; b.dataset.settle = act; return b; };
    const showDebt = (s) => {
      const key = s ? JSON.stringify([s, asking]) : "";
      if (key === debtShown) return;
      debtShown = key;
      debt.hidden = !s;
      if (!s) { debt.replaceChildren(); asking = false; return; }
      const pay = Math.min(s.rest, s.owed), parts = [cell("span", "Borrowed from the cashier"), cell("output", s.owed ? say(s.owed) : "None", s.owed ? "down" : "")];
      if (!s.owed) parts.push(cell("small", "Your chips match your score."));
      else if (s.busy) parts.push(button("Paying back…", "wait"));
      else if (s.why) parts.push(cell("small", s.why));
      else if (!pay) parts.push(cell("small", "You have no chips to pay back with."));
      else if (asking) {
        const sure = cell("p", `Pay back ${say(pay)} chips? Your chips go from ${say(s.rest)} to ${say(s.rest - pay)}, and your score stays ${(s.score > 0 ? "+" : "") + say(s.score)}.`);
        const choice = document.createElement("div");
        choice.append(button("Cancel", "cancel"), button("Pay back", "pay", "poker-primary"));
        parts.push(sure, choice);
      } else {
        parts.push(button(`Settle up · pay back ${say(pay)}`, "ask"));
        parts.push(cell("small", s.failed ? "The vault can't be reached. Try again in a moment." : pay < s.owed
          ? `You can pay back what you hold. ${say(s.owed - pay)} would stay borrowed.` : "Pays back your free chips so your chips match your score."));
      }
      debt.replaceChildren(...parts);
      debt.querySelector("button")?.focus();
    };
    const showOwn = () => { const [chips, words, , debts] = own(); total.textContent = say(chips); note.textContent = words; showDebt(debts); };
    // A hidden page asks for nothing until it shows again.
    const again = (mine) => { clearTimeout(timer); timer = setTimeout(() => { showOwn(); if (document.hidden) again(mine); else read(mine); }, saving ? SAVING_MS : REFRESH_MS); };
    const read = async (mine) => {
      if (local) { heard = local().leaders; refresh(); return; }
      if (!BL.net.state.backend) return fail("The leaderboard isn't available here.");
      try {
        const r = await fetch("/api/poker-chips", { signal: mine.signal });
        if (!r.ok) throw new Error(String(r.status));
        const { leaders } = await r.json();
        if (request !== mine) return;
        heard = leaders; refresh();
      } catch { if (request === mine && !shown) fail("The leaderboard can't be reached. Try again in a moment."); }
      // (the last list stands through a refresh that fails)
      if (request === mine) again(mine);
    };
    const stop = () => { if (request) request.abort(); request = null; clearTimeout(timer); cancelAnimationFrame(frame); frame = 0; for (const c of due) seen.observe(c); due.length = 0; };
    const close = () => dialog.close();
    const closed = () => {
      // A queued close event from the previous presentation can arrive during a new read or after it reopened.
      if (dialog.open || presented !== request) return;
      presented = null; stop(); document.activeElement?.blur();
    };
    const pressed = (e) => {
      const act = e.target.closest("button")?.dataset.settle;
      if (act === undefined) { if (e.target.closest("header button")) close(); return; }
      if (act === "pay") settle();
      if (act !== "wait") { asking = act === "ask"; debtShown = ""; showOwn(); }
    };
    dialog.addEventListener("close", closed); dialog.addEventListener("click", pressed);
    hud.dismissOutside(dialog, close);
    return {
      // `chips` answers the visitor's own chips, a line about them ("" for none), the result to show before the server's (null
      // none) and how settling up stands (`showDebt`). It opens with its list in it, unless that is slow. `room` answers a
      // private game's standings instead, `{ title, detail, leaders }` (a leader's `words` in place of their balance), null once it is left.
      async open(chips, room = null) {
        if (dialog.open) return;
        stop();
        const mine = request = new AbortController();
        local = room; const at = local && local();
        title.textContent = at ? at.title : TITLE; detail.textContent = at ? at.detail : DETAIL;
        if (at) { list.replaceChildren(); status.textContent = ""; }
        own = chips; asking = false; aim = true; debtShown = ""; showOwn(); shown = ""; heard = null;
        if (!list.children.length) status.textContent = "Counting chips…";
        await Promise.race([read(mine), new Promise((done) => setTimeout(done, WAIT_MS))]);
        if (request === mine && !dialog.open) { presented = mine; dialog.showModal(); dialog.focus(); aimAt(); }
      },
      // The visitor's chips have changed: shown at once.
      changed() {
        if (!request || !dialog.open) return;
        if (local) { const at = local(); if (!at) { close(); return; } title.textContent = at.title; detail.textContent = at.detail; heard = at.leaders; showOwn(); refresh(); return; }
        showOwn();
        if (heard) { refresh(); again(request); }
      },
      dispose() { if (dialog.open) close(); stop(); offFaces(); seen.disconnect(); faces.clear(); list.replaceChildren(); debt.replaceChildren(); dialog.removeEventListener("close", closed); dialog.removeEventListener("click", pressed); }
    };
  };
  BL.pokerChipsBoard = { create };
})();
