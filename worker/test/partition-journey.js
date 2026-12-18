// Only loaded by scripts/partition-journey.mjs, with ephemeral bindings.
// Replace authentication and media handles here, never in a deployed Worker.
import { Room } from "../src/room.js";
import { routeUpgrade } from "../src/socket-home.js";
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
    this.sfu = { close: async () => ({}) };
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
async function connect(env, id, query) {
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
export default {
  async fetch(_, env) {
    const revisions = await cross(env);
    return Response.json({ revisions, ...await hunts(env) });
  }
};
