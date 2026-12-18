// The Hall of Broken Money is an instrument: the Sound of Money. Merchants once rang a coin to hear whether it was true, and
// round the cave six moneys hang like gongs over pools of light, and the seventh, Bitcoin, is the great coin that
// stands as the door to the rooms beyond (deep-rooms.js), a ring of light in the floor before it (`SLOTS`), each rung by swimming into its pool, by a
// tap or by its key (1 to 7), and answering in its own voice (deep-bells.js) for as long as it really rings. Between
// paper and Bitcoin stands the Printer (8): each pull doubles the paper (`flood`), drifts of notes fill the cave and
// every money thins by how easily more of it was ever made (`dilute`), but for Bitcoin, which nobody can make more of.
//
// In the middle a great music box keeps the 21 Million Song (9): the whole supply as music, an era between halvings at a
// time, pinned on a disc round a raised bitcoin mark, with a sign over it that says what it is and, as it plays, counts.
// The first era is sixteen notes, and each halving leaves half as many until there is one; from there each era is one
// note, higher and softer, to the last, after which no bitcoin is ever made. Round the wall
// stand four sets of crystal organ pipes, three to a set (`PIPES`), that the eras are shared among in turn from the
// lowest; ours sounds on the gold one. Each speaks at a tap or as someone swims by, and over it the supply is counted up (`ERAS`, worked out in satoshis
// from the chain's own rule).
//
// `create` builds a visit's nodes once; `update` writes them in place and allocates nothing but a repainted number.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const DM = BL.deepModels, M = BL.models, { hexToRgb, mulberry32 } = BL.math;
  const { GROTTO, both, ball, panel, gilt } = DM;
  const { createNode, addChild } = BL.scene;
  const TAU = Math.PI * 2, FLOOR = GROTTO.floor;
  const RING = 10.8, POOL = 1.85, GONG = { y: 2.2, r: 1.5 };
  const MAX_FLOOD = 4, NOTES_A_PULL = 80, TIDE = 45;
  // In order round the cave from Bitcoin, across from where a swimmer faces, through the moneys as people came to
  // them, to paper and the Printer. `ring` is how long one's light lasts, seconds; `dilute` how far the Printer thins it.
  const SLOTS = Object.freeze([
    { id: "bitcoin", name: "Bitcoin", trait: "one pure note", color: "#ff9a2e", ring: 7, dilute: 0, line: "Bitcoin · one pure note, and it keeps ringing", thin: "Bitcoin · exactly the same note. Nobody can print more of it" },
    { id: "shell", name: "Cowrie Shell", trait: "a click, and gone", color: "#ffd9b8", ring: 0.5, dilute: 0.8, line: "Cowrie shell · a click, and it is gone", thin: "Cowrie shell · fainter. Traders shipped them in by the boatload" },
    { id: "bead", name: "Glass Bead", trait: "bright, and brief", color: "#7fb4ff", ring: 1, dilute: 0.85, line: "Glass bead · a bright ting, soon over", thin: "Glass bead · fainter. Workshops could always make more" },
    { id: "stone", name: "Rai Stone", trait: "deep, and heavy", color: "#b7c79a", ring: 1.4, dilute: 0.4, line: "Rai stone · a deep boom. Slow to carve, and too heavy to carry", thin: "Rai stone · duller. Iron tools made new stones easier to cut" },
    { id: "silver", name: "Clipped Silver", trait: "flat, and short", color: "#d5e2f5", ring: 0.9, dilute: 0.6, line: "Clipped silver · flat and short. People shaved the edges off and passed the coin on", thin: "Clipped silver · flatter still. Rulers mixed in cheap metal to mint more coins" },
    { id: "gold", name: "Gold", trait: "long, and true", color: "#ffd25a", ring: 4.4, dilute: 0.12, line: "Gold · long and true. Merchants rang coins like this to catch a fake", thin: "Gold · nearly true. Miners add only about 2% a year" },
    { id: "paper", name: "Paper", trait: "barely a whisper", color: "#9ad8a4", ring: 0.4, dilute: 1, line: "Paper · barely a whisper. It once stood for gold; now it stands for a promise", thin: "" },
    { id: "printer", name: "The Printer", trait: "pull the lever", color: "#ff6a5a", ring: 1.8, dilute: 0 }
  ].map((s, k) => { const a = Math.PI - k * TAU / 8; return Object.freeze({ ...s, x: GROTTO.x + Math.sin(a) * RING, z: GROTTO.z + Math.cos(a) * (k ? RING : 14.1), turn: a + Math.PI }); }));
  // The eras between halvings: the reward in satoshis, 50 bitcoin halved and rounded down until it is nothing, the year
  // each began (about every four years after 2024) and what exists at its end.
  const ERAS = Object.freeze((() => {
    const out = [], YEARS = [2009, 2012, 2016, 2020, 2024];
    let sats = 5000000000, total = 0;
    for (let k = 0; sats > 0; k++) {
      total += sats * 210000;
      out.push(Object.freeze({ reward: sats / 1e8, year: k < 5 ? YEARS[k] : 2024 + (k - 4) * 4, total: total / 1e8 }));
      sats = Math.floor(sats / 2);
    }
    return out;
  })());
  const coins = (v) => v >= 0.001 ? String(+v.toFixed(8)) : v.toFixed(8);
  const eraWords = (k) => `${k < 5 ? "From" : "From about"} ${ERAS[k].year} · ${coins(ERAS[k].reward)} ₿ a block`;

  // ---------- geometry ----------
  const D = DM.DECO, MARBLE = D.navy, GOLD = D.gold, PALE = D.honey;
  const soft = (g) => { g.castShadow = false; return g; };
  const disc = (g, r0, r1, y, color, emissive, n = 40) => {
    for (let k = 0; k < n; k++) {
      const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, p = (a, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
      both(g, r0 ? [p(a0, r0), p(a1, r0), p(a1, r1), p(a0, r1)] : [p(a0, r1), p(a1, r1), [0, y, 0]], color, emissive);
    }
    return g;
  };
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const hoop = (r, w, y) => M.tube({ path: (t) => ({ x: Math.sin(t * TAU) * r, y: y + Math.cos(t * TAU) * r, z: 0 }), radius: () => w, rings: 56, segments: 8, colorFn: (t) => Math.abs(((t * 8) % 1) - 0.5) < 0.06 ? PALE : GOLD, emissive: 0.12 });
  // A pool's rim of dark marble lined with gold, and the gilded hoop its money hangs in.
  const basin = M.cached(() => soft(M.merge(
    M.lathe({ profile: [[2.45, 0], [2.45, 0.1], [2.3, 0.14], [2.24, 0.34], [2.12, 0.4], [1.95, 0.38], [POOL, 0.3], [POOL, 0.05]], segments: 48, color: () => MARBLE, emissive: 0.05 }),
    M.ring({ r: 2.04, thickness: 0.022, y: 0.4, segments: 48, color: PALE, emissive: 0.35 }),
    M.ring({ r: 2.44, thickness: 0.018, y: 0.1, segments: 48, color: GOLD, emissive: 0.25 }),
    M.lathe({ profile: [[0.5, 0.1], [0.46, 0.3], [0.2, 0.38], [0.11, 0.5], [0.09, 0.62], [0.16, 0.7], [0.01, 0.74]], segments: 20, color: (t) => t > 0.6 ? GOLD : MARBLE, emissive: 0.08 }),
    hoop(GONG.r, 0.065, GONG.y), ball(0.13, PALE, 0.2, 0, GONG.y + GONG.r + 0.12, 0, 10))));
  // Bitcoin's place: no basin to swim round, only rings of gold and light let into the floor; and the stand its plate has
  // to one side, clear of the door.
  const threshold = M.cached(() => {
    const g = M.geometry(), gold = hexToRgb(GOLD), pale = hexToRgb(PALE), navy = hexToRgb(MARBLE), warm = hexToRgb("#ff9a2e");
    for (const [r0, r1, c, e] of [[1.9, 2, gold, 0.4], [1.66, 1.9, navy, 0.14], [1.62, 1.66, pale, 0.7], [1.2, 1.24, gold, 0.4]]) disc(g, r0, r1, 0.06, c, e, 64);
    // Fine rays between the rings, as on the coin.
    for (let k = 0; k < 32; k++) { const a = k / 32 * TAU, p = (b, r) => [Math.cos(b) * r, 0.06, Math.sin(b) * r], w = k % 4 ? 0.006 : 0.014; both(g, [p(a - w, 1.26), p(a + w, 1.26), p(a + w, 1.6), p(a - w, 1.6)], k % 4 ? gold : warm, 0.6); }
    const floor = M.geometry();
    disc(floor, 0, 1.2, 0.055, blend(warm, [10, 44, 58], 0.45), 0.4, 48);
    const post = M.lathe({ profile: [[0.3, 0], [0.3, 0.06], [0.2, 0.1], [0.07, 0.18], [0.055, 0.42], [0.1, 0.5]], segments: 18, color: (u) => u > 0.2 && u < 0.5 ? MARBLE : GOLD, emissive: 0.2 });
    return { ring: soft(g), water: soft(floor), post: soft(post) };
  });
  // A pool's light, its colour deepest at the rim; the ripple that runs out over it; and the beam that stands up from it.
  const lights = M.cached(() => SLOTS.map(({ color }) => {
    const c = hexToRgb(color), deep = blend(c, [10, 44, 58], 0.66), water = M.geometry(), ripple = M.geometry();
    disc(water, 0, 0.5, 0.24, blend(c, deep, 0.25), 0.5);
    disc(water, 0.5, 1.1, 0.24, blend(c, deep, 0.55), 0.42);
    disc(water, 1.1, POOL + 0.03, 0.24, deep, 0.34);
    disc(ripple, 0.9, 1, 0, c, 1, 56);
    ripple.glass = 0.55; ripple.lightBeam = 1;
    const wall = (rev) => { const p = [[1.1, 0.3], [1.5, 11]]; return M.lathe({ profile: rev ? p.reverse() : p, segments: 24, color: () => color, emissive: 1 }); };
    const beam = M.merge(wall(false), wall(true));
    beam.glass = 0.09; beam.lightBeam = 1;
    return { water: soft(water), ripple: soft(ripple), beam: soft(beam) };
  }));
  // A coin with its edge shaved away along five cuts of different depths, its middle `r` over its foot.
  const clipped = (g, r = 0.2) => {
    const v = { ...g, verts: Array.from(g.verts) };
    for (const [a, keep] of [[0.5, 0.74], [1.55, 0.86], [2.7, 0.7], [3.9, 0.83], [5.2, 0.76]]) for (let i = 0; i < v.verts.length; i += 3) {
      const over = v.verts[i] * Math.cos(a) + (v.verts[i + 1] - r) * Math.sin(a) - r * keep;
      if (over > 0) { v.verts[i] -= Math.cos(a) * over; v.verts[i + 1] -= Math.sin(a) * over; }
    }
    return v;
  };
  // What hangs in each hoop, its pivot (the top of the hoop) at the origin: two fine chains and the money itself.
  const hung = M.cached(() => {
    const chains = (half, top) => [-1, 1].map((s) => {
      const n = 7, parts = [];
      for (let k = 0; k < n; k++) parts.push(M.box({ w: k % 2 ? 0.02 : 0.045, h: (GONG.r - top) / n * 0.8, d: k % 2 ? 0.045 : 0.02, color: PALE, emissive: 0.15, offset: { x: s * half * (k + 0.5) / n, y: -(GONG.r - top) * (k + 0.5) / n, z: 0 } }));
      return M.merge(...parts);
    });
    const hang = (g, size, middle, half, top) => {
      const v = { ...g, verts: g.verts.slice() };
      for (let i = 0; i < v.verts.length; i += 3) { v.verts[i] *= size; v.verts[i + 1] = (v.verts[i + 1] - middle) * size - GONG.r; v.verts[i + 2] *= size; }
      return soft(M.merge(v, ...chains(half, top)));
    };
    return {
      shell: hang(M.turnedZ(M.turnedY(DM.cowrieShell(), 0.3), -0.2), 1, 0, 0.16, 0.86), bead: hang(DM.bead(true), 5, 0.23, 0.3, 0.82), stone: hang(DM.rai(84, 13), 4.4, 0.23, 0.4, 0.92),
      silver: hang(clipped(DM.struck(0.2, "#f2f5fa", "#aab3c2", "#dfe5ee")), 4.8, 0.2, 0.4, 0.86), gold: hang(DM.struck(0.2, "#f2c45a", "#c4861a", "#e8b23e"), 4.8, 0.2, 0.4, 0.86),
      paper: soft(M.merge(...chains(1, 0.62), M.box({ w: 2.3, h: 0.05, d: 0.06, color: GOLD, emissive: 0.12, offset: { x: 0, y: -0.88, z: 0 } })))
    };
  });
  // More of a money, heaped in its pool as the Printer runs: what each could be made more of.
  const heaps = M.cached(() => {
    const rand = mulberry32(21), heap = (n, piece) => soft(M.merge(...Array.from({ length: n }, (_, k) => {
      const a = k * 2.4, r = 0.62 + Math.sqrt((k + 0.5) / n) * 1.02;
      return M.moved(M.turnedY(piece(rand), rand() * TAU), Math.cos(a) * r, 0.1 + (1 - Math.abs(r - 1.1)) * 0.28 * rand(), Math.sin(a) * r);
    })));
    const flat = (color, rim, r) => (q) => M.turnedX(M.lathe({ profile: [[0.01, 0.05], [r * 0.85, 0.05], [r, 0.04], [r, 0], [0.01, 0]].reverse(), segments: 14, color: (t) => t > 0.3 && t < 0.7 ? rim : color, emissive: 0.1 }), (q() - 0.5) * 0.7);
    return {
      shell: heap(60, (q) => { const g = M.turnedX(DM.shell(), -1.2 + q() * 0.5); return g; }),
      bead: heap(64, (q) => M.moved(DM.glassBead(0.085 + q() * 0.045, DM.JEWELS[Math.floor(q() * 6)], 12, 8, q() < 0.3 ? 5 : 0), 0, 0.09, 0)),
      stone: heap(9, () => M.turnedX(DM.rai(), -1.25)),
      silver: heap(34, flat("#aab3c2", "#f2f5fa", 0.2)), gold: heap(12, flat("#c4861a", "#f2c45a", 0.2))
    };
  });
  const plates = M.cached(() => SLOTS.map(({ name, trait }, k) => gilt(1.9, 0.62, [[name, 0.36, 0.38], [trait, 0.25, 0.72]], 420)));
  const plateBack = M.cached(() => soft(M.box({ w: 2, h: 0.72, d: 0.07, color: MARBLE, emissive: 0.05, offset: { x: 0, y: 0, z: -0.045 } })));
  // The Printer: a banknote press on a plinth of dark marble, its two steel rollers between gilded cheeks, a flywheel
  // on its side, a lever on the other, notes in its tray, and over it the dial of how much paper there is now.
  const press = M.cached(() => {
    // A bundle of notes in its paper band, the bills themselves laid over them by the scene.
    const bundle = (x, y, z, turn, h) => M.moved(M.turnedY(M.merge(M.box({ w: 0.66, h, d: 0.28, color: "#cfd4bd", emissive: 0.1, offset: { x: 0, y: h / 2, z: 0 } }), ...Array.from({ length: Math.floor(h / 0.03) }, (_, k) => M.box({ w: 0.664, h: 0.006, d: 0.284, color: "#7f9b86", emissive: 0.08, offset: { x: 0, y: 0.02 + k * 0.03, z: 0 } })), M.box({ w: 0.1, h: h + 0.006, d: 0.29, color: "#e9ddc2", emissive: 0.14, offset: { x: 0, y: h / 2, z: 0 } })), turn), x, y, z);
    const cheek = (x) => M.merge(
      M.box({ w: 0.16, h: 1.75, d: 1.0, color: "#1b5864", emissive: 0.05, offset: { x, y: 1.6, z: 0 } }),
      M.box({ w: 0.2, h: 0.08, d: 1.08, color: GOLD, emissive: 0.14, offset: { x, y: 2.5, z: 0 } }),
      M.box({ w: 0.18, h: 1.75, d: 0.05, color: GOLD, emissive: 0.14, offset: { x, y: 1.6, z: 0.5 } }),
      ...[1.25, 1.85].map((y) => M.moved(M.turnedZ(M.lathe({ profile: [[0.01, -0.12], [0.17, -0.12], [0.2, 0], [0.17, 0.12], [0.01, 0.12]], segments: 16, color: () => PALE, emissive: 0.14 }), Math.PI / 2), x, y, 0)));
    const body = M.merge(
      M.box({ w: 3.0, h: 0.22, d: 2.2, color: MARBLE, emissive: 0.05, offset: { x: 0, y: 0.11, z: 0 } }),
      M.box({ w: 3.04, h: 0.04, d: 2.24, color: GOLD, emissive: 0.2, offset: { x: 0, y: 0.24, z: 0 } }),
      M.box({ w: 2.3, h: 0.5, d: 1.4, color: "#164250", emissive: 0.05, offset: { x: 0, y: 0.5, z: 0 } }),
      cheek(-0.95), cheek(0.95),
      M.box({ w: 2.1, h: 0.14, d: 0.5, color: "#1b5864", emissive: 0.05, offset: { x: 0, y: 2.6, z: 0 } }),
      M.box({ w: 2.14, h: 0.04, d: 0.54, color: PALE, emissive: 0.2, offset: { x: 0, y: 2.69, z: 0 } }),
      M.moved(M.turnedX(M.box({ w: 1.6, h: 0.05, d: 0.8, color: GOLD, emissive: 0.12 }), 0.35), 0, 0.98, 0.85),
      bundle(0.95, 0.26, 0.86, 0.3, 0.16), bundle(-1.02, 0.26, 0.84, -0.4, 0.24), bundle(0.9, 0.42, 0.84, -0.2, 0.12));
    const roller = M.turnedZ(M.merge(M.lathe({ profile: [[0.01, -0.84], [0.27, -0.84], [0.27, 0.84], [0.01, 0.84]], segments: 20, color: "#8f9bb2", emissive: 0.06 }),
      ...Array.from({ length: 6 }, (_, k) => M.turnedY(M.box({ w: 0.012, h: 1.6, d: 0.1, color: "#4d8a63", emissive: 0.2, offset: { x: 0.268, y: 0, z: 0 } }), k / 6 * TAU))), Math.PI / 2);
    const wheel = M.turnedZ(M.merge(M.ring({ r: 0.72, thickness: 0.07, y: 0, segments: 32, color: GOLD, emissive: 0.14 }), M.ring({ r: 0.16, thickness: 0.07, y: 0, segments: 16, color: PALE, emissive: 0.14 }),
      ...Array.from({ length: 6 }, (_, k) => M.turnedY(M.box({ w: 0.56, h: 0.05, d: 0.06, color: PALE, emissive: 0.12, offset: { x: 0.42, y: 0, z: 0 } }), k / 6 * TAU))), Math.PI / 2);
    const lever = M.merge(M.box({ w: 0.08, h: 1.25, d: 0.08, color: "#c3cbda", emissive: 0.08, offset: { x: 0, y: 0.6, z: 0 } }), ball(0.17, "#e0402c", 0.45, 0, 1.3, 0, 12), ball(0.14, PALE, 0.14, 0, 0, 0, 10));
    return { body: soft(body), roller: soft(roller), wheel: soft(wheel), lever: soft(lever) };
  });
  const dial = M.cached(() => panel(1.5, 0.62, 360, () => {}, 0.85));
  const readout = M.cached(() => panel(5.4, 1.7, 190, () => {}, 0.95));
  // A note adrift in the water.
  const banknote = M.cached(() => DM.bill(0.66));
  // An organ pipe in crystal, its mouth toward +z: the `foot` it stands on, narrowing to a gold toe, with the mouth cut
  // over it between two gold lips; over that the `body`, clear and eight-sided, a metre tall for the scene to stretch,
  // the column of light in it that is its air (`core`, the same) and the gold crown round its open top (`crown`). The
  // second set is our own era's. `MOUTH` is where the body begins.
  const MOUTH = 1.3, PIPE_R = 0.3;
  const pipe = M.cached(() => [["#12505e", "#7fdcd8", "#d9fff8"], ["#8a4f1e", "#ffcf7a", "#fff1c8"]].map(([low, high, light]) => {
    const a = hexToRgb(low), b = hexToRgb(high), c = hexToRgb(light), gold = hexToRgb(GOLD), N = 8;
    const at = (k, y, r) => [Math.sin((k + 0.5) / N * TAU) * r, y, Math.cos((k + 0.5) / N * TAU) * r];
    const foot = M.geometry(), body = M.geometry(), core = M.geometry(), tint = (k, t) => blend(a, k % 2 ? b : c, t);
    for (let k = 0; k < N; k++) {
      // The face to +z is the last of the eight; the mouth is cut in it.
      const open = k === N - 1;
      both(foot, [at(k, 0.12, 0.1), at(k + 1, 0.12, 0.1), at(k + 1, 0.85, PIPE_R), at(k, 0.85, PIPE_R)], tint(k, 0.28 + (k % 3) * 0.12), 0.4);
      if (!open) both(foot, [at(k, 0.85, PIPE_R), at(k + 1, 0.85, PIPE_R), at(k + 1, MOUTH, PIPE_R), at(k, MOUTH, PIPE_R)], tint(k, 0.4 + (k % 3) * 0.12), 0.42);
      for (let j = 0; j < 4; j++) both(body, [at(k, j / 4, PIPE_R), at(k + 1, j / 4, PIPE_R), at(k + 1, (j + 1) / 4, PIPE_R), at(k, (j + 1) / 4, PIPE_R)], tint(k, 0.35 + j * 0.15), 0.42);
      // A bright arris down every edge, as cut crystal has.
      const e = at(k, 0, PIPE_R + 0.004), o = (d) => [e[0] * d, 0, e[2] * d], w = [e[2] * 0.045, 0, -e[0] * 0.045];
      both(body, [[o(1)[0] - w[0], 0, o(1)[2] - w[2]], [o(1)[0] + w[0], 0, o(1)[2] + w[2]], [o(1)[0] + w[0], 1, o(1)[2] + w[2]], [o(1)[0] - w[0], 1, o(1)[2] - w[2]]], c, 0.8);
      both(core, [at(k, 0, 0.13), at(k + 1, 0, 0.13), at(k + 1, 1, 0.07), at(k, 1, 0.07)], blend(b, c, k % 2 * 0.6), 0.9);
    }
    const w = Math.sin(TAU / 16) * PIPE_R, z = Math.cos(TAU / 16) * PIPE_R, dark = hexToRgb("#06161c");
    both(foot, [[-w, 0.97, z - 0.1], [w, 0.97, z - 0.1], [w, 1.1, z - 0.13], [-w, 1.1, z - 0.13]], dark, 0.05);
    both(foot, [[-w, 0.85, z], [w, 0.85, z], [w * 0.9, 0.97, z + 0.035], [-w * 0.9, 0.97, z + 0.035]], gold, 0.28);
    both(foot, [[-w * 0.9, 0.97, z + 0.035], [w * 0.9, 0.97, z + 0.035], [w, 0.97, z - 0.1], [-w, 0.97, z - 0.1]], gold, 0.2);
    // The upper lip, drawn to a point over the mouth as a real pipe's is.
    both(foot, [[-w, 1.07, z - 0.06], [w, 1.07, z - 0.06], [w, MOUTH, z], [-w, MOUTH, z]], gold, 0.26);
    both(body, [[-w, 0, z + 0.006], [w, 0, z + 0.006], [0, 0.2, z + 0.006]], gold, 0.3);
    const ears = [-w - 0.02, w + 0.02].map((x) => M.box({ w: 0.04, h: 0.36, d: 0.1, color: GOLD, emissive: 0.12, offset: { x, y: 1.04, z: z + 0.01 } }));
    const toe = M.lathe({ profile: [[0.24, 0], [0.24, 0.05], [0.16, 0.08], [0.11, 0.16]], segments: 12, color: GOLD, emissive: 0.14 });
    const crown = M.merge(M.lathe({ profile: [[0.3, -0.16], [0.335, -0.13], [0.335, -0.07], [0.31, -0.05], [0.31, 0], [0.35, 0.02], [0.35, 0.06], [0.25, 0.06], [0.25, -0.1]], segments: 16, color: GOLD, emissive: 0.16 }));
    body.glass = 0.62;
    return { foot: soft(M.merge(foot, toe, ...ears)), body: soft(body), core: soft(core), crown: soft(crown) };
  }));
  // The chest a set stands on: a curb of dark lacquer between gold mouldings, curved as the wall is.
  const CHEST = 0.34, PIPES_R = 14.2;
  const chest = M.cached(() => {
    const g = M.geometry(), N = 18, half = 0.165, row = [[-0.62, 0], [-0.62, 0.06], [-0.55, 0.1], [-0.55, 0.26], [-0.6, 0.28], [-0.6, CHEST], [0.6, CHEST], [0.6, 0]], at = (k, [r, y]) => { const a = -half + 2 * half * k / N; return [Math.sin(a) * (PIPES_R + r), y, Math.cos(a) * (PIPES_R + r)]; };
    const lacquer = hexToRgb("#123744"), gold = hexToRgb(GOLD), top = hexToRgb("#1d4a57");
    for (let k = 0; k < N; k++) for (let j = 0; j < row.length - 1; j++) both(g, [at(k, row[j]), at(k + 1, row[j]), at(k + 1, row[j + 1]), at(k, row[j + 1])], j === 5 ? top : j === 0 || j === 1 || j === 3 || j === 4 ? gold : lacquer, j === 2 || j === 5 ? 0.12 : 0.2);
    for (const k of [0, N]) both(g, [at(k, row[0]), at(k, row[5]), at(k, row[6]), at(k, row[7])], gold, 0.2);
    return soft(g);
  });
  // What the melt gives off, adrift through the hall as it is in the Ember Den's aquarium: a spark, its hot core in a soft
  // halo, a picture turned to the eye and added as light; and a flake of ash, burnt grey with an edge still red.
  const spark = M.cached(() => {
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), image = new Image(), g = M.panel({ tilesX: 1, tilesY: 1, color: "#000000" });
    canvas.width = canvas.height = 128;
    ctx.translate(64, 64);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 63);
    for (const [at, color] of [[0, "#fff7a7"], [0.09, "#ff9d2bef"], [0.22, "#ff500253"], [0.55, "#f432021b"], [1, "#d20e0000"]]) glow.addColorStop(at, color);
    ctx.fillStyle = glow; ctx.fillRect(-64, -64, 128, 128);
    ctx.fillStyle = "#fff4a7"; ctx.beginPath(); ctx.moveTo(-5, 1); ctx.lineTo(1, -17); ctx.lineTo(5, 2); ctx.lineTo(-1, 9); ctx.fill();
    image.src = canvas.toDataURL("image/png");
    g.castShadow = false;
    g.imageSurface = { asset: { width: 128, height: 128, load: () => image }, rect: [-0.5, -0.5, 1, 1], cutout: true, soft: true, blend: "add", bright: 0.7 };
    return g;
  });
  const flake = M.cached(() => {
    const g = M.geometry(), p = [[-0.5, -0.1, 0.1], [-0.15, 0.42, -0.06], [0.36, 0.3, 0.12], [0.5, -0.16, -0.08], [0.02, -0.46, 0.06]], ash = ["#4b4644", "#2f2b2b", "#5d5653", "#3a3434", "#453e3d"].map(hexToRgb), hot = hexToRgb("#ff5a1c");
    for (let k = 0; k < 5; k++) { const a = p[k], b = p[(k + 1) % 5], q = (v) => v.map((c) => c * 0.82); both(g, [[0, 0, 0.08], q(a), q(b)], ash[k], 0.12); both(g, [q(a), a, b, q(b)], k % 2 ? hot : ash[k], k % 2 ? 0.9 : 0.14); }
    return soft(g);
  });
  const wave = M.cached(() => { const g = M.geometry(); disc(g, 0.96, 1, 0, hexToRgb("#ffc98a"), 1, 90); g.glass = 0.6; g.lightBeam = 1; return soft(g); });

  // The music box in the middle: a disc of dark lacquer between two brass lyres, pinned as such discs were, a pearl for
  // every note of the song. Round it run the eras from the rim inward, sixteen pins, eight, four, two and one, each ring
  // half as full as the last, and then one pin an era, winding in to the mark at its heart. Under it a comb of steel
  // teeth; on its side a crank. `disc` turns about its own middle; our own era's pin is the orange one.
  const DISC = 1.62;
  const musicBox = M.cached(() => {
    const R = DISC, ring = (r, w, z, color, e, n = 72) => M.tube({ path: (t) => ({ x: Math.cos(t * TAU) * r, y: Math.sin(t * TAU) * r, z }), radius: () => w, rings: n, segments: 6, colorFn: () => color, emissive: e });
    const parts = [M.turnedX(M.lathe({ profile: [[0.01, -0.06], [R * 0.97, -0.06], [R, -0.03], [R, 0.03], [R * 0.97, 0.06], [0.01, 0.06]], segments: 72, color: () => "#123744", emissive: 0.14 }), Math.PI / 2), ring(R, 0.05, 0, GOLD, 0.34)];
    const mark = DM.bitcoinMark(0.25, DM.INKS.orange);
    for (const s of [1, -1]) {
      const z = 0.075 * s;
      for (let k = 0; k < 5; k++) {
        const r = R - 0.15 - k * 0.15, n = 16 >> k;
        parts.push(ring(r, 0.008, 0.062 * s, PALE, 0.5));
        for (let i = 0; i < n; i++) { const a = Math.PI / 2 - s * ((i + 0.5 * (k % 2)) / n) * TAU; parts.push(ball(k === 4 ? 0.075 : 0.052, k === 4 ? "#f7931a" : "#fff0d2", k === 4 ? 1 : 0.8, Math.cos(a) * r, Math.sin(a) * r, z, 8)); }
      }
      for (let k = 5; k < 33; k++) { const t = (k - 5) / 27, a = Math.PI / 2 - s * (0.7 + t * TAU * 1.75), r = R - 0.86 - t * 0.26; parts.push(ball(0.03 - t * 0.008, "#8fe3dd", 0.75, Math.cos(a) * r, Math.sin(a) * r, z * 0.95, 6)); }
      parts.push(ring(0.46, 0.022, 0.066 * s, GOLD, 0.4, 48), M.moved(M.turnedY({ ...mark, verts: Array.from(mark.verts) }, s > 0 ? 0 : Math.PI), 0, 0, 0.062 * s));
    }
    // The frame: a lyre's two arms either side, a bar across its foot with the comb, and a pearl at its crown.
    const frame = [];
    for (const z of [0.2, -0.2]) for (const s of [-1, 1]) frame.push(M.tube({ path: (t) => ({ x: s * (0.42 + Math.sin(Math.pow(t, 0.8) * Math.PI * 0.92) * (R - 0.1)), y: -R - 0.5 + t * (2 * R + 0.86), z }), radius: (t) => 0.06 - t * 0.015, rings: 36, segments: 8, colorFn: (t) => t > 0.97 ? PALE : GOLD, emissive: 0.3 }));
    frame.push(M.box({ w: 2.1, h: 0.16, d: 0.62, color: MARBLE, emissive: 0.1, offset: { x: 0, y: -R - 0.52, z: 0 } }), M.box({ w: 2.16, h: 0.03, d: 0.68, color: GOLD, emissive: 0.36, offset: { x: 0, y: -R - 0.43, z: 0 } }), ball(0.17, "#fff0d2", 0.9, 0, R + 0.46, 0, 16), M.ring({ r: 0.2, thickness: 0.03, y: R + 0.34, segments: 24, color: GOLD, emissive: 0.4 }));
    for (const z of [0.2, -0.2]) for (let k = 0; k < 33; k++) frame.push(M.box({ w: 0.036, h: 0.16 + (1 - Math.abs(k - 16) / 16) * 0.04 + k * 0.004, d: 0.03, color: k % 2 ? "#c9d6dc" : "#9fb2bb", emissive: 0.2, offset: { x: -0.88 + k * 0.055, y: -R - 0.32, z } }));
    const crank = M.merge(M.turnedZ(M.lathe({ profile: [[0.01, 0], [0.05, 0], [0.05, 0.42], [0.01, 0.42]], segments: 10, color: () => GOLD, emissive: 0.3 }), -Math.PI / 2), M.box({ w: 0.05, h: 0.42, d: 0.06, color: GOLD, emissive: 0.3, offset: { x: 0.42, y: 0.19, z: 0 } }), M.moved(M.turnedZ(M.lathe({ profile: [[0.01, 0], [0.055, 0.02], [0.07, 0.12], [0.05, 0.24], [0.01, 0.26]], segments: 12, color: () => "#fff0d2", emissive: 0.5 }), -Math.PI / 2), 0.44, 0.4, 0));
    return { disc: soft(M.merge(...parts)), frame: soft(M.merge(...frame)), crank: soft(crank) };
  });
  const boxPlate = M.cached(() => gilt(2.7, 0.66, [["The 21 Million Song", 0.4, 0.36], ["Bitcoin’s music box · tap to play", 0.25, 0.73]], 420));

  // ---------- the song ----------
  // The first five eras' chords, four seconds each, and the scale the later ones climb, D major, to a high D.
  const CHORDS = [[50, 54, 57, 62], [47, 54, 59, 62], [43, 55, 59, 62], [45, 52, 57, 64], [50, 57, 62, 66]];
  const ROLL = [0, 2, 3, 1, 2, 3, 1, 3], SCALE = [0, 2, 4, 5, 7, 9, 11], LONG = 4, SHORT = 1.5, LONG_ERAS = 5, REST = 7;
  const eraAt = (t) => t < LONG * LONG_ERAS ? Math.floor(t / LONG) : LONG_ERAS + Math.floor((t - LONG * LONG_ERAS) / SHORT);
  const SONG = LONG * LONG_ERAS + SHORT * (ERAS.length - LONG_ERAS);
  // The pipes: a set of three in four of the gaps between the moneys, its longest in the middle.
  const PIPES = Object.freeze([67.5, 112.5, -112.5, -67.5].flatMap((deg, s) => [0, -1, 1].map((side, n) => Object.freeze({ a: Math.PI + deg * Math.PI / 180 + side * 0.092, h: (n ? 4.3 : 6) - s * 0.5 - (n === 2 ? 0.35 : 0), wide: (n ? 1.15 : 1.5) - s * 0.07 }))).sort((a, b) => b.h - a.h));
  const pipeOf = (k) => Math.floor(k * PIPES.length / ERAS.length);

  const create = ({ renderer, root, pick, hud, camera, shaft, tell, onStrike, onPrint }) => {
    const bells = BL.deepBells.create(), G = { basin: basin(), lights: lights(), hung: hung(), heaps: heaps(), plates: plates(), press: press() };
    const era = Math.min(ERAS.length - 1, Math.max(4, Math.floor((BL.mempool?.state?.height || 0) / 210000)));
    const PL = DM.plaques();
    // ---- The seven pools
    const voices = SLOTS.slice(0, 7).map((s, k) => {
      const base = createNode({ position: { x: s.x, y: FLOOR, z: s.z }, rotation: { x: 0, y: s.turn, z: 0 } }), L = G.lights[k], door = s.id === "bitcoin", TH = threshold();
      const stand = createNode({ geometry: door ? TH.ring : G.basin }), water = createNode({ geometry: door ? TH.water : L.water }), beam = createNode({ geometry: L.beam, visible: false });
      const swing = createNode({ ...(!door && { geometry: G.hung[s.id] }), position: { x: 0, y: GONG.y + GONG.r, z: 0 } });
      if (s.id === "paper") addChild(swing, createNode({ geometry: PL.noteFiat, position: { x: 0, y: -GONG.r - 0.03, z: 0 }, scale: { x: 4.5, y: 4.5, z: 4.5 } }));
      const ripples = [0, 1, 2].map(() => createNode({ geometry: L.ripple, position: { x: 0, y: door ? 0.08 : 0.27, z: 0 }, visible: false }));
      const heap = G.heaps[s.id] ? createNode({ geometry: G.heaps[s.id], visible: false }) : null;
      const plate = createNode({ position: door ? { x: 2.8, y: 0.72, z: -0.4 } : { x: 0, y: 0.55, z: 2.62 }, rotation: { x: -0.5, y: 0, z: 0 } });
      if (door) addChild(base, createNode({ geometry: TH.post, position: { x: 2.8, y: 0, z: -0.5 } }));
      addChild(plate, createNode({ geometry: plateBack() }), createNode({ geometry: G.plates[k] }));
      addChild(base, stand, water, beam, swing, ...ripples, plate);
      if (heap) addChild(base, heap);
      addChild(root, base);
      for (const n of door ? [water] : [stand, swing, water]) pick(n, { kind: "voice", index: k });
      for (const n of plate.children) pick(n, { kind: "voice", index: k });
      return { ...s, door, water, beam, swing, ripples, heap, light: 0, life: 1, t: 99, push: 0, inside: false };
    });
    // ---- The Printer
    const P = SLOTS[7], body = createNode({ position: { x: P.x, y: FLOOR, z: P.z }, rotation: { x: 0, y: P.turn, z: 0 } }), dialGeo = dial();
    const rollers = [1.25, 1.85].map((y) => createNode({ geometry: G.press.roller, position: { x: 0, y, z: 0 } }));
    const wheel = createNode({ geometry: G.press.wheel, position: { x: -1.25, y: 1.55, z: 0 } }), lever = createNode({ geometry: G.press.lever, position: { x: 1.22, y: 1.5, z: 0.1 } });
    const plate = createNode({ position: { x: 0, y: 0.62, z: 1.35 }, rotation: { x: -0.5, y: 0, z: 0 } }), shown = createNode({ geometry: dialGeo, position: { x: 0, y: 3.12, z: 0.02 } });
    addChild(plate, createNode({ geometry: plateBack() }), createNode({ geometry: G.plates[7] }));
    addChild(body, createNode({ geometry: G.press.body }), ...rollers, wheel, lever, plate, shown);
    // Fresh notes on the tray and the plinth.
    const fresh = { ...banknote() };
    for (const [x, y, z, pitch, turn] of [[0.12, 1.02, 0.86, -1.2, 0.1], [-0.3, 1.06, 0.8, -1.2, -0.22], [-0.05, 0.94, 1.08, -1.2, 0.3], [0.3, 0.31, 1.02, -1.54, 0.6], [-0.35, 0.31, 0.98, -1.54, -0.9]]) addChild(body, createNode({ geometry: fresh, position: { x, y, z }, rotation: { x: pitch, y: turn, z: 0 } }));
    addChild(root, body);
    for (const n of [...body.children.filter((c) => c !== plate), ...plate.children]) pick(n, { kind: "printer" });
    // ---- The pipes of the thirty-three eras
    const PG = pipe();
    const pipes = PIPES.map(({ a, h, wide }, k) => {
      const part = PG[k === pipeOf(era) ? 1 : 0], x = GROTTO.x + Math.sin(a) * PIPES_R, z = GROTTO.z + Math.cos(a) * PIPES_R, rotation = { x: 0, y: a + Math.PI, z: 0 }, long = h - MOUTH * wide, up = FLOOR + CHEST + MOUTH * wide;
      const tall = { x: wide, y: long, z: wide }, even = { x: wide, y: wide, z: wide };
      const node = createNode({ geometry: part.body, position: { x, y: up, z }, rotation, scale: tall }), core = createNode({ geometry: part.core, position: { x, y: up, z }, rotation, scale: tall }), foot = createNode({ geometry: part.foot, position: { x, y: FLOOR + CHEST, z }, rotation, scale: even });
      addChild(root, node, core, foot, createNode({ geometry: part.crown, position: { x, y: up + long, z }, rotation, scale: even }));
      for (const n of [node, foot]) pick(n, { kind: "era", index: k });
      return { node, core, foot, x, z, glow: 0 };
    });
    for (const deg of [67.5, 112.5, -112.5, -67.5]) addChild(root, createNode({ geometry: chest(), position: { x: GROTTO.x, y: FLOOR, z: GROTTO.z }, rotation: { x: 0, y: Math.PI + deg * Math.PI / 180, z: 0 } }));
    const organ = BL.deepOrgan.create({ root, pick, hud, bells, signal: () => { if (song >= 0) stop(); } });
    let passed = -1;
    const speak = (k, seconds) => { bells.pipe(k, seconds); pipes[k].glow = 1; sound = Math.max(sound, 0.6); };
    // ---- The music box on its step, a plate to each side of it, and the sign that says what it is and then counts
    const MB = musicBox(), BOX = FLOOR + 0.52 + DISC + 0.6, box = createNode({ position: { x: GROTTO.x, y: BOX, z: GROTTO.z } }), disc_ = createNode({ geometry: MB.disc }), crank = createNode({ geometry: MB.crank, position: { x: 1.08, y: -DISC - 0.5, z: 0 } });
    addChild(box, createNode({ geometry: MB.frame }), disc_, crank);
    for (const s of [1, -1]) { const p = createNode({ position: { x: 0, y: -DISC - 0.48, z: s * 2.05 }, rotation: { x: -0.5 * s, y: 0, z: 0 } }), face = createNode({ rotation: { x: 0, y: s > 0 ? 0 : Math.PI, z: 0 } }); addChild(face, createNode({ geometry: M.box({ w: 2.8, h: 0.76, d: 0.07, color: MARBLE, emissive: 0.05, offset: { x: 0, y: 0, z: -0.045 } }) }), createNode({ geometry: boxPlate() })); addChild(p, face); addChild(box, p); for (const n of face.children) pick(n, { kind: "song" }); }
    for (const n of box.children.slice(0, 3)) pick(n, { kind: "song" });
    addChild(root, box);
    const count = createNode({ geometry: readout(), position: { x: GROTTO.x, y: FLOOR + 5.45, z: GROTTO.z }, scale: { x: 0.58, y: 0.58, z: 0.58 } });
    pick(count, { kind: "song" });
    const waveNode = createNode({ geometry: wave(), position: { x: GROTTO.x, y: FLOOR + 0.06, z: GROTTO.z }, visible: false });
    addChild(root, count, waveNode);
    const piranhas = BL.deepPiranha.create({ root, pick, balcony: organ.holds });
    // ---- Moray eels, winding round the hall over the gongs, quicker and wider-mouthed at whatever is sounding
    const EEL = DM.EEL, EP = DM.eelParts(), eels = Array.from({ length: 5 }, (_, k) => {
      const v = k % 3, skin = DM.eelSkin(v), parts = [EP[v].skull, EP[v].jaw, EP[v].eyes].map((geometry) => { const data = new Float32Array(20); data[15] = data[16] = 1; const node = createNode({ geometry: { ...geometry }, instanceData: data, instanceCount: 1, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, sightHidden: true }); addChild(root, node); return node; });
      addChild(root, createNode({ geometry: skin, sightHidden: true }));
      return { skin, parts, way: k % 2 ? -1 : 1, a: k / 5 * TAU, r: 5 + (k % 3) * 0.9, y: FLOOR + 7.4 + [0, 3.2, 1.4, 4.6, 2.4][k], phase: k * 1.9, size: 0.62 - (k % 3) * 0.07, spine: new Float32Array((EEL.rings + 2) * 3) };
    });
    let eelTime = 0;
    const RING_X = Float32Array.from({ length: EEL.sides }, (_, k) => Math.sin(k / EEL.sides * TAU) * 0.74), RING_Y = Float32Array.from({ length: EEL.sides }, (_, k) => k ? Math.cos(k / EEL.sides * TAU) : 1.75);
    // Lay one eel along its way: where its head has been is where its body goes, with the wave it swims by running back.
    const layEel = (e, dt) => {
      const S = e.spine, n = EEL.rings, step = EEL.long * e.size / (n - 1);
      e.a += e.way * dt * (0.15 + sound * 0.13);
      for (let i = 0; i < n + 2; i++) {
        const s = (i - 1) * step, q = e.a - e.way * s / e.r, r = e.r + Math.sin(q * 3 + e.phase) * 1.1, back = Math.max(0, s) / (EEL.long * e.size), w = (0.08 + back * 0.42) * Math.sin(s * 2.1 - eelTime * 2.6 + e.phase);
        S[i * 3] = GROTTO.x + Math.cos(q) * (r + w); S[i * 3 + 1] = e.y + Math.sin(q * 2 + e.phase * 2) * 1.1 + w * 0.2; S[i * 3 + 2] = GROTTO.z + Math.sin(q) * (r + w);
      }
      const V = e.skin.verts, m = EEL.sides;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        let fx = S[o] - S[o + 6], fy = S[o + 1] - S[o + 7], fz = S[o + 2] - S[o + 8], l = 1 / Math.hypot(fx, fy, fz);
        fx *= l; fy *= l; fz *= l;
        l = 1 / Math.hypot(fx, fz);
        // Across, level; and up, square to both.
        const rx = fz * l, rz = -fx * l, ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;
        const t = i / (n - 1), girth = EEL.r * e.size * (t < 0.12 ? 0.9 + t * 1.2 : t < 0.5 ? 1.044 : 1.044 * Math.sqrt(Math.max(0.0004, 1 - ((t - 0.5) / 0.5) ** 2))), x = S[o + 3], y = S[o + 4], z = S[o + 5];
        for (let k = 0; k < m; k++) {
          const c = (i * m + k) * 3, p = RING_X[k] * girth * (1 - t * 0.35), q = RING_Y[k] * girth * (k || i > 2 ? 1 : 0.6);
          V[c] = x + rx * p + ux * q; V[c + 1] = y + uy * q; V[c + 2] = z + rz * p + uz * q;
        }
        if (i) continue;
        // The head, on the first of them; its jaw drops about the hinge.
        const gape = 0.1 + 0.08 * Math.sin(eelTime * 1.1 + e.phase) + sound * 0.42, c = Math.cos(gape), s = Math.sin(gape), h = EEL.hinge;
        for (let b = 0; b < 3; b++) {
          const node = e.parts[b], d = node.instanceData, jaw = b === 1, g = e.size, C = jaw ? c : 1, D = jaw ? s : 0, hy = jaw ? h[1] * g : 0, hz = jaw ? h[2] * g : 0;
          d[0] = rx * g; d[1] = 0; d[2] = rz * g;
          d[4] = (ux * C + fx * D) * g; d[5] = (uy * C + fy * D) * g; d[6] = (uz * C + fz * D) * g;
          d[8] = (fx * C - ux * D) * g; d[9] = (fy * C - uy * D) * g; d[10] = (fz * C - uz * D) * g;
          d[12] = x + ux * hy + fx * hz; d[13] = y + uy * hy + fy * hz; d[14] = z + uz * hy + fz * hz;
          if (b === 2) d[16] = 1.15 + 0.2 * Math.sin(eelTime * 2 + e.phase) + sound * 0.8;
          node.instanceVersion++;
        }
      }
      e.skin.revision++;
    };
    // ---- The paper
    const CAP = MAX_FLOOD * NOTES_A_PULL, data = new Float32Array(CAP * 20), seed = new Float32Array(CAP * 5), rand = mulberry32(1971);
    for (let i = 0; i < CAP; i++) {
      const o = i * 20, q = i * 5;
      data[o + 15] = 1; data[o + 16] = 1;
      seed[q] = rand() * TAU; seed[q + 1] = 2.8 + Math.sqrt(rand()) * 10.6; seed[q + 2] = rand() * 2.6; seed[q + 3] = 9 + rand() * 12; seed[q + 4] = rand() * TAU;
    }
    const drift = createNode({ geometry: banknote(), instanceData: data, instanceCount: CAP, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, visible: false });
    addChild(root, drift);

    // ---- The melt in the walls, on the move: crust and tongues of its core sliding down the cracks, embers off the pools
    const MP = DM.meltParts(), { flow, pools: PL_ } = DM.grotto(), riders = [[MP.crust, 110, 0.85, 0.16], [MP.core, 70, 0.6, 0.24]].map(([geometry, n, size, speed], b) => {
      const data = new Float32Array(n * 20), node = createNode({ geometry, instanceData: data, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, sightHidden: true }), r = mulberry32(90 + b), total = flow.reduce((a, f) => a + f.length, 0);
      const list = Array.from({ length: n }, () => { let at = r() * total, k = 0; while (at > flow[k].length && k < flow.length - 1) at -= flow[k++].length; return { f: flow[k], d: r() * flow[k].length, u: (r() - 0.5) * (b ? 0.5 : 1.3), size: size * (0.7 + r() * 0.6), speed: speed * (0.7 + r() * 0.6), seg: 0, phase: r() * TAU }; });
      for (let k = 0; k < n; k++) data[k * 20 + 15] = 1;
      addChild(root, node);
      return { node, data, list, hot: b };
    });
    const EMBERS = 48, ember = new Float32Array(EMBERS * 20), emberSeed = Array.from({ length: EMBERS }, (_, k) => { const r = mulberry32(k * 13 + 5); return [r(), r() * TAU, 0.06 + r() * 0.08, 0.6 + r() * 0.8, k % Math.max(1, PL_.length)]; }), embers = createNode({ geometry: MP.spark, instanceData: ember, instanceCount: EMBERS, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, sightHidden: true });
    for (let k = 0; k < EMBERS; k++) ember[k * 20 + 15] = 1;
    addChild(root, embers);
    const SPARKS = renderer.kind === "canvas2d" ? 0 : 300, ASH = 130, AIR = 15.6, HIGH = 21, adrift = (geometry, n) => { const d = new Float32Array(Math.max(1, n) * 20), node = createNode({ geometry, instanceData: d, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, sightHidden: true }); for (let k = 0; k < n; k++) d[k * 20 + 15] = d[k * 20 + 16] = 1; if (n) addChild(root, node); return { node, d }; };
    const sparks = adrift(spark(), SPARKS), ashes = adrift(flake(), ASH), airSeed = (() => { const r = mulberry32(2121); return Float32Array.from({ length: (SPARKS + ASH) * 5 }, r); })();
    const adriftBy = () => {
      const c = camera.position;
      for (let i = 0; i < SPARKS + ASH; i++) {
        const k = i * 5, hot = i < SPARKS, pace = airSeed[k + 1], p = TAU * airSeed[k], a = p + time * (0.52 + pace * 0.72) * (hot ? 1 : 0.6), u = airSeed[k + 3] + time * (hot ? 0.03 : -0.012) * (0.61 + pace), age = u - Math.floor(u), y = age * HIGH;
        // As wide as the dome is at its height.
        const up = FLOOR + y - GROTTO.y, wide = Math.min(AIR, Math.sqrt(Math.max(0, 16.4 * 16.4 - up * up))), r = Math.sqrt(airSeed[k + 2]) * wide, b = TAU * airSeed[k + 4] + time * 0.012 * (hot ? 1 : -1);
        const x = GROTTO.x + Math.cos(b) * r + 0.7 * Math.sin(a), z = GROTTO.z + Math.sin(b) * r + 0.65 * Math.cos(0.73 * a), h = FLOOR + 0.2 + y + 0.16 * Math.sin(a * 1.31);
        const ends = Math.min(1, age * 9, (1 - age) * 6), q = hot ? sparks.d : ashes.d, o = (hot ? i : i - SPARKS) * 20;
        q[o + 12] = x; q[o + 13] = h; q[o + 14] = z;
        if (hot) {
          let vx = c.x - x, vy = c.y - h, vz = c.z - z;
          const l = Math.hypot(vx, vy, vz) || 1, f = Math.hypot(vx, vz) || 1e-4, flash = 0.5 + 0.5 * Math.cos(2.38 * a + p), size = (0.17 + 0.42 * pace ** 3) * (0.84 + 0.35 * flash), turn = 0.56 * Math.sin(a) + 0.31 * Math.cos(2 * a), C = Math.cos(turn) * size, S = Math.sin(turn) * size, rx = vz / f, rz = -vx / f;
          vx /= l; vy /= l; vz /= l;
          const ux = -vy * vx * l / f, uy = f / l, uz = -vy * vz * l / f;
          q[o] = rx * C + ux * S; q[o + 1] = uy * S; q[o + 2] = rz * C + uz * S; q[o + 4] = ux * C - rx * S; q[o + 5] = uy * C; q[o + 6] = uz * C - rz * S; q[o + 8] = vx * 0.01; q[o + 9] = vy * 0.01; q[o + 10] = vz * 0.01;
          q[o + 18] = -1 - ends * Math.min(1, Math.max(0, (l - 0.9) * 0.6)) * (0.49 + 0.51 * flash);
        } else {
          // Tumbling as it sinks.
          const s = (0.035 + 0.06 * pace) * ends, e = a * 1.3, g = a * 0.8 + p, ce = Math.cos(e), se = Math.sin(e), cg = Math.cos(g), sg = Math.sin(g);
          q[o] = ce * s; q[o + 1] = 0; q[o + 2] = -se * s; q[o + 4] = se * sg * s; q[o + 5] = cg * s; q[o + 6] = ce * sg * s; q[o + 8] = se * cg * s; q[o + 9] = -sg * s; q[o + 10] = ce * cg * s;
        }
      }
      sparks.node.instanceVersion++; ashes.node.instanceVersion++;
    };
    const creep = (dt) => {
      adriftBy();
      for (const { node, data, list, hot } of riders) {
        for (let k = 0; k < list.length; k++) {
          const q = list[k], run = q.f.run, o = k * 20;
          q.d += q.speed * dt * (1 - Math.abs(q.u) * 0.5);
          if (q.d >= q.f.length) { q.d = 0; q.seg = 0; }
          while (q.seg < run.length - 2 && run[q.seg + 1].d < q.d) q.seg++;
          const a = run[q.seg], b = run[q.seg + 1], l = b.d - a.d || 1, t = Math.min(1, Math.max(0, (q.d - a.d) / l)), w = a.w + (b.w - a.w) * t, off = q.u * w * 0.7;
          const tx = (b.p[0] - a.p[0]) / l, ty = (b.p[1] - a.p[1]) / l, tz = (b.p[2] - a.p[2]) / l;
          let sx = a.s[0] + (b.s[0] - a.s[0]) * t, sy = a.s[1] + (b.s[1] - a.s[1]) * t, sz = a.s[2] + (b.s[2] - a.s[2]) * t, nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx;
          const x = a.p[0] + (b.p[0] - a.p[0]) * t + sx * off, y = a.p[1] + (b.p[1] - a.p[1]) * t + sy * off, z = a.p[2] + (b.p[2] - a.p[2]) * t + sz * off;
          // Its face to the room, whichever way the crack runs.
          if (nx * (GROTTO.x - x) + ny * (GROTTO.y - y) + nz * (GROTTO.z - z) < 0) { nx = -nx; ny = -ny; nz = -nz; sx = -sx; sy = -sy; sz = -sz; }
          const ends = Math.min(1, q.d * 2, (q.f.length - q.d) * 2), s = w * q.size * ends, up = 0.025 + hot * 0.012;
          data[o] = sx * s; data[o + 1] = sy * s; data[o + 2] = sz * s; data[o + 4] = tx * s * 1.25; data[o + 5] = ty * s * 1.25; data[o + 6] = tz * s * 1.25; data[o + 8] = nx * s; data[o + 9] = ny * s; data[o + 10] = nz * s;
          data[o + 12] = x + nx * up; data[o + 13] = y + ny * up; data[o + 14] = z + nz * up; data[o + 16] = hot ? 0.85 + 0.25 * Math.sin(time * 2.3 + q.phase) : 1;
        }
        node.instanceVersion++;
      }
      for (let k = 0; k < EMBERS; k++) {
        const [start, turn, size, speed, at] = emberSeed[k], o = k * 20, q = PL_[at], t = (time * 0.11 * speed + start) % 1, s = size * Math.sin(Math.min(1, t * 6) * Math.PI / 2) * (1 - t);
        if (!q) break;
        ember[o] = ember[o + 5] = ember[o + 10] = s;
        ember[o + 12] = q.x * (1 - t * 0.12) + Math.sin(turn + t * 7) * (0.35 + t * 0.9); ember[o + 13] = FLOOR + 0.1 + t * 7; ember[o + 14] = q.z + (GROTTO.z - q.z) * t * 0.12 + Math.cos(turn * 1.7 + t * 6) * (0.35 + t * 0.9); ember[o + 16] = 0.6 + 0.6 * (1 - t);
      }
      embers.instanceVersion++;
    };

    let wasHere = false, waveReach = 14, signK = 0, time = 0, flood = 0, ebb = 1, quiet = 0, run = 99, sound = 0, waveT = -1, song = -1, songEra = -1, songNote = -1;
    const printedAt = new Float32Array(MAX_FLOOD);
    const paintDial = () => {
      const { canvas } = dialGeo.imageSurface, ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
      ctx.fillStyle = "#0c2833"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 6; ctx.strokeRect(8, 8, W - 16, H - 16);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = flood ? "#ff8a6a" : "#9ad8a4"; ctx.font = `700 ${H * 0.44}px Georgia, serif`; ctx.fillText(`×${2 ** flood}`, W / 2, H * 0.42);
      ctx.fillStyle = "#efe0c6"; ctx.font = `500 ${H * 0.15}px Georgia, serif`; ctx.fillText(flood ? "the paper there was" : "paper, as it was", W / 2, H * 0.78);
      dialGeo.imageSurface.version++;
    };
    const paintCount = (k) => {
      const s = count.geometry.imageSurface, ctx = s.canvas.getContext("2d"), W = s.canvas.width, H = s.canvas.height, e = ERAS[Math.min(k, ERAS.length - 1)], over = k >= ERAS.length;
      ctx.fillStyle = "#0c2833"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 6; ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffdf9c"; ctx.font = `700 ${H * 0.25}px Georgia, serif`;
      ctx.fillText(over ? "And never one more" : `${coins(e.reward)} ₿ a block${k < LONG_ERAS ? ` · ${16 >> k} note${k < 4 ? "s" : ""}` : ""}`, W / 2, H * 0.27);
      ctx.fillStyle = "#efe0c6"; ctx.font = `500 ${H * 0.13}px Georgia, serif`;
      ctx.fillText(over ? "about the year 2140" : k === 0 ? "2009 · the genesis block is the first note" : `${k > 4 ? "about " : ""}${e.year} · halving ${k}${k === era ? " · we are here" : ""}`, W / 2, H * 0.53);
      ctx.fillStyle = "#9fe8f2"; ctx.font = `600 ${H * 0.12}px ui-monospace, Menlo, monospace`;
      ctx.fillText(`${Math.floor(e.total).toLocaleString("en-US")} of 21,000,000${over ? "" : " by its end"}`, W / 2, H * 0.78);
      s.version++;
    };
    // At rest the sign says what stands under it.
    const paintRest = () => {
      const s = count.geometry.imageSurface, ctx = s.canvas.getContext("2d"), W = s.canvas.width, H = s.canvas.height;
      ctx.fillStyle = "#0c2833"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#cf9d50"; ctx.lineWidth = 6; ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const row = (text, y, size, color, weight) => { let q = size * H; do { ctx.font = `${weight} ${q}px Georgia, serif`; q *= 0.96; } while (ctx.measureText(text).width > W * 0.9); ctx.fillStyle = color; ctx.fillText(text, W / 2, y * H); };
      row("All 21 million bitcoin, as music", 0.25, 0.2, "#ffdf9c", 700);
      row("Each pearl on the disc is a note. At every halving", 0.5, 0.125, "#efe0c6", 500);
      row("there are half as many, until the last bitcoin.", 0.65, 0.125, "#efe0c6", 500);
      row("Tap the music box to hear it", 0.84, 0.115, "#9fe8f2", 600);
      s.version++;
    };
    paintDial();
    paintRest();

    // A beam fades as the view comes into it, so it never washes the cave out.
    const clearOf = (x, z) => Math.min(1, Math.max(0.12, (Math.hypot(camera.position.x - x, camera.position.z - z) - 1.6) / 3));
    const weak = (v) => v.dilute * flood / MAX_FLOOD;
    const strike = (k, told = true) => {
      const v = voices[k];
      if (!v) return false;
      v.t = 0; v.light = 1 - weak(v) * 0.6; v.life = v.ring * (1 - weak(v) * 0.7); v.push = 1;
      bells.strike(v.id, weak(v));
      if (v.door) { waveT = 0; waveNode.position.z = v.z; waveReach = 29; }
      onStrike(v.id);
      if (told && song < 0) tell(!flood || !v.thin && v.id !== "paper" ? v.line : v.id === "paper" ? `Paper · there is ${2 ** flood} times as much of it, so each note buys less` : v.thin, v.life, v.light);
      return true;
    };
    const print = () => {
      run = 0; quiet = 0;
      onPrint();
      bells.print();
      if (flood < MAX_FLOOD && ebb >= 1) {
        printedAt[flood] = time;
        flood++;
        drift.visible = true;
        paintDial();
        tell(flood === 1 ? "The Printer runs · twice the paper. Now ring each money again" : `The Printer runs · ${2 ** flood} times the paper`, 0, 0);
      } else tell("The Printer runs · the cave is already full of paper", 0, 0);
      return flood;
    };
    const stop = () => { song = -1; songEra = songNote = -1; paintRest(); bells.chord(null); };
    const play = () => {
      if (organ.playing) organ.stop();
      if (song >= 0) { stop(); hud.toast("The 21 Million Song · stopped", "deep-voice"); return false; }
      song = 0; songEra = songNote = -1;
      hud.toast("The 21 Million Song · 16 notes while a block pays 50 bitcoin, then 8, 4, 2 and 1 · every bitcoin there will ever be", "deep-voice");
      return true;
    };
    const runSong = (dt) => {
      song += dt;
      if (song >= SONG + REST) { stop(); return; }
      const k = Math.min(ERAS.length, eraAt(song));
      if (k !== songEra) {
        songEra = k; songNote = -1;
        paintCount(k);
        if (k < LONG_ERAS) bells.chord(CHORDS[k], Math.pow(0.8, k)); else if (k === LONG_ERAS) bells.chord(null);
      }
      if (k >= ERAS.length) return;
      const notes = k < LONG_ERAS ? 16 >> k : 1, into = k < LONG_ERAS ? song - k * LONG : song - LONG * LONG_ERAS - (k - LONG_ERAS) * SHORT;
      const n = Math.min(notes - 1, Math.floor(into / (k < LONG_ERAS ? LONG : SHORT) * notes));
      if (n === songNote) return;
      songNote = n;
      if (k < LONG_ERAS) {
        const c = CHORDS[k];
        bells.bell(c[ROLL[n % 8]] + (n >= 8 || k > 1 ? 24 : 12), n ? 0.6 : 0.85, k > 2 ? 3.4 : 2.2);
        if (k === 0 && n === 0) { bells.bell(38, 1, 5); waveT = 0; waveNode.position.z = GROTTO.z; waveReach = 14; }
      } else { const step = k + 3; bells.bell(38 + Math.floor(step / 7) * 12 + SCALE[step % 7], 0.8 * Math.pow(0.93, k - 4), k === ERAS.length - 1 ? 8 : 2.6); }
      bells.pipe(pipeOf(k), k < LONG_ERAS ? LONG / notes * 0.8 : SHORT * 1.2, 0.5, true);
      pipes[pipeOf(k)].glow = 1;
      sound = Math.max(sound, 0.75);
    };

    // `p` is where the visitor swims; `here` whether they are in the hall, where alone any of it
    // runs, and `below` whether they are in the rooms past it, which only a bell reaches.
    const update = (dt, p, here, below = false) => {
      shaft.glow = here ? clearOf(GROTTO.x, GROTTO.z) : 1;
      bells.setNear(here || below);
      if (!here) { if (song >= 0) stop(); wasHere = false; return; }
      time += dt;
      organ.update(dt, here);
      // Its sign opens for whoever comes near the music box, and while it plays; else it would stand before the organ's.
      const near = here && (song >= 0 || Math.hypot(p.x - GROTTO.x, p.z - GROTTO.z) < 5.6) ? 0.58 : 0;
      signK += (near - signK) * Math.min(1, dt * 5);
      count.visible = signK > 0.02; count.scale.x = count.scale.y = count.scale.z = signK;
      sound = Math.max(sound, organ.loud);
      creep(dt);
      sound = Math.max(0, sound - dt * 1.1);
      if (song >= 0) runSong(dt);
      for (let k = 0; k < voices.length; k++) {
        const v = voices[k], inside = Math.hypot(p.x - v.x, p.z - v.z) < 1.9 && p.y < FLOOR + 4.6;
        // Swum up to; but whoever comes back out through the door has no need to knock.
        if (inside && !v.inside && (wasHere || !v.door)) strike(k);
        v.inside = inside;
        v.t += dt;
        const e = v.t < v.life * 1.6 ? v.light * Math.exp(-v.t * 2.4 / v.life) : 0;
        v.e = e;
        sound = Math.max(sound, e * 0.9);
        v.push *= Math.exp(-dt / (0.5 + v.life * 0.45));
        v.swing.rotation.x = Math.sin(v.t * 3.1) * 0.3 * v.push + Math.sin(time * 0.7 + k) * 0.015;
        v.swing.glow = 1 + e * 0.5;
        v.water.glow = (0.75 + 0.15 * Math.sin(time * 0.9 + k * 1.3) + e * 1.7) * (1 - weak(v) * 0.45);
        v.beam.visible = !v.door && e > 0.01;
        v.beam.glow = e * (0.9 + 0.1 * Math.sin(time * 11)) * clearOf(v.x, v.z);
        for (let j = 0; j < 3; j++) {
          const r = v.ripples[j], t = (v.t - j * 0.28) / 1.5, on = t > 0 && t < 1 && v.t < 2.2;
          r.visible = on;
          if (on) { r.scale.x = r.scale.z = 0.2 + t * (POOL - 0.2); r.glow = (1 - t) * v.light; }
        }
        if (v.heap) {
          const up = weak(v) * ebb;
          v.heap.visible = up > 0.01;
          v.heap.position.y = -0.55 + 0.7 * Math.min(1, up * 1.4);
        }
      }
      wasHere = true;
      // The wave Bitcoin's note sends over the floor, lighting the pipes as it reaches the wall.
      if (waveT >= 0) {
        waveT += dt;
        const t = waveT / 2.6;
        waveNode.visible = t < 1;
        if (t < 1) { waveNode.scale.x = waveNode.scale.z = 0.5 + t * waveReach; waveNode.glow = 1 - t; }
        else { waveT = -1; for (const q of pipes) q.glow = Math.max(q.glow, 0.7); }
      }
      for (let k = 0; k < pipes.length; k++) {
        const q = pipes[k];
        q.glow = Math.max(0, q.glow - dt * (song >= 0 ? 0.55 : 0.4));
        q.node.glow = (song >= 0 ? k < pipeOf(Math.min(songEra, ERAS.length - 1)) ? 0.8 : 0.55 : 0.75) + q.glow * 0.9;
        q.core.glow = q.node.glow * (0.8 + q.glow * 0.8); q.foot.glow = 1 + q.glow * 0.3;
      }
      // Swimming along a set, each pipe speaks as it is passed.
      if (here && song < 0) {
        let by = -1, near = 1.5;
        for (let k = 0; k < pipes.length; k++) { const d = Math.hypot(p.x - pipes[k].x, p.z - pipes[k].z); if (d < near && p.y < FLOOR + 6) { near = d; by = k; } }
        if (by !== passed) { passed = by; if (by >= 0) speak(by, 1.1); }
      } else passed = -1;
      // The disc turns while it plays, a turn an era, and creeps on when it rests.
      disc_.rotation.z -= dt * (song >= 0 && songEra < ERAS.length ? TAU / LONG : 0.06);
      crank.rotation.x = -disc_.rotation.z * 2;
      disc_.glow = 1 + (song >= 0 ? 0.25 : 0.05 * Math.sin(time * 1.1));
      {
        const dx = camera.position.x - count.position.x, dz = camera.position.z - count.position.z;
        count.rotation.y = Math.atan2(dx, dz);
        count.position.y = FLOOR + 6.2 + Math.sin(time * 0.8) * 0.08;
      }
      eelTime += dt * (1 + sound * 0.8);
      for (const e of eels) layEel(e, dt);
      piranhas.update(dt, p, sound);
      // The press: its lever down and back, its rollers and wheel spinning up and running down.
      run += dt;
      const pull = run < 0.18 ? run / 0.18 : Math.max(0, 1 - (run - 0.18) / 0.9), spin = run < 3 ? Math.sin(Math.min(1, run / 3) * Math.PI) : 0;
      lever.rotation.x = -0.35 + pull * 1.35;
      rollers[0].rotation.x += spin * 9 * dt; rollers[1].rotation.x -= spin * 9 * dt; wheel.rotation.x += spin * 6 * dt;
      // The paper: thrown from the press, round the cave and down, where it lies; left alone, the tide carries it off.
      if (!flood) return;
      quiet += dt;
      if (quiet > TIDE) {
        ebb = Math.max(0, ebb - dt / 5);
        if (!ebb) { flood = 0; ebb = 1; quiet = 0; drift.visible = false; paintDial(); hud.toast("The tide carries the paper away", "deep-voice"); return; }
      }
      const c0 = Math.cos(P.turn), s0 = Math.sin(P.turn), mx = P.x + s0 * 0.9, mz = P.z + c0 * 0.9;
      for (let i = 0; i < CAP; i++) {
        const o = i * 20, q = i * 5, pulled = Math.floor(i / NOTES_A_PULL), t = pulled < flood ? time - printedAt[pulled] - seed[q + 2] : -1;
        if (t < 0) { data[o] = data[o + 5] = data[o + 10] = 0; continue; }
        const fall = Math.min(1, t / seed[q + 3]), out = Math.min(1, t / 3.5), k = out * out * (3 - 2 * out), a = seed[q] + (1 - fall) * (1 - fall) * 5, r = seed[q + 1];
        const x = GROTTO.x + Math.cos(a) * r, z = GROTTO.z + Math.sin(a) * r, high = FLOOR + 1.2 + Math.sin(Math.min(1, t / 3.5) * Math.PI * 0.5) * (3.2 + (seed[q + 4] % 1) * 4);
        const y = high + (FLOOR + 0.07 + (i % 9) * 0.012 - high) * fall * fall, flutter = 1 - fall * fall;
        const yaw = seed[q + 4] + t * flutter * 1.4, tip = Math.PI / 2 + flutter * Math.sin(t * 2.2 + seed[q + 4]) * 1.1, s = ebb * Math.min(1, t * 4);
        const cy = Math.cos(yaw) * s, sy = Math.sin(yaw) * s, ct = Math.cos(tip), st = Math.sin(tip);
        data[o] = cy; data[o + 2] = -sy;
        data[o + 4] = sy * st; data[o + 5] = ct * s; data[o + 6] = cy * st;
        data[o + 8] = sy * ct; data[o + 9] = -st * s; data[o + 10] = cy * ct;
        data[o + 12] = mx + (x - mx) * k; data[o + 13] = y + (1 - ebb) * 5; data[o + 14] = mz + (z - mz) * k;
      }
      drift.instanceVersion++;
    };
    // The struck voices' own light, after the scene's: `light` writes one and returns the next slot.
    const lightsOn = (n, light) => {
      for (const v of voices) if (v.e > 0.03) { const c = v.water.geometry.faces[0].color; n = light(n, v.x, FLOOR + 2.4, v.z, 13, c[0] / 255 * 1.7 * v.e, c[1] / 255 * 1.7 * v.e, c[2] / 255 * 1.7 * v.e); }
      return n;
    };
    // The keys: 1 to 7 ring the moneys in the order people came to them, 8 pulls the lever, 9 plays the song.
    const key = (e) => {
      const n = e.ctrlKey || e.metaKey || e.altKey ? 0 : "123456789".indexOf(e.key) + 1;
      if (organ.seated && "1234567890".includes(e.key) && !(e.ctrlKey || e.metaKey || e.altKey)) { organ.digit(e.key); return true; }
      if (!n) return false;
      if (n <= 7) strike(n % 7); else if (n === 8) print(); else play();
      return true;
    };
    const tip = (owner) => owner.kind === "piranha" ? piranhas.tip : owner.kind === "voice" ? `${SLOTS[owner.index].name} · ring it` : owner.kind === "printer" ? "The Printer · pull the lever" : owner.kind === "era" ? "Crystal organ pipe · play it" : organ.kinds.has(owner.kind) ? organ.tip(owner) : song >= 0 ? "The 21 Million Song · tap to stop it" : "Bitcoin’s music box · tap to hear all 21 million";
    const tap = (owner) => { if (owner.kind === "piranha") piranhas.tap(); else if (owner.kind === "voice") strike(owner.index); else if (owner.kind === "printer") print(); else if (owner.kind === "song") play(); else if (owner.kind === "era") speak(owner.index, 2.2); else if (organ.kinds.has(owner.kind)) organ.tap(owner); };
    const dispose = () => { bells.dispose(); };
    return { organ, piranhas, update, bells, lightsOn, key, tip, tap, strike, print, play, speak, dispose, get sound() { return sound; }, get song() { return song; }, get flood() { return flood; }, songTo(t) { song = t; songEra = -1; } };
  };
  BL.deepInstrument = { SLOTS, ERAS, SONG, create };
})();
