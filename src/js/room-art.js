// One mesh builder for the detached preview, the owner's editor and
// a single nearby room. Only passive art is attached to a live visit.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const vector = ([x, y, z]) => ({ x, y, z });
  const install = (root, data, light = "day") => {
    const { createNode, addChild } = BL.scene;
    const decode = BL.roomData.array;
    const images = data.pictures.map(p => {
      const canvas = document.createElement("canvas");
      canvas.width = p.width;
      canvas.height = p.height;
      const ctx = canvas.getContext("2d"), image = ctx.createImageData(p.width, p.height);
      const bytes = decode(p.pixels, Uint8Array);
      for (let i = 0, j = 0; i < bytes.length; i += p.channels, j += 4) {
        image.data[j] = bytes[i];
        image.data[j + 1] = bytes[i + 1];
        image.data[j + 2] = bytes[i + 2];
        image.data[j + 3] = p.channels === 4 ? bytes[i + 3] : 255;
      }
      ctx.putImageData(image, 0, 0);
      return canvas;
    });
    const meshes = data.geometries.map(g => {
      const sizes = decode(g.sizes, Uint8Array), indices = decode(g.index, Uint32Array);
      const colors = decode(g.colors, Uint8Array), glow = decode(g.emissive, Float64Array);
      const mesh = { verts: Array.from(decode(g.verts, Float32Array)), faces: [], lines: [],
        smooth: g.smooth, castShadow: g.castShadow, glass: g.glass, lightBeam: g.beam };
      let cursor = 0;
      for (let i = 0; i < sizes.length; i++) {
        const face = { i: Array.from(indices.subarray(cursor, cursor + sizes[i])), color: Array.from(colors.subarray(i * 3, i * 3 + 3)) };
        if (glow[i] !== -1) face.emissive = glow[i];
        mesh.faces.push(face);
        cursor += sizes[i];
      }
      if (g.picture) {
        const { image, rect, add } = g.picture;
        mesh.imageSurface = { canvas: images[image], version: 1, rect, background: null, tessellated: false, smooth: true, cutout: true };
        if (add !== undefined) Object.assign(mesh.imageSurface, { blend: "add", bright: add });
      }
      return mesh;
    });
    const nodes = new Map();
    for (const n of data.nodes) {
      const node = createNode({ geometry: meshes[n.geometry], position: vector(n.position), rotation: vector(n.rotation),
        scale: vector(n.scale), glow: n[light], visible: n.visible !== false });
      nodes.set(n.name, node);
      addChild(root, node);
    }
    if (data.bed) {
      const bed = createNode({ geometry: meshes[data.bed.geometry] });
      BL.roomPlacement.position({ bed }, "bed", BL.roomPlacement.home.bed);
      addChild(root, bed);
    }
    return nodes;
  };
  const sway = (data, nodes, reduced) => {
    const motions = [];
    if (!reduced) for (const m of data.motions || []) motions.push({ node: nodes.get(m.node),
      base: data.nodes.find(n => n.name === m.node).position, move: m.move, rate: 2 * Math.PI / m.period });
    return time => {
      for (let i = 0; i < motions.length; i++) {
        const m = motions[i], p = m.node.position, k = Math.sin(m.rate * time);
        p.x = m.base[0] + m.move[0] * k;
        p.y = m.base[1] + m.move[1] * k;
        p.z = m.base[2] + m.move[2] * k;
      }
    };
  };
  // Local effects are owned by one installation. Preview frames use their
  // installed light, while the visitor supplies the current day/night state.
  const actionsFor = (data, nodes, reduced) => {
    const actions = new Map(), turns = [], feeds = [];
    const move = sway(data, nodes, reduced);
    for (const a of data.interactions) {
      const state = { action: a, start: -Infinity, active: false };
      actions.set(a.id, state);
      if (a.kind === "turn") {
        state.parts = (a.nodes || [a.node]).map(name => {
          const part = data.nodes.find(n => n.name === name);
          return { node: nodes.get(name), rest: part.rotation[1], x: part.position[0], z: part.position[2] };
        });
        state.from = 0;
        turns.push(state);
      } else if (a.kind === "feed") {
        state.treats = a.treats.map(name => nodes.get(name));
        state.eaters = a.eaters.map(name => ({ node: nodes.get(name), glow: nodes.get(name).glow, light: data.nodes.find(n => n.name === name) }));
        feeds.push(state);
      }
    }
    let seat = null;
    const angle = (s, time) => {
      const t = reduced ? 1 : Math.min(1, Math.max(0, (time - s.start) / 0.6));
      return s.from + ((s.active ? s.action.yaw : 0) - s.from) * t * t * (3 - 2 * t);
    };
    const use = (id, time, distance) => {
      const state = actions.get(id);
      if (!state || !Number.isFinite(time) || !Number.isFinite(distance) || distance < 0) return false;
      const a = state.action;
      if (distance > (a.kind === "feed" ? a.reach : 1.5)) return false;
      if (a.kind === "seat") {
        seat = seat === a ? null : a;
        return true;
      }
      if (a.kind === "turn") {
        state.from = angle(state, time);
        state.active = !state.active;
      } else if (time - state.start < 2) return false;
      state.start = time;
      return true;
    };
    const sample = (time, dark) => {
      move(time);
      for (let i = 0; i < turns.length; i++) {
        const s = turns[i];
        const yaw = angle(s, time), pivot = s.action.pivot;
        const sin = pivot && Math.sin(yaw), cos = pivot && Math.cos(yaw);
        for (let j = 0; j < s.parts.length; j++) {
          const part = s.parts[j];
          part.node.rotation.y = part.rest + yaw;
          // A single-node turn keeps its local origin and any sway.
          if (!pivot) continue;
          const x = part.x - pivot[0], z = part.z - pivot[2];
          part.node.position.x = yaw ? pivot[0] + x * cos + z * sin : part.x;
          part.node.position.z = yaw ? pivot[2] + z * cos - x * sin : part.z;
        }
      }
      for (let i = 0; i < feeds.length; i++) {
        const s = feeds[i];
        const elapsed = time - s.start, feeding = elapsed >= 0 && elapsed < 2;
        for (let j = 0; j < s.treats.length; j++) s.treats[j].visible = feeding;
        const strength = !feeding ? 0 : reduced ? 1 : Math.sin(elapsed * Math.PI / 2);
        for (let j = 0; j < s.eaters.length; j++) {
          const e = s.eaters[j], glow = dark === undefined ? e.glow : dark ? e.light.night : e.light.day;
          e.node.glow = glow + (1 - glow) * strength;
        }
      }
    };
    return { use, sample, get seat() { return seat; } };
  };
  const load = async (site, signal) => {
    const { revision, room } = site;
    const response = await fetch("/api/characters/published?rooms=1&interior=" + encodeURIComponent(revision),
      { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
    if (!response.ok) throw new Error("Interior unavailable");
    const { art, revision: shown } = await response.json();
    if (shown !== revision || typeof art !== "string" || art.length > BL.roomData.MAX_ART) throw new Error("Stale interior");
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(art));
    const digest = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
    signal.throwIfAborted();
    if (digest !== site.layout.interior) throw new Error("Interior changed");
    const data = BL.roomData.publication(art);
    const group = BL.scene.createNode({ position: { x: room.x, y: room.floor, z: room.z },
      rotation: { x: 0, y: Math.PI - room.angle, z: 0 }, visible: false });
    const nodes = install(group, data);
    const sample = sway(data, nodes, matchMedia("(prefers-reduced-motion: reduce)").matches);
    let night = false;
    group.sampleArt = (time, dark) => {
      sample(time);
      if (dark === night) return;
      night = dark;
      for (let i = 0; i < data.nodes.length; i++) {
        const n = data.nodes[i];
        nodes.get(n.name).glow = dark ? n.night : n.day;
      }
    };
    return group;
  };
  BL.roomArt = { install, sway, actionsFor, load };
})();
