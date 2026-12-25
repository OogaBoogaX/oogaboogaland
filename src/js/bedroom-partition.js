// Fixed inner threshold. The controller owns both moving gates' collision, admission and sound.
// The centre stays clear of furniture. The two side walls and pockets fit the standard island frame.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const colors = { timber: "#8e4a2c", bronze: "#346463", stone: "#635965" };
  const brass = "#f7b44e", dark = "#36282a";
  const piece = (x, y, z, w, h, d, color, emissive = 0.16) =>
    box({ w, h, d, color, emissive, offset: { x, y, z } });
  // Both faces use the same mesh. Keep the middle free for the controller's LifeHash mount.
  const face = (style, width, height) => {
    const trim = style.trim || brass, base = style.color || colors[style.material];
    const parts = [], half = width / 2, middle = height / 2;
    const vertical = style.material === "timber", n = vertical ? 14 : style.material === "stone" ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      parts.push(vertical ? piece(width * f - half, middle, 0, width / n - 0.009, height, 0.06, base)
        : piece(0, height * f, 0, width, height / n - 0.012, 0.06, base));
    }
    for (const s of [-1, 1]) {
      const x = s * (half - 0.22);
      parts.push(piece(x, middle, 0.055, 0.16, height, 0.057, dark),
        piece(x, middle, 0.088, 0.04, height, 0.015, trim, 0.32));
      for (const t of [-1, 1]) {
        if (style.studs) for (let i = 0; i < 4; i++)
          parts.push(piece(x, middle + t * (0.53 + 0.32 * i), 0.108, 0.1, 0.1, 0.04, trim, 0.4));
        if (style.pattern === "steps") for (let i = 0; i < 6; i++) {
          parts.push(piece(s * (0.09 + i * 0.18), middle + t * (1.22 - i * 0.18), 0.052, 0.18, 0.18, 0.04, dark),
            piece(s * (0.09 + i * 0.18), middle + t * (1.22 - i * 0.18), 0.08, 0.12, 0.12, 0.03, trim, 0.45));
        }
      }
      if (style.pattern === "bands") for (const y of [0.83, 1.41])
        parts.push(piece(0, middle + s * y, 0.06, width - 0.55, 0.08, 0.05, trim));
    }
    return noShadow(merge(...parts));
  };
  const create = (root, room, partition, solids) => {
    const depth = BL.bedroomDesign.partitionDepth(room), half = room.corridorWidth / 2, height = room.height;
    const yaw = -room.angle, x = room.x + Math.sin(yaw) * depth, z = room.z + Math.cos(yaw) * depth;
    const group = createNode({ position: { x, y: room.floor, z }, rotation: { x: 0, y: yaw, z: 0 } });
    const parts = [], sides = [], span = room.width / 2 - half + 0.18, base = colors[partition.material];
    const at = room.radius - depth, thickness = 2 * BL.bedroomDesign.partitionHalf;
    const front = at - thickness / 2, back = at + thickness / 2;
    const wallClear = (across, y, along, dx, dy, dz, radius) => {
      const clear = BL.terrain.segmentBoxClear;
      return clear(across, y - radius, along, dx, dy, dz, radius, 2 * radius,
        -half - span, room.floor, front, -half, room.ceiling, back)
        && clear(across, y - radius, along, dx, dy, dz, radius, 2 * radius,
          half, room.floor, front, half + span, room.ceiling, back);
    };
    for (const s of [-1, 1]) {
      const centre = s * (half + span / 2);
      sides.push(piece(centre, height / 2, 0, span, height, thickness, base));
      // Leave a hollow pocket between the two skins for the moving panel.
      for (const t of [-1, 1]) {
        parts.push(piece(centre, height / 2, t * 0.32, span, height, 0.12, base),
          piece(s * (half + 0.1), height / 2, t * 0.4, 0.2, height, 0.12, dark),
          piece(s * (half + 0.09), height / 2, t * 0.47, 0.04, height, 0.035, brass));
        for (const y of [0.24, height - 0.24]) {
          parts.push(piece(centre, y, t * 0.4, span, 0.24, 0.12, dark),
            piece(centre, y, t * 0.468, span, 0.046, 0.035, brass));
        }
      }
    }
    const walls = createNode({ geometry: merge(...parts) });
    walls.geometry.collisionGeometry = merge(...sides);
    addChild(group, walls);
    let panel = null;
    if (partition.door) {
      const width = room.corridorWidth + 0.19;
      const geometry = face(partition.door, width, height);
      panel = createNode({ geometry: noShadow(piece(0, height / 2, 0, width, height, 0.12, dark)) });
      // The sliding panel is wider than the pocket in a standard room.
      const edge = half + 0.01;
      geometry.clipSlab = panel.geometry.clipSlab = new Float32Array([
        Math.cos(room.angle) / edge, 0, Math.sin(room.angle) / edge, 0
      ]);
      // Canvas sorts each skin at its centre. Order the planks, rails and trim by their
      // local relief instead of their screen depth, even looking down at the threshold.
      const centre = createNode({ position: { x: 0, y: height / 2, z: 0 } });
      addChild(panel, centre);
      panel.layerAnchor = centre;
      for (const f of panel.geometry.faces) f.layer = 0;
      const v = geometry.verts;
      for (let i = 1; i < v.length; i += 3) v[i] -= height / 2;
      for (const f of geometry.faces) {
        let z = 0;
        for (const i of f.i) z += v[i * 3 + 2];
        f.layer = Math.round(1000 * z / f.i.length);
      }
      for (const s of [-1, 1]) addChild(panel, createNode({ geometry,
        position: { x: 0, y: height / 2, z: s * 0.065 },
        rotation: { x: 0, y: s < 0 ? Math.PI : 0, z: 0 } }));
      addChild(group, panel);
    }
    addChild(root, group);
    // A private editor builds the same geometry without a world prop registry.
    solids?.add(walls);
    return { group, panel, depth, half, wallClear, airlock: !!partition.airlock,
      pose(slide) {
        panel.position.x = -(room.corridorWidth + 0.19) * slide;
        panel.visible = slide < 1;
      },
      dispose() { solids?.remove(walls); removeChild(root, group); } };
  };
  BL.bedroomPartition = { face, create };
})();
