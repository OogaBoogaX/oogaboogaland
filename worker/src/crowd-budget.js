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

export const heartbeatEnd = (plan, now) => Math.min(plan.deadline, now + HEARTBEAT_MS);

export const start = (plan, now) => ({
  plan, phase: "arrive", started: now, heartbeatUntil: heartbeatEnd(plan, now),
  serial: 0, slots: Array(plan.machines).fill(null), actual: empty(), reserved: empty(),
  playerMs: 0, machineMs: 0, participating: 0, peakLagMs: 0, reason: null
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

// Live campaign authority also depends on a private cumulative spend observation.
// Offline replay calls start() directly and has no provider or generator authority.
const SAMPLE_MS = 15000;
export function supervise(s) {
  s.monitor = { samples: 0, at: s.started, maxGapMs: 0, spentMicros: 0, tailMicros: 0,
    drainAt: null, mode: null };
}

function drain(s, mode, now) {
  if (s.phase !== "drain" && s.monitor) Object.assign(s.monitor, { mode, drainAt: now });
  s.phase = "drain";
  if (!s.slots.some(Boolean)) stop(s, "drained", now);
}

export function observe(s, reading, now) {
  const m = s.monitor;
  if (s.reason || !m || reading?.run !== s.plan.run || reading.startMs !== s.started) return false;
  const { at, spentMicros, tailMicros } = reading;
  if (!within(at, Math.max(s.started, now - SAMPLE_MS + 1), now) || m.samples && at <= m.at) return false;
  if (!within(spentMicros, m.spentMicros, Number.MAX_SAFE_INTEGER) ||
      !within(tailMicros, 0, Number.MAX_SAFE_INTEGER)) {
    stop(s, "invalid-spend", now);
    return false;
  }
  m.samples++;
  m.maxGapMs = Math.max(m.maxGapMs, at - m.at);
  Object.assign(m, { at, spentMicros, tailMicros });
  const remaining = s.plan.limit.micros - Math.max(spentMicros, s.actual.micros) - s.reserved.micros;
  if (remaining < 0 || tailMicros > remaining) stop(s, "provider-budget", now);
  else if (tailMicros === remaining) drain(s, "cost", now);
  return true;
}

export const expire = (s, now) => {
  if (s.reason) return;
  if (now >= s.plan.deadline) stop(s, "deadline", now);
  else if (now >= s.heartbeatUntil) stop(s, "controller-lost", now);
  else if (s.slots.some(slot => slot && slot.until <= now)) stop(s, "generator-lost", now);
  else if (s.monitor && now >= s.monitor.at + SAMPLE_MS) stop(s, "meter-lost", now);
  else if (s.monitor && now >= Math.max(s.started + 1, s.plan.deadline - LEASE_MS)) drain(s, "deadline", now);
};

export const wakeAt = s => {
  if (s.reason) return s.plan.deadline + 24 * HOURS;
  let next = s.heartbeatUntil;
  if (s.monitor) {
    next = Math.min(next, s.monitor.at + SAMPLE_MS);
    if (s.phase !== "drain") next = Math.min(next, Math.max(s.started + 1, s.plan.deadline - LEASE_MS));
  }
  for (const slot of s.slots) if (slot) next = Math.min(next, slot.until);
  return next;
};

export const control = (s, action, now) => {
  expire(s, now);
  if (s.reason || action === "status") return;
  if (action === "stop") return stop(s, "emergency", now);
  if (s.phase === "drain") return;
  if (action === "heartbeat") s.heartbeatUntil = heartbeatEnd(s.plan, now);
  else if (action === "drain") drain(s, "operator", now);
  else s.phase = action;
};

export const record = s => ({
  heartbeatUntil: s.heartbeatUntil,
  monitor: s.monitor, plan: s.plan, phase: s.phase, started: s.started, stopped: s.stopped, releaseAt: s.releaseAt, reason: s.reason,
  ...(s.stoppedBy && { stoppedBy: s.stoppedBy }),
  machines: s.slots.filter(Boolean).length, actual: s.actual, reserved: s.reserved, peakLagMs: s.peakLagMs
});

// Export only aggregate facts for cost reconciliation. Preserve failures and pending reservations.
// The coordinator fixes the source. This output cannot authorize another run.
export const settlement = (s, source) => s.reason ? {
  ...(s.generatorHost ? { generatorHost: s.generatorHost } : {}),
  monitor: s.monitor, version: 1, source, runId: s.plan.run, seed: s.plan.seed, players: s.plan.players,
  machines: s.plan.machines, participating: s.participating, startMs: s.started, endMs: s.stopped,
  releaseMs: s.releaseAt, reason: s.reason, ...(s.stoppedBy && { stoppedBy: s.stoppedBy }), playerMs: s.playerMs, machineMs: s.machineMs,
  actual: copy(s.actual), reserved: copy(s.reserved), limit: copy(s.plan.limit),
  forecastMicros: s.plan.forecastMicros, peakLagMs: s.peakLagMs
} : null;

// Trusted generator service RPC only. Serial zero requests the first slice. Every subsequent call settles
// the current serial and irrevocably retires it. A private driver can read back
// its exact outstanding renewal once. This never repeats the settlement.
export const exchange = (s, request, now) => {
  expire(s, now);
  const p = s.plan;
  if (s.reason || !request || request.run !== p.run || !within(request.machine, 0, p.machines - 1)) return null;
  if (s.monitor && !s.monitor.samples) return null;
  const { machine, serial, used, want, lagMs } = request;
  const first = Math.floor(machine * p.players / p.machines);
  const end = Math.floor((machine + 1) * p.players / p.machines);
  const last = s.slots[machine];
  const key = request.renewal;
  if (key !== undefined && (!last || !within(serial, 1, s.serial) || typeof key !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(key))) return null;
  if (serial !== (last ? last.serial : 0)) {
    const receipt = last?.receipt;
    if (!receipt || receipt.key !== key || receipt.serial !== serial || last.proofs ||
        now < last.issued || now >= receipt.until || s.phase !== receipt.phase ||
        lagMs !== receipt.lagMs || request.playerMs !== receipt.playerMs ||
        !RESOURCES.every(k => used?.[k] === receipt.used[k] && want?.[k] === last.limit[k])) return null;
    delete last.receipt;
    return { run: p.run, seed: p.seed, phase: s.phase, machine, first, end,
      publisherEnd: Math.min(end, Math.max(first, p.publishers)), serial: last.serial,
      issued: last.issued, until: last.until, limit: copy(last.limit) };
  }
  if (!within(lagMs, 0, Number.MAX_SAFE_INTEGER)) return stop(s, "invalid-report", now);
  s.peakLagMs = Math.max(s.peakLagMs, lagMs);
  if (lagMs > p.maxLagMs) return stop(s, "saturated", now);
  if (last) {
    const elapsed = now - last.issued;
    if (!valid(used) || !fits(used, last.limit) || (last.mediaCost && !fits(last.mediaCost, used))
        || !within(request.playerMs, 0, elapsed * (end - first))) return stop(s, "invalid-report", now);
    add(s.reserved, last.limit, -1);
    add(s.actual, used);
    s.machineMs += elapsed;
    s.playerMs += request.playerMs;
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
  if (s.monitor && want.micros > p.limit.micros - s.reserved.micros - s.monitor.tailMicros
      - Math.max(s.actual.micros, s.monitor.spentMicros)) {
    drain(s, "cost", now);
    return null;
  }
  const limit = copy(want), until = Math.min(now + LEASE_MS, s.heartbeatUntil, p.deadline,
    s.monitor ? s.monitor.at + SAMPLE_MS : Infinity);
  add(s.reserved, limit);
  if (!last) s.participating++;
  s.slots[machine] = { serial: ++s.serial, issued: now, until, limit };
  const lease = { run: p.run, seed: p.seed, phase: s.phase, machine, first, end,
    publisherEnd: Math.min(end, Math.max(first, p.publishers)), ...s.slots[machine] };
  if (last) s.slots[machine].renewUntil = last.until;
  if (key !== undefined) s.slots[machine].receipt = { key, serial, until: last.until,
    used: copy(used), playerMs: request.playerMs, lagMs, phase: s.phase };
  return lease;
};

// Run this in the consumer before committing a batch. Retiring the meter precedes renewal, so a delayed
// reply cannot leave two spendable slices on the same machine. No sockets or external calls live here.
export const meter = (lease, clock = Date.now) => {
  const used = empty();
  let closed = false, online = 0, playerMs = 0, at = lease.issued;
  const tick = () => {
    const now = clock();
    if (closed || !within(now, at, lease.until - 1)) { closed = true; return; }
    playerMs += (now - at) * online;
    at = now;
  };
  return {
    occupancy(n) {
      tick();
      if (!within(n, 0, lease.end - lease.first)) closed = true;
      if (!closed) online = n;
      return !closed;
    },
    take(slot, publishing, cost) {
      tick();
      if (closed || !within(slot, lease.first, lease.end - 1) || typeof publishing !== "boolean"
          || (publishing && slot >= lease.publisherEnd) || !valid(cost) || !cost.frames || !cost.bytes) return false;
      for (const k of RESOURCES) if (cost[k] > lease.limit[k] - used[k]) return false;
      add(used, cost);
      return true;
    },
    retire() {
      tick();
      const report = { run: lease.run, machine: lease.machine, serial: lease.serial, used: copy(used),
        playerMs: closed ? null : playerMs };
      closed = true;
      return report;
    }
  };
};

// Trusted generator helper. Abort pending local work even if nothing calls take() again.
// Retiring or cancelling clears the timer. An expired or cancelled meter cannot settle cleanly.
export const watchLease = (lease, clock = Date.now) => {
  const controller = new AbortController(), local = meter(lease, clock);
  const remaining = lease.until - clock();
  let timer;
  const cancel = () => {
    clearTimeout(timer);
    local.retire();
    controller.abort();
  };
  if (!within(remaining, 1, LEASE_MS)) cancel();
  else timer = setTimeout(cancel, remaining);
  return {
    ...local, signal: controller.signal, cancel,
    retire() {
      const report = local.retire();
      clearTimeout(timer);
      controller.abort();
      return report;
    }
  };
};
