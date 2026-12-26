// HQ room 4 (LifeHash 45431C0C), dressed as MrHodlX's bedroom in the room's own frame: origin on the floor
// at the room's centre, +z toward the window and +x toward the bed's wall. The scene turns it by PI - room.angle.
// `fit(room)` comes first. The HQ's own mattress stays the bed, its place, size and sleep route untouched, under MrHodlX's own
// bedding: a built-in channel headboard, low upholstered rails, white and green pillows, a palm-leaf cover and a charcoal throw.
// A woven rink rug, a mountain window, a hockey print and a trophy shelf dress the room. All light spill is painted.
// A three-seat charcoal couch sits below the window, with a matching swivel chair at the desk.
// A slim television on a jointed steel arm turns between the couch and the bed. Its night game is painted once.
// The wardrobe slides along the right wall and the portrait swings out from the bed's wall. The split-flap board
// reads the page's block height. Only the scene moves these things or repaints the board, and only in view.
// The widescreen shows MrHodlX's own Ooga profile and the dog, painted once as an emissive picture, not a live page or a light.
// `seats` says where an Ooga sits on the couch and the chair. Nothing here collides, casts a shadow or changes a sleep route. The cutaway slices the four walls,
// floor and ceiling and hides the furnishings whole. `build.steps(slice)` yields a piece at a time.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { box, bevelBox, lathe, prism, torus, merge, moved, turnedX, turnedY, turnedZ, noShadow } = BL.models;
  const HEIGHT = 4.25, HALF_PI = Math.PI / 2;
  // The panels stand this far in from the room's edges. The rock is carved in 0.25 m cells, so a room turned off the
  // grid keeps steps up to half a cell's diagonal inside its edges. The steel posts cover the additional corner bevels.
  const INSET = 0.19;
  // The crowns of the eight pads are at z = 4.11. The carcass fills the space behind them to the wall.
  // The sleeper's hood ends at 4.08; the club, rifle and jetpack stand beside the bed, not behind it.
  const HEADBOARD = 0.39;
  const BLACK = "#111115", STEEL = "#24282d", EDGE = "#444b50", STONE = "#363b40";
  const WALNUT = "#593b2d", WALNUT_DK = "#38261f", WALNUT_LT = "#805640";
  const ORANGE = "#f7931a", AMBER = "#b8560c", LEATHER = "#17191d", CLOTH = "#30353b";
  const ROBE = "#1b232c", ROBE_DK = "#171c1f", ROBE_LT = "#292e31", MINT = "#a9a9a3", GREY = "#858680";
  const TAPE = "#e1dace", PAPER = "#ded7c8", SASH = 0.3;
  const FIT = { corridor: 2.6, width: 5, depth: 5, height: HEIGHT, window: true, room: null };
  const pause = function* (slice) { if (slice) yield* BL.buildTasks.pause(slice); };

  const canvasOf = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    return canvas;
  };

  // A canvas in local xy, facing +z. Several quads can share the same picture, notably the two jambs and lintel.
  const pictured = (canvas, rect, z, emissive, panels = [rect]) => {
    const geo = { verts: [], faces: [], lines: [], castShadow: false };
    for (const [x, y, w, h] of panels) {
      const i = geo.verts.length / 3;
      geo.verts.push(x, y, z, x + w, y, z, x + w, y + h, z, x, y + h, z);
      geo.faces.push({ i: [i, i + 1, i + 2, i + 3], color: [255, 255, 255], emissive });
    }
    geo.imageSurface = { canvas, version: 1, rect, background: null, tessellated: false, smooth: true };
    return geo;
  };

  // Soft elliptical pools and contact shadows, baked into the pictures once.
  const pool = (ctx, x, y, rx, ry, color) => {
    ctx.save();
    ctx.translate(x, y); ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + "00");
    ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  const band = (ctx, x, y, w, h, colors) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  };
  const patch = (ctx, color, points) => {
    ctx.fillStyle = color; ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath(); ctx.fill();
  };
  const stroke = (ctx, color, width, points) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  };
  const circle = (ctx, x, y, r, color) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };

  // The lake seen from the window. Four distances of hills and trees give the small panes some depth.
  const lake = (ctx, x, y, w, h) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(w / 600, h / 530);
    ctx.beginPath(); ctx.rect(0, 0, 600, 530); ctx.clip();
    band(ctx, 0, 0, 600, 330, ["#405d7c", "#829eb2", "#e5b493", "#ffd598"]);
    pool(ctx, 415, 231, 200, 150, "#ffe1a990");
    circle(ctx, 415, 228, 38, "#fff0be");
    for (let i = 0; i < 13; i++) {
      const u = i * 173 % 670 - 65, v = 57 + i * 41 % 151;
      patch(ctx, "#f6d5b62d", [[u, v], [u + 75, v - 5], [u + 142, v + 1], [u + 43, v + 4]]);
    }
    patch(ctx, "#8892a1", [[0, 261], [82, 165], [127, 193], [207, 107], [295, 209], [330, 182], [392, 267], [503, 190], [600, 229], [600, 340], [0, 340]]);
    patch(ctx, "#e7e1d3", [[128, 192], [207, 107], [271, 181], [229, 157], [231, 171], [202, 145], [175, 180], [181, 158]]);
    patch(ctx, "#bac7cd", [[207, 107], [203, 145], [173, 187], [181, 158], [128, 192]]);
    patch(ctx, "#566e83", [[0, 185], [88, 224], [154, 207], [251, 276], [301, 261], [385, 305], [497, 251], [549, 225], [600, 216], [600, 340], [0, 340]]);
    const pine = (u, v, s, c) => {
      patch(ctx, c, [[u, v - s], [u - s * 0.16, v - s * 0.57], [u - s * 0.08, v - s * 0.59], [u - s * 0.23, v - s * 0.25], [u - s * 0.13, v - s * 0.28], [u - s * 0.29, v], [u + s * 0.29, v], [u + s * 0.13, v - s * 0.28], [u + s * 0.23, v - s * 0.25], [u + s * 0.08, v - s * 0.59], [u + s * 0.16, v - s * 0.57]]);
    };
    for (let i = 0; i < 95; i++) {
      const u = i * 6.5, v = 316 - 29 * Math.cos(u / 117);
      pine(u, v, 15 + i * 31 % 29, "#344f60");
    }
    patch(ctx, "#344f60", [[0, 273], [75, 291], [180, 303], [300, 333], [430, 307], [600, 287], [600, 359], [0, 359]]);
    band(ctx, 0, 329, 600, 201, ["#b9bbba", "#7196a6", "#3b6177"]);
    for (let i = 0; i < 85; i++) {
      const u = i * 139 % 609, v = 333 + i * 37 % 194;
      ctx.fillStyle = i % 3 ? "#e2ebed36" : "#314e6138";
      ctx.fillRect(u, v, 12 + i * 19 % 69, 1 + i % 3);
    }
    for (let i = 0; i < 29; i++) {
      ctx.fillStyle = "#ffdb9e91";
      ctx.fillRect(391 + Math.sin(i * 7) * (12 + i), 334 + i * 5, 24 + i * 17 % 40, 2);
    }
    patch(ctx, "#223e4a", [[0, 350], [107, 381], [179, 403], [248, 415], [0, 439]]);
    for (let i = 0; i < 18; i++) pine(i * 11, 376 + i * 2, 119 - i * 5 + i * 37 % 28, "#233f49");
    for (let i = 0; i < 7; i++) pine(555 + i * 12, 542, 140 + i * 53 % 149, "#172e38");
    patch(ctx, "#e9f3ff17", [[63, 0], [166, 0], [0, 268], [0, 121]]);
    patch(ctx, "#e9f3ff12", [[188, 0], [211, 0], [0, 344], [0, 307]]);
    ctx.restore();
  };

  // Charcoal courses above smoked walnut, with black steel caps and a narrow orange inlay.
  const wallPaint = (w, h, windowed, accent = "") => {
    const px = windowed ? 136 : 88, canvas = canvasOf(Math.round(w * px), Math.round(h * px)), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, col = (x) => (x / w + 0.5) * W, row = (y) => (1 - y / h) * H;
    const stones = ["#373d42", "#3c4146", "#353b40", "#40454a", "#393f44"];
    ctx.fillStyle = "#22272b";
    ctx.fillRect(0, 0, W, H);
    const course = 0.47 * px, width = 1.02 * px;
    for (let j = 0; j * course < H; j++) {
      for (let i = 0, x = -(j % 2) * width / 2; x < W; x += width, i++) {
        ctx.fillStyle = stones[(i * 7 + j * 3 + (i * j) % 3) % stones.length];
        ctx.fillRect(x + 1, j * course + 1, width - 2, course - 2);
        ctx.fillStyle = "#474d51";
        ctx.fillRect(x + 1, j * course + 1, width - 2, 1);
      }
    }
    const panels = (top, bottom) => {
      const step = W / Math.max(1, Math.round(w / 0.23));
      for (let x = 0, i = 0; x < W; x += step, i++) {
        ctx.fillStyle = i % 3 === 0 ? "#4b3329" : i % 3 === 1 ? "#593d30" : "#51372c";
        ctx.fillRect(x, top, step - 1, bottom - top);
        ctx.fillStyle = "#76503b";
        ctx.fillRect(x, top, 1, bottom - top);
        ctx.fillStyle = "#402b23";
        ctx.fillRect(x + step * (0.35 + (i % 4) * 0.09), top, 1, bottom - top);
      }
    };
    panels(row(1.02), H);
    panels(0, row(h - 0.34));
    for (const y of [0.13, 1.02, h - 0.34]) {
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, row(y) - 4, W, 8);
      ctx.fillStyle = EDGE;
      ctx.fillRect(0, row(y) - 4, W, 1);
      if (y > 0.2) {
        ctx.fillStyle = ORANGE;
        ctx.fillRect(0, row(y) - 1, W, 1.5);
      }
    }
    ctx.fillStyle = STEEL;
    ctx.fillRect(0, row(0.12), W, H - row(0.12));

    // Local x runs toward the window on the bed wall, toward the door on the desk wall,
    // and opposite room x on the back wall.
    band(ctx, 0, 0, W, 0.45 * px, ["#ffb76426", "#ffb76400"]);
    band(ctx, 0, H - 0.27 * px, W, 0.27 * px, ["#08090d00", "#08090d70"]);
    if (accent === "bed") {
      pool(ctx, col(3.98), row(1.17), 1.25 * px, 1.65 * px, "#ed995756");
      pool(ctx, col(-0.48), row(2.36), 1.56 * px, 1.35 * px, "#ce8a483c");
      pool(ctx, col(-0.48), row(1.7), 1.43 * px, 0.87 * px, "#09090e88");
    } else if (accent === "desk") {
      pool(ctx, col(-FIT.depth * 0.1), row(1.28), 1.7 * px, 0.91 * px, "#83d3c345");
      pool(ctx, col(-FIT.depth * 0.1), row(1.54), 1.54 * px, 0.7 * px, "#ffac583b");
      pool(ctx, col(-FIT.depth * 0.1), row(3.42), 1.75 * px, 0.58 * px, "#de8c402e");
    } else if (accent === "back") {
      const x = col(-bedBox().x);
      pool(ctx, x, row(1.28), 1.65 * px, 1.42 * px, "#ffac5c68");
      pool(ctx, x, row(1.44), 1.1 * px, 0.46 * px, "#ffce8663");
      pool(ctx, col(2.16), row(1.87), 1.2 * px, 1.12 * px, "#ffc57850");
      pool(ctx, col(2.16), row(1.43), 1.12 * px, 0.32 * px, "#08090d90");
    }

    if (windowed) {
      const x0 = col(-0.85), x1 = col(0.85), y0 = row(2.55), y1 = row(1.05);
      const ww = x1 - x0, hh = y1 - y0;
      ctx.fillStyle = BLACK;
      ctx.fillRect(x0 - 8, y0 - 8, ww + 16, hh + 16);
      ctx.fillStyle = WALNUT_LT;
      ctx.fillRect(x0 - 5, y0 - 5, ww + 10, hh + 10);
      ctx.fillStyle = "#29383e";
      ctx.fillRect(x0 - 3, y0 - 3, ww + 6, hh + 6);
      lake(ctx, x0, y0, ww, hh);
      band(ctx, x0, y0, ww, hh * 0.12, ["#101a2699", "#101a2600"]);
      const bar = 0.041 * px;
      ctx.fillStyle = "#18252c";
      ctx.fillRect(x0 + ww / 2 - bar / 2, y0, bar, hh);
      ctx.fillRect(x0, y0 + hh * 0.53 - bar / 2, ww, bar);
      ctx.fillStyle = "#728084";
      ctx.fillRect(x0 + ww / 2 - bar / 2, y0, 1.5, hh);
      ctx.fillRect(x0, y0 + hh * 0.53 - bar / 2, ww, 1.5);
      ctx.strokeStyle = "#151c23"; ctx.lineWidth = 4; ctx.strokeRect(x0, y0, ww, hh);
      ctx.fillStyle = BLACK;
      ctx.fillRect(x0 - 10, y1 + 5, ww + 20, 5);
      ctx.fillStyle = ORANGE;
      ctx.fillRect(x0 - 8, y1 + 5, ww + 16, 1);
    }
    return canvas;
  };

  // A bound, woven rug. Its rink markings are muted yarn, not bright arena paint.
  // Painting it into the floor keeps the whole walking surface at one height.
  const rinkRug = (ctx, x, y, w, h) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(w / 336, h / 480);
    const round = (u, v, a, b, r) => {
      ctx.beginPath(); ctx.moveTo(u + r, v);
      ctx.arcTo(u + a, v, u + a, v + b, r); ctx.arcTo(u + a, v + b, u, v + b, r);
      ctx.arcTo(u, v + b, u, v, r); ctx.arcTo(u, v, u + a, v, r); ctx.closePath();
    };
    ctx.shadowColor = "#07090cbb"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    round(0, 0, 336, 480, 14); ctx.fillStyle = "#191f24"; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    round(3, 3, 330, 474, 12); ctx.clip();
    band(ctx, 0, 0, 336, 480, ["#536163", "#455458", "#4d595b"]);
    for (let i = -30; i < 40; i++) {
      for (let j = -1; j < 12; j++) {
        const u = j * 32, v = i * 14;
        patch(ctx, (i + j) % 2 ? "#b8b9a10c" : "#182b3112", [[u, v], [u + 16, v + 8], [u + 32, v], [u + 32, v + 7], [u + 16, v + 15], [u, v + 7]]);
      }
    }
    const border = (n, r, width, color) => {
      round(n, n, 336 - n * 2, 480 - n * 2, r);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    border(9, 11, 13, "#253238"); border(6, 10, 1.6, "#c48347");
    border(15, 10, 2, "#a2a18b"); border(21, 13, 1, "#27373b");
    border(33, 62, 3, "#899589");
    const ring = (u, v, r, color, width) => {
      ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    for (const v of [160, 320]) stroke(ctx, "#2b424c", 5, [[34, v], [302, v]]);
    stroke(ctx, "#a96b46", 3, [[34, 240], [302, 240]]);
    for (const v of [105, 375]) {
      for (const u of [99, 237]) {
        ring(u, v, 28, "#a87554", 2); circle(ctx, u, v, 4, "#b67a4e");
        for (const s of [-1, 1]) {
          stroke(ctx, "#a87554", 1.5, [[u + s * 9, v - 4], [u + s * 9, v + 4]]);
          stroke(ctx, "#a87554", 1.5, [[u + s * 27, v - 5], [u + s * 32, v - 5]]);
        }
      }
    }
    for (const v of [60, 420]) {
      const s = v < 240 ? 1 : -1;
      ctx.beginPath(); ctx.arc(168, v, 19, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : Math.PI * 2);
      ctx.fillStyle = "#607b80"; ctx.fill(); ctx.strokeStyle = "#b47a51"; ctx.lineWidth = 2; ctx.stroke();
      stroke(ctx, "#a87554", 1.5, [[47, v], [289, v]]);
    }
    circle(ctx, 168, 240, 54, "#314247"); ring(168, 240, 54, "#b38a5a", 3);
    ring(168, 240, 48, "#687873", 1.5);
    // Crossed taped sticks and a puck at centre ice.
    ctx.lineCap = "round";
    for (const s of [-1, 1]) {
      stroke(ctx, "#c3b99c", 5.5, [[168 + s * 21, 210], [168 - s * 15, 258]]);
      stroke(ctx, "#d78a48", 7, [[168 - s * 15, 258], [168 - s * 28, 258]]);
      stroke(ctx, "#d78a48", 6, [[168 + s * 21, 210], [168 + s * 16, 216]]);
    }
    stroke(ctx, "#18272c", 7, [[162, 268], [174, 268]]);
    stroke(ctx, "#84918b", 1.5, [[162, 266], [174, 266]]);
    for (let i = 0; i < 480; i += 2) {
      ctx.fillStyle = i % 4 ? "#12191b13" : "#f6e8c30d"; ctx.fillRect(0, i, 336, 0.8);
    }
    for (let i = 0; i < 336; i += 3) {
      ctx.fillStyle = "#e2d4b40a"; ctx.fillRect(i, 0, 0.6, 480);
    }
    ctx.restore();
  };

  const floorPaint = (w, d) => {
    const px = 104, canvas = canvasOf(Math.round(w * px), Math.round(d * px)), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, nx = Math.max(1, Math.round(w / 0.73)), nz = Math.max(1, Math.round(d / 0.73));
    const dx = W / nx, dz = H / nz, tiles = ["#30353a", "#363a3e", "#34393e", "#393d41"];
    ctx.fillStyle = "#21252a";
    ctx.fillRect(0, 0, W, H);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = i * dx, z = j * dz;
      ctx.fillStyle = tiles[(i * 5 + j * 3 + i * j) % tiles.length];
      ctx.fillRect(x + 1, z + 1, dx - 1.5, dz - 1.5);
      ctx.fillStyle = "#454a4e";
      ctx.fillRect(x + 1, z + 1, dx - 2, 1);
    }
    for (const x of [0.16 * px, W - 0.16 * px]) {
      ctx.fillStyle = BLACK;
      ctx.fillRect(x - 4, 0, 8, H);
      ctx.fillStyle = AMBER;
      ctx.fillRect(x - 0.75, 0, 1.5, H);
    }
    const fx = x => W / 2 + x * px, fz = z => H / 2 + z * px;
    const bed = bedBox();
    pool(ctx, fx(bed.x), fz(bed.z), 1.36 * px, 2.02 * px, "#080a10d0");
    pool(ctx, fx(bed.x), fz(1.02), 1.05 * px, 0.57 * px, "#080a10b0");
    pool(ctx, fx(2.65), fz(-2.69), 1.09 * px, 1.32 * px, "#080a10bb");
    pool(ctx, fx(-3.22), fz(0.9), 1.4 * px, 2.45 * px, "#080a10a0");
    pool(ctx, fx(-2.82), fz(0.9), 1.04 * px, 1.48 * px, "#74bcb638");
    pool(ctx, fx(1.68), fz(3.91), 1.36 * px, 1.33 * px, "#f3a4515e");
    pool(ctx, fx(0), fz(3.69), 1.83 * px, 1.72 * px, "#bad6e237");
    // Soft contact beneath the walnut rail and the chair's five feet. The rug keeps its own colours.
    pool(ctx, fx(-1.5), fz(3.78), 1.72 * px, 0.76 * px, "#080a10cf");
    for (const x of [-2.58, -0.42]) pool(ctx, fx(x), fz(3.76), 0.29 * px, 0.58 * px, "#08090cbb");
    pool(ctx, fx(-2.3), fz(FIT.depth * 0.1 + 0.06), 0.56 * px, 0.52 * px, "#090b10b0");
    rinkRug(ctx, fx(-2.16), fz(-2.45), 3.36 * px, 4.8 * px);
    return canvas;
  };

  // A continuous walnut raft between two recessed, warm linear strips.
  const ceilingPaint = (w, d) => {
    const px = 84, canvas = canvasOf(Math.round(w * px), Math.round(d * px)), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, middle = W / 2, span = 1.42 * px;
    ctx.fillStyle = "#20252a"; ctx.fillRect(0, 0, W, H);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) {
      const x = i * W / 6, y = j * H / 8;
      ctx.fillStyle = (i + j) % 2 ? "#42474a" : "#3e4347";
      ctx.fillRect(x + 1.6, y + 1.6, W / 6 - 3.2, H / 8 - 3.2);
    }
    ctx.fillStyle = "#171b1e"; ctx.fillRect(middle - span, 0, 2 * span, H);
    const pitch = (2 * span - 24) / 19;
    for (let i = 0; i < 19; i++) {
      const x = middle - span + 12 + i * pitch;
      ctx.fillStyle = ["#614638", "#523b31", "#644938", "#594032"][i % 4];
      ctx.fillRect(x, 0, pitch - 2.4, H);
      ctx.fillStyle = "#8a6244"; ctx.fillRect(x, 0, 1.2, H);
      ctx.fillStyle = "#352722"; ctx.fillRect(x + pitch - 3.5, 0, 1.1, H);
      ctx.fillRect(x, (i % 3 + 1) * H / 4, pitch - 2.4, 1.5);
    }
    for (const s of [-1, 1]) {
      const x = middle + s * (span + 7);
      const glow = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
      glow.addColorStop(0, "#ffb56800"); glow.addColorStop(0.5, "#ffb56860"); glow.addColorStop(1, "#ffb56800");
      ctx.fillStyle = glow; ctx.fillRect(x - 34, 0, 68, H);
      ctx.fillStyle = "#15191b"; ctx.fillRect(x - 7, 0, 14, H);
      ctx.fillStyle = "#ac7549"; ctx.fillRect(x - 4.5, 0, 9, H);
      for (let i = 0; i < 4; i++) {
        const y = i * H / 4;
        ctx.fillStyle = "#ffe0a6"; ctx.fillRect(x - 3.5, y + 3, 7, H / 4 - 6);
        ctx.fillStyle = "#fff0d0"; ctx.fillRect(x - 1.5, y + 3, 3, H / 4 - 6);
      }
      const edge = s < 0 ? 11 : W - 11;
      ctx.fillStyle = "#191e22"; ctx.fillRect(edge - 5, 0, 10, H);
      ctx.fillStyle = "#c27d3d"; ctx.fillRect(edge - 1, 0, 2, H);
    }
    return canvas;
  };

  // The jersey hangs flat against a slate backing. The numerals are cut from the same orange as the sleeve bands.
  const jerseyPaint = () => {
    const canvas = canvasOf(256, 256), ctx = canvas.getContext("2d");
    const patch = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = "#485157";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#40484e";
    for (let y = 4; y < 256; y += 8) ctx.fillRect(0, y, 256, 1);
    ctx.fillStyle = "#202629";
    ctx.fillRect(122, 8, 12, 24);
    ctx.fillRect(72, 25, 112, 5);
    for (const mirror of [false, true]) {
      ctx.save();
      if (mirror) { ctx.translate(256, 0); ctx.scale(-1, 1); }
      patch(BLACK, [[86, 29], [48, 42], [9, 135], [48, 151], [77, 94], [87, 75]]);
      patch(ORANGE, [[48, 42], [86, 29], [87, 48], [42, 59]]);
      patch(ORANGE, [[24, 99], [61, 114], [55, 127], [18, 112]]);
      patch(AMBER, [[15, 120], [52, 135], [50, 140], [13, 125]]);
      patch("#303337", [[69, 72], [78, 63], [70, 106], [58, 124]]);
      ctx.restore();
    }
    patch(BLACK, [[81, 29], [105, 23], [151, 23], [175, 29], [185, 221], [173, 231], [83, 231], [71, 221]]);
    patch("#21252a", [[82, 61], [94, 79], [88, 206], [73, 215]]);
    patch("#202329", [[174, 61], [162, 79], [168, 206], [183, 215]]);
    patch(ORANGE, [[100, 24], [109, 22], [128, 39], [147, 22], [156, 24], [128, 54]]);
    patch("#333a40", [[110, 22], [146, 22], [128, 38]]);
    ctx.fillStyle = ORANGE;
    ctx.fillRect(74, 194, 108, 11);
    ctx.fillRect(75, 212, 106, 4);
    patch(ORANGE, [[86, 86], [96, 76], [119, 76], [129, 86], [129, 116], [101, 144],
      [101, 155], [129, 155], [129, 170], [86, 170], [86, 138], [114, 110], [114, 91], [101, 91], [101, 103], [86, 103]]);
    patch(ORANGE, [[137, 89], [151, 76], [164, 76], [164, 155], [173, 155], [173, 170],
      [138, 170], [138, 155], [149, 155], [149, 98], [137, 106]]);
    return canvas;
  };

  // MrHodlX's own Ooga profile. A single picture painted in the room's colours, not a live page.
  // The portrait, status and little room badges are all decoration. There is no repaint callback.
  // The page is 512 by 288; the widescreen's spare width shows `dog`, the portrait's own picture.
  const PROFILE = { w: 797, h: 288, scale: 1.5 };
  const profilePaint = (dog) => {
    const canvas = canvasOf(Math.round(PROFILE.w * PROFILE.scale), PROFILE.h * PROFILE.scale), ctx = canvas.getContext("2d");
    ctx.scale(PROFILE.scale, PROFILE.scale);
    const ink = "#10161b", orange = ORANGE, paper = PAPER, mint = "#5fe3b0";
    const font = '"Helvetica Neue", Helvetica, Arial, sans-serif';
    const text = (s, x, y, size, color, width, weight = 700) => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(s, x, y, width);
    };
    const patch = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fill();
    };
    const disc = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const line = (color, width, points) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.stroke();
    };
    const square = (x, y, side, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + side - r, y);
      ctx.quadraticCurveTo(x + side, y, x + side, y + r);
      ctx.lineTo(x + side, y + side - r);
      ctx.quadraticCurveTo(x + side, y + side, x + side - r, y + side);
      ctx.lineTo(x + r, y + side);
      ctx.quadraticCurveTo(x, y + side, x, y + side - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.fill();
    };

    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // The same little stamped coin for the lenses and the stack badge.
    // Draw the ₿ too, so the portrait doesn't depend on a currency glyph in the font.
    const coin = (x, y, r) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r / 12, r / 12);
      disc(0, 0, 12, "#ffe39a");
      disc(0, 0, 10.5, orange);
      ctx.rotate(0.18);
      const stamp = "#63300e";
      line(stamp, 1.6, [[-2.5, -8], [-2.5, 8]]);
      line(stamp, 1.6, [[1, -8], [1, 8]]);
      line(stamp, 2, [[-5, -5.5], [-3.5, -5.5], [-3.5, 5.5], [-5, 5.5]]);
      ctx.strokeStyle = stamp;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-3.5, -5.5);
      ctx.lineTo(1, -5.5);
      ctx.bezierCurveTo(6, -5.5, 6, 0, 1, 0);
      ctx.lineTo(-3.5, 0);
      ctx.moveTo(1, 0);
      ctx.bezierCurveTo(7, 0, 7, 5.5, 1, 5.5);
      ctx.lineTo(-3.5, 5.5);
      ctx.stroke();
      ctx.restore();
    };

    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, PROFILE.w, PROFILE.h);

    // A thin orange strip with a cut corner on the title tab.
    ctx.fillStyle = orange;
    ctx.fillRect(0, 0, PROFILE.w, 5);
    patch(orange, [[0, 0], [193, 0], [176, 32], [0, 32]]);
    text("OOGA PROFILE", 15, 18, 19, ink, 153, 800);
    disc(379, 22, 7, mint);
    text("IN THE HQ", 394, 23, 18, paper, 103, 800);

    // The hood and respirator, in a 136 px portrait beside the name.
    ctx.save();
    ctx.translate(16, 41);
    square(0, 0, 136, 17, "#354b50");
    square(3, 3, 130, 15, "#1c2c34");

    // Dark teal hood, with the crown leaning towards the viewer's right.
    patch("#17302f", [
      [9, 51], [16, 35], [39, 16], [60, 6], [87, 5], [106, 12],
      [121, 29], [128, 50], [124, 104], [109, 124], [78, 132],
      [36, 128], [15, 112]
    ]);
    patch("#24403f", [
      [9, 51], [16, 35], [39, 16], [60, 6], [87, 5],
      [105, 13], [117, 33], [108, 49], [68, 35], [29, 40]
    ]);
    patch("#122627", [
      [117, 33], [128, 50], [124, 104], [109, 124],
      [105, 101], [112, 67], [108, 49]
    ]);
    for (const [x, y, u, v] of [
      [28, 34, 49, 15], [45, 30, 63, 11], [65, 29, 82, 9],
      [84, 32, 98, 16], [101, 38, 111, 26], [117, 62, 124, 53],
      [115, 85, 122, 76]
    ]) line("#39605e", 2.5, [[x, y], [u, v]]);

    // Heavy hood seam and the faceted grey-teal face plate.
    patch("#0d1a21", [
      [10, 49], [23, 35], [48, 29], [75, 29], [102, 36],
      [115, 49], [119, 78], [111, 114], [97, 126],
      [64, 131], [31, 125], [16, 112], [10, 78]
    ]);
    patch("#456167", [
      [15, 51], [26, 40], [48, 34], [74, 34], [99, 40],
      [110, 51], [114, 78], [106, 111], [94, 121],
      [63, 126], [33, 120], [21, 109], [15, 77]
    ]);
    patch("#5a7779", [[26, 40], [64, 34], [64, 79], [39, 99], [19, 80]]);
    patch("#354e56", [[64, 34], [99, 40], [110, 51], [114, 78], [88, 99], [64, 79]]);
    patch("#76928e", [[64, 54], [52, 81], [64, 95], [77, 81]]);
    patch("#293f48", [[21, 99], [48, 94], [79, 93], [109, 96], [94, 121], [63, 126], [33, 120]]);

    // Two hot pink-red lenses with metal rims, bright reflections and gold centres.
    for (const x of [39, 90]) {
      disc(x, 65, 25, "#15212b");
      disc(x, 65, 23, "#91a19d");
      disc(x, 65, 21, "#562735");
      ctx.save();
      ctx.shadowColor = "#ff3b5c";
      ctx.shadowBlur = 7;
      disc(x, 65, 19.5, "#ff3b5c");
      ctx.restore();
      disc(x, 65, 16.5, "#ff6f8a");
      disc(x, 65, 14.5, "#ff3b5c");
      line("#ffc0cc", 2.5, [[x - 14, 65], [x - 10, 74], [x - 4, 79]]);
      line("#ffb3c2", 2, [[x + 13, 58], [x + 16, 64]]);
      coin(x, 64, 11.5);
    }

    // Small side port on the viewer's right.
    disc(98, 105, 11, "#182c33");
    disc(98, 105, 9, "#759b92");
    disc(98, 105, 7.5, mint);
    disc(98, 105, 5.5, "#183239");

    // Round filter with a luminous mint rim and horizontal grille.
    disc(57, 108, 24, "#11212a");
    disc(57, 108, 22, "#648c87");
    ctx.save();
    ctx.shadowColor = mint;
    ctx.shadowBlur = 5;
    disc(57, 108, 19.5, mint);
    ctx.restore();
    disc(57, 108, 17.5, "#12232b");
    for (let dy = -12; dy <= 12; dy += 4) {
      const dx = Math.sqrt(16 * 16 - dy * dy);
      line("#5d9990", 2, [[57 - dx, 108 + dy], [57 + dx, 108 + dy]]);
    }
    ctx.restore();

    // His room, his door and the three things worth putting on the page.
    text("MrHodlX", 168, 71, 48, paper, 328, 800);
    text("HQ ROOM 4 · DOOR 45431C0C", 169, 111, 21, orange, 327, 800);
    text("HODL · HOCKEY · GOOD DOG", 169, 150, 23, paper, 327, 800);

    ctx.fillStyle = "#35434a";
    ctx.fillRect(16, 184, 480, 2);

    const tile = (x, caption) => {
      square(x - 30, 193, 60, 10, "#38464c");
      square(x - 28, 195, 56, 8, "#202d34");
      ctx.font = `800 18px ${font}`;
      const width = Math.min(ctx.measureText(caption).width, 132);
      text(caption, x - width / 2, 271, 18, paper, 132, 800);
    };
    tile(96, "HOCKEY");
    tile(256, "DOG");
    tile(416, "STACK");

    // Crossed sticks, taped blades and a puck.
    for (const sign of [-1, 1]) {
      line(paper, 5, [[96 + sign * 15, 203], [96 - sign * 11, 234]]);
      line(orange, 7, [[96 - sign * 11, 234], [96 - sign * 21, 234]]);
      line(orange, 5, [[96 + sign * 15, 203], [96 + sign * 11, 208]]);
    }
    line("#080e12", 8, [[90, 242], [102, 242]]);
    line("#89979b", 2, [[90, 240], [102, 240]]);

    // Four toes and a broad paw pad.
    for (const [x, y] of [[239, 218], [250, 209], [262, 209], [273, 218]]) {
      disc(x, y, 5.5, paper);
    }
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.moveTo(256, 218);
    ctx.bezierCurveTo(249, 218, 240, 230, 241, 235);
    ctx.bezierCurveTo(242, 244, 250, 239, 256, 239);
    ctx.bezierCurveTo(262, 239, 270, 244, 271, 235);
    ctx.bezierCurveTo(272, 230, 263, 218, 256, 218);
    ctx.fill();

    coin(416, 223, 21);

    // The good dog, in a window of its own.
    square(531, 25, 246, 14, "#38464c");
    ctx.drawImage(dog, 535, 29, 238, 238);

    return canvas;
  };

  // Front portrait. The brindle patch belongs to the dog's left eye, on the viewer's right.
  const dogPaint = () => {
    const canvas = canvasOf(320, 320), ctx = canvas.getContext("2d");
    const white = "#f2efe9", trim = "#f5f0e8", fur = "#d7d6d1", red = "#c8162e", ink = "#29252a";
    const oval = (x, y, rx, ry, color, angle = 0) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      ctx.fill();
    };
    const patch = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fill();
    };
    const stroke = (color, width, points) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.stroke();
    };

    ctx.fillStyle = "#345156";
    ctx.fillRect(0, 0, 320, 320);
    oval(160, 147, 140, 140, "#48666a");
    oval(160, 147, 122, 122, "#547377");
    for (let i = 0; i < 32; i++) {
      const x = (i * 83 + 17) % 320, y = (i * 47 + 23) % 320;
      oval(x, y, 1 + i % 3, 1 + i % 3, "#a8bdb9");
    }

    // Chest, shoulders and collar behind the jowls.
    oval(160, 332, 124, 88, fur);
    oval(160, 306, 83, 91, white);
    patch("#c8cac7", [[102, 249], [127, 267], [145, 314], [105, 286]]);
    patch("#deded9", [[218, 249], [194, 267], [175, 314], [215, 286]]);
    oval(160, 252, 79, 32, "#206139");
    oval(160, 245, 80, 30, "#2f8f4e");
    stroke("#61ae6d", 4, [[91, 248], [120, 259], [157, 263], [199, 259], [229, 248]]);
    ctx.fillStyle = "#b7b8a5";
    ctx.fillRect(146, 256, 28, 20);
    ctx.fillStyle = "#256b3d";
    ctx.fillRect(151, 260, 18, 11);

    // Folded ears and the broad, short head.
    patch(fur, [[90, 100], [49, 91], [21, 118], [32, 162], [66, 190], [97, 147]]);
    patch("#a99089", [[69, 113], [42, 112], [40, 146], [64, 166], [86, 124]]);
    patch("#d4cec6", [[228, 99], [271, 91], [299, 119], [287, 161], [255, 187], [222, 144]]);
    patch("#ab9084", [[250, 112], [278, 113], [279, 145], [254, 166], [234, 125]]);
    oval(160, 159, 105, 99, fur);
    oval(160, 149, 100, 91, white);
    oval(105, 191, 49, 52, white);
    oval(215, 191, 49, 52, white);
    oval(160, 223, 62, 37, fur);

    // Stripes are clipped to the tan patch, not to the white cheek or the eye.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(210, 141, 44, 53, -0.34, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#ac774b";
    ctx.fillRect(154, 76, 111, 137);
    for (let i = 0; i < 7; i++) {
      const x = 151 + i * 17;
      patch(i % 2 ? "#58382a" : "#67412d", [[x, 76], [x + 9, 76], [x + 22, 112],
        [x + 16, 132], [x + 35, 175], [x + 28, 196], [x + 13, 148], [x + 9, 116]]);
    }
    ctx.restore();

    for (const x of [110, 210]) {
      oval(x, 151, 17, 14, "#50433c");
      oval(x, 152, 13, 12, "#211e20");
      oval(x + 4, 148, 4, 4, "#fffdf5");
      oval(x - 4, 157, 2, 2, "#957554");
    }
    stroke("#bfc0bb", 5, [[88, 129], [105, 124], [121, 129]]);
    stroke("#694532", 5, [[196, 127], [212, 123], [229, 128]]);

    // A short muzzle, dark nose and just the tip of the tongue.
    oval(160, 219, 42, 25, ink);
    oval(160, 233, 19, 19, "#cf7478");
    stroke("#a54f59", 2, [[160, 231], [160, 242]]);
    oval(133, 203, 38, 30, "#e8e5df");
    oval(187, 203, 38, 30, "#e8e5df");
    oval(133, 196, 35, 27, white);
    oval(187, 196, 35, 27, white);
    patch(ink, [[134, 179], [144, 171], [176, 171], [186, 179], [177, 195], [160, 202], [143, 195]]);
    oval(149, 184, 6, 4, "#100f12");
    oval(171, 184, 6, 4, "#100f12");
    oval(157, 176, 10, 3, "#565155");
    stroke(ink, 3, [[160, 199], [160, 215], [147, 222], [133, 219]]);
    stroke(ink, 3, [[160, 215], [173, 222], [187, 219]]);
    for (const x of [119, 128, 192, 201]) {
      oval(x, 201, 1.8, 1.8, "#aaa39a");
      oval(x + 3, 209, 1.5, 1.5, "#aaa39a");
    }

    // The cap folds over to the dog's right.
    patch("#92172a", [[60, 92], [84, 48], [172, 9], [230, 38], [255, 87], [206, 79], [141, 66], [84, 107]]);
    patch(red, [[67, 80], [86, 45], [156, 12], [186, 12], [226, 39], [248, 81],
      [190, 71], [126, 75], [92, 91]]);
    patch("#e33340", [[109, 43], [156, 20], [185, 20], [143, 31], [97, 68]]);
    patch("#9d1428", [[92, 47], [105, 43], [94, 77], [73, 100], [57, 94]]);
    oval(57, 99, 23, 23, "#d5d5ce");
    oval(54, 95, 22, 22, trim);
    for (let i = 0; i < 12; i++) {
      const x = 73 + i * 16, y = 89 - Math.sin(i / 11 * Math.PI) * 17;
      oval(x, y + 4, 17, 16, "#d8d7d1");
    }
    for (let i = 0; i < 12; i++) {
      const x = 73 + i * 16, y = 89 - Math.sin(i / 11 * Math.PI) * 17;
      oval(x, y, 17, 16, trim);
    }
    return canvas;
  };

  // Nine flap cells. A change takes four pictures: the old top folding away, the split, the new bottom
  // folding down, then the settled row. The previous row stays on the lower halves until the split.
  const makeFlap = (at) => {
    const canvas = canvasOf(256, 64), ctx = canvas.getContext("2d");
    const geometry = pictured(canvas, [-1.12, -0.28, 2.24, 0.56], 0, 0.6);
    const surface = geometry.imageSurface;
    surface.smooth = false;
    surface.version = 0;
    let previous = "---------", current = "", painted = -1;
    const cells = (text) => text.padStart(9, " ").slice(-9);
    const paintFlap = (text, t = 1) => {
      text = String(text);
      const frame = Math.max(0, Math.min(3, Math.round(t * 3)));
      if (current === text && painted === frame) return;
      if (current !== text) {
        previous = current || text;
        current = text;
      }
      painted = frame;
      const old = cells(previous), next = cells(current);
      ctx.fillStyle = "#0b0d0f";
      ctx.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 9; i++) {
        const x = 7 + i * 27;
        const half = (ch, bottom, scale, ink) => {
          ctx.save();
          ctx.translate(0, 32);
          ctx.scale(1, scale);
          ctx.beginPath();
          ctx.rect(x, bottom ? 0 : -24, 25, 24);
          ctx.clip();
          ctx.fillStyle = bottom ? "#24292d" : "#30363a";
          ctx.fillRect(x, -24, 25, 48);
          if (ch !== " ") BL.jumbotronFont.drawText(ctx, ch, x + 3, -14, ink, 4);
          ctx.restore();
        };
        const ink = current === "NEW BLOCK" ? ORANGE : "#f5d9a3";
        const oldInk = previous === "NEW BLOCK" ? ORANGE : "#f5d9a3";
        half(next[i], false, 1, ink);
        if (frame === 3 || old[i] === next[i]) {
          half(next[i], true, 1, ink);
        } else {
          half(old[i], true, 1, oldInk);
          if (frame === 0) half(old[i], false, 0.55, oldInk);
          if (frame === 2) half(next[i], true, 0.55, ink);
        }
        ctx.fillStyle = "#101316";
        ctx.fillRect(x, 31, 25, 2);
        ctx.fillStyle = "#50575b";
        ctx.fillRect(x, 8, 25, 1);
        ctx.fillRect(x, 31, 2, 2);
        ctx.fillRect(x + 23, 31, 2, 2);
      }
      if (frame === 3) previous = current;
      surface.version++;
    };
    paintFlap("---------");
    return {
      geometry, at, yaw: HALF_PI, canvas, surface, imageSurface: surface, paintFlap,
      get text() { return current; },
      get frame() { return painted; }
    };
  };

  // Late in the third period, seen from the stand behind the attacking end.
  // The shirts, the goal frame and the score stay in large blocks of colour as the picture shrinks.
  const hockeyPaint = () => {
    const canvas = canvasOf(960, 540), ctx = canvas.getContext("2d");
    const ink = "#101b2a", blue = "#1254a1", white = "#f8fcff", orange = "#ff7818";
    const line = (colour, width, points) => stroke(ctx, colour, width, points);
    const shape = (colour, points) => patch(ctx, colour, points);
    const oval = (x, y, rx, ry, colour) => {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    };
    ctx.lineCap = "round"; ctx.lineJoin = "round";

    // Floodlights above the dark terraces and a clean white sweep of boards.
    band(ctx, 0, 0, 960, 228, ["#071526", "#10314c", "#335971"]);
    shape("#0e263b", [[0, 135], [236, 168], [512, 144], [761, 158], [960, 127], [960, 218], [0, 218]]);
    for (let i = 0; i < 106; i++) {
      const x = i * 137 % 969, y = 158 + i * 43 % 42;
      ctx.fillStyle = ["#648599", "#283e55", "#d48a50", "#859eab"][i % 4];
      ctx.fillRect(x, y, 4 + i % 6, 4);
    }
    for (const x of [91, 865]) {
      pool(ctx, x, 125, 160, 95, "#b1e9ff88");
      line("#7893a4", 5, [[x, 126], [x, 195]]);
      line("#253f52", 15, [[x - 48, 126], [x + 48, 126]]);
      for (let i = -2; i <= 2; i++) circle(ctx, x + i * 21, 125, 7, "#f5fcff");
    }
    ctx.fillStyle = "#cedfe7"; ctx.fillRect(0, 193, 960, 35);
    ctx.fillStyle = "#44647d"; ctx.fillRect(0, 190, 960, 6);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = "#98b3c5"; ctx.fillRect(29 + i * 104, 197, 3, 28);
    }
    ctx.fillStyle = "#eca740"; ctx.fillRect(0, 222, 960, 8);

    // The goal line runs through the blue paint. The near circle falls away below the camera.
    band(ctx, 0, 230, 960, 310, ["#9ec9df", "#dff3f8", "#afcfe0"]);
    shape("#ffffff36", [[73, 230], [226, 230], [446, 540], [102, 540]]);
    shape("#ffffff2a", [[751, 230], [863, 230], [960, 540], [620, 540]]);
    for (let i = 0; i < 56; i++) {
      const x = i * 173 % 1040 - 80, y = 240 + i * 97 % 295;
      line(i % 3 ? "#f7ffff57" : "#719db52e", 2, [[x, y], [x + 24 + i % 9 * 9, y - 4 - i % 12]]);
    }
    ctx.strokeStyle = "#c4676a"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(65, 497, 306, 148, -0.08, Math.PI, Math.PI * 2); ctx.stroke();
    line("#bd666b", 6, [[0, 326], [960, 364]]);
    ctx.beginPath(); ctx.ellipse(743, 355, 201, 60, 0.04, 0, Math.PI);
    ctx.fillStyle = "#72b9dd"; ctx.fill(); ctx.strokeStyle = "#c96365"; ctx.lineWidth = 5; ctx.stroke();

    // A shallow net with a dark return, white mesh and a vermilion front frame.
    shape("#547b91", [[612, 353], [633, 226], [858, 226], [914, 268], [926, 341], [880, 364]]);
    shape("#799cac", [[628, 239], [853, 239], [881, 347], [614, 341]]);
    for (let i = 0; i <= 13; i++) {
      const t = i / 13;
      line("#e6f4f9ad", 2.5, [[630 + t * 223, 237], [613 + t * 268, 347]]);
    }
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      line("#d9f2ffb0", 2, [[630 - 17 * t, 237 + t * 107], [853 + 28 * t, 237 + t * 110]]);
    }
    line("#9c2931", 13, [[608, 353], [620, 228], [631, 216], [853, 216], [865, 227], [883, 364]]);
    line("#f33933", 9, [[608, 350], [620, 225], [631, 214], [853, 214], [865, 225], [883, 361]]);
    line("#ffc0a0", 3, [[624, 226], [633, 217], [851, 217]]);
    line("#b72f36", 7, [[883, 362], [926, 341], [914, 268], [864, 224]]);

    // The keeper drops into a butterfly, with the catcher out to the puck side.
    oval(748, 374, 145, 20, "#34597365");
    line(ink, 12, [[808, 304], [836, 385], [771, 382]]);
    shape(blue, [[687, 279], [712, 257], [766, 259], [806, 283], [793, 337], [694, 333]]);
    shape(white, [[704, 275], [764, 272], [787, 288], [775, 319], [704, 317]]);
    line(blue, 22, [[704, 289], [676, 304], [648, 287]]);
    line(white, 13, [[703, 286], [676, 298], [652, 283]]);
    shape(ink, [[628, 268], [647, 265], [666, 287], [652, 308], [630, 301], [620, 285]]);
    shape(white, [[629, 271], [646, 272], [660, 286], [649, 300], [630, 293]]);
    line(white, 24, [[783, 286], [809, 309]]);
    line(blue, 12, [[799, 296], [816, 318]]);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(741, 330); ctx.scale(side, 1);
      shape(ink, [[3, -13], [40, -10], [58, 11], [108, 32], [105, 50], [26, 43], [4, 21]]);
      shape(white, [[10, -8], [36, -5], [50, 15], [100, 34], [99, 44], [30, 37], [12, 18]]);
      line(blue, 7, [[30, 1], [43, 22], [84, 37]]);
      ctx.restore();
    }
    circle(ctx, 733, 253, 25, ink); circle(ctx, 733, 249, 22, white);
    shape(blue, [[713, 246], [748, 243], [751, 257], [728, 265], [714, 260]]);
    line("#d3e9f7", 3, [[718, 250], [745, 249], [743, 258], [722, 260]]);

    // A low skating stride, mirrored for the defender. The hands follow the shaft to the blade.
    const skater = (x, y, scale, home) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(home ? scale : -scale, scale);
      const shirt = home ? orange : white, trim = home ? ink : blue;
      oval(-13, 1, 117, 11, "#345c7761");
      line("#f5fdffbf", 3, [[-112, -4], [-150, -12], [-186, -27]]);
      line("#f5fdff9e", 3, [[-103, 0], [-149, -4]]);
      line(trim, 24, [[-7, -67], [-47, -42], [-91, -16]]);
      line(shirt, 18, [[-61, -33], [-84, -19]]);
      line(trim, 9, [[-72, -28], [-84, -21]]);
      line(ink, 14, [[-100, -13], [-81, -9]]);
      line("#e2edf4", 3, [[-108, -6], [-77, -3]]);
      line(trim, 29, [[-7, -65], [38, -47], [32, -11]]);
      line(shirt, 20, [[37, -39], [32, -17]]);
      line(trim, 8, [[34, -26], [32, -18]]);
      line(ink, 15, [[30, -9], [51, -9]]);
      line("#eef8ff", 3, [[25, 0], [56, 0]]);
      shape(trim, [[-36, -80], [14, -83], [37, -59], [23, -44], [-6, -53], [-34, -57]]);
      shape(shirt, [[-35, -82], [-24, -118], [10, -141], [41, -135], [50, -111], [16, -80], [11, -65], [-34, -71]]);
      shape(home ? "#c74412" : "#b6d3ed", [[-35, -82], [-24, -118], [7, -136], [-7, -105], [1, -78]]);
      line(trim, 8, [[-32, -79], [10, -71]]);
      line(trim, 7, [[44, -111], [137, -3], [167, -5]]);
      line(ink, 5, [[46, -110], [138, -3], [169, -5]]);
      line(ink, 10, [[137, -3], [169, -5]]);
      line(shirt, 20, [[31, -124], [62, -106], [71, -80]]);
      line(trim, 10, [[62, -100], [68, -88]]);
      circle(ctx, 72, -80, 11, trim);
      line(shirt, 22, [[-5, -117], [8, -88], [48, -104]]);
      line(trim, 9, [[23, -93], [34, -98]]);
      circle(ctx, 50, -105, 11, trim);
      circle(ctx, 30, -145, 18, "#b47b55");
      shape(trim, [[11, -147], [14, -162], [26, -168], [44, -164], [51, -153], [49, -145], [25, -145], [21, -137], [12, -139]]);
      line(home ? "#637482" : "#8ebbea", 3, [[18, -158], [27, -163], [39, -160]]);
      line(ink, 4, [[34, -145], [51, -145]]);
      ctx.restore();
    };
    skater(507, 342, 0.77, false);
    skater(273, 458, 1.35, true);
    oval(522, 456, 19, 6, "#30516a72");
    oval(521, 450, 15, 6, ink);
    line("#6a8799", 2, [[511, 447], [526, 447]]);
    for (let i = 0; i < 17; i++) circle(ctx, 123 + i * 47 % 85, 416 + i * 31 % 36, 1 + i % 3, "#f8ffffb0");

    // One continuous score strip, with separate colour fields for the two sides.
    ctx.fillStyle = "#07111f"; ctx.fillRect(0, 0, 960, 108);
    ctx.fillStyle = orange; ctx.fillRect(0, 0, 229, 100);
    ctx.fillStyle = blue; ctx.fillRect(348, 0, 185, 100);
    ctx.fillStyle = "#27425c"; ctx.fillRect(618, 12, 4, 77);
    ctx.fillStyle = "#55768c"; ctx.fillRect(0, 102, 960, 3);
    const score = (text, x, width, size, colour) => {
      ctx.fillStyle = colour; ctx.font = `900 ${size}px Arial, Helvetica, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(text, x, 54, width);
    };
    score("HODL", 114, 207, 77, "#111b25");
    score("21", 288, 100, 85, white);
    score("FIAT", 440, 165, 77, white);
    score("0", 575, 65, 85, white);
    score("3RD", 686, 109, 54, "#a9cce0");
    score("00:21", 849, 196, 77, "#ffda81");
    return canvas;
  };

  // A screen print of the last puck on an outdoor rink. The goal is deliberately empty.
  const rinkPrint = () => {
    const canvas = canvasOf(900, 600), ctx = canvas.getContext("2d");
    band(ctx, 0, 0, 900, 350, ["#122b3b", "#224c60", "#698f9b", "#e2a877"]);
    pool(ctx, 608, 207, 290, 177, "#eaa46971");
    circle(ctx, 618, 192, 70, "#ffda95");
    for (let i = 0; i < 66; i++) {
      const x = i * 277 % 900, y = 16 + i * 79 % 149;
      circle(ctx, x, y, 0.8 + i % 3 * 0.4, "#d4e5dc91");
    }
    patch(ctx, "#5f7e8c", [[0, 242], [99, 161], [156, 199], [251, 114], [331, 188], [389, 151], [520, 254], [566, 226], [651, 265], [753, 178], [900, 255], [900, 340], [0, 340]]);
    patch(ctx, "#bdcfc9", [[156, 199], [251, 114], [330, 187], [264, 151], [274, 173], [241, 149], [213, 180], [223, 154]]);
    patch(ctx, "#b1c1bc", [[341, 192], [389, 151], [445, 199], [398, 178], [383, 184], [386, 172]]);
    patch(ctx, "#375969", [[0, 181], [152, 245], [232, 223], [341, 280], [451, 237], [568, 286], [695, 255], [781, 205], [900, 241], [900, 340], [0, 340]]);
    for (let i = 0; i < 120; i++) {
      const x = i * 7.7, y = 302 + 8 * Math.sin(i * 0.14), a = 18 + i * 43 % 48 + Math.abs(x - 450) * 0.09;
      patch(ctx, i % 3 ? "#213e4a" : "#284956", [[x, y - a], [x - a * 0.16, y - a * 0.46], [x - a * 0.08, y - a * 0.5], [x - a * 0.29, y], [x + a * 0.29, y], [x + a * 0.08, y - a * 0.5], [x + a * 0.16, y - a * 0.46]]);
    }
    band(ctx, 0, 300, 900, 300, ["#aec3bd", "#7d9eaa", "#456d80"]);
    patch(ctx, "#f0ce983e", [[573, 300], [664, 300], [798, 600], [440, 600]]);
    for (let i = 0; i < 96; i++) {
      const x = i * 239 % 950 - 50, y = 306 + i * 97 % 295;
      stroke(ctx, i % 3 ? "#e8efe62d" : "#2d586735", 1 + i % 2, [[x, y], [x + 30 + i * 31 % 105, y - 3 - i % 13]]);
    }
    stroke(ctx, "#b9cdc9", 9, [[0, 315], [234, 293], [706, 293], [900, 314]]);
    stroke(ctx, "#243f4b", 4, [[0, 309], [234, 287], [706, 287], [900, 308]]);
    for (const x of [96, 812]) {
      stroke(ctx, "#182f39", 7, [[x, 295], [x, 127]]);
      stroke(ctx, "#182f39", 9, [[x - 24, 127], [x + 24, 127]]);
      pool(ctx, x, 125, 97, 90, "#ffe2a75f");
      for (let j = -1; j <= 1; j++) circle(ctx, x + j * 17, 125, 6, "#fff1c5");
    }
    ctx.save(); ctx.translate(462, 368); ctx.scale(1, 0.28);
    ctx.strokeStyle = "#ad6347"; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 177, 0, Math.PI); ctx.stroke();
    ctx.restore();
    patch(ctx, "#19384658", [[317, 362], [566, 362], [688, 433], [443, 419]]);
    patch(ctx, "#263d483c", [[339, 278], [557, 278], [606, 355], [309, 355]]);
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      stroke(ctx, "#d2d8c7ad", 2.2, [[339 + u * 218, 278], [309 + u * 297, 355]]);
    }
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      stroke(ctx, "#e0e3d1a6", 2, [[339 - u * 30, 278 + u * 77], [557 + u * 49, 278 + u * 77]]);
    }
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    stroke(ctx, "#733928", 13, [[304, 365], [304, 265], [316, 252], [570, 252], [583, 265], [583, 365]]);
    stroke(ctx, "#ed793b", 8, [[304, 363], [304, 263], [316, 250], [570, 250], [583, 263], [583, 363]]);
    stroke(ctx, "#ffd393", 2.5, [[307, 263], [317, 253], [569, 253]]);
    for (const x of [304, 583]) stroke(ctx, "#c35f37", 5, [[x, 365], [x + 23, 355]]);
    ctx.fillStyle = "#1e3543"; ctx.beginPath(); ctx.ellipse(291, 505, 83, 14, -0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#101d25"; ctx.fillRect(204, 472, 119, 24);
    ctx.beginPath(); ctx.ellipse(263.5, 496, 59.5, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#344c57"; ctx.beginPath(); ctx.ellipse(263.5, 472, 59.5, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#a8b6af"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(263.5, 472, 55, 11, 0, Math.PI, Math.PI * 1.88); ctx.stroke();
    for (let i = 0; i < 600; i += 3) { ctx.fillStyle = "#0e1e270b"; ctx.fillRect(0, i, 900, 1); }
    return canvas;
  };

  // ---- the bed's own look ----
  // The headboard, `w` by `h` metres: a dark frame, a strip of warm light inside its top and sides, and eight tall channels.
  const HEAD = { w: 1.84, y0: 0.2, y1: 1.46, frame: 0.065, glow: 0.08 };
  const headPaint = () => {
    const px = 220, w = HEAD.w, h = HEAD.y1 - HEAD.y0, canvas = canvasOf(Math.round(w * px), Math.round(h * px)), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, f = HEAD.frame * px, g = f + HEAD.glow * px;
    ctx.fillStyle = "#1d1f21";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#c9a673";
    ctx.fillRect(f, f, W - f * 2, H - f);
    // The strip itself runs along the frame; its light fades across the band and down over the padding.
    const fade = (x0, y0, x1, y1, from, to, x, y, w, h) => {
      const shade = ctx.createLinearGradient(x0, y0, x1, y1);
      shade.addColorStop(0, from); shade.addColorStop(1, to);
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
    };
    fade(0, f, 0, g, "#fff6de", "#e2bd84", f, f, W - f * 2, g - f);
    fade(f, 0, g, 0, "#fff6de", "#e2bd84", f, g, g - f, H - g);
    fade(W - f, 0, W - g, 0, "#fff6de", "#e2bd84", W - g, g, g - f, H - g);
    const n = 8, step = (W - g * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = g + i * step;
      const fabric = ctx.createLinearGradient(x, 0, x + step, 0);
      for (const [t, c] of [[0, "#302b27"], [0.12, "#5a5148"], [0.36, "#74685b"], [0.65, "#675d53"], [0.91, "#4c443c"], [1, "#2b2622"]]) fabric.addColorStop(t, c);
      ctx.fillStyle = fabric; ctx.fillRect(x, g, step, H - g);
      ctx.fillStyle = "#d0ba9215";
      for (let j = g + 3; j < H; j += 4) ctx.fillRect(x + 3, j, step - 6, 0.7);
      ctx.fillStyle = "#24211d";
      ctx.fillRect(x + step - 1, g, 2, H - g);
    }
    fade(0, g, 0, g + 0.32 * px, "#e8c48f8c", "#e8c48f00", g, g, W - g * 2, 0.32 * px);
    fade(g, 0, g + 0.2 * px, 0, "#e8c48f70", "#e8c48f00", g, g, 0.2 * px, H - g);
    fade(W - g, 0, W - g - 0.2 * px, 0, "#e8c48f70", "#e8c48f00", W - g - 0.2 * px, g, 0.2 * px, H - g);
    fade(0, H - 0.24 * px, 0, H, "#241b1500", "#241b1577", g, H - 0.24 * px, W - 2 * g, 0.24 * px);
    ctx.fillStyle = "#fff7dc";
    ctx.fillRect(f, f, W - 2 * f, 3); ctx.fillRect(f, f, 3, H - f); ctx.fillRect(W - f - 3, f, 3, H - f);
    ctx.fillStyle = "#17130f";
    ctx.fillRect(g - 1, g - 1, W - g * 2 + 2, 2);
    return canvas;
  };

  // The padding bows out of its recess. Local +z faces the room after the half turn.
  // The narrow light band and the fabric share one picture but have different brightness.
  const headGeometry = () => {
    const { w, y0, y1, frame, glow } = HEAD;
    const half = w / 2 - frame, pad = half - glow, top = y1 - frame, crown = top - glow;
    const step = 2 * pad / 8, panels = [], depths = [];
    const panel = (x, y, width, height, a, b, c, d, light) => {
      panels.push([x, y, width, height]); depths.push([a, b, c, d, light]);
    };
    const recess = -0.032;
    panel(-half - 0.008, crown, half * 2 + 0.016, glow + 0.008, recess, recess, recess, recess, 0.78);
    for (const x of [-half - 0.008, pad]) panel(x, y0, glow + 0.008, crown - y0, recess, recess, recess, recess, 0.75);
    const arcs = [[0, -0.032], [0.09, -0.014], [0.23, -0.005], [0.5, 0], [0.77, -0.005], [0.91, -0.014], [1, -0.032]];
    for (let i = 0; i < 8; i++) for (let j = 0; j < arcs.length - 1; j++) {
      const [u, a] = arcs[j], [v, b] = arcs[j + 1], x = -pad + (i + u) * step, sw = (v - u) * step;
      panel(x, y0, sw, crown - y0 - 0.06, a, b, b, a, 0.31);
      panel(x, crown - 0.06, sw, 0.04, a, b, b - 0.009, a - 0.009, 0.39);
      panel(x, crown - 0.02, sw, 0.02, a - 0.009, b - 0.009, recess, recess, 0.46);
    }
    const geo = pictured(headPaint(), [-w / 2, y0, w, y1 - y0], 0, 0.4, panels);
    depths.forEach((ds, i) => {
      for (let j = 0; j < 4; j++) geo.verts[12 * i + 3 * j + 2] = ds[j];
      geo.faces[i].emissive = ds[4];
    });
    geo.imageSurface.tessellated = true;
    return geo;
  };

  // A little mesh writer for the upholstery. Points are in room coordinates, colours in canvas bytes.
  const clothMesh = () => ({ verts: [], faces: [], lines: [], castShadow: false });
  const clothFace = (geo, points, color, emissive = 0) => {
    const first = geo.verts.length / 3;
    for (const p of points) geo.verts.push(...p);
    geo.faces.push({ i: points.map((_, j) => first + j), color, emissive });
  };

  // Rounded sections in xz, from bottom to top. Each row gives its height, inset and the colour
  // of the band leading up to it. Keeping the corner centres fixed makes the piping follow the roll.
  // A circular section uses twelve distinct points instead of four pairs of coincident corners.
  const roundedPart = (w, d, radius, sections, openBase = false) => {
    const geo = clothMesh(), circular = w === 2 * radius && d === 2 * radius, n = circular ? 12 : 16;
    const rings = sections.map(([y, inset]) => Array.from({ length: n }, (_, i) => {
      const corner = Math.floor(i / 4), a = circular ? i * Math.PI * 2 / n : (corner + i % 4 / 3) * HALF_PI;
      const x = circular ? 0 : (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius);
      const z = circular ? 0 : (corner < 2 ? 1 : -1) * (d / 2 - radius);
      return [x + (radius - inset) * Math.cos(a), y, z + (radius - inset) * Math.sin(a)];
    }));
    const last = rings.length - 1;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      if (!openBase) clothFace(geo, [[0, sections[0][0], 0], rings[0][i], rings[0][k]], sections[0][2], 0.045);
      for (let j = 1; j <= last; j++) {
        const a = rings[j - 1], b = rings[j];
        clothFace(geo, [a[i], b[i], b[k], a[k]], sections[j][2], 0.085);
      }
      clothFace(geo, [[0, sections[last][0], 0], rings[last][k], rings[last][i]], sections[last][2], 0.11);
    }
    return geo;
  };
  const welt = [241, 133, 31], graphite = [39, 44, 50], graphiteEdge = [78, 86, 93];
  const barrel = (r, sections) => roundedPart(2 * r, 2 * r, r, sections);

  // A rolled front edge, a narrow orange welt and a broad, entirely level sitting surface.
  const tailored = (w, d, bottom, top) => roundedPart(w, d, 0.086, [
    [bottom, 0.047, [29, 32, 37]], [bottom + 0.015, 0.019, [37, 42, 48]],
    [bottom + 0.036, 0.006, [48, 54, 61]], [top - 0.066, 0.004, [55, 61, 69]],
    [top - 0.055, 0, welt], [top - 0.034, 0.005, [64, 71, 79]],
    [top - 0.014, 0.017, [75, 82, 90]], [top, 0.04, [67, 74, 82]]
  ]);

  // Sweep one continuous upholstered section around both sides and the foot, including the two mitres.
  const rails = (bed, foot, end) => {
    const geo = clothMesh(), l = bed.x - bed.hw, r = bed.x + bed.hw;
    const path = (s, y) => [[l - s, y, end], [l - s, y, foot + 0.02], [l + 0.02, y, foot - s],
      [r - 0.02, y, foot - s], [r + s, y, foot + 0.02], [r + s, y, end]];
    const section = [
      [-0.012, 0.024, [25, 25, 28]], [0.048, 0.024, [36, 34, 35]], [0.062, 0.038, [47, 44, 45]],
      [0.066, 0.053, [52, 49, 50]], [0.066, 0.163, [92, 78, 65]], [0.067, 0.171, [51, 47, 47]],
      [0.064, 0.193, [64, 57, 54]], [0.052, 0.208, [73, 64, 59]], [0.036, 0.213, [60, 53, 51]],
      [-0.012, 0.213, [34, 32, 33]], [-0.012, 0.024, [25, 25, 28]]
    ];
    for (let i = 0; i < section.length - 1; i++) {
      const [s, y, color] = section[i], [t, h] = section[i + 1], a = path(s, y), b = path(t, h);
      for (let j = 0; j < a.length - 1; j++) clothFace(geo, [a[j], b[j], b[j + 1], a[j + 1]], color, 0.045);
    }
    return geo;
  };

  // Soft rectangular cushions with a broad crown and a pinched, piped seam.
  const cushion = (w, d, bottom, top, cover, warm = 0) => {
    const geo = clothMesh(), n = 24, h = top - bottom;
    const base = Array.isArray(cover) ? cover : cover ? [143, 174, 43] : [236, 229, 213];
    const rings = [[0.81, 0, 0.61], [0.95, 0.12, 0.73], [0.994, 0.38, 0.79], [1, 0.46, 1.04], [0.982, 0.53, 0.84], [0.945, 0.74, 0.92], [0.82, 0.94, 0.99], [0.55, 1, 1]];
    const shape = v => Math.sign(v) * Math.pow(Math.abs(v), 0.36);
    const row = (radius, level) => Array.from({ length: n }, (_, i) => {
      const a = i * Math.PI * 2 / n, x = shape(Math.cos(a)), z = shape(Math.sin(a));
      const pinch = 1 - 0.022 * Math.pow(Math.sin(a * 2), 2) * (1 - level);
      return [x * w * radius * pinch / 2, bottom + h * level, z * d * radius * pinch / 2];
    });
    const tint = (k, i) => base.map((v, j) => Math.min(255, Math.round(v * k + warm * [22, 11, 1][j] * (0.6 + 0.4 * Math.sin(i * Math.PI * 2 / n)))));
    const rows = rings.map(([r, y]) => row(r, y));
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, a = rows[j], b = rows[j + 1];
      clothFace(geo, [a[i], b[i], b[k], a[k]], tint(rings[j][2], i), 0.075 + warm * 0.17);
    }
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, a = rows[0], b = rows[rows.length - 1];
      clothFace(geo, [[0, bottom, 0], a[i], a[k]], tint(0.6, i));
      clothFace(geo, [[0, top, 0], b[k], b[i]], tint(1, i), 0.11 + warm * 0.21);
    }
    return geo;
  };
  // The cover seen from above in the mattress's frame, x across it and y toward its foot: where it lies, and how far
  // toward the wall the charcoal blanket on its open side reaches at `y` (nothing above its hem).
  const COVER = { x: -0.745, w: 1.49, y: -1.527, h: 2.782 };
  const blanketTo = (y) => y < 0.08 ? -1 : -0.02 + 0.13 * Math.sin(y * 5.2) + 0.12 * y;
  const coverPaint = () => {
    const px = 256, canvas = canvasOf(Math.round(COVER.w * px), Math.round(COVER.h * px)), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, col = (x) => (x - COVER.x) * px, row = (y) => H - (y - COVER.y) * px;
    ctx.fillStyle = "#bdb08f";
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round";
    // Palm fronds: a rib, and leaves off both its sides that shorten toward the tip.
    const frond = (x, y, angle, length, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(length * 0.5, -length * 0.08, length, 0); ctx.stroke();
      for (let i = 0; i < 13; i++) {
        const t = 0.1 + i * 0.07, leaf = length * 0.5 * (1.05 - t);
        ctx.lineWidth = 5.4 - t * 2.6;
        for (const side of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(length * t, -length * 0.05 * Math.sin(t * Math.PI));
          ctx.quadraticCurveTo(length * t + leaf * 0.45, side * leaf * 0.5, length * t + leaf * 0.62, side * leaf); ctx.stroke();
        }
      }
      ctx.restore();
    };
    for (let i = 0; i < 38; i++) frond((i * 0.618 % 1) * W, i / 37 * row(-0.45), i * 2.4, 82 + (i * 29) % 53, i % 3 ? i % 3 === 1 ? "#4a4436" : "#38342b" : "#7d7357");
    // The turned-down hem shows the cover's plain back.
    ctx.fillStyle = "#e0d8c4";
    ctx.fillRect(0, row(-0.34), W, H);
    ctx.fillStyle = "#a69c84";
    ctx.fillRect(0, row(-0.34) - 2, W, 3);
    band(ctx, 0, row(-0.34), W, 18, ["#9b876c85", "#fff5de46", "#fff5de00"]);
    pool(ctx, W / 2, H, W * 0.81, 0.76 * px, "#ffbd655c");
    for (const x of [-0.35, 0.35]) pool(ctx, col(x), row(-0.82), 0.43 * px, 0.5 * px, "#826e515d");
    // The blanket, its pile brushed over it.
    ctx.fillStyle = "#37373a";
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (let y = COVER.y + COVER.h; y >= 0.08; y -= 0.03) ctx.lineTo(col(blanketTo(y)), row(y));
    ctx.lineTo(0, row(0.08)); ctx.fill();
    ctx.save(); ctx.clip();
    for (let i = 0; i < 7; i++) {
      const x = 12 + i * 31;
      const g = ctx.createLinearGradient(x - 12, 0, x + 16, 0);
      g.addColorStop(0, "#16181e00"); g.addColorStop(0.43, "#17182064");
      g.addColorStop(0.67, "#85828137"); g.addColorStop(1, "#85828100");
      ctx.fillStyle = g; ctx.fillRect(x - 12, 0, 28, row(0.08));
    }
    ctx.lineWidth = 2;
    for (let i = 0; i < 420; i++) {
      const x = (i * 73.7) % (W * 0.75), y = (i * 41.3) % row(0.08);
      ctx.strokeStyle = i % 3 ? "#434347" : "#2b2b2e";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7 - i % 5, y + 5); ctx.stroke();
    }
    ctx.lineWidth = 3; ctx.strokeStyle = "#686566"; ctx.beginPath();
    for (let y = COVER.y + COVER.h; y >= 0.08; y -= 0.02) ctx.lineTo(col(blanketTo(y)) - 4, row(y));
    ctx.stroke(); ctx.restore();
    return canvas;
  };
  // Its rumples, low where someone lies and fuller by the wall and over the foot.
  const coverHeight = (x, y) => {
    const wave = 0.5 + 0.28 * Math.sin(x * 9 + y * 5) + 0.22 * Math.sin(y * 13 - x * 6 + 1);
    const full = 0.014 + 0.052 * Math.min(1, Math.max(0, (Math.abs(x - 0.02) - 0.22) * 3)) * (x > 0 ? 1.35 : 0.8);
    return 0.258 + wave * full + (x < blanketTo(y) ? 0.014 : 0) + (y < -0.34 ? 0.016 : 0);
  };
  const coverGeometry = (canvas) => {
    const geo = { verts: [], faces: [], lines: [], castShadow: false }, nx = 20, ny = 34;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = COVER.x + COVER.w * i / nx, y = COVER.y + COVER.h * j / ny;
      // The plain return lies flat under the pillows and runs into the recesses between pads.
      const t = Math.min(1, Math.max(0, (-y - 0.5) / 0.12));
      const level = coverHeight(x, y) * (1 - t) + 0.264 * t;
      geo.verts.push(x, y, i === 0 || i === nx || j === ny ? 0.257 : level);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      geo.faces.push({ i: [a, a + 1, a + nx + 2, a + nx + 1], color: [255, 255, 255], emissive: 0.1 });
    }
    geo.imageSurface = { canvas, version: 1, rect: [COVER.x, COVER.y, COVER.w, COVER.h], background: null, tessellated: true, smooth: true };
    return geo;
  };

  // The throw rolls over the upholstered rail, then hangs in irregular folds on its outside.
  const blanketDrop = (x, toe, end) => {
    const geo = clothMesh(), n = 26;
    const seam = i => {
      const t = i / n, z = toe + (end - toe) * t;
      const fold = 0.005 * Math.sin(t * 33) + 0.004 * Math.sin(t * 51);
      const hem = 0.088 + 0.015 * Math.cos(t * 16) + 0.008 * Math.sin(t * 37);
      return [[x, 0.257, z], [x - 0.043, 0.249 + fold * 0.3, z], [x - 0.067 - fold * 0.4, 0.225, z],
        [x - 0.074 - fold, 0.186, z], [x - 0.078 - fold, hem + 0.014, z], [x - 0.076 - fold, hem, z]];
    };
    for (let i = 0; i < n; i++) {
      const a = seam(i), b = seam(i + 1);
      for (let j = 0; j < a.length - 1; j++) {
        const k = Math.round([57, 53, 48, 47, 63][j] + 5 * Math.sin(i * 1.9));
        clothFace(geo, [a[j], a[j + 1], b[j + 1], b[j]], [k, k, k + 5], 0.08);
      }
    }
    for (const i of [0, n]) {
      const a = seam(i), z = a[0][2], b = [x - 0.053, 0.209, z];
      const close = points => clothFace(geo, i ? points.reverse() : points, [42, 42, 47], 0.08);
      close([a[0], [x, 0.209, z], b, a[1]]);
      close([a[1], b, a[3], a[2]]);
      close([a[3], b, [x - 0.053, a[5][1], z], a[5], a[4]]);
    }
    return geo;
  };

  const fit = (room) => {
    const id = room.index + (room.basement ? 11 : 0);
    if (FIT.room !== null) {
      if (FIT.room !== id) throw new Error("The bedroom is fitted to one room per page");
      return;
    }
    FIT.room = id;
    FIT.width = room.width;
    FIT.depth = room.depth;
    FIT.corridor = room.corridorWidth ?? room.width - 1.3;
    FIT.height = room.height ?? HEIGHT;
    FIT.window = room.window !== false;
  };

  // The scene turns the mattress half a turn, so its pillow points at the window (+z).
  const bedBox = () => {
    const M = BL.headquartersModels.MATTRESS;
    const x = FIT.width / 2 - M.wallInset - M.width / 2, z = FIT.depth / 2 - M.wallInset - M.depth / 2;
    return { x, z, hw: M.width / 2, hd: M.depth / 2 };
  };

  const build = BL.models.cachedSteps(function* (slice = null) {
    const side = FIT.width / 2 - INSET, back = FIT.depth / 2 - INSET, front = back - 0.005;
    const height = FIT.height, edge = side - 0.04, bed = bedBox();
    const still = [], small = [], canvases = [];
    const block = (w, h, d, x, y, z, color, bevel = 0) => {
      const opts = { w, h, d, color, offset: { x, y, z } };
      return bevel ? bevelBox({ ...opts, bevel }) : box(opts);
    };
    // A strip between two points in a picture's xy plane, and a disc facing out of the picture.
    const strip = (x0, y0, x1, y1, z, h, d, color) => {
      const geo = box({ w: Math.hypot(x1 - x0, y1 - y0), h, d, color });
      return moved(turnedZ(geo, Math.atan2(y1 - y0, x1 - x0)), (x0 + x1) / 2, (y0 + y1) / 2, z);
    };
    const disc = (x, y, z, r, d, color, n = 12, emissive = 0) => {
      const points = Array.from({ length: n }, (_, i) => {
        const a = i * Math.PI * 2 / n;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      return moved(prism(points, d, color, emissive), x, y, z);
    };
    const rim = (x, y, z, r, thickness, color, n = 16) =>
      moved(turnedX(torus(r, thickness, color, 0, n, 6), HALF_PI), x, y, z);
    // The two side walls' furnishings are built facing +z, then stood against their wall. Local +z points
    // into the room; local +x points toward the door on the right wall and the window on the bed's wall.
    const right = (parts, z) => moved(turnedY(merge(...parts), HALF_PI), -edge, 0, z);
    const left = (parts, z) => moved(turnedY(merge(...parts), -HALF_PI), edge, 0, z);

    // Four full-height square steel posts. Each overlaps both panels by 20 mm and projects 160 mm
    // into the room. The front pair stops short of the wardrobe carcass and stays outside the doorway.
    const postSize = 0.18, postOffset = 0.07;
    for (const sign of [-1, 1]) {
      const x = sign * (side - postOffset);
      for (const z of [-front + postOffset, back - postOffset]) {
        still.push(
          block(postSize, height, postSize, x, height / 2, z, BLACK),
          block(0.008, height - 0.16, 0.013, x - sign * 0.092, height / 2, z, ORANGE)
        );
      }
    }
    yield* pause(slice);

    // Full-depth carcass, floor-length stiles and a flat smoked-walnut cap. The cap is left clear.
    const foot = bed.z - bed.hd, face = FIT.depth / 2 - HEADBOARD, bedW = bed.hw * 2;
    const end = face + 0.044, rear = back + 0.018, cap = HEAD.y1 - HEAD.frame;
    const full = (w, y0, y1, x, z0, z1, color) => block(w, y1 - y0, z1 - z0, x, (y0 + y1) / 2, (z0 + z1) / 2, color);
    still.push(
      full(HEAD.w - 2 * HEAD.frame + 0.028, 0, cap + 0.014, bed.x, face + 0.052, rear + 0.012, "#211e1e"),
      full(HEAD.w, cap, HEAD.y1, bed.x, face, rear, "#282425"),
      full(HEAD.w - 2 * HEAD.frame + 0.018, 0, 0.225, bed.x, face + 0.006, face + 0.078, "#302c2d"),
      full(bedW - 0.04, 0.017, 0.155, bed.x, bed.z + bed.hd - 0.023, face + 0.066, LEATHER),
      rails(bed, foot, face + 0.066)
    );
    for (const s of [-1, 1]) {
      const x = bed.x + s * (HEAD.w - HEAD.frame) / 2;
      still.push(full(HEAD.frame, 0, cap + 0.019, x, face + 0.008, rear - 0.006, "#302b2a"));
    }
    canvases.push({ geometry: headGeometry(), at: { x: bed.x, y: 0, z: face }, yaw: Math.PI });
    // The ledge's grain and the reflected strip are paint on its horizontal surface.
    const ledge = canvasOf(512, 60), lc = ledge.getContext("2d");
    band(lc, 0, 0, 512, 60, ["#97623b", "#725039", "#492f24", "#38261f"]);
    for (let i = 0; i < 24; i++) {
      lc.fillStyle = i % 3 ? "#2c191422" : "#ffd59419";
      lc.fillRect(i * 113 % 190, i * 17 % 60, 220 + i * 41 % 190, 1);
    }
    pool(lc, 259, 6, 249, 49, "#ffd58942");
    canvases.push({ geometry: pictured(ledge, [-HEAD.w / 2 + 0.017, -0.185, HEAD.w - 0.034, 0.17], 0, 0.27),
      at: { x: bed.x, y: HEAD.y1 + 0.006, z: face }, rotation: { x: -HALF_PI, y: 0, z: 0 } });
    yield* pause(slice);

    // One unbroken sheet and cover, from the foot rail into the padding. Only the dark throw
    // hangs over the rail; the cream return tucks inside it. The sheet's surface stays at 0.252.
    const cover = coverPaint(), toe = bed.z - COVER.y - COVER.h, throwEnd = bed.z - 0.08;
    const open = bed.x + COVER.x, far = open + COVER.w;
    const tuck = (x, z0, z1, color) => full(0.018, 0.201, 0.257, x, z0, z1, color);
    still.push(
      full(bedW + 0.014, 0.042, 0.252, bed.x, foot - 0.005, end, "#ddd5c3"),
      tuck(open + 0.009, throwEnd, end, "#d5c9ae"),
      tuck(open + 0.009, toe, throwEnd, "#37373a"),
      tuck(far - 0.009, toe, end, "#d5c9ae"),
      blanketDrop(open, toe, throwEnd)
    );
    canvases.push({ geometry: coverGeometry(cover), at: { x: bed.x, y: 0, z: bed.z }, rotation: { x: -HALF_PI, y: 0, z: 0 } });
    const drop = pictured(cover, [COVER.x, 0.257 - COVER.h, COVER.w, COVER.h], 0, 0.1, [[COVER.x, 0.201, COVER.w, 0.056]]);
    drop.faces[0].i.reverse();
    canvases.push({ geometry: drop, at: { x: bed.x, y: 0, z: toe } });
    yield* pause(slice);

    // The front pair covers the HQ pillow. The lower ivory pair nestles against the padded face.
    // Their crowns are at 0.360 and 0.342; the small loose cushion still tops out at 0.400.
    const pillowZ = bed.z - BL.headquartersModels.MATTRESS.pillowZ;
    for (const s of [-1, 1]) {
      still.push(
        block(0.47, 0.102, 0.52, bed.x + s * 0.235, 0.3, pillowZ, s < 0 ? "#789021" : "#d7cebd"),
        moved(cushion(0.76, 0.726, 0.248, 0.36, s < 0, 0.23), bed.x + s * 0.335, 0, pillowZ),
        moved(cushion(0.694, 0.44, 0.25, 0.342, false, 0.95), bed.x + s * 0.349, 0, end - 0.22)
      );
    }
    still.push(moved(turnedY(cushion(0.4, 0.27, 0.29, 0.4, true), 0.9), bed.x + 0.52, 0, bed.z - 0.18));
    yield* pause(slice);

    // A low, three-panel charcoal leather bench on two black steel sleds.
    // Dressing only: no seat or solid. Its open-side edge is x = 1.75, outside the sleep route.
    const benchX = bed.x + 0.025, benchZ = 1.025, benchW = 1.30, benchD = 0.45;
    for (const sign of [-1, 1]) {
      const x = benchX + sign * 0.55;
      still.push(
        block(0.047, 0.039, 0.386, x, 0.0295, benchZ, BLACK),
        block(0.047, 0.281, 0.047, x, 0.173, benchZ - 0.169, BLACK),
        block(0.047, 0.281, 0.047, x, 0.173, benchZ + 0.169, BLACK)
      );
    }
    still.push(
      block(1.278, 0.06, 0.424, benchX, 0.323, benchZ, BLACK, 0.012),
      block(1.284, 0.012, 0.432, benchX, 0.344, benchZ, ORANGE)
    );
    for (let i = 0; i < 3; i++) {
      const x = benchX + (i - 1) * (benchW / 3);
      still.push(block(benchW / 3 - 0.006, 0.1, benchD, x, 0.4, benchZ, CLOTH, 0.024));
    }

    // The folded throw now lies across the bench and falls down its door-facing edge.
    // Its width is still the robe's sash width. Nothing extends back onto the foot rail or sheet.
    const throwX = bed.x + 0.08;
    still.push(
      block(SASH, 0.04, 0.45, throwX, 0.469, 0.996, ORANGE, 0.01),
      block(SASH, 0.313, 0.04, throwX, 0.315, 0.782, ORANGE, 0.012),
      block(SASH, 0.044, 0.028, throwX, 0.174, 0.762, AMBER, 0.008),
      block(SASH - 0.022, 0.009, 0.008, throwX, 0.197, 0.746, "#ffb852")
    );
    for (let i = 0; i < 8; i++) {
      still.push(block(0.014, 0.027, 0.012, throwX - 0.13 + i * 0.037, 0.142, 0.76, ORANGE));
    }
    yield* pause(slice);

    // A framed outdoor-rink print on a narrow field of smoked-walnut slats.
    // The projecting surround ends well before the portrait hinge.
    const artZ = -0.48, artY = 2.065, art = [];
    art.push(block(2.22, 1.94, 0.048, 0, artY, 0.002, BLACK));
    for (let i = 0; i < 17; i++) {
      const x = (i - 8) * 0.128;
      art.push(block(0.108, 1.9, 0.043, x, artY, 0.044, i % 3 ? WALNUT : WALNUT_LT));
    }
    art.push(
      block(2.044, 1.412, 0.085, 0, artY, 0.096, BLACK, 0.018),
      block(1.972, 1.34, 0.021, 0, artY, 0.146, "#998263"),
      block(1.944, 1.312, 0.014, 0, artY, 0.162, "#252b2d"),
      block(1.08, 0.063, 0.153, 0, artY + 0.832, 0.12, BLACK, 0.012),
      block(1.018, 0.013, 0.061, 0, artY + 0.796, 0.161, "#ffd496")
    );
    for (const s of [-1, 1]) art.push(block(0.027, 0.149, 0.065, s * 0.415, artY + 0.778, 0.082, STEEL));
    still.push(left(art, artZ));
    canvases.push({ geometry: pictured(rinkPrint(), [-0.948, -0.632, 1.896, 1.264], 0, 0.32),
      at: { x: edge - 0.181, y: artY, z: artZ }, yaw: -HALF_PI });
    yield* pause(slice);

    // A single shallow shelf beside the window, with a silver cup, a souvenir puck and a few books.
    // Shelf coordinates face the room, so its right end is nearest the desk wall.
    const shelf = [], shelfX = -2.16, shelfY = 1.48;
    const shelfPart = (w, h, d, x, y, z, color, bevel = 0) => shelf.push(block(w, h, d, x, shelfY + y, z, color, bevel));
    shelfPart(1.88, 0.09, 0.32, 0, 0, 0.155, WALNUT, 0.015);
    shelfPart(1.83, 0.023, 0.017, 0, -0.003, 0.321, WALNUT_LT);
    shelfPart(1.76, 0.011, 0.01, 0, -0.023, 0.333, ORANGE);
    for (const s of [-1, 1]) {
      shelfPart(0.052, 0.31, 0.046, s * 0.7, -0.159, 0.043, STEEL);
      shelfPart(0.052, 0.045, 0.25, s * 0.7, -0.063, 0.151, STEEL);
      shelf.push(moved(turnedX(block(0.039, 0.032, 0.302, 0, 0, 0, EDGE), -0.7), s * 0.7, shelfY - 0.166, 0.152));
    }
    const cupX = 0.04, cupZ = 0.165;
    const cup = (profile, color, segments = 16) => shelf.push(moved(lathe({ profile, color, segments }), cupX, shelfY, cupZ));
    cup([[0, 0.049], [0.156, 0.049], [0.156, 0.105], [0.141, 0.122], [0.141, 0.2], [0.127, 0.214], [0, 0.214]], "#22262a");
    cup([[0.142, 0.125], [0.147, 0.132], [0.147, 0.183], [0.142, 0.19]], "#919da1");
    cup([[0, 0.21], [0.118, 0.21], [0.126, 0.228], [0.109, 0.248], [0.077, 0.255], [0.07, 0.311], [0.088, 0.333], [0.122, 0.355], [0.142, 0.404], [0.149, 0.467], [0.154, 0.508], [0.139, 0.511], [0.131, 0.462], [0.121, 0.413], [0.097, 0.38], [0, 0.356]], "#b8c6c8", 20);
    cup([[0.108, 0.219], [0.129, 0.224], [0.129, 0.235], [0.11, 0.242]], "#e2d4b9");
    cup([[0.15, 0.495], [0.16, 0.501], [0.16, 0.513], [0.145, 0.521]], "#e5e3d8", 20);
    for (const s of [-1, 1]) {
      shelf.push(rim(cupX + s * 0.155, shelfY + 0.424, cupZ, 0.079, 0.013, "#aab9be", 12));
    }
    shelfPart(0.093, 0.037, 0.012, cupX, 0.157, 0.311, "#dbac65");
    for (let i = 0; i < 4; i++) {
      const x = 0.466 + i * 0.083, h = [0.35, 0.407, 0.378, 0.31][i];
      shelfPart(0.077, h, 0.218, x, 0.046 + h / 2, 0.151, ["#34535a", WALNUT_LT, "#9f8055", "#323d47"][i], 0.006);
      shelfPart(0.065, 0.012, 0.009, x, 0.082, 0.264, TAPE);
      shelfPart(0.065, 0.021, 0.009, x, h - 0.009, 0.264, i % 2 ? AMBER : TAPE);
    }
    shelfPart(0.344, 0.045, 0.16, -0.522, 0.067, 0.166, BLACK, 0.009);
    shelfPart(0.202, 0.06, 0.09, -0.522, 0.113, 0.156, EDGE, 0.009);
    shelf.push(disc(-0.522, shelfY + 0.237, 0.167, 0.145, 0.058, BLACK, 20),
      rim(-0.522, shelfY + 0.237, 0.201, 0.122, 0.008, "#a26d40", 20),
      disc(-0.522, shelfY + 0.237, 0.205, 0.087, 0.012, "#29363c", 16));
    shelf.push(strip(-0.569, shelfY + 0.294, -0.494, shelfY + 0.21, 0.217, 0.012, 0.011, TAPE),
      strip(-0.475, shelfY + 0.294, -0.55, shelfY + 0.21, 0.217, 0.012, 0.011, TAPE),
      strip(-0.494, shelfY + 0.21, -0.467, shelfY + 0.21, 0.218, 0.018, 0.012, ORANGE),
      strip(-0.55, shelfY + 0.21, -0.577, shelfY + 0.21, 0.218, 0.018, 0.012, ORANGE));
    still.push(moved(turnedY(merge(...shelf), Math.PI), shelfX, 0, back - 0.017));
    yield* pause(slice);

    // The couch faces the door. Its inset steel sleds leave a shadow line below the walnut rail.
    // The arm rolls define the full width; the upholstered back stops below the shelf brackets.
    const couchX = -1.5, couchZ = 3.76;
    for (const s of [-1, 1]) {
      const x = couchX + s * 1.08;
      still.push(
        block(0.066, 0.038, 0.736, x, 0.025, couchZ, BLACK),
        block(0.054, 0.14, 0.052, x, 0.099, couchZ - 0.31, STEEL),
        block(0.054, 0.14, 0.052, x, 0.099, couchZ + 0.31, STEEL)
      );
    }
    still.push(
      block(2.558, 0.083, 0.785, couchX, 0.177, couchZ, WALNUT),
      block(2.48, 0.014, 0.013, couchX, 0.189, 3.367, WALNUT_LT),
      block(2.34, 0.539, 0.104, couchX, 0.591, 4.168, LEATHER),
      moved(roundedPart(2.66, 0.89, 0.094, [
        [0.202, 0.048, [25, 28, 32]], [0.221, 0.018, [33, 37, 43]],
        [0.251, 0, [44, 49, 55]], [0.364, 0.004, [48, 53, 60]], [0.399, 0.031, [37, 42, 48]]
      ]), couchX, 0, 3.77)
    );
    for (const s of [-1, 1]) {
      still.push(moved(tailored(0.2, 0.89, 0.29, 0.727), couchX + s * 1.25, 0, 3.757));
    }
    yield* pause(slice);

    // Three separate seat pads have 604 mm of flat crown, with a small dark break between them.
    // The softer back pads lean into their backing rather than taking depth from the seats.
    for (let i = -1; i <= 1; i++) {
      const x = couchX + i * 0.764;
      const pad = cushion(0.756, 0.48, -0.105, 0.105, i ? [63, 70, 78] : [66, 73, 80]);
      still.push(
        moved(tailored(0.754, 0.684, 0.382, 0.58), x, 0, 3.642),
        moved(turnedX(pad, -HALF_PI + 0.13), x, 0.724, 4.07)
      );
    }
    yield* pause(slice);

    // A burnt-orange pillow and a quieter lake-grey one settle into the two outside corners.
    for (const s of [-1, 1]) {
      const pillow = cushion(0.366, 0.346, -0.077, 0.077, s < 0 ? [192, 95, 39] : [125, 155, 153]);
      const leaning = turnedZ(turnedX(pillow, -HALF_PI + 0.33), s * 0.16);
      still.push(moved(turnedY(leaning, s * 0.12), couchX + s * 0.925, 0.746, 3.872));
    }
    yield* pause(slice);

    // The desk and its wall share an origin. The keyboard, book and pucks are on the slab, not on the floor.
    const dogArt = dogPaint(), deskZ = FIT.depth * 0.1, desk = [], deskFine = [];
    desk.push(
      block(3.48, 0.16, 0.12, 0, 0.69, 0.07, BLACK),
      block(3.56, 0.105, 0.8, 0, 0.775, 0.405, WALNUT, 0.022),
      block(3.48, 0.012, 0.012, 0, 0.782, 0.809, ORANGE),
      block(1.36, 0.014, 0.54, -0.05, 0.835, 0.45, "#22272b"),
      block(0.83, 0.04, 0.275, -0.05, 0.864, 0.54, BLACK, 0.009)
    );
    for (const sign of [-1, 1]) {
      desk.push(
        block(0.77, 0.255, 0.59, sign * 1.31, 0.588, 0.34, WALNUT_DK, 0.025),
        block(0.69, 0.18, 0.04, sign * 1.31, 0.588, 0.65, WALNUT, 0.012),
        block(0.24, 0.026, 0.033, sign * 1.31, 0.6, 0.681, STEEL)
      );
    }
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 11; i++) {
        if (row === 3 && i >= 3 && i <= 7) continue;
        const color = !row && !i ? ORANGE : (i + row) % 5 ? "#50565b" : "#666b6e";
        deskFine.push(block(0.061, 0.014, 0.048, -0.4 + i * 0.07, 0.891, 0.451 + row * 0.059, color));
      }
    }
    deskFine.push(block(0.34, 0.014, 0.048, -0.05, 0.891, 0.628, "#666b6e"));
    // A closed notebook with a page block, spine, elastic and a pencil.
    const book = merge(
      block(0.41, 0.045, 0.50, 0, 0.855, 0, WALNUT_DK, 0.009),
      block(0.38, 0.024, 0.467, 0.013, 0.859, 0.015, PAPER),
      block(0.414, 0.016, 0.50, 0, 0.88, 0, ROBE, 0.005),
      block(0.024, 0.009, 0.502, 0.132, 0.891, 0, ORANGE),
      block(0.015, 0.012, 0.495, -0.18, 0.89, 0, GREY)
    );
    desk.push(moved(turnedY(book, -0.15), 0.95, 0, 0.445));
    deskFine.push(block(0.018, 0.018, 0.33, 1.275, 0.839, 0.47, ORANGE));
    deskFine.push(block(0.018, 0.018, 0.045, 1.275, 0.839, 0.282, TAPE));
    for (const [x, y, z] of [[-1.33, 0.85, 0.32], [-1.33, 0.894, 0.32], [-1.33, 0.938, 0.32], [-1.075, 0.85, 0.51]]) {
      const puck = disc(0, 0, 0, 0.105, 0.043, BLACK, 16);
      deskFine.push(moved(turnedX(puck, -HALF_PI), x, y, z));
      deskFine.push(moved(lathe({ profile: [[0.106, -0.003], [0.106, 0.003]], segments: 16, color: EDGE }), x, y, z));
    }
    yield* pause(slice);

    // A big widescreen monitor behind the keyboard, over the notebook and under the jersey's frame.
    const monitorW = 1.72, monitorH = 0.66, monitorY = 1.245, monitorZ = 0.28;
    const screenAt = { x: -edge + 0.306, y: monitorY, z: deskZ };
    desk.push(
      block(0.56, 0.018, 0.2, 0, 0.851, 0.281, STEEL, 0.006),
      block(0.11, 0.3, 0.052, 0, 1.005, 0.235, STEEL),
      block(monitorW, monitorH, 0.046, 0, monitorY, monitorZ, BLACK, 0.012),
      block(0.14, 0.005, 0.006, 0, monitorY - monitorH / 2 + 0.014, 0.304, ORANGE)
    );

    // A full tower fills the open bay beneath the desk, clear of the drawers and wall bracket.
    // Its fan rings, vent slots and power button are paint-coloured geometry, not lights.
    const towerX = 0.7;
    desk.push(
      block(0.3, 0.04, 0.56, towerX, 0.03, 0.36, BLACK),
      block(0.34, 0.54, 0.62, towerX, 0.315, 0.36, STEEL, 0.022),
      block(0.29, 0.49, 0.016, towerX, 0.315, 0.673, BLACK),
      block(0.009, 0.46, 0.008, towerX - 0.133, 0.315, 0.684, ORANGE),
      block(0.028, 0.028, 0.009, towerX + 0.105, 0.525, 0.684, GREY)
    );
    for (const y of [0.4, 0.215]) desk.push(disc(towerX, y, 0.682, 0.082, 0.008, EDGE, 16), rim(towerX, y, 0.688, 0.079, 0.007, ORANGE), disc(towerX, y, 0.69, 0.024, 0.01, BLACK, 10));
    for (let i = 0; i < 3; i++) {
      deskFine.push(block(0.16, 0.012, 0.009, towerX - 0.02, 0.505 + i * 0.022, 0.684, EDGE));
    }
    yield* pause(slice);

    // Two taped sticks, blades up and pointing out, so the monitor hides neither. The wall hooks sit behind the shafts.
    const jerseyY = 2.29;
    desk.push(
      block(1.39, 1.39, 0.075, 0, jerseyY, 0.062, BLACK, 0.018),
      block(1.33, 1.33, 0.02, 0, jerseyY, 0.108, "#60686c")
    );
    canvases.push({
      geometry: pictured(jerseyPaint(), [-0.64, -0.64, 1.28, 1.28], 0, 0.14),
      at: { x: -edge + 0.122, y: jerseyY, z: deskZ }, yaw: HALF_PI
    });
    canvases.push({
      geometry: pictured(profilePaint(dogArt), [-0.83, -0.3, 1.66, 0.6], 0, 0.85),
      at: screenAt, yaw: HALF_PI
    });
    for (const sign of [-1, 1]) {
      const x = sign * 0.93, along = (y) => x + sign * (y - 1.09) * 0.18 / 1.84, top = along(2.89);
      desk.push(
        strip(x, 1.09, top, 2.89, 0.17, 0.066, 0.072, BLACK),
        strip(along(1.4) - sign * 0.012, 1.4, along(2.76) - sign * 0.012, 2.76, 0.211, 0.013, 0.012, ORANGE),
        strip(top, 2.885, top + sign * 0.42, 2.94, 0.17, 0.125, 0.079, STEEL)
      );
      for (const y of [1.51, 2.54]) desk.push(block(0.16, 0.04, 0.18, along(y), y, 0.092, EDGE, 0.009));
      for (let i = 0; i < 5; i++) {
        const y = 1.1 + i * 0.048;
        desk.push(strip(along(y), y, along(y + 0.043), y + 0.043, 0.17, 0.08, 0.084, i % 2 ? "#c7c2b8" : TAPE));
      }
      for (let i = 0; i < 5; i++) {
        const u = top + sign * (0.13 + i * 0.056), y = 2.885 + (0.13 + i * 0.056) * 0.131;
        desk.push(strip(u, y - 0.064, u - sign * 0.014, y + 0.064, 0.17, 0.049, 0.087, i % 2 ? TAPE : "#c8c4bb"));
      }
    }
    yield* pause(slice);

    // A pair of skates hangs by its laces from one hook, clear of the stick beside it.
    desk.push(
      block(0.145, 0.17, 0.055, 1.425, 2.65, 0.055, STEEL, 0.015),
      block(0.034, 0.04, 0.22, 1.425, 2.62, 0.176, GREY),
      block(0.034, 0.088, 0.035, 1.425, 2.66, 0.27, GREY)
    );
    for (let i = 0; i < 2; i++) {
      const x = 1.34 + i * 0.205, y = 1.95 - i * 0.33, z = 0.18 + i * 0.115;
      desk.push(
        strip(1.425, 2.67, x - 0.075, y + 0.25, z, 0.012, 0.014, TAPE),
        strip(1.425, 2.67, x + 0.075, y + 0.25, z, 0.012, 0.014, TAPE),
        block(0.215, 0.31, 0.125, x + 0.03, y + 0.12, z, LEATHER, 0.028),
        block(0.38, 0.145, 0.137, x - 0.05, y - 0.015, z, BLACK, 0.035),
        block(0.19, 0.035, 0.135, x + 0.03, y + 0.25, z, ORANGE),
        block(0.38, 0.032, 0.125, x - 0.05, y - 0.095, z, GREY),
        block(0.425, 0.024, 0.024, x - 0.055, y - 0.18, z, "#c4ced1", 0.006)
      );
      for (const u of [-0.16, 0.065]) desk.push(block(0.028, 0.077, 0.045, x + u, y - 0.14, z, "#9da6aa"));
      for (let j = 0; j < 4; j++) {
        desk.push(strip(x - 0.071, y + 0.053 + j * 0.043, x + 0.065, y + 0.075 + j * 0.043, z + 0.071, 0.012, 0.012, TAPE));
      }
    }

    const flapY = Math.min(3.46, height - 0.59);
    desk.push(
      block(2.47, 0.755, 0.16, 0, flapY, 0.099, BLACK, 0.035),
      block(2.32, 0.635, 0.024, 0, flapY, 0.181, EDGE, 0.009),
      block(2.18, 0.012, 0.012, 0, flapY - 0.34, 0.174, ORANGE)
    );
    for (const x of [-1.19, 1.19]) {
      for (const y of [-0.3, 0.3]) desk.push(disc(x, flapY + y, 0.184, 0.017, 0.012, GREY, 8));
    }
    const flap = makeFlap({ x: -edge + 0.198, y: flapY, z: deskZ });
    still.push(right(desk, deskZ));
    small.push(right(deskFine, deskZ));
    yield* pause(slice);

    // The desk chair has a low walnut shell on two steel stays. Its five-spoke swivel base sits
    // back from the desk slab, so a sitter's knees and hands stop short of it, turned slightly away from the keyboard.
    const chair = [], chairYaw = HALF_PI - 0.175, chairX = -1.98, chairZ = deskZ + 0.06;
    chair.push(barrel(0.084, [
      [0.064, 0.018, [23, 26, 30]], [0.078, 0, graphiteEdge], [0.148, 0, graphite],
      [0.168, 0.023, graphiteEdge], [0.29, 0.023, graphite], [0.304, 0.023, welt],
      [0.31, 0.042, [128, 137, 142]], [0.417, 0.042, [96, 105, 112]]
    ]));
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5 + 0.21;
      const wheel = barrel(0.045, [
        [-0.033, 0.009, graphiteEdge], [-0.025, 0, [22, 25, 30]],
        [0.025, 0, [26, 29, 33]], [0.033, 0.009, graphiteEdge]
      ]);
      chair.push(turnedY(merge(
        block(0.048, 0.042, 0.235, 0, 0.104, 0.169, STEEL),
        moved(turnedZ(wheel, HALF_PI), 0, 0.052, 0.266)
      ), a));
    }
    chair.push(
      block(0.407, 0.057, 0.368, 0, 0.429, 0, BLACK),
      moved(tailored(0.608, 0.44, 0.446, 0.58), 0, 0, 0.026)
    );
    for (const s of [-1, 1]) {
      chair.push(
        block(0.056, 0.033, 0.35, s * 0.157, 0.407, 0.115, STEEL),
        moved(turnedX(block(0.042, 0.398, 0.033, 0, 0, 0, STEEL), 0.13), s * 0.157, 0.6, 0.299)
      );
    }
    const chairBack = merge(
      roundedPart(0.578, 0.348, 0.079, [
        [-0.049, 0.016, [85, 55, 41]], [-0.04, 0, [127, 84, 61]],
        [-0.016, 0, [99, 64, 47]], [-0.008, 0.011, [71, 46, 35]]
      ]),
      tailored(0.558, 0.326, -0.025, 0.1)
    );
    chair.push(moved(turnedX(chairBack, -HALF_PI + 0.128), 0, 0.735, 0.265));
    still.push(moved(turnedY(merge(...chair), chairYaw), chairX, 0, chairZ));
    // Where an Ooga sits, which way they face and how far in front they stand up: the couch's three cushions, then the chair.
    const seats = [-1, 0, 1].map((i) => ({ x: couchX + i * 0.764, z: 3.64, yaw: Math.PI, front: 0.34, stand: { x: couchX + i * 0.764, z: 2.75 }, hint: "on the couch" }));
    seats.push({ x: chairX, z: chairZ, yaw: chairYaw + Math.PI, front: 0.194, stand: { x: chairX + 0.9, z: chairZ }, hint: "at the desk" });
    yield* pause(slice);

    // The wardrobe has two bays. The vented panel slides over the fixed walnut bay, not into the desk or doorway.
    const wardrobeZ = 0.91 - front, wardrobeTravel = 1.48;
    const wardrobe = [], door = [];
    wardrobe.push(
      block(2.96, 2.87, 0.075, -0.74, 1.46, 0.043, WALNUT_DK),
      block(2.96, 0.125, 0.64, -0.74, 0.085, 0.325, STEEL, 0.018),
      block(2.96, 0.125, 0.64, -0.74, 2.835, 0.325, STEEL, 0.018),
      block(1.415, 2.62, 0.09, -1.48, 1.46, 0.548, WALNUT, 0.018),
      block(1.33, 2.55, 0.035, 0, 1.46, 0.093, "#4b4037"),
      block(2.95, 0.04, 0.09, -0.74, 0.153, 0.68, EDGE),
      block(2.95, 0.04, 0.09, -0.74, 2.768, 0.68, EDGE)
    );
    for (const x of [-2.18, -0.74, 0.7]) {
      wardrobe.push(block(0.075, 2.68, 0.56, x, 1.46, 0.323, WALNUT_DK, 0.012));
    }
    for (let i = 0; i < 9; i++) {
      wardrobe.push(block(0.116, 2.49, 0.033, -2.075 + i * 0.149, 1.46, 0.609, i % 2 ? WALNUT : WALNUT_LT, 0.008));
    }
    wardrobe.push(
      block(1.24, 0.035, 0.035, 0, 2.655, 0.309, GREY),
      block(1.24, 0.11, 0.37, 0, 0.235, 0.324, WALNUT, 0.018),
      block(1.19, 0.014, 0.025, 0, 0.28, 0.513, ORANGE)
    );
    // Hanger and hook. The robe flares below the belt and the two sleeve stripes repeat the hood's trim.
    wardrobe.push(
      strip(-0.49, 2.015, 0, 2.36, 0.202, 0.044, 0.044, GREY),
      strip(0, 2.36, 0.49, 2.015, 0.202, 0.044, 0.044, GREY),
      strip(-0.49, 2.015, 0.49, 2.015, 0.202, 0.032, 0.032, GREY),
      strip(0, 2.36, 0, 2.67, 0.202, 0.033, 0.033, MINT),
      block(0.034, 0.032, 0.162, 0, 2.67, 0.263, MINT)
    );
    wardrobe.push(
      moved(prism([[-0.415, 0.365], [0.415, 0.365], [0.3, 1.29], [0.245, 1.72], [-0.245, 1.72], [-0.3, 1.29]], 0.16, ROBE), 0, 0, 0.252),
      moved(prism([[-0.325, 1.23], [0.325, 1.23], [0.37, 1.89], [0.245, 2.08], [-0.245, 2.08], [-0.37, 1.89]], 0.18, ROBE_LT), 0, 0, 0.27),
      moved(prism([[-0.31, 1.885], [0.31, 1.885], [0.36, 2.19], [0.265, 2.43], [0.08, 2.535],
        [-0.08, 2.535], [-0.265, 2.43], [-0.36, 2.19]], 0.15, ROBE), 0, 0, 0.276),
      moved(prism([[-0.265, 1.95], [0.265, 1.95], [0.281, 2.22], [0.195, 2.397], [0, 2.456],
        [-0.195, 2.397], [-0.281, 2.22]], 0.03, BLACK), 0, 0, 0.36)
    );
    for (const sign of [-1, 1]) {
      const sleeve = merge(
        block(0.228, 0.76, 0.2, 0, 0, 0, ROBE, 0.044),
        block(0.234, 0.047, 0.207, 0, 0.17, 0, MINT),
        block(0.234, 0.028, 0.207, 0, 0.099, 0, GREY),
        block(0.232, 0.135, 0.208, 0, -0.298, 0, ROBE_DK, 0.022),
        block(0.17, 0.173, 0.167, 0, -0.426, 0, BLACK, 0.035)
      );
      wardrobe.push(moved(turnedZ(sleeve, sign * 0.18), sign * 0.426, 1.64, 0.222));
      wardrobe.push(
        strip(sign * 0.25, 2.37, sign * 0.315, 2.19, 0.363, 0.024, 0.019, MINT),
        strip(sign * 0.315, 2.19, sign * 0.277, 1.955, 0.363, 0.024, 0.019, GREY),
        strip(sign * 0.268, 1.975, sign * 0.084, 1.407, 0.374, 0.044, 0.023, ROBE_DK),
        strip(sign * 0.11, 1.1, sign * 0.196, 0.411, 0.342, 0.032, 0.018, ROBE_LT),
        strip(sign * 0.26, 1.1, sign * 0.34, 0.411, 0.342, 0.022, 0.018, ROBE_DK)
      );
    }
    wardrobe.push(
      block(0.71, SASH, 0.07, 0, 1.23, 0.374, ORANGE, 0.018),
      block(0.67, 0.019, 0.015, 0, 1.328, 0.414, "#ffb64f"),
      block(0.67, 0.026, 0.015, 0, 1.116, 0.414, AMBER),
      strip(0.249, 1.216, 0.327, 0.684, 0.397, 0.142, 0.041, AMBER),
      block(0.715, 0.085, 0.068, 0, 1.067, 0.404, BLACK, 0.012),
      block(0.158, 0.096, 0.03, 0, 1.067, 0.447, GREY, 0.01),
      block(0.113, 0.055, 0.014, 0, 1.067, 0.465, BLACK)
    );
    yield* pause(slice);

    // The respirator hangs in front of the hood. Two red-orange lenses, mint rims, the round cartridge and
    // seven horizontal louvers. The eyes have paint of their own, not a light in the room.
    wardrobe.push(
      block(0.032, 0.225, 0.032, 0, 2.518, 0.391, GREY),
      block(0.032, 0.036, 0.129, 0, 2.613, 0.354, GREY),
      moved(prism([[-0.133, 1.823], [0.133, 1.823], [0.253, 2.006], [0.258, 2.234],
        [0.178, 2.367], [-0.178, 2.367], [-0.258, 2.234], [-0.253, 2.006]], 0.106, "#131e20"), 0, 0, 0.428)
    );
    for (const sign of [-1, 1]) {
      const x = sign * 0.127;
      wardrobe.push(
        disc(x, 2.194, 0.492, 0.12, 0.045, BLACK, 16),
        rim(x, 2.194, 0.517, 0.103, 0.014, "#9dbdb2"),
        disc(x, 2.194, 0.526, 0.085, 0.018, "#e53d27", 16, 0.48),
        disc(x, 2.194, 0.538, 0.059, 0.01, "#ff692e", 16, 0.65),
        disc(x - 0.025, 2.225, 0.546, 0.019, 0.007, "#ffd5a0", 8, 0.65),
        disc(sign * 0.171, 1.98, 0.497, 0.057, 0.04, BLACK, 12),
        rim(sign * 0.171, 1.98, 0.519, 0.045, 0.008, GREY, 12)
      );
    }
    wardrobe.push(
      disc(0, 1.945, 0.525, 0.139, 0.114, BLACK, 20),
      rim(0, 1.945, 0.586, 0.127, 0.012, "#9dc5b7", 20),
      disc(0, 1.945, 0.586, 0.116, 0.014, "#17282a", 20)
    );
    for (let i = -3; i <= 3; i++) {
      const y = i * 0.027, w = 2 * Math.sqrt(0.108 ** 2 - y ** 2);
      wardrobe.push(block(w, 0.012, 0.012, 0, 1.945 + y, 0.598, "#71948b"));
    }
    still.push(right(wardrobe, wardrobeZ));
    yield* pause(slice);

    // The sliding panel repeats the cartridge at a larger scale, with exactly seven vents.
    door.push(
      block(1.44, 2.56, 0.085, 0, 0, 0, STEEL, 0.026),
      block(1.32, 2.43, 0.035, 0, 0, 0.046, "#30363a", 0.014),
      block(1.235, 0.016, 0.012, 0, 1.145, 0.068, ORANGE),
      block(1.235, 0.016, 0.012, 0, -1.145, 0.068, ORANGE),
      disc(0, 0.165, 0.074, 0.415, 0.026, BLACK, 32),
      rim(0, 0.165, 0.095, 0.425, 0.019, GREY, 24),
      rim(0, 0.165, 0.097, 0.383, 0.009, EDGE, 24)
    );
    for (let i = -3; i <= 3; i++) {
      const y = i * 0.091, w = 2 * Math.sqrt(0.352 ** 2 - y ** 2);
      door.push(
        block(w, 0.046, 0.043, 0, 0.165 + y, 0.107, "#465254", 0.009),
        block(w - 0.016, 0.008, 0.012, 0, 0.178 + y, 0.132, "#788b88")
      );
    }
    door.push(
      block(0.047, 0.43, 0.048, 0.559, -0.405, 0.144, BLACK, 0.012),
      block(0.012, 0.36, 0.009, 0.559, -0.405, 0.171, ORANGE)
    );
    for (const y of [-0.59, -0.22]) door.push(block(0.045, 0.04, 0.076, 0.559, y, 0.104, GREY));
    const wardrobeDoor = noShadow(merge(...door));
    const wardrobeAt = { x: -edge + 0.7, y: 1.46, z: wardrobeZ };
    yield* pause(slice);

    // A recessed steel safe in a walnut surround. The recess is built out from the wall, not cut into the room.
    const dogZ = 1.62 - front, portraitY = 1.825, portraitHalf = 0.64;
    const safe = [];
    for (const sign of [-1, 1]) {
      safe.push(
        block(0.28, 2.89, 0.272, sign * 0.724, 1.74, 0.143, WALNUT, 0.022),
        block(0.017, 2.77, 0.014, sign * 0.793, 1.74, 0.284, WALNUT_LT),
        block(0.066, 1.155, 0.272, sign * 0.553, portraitY, 0.162, STEEL, 0.009),
        block(0.021, 1.12, 0.017, sign * 0.518, portraitY, 0.298, EDGE),
        block(1.106, 0.066, 0.272, 0, portraitY + sign * 0.545, 0.162, STEEL, 0.009),
        block(1.02, 0.021, 0.017, 0, portraitY + sign * 0.51, 0.298, EDGE)
      );
    }
    safe.push(
      block(1.166, 0.951, 0.272, 0, 0.77, 0.143, WALNUT_DK, 0.019),
      block(1.166, 0.777, 0.272, 0, 2.796, 0.143, WALNUT_DK, 0.019),
      block(1.09, 1.09, 0.042, 0, portraitY, 0.045, "#13181d"),
      block(1.68, 0.089, 0.306, 0, 3.2, 0.156, BLACK, 0.015),
      block(1.62, 0.012, 0.012, 0, 3.197, 0.315, ORANGE),
      block(1.68, 0.086, 0.306, 0, 0.29, 0.156, BLACK, 0.015)
    );
    for (const y of [0.48, 0.675, 0.87, 1.065, 2.55, 2.745, 2.94, 3.1]) {
      safe.push(block(1.115, 0.014, 0.012, 0, y, 0.283, WALNUT_LT));
    }
    for (const sign of [-1, 1]) {
      for (const y of [-0.46, 0.46]) safe.push(disc(sign * 0.476, portraitY + y, 0.303, 0.022, 0.018, GREY, 8));
    }
    // One plain orange coin, on an edge in the stand. No lettering or device on either face.
    safe.push(
      block(0.59, 0.095, 0.202, 0, portraitY - 0.451, 0.17, BLACK, 0.015),
      block(0.43, 0.054, 0.145, 0, portraitY - 0.387, 0.17, EDGE, 0.012),
      disc(0, portraitY - 0.126, 0.17, 0.26, 0.073, AMBER, 28),
      disc(0, portraitY - 0.126, 0.211, 0.248, 0.019, ORANGE, 28, 0.23),
      rim(0, portraitY - 0.126, 0.221, 0.223, 0.012, "#ffb84e", 24)
    );
    // Hinge barrels are in the fixed surround. The frame turns about its window-side edge.
    for (const y of [-0.415, 0.415]) {
      safe.push(moved(lathe({ profile: [[0.028, -0.095], [0.036, -0.079], [0.036, 0.079], [0.028, 0.095]], segments: 10, color: EDGE }),
        portraitHalf, portraitY + y, 0.35));
    }
    still.push(left(safe, dogZ));
    yield* pause(slice);

    const frame = [];
    frame.push(block(1.268, 1.268, 0.058, -portraitHalf, 0, 0, WALNUT_DK, 0.015));
    for (const sign of [-1, 1]) {
      frame.push(
        block(0.081, 1.28, 0.085, -portraitHalf + sign * 0.599, 0, 0.039, WALNUT_LT, 0.015),
        block(1.119, 0.081, 0.085, -portraitHalf, sign * 0.599, 0.039, WALNUT_LT, 0.015),
        block(0.013, 1.108, 0.012, -portraitHalf + sign * 0.555, 0, 0.084, ORANGE),
        block(1.105, 0.013, 0.012, -portraitHalf, sign * 0.555, 0.084, ORANGE)
      );
    }
    const portrait = noShadow(merge(...frame));
    const portraitAt = { x: edge - 0.36, y: portraitY, z: dogZ + portraitHalf };
    const portraitArt = pictured(dogArt, [-portraitHalf - 0.548, -0.548, 1.096, 1.096], 0.073, 0.21);
    const portraitYaw = -HALF_PI, portraitAngle = Math.PI * 0.66;
    yield* pause(slice);

    // The dog's own bed, running along the +x wall beneath the portrait and as long as the surround is wide.
    // A steel frame, thick cushion and three upholstered bolsters.
    // The long -x side is deliberately open toward the room.
    const dogW = 1.12, dogL = 1.62, dogX = edge - 0.38 - dogW / 2;
    still.push(
      block(dogW, 0.086, dogL, dogX, 0.053, dogZ, BLACK, 0.018),
      block(dogW - 0.028, 0.17, dogL - 0.028, dogX, 0.173, dogZ, "#41474d", 0.05)
    );

    // One continuous orange welt around the cushion, with clipped corners following its upholstery.
    const weltX = dogW / 2 - 0.007, weltZ = dogL / 2 - 0.007, clip = 0.05;
    const dogPiping = prism([
      [clip - weltX, -weltZ], [weltX - clip, -weltZ], [weltX, clip - weltZ], [weltX, weltZ - clip],
      [weltX - clip, weltZ], [clip - weltX, weltZ], [-weltX, weltZ - clip], [-weltX, clip - weltZ]
    ], 0.014, ORANGE);
    still.push(moved(turnedX(dogPiping, HALF_PI), dogX, 0.19, dogZ));

    // The back bolster runs the full length. The end bolsters stop at the open edge.
    still.push(
      block(0.21, 0.23, dogL - 0.05, dogX + dogW / 2 - 0.12, 0.353, dogZ, CLOTH, 0.062)
    );
    for (const sign of [-1, 1]) {
      const z = dogZ + sign * (dogL / 2 - 0.13);
      still.push(
        block(dogW - 0.23, 0.21, 0.21, dogX - 0.1, 0.343, z, CLOTH, 0.058),
        block(0.012, 0.022, 0.09, dogX - dogW / 2 + 0.013, 0.34, z, ORANGE)
      );
    }

    // A quilted pad inside the original bolsters, with a stitched paw and a soft ash-grey pillow.
    const petPad = canvasOf(320, 436), pc = petPad.getContext("2d");
    pc.fillStyle = "#505e61"; pc.fillRect(0, 0, 320, 436);
    for (let i = -9; i < 10; i++) {
      const x = i * 48;
      stroke(pc, "#36454a", 3, [[x, 0], [x + 436, 436]]);
      stroke(pc, "#738080", 1.5, [[x + 3, 0], [x + 439, 436]]);
      stroke(pc, "#36454a", 3, [[x, 436], [x + 436, 0]]);
      stroke(pc, "#738080", 1.5, [[x + 3, 436], [x + 439, 0]]);
    }
    pc.strokeStyle = "#ac7950"; pc.lineWidth = 4; pc.strokeRect(8, 8, 304, 420);
    pc.setLineDash([5, 5]); pc.strokeStyle = "#b4aa91"; pc.lineWidth = 1.5; pc.strokeRect(15, 15, 290, 406);
    pc.save(); pc.translate(157, 252); pc.rotate(-0.24);
    for (const [x, y] of [[-37, -15], [-15, -37], [15, -37], [37, -15]]) circle(pc, x, y, 11, "#b8ac8f");
    pc.fillStyle = "#b8ac8f"; pc.beginPath(); pc.moveTo(0, -14);
    pc.bezierCurveTo(-17, -14, -39, 12, -33, 28); pc.bezierCurveTo(-26, 42, -10, 31, 0, 32);
    pc.bezierCurveTo(10, 31, 26, 42, 33, 28); pc.bezierCurveTo(39, 12, 17, -14, 0, -14); pc.fill(); pc.restore();
    canvases.push({ geometry: pictured(petPad, [-0.415, -0.562, 0.83, 1.124], 0, 0.13),
      at: { x: dogX - 0.088, y: 0.268, z: dogZ }, rotation: { x: -HALF_PI, y: 0, z: 0 } });
    const dogPillow = merge(
      block(0.4, 0.12, 0.25, 0, 0, 0, "#899494", 0.045),
      block(0.034, 0.008, 0.19, -0.105, 0.06, 0, ORANGE),
      block(0.009, 0.008, 0.19, -0.076, 0.06, 0, TAPE)
    );
    still.push(moved(turnedY(dogPillow, -0.13), dogX + 0.06, 0.315, dogZ + dogL / 2 - 0.38));

    // The original chew toy rests on the new cushion and stays in the fine-detail mesh.
    const toy = [block(0.31, 0.074, 0.076, 0, 0, 0, TAPE, 0.021)];
    for (const x of [-0.147, 0.147]) {
      for (const z of [-0.047, 0.047]) toy.push(block(0.102, 0.095, 0.102, x, 0, z, PAPER, 0.029));
    }
    toy.push(block(0.076, 0.08, 0.082, 0, 0, 0, ORANGE, 0.012));
    small.push(moved(turnedY(merge(...toy), -0.57), dogX - 0.1, 0.306, dogZ - 0.2));
    yield* pause(slice);

    // The wall plate is open at the back, so it meets the door panel without a second face on it.
    // A raised first link passes over the lower link at the elbow. Only the last spindle turns.
    const tvAt = { x: 2.3, y: 2.3, z: -3.78 }, tvYaw = -0.48, tvTurn = 0.48;
    const plateX = side - 0.314, mountY = tvAt.y;
    const root = [plateX, -front + 0.103], elbow = [2.61, -4.116], pivot = [tvAt.x, tvAt.z];
    const plate = roundedPart(0.22, 0.49, 0.037, [
      [0, 0.008, graphite], [0.013, 0, graphiteEdge], [0.046, 0, graphite], [0.058, 0.012, [61, 68, 75]]
    ], true);
    still.push(moved(turnedX(plate, HALF_PI), plateX, mountY + 0.035, -front));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      still.push(block(0.023, 0.023, 0.014, plateX + sx * 0.071, mountY + 0.035 + sy * 0.184, -front + 0.06, GREY));
    }
    for (const [x, z] of [root, elbow]) {
      still.push(moved(barrel(0.058, [
        [-0.071, 0.016, graphiteEdge], [-0.061, 0, graphite], [-0.044, 0, welt],
        [0.144, 0, graphite], [0.155, 0.01, graphiteEdge], [0.162, 0.028, [139, 148, 152]]
      ]), x, mountY, z));
    }
    const armLink = (a, b, lift, h, d, colour, trim = 0, start = 0) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      const t = (start + length - trim) / (2 * length);
      return moved(turnedY(block(length - trim - start, h, d, 0, 0, 0, colour), Math.atan2(-dz, dx)),
        a[0] + dx * t, mountY + lift, a[1] + dz * t);
    };
    const reach = Math.hypot(pivot[0] - elbow[0], pivot[1] - elbow[1]);
    still.push(
      armLink(root, elbow, 0.085, 0.082, 0.064, STEEL),
      armLink(elbow, pivot, 0, 0.064, 0.058, EDGE, 0.052),
      armLink(elbow, pivot, 0, 0.044, 0.024, STEEL, 0, reach - 0.073),
      moved(barrel(0.016, [[-0.054, 0, graphite], [0.054, 0, graphiteEdge]]), tvAt.x, mountY, tvAt.z)
    );
    yield* pause(slice);

    // The spindle is the local origin. The glass sits 30 mm in front of it; the slim case
    // keeps both outer corners behind the portrait's swept arc throughout the swivel.
    const tvW = 1.7, tvH = tvW * 9 / 16, pitch = 0.055, glassZ = 0.03;
    const caseParts = [
      turnedX(roundedPart(tvW, tvH, 0.026, [
        [-0.043, 0.012, [27, 30, 34]], [-0.035, 0, [58, 64, 70]],
        [-0.012, 0, [24, 27, 31]], [-0.006, 0.006, [12, 15, 20]]
      ]), HALF_PI),
      block(0.52, 0.292, 0.064, 0, 0, -0.068, STEEL),
      block(0.054, 0.006, 0.012, 0, -0.469, -0.005, ORANGE)
    ];
    for (const s of [-1, 1]) {
      caseParts.push(block(0.036, 0.238, 0.028, s * 0.196, 0, -0.107, BLACK));
      for (let i = 0; i < 3; i++) {
        caseParts.push(block(0.106, 0.009, 0.012, s * 0.098, 0.068 + i * 0.021, -0.102, BLACK));
      }
    }
    const tv = noShadow(moved(turnedX(merge(...caseParts), pitch), 0, 0, glassZ));
    yield* pause(slice);

    // Project the tilted glass onto local xy for the picture mapping. Only depth changes
    // after the quad is made, so the broadcast keeps its full 16:9 proportions on the glass.
    const pictureW = 1.64, pictureH = pictureW * 9 / 16 * Math.cos(pitch);
    const tvArt = pictured(hockeyPaint(), [-pictureW / 2, -pictureH / 2, pictureW, pictureH], glassZ, 0.8);
    for (let i = 0; i < tvArt.verts.length; i += 3) {
      tvArt.verts[i + 2] += tvArt.verts[i + 1] * Math.tan(pitch);
    }
    const tvCentre = { x: tvAt.x + Math.sin(tvYaw) * glassZ, y: tvAt.y, z: tvAt.z + Math.cos(tvYaw) * glassZ };
    yield* pause(slice);

    const furniture = noShadow(merge(...still));
    yield* pause(slice);
    const fine = noShadow(merge(...small));
    yield* pause(slice);

    // The shell follows the office's planes, including its actual gap under the lintel. A transparent picture
    // across the doorway would still leave a wall there for the cutaway to slice.
    const wallW = 2 * side, wallD = back * 2;
    const sideRect = [-back, 0, wallD, height], endRect = [-wallW / 2, 0, wallW, height];
    const sideBed = pictured(wallPaint(wallD, height, false, "bed"), sideRect, -side, 0.12);
    yield* pause(slice);
    const sideRight = pictured(wallPaint(wallD, height, false, "desk"), sideRect, -side, 0.12);
    yield* pause(slice);

    // The view is part of the wall itself. A brighter centre panel leaves the painted jambs in room light.
    const backPanels = FIT.window ? [
      [-side, 0, side - 0.85, height], [0.85, 0, side - 0.85, height],
      [-0.85, 0, 1.7, 1.05], [-0.85, 2.55, 1.7, height - 2.55], [-0.85, 1.05, 1.7, 1.5]
    ] : [endRect];
    const backGeo = pictured(wallPaint(wallW, height, FIT.window, "back"), endRect, -back, 0.17, backPanels);
    if (FIT.window) backGeo.faces[4].emissive = 0.52;
    yield* pause(slice);
    const gap = FIT.corridor / 2 - 0.05, doorTop = 3.45;
    const doorGeo = pictured(wallPaint(wallW, height, false), endRect, -front, 0.09, [
      [-wallW / 2, 0, wallW / 2 - gap, height],
      [gap, 0, wallW / 2 - gap, height],
      [-gap, doorTop, gap * 2, height - doorTop]
    ]);
    yield* pause(slice);

    const flatRect = [-wallW / 2, -back, wallW, wallD];
    const ceiling = pictured(ceilingPaint(wallW, wallD), flatRect, -(height - 0.01), 0.46);
    yield* pause(slice);
    const floor = pictured(floorPaint(wallW, wallD), flatRect, 0.01, 0.12);
    yield* pause(slice);

    const faces = [furniture, fine, wardrobeDoor, portrait, portraitArt, tv, tvArt, flap.geometry,
      sideBed, sideRight, backGeo, doorGeo, ceiling, floor, ...canvases.map((pic) => pic.geometry)]
      .reduce((n, geo) => n + geo.faces.length, 0);
    return {
      walls: [
        { geometry: sideBed, rotation: { x: 0, y: -HALF_PI, z: 0 } },
        { geometry: sideRight, rotation: { x: 0, y: HALF_PI, z: 0 } },
        { geometry: backGeo, rotation: { x: 0, y: Math.PI, z: 0 } },
        { geometry: doorGeo, rotation: { x: 0, y: 0, z: 0 } }
      ],
      ceiling: { geometry: ceiling, rotation: { x: HALF_PI, y: 0, z: 0 } },
      floor: { geometry: floor, rotation: { x: -HALF_PI, y: 0, z: 0 } },
      furniture, fine, canvases,
      tv, tvArt, tvAt, tvYaw, tvTurn,
      wardrobeDoor, wardrobeAt, wardrobeYaw: HALF_PI, wardrobeAxis: "z", wardrobeTravel,
      portrait, portraitAt, portraitArt, portraitYaw, portraitAngle, portraitHalf,
      flap, paintFlap: flap.paintFlap,
      seats,
      picks: [
        { piece: "hodlWardrobe", at: { x: wardrobeAt.x + 0.09, y: wardrobeAt.y, z: wardrobeAt.z }, radius: 0.73 },
        { piece: "hodlPortrait", at: { x: portraitAt.x - 0.073, y: portraitY, z: dogZ }, radius: 0.65 },
        { piece: "hodlFlap", at: { x: flap.at.x, y: flapY, z: deskZ }, radius: 0.46 },
        { piece: "hodlJersey", at: { x: -edge + 0.14, y: jerseyY, z: deskZ }, radius: 0.57 },
        { piece: "hodlComputer", at: { x: screenAt.x + 0.015, y: screenAt.y, z: screenAt.z }, radius: 0.45 },
        { piece: "hodlTv", at: tvCentre, radius: 0.6 }
      ],
      faces
    };
  });

  BL.headquartersBedroom = { FIT, fit, build };
})();
