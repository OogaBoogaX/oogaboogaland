// Draw a planted operator looking at a world-space target. Restore the body's
// own facing before simulation, so steering, collisions and camera never use it.
(() => {
  "use strict";
  const BL = window.BL, { clamp } = BL.math;
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const create = () => {
    let body = null, target = null, savedYaw, savedPitch, savedTurn, yaw, pitch, applied = false;
    const restore = () => {
      if (!applied) return;
      body.root.rotation.y = savedYaw;
      body.parts.head.rotation.x = savedPitch;
      body.parts.head.rotation.y = savedTurn;
      applied = false;
    };
    const clear = () => { restore(); body = target = null; };
    const pose = (cave, point, dt, sample = null) => {
      const root = cave.root, head = cave.parts.head, p = root.position;
      if (root.quaternion || head.quaternion) { clear(); return; }
      const first = body !== cave || target !== point;
      savedYaw = root.rotation.y; savedPitch = head.rotation.x; savedTurn = head.rotation.y;
      if (first) { yaw = savedYaw; pitch = savedPitch; }
      body = cave; target = point; applied = true;
      const x = point.x-p.x, z = point.z-p.z, d = Math.hypot(x,z);
      // A few centimetres either side of the vertical do not define a new
      // heading. A late observer also needs the held heading at the pole.
      const heading = sample ? sample[13]/100 : d < .08 ? yaw : Math.atan2(x,z);
      const tilt = sample ? sample[14]/100 : -Math.atan2(point.y-p.y-head.position.y,d);
      // Stay inside both lands' close-view pitch ranges. Turn the shorter way.
      const k = 1-Math.exp(-10*dt);
      if (sample && first) { yaw = heading; pitch = tilt; }
      yaw = angle(yaw + clamp(angle(heading-yaw)*k,-5*dt,5*dt));
      pitch += clamp((clamp(tilt,-1.2,1.2)-pitch)*k,-3*dt,3*dt);
      root.rotation.y = yaw;
      head.rotation.x = pitch;
      head.rotation.y = 0;
    };
    return { pose, restore, clear, get active() { return !!body; }, get yaw() { return yaw; }, get pitch() { return pitch; } };
  };
  BL.operatorGaze = { create };
})();
