// Private caller for the #1484 VoiceReceiver service binding. One instance per receiving connection.
// The host installs committed grants after opt-in and supplies device signalling. No automatic mic,
// provider references, timers between syncs or forwarding of the listener's volume preferences.
import { voiceDelivery } from "./voice-demand.js";

const enabled = env => env.ENVIRONMENT === "staging" && env.VOICE_DEMAND === "1" && !!env.VOICE_RECEIVER;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const positive = n => Number.isSafeInteger(n) && n > 0;
const BUDGET = 32, ATTEMPTS = 4;

export function voiceTransport(env, { preferences, suppress, signal, delay = sleep, now = Date.now }) {
  let current, running = false, stopped = false, traffic, operation, cancel;
  const mapped = new Map();

  // A service restart or another authenticated connection needs a fresh signalling context.
  // A committed move of this connection preserves the receiver's already mapped generations.
  function install({ key, epoch, expiresAt }) {
    if (stopped || !enabled(env) || !positive(key?.id) || !positive(key.generation) || !positive(key.owner) ||
        !key.session || key.zone !== "outside" || !epoch || !positive(expiresAt) || expiresAt <= now()) return false;
    const old = current?.key;
    if (old && (epoch !== current.epoch || key.id !== old.id || key.session !== old.session ||
        key.generation < old.generation || key.generation === old.generation && key.owner !== old.owner)) return false;
    if (old && old.generation === key.generation) {
      if (expiresAt < current.expiresAt) return false;
      current.expiresAt = expiresAt;
    } else {
      const { id, owner, generation, session, zone } = key;
      current = { key: { id, owner, generation, session, zone }, epoch, expiresAt };
      cancel?.();
    }
    return true;
  }

  const live = lease => !!lease && lease === current && !stopped && enabled(env) && lease.expiresAt > now();
  // Calls can outlive the connection. A timeout abandons the result. The next attempt reads actual
  // subscriptions, including the authority's busy and pending flags, before a further mutation.
  async function bounded(lease, start, controller) {
    let timer;
    const deadline = new Promise((_, reject) => {
      cancel = () => {
        reject(new Error("Voice operation expired"));
        controller?.abort();
      };
      timer = setTimeout(cancel, Math.max(0, lease.expiresAt - now()));
    });
    try { return await Promise.race([deadline, start()]); }
    finally { clearTimeout(timer); cancel = null; }
  }
  async function send(lease, op, args) {
    // Reserve one operation for a possible answer to every new offer.
    if (!live(lease) || traffic.calls + (op === "pull" ? 2 : 1) > BUDGET) throw new Error("Voice grant or budget exhausted");
    traffic.calls++;
    if (op === "pull") traffic.pulls++;
    if (op === "drop") traffic.closes++;
    if (op === "answer") traffic.answers++;
    const reply = await bounded(lease, () => env.VOICE_RECEIVER.command({ op, key: lease.key, epoch: lease.epoch, ...args }));
    if (!live(lease)) throw new Error("Superseded receiver");
    if (!reply?.ok) {
      if (reply?.code === "stale" || reply?.code === "disabled") {
        lease.expiresAt = 0;
        return null;
      }
      throw new Error("Voice service unavailable");
    }
    return reply.value;
  }

  const reconcile = voiceDelivery({
    delivery: lease => send(lease, "delivery"),
    pull: (lease, id, version) => send(lease, "pull", { id, version }),
    drop: (lease, id, version) => send(lease, "drop", { id, version }),
    answer: (lease, ticket, sdp) => send(lease, "answer", { ticket, sdp })
  }, { mapped, preferences, suppress, async signal(track) {
    if (!live(operation)) throw new Error("Stale mapping");
    const controller = new AbortController();
    const answer = await bounded(operation, () => signal(track, controller.signal), controller);
    if (!live(operation)) throw new Error("Stale mapping");
    return answer;
  } });

  async function sync() {
    if (!enabled(env)) return { status: "disabled" };
    if (running) return { status: "busy" };
    running = true;
    traffic = { calls: 0, pulls: 0, closes: 0, answers: 0 };
    try {
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        operation = current;
        if (!live(operation)) return { status: "stale", ...traffic };
        const result = await reconcile(operation);
        if (operation !== current) continue;
        if (!live(operation)) return { status: "stale", ...traffic };
        if (traffic.calls >= BUDGET - 1 || attempt === ATTEMPTS - 1 ||
            !["busy", "cleanup", "retry"].includes(result.status)) return { ...result, ...traffic };
        const ms = (50 << attempt) + crypto.getRandomValues(new Uint32Array(1))[0] % 50;
        if (now() + ms >= operation.expiresAt) return { ...result, ...traffic };
        await delay(ms);
      }
      return { status: "retry", ...traffic };
    } finally { running = false; operation = null; }
  }

  // The host revokes through VoiceControl independently. Stopping this ephemeral receiver only
  // fences further device signalling. Server-side expiry still runs if the host never returns.
  return { install, sync, stop() { stopped = true; current = null; mapped.clear(); cancel?.(); } };
}
