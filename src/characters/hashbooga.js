(() => {
  "use strict";
  const BL = window.BL;
  const { makeVox, geometry, pushVert, face, box, merge, bevelBox, lathe, noShadow } = BL.models;
  const { createNode, addChild } = BL.scene;
  const letter = (side) => {
    const g = geometry(), ink = [140, 144, 150], rows = 9, tall = 1.0, cell = tall / rows, wide = 0.85, stem = 0.23, lean = 0.4;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1), y = (0.5 - t) * tall, shift = (0.5 - t) * lean;
      const mid = -wide / 2 + stem * 0.5 + (wide - stem) * t;
      const y0 = y - cell * 0.51, y1 = y + cell * 0.51;
      for (const [from, to] of [[-wide / 2, -wide / 2 + stem], [wide / 2 - stem, wide / 2], [mid - 0.17, mid + 0.17]]) {
        const z0 = -side * (from + shift), z1 = -side * (to + shift);
        const a = pushVert(g, 0, y0, z0), b = pushVert(g, 0, y0, z1), c = pushVert(g, 0, y1, z1), d = pushVert(g, 0, y1, z0);
        face(g, [a, b, c, d], ink);
        face(g, [a, d, c, b], ink);
      }
    }
    g.castShadow = false;
    g.depthOffset = true;
    return g;
  };

  const jointGeometry = (u) => merge(
    lathe({ profile: [[0.08 * u, -0.22 * u], [0.18 * u, -0.06 * u], [0.28 * u, 0.18 * u], [0.32 * u, 0.48 * u]], segments: 8, color: "#d4cbb6" }),
    lathe({ profile: [[0.32 * u, 0.22 * u], [0.36 * u, 0.38 * u], [0.34 * u, 1.55 * u], [0.3 * u, 1.7 * u]], segments: 8, color: "#6b4224" }),
    box({ w: 0.7 * u, h: 0.12 * u, d: 0.7 * u, color: "#4a2c16", offset: { y: 0.3 * u } }),
    lathe({ profile: [[0.3 * u, 1.65 * u], [0.32 * u, 1.9 * u], [0.4 * u, 3.5 * u], [0.48 * u, 5.4 * u], [0.5 * u, 5.9 * u]], segments: 8, color: "#f1ead8" }),
    box({ w: 0.08 * u, h: 4.5 * u, d: 0.04 * u, color: "#d4cbb6", offset: { x: 0.38 * u, y: 3.55 * u } }),
    lathe({ profile: [[0.5 * u, 5.7 * u], [0.56 * u, 5.95 * u], [0.5 * u, 6.18 * u], [0.4 * u, 6.28 * u]], segments: 8, color: "#555555" }),
    lathe({ profile: [[0.4 * u, 6.1 * u], [0.36 * u, 6.4 * u], [0.18 * u, 6.58 * u], [0, 6.72 * u]], segments: 8, color: "#ff5a1f", emissive: 0.85 }),
    box({ w: 0.2 * u, h: 0.16 * u, d: 0.2 * u, color: "#ff8a3d", emissive: 1, offset: { y: 6.42 * u } })
  );
  const puff = (u, color) => lathe({ profile: [[0, 0], [0.22 * u, 0.1 * u], [0.2 * u, 0.32 * u], [0.1 * u, 0.48 * u], [0, 0.55 * u]], segments: 6, color });
  const smokeGeometry = (u) => noShadow(merge(
    BL.models.moved(puff(u, "#c2c2c2"), 0.06 * u, 0, 0.05 * u),
    BL.models.moved(puff(0.82 * u, "#cccccc"), 0.22 * u, 0.48 * u, -0.1 * u),
    BL.models.moved(puff(0.62 * u, "#d8d8d8"), -0.08 * u, 0.95 * u, 0.16 * u)
  ));
  const at = (knots, t) => {
    const x = t < 0 ? 0 : t > 1 ? 1 : t;
    let i = 1;
    while (i < knots.length - 1 && x > knots[i][0]) i++;
    const a = knots[i - 1], b = knots[i];
    return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  };
  const WIDE = [[0, 1.56], [0.22, 1.78], [0.42, 1.55], [0.62, 1.34], [0.82, 1.28], [1, 1.22]];
  const FRONT = [[0, 1.14], [0.22, 1.28], [0.45, 1.16], [0.65, 1.22], [0.85, 1.16], [1, 1.06]];
  const BACK = [[0, 0.92], [0.22, 0.94], [0.55, 0.98], [1, 1]];
  const eggAt = (S, u, x, y, d) => {
    const p = S.lift([x, y, S.face(x, y, 1)], [0, 0, 1], d);
    const t = (p[1] - S.low) / (S.top - S.low), s = at(WIDE, t), fs = s * at(FRONT, t), cz = S.ring(p[1])[3];
    return { x: p[0] * s * u, y: p[1] * u, z: (cz + (p[2] - cz) * fs) * u };
  };
  BL.characters.add({
    handle: "hashbooga",
    joined: 1796507881,
    lastCommit: 1796507881,
    look: {
      build: "normal",
      height: 0.8,
      skin: "#dcae96",
      hair: "#dcae96",
      fur: "#b98470",
      eyeColor: "#1c1512",
      face: "none",
      bald: true,
      hairless: true,
      cleanShaven: true,
      noBrow: true,
      noFlaps: true,
      portrait: { min: [-1, -2, -1], max: [7, 7, 8] }
    },
    voice: {
      poke: "Oh. Hi. Ooga is here, I guess.",
      idle: [
        "Ooga is fine. Ooga is just resting his eyes.",
        "Nice day. Probably. Ooga has not checked.",
        "Shorts are comfy. That is the whole plan.",
        "One tear. Very small tear. Ooga is okay.",
        "Number go up, number go down. Ooga naps.",
        "Walk later. Sit now.",
        "Ooga is not sad. Ooga is just built like this.",
        "Round is a good shape. Ooga checked.",
        "Maybe snack. Maybe not. Ooga will see.",
        "Everything is okay. Mostly. Sort of."
      ]
    },
    dress: {
      torso(k, v) {
        const tee = k.color("#111111"), teeDk = k.color("#0a0a0a"), collar = k.color("#262626");
        const denim = k.color("#2b4a86"), denimDk = k.color("#213a6b");
        const belt = k.color("#1a1a1a"), buckle = k.color("#b8b8b8"), buckleDk = k.color("#8e8e8e");
        v.fill(0, 8, 0, 2, 0, 5, k.jit(denim, denimDk, 0.12));
        v.fill(0, 8, 4, 7, 0, 5, k.jit(tee, teeDk, 0.1));
        v.fill(2, 6, 7, 7, 5, 5, collar);
        v.fill(0, 8, 3, 3, 0, 5, belt);
        v.fill(3, 5, 3, 3, 5, 5, buckle);
        v.set(3, 3, 5, buckleDk);
        v.set(5, 3, 5, buckleDk);
      },
      gear(k) {
        const tee = k.color("#111111"), teeDk = k.color("#0a0a0a"), skin = k.skinJ;
        const denim = k.color("#2b4a86"), denimDk = k.color("#213a6b");
        const white = k.color("#eeeeee"), sole = k.color("#cfcfcf"), heel = k.color("#4a4d52");
        const arm = makeVox();
        arm.fill(-1, 3, 8, 10, -1, 3, k.jit(tee, teeDk, 0.1));
        arm.fill(-1, 3, 8, 8, -1, 3, teeDk);
        arm.fill(0, 2, 2, 7, 0, 2, skin);
        arm.fill(-1, 3, 0, 1, -1, 3, skin);
        const geo = k.vg(arm, { x: -1.5 * k.u, y: -11 * k.u, z: -1.5 * k.u });
        k.parts.armR.geometry = k.parts.armL.geometry = geo;
        const leg = makeVox();
        leg.fill(0, 3, 3, 3, 0, 3, skin);
        leg.fill(0, 3, 4, 4, 0, 3, k.jit(denim, denimDk, 0.12));
        leg.fill(0, 3, 2, 2, 0, 3, white);
        leg.fill(0, 3, 1, 1, 0, 5, white);
        leg.fill(0, 3, 0, 0, 0, 5, sole);
        leg.fill(0, 3, 1, 1, 0, 0, heel);
        const out = k.vg(leg, { x: -2 * k.u, y: -5 * k.u, z: -2.5 * k.u });
        k.parts.legR.geometry = k.parts.legL.geometry = out;
        for (const side of [-1, 1]) {
          addChild(k.parts[side < 0 ? "legR" : "legL"], createNode({
            position: { x: side * 1.7 * k.u, y: -5.75 * k.u, z: 0.3 * k.u },
            scale: { x: k.u, y: k.u, z: k.u },
            geometry: letter(side)
          }));
        }
      },
      skull(k, v) {
        const skin = k.skinJ;
        v.fill(0, 6, 0, 5, 0, 5, skin);
        v.fill(1, 5, 0, 1, 6, 6, skin);
        v.fill(-1, -1, 0, 2, 2, 5, skin);
        v.fill(7, 7, 0, 2, 2, 5, skin);
        v.fill(-1, -1, 0, 2, 6, 6, skin);
        v.fill(7, 7, 0, 2, 6, 6, skin);
        for (const x of [-1, 7]) v.fill(x, x, 3, 4, 2, 3, k.P.skinDk);
        for (const x of [0, 1, 2, 3, 4, 5, 6]) {
          v.del(x, 5, 0);
          v.del(x, 5, 1);
        }
        v.del(0, 4, 0);
        v.del(6, 4, 0);
        for (const cx of [1, 5]) v.fill(cx - 1, cx + 1, 6, 6, 3, 4, skin);
        return true;
      },
      eyes(k, v) {
        const lid = k.color("#c99a8a"), lidDk = k.color("#a77c6e"), bag = k.color("#b98470");
        const white = k.color("#e9dfd4"), dark = k.color("#1c1512");
        for (const cx of [1, 5]) {
          v.fill(cx - 1, cx + 1, 4, 5, 5, 5, lid);
          v.fill(cx - 1, cx + 1, 4, 4, 5, 5, lidDk);
          v.set(cx - 1, 3, 5, white);
          v.set(cx + 1, 3, 5, white);
          v.set(cx, 3, 5, dark);
          v.fill(cx - 1, cx + 1, 2, 2, 5, 5, bag);
          k.eyeCells.push([cx, 3]);
        }
        return true;
      },
      mark(k, v) {
        const lip = k.color("#b07a68"), lipDk = k.color("#8d5d4e"), tear = k.color("#99d6e8"), tearHi = k.color("#c9ecf5");
        v.fill(1, 5, 1, 1, 6, 6, lip);
        v.fill(1, 5, 0, 0, 6, 6, lipDk);
        v.set(0, 1, 5, lip);
        v.set(6, 1, 5, lip);
        v.fill(0, 0, 0, 2, 6, 6, tear);
        v.set(0, 2, 6, tearHi);
      },

      club(k) {
        return { default: jointGeometry(k.u), rest: { x: 0.5, z: 0 }, carry: { x: 0.95, z: 0 } };
      },
      extras(k) {
        const u = k.u, B = (w, h, d, color, x, y, z) => box({ w: w * u, h: h * u, d: d * u, color, offset: { x: x * u, y: y * u, z: z * u } });
        const cloth = "#2a2a2a", seam = "#3d3d3d", slit = "#141414";
        const fur = "#9a9a9e", furDk = "#7c7c82", pink = "#f2a5b5", blush = "#e88a9a", ink = "#1a1a1a";
        const parts = [
          B(2.05, 1.85, 0.12, cloth, 0, -0.08, 0.28),
          B(0.12, 1.85, 0.32, cloth, -0.965, -0.08, 0.16),
          B(0.12, 1.85, 0.32, cloth, 0.965, -0.08, 0.16),
          B(2.05, 0.12, 0.32, cloth, 0, -0.965, 0.16),
          B(2.12, 0.1, 0.05, seam, 0, 0.82, 0.35),
          B(2.12, 0.08, 0.05, seam, 0, -0.98, 0.35),
          B(0.08, 1.92, 0.05, seam, -1.02, -0.08, 0.35),
          B(0.08, 1.92, 0.05, seam, 1.02, -0.08, 0.35),
          B(1.72, 0.18, 0.08, slit, 0, 0.78, 0.22),
          bevelBox({ w: 0.95 * u, h: 0.85 * u, d: 0.85 * u, color: fur, bevel: 0.16 * u, offset: { y: 1.05 * u, z: 0.2 * u } }),
          B(0.32, 0.38, 0.14, furDk, -0.32, 1.52, 0.16),
          B(0.32, 0.38, 0.14, furDk, 0.32, 1.52, 0.16),
          B(0.2, 0.24, 0.08, pink, -0.32, 1.5, 0.26),
          B(0.2, 0.24, 0.08, pink, 0.32, 1.5, 0.26),
          B(0.14, 0.14, 0.08, ink, -0.2, 1.08, 0.6),
          B(0.14, 0.14, 0.08, ink, 0.2, 1.08, 0.6),
          B(0.16, 0.12, 0.1, blush, 0, 0.92, 0.64),
          B(0.3, 0.14, 0.24, fur, -0.48, 0.88, 0.5),
          B(0.3, 0.14, 0.24, fur, 0.48, 0.88, 0.5)
        ];
        for (const s of [-1, 1]) {
          parts.push(B(0.48, 0.05, 0.05, furDk, s * 0.46, 0.96, 0.66));
          parts.push(B(0.44, 0.05, 0.05, furDk, s * 0.44, 0.88, 0.66));
        }
        const node = createNode({ geometry: merge(...parts) });
        node.surface = true;
        addChild(k.parts.torso, node);
        addChild(k.parts.club, createNode({ position: { x: 0.04 * k.u, y: 6.9 * k.u, z: 0.04 * k.u }, geometry: smokeGeometry(k.u) }));
      },
      model(k, wear) {
        const u = k.u, body = wear(), S = BL.heroBody.trunk(!!k.traits.slim);
        const low = S.low, span = S.top - low, verts = body.torso.verts;
        const cap = at(WIDE, 1);
        body.armX *= cap < 1.3 ? 1.3 : cap;
        for (let i = 0; i < verts.length; i += 3) {
          const y = verts[i + 1] / u, t = (y - low) / span, s = at(WIDE, t), cz = S.ring(y)[3] * u;
          verts[i] *= s;
          verts[i + 2] = cz + (verts[i + 2] - cz) * (verts[i + 2] > cz ? s * at(FRONT, t) : at(BACK, t));
        }
        const p = eggAt(S, u, 2.15, 6.15, 0.12);
        for (const n of k.parts.torso.children) if (n.surface) {
          n.position.x = p.x;
          n.position.y = p.y;
          n.position.z = p.z;
        }
        return body;
      }
    }
  });
})();
