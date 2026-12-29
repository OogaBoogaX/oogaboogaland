// The two piranhas of the Hall of Broken Money: deep in the body and narrow across, steel over the back, silver with gold
// flecks down the sides and red under, with a heavy jaw of teeth that fit together and red eyes. The pair patrols the
// hall under the eels, comes round whoever swims near for a look, snapping, and never touches anyone. A tap sends them
// into a frenzy for a few seconds, and so does anything loud. `create` builds a visit's nodes once; `update` writes them
// in place and allocates nothing.
//
// A piranha's own frame: snout toward +z, y 0 along its middle, a metre and a half from snout to tail.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const M = BL.models, { hexToRgb: rgb } = BL.math, { GROTTO, both } = BL.deepModels;
  const { createNode, addChild } = BL.scene;
  const TAU = Math.PI * 2, RINGS = 46, SIDES = 36, NECK = 0.4, ROOT = -0.8, HINGE = Object.freeze({ y: -0.16, z: 0.42 });
  const BACK = rgb("#17323f"), SILVER = rgb("#64878d"), FLECK = rgb("#f0c469"), RED = rgb("#e0371c"), EMBER = rgb("#ff7a2c"), GUM = rgb("#a8323c"), TOOTH = rgb("#fff8e6");
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const grain = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  // Along the body, `[z, half its width, its back, its belly]`, read between smoothly.
  const FORM = [[-0.8, 0.035, 0.09, -0.07], [-0.66, 0.055, 0.12, -0.1], [-0.48, 0.1, 0.23, -0.22], [-0.25, 0.155, 0.37, -0.37], [0, 0.19, 0.45, -0.46], [0.2, 0.205, 0.45, -0.46], [0.4, 0.205, 0.39, -0.4]];
  const read = (rows, z, out) => {
    let k = 0;
    while (k < rows.length - 2 && z > rows[k + 1][0]) k++;
    const a = rows[k], b = rows[k + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), p = rows[Math.max(0, k - 1)], q = rows[Math.min(rows.length - 1, k + 2)];
    for (let i = 1; i < a.length; i++) out[i] = a[i] + 0.5 * t * (b[i] - p[i] + t * (2 * p[i] - 5 * a[i] + 4 * b[i] - q[i] + t * (3 * (a[i] - b[i]) + q[i] - p[i])));
    out[0] = z;
    return out;
  };
  const hide = (y, spot) => {
    const k = clamp((y + 0.2) / 0.16, 0, 1), up = clamp((y - 0.08) / 0.24, 0, 1);
    return spot > 0.88 && k > 0.2 ? FLECK : mix(mix(spot > 0.6 ? EMBER : RED, SILVER, k), BACK, up * 0.92);
  };
  // Its body and fins, a skin of its own for each fish, swept from side to side each frame as it swims. A fin has a side
  // of its own each way, so both are lit.
  const skin = () => {
    const g = M.geometry(), row = [0, 0, 0, 0];
    for (let i = 0; i < RINGS; i++) {
      const [z, w, top, low] = read(FORM, NECK + (ROOT - NECK) * i / (RINGS - 1), row), mid = (top + low) / 2, h = (top - low) / 2;
      for (let k = 0; k < SIDES; k++) { const a = k / SIDES * TAU, s = Math.sin(a), c = Math.cos(a); M.pushVert(g, Math.sign(s) * Math.pow(Math.abs(s), 1.15) * w, mid + c * h, z); }
    }
    for (let i = 0; i < RINGS - 1; i++) for (let k = 0; k < SIDES; k++) {
      const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES, y = (g.verts[a * 3 + 1] + g.verts[b * 3 + 1]) / 2, spot = grain(i + 3, k + 5), gill = (i === 3 || i === 4) && Math.abs(y) < 0.24;
      M.face(g, [a, b, b + SIDES, a + SIDES], gill ? mix(BACK, RED, 0.25) : hide(y, spot), { emissive: gill ? 0.1 : spot > 0.88 ? 0.5 : y < -0.12 ? 0.3 : 0.16 });
    }
    // A fin, ray by ray from its first to its last: `at(t)` gives a ray's root and its tip.
    const fin = (n, at, inner, outer) => {
      for (const s of [1, -1]) for (let k = 0; k < n; k++) {
        const [r0, t0] = at(k / n), [r1, t1] = at((k + 1) / n), v = (p) => M.pushVert(g, s * 0.006, p[0], p[1]), m = (r, t) => [r[0] + (t[0] - r[0]) * 0.55, r[1] + (t[1] - r[1]) * 0.55];
        for (const [a, b, c, d, color, e] of [[r0, r1, m(r1, t1), m(r0, t0), inner, 0.3], [m(r0, t0), m(r1, t1), t1, t0, outer, 0.45]]) { const ids = [v(a), v(b), v(c), v(d)]; M.face(g, s > 0 ? ids : ids.reverse(), k % 2 ? color : mix(color, BACK, 0.3), { emissive: e }); }
      }
    };
    const top = (z) => read(FORM, z, row)[2] - 0.02, low = (z) => read(FORM, z, row)[3] + 0.02;
    fin(9, (t) => { const z = 0.12 - t * 0.5; return [[top(z), z], [top(z) + 0.27 * Math.sin(Math.min(1, t * 2.4 + 0.12) * Math.PI / 2) * (1 - t * 0.62), z - 0.1 - t * 0.1]]; }, BACK, mix(SILVER, BACK, 0.35));
    fin(3, (t) => { const z = -0.54 - t * 0.08; return [[top(z), z], [top(z) + 0.09 - t * 0.04, z - 0.06]]; }, RED, EMBER);
    fin(9, (t) => { const z = -0.14 - t * 0.5; return [[low(z), z], [low(z) - 0.25 * Math.sin(Math.min(1, t * 3 + 0.2) * Math.PI / 2) * (1 - t * 0.7), z - 0.12]]; }, RED, EMBER);
    // The tail, forked.
    fin(14, (t) => { const u = t * 2 - 1, a = Math.abs(u); return [[-u * 0.08 + 0.01, ROOT + 0.04], [-u * 0.46, ROOT - 0.17 - Math.pow(a, 1.3) * 0.3 + (a > 0.9 ? 0.04 : 0)]]; }, mix(BACK, RED, 0.5), RED);
    // Two spare corners hold its bounds open over what it sweeps.
    M.pushVert(g, -0.5, -0.8, -1.4); M.pushVert(g, 0.5, 0.8, 1);
    g.smooth = true; g.dynamic = true; g.revision = 0; g.castShadow = false;
    return g;
  };
  // Half a head, over the mouth (`s` 1) or under it, from rows of `[z, half its width, how far it rises from the lip, the
  // lip]`, with its gums and its teeth, set half a tooth out from the other half's so they shut between one another.
  const half = (s, rows, color, teeth, off) => {
    const g = M.geometry(), N = 24, L = 18, z0 = rows[0][0], z1 = rows[rows.length - 1][0], line = Array.from({ length: L + 1 }, (_, j) => read(rows, z0 + (z1 - z0) * j / L, [0, 0, 0, 0]));
    const at = ([z, w, h, lip], k) => { const a = k / N * Math.PI; return [Math.cos(a) * w, lip + s * Math.pow(Math.sin(a), 0.85) * h, z]; };
    for (let j = 0; j < L; j++) {
      for (let k = 0; k < N; k++) { const p = [at(line[j], k), at(line[j], k + 1), at(line[j + 1], k + 1), at(line[j + 1], k)]; both(g, p, color((p[0][1] + p[2][1]) / 2, grain(j + 11, k + 2)), 0.18); }
      both(g, [at(line[j], 0), at(line[j], N), at(line[j + 1], N), at(line[j + 1], 0)], GUM, 0.3);
    }
    const e = line[L];
    for (let k = 0; k < N; k++) both(g, [at(e, k), at(e, k + 1), [0, e[3], e[0]]], color(e[3] + s * e[2] * 0.5, 0.3), 0.26);
    // The lip runs forward down one side, across the front and back up the other.
    const bite = (u) => { const a = Math.abs(u), q = a < 0.28 ? null : read(line, z1 - (z1 - z0) * 0.8 * (a - 0.28) / 0.72, [0, 0, 0, 0]); return q ? [Math.sign(u) * q[1] * 0.9, q[3], q[0] - 0.005] : [u / 0.28 * e[1] * 0.9, e[3], e[0] - 0.005]; };
    for (let k = 0; k < teeth; k++) {
      const u = ((k + off) / teeth) * 2 - 1, d = 0.82 / teeth, a = bite(clamp(u - d, -1, 1)), b = bite(clamp(u + d, -1, 1)), c = bite(clamp(u, -1, 1)), tall = 0.125 - Math.abs(u) * 0.05, tip = [c[0] * 0.97, c[1] - s * tall, c[2]], back = [c[0] * 0.78, c[1], c[2] - 0.03];
      both(g, [a, b, tip], TOOTH, 0.62); both(g, [a, back, tip], TOOTH, 0.45); both(g, [b, back, tip], TOOTH, 0.45);
    }
    g.castShadow = false;
    return g;
  };
  const head = M.cached(() => {
    const quiet = (g) => { g.castShadow = false; return g; };
    const skull = half(1, [[0.36, 0.2, 0.58, -0.17], [0.5, 0.2, 0.47, -0.13], [0.62, 0.185, 0.37, -0.1], [0.74, 0.155, 0.25, -0.07], [0.83, 0.105, 0.12, -0.05]], (y, spot) => hide(y + 0.06, spot * 0.95), 15, 0.5);
    // Heavier than the skull over it, and past it: the underbite.
    const jaw = half(-1, [[-0.08, 0.198, 0.24, 0], [0.08, 0.2, 0.24, 0.012], [0.22, 0.185, 0.215, 0.03], [0.34, 0.155, 0.175, 0.055], [0.44, 0.11, 0.12, 0.08]], (y, spot) => mix(RED, SILVER, spot * 0.22), 14, 0.5);
    // An eye, domed and turned out from the side of the head: a dark rim, the iris, and the pupil at its crown.
    const bulge = (profile, color, emissive) => M.lathe({ profile, segments: 20, color: () => color, emissive });
    const eye = (x) => M.moved(M.turnedY(M.turnedZ(M.merge(bulge([[0.1, -0.07], [0.1, 0.014], [0.078, 0.026]], "#0b1a22", 0.1), bulge([[0.079, 0.022], [0.064, 0.044], [0.036, 0.058]], "#ff1f18", 1), bulge([[0.037, 0.057], [0.02, 0.063], [0.004, 0.064]], "#100204", 0)), -x * Math.PI / 2), -x * 0.16), x * 0.152, 0.135, 0.585);
    const eyes = M.merge(eye(1), eye(-1));
    // A fin at the side, rooted at the origin and swept back.
    const side = [1, -1].map((s) => { const g = M.geometry(); for (let k = 0; k < 6; k++) { const ray = (t) => [s * (0.3 - t * 0.2), -0.02 - t * 0.1, -0.1 - t * 0.2 - Math.sin(t * Math.PI) * 0.06], a = ray(k / 6), b = ray((k + 1) / 6), y = (t) => [0, 0.05 - t * 0.1, -t * 0.03]; both(g, [y(k / 6), y((k + 1) / 6), b, a], k % 2 ? RED : EMBER, 0.42); } return quiet(g); });
    return { skull, jaw, eyes: quiet(eyes), side };
  });

  const create = ({ root, pick, balcony }) => {
    const H = head(), FLOOR = GROTTO.floor;
    const pair = [0.68, 0.56].map((size, k) => {
      const geometry = skin(), node = createNode({ position: { x: GROTTO.x + (k ? -6 : 6), y: FLOOR + 3.4 + k, z: GROTTO.z }, scale: { x: size, y: size, z: size } });
      const body = createNode({ geometry, sightHidden: true }), skull = createNode({ geometry: H.skull, sightHidden: true }), jaw = createNode({ geometry: H.jaw, position: { x: 0, y: HINGE.y, z: HINGE.z }, sightHidden: true }), eyes = createNode({ geometry: H.eyes, sightHidden: true });
      const sides = H.side.map((g, j) => createNode({ geometry: g, position: { x: j ? -0.185 : 0.185, y: -0.2, z: 0.27 }, sightHidden: true }));
      addChild(node, body, skull, jaw, eyes, ...sides);
      addChild(root, node);
      for (const n of [body, skull, jaw]) pick(n, { kind: "piranha", index: k });
      return { node, geometry, rest: Float32Array.from(geometry.verts), jaw, eyes, sides, size, phase: k * 2.6, way: k ? -1 : 1, beat: k * 3, snap: 0, next: 1 + k, vx: 0, vy: 0, vz: k ? -1 : 1 };
    });
    let time = 0, rage = 0;
    // `p` is the visitor, and `loud` how loud the hall is, 0 to 1.
    const update = (dt, p, loud) => {
      time += dt;
      rage = Math.max(0, rage - dt);
      const wild = rage > 0 ? 1 : loud * 0.5;
      for (let k = 0; k < 2; k++) {
        const f = pair[k], at = f.node.position, other = pair[1 - k].node.position, px = p.x - at.x, py = p.y - at.y, pz = p.z - at.z, far = Math.hypot(px, py, pz);
        // Where it is going: round the hall, or round the visitor for ten seconds in every twenty while they are near.
        const call = rage > 0 || far < 7 && (time + k * 5) % 20 < 10;
        let a = f.way * time * 0.2 + f.phase, gx = GROTTO.x + Math.cos(a) * 6.8, gy = FLOOR + 3.5 + Math.sin(time * 0.35 + f.phase) * 1.2, gz = GROTTO.z + Math.sin(a) * 6.8;
        if (call) { a = f.way * time * (rage > 0 ? 1.7 : 0.75) + f.phase; gx = p.x + Math.cos(a) * 2.9; gy = p.y + 0.3 + Math.sin(time * 1.3 + f.phase) * 0.6; gz = p.z + Math.sin(a) * 2.9; }
        let dx = gx - at.x, dy = gy - at.y, dz = gz - at.z;
        const d = Math.hypot(dx, dy, dz) || 1, pace = Math.min(call ? 2.4 + wild * 3 : 1.5 + wild * 1.2, 0.5 + d * 1.6);
        dx *= pace / d; dy *= pace / d; dz *= pace / d;
        // Kept apart from the visitor, its mate and the music box.
        const shy = (x, y, z, r) => { const l = Math.hypot(x, y, z) || 1, q = l < r ? (r - l) * 4 / l : 0; dx += x * q; dy += y * q; dz += z * q; };
        shy(-px, -py, -pz, 2.1); shy(at.x - other.x, at.y - other.y, at.z - other.z, 1.7);
        if (at.y < FLOOR + 7.2) shy(at.x - GROTTO.x, 0, at.z - GROTTO.z, 3.6);
        const turn = Math.min(1, dt * (call ? 3.4 : 2));
        f.vx += (dx - f.vx) * turn; f.vy += (dy - f.vy) * turn; f.vz += (dz - f.vz) * turn;
        const x = at.x + f.vx * dt, y = clamp(at.y + f.vy * dt, FLOOR + 1.3, FLOOR + 12), z = at.z + f.vz * dt;
        // Inside the ring of gongs, out of the organ's balcony.
        const out = Math.hypot(x - GROTTO.x, z - GROTTO.z), in_ = out > 8.4 ? 8.4 / out : 1, nx = GROTTO.x + (x - GROTTO.x) * in_, nz = GROTTO.z + (z - GROTTO.z) * in_;
        if (!balcony(nx, y, nz, 0.9)) { at.x = nx; at.y = y; at.z = nz; } else { at.y = Math.max(FLOOR + 1.3, at.y - dt); f.vx *= 0.9; f.vz -= dt * 4; }
        // It looks the way it swims, and at the visitor as it passes them.
        const speed = Math.hypot(f.vx, f.vz), look = call && far < 4.5 ? 0.55 : 0, sx = f.vx / (speed || 1) * (1 - look) + px / (far || 1) * look, sz = f.vz / (speed || 1) * (1 - look) + pz / (far || 1) * look, R = f.node.rotation;
        let by = Math.atan2(sx, sz) - R.y;
        by -= Math.round(by / TAU) * TAU;
        const step = by * Math.min(1, dt * 5);
        R.y += step;
        R.x += (clamp(-Math.atan2(f.vy, Math.max(0.6, speed)), -0.6, 0.6) - R.x) * Math.min(1, dt * 3);
        R.z += (clamp(by * -0.5, -0.45, 0.45) - R.z) * Math.min(1, dt * 4);
        // The sweep of its tail, quicker as it goes faster, the head held still.
        f.beat += dt * (4.5 + Math.hypot(speed, f.vy) * 2.6);
        const V = f.geometry.verts, r = f.rest, n = r.length - 6, swing = 0.1 + Math.min(0.08, speed * 0.02), bend = clamp(by, -0.8, 0.8) * 0.16;
        for (let i = 0; i < n; i += 3) { const b = NECK - 0.06 - r[i + 2]; if (b > 0) V[i] = r[i] + b * b * (Math.sin(f.beat - b * 2.6) * swing - bend); }
        f.geometry.revision++;
        for (let j = 0; j < 2; j++) f.sides[j].rotation.z = (j ? -1 : 1) * (-0.2 + Math.sin(f.beat * 0.6 + j) * 0.38);
        // The jaw hangs a little open, and snaps shut in twos and threes.
        f.next -= dt;
        if (f.next <= 0) { f.snap = 0.75; f.next = rage > 0 ? 0.8 : call ? 1.6 + (k + Math.sin(time * 7)) * 0.4 : 5 + Math.sin(time * 5) * 2; }
        f.snap = Math.max(0, f.snap - dt);
        f.jaw.rotation.x = f.snap > 0 ? 0.04 + 0.6 * Math.abs(Math.sin(f.snap / 0.75 * Math.PI * 3)) : 0.2 + 0.05 * Math.sin(time * 1.7 + f.phase);
        f.eyes.glow = 1.1 + 0.15 * Math.sin(time * 2.2 + f.phase) + wild * 0.6;
      }
    };
    return { update, pair, tap() { rage = 4; for (const f of pair) f.next = 0; }, tip: "Piranha · tap it if you dare" };
  };
  BL.deepPiranha = { create };
})();
