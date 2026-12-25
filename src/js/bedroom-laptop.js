// A writing-desk attachment. The editor moves the whole worktop, including
// the image surface. A detached preview only ever paints the idle picture.
(() => {
  "use strict";
  const BL = window.BL;
  const { box, cached, face, geometry, lathe, merge, moved, noShadow, prism, pushVert, turnedX, turnedZ } = BL.models;
  const width = 1.104, height = width * 9 / 16;

  // Pixel sunset over the island. The same canvas takes decoded tab frames.
  const sunset = (g, w, h) => {
    g.save();
    g.scale(w / 160, h / 90);
    const rect = (color, x, y, a, b) => { g.fillStyle = color; g.fillRect(x, y, a, b); };
    const sky = g.createLinearGradient(0, 0, 0, 90);
    for (const [at, color] of [[0, "#302659"], [.28, "#b04887"], [.57, "#ff8055"],
      [.68, "#ffcd77"], [.69, "#f45869"], [1, "#2a2454"]]) sky.addColorStop(at, color);
    rect(sky, 0, 0, 160, 90);
    for (let i = 0; i < 38; i++) rect("#ffdfa3", (i * 71) % 160, (i * 37) % 28, 1, 1);
    for (let y = -18; y <= 16; y++) {
      const r = Math.round(Math.sqrt(324 - y * y));
      if (y < 6 || y % 4) rect("#fff0a6", 100 - r, 43 + y, 2 * r, 1);
    }
    for (let i = 0; i < 32; i++) rect("#ffbc75", 82 + (i * 17) % 29, 63 + i % 22, 2 + i % 9, 1);
    for (let x = 0; x < 160; x += 2) {
      const far = Math.floor(55 + 4 * Math.sin(x * .13) + 3 * Math.cos(x * .19));
      if (x < 78 || x > 121) rect("#903e78", x, far, 2, 63 - far);
      const coast = Math.min(89, Math.floor(65 + x * .29 - 11 * Math.sin(x * .055)));
      rect("#211b40", x, coast, 2, 90 - coast);
      if (x > 110) rect("#211b40", x, 91 - Math.floor((x - 110) * .67), 2, 34);
    }
    for (const [x, y] of [[37, 24], [135, 47]]) {
      for (let j = 0; j < 44; j++) rect("#161731", x - Math.floor(7 * Math.sin(j * .06)), y + j, 4, 1);
      for (const d of [-1, 1]) for (let i = 0; i < 23; i++) {
        rect("#161731", x + d * i, y + Math.floor(i * (i - 16) / 13), 3, 5);
        rect("#161731", x + d * i, y + Math.floor(i * (i - 31) / 18), 3, 4);
      }
    }
    g.restore();
  };

  // Notebook coordinates face +z. Cut the metal, glass and trackpad from
  // rounded outlines, keeping the rectangular image inside the corner arcs.
  const rounded = (w, h, r, depth, color) => {
    const outline = [];
    for (let k = 0; k < 4; k++) {
      const x = (k === 0 || k === 3 ? 1 : -1) * (w / 2 - r);
      const y = (k < 2 ? 1 : -1) * (h / 2 - r);
      for (let j = 0; j <= 4; j++) {
        const a = (4 * k + j) * Math.PI / 8;
        outline.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
      }
    }
    return prism(outline, depth, color, .17);
  };

  // One mipmapped sheet for the legends on the raised keycaps. Both
  // the cap sides and the printed faces use the same staggered layout.
  const keys = parts => {
    const caps = noShadow(geometry()), canvas = document.createElement("canvas");
    canvas.width = 960; canvas.height = 336;
    const g = canvas.getContext("2d"), white = [255, 255, 255];
    g.textAlign = "center"; g.textBaseline = "middle";
    const row = (y, h, labels, first = 1, last = 1, space = 1) => {
      let x = 0;
      for (let i = 0; i < labels.length; i++) {
        const label = labels[i], units = !i ? first : i === labels.length - 1 ? last : label === " " ? space : 1;
        const w = units * 64 - 6, l = x + 3, t = y + 3, b = t + h - 6;
        const grad = g.createLinearGradient(0, t, 0, b);
        grad.addColorStop(0, "#424855"); grad.addColorStop(1, "#1b202a");
        g.fillStyle = "#11141c"; g.fillRect(l, t, w, b - t);
        g.fillStyle = grad; g.beginPath(); g.roundRect(l + 1, t + 1, w - 2, b - t - 3, 6); g.fill();
        g.fillStyle = "#eef3fa";
        g.font = (label.length > 1 || !y ? "14px" : "19px") + " system-ui";
        g.fillText(label, l + w / 2, (t + b) / 2, w - 4);
        const left = (l - 480) / 1000, right = left + w / 1000;
        const top = (168 - t) / 1000, bottom = (168 - b) / 1000;
        const n = pushVert(caps, left, bottom, 0);
        pushVert(caps, right, bottom, 0); pushVert(caps, right, top, 0); pushVert(caps, left, top, 0);
        face(caps, [n, n + 1, n + 2, n + 3], white, { emissive: .45 });
        parts.push(box({ w: right - left, h: .009, d: top - bottom, color: "#12151b",
          offset: { x: (left + right) / 2, y: .951, z: -.071 - (top + bottom) / 2 } }));
        x += 64 * units;
      }
    };
    row(0, 36, ["esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "del", "⏻"]);
    row(36, 60, ["~", ..."1234567890-=", "⌫"], 1, 2);
    row(96, 60, ["tab", ..."QWERTYUIOP[]", "╲"], 1.5, 1.5);
    row(156, 60, ["caps", ..."ASDFGHJKL;'", "return"], 1.75, 2.25);
    row(216, 60, ["shift", ..."ZXCVBNM,./", "shift"], 2.25, 2.75);
    row(276, 60, ["fn", "ctrl", "alt", "cmd", " ", "cmd", "alt", "←", "↕", "→"], 1, 1, 6);
    caps.imageSurface = { canvas, version: 1, rect: [-.48, -.168, .96, .336], mips: true, smooth: true };
    return caps;
  };

  const hardware = cached(() => {
    const parts = [], alloy = "#78828f", rim = "#b9c3cc", ink = "#151822";
    const plate = (w, d, r, h, y, z, color) =>
      parts.push(moved(turnedX(rounded(w, d, r, h, color), -Math.PI / 2), 0, y, z));
    plate(1.11, .654, .05, .009, .916, .019, "#292d38");
    plate(1.137, .68, .046, .021, .931, .019, "#505965");
    plate(1.14, .682, .046, .004, .943, .019, rim);
    plate(1.134, .676, .044, .003, .946, .019, alloy);
    plate(.97, .345, .012, .003, .948, -.071, ink);
    plate(.42, .213, .024, .003, .948, .22, "#383f4b");
    plate(.414, .207, .021, .002, .95, .22, "#919aa5");
    parts.push(moved(rounded(.19, .009, .004, .004, "#343a43"), 0, .941, .36));
    const keyboard = keys(parts);
    // Barrel hinge, speaker vents and the dark sockets in the side rails.
    const barrel = (x, length, r, color) => parts.push(moved(turnedZ(lathe({
      profile: [[0, -length / 2], [r, -length / 2], [r, length / 2], [0, length / 2]],
      segments: 12, color, emissive: .15 }), -Math.PI / 2), x, .957, -.27));
    barrel(0, .82, .019, ink);
    for (const side of [-1, 1]) {
      barrel(.452 * side, .084, .021, "#535965");
      barrel(.408 * side, .008, .022, rim);
      for (let j = 0; j < 6; j++) parts.push(moved(box({ w: .003, h: .002, d: .302,
        color: "#353b46" }), side * (.504 + j * .006), .948, -.071));
      for (const z of [-.193, -.11]) parts.push(moved(box({ w: .004, h: .011, d: .049,
        color: "#101319" }), side * .568, .932, z));
    }
    const base = noShadow(merge(...parts));
    base.chrome = -.13;
    const lid = noShadow(merge(
      moved(rounded(1.136, .666, .031, .014, "#525e6d"), 0, .333, -.003),
      moved(rounded(1.134, .664, .03, .003, rim), 0, .333, .005),
      moved(rounded(1.129, .660, .028, .004, "#090c12"), 0, .333, .008),
      moved(rounded(.011, .011, .0055, .002, "#293545"), 0, .654, .011),
      moved(rounded(.005, .005, .0025, .002, "#101927"), 0, .654, .013)));
    return { base, keyboard, lid };
  });

  const build = (parent, panel, picture, low) => {
    const hardwareParts = hardware();
    const base = picture(hardwareParts.base, 0, low ? BL.bedroomDesk.height - .91 : 0, 0, Math.PI / 2, 0, parent);
    picture(hardwareParts.keyboard, 0, .957, -.071, 0, -Math.PI / 2, base);
    const lid = picture(hardwareParts.lid, 0, .957, -.27, 0, -.105, base);
    const display = panel(width, height, 960, 540, sunset);
    display.faces[0].emissive = 1;
    display.imageSurface.pixelScreen = true;
    const screen = picture(display, 0, .336, .012, 0, 0, lid);
    screen.fold = 0;
    return screen;
  };
  const fold = (screen, asleep, dt) => {
    const target = asleep ? 1 : 0;
    if (screen.fold === target) return;
    screen.fold = BL.math.clamp(screen.fold + (asleep ? 2 : -2) * dt, 0, 1);
    const t = screen.fold * screen.fold * (3 - 2 * screen.fold), lid = screen.parent;
    lid.rotation.x = -.105 + (Math.PI / 2 + .105) * t;
    lid.position.y = .957 + .014 * t;
    lid.position.z = -.27 - .038 * t;
    screen.visible = !asleep;
  };
  BL.bedroomLaptop = { build, fold, sunset, width, height };
})();
