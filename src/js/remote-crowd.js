// Overflow for full remote rigs. One draw per palette plus a shared leg batch.
// No secondary simulation or targets. The listener's own interaction and collision budget stays fixed.
(() => {
  "use strict";
  const BL = window.BL;
  const CAP = 1024, SKIN = ["#c98a5b", "#a9744c", "#8a5a3a", "#d9a06b", "#b58057"];
  const block = (color, w, h, d, x, y, z) => BL.models.box({ color, w, h, d, offset: { x, y, z } });
  const torso = (skin, ape) => {
    const coat = ape ? "#403534" : "#d58c35", face = ape ? "#977360" : skin;
    const arm = ape ? coat : face, span = ape ? .48 : .36;
    return BL.models.merge(
      block(coat, ape ? .81 : .53, .76, .42, 0, .87, 0),
      block("#583629", .56, .12, .45, 0, .61, 0),
      block(arm, .17, ape ? .94 : .62, .25, -span, .88, .03),
      block(arm, .17, ape ? .94 : .62, .25, span, .88, .03),
      block(face, .58, .53, .5, 0, 1.49, .04),
      block("#33241d", .61, .19, .54, 0, 1.76, 0),
      block("#211610", .07, .07, .03, -.13, 1.54, .3),
      block("#211610", .07, .07, .03, .13, 1.54, .3),
      block(face, .14, .11, ape ? .24 : .12, 0, 1.42, .32));
  };
  const write = (node, x, y, z, c, s, h) => {
    const a = node.instanceData, i = node.instanceCount++ * 20;
    a[i] = a[i+10] = c; a[i+2] = -s; a[i+8] = s; a[i+5] = h;
    a[i+12] = x; a[i+13] = y; a[i+14] = z; a[i+15] = a[i+16] = 1;
  };
  const create = (root, max, hide, restore, worldY, overflowVisible, localOffset) => {
    const near = [], ranks = new Float64Array(max), far = new Map(), free = [];
    const nodes = [];
    const batch = (geo, count) => {
      const node = BL.scene.createNode({ geometry: BL.models.noShadow(geo), sightHidden: true,
        instanceCount: 0, instanceVersion: 0, instanceData: new Float32Array(count * 20) });
      BL.scene.addChild(root, node);
      nodes.push(node);
      return node;
    };
    for (const skin of SKIN) batch(torso(skin, false), CAP);
    batch(torso(null, true), CAP);
    const leg = batch(block("#6d412b", .21, .54, .26, 0, .27, 0), CAP * 2);
    for (let i = 0; i < CAP; i++) free.push({ id: 0, name: "", body: "", ghosted: null, gorilla: false,
      record: null, palette: 0, height: 1, x: 0, y: 0, z: 0, yaw: 0, stride: 0 });
    const counts = { simplifiedPlayers: 0, culledPlayers: 0, missingPlayers: 0 };
    const release = entry => {
      far.delete(entry.id);
      restore(entry);
      entry.record = null;
      entry.name = entry.body = "";
      free.push(entry);
    };
    // Match the full rig's room transform in both the shortlist and the batch.
    const point = { x: 0, y: 0, z: 0 };
    const locate = rec => {
      const o = BL.zoneMap.offsetOf(rec.poseZone || rec.zone), shift = localOffset && localOffset(rec);
      point.x = rec.x + o.x - (shift ? shift.x : 0);
      point.z = rec.z + o.z - (shift ? shift.z : 0);
      const y = rec.y - (shift ? shift.y : 0);
      point.y = worldY ? worldY(point.x, y, point.z) : y;
    };
    // A single pass over all eligible poses. Keep a small sorted prefix and
    // give incumbents a metre of slack to prevent constant rebuilding at the boundary.
    const select = (remotes, bodies, visible, eye, reserved, encounters, duel) => {
      near.length = 0;
      const limit = Math.max(0, max - reserved);
      if (!limit) return near;
      for (const rec of remotes.values()) {
        if (!rec.body || !visible(rec)) continue;
        locate(rec);
        const x = point.x - eye.x, y = point.y - eye.y, z = point.z - eye.z;
        let score = Math.sqrt(x*x + y*y + z*z) - (bodies.has(rec.id) ? 1 : 0);
        if (rec.hand || rec.weapon || rec.jet) score -= 2;
        if (duel && (duel.a === rec.id || duel.b === rec.id)) score = -Infinity;
        if (encounters) for (const pair of encounters) {
          if (pair.sides[0].id === rec.id || pair.sides[1].id === rec.id) { score = -Infinity; break; }
        }
        let i = near.length;
        while (i && (score < ranks[i-1] || score === ranks[i-1] && rec.id < near[i-1].id)) {
          if (i < limit) { near[i] = near[i-1]; ranks[i] = ranks[i-1]; }
          i--;
        }
        if (i < limit) { near[i] = rec; ranks[i] = score; }
      }
      return near;
    };
    const draw = (remotes, bodies, visible, local, k) => {
      for (const node of nodes) node.instanceCount = 0;
      counts.simplifiedPlayers = counts.culledPlayers = counts.missingPlayers = 0;
      for (const entry of far.values()) {
        const rec = remotes.get(entry.id);
        if (!rec || rec.body !== entry.body || bodies.has(entry.id)) release(entry);
      }
      for (const rec of remotes.values()) {
        if (!rec.body || bodies.has(rec.id)) continue;
        let e = far.get(rec.id);
        if (!e) {
          e = free.pop();
          if (!e) { counts.missingPlayers++; continue; }
          e.id = rec.id; e.body = rec.body; e.gorilla = rec.body.startsWith("gorilla:");
          const name = rec.bodyName || (e.gorilla ? rec.body.slice(8) : rec.body);
          e.name = BL.characters.get(name)?.handle || name;
          const traits = BL.characters.traitsFor(e.name);
          const skin = SKIN.indexOf(traits.skin);
          e.palette = e.gorilla ? SKIN.length : skin >= 0 ? skin : 0;
          e.height = e.gorilla ? .94 : traits.height;
          e.stride = 0;
          far.set(e.id, e);
          hide(e);
        }
        if (!visible(rec) || overflowVisible && !overflowVisible(rec) ||
            !e.gorilla && e.name === local) { counts.culledPlayers++; e.record = null; continue; }
        locate(rec);
        const { x, y, z } = point;
        const dx = x - e.x, dy = y - e.y, dz = z - e.z;
        const snap = e.record !== rec || e.generation !== rec.outsideGeneration || dx*dx + dy*dy + dz*dz > 64;
        e.record = rec; e.generation = rec.outsideGeneration;
        if (snap) { e.x = x; e.y = y; e.z = z; e.yaw = rec.yaw; }
        else {
          e.x += k*dx; e.y += k*dy; e.z += k*dz;
          e.yaw += k * Math.atan2(Math.sin(rec.yaw-e.yaw), Math.cos(rec.yaw-e.yaw));
        }
        const dist = snap ? 0 : Math.sqrt(dx*dx + dz*dz);
        e.stride += k*dist*4;
        const step = Math.sin(e.stride) * Math.min(.16, dist*.5);
        const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
        write(nodes[e.palette], e.x, e.y, e.z, c, s, e.height);
        const offsetX = .14*c + step*s, offsetZ = step*c - .14*s;
        write(leg, e.x-offsetX, e.y, e.z-offsetZ, c, s, e.height);
        write(leg, e.x+offsetX, e.y, e.z+offsetZ, c, s, e.height);
        counts.simplifiedPlayers++;
      }
      for (const node of nodes) { node.visible = !!node.instanceCount; node.instanceVersion++; }
    };
    return { select, draw, counts,
      promote(id) {
        // Release a venue NPC's override before its new full rig captures it.
        const entry = far.get(id);
        if (entry) release(entry);
      },
      owns(name) { for (const e of far.values()) if (e.name === name && !e.gorilla) return true; return false; },
      liveGeometry(set) { for (const node of nodes) set.add(node.geometry); },
      dispose() {
        for (const e of far.values()) release(e);
        for (const node of nodes) BL.scene.removeChild(root, node);
        near.length = 0;
      }
    };
  };
  BL.remoteCrowd = { create };
})();
