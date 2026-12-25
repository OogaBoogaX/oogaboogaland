// Staging #1483. Use the roster only to resolve live endpoints. Consent, timers and
// tickets stay at the two Rooms. Only the data RPC (never a retry) has a sealed frame.
import { ROSTER_NAME, rosterReply } from "./room-roster.js";
import { takeToken, PM_INVITES, PM_BLOCKS, PM_HZ, PM_BURST, PM_INVITE_HZ, PM_INVITE_BURST,
  PM_CONTROL_HZ, PM_CONTROL_BURST } from "./protocol.js";

const WAIT = 3000, INVITE = 60000, IDLE = 900000;
const tell = (room, p, msg) => room.send(p.ws, { t: "pm", ...msg });
const matches = (a, b) => a && b && a.source === b.source && a.mailbox === b.mailbox;
export function sitePrivate(room) {
  const source = room.ctx.id.name, state = new WeakMap();
  const live = p => p && room.players.get(p.id) === p && !p.held && !p.travel && !p.suite && !p.suiteEntry && !p.roomLock &&
    (!room.socketHome || p.seat?.until > Date.now() && p.seat.source === source);
  const active = e => live(e.p) && e.p.ws === e.ws && state.get(e.p) === e;
  const current = (e, pair) => active(e) && e.peers.get(pair.id) === pair && Date.now() < pair.until;
  const blocked = (e, id) => e.p.pm.blocked.includes(id) || e.p.pm.open;
  const sender = (e, to) => ({ source, id: e.p.id, mailbox: e.key, to });
  async function route(e, to, block = false) {
    try {
      const directory = room.env.ROSTER.getByName(ROSTER_NAME);
      return await rosterReply(directory.privateRoute({ ...sender(e, to), block }), WAIT);
    } catch { return null; }
  }
  async function deliver(e, pair, op, fields) {
    const q = { ...sender(e, pair.id), op, target: pair.route.mailbox, ticket: pair.ticket, deadline: Date.now() + WAIT, ...fields };
    try {
      const dest = pair.route.source === source ? room : room.env.ROOM.getByName(pair.route.source);
      return await rosterReply(dest.sitePrivateReceive(q), WAIT);
    } catch { return null; }
  }
  function remove(e, pair, reason, notify = true, relay = true) {
    if (e.peers.get(pair.id) !== pair) return;
    e.peers.delete(pair.id);
    clearTimeout(pair.timer);
    if (e.open === pair) e.open = null;
    const op = pair.phase === "open" ? "closed" : pair.phase === "in" ? "withdrawn" : "declined";
    // A lock or a suite revokes the mailbox while its socket is still
    // connected. Only the original page may hear the terminal message.
    if (notify && room.players.get(e.p.id) === e.p && !e.p.held && e.p.ws === e.ws && state.get(e.p) === e)
      tell(room, e.p, { op, from: pair.id, reason });
    if (relay && pair.route) room.background(deliver(e, pair, "close", { reason }));
  }
  function touch(e, pair) {
    clearTimeout(pair.timer);
    const duration = pair.phase === "open" ? IDLE : INVITE;
    pair.until = Date.now() + duration;
    pair.timer = setTimeout(() => remove(e, pair, "left"), duration);
  }
  function invite(e, id, phase, ticket, route) {
    let count = 0;
    for (const pair of e.peers.values()) if (pair.phase === phase) count++;
    if (count >= PM_INVITES) return null;
    const pair = { id, phase, ticket, route };
    e.peers.set(id, pair);
    touch(e, pair);
    return pair;
  }
  function open(e, pair, login) {
    if (e.open || !tell(room, e.p, { op: "open", with: pair.id, login })) return false;
    e.open = pair;
    pair.phase = "open";
    touch(e, pair);
    for (const other of e.peers.values()) if (pair !== other) remove(e, other, "ended");
    return true;
  }
  function leave(p, notify = false) {
    const e = state.get(p);
    if (!e) return;
    for (const pair of e.peers.values()) remove(e, pair, "left", notify);
    state.delete(p);
  }
  function mailbox(p) {
    if (!live(p)) { leave(p, true); return null; }
    if (!state.has(p)) state.set(p, { key: crypto.randomUUID(), ws: p.ws, p, peers: new Map(), open: null });
    return state.get(p).key;
  }
  async function receive(q) {
    const e = state.get(room.players.get(q.to));
    if (!e || !active(e) || e.key !== q.target || Date.now() >= q.deadline) return null;
    const old = e.peers.get(q.id);
    if (q.op === "close") {
      if (old && old.ticket === q.ticket && matches(q, old.route)) remove(e, old, q.reason, true, false);
      return null;
    }
    if (blocked(e, q.id) || !matches(q, await route(e, q.id)) || !active(e) ||
        blocked(e, q.id) || Date.now() >= q.deadline || e.peers.get(q.id) !== old) return null;
    if (q.op === "invite") {
      if (old || e.open) return null;
      const pair = invite(e, q.id, "in", q.ticket, { source: q.source, mailbox: q.mailbox });
      if (!pair) return null;
      if (tell(room, e.p, { op: "invite", from: q.id })) return { ok: true };
      remove(e, pair, "left", false, false);
    } else if (old && old.ticket === q.ticket && matches(q, old.route) && current(e, old)) {
      if (q.op === "accept" && old.phase === "out" && open(e, old, q.login)) return { ok: true, login: e.p.login };
      if (q.op === "data" && e.open === old && tell(room, e.p, { op: "data", from: q.id, d: q.d })) {
        touch(e, old);
        return { ok: true };
      }
    }
    return null;
  }
  async function dispatch(p, msg) {
    if (!state.has(p)) mailbox(p);
    const { to, op } = msg, e = state.get(p), account = room.pmAccount(p);
    const refuse = reason => tell(room, p, { op: "refused", to, reason, ...(op === "data" ? { n: msg.n } : {}) });
    if (!e || !active(e) || to === p.id) return refuse("unavailable");
    let pair = e.peers.get(to);
    if (op === "data") {
      if (!pair || e.open !== pair) return refuse("closed");
      if (!takeToken(account.data, PM_HZ, p.seenAt, PM_BURST)) return refuse("rate");
    } else if (op === "invite") {
      if (!takeToken(account.invite, PM_INVITE_HZ, p.seenAt, PM_INVITE_BURST)) return refuse("rate");
      if (e.open || pair && pair.phase !== "in") return refuse("busy");
    } else {
      if (!takeToken(account.control, PM_CONTROL_HZ, p.seenAt, PM_CONTROL_BURST)) return op === "accept" ? refuse("rate") : undefined;
      if (op !== "accept") {
        if (pair && (op !== "decline" || pair.phase === "in")) remove(e, pair, "ended", pair === e.open);
        if (op === "block") {
          if (!p.pm.blocked.includes(to)) {
            p.pm.blocked = [...p.pm.blocked, to].slice(-PM_BLOCKS);
            account.blocked = p.pm.blocked.slice();
            room.saveAttachment(p);
          }
          await route(e, to, true);
        }
        return;
      }
      if (!pair || pair.phase !== "in" || e.open || pair.accepting) return refuse("withdrawn");
    }
    if (blocked(e, to)) return refuse("unavailable");
    if (!pair) pair = invite(e, to, "out", crypto.randomUUID(), null);
    if (!pair) return refuse("busy");
    const action = op === "data" ? op : pair.phase === "in" ? "accept" : "invite";
    if (action === "accept") pair.accepting = true;
    const next = await route(e, to);
    if (!current(e, pair)) return;
    if (!next || pair.route && !matches(next, pair.route) || blocked(e, to)) {
      remove(e, pair, "left", pair === e.open);
      return refuse("unavailable");
    }
    pair.route = next;
    const result = await deliver(e, pair, action, action === "accept" ? { login: p.login } : action === "data" ? { d: msg.d } : {});
    if (!current(e, pair)) {
      if (result?.ok && action !== "data") room.background(deliver(e, pair, "close", { reason: "left" }));
      return;
    }
    if (result?.ok) {
      if (action === "invite") return pair.phase === "out" && tell(room, p, { op: "inviting", to });
      if (action === "accept" && open(e, pair, result.login)) return;
      if (action === "data") {
        touch(e, pair);
        return tell(room, p, { op: "ok", to, n: msg.n });
      }
    }
    remove(e, pair, "left", pair === e.open);
    return refuse("unavailable");
  }
  return { mailbox, receive, dispatch, leave };
}
