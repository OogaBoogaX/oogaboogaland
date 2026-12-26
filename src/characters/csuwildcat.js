(() => {
  "use strict";
  const BL = window.BL;
  const { box, merge, moved, cached } = BL.models;
  const { createNode, addChild } = BL.scene;
  // OBL helper b 993be0e9537ab419805ae65003777ac0afdd4325b6540b87ef3181885bccb0b2
  const loft = (rings, paint, inner) => {
    const geo = BL.models.geometry(), pts = [], at = [];
    const ring = ([y, hw, hf, hb, c]) => [[hw - c, hf], [hw, hf - c], [hw, -hb + c], [hw - c, -hb], [-hw + c, -hb], [-hw, -hb + c], [-hw, hf - c], [-hw + c, hf]]
      .map(([x, z]) => { pts.push([x, y, z]); return BL.models.pushVert(geo, x, y, z); });
    const quad = (ids, out, c) => {
      const P = ids.map((i) => pts[i]), u = P[1].map((v, k) => v - P[0][k]), w = P[2].map((v, k) => v - P[0][k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const keep = (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0) !== !!inner;
      BL.models.face(geo, keep ? ids : ids.slice().reverse(), BL.math.hexToRgb(c[0]), c[1] || 0);
    };
    const R = rings.map(ring);
    for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, c = paint(r, i);
      if (!c) continue;
      const m = [R[r][i], R[r][j], R[r + 1][j], R[r + 1][i]].map((k) => pts[k]);
      const cx = m.reduce((s, p) => s + p[0], 0) / 4, cz = m.reduce((s, p) => s + p[2], 0) / 4;
      quad([R[r][i], R[r][j], R[r + 1][j], R[r + 1][i]], [cx, 0, cz], c);
    }
    const top = R[R.length - 1], cap = paint(R.length - 1, 0);
    if (cap) quad(top, [0, 1, 0], cap);
    return geo;
  };
  // OBL helper GLYPHS 5eb72b37d2e0c97ddeaa50f3b5633a6d06cc6d7ad15058cfa94c7f9cc5cb4072
  // OBL helper CROWN c1f1853e7bb7862677a9f2fd298a083a9d7ba4b7a775080a8bbc41c5fcc3700c
  // OBL helper snapback a60a93e7fafdbb8b2824962768d11a1f3271e0091ad6cbff2080a0549dc0ffdd
  // OBL helper U f16916c22756a85b83c65bf140eb69f2f1d9987a93b7943747e5bfc9e00ac10c
  // OBL helper pl aeef4d2f16134809413129799cfad6e851c1360ec8c73cc58e048acd9dcfbc5d
  const hair = cached(() => {
    const H = "#2a1f18";
    return merge(
      pl(H, -3.5, 3.5, 1.2, 6.2, -3 - P, -3),
      pl(H, -3.5 - P, 3.5 + P, 6, 6 + P, -3 - P, 3.6),
      ...[-1, 1].flatMap((s) => {
        const x0 = s < 0 ? -3.5 - P : 3.5, x1 = s < 0 ? -3.5 : 3.5 + P;
        return [pl(H, x0, x1, 4, 6.1, -3, 3.4), pl(H, x0, x1, 1.5, 4, -3, 0.2), pl(H, x0, x1, 2.4, 4, 1.6, 2.6)];
      }));
  });
  const cap = cached(() => merge(
    snapback("#f2f2ee", "#e4e4de", "#1f2d4a", "#1f2d4a", "", ""),
    b(0.2, 0.1, 0.012, "#1f2d4a", 0, 0.42, 0.264),
    b(0.14, 0.05, 0.014, "#69be28", 0, 0.42, 0.27)));
  const cards = new Map();
  const idCard = (h) => {
    if (!cards.has(h)) {
      const u = h / 16, s = (w, hh, d, c, x, y, z) => box({ w: w * u, h: hh * u, d: d * u, color: c, offset: { x: x * u, y: y * u, z: z * u } });
      cards.set(h, merge(
        s(0.8, 3, 0.8, "#6b4a2b", 0, 0.5, 0),
        s(5.5, 4, 0.9, "#9a948a", 0, 4.5, 0),
        s(5.9, 4.4, 0.6, "#6f6a62", 0, 4.5, 0),
        s(1.6, 1.8, 0.2, "#c9a27a", -1.6, 4.8, 0.5),
        s(2.2, 0.35, 0.2, "#3a3a3a", 1.1, 5.6, 0.5),
        s(2.2, 0.35, 0.2, "#3a3a3a", 1.1, 4.9, 0.5),
        s(1.4, 0.35, 0.2, "#3a3a3a", 0.7, 4.2, 0.5),
        s(4.4, 0.35, 0.2, "#f7931a", 0, 3.2, 0.5)
      ));
    }
    return cards.get(h);
  };
  const sleeves = (k, color) => {
    const v = BL.models.makeVox(), c = k.color(color);
    v.fill(-1, 3, 0, 1, -1, 3, k.skinJ);
    v.fill(0, 2, 2, 7, 0, 2, k.skinJ);
    v.fill(-1, 3, 8, 10, -1, 3, c);
    const arm = k.vg(v, { x: -1.5 * k.u, y: -11 * k.u, z: -1.5 * k.u });
    k.parts.armR.geometry = k.parts.armL.geometry = arm;
  };
  BL.characters.add({
    handle: "csuwildcat",
    display: "Daniel Buchner",
    joined: 1788116288,
    lastCommit: 1788120245,
    look: { skin: "#e3b08c", hair: "#2a1f18", fur: "#3c3f44", face: "smirk", bald: true },
    voice: {
      poke: "Who is Ooga? Wouldn't you like to know.",
      idle: [
        "Web one. Web two. Web five!",
        "Ooga own Ooga identity.",
        "Ooga anchor name on Bitcoin rock.",
        "Show Ooga your credential.",
        "Web three? Web four? Ooga skip.",
        "Sidetree batch many names. One pebble."
      ]
    },
    dress: {
      torso(k, v) {
        const tee = k.color("#5b5f66");
        v.fill(0, 8, 4, 7, 0, 5, tee);
      },
      gear(k) {
        sleeves(k, "#5b5f66");
        const v = BL.models.makeVox();
        v.fill(0, 3, 2, 4, 0, 3, k.color("#3e5a86"));
        v.fill(0, 3, 0, 1, 0, 5, k.color("#e8e8e4"));
        k.parts.legR.geometry = k.parts.legL.geometry = k.vg(v, { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
      },
      club: (k) => ({ default: idCard(k.h), rest: { x: 0.3, z: 0 }, carry: { x: 0.95, z: 0 } }),
      hatNodes(k) {
        addChild(k.parts.head, createNode({ scale: { x: k.h, y: k.h, z: k.h }, geometry: cap() }));
      },
      headgear(k) {
        addChild(k.parts.head, createNode({ scale: { x: k.h, y: k.h, z: k.h }, geometry: hair() }));
      }
    }
  });
})();
