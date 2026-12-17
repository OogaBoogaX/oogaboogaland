// What the Ember Den lets a touch device's renderer step over in one test (`renderOpts.viewGroups`, WebGL2). The casino
// shows some six thousand objects, each placed and tested every frame wherever the visitor looks, and a phone's
// processor spends most of its frame on that. Here the hall's fixtures are gathered by the part of the hall they stand
// in, and each table, guest and the station beyond the glass is one group: out of view, the renderer skips it whole.
// Picking, sound and play read the same nodes as ever; `visible` is put back before the frame is drawn.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, mat4 = BL.math.mat4;
  // Metres: a cell of the hall and of the land outside, the slack round anything that may stir in place, the widest guest, and the east
  // glass.
  const CELL = 14, LAND = 60, SLACK = 1, REACH = 5, FEW = 6, EDGE = 32;
  const P = new Float32Array(4);
  /** The box and count of every mesh under `node`, hidden ones included, or null where a mesh's bounds cannot tell
   * (unless `loose`: a table's chips lie on it). */
  const measure = (node, parent, out, loose) => {
    const unknown = node.instanceData || node.geometry?.dynamic || node.beforeWorld;
    if (unknown && !loose) return null;
    S.updateLocal(node); mat4.multiply(node.world, parent, node.local);
    if (node.geometry && !unknown) {
      const b = S.boundsOf(node.geometry); out.count++;
      if (b.radius >= 0) for (let i = 0; i < 8; i++) {
        mat4.transformPoint4(P, node.world, i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]);
        for (let k = 0; k < 3; k++) { out.box[k] = Math.min(out.box[k], P[k]); out.box[k + 3] = Math.max(out.box[k + 3], P[k]); }
      }
    }
    for (const child of node.children) if (!measure(child, node.world, out, loose)) return null;
    return out;
  };
  const sized = (node, loose = false) => {
    const out = measure(node, node.parent.world, { box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], count: 0 }, loose);
    return out && out.count ? out : null;
  };
  const wider = (box, by) => { for (let k = 0; k < 3; k++) { box[k] -= by; box[k + 3] += by; } return box; };
  const place = (cells, node, m, cell) => {
    const b = m.box, key = Math.floor((b[0] + b[3]) / 2 / cell) + "," + Math.floor((b[2] + b[5]) / 2 / cell), c = cells.get(key);
    if (!c) { cells.set(key, { nodes: [node], box: b, still: true, placed: false, count: m.count }); return; }
    c.nodes.push(node); c.count += m.count;
    for (let k = 0; k < 3; k++) { c.box[k] = Math.min(c.box[k], b[k]); c.box[k + 3] = Math.max(c.box[k + 3], b[k + 3]); }
  };
  const create = ({ fixtures, tables, guests, hall }) => {
    // The whole hall and the whole valley outside it, for an eye under the sea.
    const above = { nodes: [hall], box: null, radius: Infinity, hidden: false, still: false, placed: false };
    const valley = { nodes: [], box: null, radius: Infinity, hidden: false, still: false, placed: false };
    const groups = [above], cells = new Map();
    // A wide or mixed fixture is taken apart, so each piece goes with its own part of the hall. A body that poses itself
    // before its matrices are read (`beforeWorld`: a dealer, cashier or guard) is no fixture: it moves.
    const gather = node => {
      if (node.beforeWorld) return;
      const m = sized(node), wide = m && Math.max(m.box[3] - m.box[0], m.box[5] - m.box[2]) > CELL * 1.5;
      if ((!m || wide) && node.children.length) { for (const child of node.children) gather(child); return; }
      if (!m || wide) return;
      place(cells, node, m, CELL);
    };
    for (const node of fixtures) gather(node);
    for (const cell of cells.values()) if (cell.count >= FEW) { wider(cell.box, SLACK); groups.push(cell); }
    for (const node of tables) { const m = sized(node, true); if (m) groups.push({ nodes: [node], box: wider(m.box, SLACK), still: false, placed: false }); }
    const fixed = groups.length;
    let size = -1, station = null;
    return {
      groups,
      /** Once a frame: guests come and go, and the station is built after the hall (`root`, trains running along z).
       * `noHall` and `noValley` say the sea or the ice covers them. */
      update(root, noHall, noValley) {
        above.hidden = noHall; valley.hidden = noValley;
        if (size === guests.children.length && station === root) return;
        size = guests.children.length; station = root; groups.length = fixed;
        for (const node of guests.children) {
          const m = sized(node); if (!m) continue;
          const w = node.world, b = m.box;
          const radius = Math.hypot(Math.max(b[3] - w[12], w[12] - b[0]), Math.max(b[4] - w[13], w[13] - b[1]), Math.max(b[5] - w[14], w[14] - b[2])) + SLACK;
          if (radius < REACH) groups.push({ nodes: [node], box: null, radius, still: false, placed: false });
        }
        if (root) {
          valley.nodes[0] = root; groups.push(valley);
          // The land round the station reaches back past the hall, so it goes by wide cells of its own.
          S.updateLocal(root); mat4.multiply(root.world, root.parent.world, root.local);
          const beyond = [], land = new Map(); let x = Infinity;
          for (const child of root.children) {
            const m = sized(child); if (!m) continue;
            if (m.box[0] > EDGE) { beyond.push(child); x = Math.min(x, m.box[0]); } else place(land, child, m, LAND);
          }
          for (const cell of land.values()) if (cell.count >= FEW) { wider(cell.box, LAND / 10); cell.still = false; groups.push(cell); }
          if (beyond.length) groups.push({ nodes: beyond, box: [x - SLACK, -1e4, -1e4, 1e4, 1e4, 1e4], still: false, placed: false });
        }
      }
    };
  };
  BL.pokerViewGroups = { create };
})();
