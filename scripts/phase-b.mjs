// Private operations host, combined checkout only. No public deployment,
// grant creation or implicit network access. The two control planes share
// one maximum and the same cost reading, never each other's credentials.
import timers from "node:timers/promises";
import { watchCampaign } from "./multiplayer-rollout.mjs";

const requireProof = (ok, message) => { if (!ok) throw new Error(message); };
const all = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const clear = (row, run) => row?.run === run && row.fenced === true &&
  ["grants", "leases", "machines", "sessions", "tracks"].every(k => row.remaining?.[k] === 0);

const generatorFailures = new Set(["unavailable", "lease", "saturated", "run", "reservation", "admission", "expired",
  "collision", "delivery", "pulse", "fenced", "restarted", "unstarted", "drained", "invalid-lease",
  "early-lease", "expired-lease", "aborted-lease", "issue", "upgrade", "socket-close", "socket-error",
  "kick-stale", "kick-replaced", "kick-expired", "kick-revoked", "kick-flood", "kick-protocol", "kick-other",
  "socket-refused", "room-rpc", "room-refused", "occupancy", "presence", "media", "prepare", "reserve",
  "reserve-refused", "overloaded", "disconnected", "frame-budget", "send"]);

export function generatorStatus(row, run, machine, draining = false) {
  const valid = row?.machine === machine && row.run === run;
  // exchange settles the last slice and refuses its replacement during drain.
  // Only a full stopped row can take this path. Both controllers must still
  // confirm drained and both guards must confirm cleanup.
  if (valid && draining && row.stopped === true && row.saturated === false && row.ended === true &&
      row.online === 0 && row.sequence > 0 && (row.failure === "drained" || row.failure === "reserve-refused")) return true;
  if (valid && row.stopped === false && row.saturated === false && !row.ended && !row.failure) return false;
  const code = !row ? "missing" : !valid ? "identity" : generatorFailures.has(row.failure) ? row.failure :
    row.saturated ? "saturated" : row.ended ? "ended" : "invalid";
  throw new Error("Generator lost machine=" + machine + " code=" + code);
}

// Each hold tick gets one deadline across both routes, and the private service
// may ask a silent machine again before it. Send the same group
// once more only while the first call is unanswered. Every machine deduplicates
// by ordinal. Keep watching the other route for an explicit failure until the
// original deadline. A null latency means no receipt by that deadline.
export function groupedTicks(run, machines, minutes, send, abort) {
  let ordinal = 0, failure;
  const copies = [], pending = new Set();
  function next(holding) {
    if (failure) return Promise.reject(failure);
    const id = ++ordinal, sent = Date.now(), controller = new AbortController();
    return new Promise((resolve, reject) => {
      let ended = false, answered = false, second, record, done;
      const finish = () => {
        ended = true;
        clearTimeout(second);
        clearTimeout(limit);
        controller.abort();
        done?.();
      };
      function fail(error) {
        if (ended) return;
        failure = error;
        finish();
        if (answered) abort(error);
        else reject(error);
      }
      function expire() {
        if (answered) finish();
        else fail(new Error("Generator tick deadline ordinal=" + id));
      }
      const limit = setTimeout(expire, 3500), until = holding() ? sent + 3500 : undefined;
      async function dispatch(copy) {
        const start = Date.now();
        try {
          const rows = await send(run, machines, id, controller.signal, until);
          if (ended) return;
          if (Date.now() - sent >= 3500) return expire();
          requireProof(Array.isArray(rows) && rows.length === machines, "Generator lost code=batch");
          for (let i = 0; i < machines; i++) {
            const row = rows[i];
            requireProof(row?.ordinal === id && row.run === run && row.machine === i, "Wrong tick receipt");
            if (row.stale === true) requireProof(answered, "Generator tick stale");
            else generatorStatus(row, run, i);
          }
          if (record) {
            record[copy ? "copyMs" : "originalMs"] = Date.now() - start;
            record.began ??= rows.map(row => Number.isSafeInteger(row.at) ? row.at - sent : null);
          }
          if (answered) return finish();
          answered = true;
          if (record) record.winner = copy ? "copy" : "original";
          else finish();
          resolve(rows);
        } catch (error) { fail(error); }
      }
      function duplicate() {
        const elapsed = Date.now() - sent;
        if (ended || !holding()) return;
        if (elapsed < 1000) { second = setTimeout(duplicate, 1000 - elapsed); return; }
        if (elapsed >= 3500) return expire();
        if (copies.length >= minutes) return fail(new Error("Generator tick copy ceiling"));
        // The request and pulse meters charge the entire group again.
        record = { ordinal: id, machines, sent, copyAfter: elapsed, originalMs: null, copyMs: null, winner: null,
          began: null };
        copies.push(record);
        const settled = new Promise(resolve => { done = resolve; });
        pending.add(settled);
        settled.then(() => pending.delete(settled));
        dispatch(true);
      }
      if (holding()) second = setTimeout(duplicate, 1000);
      dispatch(false);
    });
  }
  return { next, copies, async finish() {
    await Promise.all(pending);
    if (failure) throw failure;
  } };
}

export function preflight(spec, evidence) {
  const issues = [];
  if (!evidence?.priorReceipt) issues.push("prior charges");
  if (!evidence?.reviewedReserve) issues.push("independent reserve review");
  if (!evidence?.ownerFeed) issues.push("complete owner metering");
  if (!evidence?.hazardFeed) issues.push("independent hazards");
  if (!evidence?.privateBrowsers) issues.push("authenticated browser fleet");
  if (evidence?.caseId !== spec.id || evidence?.inspector !== spec.inspect ||
      evidence?.machines !== spec.machines || evidence?.receivers !== spec.receivers)
    issues.push("case-specific deployment");
  return issues;
}

// Every preparation step has to fit the preceding observation. Re-read
// the clock after it finishes in case the deadline timer ran late.
async function startup(end, step) {
  let timeout;
  const now = Date.now();
  requireProof(now < end, "Expired startup window");
  try {
    const deadline = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Startup meter deadline")), end - now);
    });
    await Promise.race([step(), deadline]);
    requireProof(Date.now() < end, "Expired startup window");
    return now + 2000;
  } finally { clearTimeout(timeout); }
}

// The last preparation renewal and generator start share a window. The
// next renewal is due two seconds after dispatch, regardless of latency.
export function beginCase(windowEnd, startGenerators, renew, until = Infinity) {
  return startup(Math.min(windowEnd + 5000, until), async () => {
    const [ready, machines] = await Promise.all([renew(), startGenerators()]);
    requireProof(ready === true && machines.every(ok => ok === true), "Startup admission");
  });
}

// A delayed first sample can put the next observation just after a
// speaker change. Let the previous tone clear before testing silence.
// The Phase B buffer target fits inside this interval (worker/crowd/media.js).
const toneMs = 1600;
// Most renewals take 300 to 650 ms.
const renewalMs = 700;
export async function settleVoice(changed, windowEnd, observe, renew) {
  const due = changed + toneMs;
  requireProof(due < windowEnd + 5000, "Expired voice sample window");
  // At startup a slow negotiation can leave a monitor due during this
  // tone. Finish it once, retaining both original deadlines. The voice
  // supervisor never has two calls in flight.
  const renewal = windowEnd + 2000;
  let next = null;
  if (observe && renewal < due && Date.now() < due) {
    next = { due: renewal, placement: await observe() };
    // The later the first sound, the later this renewal would be after its sample and the
    // next speaker change. Send it now when the tone leaves the time.
    if (due - Date.now() >= renewalMs) next.renewed = await renew(next);
  }
  while (Date.now() < due) await new Promise(resolve => setTimeout(resolve, due - Date.now()));
  return next;
}

// Packet arrival overlaps rotation, observation and renewal. Leave the
// entire loopback tone interval after the last receiver reports payload.
export async function primeVoice(audio, windowEnd, observe, renew) {
  const latest = windowEnd + 5000 - toneMs;
  const remaining = latest - Date.now();
  requireProof(remaining > 0, "Expired RTP readiness window");
  let timer;
  try {
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("RTP readiness deadline")), remaining);
    });
    requireProof(await Promise.race([audio("prime"), expired]) === true, "RTP readiness rejected");
    requireProof(Date.now() < latest, "Expired RTP readiness window");
  } finally { clearTimeout(timer); }
  return settleVoice(Date.now(), windowEnd, observe, renew);
}

// Keep ticking during the two media calls. A gap longer than maxLagMs
// saturates the generator even after a good hold. Join its last tick before
// the protocol controller drains so no grouped pulse races the drain pulses.
export async function endCase(audio, lagMs, fail, stopPump) {
  requireProof(await Promise.race([audio("quiet"), fail]) === 0, "Mute");
  await Promise.race([audio("drain", { lagMs }), fail]);
  await stopPump();
}

// One counter covers startup, approach and the entire hold. A failed
// observation has already used its allowance. Cleanup has separate polls.
export function monitorBudget(minutes, monitors) {
  requireProof(Number.isSafeInteger(monitors) && monitors > 0 &&
    monitors === Math.ceil((minutes * 60 + 120) / 2), "Unmatched observation ceiling");
  let remaining = monitors;
  return () => {
    requireProof(remaining > 0, "Observation ceiling exhausted");
    remaining--;
  };
}

// Track the signed allowance for each home separately. Never average across
// homes or use a newly opened block as a proxy for actual dispatches.
export function motionAllowance(limits) {
  const homes = new Map();
  return ({ at, used }, until) => {
    requireProof(Array.isArray(used), "Missing motion usage");
    for (const row of used) {
      const { home } = row;
      requireProof(Number.isInteger(home) && home >= 1 && home <= limits.homes, "Unexpected motion home=" + home);
      const prior = homes.get(home);
      const first = prior?.first ?? { ...row, at };
      const elapsed = at - first.at;
      for (const key of ["batches", "picks"]) {
        const value = row[key], cap = limits[key];
        requireProof(Number.isSafeInteger(value) && value >= (prior?.[key] ?? 0) && value <= cap, "Invalid motion " + key + " home=" + home);
        if (until > at && elapsed >= 60000) {
          const forecast = value + Math.ceil((value - first[key]) * (until - at) / elapsed);
          requireProof(forecast <= cap, "Motion allowance " + key + " home=" + home + " used=" + value +
            " projected=" + forecast + " limit=" + cap);
        }
      }
      homes.set(home, { ...row, first });
    }
  };
}

// Only outdoor seats subscribe to outdoor movement. The directory is read before the homes.
// Its active count must be reachable from the previous snapshot by the recorded departures
// and returns. The homes themselves must account for every seat at the instant of their read.
export function crossingProof(players) {
  let prior, start, repeated = false;
  return {
    observe(p) {
      const { lab, visitors, trips, minTrips, maxTrips, outside, assigned } = p;
      requireProof([lab, visitors, trips, minTrips, maxTrips, outside, assigned].every(n => Number.isSafeInteger(n) && n >= 0) &&
        p.players === players && lab + outside === players && lab <= visitors && visitors <= 5 &&
        p.moving === outside && p.tracked === outside && p.notified === outside &&
        minTrips <= maxTrips && minTrips * visitors <= trips && trips <= maxTrips * visitors &&
        assigned >= players - visitors && assigned <= players, "Crossing membership");
      if (prior) {
        const returns = trips - prior.trips, departures = returns + lab - prior.lab;
        requireProof(returns >= 0 && departures >= 0 && visitors >= prior.visitors && maxTrips >= prior.maxTrips &&
          assigned >= prior.outside - departures && assigned <= prior.outside + returns, "Crossing directory");
      } else start = maxTrips;
      if (visitors === 5 && minTrips >= start + 2) repeated = true;
      prior = p;
    },
    finish() { requireProof(repeated, "Repeated lab returns missing"); }
  };
}

export function holdDeadline(start, duration, deadline) {
  // Keep the controller's ten-second drain margin and room for a last
  // five-second observation plus ten seconds for the generator drain.
  const until = start + duration;
  requireProof(until + 15000 < deadline - 10000, "Hold cannot finish before the plan deadline");
  return until;
}

// The line a hazard ends a run with. The operator keeps about 155 characters,
// so the cause, the home and the age of the earliest fault come first.
export function stopLine(action, cause, placement) {
  if (cause !== "overloadErrors" || !placement) return "Campaign " + action + " " + cause;
  const first = placement.faults?.[0];
  return "Campaign " + action + " " + cause + " first=" + (first?.firstStage || "none") + "/" + (first?.firstReason || "none") +
    (first ? " home=" + first.home + " age=" + (placement.at - first.firstAt) : "") +
    " stage=" + placement.stage + " failures=" + placement.failures + " hedges=" + placement.hedges + " viewHedges=" + placement.viewHedges +
    " repairs=" + placement.repairs +
    " directory=" + placement.directoryFaults + " slowest=" + placement.directorySlowest + " notified=" + placement.notified;
}

export async function runCase(id, file, host) {
  const { phaseCase, phaseLimits } = await import("./phase-cases.mjs");
  const { reserveJob, meter, prepaidMeter, campaignLimits } = await import("./phase-budget.mjs");
  const spec = phaseCase(id);
  const { protocol: p, media: m, budget, evidence } = host;
  const limits = campaignLimits(budget.policy);
  const blockers = preflight(spec, evidence);
  requireProof(!blockers.length, blockers.join(", "));
  const run = p.plan.run, media = m.plan.run, duration = spec.minutes * 60000;
  const pair = [p, m];
  requireProof(run !== media && pair.every(h => h.environment === "crowd-staging" &&
    /^[a-f0-9]{32}$/.test(h.plan.run) && h.plan.limit.micros === limits.stop &&
    h.plan.deadline > Date.now() + duration + 60000) && p.plan.machines === spec.machines &&
    p.plan.players === spec.players && p.plan.publishers === 0 && p.plan.seed === spec.seed &&
    m.plan.players === spec.receivers && m.plan.publishers === 2 &&
    m.config.media.scenario === "phase-b" && m.config.media.continuous === true &&
    budget.bounds.tracks >= 2 * (spec.receivers - 1), "Unmatched private plans");
  requireProof(budget.policy !== "prepaid200" || budget.prepaid === true, "Full prepayment required");
  if (budget.prepaid) {
    requireProof(host.reviewed === true && typeof host.verify === "function", "Missing reserve verification");
    await host.verify(spec, file);
    requireProof(budget.policy === undefined || typeof p.generator.tick === "function", "Missing grouped pulse");
  }
  const chargeMonitor = budget.prepaid ? monitorBudget(spec.minutes, budget.monitors) : null;
  const allowance = budget.prepaid ? motionAllowance(phaseLimits(spec)) : null;
  const job = reserveJob(file, run, budget.maximum, budget.policy);
  const commands = (action, data) => pair.map(h => Promise.resolve().then(() => h.controller.command(h.plan.run, action, data)));
  const machines = fn => all(spec.machines, fn);
  let cut = 0;
  const audio = async (action, config) => {
    const reply = await m.browser.step(media, action, config);
    if (action === "drain") requireProof(reply === true, "Media drain");
    else {
      requireProof(reply?.until > Date.now() && reply.result != null, "Media lease rejected during " + action);
      // Each page has two connections and needs one. The result says how many
      // a case lost. More than one a page would have ended the run.
      requireProof(Number.isSafeInteger(reply.cut) && reply.cut >= cut && reply.cut <= spec.receivers, "Voice connections cut=" + reply.cut);
      cut = reply.cut;
    }
    return reply?.result;
  };
  let abort, pump, settled = false, stopping = false, rows = [], samples = 0, heard = 0, quiet = 0;
  const loss = { worst: 0, final: 0, review: [], requiresReorderingProof: false };
  const fail = new Promise((_, reject) => { abort = reject; });
  let inHold = false;
  const ticking = () => inHold && !stopping;
  const firstTick = Promise.withResolvers();
  const ticks = p.generator.tick && groupedTicks(run, spec.machines, spec.minutes, p.generator.tick, abort);
  async function drive() {
    while (!stopping) {
      const at = Date.now();
      const batch = ticks ? await ticks.next(ticking) :
        await machines(i => p.generator.pulse(run, i));
      requireProof(Array.isArray(batch) && batch.length === spec.machines, "Generator lost code=batch");
      for (let i = 0; i < batch.length; i++) generatorStatus(batch[i], run, i);
      if (!rows.length) firstTick.resolve();
      rows = batch;
      await timers.setTimeout(Math.max(0, 100 - (Date.now() - at)));
    }
  }
  try {
    const [start, side] = await Promise.all(commands("start"));
    for (const [h, s] of [[p, start], [m, side]]) {
      requireProof(s?.phase === "arrive" && ["run", "seed", "players", "machines", "deadline", "maxLagMs", "publishers"]
        .every(k => s.plan[k] === h.plan[k]) && s.plan.limit.micros === limits.stop, "Unmatched grant");
    }
    let at = start.started;
    const read = (budget.prepaid ? prepaidMeter : meter)(job, { ...budget, run, media, start: at });
    const watch = watchCampaign(p.controller, p.guard, { ...p.plan, environment: p.environment, runId: run,
      startMs: at, capMicros: limits.stop, drainMicros: limits.drain }, async usage => {
      const result = read(usage), { reading } = result;
      if (result.warn) host.warn(id, reading);
      requireProof(result.action === "watch", "Cost cutoff");
      // Only a complete window with healthy generators, no hazards and an
      // accepted local meter reading can start the voice step.
      usage.onRead();
      const [protocolCost, mediaCost] = await Promise.all([p.controller.observe(reading),
        m.controller.observe({ ...reading, run: media, startMs: side.started })]);
      requireProof(protocolCost === true && mediaCost === true, "Cost cutoff");
      const guard = await m.guard.alerts(media);
      requireProof(guard?.run === media && guard.lastCostMs === reading.at && guard.until > Date.now() &&
        guard.attempts === 0 && guard.cleanupPending === false, "Media guard");
      return result;
    });
    async function monitor(holding, preparing = false, voice, beside) {
      const delay = at + 2000 - Date.now();
      if (delay > 0) await timers.setTimeout(delay);
      requireProof(!stopping, "Aborted");
      chargeMonitor?.();
      const requested = Date.now();
      // Inspection and the first speaker change use independent services.
      // Neither can authorize a cost reading or heartbeat by itself.
      const [{ readings, hazards, placement, end = requested }] = await Promise.all([
        host.window(run, at, requested, rows, holding, preparing), beside?.()]);
      requireProof(!stopping, "Aborted");
      requireProof(end >= requested && end <= Date.now(), "Bad sample time");
      let step;
      const usage = { run, start: at, end, readings, onRead() {
        step = voice?.(end);
        step?.catch(abort);
      } };
      const decision = await watch({ usage, generators: rows, hazards, preparing });
      if (decision.action !== "watch") throw new Error(stopLine(decision.action, decision.fault || decision.reason, placement));
      if (holding) requireProof(decision.online === spec.players && placement?.run === run &&
        placement.at >= at && placement.at <= end && placement.layout === spec.layout &&
        placement.inspect === spec.inspect && placement.players === spec.players &&
        placement.homes >= Math.ceil(spec.players / 32) && placement.owners >= Math.ceil(spec.players / 32) &&
        (spec.layout !== "two-homes" || placement.homes === 2) &&
        (spec.layout !== "two-owners" || placement.owners === 2),
        "Layout lost");
      requireProof(!stopping, "Aborted");
      at = end;
      // Name the reading both lanes just accepted, so a repeated or late heartbeat renews nothing twice.
      const replies = await Promise.all(commands("heartbeat", { at }));
      requireProof(replies.every((s, i) => s?.plan?.run === pair[i].plan.run && !s.reason &&
        s.phase !== "drain" && s.heartbeatUntil > Date.now()), "Heartbeat");
      await step;
      return placement;
    }
    await monitor(false);
    // Opening browsers can span several meter windows. Do not allow the
    // watchdog to expire while waiting for a slow or absent device.
    let attached, firstDue;
    Promise.resolve(host.attach(media, spec.receivers)).then(ok => { attached = ok === true; },
      () => { attached = false; });
    const phase = spec.layout === "cross" ? "cross" : "hold";
    let lagMs = 0;
    const hold = async () => {
      const startGenerators = async () => {
        requireProof((await p.controller.command(run, phase))?.phase === phase, "Phase refused");
        requireProof(!stopping, "Aborted");
        const ready = await machines(machine => p.generator.start({ ...p.config, plan: p.plan, machine,
          radius: spec.radius, gameplay: phase === "hold" }));
        if (!stopping && ready.every(ok => ok === true)) {
          pump = drive();
          pump.catch(abort);
        }
        return ready;
      };
      const renew = async due => {
        requireProof(!stopping, "Aborted");
        lagMs = Math.max(0, Date.now() - due);
        requireProof(lagMs <= m.plan.maxLagMs, "Late media renewal by " + lagMs + " ms");
        requireProof(await audio("renew", { lagMs }) === true, "Media renewal refused");
        return true;
      };
      // Series 45 sent all six connection checks together. Open just
      // the two publishers first, then two listeners per metered window.
      const prepareUntil = start.started + 30000;
      let due, joined = 0, complete = false;
      const prepare = async end => {
        if (!attached) return;
        const before = Math.min(end + 5000, prepareUntil);
        if (!due) {
          due = await startup(before, async () => {
            requireProof(await audio("begin", m.config) === true, "Startup admission");
          });
        } else if (!complete) {
          due = await startup(before, async () => {
            await renew(due);
            requireProof(!stopping && Date.now() < before, "Expired startup window");
            const row = await audio("join");
            requireProof(row?.joined === Math.min(joined + 2, spec.receivers) &&
              Number.isSafeInteger(row.late) && row.late >= 0 && row.late <= row.joined, "Listener admission");
            joined = row.joined;
            complete = joined === spec.receivers && row.late === 0;
          });
        } else {
          // One more inspection proves the full inventory before movement.
          firstDue = await beginCase(end, startGenerators, () => renew(due), prepareUntil);
        }
      };
      while (!firstDue && attached !== false && Date.now() < prepareUntil) await monitor(false, true, prepare);
      requireProof(firstDue, "Missing browsers");
      requireProof(!stopping, "Aborted");
      const approach = Date.now() + 30000;
      // The first tick for 100 players took 2,617 ms. Wait for every
      // machine inside this same window before reading the live layout.
      if (!rows.length) await startup(at + 5000, () => Promise.race([firstTick.promise, fail]));
      const proof = phase === "cross" ? crossingProof(spec.players) : null;
      let changed, until, crossed = false, returned = false, reached = false, next;
      const observe = () => monitor(reached);
      const accept = placement => {
        if (reached && !until) {
          until = holdDeadline(Date.now(), duration, Math.min(p.plan.deadline, m.plan.deadline));
          inHold = true;
          host.asks?.open(spec.minutes);
        }
        allowance?.(placement, until);
        if (!reached) {
          requireProof(Date.now() < approach, "Layout never reached");
          reached = placement?.ready === true || !budget.prepaid && samples > 0;
        }
        if (reached) proof?.observe(placement);
        if (until && phase === "cross") {
          if (placement.outside < spec.players) crossed = true;
          else if (crossed && placement.outside === spec.players) returned = true;
        }
      };
      const settle = ({ placement, due }) => {
        accept(placement);
        return renew(due);
      };
      do {
        if (!samples) accept(await monitor(false, false, () => renew(firstDue), () => audio("rotate")));
        else if (!next && until) {
          // During the hold, renew beside the watchdog as on the first live window.
          // Three copied reads in sequence delayed dispatch by 3,524 ms in series 46.
          const due = at + 2000;
          accept(await monitor(true, false, () => renew(due)));
        } else if (!next?.renewed) await settle(next || { due: at + 2000, placement: await observe() });
        const windowEnd = at;
        // A late start leaves the samples behind the windows. Until they have caught up, a
        // window that falls due during a tone is read in it.
        if (!samples) next = await primeVoice(audio, windowEnd, observe, settle);
        else next = await settleVoice(changed, windowEnd, samples < 6 ? observe : null, settle);
        requireProof(!stopping && Date.now() < windowEnd + 5000, "Expired voice sample window");
        const sample = await audio("sample");
        requireProof(!stopping && Date.now() < windowEnd + 5000, "Expired voice sample window");
        requireProof(sample.receivers === spec.receivers && !sample.wrong && !sample.unexpected &&
          !sample.missing && sample.matching === sample.expected, "Voice mismatch");
        // The supervisor already reports the largest per-track increase for this window.
        requireProof(Number.isSafeInteger(sample.lost) && sample.lost >= 0, "Missing packet loss");
        loss.worst = Math.max(loss.worst, sample.lost);
        loss.final = sample.lost;
        if (sample.lost >= 9) loss.review.push({ sample: samples + 1, lost: sample.lost });
        if (sample.expected === 0) quiet++;
        else heard += sample.matching;
        samples++;
        await audio(samples % 10 === 9 ? "quiet" : "rotate");
        changed = Date.now();
      } while (!until || Date.now() < until);
      requireProof(phase !== "cross" || returned, "Missing outbound or return crossing");
      proof?.finish();
      requireProof(heard > 0 && quiet > 0, "No audible or quiet interval");
    };
    await Promise.race([hold(), fail]);
    inHold = false;
    host.asks?.close();
    await endCase(audio, lagMs, fail, async () => {
      stopping = true;
      await pump;
      await ticks?.finish();
      await host.asks?.finish();
    });
    await p.controller.command(run, "drain");
    const end = Date.now() + 10000;
    const active = new Set(rows.map(r => r.machine));
    while (active.size && Date.now() < end) {
      await Promise.all([...active].map(async i => {
        if (generatorStatus(await p.generator.pulse(run, i), run, i, true)) active.delete(i);
      }));
      if (active.size) await timers.setTimeout(100);
    }
    requireProof(!active.size && (await Promise.all(commands("status"))).every((s, i) =>
      s?.plan?.run === pair[i].plan.run && s.reason === "drained"), "Unclean drain");
    await host.close(run, media);
    const final = await host.reconcile(run, media);
    requireProof(clear(final.protocol, run) && clear(final.media, media), "Missing cleanup");
    const micros = job.settle(budget.prepaid ? budget.maximum : final.usage, final.protocol);
    settled = true;
    loss.requiresReorderingProof = loss.final >= 9;
    return { id, samples, heard, quiet, micros, cut, loss, tickCopies: ticks?.copies || [], callCopies: host.asks?.copies || [],
      callRepeats: host.asks?.repeats || [] };
  } finally {
    stopping = true;
    host.asks?.close();
    if (!settled) await Promise.allSettled([...commands("stop"), Promise.resolve().then(() => host.close(run, media))]);
  }
}
