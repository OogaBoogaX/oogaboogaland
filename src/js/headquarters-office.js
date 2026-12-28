// Basement room 8 (LifeHash 9F6320F3), dressed as a 1960s mid-century office in the room's own frame:
// origin on the floor at the room's centre, +z toward the window, +x toward the bed's wall, the same frame as
// `headquarters-den.js`, so the scene turns it by `PI - room.angle`. `fit(room)` comes first and reads the room's
// width, depth and corridor. The HQ's own LifeHash mattress stays the bed, rear-left; this file only dresses a
// walnut daybed around it. The oatmeal sofa is a separate decoration, not a seat. Nothing here collides, casts or
// adds a lamp: the desk shades brighten by glow alone, the ceiling panels are emissive paint, and the rotary phone
// only turns. Walls, floor and ceiling are canvases the cutaway slices; the furniture hides as whole nodes.
// Original geometry, no brand, logo or likeness. `build.steps(slice)` yields a piece at a time.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { box, bevelBox, lathe, merge, moved, noShadow } = BL.models;
  const HEIGHT = 4.25;
  const WALNUT = "#6b4423", WALNUT_DK = "#4a2f18", WALNUT_LT = "#8d5e34", BRASS = "#c6a15b", BRASS_LT = "#e4cb8a";
  const OAT = "#e4d5c0", OAT_DK = "#cbbba4", MUSTARD = "#d4a017", ORANGE = "#c4551a", LEATHER = "#1a1a1a", CREAM = "#f3ead8";
  const FIT = { dw: 0, corridor: 2.6, width: 5, depth: 5, room: null };
  // Anything more than 0.9 m off the centre line follows a wider room out to its wall.
  const out = (x) => x + (x > 0.9 ? FIT.dw : x < -0.9 ? -FIT.dw : 0);
  const pause = function* (slice) { if (slice) yield* BL.buildTasks.pause(slice); };

  const canvasOf = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    return canvas;
  };
  // Vertical walnut boards, a light edge on each so the paneling reads at a glance. Painted with fills, not pixels.
  const boards = (w, h, windowed) => {
    const px = 56, canvas = canvasOf(Math.max(2, Math.round(w * px)), Math.max(2, Math.round(h * px))), ctx = canvas.getContext("2d");
    const board = Math.max(6, canvas.width / Math.round(w / 0.16));
    for (let x = 0, n = 0; x < canvas.width; x += board, n++) {
      ctx.fillStyle = n % 2 ? "#734c2a" : "#5c3b20";
      ctx.fillRect(x, 0, board + 1, canvas.height);
      ctx.fillStyle = "rgba(255, 220, 170, 0.13)";
      ctx.fillRect(x, 0, 2, canvas.height);
    }
    ctx.fillStyle = "rgba(20, 10, 4, 0.28)";
    ctx.fillRect(0, canvas.height * 0.86, canvas.width, canvas.height * 0.14);
    if (windowed) {
      const col = (x) => (x + w / 2) / w * canvas.width, row = (y) => (1 - y / h) * canvas.height;
      const x0 = col(-0.85), x1 = col(0.85), y0 = row(2.55), y1 = row(1.05);
      ctx.fillStyle = "#d7e4ea";
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = "#9bb7c4";
      ctx.fillRect(x0, (y0 + y1) / 2 - 2, x1 - x0, 4);
      ctx.fillRect((x0 + x1) / 2 - 2, y0, 4, y1 - y0);
      ctx.fillStyle = WALNUT_LT;
      ctx.fillRect(x0 - 6, y0 - 6, x1 - x0 + 12, 6);
      ctx.fillRect(x0 - 6, y1, x1 - x0 + 12, 6);
      ctx.fillRect(x0 - 6, y0, 6, y1 - y0);
      ctx.fillRect(x1, y0, 6, y1 - y0);
    }
    return canvas;
  };
  const ceilingPaint = (w, h) => {
    const px = 48, canvas = canvasOf(Math.max(2, Math.round(w * px)), Math.max(2, Math.round(h * px))), ctx = canvas.getContext("2d");
    ctx.fillStyle = "#4a3824";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const nx = 6, ny = 6, gap = 5;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = gap + i * (canvas.width - gap) / nx, y = gap + j * (canvas.height - gap) / ny;
      const warm = (i + j) % 2 === 0;
      ctx.fillStyle = warm ? "#f6edd8" : "#e7d7b4";
      ctx.fillRect(x, y, (canvas.width - gap) / nx - gap, (canvas.height - gap) / ny - gap);
    }
    return canvas;
  };
  const floorPaint = (w, h) => {
    const px = 48, canvas = canvasOf(Math.max(2, Math.round(w * px)), Math.max(2, Math.round(h * px))), ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7a5a38";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const plank = canvas.height / 14;
    for (let y = 0, n = 0; y < canvas.height; y += plank, n++) {
      ctx.fillStyle = n % 2 ? "#8b6842" : "#6e4e30";
      ctx.fillRect(0, y, canvas.width, plank);
    }
    // A muted rug under the desk and sofa, with a mustard and burnt-orange diamond. Not under the bed.
    const col = (x) => (x + w / 2) / w * canvas.width, row = (z) => (z + h / 2) / h * canvas.height;
    const x0 = col(out(-1.9)), x1 = col(out(0.35)), z0 = row(-1.85), z1 = row(0.7);
    ctx.fillStyle = "#8d9a7c";
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
    ctx.fillStyle = "#6f7d62";
    ctx.strokeStyle = MUSTARD;
    ctx.lineWidth = 4;
    ctx.strokeRect(x0 + 8, z0 + 8, x1 - x0 - 16, z1 - z0 - 16);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    const cx = (x0 + x1) / 2, cy = (z0 + z1) / 2;
    ctx.moveTo(cx, cy - 28); ctx.lineTo(cx + 28, cy); ctx.lineTo(cx, cy + 28); ctx.lineTo(cx - 28, cy);
    ctx.fill();
    return canvas;
  };
  const artPaint = () => {
    const canvas = canvasOf(220, 160), ctx = canvas.getContext("2d");
    ctx.fillStyle = "#efe4d2";
    ctx.fillRect(0, 0, 220, 160);
    ctx.fillStyle = "#1f3a4d";
    ctx.fillRect(18, 22, 70, 116);
    ctx.fillStyle = MUSTARD;
    ctx.beginPath(); ctx.arc(148, 58, 36, 0, 7); ctx.fill();
    ctx.fillStyle = ORANGE;
    ctx.beginPath(); ctx.moveTo(110, 138); ctx.lineTo(196, 138); ctx.lineTo(153, 78); ctx.fill();
    ctx.fillStyle = "#2f6b4f";
    ctx.fillRect(24, 36, 18, 88);
    return canvas;
  };
  // A quad in local xy, z offset already in the verts, facing +z. `rect` is the canvas's extent.
  const pictured = (canvas, verts, faces, rect, emissive) => {
    const geo = { verts, faces, lines: [], castShadow: false };
    geo.imageSurface = { canvas, version: 1, rect, background: null, tessellated: false, smooth: true };
    for (const face of faces) face.emissive = emissive;
    return geo;
  };
  const quad = (x0, y0, z, x1, y1) => {
    const face = { i: null, color: [255, 255, 255], emissive: 0 };
    return { push: (verts, faces) => {
      const i = verts.length / 3;
      verts.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
      face.i = [i, i + 1, i + 2, i + 3];
      faces.push(face);
    } };
  };

  const fit = (room) => {
    // The model is cached by its actual shell dimensions, not a door
    // number. All supported bedrooms share this frame; moving the owner
    // or opening a detached preview must not refit an identical mesh.
    const frame = [room.width, room.depth, room.corridorWidth ?? room.width - 1.3].join(":");
    if (FIT.room !== null) {
      if (FIT.room !== frame) throw new Error("The original office does not fit this bedroom frame");
      return;
    }
    FIT.room = frame;
    FIT.dw = room.width / 2 - 2.5;
    FIT.width = room.width;
    FIT.depth = room.depth;
    FIT.corridor = room.corridorWidth ?? room.width - 1.3;
  };

  // The LifeHash mattress's centre in this frame. The scene stands that mattress turned half a turn, so its
  // pillow points at the window (+z); the daybed frame wraps the same box.
  const bedBox = () => {
    const M = BL.headquartersModels.MATTRESS;
    const x = FIT.width / 2 - M.wallInset - M.width / 2, z = FIT.depth / 2 - M.wallInset - M.depth / 2;
    return { x, z, hw: M.width / 2, hd: M.depth / 2 };
  };

  const build = BL.models.cachedSteps(function* (slice = null) {
    const dw = FIT.dw, side = 2.375 + dw, back = FIT.depth / 2 - 0.1, front = back - 0.005;
    const bed = bedBox();
    const wood = [], turned = [];
    const slab = (x0, y0, z0, x1, y1, z1, color) => wood.push(box({
      w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), d: Math.abs(z1 - z0), color,
      offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 }
    }));
    const chunk = (w, h, d, x, y, z, color, bevel = 0.02) => wood.push(bevelBox({ w, h, d, color, bevel, offset: { x, y, z } }));

    // Daybed rails and boards just outside the mattress, so the LifeHash sheet stays the whole top.
    const x0 = bed.x - bed.hw - 0.06, x1 = bed.x + bed.hw + 0.06, z0 = bed.z - bed.hd - 0.05, z1 = bed.z + bed.hd + 0.05;
    slab(x0, 0.02, z0, x0 + 0.05, 0.22, z1, WALNUT);
    slab(x1 - 0.05, 0.02, z0, x1, 0.22, z1, WALNUT);
    chunk(x1 - x0, 0.62, 0.06, bed.x, 0.42, z1, WALNUT_LT, 0.015);
    chunk(x1 - x0, 0.28, 0.05, bed.x, 0.2, z0, WALNUT, 0.012);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) slab(x - 0.035, 0, z - 0.035, x + 0.035, 0.08, z + 0.035, WALNUT_DK);
    yield* pause(slice);

    // Oatmeal sofa along the right wall, facing into the room. Decorative: no seat, no solid.
    const sx = out(-1.72), sz = -1.05;
    chunk(0.62, 0.16, 1.72, sx, 0.28, sz, WALNUT, 0.02);
    chunk(0.58, 0.16, 1.6, sx + 0.02, 0.42, sz, OAT, 0.03);
    chunk(0.14, 0.42, 1.6, sx - 0.22, 0.7, sz, OAT_DK, 0.02);
    for (const z of [-0.7, 0, 0.7]) chunk(0.08, 0.28, 0.08, sx, 0.14, sz + z, WALNUT_DK, 0.01);
    chunk(0.2, 0.16, 0.2, sx + 0.12, 0.58, sz - 0.45, MUSTARD, 0.02);
    chunk(0.2, 0.16, 0.2, sx + 0.12, 0.58, sz + 0.05, ORANGE, 0.02);
    chunk(0.18, 0.14, 0.18, sx + 0.14, 0.56, sz + 0.5, MUSTARD, 0.02);
    yield* pause(slice);

    // Walnut executive desk, blotter, and the two cane visitor chairs in front of it.
    const dx = out(-0.55), dz = 0.05;
    for (const [x, z] of [[-0.62, -0.28], [0.62, -0.28], [-0.62, 0.28], [0.62, 0.28]]) slab(dx + x - 0.035, 0, dz + z - 0.035, dx + x + 0.035, 0.7, dz + z + 0.035, WALNUT_DK);
    chunk(1.5, 0.06, 0.78, dx, 0.74, dz, WALNUT_LT, 0.012);
    slab(dx - 0.55, 0.748, dz - 0.22, dx + 0.55, 0.76, dz + 0.22, LEATHER);
    const cane = (x, z, yaw) => {
      const parts = [
        bevelBox({ w: 0.46, h: 0.05, d: 0.46, color: WALNUT, bevel: 0.012, offset: { y: 0.44 } }),
        box({ w: 0.4, h: 0.04, d: 0.4, color: OAT, offset: { y: 0.48 } }),
        box({ w: 0.04, h: 0.42, d: 0.04, color: WALNUT_DK, offset: { x: -0.18, y: 0.21, z: -0.18 } }),
        box({ w: 0.04, h: 0.42, d: 0.04, color: WALNUT_DK, offset: { x: 0.18, y: 0.21, z: -0.18 } }),
        box({ w: 0.04, h: 0.42, d: 0.04, color: WALNUT_DK, offset: { x: -0.18, y: 0.21, z: 0.18 } }),
        box({ w: 0.04, h: 0.42, d: 0.04, color: WALNUT_DK, offset: { x: 0.18, y: 0.21, z: 0.18 } }),
        box({ w: 0.4, h: 0.46, d: 0.04, color: "#c4a574", offset: { y: 0.78, z: -0.2 } }),
        box({ w: 0.44, h: 0.04, d: 0.04, color: WALNUT, offset: { y: 1.02, z: -0.2 } })
      ];
      const geo = merge(...parts);
      if (yaw) BL.models.turnedY(geo, yaw);
      wood.push(moved(geo, x, 0, z));
    };
    cane(dx - 0.38, dz - 0.72, 0);
    cane(dx + 0.38, dz - 0.72, 0);
    yield* pause(slice);

    // Swivel chair behind the desk, toward the window.
    turned.push(lathe({ profile: [[0.16, 0.02], [0.18, 0.04], [0.04, 0.06], [0.035, 0.42], [0.1, 0.46]], segments: 8, color: BRASS }));
    const swivel = merge(
      bevelBox({ w: 0.48, h: 0.08, d: 0.48, color: LEATHER, bevel: 0.015, offset: { y: 0.52 } }),
      box({ w: 0.46, h: 0.5, d: 0.06, color: LEATHER, offset: { y: 0.82, z: -0.18 } }),
      box({ w: 0.06, h: 0.28, d: 0.06, color: WALNUT, offset: { x: -0.24, y: 0.66 } }),
      box({ w: 0.06, h: 0.28, d: 0.06, color: WALNUT, offset: { x: 0.24, y: 0.66 } })
    );
    wood.push(moved(swivel, dx, 0, dz + 0.62));
    wood.push(moved(merge(...turned.splice(0)), dx, 0, dz + 0.62));
    yield* pause(slice);

    // Credenza under the window, coat rack by the door, plant in the near corner.
    const cx = out(-1.45), cz = back - 0.55;
    chunk(1.35, 0.62, 0.42, cx, 0.31, cz, WALNUT, 0.015);
    slab(cx - 0.62, 0.62, cz - 0.16, cx + 0.62, 0.66, cz + 0.16, WALNUT_LT);
    for (const x of [-0.5, 0.5]) slab(cx + x - 0.02, 0.08, cz + 0.2, cx + x + 0.02, 0.58, cz + 0.215, BRASS);
    const rackX = out(1.55), rackZ = 0.375 - front;
    slab(rackX - 0.04, 0, rackZ - 0.04, rackX + 0.04, 1.55, rackZ + 0.04, WALNUT);
    for (const a of [-0.7, 0, 0.7]) {
      const x = rackX + Math.sin(a) * 0.22, z = rackZ + Math.cos(a) * 0.08;
      slab(rackX, 1.42, rackZ, x, 1.46, z, WALNUT_LT);
    }
    const plantX = out(2.02), plantZ = 0.545 - front;
    turned.push(lathe({ profile: [[0.1, 0], [0.16, 0.04], [0.18, 0.22], [0.14, 0.32], [0.16, 0.34]], segments: 8, color: "#d8c7a4" }));
    wood.push(moved(merge(...turned.splice(0)), plantX, 0, plantZ));
    for (const [x, y, z, s] of [[0, 0.7, 0, 0.22], [-0.12, 0.55, 0.06, 0.14], [0.14, 0.6, -0.05, 0.16], [0.02, 0.85, 0.08, 0.12]]) {
      slab(plantX + x - s, y, plantZ + z - s * 0.6, plantX + x + s, y + 0.05, plantZ + z + s * 0.6, "#2f6b3a");
    }
    yield* pause(slice);

    const brassBar = box({ w: 0.5, h: 0.025, d: 0.025, color: BRASS, offset: { x: dx, y: 0.86, z: dz - 0.05 } });
    const stem = box({ w: 0.03, h: 0.12, d: 0.03, color: BRASS, offset: { x: dx, y: 0.8, z: dz - 0.05 } });
    wood.push(brassBar, stem);

    const furniture = noShadow(merge(...wood));
    yield* pause(slice);

    const shade = noShadow(lathe({ profile: [[0.02, 0], [0.1, 0.015], [0.14, 0.11], [0.145, 0.13], [0.03, 0.15]], segments: 8, color: BRASS_LT, emissive: 0.35 }));
    const lampAt = [{ x: dx - 0.22, y: 0.86, z: dz - 0.05 }, { x: dx + 0.22, y: 0.86, z: dz - 0.05 }];

    const phoneAt = { x: dx + 0.42, y: 0.76, z: dz + 0.08 };
    const phone = noShadow(merge(
      box({ w: 0.16, h: 0.05, d: 0.2, color: LEATHER, offset: { y: 0.025 } }),
      box({ w: 0.04, h: 0.03, d: 0.04, color: LEATHER, offset: { x: -0.05, y: 0.065, z: -0.06 } }),
      box({ w: 0.04, h: 0.03, d: 0.04, color: LEATHER, offset: { x: 0.05, y: 0.065, z: -0.06 } })
    ));
    const dial = noShadow(lathe({ profile: [[0.045, 0], [0.045, 0.012], [0.01, 0.012]], segments: 10, color: CREAM, emissive: 0.05 }));
    const handset = noShadow(merge(
      box({ w: 0.035, h: 0.03, d: 0.14, color: LEATHER, offset: { y: 0.02 } }),
      box({ w: 0.05, h: 0.04, d: 0.04, color: LEATHER, offset: { y: 0.03, z: -0.07 } }),
      box({ w: 0.05, h: 0.04, d: 0.04, color: LEATHER, offset: { y: 0.03, z: 0.07 } })
    ));
    yield* pause(slice);

    const glassParts = [
      moved(lathe({ profile: [[0.015, 0], [0.05, 0.02], [0.055, 0.12], [0.03, 0.18], [0.012, 0.2]], segments: 8, color: "#d5ece8" }), cx - 0.28, 0.66, cz),
      moved(lathe({ profile: [[0.028, 0], [0.032, 0.07], [0.03, 0.075]], segments: 8, color: "#d5ece8" }), cx - 0.08, 0.66, cz + 0.04),
      moved(lathe({ profile: [[0.028, 0], [0.032, 0.07], [0.03, 0.075]], segments: 8, color: "#d5ece8" }), cx + 0.02, 0.66, cz - 0.02)
    ];
    const glass = noShadow(merge(...glassParts));
    glass.glass = 0.28;
    yield* pause(slice);

    const wallW = 2 * (dw + 2.4), spanZ = back, wallD = spanZ * 2;
    const grain = boards(wallD, HEIGHT, false), windowBoards = boards(wallW, HEIGHT, true), doorBoards = boards(wallW, HEIGHT, false);
    const sideGeo = () => {
      const verts = [], faces = [];
      quad(-spanZ, 0, -side, spanZ, HEIGHT).push(verts, faces);
      return pictured(grain, verts, faces, [-wallD / 2, 0, wallD, HEIGHT], 0.04);
    };
    const sideBed = sideGeo(), sideRight = sideGeo();
    const backVerts = [], backFaces = [];
    quad(-(dw + 2.4), 0, -back, dw + 2.4, HEIGHT).push(backVerts, backFaces);
    const backGeo = pictured(windowBoards, backVerts, backFaces, [-wallW / 2, 0, wallW, HEIGHT], 0.05);
    const gap = FIT.corridor / 2 - 0.05, doorTop = 3.45;
    const doorVerts = [], doorFaces = [];
    quad(-(dw + 2.4), 0, -front, -gap, HEIGHT).push(doorVerts, doorFaces);
    quad(gap, 0, -front, dw + 2.4, HEIGHT).push(doorVerts, doorFaces);
    quad(-gap, doorTop, -front, gap, HEIGHT).push(doorVerts, doorFaces);
    const doorGeo = pictured(doorBoards, doorVerts, doorFaces, [-wallW / 2, 0, wallW, HEIGHT], 0.04);
    yield* pause(slice);

    const ceil = ceilingPaint(wallW, wallD);
    const cVerts = [-(dw + 2.4), -back, -(HEIGHT - 0.01), dw + 2.4, -back, -(HEIGHT - 0.01), dw + 2.4, back, -(HEIGHT - 0.01), -(dw + 2.4), back, -(HEIGHT - 0.01)];
    const ceiling = pictured(ceil, cVerts, [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.72 }], [-(dw + 2.4), -back, wallW, wallD], 0.72);
    const floorCanvas = floorPaint(wallW, wallD);
    const fVerts = [-(dw + 2.4), -back, 0.01, dw + 2.4, -back, 0.01, dw + 2.4, back, 0.01, -(dw + 2.4), back, 0.01];
    const floor = pictured(floorCanvas, fVerts, [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.06 }], [-(dw + 2.4), -back, wallW, wallD], 0.06);
    const artCanvas = artPaint();
    const artGeo = pictured(artCanvas, [-0.48, -0.34, 0, 0.48, -0.34, 0, 0.48, 0.34, 0, -0.48, 0.34, 0], [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.08 }], [-0.48, -0.34, 0.96, 0.68], 0.08);
    yield* pause(slice);

    const faces = [furniture, glass, shade, phone, dial, handset, sideBed, sideRight, backGeo, doorGeo, ceiling, floor, artGeo].reduce((n, g) => n + g.faces.length, 0);
    return {
      walls: [
        { geometry: sideBed, rotation: { x: 0, y: -Math.PI / 2, z: 0 } },
        { geometry: sideRight, rotation: { x: 0, y: Math.PI / 2, z: 0 } },
        { geometry: backGeo, rotation: { x: 0, y: Math.PI, z: 0 } },
        { geometry: doorGeo, rotation: { x: 0, y: 0, z: 0 } }
      ],
      ceiling: { geometry: ceiling, rotation: { x: Math.PI / 2, y: 0, z: 0 } },
      floor: { geometry: floor, rotation: { x: -Math.PI / 2, y: 0, z: 0 } },
      furniture, glass, shade, lampAt, phone, dial, handset, phoneAt,
      dialAt: { x: 0, y: 0.05, z: 0.02 },
      handsetAt: { x: 0, y: 0.07, z: -0.02 },
      art: { geometry: artGeo, at: { x: cx, y: 1.85, z: back - 0.04 }, yaw: Math.PI },
      picks: [
        { piece: "officeLamp", at: { x: dx, y: 0.95, z: dz - 0.05 }, radius: 0.45 },
        { piece: "officePhone", at: { x: phoneAt.x, y: phoneAt.y + 0.08, z: phoneAt.z }, radius: 0.28 }
      ],
      faces
    };
  });

  BL.headquartersOffice = { FIT, fit, build };
})();
