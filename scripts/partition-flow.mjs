// Offline integration for #1485–#1487. Use a combined checkout or supply the two trusted
// local checkout roots as arguments, movement first, delivery second. No credentials or sockets.
import "../worker/test/cloudflare-host.mjs";
import { InteractionBook } from "../worker/src/interaction-book.js";
import { withInteractions } from "../worker/src/interaction-service.js";
import { recoverInteractions, interactionMessage } from "../worker/src/interaction-recovery.js";
import { admitDuelShot, duelPose, duelDelivery, routeDuel, rememberDuelPose, restoreDuel } from "../worker/src/outside-duels.js";
import { ground, arrival } from "../worker/src/prop-ground.js";
import { rockClear, sweep } from "../worker/src/duel-sight.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const { DatabaseSync } = await import("node:sqlite");
const source = (root, file) => import(pathToFileURL(resolve(root, "worker/src", file)).href);
const combined = process.argv[2] === "--combined";
const [owners = ".", motion = "."] = process.argv.slice(combined ? 3 : 2);
const { MovementDirectory, MovementControl, MovementOwner } = await source(owners, "movement-directory.js");
const { MovementBook } = await source(owners, "movement-book.js");
const { outsideSender, outsideDestination } = await source(motion, "outside-motion.js");

const objects = new Map();
function context(name) {
  if (!objects.has(name)) {
    const db = new DatabaseSync(":memory:");
    const storage = {
      sql: { exec(query, ...args) {
        const rows = db.prepare(query).all(...args);
        return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
      } },
      transactionSync(fn) {
        db.exec("begin");
        try { const result = fn(); db.exec("commit"); return result; }
        catch (error) { db.exec("rollback"); throw error; }
      },
      async getAlarm() { return this.alarm ?? null; },
      async setAlarm(at) { this.alarm = at; }
    };
    objects.set(name, { storage, id: { name }, blockConcurrencyWhile: fn => fn() });
  }
  return objects.get(name);
}

// The combined run boots the actual Worker entrypoint. Separate roots cannot
// resolve its sibling imports, so exercise the same composition factory there.
const DirectoryWithActions = combined ? (await source(".", "movement-interactions.js")).MovementDirectory :
  withInteractions(MovementDirectory);
const env = { ENVIRONMENT: "staging", MOVEMENT_PILOT: "1", INTERACTION_PILOT: "1",
  MOVEMENT: { getByName: name => new DirectoryWithActions(context(name), env) },
  MOVEMENT_OWNERS: { getByName: name => new MovementOwner(context(name), env) } };
const service = new MovementControl({}, env);
const storage = context("outside-v1").storage;
const encounters = new InteractionBook(storage, new MovementBook(storage));
const command = q => service.command(q);
const pose = { x: 1, y: 0, z: 0, yaw: 0 };

for (const id of [1, 2]) {
  const a = await command({ op: "admit", id, session: "synthetic-player-" + id, zone: "outside", body: "test-" + id, replace: 0 });
  assert.ok(a.ok);
}
const before = await command({ op: "snapshot" });
const [a, b] = before.members;
assert.notEqual(a.owner, b.owner);

// Additional check after composing the roster, Inspector, coordinator and receiver drafts.
// The fake provider counts allocations only. No real media, sockets or remote services.
async function social() {
  const { outsideMembership } = await source(owners, "outside-membership.js");
  const { Directory } = await source(".", "site-directory.js");
  const { inspectOwners } = await source(".", "inspect-owners.js");
  const { createVoiceCoordinator } = await source(".", "voice-coordinator.js");
  const { voiceDelivery } = await source(".", "voice-demand.js");
  const profiles = new Map([a, b].map(p => [p.id, { session: p.session, display: "fixture-" + p.id,
    since: Date.now(), eligible: true, canPublish: true }]));
  const view = outsideMembership((id, session) => profiles.get(id)?.session === session && profiles.get(id));
  const mirror = new Map();
  let revision = 0, pulls = 0, closes = 0;
  const outside = {
    rosterView: () => ({ ...view.rosterView(), revision }),
    rosterUpdate(frame) {
      if (frame.full) mirror.clear();
      for (const row of frame.changes) {
        assert.equal("session" in row || "owner" in row || "x" in row, false);
        if (row.left) mirror.delete(row.id); else mirror.set(row.id, row);
      }
      revision = frame.revision;
      return true;
    }
  };
  const directory = new Directory({ getByName: () => outside }, 100, ["island:1"]);
  const media = { pull: async () => "mid" + ++pulls, close: async () => { closes++; }, retire: async () => {} };
  const links = new Map();
  const authority = await createVoiceCoordinator({ committed: view.committed, canLink: () => true, canHear: () => true, media,
    storage: { get: async k => links.get(k), put: async (k, value) => links.set(k, value) } });
  const preferences = new Map();
  const sync = voiceDelivery(authority, { preferences: () => preferences, suppress: () => true, signal: async () => {} });
  async function refresh(snapshot) {
    const changes = view.replace(snapshot);
    assert.ok(changes);
    for (const id of changes) await authority.changed(id);
    directory.invalidate("island:1");
    assert.deepEqual(await directory.flush(), []);
    const summary = await inspectOwners({ ...env, MOVEMENT_CONTROL: service, SITE_ROSTER_ENABLED: "1",
      ROSTER: { getByName: () => ({ inspectorSummary: () => directory.summary() }) } });
    assert.equal(summary.roster.status, "ready");
    assert.equal(summary.roster.accounts, snapshot.members.length);
    assert.equal(summary.movement.owners.reduce((sum, owner) => sum + owner.seats, 0), snapshot.members.length);
  }
  await refresh(before);
  assert.equal(mirror.size, 2);
  assert.ok(authority.bind(a, { receiver: "listener" }));
  assert.ok(authority.bind(b, { receiver: "speaker", publication: "source", version: 1 }));
  await authority.link(a, { t: "link", to: b.id, on: true });
  await authority.link(b, { t: "link", to: a.id, on: true });
  assert.equal((await sync(a)).status, "ready");
  assert.equal(pulls, 1);
  const firstRevision = revision;
  return {
    async moved(snapshot, key) {
      await refresh(snapshot);
      assert.equal(mirror.size, 2);
      assert.equal(revision, firstRevision);
      assert.equal(authority.view(a), null);
      assert.deepEqual(authority.view(key).linked, [b.id]);
      assert.equal((await sync(key)).status, "ready");
      assert.equal(pulls, 1);
      assert.equal(closes, 0);
      preferences.set(b.id, { muted: true });
      assert.equal((await sync(key)).withheld, 1);
      assert.equal(closes, 1);
    },
    async drain(snapshot) {
      await refresh(snapshot);
      assert.equal(authority.view(b), null);
      console.log("Passed shared membership, roster stability, Inspector totals, link continuity, mute and voice retirement.");
    }
  };
}
const checks = combined ? await social() : null;
const step = { step: 1, at: Date.now(), actors: new Map(), props: new Map([[0, { ...pose, version: 0 }]]), clear: () => true };
for (const p of [a, b]) {
  const batch = await service.input(p.owner, [{ ...p, ...pose, sequence: 1 }]);
  assert.equal(batch.accepted.length, 1);
  step.actors.set(p.id, { ...p, ...batch.accepted[0] });
}
const grab = p => ({ ...p, op: "grab", step: 1, version: 0, slot: 0, action: 1 });
const act = q => encounters.command(q, null, step, step.at);
const receipt = act(grab(a));
assert.equal(receipt.holder, a.id);
assert.equal(act(grab(b)).code, "version");

async function deliver(snapshot, actor, observer) {
  const view = outsideDestination(snapshot, observer.owner, [actor.owner]);
  const now = Date.now();
  let packet;
  const sender = outsideSender(snapshot, actor.owner, () => ({ enqueue(p) { packet = p; return true; }, close() {} }));
  sender.offer(await service.baseline(actor.owner), now);
  sender.tick(now);
  assert.ok(sender.reply(view.receive(actor.owner, packet, now), now));
  const rows = view.pick(observer, now, pose);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, actor.id);
  assert.equal(rows[0].generation, actor.generation);
  assert.equal(rows[0].sequence, 1);
  assert.equal("session" in rows[0], false);
  view.close();
  sender.close();
}
await deliver(before, a, b);
const move = { ...a, op: "move", destination: b.owner, transfer: crypto.randomUUID() };
const first = await command(move);
assert.equal(first.action, 1);
assert.equal((await command(move)).generation, first.generation);
assert.equal((await service.input(a.owner, [{ ...a, ...pose, sequence: 2 }])).accepted.length, 0);
assert.equal(act(grab(a)).code, "owner");
const after = await command({ op: "snapshot" });
assert.ok(after.epoch > before.epoch);
const [moved, observer] = after.members;
assert.equal(moved.owner, observer.owner);
await deliver(after, moved, observer);
await checks?.moved(after, moved);
assert.deepEqual(act(grab(moved)), { ...receipt, replay: true });
const resume = p => command({ ...p, op: "interaction", mode: "resume" });
assert.equal((await resume(a)).code, "owner");
let work, latest;
const player = { id: moved.id, ws: {} };
const room = { env: { MOVEMENT_CONTROL: service }, players: new Map([[player.id, player]]),
  send(ws, frame) { assert.equal(ws, player.ws); latest = frame; },
  background: job => { work = job; }, motion: { assignment: () => moved } };
recoverInteractions(room, player, moved);
await work;
assert.equal(latest.t, "action-state");
assert.equal((await resume(moved)).results.length, 1);
assert.deepEqual(latest.state.results[0].result, receipt);
interactionMessage(room, player, { t: "action-reply", op: "ack", batch: latest.batch });
await work;
assert.ok(player.actionRecovery.confirmed);
assert.equal(player.actionRecovery.state.action, 1);
assert.equal(player.actionRecovery.state.held.slot, 0);
assert.deepEqual(player.actionRecovery.state.results[0].result, receipt);
assert.deepEqual((await resume(moved)).results, []);
assert.equal((await resume(observer)).results[0].result.code, "version");
recoverInteractions(room, player, null);
assert.equal(player.actionRecovery, null);
for (const p of after.members) assert.ok((await command({ ...p, op: "release" })).ok);
await env.MOVEMENT.getByName("outside-v1").alarm();
await checks?.drain(await command({ op: "snapshot" }));
assert.equal(encounters.prop(0, Date.now()).holder, null);
assert.ok((await command({ op: "counts" })).owners.every(p => p.seats === 0));

// Exercise the real authority and duel adapters. Rebuild every Durable
// Object on each request over its SQLite database, including when the hit
// reply and then the movement handoff reply disappear.
async function combat() {
  const { movementAuthority } = await source(owners, "movement-authority.js");
  const { castIndex, parseClientMessage } = await source(owners, "protocol.js");
  let clock = Date.now(), lostHit;
  const original = Date.now;
  Date.now = () => clock;
  try {
    env.MOVEMENT_AUTHORITY = env.DUEL_PILOT = "1";
    const homes = new Map(), leases = new Map(), jobs = [];
    const network = { ...env, ROOM: { getByName: name => homes.get(name) },
      MOVEMENT_CONTROL: { async command(q) {
        const r = await command(q);
        if (q.frame?.op === "hit" && !lostHit) {
          lostHit = structuredClone(q);
          throw new Error("The hit reply was lost");
        }
        return r;
      } } };
    async function join(id, x) {
      const user = { id, session: "synthetic-player-" + id, body: "test-" + id, zone: "outside" };
      assert.ok((await command({ ...user, op: "admit", replace: 0 })).ok);
      const lease = (await command({ op: "snapshot" })).members.find(m => m.id === id);
      leases.set(id, { ...lease, home: id });
      const p = { ...user, ws: [], seat: { until: clock + 30000 }, pm: { blocked: [] }, x, y: 0, z: 0, yaw: 0 };
      const home = { env: network, cast: castIndex([{ handle: user.body }]), islandName: "island:" + id, players: new Map([[id, p]]),
        motion: { outsideProfiles: () => [...leases.values()], assignment: player => leases.get(player.id),
          sees: (viewer, peer, generation) => leases.get(peer)?.generation === generation },
        send(ws, frame) { ws.push(structuredClone(frame)); }, background(job) { jobs.push(job); },
        duelDelivery(...args) { duelDelivery(this, ...args); }, duelPose(...args) { return duelPose(this, ...args); } };
      home.authority = movementAuthority(home, { ground, arrival, sweep, ray: rockClear });
      home.authority.anchor(p, p);
      homes.set(home.islandName, home);
      return { home, p };
    }
    async function flush() { while (jobs.length) await jobs.shift(); clock++; }
    async function walk({ home, p }, x, sequence) {
      const input = parseClientMessage(JSON.stringify({ t: "pose", x, y: 0, z: 0, yaw: 0 }));
      p.x = input.x;
      home.authority.pose(p, input);
      assert.equal(p.x, x);
      if (p.sharedFight) rememberDuelPose(home, p);
      const lease = leases.get(p.id);
      const batch = await service.input(lease.owner, [{ ...lease, x: p.x, y: p.y, z: p.z, yaw: p.yaw, sequence }]);
      assert.equal(batch.accepted.length, 1);
    }
    const attacker = await join(3, 1), defender = await join(4, 2);
    const { home, p } = attacker, prior = leases.get(p.id), other = leases.get(defender.p.id);
    assert.notEqual(prior.owner, other.owner);
    await walk(attacker, 1.2, 1);
    await walk(defender, 2.1, 1);
    routeDuel(home, p, { op: "challenge", to: other.id });
    await flush();
    routeDuel(defender.home, defender.p, { op: "accept", to: p.id });
    await flush();
    assert.ok(p.sharedFight);
    clock += 3100;
    await walk(defender, 2.2, 2);
    clock += 100;
    await walk(defender, 2.4, 3);
    const shot = parseClientMessage('{"t":"shot","aim":[1.5708,0]}');
    assert.ok(home.authority.weapon(p, shot));
    assert.deepEqual(shot.a.slice(0, 3), [1.2, 1, 0]);
    admitDuelShot(home, p, shot.a);
    await flush();
    assert.equal((await command(lostHit)).code, "duplicate");
    assert.equal(p.ws.at(-1).op, "start");
    const transfer = { ...prior, op: "move", destination: other.owner, transfer: crypto.randomUUID() };
    await command(transfer);
    const committed = await command(transfer);
    assert.ok(committed.ok && committed.generation > prior.generation);
    const next = (await command({ op: "snapshot" })).members.find(m => m.id === p.id);
    assert.equal(next.generation, committed.generation);
    leases.set(p.id, { ...next, home: p.id });
    for (let i = 0; i < 2; i++) assert.equal((await command(lostHit)).code, "owner");
    assert.equal((await service.input(prior.owner, [{ ...prior, ...pose, sequence: 2 }])).accepted.length, 0);
    const wake = await command({ op: "interaction", mode: "resumeBatch", assignments: [next, other] });
    for (const [i, target] of [attacker, defender].entries()) {
      restoreDuel(target.home, target.p, wake.states[i].state.duel, wake.stage);
      assert.deepEqual(target.p.ws.at(-1).hp, [100, 96]);
    }
    await walk(attacker, 1.4, 2);
    const baseline = await service.baseline(next.owner);
    assert.ok(baseline.accepted.some(row => row.id === next.id && row.sequence === 2 && row.x === 1.4));
    routeDuel(home, p, { op: "forfeit" });
    await flush();
    for (const member of [next, other]) assert.ok((await command({ ...member, op: "release" })).ok);
    assert.equal((await command({ op: "snapshot" })).members.length, 0);
  } finally {
    Date.now = original;
  }
}
await combat();
console.log("Passed delivery, contested grab, authority combat, moving and stationary handoffs, stale rejection, receipt recovery and drain.");
