// Immutable CPU meshes, on by default; ?compactGeometry=0 keeps every mesh in its classic form. The compact copy
// remains available for context restoration and Canvas 2D; this does not change either renderer's GPU upload format.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const enabled = new URLSearchParams(window.location.search).get("compactGeometry") !== "0";
  const CORE = new Set(["i", "color"]);
  const own = Object.prototype.hasOwnProperty, INDEX = /^(0|[1-9][0-9]*)$/;
  const indexOf = (key) => typeof key === "string" && INDEX.test(key) ? Number(key) : -1;
  const storageOf = (geometry) => {
    const data = geometry.compactGeometry;
    // Some builders spread a template then replace its faces or vertices. A borrowed marker is not that mesh.
    return data && geometry.verts === data.positions && geometry.faces === data.faces ? data : null;
  };
  // Colours that are not three whole bytes, kept exactly in one list for the mesh: an entry is its length, then its
  // numbers, and faces in a row of one colour share theirs. `at` holds where each face's entry starts, 0 for a face
  // whose bytes say it all; it is null in a mesh without any. (An array of its own for each cost far more than it held.)
  const NO_EXTRAS = Object.freeze({ size: 0, at: null, values: new Float64Array(0) });
  const extrasWriter = () => {
    let at = null, values = null, used = 1, last = 0, size = 0;
    const grown = (data, length) => {
      if (length <= data.length) return data;
      const next = new data.constructor(Math.max(length, data.length * 2));
      next.set(data);
      return next;
    };
    const same = (data, start, length) => {
      if (!last || values[last] !== length) return false;
      for (let k = 0; k < length; k++) if (!Object.is(values[last + 1 + k], data[start + k])) return false;
      return true;
    };
    return {
      set(index, data, start = 0, length = data.length) {
        at = grown(at || new Uint32Array(1024), index + 1);
        if (!same(data, start, length)) {
          values = grown(values || new Float64Array(1024), used + 1 + length);
          last = used; values[used++] = length;
          for (let k = 0; k < length; k++) values[used++] = data[start + k];
        }
        at[index] = last; size++;
      },
      done(count) {
        if (!size) return NO_EXTRAS;
        const starts = new (indexType(used))(count);
        starts.set(at.subarray(0, count));
        return { size, at: starts, values: values.slice(0, used) };
      }
    };
  };
  const extraAt = (data, index) => { const { at } = data.colorExtras; return at ? at[index] : 0; };
  // Numeric getters share one high-water prototype. A cursor moves two windows into the typed storage;
  // it never creates an index/color subarray, resizes an array or copies a face's graph on a read.
  let windowSlots = 0;
  class ArrayWindow {
    constructor() { this.data = null; this.start = this.length = 0; }
    every(fn) { for (let i = 0; i < this.length; i++) if (!fn(this.data[this.start + i], i, this)) return false; return true; }
    *[Symbol.iterator]() { for (let i = 0; i < this.length; i++) yield this.data[this.start + i]; }
  }
  const reserveWindows = (count) => {
    while (windowSlots < count) {
      const index = windowSlots++;
      Object.defineProperty(ArrayWindow.prototype, index, { get() { return index < this.length ? this.data[this.start + index] : undefined; } });
    }
  };
  const readFace = (geometry, index, out) => {
    const data = storageOf(geometry);
    if (!data) return geometry.faces[index];
    if (index < 0 || index >= data.count) return undefined;
    const start = data.offsets[index], end = data.offsets[index + 1], ids = out.i, color = out.color;
    ids.data = data.indices; ids.start = start; ids.length = end - start;
    const extra = extraAt(data, index), { values } = data.colorExtras;
    color.data = extra ? values : data.colors; color.start = extra ? extra + 1 : index * 3; color.length = extra ? values[extra] : 3;
    for (let k = 0; k < data.columns.length; k++) {
      const column = data.columns[k], code = column.codes[index];
      out[column.key] = code ? column.values[code - 1] : undefined;
    }
    return out;
  };
  // One cursor belongs to one synchronous reader, never to the geometry. Reading the next face overwrites it.
  const createCursor = (geometry) => {
    const out = { i: new ArrayWindow(), color: new ArrayWindow() }, data = storageOf(geometry);
    if (data) {
      reserveWindows(Math.max(data.maxCorners, data.maxColor));
      for (const column of data.columns) out[column.key] = undefined;
    }
    return out;
  };
  // One synchronous reader's way to any face of a mesh, packed or plain, for its corners and the `keys` it names. A
  // packed face comes in one record, overwritten by the next read.
  const reader = (geometry, keys = []) => {
    const data = storageOf(geometry);
    if (!data) return index => geometry.faces[index];
    // One corner list for each size, never resized, and a field is written only where its code moves on.
    const { offsets, indices } = data, fields = createFields(data, keys), out = fields.face;
    const lists = Array.from({ length: data.maxCorners + 1 }, (_, size) => new Array(size).fill(0));
    out.i = lists[0];
    return index => {
      const start = offsets[index], ids = lists[offsets[index + 1] - start];
      for (let k = 0; k < ids.length; k++) ids[k] = indices[start + k];
      out.i = ids;
      return readFields(index, fields);
    };
  };
  // A whole-mesh reader that takes corners and colours from the typed arrays itself reads the rest here: one plain
  // record of the `keys` it asks for, rewritten only where a face's codes differ from the last one read.
  const createFields = (data, keys) => {
    const columns = data.columns.filter(column => keys.includes(column.key)), face = {};
    for (const key of keys) face[key] = undefined;
    return { columns, codes: new Uint32Array(columns.length), face };
  };
  const readFields = (index, { columns, codes, face }) => {
    for (let k = 0; k < columns.length; k++) {
      const code = columns[k].codes[index];
      if (code === codes[k]) continue;
      codes[k] = code;
      face[columns[k].key] = code ? columns[k].values[code - 1] : undefined;
    }
    return face;
  };
  const plainFace = (data, index) => {
    const extra = extraAt(data, index), { values } = data.colorExtras;
    const face = { i: Array.from(data.indices.subarray(data.offsets[index], data.offsets[index + 1])),
      color: extra ? Array.from(values.subarray(extra + 1, extra + 1 + values[extra])) : Array.from(data.colors.subarray(index * 3, index * 3 + 3)) };
    for (const column of data.columns) {
      const code = column.codes[index];
      if (code) face[column.key] = column.values[code - 1];
    }
    return face;
  };
  const legacyFace = (data, index) => {
    let face = data.legacy.get(index);
    if (face) return face;
    face = plainFace(data, index);
    Object.freeze(face.i); Object.freeze(face.color); Object.freeze(face);
    data.legacy.set(index, face);
    return face;
  };
  // A builder copying a packed mesh's faces into a new one (`merge`, a track's sector bake) takes fresh plain records,
  // which leave its legacy cache empty; an unpacked mesh's faces come back as they are.
  const copyFace = (geometry, index) => { const data = storageOf(geometry); return data ? plainFace(data, index) : geometry.faces[index]; };
  // Keep Array.isArray, numeric access and Array prototype readers during migration. Only an unsupported reader
  // asks for a persistent face view; each index materializes once, so repeated access creates nothing further.
  // Renderer and visibility readers use cursors and leave this bounded compatibility cache empty.
  const legacyFaces = (data) => {
    const target = [];
    target.length = data.count;
    return new Proxy(target, {
      get: (array, key, receiver) => {
        const index = indexOf(key);
        return index >= 0 ? index < data.count ? legacyFace(data, index) : undefined : Reflect.get(array, key, receiver);
      },
      has: (array, key) => { const index = indexOf(key); return index >= 0 ? index < data.count : Reflect.has(array, key); },
      getOwnPropertyDescriptor: (array, key) => {
        const index = indexOf(key);
        return index >= 0 && index < data.count ? { value: legacyFace(data, index), enumerable: true, configurable: true, writable: false } : Reflect.getOwnPropertyDescriptor(array, key);
      },
      ownKeys: () => {
        const keys = new Array(data.count + 1);
        for (let index = 0; index < data.count; index++) keys[index] = String(index);
        keys[data.count] = "length";
        return keys;
      },
      preventExtensions: () => { throw new TypeError("Compact geometry is immutable"); },
      set: () => { throw new TypeError("Compact geometry is immutable"); },
      defineProperty: () => { throw new TypeError("Compact geometry is immutable"); },
      deleteProperty: () => { throw new TypeError("Compact geometry is immutable"); }
    });
  };
  const indexType = max => max <= 0xff ? Uint8Array : max <= 0xffff ? Uint16Array : Uint32Array;
  const flagsOf = (face) => (face.visibility === false ? 1 : 0) | (face.road ? 2 : 0) | (face.water ? 4 : 0) | (face.lake ? 8 : 0)
    | (face.matrixCave || face.matrixLocalGlyphSurface || face.matrixWorldGlyphSurface || face.matrixPermanentFallback ? 16 : 0);
  const byteColor = (color) => {
    let bytes = color.length === 3;
    for (let k = 0; k < color.length; k++) if (!Number.isInteger(color[k]) || color[k] < 0 || color[k] > 255 || Object.is(color[k], -0)) bytes = false;
    return bytes;
  };
  const columnType = (values) => values.length < 256 ? Uint8Array : values.length < 65536 ? Uint16Array : Uint32Array;
  // Publish atomically after validation, releasing the source face objects and double arrays. Lines, normals,
  // and every geometry-level sidecar stay with their owner. No closure here captures the old arrays.
  const publish = (geometry, { positions, offsets, indices, colors, flags, columns, colorExtras, count, maxCorners, maxColor }) => {
    let byteLength = positions.byteLength + offsets.byteLength + indices.byteLength + colors.byteLength + flags.byteLength;
    for (const column of columns) byteLength += column.codes.byteLength;
    if (colorExtras.at) byteLength += colorExtras.at.byteLength + colorExtras.values.byteLength;
    const data = { version: 1, positions, offsets, indices, colors, flags, columns, colorExtras, count, maxCorners, maxColor, byteLength, legacy: new Map() };
    data.faces = legacyFaces(data);
    // Reassigning either throws (every module is strict); the typed positions themselves cannot refuse a write.
    Object.defineProperty(geometry, "verts", { value: positions, enumerable: true, writable: false, configurable: false });
    Object.defineProperty(geometry, "faces", { value: data.faces, enumerable: true, writable: false, configurable: false });
    geometry.compactGeometry = data;
    return geometry;
  };
  // What `pack` makes of a mesh of quads, each on four vertices of its own in a row, without its faces ever standing
  // as objects (keep-snapshot.js). `kinds` are the distinct faces but for their corners, in the order they first come
  // up, `kind` each face's; `flip` marks a face wound the other way round.
  const packQuads = (geometry, { positions, kinds, kind, flip }) => {
    const count = kind.length, corners = count * 4;
    const offsets = new (indexType(corners))(count + 1), indices = new (indexType(corners - 1))(corners);
    const colors = new Uint8Array(count * 3), flags = new Uint8Array(count), extras = extrasWriter(), columns = [], byKey = new Map();
    const plain = kinds.map(({ color }) => byteColor(color)), flagged = kinds.map(flagsOf);
    kinds.forEach((face, at) => {
      for (const key of Object.keys(face)) {
        if (CORE.has(key)) continue;
        let column = byKey.get(key);
        if (!column) { column = { key, of: new Uint32Array(kinds.length), values: [], ids: new Map() }; byKey.set(key, column); columns.push(column); }
        const value = face[key], valueKey = Object.is(value, -0) ? NEGATIVE_ZERO : value;
        let code = column.ids.get(valueKey);
        if (code === undefined) { code = column.values.length + 1; column.ids.set(valueKey, code); column.values.push(value); }
        column.of[at] = code;
      }
    });
    for (let n = 0; n < count; n++) {
      const b = n * 4, c = n * 3, at = kind[n], color = kinds[at].color;
      offsets[n] = b;
      indices[b] = b; indices[b + 1] = flip[n] ? b + 3 : b + 1; indices[b + 2] = b + 2; indices[b + 3] = flip[n] ? b + 1 : b + 3;
      colors[c] = color[0]; colors[c + 1] = color[1]; colors[c + 2] = color[2];
      if (!plain[at]) extras.set(n, color);
      flags[n] = flagged[at];
    }
    offsets[count] = corners;
    return publish(geometry, { positions, offsets, indices, colors, flags, colorExtras: extras.done(count), count, maxCorners: 4, maxColor: kinds.reduce((most, { color }) => Math.max(most, color.length), 3),
      columns: columns.map(({ key, of, values }) => {
        const codes = new (columnType(values))(count);
        for (let n = 0; n < count; n++) codes[n] = of[kind[n]];
        return { key, codes, values };
      }) });
  };
  // Faces of a packed mesh as a mesh of their own on the same vertices: `picks` are its face numbers in order, and
  // `corners` holds the vertex list of any pick cut to another shape. No face stands as an object on the way.
  const select = (geometry, source, picks, corners) => {
    const from = storageOf(source), count = picks.length;
    let total = 0, maxCorners = 0;
    for (let n = 0; n < count; n++) {
      const cut = corners.get(n), size = cut ? cut.length : from.offsets[picks[n] + 1] - from.offsets[picks[n]];
      total += size; maxCorners = Math.max(maxCorners, size);
    }
    const offsets = new (indexType(total))(count + 1), indices = new from.indices.constructor(total);
    const colors = new Uint8Array(count * 3), flags = new Uint8Array(count), extras = extrasWriter();
    for (let n = 0, at = 0; n < count; n++) {
      const face = picks[n], cut = corners.get(n), start = from.offsets[face], size = cut ? cut.length : from.offsets[face + 1] - start;
      for (let k = 0; k < size; k++) indices[at++] = cut ? cut[k] : from.indices[start + k];
      offsets[n + 1] = at;
      for (let k = 0; k < 3; k++) colors[n * 3 + k] = from.colors[face * 3 + k];
      flags[n] = from.flags[face];
      const extra = extraAt(from, face), { values } = from.colorExtras;
      if (extra) extras.set(n, values, extra + 1, values[extra]);
    }
    const columns = from.columns.map(({ key, codes, values }) => {
      const out = new codes.constructor(count);
      for (let n = 0; n < count; n++) out[n] = codes[picks[n]];
      return { key, codes: out, values };
    });
    return publish(geometry, { positions: from.positions, offsets, indices, colors, flags, columns, colorExtras: extras.done(count), count, maxCorners, maxColor: from.maxColor });
  };
  // A mesh too large to stand as objects while it is built. `verts.push` and `faces.push` copy what they are given into
  // growing typed columns, so a face record lives only until it is written; `publish` leaves what `pack` would.
  const createWriter = () => {
    const grown = (data, size) => {
      if (size <= data.length) return data;
      const next = new data.constructor(Math.max(size, data.length * 2));
      next.set(data);
      return next;
    };
    const extras = extrasWriter(), columns = [], byKey = new Map();
    let indices = new Uint32Array(4096), offsets = new Uint32Array(1024), colors = new Uint8Array(3072), flags = new Uint8Array(1024);
    let count = 0, corners = 0, maxCorners = 0, maxColor = 3;
    const verts = { data: new Float64Array(12288), length: 0, push(x, y, z) {
      const at = verts.length, data = verts.data = grown(verts.data, at + 3);
      data[at] = x; data[at + 1] = y; data[at + 2] = z;
      return verts.length = at + 3;
    } };
    const columnFor = (key) => {
      let column = byKey.get(key);
      if (!column) { column = { key, codes: new Uint32Array(flags.length), values: [], ids: new Map(), last: undefined, code: 0 }; byKey.set(key, column); columns.push(column); }
      return column;
    };
    const faces = { get length() { return count; }, push(face) {
      const { i, color } = face, index = count++;
      if (index >= flags.length) {
        flags = grown(flags, count); colors = grown(colors, count * 3);
        for (const column of columns) column.codes = grown(column.codes, count);
      }
      offsets = grown(offsets, count + 1); indices = grown(indices, corners + i.length);
      for (let k = 0; k < i.length; k++) indices[corners++] = i[k];
      offsets[count] = corners; maxCorners = Math.max(maxCorners, i.length); maxColor = Math.max(maxColor, color.length);
      for (let k = 0; k < 3; k++) colors[index * 3 + k] = color[k];
      if (!byteColor(color)) extras.set(index, color);
      flags[index] = flagsOf(face);
      let n = 0;
      for (const key in face) {
        if (key === "i" || key === "color") continue;
        // Faces of one builder name their fields in one order, and neighbours mostly share their values.
        let column = columns[n++];
        if (!column || column.key !== key) column = columnFor(key);
        const value = face[key];
        if (!column.code || !Object.is(value, column.last)) {
          const valueKey = Object.is(value, -0) ? NEGATIVE_ZERO : value;
          column.code = column.ids.get(valueKey) || 0; column.last = value;
          if (!column.code) { column.values.push(value); column.ids.set(valueKey, column.code = column.values.length); }
        }
        column.codes[index] = column.code;
      }
      return count;
    } };
    // `positions` and `remap` are the welded vertices and each written vertex's number among them.
    const finish = (geometry, positions, remap) => {
      const Indices = indexType(positions.length / 3 - 1), packed = new Indices(corners);
      for (let k = 0; k < corners; k++) packed[k] = remap[indices[k]];
      return publish(geometry, { positions, offsets: indexType(corners).from(offsets.subarray(0, count + 1)), indices: packed,
        colors: colors.slice(0, count * 3), flags: flags.slice(0, count), colorExtras: extras.done(count), count, maxCorners, maxColor,
        columns: columns.map(({ key, codes, values }) => ({ key, codes: columnType(values).from(codes.subarray(0, count)), values })) });
    };
    return { verts, faces, finish };
  };
  // The classic form again, for a reader that needs it: every distinct colour is one array, as a palette's is.
  const unpack = (geometry) => {
    const data = storageOf(geometry), colors = new Map(), { compactGeometry, ...rest } = geometry;
    return { ...rest, faces: Array.from({ length: data.count }, (_, index) => {
      const face = plainFace(data, index), key = face.color.join();
      if (!colors.has(key)) colors.set(key, face.color);
      face.color = colors.get(key);
      return face;
    }) };
  };
  const pack = (geometry, { immutable = false, renderOnly = false, precision = 32 } = {}) => {
    if (!enabled || storageOf(geometry)) return geometry;
    if (!immutable || !renderOnly) throw new TypeError("Compact geometry requires immutable render-only ownership");
    if (precision !== 32 && precision !== 64) throw new TypeError("Compact geometry needs 32-bit or 64-bit positions");
    const faces = geometry.faces, verts = geometry.verts, count = faces.length;
    if (!count) return geometry;
    const colors = new Uint8Array(count * 3), flags = new Uint8Array(count);
    const columns = [], byKey = new Map(), extras = extrasWriter();
    let corners = 0, maxCorners = 0, maxColor = 3, color = null, bytes = true;
    for (let index = 0; index < count; index++) {
      const face = faces[index];
      if (Object.getPrototypeOf(face) !== Object.prototype) throw new TypeError("Compact geometry needs plain face records");
      corners += face.i.length; maxCorners = Math.max(maxCorners, face.i.length);
      // Runs of faces share their colour's array, and their fields' values below.
      if (face.color !== color) { color = face.color; bytes = byteColor(color); maxColor = Math.max(maxColor, color.length); }
      for (let k = 0; k < 3 && k < color.length; k++) colors[index * 3 + k] = color[k];
      // Some authored Matrix colours have a fourth, negative marker; preserve non-byte colours exactly.
      if (!bytes) extras.set(index, color);
      let plain = true;
      // Its own fields alone: a face's prototype, checked above, has none to list.
      for (const key in face) {
        if (key === "i" || key === "color") continue;
        if (key !== "emissive") plain = false;
        let column = byKey.get(key);
        if (!column) {
          if (!own.call(Object.getOwnPropertyDescriptor(face, key), "value")) throw new TypeError("Compact geometry needs data face fields");
          column = { key, codes: new Uint32Array(count), values: [], ids: new Map(), last: undefined, code: 0 }; byKey.set(key, column); columns.push(column);
        }
        const value = face[key];
        if (!column.code || !Object.is(value, column.last)) {
          const valueKey = Object.is(value, -0) ? NEGATIVE_ZERO : value;
          let code = column.ids.get(valueKey);
          if (code === undefined) { code = column.values.length + 1; column.ids.set(valueKey, code); column.values.push(value); }
          column.last = value; column.code = code;
        }
        column.codes[index] = column.code;
      }
      if (!plain) flags[index] = flagsOf(face);
    }
    // Vertex IDs and offsets have independent ranges. The terminal offset is
    // the corner count itself, including when it lands exactly on a width boundary.
    const Offsets = indexType(corners), Indices = indexType(verts.length / 3 - 1);
    const offsets = new Offsets(count + 1), indices = new Indices(corners);
    let start = 0;
    for (let index = 0; index < count; index++) {
      const ids = faces[index].i;
      offsets[index] = start;
      for (let k = 0; k < ids.length; k++) {
        const vertex = ids[k];
        if (!Number.isInteger(vertex) || vertex < 0 || vertex * 3 + 2 >= verts.length) throw new RangeError("Compact geometry has an invalid vertex index");
        indices[start++] = vertex;
      }
    }
    offsets[count] = start;
    for (const column of columns) {
      const Type = columnType(column.values);
      if (Type !== Uint32Array) column.codes = Type.from(column.codes);
      delete column.ids; delete column.last; delete column.code;
    }
    return publish(geometry, { positions: precision === 64 ? Float64Array.from(verts) : Float32Array.from(verts), offsets, indices, colors, flags, columns, colorExtras: extras.done(count), count, maxCorners, maxColor });
  };
  const NEGATIVE_ZERO = Object.freeze({});
  BL.compactGeometry = { enabled, pack, packQuads, unpack, select, createWriter, storageOf, createCursor, readFace, reader, createFields, readFields, copyFace };
})();
