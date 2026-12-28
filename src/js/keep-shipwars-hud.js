// ShipWars as a visitor's page has it, in both of Valhodl's scenes (scene-keep.js, scene-keep-halls.js): where the
// match is run, the window it is joined from (`#keep-sw`) and the bar under the header (`#keep-shipwars`): the seconds to
// the start with Start now and Give up my place, then both sides' blocks, the clock and the next Halving in one line, on the messages' scroll (`.keep-sw-scroll`), and
// the round map of the arena (`#keep-shipwars-map`), +z up and so +x left, as it lies seen from above: FIAT's end on the
// left and BITCOIN's on the right, as their scores are.
// The match is the Keep object's for a signed-in visitor on a site that has it (`BL.keepLink`), else this page's own, a
// practice match against computer captains: the same rules (keep-shipwars.js), stepped here ten times a second from when
// they join until it is over, and kept from the yard to the halls and back.
//
// `bind({ toast, menu, click })` as a scene comes and `unbind()` as it goes, `step(dt, near)` each frame (`near`: the
// visitor by the dock or the arena), `open(side)` the window, joining side `side` with it where there is a place for them (a ring's own), `openBoard(board)` the leaderboard's (keep-shipwars-models.js `board`), `state()` the match as last heard or null, `me()` the visitor's
// id in it, `send(t, fields)` a word to it, `due()` what the last one owes them, `called` whether a match under way has a place for them, `solo` whether it is
// a practice match.
(() => {
  "use strict";
  const BL = window.BL, SW = BL.keepShipWars, P = SW.PHASE, ID = 1, TICK = 0.1, DRAW = 0.2;
  let sim = null, own = null, acc = 0, ticks = 0, env = null, wait = 0, bound = 0, wasPhase = -1;

  // ---------- where it is run ----------
  const solo = () => !BL.gameNet.offers("keep");
  const refresh = () => { own = sim ? sim.state() : null; };
  const practice = (t, f) => {
    if (t === "swjoin" && !sim) { const seq = Date.now(); sim = SW.create({ seed: seq & 0x7fffffff || 1, seq }); acc = 0; ticks = 0; }
    if (!sim) return false;
    if (t === "swjoin") sim.join(ID, f.f, "You"); else if (t === "swleave") sim.leave(ID); else if (t === "swready") sim.ready(ID, !!f.on);
    else if (t === "swhere") sim.here(ID); else if (t === "swship") sim.move(ID, f.s, f.x, f.z, f.yaw, f.v); else if (t === "swhit") sim.hit(ID, f.s, f.n, f.f, f.i);
    else if (t === "swmend") sim.mend(ID, f.s, f.n); else if (t === "swfit") sim.fit(ID, f.s, f.h, f.g, f.v); else if (t === "swact") sim.act(ID, f.s, f.a); else if (t === "swram") sim.ram(ID, f.s, f.o);
    else if (t === "swpaid") sim.paid(ID, f.n);
    else if (t === "swgun") { if (f.off) sim.ungun(ID); else sim.gun(ID, f.s, f.g); }
    // What they asked shows at once.
    if (t === "swjoin" || t === "swleave" || t === "swready") refresh();
    return true;
  };
  const practiceStep = (dt) => {
    if (!sim) return;
    if (!solo()) { sim = own = null; return; }
    for (acc += Math.min(dt, 0.25); acc >= TICK; acc -= TICK) { sim.step(TICK); if (++ticks % 2 === 0) refresh(); }
    // Kept, unseen, while it still owes them its pay.
    if (sim.phase === P.idle) { own = null; if (!sim.due(ID)) sim = null; }
  };
  const state = () => solo() ? own : BL.keepLink.sw;
  const me = () => { if (solo()) return ID; const m = BL.net.state.me; return m ? m.id : 0; };
  const send = (t, fields = {}) => solo() ? practice(t, fields) : BL.keepLink.send(t, fields);
  const rowOf = (list, id) => { if (list) for (const r of list) if (r[0] === id) return r; return null; };
  const clock = (t) => { const n = Math.max(0, Math.ceil(t)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };

  // ---------- the window ----------
  const el = (id) => document.getElementById(id);
  let shownKey = "";
  const say = (st, mine) => {
    if (!st && !solo()) return "ShipWars can't be reached just now. Try again in a moment.";
    const alone = solo() ? " This is a practice match against computer captains: sign in to play other people." : "";
    if (!st || st.phase === P.idle) return `Pick a side. Take islands and hold them: each one you hold mines blocks, slower after each Halving. Each ship you sink is always a block. First side to ${SW.TARGET} wins. The match starts ${SW.T.wait} seconds after the first player joins, and computer captains fill the empty places. Your ship upgrades and helm abilities sail with you.${alone}`;
    if (st.phase === P.lobby) return mine ? `Starts in ${Math.ceil(st.t)} s, or once everyone who has joined presses Start now. Until then, go where you like in Valhodl.${alone}` : `A match is forming. It starts in ${Math.ceil(st.t)} s.${alone}`;
    if (st.phase === P.countdown) return `The match starts in ${Math.ceil(st.t)} s.${mine ? " You'll be taken to your ship." : ""}`;
    if (st.phase === P.battle) return `A match is under way: ${SW.NAMES[0]} ${st.score[0]}, ${SW.NAMES[1]} ${st.score[1]}, first to ${st.target} blocks, ${clock(st.t)} left. Join now and take a ship.`;
    return "That match is over. Join the next one.";
  };
  const draw = () => {
    const st = state(), id = me(), battle = !!st && st.phase === P.battle, list = st ? battle ? st.who : st.lobby : null, mine = rowOf(list, id), note = say(st, mine), off = !st && !solo();
    const key = note + JSON.stringify(list);
    if (key === shownKey) return;
    shownKey = key;
    el("keep-sw-note").textContent = note;
    for (let f = 0; f < 2; f++) {
      const names = (list || []).filter((r) => r[1] === f), full = names.length >= SW.MAX_SIDE, there = !!mine && mine[1] === f, b = el("keep-sw-join-" + f);
      el("keep-sw-who-" + f).textContent = names.length ? names.map((r) => r[0] === id ? "You" : r[3] || "Someone").join(", ") : "Nobody yet";
      b.disabled = off || full || there || !!mine && battle; b.textContent = there ? "Joined" : full ? "Full" : "Join";
    }
    el("keep-sw-any").hidden = !!mine; el("keep-sw-any").disabled = off;
    el("keep-sw-go").hidden = !mine || st.phase !== P.lobby; el("keep-sw-go").disabled = !!mine && !!mine[2];
    el("keep-sw-out").hidden = !mine || battle;
  };
  const shut = () => { const d = el("keep-sw"); if (d.open) d.close(); };
  const closed = () => { if (env) env.menu(false); };
  const click = (e) => {
    const d = el("keep-sw"), b = e.target.closest("button");
    if (e.target === d) { shut(); return; }
    if (!b || b.disabled) return;
    if (env && env.click) env.click();
    if (b.id === "keep-sw-close") shut();
    else if (b.dataset.side !== undefined) send("swjoin", { f: +b.dataset.side });
    else if (b.id === "keep-sw-go" || b.id === "keep-shipwars-go") send("swready", { on: 1 });
    else if (b.id === "keep-sw-out" || b.id === "keep-shipwars-out") send("swleave");
    wait = 0;
  };
  const open = (side = -1) => {
    const d = el("keep-sw");
    if (!env || d.open) return false;
    env.menu(true);
    shownKey = ""; draw();
    if (side >= 0 && !el("keep-sw-join-" + side).disabled) { send("swjoin", { f: side }); draw(); wait = 0; }
    d.showModal(); BL.keepStall.menu.dress(d);
    return true;
  };

  // The leaderboard's window: the two halves of the board `B` as the stand has them, said in words beside.
  const openBoard = (B) => {
    const d = el("keep-swb");
    if (!env || d.open) return false;
    env.menu(true);
    B.says.forEach((words, f) => { const c = el("keep-swb-" + f), h = B.half(f); c.width = h.width; c.height = h.height; c.getContext("2d").drawImage(h, 0, 0); h.width = h.height = 0; c.setAttribute("aria-label", words); });
    d.showModal(); BL.keepStall.menu.dress(d);
    return true;
  };
  const boardClick = (e) => { const d = el("keep-swb"); if (e.target !== d && !e.target.closest("button")) return; if (env && env.click) env.click(); d.close(); };

  // ---------- the bar ----------
  let barText = "", barGo = false, barOut = "", barBare = true;
  const bar = (text, go, out, st = null) => {
    score(st);
    if (text === barText && go === barGo && out === barOut && !st === barBare) return;
    barText = text; barGo = go; barOut = out; barBare = !st;
    el("keep-shipwars").hidden = !text && !st; el("keep-shipwars-line").textContent = text;
    el("keep-shipwars-go").hidden = !go; el("keep-shipwars-out").hidden = !out; el("keep-shipwars-out").textContent = out; el("keep-shipwars-out").ariaLabel = st ? "Leave the match" : null;
  };
  // The match's score, or none of it (null).
  let scoreKey = "";
  const score = (st) => {
    const key = st ? `${st.score[0]},${st.score[1]},${Math.ceil(st.t)},${Math.ceil(st.halvingIn)}` : "";
    if (key === scoreKey) return;
    if (!key !== !scoreKey) el("keep-shipwars-score").hidden = !st;
    scoreKey = key;
    if (!st) return;
    for (let f = 0; f < 2; f++) el("keep-shipwars-n-" + f).textContent = st.score[f];
    el("keep-shipwars-clock").textContent = clock(st.t);
    el("keep-shipwars-next").textContent = st.halvingIn >= 0 ? ` · Halving ${clock(st.halvingIn)}` : "";
  };

  // ---------- the map ----------
  // Light and dark of nobody's, FIAT's and BITCOIN's, on the map.
  const INK = ["#e8eef8", "#5fe08a", "#ffa63d"], MAP = { px: 400, pad: 14 }, GHOST = SW.FX.indexOf("ghost");
  let mapOn = false, pen = null;
  const circle = (x, y, r) => { pen.beginPath(); pen.arc(x, y, r, 0, Math.PI * 2); };
  const drawMap = (st, id) => {
    const S = BL.keepLayout.SHIPWARS, A = S.arena, H = MAP.px / 2, k = (H - MAP.pad) / A.r, blink = Math.floor(performance.now() / 300) & 1;
    pen.clearRect(0, 0, MAP.px, MAP.px);
    pen.fillStyle = "#101c2c"; circle(H, H, H); pen.fill();
    pen.fillStyle = "#1d4566"; circle(H, H, A.r * k); pen.fill();
    pen.lineWidth = 4; pen.strokeStyle = "#cfe4ff"; pen.stroke();
    pen.lineWidth = 7; pen.lineJoin = "round"; pen.strokeStyle = "rgba(120, 220, 255, 0.4)";
    for (const c of S.currents) { pen.beginPath(); for (let i = 0; i < c.pts.length; i++) { const x = H - (c.pts[i][0] - A.x) * k, y = H - (c.pts[i][1] - A.z) * k; if (i) pen.lineTo(x, y); else pen.moveTo(x, y); } pen.stroke(); }
    for (let i = 0; i < S.reef.length; i++) {
      const q = S.reef[i], x = H - (q.x - A.x) * k, y = H - (q.z - A.z) * k, I = q.ring ? st.isles && st.isles[i] : null;
      if (!q.ring) { pen.fillStyle = "#7d8794"; circle(x, y, Math.max(4, q.r * k)); pen.fill(); continue; }
      if (!I) continue;
      // One both sides are in the ring of blinks.
      pen.fillStyle = I[3] === 2 && blink ? "#ff6a5a" : INK[I[0] + 1];
      circle(x, y, i ? 12 : 15); pen.fill();
      // Kept cold: edged in ice.
      if (I[4]) { pen.lineWidth = 6; pen.strokeStyle = "#7fe6ff"; circle(x, y, i ? 28 : 31); pen.stroke(); }
      // How far up whose colour is, round it.
      pen.lineWidth = 5; pen.strokeStyle = INK[I[1] < 0 ? 1 : 2]; pen.beginPath(); pen.arc(x, y, i ? 19 : 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.abs(I[1])); pen.stroke();
    }
    const mine = rowOf(st.who, id);
    for (const w of st.ships) {
      // Neither one under nor an enemy's ghost.
      if (w[10] >= 0 || mine && w[1] !== mine[1] && w[11][GHOST] > 0) continue;
      const own = !!mine && mine[2] === w[0], r = own ? 13 : 9;
      pen.save(); pen.translate(H - (w[4] - A.x) * k, H - (w[5] - A.z) * k); pen.rotate(-w[6]);
      pen.beginPath(); pen.moveTo(0, -r * 1.4); pen.lineTo(r * 0.8, r); pen.lineTo(-r * 0.8, r); pen.closePath();
      pen.fillStyle = INK[w[1] + 1]; pen.strokeStyle = own ? "#ffffff" : "#07101a"; pen.lineWidth = own ? 4 : 2; pen.fill(); pen.stroke(); pen.restore();
    }
  };
  const map = (st, near) => {
    const on = !!st && st.phase === P.battle && st.ships.length > 0 && (near || !!rowOf(st.who, me()));
    if (on !== mapOn) { mapOn = on; const c = el("keep-shipwars-map"); c.hidden = !on; pen = on ? c.getContext("2d") : null; }
    if (on) drawMap(st, me());
  };
  const line = (near) => {
    const st = state();
    if (!st) { bar("", false, ""); return; }
    const id = me(), waiting = rowOf(st.lobby, id), sailing = rowOf(st.who, id);
    // One quiet line to the rest of the land as a match forms.
    if (st.phase !== wasPhase) { if (wasPhase === P.idle && st.phase === P.lobby && !waiting && env) env.toast("A ShipWars match is forming. Join at its dock, east of the castle."); wasPhase = st.phase; }
    if (st.phase === P.lobby && waiting) bar(`ShipWars · ${SW.NAMES[waiting[1]]} · starts in ${Math.ceil(st.t)} s`, !waiting[2], "Give up my place");
    else if (st.phase === P.countdown && (waiting || near)) bar(`ShipWars starts in ${Math.ceil(st.t)}`, false, waiting ? "Give up my place" : "");
    else if (st.phase === P.battle && (sailing || near)) bar("", false, sailing ? "Leave" : "", st);
    else if (st.phase === P.results && st.result && near) bar(st.result.winner < 0 ? "ShipWars: a draw" : `ShipWars: ${SW.NAMES[st.result.winner]} wins ${st.result.score[0]} · ${st.result.score[1]}`, false, "");
    else bar("", false, "");
  };

  BL.keepShipWarsHud = {
    state, me, send, open, openBoard,
    /** What the last match owes the visitor, until `swpaid` is sent (keep-shipwars.js `due`), or null. */
    due: () => solo() ? sim && sim.due(ID) : BL.keepLink.swDue,
    get solo() { return solo(); },
    get called() { const st = state(); return !!st && st.phase === P.battle && !!rowOf(st.who, me()); },
    bind(e) {
      env = e; bound++; wait = 0; wasPhase = -1;
      const d = el("keep-sw");
      d.addEventListener("click", click); d.addEventListener("close", closed); el("keep-shipwars").addEventListener("click", click);
      const b = el("keep-swb"); b.addEventListener("click", boardClick); b.addEventListener("close", closed);
    },
    unbind() {
      const d = el("keep-sw"), n = bound;
      env = null;
      d.removeEventListener("click", click); d.removeEventListener("close", closed); el("keep-shipwars").removeEventListener("click", click);
      shut(); { const b = el("keep-swb"); b.removeEventListener("click", boardClick); b.removeEventListener("close", closed); if (b.open) b.close(); } bar("", false, ""); map(null, false);
      // A practice match goes on in Valhodl's other scene, which binds in this same task, and nowhere else.
      queueMicrotask(() => { if (bound === n) sim = own = null; });
    },
    step(dt, near) {
      practiceStep(dt);
      if ((wait -= dt) > 0) return;
      wait = DRAW;
      line(near); map(state(), near);
      if (el("keep-sw").open) { if (BL.keepShipWarsHud.called) shut(); else draw(); }
    }
  };
})();
