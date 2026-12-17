// The Ember Den's floors on a touch device's GPU. The casino, the aquarium's rooms and its ocean are one scene, so each
// stayed uploaded once seen and a phone carried all three until its browser reloaded the page. Here a floor out of sight
// and away from its lifts for REST_SECONDS gives up its GPU records (never its meshes, seats or collision), and takes
// them back a few milliseconds a frame as the visitor nears the lifts. One shown sooner (a fall down the jetpack shaft)
// is uploaded by the renderer as it draws, as any new mesh is.
(() => {
  "use strict";
  const BL = window.BL;
  const REST_SECONDS = 3, WARM_MS = 5;
  /** `floors`: { key: roots }, the roots listed under their own floor; `rest` names the floor that is everything else
   * hidden. Null roots never rest. */
  const create = (renderer, root, floors, rest) => {
    const all = Object.keys(floors).map(key => ({ key, roots: floors[key], away: 0, resting: false, asleep: [], warm: null }));
    all.push({ key: rest, roots: null, away: 0, resting: false, asleep: [], warm: null });
    const named = new Map();
    for (const floor of all) if (floor.roots) for (const node of floor.roots) named.set(node, floor);
    const settle = floor => {
      const kept = new Set(), hidden = new Set();
      // Meshes are shared between floors: whatever is shown, or belongs to another floor, stays.
      const walk = (node, shown, owner) => {
        owner = named.get(node) || owner; shown = shown && node.visible;
        if (node.geometry) (shown || owner !== floor ? kept : hidden).add(node.geometry);
        for (const child of node.children) walk(child, shown, owner);
      };
      walk(root, true, all[all.length - 1]);
      for (const geometry of [...renderer.geometryRecords()]) if (hidden.has(geometry) && !kept.has(geometry)) {
        floor.asleep.push(geometry); renderer.releaseGeometry(geometry);
      }
    };
    const warming = function* (floor) {
      const slice = { budget: WARM_MS, until: performance.now() + WARM_MS, work: 0 };
      while (floor.asleep.length) {
        const geometry = floor.asleep.pop();
        yield* renderer.prepareGeometrySteps(geometry, slice);
        renderer.prepareGeometry(geometry, true);
        yield* BL.buildTasks.pause(slice);
      }
    };
    return {
      /** Once a frame for each floor: whether it is `shown`, and whether the visitor is `near` a way to it. */
      update(key, dt, shown, near) {
        let floor = all[0];
        for (let i = 1; floor.key !== key; i++) floor = all[i];
        if (!shown && !near) {
          floor.away += dt;
          if (floor.resting || floor.away < REST_SECONDS) return;
          // A refill cut short leaves its list: what it had uploaded joins it again.
          floor.resting = true; floor.warm = null; settle(floor);
          return;
        }
        floor.away = 0; floor.resting = false;
        if (shown) { floor.asleep.length = 0; floor.warm = null; return; }
        if (!floor.warm && floor.asleep.length) floor.warm = warming(floor);
        if (floor.warm && BL.models.withScope("poker", step, floor.warm)) floor.warm = null;
      },
      asleep: key => all.find(floor => floor.key === key).asleep.length
    };
  };
  const step = steps => steps.next().done;
  BL.pokerFloorMemory = Object.freeze({ create, REST_SECONDS });
})();
