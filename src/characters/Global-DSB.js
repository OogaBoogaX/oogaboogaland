
(() => {
  "use strict";

  const BL = window.BL;
  const { makeVox, voxelGeometry } = BL.models;
  const { hexToRgb } = BL.math;

  // ---------- COLOURS ----------

  const RED = "#e53935";
  const ORANGE = "#ff7900";
  const BROWN = "#a66b32";
  const DARK_BROWN = "#49301c";
  const YELLOW = "#ffdc35";
  const CREAM = "#fff0a0";

  // ---------- BITCOIN BOULDER ----------

  const boulderVoxels = () => {
    const v = makeVox();

    // Rough stone shape.
    v.fill(1, 4, 1, 4, 0, 2, 0);
    v.fill(0, 5, 2, 4, 1, 3, 0);
    v.fill(1, 4, 0, 5, 2, 4, 0);

    // Irregular edges.
    v.del(0, 2, 1);
    v.del(5, 3, 3);
    v.del(1, 1, 0);
    v.del(4, 4, 4);

    // Stone highlights.
    v.set(1, 4, 5, 1);
    v.set(4, 2, 5, 2);
    v.set(2, 1, 5, 1);

    // Bitcoin symbol on the front face.
    // The orange pixels make a simple B-like glyph.
    v.set(2, 1, 5, 3);
    v.set(2, 2, 5, 3);
    v.set(2, 3, 5, 3);
    v.set(2, 4, 5, 3);
    v.set(3, 1, 5, 3);
    v.set(4, 2, 5, 3);
    v.set(3, 3, 5, 3);
    v.set(4, 4, 5, 3);

    return v;
  };

  const BOULDER_PALETTE = [
    hexToRgb("#777d83"),
    hexToRgb("#a6adb2"),
    hexToRgb("#484e54"),
    hexToRgb("#ffb52e")
  ];

  // ---------- CAVEMAN COLOURS ----------

  let C = null;

  const colours = (k) => {
    if (C) return C;

    return C = {
      red: k.color(RED),
      orange: k.color(ORANGE),
      brown: k.color(BROWN),
      darkBrown: k.color(DARK_BROWN),
      yellow: k.color(YELLOW),
      cream: k.color(CREAM),
      black: k.color("#30251c")
    };
  };

  // ---------- LEOPARD CAVEMAN OUTFIT ----------

  const torsoVoxels = (C) => {
    const v = makeVox();

    // Red torso.
    v.fill(0, 8, 0, 7, 0, 5, C.red);

    // Brown loincloth.
    v.fill(0, 8, 0, 2, 0, 5, C.brown);

    // Leopard spots.
    for (let x = 0; x <= 8; x++) {
      for (let z = 0; z <= 5; z++) {
        if ((x * 7 + z * 3) % 5 === 0) {
          v.set(x, 1, z, C.darkBrown);
        }
      }
    }

    // Rope belt.
    v.fill(0, 8, 3, 3, 0, 5, C.cream);
    v.set(4, 3, 5, C.orange);

    return v;
  };

  // ---------- FLUFFY YELLOW SLIPPERS ----------

  const slipperLeg = (C) => {
    const v = makeVox();

    // Red lower leg.
    v.fill(0, 3, 3, 7, 0, 3, C.red);

    // Yellow fluffy slipper.
    v.fill(0, 3, 0, 2, 0, 5, C.yellow);
    v.fill(0, 3, 1, 1, 0, 5, C.cream);

    // Fluffy edges.
    v.set(0, 2, 1, C.cream);
    v.set(3, 2, 1, C.cream);
    v.set(0, 2, 3, C.cream);
    v.set(3, 2, 3, C.cream);

    return v;
  };

  // ---------- CHARACTER ----------

  BL.characters.add({
    handle: "Global-DSB",
    github: "Global-DSB",
    display: "Global-DSB",

    joined: 1796674200,
    lastCommit: 1796674200,

    look: {
      skin: RED,
      bald: true,
      hairless: true,
      cleanShaven: true,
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
        "Rock is best weapon!"
        "Rocco's not an NFT"
        "DSB4LIFE"
        "LVBV"
        "BRITISH HODL is GHAY!"     
        

      ]
    },

    dress: {
      gear(k) {
        const P = colours(k);
        const u = k.u;

        // Caveman torso and spotted loincloth.
        const torso = torsoVoxels(P);
        k.parts.torso.geometry = k.vg(
          torso,
          { x: -4.5 * u, y: 0, z: -3 * u }
        );

        // Custom fluffy footwear.
        const leg = k.vg(
          slipperLeg(P),
          { x: -2 * u, y: -5 * u, z: -2.5 * u }
        );

        k.parts.legR.geometry = leg;
        k.parts.legL.geometry = leg;
      },

      skull(k, v) {
        const P = colours(k);

        // Rounded red head.
        v.fill(0, 6, 0, 6, 0, 5, P.red);

        // Shape the corners.
        for (const x of [0, 6]) {
          v.del(x, 6, 0);
          v.del(x, 6, 5);
          v.del(x, 0, 0);
          v.del(x, 0, 5);
        }

        // Orange nose sticking out from the face.
        v.fill(2, 4, 2, 3, 6, 7, P.orange);

        return true;
      },

      club(k) {
        return {
          voxels: boulderVoxels(),
          palette: BOULDER_PALETTE,
          rest: { x: 0, y: Math.PI / 2, z: 0.24 },
          carry: { x: 0, y: Math.PI / 2, z: 0.95 }
        };
      }
    }
  });
})();
