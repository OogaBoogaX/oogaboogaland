// Offline format review only. No renderer, assignment, collisions or live reader.
// Pilot reports never produce a layout that a player can activate.
import { lstatSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LIMIT = 2 * 1024 * 1024;
const requireField = (ok, field) => { if (!ok) throw new Error("Invalid room " + field); };
const range = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const count = (n, max) => Number.isInteger(n) && range(n, 0, max);
const vector = (a, size, bound) => Array.isArray(a) && a.length === size && a.every(n => range(n, -bound, bound));
const fields = (item, names, at) => {
  requireField(item && typeof item === "object" && !Array.isArray(item), at);
  for (const key of Object.keys(item)) requireField(names.includes(key), at + "." + key);
};
const list = (items, max, at) => {
  requireField(Array.isArray(items) && items.length <= max, at);
  return items;
};
const id = s => typeof s === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(s);
const plainText = (s, length) => typeof s === "string" && s.trim() && s.length <= length
  && !/[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(s);
const anchor = a => vector(a, 3, 4.5) && Math.abs(a[0]) <= 3.75 && a[1] >= 0 && a[1] <= 4.25;
const array = (encoded, Type, at) => {
  requireField(typeof encoded === "string", at);
  const bytes = Buffer.from(encoded, "base64");
  requireField(bytes.toString("base64") === encoded && bytes.length % Type.BYTES_PER_ELEMENT === 0, at);
  return new Type(bytes.buffer, bytes.byteOffset, bytes.length / Type.BYTES_PER_ELEMENT);
};

// The same five little-endian arrays as an Ooga mesh. Charge instances
// separately so repeating one cheap-to-store mesh cannot evade draw limits.
const mesh = (g, pictures, at, pilot, review) => {
  fields(g, ["verts", "sizes", "index", "colors", "emissive", "smooth", "castShadow", "glass", "water", "beam", "picture"], at);
  const v = array(g.verts, Float32Array, at), sizes = array(g.sizes, Uint8Array, at);
  const indices = array(g.index, Uint32Array, at), colors = array(g.colors, Uint8Array, at);
  const glow = array(g.emissive, Float64Array, at);
  requireField(v.length && !(v.length % 3) && v.every(n => range(n, -16, 16)), at + ".verts");
  requireField(sizes.length && sizes.every(n => range(n, 3, 64)) && sizes.reduce((a, b) => a + b, 0) === indices.length
    && indices.every(n => n < v.length / 3), at + ".index");
  requireField(colors.length === 3 * sizes.length && glow.length === sizes.length
    && glow.every(n => n === -1 || range(n, 0, 1)), at + ".colors");
  for (const flag of ["smooth", "castShadow", "water"])
    requireField(g[flag] === undefined || typeof g[flag] === "boolean", at + "." + flag);
  requireField((g.glass === undefined || range(g.glass, 0, 1)) && (g.beam === undefined || range(g.beam, 0, 8)), at);
  if (g.picture !== undefined) {
    const p = g.picture;
    fields(p, ["image", "rect", "add"], at + ".picture");
    requireField(count(p.image, pictures - 1) && vector(p.rect, 4, 16) && p.rect[2] > 0 && p.rect[3] > 0
      && (p.add === undefined || range(p.add, 0, pilot ? 2 : 1)), at + ".picture");
    if (p.add > 1) review.push(at + " uses additive brightness above 1. Review before conversion.");
  }
  return { vertices: v.length / 3, faces: sizes.length, triangles: indices.length - 2 * sizes.length };
};

export const reviewRoom = (text, pilot = false) => {
  requireField(Buffer.byteLength(text) <= LIMIT, "file size");
  const data = JSON.parse(text);
  const keys = ["name", "frame", "geometries", "pictures", "nodes", "bed", "interactions"];
  fields(data, keys.concat(pilot ? ["draft", "suggested", "stand"] : ["format", "motions"]), "document");
  requireField(pilot ? data.draft === 0 : data.format === "obl-interior-1", "version");
  requireField(plainText(data.name, 64), "name");
  const frame = data.frame;
  fields(frame, pilot ? ["width", "depth", "height", "passage"] : ["width", "depth", "height"], "frame");
  requireField(frame.width === 7.5 && frame.depth === 9 && frame.height === 4.25, "frame");
  const review = [];
  let pixels = 0, vertices = 0, faces = 0, triangles = 0;
  for (const p of list(data.pictures, 16, "pictures")) {
    fields(p, ["width", "height", "channels", "pixels"], "picture");
    const size = p.width * p.height;
    requireField(count(p.width, 256) && count(p.height, 256) && size > 0 && [3, 4].includes(p.channels)
      && array(p.pixels, Uint8Array, "picture").length === size * p.channels, "picture");
    pixels += size;
  }
  requireField(pixels <= 65536, "pixel budget");
  const meshes = list(data.geometries, 96, "geometries").map((g, i) => {
    const result = mesh(g, data.pictures.length, "mesh " + i, pilot, review);
    vertices += result.vertices;
    faces += result.faces;
    return result;
  });
  requireField(vertices <= 40000 && faces <= 30000, "mesh budget");
  const names = new Set(), hidden = new Set(), passage = [];
  const draw = (index, at) => {
    requireField(count(index, meshes.length - 1), at + ".geometry");
    triangles += meshes[index].triangles;
    requireField(triangles <= 60000, "triangle budget");
  };
  for (const n of list(data.nodes, 96, "nodes")) {
    fields(n, ["name", "place", "position", "rotation", "scale", "geometry", "day", "night", "visible"], "node");
    requireField(id(n.name) && !names.has(n.name), "node name");
    names.add(n.name);
    if (n.visible === false) hidden.add(n.name);
    if (pilot && n.place === "passage") passage.push(n.name);
    else requireField(n.place === "room", n.name + ".place");
    requireField(vector(n.position, 3, 16) && vector(n.rotation, 3, 8) && vector(n.scale, 3, 16)
      && n.scale.every(s => s > 0), n.name + ".transform");
    requireField(range(n.day, 0, 1) && range(n.night, 0, 1)
      && (n.visible === undefined || typeof n.visible === "boolean"), n.name + ".appearance");
    draw(n.geometry, n.name);
  }
  requireField(names.size > 0, "empty room");
  if (data.bed !== undefined) {
    fields(data.bed, ["geometry", "mattress"], "bed");
    requireField(data.bed.mattress === "plain", "bed mattress");
    draw(data.bed.geometry, "bed");
  }
  if (pilot) {
    if (passage.length) review.push("Remove passage parts: " + passage.join(", "));
    if (data.stand !== undefined) review.push("Remove owner collision mesh. OBL owns walkable surfaces.");
    if (data.suggested !== undefined) review.push("Motion suggestions ignored. Review every moving part separately.");
    review.push("Prototype only. Confirm the actual room boundary before use.");
  }
  // One bounded translation per decoration. No owner timing functions,
  // paths or code. Draft 0 suggestions remain opaque and never play.
  const moving = new Set();
  if (data.motions !== undefined) for (const motion of list(data.motions, 16, "motions")) {
    fields(motion, ["kind", "node", "move", "period"], "motion");
    requireField(motion.kind === "sway" && names.has(motion.node) && !moving.has(motion.node)
      && vector(motion.move, 3, 0.5) && range(motion.period, 2, 60), "sway");
    moving.add(motion.node);
  }
  const actions = list(data.interactions, 16, "interactions");
  const ids = new Set(), feeding = new Set();
  for (const a of actions) {
    const base = ["id", "kind", "at"];
    const extra = a?.kind === "seat" ? ["yaw"] : a?.kind === "turn" ? ["node", "yaw"]
      : ["reach", "label", "hint", "eaters", "treats", "seenBy"];
    fields(a, base.concat(extra), "interaction");
    requireField(id(a.id) && !ids.has(a.id) && anchor(a.at), "interaction anchor");
    ids.add(a.id);
    if (a.kind === "feed") {
      requireField(a.seenBy === "self" && range(a.reach, 0.1, 2) && a.label === "FEED"
        && plainText(a.hint, 80), "feed");
      const targets = new Set();
      for (const group of [a.eaters, a.treats]) {
        requireField(list(group, 16, "feed targets").length, "feed targets");
        for (const name of group) {
          requireField(names.has(name) && !targets.has(name), "feed targets");
          if (!pilot) {
            requireField(!feeding.has(name) && hidden.has(name) === (group === a.treats), "feed visibility or shared target");
            feeding.add(name);
          }
          targets.add(name);
        }
      }
    } else {
      requireField((a.kind === "seat" || (a.kind === "turn" && names.has(a.node)))
        && range(a.yaw, -Math.PI, Math.PI), "interaction");
    }
  }
  return { nodes: names.size, meshes: meshes.length, vertices, faces, triangles, pixels,
    interactions: actions.map(a => a.kind), ...(moving.size ? { moving: moving.size } : {}), review, activation: false };
};

export const readRoomFile = file => {
  const stat = lstatSync(file);
  requireField(stat.isFile() && stat.size <= LIMIT, "file");
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(file));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), pilot = args[0] === "--pilot";
  if (args.length !== (pilot ? 2 : 1)) throw new Error("Expected [--pilot] <room-data.json>");
  console.log(JSON.stringify(reviewRoom(readRoomFile(args.at(-1)), pilot), null, 2));
}
