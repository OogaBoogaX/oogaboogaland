// Exercise both directions through the real Room upgrade queue. All sockets,
// the peer namespace and the Durable Object host stay inside this process.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import * as studio from "../src/studio-policy.js";

const { MAX_PLAYERS, CLOSE_KICK } = protocol;
const socket = () => ({
  sent: [], closed: null, send(text) { this.sent.push(JSON.parse(text)); },
  close(code, reason) { this.closed = { code, reason }; },
  serializeAttachment(value) { this.store = structuredClone(value); },
  deserializeAttachment() { return this.store; }
});
const source = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";
const host = async (overrides = {}) => {
  const rooms = new Map(), timers = new Map();
  const fire = delay => {
    for (const [fn, ms] of [...timers]) if (ms === delay) { timers.delete(fn); fn(); }
  };
  const env = { ENVIRONMENT: "staging", DESTINATION_ADMISSION: "1", ...overrides, ROOM: { getByName: name => rooms.get(name) } };
  const context = {
    ...protocol, ...studio, CAST_ROWS: [], sfuClient: () => null, URL, crypto, Map, Set, Date, console,
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketRequestResponsePair: class {},
    WebSocketPair: class { constructor() { this[1] = socket(); this[0] = { peer: this[1] }; } },
    Response: class { constructor(body, init) { Object.assign(this, init); } },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  };
  runInNewContext(source, context);
  const start = async (name, survivors = []) => {
    let ready;
    const ctx = {
      id: { name }, blockConcurrencyWhile: fn => (ready = fn()), getWebSockets: () => survivors,
      acceptWebSocket() {}, setWebSocketAutoResponse() {}, waitUntil() {},
      storage: { get: async () => undefined, put: async () => {}, delete: async () => {}, getAlarm: async () => 0, setAlarm: async () => {} }
    };
    const room = new context.Room(ctx, env);
    rooms.set(name, room);
    await ready;
    return room;
  };
  const island = await start("island"), aquarium = await start("emberden-aquarium");
  const join = (id, below = false, resume = "") => island.fetch({
    url: "https://island.invalid/room?zone=" + (below ? "emberden-aquarium" : "outside") + "&resume=" + resume,
    headers: new Headers({ upgrade: "websocket", "x-player-id": String(id), "x-player-login": "player-" + id, "x-player-contributor": "1" })
  });
  return { island, aquarium, join, start, fire };
};

test("contract: concurrent descents cannot both spend the last aquarium seat or evict a refused visitor", async () => {
  const { island, aquarium, join } = await host();
  for (let i = 1; i < MAX_PLAYERS; i++) await join(i, true);
  const first = MAX_PLAYERS, next = first + 1;
  await join(first);
  const waiting = (await join(next)).webSocket.peer;
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const replace = island.replacePlayer.bind(island);
  island.replacePlayer = async id => {
    if (id === first) { entered.resolve(); await release.promise; }
    return replace(id);
  };
  const descent = join(first, true);
  await entered.promise;
  assert.ok(aquarium.arrivals.has(first));
  const refused = (await join(next, true)).webSocket.peer;
  assert.deepEqual(refused.closed, { code: CLOSE_KICK, reason: "full" });
  assert.deepEqual(refused.sent[0], { t: "kick", reason: "full" });
  assert.equal(island.players.get(next).ws, waiting);
  assert.equal(waiting.closed, null);
  release.resolve();
  await descent;
  assert.equal(aquarium.arrivals.size, 0);
  assert.equal(aquarium.players.size, MAX_PLAYERS);
  assert.equal(island.players.has(first), false);
  await join(first);
  assert.ok(island.players.has(first));
  assert.equal(aquarium.players.has(first), false);
});

test("rule: a full island protects held and hosted return seats, including their own re-entry", async () => {
  const { island, aquarium, join } = await host();
  for (let i = 1; i < MAX_PLAYERS; i++) await join(i);
  const p = island.players.get(1), key = p.resumeKey;
  island.webSocketClose(p.ws, 1006, "", false);
  assert.ok(p.held);
  island.away.set(MAX_PLAYERS, { at: Date.now(), chat: null, character: null });
  const visitor = MAX_PLAYERS + 1;
  await join(visitor, true);
  assert.equal((await join(visitor)).webSocket.peer.closed.reason, "full");
  assert.ok(aquarium.players.has(visitor));
  await join(1, false, key);
  assert.equal(island.players.get(1), p);
  assert.ok(!p.held);
  await join(MAX_PLAYERS);
  assert.equal(island.away.size, 0);
  assert.equal(island.players.size, MAX_PLAYERS);
});

test("contract: failed release frees the reservation and lets the same account retry", async () => {
  const { island, aquarium, join } = await host();
  await join(9);
  const replace = island.replacePlayer;
  island.replacePlayer = async () => { throw new Error("peer unavailable"); };
  await assert.rejects(join(9, true), /peer unavailable/);
  assert.equal(aquarium.arrivals.size, 0);
  assert.equal(island.joins.size, 0);
  assert.ok(island.players.has(9));
  island.replacePlayer = replace;
  await join(9, true);
  assert.ok(aquarium.players.has(9));
  assert.equal(island.players.has(9), false);
});

test("contract: a lost release reply across a source restart commits exactly once in either direction", async () => {
  for (const below of [true, false]) {
    const { island, aquarium, join, start } = await host();
    const source = below ? island : aquarium, target = below ? aquarium : island;
    const old = (await join(6, !below)).webSocket.peer;
    const release = source.releaseDeparture.bind(source);
    let attempts = 0, replacement;
    source.releaseDeparture = async (id, ticket) => {
      attempts++;
      assert.equal(await release(id, ticket), true);
      replacement = await start(source.ctx.id.name, [old]);
      throw new Error("reply lost");
    };
    const visitor = (await join(6, below)).webSocket.peer;
    assert.equal(attempts, 1);
    assert.equal(replacement.players.size, 0);
    assert.equal(target.players.get(6).ws, visitor);
    assert.equal(target.arrivals.size, 0);
    assert.equal(visitor.sent.filter(m => m.t === "welcome").length, 1);
  }
});

test("rule: a late release cannot evict a resumed or restored connection", async () => {
  const { island, join, start } = await host();
  await join(7);
  const ticket = await island.departureOffer(7);
  const p = island.players.get(7);
  const current = (await join(7, false, p.resumeKey)).webSocket.peer;
  assert.equal(await island.releaseDeparture(7, ticket), false);
  assert.equal(island.players.get(7).ws, current);
  const second = await island.departureOffer(7);
  assert.ok(!JSON.stringify(current.store).includes(second));
  const awake = await start("island", [current]);
  assert.equal(await awake.releaseDeparture(7, second), false);
  assert.equal(awake.players.get(7).ws, current);
  assert.equal(current.closed, null);
});

test("rule: a timed-out release is canceled at source before another upgrade can use the seat", async () => {
  const { island, aquarium, join, fire } = await host();
  const old = (await join(8)).webSocket.peer;
  const sent = Promise.withResolvers();
  const release = island.releaseDeparture.bind(island);
  island.releaseDeparture = (id, ticket) => {
    sent.resolve(ticket);
    return new Promise(() => {});
  };
  const pending = join(8, true);
  const ticket = await sent.promise;
  fire(3000);
  await assert.rejects(pending, /Admission timed out/);
  assert.equal(aquarium.arrivals.size, 0);
  assert.equal(island.joins.size, 0);
  assert.equal(await release(8, ticket), false);
  assert.equal(island.players.get(8).ws, old);
  island.releaseDeparture = release;
  await join(8, true);
  assert.ok(aquarium.players.has(8));
});

test("rule: both staging peers must opt in, production cannot activate the pilot", async () => {
  const { island, aquarium, join } = await host();
  await join(5);
  aquarium.arrivals = null;
  assert.equal((await join(5, true)).status, 503);
  assert.ok(island.players.has(5));
  for (const off of [{ ENVIRONMENT: "production" }, { DESTINATION_ADMISSION: undefined }]) {
    const h = await host(off);
    assert.equal(h.island.arrivals, null);
    assert.equal(h.aquarium.destinationReady(), false);
    await h.join(5);
    await h.join(5, true);
    assert.ok(h.aquarium.players.has(5));
    assert.equal(h.island.players.has(5), false);
  }
});
