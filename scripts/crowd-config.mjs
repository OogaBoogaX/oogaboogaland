// Render private, per-run Worker bindings. No routes, bearer, issuer grant,
// D1, KV, public island namespace, production services or deployment calls.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { CROWD_ORIGIN } from "../worker/src/crowd-fixtures.js";

import { phaseCase, phaseLimits } from "./phase-cases.mjs";

const args = process.argv.slice(2);
const bootstrap = args.at(-1) === "--bootstrap";
if (bootstrap) args.pop();
const job = args.at(-2) === "--case" ? phaseCase(args.splice(-2)[1]) : null;
const inspect = args.at(-1) === "--inspect";
if (inspect) args.pop();
const layout = ["--two-homes", "--two-owners"].includes(args.at(-1)) ? args.pop().slice(2) : null;
const [role, run, count, root = ".", ...extra] = args;
if (extra.length || !["controller", "room", "cleanup", "movement", "motion", "generator"].includes(role) ||
    !/^[a-f0-9]{32}$/.test(run) || !/^[1-9]\d{0,2}$/.test(count) || +count > 200) throw new Error("Expected private role, 32-hex run ID, generator count and optional combined checkout");
const name = key => "obl-crowd-" + key + "-" + run;
const local = (name, class_name) => ({ name, class_name });
const remote = (key, owner, cls) => ({ ...local(key, cls), script_name: name(owner) });
const service = (binding, target, entrypoint) => ({ binding, service: name(target), entrypoint });
const campaign = remote("CROWD_CONTROLLER", "controller", "CrowdController");
const rooms = remote("CROWD_ROOMS", "room", "CrowdRoom");
const movement = service("MOVEMENT_CONTROL", "movement", "MovementControl");
const motion = service("MOTION_CONTROL", "motion", "MotionControl");
const isolated = { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: CROWD_ORIGIN };
const scoped = { ...isolated, CROWD_RUN: run };
const assigned = { ...scoped, CROWD_GENERATORS: count };
const profiles = {
  controller: ["src/crowd-controller.js", assigned, [local("CROWD_CONTROLLER", "CrowdController"),
    local("CROWD_GUARD", "CrowdGuard")], [service("CROWD_CLEANUP", "cleanup", "CrowdCleanup")]],
  cleanup: ["src/crowd-cleanup.js", scoped, [remote("CROWD_GUARD", "controller", "CrowdGuard"), rooms],
    [service("CROWD_MACHINES", "generator", "MachineInventory"), movement, motion]],
  room: ["src/crowd-room.js", { ...scoped, CROWD_ROOM_MODE: "partitioned" },
    [local("CROWD_ROOMS", "CrowdRoom"), campaign], [movement, motion]],
  movement: ["src/movement-interactions.js", { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", INTERACTION_PILOT: "1", DUEL_PILOT: "1",
    DENSITY_BALANCE: "1", MOVEMENT_AUTHORITY: "1" },
    [local("MOVEMENT", "MovementDirectory"), local("MOVEMENT_OWNERS", "MovementOwner")], []],
  motion: ["motion/transport.js", { ENVIRONMENT: "staging", MOTION_STREAMS: "1" },
    [local("MOTION", "MotionNode"), local("MOTION_TOPOLOGY", "MotionTopology"),
      remote("ISLAND_ROOMS", "room", "CrowdRoom")], [movement]],
  generator: ["crowd/host.js", assigned, [campaign, rooms, local("GENERATORS", "GeneratorMachine")], [movement]]
};
for (const path of ["worker/src/socket-home.js", "worker/src/movement-authority.js", "worker/src/prop-ground.js",
  "worker/src/duel-terrain.gen.js", "worker/src/movement-directory.js", "worker/motion/transport.js"])
  if (!existsSync(resolve(root, path))) throw new Error("Missing combined source " + path);
if (role === "movement" && layout) {
  profiles.movement[0] = "crowd/placement.js";
  profiles.movement[1].CROWD_LAYOUT = layout;
}
const [entry, vars, bindings, services] = profiles[role];
if (["room", "movement", "motion", "cleanup"].includes(role)) vars.MOVEMENT_OWNER_LIMIT = "48";
if (role === "room" && inspect) bindings.push(local("CROWD_INSPECTOR", "CrowdInspector"));
if (job) {
  const special = ["two-homes", "two-owners"].includes(job.layout) ? job.layout : null;
  if (job.machines !== +count || job.inspect !== inspect || layout !== special) throw new Error("Wrong case topology");
  if (role === "room") vars.CROWD_MOTION_LIMITS = JSON.stringify(phaseLimits(job));
}
const classes = bindings.filter(b => !b.script_name).map(b => b.class_name);
const output = { name: name(role), main: "worker/" + entry, compatibility_date: "2026-10-02",
  workers_dev: false, preview_urls: false, limits: { cpu_ms: 30 }, vars, durable_objects: { bindings }, services };
if (classes.length) output.migrations = [{ tag: "v1", new_sqlite_classes: classes }];
if (bootstrap) {
  output.vars = { ENVIRONMENT: "disabled" };
  output.services = [];
  output.durable_objects.bindings = bindings.filter(b => !b.script_name);
}
process.stdout.write(JSON.stringify(output, null, 2) + "\n");
