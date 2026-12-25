// Personal rooms are local proposals. A successful review must never grant access or publish a layout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectInterior } from "../../scripts/room-geometry.mjs";
import { reviewRoom } from "../../scripts/room-format.mjs";
import { parseMainRoom } from "../src/main-room.js";

const encode = (Type, values) => Buffer.from(new Type(values).buffer).toString("base64");
const node = name => ({ name, geometry: 0, place: "room", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], day: 1, night: 0.3 });
const room = () => ({
  format: "obl-interior-1", name: "Study", frame: { width: 7.5, depth: 9, height: 4.25 },
  pictures: [{ width: 1, height: 1, channels: 3, pixels: "AAAA" }],
  geometries: [{
    verts: encode(Float32Array, [0, 0, 0, 1, 0, 0, 0, 1, 0]), index: encode(Uint32Array, [0, 1, 2]),
    sizes: "Aw==", colors: "AAAA", emissive: encode(Float64Array, [-1]), picture: { image: 0, rect: [0, 0, 1, 1] }
  }],
  nodes: [node("couch"), node("chair"), node("screen")], bed: { geometry: 0, mattress: "plain" },
  interactions: [...[0, 1, 2, 3].map(i => ({ id: "place-" + i, kind: "seat", at: [i, 0.5, 0], yaw: 0 })),
    { kind: "turn", id: "picture", node: "screen", at: [0, 1, 1], yaw: 1 }]
});
const check = data => reviewRoom(JSON.stringify(data));

test("contract: four seat anchors and a turning picture stay outside the live bedroom manifest", () => {
  const data = room(), report = check(data);
  assert.deepEqual(report.interactions, ["seat", "seat", "seat", "seat", "turn"]);
  assert.equal(report.triangles, 4);
  assert.equal(report.activation, false);
  assert.throws(() => parseMainRoom(JSON.stringify(data)), /format 1/);
});

test("rule: pilot input needs explicit review and cannot install a passage, collision mesh or motion", () => {
  const data = room();
  delete data.format;
  data.draft = 0;
  data.stand = { geometry: 0 };
  data.nodes.push(node("treat"), { ...node("stone"), place: "passage" });
  data.suggested = { motions: [] };
  data.geometries[0].picture.add = 1.2;
  data.interactions = [{ id: "bowl", kind: "feed", at: [0, 1, 0], seenBy: "self", label: "FEED",
    hint: "Feed a fish", eaters: ["chair"], treats: ["treat"], reach: 1 }];
  assert.throws(() => check(data), /document/);
  const report = reviewRoom(JSON.stringify(data), true);
  assert.equal(report.activation, false);
  for (const field of ["stone", "collision", "Motion", "brightness"]) assert.ok(report.review.some(item => item.includes(field)));
  data.interactions[0].seenBy = "everyone";
  assert.throws(() => reviewRoom(JSON.stringify(data), true), /feed/);
});

test("rule: reject unsupported room capabilities, malformed arrays and excessive repeated geometry", () => {
  for (const edit of [
    d => d.nodes = [], d => d.owner = "someone", d => d.frame.width++, d => d.nodes[0].place = "passage",
    d => d.nodes[0].script = "run", d => d.pictures[0].url = "https://example.org",
    d => d.pictures[0].pixels = "AA==", d => d.geometries[0].index = encode(Uint32Array, [0, 1, 3]),
    d => d.geometries[0].emissive = encode(Float64Array, [NaN]), d => d.nodes[0].geometry = 1,
    d => d.nodes[0].name = "screen", d => d.interactions[4].node = "missing",
    d => d.interactions[4].kind = "play", d => d.interactions[1].at[1] = -1,
    d => d.interactions[0].occupant = "player", d => d.bed.mattress = "large"
  ]) {
    const data = room();
    edit(data);
    assert.throws(() => check(data), /Invalid room/, String(edit));
  }
  const data = room(), mesh = data.geometries[0], faces = 16000;
  mesh.sizes = Buffer.alloc(faces, 3).toString("base64");
  mesh.index = Buffer.from(mesh.index, "base64").toString("base64").repeat(faces);
  mesh.emissive = Buffer.alloc(8 * faces).toString("base64");
  mesh.colors = Buffer.alloc(3 * faces).toString("base64");
  assert.throws(() => check(data), /triangle budget/);
});

const door = { roomKey: "HQ-13", x: 0, z: -33, floor: -12.5, radius: 33, entrance: { x: 0, z: -24.75 },
  width: 7.5, depth: 9, height: 4.25, corridorWidth: 2.6 };
const screen = () => {
  const data = room(), panel = data.nodes[2];
  delete data.bed;
  panel.position = [3.1, 0, -1.5];
  panel.rotation[1] = -Math.PI / 2;
  data.nodes = [panel];
  data.interactions = [];
  return data;
};
const inspect = data => inspectInterior(JSON.stringify(data), door);

test("rule: turns must fit for the full arc, even if both ends fit", () => {
  const data = screen(), panel = data.nodes[0];
  assert.equal(inspect(data).preview, true);
  panel.rotation[1] = Math.PI / 2;
  assert.equal(inspect(data).preview, true);
  panel.rotation[1] = -Math.PI / 2;
  const pivot = { kind: "turn", id: "picture", node: "screen", at: panel.position, yaw: Math.PI };
  data.interactions.push(pivot);
  assert.deepEqual(inspect(data).issues, ["screen: outside bedroom"]);
  pivot.yaw = -Math.PI;
  assert.equal(inspect(data).preview, true);
  data.interactions.push({ ...pivot, id: "again" });
  assert.equal(inspect(data).preview, false);
});

test("rule: reject stale destinations, hidden obstructions, spanning faces and seats across a bed exit", () => {
  const data = screen(), panel = data.nodes[0];
  for (const patch of [{ roomKey: "HQ-4" }, { floor: -7 }, { depth: 10 }, { entrance: null }])
    assert.throws(() => inspectInterior(JSON.stringify(data), { ...door, ...patch }), /destination/);
  panel.visible = false;
  panel.rotation[1] = 0;
  panel.position = [-2, 0, 0];
  panel.scale[0] = 4;
  assert.deepEqual(inspect(data).issues, ["screen: walking path"]);
  panel.scale[0] = 1;
  assert.equal(inspect(data).preview, true);
  panel.scale[1] = 5;
  assert.equal(inspect(data).preview, false);
  panel.scale[1] = 1;
  data.interactions.push({ id: "chair", kind: "seat", at: [1.15, 0.5, 2.625], yaw: 0 });
  assert.ok(inspect(data).issues.includes("chair: bed exit"));
  data.interactions = [];
  for (const [position, zone] of [[[0, 0, -4.3], "entrance"], [[-3.5, 0, 0], "switch near"],
    [[-0.5, 0, 4.3], "window"], [[2, 0, 2.6], "bed"]]) {
    panel.position = position;
    assert.ok(inspect(data).issues.includes("screen: " + zone));
  }
});

test("rule: instance work includes unused vertices even on a mesh with only one face", () => {
  const data = screen();
  data.geometries[0].verts = encode(Float32Array, new Float32Array(3 * 10000));
  data.nodes = Array.from({ length: 41 }, (_, i) => ({ ...data.nodes[0], name: "panel-" + i }));
  assert.throws(() => inspect(data), /instanced bedroom geometry/);
});
