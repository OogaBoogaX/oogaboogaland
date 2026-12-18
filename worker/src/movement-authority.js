// Numbered staging Rooms only. The same private anchor follows a socket
// through hibernation, body changes and departures from outside. A venue
// coordinate can never become a muzzle or the start of a walk.
import { SHOT_RANGE, spawnPoint } from "./protocol.js";
import { seatCommand } from "./socket-home.js";

const clamp = (v, max) => Math.max(-max, Math.min(v, max));
const TURN = Math.PI * 4;
export function movementAuthority(room, surface) {
  if (!surface?.sweep || !surface.ray) throw new Error("Movement authority needs the island collision surface");
  // A socket from before activation has no trusted pose. Return it to a
  // server spawn rather than promoting its last free-form position.
  function anchor(p, spawn) {
    if (p.outsideAnchor) return p.outsideAnchor;
    const { x, y = 0, z, yaw } = spawn || spawnPoint(p.id % 8);
    return p.outsideAnchor = { x, y, z, yaw, pitch: 0, at: Date.now(), aimed: 0,
      walk: 1, rise: 1, turn: Math.PI / 2, revision: 0 };
  }
  function restore(p) {
    const a = anchor(p);
    p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
  }
  function current(p) {
    const a = p.outsideAnchor;
    return !!a && p.zone === "outside" && p.x === a.x && p.y === a.y && p.z === a.z && p.yaw === a.yaw;
  }
  // Called synchronously as decoded fields land, before any observer can
  // read them. Keep the accepted yaw in the movement codec's signed range.
  function pose(p) {
    const a = anchor(p), now = Date.now(), dt = Math.max(0, now - a.at) / 1000;
    if (!p.body) return restore(p);
    a.at = Math.max(a.at, now);
    // Separate budgets for running, vertical travel (jumps, flight and
    // falls) and turning. Neither latency nor silence banks a teleport.
    a.walk = Math.min(2.4, a.walk + 12 * dt);
    a.rise = Math.min(4, a.rise + 24 * dt);
    a.turn = Math.min(Math.PI / 2, a.turn + TURN * dt);
    const dx = p.x - a.x, dz = p.z - a.z, dy = p.y - a.y;
    const distance = Math.hypot(dx, dz), delta = p.yaw - a.yaw;
    const angle = Math.atan2(Math.sin(delta), Math.cos(delta)), turn = clamp(angle, a.turn);
    a.turn -= Math.abs(turn);
    a.yaw = Math.atan2(Math.sin(a.yaw + turn), Math.cos(a.yaw + turn));
    const moved = distance || dy;
    const blocked = moved && (distance > a.walk || Math.abs(dy) > a.rise ||
      !surface.sweep(a.x, a.y, a.z, p.x, p.y, p.z, .26, 1.55));
    if (!blocked) {
      a.walk -= distance;
      a.rise -= Math.abs(dy);
      a.x = p.x; a.y = p.y; a.z = p.z;
    }
    restore(p);
    if (p.body && (blocked || turn !== angle)) room.send(p.ws, { t: "outside-correction",
      body: p.body, revision: ++a.revision, x: a.x, y: a.y, z: a.z, yaw: a.yaw });
  }
  function weapon(p, msg) {
    if (!current(p) || !room.motion.assignment(p) || p.travel || !(p.seat?.until > Date.now())) return false;
    if (msg.t === "shot") {
      // Only elevation is an input. Ignore the reported muzzle, azimuth,
      // range and hit. Apply aim slew and clip against solid cover here so
      // the same segment reaches peers, rigid bodies and duel arbitration.
      const path = msg.a, a = p.outsideAnchor, now = Date.now();
      const run = Math.hypot(path[3] - path[0], path[5] - path[2]), dy = path[4] - path[1];
      if (run + Math.abs(dy) < .001) return false;
      const allowance = Math.min(1.4, Math.max(0, now - a.aimed) * TURN / 1000);
      a.pitch += clamp(clamp(Math.atan2(dy, run), 1.4) - a.pitch, allowance);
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
