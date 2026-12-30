// One pending command per nearby room. A live snapshot is required even for
// public seats. A lost connection must never fall through to offline controls.
(() => {
  "use strict";
  const BL = window.BL, sessions = new Map(), homes = [];
  let serial = 0, host = 0, nextHome = 0, returning = null, deadline = 0, timer;
  const receive = frame => sessions.get(frame.key)?.receive(frame);
  const reset = (hidden = false) => {
    for (const session of sessions.values()) if (!hidden || session !== returning) session.clear(hidden);
    host = 0;
  };
  // Keep only the pose of the one confirmed study sitter. No permission,
  // furniture action or pending request carries across a socket change.
  const hold = () => {
    // Losing another socket invalidates the read, never extends the hold.
    if (returning) returning.clear(true);
    reset(true);
    for (const session of sessions.values()) if (session.held >= 0 && !returning) {
      returning = session;
      deadline = Date.now() + 12000;
      timer = setTimeout(() => session.clear(), 12000);
    }
  };
  const finish = ok => {
    clearTimeout(timer);
    returning = null;
    BL.bedroomMedia?.seatConfirmed(ok);
  };
  const resume = same => {
    if (!returning) return;
    if (!same || Date.now() >= deadline) returning.clear(false, same);
    // Only a page that kept a confirmed bag sets "on" for a read.
    else returning.request(-1, true);
  };
  const reportHomes = (now, beds, revision) => {
    const state = BL.net.state;
    if (!state.interiors || !state.selfId || (!state.bedReporter && state.hostId !== state.selfId)) { host = 0; return; }
    if (state.bedReporter && state.bedReporter !== revision) { host = 0; return; }
    let count = 0, changed = false;
    for (let j = 0; j < beds.length; j++) {
      const bed = beds[j];
      if (!bed.personalBunk || bed.bunk || bed.sleeper?.homeBed !== bed) continue;
      if (homes[count] !== bed.restId) changed = true;
      homes[count++] = bed.restId;
    }
    if (changed || count !== homes.length || now >= nextHome || !host) {
      homes.length = count;
      host = state.selfId;
      nextHome = now + 5;
      BL.net.interior({ t: "interior", npc: homes, ...(state.bedReporter ? { beds: revision } : {}) });
    }
  };

  const create = ({ key, revision }, apply, revoke, suspend, study = false) => {
    const taken = new Float64Array(22);
    let ready = false, operate = false, home = false, version = 0, slot = 0, pending = null, held = -1;
    let clock = 0, next = 0, until = 0, inside = false;
    const release = (notify = true) => {
      if (returning === api) finish(false);
      if (notify && (held >= 0 || pending?.i >= 13)) BL.net.interior({ t: "interior", i: -2, key });
      if (held >= 0) taken[held] = 0;
      held = -1;
    };
    const clear = (hidden = false, notify = true) => {
      // Keep only a confirmed beanbag. Forget even an in-flight renewal so
      // the first visible step checks the seat against a fresh snapshot.
      if (!hidden || !study || held !== 17 && held !== 18) {
        release(notify);
        revoke();
      }
      if (ready) suspend();
      pending = null;
      ready = operate = home = false;
      taken.fill(0);
      version = next = 0;
    };
    const allowed = i => ready && (!pending || pending.i < 0 && !pending.after) && (operate || i >= 16 && i < 20) &&
      (i !== 20 || !home) && (!taken[i] || taken[i] === BL.net.state.selfId);
    const request = (i, on, grant) => {
      if (!BL.net.state.interiors || i >= 0 && !allowed(i)) return;
      // A renewal can cross a tap. Keep one intent, then check the refreshed
      // permission and expected state before sending it to the island.
      if (pending) {
        pending.after = { i, on, grant, version, slot };
        return;
      }
      pending = { seq: ++serial, i, grant };
      until = clock + 2;
      BL.net.interior({ t: "interior", key, revision, seq: serial, slot, version, i, on });
    };
    const receive = msg => {
      if (!BL.net.state.interiors) return;
      // A restored layout can keep its public revision but restart at
      // version zero. Only a new read can confirm which claims survived.
      if (msg.refresh) {
        if (returning === api) { clear(); return; }
        if (pending?.i >= 13) release();
        if (ready) suspend();
        pending = null;
        ready = operate = false;
        version = next = 0;
        return;
      }
      if (msg.revision === undefined) { home = msg.home; return; }
      if (msg.revision !== revision) return;
      const reply = msg.seq && msg.seq === pending?.seq ? pending : null;
      if (msg.seq && !reply) return;
      const restore = reply && (!ready || slot !== msg.slot);
      if (reply) {
        pending = null;
        if (msg.denied) { clear(); next = clock + 2; return; }
        // A removed earlier slot can renumber this same revision. Let the
        // authoritative occupancy below decide whether we still hold it.
        if (ready && slot !== msg.slot) version = 0;
        ready = true;
        operate = msg.operate;
        home = msg.home;
        slot = msg.slot;
        next = clock + (reply.i >= 0 && !msg.ok ? .3 : 5);
      }
      if (!ready || msg.slot !== undefined && slot !== msg.slot) return;
      taken.fill(0);
      for (const [i, id] of msg.taken) taken[i] = id;
      if (returning === api) {
        if (Date.now() >= deadline || taken[held] !== BL.net.state.selfId) { clear(); return; }
        finish(true);
        // Background tabs do not receive room updates. Keep the confirmed
        // pose, then read current permissions and occupancy on return.
        if (document.hidden) { clear(true); return; }
      }
      if (held >= 0 && taken[held] !== BL.net.state.selfId) { held = -1; revoke(); }
      const fresh = msg.version >= version;
      if (fresh) version = msg.version;
      apply(fresh ? msg.bits : null, msg.cue, taken, restore);
      const after = reply?.after;
      if (after && after.slot === slot && after.version === version) request(after.i, after.on, after.grant);
      if (reply?.i >= 13 && msg.ok && taken[reply.i] === BL.net.state.selfId) {
        held = reply.i;
        if (!reply.grant()) release();
      }
    };
    const step = (dt, near, within) => {
      clock += dt;
      if (returning === api) {
        if (!near || Date.now() >= deadline) clear();
        return;
      }
      if (within !== inside) {
        inside = within;
        next = 0;
      }
      const away = !near || !BL.net.state.interiors;
      if (away || document.hidden) {
        if (ready || pending || held >= 0) clear(!away);
        return;
      }
      if (pending && clock >= until) clear();
      if (!pending && clock >= next) request(-1, false);
    };
    const dispose = () => {
      clear();
      if (sessions.get(key) === api) sessions.delete(key);
    };
    const api = { step, allowed, request, receive, clear, dispose, release, taken,
      get home() { return home; }, get held() { return held; }, get ready() { return ready; } };
    sessions.set(key, api);
    return api;
  };
  const requestReport = () => { host = 0; };
  BL.bedroomUse = { create, receive, reset, reportHomes, requestReport, hold, resume,
    get recovering() { return !!returning; } };
})();
