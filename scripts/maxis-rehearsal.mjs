// Exercise real ticket streams on an isolated loopback port. No browser, mic or live room.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { maxisRoom, MAXIS_SEATS } from "./maxis-room.mjs";

const room = maxisRoom({ empty: true });
const server = createServer(room.serve);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const post = body => fetch(origin + "/__maxis", {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body)
});
const guests = new Set();
let failure;
const until = async (what, ready) => {
  const deadline = performance.now() + 10000;
  while (!ready()) {
    if (failure) throw failure;
    assert(performance.now() < deadline, "Timed out waiting for " + what);
    await wait(10);
  }
};
async function join(resume) {
  const response = await post({ op: "join", resume });
  assert.equal(response.status, 200);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const guest = {
    state: null,
    async act(op, fields) {
      const result = await post({ op, key: guest.key, ...fields });
      await result.text();
      return result.headers.get("X-Maxis-Seat") === "taken" ? 409 : result.status;
    },
    async leave() {
      guests.delete(guest);
      await reader.cancel();
    }
  };
  guests.add(guest);
  const read = async () => {
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop();
      for (const line of lines) {
        const msg = JSON.parse(line);
        if (msg.key) Object.assign(guest, msg);
        else if (msg.occupied) guest.state = msg;
      }
    }
    assert(!guests.has(guest), "Unexpected disconnect");
  };
  read().catch(error => { failure = error; });
  await until("guest admission", () => guest.key && guest.state);
  return guest;
}
const settled = async (count, arrived = false) => {
  await until(count + " seats on every map", () => [...guests].every(g =>
    g.state.occupied.length === count && (!arrived || g.state.occupied.every(p => p.arrived))));
  const occupied = [...guests][0].state.occupied;
  assert.equal(new Set(occupied.map(p => p.seat)).size, count);
  assert.equal(new Set(occupied.map(p => p.id)).size, count);
  for (const guest of guests) assert.deepEqual(guest.state.occupied, occupied);
};
try {
  const started = performance.now();
  const clients = await Promise.all(Array.from({ length: MAXIS_SEATS }, () => join()));
  const race = await Promise.all(clients.map(g => g.act("reserve", { seat: 0 })));
  assert.equal(race.filter(code => code === 200).length, 1);
  assert.equal(race.filter(code => code === 409).length, MAXIS_SEATS - 1);
  const winner = race.indexOf(200);
  [clients[0], clients[winner]] = [clients[winner], clients[0]];
  await Promise.all(clients.slice(1).map(async (g, i) => assert.equal(await g.act("reserve", { seat: i + 1 }), 200)));
  await Promise.all(clients.map(async g => assert.equal(await g.act("arrived"), 200)));
  await settled(MAXIS_SEATS, true);
  const filled = performance.now();
  // Drop ten guests at a time. A returning guest must get a fresh identity and consent.
  for (let first = 0; first < MAXIS_SEATS; first += 10) {
    const lost = clients.slice(first, first + 10), peer = clients[(first + 10) % MAXIS_SEATS];
    assert.equal(await lost[0].act("link", { peer: peer.id }), 200);
    assert.equal(await peer.act("link", { peer: lost[0].id }), 200);
    await until("mutual link", () => peer.state.mutual.includes(lost[0].id));
    await Promise.all(lost.map(g => g.leave()));
    await settled(MAXIS_SEATS - lost.length, true);
    assert.equal(peer.state.mutual.length, 0);
    assert.equal(await lost[0].act("arrived"), 401);
    const back = await Promise.all(lost.map((_, i) => join({ seat: first + i, arrived: true })));
    clients.splice(first, lost.length, ...back);
    await settled(MAXIS_SEATS, true);
    for (const [seat, g] of clients.entries()) {
      assert.equal(g.state.occupied[seat].id, g.id);
      assert.deepEqual(g.state.mutual, []);
    }
  }
  console.log("%d guests, one winner, %d conflicts. All maps agree after reconnects.", MAXIS_SEATS, MAXIS_SEATS - 1);
  console.log("Full house in %d ms, reconnects in %d ms.", Math.round(filled - started), Math.round(performance.now() - filled));
} finally {
  await Promise.allSettled([...guests].map(g => g.leave()));
  server.close();
  server.closeAllConnections();
}
