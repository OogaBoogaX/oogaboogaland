// Only loaded by scripts/partition-journey.mjs, with ephemeral bindings.
// Replace authentication and media handles here, never in a deployed Worker.
import { Room } from "../src/room.js";
import { routeUpgrade } from "../src/socket-home.js";
import { enabled as huntPilot } from "../src/hunt-matches.js";
export { GameHost } from "../src/game-host.js";
export { SiteRoster } from "../src/site-roster.js";

const GAME = "ghost-hunt:arena:v1";
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function requireState(ok, reason) {
  if (!ok) throw new Error(reason);
}
export class Island extends Room {
  constructor(ctx, env) {
    super(ctx, env);
    if (!env.LOCAL_RAMP) this.sfu = { close: async () => ({}) };
  }
  send(ws, frame, ...args) {
    if (!this.lost && frame?.outside && this.sockets.get(ws)?.id === 10002 &&
        frame.ps.some((v, i) => i % 5 === 0 && v === 10001 && Math.abs(frame.ps[i + 1] - .123) < .0001)) {
      this.lost = true;
      return false;
    }
    return super.send(ws, frame, ...args);
  }
  lostFrame() { return !!this.lost; }
  loadOwner(owner) { this.loaded = owner; }
  motionPressure(owner) {
    if (owner !== this.loaded) return super.motionPressure(owner);
    return { at: Date.now(), cpu: .94, incoming: 0, outgoing: 0, tickLate: 0, snapshotAge: 0, backlog: 0 };
  }
  publish(id) {
    const p = this.players.get(id);
    p.voice = { ...p.voice, carry: true, pub: "fixture-pub", sub: "fixture-sub", track: "track", pubMid: "a", gen: 3 };
  }
  verifySession(id) {
    const p = this.players.get(id);
    requireState(p.seat.source === this.ctx.id.name && p.voice.pub === "fixture-pub" &&
      p.voice.sub === "fixture-sub", "Lost provider session or ownership");
    return p.seat.revision;
  }
  entered(id, zone) {
    const p = this.players.get(id);
    return !!p?.body && p.zone === zone;
  }
}

const headers = id => ({ Upgrade: "websocket", "x-player-id": String(id),
  "x-player-equipment-session": id.toString(16).padStart(64, "0"),
  "x-player-login": "fixture" + id, "x-player-display": "fixture" + id, "x-player-contributor": "1" });
async function connect(env, id, query, observe) {
  const login = "fixture" + id;
  const route = await routeUpgrade(env, { id, login, display: login });
  requireState(route.name, "No placement");
  const room = env.ROOM.getByName(route.name);
  const response = await room.fetch(new Request("https://island.invalid/room?" + query,
    { headers: { ...headers(id), ...route.headers } }));
  requireState(response.status === 101, "Room admission " + response.status);
  const ws = response.webSocket;
  let welcome;
  ws.addEventListener("message", event => {
    if (typeof event.data !== "string") return;
    const frame = JSON.parse(event.data);
    if (frame.t === "welcome") welcome = frame;
    observe?.(frame);
  });
  ws.accept();
  for (let i = 0; i < 100 && !welcome; i++) await pause(10);
  requireState(welcome, "Missing Room welcome");
  return { id, ws, welcome, room, home: route.name };
}

async function cross(env) {
  let current = await connect(env, 10001, "");
  const revisions = [];
  await current.room.publish(current.id);
  const casino = "emberden-casino", aquarium = "emberden-aquarium";
  for (const name of [casino, aquarium, casino, current.home]) {
    const query = name === aquarium ? "zone=" + name + "&" : name === casino ? "room=" + name + "&" : "";
    current = await connect(env, current.id, query + "arrival=" + current.welcome.nextArrival);
    requireState(current.welcome.voiceTransferred, "Voice restarted entering " + name);
    revisions.push(await env.ROOM.getByName(name).verifySession(current.id));
  }
  current.ws.close(1000, "done");
  return revisions;
}

async function hunts(env) {
  const arcade = env.ROOM.getByName("arcade");
  const party = [];
  for (const id of [10002, 10003, 10004]) {
    const page = await connect(env, id, "room=arcade");
    page.ws.send(JSON.stringify({ t: "body", name: "fixture" + id }));
    party.push(page);
  }
  async function move(zone) {
    for (const { ws } of party) ws.send(JSON.stringify({ t: "zone", name: zone }));
    for (const { id } of party) {
      for (let i = 0; i < 50 && !await arcade.entered(id, zone); i++) await pause(10);
      requireState(await arcade.entered(id, zone), "Arcade arrival");
    }
  }
  await move("arcade.hall");
  const first = await arcade.reserveHuntParty([10002], [10003]);
  const second = await arcade.reserveHuntParty([10004]);
  requireState(first && second && first !== second, "Incorrect party placement");
  await move("ghost-arena");
  const open = (id, match, token) => env.GAMES.getByName(match).fetch(new Request("https://island.invalid/game/ghost-hunt/arena",
    { headers: { ...headers(id), "x-game-name": GAME, "x-game-hunt": token } }));
  let foreign, replay;
  const games = [];
  for (const { id } of party) {
    const ticket = await arcade.huntOffer(id, GAME);
    requireState(ticket.match === (id === 10004 ? second : first), "Wrong match");
    if (id === 10002) foreign = (await open(id, second, ticket.token)).status;
    const r = await open(id, ticket.match, ticket.token);
    requireState(r.status === 101, "Match admission");
    r.webSocket.accept();
    games.push(r.webSocket);
    if (id === 10002) replay = (await open(id, first, ticket.token)).status;
  }
  await move("arcade.hall");
  for (const ws of games) if (ws.readyState === 1) ws.close(1000, "done");
  for (const { ws } of party) ws.close(1000, "done");
  return { hunts: 2, foreign, replay };
}
// Optional local-only growth rehearsal. Keep one bit per identity and
// source class. A duplicate cannot satisfy the distinct-observer check.
async function ramp(env, count) {
  const pages = [], homes = new Set();
  const command = async op => {
    const result = await env.MOVEMENT_CONTROL.command({ op });
    result?.[Symbol.dispose]?.();
    return result;
  };
  async function until(read, ms, reason) {
    const end = Date.now() + ms;
    do {
      const value = await read();
      if (value) return value;
      await pause(100);
    } while (Date.now() < end);
    throw new Error(reason);
  }
  async function grow(n) {
    const start = pages.length;
    while (pages.length < n) {
      const id = 10001 + pages.length;
      const seen = new Uint8Array(count);
      const observer = { seen, correction: null, repaired: false };
      const set = (peer, mask, on) => {
        const slot = peer - 10001;
        if (peer === id || slot < 0 || slot >= count) return;
        if (on) seen[slot] |= mask;
        else seen[slot] &= ~mask;
      };
      const page = await connect(env, id, "", m => {
        if (m.t === "welcome") for (const p of m.players) set(p.id, 1, true);
        if (m.t === "join") set(m.p.id, 1, true);
        if (m.t === "leave") set(m.id, 1, false);
        if (m.t === "outside-correction") observer.correction = m;
        if (!m.outside) return;
        if (m.outside.reset) for (let i = 0; i < count; i++) seen[i] &= 1;
        for (const p of m.outside.add) set(p.id, 2, true);
        for (const key of m.outside.remove) set(key, 2, false);
        if (id === 10002) for (let i = 0; i < m.ps.length; i += 5) {
          if (m.ps[i] === 10001 && Math.abs(m.ps[i + 1] - .123) < .0001) observer.repaired = true;
        }
      });
      homes.add(page.home);
      pages.push({ ...page, observer });
    }
    for (let i = start; i < pages.length; i++) {
      const p = pages[i];
      p.ws.send(JSON.stringify({ t: "body", name: "fixture" + p.id }));
      p.ws.send(JSON.stringify({ t: "hub", on: true, crew: true, props: true }));
    }
  }
  await grow(200);
  // Placement now stops filling an owner below its split threshold.
  // Sustain pressure on one occupied owner through real lease renewals.
  const first = await until(async () => {
    const { owners } = await command("counts");
    return owners.reduce((n, o) => n + o.seats, 0) === 200 && owners.find(o => o.seats > 1);
  }, 30000, "Initial movement admission");
  for (const name of homes) await env.ROOM.getByName(name).loadOwner(first.owner);
  await until(async () => (await command("counts")).balancing.moves > 0, 30000, "No transfer with headroom");
  for (const name of homes) await env.ROOM.getByName(name).loadOwner(null);
  if (count > 200) await grow(count);
  const active = await until(async () => {
    const state = await command("counts");
    return state.owners.reduce((n, o) => n + o.seats, 0) === count && state;
  }, 30000, "Movement admission");
  await until(() => pages.every(({ observer, id }) => {
    const seen = observer.seen;
    for (let i = 0; i < count; i++) if (10001 + i !== id && seen[i] !== 1 && seen[i] !== 2) return false;
    return true;
  }), 30000, "Incomplete or duplicated view");
  const [actor, watcher] = pages;
  requireState(actor.home !== watcher.home, "Expected observers on different homes");
  actor.ws.send(JSON.stringify({ t: "pose", x: 77, y: 2, z: 3, yaw: 0 }));
  const c = await until(() => actor.observer.correction, 5000, "Missing movement correction");
  requireState(c.x === 0 && c.z === 3.5, "Untrusted spawn");
  actor.ws.send(JSON.stringify({ t: "pose", x: .123, y: c.y, z: c.z, yaw: c.yaw }));
  await until(() => watcher.observer.repaired, 10000, "Missing final step");
  requireState(await watcher.room.lostFrame(), "Missing loss injection");
  for (const page of pages) page.ws.close(1000, "done");
  await until(async () => (await command("snapshot")).members.length === 0, 15000, "Orphan membership");
  return Response.json({ sockets: count, homes: homes.size, owners: active.owners.filter(o => o.seats).length,
    moves: active.balancing.moves, seen: count - 1, repaired: true, drained: true });
}

export default {
  async fetch(_, env) {
    if (env.LOCAL_RAMP) return ramp(env, Number(env.LOCAL_RAMP));
    const revisions = await cross(env);
    if (env.ENVIRONMENT === "production")
      return Response.json({ revisions, huntPilot: huntPilot({ ...env, HUNT_MATCHES: "1" }) });
    return Response.json({ revisions, ...await hunts(env) });
  }
};
