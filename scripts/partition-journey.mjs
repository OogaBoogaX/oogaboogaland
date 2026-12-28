// Offline workerd exercise for a checkout combining #1481–#1491. Use Wrangler's
// installed local engine. No downloads, credentials, DNS or provider calls.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { memoryD1, readJsonc } from "../worker/test/cloudflare-host.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(new URL("../worker/package.json", import.meta.url));
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
const control = { name: "movement", entrypoint: "MovementControl" };
const local = className => ({ className, useSQLite: true });
const production = process.argv[2] === "--production-profile";
const [count, ...other] = process.argv.slice(production ? 3 : 2);
if (other.length || count !== undefined && !["64", "128", "200", "500", "1000"].includes(count))
  throw new Error("Usage: node scripts/partition-journey.mjs [--production-profile] [64|128|200|500|1000]");

// The approved revision is synthetic here. The runtime has no remote
// namespaces, credentials or outbound fetch, including on the production path.
const sha = "a".repeat(40);
const hq = production && (count === "64" || count === "128");
let profiles;
if (production) {
  const base = readJsonc(new URL("../wrangler.production.jsonc", import.meta.url));
  // Both bedroom profiles have a bedroom authority and disposable D1.
  if (!hq) base.vars.PERSONAL_BEDROOMS = "0";
  const options = hq ? { capacity: Number(count), venues: ["casino", "arcade", "studio", "sphere", "hq"] } : { capacity: 200 };
  profiles = (await import("./multiplayer-release.mjs"))
    .releaseConfigs("production", { mode: "partitioned", sha, siteLimit: Number(count || 64), ...options }, { sha, base });
}

function worker(name, entry, durableObjects, serviceBindings) {
  const args = ["scripts/partition-config.mjs", name, "partitioned"];
  const config = production ? profiles[name] : JSON.parse(execFileSync(process.execPath, args, { cwd: root }));
  const modules = [], seen = new Set();
  // Use the same files the Worker imports. workerd's in-memory source
  // loader takes ES modules, so wrap generated JSON in a default export.
  function load(path) {
    if (seen.has(path)) return;
    seen.add(path);
    const source = readFileSync(join(root, path), "utf8");
    const json = path.endsWith(".json");
    const contents = json ? "export default " + source : source.replace(/ with \{ type: "json" \}/g, "");
    modules.push({ type: "ESModule", path, contents });
    if (!json) for (const [, rel] of source.matchAll(/(?:from|import)\s+["'](\.[^"']+)["']/g))
      load(join(dirname(path), rel));
  }
  load(entry || config.main);
  const bindings = { ENVIRONMENT: config.vars.ENVIRONMENT };
  for (const [key, value] of Object.entries(config.vars)) {
    if (value === "1" || ["MOVEMENT_HOST", "MOVEMENT_OWNER_LIMIT", "SITE_PLAYER_LIMIT", "MULTIPLAYER_RELEASE", "DESTINATION_CAPACITY"]
        .includes(key)) bindings[key] = value;
  }
  if (entry && !production) Object.assign(bindings, { HUNT_MATCHES: "1", DESTINATION_CAPACITY: "200" });
  if (!production && name === "movement" && count) bindings.SITE_PLAYER_LIMIT = count;
  if (entry && !hq) bindings.CHARACTER_REPOS = "0";
  if (entry && count) bindings.LOCAL_RAMP = count;
  return { name, compatibilityDate: config.compatibility_date, modules, bindings, durableObjects, serviceBindings,
    ...(entry && hq ? { d1Databases: ["DB"] } : {}),
    outboundService: () => new Response("Offline", { status: 403 }) };
}

// Use the migrated schema, including the ownership view and guest triggers.
// Copy no persistent rows or identifiers from either deployed environment.
async function seedBedrooms(db) {
  const { raw } = memoryD1(new URL("../worker/migrations/", import.meta.url));
  try {
    const schema = raw.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all();
    await db.batch(schema.map(({ sql }) => db.prepare(sql)));
  } finally { raw.close(); }
  // Match the equipment session header issued by the offline edge for each player.
  const player = db.prepare("INSERT INTO players(id,login,created_at,last_login_at) VALUES (?,?,0,1)");
  await db.batch([
    ...Array.from({ length: Number(count) }, (_, i) => player.bind(10001 + i, "fixture" + (10001 + i))),
    db.prepare(`INSERT INTO sessions(token_hash,player_id,created_at,expires_at)
      SELECT printf('%064x',id),id,unixepoch(),unixepoch()+3600 FROM players`),
    db.prepare("INSERT INTO character_repos(player_id,repo_id) VALUES (10002,1)"),
    db.prepare("INSERT INTO main_room_claims(room_key,player_id,repo_id) VALUES ('HQ-34',10002,1)"),
    db.prepare("INSERT INTO bedroom_privacy(player_id,locked) VALUES (10002,1)")
  ]);
}

const runtime = new Miniflare(convertV4MiniflareOptions({ host: "127.0.0.1", workers: [
  worker("island", "worker/test/partition-journey.js", {
    ROOM: local("Island"), ROSTER: local("SiteRoster"), GAMES: local("GameHost")
  }, { MOVEMENT_CONTROL: control, MOTION_CONTROL: { name: "motion", entrypoint: "MotionControl" } }),
  worker("movement", null, { MOVEMENT: local("MovementDirectory"), MOVEMENT_OWNERS: local("MovementOwner") }),
  worker("motion", null, { MOTION: local("MotionNode"), MOTION_TOPOLOGY: local("MotionTopology"),
    ISLAND_ROOMS: { ...local("Island"), scriptName: "island" } }, { MOVEMENT_CONTROL: control })
] }));
try {
  if (hq) await seedBedrooms(await runtime.getD1Database("DB", "island"));
  const response = await runtime.dispatchFetch("http://localhost/");
  const result = await response.text();
  assert.equal(response.status, 200, result.slice(0, 600));
  if (count) {
    const report = JSON.parse(result);
    assert.equal(report.sockets, Number(count));
    assert.ok(report.moves > 0 && report.drained && report.repaired && report.seen === report.sockets - 1);
    if (hq) assert.deepEqual(report.hq, { denied: true, observers: Number(count) - 1, returned: true,
      together: Number(count), ownerInside: true, privateDelivery: true, deniedAtCapacity: true, back: Number(count), drained: true });
    process.stdout.write(result + "\n");
  } else if (production) {
    assert.deepEqual(JSON.parse(result), { revisions: [2, 3, 4, 5], huntPilot: false });
    process.stdout.write("Passed production profile voice transfers and isolation of the private match pilot.\n");
  } else {
    assert.deepEqual(JSON.parse(result), { revisions: [2, 3, 4, 5], hunts: 2, replay: 403, foreign: 403 });
    process.stdout.write("Passed four voice handoffs, two independent hunts, replay and foreign ticket refusal.\n");
  }
} finally {
  await runtime.dispose();
}
