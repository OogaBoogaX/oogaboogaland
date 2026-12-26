// One private full-duplex link per synthetic browser. No listener, URL,
// service token, SFU app secret, provider ID or generic RPC dispatcher.
import { fixtureMedia } from "./media.js";

// The two connections of one link, used like a single socket. In series 55
// the provider ended one connection of sixteen and the case with it. Every
// message goes out on both, numbered. The first copy counts and the second is
// dropped, so losing one connection costs no message and no time. Losing the
// last one closes the pair. So does the other side hanging up on either.
// Nothing that a lost one still brings counts, not even a hang-up.
export class WirePair extends EventTarget {
  #wires = new Set();
  #sent = 0;
  #taken = 0;
  #closed = false;
  get size() { return this.#wires.size; }
  // Add both before the first message.
  add(ws) {
    let last = 0;
    this.#wires.add(ws);
    ws.addEventListener("message", ({ data }) => {
      if (!this.#wires.has(ws)) return;
      // A connection keeps its order, so each carries every number in turn.
      const space = typeof data === "string" ? data.indexOf(" ") : -1;
      if (space < 0 || data.slice(0, space) !== String(++last)) return this.close();
      if (last <= this.#taken) return;
      this.#taken = last;
      this.dispatchEvent(new MessageEvent("message", { data: data.slice(space + 1) }));
    });
    ws.addEventListener("close", ({ code, reason }) =>
      code === 1000 && reason === "finished" && this.#wires.has(ws) ? this.close() : this.#lose(ws));
    ws.addEventListener("error", () => this.#lose(ws));
    ws.accept?.();
  }
  send(text) {
    const row = ++this.#sent + " " + text;
    for (const ws of this.#wires) {
      // One that has stalled would queue every message until the run ends.
      if (ws.bufferedAmount > 1048576) { this.#lose(ws); continue; }
      try { ws.send(row); } catch { this.#lose(ws); }
    }
  }
  #lose(ws) {
    if (!this.#wires.delete(ws)) return;
    try { ws.close(); } catch { /* already closed */ }
    if (!this.#wires.size) this.close();
  }
  close() {
    if (this.#closed) return;
    this.#closed = true;
    for (const ws of this.#wires) {
      try { ws.close(1000, "finished"); } catch { /* already closed */ }
    }
    this.#wires.clear();
    this.dispatchEvent(new Event("close"));
  }
}

const signaling = ["begin", "publish", "ready", "pull", "accept", "close"];
function validSlice({ issued, until }) {
  return Number.isSafeInteger(issued) && Number.isSafeInteger(until) && issued < until && until - issued <= 10000;
}
function ticket(l, slot) {
  return { run: l.run, machine: l.machine, serial: l.serial, until: l.until, slot };
}
function matches(k, l, slot) {
  return k?.slot === slot && k.run === l.run && k.machine === l.machine && k.serial === l.serial && k.until === l.until;
}
function channel(ws, handlers, dispose, stamp) {
  let next = 0, seen = 0, ended = false, busy = 0, lead;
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
      if (text.length > 150000) stop();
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
        // The page read its clock before sending. Ours on receipt, rounded
        // up, can only overstate how far we lead it, whatever the trip took.
        lead = Number.isSafeInteger(q.at) ? Date.now() + 1 - q.at : undefined;
        accept(q.value);
      } else {
        if (!Number.isSafeInteger(q.id) || q.id !== ++seen || typeof q.op !== "string" ||
            !Object.hasOwn(handlers, q.op) || !Array.isArray(q.args) || q.args.length > 3 || busy >= 16) return stop();
        busy++;
        const value = await handlers[q.op](...q.args);
        busy--;
        send({ reply: q.id, value: value ?? null, at: stamp?.() });
      }
    } catch { stop(); }
  });
  ws.addEventListener("close", stop);
  ws.addEventListener("error", stop);
  ws.accept?.();
  return { call, stop, lead: () => lead };
}

// In the trusted coordinator. Precharge the real meter before every open
// or renewal. The slot cannot forward another slot's request to the broker.
export function browserLink(ws, lost) {
  let broker, signal, gone = false;
  const handlers = Object.fromEntries(signaling.map(op => [op, (...args) => broker[op](...args)]));
  handlers.clock = () => Date.now();
  handlers.close = q => { gone = true; return broker.close(q); };
  const { call, stop, lead } = channel(ws, handlers, () => { gone = true; lost(); });
  return {
    stop, wires: ws,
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
      let prepared = false, joining = false;
      return { close: stop, prime: () => call("prime"),
        async subscribe(defer) {
          joining = true;
          const joined = await call("subscribe", defer === true);
          joining = false;
          return joined;
        },
        speak: on => call("speak", on),
        sample: expected => call("sample", expected), rtpBytes: () => call("rtpBytes"),
        observe: expected => call("observe", expected),
        // The page enforces its old expiry alone until a renewal reaches it,
        // so handing off needs no trip. It cannot renew while it joins.
        prepare() {
          if (prepared || joining || gone) return false;
          prepared = true;
          signal.removeEventListener("abort", stop);
          return true;
        },
        // One trip, since the slowest page sets the length of the round.
        // Charge, commit, then hand over the slice with its end on the page's
        // own steady clock. Its last reply is at most one slice old. A refusal
        // or a lost page still fails the whole advance.
        async renew(next, budget) {
          if (!prepared || gone) return false;
          prepared = false;
          const cutoff = next.until - lead();
          if (!validSlice(next) || !Number.isSafeInteger(cutoff)) { stop(); return null; }
          if (!attach(budget) || !budget.take(slot, publish, reserve) ||
              await broker.renew(ticket(lease, slot), ticket(next, slot)) !== true || Date.now() >= lease.until ||
              await call("renew", key(next), cutoff) !== true || Date.now() >= lease.until) return false;
          lease = next;
          return true;
        }
      };
    }
  };
}

// Import on a dedicated, already activated browser page. The trusted host
// supplies a one-slot tunnel. No client can provision a peer by itself.
export function browserAgent(ws, factory = fixtureMedia) {
  let handle, timer, used = false, current, grant;
  const local = new AbortController();
  // The wall clock can be set at any time, the steady clock cannot. `cutoff`
  // is the slice's end on the steady clock, from readings that only ever
  // bring it forward. The broker's exact expiry stays on the wire.
  const steady = () => Math.floor(performance.now());
  function meter(lease, cutoff) {
    if (!validSlice(lease) || !Number.isSafeInteger(cutoff)) throw new Error("Invalid slice");
    const now = Date.now(), ms = Math.min(lease.until - now, cutoff - Math.ceil(performance.now()));
    if (local.signal.aborted || !Number.isSafeInteger(ms) || ms <= 0 || ms > 10000) throw new Error("Expired slot");
    let used = false;
    return { signal: local.signal, deadline: now + ms,
      take() { if (used || local.signal.aborted) return false; used = true; return true; } };
  }
  function arm({ deadline }) {
    clearTimeout(timer);
    timer = setTimeout(stop, deadline - Date.now());
  }
  const { call, stop } = channel(ws, {
    async open(lease, slot, options) {
      if (used) return false;
      used = true;
      const broker = { environment: "crowd-staging", protocol: "isolated-sfu-v1" };
      for (const op of signaling) broker[op] = (...args) => call(op, ...args);
      // The broker committed exactly this transition. Consume it once,
      // locally, while the peer still enforces its previous expiry.
      broker.renew = (old, fresh) => {
        if (!grant || !matches(old, current, slot) || !matches(fresh, grant, slot)) {
          stop();
          return false;
        }
        grant = null;
        return true;
      };
      current = lease;
      // The supervisor reads its clock after we send. Charge the whole trip.
      const sent = steady(), server = await call("clock");
      if (!Number.isSafeInteger(server) || server < lease.issued) throw new Error("Expired slot");
      const budget = meter(lease, sent + (lease.until - server));
      arm(budget);
      handle = await factory(lease, budget, slot, { ...options, broker });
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
    // The broker has already moved this slot. The old cutoff stays armed
    // until the peer has taken the new slice.
    async renew(next, cutoff) {
      if (await handle.prepare() !== true) return false;
      const budget = meter(next, cutoff);
      grant = next;
      if (await handle.renew(next, budget) !== true) { grant = null; return false; }
      if (grant) throw new Error("Unconfirmed renewal");
      current = next;
      arm(budget);
      return true;
    }
  }, () => {
    clearTimeout(timer);
    local.abort();
    handle?.close();
  }, steady);
  return stop;
}
