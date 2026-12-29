// Local interior review only. The destination comes from the island, never
// from the owner's file. Test all instances including hidden parts and the
// complete sweep of a turn before offering any of the geometry to a renderer.
import { createHash } from "node:crypto";
import "../src/js/math.js";
import { bedroomBoundary, bedroomFrame } from "../worker/src/main-room.js";
import "../src/js/character-baked.js";
import "../src/js/room-data.js";

export const inspectInterior = (text, room, pilot = false, examples) => {
  const frame = (examples ? bedroomBoundary : bedroomFrame)(room.roomKey);
  if (!frame || frame.floor !== room.floor || frame.radius !== room.radius)
    throw new Error("Unknown or mismatched bedroom destination");
  return globalThis.BL.roomData.inspect(text, room, pilot, examples);
};

// Local evidence only. A reserved destination may fit perfectly and still
// be ineligible. Check portability separately against the shared reader.
export const migrationReview = (text, room, pilot = false, other) => {
  const examples = new Map(), report = inspectInterior(text, room, pilot, examples);
  const { publication, limits } = globalThis.BL.roomData;
  const bytes = Buffer.byteLength(text), normalizedBytes = Buffer.byteLength(JSON.stringify(JSON.parse(text)));
  const used = { ...report, bytes, normalizedBytes };
  const over = {};
  for (const [field, limit] of Object.entries(limits))
    if (used[field] > limit) over[field] = used[field] - limit;
  const blockers = [], reserved = !bedroomFrame(room.roomKey);
  if (reserved) blockers.push("Reserved door. Keep this preview detached.");
  if (pilot) blockers.push("Draft 0 needs an owner export in obl-interior-1.");
  if (report.issues.length) blockers.push("Resolve destination clearance flags.");
  if (Object.keys(over).length) blockers.push("Reduce the artwork to the publication limits.");
  let portable = false;
  if (!pilot && !Object.keys(over).length) {
    try { publication(text); portable = true; }
    catch (e) { blockers.push(e.message); }
  }
  const result = { ...report, sha256: createHash("sha256").update(text).digest("hex"), bytes, normalizedBytes,
    limits, over, reserved, portable, blockers, examples: [...examples.values()] };
  if (other) {
    if (room.roomKey === other.roomKey) throw new Error("Expected two different doors");
    // The same bytes and publication limits apply at both doors. Only
    // compare clearance at the second door. Never substitute it for the first.
    const faces = new Map(), second = inspectInterior(text, other, pilot, faces);
    const here = new Set(report.issues), there = new Set(second.issues);
    result.comparison = {
      roomKey: second.roomKey, reserved: !bedroomFrame(second.roomKey),
      shared: report.issues.filter(issue => there.has(issue)),
      primaryOnly: report.issues.filter(issue => !there.has(issue)),
      otherOnly: second.issues.filter(issue => !here.has(issue)),
      examples: [...faces.values()]
    };
  }
  return result;
};
