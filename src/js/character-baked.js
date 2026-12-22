// A baked character: an Ooga as plain data, its builder's output written down once, so the game can show it without
// running the code that made it (docs/character-repos.md). Shared unchanged by the classic page and the Worker:
// `validate` is the whole check a contributor's file gets, `restore` (page only) turns one back into the template
// `models.templateFor` would have built, and `bake` (page only, from a build made with compactGeometry off) writes one.
// `pack`, `unpack` and `read` carry one to the page small and exact to the byte.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const STANDARD = 1, BODY = "hero-1";
  const LIMITS = Object.freeze({ bytes: 2 * 1024 * 1024, nodes: 96, geometries: 96, verts: 120000, faces: 80000, faceVerts: 64,
    reach: 6, extent: 12, measure: 3, drop: 0.5, scale: 50, number: 1e4, text: 200, idle: 24, look: 64, object: 24, depth: 3 });
  const HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, KEY = /^[A-Za-z][A-Za-z0-9]{0,31}$/;
  const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;
  // The builder's hooks a character may have been baked from: kept by name only, so the equipment and the wardrobe
  // know what kind of head and body it has. A baked character never runs one.
  const HOOKS = Object.freeze(["torso", "club", "gear", "skull", "hat", "crown", "eyes", "mark", "hatNodes", "headgear", "extras", "refine", "model", "tint"]);
  // What a node may carry beyond its transform, by kind: numbers, flags, small objects of numbers, and references.
  const NODE_NUMBERS = Object.freeze(["glow", "highlight", "scorch", "ember", "poseYaw", "poseLean", "poseLeanY", "poseTip", "ammoPopAt", "swing", "forearm", "hang", "flatDrop", "depthBias", "smokeOpacity"]);
  const NODE_FLAGS = Object.freeze(["visible", "cameraHidden", "ammoReloading", "hand", "portraitHidden", "surface", "flat", "sightHidden", "reptile", "hop"]);
  const NODE_OBJECTS = Object.freeze(["ride", "packAt"]);
  const GEO_NUMBERS = Object.freeze(["weaponLength", "slingTurn", "combatTurn"]);
  const GEO_FLAGS = Object.freeze(["characterPart", "stoneAxe", "castShadow", "slingHiltUp", "depthOffset", "smooth"]);

  // ---- bytes: base64 of typed arrays, by hand, so every runtime that loads this file reads it alike ----
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", CODES = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) CODES[ALPHABET.charCodeAt(i)] = i;
  const toBase64 = (array) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), out = [];
    for (let i = 0; i < bytes.length; i += 3) {
      const n = bytes[i] << 16 | (bytes[i + 1] || 0) << 8 | (bytes[i + 2] || 0);
      out.push(ALPHABET[n >> 18 & 63] + ALPHABET[n >> 12 & 63] + (i + 1 < bytes.length ? ALPHABET[n >> 6 & 63] : "=") + (i + 2 < bytes.length ? ALPHABET[n & 63] : "="));
    }
    return out.join("");
  };
  const fromBase64 = (text, Type) => {
    if (typeof text !== "string" || text.length > LIMITS.bytes * 2 || text.length % 4) return null;
    const pad = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0, length = text.length / 4 * 3 - pad;
    if (length % Type.BYTES_PER_ELEMENT) return null;
    const bytes = new Uint8Array(length);
    for (let i = 0, o = 0; i < text.length; i += 4) {
      let n = 0;
      for (let k = 0; k < 4; k++) {
        const c = text.charCodeAt(i + k), v = c === 61 && i + k >= text.length - pad ? 0 : c < 128 ? CODES[c] : -1;
        if (v < 0) return null;
        n = n << 6 | v;
      }
      if (o < length) bytes[o++] = n >> 16 & 255;
      if (o < length) bytes[o++] = n >> 8 & 255;
      if (o < length) bytes[o++] = n & 255;
    }
    return new Type(bytes.buffer);
  };

  // ---- packing: the same file in a tenth of the bytes, for the wire only (docs/character-repos.md, The packed copy) ----
  // Exact: `unpack(pack(data))` is `data` to the byte, or `pack` answers null and the JSON is served as it is. The JSON
  // stays the record: what owners publish, what is checked and what a digest names. Layout: a varint length, the file as
  // JSON with each mesh array replaced by 0, then the arrays in the order the file lists them.
  const ARRAYS = Object.freeze({ verts: Float32Array, sizes: Uint8Array, index: Uint32Array, colors: Uint8Array, emissive: Float64Array, normals: Float32Array });
  const bytesOf = (array) => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  const writer = () => {
    const out = [];
    const uint = (n) => { while (n > 127) { out.push(n % 128 | 128); n = Math.floor(n / 128); } out.push(n); };
    const raw = (bytes) => { for (const b of bytes) out.push(b); };
    // Each as its difference from the one before it, small numbers of either sign in one byte.
    const deltas = (list) => { let last = 0; for (const n of list) { const d = n - last; last = n; uint(d < 0 ? -2 * d - 1 : 2 * d); } };
    // Along each axis, the distinct values in the order they first come, like bytes together, then each corner's as how
    // many first came since: a shape repeats its coordinates far more than its corners.
    const floats = (v) => {
      const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
      for (let k = 0; k < 3; k++) {
        const seen = new Map(), back = [];
        for (let i = k; i < bits.length; i += 3) {
          const n = seen.get(bits[i]);
          back.push(n === undefined ? 0 : seen.size - n);
          if (n === undefined) seen.set(bits[i], seen.size);
        }
        const b = bytesOf(Uint32Array.from(seen.keys()));
        uint(seen.size); for (let j = 0; j < 4; j++) for (let i = j; i < b.length; i += 4) out.push(b[i]);
        back.forEach(uint);
      }
    };
    // Records of `size` bytes (a colour, a glow) by number from a list of the distinct ones.
    const palette = (b, size) => {
      const seen = new Map(), used = [];
      for (let i = 0; i < b.length; i += size) { const key = b.subarray(i, i + size).join(); if (!seen.has(key)) seen.set(key, [seen.size, i]); used.push(seen.get(key)[0]); }
      uint(seen.size); for (const [, i] of seen.values()) raw(b.subarray(i, i + size)); used.forEach(uint);
    };
    return { out, uint, raw, deltas, floats, palette };
  };
  const reader = (b) => {
    let at = 0;
    const uint = () => { let n = 0, m = 1, c; do { c = b[at++]; n += (c & 127) * m; m *= 128; } while (c > 127); return n; };
    const raw = (n) => { if (at + n > b.length) throw new Error("character: short pack"); return b.subarray(at, at += n); };
    const deltas = (list) => { for (let i = 0, last = 0; i < list.length; i++) { const z = uint(); list[i] = last += z % 2 ? -(z + 1) / 2 : z / 2; } };
    const floats = (v) => {
      for (let k = 0; k < 3; k++) {
        const list = new Float32Array(uint()), o = bytesOf(list);
        for (let j = 0; j < 4; j++) for (let i = j; i < o.length; i += 4) o[i] = b[at++];
        for (let i = k, n = 0; i < v.length; i += 3) { const d = uint(); v[i] = list[d ? n - d : n++]; }
      }
    };
    const palette = (o, size) => { const list = raw(uint() * size); for (let i = 0; i < o.length; i += size) { const k = uint() * size; o.set(list.subarray(k, k + size), i); } };
    return { uint, raw, deltas, floats, palette };
  };
  const pack = (data) => {
    const w = writer(), meshes = data.geometries.map((x) => Object.fromEntries(Object.entries(ARRAYS).filter(([k]) => x[k] !== undefined).map(([k, Type]) => [k, fromBase64(x[k], Type)])));
    const head = new TextEncoder().encode(JSON.stringify({ ...data, geometries: data.geometries.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ARRAYS[k] ? 0 : v]))) }));
    w.uint(head.length); w.raw(head);
    meshes.forEach((m, g) => {
      // The earlier mesh this one starts the same as (a closed head after its open one), and for how many corners and faces.
      let from = 0, verts = 0, faces = 0, index = 0;
      for (let e = 0; e < g; e++) {
        const o = meshes[e];
        let v = 0, f = 0, i = 0;
        while (v < m.verts.length && v < o.verts.length && Object.is(m.verts[v], o.verts[v])) v++;
        v -= v % 3;
        for (; f < m.sizes.length && f < o.sizes.length && m.sizes[f] === o.sizes[f]; i += m.sizes[f++]) {
          let same = [0, 1, 2].every((k) => m.colors[f * 3 + k] === o.colors[f * 3 + k]);
          for (let k = i; same && k < i + m.sizes[f]; k++) same = m.index[k] === o.index[k];
          if (!same) break;
        }
        if (v + f > verts + faces) { from = e + 1; verts = v; faces = f; index = i; }
      }
      w.uint(from);
      if (from) { w.uint(verts); w.uint(faces); w.uint(index); }
      w.uint(m.verts.length); w.uint(m.sizes.length); w.uint(m.index.length);
      w.floats(m.verts.subarray(verts)); w.raw(m.sizes.subarray(faces)); w.deltas(m.index.subarray(index)); w.palette(m.colors.subarray(faces * 3), 3);
      if (m.emissive) w.palette(bytesOf(m.emissive), 8);
      if (m.normals) w.floats(m.normals);
    });
    const packed = Uint8Array.from(w.out);
    return JSON.stringify(unpack(packed)) === JSON.stringify(data) ? packed : null;
  };
  const unpack = (packed) => {
    const r = reader(packed), data = JSON.parse(new TextDecoder().decode(r.raw(r.uint()))), meshes = [];
    for (const x of data.geometries) {
      const from = r.uint(), o = meshes[from - 1], verts = from && r.uint(), faces = from && r.uint(), index = from && r.uint();
      const m = { verts: new Float32Array(r.uint()), sizes: new Uint8Array(r.uint()), index: new Uint32Array(r.uint()) };
      m.colors = new Uint8Array(m.sizes.length * 3);
      if (from) { m.verts.set(o.verts.subarray(0, verts)); m.sizes.set(o.sizes.subarray(0, faces)); m.index.set(o.index.subarray(0, index)); m.colors.set(o.colors.subarray(0, faces * 3)); }
      r.floats(m.verts.subarray(verts)); m.sizes.set(r.raw(m.sizes.length - faces), faces); r.deltas(m.index.subarray(index)); r.palette(m.colors.subarray(faces * 3), 3);
      if (x.emissive !== undefined) { m.emissive = new Float64Array(m.sizes.length); r.palette(bytesOf(m.emissive), 8); }
      if (x.normals !== undefined) { m.normals = new Float32Array(m.verts.length); r.floats(m.normals); }
      for (const k of Object.keys(ARRAYS)) if (x[k] !== undefined) x[k] = toBase64(m[k]);
      meshes.push(m);
    }
    return data;
  };
  // A published file, from its packed copy where this browser can open one, else its JSON, which the Worker sends at the
  // packed address too for a file with no packed copy. The caller validates it.
  const read = async (packedUrl, url) => {
    const get = (from, accept) => fetch(from, { credentials: "same-origin", headers: { accept }, signal: AbortSignal.timeout(15000) });
    let reply = typeof DecompressionStream === "function" ? await get(packedUrl, "application/octet-stream, application/json") : null;
    if (reply && reply.ok && !/json/.test(reply.headers.get("content-type"))) {
      try { return unpack(new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())); } catch { reply = null; }
    }
    if (!reply || reply.status === 404) reply = await get(url, "application/json");
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    const json = await reply.text();
    if (json.length > LIMITS.bytes) throw new Error(`${url}: too large`);
    return JSON.parse(json);
  };

  // ---- validation: one linear pass, nothing run ----
  const finite = (n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= LIMITS.number;
  const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
  const text = (v, max = LIMITS.text) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !CONTROL.test(v);
  const numbers = (v, n) => Array.isArray(v) && v.length === n && v.every(finite);
  // A small object of numbers and flags, nested a little (a ride's rest, a fist's measures).
  const measures = (v, depth = 0) => plain(v) && depth < LIMITS.depth && Object.keys(v).length <= LIMITS.object
    && Object.entries(v).every(([k, x]) => KEY.test(k) && (finite(x) || typeof x === "boolean" || (Array.isArray(x) && x.length <= 64 && x.every(finite)) || measures(x, depth + 1)));
  // Whether every number in a file's own measures, nested or not, is one the page may place a part by.
  const near = (v) => typeof v === "number" ? Math.abs(v) <= LIMITS.measure : !v || typeof v !== "object" || Object.values(v).every(near);
  const only = (v, allowed) => Object.keys(v).every((k) => allowed.includes(k));

  // What a bake was made from, where the island can make it again (`reproducible`): `source`, the SHA-256 of the
  // character's file in the island's cast (scripts/character-bake.mjs `sourceOf`), and `worn`, the wardrobe it wore
  // (equipment-wardrobe.js's choices, by slot; {} its own look). Only checked for shape here: the page checks each choice
  // against the wardrobe before wearing it, and a claim that is not true only builds its owner's own Ooga from its code.
  const SOURCE = /^[a-f0-9]{64}$/, ITEM = /^[a-z0-9][a-z0-9-]{0,79}$/, HEX = /^#[0-9a-f]{6}$/;
  const choice = (c) => plain(c) && only(c, ["item", "version", "color", "size", "height"])
    && (c.item === "none" || c.item === "custom" || ITEM.test(c.item || "")) && (c.version === undefined || c.version === null || SOURCE.test(c.version))
    && (c.color === undefined || HEX.test(c.color)) && [c.size, c.height].every((n) => n === undefined || Number.isInteger(n) && n >= 0 && n <= 1000);
  const made = (m) => plain(m) && only(m, ["source", "worn"]) && SOURCE.test(m.source || "") && plain(m.worn)
    && Object.keys(m.worn).length <= LIMITS.object && Object.entries(m.worn).every(([k, c]) => KEY.test(k) && choice(c));
  // (A file renamed with its Ooga and not changed since is the same code: contributor-identities.js `SOURCES`.)
  const reproducible = (traits) => !!(traits && traits.baked && traits.baked.made && traits.source
    && (traits.baked.made.source === traits.source || BL.contributorIdentities.sameSource(traits.source, traits.baked.made.source)));

  // The rig every page poses and draws each frame without asking again what it holds, as the builder makes it
  // (models.js `buildCaveman`): each part's parent by name (null the root), and whether it has a mesh of its own.
  const RIG = Object.freeze({ head: [null, true], torso: [null, true], legR: [null, true], legL: [null, true], armR: [null, true], armL: [null, true],
    forearmR: ["armR", true], forearmL: ["armL", true], fingersR: ["forearmR", true], fingersL: ["forearmL", true], club: ["armR", true], snack: ["armL", true],
    gun: [null, false], gunBody: ["gun", true], face: ["head", false] });
  // Parts only some have: one node, with its parent where the page counts on it, or a list of nodes.
  const EXTRA = Object.freeze({ dog: [null, true], jetpack: [null, false], jetFlame: ["jetpack", true], board: [null, true], shield: ["forearmL", true], chuk: ["club", true] });
  const SINGLE = Object.freeze(["sigil", "shinR", "shinL", "footR", "footL", "toesR", "toesL", "fringeR", "fringeL", "fringeBack", "loin"]);
  const LISTS = Object.freeze(["gunBananas", "nativeHat", "nativeHeadgear", "chukTrail", "boardWheels", "hangers", "torch", "sigilVeil", "kneeR", "kneeL"]);
  // The parts whose rotation the page writes as a quaternion in place, where any other node is given one when it needs it.
  const TURNED = Object.freeze(["gun", "fingersR", "fingersL"]);
  // The smallest a part may be drawn: the page divides by a part's scale (a pet's stride, what an arm holds). The cast's
  // are 0.08 at the least.
  const PART_SCALE = 0.02;
  const has = (v, keys) => plain(v) && keys.every((k) => finite(v[k]));
  // Whether `P` names a rig the page can pose, or the first part that is wrong.
  const rigProblem = (P, N, look) => {
    // Each part is a node of its own and never the root: the page moves some to another parent as they are used.
    const used = new Set([0]);
    for (const [k, v] of Object.entries(P)) {
      for (const id of Array.isArray(v) ? v : [v]) {
        if (used.has(id) || !N[id].scale.every((s) => s >= PART_SCALE && s <= 1 / PART_SCALE)) return k;
        used.add(id);
      }
      const at = RIG[k] || EXTRA[k];
      if (LISTS.includes(k) ? !Array.isArray(v) : Array.isArray(v) || !at && !SINGLE.includes(k)) return k;
      if (at && (N[v].parent !== (at[0] === null ? 0 : P[at[0]]) || at[1] && N[v].geometry === undefined)) return k;
    }
    for (const k of [...Object.keys(RIG), "gunBananas"]) if (P[k] === undefined) return k;
    for (const k of TURNED) if (N[P[k]].quaternion === undefined) return k;
    // What one part, or a trait read beside it, needs of another.
    if ((P.jetpack === undefined) !== (P.jetFlame === undefined) || look.footRockets && P.jetpack === undefined) return "jetFlame";
    if (look.nunchaku && P.chuk === undefined || (P.chuk === undefined) !== (P.chukTrail === undefined) || P.chukTrail && !(P.chukTrail.length && P.chukTrail.every((id) => N[id].parent === P.armR))) return "chukTrail";
    if (P.hangers && !P.hangers.every((id) => N[id].hang > 0 && N.some((n) => n.parent === id))) return "hangers";
    for (const k of ["legR", "legL"]) if (N[P[k]].skins && !["stand", "seated", "ground"].every((pose) => N[P[k]].skins[pose] !== undefined)) return k;
    return null;
  };

  // What an Ooga may cost everyone who meets it when its account is not in the island's cast (open joining): about four
  // times a median Ooga, so a full island of them stays drawable. `validate`'s second argument; the cast keeps LIMITS.
  const JOIN_LIMITS = Object.freeze({ bytes: 1024 * 1024, verts: 40000, faces: 30000 });
  // Whether a checked file stays within reach and budget however the page shows it. The page changes the meshes a node
  // draws (its poses' skins, a colourway's twins, the heads, the weapons' own) and the scales of some parts, so each
  // node is measured as the heaviest and largest it can become, never only as the file has it.
  // How far the stock jetpack and its flame reach from the pack's middle (hub-models.js `jetpack`, `jetFlame`), and the size
  // a large reptile's is drawn at least.
  const PACK_REACH = 0.6, PACK_LARGE = 1.5;
  // The most a player may enlarge their pet (equipment-wardrobe.js `PET`), and how far the stock rifle the page puts on
  // a body baked without its own (models.js, the `gear` hook) reaches from its origin, of the body's height (0.4 drawn).
  const PET_MOST = 1.5, STOCK_RIFLE = 0.7;
  const drawnProblem = (data, budget, radius, corners, detail) => {
    const { geometries: G, nodes: N, parts: P, build: b } = data, kin = G.map((_, g) => g);
    const of = (g) => { while (kin[g] !== g) g = kin[g]; return g; };
    const join = (g, other) => { if (other !== undefined) kin[of(g)] = of(other); };
    // Meshes the page swaps for one another, by any number of steps, count as one: the worst of them.
    for (const [g, twin] of b.tint || []) join(g, twin);
    G.forEach((x, g) => { join(g, x.pointing); join(g, x.tinted); });
    for (let g = 0; g < G.length; g++) {
      const k = of(g);
      radius[k] = Math.max(radius[k], radius[g]); corners[k] = Math.max(corners[k], corners[g]); detail[k] = Math.max(detail[k], detail[g]);
    }
    const worn = new Map([[P.head, [b.headOpen, b.headClosed, b.portraitHead, ...Object.values(data.bare || {})]],
      [P.club, Object.values(b.skins.club)], [P.gunBody, Object.values(b.skins.gun)]]);
    // The scale the page may give each part whatever the file's: its own size, the body's height for a jetpack, and for
    // the weapon the arm's scale taken back out. A weapon and its trail go to either hand, or the back.
    const least = new Map(Object.values(P).flat().map((id) => [id, 1])), held = new Set([P.club, ...P.chukTrail || []]);
    if (P.jetpack !== undefined) least.set(P.jetpack, 2);
    least.set(P.club, Math.max(1, 1 / b.armScale));
    // How far each node may be from the Ooga's root, and how large it is drawn there, its parents' scales in it: the most
    // either can be however the parts are turned. (The cast's reach 3.2 at the most.)
    const away = new Float64Array(N.length), size = new Float64Array(N.length), late = [];
    let verts = 0, faces = 0;
    const place = (n) => {
      const x = N[n], from = held.has(n) ? [0, P.armR, P.armL] : n ? [x.parent] : [];
      const scale = Math.max(1 * !n, ...from.map((id) => size[id]));
      // A head is counted at the size its second form takes it to (character-power.js `look.power`).
      size[n] = scale * Math.max(least.get(n) || 0, ...x.scale.map(Math.abs)) * (n === P.dog ? PET_MOST : n === P.head ? Math.max(1, data.character.look.power || 1) : 1);
      away[n] = n ? Math.max(...from.map((id) => away[id])) + scale * Math.hypot(...x.position) : 0;
      let far = 0, most = 0, heavy = 0;
      for (const g of [x.geometry, ...Object.values(x.skins || {}), ...worn.get(n) || []]) if (g !== undefined) {
        const k = of(g);
        far = Math.max(far, radius[k]); most = Math.max(most, corners[k]); heavy = Math.max(heavy, detail[k]);
      }
      if (n === P.gunBody && !data.hooks.includes("gear")) far = Math.max(far, STOCK_RIFLE * b.height);
      verts += most; faces += heavy;
      // A pet wears the page's own jetpack in its frame, where `packAt` puts it or on its back, as large as `packAt.scale`
      // (a large reptile's at least PACK_LARGE), its middle moved back by up to as much again (crew.js `fitPetPack`).
      if (n === P.dog) {
        const at = x.packAt, pack = Math.max(at ? at.scale : 0.25, x.reptile ? PACK_LARGE : 0);
        if (away[n] + size[n] * ((at ? Math.hypot(at.y, at.z) : far) + 2 * pack * PACK_REACH) > LIMITS.extent) return false;
      }
      return away[n] + size[n] * far <= LIMITS.extent;
    };
    // Both arms before what either may hold, wherever the file lists them.
    const waits = (n) => held.has(n) || n > 0 && late.includes(N[n].parent);
    for (let n = 0; n < N.length; n++) if (waits(n)) late.push(n); else if (!place(n)) return "character: node " + n + " reaches too far";
    for (const n of late) if (!place(n)) return "character: node " + n + " reaches too far";
    return verts > budget.verts || faces > budget.faces ? "character: too detailed" : null;
  };
  const validate = (data, budget = LIMITS) => {
    const fail = (where) => "character: " + where;
    if (!plain(data) || !only(data, ["standard", "body", "character", "hooks", "geometries", "nodes", "parts", "build", "bare", "made"])) return fail("fields");
    if (data.standard !== STANDARD) return fail("standard");
    if (data.body !== BODY) return fail("body version");
    if (data.made !== undefined && !made(data.made)) return fail("made");
    const c = data.character;
    if (!plain(c) || !only(c, ["handle", "github", "display", "joined", "lastCommit", "look", "voice"])) return fail("character fields");
    if (!HANDLE.test(c.handle || "") || (c.github !== undefined && !HANDLE.test(c.github))) return fail("handle");
    if (c.display !== undefined && !text(c.display, 39)) return fail("display");
    if (!finite(c.joined / 1e6) || !finite(c.lastCommit / 1e6)) return fail("dates");
    if (!plain(c.look) || Object.keys(c.look).length > LIMITS.look) return fail("look");
    for (const [k, v] of Object.entries(c.look)) if (!KEY.test(k) || !(finite(v) || typeof v === "boolean" || text(v, 64) || measures(v))) return fail("look." + k);
    // The look the page reads as a size, a colour or a pair of corners, whatever the build beside it says.
    if (c.look.height !== undefined && !(finite(c.look.height) && c.look.height > 0.5 && c.look.height < 2)) return fail("look.height");
    if (c.look.power !== undefined && !(finite(c.look.power) && c.look.power >= 0.25 && c.look.power <= LIMITS.scale)) return fail("look.power");
    for (const k of ["skin", "hair", "fur", "eyeColor"]) if (c.look[k] !== undefined && !(typeof c.look[k] === "string" && /^#[0-9a-f]{6}$/i.test(c.look[k]))) return fail("look." + k);
    if (c.look.portrait !== undefined && !(plain(c.look.portrait) && ["min", "max"].every((k) => numbers(c.look.portrait[k], 3)))) return fail("look.portrait");
    if (c.voice !== undefined) {
      const v = c.voice;
      if (!plain(v) || !only(v, ["poke", "idle"]) || (v.poke !== undefined && !text(v.poke)) || (v.idle !== undefined
        && (!Array.isArray(v.idle) || v.idle.length > LIMITS.idle || !v.idle.every((line) => text(line))))) return fail("voice");
    }
    if (!Array.isArray(data.hooks) || data.hooks.length > HOOKS.length || !data.hooks.every((h) => HOOKS.includes(h)) || new Set(data.hooks).size !== data.hooks.length) return fail("hooks");
    const G = data.geometries, N = data.nodes;
    if (!Array.isArray(G) || G.length > LIMITS.geometries || !Array.isArray(N) || N.length < 1 || N.length > LIMITS.nodes) return fail("counts");
    const geo = (i) => Number.isInteger(i) && i >= 0 && i < G.length, node = (i) => Number.isInteger(i) && i >= 0 && i < N.length;
    // Each mesh's furthest corner from its own origin.
    const radius = new Float64Array(G.length), corners = new Uint32Array(G.length), detail = new Uint32Array(G.length);
    let verts = 0, faces = 0;
    for (let g = 0; g < G.length; g++) {
      const x = G[g], where = "geometry " + g;
      if (!plain(x) || !only(x, ["verts", "sizes", "index", "colors", "emissive", "normals", "voxel", "pointing", "tinted", ...GEO_NUMBERS, ...GEO_FLAGS])) return fail(where + " fields");
      const v = fromBase64(x.verts, Float32Array), sizes = fromBase64(x.sizes, Uint8Array), index = fromBase64(x.index, Uint32Array), colors = fromBase64(x.colors, Uint8Array);
      if (!v || v.length % 3 || !sizes || !index || !colors || colors.length !== sizes.length * 3) return fail(where + " arrays");
      for (let i = 0; i < v.length; i++) if (!(Math.abs(v[i]) <= LIMITS.reach)) return fail(where + " reaches too far");
      for (let i = 0; i < v.length; i += 3) radius[g] = Math.max(radius[g], Math.hypot(v[i], v[i + 1], v[i + 2]));
      let at = 0;
      for (let f = 0; f < sizes.length; f++) {
        if (sizes[f] < 3 || sizes[f] > LIMITS.faceVerts) return fail(where + " face size");
        at += sizes[f];
      }
      if (at !== index.length) return fail(where + " index length");
      for (let i = 0; i < index.length; i++) if (index[i] >= v.length / 3) return fail(where + " index range");
      if (x.emissive !== undefined) {
        const e = fromBase64(x.emissive, Float64Array);
        if (!e || e.length !== sizes.length || !e.every((n) => n === -1 || (n >= 0 && n <= 4))) return fail(where + " emissive");
      }
      if (x.normals !== undefined) { const n = fromBase64(x.normals, Float32Array); if (!n || n.length !== v.length || !n.every((k) => Math.abs(k) <= 2)) return fail(where + " normals"); }
      if (x.voxel !== undefined && !numbers(x.voxel, 4)) return fail(where + " voxel");
      for (const k of ["pointing", "tinted"]) if (x[k] !== undefined && (!geo(x[k]) || x[k] === g)) return fail(where + " " + k);
      for (const k of GEO_NUMBERS) if (x[k] !== undefined && !finite(x[k])) return fail(where + " " + k);
      for (const k of GEO_FLAGS) if (x[k] !== undefined && typeof x[k] !== "boolean") return fail(where + " " + k);
      verts += v.length / 3; faces += sizes.length; corners[g] = v.length / 3; detail[g] = sizes.length;
    }
    if (verts > budget.verts || faces > budget.faces) return fail("too detailed");
    for (let n = 0; n < N.length; n++) {
      const x = N[n], where = "node " + n;
      if (!plain(x) || !only(x, ["parent", "position", "rotation", "scale", "quaternion", "geometry", "legs", "tail", "spine", "skins", ...NODE_NUMBERS, ...NODE_FLAGS, ...NODE_OBJECTS])) return fail(where + " fields");
      if (n === 0 ? x.parent !== -1 : !(Number.isInteger(x.parent) && x.parent >= 0 && x.parent < n)) return fail(where + " parent");
      if (!numbers(x.position, 3) || !numbers(x.rotation, 3) || !numbers(x.scale, 3)) return fail(where + " transform");
      if (!x.position.every((p) => Math.abs(p) <= LIMITS.reach) || !x.scale.every((s) => Math.abs(s) <= LIMITS.scale)) return fail(where + " transform range");
      if (x.quaternion !== undefined && !(numbers(x.quaternion, 4) && Math.abs(Math.hypot(...x.quaternion) - 1) < 0.01)) return fail(where + " quaternion");
      if (x.geometry !== undefined && !geo(x.geometry)) return fail(where + " geometry");
      if (x.legs !== undefined && (!Array.isArray(x.legs) || x.legs.length !== 4 || !x.legs.every(node))) return fail(where + " legs");
      if (x.spine !== undefined && (!x.reptile || !Array.isArray(x.spine) || x.spine.length !== 3 ||
        !x.spine.every(node) || new Set(x.spine).size !== 3)) return fail(where + " spine");
      if (x.tail !== undefined && !node(x.tail)) return fail(where + " tail");
      if (x.skins !== undefined && (!plain(x.skins) || Object.keys(x.skins).length > 8 || !Object.entries(x.skins).every(([k, g]) => KEY.test(k) && geo(g)))) return fail(where + " skins");
      for (const k of NODE_NUMBERS) if (x[k] !== undefined && !finite(x[k])) return fail(where + " " + k);
      for (const k of NODE_FLAGS) if (x[k] !== undefined && typeof x[k] !== "boolean") return fail(where + " " + k);
      for (const k of NODE_OBJECTS) if (x[k] !== undefined && !measures(x[k])) return fail(where + " " + k);
      if (x.ride !== undefined && !(has(x.ride, ["deck", "under", "wheel"]) && x.ride.wheel > 0 && has(x.ride.rest, ["x", "y", "z", "turn"])) || x.packAt !== undefined && !has(x.packAt, ["y", "z", "scale"]) || x.packAt !== undefined && !(x.packAt.scale > 0)) return fail(where + " measures");
      // A hanging piece laid flat drops by `flatDrop` over the little it is squeezed to (crew.js HANG_LAID).
      if (![x.hang, x.ride, x.packAt].every(near) || Math.abs(x.flatDrop || 0) > LIMITS.drop) return fail(where + " measures");
    }
    const P = data.parts;
    if (!plain(P) || Object.keys(P).length > 64) return fail("parts");
    for (const [k, v] of Object.entries(P)) if (!KEY.test(k) || !(node(v) || (Array.isArray(v) && v.length <= 32 && v.every(node)))) return fail("parts." + k);
    const wrong = rigProblem(P, N, c.look);
    if (wrong) return fail("parts." + wrong);
    // The animated frame is opt-in. Never enter its pose code with partial or aliased joints.
    if (P.shinR !== undefined || P.shinL !== undefined || c.look.frame === 2) {
      const used = new Set();
      const joint = (id, parent, ...skins) => {
        if (!node(id) || used.has(id) || N[id].parent !== parent) return false;
        used.add(id);
        return skins.every(k => geo(N[id].skins?.[k]));
      };
      if (!joint(P.torso, 0, "rest", "moving") || !joint(P.fringeBack, P.torso) ||
        !joint(P.loin, P.torso, "moving", "seated", "ground")) return fail("frame torso");
      for (const side of ["L", "R"]) {
        const leg = P["leg" + side], knee = P["knee" + side], shin = P["shin" + side], foot = P["foot" + side];
        if (!joint(leg, 0, "stand", "seated", "ground", "thigh") || !joint(shin, leg, "calf") ||
          !joint(foot, shin) || !joint(P["toes" + side], foot) ||
          !Array.isArray(knee) || knee.length !== 3 || !knee.every(id => joint(id, leg, "band")) ||
          !joint(P["fringe" + side], P.torso, "moving", "seated", "ground")) return fail("frame leg " + side);
      }
    }
    // The reptile selector describes a bounded rig using the same parent/leg references as any baked pet.
    for (let i = 0; i < N.length; i++) if (N[i].reptile) {
      const pet = N[i], children = (id) => N.filter((n) => n.parent === id);
      if (P.dog !== i || pet.legs?.length !== 4 || new Set(pet.legs).size !== 4 ||
        pet.scale.some((s) => s <= 0) || pet.quaternion || pet.rotation[0] || pet.rotation[2]) return fail("reptile root");
      const joint = (n) => n && !n.quaternion && n.rotation.every((r) => r === 0) && n.scale.every((s) => s === 1);
      const spine = pet.spine;
      if (spine && (!spine.every((id) => joint(N[id]) && !pet.legs.includes(id) && pet.tail !== id) ||
        N[spine[0]].parent !== i || N[spine[1]].parent !== i || N[spine[2]].parent !== spine[1])) return fail("reptile spine");
      for (const [index, id] of pet.legs.entries()) {
        const hip = N[id], knees = children(id), knee = knees[0], feet = knee && children(N.indexOf(knee)), foot = feet?.[0];
        if (hip.parent !== (spine ? spine[index < 2 ? 1 : 0] : i) || !joint(hip) || knees.length !== 1 || !joint(knee) || feet.length !== 1 || !joint(foot) ||
          !knee.position[2] || Math.min(Math.hypot(...knee.position), Math.hypot(...foot.position)) < 0.025) return fail("reptile limb");
      }
      if (pet.tail !== undefined) {
        if (N[pet.tail].parent !== (spine ? spine[0] : i) || pet.legs.includes(pet.tail)) return fail("reptile tail");
        let segment = N[pet.tail], count = 0;
        while (segment) {
          const next = children(N.indexOf(segment));
          if (!joint(segment) || ++count > 8 || next.length > 1) return fail("reptile tail");
          segment = next[0];
        }
      }
    }
    const b = data.build;
    if (!plain(b) || !only(b, ["modelled", "elbow", "back", "armScale", "fist", "hip", "headOffset", "headOpen", "headClosed", "portraitHead", "skins", "clubRest", "clubCarry", "tint", "gunHeadBounds", "height", "slim"])) return fail("build fields");
    if (typeof b.modelled !== "boolean" || !finite(b.hip) || !finite(b.headOffset)) return fail("build numbers");
    if (!(finite(b.height) && b.height > 0.5 && b.height < 2) || typeof b.slim !== "boolean") return fail("build height");
    if (!finite(b.back) || !(finite(b.armScale) && b.armScale > 0.1 && b.armScale < 10)) return fail("build.back or armScale");
    for (const k of ["elbow", "fist", "clubRest", "clubCarry", "gunHeadBounds"]) if (b[k] !== undefined && b[k] !== null && !measures(b[k])) return fail("build." + k);
    if (!has(b.elbow, ["y", "z", "length", "rest", "clear", "deltoid"])) return fail("build.elbow");
    if (!has(b.fist, ["palm", "span"]) || !numbers(b.fist.tip, 14)) return fail("build.fist");
    for (const k of ["clubRest", "clubCarry"]) if (!has(b[k], ["x", "z"]) || b[k].y !== undefined && !finite(b[k].y)) return fail("build." + k);
    if (!geo(b.headOpen) || !geo(b.headClosed) || !geo(b.portraitHead)) return fail("build heads");
    if (![b.hip, b.headOffset, b.back, b.elbow, b.fist, b.clubRest, b.clubCarry].every(near)) return fail("build measures");
    if (!plain(b.skins) || !only(b.skins, ["club", "gun"])) return fail("build.skins");
    for (const s of Object.values(b.skins)) if (!plain(s) || Object.keys(s).length > 16 || !Object.entries(s).every(([k, g]) => KEY.test(k) && geo(g))) return fail("build.skins");
    if (!geo(b.skins.club?.default) || !geo(b.skins.gun?.default)) return fail("build.skins");
    if (b.tint !== null && (!Array.isArray(b.tint) || b.tint.length > G.length || !b.tint.every((p) => Array.isArray(p) && p.length === 2 && geo(p[0]) && geo(p[1])))) return fail("build.tint");
    if (data.bare !== null && (!plain(data.bare) || !only(data.bare, ["headOpen", "headClosed", "portraitHead"]) || !["headOpen", "headClosed", "portraitHead"].every((k) => geo(data.bare[k])))) return fail("bare heads");
    return drawnProblem(data, budget, radius, corners, detail);
  };

  // ---- baking (page only) ----
  const bake = (template, bare, character, worn) => {
    const geos = new Map(), G = [], nodes = new Map(), N = [];
    const geoId = (g) => {
      if (!g) return undefined;
      let id = geos.get(g);
      if (id !== undefined) return id;
      if (!Array.isArray(g.verts) && !ArrayBuffer.isView(g.verts)) throw new Error("bake: no vertices");
      id = G.length; geos.set(g, id);
      const out = {}; G.push(out);
      // A packed mesh (compact-geometry.js) gives its faces as fresh plain records, which leave its own cache empty.
      const packed = BL.compactGeometry?.storageOf(g), faces = packed ? Array.from({ length: packed.count }, (_, i) => BL.compactGeometry.copyFace(g, i)) : g.faces, sizes = new Uint8Array(faces.length), colors = new Uint8Array(faces.length * 3), emissive = new Float64Array(faces.length);
      let count = 0, glow = false;
      faces.forEach((f, i) => { sizes[i] = f.i.length; count += f.i.length; colors.set(f.color, i * 3); emissive[i] = f.emissive === undefined ? -1 : f.emissive; if (f.emissive !== undefined) glow = true; });
      const index = new Uint32Array(count);
      let at = 0;
      for (const f of faces) for (const k of f.i) index[at++] = k;
      out.verts = toBase64(Float32Array.from(g.verts)); out.sizes = toBase64(sizes); out.index = toBase64(index); out.colors = toBase64(colors);
      if (glow) out.emissive = toBase64(emissive);
      if (g.normals) out.normals = toBase64(Float32Array.from(g.normals));
      if (g.voxel) out.voxel = Array.from(g.voxel);
      for (const k of [...GEO_NUMBERS, ...GEO_FLAGS]) if (g[k] !== undefined) out[k] = g[k];
      if (typeof g.pointing === "function") out.pointing = geoId(g.pointing());
      if (g.tinted) out.tinted = geoId(g.tinted);
      if (g.lines && g.lines.length) throw new Error("bake: line geometry is not part of the standard");
      return id;
    };
    const visit = (n, parent) => {
      const id = N.length, out = { parent, position: [n.position.x, n.position.y, n.position.z], rotation: [n.rotation.x, n.rotation.y, n.rotation.z], scale: [n.scale.x, n.scale.y, n.scale.z] };
      nodes.set(n, id); N.push(out);
      if (n.quaternion) out.quaternion = Array.from(n.quaternion);
      if (n.geometry) out.geometry = geoId(n.geometry);
      const defaults = BL.scene.createNode();
      // A number the builder leaves infinite (a magazine banana's pop time) is a starting value the restore puts back.
      for (const k of NODE_NUMBERS) if (Number.isFinite(n[k]) && n[k] !== defaults[k]) out[k] = n[k];
      for (const k of NODE_FLAGS) if (n[k] !== undefined && n[k] !== defaults[k]) out[k] = n[k];
      for (const k of NODE_OBJECTS) if (n[k] !== undefined) out[k] = JSON.parse(JSON.stringify(n[k]));
      if (n.skins) out.skins = Object.fromEntries(Object.entries(n.skins).map(([k, g]) => [k, geoId(g)]));
      for (const child of n.children) visit(child, id);
    };
    visit(template.root, -1);
    // References to other nodes, once every node has its number.
    for (const [n, id] of nodes) {
      if (n.spine) N[id].spine = n.spine.map((joint) => nodes.get(joint));
      if (n.legs) N[id].legs = n.legs.map((leg) => nodes.get(leg));
      if (n.tail) N[id].tail = nodes.get(n.tail);
    }
    const parts = {};
    for (const [k, v] of Object.entries(template.parts)) parts[k] = Array.isArray(v) ? v.map((n) => nodes.get(n)) : nodes.get(v);
    const copy = (v) => v === undefined || v === null ? v : JSON.parse(JSON.stringify(v, (k, x) => ArrayBuffer.isView(x) ? Array.from(x) : x));
    const skins = {};
    for (const [kind, set] of Object.entries(template.skins)) skins[kind] = Object.fromEntries(Object.entries(set).map(([k, g]) => [k, geoId(g)]));
    const build = { modelled: !!template.modelled, elbow: copy(template.elbow), back: template.back, armScale: template.armScale, fist: copy(template.fist),
      hip: template.hip, headOffset: template.headOffset, headOpen: geoId(template.headOpen), headClosed: geoId(template.headClosed),
      portraitHead: geoId(template.portraitHead), skins, clubRest: copy(template.clubRest), clubCarry: copy(template.clubCarry),
      tint: template.tint ? [...template.tint].map(([a, b]) => [geoId(a), geoId(b)]) : null, gunHeadBounds: copy(template.gunHeadBounds),
      // The height and build it was drawn at, which a worn height or body changes: what reads an Ooga's height (its hat,
      // its eyes, its seat) reads this one.
      height: template.traits.height, slim: !!template.traits.slim };
    for (const k of Object.keys(build)) if (build[k] === undefined) delete build[k];
    // A bare head the same as the ordinary one is the ordinary one's mesh, not a second copy.
    const same = (a, b) => a === b || (!!a && !!b && a.verts.length === b.verts.length && a.faces.length === b.faces.length
      && a.verts.every((v, i) => v === b.verts[i]) && a.faces.every((f, i) => f.emissive === b.faces[i].emissive && f.color.join() === b.faces[i].color.join() && f.i.join() === b.faces[i].i.join()));
    const bareOf = (k) => same(bare[k], template[k]) ? geoId(template[k]) : geoId(bare[k]);
    const bareHeads = bare ? { headOpen: bareOf("headOpen"), headClosed: bareOf("headClosed"), portraitHead: bareOf("portraitHead") } : null;
    const who = { handle: character.handle, joined: character.joined, lastCommit: character.lastCommit, look: copy(character.look || {}) };
    if (character.github) who.github = character.github;
    if (character.display) who.display = character.display;
    if (character.voice) who.voice = copy(character.voice);
    const out = { standard: STANDARD, body: BODY, character: who, hooks: HOOKS.filter((h) => character.dress && character.dress[h]),
      geometries: G, nodes: N, parts, build, bare: bareHeads };
    // Made from the cast's own file: what to make it again from (`reproducible`).
    if (character.source) out.made = { source: character.source, worn: copy(worn || {}) };
    return out;
  };

  // ---- restoring (page only): the template, as models.buildCaveman returns it ----
  const restore = (data, traits) => {
    const { createNode, addChild } = BL.scene;
    const G = data.geometries.map((x) => {
      const v = fromBase64(x.verts, Float32Array), sizes = fromBase64(x.sizes, Uint8Array), index = fromBase64(x.index, Uint32Array), colors = fromBase64(x.colors, Uint8Array);
      const emissive = x.emissive ? fromBase64(x.emissive, Float64Array) : null, faces = new Array(sizes.length);
      let at = 0;
      for (let f = 0; f < sizes.length; f++) {
        const face = { i: Array.from(index.subarray(at, at + sizes[f])), color: [colors[f * 3], colors[f * 3 + 1], colors[f * 3 + 2]] };
        if (emissive && emissive[f] !== -1) face.emissive = emissive[f];
        faces[f] = face; at += sizes[f];
      }
      const g = { verts: Array.from(v), faces, lines: [] };
      if (x.normals) g.normals = Array.from(fromBase64(x.normals, Float32Array));
      if (x.voxel) g.voxel = Float32Array.from(x.voxel);
      for (const k of [...GEO_NUMBERS, ...GEO_FLAGS]) if (x[k] !== undefined) g[k] = x[k];
      return g;
    });
    data.geometries.forEach((x, i) => {
      if (x.pointing !== undefined) { const hand = G[x.pointing]; G[i].pointing = () => hand; }
      if (x.tinted !== undefined) G[i].tinted = G[x.tinted];
    });
    const N = data.nodes.map((x) => {
      const n = createNode({ position: { x: x.position[0], y: x.position[1], z: x.position[2] }, rotation: { x: x.rotation[0], y: x.rotation[1], z: x.rotation[2] },
        scale: { x: x.scale[0], y: x.scale[1], z: x.scale[2] }, geometry: x.geometry === undefined ? null : G[x.geometry] });
      // Checked to be near unit length; made exactly so, since a longer one would stretch what it turns.
      if (x.quaternion) { const l = Math.hypot(...x.quaternion); n.quaternion = Float32Array.from(x.quaternion, (q) => q / l); }
      for (const k of [...NODE_NUMBERS, ...NODE_FLAGS]) if (x[k] !== undefined) n[k] = x[k];
      for (const k of NODE_OBJECTS) if (x[k] !== undefined) n[k] = JSON.parse(JSON.stringify(x[k]));
      if (x.skins) n.skins = Object.fromEntries(Object.entries(x.skins).map(([k, g]) => [k, G[g]]));
      return n;
    });
    data.nodes.forEach((x, i) => {
      if (x.parent >= 0) addChild(N[x.parent], N[i]);
      if (x.spine) N[i].spine = x.spine.map((id) => N[id]);
      if (x.legs) N[i].legs = x.legs.map((l) => N[l]);
      if (x.tail !== undefined) N[i].tail = N[x.tail];
    });
    const parts = {};
    for (const [k, v] of Object.entries(data.parts)) parts[k] = Array.isArray(v) ? v.map((i) => N[i]) : N[v];
    for (const round of parts.gunBananas || []) if (round.ammoPopAt === undefined) round.ammoPopAt = -Infinity;
    const b = data.build, skins = { club: {}, gun: {} };
    for (const kind of ["club", "gun"]) for (const [k, g] of Object.entries(b.skins[kind] || {})) skins[kind][k] = G[g];
    let tint = null;
    if (b.tint) { tint = new Map(); for (const [x, y] of b.tint) tint.set(G[x], G[y]); }
    const fist = b.fist ? { ...b.fist, ...(b.fist.tip ? { tip: Float64Array.from(b.fist.tip) } : null) } : b.fist;
    const bare = data.bare ? { headOpen: G[data.bare.headOpen], headClosed: G[data.bare.headClosed], portraitHead: G[data.bare.portraitHead] } : null;
    if (b.height !== undefined) traits = { ...traits, height: b.height, slim: b.slim };
    return { root: N[0], parts, traits, modelled: b.modelled, elbow: b.elbow, back: b.back, armScale: b.armScale, fist, hip: b.hip, headOffset: b.headOffset,
      headOpen: G[b.headOpen], headClosed: G[b.headClosed], portraitHead: G[b.portraitHead], skins, clubRest: b.clubRest, clubCarry: b.clubCarry, tint,
      // The head's bounds come from the scene's own cache, as the builder takes them.
      gunHeadBounds: BL.scene.boundsOf(G[b.headOpen]), baked: true, bare };
  };

  // The registry row a baked file stands for: its character with the hooks it was baked from, by name only.
  // `digest`, the SHA-256 of its JSON, is what the Worker publishes it under (character-live.js compares it).
  const entry = (data, digest) => ({ ...data.character, dress: Object.freeze(Object.fromEntries(data.hooks.map((h) => [h, true]))), baked: data, ...(digest ? { digest } : null) });

  // Hosted pages stage baked revisions under /art/ so main.js stays lean: keep the coded rig ready for frame 1,
  // record the digest only once the data is validated and applied, ask character-live to retry on failure,
  // and drop replies that were withdrawn or superseded while in flight.
  const publishDeferred = (handle, url, digest) => {
    const c = BL.characters && BL.characters.get(handle);
    if (!c || typeof fetch !== "function") return;
    const retry = () => {
      const live = BL.characters.get(handle);
      if (live && live.digest !== digest && BL.characterLive && BL.characterLive.started && BL.characterLive.accepts(handle, digest)) {
        BL.characterLive.retryDeferred(handle, digest);
      }
    };
    read(url.replace(/json$/, "pack"), url)
      .then((data) => {
        if (validate(data)) { retry(); return; }
        const live = BL.characters.get(handle);
        if (!live || live.digest === digest) return;
        if (BL.characterLive && !BL.characterLive.accepts(handle, digest)) return;
        BL.characters.publish(entry(data, digest));
        if (BL.models && BL.models.forgetBaked) BL.models.forgetBaked(live.handle);
        if (BL.characterLive && BL.characterLive.notify) BL.characterLive.notify(live.handle);
      })
      .catch(retry);
  };

  BL.characterBaked = Object.freeze({ STANDARD, BODY, LIMITS, JOIN_LIMITS, HOOKS, validate, bake, restore, pack, unpack, read, entry, reproducible, publishDeferred });
})();
