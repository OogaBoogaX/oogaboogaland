// Isolated media campaign. The independently managed browser supervisor has
// its own credential boundary. Never attach shared island or chat resources.
import { CROWD_ORIGIN } from "../worker/src/crowd-fixtures.js";

const args = process.argv.slice(2), bootstrap = args.at(-1) === "--bootstrap";
if (bootstrap) args.pop();
const [role, run] = args;
if (args.length !== 2 || !["registry", "controller", "cleanup", "room", "supervisor"].includes(role) ||
    !/^[0-9a-f]{32}$/.test(run)) throw new Error("Expected media role and run ID");
const name = role => "obl-media-" + role + "-" + run;
const binding = (name, class_name, script_name) => ({ name, class_name, script_name });
const service = (binding, role, entrypoint) => ({ binding, service: name(role), entrypoint });
const machines = service("CROWD_MACHINES", "supervisor", "BrowserInventory");
const profiles = {
  supervisor: ["crowd/supervisor.js", { CROWD_RUN: run }, [binding("CROWD_SUPERVISOR", "BrowserSupervisor"),
    binding("CROWD_REGISTRY", "CrowdMediaRegistry", name("registry")),
    binding("CROWD_CONTROLLER", "CrowdController", name("controller")),
    binding("CROWD_ROOMS", "CrowdRoom", name("room"))], []],
  registry: ["crowd/registry.js", { CROWD_RUN: run }, [binding("CROWD_REGISTRY", "CrowdMediaRegistry")], [machines]],
  controller: ["src/crowd-controller.js", {}, [binding("CROWD_CONTROLLER", "CrowdController"),
    binding("CROWD_GUARD", "CrowdGuard")], [service("CROWD_CLEANUP", "cleanup", "CrowdCleanup")]],
  cleanup: ["src/crowd-cleanup.js", {}, [binding("CROWD_GUARD", "CrowdGuard", name("controller")),
    binding("CROWD_ROOMS", "CrowdRoom", name("room"))], [machines, service("CROWD_MEDIA", "registry", "MediaInventory")]],
  room: ["src/crowd-room.js", { CROWD_ROOM_MODE: "isolated" },
    [binding("CROWD_ROOMS", "CrowdRoom"), binding("CROWD_CONTROLLER", "CrowdController", name("controller"))], []]
};
const [path, vars, bindings, services] = profiles[role];
const local = bindings.filter(b => !b.script_name);
const output = { name: name(role), main: "worker/" + path, compatibility_date: "2026-10-02",
  workers_dev: false, preview_urls: false, limits: { cpu_ms: 30 },
  vars: bootstrap ? { ENVIRONMENT: "disabled" } : { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: CROWD_ORIGIN, ...vars },
  durable_objects: { bindings: bootstrap ? local : bindings }, services: bootstrap ? [] : services };
if (local.length) output.migrations = [{ tag: "v1", new_sqlite_classes: local.map(b => b.class_name) }];
process.stdout.write(JSON.stringify(output, null, 2) + "\n");
