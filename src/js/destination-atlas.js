// A north-up, bounded 2D survey of the current scene's own terrain. No second world, renderer or terrain cache.
(() => {
  "use strict";
  const BL = window.BL, W = 720, H = 600, NS = "http://www.w3.org/2000/svg";
  // Each landmark's mark, a 24-unit path; the minimap (minimap.js) draws the same ones.
  const ICONS = {
    up: "M12 21V3M4 11L12 3L20 11", down: "M12 3V21M4 13L12 21L20 13",
    bunk: "M3 3V21M21 3V21M3 6H18V10H3M3 14H18V18H3M18 10H21M18 18H21",
    pile: "M5 14Q12 3 19 14Q12 22 5 14", lab: "M9 3h6M10 3v6L5 19h14L14 9V3M8 14h8",
    mirror: "M6 3h12v18H6zM9 15l6-6", underground: "M3 10l9-7 9 7M5 9v12h14V9M10 21v-7h4v7",
    basement: "M3 5h5v5h5v5h5v5h4", mempool: "M3 8q4-5 9 0t9 0M3 15q4-5 9 0t9 0",
    factory: "M14 2L5 13h6l-1 9 9-13h-6z", arcade: "M5 9h14l3 10-5-1-3-3h-4l-3 3-5 1zM6 10v5M4 12h5M16 11v2M19 14v2",
    bca: "M5 4h14v17H5zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2",
    gate: "M4 21V8q8-10 16 0v13M8 21V9q4-5 8 0v12", bifrost: "M3 20Q12-11 21 20M7 20Q12 0 17 20",
    repos: "M5 3h14v18H5zM8 7h8M8 12h8M8 17h8",
    timechain: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 3",
    gaming: "M12 2Q-3 15 6 17L12 14L18 17Q27 15 12 2ZM12 14L10 21H14Z",
    blackjack: "M7 6H20V21H7ZM4 17L2 4L15 2M13 9L10 16H16Z",
    terrace: "M2 11Q12-5 22 11ZM12 11V21M6 21H18", lookout: "M2 12Q12-2 22 12Q12 26 2 12ZM12 9a3 3 0 1 0 .01 0",
    chapel: "M3 21V12L9 8V6L12 2L15 6V8L21 12V21ZM10 21V15Q12 12 14 15V21",
    exit: "M11 3H4V21H11M9 12H22L17 7M22 12L17 17",
    core: "M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22",
    lines: "M3 6H21M3 12H21M3 18H21", forge: "M12 2Q20 10 20 15A8 8 0 0 1 4 15L6 8L9 12Z",
    switchboard: "M3 7H14M19 7H21M3 17H5M10 17H21M14 4V10H19V4ZM5 14V20H10V14Z",
    rebalancer: "M3 8H21L16 3M21 16H3L8 21", treasury: "M3 4H21V20H3ZM12 8a4 4 0 1 0 .01 0M12 12L16 16",
    cooker: "M5 10H19V19H5ZM2 11H5M19 11H22M6 6H18M10 3H14",
    study: "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
    jet: "M12 2L15 10L22 15L14 14L15 21H9L10 14L2 15L9 10Z",
    racks: "M4 4H20V20H4ZM4 12H20M8 8H9M8 16H9", bunks: "M3 5V20M21 20V10H3M3 16H21M6 7H10",
    race: "M5 21V3Q10 0 14 4L21 3V14Q16 16 12 13L5 14",
    drop: "M2 11a10 9 0 0 1 20 0ZM2 11L12 22L22 11M12 11V22",
    orbit: "M12 5a7 7 0 1 0 .01 0M5 12C-9 31 31 5 19 9",
    mine: "M3 21L17 7M7 3Q19 3 21 17L14 10Z",
    "cloud-hopper": "M6 18a4 4 0 0 1 0-8a6 6 0 0 1 12 0a4 4 0 0 1 0 8Z",
    hoops: "M3 6H21L17 20H7ZM6 6L16 20M18 6L8 20", snacks: "M5 8H19L17 21H7ZM12 8L15 3H20",
    "coastal-harbor": "M12 8a3 3 0 1 0-.01 0V21M7 11H17M3 14Q12 28 21 14",
    "coastal-ruins": "M2 8L12 3L22 8ZM6 8V20M12 8V20M18 8V20M3 20H21",
    "vac-windmills": "M8 21L12 10L16 21ZM12 10L4 6L8 2ZM12 10L20 14L16 18ZM12 10L16 2L20 6ZM12 10L4 14L8 18Z"
  };
  for (const [name, icon] of Object.entries({
    entrance: "lookout", overview: "lookout", sky: "orbit", door: "exit", airlock: "gate", center: "timechain",
    lineA: "factory", lineB: "factory", lineC: "factory", lineD: "factory", kortik: "racks", galleries: "repos",
    hangar: "jet", boards: "repos", runway: "lines", deck: "lookout", poker: "gaming", dsb: "mempool",
    portara: "gate", "water-pool": "mempool", "water-falls": "mempool", "olympus-slide": "drop", "coastal-beach": "terrace",
    "coastal-chora": "underground", "vac-central": "underground", "vac-upper": "underground", "vac-lower": "underground",
    castle: "underground", stairs: "basement", ferry: "coastal-harbor", alchemy: "lab"
  })) ICONS[name] = ICONS[icon];
  const create = (canvas, overlay, pins) => {
    const ctx = canvas.getContext("2d"), markers = [];
    let data = null, bounds = null, picked = "", origin = null, layer = "all";
    const svg = (tag, attrs) => {
      const node = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      return node;
    };
    const project = p => ({ x: (p.x - bounds.minX) / (bounds.maxX - bounds.minX) * W, y: (p.z - bounds.minZ) / (bounds.maxZ - bounds.minZ) * H });
    const line = (a, b, cls) => overlay.append(svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: cls }));
    const layout = (packed = false) => {
      if (!data || !bounds) return;
      overlay.replaceChildren();
      for (const m of markers) {
        m.button.hidden = layer !== "all" && (m.point.layer || "surface") !== layer;
        m.button.setAttribute("aria-pressed", String(m.point.name === picked));
      }
      const width = pins.clientWidth;
      if (!width) return;
      const gap = 48 * W / width, radius = gap / 2, placed = origin ? [project(origin)] : [], cells = [];
      // A crowded phone can exhaust the radial candidates despite having room for every target.
      // Repack once into evenly spaced cells instead of putting an unplaced pin over another one.
      if (packed) {
        const cols = Math.floor(W / gap), rows = Math.floor(H / gap);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const p = { x: (W - (cols - 1) * gap) / 2 + x * gap, y: (H - (rows - 1) * gap) / 2 + y * gap };
          if (placed.every(q => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) cells.push(p);
        }
      }
      // Fanned callouts keep shared x/z floors and nearby mouths individually tappable at phone widths.
      for (const m of markers) {
        if (m.button.hidden) continue;
        const at = project(m.point);
        let spot = null;
        if (packed) {
          let nearest = -1, distance = Infinity;
          for (let i = 0; i < cells.length; i++) if (cells[i]) {
            const d = Math.hypot(cells[i].x - at.x, cells[i].y - at.y);
            if (d < distance) { nearest = i; distance = d; }
          }
          if (nearest >= 0) { spot = cells[nearest]; cells[nearest] = null; }
        }
        for (let ring = 0; !packed && ring < 10 && !spot; ring++) for (let step = 0; step < (ring ? 16 : 1); step++) {
          const angle = step * Math.PI / 8, reach = ring * gap * 0.55;
          const p = { x: Math.max(radius, Math.min(W - radius, at.x + Math.cos(angle) * reach)), y: Math.max(radius, Math.min(H - radius, at.y + Math.sin(angle) * reach)) };
          if (placed.every(q => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) { spot = p; break; }
        }
        if (!spot && !packed) { layout(true); return; }
        spot = spot || at; placed.push(spot);
        m.button.style.left = `${spot.x / W * 100}%`; m.button.style.top = `${spot.y / H * 100}%`;
        if (Math.hypot(spot.x - at.x, spot.y - at.y) > 4) line(at, spot, "atlas-callout");
        overlay.append(svg("circle", { cx: at.x, cy: at.y, r: 3, class: "atlas-anchor" }));
      }
      const target = markers.find(m => m.point.name === picked && !m.button.hidden);
      if (target) {
        const at = project(target.point);
        if (origin) line(project(origin), at, "atlas-route");
        overlay.append(svg("circle", { cx: at.x, cy: at.y, r: 20, class: "atlas-selected" }));
      }
      if (origin) {
        const at = project(origin);
        if (at.x >= 0 && at.x <= W && at.y >= 0 && at.y <= H) {
          overlay.append(svg("circle", { cx: at.x, cy: at.y, r: 9, class: "atlas-origin" }));
          overlay.append(svg("circle", { cx: at.x, cy: at.y, r: 3, class: "atlas-origin-core" }));
        }
      }
    };
    const resize = new ResizeObserver(() => layout()); resize.observe(pins);
    const clear = () => { data = bounds = origin = null; picked = ""; markers.length = 0; pins.replaceChildren(); overlay.replaceChildren(); ctx?.clearRect(0, 0, W, H); };
    const show = (next, names, label, select) => {
      clear(); data = next;
      if (!data || !ctx) return false;
      const b = data.bounds, span = Math.max(b.maxX - b.minX, (b.maxZ - b.minZ) * W / H) * 1.16;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      bounds = { minX: cx - span / 2, maxX: cx + span / 2, minZ: cz - span * H / W / 2, maxZ: cz + span * H / W / 2 };
      canvas.width = W; canvas.height = H;
      ctx.fillStyle = "#112d35"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#27434a"; ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      const tile = 4, dx = span / W, dz = (bounds.maxZ - bounds.minZ) / H;
      // At most 27,000 samples, only when opening. Each sample queries already-built scene surfaces.
      for (let y = 0; y < H; y += tile) for (let x = 0; x < W; x += tile) {
        const wx = bounds.minX + (x + tile / 2) * dx, wz = bounds.minZ + (y + tile / 2) * dz, h = data.surfaceAt(wx, wz);
        if (!Number.isFinite(h)) continue;
        const road = data.isPath?.(wx, wz), light = Math.max(27, Math.min(59, 36 + h * 1.15));
        ctx.fillStyle = road ? "#bca777" : `hsl(${h > 9 ? 52 : 102} 24% ${light}%)`;
        ctx.fillRect(x, y, tile + 0.5, tile + 0.5);
      }
      ctx.lineCap = "round";
      for (const link of data.links || []) {
        const a = project(link.from), b = project(link.to);
        ctx.strokeStyle = "#d2bd8e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.fillStyle = "#e8ead7"; ctx.textAlign = "center"; ctx.font = "bold 16px sans-serif"; ctx.fillText("N", W - 34, 30);
      ctx.strokeStyle = "#e8ead7"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W - 34, 65); ctx.lineTo(W - 34, 39); ctx.lineTo(W - 39, 47); ctx.moveTo(W - 34, 39); ctx.lineTo(W - 29, 47); ctx.stroke();
      const metres = 20, scale = metres / span * W;
      ctx.beginPath(); ctx.moveTo(24, H - 30); ctx.lineTo(24 + scale, H - 30); ctx.stroke(); ctx.font = "12px sans-serif"; ctx.fillText(`${metres} m`, 24 + scale / 2, H - 40);
      names.forEach((name, i) => {
        const point = data.points.find(p => p.name === name);
        if (!point) return;
        const button = document.createElement("button");
        button.type = "button"; button.className = "destination-atlas-marker"; button.dataset.mapDestination = name;
        const icon = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
        icon.append(svg("path", { d: ICONS[name] || "M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zM12 6v6" }));
        const number = document.createElement("small"), caption = document.createElement("span");
        number.textContent = String(i + 1); caption.textContent = label(name); caption.className = "destination-pin-label";
        button.append(icon, number, caption); button.title = `${label(name)}${point.level ? ` · ${point.level}` : ""}`;
        button.setAttribute("aria-label", `Preview ${button.title}`); button.addEventListener("click", () => select(name));
        pins.append(button); markers.push({ point, button });
      });
      layout(); return true;
    };
    return { show, clear, filter(value) { layer = value; layout(); }, select(name, at) { picked = name; origin = at; layout(); }, dispose() { resize.disconnect(); clear(); } };
  };
  BL.destinationAtlas = { create, ICONS };
})();
