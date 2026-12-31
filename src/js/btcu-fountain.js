// Founders' Quad. The bronze lip feeds 21 spouts, each with its own landing,
// splash and wavefront. All moving water follows the scene clock.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models;
  const COUNT = 21, TAU = Math.PI * 2, G = 9.81, POOL = 0.79, LIP = 3.96, SPOUT = 4.06, REACH = 2.88;
  const brass = "#f3b955", bronze = "#8c592f", patina = "#387b71";
  const turn = (profile, color, segments = 64) => M.lathe({ profile, color, segments });
  // Individual stones have radial joints. A darker continuous course shows between them.
  const course = (inner, outer, y, h, n, colors, gap) => {
    const mesh = M.geometry(), inks = colors.map(BL.math.hexToRgb);
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n + gap, b = TAU * (i + 1) / n - gap;
      const v = mesh.verts.length / 3;
      for (const level of [y, y + h]) for (const angle of [a, b]) for (const r of [inner, outer])
        M.pushVert(mesh, r * Math.cos(angle), level, r * Math.sin(angle));
      const color = inks[i % inks.length];
      M.face(mesh, [v + 4, v + 6, v + 7, v + 5], color);
      M.face(mesh, [v + 1, v + 5, v + 7, v + 3], color);
      M.face(mesh, [v, v + 2, v + 6, v + 4], color);
      M.face(mesh, [v, v + 4, v + 5, v + 1], color);
      M.face(mesh, [v + 2, v + 3, v + 7, v + 6], color);
    }
    return mesh;
  };
  const basin = () => M.merge(
    turn([[16.65, 0], [16.65, 0.08], [10, 0.08]], "#937156"),
    course(11, 16.5, 0.08, 0.035, 84, ["#d4b18f", "#ddbf96", "#efcf9e", "#dabc98"], 0.0015),
    turn([[15.95, 0.13], [15.64, 0.13]], patina),
    turn([[12.22, 0.13], [12, 0.13]], patina),
    course(13.23, 14.02, 0.12, 0.015, 84, [patina, "#fcda85", "#547879", "#ffdc9a"], 0.004),
    turn([[11, 0.08], [11, 0.29], [10.68, 0.45], [10.68, 0.99], [10.02, 0.99], [10.02, 0.19], [0, 0.19]], "#ad8564"),
    turn([[10.72, 0.53], [10.72, 0.78]], patina),
    turn([[10.76, 0.65], [10.76, 0.7]], brass),
    course(9.93, 10.95, 0.82, 0.3, 64, ["#edd09d", "#f7dda9", "#e3bf8f", "#f4d7af"], 0.002),
    course(2, 9.99, 0.2, 0.045, 84, ["#418e91", "#559c98", "#337e88"], 0.002),
    turn([[9.15, 0.26], [8.9, 0.26], [8.9, 0.245]], "#b0d9ba"),
    turn([[2.6, 0.2], [2.6, 1.04], [2.38, 1.29], [1.62, 1.46], [1.25, 1.92], [1.25, 2.52],
      [2.4, 2.82], [3.4, 3.24], [4, 3.68], [4, 3.93], [3.77, 3.93], [3.55, 3.54], [0, 3.54]], patina, 42),
    turn([[2.48, 1.21], [2.48, 1.3], [2.32, 1.33]], brass),
    turn([[1.42, 1.87], [1.42, 2.58], [1.24, 2.65]], bronze, 21),
    turn([[3.97, 3.59], [4.08, 3.72], [4.08, 3.8], [4, 3.84]], brass),
    turn([[0.65, 3.55], [0.65, 4.02], [0.31, 4.18], [0, 4.18]], bronze, 16));
  const wet = (g, alpha, flow = false) => {
    for (const f of g.faces) f.lake = true;
    g.glass = alpha;
    g.castShadow = false;
    if (flow) g.lakeFlow = new Float32Array([0.71, 0, 0.71, 0, 0, -1, 0, 0]);
    return g;
  };
  // Launch at a fixed vertical velocity. Varying horizontal pressure moves the
  // impact without changing air time. Conservation of flow narrows the falling jet.
  const launch = 1.05, duration = (launch + Math.sqrt(launch * launch + 2 * G * (LIP - POOL))) / G;
  const dropY = t => launch * t - G * t * t / 2;
  const stream = () => wet(M.tube({
    path: u => ({ x: u * REACH, y: dropY(duration * u), z: 0 }),
    radius: u => 0.116 * Math.sqrt(3.2 / Math.hypot(3.2, launch - G * duration * u)),
    colorFn: u => u > 0.78 ? "#a6e8f1" : "#64cee4", rings: 14, segments: 6, emissive: 0.32
  }), 0.77, true);
  const pressureAt = t => 1 + 0.13 * Math.sin(t * 3.7) + 0.075 * Math.sin(t * 8.1);
  const create = ({ root, groundAt, put, block }) => {
    const z = 138, y = groundAt(0, z), pool = put(root, basin(), 0, y, z);
    block(0, z, 22, 22, y + 1.12, true);
    block(0, z, 8.16, 8.16, y + LIP, true);
    const face = wet(turn([[10.04, POOL], [0, POOL]], "#46b3c0"), 0.62);
    put(pool, face, 0, 0, 0);
    put(pool, wet(turn([[4.02, LIP], [0, LIP]], "#65c9cc"), 0.68), 0, 0, 0);
    const nozzle = M.merge(
      M.beam(1.52, 2.52, 0, 3.79, 3.44, 0, 0.16, bronze),
      M.beam(3.79, 3.44, 0, 4.05, 3.87, 0, 0.19, brass),
      M.along(turn([[0.21, 0], [0.21, 0.43], [0.14, 0.43]], brass, 10), 3.67, 3.83, 0, 1, 0.31, 0));
    const flow = stream(), jets = [];
    const ripple = M.torus(1, 0.031, "#c4f5ec", 0.27, 18, 4);
    ripple.castShadow = false;
    const foam = M.merge(...Array.from({ length: 9 }, (_, i) => {
      const a = i * TAU / 9, r = 0.08 + (i % 3) * 0.047;
      return M.moved(turn([[r, -0.04], [r, 0.02], [0, 0.13]], i % 2 ? "#d5fffa" : "#92dede", 5), 0.23 * Math.cos(a), 0, 0.17 * Math.sin(a));
    }));
    foam.castShadow = false;
    for (let i = 0; i < COUNT; i++) {
      const a = TAU * i / COUNT, x = Math.cos(a), s = -Math.sin(a);
      put(pool, nozzle, 0, 0, 0, a);
      const jet = put(pool, flow, x * SPOUT, LIP, s * SPOUT, a);
      jets.push({ x, s, jet, froth: put(pool, foam, 0, POOL, 0, a), ring: put(pool, ripple, 0, POOL, 0) });
    }
    // A continuous upwelling hides the feed pipe. Rounded caps swell through it,
    // burst into beads, then flatten into the bowl as the wave travels out.
    const swell = wet(turn([[1.65, 0], [1.2, 0.16], [0.91, 0.4], [0.64, 0.86],
      [0.42, 1.06], [0, 1.11]], "#77dfea", 18), 0.86, true);
    const spring = put(pool, swell, 0, LIP, 0);
    const cap = wet(M.lathe({ profile: [[1, 0], [0.94, 0.42], [0.76, 0.73], [0.46, 0.93], [0, 1]],
      segments: 10, color: t => t < 0.5 ? "#7be2f3" : t < 0.75 ? "#b7f1fc" : "#e4fffb", emissive: 0.24 }), 0.9, true);
    const bubbles = [];
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4, r = 1.53 * Math.sqrt(i / 19), x = Math.cos(a) * r, s = Math.sin(a) * r;
      const width = 0.68 - 0.24 * r, height = 1.72 - 0.86 * r;
      bubbles.push({ x, s, width, height, rate: 0.71 + (i * 0.211 % 0.34),
        head: put(pool, cap, x, LIP, s), ring: put(pool, ripple, x, LIP, s) });
    }

    // One world-space batch holds the beads on the jets, basin spray and bursts from the spring.
    const perJet = 7, burst = 4, count = COUNT * perJet + burst * bubbles.length;
    const data = new Float32Array(count * 20);
    const drop = turn([[0, -1], [1, 0], [0, 1]], "#ddffff", 4);
    drop.castShadow = false;
    const spray = BL.scene.createNode({ geometry: drop, instanceData: data, instanceCount: count, instanceVersion: 0,
      cullSphere: [0, y + 3, z, 10], fixedInstanceCapacity: true, sightHidden: true });
    BL.scene.addChild(root, spray);
    for (let i = 0; i < count; i++) data[i * 20 + 15] = data[i * 20 + 16] = 1;
    const update = (time, eye) => {
      const close = eye.x ** 2 + (eye.z - z) ** 2 + (eye.y - y) ** 2 < 125 ** 2;
      spray.visible = close;
      const pressure = pressureAt(time);
      let active = COUNT * perJet;
      spring.scale.y = pressure;
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i], phase = (time * b.rate + i * 0.618) % 1;
        const rise = Math.min(1, phase / 0.56), fall = Math.min(1, (1 - phase) / 0.44);
        const lift = rise * rise * (3 - 2 * rise) * fall * fall;
        b.head.scale.y = 0.025 + b.height * lift * pressure;
        b.head.scale.x = b.head.scale.z = b.width * (0.58 + 0.42 * Math.sin(phase * Math.PI));
        b.ring.visible = close && phase > 0.56;
        if (!close) continue;
        const wave = 1 - fall;
        b.ring.scale.x = b.ring.scale.z = b.width + wave * 1.18;
        b.ring.position.y = LIP + 0.018 - 0.055 * wave ** 3;
        // Time since the last crest, including the tail of the previous cycle.
        const age = ((phase + 0.44) % 1) / b.rate;
        const start = b.height * pressureAt(time - age);
        for (let k = 0; k < burst; k++) {
          const h = start + age * (1.2 + 0.34 * k - G * age / 2);
          if (h <= 0) continue;
          const o = active++ * 20, size = Math.min(0.089 - 0.012 * k, h);
          const angle = i * 1.71 + k * 2.4, r = age * (0.68 + 0.32 * k);
          data[o] = data[o + 10] = size;
          data[o + 5] = size * 1.28;
          data[o + 12] = b.x + Math.cos(angle) * r;
          data[o + 13] = y + LIP + h;
          data[o + 14] = z + b.s + Math.sin(angle) * r;
        }
      }
      for (let i = 0; i < COUNT; i++) {
        const j = jets[i], phase = i * 2.4, beat = time * 2.1 + phase;
        const reach = REACH + 0.25 * Math.sin(beat) + 0.085 * Math.cos(beat * 2.7);
        j.jet.scale.x = reach / REACH;
        const x = (SPOUT + reach) * j.x, s = (SPOUT + reach) * j.s;
        j.froth.position.x = x;
        j.froth.position.z = s;
        j.froth.scale.y = 1.16 + 0.53 * Math.sin(beat * 7.3);
        j.ring.visible = close;
        if (!close) continue;
        const wave = (time * 0.84 + i * 0.618) % 1;
        j.ring.scale.x = j.ring.scale.z = 0.2 + 1.12 * wave;
        j.ring.position.x = x;
        j.ring.position.z = s;
        j.ring.position.y = POOL + 0.017 - 0.055 * wave ** 3;
        for (let k = 0; k < perJet; k++) {
          const id = i * perJet + k, o = id * 20;
          let px, py, pz, size;
          if (k < 2) {
            const u = (time / duration + i * 0.37 + k * 0.5) % 1;
            const radius = SPOUT + u * reach;
            px = j.x * radius; pz = j.s * radius;
            py = LIP + dropY(u * duration) + 0.062;
            size = 0.053;
          } else {
            const life = 0.38 + 0.042 * (id % 7), u = (time / life + id * 0.618) % 1;
            const a = id * 2.4 + time * 0.47, r = (0.49 + 0.12 * (id % 5)) * u;
            px = x + Math.cos(a) * r; pz = s + Math.sin(a) * r;
            py = POOL + 0.5 * G * life * life * u * (1 - u);
            size = 0.068 - u * 0.042;
          }
          data[o] = data[o + 10] = size;
          data[o + 5] = size * 1.56;
          data[o + 12] = px; data[o + 13] = y + py; data[o + 14] = z + pz;
        }
      }
      if (close) {
        spray.instanceCount = active;
        spray.instanceVersion++;
      }
    };
    return update;
  };
  BL.btcuFountain = { create };
})();
