// The island's saved form: the same snapshot with its repetitive parts (the voxel grid's runs, the mesh's vertices and
// faces, the cut window pieces) as columns of small indices into a table of distinct values. Nothing is rounded:
// `unpack` gives back every number bit for bit, every face key in its order, and the arrays pieces share, shared. As
// plain objects the island took several times the room and private windows refused to store it. The Worker packs
// (terrain-worker.js), the page unpacks as it restores (terrain-snapshot.js, whose `validate` still judges the result).
(() => {
  "use strict";
  const BL = window.BL;
  const FACE_POINTS = 72, NEGATIVE_ZERO = {};
  const fit = (max, count) => new (max < 256 ? Uint8Array : max < 65536 ? Uint16Array : Uint32Array)(count);
  // Distinct values in the order they come up, and which one each entry is. A Map takes -0 for 0, so -0 has its own key.
  const column = (count, read) => {
    const ids = new Map(), values = [], index = new Uint32Array(count);
    let before, beforeId = -1;
    for (let n = 0; n < count; n++) {
      const value = read(n);
      if (beforeId >= 0 && Object.is(value, before)) { index[n] = beforeId; continue; }
      const key = Object.is(value, -0) ? NEGATIVE_ZERO : value;
      let id = ids.get(key);
      if (id === undefined) { id = values.length; ids.set(key, id); values.push(value); }
      index[n] = id; before = value; beforeId = id;
    }
    const small = fit(values.length, count);
    small.set(index);
    return { values, index: small };
  };
  const doubles = (source) => {
    const { values, index } = column(source.length, n => source[n]);
    return { values: Float64Array.from(values), index };
  };
  const runs = (data) => {
    const values = [], lengths = [];
    for (let n = 0; n < data.length;) {
      let end = n + 1;
      while (end < data.length && data[end] === data[n]) end++;
      values.push(data[n]); lengths.push(end - n);
      n = end;
    }
    return { size: data.length, values: Uint8Array.from(values), lengths: Uint32Array.from(lengths) };
  };
  // Objects of a few known shapes: each one's shape, then a column for every key over the objects that have it.
  const table = (list, skip) => {
    const shapes = [], shapeIds = new Map(), keys = new Map(); let lists = null;
    let last = null, lastId = 0;
    const same = (row) => { let k = 0; for (const key in row) { if (key === skip) continue; if (last[k++] !== key) return false; } return k === last.length; };
    const shape = column(list.length, n => {
      const row = list[n];
      if (last && same(row)) { for (let k = 0; k < last.length; k++) lists[k].push(row[last[k]]); return lastId; }
      const own = Object.keys(list[n]).filter(key => key !== skip), id = own.join();
      if (!shapeIds.has(id)) { shapeIds.set(id, shapes.length); shapes.push(own); }
      for (const key of own) { if (!keys.has(key)) keys.set(key, []); keys.get(key).push(list[n][key]); }
      last = own; lists = own.map(key => keys.get(key));
      return lastId = shapeIds.get(id);
    });
    // `column` numbers shapes in the order they come up, as `shapes` lists them.
    return { shapes, shape: shape.index, columns: [...keys].map(([key, values]) => [key, column(values.length, n => values[n])]) };
  };
  const rows = ({ shapes, shape, columns }, make) => {
    const cursors = new Map(columns.map(([key, { values, index }]) => [key, { key, values, index, at: 0 }]));
    const plans = shapes.map(keys => keys.map(key => cursors.get(key)));
    const out = new Array(shape.length);
    for (let n = 0; n < shape.length; n++) {
      const row = make(n), plan = plans[shape[n]];
      for (let k = 0; k < plan.length; k++) { const c = plan[k]; row[c.key] = c.values[c.index[c.at++]]; }
      out[n] = row;
    }
    return out;
  };
  const pack = (snapshot) => {
    const { gridData, geometry, windowColumns, ...rest } = snapshot, { verts, faces, ...mesh } = geometry;
    let count = 0;
    for (const face of faces) count += face.i.length;
    const corners = fit(verts.length / 3, count), sizes = new Uint8Array(faces.length);
    for (let n = 0, at = 0; n < faces.length; n++) {
      const { i } = faces[n];
      if (i.length > FACE_POINTS) throw new Error("Unpackable terrain face");
      sizes[n] = i.length;
      for (let k = 0; k < i.length; k++) corners[at++] = i[k];
    }
    // A column is a hole, or holds its pieces; every piece's vertices view one pool.
    const pieces = [], perColumn = new Uint16Array(windowColumns.length);
    for (let n = 0; n < windowColumns.length; n++) if (windowColumns[n]) {
      perColumn[n] = windowColumns[n].length + 1;
      for (const piece of windowColumns[n]) pieces.push(piece);
    }
    const pool = pieces.length ? new Float64Array(pieces[0].vertices.buffer) : new Float64Array(0);
    const starts = new Uint32Array(pieces.length), lengths = new Uint32Array(pieces.length);
    for (let n = 0; n < pieces.length; n++) {
      const { vertices } = pieces[n];
      if (vertices.buffer !== pool.buffer) throw new Error("Unpackable terrain window");
      starts[n] = vertices.byteOffset / 8; lengths[n] = vertices.length;
    }
    return { packed: 1, options: rest.options, rest, mesh, grid: runs(gridData), verts: doubles(verts), corners, sizes, faces: table(faces, "i"),
      windows: { perColumn, pool: doubles(pool), starts, lengths, pieces: table(pieces, "vertices") } };
  };
  const expand = ({ values, index }) => {
    const out = new Float64Array(index.length);
    for (let n = 0; n < out.length; n++) out[n] = values[index[n]];
    return out;
  };
  const unpack = (saved) => {
    const { SX, SY, SZ } = BL.terrain.SNAPSHOT, { rest, mesh, grid, corners, sizes, windows } = saved;
    if (grid.size !== SX * SY * SZ) throw new Error("Invalid terrain gridData");
    const gridData = new Uint8Array(grid.size);
    for (let n = 0, at = 0; n < grid.values.length; n++) gridData.fill(grid.values[n], at, at += grid.lengths[n]);
    let corner = 0;
    const faces = rows(saved.faces, n => {
      // Exact-size lists: pushing leaves each of the island's 430,000 faces room for 17 corners.
      const at = corner, size = sizes[n];
      corner += size;
      return { i: size === 4 ? [corners[at], corners[at + 1], corners[at + 2], corners[at + 3]] : Array.from(corners.subarray(at, corner)) };
    });
    const pool = expand(windows.pool);
    const pieces = rows(windows.pieces, n => ({ vertices: pool.subarray(windows.starts[n], windows.starts[n] + windows.lengths[n]) }));
    const windowColumns = new Array(windows.perColumn.length);
    for (let n = 0, at = 0; n < windowColumns.length; n++) if (windows.perColumn[n]) windowColumns[n] = pieces.slice(at, at += windows.perColumn[n] - 1);
    return { ...rest, gridData, windowColumns, geometry: { ...mesh, verts: expand(saved.verts), faces } };
  };
  BL.terrainPack = { pack, unpack };
})();
