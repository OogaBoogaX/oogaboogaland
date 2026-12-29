// Combined-tree release rehearsal. No provider, Wrangler, or production credentials.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { releaseConfigs, validateProfile } from "./multiplayer-release.mjs";
import { readJsonc } from "../worker/test/cloudflare-host.mjs";
import { multiplayerRuntime } from "../worker/src/multiplayer-runtime.js";
import { privacy } from "../worker/src/bedroom-features.js";
import { checkSource, withPause } from "./roster-cutover.mjs";
import { paused, receipt, releasePlayers } from "../worker/src/roster-pause.js";
import { createHash } from "node:crypto";
import { SWEEP_MS } from "../worker/src/protocol.js";

const sha = "9".repeat(40);
const split = { mode: "partitioned", sha, siteLimit: 64, capacity: 200, owners: 64 };
const config = target => readJsonc(new URL("../wrangler." + target + ".jsonc", import.meta.url));
// Exercise the independent split options without opting in to the private HQ route.
const open = target => { const c = config(target); c.vars.PERSONAL_BEDROOMS = "0"; return { sha, base: c }; };
const prod = profile => releaseConfigs("production", profile, open("production"));

test("regression: a rehearsal must match the checked-in target, including its media and account", () => {
  const { base } = open("staging");
  for (const patch of [{ vars: { ...base.vars, SITE_ORIGIN: "https://oogabooga.land" } },
    { vars: { ...base.vars, REALTIME_APP_ID: "" } }, { account_id: "" },
    { vars: { ...base.vars, REALTIME_APP_ID: "foreign" } }, { account_id: "foreign" }])
    assert.throws(() => releaseConfigs("staging", split, { sha, base: { ...base, ...patch } }), /Island environment mismatch/);
});

test("rule: no synthetic credentials, guessed target or stale approval can enable game production", () => {
  const active = { ENVIRONMENT: "production", MULTIPLAYER_RELEASE: "partitioned-v1" };
  assert.equal(multiplayerRuntime(active), true);
  assert.equal(multiplayerRuntime({ ENVIRONMENT: "production", MOVEMENT_HOST: "partitioned" }), false);
  for (const key of ["CROWD_GRANT", "CROWD_CONTROLLER", "CROWD_RUN"])
    assert.equal(multiplayerRuntime({ ...active, [key]: "test" }), false);
  for (const environment of ["local", "crowd-staging", "", "STAGING"]) {
    assert.equal(multiplayerRuntime({ ...active, ENVIRONMENT: environment }), false);
    assert.throws(() => validateProfile(environment, split, sha));
  }
  for (const bad of [{ sha: null }, { sha: "1".repeat(40) }, { mode: "live" }, { capacity: 1001 },
    { owners: 31 }, { owners: 65 }, { owners: "40" }, { voice: false, transfer: true },
    { mode: "drain", transfer: true }, { mode: "roster" }, { venues: ["unknown"] },
    { venues: ["casino"], drainVenues: ["studio"] }, { unlinkedLands: ["outside"] }, { unlinkedLands: ["valhodl"] }, { CROWD_RUN: "fixture" }])
    assert.throws(() => validateProfile("production", { ...split, ...bad }, sha));
  for (const siteLimit of [31, 1001, 64.5, "64", null])
    assert.throws(() => validateProfile("production", { ...split, siteLimit }, sha));
  for (const mode of ["legacy", "roster"])
    assert.throws(() => validateProfile("production", { mode, siteLimit: 64, sha }, sha));
  assert.equal(validateProfile("production", { mode: "partitioned", sha, capacity: 1000 }, sha).siteLimit, 32);
  assert.equal(validateProfile("production", { ...split, siteLimit: 1000 }, sha).siteLimit, 1000);
});

test("regression: release preflight refuses a stale revision without writing deployment configs", () => {
  const profile = { mode: "partitioned", sha, owners: 48, siteLimit: 128, capacity: 128,
    venues: ["casino", "arcade", "studio", "sphere", "hq"] };
  const run = approved => spawnSync(process.execPath, ["scripts/multiplayer-release.mjs", "production", "preflight"], {
    cwd: new URL("../", import.meta.url), encoding: "utf8",
    env: { ...process.env, MULTIPLAYER_PROFILE: JSON.stringify({ ...profile, sha: approved }), RELEASE_SHA: sha }
  });
  const files = ["island", "motion", "movement"].map(role => new URL("../.multiplayer-" + role + ".json", import.meta.url));
  const snapshots = () => files.map(file => existsSync(file) ? readFileSync(file) : null);
  const before = snapshots();
  const stale = run("1".repeat(40));
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /must name the approved revision/);
  assert.match(stale.stderr, new RegExp(sha));
  const current = run(sha);
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /Validated production partitioned profile/);
  assert.deepEqual(snapshots(), before);
});

test("contract: each island keeps its own storage, identity and media and both private edges point to it", () => {
  for (const target of ["staging", "production"]) {
    const base = config(target);
    const { island, movement, motion } = releaseConfigs(target, split, open(target));
    for (const key of ["r2_buckets", "d1_databases", "ratelimits", "routes", "assets", "name"])
      assert.deepEqual(island[key], base[key]);
    for (const key of ["SITE_ORIGIN", "REALTIME_APP_ID", "GITHUB_CLIENT_ID"])
      assert.equal(island.vars[key], base.vars[key]);
    assert.equal(island.vars.VOICE_SUPPRESS, "0");
    assert.equal(island.vars.VOICE_TRANSFER, "1");
    assert.equal(island.vars.DESTINATION_CAPACITY, "200");
    assert.equal(island.vars.MOVEMENT_OWNER_LIMIT, "64");
    assert.equal(movement.vars.MOVEMENT_OWNER_LIMIT, "64");
    assert.equal(movement.vars.SITE_PLAYER_LIMIT, "64");
    for (const config of [movement, motion, island]) {
      assert.equal(config.vars.ENVIRONMENT, target);
      assert.equal(multiplayerRuntime(config.vars), true);
      assert.equal(config.vars.VOICE_PILOT, undefined);
      assert.equal(config.vars.HUNT_MATCHES, undefined);
      assert.ok(!JSON.stringify(config).includes("CROWD_"));
      if (config === island) continue;
      assert.equal(config.workers_dev, false);
      assert.equal(config.preview_urls, false);
      assert.ok(config.name.endsWith("-" + target));
      assert.equal(island.services.filter(s => s.service === config.name).length, 1);
    }
    assert.equal(motion.services[0].service, movement.name);
    assert.equal(motion.durable_objects.bindings.find(b => b.name === "ISLAND_ROOMS").script_name, island.name);
  }
});

test("rule: split bedrooms require an open HQ and the reviewed site limit, and a drain is never held back", () => {
  for (const target of ["staging", "production"]) {
    assert.equal(privacy(config(target).vars), true);
    assert.throws(() => releaseConfigs(target, split, { sha }), /Personal bedrooms/);
    const hq = { mode: "partitioned", sha, siteLimit: 64, capacity: 64, venues: ["casino", "arcade", "studio", "sphere", "hq"] };
    for (const patch of [{ siteLimit: 32 }, { siteLimit: 65 }, { capacity: 32 }, { capacity: 65 }, { venues: ["casino"] }, { drainVenues: ["hq"] }])
      assert.throws(() => releaseConfigs(target, { ...hq, ...patch }, { sha }), /Personal bedrooms/);
    const base = config(target);
    base.vars.CHARACTER_REPOS = "0";
    assert.throws(() => releaseConfigs(target, hq, { sha, base }), /Personal bedrooms/);
    const active = releaseConfigs(target, hq, { sha });
    assert.equal(active.island.vars.DESTINATION_HQ, "1");
    assert.equal(privacy(active.island.vars), true);
    assert.equal(privacy(active.island.vars, "island-hq"), true);
    for (const name of ["island", "island:1", "island:2", "arcade"])
      assert.equal(privacy(active.island.vars, name), false);
    assert.equal(active.island.vars.DESTINATION_ADMISSION, "1");
    assert.equal(active.movement.vars.SITE_PLAYER_LIMIT, "64");
    const larger = { ...hq, siteLimit: 128, capacity: 128 };
    for (const patch of [{ siteLimit: 64 }, { capacity: 64 }, { siteLimit: 129, capacity: 129 }, { venues: ["arcade"] }])
      assert.throws(() => releaseConfigs(target, { ...larger, ...patch }, { sha }), /Personal bedrooms/);
    for (const mode of ["partitioned", "drain"]) {
      const { island, movement } = releaseConfigs(target, { ...larger, mode }, { sha });
      assert.equal(island.vars.DESTINATION_CAPACITY, "128");
      assert.equal(privacy(island.vars, "island-hq"), true);
      assert.equal(privacy(island.vars, "island:1"), false);
      assert.equal(movement.vars.SITE_PLAYER_LIMIT, "128");
    }
    const drain = releaseConfigs(target, { ...hq, mode: "drain", drainVenues: ["hq"] }, { sha });
    assert.equal(drain.island.vars.DESTINATION_DRAIN, "island-hq");
    assert.equal(drain.island.vars.DESTINATION_HQ, "1");
    const { island } = releaseConfigs(target, { ...split, mode: "drain" }, { sha });
    const brief = releaseConfigs(target, { mode: "drain", sha }, { sha }).island.vars;
    assert.equal(brief.DESTINATION_CAPACITY, "128");
    assert.equal(drain.island.vars.DESTINATION_CAPACITY, "128");
    for (const vars of [brief, island.vars]) {
      assert.equal(vars.DESTINATION_HQ, "1");
      assert.ok(+vars.DESTINATION_CAPACITY >= 128);
      assert.equal(privacy(vars, "island-hq"), true);
      assert.equal(privacy(vars, "island:1"), false);
    }
    assert.equal(privacy({ ...island.vars, DESTINATION_HQ: "0" }), false, "no home offers what it cannot keep");
    assert.equal(privacy(island.vars, "island:1"), false);
    assert.equal(privacy(island.vars, "island"), true, "the original Room still owns its connected players");
    for (const mode of ["roster", "legacy"])
      assert.equal(privacy(releaseConfigs(target, { mode, sha }, { sha }).island.vars), true, mode);
  }
});

test("contract: the one-time switch requires a roster and two consecutive empty observations before admission", async () => {
  const live = [{ percentage: 100 }];
  const bindings = Object.entries({ ENVIRONMENT: "production", MOVEMENT_HOST: "off", SITE_ROSTER_ENABLED: "1", SITE_VOICE: "1" })
    .map(([name, text]) => ({ type: "plain_text", name, text }));
  checkSource(live, bindings);
  assert.throws(() => checkSource([], bindings));
  assert.throws(() => checkSource(live, bindings.slice(1)));
  assert.throws(() => checkSource(live, bindings.filter(b => b.name !== "SITE_VOICE")));
  for (const name of ["MOVEMENT_CONTROL", "MOTION_CONTROL", "ROSTER_PAUSE_DIGEST"])
    assert.throws(() => checkSource(live, [...bindings, { name }]));
  const log = [], publish = role => log.push(role), answers = [true, false, true, true];
  await withPause(publish, async () => answers.shift(), async () => {});
  assert.deepEqual(answers, []);
  assert.deepEqual(log, ["pause"]);
  // A lone listener can have an empty receiver. Its inspection period can
  // end just after an alarm, leaving cleanup until the following sweep.
  let elapsed = 0;
  await withPause(publish, async () => elapsed >= 20000 + SWEEP_MS, async ms => { elapsed += ms; });
  assert(elapsed > 20000 + SWEEP_MS);
  assert.deepEqual(log, ["pause", "pause"]);
  await assert.rejects(withPause(publish, async () => { throw new Error("offline"); }, async () => {}), /empty/);
  assert.deepEqual(log, ["pause", "pause", "pause", "resume"]);
});

test("rule: the temporary island blocks entry but keeps chat and media cleanup and requires a private receipt", async () => {
  for (const path of ["/room", "/api/voice/join"]) assert.equal(paused(path, "/api/voice/"), true);
  for (const path of ["/community", "/voice/leave", "/voice/unpublish", "/voice/close"])
    assert.equal(paused(path, "/voice/"), false);
  const released = [], key = "Bearer test", digest = createHash("sha256").update(key).digest("hex");
  const env = { ROSTER_PAUSE_DIGEST: digest, ROOM: { getByName: name => ({
    releaseRosterPlayers() { released.push(name); return true; }
  }) } };
  const request = authorization => new Request("https://example.org/api/roster-pause",
    { method: "POST", headers: { authorization } });
  assert.equal((await receipt(request("wrong"), env)).status, 404);
  assert.deepEqual(released, []);
  const r = await receipt(request(key), env);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("x-roster-pause"), digest);
  assert.deepEqual(released, ["island", "emberden-aquarium"]);
  const chat = { readyState: 1, deserializeAttachment: () => ({ community: true }) };
  const room = { ctx: { id: { name: "island" }, getWebSockets: () => [chat] }, env: { MOVEMENT_HOST: "off" },
    players: new Map([[1, { id: 1, held: true }]]), sockets: new Map(), joins: new Map(), cleanupJobs: [{}],
    pendingAdmissions: () => 0, evict(p, reason) { assert.equal(reason, "stale"); this.players.delete(p.id); } };
  assert.equal(releasePlayers(room), false);
  assert.equal(room.players.size, 0);
  room.cleanupJobs.pop();
  assert.equal(releasePlayers(room), true);
  room.ctx.getWebSockets = () => [{ readyState: 1, deserializeAttachment: () => null }];
  assert.equal(releasePlayers(room), false);
});

test("rule: rollback preserves the roster migration and current routes while refusing new transfers", () => {
  const retired = prod({ mode: "legacy", sha }), roster = prod({ mode: "roster", sha });
  assert.deepEqual(Object.keys(retired), ["island"]);
  assert.equal(multiplayerRuntime(retired.island.vars), false);
  assert.equal(retired.island.vars.SITE_ROSTER_ENABLED, "0");
  assert.equal(roster.island.vars.SITE_ROSTER_ENABLED, "1");
  assert.equal(roster.island.vars.MOVEMENT_HOST, "off");
  const active = prod({ ...split, venues: ["studio", "arcade"], drainVenues: ["arcade"], suppress: true });
  const rollback = prod({ ...split, venues: ["studio", "arcade"], mode: "drain" });
  assert.equal(active.island.vars.DESTINATION_DRAIN, "arcade");
  assert.equal(active.island.vars.UNLINKED_LANDS, undefined);
  assert.equal(prod({ ...split, unlinkedLands: ["dsb", "byzantine-keep"] }).island.vars.UNLINKED_LANDS, "dsb,byzantine-keep");
  assert.equal(active.island.vars.VOICE_SUPPRESS, "1");
  assert.equal(rollback.island.vars.DESTINATION_CASINO, "0");
  assert.equal(rollback.island.vars.DESTINATION_ARCADE, "1");
  assert.equal(rollback.island.vars.MOVEMENT_HOST, "drain");
  assert.equal(rollback.island.vars.VOICE_TRANSFER, "drain");
  assert.deepEqual(rollback.island.services, active.island.services);
  assert.deepEqual(retired.island.migrations, active.island.migrations);
  assert.equal(retired.island.migrations.filter(m => m.tag === "v7").length, 1);
  for (const name of ["staging", "production"]) {
    const source = readFileSync(new URL("../.github/workflows/cloudflare-" + name + ".yml", import.meta.url), "utf8");
    assert.match(source, /id: multiplayer/);
    assert.match(source, /steps\.multiplayer\.outputs\.config/);
    const [build, check, deploy] = source.split(/^  (?:check|deploy):\n/m);
    assert.match(check, /node --test .*scripts\/multiplayer-release\.test\.mjs/);
    assert.doesNotMatch(build + check, /secrets\./);
    assert.doesNotMatch(deploy, /node --test/);
    assert.match(deploy, /steps\.multiplayer\.outcome == 'success'/);
    if (name === "production") {
      assert.match(build, /if: github\.ref == 'refs\/heads\/rock'/);
      assert.match(check, /if: github\.ref == 'refs\/heads\/rock'/);
      assert.doesNotMatch(source, /multiplayer_tree/);
    } else {
      assert.match(deploy, /^    needs: \[build, check\]\n    if: .*!cancelled\(\) && needs\.build\.result == 'success' && needs\.check\.result == 'success'/,
        "an ordinary run skips preview-guard and still deploys");
      for (const job of [build, check, deploy]) {
        assert.match(job, /node scripts\/multiplayer-tree\.mjs "\$TREE"/);
        assert.match(job, /test "\$\(git rev-parse HEAD\^\{tree\}\)" = "\$TREE"/);
      }
    }
  }
});
