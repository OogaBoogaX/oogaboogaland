// Ooga's Gambit's sound, on the Factory's pattern: one AudioContext opened only after a gesture the browser has
// activated, pooled tone and noise voices gated by gain and panned, the page-wide mute, closed in `dispose`. Every
// sound in the room is placed where it happens: `listen` says where the visitor hears from and which way the view
// faces, and `cue(name, kind, x, z)` plays it there, quieter with distance (half at REF) and panned to its side.
// `kind` is the figure's (0 a monkey, 1 a lion, 2 a gorilla, 3 a caveman): its footfalls (`step`), the cry it
// raises as it strikes (`attack`), its victim’s answer (`hurt`), the blow (`hit`) and its effort in hand (`drag`); a lion's bound (`leap`, a roar, and `land`) and a
// pawn's promotion (`promote`) are their own, as are a practice table's piece set down on its board (`place`) and a
// hand slapping its chess clock (`clock`), which take no kind. Nothing is allocated per cue; `heard` counts every cue asked for.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { clamp } = BL.math;
  const TONES = 12, NOISES = 12, NOISE_SECONDS = 2, MASTER = 0.6, REF = 9, PAN = 0.75;
  const MINUTE_MS = 60000, COUNTDOWN_MS = 20000;

  // Vocal folds and vocal tract: pitch in Hz, two mouth resonances, how uneven successive
  // pulses are, and how much air escapes. The cat's alternating pulses give its roar a rasp.
  const THROATS = [
    { pitch: 440, mouth: 1200, throat: 2750, rough: 0.12, air: 0.10, length: 0.32 },
    { pitch: 86, mouth: 390, throat: 880, rough: 0.76, air: 0.36, length: 0.65 },
    { pitch: 67, mouth: 320, throat: 710, rough: 0.36, air: 0.14, length: 0.38 },
    { pitch: 129, mouth: 640, throat: 1250, rough: 0.15, air: 0.17, length: 0.34 }
  ];
  // Bake one breath of irregular glottal pulses per throat. End the loop between pulses.
  const breath = (ctx, spec) => {
    const rate = 16000, buf = ctx.createBuffer(1, rate, rate), data = buf.getChannelData(0);
    let start = 0, alternate = false;
    while (start < rate) {
      const period = Math.round(rate / spec.pitch * (0.94 + 0.12 * Math.random()));
      if (start + period > rate) break;
      const strength = (0.85 + 0.15 * Math.random()) * (alternate ? 1 - spec.rough : 1);
      const opening = 0.36 + 0.1 * Math.random();
      for (let i = 0; i < period; i++) {
        const phase = i / period;
        // Airflow rises gradually and closes sharply. Its derivative drives the vocal tract.
        const pulse = phase < opening ? Math.sin(Math.PI * phase / opening) * 0.22 :
          phase < opening + 0.12 ? -Math.sin(Math.PI * (phase - opening) / 0.12) * (0.22 * opening / 0.12) : 0;
        data[start + i] = strength * pulse + spec.air * (Math.random() * 2 - 1) * Math.sin(Math.PI * phase);
      }
      start += period;
      alternate = !alternate;
    }
    return { buffer: buf, end: start / rate };
  };

  const create = () => {
    let ctx = null, master = null, buffer = null, muted = BL.sound.muted, toneNext = 0, noiseNext = 0, heard = 0;
    const soundChannel = BL.sound.channel("chess");
    const tones = [], noises = [], voices = [];
    const ear = { x: 0, z: 0, fx: 0, fz: -1 }, AT = { level: 0, pan: 0 };

    const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
    const filter = (type, freq, q, to) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to);
      return f;
    };
    const panner = () => { const p = ctx.createStereoPanner(); p.connect(master); return p; };
    const open = () => {
      if (ctx) return true;
      if (typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      ctx = new AudioContext();
      master = gain(muted ? 0 : MASTER, soundChannel.node(ctx));
      buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (let i = 0; i < TONES; i++) {
        const pan = panner(), g = gain(0, pan), f = filter("lowpass", 7000, 0.7, g), o = ctx.createOscillator();
        o.connect(f); o.start();
        tones.push({ osc: o, filter: f, gain: g, pan, until: 0 });
      }
      for (let i = 0; i < NOISES; i++) {
        const pan = panner(), g = gain(0, pan), f = filter("bandpass", 1000, 1, g), s = ctx.createBufferSource();
        s.buffer = buffer; s.loop = true; s.connect(f); s.start(0, Math.random() * NOISE_SECONDS);
        noises.push({ filter: f, gain: g, pan, until: 0 });
      }
      for (const spec of THROATS) {
        const air = breath(ctx, spec), pair = [];
        // Two of the same kind can answer one another across a capture.
        for (let i = 0; i < 2; i++) {
          const pan = panner(), g = gain(0, pan);
          const upper = filter("peaking", spec.throat, 1.7, g), lower = filter("peaking", spec.mouth, 2.1, upper);
          upper.gain.value = 7; lower.gain.value = 10;
          const source = ctx.createBufferSource();
          source.buffer = air.buffer; source.loop = true; source.loopEnd = air.end;
          source.connect(lower); source.start(0, Math.random() * air.end);
          pair.push({ source, lower, upper, gain: g, pan, until: 0 });
        }
        voices.push(pair);
      }
      return true;
    };
    const onVisibility = () => { if (ctx && !document.hidden && ctx.state === "suspended") ctx.resume().catch(() => {}); };
    document.addEventListener("visibilitychange", onVisibility);

    const place = (x, z) => {
      const dx = x - ear.x, dz = z - ear.z, flat = Math.hypot(dx, dz), r = flat / REF;
      AT.level = 1 / (1 + r * r);
      AT.pan = flat > 0.5 ? clamp((dx * -ear.fz + dz * ear.fx) / flat, -1, 1) * PAN * Math.min(1, flat / 3) : 0;
    };
    const pick = (pool, next) => {
      const now = ctx.currentTime;
      for (let i = 0; i < pool.length; i++) { const v = pool[(next + i) % pool.length]; if (v.until <= now) return v; }
      return pool[next % pool.length];
    };
    const env = (v, t, level, attack, dur) => {
      const g = v.gain.gain, now = ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.0001, now, 0.004);
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(Math.max(0.0002, level), t + attack);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
      g.setValueAtTime(0, t + dur + 0.005);
      v.pan.pan.setValueAtTime(AT.pan, t);
      v.until = t + dur + 0.02;
    };
    const glide = (param, t, from, to, dur) => {
      param.cancelScheduledValues(ctx.currentTime);
      param.setValueAtTime(from, t);
      if (to !== from) param.exponentialRampToValueAtTime(to, t + dur);
    };
    // A tone `at` seconds ahead: a `type` wave gliding f0 to f1 over `dur`, through a low-pass at `cut`.
    const tone = (at, type, f0, f1, dur, level, cut = 7000, attack = 0.006) => {
      const v = pick(tones, toneNext = (toneNext + 1) % TONES), t = ctx.currentTime + at;
      v.osc.type = type;
      glide(v.osc.frequency, t, f0, f1, dur);
      glide(v.filter.frequency, t, cut, cut, 0);
      env(v, t, level * AT.level, attack, dur);
    };
    // Noise through a `type` filter swept f0 to f1 (q its sharpness) over `dur`.
    const hiss = (at, type, f0, f1, q, dur, level, attack = 0.004) => {
      const v = pick(noises, noiseNext = (noiseNext + 1) % NOISES), t = ctx.currentTime + at;
      v.filter.type = type;
      v.filter.Q.setValueAtTime(q, t);
      glide(v.filter.frequency, t, f0, f1, dur);
      env(v, t, level * AT.level, attack, dur);
    };
    // `count` short noise clicks through a band at `freq`, `gap` apart, fading down the run and scattered: chips flying.
    const clicks = (at, freq, count, gap, len, level) => {
      const v = pick(noises, noiseNext = (noiseNext + 1) % NOISES), g = v.gain.gain, now = ctx.currentTime;
      let t = now + at;
      v.filter.type = "bandpass";
      v.filter.Q.setValueAtTime(1.2, t);
      v.filter.frequency.cancelScheduledValues(now);
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.0001, now, 0.004);
      v.pan.pan.setValueAtTime(AT.pan, t);
      for (let i = 0; i < count; i++) {
        const k = level * AT.level * (1 - 0.6 * i / count) * (1 - 0.5 * Math.random());
        v.filter.frequency.setValueAtTime(freq * (0.8 + Math.random() * 0.4), t);
        g.setValueAtTime(0.0001, t);
        g.exponentialRampToValueAtTime(Math.max(0.0002, k), t + 0.002);
        g.exponentialRampToValueAtTime(0.0001, t + len);
        t += Math.max(len + 0.004, gap * (0.6 + Math.random() * 0.8));
      }
      g.setValueAtTime(0, t + 0.005);
      v.until = t + 0.02;
    };

    // Each cue by the figure's kind: a monkey, a lion, a gorilla, a caveman.
    const STEP = [
      () => { hiss(0, "bandpass", 1900, 1300, 1.2, 0.05, 0.08); tone(0, "sine", 280, 210, 0.04, 0.04); },
      () => { hiss(0, "lowpass", 520, 300, 0.7, 0.09, 0.13); tone(0, "sine", 92, 70, 0.08, 0.1); },
      () => { tone(0, "sine", 64, 42, 0.2, 0.42); hiss(0, "lowpass", 400, 200, 0.7, 0.16, 0.26); },
      () => { hiss(0, "lowpass", 720, 500, 0.7, 0.09, 0.16); tone(0, "sine", 82, 70, 0.07, 0.18); }
    ];
    // Open the mouth into a call, then close it on the exhale. A startled reply pitches
    // up sharply; carrying effort stays short and closed-mouthed, below the fighting calls.
    const vocal = (kind, name, register, strength = 0) => {
      const spec = THROATS[kind], pair = voices[kind], v = pair[0].until <= pair[1].until ? pair[0] : pair[1];
      const effort = name === "drag" || name === "lift", hurt = name === "hurt", t = ctx.currentTime;
      const variation = 0.90 + 0.20 * Math.random();
      const dur = strength ? 0.12 * variation : spec.length * variation * (effort ? 0.57 : hurt ? 0.75 : 1);
      const peak = t + dur * (hurt ? 0.13 : 0.27), end = t + dur;
      const pitch = register * variation * (hurt ? 1.23 : effort ? 0.85 + 0.28 * strength : 1);
      const rate = v.source.playbackRate;
      glide(rate, t, pitch * 0.86, pitch * (kind === 0 || hurt ? 1.52 : 1.16), peak - t);
      rate.exponentialRampToValueAtTime(pitch * 0.78, end);
      const mouth = spec.mouth * variation * (effort ? 0.76 + 0.42 * strength : 1);
      glide(v.lower.frequency, t, mouth * 0.66, mouth * 1.18, peak - t);
      v.lower.frequency.exponentialRampToValueAtTime(mouth * 0.72, end);
      glide(v.upper.frequency, t, spec.throat * variation, spec.throat * variation * 0.84, dur);
      const g = v.gain.gain, level = Math.max(0.0003, AT.level * (effort ? 0.19 + 0.43 * strength : hurt ? 0.31 : 0.4));
      g.cancelScheduledValues(t);
      g.setValueAtTime(0.0001, t);
      g.linearRampToValueAtTime(level, peak);
      g.exponentialRampToValueAtTime(level * 0.68, t + 0.67 * dur);
      g.exponentialRampToValueAtTime(0.0001, end);
      g.setValueAtTime(0, end + 0.005);
      v.pan.pan.setValueAtTime(AT.pan, t);
      v.until = end + 0.005;
      // The lion's chest resonates beneath the airy rasp, following the same exhale.
      if (kind === 1 && effort) tone(0, "triangle", 112 * pitch, 76 * pitch, dur, 0.19 + 0.18 * strength, 320, peak - t);
    };
    const HIT = [
      () => { clicks(0, 1200, 5, 0.06, 0.03, 0.34); },
      () => { hiss(0, "lowpass", 900, 300, 0.7, 0.26, 0.34); tone(0, "sine", 82, 50, 0.22, 0.34); },
      () => { tone(0, "sine", 72, 32, 0.55, 0.62); hiss(0, "lowpass", 320, 120, 0.7, 0.42, 0.46); },
      () => { tone(0, "triangle", 230, 110, 0.12, 0.4); hiss(0, "highpass", 2600, 1500, 0.7, 0.09, 0.34); }
    ];
    // Every victim shatters the same: a crunch of stone and its chips flying.
    const shatter = () => {
      hiss(0.01, "highpass", 1900, 1100, 0.7, 0.32, 0.2);
      clicks(0.02, 2600, 9, 0.03, 0.025, 0.3);
      tone(0.01, "sine", 120, 60, 0.18, 0.2);
    };
    // A lion's bound is a roar: its own throat opening wide and swelling into it, held, then dying away low, with the
    // chest's rumble and a rush of breath under it.
    const roar = (register) => {
      const spec = THROATS[1], pair = voices[1], v = pair[0].until <= pair[1].until ? pair[0] : pair[1], t = ctx.currentTime;
      const variation = 0.92 + 0.16 * Math.random(), dur = 1.15 * variation, peak = t + dur * 0.3, end = t + dur, pitch = register * variation;
      const rate = v.source.playbackRate;
      glide(rate, t, pitch * 0.8, pitch * 1.1, peak - t);
      rate.exponentialRampToValueAtTime(pitch * 0.62, end);
      glide(v.lower.frequency, t, spec.mouth * 0.6, spec.mouth * 1.35, peak - t);
      v.lower.frequency.exponentialRampToValueAtTime(spec.mouth * 0.7, end);
      glide(v.upper.frequency, t, spec.throat, spec.throat * 0.8, dur);
      const g = v.gain.gain, level = Math.max(0.0003, AT.level * 0.62);
      g.cancelScheduledValues(t);
      g.setValueAtTime(0.0001, t);
      g.linearRampToValueAtTime(level, peak);
      g.exponentialRampToValueAtTime(level * 0.7, t + 0.7 * dur);
      g.exponentialRampToValueAtTime(0.0001, end);
      g.setValueAtTime(0, end + 0.005);
      v.pan.pan.setValueAtTime(AT.pan, t);
      v.until = end + 0.005;
      tone(0, "triangle", 104 * pitch, 58 * pitch, dur, 0.34, 320, peak - t);
      hiss(0, "lowpass", 900, 260, 0.7, dur * 0.8, 0.12, peak - t);
    };
    const land = () => { tone(0, "sine", 88, 54, 0.17, 0.34); hiss(0, "lowpass", 520, 250, 0.7, 0.16, 0.26); };
    // A piece set down on a practice table's board, a wooden tock, and a hand on its chess clock, a plastic clack.
    const setDown = () => { tone(0, "triangle", 640, 430, 0.07, 0.2, 2600, 0.002); hiss(0, "bandpass", 1900, 1300, 2.2, 0.035, 0.1); };
    const press = () => {
      hiss(0, "highpass", 3400, 2600, 1, 0.03, 0.16, 0.002);
      tone(0, "square", 220, 150, 0.045, 0.08, 1500, 0.002); tone(0.035, "sine", 940, 900, 0.035, 0.05);
    };
    const minute = () => {
      tone(0, "sine", 523.25, 523.25, 0.18, 0.18);
      tone(0.16, "sine", 783.99, 783.99, 0.24, 0.18);
    };
    const clockBeep = (at, level) => tone(at, "sine", 880, 880, 0.13, level);
    // A flag falling rings the clock's bell: a hammer striking it `strikes` times `gap` apart, each a bell's partials
    // (RING: its pitch's multiple and share, a near twin beating against the first) jumping up and falling back
    // between blows, and the last left to ring out.
    const RING = [1, 1, 1.0065, 0.6, 2.76, 0.32, 5.4, 0.1];
    const ring = (at, f, strikes, gap, level) => {
      const now = ctx.currentTime, t0 = now + at, end = t0 + strikes * gap;
      for (let p = 0; p < RING.length; p += 2) {
        const v = pick(tones, toneNext = (toneNext + 1) % TONES), g = v.gain.gain;
        v.osc.type = "sine";
        glide(v.osc.frequency, t0, f * RING[p], f * RING[p], 0);
        glide(v.filter.frequency, t0, 9000, 9000, 0);
        g.cancelScheduledValues(now);
        g.setTargetAtTime(0.0001, now, 0.004);
        v.pan.pan.setValueAtTime(AT.pan, t0);
        for (let i = 0; i < strikes; i++) {
          const t = t0 + i * gap, k = level * AT.level * RING[p + 1] * (0.85 + 0.15 * Math.random());
          g.setValueAtTime(Math.max(0.0001, k * 0.35), t);
          g.linearRampToValueAtTime(k, t + 0.003);
          g.setTargetAtTime(k * 0.3, t + 0.003, 0.02);
        }
        g.setTargetAtTime(0, end, 0.3);
        v.until = end + 2;
      }
    };
    const promote = () => {
      hiss(0, "lowpass", 1300, 380, 0.7, 0.5, 0.3, 0.05);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) { tone(0.1 + i * 0.08, "sine", notes[i], notes[i], 0.45, 0.12); tone(0.1 + i * 0.08, "sine", notes[i] * 2.76, notes[i] * 2.76, 0.2, 0.04); }
    };

    /** Once a frame: where the visitor hears from, and the way the view faces on the ground. */
    const listen = (x, z, fx, fz) => {
      const d = Math.hypot(fx, fz);
      ear.x = x; ear.z = z;
      if (d > 1e-4) { ear.fx = fx / d; ear.fz = fz / d; }
    };
    const cue = (name, kind, x, z, register = 1, strength = 0) => {
      heard++;
      if (muted || !open()) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      if (x === undefined) { AT.level = 1; AT.pan = 0; }
      else place(x, z);
      if (name === "step") STEP[kind]();
      else if (name === "attack") {
        vocal(kind, name, register, strength);
        if (kind === 2) for (let i = 0; i < 4; i++) tone(0.06 + i * 0.09, "sine", 125, 72, 0.07, 0.27);
        if (kind === 3) hiss(0.2, "bandpass", 300, 1600, 1.5, 0.24, 0.22, 0.12);
      }
      else if (name === "hurt" || name === "lift" || name === "drag") vocal(kind, name, register, strength);
      else if (name === "hit") { HIT[kind](); shatter(); }
      // A lion roars as it bounds; anyone else (the king up onto his stand) only grunts with the effort.
      else if (name === "leap") { if (kind === 1) roar(register); else vocal(kind, "lift", register, 0.6); }
      else if (name === "land") land();
      else if (name === "promote") promote();
      else if (name === "place") setDown();
      else if (name === "clock") press();
      else if (name === "clock-minute") minute();
      else if (name === "clock-second") clockBeep(0, 0.065);
      else if (name === "clock-flag") ring(0, 1320, 26, 0.055, 0.2);
      else throw new Error(`chess audio: no cue ${name}`);
    };
    const offSound = BL.sound.subscribe((on) => {
      muted = on;
      if (master) master.gain.setTargetAtTime(on ? 0 : MASTER, ctx.currentTime, 0.015);
    });
    const dispose = () => {
      offSound(); soundChannel.release();
      document.removeEventListener("visibilitychange", onVisibility);
      if (ctx) ctx.close().catch(() => {});
      ctx = master = buffer = null;
      tones.length = noises.length = voices.length = 0;
    };
    return { listen, cue, dispose, get heard() { return heard; }, get open() { return !!ctx; } };
  };

  BL.chessAudio = { create, MINUTE_MS, COUNTDOWN_MS };
})();
