// A painted picture is held twice once its texture is up: on the GPU, and in the canvas it was painted on, which Safari
// backs with a graphics surface in two processes, three to four times its bytes in all. On a touch device `rest` puts a
// finished canvas away: a compressed copy is kept, and the canvas itself shrinks to a thumbnail of the picture, so
// whoever holds it still holds it. It is painted whole again for a texture lost with its context, and for a reader.
(() => {
  "use strict";
  const BL = window.BL;
  const THUMB = 32, GAP_MS = 60, QUALITY = 0.94;
  const copies = new WeakMap(), asleep = new WeakSet(), held = new WeakSet(), waking = new WeakMap(), refused = new WeakSet(), queued = new Set();
  let busy = false, coding = null;
  const on = () => typeof createImageBitmap === "function" && !!BL.pokerMarble?.compact() && BL.pictureRest.gpu;
  const shrink = (canvas) => {
    const k = THUMB / Math.max(canvas.width, canvas.height), thumb = document.createElement("canvas");
    thumb.width = Math.max(1, Math.round(canvas.width * k)); thumb.height = Math.max(1, Math.round(canvas.height * k));
    thumb.getContext("2d").drawImage(canvas, 0, 0, thumb.width, thumb.height);
    canvas.width = thumb.width; canvas.height = thumb.height;
    canvas.getContext("2d").drawImage(thumb, 0, 0);
    asleep.add(canvas);
  };
  // One at a time, a breath apart: encoding a sheet takes a phone a few milliseconds.
  const pump = () => {
    if (busy) return;
    const next = queued.values().next();
    if (next.done) return;
    const { canvas, type } = next.value;
    queued.delete(next.value); busy = true; coding = canvas;
    const done = () => window.setTimeout(() => { busy = false; pump(); }, GAP_MS);
    canvas.toBlob((blob) => {
      coding = null;
      if (blob && !held.has(canvas)) { copies.set(canvas, { blob, width: canvas.width, height: canvas.height }); shrink(canvas); }
      done();
    }, type, QUALITY);
  };
  /** Puts a canvas nobody will paint again away. `clear`: some of it is see-through, so its copy is lossless. */
  const rest = (canvas, clear = false) => {
    if (!on() || canvas === coding || asleep.has(canvas) || held.has(canvas) || Math.max(canvas.width, canvas.height) <= THUMB * 4) return;
    if (copies.has(canvas)) { shrink(canvas); return; }
    for (const entry of queued) if (entry.canvas === canvas) return;
    queued.add({ canvas, type: clear ? "image/png" : "image/jpeg" });
    pump();
  };
  const wake = (canvas) => {
    if (!asleep.has(canvas)) return Promise.resolve(canvas);
    let waits = waking.get(canvas);
    if (waits) return waits;
    const copy = copies.get(canvas);
    waits = createImageBitmap(copy.blob).then((bitmap) => {
      canvas.width = copy.width; canvas.height = copy.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      asleep.delete(canvas); refused.delete(canvas); waking.delete(canvas);
      return canvas;
    }).catch(() => {
      // No memory to decode it now: the thumbnail stands in, and the next reader tries again.
      refused.add(canvas); waking.delete(canvas);
      return canvas;
    });
    waking.set(canvas, waits);
    return waits;
  };
  /** For a reader on the CPU: the canvas, whole, and kept so until `free`. */
  const hold = (canvas) => { held.add(canvas); return wake(canvas); };
  const free = (canvas, clear) => { held.delete(canvas); rest(canvas, clear); };
  /** Whether it has been put away before, so it may go again once its texture is up. */
  const known = (canvas) => copies.has(canvas);
  /** Whether its pixels are away; `need` calls them back, and is told to draw the thumbnail once that has failed. */
  const resting = (canvas, need = false) => {
    if (!asleep.has(canvas)) return false;
    if (need && refused.has(canvas)) return false;
    if (need) wake(canvas);
    return true;
  };
  BL.pictureRest = { rest, hold, free, known, resting, gpu: false };
})();
