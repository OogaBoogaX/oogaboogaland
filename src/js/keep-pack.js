// Valhodl's scenery kept small in memory: its meshes are over a million faces, each a small object of its own, which
// the built land holds for as long as the page lives. What keep-snapshot.js restores arrives packed. `start(root)`,
// once a scene has entered, takes every other still mesh in its graph of more than `LEAST` faces and packs it in place
// (compact-geometry.js: typed columns, read by the renderers, the pickers and `merge` alike), one an idle moment (a
// short timeout in Safari, which has no idle callback), after keep-snapshot.js has read what it stores.
// `stop()` in `leave`. A packed mesh stays packed (the land's builders keep it across visits), so a later visit packs
// only what is new. Off with `?compactGeometry=0`, as every packing is.
(() => {
  "use strict";
  const BL = window.BL;
  const LEAST = 500;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 30));
  let run = 0;
  const stop = () => { run++; };
  const start = (root) => {
    const C = BL.compactGeometry, mine = ++run;
    if (!C || !C.enabled) return;
    let todo = null;
    const gather = (node, seen) => {
      const g = node.geometry;
      // A mesh that changes as it is drawn, or one of a character's (the crew's own systems read those), stays plain.
      if (g && g.faces && g.faces.length > LEAST && !g.dynamic && !g.characterPart && !C.storageOf(g)) seen.add(g);
      for (const c of node.children) gather(c, seen);
      return seen;
    };
    const next = () => {
      if (mine !== run) return;
      if (BL.keepSnapshot.busy) { setTimeout(next, 1000); return; }
      if (!todo) todo = [...gather(root, new Set())];
      const g = todo.pop();
      if (!g) return;
      C.pack(g, { immutable: true, renderOnly: true });
      idle(next);
    };
    idle(next);
  };
  BL.keepPack = { start, stop };
})();
