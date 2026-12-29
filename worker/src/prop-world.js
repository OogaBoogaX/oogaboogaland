// Private staging authority for the hub's loose pieces. Only numbered Rooms
// can supply player actions. An NPC election never selects a physics writer.
import "../../src/js/physics.js";
import "../../src/js/prop-sync.js";
import { pieces, signature } from "./prop-catalog.js";
import { homeName, rpcValue } from "./socket-home.js";
import { MOST } from "./partition-policy.js";
const { physics, propSync } = globalThis.BL;

export const PROP_ROOM = "island-props";
const LIFE = 9000;
const { MAGIC, HEADER, RECORD, SEND_S } = propSync;
const fresh = (q, now) => q.until > now && q.until <= now + LIFE;
// Every renewal hands out a new lease object for the same membership.
const same = (a, b) => !!a && a.owner === b.owner && a.generation === b.generation && a.session === b.session;

function piecesWorld(surface) {
  const world = physics.create(surface);
  for (const piece of pieces) world.addPiece({ ...piece, node: { position: {}, quaternion: [0, 0, 0, 1] } });
  if (!world.count || world.signature() !== signature) throw new Error("Stale hub prop catalog");
  return world;
}

export function propWorld(room, surface) {
  const world = piecesWorld(surface);
  const at = {}, pose = new Float64Array(7), rest = new Float64Array(3);
  const buffer = new ArrayBuffer(HEADER + RECORD * world.count), out = new DataView(buffer);
  out.setUint32(0, MAGIC, true); out.setUint32(4, signature, true); out.setUint8(8, 1);
  let timer, last = 0, cursor = 0, moving = false, restUntil = 0, lastFrame;
  const homes = new Map(), actors = [];
  const cooldown = new Float64Array(world.count);
  function frame() {
    let count = 0;
    for (let i = 0; i < world.count; i++) {
      const asleep = world.asleep(i);
      if (asleep && world.atHome(i)) continue;
      propSync.encode(world, out, pose, rest, HEADER + RECORD * count++, i, asleep ? 2 : 1);
    }
    out.setUint8(9, count);
    return buffer.slice(0, HEADER + RECORD * count);
  }
  // A home pulls absolute frames. Calling it back would let the writer's
  // request depth leak into overlapping work there. An open socket carries
  // none, so a linked home is sent each frame (island-relay.js). Keep just the newest
  // frame and one bounded read per subscription, never an impulse history.
  function send(h, data) {
    h.seq = Math.max(h.seq + 1, h.request * 256);
    h.data = data;
    h.finish?.();
    room.homeLinks?.push(h.home, "props", [h.token, h.seq], data);
  }
  function read(h, q, now) {
    if (!h || h.token !== q.token || h.until <= now || h.finish ||
        !Number.isSafeInteger(q.after) || q.after < 0 || q.after > h.seq) return false;
    if (q.after < h.seq) return { seq: h.seq, data: h.data.slice(0) };
    return new Promise(resolve => {
      const timeout = setTimeout(finish, Math.min(1000, h.until - now));
      h.finish = finish;
      function finish() {
        clearTimeout(timeout);
        h.finish = null;
        if (homes.get(q.home) !== h || h.until <= Date.now()) resolve(false);
        else resolve(q.after < h.seq ? { seq: h.seq, data: h.data.slice(0) } : { seq: h.seq });
      }
    });
  }
  function tick() {
    timer = null;
    const now = Date.now(), dt = Math.min(.1, Math.max(0, (now - last) / 1000));
    last = now;
    actors.length = 0;
    for (const h of homes.values()) {
      if (h.until <= now) homes.delete(h.home);
      else if (h.walkUntil > now) for (const a of h.walkers) actors.push(a);
      else h.walkers = null;
    }
    world.clearActors();
    // The solver has 48 walker slots. Rotate excess contacts across all homes.
    for (let j = 0; j < Math.min(48, actors.length); j++) {
      const a = actors[(cursor + j) % actors.length];
      world.actor(a.x, a.y, a.z, .32, 1.8, a.vx, a.vz);
    }
    cursor = actors.length ? (cursor + 48) % actors.length : 0;
    // Each call accepts at most six 1/120 s substeps.
    world.step(dt / 2);
    world.step(dt / 2);
    world.settle(dt, 15);
    // An incidental collision can displace an asleep neighbour without
    // marking it as hit. Never keep an empty world awake for that piece.
    if (now >= restUntil) world.reset();
    const data = frame();
    const bytes = new Uint8Array(data);
    if ((data.byteLength > HEADER || moving) && (!lastFrame || bytes.length !== lastFrame.length ||
        bytes.some((b, i) => b !== lastFrame[i]))) for (const h of homes.values()) send(h, data);
    lastFrame = bytes;
    moving = data.byteLength > HEADER;
    actors.length = 0;
    if (moving) schedule();
  }
  function schedule() {
    if (timer) return;
    last = Date.now();
    timer = setTimeout(tick, SEND_S * 1000);
  }
  function apply({ x, y, z, yaw, k, a, piece }, now) {
    if (k === "k") {
      const i = a[0];
      if (!Number.isInteger(i) || i < 0 || i >= world.count || cooldown[i] > now) return;
      world.position(i, at);
      if (Math.hypot(at.x - x, at.y - y, at.z - z) > 4 ||
          !surface.clear(x, y + 1, z, at.x, at.y, at.z, 0, .01)) return;
      cooldown[i] = now + 600;
      world.knock(i, x, z, world.tag(i) === "die" ? 40 : 20);
    } else if (k === "b") {
      if (surface.sweep && !surface.sweep(x, y + .5, z, x + Math.sin(yaw) * 1.6, y + .5, z + Math.cos(yaw) * 1.6, .35, 1)) return;
      world.blow(x, y, z, 1.8, yaw, 0);
    } else if (k === "s") {
      const [ox, oy, oz, tx, ty, tz] = a;
      const dx = tx - ox, dy = ty - oy, dz = tz - oz, length = Math.hypot(dx, dy, dz);
      if (Math.hypot(ox - x, oy - (y + 1.3), oz - z) > 2 || length < .001 || length > 160 ||
          !world.raycast(ox, oy, oz, dx / length, dy / length, dz / length, length, at) ||
          piece !== undefined && piece !== at.body ||
          !surface.clear(ox, oy, oz, at.x, at.y, at.z, 0, .01)) return;
      world.shot({ x: ox, y: oy, z: oz }, { x: tx, y: ty, z: tz });
    } else return;
    restUntil = now + 15000;
    schedule();
  }
  function update(q) {
    const now = Date.now();
    if (!homeName(q.home)) return false;
    let h = homes.get(q.home);
    if (q.after !== undefined) return read(h, q, now);
    if (!fresh(q, now) || q.actions.length > MOST || q.walkers.length > MOST) return false;
    if (!h || h.token !== q.token || h.until <= now) {
      const prior = h;
      h = { home: q.home, token: q.token, seq: 0, request: 0, walkUntil: 0 };
      homes.set(q.home, h);
      prior?.finish?.();
    }
    if (h.request >= q.request) return false;
    h.request = q.request;
    // There are fewer than 256 frames per nine-second lease. The request
    // counter is held at the home, so sequences advance across writer wakes.
    h.until = q.until;
    if (q.refresh || !h.data) send(h, frame());
    if (now - (q.until - LIFE) > 250) return true;
    if (q.walkers.length) {
      restUntil = now + 15000;
      h.walkers = q.walkers;
      h.walkUntil = now + 160;
      schedule();
    }
    for (const action of q.actions) apply(action, now);
    return true;
  }
  return { update };
}

// Coalesce requests at each home. An expired, parked, replaced or reassigned
// player cannot publish a queued action. No account or socket leaves the home.
export function propHome(room) {
  const home = Number(room.islandName.slice(7)), token = crypto.randomUUID();
  const actions = [], walks = new Map(), previous = new WeakMap();
  let request = 0, seen = 0, timer, busy = false, refresh = false, renew = false;
  const listeners = new WeakSet();
  const near = pieces.map(b => ({ x: b.x, z: b.z }));
  // Reuse the browser's compressed-quaternion decoder and exact oriented
  // support ray. This local copy only plays complete authoritative frames.
  let mirror, follow, decode, validUntil = 0;
  const impact = {};
  function apply(data) {
    if (!mirror) {
      mirror = piecesWorld({});
      follow = propSync.create({ physics: () => mirror, net: {
        state: { room: "live", props: true, serverProps: true, selfId: 0 },
        subscribeProps(fn) { decode = fn; }
      } });
    }
    decode(data);
    follow.update(.1);
    validUntil = Date.now() + LIFE;
  }
  const eligible = p => p.props && !p.travel && p.seat?.until > Date.now() &&
    room.players.get(p.id) === p && room.npcEligible(p);
  const actor = p => eligible(p) && p.body && p.zone === "outside" && Number.isFinite(p.x) &&
    (!room.authority || room.authority.current(p)) && room.motion.assignment(p);
  function enqueue(p, k, a, piece) {
    const assignment = actor(p);
    if (!assignment || actions.length >= MOST) return;
    const { x, y, z, yaw } = p;
    actions.push({ p, assignment, until: Date.now() + 250, input: { x, y, z, yaw, k, a, piece } });
    schedule();
  }
  function schedule() {
    if (!timer && !busy) timer = setTimeout(flush, 35);
  }
  let reading = false, subscribed = 0;
  async function readFrames() {
    reading = true;
    try {
      // Read once more after the socket opens. A frame just before that was not sent on it.
      for (let linked = false; Date.now() < subscribed && !linked;) {
        linked = !!room.islandRelay?.ready;
        const reply = await rpcValue(room.env.ROOM.getByName(PROP_ROOM).propsUpdate({ home, token, after: seen }));
        if (!reply || Date.now() >= subscribed) break;
        if (reply.data && !client.receive(token, reply.seq, reply.data)) break;
      }
    } catch { /* A lost read is repaired from the last delivered sequence on renewal. */ }
    finally { reading = false; }
  }
  async function flush() {
    timer = null;
    const now = Date.now(), q = { home, token, request: ++request, until: now + LIFE, refresh, actions: [], walkers: [] };
    refresh = false;
    for (const row of actions) if (row.until > now && same(actor(row.p), row.assignment)) q.actions.push(row.input);
    actions.length = 0;
    for (const [p, row] of walks) if (row.until > now && same(actor(p), row.assignment)) q.walkers.push(row.input);
    walks.clear();
    if (!renew && !q.refresh && !q.actions.length && !q.walkers.length) return;
    renew = false;
    busy = true;
    try {
      if (await (room.islandRelay?.props(q) || room.env.ROOM.getByName(PROP_ROOM).propsUpdate(q)) === true) {
        subscribed = q.until;
        if (!reading && !room.islandRelay?.ready) room.background(readFrames());
      }
    } catch { /* Do not replay a possibly committed impulse. */ }
    finally {
      busy = false;
      if (renew || refresh || actions.length || walks.size) schedule();
    }
  }
  const client = {
    support(x, z, feet) {
      return Date.now() < validUntil ? mirror.supportAt(x, z, feet, .08) : -Infinity;
    },
    // A duelist cannot opt out of cover by unsubscribing from prop visuals.
    refreshCover() {
      if (validUntil > Date.now() + 5000) return;
      refresh = true;
      schedule();
    },
    renew(players) {
      if (room.authority && validUntil <= Date.now() + 5000) refresh = true;
      for (const p of players) if (p.props && !listeners.has(p.ws)) {
        listeners.add(p.ws);
        refresh = true;
      }
      renew = true;
      schedule();
    },
    input(p, msg) {
      if (!eligible(p)) return;
      if (msg.k === "f") { refresh = true; schedule(); return; }
      if (msg.k === "k") enqueue(p, "k", [msg.a[0]]);
      else if (!room.authority && msg.k !== "r") enqueue(p, msg.k, msg.a);
    },
    weapon(p, msg) {
      if (msg.t !== "shot") { enqueue(p, "b", msg.a); return true; }
      const a = msg.a;
      if (Date.now() >= validUntil) {
        if (p.sharedFight) return false;
        enqueue(p, "s", a);
        return true;
      }
      // As in prop-sync.shot, the solver needs the full original segment.
      // A moved piece can lose its impulse but cannot redirect it onto a
      // different body. The duel and cosmetic effect get the clipped ray.
      const dx = a[3] - a[0], dy = a[4] - a[1], dz = a[5] - a[2], len = Math.hypot(dx, dy, dz);
      if (len && mirror.raycast(a[0], a[1], a[2], dx / len, dy / len, dz / len, len, impact)) {
        enqueue(p, "s", a.slice(), impact.body);
        a[3] = impact.x; a[4] = impact.y; a[5] = impact.z;
      }
      return true;
    },
    walk(p) {
      const assignment = actor(p);
      if (!assignment || walks.size >= MOST) return;
      const { x, y, z } = p, now = Date.now(), old = previous.get(p);
      if (!old) { previous.set(p, { x, z, now }); return; }
      if (old.now === now) return;
      const vx = (x - old.x) * 1000 / (now - old.now), vz = (z - old.z) * 1000 / (now - old.now);
      old.x = x; old.z = z; old.now = now;
      if ((!vx && !vz) || Math.hypot(vx, vz) > 16 || !near.some(b => Math.abs(x - b.x) < 2 && Math.abs(z - b.z) < 2)) return;
      walks.set(p, { assignment, until: now + 200, input: { x, y, z, vx, vz } });
      schedule();
    },
    receive(key, seq, data) {
      if (key !== token || seq <= seen || !(data instanceof ArrayBuffer) || data.byteLength < HEADER ||
          new DataView(data).getUint32(4, true) !== signature) return false;
      const view = new DataView(data);
      if (view.getUint32(0, true) !== MAGIC || view.getUint8(8) !== 1 || data.byteLength !== HEADER + RECORD * view.getUint8(9)) return false;
      for (let i = 0; i < pieces.length; i++) { near[i].x = pieces[i].x; near[i].z = pieces[i].z; }
      for (let o = HEADER; o < data.byteLength; o += RECORD) {
        const i = view.getUint8(o);
        if (!near[i]) return false;
        near[i].x += view.getInt16(o + 2, true) / 256;
        near[i].z += view.getInt16(o + 6, true) / 256;
      }
      if (room.authority) apply(data);
      seen = seq;
      for (const p of room.players.values()) if (eligible(p)) room.send(p.ws, data);
      return true;
    }
  };
  return client;
}
