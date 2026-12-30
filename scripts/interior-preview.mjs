// Local-only destination check. Only the validated interior reaches
// the editor canvas. Never install owner motion, media or collision handlers.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { roomActions } from "./room-actions.mjs";
import { bedroomBoundary, bedroomFrame } from "../worker/src/main-room.js";
import { draw, withRoomPage } from "./room-canvas.mjs";
import { readRoomFile } from "./room-format.mjs";
import { inspectInterior, migrationReview } from "./room-geometry.mjs";

// Run in the detached preview. Share a mesh across all instances and a
// canvas across all uses of the same picture within this draw.
const install = (root, opts, data, light, frame, controller) => {
  const { addChild } = BL.scene;
  const nodes = BL.roomArt.install(root, data, light);
  const state = controller(data, nodes, frame.reduced);
  for (const id of frame.ids) if (!state.use(id, 0, 0)) throw new Error("Unavailable preview action");
  const sample = time => {
    state.sample(time);
    if (root.artLights) {
      root.artLights.sample(time, frame.reduced);
      root.artLights.preview(opts);
    }
  };
  sample(frame.time);
  if (state.seat) {
    const cave = BL.models.caveman(BL.characters.traitsFor("obl:room-preview", "Room preview", true));
    BL.crew.preparePresentation(cave);
    BL.crew.poseGroundSit(cave);
    [cave.root.position.x, cave.root.position.y, cave.root.position.z] = state.seat.at;
    cave.root.position.y += 0.08 * cave.traits.height;
    cave.root.rotation.y = state.seat.yaw;
    addChild(root, cave.root);
  }
  return sample;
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
// A local camera option, independent of the full destination check and mode.
const cutaway = args[0] === "--cutaway-height" ? Number(args.splice(0, 2)[1]) : undefined;
if (cutaway !== undefined && (!Number.isFinite(cutaway) || cutaway < 0.75 || cutaway > 4.25))
  throw new Error("Expected --cutaway-height <metres, 0.75–4.25>");
const pilot = args[0] === "--pilot", reduced = args[0] === "--reduced-motion", animate = args[0] === "--animate";
const review = args[0] === "--review" || pilot;
if (review || reduced || animate) args.shift();
const paired = review && args[0] === "--also";
const other = paired ? args.splice(0, 2)[1] : undefined;
if (paired && !bedroomBoundary(other)) throw new Error("Expected --also <other door>");
const [key, file, out] = args;
if (args.length !== 3 || !(review ? bedroomBoundary : bedroomFrame)(key)) throw new Error("Expected [--review | --pilot | --reduced-motion | --animate] [--also <other door>] <door> <room-data.json> <new-dir>");
const text = readRoomFile(file);
await withRoomPage(async page => {
  // Check exactly the shell drawn below. Draft 0 stays conservative.
  const resolve = async door => {
    const room = await page.evaluate(`(${destination})(${JSON.stringify(door)})`);
    if (!pilot) room.layout = { format: 1, room: door };
    return room;
  };
  const room = await resolve(key), layout = room.layout;
  const report = review ? migrationReview(text, room, pilot, paired ? await resolve(other) : undefined) : inspectInterior(text, room);
  mkdirSync(out);
  writeFileSync(join(out, "review.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(join(out, "review.json"), report.issues.length, "clearance flags");
  if (review) for (const reason of report.blockers) console.log(reason);
  if (paired) {
    const { shared, primaryOnly, otherOnly, reserved } = report.comparison;
    console.log(other, reserved ? "(reserved)" : "", shared.length, "shared flags,", primaryOnly.length, "primary only,", otherOnly.length, "other only");
  }
  if (!report.preview) {
    if (!pilot) process.exitCode = 1;
    return;
  }
  const data = globalThis.BL.roomData.expand(JSON.parse(text)), frames = [];
  const expanded = JSON.stringify(data);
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
    const hook = `(root, opts) => (${install})(root, opts, JSON.parse(${JSON.stringify(expanded)}), "${light}", ${JSON.stringify(frame)}, ${roomActions})`;
    const installFrame = cutaway === undefined ? hook : `Object.assign((${hook}), {viewHeight: ${cutaway}})`;
    const image = await page.evaluate(`(${draw})("preview", ${JSON.stringify(layout)}, ${installFrame}, ${video ? record : "null"})`);
    if (!image?.startsWith(video ? "data:video/webm;base64," : "data:image/png;base64,") || page.logs.length) throw new Error("Interior preview failed");
    writeFileSync(join(out, frame.name + (video ? ".webm" : ".png")), Buffer.from(image.split(",")[1], "base64"), { flag: "wx" });
  }
});
