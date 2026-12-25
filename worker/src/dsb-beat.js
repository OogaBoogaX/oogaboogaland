// Noderunners' 44.1 kHz, 192 kb/s stereo MPEG-1 Layer III feed. Inspect only the
// frame header and side information. Skip the audio payload, including the bit
// reservoir. The clock runs in samples, independent of Icecast's network bursts.
const FRAME_MS = 1152 * 1000 / 44100;
const HISTORY = 460; // twelve seconds
const CLOCK_GAP_MS = 1500; // tolerate ordinary network jitter, not missing samples
const bits = (a, i, n) => {
  const j = i >> 3;
  return ((a[j] << 16 | a[j + 1] << 8 | a[j + 2]) >>> (24 - n - (i & 7))) & ((1 << n) - 1);
};

export function createDetector() {
  const header = new Uint8Array(38);
  const gains = new Float32Array(HISTORY), lengths = new Float32Array(HISTORY), bass = new Float32Array(HISTORY);
  let used = 0, skip = 0, size = 0, frames = 0;
  let grid = null, origin = Infinity, candidate = 0;

  // Fit a periodic pulse to the last few seconds of encoder activity. Rotate
  // one phasor per trial, so the inner loop needs no trig or allocations.
  function measure(now) {
    const count = Math.min(frames, HISTORY);
    if (count < 180) return;
    // The encoder can spend fewer bits as its gain rises. Estimate these
    // separately so opposite phases do not cancel a clearly repeated beat.
    let best = 0, period = 0, offset = 0, subdivision = false;
    for (const levels of [gains, lengths, bass]) {
      let sum = 0, squares = 0;
      for (let i = 0; i < count; i++) {
        sum += levels[i];
        squares += levels[i] * levels[i];
      }
      const mean = sum / count, deviation = Math.sqrt(Math.max(0, squares / count - mean * mean));
      if (deviation < .5) continue;
      for (let bpm = 80; bpm <= 380; bpm += .5) {
        const speed = 2 * Math.PI * FRAME_MS * bpm / 60000;
        const c = Math.cos(speed), s = Math.sin(speed);
        let x = 0, y = 0, cos = 1, sin = 0;
        for (let i = 0; i < count; i++) {
          const w = levels[(frames - 1 - i) % HISTORY] - mean;
          x += w * cos;
          y += w * sin;
          const next = cos * c - sin * s;
          sin = sin * c + cos * s;
          cos = next;
        }
        // A strong pair of eighth notes can hide the quarter-note pulse.
        // Prefer a direct estimate, folding faster repetitions into pairs.
        const pair = bpm > 190;
        const score = Math.hypot(x, y) / (count * deviation) * (pair ? .9 : 1);
        if (score > best) {
          best = score;
          subdivision = pair;
          period = (pair ? 120000 : 60000) / bpm;
          offset = Math.atan2(y, x) * FRAME_MS / speed;
        }
      }
    }
    // Require agreement across successive windows. Speech, quiet tracks and
    // changing songs can lose lock. Never renew a stale estimate by polling it.
    const stable = Math.abs(period - candidate) < period * .035;
    candidate = best > Math.max(.15, 3 / Math.sqrt(count)) ? period : 0;
    if (!stable || !candidate) return;
    let at = origin + (frames - 1) * FRAME_MS - offset;
    // Keep the phrase number through small estimates of drift. All clients
    // extrapolate from this same reference, including late and muted dancers.
    // In pairs either subdivision could be the downbeat. Follow the
    // existing phrase instead of changing feet on every other observation.
    if (subdivision && grid) {
      const delta = (at - grid.at) / grid.period;
      if (Math.abs(delta - Math.round(delta)) > .25) at -= period / 2;
    }
    const beat = grid ? grid.beat + Math.round((at - grid.at) / grid.period) : 0;
    if (grid && now - grid.measured < 4500 && Math.abs(period - grid.period) < period * .04) {
      const expected = grid.at + (beat - grid.beat) * grid.period;
      at = expected + (at - expected) * .22;
      period = grid.period + (period - grid.period) * .35;
    }
    grid = { at, beat, period, strength: Math.min(1, best * 3), measured: now };
  }

  function frame(now) {
    // Each granule/channel has a 59-bit record. Follow the first (left
    // or mid) channel's quantizer gain, bit allocation and bass codebook.
    // These are proxies for rhythmic activity, never a PCM level or BPM tag.
    const first = (header[1] & 1 ? 32 : 48) + 20;
    const slot = frames % HISTORY;
    gains[slot] = lengths[slot] = bass[slot] = 0;
    for (let i = first; i < first + 236; i += 118) {
      const length = bits(header, i, 12), gain = bits(header, i + 21, 8);
      const table = bits(header, i + (bits(header, i + 33, 1) ? 37 : 34), 5);
      if (!length) continue;
      gains[slot] += gain;
      lengths[slot] += length;
      bass[slot] += table;
    }
    frames++;
    origin = Math.min(origin, now - frames * FRAME_MS);
  }

  function push(chunk, now) {
    const before = frames;
    for (let i = 0; i < chunk.length;) {
      if (skip) {
        const n = Math.min(skip, chunk.length - i);
        skip -= n; i += n; continue;
      }
      const b = chunk[i++];
      if (used === 0 && b !== 255) continue;
      if ((used === 1 && (b & 254) !== 250) || (used === 2 && (b & 252) !== 176) ||
          (used === 3 && (b >> 6) === 3)) {
        used = b === 255 ? 1 : 0;
        continue;
      }
      header[used++] = b;
      if (used === 4) size = header[1] & 1 ? 36 : 38;
      if (used === size) {
        frame(now);
        skip = 626 + ((header[2] >> 1) & 1) - size;
        used = 0;
      }
    }
    // Judge the clock only after the whole chunk: a delayed burst that catches
    // up carries its missing time in the frames themselves. If the sample
    // clock is still behind, the stream skipped time (even when the listener
    // never hit its stall timeout). Never fit a beat across that discontinuity.
    if (frames > before && now - frames * FRAME_MS - origin > CLOCK_GAP_MS) {
      frames = 0;
      origin = Infinity;
      candidate = 0;
      grid = null;
      return;
    }
    if (Math.floor(frames / 38) !== Math.floor(before / 38)) measure(now);
  }
  return { push, read: now => grid && now - grid.measured < 4500 ? grid : null };
}
