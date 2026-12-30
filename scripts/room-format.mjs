// Offline format review only. No renderer, assignment, collisions or live reader.
// Pilot reports never produce a layout that a player can activate.
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import "../src/js/math.js";
import "../src/js/bedroom-design.js";
import "../src/js/room-placement.js";
import "../src/js/character-baked.js";
import "../src/js/room-data.js";

const { characterBaked, roomData } = globalThis.BL;
export const { reviewRoom } = roomData;

// Keep the editable source. Only write a packed copy if the complete
// document passes the same publication check as the Worker.
export const packRoom = text => {
  reviewRoom(text);
  const data = JSON.parse(text);
  if (data.format === roomData.PACK) throw new Error("Expected unpacked room source");
  const packed = characterBaked.pack({ geometries: data.geometries });
  if (!packed) throw new Error("Room did not pack losslessly");
  const result = JSON.stringify({ ...data, format: roomData.PACK, geometries: Buffer.from(packed).toString("base64") });
  roomData.publication(result);
  return result;
};

export const readRoomFile = file => {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > roomData.LIMIT) throw new Error("Invalid room file");
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(file));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), pilot = args[0] === "--pilot";
  const portable = args[0] === "--portable", pack = args[0] === "--pack";
  if (args.length !== (pack ? 3 : pilot || portable ? 2 : 1))
    throw new Error("Expected [--pilot | --portable] <room-data.json> or --pack <source.json> <new-file>");
  const text = readRoomFile(args[pack ? 1 : args.length - 1]);
  if (pack) {
    const result = packRoom(text);
    writeFileSync(args[2], result, { flag: "wx" });
    console.log(Buffer.byteLength(text), "source bytes,", Buffer.byteLength(result), "packed JSON bytes");
  } else {
    if (portable) roomData.publication(text);
    console.log(JSON.stringify(reviewRoom(text, pilot), null, 2));
  }
}
