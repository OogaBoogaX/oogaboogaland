(() => {
  "use strict";
  const BL = window.BL;
  const { makeVox, voxelGeometry } = BL.models;
  const { createNode, addChild } = BL.scene;
  const { hexToRgb } = BL.math;
  const twins = new Map();
  let slots = null;
  const colors = (k) => {
    if (slots) return slots;
    const pair = (red, green) => {
      const slot = k.color(red);
      twins.set(slot, green);
      return slot;
    };
    return slots = {
      plate: pair("#d2382c", "#1f9a48"),
      light: pair("#f2694f", "#3ad46e"),
      dark: pair("#6e1811", "#0d5227"),
      shell: pair("#c03429", "#1d8a45"),
      glyph: pair("#dd6f57", "#3fb463"),
      glyphDk: pair("#651610", "#0a3f1c"),
      core: pair("#ffe6c8", "#d8ffe0"),
      joint: k.color("#191b1e"),
      grip: k.color("#0f1013"),
      gripLt: k.color("#3a3e45"),
      wire: k.color("#f2b81c"),
      laser: k.color("#ff2a1e"),
      loin: k.color("#c8923a"),
      loinSpot: k.color("#4a2f16")
    };
  };
  const glowOf = (C) => ({ [C.core]: 1, [C.glyph]: 0.22, [C.laser]: 1, [C.light]: 0.2 });
  const code = (v, C) => {
    for (const [key, c] of v.map) {
      if (c !== C.shell) continue;
      const [x, y, z] = key.split(",").map(Number);
      if ((Math.imul(x + 64, 73856093) ^ Math.imul(z + 64, 19349663)) % 3) continue;
      const cell = (Math.imul(x + 31, 83492791) ^ Math.imul(y + 17, 19349663) ^ Math.imul(z + 7, 73856093)) >>> 0;
      if (cell % 4 === 3) continue;
      v.map.set(key, cell % 4 ? C.glyph : C.glyphDk);
    }
  };
  // OBL helper legVox 9604d68a1824e02cd0bffeb66ffe3e7199af4b2608bfd4710e2b4f696f3898db
  // OBL helper armVox 5922e2564697e37cd859fbc164217082def0bcf091682787eb22b18b8e671b44
  // OBL helper torsoVox e550816732295ff6af4e4e81a5be4eb41a1be1bc81923245cfa208141cae7eb4
  const fingerVox = (C) => {
    const v = makeVox();
    v.set(0, 1, 4, C.grip);
    v.set(2, 1, 4, C.grip);
    return v;
  };
  const skullVox = (v, C) => {
    v.fill(0, 6, 0, 6, 0, 5, C.shell);
    for (const x of [0, 6]) {
      for (let z = 0; z <= 5; z++) {
        v.del(x, 6, z);
        v.del(x, 0, z);
      }
      for (const z of [0, 5]) v.del(x, 5, z);
    }
    for (const x of [1, 5]) {
      v.del(x, 6, 0);
      v.del(x, 6, 5);
    }
    for (const x of [1, 5]) {
      v.del(x, 0, 0);
      v.del(x, 0, 5);
    }
    v.fill(1, 5, 4, 4, 6, 6, C.shell);
    v.fill(3, 3, 2, 3, 6, 6, C.shell);
    v.set(1, 2, 6, C.shell);
    v.set(5, 2, 6, C.shell);
    code(v, C);
    v.fill(0, 6, 3, 3, 5, 5, C.dark);
    v.fill(2, 4, 1, 1, 5, 5, C.dark);
    v.set(3, 1, 6, C.dark);
    v.fill(1, 5, 6, 6, 2, 2, C.dark);
    v.fill(2, 4, 4, 4, 6, 6, C.joint);
  };
  const CHUK_PALETTE = [hexToRgb("#17181b"), hexToRgb("#767c85"), hexToRgb("#3b3f45")];
  const STICK = 0, COLLAR = 1, CHAIN = 2;
  // OBL helper handleVox a2fd970a82d04bde954c2a476224bd6004ef3f06138b0fdb01689973d1769c37
  const freeVox = () => {
    const v = makeVox();
    v.fill(0, 1, 0, 2, 0, 1, STICK);
    v.fill(0, 1, 0, 0, 0, 1, COLLAR);
    return v;
  };
  const pairVox = () => {
    const v = handleVox();
    v.fill(0, 1, 7, 9, 0, 1, STICK);
    v.fill(0, 1, 7, 7, 0, 1, COLLAR);
    return v;
  };
  const CHUK_TRAIL = 6;
  const CHAIN_Y = 6;
  const FLAME_PALETTE = [hexToRgb("#ffb13b"), hexToRgb("#ffe9a8")];
  const FLAME_GLOW = { 0: 1, 1: 1 };
  // OBL helper flameVox 269091340905c8670e6c73b928feb7e239f8c4de25b886575106b4a719998f6f
  BL.characters.add({
    handle: "2140data",
    joined: 1789933421,
    lastCommit: 1789890221,
    look: {
      nunchaku: true, recipe: true, footRockets: true,
      bald: true, hairless: true, cleanShaven: true, noBrow: true, noPupils: true,
      face: "none", height: 1.12,
      skin: "#c03429", hair: "#191b1e", fur: "#6e1811"
    },
    voice: {
      poke: "Take the prompt. Build your own.",
      idle: ["Blocks do not lie.", "Ooga, in binary.", "Twenty one million.", "I index the chain.", "I hunt Agents.", "The year is 2140."]
    },
    dress: {
      // OBL helper gear 80dd7d95004fae3eda84b1dc8ac70c68e7bf91fa1ac9f35272c53112ed156216
      // OBL helper club 5ee60aa55bb9d6190ca9300ed738430b8d6c04bc4f656fd7798dabbfd1bdb142
      skull(k, v) {
        skullVox(v, colors(k));
        return true;
      },
      eyes(k, v) {
        const C = colors(k);
        for (const x of [1, 5]) {
          v.set(x, 3, 5, C.laser);
          v.set(x, 3, 6, C.laser);
          k.eyeCells.push([x, 3]);
        }
        k.lid = C.joint;
        k.headEmissive = glowOf(C);
        return true;
      },
      // OBL helper tint 6f771e3224495b49517b9037ffe34029099e60945304e564cc4c418041e3392c
      // OBL helper extras fe85a73f5b5db60ea8242cd7e4c64d79b082d014622a8e159f21ee4f8e3431a3
    }
  });
})();
