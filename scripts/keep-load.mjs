// What a crowd costs Valhodl's game server (worker/src/games/keep.js in worker/src/game-host.js), offline: its own code
// on a clock of its own, with half the crowd afloat and half in one fight at Outpost Island, each page sending what
// scene-keep.js sends at the rate it does. Prints, for each crowd, the messages and bytes out a second, and the
// processor time this machine took for a second of play and for its slowest tick. Sending a message costs more on
// Cloudflare than it does here, so count the messages first.
//   node scripts/keep-load.mjs [players ...]     (40, 80 and 128 unless given)
import { pathToFileURL } from "node:url";
import "../worker/test/cloudflare-host.mjs";
import { keep } from "../worker/src/games/keep.js";

const SECONDS = 20, STEP = 50, NAME = "keep:keep:v1", OUTPOST = { x: -846, z: 475 };

export async function keepLoad(players, { seconds = SECONDS, older = false } = {}) {
  const real = { now: Date.now, set: globalThis.setTimeout, clear: globalThis.clearTimeout, Response: globalThis.Response, limit: keep.limits.sockets };
  const timers = [], stored = new Map(), sockets = [];
  let clock = 1.8e12, seed = 7, timerId = 0, messages = 0, bytes = 0, counting = false;
  const chance = p => (seed = seed * 16807 % 2147483647) / 2147483647 < p;
  const socket = () => ({ store: null, kicked: null, send(m) { if (counting) { messages++; bytes += m.length ?? m.byteLength; } if (m.includes?.('"t":"kick"')) this.kicked = JSON.parse(m).reason; },
    close() { this.closed = true; }, serializeAttachment(v) { this.store = v; }, deserializeAttachment() { return this.store; } });
  const { GameHost } = await import("../worker/src/game-host.js");
  globalThis.WebSocketRequestResponsePair ??= class {};
  globalThis.WebSocketPair = class { constructor() { this[0] = socket(); this[1] = socket(); } };
  globalThis.Response = class { constructor(body, init = {}) { Object.assign(this, init); } };
  Date.now = () => clock;
  // The land may be asked about a crowd it does not yet let in.
  keep.limits.sockets = Math.max(real.limit, players);
  try {
    let ready;
    const host = new GameHost({ setWebSocketAutoResponse() {}, blockConcurrencyWhile: fn => (ready = fn()), acceptWebSocket: ws => sockets.push(ws),
      getWebSockets: () => [], getWebSocketAutoResponseTimestamp: () => null, waitUntil() {}, id: { name: NAME },
      storage: { get: async k => stored.get(k), put: async (k, v) => { stored.set(k, v); }, delete: async k => { stored.delete(k); }, list: async () => new Map(), getAlarm: async () => null, setAlarm: async () => {} } }, {});
    await ready;
    for (let id = 1; id <= players; id++) await host.fetch({ headers: new Headers({ upgrade: "websocket", "x-player-id": String(id), "x-player-login": "player-" + id, "x-player-contributor": "1", "x-game-name": NAME, "x-game-many": older ? "0" : "1" }) });
    globalThis.setTimeout = (fn, ms) => { timers.push({ fn, at: clock + ms, id: ++timerId }); return timerId; };
    globalThis.clearTimeout = id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); };
    const say = (i, m) => host.webSocketMessage(sockets[i], JSON.stringify(m));
    for (let i = 0; i < players; i++) { say(i, { t: "lv", lv: 3, posts: globalThis.BL.keepFoesSim.posts().length }); say(i, { t: "arm", id: "sword", level: 1 }); }
    host.schedule();
    let busy = 0, slowest = 0;
    const timed = fn => { const t = performance.now(); fn(); const ms = performance.now() - t; if (counting) busy += ms; return ms; };
    for (let at = 0; at < (seconds + 2) * 1000; at += STEP) {
      counting = at >= 2000;
      clock += STEP;
      timed(() => {
        for (let i = 0; i < players; i++) {
          const a = at / 1000 * .1 + i, turn = (at / STEP + i);
          if (i % 2) {
            // Afloat: a ship at 10 a second (5 past `REMOTE_SAIL.many` ships), and a ball now and then.
            if (turn % (players / 2 > 24 ? 4 : 2) === 0) say(i, { t: "ship", k: "large", x: 300 + 12 * i + 40 * Math.cos(a), z: -500 + 40 * Math.sin(a), yaw: a, v: 8, hp: 20, max: 20, sink: -1, helm: true, use: false });
            if (chance(.5 * STEP / 1000)) say(i, { t: "shot", x: 300, y: 3, z: -500, vx: 30, vy: 9, vz: 20, f: false, g: 12 });
          } else {
            // On foot, by the skeletons: where they stand four times a second, and about two blows.
            const x = OUTPOST.x + 25 * Math.cos(a), z = OUTPOST.z + 25 * Math.sin(a);
            if (turn % 5 === 0) say(i, { t: "pos", x, y: 0, z });
            if (chance(2 * STEP / 1000)) {
              say(i, { t: "atk", k: "cut", x, y: 0, z, yaw: a, w: "sword", lv: 1, step: 1, charge: 0, held: 0 });
              say(i, { t: "fhit", f: i % 36, n: .01, push: .2, dx: 1, dz: 0, hold: 0, mine: true });
            }
          }
        }
      });
      for (;;) {
        const i = timers.findIndex(t => t.at <= clock);
        if (i < 0) break;
        const [{ fn }] = timers.splice(i, 1), ms = timed(fn);
        if (counting) slowest = Math.max(slowest, ms);
      }
    }
    counting = false;
    return { players, joined: host.sockets.size, messages: Math.round(messages / seconds), kilobytes: Math.round(bytes / seconds / 1024),
      msPerSecond: Math.round(busy / seconds), slowestTick: Math.round(slowest * 10) / 10 };
  } finally {
    Date.now = real.now; globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; globalThis.Response = real.Response; keep.limits.sockets = real.limit;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const crowds = process.argv.slice(2).map(Number).filter(n => n > 0);
  for (const n of crowds.length ? crowds : [40, 80, 128]) console.log(JSON.stringify(await keepLoad(n)));
}
