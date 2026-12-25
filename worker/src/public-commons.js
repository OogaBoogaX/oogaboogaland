// The Commons already owns the public chat ring, rate and retry keys. Send
// one ordered batch to each occupied public Room. No socket, pose, voice,
// private suite or hosted copy becomes a participant in the chat authority.
import { CHAT_KEEP, chatLog } from "./protocol.js";
import { occupiedRooms } from "./world-homes.js";
import { rpcValue } from "./socket-home.js";

async function bounded(call) {
  let timeout;
  try {
    return await Promise.race([rpcValue(call), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Commons unavailable")), 2000);
    })]);
  } finally { clearTimeout(timeout); }
}

export function publicCommons(room) {
  const central = room.ctx.id.name === "island";
  const authority = () => room.env.ROOM.getByName("island");
  // `last` is the newest line in a home's ring, or the newest one the writer has published. `sent` is the newest a
  // home's players were sent. A wake forgets both and fills the ring again silently, so they are kept apart.
  let last = 0, sent = null, queued = 0, running = false, reading = null, retry = false;

  // Keep no additional history at the writer. Queue a count, bounded by
  // the existing ring. Delivery retries are safe against the receiver ID.
  async function publish() {
    running = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 80));
      const targets = await occupiedRooms(room.env);
      const lines = room.chat.list().filter(line => line.id > last), prior = last;
      queued = 0;
      last = lines.at(-1).id;
      await Promise.allSettled(targets.map(async name => {
        if (name === "island") return;
        for (let i = 0; i < 2; i++) {
          try {
            await bounded(room.env.ROOM.getByName(name).commonsLines(prior, lines));
            return;
          } catch { /* Retry on a fresh stub. The next batch also repairs a gap. */ }
        }
      }));
    } catch {
      // When the directory is down, repeat the bounded tail once. After
      // that the next line takes along what the ring still holds.
      if (retry) queued = 0;
      retry = true;
    } finally {
      running = false;
      if (queued) room.background(publish());
    }
  }

  function accept(lines) {
    for (const line of lines) {
      if (line.id <= last) continue;
      last = line.id;
      room.chat.push(line);
    }
  }

  async function read() {
    const lines = await bounded(authority().publicHistory());
    if (!room.players.size) { room.chat = chatLog(); last = 0; }
    accept(lines);
  }

  return {
    central,
    backlogged: () => central && queued >= CHAT_KEEP,
    changed() {
      queued = Math.min(CHAT_KEEP, queued + 1);
      retry = false;
      if (!running) room.background(publish());
    },
    seed(wake = false) {
      if (central || !wake && !reading && room.players.size) return;
      return reading ||= read().catch(() => {}).finally(() => { reading = null; });
    },
    async receive(prior, lines) {
      if (central || !room.players.size || !lines.length || lines.length > CHAT_KEEP) return;
      // After a wake these players have what the ring held before this batch or, with nothing in it, the batches before
      // this one. A writer that has restarted since then names none.
      sent ??= room.chat.list().findLast(line => line.id < lines[0].id)?.id ?? prior;
      if (last < prior) await read();
      accept(lines);
      for (const line of room.chat.list()) if (line.id > sent) {
        sent = line.id;
        room.publicLine({ t: "chat", ...line });
      }
    },
    async say(p, text, clientId, key, fingerprint) {
      const ws = p.ws;
      const author = { id: p.id, login: p.login, display: p.display };
      let reply;
      try { reply = await bounded(authority().aquariumLine(author, text, clientId, key, fingerprint)); }
      catch { reply = { t: "chat-rejected", clientId, reason: "unavailable" }; }
      if (reply && room.players.get(p.id) === p && p.ws === ws) room.send(ws, reply);
    }
  };
}
