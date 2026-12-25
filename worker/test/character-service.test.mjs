// A failed contributor feed must not sign a player out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

const load = (file, dependencies, result) => compileFunction(readFileSync(new URL(`../src/${file}.js`, import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace(/export\s+\{[^}]*\}\s+from\s+"[^"]+";/g, "")
  .replace(/export default /g, "const worker = ").replace(/export const /g, "const ") + `\nreturn ${result};`,
Object.keys(dependencies))(...Object.values(dependencies));

test("contract: a contributor feed outage is retryable during service admission", async () => {
  const http = load("http", { parseCookies: () => new Map([["session", "token"]]), cookieNames: () => ({ session: "session" }),
    getSession: async () => ({ player: { id: 1, login: "ooga" }, session: {} }),
    accountDecision: async () => ({ character: null, fresh: false }) }, "{ serviceSession, asPlayer, text }");
  const worker = load("index", {
    ...http,
    fromSite: () => true,
    gameName: () => "ghost-hunt:halloween",
  }, "worker");
  const env = { GAMES: {} };
  for (const path of ["/room", "/game/ghost-hunt/halloween", "/api/voice/ice"]) {
    const req = new Request(`https://island.invalid${path}`, {
      method: path.includes("voice") ? "POST" : "GET", headers: { upgrade: "websocket" }
    });
    const response = await worker.fetch(req, env, {});
    assert.equal(response.status, 503); assert.equal(response.headers.get("retry-after"), "15");
  }
});
