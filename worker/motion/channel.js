// One private owner-to-owner WebSocket. No per-player socket, client credentials or game actions.
import { outsideSender } from "../src/outside-motion.js";

export function channel(snapshot, source, connect, clock = Date.now) {
  let socket = null, opening = false, dirty = false, stopped = false, delay = 100, attempts = 0;
  let opens = 0, failures = 0, timer = null;
  const sender = outsideSender(snapshot, source, () => ({
    enqueue(bytes) {
      if (!socket || socket.readyState !== 1 || socket.bufferedAmount > 65536) return false;
      socket.send(bytes);
      return true;
    },
    close: disconnect
  }));
  function disconnect() {
    const old = socket;
    socket = null;
    try { old?.close(1000, "idle"); } catch { /* Already disconnected. */ }
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
    timer = null;
    sender.close();
    disconnect();
  }
  function schedule(ms) {
    if (stopped || timer !== null) return;
    timer = setTimeout(() => { timer = null; void pump(); }, ms);
  }
  function lost(ws) {
    if (socket !== ws || stopped) return;
    sender.disconnected(clock());
    disconnect();
    dirty = true;
    schedule(100);
  }
  async function pump() {
    if (stopped || opening) return;
    if (sender.closed || clock() >= snapshot.expiresAt) return stop();
    if (clock() < sender.retryAt) return schedule(sender.retryAt - clock());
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
    sender.tick(clock());
    if (sender.closed) return stop();
    // A failed write closes the sink and schedules a fresh full frame. An orderly
    // idle close leaves no work and no timer until another accepted pose arrives.
    if (!socket && sender.retryAt > clock()) dirty = true;
    if (dirty || socket) schedule(50);
  }
  return {
    offer(batch) {
      if (stopped) return 0;
      const count = sender.offer(batch, clock());
      if (count) { dirty = true; schedule(50); }
      return count;
    },
    stop,
    get closed() { return stopped; },
    stats() {
      const s = sender.stats;
      return { ...s, opens, reconnects: Math.max(0, opens - 1), failures: s.failures + failures };
    }
  };
}
