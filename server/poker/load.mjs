import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const modules = ["poker-rules.js", "poker-crypto.js", "poker-match.js"];
const readSources = files => files.map(file => readFileSync(new URL("../../src/js/" + file, import.meta.url), "utf8")).join("\n");
export const source = readSources(modules);
export function loadProtocol({ hostedBlind = false } = {}) {
  const window = { BL: {} };
  const code = hostedBlind ? readSources(["poker-rules.js", "poker-crypto.js", "poker-escrow.js", "poker-identity.js", "poker-blind-seat.js"]) : source;
  runInNewContext(code, { window, crypto: webcrypto, TextEncoder, setTimeout, clearTimeout }, { filename: "poker-protocol.js" });
  return window.BL;
}
