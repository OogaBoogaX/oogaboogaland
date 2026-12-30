// Run one resumable construction slice per task. Each generator yields inside its real work, rather than merely
// before or after a monolithic builder. Scope and cancellation belong to the requested visit, never the active one.
(() => {
  "use strict";
  const BL = window.BL;
  // A construction slice's budget. It runs while the screen holds black, so throughput matters more than frame
  // pacing; staying under the 50 ms long-task line keeps input and the fade responsive.
  const SLICE_MS = 40;
  // A builder's checkpoints: `yield* pause(slice)` once per row or model piece; in a tight per-face or per-vertex
  // loop, where a call each time costs more than the work, `if (due(slice, 63))` in front of it reads the clock every
  // 64th time. Each builder file binds the two to these only when sliced, so an unsliced build (the terrain worker's,
  // a Node check's) runs without this file. Without a slice neither pauses.
  const due = (slice, mask = 0) => !!slice && (!mask || (++slice.work & mask) === 0) && performance.now() >= slice.until;
  // The deadline restarts on resuming, so waiting for the next task never spends construction budget.
  const pause = function* (slice) {
    if (!due(slice)) return;
    yield;
    slice.until = performance.now() + slice.budget;
  };
  const later = () => {
    // Hidden tabs clamp idle callbacks and timers; there is no visible frame to yield for while the page is hidden.
    const hidden = typeof document !== "undefined" && document.hidden;
    if (!hidden && globalThis.scheduler && typeof scheduler.postTask === "function") return scheduler.postTask(() => {}, { priority: "user-visible" });
    // Safari has no `postTask` either, and its timers come milliseconds late after every slice.
    // A macrotask, never a microtask: a build run in microtasks alone would starve sockets, timers and events until it ends.
    return new Promise(resolve => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => { port1.close(); resolve(); };
      port2.postMessage(0);
    });
  };
  // Account only synchronous construction, including nested prepare/run calls once. Task, network and storage
  // waiting must not count towards the director's `bootCPU`.
  let cpu = 0, measuring = 0;
  const measure = (work) => {
    const start = measuring++ === 0 ? performance.now() : 0;
    try { return work(); }
    finally { if (--measuring === 0) cpu += performance.now() - start; }
  };
  // Building a room leaves several times its own size in dead objects, and Safari's engine lets them pile up: a phone
  // then holds them beside the meshes going to the graphics card, its highest moment, where iOS ends the page. There is
  // no call that collects them, but the engine counts a new ArrayBuffer towards its next collection by its length, while
  // one never written to takes no memory. So between slices this makes a few, and stops once a full collection has run.
  // The quick kind leaves whatever outlived an earlier one, so `old` is let go only after a quick one (`young` gone):
  // its going shows a full one. Buffers kept until then make the engine choose the full kind. Phones on that engine only,
  // and only for a scene that asks (`collectsLoad`): kept buffers raise the engine's own limit too, which cost a small
  // room (Ooga Arcade) more than it saved. Measure the peak in Safari's engine before another scene asks.
  const TIDY_BYTES = 64 << 20, TIDY_HELD = 5, TIDY_GAP = 2500;
  const tidies = typeof GestureEvent !== "undefined" && typeof WeakRef !== "undefined" && typeof matchMedia === "function"
    && matchMedia("(pointer: coarse)").matches;
  const weak = (list) => list.map(o => new WeakRef(o)), markers = () => Array.from({ length: 8 }, () => ({}));
  const gone = (refs) => refs.some(r => !r.deref());
  let old = null, oldRefs = null, young = null, tidied = -Infinity, refused = false;
  const reserve = [];
  // True while a full collection is still wanted. After one it rests `TIDY_GAP` ms, then the next slice asks again.
  const tidy = () => {
    if (!tidies || refused) return false;
    if (!oldRefs) {
      if (performance.now() - tidied < TIDY_GAP) return false;
      old = markers();
      oldRefs = weak(old);
      young = weak(markers());
      return true;
    }
    if (gone(oldRefs)) { untidy(); tidied = performance.now(); return false; }
    if (gone(young)) {
      old = null;
      reserve.length = 0;
      young = weak(markers());
    }
    try {
      const buffer = new ArrayBuffer(TIDY_BYTES);
      if (old && reserve.length < TIDY_HELD) reserve.push(buffer);
    } catch { untidy(); refused = true; return false; }
    return true;
  };
  const untidy = () => { old = oldRefs = young = null; reserve.length = 0; };
  // Before a stage that cannot be sliced: waits for that collection, `ms` at most.
  const settle = async (ms = 80) => {
    if (!tidies) return;
    tidied = -Infinity;
    for (const end = performance.now() + ms; tidy() && performance.now() < end;) await new Promise(resolve => setTimeout(resolve, 4));
  };
  // `collect` for the load of a scene that asks; work done while a room plays leaves collecting to the engine.
  const run = async (steps, scope, signal = null, collect = false) => {
    try {
      for (;;) {
        if (signal && signal.aborted) throw signal.reason || new DOMException("Build cancelled", "AbortError");
        const step = measure(() => BL.models.withScope(scope, () => steps.next()));
        if (step.done) return step.value;
        await later();
        if (collect) tidy();
      }
    } finally {
      if (collect) untidy();
      // Partial terrain is private to the iterator until completion; closing it releases every construction array.
      measure(() => BL.models.withScope(scope, () => steps.return()));
    }
  };
  BL.buildTasks = { SLICE_MS, due, pause, run, settle, measure, get cpu() { return cpu; } };
})();
