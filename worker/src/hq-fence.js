// A numbered socket home has no bedroom door authority. Keep the whole
// underground mainland private even while a zone update is in flight.
// Metres, like terrain.js. The 45 m island plus one metre covers the
// openings. scene-hub.js treats the top metre as the public surface.
// Below the shaft the Disc has its own public floor at -37.5 m.
export const hqPrivate = (x, y, z) => y < -1 && y >= -32 && x * x + z * z <= 46 * 46;
