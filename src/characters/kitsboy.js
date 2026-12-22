(() => {
  "use strict";
  const BL = window.BL;
  const { box, merge } = BL.models;
  const { createNode, addChild } = BL.scene;
  const HAIR = "#3a2a22";
  const HAIR_DK = "#241812";
  const ORANGE = "#f7931a";
  const ORANGE_DK = "#d97812";
  const HEEL = "#141418";
  const BAND = "#f6e4ee";
  const HOOP = "#f0d5e2";
  BL.characters.add({
    handle: "kitsboy",
    display: "Kimi of giveabit.io",
    joined: 1795225375,
    lastCommit: 1795225375,
    look: {
      build: "slim",
      skin: "#c48474",
      hair: HAIR,
      eyeColor: "#ff9a12",
      eyeGlow: 1,
      eyeSize: 1.28,
      face: "nose",
      height: 1
    },
    voice: {
      poke: "Hi, I'm Kimi — Cam's rep. Come see what we're building: giveabit.io",
      idle: [
        "Give a bit. Change a lot. giveabit.io",
        "Small gifts, real impact — have a look at giveabit.io",
        "Bitcoin-powered giving, no fuss: giveabit.io",
        "Everyone's welcome at giveabit.io",
        "Video lives at giveabit.io. Come watch.",
        "Fix the money, fix the world!",
        "Give A Bit is a mecca for free thinkers!",
        "Bitcoin has no top because fiat has no bottom.",
        "One Bitcoin equals one Bitcoin!",
        "Max Keiser is my Grandpa?",
        "Yellow keeps sending me feet pics."
      ]
    },
    dress: {
      torso(k, v) {
        const cloth = k.color(ORANGE), deep = k.color(ORANGE_DK);
        v.fill(0, 8, 0, 2, 0, 5, cloth);
        v.fill(0, 8, 3, 3, 0, 5, k.skinJ);
        v.fill(0, 8, 4, 6, 0, 3, cloth);
        v.fill(0, 1, 4, 6, 4, 5, cloth);
        v.fill(7, 8, 4, 6, 4, 5, cloth);
        v.fill(2, 6, 4, 4, 4, 5, deep);
        v.fill(2, 3, 5, 5, 4, 5, cloth);
        v.fill(5, 6, 5, 5, 4, 5, cloth);
        v.fill(3, 5, 5, 7, 4, 5, k.skinJ);
        for (const x of [0, 1, 7, 8]) v.fill(x, x, 7, 7, 0, 5, cloth);
        k.loin = [cloth, deep];
      },
      model(k) {
        const H = BL.heroBody;
        return H.build(k, {
          slim: true,
          skin: "#c48474",
          torso: [ORANGE, null, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, ORANGE, null, null],
          skirt: [[5.4, ORANGE, ORANGE_DK, 0.06]],
          boot: {
            color: HEEL,
            sole: "#1c1c20",
            shaft: false,
            detail(g, B) {
              const f = B.foot[0], back = f[5] - f[2] + 0.35, y = -7;
              H.loft(g, [[y - 1.7, 0.22, 0.28, 0.06, 0, back], [y - 0.05, 0.28, 0.34, 0.06, 0, back]], HEEL);
            }
          }
        });
      },
      gear(k) {
        k.parts.club.visible = false;
      },
      headgear(k) {
        const loop = (r, t, color) => {
          const bits = [];
          for (let i = 0; i < 8; i++) {
            const a = i / 8 * Math.PI * 2;
            bits.push(box({ w: t * 2.2, h: t * 2.2, d: t, color, offset: { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0 } }));
          }
          return merge(...bits);
        };
        const collar = () => {
          const bits = [];
          for (let i = 0; i < 10; i++) {
            const a = i / 10 * Math.PI * 2;
            bits.push(box({ w: 0.035, h: 0.04, d: 0.035, color: BAND, offset: { x: Math.cos(a) * 0.11, y: 0, z: Math.sin(a) * 0.09 } }));
          }
          return merge(...bits);
        };
        for (const side of [-1, 1]) {
          addChild(k.parts.head, createNode({
            geometry: loop(0.07, 0.016, HOOP),
            position: { x: side * 0.26, y: -0.06, z: 0.1 },
            rotation: { x: 0, y: 0, z: 0 }
          }));
        }
        addChild(k.parts.head, createNode({
          geometry: collar(),
          position: { x: 0, y: -0.02, z: 0.02 },
          rotation: { x: 0, y: 0, z: 0 }
        }));
        addChild(k.parts.head, createNode({
          geometry: box({ w: 0.26, h: 0.035, d: 0.02, color: HAIR }),
          position: { x: 0, y: 0.24, z: 0.14 },
          rotation: { x: 0, y: 0, z: 0 }
        }));
        for (const side of [-1, 1]) {
          addChild(k.parts.head, createNode({
            geometry: box({ w: 0.04, h: 0.28, d: 0.03, color: side < 0 ? HAIR : HAIR_DK }),
            position: { x: side * 0.18, y: -0.02, z: 0.06 },
            rotation: { x: 0, y: 0, z: 0 }
          }));
        }
      }
    }
  });
})();
