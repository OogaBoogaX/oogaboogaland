// Saved account equipment, independent of the built-in cast. Geometry is immutable; a creator's
// new version is an offer, never a silent change to a wearer. Room messages carry appearance, never ownership.
// Beside the hat, a record carries its wardrobe (equipment-wardrobe.js): a choice for each other slot, whose pieces
// arrive in their own same-origin chunk (`wardrobe`, deferred.js) the first time a body on this page wears one.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const HASH = /^[a-f0-9]{64}$/, ITEM = /^[a-z0-9][a-z0-9-]{0,79}$/;
  const EMPTY = Object.freeze({ selection: null, size: 100, revision: 0, declined: null, update: null, wardrobe: null });
  const state = { supported: false, loaded: false, record: EMPTY, busy: false, error: "" };
  const subscribers = new Set(), remotes = new Map(), applied = new WeakMap(), loading = new Map();
  // Everyone the site can seat, several homes of them (docs/movement-ownership.md).
  const SEEN = 1000;
  const READY = Promise.resolve(true), FAILED = Promise.resolve(false), RETRY_MS = [1000, 4000, 15000, 30000];
  let account = 0, epoch = 0, reading = null, geometryEpoch = 0, intent = 0, retryTimer = 0, wardrobeLoad = null, wardrobeRetryAt = 0;
  const WARDROBE = BL.equipmentWardrobe;
  let savedWardrobe = null;
  // The wardrobe as this page knows it: a choice whose item this page has never heard of (a newer deploy's) is the
  // character's own look here, never a reason to refuse the rest.
  const wardrobeOf = (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const out = {};
    for (const id of WARDROBE.WORN) if (Object.hasOwn(value, id)) { try { out[id] = WARDROBE.choice(id, value[id]); } catch { /* not this page's */ } }
    return Object.keys(out).length ? Object.freeze(out) : null;
  };
  const wardrobeReady = (w) => !w || WARDROBE.WORN.every((id) => !w[id] || w[id].item === "none" || w[id].item === "custom" || !!WARDROBE.content(w[id].version));
  // The pieces' chunk, fetched once something worn needs it; a failure waits out the shared retry timer's steps.
  const loadWardrobe = () => {
    if (WARDROBE.seeded || wardrobeLoad || Date.now() < wardrobeRetryAt) return;
    const task = BL.deferred?.load("wardrobe");
    if (!task) return;
    wardrobeLoad = task.then(() => { wardrobeLoad = null; geometryEpoch++; emit(); }, () => { wardrobeLoad = null; wardrobeRetryAt = Date.now() + RETRY_MS[2]; });
  };
  const selection = (s) => s === null || !!s && typeof s === "object" && Object.keys(s).length === 2
    && Object.hasOwn(s, "item") && Object.hasOwn(s, "version") && (s.item === "none" ? s.version === null : ITEM.test(s.item) && HASH.test(s.version));
  const validSize = (value) => Number.isInteger(value) && value >= 80 && value <= 120;
  const sizeOf = (value) => Object.hasOwn(value, "size") ? validSize(value.size) ? value.size : null : 100;
  const validTrip = (r) => r.trip === undefined || Number.isSafeInteger(r.trip) && Math.abs(r.trip) <= r.revision;
  const record = (r) => !!r && selection(r.selection) && Number.isSafeInteger(r.revision) && r.revision >= 0
    && (r.wardrobe === undefined || r.wardrobe === null || typeof r.wardrobe === "object" && !Array.isArray(r.wardrobe))
    && sizeOf(r) !== null
    && (r.declined === null || HASH.test(r.declined)) && (r.update === null || selection(r.update) && r.update.item !== "none"
      && r.selection && r.update.item === r.selection.item && r.update.version !== r.selection.version);
  const emit = () => { notice(); for (const fn of subscribers) fn(state); };
  const adopt = (r, move = 0) => {
    if (!record(r) || r.revision < state.record.revision) return false;
    if (!validTrip(r)) return false;
    // A pet-only save must also carry slots added since this page loaded, even ones it cannot draw.
    savedWardrobe = r.wardrobe || null;
    const live = state.loaded && move && move === r.trip ? move : 0;
    state.loaded = true;
    state.record = { ...r, move: live, size: sizeOf(r), wardrobe: wardrobeOf(r.wardrobe) };
    ensure(r.selection);
    if (!wardrobeReady(state.record.wardrobe)) loadWardrobe();
    scheduleRetry();
    return true;
  };
  const roster = new Map(), remoteTracks = new WeakMap(), away = new Set();
  const wanted = (s) => {
    if (!state.supported) return false;
    const same = (other) => other && other.item === s.item && other.version === s.version;
    if (account && same(state.record.selection)) return true;
    for (const row of remotes.values()) if (same(row.selection)) return true;
    for (const row of roster.values()) if (same(row.selection)) return true;
    return false;
  };
  const scheduleRetry = () => {
    clearTimeout(retryTimer); retryTimer = 0;
    let next = Infinity;
    for (const [version, entry] of loading) {
      if (!wanted(entry.selection)) { loading.delete(version); continue; }
      if (!entry.promise && entry.retryAt) next = Math.min(next, entry.retryAt);
    }
    if (!document.hidden && next !== Infinity) retryTimer = setTimeout(retry, Math.max(0, next - Date.now()));
  };
  const startLoad = (entry) => {
    entry.retryAt = 0;
    const pending = BL.equipmentHats.load(entry.selection.item, entry.selection.version).then(() => {
      geometryEpoch++;
      if (loading.get(entry.selection.version) === entry) loading.delete(entry.selection.version);
      scheduleRetry();
      if (wanted(entry.selection)) emit();
      return true;
    }).catch(() => {
      if (loading.get(entry.selection.version) === entry) {
        entry.promise = null;
        entry.retryAt = Date.now() + RETRY_MS[entry.failures];
        entry.failures = Math.min(entry.failures + 1, RETRY_MS.length - 1);
        scheduleRetry();
      }
      return false;
    });
    entry.promise = pending;
    return pending;
  };
  const retry = () => {
    retryTimer = 0;
    const now = Date.now();
    for (const entry of loading.values()) if (!entry.promise && entry.retryAt <= now && wanted(entry.selection)) startLoad(entry);
    scheduleRetry();
  };
  const ensure = (s, explicit = false) => {
    if (!s || s.item === "none" || BL.equipmentHats.loaded(s.item, s.version)) return READY;
    let entry = loading.get(s.version);
    if (entry) {
      if (entry.promise) return entry.promise;
      if (!explicit && entry.retryAt > Date.now()) return FAILED;
      if (explicit) entry.failures = 0;
    } else {
      // One timer retries only still-selected pins;
      // waiting wearers stay cached, with no per-frame polling or promise allocation.
      if (loading.size >= 128) return FAILED;
      entry = { selection: s, promise: null, failures: 0, retryAt: 0 };
      loading.set(s.version, entry);
    }
    return startLoad(entry);
  };
  const refresh = () => {
    if (!account || !state.supported) return Promise.resolve(false);
    if (reading) return reading;
    const own = epoch;
    const task = (async () => {
      try {
        const response = await fetch("/api/equipment", { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(6000) });
        const data = await response.json();
        if (own !== epoch) return false;
        if (!response.ok || !adopt(data.equipment)) { state.error = "Equipment could not be loaded. Try again."; return false; }
        state.error = "";
        return true;
      } catch { if (own === epoch) state.error = "Equipment could not be loaded. Try again."; return false; }
      finally { if (own === epoch) { reading = null; emit(); } }
    })();
    reading = task;
    return task;
  };
  const write = async (change, revision = state.record.revision) => {
    // A direct choice (including Keep) supersedes any Save still downloading its geometry.
    intent++;
    if (!account || !state.supported || state.busy || revision !== state.record.revision) return false;
    const own = epoch;
    state.busy = true; state.error = ""; emit();
    try {
      const response = await fetch("/api/equipment", { method: "PUT", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ revision, ...change }), signal: AbortSignal.timeout(6000) });
      const data = await response.json();
      if (own !== epoch) return false;
      if (response.status === 409) { adopt(data.equipment); state.error = "Your equipment changed in another tab. Review it and try again."; return false; }
      if (!response.ok || !adopt(data.equipment, change.away !== undefined ? data.equipment?.trip : 0)) { state.error = "Equipment could not be saved. Try again."; return false; }
      return true;
    } catch { if (own === epoch) state.error = "Equipment could not be saved. Try again."; return false; }
    finally { if (own === epoch) { state.busy = false; emit(); } }
  };
  // `wardrobe` (optional) is the whole wardrobe to save beside the hat: a choice for each slot it changes.
  const save = async (s, size, wardrobe) => {
    if (!account || !state.supported || state.busy || !selection(s) || size !== undefined && !validSize(size)) return false;
    // Keep the user's original CAS revision: a late archive must never save over a newer choice.
    const own = epoch, revision = state.record.revision, ticket = ++intent;
    const loaded = await ensure(s, true);
    if (own !== epoch || ticket !== intent || revision !== state.record.revision) return false;
    if (!loaded) { state.error = "This hat could not be loaded. Try again."; emit(); return false; }
    const change = size === undefined ? { selection: s } : { selection: s, size };
    if (wardrobe !== undefined) change.wardrobe = wardrobe;
    return write(change, revision);
  };
  const accept = () => state.record.update ? save(state.record.update) : Promise.resolve(false);
  const decline = () => state.record.update ? write({ decline: state.record.update.version }) : Promise.resolve(false);
  // Only the owner's page can return an older species choice to Original. Capture the choice before
  // looking up a publication or downloading its file. A later save wins, here or in another tab.
  const onPetPublication = (character) => {
    if (!account || !state.supported || state.busy || !state.record.wardrobe?.pet?.species || BL.net.ownCharacter() !== character) return null;
    const own = epoch, ticket = intent, revision = state.record.revision, wardrobe = savedWardrobe;
    return () => {
      if (own !== epoch || ticket !== intent || revision !== state.record.revision || BL.net.ownCharacter()?.handle !== character.handle) return;
      const { pet, ...rest } = wardrobe;
      return write({ wardrobe: Object.keys(rest).length ? rest : null }, revision);
    };
  };
  // A numbered island home can hold 64 players. A venue sends a site-sized snapshot.
  const HOME_SEATS = 64;
  const appearance = row => row && Number.isSafeInteger(row.id) && row.id > 0 && Number.isSafeInteger(row.revision)
    && row.revision >= 0 && validTrip(row) && selection(row.selection) && sizeOf(row) !== null;
  const receive = (msg) => {
    if (!state.supported || !msg || msg.t !== "equipment" && msg.t !== "outside-equipment") return;
    if (msg.kind === "home") { BL.petPresence.receive(msg); return; }
    if (msg.kind === "roster") {
      if (!Array.isArray(msg.away) || msg.away.length > 256 || msg.away.some(name => typeof name !== "string")) return;
      away.clear();
      for (const name of msg.away) away.add(BL.characters.get(name)?.handle || name);
      return;
    }
    if (msg.kind === "snapshot") {
      if (!Array.isArray(msg.rows) || msg.rows.length > (msg.venue === true ? SEEN : HOME_SEATS)) return;
      const next = new Map();
      for (const row of msg.rows) {
        // The shared snapshot includes the recipient. Only the private owner
        // message may change this page's saved wardrobe.
        if (msg.venue === true && row?.id === account) continue;
        if (!appearance(row)) return;
        const old = remotes.get(row.id);
        next.set(row.id, old && old.revision > row.revision ? old : { ...row, size: sizeOf(row), wardrobe: wardrobeOf(row.wardrobe) });
      }
      // A Room's snapshot is of its own players. Those linked from another home come one at a time.
      if (msg.venue !== true) for (const [id, row] of remotes) if (!next.has(id) && BL.net.remotes.get(id)?.outsidePeer) next.set(id, row);
      remotes.clear();
      for (const [id, row] of next) { remotes.set(id, row); ensure(row.selection); if (!wardrobeReady(row.wardrobe)) loadWardrobe(); }
    } else if (msg.kind === "remove") {
      if (Array.isArray(msg.ids) && msg.ids.length <= HOME_SEATS) for (const id of msg.ids) remotes.delete(id);
    } else if (appearance(msg)) {
      if (msg.id === account) {
        if (msg.equipment) adopt(msg.equipment, msg.move);
        else if (msg.revision > state.record.revision) adopt({ selection: msg.selection, size: sizeOf(msg), revision: msg.revision, declined: null, update: null, trip: msg.trip, wardrobe: msg.wardrobe });
      } else {
        const old = remotes.get(msg.id);
        if (!old && remotes.size >= SEEN) for (const id of remotes.keys()) if (!BL.net.remotes.has(id)) remotes.delete(id);
        if ((!old || msg.revision > old.revision) && (old || remotes.size < SEEN)) {
          const row = { ...msg, size: sizeOf(msg), wardrobe: wardrobeOf(msg.wardrobe) };
          remotes.set(msg.id, row); ensure(msg.selection);
          if (!wardrobeReady(row.wardrobe)) loadWardrobe();
        }
      }
    }
    scheduleRetry();
    emit();
  };
  const apply = (cave, value, absent = value?.trip > 0) => {
    if (!cave || !BL.characterEquipment) return;
    // A character published anew from its owner's repository rebuilds this body first (character-live.js), and then
    // everything it wears goes back on.
    const renewed = BL.characterLive?.refresh(cave, true);
    if (cave.traits.filtered) value = null;
    // The repository can change just the pet, leaving the equipment and body untouched.
    const pet = BL.characterLive?.pet?.(cave.traits.baked);
    const old = applied.get(cave);
    // A body still waiting on the wardrobe's chunk asks again once its retry step has passed (`loadWardrobe` keeps it).
    if (!renewed && old && old.value === value && old.absent === absent && old.pet === pet && old.geometryEpoch === geometryEpoch) { if (old.wardrobe) loadWardrobe(); return; }
    BL.petPresence?.apply(cave, value, old?.value, absent);
    // A character published from its owner's repository wears the look kept there, the account's equipment over it.
    const s = value ? value.selection : null, saved = value ? value.wardrobe || null : null;
    const wardrobe = BL.characterWardrobe ? BL.characterWardrobe.compose(cave, saved, pet) : saved;
    if (!wardrobeReady(wardrobe)) {
      applied.set(cave, { value, pet, absent, geometryEpoch, pending: true, wardrobe: true });
      loadWardrobe(); return;
    }
    if (s && s.item !== "none" && !BL.equipmentHats.loaded(s.item, s.version)) {
      // A pending choice waits on the shared retry timer. Only installed geometry advances
      // the epoch and lets this same wearer try again; failed reads never wake the frame loop.
      applied.set(cave, { value, pet, absent, geometryEpoch, pending: true });
      ensure(s); return;
    }
    // A saved look can come from an older page. Fall back to the original body or
    // head on refusal, just as a viewer who first meets this player now would.
    if (BL.characterWardrobe?.apply(cave, wardrobe) === false)
      BL.characterWardrobe.apply(cave, BL.characterWardrobe.compose(cave, null, pet));
    if (BL.characterEquipment.apply(cave, s, value ? value.size : 100, true) === false) BL.characterEquipment.clear(cave);
    if (cave.petAway && cave.pet) cave.pet.node.visible = false;
    applied.set(cave, { value, pet, absent, geometryEpoch, pending: false });
  };
  const applyLocal = (cave) => apply(cave, account && state.supported ? state.record : EMPTY);
  // A body can be in view before its equipment arrives, or across a room boundary.
  // Its follower and its roster ghost must agree. A live recall beats an older roster.
  const absentFor = (name, live) => live ? live.trip > 0 : away.has(name);
  const petAway = (name, id) => absentFor(name, id === account ? state.record : remotes.get(id));
  const applyRemote = (cave, id, track) => {
    const value = remotes.get(id);
    if (track && remoteTracks.get(track) !== id) remoteTracks.set(track, id);
    apply(cave, value || EMPTY, absentFor(cave.traits.name, value));
  };
  // The hub restores real geometry before the crew steps. Change the track
  // there, never while its translucent meshes are in place after a draw.
  const applyRoster = cave => {
    const saved = roster.get(cave.traits.name);
    const live = cave.localBody && account && state.supported ? state.record
      : cave.ghostTrack && remotes.get(remoteTracks.get(cave));
    const value = live || saved;
    const absent = absentFor(cave.traits.name, live);
    if (value || absent || applied.has(cave) || BL.characterLive?.pet?.(cave.traits.baked)) apply(cave, value || EMPTY, absent);
    if (!cave.ghostTrack && remoteTracks.has(cave)) remoteTracks.delete(cave);
  };
  // Only the hub with separate bodies needs offline appearances. The poll
  // also catches a Studio save when there is no live body in this room.
  const watchRoster = () => {
    let stopped = false, pending = false, askAt = 0;
    const read = async () => {
      if (pending || document.hidden || BL.net.idle || !BL.net.state.characterRepos || !state.supported) return;
      pending = true;
      try {
        // The island's room reads them once for everyone in it (room-feeds.js). Without it this page asks, less often.
        let looks = await BL.roomFeeds?.read("worn", 22500);
        if (!looks) {
          // The room can take seconds to answer: ask the Worker only while the island is still up.
          if (stopped || !enabled || Date.now() < askAt) return;
          const reply = await fetch("/api/characters/published?worn=1", { signal: AbortSignal.timeout(10000) });
          if (!reply.ok) return;
          looks = await reply.json();
          askAt = Date.now() + 110000;
        }
        const { worn } = looks;
        if (stopped || !enabled || !Array.isArray(worn) || worn.length > 256) return;
        const next = new Map();
        for (const row of worn) {
          if (!row || typeof row.handle !== "string" || !selection(row.selection) || sizeOf(row) === null) return;
          const old = roster.get(row.handle), wardrobe = wardrobeOf(row.wardrobe);
          const same = old && old.size === row.size && old.selection?.item === row.selection?.item
            && old.selection?.version === row.selection?.version && WARDROBE.key(old.wardrobe) === WARDROBE.key(wardrobe);
          next.set(row.handle, same ? old : { selection: row.selection, size: row.size, wardrobe });
        }
        roster.clear();
        for (const [name, value] of next) roster.set(name, value);
        scheduleRetry();
      } catch { /* Keep the last good appearance until the next read. */ }
      finally { pending = false; }
    };
    let enabled = false;
    const listen = () => {
      const on = !!BL.net.state.characterRepos && state.supported;
      if (on && !enabled) { askAt = 0; read(); }
      if (!on) roster.clear();
      enabled = on;
    };
    const off = BL.net.subscribe(listen), timer = setInterval(read, 30000);
    listen();
    return () => { stopped = true; off(); clearInterval(timer); roster.clear(); scheduleRetry(); };
  };
  const clear = (cave) => { cave.petAway = false; applied.delete(cave); BL.characterWardrobe?.clear(cave); BL.characterEquipment?.apply(cave, null); };
  const notice = () => {
    const box = document.getElementById("equipment-update");
    if (!box) return;
    const update = state.record.update;
    box.hidden = !account || !state.supported || !update;
    if (!update) return;
    const item = BL.equipmentHats.items.find((entry) => entry.id === update.item);
    document.getElementById("equipment-update-text").textContent = `${item ? item.label : "Your hat"} has been updated by its creator. Keep this version or wear the update.`;
    document.getElementById("equipment-update-status").textContent = state.error || (state.busy ? "Saving…" : "");
    document.getElementById("equipment-accept").disabled = document.getElementById("equipment-decline").disabled = state.busy;
  };
  document.getElementById("equipment-accept")?.addEventListener("click", accept);
  document.getElementById("equipment-decline")?.addEventListener("click", decline);
  document.addEventListener("visibilitychange", () => {
    scheduleRetry();
    if (!document.hidden && account && state.supported) { geometryEpoch++; refresh(); }
  });
  BL.net.subscribe((net) => {
    const id = net.me ? net.me.id : 0, supported = net.equipment === true;
    if (id !== account || supported !== state.supported) {
      account = id; epoch++; intent++; reading = null;
      BL.petPresence?.reset(); state.loaded = false;
      state.supported = supported; state.record = EMPTY; savedWardrobe = null; state.busy = false; state.error = "";
      away.clear(); remotes.clear(); loading.clear(); clearTimeout(retryTimer); retryTimer = 0; emit();
      if (account && supported) refresh();
    }
  });
  BL.equipment = { state, setAway: away => write({ away }), petAway, refresh, save, accept, decline, receive, onPetPublication, applyLocal, applyRemote, watchRoster, applyRoster, clear, wardrobeReady, loadWardrobe: () => { wardrobeRetryAt = 0; loadWardrobe(); return wardrobeLoad; },
    subscribe: (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); } };
})();
