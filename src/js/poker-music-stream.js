// Stream short AAC parts directly into the venue's Web Audio mix. All clients
// schedule the same samples against the room clock, including across the loop.
(() => {
  "use strict";
  const BL = window.BL;
  const seconds = () => (BL.net?.serverNow?.() ?? Date.now()) / 1000;
  const phase = duration => seconds() % duration;
  // Exact AAC packet offsets in the staged concert, in credit order.
  const starts = [0, 14777, 40436, 52294, 74395, 91819].map(packet => packet * 1024 / 48000);
  // The stage clock adds a silence after each movement, for the players to rest, look about and change their parts.
  // Stage time is the recording's time with those silences let in; every client reads the same room clock.
  const PAUSE = 10;
  const stageStarts = starts.map((t, i) => t + i * PAUSE);
  const recordingEnd = i => starts[i+1] ?? BL.pokerMusicSpace.recordings.duration;
  const stageDuration = () => BL.pokerMusicSpace.recordings.duration + starts.length * PAUSE;
  // Recorded tuning between pieces (`pokerMusicSpace.tuning`, CREDITS.md). Each take's bow strokes, read from the
  // recording: [from, to, string] in seconds from its start, strings counted from the lowest (0) to the A (2 on a
  // violin, 3 on the cello), a half between two for a fifth across both. The violinist turns the A peg for `twist`.
  const tuning = {
    violin: { strokes: [[0, 1.05, 2], [1.45, 2.6, 1.5], [2.65, 3.7, .5]], twist: .62 },
    cello: { strokes: [[0, .6, 3], [.6, 1.45, 3], [1.5, 3.3, 3], [3.4, 5.15, .5]] }
  };
  // Most breaks are quiet. Otherwise one violinist tunes, the cellist does, or the cellist starts and one violinist
  // joins on the cello's A. Each player turns the page first, so tuning starts `TUNE_AT` seconds into the break.
  const TUNE_AT = 3, JOIN = 1.5;
  // Which break the stage time is in, and who tunes there and when (stage times, -1 for nobody), written in place.
  // The same on every page: hashed from the loop and the movement, the loop read from the room clock.
  const plan = { movement: -1, loop: 0, violin: -1, violinAt: -1, celloAt: -1 };
  function tuningPlan(time) {
    const period = stageDuration(), movement = slot(time), loop = Math.round((seconds() - time) / period);
    if (movement === plan.movement && loop === plan.loop) return plan;
    plan.movement = movement; plan.loop = loop;
    let h = Math.imul(loop ^ 0x9e3779b9, 2654435761) + movement * 40503 >>> 0;
    h = Math.imul(h ^ h >>> 15, 2246822519) >>> 0; h = Math.imul(h ^ h >>> 13, 3266489917) >>> 0;
    const roll = ((h ^ h >>> 16) >>> 0) / 4294967296, pause = stageStarts[movement] + recordingEnd(movement) - starts[movement];
    const violin = roll >= .55 && roll < .77 || roll >= .89, cello = roll >= .77;
    plan.violin = violin ? h & 1 : -1;
    plan.celloAt = cello ? pause + TUNE_AT : -1;
    plan.violinAt = violin ? pause + TUNE_AT + (cello ? JOIN : 0) : -1;
    return plan;
  }
  function slot(time) {
    let i = stageStarts.length - 1;
    while (i && time < stageStarts[i]) i--;
    return i;
  }
  const movementTime = time => time - stageStarts[slot(time)];

  // The clock and the players use the same packet boundary for the final bow; a movement runs on through its pause.
  const movementDuration = index => recordingEnd(index) - starts[index] + PAUSE;
  // The stretch of stage time a stretch of the recording plays in, cut at the movements' ends.
  const toStage = recorded => { let i = starts.length - 1; while (i && recorded < starts[i]) i--; return recorded + i * PAUSE; };

  function create(ctx, bus, program, onFailure, onStart, staged = false) {
    // The quartet's clock runs on stage time, the recording with each movement's pause let in; any other program plays
    // its recording straight through.
    const period = staged ? stageDuration() : program.duration;
    const parts = new Map();
    let origin, lastPlayed = null, checkAt = 0, idleAt = 0, disposed = false, started = false;
    function stop(part) {
      if (part.sources) {
        for (const source of part.sources) { source.stop(); source.disconnect(); }
        part.sources = null;
      }
    }
    function discard(key, part) {
      part.request?.abort();
      stop(part);
      parts.delete(key);
    }
    function clear() {
      for (const [key, part] of parts) discard(key, part);
      origin = undefined;
      lastPlayed = null;
      started = false;
      checkAt = idleAt = 0;
    }
    function dispose() {
      disposed = true;
      clear();
    }
    // Let a visitor circle back to the lift or deck without refetching.
    // No new requests while idle. Re-entry schedules from the live clock.
    function update(active) {
      if (active) {
        if (idleAt) checkAt = 0;
        idleAt = 0;
        sync();
      } else if (parts.size) {
        if (!idleAt) idleAt = ctx.currentTime + (staged ? 10 : 2);
        if (ctx.currentTime >= idleAt) clear();
      }
    }
    async function load(key, part) {
      // The portable edition carries the same independently decodable parts inline.
      part.request = new AbortController();
      try {
        let bytes;
        if (program.parts) {
          const text = program.parts[part.index];
          bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(text).buffer :
            Uint8Array.from(atob(text), ch => ch.charCodeAt(0)).buffer;
        } else {
          const response = await fetch(program.url + part.index + ".aac", { signal: part.request.signal });
          if (!response.ok) throw new Error("Music segment unavailable");
          bytes = await response.arrayBuffer();
        }
        if (parts.get(key) !== part) return;
        part.buffer = await ctx.decodeAudioData(bytes);
        if (parts.get(key) !== part) return;
        part.request = null;
        sync(true);
      } catch {
        if (parts.get(key) === part) onFailure();
      }
    }
    function sync(force = false) {
      if (disposed || idleAt || ctx.state !== "running" || !force && performance.now() < checkAt) return;
      checkAt = performance.now() + 150;
      const now = ctx.currentTime, wall = seconds();
      // A resume or a correction from the room can invalidate queued sources.
      if (origin === undefined || Math.abs(now - wall - origin) > .15) {
        for (const part of parts.values()) stop(part);
        lastPlayed = null;
        origin = now - wall;
      }
      const time = now - origin;
      let cycle = Math.floor(time / period), local = time - cycle * period;
      if (staged) {
        // In a pause the next movement's samples are the ones to fetch.
        const m = slot(local), into = local - stageStarts[m], length = recordingEnd(m) - starts[m];
        local = into < length ? starts[m] + into : recordingEnd(m);
        if (local >= program.duration) { cycle++; local = 0; }
      }
      const index = Math.min(program.count - 1, Math.floor(local / program.segment));
      const first = cycle * program.count + index;
      for (const [key, part] of parts) if (key < first || key > first + 2) {
        // A finished part can still be crossing the output buffer. Remember
        // its index for the players without keeping a fourth decoded buffer.
        if (key === first - 1 && part.sources?.length) lastPlayed = key;
        discard(key, part);
      }
      for (let key = first; key <= first + 2; key++) {
        const i = key % program.count;
        let part = parts.get(key);
        if (!part) {
          part = { index: i, buffer: null, request: null, sources: null };
          parts.set(key, part);
        }
        // Give the current part first use of the network. A late decode starts at
        // the live offset. Already-buffered successors start on the audio clock.
        if (!part.buffer) {
          if (!part.request) load(key, part);
          break;
        }
        if (part.sources) continue;
        part.sources = [];
        const from = i * program.segment, to = Math.min(program.duration, from + program.segment);
        const base = origin + Math.floor(key / program.count) * period;
        // A segment that spans a movement's end plays in two pieces, either side of its pause.
        for (let a = from; a < to;) {
          let b = to;
          if (staged) for (const s of starts) if (s > a && s < b) b = s;
          const start = base + (staged ? toStage(a) : a), duration = b - a, late = Math.max(0, now - start);
          if (late < duration) {
            const source = ctx.createBufferSource();
            part.sources.push(source);
            source.buffer = part.buffer;
            source.connect(bus);
            source.start(Math.max(start, now), program.preroll + (a - from) + late, duration - late);
            if (!started) { started = true; onStart?.(); }
          }
          a = b;
        }
      }
    }
    // Read the same origin that scheduled the AAC. A room correction
    // can arrive between sync calls. Until the next one, use the new
    // room phase rather than returning an obsolete position.
    function playhead(requireSource = false) {
      const wall = seconds();
      if (!started || disposed || ctx.state !== "running") return requireSource ? null : wall % period;
      const clock = ctx.currentTime - origin;
      if (Math.abs(clock - wall) > .15) return requireSource ? null : wall % period;
      const heard = clock - (ctx.outputLatency || 0);
      const time = (heard % period + period) % period;
      if (requireSource && !staged) {
        const key = Math.floor(heard / period) * program.count + Math.floor(time / program.segment);
        if (key !== lastPlayed && !parts.get(key)?.sources?.length) return null;
      }
      return time;
    }
    return { start: () => sync(true), sync, update, playhead, dispose };
  }
  BL.pokerMusicStream = { create, phase, slot, movementTime, movementDuration, stageDuration, PAUSE, tuning, tuningPlan };
})();
