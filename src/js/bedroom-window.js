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
  const depth = 45 / Math.SQRT2, radius = depth * 1.5, center = radius - depth;
  // Public homes and solo pets stop at the same shell. Allow a body
  // radius around the underside, and cover the central shaft to its foot.
  const fence = (radius + .3) ** 2;
  const hqPrivate = (x, y, z) => {
    if (!(y < -1 && y >= -32)) return false;
    const r2 = x * x + z * z;
    return r2 <= 4.5 * 4.5 || r2 + (y - center) ** 2 <= fence;
  };
  const nearHqShell = (x, y, z) => x * x + z * z + (y - center) ** 2 <= (radius + 3) ** 2;
  // Ask HQ for its doors on the public side of the rock, before the
  // closed default pane can stop an arrival. Keep a wider band on exit
  // so hovering at the edge cannot alternate between connections.
  const passage = (windows, x, y, z, zone) => {
    if (!(y < -1 && y >= -24)) return null;
    const inside = zone === "hq" || zone === "hq-basement";
    const reach = radius + (inside ? 1.75 : 1.25);
    if (x * x + z * z + (y - center) ** 2 > reach * reach) return null;
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (y < w.sill - .5 || y > w.sill + w.height + .5) continue;
      const s = Math.sin(w.angle), c = Math.cos(w.angle);
      if ((x - w.x) * s - (z - w.z) * c < -.3 || Math.abs(x * c + z * s) > w.width / 2 + .5) continue;
      return w.basement ? "hq-basement" : "hq";
    }
    return null;
  };
  BL.bedroomWindow = { outside, crosses, passage, hqPrivate, nearHqShell };
})();
