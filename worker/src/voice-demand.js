// Receiver demand for #1489. The trusted authority owns grants and provider references. The caller
// supplies only synthetic preference projections in the current pilot. No persistence or public route.

export const RECEIVER_LIMIT = 64;
const whole = (n) => Number.isSafeInteger(n) && n >= 0;
const valid = (ok, what) => { if (!ok) throw new TypeError(what); };

// Accept signed publication generations (the OC bridge uses negative ones). Collapse overlap only
// for the same publication. A conflicted assignment needs a fresh authority snapshot.
function publications(rows) {
  const byId = new Map();
  for (const row of rows) {
    valid(whole(row.id) && row.id > 0 && Number.isSafeInteger(row.gen), "invalid voice assignment");
    const old = byId.get(row.id);
    valid(!old || old.gen === row.gen, "conflicting publication generations");
    if (!old) byId.set(row.id, row);
  }
  return byId;
}

// Caller supplies current eligibility and current subscriptions, never the roster. Only the caller
// keeps ids. Re-read both after each asynchronous close or pull before exposing a new track.
export function receivePlan(eligible, subscriptions, preferences, suppress = false) {
  const wanted = publications(eligible), active = publications(subscriptions);
  const close = [], pull = [], keep = [];
  let withheld = 0;
  for (const [id, s] of active) if (wanted.get(id)?.gen !== s.gen) close.push(id);
  for (const [id, source] of wanted) {
    const p = preferences.get(id);
    const present = active.get(id)?.gen === source.gen;
    if (suppress === true && (p?.muted === true || p?.volume === 0)) {
      withheld++;
      if (present) close.push(id);
    } else if (present) keep.push(id);
    else pull.push(id);
  }
  const demand = wanted.size - withheld;
  return { eligible: wanted.size, demand, withheld, close, pull, keep,
    capacityExceeded: demand > RECEIVER_LIMIT, allEligibleExceedLimit: wanted.size > RECEIVER_LIMIT };
}

// Bind once per receiver. The host supplies the authenticated assignment key separately on each sync.
// Read preferences and the rollback switch anew after every await. The signalling hook answers an
// offer or maps a confirmed MID, never enables playback. Playback must still obey local controls.
// Failed or stale operations return control to the host for bounded backoff, never loop on provider errors.
export function voiceDelivery(authority, { preferences, suppress, signal, mapped }) {
  let running = false;
  return async function sync(key) {
    if (running) return { status: "busy" };
    running = true;
    let pulls = 0, closes = 0, answers = 0;
    const result = status => ({ status, pulls, closes, answers });
    try {
      for (;;) {
        const state = await authority.delivery(key);
        if (!state) return result("stale");
        if (state.pending) return result("busy");
        if (state.closing) return result("cleanup");
        const plan = receivePlan(state.eligible, state.subscriptions, preferences(), suppress());
        if (mapped) {
          // A remote pull can succeed even when its reply is lost. Rebuild only unmapped slots.
          const active = publications(state.subscriptions);
          for (const [id, gen] of mapped) if (active.get(id)?.gen !== gen) mapped.delete(id);
          for (const id of plan.keep) if (mapped.get(id) !== active.get(id).gen) plan.close.push(id);
        }
        const summary = { eligible: plan.eligible, demand: plan.demand, withheld: plan.withheld,
          allEligibleExceedLimit: plan.allEligibleExceedLimit };
        // A stale grant or generation closes before any replacement. Never partially populate an
        // over-capacity plan with the first 64 names. Preserve authorized existing tracks.
        if (!plan.close.length && plan.capacityExceeded) return { ...result("capacity"), ...summary };
        if (!plan.close.length && !plan.pull.length) return { ...result("ready"), ...summary };
        // Enough work to replace the entire receiver once. A continuously changing plan must yield.
        if (pulls + closes >= RECEIVER_LIMIT * 2) return result("retry");
        if (plan.close.length) {
          const id = plan.close[0], row = state.subscriptions.find(s => s.id === id);
          closes++;
          if (!await authority.drop(key, id, row.gen)) return result("retry");
          mapped?.delete(id);
          continue;
        }
        const id = plan.pull[0], row = state.eligible.find(s => s.id === id);
        pulls++;
        const track = await authority.pull(key, id, row.gen);
        if (!track || track.id !== id || track.version !== row.gen) return result("retry");
        let sdp;
        try { sdp = await signal({ id, gen: row.gen, mid: track.mid, offer: track.offer?.sdp }); }
        catch {
          // A failed mapping cannot count as delivered. An outstanding offer is fenced by the
          // coordinator's deadline. A confirmed, unmapped track can be closed immediately.
          if (!track.offer) {
            closes++;
            await authority.drop(key, id, row.gen);
          }
          return result("retry");
        }
        if (track.offer) {
          answers++;
          if (!await authority.answer(key, track.offer.ticket, sdp)) return result("retry");
        }
        mapped?.set(id, row.gen);
      }
    } catch {
      // Never copy provider errors, assignment keys, SDP or per-listener preferences to reports.
      return result("retry");
    } finally { running = false; }
  };
}
