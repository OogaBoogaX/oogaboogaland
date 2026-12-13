(() => {
  "use strict";
  const BL = window.BL, cache = new WeakMap();
  // The authored mesh runs tail to head in 16-sided rings. Split at the base
  // of the neck so a stopped body can hold any wave phase while the head rises.
  const sides = 16, joint = 63, skull = 83, waveCount = 32, liftCount = 32;
  const buildMotion = (original, ride, offset) => {
    const mesh = BL.models.merge(original), v = mesh.verts, start = joint * sides;
    const bodyFaces = mesh.faces.filter(f => f.i.every(i => i < start + sides));
    // Two five-sided, six-ring forks finish this rig. Keep older or custom heads
    // intact if the last vertices are connected to anything else.
    const fork = v.length / 3 - 60;
    const forkFaces = mesh.faces.filter(f => f.i.some(i => i >= fork));
    const flick = forkFaces.length === 50 && forkFaces.every(f => f.i.every(i => i >= fork));
    const end = flick ? fork : v.length / 3;
    const neckFaces = mesh.faces.filter(f => f.i.every(i => i >= start && i < end))
      .map(f => ({ ...f, i: f.i.map(i => i - start) }));
    const shape = (verts, faces) => BL.models.characterGeometry({ verts, faces, lines: [] });
    const rings = [];
    for (let i = 0, s = 0; i <= skull; i++) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < sides; j++) {
        const k = 3 * (i * sides + j);
        x += v[k] / sides; y += v[k + 1] / sides; z += v[k + 2] / sides;
      }
      const prev = rings[i - 1], k = 3 * i * sides;
      const w = Math.hypot(v[k] - x, v[k + 2] - z);
      const ds = prev ? Math.hypot(x - prev.x, y - prev.y, z - prev.z) : 0;
      s += ds;
      rings.push({ x, y, z, w, ds, s });
    }
    // A flatter belly rests on three edges as the wave travels along the spine.
    const belly = .91 * .92;
    const circle = Array.from({ length: sides }, (_, j) => [Math.cos(j * Math.PI / 8), Math.max(-belly, .91 * Math.sin(j * Math.PI / 8))]);
    const base = rings[joint], head = rings[skull], span = head.s - base.s;
    let tongue = null;
    if (flick) {
      const tip = v.slice(3 * fork);
      for (let k = 0; k < tip.length; k += 3) {
        tip[k] -= head.x;
        tip[k + 1] -= head.y;
        tip[k + 2] -= head.z + .28;
      }
      tongue = shape(tip, forkFaces.map(f => ({ ...f, i: f.i.map(i => i - fork) })));
    }
    const waves = [], lifts = [];
    const wave = frame => waves[frame] || (waves[frame] = (() => {
      const phase = frame * 2 * Math.PI / waveCount, verts = [];
      const lead = Math.asin(.068 * 3.36 * .45 * Math.cos(phase));
      let z = .43, x = 0;
      const line = [];
      for (let i = joint; i >= 0; i--) {
        const r = rings[i], d = base.s - r.s;
        const t = Math.min(1, d / .58), ease = t * t * (3 - 2 * t);
        const offset = (.068 + .162 * ease) * Math.sin(phase - 3.36 * (d - .088 * (1 - Math.exp(-d / .16))));
        // Pay for lateral bends with less forward reach. Each link keeps its length.
        if (i < joint) z -= Math.sqrt(Math.max(0, rings[i+1].ds ** 2 - (offset - x) ** 2 - (rings[i+1].y - r.y) ** 2));
        x = offset;
        line[i] = { x, z };
      }
      for (let i = 0; i <= joint; i++) {
        const r = rings[i], p = line[i], a = line[Math.max(0,i-1)], b = line[Math.min(joint,i+1)];
        const yaw = i === joint ? lead : Math.atan2(b.x - a.x, b.z - a.z);
        for (const [u,h] of circle) verts.push(p.x + r.w*u*Math.cos(yaw), r.w*(belly+h), p.z - r.w*u*Math.sin(yaw));
      }
      return { geometry: shape(verts, bodyFaces), x: line[joint].x, lead };
    })());
    const raised = frame => lifts[frame] || (lifts[frame] = (() => {
      const verts = [], lift = frame / liftCount;
      let y = belly * base.w, z = 0;
      const pitch = t => 1.14 * lift * Math.sin(Math.PI * t);
      for (let i = joint; i <= skull; i++) {
        const r = rings[i], t = (r.s - base.s) / span, angle = pitch(t);
        if (i > joint) {
          const mid = pitch(t - .5 * r.ds / span);
          y += r.ds * Math.sin(mid);
          z += r.ds * Math.cos(mid);
        }
        for (const [u,h] of circle) verts.push(r.w*u, y + r.w*h*Math.cos(angle), z - r.w*h*Math.sin(angle));
      }
      // Keep the skull rigid through the neck lift.
      for (let k = (skull+1)*sides*3; k < end*3; k += 3) verts.push(v[k]-head.x, y+v[k+1]-head.y, z+v[k+2]-head.z);
      return { geometry: shape(verts, neckFaces), y, z };
    })());
    let routes;
    return { wave, raised, tongue, routes: () => routes || (routes = travel(mesh, wave(0).geometry.verts, raised(liftCount).geometry.verts, ride, offset, circle)) };
  };
  // Travel along the centre of the posed meshes, with the same markings and
  // distance between the rings as the ground snake. The skull stays rigid.
  const travel = (mesh, ground, neck, ride, offset, circle) => {
    const stride = 3 * sides, headIndex = skull * stride;
    const centre = (v, k) => {
      const p = [0, 0, 0];
      for (let j = 0; j < stride; j++) p[j % 3] += v[k+j] / sides;
      return p;
    };
    const distance = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
    const line = [], wrap = [], width = [], length = [];
    for (let i = 0; i <= skull; i++) {
      const k = i*stride, c = centre(mesh.verts, k);
      const r = i <= joint ? centre(ground, k) : centre(neck, (i-joint)*stride);
      if (i > joint) { const a = r[0], b = r[2], turn = Math.asin(.068 * 3.36 * .45);
        r[0] = a*Math.cos(turn) + b*Math.sin(turn); r[2] = .43 + b*Math.cos(turn) - a*Math.sin(turn); }
      line.push(r.map((x,j) => x + offset[j]));
      wrap.push(centre(ride,k));
      width.push(distance(c,mesh.verts.slice(k,k+3)));
      length.push(i ? length[i-1] + distance(c,centre(mesh.verts,k-stride)) : 0);
    }
    const size = length[skull], pivot = centre(mesh.verts,headIndex);
    const route = (a, via, b, steps) => {
      const points = a.slice(), knots = [a[skull-1],a[skull],...via,b[0],b[1]];
      for (let i = 1; i < knots.length-2; i++) for (let j = i === 1 ? 1 : 0; j < 12; j++) {
        const t = j/12, u = 1-t;
        const [p,q,r,s] = knots.slice(i-1,i+3);
        points.push(q.map((v,k) => v*u*u*(1+2*t) + r[k]*t*t*(1+2*u)
          + .5*t*u*((r[k]-p[k])*u-(s[k]-v)*t)));
      }
      points.push(...b);
      const end = points.length-b.length, arc = [0];
      for (let i=1;i<points.length;i++) arc.push(arc[i-1]+distance(points[i-1],points[i]));
      // Equalize the slightly different sampled lengths at the two ends.
      const delta = size - arc[skull], finish = arc[end] + delta;
      for (let i=0;i<=skull;i++) { arc[i]=length[i]; arc[end+i]=finish+length[i]; }
      for (let i=skull+1;i<end;i++) arc[i] += delta;
      return { points, arc, finish, steps, frames: [] };
    };
    const up = route(line, [[.91,-.09,.32],[.66,-.22,.49],[.35,-.17,.42],[.1,-.13,.34]], wrap, 26);
    const down = route(wrap, [[-.21,.53,.54],[.04,.29,.55],[.23,-.03,.44],[.39,-.38,.41],
      [.78,-.51,.23],[1.27,-.51,-.36],[1.56,-.51,-1.46],[1.49,-.51,-2.18],[1.15,-.51,-2.53],[.83,-.51,-2.56]], line, 42);
    const path = Array.from({length:skull+1},()=>[0,0,0]);
    const make = (r, frame) => {
      if (r.frames[frame]) return r.frames[frame];
      const t = frame / r.steps;
      const start = r.finish * t, p = r.points, arc = r.arc;
      for (let i=0, j=1; i<=skull; i++) {
        const s = start + length[i];
        while (j<arc.length-1 && arc[j]<s) j++;
        const f = (s-arc[j-1])/(arc[j]-arc[j-1]);
        for (let k=0;k<3;k++) path[i][k] = p[j-1][k]+f*(p[j][k]-p[j-1][k]);
        path[i][1] = Math.max(path[i][1], offset[1]+width[i]*.91);
      }
      // Lift from the head. The links still trailing behind the hips hang
      // toward the launch point, drawing in as they leave the ground.
      if (r === up) {
        const lag = Math.min(1.65, 6 * t * t) * Math.max(0, 1 - Math.max(0, t - .38) * 2.4);
        for (let i = skull - 1; i >= 0; i--) {
          const a = path[i], b = path[i+1], reach = length[i+1] - length[i];
          const dx = a[0] - b[0], dz = a[2] - b[2];
          const dy = a[1] - b[1] - lag * Math.max(0, Math.min(1, (.12 - a[1]) * 3));
          const scale = reach / (Math.hypot(dx, dy, dz) || 1);
          a[0] = b[0] + dx * scale; a[1] = b[1] + dy * scale; a[2] = b[2] + dz * scale;
        }
      }
      const v = new Float32Array(mesh.verts.length);
      for (let i=0; i<=skull; i++) {
        const a = path[Math.max(0,i-1)], b = path[Math.min(skull,i+1)], c = path[i];
        const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2];
        const l=Math.hypot(dx,dz)||1, m=Math.hypot(l,dy), co=dz/l, si=dx/l;
        for (let j = 0; j < sides; j++) {
          const k = i * stride + j * 3, x = width[i] * circle[j][0], y = width[i] * circle[j][1];
          const d = -dy * y / m;
          v[k] = c[0] + co*x + si*d;
          v[k+1] = c[1] + l*y/m;
          v[k+2] = c[2] - si*x + co*d;
        }
        if (i === skull) for (let k = headIndex + stride; k < v.length; k += 3) {
          const x = mesh.verts[k]-pivot[0], y = mesh.verts[k+1]-pivot[1], z = mesh.verts[k+2]-pivot[2];
          const d = (l*z - dy*y) / m;
          v[k] = c[0] + co*x + si*d;
          v[k+1] = c[1] + (l*y + dy*z)/m;
          v[k+2] = c[2] - si*x + co*d;
        }
      }
      return r.frames[frame] = BL.models.characterGeometry({verts:v, faces:mesh.faces, lines:[]});
    };
    return {up,down,make};
  };
  const create = cave => {
    const pet = cave.pet, dog = pet.node, wrapped = dog.skins.neck;
    // Both bakes use 84 spine rings followed by 445 rigid head and detail vertices.
    if (!dog.geometry || dog.geometry.verts.length !== ((skull + 1) * sides + 445) * 3 || wrapped.verts.length !== dog.geometry.verts.length) return null;
    let bank = cache.get(dog.geometry);
    if (!bank) cache.set(dog.geometry, bank = buildMotion(dog.geometry, wrapped.verts, [pet.side, pet.lift, -pet.back]));
    const neck = BL.scene.createNode(), coil = BL.scene.createNode({ visible: false });
    const tongue = bank.tongue && BL.scene.createNode({ geometry: bank.tongue, visible: false });
    if (tongue) BL.scene.addChild(neck, tongue);
    BL.scene.addChild(dog, neck);
    BL.scene.addChild(cave.parts.torso, coil);
    neck.position.z = .43;
    let sniff = 0;
    let phase = 0, lift = 1, velocity = 0, still = 0, x = NaN, z = NaN, moving = false;
    let progress = 0, descending = false, groundTurn = 0;
    // The climb starts at the authored heel, but the snake can now be facing any way beside a turned owner.
    // Match the ground pose at both ends of a flight and ease the offset away as the body coils up.
    const alignCoil = progress => {
      const t = Math.min(1, progress * 2), weight = 1 - t * t * (3 - 2 * t);
      if (!weight) {
        groundTurn = coil.rotation.y = coil.position.x = coil.position.z = 0;
        return;
      }
      const root = cave.root, yaw = root.rotation.y;
      const dx = dog.position.x - root.position.x, dz = dog.position.z - root.position.z;
      const s = Math.sin(yaw), c = Math.cos(yaw), delta = dog.rotation.y - yaw - groundTurn;
      // Keep the same arc across the +/- pi seam.
      groundTurn += Math.atan2(Math.sin(delta), Math.cos(delta));
      const sin = Math.sin(groundTurn), cos = Math.cos(groundTurn);
      coil.rotation.y = groundTurn * weight;
      coil.position.x = (dx * c - dz * s - pet.side * cos + pet.back * sin) * weight;
      coil.position.z = (dx * s + dz * c + pet.side * sin + pet.back * cos) * weight;
    };
    const update = dt => {
      const root = cave.root, p = dog.position;
      coil.visible = false;
      if (!root.visible) { x = NaN; return; }
      const drive = pet.drive || pet.remote;
      const flying = !drive && !!cave.jet && (cave.jet.thrust || cave.jet.power || cave.gait === BL.crew.GAIT.fly || cave.gait === BL.crew.GAIT.fall || cave.hop > .01);
      if (progress === 1 && !flying) descending = true;
      if (drive) progress = 0;
      else if (descending) progress = Math.max(0, Math.min(1, progress + (flying ? 1 : -1) * dt / 1.65));
      else progress = Math.max(0, Math.min(1, progress + (flying ? 1 : -1) * dt / .83));
      pet.wrapping = progress > 0;
      if (progress > 0) {
        dog.visible = false;
        coil.visible = true;
        alignCoil(progress);
        coil.cameraHidden = !!cave.parts.head.cameraHidden;
        if (progress === 1) {
          coil.geometry = wrapped;
          descending = false;
        } else {
          const route = bank.routes(), t = descending ? 1 - progress : progress;
          const path = descending ? route.down : route.up;
          const f = descending ? t * t * (3 - 2 * t) : t * (1.35 - .35 * t);
          coil.geometry = route.make(path, Math.round(f * path.steps));
        }
        x = NaN; phase = 0;
        return;
      }
      descending = false; groundTurn = 0;
      const distance = Math.hypot(p.x - x, p.z - z);
      x = p.x; z = p.z;
      if (!Number.isFinite(distance) || distance > 1.5) {
        lift = 1; velocity = still = 0; moving = false;
      } else if (dt > 0) {
        const speed = distance / dt;
        if (speed > (moving ? .09 : .22)) { moving = true; still = 0; }
        else if ((still += dt) > .1) moving = false;
        phase = (phase + distance * waveCount / 1.62) % waveCount;
        // Critically damped lift keeps its velocity through a stop or quick restart.
        const goal = moving ? 0 : 1, rate = moving ? 19 : 7.5, decay = Math.exp(-rate * dt);
        const diff = lift - goal, delta = (velocity + rate * diff) * dt;
        lift = goal + (diff + delta) * decay;
        velocity = (velocity - rate * delta) * decay;
      }
      const wave = bank.wave(Math.round(phase) % waveCount);
      const head = bank.raised(Math.max(0, Math.min(liftCount, Math.round(lift * liftCount))));
      dog.geometry = wave.geometry;
      neck.position.x = wave.x;
      neck.rotation.y = drive ? 0 : wave.lead;
      neck.geometry = head.geometry;
      if (tongue) {
        // A short double flick from the lips. One shared mesh, no per-frame vertex writes.
        sniff = (sniff + dt * (moving ? 1.6 : 1)) % 2.68;
        tongue.visible = sniff < .42;
        if (tongue.visible) {
          const f = sniff / .42, wave = Math.sin(4 * Math.PI * f);
          tongue.position.y = head.y;
          tongue.position.z = head.z + .28;
          tongue.scale.z = Math.sin(Math.PI * f) * (.88 + .21 * wave);
          tongue.rotation.x = .24 * wave;
        }
      }
      const pitch = drive ? drive[4] : 0;
      neck.rotation.x = -Math.max(-lift * .4, pitch * .22);
      const ca = Math.cos(neck.rotation.x), sa = Math.sin(neck.rotation.x);
      const forward = (head.z + .166) * ca + (head.y + .02) * sa;
      pet.eye.x = wave.x + forward * Math.sin(neck.rotation.y);
      pet.eye.y = (head.y + .02) * ca - (head.z + .166) * sa;
      pet.eye.z = .43 + forward * Math.cos(neck.rotation.y);
      p.y = cave.baseY + pet.feet + pet.lift;
      dog.rotation.z = 0;
    };
    return { update };
  };
  BL.pythonPet = { create };
})();
