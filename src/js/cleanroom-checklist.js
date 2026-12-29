// The board in the EntropyLab hall's lobby that keeps count toward Lab Explorer (achievements.js): every lesson by its
// number, ticked once all its pages have been turned, and how many are left. One canvas serves the board in the lobby
// (`geometry`) and the HUD's board dialog (`board`), where a press on a lesson opens it. What it shows is the signed-in
// account's own (achievement-sync.js); without one it says how to start keeping count.
// `start(hud, open)` follows the account and the lessons as they are read (cleanroom-lessons.js `watch`) for a visit,
// `open(id)` opening a lesson; `stop()` ends it.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const A = BL.achievements, S = BL.achievementSync, L = BL.cleanroomLessons, { LESSONS, INK, SANS, SERIF, MONO } = L, [W, H] = L.SIZE;
  const ID = "lab-explorer", BADGE = A.get(ID), WIDTH = 2.56, HEIGHT = WIDTH * H / W, TOTAL = BADGE.steps.length;
  const ORDER = BADGE.steps.slice().sort((a, b) => LESSONS[a].number < LESSONS[b].number ? -1 : 1), HALF = Math.ceil(TOTAL / 2);
  const COL = { x: [64, 660], y: 238, w: 556, h: 58 };
  const bits = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c; };
  const SAID = {
    none: "Badges are earned online, signed in on Ooga Booga Land. The lessons are open to everyone.",
    out: "Sign in to keep your progress and earn this badge. The lessons are open to everyone.",
    offline: "You're offline. Lessons opened now don't count toward the badge.",
    loading: "Reading your progress…",
    error: "Couldn't read your progress. Come back in a moment."
  };
  const footer = () => {
    const at = S.earnedAt(ID);
    if (S.status !== "ready") return SAID[S.status] || SAID.loading;
    return at !== null ? `Earned ${new Date(at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}. It shows on your profile.`
      : `Turn all ${BADGE.parts} pages of a lesson to tick it off. Your progress is saved to your account.`;
  };
  const paint = (g) => {
    const ready = S.status === "ready";
    g.fillStyle = INK.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = INK.surface; g.strokeStyle = INK.border; g.lineWidth = 2;
    g.beginPath(); g.roundRect(24, 24, W - 48, H - 48, 20); g.fill(); g.stroke();
    A.draw(g, BADGE, 64, 56, 128);
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.fillStyle = INK.fg; g.font = `54px ${SERIF}`; g.fillText(BADGE.name, 220, 116);
    g.fillStyle = INK.muted; g.font = `24px ${SANS}`; g.fillText(`Open all ${TOTAL} lessons in this hall.`, 220, 158);
    if (ready) {
      g.textAlign = "right"; g.fillStyle = INK.orange; g.font = `700 64px ${MONO}`; g.fillText(`${S.done(ID)} of ${TOTAL}`, W - 64, 128);
      g.fillStyle = INK.muted; g.font = `22px ${SANS}`; g.fillText("lessons done", W - 64, 162);
    }
    g.fillStyle = INK.border; g.fillRect(64, 208, W - 128, 2);
    ORDER.forEach((id, i) => {
      const x = COL.x[i < HALF ? 0 : 1], y = COL.y + i % HALF * COL.h, parts = ready ? S.partsOf(ID, id) : 0, whole = parts === A.full(BADGE);
      g.lineWidth = 3; g.strokeStyle = whole ? INK.green : INK.faint; g.strokeRect(x + 2, y + 2, 30, 30);
      if (whole) {
        g.fillStyle = INK.green; g.fillRect(x + 2, y + 2, 30, 30);
        g.strokeStyle = INK.bg; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 9, y + 17); g.lineTo(x + 15, y + 24); g.lineTo(x + 26, y + 10); g.stroke();
      }
      g.textAlign = "left"; g.fillStyle = INK.orange; g.font = `700 24px ${MONO}`; g.fillText(LESSONS[id].number, x + 50, y + 26);
      g.fillStyle = INK.fg; g.font = `26px ${SANS}`; g.fillText(LESSONS[id].name, x + 96, y + 26);
      if (parts && !whole) { g.textAlign = "right"; g.fillStyle = INK.muted; g.font = `20px ${SANS}`; g.fillText(`${bits(parts)} of ${BADGE.parts} pages`, x + COL.w, y + 25); }
    });
    g.fillStyle = INK.raised; g.fillRect(64, 672, W - 128, 72); g.fillStyle = INK.accent; g.fillRect(64, 672, 7, 72);
    g.textAlign = "left"; g.fillStyle = INK.fg; g.font = `24px ${SANS}`; g.fillText(footer(), 92, 716);
  };
  let geo = null, openLesson = null, hud = null, unsubscribe = null, reading = null, word = "";
  const geometry = () => {
    if (geo) return geo;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    geo = { verts: [-WIDTH / 2, -HEIGHT / 2, 0, WIDTH / 2, -HEIGHT / 2, 0, WIDTH / 2, HEIGHT / 2, 0, -WIDTH / 2, HEIGHT / 2, 0], faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.8 }], lines: [], castShadow: false };
    geo.imageSurface = { canvas, version: 0, rect: [-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT], background: [20, 20, 20] };
    paint(canvas.getContext("2d"));
    return geo;
  };
  const board = {
    title: BADGE.name, help: "Press a lesson to open it.", count: 1, index: 0, expanded: true, plain: true, pickable: true,
    get version() { return geometry().imageSurface.version; },
    get canvas() { return geometry().imageSurface.canvas; },
    get caption() { return S.status === "ready" ? `${S.done(ID)} of ${TOTAL} lessons done` : "Lesson checklist"; },
    get note() {
      const left = S.status === "ready" ? ORDER.filter((id) => S.partsOf(ID, id) !== A.full(BADGE)) : [];
      return `${footer()}${left.length ? ` Still to do: ${left.map((id) => LESSONS[id].name).join(", ")}.` : ""}`;
    },
    go() {},
    pick(x, y) {
      const col = x >= COL.x[1] ? 1 : 0, row = Math.floor((y - COL.y + 12) / COL.h), id = ORDER[col * HALF + row];
      if (id && row >= 0 && row < HALF && x >= COL.x[col] && x <= COL.x[col] + COL.w) openLesson(id);
    }
  };
  // Said once the lesson on screen is put away: the board covers the messages.
  const say = (text) => { if (reading) word = text; else hud.toast(text); };
  const changed = (event) => {
    const surface = geometry().imageSurface;
    paint(surface.canvas.getContext("2d"));
    surface.version++;
    if (!event || event.id !== ID) return;
    if (event.kind === "lost") say("That lesson wasn't saved. Open it again in a moment.");
    else if (event.fresh) say(`Badge earned: ${BADGE.name}! It's on your profile.`);
    else if (event.at === null) say(`Lesson done: ${event.done} of ${TOTAL} for ${BADGE.name}.`);
  };
  const start = (h, open) => {
    hud = h; openLesson = open;
    L.watch((id, page) => {
      if (page >= 0) { reading = id; return S.look(ID, id, page); }
      // (one lesson opened over another: the first is put away after the second is up)
      if (id !== reading) return;
      reading = null;
      S.stop();
      if (word) { hud.toast(word); word = ""; }
    });
    unsubscribe = S.subscribe(changed);
    changed(null);
  };
  const stop = () => {
    L.watch(null); S.stop(); unsubscribe();
    hud = openLesson = unsubscribe = null; reading = null; word = "";
  };
  BL.cleanroomChecklist = { geometry, board, start, stop, SIZE: [WIDTH, HEIGHT] };
})();
