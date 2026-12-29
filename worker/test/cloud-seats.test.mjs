import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY, COPY_SEATS, freeCopySeat, SEATS } from "../src/cloud-seats.js";

test("the inactive speaker layout seats thirty-two on clouds, the island's first eight names among them", () => {
  assert.equal(COPY.length, COPY_SEATS);
  assert.equal(COPY_SEATS, 32);
  assert.deepEqual(COPY.slice(0, 8), [...SEATS.main], "the same names as the island's own eight");
  assert.equal(freeCopySeat(new Set(COPY.slice(0, 31))), "main-cloud-32");
  assert.equal(freeCopySeat(new Set(COPY)), null, "a full layout is no cloud, never a shared one");
});
