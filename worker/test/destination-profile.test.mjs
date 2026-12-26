// Exercise real profile subscriptions under out-of-order roster and HTTP updates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("contract: only the current public profile repaints after an outfit change or transfer", async () => {
  const readers = [], requests = [], paints = [], rows = new Map();
  const net = {
    state: { backend: true, me: { id: 1 }, siteRoster: { rows } }, remotes: new Map(),
    ownCharacter: () => null, subscribe() {}, subscribeRoster(fn) { readers.push(fn); }, subscribeDuel() {}
  };
  const dialog = { node: { open: true }, async open(handle) { this.handle = handle; },
    refresh(handle, equipment) { paints.push([handle, equipment]); } };
  const document = { createElement: () => ({ replaceChildren() {}, append() {}, setAttribute() {}, addEventListener() {} }) };
  const BL = { net, characters: { get: () => null }, audienceTiles: { profileControls: () => ({ update() {} }) },
    characterProfile: { create: () => dialog }, voice: { subscribe() {} } };
  const fetch = path => new Promise(resolve => requests.push({ path, answer: equipment =>
    resolve({ ok: true, json: () => ({ profile: { handle: "Bea", equipment } }) }) }));
  runInNewContext(readFileSync(new URL("../../src/js/profile-island.js", import.meta.url), "utf8"),
    { window: { BL }, document, location: { protocol: "https:" }, fetch });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const send = (outfit, generation = 1, profile = "bea") => {
    rows.set(2, { id: 2, generation, outfit, profile });
    for (const fn of readers) fn();
  };
  send(1);
  await BL.profileOpen("Bea", { player: 2 });
  send(1);
  assert.equal(requests.length, 0);
  send(2); send(3); send(4);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, "/api/profile/bea");
  requests[0].answer("old"); await tick();
  assert.equal(paints.length, 0);
  assert.equal(requests.length, 2);
  requests[1].answer("hat"); await tick();
  assert.deepEqual(paints, [["bea", "hat"]]);
  send(4, 2);
  send(4, 2, null);
  requests[2].answer("private"); await tick();
  send(5, 3);
  dialog.node.open = false;
  requests[3].answer("closed"); await tick();
  assert.equal(paints.length, 1);
});
