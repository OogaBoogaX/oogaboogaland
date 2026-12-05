// Throwables in a hosted chat (#730; docs/ooga-chat-hosts.md, Throwables), Ooga Chat's and the island's alike: what a
// viewer sees when the chat's server accepts a throw (`{ type: "throw", eventId, item, from, to }`, audience.js
// `throwAt`), drawn between the two portraits in this viewer's own roster (audience-tiles.js) as it is laid out now.
// Poop is lobbed in an arc from the sender's picture and lands on the recipient's with a little splat; the rocket points
// at the target, speeds up with a short trail and ends in a small burst. Both are silent, fade quickly, take no presses
// and never touch the tiles, so faces, names, raised hands, reactions and microphones stay as they are.
// Every frame each flight reads the two portraits' places afresh, so it follows a scroll and never moves one. It flies at
// one speed from the sender's actual place, even below the visible roster: the overlay is clipped to the roster's
// visible box, so a flight from a picture scrolled out of sight is hidden until its path reaches that box, as late as
// the distance makes it (no shortcut, no stand-in for the sender, no scrolling). A recipient out of sight gets a brief
// marker at the roster's edge, pointing the way. Under reduced motion there is no flight: the item shows briefly on the
// sender's picture, then on the recipient's.
// `create({ list, shown, hidden(id) })`: the tiles' <ul>, whether the panel can be seen now, and whether this viewer
// keeps someone out (a voice muted here: their throws are not drawn). Returns `{ play(event), clear(), dispose() }`;
// `play` takes an event the chat sent, drawn once by its id. Reads nothing at load but window.BL. A few flights at most
// at a time (FLIGHTS); a frame loop only while one is in the air.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const ITEMS = Object.freeze({
    poop: { glyph: "💩", verb: "lobbed poop at", label: "Lob poop" },
    rocket: { glyph: "🚀", verb: "launched a rocket at", label: "Launch rocket" }
  });
  // Pixels a second: poop is lobbed, the rocket goes faster as it goes. However far the sender, a flight keeps its
  // speed (the maintainer's word on #730: the hidden part is never shortened); only a very short one is held to
  // SHORTEST_MS so it can be seen.
  const POOP_SPEED = 900, ROCKET_SPEED = 1300, SHORTEST_MS = 650;
  const SPLAT_MS = 900, BURST_MS = 600, EDGE_MS = 1400, CALM_MS = 900, FLIGHTS = 8, SEEN = 64, TRAIL = 5, SPARKS = 8;
  const CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  const make = (className, text = "") => {
    const el = document.createElement("span");
    el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  // The roster's own scrolling box: the list itself or the nearest ancestor that scrolls.
  const scrollerOf = (el) => {
    for (let at = el; at && at !== document.body; at = at.parentElement) {
      const y = getComputedStyle(at).overflowY;
      if (y === "auto" || y === "scroll") return at;
    }
    return el;
  };
  const create = ({ list, shown = () => true, hidden = () => false }) => {
    const layer = make("hc-throws");
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
    const seen = [], flights = [];
    let frame = 0, scroller = null;
    const tileOf = (id) => {
      for (const li of list.children) if (li.dataset.id === id) return li.querySelector(".cloud-portrait") || li;
      return null;
    };
    // The visible part of the roster, in the viewport's pixels.
    const clip = { left: 0, top: 0, right: 0, bottom: 0 };
    const measureClip = () => {
      if (!scroller || !scroller.isConnected) scroller = scrollerOf(list);
      const r = scroller.getBoundingClientRect();
      clip.left = Math.max(0, r.left); clip.top = Math.max(0, r.top);
      clip.right = Math.min(innerWidth, r.right); clip.bottom = Math.min(innerHeight, r.bottom);
      layer.style.clipPath = `inset(${clip.top}px ${innerWidth - clip.right}px ${innerHeight - clip.bottom}px ${clip.left}px)`;
    };
    const centre = (el, out) => {
      const r = el.getBoundingClientRect();
      out.x = r.left + r.width / 2; out.y = r.top + r.height / 2; out.size = r.width;
      return out;
    };
    const inside = (p) => p.x >= clip.left && p.x <= clip.right && p.y >= clip.top && p.y <= clip.bottom;
    const end = (f) => {
      for (const el of f.nodes) el.remove();
      flights.splice(flights.indexOf(f), 1);
    };
    // A marker at the roster's edge for a recipient out of sight: the item and an arrow toward them.
    const edge = (f, to) => {
      const mark = make("hc-throw-edge", `${ITEMS[f.item].glyph}${to.y < clip.top ? "↑" : "↓"}`);
      mark.style.left = `${Math.max(clip.left + 16, Math.min(clip.right - 16, to.x))}px`;
      mark.style.top = `${to.y < clip.top ? clip.top + 14 : clip.bottom - 14}px`;
      layer.append(mark);
      f.nodes.push(mark);
      f.until = f.at + EDGE_MS;
    };
    const impact = (f, to) => {
      f.phase = "impact";
      f.landed = f.now;
      f.body.remove();
      for (const t of f.trail) t.remove();
      if (!inside(to)) return edge(f, to);
      if (f.item === "poop") {
        const splat = make("hc-throw-splat", "💩");
        f.nodes.push(splat); layer.append(splat);
        f.splat = splat;
      } else {
        for (let i = 0; i < SPARKS; i++) { const s = make("hc-throw-spark"); f.nodes.push(s); f.sparks.push(s); layer.append(s); }
      }
      f.until = f.now + (f.item === "poop" ? SPLAT_MS : BURST_MS);
    };
    const from = { x: 0, y: 0, size: 0 }, to = { x: 0, y: 0, size: 0 };
    const step = (now) => {
      frame = 0;
      measureClip();
      for (let n = flights.length - 1; n >= 0; n--) {
        const f = flights[n];
        f.now = now;
        const a = tileOf(f.from), b = tileOf(f.to);
        if (!b || !shown()) { end(f); continue; }
        centre(b, to);
        if (a) centre(a, from); else { from.x = f.lastX; from.y = f.lastY; }
        f.lastX = from.x; f.lastY = from.y;
        if (f.phase === "calm") {
          const k = (now - f.at) / CALM_MS;
          if (k >= 1) { end(f); continue; }
          const p = k < 0.4 ? from : to, el = f.body;
          el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
          el.style.opacity = String(k < 0.4 ? 1 - Math.abs(k - 0.2) / 0.2 * 0.6 : Math.min(1, (1 - k) / 0.3));
          continue;
        }
        if (f.phase === "air") {
          const t = Math.min(1, (now - f.at) / f.ms);
          if (t >= 1) { f.at = now; impact(f, to); }
          else {
            const dx = to.x - from.x, dy = to.y - from.y;
            if (f.item === "poop") {
              const lift = Math.min(160, Math.max(40, Math.hypot(dx, dy) * 0.25)) * 4 * t * (1 - t);
              const x = from.x + dx * t, y = from.y + dy * t - lift;
              f.body.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${t * 540}deg)`;
            } else {
              // Speeding up (t²), pointed along its way: the glyph is drawn heading up and to the right.
              const s = t * t, x = from.x + dx * s, y = from.y + dy * s, turn = Math.atan2(dy, dx) * 180 / Math.PI + 45;
              f.body.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg)`;
              for (let i = 0; i < f.trail.length; i++) {
                const back = Math.max(0, t - (i + 1) * 0.035), q = back * back;
                f.trail[i].style.transform = `translate(${from.x + dx * q}px, ${from.y + dy * q}px) translate(-50%, -50%)`;
                f.trail[i].style.opacity = String(t > 0.05 ? (1 - i / f.trail.length) * 0.7 : 0);
              }
            }
            continue;
          }
        }
        const k = Math.min(1, (now - f.landed) / (f.until - f.landed));
        if (k >= 1) { end(f); continue; }
        if (f.splat) {
          f.splat.style.transform = `translate(${to.x}px, ${to.y}px) translate(-50%, -50%) scale(${1.25 - 0.25 * Math.min(1, k * 4)}, ${0.7 + 0.2 * Math.min(1, k * 4)})`;
          f.splat.style.opacity = String(Math.min(1, (1 - k) / 0.4));
        }
        for (let i = 0; i < f.sparks.length; i++) {
          const s = f.sparks[i], turn = i / f.sparks.length * Math.PI * 2, reach = 6 + 26 * Math.sqrt(k);
          s.style.transform = `translate(${to.x + Math.cos(turn) * reach}px, ${to.y + Math.sin(turn) * reach}px) translate(-50%, -50%)`;
          s.style.opacity = String(1 - k);
        }
      }
      if (flights.length) frame = requestAnimationFrame(step);
    };
    const play = (event) => {
      if (!event || !ITEMS[event.item] || typeof event.from !== "string" || typeof event.to !== "string" || typeof event.eventId !== "string") return false;
      if (seen.includes(event.eventId)) return false;
      seen.push(event.eventId);
      if (seen.length > SEEN) seen.shift();
      if (!shown() || document.hidden || hidden(event.from) || flights.length >= FLIGHTS) return false;
      const a = tileOf(event.from), b = tileOf(event.to);
      if (!b) return false;
      measureClip();
      centre(b, to);
      if (a) centre(a, from); else Object.assign(from, to);
      const body = make(`hc-throw hc-throw-${event.item}`, ITEMS[event.item].glyph), now = performance.now();
      const f = { item: event.item, from: event.from, to: event.to, at: now, now, landed: now, until: now, ms: 0, phase: "air", body, nodes: [body], trail: [], sparks: [], splat: null, lastX: from.x, lastY: from.y };
      layer.append(body);
      // Reduced motion, or a sender with no tile here to fly from: the brief blip on each picture.
      if (CALM.matches || !a) f.phase = "calm";
      else {
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        f.ms = Math.max(SHORTEST_MS, distance / (event.item === "poop" ? POOP_SPEED : ROCKET_SPEED) * 1000);
        if (event.item === "rocket") for (let i = 0; i < TRAIL; i++) { const t = make("hc-throw-trail"); t.style.opacity = "0"; f.trail.push(t); f.nodes.push(t); layer.insertBefore(t, body); }
      }
      // Placed before the first frame, so nothing shows at the layer's corner.
      body.style.transform = `translate(${from.x}px, ${from.y}px) translate(-50%, -50%)`;
      if (f.phase === "calm") body.style.opacity = "0";
      flights.push(f);
      if (!frame) frame = requestAnimationFrame(step);
      return true;
    };
    const clear = () => {
      cancelAnimationFrame(frame); frame = 0;
      while (flights.length) end(flights[flights.length - 1]);
    };
    const dispose = () => { clear(); layer.remove(); };
    return { play, clear, dispose, get flying() { return flights.length; } };
  };
  BL.chatThrows = { create, ITEMS };
})();
