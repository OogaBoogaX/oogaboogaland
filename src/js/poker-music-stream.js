// Stream short AAC parts directly into the venue's Web Audio mix. All clients
// schedule the same samples against the room clock, including across the loop.
(() => {
  "use strict";
  const BL = window.BL;
  const seconds = () => (BL.net?.serverNow?.() ?? Date.now()) / 1000;
  const phase = duration => seconds() % duration;
  // Exact AAC packet offsets in the staged concert, in credit order.
  const starts = [0, 14777, 40436, 52294].map(packet => packet * 1024 / 48000);
  function slot(time) {
    let i = starts.length - 1;
    while (i && time < starts[i]) i--;
    return i;
  }
  const movementTime = time => time - starts[slot(time)];

  // The clock and the players use the same packet boundary for the final bow.
  const movementDuration = index => (starts[index+1] ?? BL.pokerMusicSpace.recordings.duration) - starts[index];

  function create(ctx, bus, program, onFailure, onStart) {
    const parts = new Map();
    let origin, checkAt = 0, disposed = false, started = false;
    function stop(part) {
      if (part.source) {
        part.source.stop();
        part.source.disconnect();
        part.source = null;
      }
    }
    function discard(key, part) {
      part.request?.abort();
      stop(part);
      parts.delete(key);
    }
    function dispose() {
      disposed = true;
      for (const [key, part] of parts) discard(key, part);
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
      if (disposed || ctx.state !== "running" || !force && performance.now() < checkAt) return;
      checkAt = performance.now() + 150;
      const now = ctx.currentTime, wall = seconds();
      // A resume or a correction from the room can invalidate queued sources.
      if (origin === undefined || Math.abs(now - wall - origin) > .15) {
        for (const part of parts.values()) stop(part);
        origin = now - wall;
      }
      const time = now - origin, cycle = Math.floor(time / program.duration);
      const index = Math.min(program.count - 1, Math.floor((time - cycle * program.duration) / program.segment));
      const first = cycle * program.count + index;
      for (const [key, part] of parts) if (key < first || key > first + 2) discard(key, part);
      for (let key = first; key <= first + 2; key++) {
        const i = key % program.count;
        let part = parts.get(key);
        if (!part) {
          part = { index: i, buffer: null, request: null, source: null };
          parts.set(key, part);
        }
        // Give the current part first use of the network. A late decode starts at
        // the live offset. Already-buffered successors start on the audio clock.
        if (!part.buffer) {
          if (!part.request) load(key, part);
          break;
        }
        if (part.source) continue;
        const start = origin + Math.floor(key / program.count) * program.duration + i * program.segment;
        const duration = Math.min(program.segment, program.duration - i * program.segment);
        const late = Math.max(0, now - start);
        if (late >= duration) continue;
        const source = part.source = ctx.createBufferSource();
        source.buffer = part.buffer;
        source.connect(bus);
        source.start(Math.max(start, now), program.preroll + late, duration - late);
        if (!started) { started = true; onStart?.(); }
      }
    }
    // Read the same origin that scheduled the AAC. A room correction
    // can arrive between sync calls. Until the next one, use the new
    // room phase rather than returning an obsolete position.
    function playhead() {
      const wall = seconds();
      if (!started || disposed || ctx.state !== "running") return wall % program.duration;
      const clock = ctx.currentTime - origin;
      if (Math.abs(clock - wall) > .15) return wall % program.duration;
      const heard = clock - (ctx.outputLatency || 0);
      return (heard % program.duration + program.duration) % program.duration;
    }
    return { start: () => sync(true), sync, playhead, dispose };
  }
  BL.pokerMusicStream = { create, phase, slot, movementTime, movementDuration };
})();
