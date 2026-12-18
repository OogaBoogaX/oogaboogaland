// A preflight must reject incomplete private inventory before starting either controller.
import test from "node:test";
import assert from "node:assert/strict";
import { preflight } from "./phase-b.mjs";

test("rule: a different layout or an absent cost review cannot authorize the next Phase B case", () => {
  const spec = { id: "32-packed", machines: 2, receivers: 8, inspect: false };
  const evidence = { priorReceipt: "baseline", reviewedReserve: "review", ownerFeed: true, hazardFeed: true,
    privateBrowsers: true, caseId: spec.id, machines: 2, receivers: 8, inspector: false };
  assert.deepEqual(preflight(spec, evidence), []);
  for (const key of Object.keys(evidence)) assert.ok(preflight(spec, { ...evidence, [key]: null }).length);
  assert.ok(preflight({ ...spec, inspect: true }, evidence).length);
  assert.ok(preflight({ ...spec, id: "32-distributed" }, evidence).length);
});
