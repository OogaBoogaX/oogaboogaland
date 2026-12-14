// Stream short AAC parts directly into the venue's Web Audio mix. All clients
// schedule the same samples against the room clock, including across the loop.
(() => {
  "use strict";
  const BL = window.BL;
  const seconds = () => (BL.net?.serverNow?.() ?? Date.now()) / 1000;
  const phase = duration => seconds() % duration;
  // Exact AAC packet offsets in the staged concert, in credit order.
  const starts = [0, 14777, 40436, 52294].map(packet => packet * 1024 / 48000);
  // The stage clock adds a silence after each movement, for the players to rest, look about and change their parts.
  // Stage time is the recording's time with those silences let in; every client reads the same room clock.
  const PAUSE = 10;
  const stageStarts = starts.map((t, i) => t + i * PAUSE);
  // One quiet open A from the second violin after the Andante, on the same clock as the bow.
  const tuning = { chair: 1, start: stageStarts[1] - PAUSE + 2.35, twist: .62, duration: 1.05 };
  const recordingEnd = i => starts[i+1] ?? BL.pokerMusicSpace.recordings.duration;
  const stageDuration = () => BL.pokerMusicSpace.recordings.duration + starts.length * PAUSE;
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
  BL.pokerMusicStream = { create, phase, slot, movementTime, movementDuration, stageDuration, PAUSE, tuning };
})();
