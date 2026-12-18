// #1486. In-process comparison only. Rehearse all listeners, measuring one outgoing stream per
// needed owner pair. No sockets, external services, cloud billing or live player data.
import { publisher, subscription } from "../worker/src/motion-batches.js";
import { motionView } from "../worker/src/motion-interest.js";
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
    session: "fixture-" + i, admitted: true, suite: null, generation: 1,
    radius: 4 + random() * 4, offset: random() * 2 * Math.PI
  }));
  const cpu = process.cpuUsage(), routes = [];
  let allRows = 0, selected = 0, tail = 0;
  const streams = { batches: 0, binary: 0, json: 0 };
  const remote = { batches: 0, binary: 0, json: 0 };
  for (const me of people) {
    // Fixture cells, one per owner. Separated cells subscribe to adjacent cells only.
    const visible = people.filter(p => packed || Math.abs(p.owner - me.owner) <= 1);
    const sub = subscription(me.id, me, visible), view = motionView(sub);
    const groups = [];
    for (const owner of sub.owners.keys()) {
      const members = visible.filter(p => p.owner === owner && p !== me);
      groups.push({ owner, members, sender: publisher(sub, owner) });
    }
    routes.push({ me, view, groups, count: visible.length - 1 });
  }
  for (let tick = 0; tick < seconds * 30; tick++) {
    const now = tick * 1000 / 30;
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
    for (const { me, groups, view, count } of routes) {
      if (tick % 3 === 0) for (const { owner, members, sender } of groups) {
        for (const p of members) if (!sender.offer(p)) throw new Error("Rejected fixture");
        const packet = sender.flush(now);
        if (!sender.ack(view.receive(owner, packet), now)) throw new Error("Incomplete delivery");
        // Count each source's data once per destination owner. Peers on the same destination
        // share identical exposure to that source. Intra-owner batches are local control samples.
        if ((me.id - 10000000) % MAX_PLAYERS === 0) {
          const bytes = jsonSize(members, tick / 3);
          streams.batches++; streams.binary += packet.byteLength; streams.json += bytes;
          if (owner !== me.owner) {
            remote.batches++; remote.binary += packet.byteLength; remote.json += bytes;
          }
        }
      }
      if (tick % 2 === 0) allRows += count;
      selected += view.pick(tick, me).length;
    }
  }
  // No new input. Deliver the last owed step once, then stop.
  for (const { me, groups, view } of routes) {
    tail += view.pick(seconds * 30 + 30, me).length;
    if (view.due !== Infinity || view.pick(seconds * 30 + 60, me).length) throw new Error("Undrained listener");
    for (const { sender } of groups) if (sender.flush(5000)) throw new Error("Idle traffic");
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
