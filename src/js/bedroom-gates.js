// Sliding entrances for the current claim. Local and displayed remote bodies
// can trigger the same unlocked panel. A moving panel never grants admission.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow, cached } = BL.models;
  const glass = cached(() => {
    const pane = noShadow(box({ w: 1, h: 1, d: 0.035, color: "#89d7ed", emissive: 0.36 }));
    pane.glassOpacity = 0.14;
    pane.glassGrazing = 0.58;
    return pane;
  });
  const frame = cached(() => {
    const parts = [];
    for (const side of [-1, 1]) {
      parts.push(box({ w: 1, h: 0.035, d: 0.11, offset: { y: side * 0.485 }, color: "#603924" }),
        box({ w: 0.032, h: 1, d: 0.09, offset: { x: side * 0.485 }, color: "#91532a" }),
        box({ w: 0.044, h: 0.19, d: 0.13, offset: { x: side * 0.477 }, color: "#db9942", emissive: 0.25 }));
    }
    return noShadow(merge(...parts));
  });
  // The marker is inside the room. Span the offset to the back wall and
  // a full voxel diagonal beyond it. The sill and lintel lap the jambs.
  // Only the leaves slide, so the stone also seals the empty opening.
  const surround = cached(() => {
    const parts = [];
    for (const side of [-1, 1]) {
      parts.push(box({ w: 1.16, h: 0.127, d: 0.84, offset: { y: side * 0.562, z: -0.29 }, color: "#57473f" }),
        box({ w: 0.078, h: 1.05, d: 0.82, offset: { x: side * 0.538, z: -0.29 }, color: "#504139" }));
      for (let i = -3; i <= 3; i++) {
        const color = i % 2 ? "#645147" : "#705c50";
        parts.push(BL.models.bevelBox({ w: 0.165, h: 0.125, d: 0.09, bevel: 0.009,
          offset: { x: i * 0.165, y: side * 0.563, z: 0.14 }, color }));
      }
      for (let i = -2; i <= 2; i++) {
        parts.push(BL.models.bevelBox({ w: 0.077, h: 0.2, d: 0.085, bevel: 0.009,
          offset: { x: side * 0.5385, y: i * 0.2, z: 0.13 }, color: i % 2 ? "#5f504b" : "#6b5a50" }));
      }
    }
    return noShadow(merge(...parts));
  });
  const windowBlock = cached(() => box({ w: 1, h: 1, d: 0.14, color: "#89d7ed" }));
  // The painted night is fixed on both renderers. Canvas has no deferred
  // interior, so fill the opening with stone where WebGL draws the print.
  const stoneWall = cached(() => merge(surround(), box({ w: 1.02, h: 1.02, d: 0.2, color: "#504139" })));
  const slidingWindow = (root, solids, bay, architecture, painted, interior) => {
    const { x, y, z, angle, width, height } = bay;
    // Each leaf travels its full width plus the depth of the grip behind
    // the jamb. Stop drawing only once the entire leaf is inside its pocket.
    const travel = 0.5 + 0.065 / width;
    const position = { x, y, z }, rotation = { x: 0, y: -angle, z: 0 };
    const block = createNode({ position, rotation, scale: { x: width, y: height, z: 1 }, geometry: windowBlock() });
    if (painted) {
      const wall = !interior && createNode({ position, rotation, scale: { x: width, y: height, z: 1 }, geometry: stoneWall() });
      if (wall) addChild(root, wall);
      solids.add(block);
      return { blocked: true, slide: 0, dispose() { solids.remove(block); if (wall) removeChild(root, wall); } };
    }
    const group = createNode({ position, rotation, geometry: surround(), sightHidden: true,
      scale: { x: width, y: height, z: 1 } });
    // The wall steps back behind the stone. Clip moving leaves at the jambs
    // so their outer edges never slide across the face of the rock.
    let pocketFrame, pocketGlass;
    const rail = frame(), sheet = glass();
    if (!architecture) {
      const half = width / 2 + 0.01, c = Math.cos(angle), s = Math.sin(angle);
      const clipSlab = new Float32Array([c / half, 0, s / half, -(c * x + s * z) / half]);
      pocketFrame = { ...rail, clipSlab };
      pocketGlass = { ...sheet, clipSlab };
      for (const side of [-1, 1]) {
        const leaf = createNode({ position: { x: side / 4, y: 0, z: 0 }, scale: { x: 0.5, y: 1, z: 1 },
          geometry: rail, sightHidden: true });
        addChild(leaf, createNode({ geometry: sheet, sightHidden: true }));
        addChild(group, leaf);
      }
    }
    addChild(root, group);
    solids.add(block);
    let progress = 0, slide = 0;
    return {
      get blocked() { return progress < 1; },
      get slide() { return slide; },
      get open() { return progress > 0; },
      move(dt, open, deny = false) {
        if (architecture?.operable === false) return;
        const next = BL.math.clamp(progress + dt * (open ? 2.7 : -1.9), 0, 1);
        block.visible = deny || next < 1;
        if (next === progress) return;
        progress = next;
        slide = progress * progress * (3 - 2 * progress);
        if (architecture) architecture.pose(slide, architecture.drawn || 0);
        else {
          const offset = 0.25 + travel * slide;
          for (let i = 0; i < 2; i++) {
            const leaf = group.children[i];
            leaf.position.x = i ? offset : -offset;
            leaf.visible = progress < 1;
            leaf.geometry = progress ? pocketFrame : rail;
            leaf.children[0].geometry = progress ? pocketGlass : sheet;
          }
        }
      },
      dispose() { solids.remove(block); removeChild(root, group); }
    };
  };
  // The partition owns the pocket and the visible leaf. The controller owns
  // the threshold and never moves a collider through a passing body.
  const threshold = (solids, partition) => {
    const group = partition.group;
    const block = createNode({ geometry: windowBlock(), position: { x: group.position.x,
      y: group.position.y + 2.125, z: group.position.z }, rotation: group.rotation,
      scale: { x: partition.half * 2 + 0.19, y: 4.25, z: 3 } });
    solids.add(block);
    let progress = 0, slide = 0;
    return {
      get blocked() { return progress < 1; },
      get open() { return progress > 0; },
      get slide() { return slide; },
      move(dt, open, deny = false) {
        const next = BL.math.clamp(progress + dt * (open ? 2.7 : -1.9), 0, 1);
        block.visible = deny || next < 1;
        if (next === progress) return;
        progress = next;
        slide = progress * progress * (3 - 2 * progress);
        partition.pose(slide);
      },
      dispose() { solids.remove(block); }
    };
  };
  const create = (root, hq, site) => {
    const { room } = site, solids = hq.solids.props;
    const painted = site.painted ?? (site.portable ? site.builtIn === "stone" : !!site.interior);
    const bay = hq.windows.find(w => w.kind === "room" && w.basement === room.basement && w.roomIndex === room.index);
    // The architecture owner retains its visual nodes, including any cover.
    const owned = bay && !painted ? BL.bedroomArchitecture?.fromLayout?.(root, hq, site) : null;
    const architecture = owned || (hq.architecture?.room === room ? hq.architecture : null);
    const door = BL.hq21Door(root, room, solids, true, architecture?.doorFace);
    const partition = architecture?.partition;
    const inner = partition?.panel ? threshold(solids, partition) : null;
    const innerAt = inner ? room.radius - partition.depth : 0;
    const pane = bay ? slidingWindow(root, solids, bay, architecture, painted, site.interior) : null;
    const s = Math.sin(room.angle), c = Math.cos(room.angle);
    const doorAt = room.radius - door.z, windowAt = bay && Math.hypot(bay.x, bay.z);
    const roomAt = room.radius - room.depth / 2, back = bay && !painted ? windowAt : room.radius + room.depth / 2;
    const halfDoor = room.corridorWidth / 2;
    // The private space begins at the moving panel, including the narrow
    // passage between the panel and the bedroom proper.
    const contains = p => {
      if (p.y < room.floor || p.y >= room.ceiling) return false;
      const along = p.x * s - p.z * c;
      return along >= doorAt && along <= back && Math.abs(p.x * c + p.z * s) < (along < roomAt ? halfDoor : room.width / 2);
    };
    const transmission = (a, b) => {
      const inside = contains(a);
      const same = inside === contains(b);
      let factor = 1;
      if (inner && (inside || !same) && (a.x * s - a.z * c < innerAt) !== (b.x * s - b.z * c < innerAt))
        factor = inner.slide;
      if (same) return factor;
      const other = inside ? b : a;
      // The listener or speaker is on the other side of one opening.
      // A neighbouring wall and the slab between floors carry no sound.
      if (other.y < room.floor || other.y >= room.ceiling) return 0;
      const along = other.x * s - other.z * c;
      if (along >= back) return pane ? pane.slide * factor : 0;
      if (along > doorAt) return 0;
      return factor * BL.math.clamp((-door.slide - (1.6 - halfDoor)) / room.corridorWidth, 0, 1);
    };
    // The ordinary camera sweep already tests the cliff. Test both moving
    // planes along the entire segment, including a fast orbit past a pane.
    const cameraClear = (x, y, z, tx, ty, tz, radius) => {
      if (Math.max(y, ty) + radius < room.floor || Math.min(y, ty) - radius > room.ceiling) return true;
      const across = x * c + z * s, along = x * s - z * c;
      const dx = (tx - x) * c + (tz - z) * s, dz = (tx - x) * s - (tz - z) * c;
      const clear = BL.terrain.segmentBoxClear;
      const access = BL.bedroomSession.gates.get(room.roomKey);
      const deny = access && !access.enter && !access.inside;
      if ((deny || door.blocked) && !clear(across, y - radius, along, dx, ty - y, dz, radius, 2 * radius,
        -1.59, room.floor, doorAt - 0.145, 1.59, room.ceiling, doorAt + 0.315)) return false;
      if (partition?.wallClear && !partition.wallClear(across, y, along, dx, ty - y, dz, radius)) return false;
      if (inner?.blocked && !clear(across, y - radius, along, dx, ty - y, dz, radius, 2 * radius,
        -partition.half, room.floor, innerAt - 0.21, partition.half, room.ceiling, innerAt + 0.21)) return false;
      return !pane || !pane.blocked && (!deny || access.pane) || clear(across, y - radius, along, dx, ty - y, dz, radius, 2 * radius,
        -bay.width / 2, bay.sill, windowAt - 0.07, bay.width / 2, bay.sill + bay.height, windowAt + 0.07);
    };
    let stone = null, approachingWindow = false;
    const near = (p, feet, at, width, open) => {
      if (feet < room.floor - 0.5 || feet >= room.ceiling) return false;
      return Math.abs(p.x * s - p.z * c - at) < (open ? 3.25 : 2.46)
        && Math.abs(p.x * c + p.z * s) < width + (open ? 0.85 : 0.3);
    };
    const passage = (gate, at, width, p, feet, eye, actors) => {
      if (near(p, feet, at, width, gate.open)) return true;
      if (gate.open && near(eye, eye.y, at, width, true)) return true;
      if (actors) for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (near(a, a.y, at, width, gate.open)) return true;
      }
      return false;
    };
    let previous = NaN, retreat = false;
    const request = (p, feet, distance) => {
      if (feet < room.floor - 0.5 || feet >= room.ceiling || Math.abs(p.x * c + p.z * s) > halfDoor + 0.3) return 0;
      const along = p.x * s - p.z * c;
      return (Math.abs(along - doorAt) < distance ? 1 : 0) | (Math.abs(along - innerAt) < distance ? 2 : 0);
    };
    const pair = (dt, p, feet, actors, held, deny, access) => {
      if (access && BL.bedroomSession.connected) {
        const mask = access.mask;
        const moving = (door.open ? 1 : 0) | (inner.open ? 2 : 0);
        const requested = (mask & 1) | ((mask & 4) >> 1);
        const target = BL.bedroomDesign.targets(partition.airlock, held, requested, moving, mask >> 4, mask & 8);
        door.move(dt, target & 1, deny);
        inner.move(dt, target & 2, deny);
        return;
      }
      const along = p.x * s - p.z * c;
      if (along <= doorAt || along >= innerAt) retreat = false;
      else if (Math.abs(along - previous) > 0.001) retreat = along < previous;
      previous = along;
      let occupied = deny ? 0 : request(p, feet, 0.72), requested = deny ? 0 : request(p, feet, 2.46);
      if (partition.airlock && requested === 3) requested = retreat ? 1 : 2;
      if (actors) for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        occupied |= request(a, a.y, 0.72);
        requested |= request(a, a.y, 2.46);
      }
      const moving = (door.open ? 1 : 0) | (inner.open ? 2 : 0);
      const target = BL.bedroomDesign.targets(partition.airlock, held, requested, moving, occupied, partition.airlock && retreat && !!requested);
      door.move(dt, target & 1, deny);
      inner.move(dt, target & 2, deny);
    };
    return {
      transmission, cameraClear, contains,
      labelsVisible(eye, p) {
        const inside = contains(p);
        if (inside !== contains(eye)) return false;
        return !inside || !inner?.blocked || (eye.x * s - eye.z * c < innerAt) === (p.x * s - p.z * c < innerAt);
      },
      get innerSlide() { return inner ? inner.slide : 0; },
      outsideWindow(p) { return !!pane && !painted && BL.bedroomWindow.outside(s, c, back, room.floor, p); },
      crossesWindow(from, to) {
        return !!pane && !pane.blocked && BL.bedroomWindow.crosses(s, c, back, room.floor, from, to);
      },
      get windowSlide() { return pane ? pane.slide : 0; },
      get doorSlide() { return -door.slide / 3.2; },
      step(dt, p, feet, eye, actors) {
        const d2 = (eye.x - room.entrance.x) ** 2 + (eye.y - room.floor - 2) ** 2 + (eye.z - room.entrance.z) ** 2;
        if (!stone && d2 < 18 * 18) {
          const pattern = BL.lifehash.make("obl/stone/v1/character:github:" + site.owner.toLowerCase());
          stone = BL.headquartersModels.roomStone(door.panel, pattern, door.stoneMount);
        } else if (stone && d2 > 24 * 24) {
          removeChild(door.panel, stone);
          stone = null;
        }
        const session = BL.bedroomSession, access = session?.gates.get(room.roomKey);
        if (access?.inside && !session.connected) {
          const along = p.x * s - p.z * c;
          if (along < doorAt - 0.7 || along > back + 0.7) session.exited(room.roomKey);
        }
        const deny = access && !access.enter && !access.inside;
        // A short jet burst can clear the sill and land between network
        // samples. Send the real crossing before the rider falls below it.
        if (deny && access.pane && pane && !pane.blocked && near(p, feet, back, bay.width / 2, false)) {
          const outside = p.x * s - p.z * c > back;
          if (approachingWindow && !outside) BL.net.poseNow();
          approachingWindow = outside;
        } else approachingWindow = false;
        // All viewers see the same authorized approach. A local blocker can
        // stay solid for the viewer even as the camera sees the panel move.
        const held = access ? access.held : !!site.heldOpen;
        const local = !access || !session.connected && access.inside;
        if (inner) pair(dt, p, feet, access ? null : actors, held, deny, access);
        else door.move(dt, held || access && (access.mask & 1) ||
          local && passage(door, doorAt, halfDoor, p, feet, eye, access ? null : actors), deny);
        if (pane && !painted) pane.move(dt, access && (access.mask & 2) ||
          local && passage(pane, windowAt, bay.width / 2, p, feet, eye, access ? null : actors), deny && !access.pane);
      },
      dispose() { door.dispose(); inner?.dispose(); pane?.dispose(); owned?.dispose(); }
    };
  };
  BL.bedroomGates = { create };
})();
