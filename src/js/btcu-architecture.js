// The academic core, built only on a ₿TCU visit. Each elevation faces local +z.
// Shared bays, lanterns and planting are instanced across the four façades.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models;
  const { moved, merge, prism, beam, lathe, forwardLathe } = M;
  const brick = "#a54c39", oxblood = "#78372e", stone = "#edcf9c", shade = "#b68a65";
  const slate = "#38465c", lead = "#202b3b", copper = "#47847b", oak = "#623521", gold = "#ffbe44";
  const half = Math.PI / 2, sides = [-1, 1];
  const box = (w, h, d, color, x, y, z, emissive = 0) => M.box({ w, h, d, color, offset: { x, y, z }, emissive });
  const ring = (r, thickness, color) => M.torus(r, thickness, color, 0.12, 24, 5);
  // The open book and coin are repeated in the library seal and the gate banners.
  const arms = r => {
    const parts = [moved(BL.factoryModels.smoothBitcoin(1.18 * r, 0.14, gold, 0.35), 0, 0.16 * r, 0)];
    for (const s of sides) {
      parts.push(beam(0, -0.79 * r, 0, s * 0.64 * r, -0.61 * r, 0, 0.09 * r, gold),
        beam(0, -0.67 * r, 0, s * 0.55 * r, -0.51 * r, 0, 0.075 * r, stone));
    }
    return merge(...parts);
  };
  const crest = r => merge(
    forwardLathe(lathe({ profile: [[r, 0], [r, 0.18], [0, 0.18]], color: lead, segments: 24 })),
    moved(forwardLathe(ring(r, r * 0.09, gold)), 0, 0, 0.18),
    moved(arms(r), 0, 0, 0.39));
  // Only the front face of each brick is exposed. The wall underneath supplies
  // the recessed mortar. Keep the running bond on one shared mesh per pier.
  const masonry = (w, h, cols, rows) => {
    const mesh = M.geometry(), inks = ["#a34a37", "#954331", "#ae543e", "#a94c35"].map(BL.math.hexToRgb);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols + (j & 1); i++) {
      const a = i - (j & 1) / 2;
      const l = Math.max(0, a) * w / cols - w / 2 + 0.014, right = Math.min(cols, a + 1) * w / cols - w / 2 - 0.014;
      const b = j * h / rows + 0.016, t = (j + 1) * h / rows - 0.016;
      const v = M.pushVert(mesh, l, b, 0);
      M.pushVert(mesh, right, b, 0); M.pushVert(mesh, right, t, 0); M.pushVert(mesh, l, t, 0);
      M.face(mesh, [v, v + 1, v + 2, v + 3], inks[(i * 3 + j + (i * j >> 2)) & 3]);
    }
    mesh.castShadow = false;
    return mesh;
  };
  const rose = () => {
    const parts = [
      forwardLathe(lathe({ profile: [[3, 0], [3, 0.31], [0, 0.31]], color: lead, segments: 16 })),
      moved(forwardLathe(ring(3, 0.32, stone)), 0, 0, 0.24)
    ];
    for (let i = 0; i < 8; i++) {
      const petal = prism([[0, 0.34], [0.61, 1.81], [0, 2.7], [-0.61, 1.81]], 0.12, i % 2 ? "#ffc356" : "#6cc6c1", 0.42);
      parts.push(moved(M.turnedZ(petal, i * Math.PI / 4), 0, 0, 0.35));
    }
    return merge(...parts);
  };
  const lamp = () => {
    const parts = [
      box(0.58, 0.86, 0.58, "#ffcb5a", 0, 0, 0, 0.85),
      box(0.79, 0.14, 0.79, lead, 0, -0.48, 0),
      lathe({ profile: [[0.6, 0.42], [0.18, 0.76], [0, 0.93]], color: lead, segments: 8 })
    ];
    for (const a of sides) for (const b of sides) parts.push(box(0.07, 0.88, 0.07, lead, a * 0.29, 0, b * 0.29));
    return merge(...parts);
  };
  // A pair of progressively inset pointed arches leaves a deep jamb around the glass.
  const arch = (r, spring, rise, depth, color, glow = 0) => prism([
    [-r, 0], [r, 0], [r, spring], [r * 0.85, spring + rise * 0.42],
    [r * 0.51, spring + rise * 0.76], [0, spring + rise],
    [-r * 0.51, spring + rise * 0.76], [-r * 0.85, spring + rise * 0.42], [-r, spring]
  ], depth, color, glow);
  const lancet = (r, h, panes, glass) => {
    const spring = h - r, bar = Math.min(0.31, r * 0.07);
    const surround = [
      arch(r, spring, r, 0.42, stone),
      moved(arch(r * 0.87, spring, r * 0.83, 0.12, lead), 0, 0, 0.23),
      moved(arch(r * 0.77, spring, r * 0.71, 0.1, glass, 0.28), 0, 0, 0.29),
      box(2 * r + 0.5, 0.38, 0.92, stone, 0, 0, 0.16)
    ];
    const detail = [];
    const step = r * 1.54 / panes;
    const jewel = Math.min(step * 0.32, spring * 0.105);
    for (let i = 0; i < panes; i++) {
      const x = (i - panes / 2) * step;
      const pane = prism([[0, -jewel * 1.32], [jewel, 0], [0, jewel * 1.32], [-jewel, 0]], 0.045,
        i % 2 ? "#58bebb" : "#ffe19b", 0.52);
      detail.push(moved(pane, x + step / 2, spring * 0.48, 0.38));
      if (i) detail.push(box(bar, spring + step * 0.33, 0.14, oak, x, spring / 2 + step * 0.165, 0.39));
      for (const s of sides) detail.push(beam(x + step / 2, spring + step * 0.29, 0.39,
        x + (1 + s) * step / 2, spring - step * 0.47, 0.39, bar * 0.67, oak));
    }
    for (const f of [0.32, 0.66, 1]) detail.push(box(1.57 * r, bar * 0.72, 0.14, oak, 0, spring * f, 0.38));
    return merge(...surround, ...detail);
  };
  const bay = (gallery, simple) => {
    const parts = [
      box(0.95, 16, 0.8, oxblood, -4, 8, 0.22),
      box(1.28, 2, 1.12, shade, -4, 1, 0.32),
      box(1.25, 0.5, 1.04, stone, -4, 2.1, 0.32),
      box(1.22, 0.5, 1.04, stone, -4, 14.8, 0.32)
    ];
    if (!simple) parts.push(moved(masonry(0.93, 12, 1, 26), -4, 2.4, 0.64),
      box(1.32, 0.32, 1.06, stone, -4, 6.53, 0.32), box(1.12, 0.22, 0.91, shade, -4, 6.26, 0.31));
    if (simple) parts.push(moved(arch(2.35, 10, 2.4, 0.35, gallery ? "#85bec1" : "#ca8951", 0.21), 0, 1.8, 0));
    else if (gallery) parts.push(moved(lancet(3, 13, 4, "#85bec1"), 0, 1.65, 0));
    else parts.push(moved(lancet(2.15, 4.65, 2, "#df9253"), 0, 1.56, 0),
      moved(lancet(2.65, 7.9, 3, "#ffb85c"), 0, 7, 0));
    return merge(...parts);
  };
  const gable = (r, rise, depth, color) => {
    const parts = [prism([[-r, 0], [r, 0], [0, rise]], depth, color)];
    const slope = Math.atan2(rise, r), len = Math.hypot(rise, r);
    for (const s of sides) {
      parts.push(moved(M.turnedZ(box(len + 1, 0.64, depth + 0.7, slate, 0, 0, 0), -s * slope), s * r / 2, rise / 2, 0));
      if (depth > 8) {
        const courses = Math.ceil(len / 1.6);
        for (let i = 1; i < courses; i++) {
          const f = i / courses;
          parts.push(box(0.17, 0.14, depth + 0.68, "#505e73", s * r * f, rise * (1 - f) + 0.33 / Math.cos(slope), 0));
        }
      }
      for (const end of sides) {
        const z = end * (depth / 2 + 0.42);
        parts.push(beam(0, rise, z, s * r, 0, z, 0.93, stone));
      }
    }
    parts.push(box(0.76, 0.76, depth + 1.5, copper, 0, rise, 0));
    return merge(...parts);
  };
  const pinnacle = () => merge(
    box(1.8, 1.1, 1.8, stone, 0, 0.55, 0),
    box(1.25, 2.9, 1.25, shade, 0, 2.4, 0),
    box(1.58, 0.45, 1.58, stone, 0, 3.75, 0),
    lathe({ profile: [[1.16, 4], [0.22, 6.6], [0, 7.1]], segments: 4, color: copper }),
    box(0.32, 0.45, 0.32, gold, 0, 6.9, 0));
  const portal = light => {
    const parts = [arch(3.2, 4.5, 2.7, 0.62, stone),
      moved(arch(2.65, 4.5, 2, 0.32, lead), 0, 0, 0.33),
      moved(arch(2.32, 4.4, 1.7, 0.16, "#ffae46", 0.5), 0, 0, 0.49)];
    for (const s of sides) {
      parts.push(box(2.23, 4.35, 0.16, oak, s * 1.16, 2.18, 0.58),
        box(0.14, 0.76, 0.16, gold, s * 0.36, 1.88, 0.75),
        box(0.18, 1.4, 0.94, lead, s * 3.33, 3.7, 0.37),
        moved(merge(light), 3.33 * s, 4.5, 0.87));
      for (const y of [1.16, 3.23]) parts.push(box(1.59, 1.52, 0.12, "#884428", s * 1.16, y, 0.68));
    }
    return merge(...parts);
  };
  const ivy = () => {
    const parts = [];
    const random = BL.math.mulberry32(318);
    for (let i = 0; i < 13; i++) {
      const x = 0.46 * Math.sin(i), y = i * 0.75;
      parts.push(box(0.72, 1.04, 0.32, i % 2 ? "#445e28" : "#587f32", x, y, 0));
      for (const s of sides) {
        const l = x + s * (0.24 + 0.48 * random());
        parts.push(moved(M.turnedZ(box(0.57, 0.48, 0.41, random() > 0.5 ? "#85a338" : "#62933f", 0, 0, 0), s * 0.55), l, y, 0.18));
        if (random() < 0.32) parts.push(box(0.26, 0.29, 0.24, "#c794c3", l, y - 0.16, 0.35));
      }
    }
    return merge(...parts);
  };
  // Faces of the academic wings carry the instruments in the atlas.
  const orrery = () => merge(ring(4, 0.17, gold), M.turnedX(ring(3.8, 0.16, gold), half),
    M.turnedZ(ring(3.65, 0.13, copper), 1.08), beam(0, -5, 0, 0, 4.7, 0, 0.27, gold),
    lathe({ profile: [[0, -1.6], [1.32, -0.85], [1.6, 0], [1.32, 0.85], [0, 1.6]], segments: 12, color: gold, emissive: 0.23 }));
  const scales = () => {
    const parts = [box(0.27, 5, 0.27, gold, 0, 0, 0), box(6.8, 0.25, 0.3, gold, 0, 1.6, 0),
      box(2.5, 0.36, 0.55, gold, 0, -2.3, 0)];
    for (const s of sides) {
      const x = s * 2.8;
      parts.push(moved(lathe({ profile: [[0, -1.5], [1.34, -0.75], [0, -0.75]], color: gold }), x, 0, 0));
      for (const a of sides) parts.push(beam(x, 1.6, 0, x + a * 1.25, -0.75, 0, 0.13, gold));
    }
    return merge(...parts);
  };
  function* halls({ root, put, sign, block, groundAt, slice, core }, light, vine) {
    const door = portal(light), finial = pinnacle(), roundel = rose();
    const bays = [false, true].map(glass => {
      const full = bay(glass, false);
      full.smallDetail = { owner: full, small: bay(glass, true), enter: 44, leave: 56 };
      return full;
    });
    const chimney = merge(box(2, 6, 2, oxblood, 0, 3, 0), box(2.45, 0.55, 2.45, stone, 0, 5.8, 0),
      box(2.23, 0.24, 2.23, shade, 0, 5.25, 0), ...sides.map(s =>
        moved(lathe({ profile: [[0.38, 6], [0.33, 6.97], [0.44, 7], [0.44, 7.18], [0.26, 7.18], [0.26, 6]], color: brick }), s * 0.49, 0, 0)));
    const dormer = merge(box(4, 2.6, 5, brick, 0, 1.3, 0), moved(gable(2.1, 2.5, 5, brick), 0, 2.6, 0),
      moved(lancet(1.2, 2.9, 2, "#ffb057"), 0, 0.33, 2.5));
    // Trim the wings at the gallery's inner wall. The survey includes their overlap.
    const sites = BL.btcuLayout.sites;
    const gallery = sites.find(([name]) => name === "College Hall");
    const joint = gallery[1] + gallery[3] / 2;
    const wall = (node, span, depth, h, yaw, opening, glass) => {
      const row = put(node, box(span + 0.38, 0.6, 0.76, stone, 0, h - 0.32, 0), Math.sin(yaw) * depth, 0, Math.cos(yaw) * depth, yaw);
      const count = Math.round(span / 8), dx = span / count;
      for (let i = 0; i < count; i++) {
        const x = (i + 0.5) * dx - span / 2;
        if (Math.abs(x) < opening) continue;
        const pane = put(row, bays[+glass], x, 0, 0);
        pane.scale.x = dx / 8;
        pane.scale.y = h / 17;
        if (i % 3 === 1 && !glass && Math.abs(yaw) === half) put(row, dormer, x, h, -2.4);
        if (i % 4 === 1) put(row, vine, x - dx / 2, 1.8, 0.75).scale.y = (0.63 + (i % 3) * 0.18) * h / 17;
      }
      return row;
    };
    const hall = (x, z, w, d, h, rise, yaw, title, glass = false) => {
      const library = title === "Great Library", color = library ? "#d09966" : brick;
      const y = groundAt(x, z);
      const node = put(root, merge(box(w, h, d, color, 0, h / 2, 0),
        box(w + 0.44, 1.5, d + 0.44, shade, 0, 0.7, 0),
        box(w + 0.58, 0.32, d + 0.58, stone, 0, 1.49, 0),
        moved(gable(w / 2, rise, d, color), 0, h, 0)), x, y, z, yaw);
      const ridge = y + h + rise + 0.5;
      block(x, z, (yaw ? d : w) + 1.3, (yaw ? w : d) + 1.3, ridge, false,
        (px, pz) => ridge - Math.abs(yaw ? pz - z : px - x) * rise * 2 / w);
      const opening = library ? 17 : title ? 8 : 0;
      const face = wall(node, w, d / 2, h, 0, opening, glass);
      if (!title && !glass) put(face, roundel, 0, h + 4.05, 0);
      if (library) {
        put(face, lancet(11, 22, 7, "#ffa638"), 0, 10, 0.42);
        put(face, crest(3.65), 0, 37, 0.5);
        for (const s of sides) put(face, door, 7 * s, 0, 0);
      }
      if (title) {
        put(face, door, 0, 0, 0);
        sign(face, title, 0, 8.35, 0.65, 0, 2.45, "gold");
        const edge = library ? 12 : 5.7;
        for (const s of sides) {
          put(face, box(1.56, h, 1.64, stone, 0, h / 2, 0), edge * s, 0, 0);
          put(face, finial, edge * s, h - 0.6, 0);
          put(face, vine, (edge + 1) * s, 1.1, 0.6);
        }
        if (!library) {
          const glass = title === "Economics" ? "#efa240" : title === "Physics" ? "#628fc9" : "#5fb59a";
          put(face, lancet(4.3, h - 8.8, 4, glass), 0, 9.65, 0.47);
          for (const s of sides) put(face, dormer, s * 12.5, h - 0.25, -1.87);
        }
        const peak = h + rise;
        if (title === "Physics") {
          put(node, orrery(), 0, peak + 4.6, d / 2 - 4);
          sign(face, "College Hall", 0, h + 3.3, 0.5, 0, 3.3, "gold");
        } else if (title === "Economics") put(face, scales(), 0, h + 5, 1.45);
        else if (title === "Medicine") {
          for (const s of sides) {
            const leaf = prism([[0, 0], [0.12, -1.1], [2.6, -1], [4, 0], [2.6, 1], [0.12, 1.1]], 0.4, copper);
            put(face, M.turnedZ(leaf, half - s * 0.9), 0, h + 3.7, 0.46);
          }
          put(face, box(0.33, 5.5, 0.35, gold, 0, 0, 0), 0, h + 4.65, 0.72);
        }
      }
      if (!yaw) {
        const rear = wall(node, w, d / 2, h, Math.PI, 0, glass);
        if (!glass) put(rear, roundel, 0, h + 4.05, 0);
      }
      for (const s of sides) {
        // The library's inner walls meet the nave. Only the outer returns face daylight.
        if (yaw || glass || s * x > 0) wall(node, d, w / 2, h, s * half, 0, glass);
        if (!glass) {
          put(node, finial, s * (w / 2 - 1), h - 0.65, d / 2);
          for (const end of sides) put(node, chimney, s * w * 0.29, h + rise * 0.37, end * d * 0.29);
        }
      }
    };
    for (const site of sites) {
      const [name, x, z, w, d, h] = site;
      if (name === "Great Library") {
        const nave = 34, side = (w - nave) / 2;
        hall(x, z, nave, d, h, 15, 0, name);
        yield* BL.buildTasks.pause(slice);
        for (const s of sides) hall(x + s * (nave + side) / 2, z, side, d - 3, 18, 10, 0, "");
      } else if (name === "College Hall") {
        hall(x, z, w, d, h, 5, 0, "", true);
      } else if (name === "Economics" || name === "Physics" || name === "Medicine") {
        const front = x + w / 2;
        hall((joint + front) / 2, z, d, front - joint, h, 12, half, name);
      } else continue;
      core.add(site);
      yield* BL.buildTasks.pause(slice);
    }
  }
  const gate = ({ root, groundAt, put, sign, block }, light, vine) => {
    const z = BL.btcuLayout.destinations.gate[2], y = groundAt(0, z);
    const bond = masonry(5.94, 10.43, 5, 21);
    const pier = merge(box(6, 14, 6, oxblood, 0, 7, 0), box(6.2, 1.64, 6.3, shade, 0, 0.82, 0),
      box(6.28, 0.42, 6.44, stone, 0, 1.72, 0), box(6.25, 0.38, 6.42, stone, 0, 12.7, 0),
      box(6.6, 0.85, 6.6, stone, 0, 14.2, 0), box(5.4, 0.6, 5.4, shade, 0, 14.89, 0));
    const banner = merge(
      prism([[-1.7, 0], [0, -1.24], [1.7, 0], [1.7, 5.4], [-1.7, 5.4]], 0.11, gold),
      moved(prism([[-1.53, 0.18], [0, -0.9], [1.53, 0.18], [1.53, 5.4], [-1.53, 5.4]], 0.09, "#841d30"), 0, 0, 0.08),
      box(4, 0.17, 0.23, gold, 0, 5.36, 0.12), moved(arms(1.97), 0, 2.49, 0.24));
    const iron = [];
    for (let i = -4; i <= 4; i++) iron.push(box(0.16, 5.7, 0.16, lead, 0, 2.85, i * 0.63));
    for (const h of [0.5, 1.37, 4.9]) iron.push(box(0.23, 0.23, 5.5, lead, 0, h, 0));
    const leaf = merge(...iron);
    for (const s of sides) {
      put(root, pier, 9 * s, y, z);
      block(9 * s, z, 6.5, 6.55, y + 15.2);
      put(root, leaf, 5.87 * s, y, z);
      for (const end of sides) {
        put(root, bond, 9 * s, y + 1.98, z + 3.025 * end, end > 0 ? 0 : Math.PI);
        put(root, bond, 9 * s + 3.025 * end, y + 1.98, z, half * end);
        put(root, banner, 9 * s, y + 6.5, z + 3.2 * end, end > 0 ? 0 : Math.PI);
        put(root, vine, 11.4 * s, y + 3, z + 3.26 * end);
        put(root, box(0.2, 0.22, 0.65, lead, 0, 0, 0), 9 * s, y + 3.39, z + 3.21 * end);
        put(root, light, 9 * s, y + 3.86, z + 3.52 * end);
        put(root, box(0.5, 10, 0.61, stone, 0, 5, 0), 6.27 * s, y, z + 3 * end);
      }
    }
    // Each wedge spans the passage's full depth, including its underside.
    const span = [], spring = [[-6, 6.4], [-5.5, 7.92], [-4.45, 9.28], [-3.2, 10.36], [-1.66, 11.16],
      [0, 11.87], [1.66, 11.16], [3.2, 10.36], [4.45, 9.28], [5.5, 7.92], [6, 6.4]];
    for (let i = 1; i < spring.length; i++) {
      const [a, b] = spring[i - 1], [c, d] = spring[i];
      span.push(prism([[a, b + 0.6], [c, d + 0.6], [c, 13.4], [a, 13.4]], 5.8, brick),
        prism([[a, b], [c, d], [c, d + 0.96], [a, b + 0.96]], 6.36, i % 2 ? stone : "#dcb588"));
    }
    span.push(box(12.1, 0.48, 6.2, stone, 0, 13.58, 0), box(0.09, 2.06, 0.09, lead, 0, 10.88, 0),
      moved(merge(light), 0, 9.36, 0));
    put(root, merge(...span), 0, y, z);
    sign(root, "₿TCU", 0, y + 13.23, z + 3.26, 0, 2.12, "gold");
    sign(root, "₿IFRÖST", 0, y + 13.23, z - 3.26, Math.PI, 2.12, "gold");
    sign(root, "Bitcoin University", -9, y + 2.43, z + 3.14, 0, 1.12, "gold");
    sign(root, "Block 0 · 03 Jan 2009", 9, y + 2.43, z + 3.14, 0, 1.03, "gold");
  };

  // Register the courtyard pieces only on campus visits. The dressing kit reads
  // four layers of x, y, z, palette index, in sixteenths of a metre.
  const solid = 0, lampGlow = 3;
  const kitPiece = draw => {
    const layers = [[], [], [], []];
    draw((layer, x0, x1, y0, y1, z0, z1, color) => {
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        if (x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1) layers[layer].push(x, y, z, color);
      }
    });
    return layers.map(list => Int16Array.from(list));
  };
  Object.assign(BL.dressing.KIT, {
    quadBench: () => kitPiece(fill => {
      for (const x of [-26, 23]) {
        fill(solid, x, x + 2, 0, 9, -7, 6, 5);
        fill(solid, x, x + 2, 9, 22, -8, -6, 5);
      }
      for (const z of [-7, -2, 3]) fill(solid, -30, 29, 9, 11, z, z + 3, 0);
      for (const y of [14, 20]) fill(solid, -30, 29, y, y + 3, -6, -5, 1);
    }),
    quadLamp: () => kitPiece(fill => {
      fill(solid, -4, 3, 0, 8, -4, 3, 5);
      fill(solid, -2, 1, 9, 53, -2, 1, 5);
      fill(solid, -3, 2, 46, 48, -3, 2, 8);
      fill(solid, -6, 5, 53, 54, -6, 5, 5);
      for (const x of [-5, 4]) for (const z of [-5, 4]) fill(solid, x, x, 55, 67, z, z, 5);
      fill(lampGlow, -4, 3, 55, 67, -4, 3, 9);
      for (let k = 0; k < 4; k++) fill(solid, -8 + k * 2, 7 - k * 2, 68 + k * 2, 69 + k * 2, -8 + k * 2, 7 - k * 2, 5);
    }),
    quadBed: () => kitPiece(fill => {
      fill(solid, -62, 61, 0, 6, -15, 14, 16);
      fill(solid, -60, 59, 7, 14, -14, 13, 23);
      for (let i = 0; i < 14; i++) {
        const x = -58 + i * 8, h = 16 + (i * 5 % 4), z = i % 2 ? -10 : 4;
        fill(solid, x, x + 8, 15, h, -10, 9, i % 2 ? 24 : 29);
        fill(solid, x + 1, x + 6, h + 1, h + 4, z, z + 5, [19, 18, 33][i % 3]);
      }
    }),
    quadPlinth: () => kitPiece(fill => {
      fill(solid, -32, 31, 0, 6, -32, 31, 25);
      fill(solid, -29, 28, 7, 12, -29, 28, 16);
      fill(solid, -25, 24, 13, 34, -25, 24, 39);
      fill(solid, -30, 29, 35, 39, -30, 29, 16);
      fill(solid, -26, 25, 40, 42, -26, 25, 34);
    })
  });
  // Bake each piece once at the origin. Instances share its meshes and pick radius.
  const furnishings = new Map();
  const grounds = ({ root, groundAt, put, block, pieces }) => {
    // Extend the central walk across all three doors, with a brass border at each side.
    const apron = [box(26, 0.11, 12, "#d9b88a", 0, 0.035, 0)];
    for (const s of sides) apron.push(box(0.26, 0.04, 12, gold, s * 12.33, 0.09, 0));
    put(root, merge(...apron), 0, groundAt(0, 19), 19);
    const plinth = "quadPlinth", post = "quadLamp", bench = "quadBench", bed = "quadBed";
    const place = (kind, x, z, w, d, h, yaw = 0) => {
      let baked = furnishings.get(kind);
      if (!baked) {
        baked = BL.dressing.set().put(kind, 0, 0, 0).build();
        furnishings.set(kind, baked);
      }
      const y = groundAt(x, z);
      const node = put(root, baked.solid, x, y, z, yaw);
      if (baked.lampGlow) put(root, baked.lampGlow, x, y, z, yaw);
      pieces.push({ node, kind, radius: baked.picks[5] });
      block(x, z, w, d, y + h);
    };
    // The quad is level. Set the flags just above the survey strips and break
    // the border at intersections so the cross paths run through at grade.
    const flags = (width, depth, columns, rows) => {
      const stones = [], colors = ["#e4c9a5", "#ead1ac", "#dfbf97", "#edcf9e"];
      const w = width / columns, d = depth / rows;
      for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
        const color = i === 0 || i === columns - 1 ? "#bb8966" : colors[(i + 3 * j + i * j) % 4];
        stones.push(box(w - 0.035, 0.072, d - 0.03, color, (i + 0.5) * w - width / 2, 0.045, (j + 0.5) * d - depth / 2));
      }
      return merge(...stones);
    };
    const path = flags(10, 6, 7, 4);
    for (const [start, end] of [[25, 42], [50, 115], [161, 227], [240, 272], [284, 302]]) {
      for (let z = start + 3; z <= end - 3; z += 6) put(root, path, 0, groundAt(0, z), z);
    }
    for (const z of [97.5, 178.5]) {
      for (const s of sides) {
        for (const x of [-174, -158, -142]) place(bed, x, z + 6 * s, 7.8, 2, 1.48);
        for (const x of [-166, -150]) place(bench, x, z + 6 * s, 3.8, 1, 1.47, s < 0 ? 0 : Math.PI);
        place(post, -130, z + 4.5 * s, 0.52, 0.52, 4.7);
      }
    }
    for (const s of sides) {
      // The four empty bases stay available for a later decision on subjects.
      for (const z of [74, 201]) place(plinth, s * 49, z, 4, 4, 2.71);
      for (const z of [26, 62, 94, 180, 212, 256, 296]) place(post, 6.8 * s, z, 0.52, 0.52, 4.7);
      for (const z of [83, 194, 263]) place(bench, s * 8, z, 1, 3.8, 1.47, -s * half);
      for (const z of [112, 164]) {
        place(bench, s * 13, z, 3.8, 1, 1.47, z === 112 ? 0 : Math.PI);
        place(post, s * 9, z, 0.52, 0.52, 4.7);
      }
      for (const z of [37, 73, 185, 251, 290]) place(bed, s * 8, z, 2, 7.8, 1.48, -s * half);
      for (const x of [18, 33, 48, 59]) place(bed, x * s, 16, 7.8, 2, 1.48);
      for (const z of [57, 138, 219]) {
        place(bed, -124, z + s * 15, 2, 7.8, 1.48, half);
        place(post, -119, z + s * 6, 0.52, 0.52, 4.7);
      }
    }
  };
  function* buildSteps(env) {
    const light = lamp(), vine = ivy();
    gate(env, light, vine);
    yield* BL.buildTasks.pause(env.slice);
    yield* halls(env, light, vine);
    grounds(env);
    return BL.btcuFountain.create(env);
  }
  BL.btcuArchitecture = { buildSteps };
})();
