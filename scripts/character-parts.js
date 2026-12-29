// Reviewed OBL declarations inserted into cast builders at build time only.
// Whitespace inside each block is part of its source hash.

  const dress = {
      gear(k) {
        const C = colors(k), u = k.u, glow = glowOf(C);
        k.parts.legR.geometry = k.vg(legVox(C, -1), { x: -2 * u, y: -5 * u, z: -2.5 * u }, glow);
        k.parts.legL.geometry = k.vg(legVox(C, 1), { x: -2 * u, y: -5 * u, z: -2.5 * u }, glow);
        const torso = torsoVox(C);
        k.loin = [C.loin, C.loinSpot];
        k.loinFlaps(torso);
        k.parts.torso.geometry = k.vg(torso, { x: -4.5 * u, y: 0, z: -3 * u }, glow);
        const arm = k.vg(armVox(C), { x: -1.5 * u, y: -11 * u, z: -1.5 * u }, glow);
        k.parts.armR.geometry = k.parts.armL.geometry = arm;
        const fingers = k.vg(fingerVox(C), { x: -1.5 * u, y: -u, z: -1.5 * u });
        k.parts.fingersR.geometry = k.parts.fingersL.geometry = fingers;
      },
      club: (k) => BL.models.STYLE === "R" ? { default: BL.heroBody.nunchaku(k.u).handle, rest: { x: 0.24, z: 0 }, carry: { x: 0.95, z: 0 } }
        : { voxels: handleVox(), palette: CHUK_PALETTE, rest: { x: 0.24, z: 0 }, carry: { x: 0.95, z: 0 } },
      tint: (k, palette) => palette.map((rgb, i) => twins.has(i) ? hexToRgb(twins.get(i)) : rgb),
      extras(k) {
        const u = k.u, origin = { x: -u, y: 0, z: -u }, turned = BL.models.STYLE === "R" ? BL.heroBody.nunchaku(u) : null;
        const geometry = turned ? turned.free : voxelGeometry(freeVox(), { unit: u, palette: CHUK_PALETTE, origin });
        k.parts.chuk = createNode({ position: { x: 0, y: turned ? turned.pivot : CHAIN_Y * u, z: 0 }, geometry, skins: { default: geometry } });
        if (turned) { k.parts.chuk.swing = turned.swing; k.parts.chuk.rotation.x = Math.PI - 0.38; }
        addChild(k.parts.club, k.parts.chuk);
        const trail = turned ? turned.pair : voxelGeometry(pairVox(), { unit: u, palette: CHUK_PALETTE, origin: { x: -u, y: -u, z: -u } });
        k.parts.chukTrail = [];
        for (let i = 0; i < CHUK_TRAIL; i++) {
          const ghost = createNode({ geometry: trail, visible: false });
          k.parts.chukTrail.push(ghost);
          addChild(k.parts.armR, ghost);
        }
        k.parts.jetpack = createNode({ position: { x: 0, y: -k.legH, z: 0 }, visible: false });
        k.parts.jetFlame = createNode({ geometry: voxelGeometry(flameVox(), { unit: u, palette: FLAME_PALETTE, origin: { x: -4.5 * u, y: 0, z: -u }, emissive: FLAME_GLOW }), visible: false });
        addChild(k.parts.jetpack, k.parts.jetFlame);
        addChild(k.root, k.parts.jetpack);
      }
  };

  const legVox = (C, side) => {
    const v = makeVox();
    v.fill(0, 3, 4, 4, 0, 3, C.plate);
    v.fill(0, 3, 3, 3, 0, 3, C.dark);
    v.fill(0, 3, 2, 2, 1, 2, C.joint);
    v.fill(0, 3, 0, 1, 0, 5, C.gripLt);
    v.fill(0, 3, 0, 0, 0, 5, C.grip);
    v.fill(0, 3, 1, 1, 4, 5, C.grip);
    v.set(side < 0 ? 0 : 3, 4, 4, C.core);
    return v;
  };

  const armVox = (C) => {
    const v = makeVox();
    v.fill(-1, 3, 9, 10, -1, 3, C.plate);
    v.fill(-1, 3, 10, 10, -1, 3, C.light);
    v.fill(-1, 3, 8, 8, -1, 3, C.joint);
    v.fill(0, 2, 5, 7, 0, 2, C.plate);
    v.fill(0, 2, 4, 4, 0, 2, C.joint);
    v.fill(0, 2, 2, 3, 0, 2, C.plate);
    v.fill(0, 2, 2, 3, 2, 2, C.dark);
    v.fill(-1, 3, 0, 1, -1, 3, C.gripLt);
    v.fill(-1, 3, 0, 0, -1, 3, C.grip);
    v.set(1, 6, 2, C.core);
    return v;
  };

  const torsoVox = (C) => {
    const v = makeVox();
    v.fill(0, 8, 0, 7, 0, 5, C.plate);
    v.fill(0, 8, 7, 7, 0, 5, C.gripLt);
    v.fill(0, 8, 6, 6, 0, 5, C.light);
    for (const y of [2, 3]) {
      for (let z = 0; z <= 5; z++) {
        v.del(0, y, z);
        v.del(8, y, z);
      }
      v.fill(1, 7, y, y, 0, 5, C.joint);
    }
    for (const x of [2, 4, 6]) {
      v.set(x, 2, 5, C.wire);
      v.set(x, 3, 0, C.wire);
    }
    v.fill(3, 5, 4, 5, 5, 5, C.light);
    v.set(4, 5, 5, C.core);
    v.set(4, 4, 5, C.dark);
    v.fill(1, 1, 4, 5, 5, 5, C.dark);
    v.fill(7, 7, 4, 5, 5, 5, C.dark);
    v.fill(0, 8, 1, 1, 0, 5, C.joint);
    v.fill(3, 5, 4, 5, 0, 0, C.gripLt);
    v.fill(1, 2, 4, 5, 0, 0, C.dark);
    v.fill(6, 7, 4, 5, 0, 0, C.dark);
    v.set(4, 6, 0, C.core);
    for (let x = 0; x <= 8; x++) for (let z = 0; z <= 5; z++) for (const y of [0, 1]) {
      if (x === 0 || x === 8 || z === 0 || z === 5) v.set(x, y, z, (x * 3 + y * 5 + z * 7) % 6 === 0 ? C.loinSpot : C.loin);
    }
    return v;
  };

  const handleVox = () => {
    const v = makeVox();
    v.fill(0, 1, 0, 4, 0, 1, STICK);
    v.fill(0, 1, 1, 1, 0, 1, COLLAR);
    v.fill(0, 1, 4, 4, 0, 1, COLLAR);
    v.fill(0, 1, 5, 5, 0, 0, CHAIN);
    v.fill(0, 1, 6, 6, 1, 1, CHAIN);
    return v;
  };

  const flameVox = () => {
    const v = makeVox();
    for (const x of [1, 6]) {
      v.fill(x, x + 1, -2, -1, 0, 1, 1);
      v.fill(x, x + 1, -3, -3, 0, 1, 0);
      v.set(x, -4, 0, 0);
      v.set(x + 1, -4, 1, 0);
    }
    return v;
  };

  const b = (w, h, d, color, x, y, z, emissive) => box({ w, h, d, color, emissive, offset: { x, y, z } });

  const onHead = (k, geo) => addChild(k.parts.head, createNode({ scale: { x: k.h, y: k.h, z: k.h }, geometry: geo }));

  const byH = (make) => {
    const memo = new Map();
    return (h) => {
      if (!memo.has(h)) memo.set(h, make(h / 16));
      return memo.get(h);
    };
  };

  const arms = (k, sleeve, from, hand) => {
    const v = BL.models.makeVox(), s = k.color(sleeve), f = hand ? k.color(hand) : k.skinJ;
    v.fill(-1, 3, 0, 1, -1, 3, f);
    v.fill(0, 2, 2, 7, 0, 2, from <= 7 ? s : k.skinJ);
    if (from > 2 && from <= 7) v.fill(0, 2, 2, from - 1, 0, 2, k.skinJ);
    v.fill(-1, 3, 8, 10, -1, 3, s);
    k.parts.armR.geometry = k.parts.armL.geometry = k.vg(v, { x: -1.5 * k.u, y: -11 * k.u, z: -1.5 * k.u });
  };

  const legs = (k, cloth, boot) => {
    const v = BL.models.makeVox();
    v.fill(0, 3, 2, 4, 0, 3, k.color(cloth));
    v.fill(0, 3, 0, 1, 0, 5, k.color(boot));
    k.parts.legR.geometry = k.parts.legL.geometry = k.vg(v, { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
  };

  const loft = (rings, paint, inner) => {
    const geo = BL.models.geometry(), pts = [], at = [];
    const ring = ([y, hw, hf, hb, c]) => [[hw - c, hf], [hw, hf - c], [hw, -hb + c], [hw - c, -hb], [-hw + c, -hb], [-hw, -hb + c], [-hw, hf - c], [-hw + c, hf]]
      .map(([x, z]) => { pts.push([x, y, z]); return BL.models.pushVert(geo, x, y, z); });
    const quad = (ids, out, c) => {
      const P = ids.map((i) => pts[i]), u = P[1].map((v, k) => v - P[0][k]), w = P[2].map((v, k) => v - P[0][k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const keep = (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0) !== !!inner;
      BL.models.face(geo, keep ? ids : ids.slice().reverse(), BL.math.hexToRgb(c[0]), c[1] || 0);
    };
    const R = rings.map(ring);
    for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, c = paint(r, i);
      if (!c) continue;
      const m = [R[r][i], R[r][j], R[r + 1][j], R[r + 1][i]].map((k) => pts[k]);
      const mid = ((rings[r][2] - rings[r][3]) + (rings[r + 1][2] - rings[r + 1][3])) / 4;
      const cx = m.reduce((s, p) => s + p[0], 0) / 4, cz = m.reduce((s, p) => s + p[2], 0) / 4 - mid;
      quad([R[r][i], R[r][j], R[r + 1][j], R[r + 1][i]], [cx, 0, cz], c);
    }
    const top = R[R.length - 1], cap = paint(R.length - 1, 0);
    if (cap) quad(top, [0, 1, 0], cap);
    return geo;
  };

  const GLYPHS = { B: ["110", "101", "110", "101", "110"], I: ["111", "010", "010", "010", "111"], G: ["01110", "10000", "10111", "10001", "01110"], T: ["111", "010", "010", "010", "010"], C: ["011", "100", "100", "100", "011"], O: ["111", "101", "101", "101", "111"], N: ["10001", "11001", "10101", "10011", "10001"] };

  const CROWN = [[0.355, 0.255, 0.305, 0.2, 0.07], [0.47, 0.255, 0.305, 0.2, 0.07], [0.545, 0.2, 0.25, 0.15, 0.07], [0.575, 0.12, 0.17, 0.08, 0.05]];

  const snapback = (top, side, under, button, text, ink) => {
    const parts = [loft(CROWN, (r, i) => [r === 0 ? side : i % 2 ? top : side]), loft(CROWN.map(([y, hw, hf, hb, c]) => [y, hw - 0.012, hf - 0.012, hb - 0.012, c]), () => [side], true)];
    const brim = (() => {
      const g = BL.models.geometry(), R = BL.math.hexToRgb, W = 0.23, H = 0.028, z0 = 0, z1 = 0.22, wf = 0.2;
      const p = [[-W, -H / 2, z0], [W, -H / 2, z0], [wf, -H / 2, z1], [-wf, -H / 2, z1], [-W, H / 2, z0], [W, H / 2, z0], [wf, H / 2, z1], [-wf, H / 2, z1]].map(([x, y, z]) => BL.models.pushVert(g, x, y, z));
      BL.models.face(g, [p[4], p[7], p[6], p[5]], R(top));
      BL.models.face(g, [p[0], p[1], p[2], p[3]], R(under));
      BL.models.face(g, [p[3], p[2], p[6], p[7]], R(side));
      BL.models.face(g, [p[0], p[3], p[7], p[4]], R(side));
      BL.models.face(g, [p[2], p[1], p[5], p[6]], R(side));
      BL.models.face(g, [p[1], p[0], p[4], p[5]], R(side));
      return g;
    })();
    parts.push(moved(brim, 0, 0.37, 0.27));
    parts.push(b(0.05, 0.025, 0.05, button, 0, 0.59, 0.045));
    parts.push(b(0.2, 0.04, 0.02, "#2a2a2a", 0, 0.4, -0.207), b(0.05, 0.03, 0.025, "#bfbfbf", 0.07, 0.4, -0.212));
    if (text) {
      const px = 0.0088, widthOf = (ch) => (GLYPHS[ch] ? GLYPHS[ch][0].length : 3) + 1;
      let x0 = -([...text].reduce((w, ch) => w + widthOf(ch), 0) - 1) * px / 2;
      for (const ch of text) {
        const g = GLYPHS[ch];
        if (g) g.forEach((row, r) => [...row].forEach((on, cc) => { if (on === "1") parts.push(b(px, px, 0.008, ink, x0 + (cc + 0.5) * px, 0.44 - r * px, 0.307)); }));
        x0 += widthOf(ch) * px;
      }
    }
    return moved(merge(...parts), 0, 0, -0.045);
  };

  const pl = (color, x0, x1, y0, y1, z0, z1) => box({ w: (x1 - x0) * U, h: (y1 - y0) * U, d: (z1 - z0) * U, color, offset: { x: (x0 + x1) / 2 * U, y: (y0 + y1) / 2 * U, z: (z0 + z1) / 2 * U } });

  const belt = (slim, u) => {
    const H = BL.heroBody, T = H.trunk(slim), geo = BL.models.geometry(), d = 0.16;
    const y0 = T.low + 0.15, y1 = y0 + 0.85;
    const oct = (y) => {
      const [hx, hz, cut, cz] = T.ring(y), X = hx + d, Z = hz + d;
      return [[X, Z - cut], [X - cut, Z], [cut - X, Z], [-X, Z - cut], [-X, cut - Z], [cut - X, -Z], [X - cut, -Z], [X, cut - Z]].map(([x, z]) => [x, y, z + cz]);
    };
    const lo = oct(y0), hi = oct(y1);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, mx = (lo[i][0] + lo[j][0]) / 2, mz = (lo[i][2] + lo[j][2]) / 2 - T.ring(y0)[3];
      H.poly(geo, [lo[i], lo[j], hi[j], hi[i]], i % 2 ? "#4f3219" : "#5a3a1e", [mx, 0, mz]);
    }
    const zf = T.face(0, (y0 + y1) / 2, 1) + d + 0.06;
    H.poly(geo, H.rect(-0.62, 0.62, y0 - 0.12, y1 + 0.12, zf), "#c9ccd2", H.FRONT);
    H.poly(geo, H.rect(-0.34, 0.34, y0 + 0.12, y1 - 0.12, zf + 0.02), "#4f3219", H.FRONT);
    H.poly(geo, H.rect(-0.06, 0.06, y0 + 0.12, y1 - 0.12, zf + 0.04), "#9a9da3", H.FRONT);
    for (let i = 0; i < geo.verts.length; i++) geo.verts[i] *= u;
    return geo;
  };

  const plate = (hw, hh, c, y, z, d, color, glow) => {
    const geo = BL.models.geometry(), o = [[hw - c, hh], [hw, hh - c], [hw, -hh + c], [hw - c, -hh], [-hw + c, -hh], [-hw, -hh + c], [-hw, hh - c], [-hw + c, hh]];
    const back = o.map(([x, yy]) => BL.models.pushVert(geo, x, y + yy, z)), front = o.map(([x, yy]) => BL.models.pushVert(geo, x, y + yy, z + d));
    const rgb = BL.math.hexToRgb(color);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; BL.models.face(geo, [back[j], back[i], front[i], front[j]], rgb, glow || 0); }
    BL.models.face(geo, front.slice().reverse(), rgb, glow || 0);
    BL.models.face(geo, back, rgb, glow || 0);
    return geo;
  };

  const SHAPE = [[-0.07, 0.25, 0.29, 0.2, 0.07], [0, 0.3, 0.37, 0.24, 0.09], [0.07, 0.305, 0.375, 0.245, 0.09], [0.36, 0.305, 0.375, 0.245, 0.09], [0.48, 0.26, 0.32, 0.2, 0.09], [0.55, 0.17, 0.22, 0.12, 0.06]];

  const collar = (color, trim) => merge(
    turnedY(lathe({ profile: [[0.25, -0.1], [0.3, -0.09], [0.31, -0.04], [0.27, -0.02], [0.24, -0.03]], segments: 8, color }), Math.PI / 8),
    turnedY(lathe({ profile: [[0.305, -0.075], [0.315, -0.07], [0.315, -0.055], [0.305, -0.05]], segments: 8, color: trim }), Math.PI / 8));

  const twins = new Map();
  let slots = null;
  const fingerVox = (C) => {
    const v = makeVox();
    v.set(0, 1, 4, C.grip);
    v.set(2, 1, 4, C.grip);
    return v;
  };
  const CHUK_PALETTE = [hexToRgb("#17181b"), hexToRgb("#767c85"), hexToRgb("#3b3f45")];
  const STICK = 0, COLLAR = 1, CHAIN = 2;
  const freeVox = () => {
    const v = makeVox();
    v.fill(0, 1, 0, 2, 0, 1, STICK);
    v.fill(0, 1, 0, 0, 0, 1, COLLAR);
    return v;
  };
  const pairVox = () => {
    const v = handleVox();
    v.fill(0, 1, 7, 9, 0, 1, STICK);
    v.fill(0, 1, 7, 7, 0, 1, COLLAR);
    return v;
  };
  const CHUK_TRAIL = 6;
  const CHAIN_Y = 6;
  const FLAME_GLOW = { 0: 1, 1: 1 };
  const AXE = BL.models.STYLE === "R";
  const modelled = () => BL.models.STYLE === "R";
  const U = 1 / 16, P = 0.035;

  const suitLimbs = (k, sleeve, shirt, trouser, trouserDk, shoe) => {
        sleeve.fill(0, 2, 2, 2, 0, 2, shirt);
        sleeve.fill(-1, 3, 0, 1, -1, 3, k.skinJ);
        const sleeveGeo = k.vg(sleeve, { x: -1.5 * k.u, y: -11 * k.u, z: -1.5 * k.u });
        k.parts.armR.geometry = k.parts.armL.geometry = sleeveGeo;
        const leg = (side) => {
          const v = makeVox();
          v.fill(0, 3, 2, 4, 0, 3, (x, y) => y === 2 ? trouserDk : trouser);
          v.fill(0, 3, 0, 1, 0, 5, shoe);
          v.set(side < 0 ? 3 : 0, 0, 6, shoe);
          v.set(side < 0 ? 1 : 2, 0, 6, shoe);
          return v;
        };
        k.parts.legR.geometry = k.vg(leg(-1), { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
        k.parts.legL.geometry = k.vg(leg(1), { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
  };

  const skullVox = (v, C) => {
    v.fill(0, 6, 0, 6, 0, 5, C.shell);
    for (const x of [0, 6]) {
      for (let z = 0; z <= 5; z++) {
        v.del(x, 6, z);
        v.del(x, 0, z);
      }
      for (const z of [0, 5]) v.del(x, 5, z);
    }
    for (const x of [1, 5]) {
      v.del(x, 6, 0);
      v.del(x, 6, 5);
    }
    for (const x of [1, 5]) {
      v.del(x, 0, 0);
      v.del(x, 0, 5);
    }
    v.fill(1, 5, 4, 4, 6, 6, C.shell);
    v.fill(3, 3, 2, 3, 6, 6, C.shell);
    v.set(1, 2, 6, C.shell);
    v.set(5, 2, 6, C.shell);
  };

  const shoeSole = (v, side, sole) => {
          v.fill(0, 3, 0, 0, 0, 5, sole);
          v.set(side < 0 ? 3 : 0, 0, 6, sole);
          v.set(side < 0 ? 1 : 2, 0, 6, sole);
  };
