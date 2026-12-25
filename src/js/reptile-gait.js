// Ground pose for a side-mounted hip, knee and ankle. The joints are read from each clone's own tree.
(() => {
  "use strict";
  const BL = window.BL, { quat } = BL.math;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const neutral = (n) => n && !n.quaternion && !n.rotation.x && !n.rotation.y && !n.rotation.z &&
    n.scale.x === 1 && n.scale.y === 1 && n.scale.z === 1;
  const length = (v) => Math.hypot(v.x, v.y, v.z);
  // Bakes keep the rig but lose the species tag. Only a miniature rig can inherit a hat ride.
  // Measure at attachment, before the wardrobe's size slider scales the pet.
  const sizeOf = (node, traits) => {
    if (node.petSize) return node.petSize;
    const knee = node.legs?.[0]?.children[0], foot = knee?.children[0];
    if (!traits.petRidesHat || !foot || (length(knee.position) + length(foot.position)) * node.scale.y >= 0.3) return "large";
    // Short legs alone do not make a long or broad body fit on the hat.
    const body = node.geometry && BL.scene.boundsOf(node.geometry);
    return body && (body.max[0] - body.min[0]) * node.scale.x < 0.5 && (body.max[2] - body.min[2]) * node.scale.z < 0.5 ? "small" : "large";
  };
  // A live geometry revision can change the sole and bone lengths without replacing a contact.
  const measure = (rig) => {
    for (const l of rig.legs) {
      l.sole = l.foot.geometry ? BL.scene.boundsOf(l.foot.geometry).min[1] : 0;
      l.la = length(l.knee.position); l.lb = length(l.foot.position);
    }
  };
  const create = (node) => {
    if (!node.reptile || node.legs?.length !== 4 || new Set(node.legs).size !== 4 ||
      !(node.scale.x > 0 && node.scale.y > 0 && node.scale.z > 0) || node.rotation.x || node.rotation.z || node.quaternion) return null;
    const legs = [], tail = [], spine = node.spine;
    if (spine && (!Array.isArray(spine) || spine.length !== 3 || new Set(spine).size !== 3 ||
      !spine.every((n) => neutral(n) && !node.legs.includes(n) && n !== node.tail) ||
      spine[0].parent !== node || spine[1].parent !== node || spine[2].parent !== spine[1])) return null;
    for (const hip of node.legs) {
      const knee = hip?.children[0], foot = knee?.children[0];
      const girdle = spine ? spine[legs.length < 2 ? 1 : 0] : null;
      if (hip?.parent !== (girdle || node) || !neutral(hip) || !neutral(knee) || !neutral(foot) ||
        hip.children.length !== 1 || knee.children.length !== 1 || !knee.position.z ||
        Math.min(length(knee.position), length(foot.position)) < 0.025) return null;
      legs.push({ hip, knee, foot, girdle, yaw: 0, sole: 0, la: 0, lb: 0, upper: quat.create(), lower: quat.create(), ankle: quat.create(),
        x: 0, z: 0, y: 0, lift: 0, stance: false, cycle: -1,
        sx: 0, sz: 0, sy: 0, from: 0, settle: -1, fx: 0, fz: 0, fy: 0, fyaw: 0, tx: 0, tz: 0, ty: 0 });
    }
    for (let t = node.tail; t; t = t.children[0]) {
      if (t.parent !== (tail.length ? tail[tail.length - 1] : spine?.[0] || node) || t.children.length > 1 ||
        node.legs.includes(t) || !neutral(t) || tail.length === 8) return null;
      tail.push(t);
    }
    const rig = { legs, tail, spine, motion: 0, steering: 0, tailYaw: new Float64Array(tail.length), inverse: quat.create(), absolute: quat.create(), phase: 0, heading: 0, warm: false, perched: false, idle: 0, rested: false };
    const jaw = spine?.[2].children[0];
    rig.jaw = jaw?.crocJaw ? jaw : null;
    rig.neckZ = spine?.[2].position.z;
    rig.bask = rig.look = rig.alert = rig.cooldown = 0;
    rig.snap = rig.lunge = 0; rig.crowded = false;
    measure(rig);
    return rig;
  };
  // Still this long, a resting reptile squares up a foot left too far from its natural footprint, one step at a time.
  const REST = { after: 0.12, step: 0.24, lift: 0.1, side: 0.12, fore: 0.5 };
  const SPOT = { x: 0, z: 0, y: 0 };
  // A body-frame footprint in the world, with the ground under it.
  const spot = (pet, ch, sh, scale, lx, lz) => {
    SPOT.x = pet.x + ch*lx*scale.x + sh*lz*scale.z;
    SPOT.z = pet.z - sh*lx*scale.x + ch*lz*scale.z;
    const ground = pet.floorAt(SPOT.x, SPOT.z, pet.feet + 0.45);
    SPOT.y = Number.isFinite(ground) && Math.abs(ground-pet.feet) <= 0.45 ? ground : pet.feet;
  };
  const inverse = (out, q) => { out[0] = -q[0]; out[1] = -q[1]; out[2] = -q[2]; out[3] = q[3]; };
  // Shortest rotation from the authored bone vector to the solved bone vector.
  const aim = (q, v, x, y, z) => {
    q[0] = v.y * z - v.z * y; q[1] = v.z * x - v.x * z; q[2] = v.x * y - v.y * x;
    q[3] = length(v) * Math.hypot(x, y, z) + v.x * x + v.y * y + v.z * z;
    if (Math.hypot(q[0], q[1], q[2], q[3]) < 1e-8) {
      if (Math.abs(v.x) > Math.abs(v.y)) { q[0] = -v.z; q[1] = 0; q[2] = v.x; }
      else { q[0] = 0; q[1] = v.z; q[2] = -v.y; }
      q[3] = 0;
    }
    quat.normalize(q);
  };
  // Intersect two spheres at the ankle and hip. The authored elbow/knee chooses the bend plane.
  const solve = (rig, leg, x, y, z) => {
    const a = leg.knee.position, b = leg.foot.position, la = leg.la, lb = leg.lb;
    if (rig.sprawl) {
      // A turn or a sideways step can carry the hip past a planted ankle. Keep
      // the foot outboard in the moving girdle's frame and shorten the stride
      // before the leg straightens and the elbow flips beneath the belly.
      const side = Math.sign(a.x), reach = (la + lb) * .97;
      x = side * clamp(side * x, Math.abs(a.x), Math.abs(a.x + b.x) * 1.12);
      const fore = Math.sqrt(Math.max(0, reach*reach - x*x - y*y));
      z = clamp(z, -fore, fore);
    }
    const radius = Math.max(1e-6, Math.hypot(x, y, z)), d = clamp(radius, Math.abs(la - lb) + 1e-5, la + lb - 1e-5);
    x /= radius; y /= radius; z /= radius;
    const along = (d*d + la*la - lb*lb) / (2*d), bend = Math.sqrt(Math.max(0, la*la - along*along));
    const outward = rig.sprawl ? 1.6 * a.x : a.x;
    const dot = outward*x + a.y*y + a.z*z;
    let px = outward - dot*x, py = a.y - dot*y, pz = a.z - dot*z;
    if (Math.hypot(px, py, pz) < 1e-6) {
      if (Math.abs(y) < 0.9) { px = -z; py = 0; pz = x; }
      else { px = 0; py = -z; pz = y; }
    }
    const k = bend / Math.hypot(px, py, pz);
    const ex = along*x + px*k, ey = along*y + py*k, ez = along*z + pz*k;
    aim(leg.upper, a, ex, ey, ez);
    aim(rig.absolute, b, d*x - ex, d*y - ey, d*z - ez);
    inverse(rig.inverse, leg.upper);
    quat.multiply(leg.lower, rig.inverse, rig.absolute);
    inverse(leg.ankle, rig.absolute);
    leg.hip.quaternion = leg.upper; leg.knee.quaternion = leg.lower; leg.foot.quaternion = leg.ankle;
  };
  const release = (rig, tailBend = null, amount = 0) => {
    if (rig.warm || tailBend || rig.perched) {
      for (let i = 0; i < rig.tail.length; i++) rig.tail[i].rotation.x = tailBend ? tailBend[i] * amount : 0;
      rig.perched = !!tailBend;
    }
    if (!rig.warm) return;
    for (const l of rig.legs) l.hip.quaternion = l.knee.quaternion = l.foot.quaternion = null;
    for (const t of rig.tail) t.rotation.y = 0;
    if (rig.spine) for (const joint of rig.spine) joint.rotation.y = 0;
    if (rig.bask) clearWatch(rig);
    rig.tailYaw.fill(0); rig.steering = rig.motion = rig.idle = 0;
    for (const l of rig.legs) l.settle = -1;
    rig.warm = rig.rested = false;
  };
  // The ground under it moved (a ship's deck, crew.js `DECK`): every planted or stepping foot goes with it.
  const carry = (rig, deck) => {
    if (!rig.warm) return;
    rig.heading += deck.turn;
    for (const l of rig.legs) {
      deck.move(l, "x", "z"); deck.move(l, "fx", "fz"); deck.move(l, "tx", "tz"); deck.slide(l, "sx", "sz");
      l.yaw += deck.turn; l.fyaw += deck.turn;
    }
  };
  const clearWatch = rig => {
    rig.bask = rig.look = rig.alert = rig.cooldown = rig.snap = rig.lunge = 0;
    rig.crowded = false;
    rig.spine[2].rotation.x = 0;
    rig.spine[2].position.z = rig.neckZ;
    if (rig.jaw) rig.jaw.rotation.x = 0;
  };
  // The body stays along the rug. Turn the shoulders a little and let the
  // neck do the rest. Only an approach to the muzzle gets a warning.
  const SNAP_TIME = .36;
  const watch = (cave, rig, dt, rug, visitor) => {
    const pet = cave.pet, h = pet.heading, scale = pet.node.scale.z;
    const chest = rig.spine[1], head = rig.spine[2];
    rig.bask = clamp(rig.bask + (rug ? 1.1 : -3) * dt, 0, 1);
    if (!rig.bask) { clearWatch(rig); return 0; }
    const k = rig.bask * rig.bask * (3 - 2 * rig.bask);
    const shoulder = h + rig.look * .18;
    const x = pet.x + (Math.sin(h) * chest.position.z + Math.sin(shoulder) * head.position.z) * scale;
    const z = pet.z + (Math.cos(h) * chest.position.z + Math.cos(shoulder) * head.position.z) * scale;
    const mx = x + Math.sin(h + rig.look) * 1.13 * scale, mz = z + Math.cos(h + rig.look) * 1.13 * scale;
    const guest = rug && visitor(cave, rug, mx, mz), target = guest || rug?.door;
    const angle = target ? Math.atan2(target.x - x, target.z - z) - h : 0;
    const yaw = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -.83, .83);
    rig.look += (yaw * k - rig.look) * (1 - Math.exp(-6 * dt));
    rig.alert += ((guest ? 1 : 0) - rig.alert) * (1 - Math.exp(-5 * dt));
    const gap = guest ? Math.hypot(guest.x - mx, guest.z - mz) : Infinity;
    rig.cooldown = Math.max(0, rig.cooldown - dt);
    if (gap > 1.25) rig.crowded = false;
    if (gap < .85 && k > .8 && !rig.crowded && !rig.cooldown) {
      rig.crowded = true; rig.snap = SNAP_TIME; rig.cooldown = 2;
    }
    // Raise the snout before dropping the jaw, shut it quickly, then
    // lower it again. No hit, damage or change to the visitor's movement.
    rig.snap = Math.max(0, rig.snap - (rug ? dt : 2 * dt));
    const t = SNAP_TIME - rig.snap;
    const open = clamp(Math.min((t - .02) / .07, (.15 - t) / .045), 0, 1);
    const lift = clamp(Math.min(t / .09, rig.snap / .21), 0, 1);
    // Push forward as the jaws shut, then ease back over the planted feet.
    const push = clamp(Math.min((t - .04) / .11, rig.snap / .21), 0, 1);
    rig.lunge = k * push * push * (3 - 2 * push);
    chest.rotation.y += rig.look * .18;
    head.rotation.y += rig.look * .82;
    const breath = Math.sin(1.8 * pet.wag);
    head.rotation.x = k * (.135 - .22 * rig.alert - .41 * lift + .006 * breath);
    // The joint is at ground level. Keep the throat over the shoulders as the snout lifts.
    head.position.z = rig.neckZ - .36 * Math.sin(head.rotation.x);
    if (rig.jaw) rig.jaw.rotation.x = .46 * open;
    return k * (.144 + .004 * breath) - .05 * rig.lunge;
  };
  const pose = (cave, distance, dt, rug = null, visitor = null) => {
    const pet = cave.pet, rig = pet.reptile, node = pet.node, scale = node.scale;
    const run = pet.runMix, large = node.petSize === "large", h = pet.heading;
    rig.sprawl = large && !!rig.spine;
    const sh = Math.sin(h), ch = Math.cos(h), floor = cave.baseY + pet.feet + pet.lift;
    const reach = rig.legs[0].la + rig.legs[0].lb;
    const stride = reach * (1.30 + 0.40 * run), turn = rig.warm ? Math.atan2(Math.sin(h-rig.heading), Math.cos(h-rig.heading)) : 0;
    const travel = distance / scale.z + Math.abs(turn) * reach;
    // At island speed a full-sized reptile would cycle nine times a second. Limit the beat,
    // shortening ground contact as speed rises so a planted foot stays within reach.
    const cycles = travel / stride, beatStep = Math.min(cycles, dt * (large ? 3.1 + 1.5 * run : 5 + 4 * run));
    const contact = 0.70 - 0.13 * run, duty = large && cycles > 0 ? contact * beatStep / cycles : contact;
    rig.phase += beatStep;
    const beat = rig.phase * 2 * Math.PI;
    const moving = Math.min(1, travel / (dt * reach * 1.5)) * (1 - pet.down);
    rig.motion += (moving - rig.motion) * (1 - Math.exp(-dt * 15));
    rig.steering += (clamp(-turn / dt * 0.11, -0.42, 0.42) - rig.steering) * (1 - Math.exp(-dt * 9));
    let shift = 0;
    if (rig.spine) {
      const [pelvis, chest, neck] = rig.spine;
      // The two girdles rotate against each other. Carry the waist toward the loaded side and steady the muzzle.
      const bend = rig.motion * (large ? 0.15 - 0.06 * run : 0.28 - 0.13 * run);
      pelvis.rotation.y = -bend * Math.cos(beat) + rig.steering * 0.30;
      chest.rotation.y = bend * Math.cos(beat + 0.25) - rig.steering * 0.24;
      neck.rotation.y = -0.77 * chest.rotation.y;
      shift = -reach * (large ? 0.05 : 0.105) * rig.motion * Math.cos(beat + 0.18);
    }
    // Lower the belly to the rug. The leg solver keeps all four
    // soles planted through the descent, breathing and rise.
    const rest = rig.sprawl && (rug || rig.bask) ? watch(cave, rig, dt, rug, visitor) : 0;
    const height = reach * 0.11 * run - Math.max(reach * 0.15 * pet.down, rest);
    let forward = 0;
    if (rig.lunge) {
      shift += .22 * rig.lunge * Math.sin(rig.look);
      forward = .22 * rig.lunge * Math.cos(rig.look);
    }
    node.position.x = pet.x + ch * shift * scale.x + sh * forward * scale.z;
    node.position.z = pet.z - sh * shift * scale.x + ch * forward * scale.z;
    node.position.y = floor + height * scale.y;
    node.rotation.x = node.rotation.z = 0;
    // Resting once nothing has moved for a moment; a swing frozen mid-air carries on from where the foot is.
    rig.idle = rig.warm && travel < dt * 0.02 ? rig.idle + dt : 0;
    const resting = rig.idle > REST.after;
    // Turning hard or stepping across rather than ahead: a planted foot is left out of line with the stride.
    const pivoting = Math.abs(turn) * reach > 0.25 * distance / scale.z || Math.cos(pet.course - h) < 0.9;
    let worst = -1, worstBy = 1, settling = false;
    for (let i = 0; i < 4; i++) {
      const l = rig.legs[i], hip = l.hip.position, a = l.knee.position, b = l.foot.position;
      const phase = rig.phase + ((i === 1 || i === 2) ? 0.5 : 0) + (i < 2 ? 0.19 * (1-run) : 0);
      const cycle = Math.floor(phase), u = phase-cycle, stance = u < duty;
      const swing = stance ? 0 : (u-duty)/(1-duty);
      const arc = swing*swing*(3-2*swing);
      const advance = large ? contact * (stance ? 0.5-u/duty : arc-0.5) : stance ? duty/2-u : -duty/2 + arc - (u-duty);
      const pivot = l.girdle?.position, gx = pivot?.x || 0, gy = pivot?.y || 0, gz = pivot?.z || 0;
      // Aim for the unbent footprint. The leg solves back from that world contact through its moving girdle.
      const lx = gx + hip.x + (a.x + b.x) * (pivot ? 0.85 : 1), lz = gz + hip.z + a.z + b.z;
      if (resting) {
        if (l.settle >= 0) {
          // Lift it, carry it over and set it down flat on its natural footprint.
          l.settle = Math.min(1, l.settle + dt / REST.step);
          const k = l.settle*l.settle*(3-2*l.settle);
          l.x = l.fx + (l.tx-l.fx)*k; l.z = l.fz + (l.tz-l.fz)*k; l.y = l.fy + (l.ty-l.fy)*k;
          l.yaw = l.fyaw + Math.atan2(Math.sin(h-l.fyaw), Math.cos(h-l.fyaw)) * k;
          l.lift = Math.sin(k*Math.PI) ** 2 * reach * REST.lift;
          if (l.settle === 1) l.settle = -1; else settling = true;
        } else {
          l.lift *= Math.max(0, 1-dt*16);
          // How far it lies from its natural footprint, across and along, as a share of what would look stretched.
          const dx = l.x-pet.x, dz = l.z-pet.z;
          const by = Math.max(Math.abs((ch*dx-sh*dz)/scale.x - lx) / (REST.side*reach), Math.abs((sh*dx+ch*dz)/scale.z - lz) / (REST.fore*reach));
          if (by > worstBy) { worstBy = by; worst = i; }
        }
      } else {
        // Moving again: whatever the foot was doing at rest, it goes on from where it stands.
        const resumed = rig.rested || l.settle >= 0;
        l.settle = -1;
        if (!rig.warm || stance && (!l.stance || cycle !== l.cycle)) {
          // Save a world-space contact on touchdown.
          spot(pet, ch, sh, scale, lx, lz + advance * stride);
          l.yaw = h; l.x = SPOT.x; l.z = SPOT.z; l.y = SPOT.y;
        }
        let lift = 0;
        if (!stance) {
          // Swing follows the stride. Setting off from rest, or lifting a foot the body has turned away from, it starts
          // from where the foot stands instead, that offset fading out by touchdown, so the foot never jumps.
          spot(pet, ch, sh, scale, lx, lz + advance * stride);
          if (rig.warm && (resumed || pivoting && (l.stance || cycle !== l.cycle))) { l.sx = l.x-SPOT.x; l.sz = l.z-SPOT.z; l.sy = l.y-SPOT.y; l.from = arc; }
          else if (!rig.warm || l.stance || cycle !== l.cycle) { l.sx = l.sz = l.sy = 0; l.from = 0; }
          const k = l.from < 1 ? clamp((arc-l.from)/(1-l.from), 0, 1) : 1, keep = 1 - k*k*(3-2*k);
          l.yaw = h; l.x = SPOT.x + l.sx*keep; l.z = SPOT.z + l.sz*keep; l.y = SPOT.y + l.sy*keep;
          lift = Math.sin(Math.PI * (l.from > 0 ? k : swing)) ** 2 * reach * (0.14 + 0.11*run);
        }
        l.lift = lift;
      }
      const dx = l.x-pet.x, dz = l.z-pet.z;
      const yaw = l.girdle?.rotation.y || 0, cos = Math.cos(yaw), sin = Math.sin(yaw);
      const x = (ch*dx-sh*dz)/scale.x - shift - gx, z = (sh*dx+ch*dz)/scale.z - forward - gz;
      solve(rig, l, cos*x - sin*z - hip.x,
        -gy-hip.y-l.sole + (l.y-pet.feet)/scale.y - height + l.lift, sin*x + cos*z - hip.z);
      if (rig.spine) {
        // Lift the toes on recovery, then flatten the sole and hold the foot's bearing through stance.
        quat.fromEuler(rig.absolute, -0.26 * Math.sin(Math.PI*swing) * rig.motion, l.yaw-h-yaw, 0);
        quat.multiply(l.ankle, l.ankle, rig.absolute);
      }
      l.stance = stance; l.cycle = cycle;
    }
    if (resting && !settling && worst >= 0) {
      // The foot furthest out of place steps first; the next waits for it to land.
      const l = rig.legs[worst], hip = l.hip.position, a = l.knee.position, b = l.foot.position, pivot = l.girdle?.position;
      spot(pet, ch, sh, scale, (pivot?.x || 0) + hip.x + (a.x + b.x) * (pivot ? 0.85 : 1), (pivot?.z || 0) + hip.z + a.z + b.z);
      l.fx = l.x; l.fz = l.z; l.fy = l.y; l.fyaw = l.yaw; l.tx = SPOT.x; l.tz = SPOT.z; l.ty = SPOT.y; l.settle = 0;
    }
    rig.rested = resting;
    // Each station chases a heading in body space. Phase delay travels to the tip even on a straight path.
    // Subtract the parent's heading to get a joint angle without accumulating a bend at every hinge.
    let parentYaw = rig.spine ? rig.spine[0].rotation.y : 0;
    for (let i = 0; i < rig.tail.length; i++) {
      const t = rig.tail[i], along = (i + 1) / rig.tail.length;
      const sweep = -Math.cos(beat - 0.30 - 1.9 * along) * (0.23 + 0.14 * along) * (1 - 0.40 * run);
      const target = sweep * rig.motion + rig.steering * (0.75 + 0.80 * along);
      rig.tailYaw[i] += (target - rig.tailYaw[i]) * (1 - Math.exp(-dt * (30 - 12 * along)));
      t.rotation.y = rig.tailYaw[i] - parentYaw;
      parentYaw = rig.tailYaw[i];
      t.rotation.x = rig.spine && i === 0 ? -Math.atan2(height, reach * 3.4) : 0;
    }
    rig.heading = h; rig.warm = true;
  };
  BL.reptileGait = { sizeOf, create, measure, release, carry, pose };
})();
