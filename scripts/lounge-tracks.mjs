// Writes the Ember Den's late-night jazz program into src/js/lounge-portable.js.
// Run from the repository:  node scripts/lounge-tracks.mjs <musicDir>
// musicDir (outside the repository; the recordings are not kept in it) holds the eight .aac masters named below.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { splitMusic } from "./distribution-audio.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
if (!process.argv[2]) throw new Error("usage: node scripts/lounge-tracks.mjs <musicDir>");
const music = resolve(process.argv[2]);

// Encode the eight masters as stereo 48 kHz AAC-LC ADTS at 80 kbps. In order, use
// -11.1, -6.2, -11.2, -8.5, -11.5, -10.6, -11.3, +0.2 dB (about -23.6 LUFS).
// Trim Four-Way at 299.55 s, In Shadows at 381.23, Joy at 211.70 and Fireside
// at 170.60 with a 220 ms fade at each cut.
// Only use the Otomusu recordings inside the game. See CREDITS.md.
const keys = ["swing", "fourway", "midnight", "shadows", "rain", "joy", "fireside", "docks"];
// One silent AAC-LC stereo packet (48 kHz, 1024 samples) from anullsrc.
const silence = Buffer.from("fff14c8001bffc211004608c1c", "hex");
const rest = seconds => Buffer.concat(Array(Math.round(seconds * 48000 / 1024)).fill(silence));
const pause = rest(5), intermission = rest(15);
const files = [], starts = [], ends = [];
let time = 0;
// Encode the rests on the same clock as the songs, including the wrap.
// No client timer or new stream is needed to pick up the next number.
for (const key of keys) {
  const master = readFileSync(join(music, key + ".aac"));
  starts.push(time);
  ends.push(time + splitMusic(master).duration);
  const slot = Buffer.concat([master, key === keys.at(-1) ? intermission : pause]);
  files.push(slot);
  time += splitMusic(slot).duration;
}
const program = { ...splitMusic(Buffer.concat(files)), starts, ends };
program.parts = program.parts.map(part => part.toString("base64"));
const header = `/* The Ember Den · stereo AAC with level changes, tail trims and rests. See CREDITS.md.
 * Four-Way and In Shadows by William Ross Chernoff's Nomads, Night on the Docks - Sax
 * by Kevin MacLeod (incompetech.com) · https://creativecommons.org/licenses/by/4.0/
 * Joy by Geoff Peters (https://gpeters.com) · https://creativecommons.org/licenses/by/3.0/
 * Late Night Swing Lounge, Saxophone at the Midnight Bar, Rain at the Detective Agency
 * and Fireside Jazz on a Snowy Night by Otomusu, https://www.otomusu.com/en/license/
 * In-game use only for Otomusu. Do not redistribute those recordings separately. */`;
writeFileSync(join(root,"src/js/lounge-portable.js"), header + "\nwindow.BL.pokerJazzProgram = " + JSON.stringify(program) + ";\n");
