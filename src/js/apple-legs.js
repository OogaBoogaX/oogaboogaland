// Leg extension for an articulated shell. Templates share a bounded set of lengths. Only the copy wearing them
// moves its joints. The root follows the hips on foot, while a chair keeps its own hip position.
(() => {
  "use strict";
  const BL = window.BL, forms = new WeakMap();
  const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)");
  // The body supplies its eye line in cells above the pivot. The island sets the standing target.
  const EYE = 1.71, STEPS = 24, DURATION = .8, SIDES = ["L", "R"];
  const eyeOffset = cave => cave.parts.head.position.y + cave.traits.shell.eye * cave.traits.height / 16;
  const between = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const stretch = (source, upper, lower, knee, ankle, fit) => {
    const verts = (source.verts || BL.compactGeometry.storageOf(source).verts).slice();
    // Leave the rings either side of the knee, the cuffs and the whole shoe rigid.
    for (let i = 1; i < verts.length; i += 3) {
      const d = -verts[i];
      verts[i] -= upper * between(d, 0, knee * fit.knee) + lower * between(d, knee + ankle * fit.calfStart, knee + ankle * fit.calfEnd);
    }
    return { ...source, verts };
  };
  const build = (template, lift, fraction = 1) => {
    const p = template.parts, legs = template.traits.shell.legs;
    const form = { lift, fraction, legs, high: {}, normal: {} };
    for (const side of SIDES) {
      const leg = p["leg" + side].skins, shin = p["shin" + side], foot = p["foot" + side];
      const knee = -shin.position.y, ankle = -foot.position.y;
      form.normal[side] = { leg, shin: shin.skins, knee: -knee, ankle: -ankle };
      // At a high counter or on a booster, put more of the extension below the knee so it clears the rail.
      for (const rig of fraction === 1 ? [form, form.high] : [form]) {
        const upper = rig === form ? lift * legs.thigh : Math.min(lift * legs.thigh, legs.seated), lower = lift - upper;
        const thigh = stretch(leg.thigh, upper, 0, knee, ankle, legs);
        rig[side] = {
          leg: { stand: stretch(leg.stand, upper, lower, knee, ankle, legs), thigh, seated: { ...thigh }, ground: { ...thigh } },
          shin: { calf: stretch(shin.skins.calf, 0, lower, 0, ankle, legs) },
          knee: -knee - upper, ankle: -ankle - lower
        };
      }
    }
    return form;
  };
  // Build the in-between lengths once, on the first transition. Newly arrived or possessed copies
  // only need the end pose. Keep every joint and the shoes at the right height even mid-stride.
  const lengths = (t, animate) => {
    let list = forms.get(t);
    if (!list) {
      list = [null];
      list[STEPS] = build(t, Math.max(0, EYE - t.hip - eyeOffset(t)));
      forms.set(t, list);
    }
    if (animate && !list[1]) {
      for (let i = 1; i < STEPS; i++) {
        const x = i / STEPS, fraction = x * x * (3 - 2 * x);
        list[i] = build(t, list[STEPS].lift * fraction, fraction);
      }
    }
    return list;
  };
  const fitLeg = (leg, shin, foot, bands, rig) => {
    const pose = leg.geometry === leg.skins.thigh ? "thigh" : leg.geometry === leg.skins.seated ? "seated"
      : leg.geometry === leg.skins.ground ? "ground" : "stand";
    leg.skins = rig.leg;
    shin.skins = rig.shin;
    leg.geometry = leg.skins[pose];
    shin.geometry = shin.skins.calf;
    shin.position.y = rig.knee;
    foot.position.y = rig.ankle;
    for (let i = 0; i < bands.length; i++) bands[i].position.y = rig.knee;
  };
  const fit = (p, rig) => {
    fitLeg(p.legR, p.shinR, p.footR, p.kneeR, rig.R);
    fitLeg(p.legL, p.shinL, p.footL, p.kneeL, rig.L);
  };
  const seat = (p, high) => {
    const form = p.legR.long;
    if (form && high !== p.legR.highSeat) {
      p.legR.highSeat = high;
      fit(p, high ? form.high : form);
    }
  };
  const apply = (cave, form) => {
    if ((cave.legForm || null) === form) return;
    const t = cave.template, p = cave.parts, on = !!form;
    const delta = (form?.lift || 0) - (cave.legForm?.lift || 0);
    p.legR.long = p.legL.long = form;
    p.legR.highSeat = false;
    fit(p, on ? form : cave.legForm.normal);
    if (!on) p.legR.rotation.y = p.legL.rotation.y = 0;
    cave.legForm = form;
    if (!cave.camp?.seat && cave.baseY !== undefined) cave.root.position.y += delta;
    if (cave.baseY !== undefined) cave.baseY = t.root.position.y + (on ? form.lift : 0);
    cave.hip = t.hip + (on ? form.lift : 0);
    cave.headOffset = t.headOffset + (on ? form.lift : 0);
    if (cave.visualHeight !== undefined) cave.visualHeight += delta;
    else if (cave.bodyHeight !== undefined) cave.bodyHeight += delta;
    if (cave.pet) cave.pet.lift -= delta;
    cave.seatBuild = null;
    cave.seatFwd = undefined;
  };
  const set = (cave, on) => {
    cave.legTime = on ? 1 : 0;
    cave.legDirection = 0;
    apply(cave, on ? lengths(cave.template, false)[STEPS] : null);
  };
  const start = (cave, on) => {
    if (cave.camp?.seat || calm.matches) return set(cave, on);
    lengths(cave.template, true);
    cave.legDirection = on ? 1 : -1;
  };
  const step = (cave, dt) => {
    const t = cave.legTime = Math.max(0, Math.min(1, (cave.legTime || 0) + cave.legDirection * dt / DURATION));
    if (t === 0 || t === 1) cave.legDirection = 0;
    apply(cave, forms.get(cave.template)[Math.round(t * STEPS)]);
  };
  // Fit oversized shoes to the ground. Walk the lower outline
  // from heel to toe once per mesh. Only these corners can touch the floor as it rolls.
  const soles = new WeakMap();
  const outline = mesh => {
    const v = mesh.verts || BL.compactGeometry.storageOf(mesh).verts, points = [];
    let at = 0;
    for (let i = 3; i < v.length; i += 3) {
      if (v[i + 2] < v[at + 2] || v[i + 2] === v[at + 2] && v[i + 1] < v[at + 1]) at = i;
    }
    while (at >= 0) {
      const y = v[at + 1], z = v[at + 2];
      points.push(y, z);
      at = -1;
      let slope = Infinity;
      for (let i = 0; i < v.length; i += 3) {
        const dz = v[i + 2] - z;
        if (dz <= 0) continue;
        const next = (v[i + 1] - y) / dz;
        if (next < slope) { at = i; slope = next; }
      }
    }
    soles.set(mesh, points);
    return points;
  };
  const bottom = (mesh, c, s) => {
    const points = soles.get(mesh) || outline(mesh);
    let low = Infinity;
    for (let i = 0; i < points.length; i += 2) low = Math.min(low, points[i] * c + points[i + 1] * s);
    return low;
  };
  const shoeBottom = (foot, toes, pitch) => {
    const toe = pitch - toes.rotation.x;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    return Math.min(bottom(foot.geometry, c, s),
      toes.position.y * c + toes.position.z * s + bottom(toes.geometry, Math.cos(toe), Math.sin(toe)));
  };
  // Raise the thigh just enough to clear the floor beside a low saddle.
  // Add the same angle at the knee to keep the shin and shoe pointing as before.
  const riderLift = (shin, foot, toes, height, hip, bend, pitch) => {
    const down = height + shoeBottom(foot, toes, pitch) + foot.position.y * Math.cos(hip - bend);
    const limit = down / -shin.position.y;
    return limit < Math.cos(hip) ? Math.acos(Math.max(-1, limit)) - hip : 0;
  };
  // Keep the hip socket fixed. During support, solve the two rigid bones to the rolling
  // shoe, shortening its forward reach if necessary.
  const stride = (leg, knee, shin, foot, toes, hip, bend, pitch, support, clearance, phase, longWalk) => {
    const a = -shin.position.y, b = -foot.position.y;
    let forward = a * Math.sin(hip) + b * Math.sin(hip - bend);
    let rise = 0;
    if (longWalk) {
      // On long legs the short stride's toe-off sent the heel backwards before recovery.
      // Sweep the ankle in one arc. Roll the shoe flat as it passes under the hip and
      // ease off the ball of the foot through the airborne half of the cycle.
      const legs = leg.long.legs, sweep = Math.cos(phase) - legs.sweep;
      const lift = Math.max(0, -Math.sin(phase)) ** 2;
      const tilt = legs.roll * sweep * Math.abs(sweep);
      forward = BL.math.lerp(forward, legs.stride * (a + b) * sweep, longWalk);
      pitch = BL.math.lerp(pitch, tilt, longWalk);
      toes.rotation.x = BL.math.lerp(toes.rotation.x, Math.min(0, tilt) * (1 - lift), longWalk);
      rise = legs.lift * (a + b) * lift;
    }
    const sole = shoeBottom(foot, toes, pitch);
    const floor = a + b - toes.position.y + sole;
    const swing = a * Math.cos(hip) + b * Math.cos(hip - bend);
    const target = swing + (floor - swing) * support - clearance * (1 - support);
    // Stop just shy of a locked knee so the three seam strips retain a nonzero thickness.
    const down = Math.min(floor, a + b - .00001, BL.math.lerp(target, floor - rise, longWalk));
    const limit = Math.sqrt(Math.max(0, (a + b) ** 2 - down * down)) * .995;
    const reach = BL.math.clamp(forward, -limit, limit);
    const flex = Math.acos(BL.math.clamp((down * down + reach * reach - a * a - b * b) / (2 * a * b), -1, 1));
    const angle = Math.atan2(reach, down) + Math.atan2(b * Math.sin(flex), a + b * Math.cos(flex));
    leg.rotation.x = -angle;
    BL.bodyFrameV2.bendKnee(knee, shin, flex);
    foot.rotation.x = angle - flex - pitch;
  };
  // Send the destination even on the first frame of a reversal. A late arrival
  // sees the settled pose. Subsequent changes animate once per copy.
  const extended = cave => cave.legDirection ? cave.legDirection > 0 : !!cave.legForm;
  const remote = (cave, on, seated, dt) => {
    if (cave.legTime === undefined || seated || !cave.root.visible) {
      if (cave.legTime === undefined || cave.legDirection || on !== !!cave.legForm) set(cave, on);
      return;
    }
    if (on !== extended(cave)) start(cave, on);
    if (cave.legDirection) step(cave, dt);
  };
  // Only the picker's copy goes back to ordinary hip height and bone lengths.
  // A seated hip already rests on the chair and the short seated mesh includes the shoe.
  const pickPart = (cave, node, pick) => {
    const p = cave.parts, t = cave.template.parts, leg = p.legR;
    const seated = leg.geometry === leg.skins.seated || leg.geometry === leg.skins.ground;
    if (node === cave.root) {
      if (pick.position === node.position) pick.position = { x: 0, y: 0, z: 0 };
      const pos = node.position;
      pick.position.x = pos.x; pick.position.z = pos.z;
      pick.position.y = pos.y - (seated ? 0 : cave.legForm.lift);
    } else if (node === leg || node === p.legL) {
      const skin = node === leg ? t.legR.skins : t.legL.skins;
      pick.geometry = seated ? (node.geometry === node.skins.ground ? skin.ground : skin.seated)
        : node.geometry === node.skins.thigh ? skin.thigh : skin.stand;
      if (seated) {
        if (pick.rotation === node.rotation) pick.rotation = { x: 0, y: 0, z: 0 };
        pick.rotation.x = -Math.PI / 2;
      } else pick.rotation = node.rotation;
    } else if (node.parent === leg || node.parent === p.legL) {
      const shin = node === p.shinR || node === p.shinL;
      if (shin || node.skins?.band) {
        if (seated) return false;
        const joint = node.parent === leg ? t.shinR : t.shinL;
        pick.position = joint.position;
        if (shin) pick.geometry = joint.skins.calf;
      }
    } else if (node === p.footR || node === p.footL) pick.position = node === p.footR ? t.footR.position : t.footL.position;
    return true;
  };
  BL.appleLegs = { set, seat, start, step, eyeOffset, stride, riderLift, extended, remote, pickPart };
})();
