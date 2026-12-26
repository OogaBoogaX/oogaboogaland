(() => {
  "use strict";
  const BL = window.BL;
  const { box, lathe, tube, torus, merge, moved, turnedX, turnedY, turnedZ, cached } = BL.models;
  const { createNode, addChild } = BL.scene;
  // OBL helper b 993be0e9537ab419805ae65003777ac0afdd4325b6540b87ef3181885bccb0b2
  // OBL helper onHead 9d70539937efd99696b9f92e68a663d185c2656be4ec5f16f3ebc5c1c977b459
  // OBL helper byH 047a19abb1a7622d50032e865d8c79b454bacdc4d426f2c111f763d46f4bfe2e
  // OBL helper arms cb1a616b055c404513ac1e3ae2f27040f3d7db2fcdf816ab35e664f51cd011fd
  // OBL helper legs 190d4e156765bdfb0184a56b887a69186d522f71a2022f0b4ef0b83d6d036373
  // OBL helper U f16916c22756a85b83c65bf140eb69f2f1d9987a93b7943747e5bfc9e00ac10c
  const plate = (color, x0, x1, y0, y1, z0, z1) => box({ w: (x1 - x0) * U, h: (y1 - y0) * U, d: (z1 - z0) * U, color, offset: { x: (x0 + x1) / 2 * U, y: (y0 + y1) / 2 * U, z: (z0 + z1) / 2 * U } });
  const BEARD = () => {
    const dark = "#3b2f28", mid = "#4d3e34";
    return [
      plate(dark, -2.5, 2.5, -0.6, 2.75, 4, 4 + 1.5 * P),
      plate(dark, -2.5, 2.5, -0.6 - P, -0.6, 2.2, 4 + P),
      plate(dark, -2.5 - P, -2.5, -0.6, 2.6, 2.5, 4), plate(dark, 2.5, 2.5 + P, -0.6, 2.6, 2.5, 4),
      plate(mid, -3.5, -2.5, -0.3, 3.2, 3, 3 + P), plate(mid, 2.5, 3.5, -0.3, 3.2, 3, 3 + P),
      plate(mid, -3.5 - P, -3.5, -0.3, 3, -0.5, 3), plate(mid, 3.5, 3.5 + P, -0.3, 3, -0.5, 3),
      plate(mid, -3.5, 3.5, -0.3 - P, -0.3, -0.5, 3)
    ];
  };
  const glasses = cached(() => {
    const F = "#26282d", Z = 0.272, rim = (x) => merge(b(0.165, 0.028, 0.022, F, x, 0.27, Z), b(0.165, 0.012, 0.018, F, x, 0.145, Z),
      b(0.014, 0.13, 0.018, F, x - 0.076, 0.205, Z), b(0.014, 0.13, 0.018, F, x + 0.076, 0.205, Z));
    return merge(rim(-0.135), rim(0.135),
      b(0.016, 0.03, 0.03, F, -0.052, 0.255, 0.3), b(0.016, 0.03, 0.03, F, 0.052, 0.255, 0.3), b(0.12, 0.014, 0.05, F, 0, 0.274, 0.295),
      ...[-1, 1].flatMap((s) => [b(0.03, 0.028, 0.022, F, s * 0.222, 0.27, Z), b(0.014, 0.02, 0.29, F, s * 0.231, 0.27, Z - 0.145)]),
      ...BEARD());
  });
  // OBL helper loft 9c1d4bf107dff2d442673676ea8cb46cf4a2d683e8fa37bfcb83ea891111f3d0
  // OBL helper GLYPHS 5eb72b37d2e0c97ddeaa50f3b5633a6d06cc6d7ad15058cfa94c7f9cc5cb4072
  // OBL helper CROWN c1f1853e7bb7862677a9f2fd298a083a9d7ba4b7a775080a8bbc41c5fcc3700c
  // OBL helper snapback a60a93e7fafdbb8b2824962768d11a1f3271e0091ad6cbff2080a0549dc0ffdd
  const cap = cached(() => snapback("#d8262c", "#c22127", "#2f6b3a", "#b41d22", "BIG BITCOIN", "#f4f2ec"));
  const blade = (pts, t, color) => {
    const geo = BL.models.geometry(), rgb = BL.math.hexToRgb(color);
    const f = pts.map(([x, y]) => BL.models.pushVert(geo, x, y, t / 2)), k = pts.map(([x, y]) => BL.models.pushVert(geo, x, y, -t / 2));
    BL.models.face(geo, f, rgb);
    BL.models.face(geo, k.slice().reverse(), rgb);
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; BL.models.face(geo, [k[i], k[j], f[j], f[i]], rgb); }
    return geo;
  };
  const anchor = byH((u) => {
    const IRON = "#3d4147", DARK = "#2b2e33", RUST = "#7a4a2c", R = 3.6 * u, CY = 9.4 * u;
    const arc = (s) => tube({ rings: 14, segments: 8,
      path: (t) => { const a = Math.PI / 2 - t * 1.75; return { x: s * Math.cos(a) * R, y: CY + Math.sin(a) * R, z: 0 }; },
      radius: (t) => (0.62 - 0.22 * t) * u, colorFn: (t) => (t > 0.55 && t < 0.62 ? RUST : IRON) });
    const tipA = Math.PI / 2 - 1.75, tx = Math.cos(tipA) * R, ty = CY + Math.sin(tipA) * R;
    const fluke = (s) => moved(turnedZ(blade([[0, 2.2 * u], [1.25 * u, -0.2 * u], [0.45 * u, -0.9 * u], [0, -0.4 * u], [-0.45 * u, -0.9 * u], [-1.25 * u, -0.2 * u]], 0.45 * u, DARK), s * (Math.PI - (tipA - Math.PI / 2)) * -1 + (s > 0 ? 0 : 0)), s * tx, ty, 0);
    return merge(
      moved(turnedX(torus(1.35 * u, 0.32 * u, IRON, 0, 16, 8), Math.PI / 2), 0, -1.6 * u, 0),
      lathe({ profile: [[0, -0.3 * u], [0.5 * u, -0.3 * u], [0.55 * u, 0.4 * u], [0, 0.4 * u]], segments: 8, color: DARK }),
      lathe({ profile: [[0.52 * u, 0.4 * u], [0.6 * u, 8 * u], [0.78 * u, 12.4 * u], [0, 13.3 * u]], segments: 8, color: IRON }),
      lathe({ profile: [[0.62 * u, 4.2 * u], [0.66 * u, 4.6 * u], [0.62 * u, 5 * u]], segments: 8, color: RUST }),
      moved(turnedX(lathe({ profile: [[0.3 * u, -1.15 * u], [0.4 * u, 0], [0.3 * u, 1.15 * u]], segments: 8, color: DARK }), Math.PI / 2), 0, 1.5 * u, 0),
      b(0.5 * u, 0.5 * u, 0.5 * u, DARK, 0, 1.5 * u, 1.2 * u), b(0.5 * u, 0.5 * u, 0.5 * u, DARK, 0, 1.5 * u, -1.2 * u),
      arc(1), arc(-1),
      blade([[-0.8 * u, 12.5 * u], [0.8 * u, 12.5 * u], [0.5 * u, 13.4 * u], [-0.5 * u, 13.4 * u]], 1.3 * u, DARK),
      fluke(1), fluke(-1));
  });
  // OBL helper belt 3e1fb9007d4af84bfeb5debdf5817909c3c83515f2146435a05189d871c3cec8
  const DRESS = {
    torso(k, v) {
      v.fill(0, 8, 1, 7, 0, 5, k.color("#22325a"));
      v.fill(3, 5, 5, 7, 5, 5, k.color("#f4f4f0"));
      v.set(4, 7, 5, k.color("#f4f4f0"));
      v.fill(0, 8, 0, 0, 0, 5, k.color("#3b4150"));
    },
    gear(k) { arms(k, "#22325a", 2); legs(k, "#3b4150", "#2a1d14"); },
    club: (k) => ({ default: anchor(k.h), rest: { x: 0.3, z: 0 }, carry: { x: 0.95, z: 0 } }),
    model(k, wear) {
      const body = wear();
      body.torso = merge(body.torso, belt(k.traits.slim, k.u));
      return body;
    },
    hatNodes(k) { onHead(k, cap()); },
    headgear(k) { onHead(k, glasses()); }
  };
  BL.characters.add({
    handle: "rob1ham",
    display: "Rob Hamilton",
    joined: 1788566554,
    lastCommit: 1788583777,
    look: {
      skin: "#efc3a0",
      hair: "#2a2420",
      fur: "#3b4150",
      face: "smirk",
      bald: true
    },
    voice: {
      poke: "Ooga find bug!",
      idle: [
        "Ooga find bug. Ooga fix bug.",
        "Many keys. One vault.",
        "Miniscript: small rocks, big safety.",
        "Drop anchor. Keys stay safe.",
        "Red team never sleep.",
        "First commit in Core. Ooga proud."
      ]
    },
    dress: DRESS
  });
})();
