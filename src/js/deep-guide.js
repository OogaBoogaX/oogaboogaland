// The Deep's help on screen, for a first dive, a phone and a page with its sound off (`#deep-guide`).
//
// The way: one line that says what to do next and an arrow to it, from the first stroke to the Plebs' Grotto, shown until
// this browser has finished it or sent it away (localStorage `ooga-deep-dive`). The note: what just sounded, in words,
// with a bar as long as it rings beside Bitcoin's (`LONGEST`) that empties as it dies away and leaves its mark, so a money
// can be told true by eye. And on
// a touch screen, two buttons to rise and sink. `update` runs each frame and writes the page only when something changed;
// `tuck` steps the way aside for a while.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const KEY = "ooga-deep-dive", RINGS = 3, NOTE_STAYS = 3.5, LONGEST = 7;
  const create = ({ coarse, signal }) => {
    const $ = (id) => document.getElementById(id), way = $("deep-way"), words = $("deep-way-words"), far = $("deep-way-far"), arrow = $("deep-way-arrow"), note = $("deep-note"), name = $("deep-note-name"), line = $("deep-note-words"), span = $("deep-note-span"), bar = $("deep-note-bar"), mark = $("deep-note-mark");
    let seen = false;
    try { seen = localStorage.getItem(KEY) === "1"; } catch { /* A private store shows the way every visit. */ }
    const finish = () => { if (seen) return; seen = true; way.hidden = true; try { localStorage.setItem(KEY, "1"); } catch { /* Shown again next visit. */ } };
    const rung = new Set(), was = { x: 0, y: 0, z: 0, set: false };
    let swum = 0, printed = false, again = false, opened = false, been = false, left = 0, tick = 0, said = "", metres = -1, turned = 999, held = 0;
    way.hidden = true; note.hidden = true;
    $("deep-way-close").addEventListener("click", (e) => { e.currentTarget.blur(); finish(); }, { signal });
    let pressed = 0;
    for (const [id, dir, bit] of [["deep-rise", 1, 1], ["deep-sink", -1, 2]]) {
      const b = $(id);
      let pointer = null;
      const off = (e) => {
        if (pointer === null || e.type !== "blur" && e.pointerId !== pointer) return;
        pointer = null; pressed &= ~bit;
        if (held === dir) held = pressed ? -dir : 0;
        delete b.dataset.held;
      };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (pointer !== null) return;
        pointer = e.pointerId;
        try { b.setPointerCapture(pointer); } catch { /* A pointer already up. */ }
        pressed |= bit; held = dir; b.dataset.held = "true";
      }, { signal });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(type, off, { signal });
      b.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
      window.addEventListener("blur", off, { signal });
    }
    // What a thing sounded like: `text` its name and its words apart by a dot, `seconds` how long it rings and `loud`, 0 to 1.
    const tell = (text, seconds, loud) => {
      const cut = text.indexOf(" · ");
      name.textContent = cut < 0 ? text : text.slice(0, cut);
      line.textContent = cut < 0 ? "" : text[cut + 3].toUpperCase() + text.slice(cut + 4);
      note.hidden = false;
      bar.parentElement.hidden = span.hidden = !seconds;
      if (seconds) {
        span.textContent = `rings ${seconds < 1 ? seconds.toFixed(1) : Math.round(seconds)} s`;
        const long = Math.max(0.03, Math.min(1, seconds / LONGEST));
        mark.style.transform = `scaleX(${long})`;
        bar.style.transition = "none"; bar.style.transform = `scaleX(${long})`; bar.style.opacity = 0.35 + 0.65 * loud;
        void bar.offsetWidth;
        bar.style.transition = `transform ${seconds}s linear`; bar.style.transform = "scaleX(0)";
      }
      left = Math.max(4, seconds + NOTE_STAYS);
    };
    const struck = (id) => { if (id === "bitcoin") opened = again; else { rung.add(id); if (printed) again = true; } };
    const print = () => { printed = true; };
    // Something on screen that wants the corner to itself (the wreck's hunt) tucks the way away while it is on.
    const tuck = (on) => { way.toggleAttribute("data-tucked", on); };
    const show = (text, to, p, eye, look, down) => {
      if (text !== said) { said = text; words.textContent = text; way.hidden = false; metres = -1; }
      const d = to ? Math.round(Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z)) : 0;
      if (d !== metres) { metres = d; far.textContent = d > 3 ? `${d} m` : ""; }
      // The arrow: up the screen is ahead, and straight down it is down, in the shaft.
      let deg = 180;
      if (!down && to) {
        const fx = look.x - eye.x, fz = look.z - eye.z, dx = to.x - p.x, dz = to.z - p.z;
        deg = Math.round(Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz) * 180 / Math.PI / 5) * 5;
      }
      arrow.toggleAttribute("hidden", !down && !to);
      if (deg !== turned) { turned = deg; arrow.style.transform = `rotate(${deg}deg)`; }
    };
    // `s` is the scene's word on where things stand: the region, the swimmer, the view, whether the gate is open, and where
    // the gate, the moneys, the Printer and the door are.
    const update = (dt, s) => {
      if (left > 0 && (left -= dt) <= 0) note.hidden = true;
      if (seen) return;
      const p = s.p;
      if (was.set && s.driven) swum += Math.min(1, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z));
      was.x = p.x; was.y = p.y; was.z = p.z; was.set = true;
      if ((tick -= dt) > 0) return;
      tick = 0.12;
      // Gone through the door before the lesson was done, they find the way again when they come back.
      if (s.region === "below") { if (again) finish(); else { way.hidden = true; said = ""; } return; }
      if (s.region === "grotto") been = true;
      const go = (text, to, down = false) => show(text, to, p, s.eye, s.look, down);
      if (s.region === "sea") {
        if (swum < 3) go(coarse ? "Left stick swims, right stick looks. Hold ▲ ▼ to rise and sink" : "W A S D swims, drag to look. Space rises, X sinks", null);
        else go(s.open ? "Swim through the glowing ring in the stone" : "Swim to the great stone. A block’s light will open it", s.gate);
      } else if (s.region === "shaft") {
        // On the way back out there is nothing to say.
        if (been) { way.hidden = true; said = ""; } else go("Keep swimming forward. The gold rings lead you down", s.hall, p.y < 2);
      } else if (rung.size < RINGS) {
        let best = null, near = Infinity;
        for (const v of s.moneys) if (v.id !== "bitcoin" && !rung.has(v.id)) { const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < near) { near = d; best = v; } }
        go(rung.size ? `Ring another and compare. ${rung.size} of ${RINGS}` : "Swim into a pool of light to ring a money", best);
      } else if (!printed) go("Now tap the Printer and make more paper", s.printer);
      else if (!again) go("Ring one of them again. What changed?", null);
      else go(opened ? "The coin is the door. Swim through to the Plebs’ Grotto" : "Last, ring the great Bitcoin. Did it change?", s.door);
    };
    return { update, tell, struck, print, tuck, get lift() { return held; }, get words() { return said; }, get done() { return seen; } };
  };
  BL.deepGuide = { create };
})();
