// Banana Club's floor: a polished marble hall with a dark border, a field of dark veined tiles patterned with white
// diamonds, gold lines, two inlaid medallions, the central runner with paired Bitcoin marks,
// dark marble and four-fold rosettes in the side aisles (no red or maroon
// anywhere on the floor), all flat and laid side by side (no layer stacked on another where it can be cut instead, for
// the Canvas 2D sort), and on WebGL a gloss sheet over the polished bays outside the plinth and the north channel's glass.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, K = BL.pokerMarble, hexToRgb = BL.math.hexToRgb;
  // The gloss sheet's strength and its height over the marble's top (above every inlay, so its plane clips none into
  // the reflection).
  const GLOSS = 0.45, PANE_GLOSS = 0.60, Y = 0.02;
  // Heights: the marble's top (the tiles' slabs are 0.35 thick, set 0.19 down), the cloth's top, the skirts' foot.
  const TOP = -0.015, CLOTH = 0.006, SKIRT = -0.08, LIFT = 0.004, TILE_H = 0.35, TILE_Y = TOP - TILE_H / 2;
  const WHITE = "#efe6d2", NERO = "#13120f", NERO_SOFT = "#332d25", GOLD = K.GOLD, DARK_GOLD = "#8a6a35", GREY = "#b9b2a6";
  const VEINS = { field: ["#bab3a8", "#c6b28d", "#bab3a8"], border: ["#cfc6b8", "#8f7a55"] };
  // The field is a diamond checker of nero tiles: a white diamond at every corner where field tiles meet, of half-diagonal REACH, so
  // it reaches the tiles' mid-edges and the field is half dark and half white, cut into triangles where it meets the
  // border, the aisles and the bands. Reflections read over the dark stone.
  const REACH = 2;
  // Dark veined marble between gold lines. Both straight runs have paired Bitcoin medallions.
  const ORANGE = "#d7761c", DARK_VEINS = ["#463e31", "#514637", "#342e26", "#514637", "#463e31", "#645239"], STRIP_HALF = 3, TILE = 1.5, MARK_AT = 0.36;
  const MARK = Object.freeze({ mark: "#bc8644", gem: "#fada90" });
  // The layout, in room metres. The runner's two lengths run between the medallions; its dark stone is STRIP_HALF
  // either side of x = 0 and its frame reaches RUNNER_HALF. The bronze-edged aisles lie between the tables' chairs and the
  // statues' plinths; each frames one rosette tile across its stone
  // (`AISLE_FRAME`), whole tiles only.
  const WEST_EXTENSION = BL.pokerTreasuryLayout.westExtension;
  const CELL = 4, RUNNER_HALF = 3.65, END = 0.08, RUNS = [[6, 26], [-26, -6]];
  const AISLE_X = 5 * CELL, AISLE_FRAME = 0.55, AISLE_HALF = TILE / 2 + AISLE_FRAME;
  const AISLE = { x0: AISLE_X - AISLE_HALF, x1: AISLE_X + AISLE_HALF, z0: -26, z1: 26 };
  const LOCK_WELL = Object.freeze({ half:2, trim:.28, near:-26, far:BL.pokerTreasuryLayout.bounds.z1, depth:1.17 });
  const MEDALLIONS = Object.freeze([
    { x: 0, z: 0, r: 2.6, block: [-6, -6, 6, 6], points: 16, rIn: 1.45, ro: 2.34, tips: [2.34, 1.8, 2.1, 1.8], rings: [[2.34, 2.38, GOLD], [2.38, 2.55, NERO], [2.55, 2.6, GOLD]], seed: 81 },
    { x: 0, z: 29, r: 2.8, bedY: -.85, block: [-6, 26, 6, 34], points: 8, rIn: 0.32, ro: 2.3, tips: [2.3, 1.45], rings: [[2.3, 2.38, GOLD], [2.38, 2.68, NERO], [2.68, 2.8, GOLD]], seed: 82 }
  ].map(m => Object.freeze(m)));
  // First tile's diamond inside the Bifrost border, mirrored across the runner for the western tree.
  const ARRIVAL_DIAMOND = Object.freeze({ x: AISLE_X, z: MEDALLIONS[1].block[3] - CELL / 2 });
  // Cross sections of the glazed channel. The same corners cut the stone, support
  // the brass frame and bound each pane. Both lanes share a pane until they fork.
  const FORK = 6, BANK = 2.84, CHANNEL_HALF = MEDALLIONS[1].ro*Math.sin(Math.PI/8), OUTLET = 28, TRACK_Y = -.68;
  const CODE_BED = TRACK_Y-.074, PANE_Y = TOP+.032;
  const bankAt = z => BANK * Math.max(0, 1-z*z/(FORK*FORK))**3;
  const channelRows = [LOCK_WELL.near, -22, -18, -14, -10];
  for(let k=0;k<=48;k++) channelRows.push(FORK*(k/24-1));
  channelRows.push(10,14,18,22,26,OUTLET);
  const spans = [];
  for(let k=1;k<channelRows.length;k++){
    const za=channelRows[k-1], zb=channelRows[k], a=bankAt(za), b=bankAt(zb);
    for(const side of [-1,1]){
      const ia=Math.max(0,a-.12), ib=Math.max(0,b-.12);
      const oa=a+CHANNEL_HALF, ob=b+CHANNEL_HALF;
      spans.push({za,zb,side,ia,ib,oa,ob});
    }
  }
  // The channel stays deep under the carriers; either shoulder eases up to the round brass rim.
  const outletBed = x => {
    const t=Math.max(0,Math.min(1,(Math.abs(x)/CHANNEL_HALF-.56)/.44));
    return CODE_BED+(TOP-CODE_BED)*t*t*(3-2*t);
  };
  const gallery = Object.freeze({outletBed,spans, bankAt, FORK, BANK, CHANNEL_HALF, OUTLET, TRACK_Y, CODE_BED, PANE_Y, PANE_GLOSS});
  // Split a convex face at a vertical plane, preserving its winding and height.
  const split = (points, distance) => {
    const inside=[], outside=[];
    let a=points[points.length-1], da=distance(a);
    for(const b of points){
      const db=distance(b);
      if((da>0 && db<0) || (da<0 && db>0)){
        const t=da/(da-db), p=a.map((v,j)=>v+(b[j]-v)*t);
        inside.push(p); outside.push(p);
      }
      if(db>=0) inside.push(b);
      if(db<=0) outside.push(b);
      a=b; da=db;
    }
    return [inside,outside];
  };
  // At build time, divide just the stone faces that cross an opening. Lower their
  // interiors to the channel bed. Untouched faces retain their original vertices.
  const inset = (geo, sections, open = false) => {
    const output=[], v=geo.verts;
    for(const face of geo.faces){
      if(face.poolBed){output.push(face);continue;}
      const points=face.i.map(i=>[v[3*i],v[3*i+1],v[3*i+2]]);
      const xs=points.map(p=>p[0]), zs=points.map(p=>p[2]);
      const xmin=Math.min(...xs), xmax=Math.max(...xs), zmin=Math.min(...zs), zmax=Math.max(...zs);
      let pieces=[points];
      const emit=(poly, recessed)=>{
        const ids=poly.map(([x,y,z])=>M.pushVert(geo,x,recessed?Math.min(y,TRACK_Y-.09):y,z));
        output.push({...face,i:ids});
      };
      for(const {za,zb,side,ia,ib,oa,ob} of sections){
        if(zmin>zb || zmax<za || (side>0?xmin:-xmax)>=Math.max(oa,ob) || (side>0?xmax:-xmin)<=Math.min(ia,ib)) continue;
        const keep=[];
        for(const piece of pieces){
          let inner=piece;
          const scraps=[];
          for(const dist of [p=>p[2]-za,p=>zb-p[2],p=>side*p[0]-ia-(ib-ia)*(p[2]-za)/(zb-za),p=>oa+(ob-oa)*(p[2]-za)/(zb-za)-side*p[0]]){
            // A vertical stone skirt can lie exactly on a section's end plane.
            // Keep clipping it against the channel sides so it cannot span the glass.
            if(inner.every(p=>dist(p)>=0))continue;
            if(inner.every(p=>dist(p)<=0)){inner=[];break;}
            const [pass,rest]=split(inner,dist);
            scraps.push(rest); inner=pass;
          }
          if(inner.length>=3){
          // The code lining closes the opening. A buried face could overpaint it in Canvas depth order.
          if(!open && zmin!==zmax)emit(inner,true);
          keep.push(...scraps);
        }
          else keep.push(piece);
        }
        pieces=keep;
      }
      for(const poly of pieces){
        if(poly===points)output.push(face);
        else emit(poly,false);
      }
    }
    geo.faces=output;
    return geo;
  };
  // The runner's dark stone, as rectangles [x0, z0, x1, z1].
  const STRIP = Object.freeze(RUNS.map(([a, b]) => Object.freeze([-STRIP_HALF, a + END, STRIP_HALF, b - END])));
  // The side aisles, as rectangles [x0, z0, x1, z1] (polished, under the gloss sheet; the gold seam
  // lines stop at them). There is no cloth on the floor.
  const INLAYS = Object.freeze([
    [AISLE.x0, AISLE.z0, AISLE.x1, AISLE.z1], [-AISLE.x1, AISLE.z0, -AISLE.x0, AISLE.z1]
  ].map(c => Object.freeze(c)));
  const rgbs = new Map(), rgb = hex => { if (!rgbs.has(hex)) rgbs.set(hex, hexToRgb(hex)); return rgbs.get(hex); };
  // A flat polygon of [x, z] points at height y, wound to face up.
  const flat = (geo, pts, y, hex) => {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const ids = pts.map(p => M.pushVert(geo, p[0], y, p[1]));
    M.face(geo, area > 0 ? ids.reverse() : ids, rgb(hex));
  };
  const rect = (geo, x0, z0, x1, z1, y, hex) => flat(geo, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, hex);
  // Four upright faces round a rectangle from y1 down to y0, facing out, closing the gap to a bevelled neighbour.
  const skirt = (geo, x0, z0, x1, z1, y1, y0, hex, endGap = 0) => {
    const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const side = (a, b) => {
      const ids = [M.pushVert(geo, a[0], y1, a[1]), M.pushVert(geo, b[0], y1, b[1]), M.pushVert(geo, b[0], y0, b[1]), M.pushVert(geo, a[0], y0, a[1])];
      // Wind it to face away from the rectangle's middle: its normal is (b - a) x (down), checked against the way out.
      const ex = b[0] - a[0], ez = b[1] - a[1], dy = y0 - y1, nx = -ez * dy, nz = ex * dy;
      const ox = (a[0] + b[0]) / 2 - (x0 + x1) / 2, oz = (a[1] + b[1]) / 2 - (z0 + z1) / 2;
      M.face(geo, nx * ox + nz * oz < 0 ? ids.reverse() : ids, rgb(hex));
    };
    for (let i = 0; i < 4; i++) {
      if (i === 2 && endGap) {
        side(c[2], [endGap, z1]);
        side([-endGap, z1], c[3]);
      } else side(c[i], c[(i + 1) % 4]);
    }
  };
  const diamond = (geo, cx, cz, a, y, hex) => flat(geo, [[cx, cz - a], [cx + a, cz], [cx, cz + a], [cx - a, cz]], y, hex);
  // How a vein is drawn: its width (w plus up to span, m), its segments' length (len plus up to step), how far its ends
  // taper (end, a share of its middle's width) and the chance of one branch off it. BOLD is the dark stone's and the
  // medallions' veining; FINE the white field's and the orange runner's: thin, longer, tapering to a hair, often forked.
  const BOLD = { w: 0.04, span: 0.07, len: 0.2, step: 0.35, end: 0.3, branch: 0 };
  const FINE = { w: 0.012, span: 0.026, len: 0.14, step: 0.22, end: 0.08, branch: 0.65 };
  // A tapering strip along pts, width w(j) at point j, flat at y.
  const strip = (geo, pts, width, y, hex) => {
    const last = pts.length - 1, side = [];
    for (let j = 0; j <= last; j++) {
      const p = pts[Math.max(0, j - 1)], q = pts[Math.min(last, j + 1)], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, w = width(j, last) / 2;
      side.push([pts[j][0] + dz / l * w, pts[j][1] - dx / l * w, pts[j][0] - dz / l * w, pts[j][1] + dx / l * w]);
    }
    for (let j = 0; j < last; j++) { const s = side[j], t = side[j + 1]; flat(geo, [[s[0], s[1]], [t[0], t[1]], [t[2], t[3]], [s[2], s[3]]], y, hex); }
  };
  // Marble veins: meandering strips of a few bends each, tapering, inside a flat of half-extents hx by hz round
  // (cx, cz) and where `allowed` says, every turn and length drawn from `rand` in a fixed order (BOLD draws no more
  // than it always did); a fine vein may fork once, the branch leaving at a bend and thinning to nothing.
  const veins = (geo, rand, cx, cz, hx, hz, y, count, tones, allowed = null, look = BOLD) => {
    const base = rand() * Math.PI;
    const inside = (x, z, margin) => Math.abs(x - cx) <= hx - margin && Math.abs(z - cz) <= hz - margin && (!allowed || allowed(x, z));
    for (let v = 0; v < count; v++) {
      const hex = tones[v % tones.length];
      let x = cx + (rand() * 2 - 1) * hx * 0.85, z = cz + (rand() * 2 - 1) * hz * 0.85, a = base + (rand() - 0.5) * 0.9;
      const n = 6 + Math.floor(rand() * 6), w0 = look.w + rand() * look.span, pts = [[x, z]], turns = [a];
      if (allowed && !allowed(x, z)) continue;
      for (let s = 0; s < n; s++) {
        a += (rand() - 0.5) * 0.75;
        const len = look.len + rand() * look.step, nx = x + Math.sin(a) * len, nz = z + Math.cos(a) * len;
        if (!inside(nx, nz, w0)) break;
        x = nx; z = nz; pts.push([x, z]); turns.push(a);
      }
      if (pts.length < 2) continue;
      // Thickest in its middle, fine at its ends.
      const along = (j, last) => w0 * (look.end + (1 - look.end) * Math.sin(Math.PI * (j + 0.5) / (last + 1)));
      strip(geo, pts, along, y, hex);
      if (!look.branch || pts.length < 4 || rand() >= look.branch) continue;
      const at = 1 + Math.floor(rand() * (pts.length - 2)), wb = along(at, pts.length - 1) * 0.7, fork = [pts[at]];
      let b = turns[at] + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.4), bx = pts[at][0], bz = pts[at][1];
      for (let s = 0, m = 2 + Math.floor(rand() * 3); s < m; s++) {
        b += (rand() - 0.5) * 0.6;
        const len = look.len * 0.8 + rand() * look.step * 0.6, nx = bx + Math.sin(b) * len, nz = bz + Math.cos(b) * len;
        if (!inside(nx, nz, wb)) break;
        bx = nx; bz = nz; fork.push([bx, bz]);
      }
      if (fork.length > 1) strip(geo, fork, (j, last) => wb * (1 - 0.9 * j / last), y, hex);
    }
  };
  const cache = M.scopedMap();
  const once = (key, make) => { if (cache.has(key)) return cache.get(key); const g = make(); cache.set(key, g); return g; };
  // A bevelled marble tile (the kit's slab) w by d about its own middle, top at TILE_H / 2, with its veins.
  const tile = (w, d, seed, color, tones, count, look = BOLD) => once(["tile", w, d, seed, color, count, look === FINE ? "fine" : "bold"].join(":"), () => {
    const bevel = Math.min(w, TILE_H, d, 0.3) * 0.2, lines = M.merge();
    veins(lines, BL.math.mulberry32(seed * 7919 + count), 0, 0, w / 2 - bevel, d / 2 - bevel, TILE_H / 2 + LIFT, count, tones, null, look);
    const stone = M.merge(K.slab({ w, h: TILE_H, d, seed, color, veins: 0 }), lines);
    stone.polishedStone = true;
    return stone;
  });
  // The chapel grounds use the same branching veins as the casino, in cool white stone.
  const chapelFlag=(w,d,x,z,seed,lite)=>{
    const source=tile(w,d,seed,"#f0f1f1",["#b9bec2","#cdd0d1","#acb1b7"],lite?2:6,FINE);
    return M.moved(M.merge(source),x,-TILE_H/2,z);
  };
  // Leave the centre open down to the code bed. The hall's pane carries its own brass edges.
  const bridgeSlab = (w,h,d,runner,seed,lite) => {
    // Set the stone back a centimetre so its inner face cannot flicker through the animated lining.
    const y=h/2, hd=d/2, edge=runner+.01, shoulder=w/2-edge, rand=BL.math.mulberry32(seed*7919);
    const parts=[M.box({w:edge*2,h:.025,d,color:lite?K.WHITE:NERO,offset:{y:.0125-y}})];
    for(const side of [-1,1]){
      const x=side*(edge+shoulder/2);
      const g=M.box({w:shoulder,h:h+TOP,d,color:K.WHITE,offset:{x,y:TOP/2}});
      rect(g,side<0?-edge:runner,-hd,side<0?-runner:edge,hd,y+TOP,K.WHITE);
      veins(g,rand,x,0,shoulder/2-.05,hd-.05,y+TOP+LIFT,lite?1:3,VEINS.field,null,lite?BOLD:FINE);
      parts.push(g);
    }
    return M.merge(...parts);
  };
  // The channel's bed under the open ink, in the deck's marble and with its soft glow. Its top is at y 0.
  const bridgeBed = (half,d,seed) => {
    const g=M.geometry(), rand=BL.math.mulberry32(seed*7919);
    rect(g,-half,-d/2,half,d/2,0,K.WHITE);
    veins(g,rand,0,0,half-.05,d/2-.05,LIFT,Math.round(half*10),VEINS.field,null,FINE);
    for(const f of g.faces)f.emissive=.36;
    return g;
  };
  // Canvas 2D's field tile: the pattern cut into its top side by side (an octagon, or a diamond, in `middle` and the four
  // corner triangles in `corner`), since its painter's sort cannot draw a flat laid over a larger one; plain sides, no veins.
  const liteTile = (w, d, middle, corner) => once(["lite-tile", w, d, REACH, middle].join(":"), () => {
    const geo = M.merge(), hx = w / 2, hz = d / 2, r = Math.min(REACH, hx, hz), y = TILE_H / 2;
    const ring = [[-hx + r, -hz], [hx - r, -hz], [hx, -hz + r], [hx, hz - r], [hx - r, hz], [-hx + r, hz], [-hx, hz - r], [-hx, -hz + r]];
    flat(geo, ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 1e-9; }), y, middle);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) flat(geo, [[sx * hx, sz * hz], [sx * (hx - r), sz * hz], [sx * hx, sz * (hz - r)]], y, corner);
    skirt(geo, -hx, -hz, hx, hz, y, -y, middle);
    return geo;
  });
  // Which part of the floor a 4 m cell is (columns 0 to 12 from x -24, rows 0 to 18 from z -36).
  const kindOf = (col, row) => {
    const edgeCol = col === 0 || col === 12, aisleCol = col === 1 || col === 11;
    if (col===6 && (row===1 || row===2)) return "lock";
    if (edgeCol || row === 0 || row === 18) return "border";
    if (row >= 3 && col >= 5 && col <= 7) return "band";
    if (aisleCol && row >= 3 && row <= 15) return "aisle";
    return "field";
  };
  const runnerRow = row => row >= 3 && row <= 15 && (row <= 7 || row >= 11);
  // One length of runner from za to zb, all flush at the marble's top: gold end bars; each side a gold line, a nero band
  // and the gold trim; the dark stone between them in 4 m rows, veined. A skirt closes it against the bevelled tiles.
  const runner = (za, zb, lite) => {
    const geo = M.merge(), seams = [za + END], rand = BL.math.mulberry32(901);
    for (let z = za + CELL; z < zb - END; z += CELL) seams.push(z);
    seams.push(zb - END);
    rect(geo, -RUNNER_HALF, za, RUNNER_HALF, za + END, TOP, GOLD); rect(geo, -RUNNER_HALF, zb - END, RUNNER_HALF, zb, TOP, GOLD);
    for (let k = 0; k + 1 < seams.length; k++) {
      const a = seams[k], b = seams[k + 1];
      for (const s of [-1, 1]) for (const [p, q, hex] of [[STRIP_HALF, 3.05, GOLD], [3.05, 3.565, NERO], [3.565, RUNNER_HALF, GOLD]])
        rect(geo, Math.min(s * p, s * q), a, Math.max(s * p, s * q), b, TOP, hex);
      rect(geo, -STRIP_HALF, a, STRIP_HALF, b, TOP, NERO);
      veins(geo, rand, 0, (a + b) / 2, STRIP_HALF - 0.05, (b - a) / 2 - 0.05, TOP + LIFT, lite ? 2 : 9, lite ? DARK_VEINS.slice(0, 1) : DARK_VEINS, null, lite ? BOLD : FINE);
    }
    // This piece is turned half a revolution for the vault. Leave the
    // whole widened opening to its glyph wall, including both shoulders.
    skirt(geo, -RUNNER_HALF, za, RUNNER_HALF, zb, TOP, SKIRT, GOLD, LOCK_WELL.half - LOCK_WELL.trim);
    geo.castShadow = false;
    return geo;
  };
  // The Bitcoin mark: a bold B (a stem, three bars and two half rings, the lower one wider) with two short strokes above
  // and two below, 0.5 m tall, in its own xz plane with its top toward -z, centred on its origin. Flat convex pieces,
  // one cached geometry.
  const mark = () => once("mark", () => {
    const geo = M.merge();
    BL.bitcoinSmoke.markFaces(points => flat(geo,points,0,MARK.mark));
    geo.castShadow = false;
    return geo;
  });
  // Use the hearth's tilted Bitcoin silhouette. Split at each vertex height and
  // fill alternate spans, keeping both counters open without a texture or stencil.
  const coinFaces = () => once("coinFaces", () => {
    const rings = BL.factoryModels.bitcoinOutline(), levels = new Set(), edges = [], faces = [];
    const radius = Math.max(...rings[0].map(([x,y]) => Math.hypot(x,y)));
    for (const ring of rings) ring.forEach(([x,y],i) => {
      const [u,v] = ring[(i+1)%ring.length];
      levels.add(y);
      if (v !== y) edges.push({ x, y, v, slope: (u-x)/(v-y) });
    });
    const rows = [...levels].sort((a,b) => a-b);
    for (let i = 1; i < rows.length; i++) {
      const lo = rows[i-1], hi = rows[i], mid = (lo+hi)/2;
      const cuts = edges.filter(e => (e.y > mid) !== (e.v > mid))
        .map(e => [e.x+(lo-e.y)*e.slope,e.x+(hi-e.y)*e.slope])
        .sort((a,b) => a[0]+a[1]-b[0]-b[1]);
      for (let j = 0; j < cuts.length; j += 2) {
        const a = cuts[j], b = cuts[j+1], points = [[a[0],lo]];
        if (b[0]-a[0] > 1e-8) points.push([b[0],lo]);
        points.push([b[1],hi]);
        if (b[1]-a[1] > 1e-8) points.push([a[1],hi]);
        if (points.length >= 3) faces.push(points.map(([x,y]) => [x/radius,-y/radius]));
      }
    }
    return faces;
  });
  const coinMark = (g, x, z, y, radius, color) => {
    for (const face of coinFaces()) {
      flat(g,face.map(([u,v]) => [x+radius*u,z+radius*v]),y,color);
      g.faces[g.faces.length-1].emissive = .42;
    }
  };
  // A single pair for each four-metre bay. Translate the two dies without reflecting
  // their lettering. Both centres bisect the stone between the glass and the gold frame.
  const COIN_X = (CHANNEL_HALF + STRIP_HALF) / 2;
  const entrancePair = (lite = false) => once(lite ? "coinsLite" : "coins", () => {
    const g = M.geometry(), gold = "#e6a849", light = "#ffdf91", bronze = "#bb7736";
    for (const cx of [-COIN_X, COIN_X]) {
      const at = (u, v) => [cx+u, .29+v];
      const quad = (a,b,c,d,color) => flat(g,[a,b,c,d],0,color);
      coinMark(g,cx,.29,0,.51,light);
      // Two burnished rings, with short engraved ticks between them.
      const n = lite ? 20 : 48, edge = (i,r) => at(Math.sin(i*2*Math.PI/n)*r, Math.cos(i*2*Math.PI/n)*r);
      for (let i = 0; i < n; i++) {
        quad(edge(i,.69),edge(i+1,.69),edge(i+1,.742),edge(i,.742),Math.cos((i+.5)*4*Math.PI/n) > 0 ? gold : light);
        if (lite) continue;
        quad(edge(i,.574),edge(i+1,.574),edge(i+1,.598),edge(i,.598),gold);
        quad(edge(i-.12,.619),edge(i+.12,.619),edge(i+.12,.67),edge(i-.12,.67),i%3 ? bronze : light);
      }
      for (let i = -2; i <= 2; i++) {
        const x = i*.317, z = -1.92+Math.abs(i)*.28, u = i*.157, v = -Math.sqrt(.79*.79-u*u);
        quad(at(u-.031,v),at(u+.031,v),at(x+.066,z+.13),at(x-.066,z+.13),i%2 ? gold : light);
        if (!lite) flat(g,[at(x-.066,z+.1),at(x+.066,z+.1),at(x,z-.022)],0,gold);
      }
      for (const s of [-1,1]) diamond(g,cx+s*.875,.29,.074,0,gold);
      for (const s of [-1,1]) {
        quad(at(0,.79),at(s*.167,1.01),at(s*.12,1.01),at(0,.84),light);
        quad(at(0,1.35),at(s*.167,1.01),at(s*.12,1.01),at(0,1.26),gold);
      }
      quad(at(0,.84),at(.12,1.01),at(0,1.26),at(-.12,1.01),"#46c3a1");
    }
    for (const f of g.faces) f.emissive = .78;
    g.castShadow = false;
    return g;
  });
  // One rosette tile, TILE square about its middle: four marks moved out MARK_AT and turned a quarter at a time, feet
  // in, so a quarter turn of the tile maps it onto itself; a light diamond at its middle and a quarter diamond at each
  // corner, which the neighbouring tiles complete. Laid just over the stone (veins under it) on the full set only.
  const GEM = 0.07;
  const rosette = () => once("rosette", () => {
    const parts = [], m = mark(), h = TILE / 2, y = TOP + 2 * LIFT;
    for (let k = 0; k < 4; k++) {
      const t = k * Math.PI / 2;
      parts.push(M.moved(M.turnedY(M.merge(m), t), -Math.sin(t) * MARK_AT, y, -Math.cos(t) * MARK_AT));
    }
    const gems = M.merge();
    diamond(gems, 0, 0, GEM, y, MARK.gem);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) flat(gems, [[sx * h, sz * h], [sx * (h - GEM), sz * h], [sx * h, sz * (h - GEM)]], y, MARK.gem);
    const g = M.merge(...parts, gems); g.castShadow = false;
    return g;
  });
  // Framed marble for each side aisle, with its own four-fold rosette tiles.
  const inlay = (w, d, frame, lite, seed) => {
    const geo = M.merge(), hx = w / 2, hz = d / 2, rand = BL.math.mulberry32(seed);
    const band = (p, q, hex) => {
      rect(geo, -hx + p, -hz + p, hx - p, -hz + q, TOP, hex); rect(geo, -hx + p, hz - q, hx - p, hz - p, TOP, hex);
      rect(geo, -hx + p, -hz + q, -hx + q, hz - q, TOP, hex); rect(geo, hx - q, -hz + q, hx - p, hz - q, TOP, hex);
    };
    band(0, 0.05, GOLD); band(0.05, frame - 0.08, NERO); band(frame - 0.08, frame, GOLD);
    const sx = hx - frame, sz = hz - frame;
    // Twenty-one blocks on each side of the aisle. Opposing chevrons meet at a gold key.
    if (!lite) for (const side of [-1, 1]) {
      const x = side * (hx - frame / 2), pitch = 2 * sz / 21;
      for (let k = -10; k <= 10; k++) {
        const z = k * pitch;
        diamond(geo, x, z, .135, TOP + LIFT, k % 5 ? "#be894f" : "#f0ce86");
        for (const dir of [-1, 1]) {
          const tip = z + dir * .22, end = z + dir * (pitch / 2 - .045);
          for (const dx of [-.142, .142]) flat(geo, [[x, tip], [x + dx, tip + dir * .17],
            [x + dx, end], [x, end - dir * .17]], TOP + LIFT, dx * dir > 0 ? "#365058" : "#20333b");
        }
      }
    }
    for (let z = -sz; z < sz - 1e-6; z += CELL) {
      const b = Math.min(sz, z + CELL);
      rect(geo, -sx, z, sx, b, TOP, NERO);
      veins(geo, rand, 0, (z + b) / 2, sx - 0.05, (b - z) / 2 - 0.05, TOP + LIFT, lite ? 1 : Math.max(2, Math.round(9 * sx / STRIP_HALF)), lite ? DARK_VEINS.slice(0, 1) : DARK_VEINS, null, lite ? BOLD : FINE);
    }
    skirt(geo, -hx, -hz, hx, hz, TOP, SKIRT, GOLD);
    geo.castShadow = false;
    return geo;
  };
  // The rosette tiles' middles on an inlay w by d with `frame`, about its middle: as many whole tiles as fit each way, centred.
  const inlayTiles = (w, d, frame) => {
    const nx = Math.floor((w - 2 * frame + 1e-9) / TILE), nz = Math.floor((d - 2 * frame + 1e-9) / TILE), out = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) out.push([(i - (nx - 1) / 2) * TILE, (j - (nz - 1) / 2) * TILE]);
    return out;
  };
  // A medallion inlaid flush in its block of marble: a star of `points` (tips by turn from `tips`, each split light and
  // dark down its axis) over an orange field (the runner's stone) from rIn to ro, rings out to r, and the block's marble
  // round it to its square edge, every piece beside the next on shared vertices (the rings and the field's rim on one
  // polygon of N sides).
  const lakeSectors = lite => lite ? 64 : 128;
  // Fan the stone (or its reflection) from a circular boundary to its rectangular tile bay.
  const surround = (m,radius,N,emit) => {
    const [bx0,bz0,bx1,bz1]=m.block;
    const at=(r,a)=>[m.x+r*Math.sin(a),m.z+r*Math.cos(a)];
    const edge = a => {
      const dx = Math.sin(a), dz = Math.cos(a), tx = dx > 1e-12 ? (bx1 - m.x) / dx : dx < -1e-12 ? (bx0 - m.x) / dx : Infinity, tz = dz > 1e-12 ? (bz1 - m.z) / dz : dz < -1e-12 ? (bz0 - m.z) / dz : Infinity, t = Math.min(tx, tz);
      return [m.x + dx * t, m.z + dz * t];
    };
    const corners = [[bx0, bz0], [bx1, bz0], [bx1, bz1], [bx0, bz1]].map(c => ({ c, a: (Math.atan2(c[0] - m.x, c[1] - m.z) + Math.PI * 2) % (Math.PI * 2) }));
    for (let i = 0; i < N; i++) {
      const a = i * Math.PI * 2 / N, b = (i + 1) * Math.PI * 2 / N, corner = corners.find(c => c.a > a + 1e-9 && c.a < b - 1e-9);
      const pts = [at(radius, a), edge(a)];
      if (corner) pts.push(corner.c);
      pts.push(edge(b), at(radius, b));
      emit(pts);
    }
  };
  // Broken basalt shelves descend from the flush brass rim to the vent.
  // The last sector at the outlet shares the track's exact cross-section.
  const poolBed = (geo, m, N) => {
    const random=BL.math.mulberry32(m.seed), center=M.pushVert(geo,m.x,m.bedY-.39,m.z);
    const basalt=["#211c22","#302529","#49312d","#372327","#1c1920"];
    const scorch=["#75271a","#a53613","#501e18","#d74912","#65251a"];
    const add=(ids,hex,emissive)=>{
      M.face(geo,ids,rgb(hex),{emissive});
      geo.faces[geo.faces.length-1].poolBed=true;
    };
    let inner;
    for(let j=0;j<5;j++){
      const outer=[];
      for(let i=0;i<N;i++){
        const a=i*2*Math.PI/N,x=Math.sin(a),z=Math.cos(a);
        const rim=z<0?outletBed(x*m.ro):TOP;
        const cut=1-(TOP-rim)/(TOP-CODE_BED);
        const r=m.ro-(j===4?0:(4-j)*.127+random()*.089);
        const h=j===4?rim:rim-((4-j)*.055+cut*(.034+random()*.105+(3-j)*.16));
        outer.push(M.pushVert(geo,m.x+x*r,h,m.z+z*r));
      }
      for(let i=0;i<N;i++){
        const k=(i+1)%N;
        if(!inner){add([outer[i],outer[k],center],"#48160d",.4);continue;}
        const palette=j===1?scorch:basalt;
        const hot=j===1 && random()<.23;
        add([outer[i],outer[k],inner[k]],palette[Math.floor(random()*5)],j===1?.86:.42);
        add([outer[i],inner[k],inner[i]],hot?"#ff5611":palette[Math.floor(random()*5)],hot?1:j===1?.92:.58);
      }
      inner=outer;
    }
    return geo;
  };
  const medallion = (m, lite) => {
    const pool = m === MEDALLIONS[1];
    const geo = M.merge(), P = m.points, h = Math.PI / P, SUB = lite ? 1 : 3;
    const N = pool ? lakeSectors(lite) : 2 * P * SUB, [bx0, bz0, bx1, bz1] = m.block;
    const at = (r, a) => [m.x + r * Math.sin(a), m.z + r * Math.cos(a)];
    if (pool) {
      poolBed(geo, m, N);
    } else {
      // On the orange field: the longest points white, the next dark, any shorter gold.
      const tipOf = k => m.tips[k % m.tips.length], second = Math.max(...m.tips.slice(1));
      const tones = k => tipOf(k) === m.tips[0] ? [WHITE, GREY] : tipOf(k) === second ? [NERO_SOFT, NERO] : [GOLD, DARK_GOLD];
      flat(geo, Array.from({ length: 2 * P }, (_, j) => at(m.rIn, j * h)), TOP, NERO);
      for (let k = 0; k < P; k++) {
        const t = 2 * k * h, T = at(tipOf(k), t), [left, right] = tones(k);
        flat(geo, [at(m.rIn, t - h), at(m.rIn, t), T], TOP, left);
        flat(geo, [at(m.rIn, t), at(m.rIn, t + h), T], TOP, right);
        // The field between this point and the next, fanned from the base corner they share.
        const t1 = t + 2 * h, B = at(m.rIn, t + h), list = [at(tipOf(k + 1), t1)];
        if (tipOf(k + 1) < m.ro - 1e-9) list.push(at(m.ro, t1));
        for (let s = 2 * SUB - 1; s >= 1; s--) list.push(at(m.ro, t + s * h / SUB));
        if (tipOf(k) < m.ro - 1e-9) list.push(at(m.ro, t));
        list.push(T);
        for (let i = 0; i + 1 < list.length; i++) flat(geo, [B, list[i], list[i + 1]], TOP, ORANGE);
      }
    }
    for (const [r0, r1, hex] of m.rings) for (let i = 0; i < N; i++) {
      const a = i * Math.PI * 2 / N, b = (i + 1) * Math.PI * 2 / N;
      flat(geo, [at(r0, a), at(r0, b), at(r1, b), at(r1, a)], TOP, hex);
    }
    surround(m,m.r,N,pts=>flat(geo,pts,TOP,WHITE));
    if (!lite) {
      const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      veins(geo, BL.math.mulberry32(m.seed), cx, cz, (bx1 - bx0) / 2 - 0.05, (bz1 - bz0) / 2 - 0.05, TOP + LIFT, 18, VEINS.field, (x, z) => Math.hypot(x - m.x, z - m.z) > m.r + 0.15, FINE);
    }
    skirt(geo, bx0, bz0, bx1, bz1, TOP, SKIRT, WHITE);
    return geo;
  };
  // Gold lines on the seams: the band's edges, every third seam, and a fillet round the field at the border, broken
  // wherever they would cross an inlay or a medallion's block.
  const LINE_ZONES = [[-LOCK_WELL.half,LOCK_WELL.far,LOCK_WELL.half,LOCK_WELL.near], ...RUNS.map(([a, b]) => [-RUNNER_HALF, a, RUNNER_HALF, b]), ...MEDALLIONS.map(m => m.block), ...INLAYS];
  // Between the lines lie squares SQUARE m a side, five down each bank from z -30 to 30, about x +-SQUARE.
  const SQUARE = 3 * CELL, seamX = Object.freeze([-22, -18, -6, 6, 18, 22]);
  const goldLines = () => {
    const parts = [], W = 0.04;
    const run = (along, at, from, to) => {
      const cuts = LINE_ZONES.filter(z => along === "z" ? z[0] < at && at < z[2] : z[1] < at && at < z[3]).map(z => along === "z" ? [z[1], z[3]] : [z[0], z[2]]).sort((p, q) => p[0] - q[0]);
      // The inlay can run along a stone panel boundary, but never through the clear
      // gallery, including where two panel zones end at exactly the same z.
      if(along==="x" && at>=LOCK_WELL.far && at<=OUTLET){
        const half=at<=LOCK_WELL.near?LOCK_WELL.half:CHANNEL_HALF;
        cuts.push([-half,half]);cuts.sort((p,q)=>p[0]-q[0]);
      }
      let a = from;
      for (const [c0, c1] of [...cuts, [to, to]]) {
        const b = Math.min(c0, to);
        if (b - a > 0.05) parts.push(along === "z" ? M.box({ w: W, h: 0.012, d: b - a, color: GOLD, offset: { x: at, y: TOP + 0.006, z: (a + b) / 2 } }) : M.box({ w: b - a, h: 0.012, d: W, color: GOLD, offset: { x: (a + b) / 2, y: TOP + 0.006, z: at } }));
        a = Math.max(a, c1);
      }
    };
    for (const x of seamX) run("z", x, -34, 34);
    for (const z of [-34, -30, -18, -6, 6, 18, 30, 34]) run("x", z, -22, 22);
    const g = M.merge(...parts); g.castShadow = false;
    return g;
  };
  // A compass rose on each black diamond down the middle of either bank, but for those a table covers (the squares'
  // middles, z 24 to -12) and the two the high-roller table's orange inlay cuts across (x 12, z -12 +-4). Its two-tone points and
  // the central Bitcoin mark sit above the marble veins but below the polish.
  const compass = (geo, x, z, y) => {
    const at = (a, r) => [x + Math.sin(a)*r, z + Math.cos(a)*r];
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, root = at(a, .52), tip = at(a, k % 2 ? 1.05 : 1.5);
      for (const side of [-1, 1]) {
        const corner = at(a + side * Math.PI / 8, .61);
        flat(geo, [root, tip, corner], y, side < 0 ? "#f2cb80" : "#ae6a37");
      }
    }
    coinMark(geo,x,z,y,.46,MARK.gem);
  };
  // The field's white corner diamonds, full set only: at every corner of a field tile, the quarter of a white
  // diamond of half-diagonal `reach` that lies on that tile, so a corner shared by four field tiles holds a whole diamond
  // and one on the field's edge a half or a quarter, cut by the seam. Flat on the tiles' tops over their veins and the
  // grooves between them, under the gold lines, with fine veins on each whole diamond. Canvas 2D's tiles carry
  // the same pattern in their own tops instead (`liteTile`).
  const corners = () => once("corners", () => {
    const geo = M.merge(), a = REACH, y = TOP + 0.007, rand = BL.math.mulberry32(97);
    const field = (col, row) => col >= 0 && col <= 12 && row >= 0 && row <= 18 && kindOf(col, row) === "field";
    for (let c = 0; c <= 13; c++) for (let r = 0; r <= 19; r++) {
      const cx = (c - 6) * CELL - CELL / 2, cz = (r - 9) * CELL - CELL / 2;
      const quads = [[-1, -1, c - 1, r - 1], [1, -1, c, r - 1], [1, 1, c, r], [-1, 1, c - 1, r]].filter(q => field(q[2], q[3]));
      if (quads.length === 4) {
        flat(geo, [[cx, cz - a], [cx + a, cz], [cx, cz + a], [cx - a, cz]], y, WHITE);
        veins(geo, rand, cx, cz, a, a, y + LIFT, 5, VEINS.field, (x, z) => Math.abs(x - cx) + Math.abs(z - cz) < a - 0.08, FINE);
      } else for (const [sx, sz] of quads) flat(geo, [[cx, cz], [cx + sx * a, cz], [cx, cz + sz * a]], y, WHITE);
    }
    for (const x of [-SQUARE, SQUARE]) for (let z = -28; z <= 28; z += CELL) {
      const table = z % SQUARE === 0 && z >= -SQUARE, inlay = x > 0 && Math.abs(z + SQUARE) <= CELL;
      if (!table && !inlay) compass(geo, x, z, y + 2*LIFT);
    }
    geo.castShadow = false;
    return geo;
  });
  // The gloss sheet covers polished bays in its node's xy plane
  // facing +z (the node lays it face up, so its y runs along the room's -z).
  const glossGeometry = () => once("gloss", () => {
    const {lift,bounds}=BL.pokerTreasuryLayout;
    // End the Vault exclusion at the polished marble. The terrace wraps around the sill.
    const edges = [-24.25 - WEST_EXTENSION, 24.25];
    const geo = { verts: [], faces: [], lines: [], castShadow: false, reflector: true, gloss: GLOSS, restGloss: true, trimReflectionInstances: true,
      filterFloorReflection:true, reflectionEdges:edges, polishRegion:[bounds.x0,bounds.x1,lift.z+lift.half,11] };
    const add = (pts, glossScale = 1) => {
      let area = 0;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
      // Up in the room is +z in the sheet: (x, z) becomes (x, -z), so a face up winds clockwise in (x, z).
      const ordered = area > 0 ? pts.slice().reverse() : pts;
      const ids = ordered.map(p => { geo.verts.push(p[0], -p[1], 0); return geo.verts.length / 3 - 1; });
      geo.faces.push({ i: ids, color: [0, 0, 0], emissive: 0, glossScale });
    };
    const G=BL.pokerGlazing;
    const xs = new Set([edges[0], G.westDoor.sillInner, lift.x-lift.carHalf,lift.x+lift.carHalf, edges[1], -6, 6, -CHANNEL_HALF, CHANNEL_HALF, -LOCK_WELL.half, LOCK_WELL.half]);
    const zs = new Set([-36.4, lift.z+lift.half, 36.4, -6, 6, -G.OPEN, G.OPEN, 26,34, LOCK_WELL.near]);
    const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
    const bare = (x, z) => (Math.abs(x) < 6 && (Math.abs(z) < 6 || (z>26 && z<34))) ||
      // Leave the north channel's glass and the lock's opening matte, the stone beside them polished. The
      // glass has its own grazing tint independent of the mirror pass.
      (z< -6 && Math.abs(x)<(z<LOCK_WELL.near?LOCK_WELL.half:CHANNEL_HALF)) ||
      (Math.abs(x-lift.x)<lift.carHalf && z<lift.z+lift.half) ||
      (x<G.westDoor.sillInner && Math.abs(z)<G.OPEN);
    for (let k = 0; k + 1 < Z.length; k++) {
      const z0 = Z[k], z1 = Z[k + 1], mz = (z0 + z1) / 2;
      for (let i = 0; i + 1 < X.length;) {
        if (bare((X[i] + X[i + 1]) / 2, mz)) { i++; continue; }
        let j = i + 1;
        while (j + 1 < X.length && !bare((X[j] + X[j + 1]) / 2, mz)) j++;
        add([[X[i], z0], [X[j], z0], [X[j], z1], [X[i], z1]]);
        i = j;
      }
    }
    surround(MEDALLIONS[0],BL.pokerFountain.RADIUS,64,add);
    surround(MEDALLIONS[1],MEDALLIONS[1].ro,lakeSectors(false),add);
    // Work in room coordinates while cutting the reflector, then lay it back in XY.
    for(let i=0;i<geo.verts.length;i+=3){geo.verts[i+2]=-geo.verts[i+1];geo.verts[i+1]=0;}
    inset(geo,spans);
    // The panes share the marble's capture and reflection plane. Their weaker
    // reflection lets the colours of the ice and amber show through from above.
    for(const f of geo.faces)if(geo.verts[f.i[0]*3+1]<0)f.glossScale=PANE_GLOSS;
    for(let i=0;i<geo.verts.length;i+=3){geo.verts[i+1]=-geo.verts[i+2];geo.verts[i+2]=0;}
    const lake=MEDALLIONS[1], n=lakeSectors(false);
    const rim=i=>[lake.x+lake.ro*Math.sin(i*2*Math.PI/n),lake.z+lake.ro*Math.cos(i*2*Math.PI/n)];
    for(let i=0;i<n;i++)add([[lake.x,lake.z],rim(i),rim(i+1)],PANE_GLOSS*.72);
    return geo;
  });
  // Every geometry for one set (lite: Canvas 2D's, with fewer veins in one colour, coarser medallions, no corner decals
  // or rosettes, and the field's pattern cut into one plain tile). `band` is the white tiles beside the runner.
  // As a construction step: a checkpoint before each tile and piece, built in the same order either way.
  const partsSteps = function* (lite, slice = null) {
    const key = lite ? "lite" : "full";
    if (cache.has(key)) return cache.get(key);
    const wl = lite ? BOLD : FINE, nb = lite ? 1 : 4, tf = lite ? VEINS.field.slice(0, 1) : VEINS.field, tb = lite ? VEINS.border.slice(0, 1) : VEINS.border;
    const at = function* (make) { if (slice) yield* BL.buildTasks.pause(slice); return make(); };
    const each = function* (list, make) { const out = []; for (const v of list) out.push(yield* at(() => make(v))); return out; };
    const p = {
      // The checker's own tiles. `field` is the plain white paving of the blackjack wing and the terrace.
      dark: lite ? [liteTile(3.98, 3.98, NERO, WHITE)] : yield* each([0, 1, 2, 3, 4, 5], i => tile(3.98, 3.98, 71 + i, NERO, tb, nb)),
      field: lite ? [liteTile(3.98, 3.98, WHITE, NERO)] : yield* each([0, 1, 2, 3, 4, 5], i => tile(3.98, 3.98, 11 + i, WHITE, tf, 8, FINE)),
      border: yield* each([0, 1], i => tile(3.98, 3.98, 21 + i, NERO, tb, nb)),
      band: yield* each([0, 1, 2], i => tile(6 - RUNNER_HALF - 0.02, 3.98, 51 + i, WHITE, tf, lite ? 1 : 4, wl)),
      aisleInner: tile(AISLE.x0 - 18 - 0.02, 3.98, 61, WHITE, tf, lite ? 1 : 2, wl),
      aisleOuter: yield* each([0, 1], i => tile(22 - AISLE.x1 - 0.02, 3.98, 62 + i, WHITE, tf, lite ? 1 : 3, wl)),
      runner: yield* at(() => inset(runner(RUNS[0][0], RUNS[0][1], lite), spans, lite)), rosette: lite ? null : yield* at(rosette),
      aisle: yield* at(() => inlay(AISLE.x1 - AISLE.x0, AISLE.z1 - AISLE.z0, AISLE_FRAME, lite, 903)),
      medallions: yield* each(MEDALLIONS, m => inset(medallion(m, lite), spans, lite && !m.bedY)), lines: yield* at(goldLines), corners: lite ? null : yield* at(corners)
    };
    p.lines.tintedMetal = .58;
    cache.set(key, p);
    return p;
  };
  const parts = lite => { const it = partsSteps(lite); let n; do n = it.next(); while (!n.done); return n.value; };
  // The tile geometries placed on the open field and the border, for the room's record.
  const tilesSteps = function* (lite = false, slice = null) { const p = yield* partsSteps(lite, slice); return { dark: p.dark, field: p.field, border: p.border }; };
  const tiles = (lite = false) => { const p = parts(lite); return { dark: p.dark, field: p.field, border: p.border }; };
  const build = (lite = false) => {
    const p = parts(lite), root = S.createNode(), medallions = [];
    const put = (geo, x, y, z, yaw = 0) => { const n = S.createNode({ geometry: geo, position: { x, y, z } }); n.rotation.y = yaw; S.addChild(root, n); return n; };
    // Cut the last marble course at the vault face. Full squares protrude through the glass into the ice.
    const { x0, x1, z1: vaultZ } = BL.pokerTreasuryLayout.bounds;
    const vaultTile = (x, end, seed) => {
      // At the two corners the course also ends under the side sills.
      const left = Math.max(x0, x - CELL / 2), right = Math.min(x1, x + CELL / 2);
      put(tile(right - left - .02, end - vaultZ - .02, seed, NERO, VEINS.border, lite ? 1 : 2),
        (left + right) / 2, TILE_Y, (vaultZ + end) / 2, seed & 1 ? Math.PI : 0);
    };
    for (let row = 0; row < 19; row++) for (let col = 0; col < 13; col++) {
      const x = (col - 6) * CELL, z = (row - 9) * CELL, kind = kindOf(col, row), turn = ((row * 5 + col * 3) & 3) * Math.PI / 2;
      if (kind === "field") put(p.dark[(row * 7 + col * 3) % p.dark.length], x, TILE_Y, z, turn);
      else if (row === 0) { if (col !== 6) vaultTile(x, z + CELL / 2, 21 + (col & 1)); }
      else if (kind === "border") put(p.border[(row + col) & 1], x, TILE_Y, z, turn);
      else if (kind === "band" && col !== 6 && runnerRow(row)) put(p.band[(row + col) % 3], Math.sign(x) * (RUNNER_HALF + (6 - RUNNER_HALF) / 2), TILE_Y, z, (row & 1) * Math.PI);
      else if (kind === "aisle") {
        const s = Math.sign(x);
        put(p.aisleInner, s * (18 + AISLE.x0) / 2, TILE_Y, z, (row & 1) * Math.PI);
        put(p.aisleOuter[row & 1], s * (22 + AISLE.x1) / 2, TILE_Y, z, (row >> 1 & 1) * Math.PI);
      }
    }
    for (let col = 1; col <= WEST_EXTENSION / CELL; col++) for (let row = 0; row < 19; row++) {
      const border = row === 0 || row === 18 || col === WEST_EXTENSION / CELL;
      const tiles = border ? p.border : p.field;
      if (row === 0) vaultTile(-24 - col * CELL, -8.5 * CELL, 21 + (col & 1));
      else put(tiles[(col + row) % tiles.length], -24 - col * CELL, TILE_Y, (row - 9) * CELL, ((row + col) & 3) * Math.PI / 2);
    }
    put(p.runner, 0, 0, 0); put(p.runner, 0, 0, 0, Math.PI);
    // The lit pairs on both central runs belong to pokerBlockLight.evening.
    const aisleZ = (AISLE.z0 + AISLE.z1) / 2;
    for (const s of [-1, 1]) {
      put(p.aisle, s * AISLE_X, 0, aisleZ, s < 0 ? Math.PI : 0);
      if (!p.rosette) continue;
      for (const [x, z] of inlayTiles(AISLE.x1 - AISLE.x0, AISLE.z1 - AISLE.z0, AISLE_FRAME)) put(p.rosette, s * AISLE_X + x, 0, aisleZ + z);
    }
    for (const g of p.medallions) medallions.push(put(g, 0, 0, 0));
    if (p.corners) put(p.corners, 0, 0, 0);
    put(p.lines, 0, 0, 0);
    const gloss = lite ? null : S.createNode({ geometry: glossGeometry(), position: { x: 0, y: Y, z: 0 }, rotation: { x: -Math.PI / 2, y: 0, z: 0 }, sightHidden: true });
    const dispose = () => { while (root.children.length) S.removeChild(root, root.children[root.children.length - 1]); };
    return { root, gloss, medallions, dispose };
  };
  BL.pokerFloor = Object.freeze({ gallery, lakeSectors, poolBed, bridgeSlab, bridgeBed, chapelFlag, LOCK_WELL, WEST_EXTENSION, GLOSS, Y, TOP, CLOTH, SQUARE, seamX, RUNNER_HALF, MEDALLIONS, ARRIVAL_DIAMOND, INLAYS, STRIP, ORANGE, TILE, MARK, REACH, COIN_X, entrancePair, coinMark, build, tiles, tilesSteps, mark, rosette });
})();
