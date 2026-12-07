
(() => {
  "use strict";

  const BL = window.BL;
  const { geometry, pushVert, face } = BL.models;
  const { hexToRgb } = BL.math;

  // Repeatable random pattern.
  const rnd = (x, y, z) => {
    let n =
      Math.imul(x + 11, 73856093) ^
      Math.imul(y + 7, 19349663) ^
      Math.imul(z + 5, 83492791);

    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n ^= n >>> 13;

    return ((n >>> 0) % 1000) / 1000;
  };

  // Create a rounded, irregular boulder.
  const boulderGeometry = (h) => {
    const geo = geometry();
    const u = h / 16;

    const rings = [
      { y: 1, r: 2.4 },
      { y: 3, r: 3.8 },
      { y: 5.5, r: 4.6 },
      { y: 8, r: 4.0 },
      { y: 10, r: 2.6 }
    ];

    const segments = 9;

    const colors = [
      "#7a7a7a",
      "#6a6a6a",
      "#8f8f8f",
      "#585858",
      "#767068"
    ].map(hexToRgb);

    const vertices = [];

    for (let r = 0; r < rings.length; r++) {
      const ring = [];

      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2;

        const lump =
          1 +
          0.22 * (rnd(i, r, 3) - 0.5) +
          0.06 * Math.sin(i * 3 + r * 2);

        ring.push(
          pushVert(
            geo,
            Math.cos(angle) * rings[r].r * lump * u,
            rings[r].y * u,
            Math.sin(angle) * rings[r].r * lump * u
          )
        );
      }

      vertices.push(ring);
    }

    const bottom = pushVert(geo, 0, 0.4 * u, 0);
    const top = pushVert(geo, 0, 10.8 * u, 0);

    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;

      face(
        geo,
        [bottom, vertices[0][i], vertices[0][next]],
        colors[i % colors.length]
      );

      for (let r = 0; r < rings.length - 1; r++) {
        face(
          geo,
          [
            vertices[r][i],
            vertices[r + 1][i],
            vertices[r + 1][next],
            vertices[r][next]
          ],
          colors[(i + r * 2) % colors.length]
        );
      }

      face(
        geo,
        [
          vertices[rings.length - 1][i],
          top,
          vertices[rings.length - 1][next]
        ],
        colors[(i + 2) % colors.length]
      );
    }

    // Safety check: every boulder face must have a colour.
    for (const f of geo.faces) {
      if (!Array.isArray(f.color)) {
        f.color = colors[0];
      }
    }

    return geo;
  };

  BL.characters.add({
    handle: "Global-DSB",
    joined: 1761945600,
    lastCommit: 1796540000,

    look: {
      bald: true,
      hairless: true,
      cleanShaven: true,
      noBrow: true,
      noPupils: true,
      face: "none",
      height: 1.10,
      skin: "#ed3025",
      hair: "#ed3025",
      fur: "#ed3025",
      eyeColor: "#ffffff",
      eyeGlow: 0
    },

    voice: {
      poke: "GLOBAL LOVES CAVEMAN LAND!",

      idle: [
        "Global loves rocks!",
        "Global is happy!",
        "Where is Global's boulder?",
        "Global likes red!",
        "Global smash big rock!",
        "Global wants cookies!",
        "Caveman Global is here!"
      ]
    },

    dress: {
      // Red head and centred orange nose.
      skull(k, v) {
        const red = k.color("#ed3025");
        const darkRed = k.color("#b91d18");
        const orange = k.color("#ff8c00");

        const redJ = k.jit(red, darkRed, 0.1);

        v.fill(-1, 7, 0, 7, -1, 5, redJ);

        // Large orange nose.
        v.set(3, 3, 6, orange);
        v.set(2, 3, 6, orange);
        v.set(4, 3, 6, orange);
        v.set(3, 2, 6, orange);
        v.set(3, 4, 6, orange);

        v.set(3, 3, 7, orange);
        v.set(2, 3, 7, orange);
        v.set(4, 3, 7, orange);
        v.set(3, 2, 7, orange);
        v.set(3, 4, 7, orange);

        return true;
      },

      // Eyes and a simple caveman expression.
      eyes(k, v) {
        const white = k.color("#ffffff");
        const black = k.color("#080808");

        for (const x0 of [1, 4]) {
          for (let dx = 0; dx < 2; dx++) {
            for (let y = 4; y <= 6; y++) {
              v.set(x0 + dx, y, 5, white);
              k.eyeCells.push([x0 + dx, y]);
            }
          }
        }

        // Pupils.
        v.set(2, 4, 6, black);
        v.set(2, 5, 6, black);
        v.set(4, 4, 6, black);
        v.set(4, 5, 6, black);

        return true;
      },

      // Red body with a leopard-print caveman loincloth.
      torso(k, v) {
        const red = k.color("#ed3025");
        const darkRed = k.color("#b91d18");
        const tan = k.color("#d9a441");
        const spot = k.color("#4a2a0c");
        const belt = k.color("#6b4423");

        const redJ = k.jit(red, darkRed, 0.1);

        v.fill(0, 7, 0, 7, 0, 5, redJ);

        // Loincloth.
        const loinTop = 2;

        v.fill(
          0, 7,
          0, loinTop,
          0, 5,
          tan
        );

        for (let x = 0; x <= 7; x++) {
          for (let y = 0; y <= loinTop; y++) {
            for (let z = 0; z <= 5; z++) {
              if (rnd(x + 40, y, z) < 0.3) {
                v.set(x, y, z, spot);
              }
            }
          }
        }

        // Rope belt.
        v.fill(
          0, 7,
          loinTop + 1, loinTop + 1,
          0, 5,
          belt
        );

        return true;
      },

      // Handle-free boulder weapon.
      club(k) {
        return {
          default: boulderGeometry(k.h),

          rest: {
            x: 0,
            y: Math.PI / 2,
            z: 0.24
          },

          carry: {
            x: 0,
            y: Math.PI / 2,
            z: 0.95
          }
        };
      }
    }
  });
})();
