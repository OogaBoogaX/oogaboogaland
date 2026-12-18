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
  const frames = [], jobs = [];
  const room = { background(job) { jobs.push(job); }, env: { ROOM: { getByName(name) {
    return { propsFrame(token, seq, data) { frames.push({ name, token, seq, data }); return true; } };
  } } } };
  const world = propWorld(room, surface);
  const send = (home, request, actions = []) => world.update({ home, token: "t" + home, request, until: Date.now() + 9000,
    refresh: request === 1, actions, walkers: [] });
  async function step() { t.mock.timers.tick(67); await Promise.all(jobs); }
  return { frames, send, step };
}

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
  let lease = {};
  const h = propHome({ islandName: "island:2", players: new Map([[4, p]]), npcEligible: () => true,
    motion: { assignment: () => lease }, env: { ROOM: { getByName: () => ({ propsUpdate: q => calls.push(q) }) } } });
  h.renew([p]);
  h.input(p, poke);
  lease = {};
  t.mock.timers.tick(40);
  await Promise.resolve();
  assert.equal(calls[0].actions.length, 0);
  h.input(p, poke);
  t.mock.timers.tick(40);
  assert.equal(calls[1].actions.length, 1);
  assert.equal(calls[1].actions[0].id, undefined);
});
