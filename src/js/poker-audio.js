// The Ember Den's sound: lounge music and the room round it. Synthesized and pooled on the Factory's pattern
// (factory-audio.js): one AudioContext opened from a gesture the browser has already activated, pre-started voices
// gated by gain. The bridge's wind and finite chapel reflections are built once on the first crossing.
//
// Two channels, both held from `create` to `dispose`: the shared `music` (the page-wide Music row) carries the
// music (the tone voices and the brush kit's own noise voices, through the music bus) and `room`, the place's own
// row, the bridge's wind and every one-shot. Only standalone consumers without poker-foley use the synthesized bed
// and the odd chip at a table. The one-shots are placed where they happen, quieter with distance and panned
// from the visitor's facing. A cue only takes a voice of its own pool that is free now; with none free it is dropped.
// The music is a swing sequencer
// on the context's clock: each frame schedules the steps due in the next moment from the tune's `origin`, skipping
// any whose time has passed, and while the tab is hidden one background tick schedules further ahead instead.
// `update(dt, ear)` runs once a frame with where the visitor hears from (`ear`: `x`, `y`, `z` and the unit facing `fx`,
// `fz` on the floor, written in place by the scene). `cue(name, x, z, floorY)` plays a room event where it happens.
// The music stays at the level the player sets: sitting at a table, a hand's end or a train braking never lowers it.
// `stats` is one object updated in place, and `pools`, the voice pools by name, are live arrays for tests and
// debugging to inspect. It honours the page-wide mute, opens no context while muted, and `dispose` closes it.
//
// The live floor uses the room-clock jazz program through its entrance filter and elevator gain.
// The synthesized music above is the fallback: it plays until the program's first segment is ready and carries on when the
// program is missing or fails. `nowPlaying` names the recording playing (null while the synth plays alone), `credits`
// holds the attribution lines and `stats.playlist` the state.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // The tone voices are fixed at init, never retyped: `BASS_TONES` triangles and the rest sines.
  const TONES = 10, BASS_TONES = 4, NOISES = 5, NOISE_SECONDS = 2;
  // The room's own tone voices for the cues, on the room bus: sines.
  const ROOM_TONES = 2;
  // The two buses' levels under their channels.
  const MUSIC = 0.21, ROOM = 0.22;
  // The recorded tuning is level-matched to the quartet; play it 18 dB under, faint between pieces.
  const TUNING_LEVEL = 0.125;
  // The bed: a bandpass at `BED_HZ`, its gain at `BED_LEVEL` swinging `BED_DEPTH` either way at `BED_WOBBLE` hertz.
  const BED_HZ = 420, BED_Q = 0.7, BED_LEVEL = 0.1, BED_DEPTH = 0.03, BED_WOBBLE = 0.13;
  // The brush kit's own noise voices, on the music bus.
  const BRUSHES = 4;
  // The hummingbird's wings at the ear: about as loud as the lift's motor, under the music.
  const WING_LEVEL = 0.26;
  // The bed's level: `BED_FLOOR` plus `BED_NEAR` times how near the nearer bar wing or the nearest table is (half at
  // `BED_REF` metres), set every `BED_EVERY` seconds and eased to within 5% over `BED_EASE`.
  const BED_FLOOR = 0.35, BED_NEAR = 0.65, BED_REF = 8, BED_EVERY = 0.1, BED_EASE = 0.4;
  // A cue is at half its level `CUE_REF` metres away, panned at most `CUE_PAN`, and dropped further than `CUE_FAR`.
  const CUE_REF = 6, CUE_PAN = 0.7, CUE_FAR = 30, FLOOR_GAP = 4;
  // The cues' recipes: the band or pitch, the length, the level, and the gap between a pair's taps.
  const CHIP_HZ = 5200, CHIP_DUR = 0.03, CHIP_GAP = 0.05, CHIP_LEVEL = 0.5;
  // The gaming tables' cues (poker-games.js), on the same noise voices: the ball's rattle round the wheel and its drop
  // into a pocket and the dice on the felt, with the lift's gate and rope latch, each `[band Hz, taps, gap, length,
  // level, attack]`, all well under the chips' level, so they sit low under the music.
  const GAME_CUES = Object.freeze({ wood: [1050, 1, 0, 0.055, 0.34, 0.002], rattle: [3400, 3, 0.07, 0.025, 0.2, 0.002], drop: [2600, 2, 0.05, 0.03, 0.28, 0.002], dice: [1500, 2, 0.04, 0.04, 0.28, 0.002],
    gate: [1350,5,.095,.072,.12,.004], snap: [4800,2,.038,.029,.26,.002] });
  // Cabinet voices. Root in Hz, stops in semitones, attack glide, decay,
  // percussion band and taps. The win phrase resolves the cabinet's own motif.
  const SLOT_SCORES={
    moon:[330,[0,7,12],.46,.21,1400,1],
    exit:[262,[0,7,5,4,0],1.02,.15,3100,2],
    obituary:[392,[0,5,2,7],.97,.13,1950,3],
    ban:[196,[7,3,0],1.6,.09,900,1],
    stable:[440,[1,-1,0],1.08,.16,3800,2],
    trust:[294,[0,4,7,11],.98,.11,2850,3],
    rug:[247,[0,1,5,4,7],1.18,.18,1200,2],
    dev:[523,[7,4,0,-5],1,.076,4400,2],
    farm:[294,[0,2,4,7,9],.79,.17,2300,1],
    steak:[349,[0,4,7],1.12,.12,5300,4],
    vote:[415,[0,0,7,5],1.04,.085,2700,1],
    hq:[220,[7,0,7,0,12],1.32,.079,2550,4],
    gas:[147,[0,5,10],.53,.22,710,3],
    toll:[370,[7,4,7,4,12],1,.14,3300,1],
    boil:[494,[0,3,8],.67,.2,4800,3],
    quantum:[311,[0,11,2,9],1.47,.16,2150,2],
    bubble:[587,[0,4,9],.36,.098,3600,1],
    deep:[196,[12,7,4,2,0],1.03,.235,810,2]
  };
  // Which pool each cue plays on.
  const CUE_KINDS = Object.freeze({ origin:"sine", song:"sine", creak:"sine", gate:"noise", snap:"noise", motor:"sine", arrival:"sine",
    wood: "noise", chip: "noise", seal: "sine", bird: "sine", rattle: "noise", drop: "noise", dice: "noise" });
  // The room's own cue, without the recording player: a chip at a random table every `CHIP_MIN` to `CHIP_MAX` seconds.
  const CHIP_MIN = 1.5, CHIP_MAX = 4;
  // A voice taken while it still holds a note fades over `STEAL_FADE` (a time constant) and starts `STEAL_GAP` later.
  const STEAL_FADE = 0.004, STEAL_GAP = 0.012;

  // The lounge's chords: `CHORDS[id]` holds a chord's root, third, fifth and seventh as semitones from C2, built once
  // from its symbol (a root letter, an optional flat, then `7`, `maj7` or `m7`) the first time a chart names it.
  const C2 = 65.40639;
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const QUALITIES = { "7": [4, 7, 10], maj7: [4, 7, 11], m7: [3, 7, 10] };
  const CHORDS = [], chordIds = new Map();
  const chordOf = (symbol) => {
    if (chordIds.has(symbol)) return chordIds.get(symbol);
    const flat = symbol[1] === "b", root = LETTERS[symbol[0]] - (flat ? 1 : 0), quality = QUALITIES[symbol.slice(flat ? 2 : 1)];
    if (quality === undefined || Number.isNaN(root)) throw new Error("poker-audio: unknown chord " + symbol);
    chordIds.set(symbol, CHORDS.length);
    CHORDS.push(Object.freeze({ root, third: root + quality[0], fifth: root + quality[1], seventh: root + quality[2] }));
    return CHORDS.length - 1;
  };
  // A chart, one chord symbol a bar, read into chord ids.
  const chart = (text) => Uint8Array.from(text.trim().split(/\s+/), chordOf);
  // The lounge's tunes, played in turn: three choruses of each, then four bars of rest. `seed` is the hash its
  // choruses' generators start from.
  const tune = (id, bpm, text) => Object.freeze({ id, bpm, bars: chart(text), seed: BL.math.fnv1a(id) });
  const SONGS = Object.freeze([
    tune("slowBlues", 92, "F7 Bb7 F7 F7 Bb7 Bb7 F7 D7 Gm7 C7 F7 C7"),
    tune("afterHours", 72, "Cmaj7 A7 Dm7 G7 Em7 A7 Dm7 G7 Cmaj7 C7 Fmaj7 Fm7 Em7 A7 Dm7 G7"),
    tune("smokeRing", 84, "Cm7 Cm7 Fm7 Cm7 Fm7 Fm7 Cm7 Cm7 Ab7 G7 Cm7 G7"),
  ]);
  Object.freeze(CHORDS);
  // The grid: 12 steps a bar, four beats of triplets, so the swing is exact. A tune plays `CHORUSES` choruses and
  // `REST_BARS` bars of rest. The sequencer schedules `AHEAD` seconds ahead while the tab shows and `AHEAD_HIDDEN`
  // while it is hidden, when one `HIDDEN_TICK_MS` timer stands in for the frames.
  const STEPS = 12, CHORUSES = 3, REST_BARS = 4, AHEAD = 0.12, AHEAD_HIDDEN = 2, HIDDEN_TICK_MS = 500, LEAD = 0.1;
  // Each voice's recipe: the filter's frequency, the note's length and level.
  const BASS_HZ = 500, BASS_DUR = 0.3, BASS_LEVEL = 0.9;
  const PIANO_HZ = 1800, PIANO_DUR = 0.55, PIANO_LEVEL = 0.35, PIANO_UPPER = 0.25;
  const SWISH_HZ = 2400, SWISH_DUR = 0.22, SWISH_LEVEL = 0.1, TAP_HZ = 4200, TAP_DUR = 0.05, TAP_LEVEL = 0.16;

  // The jazz program's level against the synth under the one bus.
  const TRACK_LEVEL = 1.85;

  // The first AudioContext can synchronously wait on a cold browser audio
  // service. Let the media loader start it during entry. Two silent 8-bit
  // PCM samples, entirely local. No play(), context or output before a gesture.
  const primeAudio = () => {
    if (typeof Audio !== "function" || typeof AudioContext !== "function" || !window.URL?.createObjectURL) return null;
    let url, media;
    const release = () => {
      if (!url) return;
      media.onloadeddata = media.onerror = null;
      URL.revokeObjectURL(url);
      url = null;
      media.removeAttribute("src");
      media.load();
      media = null;
    };
    try {
      media = new Audio();
      const wave = new Uint8Array([
        82,73,70,70,38,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,
        64,31,0,0,64,31,0,0,1,0,8,0,100,97,116,97,2,0,0,0,128,128
      ]);
      url = URL.createObjectURL(new Blob([wave], { type: "audio/wav" }));
      media.onloadeddata = media.onerror = release;
      media.preload = "auto";
      media.src = url;
      return release;
    } catch {
      release();
      return null;
    }
  };

  const fillNoise = (data, start) => {
    for (let i = start; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  };
  const create = () => {
    let ctx = null, buffer = null, music = null, synth = null, fade = null, room = null, ocean = null, submerged = false, ready = false, muted = BL.sound.muted, disposed = false;
    const unprime = !muted && !navigator.userActivation?.hasBeenActive ? primeAudio() : null;
    // Prepare the noise samples without opening a context. The device
    // still chooses its native rate, including rates above 48 kHz.
    let samples = unprime ? new Float32Array(48000 * NOISE_SECONDS) : null;
    if (samples) fillNoise(samples, 0);
    const playlist = { playing: null, fallback: true };
    let doorGain, doorFilter, doorPan, lastDistance = -1, lastPan = -2, bellPass = 1;
    const musicChannel = BL.sound.channel("music"), roomChannel = BL.sound.channel("room");
    // Keep exact endpoints (silence, full volume and centred pan), and coalesce small movements.
    const mixChanged = (last, next, threshold) => Math.abs(last-next) >= threshold ||
      last !== next && (next === 0 || next === 1 || next === -1);
    const mix = { jazz: 1, strings: 0, preloadStrings: false, damp: 0, pan: 0, stringPan: 0, stringDamp: 0 };
    let stringBus = null, stringGain = null, stringPan = null, stringFilter = null;
    let lastStringPan = -2, lastStringDamp = -1;
    let lastJazz = -1, lastStrings = -1, quartetStarted = false;
    let stream = null, quartetPlaying = false;
    const program = BL.pokerMusicSpace?.recordings;
    const concert = BL.pokerMusicStream, jazz = BL.pokerJazzProgram;
    const loungeTracks = jazz ? BL.pokerMusicSpace.jazz : [];
    let jazzStream = null, jazzStarted = false, jazzAudible = false;
    function jazzTitle() {
      const time = jazzStream.playhead(), i = BL.pokerMusicSpace.jazzSlot(time);
      return time < jazz.ends[i] ? loungeTracks[i] : null;
    }
    function stepJazz() {
      if (!jazz) return;
      const audible = !muted && mix.jazz > 0;
      if (!jazzStarted && audible) {
        jazzStarted = true;
        jazzStream = concert.create(ctx, fade, jazz, () => {
          jazzStream.dispose(); jazzStream = null; jazzAudible = false;
          playlist.playing = null; playlist.fallback = true;
          synth.gain.setTargetAtTime(1, ctx.currentTime, .08);
        }, () => {
          jazzAudible = true; playlist.fallback = false;
          fade.gain.setTargetAtTime(TRACK_LEVEL, ctx.currentTime, .08);
          synth.gain.setTargetAtTime(0, ctx.currentTime, .08);
        });
        jazzStream.start();
      }
      jazzStream?.update(audible);
      if (jazzAudible) playlist.playing = audible ? jazzTitle()?.key ?? null : null;
    }
    // The recorded tuning (`pokerMusicSpace.tuning`, CREDITS.md): one decoded clip per take, one one-shot source each.
    const takes = [{ key: "violin", buffer: null, source: null, at: -1 }, { key: "cello", buffer: null, source: null, at: -1 }];
    let tuningGain = null, tuningFetch = null;
    // The quartet's parts, each player's bowing and fingers note by note (`pokerMusicSpace.score`): fetched on the way to
    // the quartet and asked for again after a temporary failure. An absent immutable file is retired for this visit.
    // Until the score is in, the players rest.
    let parts = null, scoreFetch = null, scoreAt = 0;
    const loadScore = async url => {
      const fetching = scoreFetch = new AbortController();
      try {
        const response = await fetch(url, { signal: fetching.signal, credentials: "omit" });
        if (response.status === 404) { scoreAt = Infinity; return; }
        if (!response.ok) throw new Error("Quartet score unavailable");
        parts = await response.json();
      } catch { scoreAt = performance.now() + 5000; }
      finally { if (scoreFetch === fetching) scoreFetch = null; }
    };
    const stopTake = take => {
      const source = take.source;
      if (!source) return;
      take.source = null; source.onended = null;
      source.stop(); source.disconnect();
    };
    // A take that fails to load leaves its player bowing silently; the quartet plays on.
    const loadTuning = async urls => {
      const fetching = tuningFetch = new AbortController();
      try {
        for (const take of takes) {
          const response = await fetch(urls[take.key], { signal: fetching.signal, credentials: "omit" });
          if (!response.ok) throw new Error("Tuning recording unavailable");
          const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
          if (fetching.signal.aborted) return;
          take.buffer = decoded;
        }
      } catch { /* aborted on dispose, or unavailable */ }
      finally { if (tuningFetch === fetching) tuningFetch = null; }
    };
    // The bows and the title follow scheduled audio only. A failed stream
    // retires every scheduled segment and leaves the quartet at rest.
    const startConcert = () => {
      quartetStarted = true;
      if (!program) return;
      tuningGain = gain(TUNING_LEVEL, stringBus);
      if (BL.pokerMusicSpace.tuning) loadTuning(BL.pokerMusicSpace.tuning);
      stream = concert.create(ctx, stringBus, program, () => {
        stream.dispose(); stream = null; quartetPlaying = false;
        for (const take of takes) stopTake(take);
        stats.quartetUnavailable = true;
      }, () => { quartetPlaying = true; }, true);
      stream.start();
    };
    function stepConcert() {
      const active = !muted && (mix.strings > 0 || mix.preloadStrings);
      if (stringBus && !quartetStarted && active) startConcert();
      if (program && active && !parts && !scoreFetch && performance.now() >= scoreAt && BL.pokerMusicSpace.score) loadScore(BL.pokerMusicSpace.score);
      stream?.update(active);
      if (!quartetPlaying || !active || ctx.state !== "running") return;
      // Schedule each recorded take just ahead of the output, at the time the room's plan gives it for this break.
      // A late listener joins it partway, never a replay over the next piece.
      const now = ctx.currentTime, time = stream.playhead(), plan = concert.tuningPlan(time);
      for (const take of takes) {
        const cueAt = take.key === "violin" ? plan.violinAt : plan.celloAt;
        if (cueAt < 0 || !take.buffer) continue;
        const at = now + cueAt - time - (ctx.outputLatency || 0);
        if (at > now + .6 || at + take.buffer.duration <= now + .16 || Math.abs(at - take.at) < .15) continue;
        take.at = at;
        stopTake(take);
        const start = Math.max(at, now), source = take.source = ctx.createBufferSource();
        source.buffer = take.buffer;
        source.connect(tuningGain);
        source.onended = () => { if (take.source === source) take.source = null; source.disconnect(); };
        source.start(start, start - at);
      }
    }
    const triangles = [], sines = [], noises = [], brushes = [], roomSines = [], seaSines = [], slotTones = [], slotClicks = [], bed = {};
    let quietRoom = false, hearthWait = 0;
    let wingBuffer=null,flutter=null,nextFlutter=0;
    const stopFlutter=()=>{
      if(!flutter)return;
      const {src,volume,pan}=flutter;
      flutter=null;nextFlutter=0;
      volume.gain.setTargetAtTime(0,ctx.currentTime,.018);
      src.onended=()=>{src.disconnect();volume.disconnect();pan.disconnect();};
      src.stop(ctx.currentTime+.10);
    };
    const wingbeats=(bird,origin,earY)=>{
      if(!ready || muted || document.hidden || !bird?.wingHz){stopFlutter();return;}
      const now=ctx.currentTime;
      if(now<nextFlutter)return;
      nextFlutter=now+.05;
      const p=bird.position,flat=place(origin.z+p.z,-origin.x-p.x,EAR.y);
      const distance=Math.hypot(flat,origin.y+p.y-earY);
      if(distance>=3.4){stopFlutter();return;}
      if(!flutter){
        if(!wingBuffer){
          // One seamless second of downstrokes and softer upstrokes. A little
          // filtered air on each stroke gives the close pass its feathery edge.
          wingBuffer=ctx.createBuffer(1,16000,16000);
          const out=wingBuffer.getChannelData(0),noise=buffer.getChannelData(0);
          let air=0;
          for(let i=0;i<out.length;i++){
            const phase=2*Math.PI*47*i/out.length,c=Math.cos(phase);
            const stroke=Math.max(0,c)**5+.42*Math.max(0,-c)**7;
            air+=.24*(noise[i%noise.length]-air);
            out[i]=.30*Math.sin(phase)+.15*Math.sin(2*phase)+stroke*(.24*Math.sin(5*phase)+air*.8);
          }
        }
        const pan=panner(room),volume=gain(0,pan),src=ctx.createBufferSource();
        src.buffer=wingBuffer;src.loop=true;src.connect(volume);src.start();
        flutter={pan,volume,src};
      }
      flutter.src.playbackRate.setTargetAtTime(bird.wingHz/47,now,.035);
      flutter.pan.pan.setTargetAtTime(AT.pan,now,.05);
      flutter.volume.gain.setTargetAtTime(WING_LEVEL*(1-distance/3.4)**2,now,.045);
    };
    let roomSineNext = 0;
    let triangleNext = 0, sineNext = 0, noiseNext = 0, brushNext = 0;
    // The sequencer: the tune playing, its step length and length in steps, the context time it started (`origin`) and
    // the next step to schedule. The generator's state, the chorus and bar it last drew for, and that bar's four draws.
    let song = SONGS[0], songIndex = 0, stepSeconds = 1, tuneSteps = 0, origin = 0, next = 0, timer = 0;
    let rngState = 0, rngChorus = -1, rngBar = -1;
    const draws = new Float64Array(4);
    const stats = { open: false, contexts: 0, blockChimes: 0, tones: 0, noises: 0, brushes: 0, song: null, bar: 0, step: 0, scheduled: 0, cues: 0, dropped: 0, busy: 0, steals: 0, roomTones: 0, playlist };
    // Where the visitor hears from, copied from `update`'s `ear`; where the cue being placed sits from there (`AT`); the
    // bar's two wings and the tables, read once; and the countdowns to the bed's next level and the room's next cues.
    const EAR = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }, AT = { x: 0, y: 0, z: 0, level: 0, pan: 0, tone: 1 };
    const tables = BL.pokerModels.TABLES, wings = BL.pokerModels.FURNITURE.filter(f => f.kind === "bar");
    const between = (lo, hi) => lo + Math.random() * (hi - lo);
    let bedWait = 0, chipWait = between(CHIP_MIN, CHIP_MAX);

    const gain = (value, to) => {
      const g = ctx.createGain();
      g.gain.value = value;
      if (to) g.connect(to);
      return g;
    };
    const filter = (type, freq, q, to) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      if (to) f.connect(to);
      return f;
    };
    const panner = (to) => {
      const p = ctx.createStereoPanner();
      p.connect(to);
      return p;
    };
    const osc = (type, freq, to) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.connect(to);
      o.start();
      return o;
    };
    const hissOf = (to) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.connect(to);
      s.start(0, Math.random() * NOISE_SECONDS);
      return s;
    };

    // A tune from its top at context time `at`.
    const startSong = (index, at) => {
      songIndex = index;
      song = SONGS[index];
      stepSeconds = 60 / song.bpm / 3;
      tuneSteps = (CHORUSES * song.bars.length + REST_BARS) * STEPS;
      origin = at;
      next = 0;
      rngChorus = -1;
    };
    // mulberry32's step on `rngState`, in place, so a chorus's generator costs no closure.
    const rand = () => {
      rngState = rngState + 1831565813 | 0;
      let t = Math.imul(rngState ^ rngState >>> 15, 1 | rngState);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    // The four draws of a chorus's bar: the piano's pattern, then the bass's choices on beats 1, 2 and 3. Each chorus
    // seeds `mulberry32(fnv1a(id) + chorus)` and every bar takes four draws, bars skipped included, so a bar plays the
    // same on every page however the steps before it went.
    const drawBar = (chorus, bar) => {
      if (chorus !== rngChorus) {
        rngState = song.seed + chorus;
        rngChorus = chorus;
        rngBar = -1;
      }
      while (rngBar < bar) {
        rngBar++;
        for (let i = 0; i < 4; i++) draws[i] = rand();
      }
    };
    const hz = (semitones) => C2 * Math.pow(2, semitones / 12);
    // A tone at `at` on voice `v`, through the lowpass at `cutoff`.
    const tone = (v, semitones, cutoff, level, dur, at) => {
      const t = env(v, at, level, 0.008, dur, 0);
      v.osc.frequency.setValueAtTime(hz(semitones), t);
      v.filter.frequency.setValueAtTime(cutoff, t);
      stats.scheduled++;
    };
    const piano = (semitones, at) => {
      tone(sineVoice(at), semitones, PIANO_HZ, PIANO_LEVEL, PIANO_DUR, at);
      tone(sineVoice(at), semitones + 12, PIANO_HZ, PIANO_LEVEL * PIANO_UPPER, PIANO_DUR, at);
    };
    const brush = (band, level, attack, dur, at) => {
      const v = pick(brushes, brushNext = (brushNext + 1) % BRUSHES, at);
      v.filter.frequency.setValueAtTime(band, env(v, at, level, attack, dur, 0));
      stats.scheduled++;
    };
    // The root beat 3 of a bar approaches: the next bar's, the chorus's top after its last bar, and after the last
    // chorus the next tune's first.
    const nextRoot = (chorus, inBar) => {
      const bars = song.bars;
      if (inBar + 1 < bars.length) return CHORDS[bars[inBar + 1]].root;
      if (chorus < CHORUSES - 1) return CHORDS[bars[0]].root;
      return CHORDS[SONGS[(songIndex + 1) % SONGS.length].bars[0]].root;
    };
    // Step `n` of the tune, due at `at`.
    const schedule = (n, at) => {
      const bar = n / STEPS | 0, step = n - bar * STEPS, beat = step / 3 | 0, sub = step - beat * 3;
      stats.song = song.id;
      stats.bar = bar;
      stats.step = step;
      const bars = song.bars, chorus = bar / bars.length | 0;
      if (chorus >= CHORUSES) return;
      const inBar = bar - chorus * bars.length;
      drawBar(chorus, inBar);
      const c = CHORDS[bars[inBar]];
      if (sub === 0) {
        const root = beat === 0 ? c.root
          : beat === 1 ? (draws[1] < 0.5 ? c.third : c.fifth)
          : beat === 2 ? (draws[2] < 0.5 ? c.fifth : c.seventh)
          : nextRoot(chorus, inBar) + (draws[3] < 0.5 ? -1 : 1);
        tone(triangleVoice(at), root, BASS_HZ, BASS_LEVEL, BASS_DUR, at);
        brush(SWISH_HZ, SWISH_LEVEL, 0.06, SWISH_DUR, at);
      }
      if (sub === 0 && (beat === 1 || beat === 3) || sub === 2 && beat === 3) brush(TAP_HZ, TAP_LEVEL, 0.003, TAP_DUR, at);
      // The piano's pattern, weighted 4, 3, 2 and 1: beat 1's last triplet, beats 0 and 2's last, beat 3's first, none.
      const p = draws[0];
      if (p < 0.4 ? beat === 1 && sub === 2 : p < 0.7 ? (beat === 0 || beat === 2) && sub === 2 : p < 0.9 && beat === 3 && sub === 0) {
        piano(c.third + 12, at);
        piano(c.seventh + 12, at);
      }
    };
    // Schedules every step due before `AHEAD` from now (`AHEAD_HIDDEN` while hidden). Steps whose time has passed are
    // skipped, never played late, so a tab shown after minutes carries on in time without a burst.
    const sequence = () => {
      const now = ctx.currentTime, end = now + (document.hidden ? AHEAD_HIDDEN : AHEAD);
      let n = Math.max(next, Math.ceil((now - origin) / stepSeconds));
      for (;;) {
        if (n >= tuneSteps) {
          startSong((songIndex + 1) % SONGS.length, origin + tuneSteps * stepSeconds);
          n = Math.max(0, Math.ceil((now - origin) / stepSeconds));
          continue;
        }
        const at = origin + n * stepSeconds;
        if (at >= end) break;
        schedule(n, at);
        n++;
      }
      next = n;
    };
    // The one background tick, armed only while the tab is hidden, the page unmuted and the context running.
    const hiddenTick = () => {
      timer = 0;
      if (!ready || muted || !document.hidden || ctx.state !== "running") return;
      sequence();
      stepJazz(); stepConcert();
      timer = setTimeout(hiddenTick, HIDDEN_TICK_MS);
    };

    const init = () => {
      unprime?.();
      ctx = new AudioContext();
      stats.contexts++;
      doorPan = panner(musicChannel.node(ctx));
      doorFilter = filter("lowpass", Math.min(22000, ctx.sampleRate * 0.49), 0.707, doorPan);
      doorGain = gain(submerged ? 0 : 1, doorFilter);
      music = gain(musicLevel(), doorGain);
      if (BL.pokerMusicSpace) {
        stringPan = panner(musicChannel.node(ctx));
        stringFilter = filter("lowpass", Math.min(22000, ctx.sampleRate * .49), .707, stringPan);
        stringGain = gain(0, stringFilter);
        stringBus = gain(musicLevel(), stringGain);
      }
      // The synth's level under the bus (1, or 0 while the program plays) and the program's fade.
      synth = gain(1, music);
      fade = gain(0, music);
      room = gain(muted || submerged ? 0 : ROOM, roomChannel.node(ctx));
      ocean = gain(muted || !submerged ? 0 : ROOM, roomChannel.node(ctx));
      buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const filled = samples ? Math.min(data.length, samples.length) : 0;
      if (filled) data.set(samples.subarray(0, filled));
      samples = null;
      fillNoise(data, filled);
      for (let i = 0; i < TONES; i++) {
        const pan = panner(synth), g = gain(0, pan), f = filter("lowpass", 4000, 0.7, g), bass = i < BASS_TONES;
        (bass ? triangles : sines).push({ osc: osc(bass ? "triangle" : "sine", 220, f), filter: f, gain: g, pan, until: 0 });
      }
      // A separate pair of ocean tones keep long tails on their own side of sea level.
      for (let i = 0; i < ROOM_TONES + 2; i++) {
        const pan = panner(i < ROOM_TONES ? room : ocean), gate = gain(1,pan), g = gain(0,gate), f = filter("lowpass", 4000, 0.7, g);
        (i < ROOM_TONES ? roomSines : seaSines).push({ osc: osc("sine", 220, f), filter: f, gain: g, pan, gate, bell: false, until: 0, x: 0, y: 0, z: 0, side: 0 });
      }
      // Reserve the first pair for the seated listener. Nearby spectators
      // hear at most two more machines together, independent of the sea voices.
      for(let i=0;i<3;i++){
        for(const pool of [slotTones,slotClicks]){
          const noise=pool===slotClicks,pan=panner(ocean),gate=gain(0,pan),g=gain(0,gate);
          const f=filter(noise?"bandpass":"lowpass",2000,.86,g);
          pool.push({osc:noise?hissOf(f):osc("sine",220,f),filter:f,gate,gain:g,pan,
            until:0,x:0,y:0,z:0,side:0,level:0});
        }
      }
      for (let i = 0; i < NOISES; i++) {
        const pan = panner(room), g = gain(0, pan), f = filter("bandpass", 1000, 1, g);
        noises.push({ src: hissOf(f), filter: f, gain: g, pan, until: 0, x: 0, y: 0, z: 0, side: 0 });
      }
      for (let i = 0; i < BRUSHES; i++) {
        const pan = panner(synth), g = gain(0, pan), f = filter("bandpass", SWISH_HZ, 1, g);
        brushes.push({ src: hissOf(f), filter: f, gain: g, pan, until: 0 });
      }
      bed.level = gain(BED_FLOOR, room);
      if (BL.pokerFoley) {
        // The room has no hum (the maintainer's word, 2026-12-02): no synthesized bed, no synthetic chips.
        quietRoom = true;
      } else {
        // Standalone music consumers without the recording player retain the original quiet bed.
        bed.gain = gain(BED_LEVEL, bed.level);
        bed.src = hissOf(filter("bandpass", BED_HZ, BED_Q, bed.gain));
        bed.depth = gain(BED_DEPTH, bed.gain.gain);
        bed.wobble = osc("sine", BED_WOBBLE, bed.depth);
      }
      stats.tones = triangles.length + sines.length;
      stats.roomTones = roomSines.length;
      stats.noises = noises.length;
      stats.brushes = brushes.length;
      startSong(0, ctx.currentTime + LEAD);
      stats.open = ready = true;
    };

    // Only from a gesture the browser has already counted, so nothing warns in the console; a gesture also wakes a
    // context the browser started suspended.
    let resuming = null;
    const wake = (event) => {
      // An autoplay-blocked resume may stay pending. Let a real gesture unlock it while frames share the request.
      if (ctx.state !== "suspended" || (resuming && !event?.isTrusted)) return;
      const request = resuming = ctx.resume();
      const settled = () => { if (resuming === request) resuming = null; };
      request.then(settled, settled);
    };
    const activate = (event) => {
      if (disposed) return;
      if (!ready) {
        if (muted || typeof AudioContext === "undefined" || navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        init();
      }
      wake(event);
    };
    window.addEventListener("pointerdown", activate, true);
    window.addEventListener("pointerup", activate, true);
    window.addEventListener("keydown", activate, true);
    // Clears the background tick and arms it again when it should run.
    const rearm = () => {
      if (timer) clearTimeout(timer);
      timer = 0;
      hiddenTick();
    };
    const onVisibility = () => {
      if (ready && !document.hidden) { wake(); bedWait = 0; }
      if (ready && document.hidden) stopFlutter();
      rearm();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // The first voice of `pool` free by `at` from `from` on, or that one when none is. Judged at the note's time, since
    // the music schedules ahead and a voice may hold a later note than now.
    const pick = (pool, from, at) => {
      for (let i = 0; i < pool.length; i++) {
        const v = pool[(from + i) % pool.length];
        if (v.until <= at) return v;
      }
      return pool[from % pool.length];
    };
    const triangleVoice = (at) => pick(triangles, triangleNext = (triangleNext + 1) % triangles.length, at);
    const sineVoice = (at) => pick(sines, sineNext = (sineNext + 1) % sines.length, at);
    const noiseVoice = (at) => pick(noises, noiseNext = (noiseNext + 1) % NOISES, at);
    // A voice's gain from `at`: up to `level` over `attack` and away by `dur`, held at `pan`; returns when the note
    // starts. Only what the voice holds from `at` on is cancelled, so its earlier notes stay. A voice still holding a
    // note at `at` (stolen, counted in `stats.steals`) is held there and faded first, so its gain never drops in one
    // step, and its pitch and filter automation from `at` on is cancelled, so the new note inherits no ramp.
    const env = (v, at, level, attack, dur, pan) => {
      const g = v.gain.gain;
      let t = at;
      if (v.until > at) {
        stats.steals++;
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at); else g.cancelScheduledValues(at);
        g.setTargetAtTime(0.0001, at, STEAL_FADE);
        if (v.osc) v.osc.frequency.cancelScheduledValues(at);
        v.filter.frequency.cancelScheduledValues(at);
        t = at + STEAL_GAP;
      } else g.cancelScheduledValues(at);
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(Math.max(0.0002, level), t + attack);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
      v.pan.pan.setValueAtTime(pan, t);
      v.until = t + dur + 0.02;
      return t;
    };

    // Where (x, z) is from the visitor, into AT: its level, half at `CUE_REF` metres, and its side of the view, on
    // factory-audio.js's rule. Returns the distance.
    const place = (x, z, y = 0) => {
      AT.x = x; AT.y = y; AT.z = z;
      const dx = x - EAR.x, dz = z - EAR.z, flat = Math.hypot(dx, dz);
      const distance = Math.hypot(flat, y - EAR.y), r = distance / CUE_REF;
      AT.level = 1 / (1 + r * r);
      // Cross the listener smoothly. Distant table sounds spread into the room.
      const side = (dx * -EAR.fz + dz * EAR.fx) / Math.max(3, flat);
      const rear = Math.max(0, -(dx*EAR.fx + dz*EAR.fz) / Math.max(3, flat));
      AT.tone = (.76 + .24*AT.level) * (1 - .28*rear);
      AT.pan = Math.max(-1, Math.min(1, side)) * CUE_PAN * (.74 + .26 * AT.level);
      return distance;
    };
    // The first voice of `pool` free now from `from` on, or null. A voice the music has scheduled a note on is busy
    // until that note ends, so a cue never takes one.
    const free = (pool, from, now) => {
      for (let i = 0; i < pool.length; i++) {
        const v = pool[(from + i) % pool.length];
        if (v.until <= now) return v;
      }
      return null;
    };
    // `count` taps `gap` apart on the free voice `v` from `now`, each up to `level` and away by `dur`, where AT says.
    const taps = (v, count, gap, level, dur, now, attack = 0.002) => {
      if (v.bell) { v.gate.gain.setValueAtTime(1,now); v.bell=false; }
      const g = v.gain.gain, peak = Math.max(0.0002, level * AT.level);
      g.cancelScheduledValues(now);
      for (let i = 0; i < count; i++) {
        const t = now + i * gap;
        g.setValueAtTime(0.0001, t);
        g.exponentialRampToValueAtTime(peak, t + attack);
        g.exponentialRampToValueAtTime(0.0001, t + dur);
      }
      v.x = AT.x; v.y = AT.y; v.z = AT.z;
      v.pan.pan.setValueAtTime(v.side = AT.pan, ctx.currentTime);
      v.until = now + (count - 1) * gap + dur + 0.02;
    };
    // Full level at the stool, a quarter at five metres and silent at
    // eight. The nearest lounge cushion is over twelve metres away.
    const slotLevel=d=>Math.max(0,Math.min(1,(8-d)/5.65))**2;
    const slot=(placeAt,step,own,demo,bonus=false)=>{
      if(!ready || !submerged || muted || document.hidden)return;
      const floor=BL.pokerGalleryLifts.lower;
      const level=slotLevel(place(placeAt.x,placeAt.z,floor));
      if(!level || Math.abs(EAR.y-floor)>3)return;
      const now=ctx.currentTime;
      const index=own?0:slotTones[1].until<=now?1:2;
      const v=slotTones[index];
      if(v.until>now)return;
      const [root,notes,glide,decay,band,hits]=SLOT_SCORES[placeAt.game.id];
      const win=step<0,start=step===0,repeat=step>notes.length;
      const engine=placeAt.game.id==="gas" && !win;
      const bounce=placeAt.game.board.kind==="pegs" && !bonus && !start && !win;
      const count=win?(step===-2?6:bonus?5:4):start?2:bonus?2:1;
      const gap=win?.115:bonus?.099:.088,dur=win?.112:start?.084:bounce || bonus?.072:decay;
      // Distance lives on a second gain so walking out cuts a ringing chord too.
      AT.level=demo?.16:own?1:.48;
      v.gate.gain.setValueAtTime(v.level=level,now);
      v.filter.frequency.setValueAtTime(3200*AT.tone,now);
      const freq=v.osc.frequency;
      for(let i=0;i<count;i++){
        const offset=win?(i===count-1?12:notes[i%notes.length]):start?i*7-12:repeat?12:notes[step-1];
        const lift=bonus?i*3:0;
        const pitch=root*2**((offset+lift)/12),at=now+gap*i;
        freq.setValueAtTime(pitch*(win?1:glide),at);
        freq.exponentialRampToValueAtTime(pitch,at+dur*(engine?.92:.54));
      }
      taps(v,count,gap,win?.146:start?.094:.107,dur,now,.007);
      v.gain.gain.setValueAtTime(0,v.until-.01);
      const click=slotClicks[index];
      if(!win && click.until<=now){
        click.gate.gain.setValueAtTime(click.level=level,now);
        click.filter.frequency.setValueAtTime(band*AT.tone,now);
        if(engine)click.filter.frequency.exponentialRampToValueAtTime(band*2.6,now+.14);
        taps(click,engine?5:start?hits:1,engine?.031:.04,bounce?.15:.116,engine?.029:.033,now);
        click.gain.gain.setValueAtTime(0,click.until-.01);
      }
    };
    // While a chime or whistle rings, keep it on the side of the room it came from.
    const follow = (pool, now) => {
      for (let i = 0; i < pool.length; i++) {
        const v = pool[i];
        if (v.until <= now) continue;
        const d=place(v.x,v.z,v.y);
        if(pool===slotTones || pool===slotClicks){
          const level=Math.abs(EAR.y-v.y)>3?0:slotLevel(d);
          if(level!==v.level)v.gate.gain.setTargetAtTime(v.level=level,now,.021);
        }
        if (mixChanged(v.side, AT.pan, .01)) v.pan.pan.setTargetAtTime(v.side = AT.pan, now, .035);
      }
    };
    // A pentatonic steam chord, a brake squeal and a coupler. Borrow voices only
    // from the existing room pool so mute, suspension and teardown stay shared.
    const coastTone=[520,330,740,0,880],coastBeat=[3,2,4,0,2];
    const notes=[196,220,262,294,330,392,440,523,587];
    const rail=(kind,x,z,pitch)=>{
      if(!ready || document.hidden || place(x,z)>54)return;
      const now=ctx.currentTime;
      if(kind===5 || kind===6){
        // The five shores have separate rhythms. The Genesis cutting goes quiet.
        if(kind===5 && pitch===3)return;
        const v=free(roomSines,roomSineNext=(roomSineNext+1)%ROOM_TONES,now);
        if(v){
          v.osc.frequency.cancelScheduledValues(now);
          v.osc.frequency.setValueAtTime(kind===6?659:coastTone[pitch],now);
          v.filter.frequency.setValueAtTime(2100,now);
          if(kind===6)taps(v,2,.71,.18,.68,now,.006);
          else taps(v,coastBeat[pitch],.21+pitch*.061,.046,.19+pitch*.037,now,.017);
        }
        return;
      }
      if(kind===4){
        // Two soft wheel knocks per joint. Let existing effects keep their voices.
        const v=free(noises,noiseNext=(noiseNext+1)%NOISES,now);
        if(v){
          v.filter.frequency.setValueAtTime(pitch?238:316,now);
          taps(v,2,1.74/BL.pokerRailway.speed,pitch?.11:.085,pitch?.23:.105,now,.005);
        }
        return;
      }
      if(kind===0){
        const bass=free(roomSines,roomSineNext=(roomSineNext+1)%ROOM_TONES,now);
        if(bass){
          bass.osc.frequency.cancelScheduledValues(now);
          bass.osc.frequency.setValueAtTime(91,now);
          bass.osc.frequency.exponentialRampToValueAtTime(98,now+.17);
          bass.filter.frequency.setValueAtTime(900,now);
          taps(bass,1,0,.21,1.18,now,.08);
        }
      }
      for(let j=0;j<(kind===0?2:1);j++){
        const v=free(roomSines,roomSineNext=(roomSineNext+1)%ROOM_TONES,now);
        if(!v)return;
        const at=now+j*.17,hz=kind===1?1080:kind===2?97:notes[(j+pitch)%notes.length];
        v.osc.frequency.cancelScheduledValues(now);
        v.osc.frequency.setValueAtTime(hz*.93,at);
        v.osc.frequency.exponentialRampToValueAtTime(kind===1?156:hz,at+(kind===1?1.7:.15));
        v.filter.frequency.setValueAtTime(2300,now);
        if(kind===0){
          for(let k=j+2;k<5;k+=2)v.osc.frequency.setValueAtTime(notes[(k+pitch)%notes.length],now+k*.17);
          taps(v,3-j,.34,.26,.33,at,.055);
        }else taps(v,kind===2?2:1,.16,kind===1?.06:.19,kind===2?.13:kind===1?2:1.14,at,kind===2?.004:.057);
      }
    };
    const cue = (name, x, z, floorY = 0) => {
      const kind = CUE_KINDS[name];
      if (kind === undefined) throw new Error("poker-audio: unknown cue " + name);
      stats.cues++;
      // `dropped` counts cues unheard for distance (or before the context opens), `busy` those with no voice free.
      if (!ready || Math.abs(EAR.y - floorY) > FLOOR_GAP || place(x, z, floorY) > CUE_FAR) { stats.dropped++; return; }
      const now = ctx.currentTime;
      const v = name === "arrival" && floorY < 0 ? free(seaSines, 0, now) : kind === "noise" ? free(noises, noiseNext = (noiseNext + 1) % NOISES, now)
        : free(roomSines, roomSineNext = (roomSineNext + 1) % ROOM_TONES, now);
      if (v === null) { stats.busy++; return; }
      const game = GAME_CUES[name];
      if (game) {
        v.filter.frequency.setValueAtTime(game[0]*AT.tone, now);
        taps(v, game[1], game[2], game[4], game[3], now, game[5]);
      } else if (name === "motor") {
        const duration=BL.rollerMotion.travel/1000;
        v.filter.frequency.setValueAtTime(360,now);
        v.osc.frequency.setValueAtTime(73,now);
        v.osc.frequency.exponentialRampToValueAtTime(98,now+duration*.32);
        v.osc.frequency.exponentialRampToValueAtTime(73,now+duration);
        taps(v,1,0,.085,duration,now,.48);
      } else if (name === "arrival") {
        v.filter.frequency.setValueAtTime(3100,now);
        v.osc.frequency.setValueAtTime(880,now);
        v.osc.frequency.setValueAtTime(659,now+.28);
        taps(v,2,.28,.12,.27,now,.006);
      } else if (name==="origin" || name==="song" || name==="creak") {
        const song=name==="song",deep=name==="origin",duration=deep?3.6:song?4.2:1.7;
        v.osc.frequency.setValueAtTime(deep?82.41:song?122:370,now);
        v.osc.frequency.exponentialRampToValueAtTime(deep?73.42:song?202:208,now+duration*.42);
        v.osc.frequency.exponentialRampToValueAtTime(deep?73.42:song?88:170,now+duration);
        v.filter.frequency.setValueAtTime(750,now);
        taps(v,1,0,deep?.17:song?.083:.049,duration,now,song?.66:deep?.31:.055);
      } else if (name === "seal") {
        v.osc.frequency.setValueAtTime(330,now);
        v.osc.frequency.exponentialRampToValueAtTime(294,now+.62);
        v.filter.frequency.setValueAtTime(1700,now);
        taps(v,1,0,.19,.65,now,.013);
      } else if (name === "bird") {
        const pitch=between(1920,2590),gap=between(.13,.18),dur=between(.074,.11);
        const count=Math.random()<.55?2:1;
        v.filter.frequency.setValueAtTime(5600,now);
        for(let i=0;i<count;i++){
          const t=now+i*gap;
          v.osc.frequency.setValueAtTime(pitch*(i?1.28:.89),t);
          v.osc.frequency.exponentialRampToValueAtTime(pitch*(i?1.41:1.57),t+dur*.41);
          v.osc.frequency.exponentialRampToValueAtTime(pitch*(i?.80:1.13),t+dur);
        }
        taps(v,count,gap,.19,dur,now,.012);
      } else {
        v.filter.frequency.setValueAtTime(CHIP_HZ*AT.tone, now);
        taps(v, 2, CHIP_GAP, CHIP_LEVEL, CHIP_DUR, now);
      }
    };

    // A bell strike takes the two existing room oscillators. Its fundamental carries across the hall
    // and the shorter, inharmonic overtone gives the attack a brass edge. Both follow the room mute.
    const blockChime = (x,z, cathedral = false, occasion = 0) => {
      if (!ready) return;
      place(x,z);
      AT.level = 0.28 + 0.72*AT.level;
      const now = ctx.currentTime;
      roomSines.forEach((v,i) => {
        v.osc.frequency.cancelScheduledValues(now);
        // Keep the same envelopes and two pooled voices for the deeper milestone intervals.
        const upper=occasion===2?293.66:occasion===1?440:391.5;
        v.osc.frequency.setValueAtTime(cathedral ? (i ? upper : 146.83) : (i ? 1327 : 587.33),now);
        v.filter.frequency.setValueAtTime(520+4580*bellPass,now);
        taps(v,1,0,i ? 0.17 : 0.38,cathedral ? (i ? 1.6 : 4.2) : (i ? 0.85 : 2.2),now,0.007);
        v.bell=true; v.gate.gain.setValueAtTime(bellPass,now);
      });
      stats.blockChimes++;
    };

    // Original swung turnaround, Dm9 to G13 to Cmaj9. The two pooled
    // mallets answer one another without taking a bell or starting a loop.
    const score = [[14,17,19,23,12,16,19,23],[29,33,35,40,38,35,33,31]];
    const beats = [0,2,3,5,6,8,9,12];
    const flourish = (x,z) => {
      if (!ready || muted || document.hidden) return;
      const now=ctx.currentTime;
      if (roomSines.some(v=>v.until>now)) return;
      place(x,z);
      AT.level = .36+.64*AT.level;
      for (let i=0;i<2;i++) {
        const v=roomSines[i];
        v.filter.frequency.setValueAtTime(i?2600:1300,now);
        for (let k=0;k<beats.length;k++) {
          const t=now+beats[k]*.172;
          v.osc.frequency.setValueAtTime(hz(score[i][k]),t);
          taps(v,1,0,i?.093:.13,k===7?.93:k%2?.169:.32,t,.009);
        }
      }
    };
    const fanfare=()=>{
      if(!ready)return;
      const now=ctx.currentTime, dial=BL.pokerHalving;place(dial.x,dial.z);AT.level=.48+.52*AT.level;
      for(let i=0;i<roomSines.length;i++){
        const v=roomSines[i], mult=i?2:1;
        v.osc.frequency.cancelScheduledValues(now);
        v.filter.frequency.setValueAtTime(3300,now);
        for(let k=0;k<3;k++)v.osc.frequency.setValueAtTime([293.66,369.99,440][k]*mult,now+k*.27);
        taps(v,3,.27,i?.09:.19,.25,now,.035);
      }
    };
    // Reuse the noise buffer and Room output. Visitors who stay at the
    // tables pay for neither the wind's voice nor chapel reflections.
    let shore = null;
    const openShore = () => {
      const breeze = panner(room), wind = gain(0, breeze);
      const air = filter("lowpass", 290, .55, wind), gust = hissOf(air);
      // Early reflections of room effects only. No feedback, music or voice.
      const wet = gain(0, room), stone = filter("lowpass", 2900, .68, null);
      for (const v of noises) v.pan.connect(stone);
      for (const v of roomSines) v.pan.connect(stone);
      // The higher vault returns a darker, wider tail after the first stone
      // reflections. Finite taps keep the tail bounded across room changes.
      const vault = filter("lowpass", 1420, .54, null);
      stone.connect(vault);
      for (const [seconds, side, level] of [[.043, -.54, .15], [.071, .46, .10], [.118, -.18, .065],
        [.181, .67, .047], [.267, -.72, .029], [.337, .38, .021], [.459, -.42, .013]]) {
        const delay = ctx.createDelay(.48), pan = panner(wet);
        delay.delayTime.value = seconds;
        pan.pan.value = side;
        (seconds > .13 ? vault : stone).connect(delay); delay.connect(gain(level, pan));
      }
      return { wind, breeze, air, gust, wet, vault, inside: 0, outside: false };
    };
    const crossingSound = (time, chapel, transmission) => {
      if (!shore && (!chapel || muted || document.hidden)) return;
      const s = shore || (shore = openShore()), at = ctx.currentTime;
      // Stone reflections build under the vault and spill out through open doors.
      const entry = Math.max(0, (chapel - .6) * 2.5);
      const inside = entry * entry * (3 - 2 * entry) * (1 - .28 * transmission);
      if (mixChanged(s.inside, inside, .004)) {
        // A closed nave holds a warmer tail. Leave the early stone taps,
        // voice chat and both music feeds out of the late reflection filter.
        s.vault.frequency.setTargetAtTime(1980 - 780 * inside, at, .16);
        s.wet.gain.setTargetAtTime(s.inside = inside, at, .14);
      }
      const fade = Math.min(1, chapel * 12);
      const open = Math.sin(fade * Math.PI / 2) * transmission;
      if (!open && !s.outside) return;
      const rustle = .5 + .5*Math.sin(time*.37 + 1.7);
      s.wind.gain.setTargetAtTime(open * (.10 + .15*rustle), at, .34);
      s.outside = open > 0;
      if (!open) return;
      s.air.frequency.setTargetAtTime(235 + 165*rustle, at, .31);
      s.breeze.pan.setTargetAtTime(-.47*EAR.fz, at, .28);
    };
    // A low wash from the black hole beyond the terrace. Share the Room bus and its noise buffer.
    let rumble = null;
    // Never queue an ocean sound for a missed beat.
    let nextTide=0,pressure=-1,tideNote=0;
    const oceanSound=(ear,time)=>{
      const sea=ear.ocean;
      if(!sea || !sea.life || ear.suite || muted || document.hidden)return;
      const phase=sea.age<3?0:sea.age<6?1:sea.age<10?2:sea.age<15?3:sea.age<20?4:-1;
      const beat=phase>=0 && phase!==pressure;
      pressure=phase;
      if(!beat && time<nextTide)return;
      const now=ctx.currentTime,whale=sea.life.leviathan.body;
      const kind=beat?1:whale.visible && tideNote%2?2:3+tideNote%3;
      if(!beat){tideNote++;nextTide=time+3.2+1.2*Math.cos(time*.29);}
      // Rests where the rushing water and the sonar ping were, so the other voices keep their pace.
      if(kind>3 || beat && phase===1)return;
      const v=free(seaSines,0,now);
      if(!v)return;
      const hum=kind===3,call=kind===2;
      const x=hum?-6:call?Math.max(-29,Math.min(17,whale.position.x)):ear.x+4*Math.sin(time);
      place(x,hum?0:call?46:ear.z+2,hum?-22:ear.y);
      const dur=call?2.6:2.14;
      const hz=call?162:hum?85:phase<2?57:phase===2?87:phase===3?164:329;
      v.osc.frequency.cancelScheduledValues(now);
      v.osc.frequency.setValueAtTime(hz,now);
      v.osc.frequency.exponentialRampToValueAtTime(hz*(call?.43:beat?.66:.97),now+dur);
      v.filter.frequency.setValueAtTime(1800,now);
      taps(v,1,0,call?.24:.12,dur,now,beat?.054:.23);
      sea.cues++;
    };
    const terraceSound = (ear, time) => {
      const deck = BL.pokerTerrace;
      const outside = ear.blackHole && ear.place === "outside" && !muted && !document.hidden && deck.contains(ear.x,ear.z);
      const level = outside ? Math.min(1,(ear.x-deck.inner)/12) : 0;
      if (!level && !rumble?.audible) return;
      if (!rumble) {
        const pan = panner(room), volume = gain(0,pan);
        const source = hissOf(filter("lowpass",78,1.2,volume));
        rumble = { source, volume, pan, audible: false };
      }
      rumble.audible = level > 0;
      rumble.volume.gain.setTargetAtTime(level*(.12+.035*Math.sin(time*.52)),ctx.currentTime,.38);
      if (level) {
        const p = ear.blackHole;
        const x = p.x-ear.x, z = p.z-ear.z;
        rumble.pan.pan.setTargetAtTime(.62*(z*ear.fx-x*ear.fz)/Math.hypot(x,z),ctx.currentTime,.14);
      }
    };
    // The bed follows the nearest table or the nearer edge of the bar.
    let lastBedLevel = BED_FLOOR;
    const bedLevel = (chapel) => {
      let d2 = Infinity;
      for (let i = 0; i < wings.length; i++) {
        const w = wings[i], dx = Math.max(0, Math.abs(EAR.x - w.x) - w.hx), dz = Math.max(0, Math.abs(EAR.z - w.z) - w.hz);
        d2 = Math.min(d2, dx * dx + dz * dz);
      }
      for (let i = 0; i < tables.length; i++) {
        const dx = EAR.x - tables[i].x, dz = EAR.z - tables[i].z;
        d2 = Math.min(d2, dx * dx + dz * dz);
      }
      const target = (1 - chapel) * (BED_FLOOR + BED_NEAR / (1 + d2 / (BED_REF * BED_REF)));
      if (target !== lastBedLevel) {
        bed.level.gain.setTargetAtTime(target, ctx.currentTime, BED_EASE / 3);
        lastBedLevel = target;
      }
    };

    const update = (dt, ear, time = 0, chapel = 0, transmission = 1) => {
      if (submerged !== !!ear.ocean) {
        submerged = !!ear.ocean;
        if (ready) mixRooms(.012);
      }
      EAR.x = ear.x; EAR.y = ear.y || 0; EAR.z = ear.z; EAR.fx = ear.fx; EAR.fz = ear.fz;
      activate();
      if (transmission !== bellPass) {
        bellPass=transmission;
        if (ready) for (const v of roomSines) if (v.bell && v.until>ctx.currentTime) {
          v.gate.gain.setTargetAtTime(bellPass,ctx.currentTime,.045);
          v.filter.frequency.setTargetAtTime(520+4580*bellPass,ctx.currentTime,.045);
        }
      }
      if (!ready) return;
      sequence();
      if ((bedWait -= dt) <= 0) {
        bedWait = BED_EVERY;
        follow(roomSines, ctx.currentTime);
        follow(noises, ctx.currentTime);
        if (submerged) {
          follow(seaSines, ctx.currentTime);
          follow(slotTones,ctx.currentTime);
          follow(slotClicks,ctx.currentTime);
        }
        bedLevel(chapel);
        crossingSound(time, chapel, transmission);
        terraceSound(ear, time);
        oceanSound(ear, time);
        if (!ear.place) {
          // Flat listeners only have the original east bay and no deck height.
          const dx = 24.42 - ear.x, dz = -ear.z, dist = Math.hypot(dx, dz);
          const reach = Math.max(0, Math.min(1, -dx / 2)) * dist, panMix = Math.min(1, reach / 7);
          mix.damp = Math.max(2.4 * chapel, panMix + .4 * (1 - 1 / (1 + Math.max(0, reach - 8) / 12)));
          mix.pan = dist > 0 ? panMix * 0.9 * (-dx * ear.fz + dz * ear.fx) / dist : 0;
          mix.jazz = Math.pow(.25, mix.damp);
          mix.strings = 0;
          mix.preloadStrings = false;
        }
      }
      if (ear.place) {
        BL.pokerMusicSpace.spatial(ear, mix);
        if (ear.place === "outside") mix.damp *= 1 + .24 * mix.damp;
      }
      if (submerged) mix.jazz = mix.strings = 0;
      stepJazz();
      stepConcert();
      const at = ctx.currentTime;
      if (mixChanged(lastJazz, mix.jazz, .004)) doorGain.gain.setTargetAtTime(lastJazz = mix.jazz, at, .075);
      if (stringGain && mixChanged(lastStrings, mix.strings, .004)) stringGain.gain.setTargetAtTime(lastStrings = mix.strings, at, .075);
      if (stringPan && mixChanged(lastStringPan, mix.stringPan, .008)) {
        stringPan.pan.setTargetAtTime(lastStringPan = mix.stringPan, at, .09);
      }
      if (stringFilter && mixChanged(lastStringDamp, mix.stringDamp, .004)) {
        const top = Math.min(22000, ctx.sampleRate * .49);
        stringFilter.frequency.setTargetAtTime(top * Math.pow(1600 / top, mix.stringDamp), at, .09);
        lastStringDamp = mix.stringDamp;
      }
      if (mixChanged(lastDistance, mix.damp, .004)) {
        const top = Math.min(22000, ctx.sampleRate * .49);
        doorFilter.frequency.setTargetAtTime(top * Math.pow(1600 / top, mix.damp), at, .09);
        lastDistance = mix.damp;
      }
      if (mixChanged(lastPan, mix.pan, .008)) {
        doorPan.pan.setTargetAtTime(mix.pan, at, .09);
        lastPan = mix.pan;
      }
      // Small irregular wood pops use a free room voice and follow the room volume.
      if (chapel > 0 && !muted && !document.hidden && (hearthWait -= dt) <= 0) {
        hearthWait = between(.09,.43);
        const r = BL.pokerSalons.ROOMS[0], z = r.z-r.d/2+2;
        const distance = place(z,-r.x), now = ctx.currentTime;
        const voice = free(noises,noiseNext,now);
        if (voice) {
          // The vaulted room carries a little of the fire all the way to its doorway.
          AT.level = chapel * (.19 + .81 / (1 + distance*distance/70));
          voice.filter.frequency.setValueAtTime(between(480,2900),now);
          taps(voice,1,0,between(.12,.4),between(.028,.18),now);
        }
      }
      if (!quietRoom && (chipWait -= dt) <= 0) {
        chipWait = between(CHIP_MIN, CHIP_MAX);
        const t = tables[Math.random() * tables.length | 0];
        cue("chip", t.x, t.z);
      }
    };
    // The music bus's level: none while muted, else its full level.
    const musicLevel = () => muted ? 0 : MUSIC;
    // Eases the music bus to its level now, to within 5% over `ease`.
    const duckBus = (g, ease) => {
      const now = ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(musicLevel(), now, ease / 3);
    };
    const duck = ease => {
      duckBus(music.gain, ease);
      if (stringBus) duckBus(stringBus.gain, ease);
    };

    const mixRooms = ease => {
      room.gain.setTargetAtTime(muted || submerged ? 0 : ROOM, ctx.currentTime, ease);
      ocean.gain.setTargetAtTime(muted || !submerged ? 0 : ROOM, ctx.currentTime, ease);
    };
    const setMuted = (value) => {
      muted = !!value;
      if (muted) unprime?.();
      if (ready) {
        duck(0.15);
        mixRooms(.05);
        rearm();
      } else if (!muted) activate();
    };
    const offSound = BL.sound.subscribe(setMuted);

    const dispose = () => {
      unprime?.();
      samples = null;
      offSound(); musicChannel.release(); roomChannel.release();
      disposed = true;
      window.removeEventListener("pointerdown", activate, true);
      window.removeEventListener("pointerup", activate, true);
      window.removeEventListener("keydown", activate, true);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer) clearTimeout(timer);
      timer = 0;
      playlist.playing = null;
      playlist.fallback = true;
      stopFlutter();wingBuffer=null;
      if (rumble) { rumble.source.stop(); rumble.source.disconnect(); rumble = null; }
      if (shore) {
        shore.gust.stop(); shore.gust.disconnect();
        shore = null;
      }
      jazzStream?.dispose(); jazzStream = null;
      stream?.dispose(); stream = null; quartetPlaying = false;
      tuningFetch?.abort(); tuningFetch = null;
      scoreFetch?.abort(); scoreFetch = null; parts = null;
      for (const take of takes) { stopTake(take); take.buffer = null; take.at = -1; }
      tuningGain = null;
      stringBus = stringGain = stringFilter = stringPan = null;
      if (ctx) ctx.close().catch(() => {});
      ctx = buffer = music = synth = fade = room = ocean = null;
      stats.open = ready = false;
      triangles.length = sines.length = noises.length = brushes.length = roomSines.length = seaSines.length = slotTones.length = slotClicks.length = 0;
      for (const key of Object.keys(bed)) bed[key] = null;
    };

    // `pools`, the voice pools by name, live, for tests and debugging to inspect.
    const pools = Object.freeze({ triangles, sines, noises, brushes, roomSines });
    // Walking through the portal used a gesture in the previous scene. The room is built after that event;
    // waiting solely for a new keydown left returning or stationary visitors listening to silence.
    if (navigator.userActivation?.hasBeenActive) activate();
    return { update, cue, slot, rail, wingbeats, blockChime, fanfare, flourish, dispose, stats, pools,
      loungeTracks,
      credits: loungeTracks.map(t => `"${t.title}" ${t.by}\n${t.licence} · Level-matched AAC\n${t.url}`).concat(...(program ? BL.pokerMusicSpace.quartet.map(t => t.title + " · " + t.by + "\nPublic-domain recording\nMusopen collection, 2012") : [])),
      get jazzTime() {
        // Join silently on the room clock before audio activation. Rest during a failed or pending decode.
        if (!jazz || disposed) return null;
        if (!jazzStarted || muted || !mix.jazz) return concert.phase(jazz.duration);
        return jazzAudible ? jazzStream.playhead(true) : null;
      },
      get quartetScore() { return quartetPlaying ? parts : null; },
      get quartetTime() { return quartetPlaying ? stream.playhead() : null; },
      // Which program the listener hears loudest: "classical" where the High Rollers quartet outweighs the jazz, else "jazz".
      get loudest() { return mix.strings > mix.jazz ? "classical" : "jazz"; },
      get nowPlaying() {
        if (mix.strings > mix.jazz) return quartetPlaying ? BL.pokerMusicSpace.quartet[concert.slot(stream.playhead())] : null;
        if (!jazzAudible || !mix.jazz) return null;
        // Keep the closing credit through the break. Only the pill and its credits
        // page look a second ahead, including the longer break at the loop.
        const time = (jazzStream.playhead() + 1) % jazz.duration;
        return loungeTracks[BL.pokerMusicSpace.jazzSlot(time)];
      } };
  };

  BL.pokerAudio = { create, SONGS, CHORDS, TONES, BASS_TONES, ROOM_TONES, NOISES, BRUSHES };
})();
