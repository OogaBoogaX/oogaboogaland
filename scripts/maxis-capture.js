// Served only by the loopback screening. Packetize a mono mic with no playback.
"use strict";
class MaxisCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(2048);
    this.index = 0;
  }
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) for (let i = 0; i < channel.length; i++) {
      this.samples[this.index++] = Math.round(32767 * Math.max(-1, Math.min(1, channel[i])));
      if (this.index === this.samples.length) {
        this.port.postMessage(this.samples);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor("maxis-capture", MaxisCapture);
