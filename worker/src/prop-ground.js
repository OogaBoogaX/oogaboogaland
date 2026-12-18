// The Worker side of scene-hub.js physicsGround and physicsClear. Positions
// are in island metres. The shared fixed-step solver never needs a mesh.
import { masonry, grid } from "./duel-terrain.gen.js";
import { rockSupport, masonryClear } from "./duel-sight.js";

export function ground(x, z, y = Infinity) {
  const limit = y + .3;
  let floor = rockSupport(x, z, limit);
  // The hub probes a five-centimetre disc for support on solid props.
  for (let i = 0; i < masonry.length; i++) {
    const m = masonry[i], dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const a = dx * m.c - dz * m.s, b = dx * m.s + dz * m.c, s = m.boxes;
    for (let k = 0; k < s.length; k += 6) {
      const top = s[k+4];
      if (top <= floor || top > limit) continue;
      const u = Math.max(0, s[k] - a, a - s[k+3]), v = Math.max(0, s[k+2] - b, b - s[k+5]);
      if (u * u + v * v <= .05 * .05) floor = top;
    }
  }
  return floor;
}

export function clear(x, feet, z, toX, toY, toZ, radius, height) {
  // At 30 m/s a 1/120 s substep travels at most one cell. Keep longer
  // reconciliation steps bounded, and check every intermediate step too.
  const dx = toX - x, dz = toZ - z;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / grid.unit));
  if (steps > grid.sx + grid.sz) return false;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, y = feet + (toY - feet) * t;
    if (rockSupport(x + dx * t, z + dz * t, y + height) > y + .4) return false;
  }
  return masonryClear(x, feet, z, toX, toY, toZ, radius, height, feet === toY);
}
