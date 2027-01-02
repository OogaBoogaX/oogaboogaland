// Named destinations reuse each scene's camera views or walking directions. The page owns the dialog;
// a visit lends it a provider, which is forgotten before the visit leaves. A scene may also list lands beyond it
// (`navigationLands`, ₿IFRÖST's: other worlds reached on foot and independent sites to visit), after its own places, and
// an island cave's preview links its source repository.
(() => {
  "use strict";
  const BL = window.BL;
  const PLACES = {
    arcade: ["Play", "Games and prizes · enter through the cave, then choose a cabinet."],
    pile: ["Explore", "The heart of the island · meet the Oogas."],
    underground: ["Explore", "Headquarters and its sleeping crew."],
    "hq-balcony": ["Explore", "The upper rooms and ramps to the meadow."],
    basement: ["Explore", "B1 bedrooms around the open shaft."],
    "b1-balcony": ["Explore", "The upper B1 rooms and ramps to HQ."],
    disc: ["Explore", "Open air beneath the island. Use the Map to return."],
    mirror: ["Explore", "The mirror cave."],
    bifrost: ["Explore", "Walk through the gateway to other worlds."],
    mempool: ["Learn", "See how many Bitcoin transactions are waiting for a block."],
    factory: ["Learn", "A Lightning node at work · enter through its shield."],
    lab: ["Learn", "EntropyLab's contributors at work."],
    bca: ["Learn", "Banana Certified Accounting."],
    repos: ["Learn", "Explore open-source Bitcoin projects · cross the stone bridge past the Oogatron."],
    timechain: ["Learn", "Choose a room for live Bitcoin charts, museums, films and more."]
  };
  // A general camera view has no physical destination. Keep it out of the pins and distance column.
  const CHANNEL = ["Learn", "A Lightning channel to a peer. Blue flashes show payments passing through and orange flashes show failures."];
  const AREAS = {
    hub: PLACES,
    lab: {
      pile: ["Explore", "The banana pile feeds the contributors in the cave."],
      racks: ["Learn", "See the equipment at the back of the lab."],
      bunks: ["Explore", "Sleeping quarters for the lab crew."],
      bench: ["Learn", "The workbench beside the banana pile."]
    },
    cleanroom: {
      lobby: ["Explore", "Look down the hall from the entrance."],
      airlock: ["Explore", "Suit up here before entering the lab."],
      floor: ["Learn", "Visit the stations to try EntropyLab’s Bitcoin tools."],
      deck: ["Explore", "Follow the glass walkway around the lab floor."]
    },
    factory: {
      entrance: ["Views", "Look across the node from the entrance balcony."],
      lines: ["Views", "See the four featured Lightning channels together.", "Channel overview"],
      core: ["Learn", "The core lights up while the Lightning node is running."],
      lineA: CHANNEL, lineB: CHANNEL, lineC: CHANNEL, lineD: CHANNEL,
      forge: ["Learn", "The forge fires when a channel opens or closes on the Bitcoin network."],
      switchboard: ["Learn", "Watch the routing console light up as the node forwards payments."],
      kortik: ["Learn", "Meet the operator at the manual switchboard."],
      rebalancer: ["Learn", "See how the node moves sats between channels."],
      treasury: ["Learn", "The gold under the glass represents the node’s public capacity."],
      cooker: ["Learn", "Watch the cooker turn tips into bananas for the island."],
      lookout: ["Explore", "The watchtower beam shows when the factory is receiving updates."],
      study: ["Explore", "You can look inside, but the study hall is locked.", "Study hall", "Locked"],
      hangar: ["Explore", "Follow the left walkway to the door of the Lightning Jet Hangar."],
      galleries: ["Learn", "See the channels beyond the four featured on the main floor."]
    },
    hangar: {
      entrance: ["Views", "Look down the runway from the landing.", "Overview"],
      jet: ["Explore", "Climb the stairs beside the docked Lightning Jet."],
      boards: ["Learn", "Open a board to read about the Lightning Jet project.", "Project boards"],
      runway: ["Explore", "The runway leads to the sealed launch tunnel."],
      door: ["Explore", "Walk through the shield to return to the Lightning Factory.", "Factory door"]
    },
    arcade: {
      entrance: ["Views", "Look across the arcade from the entrance."],
      cabinets: ["Views", "See the row of games in the hall.", "Cabinet overview"],
      hoops: ["Play", "Shoot baskets at the Hoop Shot machine."],
      skee: ["Play", "Roll balls up the ramp and aim for the scoring rings."],
      shy: ["Play", "Knock coconuts off their stands."],
      snacks: ["Explore", "Find the snack counter beside the games."],
      race: ["Play", "The Rally cabinet is under repair. You can still view it.", null, "Under repair"]
    },
    bifrost: {
      entrance: ["Views", "See all the windows from the chamber entrance."],
      sky: ["Views", "Look through the open dome above the chamber."],
      core: ["Explore", "The central mechanism stands beneath the dome."],
      dsb: ["Other lands", "Walk through the DSB Land window to reach Chora.", "DSB Land"],
      poker: ["Other lands", "Walk through the Ember Den window to reach the casino."]
    },
    dsb: {
      overview: ["Views", "See the town and the coastline together."],
      portara: ["Explore", "Use the dialer beside the marble gate to return to ₿IFRÖST."],
      "coastal-chora": ["Explore", "Follow the striped awnings to Chora’s shops and studio."],
      "coastal-harbor": ["Explore", "Walk the timber piers or dance by the Noderunners booth."],
      "evening-gate": ["Explore", "Gather on the compass near the Portara. In summer the setting sun passes between the marble pillars."],
      fishers: ["Explore", "Look for the fishing boat at dawn and the catch coming ashore after 17:09."],
      panigyri: ["Play", "Follow the lanterns to Noderunners after 18:00. Join the dance beside the booth."],
      "sea-rose": ["Play", "Read the mosaic above the eastern cove and follow three clues to light the water after dark."],
      "sea-watch": ["Views", "Look out between the beacons. A new Bitcoin block lights the sky for 30 seconds."],
      "coastal-beach": ["Explore", "Take a lounger to order a drink or keep the beach ball in the air."],
      "coastal-ruins": ["Explore", "Follow the stones east to the broken columns above the sea."],
      "coastal-trail": ["Explore", "Take the switchbacks down from the Portara toward Chora."],
      "olympus-slide": ["Play", "Step onto the pad beside the Portara. The lift takes you to the top of the slide."],
      "water-falls": ["Explore", "Follow the water downhill toward the pool."],
      "water-pool": ["Explore", "The pool below the waterfalls."],
      "vac-windmills": ["Explore", "The windmills on the hillside above town."],
      "vac-lower": ["Explore", "The streets of Chora closest to the beach."],
      "vac-central": ["Explore", "The middle of Chora, between the hillside and the beach."],
      "vac-upper": ["Explore", "The upper streets on the hillside."],
      outside: ["Exit", "Face the door and use it to return to Chora."]
    },
    keep: {
      arrival: ["Explore", "The arch on the islet leads back to ₿IFRÖST."],
      ferry: ["Explore", "Take the rowboat between the islet and the castle quay."],
      stairs: ["Explore", "Climb from the quay to the castle court."],
      court: ["Explore", "Speak with Frey, who has the first quest, before the drawbridge."],
      castle: ["Explore", "Cross the drawbridge and the yard to enter the Keep."]
    },
    keephalls: {
      lounge: ["Explore", "The entrance hall at the foot of the upper stairs.", null, "Ground floor"],
      armory: ["Explore", "An open hall hung with shields, one floor above the lounge, where the Orange Mage stands.", null, "First floor"],
      alchemy: ["Explore", "The brewing room above the Shield Hall.", null, "Second floor"],
      roof: ["Explore", "Climb to the top of the Keep to reach Founders Hall.", null, "Roof"]
    }
  };
  const groupFor = (id, name) => AREAS[id]?.[name]?.[0] ||
    (id === "arcade" || id === "poker" && (name === "gaming" || name === "blackjack") ? "Play" : name === "exit" ? "Exit" : "Explore");
  // An island place's source repository (caves.js: a cave's `repo`, or `link` for its sign's), for its preview.
  const repoOf = name => {
    const slot = BL.caves.slots.find(s => s.place === name || s.scene === name || s.status === "mirror" && name === "mirror");
    return slot && (slot.repo || slot.link) || "";
  };
  // A small solid arrow for the HUD. The knapped edge and dark wood use
  // the stone and haft colours of w-s-bitcoin's axe.
  const makeArrow = canvas => {
    const g = canvas.getContext("2d"), sides = 8;
    const flint = ["#343235", "#47443f", "#57534c", "#68635a", "#7f796e", "#918a7c", "#b8b09e", "#e2d9c5"];
    const haft = ["#271409", "#2f1a0d", "#4a2b16", "#68401f", "#85512d", "#a16b40", "#ba8556", "#d49e66"];
    const feather = ["#775739", "#977048", "#b28c61", "#cba578", "#e1be8f", "#eed6ab", "#f8e9c6", "#fff7de"];
    const cord = ["#663a1e", "#8c5627", "#b17232", "#cd9046", "#e4af62", "#ebc47f", "#ffdf95", "#ffedb5"];
    const amber = ["#ff9011", "#ffab18", "#ffc131", "#ffd449", "#ffe97a", "#fff5a3", "#fff9c4", "#fffde2"];
    // Station along the shaft, half-width, half-depth, surface, sweep of
    // the two outer edges. The feather vanes and stone barbs trail the spine.
    const profile = [
      [-36, 0, 0], [-36, 3, 3, amber], [-35, 4, 4, haft],
      [-30, 12, 5, feather, 8], [-27, 12, 5, feather, 8], [-25, 11, 5, haft, 8],
      [-22, 11, 5, amber, 8], [-19, 11, 5, feather, 8], [-15, 4, 4, feather],
      [-3, 4, 4, haft], [-2, 6, 5, cord], [0, 6, 5, cord], [0.5, 5, 5, haft],
      [1, 6, 5, cord], [3, 6, 5, cord], [4, 5, 4, haft],
      [7, 9, 7, flint], [8, 22, 8, flint, 12], [10, 23, 9, flint, 11],
      [13, 19, 9, flint, 7], [14, 20, 9, flint, 6], [16, 17, 8, flint, 4],
      [17, 16, 8, amber, 4], [20, 16, 8, flint, 4], [23, 12, 6, flint, 2],
      [24, 13, 6, flint, 2], [30, 8, 4, flint], [39, 0, 0, flint]
    ];
    const rings = profile.length, x = new Float32Array(rings * sides), y = new Float32Array(x.length);
    const u = new Float32Array(sides), v = new Float32Array(sides);
    const width = new Float32Array(x.length), height = new Float32Array(x.length), along = new Float32Array(x.length);
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides;
      u[i] = Math.cos(a); v[i] = Math.sin(a);
      for (let k = 0; k < rings; k++) {
        const ring = profile[k], j = k * sides + i;
        const chip = ring[3] === flint && i % 2 ? (k * 5 + i) % 3 - 1 : 0;
        width[j] = ring[1] * u[i];
        height[j] = ring[2] * v[i];
        along[j] = ring[0] - (ring[4] || 0) * Math.abs(u[i]) + (k < rings - 1 ? chip * 0.55 : 0);
      }
    }
    const view = new Float32Array(16), up = { x: 0, y: 1, z: 0 };
    let lastX = Infinity, lastY = 0, lastZ = 0;
    g.scale(3, 3);
    g.lineJoin = "round"; g.lineWidth = 0.45;
    return (camera, p, target, anchorX, anchorY) => {
      const eye = camera.position, dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
      BL.math.mat4.lookAt(view, eye, camera.target, camera.up || up);
      // At the waypoint's depth, subtract the HUD centre projected onto
      // that plane. The shaft then lines up with the visible doorway even
      // when the camera is pitched or pulled back behind the player.
      const depth = -(dx * view[2] + dy * view[6] + dz * view[10]);
      const plane = BL.math.mat4.projectionDepth(depth, camera.fov, camera.orthoMix, camera.orthoHeight);
      const halfHeight = Math.max(0, plane) * Math.tan(camera.fov / 2);
      const right = dx * view[0] + dy * view[4] + dz * view[8] - anchorX * halfHeight;
      const rise = dx * view[1] + dy * view[5] + dz * view[9] - anchorY * halfHeight;
      // Ahead or behind is relative to the player, even in third person.
      const forward = -((target.x - p.x) * view[2] + (target.y - p.y) * view[6] + (target.z - p.z) * view[10]);
      const length = Math.hypot(right, rise, forward);
      if (length < 0.001) return;
      const fx = right / length, fy = rise / length, fz = forward / length;
      if (Math.abs(fx - lastX) + Math.abs(fy - lastY) + Math.abs(fz - lastZ) < 0.001) return;
      lastX = fx; lastY = fy; lastZ = fz;
      // Recover world yaw from the corrected axis to keep the flint upright.
      const yaw = Math.atan2(fx * view[0] + fy * view[1] - fz * view[2], fx * view[8] + fy * view[9] - fz * view[10]);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const ax = s * view[8] - c * view[0], ay = s * view[9] - c * view[1], az = c * view[2] - s * view[10];
      const bx = fy * az - fz * ay, by = fz * ax - fx * az, bz = fx * ay - fy * ax;
      for (let j = 0; j < x.length; j++) {
        const a = width[j], b = height[j], z = along[j];
        const scale = 200 / (200 + z * fz + a * az + b * bz);
        x[j] = 48 + scale * (z * fx + a * ax + b * bx);
        y[j] = 42 - scale * (z * fy + a * ay + b * by);
      }
      // Draw from the far end toward the eye, culling back faces. A fixed
      // light above the left shoulder picks out the chisel planes.
      const lf = -0.4 * fx + 0.72 * fy - 0.56 * fz;
      const la = -0.4 * ax + 0.72 * ay - 0.56 * az, lb = -0.4 * bx + 0.72 * by - 0.56 * bz;
      g.clearRect(0, 0, 96, 84);
      for (let n = 1; n < rings; n++) {
        const k = fz > 0 ? rings - n : n, band = profile[k], prev = profile[k - 1];
        const dh = band[0] - prev[0], dr = band[1] - prev[1], len = Math.hypot(dh, dr);
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides, a = (k - 1) * sides + i, b = (k - 1) * sides + j;
          const d = a + sides, e = b + sides;
          if ((x[e] - x[a]) * (y[d] - y[b]) <= (y[e] - y[a]) * (x[d] - x[b])) continue;
          const radial = ((u[i] + u[j]) * la + (v[i] + v[j]) * lb) * 0.5;
          const shade = (dh * radial - dr * lf) / len;
          const chip = band[3] === flint ? (i * 7 + k * 5) % 3 - 1 : 0;
          g.fillStyle = g.strokeStyle = band[3][Math.max(0, Math.min(7, Math.round(3 + shade * 4 + chip)))];
          g.beginPath(); g.moveTo(x[a], y[a]); g.lineTo(x[b], y[b]);
          g.lineTo(x[e], y[e]); g.lineTo(x[d], y[d]); g.closePath();
          g.fill(); g.stroke();
        }
      }
    };
  };
  // A first visit to the island pulses Menu (issue 755): an amber ring three times, no text.
  const HINT_MS = 600 + 3 * 1400;
  const create = ({ current, ready }) => {
    const $ = id => document.getElementById(id);
    const dialog = $("destination-map"), list = $("destination-map-list"), status = $("destination-map-status");
    const button = $("destination-hud"), closeButton = $("destination-map-close"), title = $("destination-map-title");
    const menu = $("rail-menu"), controlsDialog = $("controls-help");
    const mode = $("destination-map-mode"), go = $("destination-map-go"), selection = $("destination-map-selection"), detail = $("destination-map-detail");
    const guide = $("destination-map-guide"), returnButton = $("destination-return"), waypoint = $("destination-waypoint"), waypointText = $("destination-waypoint-text"), waypointArrow = $("destination-waypoint-arrow"), waypointStop = $("destination-waypoint-stop");
    const waypointDistance = $("destination-waypoint-distance"), drawArrow = makeArrow(waypointArrow);
    const mapTab = $("destination-show-map"), listTab = $("destination-show-list"), layers = $("destination-map-layers");
    const travel = $("destination-map-travel"), source = $("destination-map-source"), visit = $("destination-map-visit");
    const showSource = repo => { source.hidden = !repo; if (repo) source.href = `https://github.com/${repo}`; };
    let layer = "all", waypointName = "", waypointOwner = null, waypointAt = 0, merged = null, mergedOpen = false, mergedFromButton = false;
    const waypointPoint = { x: 0, y: 0, z: 0, note: "" }, probe = { x: 0, y: 0, z: 0, note: "" };
    let anchorX = 0, anchorY = 0;
    let onReach = null;
    // Keep just the chosen map key. The scene resolves a fresh waypoint
    // once both the hub and the controlled actor are available again.
    const GUIDE_KEY = "ooga-map-guide";
    let savedGuide = "";
    try { savedGuide = localStorage.getItem(GUIDE_KEY) || ""; } catch { /* Storage unavailable. */ }
    const saveGuide = name => {
      if (name === savedGuide) return;
      savedGuide = name;
      try {
        if (name) localStorage.setItem(GUIDE_KEY, name);
        else localStorage.removeItem(GUIDE_KEY);
      } catch { /* Keep directions for this visit. */ }
    };
    const hideGuidance = () => { onReach = null; waypointName = ""; waypointOwner = null; waypoint.hidden = true; };
    const stopGuidance = () => { if (waypointOwner?.id !== "dsb") saveGuide(""); hideGuidance(); };
    const returnToActor = () => { current()?.navigationReturn?.(); hideReceipt(); returnButton.hidden = true; $("scene").focus({ preventScroll: true }); };
    const setDisplay = view => { dialog.dataset.display = view; mapTab.setAttribute("aria-pressed", String(view === "map")); listTab.setAttribute("aria-pressed", String(view === "list")); };
    const showMap = () => setDisplay("map"), showList = () => setDisplay("list");
    const setLayer = value => {
      layer = value; atlas?.filter(layer);
      for (const row of rows) { const p = mapData?.points.find(p => p.name === row.dataset.destination); row.hidden = layer !== "all" && (p?.layer || "surface") !== layer; }
      for (const section of list.children) section.hidden = !Array.from(section.querySelectorAll("button")).some(row => !row.hidden);
      for (const button of layers.children) button.setAttribute("aria-pressed", String(button.dataset.mapLayer === layer));
    };
    const changeLayer = e => {
      if (!e.target.dataset.mapLayer) return;
      setLayer(e.target.dataset.mapLayer); selectedName = ""; go.disabled = guide.disabled = true;
      for (const row of rows) row.setAttribute("aria-pressed", "false");
      selection.textContent = "Where next?"; phase.textContent = "SELECT A ZONE"; go.textContent = "Choose a zone";
      detail.textContent = "Choose a landmark on this floor."; status.textContent = "";
      atlas?.select("", provider?.position?.());
    };
    const guideTo = (name, reached = null, restoring = false) => {
      const scene = current();
      if (!canOpen() || !name || !provider.names().includes(name) || !scene.navigationWaypoint?.(name, waypointPoint)) return false;
      onReach = reached; waypoint.classList.toggle("expedition", !!onReach);
      waypointName = name; waypointOwner = scene; waypointAt = 0;
      if (!restoring) {
        // Walking bearings on DSB last for this visit. Only the main island
        // restores a guide, so its saved destination survives a detour.
        if (scene.id === "hub") saveGuide(reached ? "" : name);
        scene.navigationReturn?.(); hideReceipt();
      }
      return true;
    };
    const startGuidance = () => { if (guideTo(selectedName)) close(true); };
    const phase = $("destination-map-phase"), receipt = $("destination-map-receipt"), effect = $("destination-map-effect"), survey = $("destination-atlas");
    const atlas = BL.destinationAtlas?.create($("destination-atlas-ground"), $("destination-atlas-overlay"), $("destination-atlas-pins"));
    let mapData = null, selectedName = "", directionsOnly = false, acting = false, receiptTimer = 0;
    const hideReceipt = () => { if (receiptTimer) window.clearTimeout(receiptTimer); receiptTimer = 0; receipt.hidden = true; effect.hidden = true; receipt.textContent = ""; };
    const KEY = "ooga-explore-coach-v1", down = new Set(), swallowed = new Set();
    let provider = null, owner = null, rows = [], seen = false, hinted = false, hinting = false, hintTimer = 0, hintNode = null;
    const visible = el => !!el && el.isConnected !== false && !el.hidden && (typeof el.getClientRects !== "function" || el.getClientRects().length > 0);
    const focusInvoker = () => {
      if (visible(menu)) menu.focus({ preventScroll: true });
    };
    try { seen = localStorage.getItem(KEY) === "1"; } catch { /* The hint also works without storage. */ }
    const remember = () => { seen = true; try { localStorage.setItem(KEY, "1"); } catch { /* No persistence. */ } };
    // The pulse ends by itself after its three rings, unstored, so it shows again next visit. Opening Controls or a
    // press anywhere but the button (a press on it opens Controls) ends it for good.
    const endHint = () => {
      if (!hinting) return;
      hinting = false; window.clearTimeout(hintTimer); hintTimer = 0;
      if (hintNode) delete hintNode.dataset.hint;
      hintNode = null;
      document.removeEventListener("pointerdown", onHintPress, true);
    };
    const onHintPress = e => { if (!hintNode || !hintNode.contains(e.target)) { remember(); endHint(); } };
    const canOpen = () => !!provider && ready() && current()?.navigationReady !== false && provider.available();
    // A successful choice hands the keys back to the world, so Space acts there; closing returns to Map.
    const finish = (chosen = false) => {
      if (!owner) return;
      const previous = owner; owner = null;
      previous.controlsHelpHold?.(false);
      // The pad was in the Menus context while the dialog was modal (pad-focus.js); a stick still deflected waits for neutral.
      BL.controls.resetAll(); BL.gamepad.requireNeutral();
      button.setAttribute("aria-expanded", "false");
      if (chosen) $("scene").focus({ preventScroll: true });
      else focusInvoker();
      rows = []; list.replaceChildren(); status.textContent = "";
      atlas?.clear(); mapData = null; selectedName = ""; acting = false; go.disabled = guide.disabled = true; guide.hidden = true;
      go.hidden = false; travel.hidden = visit.hidden = true; showSource("");
      dialog.setAttribute("aria-busy", "false");
    };
    const close = (chosen = false) => { merged?.close(chosen); if (dialog.open) dialog.close(); finish(chosen); };
    const closeFromButton = () => close();
    const onClose = () => { if (!dialog.open) finish(); };
    const select = name => {
      if (acting || !provider || !provider.names().includes(name)) return;
      selectedName = name; directionsOnly = provider.directionsOnly();
      visit.hidden = true; showSource(current().id === "hub" ? repoOf(name) : "");
      const outside = current().id === "dsb" && name === "outside", point = mapData?.points.find(p => p.name === name);
      selection.textContent = provider.label(name);
      phase.textContent = outside ? "RETURN TO TOWN" : directionsOnly ? "ON FOOT" : "VIEW PREVIEW";
      const place = current().id === "hub" ? PLACES[name] : AREAS[current().id]?.[name];
      detail.textContent = [point?.level, outside ? "Walk up to the exit and use the door." : place ? place[1] : "Look around this part of DSB Land.",
        outside || directionsOnly ? "" : "Camera only. Move, Escape or Return to my Ooga to resume."].filter(Boolean).join(" · ");
      go.hidden = directionsOnly;
      go.textContent = outside ? "Use the doorway" : `View ${provider.label(name)}`;
      const refusal = current().navigationStatus?.(name) || "";
      go.disabled = outside || directionsOnly || !!refusal;
      travel.hidden = !current().navigationTravel || !point?.landing || !provider.controlled() || directionsOnly;
      travel.disabled = !!refusal;
      if (!travel.hidden) {
        travel.textContent = "Travel to " + provider.label(name);
        phase.textContent = "TRAVEL OR PREVIEW";
        detail.textContent = place[1] + " Travel moves your Ooga. View moves only the camera.";
      }
      guide.hidden = !current().navigationWaypoint;
      guide.disabled = !current().navigationWaypoint?.(name, waypointPoint);
      if (refusal) detail.textContent += ` · ${refusal}`;
      if (layer !== "all" && point && (point.layer || "surface") !== layer) setLayer(point.layer || "surface");
      (directionsOnly ? guide : go).scrollIntoView?.({ block: "nearest", inline: "nearest" });
      for (const row of rows) row.setAttribute("aria-pressed", String(row.dataset.destination === name));
      const position = provider.position?.() || mapData?.origin;
      atlas?.select(name, position ? { x: position.x, z: position.z } : null);
      status.textContent = `${provider.label(name)} selected. ${outside ? "Use the door to return to town." : directionsOnly && !guide.disabled ? "Choose Guide me there for walking directions." : refusal || (travel.hidden ? "Confirm to change the view; your Ooga stays in place." : "Choose Travel to move or View to preview.")}`;
    };
    // A land beyond the scene: directions to its window or a link to its independent site.
    const selectLand = land => {
      if (acting) return;
      selectedName = "";
      selection.textContent = land.label;
      phase.textContent = land.href ? "INDEPENDENT SITE" : land.walk ? "ON FOOT" : "UNAVAILABLE";
      detail.textContent = land.about;
      go.hidden = !!land.href || !!land.walk; travel.hidden = true; visit.hidden = !land.href; guide.hidden = true;
      if (land.href) { visit.href = land.href; visit.dataset.externalLand = land.id; visit.textContent = `Visit ${land.label} ↗`; }
      else { go.disabled = true; go.textContent = "Unavailable"; }
      showSource(land.repo);
      for (const row of rows) row.setAttribute("aria-pressed", String(row.dataset.land === land.id));
      if (mapData) atlas?.select("", null);
      status.textContent = land.href ? `${land.label} selected. It opens in this tab.` : land.about;
    };
    const choose = event => {
      if (acting || !selectedName || go.disabled) return;
      if (!provider || !ready() || current() !== owner) { close(); return; }
      if (!canOpen()) { status.textContent = "That destination is unavailable right now. Close the map to continue."; return; }
      // A change of controlled body while browsing needs a fresh preview.
      if (provider.directionsOnly() !== directionsOnly) { select(selectedName); status.textContent = "Your controls changed. Review the action and confirm again."; return; }
      const name = selectedName, label = provider.label(name);
      acting = true; go.disabled = true; dialog.setAttribute("aria-busy", "true");
      const move = event?.currentTarget === travel;
      const result = move ? owner.navigationTravel(name) : provider.travel(name);
      if (result !== true) {
        acting = false; go.disabled = false; dialog.setAttribute("aria-busy", "false");
        status.textContent = typeof result === "string" ? result : "That destination is unavailable right now. Choose another zone or close the map.";
        phase.textContent = "NOT MOVED";
        return;
      }
      close(true);
      if (move) { stopGuidance(); hideReceipt(); return; }
      hideReceipt(); receipt.dataset.kind = "view";
      receipt.textContent = `View selected · ${label}. Your Ooga stays in place. Move or Escape to return.`;
      receipt.hidden = false;
      receiptTimer = window.setTimeout(hideReceipt, 5500);
    };
    // `fromButton`: the Map button's own press, whose button takes the focus back when the map closes. I and a pad's
    // Menu open it too, and leave the focus where it was, or the next Space would press Map again.
    const open = (fromButton = false) => {
      // The full minimap is the map wherever it can draw one (minimap.js); this dialog is left for where it cannot.
      if (merged?.open()) { mergedOpen = true; mergedFromButton = fromButton; button.setAttribute("aria-expanded", "true"); return true; }
      if (!canOpen() || dialog.open || document.querySelector("dialog:modal, dialog[open]:not(.board-floating)")) return false;
      hideReceipt(); waypoint.hidden = true; owner = current();
      for (const key of down) swallowed.add(key);
      BL.controls.resetAll(); owner.controlsHelpHold?.(true);
      if (document.pointerLockElement) document.exitPointerLock();
      directionsOnly = provider.directionsOnly();
      const selected = provider.selected();
      setDisplay("map"); layer = "all"; atlas?.filter(layer);
      mapData = owner.navigationMap?.() || null;
      title.textContent = mapData?.title || "Explore the world";
      mode.textContent = owner.id === "dsb" && provider.names().length === 1 && provider.names()[0] === "outside" ? "RETURN TO TOWN · Leave this room to explore CHORA." : directionsOnly ? "ON FOOT · Choose a landmark for walking directions." : owner.navigationTravel ? "Preview a destination or travel to a landing." : "CAMERA VIEW · Your Ooga stays where it is.";
      selectedName = ""; acting = false; go.disabled = guide.disabled = true; guide.hidden = !owner.navigationWaypoint; go.textContent = "Choose a zone";
      go.hidden = directionsOnly; travel.hidden = visit.hidden = true; showSource("");
      selection.textContent = "Where next?"; phase.textContent = "SELECT A ZONE";
      detail.textContent = "Choose a landmark on the map or in the list.";
      dialog.setAttribute("aria-busy", "false");
      list.replaceChildren(); rows = [];
      const groups = new Map();
      const names = provider.names();
      for (const [index, name] of names.entries()) {
        const place = current().id === "hub" ? PLACES[name] : null, group = place ? place[0] : "Explore";
        let section = groups.get(group);
        if (!section) {
          section = document.createElement("section"); section.dataset.group = group; const heading = document.createElement("h3");
          heading.textContent = group; section.append(heading); groups.set(group, section);
        }
        const entry = document.createElement("button"), label = document.createElement("strong"), description = document.createElement("span");
        entry.type = "button"; entry.dataset.destination = name;
        const outside = current().id === "dsb" && name === "outside";
        label.textContent = `${index + 1}. ${provider.label(name)}`;
        entry.setAttribute("aria-label", `Preview ${provider.label(name)}`);
        entry.setAttribute("aria-pressed", "false");
        description.textContent = outside ? "Leave this room" : mapData?.points.find(p => p.name === name)?.level || (place ? place[0] : "Viewpoint");
        if (name === selected) { entry.setAttribute("aria-current", "true"); description.textContent += " · Last chosen"; }
        entry.append(label, description); entry.addEventListener("click", () => select(name));
        section.append(entry);
      }
      for (const group of ["Play", "Explore", "Learn"]) if (groups.has(group)) list.append(groups.get(group));
      for (const group of owner.navigationLands?.() || []) {
        const section = document.createElement("section"), heading = document.createElement("h3");
        section.dataset.group = group.title; heading.textContent = group.title; section.append(heading);
        for (const land of group.entries) {
          const entry = document.createElement("button"), label = document.createElement("strong"), description = document.createElement("span");
          entry.type = "button"; entry.dataset.land = land.id;
          label.textContent = land.label; description.textContent = land.kind;
          entry.setAttribute("aria-label", `Preview ${land.label}`); entry.setAttribute("aria-pressed", "false");
          entry.append(label, description); entry.addEventListener("click", () => selectLand(land));
          section.append(entry);
        }
        list.append(section);
      }
      rows = Array.from(list.querySelectorAll("button"));
      survey.hidden = !mapData; mapTab.disabled = !mapData; if (!mapData) setDisplay("list");
      layers.hidden = !mapData?.points.some(p => p.layer);
      setLayer("all");
      $("destination-map-mapnote").textContent = mapData ? "Select a landmark. The dotted line is a preview, not a walking route." : "The world map is available outside. Return to town to choose a viewpoint.";
      if (mapData) {
        atlas?.show(mapData, names, name => provider.label(name), select);
        const actorPosition = provider.position?.(), position = actorPosition || mapData.origin;
        $("destination-map-origin").textContent = actorPosition ? "◉ Your position" : "◉ Camera target";
        atlas?.select("", position ? { x: position.x, z: position.z } : null);
      }
      status.textContent = directionsOnly ? "Choose a landmark for walking directions." : "Preview a zone before confirming. The world keeps moving while Map is open.";
      dialog.showModal(); closeButton.focus({ preventScroll: true });
      button.setAttribute("aria-expanded", "true");
      // A sole exit still gets an explicit preview, with no imaginary map of the indoor room.
      if (names.length === 1) select(names[0]);
      return true;
    };
    const onDown = e => {
      if (e.pad) {
        // A pad's key (gamepad.js, marked `pad`) is not a held keyboard key: on foot its Menu press arrives as the fixed
        // row's Escape and opens Map where it is available; inside the dialog pad-focus.js sends Escape for B or Menu.
        // Over any other menu layer (a dialog or card) that Escape is the layer's own, so it passes through untouched.
        if (dialog.open) { e.preventDefault(); e.stopImmediatePropagation(); if (e.key === "Escape") close(); }
        else if (e.key === "Escape" && !BL.padFocus?.open() && open()) { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
      const key = e.code || e.key;
      if (down.size < 64) down.add(key);
      if (!dialog.open) {
        if (["Escape", "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) hideReceipt();
        if (swallowed.has(key)) { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
      if (swallowed.size < 64) swallowed.add(key);
      e.stopImmediatePropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (!["Tab", "Enter", " "].includes(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) e.preventDefault();
    };
    const onUp = e => {
      if (e.pad) return;
      const key = e.code || e.key; down.delete(key);
      if (swallowed.delete(key) || dialog.open) { e.stopImmediatePropagation(); if (!dialog.open) e.preventDefault(); }
    };
    const onBlur = () => { down.clear(); swallowed.clear(); BL.controls.resetAll(); hideReceipt(); };
    const onCancel = e => { e.preventDefault(); close(); };
    const onBackdrop = e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    };
    mapTab.addEventListener("click", showMap); listTab.addEventListener("click", showList); layers.addEventListener("click", changeLayer);
    guide.addEventListener("click", startGuidance); returnButton.addEventListener("click", returnToActor); waypointStop.addEventListener("click", stopGuidance);
    travel.addEventListener("click", choose); go.addEventListener("click", choose);
    // The site opens in this tab: the map closes first, so a page kept for Back comes back without it.
    const leaveForSite = () => close(true);
    visit.addEventListener("click", leaveForSite);
    closeButton.addEventListener("click", closeFromButton); dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onClose); dialog.addEventListener("click", onBackdrop);
    window.addEventListener("keydown", onDown, true); window.addEventListener("keyup", onUp, true); window.addEventListener("blur", onBlur);
    return {
      open, close,
      // For the minimap (minimap.js): where the driven Ooga or gorilla stands, and the place Guide me leads to.
      position: () => provider?.position?.() || null,
      guiding(out) {
        if (!waypointName || current() !== waypointOwner) return "";
        out.x = waypointPoint.x; out.y = waypointPoint.y; out.z = waypointPoint.z;
        return provider ? provider.label(waypointName) : "";
      },
      // The full-screen minimap offers the same walking directions and camera views as Map.
      label: name => provider?.names().includes(name) ? AREAS[current().id]?.[name]?.[2] || provider.label(name) : "",
      directionsOnly: () => !!provider?.directionsOnly(),
      guide: guideTo,
      // The corner map caches the places once the scene is ready. The panel reads them again on opening.
      canOpen,
      groupOf: name => groupFor(current()?.id, name),
      places() {
        if (!canOpen()) return [];
        const scene = current(), data = scene.navigationMap?.() || null, hub = scene.id === "hub", directions = provider.directionsOnly(), last = provider.selected();
        const names = scene.id === "keephalls" ? BL.keepHallsLayout.ROOMS.map(room => room.id) : provider.names();
        const places = names.map(name => {
          const info = AREAS[scene.id]?.[name], group = groupFor(scene.id, name), label = info?.[2] || provider.label(name);
          const point = group !== "Views" && (data ? data.points.find(p => p.name === name) : provider.target?.(name));
          const marker = !!point?.marker || group === "Exit";
          return {
            name, label, group, marker, status: info?.[3] || "",
            about: info?.[1] || point?.about || (scene.id === "arcade" ? `Walk up to the ${label} cabinet to play.` : ""),
            level: point?.level || "", layer: point?.layer || "", x: point ? point.x : NaN, z: point ? point.z : NaN,
            storey: scene.id === "keephalls" ? point.y : undefined,
            landing: !!point?.landing && !directions && provider.controlled(),
            view: !marker && !directions, guide: !!scene.navigationWaypoint?.(name, probe),
            refusal: scene.navigationStatus?.(name) || "", repo: hub ? repoOf(name) : "", selected: !marker && name === last
          };
        });
        if (scene.id === "arcade" && BL.net.state.zone.startsWith("ghost-arena")) {
          const arena = BL.arcadeModels.HAUNT.arena;
          places.unshift({ name: "arena", label: "Ghost Hunter’s Arena", group: "Play", marker: true, x: arena.x, z: arena.z,
            about: "Meet the ghost at the center of the arena to join a hunt." });
        }
        // Match each walkable world to its actual window, whether or not it also has a camera preset.
        if (scene.id === "bifrost") {
          const hall = BL.bifrostModels;
          for (let i = 0; i < hall.WINDOWS.length; i++) {
            const w = hall.WINDOWS[i];
            if (w.kind !== "travel" || !BL.scenes[w.scene]) continue;
            const point = hall.frameOf(i), place = places.find(p => p.name === w.id);
            if (place) { place.x = point.x; place.z = point.z; }
            else places.unshift({ name: w.id, label: w.name, group: "Other lands", x: point.x, z: point.z,
              about: `Walk through the ${w.name} window in the chamber.` });
          }
        }
        return places;
      },
      lands: () => canOpen() ? current().navigationLands?.() || [] : [],
      // The full minimap's `open` and `close` (minimap.js), and its word that it closed: the Map button it opened from
      // stops saying it is expanded and takes the focus back, unless a choice handed the keys to the world.
      useMerged(map) { merged = map; },
      mergedClosed(chosen) {
        if (!mergedOpen) return;
        mergedOpen = false; button.setAttribute("aria-expanded", "false");
        if (mergedFromButton && !chosen) focusInvoker();
        mergedFromButton = false;
      },
      moveTo(name) {
        if (!canOpen() || !provider.controlled() || provider.directionsOnly() || !provider.names().includes(name)) return false;
        const result = current().navigationTravel?.(name);
        if (result === true) stopGuidance();
        return result;
      },
      travel(name) {
        if (!canOpen() || provider.directionsOnly() || !provider.names().includes(name)) return "That view is unavailable right now.";
        const refusal = current().navigationStatus?.(name);
        return refusal || provider.travel(name);
      },
      connect(next) { close(); hideReceipt(); hideGuidance(); provider = next; },
      disconnect(previous) { if (provider === previous) { close(); hideReceipt(); hideGuidance(); returnButton.hidden = true; provider = null; } },
      update() {
        // (every frame, in every scene: written only as it changes, so the page's styles are not worked out again for it)
        const away = dialog.open || !current()?.navigationLooking?.();
        if (returnButton.hidden !== away) returnButton.hidden = away;
        if (savedGuide && !waypointName && current()?.id === "hub" && canOpen() && provider.position()) {
          if (!guideTo(savedGuide, null, true)) saveGuide("");
        }
        if (waypointName) {
          const scene = current(), at = performance.now(), p = provider?.position?.();
          if (scene !== waypointOwner || !p) hideGuidance();
          else if (at >= waypointAt) {
            waypointAt = at + 100;
            if (!scene.navigationWaypoint(waypointName, waypointPoint)) stopGuidance();
            else if (onReach && waypointPoint.inZone) {
              const reached = onReach;
              stopGuidance();
              reached();
            }
            else {
              const dx = waypointPoint.x - p.x, dy = waypointPoint.y - p.y, dz = waypointPoint.z - p.z;
              const distance = Math.hypot(dx, dy, dz);
              const arrived = Math.hypot(dx, dz) < 2.5 && Math.abs(dy) < 3;
              waypointArrow.hidden = arrived;
              const bridge = onReach && waypointPoint.vineBridge;
              const text = arrived ? (bridge ? "Cross the vine bridge" : waypointPoint.note || "Entrance reached · use the on-screen action")
                : bridge ? "Vine bridge" : provider.label(waypointName);
              const metres = Math.round(distance) + " m";
              if (waypointDistance.textContent !== metres) waypointDistance.textContent = metres;
              if (waypointText.textContent !== text) waypointText.textContent = text;
              waypoint.hidden = dialog.open;
              if (!waypoint.hidden && !arrived) {
                // Sample the floating arrow with the route, in units of
                // half the viewport height, including any banner offset.
                const rect = waypointArrow.getBoundingClientRect();
                anchorX = (2 * rect.left + rect.width - innerWidth) / innerHeight;
                anchorY = (innerHeight - 2 * rect.top - rect.height) / innerHeight;
              }
            }
          }
          // Keep camera motion smooth between the slower route queries.
          if (!waypoint.hidden && !waypointArrow.hidden) drawArrow(scene.camera, p, waypointPoint, anchorX, anchorY);
        }
        if (dialog.open && (!ready() || current() !== owner)) close();
        if (hinting) { if (controlsDialog.open) { remember(); endHint(); } return; }
        if (seen || hinted || current()?.id !== "hub") return;
        if (!receipt.hidden || !canOpen() || current().coachingReady === false || document.querySelector("dialog:modal, dialog[open]:not(.board-floating)")) return;
        hinted = hinting = true; hintNode = menu; hintNode.dataset.hint = "pulse";
        hintTimer = window.setTimeout(endHint, HINT_MS);
        document.addEventListener("pointerdown", onHintPress, true);
      },
      dispose() {
        close(); hideReceipt(); hideGuidance(); endHint(); returnButton.hidden = true; atlas?.dispose();
        mapTab.removeEventListener("click", showMap); listTab.removeEventListener("click", showList); layers.removeEventListener("click", changeLayer);
        guide.removeEventListener("click", startGuidance); returnButton.removeEventListener("click", returnToActor); waypointStop.removeEventListener("click", stopGuidance); provider = null;
        travel.removeEventListener("click", choose); go.removeEventListener("click", choose); visit.removeEventListener("click", leaveForSite);
        closeButton.removeEventListener("click", closeFromButton); dialog.removeEventListener("cancel", onCancel);
        dialog.removeEventListener("close", onClose); dialog.removeEventListener("click", onBackdrop);
        window.removeEventListener("keydown", onDown, true); window.removeEventListener("keyup", onUp, true); window.removeEventListener("blur", onBlur);
      }
    };
  };
  BL.destinationMap = { create };
})();
