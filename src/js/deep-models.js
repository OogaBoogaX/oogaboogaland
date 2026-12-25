// The Ooga Deep's geometry: the sea under the Timechain Sphere, in the scene's own frame (y 0 the sea floor's middle,
// the surface at `LAYOUT.surface`, the rai stone on the floor toward -z with its hole along z). Everything here is a
// cached builder, so a second visit uploads nothing new.
//
// `floorAt(x, z)` is the seabed's height, shared by the mesh and the swimmer. The rai stone stands upright, a thick
// disc of pale limestone with a round hole through its middle (`STONE`); its seal, a disc of light, fills the hole
// until a block's beam opens it. Glowing life: kelp that sways (`kelp`), lantern trees whose strands hang lit
// (`lanternTree`), anemones (`anemone`), jellies (`jelly`), gliders (`gliderBody`, `gliderWing`) and spores.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const M = BL.models, { hexToRgb, mulberry32 } = BL.math;
  const TAU = Math.PI * 2;
  const LAYOUT = Object.freeze({ surface: 92, radius: 78, wall: 70, start: { x: 0, y: 34, z: 30, heading: Math.PI } });
  // The stone: its middle (`x`, `y`, `z`), outer radius, the hole's radius and half its thickness.
  const STONE = Object.freeze({ x: 0, y: 7.4, z: -30, R: 11.5, hole: 3.5, half: 1.5 });
  // The mound of rock behind the stone: its middle on the floor and its radius; `door` is the way left through it behind
  // the stone's own hole. Solid, but for the throat.
  const CHAMBER = Object.freeze({ x: 0, z: -42.4, R: 13, door: 3.8, shell: 0.6 });
  // The way in: the throat, a bore through the mound from the stone's hole that bends down into a shaft (`WELL`, its
  // middle and radius), which drops through the crown of the Hall of Broken Money (`GROTTO`: its middle, radius and flat
  // floor). `throatAt(t, out)` is the bore's middle and radius from the stone, at 0, to the shaft's head, at 1.
  const WELL = Object.freeze({ x: 0, z: -49, r: 2.2 });
  const GROTTO = Object.freeze({ x: 0, y: -40, z: -49, R: 18, floor: -46 });
  const THROAT = Object.freeze({ y0: STONE.y, y1: 0.08, z0: STONE.z - STONE.half, z1: WELL.z });
  const throatAt = (t, out) => { out.y = THROAT.y0 + (THROAT.y1 - THROAT.y0) * t * t; out.z = THROAT.z0 + (THROAT.z1 - THROAT.z0) * (1 - (1 - t) * (1 - t)); out.r = STONE.hole + (WELL.r - STONE.hole) * t * t * (3 - 2 * t); return out; };
  const rgb = (h) => hexToRgb(h);
  // The Deep's dress, kin to the Ember Den's Aquarium Lounge beside it: lacquer in ink and teal, slate-blue stone, thin
  // brass with a lit honey line, aqua glass, wine velvet and pearl. Its own mark, on every piece, is the ring and
  // pearl: a pierced disc, as the rai stone is, with a pearl set on it (`ringPearl`).
  const DECO = Object.freeze({ ink: "#0c2531", navy: "#12333f", teal: "#1b5864", slate: "#2a4b59", slate2: "#375d69", aqua: "#62c9cb", bronze: "#8f5b33", gold: "#cf9d50", honey: "#ffdf9c", pearl: "#efe0c6", wine: "#7c2f42", plum: "#552633" });
  // A flat sheet both ways round, since the GL renderer culls back faces.
  const both = (g, pts, color, emissive = 0) => {
    const ids = pts.map(([x, y, z]) => M.pushVert(g, x, y, z));
    M.face(g, ids, color, { emissive });
    M.face(g, ids.slice().reverse(), color, { emissive });
  };
  // Gentle dunes in a bowl whose rim rises into cliffs past `wall`; a trench of darker sand leads to the stone.
  const floorAt = (x, z) => {
    const r = Math.hypot(x, z);
    const dunes = Math.sin(x * 0.11 + 0.6) * Math.cos(z * 0.09) * 0.9 + Math.sin((x + z) * 0.05) * 1.4 + Math.cos(x * 0.031 - z * 0.04) * 1.8;
    const rim = r > 46 ? Math.pow((r - 46) / 30, 2) * 38 : 0;
    const dx = x - STONE.x, dz = z - STONE.z, pit = Math.exp(-(dx * dx + dz * dz) / 220) * -2.2;
    // Ripples the current combs into the sand, fading on the bowl's slopes.
    const ripple = Math.sin(x * 0.9 + Math.sin(z * 0.21) * 2.2) * 0.1 * (r < 46 ? 1 : Math.max(0, 1 - (r - 46) / 8));
    const dc = Math.hypot(x - CHAMBER.x, z - CHAMBER.z), inside = Math.max(0, Math.min(1, (CHAMBER.R + 3 - dc) / 3));
    return (dunes + rim + pit + ripple) * (1 - inside);
  };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // Sand from deep blue in the hollows to a pale sea green on the crests, blended by height and a slow noise, so it
  // reads as one soft floor rather than tiles; the trench to the stone is paler, a path worn by the light.
  const HOLLOW = rgb("#14465c"), SAND = rgb("#286a7a"), CREST = rgb("#6f9689"), TEAL = rgb("#1a6379"), PATH = rgb("#b3a47e"), CLIFF = rgb("#0f3c53");
  const noise = (x, z) => Math.sin(x * 0.07 + Math.cos(z * 0.05) * 1.7) * 0.5 + Math.sin(z * 0.083 - x * 0.031) * 0.35 + Math.sin((x - z) * 0.19) * 0.15;
  const trenchAt = (x, z) => z < 24 && z > STONE.z - 4 ? Math.max(0, 1 - Math.abs(x - STONE.x - Math.sin(z * 0.12) * 1.5) / 4.5) : 0;
  const sandAt = (x, z) => {
    const r = Math.hypot(x, z), h = floorAt(x, z), n = noise(x, z);
    let col = h < 0 ? mix(HOLLOW, SAND, clamp01(h / 2 + 1)) : mix(SAND, CREST, clamp01(h / 3));
    col = mix(col, TEAL, clamp01(n * 0.6));
    col = mix(col, PATH, trenchAt(x, z) * 0.5);
    return r > 48 ? mix(col, CLIFF, clamp01((r - 48) / 18)) : col;
  };
  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  const seabed = M.cached(() => {
    const g = M.geometry(), N = 112, span = LAYOUT.radius * 2 + 20, step = span / N, h0 = -span / 2;
    const ids = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = h0 + i * step, z = h0 + j * step;
      ids.push(M.pushVert(g, x, floorAt(x, z), z));
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = ids[j * (N + 1) + i], b = a + 1, c = a + N + 2, d = a + N + 1, x = h0 + (i + 0.5) * step, z = h0 + (j + 0.5) * step;
      if (Math.hypot(x - WELL.x, z - WELL.z) < 3.4) continue;
      M.face(g, [d, c, b, a], sandAt(x, z));
    }
    g.smooth = true;
    return g;
  });
  // Pebbles on the floor: a path of pearl stones either side of the trench to the stone, lit aqua and pearl ones
  // scattered in the sand, and dark rocks among them. One merged mesh.
  const pebble = (parts, x, z, s, color, emissive, turn) => {
    const g = M.lathe({ profile: [[s * 0.9, 0], [s, s * 0.25], [s * 0.7, s * 0.55], [0.01, s * 0.7]], segments: 6, color: () => color, emissive });
    parts.push(M.moved(M.turnedY(g, turn), x, floorAt(x, z) - s * 0.15, z));
  };
  const pebbles = M.cached(() => {
    const parts = [], rand = mulberry32(77);
    for (let z = 22; z > STONE.z + STONE.half + 2; z -= 1.6) for (const side of [-1, 1]) {
      const x = STONE.x + Math.sin(z * 0.12) * 1.5 + side * (2.6 + rand() * 0.8);
      pebble(parts, x, z + rand() * 0.6, 0.14 + rand() * 0.12, rand() < 0.3 ? DECO.honey : DECO.pearl, 0.45, rand() * TAU);
    }
    for (let k = 0; k < 220; k++) {
      const a = rand() * TAU, r = 4 + Math.sqrt(rand()) * 44, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (trenchAt(x, z) > 0.2 || Math.hypot(x - STONE.x, z - STONE.z) < STONE.R + 1 || Math.hypot(x - CHAMBER.x, z - CHAMBER.z) < CHAMBER.R + 2) continue;
      const lit = rand();
      if (lit < 0.35) pebble(parts, x, z, 0.1 + rand() * 0.12, lit < 0.2 ? "#8fe3dd" : DECO.pearl, 0.5, rand() * TAU);
      else pebble(parts, x, z, 0.25 + rand() * 0.6, rand() < 0.5 ? "#1c5266" : "#285f6e", 0, rand() * TAU);
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  // The ring and pearl, upright and facing +z, its ring `r` across its middle: a brass ring with a lit line, and a pearl
  // hung in it. `lampPost` carries one over the path to the stone.
  const ringPearl = (r, w = r * 0.12) => M.merge(
    M.turnedX(M.ring({ r, thickness: w, y: 0, segments: 32, color: DECO.gold, emissive: 0.34 }), Math.PI / 2),
    M.turnedX(M.ring({ r: r + w * 1.05, thickness: w * 0.22, y: 0, segments: 32, color: DECO.honey, emissive: 0.9 }), Math.PI / 2),
    ball(r * 0.42, "#fff0d2", 0.95, 0, 0, 0, 14));
  const lampPost = M.cached(() => {
    const g = M.merge(M.lathe({ profile: [[0.34, 0], [0.34, 0.1], [0.2, 0.18], [0.08, 0.34], [0.055, 2.5], [0.11, 2.58], [0.05, 2.66]], segments: 14, color: (t) => t < 0.35 ? DECO.navy : DECO.gold, emissive: 0.22 }), M.moved(ringPearl(0.36), 0, 3.02, 0));
    g.castShadow = false;
    return g;
  });
  // Light through moving water, as it plays over a floor: a web of bright threads painted once, fading at its edge,
  // added as light. `causticDisc(R)` lies flat for a room and the scene turns two against each other; `causticSea` is
  // the same web laid over the open floor. Both are in their node's xy plane, for the node to lay face up.
  const web = M.cached(() => {
    const S = 1024, rand = mulberry32(1337), pts = [];
    for (let k = 0; k < 190; k++) pts.push([rand() * S, rand() * S]);
    const img = new ImageData(S / 2, S / 2);
    for (let y = 0; y < S / 2; y++) for (let x = 0; x < S / 2; x++) {
      const wx = x * 2 + Math.sin(y * 0.03) * 16 + Math.sin(y * 0.011 + 2) * 20, wy = y * 2 + Math.sin(x * 0.027 + 1) * 16;
      let a = 1e9, b = 1e9;
      for (const [px, py] of pts) {
        let dx = Math.abs(wx - px) % S, dy = Math.abs(wy - py) % S;
        if (dx > S / 2) dx = S - dx;
        if (dy > S / 2) dy = S - dy;
        const d = dx * dx + dy * dy;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      const e = Math.sqrt(b) - Math.sqrt(a), v = Math.exp(-e * 0.16) * 0.9 + Math.exp(-e * 0.04) * 0.14, r = Math.hypot(x / (S / 4) - 1, y / (S / 4) - 1), o = (y * S / 2 + x) * 4;
      img.data[o] = 150; img.data[o + 1] = 238; img.data[o + 2] = 232; img.data[o + 3] = 255 * v * clamp01((1 - r) / 0.28);
    }
    const half = document.createElement("canvas");
    half.width = half.height = S / 2;
    half.getContext("2d").putImageData(img, 0, 0);
    const image = new Image();
    image.src = half.toDataURL("image/png");
    return image;
  });
  const lit = (g, span, bright) => {
    const image = web();
    g.imageSurface = { asset: { width: 512, height: 512, load: () => image }, rect: [-span / 2, -span / 2, span, span], cutout: true, soft: true, blend: "add", bright };
    g.castShadow = false;
    return g;
  };
  const causticDisc = (R) => {
    const g = M.geometry(), N = 40;
    for (let k = 0; k < N; k++) M.face(g, [[0, 0], [Math.cos(k / N * TAU) * R, Math.sin(k / N * TAU) * R], [Math.cos((k + 1) / N * TAU) * R, Math.sin((k + 1) / N * TAU) * R]].map(([x, y]) => M.pushVert(g, x, y, 0)), [255, 255, 255], { emissive: 1 });
    return lit(g, R * 2, 0.12);
  };
  const causticFloors = M.cached(() => ({ grotto: causticDisc(16) }));
  const causticSea = M.cached(() => {
    const g = M.geometry(), N = 112, span = LAYOUT.radius * 2 + 20, step = span / N, h0 = -span / 2, ids = [], half = 48;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) ids.push(M.pushVert(g, h0 + i * step, -(h0 + j * step), floorAt(h0 + i * step, h0 + j * step) + 0.07));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = h0 + (i + 0.5) * step, z = h0 + (j + 0.5) * step;
      if (Math.hypot(x, z) > half - 1 || Math.hypot(x - CHAMBER.x, z - CHAMBER.z) < CHAMBER.R + 1) continue;
      const a = ids[j * (N + 1) + i], b = a + 1, c = a + N + 2, d = a + N + 1;
      M.face(g, [d, c, b, a], [255, 255, 255], { emissive: 1 });
    }
    return lit(g, half * 2, 0.12);
  });
  // A frond of seaweed: a ribbon blade growing from (x0, y0, z0) along a midrib that leans further from upright as it
  // rises (`lean`, more again by `curl` near its tip) toward bearing `yaw`; widest a third of the way up and tapering
  // to a point, its edges ruffled, a faint glowing vein down its middle as this sea's plants have.
  const frond = (g, x0, y0, z0, len, wid, yaw, lean, curl, base, tip, vein, phase) => {
    const N = Math.max(8, Math.round(len * 2)), step = len / N, sx = -Math.sin(yaw), sz = Math.cos(yaw);
    const cb = rgb(base), ct = rgb(tip), cv = rgb(vein);
    // Separate front and back vertices: coincident opposite faces would cancel smooth normals.
    let px = x0, py = y0, pz = z0, prev = null;
    for (let k = 0; k <= N; k++) {
      const t = k / N, pitch = lean * t + curl * t * t, dx = Math.sin(pitch) * Math.cos(yaw), dy = Math.cos(pitch), dz = Math.sin(pitch) * Math.sin(yaw);
      if (k) { px += dx * step; py += dy * step; pz += dz * step; }
      const nx = dy * sz, ny = dz * sx - dx * sz, nz = -dy * sx;
      const w = wid * Math.sin(Math.PI * t ** 0.66) ** 0.86 * (0.93 + 0.07 * Math.cos(t * 16 + phase)) * 0.5 + 0.006;
      const row = [-1, -0.06, 0.06, 1].map((u) => {
        const edge = Math.abs(u), ripple = Math.sin(t * 22 + phase + u * 1.2);
        const rib = w * (0.22 * (1 - edge) + 0.36 * edge * ripple);
        return [px + sx * u * w + nx * rib, py + ny * rib, pz + sz * u * w + nz * rib];
      });
      const front = row.map(([x, y, z]) => M.pushVert(g, x, y, z));
      const back = row.map(([x, y, z]) => M.pushVert(g, x, y, z));
      if (prev) {
        const blade = mix(cb, ct, t * 0.9), rim = mix(blade, ct, 0.16 + 0.07 * Math.sin(t * 33 + phase));
        for (let j = 0; j < 3; j++) {
          const rib = j === 1;
          M.face(g, [prev.front[j], prev.front[j + 1], front[j + 1], front[j]], rib ? mix(blade, cv, 0.62) : j === 0 ? blade : rim, { emissive: rib ? 0.31 : 0.07 + t * 0.11 });
          M.face(g, [prev.back[j + 1], prev.back[j], back[j], back[j + 1]], rib ? mix(blade, cv, 0.34) : mix(cb, rim, 0.76), { emissive: rib ? 0.20 : 0.06 + t * 0.08 });
        }
      }
      prev = { front, back };
    }
  };
  // Local, length-preserving approximation: integrate a unit tangent up the stipe, then carry each blade section
  // in that frame. Drag aligns with the water; buoyancy/stiffness keep the holdfast still and limit tip deflection.
  // A short table is shared by every copy of a pose, so neither renderer runs a per-plant simulation.
  const createKelpPose = (source) => {
    const rest = source.verts, root = 0.27, steps = 24;
    let height = root;
    for (let i = 1; i < rest.length; i += 3) height = Math.max(height, rest[i]);
    const span = height - root, ds = span / steps;
    const frames = new Float32Array((steps + 1) * 6);
    // Let the renderer's cached sphere cover the whole deformation, without adding faces.
    let width = 0;
    for (let i = 0; i < rest.length; i += 3) width = Math.max(width, Math.hypot(rest[i], rest[i + 2]));
    const margin = width + span * 0.61;
    const padded = new Float32Array(rest.length + 24);
    padded.set(rest);
    let n = rest.length;
    for (const x of [-margin, margin]) for (const y of [-width, height + width]) for (const z of [-margin, margin]) {
      padded[n++] = x; padded[n++] = y; padded[n++] = z;
    }
    const geometry = { ...source, verts: padded, smooth: true, dynamic: true, revision: 0 };
    const bend = (time, flowX, flowZ, surge, side, beat, motion) => {
      const speed = Math.hypot(flowX, flowZ), drag = 0.39 * speed / (0.18 + speed * speed);
      const meanX = drag * flowX, meanZ = drag * flowZ;
      let cx = 0, cy = root, cz = 0, px = 0, py = 1, pz = 0;
      for (let j = 0; j <= steps; j++) {
        const h = j / steps, flex = h * h * (3 - 2 * h), delayed = time - h * 0.9;
        const wave = motion * (0.21 * Math.sin(delayed * 0.85 + surge) + 0.055 * Math.sin(delayed * 1.73 + side) + beat);
        const cross = motion * 0.095 * Math.sin(delayed * 0.67 + side - h * 1.15);
        const tx = flex * (meanX + wave * Math.cos(side) - cross * Math.sin(side));
        const tz = flex * (meanZ + wave * Math.sin(side) + cross * Math.cos(side));
        const scale = 1 / Math.hypot(tx, 1, tz), sx = tx * scale, sy = scale, sz = tz * scale;
        if (j) { cx += (px + sx) * 0.5 * ds; cy += (py + sy) * 0.5 * ds; cz += (pz + sz) * 0.5 * ds; }
        const o = j * 6;
        frames[o] = cx; frames[o + 1] = cy; frames[o + 2] = cz;
        frames[o + 3] = px = sx; frames[o + 4] = py = sy; frames[o + 5] = pz = sz;
      }
      for (let i = 0; i < rest.length; i += 3) {
        const x = rest[i], y = rest[i + 1], z = rest[i + 2];
        if (y <= root) continue;
        const step = Math.min(steps, (y - root) / ds), j = Math.min(steps - 1, step | 0), a = j * 6, f = step - j;
        const sx = frames[a + 3] + (frames[a + 9] - frames[a + 3]) * f;
        const sz = frames[a + 5] + (frames[a + 11] - frames[a + 5]) * f;
        const sy = Math.sqrt(Math.max(0, 1 - sx * sx - sz * sz));
        // Shortest rotation from upright to the sampled tangent: the attachment cross-section stays orthonormal.
        const along = sx * x + sz * z, across = along / (1 + sy);
        // A smaller, faster twist at the outside edge is folded into the existing ribbon silhouette.
        const edge = motion * (step / steps) ** 2 * 0.09 * (x - z) * Math.sin(time * 1.65 - step * 0.2 + side);
        padded[i] = frames[a] + (frames[a + 6] - frames[a]) * f + x - sx * across + edge;
        padded[i + 1] = frames[a + 1] + (frames[a + 7] - frames[a + 1]) * f - along;
        padded[i + 2] = frames[a + 2] + (frames[a + 8] - frames[a + 2]) * f + z - sz * across - edge;
      }
      geometry.revision++;
    };
    return { geometry, bend };
  };
  // Seaweed on the floor: a clump of long ruffled blades from one holdfast, each with a gas bladder at its foot, its
  // foot at the origin. Three sizes, in the greens and golds of real kelp with this sea's glow along their veins.
  const kelp = M.cached(() => [0, 1, 2].map((v) => {
    const g = M.geometry(), rand = mulberry32(70 + v), n = 5 + v, parts = [g];
    for (let k = 0; k < n; k++) {
      const yaw = k / n * TAU + rand() * 0.6, len = (4 + v * 3) * (0.7 + rand() * 0.5), wid = 0.38 + rand() * 0.22;
      const [base, tip] = [["#1d4a2a", "#8fbf4a"], ["#24502e", "#c9b85a"], ["#1a4a3e", "#6fd8a0"]][(k + v) % 3];
      frond(g, Math.cos(yaw) * 0.12, 0, Math.sin(yaw) * 0.12, len, wid * (1.15 + v * 0.09), yaw, 0.12 + rand() * 0.3, (rand() - 0.3) * 0.5, base, tip, k % 2 ? "#86d2a8" : "#dbbc6b", rand() * TAU);
      parts.push(ball(0.07, "#d9c25a", 0.6, Math.cos(yaw) * 0.22, 0.25, Math.sin(yaw) * 0.22, 5));
    }
    parts.push(M.lathe({ profile: [[0.28, 0], [0.18, 0.12], [0.05, 0.25]], segments: 6, color: () => "#3a3020" }));
    const out = M.merge(...parts);
    out.castShadow = false;
    return out;
  }));
  // A lantern tree: a slender trunk, a broad cap of wine red ribbed in brass, and strings of pearls hanging round its edge.
  const lanternTree = M.cached(() => [0, 1].map((v) => {
    const tall = 11 + v * 3, cap = 4.2 + v, parts = [], rand = mulberry32(90 + v);
    parts.push(M.lathe({ profile: [[1.1, 0], [0.55, 1.2], [0.45, tall * 0.6], [0.6, tall]], segments: 7, color: () => "#235361", emissive: 0.08 }));
    parts.push(M.lathe({ profile: [[0.4, tall - 0.4], [cap, tall + 0.3], [cap * 0.92, tall + 0.9], [0.01, tall + 1.6]], segments: 24, color: (t) => t < 0.4 ? DECO.plum : t < 0.7 ? "#9a4153" : "#b9586a", emissive: 0.24 }));
    for (const [r, y, w, c, e] of [[cap, tall + 0.3, 0.07, DECO.gold, 0.4], [cap * 0.62, tall + 1.13, 0.045, DECO.honey, 0.8]]) parts.push(M.ring({ r, thickness: w, y, segments: 32, color: c, emissive: e }));
    const strands = 22 + v * 6, inks = [DECO.honey, "#ffb892", "#8fe3dd"];
    for (let k = 0; k < strands; k++) {
      const a = k / strands * TAU + rand() * 0.2, r = cap * (0.55 + rand() * 0.4), len = 3 + rand() * 5;
      parts.push(M.box({ w: 0.045, h: len, d: 0.045, color: inks[k % 3], emissive: 0.7, offset: { x: Math.cos(a) * r, y: tall - len / 2, z: Math.sin(a) * r } }));
      parts.push(ball(0.14, "#fff3dc", 0.95, Math.cos(a) * r, tall - len, Math.sin(a) * r, 8));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  }));
  // A sea anemone: a plump column and a crown of soft arms in three rows, each a curling tube pale at its tip.
  const anemone = M.cached(() => {
    const parts = [M.lathe({ profile: [[0.75, 0], [0.5, 0.18], [0.46, 0.5], [0.62, 0.78], [0.5, 0.86], [0.01, 0.8]], segments: 12, color: (t) => t < 0.5 ? "#9c3f52" : "#c9606a", emissive: 0.18 })];
    for (const [n, r0, out, up, w] of [[9, 0.18, 0.35, 1.15, 0.075], [14, 0.36, 0.85, 0.95, 0.07], [18, 0.5, 1.15, 0.55, 0.06]]) for (let k = 0; k < n; k++) {
      const a = k / n * TAU + n, c = Math.cos(a), q = Math.sin(a), curl = Math.sin(k * 2.7) * 0.3;
      parts.push(M.tube({
        path: (t) => { const r = r0 + out * t * (1 - 0.35 * t * t), b = curl * t * t; return { x: (c - q * b) * r, y: 0.78 + up * Math.sin(t * 1.9), z: (q + c * b) * r }; },
        radius: (t) => w * (1 - t * 0.35), rings: 5, segments: 4, colorFn: (t) => t > 0.82 ? "#fff0d6" : t > 0.45 ? "#ffb39a" : "#e57f80", emissive: 0.34
      }));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  // A rock spire ringed with thin brass and aqua bands, for the bowl's edge.
  const spire = M.cached(() => [0, 1, 2].map((v) => {
    const tall = 14 + v * 7, rand = mulberry32(120 + v), prof = [];
    for (let k = 0; k <= 6; k++) prof.push([(2.6 + v * 0.6) * (1 - k / 7) + rand() * 0.5, k * tall / 6]);
    const parts = [M.lathe({ profile: prof, segments: 7, color: (t) => t < 0.5 ? "#194a5e" : "#256173", emissive: 0.04 })];
    for (let k = 1; k < 5; k++) {
      const y = k * tall / 5.5, r = (2.6 + v * 0.6) * (1 - y / tall / 1.17) + 0.15;
      parts.push(M.ring({ r, thickness: 0.07, y, segments: 28, color: k % 2 ? DECO.honey : "#8fe3dd", emissive: 0.75 }));
    }
    return M.merge(...parts);
  }));
  // The rai stone, its axis along z: a real one, hacked out of limestone by hand, lumpy rather than round, thickest round
  // the hole and thinning to a chipped, uneven rim, its hole bored a little off true. The cave has had it since: it is
  // cut in the same facets as the caves' walls, and water has run down it and left ribs and curtains of pale flowstone
  // over the old tan rock, with fangs of dripstone under its shoulders. Gold runs in its cracks, its owners' tallies are
  // still scratched on it, and the Deep has set its own band into each face, brass and pearls.
  // The stone's outline: its outer edge and the hole's, at an angle round its face, in metres.
  const CHIPS = [[0.6, 0.35, 0.9], [2.3, 0.25, 0.6], [3.9, 0.3, 1.1], [5.2, 0.2, 0.5]];
  const outerAt = (a) => {
    let r = STONE.R * (1 + 0.045 * Math.sin(3 * a + 1.1) + 0.025 * Math.sin(7 * a + 0.4) + 0.012 * Math.sin(13 * a));
    for (const [at, width, depth] of CHIPS) {
      const d = Math.abs(((a - at + Math.PI) % TAU + TAU) % TAU - Math.PI);
      if (d < width) r -= depth * Math.cos(d / width * Math.PI / 2);
    }
    return r;
  };
  const holeAt = (a) => STONE.hole * (1 + 0.05 * Math.sin(4 * a + 2) + 0.03 * Math.sin(9 * a));
  // Half its thickness at a distance from the middle: fullest round the hole, rounding off at the rim.
  const stoneHalf = (rho, a = 0) => {
    const o = outerAt(a), k = clamp01((rho - STONE.hole) / (o - STONE.hole));
    return (STONE.half * (1 - 0.45 * k) + 0.08 * Math.sin(a * 5 + rho)) * Math.sqrt(clamp01((o - rho) / 0.9 + 0.15));
  };
  // How far each face stands from the middle at (`rho`, `a`): the stone's own half thickness, and over it the flowstone,
  // in ribs that wander down the face, swell where they hang over the hole and pool toward the foot.
  const flowAt = (rho, a, side) => {
    const x = Math.cos(a) * rho, y = Math.sin(a) * rho, w = x * side, sway = Math.sin(y * 0.42 + side) * 0.7 + Math.sin(y * 0.95 + w * 0.3) * 0.28;
    const rib = Math.pow(0.5 + 0.5 * Math.sin(w * 1.55 + sway * 1.5 + side * 1.3), 1.6), fine = 0.5 + 0.5 * Math.sin(w * 4.1 + sway * 2.6 + 2);
    const sheet = 0.5 + 0.5 * Math.sin(w * 0.5 + side * 2.2 + Math.sin(y * 0.3) * 0.8);
    return clamp01((rib * 0.75 + fine * 0.25) * (0.35 + 0.65 * sheet));
  };
  const faceAt = (rho, a, side) => {
    const edge = clamp01((outerAt(a) - rho) / 1.4) * clamp01((rho - holeAt(a)) / 0.8);
    return stoneHalf(rho, a) + edge * (flowAt(rho, a, side) * 0.46 - 0.12 + 0.07 * Math.sin(a * 17 + rho * 2.3) * Math.sin(rho * 1.9 - a * 5));
  };
  // Tally marks: groups of upright scratches with a stroke across every fifth, on the bare rock outside the band.
  const TALLIES = [[-9.1, 3.5, 4], [7.5, 3.5, 5], [8.0, -2.9, 5], [-9.5, -1.7, 3]];
  const BAND = 7.3;
  const raiStone = M.cached(() => {
    const g = M.geometry(), NA = 112, NR = 17, rand = mulberry32(21), jig = [];
    for (let i = 0; i < NA * (NR + 1); i++) jig.push((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5);
    const dark = rgb("#40362f"), tan = rgb("#94795e"), lime = rgb("#b7a282"), pale = rgb("#e6dac0"), weed = rgb("#3f7466"), pit = [8, 16, 20];
    // A triangle wound to face `out`, coloured by how much flowstone lies there and how deep it sits.
    const tri = (q, out, flow, seam) => {
      const [p0, p1, p2] = q, u = [0, 1, 2].map((i) => p1[i] - p0[i]), v = [0, 1, 2].map((i) => p2[i] - p0[i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      if (l < 1e-6) return;
      const turn = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, y = (p0[1] + p1[1] + p2[1]) / 3, x = (p0[0] + p1[0] + p2[0]) / 3;
      // Beds laid down in the limestone, then the pale flow over them, weed at the foot, and shade in what lies deep.
      const bed = 0.5 + 0.5 * Math.sin(y * 1.9 + Math.sin(x * 0.6) * 1.3), low = clamp01((-y / STONE.R - 0.42) * 1.9);
      let c = mix(mix(tan, lime, bed * 0.8 + rand() * 0.2), dark, seam * 0.62);
      c = mix(c, pale, clamp01(flow - 0.2) * 1.5);
      c = mix(mix(c, weed, low * (0.35 + 0.4 * rand()) * (1 - flow * 0.5)), pit, clamp01(0.24 - flow) * 1.5);
      M.face(g, (turn ? [p0, p2, p1] : q).map((p) => M.pushVert(g, ...p)), c, { emissive: 0.07 + flow * 0.2 });
    };
    for (const side of [1, -1]) {
      const at = (i, j) => {
        const k = (j * NA + (i % NA)) * 2, inner = j > 0 && j < NR, a = (i + (j % 2) * 0.5 + (inner ? jig[k] * 0.7 : 0)) / NA * TAU, h = holeAt(a), o = outerAt(a);
        const rho = h + (o - h) * Math.pow((j + (inner ? jig[k + 1] * 0.7 : 0)) / NR, 0.92);
        return { p: [Math.cos(a) * rho, Math.sin(a) * rho, faceAt(rho, a, side) * side], flow: flowAt(rho, a, side), edge: j / NR };
      };
      const put = (...v) => { const e = (v[0].edge + v[1].edge + v[2].edge) / 3; tri(v.map((q) => q.p), [0, 0, side], (v[0].flow + v[1].flow + v[2].flow) / 3 * (e > 0.95 ? 0.6 : 1), e < 0.08 ? 0.5 : e > 0.93 ? 0.4 : 0); };
      for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
        const p = at(i, j), q = at(i + 1, j), r = at(i, j + 1), t = at(i + 1, j + 1);
        if (j % 2) { put(p, q, t); put(p, t, r); } else { put(p, q, r); put(q, t, r); }
      }
      // The rim and the bore: each face's edge carried in to a ridge round the middle.
      for (const [j, edgeAt, way, bulge] of [[NR, outerAt, 1, 0.22], [0, holeAt, -1, 0]]) for (let i = 0; i < NA; i++) {
        const p = at(i, j), q = at(i + 1, j), ridge = (n) => { const a = (n % NA + (j % 2) * 0.5) / NA * TAU, r = edgeAt(a) + way * bulge * (1 + 0.45 * Math.sin(n * 2.7)); return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, u = ridge(i), v = ridge(i + 1), out = [p.p[0] * way, p.p[1] * way, 0];
        tri([p.p, q.p, v], out, p.flow * 0.5, 0.45); tri([p.p, v, u], out, p.flow * 0.5, 0.6);
      }
    }
    const parts = [g], on = (rho, a, side, off) => ({ x: Math.cos(a) * rho, y: Math.sin(a) * rho, z: (faceAt(rho, a, side) + off) * side });
    // A scratch from one end to the other: a groove hacked into the face, wandering and uneven, its bed and the wall under
    // its upper edge in shade, the wall across from it catching the light, and the stone burred up pale along its lips.
    const scratch = ([[x0, y0], [x1, y1]], side, lift) => {
      const n = 9, len = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / len, ty = (y1 - y0) / len, flip = ty * 0.5 + tx > 0 ? 1 : -1, nx = ty * flip, ny = -tx * flip, g = M.geometry();
      const rows = Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n, w = 0.105 * (0.25 + 0.75 * Math.sin(Math.min(1, Math.min(t * 1.6, 1 - t) * 3.4) * Math.PI / 2)) * (0.88 + rand() * 0.24), off = (rand() - 0.5) * 0.035, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        return [[-1.75, -0.05], [-1.1, 0.085], [-0.3, 0.05], [0.4, 0.05], [1.1, 0.085], [1.75, -0.05]].map(([k, up]) => { const px = x + nx * (k * w + off), py = y + ny * (k * w + off), p = on(Math.hypot(px, py), Math.atan2(py, px), side, up + lift); return [p.x, p.y, p.z]; });
      });
      const shades = [["#a8957a", 0.12], ["#2a2019", 0], ["#1a130e", 0], ["#5e4d3b", 0.05], ["#d6c7a8", 0.2]];
      for (let i = 0; i < n; i++) shades.forEach(([c, e], k) => both(g, [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]], mix(rgb(c), dark, rand() * 0.18), e));
      parts.push(g);
    };
    for (const side of [1, -1]) {
      // The Deep's band, brass between two lit lines, laid to the stone's own lumps, and a pearl at each of its twelve hours.
      for (const [r, w, color, emissive] of [[BAND, 0.13, DECO.gold, 0.4], [BAND - 0.42, 0.035, DECO.honey, 0.9], [BAND + 0.42, 0.035, DECO.honey, 0.9]]) parts.push(M.tube({ path: (t) => on(r, t * TAU, side, 0.02), radius: () => w, rings: 120, segments: 6, colorFn: () => color, emissive }));
      for (let k = 0; k < 12; k++) { const p = on(BAND, k / 12 * TAU + Math.PI / 2, side, 0.12); parts.push(ball(0.24, "#fff0d2", 0.85, p.x, p.y, p.z, 10)); }
      // Gold in the cracks, from the rim toward the band.
      for (let k = 0; k < 7; k++) {
        const a0 = k / 7 * TAU + side * 0.4 + rand() * 0.4, from = outerAt(a0) - 0.15, to = BAND + 0.9 + rand() * 0.8, bend = rand() * 6, wide = 0.05 + rand() * 0.035;
        const path = (t) => on(from + (to - from) * t, a0 + (Math.sin(t * 7 + bend) * 0.05 + Math.sin(t * 17 + bend) * 0.018), side, 0.01);
        parts.push(M.tube({ path, radius: (t) => wide * (1.1 - t * 0.8), rings: 16, segments: 5, colorFn: () => "#f2b04c", emissive: 0.7 }));
      }
      for (const [tx, ty, n] of TALLIES) for (let k = 0; k < n; k++) {
        const ends = k === 4 ? [[-0.35, -0.42], [1.75, 0.42]] : [[k * 0.46, -0.72], [k * 0.46 + 0.06, 0.72]];
        scratch(ends.map(([dx, dy]) => [(tx + dx) * side, ty + dy]), side, k === 4 ? 0.035 : 0);
      }
    }
    // Dripstone under its shoulders, where water leaves it.
    for (let k = 0; k < 16; k++) {
      const a = (k % 2 ? -0.06 - rand() * 0.62 : Math.PI + 0.06 + rand() * 0.62), r = outerAt(a) - 0.35, y = Math.sin(a) * r;
      parts.push(spike(Math.cos(a) * r, (rand() - 0.5) * 0.7, y + 0.5, y - 0.7 - rand() * 1.5, 0.16 + rand() * 0.16, k % 3 ? "#b7a282" : "#8e9a8c"));
    }
    return M.merge(...parts);
  });
  // What the stone's front says, cut into it by hand: the words bent over the hole in rough strokes, sea beasts below them
  // and a hand in ochre to each side. Every stroke is laid to the stone's own lumps, a dark groove with the sea's light
  // lying in it. Letters and beasts are strokes `[x, y, x, y, …]` in a cell one high, as wide as `WIDE` or 1.2.
  const WIDE = { " ": 0.42, M: 0.86, default: 0.6 };
  const CUTS = {
    T: [[-0.03, 0.94, 0.63, 1.0], [0.3, 0.97, 0.33, 0.5, 0.28, 0]], H: [[0.04, 1, 0.07, 0.5, 0.03, 0], [0.55, 0.97, 0.56, 0.45, 0.6, 0.02], [0.05, 0.46, 0.57, 0.55]], E: [[0.07, 1, 0.04, 0.5, 0.08, 0], [0.06, 0.97, 0.56, 0.91], [0.06, 0.52, 0.45, 0.55], [0.07, 0.02, 0.58, 0.07]],
    A: [[0, 0, 0.17, 0.52, 0.31, 1], [0.31, 1, 0.45, 0.48, 0.63, 0.02], [0.13, 0.36, 0.52, 0.31]], L: [[0.08, 1, 0.05, 0.5, 0.08, 0.02], [0.07, 0.03, 0.56, 0.08]], O: [[0.31, 1, 0.05, 0.72, 0.03, 0.3, 0.29, 0, 0.56, 0.26, 0.59, 0.7, 0.31, 1]], F: [[0.07, 1, 0.05, 0.5, 0.06, 0], [0.06, 0.97, 0.58, 0.92], [0.06, 0.53, 0.44, 0.56]],
    B: [[0.07, 1, 0.05, 0.5, 0.06, 0], [0.06, 0.98, 0.5, 0.8, 0.08, 0.53, 0.58, 0.27, 0.06, 0.02]], R: [[0.07, 1, 0.04, 0.5, 0.06, 0], [0.06, 0.98, 0.54, 0.76, 0.07, 0.5], [0.12, 0.5, 0.35, 0.28, 0.6, 0]], K: [[0.07, 1, 0.05, 0.5, 0.07, 0], [0.56, 0.98, 0.3, 0.68, 0.07, 0.46], [0.16, 0.54, 0.4, 0.24, 0.6, 0.01]],
    N: [[0.05, 0, 0.07, 0.5, 0.05, 1], [0.05, 1, 0.3, 0.52, 0.56, 0.02], [0.56, 0.02, 0.54, 0.5, 0.58, 0.99]], M: [[0.04, 0, 0.08, 0.5, 0.1, 1], [0.1, 1, 0.43, 0.38, 0.76, 1], [0.76, 1, 0.79, 0.5, 0.84, 0.01]], Y: [[0.02, 1, 0.3, 0.52], [0.6, 0.98, 0.3, 0.52, 0.31, 0]]
  };
  const BEASTS = {
    fish: [[0.02, 0.72, 0.28, 0.5, 0.6, 0.78, 0.95, 0.72, 1.18, 0.5, 0.95, 0.27, 0.6, 0.22, 0.28, 0.5, 0.02, 0.26], [0.02, 0.72, 0.12, 0.49, 0.02, 0.26], [0.97, 0.56, 1, 0.53], [0.5, 0.66, 0.56, 0.5, 0.5, 0.34], [0.72, 0.7, 0.78, 0.5, 0.72, 0.3]],
    ray: [[0.6, 0.98, 0.32, 0.72, 0, 0.42, 0.36, 0.42, 0.6, 0.3, 0.84, 0.42, 1.2, 0.42, 0.88, 0.72, 0.6, 0.98], [0.6, 0.3, 0.64, 0.12, 0.56, -0.08], [0.5, 0.78, 0.52, 0.76], [0.7, 0.78, 0.68, 0.76]],
    jelly: [[0.12, 0.56, 0.22, 0.86, 0.6, 1, 0.98, 0.86, 1.08, 0.56, 0.12, 0.56], [0.3, 0.52, 0.22, 0.34, 0.36, 0.18, 0.26, 0], [0.6, 0.52, 0.68, 0.32, 0.54, 0.14, 0.64, -0.06], [0.9, 0.52, 0.84, 0.34, 0.98, 0.18, 0.88, 0]],
    whale: [[1.2, 0.5, 1.02, 0.76, 0.62, 0.82, 0.28, 0.6, 0.12, 0.5, 0, 0.74], [0.12, 0.5, 0, 0.3], [0.12, 0.5, 0.5, 0.28, 0.95, 0.26, 1.2, 0.5], [1.02, 0.56, 1.04, 0.54], [0.86, 0.9, 0.86, 1.02, 0.74, 1.12], [0.86, 1.02, 0.98, 1.12]],
    shell: [[0.66, 0.5, 0.56, 0.44, 0.5, 0.56, 0.62, 0.68, 0.8, 0.58, 0.8, 0.38, 0.6, 0.24, 0.36, 0.34, 0.3, 0.62, 0.48, 0.86, 0.8, 0.88, 1.06, 0.64, 1.08, 0.3, 0.94, 0.04], [0.94, 0.04, 0.6, 0.06]],
    tide: [[0, 0.56, 0.2, 0.84, 0.42, 0.82, 0.46, 0.62, 0.34, 0.6], [0.42, 0.82, 0.56, 0.5, 0.74, 0.84, 0.98, 0.82, 1, 0.62, 0.9, 0.6], [0.98, 0.82, 1.2, 0.5], [0, 0.26, 0.2, 0.36, 0.4, 0.24, 0.6, 0.36, 0.8, 0.24, 1, 0.36, 1.2, 0.26]]
  };
  const HAND = [[0.3, 0.02, 0.3, 0.38], [0.42, 0, 0.42, 0.4], [0.54, 0.02, 0.54, 0.38], [0.24, 0.16, 0, 0.5], [0.28, 0.4, 0.18, 0.9], [0.39, 0.42, 0.37, 1.04], [0.5, 0.42, 0.57, 1], [0.58, 0.38, 0.77, 0.82]];
  const writing = M.cached(() => {
    const parts = [], rand = mulberry32(1500);
    // A stroke of a figure whose foot's middle is `turn` radians round from the crown, on a circle of radius `base`: bent
    // round with it, or `upright`.
    const cut = (stroke, turn, base, size, wide, deep, width, lit, glow, upright = false) => {
      const n = stroke.length / 2 - 1, p = Array.from({ length: n + 1 }, (_, k) => [(stroke[k * 2] - wide / 2 + (rand() - 0.5) * 0.035) * size, (stroke[k * 2 + 1] + (rand() - 0.5) * 0.035) * size]);
      const path = (off) => (t) => { const k = Math.min(n - 1, Math.floor(t * n)), q = t * n - k, u = p[k][0] + (p[k + 1][0] - p[k][0]) * q, v = p[k][1] + (p[k + 1][1] - p[k][1]) * q, X = Math.sin(turn) * (base + size / 2) + u, Y = Math.cos(turn) * (base + size / 2) + v - size / 2, rho = upright ? Math.hypot(X, Y) : base + v, a = upright ? Math.atan2(Y, X) : Math.PI / 2 - turn - u / (base + size * 0.5); return { x: Math.cos(a) * rho, y: Math.sin(a) * rho, z: faceAt(rho, a, 1) + off }; };
      const thin = (w) => (t) => w * (0.62 + 0.38 * Math.sin(Math.min(1, Math.min(t, 1 - t) * 5) * Math.PI / 2));
      parts.push(M.tube({ path: path(0.015), radius: thin(width), rings: n * 4, segments: 6, colorFn: () => deep, emissive: 0.02 }));
      if (lit) parts.push(M.tube({ path: path(width * 0.8), radius: thin(width * 0.5), rings: n * 4, segments: 5, colorFn: () => lit, emissive: glow }));
    };
    const words = (text, base, size, gap) => {
      const w = (c) => WIDE[c] || WIDE.default, whole = [...text].reduce((sum, c) => sum + w(c) + gap, -gap);
      let at = -whole / 2;
      for (const c of text) { for (const q of CUTS[c] || []) cut(q, (at + w(c) / 2) * size / (base + size * 0.5), base, size * (0.96 + rand() * 0.08), w(c), "#1c120c", size * 0.112, "#a6fff0", 0.95); at += w(c) + gap; }
    };
    words("BROKEN MONEY", 4.2, 1.16, 0.2);
    words("THE HALL OF", 5.74, 0.76, 0.22);
    Object.values(BEASTS).forEach((strokes, k) => { const turn = (k % 2 ? 1 : -1) * (1.5 + Math.floor(k / 2) * 0.34); for (const q of strokes) cut(q, turn, 4.65, 1.3, 1.2, "#1c120c", 0.085, "#7be6dc", 0.85, true); });
    for (const turn of [-1.13, 1.16]) for (const q of HAND) cut(q, turn, 5.62, 1.15, 0.8, "#b5472c", q[3] < 0.45 ? 0.1 : 0.06, null, 0, true);
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  // Where the sea's gate meets the sand: flowstone run down and set in folds about its foot, with stalagmites on them,
  // some tipped with light. Its origin on the sand under the stone's middle.
  const raiFoot = M.cached(() => {
    const parts = [], rand = mulberry32(84);
    for (let k = 0; k < 13; k++) {
      const t = k / 12 * 2 - 1, x = t * 9.6, z = (k % 2 ? 1 : -1) * (1.2 + rand() * 0.9), r = 1.5 + rand() * 1.1, h = 0.7 + (1 - Math.abs(t)) * 0.5 + rand() * 0.7;
      if (Math.abs(x) < 2.6 && z > 0) continue;
      const wob = rand() * 6, mound = M.lathe({ profile: [[r * 2.9, -2.8], [r * 2.45, -1.9], [r * 2.1, -1.2], [r * 1.65, -0.45], [r * 1.24, h * 0.18], [r * 1.02, h * 0.34], [r * 0.84, h * 0.6], [r * 0.6, h * 0.8], [r * 0.34, h * 1.05], [r * 0.14, h * 1.35], [0.02, h * 1.5]], segments: 18, color: (q) => ["#7d6a54", "#94795e", "#a89274", "#b7a282", "#c9b998", "#d8cbb0"][Math.min(5, Math.floor(q * 4 + (k % 3) * 0.7))], emissive: 0.12 });
      for (let i = 0; i < mound.verts.length; i += 3) { const a = Math.atan2(mound.verts[i + 2], mound.verts[i]), w = 1 + 0.16 * Math.sin(a * 4 + wob) + 0.1 * Math.sin(a * 7 - wob) + 0.05 * Math.sin(a * 13 + mound.verts[i + 1] * 3); mound.verts[i] *= w; mound.verts[i + 2] *= w * 0.8; }
      parts.push(M.moved(mound, x, 0, z));
      const tall = 1 + Math.abs(t) * 2.6 + rand() * 1.2, sx = x + (rand() - 0.5) * r, sz = z * 1.25;
      parts.push(spike(sx, sz, -0.4, h * 0.6 + tall, 0.26 + rand() * 0.2, k % 2 ? "#a89274" : "#8e9a8c"), spike(sx + 0.7, sz + 0.2, -0.4, h * 0.5 + tall * 0.5, 0.2, "#94795e"));
      if (k % 3 === 0) parts.push(ball(0.12, "#fff0d2", 0.95, sx, h * 0.6 + tall + 0.06, sz, 10));
    }
    const g = M.merge(...parts);
    return g;
  });
  // The pole its owners once carried it on, broken in two and half buried in the sand beside it, lashed with rotten
  // rope where it broke. Its middle at the origin, lying along x.
  const pole = M.cached(() => {
    const parts = [], wood = "#4a3524", dark = "#33241a", rope = "#6b5a3a";
    const log = (len, r, x, tilt, turn) => {
      const g = M.lathe({ profile: [[r * 0.8, -len / 2], [r, -len / 2 + 0.2], [r * 0.95, len / 2 - 0.3], [r * 0.6, len / 2]], segments: 7, color: (t) => t > 0.85 ? dark : wood });
      M.turnedZ(g, Math.PI / 2 + tilt);
      parts.push(M.moved(M.turnedY(g, turn), x, 0, 0));
    };
    log(4.2, 0.26, -2.3, 0.05, 0.08);
    log(3.1, 0.24, 1.9, -0.08, -0.3);
    for (const x of [-0.6, -0.35]) {
      const band = M.lathe({ profile: [[0.3, -0.07], [0.31, 0.07]], segments: 7, color: () => rope });
      parts.push(M.moved(M.turnedZ(band, Math.PI / 2), x, 0, 0.05));
    }
    return M.merge(...parts);
  });
  // The seal: a lens of sea glass filling the hole, in rings of aqua and teal bound in brass round a pearl; and the
  // hole's collar, brass with a lit line and twenty-one pearls, one for each million bitcoin there will ever be.
  const seal = M.cached(() => {
    const g = M.geometry(), n = 48, R = STONE.hole * 0.98, band = (r0, r1, color, e) => {
      for (let k = 0; k < n; k++) {
        const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, p = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0];
        both(g, r0 ? [p(a0, r0), p(a0, r1), p(a1, r1), p(a1, r0)] : [[0, 0, 0], p(a0, r1), p(a1, r1)], rgb(color), e);
      }
    };
    for (const [a, b, c, e] of [[0, 0.16, "#fff0d2", 0.95], [0.16, 0.2, DECO.gold, 0.5], [0.2, 0.42, "#8fe3dd", 0.7], [0.42, 0.45, DECO.honey, 0.9], [0.45, 0.68, DECO.aqua, 0.6], [0.68, 0.71, DECO.honey, 0.9], [0.71, 0.93, "#2f8f99", 0.55], [0.93, 1, DECO.gold, 0.5]]) band(a * R, b * R, c, e);
    g.castShadow = false;
    return g;
  });
  const rim = M.cached(() => {
    // It follows the hole as it was bored, off true.
    const on = (a, inset, z) => { const r = holeAt(a) - inset; return { x: Math.cos(a) * r, y: Math.sin(a) * r, z }; }, loop = (inset, z, w, color, emissive) => M.tube({ path: (t) => on(t * TAU, inset, z), radius: () => w, rings: 96, segments: 8, colorFn: () => color, emissive });
    const parts = [loop(0.1, 0, 0.17, DECO.gold, 0.38)];
    for (const side of [1, -1]) {
      const lip = (a) => (stoneHalf(holeAt(a), a) - 0.02) * side;
      parts.push(M.tube({ path: (t) => on(t * TAU, 0.02, lip(t * TAU)), radius: () => 0.2, rings: 96, segments: 8, colorFn: () => DECO.gold, emissive: 0.38 }), M.tube({ path: (t) => on(t * TAU, -0.3, lip(t * TAU) + 0.06 * side), radius: () => 0.05, rings: 96, segments: 6, colorFn: () => DECO.honey, emissive: 0.95 }));
      for (let k = 0; k < 21; k++) { const a = k / 21 * TAU + Math.PI / 2, p = on(a, 0.04, lip(a) + 0.17 * side); parts.push(ball(0.15, "#fff0d2", 0.85, p.x, p.y, p.z, 10)); }
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  // The block's beam: a cone of light from the surface (y 0) down `1` unit, scaled to its length by the scene.
  const beam = M.cached(() => {
    const g = M.lathe({ profile: [[2.2, 0], [3.4, -0.5], [4.6, -1]], segments: 16, color: (t) => t < 0.5 ? "#fff4c2" : "#ffcf5a", emissive: 1 });
    const back = M.lathe({ profile: [[4.6, -1], [3.4, -0.5], [2.2, 0]], segments: 16, color: (t) => t < 0.5 ? "#ffcf5a" : "#fff4c2", emissive: 1 });
    const out = M.merge(g, back);
    out.glass = 0.16; out.lightBeam = 1; out.castShadow = false; out.fogPierce = 0.8;
    return out;
  });
  // The surface seen from below: a bright sheet with darker swells, `LAYOUT.radius` and more across.
  const surface = M.cached(() => {
    const g = M.geometry(), N = 10, span = (LAYOUT.radius + 60) * 2, step = span / N, inks = [rgb("#3fb7c9"), rgb("#2a8fb0"), rgb("#58d2d8")];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x0 = -span / 2 + i * step, z0 = -span / 2 + j * step;
      const ids = [[x0, 0, z0], [x0, 0, z0 + step], [x0 + step, 0, z0 + step], [x0 + step, 0, z0]].map(([x, y, z]) => M.pushVert(g, x, y, z));
      M.face(g, ids, inks[(i * 7 + j * 3) % 3], { emissive: 0.85 });
    }
    g.castShadow = false; g.fogPierce = 0.7;
    return g;
  });
  // Squash a built mesh along its axes in place (a fish is narrow, a whale a little flat).
  const squash = (g, sx, sy, sz) => {
    for (let i = 0; i < g.verts.length; i += 3) { g.verts[i] *= sx; g.verts[i + 1] *= sy; g.verts[i + 2] *= sz; }
    return g;
  };
  const ball = (r, color, emissive = 0, x = 0, y = 0, z = 0, segments = 6) =>
    M.moved(M.lathe({ profile: [[0.01, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0.01, r]], segments, color: () => color, emissive }), x, y, z);
  // A flat shape with a dark back and a pale belly: two sheets `th` above and below y 0, from an outline in x, z.
  const plate = (g, pts, top, belly, th, emissive = 0.06) => {
    both(g, pts.map(([x, z]) => [x, th, z]), top, emissive);
    both(g, pts.map(([x, z]) => [x, -th, z]), belly, 0.12);
  };

  // A long jelly: a lit glass bell (`jelly`) and under it tentacles that wind down in long spirals with four frilled
  // oral arms among them (`tentacles`), which the scene turns so they seem to corkscrew. Three colours.
  const JELLY_COLORS = [["#f29aa6", "#ffdcd6"], ["#8fd8ff", "#d8f4ff"], ["#ffb59a", "#ffe8d6"]];
  const jelly = M.cached(() => JELLY_COLORS.map(([bell, tail]) => {
    const body = M.lathe({ profile: [[1.35, 0], [1.4, 0.15], [1.25, 0.55], [0.85, 1.0], [0.01, 1.2]], segments: 14, color: () => bell, emissive: 0.7 });
    const rim = M.ring({ r: 1.36, thickness: 0.06, y: 0.02, segments: 14, color: tail, emissive: 1 });
    const g = M.merge(body, rim);
    g.glass = 0.5; g.castShadow = false;
    return g;
  }));
  const tentacles = M.cached(() => JELLY_COLORS.map(([bell, tail], v) => {
    const parts = [], L = 8 + v * 1.5, N = 7;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * TAU, turns = 2.2 + (k % 3) * 0.4, len = L * (0.75 + (k % 2) * 0.25);
      parts.push(M.tube({
        path: (t) => { const a = a0 + t * turns * TAU, r = 1.15 * (1 - t * 0.55); return { x: Math.cos(a) * r, y: -t * len, z: Math.sin(a) * r }; },
        radius: (t) => 0.06 * (1 - t * 0.7), rings: 48, segments: 4, colorFn: (t) => t > 0.8 ? bell : tail, emissive: 0.9
      }));
    }
    for (let k = 0; k < 4; k++) {
      const a0 = k / 4 * TAU + 0.4;
      parts.push(M.tube({
        path: (t) => ({ x: Math.cos(a0) * (0.25 + Math.sin(t * 9) * 0.12), y: -0.1 - t * L * 0.45, z: Math.sin(a0) * (0.25 + Math.cos(t * 9) * 0.12) }),
        radius: (t) => 0.16 * (1 - t * 0.6), rings: 20, segments: 5, colorFn: () => bell, emissive: 0.75
      }));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  }));

  // A manta ray as the real fish: a broad diamond of swept wings, near black on top with pale shoulder chevrons and a
  // white belly, the two rolled horns of its cephalic fins either side of its wide mouth, a whip of a tail, and here
  // eyes that glow red (`mantaEyes`). Nose to +z; one wing (+x) in two parts, the
  // outer hinged `MANTA_HINGE` out, which the scene mirrors and flexes.
  const MANTA_TOP = rgb("#142b3a"), MANTA_BELLY = rgb("#dfe6ee"), MANTA_MARK = rgb("#d3dbe6"), MANTA_HINGE = 2.7;
  const mantaBody = M.cached(() => {
    const g = M.geometry();
    plate(g, [[0, 2.1], [0.95, 1.4], [1.0, -0.6], [0.55, -1.9], [0, -2.2], [-0.55, -1.9], [-1.0, -0.6], [-0.95, 1.4]], MANTA_TOP, MANTA_BELLY, 0.28);
    both(g, [[0, 0.42, 1.5], [0.55, 0.36, 0.7], [0.45, 0.34, -1.3], [0, 0.32, -1.8], [-0.45, 0.34, -1.3], [-0.55, 0.36, 0.7]], MANTA_TOP, 0.06);
    for (const s of [-1, 1]) {
      both(g, [[s * 0.25, 0.4, 1.0], [s * 0.95, 0.3, 0.75], [s * 0.5, 0.36, 0.2]], MANTA_MARK, 0.1);
    }
    const parts = [g, M.box({ w: 1.25, h: 0.16, d: 0.22, color: "#0b0d15", offset: { x: 0, y: -0.06, z: 2.08 } }),
      M.box({ w: 0.09, h: 0.07, d: 5.2, color: "#10232f", offset: { x: 0, y: 0, z: -4.7 } }),
      M.box({ w: 0.04, h: 0.35, d: 0.45, color: "#142b3a", offset: { x: 0, y: 0.45, z: -1.85 } })];
    for (const s of [-1, 1]) {
      parts.push(M.tube({ path: (t) => ({ x: s * (0.82 - t * 0.12), y: -0.05 - t * 0.35 + Math.sin(t * 3) * 0.12, z: 1.75 + t * 1.0 }),
        radius: (t) => 0.13 * (1 - t * 0.4), rings: 6, segments: 5, colorFn: () => "#1d3a48" }));
      for (let k = 0; k < 5; k++) parts.push(M.box({ w: 0.3, h: 0.02, d: 0.05, color: "#8d96a6", offset: { x: s * 0.55, y: -0.3, z: 1.1 - k * 0.22 } }));
    }
    const out = M.merge(...parts);
    out.castShadow = false;
    return out;
  });
  const mantaWing = M.cached(() => {
    const inner = M.geometry(), outer = M.geometry();
    plate(inner, [[0.9, 1.4], [MANTA_HINGE, 0.55], [MANTA_HINGE, -1.15], [0.95, -1.7]], MANTA_TOP, MANTA_BELLY, 0.17);
    both(inner, [[1.0, 0.19, 0.9], [2.2, 0.19, 0.45], [1.3, 0.19, 0.2]], MANTA_MARK, 0.1);
    plate(outer, [[0, 0.55], [3.2, -1.0], [2.7, -1.35], [0, -1.15]], MANTA_TOP, MANTA_BELLY, 0.08);
    inner.castShadow = outer.castShadow = false;
    return { inner, outer };
  });
  // Its eyes, apart from the body so the scene can let them glow: a round red lens in a darker rim on each side.
  const mantaEyes = M.cached(() => {
    const g = M.merge(...[-1, 1].flatMap((s) => [ball(0.15, "#5c0f14", 0.25, s * 0.93, 0.12, 1.2, 12), ball(0.155, "#ff2a22", 1, s * 0.99, 0.13, 1.3, 14)]));
    g.fogPierce = 0.5; g.castShadow = false;
    return g;
  });

  // A great whale, humpback-shaped, 20 m nose (+z) to tail: a long dark body, a pale grooved throat, knobbled head,
  // a small dorsal fin, long pale flippers (`whaleFlipper`, +x, mirrored by the scene) and broad flukes
  // (`whaleFlukes`), which beat. Rows of glowing spots along each flank make it a creature of this sea.
  const WHALE = [[0.25, -10], [0.7, -8.5], [1.5, -6], [2.4, -3], [2.9, 0], [2.9, 2.5], [2.5, 5], [1.8, 7.2], [0.9, 8.8], [0.01, 9.5]];
  const whaleR = (z) => {
    for (let k = 1; k < WHALE.length; k++) if (z <= WHALE[k][1]) {
      const [r0, z0] = WHALE[k - 1], [r1, z1] = WHALE[k];
      return r0 + (r1 - r0) * (z - z0) / (z1 - z0);
    }
    return 0;
  };
  const whaleBody = M.cached(() => {
    const body = squash(M.turnedX(M.lathe({ profile: WHALE, segments: 16, color: () => "#1f4a5e", emissive: 0.05 }), Math.PI / 2), 1, 0.8, 1);
    const parts = [body];
    for (let x = -1.5; x <= 1.5; x += 0.3) {
      const r = whaleR(4.5);
      parts.push(M.box({ w: 0.1, h: 0.05, d: 6.5, color: "#b9c6dd", emissive: 0.1, offset: { x, y: -Math.sqrt(Math.max(0, r * r - x * x)) * 0.8 - 0.01, z: 3.8 } }));
    }
    for (let z = -7; z <= 7; z += 1.2) for (const s of [-1, 1]) for (const a of [0.15, 0.55]) {
      const r = whaleR(z) + 0.04;
      parts.push(M.box({ w: 0.2, h: 0.2, d: 0.2, color: a > 0.3 ? "#6ff6ff" : "#ffdf9c", emissive: 1, offset: { x: s * r * Math.cos(a), y: r * Math.sin(a) * 0.8, z } }));
    }
    for (let k = 0; k < 9; k++) {
      const z = 6 + (k % 3) * 0.9, x = (Math.floor(k / 3) - 1) * 0.55, r = whaleR(z);
      parts.push(M.box({ w: 0.22, h: 0.16, d: 0.22, color: "#356577", offset: { x, y: Math.sqrt(Math.max(0, r * r - x * x)) * 0.8, z } }));
    }
    for (const s of [-1, 1]) parts.push(M.box({ w: 0.18, h: 0.18, d: 0.18, color: "#d8f4ff", emissive: 0.8, offset: { x: s * (whaleR(5.4) - 0.05), y: -0.25, z: 5.4 } }));
    const fin = M.geometry();
    both(fin, [[0, 1.6, -3], [0, 2.5, -4.7], [0, 1.4, -5.3]], rgb("#1f4a5e"), 0.05);
    parts.push(fin);
    const g = M.merge(...parts);
    return g;
  });
  const whaleFlipper = M.cached(() => {
    const g = M.geometry();
    plate(g, [[0, 0.9], [6.4, -1.3], [6.6, -1.9], [0, -0.6]], rgb("#2f5d70"), rgb("#c9d4e6"), 0.12);
    const parts = [g];
    for (let k = 1; k < 7; k++) parts.push(M.box({ w: 0.2, h: 0.18, d: 0.2, color: "#7ff6ff", emissive: 1, offset: { x: k * 0.95, y: 0, z: 0.9 - k * 0.34 } }));
    const out = M.merge(...parts);
    out.castShadow = false;
    return out;
  });
  const whaleFlukes = M.cached(() => {
    const g = M.geometry();
    for (const s of [-1, 1]) plate(g, [[0, 0.3], [s * 4.2, -1.4], [s * 3.6, -2.0], [0, -0.8]], rgb("#1f4a5e"), rgb("#c9d4e6"), 0.1);
    g.castShadow = false;
    return g;
  });

  // A seahorse a metre tall, its belly forward (+z), its tail curled under it: a chain of ridged segments, a long
  // snout, a crown, a glowing eye and a fluttering dorsal fin. Three colours.
  const SEAHORSE_SPINE = [[0.04, -0.02], [0.0, 0.06], [0.05, 0.14], [0.14, 0.15], [0.21, 0.07], [0.3, -0.01], [0.42, -0.04], [0.55, -0.02], [0.68, 0.03], [0.8, 0.05], [0.91, 0.02], [1.0, -0.03]];
  const SEAHORSE_R = [0.025, 0.03, 0.035, 0.04, 0.045, 0.055, 0.07, 0.09, 0.1, 0.085, 0.065, 0.085];
  const seahorse = M.cached(() => [["#ffb347", "#ffe08a"], ["#e8717c", "#ffd9cf"], ["#7dffd4", "#d6fff3"]].map(([c, fin]) => {
    const parts = SEAHORSE_SPINE.map(([y, z], k) => ball(SEAHORSE_R[k], c, 0.45, 0, y, z));
    parts.push(M.tube({ path: (t) => ({ x: 0, y: 1.0 - t * 0.07, z: 0.02 + t * 0.3 }), radius: (t) => 0.035 * (1 - t * 0.4), rings: 3, segments: 5, colorFn: () => c, emissive: 0.45 }));
    parts.push(M.box({ w: 0.05, h: 0.1, d: 0.06, color: fin, emissive: 0.7, offset: { x: 0, y: 1.12, z: -0.05 } }));
    for (const s of [-1, 1]) parts.push(M.box({ w: 0.03, h: 0.04, d: 0.04, color: "#ffffff", emissive: 1, offset: { x: s * 0.07, y: 1.03, z: 0.03 } }));
    const f = M.geometry();
    both(f, [[0, 0.55, -0.09], [0, 0.6, -0.22], [0, 0.72, -0.21], [0, 0.79, -0.06]], rgb(fin), 0.8);
    parts.push(f);
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  }));

  // An octopus: a soft mantle leaning back (`octoMantle`, its foot at the origin, eyes toward +z) and one arm segment
  // for each step of its taper (`octoArm()[k]`, along +z, `OCTO.seg` long), which the scene strings into eight
  // curling arms. Suckers underneath, and glowing rings on every other segment.
  const OCTO = Object.freeze({ seg: 0.42, segs: 7, x: 13, z: -17 });
  const octoMantle = M.cached(() => {
    const body = M.moved(M.turnedX(M.lathe({ profile: [[0.75, 0], [0.95, 0.35], [1.0, 0.9], [0.85, 1.6], [0.5, 2.1], [0.01, 2.3]], segments: 12,
      color: (t) => t > 0.6 ? "#c2386b" : "#a8305e", emissive: 0.12 }), -0.45), 0, 0.3, -0.15);
    const web = M.lathe({ profile: [[1.3, 0.08], [0.7, 0.5]], segments: 12, color: () => "#8a2a52", emissive: 0.1 });
    const parts = [body, web];
    for (const s of [-1, 1]) {
      parts.push(ball(0.22, "#ffd77a", 0.5, s * 0.62, 0.75, 0.55));
      parts.push(M.box({ w: 0.08, h: 0.16, d: 0.06, color: "#140a10", offset: { x: s * 0.7, y: 0.75, z: 0.74 } }));
    }
    const rand = mulberry32(33);
    for (let k = 0; k < 14; k++) {
      const a = rand() * TAU, h = 0.6 + rand() * 1.3, r = 0.95 - (h - 0.6) * 0.35;
      parts.push(M.box({ w: 0.12, h: 0.12, d: 0.12, color: k % 2 ? "#7ff6ff" : "#ffdf9c", emissive: 1, offset: { x: Math.cos(a) * r, y: h, z: Math.sin(a) * r - h * 0.25 } }));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  const octoArm = M.cached(() => {
    const out = [];
    for (let k = 0; k < OCTO.segs; k++) {
      const r0 = 0.2 * (1 - k / OCTO.segs * 0.85), r1 = 0.2 * (1 - (k + 1) / OCTO.segs * 0.85), rm = (r0 + r1) / 2;
      const parts = [M.lathe({ profile: [[r0, 0], [r1, OCTO.seg]], segments: 6, color: () => "#b03462", emissive: 0.1 })];
      if (k % 2) parts.push(M.ring({ r: rm + 0.012, thickness: 0.022, y: OCTO.seg * 0.5, segments: 6, color: "#7ff6ff", emissive: 1 }));
      const g = M.turnedX(M.merge(...parts), Math.PI / 2);
      const s = [g];
      for (const z of [0.25, 0.75]) s.push(M.box({ w: rm * 0.8, h: 0.05, d: rm * 0.8, color: "#ffd3e0", emissive: 0.3, offset: { x: 0, y: -rm * 0.9, z: OCTO.seg * z } }));
      const merged = M.merge(...s);
      merged.castShadow = false;
      out.push(merged);
    }
    return out;
  });

  // Coral reefs on the floor, each one merged mesh in world space round its middle (`REEFS`): a mound of rubble,
  // brain coral, branching coral with lit tips, standing sea fans, clusters of tube coral and flat plate coral. The
  // fish (`fish`) live in them.
  const REEFS = Object.freeze([{ x: 24, z: 8, r: 9, seed: 5 }, { x: -24, z: -12, r: 8, seed: 9 }]);
  const reef = M.cached(() => REEFS.map((R) => {
    const rand = mulberry32(R.seed), parts = [];
    const spot = (spread) => { const a = rand() * TAU, d = Math.sqrt(rand()) * R.r * spread, x = R.x + Math.cos(a) * d, z = R.z + Math.sin(a) * d; return [x, floorAt(x, z), z]; };
    const polyps = (x, y, z, r, n, col) => { for (let k = 0; k < n; k++) { const a = rand() * TAU, v = rand() * 1.2; parts.push(ball(0.035, col, 1, x + Math.cos(a) * Math.cos(v) * r, y + Math.sin(v) * r, z + Math.sin(a) * Math.cos(v) * r, 4)); } };
    // The reef's bed: old coral rock, rough and dark, the living corals growing on it.
    for (let k = 0; k < 9; k++) {
      const [x, y, z] = spot(0.8), sz = 0.9 + rand() * 1.4;
      parts.push(M.moved(squash(M.lathe({ profile: [[sz, -0.4], [sz * 1.1, sz * 0.25], [sz * 0.75, sz * 0.6], [sz * 0.3, sz * 0.8], [0.01, sz * 0.85]], segments: 8, color: () => rand() < 0.5 ? "#4a4038" : "#54493e", emissive: 0.03 }), 1, 0.7, 1), x, y, z));
    }
    // Brain coral: a dome ridged all over with winding grooves, in the tans and greens of the real thing.
    for (let k = 0; k < 6; k++) {
      const [x, y, z] = spot(0.75), r = 0.45 + rand() * 0.55, [c1, c2] = [["#c9a46a", "#8a6a3a"], ["#9aa85a", "#5e6a2e"], ["#d89a8a", "#9a5a4e"]][k % 3];
      const prof = [];
      for (let j = 0; j <= 8; j++) { const a = j / 8 * Math.PI / 2; prof.push([Math.max(0.01, Math.cos(a) * r), Math.sin(a) * r * 0.8]); }
      const dome = M.lathe({ profile: prof, segments: 18, color: () => c1, emissive: 0.06 });
      const grooves = [];
      for (let j = 0; j < 7; j++) {
        const a0 = rand() * TAU, v0 = 0.15 + rand() * 0.9;
        grooves.push(M.tube({ path: (t) => { const a = a0 + Math.sin(t * 9 + j) * 0.5 + t * 1.2, v = v0 + Math.cos(t * 7) * 0.25; return { x: Math.cos(a) * Math.cos(v) * r * 1.01, y: Math.sin(v) * r * 0.81, z: Math.sin(a) * Math.cos(v) * r * 1.01 }; },
          radius: () => r * 0.035, rings: 16, segments: 4, colorFn: () => c2 }));
      }
      parts.push(M.moved(M.merge(dome, ...grooves), x, y + 0.05, z));
    }
    // Staghorn coral: thick branches curving up and out to rounded, paler tips, a few glowing polyps on them.
    const branch = (x, y, z, len, yaw, tilt, depth, col, tip) => {
      const bend = 0.25 + rand() * 0.25, path = (t) => { const tl = tilt * (1 - t * bend); return { x: x + Math.sin(tl) * Math.cos(yaw) * len * t, y: y + Math.cos(tl) * len * t, z: z + Math.sin(tl) * Math.sin(yaw) * len * t }; };
      parts.push(M.tube({ path, radius: (t) => 0.075 * depth * (1 - t * 0.35), rings: 4, segments: 6, colorFn: (t) => t > 0.85 ? tip : col, emissive: 0.08 }));
      const e = path(1);
      if (depth <= 1) { parts.push(ball(0.07, tip, 0.35, e.x, e.y, e.z, 6)); if (rand() < 0.5) parts.push(ball(0.03, "#9ff6ff", 1, e.x, e.y + 0.06, e.z, 4)); return; }
      for (let k = 0; k < 2 + (rand() < 0.5 ? 1 : 0); k++) branch(e.x, e.y, e.z, len * 0.72, yaw + (k - 1) * 1.1 + rand() * 0.5, 0.35 + rand() * 0.45, depth - 1, col, tip);
    };
    for (let k = 0; k < 6; k++) {
      const [x, y, z] = spot(0.85), [col, tip] = [["#c9606a", "#ffe0d2"], ["#e0a070", "#ffe6c8"], ["#c8d070", "#f4f8c8"], ["#e08aa0", "#ffd8e2"]][k % 4];
      for (let j = 0; j < 3; j++) branch(x + (rand() - 0.5) * 0.4, y, z + (rand() - 0.5) * 0.4, 0.6 + rand() * 0.4, rand() * TAU, 0.2 + rand() * 0.4, 3, col, tip);
    }
    // Table coral: a short trunk under broad flat plates, fluted round their rims, one over another.
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = spot(0.7), r = 0.8 + rand() * 0.7, col = ["#8aa86a", "#b89a6a", "#7a9aa8"][k % 3];
      parts.push(M.moved(M.lathe({ profile: [[0.18, 0], [0.13, 0.5], [0.2, 0.7]], segments: 7, color: () => col }), x, y, z));
      for (let tier = 0; tier < 2; tier++) {
        const rr = r * (1 - tier * 0.35), yy = y + 0.7 + tier * 0.28, prof = [];
        for (let j = 0; j <= 6; j++) { const t = j / 6; prof.push([Math.max(0.01, t * rr), 0.04 * Math.sin(t * Math.PI) + t * t * 0.08]); }
        const plate = M.lathe({ profile: prof, segments: 22, color: (t) => t > 0.8 ? "#e8f0c8" : col, emissive: 0.06 });
        const under = M.lathe({ profile: prof.slice().reverse(), segments: 22, color: () => col });
        parts.push(M.moved(M.merge(plate, under), x + tier * 0.15, yy, z));
      }
    }
    // Pillar coral: upright fingers in a cluster, rounded at their tops and fuzzy with polyps.
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = spot(0.7);
      for (let j = 0; j < 6; j++) {
        const h = 0.6 + rand() * 1.1, ox = (rand() - 0.5) * 0.7, oz = (rand() - 0.5) * 0.7, rr = 0.1 + rand() * 0.06;
        parts.push(M.moved(M.lathe({ profile: [[rr * 1.1, 0], [rr, h * 0.8], [rr * 0.8, h * 0.95], [0.01, h]], segments: 7, color: () => "#d8c49a", emissive: 0.06 }), x + ox, y, z + oz));
        polyps(x + ox, y + h * 0.6, z + oz, rr * 1.2, 3, "#ffe7a6");
      }
    }
    // Soft coral: a short stalk branching into puffs of lobes, pink and orange, glowing faintly as this sea's do.
    for (let k = 0; k < 6; k++) {
      const [x, y, z] = spot(0.8), col = ["#ff8aa8", "#ff9a5a", "#ffc46b"][k % 3];
      parts.push(M.moved(M.lathe({ profile: [[0.12, 0], [0.08, 0.35], [0.1, 0.45]], segments: 6, color: () => "#e8d8c8" }), x, y, z));
      for (let j = 0; j < 9; j++) { const a = rand() * TAU, d = rand() * 0.35; parts.push(ball(0.12 + rand() * 0.08, col, 0.3, x + Math.cos(a) * d, y + 0.45 + rand() * 0.35, z + Math.sin(a) * d, 6)); }
    }
    // Vase sponges, open at the top and dark inside, and thin sea whips swaying up from the rock.
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = spot(0.75), h = 0.6 + rand() * 0.6, col = k % 2 ? "#b04a5c" : "#e0884a";
      parts.push(M.moved(M.lathe({ profile: [[0.12, 0], [0.22, h * 0.5], [0.3, h], [0.24, h], [0.16, h * 0.5], [0.05, 0.1]], segments: 10, color: (t) => t > 0.5 ? "#3a2226" : col, emissive: 0.08 }), x, y, z));
    }
    for (let k = 0; k < 8; k++) {
      const [x, y, z] = spot(0.9), h = 1.2 + rand() * 1.4, ph = rand() * TAU;
      parts.push(M.tube({ path: (t) => ({ x: x + Math.sin(t * 3 + ph) * 0.15 * t, y: y + t * h, z: z + Math.cos(t * 2 + ph) * 0.15 * t }), radius: (t) => 0.025 * (1 - t * 0.6), rings: 8, segments: 4, colorFn: () => k % 2 ? "#e85a6a" : "#f0a040", emissive: 0.15 }));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  }));
  // Reef fish, 40 cm long, nose to +z and narrow: a blue tang, a clownfish, and a neon fish of this sea.
  const fish = M.cached(() => [
    { body: (t) => t < 0.2 ? "#ffd23f" : "#2d6cff", tail: "#ffd23f", glow: 0.35 },
    { body: (t) => (t > 0.3 && t < 0.42) || (t > 0.62 && t < 0.74) ? "#ffffff" : "#ff7a1a", tail: "#ff7a1a", glow: 0.35 },
    { body: (t) => t > 0.5 ? "#7cf7ff" : "#3a8dff", tail: "#ffb35c", glow: 0.75 }
  ].map(({ body, tail, glow }) => {
    const b = squash(M.turnedX(M.lathe({ profile: [[0.01, 0], [0.05, 0.03], [0.09, 0.12], [0.1, 0.2], [0.085, 0.3], [0.05, 0.37], [0.01, 0.4]], segments: 8, color: body, emissive: glow }), Math.PI / 2), 0.45, 1, 1);
    const f = M.geometry(), tc = rgb(tail);
    both(f, [[0, 0, 0.01], [0, 0.11, -0.12], [0, -0.11, -0.12]], tc, glow);
    both(f, [[0, 0.09, 0.1], [0, 0.16, 0.17], [0, 0.09, 0.27]], tc, glow);
    const parts = [b, f];
    for (const s of [-1, 1]) parts.push(M.box({ w: 0.02, h: 0.03, d: 0.03, color: "#ffffff", emissive: 0.9, offset: { x: s * 0.04, y: 0.02, z: 0.32 } }));
    const g = M.moved(M.merge(...parts), 0, 0, -0.2);
    g.castShadow = false;
    return g;
  }));
  // The kelp forest (`GROVE`): giant kelp far taller than the rest, its blades and gas bulbs glowing (`giantKelp`, three
  // heights), round an organ of kelp pipes (`organPipe`, a pipe of unit height the scene stands at each pipe's
  // height) and, in the middle, the giant clam that sings (`clam`: its lower shell, and the upper one hinged at the
  // back, which the scene opens as the soprano sings, round a glowing pearl).
  const GROVE = Object.freeze({ x: -30, z: 24, r: 13 });
  const giantKelp = M.cached(() => [14, 18, 23].map((H, v) => {
    const at = (t) => ({ x: Math.sin(t * 3 + v) * 0.6 * t, y: t * H, z: Math.cos(t * 2.3 + v) * 0.5 * t });
    const parts = [M.tube({ path: at, radius: (t) => 0.07 - t * 0.03, rings: 16, segments: 5, colorFn: (t) => t < 0.4 ? "#4a3a1a" : "#6b5a24", emissive: 0.1 })];
    const g = M.geometry(), rand = mulberry32(120 + v);
    for (let y = 1.1, k = 0; y < H - 0.3; y += 0.6, k++) {
      const p = at(y / H), yaw = k * 2.4 + rand() * 0.5, len = 1.8 + rand() * 1.4;
      frond(g, p.x, p.y, p.z, len, 0.43 + rand() * 0.24, yaw, 0.9 + rand() * 0.4, 0.5, "#305a32", ["#94bf59", "#c9ad55", "#6fbf85"][v], k % 3 ? "#8adab5" : "#e0bd6d", rand() * TAU);
      parts.push(ball(0.09, k % 4 ? "#e0c45a" : "#7ffcff", 0.9, p.x + Math.cos(yaw) * 0.1, p.y, p.z + Math.sin(yaw) * 0.1, 5));
    }
    parts.push(g);
    const out = M.merge(...parts);
    out.castShadow = false;
    return out;
  }));
  // An organ pipe, a metre tall for the scene to stretch: teal lacquer on a brass foot, a lit mouth, a pearl-lined top.
  const organPipe = M.cached(() => {
    const g = M.merge(
      M.lathe({ profile: [[0.34, 0], [0.36, 0.02], [0.3, 0.05], [0.28, 0.08], [0.28, 0.985], [0.32, 1]], segments: 20, color: (t) => t < 0.5 ? DECO.gold : t < 0.8 ? DECO.teal : DECO.gold, emissive: 0.22 }),
      M.lathe({ profile: [[0.285, 0.2], [0.285, 0.206]], segments: 20, color: () => DECO.honey, emissive: 0.9 }), M.lathe({ profile: [[0.285, 0.9], [0.285, 0.906]], segments: 20, color: () => DECO.honey, emissive: 0.9 }),
      M.lathe({ profile: [[0.32, 1], [0.01, 1.002]], segments: 20, color: () => "#ffe6b8", emissive: 1 }),
      M.box({ w: 0.26, h: 0.035, d: 0.08, color: DECO.ink, offset: { x: 0, y: 0.14, z: 0.26 } }), M.box({ w: 0.2, h: 0.012, d: 0.02, color: "#9fe9e2", emissive: 1, offset: { x: 0, y: 0.135, z: 0.305 } }));
    g.castShadow = false;
    return g;
  });
  const clam = M.cached(() => {
    // Each valve a shallow bowl with a deeply waved lip, pale growth bands outside, nacre within, its lip lined in gold.
    const N = 60, valve = (up) => {
      const g = M.geometry(), at = (k, t, d = 0) => {
        const a = k / N * TAU, front = 0.5 + 0.5 * Math.sin(a), w = 0.17 * front * t * t * Math.cos(a * 11), r = 2.1 * Math.sin(t * 1.35) / Math.sin(1.35) * (1 + w * 0.3), y = (0.75 * t * t + w) * (up ? 0.85 : 1) + d;
        return [Math.cos(a) * r, up ? -y + 0.1 : y, Math.sin(a) * r];
      };
      const OUT = [rgb("#d9c7a6"), rgb("#8fa79c")], IN = [rgb("#f3dfd0"), rgb("#a9d8d2")];
      for (let k = 0; k < N; k++) {
        for (let j = 0; j < 8; j++) {
          const q = (d) => [at(k, j / 8, d), at(k + 1, j / 8, d), at(k + 1, (j + 1) / 8, d), at(k, (j + 1) / 8, d)];
          both(g, q(0), mix(OUT[0], OUT[1], (j % 2) * 0.55), 0.14);
          both(g, q(0.06), mix(IN[0], IN[1], 0.5 + 0.5 * Math.sin(j * 0.9 + k * 0.2)), 0.22);
        }
        const a = at(k, 1, 0.03), b = at(k + 1, 1, 0.03);
        both(g, [[a[0], a[1] - 0.05, a[2]], [b[0], b[1] - 0.05, b[2]], [b[0], b[1] + 0.05, b[2]], [a[0], a[1] + 0.05, a[2]]], rgb(DECO.honey), 0.75);
      }
      return g;
    };
    const lower = M.merge(valve(false), M.moved(squash(ball(1.25, DECO.wine, 0.2, 0, 0, 0, 24), 1, 0.2, 1), 0, 0.3, 0)), upper = M.moved(valve(true), 0, 0.1, 2.05);
    const pearl = ball(0.42, "#fff0d2", 0.95, 0, 0.82, 0, 18);
    for (const g of [lower, upper, pearl]) g.castShadow = false;
    return { lower, upper, pearl };
  });
  // ---- Rock, for every room's wall and roof
  // How far in (0) or out (1) a cave's rock stands at bearing `a` and height angle `v`: broad buttresses, cracks running
  // up it, and beds of stone that step out over one another, as `seed` laid them.
  const rough = (a, v, seed) => {
    const bed = v * 5.5 + 0.35 * Math.sin(a * 4 + seed) + 0.2 * Math.sin(a * 9 - seed), step = bed - Math.floor(bed);
    return clamp01(0.36 * (0.5 + 0.5 * Math.sin(a * 5 + seed + Math.sin(v * 3 + seed) * 1.4)) + 0.26 * Math.abs(Math.sin(a * 11 - v * 4 + seed * 2)) + 0.3 * step + 0.08 * Math.sin(a * 31 + v * 23 + seed));
  };
  // A cave's wall and roof seen from inside: facets of rock over the sphere `c` ({ x, y, z, R, floor }), standing between
  // `from` and `to` times its radius, darker in its cracks and banded as it was laid; `skip(x, y, z)` leaves doors open
  // and `flat(a, v)` gives a share to hold flush (a window's bay).
  const rockWall = (c, { from = 1, to = 1.1, low, high, seed = 1, skip, flat, NL = 92, NV = 28, v0 = Math.asin((c.floor - c.y) / c.R) }) => {
    const g = M.geometry(), rand = mulberry32(seed * 977 + 5), a0 = rgb(low), a1 = rgb(high), ids = [], pts = [], deep = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i < NL; i++) {
      const a = (i + (j % 2) * 0.5 + (j && j < NV ? (rand() - 0.5) * 0.45 : 0)) / NL * TAU, v = v0 + (j + (j > 1 && j < NV ? (rand() - 0.5) * 0.4 : 0)) / NV * (Math.PI / 2 - v0), d = rough(a, v, seed), f = flat ? flat(a, v) : 0;
      const k = from + (to - from) * (d + (0.5 - d) * f), p = [c.x + Math.cos(a) * Math.cos(v) * c.R * k, j ? c.y + Math.sin(v) * c.R * k : c.floor - 0.05, c.z + Math.sin(a) * Math.cos(v) * c.R * k];
      pts.push(p); deep.push(d); ids.push(M.pushVert(g, ...p));
    }
    const tri = (q, j) => {
      const x = (pts[q[0]][0] + pts[q[1]][0] + pts[q[2]][0]) / 3, y = (pts[q[0]][1] + pts[q[1]][1] + pts[q[2]][1]) / 3, z = (pts[q[0]][2] + pts[q[1]][2] + pts[q[2]][2]) / 3;
      if (skip && skip(x, y, z)) return;
      const d = (deep[q[0]] + deep[q[1]] + deep[q[2]]) / 3, h = j / NV, band = 0.5 + 0.5 * Math.sin(y * 2.1 + Math.sin(x * 0.5 + z * 0.4) * 1.2 + seed);
      let col = mix(mix(a0, a1, h * 0.7 + (1 - d) * 0.3), rgb("#7c8078"), band * 0.16);
      col = mix(col, [6, 16, 22], clamp01(d - 0.45) * 0.75);
      M.face(g, q.map((k) => ids[k]), col, { emissive: 0.07 + (1 - d) * 0.07 });
    };
    for (let j = 0; j < NV; j++) for (let i = 0; i < NL; i++) {
      const p = j * NL + i, q = j * NL + (i + 1) % NL, r = p + NL, s = q + NL;
      if (j % 2) { tri([p, q, s], j); tri([p, s, r], j); } else { tri([p, q, r], j); tri([q, s, r], j); }
    }
    g.castShadow = false;
    return g;
  };
  // A spike of dripstone, ringed as it grew, from its root at `y0` to its wet pale tip at `y1`.
  const spike = (x, z, y0, y1, r, color) => {
    const n = 7, len = Math.abs(y1 - y0), up = y1 > y0, prof = [];
    for (let k = 0; k <= n; k++) { const t = k / n; prof.push([Math.max(0.015, r * Math.pow(1 - t, 0.75) * (1 + (k % 2 ? 0.1 : -0.06))), up ? y0 + len * t : y0 - len * t]); }
    if (!up) prof.reverse();
    return M.moved(M.lathe({ profile: prof, segments: 9, color: (t) => (up ? t : 1 - t) > 0.8 ? "#d8e4da" : color, emissive: 0.1 }), x, 0, z);
  };
  const DRIPSTONE = ["#7d9493", "#66868b", "#978c7f"];
  // Stalactites over a room and stalagmites under its wall: `n` hung between `r0` and `r1` from the middle, no longer
  // than `long`, and `m` standing between `s0` and `s1`, none where `keep(x, z)` says no.
  const dripstone = (c, { n, r0, r1, least = 1.2, long, m: stand, s0, s1, seed, keep }) => {
    const rand = mulberry32(seed), parts = [];
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996 + seed, r = r0 + Math.sqrt((k + 0.5) / n) * (r1 - r0), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, top = c.y + Math.sqrt(Math.max(0, c.R ** 2 - r * r)) + 0.7, w = 0.16 + rand() * 0.3;
      parts.push(spike(x, z, top, top - least - rand() * long, w, DRIPSTONE[k % 3]));
      if (rand() < 0.6) parts.push(spike(x + w * 1.5, z + w, top, top - least * 0.8 - rand() * long * 0.5, w * 0.6, DRIPSTONE[(k + 1) % 3]));
    }
    for (let k = 0; k < stand; k++) {
      const a = rand() * TAU, r = s0 + rand() * (s1 - s0), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, h = 0.4 + rand() * 1.5, w = 0.18 + rand() * 0.28;
      if (!keep(x, z)) continue;
      parts.push(spike(x, z, c.floor - 0.1, c.floor + h, w, DRIPSTONE[k % 3]), spike(x + w * 1.4, z - w, c.floor - 0.1, c.floor + h * 0.5, w * 0.7, DRIPSTONE[(k + 2) % 3]));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  };
  // takes the light from the upper left and a polished face, facing +z, `size` metres to the outline's unit (it stands
  // 2.54 of them tall). `inks` are its shadow, its slope, its highlight and its face from foot to head (`INKS`).
  const INKS = Object.freeze({ orange: ["#5e2404", "#c86408", "#fff0c4", "#d96a06", "#f7931a"], gold: ["#5a300c", "#d08a2a", "#fff6da", "#e0a23c", "#ffdc92"] });
  const bitcoinMark = (size, inks = INKS.gold) => {
    const g = M.geometry(), rings = BL.factoryModels.bitcoinOutline().map((ring) => ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-4; }));
    const grown = (w) => rings.map((ring) => ring.map(([x, y], i) => {
      const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], al = Math.hypot(x - a[0], y - a[1]), bl = Math.hypot(b[0] - x, b[1] - y);
      const ax = (a[1] - y) / al, ay = (x - a[0]) / al, bx = (y - b[1]) / bl, by = (b[0] - x) / bl, k = w / Math.max(0.35, 1 + ax * bx + ay * by);
      return [x + (ax + bx) * k, y + (ay + by) * k];
    }));
    const band = (from, z0, to, z1, shade) => from.forEach((ring, n) => ring.forEach((p, i) => {
      const j = (i + 1) % ring.length, q = ring[j], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, light = ((q[1] - p[1]) * 0.6 + (q[0] - p[0]) * 0.8) / l;
      M.face(g, [M.pushVert(g, ...p, z0), M.pushVert(g, ...to[n][i], z1), M.pushVert(g, ...to[n][j], z1), M.pushVert(g, ...q, z0)].reverse(), shade(light), { emissive: 0.34 + 0.4 * Math.max(0, light) });
    }));
    const [dark, mid, bright, foot0, head] = inks.map(rgb);
    const slope = (light) => light > 0 ? mix(mid, bright, light) : mix(mid, dark, -light), foot = grown(0.045), crown = grown(-0.06);
    band(foot, 0, foot, 0.06, () => dark); band(foot, 0.06, crown, 0.2, slope);
    // The face, filled span by span so the two counters stay open.
    const levels = new Set(), edges = [];
    for (const ring of crown) ring.forEach(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; levels.add(y); if (v !== y) edges.push({ x, y, v, slope: (u - x) / (v - y) }); });
    const rows = [...levels].sort((a, b) => a - b);
    for (let i = 1; i < rows.length; i++) {
      const lo = rows[i - 1], hi = rows[i], half = (lo + hi) / 2;
      if (hi - lo < 1e-8) continue;
      const cuts = edges.filter((e) => (e.y > half) !== (e.v > half)).map((e) => [e.x + (lo - e.y) * e.slope, e.x + (hi - e.y) * e.slope]).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      for (let j = 0; j + 1 < cuts.length; j += 2) {
        const a = cuts[j], b = cuts[j + 1], pts = [[a[0], lo]];
        if (b[0] - a[0] > 1e-8) pts.push([b[0], lo]);
        pts.push([b[1], hi]);
        if (b[1] - a[1] > 1e-8) pts.push([a[1], hi]);
        if (pts.length > 2) M.face(g, pts.map(([x, y]) => M.pushVert(g, x, y, 0.2)), mix(foot0, head, (half + 1.3) / 2.6), { emissive: 0.36 });
      }
    }
    for (let i = 0; i < g.verts.length; i++) g.verts[i] *= size;
    return g;
  };
  // A bitcoin standing on its edge, `R` its radius, centred on the origin: on both faces the gold mark raised over deep
  // orange enamel cut in fine rays, in a ring of gold pearls and a polished gold rim.
  const bitcoinCoin = (R) => {
    const face = () => {
      const g = M.geometry(), N = 72, deep = rgb("#8a3906"), warm = rgb("#e07a10"), lit = rgb("#ffa83a"), rows = [0, 0.3, 0.55, 0.8], z = (k, j) => R * (0.072 + (j && k % 2 ? 0.008 : 0)), at = (k, j) => [Math.sin(k / N * TAU) * R * rows[j], Math.cos(k / N * TAU) * R * rows[j], z(k, j)];
      for (let k = 0; k < N; k++) for (let j = 0; j < 3; j++) {
        const a = (k + 0.5) / N * TAU, sheen = Math.pow(Math.max(0, Math.cos(a + 0.75)), 3) * 0.75 + Math.pow(Math.max(0, -Math.cos(a + 0.75)), 6) * 0.3, c = mix(mix(deep, warm, 0.3 + j * 0.16 + (k % 2) * 0.16), lit, sheen);
        both(g, j ? [at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k + 1, j)] : [at(k, 0), at(k, 1), at(k + 1, 1)], c, 0.2);
      }
      const parts = [g], band = (profile, color, emissive) => parts.push(M.turnedX(M.lathe({ profile: profile.map(([r, h]) => [r * R, h * R]), segments: 64, color, emissive }), Math.PI / 2));
      band([[0.83, 0.06], [0.82, 0.095], [0.79, 0.095], [0.78, 0.06]], () => "#ffdc92", 0.28);
      band([[1, 0.05], [0.985, 0.1], [0.95, 0.118], [0.92, 0.1], [0.905, 0.06]], (t) => t < 0.3 ? "#c98a2c" : t < 0.75 ? "#ffe3a0" : "#a8691c", 0.24);
      for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; parts.push(ball(R * 0.02, k % 4 ? "#f0bd5c" : "#fff4da", 0.4, Math.sin(a) * R * 0.867, Math.cos(a) * R * 0.867, R * 0.082, 6)); }
      parts.push(M.moved(bitcoinMark(R * 0.475), 0, 0, R * 0.074));
      return M.merge(...parts);
    };
    const edge = M.turnedX(M.lathe({ profile: [[0.01, -0.07], [0.99, -0.07], [1, -0.05], [1, 0.05], [0.99, 0.07], [0.01, 0.07]].map(([r, h]) => [r * R, h * R]), segments: 64, color: (t) => t > 0.3 && t < 0.6 ? "#e0a23c" : "#8a3906", emissive: 0.14 }), Math.PI / 2);
    return M.merge(edge, face(), M.turnedY(face(), Math.PI));
  };
  // The moneys themselves, small, each its foot at the origin and facing +z: a cowrie, a ring of glass beads, a rai
  // stone and a struck coin. The Hall's instrument hangs them.
  // The shell is a money cowrie as it lies in the hand: pear shaped, knobbed at its broad shoulder, its back domed and
  // honey spotted inside a ring of orange, and its pale underside rolled in from both sides to a long crooked mouth, the
  // lips ridged with teeth of their own cream. Upright, 1.84 tall about its middle, its mouth to +z; `NU` by `NV` its
  // detail.
  const cowrieShell = (NU = 46, NV = 96) => {
    const g = M.geometry(), bell = (x, w) => Math.exp(-((x / w) ** 2)), cream = rgb("#dcc49a"), lip = rgb("#d2bf9e"), honey = rgb("#b57a34"), amber = rgb("#7d4319"), ring = rgb("#cf6a18"), rose = rgb("#a4504a"), deep = rgb("#43201f");
    const half = (t) => 0.66 * Math.pow(Math.max(0, 1 - t * t), 0.46) * (1 + 0.13 * t) + 0.045 * bell(t - 0.46, 0.14) + 0.03 * bell(t + 0.35, 0.2) * (Math.abs(t) < 0.98 ? 1 : 0);
    const mouth = (t) => 0.09 * Math.sin(t * 2.5 + 0.5) - 0.02, gape = (t) => 0.052 + 0.034 * Math.max(0, -t + 0.15) + 0.025 * bell(t - 0.9, 0.2);
    const at = (u, t, front) => {
      const w = half(t), x = u * w, d = x - mouth(t), round = Math.pow(Math.max(0, 1 - u * u), 0.5), end = Math.pow(Math.max(0, 1 - t ** 4), 0.5);
      // Both ends are notched where the mouth runs out of them.
      const y = t * 0.92 - Math.sign(t) * 0.1 * bell(d, 0.09) * Math.max(0, Math.abs(t) - 0.8) * 5 * 0.9;
      if (!front) return [x, y, -0.5 * round * end * (1 + 0.14 * t)];
      const off = Math.abs(d), lips = bell(off - gape(t) - 0.12, 0.1) * 0.11, teeth = bell(off - gape(t) - 0.08, 0.085) * 0.034 * Math.cos(t * 44 + Math.sign(d) * 0.6);
      return [x, y, (0.27 * Math.pow(round, 0.8) + lips + teeth) * end - 0.3 * bell(d, gape(t)) * end];
    };
    const ink = (u, t, front) => {
      const x = u * half(t), n = Math.sin(u * 31.7 + t * 47.3) * 43758.5453, r = n - Math.floor(n);
      if (front) {
        const off = Math.abs(x - mouth(t)), g_ = gape(t);
        if (off < g_ * 0.75) return deep;
        if (off < g_ * 1.35) return mix(deep, rose, (off / g_ - 0.75) / 0.6);
        const ridge = bell(off - g_ - 0.06, 0.105) * (0.5 - 0.5 * Math.cos(t * 44 + Math.sign(x - mouth(t)) * 0.6));
        return mix(mix(mix(lip, cream, r * 0.3), rgb("#8a4a24"), ridge * 0.85), honey, clamp01((Math.abs(u) - 0.6) * 2.3));
      }
      const e = Math.hypot(u / 0.62, t / 0.66), band = bell(e - 1, 0.09);
      return mix(mix(mix(cream, honey, clamp01(1.25 - e) * 0.85), r > 0.62 ? cream : amber, (r > 0.62 ? 0.7 : 0.3) * clamp01(1.5 - e)), ring, band * 0.8);
    };
    // The front's columns crowd toward the mouth, where the carving is.
    const col = (i) => { const q = i / NU * 2 - 1; return 0.42 * q + 0.58 * q * q * q; }, row = (j) => Math.sin((j / NV - 0.5) * Math.PI) * 0.999;
    for (const front of [true, false]) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const u0 = front ? col(i) : Math.sin((i / NU - 0.5) * Math.PI), u1 = front ? col(i + 1) : Math.sin(((i + 1) / NU - 0.5) * Math.PI), t0 = row(j), t1 = row(j + 1), q = [at(u0, t0, front), at(u1, t0, front), at(u1, t1, front), at(u0, t1, front)];
      const c = ink((u0 + u1) / 2, (t0 + t1) / 2, front);
      for (const tri of front ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) M.face(g, tri.map((k) => M.pushVert(g, ...q[k])), c, { emissive: 0.05 });
    }
    return g;
  };
  const sized = (g, k) => { for (let i = 0; i < g.verts.length; i++) g.verts[i] *= k; return g; };
  const shell = () => M.moved(sized(cowrieShell(12, 14), 0.22), 0, 0.2, 0);
  // One bead of old trade glass, `r` across its half, its bore along x: deep at its edge, lit through from below as
  // glass is, with a window's white highlight on its shoulder, and `twist` wound round it in a paler thread. `tilt` is the turn it
  // will hang at, which its light allows for.
  const JEWELS = ["#1c4fb0", "#c7761a", "#0f7f78", "#9a1f3c", "#d8dfe0", "#4b2f86"];
  const glassBead = (r, hex, NA = 18, NB = 12, twist = 0, tilt = 0) => {
    const g = M.geometry(), base = rgb(hex), glow = mix(base, [255, 250, 235], 0.5), dark = mix(base, [6, 10, 22], 0.62), thread = mix(base, [255, 244, 214], 0.82);
    const at = (i, j) => { const a = i / NA * TAU, b = j / NB * Math.PI; return [-Math.cos(b) * r * 0.94, Math.cos(a) * Math.sin(b) * r, Math.sin(a) * Math.sin(b) * r]; };
    for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) {
      const a = (i + 0.5) / NA * TAU, b = (j + 0.5) / NB * Math.PI, m = [-Math.cos(b), Math.cos(a) * Math.sin(b)], n = [m[0] * Math.cos(tilt) - m[1] * Math.sin(tilt), m[0] * Math.sin(tilt) + m[1] * Math.cos(tilt), Math.sin(a) * Math.sin(b)];
      const through = clamp01(-n[1] * 0.75 + n[2] * 0.2 + 0.25), shine = clamp01(((n[0] * -0.42 + n[1] * 0.62 + Math.abs(n[2]) * 0.66) - 0.9) * 14), edge = 1 - Math.abs(n[2]);
      let c = mix(mix(base, dark, edge * 0.75 * (1 - through)), glow, through * through * 0.85);
      if (twist && Math.sin(a * twist + b * 3.2) > 0.72) c = mix(c, thread, 0.75);
      const q = j ? j === NB - 1 ? [at(i, j), at(i + 1, j), at(0, NB)] : [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] : [at(0, 0), at(i + 1, 1), at(i, 1)];
      M.face(g, q.map((p) => M.pushVert(g, ...p)), mix(c, [255, 255, 255], shine), { emissive: 0.12 + through * 0.42 + shine * 0.6 });
    }
    return g;
  };
  // A strand of them, closed in a ring: graduated to the largest at the foot, each between two caps of gold.
  const bead = (fine = false) => {
    const parts = [], n = 13, R = 0.155, size = (k) => 0.021 + 0.019 * Math.pow(0.5 - 0.5 * Math.cos(k / n * TAU), 1.2);
    let a = 0;
    const turn = Array.from({ length: n }, (_, k) => { const s = size(k) + 0.0105; a += s; const at = a; a += s; return at; });
    for (let k = 0; k < n; k++) {
      const t = turn[k] / a * TAU, r = size(k) * TAU * R / a * 0.97, caps = [-1, 1].map((s) => M.moved(M.turnedZ(M.lathe({ profile: [[0.002, -0.004], [r * 0.5, -0.003], [r * 0.42, 0.004], [0.002, 0.006]], segments: fine ? 12 : 6, color: () => DECO.gold, emissive: 0.34 }), -s * Math.PI / 2), s * r * 0.97, 0, 0));
      parts.push(M.moved(M.turnedZ(M.merge(glassBead(r, JEWELS[k % 6], fine ? 22 : 9, fine ? 15 : 7, k % 3 === 1 ? 5 : 0, -t), ...caps), -t), Math.sin(t) * R, 0.23 + Math.cos(t) * R, 0));
    }
    return M.merge(...parts);
  };
  const wheel = (R, hole, th, color, emissive) => M.turnedX(M.lathe({ profile: [[hole, -th], [R * 0.94, -th], [R, -th * 0.5], [R, th * 0.5], [R * 0.94, th], [hole, th], [hole, -th]], segments: 22, color: typeof color === "string" ? () => color : color, emissive }), Math.PI / 2);
  // A rai small enough to hang, hewn as the great one is: an uneven round of limestone, thick at its hole and thin at its
  // chipped rim, the adze's dished strokes still on it, its beds showing, stained and grown over a little at the foot.
  const rai = (NA = 22, NR = 4) => {
    const g = M.geometry(), rand = mulberry32(9), R = 0.23, jig = Array.from({ length: NA * (NR + 1) * 2 }, () => rand() - 0.5), bell = (d, w) => Math.exp(-((d / w) ** 2));
    const dark = rgb("#4a4034"), tan = rgb("#94795e"), lime = rgb("#bba888"), pale = rgb("#e3d8bf"), moss = rgb("#5c7a56");
    const outer = (a) => R * (1 + 0.035 * Math.sin(3 * a + 1.1) + 0.02 * Math.sin(7 * a + 0.4) - 0.07 * bell(Math.sin((a - 0.9) / 2), 0.13) - 0.05 * bell(Math.sin((a - 3.6) / 2), 0.1)), hole = (a) => 0.05 * (1 + 0.09 * Math.sin(2 * a + 1) + 0.05 * Math.sin(5 * a));
    const at = (i, j, side) => {
      const k = (j * NA + i % NA) * 2, free = j > 0 && j < NR ? 1 : 0, a = (i + (j % 2) * 0.5 + jig[k] * 0.6 * free) / NA * TAU, t = (j + jig[k + 1] * 0.6 * free) / NR, h = hole(a), q = h + (outer(a) - h) * Math.pow(t, 0.9), x = Math.cos(a) * q, y = Math.sin(a) * q;
      const stroke = Math.abs(Math.sin(a * 13 + q * 34 + side)) * Math.abs(Math.sin(q * 46 + a * 2)), lump = 0.5 + 0.5 * Math.sin(x * 31 + side * 2 + Math.sin(y * 27) * 1.2);
      const z = (0.05 - 0.026 * t) * Math.sqrt(clamp01((1 - t) / 0.13 + 0.3)) * Math.sqrt(clamp01(t / 0.1 + 0.45)) + free * (lump * 0.008 - stroke * 0.007);
      return { p: [x, y + R, z * side], k: lump * 0.6 + (1 - stroke) * 0.4, a, q };
    };
    const tri = (v, out, shade) => {
      const [p, q, r] = v.map((e) => e.p), u = [0, 1, 2].map((i) => q[i] - p[i]), w = [0, 1, 2].map((i) => r[i] - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const turn = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, k = (v[0].k + v[1].k + v[2].k) / 3, y = p[1] - R, bed = 0.5 + 0.5 * Math.sin(y * 62 + Math.sin(p[0] * 20) * 1.4), low = clamp01(-y / R - 0.45) * 1.5;
      let c = mix(mix(tan, lime, bed * 0.7 + rand() * 0.3), pale, clamp01(k - 0.45) * 1.1);
      c = mix(mix(c, dark, clamp01(0.5 - k) * 0.9 + shade), moss, low * rand() * 0.6);
      M.face(g, (turn ? [p, r, q] : [p, q, r]).map((e) => M.pushVert(g, ...e)), c, { emissive: 0.09 });
    };
    for (const side of [1, -1]) for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const p = at(i, j, side), q = at(i + 1, j, side), r = at(i, j + 1, side), t = at(i + 1, j + 1, side), out = [0, 0, side], e = j ? 0 : 0.12; if (j % 2) { tri([p, q, t], out, e); tri([p, t, r], out, e); } else { tri([p, q, r], out, e); tri([q, t, r], out, e); } }
    for (const [j, way] of [[0, -1], [NR, 1]]) for (let i = 0; i < NA; i++) { const p = at(i, j, 1), q = at(i + 1, j, 1), r = at(i, j, -1), t = at(i + 1, j, -1), out = [p.p[0] * way, (p.p[1] - R) * way, 0]; tri([p, q, t], out, way < 0 ? 0.45 : 0.15); tri([p, t, r], out, way < 0 ? 0.45 : 0.15); }
    return g;
  };
  // A struck coin standing on its edge: a raised rim and a plain star in relief on both faces.
  const struck = (R, rim, field, mark) => {
    const parts = [wheel(R, 0.001, 0.025, field, 0.08)];
    for (const turn of [0, Math.PI]) {
      const face = [M.moved(M.turnedX(M.lathe({ profile: [[R * 0.98, 0], [R * 0.95, 0.014], [R * 0.86, 0.014], [R * 0.84, 0]], segments: 22, color: () => rim, emissive: 0.14 }), Math.PI / 2), 0, 0, 0.026)];
      const star = M.geometry();
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8 * TAU, p = (a, r, z) => [Math.sin(a) * r, Math.cos(a) * r, z];
        both(star, [p(a0, R * 0.68, 0.029), p(a0 + TAU / 16, R * 0.26, 0.029), [0, 0, 0.045]], rgb(mark), 0.15);
        both(star, [p(a0, R * 0.68, 0.029), p(a0 - TAU / 16, R * 0.26, 0.029), [0, 0, 0.045]], rgb(rim), 0.1);
      }
      face.push(star);
      parts.push(M.turnedY(M.merge(...face), turn));
    }
    return M.moved(M.merge(...parts), 0, R, 0);
  };
  // A polished floor's gloss: a reflector sheet over the floor, in its node's xy plane facing +z (the scene lays it
  // face up), cut in rings and sectors round (`cx`, `cz`) so it can leave out what `skip` says (the well's mouth).
  const GLOSS = 0.32;
  const glossDisc = (cx, cz, R, skip, gloss = GLOSS) => {
    const geo = { verts: [], faces: [], lines: [], castShadow: false, reflector: true, gloss, restGloss: true };
    const add = (pts) => {
      let area = 0;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
      const ordered = area > 0 ? pts.slice().reverse() : pts;
      const ids = ordered.map((p) => { geo.verts.push(p[0], -p[1], 0); return geo.verts.length / 3 - 1; });
      geo.faces.push({ i: ids, color: [0, 0, 0], emissive: 0 });
    };
    const rings = 8, sectors = 40;
    for (let r = 0; r < rings; r++) for (let k = 0; k < sectors; k++) {
      const r0 = R * r / rings, r1 = R * (r + 1) / rings, a0 = k / sectors * TAU, a1 = (k + 1) / sectors * TAU, am = (a0 + a1) / 2, rm = (r0 + r1) / 2;
      if (skip && skip(cx + Math.cos(am) * rm, cz + Math.sin(am) * rm)) continue;
      add([[cx + Math.cos(a0) * r0, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, cz + Math.sin(a0) * r1]]);
    }
    return geo;
  };
  const glossFloors = M.cached(() => ({
    grotto: glossDisc(GROTTO.x, GROTTO.z, Math.sqrt(GROTTO.R ** 2 - (GROTTO.floor - GROTTO.y) ** 2) - 0.6)
  }));
  // Engraved lettering and pictures, painted once onto canvases the renderers draw on a face: `panel(w, h, ppm,
  // paint)` is a flat w by h metre picture centred on its node, facing +z.
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const panel = (w, h, ppm, paint, emissive = 0.9) => {
    const canvas = canvasOf(Math.round(w * ppm), Math.round(h * ppm)), ctx = canvas.getContext("2d");
    paint(ctx, canvas.width, canvas.height);
    const g = M.geometry();
    both(g, [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]], [255, 255, 255], emissive);
    g.imageSurface = { canvas, version: 1, rect: [-w / 2, -h / 2, w, h], smooth: true };
    g.castShadow = false;
    return g;
  };
  const SERIF = "Georgia, 'Times New Roman', serif";
  // A plate of dark stone with gilt borders and lettering, for words that must read against a bright light.
  const NAME = "Hall of Broken Money";
  const gilt = (w, h, lines, ppm = 900) => panel(w, h, ppm, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#143d4b"); g.addColorStop(1, "#0a202b");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = DECO.gold; ctx.lineWidth = H * 0.026; ctx.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H * 0.88);
    ctx.strokeStyle = DECO.honey; ctx.lineWidth = H * 0.008; ctx.strokeRect(H * 0.105, H * 0.105, W - H * 0.21, H * 0.79);
    // A ring and pearl at each end of the plate.
    for (const x of [H * 0.06, W - H * 0.06]) {
      ctx.fillStyle = "#0f3441"; ctx.beginPath(); ctx.arc(x, H / 2, H * 0.13, 0, TAU); ctx.fill();
      ctx.strokeStyle = DECO.gold; ctx.lineWidth = H * 0.026; ctx.stroke();
      ctx.fillStyle = DECO.pearl; ctx.beginPath(); ctx.arc(x, H / 2, H * 0.045, 0, TAU); ctx.fill();
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    lines.forEach(([text, size, y], k) => {
      let px = H * size;
      do { ctx.font = `${k ? 500 : 700} ${px}px ${SERIF}`; px *= 0.96; } while (ctx.measureText(text).width > W - H * 0.62);
      ctx.fillStyle = k ? DECO.pearl : DECO.honey; ctx.fillText(text, W / 2, H * y);
    });
  }, 0.6);
  // Paper money engraved as paper money is: fine green and black line work on rag paper, a portrait in an oval, seals,
  // serial numbers and a figure in each corner. It is nobody's real note: its bank, its banker (Sir Printalot) and its
  // signature are the Deep's own, and its small print is honest.
  const BILL = 0.426;
  const paintBill = (ctx, W, H) => {
    const ink = "#0d1612", green = "#124a2b", soft = "#7f9b86", rand = mulberry32(1971), px = H / 426, line = (w, color, f) => { ctx.strokeStyle = color; ctx.lineWidth = w * px; ctx.beginPath(); f(); ctx.stroke(); };
    const words = (text, x, y, size, color = ink, weight = 700, face = SERIF, fit = 0) => { let q = size * H; do { ctx.font = `${weight} ${q}px ${face}`; q *= 0.96; } while (fit && ctx.measureText(text).width > fit * W); ctx.fillStyle = color; ctx.fillText(text, x * W, y * H); };
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineCap = "round";
    const paper = ctx.createLinearGradient(0, 0, W, 0);
    for (const [k, c] of [[0, "#aab293"], [0.3, "#bcbfa3"], [0.5, "#c4bd9f"], [0.72, "#b2bba2"], [1, "#a6b093"]]) paper.addColorStop(k, c);
    ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 160; k++) { const x = rand() * W, y = rand() * H, a = rand() * TAU; line(1, k % 2 ? "rgba(150,50,50,0.28)" : "rgba(50,70,150,0.28)", () => { ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 7 * px, y + Math.sin(a) * 7 * px); }); }
    // The frame: lathe work, waves upon waves between two ruled lines.
    const x0 = W * 0.03, x1 = W * 0.97, y0 = H * 0.06, y1 = H * 0.94, deep = H * 0.085;
    ctx.fillStyle = "#1c3527"; ctx.fillRect(x0, y0, x1 - x0, deep); ctx.fillRect(x0, y1 - deep, x1 - x0, deep); ctx.fillRect(x0, y0, deep, y1 - y0); ctx.fillRect(x1 - deep, y0, deep, y1 - y0);
    for (let k = 0; k < 4; k++) for (const s of [1, -1]) {
      line(1.3, "rgba(190,198,168,0.7)", () => { for (let x = x0; x <= x1; x += 2 * px) ctx.lineTo(x, y0 + deep / 2 + s * Math.sin(x / (9 * px) + k * 0.8) * deep * 0.38); });
      line(1.3, "rgba(190,198,168,0.7)", () => { for (let x = x0; x <= x1; x += 2 * px) ctx.lineTo(x, y1 - deep / 2 + s * Math.sin(x / (9 * px) + k * 0.8) * deep * 0.38); });
      for (const x of [x0 + deep / 2, x1 - deep / 2]) line(1.3, "rgba(190,198,168,0.7)", () => { for (let y = y0; y <= y1; y += 2 * px) ctx.lineTo(x + s * Math.sin(y / (9 * px) + k * 0.8) * deep * 0.38, y); });
    }
    line(3, ink, () => ctx.rect(x0, y0, x1 - x0, y1 - y0)); line(2, ink, () => ctx.rect(x0 + deep, y0 + deep, x1 - x0 - deep * 2, y1 - y0 - deep * 2));
    // Guilloche behind the field, as fine as it will go.
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + deep, y0 + deep, x1 - x0 - deep * 2, y1 - y0 - deep * 2); ctx.clip();
    for (const [cx, cy, r, n] of [[0.24, 0.52, 0.34, 11], [0.76, 0.52, 0.34, 13], [0.5, 0.5, 0.46, 17]]) for (let k = 0; k < 9; k++) line(0.9, "rgba(52,96,66,0.42)", () => { for (let a = 0; a <= TAU + 0.02; a += 0.025) { const q = r * H * (0.62 + 0.04 * k + 0.16 * Math.cos(a * n + k * 0.35)); ctx.lineTo(cx * W + Math.cos(a) * q * 1.25, cy * H + Math.sin(a) * q); } });
    ctx.restore();
    // The banker in his oval: a cave Ooga in a wig, high collar and coat, cut in lines that thicken into shade.
    const cx = W * 0.5, cy = H * 0.515, rx = H * 0.235, ry = H * 0.3, oval = (k) => ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, TAU), P = (x, y) => [cx + x * rx, cy + y * ry];
    ctx.fillStyle = "#b9bda0"; ctx.beginPath(); oval(1.06); ctx.fill();
    ctx.save(); ctx.beginPath(); oval(1); ctx.clip();
    for (let y = -1; y < 1; y += 0.028) line(1.3, "rgba(29,43,36,0.6)", () => { ctx.moveTo(...P(-1, y)); ctx.lineTo(...P(1, y)); });
    const blob = (color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((q, k) => { const p = P(q[0], q[1]); if (!k) ctx.moveTo(...p); else if (q.length === 2) ctx.lineTo(...p); else ctx.bezierCurveTo(...P(q[2], q[3]), ...P(q[4], q[5]), ...p); }); ctx.closePath(); ctx.fill(); };
    blob("#2a3a31", [[-1.1, 1.1], [-0.95, 0.72, -1.05, 0.9, -1.02, 0.78], [-0.3, 0.45], [0.3, 0.45], [0.95, 0.72], [1.1, 1.1]]);
    blob("#cdd0b6", [[-0.26, 0.4], [0.26, 0.4], [0.16, 0.95], [0, 0.72], [-0.16, 0.95]]);
    blob("#9aa287", [[-0.56, 0.1], [-0.6, -0.5, -0.78, -0.1, -0.72, -0.35], [0, -0.82, -0.46, -0.78, -0.2, -0.84], [0.6, -0.5, 0.2, -0.84, 0.46, -0.78], [0.56, 0.1, 0.72, -0.35, 0.78, -0.1], [0.62, 0.42, 0.74, 0.2, 0.72, 0.36], [-0.62, 0.42], [-0.56, 0.1, -0.72, 0.36, -0.74, 0.2]]);
    blob("#bfc0a4", [[-0.4, -0.42], [0.4, -0.42], [0.42, 0.1], [0.28, 0.42, 0.42, 0.28, 0.36, 0.38], [-0.28, 0.42], [-0.42, 0.1, -0.36, 0.38, -0.42, 0.28]]);
    blob("#25342c", [[-0.4, -0.28], [0.4, -0.28], [0.4, -0.18], [0.08, -0.15], [-0.08, -0.15], [-0.4, -0.18]]);
    for (const s of [-1, 1]) { blob("#f0efe0", [[s * 0.1, -0.14], [s * 0.32, -0.14], [s * 0.32, -0.04], [s * 0.1, -0.04]]); blob("#1d2b24", [[s * 0.16, -0.14], [s * 0.25, -0.14], [s * 0.25, -0.05], [s * 0.16, -0.05]]); }
    blob("#b4b79f", [[-0.14, -0.08], [0.14, -0.08], [0.17, 0.14], [-0.17, 0.14]]); blob("#38493f", [[-0.2, 0.24], [0.2, 0.24], [0.17, 0.3], [-0.17, 0.3]]);
    line(2, "#8b947f", () => ctx.ellipse(...P(0.21, -0.09), rx * 0.16, ry * 0.12, 0, 0, TAU));
    for (let k = -14; k < 15; k++) line(1, "rgba(29,43,36,0.42)", () => { ctx.moveTo(...P(0.12 + k * 0.03, -0.9)); ctx.lineTo(...P(0.5 + k * 0.03, 1.05)); });
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) line(1.4, "rgba(29,43,36,0.55)", () => ctx.arc(...P(s * (0.52 + (k % 2) * 0.08), -0.5 + k * 0.14), rx * 0.1, 0, TAU * 0.8));
    ctx.restore();
    line(3.4, ink, () => oval(1)); line(1.4, ink, () => oval(1.06));
    ctx.fillStyle = "#cdd0b6"; ctx.fillRect(W * 0.405, H * 0.795, W * 0.19, H * 0.062); line(1.4, ink, () => ctx.rect(W * 0.405, H * 0.795, W * 0.19, H * 0.062)); words("SIR PRINTALOT", 0.5, 0.828, 0.046);
    // Figures and lettering.
    for (const [x, y, q] of [[0.105, 0.22, 0.145], [0.895, 0.22, 0.145], [0.105, 0.8, 0.145], [0.895, 0.8, 0.17]]) { ctx.fillStyle = "rgba(186,192,164,0.95)"; ctx.beginPath(); ctx.ellipse(x * W, y * H, H * 0.135, H * 0.092, 0, 0, TAU); ctx.fill(); line(2.2, ink, () => ctx.ellipse(x * W, y * H, H * 0.135, H * 0.092, 0, 0, TAU)); line(1, green, () => ctx.ellipse(x * W, y * H, H * 0.12, H * 0.079, 0, 0, TAU)); words("100", x, y + 0.006, q * 0.86, y > 0.5 && x > 0.5 ? green : ink, 800); }
    words("FIAT RESERVE NOTE", 0.5, 0.105, 0.062, "#d6dabd", 800);
    words("THE UNITED BANKS OF THE DEEP", 0.5, 0.185, 0.066, ink, 800, SERIF, 0.5);
    words("ONE HUNDRED DOLLARS", 0.5, 0.9, 0.066, "#d6dabd", 800);
    words("THIS NOTE IS BACKED BY A PROMISE", 0.25, 0.335, 0.034, ink, 600, SERIF, 0.2); words("AND BY NOTHING ELSE", 0.25, 0.375, 0.034, ink, 600, SERIF, 0.2);
    for (const [x, y] of [[0.76, 0.335], [0.24, 0.69]]) words("PB 21000000 Z", x, y, 0.06, green, 700, "ui-monospace, Menlo, monospace");
    words("SERIES 1971", 0.665, 0.72, 0.036, ink, 600);
    // The bank's seal in black, the treasury's in green over the sum in words.
    const seal = (x, y, r, color, mark) => { ctx.fillStyle = color; ctx.beginPath(); for (let k = 0; k < 72; k++) { const a = k / 72 * TAU, q = r * H * (k % 2 ? 1 : 0.91); ctx.lineTo(x * W + Math.cos(a) * q, y * H + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); for (const k of [0.8, 0.56]) line(2, "#c9cfb0", () => ctx.arc(x * W, y * H, r * H * k, 0, TAU)); words(mark, x, y + 0.005, r * 0.72, "#c9cfb0", 800); };
    words("ONE HUNDRED", 0.76, 0.53, 0.1, "rgba(50,74,60,0.55)", 800, SERIF, 0.23);
    seal(0.25, 0.525, 0.105, ink, "B"); seal(0.765, 0.53, 0.11, green, "$");
    for (const [x, name, k] of [[0.27, "Keeper of the Vault", 0], [0.73, "Duke of Debt", 2]]) { line(2.4, ink, () => { for (let t = 0; t <= 1; t += 0.02) ctx.lineTo((x - 0.06 + t * 0.12) * W, (0.79 + Math.sin(t * 21 + k) * 0.022 * (1 - t * 0.6) + Math.sin(t * 8) * 0.01) * H); }); words(name, x, 0.832, 0.03, ink, 500); }
    ctx.fillStyle = soft; ctx.globalAlpha = 0.05; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  };
  // A loose bill `w` wide, in its own xy plane, a little curled.
  const bill = (w, ppm = 820) => {
    const h = w * BILL, g = M.geometry(), N = 6, canvas = canvasOf(Math.round(w * ppm), Math.round(h * ppm)), at = (i, y) => [(i / N - 0.5) * w, y, Math.sin(i / N * Math.PI * 1.6 + 0.4) * w * 0.07];
    paintBill(canvas.getContext("2d"), canvas.width, canvas.height);
    for (let i = 0; i < N; i++) both(g, [at(i, -h / 2), at(i + 1, -h / 2), at(i + 1, h / 2), at(i, h / 2)], [255, 255, 255], 0.12);
    g.imageSurface = { canvas, version: 1, rect: [-w / 2, -h / 2, w, h], smooth: true };
    g.castShadow = false;
    return g;
  };
  const plaques = M.cached(() => ({
    noteFiat: panel(0.56, 0.56 * BILL, 2200, paintBill, 0.04),
  }));
  // The Hall's rock is broken, as its moneys were: cracks run from the crown to the floor, forking as they go, their edges
  // heaved up and charred, and through them comes a little molten rock, which creeps down to set in small pools at the
  // wall's foot. `fracture(wall)` cuts them over a wall already built (its facets near them are scorched in place) and
  // returns the broken `rock`, the `lava` in it and where the `pools` lie.
  // The melt is the lava of the volcano off the Ember Den's galleries: rafts of black crust drawn out along the flow and
  // split over a core that runs from deep red through orange to pale gold, hottest in its seams and down its middle, its
  // banks dark red. `MELT` is its heat's colours, coldest first, and `melt(u, d, seed)` the heat across (-1 to 1) and
  // along (metres) a channel. What moves on it is the scene's (deep-instrument.js), along `flow`.
  const MELT = [[0.04, [9, 3, 3]], [0.4, [98, 7, 2]], [0.62, [245, 42, 3]], [0.9, [255, 126, 12]], [1.2, [255, 226, 130]]];
  const meltColor = (h) => { for (let k = 1; k < MELT.length; k++) if (h < MELT[k][0] || k === MELT.length - 1) return mix(MELT[k - 1][1], MELT[k][1], clamp01((h - MELT[k - 1][0]) / (MELT[k][0] - MELT[k - 1][0]))); return MELT[0][1]; };
  const grain2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const noise2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (grain2(i, j) * (1 - a) + grain2(i + 1, j) * a) * (1 - b) + (grain2(i, j + 1) * (1 - a) + grain2(i + 1, j + 1) * a) * b; };
  const melt = (u, d, seed) => {
    const bank = Math.abs(u), core = 1 - bank ** 1.6, x = u * 1.5 + seed * 9, eddy = noise2(x * 0.8, d * 0.9 + seed), raft = noise2(x * 1.5 + eddy, d * 2.1 - core * 1.2), grit = noise2(x * 4 + raft * 2, d * 4.6), rough = raft + 0.36 * (grit - 0.5), seam = 1 - clamp01((Math.abs(rough - 0.5) - 0.02) / 0.11);
    return 0.1 + 0.22 * grit + 0.2 * eddy + (0.48 + 0.22 * core) * seam + 0.3 * core * noise2(d * 0.5, seed) - 0.3 * clamp01((bank - 0.7) * 3.3);
  };
  const fracture = (wall) => {
    const C = GROTTO, rand = mulberry32(1971), rock = M.geometry(), lava = M.geometry(), cols = 60, bins = Array.from({ length: cols }, () => []), crown = [], V = wall.verts;
    for (const f of wall.faces) {
      const t = f.i.map((k) => [V[k * 3] - C.x, V[k * 3 + 1] - C.y, V[k * 3 + 2] - C.z]), m = [0, 1, 2].map((q) => (t[0][q] + t[1][q] + t[2][q]) / 3);
      if (m[1] > C.R * 0.86) crown.push(t);
      const at = Math.floor(((Math.atan2(m[2], m[0]) / TAU + 1) % 1) * cols);
      for (let d = -2; d <= 2; d++) bins[(at + d + cols) % cols].push(t);
    }
    // How far the rock lies from the middle along the direction (`a`, `v`).
    const reach = (a, v) => {
      const d = [Math.cos(a) * Math.cos(v), Math.sin(v), Math.sin(a) * Math.cos(v)];
      let best = 0;
      for (const [p, q, r] of v > 0.95 ? crown : bins[Math.floor(((a / TAU % 1) + 1) % 1 * cols)]) {
        const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], f = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
        if (Math.abs(det) < 1e-9) continue;
        const u = -(p[0] * h[0] + p[1] * h[1] + p[2] * h[2]) / det;
        if (u < 0 || u > 1) continue;
        const k = [-p[1] * e[2] + p[2] * e[1], -p[2] * e[0] + p[0] * e[2], -p[0] * e[1] + p[1] * e[0]], w = (d[0] * k[0] + d[1] * k[1] + d[2] * k[2]) / det;
        if (w < 0 || u + w > 1) continue;
        const l = (f[0] * k[0] + f[1] * k[1] + f[2] * k[2]) / det;
        if (l > best) best = l;
      }
      return best || C.R * 1.02;
    };
    // A face seen from the room alone.
    const inner = (g, q, color, emissive) => {
      const [p, e, f] = q, u = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], v = [f[0] - p[0], f[1] - p[1], f[2] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], away = n[0] * (C.x - p[0]) + n[1] * (C.y - p[1]) + n[2] * (C.z - p[2]) < 0;
      M.face(g, (away ? q.slice().reverse() : q).map((w) => M.pushVert(g, ...w)), color, { emissive });
    };
    const point = (a, v, up) => { const r = reach(a, v) - up; return [C.x + Math.cos(a) * Math.cos(v) * r, C.y + Math.sin(v) * r, C.z + Math.sin(a) * Math.cos(v) * r]; };
    const low = Math.asin((C.floor - C.y) / C.R), clear = (a, v) => { const x = Math.cos(a) * Math.cos(v) * C.R, z = Math.sin(a) * Math.cos(v) * C.R, y = Math.sin(v) * C.R; return !(z < 0 && Math.hypot(x, y - (C.floor - C.y) - 2.3) < 3.7) && Math.hypot(x, z) > WELL.r + 0.7; };
    const char = rgb("#1a1311"), ash = rgb("#4a413b"), ember = rgb("#6e2c14"), lines = [], pools = [], flow = [];
    // A crack walks over the wall by short straight breaks, forking; `dir` 0 runs level and -PI/2 straight down.
    const walk = (a, v, dir, steps, width, forks) => {
      const path = [], home = dir;
      for (let k = 0; k <= steps; k++) {
        if (!clear(a, v) || v < low + 0.005 || v > 1.42) break;
        path.push({ a, v, w: width * (forks ? 0.7 + 0.5 * rand() : 1 - k / steps * 0.8) });
        dir = home + (k % 2 ? 1 : -1) * (0.25 + rand() * 0.62);
        const l = 0.45 + rand() * 0.75;
        a += Math.cos(dir) * l / (C.R * Math.max(0.2, Math.cos(v))); v += Math.sin(dir) * l / C.R;
        if (forks && k > 1 && rand() < 0.34) walk(a, v, dir + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.6), 3 + Math.floor(rand() * 5), width * 0.55, 0);
      }
      if (path.length > 2) lines.push(path);
      return path[path.length - 1];
    };
    // From the shaft's mouth out over the crown, and down the walls; the ones that reach the floor leave a pool there.
    for (let k = 0; k < 8; k++) walk(k / 8 * TAU + rand() * 0.4, 1.38, -Math.PI / 2 + (rand() - 0.5) * 0.7, 7 + Math.floor(rand() * 8), 0.12, 1);
    for (let k = 0; k < 9; k++) {
      const a = (k + 0.2 + rand() * 0.5) / 9 * TAU + 0.5, end = walk(a, 0.5 + rand() * 0.42, -Math.PI / 2 + (rand() - 0.5) * 0.4, 34, 0.2 + rand() * 0.08, 1);
      if (end && end.v < low + 0.08) pools.push({ a: end.a, r: 0.75 + rand() * 0.6 });
    }
    const hot = [];
    for (const path of lines) {
      // Along each break: the heaved lip either side, buried at its outer edge, the charred throat, and the melt.
      const rows = [];
      for (let k = 0; k < path.length - 1; k++) for (let n = 0; n < (k === path.length - 2 ? 3 : 2); n++) {
        const t = n / 2, p = path[k], q = path[k + 1], a = p.a + (q.a - p.a) * t, v = p.v + (q.v - p.v) * t, w = p.w + (q.w - p.w) * t, da = (q.a - p.a) * Math.cos(v), dv = q.v - p.v, l = Math.hypot(da, dv) || 1, sa = -dv / l / C.R / Math.max(0.2, Math.cos(v)), sv = da / l / C.R;
        const side = (o, up) => point(a + sa * o, v + sv * o, up), j1 = 1 + rand() * 0.9, j2 = 1 + rand() * 0.9;
        rows.push([side(-w * 3.4 * j1, -0.12), side(-w * 1.7, 0.1 + w * 0.7 * j1), side(-w * 0.95, 0.07), side(0, 0.09), side(w * 0.95, 0.07), side(w * 1.7, 0.1 + w * 0.7 * j2), side(w * 3.4 * j2, -0.12)]);
        hot.push({ p: side(0, 0), w });
      }
      const seed = rand() * 50, run = [];
      let along = 0;
      for (let k = 0; k < rows.length - 1; k++) {
        const p = rows[k], q = rows[k + 1], len = Math.hypot(q[3][0] - p[3][0], q[3][1] - p[3][1], q[3][2] - p[3][2]), wide = Math.hypot(p[4][0] - p[2][0], p[4][1] - p[2][1], p[4][2] - p[2][2]), NU = wide > 0.26 ? 7 : wide > 0.13 ? 5 : 2, NL = Math.max(1, Math.ceil(len / (wide > 0.13 ? 0.14 : 0.24)));
        for (const c of [0, 1, 4, 5]) inner(rock, [p[c], q[c], q[c + 1], p[c + 1]], c === 1 || c === 4 ? mix(char, ember, 0.25) : mix(ash, char, rand() * 0.6), c === 1 || c === 4 ? 0.06 : 0.05);
        const at = (u, t) => { const side = u < 0 ? [2, 3, u + 1] : [3, 4, u], a = [0, 1, 2].map((e) => p[side[0]][e] + (p[side[1]][e] - p[side[0]][e]) * side[2]), b = [0, 1, 2].map((e) => q[side[0]][e] + (q[side[1]][e] - q[side[0]][e]) * side[2]); return a.map((v, e) => v + (b[e] - v) * t); };
        for (let n = 0; n < NL; n++) for (let i = 0; i < NU; i++) { const u0 = i / NU * 2 - 1, u1 = (i + 1) / NU * 2 - 1, h = melt((u0 + u1) / 2, along + (n + 0.5) / NL * len, seed); inner(lava, [at(u0, n / NL), at(u0, (n + 1) / NL), at(u1, (n + 1) / NL), at(u1, n / NL)], meltColor(h), 0.22 + 0.78 * clamp01(h)); }
        run.push({ p: p[3], s: [p[4][0] - p[2][0], p[4][1] - p[2][1], p[4][2] - p[2][2]].map((v) => v / (wide || 1)), w: wide / 2, d: along });
        along += len;
      }
      if (path[0].w > 0.1 && along > 3) flow.push({ run, length: run[run.length - 1].d });
    }
    // The pools: a crust gone black, cracked over the melt.
    const fr = Math.sqrt(C.R ** 2 - (C.floor - C.y) ** 2);
    for (const q of pools) {
      const d = fr - 0.75, x = C.x + Math.cos(q.a) * d, z = C.z + Math.sin(q.a) * d, N = 22, y = C.floor, edge = Array.from({ length: N }, (_, k) => q.r * (0.75 + 0.35 * Math.sin(k * 1.9 + q.a * 7) ** 2 + rand() * 0.16)), p = (k, f, up) => { const i = (k + N) % N, t = i / N * TAU; return [x + Math.cos(t) * edge[i] * f, y + up, z + Math.sin(t) * edge[i] * f]; };
      for (let k = 0; k < N; k++) {
        for (let i = 0; i < 7; i++) for (let n = 0; n < 2; n++) { const r0 = i / 7 * 0.94, r1 = (i + 1) / 7 * 0.94, a = (r, t) => { const o = p(k, r, 0.07), e = p(k + 1, r, 0.07); return o.map((v, c) => v + (e[c] - v) * t); }, h = melt(r0 * 1.05, (k + n / 2) * 0.23, q.a) + 0.1; inner(lava, i ? [a(r0, n / 2), a(r1, n / 2), a(r1, (n + 1) / 2), a(r0, (n + 1) / 2)] : [[x, y + 0.07, z], a(r1, n / 2), a(r1, (n + 1) / 2)], meltColor(h), 0.22 + 0.78 * clamp01(h)); }
        inner(rock, [p(k, 0.86, 0.1), p(k, 1.12, 0.17), p(k + 1, 1.12, 0.17), p(k + 1, 0.86, 0.1)], char, 0.02); inner(rock, [p(k, 1.12, 0.17), p(k, 1.45, -0.02), p(k + 1, 1.45, -0.02), p(k + 1, 1.12, 0.17)], mix(char, ash, 0.5), 0.04);
        if (k % 3 === 0) { const f = 0.25 + rand() * 0.45, s = 0.16 + rand() * 0.18, c = p(k, f, 0.095), t0 = rand() * 6; inner(rock, Array.from({ length: 5 }, (_, i) => [c[0] + Math.cos(t0 + i / 5 * TAU) * s * (0.7 + rand() * 0.5), y + 0.095, c[2] + Math.sin(t0 + i / 5 * TAU) * s]), char, 0.02); }
      }
      q.x = x; q.z = z; hot.push({ p: [x, y + 0.5, z], w: 0.3 });
    }
    // Slabs sprung loose beside the widest breaks, and rubble along the wall's foot.
    const block = (c, out, size, thick, color) => {
      const n = 5 + Math.floor(rand() * 2), l = Math.hypot(...out), o = out.map((q) => q / l), u = Math.abs(o[1]) > 0.8 ? [1, 0, 0] : [o[2], 0, -o[0]], ul = Math.hypot(...u), e = u.map((q) => q / ul), f = [o[1] * e[2] - o[2] * e[1], o[2] * e[0] - o[0] * e[2], o[0] * e[1] - o[1] * e[0]], tilt = [(rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7];
      const ring = (lift, k_) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, r = size * k_ * (0.72 + 0.5 * Math.abs(Math.sin(i * 2.3 + size * 9))), x = Math.cos(t) * r, y = Math.sin(t) * r, h = lift + x * tilt[0] + y * tilt[1]; return [0, 1, 2].map((q) => c[q] + e[q] * x + f[q] * y + o[q] * h); });
      const top = ring(thick, 0.86), foot = ring(-thick, 1);
      both(rock, top, color, 0.06);
      for (let i = 0; i < n; i++) both(rock, [foot[i], foot[(i + 1) % n], top[(i + 1) % n], top[i]], mix(color, char, 0.35 + rand() * 0.3), 0.04);
    };
    const stone = () => mix(rgb("#2a3a40"), rgb("#5b6765"), rand());
    for (const path of lines) if (path[0].w > 0.1) for (let k = 2; k < path.length; k += 3) { const p = path[k], s = (rand() < 0.5 ? -1 : 1) * (0.9 + rand() * 0.5), a = p.a + s / C.R / Math.max(0.25, Math.cos(p.v)), v = p.v + (rand() - 0.5) * 0.05; if (!clear(a, v) || v < low + 0.05) continue; const c = point(a, v, 0.06); block(c, [C.x - c[0], C.y - c[1], C.z - c[2]], 0.5 + rand() * 0.6, 0.2 + rand() * 0.16, stone()); }
    for (let k = 0; k < 60; k++) { const a = rand() * TAU, d = fr - 0.25 - rand() * 1.1, x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d; if (z < C.z && Math.abs(x - C.x) < 3.6) continue; const s = 0.12 + rand() * rand() * 0.6; block([x, C.floor + s * 0.35, z], [(rand() - 0.5), 1, (rand() - 0.5)], s, s * 0.55, stone()); }
    // The wall itself, scorched and lit by what runs through it.
    for (const f of wall.faces) {
      const m = [0, 1, 2].map((q) => (V[f.i[0] * 3 + q] + V[f.i[1] * 3 + q] + V[f.i[2] * 3 + q]) / 3);
      let heat = 0;
      for (const h of hot) { const d2 = (h.p[0] - m[0]) ** 2 + (h.p[1] - m[1]) ** 2 + (h.p[2] - m[2]) ** 2; if (d2 < 6) heat = Math.max(heat, Math.exp(-d2 / 1.1) * Math.min(1, h.w * 6)); }
      if (heat > 0.02) { f.color = mix(f.color, ember, heat * 0.72); f.emissive = (f.emissive || 0) + heat * 0.2; }
    }
    rock.castShadow = lava.castShadow = false;
    return { rock, lava, pools: pools.map(({ x, z, r }) => ({ x, z, r })), flow };
  };
  // A moray eel. `skin(v)` is a body of its own for the scene to lay along its way each frame: `EEL.rings` rings of
  // `EEL.sides`, the top of each drawn up into the fin that runs its length, dark on its back, pale under, mottled in
  // gold. `parts` are the pieces of its head, its neck at the origin and its snout toward +z: the skull, the jaw hung
  // from `EEL.hinge`, and the eyes, red, that glow.
  const EEL = Object.freeze({ rings: 72, sides: 14, long: 7.4, r: 0.3, hinge: [0, -0.07, 0.16], skins: [["#0d2732", "#b98534", "#5f7f78"], ["#1c1830", "#b08a48", "#71688a"], ["#102c25", "#b9702f", "#6f8a6c"]] });
  const eelSkin = (v) => {
    const g = M.geometry(), [dark, gold, pale] = EEL.skins[v].map(rgb), n = EEL.sides;
    for (let i = 0; i < EEL.rings; i++) for (let k = 0; k < n; k++) M.pushVert(g, 0, 0, 0);
    // Two spare corners hold its bounds open over the whole hall.
    M.pushVert(g, GROTTO.x - GROTTO.R, GROTTO.floor, GROTTO.z - GROTTO.R); M.pushVert(g, GROTTO.x + GROTTO.R, GROTTO.y + GROTTO.R, GROTTO.z + GROTTO.R);
    for (let i = 0; i < EEL.rings - 1; i++) for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + (k + 1) % n, down = Math.abs(((k + 0.5) / n) * 2 - 1), spot = noise2(i * 0.7 + v * 7, (k < n / 2 ? k : n - k) * 1.05 + v * 3), under = clamp01((0.52 - Math.abs(down)) * 4);
      const fin = k === 0 || k === n - 1, color = fin ? mix(dark, gold, 0.55) : spot > 0.62 ? mix(dark, gold, 0.85) : mix(mix(dark, [255, 255, 255], spot * 0.1), pale, under * 0.8);
      M.face(g, [a, b, b + n, a + n], color, { emissive: fin ? 0.5 : spot > 0.62 ? 0.45 : 0.2 });
    }
    g.smooth = true; g.dynamic = true; g.revision = 0; g.castShadow = false;
    return g;
  };
  const eelParts = M.cached(() => EEL.skins.map((skin, v) => {
    const [dark, gold, pale] = skin.map(rgb), gum = rgb("#c65a63"), R = EEL.r, quiet = (g) => { g.castShadow = false; return g; };
    // Half a head, over the mouth (`s` 1) or under it: an arch from one lip to the other, ring by ring to the snout.
    const half = (s, rows) => {
      const g = M.geometry(), N = 8, at = ([z, w, h, lip], k) => { const a = k / N * Math.PI; return [Math.cos(a) * w, lip + s * Math.sin(a) * h, z]; };
      for (let j = 0; j < rows.length - 1; j++) {
        for (let k = 0; k < N; k++) { const spot = noise2(j * 1.3 + v * 5 + s, k * 1.1); both(g, [at(rows[j], k), at(rows[j], k + 1), at(rows[j + 1], k + 1), at(rows[j + 1], k)], spot > 0.64 ? mix(dark, gold, 0.8) : s > 0 ? mix(dark, [255, 255, 255], spot * 0.12) : mix(dark, pale, 0.45), 0.24); }
        both(g, [at(rows[j], 0), at(rows[j], N), at(rows[j + 1], N), at(rows[j + 1], 0)], gum, 0.25);
      }
      const e = rows[rows.length - 1];
      for (let k = 0; k < N; k++) both(g, [at(e, k), at(e, k + 1), [0, e[3], e[0]]], mix(dark, gold, 0.3), 0.24);
      for (let j = 1; j < rows.length - 1; j++) for (const x of [-1, 1]) { const [z, w, , lip] = rows[j], p = x * w * 0.82; both(g, [[p, lip, z - 0.028], [p, lip, z + 0.028], [p, lip - s * 0.085, z + 0.012]], rgb("#fff6e0"), 0.5); }
      return g;
    };
    const skull = half(1, [[-0.12, R * 0.82, R * 1.02, -0.1], [0.1, R * 0.95, R * 1.28, -0.09], [0.3, R * 0.9, R * 1.2, -0.07], [0.52, R * 0.7, R * 0.92, -0.05], [0.74, R * 0.52, R * 0.66, -0.04], [0.92, R * 0.36, R * 0.42, -0.04]]);
    const jaw = half(-1, [[-0.3, R * 0.8, R * 0.86, 0], [-0.04, R * 0.86, R * 0.72, 0], [0.2, R * 0.74, R * 0.5, 0], [0.44, R * 0.54, R * 0.36, 0], [0.68, R * 0.36, R * 0.26, 0]]);
    const eyes = M.merge(...[-1, 1].flatMap((x) => [ball(0.1, "#2a0508", 0.1, x * R * 0.66, 0.17, 0.44, 12), ball(0.098, "#ff1f18", 1, x * R * 0.74, 0.185, 0.47, 12), ball(0.034, "#1a0204", 0, x * R * 1.0, 0.2, 0.515, 8)]));
    return { skull: quiet(skull), jaw: quiet(jaw), eyes: quiet(eyes) };
  }));
  // What rides on the melt: a raft of crust, black with its edge still glowing, and a tongue of the hot core, each flat in
  // its own xy plane, a metre across; and an ember.
  const meltParts = M.cached(() => {
    const flat = (n, inner, edge, e0, e1, long) => { const g = M.geometry(), rand = mulberry32(n * 7), p = Array.from({ length: n }, (_, k) => { const r = 0.36 + rand() * 0.14; return [Math.cos(k / n * TAU) * r, Math.sin(k / n * TAU) * r * long, 0]; }); for (let k = 0; k < n; k++) { const q = p[(k + 1) % n], at = (v, f) => [v[0] * f, v[1] * f, 0.02]; both(g, [[0, 0, 0.03], at(p[k], 0.72), at(q, 0.72)], rgb(inner), e0); both(g, [at(p[k], 0.72), p[k], q, at(q, 0.72)], rgb(edge), e1); } g.castShadow = false; return g; };
    const spark = ball(0.5, "#ffbe43", 1, 0, 0, 0, 5);
    spark.castShadow = false;
    return { crust: flat(7, "#140706", "#b92c10", 0.05, 0.75, 1.5), core: flat(8, "#ffe08a", "#ff6a14", 1, 0.9, 2.1), spark };
  });
  // The mound over the throat, kept behind the stone's own middle, and the throat itself: living rock like the Hall's, lit by hoops of gold and pearl that
  // lead round the bend and down, as the shaft's do below it.
  const mound = M.cached(() => {
    const { x: cx, z: cz, R, shell, door } = CHAMBER, NL = 48, NV = 12, g = M.geometry();
    const at = (i, j) => { const a = i / NL * TAU, v = j / NV * Math.PI / 2, r = (R + shell) * (1 + 0.045 * Math.sin(a * 5 + j) + 0.03 * Math.cos(a * 9 - j * 2)); return [cx + Math.cos(a) * Math.cos(v) * r, Math.sin(v) * r, Math.min(STONE.z - 0.3, cz + Math.sin(a) * Math.cos(v) * r)]; };
    for (let j = 0; j < NV; j++) for (let i = 0; i < NL; i++) {
      const o = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], m = [0, 1, 2].map((k) => (o[0][k] + o[2][k]) / 2);
      if (m[2] > cz && Math.hypot(m[0] - STONE.x, m[1] - STONE.y) < door + 1.2) continue;
      both(g, o, rgb((i + j) % 3 ? "#1c4a5c" : "#245768"), 0.03);
    }
    g.castShadow = false;
    return g;
  });
  const throat = M.cached(() => {
    const J = 34, N = 30, rock = M.geometry(), c = {}, low = rgb("#1a2a33"), high = rgb("#4d5c5c");
    const on = (t, a, out) => { throatAt(t, c); const ty = -t * (THROAT.y0 - THROAT.y1), tz = (1 - t) * (THROAT.z1 - THROAT.z0), l = Math.hypot(ty, tz), q = c.r + out, s = Math.sin(a) * q; return [Math.cos(a) * q, c.y - tz / l * s, c.z + ty / l * s]; };
    // Worn smooth at the stone and where it meets the shaft, rough between, and never nearer than the bore.
    const bump = (i, j) => noise2(((i % N) + N) % N * 0.62, j * 0.55 + 4) * 1.05 * Math.sin(Math.min(1, j / J * 5, (J - j) / J * 5) * Math.PI / 2);
    const tri = (a, b, d, n) => both(rock, [a, b, d], mix(low, high, n), 0.1 + n * 0.08);
    for (let j = 0; j < J; j++) for (let i = 0; i < N; i++) {
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => on(v / J, (u + (v % 2) * 0.5) / N * TAU, bump(u + (v % 2) * 0.3, v))), n = 1 - bump(i, j) * 0.7;
      tri(p[0], p[1], p[2], clamp01(n - grain2(i, j) * 0.35)); tri(p[0], p[2], p[3], clamp01(n - grain2(i + 40, j) * 0.35));
      // Its own back, where it stands out of the mound behind the stone.
      if (j < 12) both(rock, [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => on(v / J, u / N * TAU, 1.3 + 0.2 * Math.sin(u * 1.7 + v))), rgb((i + j) % 3 ? "#1c4a5c" : "#245768"), 0.03);
    }
    const parts = [rock];
    for (let k = 0; k < 8; k++) {
      const t = 0.03 + k / 7 * 0.93, hoop = (out, radius, color, emissive, dt = 0) => parts.push(M.tube({ path: (q) => { const p = on(t + dt, q * TAU, out); return { x: p[0], y: p[1], z: p[2] }; }, radius: () => radius, rings: 44, segments: 6, colorFn: () => color, emissive }));
      hoop(0.04, 0.085, DECO.gold, 0.42); hoop(-0.05, 0.028, DECO.honey, 0.95, 0.012);
      for (let i = 0; i < 10; i++) parts.push(ball(0.1, "#fff0d2", 0.85, ...on(t, (i + 0.5) / 10 * TAU, -0.04), 10));
    }
    const g = M.merge(...parts);
    g.castShadow = false;
    return g;
  });
  // The Hall of Broken Money: its shaft, lined with glowing rings, down to the cavern; the cavern's walls,
  // cracked through and studded with pearls, its floor of dark stone with rings of gold spreading from the
  // middle. What stands in it is the instrument (deep-instrument.js).
  const grotto = M.cached(() => {
    const { x: gx, y: gy, z: gz, R, floor } = GROTTO, top = gy + Math.sqrt(R * R - WELL.r * WELL.r);
    const shaftWall = (rev) => M.lathe({ profile: rev ? [[WELL.r, top - 1], [WELL.r, 0.08]] : [[WELL.r, 0.08], [WELL.r, top - 1]], segments: 32, color: () => DECO.navy, emissive: 0.16 });
    const shaft = [shaftWall(false), shaftWall(true), M.ring({ r: WELL.r, thickness: 0.12, y: 0.1, segments: 40, color: DECO.gold, emissive: 0.4 })];
    for (let y = -2.5; y > top; y -= 3) shaft.push(M.ring({ r: WELL.r - 0.05, thickness: 0.07, y, segments: 36, color: DECO.gold, emissive: 0.4 }), M.ring({ r: WELL.r - 0.12, thickness: 0.025, y: y - 0.16, segments: 36, color: y % 6 ? "#9fe9e2" : DECO.honey, emissive: 0.95 }));
    const tube = M.moved(M.merge(...shaft), WELL.x, 0, WELL.z);
    // Its wall: living rock from the floor to the crown, open for the shaft and for the arch through to the Plebs' Grotto
    // (deep-rooms.js, `LINK`), hung with dripstone.
    const shell = rockWall(GROTTO, { from: 0.95, to: 1.09, low: "#141f26", high: "#4d5c5c", seed: 8, NL: 104, NV: 34, skip: (x, py, z) => py > gy && Math.hypot(x - gx, z - gz) < WELL.r + 0.4 || z < gz && Math.hypot(x, py - floor - 2.3) < 2.6 });
    const broken = fracture(shell);
    const hung = dripstone(GROTTO, { n: 46, r0: 4, r1: 13.5, long: 2.8, m: 70, s0: 15.2, s1: 16.6, seed: 18, keep: (x, z) => !(z < gz && Math.abs(x) < 4.2) && !!(z > gz + 7.6 && Math.abs(x) < 6) && !broken.pools.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 1.5 + 0.3) });
    const ground = M.geometry(), rings = M.geometry(), FL = 30;
    const fr = Math.sqrt(R * R - (floor - gy) ** 2);
    for (let ring = 0; ring < 7; ring++) {
      const r0 = ring * fr / 7, r1 = (ring + 1) * fr / 7;
      for (let k = 0; k < FL; k++) {
        const a0 = k / FL * TAU, a1 = (k + 1) / FL * TAU;
        both(ground, [[gx + Math.cos(a0) * r0, floor, gz + Math.sin(a0) * r0], [gx + Math.cos(a1) * r0, floor, gz + Math.sin(a1) * r0],
          [gx + Math.cos(a1) * r1, floor, gz + Math.sin(a1) * r1], [gx + Math.cos(a0) * r1, floor, gz + Math.sin(a0) * r1]],
          rgb((ring + k) % 2 ? DECO.slate : "#31545f"), 0.18);
      }
    }
    // Thin rings of gold let into the floor, spreading from the middle as sound does.
    for (let ring = 0; ring < 9; ring++) {
      const r = 3.1 + ring * 1.55, w = 0.05 - ring * 0.003;
      for (let k = 0; k < 72; k++) {
        const a0 = k / 72 * TAU, a1 = (k + 1) / 72 * TAU, p = (a, q) => [gx + Math.cos(a) * q, floor + 0.012, gz + Math.sin(a) * q];
        both(rings, [p(a0, r - w), p(a1, r - w), p(a1, r + w), p(a0, r + w)], rgb(ring % 3 ? DECO.gold : DECO.honey), ring % 3 ? 0.42 : 0.7);
      }
    }
    ground.polishedStone = true;
    // Pearls grown out of the rock in clusters, lit from within.
    const rand = mulberry32(2008), grown = [];
    const onWall = (a, v, r) => [gx + Math.cos(a) * Math.cos(v) * r, gy + Math.sin(v) * r, gz + Math.sin(a) * Math.cos(v) * r];
    for (let k = 0; k < 12; k++) {
      const a = rand() * TAU, v = 0.3 + rand() * 0.95, tint = ["#fff0d2", "#ffd9c4", "#cdf3ec"][k % 3], n = 4 + Math.floor(rand() * 4);
      for (let c = 0; c < n; c++) {
        const size = (c ? 0.1 + rand() * 0.16 : 0.3 + rand() * 0.14), p = onWall(a + (c ? (rand() - 0.5) * 0.075 : 0), v + (c ? (rand() - 0.5) * 0.06 : 0), R * 0.95 - size * 0.4);
        grown.push(ball(size, tint, c ? 0.6 : 0.8, ...p, 12));
      }
    }
    const glow = M.merge(rings, ...grown);
    glow.castShadow = false;
    const beam = M.lathe({ profile: [[WELL.r * 0.8, top], [1.6, floor + 1.2]], segments: 16, color: () => DECO.honey, emissive: 1 });
    const beamBack = M.lathe({ profile: [[1.6, floor + 1.2], [WELL.r * 0.8, top]], segments: 16, color: () => DECO.honey, emissive: 1 });
    const light = M.moved(M.merge(beam, beamBack), gx, 0, gz);
    light.glass = 0.09; light.lightBeam = 1; light.castShadow = false;
    for (const g of [tube, shell, ground]) g.castShadow = false;
    return { tube, shell, hung, ground, growth: glow, light, top, r: fr, broken: broken.rock, lava: broken.lava, pools: broken.pools, flow: broken.flow };
  });
  // The keeper's seat, in the middle of the grotto: a round step of polished stone, a chair whose back is one great
  // pierced disc of brass round a pearl, its cushion wine velvet, and on the cushion a laptop left open to the room,
  // its `screen` (a picture of its own, stood `at` its place) still running. Nobody sits in it. Its foot at the origin, facing +z.
  const seat = M.cached(() => {
    const disc = (r, hole, d, color, e) => M.turnedX(M.lathe({ profile: [[hole, -d], [r * 0.96, -d], [r, -d * 0.4], [r, d * 0.4], [r * 0.96, d], [hole, d], [hole, -d]], segments: 48, color: () => color, emissive: e }), Math.PI / 2);
    const step = M.merge(
      M.lathe({ profile: [[2.3, 0], [2.3, 0.2], [2.2, 0.26], [1.8, 0.26], [1.8, 0.46], [1.72, 0.52], [0.01, 0.52]], segments: 56, color: (t) => t < 0.5 ? DECO.navy : DECO.slate2, emissive: 0.16 }),
      ...[[2.3, 0.22, 0.03, DECO.gold, 0.42], [1.8, 0.48, 0.03, DECO.honey, 0.85]].map(([r, y, w, c, e]) => M.ring({ r, thickness: w, y, segments: 56, color: c, emissive: e })));
    const back = M.moved(M.turnedX(M.merge(disc(1.02, 0.5, 0.09, DECO.navy, 0.14),
      ...[[1.03, 0.055, DECO.gold, 0.4], [0.5, 0.05, DECO.gold, 0.4], [0.76, 0.02, DECO.honey, 0.9]].flatMap(([r, w, c, e]) => [0.07, -0.07].map((z) => M.moved(M.turnedX(M.ring({ r, thickness: w, y: 0, segments: 48, color: c, emissive: e }), Math.PI / 2), 0, 0, z))),
      ...Array.from({ length: 12 }, (_, k) => ball(0.055, DECO.pearl, 0.6, Math.sin(k / 12 * TAU) * 0.9, Math.cos(k / 12 * TAU) * 0.9, 0.1, 8)),
      ball(0.2, "#fff0d2", 0.9, 0, 0, 0, 16)), -0.14), 0, 2.3, -0.62);
    const chair = M.merge(
      M.lathe({ profile: [[0.62, 0.52], [0.66, 0.6], [0.5, 0.72], [0.56, 0.95], [0.86, 1.06], [0.9, 1.2]], segments: 40, color: () => DECO.navy, emissive: 0.14 }),
      M.lathe({ profile: [[0.9, 1.2], [0.88, 1.32], [0.74, 1.4], [0.01, 1.42]], segments: 40, color: (t) => t < 0.4 ? DECO.plum : DECO.wine, emissive: 0.2 }),
      M.ring({ r: 0.91, thickness: 0.035, y: 1.2, segments: 48, color: DECO.gold, emissive: 0.42 }), M.ring({ r: 0.67, thickness: 0.025, y: 0.6, segments: 40, color: DECO.honey, emissive: 0.85 }),
      ...[-1, 1].map((x) => M.tube({ path: (t) => ({ x: x * (0.96 - Math.sin(t * Math.PI) * -0.06), y: 1.28 + Math.sin(t * Math.PI * 0.5) * 0.62, z: 0.5 - t * 1.05 }), radius: () => 0.06, rings: 14, segments: 8, colorFn: () => DECO.gold, emissive: 0.36 })), back);
    // Satoshi's machine, as the Temple's figure holds one: thin and plain, here in black lacquer edged with brass, left
    // open and turned to the room for whoever sits next. Its keys are lit from under, and one is bitcoin's.
    const W = 1.06, H = 0.66, D = 0.7, LEAN = -0.3, black = "#10161b", parts = [
      M.bevelBox({ w: W, h: 0.045, d: D, color: black, bevel: 0.012, emissive: 0.1 }), M.box({ w: W + 0.012, h: 0.01, d: D + 0.012, color: DECO.gold, emissive: 0.45, offset: { x: 0, y: -0.004, z: 0 } }),
      M.box({ w: W - 0.12, h: 0.006, d: 0.34, color: "#2f9fa0", emissive: 0.5, offset: { x: 0, y: 0.023, z: -0.1 } }),
      M.box({ w: 0.3, h: 0.006, d: 0.17, color: "#1d2830", emissive: 0.16, offset: { x: 0, y: 0.024, z: 0.2 } }), M.box({ w: 0.31, h: 0.004, d: 0.18, color: DECO.gold, emissive: 0.4, offset: { x: 0, y: 0.0235, z: 0.2 } })];
    for (let r = 0; r < 5; r++) for (let k = 0; k < 12; k++) {
      if (r === 4 && k > 3 && k < 8) { if (k === 4) parts.push(M.box({ w: 0.29, h: 0.014, d: 0.05, color: "#1a242b", emissive: 0.12, offset: { x: 0, y: 0.03, z: 0.04 } })); continue; }
      const mark = r === 1 && k === 10;
      parts.push(M.box({ w: 0.064, h: 0.014, d: 0.05, color: mark ? "#f7931a" : "#1a242b", emissive: mark ? 0.95 : 0.12, offset: { x: -0.429 + k * 0.078, y: 0.03, z: -0.236 + r * 0.069 } }));
    }
    const mark = M.moved(M.turnedY(BL.factoryModels.smoothBitcoin(0.2, 0.014, "#f7931a", 0.85), Math.PI), 0, H / 2, -0.02);
    const lid = M.moved(M.turnedX(M.merge(M.bevelBox({ w: W, h: H, d: 0.03, color: black, bevel: 0.01, emissive: 0.1, offset: { x: 0, y: H / 2, z: 0 } }), M.box({ w: W + 0.012, h: H + 0.012, d: 0.009, color: DECO.gold, emissive: 0.45, offset: { x: 0, y: H / 2, z: 0 } }),
      M.box({ w: W - 0.07, h: H - 0.08, d: 0.004, color: "#0b2a30", emissive: 0.6, offset: { x: 0, y: H / 2 + 0.01, z: 0.0165 } }), mark), LEAN), 0, 0.03, -D / 2);
    const hinge = M.beam(-W * 0.42, 0.03, -D / 2, W * 0.42, 0.03, -D / 2, 0.022, DECO.gold, 0.45), laptop = M.moved(M.merge(...parts, lid, hinge), 0, 1.46, 0.12);
    // What he left running, in the greens and noughts and ones of the hood that looks out of the lake.
    const screen = panel(W - 0.08, H - 0.09, 900, (ctx, w, h) => {
      ctx.fillStyle = "#04141a"; ctx.fillRect(0, 0, w, h);
      const rand = mulberry32(2009);
      ctx.font = `600 ${h * 0.052}px ui-monospace, Menlo, monospace`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
      for (let x = 0; x < 34; x++) { const head = rand() * 22, long = 5 + rand() * 9; for (let y = 0; y < 17; y++) { const d = (head - y + 22) % 22, a = d < long ? 1 - d / long : 0; ctx.fillStyle = `rgba(95,224,204,${0.05 + a * 0.3})`; ctx.fillText(rand() < 0.5 ? "0" : "1", (x + 0.5) / 34 * w, (y + 0.5) / 17 * h); } }
      const grad = ctx.createRadialGradient(w * 0.4, h * 0.5, h * 0.1, w * 0.4, h * 0.5, w * 0.62);
      grad.addColorStop(0, "rgba(3,16,21,0.94)"); grad.addColorStop(0.65, "rgba(3,16,21,0.82)"); grad.addColorStop(1, "rgba(3,16,21,0)");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "left";
      [["> bitcoin", "#8ff5e2"], ["block 0   found", "#ffc46a"], ["nonce     2083236893", "#ffc46a"], ["reward    50", "#ffc46a"], ["peers     all of us", "#8ff5e2"], ["> _", "#8ff5e2"]].forEach(([text, color], k) => { ctx.font = `700 ${h * 0.088}px ui-monospace, Menlo, monospace`; ctx.fillStyle = color; ctx.fillText(text, w * 0.07, h * (0.16 + k * 0.137)); });
    }, 0.95);
    const along = H / 2 + 0.01, proud = 0.021;
    const at = { x: 0, y: 1.46 + 0.03 + along * Math.cos(LEAN) - proud * Math.sin(LEAN), z: 0.12 - D / 2 + along * Math.sin(LEAN) + proud * Math.cos(LEAN), lean: LEAN };
    for (const g of [step, chair, laptop]) g.castShadow = false;
    return { step, chair, laptop, screen, at };
  });
  // A shaft of light from the surface: a long soft cone, faint and wide at its foot, which the scene tilts and sways.
  const lightShaft = M.cached(() => {
    const prof = [[1.4, 0], [3.2, -40], [5.2, -78]], back = prof.slice().reverse();
    const g = M.merge(M.lathe({ profile: prof, segments: 12, color: () => "#bff4ff", emissive: 1 }), M.lathe({ profile: back, segments: 12, color: () => "#bff4ff", emissive: 1 }));
    g.glass = 0.05; g.lightBeam = 1; g.fogPierce = 0.35; g.castShadow = false;
    return g;
  });
  // The swimmer's glow: no glass, but a soft aura of light round the head, brightest in a ring just outside it and
  // fading out, that keeps the Ooga breathing in the deep. A picture added to the light behind it, which the scene
  // turns to face the eye and scales to the Ooga; `trim` is a faint ring of light at the neck where it gathers.
  const helmet = M.cached(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const paint = canvas.getContext("2d"), grad = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(120,230,255,0.10)");
    grad.addColorStop(0.55, "rgba(140,240,255,0.22)");
    grad.addColorStop(0.72, "rgba(190,250,255,0.55)");
    grad.addColorStop(0.82, "rgba(120,220,255,0.25)");
    grad.addColorStop(1, "rgba(80,180,255,0)");
    paint.fillStyle = grad; paint.fillRect(0, 0, 128, 128);
    const image = new Image();
    image.src = canvas.toDataURL("image/png");
    const glass = M.panel({ tilesX: 1, tilesY: 1, color: "#000000" });
    glass.castShadow = false;
    glass.imageSurface = { asset: { width: 128, height: 128, load: () => image }, rect: [-0.5, -0.5, 1, 1], cutout: true, soft: true, blend: "add", bright: 0.9 };
    const trim = M.ring({ r: 0.62, thickness: 0.05, y: -0.72, segments: 16, color: "#9ff6ff", emissive: 1 });
    trim.glass = 0.3; trim.lightBeam = 1; trim.castShadow = false;
    return { glass, trim };
  });
  const bubble = M.cached(() => {
    const g = M.lathe({ profile: [[0.01, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [0.01, 1]], segments: 6, color: () => "#d8f8ff", emissive: 0.6 });
    g.glass = 0.4; g.castShadow = false;
    return g;
  });
  const spore = M.cached(() => [["#7dfff0", 0.06], ["#ffdf9c", 0.05], ["#efe0c6", 0.045]].map(([c, s]) => {
    const g = M.box({ w: s, h: s, d: s, color: c, emissive: 1 });
    g.castShadow = false;
    return g;
  }));
  // Where things grow, seeded once: every kelp, tree, anemone and spire, clear of the stone, the beam's trench and
  // the swimmer's start.
  const placements = M.cached(() => {
    const rand = mulberry32(2009), out = { kelp: [], trees: [], anemones: [], spires: [] };
    const clear = (x, z, gap) => Math.hypot(x - STONE.x, z - STONE.z) > STONE.R + gap && Math.hypot(x - CHAMBER.x, z - CHAMBER.z) > CHAMBER.R + gap + 1 && !(Math.abs(x) < 6 && z > STONE.z && z < 34)
      && REEFS.every((R) => Math.hypot(x - R.x, z - R.z) > R.r + 1) && Math.hypot(x - GROVE.x, z - GROVE.z) > GROVE.r + 2 && Math.hypot(x - OCTO.x, z - OCTO.z) > 5;
    const scatter = (list, n, r0, r1, gap, extra) => {
      for (let tries = 0; list.length < n && tries < n * 40; tries++) {
        const a = rand() * TAU, r = r0 + Math.sqrt(rand()) * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (!clear(x, z, gap) || list.some((p) => Math.hypot(p.x - x, p.z - z) < extra)) continue;
        list.push({ x, y: floorAt(x, z) - 0.2, z, turn: rand() * TAU, v: Math.floor(rand() * 3), phase: rand() * TAU });
      }
    };
    scatter(out.trees, 9, 14, 42, 6, 9);
    scatter(out.spires, 10, 44, 58, 4, 10);
    scatter(out.kelp, 70, 8, 48, 3, 1.6);
    scatter(out.anemones, 36, 6, 44, 2, 1.4);
    // Reuse some of the more distant unoccupied holdfasts to frame the lamp trail.
    // Seahorses use every fifth root; neither those roots nor the other species move.
    const banks = mulberry32(2309), donors = out.kelp.map((p, i) => [i, Math.hypot(p.x, p.z)])
      .filter(([i, r]) => i % 5 !== 0 && r > 30).sort((a, b) => b[1] - a[1]);
    for (const side of [-1, 1]) for (const [x0, z0] of [[9, 20], [13, 12], [9, 4], [14, -9]]) {
      const x = side * (x0 + banks() * 2), z = z0 + (banks() - 0.5) * 3;
      if (!donors.length || !clear(x, z, 4) || out.kelp.some((p) => Math.hypot(x - p.x, z - p.z) < 2.2)) continue;
      out.kelp[donors.shift()[0]] = { x, y: floorAt(x, z) - 0.18, z, v: 1 + Math.floor(banks() * 2) };
    }
    for (const t of out.trees) t.v %= 2;
    return out;
  });
  BL.deepModels = { LAYOUT, THROAT, throatAt, throat, mound, writing, STONE, CHAMBER, WELL, GROTTO, grotto, rockWall, spike, dripstone, seat, cowrieShell, glassBead, JEWELS, bill, meltParts, bitcoinMark, bitcoinCoin, INKS, EEL, eelSkin, eelParts, DECO, NAME, ringPearl, lampPost, causticFloors, causticSea, glossDisc, glossFloors, plaques, lightShaft, panel, gilt, both, ball, shell, bead, rai, struck, bitcoinCoin, jelly, tentacles, floorAt, outerAt, holeAt, stoneHalf, raiFoot, seabed, pebbles, pole, kelp, createKelpPose, lanternTree, anemone, spire, raiStone, seal, rim, beam, surface, helmet, bubble, mantaBody, mantaWing, mantaEyes, MANTA_HINGE, whaleBody, whaleFlipper, whaleFlukes, seahorse, OCTO, octoMantle, octoArm, REEFS, reef, fish, GROVE, giantKelp, organPipe, clam, spore, placements };
})();
