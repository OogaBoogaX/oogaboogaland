// Local-only destination check. Only the validated interior reaches
// the editor canvas. Never install owner motion, media or collision handlers.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { roomActions } from "./room-actions.mjs";
import { bedroomFrame } from "../worker/src/main-room.js";
import { draw, withRoomPage } from "./room-canvas.mjs";
import { readRoomFile } from "./room-format.mjs";
import { inspectInterior } from "./room-geometry.mjs";

// Run in the detached preview. Share a mesh across all instances and a
// canvas across all uses of the same picture within this draw.
const install = (root, data, light, frame, controller) => {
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
  const nodes = new Map();
  for (const n of data.nodes) {
    const node = createNode({ geometry: meshes[n.geometry], position: vector(n.position), rotation: vector(n.rotation),
      scale: vector(n.scale), glow: n[light], visible: n.visible !== false });
    nodes.set(n.name, node);
    addChild(root, node);
  }
  const state = controller(data, nodes, frame.reduced);
  for (const id of frame.ids) if (!state.use(id, 0, 0)) throw new Error("Unavailable preview action");
  state.sample(frame.time);
  if (state.seat) {
    const cave = BL.models.caveman(BL.characters.traitsFor("obl:room-preview", "Room preview", true));
    BL.crew.preparePresentation(cave);
    BL.crew.poseGroundSit(cave);
    Object.assign(cave.root.position, vector(state.seat.at));
    cave.root.position.y += 0.08 * cave.traits.height;
    cave.root.rotation.y = state.seat.yaw;
    addChild(root, cave.root);
  }
  if (data.bed) {
    const bed = createNode({ geometry: meshes[data.bed.geometry] });
    BL.roomPlacement.position({ bed }, "bed", BL.roomPlacement.home.bed);
    addChild(root, bed);
  }
  return state.sample;
};

// Record only this detached WebGL canvas. No device capture, audio or
// player media. Keep the clip short even for a slow software renderer.
const record = async (canvas, sample, render) => {
  const stream = canvas.captureStream(24);
  let recorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 2000000 });
    const chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    const ended = new Promise(resolve => { recorder.onstop = resolve; });
    recorder.start();
    const start = performance.now();
    let elapsed = 0;
    while (elapsed < 3) {
      await new Promise(requestAnimationFrame);
      elapsed = (performance.now() - start) / 1000;
      sample(elapsed);
      if (!render()) throw new Error("Lost the preview renderer");
    }
    recorder.stop();
    await ended;
    const blob = new Blob(chunks, { type: "video/webm" });
    if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error("Invalid preview clip size");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } finally {
    if (recorder?.state === "recording") recorder.stop();
    for (const track of stream.getTracks()) track.stop();
  }
};

const destination = key => {
  const hq = BL.scenes.hub.debug.island.headquarters;
  const room = [...hq.rooms, ...hq.basement.rooms].find(r => r.roomKey === key);
  if (!room) throw new Error("Rebuild the island to check this bedroom");
  const { roomKey, width, height, depth, corridorWidth, entrance, x, z, floor, radius } = room;
  return { roomKey, width, height, depth, corridorWidth, entrance: { x: entrance.x, z: entrance.z }, x, z, floor, radius };
};

const args = process.argv.slice(2);
const pilot = args[0] === "--pilot", reduced = args[0] === "--reduced-motion", animate = args[0] === "--animate";
if (pilot || reduced || animate) args.shift();
const [key, file, out] = args;
if (args.length !== 3 || !bedroomFrame(key)) throw new Error("Expected [--pilot | --reduced-motion | --animate] <eligible-door> <room-data.json> <new-dir>");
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
  const data = JSON.parse(text), frames = [];
  const add = (name, ids = [], time = 0) => frames.push({ name, ids, time, reduced });
  add("day");
  add("night");
  const ids = kind => data.interactions.filter(a => a.kind === kind).map(a => a.id);
  const turns = ids("turn"), feeds = ids("feed"), seats = ids("seat");
  if (turns.length) {
    if (!reduced) add("turn-half", turns, 0.3);
    add("turn", turns, 0.6);
  }
  if (feeds.length) add("feed", feeds, 1);
  if (data.motions?.length && !reduced) add("motion", [], data.motions[0].period / 4);
  for (const seat of seats) add("seat-" + seat, [seat]);
  if (animate) add("actions", [...turns, ...feeds, ...seats.slice(0, 1)]);
  for (const frame of frames) {
    const video = frame.name === "actions";
    const light = frame.name === "night" ? "night" : "day";
    const hook = `root => (${install})(root, JSON.parse(${JSON.stringify(text)}), "${light}", ${JSON.stringify(frame)}, ${roomActions})`;
    const image = await page.evaluate(`(${draw})("preview", ${layout}, ${hook}, ${video ? record : "null"})`);
    if (!image?.startsWith(video ? "data:video/webm;base64," : "data:image/png;base64,") || page.logs.length) throw new Error("Interior preview failed");
    writeFileSync(join(out, frame.name + (video ? ".webm" : ".png")), Buffer.from(image.split(",")[1], "base64"), { flag: "wx" });
  }
});
