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
  BL.roomArt = { install, sway, load };
})();
