// Offline format review only. No renderer, assignment, collisions or live reader.
// Pilot reports never produce a layout that a player can activate.
import { lstatSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import "../src/js/math.js";
import "../src/js/bedroom-design.js";
import "../src/js/room-placement.js";
import "../src/js/room-data.js";

export const { reviewRoom } = globalThis.BL.roomData;

export const readRoomFile = file => {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > globalThis.BL.roomData.LIMIT) throw new Error("Invalid room file");
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(file));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), pilot = args[0] === "--pilot";
  const portable = args[0] === "--portable";
  if (args.length !== (pilot || portable ? 2 : 1)) throw new Error("Expected [--pilot | --portable] <room-data.json>");
  const text = readRoomFile(args.at(-1));
  if (portable) globalThis.BL.roomData.publication(text);
  console.log(JSON.stringify(reviewRoom(text, pilot), null, 2));
}
