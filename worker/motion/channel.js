// One private owner-to-owner WebSocket. No per-player socket, client credentials or game actions.
import { outsideSender } from "../src/outside-motion.js";
import { MAX_PACKETS, pack } from "./envelope.js";

export function channel(snapshot, sources, connect, clock = Date.now) {
  let socket = null, opening = false, dirty = false, stopped = false, delay = 100, attempts = 0;
  let opens = 0, failures = 0, timer = null;
  // Independent serials and repair state share one physical link. A quiet stream
  // cannot tear down a sibling which still has an unacknowledged frame.
  const senders = new Map();
  const packets = [];
  let messages = 0, bytesSent = 0, replies = 0, batches = 0;
  const sink = {
    enqueue(bytes) {
      if (!socket || socket.readyState !== 1 || socket.bufferedAmount > 65536) return false;
      packets.push(bytes);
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
  // The other node keeps an unwanted connection until it closes, and only an accepted one can.
  function drop(ws) {
    ws?.accept();
    ws?.close(1000, "expired");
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
            if (expired) drop(r.webSocket);
            return r;
          }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => { expired = true; reject(new Error("Upgrade timeout")); }, 2000);
          })
        ]);
        const ws = response.webSocket;
        if (stopped) return drop(ws);
        if (response.status !== 101 || !ws) throw new Error("Upgrade refused");
        ws.binaryType = "arraybuffer";
        socket = ws;
        ws.addEventListener("message", e => {
          if (socket !== ws) return;
          if (typeof e.data !== "string" || e.data.length > 128 * MAX_PACKETS) return lost(ws);
          try {
            const parsed = JSON.parse(e.data), list = Array.isArray(parsed) ? parsed : [parsed];
            if (!list.length || list.length > MAX_PACKETS || list.length > senders.size) return lost(ws);
            for (const reply of list) {
              const sender = senders.get(reply.owner);
              if (!sender) return lost(ws);
              if (sender.reply(reply, clock())) { attempts = 0; delay = 100; }
            }
            replies++;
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
    if (packets.length) {
      try {
        // Degree eight can put eight forwarded origins plus the sender
        // itself on a single edge. Preserve the eight-batch wire bound.
        for (let i = 0; i < packets.length; i += MAX_PACKETS) {
          const chunk = packets.length <= MAX_PACKETS ? packets : packets.slice(i, i + MAX_PACKETS);
          const data = pack(chunk);
          socket.send(data);
          messages++;
          bytesSent += data.byteLength;
          batches += chunk.length;
        }
      } catch { lost(socket); }
      finally { packets.length = 0; }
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
      const total = { opens, reconnects: Math.max(0, opens - 1), failures, messages, batches, bytes: bytesSent, replies, baselines: 0 };
      for (const sender of senders.values()) {
        const s = sender.stats;
        total.failures += s.failures;
        total.baselines += s.baselines;
      }
      return total;
    }
  };
}
