// #1486. In-process comparison only. Rehearse all listeners, measuring one outgoing stream per
// needed owner pair. No sockets, external services, cloud billing or live player data.
import { outsideSender, outsideDestination } from "../worker/src/outside-motion.js";
import { MAX_PLAYERS } from "../worker/src/protocol.js";

const seed = 1486, sizes = [16, 32, 48, 64, 80, 100, 200], seconds = 2;
const mm = n => Math.round(1000 * n) / 1000;

// Same movement-only fields as Room.stateOf. Compare identical poses and batch boundaries.
// Binary includes the sequence and slot while the existing JSON includes the numeric identity.
const jsonSize = (who, tick) => {
  const ps = [];
  for (const p of who) ps.push(p.id, p.x, p.y, p.z, p.yaw);
  return Buffer.byteLength(JSON.stringify({ t: "state", now: 1800000000000 + tick * 100, ps }));
};

// Planning only. A unary RPC carries its acknowledgement in the reply. A stream with explicit
// acknowledgement receives a second message in the reverse direction. No handshake or retry here.
const hops = batches => ({ data: batches, replies: batches, rpcRequests: batches, wsRequestUnits: 2 * batches / 20 });

const run = (players, packed) => {
  let state = seed;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const owners = Math.ceil(players / MAX_PLAYERS);
  const people = Array.from({ length: players }, (_, i) => ({
    id: 10000000 + i, owner: 1 + Math.floor(i / MAX_PLAYERS), zone: "outside", frame: "main",
    session: "fixture-session-" + i, state: "active", awaiting: false, expiresAt: 45000, generation: 1,
    radius: 4 + random() * 4, offset: random() * 2 * Math.PI
  }));
  const cpu = process.cpuUsage(), routes = [];
  let allRows = 0, selected = 0, tail = 0;
  const streams = { batches: 0, binary: 0, json: 0 };
  const remote = { batches: 0, binary: 0, json: 0 };
  const snapshot = { ok: true, epoch: 1, members: people };
  for (let destination = 1; destination <= owners; destination++) {
    const visible = people.filter(p => packed || Math.abs(p.owner - destination) <= 1);
    const neighbours = [...new Set(visible.map(p => p.owner))];
    const view = outsideDestination(snapshot, destination, neighbours);
    const groups = neighbours.map(owner => {
      const group = { owner, members: visible.filter(p => p.owner === owner), packet: null };
      group.sender = outsideSender(snapshot, owner, () => ({
        enqueue(bytes) { group.packet = bytes; return true; }, close() {}
      }));
      return group;
    });
    routes.push({ destination, listeners: people.filter(p => p.owner === destination), view, groups, count: visible.length - 1 });
  }
  for (let tick = 0; tick < seconds * 30; tick++) {
    const now = Math.ceil(tick * 1000 / 30);
    if (tick % 3 === 0) {
      for (const p of people) {
        const a = p.offset + tick * 0.02;
        p.x = mm(Math.cos(a) * p.radius + (packed ? 0 : 32 * (p.owner - 1)));
        p.z = mm(Math.sin(a) * p.radius);
        p.y = 0;
        p.yaw = mm(Math.atan2(Math.sin(a), Math.cos(a)));
        p.sequence = tick / 3;
      }
    }
    for (const { destination, listeners, groups, view, count } of routes) {
      if (tick % 3 === 0) for (const group of groups) {
        const { owner, members, sender } = group;
        if (sender.offer({ ok: true, accepted: members }, now) !== members.length) throw new Error("Rejected fixture");
        sender.tick(now);
        const packet = group.packet;
        if (!packet || !sender.reply(view.receive(owner, packet, now), now)) throw new Error("Incomplete delivery");
        group.packet = null;
        const bytes = jsonSize(members, tick / 3);
        streams.batches++; streams.binary += packet.byteLength; streams.json += bytes;
        if (owner !== destination) {
          remote.batches++; remote.binary += packet.byteLength; remote.json += bytes;
        }
      }
      if (tick % 2 === 0) allRows += count * listeners.length;
      for (const me of listeners) selected += view.pick(me, now, me).length;
    }
  }
  for (const { listeners, groups, view } of routes) {
    for (const me of listeners) {
      tail += view.pick(me, 3000, me).length;
      if (view.pick(me, 4000, me).length) throw new Error("Undrained listener");
    }
    for (const group of groups) {
      group.sender.tick(5000);
      if (group.packet) throw new Error("Idle traffic");
      group.sender.close();
    }
    view.close();
  }
  const elapsed = process.cpuUsage(cpu);
  // Ideal aggregation would send once from each owner to a relay and once from it to each
  // destination per step. This lower bound requires compatible audiences and a routed envelope.
  const relayBatches = owners > 1 ? 2 * owners * seconds * 10 : 0;
  return { players, layout: packed ? "packed" : "dispersed", owners, streams, remote,
    model: { direct: hops(remote.batches), idealRelay: hops(relayBatches) },
    full15HzRows: allRows, selectedRows: selected, finalRows: tail,
    localCpuMs: (elapsed.user + elapsed.system) / 1000 };
};

const results = sizes.flatMap(n => [run(n, true), run(n, false)]);
console.log(JSON.stringify({ seed, seconds, inputHz: 10, node: process.version, results }, null, 2));
