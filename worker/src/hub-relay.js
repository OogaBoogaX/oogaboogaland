// One elected island page runs optional NPC frames and legacy loose props.
// The directory coordinates elections only. Binary updates go directly to
// subscribed socket homes and never through a legacy island or user socket.
import { electHost, NPC_FRAME_MAX, PROP_FRAME_MAX } from "./protocol.js";
import { homeName, seatCommand } from "./socket-home.js";

export function hubRelay(room) {
  const home = Number(room.islandName.slice(7));
  const roster = () => room.catalog.enabled ? room.catalog.roster() : "";
  const eligible = p => !!p && p.seat?.until > Date.now() && room.npcEligible(p);
  const remote = n => room.env.ROOM.getByName(homeName(n));
  let plan, version = 0, next = Infinity, busy = false, queued = false;
  let hostPlayer, seq = 0, lastCrew = 0, lastProps = 0;
  const sending = new Map();
  const terms = new WeakMap();
  const live = () => plan && plan.until > Date.now() && plan.roster === roster();
  const leader = p => live() && plan.home === home && plan.id === p?.id &&
    hostPlayer === p && room.players.get(p.id) === p && eligible(p);
  function install(reply, p, catalog) {
    let followers = 0, crew = 0, id = 0;
    if (reply?.ok && reply.id && reply.until > Date.now() && roster() === catalog) {
      id = reply.id;
      for (const h of reply.homes) {
        followers += h.viewers;
        crew += h.crew;
      }
      followers--;
    }
    if (!id || plan?.epoch !== reply.epoch) {
      room.lastNpc = null;
      lastCrew = lastProps = 0;
    }
    plan = id ? { ...reply, roster: catalog } : null;
    hostPlayer = id && reply.home === home ? p : null;
    if (room.hostId === id && room.followers === followers && room.crewFollowers === crew) return;
    room.hostId = id;
    room.followers = followers;
    room.crewFollowers = crew;
    room.broadcast({ t: "host", id, followers, crew });
  }

  async function report() {
    if (busy) return;
    busy = true;
    try {
      do {
        queued = false;
        const before = version, catalog = roster();
        const players = [...room.players.values()].filter(eligible);
        if (players.some(p => p.props)) room.islandRelay?.open();
        else room.islandRelay?.close();
        if (room.serverProps && players.some(p => p.props)) room.serverProps.renew(players);
        const id = electHost(players, room.hostId, eligible);
        const p = room.players.get(id);
        if (p && !terms.has(p)) terms.set(p, crypto.randomUUID());
        if (!p || !live() || plan.home === home && !leader(p)) install(null);
        const reply = await seatCommand(room.env, p ? {
          op: "socketHub", id, home, key: p.seat.key, revision: p.seat.revision, term: terms.get(p), roster: catalog, viewers: players.length,
          followsCrew: !!p.crew, crew: players.filter(q => q.crew).length, props: players.filter(q => q.props).length
        } : { op: "socketHub", home, id: 0 });
        if (before !== version) continue;
        if (p && eligible(p) && room.players.get(id) === p) install(reply, p, catalog);
        else install(null);
        next = !players.length ? Infinity : Date.now() + (plan ? 3000 : 1000);
        if (plan) next = Math.min(next, plan.until);
      } while (queued);
    } finally {
      busy = false;
      await room.scheduleAlarm();
    }
  }
  function changed() {
    version++;
    queued = true;
    if (plan && (!live() || plan.home === home && !leader(hostPlayer))) install(null);
    if (!busy) room.background(report());
  }
  // Bounded per-home backpressure. Hold at most the newest frame of each kind.
  async function pump(key, target, frame) {
    try {
      while (frame && live() && plan.epoch === frame.epoch) {
        sending.set(key, null);
        await remote(target).hubFrame(frame);
        frame = sending.get(key);
      }
    } catch { /* The next absolute update can replace a missed one. */ }
    finally { sending.delete(key); }
  }
  function publish(p, kind, data) {
    if (!leader(p)) return;
    const frame = { kind, data, epoch: plan.epoch, seq: ++seq, until: plan.until };
    for (const h of plan.homes) if (h.home !== home && h[kind]) {
      const key = kind + h.home;
      if (sending.has(key)) sending.set(key, frame);
      else room.background(pump(key, h.home, frame));
    }
  }

  return {
    changed, leader, publish,
    deadline: () => busy ? Date.now() + 2000 : next,
    tick() { if (Date.now() >= next && !busy) changed(); },
    receive({ epoch, kind, seq, until, data }) {
      if (!live() || plan.home === home || epoch !== plan.epoch || until <= Date.now() ||
          !(data instanceof ArrayBuffer) || !Number.isSafeInteger(seq)) return false;
      if (kind === "crew") {
        if (data.byteLength > NPC_FRAME_MAX || seq <= lastCrew) return false;
        lastCrew = seq;
        room.lastNpc = data;
      } else if (kind === "props") {
        if (room.serverProps || data.byteLength > PROP_FRAME_MAX || seq <= lastProps) return false;
        lastProps = seq;
      } else return false;
      let n = 0;
      for (const q of room.players.values()) if (eligible(q) && q[kind] && room.send(q.ws, data)) n++;
      if (kind === "crew") {
        room.inspect.count("npcOut", n);
        room.inspect.count("npcBytes", n * data.byteLength);
      }
      return true;
    },
    offer(p, msg) {
      if (!live() || !eligible(p) || !p.props || plan.home === home) return;
      const input = { epoch: plan.epoch, home, k: msg.k, a: msg.a };
      room.background(remote(plan.home).hubProp(input).catch(() => {}));
    },
    input({ epoch, home: from, k, a }) {
      if (room.serverProps) return false;
      if (!leader(hostPlayer) || epoch !== plan.epoch || !hostPlayer.props ||
          !plan.homes.some(h => h.home === from && h.props)) return false;
      return room.send(hostPlayer.ws, JSON.stringify({ t: "prop", k, a }));
    }
  };
}
