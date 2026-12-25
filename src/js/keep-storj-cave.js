// Cold Storj's great cave under the iceberg (keep-halls-layout.js `STORJ_CAVE`), drawn as the Ember Den's lower deck
// is (poker-glacier.js `carveGallery`): bays of glacier ice round an oval floor, each a superellipse of clear ice
// looking out on the sea, a column of ice flaring into the vault at every joint, and over them a vault hung with
// icicles. The bay to the west is the tunnel's mouth, an arch cut to its shape. Everything wears the Ember Den's
// frost (poker-ice.js `material`, gl-renderer's `frostSkin`). In the hall's own frame about its middle (`hall.at` in
// from the cave's mouth), the floor at the tunnel's foot.
//
// `hall(lite)` is the ice, built once for each renderer kind: `{ wall, floor, pane }`, and `tunnel(lite)` the tunnel's
// down to it: `{ wall, floor }`. `sea(parent, lite)` stands the
// Ember Den's reef round it (poker-reef.js, without the volcano) under `parent` and returns its `{ update, lid }`.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, { sin, cos, abs, PI, sqrt } = Math, tau = 2 * PI;
  const HL = BL.keepHallsLayout, C = HL.STORJ_CAVE, E = C.entry, H = C.hall;
  // The floor, the top of the wall (where the vault springs) and the vault's crown.
  const Y0 = -E.drop, Y1 = Y0 + H.wall, TOP = Y0 + H.top;
  const rgb = BL.math.hexToRgb, tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k], clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v, smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const blues = ["#0e2548", "#143761", "#1c4979", "#276196", "#387fb3", "#56a2ca", "#8bd6ec", "#ccf4fa"].map(rgb);
  // The Ember Den's frost layers (poker-glacier.js `layered`), over one atlas spanning the whole hall.
  const ROCK = [-37, 1 / 17, 0.94], FLAT = [-37, 1 / 12, 0.48], ATLAS_MIN = [-H.a - 4, Y0 - 12, -H.b - 4], ATLAS_MAX = [H.a + 4, TOP, H.b + 4];
  const frost = (g, lite, flat = false, atlas = null) => {
    BL.pokerIce.material(g, lite); g.castShadow = false;
    const layers = flat ? FLAT : ROCK;
    if (g.imageSurface) { g.imageSurface.atlasMin = atlas ? atlas[0] : ATLAS_MIN; g.imageSurface.atlasMax = atlas ? atlas[1] : ATLAS_MAX; g.frostSkin = 1; g.frostLayers = layers; }
    else if (lite) {
      // The painter has no frost shader: the folds echoed in the facets' colours.
      for (const f of g.faces) {
        const i = f.i[0] * 3, x = g.verts[i], y = g.verts[i + 1], z = g.verts[i + 2];
        const wave = 0.5 + 0.5 * cos(0.65 * x + 1.94 * y + 0.88 * z + 1.65 * sin(0.37 * z - 0.18 * x + 0.55 * y));
        const t = layers[2] * (0.39 * wave ** 3 + 0.38 * (1 - smooth((layers[0] - z) * layers[1])));
        f.color = f.color.map((a, j) => a + (blues[6][j] - a) * t);
      }
    }
    return BL.pokerMarble.staticMesh(g);
  };
  const vert = (g, x, y, z) => M.pushVert(g, x, y, z);
  // A triangle turned to face `toward` (a direction), whichever way its corners were given.
  const N = [0, 0, 0];
  const facing = (g, a, b, c, color, emissive, tx, ty, tz) => {
    const v = g.verts, ax = v[a * 3], ay = v[a * 3 + 1], az = v[a * 3 + 2];
    const ux = v[b * 3] - ax, uy = v[b * 3 + 1] - ay, uz = v[b * 3 + 2] - az, wx = v[c * 3] - ax, wy = v[c * 3 + 1] - ay, wz = v[c * 3 + 2] - az;
    N[0] = uy * wz - uz * wy; N[1] = uz * wx - ux * wz; N[2] = ux * wy - uy * wx;
    M.face(g, N[0] * tx + N[1] * ty + N[2] * tz >= 0 ? [a, b, c] : [a, c, b], color, { emissive });
  };
  // Round the oval: the tunnel's bay (`door` either side of the axis, on the west), then the rest in bays of equal
  // length. `joints` runs from the door's south end round by the east to its north end.
  const BAYS = 15;
  const joints = (() => {
    const d = Math.asin(H.door / H.b), from = PI + d, span = tau - 2 * d, n = 1440, at = [0];
    let px = H.a * cos(from), pz = H.b * sin(from);
    for (let i = 1; i <= n; i++) { const t = from + span * i / n, x = H.a * cos(t), z = H.b * sin(t); at.push(at[i - 1] + Math.hypot(x - px, z - pz)); px = x; pz = z; }
    const out = [];
    for (let k = 0, i = 0; k <= BAYS; k++) {
      const want = at[n] * k / BAYS;
      while (i < n && at[i + 1] < want) i++;
      const t = from + span * (i + (want - at[i]) / ((at[i + 1] - at[i]) || 1)) / n;
      out.push([H.a * cos(t), H.b * sin(t)]);
    }
    return out;
  })();
  // The rim round the vault's foot, `per` points a bay along the wall's line, the tunnel's bay last.
  const rim = (per) => {
    const out = [], ring = [...joints, joints[0]];
    for (let k = 0; k + 1 < ring.length; k++) {
      const [x, z] = ring[k], [X, Z] = ring[k + 1];
      for (let i = 0; i < per; i++) out.push([x + (X - x) * i / per, z + (Z - z) * i / per]);
    }
    return out;
  };
  // A bay of the wall from (x, z) to (X, Z), outward its right hand: the Ember Den's (poker-glacier.js `carveGallery`
  // `bay`), its window's lip of rock, the upper wall rolling over into the vault and a back of rock behind.
  const bay = (rock, pane, x, z, X, Z, n) => {
    const dx = X - x, dz = Z - z, length = Math.hypot(dx, dz), seed = x + z;
    const point = (g, u, v, d) => vert(g, x + dx * u + dz * d / length, Y0 + (Y1 - Y0) * v, z + dz * u - dx * d / length);
    const back = (a, b, c) => M.face(rock, [a, b, c], blues[2], { emissive: 0.48 });
    const centre = point(pane, 0.5, 0.45, 0.72);
    let last;
    for (let i = 0; i <= n; i++) {
      const t = i % n * tau / n, c = cos(t), s = sin(t), edge = 1 / Math.max(abs(c), abs(s));
      const wave = 0.038 * sin(5 * t + seed) + 0.021 * cos(9 * t - seed) + 0.017 * sin(15 * t + z);
      const r = (0.81 + wave) / (abs(c) ** 3 + abs(s) ** 3) ** (1 / 3), chip = sin(19 * t + seed) * 0.5 + 0.5;
      const u = 0.5 + 0.5 * c * r, v = 0.45 + 0.5 * s * r, U = clamp01(0.5 + 0.5 * c * edge), V = clamp01(0.5 + 0.5 * s * edge);
      const cut = (k, d) => point(rock, u + k * (U - u), v + k * (V - v), d);
      const arch = Math.min(1, 4 * U, 4 * (1 - U)), shoulder = arch * (Math.max(0, s) * (3.3 + 1.13 * chip + 0.62 * sin(6 * t + seed)) + Math.max(0, -s) * 0.36);
      const ring = [point(rock, u, v, 0.72), cut(0.35 + 0.13 * chip, 0.15 - 0.08 * shoulder), cut(0.66 + 0.09 * chip, -0.09 - 0.31 * shoulder), cut(0.91, -0.65 * shoulder), cut(1, -shoulder), cut(1, 0)];
      if (shoulder) rock.verts[ring[4] * 3 + 1] += s > 0 ? 0.18 : -0.08;
      const glass = point(pane, u, v, 0.72), depth = 1.82 + 0.46 * chip + 0.24 * sin(t * 5 + seed);
      const behind = [ring[0], cut(0.43, depth * 0.86), cut(0.78, depth), ring[5]];
      if (last) {
        M.face(pane, [centre, last.glass, glass], blues[3], { emissive: 0.35 });
        M.face(pane, [centre, glass, last.glass], blues[3], { emissive: 0.35 });
        for (let j = 1; j < behind.length; j++) { back(last.behind[j - 1], behind[j], last.behind[j]); back(last.behind[j - 1], behind[j - 1], behind[j]); }
        for (let j = 1; j < ring.length; j++) {
          if (j === ring.length - 1 && !shoulder && !last.shoulder) continue;
          const a = last.ring[j - 1], b = last.ring[j], q = ring[j], p = ring[j - 1];
          if (j < ring.length - 1 || last.shoulder) M.face(rock, [a, b, q], blues[2], { emissive: 0.5 });
          if (j < ring.length - 1 || shoulder) M.face(rock, [a, q, p], blues[2], { emissive: 0.5 });
        }
      }
      last = { ring, glass, shoulder, behind };
    }
  };
  // A column of ice at a joint, flaring into the vault (poker-glacier.js `spur`).
  const column = (g, x, z, r, rng, n) => {
    let last;
    for (let j = 0; j <= 10; j++) {
      const t = j / 10, h = Y0 - 0.1 + (Y1 - Y0 + 0.22) * t, row = [];
      for (let i = 0; i < n; i++) {
        const a = i * tau / n + 0.073 * j, w = (0.26 + r * (0.08 * sin(4 * a + j) + 0.24 * rng() + 0.27 * t + 3.48 * t ** 3)) * (1 + 0.16 * cos(3 * a + z));
        row.push(vert(g, x + w * cos(a), h + 0.28 * sin(i + j) * sin(t * PI), z + w * sin(a)));
        if (last && i) { const k = i - 1; M.face(g, [last[k], row[k], row[i]], blues[2], { emissive: 0.48 }); M.face(g, [last[k], row[i], last[i]], blues[3], { emissive: 0.48 }); }
      }
      if (last) { M.face(g, [last[n - 1], row[n - 1], row[0]], blues[2], { emissive: 0.48 }); M.face(g, [last[n - 1], row[0], last[0]], blues[3], { emissive: 0.48 }); }
      last = row;
    }
  };
  // The tunnel's bay: ice from the floor to the vault's foot with an arch cut in it a little inside the tunnel's own
  // shape (so the tunnel's blocks close behind it), and the arch's soffit run back into the tunnel.
  const doorway = (g, steps) => {
    const [x, z] = joints[BAYS], [, Z] = joints[0], half = E.half - 0.35, tall = E.tall - 0.6, deep = 0.9;
    const foot = (zz) => abs(zz) < half ? Y0 + HL.storjEntryRoof(zz / half) * tall / E.tall : Y0;
    for (let i = 0; i < steps; i++) {
      const z0 = z + (Z - z) * i / steps, z1 = z + (Z - z) * (i + 1) / steps, b0 = foot(z0), b1 = foot(z1), chip = 0.12 * sin(i * 1.7);
      const a = vert(g, x - chip, b0, z0), b = vert(g, x - chip, b1, z1), c = vert(g, x, Y1, z1), d = vert(g, x, Y1, z0);
      facing(g, a, b, c, blues[2], 0.5, 1, 0, 0); facing(g, a, c, d, blues[2], 0.5, 1, 0, 0);
      if (b0 === Y0 && b1 === Y0) continue;
      const p = vert(g, x - deep, b0, z0), q = vert(g, x - deep, b1, z1), ty = -1, tz = -(z0 + z1) / 2 / half;
      facing(g, a, b, q, blues[3], 0.45, 0, ty, tz); facing(g, a, q, p, blues[3], 0.45, 0, ty, tz);
    }
  };
  // Rows of points over the rim scaled in toward the middle (`s` 1 at the rim), at the heights `y(s)`, a quad of
  // faces between each two rows turned toward `aim(x, y, z)`'s direction.
  const AIM = [0, 0, 0];
  const shell = (g, ring, rows, y, aim, colorOf, wobble) => {
    let last = null;
    for (const s of rows) {
      const row = s === 0 ? null : ring.map(([x, z], i) => vert(g, x * s, y(s) + wobble * sin(i * 0.7 + s * 9) * s * (1 - s) * 4, z * s));
      const apex = s === 0 ? vert(g, 0, y(0), 0) : -1;
      if (last) for (let i = 0; i < ring.length; i++) {
        const k = (i + 1) % ring.length, color = colorOf(i, s);
        const a = last[i], b = last[k], c = row ? row[k] : apex, d = row ? row[i] : apex, v = g.verts;
        aim((v[a * 3] + v[b * 3] + v[c * 3]) / 3, (v[a * 3 + 1] + v[b * 3 + 1] + v[c * 3 + 1]) / 3, (v[a * 3 + 2] + v[b * 3 + 2] + v[c * 3 + 2]) / 3);
        facing(g, a, b, c, color, 0.42, AIM[0], AIM[1], AIM[2]);
        if (row) facing(g, a, c, d, color, 0.42, AIM[0], AIM[1], AIM[2]);
      }
      last = row;
    }
  };
  const halls = new Map();
  const hall = (lite) => {
    if (halls.has(lite)) return halls.get(lite);
    const rock = M.geometry(), pane = M.geometry(), floor = M.geometry(), rng = BL.math.mulberry32(91573), n = lite ? 24 : 64;
    for (let k = 0; k < BAYS; k++) bay(rock, pane, joints[k][0], joints[k][1], joints[k + 1][0], joints[k + 1][1], n);
    doorway(rock, lite ? 12 : 32);
    for (const [x, z] of joints) column(rock, x, z, 0.9, rng, lite ? 9 : 17);
    // The vault: down-facing, from the wall's top up to its crown, broken by folds, hung with icicles.
    const ring = rim(lite ? 3 : 8), rows = lite ? [1, 0.75, 0.45, 0] : [1, 0.88, 0.74, 0.6, 0.45, 0.3, 0.15, 0];
    const vaultY = (s) => Y1 + (TOP - Y1) * sqrt(1 - s * s);
    shell(rock, ring, rows, vaultY, (x, y, z) => { AIM[0] = -x; AIM[1] = Y0 + 4 - y; AIM[2] = -z; }, (i, s) => blues[(i + Math.round(s * 7)) % 3 ? 3 : 2], 0.7);
    const drips = [];
    for (const s of lite ? [0.75] : [0.88, 0.6, 0.3]) for (let i = 0; i < ring.length; i += lite ? 6 : 5) {
      const [x, z] = ring[i], [X, Z] = ring[(i + 1) % ring.length], y = vaultY(s) - 0.15;
      drips.push(BL.pokerIce.icicles([[x * s, y, z * s], [X * s, y, Z * s]], 4, 1.2 + 1.6 * (1 - s), 7001 + i, lite));
    }
    // Under the floor and the bays, out of sight but through the glass: the berg's keel.
    shell(rock, rim(lite ? 2 : 4), [1.05, 1.03, 0.85, 0.5, 0], (s) => Y0 - (s > 1.04 ? 0.05 : s > 1 ? 3 : s > 0.6 ? 7 : s > 0 ? 9.5 : 10.5),
      (x, y, z) => { AIM[0] = x; AIM[1] = y - (Y0 - 3); AIM[2] = z; }, (i) => blues[i % 2 ? 2 : 1], 0);
    // The floor: one frosted sheet out under the bays.
    shell(floor, rim(lite ? 2 : 6), lite ? [1.04, 0.5, 0] : [1.04, 0.8, 0.55, 0.3, 0], () => Y0,
      () => { AIM[0] = 0; AIM[1] = 1; AIM[2] = 0; }, () => rgb("#284e72"), 0);
    pane.glassOpacity = 0.57; pane.glassGrazing = 0.18;
    const out = { wall: frost(M.merge(rock, ...drips), lite), floor: frost(floor, lite, true), pane: frost(pane, lite) };
    halls.set(lite, out);
    return out;
  };
  // The tunnel down from the mouth (keep-halls-layout.js `STORJ_CAVE.entry`, `storjShape`'s own), in the hall's frame:
  // straight walls of the vault's ice and its round vault over a flat walkway sloping evenly down, rings of jittered
  // points a stride apart, its faces tinted in the hall's bands and turned in toward its middle, icicles down its crown;
  // and the walkway paved in the gate's near-black stone, flagstones in staggered rows on the slope over black mortar; from
  // the mouth's end (`carve.x0`) to the hall's doorway, whose arch closes over its end. The ice's own atlas, its length.
  const tunnels = new Map(), FLAGS = ["#1a1b1e", "#1f2024", "#16171a", "#24252a", "#2a2c30"].map(rgb), MORTAR = rgb("#0b0b0d");
  const tunnel = (lite) => {
    if (tunnels.has(lite)) return tunnels.get(lite);
    const KL = BL.keepLayout, rock = M.geometry(), floor = M.geometry(), drips = [], rng = BL.math.mulberry32(91597);
    const lx0 = C.carve.x0, lx1 = H.at + joints[BAYS][0] + 0.3, n = Math.ceil((lx1 - lx0) / (lite ? 1.6 : 0.8)), across = lite ? 10 : 22;
    const foot = HL.storjEntryFloor, W = lite ? 2 : 4, vault = across - 2 * W;
    let last = null, lastFloor = null;
    for (let r = 0; r <= n; r++) {
      const lx = lx0 + (lx1 - lx0) * r / n, x = lx - H.at, y0 = foot(lx), end = r === 0 || r === n, row = [], ground = [];
      for (let i = 0; i <= across; i++) {
        // Up the right wall, round the vault, down the left: straight walls `side` high, the vault's half-ellipse over.
        const t = Math.PI * clamp01((i - W) / vault), k = i <= W ? -1 : i >= across - W ? 1 : -Math.cos(t);
        const rough = KL.noise(lx * 0.19 + 13, k * E.half * 0.19 + 71) - 0.5, half = E.half + rough * 0.15;
        const rise = i <= W ? E.side * i / W : i >= across - W ? E.side * (across - i) / W : E.side + (E.tall - E.side) * Math.sin(t) + rough * 0.5;
        const y = y0 + rise + (end || i === 0 || i === across ? 0 : (rng() - 0.5) * 0.3);
        row.push(vert(rock, x + (end ? 0 : (rng() - 0.5) * 0.3), y, k * half));
        if (i === 0 || i === across) ground.push(vert(floor, x, y0 + 0.01, k * half));
      }
      if (last) {
        for (let i = 0; i < across; i++) {
          const a = last[i], b = row[i], c = row[i + 1], d = last[i + 1], v = rock.verts, cy = (v[a * 3 + 1] + v[c * 3 + 1]) / 2, cz = (v[a * 3 + 2] + v[c * 3 + 2]) / 2;
          const wave = sin(lx * 0.92 + sin(cz * 0.6) * 2 + cy * 0.4) + 0.46 * cos(lx * 1.9 - 0.21 * cz);
          const band = Math.max(0, Math.min(5, Math.floor(2.4 + 1.55 * wave))), ty = y0 + 3 - cy, tz = -cz;
          facing(rock, a, b, c, tint(blues[band], 0.73 + rng() * 0.42), 0.42, 0, ty, tz);
          facing(rock, a, c, d, tint(blues[band + (rng() > 0.72 ? 1 : 0)], 0.83 + rng() * 0.23), 0.42, 0, ty, tz);
        }
        facing(floor, lastFloor[0], ground[0], ground[1], MORTAR, 0, 0, 1, 0);
        facing(floor, lastFloor[0], ground[1], lastFloor[1], MORTAR, 0, 0, 1, 0);
        // Icicles down the crown, a few strides apart.
        if (r % (lite ? 3 : 4) === 0) { const top = y0 + E.tall - 0.25; drips.push(BL.pokerIce.icicles([[x, top, -1.6], [x, top - 0.2, 1.6]], 4, 1.1, 7301 + r, lite)); }
      }
      last = row; lastFloor = ground;
    }
    // The flags: rows `ROW` long down the slope, each split across into stones a metre or two wide, a joint between
    // them, every corner on the slope itself.
    const ROW = lite ? 2.4 : 1.2, JOINT = 0.05;
    for (let a = lx0; a < lx1 - 1e-6; a += ROW) {
      const b = Math.min(lx1, a + ROW);
      let z = -E.half - rng() * 0.8;
      while (z < E.half) {
        const z1 = Math.min(E.half, z + (lite ? 2.6 : 1.1 + rng() * 0.9)), za = Math.max(-E.half, z);
        const ids = [[a + JOINT, za + JOINT], [a + JOINT, z1 - JOINT], [b - JOINT, z1 - JOINT], [b - JOINT, za + JOINT]].map(([lx, zz]) => vert(floor, lx - H.at, foot(lx) + 0.04, zz));
        const tone = FLAGS[Math.floor(rng() * FLAGS.length)];
        facing(floor, ids[0], ids[1], ids[2], tint(tone, 0.9 + rng() * 0.2), 0, 0, 1, 0);
        facing(floor, ids[0], ids[2], ids[3], tint(tone, 0.9 + rng() * 0.2), 0, 0, 1, 0);
        z = z1;
      }
    }
    const atlas = [[lx0 - H.at - 2, Y0 - 2, -E.half - 2], [lx1 - H.at + 2, E.tall + 2, E.half + 2]];
    const out = { wall: frost(M.merge(rock, ...drips), lite, false, atlas), floor };
    tunnels.set(lite, out);
    return out;
  };
  // Round the way in under the sea the schools keep over the tunnel's blocks (the reef's frame, its water's top at 0).
  const SEA_Y = Y0 + C.sea;
  const CLEAR = { x0: -H.at - 6, x1: E.len + 2 - H.at, z0: -E.half - 3, z1: E.half + 3, y: C.carve.y1 + 2 - SEA_Y };
  const sea = (parent, lite) => {
    const node = S.createNode({ position: { x: 0, y: SEA_Y, z: 0 } });
    S.addChild(parent, node);
    const add = (geometry, x = 0, y = 0, z = 0, ry = 0, sx = 1, sz = 1) => {
      const n = S.createNode({ geometry, position: { x, y, z }, rotation: { x: 0, y: ry, z: 0 } });
      n.scale.x = sx; n.scale.z = sz; S.addChild(node, n); return n;
    };
    const steps = BL.pokerReef.buildSteps(add, lite, null, { west: -H.a, east: H.a, rear: -H.b, front: H.b, den: false, clear: CLEAR });
    let r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  };
  BL.keepStorjCave = Object.freeze({ hall, tunnel, sea });
})();
