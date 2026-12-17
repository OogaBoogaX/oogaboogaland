// Only the companion moves. The room continues to use the owner's pose for doors, voice and games.
// Started from first person the camera is the pet's eyes. From a third-person view the pilot keeps its own orbit
// (angle and zoom, shared with the Ooga's) and only moves its centre to the pet (`view`'s out); the pet walks
// relative to that camera and turns to face its way.
(() => {
  "use strict";
  const BL = window.BL, { clamp } = BL.math;
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const DECK_SLACK = 0.6;
  let driven = null;
  const sample = visual => driven && driven.visualData === visual ? driven.pet?.drive : null;
  const available = c => c?.pet?.warm && c.pet.node.visible && !c.pet.mode && !c.pet.wrapping
    && !c.hop && !c.hopV && !c.camp?.seat && !c.grabbedBy && !c.ladder?.plane && !c.health?.stunned && !c.health?.ko;
  const create = camera => {
    let owner, pet, near, up, ortho, hidden, third = false;
    const stop = () => {
      if (!pet) return;
      pet.node.cameraHidden = hidden;
      pet.drive = null;
      pet.node.rotation.x = pet.restPitch;
      camera.near = near; camera.up = up; camera.orthoMix = ortho;
      if (driven === owner) driven = null;
      owner = pet = null; third = false;
    };
    const start = (c, thirdPerson) => {
      if (!available(c)) return false;
      owner = driven = c;
      pet = c.pet;
      near = camera.near; up = camera.up; ortho = camera.orthoMix;
      hidden = pet.node.cameraHidden;
      third = !!thirdPerson;
      if (!third) pet.node.cameraHidden = true;
      pet.drive = new Float64Array([pet.x, pet.feet, pet.z, angle(pet.heading), 0]);
      pet.speed = 0;
      return true;
    };
    const turn = (yaw, pitch) => {
      const p = pet.drive;
      p[3] = angle(p[3] + yaw);
      p[4] = clamp(p[4] + pitch, -1.25, 1.25);
    };
    // `facing` is the third-person camera's forward yaw; first person walks along the pet's own heading.
    const input = (c, axes, dt, facing) => {
      if (!pet) return false;
      if (owner !== c || pet !== c.pet || !available(c)) { stop(); return false; }
      if (!third) turn(axes.yaw * 2.7 * dt, -axes.pitch * 1.9 * dt);
      const p = pet.drive, f = third ? facing : p[3], s = Math.sin(f), co = Math.cos(f);
      const step = (axes.sprint ? 6 : 3.6) * dt / Math.max(1, Math.hypot(axes.x, axes.y));
      const dx = step * (axes.y * s - axes.x * co), dz = step * (axes.y * co + axes.x * s);
      p[0] = pet.x + dx;
      p[2] = pet.z + dz;
      if (third && (dx || dz)) p[3] = angle(p[3] + angle(Math.atan2(dx, dz) - p[3]) * (1 - Math.exp(-12 * dt)));
      return true;
    };
    // First person places the camera; third person writes the orbit's centre, the pet at eye height, into `out`.
    const view = (c, out) => {
      if (!pet) return false;
      if (owner !== c || pet !== c.pet || !available(c)) { stop(); return false; }
      const node = pet.node, eye = pet.eye, a = pet.drive, pos = camera.position;
      const s = Math.sin(a[3]), co = Math.cos(a[3]), cp = Math.cos(a[4]);
      camera.near = third ? near : .025; camera.up = null; camera.orthoMix = 0;
      if (third) {
        out.x = node.position.x; out.y = node.position.y + eye.y * node.scale.y; out.z = node.position.z;
        return true;
      }
      const x = eye.x * node.scale.x, z = eye.z * node.scale.z;
      pos.x = node.position.x + x * co + z * s;
      pos.y = node.position.y + eye.y * node.scale.y;
      pos.z = node.position.z - x * s + z * co;
      camera.target.x = pos.x + cp * s;
      camera.target.y = pos.y + Math.sin(a[4]);
      camera.target.z = pos.z + cp * co;
      return true;
    };
    // Zoom moves between the pet's eyes and the orbit. Into the eyes it looks along the pet's heading.
    const setThird = on => {
      if (!pet || third === on) return false;
      third = on;
      pet.node.cameraHidden = on ? hidden : true;
      pet.drive[4] = 0;
      return true;
    };
    return { start, stop, turn, view, input, setThird, get active() { return !!pet; }, get third() { return third; } };
  };

  // Both copies walk through the same posing code. Only the driver's inputs
  // are checked against terrain; peers interpolate the accepted coordinates.
  const update = (cave, dt, groundAt, walkable) => {
    const p = cave.pet, node = p.node, a = p.drive || p.remote;
    const dx = a[0] - p.x, dz = a[2] - p.z, distance = Math.hypot(dx, dz);
    let moved = 0;
    if (p.drive) {
      // The room's bounds on a position, taken from the middle of the area its Ooga is in (net.js `sendPose`).
      const o = BL.zoneMap.offsetOf(BL.net.state.zone);
      const floor = groundAt(a[0], a[2], p.feet + .45, p.feet + .45, cave);
      if (distance && Number.isFinite(floor) && Math.abs(floor - p.feet) <= .45
        && Math.abs(a[0] - o.x) <= 360 && Math.abs(a[2] - o.z) <= 360 && floor >= -130 && floor <= 100
        && walkable(p.x, p.z, a[0], a[2], p.feet, .5, cave) && walkable(a[0], a[2], a[0], a[2], floor, .5, cave)) {
        p.x = a[0]; p.z = a[2]; p.feet = floor; moved = distance;
      }
      a[0] = p.x; a[1] = p.feet; a[2] = p.z;
      p.heading = a[3];
    } else {
      // Aboard a moving ship its sampled place slides over the deck it is carried with: it walks only past that slack.
      const mix = (!p.warm || distance > 4 ? 1 : 1 - Math.exp(-18 * dt)) * (p.deck && distance < 4 ? Math.max(0, 1 - DECK_SLACK / (distance || 1)) : 1);
      p.x += dx * mix; p.z += dz * mix; p.feet += (a[1] - p.feet) * (p.deck ? 1 - Math.exp(-18 * dt) : mix);
      p.heading += angle(a[3] - p.heading) * (p.deck ? 1 - Math.exp(-18 * dt) : mix);
      moved = distance * mix;
    }
    p.mode = 0; p.warm = true; p.speed = dt > 0 ? moved / dt : 0;
    p.pack.visible = p.flame.visible = false;
    node.quaternion = null;
    node.position.x = p.x; node.position.y = cave.baseY + p.feet + p.lift; node.position.z = p.z;
    node.rotation.x = p.restPitch - (p.python ? 0 : a[4] * .2);
    node.rotation.y = p.heading; node.rotation.z = 0;
    if (node.legs) {
      const gait = BL.crew.QUAD_GAIT;
      p.step += moved * gait.stride;
      p.wag += dt;
      BL.crew.poseQuadruped(node, 0, 0, Math.sin(p.step) * gait.swing * Math.min(1, p.speed / gait.pace), .2 * Math.sin(p.wag * 7), 0);
    }
  };
  BL.petControl = { create, update, sample };
})();
