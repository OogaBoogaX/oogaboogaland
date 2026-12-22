// One private full-duplex link per synthetic browser. No listener, URL,
// service token, SFU app secret, provider ID or generic RPC dispatcher.
import { fixtureMedia } from "./media.js";

const signaling = ["begin", "publish", "ready", "pull", "accept", "renew", "close"];
function channel(ws, handlers, dispose) {
  let next = 0, seen = 0, ended = false, busy = 0;
  const pending = new Map();
  function stop() {
    if (ended) return;
    ended = true;
    for (const reply of pending.values()) reply(null);
    pending.clear();
    dispose();
    try { ws.close(1000, "finished"); } catch { /* already closed */ }
  }
  function send(row) {
    if (ended) return;
    try {
      const text = JSON.stringify(row);
      if (text.length > 150000 || ws.bufferedAmount > 1048576) stop();
      else ws.send(text);
    } catch { stop(); }
  }
  function call(op, ...args) {
    if (ended || pending.size >= 16) { stop(); return Promise.resolve(null); }
    const id = ++next;
    return new Promise(resolve => {
      const timer = setTimeout(stop, 8000);
      pending.set(id, value => { clearTimeout(timer); resolve(value); });
      send({ id, op, args });
    });
  }
  ws.addEventListener("message", async ({ data }) => {
    if (ended) return;
    try {
      if (typeof data !== "string" || data.length > 150000) return stop();
      const q = JSON.parse(data);
      if (q.reply !== undefined) {
        const accept = pending.get(q.reply);
        if (!accept) return stop();
        pending.delete(q.reply);
        accept(q.value);
      } else {
        if (!Number.isSafeInteger(q.id) || q.id !== ++seen || typeof q.op !== "string" ||
            !Object.hasOwn(handlers, q.op) || !Array.isArray(q.args) || q.args.length > 3 || busy >= 16) return stop();
        busy++;
        const value = await handlers[q.op](...q.args);
        busy--;
        send({ reply: q.id, value: value ?? null });
      }
    } catch { stop(); }
  });
  ws.addEventListener("close", stop);
  ws.addEventListener("error", stop);
  ws.accept?.();
  return { call, stop };
}

// In the trusted coordinator. Precharge the real meter before every open
// or renewal. The slot cannot forward another slot's request to the broker.
export function browserLink(ws, lost) {
  let broker, signal;
  const handlers = Object.fromEntries(signaling.map(op => [op, (...args) => broker[op](...args)]));
  handlers.clock = () => Date.now();
  const { call, stop } = channel(ws, handlers, lost);
  return {
    stop,
    async open(lease, meter, slot, options) {
      if (broker || !options.continuous || !meter.take(slot, options.publish, options.reserve)) return null;
      broker = options.broker;
      const { publish, listen, reserve, speech = false, pilot = false } = options;
      const attach = budget => {
        signal = budget.signal;
        if (signal.aborted) return false;
        signal.addEventListener("abort", stop, { once: true });
        return true;
      };
      const key = l => ({ run: l.run, serial: l.serial, machine: l.machine, issued: l.issued, until: l.until });
      if (!attach(meter) || await call("open", key(lease), slot,
        { publish, listen, reserve, speech, continuous: true, pilot }) !== true) return null;
      return { close: stop, subscribe: defer => call("subscribe", defer === true), prime: () => call("prime"),
        speak: on => call("speak", on),
        sample: expected => call("sample", expected), rtpBytes: () => call("rtpBytes"),
        observe: expected => call("observe", expected),
        async prepare() {
          if (await call("prepare") !== true || signal.aborted) return false;
          signal.removeEventListener("abort", stop);
          return true;
        },
        renew(next, budget) {
          return attach(budget) && budget.take(slot, publish, reserve) && call("renew", key(next));
        }
      };
    }
  };
}

// Import on a dedicated, already activated browser page. The trusted host
// supplies a one-slot tunnel. No client can provision a peer by itself.
export function browserAgent(ws, factory = fixtureMedia) {
  let handle, timer, used = false;
  const local = new AbortController();
  async function meter(lease) {
    // The supervisor reads its clock after we send. Charge the entire
    // round trip against the remaining slice. Keep the broker's exact
    // expiry on the wire and only ever bring our local cutoff forward.
    const { issued, until } = lease;
    if (!Number.isSafeInteger(issued) || !Number.isSafeInteger(until) ||
        until <= issued || until - issued > 10000) throw new Error("Invalid slice");
    const sent = Date.now(), server = await call("clock");
    if (!Number.isSafeInteger(server) || server < issued || server >= until) throw new Error("Expired slot");
    const deadline = Math.min(until, sent + (until - server));
    const ms = deadline - Date.now();
    if (local.signal.aborted || !Number.isSafeInteger(ms) || ms <= 0 || ms > 10000) throw new Error("Expired slot");
    clearTimeout(timer);
    timer = setTimeout(stop, ms);
    let used = false;
    return { signal: local.signal, deadline, take() { if (used || local.signal.aborted) return false; used = true; return true; } };
  }
  const { call, stop } = channel(ws, {
    async open(lease, slot, options) {
      if (used) return false;
      used = true;
      const broker = { environment: "crowd-staging", protocol: "isolated-sfu-v1" };
      for (const op of signaling) broker[op] = (...args) => call(op, ...args);
      handle = await factory(lease, await meter(lease), slot, { ...options, broker });
      return !!handle;
    },
    subscribe: defer => handle.subscribe(defer),
    prime: () => handle.prime(),
    sample: expected => handle.sample(expected),
    async observe(expected) {
      const row = handle.sample(expected);
      const bytes = await handle.rtpBytes(row, expected);
      return [row, bytes];
    },
    speak: on => handle.speak(on),
    rtpBytes: () => handle.rtpBytes(),
    prepare: () => handle.prepare(),
    renew: async next => handle.renew(next, await meter(next))
  }, () => {
    clearTimeout(timer);
    local.abort();
    handle?.close();
  });
  return stop;
}
