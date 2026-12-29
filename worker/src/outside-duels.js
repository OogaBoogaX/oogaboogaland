// Use one authority for every duel on a numbered island, including two people
// on the same socket home. A missed response is repaired on movement renewal.
// Never retry a hit or turn transport failure into a second, local fight.
import { multiplayerRuntime } from "./multiplayer-runtime.js";
import "../../src/js/voice-blend.js";
import "../../src/js/duel-rules.js";
const R = globalThis.BL.duelRules;
const enabled = room => multiplayerRuntime(room.env) && room.env.DUEL_PILOT === "1" &&
  room.env.INTERACTION_PILOT === "1" && !!room.islandName && !!room.motion;
const eligible = (room, p) => p && p.body && !p.body.startsWith("gorilla:") && p.zone === "outside" &&
  !p.suite && !p.held && !p.pokerVoice && !p.travel && !p.cabinet && room.motion.assignment(p);
// Blocking stops invitations and attacks. An already accepted pair may
// still leave the ring or yield. Both homes must match that same fight.
const visible = (room, p, id, generation) => room.players.has(id) ?
  eligible(room, room.players.get(id))?.generation === generation : room.motion.sees(p, id, generation);
const sees = (room, p, id, generation, exit) => (!p.pm.blocked.includes(id) ||
  exit && p.sharedFight?.id === exit && p.sharedFight.other === id) && visible(room, p, id, generation);

// Keep the two most recent accepted feet positions. Never sweep through
// a teleport, a stale update or another owner's view.
export function rememberDuelPose(room, p) {
  const lease = eligible(room, p);
  if (!lease) return;
  const sample = p.fightSample ||= {};
  const now = Date.now(), same = sample.duel === p.sharedFight.id;
  // A refillable distance allowance tolerates a few poses in one network
  // burst without allowing a full hop every message or after a handoff.
  // Suppress outgoing damage until the movement debt clears. Never freeze
  // the socket or let an impossible move confer immunity from incoming hits.
  const available = same ? Math.min(4, sample.left + Math.max(0, now - sample.next) * .016) : 4;
  sample.left = available - (same ? Math.hypot(p.x - sample.nextX, p.y - sample.nextY, p.z - sample.nextZ) : 0);
  sample.x = sample.nextX; sample.y = sample.nextY; sample.z = sample.nextZ;
  sample.nextX = p.x; sample.nextY = p.y; sample.nextZ = p.z;
  sample.at = sample.generation === lease.generation && sample.session === lease.session &&
    sample.duel === p.sharedFight.id ? sample.next : undefined;
  sample.next = now;
  sample.generation = lease.generation;
  sample.session = lease.session;
  sample.duel = p.sharedFight.id;
}

export function duelPose(room, id, actor, generation, exit) {
  if (!enabled(room)) return null;
  const p = room.players.get(id), lease = eligible(room, p);
  if (!lease || !sees(room, p, actor, generation, exit) || room.authority && !room.authority.current(p)) return null;
  const at = Date.now();
  // An idle target may have reached the ground since its last socket
  // update. A correction breaks continuity with both historical poses.
  const settled = room.authority?.settle(p, at);
  // A transfer can complete between poses. Preserve the accumulated
  // distance debt but start a fresh segment under the verified lease.
  if (p.sharedFight && (settled || p.fightSample?.generation !== lease.generation || p.fightSample.session !== lease.session)) {
    rememberDuelPose(room, p);
    p.fightSample.at = undefined;
  }
  const sample = p.fightSample;
  const current = sample && sample.duel === p.sharedFight?.id && sample.generation === lease.generation &&
    sample.session === lease.session;
  const canHit = !!current && sample.left + (at - sample.next) * .016 >= 0;
  const before = canHit && at - sample.at <= 250 && sample.nextX === p.x && sample.nextY === p.y && sample.nextZ === p.z &&
    Math.hypot(p.x - sample.x, p.y - sample.y, p.z - sample.z) <= 5 ?
      { x: sample.x, y: sample.y, z: sample.z, at: sample.at, end: sample.next } : null;
  return { id, session: lease.session, generation: lease.generation, owner: lease.owner, body: p.body,
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, at, before, canHit };
}

function finish(p) {
  p.sharedFight = p.fightSample = p.duelShotIntent = p.duelWind = p.duelSwing = null;
}

// A fight can start as its fighter leaves the main island, where nobody can answer for it. They give up the membership
// it was made under, as a fighter does who leaves later (island-motion.js), and the arena gives it to the other.
function leftBefore(room, p, session) {
  if (!p || p.held || p.zone === "outside" || !session || p.motionSession !== session) return false;
  p.motionSession = null;
  room.motion.changed(p);
  return true;
}

export function duelDelivery(room, target, actor, rev, frames) {
  if (!enabled(room)) return;
  const p = room.players.get(target.id), lease = eligible(room, p);
  if (frames.some(m => m.op === "start") && leftBefore(room, p, target.session)) return;
  if (!lease || lease.session !== target.session || lease.generation !== target.generation ||
      !sees(room, p, actor.id, actor.generation, frames.length === 1 && frames[0].op === "end" && frames[0].id) || rev < (p.fightRev || 0)) return;
  p.fightRev = rev;
  for (const m of frames) {
    if (m.op === "start") {
      p.sharedFight = { id: m.id, other: actor.id, x: m.x, z: m.z };
      rememberDuelPose(room, p);
      p.challenging = 0;
    }
    if (m.op === "end" && p.sharedFight?.id === m.id) finish(p);
    if (m.op === "challenging") p.challenging = m.to;
    if (m.op === "declined" && m.from === p.challenging) p.challenging = 0;
    room.send(p.ws, m.op === "start" || m.op === "end" ? { ...m, shared: true } : m);
  }
}

// The browser reserves sixteen flags. Leave a slot for the listener's own
// duel and send changes only for visible pairs within the existing toast radius.
function spectators(room, p, stage) {
  if (!stage) return;
  const old = p.watchedDuels;
  if (!stage.pairs.length && !old?.size) return;
  const next = new Map();
  if (eligible(room, p)) for (const d of stage.pairs) {
    if (p.id === d.a || p.id === d.b || Math.hypot(p.x - d.x, p.z - d.z) >= 60 ||
        !sees(room, p, d.a, d.ga) || !sees(room, p, d.b, d.gb)) continue;
    next.set(d.id, d);
    if (next.size === 15) break;
  }
  if (old) for (const id of old.keys()) if (!next.has(id)) {
    const end = stage.ended.find(m => m.id === id);
    room.send(p.ws, end || { t: "duel", op: "unwatch", id });
  }
  for (const d of next.values()) {
    const before = old?.get(d.id);
    if (!before) {
      const { id, a, b, x, z, hp, at } = d;
      room.send(p.ws, { t: "duel", op: "start", id, a, b, x, z, at, hp, now: Date.now() });
    } else if (before.hp[0] !== d.hp[0] || before.hp[1] !== d.hp[1])
      room.send(p.ws, { t: "duel", op: "hp", id: d.id, hp: d.hp });
  }
  p.watchedDuels = next;
}

export function restoreDuel(room, p, state, stage) {
  if (!enabled(room) || !state) return;
  for (const frame of state.results) {
    if (room.send(p.ws, { ...frame, shared: true, recovered: true }) === false) throw new Error("Duel delivery closed");
    if (p.sharedFight?.id === frame.id) finish(p);
  }
  if (state.rev < (p.fightRev || 0)) return;
  p.fightRev = state.rev;
  spectators(room, p, stage);
  p.challenging = state.challenge || 0;
  const d = state.start, other = d?.a === p.id ? d.b : d?.a;
  if (d && leftBefore(room, p, p.motionSession)) return;
  // Renewal may precede the new visibility plan during a transfer. Wait for
  // a confirmed view instead of treating that gap as a terminal result.
  // The writer proves membership even if this home missed the start
  // before a block. Restore the exit path without revealing the opponent.
  if (d && (!eligible(room, p) || !visible(room, p, other, state.generation))) return;
  if (p.sharedFight && p.sharedFight.id !== d?.id) {
    room.send(p.ws, { t: "duel", op: "end", id: p.sharedFight.id, reason: "lost" });
    finish(p);
  }
  if (!d) return;
  const check = Math.hypot(p.x - d.x, p.z - d.z) > R.RADIUS;
  const out = check || state.outside === true || !!p.sharedFight?.out;
  p.sharedFight = { id: d.id, other, x: d.x, z: d.z, out };
  if (p.fightSample?.duel !== d.id) rememberDuelPose(room, p);
  if (out) routeDuel(room, p, { op: "bounds" });
  // An existing fight may still end at the boundary after a block.
  // Do not refresh the blocked opponent on the page.
  if (p.pm.blocked.includes(other)) return;
  room.send(p.ws, { ...d, shared: true });
  room.send(p.ws, { t: "duel", op: "hp", id: d.id, hp: d.hp });
}

async function route(room, p, msg, at, ws, lease, fight, shot, swing, admitted) {
  const id = msg.to || (msg.op === "cancel" ? p.challenging : fight?.other);
  const profile = room.players.has(id) ? eligible(room, room.players.get(id)) :
    room.motion.outsideProfiles().find(row => row.id === id);
  const exit = msg.op === "bounds" || msg.op === "forfeit" ? fight?.id : undefined;
  if (!profile || !sees(room, p, id, profile.generation, exit)) return "offline";
  const peer = room.players.has(id) ? room : room.env.ROOM.getByName("island:" + profile.home);
  const other = await peer.duelPose(id, p.id, lease.generation, exit);
  // These replies contain records only. Release each RPC wrapper even
  // when the answer is stale or the caller has already timed out.
  other?.[Symbol.dispose]?.();
  const current = duelPose(room, p.id, id, profile.generation, exit);
  if (!other || other.generation !== profile.generation || !current || current.session !== lease.session ||
      current.generation !== lease.generation || p.ws !== ws) return "offline";
  const actor = admitted || current;
  if (admitted && (actor.body !== current.body || actor.session !== current.session ||
      actor.generation !== current.generation || p.sharedFight?.id !== fight.id)) return "offline";
  actor.at = at;
  const result = await room.env.MOVEMENT_CONTROL.command({ op: "interaction", mode: "duel", frame: msg,
    actor, peer: other, duel: fight?.id, shot, swing, admitted: !!admitted });
  result?.[Symbol.dispose]?.();
  if (!result?.ok) return result?.code || "offline";
  // Only a confirmed inside pose can clear the writer's outside timer.
  // A late reply must not clear a later renewal's pending check.
  if (msg.op === "bounds" && fight && p.sharedFight === fight &&
      Math.hypot(actor.x - fight.x, actor.z - fight.z) <= R.RADIUS) fight.out = false;
  const [own, theirs] = result.frames;
  if (own.length) duelDelivery(room, actor, other, result.rev, own);
  if (theirs.length) await peer.duelDelivery(other, actor, result.rev, theirs);
  if (msg.op === "cancel" && p.challenging === id) p.challenging = 0;
  return "";
}

// The combined profile resolves each server-computed segment, including
// misses. The earlier pilot pairs one cosmetic segment with one claim.
export function admitDuelShot(room, p, path) {
  if (room.authority) {
    if (p.sharedFight) routeDuel(room, p, { op: "hit", kind: "shot" }, { claimed: Date.now(), path }, true);
    return;
  }
  const intent = p.duelShotIntent, lease = eligible(room, p);
  p.duelShotIntent = null;
  if (!lease || intent.ws !== p.ws || intent.generation !== lease.generation || intent.session !== lease.session ||
      intent.duel !== p.sharedFight?.id || Date.now() - intent.at > 250) return;
  routeDuel(room, p, { op: "hit", kind: intent.kind }, { claimed: intent.at, path });
}

function sameFight(p, lease, proof) {
  return proof && proof.ws === p.ws && proof.session === lease.session &&
    proof.generation === lease.generation && proof.duel === p.sharedFight?.id;
}

// The client sends the cosmetic swing before its hit. Bind exactly one
// accepted strike and the preceding hold, if any, to this socket and fight.
export function admitDuelSwing(room, p, bash = false) {
  const lease = eligible(room, p), wind = p.duelWind;
  p.duelWind = p.duelSwing = null;
  if (!lease || !p.sharedFight) return;
  p.duelSwing = { at: Date.now(), ws: p.ws, session: lease.session,
    generation: lease.generation, duel: p.sharedFight.id, wind: sameFight(p, lease, wind) ? wind.at : 0 };
  if (room.authority) routeDuel(room, p, { op: "hit", kind: bash ? "bash" : "charged" }, undefined, true);
}

export function routeDuel(room, p, msg, shot, automatic = false) {
  if (!enabled(room)) return false;
  if (msg.op === "hit" && room.authority && !automatic) return true;
  const lease = eligible(room, p), ws = p.ws, now = Date.now(), fight = p.sharedFight;
  const refuse = reason => {
    if (p.ws === ws && room.players.get(p.id) === p && msg.to)
      room.send(ws, { t: "duel", op: "refused", to: msg.to, reason });
  };
  if (!lease || !room.env.MOVEMENT_CONTROL) { refuse("zone"); return true; }
  if (msg.op === "wind" || msg.op === "relax") {
    p.duelSwing = null;
    p.duelWind = msg.op === "wind" && fight ? { at: now, ws, session: lease.session,
      generation: lease.generation, duel: fight.id } : null;
    return true;
  }
  let swing, admitted;
  if (msg.op === "hit") {
    // Snapshot at admission. A turn while a prior attack waits for the
    // peer must never redirect a strike, nor may a stale lease land one.
    if (automatic) {
      if (!fight) return true;
      const id = fight.other;
      const other = room.players.has(id) ? eligible(room, room.players.get(id)) :
        room.motion.outsideProfiles().find(row => row.id === id);
      if (!other || !(admitted = duelPose(room, p.id, id, other.generation))) return true;
    }
    const strike = p.duelSwing;
    p.duelSwing = p.duelWind = null;
    if (msg.kind === "swing" || msg.kind === "charged" || automatic && msg.kind === "bash") {
      if (!sameFight(p, lease, strike) || now - strike.at > 250) return true;
      swing = { at: strike.at, wind: strike.wind };
    }
  }
  if (msg.op === "hit" && (msg.kind === "shot" || msg.kind === "head") && !shot) {
    if (fight) p.duelShotIntent = { at: now, ws, generation: lease.generation, session: lease.session,
      duel: fight.id, kind: msg.kind };
    return true;
  }
  // Bound work BEFORE any cross-home read. The host also applies duel.js's hit
  // burst and countdown. A timeout drops a request without replaying it.
  const hit = msg.op === "hit", key = hit ? "fightHits" : "fightControls";
  const burst = hit ? R.HIT_BURST : R.CONTROL_BURST, rate = hit ? R.HIT_HZ : R.CONTROL_HZ;
  const bucket = p[key] ||= { at: now, tokens: burst };
  bucket.tokens = Math.min(burst, bucket.tokens + (now - bucket.at) * rate / 1000);
  bucket.at = now;
  if (bucket.tokens < 1 || (p.fightPending || 0) >= 8) { refuse("rate"); return true; }
  bucket.tokens--;
  p.fightPending = (p.fightPending || 0) + 1;
  const job = (p.fightJob || Promise.resolve()).then(async () => {
    let timer;
    try {
      if (Date.now() - now > 500) return;
      const result = await Promise.race([route(room, p, msg, now, ws, lease, fight, shot, swing, admitted),
        new Promise(resolve => { timer = setTimeout(resolve, 1000, "offline"); })]);
      if (result) refuse(result);
    } catch { refuse("offline"); }
    finally {
      clearTimeout(timer);
      if (!--p.fightPending) p.fightJob = null;
    }
  });
  room.background(p.fightJob = job);
  return true;
}
