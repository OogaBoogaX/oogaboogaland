// The island room and solo play use the same outlook floor bounds and tow geometry.
// Angles of bays run clockwise from north. A chair's local front is +Z.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const homes = [];
  const pair = (floor, angle, inner, outer, halfAngle, side, offset) => {
    const radius = outer - 2.35, center = angle * Math.PI / 180;
    for (const along of [offset, offset + 2.35]) {
      const a = center + side * along / radius;
      const x = radius * Math.sin(a), z = -radius * Math.cos(a);
      homes.push({ x, z, ry: Math.atan2(x, z), floor, center, inner, outer, half: halfAngle * Math.PI / 180 });
    }
  };
  // The lower HQ bays narrow at radius 33 where the ramps turn.
  pair(-7, 0, 26, 39, 15, -1, 5);
  for (const side of [-1, 1]) pair(-12.5, side * 139.5, 33, 37.5, 13.5, -side, 3.4);
  for (const side of [-1, 1]) pair(-23.5, side * 128, 16, 24.5, 22, -side, 4.6);

  const create = () => homes.map(({ x, z, ry }, i) => ({ i, x, z, ry, owner: 0, mode: "", grip: 0, length: 0, returnAt: 0 }));
  const take = (s, owner, mode, x, y, z, all) => {
    const d = Math.hypot(x - s.x, z - s.z);
    if (s.owner || Math.abs(y - homes[s.i].floor) > 0.15 || d > 1.55) return false;
    if (mode === "drag") {
      // Present the nearer armrest and keep that side facing the puller through turns.
      // From an end, either side can work if the first turn would block the exit.
      const bearing = Math.atan2(x - s.x, z - s.z) - s.ry;
      const side = Math.sin(bearing);
      s.grip = (Math.abs(side) < 0.1 ? Math.cos(bearing) : side) < 0 ? -Math.PI / 2 : Math.PI / 2;
      s.length = Math.max(1.24, d);
      if (!tow(s, all, x, z)) {
        s.grip = -s.grip;
        if (Math.abs(side) > 0.4 || !tow(s, all, x, z)) {
          s.grip = s.length = 0;
          return false;
        }
      }
    }
    s.returnAt = 0;
    s.owner = owner;
    s.mode = mode;
    return true;
  };
  // Small adjustments stay put. Also clear a chair parked across its neighbour's home.
  const release = (s, now) => {
    s.owner = 0; s.mode = ""; s.grip = s.length = 0;
    const home = homes[s.i];
    s.returnAt = Math.hypot(s.x - home.x, s.z - home.z) > 2 || !apart(s, homes[s.i ^ 1]) ? now + 60000 : 0;
  };
  const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) >= 2.05 &&
    Math.hypot(a.x + 1.1 * Math.sin(a.ry) - b.x, a.z + 1.1 * Math.cos(a.ry) - b.z) >= 1.4 &&
    Math.hypot(a.x - b.x - 1.1 * Math.sin(b.ry), a.z - b.z - 1.1 * Math.cos(b.ry)) >= 1.4;
  const reset = s => {
    const home = homes[s.i];
    s.x = home.x; s.z = home.z; s.ry = home.ry; s.returnAt = 0;
  };
  // If two chairs traded places, return them together once both are free.
  // Never materialise a chair under a player or across an occupied exit.
  const settle = (s, all, now, blocked) => {
    const home = homes[s.i], other = all[s.i ^ 1], both = !apart(home, other);
    if (blocked(home) || both && (!other.returnAt || other.returnAt > now || blocked(homes[other.i]))) {
      s.returnAt = both && other.returnAt > now ? other.returnAt : now + 1000;
      return 0;
    }
    reset(s);
    if (both) reset(other);
    return both ? 2 : 1;
  };
  // Leave enough space for the back corners, the sitter and the 1.1 m stand-up point.
  const clear = (home, x, z, margin) => {
    const r = Math.hypot(x, z);
    return r >= home.inner + margin && r <= home.outer - margin &&
      Math.abs(Math.atan2(x, -z) - home.center) + Math.asin(margin / r) <= home.half;
  };
  const candidate = { x: 0, z: 0, ry: 0 };
  // The tow is horizontal. Jump height affects the hand and chair pose only.
  const tow = (s, all, x, z, out = s) => {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (d > s.length + 1.25 || d < 0.55) return false;
    return fit(s, all, x - dx * s.length / d, z - dz * s.length / d, Math.atan2(dx, dz), out);
  };
  // At a reversal the player occupies the old pivot, so the direction
  // comes from the new facing instead of a vector of length zero.
  const reverse = (s, all, x, z, yaw, out = s) =>
    fit(s, all, x - Math.sin(yaw) * s.length, z - Math.cos(yaw) * s.length, yaw, out);
  const fit = (s, all, nx, nz, yaw, out) => {
    const home = homes[s.i], ry = yaw - s.grip;
    const ex = nx + 1.1 * Math.sin(ry), ez = nz + 1.1 * Math.cos(ry);
    if (!clear(home, nx, nz, 1.17) || !clear(home, ex, ez, 0.54)) return false;
    candidate.x = nx; candidate.z = nz; candidate.ry = ry;
    if (!apart(candidate, all[s.i ^ 1])) return false;
    out.x = nx; out.z = nz; out.ry = Math.atan2(Math.sin(ry), Math.cos(ry));
    return true;
  };
  // A warp can take the player outside the bay without a walking step.
  const departed = (s, x, y, z) => Math.abs(y - homes[s.i].floor) > 5 || Math.hypot(x - s.x, z - s.z) > 5;
  BL.outlookChairs = { homes, create, take, release, tow, reverse, settle, departed };
})();
