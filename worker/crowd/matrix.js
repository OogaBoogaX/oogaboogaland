// Private voice campaign. Publisher slots are the controller's contiguous
// prefix. In the linked case pair five of them with five listeners per group.
export const BATCH = 32;
const scenarios = { quiet: 20, social: 80, busy: 120, announcement: 1, linked: 100, all: 200 };
// The small profile rotates two publishers. The six full-size scenarios
// retain their exact 200-receiver contracts.
const small = n => [2, 4, 8, 16, 32, 48, 64, 80, 100].includes(n);
const units = ["frames", "bytes", "micros"];

export function mediaGrant(plan, media) {
  const pilot = media?.scenario === "phase-b";
  if (pilot ? !small(plan.players) || plan.publishers !== 2 || media.continuous !== true :
      plan.players !== 200 || typeof media?.scenario !== "string" ||
      !Object.hasOwn(scenarios, media.scenario) || scenarios[media.scenario] !== plan.publishers) return null;
  if (!units.every(k => Number.isSafeInteger(media.unit?.[k]) && media.unit[k] > 0 &&
        media.unit[k] <= plan.limit[k])) return null;
  const { frames, bytes, micros } = media.unit;
  return { scenario: media.scenario, ...(pilot ? { players: plan.players } : {}), unit: { frames, bytes, micros },
    ...(media.continuous === true ? { continuous: true } : {}) };
}

export function mediaPlan(media, slot) {
  const pilot = media?.scenario === "phase-b";
  if (!Number.isInteger(slot) || slot < 0 || (pilot ? !small(media.players) || slot >= media.players :
      slot >= 200 || !Object.hasOwn(scenarios, media?.scenario))) return null;
  const count = pilot ? 2 : scenarios[media.scenario], linked = media.scenario === "linked";
  const start = linked ? Math.floor(slot % 100 / 5) * 5 : 0;
  const publish = slot < count, listen = [];
  for (let n = start; n < (linked ? start + 5 : count); n++) if (n !== slot) listen.push(n);
  // Include one full peer allowance for every receiver batch and the sender.
  const peers = Number(publish) + Math.ceil(listen.length / BATCH);
  const reserve = {};
  for (const k of units) reserve[k] = media.unit[k] * peers;
  // The small profile's listeners open their own transports beside the two
  // senders. In the full matrix 1,400 of them would queue ahead of its senders.
  return { publish, listen, reserve, ...(media.continuous === true ? { continuous: true } : {}),
    ...(pilot ? { early: true } : {}) };
}

// Private controller RPC. Burn the right to open this set of peers once per
// serial, even on a lost response. The broker checks again around negotiation.
export function mediaAuthority(state, request, claim, now) {
  const { plan, slots, media } = state, { slot, machine, serial, until, sources } = request;
  if (!media || state.reason || state.phase === "drain" || !state.monitor?.samples ||
      request.run !== plan.run || !Number.isInteger(machine) || machine < 0 || machine >= plan.machines) return null;
  const lease = slots[machine], config = mediaPlan(media, slot);
  if (!config || !lease || lease.serial !== serial || lease.until !== until || now >= until || now < lease.issued ||
      slot < Math.floor(machine * plan.players / plan.machines) ||
      slot >= Math.floor((machine + 1) * plan.players / plan.machines) ||
      lease.proofs?.[slot] !== null) return null;
  if (claim) {
    if (lease.audio?.[slot] || !units.every(k => Number.isSafeInteger(config.reserve[k]) &&
        config.reserve[k] <= lease.limit[k] - (lease.mediaCost?.[k] || 0))) return null;
    (lease.audio ??= {})[slot] = true;
    lease.mediaCost ??= { frames: 0, bytes: 0, micros: 0 };
    for (const k of units) lease.mediaCost[k] += config.reserve[k];
    return config;
  }
  if (!lease.audio?.[slot] || !Array.isArray(sources) || sources.length > BATCH) return null;
  const seen = new Set();
  for (const source of sources) {
    const id = source?.slot;
    if (!config.listen.includes(id) || seen.has(id)) return null;
    seen.add(id);
    const other = slots[Math.ceil((id + 1) * plan.machines / plan.players) - 1];
    if (!other?.audio?.[id] || other.serial !== source.serial || now >= other.until) return null;
  }
  return true;
}

// A complete, unchanged matrix means every permitted source is in the same
// renewal. Charge all assigned slots in one controller operation or none at all.
// The broker names its round. The same round again is checked like a verification
// and charges nothing, whichever of its two sends arrived first.
export function renewMatrix(state, request, now) {
  if (!state.media?.continuous || !Array.isArray(request.keys) || request.keys.length !== state.plan.players ||
      state.slots.some(s => !s)) return null;
  const slots = state.slots.map(s => ({ ...s, audio: { ...s.audio }, mediaCost: s.mediaCost && { ...s.mediaCost } }));
  const next = { ...state, slots };
  const claim = !request.verify && (!request.round || request.round !== state.mediaRound);
  for (let i = 0; i < state.plan.players; i++) {
    const key = request.keys[i];
    if (key?.slot !== i || !mediaAuthority(next, { ...key, sources: [] }, claim, now)) return null;
  }
  if (claim) {
    state.slots = slots;
    state.mediaRound = request.round;
  }
  return true;
}
