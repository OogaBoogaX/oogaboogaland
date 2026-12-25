// Combined-tree release rehearsal. No provider, Wrangler, or production credentials.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { releaseConfigs, validateProfile } from "./multiplayer-release.mjs";
import { readJsonc } from "../worker/test/cloudflare-host.mjs";
import { multiplayerRuntime } from "../worker/src/multiplayer-runtime.js";

const sha = "9".repeat(40);
const split = { mode: "partitioned", sha, capacity: 200, owners: 64 };
const prod = profile => releaseConfigs("production", profile, { sha });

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
    { venues: ["casino"], drainVenues: ["studio"] }, { CROWD_RUN: "fixture" }])
    assert.throws(() => validateProfile("production", { ...split, ...bad }, sha));
});

test("contract: each island keeps its own storage, identity and media and both private edges point to it", () => {
  for (const target of ["staging", "production"]) {
    const base = readJsonc(new URL("../wrangler." + target + ".jsonc", import.meta.url));
    const { island, movement, motion } = releaseConfigs(target, split, { sha });
    for (const key of ["r2_buckets", "d1_databases", "ratelimits", "routes", "assets", "name"])
      assert.deepEqual(island[key], base[key]);
    for (const key of ["SITE_ORIGIN", "REALTIME_APP_ID", "GITHUB_CLIENT_ID"])
      assert.equal(island.vars[key], base.vars[key]);
    assert.equal(island.vars.VOICE_SUPPRESS, "0");
    assert.equal(island.vars.VOICE_TRANSFER, "1");
    assert.equal(island.vars.DESTINATION_CAPACITY, "200");
    assert.equal(island.vars.MOVEMENT_OWNER_LIMIT, "64");
    assert.equal(movement.vars.MOVEMENT_OWNER_LIMIT, "64");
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
        assert.match(job, /node scripts\/multiplayer-stage\.mjs "\$TREE"/);
        assert.match(job, /test "\$\(git rev-parse HEAD\^\{tree\}\)" = "\$TREE"/);
      }
    }
  }
});
