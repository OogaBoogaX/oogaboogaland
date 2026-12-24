import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const text = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a script loaded after qr.js cannot change the code a payment is drawn with", () => {
  const page = createContext({ TextEncoder });
  runInContext("window = globalThis", page);
  runInContext(text("src/js/qr.js"), page);
  const drawn = () => runInContext('BL.qr.encode("lightning:LNBC1").modules.join("")', page), before = drawn();
  for (const change of ["BL.qr.encode = () => null", "BL.qr = {}", "delete BL.qr", "delete BL.qr.encode", 'Object.defineProperty(BL, "qr", { value: {} })'])
    assert.throws(() => runInContext(`"use strict"; ${change}`, page), { name: "TypeError" }, change);
  runInContext("BL.qr.encode = () => null; BL.qr = {};", page); // Outside strict mode it is ignored.
  assert.equal(drawn(), before);
});
