// Local-only destination check. Only the validated, static interior reaches
// the editor canvas. Never install owner motion, media or collision handlers.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bedroomFrame } from "../worker/src/main-room.js";
import { draw, withRoomPage } from "./room-canvas.mjs";
import { readRoomFile } from "./room-format.mjs";
import { inspectInterior } from "./room-geometry.mjs";

// Run in the detached preview. Share a mesh across all instances and a
// canvas across all uses of the same picture within this draw.
const install = (root, data, light, turned) => {
  const { createNode, addChild } = BL.scene;
  const vector = ([x, y, z]) => ({ x, y, z });
  const decode = (text, Type) => new Type(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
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
  const turns = new Map();
  if (turned) for (const a of data.interactions) if (a.kind === "turn") turns.set(a.node, a.yaw);
  for (const n of data.nodes) {
    const rotation = vector(n.rotation);
    rotation.y += turns.get(n.name) || 0;
    addChild(root, createNode({ geometry: meshes[n.geometry], position: vector(n.position), rotation,
      scale: vector(n.scale), glow: n[light], visible: n.visible !== false }));
  }
  if (data.bed) {
    const bed = createNode({ geometry: meshes[data.bed.geometry] });
    BL.roomPlacement.position({ bed }, "bed", BL.roomPlacement.home.bed);
    addChild(root, bed);
  }
};

const destination = key => {
  const hq = BL.scenes.hub.debug.island.headquarters;
  const room = [...hq.rooms, ...hq.basement.rooms].find(r => r.roomKey === key);
  if (!room) throw new Error("Rebuild the island to check this bedroom");
  const { roomKey, width, height, depth, corridorWidth, entrance, x, z, floor, radius } = room;
  return { roomKey, width, height, depth, corridorWidth, entrance: { x: entrance.x, z: entrance.z }, x, z, floor, radius };
};

const args = process.argv.slice(2), pilot = args[0] === "--pilot";
if (pilot) args.shift();
const [key, file, out] = args;
if (args.length !== 3 || !bedroomFrame(key)) throw new Error("Expected [--pilot] <eligible-door> <room-data.json> <new-dir>");
const text = readRoomFile(file);
await withRoomPage(async page => {
  const room = await page.evaluate(`(${destination})(${JSON.stringify(key)})`);
  const report = inspectInterior(text, room, pilot);
  mkdirSync(out);
  writeFileSync(join(out, "review.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(join(out, "review.json"), report.issues.length, "clearance flags");
  if (!report.preview) {
    if (!pilot) process.exitCode = 1;
    return;
  }
  const layout = JSON.stringify({ format: 1, room: key });
  const frames = ["day", "night"];
  if (report.interactions.includes("turn")) frames.push("turn");
  for (const frame of frames) {
    const light = frame === "night" ? "night" : "day";
    const hook = `root => (${install})(root, JSON.parse(${JSON.stringify(text)}), "${light}", ${frame === "turn"})`;
    const png = await page.evaluate(`(${draw})("preview", ${layout}, ${hook})`);
    if (!png?.startsWith("data:image/png;base64,") || page.logs.length) throw new Error("Interior preview failed");
    writeFileSync(join(out, frame + ".png"), Buffer.from(png.split(",")[1], "base64"), { flag: "wx" });
  }
});
