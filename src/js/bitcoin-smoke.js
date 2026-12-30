// Shared casino cigar and gas-mask plume. No poker scene assets are loaded to breathe elsewhere.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene;
  const markFaces = emit => {
    const dx = .01;
    // In the mark's (u, v): u to its right, v up; the room's (x, z) = (u, -v).
    const box = (u0, v0, u1, v1) => emit([[u0 + dx, -v0], [u1 + dx, -v0], [u1 + dx, -v1], [u0 + dx, -v1]]);
    box(-0.13, -0.19, -0.06, 0.19);
    box(-0.06, 0.13, 0, 0.19); box(-0.06, -0.03, 0, 0.07); box(-0.06, -0.19, 0, -0.13);
    for (const u of [-0.105, -0.035]) { box(u - 0.0175, 0.19, u + 0.0175, 0.25); box(u - 0.0175, -0.25, u + 0.0175, -0.19); }
    const bowl = (cv, r0, r1, n) => {
      for (let i = 0; i < n; i++) {
        const t0 = -Math.PI / 2 + i * Math.PI / n, t1 = t0 + Math.PI / n, at = (r, t) => [Math.cos(t) * r + dx, -(cv + Math.sin(t) * r)];
        emit([at(r0, t0), at(r1, t0), at(r1, t1), at(r0, t1)]);
      }
    };
    bowl(0.1, 0.03, 0.09, 8); bowl(-0.08, 0.05, 0.11, 8);
  };
  // ---- cigar smoke ---------------------------------------------------------------------------------------------

  // A smoker's cigar smoke: one fixed-capacity instanced batch of small grey-white puffs (`SMOKE_WISP` rising from the
  // lit end without pause, and one more for each of the B's points), placed in the crowd root's frame from the cigar's tip every frame. Every
  // `SMOKE_CYCLE` seconds the extra puffs leave the tip one after another over `SMOKE_EMIT`, rise as the wisp does and
  // ease, slowly, onto the Bitcoin mark's shape `SMOKE_LIFT` over the tip (`smokeTargets`: the points of a square grid
  // `SMOKE_GRID` apart, in the mark's own units, that lie on the faces of `pokerFloor.mark()`, so the B reads as a
  // dot-matrix letter), hold there till `SMOKE_HOLD`, and drift apart and fade by
  // `SMOKE_GONE`. Every length is in the smoker's own heights (the cigar node's scale), so the mark, about a head's
  // size at `SMOKE_SCALE`, hangs just over the head, soft and see-through (`SMOKE_ALPHA`, its inner points `SMOKE_CORE`
  // more), and holds about two seconds, long enough to catch. The renderer draws opacity as an ordered 4x4 dither by
  // screen pixel, so overlapping puffs cover the same pixels and add nothing: the opacity itself sets how solid the B
  // reads (0.18 kept 3 pixels in 16 and the B vanished; 0.5 drew it as a solid sign). The mark stands upright and turned square to the view (its right
  // along the view's right), so it is never seen from behind and never mirrored. On the lite set (Canvas 2D) only the
  // wisp rises. Nothing allocates.
  const SMOKE_WISP = 12, SMOKE_GRID = 0.03, SMOKE_CYCLE = 10, SMOKE_EMIT0 = 3, SMOKE_EMIT = 1.8, SMOKE_FORM = 6, SMOKE_HOLD = 7.8, SMOKE_GONE = 9.6;
  const WISP_LIFE = 2.6, WISP_RISE = 0.24, SMOKE_LIFT = 1.15, SMOKE_SCALE = 0.72, SMOKE_FAR = 30, SMOKE_ALPHA = 0.36, SMOKE_CORE = 0.12, WISP_ALPHA = 0.3;
  // Each B puff is SMOKE_BLEND times the grid's spacing across (the particle is 0.05 units at scale 1), so neighbours run
  // together into soft smoke rather than dots; while it holds, each drifts SMOKE_DRIFT of the smoker's height.
  const SMOKE_BLEND = 1.3, SMOKE_PUFF = SMOKE_BLEND * SMOKE_GRID * SMOKE_SCALE / 0.05, SMOKE_DRIFT = 0.008;
  const SMOKE_STRIDE = 20;
  // A gas mask breathes on the same `SMOKE_CYCLE`, but shows the mark only every `MASK_EVERY` seconds, or at once when
  // its wearer cues it (`cue`: crew.js `puff`, the B key).
  const MASK_EVERY = 420;
  let targets = null, cores = null;
  // 1 for a target point whose four grid neighbours are all on the mark (the strokes' inner points), else 0.
  const smokeCores = () => {
    if (cores) return cores;
    const T = smokeTargets(), n = T.length / 2, out = new Float32Array(n), near = (u, v) => { for (let k = 0; k < n; k++) if (Math.abs(T[k * 2] - u) < 1e-4 && Math.abs(T[k * 2 + 1] - v) < 1e-4) return true; return false; };
    for (let j = 0; j < n; j++) { const u = T[j * 2], v = T[j * 2 + 1]; out[j] = near(u - SMOKE_GRID, v) && near(u + SMOKE_GRID, v) && near(u, v - SMOKE_GRID) && near(u, v + SMOKE_GRID) ? 1 : 0; }
    return (cores = out);
  };
  // The mark's points in its own (u, v), u to its right and v up (the floor's (x, z) is (u, -v)): a grid from its
  // top left corner, row by row, each point kept when it lies on one of the mark's convex faces.
  const smokeTargets = () => {
    if (targets) return targets;
    const faces = [], out = [];
    markFaces(points => faces.push(points));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of faces) for (const [x,z] of f) {
      x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z);
    }
    const onFace = (x, z) => faces.some(f => {
      let sign = 0;
      for (let k = 0; k < f.length; k++) {
        const a = f[k], b = f[(k+1)%f.length], c = (b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);
        if (Math.abs(c) < 1e-12) continue;
        if (sign && Math.sign(c) !== sign) return false;
        sign = Math.sign(c);
      }
      return true;
    });
    for (let z = z0 + SMOKE_GRID / 2; z < z1; z += SMOKE_GRID) for (let x = x0 + SMOKE_GRID / 2; x < x1; x += SMOKE_GRID) if (onFace(x, z)) out.push(x, -z);
    return (targets = Float32Array.from(out));
  };
  // The tip, and one puff's place, size, spin and opacity handed to `put` (in a typed array, so no number is boxed).
  const TIP = new Float64Array(3), PUFF = new Float64Array(6);
  // Smoke needs the current cigar transform before rendering. Update only its ancestors up to the
  // same table or crowd root used for the pose, leaving sibling meshes to the renderer's pass.
  const updateCigar = (node, poseRoot) => {
    if (!node || !node.visible || (node !== poseRoot && !updateCigar(node.parent, poseRoot))) return false;
    S.updateLocal(node);
    if (node === poseRoot) node.world.set(node.local);
    else BL.math.mat4.multiply(node.world, node.parent.world, node.local);
    return true;
  };
  const create = ({ root, lite = false, seed = 0, tip = 0, filter = false }) => {
    const target = lite ? null : smokeTargets(), core = lite ? null : smokeCores(), SMOKE_B = target ? target.length / 2 : 0, n = SMOKE_WISP + SMOKE_B, data = new Float32Array(n * SMOKE_STRIDE);
    // A geometry of its own: the renderer keeps one record per geometry and draws one batch on it, so smokers sharing
    // the cached particle drew only the last one collected and the rest never showed.
    const geometry = BL.models.box({ w: 0.05, h: 0.05, d: 0.05, color: "#ebe8e3", emissive: 0.45 });
    geometry.castShadow = false;
    const node = S.createNode({ geometry, sightHidden: true, instanceData: data, instanceCount: 0, instanceVersion: 0, fixedInstanceCapacity: true });
    S.addChild(root, node);
    // The upright puffs share a homogeneous row and tint. The other fixed components start at zero.
    for (let i = 0; i < data.length; i += SMOKE_STRIDE) { data[i + 15] = 1; data[i + 16] = 1; }
    const offset = (seed % 1000) / 1000 * SMOKE_CYCLE, every = filter ? MASK_EVERY : SMOKE_CYCLE;
    // The puffs written so far this frame; how far into its showing the mark stood at the last update, and when that
    // showing began; when the last cued one began (-Infinity: none); 1 while a cue waits for the next update.
    const state = new Float64Array(5);
    state[3] = -Infinity;
    // Remember each filter puff's release point and direction. Turning the head or
    // walking away must not drag an old wisp along with the mask.
    const releases = filter ? new Float64Array(SMOKE_WISP * 7) : null;
    const markReleases = filter && target ? new Float64Array(SMOKE_B * 6) : null;
    let emitted = 0;
    let started = Infinity, cycle = -Infinity, plumeX = 0, plumeY = 0, plumeZ = 0, plume = false;
    const reset = () => {
      started = Infinity; cycle = -Infinity; plume = false; emitted = 0; state[4] = 0;
      if (releases) releases.fill(NaN);
    };
    reset();
    const put = () => {
      const x = PUFF[0], y = PUFF[1], z = PUFF[2], s = PUFF[3], spin = PUFF[4], alpha = PUFF[5];
      const o = state[0]++ * SMOKE_STRIDE, c = Math.cos(spin) * s, sn = Math.sin(spin) * s;
      data[o] = c; data[o + 2] = -sn; data[o + 5] = s; data[o + 8] = sn; data[o + 10] = c;
      data[o + 12] = x; data[o + 13] = y; data[o + 14] = z; data[o + 18] = -1 - alpha;
    };
    const hide = () => { if (filter && started !== Infinity) reset(); if (node.instanceCount) { node.instanceCount = 0; node.instanceVersion++; } };
    // From the cigar's node (its tip `CIGAR_TIP` down its length) and the view `eye` ({ position, target }).
    const drawPlume = (elapsed, cigarNode, eye, poseRoot = null, suppress = false) => {
      if (poseRoot && !updateCigar(cigarNode, poseRoot)) { hide(); return; }
      const T = elapsed + offset, w = cigarNode.world;
      if (state[4]) { state[3] = T - SMOKE_EMIT0; state[4] = 0; }
      // The mark shows from the later of its regular start (every `every` seconds) and a cue, and a cued one in the
      // air keeps the stage till it is gone.
      const cued = state[3], regular = T - T % every;
      const start = state[2] = T - cued < SMOKE_GONE || cued > regular ? cued : regular, t = state[1] = T - start;
      if (suppress) { hide(); return; }
      BL.math.mat4.transformPoint(TIP, w, 0, 0, tip);
      const tx = TIP[0], ty = TIP[1], tz = TIP[2], h = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]);
      if (eye && (eye.position.x - tx) ** 2 + (eye.position.z - tz) ** 2 > SMOKE_FAR * SMOKE_FAR) { hide(); return; }
      state[0] = 0;
      for (let i = 0; i < SMOKE_WISP; i++) {
        const age = (T + i * WISP_LIFE / SMOKE_WISP) % WISP_LIFE, k = age / WISP_LIFE, ph = i * 2.39;
        PUFF[0] = tx + Math.sin(age * 2.1 + ph) * 0.05 * k * h; PUFF[1] = ty + age * WISP_RISE * h; PUFF[2] = tz + Math.cos(age * 1.7 + ph) * 0.05 * k * h;
        PUFF[3] = (0.6 + 1.1 * k) * h; PUFF[4] = age + ph; PUFF[5] = WISP_ALPHA * (1 - k) * Math.min(1, age * 5);
        put();
      }
      if (target && t >= SMOKE_EMIT0 && t < SMOKE_GONE) {
        // The mark's right along the view's right, upright.
        const fx = eye ? eye.target.x - eye.position.x : 0, fz = eye ? eye.target.z - eye.position.z : -1, l = Math.sqrt(fx * fx + fz * fz);
        const rx = l > 1e-4 ? -fz / l : 1, rz = l > 1e-4 ? fx / l : 0;
        const cy = ty + SMOKE_LIFT * h, sway = 0.03 * h;
        for (let j = 0; j < SMOKE_B; j++) {
          const born = SMOKE_EMIT0 + j / SMOKE_B * SMOKE_EMIT;
          if (t < born) break;
          const u = target[j * 2] * SMOKE_SCALE * h, v = target[j * 2 + 1] * SMOKE_SCALE * h, ph = j * 1.618;
          const gx = tx + rx * u, gy = cy + v, gz = tz + rz * u;
          // Written straight into `PUFF`: a double held in a `let` that branches assign is boxed.
          const size = SMOKE_PUFF * h * (0.9 + 0.2 * ((j * 7) % 5) / 4);
          const alpha = SMOKE_ALPHA + SMOKE_CORE * core[j];
          PUFF[3] = size; PUFF[4] = ph + t * 0.4; PUFF[5] = alpha;
          if (t < SMOKE_FORM) {
            const a = (t - born) / (SMOKE_FORM - born), e = a * a * (3 - 2 * a), rise = (t - born) * WISP_RISE * h;
            PUFF[0] = tx + (gx - tx) * e + Math.sin(t * 2 + ph) * sway * (1 - e); PUFF[1] = ty + rise + (gy - ty - rise) * e; PUFF[2] = tz + (gz - tz) * e + Math.cos(t * 2 + ph) * sway * (1 - e);
            PUFF[5] = alpha * Math.min(1, (t - born) * 3) * (0.6 + 0.4 * e);
          } else if (t < SMOKE_HOLD) {
            PUFF[0] = gx + Math.sin(t * 1.3 + ph) * SMOKE_DRIFT * h; PUFF[1] = gy + Math.cos(t * 1.1 + ph) * SMOKE_DRIFT * h + (t - SMOKE_FORM) * 0.03 * h; PUFF[2] = gz + Math.cos(t * 0.9 + ph) * SMOKE_DRIFT * h;
          } else {
            const d = (t - SMOKE_HOLD) / (SMOKE_GONE - SMOKE_HOLD);
            PUFF[0] = gx + (rx * u * 0.6 + Math.sin(ph) * 0.05 * h) * d; PUFF[1] = gy + (SMOKE_HOLD - SMOKE_FORM) * 0.03 * h + (v * 0.4 + 0.16 * h) * d; PUFF[2] = gz + (rz * u * 0.6 + Math.cos(ph) * 0.05 * h) * d;
            PUFF[5] = alpha * (1 - d); PUFF[3] = size * (1 + d * 0.8);
          }
          put();
        }
      }
      node.instanceCount = state[0]; node.instanceVersion++;
    };
    // First draw the same wisps and glyph as the cigar. For the mask, move only their
    // origins and paths and omit wisps between breaths. Both use the same material,
    // size, opacity, curl and dissolve. Work in the batch parent's coordinates.
    const mouth = filter ? { world: BL.math.mat4.create() } : null;
    const updateFilter = (elapsed, head, eye, poseRoot, height = 1, level = 2, fade = 1, floorOffset = 0) => {
      if (!level) { drawPlume(elapsed, mouth, eye, null, true); return; }
      if (!updateCigar(head, poseRoot)) { hide(); return; }
      const w = head.world, m = mouth.world;
      m.set(w);
      for (let axis = 0; axis < 3; axis++) {
        m[12 + axis] = w[12 + axis] + height * (.10 * w[4 + axis] + .483 * w[8 + axis]);
        m[axis] *= height; m[4 + axis] *= height; m[8 + axis] *= height;
      }
      drawPlume(elapsed, mouth, eye);
      if (!node.instanceCount) return;
      const T = elapsed + offset, t = state[1], tx = m[12], ty = m[13], tz = m[14];
      if (started === Infinity) started = T;
      const generation = state[2];
      if (t >= SMOKE_EMIT0 && cycle !== generation) {
        cycle = generation; emitted = 0; plume = t < SMOKE_EMIT0 + .3;
        plumeX = tx + .44 * m[8]; plumeY = ty + .44 * m[9]; plumeZ = tz + .44 * m[10];
      }
      if (plume && Math.hypot(tx - plumeX, ty - plumeY, tz - plumeZ) > 1.1 * Math.hypot(m[0], m[1], m[2])) plume = false;
      const p = poseRoot.position, gain = fade * (level === 2 ? 1 : 0.45);
      let count = 0;
      for (let i = 0; i < node.instanceCount; i++) {
        const o = i * SMOKE_STRIDE;
        if (i < SMOKE_WISP) {
          const elapsedWisp = T + i * WISP_LIFE / SMOKE_WISP, age = elapsedWisp % WISP_LIFE;
          const birth = T - age, phase = (birth % SMOKE_CYCLE + SMOKE_CYCLE) % SMOKE_CYCLE, sinceCue = birth - state[3];
          // A cued mark leaves on a breath out of its own.
          const breathingOut = phase < 1.25 || (phase >= SMOKE_EMIT0 && phase < SMOKE_EMIT0 + SMOKE_EMIT) || (phase >= 7 && phase < 8.1)
            || (sinceCue >= SMOKE_EMIT0 && sinceCue < SMOKE_EMIT0 + SMOKE_EMIT);
          if (birth < started || !breathingOut) continue;
          const slot = i * 7, release = Math.floor(elapsedWisp / WISP_LIFE);
          if (release !== releases[slot]) {
            const port = (i + release) % 7, angle = (port - 1) * Math.PI / 3;
            const x = port ? .065 * Math.cos(angle) : 0, y = port ? .065 * Math.sin(angle) : 0;
            releases[slot] = release;
            for (let a = 0; a < 3; a++) {
              releases[slot + 1 + a] = m[12 + a] + x * m[a] + y * m[4 + a];
              releases[slot + 4 + a] = m[8 + a];
            }
          }
          const travel = .39 * (1 - Math.exp(-age * 3.5));
          for (let a = 0; a < 3; a++) data[o + 12 + a] += releases[slot + 1 + a] - m[12 + a] + travel * releases[slot + 4 + a];
        } else {
          if (!plume) break;
          const j = i - SMOKE_WISP, slot = j * 6;
          const born = SMOKE_EMIT0 + j / SMOKE_B * SMOKE_EMIT;
          if (j >= emitted) {
            for (let a = 0; a < 3; a++) { markReleases[slot + a] = m[12 + a]; markReleases[slot + 3 + a] = m[8 + a]; }
            emitted = j + 1;
          }
          const k = Math.min(1, (t - born) / (SMOKE_FORM - born)), blend = k * k * (3 - 2 * k);
          const jet = .26 * (1 - Math.exp(-5 * (t - born)));
          data[o + 12] += (markReleases[slot] - tx + jet * markReleases[slot + 3]) * (1 - blend) + (plumeX - tx) * blend;
          data[o + 13] += (markReleases[slot + 1] - ty + jet * markReleases[slot + 4]) * (1 - blend) + (plumeY - ty) * blend;
          data[o + 14] += (markReleases[slot + 2] - tz + jet * markReleases[slot + 5]) * (1 - blend) + (plumeZ - tz) * blend;
        }
        if (level === 1 && i % 3) continue;
        const dx = data[o + 12] - p.x, dz = data[o + 14] - p.z, edge = Math.abs(data[o + 5]) * 0.036;
        if (dx*dx + dz*dz > (1.5 - edge) ** 2 || data[o + 13] + edge > p.y + 4 - floorOffset) continue;
        data[o + 18] = -1 + (data[o + 18] + 1) * gain;
        if (count !== i) data.copyWithin(count * SMOKE_STRIDE, o, o + SMOKE_STRIDE);
        count++;
      }
      node.instanceCount = count;
    };
    const update = filter ? updateFilter : drawPlume;
    // A mask's mark, now (from the next update), unless one is in the air; the lite set draws none. True when taken.
    const cue = () => {
      if (!filter || !target || !state[4] && plume && cycle === state[2] && state[1] < SMOKE_GONE) return false;
      state[4] = 1;
      return true;
    };
    const dispose = () => { if (node.parent) S.removeChild(node.parent, node); };
    // `t`: how far into the mark's showing the last update stood.
    return { node, update, hide, dispose, cue, capacity: n, get t() { return state[1]; } };
  };

  const breathe = (cave, root, fx, elapsed, awake = true, level = BL.characterPower?.detail ?? 2, fade = 1) => {
    const gear = cave.parts.nativeHeadgear;
    if (fx?.smokeFree || !cave.traits.gasMask || !awake || !cave.root.visible || (gear?.length && !gear[0].visible)) {
      cave.maskBreath?.hide(); return;
    }
    if (!cave.maskBreath) {
      cave.maskBreath = create({ root, lite: fx?.liteSmoke, seed: BL.math.fnv1a(cave.traits.name), filter: true });
      cave.breathBatch = cave.maskBreath.node;
    }
    cave.maskBreath.update(elapsed, cave.parts.head, fx?.camera, cave.root, cave.traits.height, level, fade, cave.baseY);
  };
  BL.bitcoinSmoke = { create, breathe, markFaces, targets: smokeTargets, constants: Object.freeze({ WISP: SMOKE_WISP, get B() { return smokeTargets().length / 2; }, GRID: SMOKE_GRID, CYCLE: SMOKE_CYCLE, FORM: SMOKE_FORM, HOLD: SMOKE_HOLD, GONE: SMOKE_GONE, SCALE: SMOKE_SCALE, LIFT: SMOKE_LIFT, MASK_EVERY }) };
})();
