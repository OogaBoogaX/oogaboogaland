// The visitor's own footsteps (#181): a quiet barefoot sound each time the Ooga this page drives plants a foot, heard by this
// page alone. Nothing here touches the room: the steps are read from the driven Ooga's own walk cycle (`act.phase`,
// whose legs swing on its sine, so a foot lands each time it passes a multiple of pi) and never sent anywhere, and
// other players' Oogas and the crew make no steps. No step while standing, airborne, on a ladder or afloat.
// Sound is synthesized and pooled, as the games' is: one AudioContext opened only after a gesture the browser has
// activated, one constant source per foot. A plant schedules a cached waveform on its source's offset.
// The last sample is zero, so the source is silent when idle. It honours the page-wide mute, and `dispose`
// closes it. The hub also uses this context for spatial bedroom knocks. `steps` counts the steps taken this visit, heard or not.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const MASTER = 0.3, RATE = 48000, DURATION = 0.31, TAKES = 8;
  // Fixed seeds and trims for the barefoot takes. The dry mix peaks at about 0.012.
  const floor = (seed, band, friction, grains, damping, trim) => ({
    seed, band, friction, grains, damping, trim, samples: new Array(TAKES), next: 0
  });
  const FLOORS = {
    grass: floor(37041, 350, 2400, 48, 0.042, 0.20707),
    dirt: floor(37158, 480, 1640, 28, 0.027, 0.53058),
    wood: floor(37275, 600, 1150, 4, 0.032, 0.30940),
    stone: floor(37392, 820, 1950, 7, 0.019, 0.24660)
  };

  // Bake just the next missing take. Only the bounded sample banks survive a visit.
  const barefoot = (surface, index) => {
    const data = new Float32Array(RATE * DURATION + 1);
    const { band, friction, grains, damping, trim } = surface;
    const soft = surface === FLOORS.grass || surface === FLOORS.dirt;
    let seed = surface.seed;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const vary = (lo, hi) => lo + (hi - lo) * random();
    // A short burst of filtered noise with its own rise and decay. Advance the seed
    // through the whole tail even where the end falls outside the playback window.
    const contact = (at, low, high, gain, rise, fall) => {
      const k = 1 - Math.exp(-2 * Math.PI * high / RATE), h = 1 - Math.exp(-2 * Math.PI * low / RATE);
      const attack = Math.exp(-1 / (RATE * rise)), decay = Math.exp(-1 / (RATE * fall));
      let a = 0, b = 0, c = 0, d = 0, e = 0, up = 1, down = gain * trim;
      for (let j = 0, i = Math.round(RATE * at); j < RATE * fall * 7; j++, i++) {
        a += k * (random() * 2 - 1 - a);
        b += k * (a - b);
        c += k * (b - c);
        d += h * (c - d);
        e += h * (c - d - e);
        if (i < data.length) data[i] += (c - d - e) * down * (1 - up);
        up *= attack;
        down *= decay;
      }
    };
    // Pressure rolls from heel to forefoot. Leave room for the first brush before the heel.
    const heel = 0.035 + vary(-0.011, 0.011), weight = vary(0.64, 1) * (index % 2 ? 1 : 0.94);
    const sole = heel + vary(0.027, 0.063), pitch = vary(0.82, 1.12);
    const release = sole + vary(0.061, 0.115), drag = vary(0.17, 0.98);
    for (let j = 0; j < 5; j++) {
      const hit = heel + j / 4 * (sole - heel) + vary(-0.003, 0.003);
      const pressure = weight * vary(0.5, 1.2) * (j === 0 ? 1 : j === 4 ? 0.6 : 0.3);
      contact(hit, 57, (soft ? 260 : 320) * pitch, pressure * 2.8, 0.004, damping * 0.81);
      contact(hit, 140, band * pitch, pressure, soft ? 0.006 : 0.002, damping * 0.55);
      if (surface === FLOORS.wood) contact(hit, 108, 290, pressure * 1.3, 0.002, 0.036);
    }
    for (let j = 0; j < 3; j++) {
      const t = j === 0 ? heel - vary(0.004, 0.023) : j === 1 ? sole : release;
      const share = j === 2 ? drag * 0.39 : j === 0 ? 0.45 : 1, texture = share * weight * 0.24;
      contact(t, 310, friction * pitch, texture, 0.008, damping * 0.72);
      const count = Math.floor(grains * share * vary(0.56, 1.25));
      for (let k = 0; k < count; k++) {
        const f = friction * vary(0.52, 1.7);
        contact(t + random() ** 1.45 * damping * 2.2, f * 0.31, f, texture * (0.08 + 0.65 * random() ** 3), 0.0008, vary(0.0015, 0.007));
      }
    }
    surface.seed = seed;
    // A curve holds its last value between steps. Fade the last 5 ms to exact silence.
    for (let j = 0; j < 240; j++) data[data.length - 1 - j] *= j / 240;
    // Keep Float32 rounding throughout synthesis. Chrome's Web Audio
    // sequence conversion can create a weak handle per sample on every
    // typed-array submission. Convert once per take, outside playback.
    return Array.from(data);
  };

  const create = (ear = null, surfaceAt = null) => {
    let stereo = null, reflection = null;
    let ctx = null, master = null, voices = null, muted = false, acoustics = null;
    let walker = null, lastPhase = 0, foot = 0, steps = 0;
    muted = BL.sound.muted;
    const soundChannel = BL.sound.channel("footsteps");

    const open = () => {
      if (ctx || typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER;
      master.connect(soundChannel.node(ctx));
      acoustics = BL.roomAcoustics.create(ctx, master, soundChannel.node(ctx));
      // The Den supplies a camera heading and a doorway mix. Other scenes
      // keep the direct mono route and never allocate these nodes.
      if (ear) stereo = [];
      voices = [];
      for (let i = 0; i < 2; i++) {
        const output = ear ? ctx.createStereoPanner() : master;
        if (ear) { output.connect(master); stereo.push(output); }
        const source = ctx.createConstantSource();
        source.offset.value = 0;
        source.connect(output);
        source.start();
        voices.push(source.offset);
      }
      return true;
    };

    const play = (surface) => {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const i = surface.next, voice = voices[foot];
      surface.next = (i + 1) % TAKES;
      const samples = surface.samples[i] || (surface.samples[i] = barefoot(surface, i));
      const t = ctx.currentTime;
      if (stereo) {
        const yaw = walker.root.rotation.y;
        const facing = Math.sin(yaw)*ear.fx + Math.cos(yaw)*ear.fz;
        stereo[foot].pan.setValueAtTime((foot ? .19 : -.19)*facing, t);
        // One diffuse return from the nave, downstream of the foot envelopes
        // and upstream of mute. No feedback or additional audio context.
        if (ear.nave > 0 && !reflection) {
          const low = ctx.createBiquadFilter(), delay = ctx.createDelay(.12);
          low.type = "lowpass"; low.frequency.value = 1100; delay.delayTime.value = .093;
          reflection = ctx.createGain(); reflection.gain.value = 0;
          for (const output of stereo) output.connect(low);
          low.connect(delay); delay.connect(reflection); reflection.connect(master);
        }
        if (reflection) reflection.gain.setTargetAtTime(.18*ear.nave, t, .012);
      }
      voice.cancelScheduledValues(0);
      voice.setValueCurveAtTime(samples, t, DURATION);
    };

    /** Once a frame, after the crew moves, with the Ooga this page drives (null when it drives none). */
    const update = (cave) => {
      if (cave !== walker) {
        walker = cave;
        lastPhase = cave ? cave.act.phase : 0;
        return;
      }
      if (!cave) return;
      const phase = cave.act.phase, was = lastPhase;
      lastPhase = phase;
      // Standing resets the cycle to 0: that is a stop, not a step.
      if (phase === 0 || Math.floor(phase / Math.PI) === Math.floor(was / Math.PI)) return;
      if (cave.hop > 0 || cave.ladder && cave.ladder.plane || cave.poolSwimming) return;
      steps++;
      foot = 1 - foot;
      if (muted || !ctx && !open()) return;
      if (!surfaceAt) return play(FLOORS.stone);
      const p = cave.root.position;
      play(FLOORS[surfaceAt(p.x, p.y - cave.baseY, p.z)]);
    };

    // A short impact followed by the panel's resonance. Four pairs
    // cover overlapping doors. Reuse the foot mixer and its mute control.
    let strikes = null, nextStrike = 0;
    const knock = (material, pan, distance) => {
      if (muted || !ctx && !open()) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      if (!strikes) {
        strikes = [];
        for (let i = 0; i < 4; i++) {
          const speaker = ctx.createStereoPanner(), tones = [];
          speaker.connect(master);
          for (let j = 0; j < 2; j++) {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = j ? "triangle" : "sine"; gain.gain.value = 0;
            osc.connect(gain); gain.connect(speaker); osc.start();
            tones.push({ pitch: osc.frequency, level: gain.gain });
          }
          strikes.push({ speaker, tones });
        }
      }
      const voice = strikes[nextStrike++ % strikes.length], t = ctx.currentTime;
      const pitch = material === "metal" ? 510 : material === "stone" ? 126 : 205;
      const decay = material === "metal" ? .22 : material === "stone" ? .065 : .115;
      voice.speaker.pan.value = pan;
      for (let j = 0; j < 2; j++) {
        const { pitch: hz, level } = voice.tones[j];
        hz.value = pitch * (j ? 2.71 : 1);
        level.cancelScheduledValues(t);
        for (let k = 0; k < 3; k++) {
          const at = t + .14 + k * .27;
          level.setValueAtTime(0, at);
          level.linearRampToValueAtTime((j ? .13 : .42) / (1 + .3 * distance), at + .003);
          level.exponentialRampToValueAtTime(.0001, at + (j ? .04 : decay));
          level.setValueAtTime(0, at + .23);
        }
      }
    };

    const offSound = BL.sound.subscribe(on => {
      muted = on;
      if (master) master.gain.setTargetAtTime(on ? 0 : MASTER, ctx.currentTime, 0.015);
    });
    const dispose = () => {
      acoustics?.dispose(); acoustics = null;
      offSound(); soundChannel.release();
      if (ctx) ctx.close().catch(() => {});
      ctx = master = voices = walker = stereo = reflection = strikes = null;
    };

    return { update, knock, dispose, get steps() { return steps; }, get open() { return !!ctx; } };
  };

  BL.footsteps = { create };
})();
