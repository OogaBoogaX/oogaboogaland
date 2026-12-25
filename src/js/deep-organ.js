// The great organ of the Hall of Broken Money: a balcony like an opened scallop shell, high on the cave's wall over the
// silver, and on it a pipe organ in gold, three towers of pipes over a console of three manuals, stops and pedals. Tapped, it
// plays by itself, a piece at a time (`PIECES`, written out here from scores long out of copyright), its keys and pedals
// going down, its pipes lit as they speak and blowing bubbles, great ones for the low notes; sat at, the visitor plays it, by its keys or the number row. Its sound
// is deep-bells.js's `great`. `create` builds a visit's nodes once and `update` writes them in place, allocating nothing.
//
// Its frame: +z out over the hall, the bass on -x, y 0 the balcony's floor.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const DM = BL.deepModels, M = BL.models, D = DM.DECO, { hexToRgb: rgb } = BL.math;
  const { GROTTO, both, ball, panel } = DM;
  const { createNode, addChild } = BL.scene;
  const TAU = Math.PI * 2, AT = Object.freeze({ x: GROTTO.x, y: GROTTO.floor + 8.2, z: GROTTO.z + 11.9 });
  const soft = (g) => { g.castShadow = false; return g; };
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const HALF = 6, BACK = -6.4, front = (x) => 3.4 - 0.05 * x * x;
  const LOW = 36, HIGH = 84, BLACK = [1, 3, 6, 8, 10], isBlack = (m) => BLACK.includes(m % 12);
  // A key's place along a manual: the white ones `KEY` apart, a black one over the gap before the next.
  const KEY = 0.09, whites = (m) => Math.floor((m - LOW) / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][(m - LOW) % 12], keyX = (m) => (whites(m) - 14 + (isBlack(m) ? 0.5 : 0)) * KEY;
  const MANUALS = Object.freeze([0, 1, 2].map((j) => Object.freeze({ y: 1.08 + j * 0.16, z: 0.74 - j * 0.24 })));

  // ---------- the music ----------
  // Each a list of `[second, midi, seconds held, the manual (3 the pedals)]` in order, and how long it runs.
  // Nothing it plays is cheerful: they are the pieces people reached for when the world they knew was breaking.
  // The plainchant of the Day of Wrath, alone in the depths, then in full chords over the pedals.
  const diesIrae = () => {
    const out = [], beat = 0.66, tune = [65, 64, 65, 62, 64, 60, 62, 62, 65, 65, 67, 65, 64, 62, 60, 64, 65, 64, 62], slow = (k) => k === 7 || k === 18 ? 2.2 : 1, UNDER = { 65: [57, 62, 38], 64: [57, 61, 45], 62: [53, 57, 38], 60: [52, 55, 36], 67: [58, 62, 43] };
    let t = 0;
    for (const full of [false, true]) {
      tune.forEach((m, k) => {
        const d = beat * slow(k) * 0.95;
        if (!full) out.push([t, m - 12, d, 0], [t, m - 24, d, 3]);
        else { const [a, b, foot] = UNDER[m]; out.push([t, m + 12, d, 2], [t, m, d, 1], [t, a, d, 0], [t, b, d, 0], [t, foot, d, 3]); }
        t += beat * slow(k);
      });
      t += beat;
    }
    for (const m of [38, 50, 57, 62, 65, 74]) out.push([t, m, 5, m < 45 ? 3 : 0]);
    return out;
  };
  // Chopin's funeral march: two chords, tolling, and over them a tune that can hardly leave its one note.
  const march = () => {
    const out = [], q = 0.98, first = [[0, 58, 1], [1, 58, 0.75], [1.75, 58, 0.25], [2, 58, 2]], second = [[0, 61, 0.75], [0.75, 60, 0.25], [1, 60, 0.75], [1.75, 58, 0.25], [2, 58, 0.75], [2.75, 57, 0.25], [3, 58, 1]];
    [first, first, first, second, first, first, first, second].forEach((bar, n) => {
      for (let k = 0; k < 4; k++) for (const m of k % 2 ? [42, 49] : [46, 53]) out.push([(n * 4 + k) * q, m, q * 0.9, m < 48 ? 3 : 0]);
      for (const [at, m, d] of bar) { out.push([(n * 4 + at) * q, m, d * q * 0.94, 1]); if (n > 3) out.push([(n * 4 + at) * q, m + 12, d * q * 0.94, 2]); }
    });
    for (const m of [46, 53, 58, 61]) out.push([32 * q, m, 4.5, m < 48 ? 3 : 0]);
    return out;
  };
  // Written for this hall: over a bass that steps down and down, as laments have for centuries, a tune is debased as a
  // coin is, round by round, until only the bass is left, and then one note.
  const lament = () => {
    const out = [], beat = 0.85, bass = [50, 49, 48, 47, 46, 45, 45], tune = [69, 74, 77, 76, 76, 73, 69, 73, 78, 74, 72, 69, 74, 71, 67, 71, 70, 74, 77, 74, 76, 73, 69, 64, 74, 73, 69, 61], KEPT = [() => true, (k) => k % 4 !== 3, (k) => k % 2 === 0, (k) => k % 4 === 0, () => false], round = bass.length * 2 * beat;
    KEPT.forEach((keeps, r) => {
      bass.forEach((m, k) => { out.push([r * round + k * 2 * beat, m, 1.9 * beat, 3]); if (r < 4) out.push([r * round + k * 2 * beat, m + [15, 15, 18, 15, 16, 16, 12][k], 1.9 * beat, 0]); });
      tune.forEach((m, k) => { if (!keeps(k)) return; let n = k + 1; while (n < tune.length && !keeps(n)) n++; out.push([r * round + k * beat / 2, m - (r === 3 ? 12 : 0), (n - k) * beat / 2 * 0.92, r === 0 ? 2 : 1]); });
    });
    out.push([5 * round, 38, 6, 3]);
    return out;
  };
  const toccata = () => {
    const out = [], say = (t, m, d, manual) => { out.push([t, m, d, manual]); out.push([t, m - 12, d, manual ? manual - 1 : 0]); };
    const call = (t, top, manual) => { say(t, top, 0.11, manual); say(t + 0.12, top - 2, 0.11, manual); say(t + 0.24, top, 1.2, manual); };
    call(0, 81, 2); [79, 77, 76, 74, 73].forEach((m, k) => say(1.75 + k * 0.1, m, 0.09, 2)); say(2.25, 74, 1.1, 2);
    call(4, 69, 1); [64, 65, 61].forEach((m, k) => say(5.8 + k * 0.32, m, 0.3, 1)); say(6.76, 62, 1.1, 1);
    call(8.6, 57, 1); [55, 53, 52, 50, 49].forEach((m, k) => say(10.35 + k * 0.1, m, 0.09, 1)); say(10.85, 50, 1.2, 1);
    out.push([12.7, 38, 8, 3]);
    [49, 52, 55, 58, 61, 64].forEach((m, k) => out.push([13.4 + k * 0.36, m, 3.9 - k * 0.36, k > 2 ? 1 : 0]));
    for (const m of [50, 54, 57, 62, 66]) out.push([17.5, m, 4.2, 0]);
    return out;
  };
  const PIECES = [
    ["Toccata in D minor", "J. S. Bach, about 1705. The sound of dread ever since", toccata],
    ["Dies Irae, the Day of Wrath", "a chant from the 1200s: “the world dissolves in ashes”", diesIrae],
    ["Funeral March", "Frédéric Chopin, 1839. Played when nations bury their dead", march],
    ["Lament for Broken Money", "each round the tune is clipped, like a coin, until nothing is left", lament]
  ].map(([name, line, write]) => {
    const notes = write().filter(([, m]) => m >= LOW && m <= HIGH).sort((a, b) => a[0] - b[0]);
    return Object.freeze({ name, line, notes, length: notes.reduce((t, n) => Math.max(t, n[0] + n[2]), 0) + 1.2 });
  });

  // ---------- geometry ----------
  // Polished gold by the way a face looks: bright toward the upper left, dark at its turning, a warm edge beyond.
  const DARK = rgb("#4a280c"), GOLD = rgb("#b5782a"), BRIGHT = rgb("#f5d594");
  const gold = (a) => { const s = Math.cos(a + 0.55), e = Math.cos(a - 1.35); return s > 0 ? blend(GOLD, BRIGHT, Math.pow(s, 7) * 0.95) : blend(GOLD, DARK, Math.min(1, -s * 1.3) * (1 - Math.max(0, e) * 0.5)); };
  // A gold pipe of radius 1 for the scene to size: its `foot` with the mouth over it, its `body`, a unit tall, and `crown`.
  const pipe = M.cached(() => {
    const N = 14, foot = M.geometry(), body = M.geometry(), at = (k, y, r) => [Math.sin((k + 0.5) / N * TAU) * r, y, Math.cos((k + 0.5) / N * TAU) * r];
    const shade = (k) => gold((k + 1) / N * TAU), seam = rgb("#2a1608");
    for (let k = 0; k < N; k++) {
      both(foot, [at(k, 0, 0.3), at(k + 1, 0, 0.3), at(k + 1, 2.4, 1), at(k, 2.4, 1)], shade(k), 0.24);
      if (k !== N - 1) both(foot, [at(k, 2.4, 1), at(k + 1, 2.4, 1), at(k + 1, 3.6, 1), at(k, 3.6, 1)], shade(k), 0.24);
      both(body, [at(k, 0, 1), at(k + 1, 0, 1), at(k + 1, 1, 1), at(k, 1, 1)], shade(k), 0.24);
    }
    const w = Math.sin(TAU / N / 2) * 1.5, z = 0.99;
    both(foot, [[-w, 2.55, z], [w, 2.55, z], [w, 2.95, z], [-w, 2.95, z]], seam, 0);
    both(foot, [[-w, 2.4, z + 0.06], [w, 2.4, z + 0.06], [w, 2.58, z + 0.16], [-w, 2.58, z + 0.16]], BRIGHT, 0.36);
    both(foot, [[-w, 2.95, z + 0.01], [w, 2.95, z + 0.01], [0, 4.1, z + 0.04]], BRIGHT, 0.34);
    const crown = M.geometry();
    for (let k = 0; k < N; k++) { both(crown, [at(k, -0.25, 1.1), at(k + 1, -0.25, 1.1), at(k + 1, 0.05, 1.1), at(k, 0.05, 1.1)], blend(shade(k), BRIGHT, 0.25), 0.32); both(crown, [at(k, 0.05, 1.1), at(k + 1, 0.05, 1.1), at(k + 1, 0.05, 0.78), at(k, 0.05, 0.78)], BRIGHT, 0.3); both(crown, [at(k, -0.1, 0.78), at(k + 1, -0.1, 0.78), [0, -0.1, 0]], seam, 0); }
    return { foot: soft(foot), body: soft(body), crown: soft(crown) };
  });
  // Where its pipes stand: three round towers and the flats between, every one `r` round and `tall`, from the case's top.
  const CASE = 2.4, ranks = (() => {
    const out = [], tower = (cx, cz, n, round, r, tall, less) => { for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * (n > 5 ? 0.44 : 0.52); out.push({ x: cx + Math.sin(a) * round, z: cz + Math.cos(a) * round, r, tall: tall - Math.abs(k - (n - 1) / 2) * less }); } };
    tower(0, -0.85, 7, 0.82, 0.165, 5.6, 0.3); tower(-3.7, -0.75, 5, 0.6, 0.145, 4.7, 0.25); tower(3.7, -0.75, 5, 0.6, 0.145, 4.65, 0.25);
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) out.push({ x: s * (1.14 + k * 0.29), z: -0.42, r: 0.118, tall: 3.95 - Math.sin(k / 6 * Math.PI) * 0.75 - k * 0.03 - (s > 0 ? 0.02 : 0) });
    return out.sort((a, b) => b.tall - a.tall);
  })();
  const pipeFor = (m) => Math.min(ranks.length - 1, Math.floor((m - LOW) / (HIGH - LOW + 1) * ranks.length));
  // A scallop in gold, its ribs fanning up from its hinge, facing +z.
  const scallop = (R, n = 11) => {
    const g = M.geometry(), N = n * 4, rim = (k) => R * (0.94 + 0.07 * Math.abs(Math.sin(k / 4 * Math.PI))) * (0.86 + 0.14 * Math.sin(k / N * Math.PI)), at = (k, t) => { const a = Math.PI * (0.06 + 0.88 * k / N), q = rim(k) * t; return [-Math.cos(a) * q, Math.sin(a) * q, R * (0.1 + 0.26 * Math.sin(t * Math.PI * 0.8) + 0.07 * Math.abs(Math.sin(k / 4 * Math.PI)) * t)]; };
    for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) both(g, j ? [at(k, j / 4), at(k, (j + 1) / 4), at(k + 1, (j + 1) / 4), at(k + 1, j / 4)] : [at(k, 0), at(k, 0.25), at(k + 1, 0.25)], blend(blend(DARK, GOLD, 0.35 + j * 0.2), BRIGHT, [0.05, 0.75, 0.4, 0][k % 4]), 0.26);
    return M.merge(g, ball(R * 0.15, "#fff0d2", 0.9, 0, R * 0.04, R * 0.28, 12));
  };
  // The balcony: the shell that carries it, opened up under its floor; the floor, inlaid as a shell is ribbed; its gold edge;
  // and its balustrade, open in the middle between two lamps.
  const balcony = M.cached(() => {
    const g = M.geometry(), N = 66, HINGE = { y: -5.4, z: -5.9 }, rim = (k) => { const x = (k / N * 2 - 1) * HALF; return [x, front(x)]; };
    const under = (k, t) => { const [x, z] = rim(k), s = Math.cos(t * Math.PI / 2), rib = 1 + 0.045 * Math.abs(Math.sin(k / 6 * Math.PI)) * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.15)); return [x * s * rib, -0.55 + (HINGE.y + 0.55) * Math.sin(t * Math.PI / 2) * (0.96 + 0.04 * rib), HINGE.z + (z - HINGE.z) * s * rib]; };
    const groove = rgb("#1d4f5b"), ridge = rgb("#e8d6b0"), honey = rgb("#b98f52");
    for (let k = 0; k < N; k++) {
      const high = Math.abs(Math.sin((k + 0.5) / 6 * Math.PI));
      for (let j = 0; j < 9; j++) both(g, [under(k, j / 9), under(k + 1, j / 9), under(k + 1, (j + 1) / 9), under(k, (j + 1) / 9)], blend(blend(groove, honey, high * 0.8), ridge, Math.pow(high, 3) * 0.85 * (1 - j / 14)), 0.1 + high * 0.16);
      const [x0, z0] = rim(k), [x1, z1] = rim(k + 1), step = [[0.12, 0], [0.12, 0.05], [0.04, 0.08], [0.04, 0.3], [0.1, 0.34], [0.1, 0.42], [0, 0.55]];
      for (let j = 0; j < step.length - 1; j++) both(g, [[x0, -step[j][1], z0 + step[j][0]], [x1, -step[j][1], z1 + step[j][0]], [x1, -step[j + 1][1], z1 + step[j + 1][0]], [x0, -step[j + 1][1], z0 + step[j + 1][0]]], j === 2 ? rgb("#123744") : j % 2 ? GOLD : BRIGHT, 0.24);
      both(g, [[x0, 0, z0 + 0.12], [x1, 0, z1 + 0.12], [x1, 0, z1 - 0.1], [x0, 0, z0 - 0.1]], GOLD, 0.26);
      for (let j = 0; j < 5; j++) { const p = (x, z, t) => [x * t, 0, BACK + (z - 0.1 - BACK) * t]; both(g, [p(x0, z0, j / 5), p(x1, z1, j / 5), p(x1, z1, (j + 1) / 5), p(x0, z0, (j + 1) / 5)], k % 6 === 0 ? GOLD : rgb(Math.floor(k / 6) % 2 ? "#1c4c58" : "#143843"), k % 6 === 0 ? 0.2 : 0.16); }
    }
    for (const s of [-1, 1]) both(g, [[s * HALF, 0, front(HALF)], [s * HALF, 0, BACK], [s * HALF, -0.55, BACK], [s * HALF, -0.55, front(HALF)]], rgb("#123744"), 0.14);
    const parts = [g], turned = { profile: [[0.07, 0], [0.07, 0.06], [0.035, 0.1], [0.075, 0.3], [0.03, 0.5], [0.05, 0.62], [0.05, 0.7]], segments: 8, color: (t) => t < 0.2 || t > 0.85 ? "#b5782a" : "#fff0d2", emissive: 0.26 };
    const rail = (path, n) => { for (let k = 0; k <= n; k++) { const p = path(k / n); parts.push(M.moved(M.lathe(turned), p.x, 0, p.z)); } parts.push(M.tube({ path: (t) => ({ ...path(t), y: 0.76 }), radius: () => 0.065, rings: 18, segments: 8, colorFn: () => "#c08433", emissive: 0.28 })); };
    for (const s of [-1, 1]) {
      rail((t) => { const x = s * (1.5 + t * (HALF - 1.5 - 0.1)); return { x, y: 0, z: front(x) - 0.12 }; }, 12);
      for (let k = 1; k <= 9; k++) parts.push(M.moved(M.lathe(turned), s * (HALF - 0.1), 0, front(HALF) - 0.12 - k / 9 * 3.4));
      parts.push(M.beam(s * (HALF - 0.1), 0.76, front(HALF) - 0.12, s * (HALF - 0.1), 0.76, front(HALF) - 3.6, 0.13, "#c08433", 0.28));
      for (const x of [1.35, HALF - 0.1]) parts.push(M.moved(M.lathe({ profile: [[0.17, 0], [0.17, 0.08], [0.11, 0.14], [0.11, 0.82], [0.17, 0.88], [0.17, 0.95], [0.04, 1]], segments: 10, color: (t) => t > 0.25 && t < 0.6 ? "#123744" : "#b5782a", emissive: 0.26 }), s * x, 0, front(x) - 0.12), ball(0.17, "#fff0d2", 0.95, s * x, 1.16, front(x) - 0.12, 16), M.moved(M.ring({ r: 0.16, thickness: 0.025, y: 1.04, segments: 20, color: "#ffdc92", emissive: 0.5 }), s * x, 0, front(x) - 0.12));
    }
    return soft(M.merge(...parts));
  });
  const LACQUER = "#10323d", TRIM = "#b5782a", SHINE = "#dcae5e";
  const box = (w, h, d, color, x, y, z, emissive = 0.14) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  // A panel of lacquer in a gold frame, its face at `z`.
  const framed = (w, h, x, y, z) => [box(w, h, 0.03, "#174653", x, y, z), ...[-1, 1].flatMap((s) => [box(w + 0.06, 0.045, 0.06, TRIM, x, y + s * h / 2, z, 0.28), box(0.045, h + 0.06, 0.06, TRIM, x + s * w / 2, y, z, 0.28)])];
  // The case behind the pipes: a base of panels, the board at their back, the bulges the towers stand on and the
  // crowned canopies over them, a shell over each flat and the greatest at its head.
  const organCase = M.cached(() => {
    const parts = [box(8.9, CASE - 0.1, 1.1, LACQUER, 0, CASE / 2 - 0.05, -0.9), box(9.1, 0.1, 1.3, TRIM, 0, 0.05, -0.85, 0.28), box(9.1, 0.12, 1.32, TRIM, 0, CASE - 0.06, -0.84, 0.28), box(9, 0.04, 1.36, SHINE, 0, CASE + 0.02, -0.84, 0.36)];
    for (const x of [-3.7, -2.35, 2.35, 3.7]) parts.push(...framed(1.1, 1.7, x, 1.15, -0.34), M.moved(scallop(0.36, 7), x, 1.2, -0.36), box(0.05, 0.6, 0.03, TRIM, x, 0.75, -0.32, 0.3));
    // The board, arched between the towers.
    const g = M.geometry(), top = (x) => { const a = Math.abs(x); return CASE + (a < 1 ? 5.7 : a < 2.95 ? 4.45 - Math.sin((a - 1) / 1.95 * Math.PI) * 0.45 : 4.75); }, N = 60;
    for (let k = 0; k < N; k++) { const x0 = (k / N * 2 - 1) * 4.45, x1 = ((k + 1) / N * 2 - 1) * 4.45, y0 = top(x0 + 1e-4), y1 = top(x1 - 1e-4); both(g, [[x0, CASE, -1.15], [x1, CASE, -1.15], [x1, y1, -1.15], [x0, y0, -1.15]], rgb(k % 2 ? "#0d2b35" : "#113641"), 0.1); both(g, [[x0, y0, -1.2], [x1, y1, -1.2], [x1, y1, -0.2], [x0, y0, -0.2]], GOLD, 0.26); both(g, [[x0, y0, -0.18], [x1, y1, -0.18], [x1, y1 + 0.16, -0.14], [x0, y0 + 0.16, -0.14]], BRIGHT, 0.3); }
    parts.push(g);
    for (const x of [-4.45, -2.95, -0.98, 0.98, 2.95, 4.45]) parts.push(M.moved(M.lathe({ profile: [[0.13, 0], [0.13, 0.12], [0.07, 0.2], [0.065, 4.3], [0.12, 4.42], [0.12, 4.52]], segments: 10, color: (t) => t > 0.3 && t < 0.7 ? "#c08433" : SHINE, emissive: 0.28 }), x, CASE, -0.3));
    for (const [x, R, H, z] of [[0, 1.14, 5.82, -0.85], [-3.7, 0.88, 4.92, -0.75], [3.7, 0.88, 4.92, -0.75]]) {
      parts.push(M.moved(M.lathe({ profile: [[0.08, -1.15], [0.2, -1.05], [R * 0.45, -0.7], [R * 0.85, -0.25], [R, -0.12], [R, 0.02], [0.01, 0.03]], segments: 28, color: (t) => t < 0.2 || t > 0.75 ? TRIM : t > 0.5 ? "#174653" : "#8f5d20", emissive: 0.24 }), x, CASE, z));
      parts.push(M.moved(M.lathe({ profile: [[0.01, 0], [R, 0], [R * 1.1, 0.06], [R * 1.1, 0.16], [R, 0.22], [R * 0.9, 0.34], [R * 0.55, 0.5], [R * 0.2, 0.72], [0.1, 0.86], [0.01, 0.88]], segments: 28, color: (t) => t < 0.4 ? SHINE : t < 0.6 ? TRIM : "#8f5d20", emissive: 0.27 }), x, CASE + H, z), ball(0.17, "#fff0d2", 0.95, x, CASE + H + 1, z, 14));
      for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.36; parts.push(ball(0.055, "#fff0d2", 0.7, x + Math.sin(a) * R * 1.12, CASE + H + 0.11, z + Math.cos(a) * R * 1.12, 8)); }
    }
    parts.push(M.moved(scallop(0.74, 13), 0, CASE + 5.95, 0.24));
    for (const s of [-1, 1]) parts.push(M.moved(scallop(0.5, 9), s * 1.98, CASE + 4.12, -0.18), M.moved(scallop(0.46, 9), s * 3.7, CASE + 5, 0.1));
    return soft(M.merge(...parts));
  });
  // The console: its desk and cheeks, the rails the manuals lie between, the stops either side and the music's desk.
  const consoleParts = M.cached(() => {
    const parts = [box(3.2, 0.98, 0.95, LACQUER, 0, 0.5, 0.15), ...framed(2.5, 0.6, 0, 0.55, 0.64), box(3.3, 0.05, 1.5, TRIM, 0, 1, 0.42, 0.28), M.moved(scallop(0.26, 7), 0, 0.44, 0.63)];
    for (const s of [-1, 1]) {
      parts.push(box(0.12, 1.05, 1.55, LACQUER, s * 1.58, 1.2, 0.36), box(0.15, 0.05, 1.6, TRIM, s * 1.58, 1.74, 0.36, 0.3), M.moved(M.lathe({ profile: [[0.11, 0], [0.11, 0.06], [0.05, 0.12], [0.06, 0.9], [0.1, 0.97]], segments: 10, color: () => TRIM, emissive: 0.28 }), s * 1.5, 0, 1.06));
      // The stops: ivory knobs in three rows on a jamb turned toward the player.
      const jamb = M.merge(box(0.56, 0.72, 0.05, "#174653", 0, 0, 0), ...[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((k) => M.moved(M.turnedX(M.lathe({ profile: [[0.018, 0], [0.018, 0.07], [0.045, 0.08], [0.05, 0.11], [0.04, 0.125], [0.01, 0.125]], segments: 10, color: (t) => t > 0.5 ? "#fff6e0" : TRIM, emissive: 0.3 }), Math.PI / 2), -0.195 + k * 0.13, 0.22 - r * 0.21, 0.02))));
      parts.push(M.moved(M.turnedY(jamb, -s * 0.62), s * 1.42, 1.98, 0.28), box(0.62, 0.05, 0.4, TRIM, s * 1.42, 1.6, 0.2, 0.28));
    }
    for (const { y, z } of MANUALS) parts.push(box(2.86, 0.07, 0.4, "#0d2830", 0, y - 0.07, z + 0.17), box(2.8, 0.1, 0.05, TRIM, 0, y + 0.02, z - 0.03, 0.26), ...[-1, 1].map((s) => box(0.1, 0.11, 0.38, "#5a2a14", s * 1.38, y, z + 0.17)));
    parts.push(box(2.9, 0.5, 0.06, LACQUER, 0, 1.75, 0.16), M.moved(M.turnedX(M.merge(box(1.9, 0.92, 0.05, LACQUER, 0, 0, 0), ...[-1, 1].flatMap((s) => [box(1.96, 0.05, 0.08, TRIM, 0, s * 0.46, 0.01, 0.3), box(0.05, 0.92, 0.08, TRIM, s * 0.95, 0, 0.01, 0.3)]), box(1.9, 0.05, 0.16, SHINE, 0, -0.4, 0.07, 0.3)), -0.22), 0, 2.3, 0.42), box(1.9, 0.05, 0.42, TRIM, 0, 1.9, 0.3, 0.28));
    for (const s of [-1, 1]) parts.push(M.moved(M.lathe({ profile: [[0.09, 0], [0.03, 0.05], [0.022, 0.5], [0.07, 0.54]], segments: 10, color: () => TRIM, emissive: 0.3 }), s * 1.2, 1.98, 0.14), ball(0.12, "#ffe9c0", 1, s * 1.2, 2.62, 0.14, 14));
    return soft(M.merge(...parts));
  });
  const CUSHION_Y = 0.82, CUSHION_H = 0.08;
  const bench = M.cached(() => soft(M.merge(box(1.7, 0.08, 0.5, LACQUER, 0, 0.74, 0), box(1.74, 0.03, 0.54, TRIM, 0, 0.7, 0, 0.28), box(1.6, CUSHION_H, 0.42, D.wine, 0, CUSHION_Y, 0, 0.16), ...[-1, 1].flatMap((s) => [-1, 1].map((d) => M.moved(M.lathe({ profile: [[0.07, 0], [0.03, 0.08], [0.055, 0.35], [0.03, 0.6], [0.06, 0.7]], segments: 9, color: () => TRIM, emissive: 0.26 }), s * 0.75, 0, d * 0.18))))));
  // A key, its hinge at the origin and its front toward +z; and a pedal.
  const keys = M.cached(() => ({
    white: soft(M.merge(box(KEY - 0.008, 0.035, 0.31, "#f6ead2", 0, 0, 0.175, 0.3), box(KEY - 0.008, 0.03, 0.012, "#c9b48c", 0, -0.02, 0.334, 0.2))),
    black: soft(M.merge(box(0.05, 0.05, 0.2, "#1a1216", 0, 0.035, 0.11, 0.05), box(0.036, 0.006, 0.17, "#4a3a44", 0, 0.062, 0.11, 0.12))),
    pedal: soft(M.merge(box(0.075, 0.05, 0.75, "#b9864a", 0, 0, 0.38, 0.14), box(0.08, 0.02, 0.1, SHINE, 0, 0.03, 0.72, 0.3))),
    sharp: soft(box(0.07, 0.1, 0.34, "#241416", 0, 0.06, 0.17, 0.08))
  }));
  const plate = M.cached(() => ({ face: DM.gilt(4.9, 1.1, [["The Great Organ", 0.42, 0.4], ["laments for broken times · tap to hear one", 0.21, 0.74]], 300), back: soft(M.merge(box(5.1, 1.3, 0.1, TRIM, 0, 0, -0.07, 0.34), box(4.98, 1.18, 0.12, "#0c2833", 0, 0, -0.065, 0.1), ...[-1, 1].flatMap((s) => [M.moved(scallop(0.34, 9), s * 2.62, -0.1, -0.06), ball(0.08, "#fff0d2", 0.95, s * 2.5, 0.68, 0, 10)]))) }));
  const music = M.cached(() => panel(1.5, 0.72, 420, (ctx, W, H) => {
    ctx.fillStyle = "#f3e6c8"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(90,60,30,0.35)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    const A = [4, 3, 2, 1, 0, -1, 0, 1], B = [2, 4, 6, 5, 4, 2, 4, 3];
    for (const page of [0, 1]) for (let s = 0; s < 4; s++) {
      const x = W * (0.04 + page * 0.5), y = H * (0.14 + s * 0.22), gap = H * 0.022;
      ctx.lineWidth = 1.4; ctx.strokeStyle = "#5b432a";
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x, y + k * gap); ctx.lineTo(x + W * 0.42, y + k * gap); ctx.stroke(); }
      ctx.fillStyle = "#2a1a10"; ctx.font = `${H * 0.13}px Georgia, serif`; ctx.fillText(s % 2 ? "?" : "&", x + 2, y + gap * 4);
      for (let k = 0; k < 8; k++) { const px = x + W * (0.07 + k * 0.043), py = y + gap * 4 - (s % 2 ? B : A)[(k + page * 3) % 8] * gap / 2 - gap; ctx.beginPath(); ctx.ellipse(px, py, gap * 0.62, gap * 0.46, -0.3, 0, TAU); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#2a1a10"; ctx.beginPath(); ctx.moveTo(px + gap * 0.55, py); ctx.lineTo(px + gap * 0.55, py - gap * 2.8); ctx.stroke(); }
    }
  }, 0.5));

  const create = ({ root, pick, hud, bells, signal }) => {
    const base = createNode({ position: { x: AT.x, y: AT.y, z: AT.z }, rotation: { x: 0, y: Math.PI, z: 0 } }), K = keys(), P = pipe();
    const add = (geometry, position, rotation) => { const n = createNode({ geometry, ...(position && { position }), ...(rotation && { rotation }) }); addChild(base, n); return n; };
    // What a pointer's ray meets of it, in its own frame: boxes, since a sphere round so wide a thing would take every
    // tap near it. `boxT` is how far along the ray box `b` (its low corner, then its high one) is met, or Infinity.
    const boxT = (r, b) => {
      const ox = AT.x - r.ox, oy = r.oy - AT.y, oz = AT.z - r.oz, dx = -r.dx, dy = r.dy, dz = -r.dz;
      let near = 0, far = Infinity;
      for (let k = 0; k < 3; k++) {
        const p = k === 0 ? ox : k === 1 ? oy : oz, d = k === 0 ? dx : k === 1 ? dy : dz;
        if (Math.abs(d) < 1e-9) { if (p < b[k] || p > b[k + 3]) return Infinity; continue; }
        const a = (b[k] - p) / d, c = (b[k + 3] - p) / d;
        near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c));
      }
      return near <= far ? near : Infinity;
    };
    const BODY = [[-4.5, 0, -1.5, 4.5, CASE + 5.2, -0.2], [-1.7, 0, -0.4, 1.7, 2.8, 0.62], [-2.6, -1.65, 3.4, 2.6, -0.25, 3.95], [-HALF, -0.5, -1, HALF, 0, 1.6], [-4.2, -2.6, -1, 4.2, -0.1, 2.5]], SEAT = [-0.86, 0, 1.48, 0.86, 0.9, 2.02], ROW = [-29 / 2 * KEY, MANUALS[0].y - 0.03, MANUALS[0].z, 29 / 2 * KEY, MANUALS[0].y + 0.06, MANUALS[0].z + 0.36];
    const GREAT = { kind: "great", pickRay: (r) => { let t = Infinity; for (const b of BODY) t = Math.min(t, boxT(r, b)); return t; } };
    const BENCH = { kind: "bench", pickRay: (r) => boxT(r, SEAT) };
    // The key under the ray: a black one where one stands, else the white.
    const ROWS = { kind: "manual", index: 60, pickRay: (r) => {
      const t = boxT(r, ROW);
      if (t === Infinity) return t;
      const x = AT.x - r.ox - r.dx * t, z = AT.z - r.oz - r.dz * t - ROW[2];
      let best = 9;
      for (let m = LOW; m <= HIGH; m++) { const black = isBlack(m), off = Math.abs(x - keyX(m)) - (black ? 0.028 : 0); if ((!black || z < 0.22) && (black ? off < 0 : true) && (black ? -1 : off) < best) { best = black ? -1 : off; ROWS.index = m; } }
      return t;
    } };
    add(balcony()); pick(add(organCase()), GREAT, 13); add(consoleParts());
    pick(add(bench(), { x: 0, y: 0, z: 1.75 }), BENCH, 1.4);
    for (const g of [plate().back, plate().face]) add(g, { x: 0, y: -0.96, z: front(0) + 0.34 }, { x: 0.16, y: 0, z: 0 });
    add(music(), { x: 0, y: 2.32, z: 0.46 }, { x: -0.22, y: 0, z: 0 });
    addChild(root, base);
    const batch = (geometry, n) => { const data = new Float32Array(n * 20), node = createNode({ geometry, instanceData: data, instanceCount: n, instanceVersion: 0, fixedInstanceCapacity: true, glow: 1, sightHidden: true }); for (let k = 0; k < n; k++) data[k * 20] = data[k * 20 + 5] = data[k * 20 + 10] = data[k * 20 + 15] = data[k * 20 + 16] = 1; addChild(root, node); return { node, data }; };
    // A batch's places are the world's: the organ's frame is turned half round.
    const place = (d, o, x, y, z, sx, sy, sz) => { d[o] = -sx; d[o + 5] = sy; d[o + 10] = -sz; d[o + 12] = AT.x - x; d[o + 13] = AT.y + y; d[o + 14] = AT.z - z; };
    const rank = [P.foot, P.body, P.crown].map((geometry, b) => {
      const q = batch(geometry, ranks.length);
      ranks.forEach((p, k) => { const foot = p.r * 3.6; place(q.data, k * 20, p.x, CASE + 0.04 + (b ? foot : 0) + (b === 2 ? p.tall - foot : 0), p.z, p.r, b === 1 ? p.tall - foot : p.r, p.r); });
      return q;
    });
    // The keys: the lowest manual's are nodes a tap can find, the others' and the pedals batches. `moving` holds each.
    const all = Array.from({ length: HIGH - LOW + 1 }, (_, k) => LOW + k), moving = [];
    for (const m of all) { const n = add(isBlack(m) ? K.black : K.white, { x: keyX(m), y: MANUALS[0].y, z: MANUALS[0].z }, { x: 0, y: 0, z: 0 }); if (m === 60) pick(n, ROWS, 2); moving.push({ m, manual: 0, node: n, dip: 0 }); }
    for (const black of [false, true]) {
      const list = [1, 2].flatMap((j) => all.filter((m) => isBlack(m) === black).map((m) => ({ m, manual: j }))), q = batch(black ? { ...K.black } : { ...K.white }, list.length);
      list.forEach((e, k) => { place(q.data, k * 20, keyX(e.m), MANUALS[e.manual].y, MANUALS[e.manual].z, 1, 1, 1); moving.push({ ...e, q, o: k * 20, y: AT.y + MANUALS[e.manual].y, dip: 0 }); });
      const feet = all.filter((m) => m <= 62 && isBlack(m) === black), f = batch(black ? K.sharp : K.pedal, feet.length);
      feet.forEach((m, k) => { const x = (whites(m) - 7.5 + (black ? 0.5 : 0)) * 0.125; place(f.data, k * 20, x, black ? 0.16 : 0.13, 0.68, 1, 1, 1); moving.push({ m, manual: 3, q: f, o: k * 20, y: AT.y + (black ? 0.16 : 0.13), dip: 0 }); });
    }
    const held = [0, 1, 2, 3].map(() => new Float32Array(HIGH + 1)), glow = new Float32Array(ranks.length), hands = new Float32Array(2);
    // Bubbles, a fixed pool: each note's pipe lets a few go at its mouth, and they wobble up past the pipes and away.
    const BLOWN = 120, RISE = 7.5, blown = batch({ ...DM.bubble() }, BLOWN), air = Array.from({ length: BLOWN }, () => ({ t: 99, life: 1, x: 0, y: 0, z: 0, r: 0, p: 0, wait: 0 }));
    for (let k = 0; k < BLOWN; k++) blown.data[k * 20] = blown.data[k * 20 + 5] = blown.data[k * 20 + 10] = 0;
    let blow = 0, clock = 0;
    const puff = (m) => {
      const p = ranks[pipeFor(m)], low = (HIGH - m) / (HIGH - LOW);
      for (let k = 0; k < 3; k++) { const b = air[blow++ % BLOWN]; b.t = -k * 0.11; b.life = 3.6 + Math.random() * 2; b.x = p.x + (Math.random() - 0.5) * p.r; b.y = CASE + 0.04 + p.r * 2.8; b.z = p.z + p.r * 1.3; b.r = (0.035 + low * 0.095) * (0.65 + Math.random() * 0.6); b.p = Math.random() * TAU; }
    };
    let playing = null, at = 0, next = 0, turn = 0, loud = 0;
    const sound = (m, seconds, manual, level) => {
      bells.great(m, seconds, level);
      held[manual][m] = Math.max(0.12, seconds);
      glow[pipeFor(m)] = 1;
      puff(m);
      hands[m >= 62 ? 0 : 1] = 1;
      loud = 0.7;
    };
    const stop = () => { playing = null; bells.hush(); for (const h of held) h.fill(0); };
    const play = () => {
      if (playing) { stop(); return; }
      signal();
      playing = PIECES[turn++ % PIECES.length]; at = -0.4; next = 0;
      hud.toast(`${playing.name} · ${playing.line}`, "deep-voice");
    };
    // The number row, a scale in D minor with its raised seventh.
    const SCALE = [62, 64, 65, 67, 69, 70, 73, 74, 76, 77];
    const update = (dt, here) => {
      if (playing) {
        if (!here) stop();
        else {
          at += dt;
          const list = playing.notes;
          while (next < list.length && list[next][0] <= at) { const n = list[next++]; sound(n[1], n[2], n[3], 0.85); }
          if (at > playing.length) playing = null;
        }
      }
      loud = Math.max(0, loud - dt * 0.9);
      clock += dt;
      for (let k = 0; k < BLOWN; k++) {
        const b = air[k], d = blown.data, o = k * 20;
        if (b.t > b.life) continue;
        b.t += dt;
        const t = b.t / b.life, s = b.t < 0 || t >= 1 ? 0 : b.r * Math.min(1, b.t * 5) * (1 + t * 0.5) * Math.min(1, (1 - t) * 9), w = Math.sin(clock * 5 + b.p) * 0.08;
        d[o] = -s * (1 + w); d[o + 5] = s * (1 - w); d[o + 10] = -s * (1 + w);
        // Out from the pipes as it starts, so it clears the canopies, then straight up with a sway.
        const out = Math.min(1, b.t * 0.9) * 0.75;
        d[o + 12] = AT.x - b.x - Math.sin(b.t * 2.2 + b.p) * 0.12 * Math.min(1, b.t); d[o + 13] = AT.y + b.y + t * RISE * (0.75 + 0.25 * t); d[o + 14] = AT.z - b.z - out - Math.cos(b.t * 1.8 + b.p) * 0.1 * Math.min(1, b.t);
      }
      blown.node.instanceVersion++;
      hands[0] = Math.max(0, hands[0] - dt * 5); hands[1] = Math.max(0, hands[1] - dt * 5);
      for (let j = 0; j < 4; j++) for (let m = LOW; m <= HIGH; m++) if (held[j][m] > 0) held[j][m] -= dt;
      // Each key down while its note is held, and up again.
      for (let k = 0; k < moving.length; k++) {
        const e = moving[k], want = held[e.manual][e.m] > 0 ? 1 : 0;
        if (Math.abs(want - e.dip) < 0.002) continue;
        e.dip += (want - e.dip) * Math.min(1, dt * 28);
        if (Math.abs(want - e.dip) < 0.004) e.dip = want;
        if (e.node) { e.node.rotation.x = e.dip * 0.1; e.node.glow = 1 + e.dip * 0.5; }
        else { e.q.data[e.o + 13] = e.y - e.dip * (e.manual === 3 ? 0.05 : 0.018); e.q.data[e.o + 16] = 1 + e.dip * 0.6; e.q.node.instanceVersion++; }
      }
      for (let k = 0; k < glow.length; k++) { glow[k] = Math.max(0, glow[k] - dt * 1.3); for (let b = 0; b < 3; b++) rank[b].data[k * 20 + 16] = 1 + glow[k] * 1.1; }
      for (let b = 0; b < 3; b++) rank[b].node.instanceVersion++;
    };
    // How far under the balcony's floor the shell that carries it reaches at a place: all its depth by the hinge, none at the rim.
    const hull = (x, z) => { const s = Math.max(Math.abs(x) / HALF, (z + 5.9) / (front(Math.min(HALF, Math.abs(x))) + 5.9)); return -0.55 - 5 * Math.sqrt(Math.max(0, 1 - s * s)); };
    // Whether a point is in the balcony, its shell or the organ's case, or nearer than `gap` to them: where no view may stand.
    const holds = (px, py, pz, gap) => {
      const x = AT.x - px, z = AT.z - pz, y = py - AT.y;
      if (Math.abs(x) > HALF + gap || z > front(Math.min(HALF, Math.abs(x))) + 0.15 + gap) return false;
      return y < 0.1 + gap ? y > hull(x, z) - gap : Math.abs(x) < 4.9 && y < CASE + 6.4 && z < gap;
    };
    // A swimmer keeps to one side of the balcony's floor, and before the console and the case.
    const keepOff = (p, body) => {
      const x = AT.x - p.x, z = AT.z - p.z, y = p.y - AT.y;
      if (Math.abs(x) > HALF + body || z > front(Math.min(HALF, Math.abs(x))) + body || y < -5.6 - body) return;
      if (y > -0.2 && Math.abs(x) < 4.9 && y < CASE + 6.4 && z < (Math.abs(x) < 1.8 && y < 2.9 ? 1.25 : 0) + body) p.z = AT.z - (Math.abs(x) < 1.8 && y < 2.9 ? 1.25 : 0) - body;
      const under = hull(x, z) - body;
      if (y > -0.3 && y < 0.95) p.y = AT.y + 0.95; else if (y <= -0.3 && y > under) p.y = AT.y + under;
    };
    const kinds = new Set(["great", "manual", "bench"]);
    return {
      kinds, update, keepOff, holds, hands, play, stop, seated: false,
      bench: Object.freeze({ x: AT.x, z: AT.z - 1.75, h: AT.y - GROTTO.floor + 0.6, floor: AT.y, top: CUSHION_Y + CUSHION_H / 2, face: 0 }),
      digit(key) { const k = (+key + 9) % 10; sound(SCALE[k], 0.7, 0, 1); },
      tip: (owner) => owner.kind === "bench" ? "The organist’s bench · sit down and play" : owner.kind === "manual" ? "A key · play it" : playing ? `${playing.name} · tap to stop` : "The great organ · tap to hear it play",
      tap(owner) { if (owner.kind === "manual") sound(owner.index, 0.9, 0, 1); else play(); },
      lightsOn(n, light) { n = light(n, AT.x, AT.y + 3.6, AT.z - 4.6, 11, 0.62 + loud * 0.4, 0.46 + loud * 0.28, 0.27); return light(n, AT.x, AT.y - 2.6, AT.z - 4.4, 8, 0.75, 0.6, 0.42); },
      get playing() { return playing && playing.name; }, get loud() { return loud; }
    };
  };
  BL.deepOrgan = { PIECES, AT, create };
})();
