// Local interior review only. The destination comes from the island, never
// from the owner's file. Test all instances including hidden parts and the
// complete sweep of a turn before offering any of the geometry to a renderer.
import "../src/js/math.js";
import { bedroomFrame } from "../worker/src/main-room.js";
import { reviewRoom } from "./room-format.mjs";

const { mat4 } = globalThis.BL.math;
const vector = ([x, y, z]) => ({ x, y, z });
const decode = (text, Type) => {
  const bytes = Buffer.from(text, "base64");
  return new Type(bytes.buffer, bytes.byteOffset, bytes.length / Type.BYTES_PER_ELEMENT);
};
const box = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const include = (b, x, y, z) => {
  b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z);
  b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z);
};
const overlaps = (a, b) => a[0] <= b[3] && a[3] >= b[0] && a[1] <= b[4] && a[4] >= b[1] && a[2] <= b[5] && a[5] >= b[2];

// fromTRS applies yaw last. At each quarter turn of a corner's polar
// angle one horizontal component reaches an extremum. Include both ends.
const turn = (bounds, p, centre, yaw) => {
  const x = p[0] - centre.x, z = p[2] - centre.z;
  const start = Math.atan2(x, z), end = start + yaw, radius = Math.hypot(x, z);
  const add = angle => include(bounds, centre.x + radius * Math.sin(angle), p[1], centre.z + radius * Math.cos(angle));
  add(end);
  const step = Math.PI / 2;
  for (let k = Math.ceil(Math.min(start, end) / step); k * step <= Math.max(start, end); k++) add(k * step);
};

export const inspectInterior = (text, room, pilot = false) => {
  const report = reviewRoom(text, pilot), data = JSON.parse(text);
  const { roomKey, width, height, depth, corridorWidth, entrance, x, z } = room;
  const frame = bedroomFrame(roomKey);
  if (!frame || frame.floor !== room.floor || frame.radius !== room.radius || width !== data.frame.width
    || height !== data.frame.height || depth !== data.frame.depth || corridorWidth !== 2.6
    || ![x, z, entrance?.x, entrance?.z].every(Number.isFinite)) throw new Error("Unknown or mismatched bedroom destination");
  const half = corridorWidth / 2, front = -depth / 2, back = depth / 2, side = width / 2;
  const clearance = Math.hypot(entrance.x - x, entrance.z - z);
  const { home, footprint } = globalThis.BL.roomPlacement, bed = home.bed;
  const zones = [
    ["entrance", [-half, 0, front, half, height, Math.max(front + 0.5, 2.8 - clearance + 0.37)]],
    ["walking path", [-0.55, 0, front, 0.55, 2.4, back]],
    ["window", [-1.1, 0, back - 0.65, 1.1, 2.75, back]],
    ["bed approach", [0.5, 0, bed.z - 1.2, bed.x - 0.8, 2.4, bed.z + 0.34]]
  ];
  const switches = globalThis.BL.bedroomDesign.anchors(width, depth);
  for (const key of ["window", "entry", "side", "near"]) {
    const [sx, sz, angle] = switches[key], dx = .36 * Math.sin(angle), dz = .36 * Math.cos(angle);
    zones.push(["switch " + key, [sx + Math.min(0, dx) - .2, 0, sz + Math.min(0, dz) - .2,
      sx + Math.max(0, dx) + .2, 2.4, sz + Math.max(0, dz) + .2]]);
  }
  for (const b of footprint("bed", bed, {}, false))
    zones.push([b.access ? "bed exit" : "bed", [b.x - b.w, 0, b.z - b.d, b.x + b.w, 2.4, b.z + b.d]]);
  const issues = new Set(), turns = new Map();
  const motion = new Map((data.motions || []).map(m => [m.node, m.move]));
  const seats = [];
  const inspect = (name, b, bedding = false) => {
    if (b[0] < -side || b[3] > side || b[1] < 0 || b[4] > height || b[2] < front || b[5] > back)
      issues.add(name + ": outside bedroom");
    for (const [label, zone] of zones) {
      if (bedding && label === "bed") continue;
      if (overlaps(b, zone)) issues.add(name + ": " + label);
    }
  };
  for (const action of data.interactions) {
    if (action.kind === "turn") {
      if (turns.has(action.node)) issues.add(action.node + ": multiple turn requests");
      turns.set(action.node, action.yaw);
    }
    const [ax, ay, az] = action.at, radius = action.kind === "seat" ? 0.34 : 0;
    const bounds = [ax - radius, ay, az - radius, ax + radius, ay + (radius ? 1.5 : 0), az + radius];
    inspect(action.id, bounds);
    if (radius) {
      for (const seat of seats) if (overlaps(bounds, seat)) issues.add(action.id + ": overlapping seats");
      seats.push(bounds);
    }
  }
  const geometry = data.geometries.map(g => ({
    verts: decode(g.verts, Float32Array), sizes: decode(g.sizes, Uint8Array), index: decode(g.index, Uint32Array)
  }));
  const nodes = [...data.nodes];
  if (data.bed) nodes.push({ name: "bed decoration", geometry: data.bed.geometry,
    position: [bed.x, 0, bed.z], rotation: [0, Math.PI, 0], scale: [1, 1, 1] });
  const matrix = mat4.create(), p = [];
  let work = 0;
  for (const n of nodes) {
    const { verts, sizes, index } = geometry[n.geometry];
    work += verts.length / 3 + index.length;
    if (work > 400000) throw new Error("Excessive instanced bedroom geometry");
    const position = vector(n.position), yaw = turns.get(n.name), move = motion.get(n.name);
    mat4.fromTRS(matrix, position, vector(n.rotation), vector(n.scale));
    const corners = [];
    for (let i = 0; i < verts.length; i += 3) {
      mat4.transformPoint(p, matrix, verts[i], verts[i + 1], verts[i + 2]);
      const b = box();
      include(b, ...p);
      if (yaw) turn(b, p, position, yaw);
      // Bound the whole translation in either direction, including at
      // every point on the turn. Extrema may occur between samples.
      if (move) for (let axis = 0; axis < 3; axis++) {
        b[axis] -= Math.abs(move[axis]);
        b[axis + 3] += Math.abs(move[axis]);
      }
      corners.push(b);
    }
    // Check even unused vertices against the shell. Use a conservative
    // box per polygon so a face spanning an aisle cannot bridge the gap.
    const total = box();
    for (const b of corners) {
      include(total, b[0], b[1], b[2]);
      include(total, b[3], b[4], b[5]);
    }
    if (total[0] < -side || total[3] > side || total[1] < 0 || total[4] > height || total[2] < front || total[5] > back)
      issues.add(n.name + ": outside bedroom");
    let cursor = 0;
    for (const size of sizes) {
      const face = box();
      for (let j = 0; j < size; j++) {
        const b = corners[index[cursor++]];
        include(face, b[0], b[1], b[2]);
        include(face, b[3], b[4], b[5]);
      }
      inspect(n.name, face, n.name === "bed decoration");
      if ((move || yaw) && seats.some(seat => overlaps(face, seat))) issues.add(n.name + ": moving through a seat");
    }
  }
  return { ...report, roomKey, issues: [...issues], preview: !pilot && !issues.size };
};
