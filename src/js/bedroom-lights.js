// Individual switches and their common supply. The owner of the room state applies changes.
// Offline interactions last for this visit. No account or permission information lives on the lamps.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const brass = "#e5a043", iron = "#412d24";
  const piece = (x, y, z, w, h, d, color, emissive = 0.15) =>
    box({ w, h, d, color, emissive, offset: { x, y, z } });
  const part = (parent, geometry, x, y, z) => {
    const node = createNode({ geometry: noShadow(geometry), position: { x, y, z } });
    addChild(parent, node);
    return node;
  };
  // One reusable transient per visit, first opened by a switch gesture.
  const clicker = () => {
    let context, tone, gain, channel;
    const play = on => {
      if (BL.sound.muted || typeof AudioContext === "undefined" || !navigator.userActivation?.hasBeenActive) return;
      if (!context) {
        context = new AudioContext();
        channel = BL.sound.channel("room");
        tone = context.createOscillator();
        tone.type = "triangle";
        gain = context.createGain();
        gain.gain.value = 0;
        tone.connect(gain);
        gain.connect(channel.node(context));
        tone.start();
      }
      if (context.state === "suspended") context.resume().catch(() => {});
      const now = context.currentTime;
      tone.frequency.setValueAtTime(on ? 1250 : 940, now);
      tone.frequency.exponentialRampToValueAtTime(220, now + 0.024);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      gain.gain.setValueAtTime(0, now + 0.03);
    };
    const dispose = () => {
      if (!context) return;
      channel.release();
      context.close().catch(() => {});
      context = null;
    };
    return { play, dispose };
  };
  const fixture = (parent, kind, color) => {
    const strip = kind === "strip", lamp = kind === "lamp";
    const w = strip ? 1.65 : lamp ? 0.53 : 0.34, h = strip ? 0.1 : lamp ? 0.33 : 0.5;
    const mount = [];
    if (kind === "ceiling") mount.push(piece(0, 0.5, 0, 0.075, 0.62, 0.075, iron),
      piece(0, 0.71, 0, 0.44, 0.11, 0.44, brass));
    else mount.push(piece(0, 0, -0.19, w + 0.12, h + 0.29, 0.22, iron));
    if (lamp) mount.push(piece(0, -0.41, 0, 0.08, 0.55, 0.08, brass),
      piece(0, -0.72, -0.12, 0.68, 0.12, 0.62, iron));
    for (const s of [-1, 1]) {
      mount.push(piece(0, s * (h / 2 + 0.05), 0, w + 0.12, 0.1, 0.47, iron),
        piece(0, s * (h / 2 + 0.02), 0, w + 0.15, 0.04, 0.49, brass, 0.34));
      for (const t of [-1, 1]) mount.push(piece(s * w / 2, 0, t * 0.17, 0.04, h, 0.04, iron));
    }
    part(parent, merge(...mount), 0, 0, 0);
    const bulb = part(parent, piece(0, 0, 0, w, h, 0.34, color, 1), 0, 0, 0);
    return bulb;
  };
  const create = (root, room, design, controls, row) => {
    const yaw = Math.PI - room.angle, s = Math.sin(yaw), c = Math.cos(yaw);
    const group = createNode({ position: { x: room.x, y: room.floor, z: room.z }, rotation: { x: 0, y: yaw, z: 0 } });
    const click = clicker(), switches = [], lamps = [], spill = new Float32Array(3);
    const depth = design.partition ? BL.bedroomDesign.partitionDepth(room) : 0;
    const anchors = BL.bedroomDesign.anchors(room.width, room.depth, depth);
    const mounts = depth ? BL.bedroomDesign.anchors(room.width, room.depth) : anchors;
    let bits = -1, lit = 0;
    const place = ([x, z, angle, height], y = height ?? 1.26) => {
      const node = createNode({ position: { x, y, z }, rotation: { x: 0, y: angle, z: 0 } });
      addChild(group, node);
      return { node, x: room.x + x * c + z * s, y: room.floor + y, z: room.z - x * s + z * c };
    };
    const rocker = (at, index) => {
      const item = place(anchors[at]), master = !index;
      part(item.node, merge(piece(0, 0, -0.08, 0.36, 0.51, 0.28, iron),
        piece(0, 0, 0.06, 0.33, 0.46, 0.04, master ? "#d44d25" : brass),
        piece(0, 0, 0.09, 0.22, 0.33, 0.025, "#231c20")), 0, 0, 0);
      item.toggle = part(item.node, merge(piece(0, 0, 0, 0.16, 0.26, 0.085, "#fcdfad", 0.32),
        piece(0, 0.085, 0.045, 0.092, 0.03, 0.015, "#207c6b")), 0, 0, 0.14);
      const action = on => ({
        kind: "bedroom-switch", label: master ? on ? "POWER ON" : "POWER OFF" : on ? "LIGHT ON" : "LIGHT OFF",
        use: () => {
          if (!controls.can(index) || !!(bits & 1 << index) === on) return;
          controls.set(index, on);
        }
      });
      item.off = action(false);
      item.on = action(true);
      switches.push(item);
    };
    rocker(design.master, 0);
    for (const l of design.lights) {
      const item = place(mounts[l.at], l.kind === "ceiling" ? room.height - 0.73 : l.kind === "lamp" ? 2.47 : 2.8);
      item.bulb = fixture(item.node, l.kind, l.color);
      const k = parseInt(l.color.slice(1), 16), level = l.brightness * 2.4 / 255;
      item.r = (k >> 16) * level; item.g = (k >> 8 & 255) * level; item.b = (k & 255) * level;
      item.brightness = l.brightness;
      lamps.push(item);
      rocker(l.switch, lamps.length);
    }
    // Only an acknowledged switch change carries its index. Snapshots are silent.
    const apply = (state, changedIndex) => {
      if (bits === state) return;
      const changed = bits ^ state;
      bits = state;
      if (row?.group?.accents) row.group.accents.glow = bits & 1;
      if (row?.group?.shelfAccent) row.group.shelfAccent.glow = bits & 1;
      lit = 0;
      spill.fill(0);
      for (let i = 0; i < switches.length; i++) {
        const on = bits & 1 << i;
        switches[i].toggle.rotation.x = on ? -0.42 : 0.42;
        if (i === changedIndex && (changed & 1 << i)) {
          if (controls.local) click.play(on);
          else row?.interiorActions?.cue(switches[i], "switch");
        }
        if (!i) continue;
        const lamp = lamps[i - 1];
        lamp.on = on && (bits & 1);
        lamp.bulb.glow = lamp.on ? 1.55 * lamp.brightness : 0;
        if (!lamp.on) continue;
        lit++;
        spill[0] += lamp.r; spill[1] += lamp.g; spill[2] += lamp.b;
      }
    };
    const nearby = (x, y, z, reach) => {
      if (depth && (x - room.x) * s + (z - room.z) * c < -depth) return null;
      let best = Math.min(1.45, reach) ** 2, action = null;
      for (let i = 0; i < switches.length; i++) {
        const item = switches[i], d = (item.x - x) ** 2 + (item.y - y) ** 2 + (item.z - z) ** 2;
        if (d < best && controls.can(i)) {
          best = d;
          action = bits & 1 << i ? item.off : item.on;
        }
      }
      return action;
    };
    const light = (opts, count = lit) => {
      const data = opts.lights;
      for (let i = 0; i < lamps.length && count; i++) {
        const lamp = lamps[i];
        if (!lamp.on) continue;
        count--;
        const at = opts.lightCount++ * 8;
        data[at] = lamp.x; data[at + 1] = lamp.y; data[at + 2] = lamp.z; data[at + 3] = 4.4;
        data[at + 4] = lamp.r; data[at + 5] = lamp.g; data[at + 6] = lamp.b; data[at + 7] = 1;
      }
    };
    apply(controls.bits);
    addChild(root, group);
    return { apply, nearby, light, spill, get lit() { return lit; }, get bits() { return bits; },
      suspend: click.dispose, dispose() { click.dispose(); removeChild(root, group); } };
  };
  BL.bedroomLights = { create };
})();
