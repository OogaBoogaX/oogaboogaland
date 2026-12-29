// The World Map's push (worker/src/world-watch.js, worker/src/world-report.js): WorldWatch sends each viewer what its
// tier may see as the room reports it, and the room reports only while somebody watches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { routeFixture } from "./routes.mjs";
import { inspectorAllowed, inspectorOn, INSPECTOR_NAME } from "../src/inspect-report.js";
import { worldReporter, WORLD_NAME } from "../src/world-report.js";
import { worldNames, worldOf } from "../src/world-homes.js";

const { answerFor } = routeFixture();
const view = (zones = { outside: [{ display: "Bea", login: "bea" }] }) => ({ name: "island", sockets: 3, players: Object.values(zones).flat().length, held: 0,
  maxPlayers: 32, commons: 0, closing: 2, zones, load: { seconds: 2, zones: { outside: { in: 6, out: 6 } } } });

// WorldWatch with a ctx that keeps tagged sockets as the runtime does.
const watchHost = ({ room = view(), ids = "7", down = 0, options = {} } = {}) => {
  const accepted = [];
  const socket = () => ({ sent: [], closed: false, code: 0, tags: [], send(t) { this.sent.push(JSON.parse(t)); }, close(code) { this.closed = true; this.code = code; } });
  class WebSocketPair { constructor() { this[0] = socket(); this[1] = socket(); } }
  class Response { constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.webSocket = init.webSocket; } }
  const ctx = {
    setWebSocketAutoResponse() {},
    acceptWebSocket: (ws, tags) => { ws.tags = tags; accepted.push(ws); },
    getWebSockets: (tag) => accepted.filter((ws) => !ws.closed && (tag === undefined || ws.tags.includes(tag))),
  };
  const asked = { room: 0, objects: 0 };
  const env = {
    ...options,
    INSPECTOR_IDS: ids,
    INSPECTOR: { getByName: (name) => { assert.equal(name, INSPECTOR_NAME); return { objects: async () => { asked.objects++; return [{ cls: "Room", name: "island", rates: { in: 6, out: 6 } }]; } }; } },
    ROOM: { getByName: (name) => ({ worldWatch: async () => { if (name === "emberden-aquarium") return { ...view({}), name }; asked.room++; if (down-- > 0) throw new Error("room down"); return structuredClone(room); } }) },
  };
  const source = readFileSync(new URL("../src/world-watch.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace(/export const /g, "const ").replace("export class WorldWatch", "class WorldWatch")
    + "\nglobalThis.WorldWatch = WorldWatch; globalThis.MAX_VIEWERS = MAX_VIEWERS;";
  const context = { answerFor, worldNames, worldOf, inspectorAllowed, inspectorOn, INSPECTOR_NAME, WebSocketPair, Response, WebSocketRequestResponsePair: class {},
    DurableObject: class { constructor(c, e) { this.ctx = c; this.env = e; } }, JSON, Date, Number, Object };
  runInNewContext(source, context);
  const object = new context.WorldWatch(ctx, env);
  const connect = async (tier, id = 0) => {
    const res = await object.fetch({ headers: new Headers({ upgrade: "websocket", "x-viewer-tier": tier, "x-viewer-id": String(id) }) });
    return { res, ws: accepted.at(-1) };
  };
  return { object, connect, asked, accepted, MAX_VIEWERS: context.MAX_VIEWERS };
};

test("a viewer is sent the room as it stands, only what its tier may see, and the room is asked once for the first", async () => {
  const { connect, asked } = watchHost();
  const pub = await connect("public"), player = await connect("player", 3), inspector = await connect("inspector", 7);
  assert.equal(asked.room, 1, "the first viewer asks the room; the others are sent what it said");
  assert.deepEqual(pub.ws.sent[0].zones, { outside: 1 });
  assert.equal(pub.ws.sent[0].names, undefined, "no names signed out");
  assert.deepEqual(player.ws.sent[0].names.outside, [{ display: "Bea", login: "bea" }]);
  assert.equal(player.ws.sent[0].room, undefined, "no sockets for a player");
  assert.deepEqual({ ...inspector.ws.sent[0].room }, { cls: "Room", name: "island", sockets: 3, players: 1, held: 0, maxPlayers: 32, commons: 0, closing: 2 });
  assert.equal(inspector.ws.sent[0].objects.length, 1);
});

test("contract: a split map includes each login once across arrivals and keeps public counts anonymous", async () => {
  const { object, connect } = watchHost({ room: view({}), options: { ENVIRONMENT: "staging",
    MOVEMENT_HOST: "partitioned", DESTINATION_CASINO: "1" } });
  const pub = await connect("public"), player = await connect("player", 3), inspector = await connect("inspector", 7);
  await object.report({ ...view(), name: "island:1" });
  await object.report({ ...view({ outside: [{ display: "Two", login: "two" }] }), name: "island:32" });
  await object.report({ ...view({ emberden: [{ display: "Bea", login: "bea" }] }), name: "emberden-casino" });
  assert.deepEqual(pub.ws.sent.at(-1).zones, { outside: 1, emberden: 1 });
  assert.equal(pub.ws.sent.at(-1).names, undefined);
  assert.equal(player.ws.sent.at(-1).names.outside[0].login, "two");
  assert.equal(inspector.ws.sent.at(-1).room.players, 0);
  assert.equal(inspector.ws.sent.at(-1).players, 2);
  const bea = { login: "bea", display: "Bea" }, until = Date.now() + 3000;
  await object.report({ ...view({}), name: "island:1" });
  const before = pub.ws.sent.length;
  const crossing = { ...view({}), name: "emberden-casino", transfers: [{ ...bea, zone: "emberden", until, revision: 1 }] };
  await object.report(crossing);
  assert.deepEqual(player.ws.sent.at(-1).names.emberden, [bea]);
  const below = "emberden-aquarium";
  await object.report({ ...view({ [below]: [bea] }), name: below });
  assert.deepEqual(pub.ws.sent.at(-1).zones, { outside: 1, [below]: 1 });
  await object.report({ ...view({}), name: below, transfers: [{ ...bea, zone: below, until: until - 1, revision: 2 }] });
  assert.deepEqual(pub.ws.sent.at(-1).zones, { outside: 1, [below]: 1 });
  await object.report({ ...view({ emberden: [bea] }), name: crossing.name });
  assert.deepEqual(player.ws.sent.at(-1).names.emberden, [bea]);
  for (const frame of pub.ws.sent.slice(before)) {
    assert.equal(frame.players, 2);
    assert.equal(frame.names, undefined);
    assert.equal(frame.transfers, undefined);
  }
  const quit = { ...view({}), name: crossing.name, transfers: [{ login: bea.login, until, revision: 3 }] };
  await object.report(quit);
  assert.equal(pub.ws.sent.at(-1).players, 1, "quitting on arrival cannot restore an earlier heading");
  await object.report({ ...view({}), name: below });
  await object.report({ ...crossing, transfers: [{ ...bea, zone: "emberden", until: Date.now() - 1 }] });
  assert.equal(pub.ws.sent.at(-1).players, 1, "an expired crossing cannot mask a departure");
});

test("a report reaches every viewer at once, tier by tier, and tells the room whether anyone still watches", async () => {
  const { object, connect } = watchHost();
  const pub = await connect("public"), player = await connect("player", 3);
  const moved = view({ "dsb-maxis": [{ display: "Bea", login: "bea" }], outside: [{ display: "Cy", login: "cy" }] });
  assert.equal((await object.report(moved)).watching, true);
  assert.deepEqual(pub.ws.sent.at(-1).zones, { "dsb-maxis": 1, outside: 1 });
  assert.equal(pub.ws.sent.at(-1).names, undefined);
  assert.deepEqual(player.ws.sent.at(-1).names["dsb-maxis"], [{ display: "Bea", login: "bea" }]);
  await object.report({ ...view({ "emberden-aquarium": [{ display: "D", login: "d" }] }), name: "emberden-aquarium" });
  assert.equal(pub.ws.sent.at(-1).players, 3);
  assert.equal(pub.ws.sent.at(-1).names, undefined);
  assert.equal(player.ws.sent.at(-1).names["emberden-aquarium"][0].login, "d");
  await object.report(moved);
  assert.equal(pub.ws.sent.at(-1).zones["emberden-aquarium"], 1);
  object.webSocketClose(pub.ws, 1000, "done", true);
  object.webSocketClose(player.ws, 1005, "", true);
  assert.equal(pub.ws.code, 1000);
  assert.equal(player.ws.code, 1000);
  assert.equal((await object.report(moved)).watching, false, "nobody left: the room goes quiet");
  const again = await connect("public");
  assert.equal(again.ws.closed, false);
  assert.equal(again.ws.sent.length, 1);
});

test("a room that cannot be asked closes the viewer's socket unsent, so the page polls, and the next viewer asks again", async () => {
  const { object, connect, asked } = watchHost({ down: 1 });
  await object.report(view({ outside: [{ display: "Old", login: "old" }] }));
  const first = await connect("player", 3);
  assert.equal(first.ws.closed, true, "not left open claiming to be live");
  assert.equal(first.ws.code, 1011);
  assert.equal(first.ws.sent.length, 0, "the view held from before is not sent");
  const second = await connect("player", 3);
  assert.equal(asked.room, 2, "asked again");
  assert.equal(second.ws.closed, false);
  assert.deepEqual(second.ws.sent[0].names.outside, [{ display: "Bea", login: "bea" }]);
});

test("WorldWatch refuses a tier the Worker did not name, an Inspector tier off the allowlist, and past its cap", async () => {
  const { connect, accepted, MAX_VIEWERS } = watchHost();
  assert.equal((await connect("admin")).res.status, 404);
  assert.equal((await connect("inspector", 3)).res.status, 404, "the allowlist is checked here too");
  while (accepted.length < MAX_VIEWERS) await connect("public");
  assert.equal((await connect("public")).res.status, 503);
});

// The room's reporter, with WorldWatch as a binding that answers as it would.
const reporterHost = (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000000 });
  const reports = [], pending = [];
  let watching = true;
  const env = { WORLD: { getByName: (name) => { assert.equal(name, WORLD_NAME); return { report: async (v) => { reports.push(v); return { watching }; } }; } } };
  let n = 0;
  const r = worldReporter({ waitUntil: (p) => pending.push(p) }, env, () => ({ n: ++n }));
  const settle = async () => { await Promise.resolve(); await Promise.all(pending.splice(0)); };
  return { r, reports, settle, nobody: () => { watching = false; } };
};

test("the room's changes in one turn go out as one report, a burst's last one after a short gap, and none is lost", async (t) => {
  const { r, reports, settle } = reporterHost(t);
  r.changed(); r.changed(); r.changed();
  await settle();
  assert.equal(reports.length, 1, "three changes, one report");
  r.changed();
  await settle();
  assert.equal(reports.length, 1, "held for the gap");
  t.mock.timers.tick(250);
  await settle();
  assert.equal(reports.length, 2, "then sent, with the view as it stands then");
});

test("regression: a released map heading expires even if the destination never opens", async (t) => {
  const { r, reports, settle } = reporterHost(t);
  const p = { login: "a", display: "A", connectionToken: "private", seat: { revision: 2 } };
  r.depart(p, "emberden", 1, 3000);
  assert.deepEqual(r.transfers(Date.now()).transfers, [
    { login: "a", display: "A", zone: "emberden", until: Date.now() + 3000, revision: 2 }
  ]);
  t.mock.timers.tick(100);
  r.depart({ login: "b" }, "outside", 1, 3000);
  t.mock.timers.tick(2900);
  assert.deepEqual(r.transfers(Date.now()).transfers.map(row => row.login), ["b"]);
  t.mock.timers.tick(100);
  await settle();
  assert.equal(r.transfers(Date.now()), null);
  assert.equal(reports.length, 1);
  r.depart(p, "emberden", 1, 3000);
  r.arrive(p, false, 1, 3000);
  assert.equal(r.transfers(Date.now()), null);
  r.arrive({ ...p, seat: { revision: 3 } }, true, 1, 3000);
  assert.deepEqual(r.transfers(Date.now()).transfers, [{ login: "a", revision: 3, until: Date.now() + 3000 }]);
});

test("once nobody watches the room sends nothing, until a viewer connects", async (t) => {
  const { r, reports, settle, nobody } = reporterHost(t);
  nobody();
  r.changed();
  await settle();
  assert.equal(reports.length, 1, "the first report learns nobody watches");
  t.mock.timers.tick(5000);
  r.changed(); r.tick();
  await settle();
  assert.equal(reports.length, 1, "quiet: no reports, no ticks");
  assert.ok(r.watch().n > 0, "a connecting viewer is handed the view");
  t.mock.timers.tick(5000);
  r.changed();
  await settle();
  assert.equal(reports.length, 2, "and the room reports again");
});

test("a watched room refreshes its CPU and sockets on calls it already makes, at most every two seconds", async (t) => {
  const { r, reports, settle } = reporterHost(t);
  r.tick();
  await settle();
  assert.equal(reports.length, 1);
  t.mock.timers.tick(1000);
  r.tick();
  await settle();
  assert.equal(reports.length, 1, "too soon");
  t.mock.timers.tick(1000);
  r.tick();
  await settle();
  assert.equal(reports.length, 2);
});

test("a room without the WORLD binding reports nothing", () => {
  const r = worldReporter({ waitUntil: () => assert.fail("reported") }, {}, () => ({}));
  r.changed(); r.tick();
  assert.equal(r.stats().sent, 0);
});
