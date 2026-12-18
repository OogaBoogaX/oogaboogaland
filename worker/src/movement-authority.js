// Numbered staging Rooms only. The same private anchor follows a socket
// through hibernation, body changes and departures from outside. A venue
// coordinate can never become a muzzle or the start of a walk.
import { SHOT_RANGE, spawnPoint } from "./protocol.js";
import { seatCommand } from "./socket-home.js";

const clamp = (v, max) => Math.max(-max, Math.min(v, max));
const TURN = Math.PI * 4;
const STEP = .6; // pilot.js WALK.step
const THRUST = 7; // crew.js JET_RISE

function turn(a, target, now) {
  const elapsed = Math.max(0, now - (a.turned ?? a.at)) / 1000;
  a.turned = Math.max(now, a.turned || 0);
  a.turn = Math.min(Math.PI / 2, a.turn + TURN * elapsed);
  const delta = target - a.yaw, angle = Math.atan2(Math.sin(delta), Math.cos(delta));
  const accepted = clamp(angle, a.turn);
  a.turn -= Math.abs(accepted);
  a.yaw = Math.atan2(Math.sin(a.yaw + accepted), Math.cos(a.yaw + accepted));
  return angle !== accepted;
}
export function movementAuthority(room, surface) {
  if (!surface?.sweep || !surface.ray) throw new Error("Movement authority needs the island collision surface");
  // A socket from before activation has no trusted pose. Return it to a
  // server spawn rather than promoting its last free-form position.
  function anchor(p, spawn) {
    if (p.outsideAnchor) return p.outsideAnchor;
    const { x, y = 0, z, yaw } = spawn || spawnPoint(p.id % 8);
    return p.outsideAnchor = { x, y, z, yaw, pitch: 0, at: Date.now(), aimed: 0,
      walk: 1, rise: 1, fall: 1, turn: Math.PI / 2, revision: 0, fuel: 1, ceiling: y + 3 };
  }
  function restore(p) {
    const a = anchor(p);
    p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
  }
  function current(p) {
    const a = p.outsideAnchor;
    return !!a && p.zone === "outside" && p.x === a.x && p.y === a.y && p.z === a.z && p.yaw === a.yaw;
  }
  function correction(p, a, landing = false) {
    room.send(p.ws, { t: "outside-correction", body: p.body,
      revision: ++a.revision, x: a.x, y: a.y, z: a.z, yaw: a.yaw, landing });
  }
  function arrive(p, a, name, now) {
    if (p.sharedFight || p.duelRec || p.cabinet || p.travel || p.suite || p.held ||
        p.ko || now < a.nextTravel || !(p.seat?.until > now)) return false;
    const point = surface.arrival?.(name);
    if (!point) return false;
    a.x = point.x; a.y = point.y; a.z = point.z; a.yaw = point.yaw;
    a.at = a.turned = now;
    a.nextTravel = now + 1500;
    a.armed = now + 500;
    a.ceiling = point.y + 3;
    a.burn = 0;
    a.walk = a.rise = a.fall = 1;
    restore(p);
    correction(p, a, true);
    return true;
  }
  function clear(a, p, floor) {
    if (surface.sweep(a.x, a.y, a.z, p.x, p.y, p.z, .26, 1.55)) return true;
    // A straight chord through a stair riser is not a walking path. Only
    // grounded steps may try the lift, traverse and settle sequence.
    if (Math.abs(p.y - a.y) > STEP || Math.abs(floor - a.y) > .08 ||
        Math.abs(surface.ground(p.x, p.z, p.y) - p.y) > .08) return false;
    const top = Math.max(a.y, p.y);
    return surface.sweep(a.x, a.y, a.z, a.x, top, a.z, .26, 1.55) &&
      surface.sweep(a.x, top, a.z, p.x, top, p.z, .26, 1.55) &&
      surface.sweep(p.x, top, p.z, p.x, p.y, p.z, .26, 1.55);
  }
  // Called synchronously as decoded fields land, before any observer can
  // read them. Keep the accepted yaw in the movement codec's signed range.
  function pose(p, input) {
    const a = anchor(p), now = Date.now(), dt = Math.max(0, now - a.at) / 1000;
    if (!p.body) return restore(p);
    if (input?.landmark && arrive(p, a, input.landmark, now)) return;
    const limited = turn(a, p.yaw, now);
    a.at = Math.max(a.at, now);
    // Separate budgets for running, vertical travel (jumps, flight and
    // falls) and turning. Neither latency nor silence banks a teleport.
    a.walk = Math.min(2.4, a.walk + 12 * dt);
    a.rise = Math.min(2.4, a.rise + THRUST * dt);
    a.fall = Math.min(9, (a.fall ?? 1) + 64 * dt);
    const floor = surface.ground(a.x, a.z, a.y);
    const grounded = Math.abs(floor - a.y) <= .08;
    // Jet power is a control request, never an accepted tank reading.
    // Use the standard pack envelope (8 s of thrust, 4 s to recharge).
    const gorilla = p.body.startsWith("gorilla:");
    const power = !gorilla && (input?.j & 1) ? input.j >> 1 : 0;
    const prior = a.burn || 0;
    const powered = prior >= 2 ? Math.min(dt, (a.fuel ?? 1) * 16 / prior) : 0;
    a.fuel = Math.max(0, (a.fuel ?? 1) - prior * dt / 16);
    if (grounded && !a.burn) a.fuel = Math.min(1, a.fuel + dt / 4);
    a.burn = power;
    if (grounded || a.ceiling === undefined) a.ceiling = a.y + 3;
    // Reserve the ballistic apex of a double jump or released thrust.
    // Without fresh power the reserve cannot compound on successive poses.
    if (powered) a.ceiling = Math.min(a.y + 3, a.ceiling + powered * THRUST);
    if (gorilla && (input?.g?.[0] & 4)) a.ceiling = a.y + 3;
    const dx = p.x - a.x, dz = p.z - a.z, dy = p.y - a.y;
    const distance = Math.hypot(dx, dz);
    const moved = distance || dy;
    const blocked = moved && (distance > a.walk || dy > a.rise || -dy > a.fall || p.y > a.ceiling ||
      !clear(a, p, floor));
    if (!blocked) {
      a.walk -= distance;
      if (dy > 0) a.rise -= dy;
      else a.fall += dy;
      a.x = p.x; a.y = p.y; a.z = p.z;
    }
    restore(p);
    if (blocked || limited || input?.landmark) correction(p, a);
  }
  function weapon(p, msg) {
    if (!current(p) || !room.motion.assignment(p) || p.travel || p.ko || p.cabinet || !(p.seat?.until > Date.now()) ||
        Date.now() < p.outsideAnchor.armed) return false;
    if (msg.t === "shot") {
      // The current client sends only requested yaw and pitch. For older
      // clients use elevation only, ignoring their origin and endpoint.
      // Apply aim slew and clip against solid cover here so
      // the same segment reaches peers, rigid bodies and duel arbitration.
      const a = p.outsideAnchor, now = Date.now();
      let path = msg.a, pitch;
      if (msg.aim) {
        turn(a, msg.aim[0], now);
        p.yaw = a.yaw;
        p.poseSeq = (p.poseSeq || 0) + 1;
        pitch = msg.aim[1];
        path = msg.a = new Array(6);
      } else {
        const run = Math.hypot(path[3] - path[0], path[5] - path[2]), dy = path[4] - path[1];
        if (run + Math.abs(dy) < .001) return false;
        pitch = Math.atan2(dy, run);
      }
      const allowance = Math.min(1.4, Math.max(0, now - a.aimed) * TURN / 1000);
      a.pitch += clamp(clamp(pitch, 1.4) - a.pitch, allowance);
      a.aimed = Math.max(now, a.aimed);
      const x = a.x, y = a.y + 1, z = a.z, horizontal = Math.cos(a.pitch);
      const vx = Math.sin(a.yaw) * horizontal, vy = Math.sin(a.pitch), vz = Math.cos(a.yaw) * horizontal;
      let distance = SHOT_RANGE;
      if (!surface.ray(x, y, z, x + vx * distance, y + vy * distance, z + vz * distance)) {
        let low = 0, high = distance;
        for (let i = 0; i < 13; i++) {
          const mid = (low + high) / 2;
          if (surface.ray(x, y, z, x + vx * mid, y + vy * mid, z + vz * mid)) low = mid;
          else high = mid;
        }
        if (!low) return false;
        distance = low;
      }
      path[0] = x; path[1] = y; path[2] = z;
      path[3] = x + vx * distance; path[4] = y + vy * distance; path[5] = z + vz * distance;
    }
    room.serverProps?.weapon(p, msg);
    return true;
  }
  // Leave the original socket intact until the directory acknowledges the
  // snapshot. A retry after a lost upgrade can recover the same landing.
  async function depart(p) {
    if (!p.seat || room.players.get(p.id) !== p || p.seat.until <= Date.now()) return false;
    const { x, y, z, yaw } = anchor(p);
    const result = await seatCommand(room.env, { ...p.seat, op: "socketAnchor", anchor: [x, y, z, yaw] });
    return result.ok === true;
  }
  return { anchor, restore, pose, current, weapon, depart };
}
