// One controller per dedicated test deployment (#1482). The grant fixes the roster and aggregate limits.
// A generator owns one disjoint range of fixture slots. Pre-charge its entire next slice before returning
// it, settle the previous slice once, and never recycle a missing generator's outstanding reservation.
const LEASE_MS = 10000, HEARTBEAT_MS = 30000;
const HOURS = 3600000;
const RESOURCES = ["frames", "bytes", "micros"];
const within = (n, low, high) => Number.isSafeInteger(n) && n >= low && n <= high;
const empty = () => ({ frames: 0, bytes: 0, micros: 0 });
const valid = (a, min = 0) => !!a && RESOURCES.every(k => within(a[k], min, Number.MAX_SAFE_INTEGER));
const fits = (a, b) => RESOURCES.every(k => a[k] <= b[k]);
const add = (a, b, sign = 1) => { for (const k of RESOURCES) a[k] += sign * b[k]; };
const copy = ({ frames, bytes, micros }) => ({ frames, bytes, micros });

// The authority supplies these values together. The HTTP caller never chooses a budget, duration or seed.
export const validPlan = p => !!p && typeof p.run === "string" && /^[a-f0-9]{32}$/.test(p.run)
  && within(p.seed, 0, 0xffffffff) && within(p.players, 1, 1000)
  && within(p.machines, 1, Math.min(p.players, 200)) && within(p.publishers, 0, Math.min(p.players, 200))
  && within(p.opens, 1, Number.MAX_SAFE_INTEGER) && within(p.startBefore, p.opens + 1, p.opens + 120000)
  && within(p.deadline, p.startBefore + 1, p.opens + 8 * HOURS + 120000)
  && within(p.maxLagMs, 1, 5000) && valid(p.limit, 1) && within(p.forecastMicros, 1, p.limit.micros);

export const start = (plan, now) => ({
  plan, phase: "arrive", started: now, heartbeatUntil: Math.min(plan.deadline, now + HEARTBEAT_MS),
  serial: 0, slots: Array(plan.machines).fill(null), actual: empty(), reserved: empty(),
  peakLagMs: 0, reason: null
});

const stop = (state, reason, now) => {
  state.reason = reason;
  state.stopped = now;
  state.phase = "stopped";
  state.releaseAt = now;
  for (const slot of state.slots) if (slot) state.releaseAt = Math.max(state.releaseAt, slot.until);
  state.slots.fill(null);
  // Leave unreported reservations visible in the final record.
  return null;
};

export const expire = (s, now) => {
  if (s.reason) return;
  if (now >= s.plan.deadline) stop(s, "deadline", now);
  else if (now >= s.heartbeatUntil) stop(s, "controller-lost", now);
  else if (s.slots.some(slot => slot && slot.until <= now)) stop(s, "generator-lost", now);
};

export const wakeAt = s => {
  if (s.reason) return s.plan.deadline + 24 * HOURS;
  let next = s.heartbeatUntil;
  for (const slot of s.slots) if (slot) next = Math.min(next, slot.until);
  return next;
};

export const control = (s, action, now) => {
  if (s.reason || action === "status") return;
  if (action === "stop") return stop(s, "emergency", now);
  if (s.phase === "drain") return;
  if (action === "heartbeat") s.heartbeatUntil = Math.min(s.plan.deadline, now + HEARTBEAT_MS);
  else s.phase = action;
  if (s.phase === "drain" && !s.slots.some(Boolean)) stop(s, "drained", now);
};

export const record = s => ({
  plan: s.plan, phase: s.phase, started: s.started, stopped: s.stopped, releaseAt: s.releaseAt, reason: s.reason,
  machines: s.slots.filter(Boolean).length, actual: s.actual, reserved: s.reserved, peakLagMs: s.peakLagMs
});

// Trusted generator service RPC only. Serial zero requests the first slice. Every subsequent call settles
// the current serial and irrevocably retires it. A duplicate, expired or out-of-order request gets nothing.
export const exchange = (s, request, now) => {
  const p = s.plan;
  if (s.reason || !request || request.run !== p.run || !within(request.machine, 0, p.machines - 1)) return null;
  const { machine, serial, used, want, lagMs } = request;
  const last = s.slots[machine];
  if (serial !== (last ? last.serial : 0)) return null;
  if (!within(lagMs, 0, Number.MAX_SAFE_INTEGER)) return stop(s, "invalid-report", now);
  s.peakLagMs = Math.max(s.peakLagMs, lagMs);
  if (lagMs > p.maxLagMs) return stop(s, "saturated", now);
  if (last) {
    if (!valid(used) || !fits(used, last.limit)) return stop(s, "invalid-report", now);
    add(s.reserved, last.limit, -1);
    add(s.actual, used);
    s.slots[machine] = null;
  }
  if (s.phase === "drain") {
    if (!s.slots.some(Boolean)) stop(s, "drained", now);
    return null;
  }
  if (!valid(want, 1)) return stop(s, "invalid-request", now);
  for (const k of RESOURCES) {
    if (want[k] > p.limit[k] - s.actual[k] - s.reserved[k]) return stop(s, "budget-" + k, now);
  }
  const limit = copy(want), until = Math.min(now + LEASE_MS, s.heartbeatUntil, p.deadline);
  add(s.reserved, limit);
  s.slots[machine] = { serial: ++s.serial, until, limit };
  const first = Math.floor(machine * p.players / p.machines);
  const end = Math.floor((machine + 1) * p.players / p.machines);
  return { run: p.run, seed: p.seed, phase: s.phase, machine, first, end,
    publisherEnd: Math.min(end, Math.max(first, p.publishers)), ...s.slots[machine] };
};

// Run this in the consumer before committing a batch. Retiring the meter precedes renewal, so a delayed
// reply cannot leave two spendable slices on the same machine. No sockets or external calls live here.
export const meter = (lease, clock = Date.now) => {
  const used = empty();
  let closed = false;
  return {
    take(slot, publishing, cost) {
      if (clock() >= lease.until) closed = true;
      if (closed || !within(slot, lease.first, lease.end - 1) || typeof publishing !== "boolean"
          || (publishing && slot >= lease.publisherEnd) || !valid(cost) || !cost.frames || !cost.bytes) return false;
      for (const k of RESOURCES) if (cost[k] > lease.limit[k] - used[k]) return false;
      add(used, cost);
      return true;
    },
    retire() {
      closed = true;
      return { run: lease.run, machine: lease.machine, serial: lease.serial, used: copy(used) };
    }
  };
};
