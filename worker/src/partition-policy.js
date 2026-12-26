// Staging placement policy (#1485). Only the directory chooses an owner. Seats include held players,
// returning travellers and pending arrivals. These trial thresholds are for offline comparison until calibrated.
// Socket homes are permanent for the connection. Movement owners may split
// independently up to the transport's two-hop limit of 8 × 8.
export const SEATS = 32, HOMES = 32, OWNERS = 64;
export const SOFT = 28;
// Seats alone reach the split band at SPLIT of an owner. CALM is the most seats that stay under it.
export const SPLIT = .8, CALM = Math.ceil(SEATS * SPLIT) - 1;
// Every (socket home, owner) pair is an input stream of its own, so a home's first claims keep to two owners:
// the one numbered as the home, then an overflow owner above the homes, which SHARE full homes fill between
// them. A pool that ends below a home's overflow owner leaves the rest of that home to the shared pool.
export const SHARE = Math.floor(CALM / (SEATS - CALM));
const overflow = home => HOMES + 1 + Math.floor((home - 1) / SHARE);
// A home is awake for as long as one of its players moves. With HOME_SEATS=64 it holds twice as many, in half as many
// homes. An owner still holds SEATS, so the home has two of its own and an overflow owner to itself. The directory
// alone goes by the setting. A home takes MOST at any time: one filled under it must let its players back in after.
export const MOST = 2 * SEATS;
export const homeSeats = env => env.HOME_SEATS === "64" ? MOST : SEATS;
export const homesOf = seats => HOMES * SEATS / seats;
export const ownersFor = (home, seats = SEATS) =>
  seats > SEATS ? [home, home + homesOf(seats), home + HOMES] : [home, overflow(home)];
// An owner saves its moving poses once per interval. Rows written are the dearest part of a pose stream. An
// idle object keeps its memory for about ten seconds, so the closing save has to land well inside that.
export const SAVE_MS = 5000;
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
  return { at, peak, occupancyOnly, prepare: since("prepare", peak >= .7), split: since("split", peak >= SPLIT),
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
export function place(pool, { party = 0, last = 0, near = 0, from = 0 } = {}, seats = SEATS) {
  let best = 0, score = Infinity;
  for (const p of pool) {
    if (p.owner === from || p.drain || p.seats >= seats) continue;
    const affinity = p.owner === party ? 0 : p.owner === last ? 1 : p.owner === near ? 2 : 3;
    const rank = (p.seats >= SOFT * seats / SEATS ? 4 : 0) + affinity;
    const cost = rank * seats + p.seats;
    if (cost < score) { best = p.owner; score = cost; }
  }
  return best;
}
