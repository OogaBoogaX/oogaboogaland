// Staging duel authority. Every run describes identical x/z columns of
// solid terrain. Expand the offsets lazily on first contact, not Room boot.
import { grid, runs } from "./duel-terrain.gen.js";
const { sx, sz, unit, origin } = grid;
let spans, columns;
function index() {
  spans = atob(runs);
  columns = new Uint32Array(sx * sz);
  let cell = 0;
  for (let i = 0; i < spans.length;) {
    const end = cell + spans.charCodeAt(i);
    columns.fill(i + 1, cell, end);
    cell = end;
    i += 2 + spans.charCodeAt(i + 1);
  }
  if (cell !== columns.length) throw new Error("Invalid duel terrain");
}

// Walk only the crossed ground columns. Intersect each solid vertical
// interval with the shot's height during its stay in that column.
export function rockClear(x, y, z, tx, ty, tz) {
  if (!columns) index();
  const dx = (tx - x) / unit, dy = (ty - y) / unit, dz = (tz - z) / unit;
  x = (x - origin.x) / unit;
  y = (y - origin.y) / unit;
  z = (z - origin.z) / unit;
  let t = 0, end = 1;
  for (let axis = 0; axis < 2; axis++) {
    const start = axis ? z : x, speed = axis ? dz : dx, size = axis ? sz : sx;
    if (!speed) {
      if (start < 0 || start >= size) return true;
    } else {
      const a = -start / speed, b = (size - start) / speed;
      t = Math.max(t, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
    }
  }
  if (t >= end) return true;
  let gx = Math.min(sx - 1, Math.max(0, Math.floor(x + dx * t)));
  let gz = Math.min(sz - 1, Math.max(0, Math.floor(z + dz * t)));
  for (let step = 0; step <= sx + sz; step++) {
    const a = dx ? (gx + (dx > 0 ? 1 : 0) - x) / dx : Infinity;
    const b = dz ? (gz + (dz > 0 ? 1 : 0) - z) / dz : Infinity;
    const next = Math.min(a, b, end);
    if (next > t + 1e-10) {
      const low = y + dy * (dy > 0 ? t : next), high = y + dy * (dy > 0 ? next : t);
      const at = columns[gx * sz + gz], length = spans.charCodeAt(at);
      for (let i = 1; i <= length; i += 2) {
        if (high >= spans.charCodeAt(at + i) && low < spans.charCodeAt(at + i + 1)) return false;
      }
    }
    if (next >= end) return true;
    if (a <= b) gx += Math.sign(dx);
    if (b <= a) gz += Math.sign(dz);
    t = next;
  }
  return false;
}
