
(() => {
  "use strict";

  const BL = window.BL;
  const { makeVox, geometry, pushVert, face } = BL.models;
  const { hexToRgb } = BL.math;

  const RED = "#e53935";
  const ORANGE = "#ff7900";
  const WHITE = "#ffffff";
  const BLACK = "#111111";
  const DARK = "#8b1717";

  const boulderGeometry = (h) => {
    const geo = geometry();
    const u = h / 16;

    const rings = [
      { y: 1, r: 1.7 },
      { y: 2, r: 2.5 },
      { y: 4, r: 3.1 },
      { y: 6, r: 2.8 },
      { y: 7, r: 1.9 }
    ];

    const segments = 8;
    const colors = ["#777777", "#686868", "#929292", "#555555"];
    const vertices = [];

    for (let r = 0; r < rings.length; r++) {
      const ring = [];

      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const wobble = 1 + 0.08 * Math.sin(i * 4 + r * 2);

        ring.push(pushVert(
          geo,
          Math.cos(angle) * rings[r].r * wobble * u,
          rings[r].y * u,
          Math.sin(angle) * rings[r].r * wobble * u
        ));
      }

      vertices.push(ring);
    }

    const bottom = pushVert(geo, 0, 0.5 * u, 0);
    const top = pushVert(geo, 0, 7.5 * u, 0);

    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;

      face(geo, [bottom, vertices[0][i], vertices[0][next]], hexToRgb(colors[i % 4]));

      for (let r = 0; r < rings.length - 1; r++) {
        face(geo, [
          vertices[r][i],
          vertices[r + 1][i],
          vertices[r + 1][next],
          vertices[r][next]
        ], hexToRgb(colors[(i + r) % 4]));
      }

      face(geo, [
        vertices[rings.length - 1][i],
        top,
        vertices[rings.length - 1][next]
      ], hexToRgb(colors[(i + 2) % 4]));
    }

    return geo;
  };

  BL.characters.add({
    handle: "Global-DSB",
    github: "Global-DSB",
    display: "Global-DSB",

    joined: 1761945600,
    lastCommit: 1761945600,

    look: {
      skin: RED,
      bald: true,
      hairless: true,
      cleanShaven: true,
      noBrow: true,
      face: "none",
      height: 1
    },

    voice: {
      poke: "OOGA BOOGA! That's my ROCCO!",
      idle: [
        "Me Stone Age Global!",
        "OOGA BOOGA!",
        "Me love shiny Bitcoin!",
        "Who take my boulder?",
        "Rock is best weapon!",
        "Rocco's not an NFT",
        "DSB4LIFE",
        "LVBV",
      ]
    },

    dress: {
    eyes(k, v) {
  k.eyeCells.push(
    [1, 4, 5],
    [2, 4, 5],
    [4, 4, 5],
    [5, 4, 5]
  );

  return true;
},

      skull(k, v) {
        const red = k.color(RED);
        const orange = k.color(ORANGE);
        const white = k.color(WHITE);
        const black = k.color(BLACK);
        const dark = k.color(DARK);

        // Big rounded red head.
        v.fill(0, 6, 0, 6, 0, 5, red);

        // Round off the corners.
        for (const x of [0, 6]) {
          v.del(x, 0, 0);
          v.del(x, 6, 0);
          v.del(x, 0, 5);
          v.del(x, 6, 5);
        }

        // White square eyes.
        v.fill(1, 2, 4, 5, 5, 5, white);
        v.fill(4, 5, 4, 5, 5, 5, white);

        // Black pupils centred inside the eyes.
        v.set(2, 4, 6, black);
        v.set(4, 4, 6, black);

        // Large square orange nose in the centre.
        v.fill(2, 4, 2, 3, 6, 7, orange);

        // Angry mouth underneath the nose.
        v.set(1, 1, 6, dark);
        v.fill(2, 4, 0, 0, 6, 6, dark);
        v.set(5, 1, 6, dark);

        return true;
      },

      club(k) {
        return {
          default: boulderGeometry(k.h),
          rest: { x: 0, y: Math.PI / 2, z: 0.24 },
          carry: { x: 0, y: Math.PI / 2, z: 0.95 }
        };
      }
    }
  });
})();
