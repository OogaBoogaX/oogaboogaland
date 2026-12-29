// One loopback screening per preview server. Each open stream owns its ticket.
// Relay live audio only between mutual links. No audio history or movie data.
import { randomUUID } from "node:crypto";

export const MAXIS_SEATS = 46;
export const maxisRoom = ({ empty = false } = {}) => {
  const visitors = new Map(), seats = Array(MAXIS_SEATS).fill(null);
  // A few seated extras make the auditorium legible even for a solo rehearsal.
  const extras = [2,5,7,9,10,14,17,21,23,26,28,30,32,35,38,40,44,45];
  if (!empty) for (const i of extras) seats[i] = { id: 0, seat: i };
  let serial = 0;
  const linked = (a, b) => a.wants.has(b.id) && b.wants.has(a.id);
  const publish = () => {
    const occupied = seats.filter(Boolean).map(({ id, seat, start, arrived, look, popcorn }) => ({ id, seat, start, arrived, look, popcorn }));
    for (const p of visitors.values()) {
      const incoming = [], mutual = [];
      for (const q of visitors.values()) if (q.wants.has(p.id)) (linked(p, q) ? mutual : incoming).push(q.id);
      p.send({ occupied, now: Date.now(), incoming, mutual, sent: [...p.wants] });
    }
  };
  const reserve = (p, seat, look, popcorn) => {
    p.seat = seat;
    p.look = typeof look === "string" && /^[\w-]{1,39}$/.test(look) ? look : "Guest";
    p.popcorn = popcorn === true;
    p.start = Date.now(); p.arrived = false;
    seats[seat] = p;
  };
  const join = (send, resume) => {
    const key = randomUUID(), p = { id: ++serial, seat: -1, wants: new Set(), send };
    // Best-effort readmission. Never evict a new occupant or copy voice consent.
    if (resume && Number.isInteger(resume.seat) && seats[resume.seat] === null) {
      reserve(p, resume.seat, resume.look, resume.popcorn);
      p.arrived = resume.arrived === true;
      if (Number.isFinite(resume.elapsed)) p.start -= Math.min(20000, Math.max(0, resume.elapsed));
    }
    visitors.set(key, p);
    send({ key, id: p.id });
    publish();
    return () => {
      if (!visitors.delete(key)) return;
      if (p.seat >= 0) seats[p.seat] = null;
      for (const q of visitors.values()) q.wants.delete(p.id);
      publish();
    };
  };
  const act = ({ key, op, seat, look, popcorn, peer, audio, rate }) => {
    const p = visitors.get(key);
    if (!p) return 401;
    if (op === "reserve") {
      if (!Number.isInteger(seat) || seat < 0 || seat >= seats.length) return 400;
      if (p.seat === seat) return 200;
      if (p.seat >= 0 || seats[seat]) return 409;
      reserve(p, seat, look, popcorn);
    } else {
      if (p.seat < 0) return 403;
      if (op === "voice") {
        if (!Array.isArray(peer) || !peer.length || peer.length > seats.length ||
            typeof audio !== "string" || audio.length !== 5464 || !/^[A-Za-z0-9+/]+==$/.test(audio)
            || !Number.isInteger(rate) || rate < 8000 || rate > 192000) return 400;
        // Check every packet against the current links AND the mic's original audience.
        // A late packet can neither start a new conversation nor reach a new listener.
        let delivered = false;
        for (const q of seats) if (q?.id && peer.includes(q.id) && linked(p, q)) {
          q.send({ peer: p.id, audio, rate });
          delivered = true;
        }
        return delivered ? 200 : 403;
      }
      if (op === "arrived") p.arrived = true;
      else {
        const q = seats.find(v => v && v.id && v.id === peer);
        if (!q || q === p) return 404;
        if (op === "link") p.wants.add(q.id);
        else if (op === "unlink") { p.wants.delete(q.id); q.wants.delete(p.id); }
        else return 400;
      }
    }
    publish();
    return 200;
  };
  const serve = async (req, res) => {
    const end = code => { res.writeHead(code, { "Cache-Control": "no-store" }); res.end(); };
    const host = req.headers.host;
    if (req.method !== "POST" || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)
        || req.headers.origin !== "http://" + host || req.headers["content-type"] !== "application/json") return end(403);
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32768) return end(413);
      }
      const data = JSON.parse(body);
      if (data?.op !== "join") {
        const status = act(data);
        if (status !== 409) return end(status);
        // A racing reservation is an expected outcome of a live seat map.
        res.setHeader("X-Maxis-Seat", "taken");
        return end(200);
      }
      if (visitors.size >= 60) return end(503);
      if (res.destroyed) return;
      res.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" });
      const leave = join(message => {
        if (res.writableLength > 262144) res.destroy();
        else res.write(JSON.stringify(message) + "\n");
      }, data.resume);
      res.once("close", leave);
    } catch { if (!res.headersSent) end(400); else res.destroy(); }
  };
  return { serve, join, act };
};
