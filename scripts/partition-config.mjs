// Render one combined staging configuration on stdout. No writes, uploads, remote reads or secrets.
// Run only from a checkout that includes the companion island, motion and interaction drafts.
import { existsSync } from "node:fs";
import { readJsonc } from "../worker/test/cloudflare-host.mjs";

const [service, mode, capacity, ...other] = process.argv.slice(2);
const names = ["island", "movement", "motion"];
if (other.length || !names.includes(service) || !["partitioned", "drain"].includes(mode) ||
    capacity !== undefined && (service !== "island" || !/^[1-9]\d{1,3}$/.test(capacity) || +capacity < 32 || +capacity > 1000))
  throw new Error("Usage: node scripts/partition-config.mjs island|movement|motion partitioned|drain [island capacity 32..1000]");

function config(name) {
  const suffix = name === "island" ? "" : name + ".";
  const c = readJsonc(new URL("../wrangler." + suffix + "staging.jsonc", import.meta.url));
  if (c.vars?.ENVIRONMENT !== "staging" || c.name !== "oogaboogaland-" + suffix.replace(".", "-") + "staging" ||
      name !== "island" && (c.workers_dev !== false || c.preview_urls !== false || c.routes || c.route))
    throw new Error("Expected isolated staging service " + name);
  return c;
}

const island = config("island"), movement = config("movement"), motion = config("motion");
const limit = process.env.MOVEMENT_OWNER_LIMIT ?? "48";
if (!/^(?:3[2-9]|[45]\d|6[0-4])$/.test(limit)) throw new Error("Expected MOVEMENT_OWNER_LIMIT between 32 and 64");
island.vars.MOVEMENT_OWNER_LIMIT = movement.vars.MOVEMENT_OWNER_LIMIT = limit;
if (+capacity > 32) {
  for (const file of ["worker/src/venue-motion.js", "src/js/remote-crowd.js"]) {
    if (!existsSync(new URL("../" + file, import.meta.url))) throw new Error("Missing combined module " + file);
  }
  island.vars.DESTINATION_CAPACITY = capacity;
}
function requireBinding(c, name, className) {
  if (!c.durable_objects.bindings.some(b => b.name === name && b.class_name === className && !b.script_name))
    throw new Error("Missing " + name + " on " + c.name);
}
requireBinding(island, "ROOM", "Room");
requireBinding(island, "ROSTER", "SiteRoster");
requireBinding(movement, "MOVEMENT", "MovementDirectory");
requireBinding(movement, "MOVEMENT_OWNERS", "MovementOwner");
requireBinding(motion, "MOTION_TOPOLOGY", "MotionTopology");
requireBinding(motion, "MOTION", "MotionNode");
if (!motion.services?.some(s => s.binding === "MOVEMENT_CONTROL" && s.service === movement.name &&
    s.entrypoint === "MovementControl")) throw new Error("Mismatched motion authority");

movement.main = "worker/src/movement-interactions.js";
for (const file of [movement.main, motion.main, "worker/src/site-voice.js", "worker/src/voice-media.js",
  "worker/src/socket-home.js", "worker/src/site-roster.js", "worker/src/outside-duels.js",
  "worker/src/prop-ground.js", "worker/src/prop-catalog.js", "worker/src/prop-world.js", "worker/src/movement-authority.js",
  "worker/src/voice-transfer.js"]) {
  if (!existsSync(new URL("../" + file, import.meta.url))) throw new Error("Missing combined module " + file);
}
Object.assign(movement.vars, { MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", INTERACTION_PILOT: "1", DUEL_PILOT: "1", MOVEMENT_AUTHORITY: "1" });
motion.vars.MOTION_STREAMS = "1";
motion.durable_objects.bindings.push({ name: "ISLAND_ROOMS", class_name: "Room", script_name: island.name });
island.services.push(
  { binding: "MOVEMENT_CONTROL", service: movement.name, entrypoint: "MovementControl" },
  { binding: "MOTION_CONTROL", service: motion.name, entrypoint: "MotionControl" }
);
// The existing Room owns media. The independent provider pilot must stay off in this profile.
// A drain must continue serving returning travellers and the peers of existing accounts.
Object.assign(island.vars, { MOVEMENT_HOST: mode, SITE_ROSTER_ENABLED: "1", SITE_VOICE: "1",
  VOICE_TRANSFER: mode === "drain" ? "drain" : "1",
  VOICE_WIDE: "1", VOICE_SUPPRESS: "1", INTERACTION_PILOT: "1", DUEL_PILOT: "1",
  SERVER_PROPS: "1", MOVEMENT_AUTHORITY: "1", DESTINATION_ADMISSION: "1", DESTINATION_CASINO: "1", DESTINATION_SPHERE: "1",
  DESTINATION_ARCADE: "1", DESTINATION_STUDIO: "1", SITE_PM: "1", SITE_COMMONS: "1" });
for (const c of [island, motion, movement]) {
  const bindings = [...c.durable_objects.bindings.map(b => b.name), ...(c.services || []).map(s => s.binding)];
  if (new Set(bindings).size !== bindings.length) throw new Error("Duplicate staging binding on " + c.name);
}
process.stdout.write(JSON.stringify({ island, movement, motion }[service], null, 2) + "\n");
