// One triangulated height field for walking, roads, camera clearance and the survey map.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const { clamp, hexToRgb } = BL.math;
  const { bounds, bridges, paths, fairways, sites } = BL.btcuLayout;
  const { minX, minZ, maxX, maxZ } = bounds;
  const STEP = 6, COLS = (maxX - minX) / STEP, ROWS = (maxZ - minZ) / STEP;
  const TILE = 20, STRIDE = COLS + 1, WATER = 2, DECK = 6;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // In creek coordinates the two crossings run square to the channel. Both have
  // level approaches, including the corners of the last grid cells at the abutments.
  const bank = (x, z) => {
    const s = (x - z - 60) * Math.SQRT1_2;
    const bend = smooth(24, 97, Math.min(Math.abs(s), Math.abs(s - 290 * Math.SQRT2)));
    return (x + z - 660) * Math.SQRT1_2 - bend * (22 * Math.sin(s / 64) + 8 * Math.sin(s / 29));
  };
  const stadium = (x, z) => Math.hypot((x - 540) / 132, (z + 370) / 92);
  const elevation = (x, z) => {
    const d = Math.abs(bank(x, z));
    const west = smooth(245, 415, -x);
    const hills = Math.sin(x / 58 + z / 112) * 5 + Math.sin(z / 37) * 3 + Math.cos(x / 94 - z / 71) * 4;
    const ridge = smooth(240, 550, -z) * (48 + 15 * Math.cos(x / 105) + hills);
    let y = 14 + west * (hills + 3) + ridge;
    y += smooth(315, 560, z) * (4 + hills * 0.48) * (1 - west);
    const bowl = stadium(x, z);
    y += (11 + 14 * smooth(0.56, 1, bowl) - y) * (1 - smooth(1, 1.54, bowl));
    // Terrace the high street on the far bank.
    if (x + z > 660) y = 10 + smooth(490, 590, z) * (5 + 0.4 * hills);
    // The courts and gym share a level upper terrace above the cycle bridge.
    const terrace = smooth(580, 610, x) * (1 - smooth(710, 760, x)) * smooth(110, 138, -z);
    return -1 + 7 * smooth(9, 29, d) + (y - DECK) * smooth(55, 151 - 76 * terrace, d);
  };
  const onBridge = (x, z, margin = 0) => {
    for (let i = 0; i < bridges.length; i++) {
      const dx = x - bridges[i][0], dz = z - bridges[i][1];
      if (Math.abs(dx - dz) <= (6.5 - margin) * Math.SQRT2 && Math.abs(dx + dz) <= 43 * Math.SQRT2) return true;
    }
    return false;
  };
  const grass = ["#84aa55", "#88ae59", "#8cb35a", "#91b65d"].map(hexToRgb);
  const woodland = ["#557f4b", "#60894e", "#719653"].map(hexToRgb);
  const fair = ["#a6c764", "#afcd6d"].map(hexToRgb);
  const sand = hexToRgb("#e6cc95"), green = hexToRgb("#b7da7e"), gravel = hexToRgb("#b9a47d");
  const water = hexToRgb("#429eae"), rock = hexToRgb("#826655");
  const corridor = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
  };
  const golf = (x, z) => {
    if (x > -300 || z > 275) return null;
    for (const [tx, tz, bx, bz, gx, gz] of fairways) {
      if ((x - gx) ** 2 + (z - gz) ** 2 < 21 ** 2) return green;
      if ((x - gx - 20) ** 2 + (z - gz - 8) ** 2 < 10 ** 2) return sand;
      if (Math.min(corridor(x, z, tx, tz, bx, bz), corridor(x, z, bx, bz, gx, gz)) < 18 ** 2)
        return fair[Math.floor((x - z) / 12) & 1];
    }
    return null;
  };
  const tint = (x, z, y) => {
    if (y < 4.8) return gravel;
    if (y > 32) return woodland[Math.floor(x / 23 + Math.cos(z / 19) * 2 + 100) % 3];
    if (stadium(x, z) < 0.6) return fair[Math.floor(x / 12) & 1];
    for (const [name, cx, cz, w, d, h] of sites) {
      if (!h && Math.abs(x - cx) < w / 2 && Math.abs(z - cz) < d / 2) return grass[3];
    }
    const band = Math.floor(1.95 + 0.9 * Math.sin(x / 48 + z / 35) + 0.85 * Math.cos(z / 33));
    return golf(x, z) || grass[band];
  };
  // Clip the road strip to each ground triangle. Sampling only its corners would
  // send the paving through hills and leave a gap under it on the downhill side.
  const clip = (polygon, nx, nz, offset) => {
    const result = [];
    let a = polygon[polygon.length - 1];
    for (const b of polygon) {
      const da = a.x * nx + a.z * nz - offset, db = b.x * nx + b.z * nz - offset;
      if (da * db < 0) {
        const t = da / (da - db);
        result.push({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
      }
      if (db >= 0) result.push(b);
      a = b;
    }
    return result;
  };
  const paving = [4, 5, 6, 7, 8, 10].map(width => [width, hexToRgb(width === 8 ? "#b87553" : width === 4 ? "#c6a77b" : "#edd5a7")]);
  const stones = new Map(paving);
  const pave = (mesh, road, polygon, heightAt) => {
    const { x, z, length, ux, uz, width } = road;
    const start = x * ux + z * uz, side = -x * uz + z * ux, half = width / 2;
    polygon = clip(polygon, ux, uz, start - half);
    polygon = clip(polygon, -ux, -uz, -start - length - half);
    polygon = clip(polygon, -uz, ux, side - half);
    polygon = clip(polygon, uz, -ux, -side - half);
    if (polygon.length < 3) return;
    const vertices = polygon.map(p => M.pushVert(mesh, p.x, heightAt(p.x, p.z) + 0.045 + width * 0.002, p.z));
    M.face(mesh, vertices, stones.get(width));
  };
  function* buildSteps() {
    const slice = { until: performance.now() + BL.buildTasks.SLICE_MS, budget: BL.buildTasks.SLICE_MS, work: 0 };
    const root = S.createNode(), heights = new Float32Array(STRIDE * (ROWS + 1));
    for (let j = 0; j <= ROWS; j++) {
      for (let i = 0; i <= COLS; i++) heights[j * STRIDE + i] = elevation(minX + i * STEP, minZ + j * STEP);
      yield* BL.buildTasks.pause(slice);
    }
    const heightAt = (x, z) => {
      const u = clamp((x - minX) / STEP, 0, COLS), v = clamp((z - minZ) / STEP, 0, ROWS);
      const i = Math.min(COLS - 1, Math.floor(u)), j = Math.min(ROWS - 1, Math.floor(v));
      const a = i + j * STRIDE, b = a + STRIDE, dx = u - i, dz = v - j;
      return dx + dz <= 1
        ? heights[a] * (1 - dx - dz) + heights[a + 1] * dx + heights[b] * dz
        : heights[b + 1] * (dx + dz - 1) + heights[a + 1] * (1 - dz) + heights[b] * (1 - dx);
    };
    const groundAt = (x, z) => onBridge(x, z) ? DECK : heightAt(x, z);
    const tiles = [];
    for (let row = 0; row < ROWS; row += TILE) for (let col = 0; col < COLS; col += TILE) {
      const mesh = M.geometry(), roads = M.geometry();
      const left = minX + col * STEP, top = minZ + row * STEP;
      const size = TILE * STEP, cx = left + size / 2, cz = top + size / 2;
      const nearby = paths.filter(p => {
        const t = clamp((cx - p.x) * p.ux + (cz - p.z) * p.uz, 0, p.length);
        return Math.hypot(cx - p.x - t * p.ux, cz - p.z - t * p.uz) <= size * Math.SQRT1_2 + p.width;
      });
      for (let j = 0; j <= TILE; j++) for (let i = 0; i <= TILE; i++) {
        const x = left + STEP * i, z = top + STEP * j;
        const y = heights[(row + j) * STRIDE + col + i];
        const a = M.pushVert(mesh, x, y, z);
        if (!i || !j) continue;
        const color = tint(x - STEP / 2, z - STEP / 2, y);
        M.face(mesh, [a - TILE - 2, a - 1, a - TILE - 1], color);
        M.face(mesh, [a - 1, a, a - TILE - 1], color);
        if (Math.abs(bank(x, z)) < 36) {
          const v = M.pushVert(roads, x - STEP, WATER, z - STEP);
          M.pushVert(roads, x - STEP, WATER, z);
          M.pushVert(roads, x, WATER, z);
          M.pushVert(roads, x, WATER, z - STEP);
          M.face(roads, [v, v + 1, v + 2, v + 3], water, { emissive: 0.14 });
        }
        for (const p of nearby) {
          const dx = x - STEP / 2 - p.x, dz = z - STEP / 2 - p.z;
          if (Math.abs(dx * p.uz - dz * p.ux) > STEP + p.width / 2) continue;
          const along = dx * p.ux + dz * p.uz;
          if (along < -STEP - p.width || along > p.length + STEP + p.width) continue;
          const sw = { x: x - STEP, z }, ne = { x, z: z - STEP };
          pave(roads, p, [{ x: x - STEP, z: z - STEP }, sw, ne], heightAt);
          pave(roads, p, [sw, { x, z }, ne], heightAt);
        }
      }
      // A cliff skirt at the rim keeps the height field closed from a distant viewpoint.
      const skirt = (a, b) => {
        const c = M.pushVert(mesh, mesh.verts[3 * a], -72, mesh.verts[3 * a + 2]);
        const d = M.pushVert(mesh, mesh.verts[3 * b], -72, mesh.verts[3 * b + 2]);
        M.face(mesh, [a, b, d, c], rock);
      };
      for (let k = 0; k < TILE; k++) {
        const stride = TILE + 1, last = TILE * stride;
        if (!row) skirt(k, k + 1);
        if (!col) skirt((k + 1) * stride, k * stride);
        if (row + TILE === ROWS) skirt(last + k + 1, last + k);
        if (col + TILE === COLS) skirt(k * stride + TILE, (k + 1) * stride + TILE);
      }
      const tile = S.createNode({ geometry: mesh, sightHidden: true });
      if (roads.faces.length) {
        roads.castShadow = false;
        S.addChild(tile, S.createNode({ geometry: roads, sightHidden: true }));
      }
      S.addChild(root, tile);
      tiles.push({ tile, cx, cz });
      yield* BL.buildTasks.pause(slice);
    }
    const tileAt = (x, z) => tiles[Math.floor((z - minZ) / (TILE * STEP)) * (COLS / TILE) + Math.floor((x - minX) / (TILE * STEP))].tile;
    return { root, groundAt, heightAt, tiles, tileAt, slice };
  }
  BL.btcuTerrain = { buildSteps, bank, onBridge, stadium, golf, WATER, DECK };
})();
