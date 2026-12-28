// The private socket between each island home and the props room, over in-process sockets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { propHome, propWorld, PROP_ROOM } from "../src/prop-world.js";
import { pieces } from "../src/prop-catalog.js";
import { relayHome, relayHub, pack, unpack } from "../crowd/island-relay.js";
import { motionLinks } from "../src/motion-links.js";

const surface = { ground: () => 0, clear: () => true }, die = pieces[0];
const poke = { k: "k", a: [0, 4096, 4096, 4096, 0, 0], x: die.x - 1, y: 0, z: die.z };
const drain = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };

function sockets(t) {
  const original = globalThis.Response, previous = globalThis.WebSocketPair;
  globalThis.Response = class extends original {
    constructor(body, options) {
      if (options?.status !== 101) { super(body, options); return; }
      super(null);
      Object.defineProperty(this, "status", { value: 101 });
      this.webSocket = options.webSocket;
    }
  };
  class Socket extends EventTarget {
    readyState = 1;
    sent = [];
    accept() {}
    send(data) {
      this.sent.push(data);
      queueMicrotask(() => this.peer.dispatchEvent(new MessageEvent("message", { data })));
    }
    close() {
      if (this.readyState !== 1) return;
      this.readyState = this.peer.readyState = 3;
      this.dispatchEvent(new Event("close"));
      this.peer.dispatchEvent(new Event("close"));
    }
  }
  globalThis.WebSocketPair = class {
    constructor() {
      const a = new Socket(), b = new Socket();
      a.peer = b;
      b.peer = a;
      return [a, b];
    }
  };
  t.after(() => {
    globalThis.Response = original;
    if (previous) globalThis.WebSocketPair = previous;
    else delete globalThis.WebSocketPair;
  });
}

// The props room and as many homes as asked for. `calls` holds every RPC, `held` every open socket of the props room.
function island(t, count, env = { HOME_RELAY: "1" }) {
  sockets(t);
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const calls = [], jobs = [], held = new Map(), homes = new Map();
  const ctx = { id: { name: PROP_ROOM }, getWebSockets: tag => [...held.keys()].filter(ws => held.get(ws) === tag),
    acceptWebSocket(ws, [tag]) {
      held.set(ws, tag);
      ws.addEventListener("message", e => hub.homeLinks.message(ws, e.data));
      ws.addEventListener("close", () => held.delete(ws));
    } };
  const hub = { ctx, background: job => jobs.push(job), propsUpdate(q) { return (this.pieces ??= propWorld(this, surface)).update(q); } };
  const stub = name => name === PROP_ROOM ? {
    async propsUpdate(q) { calls.push([q.after === undefined ? "update" : "read", q]); return hub.propsUpdate(q); },
    async fetch(request) { return hub.homeLinks.accept(request); }
  } : { async outsideEvents(events) {
    calls.push(["events", name, events]);
    return homes.get(name).outsideEvents(events);
  } };
  hub.env = { ...env, ROOM: { getByName: stub } };
  hub.homeLinks = relayHub(hub);
  for (let n = 1; n <= count; n++) {
    const p = { id: n, props: true, ws: {}, seat: { until: Infinity } };
    const room = { islandName: "island:" + n, env: hub.env, players: new Map([[n, p]]), authority: {}, npcEligible: () => true,
      got: [], background: job => jobs.push(job), send(ws, data) { this.got.push(["page", data]); },
      propsFrame(...args) { return this.serverProps.receive(...args); },
      outsideEvents(events) { this.got.push(["events", events]); } };
    room.serverProps = propHome(room);
    room.islandRelay = relayHome(room);
    homes.set(room.islandName, room);
  }
  const turn = async ms => { t.mock.timers.tick(ms); await drain(); };
  // As the hub report does every three seconds.
  const renew = async room => { room.islandRelay?.open(); room.serverProps.renew([...room.players.values()]); await turn(40); };
  return { hub, calls, held, turn, renew, homes: [...homes.values()] };
}
const reads = calls => calls.filter(([name]) => name === "read").length;
const frames = room => room.got.filter(([name]) => name === "page").map(([, data]) => data);

test("rule: off unless set, and only the props room takes a socket, only from a numbered home", async t => {
  const { hub, homes: [home], calls, held, renew, turn } = island(t, 1, {});
  assert.equal(home.islandRelay, null);
  assert.equal(hub.homeLinks, null);
  await renew(home);
  await turn(3000);
  assert.ok(reads(calls) > 1);
  assert.equal(held.size, 0);
  hub.env.HOME_RELAY = "1";
  assert.equal(relayHub({ ...hub, ctx: { id: { name: "island:1" } } }), null);
  const link = relayHub(hub), ask = (n, upgrade = "websocket") => link.accept(new Request("https://room.internal/link",
    { headers: { "x-home": n, Upgrade: upgrade } })).status;
  for (const n of ["0", "33", "1.5", "", "one"]) assert.equal(ask(n), 404);
  assert.equal(ask("1", "none"), 404);
  assert.equal(ask("1"), 101);
});

test("contract: a linked home is sent every piece frame without a read, and reads again as soon as its socket is lost", async t => {
  const { homes: [a, b], calls, held, turn, renew } = island(t, 2);
  await renew(a);
  await renew(b);
  await turn(1000);
  const before = calls.length, first = frames(a).length;
  a.serverProps.renew([]);
  await turn(40);
  assert.equal(calls.length, before, "A renewal goes over the socket");
  // Any home's push moves the die for both.
  const player = a.players.get(1);
  Object.assign(player, poke, { zone: "outside", body: "fixture" });
  a.motion = { assignment: () => player };
  a.authority = null;
  a.serverProps.input(player, { k: "k", a: [0] });
  for (let i = 0; i < 12; i++) await turn(67);
  assert.equal(calls.length, before);
  assert.ok(frames(a).length > first + 8);
  assert.deepEqual(frames(a).slice(-8), frames(b).slice(-8));

  const seen = frames(b).length;
  [...held.keys()].find(ws => held.get(ws) === "home:2").close();
  await turn(40);
  for (let i = 0; i < 4; i++) await turn(67);
  assert.ok(reads(calls) >= 3);
  assert.ok(frames(b).length >= seen + 3);
  assert.deepEqual(frames(b).at(-1), frames(a).at(-1));
});

test("regression: the last frame before a socket opens is still read", async t => {
  const { homes: [home], hub, turn } = island(t, 1);
  let ready = false;
  home.islandRelay = { get ready() { return ready; }, props: () => null };
  home.serverProps.renew([...home.players.values()]);
  await turn(40);
  const count = frames(home).length;
  // The waiting read answers with the first frame, and nothing was sent on the socket for the second.
  ready = true;
  hub.pieces.update({ home: 2, token: "other", request: 1, until: Date.now() + 9000, actions: [poke], walkers: [], refresh: true });
  await turn(67);
  await turn(67);
  assert.ok(frames(home).length > count + 1);
});

test("contract: public events are one message from their home, each home gets only its own, and an unlinked one is called", async t => {
  const { hub, homes: [a, b, c], calls, turn, renew } = island(t, 3);
  await renew(a);
  await renew(b);
  const before = calls.length, mine = [{ actor: 1, text: "é🍌" }], theirs = [{ actor: 1 }, { actor: 5 }];
  assert.equal(c.islandRelay.post("events", [[1, mine]]), false);
  assert.equal(a.islandRelay.post("events", [[2, mine], [3, theirs], [33, theirs]]), true);
  await turn(0);
  assert.deepEqual(b.got.at(-1), ["events", mine]);
  assert.deepEqual(c.got, [["events", theirs]]);
  assert.deepEqual(calls.slice(before), [["events", "island:3", theirs]]);
  assert.equal(a.got.filter(([name]) => name === "events").length, 0);
  // A home cannot have piece frames passed on in the hub's name.
  const got = b.got.length;
  b.propsFrame = (...args) => b.got.push(args);
  hub.homeLinks.message({}, pack(["props", [[2, ["forged", 1]]]]));
  await turn(0);
  assert.equal(b.got.length, got);
});

test("regression: an update the props room never answers cannot hold a home's pieces still", async t => {
  const { hub, homes: [home], calls, renew, turn } = island(t, 1);
  await renew(home);
  await turn(1000);
  const message = hub.homeLinks.message;
  hub.homeLinks.message = () => {};
  await renew(home);
  const before = calls.length;
  await turn(1900);
  await renew(home);
  assert.equal(calls.length, before, "Not late yet");
  await turn(1000);
  await renew(home);
  hub.homeLinks.message = message;
  await turn(40);
  assert.ok(calls.length > before);
});

test("rule: a home with no player to follow the pieces closes its socket", async t => {
  const { homes: [home], held, renew, turn } = island(t, 1);
  await renew(home);
  assert.equal(held.size, 1);
  home.islandRelay.close();
  await turn(0);
  assert.equal(held.size, 0);
  assert.equal(home.islandRelay.post("events", []), false);
});

test("contract: owners on one node share a link and one view read, and without that word each has its own", async t => {
  sockets(t);
  const opened = [], asked = [];
  const streams = { fetch: async request => {
    const owner = Number(request.headers.get("x-owner")), [client, server] = Object.values(new WebSocketPair());
    opened.push(owner);
    server.addEventListener("message", e => {
      const [n, op, , list] = JSON.parse(e.data);
      asked.push([owner, op]);
      server.send(JSON.stringify([n, op === "revision" ? { ok: true, revision: 3 } : { ok: true, views: list }]));
    });
    return { webSocket: client };
  } };
  const views = new Map([[33, [{ id: 7 }]], [2, [{ id: 5 }, { id: 6 }]]]);
  const shared = motionLinks(streams, "2", null, () => {});
  const keep = nodes => shared.keep(views.keys(), nodes);
  keep(new Map([[2, 1], [33, 1]]));
  await drain();
  assert.deepEqual(opened, [0, 2]);
  assert.deepEqual((await shared.view(1, views)).views.map(v => v.id).sort(), [5, 6, 7]);
  await shared.input(33, 1, []);
  assert.deepEqual(asked, [[0, "revision"], [2, "pick"], [2, "input"]]);
  // The topology stops grouping: the second owner gets a link of its own, and the first keeps its.
  keep(undefined);
  assert.equal(shared.view(1, views), null, "RPC until the new link opens");
  await drain();
  assert.deepEqual(opened, [0, 2, 33]);
  asked.length = 0;
  await shared.view(1, views);
  assert.deepEqual(asked.map(([owner]) => owner).sort((x, y) => x - y), [0, 2, 33]);
  shared.close();
  assert.equal(shared.view(1, views), null);
});

test("contract: a relayed message keeps its bytes whatever comes before them", () => {
  for (const [head, data] of [[["props", ["é🍌", 4]], new Uint8Array([0, 255, 7]).buffer], [["events", []], new ArrayBuffer(0)]])
    assert.deepEqual(unpack(pack(head, data)), [head, data]);
  assert.equal(unpack(pack(["x"]))[1].byteLength, 0);
});
