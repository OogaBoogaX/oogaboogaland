// The voices of the Hall of Broken Money (deep-instrument.js): what each money sounds like struck, the Printer's clatter, and
// the bells and pad the 21 Million Song plays on. Merchants once rang a coin to tell a good one from a false one, and
// `VOICES` is that test: each money's partials as `[hertz, level, seconds it rings]` with a knock of noise
// `[hertz, level, seconds]`. All of it is tuned to D, so whatever is struck together agrees, but
// for the clipped coin, which has lost its edge and its note with it.
//
// `strike(id, weak)` rings one; `weak` (0 to 1) is how much the Printer has thinned that money, which sours its
// partials apart, softens it and cuts it short. One context opens after a gesture the browser has activated, the
// first time the visitor is in the grotto; its nodes are built once and only their levels and pitches are scheduled.
// Strikes play into the page's `deep` channel, the song into `music`; `dispose` closes it.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const VOICES = Object.freeze({
    shell: { partials: [[1174.7, 0.4, 0.14], [2637, 0.28, 0.09], [4186, 0.16, 0.06]], knock: [3200, 0.5, 0.03] },
    bead: { partials: [[1760, 0.3, 0.6], [3520, 0.16, 0.4], [5274, 0.08, 0.25]], knock: [5200, 0.16, 0.02] },
    stone: { partials: [[73.4, 1, 1.1], [146.8, 0.5, 0.7], [220, 0.22, 0.4]], knock: [260, 0.7, 0.07] },
    silver: { partials: [[784, 0.3, 0.7], [811, 0.26, 0.6], [1523, 0.16, 0.4], [2490, 0.08, 0.25]], knock: [2400, 0.3, 0.04] },
    gold: { partials: [[293.7, 0.4, 4.4], [587.3, 0.34, 3.8], [880, 0.18, 3], [1480, 0.1, 2.2], [2349, 0.05, 1.4]], knock: [2600, 0.12, 0.02] },
    paper: { partials: [[220, 0.12, 0.16], [330, 0.07, 0.12]], knock: [1900, 0.45, 0.12] },
    bitcoin: { partials: [[146.8, 0.36, 7], [293.7, 0.36, 7], [440, 0.24, 6.4], [587.3, 0.22, 6], [740, 0.12, 5.4], [1174.7, 0.08, 4.4]], knock: [2200, 0.08, 0.02] }
  });
  // The crystal organ's stop: how much of each of a note's overtones is in it, a flute's round tone with a reed's edge.
  // Its pipes run up from a low D in five notes to the octave, so any that sound together agree (`PIPE_NOTE`).
  const STOP = [0, 1, 0.62, 0.26, 0.34, 0.09, 0.12, 0.04, 0.1], FIVE = [0, 2, 4, 7, 9];
  // The great organ's full chorus: principals at every octave and fifth, with a trumpet's edge.
  const GREAT = [0, 1, 0.8, 0.5, 0.55, 0.2, 0.34, 0.12, 0.3, 0.08, 0.1, 0.05, 0.12];
  const PIPE_NOTE = (k) => 38 + Math.floor(k / 5) * 12 + FIVE[k % 5];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  const create = () => {
    const effects = BL.sound.channel("deep"), music = BL.sound.channel("music");
    let ctx = null, near = false, closed = false, out = null, songOut = null, voices = null, bells = null, pad = null, press = null, thump = null, drips = null, sweep = null, organ = null, next = 0;
    const open = () => {
      if (ctx || closed || !near || typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      ctx = new AudioContext();
      // The cave's echo, under each of the two ways out.
      const len = Math.floor(ctx.sampleRate * 3.2), echo = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
      const room = (channel, level) => {
        const bus = ctx.createGain(), wet = ctx.createGain(), verb = ctx.createConvolver(), way = channel.node(ctx);
        bus.gain.value = level; wet.gain.value = 0.45; verb.buffer = echo;
        bus.connect(way);
        bus.connect(verb).connect(wet).connect(way);
        return bus;
      };
      out = room(effects, 0.42);
      songOut = room(music, 0.34);
      const hiss = ctx.createBufferSource(), noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      hiss.buffer = noise; hiss.loop = true; hiss.start();
      const tone = (type, into) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; g.gain.value = 0;
        o.connect(g).connect(into);
        o.start();
        return { o, g };
      };
      const gust = (f, q, into = out) => {
        const b = ctx.createBiquadFilter(), g = ctx.createGain();
        b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
        hiss.connect(b).connect(g).connect(into);
        return g;
      };
      voices = {};
      for (const [id, v] of Object.entries(VOICES)) {
        voices[id] = { knock: gust(v.knock[0], 1.2), tones: v.partials.map(([f]) => { const t = tone("sine", out); t.o.frequency.value = f; return t; }) };
      }
      bells = Array.from({ length: 16 }, () => [tone("sine", songOut), tone("sine", songOut), tone("sine", songOut)]);
      pad = [0, 1, 2, 3].map(() => tone("triangle", songOut));
      // The organ's pipes: each a pair a hair apart, so it shimmers, a thread of glass two octaves over them and the breath
      // the mouth takes. Six for whoever plays and three for the song.
      const stop = ctx.createPeriodicWave(new Float32Array(STOP.length), new Float32Array(STOP));
      const pipes = (n, into) => Array.from({ length: n }, () => {
        const b = ctx.createBiquadFilter(), g = ctx.createGain(), v = { a: tone("sine", into), b: tone("sine", into), glass: tone("sine", into), breath: g, mouth: b };
        v.a.o.setPeriodicWave(stop); v.b.o.setPeriodicWave(stop); v.b.o.detune.value = 5;
        b.type = "bandpass"; b.Q.value = 2.2; g.gain.value = 0;
        hiss.connect(b).connect(g).connect(into);
        return v;
      });
      organ = { own: pipes(6, out), song: pipes(3, songOut), great: pipes(11, songOut), at: 0, next: 0 };
      const full = ctx.createPeriodicWave(new Float32Array(GREAT.length), new Float32Array(GREAT));
      for (const v of organ.great) { v.a.o.setPeriodicWave(full); v.b.o.setPeriodicWave(stop); v.b.o.detune.value = 1203; }
      for (const p of pad) p.o.setPeriodicWave(stop);
      press = gust(900, 0.8);
      sweep = gust(6200, 0.7, songOut);
      thump = tone("sine", out);
      drips = [tone("sine", out), tone("sine", out)];
    };
    const hit = (gain, level, seconds, at) => {
      gain.gain.cancelScheduledValues(at);
      gain.gain.setTargetAtTime(level, at, 0.002);
      gain.gain.setTargetAtTime(0, at + 0.012, seconds / 3);
    };
    const wake = () => { open(); if (ctx && near && ctx.state === "suspended") ctx.resume(); };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return {
      // In the grotto, or away from it: away, the context rests.
      setNear(on) {
        if (on === near) return;
        near = on;
        if (on) wake(); else if (ctx) ctx.suspend();
      },
      strike(id, weak = 0) {
        open();
        if (!ctx) return;
        const at = ctx.currentTime + 0.01, v = VOICES[id], n = voices[id], soft = 1 - weak * 0.78, brief = 1 - weak * 0.7;
        v.partials.forEach(([f, level, seconds], k) => {
          n.tones[k].o.frequency.setValueAtTime(f * Math.pow(2, weak * (k % 2 ? 130 : -190) / 1200), at);
          hit(n.tones[k].g, level * soft, seconds * brief, at);
        });
        hit(n.knock, v.knock[1] * (1 - weak * 0.4), v.knock[2], at);
      },
      // The press running: a heavy stroke, then a clatter that runs down.
      print() {
        open();
        if (!ctx) return;
        const at = ctx.currentTime + 0.01;
        thump.o.frequency.setValueAtTime(92, at);
        thump.o.frequency.exponentialRampToValueAtTime(44, at + 0.3);
        hit(thump.g, 0.9, 0.5, at);
        press.gain.cancelScheduledValues(at);
        for (let k = 0; k < 22; k++) {
          const t = at + 0.16 + k * 0.085 + k * k * 0.0016;
          press.gain.setTargetAtTime(0.5 * (1 - k / 26), t, 0.002);
          press.gain.setTargetAtTime(0, t + 0.012, 0.018);
        }
      },
      // A drop of water on a still lake, `midi` its note: a blip that bends up, and the cave's echo after it.
      drip(midi) {
        if (!ctx) return;
        const at = ctx.currentTime + 0.01, d = drips[next++ % 2], f = hz(midi + 12);
        d.o.frequency.setValueAtTime(f * 0.72, at);
        d.o.frequency.exponentialRampToValueAtTime(f, at + 0.06);
        hit(d.g, 0.3, 0.22, at);
      },
      // A brush on a drum, for the house band, `after` seconds from now.
      brush(after) { if (ctx) hit(sweep, 0.16, 0.09, ctx.currentTime + 0.01 + after); },
      // One of the song's bells, `midi` its note, `level` 0 to 1, ringing about `seconds`, `after` seconds from now.
      bell(midi, level, seconds, after = 0) {
        open();
        if (!ctx) return;
        const at = ctx.currentTime + 0.01 + after, b = bells[next++ % bells.length], f = hz(midi);
        for (let k = 0; k < 3; k++) {
          b[k].o.frequency.setValueAtTime(f * (k + 1), at);
          hit(b[k].g, level * [0.5, 0.16, 0.06][k], seconds * [1, 0.7, 0.45][k], at);
        }
      },
      // Pipe `k` of the crystal organ, speaking for `seconds`: a breath at its mouth, then the note, held, and let go.
      pipe(k, seconds, level = 1, song = false) {
        open();
        if (!ctx) return;
        const set = song ? organ.song : organ.own, v = set[organ.at++ % set.length], at = ctx.currentTime + 0.01, f = hz(PIPE_NOTE(k)), loud = level * (0.34 - k * 0.01), slow = 0.05 - k * 0.002;
        const hold = (g, l, rise, fall) => { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(l, at, rise); g.gain.setTargetAtTime(0, at + seconds, fall); };
        for (const w of [v.a, v.b]) { w.o.frequency.setTargetAtTime(f, at, 0.004); hold(w.g, loud * 0.5, slow, 0.16); }
        v.glass.o.frequency.setTargetAtTime(Math.min(7000, f * 4), at, 0.004);
        hold(v.glass.g, loud * 0.12, 0.14, 0.4);
        v.mouth.frequency.setTargetAtTime(Math.min(6000, f * 5 + 400), at, 0.004);
        v.breath.gain.cancelScheduledValues(at);
        v.breath.gain.setTargetAtTime(loud * 0.5, at, 0.006);
        v.breath.gain.setTargetAtTime(loud * 0.05, at + 0.05, 0.04);
        v.breath.gain.setTargetAtTime(0, at + seconds, 0.08);
      },
      // One note of the great organ, `midi`, held `seconds`; its chorus over it, an octave up and a hair sharp.
      great(midi, seconds, level = 1) {
        open();
        if (!ctx) return;
        const v = organ.great[organ.next++ % organ.great.length], at = ctx.currentTime + 0.01, f = hz(midi), loud = level * (midi < 48 ? 0.34 : 0.24 - Math.max(0, midi - 60) * 0.0042);
        const hold = (g, l, rise, fall) => { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(l, at, rise); g.gain.setTargetAtTime(0, at + seconds, fall); };
        v.a.o.frequency.setTargetAtTime(f, at, 0.003); v.b.o.frequency.setTargetAtTime(f, at, 0.003); v.glass.o.frequency.setTargetAtTime(f / 2, at, 0.003);
        hold(v.a.g, loud * 0.62, 0.018, 0.09); hold(v.b.g, loud * 0.3, 0.024, 0.09); hold(v.glass.g, midi < 60 ? loud * 0.4 : 0, 0.05, 0.12);
        v.mouth.frequency.setTargetAtTime(Math.min(6000, f * 4 + 300), at, 0.003);
        v.breath.gain.cancelScheduledValues(at);
        v.breath.gain.setTargetAtTime(loud * 0.22, at, 0.004);
        v.breath.gain.setTargetAtTime(0, at + 0.04, 0.03);
      },
      // Every pipe of it shut at once.
      hush() { if (ctx) for (const v of organ.great) for (const g of [v.a.g, v.b.g, v.glass.g]) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.12); } },
      // The song's pad under them: four notes swelling to `level`, or `null` to fade out.
      chord(notes, level = 0) {
        if (!ctx) return;
        pad.forEach((p, k) => {
          if (notes) p.o.frequency.setTargetAtTime(hz(notes[k]), ctx.currentTime, 0.12);
          p.g.gain.cancelScheduledValues(ctx.currentTime);
          p.g.gain.setTargetAtTime(notes ? level * 0.1 : 0, ctx.currentTime, notes ? 0.9 : 1.4);
        });
      },
      dispose() {
        closed = true;
        window.removeEventListener("pointerdown", wake);
        window.removeEventListener("keydown", wake);
        if (ctx) ctx.close();
        ctx = out = songOut = voices = bells = pad = press = thump = drips = sweep = organ = null;
        effects.release();
        music.release();
      },
      get open() { return !!ctx; }
    };
  };
  BL.deepBells = { VOICES, create };
})();
