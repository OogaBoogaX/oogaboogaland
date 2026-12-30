// The island Room's authority, private prop queue and correction envelope.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { movementAuthority } from "../src/movement-authority.js";
import { propHome } from "../src/prop-world.js";
import { ground } from "../src/prop-ground.js";
import { sweep, rockClear } from "../src/duel-sight.js";
import { castIndex, parseClientMessage, BLEND } from "../src/protocol.js";

function fixture(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const sent = [], updates = [], lease = {};
  const p = { id: 1, ws: {}, x: 0, y: 0, z: 0, yaw: 0, body: "fixture", props: true, seat: { until: 9000 }, zone: "outside" };
  const room = { cast: castIndex([]), islandName: "island:1", players: new Map([[1, p]]), npcEligible: () => true,
    send(ws, msg) { assert.equal(ws, p.ws); sent.push(msg); },
    scheduleFlush() { this.flush = true; }, saveLater(player) { this.saved = player; },
    motion: { assignment: () => lease }, env: { ROOM: { getByName: () => ({ propsUpdate: q => updates.push(q) }) } } };
  const authority = room.authority = movementAuthority(room, {
    ground: () => 0,
    arrival: (name, prior) => name === "gate" ? { x: 1, y: 0, z: -15, yaw: 0 } :
      name === "leave-hq" ? { x: prior.x, y: 0, z: 8, yaw: 0 } : null,
    sweep: (x, y, z, tx) => tx < 1.5, ray: (x, y, z, tx, ty, tz) => tz < 4
  });
  room.serverProps = propHome(room);
  authority.anchor(p, p);
  const move = (x, y = 0, yaw = 0) => {
    Object.assign(p, { x, y, z: 0, yaw });
    authority.pose(p);
  };
  return { room, authority, p, move, sent, updates };
}

test("rule: only cast tank capacity and elapsed recharge can restart a spent pack", t => {
  const { room, authority, p } = fixture(t);
  const index = castIndex([{ handle: "fixture", look: { jetTank: .5 } }]);
  room.cast = index;
  function flight() {
    const input = { j: 5, f: 100 };
    authority.pose(p, input);
    return input;
  }
  flight();
  t.mock.timers.tick(4000);
  assert.deepEqual(flight(), { j: 1, f: 0 });
  t.mock.timers.tick(250);
  assert.equal(flight().j, 1);
  t.mock.timers.tick(250);
  assert.deepEqual(flight(), { j: 5, f: 25 });
  // A pilot who starts rising in the first report after resting still
  // gets the whole recharge, even if the report follows a quiet spell.
  authority.place(p, { x: 0, y: 0, z: 0, yaw: 0 }, { fuel: 0, recovering: true });
  t.mock.timers.tick(500);
  p.y = .5;
  assert.deepEqual(flight(), { j: 5, f: 25 });
});

test("regression: standing still on mainland props and bridge ends never drops the player through them", t => {
  const { room, p, sent } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  // Browser footing samples rounded as in sendPose, including a steep leaf edge.
  for (const [name, x, y, z, zone = "outside"] of [
    ["tree", -24.73, 9.392, 24.093], ["leaf", -25.803, 8.91, 23.741],
    ["palm", 15.56, 5.182, 4.14], ["gate", 0, 12.26, -43],
    ["fire pit", 11.059, .349, 7.743], ["Oogatron", 0, 10.781, 43.5],
    ["pile platform", .6, .34, 0],
    ["Sphere porch", -50.367, 2.59, 20.863, "between"],
    ["vine deck", 55.379, 6.255, 22.939, "between"],
    ["Bifrost steps", 0, 5.79, -65.692, "between"],
    ["Merge Rock lip", 0, 2.58, 61.4, "between"]
  ]) {
    p.zone = zone;
    authority.place(p, { x, y: y + .5, z, yaw: 0 }, {});
    Object.assign(p, { x, y, z, yaw: 0 });
    authority.pose(p, {});
    t.mock.timers.tick(5000);
    assert.equal(authority.settle(p, Date.now()), false, name);
    assert.equal(p.y, y, name);
    assert.equal(p.outsideAnchor.airUntil, 0, name);
  }
  assert.equal(sent.length, 0);
});

test("regression: idle gravity lands on a crown, drops off its edge and passes under an arch", t => {
  const { room, p } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  function fall() {
    t.mock.timers.tick(5000);
    assert.ok(authority.settle(p, Date.now()));
    return p.y;
  }
  authority.place(p, { x: -24.73, y: 10, z: 24.093, yaw: 0 }, {});
  authority.restore(p);
  assert.ok(Math.abs(fall() - 9.392) < .005);
  p.x += 2;
  authority.pose(p, {});
  assert.equal(fall(), 6.5);
  // The higher ledge here is just outside the footprint.
  authority.place(p, { x: 3.492, y: 11, z: -43.103, yaw: 0 }, {});
  authority.restore(p);
  assert.equal(fall(), 9.5);
  authority.place(p, { x: 0, y: 6, z: -43, yaw: 0 }, {});
  authority.restore(p);
  assert.equal(fall(), 5);
});

test("rule: a silent walker on moving support falls when the piece leaves", t => {
  const { room, authority, p, move } = fixture(t);
  room.serverProps.support = () => .5;
  move(0, .5);
  t.mock.timers.tick(3000);
  assert.equal(authority.settle(p, Date.now()), false);
  room.serverProps.support = () => -Infinity;
  assert.ok(authority.settle(p, Date.now()));
  t.mock.timers.tick(1000);
  authority.settle(p, Date.now());
  assert.equal(p.y, 0);
});

test("rule: gravity, an old outside anchor and a remembered place all respect the HQ boundary", t => {
  const { p, room, sent } = fixture(t);
  const authority = movementAuthority(room, { ground: () => -12.5, sweep: () => true, ray: () => true,
    arrival: () => ({ x: 0, y: -18, z: 0, yaw: 0 }) });
  const privateSpot = { x: 0, y: -12.5, z: 0, yaw: 0 };
  authority.place(p, privateSpot, { fuel: .25 });
  assert.equal(p.outsideAnchor.y, 0);
  authority.pose(p, { landmark: "leave-hq" });
  assert.equal(p.y, 0);
  t.mock.timers.tick(5000);
  assert.ok(authority.settle(p, Date.now()));
  assert.ok(p.y >= -1 && p.y < 0);
  assert.equal(sent.at(-1).y, p.y);
  p.y = -1.1;
  authority.pose(p);
  assert.ok(p.y >= -1);
  Object.assign(p.outsideAnchor, privateSpot, { fuel: .3, revision: 9, nextTravel: 8000 });
  Object.assign(p, privateSpot);
  assert.equal(authority.current(p), false);
  authority.restore(p);
  assert.equal(p.y, 0);
  assert.deepEqual([p.outsideAnchor.fuel, p.outsideAnchor.revision, p.outsideAnchor.nextTravel], [.3, 9, 8000]);
  assert.equal(authority.anchor({ id: 2 }, privateSpot).y, 0);
});

test("contract: the actual network client requests a named stop and angles, discarding old or mismatched corrections", t => {
  const { p, authority, sent } = fixture(t), inputs = [];
  const performance = { now: () => Date.now() };
  let socket;
  class Socket {
    static OPEN = 1;
    constructor() { this.readyState = 1; socket = this; }
    send(text) { inputs.push(parseClientMessage(text)); }
  }
  const BL = { voiceBlend: BLEND, chatPolicy: {}, audience: {}, arcadeCabinets: {} };
  runInNewContext(readFileSync(new URL("../../src/js/net.js", import.meta.url), "utf8"), {
    window: { BL, addEventListener() {}, setTimeout() {}, clearTimeout() {} }, WebSocket: Socket,
    document: { hidden: false, addEventListener() {} }, navigator: {}, Date, URLSearchParams, performance, ArrayBuffer,
    location: { protocol: "https:", host: "island.invalid" }
  });
  const net = BL.net;
  net.state.me = { id: 1, login: "test" };
  net.rejoin();
  net.state.room = "live";
  net.setBody(p.body);
  net.sendShot(5, 1, 4, 5, 1, 7);
  assert.deepEqual(inputs.at(-1).a, [5, 1, 4, 5, 1, 7]);
  net.state.movementAuthority = true;
  net.state.correctionRevision = 0;
  net.state.landmark = { name: "gate", body: p.body, until: performance.now() + 1000 };
  net.sendPose(1, 0, -16, 0);
  const requested = inputs.at(-1);
  assert.equal(requested.landmark, "gate");
  assert.equal(net.state.landmark, null);
  Object.assign(p, requested);
  authority.pose(p, requested);
  const first = sent.at(-1);
  const receive = m => socket.onmessage({ data: JSON.stringify(m) });
  receive(first);
  receive({ ...first, x: 10, revision: 0 });
  receive({ ...first, x: 20, revision: 2, body: "another" });
  assert.equal(net.state.outsideCorrection.x, first.x);
  assert.equal(net.state.outsideCorrection.z, -15);
  net.sendShot(99, 50, 40, 99, 50, 41);
  assert.deepEqual(inputs.at(-1), { t: "shot", aim: [0, 0] });
  // The pilot reverses in a single frame. A partial turn must neither
  // overwrite a pending landing nor rewind the Ooga after the next step.
  const pose = (z, yaw) => {
    const count = inputs.length;
    t.mock.timers.tick(150);
    net.sendPose(1, 0, z, yaw);
    assert.equal(inputs.length, count + 1);
    const input = inputs.at(-1);
    Object.assign(p, input);
    authority.pose(p, input);
  };
  pose(-14.8, Math.PI);
  assert.ok(Math.abs(Math.cos(p.yaw)) < .001);
  receive(sent.at(-1));
  assert.equal(net.state.outsideCorrection.revision, first.revision);
  net.state.outsideCorrection = null;
  pose(-14.8, Math.PI);
  assert.ok(Math.cos(p.yaw) < -.999, "even a quick tap finishes the turn at rest");
  p.zone = "between";
  net.setZone(p.zone);
  pose(-15, 0);
  assert.ok(Math.abs(Math.cos(p.yaw)) < .001);
  receive(sent.at(-1));
  receive({ ...first, revision: 100 });
  assert.equal(net.state.outsideCorrection, null);
  pose(-15, 0);
  assert.ok(Math.cos(p.yaw) > .999);
  p.zone = "outside";
  net.setZone(p.zone);
  pose(5, Math.PI);
  receive(sent.at(-1));
  assert.equal(net.state.outsideCorrection.z, -15, "a blocked move still corrects during a reversal");
  net.setBody(null);
  assert.equal(net.state.outsideCorrection, null);
});

test("regression: a jet gliding out under the HQ lip keeps climbing past a clipped sample", t => {
  const { room, p, sent } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  // Space alone after leaving the east window. The page slides out before
  // it rises, and one rounded sample catches the edge of a terrain cell.
  const start = { x: 41.981, y: -9.144, z: .711, yaw: 0 };
  authority.place(p, start, {});
  authority.restore(p);
  for (const [x, y, z] of [
    [42.087, -8.986, .713], [42.514, -8.372, .72], [42.834, -7.85, .725],
    [43.154, -7.35, .731], [43.367, -6.736, .734], [43.58, -6.122, .738],
    [43.794, -5.438, .741], [44.114, -4.758, .747], [44.327, -4.144, .751]
  ]) {
    t.mock.timers.tick(100);
    Object.assign(p, { x, y, z });
    authority.pose(p, { j: 5 });
    assert.ok(sweep(p.x, p.y, p.z, p.x, p.y, p.z, .3, 1.55));
  }
  assert.deepEqual([p.x, p.y, p.z], [44.327, -4.144, .751]);
  assert.equal(sent.length, 0);
});

test("regression: free flight keeps momentum through short burns and batched poses while duels still correct", t => {
  const { room, p, sent } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  // Actual 10 Hz samples from the hub. Hold, release and reapply Space.
  const start = { x: .32, y: 8.22, z: 16, yaw: 0 };
  function fly(fight, delay) {
    p.sharedFight = fight;
    authority.place(p, start, {});
    authority.restore(p);
    authority.pose(p, { j: 7 });
    const heights = [8.904, 9.53, 10.059, 10.606, 11.254, 11.88, 12.409, 12.956, 13.604, 14.23, 14.759];
    let last = 0;
    for (let i = 0; i < heights.length; i++) {
      const at = (i + 1) * 100;
      const received = at < 300 ? at : Math.max(at, 300 + delay);
      t.mock.timers.tick(received - last);
      last = received;
      p.x = start.x + (i + 1) * .64;
      p.y = heights[i];
      authority.pose(p, { j: i % 4 < 2 ? 3 : 7 });
    }
  }
  let fuel;
  for (const delay of [0, 300, 600]) {
    fly(null, delay);
    fuel ??= p.outsideAnchor.fuel;
    assert.ok(Math.abs(p.outsideAnchor.fuel - fuel) < 1e-9);
    assert.equal(p.y, 14.759);
    assert.equal(sent.length, 0);
  }
  fly({ id: 1 }, 300);
  assert.ok(sent.some(m => m.t === "outside-correction" && !m.turnOnly));
});

test("regression: flight around the rim sweeps both sides of a corner and pays for the detour (#1989)", t => {
  const { room, p, sent } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  p.zone = "between";
  // Consecutive page poses while rounding the southwest cliff.
  const start = { x: -25.842, y: 1.326, z: 37.394, yaw: 0 };
  const end = { x: -25.358, y: 1.524, z: 37.661, yaw: 0 };
  authority.place(p, start, {});
  const a = p.outsideAnchor;
  a.walk = .6; // enough for the chord through rock, short of the actual path
  Object.assign(p, end);
  authority.pose(p, { j: 7 });
  assert.equal(p.x, start.x);
  a.walk = 1;
  Object.assign(p, end);
  authority.pose(p, { j: 7 });
  assert.equal(p.x, end.x);
  assert.ok(Math.abs(a.walk - .249) < .001);
  assert.equal(sent.length, 0);
});

test("regression: coasting from the last powered sample clears the rim without a higher second apex (#1989)", t => {
  const { authority, p, room } = fixture(t);
  p.zone = "between";
  // Heights on the flight north from the Sphere, up to release and then the apex.
  p.y = 5.476;
  authority.place(p, p, {});
  authority.pose(p, { j: 7 });
  t.mock.timers.tick(100);
  p.y = 6.16;
  authority.pose(p, { j: 3 });
  t.mock.timers.tick(700);
  p.y = 8.487;
  authority.pose(p, { j: 3 });
  assert.equal(p.y, 8.487);
  t.mock.timers.tick(200);
  p.y = 9.2;
  authority.pose(p, { j: 3 });
  assert.equal(p.y, 8.487);

  // Leaving the rainforest, thrust begins on the islet. The first
  // bridge sample is still just below the previous jump ceiling.
  const coast = movementAuthority(room, { ground, sweep, ray: rockClear });
  // Releasing just before the boundary must still pay for the rise
  // and keep the following unpowered sample under the coasting apex.
  coast.place(p, { x: 55.379, y: 6.255, z: 22.939, yaw: 0 }, {});
  coast.restore(p, "rainforest");
  t.mock.timers.tick(1800);
  Object.assign(p, { x: 52.547, y: 9.111, z: 21.766 });
  coast.pose(p, { j: 1 });
  assert.ok(p.outsideAnchor.fuel < 1);
  t.mock.timers.tick(100);
  p.y = 9.6;
  coast.pose(p, { j: 1 });
  assert.equal(p.y, 9.6);

  coast.place(p, { x: 55.379, y: 6.255, z: 22.939, yaw: 0 }, {});
  coast.restore(p, "rainforest");
  for (const [ms, x, y, z, j] of [
    [1800, 52.547, 9.111, 21.766, 7], [200, 51.365, 10.285, 21.276, 7],
    [200, 50.182, 11.612, 20.786, 3], [200, 48.999, 12.603, 20.296, 3],
    [200, 47.817, 13.203, 19.806, 3], [200, 46.634, 13.411, 19.317, 3]
  ]) {
    t.mock.timers.tick(ms);
    Object.assign(p, { x, y, z });
    coast.pose(p, { j });
    assert.equal(p.y, y);
  }
});

test("regression: time spent indoors burns no jetpack fuel, and leaving charges what was flown (#1993)", t => {
  const { authority, p } = fixture(t);
  authority.pose(p, { j: 5 });
  t.mock.timers.tick(1600);
  authority.pose(p, { j: 5 });
  const before = p.outsideAnchor.fuel;
  // The burn asked for by the last pose runs until the pilot goes in.
  t.mock.timers.tick(800);
  p.zone = "lab";
  authority.leave(p, "lab");
  const left = p.outsideAnchor.fuel;
  assert.ok(Math.abs(before - left - .1) < 1e-9, "the flight up to the door is paid for");
  t.mock.timers.tick(10000);
  p.zone = "outside";
  authority.restore(p, "lab");
  authority.pose(p, { j: 1 });
  assert.ok(p.outsideAnchor.fuel >= left);
});

test("regression: flying into a cave and back out in the air neither drops the pilot nor lends them height (#2034)", t => {
  const { authority, p, sent } = fixture(t);
  p.outsideAnchor.y = p.y = 2;
  for (let i = 0; i < 4; i++) { t.mock.timers.tick(100); p.y = 2 + i * .3; authority.pose(p, { j: 5 }); }
  const y = p.y, left = p.outsideAnchor.airUntil - Date.now();
  assert.ok(left > 0);
  p.zone = "lab";
  authority.leave(p, "lab");
  t.mock.timers.tick(5000);
  p.zone = "outside";
  authority.restore(p, "lab");
  authority.pose(p, { j: 5 });
  t.mock.timers.tick(100);
  p.y = y + .3;
  authority.pose(p, { j: 5 });
  assert.equal(authority.settle(p, Date.now()), false);
  assert.equal(p.y, y + .3);
  assert.equal(sent.length, 0);
  // With the jet off the coast that was left runs out, as it would have at the door.
  t.mock.timers.tick(100);
  authority.pose(p, { j: 1 });
  t.mock.timers.tick(5000);
  assert.ok(authority.settle(p, Date.now()));
  assert.ok(p.y < y);
});

test("regression: Map travel off an islet charges the jet only up to the shore it was entered on (#2034)", t => {
  const { room, p } = fixture(t), authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  authority.place(p, { x: 0, y: 6, z: 62.542, yaw: 0 }, {});
  authority.restore(p);
  p.zone = "between";
  authority.pose(p, { j: 5 });
  assert.ok(p.outsideAnchor.burn);
  t.mock.timers.tick(160);
  authority.leave(p, "repos");
  t.mock.timers.tick(6000);
  p.zone = "outside";
  authority.restore(p, "repos");
  assert.ok(p.outsideAnchor.fuel > .95, String(p.outsideAnchor.fuel));
  assert.equal(p.outsideAnchor.burn, 0);
});

test("rule: a bridge grants neither a teleport nor a landmark, and the next mainland pose is still checked", t => {
  const { authority, p, sent } = fixture(t);
  p.zone = "between";
  t.mock.timers.tick(1000);
  for (const x of [10, 1.8]) { // beyond the speed limit, then behind the fixture wall
    Object.assign(p, { x, z: .2 });
    authority.pose(p, { landmark: "gate" });
    assert.deepEqual([p.x, p.y, p.z], [0, 0, 0]);
  }
  assert.equal(sent.length, 0);
  p.zone = "outside";
  p.x = 10;
  authority.pose(p);
  assert.equal(p.x, 0);
  assert.equal(sent.at(-1).t, "outside-correction");
});

test("regression: pet flight can hold a pilot off the rim but cannot lift them or outlast the tank (#1989)", t => {
  const { p, authority } = fixture(t);
  const hover = { j: 3, pet: [0, 4, 1, 0, 0] };
  p.zone = "between";
  p.y = 5;
  authority.place(p, p, { fuel: .25 });
  authority.pose(p, hover);
  const ceiling = p.outsideAnchor.ceiling;
  for (let i = 0; i < 30; i++) {
    t.mock.timers.tick(100);
    authority.pose(p, hover);
    assert.equal(p.y, 5);
    assert.equal(p.outsideAnchor.ceiling, ceiling);
  }
  assert.ok(p.outsideAnchor.fuel < .07);
  t.mock.timers.tick(2500);
  assert.equal(authority.settle(p, Date.now()), false);
  t.mock.timers.tick(2000);
  authority.pose(p, hover);
  assert.equal(hover.j, 1);
  assert.equal(p.y, 0);
});

test("rule: a rising jump cannot compound without powered time and a jet cannot refill in mid-air", t => {
  const { p, authority, sent } = fixture(t);
  function rise(j) {
    t.mock.timers.tick(100);
    p.y += .6;
    authority.pose(p, { j, f: 100 });
  }
  for (let i = 0; i < 8; i++) rise(0);
  assert.ok(sent.length && p.y <= 3);
  // Spend the eight-second tank, then coast past the jump allowance.
  for (let i = 0; i < 110; i++) rise(5);
  assert.ok(p.y > 48);
  assert.equal(p.outsideAnchor.fuel, 0);
  const height = p.y;
  for (let i = 0; i < 30; i++) rise(5);
  assert.equal(p.y, height);
  t.mock.timers.tick(125);
  p.y -= 6;
  authority.pose(p);
  assert.equal(p.y, height - 6);
});

test("rule: unsupported hover expires on the server clock, across wake, idle and forged climbing", t => {
  const { p, authority, room, sent } = fixture(t);
  p.body = "gorilla:fixture";
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(100);
    p.y += .5;
    authority.pose(p, { g: [4] });
  }
  assert.ok(p.y <= 3 && sent.length > 0);
  p.outsideAnchor = structuredClone(p.outsideAnchor);
  p.body = "fixture";
  assert.equal(authority.settle(p, Date.now()), false);
  t.mock.timers.tick(3000);
  assert.equal(authority.weapon(p, { t: "swing" }), false);
  assert.equal(p.y, 0);
  assert.equal(p.poseSeq, 1);
  assert.equal(room.saved, p);
  assert.equal(room.flush, true);
  assert.equal(sent.at(-1).y, 0);
  assert.equal(authority.settle(p, Date.now()), false);
  assert.equal(authority.weapon(p, { t: "swing" }), true);
  // Off the rim the mainland publisher no longer ticks. Both a stream
  // of level poses and a silent socket must still come down.
  p.zone = "between";
  for (const idle of [false, true]) {
    t.mock.timers.tick(200);
    p.y = 2;
    authority.pose(p);
    assert.equal(p.y, 2);
    t.mock.timers.tick(3000);
    if (idle) assert.ok(authority.settle(p, Date.now()));
    else authority.pose(p);
    assert.equal(p.y, 0);
    assert.equal(authority.current(p), false);
    assert.equal(authority.weapon(p, { t: "swing" }), false);
  }
});

test("contract: a scripted command selects a server landmark, blocks immediate firing and accepts only bounded aim", t => {
  const { p, authority, sent } = fixture(t);
  const command = parseClientMessage('{"t":"pose","x":300,"y":80,"z":250,"yaw":-1,"landmark":"gate"}');
  Object.assign(p, command);
  p.sharedFight = { id: 7 };
  authority.pose(p, command);
  assert.equal(p.x, 0);
  p.sharedFight = null;
  authority.pose(p, { j: 5 });
  t.mock.timers.tick(2000);
  command.j = 5;
  command.f = 99;
  authority.pose(p, command);
  assert.deepEqual([command.j, command.f, p.outsideAnchor.burn], [1, 75, 0]);
  assert.deepEqual([p.x, p.y, p.z, p.yaw], [1, 0, -15, 0]);
  assert.equal(sent.at(-1).landing, true);
  assert.equal(parseClientMessage('{"t":"shot","aim":[4,0]}'), null);
  const shot = parseClientMessage('{"t":"shot","aim":[3,0],"a":[99,99,99,99,99,99]}');
  assert.equal(shot.a, undefined);
  assert.equal(authority.weapon(p, shot), false);
  t.mock.timers.tick(501);
  assert.ok(authority.weapon(p, shot));
  assert.deepEqual(shot.a.slice(0, 3), [1, 1, -15]);
  assert.equal(p.yaw, Math.PI / 2);
  assert.ok(shot.a[3] > 100 && Math.abs(shot.a[5] + 15) < .001);
  t.mock.timers.tick(1000);
  const leave = parseClientMessage('{"t":"pose","x":90,"y":20,"z":-15,"yaw":0,"landmark":"leave-hq"}');
  Object.assign(p, leave);
  authority.pose(p, leave);
  assert.deepEqual([p.x, p.y, p.z], [1, 0, 8]);
  assert.equal(sent.at(-1).landing, true);
  assert.equal(parseClientMessage('{"t":"pose","x":1,"y":0,"z":4,"yaw":0,"landmark":"leave-suite"}').landmark, undefined);
});

test("rule: speed credit survives body change and wake, solid cover and venue poses cannot relocate the anchor", t => {
  const { authority, p, move, sent } = fixture(t);
  move(.8);
  p.body = "another";
  p.outsideAnchor = structuredClone(p.outsideAnchor);
  move(1.25);
  assert.equal(p.x, .8);
  assert.equal(sent[0].body, "another");
  t.mock.timers.tick(200);
  move(2);
  assert.equal(p.x, .8);
  move(1.25);
  assert.equal(p.x, 1.25);
  move(1.25, 30, Math.PI);
  assert.equal(p.y, 0);
  assert.equal(p.yaw, Math.PI / 2);
  assert.equal(sent.at(-1).revision, 3);
  p.x = 98;
  assert.equal(authority.weapon(p, { t: "swing" }), false);
  authority.restore(p);
  assert.equal(p.x, 1.25);
  assert.ok(authority.current(p));
  t.mock.timers.tick(250);
  move(1.25, 0, Math.PI);
  t.mock.timers.tick(250);
  move(1.25, 0, -Math.PI / 2);
  assert.ok(Math.abs(p.yaw + Math.PI / 2) < 1e-6);
  p.body = null;
  move(.75);
  assert.equal(p.x, 1.25);
});

test("contract: only the approved weapon segment reaches physics, ignoring arbitrary muzzle, azimuth and raw prop blows", t => {
  const { authority, room, p, updates } = fixture(t);
  const msg = { t: "shot", a: [50, 9, 6, 51, 9, 6] };
  room.serverProps.input(p, { k: "s", a: msg.a });
  room.serverProps.input(p, { k: "b", a: [] });
  assert.ok(authority.weapon(p, msg));
  assert.deepEqual(msg.a.slice(0, 5), [0, 1, 0, 0, 1]);
  assert.ok(msg.a[5] < 4 && msg.a[5] > 3.98);
  const next = { t: "shot", a: [0, 1, 0, 0, 80, 1] };
  assert.ok(authority.weapon(p, next));
  assert.deepEqual(next.a, msg.a);
  t.mock.timers.tick(40);
  assert.deepEqual(updates[0].actions.map(row => row.k), ["s", "s"]);
  assert.deepEqual(updates[0].actions[0].a, msg.a);
  p.seat.until = Date.now();
  assert.equal(authority.weapon(p, msg), false);
});

test("regression: a walk, run or jump up the real north and south stairs is never sent back", t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  // Where a body's footprint rests on the baked island, stepping up at most 0.6 m.
  const feet = (x, z, y) => {
    let floor = NaN;
    for (let h = Math.floor((y + .6) * 4) / 4; h >= y - 4 && sweep(x, h, z, x, h + .01, z, .3, 1.55); h -= .25) floor = h;
    return floor;
  };
  for (const [from, to, start] of [[-28, -42, 0], [-42, -28, 5], [28, 40, 0], [40, 28, 5]])
    for (const speed of [2.5, 7.75, 7.75 * 1.5]) for (const hop of [0, .4]) {
      const sent = [], p = { id: 1, ws: {}, yaw: 0, body: "fixture", zone: "outside", seat: { until: Infinity } };
      const authority = movementAuthority({ cast: castIndex([]), send: (ws, msg) => sent.push(msg) },
        { ground, sweep, ray: rockClear });
      let y = feet(0, from, start);
      authority.place(p, { x: 0, y, z: from, yaw: 0 }, {});
      const steps = Math.ceil(Math.abs(to - from) / speed * 10);
      for (let i = 1; i <= steps; i++) {
        t.mock.timers.tick(100);
        const z = from + (to - from) * i / steps;
        y = feet(0, z, y + (speed > 6 ? 1 : 0));
        Object.assign(p, { x: 0, y: y + (i % 3 === 1 ? hop : 0), z, yaw: 0 });
        authority.pose(p, {});
        assert.equal(sent.length, 0, `${from} to ${to} at ${speed} m/s, hop ${hop}, stopped at ${z}`);
      }
      assert.equal(p.z, to);
    }
});

test("regression: a walk, run or jump along the real HQ ramps is never sent back above the private line", t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  for (const side of [-1, 1]) for (const across of [-1.2, 0, 1.2]) {
    // Trace the centre of terrain.js passage() from the flat ground outside its mouth.
    // The feet stay on the sill until the whole footprint is over the ramp.
    const path = [];
    for (let s = -1.5, y = 0; ; s += .05) {
      const a = 142.5 * Math.PI / 180 - s / 36, u = Math.max(0, s / 36 / (17 * Math.PI / 180));
      const r = 35.5 + 2 * u * u * (3 - 2 * u) + across, x = side * r * Math.sin(a), z = -r * Math.cos(a);
      const floor = ground(x, z, y);
      if (y - floor < .2) y = floor;
      if (y < -1) break;
      path.push({ x, y, z, yaw: 0 });
    }
    assert.ok(path.length > 100 && path.at(-1).y < -.95, "the ramp was not followed");
    for (const route of [path, path.toReversed()]) for (const speed of [2.5, 7.75, 7.75 * 1.5]) for (const hop of [0, .4]) {
      const sent = [], p = { id: 1, ws: {}, yaw: 0, body: "fixture", zone: "outside", seat: { until: Infinity } };
      const authority = movementAuthority({ cast: castIndex([]), send: (ws, msg) => sent.push(msg) },
        { ground, sweep, ray: rockClear });
      authority.place(p, route[0], {});
      assert.equal(p.outsideAnchor?.y, route[0].y, "a remembered spot on the ramp was refused");
      for (let i = 0, n = 1; i < route.length - 1; n++) {
        t.mock.timers.tick(100);
        i = Math.min(route.length - 1, i + Math.round(speed * 2));
        Object.assign(p, route[i], { y: route[i].y + (n % 3 === 1 ? hop : 0) });
        authority.pose(p, {});
        assert.equal(sent.length, 0, `side ${side}, ${across} m across, ${speed} m/s, hop ${hop}, stopped at height ${route[i].y}`);
      }
    }
  }
});

test("rule: retracing a stair does not climb a wall or cross a cliff's face", t => {
  const { room, p, sent } = fixture(t);
  const authority = movementAuthority(room, { ground, sweep, ray: rockClear });
  for (const [x, z, toX, toZ, y] of [[0, -40, 5, -40, 6.5], [0, -40, 5, -40, 5]]) {
    authority.place(p, { x, y: 5, z, yaw: 0 }, {});
    let at = p.outsideAnchor.x;
    for (let i = 0; i < 20; i++) {
      t.mock.timers.tick(100);
      Object.assign(p, { x: at + .8, y, z: toZ, yaw: 0 });
      authority.pose(p, {});
      at = p.outsideAnchor.x;
    }
    assert.ok(at < toX - 1 && sent.length, `stopped at ${at}`);
  }
});
