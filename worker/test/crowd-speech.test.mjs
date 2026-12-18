// The optional campaign stimulus stays private and expires with the signal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { syllables } from "../crowd/syllables.js";

test("contract: generated speech preserves a quiet interval, a restart and an independent stop deadline", () => {
  const gain = {}, nodes = [], sampleRate = 48000;
  const audio = {
    sampleRate, currentTime: 3,
    createBuffer(channels, size, rate) {
      assert.equal(channels, 1);
      assert.equal(rate, sampleRate);
      const data = new Float32Array(size);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      const node = { closed: 0, connect(target) { assert.equal(target, gain); },
        start(at) { this.startTime = at; }, stop(at = 0) { this.until = at; }, disconnect() { this.closed++; } };
      nodes.push(node);
      return node;
    }
  };
  assert.equal(syllables(audio, gain, 200, 2), null);
  assert.equal(syllables(audio, gain, 0, 0), null);
  const first = syllables(audio, gain, 0, 2);
  const second = syllables(audio, gain, 199, 3);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].loop, true);
  assert.equal(nodes[0].startTime, 3);
  assert.equal(nodes[0].until, 5);
  const data = nodes[0].buffer.getChannelData(0);
  assert.notDeepEqual(data.subarray(0, 80), nodes[1].buffer.getChannelData(0).subarray(0, 80));
  assert.ok(data.every(x => Math.abs(x) <= .55));
  const peak = (start, end) => data.subarray(start * sampleRate, end * sampleRate)
    .reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  assert.ok(peak(0, .02) > .02);
  assert.ok(peak(.3, .45) > .01 && peak(.3, .45) < peak(.04, .18) / 2);
  assert.ok(peak(.6, .75) > .1);
  assert.equal(peak(.80, 1.2), 0);
  first.stop(); first.stop();
  assert.equal(nodes[0].closed, 1);
  assert.equal(nodes[0].until, 0);
  assert.equal(nodes[1].until, 6);
  assert.ok(second.extend(12));
  assert.equal(nodes[1].until, 12);
  nodes[1].onended();
  assert.equal(second.extend(20), false);
  second.stop();
  assert.equal(nodes[1].closed, 1);
});
