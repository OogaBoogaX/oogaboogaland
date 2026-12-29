// NEW YEAR 2027, temporary (#1861), deferred with new-year.js (`new-year`): twenty-seven seconds of fire over the
// Timechain Sphere at the visitor's own midnight. The block, the count and the confetti work without this file.
// Twelve little pictures of light, painted once and added to the night, so it glows on phones without bloom too. The
// long trails are stars in space; the fine dust between them is painted in showers. Everything is read from the seconds
// since midnight, not stepped forward, so every visitor sees the same show and a page opened midway joins it there.
// One allowance of pieces a frame (`pieces()`, LITE on phones up to FULL), shared between the shells so that a shell is
// thinned, never cut. No lights, no shadows, nothing allocated a frame, and no show or sound under reduced motion.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { geometry, pushVert, face } = BL.models;
  const { createNode, addChild, removeChild } = BL.scene;
  const { mulberry32 } = BL.math;

  const SHOW = 27, FULL = 1800, LITE = 1200, TAU = Math.PI * 2;
  const GOLD = 0, WHITE = 1, BLUE = 2, RED = 3, SILK = 4, GLINT = 5;
  const AMBER = 6, LIGHT = 7, AZURE = 8, ROSE = 9, DUST = 10;
  const clamp = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
  const WAVE = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) WAVE[i] = Math.sin(TAU * i / 1024);

  // The colour of the light outside its white-hot centre. The last two pictures are different showers of sparks.
  const INK = [
    [255, 178, 56], [168, 205, 255], [38, 98, 255], [255, 30, 44],
    [255, 154, 34], [255, 206, 112], [255, 128, 20], [164, 199, 255],
    [22, 70, 255], [255, 15, 30], [255, 184, 72], [255, 224, 160]
  ];

  // Paint once, when the renderer first asks for the picture. The head of a thread is 10% down from the top.
  const paint = (k) => {
    const line = k <= SILK, dust = k >= DUST, w = line ? 32 : 128, h = 128;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(w, h), data = image.data;
    const ink = INK[k], dots = [], rand = mulberry32(270031 + k);
    if (dust) for (let i = 0; i < 84; i++) {
      const angle = TAU * rand(), r = 0.88 * Math.pow(rand(), 0.72), size = 0.0095 + 0.011 * rand();
      dots.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), inv: 1 / (size * size),
        heat: 0.38 + 0.62 * rand(), power: (0.8 + 0.6 * rand()) * (1 - 0.62 * r * r) });
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (2 * i + 1) / w - 1, y = (2 * j + 1) / h - 1, rr = x * x + y * y;
      const edge = clamp((0.94 - Math.max(Math.abs(x), Math.abs(y))) * 10);
      if (!edge) continue;
      let a = 0, hot = 0;
      if (line) {
        const v = (j + 0.5) / h - 0.1, t = clamp(v / 0.82), xx = x * x;
        const head = Math.exp(-v * v * 1050), tip = Math.exp(-v * v * 320);
        const lead = v < 0 ? Math.exp(-v * v * 1260) : 1;
        const fade = lead * (1 - t * t) * (1 - 0.38 * t);
        const spine = Math.exp(-xx * (53 + 47 * t));
        const haze = Math.exp(-xx * 8.5), air = Math.exp(-xx * 3.8);
        a = fade * (1.3 * spine + 0.33 * haze + 0.07 * air);
        if (k === SILK) {
          hot = 0.42 * spine * (1 - t);
          a *= 0.92;
        } else {
          a += head * 0.62 * Math.exp(-xx * 25) + tip * 0.17 * haze;
          hot = clamp(head * 1.65 * Math.exp(-xx * 14) + spine * (k === WHITE ? 0.85 : 0.4) * (1 - t));
        }
      } else if (k === GLINT) {
        // A point of incandescent metal and two much wider, much fainter circles of light.
        a = 1.48 * Math.exp(-rr * 65) + 0.38 * Math.exp(-rr * 13) + 0.09 * Math.exp(-rr * 4.7);
        hot = clamp(1.65 * Math.exp(-rr * 21));
      } else if (!dust) {
        a = 0.66 * Math.exp(-rr * 5.7) + 0.34 * Math.exp(-rr * 23);
        hot = 0.54 * Math.exp(-rr * 37);
      } else if (rr < 0.84) {
        for (let n = 0; n < dots.length; n++) {
          const p = dots[n], dx = x - p.x, dy = y - p.y, r = (dx * dx + dy * dy) * p.inv;
          if (r > 19) continue;
          const f = p.power * (1.28 * Math.exp(-r) + 0.23 * Math.exp(-r * 0.19));
          if (f > a) { a = f; hot = p.heat * Math.exp(-r * 0.45); }
        }
      }
      const o = (j * w + i) * 4;
      data[o] = ink[0] + (255 - ink[0]) * hot;
      data[o + 1] = ink[1] + (255 - ink[1]) * hot;
      data[o + 2] = ink[2] + (255 - ink[2]) * hot;
      data[o + 3] = 255 * clamp(a * edge);
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  };

  const picture = (k) => {
    const g = geometry();
    const v = [pushVert(g, -0.5, -0.5, 0), pushVert(g, 0.5, -0.5, 0),
      pushVert(g, 0.5, 0.5, 0), pushVert(g, -0.5, 0.5, 0)];
    face(g, v, [0, 0, 0], { emissive: 1 });
    g.castShadow = false; g.cutawayPreserve = true; g.fogPierce = 0.95;
    let canvas = null;
    g.imageSurface = { fallback: () => canvas || (canvas = paint(k)), rect: [-0.5, -0.5, 1, 1],
      cutout: true, soft: true, blend: "add", bright: 1 };
    return g;
  };
  const SHAPES = INK.map((ink, i) => picture(i));

  // A prefix of this list still covers the sphere. The other numbers give each star a private clock and a grain
  // of burning metal that it sheds on the way out.
  const DIRS = [], rand = mulberry32(20270101);
  for (let i = 0; i < 1024; i++) {
    const y = 2 * ((0.5 + i * 0.569840291) % 1) - 1, r = Math.sqrt(1 - y * y);
    const angle = TAU * i * 0.754877666, f = rand(), q = rand(), j = rand(), drop = 0.18 + 1.26 * j;
    DIRS.push({ x: r * Math.cos(angle), y, z: r * Math.sin(angle), f, q, j, drop,
      grain: 1 - Math.exp(-1.65 * drop), phase: rand() * 1024, speed: 1150 + 1900 * rand() });
  }

  // The set pieces: the year, a goat for the lunar calendar's animal of 2027, and a ₿. Follow a pen, keeping the lights equally
  // far apart through the bends. Two numbers draw a straight line, six a cubic. The year is a string of lights; the goat
  // also keeps the stroke between successive lights.
  const YEAR = [], GOAT = [], COIN = [];
  const pen = (list, offset, mirror, tag, x, y, ...curves) => {
    const step = list === YEAR ? 0.57 : 1.03;
    let px = x, py = y;
    const mark = (a, b) => {
      list.push({ x: offset + mirror * a, y: b, dx: mirror * (a - px), dy: b - py, tag,
        f: rand(), q: rand(), j: rand(), phase: rand() * 1024 });
      px = a; py = b;
    };
    if (list === YEAR) mark(x, y);
    for (const c of curves) {
      const straight = c.length === 2, ex = c[c.length - 2], ey = c[c.length - 1];
      for (let i = 1; i <= 96; i++) {
        const t = i / 96, u = 1 - t;
        const a = straight ? x + (ex - x) * t : u * u * u * x + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * ex;
        const b = straight ? y + (ey - y) * t : u * u * u * y + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * ey;
        const dx = a - px, dy = b - py;
        if (dx * dx + dy * dy >= step * step) mark(a, b);
      }
      x = ex; y = ey;
    }
    const dx = x - px, dy = y - py;
    if (dx * dx + dy * dy > step * step * 0.13) mark(x, y);
  };

  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 9.65;
    if (i === 1) pen(YEAR, x, 1, 0, 0, 6.1,
      [4.8, 6.1, 4.8, -6.1, 0, -6.1], [-4.8, -6.1, -4.8, 6.1, 0, 6.1]);
    else if (i === 3) pen(YEAR, x, 1, 0, -3.65, 5.9, [3.65, 5.9],
      [1.2, 2.5, -1.4, -1.6, -1.85, -6]);
    else pen(YEAR, x, 1, 0, -3.55, 3.35,
      [-2.7, 7.6, 3.75, 6.8, 3.55, 3.05], [3.4, 0.4, -2.3, -2.3, -3.65, -5.9], [3.75, -5.9]);
  }

  // The two great curls, the edge inside the horn, the ears, cheek, brow, eye, nose and pointed beard.
  for (const m of [-1, 1]) {
    pen(GOAT, 0, m, 1, 1.5, 5.1,
      [3.1, 12.4, 7.2, 17.2, 12.6, 15.8], [19.2, 14.1, 18.2, 5.2, 13.4, 4.6],
      [9.1, 4, 8.5, 9.8, 12, 10.1], [13.9, 10.5, 14.5, 8.5, 13.2, 7.9]);
    pen(GOAT, 0, m, 0, 13.2, 7.9,
      [12.1, 8.6, 11.9, 6.5, 13.7, 6.9], [16.8, 7.7, 15.1, 13.4, 11.4, 12.9],
      [7.7, 12.4, 7.7, 6.8, 4.8, 3.6]);
    pen(GOAT, 0, m, 0, 0, 5.2,
      [3.3, 5.7, 5.2, 4.2, 5.8, 1.1], [6.6, -2.1, 3.4, -5.4, 3, -8.9],
      [2.9, -11.1, 1.6, -12, 0, -12]);
    pen(GOAT, 0, m, 0, 5.8, 1.1,
      [9, 4.1, 11.6, 1.5, 15.7, 2.3], [13, -1.4, 10.1, -4.2, 5.6, -2.2]);
    pen(GOAT, 0, m, 3, 7.2, -0.9, [8.8, 0.2, 10.2, 0.6, 12, 0.5]);
    pen(GOAT, 0, m, 0, 1.3, -0.3, [2.1, 1.1, 3.8, 1.35, 4.8, 0.8]);
    pen(GOAT, 0, m, 2, 1.95, -1.2, [2.9, -2.4, 3.9, -2.1, 4.35, -0.95]);
    pen(GOAT, 0, m, 0, 0, -9.7, [0.45, -8.9, 1.3, -9.65, 1.8, -8.65]);
    pen(GOAT, 0, m, 3, 0, -10.9, [1.2, -10.6, 1.9, -11.15, 2.55, -10.45]);
    pen(GOAT, 0, m, 0, 2.3, -11.2, [4.7, -14.6, 1.7, -18.4, 0.35, -23.4]);
    pen(GOAT, 0, m, 3, 1.2, -12.9, [2.3, -15, 1, -17.6, 0.15, -20.4]);
  }
  pen(GOAT, 0, 1, 0, 0, -9.7, [0, -10.9]);

  // The ₿, drawn as its edge: the letter, its two windows, and the four stubs of its strokes.
  pen(COIN, 0, 1, 0, -6.2, 8.6, [1.6, 8.6], [7, 8.6, 7.2, 1.6, 3.6, 0.5], [8.8, -0.6, 8.4, -8.6, 1.8, -8.6], [-6.2, -8.6],
    [-6.2, -6.2], [-4.2, -6.2], [-4.2, 6.2], [-6.2, 6.2], [-6.2, 8.6]);
  pen(COIN, 0, 1, 0, -1.4, 6, [1.2, 6], [3.9, 6, 3.9, 1.7, 1.2, 1.7], [-1.4, 1.7], [-1.4, 6]);
  pen(COIN, 0, 1, 0, -1.4, -0.9, [1.5, -0.9], [4.8, -0.9, 4.8, -6, 1.5, -6], [-1.4, -6], [-1.4, -0.9]);
  for (const x of [-2.7, 1.1]) for (const y of [1, -1]) pen(COIN, 0, 1, 0, x, 8.6 * y, [x, 11.6 * y], [x + 1.8, 11.6 * y], [x + 1.8, 8.6 * y]);

  // Which piece, when it opens, how long it stands before it comes apart, metres either side, height, size.
  const SIGNS = [
    [YEAR, 0, 2.66, 0, 93, 1.44], [COIN, 7.5, 1.75, -18, 70, 1.42], [COIN, 7.75, 1.7, 18, 70, 1.42],
    [GOAT, 13.72, 3.39, 0, 75, 1.34], [COIN, 23.75, 1.85, 0, 86, 2.15]
  ].map(([list, at, stay, side, height, size]) => ({ list, at, stay, side, height, size, life: stay + (list === YEAR ? 1.99 : list === GOAT ? 2.92 : 1.3) }));

  // Break, metres either side, height, radius, colour, life, time on the way up.
  // Gold is a weeping crown, white a crackling shell. Blue and red open around a second, smaller flower.
  const CUES = [
    [0, 0, 55, 31, GOLD, 4.8, 0],
    [1.55, -20, 62, 19, WHITE, 3.7, 1.55], [1.80, 20, 62, 19, WHITE, 3.7, 1.70],
    [4.05, -7, 80, 34, BLUE, 2.75, 1.42], [5.3, 7, 73, 33, RED, 2.62, 1.4],
    [6.05, -23, 57, 17, RED, 1.9, 1.1], [6.25, 23, 57, 17, BLUE, 1.9, 1.1],
    // The two that open into a ₿, in a sky kept clear for them.
    [7.5, -18, 70, 9, GOLD, 1.3, 1.25], [7.75, 18, 70, 9, GOLD, 1.3, 1.25],
    [9.75, 0, 85, 37, WHITE, 4.9, 1.55],
    [10.70, -17, 61, 23, WHITE, 4.5, 1.32], [11.04, 17, 61, 23, WHITE, 4.45, 1.32],
    [12.12, 0, 66, 18, WHITE, 2.95, 1.10],
    [14.78, -22, 50, 12, GOLD, 2.85, 1.10], [14.94, 22, 50, 12, GOLD, 2.85, 1.10],
    // The finale. A quick volley walks in from both edges while the last embers of the animal are still in the air.
    [18.30, -26, 50, 15, RED, 1.9, 0.95], [18.48, 26, 50, 15, RED, 1.9, 0.95],
    [18.68, -16, 62, 16, WHITE, 2.2, 0.95], [18.86, 16, 62, 16, WHITE, 2.2, 0.95],
    [19.06, -26, 76, 17, BLUE, 1.9, 1], [19.22, 26, 76, 17, BLUE, 1.9, 1], [19.40, 0, 88, 20, RED, 2, 1.05],
    // Three crowns at once, and a second volley straight through them.
    [19.95, -21, 58, 28, GOLD, 4.2, 1.3], [19.95, 21, 58, 28, GOLD, 4.2, 1.3], [20.15, 0, 84, 42, GOLD, 4.9, 1.4],
    [20.85, -25, 80, 19, RED, 1.9, 1], [21.00, 25, 80, 19, BLUE, 1.9, 1], [21.18, 0, 58, 21, WHITE, 2.6, 1],
    [21.38, -19, 64, 19, BLUE, 1.9, 1], [21.54, 19, 64, 19, RED, 1.9, 1],
    [21.80, -20, 82, 30, WHITE, 3.6, 1.2], [21.95, 20, 82, 30, WHITE, 3.6, 1.2],
    [22.20, -28, 54, 15, RED, 1.7, 0.9], [22.32, 28, 54, 15, RED, 1.7, 0.9],
    // The last one: every bang together, then gold and glitter over the whole sky, falling to the ball.
    [22.80, 0, 86, 60, GOLD, 4.2, 1.5], [22.80, -26, 54, 22, GOLD, 3.6, 1.3], [22.80, 26, 54, 22, GOLD, 3.6, 1.3],
    [22.86, 0, 84, 46, WHITE, 4.1, 1.35],
    [23.75, 0, 86, 8, WHITE, 1, 1.1]
  ];

  // When the first comet of the finale's fans goes up and how many follow, eleven a second; when the last sparks begin.
  const FAN = 18.2, FANS = 60, LAST = 22.95;

  // The bangs: one looped noise through six filters, each reused. Sound reaches the island after the light.
  const LONG = [0.32, 0.95, 0.72], LOUD = [0.16, 0.42, 0.1];
  const HIGH = [340, 1500, 6200], LOW = [85, 55, 1200];
  // Opening them takes a phone a while, so that is done this many seconds before midnight, not in its frame.
  const EARLY = 2;
  const ignore = () => {};
  const bangs = () => {
    let ctx = null, channel = null, noise = null, refused = false;
    const pool = [];
    const open = () => {
      if (ctx || refused) return;
      try { ctx = new AudioContext(); } catch { refused = true; return; }
      if (ctx.state === "suspended") ctx.resume().catch(ignore);
      channel = BL.sound.channel("newblock");
      const soft = ctx.createDynamicsCompressor();
      soft.threshold.value = -20; soft.ratio.value = 8; soft.connect(channel.node(ctx));
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
      const noiseRand = mulberry32(2027);
      for (let i = 0; i < data.length; i++) data[i] = noiseRand() * 2 - 1;
      noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
      for (let i = 0; i < 6; i++) {
        const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
        filter.type = "lowpass"; gain.gain.value = 0;
        noise.connect(filter).connect(gain).connect(soft);
        pool.push({ tone: filter.frequency, level: gain.gain, free: 0 });
      }
      noise.start();
      document.addEventListener("visibilitychange", hidden);
    };
    // A hidden tab draws no frames, so `update` cannot close it there.
    const hidden = () => { if (document.hidden) close(); };
    const play = (kind, distance) => {
      if (!ctx) return;
      const at = ctx.currentTime + 0.012 + distance / 340;
      let i = 0;
      while (i < pool.length && pool[i].free > at) i++;
      if (i === pool.length) return;
      const voice = pool[i], tone = voice.tone, level = voice.level, long = LONG[kind];
      const loud = LOUD[kind] / (1 + distance / 105);
      voice.free = at + long + 0.02;
      tone.setValueAtTime(HIGH[kind], at);
      tone.exponentialRampToValueAtTime(LOW[kind], at + long * 0.7);
      level.setValueAtTime(0.00001, at);
      if (kind === 2) for (let j = 0; j < 8; j++) {
        level.linearRampToValueAtTime(loud * (1 - 0.065 * j), at + j * 0.08 + 0.003);
        level.exponentialRampToValueAtTime(0.00001, at + j * 0.08 + 0.057);
      } else {
        level.linearRampToValueAtTime(loud, at + 0.009);
        level.exponentialRampToValueAtTime(0.00001, at + long);
      }
      level.setValueAtTime(0, at + long + 0.01);
    };
    const close = () => {
      if (!ctx) return;
      document.removeEventListener("visibilitychange", hidden);
      noise.stop(); channel.release(); ctx.close().catch(ignore);
      ctx = null; pool.length = 0;
    };
    return { open, play, close };
  };

  /** `pieces()` is the whole sky's allowance. `since` is seconds since the visitor's midnight. */
  const create = ({ root, camera, place, pieces, reduced }) => {
    const far = Math.hypot(place.x, place.z), start = camera.position;
    const ax = far ? place.x : place.x - start.x, az = far ? place.z : place.z - start.z;
    const inv = 1 / (Math.hypot(ax, az) || 1), ox = ax * inv, oz = az * inv;
    const cx = place.x + ox * 27, cz = place.z + oz * 27, floor = place.y + 4;
    const sound = bangs();
    const shells = CUES.map(([t, side, y, r, c, life, rise], i) => {
      const turn = i * 2.399963, crown = c === GOLD, glitter = c === WHITE;
      const fall = crown ? (y - 31) / (life * life) : glitter ? (y - 34) / (life * life) : 1.65;
      return { t, side, x: cx + oz * side, y, z: cz - ox * side, r, c, life, rise, fall,
        base: i * 83, cos: Math.cos(turn), sin: Math.sin(turn), drag: crown ? 1.16 : glitter ? 1.65 : 2.02,
        weight: 0, launch: side ? (t < 3 ? -side * 0.95 : side * 0.24) : (i & 1 ? -7 : 7) };
    });
    const group = createNode({ visible: false });
    const batches = SHAPES.map((g) => createNode({ geometry: g, instanceData: new Float32Array(FULL * 20),
      instanceCount: 0, instanceVersion: 0, fixedInstanceCapacity: true, sightHidden: true, visible: false }));
    addChild(group, ...batches);
    addChild(root, group);

    let before = NaN, sparks = 0, limit = 0, grade = 0, dead = false;
    let ex = 0, ey = 0, ez = 0;

    // A thread ends at the given point. Project its tail onto the plane through its head facing the eye.
    // Across = path cross sight; along = sight cross across. Even a star coming straight at us has a face.
    const put = (k, x, y, z, w, opacity, dx = 0, dy = 0, dz = 0, turn = 0) => {
      if (opacity <= 0.002 || w <= 0.001 || sparks >= limit) return;
      let nx = ex - x, ny = ey - y, nz = ez - z;
      const distance = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (distance < 0.001) return;
      const inv = 1 / distance;
      nx *= inv; ny *= inv; nz *= inv;
      let rx = 0, ry = 0, rz = 0, length = w, shift = 0;
      if (k <= SILK) {
        rx = dy * nz - dz * ny; ry = dz * nx - dx * nz; rz = dx * ny - dy * nx;
        const cross = Math.sqrt(rx * rx + ry * ry + rz * rz);
        if (cross > w * 1.2) {
          const f = 1 / cross;
          rx *= f; ry *= f; rz *= f; w *= Math.min(1, 0.5 + cross / w * 0.1);
          const depth = distance + dx * nx + dy * ny + dz * nz;
          length = cross * distance / Math.max(0.01, depth) / (k === SILK || k === GOLD ? 0.61 : 0.72);
          shift = 0.4;
        } else {
          if (k === SILK) return;
          k = k >= BLUE ? AMBER + k : GLINT;
          w *= 1.05; length = w;
        }
      }
      if (k > SILK) {
        const flat = Math.sqrt(nx * nx + nz * nz);
        const a = flat > 0.00001 ? nz / flat : 1, b = flat > 0.00001 ? -nx / flat : 0;
        const sn = WAVE[turn & 1023], cs = WAVE[(turn + 256) & 1023];
        rx = a * cs + ny * b * sn;
        ry = (nz * a - nx * b) * sn;
        rz = b * cs - ny * a * sn;
      }
      const ux = (ny * rz - nz * ry) * length, uy = (nz * rx - nx * rz) * length;
      const uz = (nx * ry - ny * rx) * length;
      const node = batches[k], d = node.instanceData, o = node.instanceCount++ * 20;
      d[o] = rx * w; d[o + 1] = ry * w; d[o + 2] = rz * w; d[o + 3] = 0;
      d[o + 4] = ux; d[o + 5] = uy; d[o + 6] = uz; d[o + 7] = 0;
      d[o + 8] = nx; d[o + 9] = ny; d[o + 10] = nz; d[o + 11] = 0;
      d[o + 12] = x - shift * ux; d[o + 13] = y - shift * uy; d[o + 14] = z - shift * uz;
      d[o + 15] = 1; d[o + 16] = 0; d[o + 17] = 0; d[o + 18] = -1 - clamp(opacity); d[o + 19] = 0;
      sparks++;
    };

    // A rising comet, its cooling wake and the little sparks that fall out of the wake.
    const lift = (s, age) => {
      const u = 1 + age / s.rise, travel = s.side - s.launch, height = s.y - floor;
      const side = s.launch + travel * u, x = cx + oz * side, z = cz - ox * side;
      const y = floor + height * u * (1.53 - 0.53 * u), light = clamp(u * 12);
      for (let i = 0; i < 3; i++) {
        const a = Math.max(0, u - i * 0.105), b = Math.max(0, a - 0.105);
        const h = height * a * (1.53 - 0.53 * a), ds = travel * (a - b);
        const offset = s.launch + travel * a;
        put(i ? SILK : GOLD, cx + oz * offset, floor + h, cz - ox * offset,
          1.87 - 0.29 * i, light * (1 - i * 0.3), oz * ds, h - height * b * (1.53 - 0.53 * b), -ox * ds);
      }
      put(GLINT, x, y, z, 3.3, light);
      put(AMBER, x, y, z, 6, light * 0.23);
      for (let i = 0; i < 4; i++) {
        const p = DIRS[s.base + i & 1023], a = (u * 3.7 + p.f) % 1, b = u - 0.34 * a;
        if (b < 0) continue;
        const off = s.launch + travel * b + p.x * a * 0.93;
        put(GLINT, cx + oz * off, floor + height * b * (1.53 - 0.53 * b) - a * a * 1.6,
          cz - ox * off, 1.58 - 0.56 * a, light * (1 - a));
      }
    };

    // Comets fanned out from either side of the ball, one side answering the other, under the whole finale. Each is thrown
    // at its own fixed moment, so any instant can be read by itself.
    const fan = (since) => {
      const first = Math.max(0, Math.ceil((since - FAN - 1.7) * 11)), last = Math.min(FANS, Math.floor((since - FAN) * 11));
      for (let i = first; i <= last; i++) {
        const t = since - FAN - i / 11, p = DIRS[i * 5 + 611 & 1023], side = i & 1 ? 1 : -1, swing = WAVE[i * 53 & 1023];
        const out = side * (2 + 14 * swing) + 2 * p.x, up = 37 + 9 * p.f + 8 * i / FANS, old = Math.max(0, t - 0.34), light = clamp((1.7 - t) * 1.5) * clamp(t * 9);
        const at = side * 20 + out * t, was = side * 20 + out * old, y = floor + up * t - 8 * t * t, from = floor + up * old - 8 * old * old;
        put(i % 6 < 3 ? GOLD : WHITE, cx + oz * at, y, cz - ox * at, 2.5, light, oz * (at - was), y - from, -ox * (at - was));
        put(GLINT, cx + oz * at, y, cz - ox * at, 2.6 + 1.6 * p.q, light);
        // What each throws off behind it.
        for (let j = 1; j < 4; j++) {
          const b = t - 0.17 * j;
          if (b < 0) break;
          const q = DIRS[i * 5 + j * 37 & 1023], x = side * 20 + out * b + q.x * j * 0.7;
          put(GLINT, cx + oz * x, floor + up * b - 8 * b * b - j * j * 0.22, cz - ox * x, 1.5 + q.f, light * (0.8 - 0.2 * j) * (0.55 + 0.45 * WAVE[(q.phase + t * 2600) & 1023]));
        }
      }
    };

    // The last seconds: sparks of their own over the whole width of the sky, sinking slowly, each flashing in its own time.
    const shimmer = (since) => {
      const t = since - LAST, n = Math.floor(limit * 0.2), all = clamp(t * 1.4) * clamp((SHOW - 0.1 - since) * 0.75);
      for (let i = 0; i < n; i++) {
        const p = DIRS[i * 3 + 200 & 1023], beat = WAVE[(p.phase + t * (900 + p.speed)) & 1023];
        if (beat <= 0) continue;
        const side = 37 * p.x + t * p.z, flash = beat * beat * beat;
        put(GLINT, cx + oz * side + ox * 14 * p.z, 72 + 34 * p.y - t * (2.2 + 3 * p.f), cz - ox * side + oz * 14 * p.z, 1.6 + 3.6 * flash, all * (0.2 + 0.8 * flash));
      }
    };

    // A brief white centre and a much longer reflection of the break in the air.
    const sky = (s, t) => {
      if (t >= 1.22) return;
      const fade = 1 - t / 1.22, flash = clamp(1 - t * 5.7);
      put(AMBER + s.c, s.x, s.y, s.z, (13 + s.r * 0.72) * (0.72 + t * 0.45),
        (s.c >= BLUE ? 0.38 : 0.25) * fade * fade);
      put(LIGHT, s.x, s.y, s.z, 7 + 16 * t, flash * flash);
      put(GLINT, s.x, s.y, s.z, 4.8 + 7 * t, flash);
      if (s.r > 50) {
        put(LIGHT, s.x, s.y, s.z, 95 + 40 * t, 0.85 * flash);
        put(AMBER, s.x, s.y, s.z, 120, 0.5 * fade * fade);
      }
    };

    // Each pair of pictures carries a small patch of the shell, not the shell itself. The two showers take
    // turns catching the light. Their centres travel in space and their clocks do not agree.
    const shower = (s, t, pairs, out, fall, end) => {
      const glitter = s.c === WHITE, colour = s.c >= BLUE;
      const light = clamp(t * 3.5) * end * (glitter ? 1 : colour ? 0.52 : 0.77);
      const size = Math.min(34, s.r * 1.05) * clamp(t * 2.2);
      for (let i = 0; i < pairs; i++) {
        const p = DIRS[s.base + i * 7 + 319 & 1023];
        const d = out * (colour ? 0.4 : 0.3 + 0.5 * p.f);
        const x = s.x + (p.x * s.cos - p.z * s.sin) * d;
        const z = s.z + (p.x * s.sin + p.z * s.cos) * d;
        const y = s.y + (p.y * (s.c === GOLD ? 0.78 : 1) + (s.c === GOLD ? 0.15 : 0)) * d
          - fall * (0.51 + p.q * 0.55);
        const beat = WAVE[(p.phase + t * (890 + 1200 * p.j)) & 1023];
        const w = size * (0.69 + 0.35 * p.q), spin = (p.phase + t * (p.j - 0.5) * 21) | 0;
        const a = light * clamp((pairs - i) * 0.6);
        put(DUST, x, y, z, w, a * (0.55 + 0.45 * beat), 0, 0, 0, spin);
        put(DUST + 1, x, y, z, w, a * (0.55 - 0.45 * beat), 0, 0, 0, spin);
      }
    };

    // Position at three times on the same flight. The older half of a willow is dimmer and has no second head.
    // A white shell sheds a separate, slowly falling grain from each of its stars.
    const burst = (s, t, budget, fraction) => {
      const crown = s.c === GOLD, glitter = s.c === WHITE, colour = !crown && !glitter;
      const part = t / s.life, left = s.life - t, end = clamp(left / (colour ? 0.83 : 1.42));
      const pairs = Math.min(Math.floor(budget / 7), Math.ceil((colour ? 6 : 16) * fraction));
      const n = Math.min(Math.floor((budget - 2 * pairs) / (crown ? 3 : glitter ? 2 : 1)),
        Math.floor(s.r * (colour ? 11.5 : 8.5) * (1 + grade * 1.35)));
      const mid = Math.max(t * (crown ? 0.7 : 0.3), t - (crown ? 0.55 : 0.6));
      const old = Math.max(t * 0.4, t - 1.15), oldest = Math.max(t * 0.1, t - 1.85);
      const out = s.r * (1 - Math.exp(-s.drag * t)), was = s.r * (1 - Math.exp(-s.drag * mid));
      const back = crown ? s.r * (1 - Math.exp(-s.drag * old)) : 0, first = crown ? s.r * (1 - Math.exp(-s.drag * oldest)) : 0;
      const fall = s.fall * t * t, fell = s.fall * mid * mid, prior = s.fall * old * old, origin = s.fall * oldest * oldest;
      const born = clamp(0.12 + t * 2.7), thin = 1 - 0.16 * grade;
      const edge = 1 / (1 + n * 0.115), wide = 1 + Math.max(0, s.r - 30) * 0.013;
      shower(s, t, pairs, out, fall, end);
      for (let i = 0; i < n; i++) {
        const p = DIRS[s.base + i & 1023], heart = colour && (i & 3) === 0;
        const radius = (heart ? 0.43 : 1) * (0.83 + 0.24 * p.q);
        const dx = (p.x * s.cos - p.z * s.sin) * radius;
        const dz = (p.x * s.sin + p.z * s.cos) * radius;
        const dy = (crown ? p.y * 0.76 + 0.19 : p.y) * radius;
        const gravity = 0.78 + 0.4 * p.f, x = s.x + dx * out, z = s.z + dz * out;
        const y = s.y + dy * out - fall * gravity;
        const alive = clamp((left - 0.48 * p.j) / (colour ? 0.67 : 1.05));
        const power = born * alive * clamp((n - i) * edge);
        if (power <= 0.002) continue;
        const beat = WAVE[(p.phase + t * p.speed) & 1023];
        const wink = beat > 0 ? beat * beat * beat * beat : 0;
        const bright = glitter ? 0.51 + 0.49 * wink : crown ? 0.85 + 0.15 * beat : 1;
        const width = (1.8 + 0.7 * p.f) * wide * thin * (0.65 + 0.35 * alive) * (glitter ? 0.91 : 1);
        let k = s.c;
        if (colour) {
          if (heart || part > 0.39 + 0.32 * p.j) k = s.c === BLUE ? WHITE : GOLD;
        } else if (glitter && (i & 3) === 0) k = GOLD;
        put(k, x, y, z, width, power * bright, dx * (out - was),
          dy * (out - was) - (fall - fell) * gravity, dz * (out - was));
        if (crown) {
          put(SILK, s.x + dx * was, s.y + dy * was - fell * gravity, s.z + dz * was,
            width * 0.9, power * (0.62 + 0.13 * p.q), dx * (was - back),
            dy * (was - back) - (fell - prior) * gravity, dz * (was - back));
          put(SILK, s.x + dx * back, s.y + dy * back - prior * gravity, s.z + dz * back,
            width * 0.8, power * (0.3 + 0.1 * p.q), dx * (back - first),
            dy * (back - first) - (prior - origin) * gravity, dz * (back - first));
        } else if (glitter) {
          const age = t - p.drop;
          if (age <= 0) continue;
          const d = s.r * p.grain, flash = WAVE[(p.phase * 3 + age * (1640 + 2070 * p.f)) & 1023];
          const peak = flash > 0 ? flash * flash * flash * flash : 0;
          const sink = s.fall * p.drop * p.drop * gravity + age * (0.51 + p.q) + age * age * 0.43;
          put(GLINT, s.x + dx * d + age * p.z * 0.37, s.y + dy * d - sink, s.z + dz * d,
            (1.5 + 2.9 * peak) * thin, power * clamp(age * 9) * (0.26 + 0.74 * peak));
        }
      }
    };

    // Work in a plane square to the eye, including its elevation. Every drawing comes apart light by light. The year is lit
    // where it hangs; the ₿ bursts open from its middle.
    const sign = (list, t, stay, side, height, size) => {
      const goat = list === GOAT, year = list === YEAR, spread = year ? 0.8 : goat ? 0.73 : 0.5, fading = year ? 1.19 : goat ? 2.19 : 0.8;
      const x0 = cx - ox * 3 + oz * side, z0 = cz - oz * 3 - ox * side, nx = ex - x0, ny = ey - height, nz = ez - z0;
      const h = Math.sqrt(nx * nx + nz * nz) || 1, d = Math.sqrt(h * h + ny * ny);
      const rx = nz / h, rz = -nx / h, ux = -nx * ny / (h * d), uy = h / d, uz = -nz * ny / (h * d);
      const scale = size * (goat ? 0.91 + 0.09 * clamp(t * 3.8) : year ? 0.97 + 0.03 * clamp(t * 6) : 1 - Math.exp(-5.5 * t));
      const opening = year ? 0.62 + 0.38 * clamp(t * 8) : clamp(t * 4.6);
      for (let i = 0; i < list.length; i++) {
        const p = list[i], late = Math.max(0, t - stay - p.f * spread);
        const fade = clamp(1 - late / fading);
        if (!fade) continue;
        const pulse = WAVE[(p.phase + t * (730 + 1110 * p.j)) & 1023];
        const hold = clamp(1 - late * 4.3), power = opening * fade;
        const a = scale * p.x + late * (p.q - 0.5) * (goat ? 4.8 : 2.3);
        const b = scale * p.y - late * late * (4.8 + 2.7 * p.j) + late * (p.f - 0.4) * 2;
        const x = x0 + rx * a + ux * b, y = height + uy * b, z = z0 + rz * a + uz * b;
        if (!year && hold > 0.01) {
          const eye = p.tag === 2, fine = p.tag === 3;
          const reach = scale * (goat ? 2 : 2.4), dx = reach * (rx * p.dx + ux * p.dy), dy = reach * uy * p.dy;
          const dz = reach * (rz * p.dx + uz * p.dy);
          put(eye ? WHITE : goat ? SILK : GOLD, x, y, z, (eye ? 3 : fine ? 1.7 : goat ? 2.4 : 1.55 * size) * (0.95 + 0.09 * pulse),
            power * hold * (fine ? 0.6 : goat ? 0.85 : 1), dx, dy, dz);
          if (eye || i % 3 === 0) {
            put(eye ? GLINT : AMBER, x, y, z, eye ? 3.4 : 4.9 + p.q * 1.4,
              power * hold * (eye ? 1 : 0.32 + 0.09 * pulse));
          }
          if (p.tag === 1 && p.y > 5.6) {
            // The yellow edge of the horn stays put. The red outside it rises and tears into embers.
            const tall = 1.5 + 1.3 * (1 + pulse) + p.f;
            const lean = 0.38 * WAVE[(p.phase + t * 1030) & 1023];
            put(RED, x, y, z, 2.2 + 0.5 * p.j, power * hold * 0.68,
              -ux * tall - rx * lean, -uy * tall, -uz * tall - rz * lean);
            const u = (t * (0.43 + 0.32 * p.f) + p.q) % 1;
            const side = (p.j - 0.5) * u * 3.3 + 0.38 * WAVE[(p.phase + u * 870) & 1023];
            const rise = u * (3.4 + 4.8 * p.j);
            put(GLINT, x + rx * side + ux * rise, y + uy * rise, z + rz * side + uz * rise,
              1.58 - 0.68 * u, power * hold * (1 - u) * (0.79 + 0.21 * pulse));
          }
        }
        if (year || hold < 1) {
          const blink = pulse > 0 ? pulse * pulse * pulse * pulse : 0;
          put(GLINT, x, y, z, (year ? 3.2 + 0.8 * blink : 2.3 + 2.6 * blink) * (0.68 + 0.32 * fade),
            power * (year ? 0.88 + 0.12 * pulse : (1 - hold) * (0.48 + 0.52 * blink)));
        }
        if (!goat && hold > 0) {
          if (year && !(i & 1)) put(AMBER, x, y, z, 4.6, power * hold * (0.3 + 0.06 * pulse));
          if (i % 3 === 0) {
            const u = (t * (0.52 + 0.43 * p.j) + p.q) % 1, drop = 0.35 + u * u * (3.2 + p.f * 4.9);
            const drift = u * (p.f - 0.5) * 1.7;
            put(GLINT, x - ux * drop + rx * drift, y - uy * drop, z - uz * drop + rz * drift,
              1.65 - 0.55 * u, power * hold * (1 - u) * (0.72 + 0.28 * pulse));
          }
        }
      }
    };

    // `away`: the Sphere is off the map (Cloud Hopper), so nothing is seen or heard over it.
    const update = (since, away) => {
      const near = !dead && !away && !reduced.matches && since >= -EARLY && since < SHOW, on = near && since >= 0, step = since - before;
      // Only sound the moments a page actually watches go by. Never play a backlog after a jump.
      const heard = near && step > 0 && step < 0.5 && !document.hidden && !BL.sound.muted &&
        typeof AudioContext !== "undefined" && navigator.userActivation?.hasBeenActive;
      if (heard) sound.open();
      else if (step !== 0 || !near || BL.sound.muted || document.hidden) sound.close();
      sparks = 0;
      for (let i = 0; i < batches.length; i++) batches[i].instanceCount = 0;
      if (on) {
        limit = Math.max(0, Math.min(FULL, Math.floor(pieces())));
        grade = clamp((limit - LITE) / (FULL - LITE));
        const eye = camera.position;
        ex = eye.x; ey = eye.y; ez = eye.z;

        // A drawing takes its allowance a little at a time in the half second before it lights.
        let kept = 0;
        for (let i = 0; i < SIGNS.length; i++) {
          const s = SIGNS[i], t = since - s.at;
          if (t >= 0 && t < s.life) sign(s.list, t, s.stay, s.side, s.height, s.size);
          else if (t < 0 && t > -0.56) kept += Math.floor(s.list.length * 1.5 * (1 + t / 0.56));
        }
        if (since >= FAN) fan(since);
        if (since >= LAST) shimmer(since);

        // Pay for the drawings, lifts and break lights first. Ease a shell into its share rather than taking a
        // whole flower's worth of stars away from its neighbours at the instant it opens.
        let total = 0;
        for (let i = 0; i < shells.length; i++) {
          const s = shells[i], age = since - s.t;
          s.weight = 0;
          if (age < -s.rise || age >= s.life) continue;
          if (heard) {
            const distance = Math.hypot(s.x - ex, s.y - ey, s.z - ez);
            if (s.rise && before < s.t - s.rise) sound.play(0, distance);
            if (before < s.t && age >= 0) sound.play(1, distance);
            if (s.c === WHITE && before < s.t + 0.5 && age >= 0.5) sound.play(2, distance);
          }
          if (age < 0) lift(s, age);
          else {
            sky(s, age);
            s.weight = s.r * (s.c >= BLUE ? 0.86 : 1) * (0.17 + 0.83 * clamp(age * 3.1))
              * (0.13 + 0.87 * clamp((s.life - age) / 1.3));
            total += s.weight;
          }
        }
        if (heard && before < 14.05 && since >= 14.05) sound.play(2, Math.hypot(cx - ex, 75 - ey, cz - ez));

        // A fractional last row of stars fades into each prefix.
        const room = Math.max(0, limit - sparks - kept);
        if (total > 0 && room > 0) for (let i = 0; i < shells.length; i++) {
          const s = shells[i];
          if (!s.weight) continue;
          const fraction = s.weight / total;
          burst(s, since - s.t, Math.floor(room * fraction), fraction);
        }
      }
      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        batch.visible = batch.instanceCount > 0; batch.instanceVersion++;
      }
      group.visible = sparks > 0;
      before = dead || reduced.matches ? NaN : since;
    };
    const dispose = () => {
      if (dead) return;
      dead = true; sparks = 0;
      sound.close();
      removeChild(root, group);
    };
    return { update, hush: sound.close, dispose, get sparks() { return sparks; } };
  };

  BL.fireworks = { create, SHOW, FULL, LITE };
})();
