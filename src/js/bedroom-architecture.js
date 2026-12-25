// In the bedroom's frame +z points out through the cliff. The island supplies the actual aperture.
// A controller moves the two leaves together with their glazing and bars. Covers move independently.
(() => {
  "use strict";
  const BL = window.BL;
  const readOnly = { bits: BL.bedroomDesign.mask(BL.bedroomDesign.MAX_LIGHTS), can: () => false };
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const slab = (x, y, z, w, h, d, color, emissive = 0.08) =>
    box({ w, h, d, color, emissive, offset: { x, y, z } });
  const mesh = (parent, geometry, x = 0, y = 0, z = 0) => {
    const node = createNode({ geometry, position: { x, y, z } });
    addChild(parent, node);
    return node;
  };
  const glass = {
    clear: [0.09, "#d4f8ff"], tinted: [0.38, "#69c5dc"], stained: [0.52, "#87d7d0"], frosted: [0.84, "#d7e8ef"]
  };
  const frame = (parent, w, h, style, sx, sz) => {
    const wood = style.frame || "#633722", trim = style.trim || "#e7a24d", parts = [];
    const half = w / 2, top = h / 2;
    for (const s of [-1, 1]) {
      parts.push(slab(s * (half + 0.1), 0, 0, 0.32, h + 0.36, 0.36, wood),
        slab(s * (half + 0.015), 0, -0.19, 0.045, h + 0.2, 0.04, trim),
        slab(0, s * (top + 0.12), 0, w + 0.78, 0.24, 0.6, wood),
        slab(0, s * (top + 0.09), -0.31, w + 0.8, 0.047, 0.035, trim));
      for (const face of [-1, 1]) {
        parts.push(slab(s * (half + 0.14), face * (top + 0.11), -0.33, 0.25, 0.25, 0.07, trim),
          slab(s * (half + 0.14), face * (top + 0.11), -0.38, 0.13, 0.13, 0.045, wood));
      }
    }
    mesh(parent, merge(...parts));
    // The panel origin is its centre. Both panels share their immutable geometry.
    const [opacity, hue] = glass[style.material], tint = style.tint || hue;
    const stained = style.material === "stained", bars = [], panes = [];
    for (const s of [-1, 1]) {
      bars.push(slab(s * (half / 2 - 0.025), 0, 0, 0.05, h, 0.09, wood));
      if (stained) {
        bars.push(slab(0, s * (top - 0.24), 0, half, 0.04, 0.06, trim));
        for (let i = 0; i < 5; i++) {
          const x = (i - 2) * half / 5;
          panes.push(slab(x, s * (top - 0.12), 0, half / 5, 0.24, 0.025, i % 2 ? "#d86638" : "#ffc75b", 0.45));
          if (i) bars.push(slab(x - half / 10, s * (top - 0.12), 0, 0.03, 0.24, 0.05, wood));
        }
      }
    }
    panes.push(slab(0, 0, 0, half, h - (stained ? 0.48 : 0), 0.025, tint, 0.24));
    const pane = noShadow(merge(...panes)), rail = merge(...bars);
    // Both leaves share one pair of meshes clipped to the island's jambs.
    const edge = half + 0.01, { x, z } = parent.position;
    pane.clipSlab = rail.clipSlab = new Float32Array([-sz / edge, 0, sx / edge, (sz * x - sx * z) / edge]);
    pane.glassOpacity = opacity;
    pane.glassGrazing = 0.26;
    const leaves = [];
    for (const s of [-1, 1]) {
      const leaf = mesh(parent, rail, s * half / 2);
      mesh(leaf, pane);
      leaves.push(leaf);
    }
    return leaves;
  };
  const covering = (parent, w, h, kind, trim) => {
    if (!kind) return null;
    const parts = [];
    if (kind === "blinds") {
      for (let i = 0; i < 16; i++) parts.push(slab(0, (i - 7.5) * h / 16, 0, w, h / 16, 0.08, i % 2 ? "#c99466" : "#efc47f"));
      return [mesh(parent, merge(...parts), 0, 0, -0.24)];
    }
    const fabric = kind === "curtains", depth = fabric ? 0.12 : 0.06;
    const a = fabric ? "#166567" : "#69351e", b = fabric ? "#2a9791" : "#a26134";
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * w / 24, z = i % 2 * depth;
      parts.push(slab(x, -0.13, z, w / 24, h + 0.98, depth, i % 2 ? a : b),
        slab(x, -h / 2 - 0.45, z - depth / 2, w / 24, 0.065, 0.035, trim));
    }
    const geo = merge(...parts);
    mesh(parent, slab(0, 0, 0, w + 1.6, 0.09, 0.12, trim), 0, h / 2 + 0.41, -0.52);
    return [mesh(parent, geo, 0, 0, -0.55), mesh(parent, geo, 0, 0, -0.55)];
  };
  const create = (root, room, aperture, design, controls = readOnly, solids = controls.solids, row) => {
    if (!BL.bedroomDesign.valid(design)) throw new Error("Invalid bedroom architecture");
    const partition = design.partition && BL.bedroomPartition.create(root, room, design.partition, solids);
    const circuit = design.lights && BL.bedroomLights.create(root, room, design, controls, row);
    const style = design.window || { material: "clear" }, wall = style.material === "wall";
    const { x, y, z, width, height, angle } = aperture;
    const sx = Math.sin(angle), sz = -Math.cos(angle);
    const group = createNode({ position: { x, y, z }, rotation: { x: 0, y: Math.PI - angle, z: 0 } });
    if (wall) mesh(group, slab(0, 0, 0, width + 0.4, height + 0.4, 0.35, "#675449"));
    const leaves = wall ? null : frame(group, width, height, style, sx, sz);
    const covers = covering(group, width, height, style.cover, style.trim || "#e7a24d");
    const tint = wall ? 0 : parseInt((style.tint || glass[style.material][1]).slice(1), 16);
    const diffuse = style.material === "frosted";
    let transfer = 0, open = 0, coverage = 0;
    const pose = (slide, drawn = coverage) => {
      if (wall) return;
      open = slide;
      coverage = covers ? drawn : 0;
      leaves[0].visible = leaves[1].visible = slide < 1;
      leaves[0].position.x = -width / 4 - (width / 2 + 0.065) * slide;
      leaves[1].position.x = -leaves[0].position.x;
      if (covers) {
        if (covers.length === 1) {
          covers[0].scale.y = 0.06 + 0.94 * drawn;
          covers[0].position.y = (1 - covers[0].scale.y) * height / 2;
        } else for (let i = 0; i < 2; i++) {
          covers[i].scale.x = 0.28 + 0.72 * drawn;
          covers[i].position.x = (i ? 1 : -1) * (width / 4 + (1 - drawn) * (width / 4 + 0.3));
        }
      }
      transfer = (1 - coverage) * (1 - (1 - slide) * glass[style.material][0] * 0.75);
    };
    // A live room can be rebuilt before the island restores the cover.
    // Keep the opening, daylight and spill covered until its first pose.
    pose(0, row?.revision ? 1 : 0);
    addChild(root, group);
    // Reserve only while the eye is nearby. The hub's normal lamp cache keys on the remaining budget.
    const edge = aperture.flare.edge;
    const spillX = edge * sx, spillZ = edge * sz;
    let fire = 0, lamps = 0, sky = false, outside = false;
    const wanted = (eye, budget = Infinity) => {
      const inside = (eye.x - room.x) ** 2 + (eye.y - y) ** 2 + (eye.z - room.z) ** 2 < 13 ** 2;
      const lit = circuit?.lit || 0;
      lamps = inside ? Math.min(lit, budget) : 0;
      sky = inside && transfer && lamps < budget;
      const used = lamps + (sky ? 1 : 0);
      outside = used < budget && transfer && (lit || fire) && (eye.x - spillX) ** 2 + (eye.y - y) ** 2 + (eye.z - spillZ) ** 2 < 14 ** 2;
      return used + (outside ? 1 : 0);
    };
    const light = opts => {
      if (outside) {
        const at = opts.lightCount++ * 8, lights = opts.lights;
        lights[at] = spillX; lights[at + 1] = y; lights[at + 2] = spillZ;
        lights[at + 3] = 4.2;
        for (let i = 0; i < 3; i++) {
          const hue = (tint >> (16 - 8 * i) & 255) / 255;
          const source = (circuit ? circuit.spill[i] : 0) + fire * (i === 0 ? 1.6 : i === 1 ? 0.68 : 0.21);
          lights[at + 4 + i] = transfer * (hue + open * (1 - hue)) * Math.min(2.4, source) * (0.8 - 0.55 * opts.day);
        }
        lights[at + 7] = 1;
      }
      if (lamps) circuit.light(opts, lamps);
      if (!sky) return;
      const sun = opts.sunDirection, facing = Math.max(0, sun.x * sx + sun.z * sz);
      const direct = opts.sunStrength * facing * (diffuse ? 0.2 + open * 0.8 : 1);
      const reach = 0.6 + direct * 1.6, side = (sun.x * sz - sun.z * sx) * direct;
      const lights = opts.lights, at = opts.lightCount++ * 8;
      lights[at] = x - sx * reach - sz * side;
      lights[at + 1] = y - Math.min(1.45, sun.y * direct * 2);
      lights[at + 2] = z - sz * reach + sx * side;
      lights[at + 3] = diffuse ? 5.5 : 4.6;
      for (let i = 0; i < 3; i++) {
        const hue = (tint >> (16 - 8 * i) & 255) / 255;
        lights[at + 4 + i] = transfer * (hue + open * (1 - hue)) *
          (opts.sky[i] * (0.08 + opts.day) + 3.2 * direct * opts.sun[i]);
      }
      lights[at + 7] = 1;
    };
    const doorFace = design.door ? (w, h) => BL.bedroomPartition.face(design.door, w, h) : null;
    return { room, doorFace, partition, operable: !wall, leaves, pose, wanted, light, circuit, gates: null,
      sites: null,
      get drawn() { return coverage; },
      cover: amount => pose(open, amount),
      firelight: level => { fire = level; },
      dispose() {
        this.power?.dispose();
        if (row?.architecture === this) row.architecture = null;
        if (this.sites) {
          this.sites.splice(this.sites.indexOf(this), 1);
          this.sites = null;
        }
        if (this.gates && BL.mainRoom.cameraClear === this.gates.cameraClear)
          BL.mainRoom.cameraClear = BL.mainRoom.transmission = null;
        this.gates?.dispose();
        partition?.dispose();
        circuit?.dispose();
        removeChild(root, group);
      } };
  };
  // Stacked rooms overlap in plan. Prefer the occupied room or its corridor,
  // retaining the nearest centre outside so a window can still spill light.
  const nearest = (hq, x, y, z) => {
    const sites = hq?.bedroomSites;
    if (!sites) return null;
    let best = Infinity, found = null;
    for (let i = 0; i < sites.length; i++) {
      const room = sites[i].room;
      const dx = x - room.x, dz = z - room.z;
      if (y >= room.floor && y < room.ceiling) {
        const s = Math.sin(room.angle), c = Math.cos(room.angle);
        const along = dx * s - dz * c, across = Math.abs(dx * c + dz * s);
        if (Math.abs(along) <= room.depth / 2 && across <= room.width / 2) return sites[i];
        if (along < -room.depth / 2 && across <= room.corridorWidth / 2 &&
            along + room.radius >= Math.hypot(room.entrance.x, room.entrance.z) + 0.37) return sites[i];
      }
      const d = dx * dx + (y - room.floor - room.height / 2) ** 2 + dz * dz;
      if (d < best) { best = d; found = sites[i]; }
    }
    return found;
  };
  // Consume the resolved slot. The gate controller owns disposal when the claim changes.
  const fromLayout = (root, hq, row, controls) => {
    const design = row.layout?.architecture, room = row.room;
    if (!design) return null;
    const aperture = hq.windows.find(w => w.kind === "room" && w.basement === room.basement && w.roomIndex === room.index);
    const sites = hq.bedroomSites ||= [];
    if (sites.some(site => site.room === room)) throw new Error("Bedroom already installed");
    const power = !controls && design.lights && row.revision && BL.bedroomPower?.create(row);
    const site = create(root, room, aperture, design, power || controls, hq.solids.props, row);
    if (power) site.power = power;
    const panel = site.partition?.panel;
    if (panel) {
      panel.geometry.roomLifehashSign = { stone: { x: 0, y: room.height / 2, z: 0, radius: 0.43, halfDepth: 0.17, relief: 0.17 } };
      BL.headquartersModels.roomStone(panel, BL.lifehash.make("obl/stone/v1/character:github:" + row.owner.toLowerCase()));
    }
    site.sites = sites;
    sites.push(site);
    // The interior animates the cover and the fire on this same installed site.
    row.architecture = site;
    return site;
  };
  // The fixture is an offline visit. Re-entering a new game resets the switch positions.
  const preview = (root, hq, pilot, preset) => {
    const arrival = preset === "arrival-b1", basement = arrival || preset === "airlock-b1";
    const room = basement ? hq.basement.rooms.find(r => r.roomKey === "B1-10") : hq.rooms.find(r => r.roomKey === "HQ-30");
    const design = { window: { material: "stained", cover: "curtains" }, master: "side", lights: [
      { kind: "wall", at: "window", switch: "window", color: "#ffb752", brightness: 1 },
      { kind: "ceiling", at: "centre", switch: "near", color: "#ffdc9e", brightness: 0.8 },
      { kind: "strip", at: "entry", switch: "entry", color: "#55cccc", brightness: 0.6 }
    ] };
    const live = BL.bedroomGates && !BL.mainRoom.cameraClear && (basement || ["secondary", "airlock", "held"].includes(preset));
    const entrance = preset === "partition" || live;
    if (basement) design.door = { material: "stone", color: "#653c49", trim: "#ffb25c", pattern: "bands", studs: true };
    if (entrance) design.partition = { material: "timber", airlock: preset !== "secondary",
      door: { material: "bronze", pattern: "steps", studs: true } };
    const controls = {
      local: true,
      bits: BL.bedroomDesign.mask(design.lights.length),
      can: index => BL.bedroomDesign.permitted(index, design.lights.length, true, false),
      set(index, on) {
        this.bits = on ? this.bits | 1 << index : this.bits & ~(1 << index);
        site.circuit.apply(this.bits, index);
      }
    };
    const owner = "OogaGuest";
    const site = fromLayout(root, hq, { room, owner, layout: { architecture: design } }, controls);
    hq.architecture = site;
    if (entrance) {
      if (live) {
        site.gates = BL.bedroomGates.create(root, hq, { room, owner, heldOpen: preset === "held" });
        BL.mainRoom.cameraClear = site.gates.cameraClear;
        BL.mainRoom.transmission = site.gates.transmission;
      }
      const view = arrival ? Math.hypot(room.entrance.x, room.entrance.z) - 4.8
        : room.radius - site.partition.depth + (live ? 4.82 : 6.77);
      pilot.navigate({ position: { x: view * Math.sin(room.angle), y: room.floor, z: -view * Math.cos(room.angle) },
        yaw: (arrival ? 0 : Math.PI) - room.angle, pitch: -0.12, dist: 1.4, framed: true });
      return;
    }
    const near = preset === "switch", a = room.angle, x = near ? -2.45 : -0.5, z = near ? 2.36 : -1.15;
    pilot.navigate({ position: { x: room.x - x * Math.cos(a) + z * Math.sin(a), y: room.floor,
      z: room.z - x * Math.sin(a) - z * Math.cos(a) }, yaw: -a - (near ? 0.75 : 0.12), pitch: 0.03, dist: 3.1, framed: true });
  };
  BL.bedroomArchitecture = { create, fromLayout, nearest, preview };
})();
