// First split only, inside the serialized production workflow. Publish
// private services before interrupting traffic. Never undo a split whose
// public deployment might already have started.
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { releaseConfigs } from "./multiplayer-release.mjs";

export function checkSource(versions, bindings) {
  const on = (name, text) => bindings.some(b => b.type === "plain_text" && b.name === name && b.text === text);
  if (versions.length !== 1 || versions[0].percentage !== 100 ||
      !on("ENVIRONMENT", "production") || !on("MOVEMENT_HOST", "off") || !on("SITE_ROSTER_ENABLED", "1") || !on("SITE_VOICE", "1") ||
      bindings.some(b => ["MOVEMENT_CONTROL", "MOTION_CONTROL", "ROSTER_PAUSE_DIGEST"].includes(b.name)))
    throw new Error("Expected a single active production roster deployment");
}

async function checkLive(env, island) {
  if (!env.CLOUDFLARE_API_TOKEN || env.CLOUDFLARE_ACCOUNT_ID !== island.account_id)
    throw new Error("Missing production account");
  const read = async endpoint => {
    const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + island.account_id +
      "/workers/scripts/" + island.name + "/" + endpoint, {
      headers: { Authorization: "Bearer " + env.CLOUDFLARE_API_TOKEN },
      redirect: "error", signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error("Cannot confirm the active roster deployment");
    const data = await response.json();
    if (!data.success) throw new Error("Cannot read roster state");
    return data.result;
  };
  const [history, settings] = await Promise.all([read("deployments"), read("settings")]);
  checkSource(history.deployments[0].versions, settings.bindings);
}

export async function withPause(publish, empty, sleep = wait) {
  try {
    publish("pause");
    // A receiver without tracks needs its inspection period and potentially
    // a full Room alarm interval before two consecutive empty checks.
    const deadline = Date.now() + 100000;
    let clear = false;
    for (let i = 0; i < 50 && Date.now() < deadline; i++) {
      if (i) await sleep(2000);
      const ok = await empty().catch(() => false);
      if (ok && clear) return;
      clear = ok;
    }
    throw new Error("Could not confirm both original Rooms empty");
  } catch (error) {
    // Only this step may automatically reopen the original island. The
    // next step can admit split seats even if its runner loses the reply.
    publish("resume");
    throw error;
  }
}

async function main(env, action) {
  if (env.GITHUB_ACTIONS !== "true" || env.GITHUB_REF !== "refs/heads/rock" ||
      env.GITHUB_REPOSITORY !== "OogaBoogaX/oogaboogaland" || env.GITHUB_EVENT_NAME !== "workflow_dispatch")
    throw new Error("Production workflow on rock required");
  const target = JSON.parse(readFileSync(".multiplayer-island.json", "utf8"));
  const sha = env.GITHUB_SHA;
  const { island } = releaseConfigs("production", { mode: "roster", sha }, { sha });
  if (target.name !== island.name || target.vars.MOVEMENT_HOST !== "partitioned" ||
      island.durable_objects.code_update_strategy.mode !== "immediate")
    throw new Error("Expected a prepared split with immediate object updates");
  await checkLive(env, island);
  if (action === "check") return;
  if (action !== "pause") throw new Error("Expected check or pause");
  const key = "Bearer " + randomUUID(), digest = createHash("sha256").update(key).digest("hex");
  const pause = { ...island, main: "worker/src/paused-island.js", vars: { ...island.vars, ROSTER_PAUSE_DIGEST: digest } };
  const file = role => ".multiplayer-" + role + ".json";
  const publish = (role, ...options) => execFileSync("worker/node_modules/.bin/wrangler",
    ["deploy", "--config", file(role), ...options], { stdio: "inherit" });
  for (const [role, config] of Object.entries({ pause, resume: island })) {
    writeFileSync(file(role), JSON.stringify(config), { flag: "wx" });
    publish(role, "--dry-run", "--outdir", env.RUNNER_TEMP + "/check-" + role);
  }
  await withPause(publish, async () => {
    const r = await fetch(island.vars.SITE_ORIGIN + "/api/roster-pause", { method: "POST",
      headers: { Authorization: key }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3000) });
    await r.body?.cancel();
    return r.status === 204 && r.headers.get("x-roster-pause") === digest;
  });
  console.log("Both original Rooms clear on consecutive checks");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.env, process.argv[2]);
