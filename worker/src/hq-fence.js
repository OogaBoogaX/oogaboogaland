// A numbered socket home has no bedroom door authority. Keep the whole
// underground mainland private even while a zone update is in flight.
// Match terrain.js's spherical underside, with one player radius of
// clearance, and cover the central shaft down to its bottom. Leave the
// surface, the open air under the rim and the Disc below the shaft public.
const DEPTH = 45 / Math.SQRT2, RADIUS = DEPTH * 1.5, CENTER = RADIUS - DEPTH;
const REACH = (RADIUS + .3) ** 2;
// A flying departure must still be within one short step of the shell.
export const nearHqShell = (x, y, z) => x * x + z * z + (y - CENTER) ** 2 <= (RADIUS + 3) ** 2;
export function hqPrivate(x, y, z) {
  // A surface spawn has no height until its first pose.
  if (!(y < -1 && y >= -32)) return false;
  const r2 = x * x + z * z;
  return r2 <= 4.5 * 4.5 || r2 + (y - CENTER) ** 2 <= REACH;
}
