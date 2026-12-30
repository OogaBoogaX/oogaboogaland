// Tess's round of a place: where she is, and where her one scanning beam lands, at any moment. It is a pure function of the
// room's clock (`net.serverNow`) and the place, so every live player sees her at the same stop at the same instant and
// nothing is sent between them. Her rig is `tess.js`; `hub-guide.js` flies it along this.
//
// Time is cut into slots of SLOT s, a stop each: she flies in, scans what stands there one of its ways, then looks up.
// The stops come round in an order drawn afresh from the round's number. `create({ stops, orbit })` returns `at(seconds,
// out)`, with `orbit` flying round the middle of the place (the island's pile) rather than across it; `pose()` makes the
// `out`. A stop is `{ x, y, z, right, place, scans }`: where she hovers, the way she sways, `place(u, v, out)` putting a
// scan's flat coordinates on the thing itself, and its scans, each `(k, out)` moving the beam's end over it as k goes 0 to 1.
// `island(places)` builds the island's stops from where its things really stand, so a move of one moves her stop with
// it; `patches(works)` makes a small scan of each of a place's work spots.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { clamp, lerp, mulberry32 } = BL.math;
  const TAU = Math.PI * 2;
  // A slot, s, and its last part when she looks up from her work; her pace in flight, m/s, and a flight's bounds, s; and
  // the beat between arriving and scanning.
  const SLOT = 24, LOOK = 2.6, PACE = 6, FLY = [3.5, 12], BEAT = 0.5;
  // Over the island she crosses clear of the meadow's palms, whose crowns reach 6 m, and higher the farther she goes.
  const CRUISE = 7, CRUISE_TOP = 10;

  // Scans. `along` runs a line through its points at an even speed.
  const along = (points) => {
    const ends = [0];
    for (let i = 1; i < points.length; i++) ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    return (k, out) => {
      const d = k * ends[ends.length - 1];
      let i = 1;
      while (i < points.length - 1 && d > ends[i]) i++;
      const a = points[i - 1], b = points[i], n = clamp((d - ends[i - 1]) / (ends[i] - ends[i - 1]), 0, 1);
      out[0] = lerp(a[0], b[0], n); out[1] = lerp(a[1], b[1], n);
    };
  };
  // Scans of a face `w` and `h` to its edges: all the way round its border, then over the inside of it, back and forth in
  // rows, in smaller turns to the middle, or in one long curve crossing itself.
  const faces = (w, h) => {
    const border = [[-w, h], [w, h], [w, -h], [-w, -h], [-w, h]], x = w * 0.8, y = h * 0.6, curve = [];
    for (let i = 0; i <= 32; i++) curve.push([-Math.cos(i / 32 * TAU * 1.5) * x, Math.cos(i / 32 * TAU * 2) * y]);
    return [
      along([...border, [-x, y], [x, y], [x, 0], [-x, 0], [-x, -y], [x, -y]]),
      along([...border, [-x, y], [x, y], [x, -y], [-x, -y], [-x, 0], [0, 0]]),
      along([...border, ...curve])
    ];
  };
  // The outside edge of an upright thing, up its left side, over the top and down its right: how wide it is at each
  // height, from its own mesh.
  const outline = (geometry, inset) => {
    const { verts, faces } = geometry, faceAt = BL.compactGeometry.reader(geometry), STEP = 0.25, wide = [];
    for (let n = 0; n < faces.length; n++) {
      const { i } = faceAt(n);
      let lo = Infinity, hi = -Infinity, x = 0;
      for (const v of i) { lo = Math.min(lo, verts[v * 3 + 1]); hi = Math.max(hi, verts[v * 3 + 1]); x = Math.max(x, Math.abs(verts[v * 3])); }
      for (let b = Math.max(0, Math.ceil(lo / STEP - 0.5)); (b + 0.5) * STEP < hi; b++) wide[b] = Math.max(wide[b] || 0, x);
    }
    const right = [];
    for (let b = 0; b < wide.length; b++) if (wide[b]) right.push([Math.max(0.05, wide[b] - inset), Math.min((b + 0.5) * STEP, wide.length * STEP - inset)]);
    return [...right.map(([x, y]) => [-x, y]), ...right.reverse()];
  };

  // Puts a scan on an upright face at (x, y, z), its front turned `ry` and `lift` metres clear of it.
  const upright = (x, y, z, ry, lift) => {
    const s = Math.sin(ry), c = Math.cos(ry);
    return (u, v, out) => { out.x = x + c * u + s * lift; out.y = y + v; out.z = z - s * u + c * lift; };
  };
  // A stop `off` metres in front of a face, `up` over its foot.
  const facing = (x, y, z, ry, off, up, lift, scans) => ({
    x: x + Math.sin(ry) * off, y: y + up, z: z + Math.cos(ry) * off, right: [Math.cos(ry), -Math.sin(ry)], place: upright(x, y, z, ry, lift), scans
  });

  // Every outline is the thing's own: the open caves' signs and stone frames, the arch over the north pass, the Oogatron, the camp fires and the pile.
  // `mouths` are the terrain's, `rim` a mouth's stone frame and `signOf` the sign's node over one; `gate` is the arch's
  // node, `board` the Oogatron's node, `fires` the camps, and `pile` what `pile.js` shows now: `radius()`, `top()` and its mesh.
  const island = ({ mouths, rim, signOf, gate, board, fires, pile }) => {
    const stops = [];
    for (const m of mouths) {
      const sign = signOf(m), front = BL.scene.boundsOf(sign.geometry).max[2], y = sign.position.y;
      const w = sign.geometry.signWidth / 2 - 0.04, hi = y + sign.geometry.signHeight / 2 - 0.04, lo = 2 * y - hi;
      // Along the middle of the frame's stones, which stand half a metre wide round the way in.
      const { maxX, ceilingY } = rim.geometry.openingBounds, x = maxX + 0.25, top = rim.position.y + ceilingY + 0.25;
      // From the middle of the sign's foot round the sign, down to the middle of the way in's top, and round that; either way about.
      const route = (d) => along([[0, lo], [d * w, lo], [d * w, hi], [-d * w, hi], [-d * w, lo], [0, lo], [0, top], [d * x, top], [d * x, 0.1], [-d * x, 0.1], [-d * x, top], [0, top]]);
      const stop = facing(m.x, m.floorY, m.z, m.ry, 7.5, 3.8, 0, [route(-1), route(1)]);
      const signZ = sign.position.z + front, rimZ = rim.position.z + 0.02, s = Math.sin(m.ry), c = Math.cos(m.ry);
      stop.place = (u, v, out) => {
        const z = lerp(rimZ, signZ, clamp((v - top) / (lo - top), 0, 1));
        out.x = m.x + c * u + s * z; out.y = m.floorY + v; out.z = m.z - s * u + c * z;
      };
      stops.push(stop);
    }
    {
      const p = gate.position, bounds = BL.scene.boundsOf(gate.geometry), top = bounds.max[1], edge = outline(gate.geometry, 0.12);
      stops.push(facing(p.x, p.y, p.z, gate.rotation.y, Math.max(9, top * 1.4), top * 0.6, bounds.max[2], [
        along([...edge, ...edge.slice().reverse()]),
        along([...edge.slice(edge.length / 2), ...edge.slice().reverse(), ...edge.slice(0, edge.length / 2)])
      ]));
    }
    {
      // Its frame bows forward to its ends, and the beam with it.
      const p = board.position, s = board.scale, F = BL.jumbotron.FACE, ry = board.rotation.y, middle = (F.top + F.bottom) / 2 * s.y;
      const stop = facing(p.x, p.y, p.z, ry, 10.5, -0.8, 0, faces((F.x - 0.03) * s.x, (F.top - F.bottom) / 2 * s.y - 0.08));
      stop.place = (u, v, out) => {
        const lift = F.front(u / s.x) * s.z + 0.03;
        out.x = p.x + Math.cos(ry) * u + Math.sin(ry) * lift; out.y = p.y + middle + v; out.z = p.z - Math.sin(ry) * u + Math.cos(ry) * lift;
      };
      stops.push(stop);
    }
    // A fire's ring of stones, round and round from beside it, far enough off that she can look down on it.
    for (const f of fires) {
      const r = Math.hypot(f.x, f.z), rx = -f.z / r, rz = f.x / r;
      stops.push({ x: f.x + rx * 5.2, y: 3.8, z: f.z + rz * 5.2, right: [rx, rz],
        place: (u, v, out) => { out.x = f.x + Math.sin(u) * 0.83; out.y = 0.26 + v; out.z = f.z + Math.cos(u) * 0.83; },
        scans: [(k, out) => { out[0] = k * TAU * 4; out[1] = 0; }, (k, out) => { out[0] = Math.sin(k * TAU) * TAU; out[1] = 0; }] });
    }
    {
      // The heap's outline by height, from its own mesh: how far out it reaches in each band, as a share of its foot.
      const verts = pile.geometry.verts, BANDS = 12, shape = new Float32Array(BANDS + 1);
      let high = 0, wide = 0;
      for (let i = 0; i < verts.length; i += 3) { high = Math.max(high, verts[i + 1]); wide = Math.max(wide, Math.hypot(verts[i], verts[i + 2])); }
      for (let i = 0; i < verts.length; i += 3) {
        const band = Math.round(clamp(verts[i + 1] / high, 0, 1) * BANDS);
        shape[band] = Math.max(shape[band], Math.hypot(verts[i], verts[i + 2]) / wide);
      }
      for (let i = BANDS - 1; i >= 0; i--) shape[i] = Math.max(shape[i], shape[i + 1]);
      const side = Math.PI / 5;
      const stop = { x: 0, y: 0, z: 0, right: [Math.cos(side), -Math.sin(side)],
        place: (u, v, out) => {
          const b = clamp(v, 0, 1) * BANDS, i = Math.min(BANDS - 1, Math.floor(b)), r = lerp(shape[i], shape[i + 1], b - i) * pile.radius();
          out.x = Math.sin(side + u) * r; out.y = 0.2 + v * pile.top(); out.z = Math.cos(side + u) * r;
        },
        // It grows and shrinks, so her place by it does too.
        settle() { const r = Math.max(8, pile.radius() + 4.5); stop.x = Math.sin(side) * r; stop.z = Math.cos(side) * r; stop.y = Math.max(CRUISE, pile.top() * 0.7 + 2); },
        scans: [
          (k, out) => { out[0] = Math.sin(k * TAU * 3) * 1.1; out[1] = k * 0.92; },
          (k, out) => { out[0] = Math.sin(k * TAU * 1.5) * 1.1; out[1] = 0.46 - Math.cos(k * TAU * 2.5) * 0.42; }
        ] };
      stops.push(stop);
    }
    return stops;
  };

  const patches = (works) => works.map(({ at, aim }) => {
    const ry = Math.atan2(at[0] - aim[0], at[2] - aim[2]);
    return { x: at[0], y: at[1], z: at[2], right: [Math.cos(ry), -Math.sin(ry)], place: upright(aim[0], aim[1], aim[2], ry, 0),
      scans: faces(0.8, 0.5) };
  });

  // `stage` is "fly", "scan" or "look" and `k` how far through the flight, or then the scan; `aim` is where her beam lands, at a stop
  // only, not in flight; `flip` marks a flight she turns over in.
  const pose = () => ({ x: 0, y: 0, z: 0, slot: 0, stop: 0, stage: "fly", k: 0, flip: false, aim: { x: 0, y: 0, z: 0 } });

  const create = ({ stops, orbit = false }) => {
    const n = stops.length, order = new Uint8Array(n), uv = [0, 0];
    let round = NaN, before = 0;
    // A round's order, shuffled from its number. Its last stop is never the next round's first: that one swaps its first
    // two, which leaves its own last alone.
    const shuffle = (r) => {
      const rand = mulberry32(r | 0);
      for (let i = 0; i < n; i++) order[i] = i;
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), o = order[i]; order[i] = order[j]; order[j] = o; }
    };
    const draw = (r) => {
      if (r === round) return;
      round = r;
      shuffle(r - 1); before = order[n - 1];
      shuffle(r);
      if (order[0] === before) { order[0] = order[1]; order[1] = before; }
    };
    // How a slot differs from the others: which scan, whether she flips on the way.
    const chance = (slot, salt) => (Math.imul(slot ^ salt, 0x9e3779b1) >>> 12) / 1048576;
    const at = (seconds, out) => {
      const slot = Math.floor(seconds / SLOT), t = seconds - slot * SLOT, r = Math.floor(slot / n), i = slot - r * n;
      draw(r);
      const from = stops[i ? order[i - 1] : before], to = stops[order[i]];
      if (from.settle) from.settle();
      if (to.settle) to.settle();
      // Round the middle, the short way, or straight there; over an arc either way.
      const r0 = Math.hypot(from.x, from.z), r1 = Math.hypot(to.x, to.z), a0 = Math.atan2(from.x, from.z);
      let turn = Math.atan2(to.x, to.z) - a0;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const straight = Math.hypot(to.x - from.x, to.z - from.z), far = orbit ? Math.hypot(turn * (r0 + r1) / 2, r1 - r0) : straight;
      const fly = clamp(far / PACE, FLY[0], FLY[1]), scanFrom = fly + BEAT, scanTo = SLOT - LOOK;
      out.slot = slot; out.stop = order[i];
      out.flip = far > 12 && chance(slot, 0x5f3) < 0.4;
      if (t < fly) {
        const p = t / fly, k = p * p * (3 - 2 * p), arc = Math.sin(k * Math.PI);
        out.stage = "fly"; out.k = p;
        if (orbit) {
          const a = a0 + turn * k, reach = lerp(r0, r1, k) - Math.sin(k * TAU * 1.5) * Math.min(1.2, far * 0.03) * arc;
          out.x = Math.sin(a) * reach; out.z = Math.cos(a) * reach;
          // Up first, then along, then down.
          const up = clamp(Math.min(p, 1 - p) / 0.3, 0, 1), height = Math.max(from.y, to.y, Math.min(CRUISE_TOP, CRUISE + far * 0.05));
          out.y = lerp(lerp(from.y, to.y, k), height, up * up * (3 - 2 * up));
        } else {
          out.x = lerp(from.x, to.x, k); out.z = lerp(from.z, to.z, k);
          // She levels out over the higher of the two, so the way there never dips between them.
          out.y = lerp(from.y, to.y, k) + arc * (Math.abs(to.y - from.y) / 2 + clamp(far * 0.16, 1, 5));
        }
        return out;
      }
      // At the stop she drifts to and fro as she works, still at either end of it.
      const w = t - fly, ease = Math.min(1, w / 2) * Math.min(1, (SLOT - t) / 2), sway = Math.sin(w * 0.55) * 0.9 * ease;
      out.x = to.x + to.right[0] * sway; out.y = to.y + Math.sin(w * 0.8) * 0.3 * ease; out.z = to.z + to.right[1] * sway;
      const looking = t >= scanTo;
      out.stage = looking ? "look" : "scan";
      out.k = clamp((t - scanFrom) / (scanTo - scanFrom), 0, 1);
      to.scans[Math.floor(chance(slot, 0x2b7) * to.scans.length)](out.k, uv);
      to.place(uv[0], uv[1], out.aim);
      return out;
    };
    return { at, stops };
  };
  BL.tessRound = { create, island, patches, pose, SLOT };
})();
