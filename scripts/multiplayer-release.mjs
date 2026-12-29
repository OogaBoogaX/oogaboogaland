// Render reviewed multiplayer profiles onto the target's own island config.
// No network, account credentials, generated source, or change to checked-in defaults.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readJsonc } from "../worker/test/cloudflare-host.mjs";
import { LANDS } from "../worker/src/linked-zones.js";

const here = fileURLToPath(new URL("..", import.meta.url));
const modes = ["legacy", "roster", "partitioned", "drain"];
const keys = new Set(["mode", "sha", "siteLimit", "capacity", "owners", "suppress", "voice", "transfer", "venues", "drainVenues", "unlinkedLands"]);
const venues = { casino: "emberden-casino", arcade: "arcade", studio: "dsb-studio", sphere: "timechain-sphere", hq: "island-hq" };
const publicVenues = Object.freeze(Object.keys(venues).filter(name => name !== "hq"));
const islandFlags = ["MOVEMENT_HOST", "SITE_ROSTER_ENABLED", "SITE_VOICE", "VOICE_TRANSFER", "VOICE_WIDE",
  "VOICE_SUPPRESS", "INTERACTION_PILOT", "DUEL_PILOT", "SERVER_PROPS", "MOVEMENT_AUTHORITY",
  "DESTINATION_ADMISSION", "SITE_PM", "SITE_COMMONS"];

function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}

export function validateProfile(environment, profile, sha) {
  requireCondition(["production", "staging"].includes(environment) &&
    modes.includes(profile?.mode) && Object.keys(profile).every(k => keys.has(k)), "Invalid multiplayer target or profile");
  if (environment === "production" || profile.sha !== undefined) {
    const validSha = typeof sha === "string" && /^[0-9a-f]{40}$/.test(sha);
    requireCondition(validSha && profile.sha === sha,
      "The multiplayer profile must name the approved revision" + (validSha ? " (" + sha + ")" : "") +
      ". Confirm the exact release and its approved profile before dispatching.");
  }
  const { mode, siteLimit = 32, capacity = 32, owners = 48, voice = mode !== "legacy", suppress = false,
    transfer = voice && mode === "partitioned", venues: open = publicVenues, drainVenues = [], unlinkedLands = [] } = profile;
  const split = mode === "partitioned" || mode === "drain";
  requireCondition(Number.isInteger(siteLimit) && siteLimit >= 32 && siteLimit <= 1000 &&
    Number.isInteger(capacity) && capacity >= 32 && capacity <= 1000 &&
    Number.isInteger(owners) && owners >= 32 && owners <= 64, "Invalid multiplayer capacity");
  requireCondition([voice, suppress, transfer].every(v => typeof v === "boolean") &&
    (!transfer || voice && mode === "partitioned") && (!suppress || voice && split) &&
    (mode !== "legacy" || !voice), "Incompatible voice settings");
  requireCondition(split || ["siteLimit", "capacity", "owners", "venues", "drainVenues", "unlinkedLands"].every(k => !(k in profile)),
    "Unpartitioned profile cannot set placement");
  requireCondition(Array.isArray(open) && open.every(v => typeof v === "string" && Object.hasOwn(venues, v)) &&
    new Set(open).size === open.length && Array.isArray(drainVenues) && drainVenues.every(v => open.includes(v)) &&
    new Set(drainVenues).size === drainVenues.length, "Invalid destination selection");
  requireCondition(Array.isArray(unlinkedLands) && unlinkedLands.every(l => l !== "outside" && LANDS.has(l)) &&
    new Set(unlinkedLands).size === unlinkedLands.length, "Invalid unlinked lands");
  return { mode, split, siteLimit, capacity, owners, voice, suppress, transfer, open, drainVenues, unlinkedLands };
}

export function releaseConfigs(environment, profile, { root = here, sha, base } = {}) {
  const { mode, split, siteLimit, capacity, owners, voice, suppress, transfer, open, drainVenues, unlinkedLands } =
    validateProfile(environment, profile, sha);
  const production = environment === "production";
  const expected = readJsonc(pathToFileURL(join(root, "wrangler." + environment + ".jsonc")));
  const island = base ?? expected;
  const origin = production ? "https://oogabooga.land" : "https://oogaboogaland-staging.wickedsmartbitcoin.workers.dev";
  requireCondition(island.name === "oogaboogaland-" + environment && island.main === "worker/src/index.js" &&
    island.vars.ENVIRONMENT === environment && island.vars.SITE_ORIGIN === origin &&
    island.vars.REALTIME_APP_ID && island.vars.REALTIME_APP_ID === expected.vars.REALTIME_APP_ID &&
    island.account_id && island.account_id === expected.account_id &&
    (!production || island.workers_dev === false && island.preview_urls === false), "Island environment mismatch");
  // All bedroom doors share one HQ. Require the reviewed size and an
  // explicit route to it. Never block a rollback to drain.
  const bedrooms = mode === "partitioned" && island.vars.PERSONAL_BEDROOMS === "1";
  requireCondition(mode !== "partitioned" || !open.includes("hq") || bedrooms,
    "The HQ route requires personal bedrooms");
  requireCondition(!bedrooms || (siteLimit === 64 || siteLimit === 128) && capacity === siteLimit &&
    open.includes("hq") && !drainVenues.includes("hq") &&
    island.vars.CHARACTER_REPOS === "1", "Personal bedrooms require matching siteLimit and capacity of 64 or 128, character repositories and an open HQ");
  for (const file of ["worker/src/multiplayer-runtime.js", "worker/src/site-roster.js", "worker/src/site-voice.js"]) {
    requireCondition(existsSync(join(root, file)), "Missing combined source " + file);
  }
  const v = island.vars, bindings = island.durable_objects.bindings;
  requireCondition(![...Object.keys(v), ...bindings.map(b => b.name), ...island.services.map(s => s.binding)]
    .some(name => /^CROWD_|^VOICE_(CONTROL|ROOM_PILOT|PILOT|AUTHORITY|RECEIVER)$/.test(name)), "Unexpected test binding");
  if (!bindings.some(b => b.name === "ROSTER")) {
    requireCondition(production && island.migrations.at(-1).tag === "v6", "Review the roster migration sequence");
    bindings.push({ name: "ROSTER", class_name: "SiteRoster" });
    island.migrations.push({ tag: "v7", new_sqlite_classes: ["SiteRoster"] });
  }
  requireCondition(bindings.some(b => b.name === "ROSTER" && b.class_name === "SiteRoster" && !b.script_name) &&
    island.migrations.some(m => m.tag === "v7" && m.new_sqlite_classes?.includes("SiteRoster")), "Missing roster migration");
  v.SITE_ROSTER_ENABLED = mode === "legacy" ? "0" : "1";
  v.MOVEMENT_HOST = "off";
  v.SITE_VOICE = voice ? "1" : "0";
  v.SITE_PM = v.SITE_ROSTER_ENABLED;
  if (production && mode !== "legacy") v.MULTIPLAYER_RELEASE = "partitioned-v1";
  if (!split) return { island };

  // Reuse the checked combined topology. Copy only game switches into the
  // island. Production retains its own origins, limits, D1, R2, OAuth and SFU.
  function render(role) {
    const args = ["scripts/partition-config.mjs", role, mode];
    if (role === "island") args.push(String(capacity));
    return JSON.parse(execFileSync(process.execPath, args,
      { cwd: root, encoding: "utf8", env: { ...process.env, MOVEMENT_OWNER_LIMIT: String(owners) } }));
  }
  const template = render("island"), movement = render("movement"), motion = render("motion");
  for (const [role, config] of Object.entries({ movement, motion })) {
    requireCondition(config.name === "oogaboogaland-" + role + "-staging" && config.workers_dev === false &&
      config.preview_urls === false && !config.routes && !config.route && !config.assets &&
      !config.r2_buckets && !config.d1_databases, "Invalid private service");
    config.name = "oogaboogaland-" + role + "-" + environment;
    config.vars.ENVIRONMENT = environment;
    if (production) config.vars.MULTIPLAYER_RELEASE = "partitioned-v1";
    config.durable_objects.code_update_strategy = { mode: "immediate" };
  }
  requireCondition(motion.services.length === 1 && motion.services[0].binding === "MOVEMENT_CONTROL" &&
    !movement.services?.length, "Unexpected private service binding");
  motion.services[0].service = movement.name;
  const rooms = motion.durable_objects.bindings.find(b => b.name === "ISLAND_ROOMS");
  requireCondition(rooms?.class_name === "Room" && rooms.script_name === template.name, "Wrong Room namespace");
  rooms.script_name = island.name;
  for (const [binding, service, entrypoint] of [["MOVEMENT_CONTROL", movement.name, "MovementControl"],
      ["MOTION_CONTROL", motion.name, "MotionControl"]]) {
    requireCondition(!island.services.some(s => s.binding === binding), "Duplicate internal service");
    island.services.push({ binding, service, entrypoint });
  }
  for (const k of islandFlags) {
    requireCondition(template.vars[k] !== undefined, "Missing combined switch " + k);
    v[k] = template.vars[k];
  }
  v.MOVEMENT_OWNER_LIMIT = movement.vars.MOVEMENT_OWNER_LIMIT = String(owners);
  movement.vars.SITE_PLAYER_LIMIT = String(siteLimit);
  if (capacity > 32) v.DESTINATION_CAPACITY = String(capacity);
  for (const name in venues) v["DESTINATION_" + name.toUpperCase()] = open.includes(name) ? "1" : "0";
  // An abbreviated rollback must still route existing occupants to their
  // locks. Global drain already refuses all new seats and venue entrances.
  if (mode === "drain" && v.PERSONAL_BEDROOMS === "1") {
    v.DESTINATION_HQ = "1";
    // The previous release may be larger than the rollback profile. Keep
    // room for every returning seat until the directory empties.
    v.DESTINATION_CAPACITY = String(Math.max(capacity, 128));
  }
  requireCondition(!bedrooms || v.DESTINATION_HQ === "1" && v.DESTINATION_ADMISSION === "1",
    "Personal bedrooms require HQ destination admission");
  if (drainVenues.length) v.DESTINATION_DRAIN = drainVenues.map(name => venues[name]).join(",");
  if (unlinkedLands.length) v.UNLINKED_LANDS = unlinkedLands.join(",");
  v.SITE_VOICE = voice ? "1" : "0";
  v.VOICE_WIDE = voice ? "1" : "drain";
  v.VOICE_TRANSFER = transfer ? "1" : "drain";
  v.VOICE_SUPPRESS = suppress ? "1" : "0";
  return { movement, motion, island };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [environment, action, ...other] = process.argv.slice(2);
  requireCondition(["island", "motion", "movement", "preflight", "prepare"].includes(action) &&
    !other.length, "Expected environment and role, preflight or prepare");
  const profile = JSON.parse(process.env.MULTIPLAYER_PROFILE || "null");
  const configs = releaseConfigs(environment, profile, { sha: process.env.RELEASE_SHA });
  if (action === "preflight") {
    process.stdout.write("Validated " + environment + " " + profile.mode + " profile for " + (process.env.RELEASE_SHA || "unpinned staging") + "\n");
  } else if (action === "prepare") {
    if (environment === "production") requireCondition(process.env.GITHUB_REF === "refs/heads/rock",
      "Production requires rock");
    for (const [role, config] of Object.entries(configs)) {
      writeFileSync(join(here, ".multiplayer-" + role + ".json"), JSON.stringify(config, null, 2) + "\n", { flag: "wx" });
    }
    process.stdout.write("Prepared " + environment + " " + profile.mode + " " + Object.keys(configs).join(", ") + "\n");
  } else {
    requireCondition(configs[action], "No private service in this mode");
    process.stdout.write(JSON.stringify(configs[action], null, 2) + "\n");
  }
}
