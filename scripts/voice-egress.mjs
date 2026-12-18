// Offline voice experiment (#1489). No browser hooks, storage, network access or SFU credentials.
// Only the server chooses eligibility. The experiment can subtract a listener's explicitly silenced
// tracks from receive demand, never add one or change microphone gating, range, permission or bitrate.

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

// Exclude self only when that receiver also publishes. This models the entire graph even when a
// receiver cannot accept it. Rate is a caller-supplied sensitivity, never a browser or provider reading.
export function deliveryModel({ publishers, receivers, both, kbps, seconds }) {
  valid(whole(publishers) && whole(receivers) && whole(both) && both <= Math.min(publishers, receivers), "invalid participant counts");
  valid(Number.isFinite(kbps) && kbps > 0 && Number.isFinite(seconds) && seconds > 0, "invalid delivery assumptions");
  const subscriptions = publishers * receivers - both;
  const peak = receivers ? publishers - Number(both === receivers) : 0;
  const gb = subscriptions * kbps * seconds / 8000000;
  valid(whole(subscriptions) && Number.isFinite(gb), "unsafe delivery estimate");
  return { subscriptions, peak, capacityExceeded: peak > RECEIVER_LIMIT, modeledGB: gb };
}

// One exclusive reason per interval. Delivery context is a separate breakdown and overlaps reasons.
// Linked voices bypass range. A publisher's mute, a duel or distance never drives receivePlan.
function reason(s) {
  if (!s.eligible) return "ineligible";
  if (s.locallyMuted) return "localMute";
  if (s.volume === 0) return "zeroVolume";
  if (s.duelMuted) return "duel";
  if (s.publisherMuted) return "publisherMute";
  if (s.outOfRange && !s.linked) return "range";
  if (s.speech) return "speech";
  return "quiet";
}
const context = (s) => s.linked ? "linked" : s.oc ? "oc" : s.venue ? "venue" : "local";
const bucket = () => ({ trackMs: 0, eligibleMs: 0, subscribedMs: 0, arrivingMs: 0, audibleMs: 0, speechMs: 0,
  payloadBytes: 0, headerBytes: 0, missingHeadersMs: 0 });

// before and after are projections of inbound RTP stats for the SAME stream. Never retain stats objects.
// A restart or a reset needs a new baseline. Missing optional counters stay unknown, never implied zero.
function delta(first, last, name) {
  if (!whole(first?.[name]) || !whole(last?.[name]) || last[name] < first[name]) return null;
  return last[name] - first[name];
}

// One instance per synthetic run. Split an interval on preference, permission, publication or speech
// changes. The harness classifies synthetic speech and audible output independently of RTP arrival.
export function egressWindow({ start, end, publishers, receivers }) {
  valid(whole(start) && whole(end) && end > start && whole(publishers) && whole(receivers), "invalid window");
  const total = bucket(), reasons = {}, contexts = {};
  let invalidMs = 0, forbiddenMs = 0, forbiddenTrafficMs = 0, missingSpeechMs = 0, duplicateMs = 0;
  let received = 0, lost = 0, concealed = 0, lossMs = 0, concealMs = 0, maxJitter = null;

  function observe(state, before, after) {
    const ms = state.ms;
    valid(whole(ms) && ms > 0 && ms <= end - start, "invalid interval");
    for (const key of ["eligible", "subscribed", "audible", "speech"]) valid(typeof state[key] === "boolean", "missing " + key);
    const why = reason(state), where = context(state);
    if (state.audible && !state.eligible) forbiddenMs += ms;
    if (state.duplicate) duplicateMs += ms;
    if (why === "speech" && !state.audible) missingSpeechMs += ms;
    const observed = state.subscribed || before != null || after != null;
    const payload = observed ? delta(before, after, "bytesReceived") : 0;
    const headers = observed ? delta(before, after, "headerBytesReceived") : 0;
    if (payload === null || (observed && (before?.ssrc !== after?.ssrc || before?.id !== after?.id))) {
      invalidMs += ms;
      return;
    }
    if (observed) {
      if (payload && !state.eligible) forbiddenTrafficMs += ms;
      const rx = delta(before, after, "packetsReceived"), dropped = delta(before, after, "packetsLost");
      const hidden = delta(before, after, "concealedSamples");
      if (rx !== null && dropped !== null) { received += rx; lost += dropped; lossMs += ms; }
      if (hidden !== null) { concealed += hidden; concealMs += ms; }
      if (Number.isFinite(after.jitter) && after.jitter >= 0) maxJitter = Math.max(maxJitter || 0, after.jitter);
    }
    for (const b of [total, reasons[why] ??= bucket(), contexts[where] ??= bucket()]) {
      b.trackMs += ms;
      if (state.eligible) b.eligibleMs += ms;
      if (state.subscribed) b.subscribedMs += ms;
      if (payload) b.arrivingMs += ms;
      if (state.audible) b.audibleMs += ms;
      if (state.speech) b.speechMs += ms;
      b.payloadBytes += payload;
      if (headers === null) b.missingHeadersMs += ms;
      else b.headerBytes += headers;
    }
  }

  function report(provider = null) {
    if (provider) valid(provider.start === start && provider.end === end && whole(provider.bytes), "provider window mismatch");
    const rtpBytes = !total.trackMs || invalidMs || total.missingHeadersMs ? null : total.payloadBytes + total.headerBytes;
    const result = { start, end, publishers, receivers, total, reasons, contexts, invalidMs, forbiddenMs, forbiddenTrafficMs, missingSpeechMs, duplicateMs,
      rtpBytes, rtpKbps: rtpBytes === null ? null : rtpBytes * 8 / (end - start),
      lossFraction: received + lost ? lost / (received + lost) : null, lossMs,
      concealedSamples: concealMs ? concealed : null, concealMs, maxJitterSeconds: maxJitter,
      providerBytes: provider?.bytes ?? null, providerMinusRtpBytes: provider && rtpBytes !== null ? provider.bytes - rtpBytes : null };
    return structuredClone(result);
  }

  return { observe, report };
}
