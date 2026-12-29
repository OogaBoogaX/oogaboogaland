// Optional detailed frame. All distances use the same sixteenth of the character's height
// as hero-body.js. Build each mesh once, then animate the clone's pivots in crew.js.
(() => {
  "use strict";
  const BL = window.BL, { geometry, pushVert, face } = BL.models, { hexToRgb } = BL.math;
  const hand = (side, skin, u) => {
    const g = geometry(), tone = hexToRgb(skin), fold = BL.heroBody.shade(tone, 0.82), nail = tone.map(c => Math.round(c + (255 - c) * 0.33));
    const vertex = (x, y, z) => pushVert(g, side * x, y, z);
    const panel = (indices, color = tone) => face(g, side > 0 ? indices : indices.reverse(), color);
    const curl = [
      [1.83, -1.12, 1.17, 0, 0.4], [1.13, -1.09, 1.22, 0, 0.37],
      [0.54, -1.16, 1.38, 0, 0.3], [-0.04, -1.3, 1.51, 0.02, 0.24],
      [-0.56, -1.45, 1.56, 0.06, 0.2], [-0.84, -1.41, 1.56, 0.11, 0.18],
      [-1.13, -1.11, 1.55, 0.14, 0.17], [-1.48, -0.3, 1.53, 0.16, 0.16],
      [-1.55, 0.12, 1.51, 0.17, 0.16], [-1.41, 0.45, 1.49, 0.17, 0.16],
      [-0.96, 0.82, 1.46, 0.18, 0.16], [-0.73, 0.86, 1.44, 0.17, 0.16],
      [-0.54, 0.8, 1.43, 0.16, 0.15], [-0.31, 0.72, 1.42, 0.13, 0.14],
      [-0.12, 0.56, 1.41, 0.08, 0.13], [0.01, 0.44, 1.42, 0.03, 0.12],
      [0.21, 0.57, 1.44, 0, 0.15], [0.53, 0.81, 1.42, 0, 0.23],
      [0.94, 0.99, 1.3, 0, 0.28], [1.36, 1.1, 1.18, 0, 0.38], [1.83, 1.12, 1.17, 0, 0.4]
    ];
    const thumb = [
      [[-0.09, -0.78, 0.79], [0.18, -0.76, 0.79], [0.68, -0.65, 0.73], [1.25, -0.62, 0.73], [1.47, -0.55, 0.46]],
      [[-0.1, -0.69, 0.95], [0.14, -0.7, 1.04], [0.71, -0.57, 1.06], [1.31, -0.53, 1.02], [1.62, -0.44, 0.58]],
      [[-0.14, -0.57, 1.05], [0.09, -0.56, 1.15], [0.63, -0.43, 1.15], [1.34, -0.37, 1.14], [1.78, -0.23, 0.66]],
      [[-0.15, -0.23, 1.02], [-0.01, -0.17, 1.15], [0.53, -0.04, 1.15], [1.31, 0.08, 1.15], [1.84, 0.08, 0.67]],
      [[-0.11, -0.08, 0.81], [-0.01, 0, 1.02], [0.53, 0.13, 1.02], [1.28, 0.24, 1.07], [1.8, 0.39, 0.66]],
      [[-0.08, 0.09, 0.6], [0.08, 0.14, 0.58], [0.57, 0.24, 0.74], [1.21, 0.41, 1.06], [1.72, 0.6, 0.65]],
      [[0.05, 0.45, 0.78], [0.3, 0.47, 0.84], [0.63, 0.52, 0.98], [1.12, 0.68, 1.08], [1.49, 0.84, 0.69]]
    ];
    const across = [-1, -0.86, -0.43, -0.34, -0.25, 0.23, 0.32, 0.41, 0.85, 1];
    const rows = curl.map(([y, z, w, groove, cut], i) => across.map((x, j) => {
      if (i >= 11 && i < 11 + thumb.length && j >= 5) return vertex(...thumb[i - 11][j - 5]);
      const inset = Math.abs(x) === 1 ? cut : j === 3 || j === 6 ? groove : 0;
      const lift = x < -0.34 ? 0.17 : x > 0.32 ? 0.06 : 0;
      const rise = Math.max(0, -y) * lift * 0.65;
      const dy = Math.min(0, y), r = Math.hypot(dy, z);
      const arch = Math.abs(x) * groove * 0.48;
      return vertex(w * x, y + rise - inset * dy / r, z - (inset + arch) * z / r);
    }));
    const last = rows.length - 1;
    for (let i = 0; i < last; i++) {
      const a = rows[i], b = rows[i + 1];
      for (let j = 0; j < 9; j++) {
        if (i === 13 && j === 6) continue;
        const crease = i >= 5 && (i < 15 && (j === 2 || j === 3) || i < 11 && (j === 5 || j === 6));
        panel([a[j], a[j + 1], b[j + 1], b[j]], crease ? fold : tone);
      }
    }
    for (let i = 0; i < 9; i++) panel([rows[0][i], rows[last][i], rows[last][i + 1], rows[0][i + 1]]);
    const bed = [rows[13][6], rows[13][7], rows[14][7], rows[14][6]];
    const inset = [[0.2, 0.08], [0.78, 0.08], [0.91, 0.24], [0.91, 0.76],
      [0.78, 0.92], [0.2, 0.92], [0.07, 0.76], [0.07, 0.24]]
      .map(([x, y]) => vertex(0.09 + 0.54 * x - 0.1 * y, -0.56 + 0.13 * x + 0.39 * y, 1.15));
    for (let i = 0; i < 4; i++) {
      panel([bed[i], bed[(i + 1) % 4], inset[i * 2 + 1], inset[i * 2]]);
      panel([bed[i], inset[i * 2], inset[(i * 2 + 7) % 8]]);
    }
    panel(inset, nail);
    const sides = [[0, 1, 21, 20], [20, 21, 19], [1, 2, 22, 21], [21, 22, 18, 19],
      [2, 3, 23, 22], [22, 17, 18], [22, 16, 17], [22, 23, 15, 16], [23, 14, 15],
      [3, 4, 24, 23], [23, 24, 13, 14], [24, 12, 13], [24, 25, 11, 12],
      [4, 5, 25, 24], [5, 6, 25], [6, 7, 8, 9], [6, 9, 10, 25], [25, 10, 11]];
    for (const j of [0, 9]) {
      const rim = rows.map((row) => row[j]);
      const pad = j ? [[1.24, 1.17, 0.07], [1.5, 0.69, 0.15], [1.64, 0.15, 0.13], [1.59, -0.27, 0.12], [1.49, -0.59, -0.14]]
        : [[-1.21, 1.19, 0.04], [-1.39, 0.62, 0.03], [-1.5, 0.08, -0.1], [-1.52, -0.34, -0.19], [-1.53, -0.56, -0.24]];
      for (const point of pad) rim.push(vertex(...point));
      for (const indices of sides) {
        const patch = indices.map((i) => rim[i]);
        panel(j ? patch.reverse() : patch);
      }
    }
    return BL.heroBody.scaled(g, u);
  };
  const gold = "#ef9f24", sun = "#ffda69", bronze = "#9a4918", ink = "#241419";
  const jade = "#108c8a", deep = "#103d49", hide = "#58301d", ivory = "#ffe3ae";
  const wrap = (g, y, width, depth, h) => {
    const band = (t, r) => [y - h * t, width * r, depth * r, width * r * 0.44];
    BL.heroBody.loft(g, [band(0, 0.99), band(0.08, 1.05), band(0.19, 1.02),
      band(0.42, 0.97), band(0.51, 0.95), band(0.77, 0.91), band(0.91, 0.96), band(1, 0.89)],
      [sun, gold, deep, jade, deep, gold, bronze]);
  };
  const fitted = (g, u, x, y, z) => {
    const v = g.verts;
    for (let i = 0; i < v.length; i += 3) {
      v[i] *= x * u;
      v[i + 1] *= y * u;
      v[i + 2] *= z * u;
    }
    return g;
  };
  const arms = (body, skin, u) => {
    const H = BL.heroBody, upper = geometry(), covered = geometry(), lower = geometry(), lean = Math.tan(0.2);
    const cap = (y, width, depth, cut, z) => [y, width, depth, cut, 0, z, null, lean];
    const bicep = [
      [-1.97, 1.94, 1.96, 0.88, 0, -0.39, null, 0.12], [-2.12, 1.94, 1.95, 0.87, 0, -0.41, null, 0.12],
      [-2.31, 1.92, 1.94, 0.86, 0, -0.43, null, 0.12], [-2.46, 1.89, 1.92, 0.86, 0, -0.45, null, 0.12],
      [-2.99, 1.87, 2.07, 0.92, 0, -0.48, [0.74, 0.93], 0.08],
      [-3.59, 1.78, 2.02, 0.88, 0, -0.59, [0.69, 0.94]],
      [-4.19, 1.57, 1.77, 0.77, 0, -0.79], [-4.79, 1.43, 1.52, 0.63, 0, -0.96],
      [-5.37, 1.21, 1.22, 0.53, 0, -1.09], [-5.83, 0.74, 0.79, 0.36, 0, -1.16]];
    const tones = [BL.heroBody.shade(skin, 0.95), deep, jade, deep, skin, skin, skin, BL.heroBody.shade(skin, 0.95), skin];
    H.loft(upper, [cap(0.72, 0.94, 1.12, 0.44, 0.09), cap(0.42, 1.68, 1.86, 0.72, 0.04),
      cap(-0.44, 2.2, 2.32, 0.92, -0.08), cap(-1.29, 2.15, 2.21, 0.96, -0.21), ...bicep],
      [skin, skin, skin, ...tones]);
    const tucked = bicep.map(([y, w, d, cut, x, z, back, tilt]) => {
      const inset = Math.max(0, y + 3.92) * 0.15;
      return [y, w, d - inset, cut, x, z - inset, back, tilt];
    });
    H.loft(covered, [cap(0.22, 1.06, 1.02, 0.51, -0.32), cap(-0.62, 1.57, 1.38, 0.69, -0.38),
      cap(-1.35, 1.85, 1.56, 0.8, -0.57), ...tucked], [skin, skin, ...tones]);
    const mark = (x, t) => [x, -0.44 - 0.85 * t - (2.32 - 0.11 * t) * lean, 2.26 - 0.24 * t];
    for (let i = 0; i < 3; i++) {
      const x = -1.23 + i * 0.55;
      H.poly(upper, [mark(x, 0.06), mark(x + 0.29, 0.09), mark(x + 0.86, 0.96)], ivory, H.FRONT);
    }
    const wristY = 1.52 - body.elbow.length / u;
    H.loft(lower, [[1.09, 0.9, 0.96, 0.42, 0, -0.12], [0.51, 1.44, 1.49, 0.62, 0, -0.13],
      [-0.11, 1.61, 1.66, 0.71, 0, -0.08], [-0.89, 1.74, 1.78, 0.81, 0, 0.03],
      [-1.53, 1.69, 1.78, 0.77, 0, 0.05], [-2.32, 1.55, 1.61, 0.69], [wristY, 1.24, 1.29, 0.45]], skin);
    wrap(lower, -2.22, 1.72, 1.81, 2.24);
    for (const side of [-1, 1]) {
      const inlay = (y, z) => [side * (1.74 + 0.15 * (y + 2.69)), y, z];
      const diamond = (r) => [inlay(-3.29 + r, 0), inlay(-3.29, r), inlay(-3.29 - r, 0), inlay(-3.29, -r)];
      H.slab(lower, diamond(0.68), [side, 0, 0], 0.1, 0.86, gold, bronze);
      H.poly(lower, diamond(0.36).map(([x, y, z]) => [x + 0.13 * side, y, z]), jade, [side, 0, 0]);
    }
    body.elbow.deltoid = 0.44 * u;
    body.elbow.relaxed = 0.44;
    body.arm = fitted(upper, u, 0.88, 1, 0.89);
    body.armL = fitted(covered, u, 0.88, 1, 0.89);
    body.forearm = body.forearmL = fitted(lower, u, 0.78, 1, 0.8);
    body.handL = hand(1, skin, u);
    body.handR = hand(-1, skin, u);
  };
  const mantle = (g) => {
    const H = BL.heroBody, cx = 5.12;
    H.loft(g, [[6.84, 2.72, 2.51, 1.45, cx], [8.43, 2.72, 2.57, 1.46, cx],
      [9.37, 1.78, 1.63, 0.99, cx - 0.14], [9.73, 1.04, 0.9, 0.49, cx - 0.33]], [hide, "#915132", "#e7b46f"]);
    for (let layer = 0; layer < 2; layer++) {
      const count = layer ? 13 : 16, r = layer ? 1.56 : 2.47;
      for (let i = 0; i < count; i++) {
        const a = (i + 0.45 * layer) * 2 * Math.PI / count, x = Math.sin(a), z = Math.cos(a);
        const p = (d, y, w) => [cx + d * x + w * z, y, d * z - w * x];
        const y = layer ? 9.59 : 8.66, reach = layer ? 3.12 : 3.28, l = 2.21 + (i * 7 % 5) * 0.18;
        const peak = p(reach, y - 1.04, 0), tip = p(reach - 0.1 + 0.29 * x, y - l, 0.35);
        const root = p(r, y, 0), c = (layer ? [ivory, "#f0c57f", "#e7b46f"] : ["#8c4828", "#bc733e", "#a6562a"])[i % 3];
        for (const s of [-1, 1]) {
          const edge = p(reach - 0.46, y - 0.89, s * 0.81);
          H.poly(g, [root, p(r, y - 0.22, s * 0.64), edge, peak], c, [x, 1, z]);
          H.poly(g, [peak, edge, tip], s === 1 ? c : H.shade(c, 0.77), [x, 0, z]);
        }
      }
    }
  };
  const sash = (g) => {
    const path = [[-2.24, 1.86, 2.05, 2.05], [-1.52, 2.85, 2.32, 2.32], [-0.38, 4.08, 2.51, 2.52],
      [0.62, 5.16, 2.69, 2.75], [1.11, 5.69, 2.99, 2.87], [1.48, 6.08, 3.08, 3], [2.26, 6.91, 3.12, 3.06],
      [2.97, 7.69, 3.13, 3.13, 0.16], [3.49, 8.53, 2.88, 2.88, 0.22], [3.76, 9.27, 2.07, 2.07, 0.18],
      [3.86, 9.74, 1.04, 1.04, 0.08]];
    const half = (way) => path.map(([x, y, front, back, slope = 0]) => [x, y, way > 0 ? front : -back, slope * way]);
    const route = [...half(1), [3.88, 9.89, 0, 0], ...half(-1).reverse()];
    const section = [[-1, -0.17], [-1, -0.045], [-0.8, 0], [0.8, 0], [1, -0.045], [1, -0.17]];
    const rows = route.map(([x, y, z, slope], i) => {
      const a = route[i - 1] || route[i], b = route[i + 1] || route[i];
      const dy = b[1] - a[1], dz = b[2] - a[2], length = Math.hypot(dy, dz);
      const width = y < 7 ? 0.78 : y < 8 ? 0.7 : 0.61;
      return section.map(([w, d]) => pushVert(g, x + w * width, y - d * dz / length, z + slope * w + d * dy / length));
    });
    const colors = [ink, "#bd7137", hide, "#bd7137", ink, ink].map((c) => hexToRgb(c));
    for (let i = 1; i < rows.length; i++) for (let j = 0; j < section.length; j++) {
      const a = rows[i - 1], b = rows[i], k = (j + 1) % section.length;
      face(g, [a[j], a[k], b[k], b[j]], colors[j]);
    }
  };
  const trunk = (g, skin) => {
    const color = hexToRgb(skin);
    const backProfile = [
      [-0.28, 3.38, 1.98, 0.86, 1.98, [0.31, -0.28, 1.98], [1.24, -0.28, 1.98], [2.52, -0.28, 1.98]],
      [1.48, 3.24, 2.05, 0.85, 2.05, [0.27, 1.48, 2.05], [0.89, 1.48, 2.05], [2.39, 1.48, 2.05]],
      [2.64, 3.07, 1.93, 0.84, 1.91, [0.24, 2.45, 2.07], [0.79, 2.69, 2.22], [2.19, 2.83, 1.96]],
      [3.85, 3.37, 2.01, 0.98, 1.98, [0.23, 3.64, 2.22], [0.76, 3.8, 2.37], [2.31, 4.16, 2.11]],
      [5.12, 4.18, 2.26, 1.14, 2.19, [0.29, 4.81, 2.45], [0.99, 5.05, 2.58], [2.94, 5.33, 2.45]],
      [6.37, 4.93, 2.45, 1.39, 2.33, [0.38, 5.87, 2.59], [1.35, 6.02, 2.83], [3.29, 6.47, 2.87]],
      [7.55, 5.08, 2.36, 1.34, 2.41, [0.37, 7.21, 2.68], [1.42, 7.5, 2.78], [3.41, 7.42, 2.75]],
      [8.56, 5.19, 2.04, 1.28, 2.13, [0.42, 8.46, 2.3], [1.43, 8.52, 2.37], [3.58, 8.31, 2.16]],
      [9.13, 3.26, 1.79, 0.92, 1.87, [0.36, 9.14, 1.95], [1.34, 9.09, 1.94], [2.43, 9.03, 1.69]],
      [9.82, 1.85, 1.57, 0.71, 1.57, [0.23, 9.82, 1.57], [0.73, 9.82, 1.57], [1.14, 9.82, 1.57]]
    ];
    const frontProfile = [
      [0, -0.28, 1.98, [0.28, -0.28, 1.98], [1.47, -0.28, 1.98], [2.52, -0.28, 1.98]],
      [1, 1.48, 2.05, [0.26, 1.48, 2.05], [1.47, 1.48, 2.05], [2.39, 1.48, 2.05]],
      [2, 2.36, 2.02, [0.25, 2.39, 2.06], [1.62, 2.43, 2.03], [2.28, 2.64, 1.91]],
      [2, 2.69, 2.05, [0.22, 2.55, 2.17], [1.53, 2.59, 2.13], [2.35, 2.84, 1.96]],
      [2, 3.22, 2.1, [0.24, 3.28, 2.23], [1.79, 3.28, 2.18], [2.47, 3.46, 1.98]],
      [3, 3.42, 2.13, [0.28, 3.42, 2.17], [1.74, 3.42, 2.12], [2.5, 3.62, 1.99]],
      [3, 3.65, 2.15, [0.25, 3.55, 2.28], [1.78, 3.58, 2.22], [2.55, 3.82, 2.03]],
      [3, 4.27, 2.21, [0.26, 4.29, 2.36], [2.04, 4.27, 2.3], [2.83, 4.52, 2.11]],
      [3, 4.44, 2.25, [0.3, 4.44, 2.31], [2.01, 4.43, 2.24], [2.88, 4.63, 2.12]],
      [4, 4.66, 2.26, [0.27, 4.59, 2.43], [1.99, 4.59, 2.35], [2.94, 4.82, 2.16]],
      [4, 5.27, 2.36, [0.29, 5.32, 2.53], [2.23, 5.25, 2.44], [3.15, 5.23, 2.19]],
      [4, 5.6, 2.43, [0.32, 5.46, 2.47], [2.57, 5.42, 2.37], [3.52, 5.62, 2.25]],
      [5, 5.98, 2.66, [0.37, 5.69, 2.88], [2.76, 5.68, 2.78], [3.97, 6.06, 2.34]],
      [5, 6.57, 2.72, [0.27, 6.47, 3.03], [3.14, 6.36, 2.91], [4.21, 6.64, 2.29]],
      [6, 7.44, 2.58, [0.35, 7.47, 2.91], [3.39, 7.64, 2.73], [4.36, 7.63, 2.07]],
      [7, 8.18, 2.26, [0.55, 8.11, 2.41], [3.21, 8.29, 2.22], [4.17, 8.37, 1.81]],
      [8, 9.13, 1.79, [0.46, 9.13, 1.81], [1.76, 9.08, 1.77], [2.46, 9.05, 1.49]],
      [9, 9.82, 1.57, [0.26, 9.82, 1.57], [0.77, 9.82, 1.57], [1.14, 9.82, 1.57]]
    ];
    for (const side of [-1, 1]) {
      const vertex = (x, y, z) => pushVert(g, side * x, y, z);
      const rear = (x, y, depth) => vertex(x, y, -depth);
      const panel = (indices) => face(g, side > 0 ? indices : indices.reverse(), color);
      const back = backProfile.map(([y, w, d, cut, spine, inner, ridge, outer]) => [
        rear(0, y, spine), rear(...inner), rear(...ridge), rear(...outer), rear(w, y, d - cut), vertex(w, y, d - cut)
      ]);
      const chest = frontProfile.map(([flank, y, depth, inner, ridge, outer]) => [
        back[flank][5], vertex(...outer), vertex(...ridge), vertex(...inner), vertex(0, y, depth)
      ]);
      for (const surface of [back, chest]) {
        for (let i = 1; i < surface.length; i++) {
          const a = surface[i - 1], b = surface[i];
          for (let j = 1; j < a.length; j++) {
            if (a[j - 1] === b[j - 1]) panel([a[j - 1], b[j], a[j]]);
            else panel([a[j - 1], b[j - 1], b[j], a[j]]);
          }
        }
      }
      panel([...chest[0], ...back[0].slice(0, 5)]);
      panel([...chest[chest.length - 1], ...back[back.length - 1].slice(0, 5)].reverse());
    }
  };
  const torso = (skin, u, slim, buckle) => {
    const H = BL.heroBody, g = geometry(), F = H.FRONT;
    trunk(g, slim ? deep : skin);
    if (!slim) for (const side of [-1, 1]) {
      const p = (x, y, z) => [x * side, y, z];
      H.poly(g, H.rect(-0.18, 0.18, -0.12, 0.12, 0, 0.045).map(([x, y]) =>
        p(2.17 + x, 6.17 + y, 2.927 - 0.04 * x + 0.19 * y)), H.shade(skin, 0.72), F);
    }
    sash(g);
    mantle(g);
    const waist = g.verts.length;
    for (let i = 0; i < waist; i += 3) {
      const t = Math.max(0, Math.min(1, (g.verts[i + 1] - 3.9) / 2.6));
      g.verts[i] *= 1 - 0.085 * t;
      g.verts[i + 2] *= 1 - 0.1 * t;
    }
    g.fringe = g.faces.length;
    H.fur(g, [0.82, 3.71, 2.3, 0.86], [[3.22, "#67331f", "#48221a", 0.14], [2.56, "#ce8746", "#96562f", 0.28]], 1.39, 4);
    g.belt = g.faces.length;
    H.loft(g, [[0.52, 3.75, 2.43, 0.77], [0.73, 3.76, 2.44, 0.77], [1.7, 3.49, 2.38, 0.78],
      [1.89, 3.42, 2.34, 0.79]], [bronze, ink, gold]);
    for (const side of [-1, 1]) {
      for (const x of [1.78, 2.54]) H.poly(g, H.rect(x * side - 0.13, x * side + 0.13, 1.09, 1.38, 2.45, 0.06), gold, F);
    }
    g.flap = g.faces.length;
    for (const side of [-1, 1]) {
      const row = (x, y, z) => [side * x, y < 0 ? 1.07 * y : y, z];
      const cloth = [row(0, 0.68, 2.64), row(1.59, 0.68, 2.61), row(1.22, -1.81, 2.7), row(0, -3.16, 2.91)];
      H.both(g, side > 0 ? cloth.reverse() : cloth, side > 0 ? deep : "#16535a", ink);
      for (const y of [-1.29, -1.76]) H.poly(g, [row(0, y - 1.03, 2.97), row(1.18, y + 0.18, 2.76), row(1.17, y + 0.42, 2.76), row(0, y - 0.75, 2.97)], y < -1.4 ? gold : jade, F);
    }
    g.buckle = g.faces.length;
    if (buckle) buckle(g);
    for (let i = waist + 1; i < g.verts.length; i += 3) g.verts[i] += 0.24;
    return fitted(g, u, 0.95, 0.95, 0.96);
  };
  const leg = (side, skin, u) => {
    const H = BL.heroBody, g = geometry();
    H.loft(g, [[0.45, 1.83, 1.91, 0.66], [-0.89, 1.95, 2.04, 0.69],
      [-1.77, 1.88, 1.94, 0.63, 0.06 * side, 0.13, [0.76, 0.63]], [-2.47, 1.66, 1.69, 0.65, -0.06 * side, 0.22, [0.81, 0.61]],
      [-2.82, 1.43, 1.5, 0.62, 0, 0.24, [0.72, 0.61]], [-3.03, 1.36, 1.54, 0.73, 0, 0.36],
      [-3.4, 1.34, 1.51, 0.75, 0, 0.33], [-3.68, 1.27, 1.34, 0.64, 0, 0.16],
      [-3.86, 1.39, 1.41, 0.64, 0, 0.04], [-4.33, 1.54, 1.57, 0.64, -0.05 * side, -0.11],
      [-4.77, 1.47, 1.52, 0.6, -0.05 * side, -0.14], [-5.34, 1.16, 1.29, 0.5, 0, -0.16],
      [-6.34, 1.02, 1.09, 0.4, 0, -0.14]], skin);
    wrap(g, -5.03, 1.43, 1.64, 1.1);
    g.foot = g.faces.length;
    H.loft(g, [[-7, 1.44, 1.97, 0.38, 0, 0.36, [0.64, 1.35]],
      [-6.5, 1.49, 2.02, 0.46, 0, 0.36, [0.65, 1.38]], [-6.23, 1.34, 1.76, 0.52, 0, 0.23],
      [-5.76, 1, 1.16, 0.45, 0, -0.14]], skin);
    g.toes = g.faces.length;
    for (const [x, width, end, rise] of [[-0.99, 0.48, 3.36, 0.77], [-0.14, 0.36, 3.28, 0.67], [0.55, 0.32, 3.05, 0.61], [1.16, 0.28, 2.72, 0.53]]) {
      const z = (1.65 + end) / 2, depth = end - z;
      H.loft(g, [[-6.98, width, depth - 0.06, 0.14, side * x, z], [-6.77, width, depth, 0.16, side * x, z],
        [-7 + rise, width * 0.78, depth - 0.12, 0.13, side * x, z - 0.05]], skin);
    }
    return fitted(g, u, 0.9, 1, 0.93);
  };
  // Map the authored rings around the knee once per model, keeping the
  // ankle, wraps and toes together. The crew still turns the hip a quarter turn for either seat.
  const seatedLeg = (stand, side, u, hip) => {
    // Distance from hip, height and reach of the centre, then the up and forward components of
    // the ring's front axis. Compress the inside of the bend so the calf clears the thigh.
    const chair = [
      [0, 0.16, 0, 0.8, 0], [1.8, 0.22, 2.16, 0.88, 0],
      [2.47, 0.02, 3.37, 0.94, 0.17], [2.82, -0.19, 4.05, 0.9, 0.48],
      [3.03, -0.52, 4.37, 0.73, 0.7], [3.4, -1.24, 4.67, 0.32, 0.91],
      [3.68, -1.72, 4.78, 0.12, 0.98], [4.33, -3.02, 4.94, 0.04, 1],
      [4.77, -3.93, 5.02, 0, 1], [5.03, -4.56, 5.05, 0, 1]
    ];
    const high = side > 0;
    const ground = [
      [0, 0.16, 0, 0.8, 0], [1.77, high ? 0.97 : 0.41, 1.73, 0.99, -0.29],
      [2.82, high ? 1.61 : 0.77, 2.7, 1.05, -0.18], [3.4, high ? 1.77 : 0.88, 3.25, 0.99, 0.08],
      [3.86, high ? 1.65 : 0.85, 3.71, 0.96, 0.27], [4.33, high ? 1.52 : 0.81, 4.19, 0.94, 0.34],
      high ? [5.03, 1.09, 5.03, 0.8, 0.6] : [5.03, 0.83, 5.25, 0.93, 0.368]
    ];
    const bend = (rows, yaw) => {
      const v = stand.verts.slice(), s = side * Math.sin(yaw), c = Math.cos(yaw);
      const ankle = rows[rows.length - 1], { lerp } = BL.math;
      for (let i = 0; i < v.length; i += 3) {
        const d = -v[i + 1] / u, z = v[i + 2] / u;
        let j = 1;
        while (j < rows.length && d > rows[j][0]) j++;
        let y, reach;
        if (j < rows.length) {
          const a = rows[j - 1], b = rows[j], t = (d - a[0]) / (b[0] - a[0]);
          y = lerp(a[1], b[1], t) + z * lerp(a[3], b[3], t);
          reach = lerp(a[2], b[2], t) + z * lerp(a[4], b[4], t);
        } else {
          y = ankle[1] - (d - ankle[0]) * ankle[4] + z * ankle[3];
          reach = ankle[2] + (d - ankle[0]) * ankle[3] + z * ankle[4];
        }
        reach += rows === ground ? Math.min(1, Math.max(0, d / 5)) : 0.48 * Math.min(1, Math.max(0, d / 3.4));
        // Widen from the inner thigh so the cloth still fits. Taper back to the original knee.
        const thigh = 0.15 * Math.max(0, 1 - Math.abs(d - 1.7) / 1.7);
        const open = rows === ground ? 0.26 * Math.max(0, 1 - Math.abs(d - 3.25) / 2) : 0;
        const x = (v[i] * (1 + thigh) + side * hip * thigh) / u + side * open;
        v[i] = (x * c + reach * s) * u;
        v[i + 1] = (x * s - reach * c) * u;
        // The ground seat puts the hip 0.08 of the body's height above the grass.
        v[i + 2] = (rows === ground ? Math.max(-16 * 0.08, y) : y) * u;
      }
      return { ...stand, verts: v };
    };
    return { stand, seated: bend(chair, 0.105), ground: bend(ground, 0.012) };
  };
  // Split the authored rings and cloth at build time. Each copy gets its own pivots over shared meshes.
  // Add one unit between the hip and ankle. Keep the foot, knee seam and ankle wrap rigid.
  const thighExtra = 0.48, extra = 1;
  const stride = (k, body) => {
    const { parts, u } = k, { addChild, createNode } = BL.scene;
    const piece = (source, dest, f) => {
      const v = source.verts;
      face(dest, f.i.map(i => pushVert(dest, v[3 * i], v[3 * i + 1], v[3 * i + 2])), f.color, f);
    };
    const pivot = (parent, key, geo, y, z) => {
      const node = parts[key] = createNode({ geometry: geo, position: { x: 0, y: y * u, z: z * u } });
      addChild(parent, node);
      return node;
    };
    for (const side of [-1, 1]) {
      const key = side < 0 ? "R" : "L", leg = parts["leg" + key], whole = side < 0 ? body.leg : body.legL;
      const thigh = geometry(), calf = geometry(), foot = geometry(), toes = geometry(), knee = 3.4 + thighExtra, ankle = 5.98 + extra;
      leg.skins = seatedLeg(whole, side, u, body.legX);
      const v = whole.verts;
      for (let i = 1; i < v.length; i += 3) {
        const d = -v[i] / u;
        const thigh = Math.min(1, Math.max(0, (d - 0.45) / 2.37));
        const shin = Math.min(1, Math.max(0, (d - 3.86) / 1.17));
        v[i] -= u * (thighExtra * thigh + (extra - thighExtra) * shin);
      }
      const ball = 2.1669;
      for (const [index, f] of whole.faces.entries()) {
        const below = f.i.every(i => whole.verts[i * 3 + 1] <= -knee * u + 1e-6);
        piece(whole, index >= whole.toes ? toes : index >= whole.foot ? foot : below ? calf : thigh, f);
      }
      // Bevel the underside of the toe roots so they tuck under the ball at push-off.
      for (let i = 0; i < toes.verts.length; i += 3) {
        if (toes.verts[i + 1] < -(6.9 + extra) * u && toes.verts[i + 2] < ball * u) {
          toes.verts[i + 2] += (ball * u - toes.verts[i + 2]) * 0.72;
        }
      }
      // The front of the knee opens like a fan. All three strips share one mesh and
      // the exact cut edge of both limbs, so neither piece can poke through the other.
      const rim = [], band = geometry();
      for (const part of [thigh, calf]) {
        const v = part.verts;
        for (let i = 0; i < v.length; i += 3) {
          const above = v[i + 1] / u + knee;
          if (Math.abs(above) < 1e-5) {
            if (v[i + 2] > 0) v[i + 2] *= 0.91;
            if (part === thigh && v[i + 2] > 0 && !rim.some(p => p.x === v[i])) {
              rim.push({ x: v[i], z: v[i + 2] });
            }
          } else if (above > -0.9 && above < 0.9 && v[i + 2] > 1.3 * u) {
            // Blend the leading edges into the same slope on both sides of the cut.
            v[i + 2] = (1.56 + 0.23 * above) * u;
          }
        }
      }
      rim.sort((a, b) => a.x - b.x);
      const tone = whole.faces[0].color;
      for (const p of rim) {
        pushVert(band, p.x, p.z, p.z);
        pushVert(band, p.x, -p.z, p.z);
      }
      for (let i = 2; i < rim.length * 2; i += 2) face(band, [i - 2, i - 1, i + 1, i], tone);
      const last = rim.length * 2 - 2;
      face(band, [0, pushVert(band, rim[0].x, 0, 0), 1], tone);
      face(band, [last, last + 1, pushVert(band, rim[rim.length - 1].x, 0, 0)], tone);
      const strips = parts["knee" + key] = [];
      for (let i = 0; i < 3; i++) {
        const strip = createNode({ position: { x: 0, y: -knee * u, z: 0 }, visible: false, skins: { band } });
        addChild(leg, strip);
        strips.push(strip);
      }
      leg.skins.thigh = thigh;
      const shin = pivot(leg, "shin" + key, null, -knee, 0);
      shin.skins = { calf: BL.models.moved(calf, 0, knee * u, 0) };
      shin.visible = false;
      const sole = pivot(shin, "foot" + key, BL.models.moved(foot, 0, ankle * u, 0), knee - ankle, 0);
      pivot(sole, "toes" + key, BL.models.moved(toes, 0, (7 + extra) * u, -ball * u), ankle - (7 + extra), ball);
    }
    // The buckle stays fixed. The trim and the two halves of the long panel share a single hinge.
    const g = body.torso, solid = geometry(), front = geometry(), back = geometry(), left = geometry(), right = geometry();
    const sides = geometry(), fringe = [[], []];
    for (const [i, f] of g.faces.entries()) {
      let dest = solid;
      if (i >= g.flap && i < g.buckle) dest = front;
      if (i >= g.fringe && i < g.belt) {
        let x = 0, z = 0;
        for (const ix of f.i) { x += g.verts[3 * ix]; z += g.verts[3 * ix + 2]; }
        x /= f.i.length * u;
        z /= f.i.length * u;
        if (z < -1.4) dest = back;
        else {
          dest = z > 1.4 ? (x > 0 ? left : right) : sides;
          // fur emits the outer and inner face of each point together, undercoat first.
          if ((i - g.fringe) % 2 === 0) {
            const angle = Math.atan2(Math.abs(x), z);
            fringe[x > 0 ? 1 : 0].push({ f, angle });
          }
        }
      }
      piece(g, dest, f);
    }
    // The side pieces hang still during a stride. When seated they turn with the front
    // fringe, leaving just the belt and trunk on the torso.
    parts.torso.skins = { rest: g, moving: BL.models.merge(solid, sides), seated: solid };
    const seam = 0.51, lapZ = 2.35;
    const wrapThigh = (side, ground) => {
      const mesh = geometry(), width = body.legX / 1.79, high = side > 0;
      const pieces = fringe[high ? 1 : 0], count = pieces.length / 2;
      // From centre front to the back of the hip. Each seam runs over the top of
      // the thigh, around its bevel, then down the side. Both layers follow it.
      const y = ground ? (high ? 3.65 : 2.78) : 1.94;
      const crest = ground ? 3.23 : 3.61, edge = ground ? 3.88 : 4.28;
      const waist = [[0, y - 0.37, 1.8], [1.68, y - 0.12, 1.8], [3, 1.63, 0.86],
        [3.42, 1.44, 0.44], [3.58, 1.14, -0.5], [3.58, 1.14, -1.56]];
      const bend = [[0.42, y - 0.19, 2.48], [1.8, y + 0.04, 2.48], [crest, y + 0.03, 2.35],
        [ground ? 4.15 : 4.37, y - 0.51, 2.22], [4.03, 1.28, 0.82], [3.74, 0.51, -1.56]];
      const hem = [[0.79, y - 0.1, 3.61], [1.99, y, 3.61], [crest, y - 0.05, 3.56],
        [edge, y - 0.93, 3.15], [4.17, 0.25, 1.17], [3.78, -0.56, -1.56]];
      for (let layer = 0; layer < 2; layer++) {
        const row = pieces.slice(layer * count, (layer + 1) * count);
        row.sort((a, b) => a.angle - b.angle);
        const lift = layer * 0.08;
        const at = (line, i) => {
          const [x, h, z] = line[i];
          return [x + (i >= 3 ? lift : 0), h + (i <= 2 ? lift : 0), z];
        };
        for (let i = 0; i < count; i++) {
          const { f } = row[i], color = f.color;
          const a = at(hem, i), b = at(hem, i + 1), c = at(bend, i), d = at(bend, i + 1);
          const length = (1.2 - g.verts[3 * f.i[2] + 1] / u) * 0.33 - layer * 0.28;
          const tip = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
          tip[1] -= length * (i === 0 ? 0.23 : i < 3 ? 0.33 : 1);
          if (i < 3) {
            tip[2] += length;
            if (i === 2) tip[0] -= ground ? 0.32 : 0.14;
          } else tip[0] += i === 3 ? 0.17 : 0.05;
          BL.heroBody.both(mesh, [at(waist, i), c, d, at(waist, i + 1)], color);
          BL.heroBody.both(mesh, [c, a, b, d], color);
          BL.heroBody.both(mesh, [a, tip, b], color);
        }
      }
      return BL.models.moved(fitted(mesh, 1, side * width, u, u), 0, -seam * u, -lapZ * u);
    };
    // Two shallow bends roll the panel down between the thighs. Cut its stripes on
    // the same lines as the cloth, once for both sitting poses.
    const lapSkins = (geo) => {
      const v = geo.verts.slice(), fold = [], { lerp } = BL.math;
      for (let i = 0; i < v.length; i += 3) {
        v[i + 1] = 0.67 - seam - v[i + 1] / u;
        fold.push(v[i + 1] - 1.2 * Math.abs(v[i] / u));
      }
      const start = 0.55, end = 1.55;
      let faces = geo.faces;
      for (const line of [start, end]) {
        const cut = geometry();
        for (const f of faces) {
          const top = [], down = [];
          let a = f.i[f.i.length - 1];
          for (const b of f.i) {
            if ((fold[a] - line) * (fold[b] - line) < 0) {
              const t = (line - fold[a]) / (fold[b] - fold[a]), edge = fold.length;
              for (let j = 0; j < 3; j++) v.push(lerp(v[3 * a + j], v[3 * b + j], t));
              fold.push(line);
              top.push(edge); down.push(edge);
            }
            if (fold[b] <= line) top.push(b);
            if (fold[b] >= line) down.push(b);
            a = b;
          }
          if (top.length >= 3) face(cut, top, f.color, f);
          if (down.length >= 3) face(cut, down, f.color, f);
        }
        faces = cut.faces;
      }
      const lap = (ground) => {
        const verts = v.slice();
        for (let i = 0; i < v.length; i += 3) {
          const x = v[i] / u, drop = v[i + 1], d = fold[i / 3];
          const bend = (Math.max(0, d - start) + Math.max(0, d - end)) * 0.5;
          const height = ground ? 2.7 + Math.min(1.25, Math.abs(x)) * (x > 0 ? 0.87 : 0.24) : 2.06;
          const y = height - drop * (ground ? 0.1 : 0.17) - bend * 0.76;
          verts[i + 1] = (y - seam + 0.12) * u + v[i + 2];
          verts[i + 2] = (drop * 0.94 - 0.05 - bend * 0.48) * u;
        }
        return { ...geo, verts, faces };
      };
      return { moving: geo, seated: lap(false), ground: lap(true) };
    };
    // A common seam under the buckle keeps the two layers in order through the swing.
    const hang = (key, geo, z) => {
      // Flare the outer corners clear of the widest part of a raised thigh.
      if (geo === left || geo === right) {
        for (let i = 0; i < geo.verts.length; i += 3) {
          const x = geo.verts[i];
          geo.verts[i] += Math.sign(x) * Math.max(0, Math.abs(x) - 2.4 * u) * 0.19;
        }
      }
      const node = pivot(parts.torso, key, BL.models.moved(geo, 0, -seam * u, -z * u), seam, z);
      node.surface = true;
      node.visible = false;
      if (geo === front) node.skins = lapSkins(geo);
      if (geo === left || geo === right) {
        const side = geo === left ? 1 : -1;
        node.skins = { moving: geo, seated: wrapThigh(side, false), ground: wrapThigh(side, true) };
      }
    };
    hang("loin", front, lapZ);
    hang("fringeL", left, lapZ);
    hang("fringeR", right, lapZ);
    hang("fringeBack", back, -2.23);
  };

  // A shared elbow and grip keep the hand on its target across builds. Width changes
  // stay on the horizontal axes so the knee, ankle and toe pivots keep their distances.
  const build = (k, { buckle } = {}) => {
    const { u, traits } = k, { skin, slim } = traits, H = BL.heroBody;
    const body = H.dressed({ slim: false }, () => H.build(k, { skin }));
    const shape = H.SHAPES[traits.bodyShape];
    const width = (slim ? 0.81 : 1) * (shape?.w || 1);
    const limb = (slim ? 0.82 : 1) * (shape?.arm || 1);
    const hip = (slim ? 0.91 : 1) * (shape?.leg || shape?.thigh || 1);
    arms(body, skin, u);
    body.armX = 4.75 * width * u;
    body.armScale = slim ? 0.86 : 0.925;
    body.armDrop = 0.42 * u;
    body.fist.palm *= body.armScale;
    body.fist.span *= body.armScale;
    for (let i = 0; i < body.fist.tip.length; i++) body.fist.tip[i] *= body.armScale;
    body.back = 2.19 * u;
    body.legX = 1.79 * hip * u;
    body.torso = torso(skin, u, slim, buckle);
    body.leg = leg(-1, skin, u);
    body.legL = leg(1, skin, u);
    for (const g of [body.arm, body.armL, body.forearm]) fitted(g, 1, limb, 1, limb);
    for (const g of [body.leg, body.legL]) fitted(g, 1, hip, 1, 1);
    fitted(body.torso, 1, width, 1, 1);
    body.frameV2 = true;
    body.legExtra = extra;
    return body;
  };
  const drape = (parts, right, left, back, pose = "moving") => {
    const loose = pose !== "stand";
    const torso = parts.torso.skins;
    // Previously baked frames carry the side fringe on the moving torso in both seats.
    parts.torso.geometry = !loose ? torso.rest : pose === "moving" ? torso.moving : torso.seated || torso.moving;
    parts.fringeR.visible = parts.fringeL.visible = parts.fringeBack.visible = parts.loin.visible = loose;
    if (!loose) return;
    parts.loin.geometry = parts.loin.skins[pose];
    parts.fringeR.geometry = parts.fringeR.skins[pose];
    parts.fringeL.geometry = parts.fringeL.skins[pose];
    parts.fringeR.rotation.x = -right;
    parts.fringeL.rotation.x = -left;
    parts.fringeBack.rotation.x = back;
    parts.loin.rotation.x = -Math.max(right, left);
  };
  const setStrideLift = (leg, lift) => {
    // Keep the pilot's independent lift over steps and ledges.
    leg.position.y += lift - (leg.strideLift || 0);
    leg.strideLift = lift;
  };
  const bendKnee = (knee, shin, bend) => {
    // A chord centred halfway through its arc touches both neighbouring strips exactly.
    const half = bend / (2 * knee.length), height = Math.sin(half), depthScale = Math.cos(half);
    for (let j = 0; j < knee.length; j++) {
      const strip = knee[j];
      strip.visible = true;
      strip.geometry = strip.skins.band;
      strip.rotation.x = (2 * j + 1) * half;
      strip.scale.y = height;
      strip.scale.z = depthScale;
    }
    shin.rotation.x = bend;
  };
  // A long thigh rests across the cushion. Bend the shin as far down as the floor allows and keep the sole
  // level. The foot hangs straight down from a high stool. The seated mesh is the extended thigh alone.
  const chairLeg = (leg, knee, shin, foot, toes, height, ground) => {
    // Pull the knees up by the fire, leaving the heels just in front of the sitter.
    const rise = ground ? Math.min(-shin.position.y * .78, -foot.position.y - height - toes.position.y) : 0;
    const up = Math.asin(Math.max(0, rise) / -shin.position.y);
    const down = Math.max(0, height + toes.position.y + Math.max(0, rise));
    const bend = up + Math.asin(Math.min(1, down / -foot.position.y));
    leg.rotation.x -= up;
    shin.geometry = shin.skins.calf;
    shin.visible = true;
    bendKnee(knee, shin, bend);
    foot.rotation.x = Math.PI / 2 + up - bend;
    toes.rotation.x = 0;
  };
  const poseSeatedLegs = (parts, pose) => {
    const r = parts.legR, l = parts.legL;
    const height = r.seatHeight ?? .55;
    if (r.long) {
      BL.appleLegs.seat(parts, pose === "seated" && height >= .81);
      // Open the knees either side of the view when sitting around the fire.
      r.rotation.y = pose === "ground" ? -.62 : 0;
      l.rotation.y = -r.rotation.y;
    }
    r.geometry = r.skins[pose];
    l.geometry = l.skins[pose];
    setStrideLift(r, 0); setStrideLift(l, 0);
    parts.shinR.visible = parts.shinL.visible = false;
    for (let i = 0; i < parts.kneeR.length; i++) parts.kneeR[i].visible = parts.kneeL[i].visible = false;
    drape(parts, 0, 0, 0, pose);
    r.rotation.x = l.rotation.x = pose === "stand" ? 0 : -Math.PI / 2;
    if (r.long && pose !== "stand") {
      chairLeg(r, parts.kneeR, parts.shinR, parts.footR, parts.toesR, height, pose === "ground");
      chairLeg(l, parts.kneeL, parts.shinL, parts.footL, parts.toesL, height, pose === "ground");
    }
  };
  // In a seated skin local -Y points forward and Z points up. Only the part below the seat top
  // needs to clear its front edge. Use the unextended build so changing length never moves the hips.
  const legFront = (leg, above) => {
    const g = leg.skins.seated, v = g.verts || BL.compactGeometry.storageOf(g).verts;
    let back = Infinity;
    for (let i = 0; i < v.length; i += 3) {
      if (v[i + 2] + leg.position.y < -above - .001) back = Math.min(back, leg.position.z - v[i + 1]);
    }
    return back;
  };
  const seatForward = (cave, front, above) => {
    const p = cave.template.parts;
    return Math.max(0, front + .01 - Math.min(legFront(p.legR, above), legFront(p.legL, above)));
  };
  BL.bodyFrameV2 = { seatForward, build, stride, drape, setStrideLift, bendKnee, poseSeatedLegs, restArm: -0.33 };
})();
