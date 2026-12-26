// Staging duel authority. Every run describes identical x/z columns of
// solid terrain. Expand the offsets of one row of columns on first contact
// with it, not Room boot, so no single call pays for the whole island.
import { grid, runs, masonry, segmentBoxClear, planes, pieces, rows } from "./duel-terrain.gen.js";
const { sx, sz, unit, origin } = grid;
let spans, columns, refs, bank, fragments;
function decode(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data).buffer;
  const raw = atob(data), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}
function unpack() {
  spans = atob(runs);
  // The Worker runtime and the bake both use little-endian typed arrays.
  refs = new Uint16Array(decode(pieces));
  bank = new Float32Array(decode(planes));
  fragments = new Uint32Array(sx * sz);
  columns = new Uint32Array(sx * sz);
}
function index(gx) {
  if (!columns) unpack();
  let cell = gx * sz;
  if (columns[cell]) return;
  const end = cell + sz;
  for (let i = rows[gx * 2 + 1]; i < rows[gx * 2 + 3];) {
    fragments[cell + refs[i]] = i + 1;
    const count = refs[i + 1];
    i += 2;
    for (let j = 0; j < count; j++) i += refs[i] + 1;
  }
  for (let i = rows[gx * 2]; cell < end;) {
    const next = cell + spans.charCodeAt(i);
    columns.fill(i + 1, cell, next);
    cell = next;
    i += 2 + spans.charCodeAt(i + 1);
  }
  if (cell !== end) throw new Error("Invalid duel terrain");
}

// Clip the segment against every half-space. Expanding each plane by the
// cylinder's support is conservative at the corners of a window fragment.
function piecesClear(start, x, y, z, dx, dy, dz, radius, height, from, to) {
  const count = refs[start++];
  for (let j = 0; j < count; j++) {
    const end = start + refs[start] + 1;
    let lo = from, hi = to;
    for (let i = start + 1; i < end; i++) {
      const k = refs[i] * 4, nx = bank[k], ny = bank[k+1], nz = bank[k+2];
      const d = bank[k+3] - nx*x - ny*y - nz*z + (radius ? radius * Math.hypot(nx, nz) : 0) - Math.min(0, ny * height);
      const speed = nx*dx + ny*dy + nz*dz;
      if (Math.abs(speed) < 1e-10) {
        if (d < -2e-6 || height && d <= 2e-6) { hi = lo; break; }
      } else if (speed > 0) hi = Math.min(hi, d / speed);
      else lo = Math.max(lo, d / speed);
      if (hi <= lo + 1e-9) break;
    }
    if (hi > lo + 1e-9) return false;
    start = end;
  }
  return true;
}

function fragmentSupport(start, x, z, limit, floor) {
  const count = refs[start++];
  for (let j = 0; j < count; j++) {
    const end = start + refs[start] + 1;
    let bottom = -Infinity, top = Infinity;
    for (let i = start + 1; i < end; i++) {
      const k = refs[i] * 4, ny = bank[k+1], d = bank[k+3] - bank[k]*x - bank[k+2]*z;
      if (Math.abs(ny) < 1e-10) {
        if (d < -2e-6) { top = -Infinity; break; }
      } else if (ny > 0) top = Math.min(top, d / ny);
      else bottom = Math.max(bottom, d / ny);
    }
    if (bottom <= limit && top >= bottom && top > floor) floor = top;
    start = end;
  }
  return floor;
}

// Like terrain.js supportAt, a point embedded in a column receives the
// top of that run so the caller can reject a cliff instead of tunnelling.
export function rockSupport(x, z, limit) {
  const gx = Math.floor((x - origin.x) / unit), gz = Math.floor((z - origin.z) / unit);
  if (gx < 0 || gx >= sx || gz < 0 || gz >= sz) return -Infinity;
  index(gx);
  const column = gx * sz + gz, at = columns[column], length = spans.charCodeAt(at);
  let floor = -Infinity;
  for (let i = length; i > 0; i -= 2) {
    if (origin.y + spans.charCodeAt(at + i - 1) * unit <= limit) {
      floor = origin.y + spans.charCodeAt(at + i) * unit;
      break;
    }
  }
  return fragments[column] ? fragmentSupport(fragments[column], x, z, limit, floor) : floor;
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
  const left = Math.max(0, Math.floor((Math.min(x, tx) - radius - origin.x) / unit));
  const right = Math.min(sx - 1, Math.floor((Math.max(x, tx) + radius - origin.x) / unit));
  const back = Math.max(0, Math.floor((Math.min(z, tz) - radius - origin.z) / unit));
  const front = Math.min(sz - 1, Math.floor((Math.max(z, tz) + radius - origin.z) / unit));
  const bottom = Math.min(y, ty), top = Math.max(y, ty) + height;
  for (let gx = left; gx <= right; gx++) index(gx);
  for (let gx = left; gx <= right; gx++) for (let gz = back; gz <= front; gz++) {
    const part = fragments[gx * sz + gz];
    if (part && !piecesClear(part, x, y, z, tx - x, ty - y, tz - z, radius, height, 0, 1)) return false;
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
      index(gx);
      const part = fragments[gx * sz + gz];
      if (part && !piecesClear(part, origin.x + x * unit, origin.y + y * unit, origin.z + z * unit,
          dx * unit, dy * unit, dz * unit, 0, 0, t, next)) return false;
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
