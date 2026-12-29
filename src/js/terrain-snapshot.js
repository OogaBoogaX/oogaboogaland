// Rehydrates an explicit terrain data snapshot; no serialized functions, evaluation or source strings.
(() => {
  "use strict";
  const BL = window.BL;
  // `stored` is the record the state was unpacked from: the same values, each once, so the graph check walks a few
  // thousand objects there instead of every face the unpacking just made.
  const validate = (state, stored = state) => {
    const c = state?.constants, grid = BL.terrain.SNAPSHOT;
    if (state?.version !== grid.version || c?.SX !== grid.SX || c.SY !== grid.SY || c.SZ !== grid.SZ
      || c.UNIT !== grid.UNIT || c.SURFACE !== grid.SURFACE) throw new Error("Unknown terrain snapshot");
    const columns = c.SX * c.SZ, cells = columns * c.SY;
    // Keep the original per-area limits on the mesh and its object graph.
    // Derive them only from the running builder, never the stored record.
    const area = grid.SX * grid.SZ / (248 * 248);
    const arrays = { gridData: [Uint8Array, cells], cavities: [Uint16Array, columns], lowerCavities: [Uint16Array, columns],
      hqFloors: [Uint16Array, columns], b1Floors: [Uint16Array, columns],
      basementCavities: [Uint16Array, columns], basementCells: [Uint8Array, columns], basementCollision: [Uint32Array, columns],
      basementHeights: [Float32Array, (c.SX + 1) * (c.SZ + 1)], rampCells: [Uint8Array, columns],
      rampHeights: [Float32Array, (c.SX + 1) * (c.SZ + 1)], rampCollision: [Uint32Array, columns], frontageCells: [Uint8Array, columns],
      height: [Float32Array, columns], surface: [Float32Array, columns], land: [Uint8Array, columns], meadow: [Uint8Array, columns],
      birdseyeWindowMask: [Uint8Array, columns], birdseyeWindowTops: [Float32Array, columns * 4],
      birdseyeWindowCeilings: [Float32Array, 4], sightColumnWork: [Uint8Array, columns] };
    for (const [name, [Type, count]] of Object.entries(arrays)) if (!(state[name] instanceof Type) || state[name].length !== count) throw new Error(`Invalid terrain ${name}`);
    if (!(state.geometry?.verts instanceof Float64Array)
      || state.geometry.verts.length % 3 || !Array.isArray(state.geometry.faces) || state.geometry.faces.length > 200000 * area) throw new Error("Invalid terrain geometry");
    const vertices = state.geometry.verts.length / 3;
    for (const face of state.geometry.faces) if (!Array.isArray(face.i) || face.i.length < 3 || face.i.length > 72
      || !face.i.every(i => Number.isInteger(i) && i >= 0 && i < vertices)) throw new Error("Invalid terrain face");
    if (!(state.windowSightPlanes instanceof Float64Array) || state.windowSightPlanes.length % 4
      || !(state.windowSightRefs instanceof Uint32Array) || !(state.rampSight instanceof Float64Array) || state.rampSight.length % 17
      || !Array.isArray(state.rockCaves?.regions) || !Array.isArray(state.headquartersRamps) || !Array.isArray(state.headquartersRooms)
      || !Array.isArray(state.headquartersWindows) || !Array.isArray(state.mouths) || !Array.isArray(state.masterList)
      || !Array.isArray(state.basement?.ramps) || !Array.isArray(state.basement?.rooms) || !state.basement.hole) throw new Error("Invalid terrain query data");
    const w = state.windowPieces, pieces = w?.minY?.length, points = w?.points?.length;
    const codes = (of, table) => ArrayBuffer.isView(of) && of.length === pieces && of.every(id => id < table?.length);
    if (!ArrayBuffer.isView(w?.first) || w.first.length !== columns + 1 || w.first[0] || w.first[columns] !== pieces || !w.first.every((at, n) => !n || at >= w.first[n - 1])
      || !(w.minY instanceof Float32Array) || !(w.cave instanceof Uint8Array) || w.cave.length !== pieces || !(w.coordinates instanceof Float64Array)
      || !(w.starts instanceof Uint32Array) || w.starts.length !== pieces + 1 || w.starts[0] || w.starts[pieces] !== points
      || !(w.sightOffset instanceof Uint32Array) || w.sightOffset.length !== pieces || !(w.sightCount instanceof Uint8Array) || w.sightCount.length !== pieces
      || !w.points.every(id => id < w.coordinates.length) || !codes(w.layoutOf, w.layouts) || !codes(w.cutOf, w.cuts) || !codes(w.colorOf, w.colors)
      || !w.layouts.every(({ i }) => i instanceof Uint16Array && i.length % 3 === 0)) throw new Error("Invalid terrain window");
    const corners = w.layouts.map(({ i }) => i.reduce((top, k) => Math.max(top, k + 1), 0) * 3);
    for (let n = 0; n < pieces; n++) {
      const length = w.starts[n + 1] - w.starts[n];
      if (!(length >= corners[w.layoutOf[n]]) || length % 3) throw new Error("Invalid terrain window");
    }
    for (const region of state.rockCaves.regions) if (!(region.data instanceof Uint8Array) || ![region.x, region.y, region.z, region.sx, region.sy, region.sz].every(Number.isInteger)
      || region.x < 0 || region.y < 0 || region.z < 0 || region.x + region.sx > c.SX || region.y + region.sy > c.SY || region.z + region.sz > c.SZ
      || region.data.length !== region.sx * region.sy * region.sz) throw new Error("Invalid terrain cave ownership");
    const paths = state.cutawayPaths;
    if (!(paths?.keys instanceof Uint32Array) || paths.keys.length !== columns || !(paths.bottoms instanceof Float32Array) || paths.bottoms.length !== columns
      || !(paths.lengths instanceof Float32Array) || paths.lengths.length !== 4 || !(paths.initial instanceof Uint8Array) || paths.initial.length !== 4
      || !(paths.bottomByStation instanceof Float32Array) || paths.bottomByStation.length !== 1024) throw new Error("Invalid terrain cutaway paths");
    // Native structured clone is the codec. Reject executable/accessor-bearing graphs and cap malformed records.
    const pending = [stored], seen = new Set(), buffers = new Set(); let bytes = 0;
    while (pending.length) {
      const value = pending.pop();
      if (typeof value === "function" || typeof value === "symbol") throw new Error("Executable terrain snapshot");
      if (!value || typeof value !== "object" || seen.has(value)) continue;
      seen.add(value); if (seen.size > 1000000 * area) throw new Error("Oversized terrain snapshot");
      if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
        const buffer = value instanceof ArrayBuffer ? value : value.buffer;
        if (!buffers.has(buffer)) { buffers.add(buffer); bytes += buffer.byteLength; } continue;
      }
      if (Array.isArray(value)) {
        if (value.length > 2000000) throw new Error("Oversized terrain array");
        for (let i = 0; i < value.length; i++) {
          const item = value[i];
          if (typeof item === "function" || typeof item === "symbol") throw new Error("Executable terrain snapshot");
          if (item && typeof item === "object") pending.push(item);
        }
        continue;
      }
      for (const key of Object.keys(value)) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || descriptor.get || descriptor.set) throw new Error("Terrain accessor");
        const v = descriptor.value;
        if (typeof v === "function" || typeof v === "symbol") throw new Error("Executable terrain snapshot");
        if (v && typeof v === "object") pending.push(v);
      }
    }
    if (bytes > 64 * 1024 * 1024) throw new Error("Oversized terrain buffers");
    return bytes;
  };
  const create = saved => {
    const state = saved?.packed ? BL.terrainPack.unpack(saved) : saved;
    validate(state, saved);
    const { PATH_TILE } = state.constants;
    // Structured clone returns every plain array with generic elements, so a double in one is a boxed number. The road
    // tile is the one such array the renderer reads as it reads every model's vertices; seeing it there, V8 moved each
    // model's double `verts` to generic elements, which kept about 15 MiB of boxed numbers on the hub. Rebuilt by push,
    // it is a double array again.
    const verts = []; for (let i = 0; i < PATH_TILE.verts.length; i++) verts.push(PATH_TILE.verts[i]);
    PATH_TILE.verts = verts;
    return BL.terrain.finishIsland(state);
  };
  BL.terrainSnapshot = { create, validate };
})();
