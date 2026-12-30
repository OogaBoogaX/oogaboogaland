// Staging Room adapter. Only authenticated, already claimed bodies outdoors or in a linked land (linked-zones.js) enter the pilot.
// One coalesced pass at a time. Holds, releases and entry changes invalidate local consumers
// synchronously, even when a private RPC is still in flight. Room remains the fallback.
import { copyOnce } from "../crowd/copy.js";
import { motionLinks } from "./motion-links.js";
import { outsidePeers } from "./outside-peers.js";
import { outsideLook, sameStatus, statusOf } from "./outside-look.js";
import { fenced, linkedZone } from "./linked-zones.js";
import { NOWHERE, OUTSIDE, seenTogether } from "./protocol.js";
import { SAVE_MS } from "./partition-policy.js";
import { rpcValue } from "./socket-home.js";

const free = p => p?.body && !p.suite && !p.pokerVoice && !p.travel &&
  !p.bedroom && !p.bedroomPending && !p.interior && !p.interiorBusy && !fenced(p.zone, p.x, p.y, p.z);
// A crossing into other coordinates leaves the old position standing until the next pose (room.js, `zone`).
const stale = p => p.zoneSeq === (p.poseSeq || 0);
const key = e => ({ id: e.id, session: e.session, generation: e.lease.generation, owner: e.lease.owner });
const position = p => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw });
const place = p => p.zone === OUTSIDE ? position(p) : { ...position(p), zone: p.zone };
const same = (a, b) => sameStatus(a, b) && a.gear === b.gear;
// Health, a hand or a hat changes on a player who stands still.
const said = (e, p) => !e.said || same(statusOf(p), e.said);
// A crossing's step can follow the last pose, on a player who has stopped.
const stepped = (e, p) => e.blendTo !== (p.blendTo || null) || e.blendK !== (p.blendK || 0);
const RENEW = 3000, BATCH = 4;
// An owner saves within SAVE_MS and a restart before then loses the pose. Send a
// resting player's last pose once more after that, so it cannot stay behind.
const REPEAT = SAVE_MS + 1000;

// Preserve the original failure across recovery attempts. Raw RPC
// messages can contain deployment details and never leave the adapter.
const reasons = new Map([
  ["Movement service timeout", "timeout"], ["Renewal deadline", "timeout"], ["Pending recovery", "pending"],
  ["Unconfirmed departure", "departure"], ["Admission unavailable", "admission"],
  ["Lost membership", "membership"], ["Missing renewal", "renewal"],
  ["Topology unavailable", "topology"], ["Lost pose", "pose"],
  ["Lost view", "view"], ["Repeated topology loss", "resync"]
]);
// Fixed labels for failures the adapter did not raise itself: a fragment of a
// known platform or harness message, else the error class. The text itself
// never leaves the adapter, and an unknown message stays "other".
const foreign = [
  ["Private motion allowance", "allowance"], ["Private motion scope", "scope"],
  ["depth limit exceeded", "depth"], ["CPU time limit", "cpu"], ["code was updated", "deploy"], ["code has been updated", "deploy"],
  ["Durable Object reset", "reset"], ["to be reset", "reset"], ["was reset", "reset"],
  ["Network connection lost", "network"], ["overloaded", "overload"], ["back off", "overload"],
  ["subrequests", "subrequests"], ["internal error", "internal"]
];
// Errors that mean the directory answered about one player. Anything else
// from a control command means it did not answer at all.
const answered = new Set(["Pending recovery", "Unconfirmed departure", "Admission unavailable"]);
function classify(error) {
  const text = typeof error?.message === "string" ? error.message : "";
  if (reasons.has(text)) return reasons.get(text);
  // The text says more than the class: a storage timeout is marked overloaded, and it reset the object.
  for (const [fragment, label] of foreign) if (text.includes(fragment)) return label;
  if (error?.overloaded) return "overload";
  if (error?.disconnected) return "disconnect";
  return error instanceof TypeError ? "type" : error instanceof RangeError ? "range" : "other";
}

// A slow private service cannot hold the island pass open forever. Late writes
// are reconciled by session and generation, and old epoch installs cannot win.
const bounded = call => deadline(rpcValue(call));
async function deadline(call) {
  let timer;
  try {
    return await Promise.race([call, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Movement service timeout")), 2000);
    })]);
  } finally { clearTimeout(timer); }
}

export function islandMotion(room) {
  // Only a metered, partitioned staging home can send a second control RPC.
  const metered = room.env.ENVIRONMENT === "staging" && room.env.CROWD_MOTION_LIMITS && room.islandName;
  function control(send) {
    if (!metered) return bounded(send());
    const request = { id: crypto.randomUUID(), until: Date.now() + 2000 };
    return copyOnce(() => rpcValue(send(request)), request.until, () => stats.controlHedges++);
  }
  const command = q => control(request => room.env.MOVEMENT_CONTROL.command(request ? { ...q, request } : q));
  const streams = room.env.MOTION_CONTROL;
  const peers = room.islandName ? outsidePeers(room) : null;
  // A metered home without a charge for them keeps to RPC. Its limits must see every call.
  const charge = metered ? streams.charge : null;
  const links = peers && (charge || !metered) ? motionLinks(streams, room.islandName.slice(7), charge, () => stats.linkOpens++) : null;
  // Only numbered homes give each other their players off the main island. The older single Room has them all.
  const eligible = p => free(p) && (p.zone === OUTSIDE || !!peers && linkedZone(p.zone, room.env));
  const matches = (entry, p) => entry.player === p && eligible(p) && entry.body === p.body &&
    entry.session === p.motionSession;
  let flow = 0;
  let timer = null, until = 0, wake = Infinity, probe = Infinity, failed = 0;
  // PROBE_TIMER=1: a timer in this object starts the probes, and the alarm only the renewals. Each alarm is a billed
  // write and request, and a probe comes round every 800 ms. The timer is set as a home event's or an alarm's own pass
  // ends, never from a hint, and one lost with the object costs at most the wait for the next renewal.
  const timed = peers && room.env.PROBE_TIMER === "1";
  let probing = null;
  const entries = new Map(), retired = new Set();
  // One outstanding pair per input owner and one for the whole home's view.
  // Reuse the captured request, including sequence or listener acknowledgments.
  // Both pay the full charge. Only the first result (including refusal) applies.
  const hedged = new Set();
  // `repeat`: this is already the second send, after a whole pass was lost.
  async function dispatch(scope, rpc, link, repeat = false) {
    const before = revision, expires = Date.now() + 2000, pair = !!peers && !repeat && !hedged.has(scope);
    let second = null, timer;
    // The one second send, always an RPC: after a second, or once the link
    // that carried the first is lost. Each is counted under its own reason.
    function again(reason) {
      if (second) return second;
      if (!pair || before !== revision || Date.now() >= expires) return null;
      if (scope === "view" && plan.expiresAt <= Date.now()) return null;
      hedged.add(scope);
      stats[reason]++;
      second = rpc();
      Promise.allSettled([first, second]).then(() => hedged.delete(scope));
      return second;
    }
    const linked = links && link();
    if (linked) stats.linkCalls++;
    const first = linked ? linked.catch(error => again("linkRepeats") || Promise.reject(error)) : rpc();
    if (!pair) return deadline(first);
    try {
      const copy = new Promise(resolve => {
        timer = setTimeout(() => {
          const sent = again(scope === "view" ? "viewHedges" : "inputHedges");
          if (!sent) return;
          resolve(sent);
          if (linked) links.stalled();
        }, 1000);
      });
      return await deadline(Promise.race([first, copy]));
    } finally { clearTimeout(timer); }
  }
  // The whole pass in one message to each node and one back (MOTION_PASS), where the plan offers it and every link
  // is open. Null when it was not sent. A late or lost one gives up its links, and the caller sends the same poses and
  // listeners once more by RPC, unless they changed: an owner takes a repeat as the first, and each listener's view
  // is read again from its last acknowledged cursor.
  async function whole(drafts, listeners) {
    const before = revision, moves = new Map([...drafts].map(([owner, { updates }]) => [owner, updates]));
    const sent = plan.passes && links?.pass(plan.epoch, moves, listeners);
    if (!sent) return null;
    stats.linkCalls++;
    let timer;
    try {
      const parts = await Promise.race([sent, new Promise(resolve => { timer = setTimeout(resolve, 1000); })]);
      if (parts?.every(p => p.inputs?.length === p.owners.length)) return {
        inputs: new Map(parts.flatMap(p => p.owners.map((owner, i) => [owner, p.inputs[i]]))),
        views: parts.map(p => p.view)
      };
    } catch { /* The link was lost with it. */ }
    finally { clearTimeout(timer); }
    if (before !== revision || plan.expiresAt <= Date.now()) throw new Error("Movement service timeout");
    stats.linkRepeats++;
    links.stalled();
    return { repeat: true };
  }
  let plan = null, refresh = false, running = null, pending = false, retry = 0, renew = 0;
  let revision = 0, backoff = 500, resyncs = 0, unserved = 0, memberRetry = Infinity;
  // Only one pass runs per home. Keep the failed operation, never the
  // exception text or the members of the affected group.
  let stage = "reconcile";
  const stats = { admissions: 0, renewals: 0, moves: 0, routed: 0, served: 0, failures: 0,
    inputBatches: 0, frameWrites: 0, inputHedges: 0, viewHedges: 0, controlHedges: 0, topologyCopies: 0,
    linkOpens: 0, linkCalls: 0, linkRepeats: 0,
    failureStage: "none", firstStage: "none", firstReason: "none",
    firstAt: 0, lastAt: 0, resyncs: 0, since: Date.now() };
  const current = e => matches(e, room.players.get(e.id)) && !e.player.held &&
    (!peers || e.player.seat?.until > Date.now());
  const active = e => current(e) && e.lease?.state === "active" && !e.lease.awaiting && e.lease.expiresAt > Date.now();
  function invalidate() {
    revision++;
    refresh = true;
    for (const e of entries.values()) e.rows.clear();
  }
  function notify(e, lease) {
    if (!lease && !e.notified) return;
    e.notified = !!lease;
    room.voiceMovement?.(e.player, lease);
    room.actionMovement?.(e.player, lease);
  }
  function install(e, lease) {
    if (e.lease?.generation !== lease.generation || e.lease?.state !== lease.state) {
      if (e.lease) retired.add(e.lease.owner);
      invalidate();
      e.sent = -1;
    }
    e.lease = { ...lease, session: e.session };
    e.sequence = Math.max(e.sequence, lease.sequence || 0);
    notify(e, active(e) ? e.lease : null);
  }
  function changed(p) {
    const at = entries.get(p.id);
    // A fighter off the main island has left the fight: under a new membership the arena gives it to the other.
    if (at && p.sharedFight && p.zone !== OUTSIDE && at.zone === OUTSIDE) p.motionSession = null;
    // Nothing of a player who neither was nor is linked is in the plan.
    if (!at && !eligible(p)) {
      p.motionSession = null;
      return;
    }
    // Another zone keeps the membership, so the plan stands for everyone. A zone of the same place keeps the view too.
    if (at && at.zone !== p.zone && current(at)) {
      const together = seenTogether(at.zone, p.zone);
      at.zone = p.zone;
      notify(at, active(at) ? at.lease : null);
      if (!together) {
        peers?.clear(p);
        revision++; // A view on its way is of the place they left.
      }
      kick();
      return;
    }
    peers?.clear(p);
    if (!eligible(p) || room.players.get(p.id) !== p) p.motionSession = null;
    else if (!p.motionSession) {
      p.motionSession = crypto.randomUUID();
      if (!p.held) room.saveAttachment(p);
    }
    const e = entries.get(p.id);
    if (e && !current(e)) {
      e.retryAt = 0;
      notify(e, null);
    }
    invalidate();
    kick();
  }

  // A missing reply is not a failed operation. Re-read the same opaque connection
  // before reissuing a stop or trying to install its replacement.
  async function reconcile(e) {
    const p = room.players.get(e.id);
    const keep = matches(e, p), hold = keep && p.held;
    const request = { id: e.id, session: e.session };
    if (e.uncertain || e.lease && e.lease.expiresAt <= Date.now()) {
      let a = await command({ ...request, op: "read" });
      if (a.ok && a.state === "active" && keep && !hold) a = await command({ ...request, op: "recover" });
      if (!a.ok && a.code !== "stale") throw new Error("Pending recovery");
      if (a.ok) install(e, a);
      else e.lease = null;
      e.uncertain = false;
    }
    if (!keep || hold) {
      if (e.lease && (!hold || e.lease.state !== "held")) {
        e.uncertain = true;
        const a = await command({ ...key(e), op: hold ? "hold" : "release" });
        if (!a.ok) throw new Error("Unconfirmed departure");
        e.uncertain = false;
        retired.add(e.lease.owner);
        invalidate();
        if (hold) install(e, a);
      }
      if (!keep) entries.delete(e.id);
      return;
    }
    if (!current(e) || active(e)) return;
    e.uncertain = true;
    const admit = replace => command({ ...request, op: "admit", replace, zone: "outside", body: e.body, seat: e.player.seat });
    let a = await admit(0);
    // A restarted home has forgotten its players' last connections. Replace exactly the one
    // the directory names, once, and only for the connection that is still the player's.
    if (a.code === "stale" && a.generation && current(e)) a = await admit(a.generation);
    if (a.ok && a.state === "held") a = await command({ ...request, op: "resume", owner: a.owner, generation: a.generation });
    if (!a.ok || a.state !== "active" || a.awaiting) throw new Error("Admission unavailable");
    e.uncertain = false;
    stats.admissions++;
    install(e, a);
  }

  function groups() {
    const byOwner = new Map();
    // A lease whose last control operation has no confirmed result is not
    // renewed, written or served until it has been read back.
    for (const e of entries.values()) if (active(e) && !e.uncertain) {
      const owner = e.lease.owner;
      if (!byOwner.has(owner)) byOwner.set(owner, []);
      byOwner.get(owner).push(e);
    }
    return byOwner;
  }

  function recordFailure(error) {
    if (!stats.failures) {
      stats.firstStage = stage;
      stats.firstReason = classify(error);
      stats.firstAt = Date.now();
    }
    stats.failures++;
    stats.failureStage = stage;
    stats.lastAt = Date.now();
  }

  function retryMember(e, error) {
    recordFailure(error);
    peers?.clear(e.player);
    e.sent = -1;
    e.rows.clear();
    e.delay = Math.min(5000, e.delay ? 2 * e.delay : 500);
    e.retryAt = Date.now() + e.delay;
    memberRetry = Math.min(memberRetry, e.retryAt);
  }

  async function pass() {
    // A refusal is local to that membership. No answer at all still
    // stops directory calls and backs off the entire home after delivery.
    let deferred = null;
    memberRetry = Infinity;
    const attempt = async e => {
      if (deferred) return;
      if (e.retryAt > Date.now()) {
        memberRetry = Math.min(memberRetry, e.retryAt);
        return;
      }
      try {
        await reconcile(e);
        e.retryAt = e.delay = 0;
      } catch (error) {
        e.uncertain = true;
        notify(e, null);
        if (!answered.has(error?.message)) {
          deferred = error;
          return;
        }
        retryMember(e, error);
      }
    };
    // The first alone: if the directory gives it no answer, nobody else asks. Then a few at a time.
    let first = true;
    const attemptAll = async list => {
      for (let i = 0; i < list.length;) {
        const n = first ? 1 : BATCH;
        first = false;
        await Promise.all(list.slice(i, i += n).map(attempt));
      }
    };
    await attemptAll([...entries.values()].filter(e => e.uncertain || !active(e)));
    // A connection that replaces another is entered once the old one is released.
    const joining = [];
    for (const p of room.players.values()) if (!entries.has(p.id) && eligible(p) && !p.held && p.motionSession) {
      const e = { player: p, id: p.id, session: p.motionSession, body: p.body, zone: p.zone, told: null, said: null, blendTo: null, blendK: 0, sent: -1, again: Infinity, sequence: 0, rows: new Map() };
      entries.set(p.id, e);
      joining.push(e);
    }
    await attemptAll(joining);
    await deliver();
    if (deferred) {
      stage = "reconcile";
      throw deferred;
    }
  }

  async function deliver() {
    if (pending && refresh) return;
    // Reconciliation can take seconds. Read the clock again for the lease gates.
    const now = Date.now();
    if (now >= renew) {
      stage = "renew";
      if (entries.size && room.authority) room.serverProps?.refreshCover();
      for (const [owner, group] of groups()) {
        const sample = room.motionPressure?.(owner);
        const occupancy = room.env.MOVEMENT_HOST === "partitioned";
        const members = group.map(e => ({ ...key(e), movable: (occupancy || !!sample) && !e.player.duelRec && !e.player.sharedFight &&
          !e.player.cabinet && !e.player.door && !e.player.blendTo && !e.player.ko }));
        for (const e of group) e.uncertain = true;
        const a = await command({ op: "renew", owner, members, sample, occupancy });
        if (!a.ok || a.recover) throw new Error("Lost membership");
        for (const e of group) {
          const moved = a.moved?.id === e.id;
          if (!moved && !a.accepted.includes(e.id)) {
            notify(e, null);
            retryMember(e, new Error("Missing renewal"));
            continue;
          }
          e.uncertain = false;
          install(e, moved ? a.moved : { ...e.lease, expiresAt: a.expiresAt });
          // Its owner has restarted without this pose.
          if (a.lost?.includes(e.id)) e.sent = -1;
        }
        stats.renewals++;
      }
      renew = now + RENEW;
    }
    if (refresh || plan && plan.expiresAt <= now + RENEW) {
      stage = "topology";
      const before = revision;
      const previous = [...retired], epoch = failed;
      const result = peers ? await control(request => streams.shared(epoch, previous, request)) :
        await bounded(streams.sync(null, previous));
      if (metered && result.ok) {
        if (!Number.isSafeInteger(result.copies) || result.copies < 0) throw new Error("Topology unavailable");
        stats.topologyCopies += result.copies;
      }
      if (!result.ok) throw new Error("Topology unavailable");
      if (revision !== before) return;
      failed = 0;
      peers?.install(result);
      retired.clear();
      // A newer membership revision explains the last resync. Count only
      // epochs that are lost again on the same membership.
      if (peers && plan && result.revision !== plan.revision) resyncs = 0;
      plan = result;
      refresh = false;
      for (const e of entries.values()) e.rows.clear();
    }
    if (!plan || refresh) return;
    const before = revision;
    let replaceGraph = false;
    stage = "input";
    const byOwner = groups();
    if (plan.links && now < flow) links?.keep(byOwner.keys(), plan.nodes);
    else links?.close();
    const listener = e => {
      const item = { key: key(e), position: place(e.player) };
      if (peers) {
        item.ack = peers.cursor(e.player);
        if (e.player.sharedFight?.other) item.target = e.player.sharedFight.other;
      }
      return item;
    };
    const drafts = new Map();
    for (const [owner, group] of byOwner) {
      const updates = [], sent = [];
      for (const e of group) {
        const p = e.player;
        room.authority?.settle(p, Date.now());
        const seq = p.poseSeq || 0;
        // Those who still see a player where they were hear that they left. Nobody is shown the position they brought.
        const away = stale(p);
        if (away ? e.told === null || e.told === NOWHERE || seenTogether(e.told, p.zone) :
          seq === e.sent && e.told === p.zone && now < e.again && said(e, p) && !stepped(e, p)) continue;
        const zone = away ? NOWHERE : p.zone;
        e.sequence = Math.max(Date.now(), e.sequence + 1);
        const update = { ...key(e), zone: "outside", sequence: e.sequence, ...position(p) };
        if (peers) {
          const look = away ? NOWHERE + ";" : outsideLook(p, zone);
          if (look) update.look = look;
        }
        updates.push(update);
        sent.push([e, seq, zone, statusOf(p), p.blendTo || null, p.blendK || 0]);
      }
      if (updates.length) drafts.set(owner, { updates, sent });
    }
    if (drafts.size) flow = now + 1250;
    const listeners = new Map();
    if (peers) for (const [owner, group] of byOwner) listeners.set(owner, group.map(listener));
    const all = listeners.size ? await whole(drafts, listeners) : null;
    const batches = await Promise.allSettled([...drafts].map(async ([owner, { updates, sent }]) => {
      const epoch = plan.epoch;
      const result = all?.inputs?.get(owner) || await dispatch(owner, async () => rpcValue(streams.input(owner, epoch, updates)),
        () => links.input(owner, epoch, updates), !!all);
      // Count the durable receipt even if the relay needs a new epoch.
      // An RPC with no reply contributes to failures, never an inferred write.
      if (result.inputBatches === 1) stats.inputBatches++;
      if (Number.isSafeInteger(result.frameWrites)) stats.frameWrites += result.frameWrites;
      if (peers && result.code === "resync") { replaceGraph = true; return; }
      if (!result.ok || result.accepted !== updates.length) {
        // The owner answered and did not take every pose: its members are in doubt.
        for (const e of byOwner.get(owner)) e.uncertain = true;
        throw new Error("Lost pose");
      }
      for (const [e, seq, zone, status, blendTo, blendK] of sent) {
        e.told = zone;
        e.again = seq === e.sent && e.said && same(status, e.said) && blendTo === e.blendTo && blendK === e.blendK ? Infinity : now + REPEAT;
        e.said = status;
        e.blendTo = blendTo; e.blendK = blendK;
        e.sent = seq;
      }
      stats.moves += updates.length;
    }));
    const rejected = batches.find(r => r.status === "rejected");
    if (rejected) throw rejected.reason;
    if (before !== revision) return;
    stage = "view";
    const serve = result => {
      if (before !== revision) return;
      if (peers && result.code === "resync") { replaceGraph = true; return; }
      if (!result.ok) {
        // An explicit refusal can mean an assignment changed. Fail closed for
        // every listener. A call with no answer says nothing.
        for (const group of byOwner.values()) for (const e of group) e.uncertain = true;
        throw new Error("Lost view");
      }
      for (const view of result.views) {
        const receiver = entries.get(view.id);
        if (!receiver || !active(receiver)) continue;
        if (peers) {
          const count = peers.receive(receiver.player, view.rows, view.cursor);
          if (count) until = flow = Date.now() + 1250;
          stats.routed += count;
          stats.served += count;
          continue;
        }
        for (const row of view.rows) {
          const actor = entries.get(row.id);
          if (actor && active(actor) && row.generation === actor.lease.generation && row.owner === actor.lease.owner) {
            receiver.rows.set(row.id, row);
            stats.routed++;
          }
        }
      }
    };
    if (all?.views && !replaceGraph) all.views.forEach(serve);
    else if (peers && byOwner.size && !replaceGraph) {
      const epoch = plan.epoch;
      // Each listener's place and cursor as they are now that its own poses are in.
      for (const [owner, group] of byOwner) listeners.set(owner, group.map(listener));
      serve(await dispatch("view", async () => rpcValue(streams.pickHome(epoch, [...listeners.values()].flat())),
        () => links.view(epoch, listeners), !!all));
    } else if (!peers) {
      const reads = await Promise.allSettled([...byOwner.values()].map(async group =>
        serve(await bounded(streams.pickMany(plan.epoch, group.map(listener))))));
      const lost = reads.find(r => r.status === "rejected");
      if (lost) throw lost.reason;
    }
    if (!replaceGraph) resyncs = unserved = 0;
    else if (before === revision) {
      failed = plan.epoch;
      stage = "resync";
      stats.resyncs++;
      // Membership changes excuse a resync, not an endless one: more than eight
      // in a row with no view served is a loss whatever explains each of them.
      if (++resyncs > 2 || ++unserved > 8) throw new Error("Repeated topology loss");
      invalidate();
      pending = true;
    }
  }

  // Follow changing remote poses in short bursts. An idle home checks the
  // directory revision and its views on the shared alarm, even if its last
  // plan had no remote listeners. This also discovers a newly occupied home.
  function poll() {
    if (!peers || timer || Date.now() >= until || !entries.size || retry) return;
    timer = setTimeout(() => { timer = null; kick(); }, 75);
  }

  function kick() {
    pending = true;
    if (running || retry > Date.now()) return;
    wake = Infinity;
    running = Promise.resolve().then(async () => {
      pending = false;
      const prior = renew, priorRetry = memberRetry;
      try {
        stage = "reconcile";
        room.actionBatch?.(true);
        try { await pass(); }
        finally { room.actionBatch?.(false); }
        backoff = 500;
        retry = 0;
      } catch (error) {
        recordFailure(error);
        // A second failure in a row clears every remote view. One lost reply
        // repairs itself from each listener's acknowledged cursor.
        if (backoff > 500) peers?.reset();
        invalidate();
        for (const e of entries.values()) {
          e.sent = -1;
          // Only a lease this pass left in doubt loses its voice and action
          // consumers. A failed pose write or view read changes no assignment.
          if (!e.uncertain) continue;
          notify(e, null);
          peers?.clear(e.player);
        }
        retry = Date.now() + backoff;
        backoff = Math.min(5000, backoff * 2);
      } finally {
        running = null;
        if (retry || !entries.size) links?.close();
        poll();
        // A renewal that fell due while this pass ran was not made by it, and
        // its alarm found the pass running. It needs one more pass at once.
        if ((pending || entries.size && Math.min(renew, memberRetry) <= Date.now()) && !retry) kick();
        else {
          const now = Date.now(), due = probe;
          if (!peers || !entries.size || retry) probe = Infinity;
          else if (probe <= now || probe === Infinity) probe = now + 800;
          if (timed) {
            clearTimeout(probing);
            probing = probe === Infinity ? null : setTimeout(() => { probing = null; tick(); }, probe - now);
          }
          if (retry || renew !== prior || probe !== due || memberRetry !== priorRetry) await room.scheduleAlarm(true);
        }
      }
    });
    room.background(running);
  }

  // A probe that is due is named again as its pass starts, so the alarm that
  // started it registers the next one itself. Named when the pass ended, the
  // probe pulled the alarm earlier about once a second, and the home's replies
  // and calls wait while the platform confirms an alarm moved earlier.
  function tick() {
    const now = Date.now();
    if (probe <= now) probe = now + 800;
    if (entries.size || refresh || retry) kick();
  }

  return {
    changed,
    tick,
    ready(epoch) {
      if (!peers || !entries.size || epoch < (plan?.epoch || 0)) return;
      if (plan?.epoch !== epoch) refresh = true;
      const now = Date.now();
      until = now + 1250;
      // Older nodes may still call during a rolling upgrade.
      // A hint comes from a publication. Starting a timer here can inherit
      // that RPC chain, then publish again when a pose arrives before the
      // poll. Only a home event or alarm may start a new burst. A pass in
      // progress already schedules its own polls, as does a pending retry.
      if (timer === null && !running && !retry && wake === Infinity) {
        wake = now + 75;
        room.background(room.scheduleAlarm());
      }
    },
    outsideProfiles() {
      return peers && !refresh && plan?.expiresAt > Date.now() ? plan.profiles : [];
    },
    sees(p, id, generation) {
      return !!(peers && !refresh && plan?.expiresAt > Date.now() && this.assignment(p) &&
        peers.sees(p, id, generation));
    },
    // How many players of other homes `p` is being sent.
    across: p => peers?.count(p) || 0,
    deadline() {
      // A pass in progress asks for its own alarm when it ends. Until then the
      // room keeps what is already named: the next probe and the next renewal,
      // or a wake within one renewal. A renewal already due is the pass's own,
      // or runs as it ends.
      const now = Date.now(), next = timed ? Infinity : probe;
      if (running) return Math.min(next, renew > now ? renew : Infinity, now + RENEW);
      return retry || (entries.size ? Math.min(next, wake, memberRetry, renew || Date.now() + RENEW) : Infinity);
    },
    assignment(p) {
      const e = entries.get(p.id);
      return e && e.player === p && active(e) && e.notified ? e.lease : null;
    },
    // Keep the ordinary state format, cosmetics and audience rules. A delayed sample
    // can never move a listener backwards. Fall through to the Room for fresher poses.
    deliver(all) {
      if (room.env.MOVEMENT_HOST !== "live" || refresh || !plan || all.length < 2 ||
          !all.every(p => this.assignment(p))) return false;
      const state = room.stateOf(all);
      for (const p of all) {
        const e = entries.get(p.id), ps = state.ps.slice();
        for (let i = 0; i < all.length; i++) {
          const actor = entries.get(all[i].id), row = e.rows.get(actor.id);
          if (!row || row.sequence !== actor.sequence || actor.sent !== (actor.player.poseSeq || 0)) continue;
          const at = 5 * i;
          ps[at + 1] = row.x; ps[at + 2] = row.y; ps[at + 3] = row.z; ps[at + 4] = row.yaw;
          stats.served++;
        }
        room.send(p.ws, { ...state, ps });
      }
      return true;
    },
    stats: () => {
      let notified = 0;
      for (const e of entries.values()) if (e.notified) notified++;
      return { ...stats, tracked: entries.size, notified };
    },
    async settled() { while (running) await running; },
    // The pass in flight, or null. Room snapshots keep passes chained while players move, so settled() may
    // not return on a busy home. A caller that needs only a change it has already made awaits this
    // twice: the pass in flight may have begun before the change, the one chained behind it cannot have.
    passing: () => running
  };
}
