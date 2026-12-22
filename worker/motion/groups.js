// Which motion node runs each movement owner (#1486). One node each, unless MOTION_GROUPS says how many groups
// of owners share one. A node is awake, and billed, for as long as its players move, and it sends each
// neighbour up to twenty packets a second however few poses they carry. Sharing cuts both.
// A group is three socket homes' own owners and the overflow owner those homes fill between them
// (partition-policy.js, #1485), so both of a home's owners share a node. Another grouping would cost more, never fail.
// With HOME_SEATS=64, set as on the movement Worker, a home holds twice as many and has three owners to itself: a group is one home.
const HOMES = 32, SHARE = 3, OVERFLOW = Math.ceil(HOMES / SHARE);
// Every pose a node takes in is ranked for each of its own players, on one thread.
export const MAX_GROUPS = 4;

function group(owner, wide) {
  if (wide) return (owner - 1) % (HOMES / 2) + 1;
  if (owner <= HOMES) return Math.ceil(owner / SHARE);
  const spare = owner - HOMES;
  return spare <= OVERFLOW ? spare : OVERFLOW + Math.ceil((spare - OVERFLOW) / (SHARE + 1));
}

export function nodeOf(env, owner) {
  const groups = Number(env.MOTION_GROUPS);
  return Number.isInteger(groups) && groups >= 1 && groups <= MAX_GROUPS ? Math.ceil(group(owner, env.HOME_SEATS === "64") / groups) : owner;
}
