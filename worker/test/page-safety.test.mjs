import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const text = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("qr.js locks both exported functions and their property on BL", () => {
  const page = createContext({ TextEncoder });
  runInContext("window = globalThis", page);
  runInContext(text("src/js/qr.js"), page);
  const drawn = () => runInContext('BL.qr.encode("lightning:LNBC1").modules.join("")', page), before = drawn();
  assert.equal(runInContext("Object.isFrozen(BL.qr)", page), true);
  for (const change of ["BL.qr.drawTo = () => null", "BL.qr.encode = () => null", "BL.qr = {}", "delete BL.qr", "delete BL.qr.encode", 'Object.defineProperty(BL, "qr", { value: {} })'])
    assert.throws(() => runInContext(`"use strict"; ${change}`, page), { name: "TypeError" }, change);
  runInContext("BL.qr.encode = () => null; BL.qr = {};", page); // Outside strict mode it is ignored.
  assert.equal(drawn(), before);
});

test("the island's report-only policy lists each documented HTTPS and WSS origin exactly once", () => {
  const headers = text("worker/_headers"), sources = headers.match(/^  Content-Security-Policy-Report-Only: connect-src 'self' (.+)$/m)[1].split(" ");
  assert.doesNotMatch(headers, /^\s*Content-Security-Policy:/m);
  assert.ok(headers.split("\n").every((line) => line.length <= 2000), "Cloudflare's limit for a line");
  for (const source of sources) assert.match(source, /^(https|wss):\/\/[a-z0-9.-]+$/);
  const table = text("docs/external-sources.md").split("\n## Hosts\n")[1].trim().split("\n\n")[0].split("\n").slice(2);
  // Voice's connections are WebRTC, which connect-src does not cover.
  const listed = table.flatMap((row) => [...row.split("|")[1].matchAll(/`([^`]+)`/g)].map(([, host]) => host)).filter((host) => !/^(stun|turn)\.cloudflare\.com$/.test(host));
  assert.equal(new Set(sources).size, sources.length);
  assert.deepEqual(sources.sort(), listed.sort());
  assert.match(text("src/index.html"), /connect-src 'self' https: wss:;/);
  assert.match(text("src/ooga-chat/index.html"), /connect-src 'self';/);
});
