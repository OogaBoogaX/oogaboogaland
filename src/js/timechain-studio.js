// Mechanical models for the Sphere. All mutable geometry is made of repositioned
// pieces. Moving a point never uploads a new mesh or mutates a cached buffer.
(() => {
  "use strict";
  const BL = window.BL, M = BL.timechainMath;
  const { cached, torus, beam, lathe, moved, box, turnedX, turnedY } = BL.models;
  const { mat4 } = BL.math;
  const TAU = Math.PI * 2, start = -Math.cbrt(7), range = 2.95 - start;
  const a0 = -Math.round(10000 * Math.sqrt((-1.875 - start) / range));
  const b0 = Math.round(10000 * Math.sqrt((2.5 - start) / range));
  const xOf = t => start + range * (t / 10000) ** 2;
  const yOf = (t, x) => t / 10000 * Math.sqrt(range * (x * x + x * start + start * start));
  const xy = (x, y) => "(" + x.toFixed(2) + ", " + y.toFixed(2) + ")";
  const solve = (a, b) => {
    const u = xOf(a), v = xOf(b), r = yOf(a, u), s = yOf(b, v);
    if (a === -b) return { u, v, r, s, vertical: true };
    const m = a === b ? 3 * u * u / (2 * r) : (s - r) / (v - u);
    const x = m * m - u - v, y = m * (x - u) + r;
    return { u, v, r, s, m, x, y, vertical: false };
  };
  const install = kit => {
    const { nodeAt, word, mesh, sphere, marker, X, Y, blue, gold, red, green, axis } = kit;
    const aqua = "#83f3ff";
    const ring = (radius, color) => turnedX(torus(radius, 0.018, color, 1, 24, 4), Math.PI / 2);
    const editParts = cached(() => {
      const dots = [];
      for (let i = 1; i < 24; i++) {
        const a = Math.PI * i / 24;
        dots.push(moved(box({ w: 0.036, h: 0.036, d: 0.036, color: green, emissive: 1 }), 0, Math.cos(a), Math.sin(a)));
      }
      return { input: marker(0, 0, gold), t: marker(0, 0, red), sum: marker(0, 0, green),
        line: mesh([box({ w: 1, h: 0.035, d: 0.035, color: gold, emissive: 1 })]),
        guide: mesh(dots), labels: ["P", "Q", "T", "P+Q", "2P", "P=Q"].map((s, i) =>
          word(s, i === 2 ? red : i === 3 || i === 4 ? green : gold, 0.038)), focus: mesh([ring(0.31, aqua)]) };
    });
    const editor = (frame, stage) => {
      const g = editParts(), root = nodeAt(frame, null);
      const p = nodeAt(root, g.input), q = nodeAt(root, g.input), t = nodeAt(root, g.t), sum = nodeAt(root, g.sum);
      const chord = nodeAt(root, g.line), guide = nodeAt(root, g.guide), focus = nodeAt(root, g.focus);
      const labels = g.labels.slice(0, 4).map(l => nodeAt(root, l));
      const put = (n, x, y) => { n.position.x = x; n.position.y = y; };
      let active = 0;
      const draw = (a, b, selected) => {
        active = selected;
        const { u, v, r, s, m, x, y, vertical } = solve(a, b);
        put(p, X(u), Y(r)); put(q, X(v), Y(s));
        put(focus, selected ? X(v) : X(u), selected ? Y(s) : Y(r));
        q.visible = labels[1].visible = a !== b;
        labels[0].geometry = g.labels[a === b ? 5 : 0];
        labels[3].geometry = g.labels[a === b ? 4 : 3];
        put(labels[0], X(u), Y(r) + (r > 0 ? -0.45 : 0.45));
        put(labels[1], X(v), Y(s) + (s > 0 ? -0.45 : 0.45));
        const inside = !vertical && x <= 2.95 && x >= start - 1e-10;
        sum.visible = t.visible = guide.visible = labels[2].visible = labels[3].visible = inside;
        // Clip the infinite chord to the plotting window, even near a vertical tangent.
        const angle = vertical ? Math.PI / 2 : Math.atan2(Y(m), X(1) - X(0));
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const limit = k => Math.min((3.04 - Math.sign(k * dx) * X(u)) / Math.abs(dx || 1e-15),
          (2.24 - Math.sign(k * dy) * Y(r)) / Math.abs(dy || 1e-15));
        const pos = limit(1), neg = limit(-1), mid = (pos - neg) / 2;
        put(chord, X(u) + mid * dx, Y(r) + mid * dy);
        chord.rotation.z = angle; chord.scale.x = pos + neg;
        if (inside) {
          put(t, X(x), Y(y)); put(sum, X(x), -Y(y));
          put(labels[2], X(x) - 0.32, Y(y) + (y > 0 ? 0.29 : -0.29));
          put(labels[3], X(x) + (x > 2 ? -0.52 : 0.52), -Y(y) + (y > 0 ? -0.28 : 0.28));
          guide.position.x = X(x); guide.scale.y = guide.scale.z = Math.abs(Y(y));
        }
        return "P " + xy(u, r) + " · Q " + xy(v, s) + "  →  " +
          (vertical ? "𝒪 · vertical line" : (a === b ? "2P " : "P + Q ") + xy(x, -y) + (inside ? "" : " · off scale"));
      };
      const v = mat4.create(), m = mat4.create(), up = { x: 0, y: 1, z: 0 };
      let sx, sy, w, h, f;
      const prepare = (camera, e) => {
        const rect = stage.getBoundingClientRect();
        w = rect.width / 2; h = rect.height / 2; f = h / Math.tan(camera.fov / 2);
        sx = e.clientX - rect.left - w; sy = h - (e.clientY - rect.top);
        mat4.lookAt(v, camera.position, camera.target, up); mat4.multiply(m, v, frame.world);
      };
      const distance = (x, y, z = 0) => {
        const k = -f / (m[2] * x + m[6] * y + m[10] * z + m[14]);
        return (sx - k * (m[0] * x + m[4] * y + m[8] * z + m[12])) ** 2
          + (sy - k * (m[1] * x + m[5] * y + m[9] * z + m[13])) ** 2;
      };
      const error = a => {
        const x = xOf(a);
        return distance(X(x), Y(yOf(a, x)));
      };
      const pick = (camera, e, a, b) => {
        prepare(camera, e);
        const one = error(a), two = error(b);
        return Math.min(one, two) > 29 ** 2 ? -1 : one === two ? active : +(one > two);
      };
      const nearest = (camera, e, other) => {
        prepare(camera, e);
        let best = 0, min = Infinity;
        // Search the actual projected curve, including the rear view and the leftmost point.
        for (let i = -10000; i <= 10000; i += 50) {
          const d = error(i);
          if (d < min) { min = d; best = i; }
        }
        const centre = best;
        for (let i = Math.max(-10000, centre - 50); i <= Math.min(10000, centre + 50); i++) {
          const d = error(i);
          if (d < min) { min = d; best = i; }
        }
        if (Math.abs(best - other) < 280) return other;
        if (Math.abs(best + other) < 280) return -other;
        return best;
      };
      const selectKey = (camera, e, positions) => {
        prepare(camera, e);
        let best = -1, min = 22 ** 2;
        for (let i = 0; i < positions.length; i++) {
          const p = positions[i], d = distance(p.x, p.y, p.z);
          if (d < min) { min = d; best = i; }
        }
        return best;
      };
      const face = angle => { for (let i = 0; i < 4; i++) labels[i].rotation.y = angle; };
      return { root, draw, pick, nearest, selectKey, face };
    };

    const clock = cached(() => {
      const parts = [ring(1.92, blue)], names = [];
      for (let i = 0; i < 12; i++) {
        const angle = TAU * i / 12, x = Math.sin(angle), y = Math.cos(angle);
        parts.push(moved(sphere(0.077, i === 10 ? gold : i === 3 ? green : aqua, 6), 1.92 * x, 1.92 * y, 0),
          moved(word(String(i), aqua, 0.031), x * 1.56, y * 1.56, 0));
      }
      names.push([word("START 10", gold, 0.041), 0, 0.32, 0], [word("MOD 12", aqua, 0.032), 0, -0.27, 0]);
      return { geometry: mesh(parts), names };
    });
    const residue = prime => cached(() => {
      const parts = [], size = 4.2 / (prime - 1), coord = n => n * size - 2.1;
      for (let i = 0; i < prime; i++) {
        if (prime <= 43 || i % 37 === 0) {
          parts.push(beam(-2.1, coord(i), -0.06, 2.1, coord(i), -0.06, 0.009, axis, 0.45),
            beam(coord(i), -2.1, -0.06, coord(i), 2.1, -0.06, 0.009, axis, 0.45));
        }
        for (let j = 0; j < prime; j++) if (j * j % prime === (i ** 3 + 7) % prime) {
          const s = prime === 11 ? 0.12 : prime === 43 ? 0.077 : 0.046;
          parts.push(moved(lathe({ profile: [[0, -s], [s, 0], [0, s]], segments: 5, color: aqua, emissive: 1 }), coord(i), coord(j), 0));
        }
      }
      return { geometry: mesh(parts), names: [] };
    });
    const clocks = [clock, residue(11), residue(43), residue(223)];
    const check = edited => cached(() => {
      const result = M.balance(edited), match = result.equal && result.valid;
      const map = p => ({ x: 4.7 * (Number(p.x) / Number(M.p) - 0.5), y: 0.38 + 1.54 * Number(p.y) / Number(M.p) });
      const left = map(result.left), right = map(result.right);
      const parts = [beam(-2.35, 0.38, 0, 2.35, 0.38, 0, 0.012, axis, 0.9),
        beam(-2.35, 0.38, 0, -2.35, 1.92, 0, 0.012, axis, 0.9)];
      for (let i = 1; i <= 10; i++) parts.push(beam(-2.35 + 0.47 * i, 0.38, 0, -2.35 + 0.47 * i, 1.92, 0, 0.007, "#234368", 0.6));
      return { geometry: mesh(parts), left, right, verdict: match ? 1 : -1,
        names: [[word(match ? "MATCH" : "MISMATCH", match ? green : red, 0.04), -0.87, 1.53, 0],
          [word("sG", gold, 0.029), -1.51, 0.92, 0], [word("R+eP", aqua, 0.029), -0.27, 0.92, 0]] };
    });
    const vignette = cached(() => {
      const parts = [];
      for (const x of [-2, 0, 2]) {
        parts.push(moved(torus(0.7, 0.032, x ? gold : aqua, 0.95, 32, 5), x, -1.42, 0));
      }
      return mesh(parts);
    });
    // Only Alice holds the secret. Keep the key on her side, away from the node
    // and the path travelled by the public message in the next beat.
    const opening = cached(() => ({ geometry: mesh([
      moved(turnedX(torus(0.19, 0.05, gold, 1, 24, 6), Math.PI / 2), -2.36, 0.95, 0),
      beam(-2.19, 0.95, 0, -1.43, 0.95, 0, 0.092, gold, 1),
      beam(-1.5, 0.95, 0, -1.5, 0.73, 0, 0.094, gold, 1),
      beam(-1.72, 0.95, 0, -1.72, 0.8, 0, 0.094, gold, 1)
    ]), names: [[word("SECRET KEY", gold, 0.028), -2, 0.41, 0], [word("WHO CAN SPEND", aqua, 0.04), 0, 1.68, 0]] }));
    const packet = cached(() => ({ geometry: mesh([opening().geometry, beam(-2, 0.36, 0, 0, 0.36, 0, 0.022, axis, 0.9)]),
      names: [[word("PUBLIC KEY", aqua, 0.036), 0, 1.8, 0], [word("PAYMENT", gold, 0.036), 0, 1.34, 0],
        [word("SIGNATURE", green, 0.036), 0, 0.88, 0], [word("SECRET KEY", gold, 0.026), -2, 1.43, 0]] }));
    const checks = [opening, packet, check(false), check(true)];
    // An emblem for the amount in the example. It stays above the cast, never
    // travelling as a coin from one wallet to the next.
    const emblem = cached(() => {
      const parts = [turnedX(lathe({ profile: [[0, -0.07], [0.59, -0.07], [0.65, -0.03],
        [0.65, 0.03], [0.59, 0.07], [0, 0.07]], segments: 48,
        color: t => t > 0.6 && t < 0.8 || t > 0.1 && t < 0.4 ? "#ffcd69" : "#ef8712", emissive: 0.9 }), Math.PI / 2)];
      for (let i = 0; i < 40; i++) parts.push(turnedX(turnedY(box({ w: 0.032, h: 0.082, d: 0.019, color: "#ffe381",
        emissive: 0.95, offset: { z: 0.65 } }), TAU * i / 40), Math.PI / 2));
      return mesh(parts);
    });
    const stamp = cached(() => {
      const parts = [moved(ring(0.56, "#fff0b0"), 0, 0, 0.075)];
      const glyph = ["00101000","11111100","01100110","01100110","01111100","01100011","01100011","11111110","00101000"];
      for (let j = 0; j < glyph.length; j++) {
        for (const match of glyph[j].matchAll(/1+/g)) {
          const len = match[0].length;
          parts.push(box({ w: 0.089 * len, h: 0.09, d: 0.034, color: "#fff6d7", emissive: 1,
            offset: { x: 0.089 * (match.index + len / 2 - 4), y: (4 - j) * 0.089, z: 0.085 } }));
        }
      }
      return mesh(parts);
    });
    const amounts = ["10 BTC", "10.00000001 BTC"].map((s, i) => cached(() => word(s, i ? red : gold, 0.042)));
    const plain = [cached(() => word("SIGNATURE", gold, 0.024)), cached(() => word("WITH PAYMENT", aqua, 0.024))];
    const actors = frame => {
      const root = nodeAt(frame, vignette()), labels = [], cast = [];
      ["ALICE", "NODE", "BOB"].forEach((name, i) => {
        const puppet = BL.models.caveman(BL.contributors.traitsFor("curve-" + name)), x = (i - 1) * 2;
        const n = puppet.root;
        BL.scene.addChild(root, n);
        n.position.x = x; n.position.y = -1.04; n.rotation.y = (1 - i) * 0.4;
        n.scale.x = n.scale.y = n.scale.z = 0.82;
        cast.push(puppet);
        labels.push(nodeAt(root, word(name, i === 1 ? aqua : gold, 0.033), x, -1.89));
      });
      const relay = nodeAt(root, mesh([sphere(0.077, green)]));
      const publicData = nodeAt(root, mesh([moved(sphere(0.075, aqua), -0.21, 0, 0),
        sphere(0.075, gold), moved(sphere(0.075, green), 0.21, 0, 0)]), -2, 0.36, 0.04);
      const coin = nodeAt(root, emblem(), 0, 1.49);
      // Canvas sorts by face centre. Draw the raised mark after the disk as it turns.
      nodeAt(coin, stamp()).depthBias = 0.18;
      const amount = nodeAt(root, amounts[0](), 0, 2.33);
      const legend = [nodeAt(root, plain[0](), -1.52, 0.94), nodeAt(root, plain[1](), 0.15, 0.94)];
      const left = nodeAt(root, mesh([ring(0.175, gold)])), right = nodeAt(root, mesh([sphere(0.096, aqua)]));
      const trace = (model, step, phase, angle, page, time, from) => {
        for (let i = 0; i < 3; i++) labels[i].rotation.y = angle;
        coin.visible = page === 0;
        if (coin.visible) {
          coin.rotation.y = angle + 0.46 * Math.sin(1.7 * time);
          coin.rotation.z = -0.19;
          coin.position.y = 1.45 + 0.052 * Math.sin(2 * time);
        }
        amount.visible = page === 0 || page >= 3;
        amount.position.y = page === 0 ? 0.4 : 2.34;
        amount.rotation.y = angle;
        amount.geometry = amounts[+(step === 3)]();
        legend[0].visible = legend[1].visible = page >= 3;
        legend[0].rotation.y = legend[1].rotation.y = angle;
        const u = Math.min(1, phase * 1.62), k = u * u * (3 - 2 * u);
        cast[0].parts.armL.rotation.x = -0.45 - (step === 1 ? Math.sin(k * Math.PI) : 0);
        cast[2].parts.armR.rotation.x = -0.3 - (model.verdict === 1 ? 1.5 * k : 0);
        relay.visible = model.verdict === 1 && phase >= 0.62;
        if (relay.visible) {
          const v = Math.min(1, (phase - 0.62) / 0.3);
          relay.position.x = 2 * v;
          relay.position.y = 0.04 + 0.19 * Math.sin(v * Math.PI);
          relay.position.z = 0.29;
        }
        left.visible = right.visible = step >= 2;
        publicData.visible = step === 1;
        if (step === 1) {
          publicData.position.x = -2 + k * 2;
        } else if (step >= 2) {
          // Markers transport results. Only the landing sites are group elements.
          left.position.x = -1.51 + k * (model.left.x + 1.51);
          right.position.x = -0.27 + k * (model.right.x + 0.27);
          left.position.y = 0.92 + k * (model.left.y - 0.92);
          right.position.y = 0.92 + k * (model.right.y - 0.92);
          left.position.z = right.position.z = 0.8 * Math.sin(k * Math.PI);
          if (page >= 3 && from) {
            left.position.x = model.left.x; left.position.y = model.left.y;
            right.position.x = from.x + k * (model.right.x - from.x);
            right.position.y = from.y + k * (model.right.y - from.y);
            left.position.z = right.position.z = 0;
          }
        }
      };
      return { root, trace };
    };
    const sky = cached(() => {
      const rand = BL.math.mulberry32(256), parts = [];
      for (let i = 0; i < 430; i++) {
        const a = TAU * rand(), y = 0.99 * rand() - 0.14, r = Math.sqrt(1 - y * y), size = 0.012 + rand() ** 3 * 0.048;
        const star = turnedY(box({ w: size, h: size, d: 0.008, color: i % 11 ? "#80aed3" : "#ffcc83", emissive: 0.75,
          offset: { z: 12.16 * r, y: 12.16 * y + 3 } }), a);
        parts.push(star);
      }
      return mesh(parts);
    });
    const wallLessons = ["THIRD HIT", "TANGENT", "MOD 43", "P = dG", "HASH OUTPUTS", "REMAINDERS", "CHECK SIGNATURE"].map((text, i) => cached(() => {
      const parts = [moved(word(text, "#61afcd", 0.051), 0, 0.86, 0)];
      // Each wall carries a small schematic, separate from the data projection.
      if (i < 2) {
        for (let j = 0; j < 44; j++) {
          const a = j / 22 - 1, b = (j + 1) / 22 - 1;
          parts.push(beam(X(xOf(a * 10000)) * 0.54, Y(yOf(a * 10000, xOf(a * 10000))) * 0.54 - 0.8, 0,
            X(xOf(b * 10000)) * 0.54, Y(yOf(b * 10000, xOf(b * 10000))) * 0.54 - 0.8, 0, 0.029, aqua, 0.84));
        }
        const A = i ? solve(8000, 8000) : solve(a0, b0);
        const y = x => Y(A.r + A.m * (x - A.u)) * 0.54 - 0.8;
        parts.push(beam(X(-2) * 0.54, y(-2), 0, X(2.95) * 0.54, y(2.95), 0, 0.027, gold, 0.95));
      } else if (i === 4 || i === 6) {
        const tx = M.spend(false), data = M.hex(i === 4 ? tx.outputs : tx.e);
        for (let j = 0; j < 32; j++) {
          const h = parseInt(data.slice(2 * j, 2 * j + 2), 16) / 255 * 1.8;
          if (h) parts.push(box({ w: 0.083, h, d: 0.04, color: blue, emissive: 0.8, offset: { x: (j - 15.5) * 0.105, y: -1.65 + h / 2 } }));
        }
      } else {
        const bitcoin = i === 3, n = bitcoin ? M.p : 43n;
        const pts = M.multiples(bitcoin ? M.G : { x: 32n, y: 3n }, n, bitcoin ? 64 : 30);
        for (const p of pts) if (p) parts.push(box({ w: 0.061, h: 0.061, d: 0.04, color: aqua, emissive: 0.89,
          offset: { x: Number(p.x) / Number(n) * 3 - 1.5, y: Number(p.y) / Number(n) * 2.2 - 1.93 } }));
      }
      return mesh(parts);
    }));
    // A rotating meridian and star field. Keep the central sight line empty
    // so these engraved ticks can't be read as additional points on a grid.
    const meridian = cached(() => {
      const parts = [ring(3.94, "#254a6b"), ring(4.28, "#163750")];
      for (let i = 0; i < 96; i++) {
        const t = TAU * i / 96, x = Math.cos(t), y = Math.sin(t), major = i % 8 === 0;
        const r = major ? 4.21 : i % 2 ? 4.045 : 4.105;
        parts.push(beam(3.97 * x, 3.97 * y, 0, r * x, r * y, 0, major ? 0.028 : 0.017,
          major ? "#db9c4f" : "#397491", 0.91));
        if (major) parts.push(moved(lathe({ profile: [[0, -0.12], [0.047, 0], [0, 0.12]], segments: 4,
          color: "#91edff", emissive: 1 }), 4.28 * x, 4.28 * y, 0));
      }
      return mesh(parts);
    });
    const stardust = cached(() => {
      const rand = BL.math.mulberry32(137), parts = [];
      for (let i = 0; i < 220; i++) {
        const a = TAU * rand(), r = 4.45 + rand() * 2.8, w = 0.01 + 0.036 * rand() ** 3;
        parts.push(box({ w, h: w * (i % 9 ? 1 : 3.5), d: w, color: i % 3 ? "#65d3ff" : "#ffc875", emissive: 1,
          offset: { x: r * Math.cos(a), y: r * Math.sin(a), z: rand() * 1.6 - 0.8 } }));
      }
      return mesh(parts);
    });
    const planetarium = (parent, frame) => {
      const root = nodeAt(parent, sky()), walls = [];
      const halo = nodeAt(frame, null, 0, 0, -1.3);
      halo.visible = false;
      const rim = nodeAt(halo, meridian()), dust = nodeAt(halo, stardust());
      for (const angle of [-1.08, 1.08, -2.25, 2.25]) {
        const wall = nodeAt(root, null, 11.5 * Math.sin(angle), 5.85, -11.5 * Math.cos(angle));
        wall.rotation.y = -angle;
        walls.push(wall);
      }
      let last = -1;
      const show = demo => {
        if (demo === last) return;
        last = demo;
        for (const wall of walls) wall.geometry = wallLessons[demo]();
      };
      const animate = time => {
        root.glow = 0.78 + 0.13 * Math.sin(time * 0.83);
        rim.rotation.z = TAU * time / 160;
        dust.rotation.z = -TAU * time / 80;
        dust.glow = 0.85 + 0.14 * Math.sin(time * 1.7);
      };
      return { root, halo, show, animate };
    };
    return { editor, actors, planetarium, clock: step => clocks[step](), proof: step => checks[step]() };
  };
  BL.timechainStudio = { install, a0, b0, solve };
})();
