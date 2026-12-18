// One private owner-to-owner WebSocket. No per-player socket, client credentials or game actions.
import { outsideSender } from "../src/outside-motion.js";

export function channel(snapshot, sources, connect, clock = Date.now) {
  let socket = null, opening = false, dirty = false, stopped = false, delay = 100, attempts = 0;
  let opens = 0, failures = 0, timer = null;
  // Independent serials and repair state share one physical link. A quiet stream
  // cannot tear down a sibling which still has an unacknowledged frame.
  const senders = new Map();
  const sink = {
    enqueue(bytes) {
      if (!socket || socket.readyState !== 1 || socket.bufferedAmount > 65536) return false;
      socket.send(bytes);
      return true;
    },
    close() {}
  };
  for (const id of sources) senders.set(id, outsideSender(snapshot, id, () => sink));
  function disconnect() {
    const old = socket;
    socket = null;
    try { old?.close(1000, "idle"); } catch { /* Already disconnected. */ }
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
    timer = null;
    for (const sender of senders.values()) sender.close();
    disconnect();
  }
  function schedule(ms) {
    if (stopped || timer !== null) return;
    timer = setTimeout(() => { timer = null; void pump(); }, ms);
  }
  function lost(ws) {
    if (socket !== ws || stopped) return;
    for (const sender of senders.values()) sender.disconnected(clock());
    disconnect();
    dirty = true;
    schedule(100);
  }
  async function pump() {
    if (stopped || opening) return;
    if (clock() >= snapshot.expiresAt) return stop();
    if (!socket && dirty) {
      opening = true;
      let timeout, expired = false;
      try {
        const response = await Promise.race([
          Promise.resolve(connect()).then(r => {
            if (stopped || expired) r.webSocket?.close(1000, "expired");
            return r;
          }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => { expired = true; reject(new Error("Upgrade timeout")); }, 2000);
          })
        ]);
        if (stopped) return;
        const ws = response.webSocket;
        if (response.status !== 101 || !ws) throw new Error("Upgrade refused");
        ws.binaryType = "arraybuffer";
        socket = ws;
        ws.addEventListener("message", e => {
          if (socket !== ws) return;
          if (typeof e.data !== "string" || e.data.length > 128) return lost(ws);
          try {
            const reply = JSON.parse(e.data);
            const sender = senders.get(reply.owner);
            if (!sender) return lost(ws);
            if (sender.reply(reply, clock())) { attempts = 0; delay = 100; }
          } catch { lost(ws); }
        });
        ws.addEventListener("close", () => lost(ws));
        ws.addEventListener("error", () => lost(ws));
        ws.accept();
        opens++;
      } catch {
        disconnect();
        failures++;
        if (++attempts >= 4) return stop();
        schedule(delay);
        delay *= 2;
        return;
      } finally {
        clearTimeout(timeout);
        opening = false;
      }
    }
    dirty = false;
    let live = false;
    for (const sender of senders.values()) {
      sender.tick(clock());
      if (sender.closed) return stop();
      if (sender.connected || sender.repairing) live = true;
    }
    if (!live) disconnect();
    else if (!socket) dirty = true;
    if (dirty || socket) schedule(50);
  }
  return {
    offer(origin, batch) {
      if (stopped) return 0;
      const count = senders.get(origin).offer(batch, clock());
      if (count) { dirty = true; schedule(50); }
      return count;
    },
    stop,
    get closed() { return stopped; },
    get connected() { return !!socket || opening; },
    stats() {
      const total = { opens, reconnects: Math.max(0, opens - 1), failures, messages: 0, bytes: 0, replies: 0, baselines: 0 };
      for (const sender of senders.values()) {
        const s = sender.stats;
        for (const k of ["failures", "messages", "bytes", "replies", "baselines"]) total[k] += s[k];
      }
      return total;
    }
  };
}
