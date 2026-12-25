// Detached Den in the editor's floor frame. Only the live hub owns the
// board subscription, moving targets, sleep anchor and doorway contacts.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild } = BL.scene;
  const build = function* (room, slice) {
    const D = BL.headquartersDen;
    D.fit(room);
    const baked = yield* D.build.steps(slice), shell = yield* BL.headquartersDenShell.build.steps(slice);
    const bed = yield* BL.headquartersModels.mattressSteps(room, slice);
    const group = createNode();
    const part = (geometry, rotation = { x: 0, y: 0, z: 0 }) => {
      const node = createNode({ geometry, rotation });
      addChild(group, node);
      return node;
    };
    const walls = shell.walls.map(wall => part(wall.geometry, wall.rotation));
    const corners = shell.cutaway.corners.map(corner => part(corner.geometry));
    const arch = part(shell.cutaway.arch), sill = part(shell.cutaway.sill);
    part(shell.floor.geometry, shell.floor.rotation);
    const mattress = part(bed);
    mattress.rotation.y = Math.PI;
    mattress.position.x = BL.roomPlacement.home.bed.x;
    mattress.position.z = BL.roomPlacement.home.bed.z;
    const den = D.furnish(group, baked, shell, D.curtainAt(room));
    const doors = part(shell.doors(den.curtain));
    const pose = D.turtleAt(0, { yaw: 0 });
    den.turtle.position.x = pose.x;
    den.turtle.position.z = pose.z;
    den.turtle.rotation.y = pose.yaw;
    const view = (c, s) => {
      walls[0].visible = s < 0;
      walls[1].visible = s > 0;
      walls[2].visible = sill.visible = c >= 0;
      walls[3].visible = arch.visible = c < 0;
      for (let i = 0; i < corners.length; i++) {
        const { sx, sz } = shell.cutaway.corners[i];
        corners[i].visible = sx * s <= 0 && sz * c >= 0;
      }
      doors.visible = den.rod.visible = den.flags.visible = c < 0;
      for (const strand of den.strands) strand.node.visible = c < 0;
    };
    return { group, view };
  };
  BL.denPreview = async (root, room, signal) => {
    const slice = { work: 0, budget: 4, until: 0 };
    const { group, view } = await BL.buildTasks.run(build(room, slice), "hub", signal);
    signal.throwIfAborted();
    addChild(root, group);
    return view;
  };
})();
