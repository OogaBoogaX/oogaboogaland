// Only loaded by scripts/partition-journey.mjs, with ephemeral bindings.
// Replace authentication and media handles here, never in a deployed Worker.
import { Room } from "../src/room.js";
import { routeUpgrade } from "../src/socket-home.js";
import { seenTogether } from "../src/protocol.js";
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
  linkStats() { return this.motion.stats(); }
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
  hqPopulation() {
    requireState(this.ctx.id.name === "island-hq" && this.bedrooms && this.capacity === +this.env.DESTINATION_CAPACITY, "Wrong HQ authority");
    if (this.occupiedSeats() !== this.players.size) return -1;
    for (const p of this.players.values()) if (!this.entered(p.id, "hq") || p.held ||
      p.seat?.source !== this.ctx.id.name || p.seat.until <= Date.now()) return -1;
    return this.players.size;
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
    observe?.(frame, event.data.length);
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
  const hq = env.ENVIRONMENT === "production" && (count === 64 || count === 128);
  const command = async op => {
    const result = await env.MOVEMENT_CONTROL.command({ op });
    result?.[Symbol.dispose]?.();
    return result;
  };
  async function until(read, ms, reason, interval = 100) {
    const end = Date.now() + ms;
    do {
      const value = await read();
      if (value) return value;
      await pause(interval);
    } while (Date.now() < end);
    throw new Error(reason);
  }
  async function grow(n) {
    const start = pages.length;
    while (pages.length < n) {
      const id = 10001 + pages.length;
      const seen = new Uint8Array(count);
      const observer = { seen, correction: null, repaired: false, frames: 0, bytes: 0, zones: new Map(), swung: new Set(), hurt: new Set() };
      const set = (peer, mask, on) => {
        const slot = peer - 10001;
        if (peer === id || slot < 0 || slot >= count) return;
        if (on) seen[slot] |= mask;
        else seen[slot] &= ~mask;
      };
      const observe = (m, size) => {
        if (m.outside) {
          observer.frames++;
          observer.bytes += size;
        }
        if (m.t === "welcome") for (const p of m.players) set(p.id, 1, true);
        if (m.t === "join") set(m.p.id, 1, true);
        if (m.t === "leave") set(m.id, 1, false);
        if (m.t === "outside-correction") observer.correction = m;
        if (m.t === "swing") observer.swung.add(m.id);
        if (m.t === "hp" && m.v === 55) observer.hurt.add(m.id);
        if (hq && m.t === "site-roster") {
          if (m.full || m.unavailable) observer.traveller = null;
          for (const row of m.changes || []) if (row.id === 10001) observer.traveller = row.left ? null : row;
        }
        if (!m.outside) return;
        if (m.outside.reset) for (let i = 0; i < count; i++) seen[i] &= 1;
        for (const p of m.outside.add) {
          set(p.id, 2, true);
          observer.zones.set(p.id, p.zone);
        }
        for (const key of m.outside.remove) set(key, 2, false);
        if (id === 10002) for (let i = 0; i < m.ps.length; i += 5) {
          if (m.ps[i] === 10001 && Math.abs(m.ps[i + 1] - .123) < .0001) observer.repaired = true;
        }
      };
      const page = await connect(env, id, "", observe);
      homes.add(page.home);
      pages.push({ ...page, observer, observe });
    }
    for (let i = start; i < pages.length; i++) {
      const p = pages[i];
      p.ws.send(JSON.stringify({ t: "body", name: "fixture" + p.id }));
      p.ws.send(JSON.stringify({ t: "hub", on: true, crew: true, props: true }));
    }
  }
  const initial = Math.min(count, 200);
  await grow(initial);
  // Placement now stops filling an owner below its split threshold.
  // Sustain pressure on one occupied owner through real lease renewals.
  const first = await until(async () => {
    const { owners } = await command("counts");
    return owners.reduce((n, o) => n + o.seats, 0) === initial && owners.find(o => o.seats > 1);
  }, 30000, "Initial movement admission");
  for (const name of homes) await env.ROOM.getByName(name).loadOwner(first.owner);
  await until(async () => (await command("counts")).balancing.moves > 0, 30000, "No transfer with headroom");
  for (const name of homes) await env.ROOM.getByName(name).loadOwner(null);
  if (count > initial) await grow(count);
  const active = await until(async () => {
    const state = await command("counts");
    return state.owners.reduce((n, o) => n + o.seats, 0) === count && state;
  }, 30000, "Movement admission");
  const extra = await routeUpgrade(env, { id: 10001 + count, login: "extra" });
  requireState(extra.code === "full", "Extra account passed the site limit");
  const complete = () => pages.every(({ observer, id }) => {
    const seen = observer.seen;
    for (let i = 0; i < count; i++) if (10001 + i !== id && seen[i] !== 1 && seen[i] !== 2) return false;
    return true;
  });
  await until(complete, 30000, "Incomplete or duplicated view");
  const [actor, watcher] = pages;
  requireState(actor.home !== watcher.home, "Expected observers on different homes");
  actor.ws.send(JSON.stringify({ t: "pose", x: 77, y: 2, z: 3, yaw: 0 }));
  const c = await until(() => actor.observer.correction, 5000, "Missing movement correction");
  requireState(c.x === 0 && c.z === 3.5, "Untrusted spawn");
  actor.ws.send(JSON.stringify({ t: "pose", x: .123, y: c.y, z: c.z, yaw: c.yaw }));
  await until(() => watcher.observer.repaired, 10000, "Missing final step");
  requireState(await watcher.room.lostFrame(), "Missing loss injection");
  // The same crowd outdoors, all in Valhodl, then spread over the lands. Everyone is sent the other homes' players of
  // their own place and no one else, and each stage's walking is measured on the way.
  const lands = {};
  const spread = ["outside", "byzantine-keep", "dsb-outside", "lab.hall", "factory.hall", "repos", "bifrost.chamber", "byzantine-keep.y6r1"];
  for (const [stage, zoneOf] of Object.entries({ outside: () => "outside", valhodl: () => "byzantine-keep",
    spread: i => spread[i % spread.length], back: () => "outside" })) {
    const from = Date.now(), zones = pages.map((_, i) => zoneOf(i));
    const step = (page, i, n) => page.ws.send(JSON.stringify(zones[i] === "outside" ?
      { t: "pose", x: .123 + n * .05, y: c.y, z: c.z, yaw: 0 } : { t: "pose", x: i % 16 + n * .05, y: 0, z: 30 + (i >> 4), yaw: 0 }));
    for (const [i, page] of pages.entries()) {
      page.ws.send(JSON.stringify({ t: "zone", name: zones[i] }));
      step(page, i, 0);
    }
    const company = () => pages.every(({ home, observer }, i) => pages.every((q, j) => {
      if (i === j) return true;
      if (home === q.home) return observer.seen[j] === 1;
      return seenTogether(zones[i], zones[j]) ? observer.seen[j] === 2 && observer.zones.get(q.id) === zones[j] : !observer.seen[j];
    }));
    await until(company, 30000, "Wrong company: " + stage);
    const settled = Date.now() - from;
    const total = async () => {
      const homesStats = await Promise.all([...homes].map(name => env.ROOM.getByName(name).linkStats()));
      const sum = key => homesStats.reduce((n, s) => n + (s[key] || 0), 0);
      return { calls: sum("linkCalls"), moves: sum("moves"), failures: sum("failures"),
        frames: pages.reduce((n, p) => n + p.observer.frames, 0), bytes: pages.reduce((n, p) => n + p.observer.bytes, 0) };
    };
    const before = await total();
    for (let n = 1; n <= 20; n++) {
      for (const [i, page] of pages.entries()) step(page, i, n);
      await pause(200);
    }
    const after = await total();
    requireState(company(), "Company lost while walking: " + stage);
    lands[stage] = { settled };
    for (const key in after) lands[stage][key] = after[key] - before[key];
    if (stage !== "valhodl") continue;
    // All in one land, everyone swings and is hurt, and everyone else is shown it.
    const acted = Date.now();
    for (const { ws } of pages) {
      ws.send('{"t":"swing"}');
      ws.send('{"t":"hp","v":55,"ko":false}');
    }
    await until(() => pages.every(({ observer }) => observer.swung.size === count - 1 && observer.hurt.size === count - 1), 10000, "Actions lost in a full land");
    lands[stage].acted = Date.now() - acted;
  }
  let visit;
  if (hq) {
    requireState(env.PERSONAL_BEDROOMS === "1" && env.CHARACTER_REPOS === "1" && env.DESTINATION_HQ === "1" &&
      actor.welcome.venues.includes("island-hq") && !actor.welcome.interiors, "Missing private HQ configuration");
    const observers = pages.slice(1);
    const watching = zone => observers.every(({ ws, observer }) => ws.readyState === 1 &&
      observer.traveller?.zone === zone && observer.traveller.profile === "fixture10001");
    const authority = env.ROOM.getByName("island-hq");
    const enter = async (page, observe) => {
      const guest = await connect(env, page.id, "room=island-hq&arrival=" + page.welcome.nextArrival, observe);
      requireState(guest.home === page.home && guest.welcome.destination === "island-hq" &&
        guest.welcome.interiors && !guest.welcome.voiceTransferred, "Wrong HQ welcome");
      guest.ws.send(JSON.stringify({ t: "body", name: "fixture" + page.id }));
      return guest;
    };
    const leave = async (page, guest) => {
      page.observer.seen.fill(0);
      page.observer.traveller = null;
      const back = await connect(env, page.id, "arrival=" + guest.welcome.nextArrival, page.observe);
      requireState(back.home === page.home && !back.welcome.destination && !back.welcome.interiors &&
        !back.welcome.voiceTransferred, "Wrong return home");
      Object.assign(page, back);
      page.ws.send(JSON.stringify({ t: "body", name: "fixture" + page.id }));
      page.ws.send(JSON.stringify({ t: "hub", on: true, crew: true, props: true }));
    };
    const bedroom = JSON.stringify({ t: "pose", x: 0, y: -7, z: 37, yaw: 0 });
    const refused = m => m.t === "bedroom-return" && m.key === "HQ-34" && m.z < 25;
    await until(() => watching("outside"), 10000, "Missing outside roster");
    let denied = false;
    const away = await enter(actor, m => { if (refused(m)) denied = true; });
    await until(() => authority.entered(actor.id, "hq"), 5000, "HQ body not active");
    away.ws.send(bedroom);
    await until(() => denied, 5000, "Missing locked bedroom correction");
    await until(() => watching("hq") && observers.every(p => !p.observer.seen[0]), 10000, "HQ roster or movement mismatch");
    requireState((await command("socketCounts")).total === count, "Lost HQ reservation");
    await leave(actor, away);
    await until(() => watching("outside") && complete(), 30000, "Missing or duplicate observer after HQ return");

    // Fill the same door authority from every numbered home. The owner
    // and the uninvited visitor try the same point in the same locked room.
    const guests = [], rosters = pages.map(() => new Set());
    let ownerToken = null, deniedAtCapacity = false, privateDelivery = false, leak = false;
    const publicOwner = new Set();
    for (const [i, page] of pages.entries()) guests.push(await enter(page, m => {
      if (m.t === "venue-roster") {
        const roster = rosters[i];
        if (m.full) roster.clear();
        for (const id of m.gone) roster.delete(id);
        for (const [id, , , zone] of m.players) {
          if (zone === "hq") roster.add(id);
          else roster.delete(id);
        }
      }
      if (m.t === "site-roster") {
        if (m.full || m.unavailable) publicOwner.delete(i);
        for (const row of m.changes || []) if (row.id === watcher.id) {
          if (row.left || row.zone !== "hq") publicOwner.delete(i);
          else publicOwner.add(i);
          if ("x" in row || "bedroom" in row || "token" in row || JSON.stringify(row).includes("HQ-34")) leak = true;
        }
      }
      if (m.t === "bedrooms" && m.token) {
        if (page !== watcher) leak = true;
        else if (m.own?.locked && m.inside === "HQ-34") ownerToken = m.token;
      }
      if (m.t === "bedroom-line") {
        if (page === watcher && m.token === ownerToken) privateDelivery = true;
        else leak = true;
      }
      if (page === actor && refused(m)) deniedAtCapacity = true;
    }));
    await until(async () => await authority.hqPopulation() === count, 10000, "HQ attendance incomplete");
    requireState(guests.every(p => p.ws.readyState === 1) && (await command("socketCounts")).total === count,
      "Missing HQ seat at capacity");
    await until(() => rosters.every(rows => rows.size === count && pages.every(p => rows.has(p.id))),
      10000, "Incomplete HQ roster");
    guests[1].ws.send(bedroom);
    await until(() => ownerToken, 5000, "Owner could not enter the locked bedroom");
    guests[1].ws.send(JSON.stringify({ t: "bedroom", op: "say", token: ownerToken, text: "Private" }));
    await until(() => privateDelivery && publicOwner.size === count, 10000, "Missing private delivery or public HQ presence");
    guests[0].ws.send(bedroom);
    await until(() => deniedAtCapacity, 5000, "Visitor was not returned to the hall at capacity");
    const together = await authority.hqPopulation();
    for (let i = 0; i < pages.length; i++) await leave(pages[i], guests[i]);
    await until(() => watching("outside") && complete(), 30000, "Incomplete return from full HQ");
    const back = (await command("socketCounts")).total;
    requireState(await authority.hqPopulation() === 0 && back === count, "Orphan HQ seat or lost return");
    requireState(!leak, "Bedroom details reached another guest or the public roster");
    visit = { denied, observers: observers.length, returned: true, together, ownerInside: !!ownerToken, privateDelivery, deniedAtCapacity, back };
  }
  for (const page of pages) page.ws.close(1000, "done");
  await until(async () => (await command("snapshot")).members.length === 0, 15000, "Orphan membership");
  if (visit) {
    // Allow normal reconnect reservations to expire without revoking them.
    await until(async () => (await command("socketCounts")).total === 0, 75000, "Orphan socket seat", 1000);
    visit.drained = true;
  }
  return Response.json({ sockets: count, homes: homes.size, owners: active.owners.filter(o => o.seats).length,
    moves: active.balancing.moves, seen: count - 1, repaired: true, drained: true, lands, hq: visit });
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
