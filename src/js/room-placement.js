// Shared by the Worker and the private editor. Coordinates are in metres
// in the room frame. Yaw is in degrees. Child meshes share one stable ID.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const home = {
    worktop: { x: -3.12, z: 1.5, yaw: 0 }, rug: { x: 0, z: -1.38, yaw: 0 },
    bed: { x: 2.375, z: 2.625, yaw: 0 }, cabinet: { x: -3.5, z: -1.55, yaw: 0 },
    fireplace: { x: 3.12, z: -1.05, yaw: 0 },
    sofa: { x: -2.42, z: -3.75, yaw: 0 }, rocker: { x: 1.89, z: -3.57, yaw: 20.63 }
  };
  // The inner threshold sits 4.02 m from centre, except on the short B1
  // approaches at radius 21. Keep these defaults out of the saved overrides
  // so a move to a different corridor resolves its own furniture positions.
  const compact = new Set(["3.434562,-12.5,17.669289", "-10.065472,-12.5,14.922676", "B1-10", "B1-11", "B1-12", "B1-13", "10.065472,-12.5,14.922676", "-3.434562,-12.5,17.669289"]);
  const partitioned = { ...home, sofa: { x: -2.42, z: -3.02, yaw: 0 }, rocker: { x: 1.86, z: -2.96, yaw: 0 },
    cabinet: { x: -3.5, z: -1.13, yaw: 0 } };
  const vestibule = { ...home, rocker: { x: 2.1, z: -3.65, yaw: 0 }, cabinet: { x: -3.5, z: 0.25, yaw: 0 },
    worktop: { x: -3.12, z: 2.84, yaw: 0 }, fireplace: { x: 3.12, z: 0.31, yaw: 0 },
    bed: { x: 2, z: 3.25, yaw: -90 }, rug: { x: 0, z: 1, yaw: 0 } };
  // In HQ 2, +x points north and the entrance is on the west (-z) wall.
  // The firebox backing meets the stone. Only the trim projects into the room.
  const study = { ...home, rug: { x: -2.3, z: 0, yaw: 0 }, worktop: { x: 2.43, z: 3.49, yaw: 100 },
    bed: { x: 2.51, z: 1.58, yaw: -104.6 }, sofa: { x: 2.66, z: -.39, yaw: -86.4 },
    fireplace: { x: 2.44, z: -4.19, yaw: 90 } };
  const mantelScale = .75;
  const defaults = (layout, key, simple) => layout?.architecture?.partition ? compact.has(key) ? vestibule : partitioned :
    simple ? study : home;
  // Half extents and handle elevation. The cabinet's pivot is on its back.
  const bounds = {
    worktop: { name: "Writing desk", w: 0.42, d: 1.24, y: 0.91 },
    rug: { name: "Rug", w: 1.48, d: 1.68, y: 0.016 },
    bed: { name: "Bed", w: 0.84, d: 1.34, y: 0.245 },
    cabinet: { name: "Bookcase and cabinet", w: 0.34, d: 1.325, y: 1.2, offset: 0.28 },
    fireplace: { name: "Fireplace", w: 0.55, d: 1.39, y: 1.91, offset: -0.1 },
    sofa: { name: "Sofa", w: 1.1, d: 0.5, y: 0.56 },
    rocker: { name: "Rocking chair", w: 0.53, d: 0.51, y: 0.58 }
  };
  const studyBounds = { ...bounds,
    rug: { ...bounds.rug, w: 1.2, d: 3.3 },
    worktop: { name: "Laptop table", w: .42, d: .77, y: .56 },
    bed: { name: "Sleeping beanbag", w: .80, d: .82, y: .42 },
    sofa: { name: "Guest beanbag", w: .80, d: .82, y: .42 },
    fireplace: { ...bounds.fireplace, w: .16, d: 1.32 * mantelScale, y: 1.63 } };
  const dimensions = (id, simple) => (simple ? studyBounds : bounds)[id];
  const present = (layout, id, simple) => typeof id === "string" && Object.hasOwn(home, id) && !!layout?.palette &&
    (!simple || id !== "cabinet" && id !== "rocker") &&
    (id !== "worktop" || layout.furniture !== "none") && (id !== "rug" || layout.rug !== "none");
  const name = (id, layout, simple) => id === "worktop" && layout.furniture === "console" ? "Console" : dimensions(id, simple).name;
  const place = (node, p) => {
    node.position.x = p.x;
    node.position.z = p.z;
    node.rotation.y = p.yaw * Math.PI / 180;
  };
  const position = (pieces, id, p) => {
    const use = pieces.interiors;
    if (id === "worktop") {
      if (use?.placeWorktop?.(p) === false) return;
    } else if (use?.furnitureNodes?.[id] && use.placeFurniture(id, p) === false) return;
    if (pieces[id]) {
      place(pieces[id], p);
      if (id === "bed" && !use?.sleepingBag) pieces.bed.rotation.y += Math.PI;
    }
  };
  const same = (a, b) => a.x === b.x && a.z === b.z && a.yaw === b.yaw;
  // Test oriented rectangles in both local frames. Clear standing areas
  // may overlap one another, but a solid cannot take a seat's exit.
  const separate = (a, b) => {
    const x = b.x - a.x, z = b.z - a.z;
    const c = Math.abs(a.c * b.c + a.s * b.s), s = Math.abs(a.s * b.c - a.c * b.s);
    // Touching the edge of an exit is valid, including after rotation.
    return Math.abs(x * a.c - z * a.s) >= a.w + c * b.w + s * b.d - 1e-6 ||
      Math.abs(x * a.s + z * a.c) >= a.d + s * b.w + c * b.d - 1e-6;
  };
  // A standing Ooga needs a circular footprint. A square would reject the
  // open corner between the rocker and the hearth.
  const clear = (a, b) => {
    if (a.access && b.access) return true;
    if (a.access && a.w === a.d) return !covers(b, a.x, a.z, a.w);
    if (b.access && b.w === b.d) return !covers(a, b.x, b.z, b.w);
    return separate(a, b) || separate(b, a);
  };
  const footprint = (id, p, layout, simple) => {
    const a = p.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const { w, d, offset = 0 } = dimensions(id, simple);
    const parts = [];
    const add = (x, z, w, d, access = false) => parts.push({
      x: p.x + c * x + s * z, z: p.z - s * x + c * z, c, s, w, d, access
    });
    add(offset, 0, w, d);
    if (id === "worktop" && simple) add(.92, -.87, .33, .33, true);
    else if (id === "worktop") {
      if (layout.furniture === "writing-desk") {
        add(1.12, -0.27, 0.42, 0.42);
        add(2.05, -0.27, 0.32, 0.32, true);
      } else add(0.64, -0.73, 0.23, 0.27, true);
      add(0.64, 0.73, 0.23, 0.27, true);
    } else if (simple && (id === "bed" || id === "sofa")) {
      add(0, 1.16, .32, .32, true);
      if (id === "bed") add(.87, 1.16, .34, .34, true);
    } else if (id === "bed") {
      add(-1.225, 0, 0.34, 0.34, true);
      add(-1.225, -0.865, 0.32, 0.32, true);
    } else if (id === "sofa") add(0.175, 1.03, 0.635, 0.3, true);
    else if (id === "rocker") add(-0.074, 1.017, 0.32, 0.32, true);
    else if (id === "fireplace") add(-1.02, 0, 0.32, 0.52, true);
    else if (id === "cabinet") add(0.96, 0, 0.42, 0.97, true);
    return parts;
  };
  const covers = (b, x, z, margin) => {
    const dx = Math.max(0, Math.abs((x - b.x) * b.c - (z - b.z) * b.s) - b.w);
    const dz = Math.max(0, Math.abs((x - b.x) * b.s + (z - b.z) * b.c) - b.d);
    return dx * dx + dz * dz < margin * margin;
  };
  const threshold = { x: 0, z: -4.25, c: 1, s: 0, w: 1.3, d: 0.25 };
  const valid = p => p && Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.yaw) && Math.abs(p.yaw) <= 360;
  const blocked = (id, p, layout, placements, key, simple) => {
    if (!valid(p)) return "Invalid position";
    const parts = footprint(id, p, layout, simple);
    const design = layout.architecture, initial = defaults(layout, key, simple);
    const wall = initial === vestibule ? -1.58 : -4.02;
    const half = BL.bedroomDesign.partitionHalf;
    for (const b of parts) {
      const dx = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d, dz = Math.abs(b.s) * b.w + Math.abs(b.c) * b.d;
      if (Math.abs(b.x) + dx > 3.57 + 1e-6 || b.z + dz > 4.1 || b.z - dz < -4.27)
        return b.access ? "Leave space to use this item" : "Too close to the wall";
      if (design?.partition && Math.abs(b.z - wall) < dz + half) return "Leave space for the partition";
      if (id === "rug") continue;
      if (design?.partition && !b.access && b.z - dz < wall + half && Math.abs(b.x) < dx + 1.3)
        return "Keep the vestibule clear";
      if (!b.access && Math.abs(b.x) < dx + 0.55) return "Keep a path to the window";
      if (!b.access && !clear(b, threshold)) return "Keep the doorway clear";
      if (design?.lights && b === parts[0] && (id === "cabinet" || id === "worktop" && layout.furniture === "writing-desk")) {
        // Only the monitor reaches switch height. Its case and screen in
        // dress span local x from -0.205 to -0.08, even when the desk turns.
        const monitor = id === "worktop" && { x: b.x - 0.1425 * b.c, z: b.z + 0.1425 * b.s,
          c: b.c, s: b.s, w: 0.0625, d: 0.51 };
        const anchors = BL.bedroomDesign.anchors(7.5, 9, design.partition ? -wall : 0);
        for (const key of [design.master, ...design.lights.map(light => light.switch)]) {
          const [x, z, yaw] = anchors[key];
          const c = Math.cos(yaw), s = Math.sin(yaw);
          // Test the thin screen continuously from the back of the switch
          // plate (-0.22) through the approach in front of its toggle (0.56).
          if (monitor ? !clear(monitor, { x: x + 0.17 * s, z: z + 0.17 * c, c, s, w: 0.2, d: 0.39 }) :
              covers(b, x, z, 0.12) || covers(b, x + 0.36 * s, z + 0.36 * c, 0.2))
            return "Keep the light switch clear";
        }
      }
    }
    if (id !== "rug") for (const neighbour in home) {
      if (neighbour === id || neighbour === "rug" || !present(layout, neighbour, simple)) continue;
      for (const other of footprint(neighbour, placements[neighbour] || initial[neighbour], layout, simple)) for (const b of parts)
        if (!clear(b, other))
          return (b.access || other.access ? "Leave space beside " : "Blocked by ") + name(neighbour, layout, simple).toLowerCase();
    }
    return "";
  };
  // Saved positions belong to the ordinary room. Derive the study view
  // without discarding those positions. Each fallback can change a
  // neighbour's clearance, so repeat until no further override is removed.
  const studyPlacements = (layout, saved, key) => {
    const placed = { ...saved };
    let changed;
    do {
      changed = false;
      // Use a stable order even when Undo puts an override back last.
      for (const id in home) if (placed[id] && (!present(layout, id, true) || blocked(id, placed[id], layout, placed, key, true))) {
        delete placed[id];
        changed = true;
      }
    } while (changed);
    return placed;
  };
  // Stage every changed piece before testing clearances. A destination can
  // be occupied in the saved room and free in the finished arrangement.
  const arrange = (layout, saved, key, simple, changes) => {
    const next = { ...saved }, initial = defaults(layout, key, simple);
    const ids = Object.keys(changes);
    for (const id of ids) {
      const { position: p, stored } = changes[id] || {};
      if (!present(layout, id, simple) || !valid(p) || stored !== undefined && (!simple || !valid(stored)))
        return { id, reason: "Invalid position" };
      // Undo may restore an ordinary placement hidden by the study.
      if (!stored && same(p, initial[id])) delete next[id];
      else {
        const { x, z, yaw } = stored || p;
        next[id] = { x, z, yaw };
      }
    }
    const ordinary = defaults(layout, key);
    for (const id of ids) {
      const reason = blocked(id, next[id] || ordinary[id], layout, next, key, false);
      if (reason) return { id, reason };
    }
    if (simple) {
      const before = studyPlacements(layout, saved, key), after = studyPlacements(layout, next, key);
      for (const id in home) {
        const p = after[id] || initial[id];
        if (Object.hasOwn(changes, id)) {
          const wanted = changes[id].position;
          const reason = blocked(id, wanted, layout, after, key, true);
          if (reason || !same(p, wanted)) return { id, reason: reason || "Position does not fit the study" };
        } else if (!same(before[id] || initial[id], p)) {
          // Only the named furniture is locked for occupancy and relocation.
          return { id, reason: "This would move the " + name(id, layout, true).toLowerCase() };
        }
      }
    }
    return { placements: next };
  };
  const obstruction = (id, p, layout, placements = {}, key, simple, stored) => simple ?
    arrange(layout, placements, key, true, { [id]: { position: p, stored } }).reason || "" :
    blocked(id, p, layout, placements, key, false);
  const conflict = (layout, placements, key) => Object.keys(placements).find(id =>
    !present(layout, id) || obstruction(id, placements[id], layout, placements, key));
  // The lowered screen spans the side wall, including both switch anchors.
  const onScreen = anchor => anchor === "near" || anchor === "side";
  const clearScreen = design => {
    if (!design?.lights) return true;
    if (onScreen(design.master)) return false;
    for (const light of design.lights) if (onScreen(light.switch) || onScreen(light.at)) return false;
    return true;
  };
  // Existing layouts keep their local pilot default. Furniture never grants media access.
  const simpleStudy = (layout, laptop) => !!(layout?.study ?? laptop) && layout?.furniture === "writing-desk" &&
    (!layout.study || clearScreen(layout.architecture)) && !layout.architecture?.partition &&
    !layout.architecture?.window?.cover && layout.shelf.every(item => item === "none");
  BL.roomPlacement = { simpleStudy, studyPlacements, mantelScale, dimensions, conflict, home, defaults, bounds, name, present, place, position, same, obstruction, arrange, footprint, covers };
})();
