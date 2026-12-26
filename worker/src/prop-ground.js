// The Worker side of scene-hub.js physicsGround and physicsClear. Positions
// are in island metres. The shared fixed-step solver never needs a mesh.
import { masonry, grid } from "./duel-terrain.gen.js";
import { rockSupport, masonryClear, sweep } from "./duel-sight.js";

// Only freely navigable surface landmarks from scene-hub.js navigate().
// No seat, private door, user-supplied position or remembered browser spot.
const approaches = new Map([["lab", "c11"], ["mirror", "c1"], ["factory", "c2"], ["arcade", "c3"], ["bca", "c10"]]);
export function arrival(name, previous) {
  let x, z, yaw;
  if (name === "pile") { x = 0; z = 5; yaw = Math.PI; }
  else if (name === "gate") { x = grid.gate.x; z = grid.gate.z + .75; yaw = Math.PI; }
  else if (Object.hasOwn(grid.returns, name)) ({ x, z, yaw } = grid.returns[name]);
  else if ((name === "leave-hq" || name === "hq-exit") && previous) {
    // Only the server's last accepted position selects the nearer mouth.
    // A walker crosses the portal plane at .5 m. The Leave command
    // separately checks the landing several metres beyond that plane.
    let distance = Infinity;
    for (const m of masonry) if (m.id === "c5" || m.id === "c730") {
      const d = Math.hypot(previous.x - m.x, previous.z - m.z);
      if (d >= distance) continue;
      distance = d;
      // The surface takes over at the top metre of the 4 m wide ramp,
      // before the portal. A walker can stop or reverse on that stretch.
      // Only keep a public pose beside this doorway, never an interior one.
      if (name === "hq-exit" && previous.y >= -1 && previous.y <= 1 && d <= 6) {
        const dx = previous.x - m.x, dz = previous.z - m.z;
        if (Math.abs(dx * m.c - dz * m.s) <= 2.5)
          return { x: previous.x, y: previous.y, z: previous.z, yaw: previous.yaw };
      }
      const step = name === "hq-exit" ? .5 : grid.leaveStep;
      x = m.x + m.s * step; z = m.z + m.c * step;
      yaw = Math.atan2(m.s, m.c);
    }
  } else {
    const id = approaches.get(name);
    if (!id) return null;
    const m = masonry.find(m => m.id === id);
    x = m.x + m.s * 8; z = m.z + m.c * 8;
    yaw = Math.atan2(-m.s, -m.c);
  }
  if (name === "hq-exit") return { x, y: ground(x, z, 0), z, yaw };
  // The centre of a Leave row can straddle stair treads. Search the hub's
  // short navigation rows in the same order. Only the server selects a site.
  const row = name === "leave-hq" ? yaw : yaw + Math.PI;
  const s = Math.sin(row), c = Math.cos(row);
  for (const depth of grid.depths) {
    for (const side of grid.sides) {
      const a = x + c * side + s * depth, b = z - s * side + c * depth;
      const y = ground(a, b);
      if (Number.isFinite(y) && sweep(a, y, b, a, y, b, .3, 1.55)) return { x: a, y, z: b, yaw };
    }
    if (!name.startsWith("leave-")) break;
  }
  return null;
}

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
