// Real Room state encoder, owner streams and a two-hop relay. No Worker or browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { pack, unpack } from "../motion/envelope.js";
import { publisher, receiver, subscription } from "../src/motion-batches.js";
import { MAX_PLAYERS, VISUAL_LIMITS } from "../src/protocol.js";
import { bedroomBoundary, roomKeys } from "../src/main-room.js";
import { hqPrivate } from "../src/hq-fence.js";
import { outsideLook, readLook } from "../src/outside-look.js";
import { outsidePeers } from "../src/outside-peers.js";

const code = readFileSync(new URL("../src/room.js", import.meta.url), "utf8")
  .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace("export class Room", "class Room");
const Room = runInNewContext(code + "\nRoom", { DurableObject: class {}, MAX_PLAYERS });
const player = (id, extra = {}) => ({ id, owner: 1, home: 1, body: "player-" + id, zone: "outside",
  x: id, y: 0, z: 1, yaw: 0, session: "private-" + id, generation: 3, sequence: 1,
  admitted: true, frame: "island", suite: null, ...extra });
const guest = player(3, { owner: 2, home: 2 });

test("contract: the same Outside Ooga keeps its public pose through relay, repair and a change of gear", () => {
  const first = player(1, { j: 3, f: 0, w: 6, sg: 255, v: VISUAL_LIMITS, va: Date.now(),
    pet: [-360, 12.5, 360, -3.142, 1.571], camera: [1], privateToken: "private-chat" });
  const other = player(2, { body: "gorilla:b", g: [127, 20, -1e6, 1, -1, .625], gx: [100, 30, -1, -400, 101] });
  const sub = subscription(5, guest, [first, other, player(4, { owner: 2 })]);
  const stream = publisher(sub, 1), hop = receiver(sub, 1), next = publisher(sub, 1), dest = receiver(sub, 1);
  const plain = publisher(sub, 2);
  assert.ok(plain.offer(player(4, { owner: 2 })));
  for (const p of [first, other]) assert.ok(stream.offer({ ...p, look: outsideLook(p) }));
  const bytes = stream.flush(0);
  assert.ok(bytes.byteLength < 16 + 2 * (21 + 256) + 4);
  assert.equal(Buffer.from(bytes).includes("private"), false);
  const envelope = pack([bytes, plain.flush(0)]);
  assert.equal(unpack(envelope.slice(0, -1), [1, 2], 5), null);
  const [decorated, bare] = unpack(envelope, [1, 2], 5);
  assert.equal(bare.data.byteLength, 37);
  assert.ok(stream.ack(hop.receive(decorated.data), 0));
  for (const row of hop.changed) assert.ok(next.offer({ ...row, session: "private-" + row.id }));
  next.flush(0); // lose the first delivery
  assert.ok(next.ack(dest.receive(next.flush(251)), 251));
  const frames = [];
  const peers = outsidePeers({ islandName: "island:2", players: new Map([[guest.id, guest]]),
    stateOf: Room.prototype.stateOf, send(_, frame) { frames.push(JSON.parse(JSON.stringify(frame))); return true; } });
  peers.install({ profiles: [first, other] });
  assert.equal(peers.receive(guest, dest.rows, 1), 2);
  const expected = Room.prototype.stateOf([{ ...first, camera: null }, other]);
  for (const [k, v] of Object.entries(expected)) if (k !== "now") assert.deepEqual(frames[0][k], JSON.parse(JSON.stringify(v)), k);
  assert.equal(frames[0].cameras, undefined);
  assert.equal(JSON.stringify(frames[0]).includes("private"), false);
  const seat = [0, 2, 255, 0, 707, 707];
  assert.ok(next.offer({ ...first, sequence: 2, look: outsideLook(player(1, { r: seat })) }));
  assert.ok(next.ack(dest.receive(next.flush(300)), 300));
  assert.equal(peers.receive(guest, dest.changed, 2), 1);
  assert.deepEqual(frames[1].rs, [[1, ...seat]]);
  assert.equal(frames[1].pets, undefined);
  assert.equal(frames[1].js, undefined);
  assert.ok(next.offer({ ...first, sequence: 3 }));
  assert.ok(next.ack(dest.receive(next.flush(350)), 350));
  assert.equal(peers.receive(guest, dest.changed, 3), 1);
  assert.equal(frames[2].rs, undefined);
  assert.deepEqual(frames[2].ps, [1, 1, 0, 1, 0]);
  assert.equal(peers.receive(guest, [{ ...first, generation: 4, look: outsideLook(first) }], 4), 0);
  assert.equal(peers.receive(guest, [{ ...first, y: -12.5, look: outsideLook(first) }], 5), 0);
  assert.deepEqual(frames.at(-1).outside.remove, [1]);
  assert.equal(frames.at(-1).vs, undefined);
});

test("rule: malformed appearance or a conflicting same-sequence repair cannot partly change a destination", () => {
  const a = player(1, { w: 2 }), b = player(2, { j: 1 });
  const sub = subscription(5, guest, [a, b]), stream = publisher(sub, 1), dest = receiver(sub, 1);
  for (const p of [a, b]) stream.offer({ ...p, look: outsideLook(p) });
  const good = stream.flush(0);
  for (const corrupt of [d => d.setUint8(d.byteLength - 1, 120), d => d.setUint8(62, 255), d => d.setUint32(58, 0, true)]) {
    const bad = good.slice(0);
    corrupt(new DataView(bad));
    assert.equal(dest.receive(bad), null);
    assert.equal(dest.rows[0].sequence, -1);
  }
  assert.ok(dest.receive(good));
  const repair = stream.flush(251), altered = repair.slice(0);
  new DataView(altered).setUint8(65, 51); // weapon 2 -> 3
  assert.equal(dest.receive(altered), null);
  assert.ok(dest.receive(repair));
  assert.equal(dest.rows[0].look, outsideLook(a));
});

test("contract: a crossing between levels round-trips beside any drawing, and a broken one is refused", () => {
  const most = { j: 3, f: 0, w: 255, sg: 255, v: VISUAL_LIMITS, va: Date.now(), pet: [-360, 12.5, 360, -3.142, 1.571] };
  for (const blendTo of ["hq", "hq-basement", "disc", "rainforest-under"]) for (const extra of [{}, most, { r: [1, 1, 0, 0, 0, 0] },
    { body: "gorilla:b", g: [127, 20, -1e6, 1, -1, .625] }]) {
    const look = outsideLook(player(1, { ...extra, blendTo, blendK: 20 })), read = readLook(look);
    assert.ok(look.length <= 255);
    assert.deepEqual([read.blendTo, read.blendK], [blendTo, 20]);
  }
  assert.equal(readLook(outsideLook(player(1, { blendTo: "disc", blendK: 3 }), "lab.hall")), null, "no level under the lab");
  for (const bad of ["512", "512,2", "512,4,1", "512,-1,1", "512,2,0", "512,2,21", "512,2,1,1", "1024,1"]) assert.equal(readLook(bad), null, bad);
});

test("rule: HQ and B1 stay private regardless of the zone label on a player, pet or camera", () => {
  for (const key of roomKeys) {
    const { floor, radius, sin, cos } = bedroomBoundary(key);
    const x = radius * sin, z = -radius * cos;
    for (const y of [floor - .01, floor, floor + 4.25]) assert.ok(hqPrivate(x, y, z), key);
    assert.equal(outsideLook(player(1, { pet: [x, floor, z, 0, 0] })), "");
    assert.equal(readLook("8," + [x, floor, z, 0, 0].map(n => Math.round(n * 1000)).join(",")), null);
  }
  assert.equal(outsideLook(player(1, { camera: [1], r: [1, 1, 0, 0, 0, 0] })), "");
  assert.equal(hqPrivate(0, undefined, 3.5), false, "surface spawn");
  assert.equal(hqPrivate(0, -1, 0), false);
  assert.equal(hqPrivate(0, -37.5, 0), false, "Disc");
  assert.equal(hqPrivate(47, -7, 0), false);
  for (const [x, y] of [[45.1, -1.1], [42, -10], [32, -20], [16, -30]])
    assert.equal(hqPrivate(x, y, 0), false, "open sky beside the narrowing rock");
  assert.ok(hqPrivate(4, -32, 0), "shaft");
  assert.ok(hqPrivate(40, -10, 0), "inside the rim");
  assert.equal(hqPrivate(0, -7, 0), true);
  assert.equal(hqPrivate(0, -23.5, 0), true);
});

test("contract: health, a raised hand and a hat's revision round-trip beside any drawing, and a broken one is refused", () => {
  const most = { j: 3, f: 0, w: 255, sg: 255, v: VISUAL_LIMITS, va: Date.now(), pet: [-360, 12.5, 360, -3.142, 1.571],
    hp: 0, ko: true, hand: true, handTone: 5, handEmoji: "👨‍👩‍👧‍👦", equipmentReady: true, equipment: { revision: Number.MAX_SAFE_INTEGER - 1 } };
  const said = { hp: 0, ko: true, hand: true, handTone: 5, handEmoji: "👨‍👩‍👧‍👦", gear: Number.MAX_SAFE_INTEGER - 1 };
  for (const extra of [most, { ...most, v: undefined, r: [1, 1, 0, 0, 0, 0] }, { ...most, body: "gorilla:b", g: [127, 20, -1e6, 1, -1, .625] }]) {
    const look = outsideLook(player(1, extra));
    assert.ok(look.length <= 255);
    assert.deepEqual(readLook(look).status, said);
  }
  // In bed the drawing stays private, and the rest is what they would show anywhere.
  assert.deepEqual(readLook(outsideLook(player(1, { ...most, r: [1, 1, 0, 0, 0, 0] }))), { status: said });
  assert.deepEqual(readLook(outsideLook(player(1, { ...most, body: "gorilla:b" }))), { status: said }, "a gorilla with no pose yet");
  // With no room for both, the drawing goes and the hand is a plain one.
  const full = outsideLook(player(1, { ...most, handEmoji: "a".repeat(32) }), "byzantine-keep.hbeneath");
  assert.ok(full.length <= 255);
  const read = readLook(full);
  assert.deepEqual([read.zone, read.w, read.status], ["byzantine-keep.hbeneath", 255, { ...said, handEmoji: "" }]);
  // Nor for that. What is said of the player is never lost with it, since a zone alone says they are well.
  const long = readLook(outsideLook(player(1, { ...most, v: VISUAL_LIMITS.map(() => 1e6) }), "z".repeat(24) + "." + "z".repeat(16)));
  assert.deepEqual(long, { zone: "z".repeat(24) + "." + "z".repeat(16), status: { ...said, handEmoji: "" } });
  assert.deepEqual(readLook(outsideLook(player(1), "lab.hall")), { zone: "lab.hall" });
  // A hat not yet confirmed to its owner's page is nobody's business, and a well, bare player costs nothing.
  assert.equal(outsideLook(player(1, { hp: 100, equipment: { revision: 3 } })), "");
  for (const bad of ["1024,101,0,0", "1024,50,24,0", "1024,50,1,1,65", "1024,50,2,33", "1024,50,2,1,1114112", "1024,100,0,0", "1024,50,8,0", "2048,0", "4096,1", "1024,50"])
    assert.equal(readLook(bad), null, bad);
});
