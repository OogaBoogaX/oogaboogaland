// Private browser supervisor only. Drive all approved listeners together.
// Never export a tone, session handle, credential, slot or individual reading.
const plans = { quiet: [20, 3], social: [80, 12], busy: [120, 25],
  announcement: [1, 1], linked: [100, 30], all: [200, 200] };
const whole = n => Number.isSafeInteger(n) && n >= 0;
// The samples one tone check looks at. A listener who missed that much of a
// track would have failed a check at that moment.
const span = 8192;

// browser.open receives a one-slot endpoint from #1482 and must implement
// its fixtureMedia contract, including lease abort, on the isolated host.
export function voiceRun({ run, scenario, players = 200, machines, deadline, environment, controller, inventory }) {
  const pilot = scenario === "phase-b";
  const duration = pilot ? 1860000 : 600000;
  if (environment !== "crowd-staging" || typeof run !== "string" || !/^[a-f0-9]{32}$/.test(run) ||
      (pilot ? ![2, 4, 8, 16, 32, 48, 64, 80, 100].includes(players) :
        players !== 200 || !Object.hasOwn(plans, scenario)) || !whole(deadline) || deadline <= Date.now() ||
      !whole(machines) || !machines || machines > players || !controller?.command || !inventory?.fence)
    throw new Error("Private operator configuration required");
  const [publishers, simultaneous] = pilot ? [2, 1] : plans[scenario];
  const slots = Array.from({ length: players }, (_, i) => i);
  const calls = new Map(), totals = new Float64Array(players);
  let stopped = false, busy = false, opened = false, last = 0, started = 0, timer, expiry;
  const failure = () => { throw new Error("Media run stopped"); };
  let cancel;
  const ended = new Promise(resolve => { cancel = resolve; });
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    clearTimeout(expiry);
    cancel(null);
    for (const c of calls.values()) Promise.resolve().then(() => c.close()).catch(() => {});
    calls.clear();
    // Independent expiry still applies if either stop loses its response.
    Promise.allSettled([Promise.resolve().then(() => controller.command(run, "stop")),
      Promise.resolve().then(() => inventory.fence(run))]);
  };
  async function bounded(fn) {
    if (busy || stopped || Date.now() >= deadline) { stop(); return failure(); }
    busy = true;
    timer = setTimeout(stop, Math.min(9000, deadline - Date.now()));
    try {
      const value = await Promise.race([ended, fn()]);
      if (stopped || Date.now() >= deadline) return failure();
      return value;
    } catch { stop(); return failure(); }
    finally { clearTimeout(timer); busy = false; }
  }
  function begin(open) {
    return bounded(async () => {
      if (opened) return failure();
      const state = await controller.command(run, "status");
      if (stopped || state?.plan?.run !== run || state.plan.players !== players || state.plan.publishers !== publishers ||
          pilot && state.mediaScenario !== scenario || state.plan.deadline !== deadline || state.plan.machines !== machines || !state.monitor?.samples ||
          state.reason || state.phase === "drain") return failure();
      expiry = setTimeout(stop, Math.min(duration + 10000, deadline - Date.now()));
      await Promise.all(slots.map(async slot => {
        const machine = Math.ceil((slot + 1) * machines / players) - 1;
        const call = await open(machine, slot);
        if (!call) return failure();
        if (stopped) { await call.close(); return failure(); }
        calls.set(slot, call);
      }));
      opened = true;
      // Phase B listeners join in their own steps.
      if (pilot) return true;
      const ready = await Promise.all(slots.map(slot => calls.get(slot).subscribe()));
      if (!ready.every(v => v === true)) return failure();
      started = Date.now();
      return true;
    });
  }
  // Of six connections opened together, three were answered at once and the
  // others about a second apart. So Phase B listeners join two to a step, in
  // slot order. No pair waits for the packets of the one before it. The last
  // step does, and the run starts only once every page has one.
  // When both asked together, one page's first connection checks went
  // unanswered in 33 of 86 pairs, never those of the page that was ready
  // first. So the second asks 200 ms after the first.
  const late = new Map();
  let joined = 0;
  async function arrive(slot) {
    if (await calls.get(slot).prime() !== true) return stop();
    late.delete(slot);
  }
  function join() {
    return bounded(async () => {
      if (!opened || started) return failure();
      const pair = slots.slice(joined, joined + 2);
      await Promise.all(pair.map(async (slot, second) => {
        if (second) await new Promise(resolve => setTimeout(resolve, 200));
        if (stopped || await calls.get(slot).subscribe(true) !== true) return failure();
      }));
      joined += pair.length;
      for (const slot of pair) late.set(slot, arrive(slot).catch(stop));
      if (joined === players) {
        let wait;
        await Promise.race([Promise.all(late.values()), new Promise(resolve => { wait = setTimeout(resolve, 1500); })]);
        clearTimeout(wait);
        if (!late.size) started = Date.now();
      }
      return { joined, late: late.size };
    });
  }
  // Only Phase B defers the RTP check until after the first renewal.
  // A rejected slot must fence immediately, even if another is pending.
  let primed = !pilot;
  function prime() {
    return bounded(async () => {
      if (!started || primed || !active.size) return failure();
      await Promise.all(slots.map(async slot => {
        if (await calls.get(slot).prime() !== true) return failure();
      }));
      primed = true;
      return true;
    });
  }
  let active = new Set();
  function change(quiet = false) {
    return bounded(async () => {
      if (!started || typeof quiet !== "boolean") return failure();
      const first = Math.floor((Date.now() - started) / 3000) % publishers;
      const next = new Set();
      if (!quiet) for (let i = 0; i < simultaneous; i++) next.add((first + i) % publishers);
      for (const on of [false, true]) {
        const changed = slots.filter(slot => slot < publishers && active.has(slot) !== on && next.has(slot) === on);
        if (!(await Promise.all(changed.map(slot => calls.get(slot).speak(on)))).every(x => x === true)) return failure();
      }
      active = next;
      return next.size;
    });
  }
  // A failure fences the run. Expose only a fixed category to the private
  // operator, even when a browser rejects with an arbitrary error.
  let sampleFailure = null;
  function sample() {
    return bounded(async () => {
      const at = Date.now();
      if (!primed) {
        sampleFailure = "unprimed";
        return failure();
      }
      if (!started || at <= last || at - started > duration) {
        sampleFailure = "clock";
        return failure();
      }
      let wrongBand, missingKind;
      const row = { at, receivers: players, publishers, speakers: active.size, rtpBytes: 0, expected: 0, matching: 0,
        missing: 0, wrong: 0, unexpected: 0, mutedOrAbsent: 0, ...(pilot ? { concealed: 0, lost: 0, buffered: Infinity } : {}) };
      await Promise.all(slots.map(async slot => {
        const expected = [...active].filter(n => n !== slot &&
          (scenario !== "linked" || Math.floor(slot % 100 / 5) === Math.floor(n / 5)));
        const c = calls.get(slot);
        if (pilot && typeof c.observe !== "function") return failure();
        const [s, bytes] = pilot ? await c.observe(expected) ?? [] :
          await Promise.all([c.sample(expected), c.rtpBytes()]);
        const tracks = (scenario === "linked" ? 5 : publishers) - Number(slot < publishers);
        if (!whole(bytes) || bytes < totals[slot] || !whole(row.rtpBytes + bytes)) {
          sampleFailure ??= "rtp";
          return failure();
        }
        if (!s || s.expected !== expected.length || !whole(s.received) || s.received + s.mutedOrAbsent !== tracks ||
            s.expected !== s.matching + s.missing + s.wrong || s.wrong + s.unexpected + s.matching > s.received)
          return failure();
        if (pilot && s.wrong) {
          const band = s.wrongBand === "near" || s.wrongBand === "publisher" ? s.wrongBand : "other";
          wrongBand = wrongBand && wrongBand !== band ? "mixed" : band;
        }
        if (pilot) {
          if (!whole(s.concealed) || !whole(s.lost) || !whole(s.buffered)) return failure();
          row.concealed = Math.max(row.concealed, s.concealed);
          row.lost = Math.max(row.lost, s.lost);
          row.buffered = Math.min(row.buffered, s.buffered);
        }
        if (pilot && s.missing && s.missingKind !== undefined) {
          const kind = ["gap", "recent", "late", "track", "context"].includes(s.missingKind) ? s.missingKind : "unknown";
          missingKind = missingKind && missingKind !== kind ? "mixed" : kind;
        }
        totals[slot] = bytes;
        row.rtpBytes += bytes;
        for (const k of ["expected", "matching", "missing", "wrong", "unexpected", "mutedOrAbsent"]) {
          if (!whole(s[k])) return failure();
          row[k] += s[k];
        }
      }));
      last = at;
      if (row.unexpected || row.wrong || pilot && (row.missing || row.concealed >= span)) {
        sampleFailure = row.unexpected ? "unexpected" : row.wrong ? "wrong" : row.missing ? "missing" : "concealed";
        if (sampleFailure === "wrong" && wrongBand) sampleFailure += "-" + wrongBand;
        if (sampleFailure === "missing" && missingKind) {
          const extent = row.missing === 1 ? "one" : row.missing === row.expected ? "all" : "some";
          sampleFailure += "-" + missingKind + "-" + extent;
        }
        stop();
        if (pilot) return failure();
      }
      return row;
    });
  }
  return { begin, join, change, prime, sample, stop, get sampleFailure() { return sampleFailure; } };
}
