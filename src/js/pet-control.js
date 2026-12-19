// P drives a companion alone or carries its owner. Both jump together.
// The pet and rider share an orbit or the pet's eyes. In combat the pilot
// keeps the aiming camera and uses the same eye position at full zoom.
(() => {
  "use strict";
  const BL = window.BL, { clamp, lerp } = BL.math;
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const smooth = t => { t = clamp(t, 0, 1); return t*t*(3-2*t); };
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const DECK_SLACK = 0.6;
  let driven = null;
  const sample = visual => driven && driven.visualData === visual ? driven.pet?.drive : null;
  const available = c => c?.pet?.warm && c.pet.node.visible && !c.pet.mode && !c.pet.wrapping
    && (c.pet.mount || !c.hop && !c.hopV) && !c.camp?.seat && !c.grabbedBy && !c.ladder?.plane && !c.health?.stunned && !c.health?.ko;
  // The baked seat is measured from the pet's foot plane in model units. Check the worn size too.
  const rideable = (pet, scale = 1) => {
    const n = pet.node, seat = pet.saddle, sy = n.scale.y * scale, sz = n.scale.z * scale;
    return !!seat && !pet.ride && n.petSize !== "small" && pet.runLength * sz >= .5
      && Number.isFinite(seat.y) && seat.y * sy >= .5 && seat.y * sy <= 1.6
      && Number.isFinite(seat.z) && Math.abs(seat.z * sz) <= .6;
  };
  const mount = c => {
    const pet = c.pet, p = c.root.position, dx = p.x - pet.x, dz = p.z - pet.z;
    const y = p.y - c.baseY, h = c.traits.height;
    if (pet.hold || pet.keeping || Math.hypot(dx, dz) > 3 || Math.abs(y - pet.feet) > .45) return null;
    const clearance = c.bodyHeight + Math.max(0, pet.lift + pet.saddle.y * pet.node.scale.y + .14*h) + .09;
    const floor = pet.ridePath(c, p.x, p.z, y, pet.x, pet.z, clearance + .25*h);
    if (!Number.isFinite(floor) || Math.abs(floor - pet.feet) > .05) return null;
    return { t: 0, off: false, x: p.x, z: p.z, y, yaw: c.root.rotation.y, clearance, scale: pet.node.scale.y,
      side: dx * Math.cos(pet.heading) - dz * Math.sin(pet.heading) < 0 ? -1 : 1 };
  };
  const dismount = c => {
    const pet = c.pet, m = pet.mount;
    if (m.off) return true;
    // Reverse an unfinished hop along its own path. Once seated, try the original flank, then the other.
    if (m.t === 1) {
      const s = Math.sin(pet.heading), co = Math.cos(pet.heading);
      const gap = pet.reach + c.bodyRadius + .18, back = pet.saddle.z * pet.node.scale.z;
      for (let i = 0; i < 2; i++) {
        const side = i ? -m.side : m.side;
        const x = pet.x + side * gap * co + back * s, z = pet.z - side * gap * s + back * co;
        const y = pet.ridePath(c, pet.x, pet.z, pet.feet, x, z, m.clearance + .25*c.traits.height);
        if (!Number.isFinite(y) || Math.abs(pet.feet - y) > .45) continue;
        m.x = x; m.z = z; m.y = y; m.yaw = pet.heading; m.side = side;
        m.off = true;
        return true;
      }
      return false;
    }
    m.off = true;
    return true;
  };
  const create = camera => {
    let owner, pet, near, up, ortho, third = false;
    const stop = () => {
      if (!pet) return;
      BL.scene.hideFromCamera(pet.node, camera, false);
      if (pet.mount) {
        owner.root.poseOffset = null;
        pet.mount = null;
      }
      if (pet.solo?.hop) {
        pet.feet += pet.solo.hop; pet.fall = Math.min(0, pet.solo.hopV); pet.mode = 2;
      }
      pet.solo = pet.drive = null;
      pet.node.rotation.x = pet.restPitch;
      camera.near = near; camera.up = up; camera.orthoMix = ortho;
      if (driven === owner) driven = null;
      owner = pet = null; third = false;
    };
    const start = (c, thirdPerson, ride = false) => {
      if (!available(c)) return false;
      const m = ride && rideable(c.pet) ? mount(c) : null;
      if (ride && !m) return false;
      owner = driven = c;
      pet = c.pet;
      near = camera.near; up = camera.up; ortho = camera.orthoMix;
      pet.mount = m;
      pet.solo = m ? null : { hop: 0, hopV: 0, jumps: 0, clearance: Math.max(.5, pet.lift + pet.eye.y * pet.node.scale.y) };
      third = ride || !!thirdPerson;
      if (!third) BL.scene.hideFromCamera(pet.node, camera, true);
      pet.drive = new Float64Array([pet.x, pet.feet, pet.z, angle(pet.heading), 0]);
      pet.speed = 0;
      return true;
    };
    const turn = (yaw, pitch) => {
      const p = pet.drive;
      p[3] = angle(p[3] + yaw);
      p[4] = clamp(p[4] + pitch, -1.25, 1.25);
    };
    const valid = c => owner === c && pet === c.pet && available(c)
      && (!pet.mount || rideable(pet) && pet.mount.scale === pet.node.scale.y && !pet.hold && !(pet.mount.off && pet.mount.t === 0));
    // `facing` is the third-person camera's forward yaw; first person walks along the pet's own heading.
    const input = (c, axes, dt, facing, aiming = false, x = axes.x, y = axes.y) => {
      if (!pet) return false;
      if (!valid(c)) { stop(); return false; }
      if (pet.mount && (pet.mount.t < 1 || pet.mount.off)) return true;
      if (!third && !aiming) turn(axes.yaw * 2.7 * dt, -axes.pitch * 1.9 * dt);
      const p = pet.drive, f = third || aiming ? facing : p[3], s = Math.sin(f), co = Math.cos(f);
      const walk = BL.pilot.WALK;
      const step = walk.speed * (axes.sprint ? walk.run : 1) * dt / Math.max(1, Math.hypot(x, y));
      const dx = step * (y * s - x * co), dz = step * (y * co + x * s);
      p[0] = pet.x + dx;
      p[2] = pet.z + dz;
      if (aiming && !third) p[3] = angle(facing);
      else if (third && (aiming || dx || dz)) {
        const target = aiming ? facing : Math.atan2(dx, dz);
        p[3] = angle(p[3] + angle(target - p[3]) * (1 - Math.exp(-12 * dt)));
      }
      return true;
    };
    const eyePosition = pos => {
      const node = pet.node, eye = pet.eye, s = Math.sin(pet.heading), co = Math.cos(pet.heading);
      const x = eye.x * node.scale.x, z = eye.z * node.scale.z;
      pos.x = node.position.x + x * co + z * s;
      pos.y = node.position.y + eye.y * node.scale.y;
      pos.z = node.position.z - x * s + z * co;
    };
    // First person places the camera; third person writes the orbit's centre, the pet at eye height, into `out`.
    const view = (c, out) => {
      if (!pet) return false;
      if (!valid(c)) { stop(); return false; }
      const node = pet.node, eye = pet.eye, a = pet.drive, pos = camera.position;
      const s = Math.sin(a[3]), co = Math.cos(a[3]), cp = Math.cos(a[4]);
      camera.near = third ? near : .025; camera.up = null; camera.orthoMix = 0;
      if (third) {
        if (pet.mount) {
          const p = c.root.position, offset = pet.rider;
          out.x = p.x + offset.x; out.y = p.y + offset.y + c.traits.height * .35; out.z = p.z + offset.z;
          return true;
        }
        out.x = node.position.x; out.y = node.position.y + eye.y * node.scale.y; out.z = node.position.z;
        return true;
      }
      eyePosition(pos);
      camera.target.x = pos.x + cp * s;
      camera.target.y = pos.y + Math.sin(a[4]);
      camera.target.z = pos.z + cp * co;
      return true;
    };
    // Zoom moves between the pet's eyes and the orbit. Into the eyes it looks along the pet's heading.
    const setThird = on => {
      if (!pet || third === on || !on && pet.mount && (pet.mount.off || pet.mount.t < 1)) return false;
      third = on;
      BL.scene.hideFromCamera(pet.node, camera, !on);
      pet.drive[4] = 0;
      return true;
    };
    const getOff = () => {
      if (valid(owner)) return dismount(owner);
      stop();
      return true;
    };
    return { start, stop, turn, view, input, setThird, eyePosition, dismount: getOff,
      get mounted() { return !!pet?.mount; }, get active() { return !!pet; }, get third() { return third; } };
  };

  // Spare visual gait codes carry the side and progress. The pet pose itself stays compatible.
  const gait = m => (m.side < 0 ? 1400 : 1600) + Math.round(m.t * 100);
  const rider = (c, t, side) => {
    const pet = c.pet, n = pet.node, root = c.root, p = root.position, h = c.traits.height;
    const offset = pet.rider, seat = pet.saddle, z = seat.z * n.scale.z;
    const cross = smooth((t - .16) / .7), sit = smooth((t - .48) / .5);
    const load = Math.sin(Math.PI * smooth(t / .34)), hop = Math.sin(Math.PI * smooth((t - .14) / .82));
    const swing = Math.sin(Math.PI * smooth((t - .28) / .62));
    const motion = calm?.matches ? 0 : 1;
    // Push off before crossing the spine. The far knee clears it first, then both knees settle.
    offset.x = (n.position.x + z * Math.sin(pet.heading) - pet.x) * cross;
    offset.z = (n.position.z + z * Math.cos(pet.heading) - pet.z) * cross;
    offset.y = (n.position.y + seat.y*n.scale.y + .13*h - p.y) * cross
      + (.29*hop - .055*load) * h * motion;
    root.poseOffset = offset;
    const sway = pet.reptile ? pet.reptile.motion * Math.cos(pet.reptile.phase * 2 * Math.PI) : 0;
    BL.crew.poseRider(c, cross, sit, side, swing * motion, load * motion, sway * motion);
  };
  const carry = (c, dt) => {
    const pet = c.pet, m = pet.mount, root = c.root, p = root.position;
    m.t = clamp(m.t + dt * (m.off ? -1 / .78 : 1 / .92), 0, 1);
    const k = smooth((m.t - .08) / .8);
    p.x = lerp(m.x, pet.x, k); p.z = lerp(m.z, pet.z, k);
    p.y = c.baseY + lerp(m.y, pet.feet, k) + (c.hop || 0);
    root.rotation.y = m.yaw + angle(pet.heading - m.yaw) * smooth(m.t / .72);
    rider(c, m.t, m.side);
    pet.ownX = p.x; pet.ownY = p.y; pet.ownZ = p.z;
    pet.yaw = root.rotation.y;
  };
  const remoteRider = (c, code, mix) => {
    const pet = c.pet, t = code >= 1600 ? code - 1600 : code - 1400;
    pet.remoteRide = !!pet.remote && t >= 0 && t <= 100 && rideable(pet);
    if (!pet.remoteRide) { c.root.poseOffset = null; return; }
    pet.remoteMix = mix;
    pet.remoteMount = c.root.poseOffset !== pet.rider ? t / 100 : lerp(pet.remoteMount, t / 100, mix);
    pet.remoteSide = code >= 1600 ? 1 : -1;
  };

  // Both copies walk through the same posing code. Only the driver's inputs
  // are checked against terrain; peers interpolate the accepted coordinates.
  const update = (cave, dt, ceilingAt) => {
    const p = cave.pet, node = p.node, a = p.drive || p.remote;
    const dx = a[0] - p.x, dz = a[2] - p.z, distance = Math.hypot(dx, dz);
    let moved = 0;
    if (p.drive) {
      // The room's bounds on a position, taken from the middle of the area its Ooga is in (net.js `sendPose`).
      const o = BL.zoneMap.offsetOf(BL.net.state.zone);
      const jump = p.solo || cave, clearance = (p.mount || p.solo).clearance;
      if (p.solo && (jump.hop || jump.hopV)) {
        jump.hopV -= BL.pilot.WALK.gravity * dt;
        jump.hop = Math.max(0, jump.hop + jump.hopV * dt);
        if (ceilingAt) {
          const limit = Math.max(0, ceilingAt(p.x, p.z, p.feet + jump.hop, cave) - p.feet - clearance);
          if (jump.hop > limit) { jump.hop = limit; jump.hopV = 0; }
        }
        if (!jump.hop) jump.jumps = jump.hopV = 0;
      }
      const rise = jump.hop || 0;
      const floor = distance ? p.ridePath(cave, p.x, p.z, p.feet, a[0], a[2], clearance, rise) : p.feet;
      if (distance && Number.isFinite(floor) && Math.abs(a[0] - o.x) <= 360 && Math.abs(a[2] - o.z) <= 360
        && floor >= -130 && floor <= 100) {
        // A raised rim changes the support height, never the jump arc.
        if (rise || p.feet - floor > BL.pilot.WALK.step) {
          jump.hop = Math.max(0, p.feet + rise - floor);
          if (p.solo && !rise) jump.jumps = 1;
        }
        p.x = a[0]; p.z = a[2]; p.feet = floor; moved = distance;
      }
      a[0] = p.x; a[1] = p.feet; a[2] = p.z;
      p.heading = a[3];
    } else {
      // Aboard a moving ship its sampled place slides over the deck it is carried with: it walks only past that slack.
      const mix = p.remoteRide ? p.remoteMix : (!p.warm || distance > 4 ? 1 : 1 - Math.exp(-18 * dt)) * (p.deck && distance < 4 ? Math.max(0, 1 - DECK_SLACK / (distance || 1)) : 1);
      p.x += dx * mix; p.z += dz * mix; p.feet += (a[1] - p.feet) * (p.deck ? 1 - Math.exp(-18 * dt) : mix);
      p.heading += angle(a[3] - p.heading) * (p.deck ? 1 - Math.exp(-18 * dt) : mix);
      moved = distance * mix;
    }
    p.mode = 0; p.warm = true; p.speed = dt > 0 ? moved / dt : 0;
    p.pack.visible = p.flame.visible = false;
    node.quaternion = null;
    node.position.x = p.x; node.position.y = cave.baseY + p.feet + p.lift; node.position.z = p.z;
    node.rotation.x = p.restPitch - (p.python || p.mount || p.remoteRide ? 0 : a[4] * .2);
    node.rotation.y = p.heading; node.rotation.z = 0;
    if (p.reptile && dt > 0) {
      p.course = moved ? Math.atan2(dx, dz) : p.heading;
      const walk = BL.pilot.WALK;
      p.runMix += (clamp((p.speed / walk.speed - 1) / (walk.run - 1), 0, 1) - p.runMix) * Math.min(1, dt * 9);
      p.down = p.sit = 0;
      BL.reptileGait.pose(cave, moved, dt);
    } else if (node.legs && !p.reptile) {
      const gait = BL.crew.QUAD_GAIT;
      p.step += moved * gait.stride;
      p.wag += dt;
      BL.crew.poseQuadruped(node, 0, 0, Math.sin(p.step) * gait.swing * Math.min(1, p.speed / gait.pace), .2 * Math.sin(p.wag * 7), 0);
    }
    if (p.drive) {
      // Share airborne feet while keeping support for the next ground query.
      const rise = (p.solo || cave).hop || 0;
      node.position.y += rise;
      a[1] += rise;
      if (p.mount) carry(cave, dt);
    } else if (p.remoteRide) rider(cave, p.remoteMount, p.remoteSide);
  };
  BL.petControl = { create, update, sample, rideable, gait, remoteRider };
})();
