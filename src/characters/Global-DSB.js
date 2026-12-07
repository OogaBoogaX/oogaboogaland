(() => {
  "use strict";

  const BL = window.BL;
  const { geometry, pushVert, face } = BL.models;
  const { hexToRgb } = BL.math;

  const rnd = (x, y, z) => {
    let n = Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 5, 83492791);
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n ^= n >>> 13;
    return ((n >>> 0) % 1000) / 1000;
  };

  // scatter a color over a box of voxels (used for grey tips and fluffy tufts)
  const scatter = (v, color, x0, x1, y0, y1, z0, z1, chance, salt = 0) => {
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++)
          if (rnd(x + salt, y, z) < chance) v.set(x, y, z, color);
  };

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
    const colors = ["#7a7a7a", "#6a6a6a", "#8f8f8f", "#585858", "#767068"];
    const vertices = [];

    for (let r = 0; r < rings.length; r++) {
      const ring = [];
      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        // lumpy, uneven surface so it reads as a rough boulder
        const lump = 1 + 0.22 * (rnd(i, r, 3) - 0.5) + 0.06 * Math.sin(i * 3 + r * 2);
        ring.push(pushVert(
          geo,
          Math.cos(angle) * rings[r].r * lump * u,
          rings[r].y * u,
          Math.sin(angle) * rings[r].r * lump * u
        ));
      }
      vertices.push(ring);
    }

    const bottom = pushVert(geo, 0, 0.4 * u, 0);
    const top = pushVert(geo, 0, 10.8 * u, 0);

    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      face(geo, [bottom, vertices[0][i], vertices[0][next]], hexToRgb(colors[i % colors.length]));
      for (let r = 0; r < rings.length - 1; r++) {
        face(geo, [
          vertices[r][i],
          vertices[r + 1][i],
          vertices[r + 1][next],
          vertices[r][next]
        ], hexToRgb(colors[(i + r * 2) % colors.length]));
      }
      face(
        geo,
        [vertices[rings.length - 1][i], top, vertices[rings.length - 1][next]],
        hexToRgb(colors[(i + 2) % colors.length])
      );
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
      skull(k, v) {
        const red = k.color("#ed3025");
        const dark = k.color("#b91d18");
        const fluff = k.color("#ff5a4d");
        const orange = k.color("#ff8c00");
        const grey = k.color("#b5b5b5");
        const redJ = k.jit(red, dark, 0.1);

        v.fill(-1, 7, 0, 7, -1, 5, redJ);

        // fluffy light tufts (top, back, sides - face stays clean shaven)
        scatter(v, fluff, 0, 6, 7, 7, -1, 5, 0.4, 100);
        scatter(v, fluff, 0, 6, 0, 7, -1, -1, 0.35, 100);
        scatter(v, fluff, -1, -1, 1, 7, 0, 5, 0.3, 100);
        scatter(v, fluff, 7, 7, 1, 7, 0, 5, 0.3, 100);

        // a few grey tips for the aged look
        scatter(v, grey, 0, 6, 7, 7, -1, 5, 0.18);
        scatter(v, grey, 0, 6, 0, 7, -1, -1, 0.12);
        scatter(v, grey, -1, -1, 2, 7, 0, 5, 0.1);
        scatter(v, grey, 7, 7, 2, 7, 0, 5, 0.1);

        // big orange nose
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

      eyes(k, v) {
        const white = k.color("#ffffff");
        const black = k.color("#080808");
        const yellow = k.color("#d4bf55");
        const stained = k.color("#b89a2e");
        const broken = k.color("#8f7a2c");

        // big eyes
        for (const x0 of [1, 4]) {
          for (let dx = 0; dx < 2; dx++) {
            for (let y = 4; y <= 6; y++) {
              v.set(x0 + dx, y, 5, white);
              k.eyeCells.push([x0 + dx, y]);
            }
          }
        }

        // angry glaring pupils, looking inward
        v.set(2, 4, 6, black);
        v.set(2, 5, 6, black);
        v.set(4, 4, 6, black);
        v.set(4, 5, 6, black);

        // heavy brows, slanting down to the middle
        v.set(0, 7, 6, black);
        v.set(1, 7, 6, black);
        v.set(1, 6, 6, black);
        v.set(2, 6, 6, black);
        v.set(3, 6, 6, black);
        v.set(6, 7, 6, black);
        v.set(5, 7, 6, black);
        v.set(5, 6, 6, black);
        v.set(4, 6, 6, black);

        // snarl: wide black mouth with curled lip creases
        v.fill(0, 6, 0, 1, 6, 6, black);
        v.set(1, 2, 6, black);
        v.set(5, 2, 6, black);

        // old yellowed teeth, upper row
        v.set(1, 1, 6, yellow);
        v.set(2, 1, 6, stained);
        v.set(3, 1, 6, yellow);
        v.set(4, 1, 6, stained);
        v.set(5, 1, 6, broken);
        // lower teeth, jutting up
        v.set(2, 0, 6, stained);
        v.set(4, 0, 6, yellow);

        return true;
      },

      torso(k, v) {
        const red = k.color("#ed3025");
        const dark = k.color("#b91d18");
        const fluff = k.color("#ff5a4d");
        const grey = k.color("#b5b5b5");
        const tan = k.color("#d9a441");
        const spot = k.color("#4a2a0c");
        const belt = k.color("#6b4423");
        const redJ = k.jit(red, dark, 0.1);

        v.fill(0, 7, 0, 7, 0, 5, redJ);

        // fluffy fur and a few grey tips
        scatter(v, fluff, 0, 7, 3, 7, 0, 5, 0.28, 100);
        scatter(v, grey, 0, 6, 5, 6, 0, 4, 0.12);

        // leopard-print loincloth
        const LOIN_TOP = 2;
        v.fill(0, 7, 0, LOIN_TOP, 0, 5, tan);
        for (let x = 0; x <= 7; x++)
          for (let y = 0; y <= LOIN_TOP; y++)
            for (let z = 0; z <= 5; z++)
              if (rnd(x + 40, y, z) < 0.3) v.set(x, y, z, spot);

        // rope belt
        v.fill(0, 7, LOIN_TOP + 1, LOIN_TOP + 1, 0, 5, belt);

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