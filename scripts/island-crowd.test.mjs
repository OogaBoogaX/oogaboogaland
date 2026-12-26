// Offline contracts only. No sockets, browsers, Workers or real identities.
import { test } from "node:test";
import assert from "node:assert/strict";
import { meteredReplay, replay, voicePlans } from "./island-crowd.mjs";

test("contract: the 200-player reference includes the browsers, crosses, recovers and drains", () => {
  const { manifest, phases, totals } = replay();
  assert.deepEqual(manifest.clients, { protocol: 160, media: 35, browser: 5 });
  assert.deepEqual(manifest.roles, { social: 50, walking: 40, running: 25, gorilla: 15, jetpack: 15,
    prop: 15, duel: 10, spectator: 20, traveller: 10 });
  assert.equal(manifest.duelPairs.length, 5);
  assert.equal(new Set(manifest.duelPairs.flat()).size, 10);
  assert.equal(phases.arrive.connects, 200);
  assert.equal(phases.hold.frames.react, 200);
  assert.equal(phases.cross.frames.zone, 20);
  assert.equal(phases.reconnect.disconnects, 20);
  assert.equal(phases.reconnect.connects, 20);
  assert.equal(phases.reconnect.online, 200);
  assert.equal(phases.quiet.bytes, 0);
  assert.equal(phases.drain.disconnects, 200);
  assert.equal(totals.online, 0);
});

test("contract: repeating the seed reproduces the trace and burst arrivals change it", () => {
  const args = ["--players", "16", "--seed", "0"];
  const run = replay(args);
  assert.deepEqual(replay(args), run);
  assert.notEqual(replay([...args, "--arrival", "burst"]).traceSha256, run.traceSha256);
  assert.notEqual(replay(["--players", "16", "--seed", "1"]).traceSha256, run.traceSha256);
});

test("rule: no destination, spending override or unbounded workload is accepted", () => {
  for (const args of [["--origin", "localhost"], ["--budget", "1"], ["--players", "1001"],
    ["--arrival", "invalid"], ["--seed", "4294967296"], ["live"]]) assert.throws(() => replay(args));
});

test("rule: forecast subscriptions include silent microphones and exclude self", () => {
  const plans = voicePlans();
  assert.deepEqual(plans.map(p => [p.name, p.peakTracks, p.blockedByTrackLimit]), [
    ["quiet", 20, false], ["social", 80, true], ["busy", 120, true],
    ["announcement", 1, false], ["linked", 5, false], ["all", 199, true]
  ]);
  assert.equal(plans.at(-1).gb, 143.28);
});

test("contract: metered protocol replay retires every lease and exports only aggregate offline usage", () => {
  const args = ["--players", "16", "--arrival", "burst"];
  const closed = meteredReplay(args), { totals } = replay(args);
  assert.equal(closed.source, "offline");
  assert.equal(closed.reason, "drained");
  assert.equal(closed.machineMs, 60000);
  assert.equal(closed.endMs - closed.startMs, closed.machineMs);
  assert.ok(closed.playerMs > 16 * 50000 && closed.playerMs < 16 * 60000);
  assert.deepEqual(closed.actual, { frames: totals.frames, bytes: totals.bytes, micros: 0 });
  assert.deepEqual(closed.reserved, { frames: 0, bytes: 0, micros: 0 });
  assert.deepEqual(meteredReplay(args), closed);
});
