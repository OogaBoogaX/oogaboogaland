(() => {
  "use strict";
  const BL = window.BL, cache = new WeakMap();
  const sides = 16, joint = 63, skull = 83, stride = sides * 3;
  const belly = .91 * .92;
  const centre = (v, k) => {
    const p = [0, 0, 0];
    for (let j = 0; j < stride; j++) p[j % 3] += v[k+j] / sides;
    return p;
  };
  const distance = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
  const buildMotion = (original, ride, offset) => {
    const mesh = BL.models.merge(original), v = mesh.verts;
    const width = [], length = [], wrap = [], line = [];
    const circle = Array.from({ length: sides }, (_, j) => [Math.cos(j * Math.PI / 8), Math.max(-belly, .91 * Math.sin(j * Math.PI / 8))]);
    let prev;
    for (let i = 0; i <= skull; i++) {
      const k = i * stride, c = centre(v, k);
      width.push(distance(c, v.slice(k, k+3)));
      length.push(i ? length[i-1] + distance(prev, c) : 0);
      wrap.push(centre(ride, k));
      prev = c;
    }
    // The raised pose at the heel is also the start and end of the flight routes.
    const span = length[skull] - length[joint], lead = Math.asin(.068 * 3.36 * .45);
    let x = 0, z = .43;
    for (let i = joint; i >= 0; i--) {
      const d = length[joint] - length[i], t = Math.min(1, d / .58);
      const side = (.068 + .162 * t*t*(3-2*t)) * Math.sin(-3.36 * (d - .088*(1-Math.exp(-d/.16))));
      if (i < joint) z -= Math.sqrt(Math.max(0, (length[i+1]-length[i])**2 - (side-x)**2 - (belly*(width[i+1]-width[i]))**2));
      x = side;
      line[i] = [x, belly*width[i], z];
    }
    let y = belly*width[joint], reach = 0;
    for (let i = joint+1; i <= skull; i++) {
      const ds = length[i]-length[i-1], t = (length[i]-.5*ds-length[joint])/span;
      const pitch = 1.14*Math.sin(Math.PI*t);
      y += ds*Math.sin(pitch);
      reach += ds*Math.cos(pitch);
      line[i] = [reach*Math.sin(lead), y, .43+reach*Math.cos(lead)];
    }
    // Short rigid sections share the authored rings and markings. A rounded lip
    // inside the next section covers the outside of the joint when it bends.
    const stops = [0];
    for (let i = 1; i < skull; i++) {
      if (i === joint || length[i]-length[stops[stops.length-1]] >= .18) stops.push(i);
    }
    stops.push(skull);
    // Both forks are the last two six-ring tubes in the published mesh.
    const fork = v.length/3-60;
    const forkFaces = mesh.faces.filter(f => f.i.some(i => i >= fork));
    const flick = forkFaces.length === 50 && forkFaces.every(f => f.i.every(i => i >= fork));
    let tongue = null;
    if (flick) {
      const pivot = centre(v, skull*stride), verts = v.slice(fork*3);
      for (let k = 0; k < verts.length; k += 3) {
        verts[k] -= pivot[0]; verts[k+1] -= pivot[1]; verts[k+2] -= pivot[2]+.28;
      }
      tongue = BL.models.characterGeometry({ verts, faces: forkFaces.map(f => ({ ...f, i: f.i.map(i => i-fork) })), lines: [] });
    }
    let whole = true;
    const sections = stops.map((lo, n) => {
      const hi = stops[n+1], start = lo*sides, verts = [];
      const end = hi === undefined ? (flick ? fork : v.length/3) : (hi+1)*sides;
      const faces = mesh.faces.filter(f => f.i.every(i => i >= start && i < end))
        .map(f => ({ ...f, i: f.i.map(i => i-start) }));
      if (hi === undefined) {
        const pivot = centre(v, start*3);
        for (const [u,h] of circle) verts.push(width[lo]*u, width[lo]*h, 0);
        for (let k = (start+sides)*3; k < end*3; k++) verts.push(v[k]-pivot[k%3]);
      } else {
        for (let i = lo; i <= hi; i++) {
          for (const [u,h] of circle) verts.push(width[i]*u, width[i]*h, length[i]-length[lo]);
        }
        const rim = (hi-lo)*sides;
        const edgeFaces = faces.filter(f => f.i.some(i => i < rim) && f.i.some(i => i >= rim));
        for (const [u,h] of circle) verts.push(.84*width[hi]*u, .84*width[hi]*h, length[hi]-length[lo]+.54*width[hi]);
        for (let j = 0; j < sides; j++) {
          const k = (j+1)%sides;
          const edge = edgeFaces.find(f => f.i.includes(rim+j) && f.i.includes(rim+k));
          if (!edge) whole = false;
          faces.push({ ...edge, i: [rim+j, rim+k, rim+sides+k, rim+sides+j] });
        }
        faces.push({ ...edgeFaces[0], i: circle.map((_,j) => rim+sides+j) });
      }
      return { geometry: BL.models.characterGeometry({ verts, faces, lines: [] }), ring: lo };
    });
    // A published mesh of the same size whose rings are not joined cannot bend: it is drawn as any other pet.
    if (!whole) return null;
    let routes;
    return { line, sections, tongue, length, width, span, lead, routes: () => routes || (routes = travel(mesh,
      line.map(p => p.map((v,k) => v+offset[k])), wrap, width, length, offset, circle)) };
  };
  // Travel along the centre of the posed meshes, with the same markings and
  // distance between the rings as the ground snake. The skull stays rigid.
  const travel = (mesh, line, wrap, width, length, offset, circle) => {
    const headIndex = skull * stride;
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
  // Keep a snake-length of the head's ground track, sampled by distance. The
  // live tip can travel up to one sample beyond the newest stored point.
  const groundTrack = (bank, dog) => {
    const spacing = .045, size = bank.length[skull];
    const count = Math.ceil(size/spacing)+3, xs = new Float64Array(count), zs = new Float64Array(count);
    const links = bank.sections.map(({geometry}) => BL.scene.createNode({geometry}));
    const tongue = bank.tongue && BL.scene.createNode({ geometry: bank.tongue, visible: false });
    if (tongue) {
      tongue.position.z = .28;
      BL.scene.addChild(links[links.length-1], tongue);
    }
    BL.scene.addChild(dog, ...links);
    dog.geometry = null;
    let newest = 0, fraction = 0, tipX = 0, tipZ = 0;
    const append = (x, z) => {
      const dx = x-tipX, dz = z-tipZ, d = Math.hypot(dx,dz);
      for (let along = spacing-fraction; along <= d; along += spacing) {
        newest = (newest+1)%count;
        xs[newest] = tipX + dx*along/d;
        zs[newest] = tipZ + dz*along/d;
      }
      fraction = (fraction+d)%spacing;
      tipX = x; tipZ = z;
    };
    const reachX = bank.span*Math.sin(bank.lead), reachZ = .43+bank.span*Math.cos(bank.lead);
    const reset = (x, z, yaw) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), tail = bank.line[0];
      tipX = x+c*tail[0]+s*tail[2]; tipZ = z-s*tail[0]+c*tail[2];
      xs.fill(tipX); zs.fill(tipZ); newest = 0; fraction = 0;
      for (let i = 1; i <= joint; i++) {
        const p = bank.line[i];
        append(x+c*p[0]+s*p[2], z-s*p[0]+c*p[2]);
      }
      append(x+c*reachX+s*reachZ, z-s*reachX+c*reachZ);
    };
    const advance = (x, z, yaw, phase) => {
      const s = Math.sin(yaw), c = Math.cos(yaw), side = reachX+.19*Math.sin(phase);
      append(x+c*side+s*reachZ, z-s*side+c*reachZ);
    };
    const pointBehind = (back, out) => {
      if (back < fraction) {
        const t = back/fraction;
        out.x = tipX + t*(xs[newest]-tipX);
        out.z = tipZ + t*(zs[newest]-tipZ);
      } else {
        const samples = (back-fraction)/spacing, whole = Math.floor(samples);
        const i = (newest-whole+count)%count, j = (i+count-1)%count;
        out.x = xs[i] + (samples-whole)*(xs[j]-xs[i]);
        out.z = zs[i] + (samples-whole)*(zs[j]-zs[i]);
      }
    };
    const pose = (pet, lift, look, sniff, rootX, rootZ) => {
      const yaw = dog.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
      let reach = 0, height = 0;
      for (let n = 0; n < links.length; n++) {
        const link = links[n], ring = bank.sections[n].ring, along = bank.length[ring];
        if (ring <= joint) { reach = along; height = belly*bank.width[ring]; }
        else {
          const ds = along-bank.length[bank.sections[n-1].ring];
          const pitch = 1.14*lift*Math.sin(Math.PI*(along-.5*ds-bank.length[joint])/bank.span) + look;
          reach += ds*Math.cos(pitch);
          height += ds*Math.sin(pitch);
        }
        pointBehind(Math.max(0, size-reach), link.position);
        const dx = link.position.x-rootX, dz = link.position.z-rootZ;
        link.position.x = dx*c-dz*s; link.position.z = dz*c+dx*s;
        link.position.y = height;
        if (n > 0) {
          const last = links[n-1], a = last.position, b = link.position;
          const dx = b.x-a.x, dy = b.y-a.y, dz = b.z-a.z, flat = Math.hypot(dx,dz);
          last.rotation.y = Math.atan2(dx,dz);
          last.rotation.x = -Math.atan2(dy,flat);
          last.scale.z = Math.hypot(flat,dy)/(along-bank.length[bank.sections[n-1].ring]);
        }
      }
      const head = links[links.length-1], neck = links[links.length-2];
      head.rotation.y = neck.rotation.y; head.rotation.x = -look;
      if (tongue) {
        tongue.visible = sniff < .42;
        if (tongue.visible) {
          const f = sniff/.42, wave = Math.sin(4*Math.PI*f);
          tongue.scale.z = Math.sin(Math.PI*f)*(.88+.21*wave);
          tongue.rotation.x = .24*wave;
        }
      }
      const forward = .166*Math.cos(look)-.02*Math.sin(look);
      pet.eye.x = head.position.x+forward*Math.sin(head.rotation.y);
      pet.eye.y = head.position.y+.02*Math.cos(look)+.166*Math.sin(look);
      pet.eye.z = head.position.z+forward*Math.cos(head.rotation.y);
    };
    // The ground under the track moved (a ship's deck, crew.js `DECK`): the whole track goes with it, in body lengths.
    const at = { x: 0, z: 0 };
    const move = (deck, scale, x, z) => { at.x = x*scale; at.z = z*scale; deck.move(at, "x", "z"); at.x /= scale; at.z /= scale; };
    const carry = (deck, scale) => {
      for (let i = 0; i < count; i++) { move(deck, scale, xs[i], zs[i]); xs[i] = at.x; zs[i] = at.z; }
      move(deck, scale, tipX, tipZ); tipX = at.x; tipZ = at.z;
    };
    return { reset, advance, carry, pose };
  };
  const create = cave => {
    const pet = cave.pet, dog = pet.node, wrapped = dog.skins.neck;
    // Both bakes use 84 spine rings followed by 445 rigid head and detail vertices.
    if (!dog.geometry || dog.geometry.verts.length !== ((skull+1)*sides+445)*3 || wrapped.verts.length !== dog.geometry.verts.length) return null;
    let bank = cache.get(dog.geometry);
    if (bank === undefined) cache.set(dog.geometry, bank = buildMotion(dog.geometry, wrapped.verts, [pet.side, pet.lift, -pet.back]));
    if (!bank) return null;
    const track = groundTrack(bank, dog), coil = BL.scene.createNode({ visible: false });
    BL.scene.addChild(cave.parts.torso, coil);
    let heading = dog.rotation.y, sniff = 0, scale = dog.scale.x;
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
      const facing = descending ? dog.rotation.y : heading;
      const s = Math.sin(yaw), c = Math.cos(yaw), delta = facing - yaw - groundTurn;
      // Keep the same arc across the +/- pi seam.
      groundTurn += Math.atan2(Math.sin(delta), Math.cos(delta));
      const sin = Math.sin(groundTurn), cos = Math.cos(groundTurn);
      coil.rotation.y = groundTurn * weight;
      coil.position.x = (dx * c - dz * s - pet.side * cos + pet.back * sin) * weight;
      coil.position.z = (dx * s + dz * c + pet.side * sin + pet.back * cos) * weight;
    };
    const spot = { x: 0, z: 0 };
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
      // Store the trail in body lengths so a scaled pet follows its own footprints.
      const rootX = p.x/dog.scale.x, rootZ = p.z/dog.scale.z;
      const distance = Math.hypot(rootX-x, rootZ-z);
      if (!Number.isFinite(distance) || scale !== dog.scale.x || distance*scale > 1.5) {
        scale = dog.scale.x;
        lift = 1; velocity = still = phase = 0; moving = false;
        heading = dog.rotation.y;
        track.reset(rootX, rootZ, heading);
      } else if (dt > 0) {
        const speed = distance*scale / dt;
        if (speed > (moving ? .09 : .22)) { moving = true; still = 0; }
        else if ((still += dt) > .1) moving = false;
        if (distance > 0) {
          const dx = rootX-x, dz = rootZ-z, aim = Math.atan2(dx, dz);
          const steps = Math.ceil(distance/.08), step = distance/steps;
          for (let i = 1; i <= steps; i++) {
            const turn = Math.atan2(Math.sin(aim-heading), Math.cos(aim-heading));
            heading += 2.8*step*Math.tanh(turn/.55);
            phase = (phase+step*2*Math.PI/1.62)%(2*Math.PI);
            track.advance(x+dx*i/steps, z+dz*i/steps, heading, phase);
          }
        }
        // Critically damped lift keeps its velocity through a stop or quick restart.
        const goal = moving ? 0 : 1, rate = moving ? 19 : 7.5, decay = Math.exp(-rate * dt);
        const diff = lift - goal, delta = (velocity + rate * diff) * dt;
        lift = goal + (diff + delta) * decay;
        velocity = (velocity - rate * delta) * decay;
      }
      x = rootX; z = rootZ;
      sniff = (sniff+dt*(moving ? 1.6 : 1))%2.68;
      track.pose(pet, lift, drive ? Math.max(-lift*.4, drive[4]*.22) : 0, sniff, rootX, rootZ);
      p.y = cave.baseY + pet.feet + pet.lift;
      dog.rotation.z = 0;
    };
    const carry = deck => {
      heading += deck.turn;
      if (!Number.isFinite(x)) return;
      track.carry(deck, scale);
      spot.x = x*scale; spot.z = z*scale; deck.move(spot, "x", "z");
      x = spot.x/scale; z = spot.z/scale;
    };
    return { update, carry };
  };
  BL.pythonPet = { create };
})();
