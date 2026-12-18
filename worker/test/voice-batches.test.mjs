// Run the page's actual receiver reconciliation with an in-process answerer. No microphone or WebRTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("contract: the page finishes each answer before another batch, skips withdrawals, then closes every MID", async () => {
  const code = readFileSync(new URL("../../src/js/voice.js", import.meta.url), "utf8");
  const apply = code.slice(code.indexOf("  const apply = async (token)"), code.indexOf("  // How many remote voices have media arriving"));
  const desired = Array.from({ length: 199 }, (_, i) => i + 1), wantedGen = new Map(desired.map(id => [id, id]));
  const subs = new Map(), sizes = [], closed = [];
  let negotiating = false;
  const context = {
    desired, wantedGen, subs, stats: {}, relayConfig: null, ICE: null,
    up: () => true, current() {}, emit() {}, Audio: class {}, silence() {}, countHearing() {},
    setLevel() {}, heard() {}, hear() {}, nearness() {}, withinRange() {}, gathered() {},
    subPc: { connectionState: "connected", getTransceivers: () => [], setRemoteDescription() {},
      createAnswer() { return { sdp: "answer" }; }, setLocalDescription(a) { this.localDescription = a; } },
    async api(op, data) {
      if (op === "close") { closed.push(data.mids.length); return; }
      if (op === "renegotiate") {
        assert.ok(negotiating);
        negotiating = false;
        if (sizes.length === 1) wantedGen.delete(desired.pop());
        return;
      }
      assert.equal(op, "pull");
      assert.equal(negotiating, false);
      negotiating = true;
      sizes.push(data.ids.length);
      return { tracks: data.ids.map(id => ({ id, mid: String(id) })), requiresImmediateRenegotiation: true,
        sessionDescription: { sdp: "offer" } };
    }
  };
  runInNewContext(apply + "\nglobalThis.sync = apply;", context);
  await context.sync(1);
  assert.deepEqual(sizes, [64, 64, 64, 6]);
  assert.equal(negotiating, false);
  assert.deepEqual([...subs.keys()], desired);
  desired.length = 0;
  wantedGen.clear();
  await context.sync(1);
  assert.deepEqual(closed, sizes);
  assert.equal(subs.size, 0);
});
