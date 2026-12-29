// The Worker side of scene-hub.js physicsGround and physicsClear. Positions
// are in island metres. The shared fixed-step solver never needs a mesh.
import { masonry, grid, exits } from "./duel-terrain.gen.js";
import { hqPrivate, nearHqShell } from "./hq-fence.js";
import { rockSupport, masonryClear, sweep } from "./duel-sight.js";
import { scenerySupport } from "./scenery-support.js";

const fits = (x, y, z) => Number.isFinite(y) && !hqPrivate(x, y, z) && sweep(x, y, z, x, y + .01, z, .3, 1.55);

// HQ checks doors and seating, not surface travel. Only accept a public
// return next to an actual exit on this floor, with a full body's clearance.
function opening({ x, y, z, yaw, zone }) {
  const lower = zone === "hq-basement";
  if (!lower && y >= -1 && y <= 3) {
    for (const m of masonry) if (m.id === "c5" || m.id === "c730") {
      const dx = x - m.x, dz = z - m.z, out = dx * m.s + dz * m.c;
      if (out < -5 || out > 2 || Math.abs(dx * m.c - dz * m.s) > 1.75) continue;
      if (fits(x, y, z)) return { x, y, z, yaw };
      // A cylinder centred on a slope can clip the uphill edge. Raise
      // it by at most one normal step and check the entire body again.
      const feet = ground(x, z, y) + .12;
      if (feet > y && feet <= y + .3 && fits(x, feet, z)) return { x, y: feet, z, yaw };
    }
  }
  if (y >= -1 || !nearHqShell(x, y, z)) return null;
  const clear = fits(x, y, z), angle = Math.atan2(x, -z);
  if (clear) for (const [start, end, floor] of exits.bays)
    if (lower === (floor <= -18) && angle >= start && angle <= end && y >= floor - 1 && y <= floor + 4.25)
      return { x, y, z, yaw };
  for (const [s, c, sill, half, height, basement, inner] of exits.windows) {
    if (basement !== lower || y < sill - 1 || y > sill + height + 1) continue;
    const along = x * s - z * c, side = Math.abs(x * c + z * s);
    if (along < inner - .01 || side > half + 1) continue;
    if (clear) return { x, y, z, yaw };
    // A carved passage can extend several metres past the glass before
    // leaving the private shell. Never store the position inside it.
    if (side >= half || y < sill || y >= sill + height) continue;
    for (let d = .25; along + d <= 46; d += .25) {
      const a = x + d * s, b = z - d * c;
      if (fits(a, y, b)) return { x: a, y, z: b, yaw };
    }
  }
  return null;
}

// Only freely navigable surface landmarks from scene-hub.js navigate().
// No seat, private door, user-supplied position or remembered browser spot.
const approaches = new Map([["lab", "c11"], ["mirror", "c1"], ["factory", "c2"], ["arcade", "c3"], ["bca", "c10"]]);
export function arrival(name, previous) {
  let x, z, yaw;
  if (name === "pile") { x = 0; z = 5; yaw = Math.PI; }
  else if (name === "gate") { x = grid.gate.x; z = grid.gate.z + .75; yaw = Math.PI; }
  else if (Object.hasOwn(grid.returns, name)) ({ x, z, yaw } = grid.returns[name]);
  else if ((name === "leave-hq" || name === "hq-exit") && previous) {
    if (name === "hq-exit") {
      const exit = opening(previous);
      if (exit) return exit;
    }
    let distance = Infinity;
    for (const m of masonry) if (m.id === "c5" || m.id === "c730") {
      const d = Math.hypot(previous.x - m.x, previous.z - m.z);
      if (d >= distance) continue;
      distance = d;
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

  // The centre of a Leave row can straddle stair treads. Search the hub's
  // short navigation rows in the same order. Only the server selects a site.
  const row = name === "leave-hq" || name === "hq-exit" ? yaw : yaw + Math.PI;
  const s = Math.sin(row), c = Math.cos(row);
  for (const depth of grid.depths) {
    for (const side of grid.sides) {
      const a = x + c * side + s * depth, b = z - s * side + c * depth;
      const y = ground(a, b, name === "hq-exit" ? 0 : Infinity);
      if (name === "hq-exit" ? y >= -1 && fits(a, y, b) : Number.isFinite(y) && sweep(a, y, b, a, y, b, .3, 1.55)) return { x: a, y, z: b, yaw };
    }
    if (!name.startsWith("leave-") && name !== "hq-exit") break;
  }
  return null;
}

export function ground(x, z, y = Infinity, playerRadius = 0) {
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
  // Only outside movement asks for a player's footprint. Keep loose pieces
  // and landmark arrivals on their own ground queries.
  return playerRadius && floor < y - .005 ? scenerySupport(x, z, y, playerRadius, floor) : floor;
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
