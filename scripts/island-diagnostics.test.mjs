// Local-only measurements. No browser, deployment or live fixture namespace.
import test from "node:test";
import assert from "node:assert/strict";
import { deviceWindow, syntheticView, plotSynthetic } from "./island-diagnostics.mjs";

test("contract: count real draw intervals and separate missing frames from measured stalls", () => {
  const game = { renderedFrames: 0, stats: () => ({ gl: { instanceStreamGPUBytes: 22 } }) };
  const report = deviceWindow(game, { device: "test", browser: "host", power: "battery", network: "local",
    build: "debug", layout: "packed", seed: 5, longFrameMs: 20, secret: "discard" });
  game.renderedFrames++;
  report.frame(10);
  report.frame(20);
  game.renderedFrames++;
  report.frame(27);
  game.renderedFrames += 2;
  report.frame(71);
  assert.throws(report.read);
  report.sample({ full: 10, reduced: 1, symbolic: 0, disconnects: 1, receivedStreams: 3,
    oldestPoseMs: 35, missingSignals: 1, forbiddenSignals: 0, audioId: "discard" });
  const r = report.read();
  assert.deepEqual(r.frameMs, { p50: 17, p95: 44, p99: 44, worst: 44 });
  assert.deepEqual([r.longFrames, r.missed, r.peak.instanceStreamGPUBytes, r.peak.instanceStreamCPUBytes], [1, 1, 22, null]);
  assert.doesNotMatch(JSON.stringify(r), /discard/);
  game.renderedFrames = 0;
  assert.throws(() => report.frame(81));
});

test("rule: operator view strips slot identifiers and rejects stale, duplicate or wrong-home points", async t => {
  const run = "a".repeat(32), arcs = [];
  let at = 1000, calls = 0, cleared = 0;
  t.mock.method(Date, "now", () => at);
  const ctx = { canvas: { width: 200, height: 200 }, save() {}, restore() {}, fill() {}, stroke() {},
    clearRect() { cleared++; }, beginPath() {}, arc(x, z, radius) { arcs.push([x, z, radius]); } };
  const point = { slot: 0, x: 1, z: 1, poses: 2, outside: true, crossing: true, body: true, held: false };
  const rows = [point, { ...point, slot: 1, outside: false }];
  const env = { ENVIRONMENT: "crowd-staging", CROWD_ROOMS: { getByName(name) {
    calls++;
    assert.equal(name, "fixtures:" + run + ":1");
    return { fixtureView: () => ({ run, at, rows, owner: 1 }) };
  } } };
  await assert.rejects(syntheticView({ ...env, ENVIRONMENT: "production" }, run, 2));
  assert.equal(calls, 0);
  const frame = await syntheticView(env, run, 2);
  assert.equal(frame.points.length, 1);
  assert.equal(frame.connectedAndHeld, 2);
  assert.doesNotMatch(JSON.stringify(frame), /slot|aaaa/);
  const limits = { x: 1, z: 1, radius: 8 };
  plotSynthetic(ctx, frame, limits);
  assert.deepEqual(arcs, [[100, 100, 84], [100, 100, 6]]);
  at += 5000;
  assert.throws(() => plotSynthetic(ctx, frame, limits));
  assert.equal(cleared, 2);
  rows.push(point);
  await assert.rejects(syntheticView(env, run, 3));
  rows.pop();
  point.slot = 32;
  await assert.rejects(syntheticView(env, run, 2));
  const split = { ENVIRONMENT: env.ENVIRONMENT, CROWD_RUN: run, CROWD_ROOMS: { getByName(name) {
    assert.match(name, /^island:\d+$/);
    const owner = Number(name.slice(7));
    return { fixtureView: () => ({ run, at, owner, partitioned: true,
      rows: owner === 7 ? [{ ...point, movementOwner: 3 }] : [] }) };
  } } };
  await assert.rejects(syntheticView(split, "b".repeat(32), 33));
  const placed = await syntheticView(split, run, 33);
  assert.equal(placed.points[0].owner, 3);
  assert.equal(placed.points[0].home, 7);
  assert.equal(placed.connectedAndHeld, 1);
});
