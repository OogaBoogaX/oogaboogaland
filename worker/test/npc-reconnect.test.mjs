import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = (name) => readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8");
const noop = () => {};
const browser = () => {
  const sockets = [], voice = [];
  class WebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    constructor() { this.readyState = 1; this.sent = []; sockets.push(this); }
    send(data) { this.sent.push(typeof data === "string" ? JSON.parse(data) : data); }
    close() { this.readyState = 3; }
  }
  const BL = { chatPolicy: { MAX: 1000, FEATURE: "chat" }, arcadeCabinets: { FEATURE: "cabinets" },
    audience: { FEATURE: "audience" }, chalkBoard: { FEATURE: "chalk" }, voiceBlend: { STEPS: 10 },
    voice: { restart: () => voice.push("restart"), resumed: () => voice.push("resumed"), stop: () => voice.push("stop") } };
  const window = { BL, addEventListener: noop, removeEventListener: noop, setTimeout: () => 1, clearTimeout: noop, setInterval: () => 1, clearInterval: noop };
  const context = { window, document: { cookie: "", hidden: false, addEventListener: noop, removeEventListener: noop },
    location: { protocol: "https:", host: "island.invalid", search: "" }, navigator: {}, performance, URLSearchParams,
    WebSocket, ArrayBuffer, DataView, console };
  runInNewContext(source("net"), context);
  const net = BL.net;
  net.state.me = { id: 1, login: "owner" }; net.state.resolved = true;
  net.rejoin(); net.setHub(true);
  const message = (data) => sockets.at(-1).onmessage({ data: data instanceof ArrayBuffer ? data : JSON.stringify(data) });
  const welcome = (resumed = false) => message({ t: "welcome", you: { id: 1 }, players: [], host: 2, followers: 1,
    now: Date.now(), features: [], resumed });
  return { BL, net, message, welcome, sockets, voice };
};

test("contract: the embedded crew reconnects and resumes voice with the original room protocol", () => {
  const h = browser(), { net } = h;
  h.welcome();
  assert.equal(h.sockets[0].sent.findLast(msg => msg.t === "hub").roster, undefined);
  const frame = new Uint32Array([3, 1, 0, 0]).buffer;
  h.message(frame);
  assert.equal(net.npcFrame, frame);
  h.sockets[0].onclose({ code: 1006, wasClean: false });
  assert.equal(net.state.room, "connecting");
  assert.equal(net.npcFrame, null);
  net.rejoin(); h.welcome(true);
  assert.deepEqual(h.voice, ["restart", "resumed"]);
  assert.equal(h.sockets.at(-1).sent.findLast(msg => msg.t === "hub").on, true);
  net.dispose();
});

const npc = () => {
  const BL = {}, window = { BL };
  const context = { window, TextEncoder, TextDecoder, ArrayBuffer, Uint32Array, Float32Array, console };
  runInNewContext(source("math"), context); runInNewContext(source("scene"), context);
  BL.net = { state: { room: "live", hostId: 0, selfId: 1, followers: 0, npcVersion: 0 }, sendNpc: noop };
  const cave = { contributor: {}, traits: { name: "Alice" }, parts: { armL: {}, armR: {} }, root: {}, sleepWeapons: {}, puppet: false };
  const crew = { list: [cave], workSites: [], player: null, resumeFromHost: noop }, told = [];
  runInNewContext(source("npc-sync"), context);
  const sync = BL.npcSync.create({ crew, fx: {}, onPlan: noop, onHit: noop, onModelChange: noop, onIncompatible: (reason) => told.push(reason) });
  const signature = BL.math.fnv1a(JSON.stringify([["Alice"], []]));
  return { BL, sync, cave, crew, told, signature };
};

test("rule: mismatched binary frames hold before AI and release when a compatible frame arrives", () => {
  const h = npc(), { sync, cave, BL, crew } = h;
  BL.net.state.hostId = 2;
  sync.prepare(); assert.equal(sync.role, "follow");
  crew.player = cave;
  BL.net.npcFrame = new Uint32Array([3, h.signature + 1, 0, 0]).buffer; BL.net.state.npcVersion++;
  sync.prepare(); assert.equal(cave.puppet, false, "local player controls are preserved");
  crew.player = null;
  sync.prepare(); assert.equal(sync.incompatible, true); assert.equal(cave.puppet, true);
  sync.update(0.1); assert.equal(sync.frames, 0);
  BL.net.npcFrame = new Uint32Array([3, h.signature, 0, 0]).buffer; BL.net.state.npcVersion++;
  sync.update(0.1); assert.equal(sync.incompatible, false); assert.equal(sync.frames, 1); assert.equal(cave.puppet, false);
  BL.net.state.hostId = 1; sync.prepare(); assert.equal(sync.role, "host"); assert.equal(cave.puppet, false);
  sync.dispose();
});
