// The Ooga Deep's kelp forest concert: an original romantic ballad in the classical-crossover style, an operatic
// tenor over lush strings and a rippling harp in D major, swelling to a held high note at its climax, all synthesized
// here and heard within `HEAR` metres of the forest (`GROVE`), loudest in it.
//
// The song is a table (`CHORDS`, four beats each, and `MELODY`, a beat each: a MIDI note, 0 to hold the last, -1 to
// rest), played at `BPM` from a beat count the scene's clock moves on (`update`), so the forest moves with it even
// before any sound may play. `state` is what the forest reads each frame: `pulse` (0 to 1, struck on each beat,
// harder on a bar's first), `pos` (the beat count itself), `sway` (the slow back and forth the kelp keeps to, one
// cycle every two beats), `sing` (how much the tenor sings) and `pipes` (how lit each of the kelp pipes is, by whether
// its note is in the chord).
//
// The sound: one context opened after a gesture the browser has activated, its voices built once (four string voices
// of two detuned saws each and a bass, softened by one low-pass; six harp strings plucked in turn, two a beat; a tenor
// of a vibrato saw through three vowel formants; and a cathedral echo from a noise impulse), their pitches and levels
// only moved by automation. It plays into the page's Music channel (`BL.sound.channel("music")`), so the mute and the
// Music level take it; `dispose` closes it.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { GROVE } = BL.deepModels;
  const HEAR = Object.freeze({ near: 16, far: 62 });
  const BPM = 64, BEATS = 32;
  // Each chord: the strings' four notes and the bass's. D, B minor, G, A; D, F# minor, G, A.
  const CHORDS = [[[50, 54, 57, 62], 38], [[50, 54, 59, 62], 35], [[50, 55, 59, 62], 43], [[49, 52, 57, 61], 45],
    [[50, 54, 57, 62], 38], [[49, 54, 57, 61], 42], [[50, 55, 59, 62], 43], [[49, 52, 57, 64], 45]];
  // The tenor's line: rising through the first phrase, then climbing to its high note, held, over the last chords.
  const MELODY = [62, 0, 66, 69, 71, 0, 69, 66, 67, 0, 66, 64, 64, 0, 0, -1,
    66, 0, 69, 0, 69, 71, 73, 0, 74, 0, 0, 71, 69, 0, 0, -1];
  // The vowels the tenor sings, a phrase at a time: the first three formants of a man's ah, oh and eh, in hertz.
  const VOWELS = [[700, 1100, 2600], [500, 850, 2500], [550, 1700, 2500]];
  // The kelp pipes in the forest, low to high, as MIDI notes; a pipe is lit while the chord sounds its note.
  const PIPES = [38, 42, 43, 45, 50, 52, 54, 55, 57, 59, 61];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const chordAt = (b) => CHORDS[Math.floor(((b % BEATS) + BEATS) % BEATS / 4)];

  const create = () => {
    let beatPos = 0, lastBeat = -1, sung = 0, volume = 0, pluck = 0;
    const state = { pulse: 0, sway: 0, sing: 0, pipes: new Float32Array(PIPES.length), beat: 0, pos: 0 };
    let ctx = null, out = null, strings = null, bass = null, harp = null, tenor = null, closed = false;
    const music = BL.sound.channel("music");

    const open = () => {
      if (ctx || closed || typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0;
      out.connect(music.node(ctx));
      // The cathedral: a long decaying noise impulse, wet beside the dry sound.
      const verb = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 3.6), imp = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
      verb.buffer = imp;
      const wet = ctx.createGain(), dry = ctx.createGain();
      wet.gain.value = 0.6; dry.gain.value = 0.65;
      verb.connect(wet).connect(out);
      dry.connect(out);
      const bus = ctx.createGain();
      bus.connect(dry); bus.connect(verb);
      // The strings: warm, behind a low-pass, swelling in slowly.
      const soft = ctx.createBiquadFilter();
      soft.type = "lowpass"; soft.frequency.value = 1500; soft.Q.value = 0.4;
      soft.connect(bus);
      const voice = (oscs, level, into) => {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(into);
        return { gain, oscs: oscs.map(([mult, amp, type, detune]) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type; o.detune.value = detune; g.gain.value = amp * level;
          o.connect(g).connect(gain);
          o.start();
          return { o, mult };
        }) };
      };
      strings = [0, 1, 2, 3].map(() => voice([[1, 0.5, "sawtooth", -7], [1, 0.5, "sawtooth", 7]], 0.05, soft));
      bass = voice([[1, 0.8, "triangle", 0], [2, 0.25, "sine", 0]], 0.16, bus);
      // The harp: six strings, each a triangle plucked by a sharp rise and a long fall.
      harp = Array.from({ length: 6 }, () => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle"; g.gain.value = 0;
        o.connect(g).connect(bus);
        o.start();
        return { o, g };
      });
      // The tenor: a saw with vibrato through three formants for its vowel.
      const src = ctx.createOscillator(), vib = ctx.createOscillator(), depth = ctx.createGain(), sg = ctx.createGain();
      src.type = "sawtooth"; vib.frequency.value = 5.4; depth.gain.value = 0;
      vib.connect(depth).connect(src.frequency);
      sg.gain.value = 0;
      const formants = [0, 1, 2].map((k) => {
        const f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = "bandpass"; f.frequency.value = VOWELS[0][k]; f.Q.value = [7, 9, 11][k];
        g.gain.value = [1, 0.6, 0.35][k];
        src.connect(f).connect(g).connect(sg);
        return f;
      });
      sg.connect(bus);
      src.start(); vib.start();
      tenor = { src, depth, gain: sg, formants };
      lastBeat = -1;
    };
    const wake = () => open();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);

    const pluckAt = (m, at) => {
      const s = harp[pluck++ % harp.length];
      s.o.frequency.setValueAtTime(hz(m), at);
      s.g.gain.cancelScheduledValues(at);
      s.g.gain.setValueAtTime(0, at);
      s.g.gain.linearRampToValueAtTime(0.07, at + 0.006);
      s.g.gain.setTargetAtTime(0, at + 0.02, 0.45);
    };
    // One beat's notes, at `at` on the context's clock.
    const play = (b, at) => {
      const [notes, low] = chordAt(b), half = 30 / BPM;
      if (b % 4 === 0) {
        strings.forEach((v, k) => {
          for (const { o, mult } of v.oscs) o.frequency.setTargetAtTime(hz(notes[k]) * mult, at, 0.05);
          v.gain.gain.setTargetAtTime(1, at, 0.5);
        });
        for (const { o, mult } of bass.oscs) o.frequency.setTargetAtTime(hz(low) * mult, at, 0.04);
        bass.gain.gain.setTargetAtTime(1, at, 0.2);
      }
      // The harp rolls up the chord, an octave over the strings, two notes a beat.
      const i = (b % 4) * 2;
      pluckAt(notes[i % 4] + 12, at);
      pluckAt(notes[(i + 1) % 4] + 12 + (i >= 4 ? 12 : 0), at + half);
      const m = MELODY[b % BEATS];
      if (m > 0) {
        tenor.src.frequency.setTargetAtTime(hz(m), at, 0.08);
        tenor.depth.gain.setTargetAtTime(hz(m) * 0.016, at + 0.3, 0.35);
        tenor.gain.gain.setTargetAtTime(m >= 73 ? 0.16 : 0.12, at, 0.12);
        const v = VOWELS[(b >> 2) % VOWELS.length];
        tenor.formants.forEach((f, k) => f.frequency.setTargetAtTime(v[k], at, 0.15));
      } else if (m < 0) tenor.gain.gain.setTargetAtTime(0, at, 0.35);
    };

    // `ear` is where the visitor hears from.
    const update = (dt, ear) => {
      beatPos += dt * BPM / 60;
      const b = Math.floor(beatPos), frac = beatPos - b;
      state.beat = b;
      state.pos = beatPos;
      state.pulse = Math.exp(-frac * 3.5) * (b % 4 === 0 ? 1 : 0.65);
      state.sway = Math.sin(beatPos * Math.PI);
      const m = MELODY[b % BEATS];
      if (m > 0) sung = m >= 73 ? 1.25 : 1; else if (m < 0) sung = 0;
      state.sing += (sung - state.sing) * Math.min(1, dt * 3);
      const [notes, low] = chordAt(b);
      for (let i = 0; i < PIPES.length; i++) {
        const p = PIPES[i] % 12;
        let lit = p === low % 12;
        for (let k = 0; k < notes.length; k++) if (notes[k] % 12 === p) lit = true;
        state.pipes[i] = lit ? 0.45 + 0.55 * state.pulse : 0.12;
      }
      if (!ctx) return state;
      const d = Math.hypot(ear.x - GROVE.x, ear.z - GROVE.z);
      volume = Math.max(0, Math.min(1, 1 - (d - HEAR.near) / (HEAR.far - HEAR.near)));
      out.gain.setTargetAtTime(volume * volume * 0.9, ctx.currentTime, 0.4);
      if (b !== lastBeat) {
        if (lastBeat < 0 || b - lastBeat > 1) for (let k = b - (b % 4); k <= b; k++) play(k, ctx.currentTime + 0.03);
        else play(b, ctx.currentTime + 0.03);
        lastBeat = b;
      }
      return state;
    };
    const dispose = () => {
      closed = true;
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      if (ctx) ctx.close();
      ctx = out = strings = bass = harp = tenor = null;
      music.release();
    };
    return { update, dispose, state, get open() { return !!ctx; }, get volume() { return volume; } };
  };

  BL.deepAudio = { GROVE, HEAR, PIPES, BPM, create };
})();
