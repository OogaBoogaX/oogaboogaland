// The hub still registers first. Each single-scene implementation fills its existing shell when requested.
// A game still being built is listed in WIP as well as carrying `wip: true` in its definition: the director drops
// wip scenes at boot, before a hosted page has fetched a single definition.
(() => {
  "use strict";
  const WIP = ["chess"];
  for (const id of ["lab", "factory", "hangar", "arcade", "race", "drop", "mine", "orbit", "studio", "block", "raid", "poker", "keep", "cleanroom", "bifrost", "deep", "chess"]) window.BL.deferred.scene(id, null, WIP.includes(id));
  window.BL.deferred.scene("dsb", null, WIP.includes("dsb"), "dsb");
  // The Keep's halls share its chunk, and open whenever it does (`wipOf`).
  window.BL.deferred.scene("keephalls", null, WIP.includes("keep"), "keep-scene").wipOf = "keep";
  // Every game in the arcade's hall but a stage cabinet: the carnival machines and each mezzanine cabinet's retro game,
  // read as scene-carnival.js reads them, all filled by its one chunk.
  const AM = window.BL.arcadeModels;
  for (const id of ["skee", "hoops", "shy", "claw", "hockey", "billiards", "darts", "pinball", "ride", ...AM.CABINETS.filter((c) => c.retro >= 0).map((c) => AM.RETRO[c.retro].id)]) window.BL.deferred.scene(id, null, false, "carnival-scene");
})();
