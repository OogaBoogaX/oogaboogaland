// ₿TCU's survey in metres. North is -z. Paths, collision and the Map all read the same plan.
(() => {
  "use strict";
  const BL = window.BL;
  const bounds = { minX: -900, minZ: -600, maxX: 900, maxZ: 600 };
  const bridges = [[360, 300], [650, 10]];
  // Sites are axis-aligned. A zero height is a lawn held for expansion.
  const sites = [
    ["Great Library", 0, -25, 134, 76, 31],
    ["Gambit Hall", 120, 4, 60, 84, 23],
    ["Economics", -164, 57, 72, 50, 17],
    ["Physics", -164, 138, 72, 50, 21],
    ["Medicine", -164, 219, 72, 50, 17],
    ["College Hall", -202, 138, 16, 212, 13],
    ["West reserve", -166, -164, 148, 116, 0],
    ["North reserve", 116, -192, 172, 116, 0],
    ["East reserve", 315, 44, 146, 94, 0],
    ["West dorms", 305, -164, 86, 60, 15],
    ["East dorms", 433, -164, 86, 60, 15],
    ["Climbing gym", 560, -180, 64, 76, 19],
    ["Bookstore", 464, 349, 38, 36, 10],
    ["Café", 517, 349, 40, 36, 9],
    ["Restaurant", 575, 349, 48, 36, 13],
    ["Pub", 634, 349, 42, 36, 11],
    ["Inn", 697, 349, 54, 36, 16],
    ["Town houses", 494, 438, 62, 44, 12],
    ["Town houses", 590, 438, 54, 44, 10],
    ["Town houses", 682, 438, 68, 44, 13]
  ];
  const destinations = {
    gate: ["South Gate", 0, 278, 75], quad: ["Founders’ Quad", 0, 160, 185],
    fountain: ["Quad fountain", 0, 153, 21],
    library: ["Great Library", 0, 23, 140], gambit: ["Gambit Hall", 120, 57, 108],
    college: ["College Hall", -114, 138, 175], ridge: ["North Ridge", 0, -484, 285],
    golf: ["Golf valley", -523, -52, 565], meadow: ["Disc golf meadow", -402, 354, 245],
    dorms: ["Residence green", 365, -111, 198], gym: ["Climbing gym", 560, -118, 146],
    tennis: ["Tennis courts", 660, -118, 145], stadium: ["Stadium bowl", 540, -370, 340],
    bridge: ["College Bridge", 360, 300, 156], town: ["High Street", 552, 391, 236]
  };
  // The west valley's nine fairway corridors. From each tee, through a bend, to its green.
  const fairways = [
    [-332, -40, -344, -188, -423, -315], [-473, -337, -480, -243, -431, -160],
    [-489, -126, -587, -237, -546, -354], [-611, -356, -739, -320, -698, -167],
    [-772, -258, -835, -110, -796, 6], [-706, -80, -663, 51, -752, 190],
    [-672, 227, -585, 135, -575, -16], [-525, -67, -482, 48, -531, 191],
    [-445, 173, -369, 97, -393, -57]
  ];
  const paths = [];
  const path = (width, ...points) => {
    for (let i = 2; i < points.length; i += 2) {
      const x = points[i - 2], z = points[i - 1], dx = points[i] - x, dz = points[i + 1] - z;
      const length = Math.hypot(dx, dz);
      paths.push({ x, z, length, ux: dx / length, uz: dz / length, width });
    }
  };
  // Stone walks, including the four diagonals round the fountain.
  path(10, 0, 302, 0, 138, 0, 13);
  path(7, -128, 138, 120, 138, 225, 182, 300, 240, 420, 360, 451, 391, 759, 391);
  path(7, -110, 46, 120, 46, 120, 235, -110, 235, -110, 46);
  path(6, -110, 235, 0, 138, 120, 46);
  path(6, -110, 46, 0, 138, 120, 235);
  path(6, 0, 235, 120, 46);
  path(7, -18, 130, -8, 120, 8, 120, 18, 130, 18, 146, 8, 156, -8, 156, -18, 146, -18, 130);
  path(6, 0, 278, 158, 308, 225, 182);
  for (const z of [57, 219]) path(5, -128, z, -110, z);
  for (const z of [97.5, 178.5]) {
    path(4, -188, z, -110, z);
    path(4, -183, z, -183, z - 9, -133, z - 9, -133, z + 9, -183, z + 9, -183, z);
  }
  // Russet cycle loop joins both bridges and passes outside the academic core.
  path(8, 0, 278, -186, 305, -253, 243, -253, -46, -83, -84, 194, -84, 365, -111,
    501, -111, 560, -118, 578, -62, 717, 77, 761, 224, 759, 391, 705, 501, 449, 491, 451, 391);
  path(8, 120, 46, 194, 46, 194, -84);
  path(8, 194, 46, 225, 182, 414, 127, 501, -111);
  path(7, 560, -118, 710, -118);
  path(6, 501, -111, 500, -226, 540, -280, 540, -370);
  path(5, 365, -111, 365, -231, 433, -231, 500, -226);
  // Trails up the ridge, round the golf valley and through the disc golf meadow.
  path(4, -83, -84, -62, -258, -176, -359, 0, -484, 209, -413, 290, -278, 365, -231);
  path(4, -253, -46, -332, -40, -370, -130, -523, -52, -615, 20, -629, 237, -402, 354, -186, 305);
  path(4, -253, 243, -402, 354, -494, 467, -330, 500, -248, 431, -253, 243);
  const distance2 = (x, z, p) => {
    const dx = x - p.x, dz = z - p.z;
    const along = Math.max(0, Math.min(p.length, dx * p.ux + dz * p.uz));
    return (dx - along * p.ux) ** 2 + (dz - along * p.uz) ** 2;
  };
  const isPath = (x, z, margin = 0) => {
    for (const p of paths) if (distance2(x, z, p) <= (p.width / 2 + margin) ** 2) return true;
    return false;
  };
  BL.btcuLayout = { bounds, bridges, sites, destinations, fairways, paths, isPath };
})();
