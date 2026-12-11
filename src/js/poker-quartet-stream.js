// One continuous concert on the room's clock. Safari can consume the VOD playlist
// directly. The MediaSource path uses the very same init segment and AAC fragments.
(() => {
  "use strict";
  const BL = window.BL;
  const phase = duration => ((BL.net?.serverNow?.() ?? Date.now()) / 1000) % duration;
  const BORODIN = 315.232333; // First audible Borodin sample in the remuxed concert.
  const slot = time => time < BORODIN ? 0 : 1;
  const movementTime = time => time < BORODIN ? time : time - BORODIN;

  function create(ctx, bus, program, onFailure) {
    const player = new Audio(), abort = new AbortController();
    const gate = ctx.createGain();
    gate.gain.value = 0;
    gate.connect(bus);
    let source, media, objectUrl, buffer, downloading = false, initialized = false;
    let disposed = false, checkAt = 0, audible = false;
    player.loop = true;
    const mime = 'audio/mp4; codecs="mp4a.40.2"';
    function level(on) {
      if (on !== audible) gate.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, .012);
      audible = on;
    }
    function fail() { if (!disposed) onFailure(); }
    function dispose() {
      if (disposed) return;
      disposed = true;
      abort.abort();
      player.onloadedmetadata = player.onplaying = player.oncanplay = player.onwaiting = player.onerror = null;
      if (buffer) buffer.onupdateend = buffer.onerror = null;
      if (media) media.onsourceopen = null;
      player.pause(); player.removeAttribute("src"); player.load();
      source?.disconnect(); gate.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
    function segmentAt(time) {
      let lo = 0, hi = program.starts.length;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (program.starts[mid] <= time * 1000) lo = mid; else hi = mid;
      }
      return lo;
    }
    function bufferedAt(time) {
      const ranges = buffer.buffered;
      for (let i = 0; i < ranges.length; i++) {
        if (ranges.start(i) <= time && time < ranges.end(i)) return true;
      }
      return false;
    }
    async function append(file) {
      downloading = true;
      try {
        const response = await fetch(program.url + file, { signal: abort.signal });
        if (!response.ok) throw new Error("Quartet fragment unavailable");
        const bytes = await response.arrayBuffer();
        if (disposed) return;
        buffer.appendBuffer(bytes);
      } catch { fail(); }
      finally { downloading = false; }
    }
    function fill(time) {
      if (!buffer || downloading || buffer.updating) return;
      const current = segmentAt(time);
      // Keep the current fragment and the next two ready, including across the loop.
      for (let n = 0; n < 3; n++) {
        const i = (current + n) % program.starts.length;
        if (!bufferedAt(program.starts[i] / 1000 + .04)) {
          append(i + ".m4s"); return;
        }
      }
      // Discard played history in batches. Buffering stays bounded on long visits.
      const ranges = buffer.buffered;
      if (time > 30 && ranges.length && ranges.start(0) < time - 30 && current + 3 < program.starts.length)
        buffer.remove(0, time - 18);
      else if (time < 15 && ranges.length && ranges.end(ranges.length - 1) > time + 30)
        buffer.remove(time + 24, program.duration);
    }
    function sync(force = false) {
      if (disposed || !force && performance.now() < checkAt) return;
      checkAt = performance.now() + 200;
      const time = phase(program.duration);
      if (media && initialized) fill(time);
      if (player.readyState < 1 || player.seeking) { level(false); return; }
      if (Math.abs(player.currentTime - time) > .25) {
        level(false);
        // Native HLS seeks by itself. For MSE only seek after the target is available.
        if (!media || bufferedAt(time)) player.currentTime = time;
      } else level(player.readyState >= 3 && !player.paused);
    }
    function start() {
      try {
        source = ctx.createMediaElementSource(player);
        source.connect(gate);
        player.onplaying = player.oncanplay = () => sync(true);
        player.onwaiting = () => level(false);
        player.onerror = fail;
        if (window.MediaSource?.isTypeSupported(mime)) {
          media = new MediaSource();
          media.onsourceopen = () => {
            if (disposed || buffer) return;
            try {
              buffer = media.addSourceBuffer(mime);
              media.duration = program.duration;
              buffer.onerror = fail;
              buffer.onupdateend = () => { initialized = true; sync(true); };
              append("init.mp4");
            } catch { fail(); }
          };
          objectUrl = URL.createObjectURL(media);
          player.src = objectUrl;
        } else if (player.canPlayType("application/vnd.apple.mpegurl")) {
          player.src = program.url + "concert.m3u8";
          player.onloadedmetadata = () => { if (!disposed) player.currentTime = phase(program.duration); };
        } else { fail(); return; }
        player.play().catch(fail);
      } catch { fail(); }
    }
    return {start, sync, dispose};
  }
  BL.pokerQuartetStream = { create, phase, slot, movementTime };
})();
