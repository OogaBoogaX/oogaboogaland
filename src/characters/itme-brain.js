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
  // OBL helper pl aeef4d2f16134809413129799cfad6e851c1360ec8c73cc58e048acd9dcfbc5d
  const HAIR = "#5a3d26", HAIR_LT = "#6e4b30", BAND = "#b9b9b4", BEARD_DK = "#3e2818", BEARD = "#4e3322";
  // OBL helper loft 9c1d4bf107dff2d442673676ea8cb46cf4a2d683e8fa37bfcb83ea891111f3d0
  const BEARD_RINGS = [[-0.15, 0.006, 0.262, -0.25, 0.002], [-0.145, 0.06, 0.272, -0.21, 0.025], [-0.11, 0.15, 0.29, -0.03, 0.05], [-0.07, 0.226, 0.3, 0.07, 0.06], [-0.02, 0.234, 0.302, 0.085, 0.06], [0.04, 0.228, 0.298, 0.06, 0.08], [0.09, 0.238, 0.29, 0.05, 0.06], [0.15, 0.238, 0.28, -0.075, 0.02], [0.2, 0.237, 0.236, -0.075, 0.012], [0.285, 0.234, 0.228, -0.08, 0.01]];
  const beardShell = () => loft(BEARD_RINGS, (r, i) => [(r + i) % 2 ? BEARD : BEARD_DK]);
  const X = 3.62, ZB = -3.15, T = 0.06;
  const hairPlates = () => merge(
    pl(HAIR, -X - T, X + T, 1.3, 6.45, ZB - T, ZB),
    pl(HAIR, -X - T, X + T, 6.3, 6.3 + T, ZB - T, 4.06),
    pl(HAIR_LT, -2.6, X + T, 6.3 + T, 6.5, -2.4, 3.2),
    pl(HAIR, -X - T, X + T, 5.55, 6.36, 4.0, 4.06),
    pl(HAIR_LT, -0.6, X + T, 5.8, 6.36, 4.06, 4.09),
    ...[-1, 1].flatMap((s) => {
      const x0 = s < 0 ? -X - T : X, x1 = s < 0 ? -X : X + T, g0 = s < 0 ? -X - 2 * T : X + T, g1 = s < 0 ? -X - T : X + 2 * T;
      return [
        pl(HAIR, x0, x1, 4.2, 6.36, ZB - T, 3.6),
        pl(HAIR, x0, x1, 1.3, 4.3, ZB - T, 0.25),
        pl(HAIR, x0, x1, 3.5, 4.3, 0.15, 1.8),
        pl(BAND, g0, g1, 4.5, 5.9, -1.3, 2.7),
        pl("#9c9a95", g0, g1, 4.5, 5.9, -2.3, -1.25)
      ];
    }));
  const head = cached(() => merge(hairPlates(), beardShell()));
  const shades = cached(() => {
    const F = "#0d0d0f", L = "#18181c", Z = 0.258, lens = (x) => merge(b(0.165, 0.11, 0.02, L, x, 0.215, Z), b(0.165, 0.025, 0.024, F, x, 0.27, Z));
    return merge(lens(-0.135), lens(0.135),
      b(0.016, 0.03, 0.03, F, -0.052, 0.255, 0.285), b(0.016, 0.03, 0.03, F, 0.052, 0.255, 0.285), b(0.12, 0.014, 0.05, F, 0, 0.274, 0.28),
      ...[-1, 1].flatMap((s) => [b(0.03, 0.028, 0.022, F, s * 0.222, 0.27, Z), b(0.014, 0.02, 0.29, F, s * 0.231, 0.27, Z - 0.145)]));
  });
  // OBL helper belt 3e1fb9007d4af84bfeb5debdf5817909c3c83515f2146435a05189d871c3cec8
  const DRESS = {
    torso(k, v) {
      const SHIRT = k.color("#6d2330"), SHIRT_DK = k.color("#561b26"), SHIRT_LT = k.color("#7d2a38");
      v.fill(0, 8, 4, 7, 0, 5, SHIRT);
      v.fill(0, 8, 5, 6, 0, 5, (x, y, z) => (x + z) % 3 ? null : SHIRT_LT);
      v.fill(4, 4, 5, 7, 5, 5, SHIRT_DK);
      v.fill(2, 6, 7, 7, 5, 5, SHIRT_DK);
      v.set(3, 7, 5, SHIRT_LT); v.set(5, 7, 5, SHIRT_LT);
      v.fill(0, 8, 1, 3, 0, 5, SHIRT);
      v.fill(0, 8, 0, 0, 0, 5, k.color("#3d4454"));
    },
    gear(k) { arms(k, "#6d2330", 7); legs(k, "#3d4454", "#2a2520"); },
    model(k, wear) {
      const body = wear();
      body.torso = merge(body.torso, belt(k.traits.slim, k.u));
      return body;
    },
    headgear(k) { onHead(k, merge(head(), shades())); }
  };
  BL.characters.add({
    handle: "itme-brain",
    display: "Bryan",
    joined: 1787786027,
    lastCommit: 1788568101,
    look: {
      skin: "#d9a27a",
      hair: "#5a3d26",
      fur: "#3d4454",
      face: "nose",
      cleanShaven: true,
      bald: true
    },
    voice: {
      poke: "Ooga reproducible.",
      idle: [
        "Ooga rebuild cave. Same cave.",
        "Boring computer is good computer.",
        "Ooga brain run in cave, not in cloud.",
        "One bit. Hundred sats.",
        "Ooga train woodcutting to 99.",
        "Nix shell. Ooga has every tool."
      ]
    },
    dress: DRESS
  });
})();
