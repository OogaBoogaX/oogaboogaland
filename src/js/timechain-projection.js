// A freestanding construction inside the Sphere. The real group law is planar.
// Only the guide for negation leaves that plane. In Bitcoin mode depth is the scalar index.
(() => {
  "use strict";
  const BL = window.BL, M = BL.timechainMath;
  const { cached, lathe, merge, torus, beam, tube, moved, turnedX, turnedY, box } = BL.models;
  const { createNode, addChild } = BL.scene;
  const gold = "#ffb345", blue = "#429eff", red = "#ff7761", green = "#58ff88", axis = "#4988a7";
  // The back of the loop leaves room for a trailing eye inside the shell.
  const TAU = 2 * Math.PI, HEIGHT = 2.54, SCALE = 0.61, Z = 0, WALK = 4.75;
  const X = x => 1.11 * x - 0.45, Y = y => 0.365 * y;
  const point = (x, sign) => ({ x, y: sign * Math.sqrt(x ** 3 + 7) });
  const P = point(-1.875, -1), Q = point(2.5, 1);
  const track = t => {
    const a = 2 * t - 1, left = -Math.cbrt(7), x = left + (2.95 - left) * a * a;
    return { x: X(x), y: Y(Math.sign(a) * Math.sqrt(Math.max(0, x ** 3 + 7))), z: 0 };
  };
  const mesh = parts => {
    const g = merge(...parts);
    g.castShadow = false;
    return g;
  };
  const sphere = (r, color, sides = 12) => lathe({
    profile: Array.from({ length: 9 }, (_, i) => [r * Math.sin(i * Math.PI / 8), -r * Math.cos(i * Math.PI / 8)]),
    segments: sides, color: t => t > 0.7 ? "#fff7db" : color, emissive: 0.83
  });
  const word = (text, color, size) => {
    const font = BL.jumbotron.text, rgb = BL.math.hexToRgb(color);
    const width = font.measureText(text), g = { verts: [], faces: [], lines: [], castShadow: false };
    // Preserve case in scalar formulas. The shared display font folds letters to capitals.
    const small = { s: [0, 0, 15, 16, 14, 1, 30], e: [0, 0, 14, 17, 31, 16, 15],
      d: [1, 1, 15, 17, 17, 17, 15], "=": [0, 0, 31, 0, 31, 0, 0] };
    // One quad per lit horizontal run. The labels can be merged, rotated and seen edge-on.
    for (let i = 0; i < text.length; i++) {
      const glyph = small[text[i]] || font.glyphOf(text[i]);
      const left = i * (font.GLYPH_W + font.TRACKING) - width / 2;
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
        if (!(glyph[y] & (16 >> x))) continue;
        const x0 = (left + x) * size, y0 = (2.5 - y) * size, j = g.verts.length / 3;
        while (x < 4 && (glyph[y] & (8 >> x))) x++;
        const x1 = (left + x + 1) * size;
        g.verts.push(x0, y0, 0, x1, y0, 0, x1, y0 + size, 0, x0, y0 + size, 0);
        g.faces.push({ i: [j, j + 1, j + 2, j + 3], color: rgb, emissive: 0.9 });
      }
    }
    return g;
  };
  const nodeAt = (parent, geometry, x = 0, y = 0, z = 0) => {
    const node = createNode({ geometry, position: { x, y, z }, sightHidden: true });
    addChild(parent, node);
    return node;
  };
  const dial = cached(() => {
    const parts = [torus(2.63, 0.025, "#35c8f5", 0.8, 72, 5), torus(2.44, 0.012, "#477eaf", 0.8, 72, 4),
      torus(0.59, 0.024, gold, 0.9, 36, 5), torus(0.48, 0.014, gold, 0.65, 36, 4)];
    for (let i = 0; i < 72; i++) {
      const major = i % 6 === 0;
      parts.push(turnedY(box({ w: major ? 0.05 : 0.022, h: 0.026, d: major ? 0.3 : 0.09,
        offset: { z: 2.48 }, color: major ? gold : blue, emissive: major ? 0.9 : 0.62 }), TAU * i / 72));
    }
    return mesh(parts);
  });
  // Flat inlays on the existing solid floor. Eight pairs of chevrons face the
  // exhibit. Keep the entire loop clear for visitors walking in either direction.
  const walkLine = cached(() => {
    const parts = [];
    for (const r of [WALK - 0.58, WALK + 0.58]) {
      parts.push(lathe({ profile: [[r + 0.02, 0.013], [r - 0.02, 0.013]], segments: 112, color: axis, emissive: 0.68 }));
    }
    for (let i = 0; i < 64; i++) {
      const a = i * TAU / 64;
      if (i % 8) {
        parts.push(turnedY(box({ w: 0.19, h: 0.012, d: 0.045, offset: { y: 0.017, z: WALK },
          color: "#79bcd8", emissive: 0.53 }), a));
      } else {
        for (const side of [-1, 1]) for (const d of [-0.09, 0.1]) {
          parts.push(turnedY(beam(0, 0.024, WALK + d - 0.13, side * 0.28, 0.024, WALK + d + 0.07,
            0.045, gold, 0.74), a));
        }
      }
    }
    return mesh(parts);
  });
  // An inset brass and basalt orrery, with open sight lines across the floor.
  const gallery = cached(() => {
    const parts = [];
    const band = (r, w, y, color, emissive) => parts.push(lathe({
      profile: [[r + w, y], [r, y]], segments: 96, color, emissive
    }));
    band(0, 2.39, 0.012, "#0c1d29", 0.42);
    band(2.38, 0.13, 0.017, "#946632", 0.35);
    band(2.54, 0.03, 0.016, gold, 0.7);
    band(2.62, 0.52, 0.014, "#142c40", 0.6);
    band(3.15, 0.025, 0.016, axis, 0.86);
    band(4.15, 1.2, 0.006, "#132537", 0.45);
    ["#daffff", "#58cefa", "#197cbd", "#104878"].forEach((c, i) => band(i * 0.17, 0.17, 0.022, c, 0.96));
    for (let i = 0; i < 96; i++) {
      const major = i % 12 === 0;
      parts.push(turnedY(box({ w: major ? 0.055 : 0.019, h: 0.012, d: major ? 0.44 : i % 3 ? 0.08 : 0.18,
        offset: { y: 0.031, z: 2.91 }, color: major ? gold : axis, emissive: 0.84 }), TAU * i / 96));
    }
    // Suspended copper ribs hang above the walking clearance. Light guides
    // terminate at the crown, clear of the points and all six data walls.
    const rim = (r, h, thickness, color, glow) => parts.push(moved(torus(r, thickness, color, glow, 72, 5), 0, h, 0));
    rim(3.36, 6.24, 0.084, "#925937", 0.42);
    rim(3.36, 6.14, 0.022, gold, 0.98);
    rim(3.02, 6.41, 0.028, blue, 0.84);
    rim(1.08, 7.04, 0.065, "#ad7139", 0.54);
    rim(1.08, 6.96, 0.032, "#85eaff", 0.92);
    for (let i = 0; i < 16; i++) {
      const a = TAU * (i + 1) / 16, x = Math.sin(a), z = Math.cos(a);
      parts.push(beam(x * 3.36, 6.24, z * 3.36, x * 1.08, 7.04, z * 1.08, 0.06, "#805334", 0.54));
      if (i % 2) continue;
      parts.push(beam(x * 3.36, 6.24, z * 3.36, x * 4.42, 6.97, z * 4.42, 0.11, "#9e7148", 0.42),
        beam(x * 4.42, 6.97, z * 4.42, x * 4.42, 10.5, z * 4.42, 0.045, axis, 0.32),
        moved(lathe({ profile: [[0, -0.3], [0.105, 0], [0, 0.14]], segments: 6, color: "#9ef5ff", emissive: 1 }), x * 3.36, 6.15, z * 3.36));
    }
    return mesh(parts);
  });
  // Suspended threads suggest a column of light without a transparent surface.
  const lightCone = cached(() => {
    const parts = [];
    for (let i = 0; i < 48; i++) {
      const a = TAU * i / 48, x = Math.sin(a), z = Math.cos(a);
      const r = i % 3 ? 0.51 : 0.78;
      parts.push(beam(x * 0.17, 0.04, z * 0.17, x * r, 0.9, z * r, 0.011, i % 3 ? "#237bc1" : "#66edff", 0.82));
    }
    return mesh(parts);
  });
  const projector = cached(() => {
    const parts = [moved(torus(2.32, 0.016, axis, 0.75, 64, 4), 0, 0.07, 0),
      moved(torus(0.84, 0.025, blue, 0.9, 36, 5), 0, 0.09, 0)];
    for (let i = 0; i < 24; i++) {
      const a = i * TAU / 24;
      const x = Math.sin(a), z = Math.cos(a);
      parts.push(beam(x * 0.86, 0.08, z * 0.86, x * 2.28, 0.08, z * 2.28, 0.015, axis, 0.58));
      if (i % 3 === 0) parts.push(beam(x * 0.8, 0.12, z * 0.8, x * 0.38, 0.82, z * 0.38, 0.012, axis, 0.68));
    }
    return mesh(parts);
  });
  const realCurve = cached(() => {
    const curve = tube({ path: track, radius: () => 0.062, rings: 112, segments: 12, colorFn: () => blue });
    for (let i = 0; i < curve.faces.length; i++) {
      curve.faces[i].emissive = 0.42 + 0.56 * Math.sin((i % 12 + 0.5) * TAU / 12) ** 2;
    }
    const parts = [curve,
      beam(-2.89, 0, 0, 2.97, 0, 0, 0.016, axis, 0.8),
      beam(X(0), -2.04, 0, X(0), 2.09, 0, 0.016, axis, 0.8)
    ];
    for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) <= 2) parts.push(beam(X(i), -0.06, 0, X(i), 0.06, 0, 0.022, axis, 0.88));
      parts.push(beam(X(0) - 0.06, Y(i), 0, X(0) + 0.06, Y(i), 0, 0.022, axis, 0.88));
    }
    return mesh(parts);
  });
  const marker = (x, y, color) => mesh([moved(sphere(0.14, color), x, y, 0),
    moved(turnedX(torus(0.209, 0.017, color, 0.98, 22, 5), Math.PI / 2), x, y, 0)]);
  const construction = double => {
    const A = double ? point(2, 1) : P, B = double ? A : Q;
    const slope = double ? 3 * A.x ** 2 / (2 * A.y) : (B.y - A.y) / (B.x - A.x);
    const chord = x => A.y + slope * (x - A.x);
    const tx = slope ** 2 - A.x - B.x, x = X(tx), y = Y(chord(tx));
    const start = double ? -2.05 : -2.15, end = 2.95;
    const line = mesh([beam(X(start), Y(chord(start)), 0, X(end), Y(chord(end)), 0, 0.033, gold, 0.98)]);
    const guide = [];
    for (let i = 1; i < 24; i++) {
      const a = Math.PI * i / 24;
      guide.push(moved(box({ w: 0.041, h: 0.041, d: 0.041, color: green, emissive: 0.9 }),
        x, y * Math.cos(a), Math.abs(y) * Math.sin(a)));
    }
    const inputs = [marker(X(A.x), Y(A.y), gold)];
    const names = [[word("P", gold, 0.042), X(A.x) - 0.24, Y(A.y) + (double ? 0.44 : -0.45), 0]];
    if (!double) {
      inputs.push(marker(X(B.x), Y(B.y), gold));
      names.push([word("Q", gold, 0.042), X(B.x) + 0.16, Y(B.y) - 0.43, 0]);
    }
    names.push([word("T", red, 0.042), x - 0.19, y + (double ? -0.43 : 0.43), 0, 1],
      [word(double ? "2P" : "P+Q", green, 0.042), x, -y + (double ? 0.45 : -0.45), 0, 3]);
    return { geometry: mesh([realCurve(), ...inputs]), line, guide: mesh(guide), hit: marker(x, y, red),
      sum: marker(x, -y, green), x, y, A, B, tx, chord, names };
  };
  const field = cached(() => {
    const toy = M.multiples({ x: 32n, y: 3n }, 43n, 3), G = toy[1], A = toy[2], B = toy[3];
    const m = M.slope(A, G, 43n), parts = [], line = [];
    const coord = v => (Number(v) - 21) * 0.097;
    // Each row and column is a guide only. Only the 30 raised blue sites satisfy the equation.
    for (let i = 0n; i < 43n; i++) {
      const u = coord(i), v = coord(M.mod(G.y + m * (i - G.x), 43n));
      parts.push(beam(-2.07, u, -0.055, 2.07, u, -0.055, 0.006, "#234365", 0.66),
        beam(u, -2.07, -0.055, u, 2.07, -0.055, 0.006, "#234365", 0.66));
      line.push(moved(box({ w: 0.054, h: 0.054, d: 0.05, color: gold, emissive: 1 }), u, v, 0.05));
      for (let j = 0n; j < 43n; j++) if (j * j % 43n === (i ** 3n + 7n) % 43n) {
        parts.push(moved(lathe({ profile: [[0, -0.066], [0.057, 0], [0, 0.066]], segments: 6,
          color: "#5edfff", emissive: 0.98 }), u, coord(j), 0));
      }
    }
    const x = coord(B.x), y = coord(43n - B.y);
    const ring = (x, y, color) => moved(turnedX(torus(0.105, 0.018, color, 1, 16, 4), Math.PI / 2), x, y, 0.06);
    parts.push(ring(coord(G.x), coord(G.y), gold), ring(coord(A.x), coord(A.y), gold));
    return { geometry: mesh(parts), line: mesh(line), hit: mesh([ring(x, y, red)]), sum: mesh([ring(x, coord(B.y), green)]),
      names: [[word("G", gold, 0.03), coord(G.x) + 0.23, coord(G.y), 0.09],
        [word("2G", gold, 0.03), coord(A.x) + 0.46, coord(A.y), 0.09],
        [word("T", red, 0.03), x - 0.26, y, 0.09, 2], [word("3G", green, 0.03), x - 0.37, coord(B.y), 0.09, 3]] };
  });
  const sample = cached(() => {
    const multiples = M.multiples(M.G, M.p, 64), positions = [], parts = [];
    // Exact group arithmetic precedes the one conversion to world coordinates.
    for (let i = 1; i <= 64; i++) {
      const p = multiples[i], x = (Number(p.x) / Number(M.p) - 0.5) * 4.8;
      const y = (Number(p.y) / Number(M.p) - 0.5) * 4, z = 1.8 - (i - 1) * 3.6 / 63;
      positions.push({ x, y, z });
      parts.push(moved(lathe({ profile: [[0, -0.094], [0.076, 0], [0, 0.094]], segments: 6,
        color: t => t ? "#beffff" : blue, emissive: 0.95 }), x, y, z));
    }
    parts.push(beam(-2.4, -2, 1.8, 2.4, -2, 1.8, 0.022, axis, 0.9),
      beam(-2.4, -2, 1.8, -2.4, 2, 1.8, 0.022, axis, 0.9),
      beam(-2.4, -2, 1.8, -2.4, -2, -1.8, 0.022, gold, 0.9));
    for (let i = 0; i <= 7; i++) {
      const z = 1.8 - i * 3.6 / 7;
      parts.push(beam(-2.47, -2, z, -2.33, -2, z, 0.026, gold, 0.85));
    }
    return { geometry: mesh(parts), positions, names: [
      [word("X", blue, 0.034), 2.58, -2, 1.8], [word("Y", blue, 0.034), -2.59, 1.95, 1.8],
      [word("D", gold, 0.034), -2.4, -2, -1.99]
    ] };
  });
  const payment = cached(() => {
    const original = M.spend(false), edited = M.spend(true);
    const rows = ["outputs", "message", "e"], names = ["OUTPUT HASH", "DIGEST", "CHALLENGE"];
    return [original, edited].map(result => {
      const parts = [], labels = [];
      rows.forEach((key, row) => {
        const h = 0.93 - row * 1.16;
        labels.push([word(names[row], "#93d8fd", 0.028), 0, h + 0.82, 0]);
        parts.push(beam(-2.63, h, 0, 2.63, h, 0, 0.019, axis, 0.82));
        for (let i = 0; i < 32; i++) {
          const shift = BigInt((31 - i) * 8);
          const value = Number((result[key] >> shift) & 255n), changed = value !== Number((original[key] >> shift) & 255n);
          const height = 0.54 * value / 255;
          if (height) parts.push(box({ w: 0.117, h: height, d: 0.18, offset: { x: (i - 15.5) * 0.16, y: h + height / 2 },
            color: changed ? red : blue, emissive: 0.8 }));
        }
      });
      labels.push([word(result.valid ? "PASS" : "FAIL", result.valid ? green : red, 0.042), 0, -1.92, 0]);
      return { geometry: mesh(parts), names: labels, verdict: result.valid ? 1 : -1 };
    });
  });
  const pointer = cached(() => mesh([sphere(0.09, "#fff8d6"), torus(0.148, 0.016, gold, 1, 16, 4),
    turnedX(torus(0.148, 0.016, gold, 1, 16, 4), Math.PI / 2)]));
  const studio = BL.timechainStudio.install({ nodeAt, word, mesh, sphere, marker, X, Y, blue, gold, red, green, axis });
  const models = [cached(() => construction(false)), cached(() => construction(true)), field, sample, i => payment()[i], studio.clock, studio.proof];
  const titles = ["POINT ADDITION", "DOUBLING", "MOD 43", "SECP256K1", "TAPROOT", "CLOCK", "SCHNORR"].map(s => cached(() => word(s, gold, 0.04)));
  const equations = ["Real numbers  ·  y² = x³ + 7", "Real numbers  ·  y² = x³ + 7", "Toy grid  ·  y² ≡ x³ + 7 mod 43",
    "secp256k1  ·  y² ≡ x³ + 7 mod p", "Taproot  ·  SIGHASH_ALL", "Clock", "Taproot  ·  sG = R + eP ?"];
  const fields = ["Remainders  ·  mod 12", "Toy field  ·  mod 11", "Toy field  ·  mod 43", "Toy field  ·  mod 223"];
  const clockNames = ["REMAINDERS", "MOD 11", "MOD 43", "MOD 223"].map(s => cached(() => word(s, gold, 0.04)));
  const narration = [
    "Alice wants to pay Bob. Her wallet keeps a secret number. How can anyone check her permission to spend?",
    "The trick starts with adding dots. On this practice curve, draw a straight line through the gold dots P and Q.",
    "See the red dot? Call it T. It’s where the line meets the curve a third time.",
    "Flip T over the horizontal line. The green dot is the sum. You can add two dots and get another dot on the curve.",
    "To add a dot to itself, use the line that just touches it there. Flip the other intersection. That’s doubling.",
    "Bitcoin uses numbers that wrap around. On a clock, five hours after 10 is 3. We wrap at 12.",
    "Now wrap at 11 on both axes. Only 11 pairs of whole numbers fit the curve rule. Each gets a dot.",
    "On this bigger grid we wrap at 43. Flipping a height of 25 gives 43 − 25, or 18. See the green dot?",
    "Wrap at 223 and 251 dots fit. Bitcoin uses the same equation with a vastly bigger wrapping number.",
    "Here are 64 real Bitcoin curve points. Start at G and add G again and again. Depth shows the count.",
    "13 copies give 13G. A wallet uses a huge random count. Working back from its public point is impractical today.",
    "Alice’s wallet uses her secret to sign. A computer called a node checks the payment with her public key and signature.",
    "The node calculates two points. The blue dot lands in the gold ring. This signature passes.",
    "Add one satoshi, a hundred-millionth of a bitcoin. The signature stays the same. The blue dot moves. The check fails.",
    "The red bars show changed data. Even a tiny edit matters. Nodes also check other rules, like whether the money was already spent."
  ];
  const tourTitles = ["Who can spend?", "Adding two dots", "Find the third dot", "Flip to get the sum",
    "Doubling", "Numbers that wrap", "A grid of dots", "Flipping on a grid", "A larger grid", "Bitcoin’s curve",
    "A public key", "Signing a payment", "Checking the signature", "One tiny change", "What the check protects"];
  // A solo, self-paced route through the same public transaction and point data.
  // Never send a learner's choices or position in this exercise to the room.
  const storySteps = [
    ["Can you check Alice’s payment?", "Bitcoin is digital money. Alice wants to send Bob 10 bitcoin (BTC). In this example you play a node, a computer that checks payments.", "Look inside Alice’s wallet"],
    ["What can Alice safely share?", "Her wallet keeps a secret number called a private key. It uses that key to make a digital signature for this payment.", "The signature", "The private key"],
    ["The secret stays with Alice", "You get the payment and its signature. You can check them with Alice’s public key, a point on Bitcoin’s curve that anyone can see.", "Check the signature"],
    ["The two points match", "The gold ring comes from the signature. The blue dot also depends on the payment and public key. They land together, so this signature passes.", "Try a tiny edit"],
    ["Will the same signature work?", "Imagine adding one satoshi to Bob’s payment. That’s just 0.00000001 bitcoin. Predict what happens before you try it.", "It will fail", "It will pass"],
    ["The signature fails", "The gold ring stays put. The edited payment sends the blue dot somewhere else. A copy of Alice’s signature can’t authorize this change.", "Where do dots come from?", "Undo edit"],
    ["Make a public point", "Start with G, a fixed point on Bitcoin’s curve. 8G means eight copies added together. Combine the buttons to make 13G. Tap again to remove one.", "Show me"],
    ["From a number to a point", "13 was easy to guess. A wallet uses a huge random secret to make its public point. That lets you check Alice’s signature without learning her secret.", "Watch the 90s tour", "Play again"]
  ];
  const captions = [
    ["Join P and Q with a straight line.", "Find T, where the line meets the curve again.",
      "Flip T across the horizontal axis. Follow the dots.", "Same x, opposite y. The green point is P + Q."],
    ["To add P to itself, draw the tangent at P.", "Follow the tangent to its other intersection, T.",
      "Flip T across the horizontal axis.", "The green point is 2P. We doubled P."],
    ["30 points fit. The gold rings mark G and 2G.", "The gold line wraps around this grid of remainders.",
      "It meets the curve again at T = (25, 25).", "Flip y mod 43. Now 3G = (25, 18)."],
    Array.from({ length: 64 }, (_, i) => (i + 1) + "G   ·   Depth counts copies of G. Only x and y locate the point on the curve."),
    ["10 BTC passes. Each bar shows the value of one byte.", "Add 1 sat. Red bytes changed. The same signature fails."],
    ["Five hours after 10 is 3. Count past zero on this 12-hour clock.", "11 pairs fit y² ≡ x³ + 7 modulo 11. Each dot is one pair.",
      "Change the prime to 43. Now 30 pairs fit.", "251 pairs fit modulo 223. Bitcoin uses a much larger prime."],
    ["Alice wants to pay Bob. How can she prove permission without revealing her secret?",
      "Only the public data travels to the node. Bob can check the payment, too.",
      "Gold sG and blue R + eP land together. The original signature passes.",
      "Add 1 sat. The challenge e changes. The points separate and verification fails."]
  ];
  const { durations, rates, tour } = BL.timechainRules;
  const create = (parent, open, resetInput) => {
    const base = nodeAt(parent, projector(), 0, 0, Z);
    nodeAt(base, walkLine());
    nodeAt(base, gallery());
    const cone = nodeAt(base, lightCone()), frame = nodeAt(parent, models[0]().geometry, 0, HEIGHT, Z);
    frame.scale.x = frame.scale.y = frame.scale.z = SCALE;
    const wheel = nodeAt(frame, dial(), 0, -2.5), cursor = nodeAt(frame, pointer());
    const heading = nodeAt(frame, titles[0](), 0, 2.68);
    const names = Array.from({ length: 4 }, () => nodeAt(frame, null));
    const line = nodeAt(frame, null), hit = nodeAt(frame, null), guide = nodeAt(frame, null), sum = nodeAt(frame, null);
    const find = id => document.getElementById("curve-" + id);
    const tools = find("projector"), stage = find("stage"), lab = find("lab"), buttons = tools.querySelectorAll("[data-demo]");
    const motion = find("motion"), speed = find("speed"), status = tools.querySelector("output"), note = tools.querySelector("span");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const events = new AbortController(), opts = { signal: events.signal };
    const editor = studio.editor(frame, stage), sky = studio.planetarium(parent, frame);
    const bitLabels = tools.querySelectorAll("[data-bit]"), pickers = tools.querySelectorAll("[data-point]");
    const votes = tools.querySelectorAll("[data-vote]");
    const selected = Array.from(bitLabels, () => nodeAt(frame, pointer()));
    const result = nodeAt(frame, marker(0, 0, green));
    const path = find("tour"), ask = find("ask"), story = find("story"), challenge = find("challenge");
    const go = find("go"), alt = find("alt"), back = find("back"), build = find("build");
    const pieces = build.querySelectorAll("button"), track = find("track").children;
    let page = -1, elapsed = 0, retry = false, predicted = false, restored = false, fromCheck = null;
    const { a0, b0 } = BL.timechainStudio;
    let actors, paused = reduced, demo = 0, rate = 0, step = 0, part = 0, time = 0, model;
    let automatic = !reduced, scene = -1, a = a0, b = b0, edit = 0, bits = -1, poll = 0, vote = 0;
    let remote, then, clock, leaderTime = 0;
    const scratch = new Array(11);
    const read = () => [demo, step, Math.floor(part * 1000), rate, +!paused, scene, a, b, bits, edit, poll];
    const sync = force => {
      for (let i = 0; i < scratch.length; i++) scratch[i] = remote[i];
      BL.timechainRules.seek(scratch, clock() - then);
      const refresh = force || step !== scratch[1] || demo !== scratch[0] || scene !== scratch[5];
      demo = scratch[0]; step = scratch[1]; part = scratch[2] / 1000; rate = scratch[3];
      paused = !scratch[4]; scene = scratch[5]; a = scratch[6]; b = scratch[7]; bits = scratch[8]; edit = scratch[9];
      if (poll !== 1 && scratch[10] === 1) vote = 0;
      poll = scratch[10];
      if (refresh) { present(); measure(); }
    };
    const classroom = BL.timechainClass.create(find, read, (snapshot, at, now) => {
      automatic = false; remote = snapshot; then = at; clock = now; sync(true);
    }, opts.signal, () => { poll = 0; present(); });
    const hours = () => Math.min(5, Math.floor(part * 7));
    const describe = () => {
      let [title, text, action, alternative] = storySteps[page];
      if (page === 1 && retry) {
        title = "Keep the private key safe";
        text = "Anyone with that secret could make new signatures. Alice only needs to share proof for this payment. Try the other choice.";
      } else if (page === 5) {
        if (restored) {
          title = "Back to exactly 10 bitcoin";
          text = "The blue dot is back inside the ring. The original signature works again. Nodes also check other rules, like whether the money was already spent.";
          alternative = "Add 1 sat";
        } else if (predicted) title = "You caught the edit!";
      } else if (page === 6) {
        const solved = bits === 13;
        build.querySelector("b").textContent = bits + " / 13";
        for (const button of pieces) button.setAttribute("aria-pressed", String(!!(bits & Number(button.dataset.piece))));
        if (solved) {
          title = "8G + 4G + G = 13G";
          text = "You found the green point. Drag to look around. These are 64 real Bitcoin curve points. Depth just shows how many copies of G you used.";
          action = "Why is that useful?";
        } else if (bits) {
          title = bits < 13 ? "Add " + (13 - bits) + " more" : "Over by " + (bits - 13);
          text = "You have " + bits + " copies of G. Tap a lit button to take it away. The green point shows your sum.";
        }
      }
      const section = page < 3 ? "Alice’s wallet" : page < 6 ? "Your check" : "Behind the dots";
      challenge.querySelector("small").textContent = section + "   /   " + (page + 1) + " of " + storySteps.length;
      challenge.querySelector("h3").textContent = title;
      challenge.querySelector("p").textContent = text;
      for (let i = 0; i < track.length; i++) track[i].classList.toggle("lit", i <= page);
      build.hidden = page !== 6;
      back.hidden = page === 0;
      alt.hidden = !alternative; alt.textContent = alternative || "";
      go.textContent = action;
      challenge.classList.toggle("choice", page === 1 || page === 4);
    };
    const present = () => {
      const playingStory = page >= 0;
      stage.classList.toggle("learning", playingStory);
      tools.classList.toggle("guided", scene >= 0 && stage.open);
      challenge.hidden = !playingStory;
      story.textContent = playingStory ? "Explore" : "First payment";
      if (playingStory) describe();
      const custom = demo === 0 && edit > 1;
      model = models[demo](step);
      frame.geometry = custom ? realCurve() : model.geometry;
      if (page === 0) frame.geometry = null;
      heading.geometry = demo === 5 ? clockNames[step]() : titles[demo]();
      heading.visible = !playingStory;
      heading.position.y = demo === 3 ? 2.89 : 2.68;
      line.geometry = model.line; line.visible = !custom && (demo < 2 || demo === 2 && step >= 1);
      hit.geometry = model.hit; hit.visible = !custom && demo < 3 && step >= (demo === 2 ? 2 : 1);
      guide.geometry = model.guide; guide.visible = !custom && demo < 2 && step >= 2;
      sum.geometry = model.sum; sum.visible = !custom && demo < 3 && step === 3;
      cursor.visible = !custom && (demo < 2 || demo === 3 && bits !== 0 || demo === 5 && step === 0);
      result.visible = demo === 3 && bits > 0;
      if (result.visible) {
        cursor.visible = false;
        const p = model.positions[bits - 1];
        result.position.x = p.x; result.position.y = p.y; result.position.z = p.z;
      }
      if (demo === 6 && !actors) actors = studio.actors(frame);
      if (actors) actors.root.visible = demo === 6;
      editor.root.visible = custom;
      sky.root.visible = stage.open;
      if (stage.open) sky.show(demo);
      for (let i = 0; i < names.length; i++) {
        const n = names[i], label = model.names[i];
        n.visible = !custom && page !== 0 && !(page >= 3 && demo === 6 && i > 0) && !!label && step >= (label[4] || 0);
        if (!n.visible) continue;
        n.geometry = label[0];
        n.position.x = label[1]; n.position.y = label[2]; n.position.z = label[3];
      }
      for (const button of buttons) button.setAttribute("aria-pressed", String(+button.dataset.demo === demo));
      motion.textContent = paused ? "Play" : "Pause";
      speed.textContent = rates[rate] + "×";
      tools.querySelector("strong").textContent = scene >= 0 ? tourTitles[scene] : demo === 5 ? fields[step] : equations[demo];
      status.textContent = scene >= 0 ? "Tour " + (scene + 1) + " / " + tour.length : custom ? "Drag P or Q" :
        bits >= 0 ? "Target 13G" : (step + 1) + " / " + captions[demo].length;
      path.textContent = scene >= 0 ? "End tour" : "90s tour";
      find("hands").hidden = !stage.open || demo !== 0 || scene >= 0 || classroom.following;
      find("hours").hidden = !stage.open || demo !== 5 || step !== 0 || scene >= 0 || classroom.following;
      find("bits").hidden = !stage.open || demo !== 3 || scene >= 0 || classroom.following;
      for (let i = 0; i < 2; i++) pickers[i].setAttribute("aria-pressed", String(i === (edit & 1)));
      for (let i = 0; i < 4; i++) {
        const on = demo === 3 && bits > 0 && !!(bits & (8 >> i));
        bitLabels[i].setAttribute("aria-pressed", String(on));
        const n = selected[i];
        n.visible = on && bits !== (8 >> i);
        if (on) {
          const p = model.positions[(8 >> i) - 1];
          n.position.x = p.x; n.position.y = p.y; n.position.z = p.z;
        }
      }
      find("poll").hidden = poll !== 1;
      find("reveal").hidden = classroom.following;
      for (const v of votes) v.setAttribute("aria-pressed", String(+v.dataset.vote === vote));
      let text = scene >= 0 ? narration[scene] : captions[demo][step];
      if (custom) text = editor.draw(a, b, edit & 1);
      else if (demo === 0 && stage.open && scene < 0 && !classroom.following) text += " Drag a gold point.";
      if (demo === 3 && scene < 0 && bits < 0 && stage.open && !classroom.following)
        text = (step + 1) + "G · Depth counts copies. Tap a point or build 13G with the buttons.";
      if (bits >= 0) text = !bits ? "No copies · 𝒪 is the identity. Choose powers of two." :
        [8, 4, 2, 1].filter(n => n & bits).map(n => n === 1 ? "G" : n + "G").join(" + ") + " = " + bits + "G" +
        (bits === 13 ? " · Solved! 13 in binary is 1101." : " · Make 13G.");
      if (demo === 5 && step === 0 && paused && scene < 0) {
        const n = hours();
        text = "10 + " + n + " ≡ " + (10 + n) % 12 + " (mod 12). " + (n < 2 ? "Count up to the wrap." : "12 wraps to zero.");
      }
      if (poll === 1) text = "Add 1 sat to the output. Will this same signature still verify?";
      if (poll === 2) text = (vote === 2 ? "Correct. " : vote ? "Look again. " : "") + "It fails. The new amount changes the signed digest.";
      note.textContent = text;
      tools.dataset.verdict = model.verdict === 1 ? "pass" : model.verdict === -1 ? "fail" : "";
    };
    const change = () => { present(); classroom.changed(); };
    const reset = () => {
      edit = poll = vote = 0; a = a0; b = b0; bits = scene = -1;
    };
    const beat = i => {
      reset();
      scene = (i + tour.length) % tour.length;
      demo = tour[scene][0]; step = tour[scene][1];
    };
    present();
    // Keep the walker's controls independent of the inspection camera.
    const view = BL.scene.createCamera({ near: 0.075 }), distance = 4.25;
    let downX = 0, downY = 0;
    let blend = 0, half = 2.3, shift = 0, side = 0, yaw = 0, pitch = -0.065, drag = -1, handle = -1, px, py;
    const measure = () => {
      if (!stage.open) return;
      const w = stage.clientWidth, h = stage.clientHeight, landscape = h <= 540 && w > h;
      // Keep the same framing through the prediction, edit and undo. Even a
      // line of extra text would otherwise make the fixed reference point move.
      const compare = page >= 3 && page <= 5;
      const bottom = landscape ? 16 : Math.max(tools.offsetHeight, compare ? 232 : 0) + 22;
      const top = landscape ? 16 : 68;
      const remaining = landscape ? w - tools.offsetWidth - 18 : w;
      const depth = demo === 3 ? 1.14 : 1;
      half = depth * Math.max(2.07 * h / Math.max(1, h - top - bottom), 2.34 * h / Math.max(1, remaining));
      shift = (bottom - top) * half / h;
      side = landscape ? (w - remaining) * half / h : 0;
    };
    const resize = new ResizeObserver(measure);
    resize.observe(stage); resize.observe(tools);
    const exit = () => {
      if (!stage.open) return;
      drag = -1;
      classroom.hide(); classroom.stop();
      if (page >= 0) { page = -1; reset(); demo = step = part = 0; paused = reduced; }
      stage.close(); lab.before(tools);
      poll = 0; present(); resetInput();
      // Give Space back to the Ooga when leaving the lesson.
      const canvas = document.getElementById("scene");
      canvas.tabIndex = -1;
      canvas.focus({ preventScroll: true });
    };
    const enter = () => {
      if (stage.open) return;
      if (document.pointerLockElement) document.exitPointerLock();
      resetInput();
      if (automatic && scene >= 0) { reset(); demo = step = part = 0; }
      automatic = false; yaw = 0; pitch = -0.065;
      stage.appendChild(tools); stage.showModal(); present(); measure();
    };
    const discover = () => {
      if (classroom.following) return;
      page = -1;
      enter(); beat(0); part = rate = yaw = 0; paused = false; change(); measure();
    };
    const visit = i => {
      if (classroom.active) return;
      classroom.hide();
      if (!stage.open) enter();
      fromCheck = page >= 3 && page <= 5 && i >= 3 && i <= 5 ? model.right : null;
      const previous = page;
      page = i; elapsed = 0; retry = false;
      if (i !== 5 || previous !== 5) restored = false;
      if (i <= 4) predicted = false;
      reset(); paused = true; part = 0;
      if (page < 0) {
        demo = step = 0; paused = reduced;
      } else if (page < 6) {
        demo = 6; step = page < 2 ? 0 : page === 2 ? 1 : page === 5 && !restored ? 3 : 2;
      } else {
        demo = 3; bits = page === 7 || previous === 7 ? 13 : 0; step = Math.max(0, bits - 1);
      }
      if (!fromCheck) { yaw = 0; pitch = -0.065; }
      present(); measure(); tools.scrollTop = 0;
      if (page < 0) story.focus({ preventScroll: true });
      else (page === 6 ? pieces[0] : go).focus({ preventScroll: true });
    };
    story.addEventListener("click", () => visit(page < 0 ? 0 : -1), opts);
    const choose = button => {
      if (button === back && page > 0) visit(page - 1);
      else if (page === 6 && (button === go && bits !== 13 || button.dataset.piece)) {
        bits = button === go ? 13 : bits ^ Number(button.dataset.piece);
        step = Math.max(0, bits - 1);
        present(); measure();
      } else if (button === alt && page === 1) {
        retry = true; describe(); measure();
      } else if (button === alt && page === 5) {
        restored = !restored; visit(5); alt.focus({ preventScroll: true });
      } else if (page === 7) {
        if (button === alt) visit(0);
        else discover();
      } else if (button === go || button === alt) {
        if (page === 4) predicted = button === go;
        visit(page + 1);
      }
    };
    const advance = delta => {
      if (classroom.following) return;
      automatic = false;
      if (scene >= 0) beat(scene + delta);
      else {
        const count = captions[demo].length;
        reset(); step = (step + count + delta) % count;
      }
      paused = true; part = 0; change(); measure();
    };
    const setPoint = (i, value) => {
      automatic = false; paused = true; scene = -1; step = 3; part = 0; edit = 2 + i;
      if (i) b = BL.math.clamp(value, -10000, 10000);
      else a = BL.math.clamp(value, -10000, 10000);
      change();
    };
    tools.addEventListener("click", e => {
      const button = e.target.closest("button");
      if (!button) return;
      const data = button.dataset;
      if (button.id === "curve-start") { visit(0); return; }
      if (page >= 0) { choose(button); return; }
      if (button.id === "curve-focus") { enter(); return; }
      if (button.id === "curve-read") {
        if (!stage.open || scene >= 0) open();
        else open([2, 3, 4, 5, 9, 4, 9][demo], demo === 6 ? +(step === 3) : step);
        return;
      }
      if (data.vote) { vote = +data.vote; present(); return; }
      if (classroom.following) return;
      automatic = false;
      if (button.id === "curve-more" || button.id === "curve-less") { advance(button.id === "curve-more" ? 1 : -1); return; }
      if (button === motion) {
        if (paused && (bits >= 0 || edit > 1 || poll)) reset();
        paused = !paused;
      } else if (button === speed) rate = (rate + 1) % rates.length;
      else if (data.demo !== undefined || button.id === "curve-reset") {
        if (data.demo !== undefined) demo = Number(data.demo);
        const restart = scene >= 0 && button.id === "curve-reset";
        step = part = time = yaw = 0; pitch = -0.065; reset();
        if (restart) beat(0);
      } else if (data.point !== undefined) {
        setPoint(+data.point, +data.point ? b : a); return;
      } else if (data.edit) {
        if (data.edit === "same") setPoint(0, b);
        else if (data.edit === "flip") setPoint(1, -a);
        else setPoint(edit & 1, (edit & 1 ? b : a) + 500 * Number(data.edit));
        return;
      } else if (data.hour !== undefined) {
        const next = data.hour === "1" ? paused ? (hours() + 1) % 6 : 1 : +data.hour;
        paused = true; part = next / 7 + 0.001;
      } else if (data.bit) {
        paused = true; part = 0; bits = Math.max(0, bits) ^ +data.bit; step = Math.max(0, bits - 1);
      } else if (button.id === "curve-reveal") { poll = 2; step = 3; }
      change(); measure();
    }, opts);
    path.addEventListener("click", () => {
      if (scene < 0) discover();
      else { reset(); paused = true; change(); measure(); }
    }, opts);
    ask.addEventListener("click", () => {
      classroom.hide(); reset(); demo = 6; step = 2; poll = 1; part = 0; paused = true; change(); measure();
    }, opts);
    find("exit").addEventListener("click", exit, opts);
    stage.addEventListener("cancel", e => { e.preventDefault(); exit(); }, opts);
    stage.addEventListener("keydown", e => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        if (find("class-panel").hidden) exit(); else classroom.hide();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        if (page < 0) advance(e.key === "ArrowLeft" ? -1 : 1);
        else if (e.key === "ArrowLeft") choose(back);
        else if (page !== 1 && page !== 4) choose(go);
      } else if (e.key === " " && e.target === stage && page < 0) { e.preventDefault(); motion.click(); }
    }, opts);
    stage.addEventListener("pointerdown", e => {
      if (e.target !== stage || !e.isPrimary || e.button !== 0) return;
      classroom.hide(); drag = e.pointerId; downX = px = e.clientX; downY = py = e.clientY;
      handle = !classroom.following && scene < 0 && demo === 0 ? editor.pick(view, e, a, b) : -1;
      if (handle !== -1) setPoint(handle, handle ? b : a);
      stage.setPointerCapture(drag);
    }, opts);
    stage.addEventListener("pointermove", e => {
      if (drag !== e.pointerId) return;
      if (handle >= 0 && !classroom.following) {
        const value = editor.nearest(view, e, handle ? a : b);
        if (value !== (handle ? b : a)) setPoint(handle, value);
        return;
      }
      yaw -= (e.clientX - px) * 0.009;
      pitch = Math.min(0.53, Math.max(-0.35, pitch + (e.clientY - py) * 0.005));
      px = e.clientX; py = e.clientY;
    }, opts);
    stage.addEventListener("pointerup", e => {
      if (drag !== e.pointerId || demo !== 3 || scene >= 0 || page >= 0 || classroom.following) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const index = editor.selectKey(view, e, model.positions);
      if (index >= 0) { paused = true; bits = -1; part = 0; step = index; change(); }
    }, opts);
    stage.addEventListener("lostpointercapture", () => { drag = -1; }, opts);
    let gear = 0;
    const update = (dt, camera, guiding) => {
      const eye = camera.position, focus = stage.open;
      const x = -eye.x, y = HEIGHT - eye.y, z = -eye.z;
      const vx = camera.target.x - eye.x, vy = camera.target.y - eye.y, vz = camera.target.z - eye.z;
      const aim = (x * vx + y * vy + z * vz) / (Math.hypot(x, y, z) * Math.hypot(vx, vy, vz) || 1);
      const visible = focus || !guiding && aim > 0.82;
      sky.halo.visible = visible;
      if (tools.hidden === visible) tools.hidden = !visible;
      if (classroom.following) sync(false);
      if (page >= 0 && !reduced) { elapsed += dt; time = (time + dt) % 640; }
      // A throttled presenter tab must show the same beat as a late joiner.
      if (classroom.leading) {
        const now = performance.now();
        if (leaderTime) dt = Math.max(0, (now - leaderTime) / 1000);
        leaderTime = now;
      } else leaderTime = 0;
      if (!paused && (!lab.open || classroom.leading || classroom.following)) {
        if (!reduced) time = (time + dt * rates[rate]) % 640;
        if (!classroom.following) part += dt * rates[rate] / (scene >= 0 ? 6 : durations[demo]);
        if (part >= 1) {
          if (scene >= 0) beat(scene + Math.floor(part));
          else if (automatic && step === 3) beat(0);
          else step = (step + Math.floor(part)) % captions[demo].length;
          part %= 1; present();
        }
      }
      blend = reduced ? +focus : Math.max(0, Math.min(1, blend + (focus ? 1 : -1) * dt * 2.1));
      const k = blend * blend * (3 - 2 * blend);
      frame.position.y = HEIGHT + (1 - k) * 0.055 * Math.sin(time * TAU / 5);
      const sweep = Math.sin(time * TAU / 16 + 0.8);
      frame.rotation.y = (1 - k) * (demo === 3 ? 0.54 * sweep : 0.24 + 0.17 * sweep);
      const tooth = (step + demo * 4) * TAU / 72;
      gear += (tooth - gear) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
      wheel.rotation.y = gear + time * TAU / 32 - frame.rotation.y;
      if (sky.halo.visible) sky.animate(time);
      cone.glow = 0.86 + 0.12 * Math.cos(time * 3);
      const angle = yaw, sn = Math.sin(angle), cs = Math.cos(angle);
      if (blend) {
        // Shift the entire camera parallel to the image plane when controls
        // sit beside the model, keeping the grid square in landscape.
        const r = distance * Math.cos(pitch);
        view.fov = camera.fov + k * (2 * Math.atan(half / distance) - camera.fov);
        view.far = camera.far;
        view.position.x = eye.x + k * (x + r * sn + side * cs);
        view.position.y = eye.y + k * (y + distance * Math.sin(pitch));
        view.position.z = eye.z + k * (z + r * cs - side * sn);
        view.target.x = eye.x + vx + k * (x - vx + side * cs);
        view.target.y = eye.y + vy + k * (y - vy - shift);
        view.target.z = eye.z + vz + k * (z - vz - side * sn);
      }
      const facing = Math.atan2(blend ? view.position.x - view.target.x : -x, blend ? view.position.z - view.target.z : -z) - frame.rotation.y;
      heading.rotation.y = facing;
      for (let i = 0; i < names.length; i++) names[i].rotation.y = facing;
      if (editor.root.visible) editor.face(facing);
      if (result.visible) result.rotation.y = facing;
      if (demo === 6) {
        const progress = reduced ? 1 : page >= 0 ? Math.min(1, elapsed / 1.55) : paused && part === 0 ? 1 : part;
        actors.trace(model, step, progress, facing, page, time, fromCheck);
        if (step >= 2) names[0].visible = progress >= 0.6;
      }
      cursor.rotation.y = time * Math.PI;
      if (demo === 3) {
        const p = model.positions[step];
        cursor.position.x = p.x; cursor.position.y = p.y; cursor.position.z = p.z;
      } else if (demo === 5 && step === 0) {
        const tick = reduced && (!paused || scene >= 0) ? 5 : hours();
        const angle = TAU * (10 + tick) / 12;
        cursor.position.x = 1.92 * Math.sin(angle); cursor.position.y = 1.92 * Math.cos(angle); cursor.position.z = 0;
      } else if (demo < 2) {
        if (step < 2) {
          const a = step ? model.B.x : model.A.x, b = step ? model.tx : model.B.x;
          const u = a + (b - a) * Math.min(1, part * 1.35);
          cursor.position.x = X(u); cursor.position.y = Y(model.chord(u)); cursor.position.z = 0;
        } else {
          const a = step === 3 ? Math.PI : part * Math.PI;
          cursor.position.x = model.x; cursor.position.y = model.y * Math.cos(a); cursor.position.z = Math.abs(model.y) * Math.sin(a);
        }
      }
      return blend ? view : camera;
    };
    // Work in the rotating model's frame so picking also works behind and beside the projection.
    const inv = BL.math.mat4.create();
    const pickRay = ray => {
      // The projection is an interior control. Never capture taps from outside the Sphere.
      if (tools.hidden || stage.open || lab.open) return -1;
      BL.math.mat4.invert(inv, frame.world);
      const x = inv[0] * ray.ox + inv[4] * ray.oy + inv[8] * ray.oz + inv[12];
      const y = inv[1] * ray.ox + inv[5] * ray.oy + inv[9] * ray.oz + inv[13];
      const z = inv[2] * ray.ox + inv[6] * ray.oy + inv[10] * ray.oz + inv[14];
      const dx = inv[0] * ray.dx + inv[4] * ray.dy + inv[8] * ray.dz;
      const dy = inv[1] * ray.dx + inv[5] * ray.dy + inv[9] * ray.dz;
      const dz = inv[2] * ray.dx + inv[6] * ray.dy + inv[10] * ray.dz;
      // Limit the horizontal reach so a ray to the adjacent wall centres stays clear.
      const depth = demo === 3 ? 2.6 : 1.32, w = 2.74;
      const a = dx * dx / (w * w) + dz * dz / (depth * depth);
      const b = x * dx / (w * w) + z * dz / (depth * depth);
      const c = x * x / (w * w) + z * z / (depth * depth) - 1;
      const disc = b * b - a * c;
      if (disc < 0 || (!a && c > 0)) return -1;
      const h = Math.sqrt(disc), sy = dy || 1e-12;
      const lo = (-2.56 - y) / sy, hi = (3.08 - y) / sy;
      // A walker can pass through the light. Never trap their pointer inside it.
      if (c < 0 && y > -2.56 && y < 3.08) return -1;
      const entry = Math.max(0, Math.min(lo, hi), a ? (-b - h) / a : 0);
      return entry <= Math.min(Math.max(lo, hi), a ? (-b + h) / a : Infinity) ? entry : -1;
    };
    return { node: frame, pickRay, update, discover, start: () => visit(0),
      get canStart() { return !classroom.active; }, get following() { return classroom.following; },
      get verdict() { return demo === 6 && !names[0].visible ? 0 : model.verdict || 0; }, dispose() {
      exit(); classroom.dispose(); events.abort(); resize.disconnect();
      BL.scene.removeChild(parent, sky.root);
      tools.hidden = true;
      BL.scene.removeChild(parent, base);
      BL.scene.removeChild(parent, frame);
    } };
  };
  BL.timechainProjection = { create, P, Q, HEIGHT, Z, WALK };
})();
