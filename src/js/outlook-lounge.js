// Move the solid, seat and stand-up point together. The room decides claims and
// simulates the tow from the player's normal poses. Solo uses the same solver.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild, updateLocal } = BL.scene;
  const { quat } = BL.math, chairs = BL.outlookChairs;
  const place = (seat, x, z, ry) => {
    seat.node.position.x = seat.x = x;
    seat.node.position.z = seat.z = z;
    seat.node.rotation.y = seat.ry = ry;
    seat.walkAt.x = x + 1.1 * Math.sin(ry);
    seat.walkAt.z = z + 1.1 * Math.cos(ry);
  };

  // The 13 cm posts have a 2.6 cm bevel. Pivot on the outer edge of the
  // flat sole, so both feet under the held armrest skim the ground.
  const sole = 0.56 + 0.065 - 0.026;
  const ground = seat => {
    const n = seat.node, roll = n.rotation.z;
    const offset = Math.sign(-roll) * sole * (1 - Math.cos(roll));
    n.position.x = seat.x + offset * Math.cos(n.rotation.y);
    n.position.z = seat.z - offset * Math.sin(n.rotation.y);
    n.position.y = seat.floor + sole * Math.abs(Math.sin(roll));
  };
  const frame = quat.create(), turn = quat.create(), wrist = quat.create();
  const target = new Float64Array(3);
  const pull = (seat, cave) => {
    const { armL, forearmL, fingersL } = cave.parts, root = cave.root;
    const { node, grip } = seat, shoulder = armL.position;
    const rail = Math.sign(grip), r = node.rotation;
    const tilt = BL.math.clamp(0.19 + (cave.baseY + shoulder.y - 0.73) * 0.26, 0.18, 0.35);
    r.y = seat.ry + seat.swing * (1 - seat.lift);
    r.z = -rail * seat.lift * tilt;
    ground(seat);
    // A jump carries the held rail with the hand. The shared floor pose
    // stays horizontal, including when the player releases in mid-air.
    node.position.y += Math.max(0, root.position.y - cave.baseY - seat.floor);
    quat.fromEuler(turn, 0, r.y, r.z);
    // The off hand closes across the side rail, clear of the back and both ends.
    quat.rotateVec(target, turn, rail * 0.56, 0.855 + 0.35 * cave.fist.palm, -rail * 0.2);

    // Measure from the posed shoulder, including the walk's lean. Slide the
    // raised chair just far enough to keep the elbow bent within its reach.
    updateLocal(armL);
    const m = armL.local, c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y);
    const dx = node.position.x - root.position.x + target[0] - c * m[12] - s * m[14];
    const dy = node.position.y - root.position.y + target[1] - m[13];
    const dz = node.position.z - root.position.z + target[2] + s * m[12] - c * m[14];
    const reach = (Math.hypot(cave.elbow.y, cave.elbow.z) + cave.elbow.length) * cave.armScale * 0.96;
    const k = Math.min(1, Math.sqrt(Math.max(0, reach * reach - dy * dy)) / Math.max(0.001, Math.hypot(dx, dz)));
    // Reach out while the chair swings into line. Pulling it under the player
    // before the rail arrives would put the backrest under their feet.
    const slack = (k - 1) * (1 - Math.abs(Math.sin(r.y - seat.ry)));
    node.position.x += slack * dx;
    node.position.z += slack * dz;

    // Undo the body pose for the arm solver, then undo the solved forearm
    // rotation for the hand. Local +Z is the palm and faces down into the oak.
    quat.fromEuler(frame, armL.poseTip, root.rotation.y, armL.poseLean);
    quat.fromEuler(wrist, 0, armL.poseYaw, 0);
    quat.multiply(frame, frame, wrist);
    quat.fromEuler(wrist, Math.PI / 2, grip, 0);
    quat.multiply(wrist, turn, wrist);
    frame[0] *= -1; frame[1] *= -1; frame[2] *= -1;
    quat.rotateVec(target, frame, dx * k, dy, dz * k);
    BL.crew.reachArm(cave, armL, forearmL, cave.reachL,
      shoulder.x + target[0], shoulder.y + target[1], shoulder.z + target[2], 1, 0.6, -0.3);
    quat.multiply(wrist, frame, wrist);
    quat.fromEuler(turn, forearmL.rotation.x, 0, 0);
    quat.multiply(turn, armL.quaternion, turn);
    turn[0] *= -1; turn[1] *= -1; turn[2] *= -1;
    quat.multiply(fingersL.quaternion, turn, wrist);
    if (fingersL.skins) fingersL.geometry = fingersL.skins.closed || fingersL.skins.fist;
  };

  const create = (root, placed, solids, seats, flushPose) => {
    const solo = chairs.create(), net = BL.net;
    const list = chairs.homes.map(({ x, z, ry, floor }, i) => {
      const node = createNode({ geometry: BL.headquartersModels.loungeChair(floor === -23.5 ? 1 : 0) });
      node.position.y = floor;
      addChild(root, node);
      placed.push(node);
      solids.add(node);
      const seat = { i, kind: "chair", node, y: floor + BL.headquartersModels.seatHeight, floor, sitter: null,
        seatFront: 0.41, frontClearance: 0.16, walkAt: {}, lift: 0, swing: 0, actor: null };
      place(seat, x, z, ry);
      seats.push(seat);
      return seat;
    });
    let visitor = null, mine = null, pending = null, actor = null, live = null, dragging = false, clock = 0;
    const blocked = home => {
      const body = visitor;
      if (!body) return false;
      const p = body.root.position;
      return Math.abs(p.y - body.baseY - home.floor) < 1.6 && Math.hypot(p.x - home.x, p.z - home.z) < 1.25;
    };
    const drop = () => {
      const seat = mine || pending;
      if (!seat) return;
      if (live && live === net.outlook) { flushPose(); net.chairAction(seat.i, "drop"); }
      else chairs.release(solo[seat.i], clock);
      if (seat.actor) seat.actor.pullingChair = null;
      dragging = false;
      seat.actor = mine = pending = actor = null;
    };
    const request = (seat, player, mode, crew) => {
      if (pending || mine || seat.busy) return;
      const p = player.root.position;
      if (live) {
        flushPose();
        net.chairAction(seat.i, mode);
        pending = seat;
      } else {
        if (!chairs.take(solo[seat.i], 1, mode, p.x, p.y - player.baseY, p.z, solo)) return;
        mine = seat;
        if (mode === "sit" && !crew.sitPlayer(seat)) { drop(); return; }
      }
      actor = player;
      dragging = mode === "drag";
    };
    const grab = (player, repeat, orbit) => {
      if (mine || pending) {
        if (player?.camp.seat) return false;
        if (!repeat) drop();
        return true;
      }
      if (!player || player.camp.seat || player.hop > 0.03 || player.hopV > 0 || player.health.stunned ||
          player.camp.burning || player.camp.rolling || player.bedTravel.mode || player.grabbedBy) return false;
      const p = player.root.position;
      let nearest = null, distance = 1.5;
      for (const seat of list) {
        if (Math.abs(p.y - player.baseY - seat.floor) > 0.12) continue;
        const d = Math.hypot(p.x - seat.x, p.z - seat.z);
        if (d < distance) { nearest = seat; distance = d; }
      }
      if (!nearest) return false;
      if (!repeat && !nearest.sitter) {
        request(nearest, player, "drag");
        if (dragging) {
          // Forward should immediately pull away, even when facing the chair at pickup.
          const yaw = Math.atan2(p.x - nearest.x, p.z - nearest.z);
          player.root.rotation.y = yaw;
          orbit.yaw = orbit.tYaw = yaw + Math.PI;
        }
      }
      return true;
    };
    const predicted = { x: 0, z: 0, ry: 0 };
    // Swap once on a sharp reversal of movement. Leave the orbit alone so
    // holding the same key keeps pulling in the new direction.
    const turnTow = (flying, dx, dz, clearStep) => {
      if (!mine) return false;
      const p = actor.root.position, x = mine.x, z = mine.z;
      const fx = p.x - x, fz = p.z - z;
      if (dx * fx + dz * fz >= -0.5 * Math.hypot(dx, dz) * mine.length) return true;
      const states = live ? live.seats : solo, yaw = Math.atan2(-fx, -fz);
      // Near a wall the player can fit where the chair cannot. In that
      // case pivot about the chair and step clear on the opposite side.
      let tx = x, tz = z;
      if (!chairs.reverse(mine, states, tx, tz, yaw, predicted)) {
        tx -= fx; tz -= fz;
        if (!chairs.reverse(mine, states, tx, tz, yaw, predicted)) return false;
      }
      if (!clearStep(actor, flying, p.x, p.z, tx, tz)) return false;
      p.x = tx; p.z = tz;
      actor.root.rotation.y = yaw;
      mine.swing = 0;
      place(mine, predicted.x, predicted.z, predicted.ry);
      if (live) flushPose();
      else Object.assign(states[mine.i], predicted);
      return true;
    };
    // Reject the step rather than dropping the armrest at a bay edge. Use
    // the same test for the slide alternatives and movement while airborne.
    const canTow = (x, z) => {
      if (pending) return false;
      const states = live ? live.seats : solo;
      return chairs.tow(mine, states, x, z, predicted);
    };
    // Finalise the tow after walking and camera steering, before sending the
    // pose. The room still owns the release position and the other players' views.
    const follow = () => {
      if (!dragging) return;
      const seat = mine || pending, p = actor.root.position;
      if (mine) {
        const states = live ? live.seats : solo, state = states[mine.i], out = live ? predicted : state;
        if (!live && chairs.departed(state, p.x, p.y - actor.baseY, p.z)) return drop();
        if (chairs.tow(seat, states, p.x, p.z, out)) place(seat, out.x, out.z, out.ry);
      }
      actor.root.rotation.y = Math.atan2(p.x - seat.x, p.z - seat.z);
    };
    const update = (dt, player, crew, remotes) => {
      visitor = player;
      clock += dt * 1000;
      const changed = live !== net.outlook;
      if (changed) {
        drop();
        live = net.outlook;
      }
      const states = live ? live.seats : solo, self = live ? net.state.selfId : 1;
      if (pending && live.refused === pending.i) { pending = actor = null; dragging = false; }
      if (actor && (actor !== player || player.health.stunned || player.grabbedBy || player.camp.burning)) drop();
      if (mine && (states[mine.i].owner !== self || (states[mine.i].mode === "sit") !== (player.camp.seat === mine))) drop();
      // A hidden tab can lose its claim without losing the socket. Stand at the
      // old exit before applying another player's tow. Retry if the exit is blocked.
      if (player?.camp.seat?.kind === "chair" && player.camp.seat !== mine && (live || changed)) crew.standPlayer();
      for (let i = 0; i < list.length; i++) {
        const seat = list[i], state = states[i];
        if (!live && state.returnAt && state.returnAt <= clock) chairs.settle(state, states, clock, blocked);
        if (state.mode === "drag" && !seat.actor) {
          const a = seat.ry - state.ry;
          seat.swing = Math.atan2(Math.sin(a), Math.cos(a));
        }
        if (!(mine === seat && dragging) && (seat.x !== state.x || seat.z !== state.z || seat.ry !== state.ry)) {
          if (live && state.mode === "drag" && state.owner !== self && seat.actor) {
            const k = 1 - Math.exp(-30 * dt), a = state.ry - seat.ry;
            place(seat, seat.x + (state.x - seat.x) * k, seat.z + (state.z - seat.z) * k,
              seat.ry + Math.atan2(Math.sin(a), Math.cos(a)) * k);
          } else place(seat, state.x, state.z, state.ry);
        }
        if (state.owner === self && pending === seat) {
          mine = seat; pending = null;
          if (state.mode === "sit" && !crew.sitPlayer(seat)) drop();
        }
        seat.busy = !!state.owner;
        let body = null;
        if (state.mode === "drag") {
          if (state.owner !== self) body = remotes.body(state.owner);
          else if (mine === seat) body = player;
        }
        if (seat.actor && seat.actor !== body) seat.actor.pullingChair = null;
        seat.actor = body;
        if (body) body.pullingChair = seat.node;
        seat.grip = state.grip;
        seat.length = state.length;
      }
    };
    const pose = dt => {
      for (let i = 0; i < list.length; i++) {
        const seat = list[i], body = seat.actor;
        const held = !!body && body.modelled && body.root.visible;
        if (held) {
          seat.lift = Math.min(1, seat.lift + dt * 5);
          pull(seat, body);
        } else if (seat.lift) {
          const k = Math.min(1, dt * 12 / seat.lift), n = seat.node;
          seat.lift = Math.max(0, seat.lift - dt * 12);
          const x = n.position.x, y = n.position.y, z = n.position.z;
          n.rotation.y = seat.ry;
          n.rotation.z *= 1 - k;
          ground(seat);
          n.position.x += (x - n.position.x) * (1 - k);
          n.position.y += (y - n.position.y) * (1 - k);
          n.position.z += (z - n.position.z) * (1 - k);
        }
      }
    };
    return { grab, request, drop, update, turnTow, canTow, follow, pose, get dragging() { return dragging; } };
  };
  BL.outlookLounge = { create };
})();
