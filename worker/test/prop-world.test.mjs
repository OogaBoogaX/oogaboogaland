// Offline contracts for the staging physics writer, including the actual client decoder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { propHome, propWorld } from "../src/prop-world.js";
import { pieces, signature } from "../src/prop-catalog.js";

const surface = { ground: () => 0, clear: () => true };
const die = pieces[0];
const poke = { k: "k", a: [0, 4096, 4096, 4096, 0, 0], x: die.x - 1, y: 0, z: die.z };
function writer(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const frames = [], readers = new Map();
  const world = propWorld({ env: { ROOM: { getByName() { assert.fail("writer called a home"); } } } }, surface);
  function collect(home) {
    const r = readers.get(home);
    if (r.waiting) return;
    const reply = world.update({ home, token: "t" + home, after: r.seq });
    const accept = value => {
      r.waiting = false;
      if (!value) readers.delete(home);
      else if (value.data) {
        assert.ok(value.seq > r.seq);
        r.seq = value.seq;
        frames.push({ name: "island:" + home, ...value });
      }
    };
    if (reply?.then) { r.waiting = true; reply.then(accept); }
    else accept(reply);
  }
  function send(home, request, actions = []) {
    const ok = world.update({ home, token: "t" + home, request, until: Date.now() + 9000,
      refresh: request === 1, actions, walkers: [] });
    if (ok && !readers.has(home)) {
      readers.set(home, { seq: 0 });
      collect(home);
    }
    return ok;
  }
  async function step() {
    for (const home of readers.keys()) collect(home);
    t.mock.timers.tick(67);
    await Promise.resolve();
  }
  return { frames, send, step, world };
}

test("regression: one outstanding prop read per subscription, no callback, stale reader or lost final frame", async t => {
  const { world, send, frames } = writer(t);
  assert.ok(send(1, 1));
  const read = { home: 1, token: "t1", after: frames[0].seq };
  assert.equal(world.update({ ...read, token: "wrong" }), false);
  const pending = world.update(read);
  assert.equal(world.update(read), false);
  t.mock.timers.tick(1000);
  assert.deepEqual(await pending, { seq: read.after });
  const again = world.update(read);
  assert.ok(send(1, 2, [poke]));
  t.mock.timers.tick(67);
  const first = await again;
  assert.ok(first.data.byteLength > 10);
  assert.deepEqual(world.update(read), first);
  const stale = world.update({ ...read, after: first.seq });
  assert.ok(world.update({ home: 1, token: "next", request: 1, until: Date.now() + 9000, actions: [], walkers: [] }));
  assert.equal(await stale, false);
  assert.equal(world.update(read), false);
  t.mock.timers.tick(9001);
  assert.equal(world.update({ home: 1, token: "next", after: 0 }), false);
  // A returning home may reuse its token. Expiry discards its old request
  // fence and forces a new baseline even if the solver has gone to sleep.
  for (const home of [1, 2]) {
    const q = { home, token: "next", request: 1, actions: [], walkers: [], until: Date.now() + 9000 };
    assert.ok(world.update(q));
    const baseline = world.update({ home, token: q.token, after: 0 });
    assert.ok(baseline.data);
    t.mock.timers.tick(16000);
    assert.ok(world.update({ ...q, until: Date.now() + 9000, request: 2 }));
    assert.ok(world.update({ home, token: q.token, after: baseline.seq }).data);
  }
});

test("contract: the server drives the same die on two homes including the NPC host, then returns it and sleeps", async t => {
  const { frames, send, step } = writer(t);
  const client = globalThis.BL.physics.create(surface);
  for (const p of pieces) client.addPiece({ ...p, node: { position: {}, quaternion: [] } });
  assert.equal(client.signature(), signature);
  let read;
  const net = { state: { room: "live", props: true, serverProps: true, selfId: 1, hostId: 1 },
    subscribeProps(fn) { read = fn; return () => {}; } };
  const sync = globalThis.BL.propSync.create({ physics: () => client, net });
  let token;
  const h = propHome({ islandName: "island:1", authority: {}, players: new Map(),
    env: { ROOM: { getByName: () => ({ propsUpdate(q) { token = q.token; } }) } } });
  h.renew([]);
  t.mock.timers.tick(40);
  assert.ok(send(1, 1));
  assert.ok(send(2, 1));
  read(frames[0].data);
  assert.ok(sync.update(.1));
  assert.equal(sync.hosting, false);
  assert.ok(h.receive(token, 1, frames[0].data));
  const height = h.support(die.x, die.z, 1);
  assert.ok(height > .9);
  assert.equal(height, client.supportAt(die.x, die.z, 1, .08));
  assert.ok(send(1, 2, [poke]));
  assert.equal(send(1, 2, [poke]), false);
  await step();
  assert.equal(frames.length, 4);
  assert.deepEqual(frames[2].data, frames[3].data);
  assert.notEqual(frames[2].name, frames[3].name);
  read(frames[2].data);
  sync.update(.1);
  assert.equal(client.atHome(0), false);
  assert.ok(h.receive(token, 2, frames[2].data));
  assert.equal(h.support(die.x, die.z, 1), client.supportAt(die.x, die.z, 1, .08));
  for (let i = 0; i < 230; i++) {
    if (i === 110) send(1, 3);
    await step();
  }
  const last = frames.at(-1);
  assert.equal(h.support(die.x, die.z, 1), -Infinity);
  assert.equal(last.name, "island:1");
  assert.equal(last.data.byteLength, 10);
  read(last.data);
  sync.update(.1);
  assert.ok(client.atHome(0));
  await step();
  assert.equal(frames.at(-1), last);
  sync.dispose();
});

test("contract: loose cover clips the duel segment and only the matching writer body receives an impulse", async t => {
  const { frames, send, step } = writer(t);
  const requests = [], lease = {};
  const p = { ...poke, id: 4, body: "fixture", props: true, seat: { until: 5000 }, zone: "outside", sharedFight: {} };
  const h = propHome({ islandName: "island:2", players: new Map([[4, p]]), npcEligible: () => true,
    motion: { assignment: () => lease }, authority: { current: () => true }, send(ws, data) { assert.equal(data, frames[0].data); },
    env: { ROOM: { getByName: () => ({ propsUpdate: q => requests.push(q) }) } } });
  const shot = { t: "shot", a: [p.x, .25, p.z, p.x + 2, .25, p.z] };
  assert.equal(h.weapon(p, shot), false);
  h.refreshCover();
  t.mock.timers.tick(40);
  await Promise.resolve();
  assert.ok(requests[0].refresh);
  assert.ok(send(2, 1));
  assert.ok(h.receive(requests[0].token, 1, frames[0].data));
  await Promise.resolve();
  assert.ok(h.weapon(p, shot));
  assert.ok(shot.a[3] > p.x && shot.a[3] < die.x);
  t.mock.timers.tick(40);
  const [action] = requests[1].actions;
  assert.equal(action.piece, 0);
  assert.equal(action.a[3], p.x + 2);
  assert.ok(send(2, 2, [{ ...action, piece: 1 }]));
  await step();
  assert.equal(frames.length, 1);
  assert.ok(send(2, 3, [action]));
  await step();
  assert.ok(frames[1].data.byteLength > 10);
});

test("rule: a far poke, client reset, forged shot origin and invalid home cannot move a piece", async t => {
  const { send, frames, step } = writer(t);
  assert.equal(send(33, 1), false);
  assert.ok(send(2, 1, [{ ...poke, x: 300 }, { ...poke, k: "r" }, { ...poke, k: "s" }]));
  await step();
  assert.equal(frames.length, 1);
  assert.equal(frames[0].data.byteLength, 10);
});

test("rule: replacing a movement assignment before flush invalidates a queued action", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const calls = [];
  const p = { ...poke, id: 4, body: "fixture", props: true, seat: { until: 5000 }, zone: "outside", ws: {} };
  let lease = { owner: 1, generation: 1, session: "one" };
  const h = propHome({ islandName: "island:2", players: new Map([[4, p]]), npcEligible: () => true,
    motion: { assignment: () => lease }, env: { ROOM: { getByName: () => ({ propsUpdate: q => calls.push(q) }) } } });
  for (const change of [{ owner: 2 }, { generation: 2 }, { session: "two" }]) {
    h.renew([p]);
    h.input(p, poke);
    lease = { ...lease, ...change };
    t.mock.timers.tick(40);
    await Promise.resolve();
    assert.equal(calls.at(-1).actions.length, 0, JSON.stringify(change));
  }
  assert.equal(calls.length, 3);
  h.input(p, poke);
  t.mock.timers.tick(40);
  assert.equal(calls[3].actions.length, 1);
  assert.equal(calls[3].actions[0].id, undefined);
});
