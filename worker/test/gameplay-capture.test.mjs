// Exercise the actual admission and capture controllers together. No router event accompanies a table lock.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("locking a suite with the publisher inside stops picture and sound before another frame, reopening requires Resume", () => {
  let heard, frames = 0, audio = 0, video = 0, paused = 0;
  const track = { stop() { video++; } };
  const canvas = { getContext: () => ({ drawImage() { frames++; } }),
    captureStream: () => ({ getVideoTracks: () => [track], addTrack() {} }) };
  const dialog = { querySelector() { return this; }, addEventListener() {}, removeEventListener() {}, replaceChildren() {} };
  const net = { state: { room: "live" }, subscribeSuites(fn) { heard = fn; return () => {}; } };
  const BL = { net, outdoorScope: { state: {} }, sound: { soundscape: () => ({ track: {}, close() { audio++; } }) },
    pokerBasement: { suites: Array.from({ length: 6 }, () => ({ x0: -40, x1: 32, y: -14, px: -22, pz: 0, dx: 1, dz: 0 })) },
    pokerGalleryLifts: { top: -2 }, pokerSuiteArt: { width: 3 } };
  let now = 100;
  const scope = { window: { BL }, BL, document: { getElementById: () => dialog, createElement: () => canvas }, location: { hash: "" }, performance: { now: () => now } };
  for (const file of ["math","scene","broadcast-flight","broadcast-camera","gameplay-capture", "poker-suites"])
    runInNewContext(readFileSync(new URL("../../src/js/" + file + ".js", import.meta.url), "utf8"), scope);
  BL.broadcastGear = {release() {},stop() {}};
  const visit = BL.pokerSuites.create({ suiteDoors: [{}] }, {}, () => assert.fail("unexpected ejection"));
  const scene = { id: "poker", get gameplayPublic() { return visit.gameplayPublic; } };
  const capture = BL.gameplayCapture, frame = () => {
    const view = { width:900, height:1600 };
    capture.prepare(scene,view,{},false,.016);
    capture.frame(scene,view,true);
  };
  heard({ index: 0, revision: 1, admitted: true, locked: false });
  visit.update(-22, -14, 0);
  assert.equal(visit.index, 0);
  frame();
  assert.equal(capture.safe, false);
  now += 1000;
  frame();
  capture.open(() => paused++);
  frame();
  assert.equal(frames, 1);
  // A frame that started too early to draw a cover must not become eligible
  // halfway through the overlay pass, even if the sampling deadline passes.
  const source = { width:900, height:1600 };
  capture.prepare(scene,source,{},false,.016);
  now += 40;
  capture.frame(scene,source,true);
  assert.equal(frames, 1);
  heard({ index: 0, revision: 2, admitted: true, locked: true });
  assert.deepEqual([paused, video, audio], [1, 1, 1]);
  frame();
  assert.equal(capture.safe, false);
  heard({ index: 0, revision: 3, admitted: true });
  frame();
  assert.equal(capture.safe, false);
  heard({ index: 0, revision: 4, admitted: true, locked: false });
  now += 1000;
  frame();
  assert.equal(frames, 1);
  capture.open(() => paused++);
  frame();
  assert.equal(frames, 2);
  heard(null);
  assert.deepEqual([paused, video, audio], [2, 2, 2]);
  visit.dispose();
});
