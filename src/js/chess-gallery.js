// The Gambit Cave's practice tables and wall of local results. Two tables stand along each side of the balcony round
// the pit, either side of the side walls' middle piers, along the far wall, and across the entry floor either side of
// the way from the mirror to the stair's head, which they leave clear. Each is square to its own stretch of balcony: its
// frame is turned by `yaw` (`c`, `s` its cosine and sine), white's chair at its +z and black's at its -z, so its two
// players sit along the balcony rather than across it.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const TABLES = Object.freeze([
    ...[-1, 1].flatMap((side) => [-7, 7].map((z) => ({ x: side * 17.5, z, yaw: 0 }))),
    ...[-8, 8].map((x) => ({ x, z: -22, yaw: Math.PI / 2 })),
    ...[-12.5, 12.5].map((x) => ({ x, z: 30, yaw: 0 }))
  ].map((t) => Object.freeze({ ...t, c: Math.cos(t.yaw), s: Math.sin(t.yaw) })));
  const LIGHTS = Object.freeze(TABLES.map((t) => Object.freeze({ x: t.x, y: 5.7, z: t.z })));
  const HALF = 1.16, TOP = 1.18, W = 512, PAGE = 6, KEY = "ooga-chess-elo/";
  // A chair stands CHAIR from its table's middle; its seat's top is SEAT_Y.
  const CHAIR = 2.08, SEAT_Y = 0.79;
  // A point in table t's frame (`toLocal`) and back (`toWorld`), into `out`.
  const toLocal = (t, x, z, out) => { const dx = x - t.x, dz = z - t.z; out.x = dx * t.c - dz * t.s; out.z = dx * t.s + dz * t.c; return out; };
  const toWorld = (t, lx, lz, out) => { out.x = t.x + lx * t.c + lz * t.s; out.z = t.z - lx * t.s + lz * t.c; return out; };
  const at = { x: 0, z: 0 };
  const blocks = (x, z, r) => {
    for (const t of TABLES) {
      toLocal(t, x, z, at);
      const dx = Math.abs(at.x), dz = Math.abs(at.z);
      if (dx < 1.42 + r && dz < 1.42 + r || dx < 0.55 + r && Math.abs(dz - CHAIR) < 0.53 + r) return true;
    }
    return false;
  };
  const box = (w, h, d, color, x, y, z) => M.bevelBox({ w, h, d, color, offset: { x, y, z } });
  const furniture = () => {
    const walnut = "#70432e", copper = "#ce9760", slate = "#353a39", moss = "#426660";
    const parts = [box(4.3, 0.035, 5.85, copper, 0, 0.016, 0), box(4.15, 0.035, 5.7, moss, 0, 0.04, 0),
      box(1.35, 0.18, 1.35, slate, 0, 0.14, 0), box(0.68, 0.84, 0.68, walnut, 0, 0.62, 0),
      box(2.84, 0.2, 2.84, walnut, 0, TOP - 0.11, 0), box(2.44, 0.05, 2.44, copper, 0, TOP - 0.03, 0)];
    for (const side of [-1, 1]) {
      const z = side * 2.08;
      parts.push(box(1.08, 0.16, 1.04, walnut, 0, 0.6, z), box(0.96, 0.12, 0.9, moss, 0, 0.73, z),
        box(1.02, 0.65, 0.14, walnut, 0, 1.11, z + side * 0.45),
        box(0.78, 0.39, 0.16, moss, 0, 1.12, z + side * 0.43));
      for (const x of [-0.41, 0.41]) for (const dz of [-0.38, 0.38]) parts.push(box(0.14, 0.56, 0.14, walnut, x, 0.33, z + dz));
    }
    return M.merge(...parts);
  };
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c.getContext("2d");
  };
  const tableInk = (ctx, board, selected, legal) => {
    const cell = W / 8;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = '48px "Apple Symbols", serif';
    for (let i = 0; i < 64; i++) {
      const x = (i & 7) * cell, y = (7 - (i >> 3)) * cell, p = board[i];
      ctx.fillStyle = i === selected ? "#d9aa48" : legal && legal[i] ? "#91a66a" : ((i & 7) + (i >> 3)) % 2 ? "#d7c19a" : "#665447";
      ctx.fillRect(x, y, cell, cell);
      if (!p) continue;
      const glyph = " ♟♞♝♜♛♚"[Math.abs(p)];
      ctx.fillStyle = p > 0 ? "#403c37" : "#c3ad85";
      ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, 27, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p > 0 ? "#fff3cf" : "#211e21";
      ctx.fillText(glyph, x + cell / 2, y + cell / 2);
    }
  };
  const read = key => {
    try { const n = localStorage.getItem(key); if (n !== null && Number.isSafeInteger(Number(n))) return Number(n); } catch { /* storage unavailable */ }
    return null;
  };
  // `release(i)` is asked to paint table i when the visitor's game leaves it; without one it goes back to the start.
  const create = (root, register, rear, release = null) => {
    const tables = [], mesh = furniture(), ctx = canvas(W, W), ink = canvas(960, 552), ratings = new Map(), hit = { x: 0, z: 0 };
    const start = BL.chessSim.create(0).state().board;
    let active = -1, page = 0;
    tableInk(ctx, start, -1, null);
    for (const [i, t] of TABLES.entries()) {
      const surface = BL.poolModels.panelFrom(ctx, W, W, 2 * HALF / W, 2 * HALF / W, null);
      const group = S.createNode({ position: { x: t.x, y: 0, z: t.z }, rotation: { x: 0, y: t.yaw, z: 0 } });
      const face = S.createNode({ geometry: surface, position: { x: -HALF, y: TOP, z: HALF }, rotation: { x: -Math.PI / 2, y: 0, z: 0 } });
      S.addChild(group, S.createNode({ geometry: mesh }), face);
      S.addChild(root, group);
      const owner = { kind: "practice-table", table: i, square: -1, pickRay: ray => {
        if (ray.dy >= 0) return NaN;
        const k = (TOP - ray.oy) / ray.dy;
        toLocal(t, ray.ox + k * ray.dx, ray.oz + k * ray.dz, hit);
        if (Math.abs(hit.x) >= HALF || Math.abs(hit.z) >= HALF) return NaN;
        owner.square = Math.floor(4 + 4 * hit.x / HALF) + 8 * Math.floor(4 - 4 * hit.z / HALF);
        return k;
      } };
      register(face, owner); tables.push(face);
    }
    // An amber pendant hangs from a forged hoop above each table.
    const hoop = M.lathe({ segments: 12, profile: [[1.16, 0], [1.3, 0], [1.3, 0.18], [1.16, 0.18], [1.16, 0]], color: "#946b42" });
    const lamps = [hoop, box(2.5, 0.1, 0.12, "#785a3e", 0, 0.12, 0), box(0.12, 0.1, 2.5, "#785a3e", 0, 0.12, 0)];
    const chain = BL.chessModels.CEILING - LIGHTS[0].y;
    lamps.push(box(0.085, chain, 0.085, "#735d49", 0, chain / 2, 0));
    for (let i = 0; i < 6; i++) {
      const crystal = M.lathe({ segments: 5, profile: [[0, -0.68], [0.18, -0.24], [0.13, 0], [0, 0.04]], color: "#ffca79" });
      for (const f of crystal.faces) f.emissive = 0.85;
      lamps.push(M.moved(crystal, 1.2 * Math.cos(i * Math.PI / 3), 0, 1.2 * Math.sin(i * Math.PI / 3)));
    }
    const pendant = M.merge(...lamps);
    for (const l of LIGHTS) S.addChild(root, S.createNode({ geometry: pendant, position: l }));
    // The tablet faces back into the room from the rear wall, behind the entry floor's left table.
    const wall = S.createNode({ position: { x: -14.5, y: 1.05, z: rear - 0.8 }, rotation: { x: 0, y: Math.PI, z: 0 } });
    const face = S.createNode({ position: { x: -6, y: 0.2, z: 0.28 } });
    S.addChild(wall, S.createNode({ geometry: M.merge(box(12.7, 7.45, 0.48, "#51423a", 0, 3.65, 0),
      box(12.25, 7.14, 0.15, "#c19560", 0, 3.65, 0.15)) }), face);
    S.addChild(root, wall);
    const paintWall = () => {
      const rows = Array.from(ratings).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const pages = Math.max(1, Math.ceil(rows.length / PAGE));
      page %= pages;
      ink.fillStyle = "#242a29"; ink.fillRect(0, 0, 960, 552);
      ink.textAlign = "left"; ink.fillStyle = "#eaba78"; ink.font = "bold 42px Georgia, serif"; ink.fillText("Challengers’ Hall", 48, 68);
      ink.font = "21px sans-serif"; ink.fillStyle = "#d7cbb4"; ink.fillText("Character Elo  ·  This browser", 50, 109);
      ink.fillStyle = "#a68558"; ink.fillRect(48, 130, 864, 3);
      if (!rows.length) { ink.font = "28px Georgia, serif"; ink.fillText("Finish a game to earn a place here.", 50, 224); }
      for (let i = page * PAGE; i < Math.min(rows.length, (page + 1) * PAGE); i++) {
        const y = 185 + (i % PAGE) * 53;
        ink.font = "22px sans-serif"; ink.fillStyle = "#cba672"; ink.fillText(String(i + 1), 50, y);
        ink.font = "30px Georgia, serif"; ink.fillStyle = "#fff0ce"; ink.fillText(rows[i][0], 110, y, 640);
        ink.textAlign = "right"; ink.fillText(String(rows[i][1]), 908, y); ink.textAlign = "left";
      }
      if (pages > 1) { ink.font = "20px sans-serif"; ink.fillText(`Tap for next page  ·  ${page + 1} / ${pages}`, 50, 519); }
      face.geometry = BL.poolModels.panelFrom(ink, 960, 552, 1 / 80, 1 / 80, null, face.geometry);
    };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(KEY)) { const rating = read(k); if (rating !== null) ratings.set(k.slice(KEY.length), rating); }
      }
    } catch { /* session-only standings */ }
    paintWall(); register(face, { kind: "chess-ratings" });
    const paintTable = (i, board, selected, legal) => {
      tableInk(ctx, board, selected, legal);
      BL.poolModels.panelFrom(ctx, W, W, 2 * HALF / W, 2 * HALF / W, null, tables[i].geometry);
    };
    return {
      page() { page++; paintWall(); },
      // The visitor's own game, on the table it is played at.
      display(table, board, selected, legal) {
        if (active !== table && active >= 0) { const was = active; active = -1; if (release) release(was); else paintTable(was, start, -1, null); }
        active = table;
        if (active >= 0) paintTable(active, board, selected, legal);
      },
      // Anyone else's game, or the starting files, on table i.
      paint(i, board) { paintTable(i, board || start, -1, null); },
      get active() { return active; },
      result(name, score) {
        const rating = read(KEY + name) ?? ratings.get(name) ?? 1200;
        const expected = 1 / (1 + 10 ** ((1200 - rating) / 400));
        const next = Math.round(rating + 32 * (score - expected));
        ratings.set(name, next);
        try { localStorage.setItem(KEY + name, String(next)); } catch { /* keep the result on the wall */ }
        paintWall();
      }
    };
  };
  BL.chessGallery = { TABLES, LIGHTS, CHAIR, SEAT_Y, TOP, toLocal, toWorld, blocks, create };
})();
