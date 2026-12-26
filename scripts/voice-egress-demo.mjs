// node scripts/voice-egress-demo.mjs — deterministic counter fixtures, no codec, device, network or live voices.
// Exercise one receiver through three preference changes. The mock closes and opens immediately.
import { deliveryModel, egressWindow, receivePlan } from "./voice-egress.mjs";

const sources = [
  { id: 1, gen: 1, speech: true },
  { id: 2, gen: 1, speech: true, linked: true, outOfRange: true },
  { id: 3, gen: -1, speech: true, oc: true },
  { id: 4, gen: 1, speech: true, venue: true, duelMuted: true },
  { id: 5, gen: 1, speech: false, publisherMuted: true },
  { id: 6, gen: 1, speech: true, outOfRange: true },
  { id: 7, gen: 1, speech: false },
];

function run(suppress) {
  const sample = egressWindow({ start: 0, end: 4000, publishers: sources.length, receivers: 1 });
  const active = new Map(), preferences = new Map();
  let closeBatches = 0, pullBatches = 0;
  for (let second = 0; second < 4; second++) {
    if (second === 1) {
      preferences.set(1, { muted: true });
      preferences.set(3, { volume: 0 });
    }
    if (second === 2) preferences.delete(1);
    if (second === 3) preferences.delete(3);
    const plan = receivePlan(sources, active.values(), preferences, suppress);
    if (plan.capacityExceeded) throw new Error("fixture exceeds receiver capacity");
    if (plan.close.length) closeBatches++;
    if (plan.pull.length) pullBatches++;
    for (const id of plan.close) active.delete(id);
    for (const id of plan.pull) active.set(id, sources.find((s) => s.id === id));
    for (const s of sources) {
      const pref = preferences.get(s.id), subscribed = active.has(s.id);
      const audible = subscribed && s.speech && !pref?.muted && pref?.volume !== 0 && !s.duelMuted && (!s.outOfRange || s.linked === true);
      // Fabricated baseline increments deliberately include some traffic for quiet or publisher-muted sources.
      const before = subscribed ? { bytesReceived: 0, headerBytesReceived: 0 } : null;
      const after = subscribed ? { bytesReceived: s.speech ? 6000 : 300, headerBytesReceived: 600 } : null;
      sample.observe({ ...s, ms: 1000, eligible: true, subscribed, audible, locallyMuted: pref?.muted, volume: pref?.volume }, before, after);
    }
  }
  const report = sample.report();
  return { ...report.total, rtpBytes: report.rtpBytes, missingSpeechMs: report.missingSpeechMs, pullBatches, closeBatches };
}

const control = run(false), candidate = run(true);
console.log(JSON.stringify({
  evidence: "Fabricated counters and immediate mock delivery. No measured savings or audio quality results.",
  control, candidate, simulatedByteDifference: control.rtpBytes - candidate.rtpBytes,
  allToAllAt48KbpsForOneHour: deliveryModel({ publishers: 200, receivers: 200, both: 200, kbps: 48, seconds: 3600 }),
}, null, 2));
