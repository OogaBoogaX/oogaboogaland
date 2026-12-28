// Exercise the direct peer RPC contract with real Room chat approval and no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import { shareOutside, receiveOutside } from "../src/outside-events.js";
const code = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace("export class Room", "class Room");
const Room = runInNewContext(code + "\nRoom", { ...protocol, DurableObject: class {}, shareOutside, receiveOutside });

const player = id => ({ id, body: "pilot-" + id, login: "pilot-" + id, display: "Pilot", zone: "outside",
  ws: [], pm: { blocked: [] }, generation: 1, chatBucket: { tokens: 3, at: Date.now() } });

function fixture() {
  const actor = player(1), listener = player(2), blocked = player(3), unseen = player(4);
  const profiles = [actor, listener, blocked, unseen].map(p => ({ id: p.id, home: p.id === 1 ? 1 : 2,
    generation: p.generation, session: "private-value" }));
  const jobs = [], deliveries = [];
  const env = { INTERACTION_PILOT: "1", ENVIRONMENT: "staging", ROOM: { getByName(name) {
    assert.equal(name, "island:2");
    return { async outsideEvents(events) { deliveries.push(events); return target.outsideEvents(events); } };
  } } };
  const make = (n, people) => Object.assign(Object.create(Room.prototype), {
    env, islandName: "island:" + n, players: new Map(people.map(p => [p.id, p])),
    chat: protocol.chatLog(), chatId: 0, motion: { outsideProfiles: () => profiles,
      assignment: p => p, sees: (p, id, gen) => p !== unseen && actor.id === id && actor.generation === gen },
    send(ws, frame) { ws.push(JSON.parse(frame)); }, background(job) { jobs.push(job); }, broadcast() {}
  });
  const source = make(1, [actor]), target = make(2, [listener, blocked, unseen]);
  return { source, target, actor, listener, blocked, unseen, profiles, deliveries, jobs };
}

test("contract: public chat and cosmetic cues share one direct batch with no credentials or private messages", async () => {
  const { source, actor, listener, blocked, unseen, deliveries, jobs } = fixture();
  blocked.pm.blocked.push(actor.id);
  await source.say(actor, "hello");
  shareOutside(source, actor, { t: "pm", text: "private" });
  shareOutside(source, actor, { t: "react", e: "🍌", id: 9, session: "secret" });
  shareOutside(source, actor, { t: "shot", a: [1, 2, 3, 4, 5, 6], damage: 30 });
  shareOutside(source, actor, { t: "swing" });
  await Promise.all(jobs);
  assert.equal(deliveries.length, 1);
  assert.deepEqual(listener.ws.map(m => m.t), ["chat", "react", "shot", "swing"]);
  assert.equal(listener.ws[0].text, "hello");
  assert.equal(listener.ws[1].id, actor.id);
  assert.doesNotMatch(JSON.stringify(deliveries), /private|secret|damage|session/);
  assert.doesNotMatch(JSON.stringify(listener.ws), /generation|actor|"to"/);
  assert.equal(blocked.ws.length + unseen.ws.length, 0);
});

test("contract: a home with an open relay sends one message for every other home, and calls each when it is shut", async () => {
  const { source, target, actor, listener, deliveries, jobs } = fixture(), sent = [];
  let open = true;
  source.islandRelay = { post(name, homes) { sent.push([name, homes]); return open; } };
  shareOutside(source, actor, { t: "swing" });
  await Promise.all(jobs);
  assert.equal(deliveries.length, 0);
  const [[name, [[home, events]]]] = sent;
  assert.deepEqual([name, home, sent[0][1].length], ["events", 2, 1]);
  target.outsideEvents(JSON.parse(JSON.stringify(events)));
  assert.deepEqual(listener.ws, [{ t: "swing", id: actor.id }]);
  open = false;
  shareOutside(source, actor, { t: "swing" });
  await Promise.all(jobs);
  assert.equal(sent.length, 2);
  assert.equal(deliveries.length, 1);
  assert.equal(listener.ws.length, 2);
});

test("rule: everyone in a full home of 64 gets a neighbour home's cue", async () => {
  const { source, target, actor, profiles, jobs } = fixture(), crowd = [];
  for (let id = 100; crowd.length < 61; id++) {
    const p = player(id);
    crowd.push(p);
    target.players.set(id, p);
    profiles.push({ id, home: 2, generation: 1, session: "private-value" });
  }
  shareOutside(source, actor, { t: "swing" });
  await Promise.all(jobs);
  assert.equal(target.players.size, 64);
  for (const p of crowd) assert.deepEqual(p.ws, [{ t: "swing", id: actor.id }]);
});

test("rule: queue, recipient and generation fences survive slow delivery, transfers and private entry", async () => {
  const { source, target, actor, listener, blocked, deliveries, jobs } = fixture();
  actor.pm.blocked.push(blocked.id);
  actor.suite = { index: 0 };
  shareOutside(source, actor, { t: "react", e: "🍌" });
  actor.suite = null;
  assert.equal(jobs.length, 0);
  for (let i = 0; i < 100; i++) shareOutside(source, actor, { t: "swing" });
  await source.say(actor, "still here");
  listener.held = true;
  await Promise.all(jobs);
  const events = deliveries[0];
  assert.equal(events.length, 49);
  assert.equal(listener.ws.length + blocked.ws.length, 0);
  listener.held = false;
  listener.generation++;
  assert.equal(receiveOutside(target, events), 0);
  listener.generation--;
  actor.generation++;
  assert.equal(receiveOutside(target, events), 0);
  actor.generation--;
  listener.zone = "emberden";
  assert.equal(receiveOutside(target, events), 0);
  listener.zone = "outside";
  assert.equal(receiveOutside(target, [{ ...events[0], at: 0 }]), 0);
  source.env.ENVIRONMENT = "production";
  assert.equal(receiveOutside(target, events), 0);
});
