// Survey masses for the walkthrough. A footprint and its collision come from the same row.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, M = BL.models;
  const { sites, bridges, bounds, isPath, destinations } = BL.btcuLayout;
  const { bank, golf, stadium, onBridge, WATER, DECK } = BL.btcuTerrain;
  const colors = ["#a45038", "#934035", "#b56445", "#bd7753"];
  const box = (w, h, d, color, x, y, z) => M.box({ w, h, d, color, offset: { x, y, z } });
  const put = (root, geometry, x, y, z, yaw = 0) => {
    const node = S.createNode({ geometry, position: { x, y, z }, rotation: { x: 0, y: yaw, z: 0 }, sightHidden: true });
    S.addChild(root, node);
    return node;
  };
  const sign = (root, title, x, y, z, yaw, height) => {
    const plate = BL.factoryModels.label(title, "", { height, keep: false });
    put(root, plate.back, x, y, z, yaw);
    put(root, plate.face, x, y, z, yaw);
  };
  const mass = (w, h, d, color, rise) => {
    const parts = [
      box(w, h + 3, d, color, 0, (h - 3) / 2, 0),
      box(w + 0.5, 1, d + 0.5, "#d7bb93", 0, h - 0.5, 0),
      box(w + 0.3, 0.7, d + 0.3, "#856455", 0, 0.35, 0)
    ];
    // Stepped slate silhouettes distinguish the large halls across the green.
    for (let i = 0; i < 6; i++) parts.push(box(w * (1 - i / 6) + 1, rise / 6, d + 1, "#465264", 0, h + (i + 0.5) * rise / 6, 0));
    return M.merge(...parts);
  };
  const bridge = () => {
    const parts = [box(14, 1, 86, "#b99772", 0, -0.5, 0), box(12, 0.08, 86, "#ebcea1", 0, 0.04, 0)];
    for (const side of [-1, 1]) {
      parts.push(box(0.55, 1, 84, "#a47f60", side * 6.65, 0.5, 0),
        box(0.8, 0.21, 84, "#ead4ad", side * 6.65, 1.08, 0));
      for (let z = -40; z <= 40; z += 10) parts.push(box(1, 1.5, 1, "#d7b48d", side * 6.65, 0.75, z));
      parts.push(box(14, 7, 5, "#9e7859", 0, -4, side * 15));
    }
    return M.merge(...parts);
  };
  const court = () => {
    const parts = [box(18, 0.15, 36, "#538779", 0, 0, 0)];
    for (const side of [-1, 1]) {
      parts.push(box(0.15, 0.04, 24, "#f7efcd", side * 5.5, 0.09, 0),
        box(11, 0.04, 0.15, "#f7efcd", 0, 0.09, side * 12));
    }
    return M.merge(...parts);
  };
  function* buildSteps() {
    const land = yield* BL.btcuTerrain.buildSteps();
    const { root, groundAt, heightAt, slice } = land;
    // Bucket the blockout's static obstacles. A walk step needs only its destination cell.
    const blocks = new Map(), cell = (x, z) => Math.floor(x / 30) + Math.floor(z / 30) * 100;
    const block = (x, z, w, d, top) => {
      const item = { x, z, hw: w / 2, hd: d / 2, top };
      for (let i = Math.floor((x - w / 2 - 2) / 30); i <= Math.floor((x + w / 2 + 2) / 30); i++)
        for (let j = Math.floor((z - d / 2 - 2) / 30); j <= Math.floor((z + d / 2 + 2) / 30); j++) {
          const key = i + j * 100;
          if (!blocks.has(key)) blocks.set(key, []);
          blocks.get(key).push(item);
        }
    };
    const solid = (x, z, radius, y) => {
      const list = blocks.get(cell(x, z));
      if (list) for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (y < b.top && Math.abs(x - b.x) < b.hw + radius && Math.abs(z - b.z) < b.hd + radius) return b;
      }
      return null;
    };
    const walkable = (ax, az, x, z, feet, height, actor) => {
      const r = actor?.bodyRadius || 0.4;
      if (x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r) return false;
      if (solid(x, z, r, -Infinity)) return false;
      for (let i = 0; i < bridges.length; i++) {
        const dx = x - bridges[i][0], dz = z - bridges[i][1];
        if (Math.abs(dx + dz) < 42 * Math.SQRT2 && Math.abs(Math.abs(dx - dz) * Math.SQRT1_2 - 6.65) < 0.5 + r) return false;
      }
      return onBridge(x, z, r) || heightAt(x, z) >= WATER + 0.25;
    };
    for (const [i, site] of sites.entries()) {
      const [name, x, z, w, d, h] = site, y = groundAt(x, z);
      if (!h) {
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const sx = x + a * w / 2, sz = z + b * d / 2;
          put(root, box(0.5, 2, 0.5, "#ecb456", 0, 1, 0), sx, groundAt(sx, sz), sz);
        }
        continue;
      }
      const rise = Math.min(h * 0.52, w * 0.32);
      put(root, mass(w, h, d, colors[i % colors.length], rise), x, y, z);
      block(x, z, w, d, y + h + rise);
      const east = x < -100, north = z > 400;
      sign(root, name, east ? x + w / 2 + 0.4 : x, y + Math.min(h / 2, 7),
        east ? z : z + (north ? -1 : 1) * (d / 2 + 0.4), east ? Math.PI / 2 : north ? Math.PI : 0, h > 16 ? 4.6 : 3.2);
      yield* BL.buildTasks.pause(slice);
    }
    const span = bridge();
    for (const [x, z] of bridges) put(root, span, x, DECK, z, Math.PI / 4);
    const tennis = court();
    for (let i = 0; i < 4; i++) put(root, tennis, 623 + i * 22, groundAt(623 + i * 22, -164), -164);
    // The fountain and four empty plinths mark the axes, without choosing any likenesses.
    const fountain = M.merge(
      M.lathe({ profile: [[11, 0], [11, 0.8], [0, 0.8]], color: "#dcc293", segments: 32 }),
      M.lathe({ profile: [[10, 0.81], [0, 0.81]], color: "#60b8c4", segments: 32 }),
      M.lathe({ profile: [[2, 0.8], [1, 3], [4, 3.8], [0, 3.8]], color: "#59978a", segments: 16 }));
    put(root, fountain, 0, groundAt(0, 138), 138);
    block(0, 138, 22, 22, groundAt(0, 138) + 4);
    for (const x of [-49, 49]) for (const z of [74, 201]) {
      put(root, box(4, 2, 4, "#d7bb93", 0, 1, 0), x, groundAt(x, z), z);
      block(x, z, 4, 4, groundAt(x, z) + 2);
    }
    for (const x of [-9, 9]) {
      put(root, mass(6, 12, 6, "#984535", 3), x, groundAt(x, 278), 278);
      block(x, 278, 6, 6, groundAt(x, 278) + 15);
    }
    put(root, box(13, 3, 3, "#913f32", 0, 0, 0), 0, groundAt(0, 278) + 10, 278);
    for (const side of [-1, 1]) sign(root, side > 0 ? "₿TCU" : "₿IFRÖST", 0, groundAt(0, 278) + 10,
      278 + side * 1.6, side > 0 ? 0 : Math.PI, 2.5);
    // Low wayfinding boards on the verge, clear of the centre line and cycle loop.
    for (const [x, z, yaw, text] of [
      [8, 244, 0, "↑ Library    ↗ Gambit Hall"],
      [-8, 244, 0, "← Golf valley    ↑ College Hall"],
      [17, 286, 0, "Town via College Bridge →"],
      [215, 191, -Math.PI / 2, "← Athletics    Town ↗"],
      [439, 392, -Math.PI / 2, "High Street ↑"]
    ]) {
      const y = groundAt(x, z);
      put(root, box(0.25, 2.2, 0.25, "#6a4931", 0, 1.1, 0), x, y, z);
      sign(root, text, x, y + 2.2, z, yaw, 1.35);
      block(x, z, 0.3, 0.3, y + 2.7);
    }
    // A sightline down the centre stays clear all the way to the library.
    const random = BL.math.mulberry32(1251);
    const tree = (x, z) => {
      const scale = 2.4 + 1.8 * random();
      const node = put(land.tileAt(x, z), BL.hubModels.tree(Math.floor(random() * 4)), x, groundAt(x, z) - 0.2, z, random() * 6.28);
      node.scale.x = node.scale.y = node.scale.z = scale;
      block(x, z, scale * 0.5, scale * 0.5, groundAt(x, z) + 2 * scale);
    };
    for (const x of [-90, 91]) for (let z = 65; z < 265; z += 24) if (!isPath(x, z, 5)) tree(x, z);
    for (let n = 0; n < 1800; n++) {
      const x = random() * 1770 - 885, z = random() * 1170 - 585;
      if (z < -290 || random() < 0.37) {
        const clear = Math.abs(bank(x, z)) > 37 && stadium(x, z) > 1.35 && !golf(x, z) && !isPath(x, z, 8)
          && !(x > -265 && x < 220 && z > -102 && z < 321) && !(x > 590 && x < 730 && z > -205 && z < -100)
          && !sites.some(([, sx, sz, w, d]) => Math.abs(x - sx) < w / 2 + 10 && Math.abs(z - sz) < d / 2 + 10)
          && !solid(x, z, 3, -Infinity);
        if (clear) tree(x, z);
      }
      if ((n & 63) === 0) yield* BL.buildTasks.pause(slice);
    }
    const presets = {};
    for (const [name, [, x, z, dist]] of Object.entries(destinations)) {
      presets[name] = { target: { x, z, y: groundAt(x, z) }, yaw: -0.2, pitch: 0.82, dist };
    }
    return { root, groundAt, walkable, solid, presets, tiles: land.tiles };
  }
  BL.btcuModels = { buildSteps };
})();
