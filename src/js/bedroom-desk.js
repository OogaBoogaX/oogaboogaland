// The pilot's low walnut table. The lip and the grain follow the same rounded outline.
// +x faces the visitor. The flat surface stays just below the laptop's feet.
(() => {
  "use strict";
  const BL = window.BL;
  const { geometry, pushVert, face, noShadow, cached } = BL.models;
  const { hexToRgb } = BL.math;
  const height = .56, bevel = .022;

  // Sweep across the two round ends and the shallow scoop at the front.
  const outline = (inset, row) => {
    const radius = .19 - inset;
    const end = (sign, i) => {
      const a = i * Math.PI / 12, x = .23 + radius * Math.cos(a);
      row(-x, x, sign * (.58 + radius * Math.sin(a)));
    };
    for (let i = 6; i >= 0; i--) end(-1, i);
    for (let i = -4; i <= 4; i++) {
      const bend = .5 + .5 * Math.cos(i * Math.PI / 5);
      row(-.42 + inset, .42 - inset - .022 * bend, i * .116);
    }
    for (let i = 0; i <= 6; i++) end(1, i);
  };

  // Long fibres wrap around two knots. Draw once in the tabletop's own plane.
  const top = cached(() => {
    const canvas = document.createElement("canvas");
    const w = canvas.width = 288, h = canvas.height = 864;
    const g = canvas.getContext("2d"), rand = BL.math.mulberry32(1796);
    const base = g.createLinearGradient(0, 0, w, 0);
    for (const [at, tone] of [[0, "#422118"], [.21, "#6a3622"], [.38, "#51281c"],
      [.67, "#713b26"], [.89, "#55291a"], [1, "#79452c"]]) base.addColorStop(at, tone);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const grain = (x, y) => x + 3 * Math.sin(.012 * y + .025 * x) + 2 * Math.sin(.025 * y - .014 * x)
      + 220 * (x - 79) / (85 + (x - 79) ** 2 + .073 * (y - 119) ** 2)
      + 126 * (x - 200) / (57 + (x - 200) ** 2 + .09 * (y - 762) ** 2);
    for (let i = 0; i < 840; i++) {
      const x = rand() * (w + 24) - 12, start = rand() * (h + 420) - 420;
      g.strokeStyle = rand() < .55 ? "rgba(33,12,7,.27)" : "rgba(239,156,90,.16)";
      g.lineWidth = i < 65 ? 2 + 4 * rand() : .25 + rand();
      g.beginPath();
      for (let y = start; y <= start + 420; y += 6) g.lineTo(grain(x, y) + .55 * rand(), y);
      g.stroke();
    }
    // A soft contact shadow grounds the computer on the polished wood.
    g.shadowColor = "rgba(26,9,4,.75)";
    g.shadowBlur = 10;
    g.fillStyle = "#28140f";
    g.fillRect(34, 234, 234, 396);
    const geo = noShadow(geometry()), white = [255, 255, 255];
    outline(bevel, (left, right, z) => {
      const i = pushVert(geo, left, -z, 0);
      pushVert(geo, right, -z, 0);
      if (i) face(geo, [i, i + 1, i - 1, i - 2], white, { emissive: .21 });
    });
    geo.imageSurface = { canvas, version: 1, rect: [-.42, -.77, .84, 1.54], smooth: true };
    geo.chrome = -.25;
    return geo;
  });

  const frame = cached(() => {
    const geo = noShadow(geometry());
    // Join successive horizontal contours. A fine maple line follows the rolled edge.
    const join = (lower, upper, color) => {
      const tone = hexToRgb(color);
      for (let i = 0; i < lower.length; i++) {
        const j = (i + 1) % lower.length;
        face(geo, [lower[i], upper[i], upper[j], lower[j]], tone, { emissive: .14 });
      }
    };
    let last;
    for (const [y, inset, color] of [[.755, .105], [.798, .085, "#492319"], [.812, .05, "#321713"],
      [.83, .012, "#58301f"], [.845, .003, "#75442d"], [.859, 0, "#482317"],
      [.865, 0, "#ce8b50"], [.892, 0, "#602e1e"], [.905, .006, "#985b36"], [.91, bevel, "#825035"]]) {
      const front = [], back = [];
      outline(inset, (left, right, z) => {
        back.push(pushVert(geo, left, y, z));
        front.push(pushVert(geo, right, y, z));
      });
      if (!last) for (let i = 1; i < front.length; i++)
        face(geo, [back[i - 1], front[i - 1], front[i], back[i]], [57, 29, 20], { emissive: .12 });
      const rim = front.concat(back.reverse());
      if (last) join(last, rim, color);
      last = rim;
    }
    // Bow each leg outward at the shoulder, then taper into a brass foot.
    const leg = [[0, .037, .294, 1.026], [.014, .046, .294, 1.026, "#815022"],
      [.055, .041, .29, 1.02, "#c28b50"], [.066, .042, .289, 1.018, "#6a371e"],
      [.17, .035, .265, .985, "#492015"], [.31, .037, .247, .96, "#512618"],
      [.47, .048, .253, .966, "#5b2d1d"], [.61, .067, .285, 1.002, "#603320"],
      [.70, .078, .294, 1.018, "#713d26"], [.758, .076, .276, .998, "#613120"],
      [.826, .064, .25, .972, "#482319"]];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      last = null;
      for (const [y, r, x, z, color] of leg) {
        const ring = [];
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          ring.push(pushVert(geo, sx * x + r * Math.cos(a), y, sz * z * .55 + r * Math.sin(a)));
        }
        if (last) join(last, ring, color);
        else face(geo, ring, [65, 34, 17]);
        last = ring;
      }
    }
    // Shorten the legs while retaining the rolled edge and inlay.
    const v = geo.verts;
    for (let i = 1; i < v.length; i += 3) {
      if (v[i] <= .758) v[i] *= (height - .152) / .758;
      else v[i] -= .91 - height;
    }
    geo.chrome = -.16;
    return geo;
  });
  const build = picture => {
    const desk = picture(frame(), 0, 0, 0, 0);
    picture(top(), 0, height, 0, 0, -Math.PI / 2, desk);
    return desk;
  };
  BL.bedroomDesk = { build, height };
})();
