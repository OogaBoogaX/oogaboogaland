// Private ingress for dedicated, supervised media machines. No public route,
// production binding, application key, operator grant or credential output.
const [run, ...other] = process.argv.slice(2);
if (other.length || !/^[0-9a-f]{32}$/.test(run || "")) throw new Error("One private run ID required");
const service = "obl-media-supervisor-" + run;
process.stdout.write(JSON.stringify({
  name: "obl-media-hosts-" + run, main: "worker/src/campaign-hosts.js",
  compatibility_date: "2026-10-02", workers_dev: false, preview_urls: false, limits: { cpu_ms: 30 },
  vars: { ENVIRONMENT: "crowd-staging", SITE_ORIGIN: "https://oogaboogaland-crowd-staging.wickedsmartbitcoin.workers.dev",
    CROWD_RUN: run },
  durable_objects: { bindings: [
    { name: "CONTROLLER", class_name: "CrowdController", script_name: "obl-media-controller-" + run },
    { name: "HOSTS", class_name: "CampaignHosts" }
  ] },
  services: [{ binding: "BROWSERS", service }, { binding: "INVENTORY", service, entrypoint: "BrowserInventory" },
    { binding: "READBACK", service, entrypoint: "BrowserReadback" }],
  migrations: [{ tag: "v1", new_sqlite_classes: ["CampaignHosts"] }]
}, null, 2) + "\n");
