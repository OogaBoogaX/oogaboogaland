// Numbered island Rooms only. The same private anchor follows a socket
// across bridges, through hibernation, body changes and venue visits. A venue
// coordinate can never become a muzzle or the start of a walk.
import { SHOT_RANGE, spawnPoint, hqPrivate } from "./protocol.js";
import { seatCommand } from "./socket-home.js";
import { islets } from "./scenery-catalog.gen.js";

const clamp = (v, max) => Math.max(-max, Math.min(v, max));
const TURN = Math.PI * 4;
const STEP = .6; // pilot.js WALK.step
const THRUST = 7; // crew.js JET_RISE
const JET_ACCEL = 20; // crew.js runJet
const RADIUS = .3; // scene-hub.js PLAYER_RADIUS
const STRIDE = .25; // one terrain cell, the shallowest tread
const SLOPE = .12; // the rise of an HQ ramp across RADIUS, as in prop-ground.js opening()
const GRAVITY = 9.8; // pilot.js WALK.gravity
// Two ordinary 4.8 m/s jumps, allowing a second launch near the end
// of the first descent plus two network samples.
const COAST_MS = 2200;
const inHQ = p => hqPrivate(p.x, p.y, p.z);
// The roster holds a zone for 250 ms. Allow that and one pose interval
// on either side of the islet boundary at the fastest accepted pace.
const nearIslet = (p, site) => Math.hypot(p.x - site.x, p.z - site.z) <= site.radius + 4.2;
// The Sphere reconnect can outlast the zone hold. A player still walking
// its deck can reach the approach before the cached pose arrives.
function onPorch(p, site, reconnect) {
  const deck = site.porch;
  if (!deck) return false;
  const x = p.x - site.x, z = p.z - site.z, along = x * deck.sin + z * deck.cos;
  return along >= site.radius && along <= (reconnect ? deck.approach : deck.end) && Math.abs(x * deck.cos - z * deck.sin) <= deck.half;
}

const isletAt = p => Object.keys(islets).find(name => Math.hypot(p.x - islets[name].x, p.z - islets[name].z) <= islets[name].radius) ?? null;
const isletOf = zone => zone === "rainforest-under" ? "rainforest" : Object.hasOwn(islets, zone) ? zone : null;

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
  function restore(p, from) {
    const a = anchor(p);
    if (from) a.turnTarget = null;
    if (from && from !== "outside") {
      const islet = isletOf(from), now = Date.now();
      // The coast left at the door runs on from here.
      if (a.coast !== undefined) a.airUntil = now + a.coast;
      if (islet && p.zone === "between") ashore(p, islet);
      else {
        // Map travel off an islet leaves no crossing to settle the burn it was entered on.
        if (a.left !== undefined) stopBurn(a, a.left);
        a.islet = null;
        a.at = Math.max(a.at, a.left ?? 0);
      }
      a.coast = a.left = undefined;
    }
    p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
  }
  // The page never reports menu travel to an islet, so the anchor may
  // still be where that began. Whoever comes off the islet then starts
  // from its public arrival, never from the page's own coordinates. The
  // time away stays on the anchor's clock for the first return sample.
  function ashore(p, islet) {
    const a = p.outsideAnchor, site = islets[islet];
    a.islet = islet;
    if (nearIslet(a, site) || p.sharedFight || p.duelRec || p.cabinet || p.travel || p.held || p.ko) return;
    const { x, y, z } = site.stop;
    Object.assign(a, { x, y, z, ceiling: y + 3, airUntil: 0, airTop: y, burn: 0, hover: false, dynamic: false, ashore: islet });
  }
  // A venue's return seat keeps the place and not how it was reached. One
  // on an islet counts as its landing until steps have been accepted off it.
  function returned(p, spot, kept) {
    p.outsideAnchor = null;
    return Object.assign(anchor(p, spot), kept, { ashore: isletAt(spot) });
  }
  function stopBurn(a, until) {
    a.fuel = Math.max(0, (a.fuel ?? 1) - (a.burn || 0) * Math.max(0, until - a.at) / (16000 * (a.tank ?? 1)));
    a.burn = 0;
    a.hover = false;
  }
  // Nothing burns the pack while its pilot is elsewhere, and nothing
  // falls. Charge the pack to the moment they leave and hold the rest of
  // the coast for the return. A crossing onto an islet settles there.
  function leave(p, zone) {
    const a = anchor(p), islet = isletOf(zone), now = Date.now();
    if (islet && nearIslet(a, islets[islet])) { a.left = now; return; }
    stopBurn(a, now);
    if (a.airUntil) a.coast = a.airUntil - now;
    a.at = Math.max(a.at, now);
  }
  function matches(p) {
    const a = p.outsideAnchor;
    return !!a && !inHQ(a) && p.x === a.x && p.y === a.y && p.z === a.z && p.yaw === a.yaw;
  }
  // Someone put on an islet's landing (`ashore`) is nowhere to fight or be
  // remembered until their own accepted steps have taken them off it.
  function current(p) {
    return p.zone === "outside" && matches(p) && !p.outsideAnchor.ashore;
  }
  function onDeck(p) {
    return p.zone === "between" && matches(p) && !p.outsideAnchor.ashore && supported(p.x, p.y, p.z) === 1;
  }
  // Older pages ignore turn retries off the mainland. Spend the same
  // turn budget on the Room's snapshots until the last heading is reached.
  function finishTurn(p, now) {
    const a = p.outsideAnchor;
    if (p.zone !== "between" || !p.body || p.held || !matches(p)) {
      a.turnTarget = null;
      return;
    }
    if (turn(a, a.turnTarget, now)) {
      room.dirty = true;
      room.scheduleFlush();
    } else a.turnTarget = null;
    p.yaw = a.yaw;
    p.poseSeq = (p.poseSeq || 0) + 1;
    room.saveLater(p);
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
    a.ashore = null;
    a.at = a.turned = now;
    a.nextTravel = now + 1500;
    a.armed = now + 500;
    a.ceiling = point.y + 3;
    a.burn = 0;
    a.hover = false;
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
  // The hub's glideJetCeiling moves out from under a lip before
  // rising. The diagonal alone can hit rock. Sweep both full legs.
  function glide(a, p) {
    if (hqPrivate(p.x, a.y, p.z) || !surface.sweep(a.x, a.y, a.z, p.x, a.y, p.z, RADIUS, 1.55)) return false;
    if (surface.sweep(p.x, a.y, p.z, p.x, p.y, p.z, RADIUS, 1.55)) return true;
    // A skim can briefly clip a terrain cell. Keep the public body just
    // below it for this sample, within one radius of the pilot's feet.
    const under = Math.max(a.y, p.y - RADIUS);
    if (fits(p.x, p.y, p.z) || hqPrivate(p.x, under, p.z) ||
        !surface.sweep(p.x, a.y, p.z, p.x, under, p.z, RADIUS, 1.55)) return false;
    p.y = under;
    return true;
  }
  // The pilot can slide along either axis around a cliff corner between
  // samples. Sweep both legs at full radius, including the change in height.
  function slide(a, p, x, z) {
    return !hqPrivate(x, p.y, z) && surface.sweep(a.x, a.y, a.z, x, p.y, z, RADIUS, 1.55) &&
      surface.sweep(x, p.y, z, p.x, p.y, p.z, RADIUS, 1.55);
  }
  // An idle player may fall while a crossing is pending. Stop at the
  // public side of the boundary even when there is no solid floor.
  function canFall(a, to) {
    return !hqPrivate(a.x, to, a.z) && surface.sweep(a.x, a.y, a.z, a.x, to, a.z, RADIUS, 1.55);
  }
  // A visit needn't be one continuous flight. Can the pilot have
  // landed at this islet's public arrival, rested, then taken off again?
  // Only the time left after both legs can refill the pack. Both legs
  // must clear the surface, in addition to the usual crossing checks.
  function afterStop(a, p, stop, dt, tank) {
    const arrive = Math.max(Math.hypot(a.x - stop.x, a.z - stop.z) / 12,
      (a.y - stop.y) / 64, (stop.y - a.y) / THRUST);
    const climb = Math.max(0, p.y - stop.y) / THRUST;
    const leave = Math.max(Math.hypot(p.x - stop.x, p.z - stop.z) / 12, climb, (stop.y - p.y) / 64);
    const rest = dt - arrive - leave;
    if (rest <= 0) return -1;
    // A pilot coming up from below must reach the stop on the old
    // charge. The old throttle may already include that thrust.
    const prior = a.burn || 0, up = Math.max(0, stop.y - a.ceiling) / THRUST;
    const spent = (prior * arrive + (prior < 2 ? 2 * up : 0)) / (16 * (a.tank ?? tank));
    if (up && (a.recovering || spent > a.fuel)) return -1;
    const left = Math.max(0, (a.fuel ?? 1) - spent);
    const fuel = Math.min(1, left + rest / (4 * tank));
    if (climb && fuel <= .2 || fuel < climb / (8 * tank) ||
        !clear(a, stop, false) || !clear(stop, p, true)) return -1;
    return fuel - climb / (8 * tank);
  }
  // Movement publication and renewal call this even for an idle client.
  // No separate timer. Sweep down to the first support, including feet
  // partly over a lip. Never go through a roof to the floor beneath it.
  function settle(p, now) {
    const a = p.outsideAnchor;
    if ((p.zone !== "outside" && p.zone !== "between") || !matches(p) || p.held || !p.body || p.cabinet) return false;
    if (a.dynamic) {
      const foot = supported(a.x, a.y, a.z);
      a.dynamic = foot === 2;
      if (foot) return false;
      a.airUntil = now - 100;
      a.airTop = a.y;
    }
    // A parked pet pilot holds position only as long as the remaining
    // tank lasts. The next pose charges this interval once.
    const hover = a.hover ? Math.min(Math.max(0, now - a.at), a.fuel * 16000 * a.tank) : 0;
    if (!a.airUntil || now <= a.airUntil + hover) return false;
    const seconds = (now - a.airUntil - hover) / 1000;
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
      a.ashore = null;
      a.airUntil = a.burn = 0;
      a.hover = false;
      a.turnTarget = null;
      a.armed = now + 500;
    } else {
      a.y = safe;
      const foot = supported(a.x, safe, a.z);
      if (foot) a.airUntil = 0;
      a.dynamic = foot === 2;
    }
    a.ceiling = a.y;
    restore(p);
    if (p.zone === "outside") correction(p, a, abyss);
    p.poseSeq = (p.poseSeq || 0) + 1;
    room.dirty = true;
    room.scheduleFlush();
    room.saveLater(p);
    return true;
  }
  // Called synchronously as decoded fields land, before any observer can
  // read them. Keep the accepted yaw in the movement codec's signed range.
  function pose(p, input) {
    const a = anchor(p), now = Date.now();
    if (!p.body) return restore(p);
    const gorilla = p.body.startsWith("gorilla:");
    const roaming = !gorilla && !p.sharedFight && !p.duelRec && !p.cabinet && !p.held && !p.travel &&
      !p.ko && !p.suite && !a.hover && !input?.pet && !input?.landmark && !a.ashore && !a.islet;
    const limited = turn(a, p.yaw, now);
    a.turnTarget = limited && p.zone === "between" ? p.yaw : null;
    // An islet visit omits poses from the middle of the crossing. Only
    // its first return sample can span that time, and only between two
    // points at the same far end. Never adopt the venue's coordinates.
    const site = a.islet && islets[a.islet];
    const crossing = site && nearIslet(a, site) && (nearIslet(p, site) || onPorch(p, site, p.zone === "outside"));
    a.islet = null;
    const dx = p.x - a.x, dz = p.z - a.z, dy = p.y - a.y;
    const grounded = supported(a.x, a.y, a.z);
    let distance = Math.hypot(dx, dz);
    const moved = distance || dy;
    // Only HQ can mark a flight already in progress at the opening.
    // Limit the gap even if the socket took much longer to reconnect.
    const windowExit = roaming && a.windowAt != null;
    const handoff = crossing || windowExit;
    const elapsed = Math.max(0, windowExit ? Math.min(now - a.windowAt, COAST_MS) : now - a.at);
    if (a.windowAt != null) a.windowAt = undefined;
    // Movement and fuel use the same clock. After a stall, spend the
    // elapsed time over the queued 10 Hz samples. Keep at most six
    // intervals. A longer move needs its whole travel time up front.
    // On takeoff, finish a ground recharge before testing the restart lock.
    const recharged = grounded && !a.burn && a.fuel < 1 && dy > 0;
    let queued = 0;
    if (roaming && moved && !windowExit && !recharged) {
      const interval = Math.max(100, 1000 * distance / 12, 1000 * dy / THRUST, -1000 * dy / 64);
      queued = Math.min(600, Math.max(0, elapsed - interval));
    }
    const dt = (elapsed - queued) / 1000;
    a.at = Math.max(a.at, now - queued);
    a.walk += 12 * dt;
    a.rise += THRUST * dt;
    a.fall = (a.fall ?? 1) + 64 * dt;
    if (!handoff) capTravel(a);
    // Jet power is a control request, never an accepted tank reading.
    // All hub Oogas own a pack. Only the accepted cast can shorten its
    // burn and recharge, never a visitor's reported equipment or fuel.
    const power = !gorilla && (input?.j & 1) ? input.j >> 1 : 0;
    const tank = gorilla ? 1 : room.cast.tanks.get(p.body.toLowerCase()) ?? 1;
    const prior = a.burn || 0;
    const stopped = crossing && !gorilla && (!grounded || prior)
      ? afterStop(a, p, site.stop, dt, tank) : -1;
    const seconds = 16 * (a.tank ?? tank);
    const burning = prior && !gorilla ? Math.min(dt, (a.fuel ?? 1) * seconds / prior) : 0;
    const powered = prior >= 2 ? burning : 0;
    const hovering = a.hover ? burning : 0;
    a.fuel = Math.max(0, (a.fuel ?? 1) - prior * dt / seconds);
    if (grounded && a.fuel < .2) a.recovering = true;
    if (grounded && !prior) {
      // Time needed to jet up from a deck cannot also recharge the pack.
      const rest = handoff && dy > 0 ? Math.max(0, dt - dy / THRUST) : dt;
      a.fuel = Math.min(1, a.fuel + rest / (4 * tank));
    }
    if (a.fuel > .2) a.recovering = false;
    a.tank = tank;
    // Only the mainland accepts landmarks and consumes position corrections.
    // Arriving stops thrust after charging the preceding interval.
    const outside = p.zone === "outside";
    const landed = outside && input?.landmark && arrive(p, a, input.landmark, now);
    if (landed) return reportFuel(input, a, gorilla);
    if (grounded || a.ceiling === undefined) a.ceiling = a.y + 3;
    // In free flight a short burn restores upward momentum as well as
    // gaining height. At speed v, the coasting apex y + v²/(2g) gains
    // v * JET_ACCEL / g per second of thrust. Rise itself is still capped.
    if (powered) a.ceiling += powered * THRUST * (roaming ? JET_ACCEL / GRAVITY : 1);
    // A request to climb requires something beside the torso within
    // clankers.js WALL_APPROACH. The pose flag alone cannot create a wall.
    const climbing = gorilla && (input?.g?.[0] & 4) &&
      !surface.sweep(a.x, a.y + .45, a.z, a.x, a.y + .45, a.z, 1.2, 1.55);
    if (climbing) a.ceiling = a.y + 3;
    // A flight as steep as 45 degrees lifts a runner faster than a jet. The
    // walk budget already bounds it, so only flight and jumps spend rise.
    const tread = grounded && dy > 0 && dy <= distance + STRIDE && supported(p.x, p.y, p.z);
    // A pack can start on an islet or in HQ. Account for the missing thrust
    // from observed height and time, never the visitor's fuel gauge.
    // Don't count the preceding burn twice or charge a rejected move.
    const needed = Math.max(0, p.y - a.ceiling) / THRUST;
    let lift = 0;
    if (handoff && stopped < 0 && !gorilla && !a.recovering) {
      // The first report may come just after release, with the pilot
      // already coasting. A deck landing needs just the climb to its top.
      const landing = supported(p.x, p.y, p.z);
      const climb = landing ? needed : Math.max(0, p.y + 3 - a.ceiling) / THRUST;
      const hold = !grounded && !landing && a.airUntil && now > a.airUntil ? (now - a.airUntil) / 2000 - powered - hovering / 2 : 0;
      // Steering may run alongside thrust. A hover occupies the interval.
      lift = Math.min(dt - powered - hovering, a.fuel * 8 * tank, Math.max(climb, hold));
    }
    let blocked = moved && (inHQ(p) || distance > a.walk || dy > a.rise && !tread || -dy > a.fall ||
      stopped < 0 && needed > lift);
    if (moved && !blocked && !clear(a, p, grounded) &&
        !(roaming && distance && a.y < 0 && dy > 0 && (power >= 2 || powered) && glide(a, p))) {
      // Charge the full path around the corner.
      distance = Math.abs(dx) + Math.abs(dz);
      blocked = outside || !distance || distance > a.walk ||
        !(slide(a, p, p.x, a.z) || slide(a, p, a.x, p.z));
    }
    if (blocked) lift = 0;
    else {
      a.walk -= distance;
      if (dy > 0) a.rise -= tread ? 0 : p.y - a.y;
      else a.fall += dy;
      if (stopped >= 0) {
        a.airUntil = 0;
        a.ceiling = p.y + 3;
        a.fuel = stopped;
        a.recovering = a.fuel < .2 && !!supported(p.x, p.y, p.z);
      } else if (lift) {
        a.fuel = Math.max(0, a.fuel - lift / (8 * tank));
        a.ceiling += lift * THRUST;
      }
      a.x = p.x; a.y = p.y; a.z = p.z;
      if (a.ashore && isletAt(a) !== a.ashore) a.ashore = null;
    }
    if (handoff) capTravel(a);
    a.burn = !a.recovering && a.fuel > 0 ? power : 0;
    a.hover = a.burn === 1 && !!input?.pet;
    reportFuel(input, a, gorilla);
    // The preceding burn ends at this accepted height. Capping at the
    // previous sample cuts the last interval off a jet's coasting apex.
    if (powered || handoff) a.ceiling = Math.min(a.y + 3, a.ceiling);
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
      if (powered || lift || hovering) a.airUntil = Math.min(now + COAST_MS, a.airUntil + (powered + lift) * 2000 + hovering * 1000);
      a.airTop = Math.max(a.airTop, a.y);
    }
    restore(p);
    if (!outside) settle(p, now);
    if (outside && (blocked || input?.landmark)) correction(p, a);
    else if (limited) correction(p, a, false, true);
  }
  function capTravel(a) {
    a.walk = Math.min(2.4, a.walk);
    a.rise = Math.min(2.4, a.rise);
    a.fall = Math.min(9, a.fall);
  }
  function reportFuel(input, a, gorilla) {
    if (!input?.j) return;
    input.j = gorilla ? 0 : 1 | (a.burn << 1);
    input.f = a.fuel < 1 ? Math.round(100 * a.fuel) : undefined;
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
  return { anchor, place, returned, restore, ashore, leave, pose, current, onDeck, weapon, depart, settle, finishTurn };
}
