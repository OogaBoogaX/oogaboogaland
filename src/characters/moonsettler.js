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
  // OBL helper loft 9c1d4bf107dff2d442673676ea8cb46cf4a2d683e8fa37bfcb83ea891111f3d0
  // OBL helper plate 974b8f971401a3a15e2bb721c7f3baab5f1fd13adee33cacf88564e2830284f4
  // OBL helper SHAPE 1815f4337ff03c2f0e836e82c4ea25ab0e6c4c88a8867131175434416ad1ce43
  // OBL helper collar cd4a2cacb0bb208ac43359e98462ef9ec1825929f666b9a3b5e2abf240c545a0
  const helmet = cached(() => {
    const WHITE = "#f3f2ec", SHADE = "#dedcd3", GREY = "#a9a8a2";
    const shellPaint = (r, i) => r === 0 ? [GREY] : [i % 2 ? WHITE : SHADE];
    const box2 = (s, light) => merge(
      plate(0.05, 0.075, 0.02, 0.25, 0, 0.1, SHADE),
      b(0.03, 0.03, 0.03, light, 0, 0.32, 0.03, 0.9)
    );
    const side = (s, light) => moved(turnedY(box2(s, light), s * Math.PI / 2), s * 0.305, 0, 0.06);
    return merge(
      loft(SHAPE, shellPaint),
      plate(0.24, 0.155, 0.06, 0.22, 0.372, 0.02, GREY),
      plate(0.215, 0.13, 0.05, 0.22, 0.385, 0.025, "#d9a52a", 0.35),
      moved(turnedZ(b(0.05, 0.2, 0.01, "#ffe39a", 0, 0, 0, 0.6), 0.6), -0.09, 0.25, 0.412),
      moved(turnedZ(b(0.02, 0.14, 0.01, "#ffe39a", 0, 0, 0, 0.6), 0.6), -0.035, 0.24, 0.412),
      moved(turnedX(b(0.5, 0.03, 0.09, WHITE, 0, 0, 0), -0.35), 0, 0.395, 0.38),
      side(-1, "#ff3b30"), side(1, "#3bd16f"),
      b(0.08, 0.04, 0.06, GREY, 0, 0.57, 0.08), b(0.05, 0.025, 0.01, "#fff6c8", 0, 0.57, 0.112, 0.9),
      moved(turnedZ(b(0.014, 0.2, 0.014, GREY, 0, 0.1, 0), 0.25), -0.26, 0.45, -0.05),
      b(0.03, 0.03, 0.03, "#ff3b30", -0.285, 0.645, -0.05, 0.9),
      collar(GREY, "#f7931a"));
  });
  const flag = byH((u) => {
    const B = "#ffffff", O = "#f7931a", z = 0.25 * u, at = (x, y) => [x * u, y * u];
    const glyph = [[-0.4, 0, 0.5, 2.6], [0.1, 1.15, 0.9, 0.4], [0.1, -1.15, 0.9, 0.4], [0.1, 0, 0.8, 0.4], [0.6, 0.6, 0.4, 0.8], [0.65, -0.6, 0.4, 0.8], [-0.2, 1.5, 0.2, 0.5], [0.2, 1.5, 0.2, 0.5], [-0.2, -1.5, 0.2, 0.5], [0.2, -1.5, 0.2, 0.5]]
      .flatMap(([x, y, w, h]) => [b(w * u, h * u, 0.2 * u, B, (-3.4 - x) * u, (15.6 + y) * u, z), b(w * u, h * u, 0.2 * u, B, (-3.0 + x) * u, (15.6 + y) * u, -z)]);
    const flagGeo = merge(
      b(0.6 * u, 21 * u, 0.6 * u, "#c9c9c9", 0, 8 * u, 0),
      turnedY(merge(
        b(6.2 * u, 0.4 * u, 0.4 * u, "#c9c9c9", -3.1 * u, 18.3 * u, 0),
        b(6 * u, 4.6 * u, 0.2 * u, O, -3.2 * u, 15.8 * u, 0),
        ...glyph), -Math.PI / 2));
    flagGeo.combatTurn = Math.PI / 2;
    return flagGeo;
  });
  const pack = (slim, u) => {
    const T = BL.heroBody.trunk(slim), y = T.belt + (T.top - T.belt) * 0.5, back = Math.min(T.back(y + 1.6), T.back(y), T.back(y - 1.6));
    const W = 3.8, H = 4.2, D = 1.5, z = back - D / 2 + 0.05;
    const at = (w, h, d, color, x, yy, zz, glow) => box({ w: w * u, h: h * u, d: d * u, color, emissive: glow || 0, offset: { x: x * u, y: yy * u, z: zz * u } });
    return merge(
      at(W, H, D, "#e1e1dc", 0, y, z),
      at(W + 0.2, 0.35, D + 0.2, "#b9b9b4", 0, y + H / 2 - 0.2, z),
      at(W * 0.8, 0.5, 0.1, "#d4202a", 0, y + 0.9, z - D / 2 - 0.05),
      at(1.1, 0.7, 0.12, "#3bd16f", -0.9, y - 0.6, z - D / 2 - 0.06, 0.5),
      at(1.1, 0.7, 0.12, "#f7931a", 0.9, y - 0.6, z - D / 2 - 0.06, 0.5),
      at(W * 0.7, 0.3, 0.12, "#8c8c88", 0, y - H / 2 + 0.4, z - D / 2 - 0.06));
  };
  const DRESS = {
    torso(k, v) {
      v.fill(0, 8, 0, 7, 0, 5, k.color("#f1f1ee"));
      v.fill(0, 8, 3, 3, 0, 5, k.color("#b9b9b4"));
      v.fill(1, 2, 6, 6, 5, 5, k.color("#f7931a"));
      v.fill(5, 7, 5, 6, 5, 5, k.color("#b9b9b4"));
    },
    gear(k) { arms(k, "#f1f1ee", 2, "#e1e1dc"); legs(k, "#f1f1ee", "#b9b9b4"); },
    club: (k) => ({ default: flag(k.h), rest: { x: 0, y: Math.PI / 2, z: 0.24 }, carry: { x: 0, y: Math.PI / 2, z: 0.95 } }),
    model(k, wear) {
      const body = wear();
      body.torso = merge(body.torso, pack(k.traits.slim, k.u));
      return body;
    },
    headgear(k) { onHead(k, helmet()); }
  };
  BL.characters.add({
    handle: "moonsettler",
    display: "moonsettler",
    joined: 1796256000,
    lastCommit: 1796256000,
    look: {
      skin: "#e1b38f",
      hair: "#2a2a2a",
      fur: "#f1f1ee",
      face: "nose",
      cleanShaven: true,
      bald: true,
      stoneAxe: true,
      height: 1.1
    },
    voice: {
      poke: "Ooga settle moon.",
      idle: [
        "Pair commit. Two rocks, one knot.",
        "CTV and CSFS. Simple stick.",
        "LNHANCE when, Ooga?",
        "Moon is nice. Fees are low.",
        "One small step for Ooga.",
        "Ooga plant flag. Ooga stay."
      ]
    },
    dress: DRESS
  });
})();
