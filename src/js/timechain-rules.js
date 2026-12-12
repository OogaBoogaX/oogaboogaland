// Shared by the Sphere and the room. Only bounded numeric model settings cross the wire.
// The camera, answers, names and any wallet data have no place in a classroom frame.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const counts = [4, 4, 4, 64, 2, 4, 4], durations = [3, 3, 4, 1.2, 5, 4, 5];
  const rates = [1, 2, 0.5];
  // Fifteen six-second scenes. Tour position is a separate clock from manual playback.
  const tour = [[6, 0], [0, 0], [0, 1], [0, 3], [1, 3], [5, 0], [5, 1], [2, 3],
    [5, 3], [3, 0], [3, 12], [6, 1], [6, 2], [6, 3], [4, 1]];
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const valid = a => Array.isArray(a) && a.length === 11 && int(a[0], 0, 6) && int(a[1], 0, counts[a[0]] - 1)
    && int(a[2], 0, 999) && int(a[3], 0, 2) && int(a[4], 0, 1) && int(a[5], -1, tour.length - 1)
    && int(a[6], -10000, 10000) && int(a[7], -10000, 10000) && int(a[8], -1, 15)
    && int(a[9], 0, 3) && int(a[10], 0, 2)
    && (a[8] === -1 || a[0] === 3 && !a[4] && a[1] === Math.max(0, a[8] - 1))
    && (!a[9] || a[0] === 0 && !a[4])
    && (!a[10] || a[0] === 6 && a[1] === a[10] + 1 && !a[4]);
  // Recover the present beat from one dated snapshot, including late joins and tab suspension.
  const seek = (a, elapsed) => {
    const d = a[0], guided = a[5] >= 0;
    const progress = a[2] / 1000 + (a[4] ? Math.max(0, elapsed) * rates[a[3]] / (guided ? 6000 : 1000 * durations[d]) : 0);
    const whole = Math.floor(progress);
    if (guided) {
      a[5] = (a[5] + whole) % tour.length;
      a[0] = tour[a[5]][0]; a[1] = tour[a[5]][1];
    } else a[1] = (a[1] + whole) % counts[d];
    a[2] = Math.floor((progress - whole) * 1000);
    return a;
  };
  BL.timechainRules = { valid, counts, durations, rates, tour, seek };
})();
