// The approved CC0 recordings. Hosted pages fetch same-origin hashed MP3s; the portable page carries the same bytes.
// Voices and room reflections are fixed at creation. Web Audio's one-shot sources alone are replaced on playback, bounded by
// the voice count and disconnected on end. Late loads never replay missed events, and disposal aborts every fetch.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // A sound with more than one take plays them in turn (`VARIANTS`), so a run of chips or bets never repeats one hit.
  const VARIANTS = { chip: ["chip", "chipb"], bet: ["bet", "betb", "betc"] };
  const TABLE = ["riffle", "card", "chip", "chipb", "bet", "betb", "betc", "check", "fold", "turn", "alert", "bank", "expired", "allin", "win", "pot", "wash"];
  const LEVEL = { riffle: .62, interleave: .88, bridge: .5, card: .58, chip: .65, bet: .8, check: .8, fold: .8, turn: .85,
    alert: .8, bank: .85, expired: .8, allin: .9, win: .9, pot: .8, room: 1 };
  // The felt takes the edge off a knock or a landing. Leave more air in the dealer's riffle.
  const CUTOFF = { check: 5400, card: 6200, fold: 7200, chip: 8800, bet: 8400, riffle: 8600 };
  // The chip peaks sit at 29.1 and 23.6 ms. Skip only the first take's extra lead-in.
  const CHIP_LEAD = .0055;
  const LAST_TAP = .041;
  const create = (ctx, destination, ambience = false) => {
    const buffers = Object.create(null), pending = Object.create(null), controllers = new Set(), voices = [];
    let disposed = false, loading = null;
    const next = Object.create(null);
    const nodes = [];
    const keep = node => { nodes.push(node); return node; };
    // Two quiet, damped returns shared by all tables. No feedback, and no clock or room loop in this path.
    let room, wet;
    if (!ambience) {
      room = keep(ctx.createBiquadFilter()); room.type = "lowpass"; room.frequency.value = 3200; room.Q.value = -3;
      wet = keep(ctx.createGain()); wet.connect(destination);
      const tap = (seconds, level) => {
        const delay = keep(ctx.createDelay(.05)), gain = keep(ctx.createGain());
        delay.delayTime.value = seconds; gain.gain.value = level;
        room.connect(delay); delay.connect(gain); gain.connect(wet);
      };
      tap(.019, 1); tap(LAST_TAP, .56);
    }
    for (let i = 0; i < (ambience ? 1 : 10); i++) {
      const gain = keep(ctx.createGain()), pan = keep(ctx.createStereoPanner());
      gain.connect(pan); pan.connect(destination);
      const voice = { gain, pan, source: null, key: "", filter: null, send: null };
      if (!ambience && i !== 8) {
        const filter = voice.filter = keep(ctx.createBiquadFilter()), send = voice.send = keep(ctx.createGain());
        filter.type = "lowpass"; filter.Q.value = -3; filter.connect(gain);
        pan.connect(send); send.connect(room);
      }
      voice.ended = function () {
        if (voice.source === this) { voice.source = null; voice.key = ""; }
        this.disconnect();
      };
      voices.push(voice);
    }
    const release = voice => {
      const source = voice.source;
      if (!source) return;
      voice.gain.gain.cancelScheduledValues(ctx.currentTime);
      voice.source = null; voice.key = ""; source.onended = null;
      try { source.stop(); } catch { /* already ended */ }
      source.disconnect();
    };
    const stop = () => {
      for (const voice of voices) release(voice);
      // Let the delay lines empty silently on a table switch or mute.
      if (wet) {
        const now = ctx.currentTime;
        wet.gain.cancelScheduledValues(now);
        wet.gain.setValueAtTime(0, now); wet.gain.setValueAtTime(1, now + LAST_TAP + .005);
      }
    };
    const decode = async key => {
      const data = BL.pokerFoleyData, value = data.clips[key];
      let bytes;
      if (data.external) {
        const controller = new AbortController(); controllers.add(controller);
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const response = await fetch(value, { signal: controller.signal, credentials: "omit" });
          if (!response.ok) throw new Error("Poker recording unavailable");
          bytes = await response.arrayBuffer();
        } finally { clearTimeout(timer); controllers.delete(controller); }
      } else {
        const raw = atob(value), array = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) array[i] = raw.charCodeAt(i);
        bytes = array.buffer;
      }
      if (disposed) return;
      const buffer = await ctx.decodeAudioData(bytes);
      if (!disposed) buffers[key] = buffer;
    };
    // A failed batch may be retried while its siblings are still fetching or decoding. Share each key's whole
    // operation until it settles; only a failed key is retried, and a completed buffer needs no further work.
    const load = key => {
      if (buffers[key] || disposed) return;
      if (!pending[key]) pending[key] = decode(key).finally(() => { delete pending[key]; });
      return pending[key];
    };
    const prepare = () => {
      if (disposed) return Promise.resolve(false);
      if (!loading) loading = Promise.resolve().then(() => BL.deferred.load("poker-foley")).then(() => {
        if (!disposed) return Promise.all((ambience ? ["room"] : TABLE).map(load));
      }).then(() => !disposed).catch(error => { loading = null; throw error; });
      return loading;
    };
    // Reserve one voice for the clock and another for all-in/win, so neither can be swallowed by a busy pot.
    // A new clock stage stops the preceding tick/knock. No queue: a late card should remain silent.
    // `delay` (s) starts it that much later on the audio clock. Only distance (`level`) colours the sound, so a
    // softer contact (`strength`, as on a check's second rap) still sounds as close as the first.
    // `spare` keeps that many ordinary voices free for others (a chip shuffle's clicks, poker-chip-shuffle.js, take
    // neither the dealer's nor the players' sounds).
    const play = (key, alert = false, pan = 0, delay = 0, level = 1, spare = 0, strength = 1, shuffleRate = 1) => {
      const packet = key === "interleave" || key === "bridge";
      const takes = VARIANTS[key], clip = packet ? "riffle" : takes ? takes[(next[key] = ((next[key] ?? -1) + 1) % takes.length)] : key;
      if (disposed || ctx.state !== "running" || !buffers[clip]) return false;
      // An automatic check can open the next street with the same player on turn, in the very frame the bank
      // expires. Let the bell finish; skip that turn knock instead of replacing it or queuing a stale alert.
      if (alert && key === "turn" && voices[8].key === "expired") return false;
      const important = !ambience && (key === "allin" || key === "win");
      if (alert) release(voices[8]);
      if (important) release(voices[9]);
      const first = alert ? 8 : important ? 9 : 0, end = ambience ? 1 : alert ? 9 : important ? 10 : 8;
      if (spare) { let idle = 0; for (let i = first; i < end; i++) if (!voices[i].source) idle++; if (idle <= spare) return false; }
      for (let i = first; i < end; i++) {
        const voice = voices[i];
        if (voice.source) continue;
        const source = ctx.createBufferSource(), now = ctx.currentTime;
        source.buffer = buffers[clip]; source.loop = ambience;
        if (voice.filter) {
          const near = CUTOFF[packet ? clip : key] || 9600, spread = clip === "riffle" || key === "check" ? .018 : .038;
          source.playbackRate.value = (key === "bridge" ? 1.18 : 1) + (2 * Math.random() - 1) * spread;
          strength *= .93 + .14 * Math.random();
          voice.filter.frequency.setValueAtTime(2100 + (near - 2100) * level, now);
          voice.send.gain.setValueAtTime(.14 * (1 - level), now);
        }
        const gain = voice.gain.gain, volume = LEVEL[key] * level * strength;
        gain.setValueAtTime(packet ? 0 : volume, now);
        voice.pan.pan.setValueAtTime(pan, now);
        source.connect(voice.filter || voice.gain); voice.source = source; voice.key = key;
        source.onended = voice.ended;
        if (packet) {
          // The lighter flutter at the head of the take, then the denser cascade ending
          // in the tap at .77 s. Shorten hurried shuffles from the tap backwards.
          const bridge = key === "bridge", offset = bridge ? .77 - .28 / shuffleRate : .06;
          // Follow the first through last release (.29 to .94 of the riffle).
          const length = bridge ? .814 - offset : .65 * BL.pokerRules.DEAL.RIFFLE / shuffleRate;
          const start = now + delay, end = start + length / source.playbackRate.value;
          gain.linearRampToValueAtTime(volume, start + .003);
          gain.setValueAtTime(volume, end - .008);
          gain.linearRampToValueAtTime(0, end);
          source.start(start, offset, length);
        } else if (key === "chip") source.start(now + delay, clip === "chip" ? CHIP_LEAD : 0, .1);
        else source.start(now + delay);
        return true;
      }
      return false;
    };
    // One continuous, already mixed take. Follow the hands through a change
    // of pace, picking up at the current stroke when approaching a table.
    let slide = null, at = 0, offset = 0, rate = 1, volume = -1, side = 0, pressure = 0;
    const wash = (time, speed, level, pan, strength = 1) => {
      if (slide && slide.key !== "wash") slide = null;
      if (!slide && time < 0) return;
      const now = ctx.currentTime;
      if (slide) {
        offset += (now - at) * rate;
        if (time < 0 || Math.abs(time - offset) > .075) { release(slide); slide = null; }
      }
      if (time < 0) return;
      if (!slide) {
        if (!buffers.wash || time >= buffers.wash.duration - .02) return;
        for (let i = 0; i < 8; i++) if (!voices[i].source) { slide = voices[i]; break; }
        if (!slide) return;
        const source = ctx.createBufferSource();
        source.buffer = buffers.wash;
        source.connect(slide.filter);
        source.onended = slide.ended;
        slide.source = source; slide.key = "wash";
        slide.gain.gain.setValueAtTime(0, now);
        source.start(now, time);
        offset = time; volume = -1;
      }
      at = now;
      if (volume < 0 || rate !== speed) slide.source.playbackRate.value = rate = speed;
      if (volume < 0 || side !== pan) { slide.pan.pan.setTargetAtTime(pan, now, .012); side = pan; }
      if (volume !== level || pressure !== strength) {
        slide.gain.gain.setTargetAtTime(level * strength, now, .006);
        pressure = strength;
      }
      if (volume !== level) {
        slide.filter.frequency.setTargetAtTime(2100 + 13900 * level, now, .012);
        slide.send.gain.setTargetAtTime(.14 * (1 - level), now, .012);
        volume = level;
      }
    };
    return { prepare, play, wash, stop, stopAlerts(keepExpired = false) {
      if (!ambience && (!keepExpired || voices[8].key !== "expired")) release(voices[8]);
    }, dispose() {
      disposed = true;
      for (const controller of controllers) controller.abort();
      controllers.clear(); stop();
      for (const node of nodes) node.disconnect();
      for (const key of Object.keys(buffers)) delete buffers[key];
    } };
  };
  // Where the check recording's knock lands (s from its start), so a rap can be played to meet the hand on the felt.
  const KNOCK_AT = 0.051;
  BL.pokerFoley = { create, KNOCK_AT };
})();
