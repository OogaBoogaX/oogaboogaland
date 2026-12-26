// Private crowd browser only. Three generated syllables for onset and
// quiet-speech comparisons alongside the independent sender identity tone.
// No microphone, recorded sample, playback destination or per-frame callback.
const VOWELS = [
  [0, .22, 730, 1090, 2440, 1],
  [.28, .50, 270, 2290, 3010, .24],
  [.56, .80, 300, 870, 2240, 1]
];

export function syllables(audio, gain, slot, seconds) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 200 || !Number.isFinite(seconds) || seconds <= 0) return null;
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.round(1.2 * rate), rate);
  const samples = buffer.getChannelData(0);
  let noise = slot + 1;
  const pitch = 108 + (slot * 17) % 83;
  for (const [start, end, f1, f2, f3, level] of VOWELS) {
    const a = Math.round(f1 / pitch), b = Math.round(f2 / pitch), c = Math.round(f3 / pitch);
    const from = Math.round(start * rate), to = Math.round(end * rate);
    let phase = 0;
    for (let i = from; i < to; i++) {
      const t = (i - from) / rate;
      // A brief unvoiced attack, then a falling pitch with harmonics
      // nearest the three vowel formants. The last 400 ms stay silent.
      noise = (Math.imul(1664525, noise) + 1013904223) >>> 0;
      const attack = (noise / 2147483648 - 1) * Math.max(0, 1 - t / .026);
      phase += 2 * Math.PI * pitch * (1.04 - .4 * t) / rate;
      const vowel = .10 * Math.sin(phase) + .17 * Math.sin(a * phase) +
        .11 * Math.sin(b * phase) + .05 * Math.sin(c * phase);
      const envelope = Math.min(1, t / .004, (to - i) / (.044 * rate));
      samples[i] = level * envelope * (.12 * attack + Math.min(1, t / .025) * vowel);
    }
  }
  const node = audio.createBufferSource();
  node.buffer = buffer;
  node.loop = true;
  node.connect(gain);
  let live = true;
  node.onended = () => { if (live) node.disconnect(); live = false; };
  const now = audio.currentTime;
  node.start(now);
  node.stop(now + seconds);
  return { extend(end) {
    if (!live || !Number.isFinite(end) || end <= audio.currentTime) return false;
    node.stop(end);
    return true;
  }, stop() {
    if (!live) return;
    live = false;
    node.onended = null;
    node.stop();
    node.disconnect();
  } };
}
