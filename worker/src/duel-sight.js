// Staging duel authority. Every run describes identical x/z columns of
// solid terrain. Expand the offsets lazily on first contact, not Room boot.
import { grid, runs, masonry, segmentBoxClear } from "./duel-terrain.gen.js";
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

// Like terrain.js supportAt, a point embedded in a column receives the
// top of that run so the caller can reject a cliff instead of tunnelling.
export function rockSupport(x, z, limit) {
  if (!columns) index();
  const gx = Math.floor((x - origin.x) / unit), gz = Math.floor((z - origin.z) / unit);
  if (gx < 0 || gx >= sx || gz < 0 || gz >= sz) return -Infinity;
  const at = columns[gx * sz + gz], length = spans.charCodeAt(at);
  for (let i = length; i > 0; i -= 2) {
    if (origin.y + spans.charCodeAt(at + i - 1) * unit <= limit)
      return origin.y + spans.charCodeAt(at + i) * unit;
  }
  return -Infinity;
}

// Slabs stay in local space, keeping angled door openings clear. A prop
// overlapping a jamb may move out of it. A projectile has no such exception.
export function masonryClear(x, y, z, tx, ty, tz, radius, height, escape) {
  const minX = Math.min(x, tx) - radius - 4, maxX = Math.max(x, tx) + radius + 4;
  const minZ = Math.min(z, tz) - radius - 4, maxZ = Math.max(z, tz) + radius + 4;
  for (let i = 0; i < masonry.length; i++) {
    const m = masonry[i];
    if (m.x < minX || m.x > maxX || m.z < minZ || m.z > maxZ) continue;
    const a = (x - m.x) * m.c - (z - m.z) * m.s, b = (x - m.x) * m.s + (z - m.z) * m.c;
    const da = (tx - x) * m.c - (tz - z) * m.s, db = (tx - x) * m.s + (tz - z) * m.c;
    const s = m.boxes;
    for (let k = 0; k < s.length; k += 6) {
      if (segmentBoxClear(a, y, b, da, ty - y, db, radius, height,
        s[k], s[k+1], s[k+2], s[k+3], s[k+4], s[k+5])) continue;
      if (!escape || segmentBoxClear(a, y, b, 0, 0, 0, radius, height,
        s[k], s[k+1], s[k+2], s[k+3], s[k+4], s[k+5])) return false;
      // Permit only motion away from the nearest face of an overlapping box.
      const left = a - s[k], right = s[k+3] - a, back = b - s[k+2], front = s[k+5] - b;
      const nearest = Math.min(left, right, back, front);
      if (!(nearest === left && da < 0 || nearest === right && da > 0 ||
            nearest === back && db < 0 || nearest === front && db > 0)) return false;
    }
  }
  return true;
}

// Numbered homes bound displacement before calling. Exact cylinder tests
// catch a glancing shoulder, thin floors crossed vertically and lintels
// that a single height sample or centre-line check would miss.
export function sweep(x, y, z, tx, ty, tz, radius, height) {
  if (!masonryClear(x, y, z, tx, ty, tz, radius, height, false)) return false;
  if (!columns) index();
  const left = Math.max(0, Math.floor((Math.min(x, tx) - radius - origin.x) / unit));
  const right = Math.min(sx - 1, Math.floor((Math.max(x, tx) + radius - origin.x) / unit));
  const back = Math.max(0, Math.floor((Math.min(z, tz) - radius - origin.z) / unit));
  const front = Math.min(sz - 1, Math.floor((Math.max(z, tz) + radius - origin.z) / unit));
  const bottom = Math.min(y, ty), top = Math.max(y, ty) + height;
  for (let gx = left; gx <= right; gx++) for (let gz = back; gz <= front; gz++) {
    const at = columns[gx * sz + gz], length = spans.charCodeAt(at);
    for (let i = 1; i <= length; i += 2) {
      const floor = origin.y + spans.charCodeAt(at + i) * unit;
      if (floor >= top) break;
      const ceiling = origin.y + spans.charCodeAt(at + i + 1) * unit;
      if (ceiling <= bottom) continue;
      const u = origin.x + gx * unit, v = origin.z + gz * unit;
      if (!segmentBoxClear(x, y, z, tx - x, ty - y, tz - z, radius, height,
        u, floor, v, u + unit, ceiling, v + unit)) return false;
    }
  }
  return true;
}

// Walk only the crossed ground columns. Intersect each solid vertical
// interval with the shot's height during its stay in that column.
export function rockClear(x, y, z, tx, ty, tz) {
  if (!masonryClear(x, y, z, tx, ty, tz, 1e-6, 2e-6, false)) return false;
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
