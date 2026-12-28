// Live OogaBoogaX stats from the deployed oogatron worker: one poller for the
// page life, every minute while the tab is visible. A fresh room broadcast
// can supply the next tick early. Subscribers get plain events:
// { type: "stats", stats } for every good poll (the full /v2/stats
// payload, schema 3), and { type: "contribution", delta, activity } when the
// org's commits+prs+reviews+issues+comments rose since the previous poll — the
// fireworks signal. The baseline is the first successful poll, never the baked
// snapshot: a stale bake must not fire celebration on every page load.
// Network errors are silent (counted in state); the page always keeps the
// baked board. Like the mempool feed, this stays off under nosim and can be
// disabled with oogatron=0.
//
// The director feeds stats to `contributors.applySnapshot` for the page life;
// the hub subscribes separately for its jumbotron. Exports start, subscribe,
// dispose, sharedStats and state.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const ENDPOINT = "https://oogatron.wickedsmartbitcoin.workers.dev/v2/stats";
  const POLL_MS = 60000, SHARED_MS = 45000;
  const subscribers = new Set();
  const state = { enabled: false, polls: 0, failures: 0, activity: -1, contributions: 0, lastAt: 0, lastError: "" };
  let timer = 0, inFlight = false, dueAt = 0, advanced = false, tickWaiting = false, latestStats = null;

  const emit = (event) => {
    for (const fn of subscribers) fn(event);
  };

  const poll = async (shared) => {
    if (inFlight) return;
    inFlight = true;
    const session = timer;
    if (shared) advanced = true;
    else dueAt = Date.now() + POLL_MS;
    try {
      // The island's room reads them once for everyone in it (room-feeds.js); without it, this page asks.
      let stats = shared ? await shared() : BL.roomFeeds && await BL.roomFeeds.read("stats", SHARED_MS);
      if (!shared && !stats) {
        const res = await fetch(ENDPOINT, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        stats = await res.json();
      }
      if (session !== timer) return;
      if (shared && document.hidden) { advanced = false; return; }
      if (!stats || !stats.meta || stats.meta.schema_version !== 3 || !stats.totals) {
        throw new Error("unexpected stats shape");
      }
      const t = stats.totals;
      const activity = (t.commits | 0) + (t.prs | 0) + (t.reviews | 0) + (t.issues | 0) + (t.comments | 0);
      state.polls++;
      state.lastAt = Date.now();
      state.lastError = "";
      if (state.activity >= 0 && activity > state.activity) {
        state.contributions++;
        emit({ type: "contribution", delta: activity - state.activity, activity });
      }
      state.activity = activity;
      latestStats = { type: "stats", stats };
      emit(latestStats);
    } catch (e) {
      // Only the scheduled poll may try the network or report a failure.
      if (session !== timer) return;
      if (shared) { advanced = false; return; }
      state.failures++;
      state.lastError = e && e.message || String(e);
    } finally {
      inFlight = false;
      if (tickWaiting) { tickWaiting = false; tick(); }
    }
  };

  // Spend at most the next tick, and only on a copy that tick could use.
  // Keep the minute timer in place so a run of broadcasts cannot speed it up.
  const sharedStats = (at, open) => {
    if (!state.enabled || document.hidden || advanced || inFlight) return;
    const now = Date.now();
    if (at > state.lastAt && at <= now && Math.max(now, dueAt) - at < SHARED_MS) poll(open);
  };

  // Background tabs skip their polls; coming back polls at once when one was
  // missed, so a returning visitor sees fresh numbers (and any fireworks due).
  const tick = () => {
    if (advanced) {
      // If the timer raced decompression, decide once the copy succeeds or
      // fails. Only a successful reading can replace this scheduled check.
      if (inFlight) { tickWaiting = true; return; }
      advanced = false;
      const now = Date.now();
      if (now - state.lastAt < POLL_MS) { dueAt = now + POLL_MS; return; }
    }
    if (document.hidden) return;
    poll();
  };
  const onVisibility = () => {
    if (!document.hidden && state.enabled && Date.now() >= dueAt) tick();
  };

  const start = () => {
    if (state.enabled) return;
    state.enabled = true;
    timer = window.setInterval(tick, POLL_MS);
    if (!document.hidden) poll();
    document.addEventListener("visibilitychange", onVisibility);
  };

  const subscribe = (fn) => {
    subscribers.add(fn);
    // The first poll can finish while the hub is still building. Give a late
    // subscriber that reading before it places the crew from the baked roster.
    if (latestStats) fn(latestStats);
    return () => subscribers.delete(fn);
  };

  const dispose = () => {
    if (timer) window.clearInterval(timer);
    timer = 0;
    advanced = false;
    tickWaiting = false;
    dueAt = 0;
    document.removeEventListener("visibilitychange", onVisibility);
    state.enabled = false;
    subscribers.clear();
    latestStats = null;
  };

  BL.oogatronLive = { start, subscribe, dispose, sharedStats, state, ENDPOINT };
})();
