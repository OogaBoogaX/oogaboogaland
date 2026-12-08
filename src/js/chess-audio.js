// Ooga's Gambit's sound, on the Factory's pattern: one AudioContext opened only after a gesture the browser has
// activated, pooled tone and noise voices gated by gain and panned, the page-wide mute, closed in `dispose`. Every
// sound is a figure's, placed where it happens: `listen` says where the visitor hears from and which way the view
// faces, and `cue(name, kind, x, z)` plays it there, quieter with distance (half at REF) and panned to its side.
// `kind` is the figure's (0 a monkey, 1 a lion, 2 a gorilla, 3 a caveman): its footfalls (`step`), the cry it
// raises as it strikes (`attack`) and the blow that bursts its victim (`hit`); a lion's bound (`leap`, `land`) and a
// pawn's promotion (`promote`) are their own, as are a practice table's piece set down on its board (`place`) and a
// hand slapping its chess clock (`clock`), which take no kind. Nothing is allocated per cue; `heard` counts every cue asked for.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { clamp } = BL.math;
  const TONES = 12, NOISES = 12, NOISE_SECONDS = 2, MASTER = 0.6, REF = 9, PAN = 0.75;

  const create = () => {
    let ctx = null, master = null, buffer = null, muted = BL.sound.muted, toneNext = 0, noiseNext = 0, heard = 0;
    const soundChannel = BL.sound.channel("chess");
    const tones = [], noises = [];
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
      v.until = t + 0.02;
    };

    // Each cue by the figure's kind: a monkey, a lion, a gorilla, a caveman.
    const STEP = [
      () => { hiss(0, "bandpass", 1900, 1300, 1.2, 0.05, 0.08); tone(0, "sine", 280, 210, 0.04, 0.04); },
      () => { hiss(0, "lowpass", 520, 300, 0.7, 0.09, 0.13); tone(0, "sine", 92, 70, 0.08, 0.1); },
      () => { tone(0, "sine", 64, 42, 0.2, 0.42); hiss(0, "lowpass", 400, 200, 0.7, 0.16, 0.26); },
      () => { hiss(0, "lowpass", 720, 500, 0.7, 0.09, 0.16); tone(0, "sine", 82, 70, 0.07, 0.18); }
    ];
    const ATTACK = [
      // A monkey's shriek, twice.
      () => {
        tone(0, "sawtooth", 900, 1550, 0.12, 0.16, 3800); tone(0.12, "sawtooth", 1550, 820, 0.22, 0.14, 3800);
        tone(0.34, "sawtooth", 1100, 1700, 0.1, 0.12, 3800); tone(0.44, "sawtooth", 1700, 900, 0.18, 0.1, 3800);
      },
      // A lion's roar, a falling saw in a growl of low noise.
      () => { tone(0, "sawtooth", 150, 74, 0.85, 0.34, 850, 0.07); hiss(0, "bandpass", 420, 240, 0.8, 0.85, 0.26, 0.07); },
      // A gorilla's grunt and its chest beaten.
      () => {
        tone(0, "sawtooth", 96, 70, 0.32, 0.22, 600, 0.03);
        for (let i = 0; i < 4; i++) tone(0.06 + i * 0.09, "sine", 125, 72, 0.07, 0.36);
      },
      // A caveman's grunt as the club goes up, and its swing whooshing down.
      () => { tone(0, "sawtooth", 165, 120, 0.18, 0.14, 800, 0.02); hiss(0.2, "bandpass", 300, 1600, 1.5, 0.24, 0.22, 0.12); }
    ];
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
    const leap = () => { hiss(0, "bandpass", 500, 1400, 1.4, 0.35, 0.22, 0.05); tone(0, "sawtooth", 210, 120, 0.3, 0.12, 700, 0.03); };
    const land = () => { tone(0, "sine", 88, 54, 0.17, 0.34); hiss(0, "lowpass", 520, 250, 0.7, 0.16, 0.26); };
    // A piece set down on a practice table's board, a wooden tock, and a hand on its chess clock, a plastic clack.
    const setDown = () => { tone(0, "triangle", 640, 430, 0.07, 0.2, 2600, 0.002); hiss(0, "bandpass", 1900, 1300, 2.2, 0.035, 0.1); };
    const press = () => {
      hiss(0, "highpass", 3400, 2600, 1, 0.03, 0.16, 0.002);
      tone(0, "square", 220, 150, 0.045, 0.08, 1500, 0.002); tone(0.035, "sine", 940, 900, 0.035, 0.05);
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
    const cue = (name, kind, x, z) => {
      heard++;
      if (muted || !open()) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      place(x, z);
      if (name === "step") STEP[kind]();
      else if (name === "attack") ATTACK[kind]();
      else if (name === "hit") { HIT[kind](); shatter(); }
      else if (name === "leap") leap();
      else if (name === "land") land();
      else if (name === "promote") promote();
      else if (name === "place") setDown();
      else if (name === "clock") press();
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
      tones.length = noises.length = 0;
    };
    return { listen, cue, dispose, get heard() { return heard; }, get open() { return !!ctx; } };
  };

  BL.chessAudio = { create };
})();
