// Staging placement policy (#1485). Only the directory chooses an owner. Seats include held players,
// returning travellers and pending arrivals. These trial thresholds are for offline comparison until calibrated.
// Socket homes are permanent for the connection. Movement owners may split
// independently up to the transport's two-hop limit of 8 × 8.
export const SEATS = 32, HOMES = 32, OWNERS = 64;
export const SOFT = 28;
const MAX_AGE = 5000, SUSTAIN = 10000, COOL = 30000, MERGE = 180000;
const VALID = ["cpu", "tickLate", "incoming", "outgoing", "backlog", "snapshotAge"];

// The Inspector adapter supplies resource usage divided by that resource's measured budget.
// A missing resource cannot prove spare capacity. Never promote an isolated sample to an overload decision.
export function pressure(previous, sample, now, occupancyOnly = false) {
  const at = sample?.at;
  if (!Number.isSafeInteger(at) || at > now || now - at > MAX_AGE || previous && at <= previous.at ||
      !Number.isInteger(sample.seats) || sample.seats < 0 || sample.seats > SEATS) return null;
  let peak = sample.seats / SEATS;
  if (!occupancyOnly) for (const key of VALID) {
    const value = sample[key];
    // Known congestion can still divert traffic during a CPU reporting gap.
    // A partial sample can never establish spare capacity or a quiet interval.
    if (key === "cpu" && sample.partial === true && value === null) {
      peak = Math.max(.7, peak);
      continue;
    }
    if (!Number.isFinite(value) || value < 0) return null;
    peak = Math.max(peak, value);
  }
  const since = (key, active) => !active ? null :
    previous && at - previous.at <= MAX_AGE ? previous[key] ?? at : at;
  return { at, peak, occupancyOnly, prepare: since("prepare", peak >= .7), split: since("split", peak >= .8),
    divert: since("divert", peak >= .9), quiet: since("quiet", !occupancyOnly && peak < .25) };
}

// Advice only. The directory still has to reserve seats and commit each move. Merging requires two quiet neighbours.
export function advice(load, neighbour, now, lastChange) {
  if (!load || now < load.at || now - load.at > MAX_AGE) return "unknown";
  if (load.divert !== null && load.at - load.divert >= SUSTAIN) return "divert";
  if (now - lastChange < COOL) return "stay";
  if (load.split !== null && load.at - load.split >= SUSTAIN) return "split";
  if (load.prepare !== null && load.at - load.prepare >= SUSTAIN) return "prepare";
  const idle = l => l && now >= l.at && now - l.at <= MAX_AGE && l.quiet !== null && l.at - l.quiet >= MERGE;
  return idle(load) && idle(neighbour) ? "merge" : "stay";
}

// The input is the trusted, ordered pool of eligible owners in one logical place. A party wins inside the
// soft limit, then a prior assignment, then a nearby cell. An identical coordinate may have many owners.
// Keep spare capacity while possible, then fill available hard seats before refusing admission.
export function place(pool, { party = 0, last = 0, near = 0, from = 0 } = {}) {
  let best = 0, score = Infinity;
  for (const p of pool) {
    if (p.owner === from || p.drain || p.seats >= SEATS) continue;
    const affinity = p.owner === party ? 0 : p.owner === last ? 1 : p.owner === near ? 2 : 3;
    const rank = (p.seats >= SOFT ? 4 : 0) + affinity;
    const cost = rank * SEATS + p.seats;
    if (cost < score) { best = p.owner; score = cost; }
  }
  return best;
}
