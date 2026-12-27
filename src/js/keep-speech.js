// How speech looks in Valhodl, the yard and the halls alike (fx.js `create`'s `speech`): a dark banner of worn hide
// between two rollers, lettered in a carved face that reads plainly (keep-models.js `keepTextFont`) in pale gold, its first letter in orange.
// A little larger than the island's bubbles, and up to three rows of it; smaller on a narrow view.
//
// A scroll is painted once into a canvas of its own (fx.js keeps them) and stamped each frame; only its point and the
// arrow that says more follows are drawn live. It hangs over whoever speaks or, for a bubble with `beside`, stands to
// one side of them with its point at their mouth, where the view has room.
(() => {
  "use strict";
  const BL = window.BL, { mulberry32, fnv1a } = BL.math;
  const FACE = '"Metamorphous", Georgia, serif', NARROW = 600;
  const INK = "#f6e8c6", FIRE = "#ff9433", EDGE = "#8a6431", HIDE = "#1d1613";
  // The lettering's size and a row's height, px; the scroll's margins inside, its rollers' thickness and how far they
  // stand out past it, room about it for its shadow, the point's length and half width, and how near the view's top it
  // comes, clear of the music bar there (lower on a narrow view).
  const SIZE = 15, SMALL = 13, LEAD = 1.36, PAD = 19, HEAD = 9, ROLL = 6, OUT = 6, ROOM = 12, POINT = 10, HALF = 7, TOP = 62, TOP_NARROW = 102, SIDE = 8, MORE = 13, INITIAL = 1.25;
  let size = SIZE, probe = null;
  const font = (k = 1) => `${Math.round(size * k)}px ${FACE}`;
  // A row in two parts: its first letter, where it is the scroll's, and the rest.
  const initial = (text) => { const c = String.fromCodePoint(text.codePointAt(0) || 32); return /\p{L}/u.test(c) ? c : ""; };
  const width = (c, text, first) => {
    c.font = font();
    if (!first) return c.measureText(text).width;
    const rest = c.measureText(text.slice(first.length)).width;
    c.font = font(INITIAL); return rest + c.measureText(first).width;
  };
  /** The lettering for a view `w` px wide: how many letters a row takes. */
  const fit = (w) => { size = w < NARROW ? SMALL : SIZE; return w < NARROW ? 27 : 36; };
  const measure = (text) => { if (!probe) probe = document.createElement("canvas").getContext("2d"); return width(probe, text, initial(text)); };
  const roller = (c, x, y, w) => {
    const g = c.createLinearGradient(0, y, 0, y + ROLL);
    g.addColorStop(0, "#4a3220"); g.addColorStop(0.35, "#7a5635"); g.addColorStop(1, "#20140b");
    c.fillStyle = g; c.fillRect(x, y, w, ROLL);
    c.fillStyle = "#c89a3c";
    for (const at of [x - 4, x + w - 2]) { c.beginPath(); c.roundRect(at, y - 1.5, 6, ROLL + 3, 2); c.fill(); }
    c.strokeStyle = "rgba(30, 14, 4, 0.7)"; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, ROLL - 1);
  };
  /** Paints `text`, a row or a beat's rows, onto `box`, whose size it sets. */
  const paint = (box, text, tw, more, dpr) => {
    const rows = Array.isArray(text) ? text : [text], lead = size * LEAD, c = box.ctx;
    if (tw === undefined) tw = 0;
    for (const row of rows) tw = Math.max(tw, measure(row));
    const bw = Math.ceil(tw + 2 * PAD + (more ? MORE : 0)), bh = Math.ceil(rows.length * lead + 2 * (HEAD + ROLL));
    box.bw = bw; box.bh = bh; box.dpr = dpr;
    box.canvas.width = Math.ceil((bw + 2 * ROOM) * dpr); box.canvas.height = Math.ceil((bh + 2 * ROOM) * dpr);
    c.setTransform(dpr, 0, 0, dpr, ROOM * dpr, ROOM * dpr);
    // The sheet, its two sides worn uneven, lighter at its middle and blacker toward its edges.
    const rand = mulberry32(fnv1a(rows.join("\n"))), y0 = ROLL - 1, y1 = bh - ROLL + 1, n = Math.max(4, Math.round((y1 - y0) / 9));
    c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(rand() * 3, y0 + (y1 - y0) * i / n);
    for (let i = n; i >= 0; i--) c.lineTo(bw - rand() * 3, y0 + (y1 - y0) * i / n);
    c.closePath();
    c.save(); c.shadowColor = "rgba(0, 0, 0, 0.65)"; c.shadowBlur = 9 * dpr; c.shadowOffsetY = 2 * dpr; c.fillStyle = HIDE; c.fill(); c.restore();
    c.save(); c.clip();
    const across = c.createLinearGradient(0, 0, bw, 0);
    across.addColorStop(0, "rgba(0, 0, 0, 0.55)"); across.addColorStop(0.12, "rgba(0, 0, 0, 0.1)"); across.addColorStop(0.5, "rgba(120, 78, 46, 0.2)"); across.addColorStop(0.88, "rgba(0, 0, 0, 0.1)"); across.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    c.fillStyle = across; c.fillRect(0, 0, bw, bh);
    const down = c.createLinearGradient(0, y0, 0, y1);
    down.addColorStop(0, "rgba(0, 0, 0, 0.65)"); down.addColorStop(Math.min(0.3, 8 / (y1 - y0)), "rgba(0, 0, 0, 0)"); down.addColorStop(Math.max(0.7, 1 - 8 / (y1 - y0)), "rgba(0, 0, 0, 0)"); down.addColorStop(1, "rgba(0, 0, 0, 0.5)");
    c.fillStyle = down; c.fillRect(0, 0, bw, bh);
    // Its stains and fibres.
    for (let i = 0; i < bw * bh / 260; i++) { c.fillStyle = rand() < 0.6 ? "rgba(0, 0, 0, 0.2)" : "rgba(190, 140, 90, 0.07)"; c.fillRect(rand() * bw, rand() * bh, 1 + rand() * 5, 0.8 + rand()); }
    c.restore();
    c.strokeStyle = EDGE; c.lineWidth = 1.2; c.stroke();
    // A ruled line down either side, a diamond at its middle.
    c.fillStyle = c.strokeStyle = "rgba(214, 158, 74, 0.8)"; c.lineWidth = 1;
    for (const x of [8.5, bw - 8.5]) {
      const m = bh / 2;
      c.beginPath(); c.moveTo(x, ROLL + 4); c.lineTo(x, m - 6); c.moveTo(x, m + 6); c.lineTo(x, bh - ROLL - 4); c.stroke();
      c.beginPath(); c.moveTo(x, m - 4); c.lineTo(x + 3, m); c.lineTo(x, m + 4); c.lineTo(x - 3, m); c.fill();
    }
    roller(c, -OUT + 4, 0, bw + 2 * OUT - 8); roller(c, -OUT + 4, bh - ROLL, bw + 2 * OUT - 8);
    const mid = (bw - (more ? MORE : 0)) / 2;
    c.textAlign = "left"; c.textBaseline = "alphabetic";
    rows.forEach((row, r) => {
      const first = r ? "" : initial(row), y = ROLL + HEAD + lead * r + lead * 0.76;
      let x = mid - width(c, row, first) / 2;
      if (first) { c.font = font(INITIAL); c.fillStyle = FIRE; c.fillText(first, x, y + 1); x += c.measureText(first).width; }
      c.font = font(); c.fillStyle = INK; c.fillText(row.slice(first.length), x, y);
    });
  };
  // The scroll's point, from (x, y) on its edge toward (dx, dy).
  const point = (ctx, x, y, dx, dy) => {
    ctx.beginPath(); ctx.moveTo(x - dy * HALF, y - dx * HALF); ctx.lineTo(x + dx * POINT, y + dy * POINT); ctx.lineTo(x + dy * HALF, y + dx * HALF); ctx.closePath();
    ctx.fillStyle = HIDE; ctx.fill(); ctx.strokeStyle = EDGE; ctx.lineWidth = 1.2; ctx.stroke();
  };
  /** Stamps `box` for a speaker at (x, y) on a view `w` by `h`, `beside` px to one side of them if that is not 0 and there
   *  is room. Answers its bottom. */
  const draw = (ctx, box, x, y, alpha, more, bob, w, h, beside) => {
    const { bw, bh } = box, out = beside + POINT + OUT, left = x - out - bw >= SIDE, by = beside > 0 && (left || x + out + bw <= w - SIDE);
    const bx = Math.round(by ? (left ? x - out - bw : x + out) : Math.max(SIDE + OUT, Math.min(w - bw - SIDE - OUT, x - bw / 2)));
    const top = Math.round(Math.max(w < NARROW ? TOP_NARROW : TOP, Math.min(h - bh - POINT - SIDE, by ? y - bh / 2 : y - bh - POINT)));
    ctx.globalAlpha = alpha;
    if (by) point(ctx, left ? bx + bw - 2 : bx + 2, Math.max(top + ROLL + HALF, Math.min(top + bh - ROLL - HALF, y)), left ? 1 : -1, 0);
    else point(ctx, Math.max(bx + 2 * HALF, Math.min(bx + bw - 2 * HALF, x)), top + bh - 2, 0, 1);
    ctx.drawImage(box.canvas, bx - ROOM, top - ROOM, bw + 2 * ROOM, bh + 2 * ROOM);
    if (more) { const ax = bx + bw - PAD - 1, ay = top + bh - ROLL - 12 + bob; ctx.fillStyle = FIRE; ctx.beginPath(); ctx.moveTo(ax - 5, ay); ctx.lineTo(ax + 5, ay); ctx.lineTo(ax, ay + 6); ctx.fill(); }
    ctx.globalAlpha = 1;
    return top + bh + (by ? 0 : POINT);
  };
  // Its scrolls' name among fx.js's painted boxes: another until the face is there, so none lettered without it stays.
  BL.keepSpeech = { get id() { return BL.keepTextFont && BL.keepTextFont.ready ? "\u0002scroll\u0002" : "\u0002early\u0002"; }, rows: 3, fit, measure, paint, draw };
})();
