(() => {
  "use strict";
  const BL = window.BL;
  const { makeVox, voxelGeometry, bevelBox, merge, moved, turnedZ, geometry, pushVert, face } = BL.models;
  const { hexToRgb } = BL.math;
  const GREEN = "#1bcd6e", CHARCOAL = "#191919";
  const CLUB_PALETTE = ["#262a29", "#555d58", "#a5b3ae"].map(hexToRgb);

  const GRAPHITE = "#292c33", CREAM = "#e8debf";
  const JADE = "#16854d", DEEP_JADE = "#124632";

  // Sampled from the Hot Pixel Group website's logo-flame.svg.
  const FLAME = [
    ".................................",
    "................#................",
    "...............##................",
    "...............##................",
    "..............###................",
    "..............####...............",
    "..............#####..............",
    ".........#....######.............",
    ".........#.....#####.............",
    "..........#.....####.............",
    "..........#.....####.............",
    "..........##.....##..............",
    "..........##.....#...............",
    "..........###...##.......##......",
    "..........###...........##.......",
    "..........####.........##........",
    "..........####........###........",
    "..........#####......###......#..",
    ".........######.....####......#..",
    "........#######....#####.....###.",
    "........#######....#####....####.",
    ".......########...######....####.",
    "...#..#########..#######...####..",
    "..##.##########..########..####..",
    "..#############..########...##...",
    ".##############..########....#...",
    ".##############......#####...#...",
    ".#############........#####......",
    ".#############.........####......",
    ".############...........####.....",
    ".############............###.....",
    ".###########............#.###....",
    "###########.............#.###....",
    "##########..............##.##....",
    "#########...............######...",
    "#########...............######...",
    "########...............#######...",
    "#######............#..########...",
    "#######.............#.########...",
    "#######.............##########...",
    "######..............##########...",
    ".#####..............##########...",
    ".#####..............#########....",
    "..#####.............#########....",
    "..#####.............########.....",
    "...#####........#..#########.....",
    "....#####......############......",
    "....######################.......",
    "......###################........",
    ".......#################.........",
    ".........#############...........",
    "...........########.............."
  ];

  // The central upper-back panel is flat, with the ink just above its surface.
  const backTattoo = (u) => {
    const ink = geometry(), color = hexToRgb("#16623c"), pixel = 0.067 * u;
    const halfWidth = FLAME[0].length / 2;
    for (let row = 0; row < FLAME.length; row++) {
      const top = 7.28 * u - row * pixel;
      for (const run of FLAME[row].matchAll(/#+/g)) {
        const x = (halfWidth - run.index) * pixel, end = x - run[0].length * pixel;
        const z = -2.014 * u;
        face(ink, [pushVert(ink, end, top, z), pushVert(ink, x, top, z),
          pushVert(ink, x, top - pixel, z), pushVert(ink, end, top - pixel, z)], color);
      }
    }
    return ink;
  };

  // A white/cyan faceted fist: palm, four folded fingers and a crossing thumb.
  // Opaque facets keep the diamond readable in both renderers without a new material.
  const diamondFist = (u) => {
    const pieces = [];
    const gem = (x, y, z, w, h, d, color) => {
      const geo = bevelBox({
        w: w * u, h: h * u, d: d * u, bevel: Math.min(w, h, d) * u * 0.28,
        color, emissive: 0.15, offset: { x: x * u, y: y * u, z: z * u }
      });
      const [red, green, blue] = hexToRgb(color);
      const cool = [Math.round(red * 0.58), Math.round(green * 0.83), Math.round(blue * 0.96)];
      const facets = [];
      for (const face of geo.faces) {
        if (face.i.length !== 4) { facets.push(face); continue; }
        const [a, b, c, d] = face.i;
        facets.push({ i: [a, b, c], color: face.color, emissive: face.emissive });
        facets.push({ i: [a, c, d], color: cool, emissive: 0.12 });
      }
      geo.faces = facets;
      pieces.push(geo);
    };
    gem(0, 10.6, 0, 2.8, 2.6, 2.8, "#88dfff");
    gem(0, 13, 0, 5.8, 4.2, 3.8, "#e8eaf0");
    for (let i = 0; i < 4; i++) {
      const x = -2.1 + i * 1.4, y = i === 0 || i === 3 ? 14.8 : 15.2;
      gem(x, y, 1, 1.35, 2.4, 2.6, i % 2 ? "#d7f6ff" : "#a4e6ff");
      gem(x, y - 1.5, 2, 1.3, 1.4, 1.7, "#e8eaf0");
    }
    gem(2.5, 12.5, 1.1, 2, 2.6, 2.6, "#00c2ff");
    gem(1.5, 12.5, 2.3, 2.5, 1.6, 1.8, "#d7f6ff");
    return merge(...pieces);
  };

  BL.characters.add({
    handle: "hotpixelgroup",
    joined: 1790600000,
    lastCommit: 1790680000,
    display: "hotpixelgroup",
    github: "hotpixelgroup",
    look: {
      skin: "#a37453",
      hair: "#543b31",
      bald: true,
      noBrow: true,
      noPupils: true,
      fur: CHARCOAL,
      height: 1.08,
      eyeColor: "#ff801c",
      eyeGlow: 1,
      face: "nose",
      hatY: 9,
      portrait: { min: [-2, -2, -3], max: [8, 9, 8] }
    },
    voice: {
      poke: "Hot pixels, forged blocks.",
      idle: [
        "Proof of work never sleeps.",
        "The hardest stone yields to patience.",
        "Tick tock, next block.",
        "Stacking sats, pixel by pixel."
      ]
    },
    dress: {
      model(k) {
        const H = BL.heroBody, S = H.trunk(false), u = k.u;
        const body = H.build(k, {
          skin: k.traits.skin, torso: S.heights.slice(1).map(y => y > S.top ? k.traits.skin : CHARCOAL),
          legs: GRAPHITE, belt: { color: GRAPHITE },
          cuffs: { wrap: CHARCOAL, wrapDark: GRAPHITE, trim: DEEP_JADE },
          boot: { color: CHARCOAL, sole: JADE }
        });
        const cloth = geometry(), front = H.FRONT, rear = [0, 0, -1];
        // Cut each section at the trunk's own rings, including the raised chest.
        const along = [S.belt, ...S.heights.filter(y => y > S.belt && y < S.top), S.top];
        const strip = (y, sign) => {
          const t = (y - S.belt) / (S.top - S.belt);
          const centre = -2.55 + 5.02 * t;
          return [-0.87, -0.54, 0.87].map(dx => {
            const x = centre + dx;
            return [x, y, S.face(x, y, sign) + sign * (0.12 + S.beltOut(y))];
          });
        };
        for (const sign of [1, -1]) {
          const rows = along.map(y => strip(y, sign));
          for (let i = 1; i < rows.length; i++) for (let j = 0; j < 2; j++) {
            const a = rows[i - 1], b = rows[i];
            H.poly(cloth, [a[j], a[j + 1], b[j + 1], b[j]], j ? JADE : GREEN, sign > 0 ? front : rear);
          }
        }
        const topFront = strip(S.top, 1), topBack = strip(S.top, -1);
        for (let j = 0; j < 2; j++) H.poly(cloth, [topFront[j], topFront[j + 1], topBack[j + 1], topBack[j]],
          j ? JADE : GREEN, [0, 1, 0]);
        const hip = strip(S.belt, -1);
        const tip = [-3.75, -1.55, -3.24], fold = [-3.10, -0.75, -3.40];
        H.both(cloth, [hip[0], hip[1], fold, tip], GREEN, DEEP_JADE);
        H.both(cloth, [hip[1], hip[2], [-2.16, 0.05, -3.16], fold], JADE, DEEP_JADE);
        const buckleX = 1.55, buckleY = S.top - 1.16;
        const buckleZ = S.face(buckleX, buckleY, 1) + 0.28;
        const buckle = moved(turnedZ(bevelBox({ w: 1.66, h: 1.10, d: 0.24, color: GREEN }), -0.60),
          buckleX, buckleY, buckleZ);
        const slot = moved(turnedZ(bevelBox({ w: 1.15, h: 0.58, d: 0.12, color: DEEP_JADE }), -0.60),
          buckleX, buckleY, buckleZ + 0.13);
        // A cut-out in the vest shows the ink on the upper back.
        const backRows = S.heights.filter(y => y >= 4 && y <= S.top);
        for (let i = 1; i < backRows.length; i++) {
          const points = [];
          for (const [x, y] of [[-1.45, backRows[i - 1]],[1.45, backRows[i - 1]],[1.45, backRows[i]],[-1.45, backRows[i]]])
            points.push([x, y, S.face(x, y, -1) - 0.018]);
          H.poly(cloth, points, k.traits.skin, rear);
        }
        const ink = backTattoo(u);
        for (let i = 0; i < ink.verts.length; i += 3) {
          ink.verts[i + 2] = (S.face(ink.verts[i] / u, ink.verts[i + 1] / u, -1) - 0.030) * u;
        }
        body.torso = merge(body.torso, H.scaled(merge(cloth, buckle, slot), u), ink);
        const strap = geometry();
        H.loft(strap, [[-1.15, 1.81, 2.09, 0.55, 0, 0.05],[-1.70, 1.81, 2.09, 0.55, 0, 0.05]], CREAM);
        body.leg = merge(body.leg, H.scaled(strap, u));
        return body;
      },
      torso(k, v) {
        const black = k.color(CHARCOAL), seam = k.color(GRAPHITE);
        k.loin = [black, seam];
        v.fill(0, 8, 0, 2, 0, 5, black);
        v.fill(1, 7, 3, 7, 1, 4, black);
        v.fill(0, 8, 2, 2, 0, 5, seam);
        v.fill(2, 6, 4, 7, 1, 1, k.P.skin);
        v.fill(3, 5, 7, 7, 4, 4, k.P.skin);
      },
      club(k) {
        const v = makeVox(), u = k.u;
        v.fill(0, 0, -2, 10, 0, 0, 0);
        for (const y of [0, 4, 9]) {
          v.fill(-1, 1, y, y, -1, 1, 2);
          v.set(0, y + 1, 0, 1);
        }
        const handle = voxelGeometry(v, {
          unit: u, palette: CLUB_PALETTE, origin: { x: -u, y: -u, z: -u }
        });
        for (let i = 0; i < handle.verts.length; i += 3) {
          handle.verts[i] = (handle.verts[i] + 0.5 * u) * 0.48;
          handle.verts[i + 2] = (handle.verts[i + 2] + 0.5 * u) * 0.48;
        }
        const geo = merge(handle, moved(diamondFist(0.78 * u), 0, 2.17 * u, 0));
        // Swag keeps the crystal fist instead of replacing it with a gold club.
        return { voxels: v, default: geo, gold: geo,
          rest: { x: 0.58, z: 0.52 }, carry: { x: 0.55, z: 0.4 } };
      },
      crown(k, v) {
        // Step the bald crown in from the temples on the roster's seven-cell skull.
        for (const x of [0, 6]) for (const z of [0, 5]) v.del(x, 5, z);
        v.fill(1, 5, 6, 6, 1, 4, k.P.skin);
      },
      eyes(k, v) {
        const orange = k.color(k.traits.eyeColor), core = k.color("#ffd054");
        k.headEmissive = { [orange]: 1, [core]: 1 };
        k.lid = k.P.skinDk;
        for (const [outer, inner] of [[1, 2], [5, 4]]) {
          for (const x of [outer, inner]) {
            v.set(x, 3, 5, x === inner ? core : orange);
            k.eyeCells.push([x, 3]);
            v.set(x, 4, 6, k.P.hair);
          }
        }
        return true;
      },
      mark(k, v) {
        const stubble = k.color("#785a45"), shadow = k.color("#684c3d");
        for (const x of [0, 6]) {
          v.fill(x, x, 0, 0, 2, 5, stubble);
          v.set(x, 1, 4, stubble);
        }
        v.fill(1, 5, 0, 0, 6, 6, stubble);
        v.set(2, 0, 6, shadow);
        v.set(4, 0, 6, shadow);
        v.fill(2, 4, 1, 1, 6, 6, k.color("#805842"));

        if (k.traits.equipmentBare) return;
        const cloth = k.color(CHARCOAL), fold = k.color("#101010"), edge = k.color("#343434");
        // The kerchief crests over the nose and drops to a point below the chin.
        v.fill(0, 6, 1, 2, 6, 6, cloth);
        v.fill(1, 5, 0, 0, 6, 6, cloth);
        v.fill(2, 4, -1, -1, 6, 6, edge);
        v.set(3, -2, 6, cloth);
        v.fill(2, 4, 1, 2, 7, 7, cloth);
        v.set(3, 3, 6, edge);
        v.set(3, 2, 7, edge);
        v.set(3, 0, 7, fold);
        for (const x of [0, 6]) {
          v.set(x, 1, 6, edge);
          v.set(x === 0 ? 1 : 5, 0, 6, edge);
          // The tie passes under each ear and rises again at the nape.
          v.fill(x, x, 1, 2, 4, 5, cloth);
          v.fill(x, x, 1, 1, 2, 3, fold);
          v.fill(x, x, 2, 2, 0, 1, cloth);
        }
        v.fill(0, 6, 2, 2, 0, 0, cloth);
        v.fill(2, 3, 2, 3, -1, -1, fold);
        v.fill(2, 3, 2, 2, -2, -2, edge);
        // Two ends emerge from opposite sides of the knot, with one hanging lower.
        v.fill(2, 4, 1, 1, -2, -2, cloth);
        v.fill(4, 5, 0, 0, -2, -2, cloth);
        v.set(5, -1, -2, edge);
        v.fill(1, 2, 1, 1, -3, -3, cloth);
        v.set(1, 0, -3, edge);
      },
      gear(k) {
        if (BL.models.STYLE === "R") return;
        const { u, parts } = k;
        const plate = (x, y, z, w, h, d, color, angle = 0) => {
          const geo = bevelBox({ w: w * u, h: h * u, d: d * u, color });
          if (angle) turnedZ(geo, angle);
          return moved(geo, x * u, y * u, z * u);
        };

        // A single length of folded cloth crosses the chest, turns over the
        // bare left shoulder and trails behind the opposite hip.
        const sash = geometry();
        const folds = [
          [[-4.65, 0.4, 2.45], [-4.18, 1.6, 3.40], [-4.35, 3.4, 2.70]],
          [[-2.20, 1.2, 3.26], [-2.50, 2.8, 3.58], [-3.74, 4.0, 3.16]],
          [[0.35, 3.6, 2.30], [-0.15, 4.8, 2.66], [-1.62, 5.9, 2.26]],
          [[4.38, 7.2, 2.18], [3.68, 7.9, 2.55], [2.00, 8.1, 2.18]],
          [[4.94, 7.8, -1.55], [3.74, 8.40, -1.85], [2.03, 8.18, -1.85]],
          [[4.90, 4.5, -2.63], [3.05, 5.20, -3.43], [1.69, 5.5, -2.60]],
          [[1.85, 0.8, -3.63], [0.38, 1.9, -4.34], [-1.53, 2.3, -3.63]],
          [[-2.0, -3.8, -4.22], [-3.20, -2.55, -5.04], [-4.75, -1.75, -4.32]]
        ].map(row => row.map(([x, y, z]) => pushVert(sash, x * u, y * u, z * u)));
        for (let i = 1; i < folds.length; i++) {
          for (let j = 0; j < 2; j++) {
            const quad = [folds[i - 1][j], folds[i][j], folds[i][j + 1], folds[i - 1][j + 1]];
            face(sash, quad, hexToRgb(j ? JADE : GREEN));
            face(sash, quad.slice().reverse(), hexToRgb(DEEP_JADE));
          }
        }
        parts.torso.geometry = merge(parts.torso.geometry, sash, backTattoo(u),
          plate(2.72, 6.91, 2.66, 1.70, 1.53, 0.36, GREEN, -0.43),
          plate(2.72, 6.91, 2.87, 1.10, 0.88, 0.15, DEEP_JADE, -0.43)
        );

        // Dress the shared voxel limbs at their native shoulder and hip pivots.
        const cuff = plate(0, -7.6, 0, 3.35, 1.18, 3.35, CHARCOAL);
        const trouser = k.color(CHARCOAL), boot = k.color(GRAPHITE), sole = k.color(DEEP_JADE);
        for (const side of [-1, 1]) {
          const right = side < 0;
          const arm = right ? parts.armR : parts.armL;
          arm.geometry = merge(arm.geometry, cuff);
          const v = makeVox();
          v.fill(0, 3, 2, 4, 0, 3, trouser);
          v.fill(0, 3, 1, 1, 0, 5, boot);
          v.fill(0, 3, 0, 0, 0, 5, sole);
          v.fill(0, 3, 1, 1, 4, 5, k.color(JADE));
          v.fill(1, 2, 2, 2, 4, 4, k.color(GREEN));
          const shoe = k.vg(v, { x: -2 * u, y: -5 * u, z: -2.5 * u });
          if (right) parts.legR.geometry = merge(shoe,
            plate(0, -1.0, -0.5, 4.16, 0.83, 4.16, CREAM),
            plate(-1.16, -1.0, 1.65, 0.95, 0.86, 0.24, GRAPHITE));
          else parts.legL.geometry = shoe;
        }
      }
    }
  });
})();
