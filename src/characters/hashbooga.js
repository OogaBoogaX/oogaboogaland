(() => {
  "use strict";
  const BL = window.BL;
  const { makeVox, geometry, pushVert, face, box, merge, bevelBox, lathe, noShadow } = BL.models;
  const { createNode, addChild } = BL.scene;
  const { hexToRgb } = BL.math;
  const twins = new Map();
  let slots = null;
  const pairs = [];
  const colors = (k) => {
    if (slots) return slots;
    const pair = (from, to) => {
      const slot = k.color(from);
      twins.set(slot, to);
      return slot;
    };
    return slots = {
      tee: pair("#111111", "#f4f1ea"),
      teeDk: pair("#0a0a0a", "#e4e0d8"),
      collar: pair("#262626", "#d0ccc4"),
      denim: pair("#2b4a86", "#e8772e"),
      denimDk: pair("#213a6b", "#c45f1e"),
      belt: k.color("#1a1a1a"),
      buckle: k.color("#b8b8b8"),
      buckleDk: k.color("#8e8e8e"),
      white: k.color("#eeeeee"),
      sole: k.color("#cfcfcf"),
      heel: k.color("#4a4d52")
    };
  };
  const make = BL.models.caveman;
  if (!make.hbTint) {
    const wrap = (traits) => {
      const cave = make(traits);
      if (traits.name === "hashbooga" && cave.tint) {
        for (let i = 0; i < pairs.length; i++) {
          const a = pairs[i][0], b = pairs[i][1];
          if (a && b && a !== b) { cave.tint.set(a, b).set(b, a); a.characterPart = b.characterPart = true; }
        }
      }
      return cave;
    };
    wrap.hbTint = 1;
    BL.models.caveman = wrap;
  }
  const letter = (side) => {
    const g = geometry(), ink = [140, 144, 150], rows = 9, tall = 1.0, cell = tall / rows, wide = 0.85, stem = 0.23, lean = 0.4;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1), y = (0.5 - t) * tall, shift = (0.5 - t) * lean;
      const mid = -wide / 2 + stem * 0.5 + (wide - stem) * t;
      const y0 = y - cell * 0.51, y1 = y + cell * 0.51;
      for (const [from, to] of [[-wide / 2, -wide / 2 + stem], [wide / 2 - stem, wide / 2], [mid - 0.17, mid + 0.17]]) {
        const z0 = -side * (from + shift), z1 = -side * (to + shift);
        const a = pushVert(g, 0, y0, z0), b = pushVert(g, 0, y0, z1), c = pushVert(g, 0, y1, z1), d = pushVert(g, 0, y1, z0);
        face(g, [a, b, c, d], ink);
        face(g, [a, d, c, b], ink);
      }
    }
    g.castShadow = false;
    g.depthOffset = true;
    return g;
  };
  const GAP = [-0.53, -1.9, -0.85], HOLD = 1.4, TILT = [0.38, 0.3];
  const norm = (v) => { const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const AXIS = norm([-Math.sin(TILT[0]), -Math.sin(TILT[1]), -Math.cos(TILT[0]) * Math.cos(TILT[1])]);
  const SIDE = norm([1 - AXIS[0] * AXIS[0], -AXIS[0] * AXIS[1], -AXIS[0] * AXIS[2]]);
  const DEPTH = cross(SIDE, AXIS);
  const seat = (geo, u, shift = 0) => {
    const v = geo.verts, o = [GAP[0] - HOLD * AXIS[0], GAP[1] - HOLD * AXIS[1], GAP[2] - HOLD * AXIS[2]];
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i] / u, y = v[i + 1] / u + shift, z = v[i + 2] / u;
      const hx = o[0] + x * SIDE[0] + y * AXIS[0] + z * DEPTH[0], hy = o[1] + x * SIDE[1] + y * AXIS[1] + z * DEPTH[1], hz = o[2] + x * SIDE[2] + y * AXIS[2] + z * DEPTH[2];
      v[i] = hz * u;
      v[i + 1] = -hx * u;
      v[i + 2] = -hy * u;
    }
    return geo;
  };
  const tipAt = (u) => {
    const g = { verts: [0, 6.7 * u, 0], faces: [], lines: [] };
    seat(g, u);
    return g.verts;
  };
  const jointGeometry = (u) => seat(merge(
    lathe({ profile: [[0.05 * u, -0.05 * u], [0.2 * u, 0.0], [0.26 * u, 0.3 * u], [0.26 * u, 1.55 * u]], segments: 8, color: "#6b4224" }),
    box({ w: 0.62 * u, h: 0.1 * u, d: 0.62 * u, color: "#4a2c16", offset: { y: 0.1 * u } }),
    lathe({ profile: [[0.26 * u, 1.5 * u], [0.3 * u, 1.65 * u], [0.62 * u, 5.55 * u]], segments: 8, color: "#f1ead8" }),
    lathe({ profile: [[0.3 * u, 1.65 * u], [0.62 * u, 5.55 * u]], segments: 8, color: "#e4dbc5" }),
    lathe({ profile: [[0.6 * u, 5.45 * u], [0.68 * u, 5.7 * u], [0.68 * u, 6.0 * u], [0.55 * u, 6.2 * u]], segments: 8, color: "#555555" }),
    lathe({ profile: [[0.55 * u, 6.1 * u], [0.52 * u, 6.4 * u], [0.3 * u, 6.6 * u], [0, 6.75 * u]], segments: 8, color: "#ff5a1f", emissive: 0.85 }),
    box({ w: 0.36 * u, h: 0.16 * u, d: 0.36 * u, color: "#ff8a3d", emissive: 1, offset: { y: 6.5 * u } })
  ), u);
  const SKIN = "#dcae96";
  const openHand = (stock, u) => {
    const { loft, scaled } = BL.heroBody, g = geometry(), v = stock.verts;
    let top = -Infinity;
    for (let i = 1; i < v.length; i += 3) if (v[i] > top) top = v[i];
    const hs = top / (1.88 * u);
    let hx = 0, hz = -Infinity, edge = -Infinity;
    for (let i = 1; i < v.length; i += 3) if (v[i] > top - 1e-6) { hx = Math.max(hx, Math.abs(v[i - 1]) / (hs * u)); hz = Math.max(hz, v[i + 1] / (hs * u)); }
    for (let i = 1; i < v.length; i += 3) if (v[i] > top - 1e-6 && Math.abs(v[i - 1]) / (hs * u) > hx - 1e-6) edge = Math.max(edge, v[i + 1] / (hs * u));
    const b = hz - edge, upper = 1.18, low = 0.01, eased = upper - (1.6 - hx) / 0.58 > low + 0.2, full = eased ? upper - (1.6 - hx) / 0.58 : low;
    loft(g, [[1.88, hx, hz, b], [upper, hx, hz, b], ...(eased ? [[full, 1.6, 1.2, 0.45, 0, -0.1]] : []), [low, 1.6, 1.2, 0.45, 0, -0.1], [-0.4, 1.6, 0.85, 0.4, 0, -0.45], [-0.85, 1.6, 0.46, 0.2, 0, -0.84]], SKIN);
    const finger = (cx, reach) => loft(g, [[-0.7, 0.41, 0.46, 0.17, cx, -0.84], [-2.1, 0.4, 0.44, 0.17, cx, -0.8], [-3.1 - reach, 0.37, 0.4, 0.16, cx, -0.68], [-3.3 - reach, 0.28, 0.3, 0.12, cx, -0.64]], SKIN);
    finger(-1.19, 0);
    finger(0.13, 0.2);
    loft(g, [[-0.05, 0.52, 1.2, 0.35, 1.075, -0.1], [-1.0, 0.52, 1.2, 0.35, 1.075, -0.1], [-1.45, 0.5, 0.8, 0.35, 1.075, -0.1], [-1.58, 0.42, 0.45, 0.2, 1.075, -0.1]], SKIN);
    loft(g, [[0.9, 0.4, 0.4, 0.16, -1.3, 0.85], [-0.3, 0.38, 0.38, 0.16, -1.2, 0.8], [-1.1, 0.32, 0.34, 0.14, -1.0, 0.75], [-1.5, 0.24, 0.26, 0.1, -0.85, 0.7]], SKIN);
    return scaled(g, hs * u);
  };
  const puff = (u, color) => lathe({ profile: [[0, 0], [0.22 * u, 0.1 * u], [0.2 * u, 0.32 * u], [0.1 * u, 0.48 * u], [0, 0.55 * u]], segments: 6, color });
  const smokeGeometry = (u) => noShadow(merge(
    BL.models.moved(puff(u, "#c2c2c2"), 0.06 * u, 0, 0.05 * u),
    BL.models.moved(puff(0.82 * u, "#cccccc"), 0.22 * u, 0.48 * u, -0.1 * u),
    BL.models.moved(puff(0.62 * u, "#d8d8d8"), -0.08 * u, 0.95 * u, 0.16 * u)
  ));
  const frogPet = (k) => {
    const H = BL.heroBody, u = k.u, h = k.h;
    const G = "#4fd45c", D = "#2d9a3c", B = "#eaf6cc", L = "#a4453a", LD = "#7e3029", W = "#f7f5ec", I = "#1a1816", C = "#3aa746";
    const g = geometry();
    H.loft(g, [[0.2, 1.15, 1.05, 0.45, 0, 0.1], [1.2, 1.65, 1.45, 0.6, 0, 0.18], [2.4, 1.7, 1.5, 0.62, 0, 0.15], [3.3, 1.2, 1.15, 0.45, 0, 0.05]], G);
    H.loft(g, [[0.45, 0.9, 0.22, 0.12, 0, 0.95], [1.35, 1.2, 0.26, 0.14, 0, 1.28], [2.25, 1.15, 0.24, 0.14, 0, 1.2], [3.0, 0.7, 0.16, 0.1, 0, 0.85]], B);
    H.loft(g, [[2.85, 1.7, 1.55, 0.6, 0, 0.3], [4.15, 3.05, 2.7, 1.15, 0, 0.55], [5.7, 3.15, 2.8, 1.2, 0, 0.5], [7.0, 2.45, 2.25, 0.95, 0, 0.28], [7.85, 1.1, 1.05, 0.4, 0, 0.06]], G);
    for (const s of [-1, 1]) {
      const cx = s * 1.15, cy = 6.55, cz = 2.15;
      H.loft(g, [[cy - 1.15, 1.15, 1.15, 0.5, cx, cz], [cy - 0.2, 1.35, 1.35, 0.58, cx, cz], [cy + 0.7, 1.2, 1.2, 0.52, cx, cz], [cy + 1.2, 0.4, 0.4, 0.16, cx, cz]], W);
      H.loft(g, [[cy + 0.05, 1.22, 1.22, 0.28, cx, cz + 0.12], [cy + 0.55, 1.28, 1.28, 0.3, cx, cz + 0.18], [cy + 1.15, 0.95, 0.95, 0.22, cx, cz + 0.08], [cy + 1.32, 0.28, 0.28, 0.1, cx, cz]], C);
      const px = cx - 0.42, py = cy - 0.12, pz = cz + 1.05;
      H.loft(g, [[py - 0.38, 0.38, 0.38, 0.16, px, pz], [py, 0.44, 0.44, 0.18, px, pz], [py + 0.38, 0.38, 0.38, 0.16, px, pz]], I);
    }
    const lipP = hexToRgb(L), lipD = hexToRgb(LD);
    const headAt = (y) => {
      const R = [[2.85, 1.7, 1.55, 0.3], [4.15, 3.05, 2.7, 0.55], [5.7, 3.15, 2.8, 0.5], [7, 2.45, 2.25, 0.28]];
      let i = 1;
      while (i < R.length - 1 && y > R[i][0]) i++;
      const a = R[i - 1], b = R[i], t = (y - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    };
    const sit = (x, y, out) => {
      const [hx, hz, cz] = headAt(y), w = Math.min(1, Math.abs(x) / hx), front = cz + hz, z = front - hz * 0.18 * w * w;
      let nx = 0.32 * (x / hx), nz = 1, nl = Math.hypot(nx, nz);
      nx /= nl;
      nz /= nl;
      return { p: [x + nx * out, y, z + nz * out], n: [nx, 0, nz] };
    };
    const puff = (line, ru, rn, taper, out, color) => {
      const N = 8, clear = 0.16, rings = [];
      for (let i = 0; i < line.length; i++) {
        const q = line[i], a = line[Math.max(0, i - 1)].p, b = line[Math.min(line.length - 1, i + 1)].p;
        const T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(T[0], T[1], T[2]) || 1;
        T[0] /= tl;
        T[1] /= tl;
        T[2] /= tl;
        let u = [T[1] * q.n[2] - T[2] * q.n[1], T[2] * q.n[0] - T[0] * q.n[2], T[0] * q.n[1] - T[1] * q.n[0]], ul = Math.hypot(u[0], u[1], u[2]) || 1;
        u = [u[0] / ul, u[1] / ul, u[2] / ul];
        const k = Math.sin(i / (line.length - 1) * Math.PI), au = ru * (taper + (1 - taper) * k), an = rn * (taper + (1 - taper) * k);
        const sMin = Math.max(-0.99, (clear - out) / Math.max(an, 1e-6)), a0 = Math.asin(Math.max(-1, Math.min(1, sMin))), a1 = Math.PI - a0, idx = [];
        for (let j = 0; j <= N; j++) {
          const ang = a0 + (a1 - a0) * (j / N), ca = Math.cos(ang), sa = Math.sin(ang);
          idx.push(pushVert(g, q.p[0] + ca * au * u[0] + sa * an * q.n[0], q.p[1] + ca * au * u[1] + sa * an * q.n[1], q.p[2] + ca * au * u[2] + sa * an * q.n[2]));
        }
        rings.push(idx);
      }
      for (let i = 0; i < rings.length - 1; i++) {
        for (let j = 0; j < N; j++) face(g, [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]], color);
        face(g, [rings[i][0], rings[i + 1][0], rings[i + 1][N], rings[i][N]], color);
      }
      face(g, rings[0], color);
      face(g, rings[rings.length - 1], color);
    };
    const stroke = (yC, yK, half, out, ru, rn, taper, color) => {
      const line = [];
      for (let i = 0; i <= 10; i++) {
        const x = -half + 2 * half * i / 10, w = x / half;
        line.push(sit(x, yC + (yK - yC) * w * w, out));
      }
      puff(line, ru, rn, taper, out, color);
    };
    stroke(5.42, 4.98, 2.55, 0.52, 0.4, 0.52, 0.32, lipP);
    stroke(4.42, 4.16, 2.5, 0.46, 0.36, 0.42, 0.32, lipP);
    stroke(4.9, 4.54, 2.22, 0.86, 0.08, 0.12, 0.45, lipD);
    const node = createNode({ position: { x: 0.62 * h, y: -k.legH, z: -0.18 * h }, geometry: H.scaled(g, u) });
    const fore = H.scaled(H.loft(geometry(), [[0, 0.4, 0.44, 0.16], [-1.35, 0.36, 0.4, 0.14], [-1.85, 0.3, 0.34, 0.12], [-2.2, 0.4, 0.46, 0.14, 0, 0.16]], [D, G, G]), u);
    const hind = H.scaled(H.loft(geometry(), [[0, 0.62, 0.74, 0.24, 0, 0.14], [-1.1, 0.8, 0.9, 0.28, 0, 0.32], [-2.0, 0.52, 0.58, 0.2, 0, 0.14], [-2.5, 0.62, 0.8, 0.22, 0, 0.42]], [D, G, G]), u);
    node.legs = [[-0.95, 1.1], [0.95, 1.1], [-1.25, -1.2], [1.25, -1.2]].map(([x, z], i) => {
      const n = createNode({ position: { x: x * u, y: (i < 2 ? 2.2 : 2.5) * u, z: z * u }, geometry: i < 2 ? fore : hind });
      addChild(node, n);
      return n;
    });
    return node;
  };
  const pocketGeo = (cloth, seam, slit, u) => {
    const B = (w, h, d, color, x, y, z) => box({ w: w * u, h: h * u, d: d * u, color, offset: { x: x * u, y: y * u, z: z * u } });
    return merge(
      B(2.05, 1.85, 0.12, cloth, 0, -0.08, 0.28),
      B(0.12, 1.85, 0.32, cloth, -0.965, -0.08, 0.16),
      B(0.12, 1.85, 0.32, cloth, 0.965, -0.08, 0.16),
      B(2.05, 0.12, 0.32, cloth, 0, -0.965, 0.16),
      B(2.12, 0.1, 0.05, seam, 0, 0.82, 0.35),
      B(2.12, 0.08, 0.05, seam, 0, -0.98, 0.35),
      B(0.08, 1.92, 0.05, seam, -1.02, -0.08, 0.35),
      B(0.08, 1.92, 0.05, seam, 1.02, -0.08, 0.35),
      B(1.72, 0.18, 0.08, slit, 0, 0.78, 0.22)
    );
  };
  const mouseGeo = (u) => {
    const B = (w, h, d, color, x, y, z) => box({ w: w * u, h: h * u, d: d * u, color, offset: { x: x * u, y: y * u, z: z * u } });
    const fur = "#9a9a9e", furDk = "#7c7c82", pink = "#f2a5b5", blush = "#e88a9a", ink = "#1a1a1a";
    const parts = [
      bevelBox({ w: 0.95 * u, h: 0.85 * u, d: 0.85 * u, color: fur, bevel: 0.16 * u, offset: { y: 1.05 * u, z: 0.2 * u } }),
      B(0.32, 0.38, 0.14, furDk, -0.32, 1.52, 0.16),
      B(0.32, 0.38, 0.14, furDk, 0.32, 1.52, 0.16),
      B(0.2, 0.24, 0.08, pink, -0.32, 1.5, 0.26),
      B(0.2, 0.24, 0.08, pink, 0.32, 1.5, 0.26),
      B(0.14, 0.14, 0.08, ink, -0.2, 1.08, 0.6),
      B(0.14, 0.14, 0.08, ink, 0.2, 1.08, 0.6),
      B(0.16, 0.12, 0.1, blush, 0, 0.92, 0.64),
      B(0.3, 0.14, 0.24, fur, -0.48, 0.88, 0.5),
      B(0.3, 0.14, 0.24, fur, 0.48, 0.88, 0.5)
    ];
    for (const s of [-1, 1]) {
      parts.push(B(0.48, 0.05, 0.05, furDk, s * 0.46, 0.96, 0.66));
      parts.push(B(0.44, 0.05, 0.05, furDk, s * 0.44, 0.88, 0.66));
    }
    return merge(...parts);
  };
  const at = (knots, t) => {
    const x = t < 0 ? 0 : t > 1 ? 1 : t;
    let i = 1;
    while (i < knots.length - 1 && x > knots[i][0]) i++;
    const a = knots[i - 1], b = knots[i];
    return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  };
  const WIDE = [[0, 1.56], [0.22, 1.78], [0.42, 1.55], [0.62, 1.34], [0.82, 1.28], [1, 1.22]];
  const FRONT = [[0, 1.14], [0.22, 1.28], [0.45, 1.16], [0.65, 1.22], [0.85, 1.16], [1, 1.06]];
  const BACK = [[0, 0.92], [0.22, 0.94], [0.55, 0.98], [1, 1]];
  const ease = (t) => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return 0.5 - 0.5 * Math.cos(Math.PI * x); };
  const wave = (y, y0, y1, a, b) => a + (b - a) * ease((y - y0) / (y1 - y0));
  const eggW = (y) => y >= 9.2 ? 2.44 : y >= 8.45 ? wave(y, 8.45, 9.2, 5.6, 2.44) : y >= 1.55 ? wave(y, 1.55, 8.45, 6.55, 5.6) : wave(y, -0.4, 1.55, 6.2, 6.55);
  const eggF = (y) => y >= 9.2 ? 2.2 : y >= 8.45 ? wave(y, 8.45, 9.2, 3.4, 2.2) : y >= 1.55 ? wave(y, 1.55, 8.45, 5.55, 3.4) : wave(y, -0.4, 1.55, 4.05, 5.55);
  const ringsOf = (verts, u) => {
    const pts = [];
    for (let i = 0; i < verts.length; i += 3) pts.push([verts[i + 1] / u, Math.abs(verts[i]), verts[i + 2]]);
    const ys = Array.from(new Set(pts.map((p) => Math.round(p[0] * 10) / 10))).sort((a, b) => a - b);
    return ys.map((y) => {
      const r = { y, w: 0, f: -1e9, k: 1e9, m: 1 };
      for (const p of pts) if (Math.abs(p[0] - y) <= 0.45) {
        r.w = Math.max(r.w, p[1]);
        r.f = Math.max(r.f, p[2]);
        r.k = Math.min(r.k, p[2]);
      }
      return r;
    });
  };
  const atRing = (rings, y) => {
    if (y <= rings[0].y) return rings[0];
    if (y >= rings[rings.length - 1].y) return rings[rings.length - 1];
    let i = 1;
    while (i < rings.length - 1 && y > rings[i].y) i++;
    const a = rings[i - 1], b = rings[i], t = (y - a.y) / (b.y - a.y);
    return { w: a.w + (b.w - a.w) * t, f: a.f + (b.f - a.f) * t, k: a.k + (b.k - a.k) * t, m: a.m + (b.m - a.m) * t };
  };
  const dropBelt = (geo, k, tee) => {
    const u = k.u, czOf = (y) => BL.heroBody.trunk(!!k.traits.slim).ring(y)[3] * u;
    const drop = new Set(["26,26,26", "184,184,184", "142,142,142", "138,138,138", "221,221,221"]);
    const n = geo.verts.length / 3, belt = new Uint8Array(n), keep = new Uint8Array(n);
    for (const f of geo.faces) {
      const c = f.color, hit = drop.has(c[0] + "," + c[1] + "," + c[2]);
      if (hit) f.color = tee.slice();
      for (const i of f.i) (hit ? belt : keep)[i] = 1;
    }
    const shirt = [];
    const v = geo.verts;
    for (let i = 0; i < v.length; i += 3) if (!belt[i / 3] || keep[i / 3]) shirt.push(v[i], v[i + 1], v[i + 2]);
    if (!shirt.length) return;
    const rings = ringsOf(shirt, u);
    for (let i = 0; i < v.length; i += 3) if (belt[i / 3] && !keep[i / 3]) {
      const y = v[i + 1] / u, r = atRing(rings, y), cz = czOf(y);
      const dx = v[i], dz = v[i + 2] - cz, rad = Math.hypot(dx, dz);
      if (rad < 1e-9) continue;
      const a = r.w, b = dz >= 0 ? Math.max(r.f - cz, 1e-6) : Math.max(cz - r.k, 1e-6);
      const c = dx / rad, si = dz / rad, out = 1 / Math.sqrt((c * c) / (a * a + 1e-12) + (si * si) / (b * b + 1e-12));
      v[i] = c * out;
      v[i + 2] = cz + si * out;
    }
  };
  const form = (body, k) => {
    const u = k.u, S = BL.heroBody.trunk(!!k.traits.slim);
    const low = S.low, span = S.top - low, verts = body.torso.verts, czOf = (y) => S.ring(y)[3] * u;
    for (let i = 0; i < verts.length; i += 3) {
      const y = verts[i + 1] / u, t = (y - low) / span, s = at(WIDE, t), cz = czOf(y);
      verts[i] *= s;
      verts[i + 2] = cz + (verts[i + 2] - cz) * (verts[i + 2] > cz ? s * at(FRONT, t) : at(BACK, t));
    }
    const box = ringsOf(verts, u);
    for (let i = 0; i < verts.length; i += 3) {
      const y = verts[i + 1] / u, r = atRing(box, y), cz = czOf(y);
      const tw = Math.max(r.w, eggW(y) * u), tf = Math.max(r.f - cz, eggF(y) * u);
      const cap = y > 7.5 ? 1.7 : 1.25, sx = Math.min(cap, tw / Math.max(r.w, 1e-6)), sz = Math.min(1.25, tf / Math.max(r.f - cz, 1e-6));
      verts[i] *= sx;
      if (verts[i + 2] > cz) verts[i + 2] = cz + (verts[i + 2] - cz) * sz;
    }
    const mid = ringsOf(verts, u);
    for (const r of mid) {
      let k = 1;
      for (let i = 0; i < verts.length; i += 3) {
        const y = verts[i + 1] / u;
        if (Math.abs(y - r.y) > 0.45) continue;
        const cz = czOf(y), dx = verts[i], dz = verts[i + 2] - cz;
        if (dz >= 0 && r.w > 0 && r.f - cz > 0) k = Math.max(k, Math.sqrt((dx * dx) / (r.w * r.w) + (dz * dz) / ((r.f - cz) * (r.f - cz))));
      }
      r.m = Math.min(k, 1.28);
    }
    for (let i = 0; i < verts.length; i += 3) {
      const y = verts[i + 1] / u, r = atRing(mid, y), cz = czOf(y), dx = verts[i], dz = verts[i + 2] - cz, rad = Math.hypot(dx, dz);
      const wall = rad > 0.82 * Math.max(r.w, 1e-6);
      if (wall && rad > 0) {
        const front = dz >= 0, a = r.w * r.m, b = front ? Math.max(r.f - cz, 1e-6) * r.m : Math.max(cz - r.k, 1e-6) * Math.min(r.m, 1.05);
        const c = dx / rad, si = dz / rad, rEll = 1 / Math.sqrt((c * c) / (a * a + 1e-12) + (si * si) / (b * b + 1e-12));
        const out = Math.max(rad, rEll);
        verts[i] = c * out;
        verts[i + 2] = cz + si * out;
      }
      if (y <= low + 0.05 && rad > 0) {
        const q = Math.min(1, rad / Math.max(r.w, 1e-6));
        verts[i + 1] = (low - 0.4 * (1 - q * q)) * u;
      }
    }
    body.armX = 7.05 * u;
    const sleeve = body.arm, top = -0.34 * u, join = -1.5 * u;
    const widen = (geo) => {
      const v = geo.verts;
      for (let i = 0; i < v.length; i += 3) if (v[i + 1] > join) {
        const t = (v[i + 1] - join) / (top - join), e = t * t * (3 - 2 * t);
        v[i] += (v[i] < 0 ? -1 : 1) * 0.55 * e * u;
      }
    };
    widen(sleeve);
    if (body.armL && body.armL !== sleeve) widen(body.armL);
    const q = S.lift([2.15, 6.15, S.face(2.15, 6.15, 1)], [0, 0, 1], 0.12);
    const yq = q[1], tq = (yq - low) / span, sq = at(WIDE, tq), czq = czOf(yq);
    let px = q[0] * u * sq, pz = czq + (q[2] * u - czq) * sq * at(FRONT, tq);
    const rb = atRing(box, yq), tw = Math.max(rb.w, eggW(yq) * u), tf = Math.max(rb.f - czq, eggF(yq) * u);
    px *= Math.min(1.25, tw / Math.max(rb.w, 1e-6));
    pz = czq + (pz - czq) * Math.min(1.25, tf / Math.max(rb.f - czq, 1e-6));
    const rm = atRing(mid, yq), rad = Math.hypot(px, pz - czq);
    if (rad > 0) {
      const a = rm.w * rm.m, b = Math.max(rm.f - czq, 1e-6) * rm.m, c = px / rad, si = (pz - czq) / rad;
      const rEll = 1 / Math.sqrt((c * c) / (a * a + 1e-12) + (si * si) / (b * b + 1e-12)), out = Math.max(rad, rEll);
      px = c * out;
      pz = czq + si * out;
    }
    for (const n of k.parts.torso.children) if (n.surface) {
      n.position.x = px;
      n.position.y = yq * u;
      n.position.z = pz;
    }
    return body;
  };
  BL.characters.add({
    handle: "hashbooga",
    display: "Hash Brown",
    joined: 1796523166,
    lastCommit: 1796533565,
    look: {
      build: "normal",
      height: 0.8,
      skin: "#dcae96",
      hair: "#dcae96",
      fur: "#b98470",
      eyeColor: "#1c1512",
      face: "none",
      bald: true,
      hairless: true,
      cleanShaven: true,
      noBrow: true,
      noFlaps: true,
      portrait: { min: [-1, -2, -1], max: [7, 7, 8] }
    },
    voice: {
      poke: "Oh. Hi. Ooga is here, I guess.",
      idle: [
        "Ooga is fine. Ooga is just resting his eyes.",
        "Nice day. Probably. Ooga has not checked.",
        "Shorts are comfy. That is the whole plan.",
        "One tear. Very small tear. Ooga is okay.",
        "Number go up, number go down. Ooga naps.",
        "Walk later. Sit now.",
        "Ooga is not sad. Ooga is just built like this.",
        "Round is a good shape. Ooga checked.",
        "Maybe snack. Maybe not. Ooga will see.",
        "Everything is okay. Mostly. Sort of.",
        "Hello room",
        "You said…!",
        "Good Evening",
        "COOL IT!"
      ]
    },
    dress: {
      torso(k, v) {
        pairs.length = 0;
        const C = colors(k);
        v.fill(0, 8, 0, 2, 0, 5, k.jit(C.denim, C.denimDk, 0.12));
        v.fill(0, 8, 4, 7, 0, 5, k.jit(C.tee, C.teeDk, 0.1));
        v.fill(2, 6, 7, 7, 5, 5, C.collar);
        v.fill(0, 8, 3, 3, 0, 5, C.belt);
        v.fill(3, 5, 3, 3, 5, 5, C.buckle);
        v.set(3, 3, 5, C.buckleDk);
        v.set(5, 3, 5, C.buckleDk);
      },
      gear(k) {
        const C = colors(k), skin = k.skinJ;
        const arm = makeVox();
        arm.fill(-1, 3, 8, 10, -1, 3, k.jit(C.tee, C.teeDk, 0.1));
        arm.fill(-1, 3, 8, 8, -1, 3, C.teeDk);
        arm.fill(0, 2, 2, 7, 0, 2, skin);
        arm.fill(-1, 3, 0, 1, -1, 3, skin);
        const geo = k.vg(arm, { x: -1.5 * k.u, y: -11 * k.u, z: -1.5 * k.u });
        k.parts.armR.geometry = k.parts.armL.geometry = geo;
        const leg = makeVox();
        leg.fill(0, 3, 3, 3, 0, 3, skin);
        leg.fill(0, 3, 4, 4, 0, 3, k.jit(C.denim, C.denimDk, 0.12));
        leg.fill(0, 3, 2, 2, 0, 3, C.white);
        leg.fill(0, 3, 1, 1, 0, 5, C.white);
        leg.fill(0, 3, 0, 0, 0, 5, C.sole);
        leg.fill(0, 3, 1, 1, 0, 0, C.heel);
        const out = k.vg(leg, { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
        k.parts.legR.geometry = k.parts.legL.geometry = out;
        for (const side of [-1, 1]) {
          addChild(k.parts[side < 0 ? "legR" : "legL"], createNode({
            position: { x: side * 1.7 * k.u, y: -5.75 * k.u, z: 0.3 * k.u },
            scale: { x: k.u, y: k.u, z: k.u },
            geometry: letter(side)
          }));
        }
      },
      skull(k, v) {
        const skin = k.skinJ;
        v.fill(0, 6, 0, 5, 0, 5, skin);
        v.fill(1, 5, 0, 1, 6, 6, skin);
        v.fill(-1, -1, 0, 2, 2, 5, skin);
        v.fill(7, 7, 0, 2, 2, 5, skin);
        v.fill(-1, -1, 0, 2, 6, 6, skin);
        v.fill(7, 7, 0, 2, 6, 6, skin);
        for (const x of [-1, 7]) v.fill(x, x, 3, 4, 2, 3, k.P.skinDk);
        for (const x of [0, 1, 2, 3, 4, 5, 6]) {
          v.del(x, 5, 0);
          v.del(x, 5, 1);
        }
        v.del(0, 4, 0);
        v.del(6, 4, 0);
        for (const cx of [1, 5]) v.fill(cx - 1, cx + 1, 6, 6, 3, 4, skin);
        return true;
      },
      eyes(k, v) {
        const lid = k.color("#c99a8a"), lidDk = k.color("#a77c6e"), bag = k.color("#b98470");
        const white = k.color("#e9dfd4"), dark = k.color("#1c1512");
        for (const cx of [1, 5]) {
          v.fill(cx - 1, cx + 1, 4, 5, 5, 5, lid);
          v.fill(cx - 1, cx + 1, 4, 4, 5, 5, lidDk);
          v.set(cx - 1, 3, 5, white);
          v.set(cx + 1, 3, 5, white);
          v.set(cx, 3, 5, dark);
          v.fill(cx - 1, cx + 1, 2, 2, 5, 5, bag);
          k.eyeCells.push([cx, 3]);
        }
        return true;
      },
      mark(k, v) {
        const lip = k.color("#b07a68"), lipDk = k.color("#8d5d4e"), tear = k.color("#99d6e8"), tearHi = k.color("#c9ecf5");
        v.fill(1, 5, 1, 1, 6, 6, lip);
        v.fill(1, 5, 0, 0, 6, 6, lipDk);
        v.set(0, 1, 5, lip);
        v.set(6, 1, 5, lip);
        v.fill(0, 0, 0, 2, 6, 6, tear);
        v.set(0, 2, 6, tearHi);
      },
      club(k) {
        return { default: jointGeometry(k.u), rest: { x: 0.5, z: 0 } };
      },
      extras(k) {
        const u = k.u;
        const pocket = createNode({ geometry: pocketGeo("#2a2a2a", "#3d3d3d", "#141414", u) });
        pocket.surface = true;
        addChild(k.parts.torso, pocket);
        pairs.push([pocket.geometry, pocketGeo("#e8772e", "#c45f1e", "#a84e18", u)]);
        const mouse = createNode({ geometry: mouseGeo(u) });
        mouse.surface = true;
        addChild(k.parts.torso, mouse);
        addChild(k.parts.club, createNode({ position: { x: tipAt(u)[0], y: tipAt(u)[1] + 0.2 * u, z: tipAt(u)[2] }, geometry: smokeGeometry(u) }));
        k.parts.dog = frogPet(k);
        addChild(k.root, k.parts.dog);
      },
      model(k, wear) {
        const wear0 = BL.heroBody.wear;
        let opt = null;
        BL.heroBody.wear = (kit, o) => { opt = o; return wear0(kit, o); };
        const body = wear();
        BL.heroBody.wear = wear0;
        form(body, k);
        if (opt && opt.palette) {
          const paint = { "17,17,17": [244, 241, 234], "10,10,10": [228, 224, 216], "38,38,38": [208, 204, 196], "43,74,134": [232, 119, 46], "33,58,107": [196, 95, 30] };
          const altPal = opt.palette.map((c) => paint[c[0] + "," + c[1] + "," + c[2]] || c);
          const alt = form(wear0(k, { ...opt, palette: altPal }), k);
          dropBelt(alt.torso, k, [244, 241, 234]);
          for (const key of ["torso", "arm", "armL", "forearm", "forearmL", "leg", "legL", "handR"]) {
            if (body[key] && alt[key] && body[key] !== alt[key]) pairs.push([body[key], alt[key]]);
          }
        }
        body.handR = openHand(body.handR, k.u);
        return body;
      },
      tint: (k, palette) => {
        colors(k);
        return palette.map((rgb, i) => twins.has(i) ? hexToRgb(twins.get(i)) : rgb);
      }
    }
  });
})();
