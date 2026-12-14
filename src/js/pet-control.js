// Only the companion moves. The room continues to use the owner's pose for doors, voice and games.
// Started from first person the camera is the pet's eyes; from a third-person view it orbits behind the pet
// at a chase distance sized to it, the pet left in sight, and look pitch raises the camera instead of the pet's head.
(() => {
  "use strict";
  const BL = window.BL, { clamp } = BL.math;
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  let driven = null;
  const sample = visual => driven && driven.visualData === visual ? driven.pet?.drive : null;
  const available = c => c?.pet?.warm && c.pet.node.visible && !c.pet.mode && !c.pet.wrapping
    && !c.hop && !c.hopV && !c.camp?.seat && !c.grabbedBy && !c.ladder?.plane && !c.health?.stunned && !c.health?.ko;
  const create = camera => {
    let owner, pet, near, up, ortho, hidden, third = false, chase = 0, rise = 0;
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
      chase = clamp(pet.eye.y * pet.node.scale.y * 7, 1.4, 4); rise = .35;
      pet.drive = new Float64Array([pet.x, pet.feet, pet.z, angle(pet.heading), 0]);
      pet.speed = 0;
      return true;
    };
    const turn = (yaw, pitch) => {
      const p = pet.drive;
      p[3] = angle(p[3] + yaw);
      if (third) rise = clamp(rise - pitch, -.15, 1.2);
      else p[4] = clamp(p[4] + pitch, -1.25, 1.25);
    };
    const input = (c, axes, dt) => {
      if (!pet) return false;
      if (owner !== c || pet !== c.pet || !available(c)) { stop(); return false; }
      turn(axes.yaw * 2.7 * dt, -axes.pitch * 1.9 * dt);
      const p = pet.drive, s = Math.sin(p[3]), co = Math.cos(p[3]);
      const step = (axes.sprint ? 6 : 3.6) * dt / Math.max(1, Math.hypot(axes.x, axes.y));
      p[0] = pet.x + step * (axes.y * s - axes.x * co);
      p[2] = pet.z + step * (axes.y * co + axes.x * s);
      return true;
    };
    const view = c => {
      if (!pet) return false;
      if (owner !== c || pet !== c.pet || !available(c)) { stop(); return false; }
      const node = pet.node, eye = pet.eye, a = pet.drive, pos = camera.position;
      const s = Math.sin(a[3]), co = Math.cos(a[3]), cp = Math.cos(a[4]);
      camera.near = third ? near : .025; camera.up = null; camera.orthoMix = 0;
      if (third) {
        const t = camera.target, d = chase * Math.cos(rise);
        t.x = node.position.x; t.y = node.position.y + eye.y * node.scale.y; t.z = node.position.z;
        pos.x = t.x - d * s; pos.y = t.y + chase * Math.sin(rise); pos.z = t.z - d * co;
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
    return { start, stop, turn, view, input, get active() { return !!pet; }, get third() { return third; } };
  };

  // Both copies walk through the same posing code. Only the driver's inputs
  // are checked against terrain; peers interpolate the accepted coordinates.
  const update = (cave, dt, groundAt, walkable) => {
    const p = cave.pet, node = p.node, a = p.drive || p.remote;
    const dx = a[0] - p.x, dz = a[2] - p.z, distance = Math.hypot(dx, dz);
    let moved = 0;
    if (p.drive) {
      const floor = groundAt(a[0], a[2], p.feet + .45, p.feet + .45, cave);
      if (distance && Number.isFinite(floor) && Math.abs(floor - p.feet) <= .45
        && Math.abs(a[0]) <= 360 && Math.abs(a[2]) <= 360 && floor >= -130 && floor <= 100
        && walkable(p.x, p.z, a[0], a[2], p.feet, .5, cave) && walkable(a[0], a[2], a[0], a[2], floor, .5, cave)) {
        p.x = a[0]; p.z = a[2]; p.feet = floor; moved = distance;
      }
      a[0] = p.x; a[1] = p.feet; a[2] = p.z;
      p.heading = a[3];
    } else {
      const mix = !p.warm || distance > 4 ? 1 : 1 - Math.exp(-18 * dt);
      p.x += dx * mix; p.z += dz * mix; p.feet += (a[1] - p.feet) * mix;
      p.heading += angle(a[3] - p.heading) * mix;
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
