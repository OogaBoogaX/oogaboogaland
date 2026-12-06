(() => {
  "use strict";
  const BL = window.BL;
  const { geometry, pushVert, face, tube, lathe, merge } = BL.models;
  const { hexToRgb } = BL.math;

  // Simple chunky rock weapon
  const rockGeometry = (h) => {
    const u = h / 16;
    const geo = geometry();
    const rock = hexToRgb("#6b6560");
    const rockDk = hexToRgb("#4a4642");
    const rockLt = hexToRgb("#8a847c");

    // Main rock body (irregular blob)
    const pts = [
      [-2.2, 0.5], [0, 2.8], [2.4, 1.8], [2.8, -0.4],
      [1.6, -2.2], [-0.8, -2.6], [-2.6, -1.4], [-2.4, 0.8]
    ];
    const front = [], back = [];
    for (const [x, y] of pts) {
      front.push(pushVert(geo, x * u, y * u, 1.4 * u));
      back.push(pushVert(geo, x * u, y * u, -1.4 * u));
    }
    const cF = pushVert(geo, 0, 0, 1.8 * u);
    const cB = pushVert(geo, 0, 0, -1.8 * u);

    for (let i = 0; i < pts.length; i++) {
      const n = (i + 1) % pts.length;
      face(geo, [cF, front[i], front[n]], i % 2 ? rock : rockLt);
      face(geo, [cB, back[n], back[i]], i % 2 ? rockDk : rock);
      face(geo, [front[i], back[i], back[n], front[n]], i % 3 ? rockDk : rock);
    }
    geo.weaponLength = 6 * u;
    return geo;
  };

  BL.characters.add({
    handle: "Global-DSB",
    joined: 1796597160,
    lastCommit: 1796597160,
    look: {
      build: "normal",
      skin: "#c8342a",
      hair: "#1a120c",
      eyeColor: "#111111",
      face: "nose",
      cleanShaven: true,
      wideEyes: true,
      height: 1.08
    },
    dress: {
      model(k) {
        const H = BL.heroBody;
        const u = k.u;
        const skin = "#c8342a";
        const skinDk = "#8f231b";
        const orange = "#e07a20";
        const orangeDk = "#b35a12";
        const brow = "#1a120c";

        // Standard body with leopard-style skirt (the classic look)
        const body = H.build(k, {
          skin,
          pecs: skinDk,
          belt: { color: "#3a2a18", gold: "#c9a227" },
          skirt: [[2.6, "#c4a35a", "#8a6b3a", 0.16], [3.1, "#2a1a0c", "#1a1008", 0.04]]
        });

        // Custom angry face with big orange nose + bushy brows + big eyes
        const faceGeo = (shut) => {
          const g = BL.models.geometry();
          const z = 3.55;
          const F = H.FRONT;

          // Big angry eyes
          for (const side of [-1, 1]) {
            const X = (a, b) => [Math.min(a * side, b * side), Math.max(a * side, b * side)];
            const [ex0, ex1] = X(1.1, 3.6);

            // Eye whites (bigger)
            H.slab(g, H.rect(ex0, ex1, 1.9, 4.2, z, 0.14), F, 0.07, 1, "#f0ebe0", "#d8d0c0");

            // Black pupils (centered & large)
            const [px0, px1] = X(1.7, 2.9);
            H.slab(g, H.rect(px0, px1, 2.3, 3.5, z + 0.08, 0.12), F, 0.06, 1, "#0d0a08");

            // Tiny highlight
            const hx = (px0 + px1) / 2 + 0.15 * side;
            H.slab(g, H.rect(hx, hx + 0.25, 2.9, 3.15, z + 0.14), F, 0.03, 1, "#ffffff");

            // Bushy thick eyebrows (angry slant)
            H.slab(g, H.rect(ex0 - 0.3, ex1 + 0.2, 4.15, 5.1, z + 0.05, 0.22), F, 0.12, 0.9, brow, "#0d0906");
          }

          // Big orange nose
          H.noseBlock(g, H.rect(-1.7, 1.7, 1.6, 3.9, z, 0.55), F, 2.2, orange, orangeDk);

          // Angry mouth line
          H.slab(g, H.rect(-1.4, 1.4, 0.6, 1.15, z + 0.1, 0.08), F, 0.05, 1, "#4a1810");

          return g;
        };

        const head = (shut) => merge(faceGeo(shut));
        return { ...body, headOpen: head(false), headClosed: head(true) };
      },

      // Rock instead of club/axe
      club: (k) => ({
        default: rockGeometry(k.h),
        rest: { x: 0, y: Math.PI / 2, z: 0.15 },
        carry: { x: 0, y: Math.PI / 2, z: 0.7 }
      }),

      // Keep hair short / no extra facial hair
      mark(k, v) {
        // Clear any default stubble so he stays clean-shaven
        const P = k.P;
        for (let x = 0; x <= 6; x++) {
          for (let y = 0; y <= 2; y++) {
            for (let z = 4; z <= 7; z++) {
              if (v.get(x, y, z) === P.stubble) v.del(x, y, z);
            }
          }
        }
      }
    },
    voice: {
      poke: "OOGA BOOGA!!! MAD!!!",
      idle: [
        "Me smash rock!",
        "Angry cave man!",
        "Grrr... no talk!",
        "Banana? ME TAKE!",
        "Look at big nose!",
        "RAAAHHH!"
      ]
    }
  });
})();