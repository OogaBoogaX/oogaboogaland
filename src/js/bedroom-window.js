// The glass is inset 20 cm from the back of the room. Match the island's
// crossing decision in the pet pilot before it hands the camera to the pet.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const opening = (x, y) => Math.abs(x) < 1.75 && y >= 1 && y < 3;
  const outside = (s, c, back, floor, p) =>
    p.x * s - p.z * c > back && opening(p.x * c + p.z * s, p.y - floor);
  const crosses = (s, c, back, floor, from, to) => {
    const start = from.x * s - from.z * c, end = to.x * s - to.z * c;
    if (start <= back || end > back || Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) > 3) return false;
    const t = (start - back) / (start - end);
    return opening((from.x * c + from.z * s) * (1 - t) + (to.x * c + to.z * s) * t,
      from.y + (to.y - from.y) * t - floor);
  };
  BL.bedroomWindow = { outside, crosses };
})();
