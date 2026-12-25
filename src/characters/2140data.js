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
      gear(k) {
        const C = colors(k), u = k.u, glow = glowOf(C);
        k.parts.legR.geometry = k.vg(legVox(C, -1), { x: -2 * u, y: -5 * u, z: -2.5 * u }, glow);
        k.parts.legL.geometry = k.vg(legVox(C, 1), { x: -2 * u, y: -5 * u, z: -2.5 * u }, glow);
        const torso = torsoVox(C);
        k.loin = [C.loin, C.loinSpot];
        k.loinFlaps(torso);
        k.parts.torso.geometry = k.vg(torso, { x: -4.5 * u, y: 0, z: -3 * u }, glow);
        const arm = k.vg(armVox(C), { x: -1.5 * u, y: -11 * u, z: -1.5 * u }, glow);
        k.parts.armR.geometry = k.parts.armL.geometry = arm;
        const fingers = k.vg(fingerVox(C), { x: -1.5 * u, y: -u, z: -1.5 * u });
        k.parts.fingersR.geometry = k.parts.fingersL.geometry = fingers;
      },
      club: (k) => BL.models.STYLE === "R" ? { default: BL.heroBody.nunchaku(k.u).handle, rest: { x: 0.24, z: 0 }, carry: { x: 0.95, z: 0 } }
        : { voxels: handleVox(), palette: CHUK_PALETTE, rest: { x: 0.24, z: 0 }, carry: { x: 0.95, z: 0 } },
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
      tint: (k, palette) => palette.map((rgb, i) => twins.has(i) ? hexToRgb(twins.get(i)) : rgb),
      extras(k) {
        const u = k.u, origin = { x: -u, y: 0, z: -u }, turned = BL.models.STYLE === "R" ? BL.heroBody.nunchaku(u) : null;
        const geometry = turned ? turned.free : voxelGeometry(freeVox(), { unit: u, palette: CHUK_PALETTE, origin });
        k.parts.chuk = createNode({ position: { x: 0, y: turned ? turned.pivot : CHAIN_Y * u, z: 0 }, geometry, skins: { default: geometry } });
        if (turned) { k.parts.chuk.swing = turned.swing; k.parts.chuk.rotation.x = Math.PI - 0.38; }
        addChild(k.parts.club, k.parts.chuk);
        const trail = turned ? turned.pair : voxelGeometry(pairVox(), { unit: u, palette: CHUK_PALETTE, origin: { x: -u, y: -u, z: -u } });
        k.parts.chukTrail = [];
        for (let i = 0; i < CHUK_TRAIL; i++) {
          const ghost = createNode({ geometry: trail, visible: false });
          k.parts.chukTrail.push(ghost);
          addChild(k.parts.armR, ghost);
        }
        k.parts.jetpack = createNode({ position: { x: 0, y: -k.legH, z: 0 }, visible: false });
        k.parts.jetFlame = createNode({ geometry: voxelGeometry(flameVox(), { unit: u, palette: FLAME_PALETTE, origin: { x: -4.5 * u, y: 0, z: -u }, emissive: FLAME_GLOW }), visible: false });
        addChild(k.parts.jetpack, k.parts.jetFlame);
        addChild(k.root, k.parts.jetpack);
      }
    }
  });
})();
