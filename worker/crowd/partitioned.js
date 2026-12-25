// Operator-host adapter. Trusted generator code speaks only to per-run
// private services. The directory chooses the socket home. The movement
// owner is deliberately independent and may change on each renewal.
import { copyOnce } from "./copy.js";
import { generator } from "./generator.js";
import { CROWD_ORIGIN } from "../src/crowd-fixtures.js";

const key = slot => 2 ** 40 + slot;
const allowed = ["ENVIRONMENT", "SITE_ORIGIN", "CROWD_RUN", "CROWD_ROOMS", "CROWD_CONTROLLER", "MOVEMENT_CONTROL"];

export function terrainGuide(surface) {
  if (!surface?.ground || !surface.sweep) throw new Error("Island collision surface required");
  const anchors = new Map();
  function receive(slot, message) {
    const p = message.t === "welcome" ? message.you : message.t === "outside-correction" ? message : null;
    if (p && [p.x, p.y, p.z, p.yaw].every(Number.isFinite))
      anchors.set(slot, { x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  }
  // Approach the target from the actual spawn, never claim the synthetic
  // ring coordinate as a starting pose. Follow corrections and slide along
  // blocked edges. The server decides how much requested thrust remains.
  function step(frame, role, zone, slot) {
    const a = anchors.get(slot);
    if (!a || zone !== "outside") return false;
    const dx = frame.x - a.x, dz = frame.z - a.z;
    const k = Math.min(1, (role === "running" ? .5 : .25) / (Math.hypot(dx, dz) || 1));
    const tryMove = (x, z) => {
      const floor = surface.ground(x, z, a.y);
      const height = role === "jetpack" || role === "running" ? frame.y : 0;
      const y = Math.max(floor, a.y + Math.max(-.5, Math.min(.5, floor + height - a.y)));
      if (!Number.isFinite(y) || Math.abs(y - a.y) > .6 ||
          !surface.sweep(a.x, a.y, a.z, x, y, z, .26, 1.55)) return false;
      a.x = x;
      a.y = y;
      a.z = z;
      return true;
    };
    if (!tryMove(a.x + dx * k, a.z + dz * k) && !tryMove(a.x + dx * k, a.z)) tryMove(a.x, a.z + dz * k);
    const turn = frame.yaw - a.yaw;
    a.yaw += Math.max(-.5, Math.min(.5, Math.atan2(Math.sin(turn), Math.cos(turn))));
    a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw));
    if (role !== "jetpack") delete frame.j;
    Object.assign(frame, a);
    return true;
  }
  return { receive, step };
}

export function partitionedGenerator(env, config, surface) {
  const run = config.plan.run;
  if (env?.ENVIRONMENT !== "crowd-staging" || env.SITE_ORIGIN !== CROWD_ORIGIN ||
      typeof run !== "string" || !/^[0-9a-f]{32}$/.test(run) || env.CROWD_RUN !== run ||
      !env.MOVEMENT_CONTROL?.command || !env.CROWD_ROOMS?.getByName ||
      !Object.keys(env).every(k => allowed.includes(k))) throw new Error("Dedicated campaign bindings required");
  const homes = new Map(), terrain = terrainGuide(surface);
  const get = home => env.CROWD_ROOMS.getByName("island:" + home);
  const routes = {
    async fetch(request) {
      const slot = Number(request.headers.get("x-slot"));
      const row = await env.MOVEMENT_CONTROL.command({ op: "socketRoute", id: key(slot),
        login: "fixture-" + (slot + 1), display: "Test Ooga " + (slot + 1), drain: false });
      if (!row?.ok || !Number.isInteger(row.home) || row.home < 1 || row.home > 32 || !row.key)
        throw new Error("Fixture seat unavailable");
      homes.set(slot, row.home);
      request.headers.set("x-player-home", String(row.home));
      request.headers.set("x-player-home-key", row.key);
      return get(row.home).fetch(request);
    },
    async renew(batch, onCopy) {
      const groups = new Map();
      for (const item of batch.items) {
        const home = homes.get(item.slot);
        if (!home) return false;
        if (!groups.has(home)) groups.set(home, []);
        groups.get(home).push(item);
      }
      let redeemCopies = 0;
      for (const [home, items] of groups) {
        // Only repeat the unanswered home, never the whole fan-out.
        const part = { ...batch, items };
        if (onCopy) {
          const reply = await copyOnce(() => get(home).renew(part), batch.before, onCopy);
          if (reply?.ok !== true || !Number.isSafeInteger(reply.redeemCopies) ||
              reply.redeemCopies < 0 || reply.redeemCopies > 1) return false;
          redeemCopies += reply.redeemCopies;
        } else if (!await get(home).renew(part)) return false;
      }
      return onCopy ? { ok: true, redeemCopies } : true;
    }
  };
  const rooms = { getByName: () => routes, observeFixture: terrain.receive, renewFixture: routes.renew };
  return generator({ ENVIRONMENT: env.ENVIRONMENT, SITE_ORIGIN: env.SITE_ORIGIN,
    CROWD_ROOMS: rooms, CROWD_CONTROLLER: env.CROWD_CONTROLLER }, config, terrain.step);
}
