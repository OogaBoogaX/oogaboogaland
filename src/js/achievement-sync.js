// The page's side of achievements (achievements.js names them, worker/src/achievements.js keeps them): what the
// signed-in visitor has earned and how far they are, and the reports of the parts they open. Online and signed in only:
// nothing is kept in this browser or sent later. A step's parts count from the moment the Worker answers its opening
// (`look`), each once it has been on screen for `LOOK_MS`, and go up when the step is whole or is put away (`stop`); a
// report that can't be delivered is dropped and said so. Something done in one go (a sweep of the hall) is opened with
// `begin` instead and reported once, when all of it is done.
// `status` is `none` (no server behind this page), `out` (signed out), `offline`, `loading`, `ready` or `error`.
// `subscribe(fn)` hears every change, with an event for a step made whole (`{ kind: "step", id, step, done, at, fresh }`,
// `fresh` when it earned the achievement) or lost (`{ kind: "lost", id }`), and reads the account while anyone listens.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const A = BL.achievements, net = BL.net, LOOK_MS = 1000, SLACK_MS = 50;
  const listeners = new Set();
  let state = "idle", earned = new Map(), progress = {}, sitting = null, run = null, timer = 0, asked = 0, wasLive = false;
  const live = () => net.state.backend && !!net.state.me && navigator.onLine !== false;
  const emit = (event = null) => { for (const fn of listeners) fn(event); };
  const ask = async (body) => {
    try {
      const res = await fetch("/api/achievements", { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
        headers: { accept: "application/json", ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      return { status: res.status, data: await res.json() };
    } catch { return { status: 0, data: null }; }
  };
  const load = async () => {
    const n = ++asked;
    state = "loading"; emit();
    const { status, data } = await ask();
    if (n !== asked) return;
    state = status === 200 ? "ready" : "error";
    if (status === 200) { earned = new Map(data.earned.map((e) => [e.id, e.at])); progress = data.progress; }
    emit();
  };
  const drop = () => { clearTimeout(timer); sitting = null; };
  const follow = () => {
    const now = live();
    if (now === wasLive) return;
    wasLive = now;
    if (!now) {
      const open = run && !run.lost && run.kept !== A.full(run.a);
      drop(); asked++; state = "idle";
      if (run) run.lost = true;
      emit(open ? { kind: "lost", id: run.a.id } : null);
    }
    else if (listeners.size) load();
  };
  net.subscribe(follow);
  addEventListener("online", follow); addEventListener("offline", follow);

  // One report at a time for a sitting: its opening (its first part), then what was seen since.
  const report = async (s, parts) => {
    if (s.lost) return;
    s.busy = true;
    const { status, data } = await ask({ achievement: s.a.id, step: s.step, parts });
    s.busy = false;
    if (s.lost) return;
    if (status === 409 && data.error === "early") { s.busy = true; setTimeout(() => report(s, parts), data.wait + SLACK_MS); return; }
    if (status !== 200) { if (sitting === s) drop(); s.lost = true; emit({ kind: "lost", id: s.a.id }); return; }
    // (an opening alone makes no step whole: one answered whole was done before, its progress not yet read here)
    const steps = progress[s.a.id] ||= {}, full = A.full(s.a), whole = parts > 1 && data.parts === full && steps[s.step] !== full;
    s.kept = steps[s.step] = data.parts;
    if (data.at !== null) earned.set(s.a.id, data.at);
    emit(whole ? { kind: "step", id: s.a.id, step: s.step, done: data.done, at: data.at, fresh: data.fresh } : null);
    settle(s);
  };
  // What was seen and not yet kept goes up once it makes the step whole, or the step has been put away.
  const settle = (s) => {
    if (s.busy || s.lost || !(s.seen & ~s.kept)) return;
    if (s.away || (s.seen | s.kept) === A.full(s.a)) report(s, s.seen);
  };
  /** Part `part` of a step is on screen now. */
  const look = (id, step, part) => {
    clearTimeout(timer);
    const a = A.get(id);
    if (!live() || progress[id] && progress[id][step] === A.full(a)) return;
    if (!sitting || sitting.a !== a || sitting.step !== step) {
      sitting = { a, step, seen: 0, kept: 0, busy: false, away: false, lost: false };
      report(sitting, 1);
    }
    const s = sitting;
    timer = setTimeout(() => { s.seen |= 1 << part; settle(s); }, LOOK_MS);
  };
  /** The step on screen has been put away. */
  const stop = () => {
    const s = sitting;
    drop();
    if (s) { s.away = true; settle(s); }
  };
  /**
   * A step done in one go, opened now: `finish()` once it is whole, `cancel()` when it is given up. `counts` turns false
   * with the connection, the sign-in or a report lost. Null signed out or offline: nothing of it can count later.
   */
  const begin = (id, step) => {
    if (run) run.lost = true;
    run = null;
    if (!live()) return null;
    const a = A.get(id), s = run = { a, step, seen: 0, kept: 0, busy: false, away: false, lost: false };
    report(s, 1);
    return {
      finish() { s.seen = A.full(a); settle(s); },
      cancel() { if (!s.seen) s.lost = true; },
      get counts() { return !s.lost; }
    };
  };
  BL.achievementSync = {
    look, stop, begin,
    // (the first to listen reads the account; the next shares what it read)
    subscribe: (fn) => { listeners.add(fn); if (live() && listeners.size === 1) { wasLive = true; load(); } return () => listeners.delete(fn); },
    get status() { return !net.state.backend ? "none" : !net.state.me ? "out" : navigator.onLine === false ? "offline" : state; },
    earnedAt: (id) => earned.has(id) ? earned.get(id) : null,
    partsOf: (id, step) => progress[id] && progress[id][step] || 0,
    done: (id) => A.done(A.get(id), progress[id])
  };
})();
