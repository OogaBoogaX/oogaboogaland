// Numbered staging Rooms only. The same private anchor follows a socket
// through hibernation, body changes and departures from outside. A venue
// coordinate can never become a muzzle or the start of a walk.
import { SHOT_RANGE, spawnPoint, hqPrivate } from "./protocol.js";
import { seatCommand } from "./socket-home.js";

const clamp = (v, max) => Math.max(-max, Math.min(v, max));
const TURN = Math.PI * 4;
const STEP = .6; // pilot.js WALK.step
const THRUST = 7; // crew.js JET_RISE
const RADIUS = .3; // scene-hub.js PLAYER_RADIUS
const STRIDE = .25; // one terrain cell, the shallowest tread
const SLOPE = .12; // the rise of an HQ ramp across RADIUS, as in prop-ground.js opening()
const GRAVITY = 9.8; // pilot.js WALK.gravity
// Two ordinary 4.8 m/s jumps, allowing a second launch near the end
// of the first descent plus two network samples.
const COAST_MS = 2200;
const inHQ = p => hqPrivate(p.x, p.y, p.z);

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
    const old = p.outsideAnchor;
    if (old && !inHQ(old)) return old;
    // A pre-split attachment or a return seat can still point into HQ.
    const { x, y = 0, z, yaw } = spawn && !inHQ(spawn) ? spawn : spawnPoint(p.id % 8);
    const now = Date.now();
    return p.outsideAnchor = { x, y, z, yaw, pitch: 0, at: now, aimed: 0,
      airUntil: y ? now + COAST_MS : 0, airTop: y,
      walk: 1, rise: 1, fall: 1, turn: Math.PI / 2, revision: old?.revision ?? 0, fuel: old?.fuel ?? 1, ceiling: y + 3,
      recovering: old?.recovering, nextTravel: old?.nextTravel };
  }
  // Start a new connection at a place this server accepted before, unless the island has since changed around it.
  function place(p, spot, kept) {
    if (inHQ(spot) || !fits(spot.x, lifted(spot), spot.z)) return;
    p.outsideAnchor = null;
    Object.assign(anchor(p, spot), kept);
  }
  function restore(p) {
    const a = anchor(p);
    p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
  }
  function current(p) {
    const a = p.outsideAnchor;
    return !!a && p.zone === "outside" && !inHQ(a) && p.x === a.x && p.y === a.y && p.z === a.z && p.yaw === a.yaw;
  }
  function correction(p, a, landing = false, turnOnly = false) {
    room.send(p.ws, { t: "outside-correction", body: p.body,
      revision: ++a.revision, x: a.x, y: a.y, z: a.z, yaw: a.yaw, landing, turnOnly });
  }
  function arrive(p, a, name, now) {
    if (p.sharedFight || p.duelRec || p.cabinet || p.travel || p.suite || p.held ||
        p.ko || now < a.nextTravel || !(p.seat?.until > now)) return false;
    const point = surface.arrival?.(name, a);
    if (!point || inHQ(point)) return false;
    a.x = point.x; a.y = point.y; a.z = point.z; a.yaw = point.yaw;
    a.at = a.turned = now;
    a.nextTravel = now + 1500;
    a.armed = now + 500;
    a.ceiling = point.y + 3;
    a.burn = 0;
    a.dynamic = false;
    a.airUntil = 0;
    a.walk = a.rise = a.fall = 1;
    restore(p);
    correction(p, a, true);
    return true;
  }
  function liveFloor(x, y, z) {
    return room.serverProps?.support?.(x, z, y) ?? -Infinity;
  }
  function supported(x, y, z) {
    // A heel may still be on the higher tread after the centre steps off.
    if (Math.abs(surface.ground(x, z, y, RADIUS) - y) <= .08 ||
        !surface.sweep(x, y, z, x, y - .08, z, RADIUS, 1.55)) return 1;
    return Math.abs(liveFloor(x, y, z) - y) <= .08 ? 2 : 0;
  }
  function fits(x, y, z) {
    return surface.sweep(x, y, z, x, y + .01, z, RADIUS, 1.55);
  }
  // The page rests a body's centre on a ramp, so the uphill edge of an
  // upright cylinder dips into the slope. Sweep it from just above.
  function lifted({ x, y, z }) {
    return !fits(x, y, z) && fits(x, y + SLOPE, z) ? y + SLOPE : y;
  }
  function clear(a, p, grounded) {
    if (surface.sweep(a.x, a.y, a.z, p.x, p.y, p.z, RADIUS, 1.55)) return true;
    // A straight chord through a stair riser is not a walking path. A
    // grounded step tries the lift, traverse and settle sequence first.
    const from = lifted(a), to = lifted(p), top = Math.max(from, to);
    return Math.abs(to - from) <= STEP && grounded && supported(p.x, p.y, p.z) &&
      surface.sweep(a.x, from, a.z, a.x, top, a.z, RADIUS, 1.55) &&
      surface.sweep(a.x, top, a.z, p.x, top, p.z, RADIUS, 1.55) &&
      surface.sweep(p.x, top, p.z, p.x, to, p.z, RADIUS, 1.55) || climb(a, p, from, to);
  }
  // One pose at a walk or run spans several treads of a flight, and a jump
  // up it lands on one. Retrace the chord a stride at a time, lifting over
  // at most one step in each, so anything taller still stops the body.
  function climb(a, p, from, to) {
    const strides = Math.ceil(Math.hypot(p.x - a.x, p.z - a.z) / STRIDE);
    let x = a.x, y = from, z = a.z;
    for (let i = 1; i <= strides; i++) {
      const t = i / strides, nx = a.x + (p.x - a.x) * t, nz = a.z + (p.z - a.z) * t;
      const top = y + STEP, chord = from + (to - from) * t;
      if (chord > top || !surface.sweep(x, y, z, x, top, z, RADIUS, 1.55) ||
          !surface.sweep(x, top, z, nx, top, nz, RADIUS, 1.55)) return false;
      let safe = top, low = chord;
      if (surface.sweep(nx, top, nz, nx, chord, nz, RADIUS, 1.55)) safe = chord;
      else if (i === strides) return false;
      else for (let j = 0; j < 6; j++) {
        const mid = (safe + low) / 2;
        if (surface.sweep(nx, top, nz, nx, mid, nz, RADIUS, 1.55)) safe = mid;
        else low = mid;
      }
      x = nx; y = safe; z = nz;
    }
    return strides > 0;
  }
  // An idle player may fall while a crossing is pending. Stop at the
  // public side of the boundary even when there is no solid floor.
  function canFall(a, to) {
    return !hqPrivate(a.x, to, a.z) && surface.sweep(a.x, a.y, a.z, a.x, to, a.z, RADIUS, 1.55);
  }
  // Movement publication and renewal call this even for an idle client.
  // No separate timer. Sweep down to the first support, including feet
  // partly over a lip. Never go through a roof to the floor beneath it.
  function settle(p, now) {
    const a = p.outsideAnchor;
    if (!a || !current(p) || p.held || !p.body || p.cabinet) return false;
    if (a.dynamic) {
      const foot = supported(a.x, a.y, a.z);
      a.dynamic = foot === 2;
      if (foot) return false;
      a.airUntil = now - 100;
      a.airTop = a.y;
    }
    if (!a.airUntil || now <= a.airUntil) return false;
    const seconds = (now - a.airUntil) / 1000;
    const floor = Math.max(surface.ground(a.x, a.z, a.y, RADIUS), liveFloor(a.x, a.y, a.z));
    const end = Math.max(floor, a.airTop - GRAVITY * seconds * seconds / 2, a.y - 9);
    if (end >= a.y - .005) {
      if (floor >= a.y - .005) {
        a.airUntil = 0;
        a.dynamic = supported(a.x, a.y, a.z) === 2;
      }
      return false;
    }
    let safe = a.y, low = end;
    if (canFall(a, end)) safe = end;
    else for (let i = 0; i < 12; i++) {
      const mid = (safe + low) / 2;
      if (canFall(a, mid)) safe = mid;
      else low = mid;
    }
    if (safe >= a.y - .005) { a.airUntil = 0; return false; }
    const abyss = safe <= -60; // scene-hub.js ABYSS_RESPAWN_Y
    if (abyss) {
      const spawn = spawnPoint(p.id % 8);
      a.x = spawn.x; a.y = 0; a.z = spawn.z; a.yaw = spawn.yaw;
      a.airUntil = a.burn = 0;
      a.armed = now + 500;
    } else {
      a.y = safe;
      const foot = supported(a.x, safe, a.z);
      if (foot) a.airUntil = 0;
      a.dynamic = foot === 2;
    }
    a.ceiling = a.y;
    restore(p);
    correction(p, a, abyss);
    p.poseSeq = (p.poseSeq || 0) + 1;
    room.dirty = true;
    room.scheduleFlush();
    room.saveLater(p);
    return true;
  }
  // Called synchronously as decoded fields land, before any observer can
  // read them. Keep the accepted yaw in the movement codec's signed range.
  function pose(p, input) {
    const a = anchor(p), now = Date.now(), dt = Math.max(0, now - a.at) / 1000;
    if (!p.body) return restore(p);
    const limited = turn(a, p.yaw, now);
    a.at = Math.max(a.at, now);
    // Separate budgets for running, vertical travel (jumps, flight and
    // falls) and turning. Neither latency nor silence banks a teleport.
    a.walk = Math.min(2.4, a.walk + 12 * dt);
    a.rise = Math.min(2.4, a.rise + THRUST * dt);
    a.fall = Math.min(9, (a.fall ?? 1) + 64 * dt);
    const grounded = supported(a.x, a.y, a.z);
    // Jet power is a control request, never an accepted tank reading.
    // All hub Oogas own a pack. Only the accepted cast can shorten its
    // burn and recharge, never a visitor's reported equipment or fuel.
    const gorilla = p.body.startsWith("gorilla:");
    const power = !gorilla && (input?.j & 1) ? input.j >> 1 : 0;
    const tank = gorilla ? 1 : room.cast.tanks.get(p.body.toLowerCase()) ?? 1;
    const prior = a.burn || 0;
    const seconds = 16 * (a.tank ?? tank);
    const powered = prior >= 2 && !gorilla ? Math.min(dt, (a.fuel ?? 1) * seconds / prior) : 0;
    a.fuel = Math.max(0, (a.fuel ?? 1) - prior * dt / seconds);
    if (grounded && a.fuel < .2) a.recovering = true;
    if (grounded && !prior) a.fuel = Math.min(1, a.fuel + dt / (4 * tank));
    if (a.fuel > .2) a.recovering = false;
    a.tank = tank;
    // Charge the preceding interval even on the landing pose. Arriving
    // stops thrust and the observer sees the server's remaining fuel.
    const landed = input?.landmark && arrive(p, a, input.landmark, now);
    a.burn = !landed && !a.recovering && a.fuel > 0 ? power : 0;
    if (input?.j) {
      input.j = gorilla ? 0 : 1 | (a.burn << 1);
      input.f = a.fuel < 1 ? Math.round(100 * a.fuel) : undefined;
    }
    if (landed) return;
    if (grounded || a.ceiling === undefined) a.ceiling = a.y + 3;
    // Reserve the ballistic apex of a double jump or released thrust.
    // Without fresh power the reserve cannot compound on successive poses.
    if (powered) a.ceiling = Math.min(a.y + 3, a.ceiling + powered * THRUST);
    // A request to climb requires something beside the torso within
    // clankers.js WALL_APPROACH. The pose flag alone cannot create a wall.
    const climbing = gorilla && (input?.g?.[0] & 4) &&
      !surface.sweep(a.x, a.y + .45, a.z, a.x, a.y + .45, a.z, 1.2, 1.55);
    if (climbing) a.ceiling = a.y + 3;
    const dx = p.x - a.x, dz = p.z - a.z, dy = p.y - a.y;
    const distance = Math.hypot(dx, dz);
    const moved = distance || dy;
    // A flight as steep as 45 degrees lifts a runner faster than a jet. The
    // walk budget already bounds it, so only flight and jumps spend rise.
    const tread = grounded && dy > 0 && dy <= distance + STRIDE && supported(p.x, p.y, p.z);
    const blocked = moved && (inHQ(p) || distance > a.walk || dy > a.rise && !tread || -dy > a.fall || p.y > a.ceiling ||
      !clear(a, p, grounded));
    if (!blocked) {
      a.walk -= distance;
      if (dy > 0) a.rise -= tread ? 0 : dy;
      else a.fall += dy;
      a.x = p.x; a.y = p.y; a.z = p.z;
    }
    const foot = moved && !blocked ? supported(a.x, a.y, a.z) : grounded;
    a.dynamic = foot === 2;
    if (foot) a.airUntil = 0;
    else {
      if (!a.airUntil || climbing) {
        a.airUntil = now + COAST_MS;
        a.airTop = a.y;
      }
      // Thrust accelerates at 20 m/s² against 9.8 m/s² of gravity.
      // Pulsing the control cannot grant another full jump for free.
      if (powered) a.airUntil = Math.min(now + COAST_MS, a.airUntil + powered * 2000);
      a.airTop = Math.max(a.airTop, a.y);
    }
    restore(p);
    if (blocked || input?.landmark) correction(p, a);
    else if (limited) correction(p, a, false, true);
  }
  function weapon(p, msg) {
    if (!current(p) || !room.motion.assignment(p) || p.travel || p.ko || p.cabinet || !(p.seat?.until > Date.now()) ||
        Date.now() < p.outsideAnchor.armed) return false;
    if (settle(p, Date.now())) return false;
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
    return room.serverProps?.weapon(p, msg) !== false;
  }
  // Leave the original socket intact until the directory acknowledges the
  // snapshot. A retry after a lost upgrade can recover the same landing.
  async function depart(p) {
    if (!p.seat || room.players.get(p.id) !== p || p.seat.until <= Date.now()) return false;
    const { x, y, z, yaw, fuel, recovering, nextTravel } = anchor(p);
    const result = await seatCommand(room.env, { ...p.seat, op: "socketAnchor",
      anchor: [x, y, z, yaw, fuel ?? 1, recovering ? 1 : 0, nextTravel || 0] });
    return result.ok === true;
  }
  return { anchor, place, restore, pose, current, weapon, depart, settle };
}
