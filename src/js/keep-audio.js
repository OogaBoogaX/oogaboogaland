// The Byzantine Keep's sound, on the drop's pattern: one context made from an activated gesture, fixed pools of tone and
// noise voices gated by gain, the page-wide mute through the `keep` channel (sound.js), closed in `dispose`. Every cue
// is placed by its distance from whoever listens (`listen`), quieter the further off it is and silent past
// `HEAR.range` m, so a battle across the land is not heard (`heard`): the least some cues keep however far off holds
// only within it.
//
// The boat: `wash` is the water each pull of the oars pushes past (a soft swell of noise), and `wake(level, x, y, z)`,
// once a frame, a rush of water looping along its hull, as loud as it goes fast; `rowing(on, lead)`, once
// a frame, the sailing music (keep-music-data.js `row` and `armory`, in a random order, `row` first while
// `lead`) on the page's music channel, faded in as a visitor sits down to row or takes a helm, playing on while they
// do and faded out as they get out.
//
// `BL.keepAudio.music` is the places' music, one for the page and apart from either scene's sounds, so it plays on
// through the keep's door: `play(name)`, once a frame from the yard and the halls, the music of where the visitor is
// (`land`, the land's playlist of keep-music-data.js `northern`, `daudir`, `shipyard`, `dark`, `gates` and `pulse` in a random
// order, anywhere on foot; `beneath`, the caves under Cold Storj from the hole down, their one song through the Frost
// Warden's fight and all; null for none),
// on the music channel, each from its beginning faded in as they come there, looping while they stay and faded out as
// they leave; `handoff()` as one Keep scene goes to the other, so the music carries on across the switch; `leave()`
// in each scene's `leave`, which fades it out and closes it unless a handoff is under way.
// `song`, on a scene's sound (the sailing music) and on `music`, is the name of the track playing, else null; `next` on both
// skips to the next song (a short dip and it is on), null where there is no other to go to.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // The visitor's own three swings, taken in turn: where each one's rush of air starts and peaks (Hz) and how long it
  // falls away (s).
  const SWORDS = [[420, 2300, 0.2], [560, 2900, 0.17], [340, 1900, 0.25]];
  // The nine recorded blows landing (keep-audio-data.js `strike1` to `strike9`), snaps, punches and thumps.
  const STRIKES = ["strike1", "strike2", "strike3", "strike4", "strike5", "strike6", "strike7", "strike8", "strike9"];
  // The land's music is not in the page: keep-music-data.js names each track's file and the Worker serves it from its
  // R2 bucket (worker/src/lecture-audio.js `handleKeepMusic`). A track that cannot be had (the page opened from disk,
  // a checkout without the files) is asked for again no sooner than TRACK_RETRY ms later, and the land is silent.
  const TRACK_AT = "/media/keep/", TRACK_RETRY = 30000;
  // A page opened from disk (the portable page) has no Worker to ask, so it asks nothing and the land is silent.
  const fetchTrack = (file) => location.protocol === "file:" ? Promise.reject(new Error("no track")) : fetch(TRACK_AT + file).then((r) => { if (!r.ok) throw new Error("no track"); return r.arrayBuffer(); });
  const MASTER = 0.5, TONES = 14, NOISES = 10, NOISE_SECONDS = 2, REF = 14;
  // Every placed cue at its own loudness out to `full` m, fading smoothly to nothing at `range` m.
  const HEAR = { full: 120, range: 250 };
  // The wake's level at full speed.
  const WAKE = 0.3;
  // The sailing music's level, how long it takes to fade in and out, and its songs, played in a random order each
  // time a visitor sits down to row or takes a ship's helm, `row` first on their first crossing to the castle island.
  const ROW = 0.55, ROW_FADE = 2.5, ROW_SONGS = ["row", "armory"];
  // The places' music: each one's level, how long it takes to fade in and out, and how long a handoff waits for the
  // next scene before it gives up and fades out.
  const PLACE = { land: 0.375, beneath: 0.375 }, PLACES = Object.keys(PLACE), PLACE_IN = 4, PLACE_OUT = 2.5, HANDOFF_S = 30;
  // A place with more than one song plays them in a random order, each to its end and then the next, shuffled again
  // after the last (the land's: every song but the sailing ones); any other place loops its one song.
  const PLAYLIST = { land: ["northern", "daudir", "shipyard", "dark", "gates", "pulse"] };
  // How long a skipped song takes to fall away and the next to rise, s.
  const SKIP = { out: 0.25, in: 0.6 };
  // A list in a random order, never starting with `avoid` (the song just played) while it has another.
  const shuffle = (list, avoid) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    if (a.length > 1 && a[0] === avoid) { const t = a[0]; a[0] = a[1]; a[1] = t; }
    return a;
  };

  const create = () => {
    // `tail` carries what plays on past the scene's end, to `tailEnd`.
    let tail = null, tailEnd = 0;
    let ctx = null, master = null, noise = null, muted = BL.sound.muted;
    const soundChannel = BL.sound.channel("keep"), musicChannel = BL.sound.channel("music");
    const tones = [], noises = [];
    let rowGain = null, rowSrc = null, rowOn = false, rowTurn = 0, rowOrder = ROW_SONGS, rowSkipped = null, toneNext = 0, noiseNext = 0, wakeGain = null, wakeSrc = null, wakeLevel = 0;
    // The recordings, each decoded once the context is open: name to its buffer (null while it decodes).
    const recorded = new Map();
    const ear = { x: 0, y: 0, z: 0 };

    const init = () => {
      if (ctx || typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER;
      master.connect(soundChannel.node(ctx));
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise = buffer;
      for (let i = 0; i < TONES; i++) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain); gain.connect(master); osc.start();
        tones.push({ osc, gain });
      }
      for (let i = 0; i < NOISES; i++) {
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
        src.buffer = noise; src.loop = true; src.loopStart = 0; src.loopEnd = NOISE_SECONDS;
        gain.gain.value = 0;
        src.connect(band); band.connect(gain); gain.connect(master);
        src.start(0, Math.random() * NOISE_SECONDS);
        noises.push({ src, band, gain });
      }
      wakeGain = ctx.createGain(); wakeGain.gain.value = 0; wakeGain.connect(master);
      rowGain = ctx.createGain(); rowGain.gain.value = 0; rowGain.connect(musicChannel.node(ctx));
      for (const name of ["cannonShot", "cannonFire", "cannonHit", ...STRIKES, "skeletonDie", "spikedDie", "wardenGrowl", "dieThrow", "portalEnter", "ogreBellow", "wolfGrab", "wolfHowl", "ogreFall", "spellCharge", "swordRaise", "lightningHit", "runeCall", "pulseBoom", "wandRain", "wandStart"]) decode(name);
    };
    const decode = (name, from = BL.keepAudioData) => {
      if (recorded.has(name) || !from || !from[name]) return;
      recorded.set(name, null);
      // A track of the land's music is a file's name (keep-music-data.js), fetched the first time it is wanted;
      // hosted sound effects (keep-audio-data.js) are staged as same-origin MP3 files under /audio/keep-<hash>/.
      if (from === BL.keepMusicData || from[name].startsWith("/")) {
        const pending = from === BL.keepMusicData ? fetchTrack(from[name]) : fetch(from[name]).then((res) => res.ok ? res.arrayBuffer() : Promise.reject(new Error("audio")));
        pending.then((bytes) => ctx ? ctx.decodeAudioData(bytes) : Promise.reject(new Error("closed"))).then((buffer) => { if (ctx) recorded.set(name, buffer); }, () => { setTimeout(() => { if (recorded.get(name) === null) recorded.delete(name); }, TRACK_RETRY); });
        return;
      }
      const raw = atob(from[name]), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      ctx.decodeAudioData(bytes.buffer).then((buffer) => { if (ctx) recorded.set(name, buffer); }, () => {});
    };
    const live = () => {
      init();
      if (!ctx || muted || document.hidden) return false;
      if (ctx.state === "suspended") ctx.resume();
      return true;
    };
    // How loud a cue at (x, y, z) is where the listener stands: `near` falling away with distance, `heard` never under
    // `least` while within `HEAR.range`; both nothing past it.
    const fade = (d) => { if (d <= HEAR.full) return 1; if (d >= HEAR.range) return 0; const u = (HEAR.range - d) / (HEAR.range - HEAR.full); return u * u * (3 - 2 * u); };
    const near = (x, y, z) => { const d = Math.hypot(x - ear.x, y - ear.y, z - ear.z); return fade(d) / (1 + d / REF); };
    const heard = (least, x, y, z) => { const d = Math.hypot(x - ear.x, y - ear.y, z - ear.z); return fade(d) * Math.max(least, 1 / (1 + d / REF)); };
    const tone = () => { const v = tones[toneNext]; toneNext = (toneNext + 1) % TONES; return v; };
    const hiss = () => { const v = noises[noiseNext]; noiseNext = (noiseNext + 1) % NOISES; return v; };
    // One envelope on a pooled gain: up in `attack`, held, then down over `release`.
    const shape = (g, t, peak, attack, hold, release) => {
      g.cancelScheduledValues(t);
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
      g.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
      g.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
      g.setValueAtTime(0, t + attack + hold + release + 0.01);
    };
    // Nothing to hear (a cue past `HEAR.range`) takes no voice from the pool.
    const ping = (t, type, f0, f1, peak, attack, hold, release) => {
      if (!(peak > 0)) return;
      const v = tone();
      v.osc.type = type;
      v.osc.frequency.cancelScheduledValues(t);
      v.osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) v.osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + hold + release);
      shape(v.gain.gain, t, peak, attack, hold, release);
    };
    const burst = (t, type, f0, f1, q, peak, attack, hold, release) => {
      if (!(peak > 0)) return;
      const v = hiss();
      v.band.type = type;
      v.band.Q.setValueAtTime(q, t);
      v.band.frequency.cancelScheduledValues(t);
      v.band.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) v.band.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + attack + hold + release);
      shape(v.gain.gain, t, peak, attack, hold, release);
    };

    // Heard the same wherever the visitor stands: a new quest taken on, bells climbing an open chord and left to ring,
    // and a quest's item taken, a quick high sparkle.
    const quest = () => {
      if (!live()) return;
      const t = ctx.currentTime;
      [293.66, 440, 587.33, 659.25, 880].forEach((f, i) => {
        ping(t + i * 0.13, "triangle", f, f, 0.34, 0.004, 0.12, 2.4 - i * 0.1);
        ping(t + i * 0.13, "sine", f * 2.76, f * 2.76, 0.08, 0.002, 0.02, 0.7);
      });
      burst(t + 0.5, "bandpass", 5200, 7600, 3, 0.05, 0.3, 0.1, 0.9);
    };
    const item = () => {
      if (!live()) return;
      const t = ctx.currentTime;
      [1174.66, 1760, 1567.98, 2349.32].forEach((f, i) => ping(t + i * 0.09, "sine", f, f, 0.34, 0.003, 0.05, 0.9));
      burst(t + 0.05, "bandpass", 6200, 8400, 4, 0.12, 0.02, 0.05, 0.6);
    };
    // A pull of the oars: the water pushed past, a slow swell of low noise and a softer hiss over it.
    const wash = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = near(x, y, z);
      burst(t, "lowpass", 520, 260, 0.6, 0.15 * k, 0.18, 0.12, 0.7);
      burst(t + 0.05, "bandpass", 1500, 800, 0.8, 0.04 * k, 0.2, 0.1, 0.55);
    };
    // The fire arrows. `loose` is one leaving the castle's wall: the bowstring's twang and thrum, carried over the
    // water so it is heard well off (within `HEAR.range`); `flight(seconds)` its rush toward the listener, a whistle and the flame's
    // flutter rising until it arrives; `strike` it biting into the boat's timber, a hard knock, the shaft's quiver and
    // the fire catching with a whump; and `burn(level, x, y, z)`, once a frame, the crackle of what burns there (0 to 1),
    // a pop now and then, more often the more there is.
    const loose = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      ping(t, "triangle", 190, 120, 0.22 * k, 0.002, 0.01, 0.3);
      ping(t, "sine", 96, 72, 0.3 * k, 0.003, 0.02, 0.4);
      burst(t, "bandpass", 2600, 1300, 4, 0.1 * k, 0.002, 0.01, 0.08);
    };
    const flight = (seconds) => {
      if (!live()) return;
      const t = ctx.currentTime, rise = Math.max(0.2, seconds - 0.05);
      burst(t, "bandpass", 700, 2400, 7, 0.11, rise, 0.02, 0.18);
      burst(t + rise * 0.3, "highpass", 2500, 4200, 0.7, 0.05, rise * 0.7, 0.02, 0.15);
      burst(t + rise * 0.4, "lowpass", 300, 600, 0.6, 0.08, rise * 0.6, 0.02, 0.2);
    };
    const strike = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = near(x, y, z);
      burst(t, "lowpass", 1100, 220, 1.1, 0.95 * k, 0.002, 0.015, 0.16);
      ping(t, "sine", 170, 85, 0.55 * k, 0.002, 0.02, 0.22);
      ping(t + 0.01, "triangle", 330, 322, 0.06 * k, 0.003, 0.2, 0.25);
      burst(t + 0.04, "lowpass", 420, 160, 0.7, 0.45 * k, 0.06, 0.12, 0.55);
      burst(t + 0.05, "bandpass", 3000, 1800, 2, 0.12 * k, 0.03, 0.1, 0.35);
    };
    // The skeleton's sword: `swish`, the blade through the air as a swing starts, and `cut`, a blow landing on whoever
    // it struck: the steel's bite and ring, the thud of it, and a low grunt of a tone falling away.
    const swish = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.25, x, y, z);
      burst(t + 0.28, "bandpass", 500, 2600, 3, 0.3 * k, 0.12, 0.02, 0.16);
    };
    const cut = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.5, x, y, z);
      burst(t, "highpass", 3200, 5200, 0.8, 0.5 * k, 0.001, 0.012, 0.09);
      ping(t, "triangle", 1480, 1420, 0.16 * k, 0.001, 0.03, 0.34);
      ping(t, "sine", 2210, 2170, 0.07 * k, 0.001, 0.02, 0.26);
      burst(t + 0.005, "lowpass", 900, 180, 1, 0.9 * k, 0.002, 0.02, 0.14);
      ping(t + 0.005, "sine", 150, 60, 0.7 * k, 0.002, 0.03, 0.2);
      ping(t + 0.05, "sawtooth", 210, 120, 0.13 * k, 0.012, 0.05, 0.2);
    };
    // The wolf: `growl`, a recording, as it takes someone in its jaws (silent until it is decoded); `yelp`, its cry as
    // it falls, a tone breaking downward; `howl`, a recorded howl heard from afar (until it is decoded, a long tone climbing, held with a slow waver and
    // falling away, a fifth over it).
    const growl = (x, y, z) => { if (live()) playAt("wolfGrab", x, y, z, 1.5, 0.5); };
    const yelp = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.35, x, y, z);
      ping(t, "triangle", 980, 520, 0.4 * k, 0.012, 0.05, 0.2);
      ping(t + 0.02, "sawtooth", 1010, 500, 0.1 * k, 0.012, 0.04, 0.18);
      ping(t + 0.3, "triangle", 620, 330, 0.24 * k, 0.02, 0.06, 0.3);
      burst(t, "bandpass", 1800, 900, 2, 0.14 * k, 0.01, 0.05, 0.2);
    };
    const howl = (x, y, z) => {
      if (!live()) return;
      // The recording (keep-audio-data.js `wolfHowl`), heard from afar; until it is decoded, the synthesized one.
      if (playAt("wolfHowl", x, y, z, 1.3, 0.3)) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      ping(t, "triangle", 300, 470, 0.3 * k, 0.5, 0.0, 0.1);
      ping(t + 0.55, "triangle", 470, 430, 0.34 * k, 0.08, 1.3, 1.1);
      ping(t + 0.6, "sine", 705, 640, 0.1 * k, 0.2, 1.1, 1.0);
      ping(t + 0.55, "sawtooth", 472, 428, 0.05 * k, 0.1, 1.2, 1.0);
      burst(t + 0.5, "bandpass", 900, 700, 3, 0.07 * k, 0.3, 1.2, 0.9);
    };
    // A great axe driven into the ground: a deep thud falling away, the earth's low crunch, and rock scattering after.
    // `loud` and `least` (as `heard` has it) for the Skull Ogre's feet as he runs.
    const smash = (x, y, z, loud = 1, least = 0.45) => {
      if (!live()) return;
      const t = ctx.currentTime, k = loud * heard(least, x, y, z);
      ping(t, "sine", 95, 30, 1.0 * k, 0.003, 0.05, 0.5);
      ping(t, "triangle", 58, 34, 0.5 * k, 0.004, 0.08, 0.6);
      burst(t, "lowpass", 520, 90, 0.8, 1.0 * k, 0.003, 0.05, 0.4);
      burst(t + 0.02, "bandpass", 240, 120, 1.2, 0.6 * k, 0.02, 0.1, 0.55);
      burst(t + 0.09, "bandpass", 1500, 700, 2.5, 0.16 * k, 0.03, 0.08, 0.35);
      burst(t + 0.22, "bandpass", 1100, 600, 3, 0.09 * k, 0.03, 0.06, 0.3);
    };
    // The Spiked Skeletons (scene-keep.js `S.spiked`), `size` 1 for the large one and less the smaller, higher and
    // lighter: `spikedSwish`, the ice axe swung, a rush of air with a cold ring on it; `spikedDie`, one brought
    // down, a recording (silent until it is decoded); `spikedSlam`, the axe driven into the ground, a deep boom,
    // ice cracking and its pieces falling; `spikedStep`, a foot coming down at `pace` (0 a walk to 1 a run), a giant's
    // (the large one, the Frost Warden and the Draugr) a deep blow and the ground rumbling on under it, and one voice for a small one
    // so a pack of them leaves the pool its voices.
    const spikedSwish = (x, y, z, size) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z) * (0.6 + 0.4 * size), f = 1.5 - 0.5 * size, long = 0.7 + 0.5 * size;
      burst(t, "bandpass", 420 * f, 2300 * f, 1.4, 1.1 * k, 0.05 * long, 0.03, 0.24 * long);
      burst(t + 0.02, "highpass", 5200, 8200, 1, 0.16 * k, 0.06, 0.02, 0.26 * long);
      ping(t + 0.05, "sine", 2350 * f, 2900 * f, 0.05 * k, 0.03, 0.02, 0.34);
      ping(t + 0.09, "sine", 3520 * f, 3300 * f, 0.03 * k, 0.02, 0.02, 0.4);
    };
    const spikedDie = (x, y, z, size) => { if (live()) playAt("spikedDie", x, y, z, 0.7 + 0.3 * size, 0.5); };
    const spikedSlam = (x, y, z, size) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.45, x, y, z) * (0.35 + 0.65 * size), f = 1.8 - 0.8 * size, long = 0.5 + 0.5 * size;
      ping(t, "sine", 82 * f, 24 * f, 1.1 * k, 0.003, 0.09, 0.9 * long);
      ping(t, "triangle", 48 * f, 28 * f, 0.6 * k, 0.004, 0.1, 0.8 * long);
      burst(t, "lowpass", 460 * f, 70, 0.8, 1.1 * k, 0.003, 0.06, 0.6 * long);
      burst(t + 0.04, "highpass", 3600, 6200, 1.4, 0.34 * k, 0.002, 0.015, 0.14);
      burst(t + 0.13, "bandpass", 4700, 2700, 6, 0.26 * k, 0.002, 0.012, 0.17);
      if (size < 0.5) return;
      for (let i = 0; i < 4; i++) ping(t + 0.3 + i * 0.13 + Math.random() * 0.07, "triangle", 1500 + Math.random() * 1500, 1100, (0.1 - i * 0.018) * k, 0.001, 0.008, 0.09);
      burst(t + 0.32, "bandpass", 1300, 600, 2, 0.16 * k, 0.05, 0.15, 0.5);
    };
    // The Frost Warden's ice breaking up out of the ground: a sharp crack, shards ringing off it and a thump under them.
    const iceBurst = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.4, x, y, z), f = 0.85 + Math.random() * 0.3;
      burst(t, "highpass", 3200 * f, 6800, 1.2, 0.42 * k, 0.001, 0.012, 0.12);
      burst(t + 0.02, "bandpass", 1900 * f, 700, 2.4, 0.4 * k, 0.002, 0.02, 0.18);
      ping(t, "sine", 120 * f, 42, 0.5 * k, 0.002, 0.02, 0.2);
      ping(t + 0.03, "triangle", 2700 * f, 2300 * f, 0.09 * k, 0.001, 0.01, 0.22);
    };
    // `least`: how much of a heavy one is still heard from afar.
    const spikedStep = (x, y, z, size, pace, least = 0) => {
      if (!live()) return;
      const t = ctx.currentTime, k = near(x, y, z) * (0.45 + 0.55 * pace);
      if (size < 0.5) { burst(t, "lowpass", 620, 170, 1.2, 0.34 * k, 0.002, 0.01, 0.08); return; }
      if (size > 0.9) {
        // The low sine is the weight; the triangle's and the noise's upper part carry it where a small speaker plays no bass.
        const g = heard(least, x, y, z) * (0.75 + 0.45 * pace);
        ping(t, "sine", 58, 21, 1.5 * g, 0.006, 0.08, 0.75);
        ping(t, "triangle", 44, 25, 0.8 * g, 0.008, 0.1, 0.6);
        burst(t, "lowpass", 190, 45, 1.1, 1.3 * g, 0.006, 0.05, 0.35);
        burst(t + 0.05, "lowpass", 110, 50, 2.2, 1.0 * g, 0.06, 0.16, 0.65);
        return;
      }
      ping(t, "sine", 74, 30, 1.0 * k, 0.004, 0.03, 0.26);
      burst(t, "lowpass", 300, 80, 0.9, 0.8 * k, 0.004, 0.03, 0.2);
      burst(t + 0.02, "bandpass", 1900, 1100, 2, 0.07 * k, 0.005, 0.02, 0.12);
    };
    // A skeleton falling apart: dry bones clattering down over half a second, hollow knocks at their own pitches and
    // ticks of grit, a heavier one for the skull, and a last few rolling still.
    // The Skull Ogre or the Frost Warden brought down: its roar, two rough low voices beating against each other as they sink and the breath torn
    // out with them; then the thud of it hitting the ground, a recording.
    const ogreDie = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.45, x, y, z);
      ping(t, "sawtooth", 118, 46, 0.42 * k, 0.09, 0.7, 1.7);
      ping(t, "square", 127, 43, 0.2 * k, 0.12, 0.6, 1.6);
      ping(t + 0.05, "sine", 64, 32, 0.6 * k, 0.1, 0.8, 1.5);
      burst(t, "bandpass", 640, 230, 1.6, 1.1 * k, 0.1, 0.7, 1.6);
      burst(t + 0.1, "bandpass", 1500, 620, 2.2, 0.4 * k, 0.15, 0.4, 1.1);
    };
    // The Skull Ogre brought down: his bellow, a recording, and the roar above until it is decoded.
    const ogreBellow = (x, y, z) => { if (live() && !playAt("ogreBellow", x, y, z, 1.9, 0.6)) ogreDie(x, y, z); };
    // The Frost Warden calling his Draugr down: the ogre's voices lower and longer, swelling before they break, the hall
    // rumbling under them.
    const wardenRoar = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.5, x, y, z);
      ping(t, "sawtooth", 72, 132, 0.4 * k, 0.35, 0.5, 0.3);
      ping(t + 0.75, "sawtooth", 134, 58, 0.46 * k, 0.05, 0.6, 1.0);
      ping(t + 0.1, "square", 78, 118, 0.18 * k, 0.4, 0.8, 0.9);
      ping(t, "sine", 46, 30, 0.8 * k, 0.3, 1.2, 1.1);
      burst(t, "bandpass", 380, 900, 1.5, 0.9 * k, 0.4, 0.5, 0.4);
      burst(t + 0.7, "bandpass", 980, 300, 1.8, 1.1 * k, 0.08, 0.6, 1.0);
      burst(t + 0.2, "lowpass", 140, 60, 1.6, 0.9 * k, 0.4, 0.9, 0.9);
    };
    // The Frost Warden before he is seen, a recording.
    const wardenGrowl = (x, y, z) => { if (live()) playAt("wardenGrowl", x, y, z, 1.9, 0.7); };
    const ogreFall = (x, y, z) => { if (live()) playAt("ogreFall", x, y, z, 1.8, 0.45); };
    // A skeleton destroyed: its recording, the synthesized clatter until it is decoded.
    const bones = (x, y, z) => {
      if (!live() || playAt("skeletonDie", x, y, z, 2, 0.45)) return;
      const t = ctx.currentTime, k = heard(0.35, x, y, z);
      ping(t, "triangle", 230, 150, 0.4 * k, 0.002, 0.02, 0.16);
      for (let i = 0; i < 13; i++) {
        const at = t + 0.03 + Math.pow(i / 13, 1.4) * 0.75 + Math.random() * 0.04, f = 700 + Math.random() * 1300, loud = (1 - i / 16) * k;
        ping(at, i % 3 ? "square" : "triangle", f, f * 0.82, 0.08 * loud, 0.001, 0.008, 0.05 + Math.random() * 0.05);
        if (i % 2 === 0) burst(at, "bandpass", 2600 + Math.random() * 1800, 1900, 5, 0.12 * loud, 0.001, 0.006, 0.04);
      }
      ping(t + 0.18, "sine", 160, 95, 0.28 * k, 0.002, 0.03, 0.2);
    };
    // A banana into the stash: a bright two-note chime, a step higher with each of a run (`n`, 0 to 7).
    const pling = (n = 0) => {
      if (!live()) return;
      const t = ctx.currentTime, f = 880 * Math.pow(2, (n % 8) / 12);
      ping(t, "triangle", f, f, 0.16, 0.002, 0.03, 0.12);
      ping(t + 0.05, "sine", f * 1.5, f * 1.5, 0.12, 0.002, 0.04, 0.22);
    };
    // The weapon selector's clicks: a crisp wooden tick as a button is pressed, and with `soft` a quieter, shorter,
    // higher one as the pointer comes over it.
    const click = (soft = false) => {
      if (!live()) return;
      const t = ctx.currentTime;
      if (soft) {
        burst(t, "bandpass", 3400, 2800, 7, 0.05, 0.001, 0.003, 0.02);
        ping(t, "sine", 2100, 1700, 0.025, 0.001, 0.003, 0.025);
        return;
      }
      burst(t, "bandpass", 2300, 1500, 4, 0.24, 0.001, 0.005, 0.045);
      ping(t, "triangle", 1300, 720, 0.12, 0.001, 0.006, 0.05);
      ping(t + 0.03, "sine", 430, 300, 0.09, 0.001, 0.01, 0.05);
    };
    // The turrets' cannons: `cannon`, a shot (a sharp crack, a deep boom falling away and a short roar of burning);
    // `plunge`, a ball into the sea (a heavy plunge, the hiss of fire quenched and a spatter of falling water); and
    // `blast`, a ball bursting on something (a hard crack, a low boom, a rumble and rock pattering down after).
    // A recorded sound (keep-audio-data.js) played once from where it happens, as loud as it is near; true when it
    // could be (a recording not yet decoded leaves the synthesized one to play).
    const playAt = (name, x, y, z, loud, least, after = 0) => {
      const buffer = recorded.get(name);
      if (!buffer) return false;
      // Out of hearing: nothing played, and nothing synthesized in its place.
      const k = loud * heard(least, x, y, z);
      if (!(k > 0)) return true;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buffer; g.gain.value = k;
      src.connect(g); g.connect(master);
      src.start(after > 0 ? ctx.currentTime + after : 0);
      return true;
    };
    // The visitor's sword swung: a rush of air climbing and falling away and a breath of steel, three swings in turn.
    let swordNext = 0;
    const sword = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.5, x, y, z), [f0, f1, release] = SWORDS[swordNext];
      burst(t, "bandpass", f0, f1, 1.3, 1.9 * k, 0.07, 0.05, release * 2);
      burst(t + 0.03, "highpass", 3600, 5600, 0.8, 0.14 * k, 0.05, 0.02, release * 2);
      ping(t + 0.05, "sine", f1 * 1.4, f1 * 1.3, 0.05 * k, 0.02, 0.03, 0.3);
      swordNext = (swordNext + 1) % SWORDS.length;
    };
    // A blow landing on the visitor or on any enemy but a skeleton (scene-keep.js `foeHit`, `foeHurt`): one of
    // the nine recorded strikes at random, never the one just heard; the synthesized `cut` until they are decoded.
    let strikeLast = -1;
    const struck = (x, y, z) => {
      if (!live()) return;
      let n = Math.floor(Math.random() * (STRIKES.length - 1));
      if (n >= strikeLast) n++;
      strikeLast = n;
      if (!playAt(STRIKES[n], x, y, z, 1, 0.5)) cut(x, y, z);
    };
    // The maul swung: a heavier, slower rush of air than the sword's.
    const maul = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.5, x, y, z);
      burst(t, "bandpass", 190, 880, 1.1, 3.2 * k, 0.1, 0.05, 0.42);
      burst(t + 0.02, "lowpass", 260, 120, 0.8, 1.3 * k, 0.1, 0.03, 0.34);
    };
    // The sword slammed into the ground: the steel's ring over a lighter thud and crunch than the great axe's.
    const slam = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.35, x, y, z);
      ping(t, "triangle", 1240, 1190, 0.1 * k, 0.001, 0.03, 0.6);
      ping(t, "sine", 105, 36, 0.42 * k, 0.003, 0.06, 0.6);
      burst(t, "lowpass", 620, 110, 0.8, 0.6 * k, 0.003, 0.05, 0.5);
      burst(t + 0.06, "bandpass", 1400, 700, 2.2, 0.2 * k, 0.03, 0.08, 0.5);
    };
    const cannon = (x, y, z) => {
      if (!live()) return;
      // The roar of its fire under the shot itself, coming in just after the shot's crack so the explosion leads.
      playAt("cannonFire", x, y, z, 0.55, 0.2, 0.12);
      if (playAt("cannonShot", x, y, z, 1.5, 0.3)) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      burst(t, "highpass", 1800, 600, 0.7, 1.0 * k, 0.001, 0.02, 0.1);
      ping(t, "sine", 130, 34, 1.0 * k, 0.002, 0.08, 0.7);
      ping(t, "triangle", 70, 30, 0.6 * k, 0.003, 0.1, 0.9);
      burst(t + 0.01, "lowpass", 700, 120, 0.8, 0.95 * k, 0.004, 0.1, 0.6);
      burst(t + 0.08, "bandpass", 900, 300, 1.2, 0.4 * k, 0.05, 0.2, 0.7);
    };
    const plunge = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.2, x, y, z);
      ping(t, "sine", 190, 55, 0.8 * k, 0.004, 0.05, 0.4);
      burst(t, "lowpass", 900, 200, 0.9, 0.9 * k, 0.006, 0.08, 0.5);
      burst(t + 0.05, "highpass", 3800, 6200, 0.6, 0.45 * k, 0.03, 0.35, 1.1);
      burst(t + 0.35, "bandpass", 2400, 1500, 1.5, 0.3 * k, 0.1, 0.4, 0.9);
      ping(t + 0.12, "sine", 420, 260, 0.12 * k, 0.01, 0.05, 0.3);
    };
    const blast = (x, y, z, loud = 1) => {
      if (!live() || playAt("cannonHit", x, y, z, 2.2 * loud, 0.25)) return;
      const t = ctx.currentTime, k = 2 * loud * heard(0.25, x, y, z);
      burst(t, "highpass", 2400, 900, 0.7, 1.0 * k, 0.001, 0.03, 0.12);
      ping(t, "sine", 105, 28, 1.0 * k, 0.002, 0.12, 0.9);
      burst(t, "lowpass", 600, 80, 0.8, 1.0 * k, 0.004, 0.18, 0.9);
      burst(t + 0.1, "lowpass", 260, 90, 0.7, 0.6 * k, 0.1, 0.4, 1.2);
      for (let i = 0; i < 3; i++) { const at = t + 0.35 + i * 0.16 + Math.random() * 0.06; burst(at, "bandpass", 1300 + Math.random() * 900, 700, 3, 0.12 * k, 0.002, 0.01, 0.07); }
    };
    // The volcano: `rumble`, the ground growling before it erupts; `erupt`, its roar for `seconds`, a deep rush of
    // fire over a low drone, heard across the water; `hull`, a ball striking the rowboat's timbers.
    const rumble = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      ping(t, "sine", 34, 46, 0.9 * k, 0.5, 1.4, 1.2);
      burst(t, "lowpass", 110, 190, 0.8, 0.9 * k, 0.6, 1.4, 1.2);
    };
    const erupt = (x, y, z, seconds) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      burst(t, "highpass", 900, 300, 0.7, 0.9 * k, 0.004, 0.1, 0.5);
      ping(t, "sine", 60, 30, 1.0 * k, 0.01, 0.3, 1.4);
      burst(t, "lowpass", 260, 180, 0.7, 1.0 * k, 0.5, seconds, 3);
      burst(t + 0.4, "bandpass", 620, 420, 0.8, 0.3 * k, 1.2, Math.max(0.5, seconds - 1.5), 2.5);
      ping(t, "triangle", 44, 38, 0.5 * k, 0.8, seconds, 2.5);
    };
    // A mallet on a ship's timbers, mending her.
    const hammer = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.4, x, y, z);
      ping(t, "triangle", 320, 190, 0.3 * k, 0.001, 0.015, 0.09);
      burst(t, "bandpass", 1500, 800, 3, 0.25 * k, 0.001, 0.01, 0.06);
    };
    // Two ships meeting: a dull thump of hull on hull, then her timbers creaking and a few splinters, as hard as `k`.
    const crash = (x, y, z, k = 1) => {
      if (!live()) return;
      const t = ctx.currentTime, g = heard(0.5, x, y, z) * k;
      ping(t, "sine", 110, 48, 0.9 * g, 0.004, 0.06, 0.4);
      burst(t, "lowpass", 420, 160, 1, 0.8 * g, 0.003, 0.06, 0.4);
      for (let i = 0; i < 3; i++) { const at = t + 0.12 + i * 0.16 + Math.random() * 0.05; ping(at, "sawtooth", 150 + Math.random() * 70, 90 + Math.random() * 40, 0.16 * g, 0.03, 0.08, 0.16); }
      for (let i = 0; i < 3; i++) { const at = t + 0.05 + i * 0.09 + Math.random() * 0.04; burst(at, "bandpass", 1100 + Math.random() * 900, 700, 5, 0.14 * g, 0.001, 0.01, 0.05); }
    };
    // A ram driven home: a great boom, the iron of the prow ringing, and timbers tearing apart after it.
    const ram = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, g = heard(0.6, x, y, z);
      ping(t, "sine", 85, 30, 1.2 * g, 0.003, 0.1, 0.7);
      burst(t, "lowpass", 600, 120, 1, 1.1 * g, 0.002, 0.08, 0.6);
      ping(t + 0.01, "square", 620, 590, 0.16 * g, 0.001, 0.05, 0.5); ping(t + 0.01, "triangle", 931, 900, 0.14 * g, 0.001, 0.05, 0.6);
      for (let i = 0; i < 8; i++) { const at = t + 0.1 + i * 0.07 + Math.random() * 0.05; burst(at, "bandpass", 900 + Math.random() * 2200, 600, 5, 0.26 * g, 0.001, 0.012, 0.08); }
      ping(t + 0.25, "sawtooth", 130, 60, 0.3 * g, 0.05, 0.2, 0.4);
    };
    const hull = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.5, x, y, z);
      ping(t, "triangle", 180, 70, 0.8 * k, 0.002, 0.04, 0.3);
      burst(t, "bandpass", 700, 260, 1.4, 0.9 * k, 0.002, 0.05, 0.35);
      for (let i = 0; i < 4; i++) { const at = t + 0.06 + i * 0.07 + Math.random() * 0.04; burst(at, "bandpass", 1600 + Math.random() * 1400, 900, 4, 0.2 * k, 0.001, 0.01, 0.06); }
    };
    // The wand's fireball: `fireball`, a breathy whoosh of flame rising off the wand over a soft thump; `fireHit`, a
    // small burst where it meets something, a crack, a puff and a crackle falling away.
    const fireball = (x, y, z, loud = 1) => {
      if (!live()) return;
      const t = ctx.currentTime, k = loud * heard(0.35, x, y, z);
      burst(t, "bandpass", 420, 1900, 2.2, 0.38 * k, 0.05, 0.08, 0.32);
      burst(t + 0.02, "lowpass", 380, 140, 0.8, 0.4 * k, 0.01, 0.06, 0.3);
      ping(t, "sine", 150, 70, 0.28 * k, 0.004, 0.04, 0.25);
    };
    const fireHit = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.25, x, y, z);
      burst(t, "highpass", 2200, 900, 0.7, 0.45 * k, 0.001, 0.02, 0.1);
      burst(t, "lowpass", 700, 120, 0.8, 0.6 * k, 0.003, 0.08, 0.45);
      ping(t, "sine", 120, 45, 0.4 * k, 0.002, 0.05, 0.35);
      burst(t + 0.12, "bandpass", 1800, 1100, 2, 0.12 * k, 0.04, 0.15, 0.4);
    };
    // The cast held drawn up: a hum climbing over HOLD_S with the air drawn in round it, one at a time, faded out
    // quickly as it is let go.
    const HOLD_S = 3;
    let holdSrc = null, holdAir = null, holdGain = null;
    const spellHoldStop = () => {
      if (!holdSrc) return;
      const t = ctx.currentTime;
      holdGain.gain.cancelScheduledValues(t);
      holdGain.gain.setValueAtTime(holdGain.gain.value, t);
      holdGain.gain.linearRampToValueAtTime(0, t + 0.08);
      holdSrc.stop(t + 0.1); holdAir.stop(t + 0.1);
      holdSrc = holdAir = holdGain = null;
    };
    const spellHold = (x, y, z, least = 0.5) => {
      if (!live()) return;
      spellHoldStop();
      const t = ctx.currentTime, k = 0.7 * heard(least, x, y, z), low = ctx.createBiquadFilter(), band = ctx.createBiquadFilter();
      holdSrc = ctx.createOscillator(); holdAir = ctx.createBufferSource(); holdGain = ctx.createGain();
      holdSrc.type = "sawtooth";
      holdSrc.frequency.setValueAtTime(92, t); holdSrc.frequency.exponentialRampToValueAtTime(276, t + HOLD_S);
      low.type = "lowpass"; low.Q.value = 5;
      low.frequency.setValueAtTime(240, t); low.frequency.exponentialRampToValueAtTime(1500, t + HOLD_S);
      holdAir.buffer = noise; holdAir.loop = true;
      band.type = "bandpass"; band.Q.value = 4;
      band.frequency.setValueAtTime(480, t); band.frequency.exponentialRampToValueAtTime(2600, t + HOLD_S);
      holdGain.gain.setValueAtTime(0, t); holdGain.gain.linearRampToValueAtTime(0.5 * k, t + 0.5);
      holdGain.gain.setValueAtTime(0.5 * k, t + HOLD_S - 0.5); holdGain.gain.linearRampToValueAtTime(0, t + HOLD_S);
      holdSrc.connect(low); low.connect(holdGain); holdAir.connect(band); band.connect(holdGain); holdGain.connect(master);
      holdSrc.start(t); holdAir.start(t); holdSrc.stop(t + HOLD_S); holdAir.stop(t + HOLD_S);
    };
    // The wand's held cast raining fire from the sky: its recording from the start, faded out quickly if the rain
    // stops before it ends.
    let rainSrc = null, rainGain = null;
    const wandRainStop = () => {
      if (!rainSrc) return;
      const t = ctx.currentTime;
      rainGain.gain.cancelScheduledValues(t);
      rainGain.gain.setValueAtTime(rainGain.gain.value, t);
      rainGain.gain.linearRampToValueAtTime(0, t + 0.25);
      rainSrc.stop(t + 0.3);
      rainSrc = rainGain = null;
    };
    const wandRain = (x, y, z, least = 0.6) => {
      if (!live()) return;
      const buffer = recorded.get("wandRain");
      if (!buffer) return;
      wandRainStop();
      rainSrc = ctx.createBufferSource(); rainGain = ctx.createGain();
      rainSrc.buffer = buffer; rainGain.gain.value = 1 * heard(least, x, y, z);
      rainSrc.connect(rainGain); rainGain.connect(master);
      rainSrc.start();
      playAt("wandStart", x, y, z, 1, 0.6);
    };
    // The wand's fourth step raised and thrust: its recording, the whole of it, over the blast and the fire after.
    const spellCharge = (x, y, z) => { if (live()) playAt("spellCharge", x, y, z, 0.9, 0.5); };
    // The frost blade raised to the sky for its fourth step.
    // With it, the crackle of the bolt that stands on the blade.
    const swordRaise = (x, y, z) => {
      if (!live()) return;
      playAt("swordRaise", x, y, z, 1, 0.6);
      const t = ctx.currentTime, k = heard(0.5, x, y, z);
      for (let i = 0; i < 16; i++) {
        const at = t + i * 0.16 + Math.random() * 0.08, loud = (1 - i / 22) * k;
        burst(at, "bandpass", 3000 + Math.random() * 3600, 1500, 1.8, 0.4 * loud, 0.001, 0.008 + Math.random() * 0.03, 0.05);
        if (i % 4 === 0) ping(at, "sawtooth", 118, 104, 0.1 * loud, 0.004, 0.12, 0.1);
      }
    };
    // The maul's slam's pulse bursting out.
    const pulseBoom = (x, y, z, after = 0) => { if (live()) playAt("pulseBoom", x, y, z, 1, 0.65, after); };
    // The level 3 wand's fourth step, raised to the sky and its rune laid on the ground, heard whole.
    const runeCall = (x, y, z) => { if (live()) playAt("runeCall", x, y, z, 1, 0.65); };
    // A bolt from the sky striking an enemy at that step; each of the five strikes is heard where it lands.
    const lightningHit = (x, y, z) => { if (live()) playAt("lightningHit", x, y, z, 1, 0.45); };
    let popAt = 0;
    const burn = (level, x, y, z) => {
      if (level < 0.02 || !ctx || muted || document.hidden) return;
      const t = ctx.currentTime;
      if (t < popAt) return;
      popAt = t + (0.04 + Math.random() * 0.22) / Math.min(1, level);
      const k = near(x, y, z) * Math.min(1, level);
      burst(t, "bandpass", 1700 + Math.random() * 2600, 1200, 3, 0.2 * k * (0.4 + Math.random()), 0.002, 0.004, 0.03 + Math.random() * 0.05);
      if (Math.random() < 0.3) burst(t, "lowpass", 600, 280, 0.7, 0.09 * k, 0.03, 0.06, 0.25);
    };
    // The water along the hull, the pooled noise through a low band, looping from the first moment the boat moves, eased toward `level` (0 to 1)
    // so it swells and fades with the boat's speed, a little quicker and brighter the faster it goes.
    const wake = (level, x, y, z) => {
      if (!ctx) { if (level > 0.01) init(); if (!ctx) return; }
      if (!wakeSrc && level > 0.01) {
        const band = ctx.createBiquadFilter();
        band.type = "bandpass"; band.frequency.value = 620; band.Q.value = 0.5;
        wakeSrc = ctx.createBufferSource();
        wakeSrc.buffer = noise; wakeSrc.loop = true;
        wakeSrc.connect(band); band.connect(wakeGain); wakeSrc.start();
      }
      if (!wakeSrc) return;
      const k = Math.min(1, level), want = muted || document.hidden ? 0 : k * WAKE * near(x, y, z);
      if (Math.abs(want - wakeLevel) < 0.003) return;
      wakeLevel = want;
      if (ctx.state === "suspended" && want > 0) ctx.resume();
      wakeGain.gain.setTargetAtTime(want, ctx.currentTime, 0.25);
      wakeSrc.playbackRate.setTargetAtTime(0.85 + 0.3 * k, ctx.currentTime, 0.3);
    };
    // One of the sailing songs from its start, the next one taken up as it ends (its own fades carry the join),
    // shuffled again after the last; one not decoded yet is passed over for the next that is.
    const rowSong = (t) => {
      let buffer = recorded.get(rowOrder[rowTurn]);
      for (let k = 1; !buffer && k < rowOrder.length; k++) { const i = (rowTurn + k) % rowOrder.length; if (recorded.get(rowOrder[i])) { rowTurn = i; buffer = recorded.get(rowOrder[i]); } }
      const src = rowSrc = ctx.createBufferSource();
      src.buffer = buffer; src.connect(rowGain); src.start(t);
      src.onended = () => {
        if (rowSrc !== src || !ctx) return;
        if (++rowTurn >= rowOrder.length) { rowOrder = shuffle(ROW_SONGS, rowOrder[rowOrder.length - 1]); rowTurn = 0; }
        rowSong(ctx.currentTime);
        if (rowSkipped === src) { const g = rowGain.gain, at = ctx.currentTime; g.cancelScheduledValues(at); g.setValueAtTime(0, at); g.linearRampToValueAtTime(ROW, at + SKIP.in); }
        rowSkipped = null;
      };
    };
    // On to the next sailing song: this one falls away and ends, which takes the next one up.
    const rowNext = () => {
      if (!rowSrc || rowSkipped === rowSrc) return;
      const g = rowGain.gain, t = ctx.currentTime;
      rowSkipped = rowSrc;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + SKIP.out);
      rowSrc.stop(t + SKIP.out);
    };
    // The sailing music: decoded the first time it is wanted, started from its beginning as the visitor sits down to row
    // and faded in, faded out and stopped as they get out; `lead` (their first crossing) starts it on `row`. The
    // page-wide mute and the music level are its channel's.
    const rowing = (on, lead) => {
      if (on === rowOn && (!on || rowSrc)) return;
      if (!ctx) { if (!on) return; init(); if (!ctx) return; }
      const t = ctx.currentTime;
      if (on) {
        if (!rowOn) {
          rowOrder = shuffle(ROW_SONGS); rowTurn = 0;
          if (lead) { const i = rowOrder.indexOf("row"); rowOrder[i] = rowOrder[0]; rowOrder[0] = "row"; }
        }
        for (const name of ROW_SONGS) decode(name, BL.keepMusicData);
        const buffer = recorded.get(rowOrder[rowTurn]);
        if (!buffer) { rowOn = true; return; }
        if (ctx.state === "suspended") ctx.resume();
        if (rowSrc) rowSrc.stop(t);
        rowSong(t);
        rowGain.gain.cancelScheduledValues(t); rowGain.gain.setValueAtTime(0, t); rowGain.gain.linearRampToValueAtTime(ROW, t + ROW_FADE);
      } else if (rowSrc) {
        rowGain.gain.cancelScheduledValues(t); rowGain.gain.setValueAtTime(rowGain.gain.value, t); rowGain.gain.linearRampToValueAtTime(0, t + ROW_FADE);
        rowSrc.stop(t + ROW_FADE + 0.05);
        rowSrc = null;
      }
      rowOn = on;
    };
    const listen = (x, y, z) => { ear.x = x; ear.y = y; ear.z = z; };
    const setMuted = (on) => {
      muted = !!on;
      if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.03);
      if (tail) tail.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.03);
    };
    const offSound = BL.sound.subscribe(setMuted);
    const dispose = () => {
      const last = ctx, left = tail ? tailEnd - ctx.currentTime : 0, on = tail;
      offSound(); musicChannel.release();
      if (left > 0) {
        // All else silent at once; the tail heard out, still under the page's mute, then all of it closed.
        master.disconnect();
        const off = BL.sound.subscribe((m) => { on.gain.value = m ? 0 : MASTER; });
        setTimeout(() => { off(); soundChannel.release(); last.close(); }, left * 1000 + 60);
      } else soundChannel.release();
      if (!ctx) return;
      for (const v of tones) v.osc.stop();
      for (const v of noises) v.src.stop();
      if (!(left > 0)) ctx.close();
      tail = null;
      if (wakeSrc) wakeSrc.stop();
      if (rowSrc) { const r = rowSrc; rowSrc = null; r.stop(); }
      holdSrc = holdAir = holdGain = null;
      recorded.clear();
      ctx = master = noise = wakeGain = wakeSrc = rowGain = rowSrc = null;
      rowOn = false;
      wakeLevel = 0;
      tones.length = noises.length = 0;
    };
    // The ice die (keep-die.js): thrown, a recording that carries its portal open (a light whirr and a glint until it is
    // decoded); its thrower walking in, another, which plays on to its end though this scene closes under it (`tail`);
    // `portalOpen`, the die itself taken, eight glassy notes climbing over a swell of air; and its portal shutting unused, the same falling away to one small note as its light goes out.
    const portalEnter = (x, y, z) => {
      const buffer = live() && recorded.get("portalEnter"), k = heard(0.3, x, y, z);
      if (!buffer || !(k > 0)) return;
      if (!tail) { tail = ctx.createGain(); tail.gain.value = muted ? 0 : MASTER; tail.connect(soundChannel.node(ctx)); }
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buffer; g.gain.value = k; src.connect(g); g.connect(tail); src.start();
      tailEnd = ctx.currentTime + buffer.duration;
    };
    const dieThrow = (x, y, z) => {
      if (!live() || playAt("dieThrow", x, y, z, 1, 0.3)) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      burst(t, "bandpass", 900, 2600, 1.6, 0.5 * k, 0.03, 0.05, 0.26);
      ping(t + 0.02, "sine", 1568, 2093, 0.12 * k, 0.004, 0.03, 0.3);
    };
    const DIE_NOTES = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1975.53];
    const portalOpen = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.35, x, y, z);
      ping(t, "sine", 62, 124, 0.7 * k, 0.05, 0.35, 0.9);
      burst(t, "bandpass", 340, 2400, 0.9, 0.7 * k, 0.4, 0.1, 0.8);
      DIE_NOTES.forEach((f, i) => ping(t + 0.04 + i * 0.06, "sine", f, f, 0.17 * k, 0.003, 0.05, 0.9));
    };
    const portalShut = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.3, x, y, z);
      burst(t, "bandpass", 2400, 260, 0.9, 0.6 * k, 0.02, 0.1, 0.5);
      ping(t, "sine", 150, 48, 0.5 * k, 0.01, 0.1, 0.5);
      for (let i = 0; i < 4; i++) { const f = DIE_NOTES[7 - i * 2]; ping(t + i * 0.09, "sine", f, f, 0.13 * k, 0.003, 0.04, 0.5); }
      ping(t + 2.2, "sine", 2637, 2637, 0.08 * k, 0.004, 0.03, 0.7);
    };
    // The gate behind the Frost Warden: `up`, iron grinding up through stone a ratchet at a time; else let go, to land.
    const portcullis = (x, y, z, up) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.35, x, y, z);
      if (up) {
        burst(t, "lowpass", 210, 320, 1.2, 1.1 * k, 0.15, 2.1, 0.5);
        for (let i = 0; i < 9; i++) { const at = t + 0.12 + i * 0.27; ping(at, "square", 210 + Math.random() * 60, 150, 0.12 * k, 0.002, 0.03, 0.12); burst(at, "bandpass", 1500 + Math.random() * 700, 900, 3, 0.35 * k, 0.001, 0.02, 0.09); }
      } else burst(t, "lowpass", 300, 160, 1, 0.8 * k, 0.05, 0.4, 0.1);
      const at = t + (up ? 2.6 : 0.55);
      ping(at, "sine", 90, 34, 1.1 * k, 0.002, 0.08, 0.6); burst(at, "lowpass", 700, 140, 1, 0.9 * k, 0.002, 0.06, 0.5);
      ping(at + 0.01, "square", 540, 505, 0.13 * k, 0.001, 0.05, 0.45);
    };
    // A shark's whole weight on Cold Storj's thick glass, from the water's side: a deep thud that rings down through the
    // room, a second as the jaws close, and the ice cracking and creaking under the teeth.
    const glassThud = (x, y, z) => {
      if (!live()) return;
      const t = ctx.currentTime, k = heard(0.45, x, y, z);
      ping(t, "sine", 98, 27, 1.35 * k, 0.002, 0.14, 1.1); ping(t + 0.004, "triangle", 170, 44, 0.6 * k, 0.001, 0.05, 0.35);
      burst(t, "lowpass", 420, 70, 1, 1.3 * k, 0.001, 0.09, 0.8);
      ping(t + 0.34, "sine", 78, 32, 0.6 * k, 0.003, 0.08, 0.55); burst(t + 0.34, "lowpass", 300, 80, 1, 0.55 * k, 0.002, 0.05, 0.4);
      for (let i = 0; i < 6; i++) burst(t + 0.02 + i * 0.05 + Math.random() * 0.05, "bandpass", 1900 + Math.random() * 2600, 900, 5, (0.42 - i * 0.05) * k, 0.001, 0.012, 0.07);
      burst(t + 0.5, "bandpass", 620, 1050, 9, 0.4 * k, 0.12, 0.25, 0.4);
    };
    return { wardenRoar, wardenGrowl, ogreBellow, glassThud, portalEnter, dieThrow, portalOpen, portalShut, portcullis, maul, wandRain, wandRainStop, pulseBoom, runeCall, swordRaise, lightningHit, crash, ram, quest, item, wash, wake, rowing, loose, flight, strike, swish, cut, struck, growl, yelp, howl, smash, spikedSwish, spikedDie, spikedSlam, iceBurst, spikedStep, bones, pling, click, sword, slam, ogreDie, ogreFall, cannon, plunge, blast, rumble, erupt, hull, hammer, fireball, spellHold, spellHoldStop, spellCharge, fireHit, burn, listen, setMuted, dispose, get open() { return !!ctx; }, get song() { return rowSrc ? rowOrder[rowTurn] : null; }, get next() { return rowOn ? rowNext : null; } };
  };

  // ---------- the places' music ----------
  const music = (() => {
    let ctx = null, channel = null, on = null, handing = false, timer = 0, skipped = null;
    // Each place's gain, the source playing it, the one still fading out from when the visitor last left it, and the
    // recordings, each decoded the first time it is wanted (null while it decodes).
    const gain = {}, src = {}, old = {}, turn = {}, order = {}, buffers = new Map();
    const songs = (place) => order[place] || (order[place] = PLAYLIST[place] ? shuffle(PLAYLIST[place]) : [place]);
    const song = (place, ahead = 0) => { const list = songs(place); return list[((turn[place] || 0) + ahead) % list.length]; };
    // The place's song now from its start, and, in a playlist, the next one readied and taken up as this one ends.
    const start = (place) => {
      const list = songs(place), s = src[place] = ctx.createBufferSource();
      s.buffer = buffers.get(song(place)); s.loop = list.length === 1; s.connect(gain[place]); s.start();
      if (list.length === 1) return;
      decode(song(place, 1));
      s.onended = () => {
        if (src[place] !== s) return;
        src[place] = null; advance(place);
        if (on === place && buffers.get(song(place))) {
          start(place);
          if (skipped === s) { gain[place].gain.cancelScheduledValues(ctx.currentTime); gain[place].gain.setValueAtTime(0, ctx.currentTime); fade(place, PLACE[place], SKIP.in); }
        }
        skipped = null;
      };
    };
    // The place's turn on to its next song, its list shuffled again after the last.
    const advance = (place) => {
      const list = songs(place);
      turn[place] = (turn[place] || 0) + 1;
      if (turn[place] >= list.length) { order[place] = shuffle(PLAYLIST[place], list[list.length - 1]); turn[place] = 0; }
      decode(song(place));
    };
    // On to the next song: the one playing falls away and ends, which takes the next one up; one still being fetched
    // is passed over.
    const next = () => {
      if (!on) return;
      if (!src[on]) { advance(on); return; }
      if (skipped === src[on]) return;
      skipped = src[on];
      fade(on, 0, SKIP.out);
      skipped.stop(ctx.currentTime + SKIP.out);
    };
    const open = () => {
      if (ctx) return true;
      if (typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      ctx = new AudioContext();
      channel = BL.sound.channel("music");
      const out = channel.node(ctx);
      for (const name of PLACES) { gain[name] = ctx.createGain(); gain[name].gain.value = 0; gain[name].connect(out); }
      return true;
    };
    const decode = (name) => {
      if (buffers.has(name) || !BL.keepMusicData || !BL.keepMusicData[name]) return;
      buffers.set(name, null);
      const at = ctx;
      fetchTrack(BL.keepMusicData[name]).then((bytes) => at.decodeAudioData(bytes)).then((buffer) => { if (ctx === at) buffers.set(name, buffer); }, () => { setTimeout(() => { if (ctx === at && buffers.get(name) === null) buffers.delete(name); }, TRACK_RETRY); });
    };
    const fade = (name, to, seconds) => {
      const g = gain[name].gain, t = ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + seconds);
    };
    // Leaving `name`: faded out and let go once it is silent.
    const drop = (name) => {
      if (!src[name]) return;
      fade(name, 0, PLACE_OUT);
      src[name].stop(ctx.currentTime + PLACE_OUT + 0.05);
      old[name] = src[name]; src[name] = null;
    };
    const close = () => {
      clearTimeout(timer); timer = 0;
      if (!ctx) return;
      for (const name of PLACES) { if (src[name]) src[name].stop(); if (old[name]) old[name].stop(); src[name] = old[name] = gain[name] = null; }
      ctx.close(); channel.release();
      ctx = channel = on = skipped = null;
      handing = false;
      buffers.clear();
    };
    const play = (name) => {
      // A Keep scene is here: whatever was carried over or still fading out goes on from here.
      if (timer || handing) { clearTimeout(timer); timer = 0; handing = false; }
      if (name === on && (!name || src[name])) return;
      if (!ctx) { if (!name || !open()) return; }
      if (on && on !== name) drop(on);
      on = name;
      if (!name) return;
      decode(song(name));
      if (!buffers.get(song(name))) return;
      if (ctx.state === "suspended") ctx.resume();
      if (old[name]) { old[name].stop(); old[name] = null; }
      gain[name].gain.cancelScheduledValues(ctx.currentTime); gain[name].gain.setValueAtTime(0, ctx.currentTime);
      fade(name, PLACE[name], PLACE_IN);
      start(name);
    };
    const handoff = () => { if (ctx) handing = true; };
    const leave = () => {
      if (!ctx) return;
      if (handing) { clearTimeout(timer); timer = setTimeout(() => { handing = false; leave(); }, HANDOFF_S * 1000); return; }
      if (on) drop(on);
      on = null;
      clearTimeout(timer); timer = setTimeout(close, (PLACE_OUT + 0.2) * 1000);
    };
    return { play, handoff, leave, get playing() { return on; }, get song() { return on && src[on] ? song(on) : null; }, get next() { return on && PLAYLIST[on] ? next : null; } };
  })();

  BL.keepAudio = { create, music };
})();
