// The fixed mainland props under a player's feet. Use the same circular
// footprint and upward triangle contacts as the hub, including leaf edges.
// These surfaces never turn into walls, ceilings or projectile cover.
import "../../src/js/math.js";
import "../../src/js/solid-props.js";
import { meshes, placements, platform } from "./scenery-catalog.gen.js";

const { triangleTop } = globalThis.BL.solidProps;
const triangle = new Float64Array(9);
const decoded = new Array(meshes.length);
const ROUNDING = .001;

function decode(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data).buffer;
  return Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer;
}

// Only unpack a model on first approach. Each placement keeps its transformed
// vertices, while all copies of the same model share the triangle indices.
function place(p) {
  const [points, faces] = meshes[p.id];
  const mesh = decoded[p.id] ??= {
    vertices: new Float32Array(decode(points)), indices: new Uint16Array(decode(faces))
  };
  const v = mesh.vertices, world = new Float32Array(v.length);
  const [xx, xz, yy, zx, zz, x, y, z] = p.transform;
  for (let i = 0; i < v.length; i += 3) {
    world[i] = x + xx * v[i] + zx * v[i+2];
    world[i+1] = y + yy * v[i+1];
    world[i+2] = z + xz * v[i] + zz * v[i+2];
  }
  p.vertices = world;
  p.indices = mesh.indices;
}

export function scenerySupport(x, z, y, radius, floor) {
  const reach = radius + ROUNDING, limit = y + ROUNDING;
  if (platform.height <= limit && platform.height > floor &&
      Math.hypot(x, z) < platform.radius + (y <= platform.height + ROUNDING ? reach : radius)) floor = platform.height;
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i], b = p.box;
    if (b[0] > x + reach || b[3] < x - reach || b[2] > z + reach || b[5] < z - reach ||
        b[1] > limit || b[4] <= floor) continue;
    if (!p.vertices) place(p);
    const v = p.vertices, t = p.indices;
    for (let j = 0; j < t.length; j += 3) {
      const a = t[j] * 3, b = t[j+1] * 3, c = t[j+2] * 3;
      const high = Math.max(v[a+1], v[b+1], v[c+1]);
      if (high <= floor || Math.min(v[a+1], v[b+1], v[c+1]) > limit ||
          Math.max(v[a], v[b], v[c]) < x - reach || Math.min(v[a], v[b], v[c]) > x + reach ||
          Math.max(v[a+2], v[b+2], v[c+2]) < z - reach || Math.min(v[a+2], v[b+2], v[c+2]) > z + reach) continue;
      for (let k = 0; k < 3; k++) {
        triangle[k] = v[a+k]; triangle[3+k] = v[b+k]; triangle[6+k] = v[c+k];
      }
      // Use the actual footprint for a fall. Expanding it can catch a
      // different ledge on the way down.
      const top = triangleTop(triangle, x, z, radius, 1);
      if (top <= limit) {
        if (top > floor) floor = top;
        if (floor >= y - ROUNDING) return floor;
        if (high < y - ROUNDING || triangleTop(triangle, x, z, reach, 1) < y - ROUNDING) continue;
      } else if (triangleTop(triangle, x, z, radius - ROUNDING, 1) > limit) continue;
      // Each pose coordinate rounds to millimetres. At a steep tip the
      // inner and outer discs can straddle the reported height. Only
      // accept contact if the face reaches down to the player's feet.
      if (-triangleTop(triangle, x, z, reach, -1) <= limit) return y;
    }
  }
  return floor;
}
