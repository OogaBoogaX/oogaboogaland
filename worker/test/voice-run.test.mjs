// Synthetic browser peers and a private controller. No real media.
import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceRun } from "../crowd/voice-run.js";

test("contract: approved linked groups share a publication barrier and stop on incomplete receiver counters", async t => {
  let now = 1000, opened = 0, stopped = 0, closed = 0, fenced = 0, bytes = 4;
  t.mock.method(Date, "now", () => now);
  const run = "a".repeat(32), config = { run, scenario: "linked", environment: "crowd-staging",
    deadline: 900000, machines: 3, controller: { async command(name, op) {
      if (op === "stop") stopped++;
      return { monitor: { samples: 1 }, plan: { run, players: 200, machines: 3, publishers: 100, deadline: 900000 } };
    } }, inventory: { async fence() { fenced++; } } };
  assert.throws(() => voiceRun({ ...config, environment: "production" }));
  const session = voiceRun(config);
  const seen = new Set(), speaking = new Set();
  assert.ok(await session.begin((machine, slot) => {
    assert.ok(slot >= Math.floor(machine * 200 / 3) && slot < Math.floor((machine + 1) * 200 / 3));
    opened++;
    return { close() { closed++; }, subscribe() { seen.add(slot); return opened === 200; },
      speak(on) { if (on) speaking.add(slot); else speaking.delete(slot); return true; },
      rtpBytes() { return bytes; }, sample(ids) {
        for (const n of ids) assert.ok(n !== slot && speaking.has(n) && Math.floor(slot % 100 / 5) === Math.floor(n / 5));
        return { expected: ids.length, matching: ids.length, missing: 0, wrong: 0, unexpected: 0,
          received: slot < 100 ? 4 : 5, mutedOrAbsent: 0 };
      } };
  }));
  assert.equal(seen.size, 200);
  assert.equal(await session.change(), 30);
  const result = await session.sample();
  assert.equal(result.matching, 270);
  assert.equal(result.rtpBytes, 800);
  now += 3000;
  assert.equal(await session.change(true), 0);
  assert.equal((await session.sample()).matching, 0);
  now += 100;
  bytes--;
  await assert.rejects(session.sample());
  session.stop();
  assert.deepEqual([stopped, fenced, closed], [1, 1, 200]);
});
