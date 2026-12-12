// The Observatory's central projector leaves the entire brass walking ring clear.
(() => {
  "use strict";
  const BL = window.BL;
  const plan = (K, L) => {
    K.wallColor("#101d30");
    K.render({ sky: [0.12, 0.19, 0.32], ground: [0.045, 0.06, 0.1], ambientFloor: 0.26, bloomStrength: 0.8 });
    K.dome((ctx, D) => D.sky(ctx, [[90, "#010510"], [48, "#041329"], [18, "#092743"], [0, "#0a1728"]]));
    K.floor((ctx, F) => {
      F.tiles("#101d2e", "#102034");
      F.ring(4.12, 5.38);
      F.path(0, L.doorZ, 0, 5.38);
    });
    K.solid({ x: 0, z: 0, r: 1.7 });
    K.light(0, 2.4, 0, 7, 0.12, 0.57, 1);
    K.light(0, 3.4, 2.5, 5, 0.96, 0.82, 0.65);
    K.light(0, 4, 8, 9, 0.38, 0.3, 0.19);
    K.light(0, 5, -6, 12, 0.15, 0.26, 0.45);
  };
  BL.timechainRoomKinds.observatory = { plan };
})();
