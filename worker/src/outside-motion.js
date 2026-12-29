// Private outside movement transport (#1486). Only #1485's committed, confirmed snapshot can
// construct a stream. No floors, tables or private audiences share this optimization.
import { publisher, receiver, MAX_BODIES, MAX_OWNERS } from "./motion-batches.js";
import { motionView, poseTable } from "./motion-interest.js";

const positive = n => Number.isSafeInteger(n) && n > 0;
const valid = (member, key) => member && member.generation === key.generation &&
  member.session === key.session && member.owner === key.owner;

function membership(snapshot) {
  if (!snapshot?.ok || !positive(snapshot.epoch) || !Array.isArray(snapshot.members) || snapshot.members.length > MAX_BODIES)
    throw new Error("Invalid directory snapshot");
  const owners = new Map(), ids = new Map();
  let expiresAt = Infinity;
  for (const p of snapshot.members) {
    if (!positive(p?.id) || ids.has(p.id) || !positive(p.generation) || !positive(p.owner) || p.owner > MAX_OWNERS ||
        typeof p.session !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(p.session) || !positive(p.expiresAt) ||
        p.state !== "active" || p.awaiting !== false || p.zone !== "outside" || p.suite != null || p.pokerVoice != null)
      throw new Error("Invalid outside assignment");
    const grant = { id: p.id, session: p.session, generation: p.generation, owner: p.owner, zone: p.zone, pokerVoice: null,
      home: positive(p.home) && p.home <= 32 ? p.home : 0 };
    ids.set(grant.id, grant);
    let group = owners.get(grant.owner);
    if (!group) owners.set(grant.owner, group = []);
    if (group.length >= 32) throw new Error("Overfull movement owner");
    group.push(grant);
    expiresAt = Math.min(expiresAt, p.expiresAt);
  }
  for (const group of owners.values()) group.sort((a, b) => a.id - b.id);
  return { owners, ids, epoch: snapshot.epoch, expiresAt };
}

// One sender per source and authorized destination group. The transport adapter opens a
// trusted batch sink and implements enqueue(buffer) and close(). Acks arrive separately.
// Require explicit acceptance. A browser WebSocket cannot serve as this adapter.
// Do not retain a queue on backpressure. The publisher retains the latest pose per slot.
export function outsideSender(snapshot, owner, open) {
  const plan = membership(snapshot);
  const source = publisher({ ...plan, listener: { zone: "outside", pokerVoice: null } }, owner);
  let link = null, next = 0, last = 0, retry = 100, idle = false;
  const stats = { opens: 0, messages: 0, bytes: 0, replies: 0, failures: 0, baselines: 0 };
  function disconnect() {
    const old = link;
    link = null;
    old?.close();
  }
  function close() { source.close(); disconnect(); }
  function active(now) {
    if (!Number.isSafeInteger(now) || now < 0 || now >= plan.expiresAt) close();
    return !source.closed;
  }
  function lost(now) {
    disconnect();
    stats.failures++;
    source.resync();
    next = now + retry;
    retry = Math.min(retry * 2, 2000);
  }
  return {
    close,
    get closed() { return source.closed; },
    disconnected(now) { if (active(now) && link) lost(now); },
    get connected() { return !!link; },
    get repairing() { return source.repairAt !== Infinity || !link && !idle && next > 0; },
    get stats() { return { ...stats }; },
    offer(batch, now) {
      if (!active(now) || !batch?.ok || !Array.isArray(batch.accepted) || batch.accepted.length > 32) return 0;
      let changed = 0;
      for (const move of batch.accepted) if (source.offer(move)) changed++;
      if (idle && changed) { source.resync(); idle = false; }
      return changed;
    },
    reply(reply, now) {
      if (!active(now) || !link || reply?.epoch !== plan.epoch || reply.owner !== owner) return false;
      if (reply.baseline === true) { source.resync(); return false; }
      if (!source.ack(reply, now)) return false;
      retry = 100;
      stats.replies++;
      return true;
    },
    tick(now) {
      if (!active(now) || now < next) return;
      const bytes = source.flush(now);
      if (!bytes) {
        if (source.closed) disconnect();
        else if (link && source.repairAt === Infinity && now - last >= 2000) { disconnect(); idle = true; }
        return;
      }
      try {
        if (!link) { link = open(); stats.opens++; }
        if (link.enqueue(bytes) !== true) return lost(now);
        stats.messages++;
        stats.bytes += bytes.byteLength;
        if (new DataView(bytes).getUint32(12, true) >= 0x80000000) stats.baselines++;
        last = now;
        next = now + 50;
      } catch { lost(now); }
    }
  };
}

// Decode each remote batch exactly once per destination, then rank the same immutable-to-listeners
// poses with a separate delivery cursor per local listener. The caller chooses authorized neighbours.
// Several owners' listeners can share one destination.
export function outsideDestination(snapshot, destination, neighbours) {
  const plan = membership(snapshot), local = [destination].flat();
  if (!local.length || !local.every(owner => plan.owners.has(owner)) || !Array.isArray(neighbours) || neighbours.length > MAX_OWNERS)
    throw new Error("Invalid destination");
  const shared = new Map(), views = new Map();
  let revision = 0;
  for (const owner of neighbours) {
    if (shared.has(owner) || !plan.owners.has(owner)) throw new Error("Invalid neighbour");
    shared.set(owner, receiver(plan, owner));
  }
  const table = poseTable(shared);
  for (const listener of local.flatMap(owner => plan.owners.get(owner))) {
    views.set(listener.id, motionView({ listener, owners: shared, members: plan.ids }, shared, table));
  }
  function close() {
    for (const v of views.values()) v.close();
    for (const r of shared.values()) r.close();
    views.clear();
    shared.clear();
  }
  function check(now) {
    if (!Number.isSafeInteger(now) || now < 0 || now >= plan.expiresAt) close();
  }
  return {
    close,
    restart(owner) { shared.get(owner)?.restart(); },
    rows(owner) { return shared.get(owner).rows; },
    changed(owner) { return shared.get(owner).changed; },
    allows(key) { return views.has(key?.id) && valid(plan.ids.get(key.id), key); },
    receive(owner, bytes, now) {
      check(now);
      const source = shared.get(owner);
      const reply = source?.receive(bytes) ?? null;
      if (reply && source.changed.length) {
        table.take(source);
        revision++;
      }
      return reply;
    },
    cursor(key) { return views.get(key.id)?.cursor; },
    pick(key, now, position, priority, acknowledged) {
      check(now);
      const view = views.get(key?.id);
      if (!view || !valid(plan.ids.get(key.id), key)) return null;
      return view.pick(Math.floor(now * 30 / 1000), position, priority, acknowledged, revision);
    }
  };
}
