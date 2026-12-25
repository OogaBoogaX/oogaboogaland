// Local interior review only. The destination comes from the island, never
// from the owner's file. Test all instances including hidden parts and the
// complete sweep of a turn before offering any of the geometry to a renderer.
import "../src/js/math.js";
import { bedroomFrame } from "../worker/src/main-room.js";
import "../src/js/room-data.js";

export const inspectInterior = (text, room, pilot = false) => {
  const frame = bedroomFrame(room.roomKey);
  if (!frame || frame.floor !== room.floor || frame.radius !== room.radius)
    throw new Error("Unknown or mismatched bedroom destination");
  return globalThis.BL.roomData.inspect(text, room, pilot);
};
