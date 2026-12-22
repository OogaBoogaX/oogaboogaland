// Hosted chat throw rules (#730), shared by the Worker, stage and offline fixture. One deadline represents the
// whole queue. Adding a second at the tail leaves the current fade untouched, even for a simultaneous volley.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const GAP = 10000, MUTE = 10000, RECOVERY = 10000, FADE = 1000;
  const thresholds = Object.freeze([0, 3, 5, 10, 20, 50, 100]);
  const eligible = (row) => row && !row.reconnecting && (row.role === "speaker" || row.rank === "host" || row.rank === "cohost");
  const count = (meter, now) => Math.max(0, Math.ceil((meter.drain - now) / FADE));
  const expires = (meter) => meter.mute ? meter.mute + RECOVERY : meter.drain;
  const hit = (meter, threshold, now) => {
    if (meter?.mute && expires(meter) > now) return meter;
    if (!threshold) return null;
    const next = { drain: Math.max(now, meter?.drain || 0) + FADE, mute: 0 };
    return count(next, now) >= threshold ? { drain: 0, mute: now + MUTE } : next;
  };
  BL.chatThrowPolicy = { GAP, MUTE, RECOVERY, FADE, thresholds, eligible, count, expires, hit };
})();
