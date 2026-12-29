// Drive Room's real chat acceptance and the staging relays with local bindings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { publicCommons } from "../src/public-commons.js";
import * as protocol from "../src/protocol.js";
import { sha256Hex } from "../src/crypto.js";

const code = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace("export class Room", "class Room");
const Room = runInNewContext(code + "\nRoom", { ...protocol, DurableObject: class {}, sha256Hex });

test("contract: one public ring deduplicates a retry on another home and repairs missed batches outside private suites", async () => {
  const rooms = new Map(), jobs = [];
  let directory = true;
  const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", DESTINATION_ARCADE: "1",
    ROOM: { getByName(name) { return rooms.get(name); } },
    MOVEMENT_CONTROL: { command: () => ({ ok: directory, homes: [{ home: 1, seats: 1 }, { home: 2, seats: 1 }] }) } };
  function make(name) {
    const r = Object.assign(Object.create(Room.prototype), {
      ctx: { id: { name } }, env, chat: protocol.chatLog(), chatId: 0, chatBuckets: new Map(),
      chatAccepted: new Map(), players: new Map(), background(p) { jobs.push(p); },
      send(ws, m) { ws.push(m); return true; }
    });
    r.publicChat = publicCommons(r);
    rooms.set(name, r);
    return r;
  }
  function join(r, id) {
    const p = { id, login: "fixture" + id, display: "Player", ws: [], seat: { until: Date.now() + 45000 } };
    r.players.set(id, p);
    return p;
  }
  const writer = make("island"), a = make("island:1"), b = make("island:2"), hall = make("arcade");
  const aquarium = make("emberden-aquarium"), privateSeat = join(aquarium, 4), crossing = join(aquarium, 5);
  privateSeat.suite = { index: 0, generation: 1 };
  crossing.suiteEntry = true;
  const author = join(a, 1), listener = join(hall, 3);
  await a.say(author, "hello", "one");
  await b.say(join(b, 1), "hello", "one");
  await Promise.all(jobs);
  assert.equal(writer.chat.size, 1);
  assert.equal(listener.ws.length, 1);
  assert.equal(author.ws.filter(m => m.t === "chat-ack").length, 1);
  assert.equal(b.players.get(1).ws.filter(m => m.t === "chat-ack").length, 1);
  const receive = hall.commonsLines;
  hall.commonsLines = () => { throw new Error("simulated outage"); };
  await a.say(author, "second", "two");
  await Promise.all(jobs);
  hall.commonsLines = receive;
  await a.say(author, "third", "three");
  await Promise.all(jobs);
  assert.deepEqual(listener.ws.map(m => m.text), ["hello", "second", "third"]);
  // The writer gives up on a line after two refusals. The next line has to bring it.
  directory = false;
  writer.aquariumLine({ id: 6, login: "far", display: "Far" }, "fourth");
  for (let i = 0; i < jobs.length; i++) await jobs[i];
  assert.equal(listener.ws.length, 3);
  directory = true;
  writer.aquariumLine({ id: 7, login: "far", display: "Far" }, "fifth");
  await Promise.all(jobs);
  assert.deepEqual(listener.ws.map(m => m.text).slice(3), ["fourth", "fifth"]);
  assert.equal(privateSeat.ws.length + crossing.ws.length, 0);
  const fresh = make("arcade");
  await fresh.publicChat.seed();
  assert.equal(fresh.chat.size, 5);
  // Its first player has those as history. The home misses the next batch.
  const late = join(fresh, 8);
  fresh.commonsLines = () => { throw new Error("simulated outage"); };
  writer.aquariumLine({ id: 6, login: "far", display: "Far" }, "sixth");
  await Promise.all(jobs);
  delete fresh.commonsLines;
  writer.aquariumLine({ id: 7, login: "far", display: "Far" }, "seventh");
  await Promise.all(jobs);
  assert.deepEqual(late.ws.map(m => m.text), ["sixth", "seventh"]);
  // Fill the unpublished ring in one turn, then retry the next line after delivery.
  fresh.capacity = 200;
  for (let id = 10; id <= 209; id++) assert.ok(fresh.chatBucketFor(id, Date.now()));
  for (let id = 10; id < 110; id++)
    assert.equal(writer.aquariumLine({ id }, "line", "a", id + ":a", "hash").t, "chat-ack");
  assert.equal(writer.aquariumLine({ id: 110 }, "retry", "b", "110:b", "hash").t, "chat-rejected");
  assert.equal(writer.chatAccepted.has("110:b"), false);
  await Promise.all(jobs);
  assert.equal(writer.aquariumLine({ id: 110 }, "retry", "b", "110:b", "hash").t, "chat-ack");
  await Promise.all(jobs);
  assert.equal(writer.chat.size, 100);
});
