// The boards of the Deep's rooms: `board(lesson)` is the board `hud.openBoard` pages through for a lesson, `{ title, mark,
// pages }`, painting one canvas a page in the Deep's colours.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const W = 720, H = 400;
  const wrap = (ctx, text, x, y, width, line) => {
    let row = "";
    for (const word of text.split(" ")) {
      const next = row ? row + " " + word : word;
      if (ctx.measureText(next).width > width && row) { ctx.fillText(row, x, y); y += line; row = word; } else row = next;
    }
    if (row) ctx.fillText(row, x, y);
  };
  // A title in the letters the carved signs have: an apostrophe or a comma they lack is left out.
  const carved = (text) => [...text].filter((c) => c === " " || BL.signGlyphs.SIGN_GLYPHS[c.toUpperCase()]).join("");
  const board = (lesson) => {
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const b = {
      title: carved(lesson.title), help: "Arrows or the dots turn the page.", canvas, count: lesson.pages.length, index: 0, caption: "", note: "", version: 0, wide: true,
      go(i) {
        b.index = Math.max(0, Math.min(lesson.pages.length - 1, i));
        const [head, text] = lesson.pages[b.index];
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#15404e"); g.addColorStop(1, "#0a202b");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 3; ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.font = "88px serif"; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillStyle = "#ffdf9c";
        ctx.fillText(lesson.mark, W - 34, 30);
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffdf9c"; ctx.font = "bold 34px Georgia, serif";
        wrap(ctx, head, 40, 46, W - 200, 40);
        ctx.fillStyle = "#efe0c6"; ctx.font = "24px Georgia, serif";
        wrap(ctx, text, 40, 150, W - 80, 34);
        ctx.fillStyle = "rgba(239, 224, 198, 0.6)"; ctx.font = "16px Georgia, serif";
        ctx.fillText(`${b.index + 1} / ${lesson.pages.length}`, 40, H - 40);
        b.caption = head;
        b.version++;
      }
    };
    b.go(0);
    return b;
  };
  BL.deepLessons = { board };
})();
