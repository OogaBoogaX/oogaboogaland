// Personal HQ decorations. The server supplies the permanent room key and
// approved settings. Geometry lives in the room's own frame, +z toward the
// window, +x toward the bunk. Nothing here owns a collider, light or bed.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const palettes = {
    cedar: ["#4a251c", "#ad5b37", "#b34934", "#fac478"],
    lagoon: ["#192c33", "#975633", "#137877", "#f3b463"],
    midnight: ["#191b39", "#604460", "#463d83", "#ef9b79"]
  };
  // Rooms whose owner built the interior in code. It is fetched as a visitor nears the door, and only while the claim is
  // permanent, active and has no preset. The nameplate's wood is recoloured by face colour, its lettering is not.
  const INTERIORS = {
    "HQ-33": { owner: "rules-without-rulers", code: "hq-stone", module: () => BL.headquarters33,
      plate: { "74,51,25": [16, 13, 12], "143,101,56": [30, 25, 22], "156,112,64": [37, 31, 27], "58,42,24": [84, 84, 92] } }
  };
  const interiorOf = row => {
    const own = INTERIORS[row.key];
    return own && row.owner === own.owner && row.layout && !row.layout.palette && !row.expiresAt && !row.daysAway ? own : null;
  };
  // Metres to start and stop readying an interior, and the milliseconds of a frame it may take outside and inside.
  const NEAR = 30, FAR = 36, SLICE = 3, HURRY = 12;
  // A bounded canvas per decorative surface.
  const panel = (w, h, px, py, paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = px; canvas.height = py;
    paint(canvas.getContext("2d"), px, py);
    const x = w / 2, y = h / 2;
    return { verts: [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0], lines: [], castShadow: false,
      faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.36 }],
      imageSurface: { canvas, version: 1, rect: [-x, -y, w, h], background: null, tessellated: false, smooth: true } };
  };
  const dress = (room, row) => {
    const l = row.layout, [dark, wood, cloth, trim] = palettes[l.palette];
    const light = l.lighting === "ice" ? "#8fe7ff" : l.lighting === "amber" ? "#ffbe53" : dark;
    const glow = l.lighting === "off" ? 0 : 0.95, back = room.depth / 2 - 0.25, side = room.width / 2 - 0.25;
    const group = createNode({ position: { x: room.x, y: room.floor, z: room.z },
      rotation: { x: 0, y: Math.PI - room.angle, z: 0 }, visible: false });
    const parts = [];
    const slab = (x, y, z, w, h, d, color, emissive = 0.07) =>
      parts.push(box({ w, h, d, color, emissive, offset: { x, y, z } }));
    const picture = (geometry, x, y, z, yaw, pitch = 0) =>
      addChild(group, createNode({ geometry, position: { x, y, z }, rotation: { x: pitch, y: yaw, z: 0 }, sightHidden: true }));
    // Two lanterns frame the view, above the headboard and the work surface.
    for (const s of [-1, 1]) {
      slab(s * 1.6, 2.91, back, 0.38, 0.75, 0.12, dark);
      slab(s * 1.6, 2.91, back - 0.13, 0.23, 0.49, 0.2, light, glow);
      for (const y of [2.62, 3.2]) slab(s * 1.6, y, back - 0.13, 0.34, 0.09, 0.31, trim);
    }
    slab(0, 3.28, back, 2.62, 0.77, 0.14, wood);
    picture(panel(2.54, 0.69, 768, 208, (g, w, h) => {
      g.fillStyle = dark; g.fillRect(0, 0, w, h);
      g.strokeStyle = trim; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
      g.textAlign = "center"; g.fillStyle = trim; g.font = "bold 42px monospace";
      g.fillText(row.occupant || row.owner, w / 2, 78, w - 60);
      g.font = "bold 56px sans-serif"; g.fillStyle = "#fff4cc";
      g.fillText(l.welcome, w / 2, 155, w - 62);
    }), 0, 3.28, back - 0.075, Math.PI);
    // The right wall leaves a straight route to the window, the opposite
    // ladder and the standing spot between the two bunks.
    if (l.furniture !== "none") {
      const desk = l.furniture === "writing-desk", x = -side + 0.38, z = 1.5;
      slab(x, 0.85, z, 0.8, 0.12, 2.48, wood);
      slab(x + 0.4, 0.86, z, 0.018, 0.05, 2.48, trim);
      for (const end of [-1, 1]) {
        slab(x, 0.4, z + end * 1.08, 0.66, 0.8, 0.13, dark);
        if (desk && end < 0) continue;
        for (let j = 0; j < 3; j++) {
          const y = 0.21 + j * 0.23;
          slab(x, y, z + end * 0.73, 0.66, 0.215, 0.54, cloth);
          slab(x + 0.35, y, z + end * 0.73, 0.06, 0.04, 0.17, trim);
        }
      }
      if (desk) {
        slab(x - 0.16, 1.16, z, 0.07, 0.51, 0.09, dark);
        slab(x - 0.16, 1.43, z, 0.09, 0.61, 1.02, dark);
        slab(x - 0.11, 1.43, z, 0.02, 0.52, 0.93, "#10252e");
        for (let i = 0; i < 13; i++) {
          const h = 0.08 + 0.18 * (1 + Math.sin(i * 0.86)) * 0.5 + i * 0.009;
          slab(x - 0.09, 1.21 + h / 2, z + (i - 6) * 0.063, 0.02, h, 0.045, i % 3 ? "#49e3b0" : trim, 0.64);
        }
        slab(x + 0.19, 0.94, z, 0.23, 0.055, 0.69, dark);
        for (let k = 0; k < 3; k++) slab(x + 0.13 + 0.06 * k, 0.974, z, 0.036, 0.015, 0.59, "#b4b9b1");
      }
    }
    const shelf = -1.55;
    slab(-side, 1.74, shelf, 0.1, 1.82, 2.55, dark);
    for (const y of [0.86, 1.2, 2.61]) slab(-side + 0.18, y, shelf, 0.46, 0.085, 2.65, wood);
    slab(-side + 0.08, 2.53, shelf, 0.12, 0.05, 2.39, light, glow);
    for (let i = 0; i < 3; i++) {
      const x = -side + 0.22, z = shelf + (i - 1) * 0.8, piece = l.shelf[i];
      if (piece === "plant") {
        slab(x, 1.4, z, 0.28, 0.32, 0.31, "#c55e36");
        slab(x, 1.56, z, 0.32, 0.08, 0.36, trim);
        for (let j = -2; j <= 2; j++) slab(x, 1.72, z + j * 0.09, 0.21, 0.71 - Math.abs(j) * 0.21, 0.1, j % 2 ? "#3c9267" : "#72b55a");
      } else if (piece === "books") {
        for (let j = 0; j < 5; j++) {
          const h = 0.46 + (j % 3) * 0.085;
          slab(x, 1.24 + h / 2, z + (j - 2) * 0.116, 0.27, h, 0.11, [cloth, wood, "#a03537", trim, cloth][j]);
          slab(x + 0.14, 1.35, z + (j - 2) * 0.116, 0.015, 0.035, 0.09, "#ffda95");
        }
      } else if (piece === "apple") {
        slab(x, 1.28, z, 0.31, 0.08, 0.47, trim);
        slab(x, 1.49, z, 0.29, 0.34, 0.31, "#d83232");
        slab(x, 1.51, z, 0.27, 0.22, 0.4, "#d83232");
        slab(x, 1.71, z, 0.05, 0.12, 0.04, wood);
        slab(x, 1.75, z + 0.1, 0.09, 0.08, 0.18, "#7fc352");
      }
    }
    if (l.art !== "none") {
      slab(-side, 2.59, 1.5, 0.12, 1.44, 2.36, wood);
      picture(panel(2.21, 1.31, 384, 224, (g, w, h) => {
        g.fillStyle = cloth; g.fillRect(0, 0, w, h);
        g.fillStyle = "#ffda85"; g.beginPath(); g.arc(273, 74, 42, 0, 2 * Math.PI); g.fill();
        for (let j = 0; j < 3; j++) {
          g.fillStyle = [trim, wood, dark][j];
          for (let x = 0; x < w; x += 8) g.fillRect(x, 96 + j * 44 + Math.round(5 * Math.sin(x / 54 + j * 3)) * 8, 8, h);
        }
        if (l.art === "orchard") {
          g.fillStyle = dark; g.fillRect(94, 73, 17, 118);
          g.fillRect(26, 56, 154, 54); g.fillRect(52, 32, 100, 99);
          g.fillStyle = "#ff6241";
          for (const [x, y] of [[39, 78], [79, 45], [129, 96], [151, 66], [73, 102]]) g.fillRect(x, y, 16, 16);
        }
      }), -side + 0.064, 2.59, 1.5, Math.PI / 2);
    }
    if (l.rug !== "none") {
      picture(panel(2.96, 3.36, 300, 340, (g, w, h) => {
        g.fillStyle = dark; g.fillRect(0, 0, w, h);
        g.fillStyle = cloth; g.fillRect(15, 15, w - 30, h - 30);
        g.lineWidth = 5; g.strokeStyle = trim; g.strokeRect(9, 9, w - 18, h - 18);
        g.translate(w / 2, h / 2);
        if (l.rug === "diamond") {
          g.rotate(Math.PI / 4);
          for (let d = 24; d < 175; d += 35) g.strokeRect(-d / 2, -d / 2, d, d);
        } else for (let y = -120; y <= 120; y += 30) g.fillRect(-115, y, 230, 7);
      }), 0, 0.016, -1.38, 0, -Math.PI / 2);
    }
    picture(noShadow(merge(...parts)), 0, 0, 0, 0);
    return group;
  };

  const clock = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  // The same carved lintel as the fixed rooms. The eleven possible clock
  // glyphs share meshes across all doors and ticks.
  const digits = new Map();
  const digit = ch => {
    if (digits.has(ch)) return digits.get(ch);
    const rows = BL.hubModels.SIGN_GLYPHS[ch], geo = { verts: [], faces: [], lines: [], castShadow: false };
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (rows[y][x] === "1") {
      const i = geo.verts.length / 3, t = 2.5 - y;
      geo.verts.push(x, t - 1, 0, x + 1, t - 1, 0, x + 1, t, 0, x, t, 0);
      geo.faces.push({ i: [i, i + 1, i + 2, i + 3], color: [255, 191, 82], emissive: 0.7 });
    }
    digits.set(ch, geo);
    return geo;
  };
  const nameplate = (door, row) => {
    const { room, node } = door;
    const boardTop = node.position.y + node.geometry.roomLifehashSign.board[4];
    const y = row.expiresAt || row.daysAway ? (boardTop + room.ceiling) / 2 : room.floor + 4;
    const label = row.owner + (row.daysAway ? " " + row.daysAway + "d away" : "");
    const geometry = BL.headquartersModels.roomSign(room, true, label, true, !!row.expiresAt);
    const wood = interiorOf(row)?.plate;
    if (wood) for (const face of geometry.faces) if (!face.roomSignInk) face.color = wood[face.color.join()] || face.color;
    const plate = createNode({
      position: { x: room.entrance.x - Math.sin(room.angle) * 0.32, y,
        z: room.entrance.z + Math.cos(room.angle) * 0.32 },
      rotation: { x: 0, y: -room.angle, z: 0 }, geometry, matrixSignLiving: true, sightHidden: true
    });
    if (row.expiresAt) {
      const { x, z, cell } = geometry.roomLifehashSign.timer;
      for (let i = 0; i < 5; i++) addChild(plate, createNode({ position: { x: x + i * 4 * cell, y: 0, z },
        scale: { x: cell, y: cell, z: 1 }, geometry: digit("0"), matrixSignLiving: true, sightHidden: true }));
    }
    return plate;
  };
  const promptFor = (login, room) => "Help me claim my Ooga Booga Land room in my public GitHub repo " + login +
    "/ooga. Read https://github.com/OogaBoogaX/oogaboogaland/blob/rock/docs/character-repos.md#main-room first. " +
    "Use my existing linked repo if renamed. Preserve my character, wardrobe and other files. " +
    "Use standard 2 in ooga.json with mainRoom true. If I have no character files use characters: []. " +
    "Create main-room/room.json with exactly " + JSON.stringify({ format: 1, room: room.roomKey }) +
    ". Help me publish it on the default branch so OBL can check my claim. Leave the interior as is.";

  // Only offer reports for a layout actually on display in this visit.
  let displayed = null;
  const observed = name => {
    if (displayed) for (const site of displayed.values()) {
      const handle = site.occupant || site.owner;
      if (site.revision && site.layout && handle.toLowerCase() === name.toLowerCase())
        return { handle, room: site.key, revision: site.revision };
    }
    return null;
  };
  // `showBed` redraws a bed after its `dressed` bedding is set or cleared.
  const create = (root, hq, viewed, holds, assignBeds, { renderer, camera, showBed }) => {
    const doors = new Map(), sites = new Map(), visible = [], eligible = new Set();
    displayed = sites;
    for (const door of hq.hangingSigns) doors.set(door.room.roomKey, door);
    let active = true, next = 0, request = 0, offset = 0, near = null, own = null;
    let revision = 0;
    // The visitor's own claim: whose it is, the rooms it was read beside and when to read it again.
    let below = false, claim = null, claimOf = null, beside = "", claimAt = 0;
    let login = null, custom = false, backup = null, busy = false, folded = false, ready = false;
    const card = document.createElement("aside");
    card.className = "hq-claim"; card.hidden = true;
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "HQ room");
    card.innerHTML = '<header class="sound-mixer-head"><h2></h2><time></time>' +
      '<button type="button" class="modal-close" aria-label="Close room details">×</button></header>' +
      '<section class="slab"><p role="status"></p><textarea readonly hidden aria-label="Room prompt"></textarea></section>' +
      '<nav><button type="button" class="primary"></button><button type="button">Check now</button>' +
      '<button type="button" data-action="release">Give up reservation</button></nav>';
    const [title, timer, close, note, fallback, primary, check, release] = card.querySelectorAll("h2,time,button,p,textarea");
    const reopen = document.createElement("button");
    reopen.className = "hq-reopen"; reopen.type = "button"; reopen.hidden = true;
    for (const type of ["pointerdown", "mousedown", "touchstart", "keydown"])
      for (const node of [card, reopen]) node.addEventListener(type, e => e.stopPropagation());
    document.body.append(card, reopen);
    const open = room => eligible.has(room) && (!sites.has(room) || !!sites.get(room).daysAway);
    const left = site => Math.max(0, Math.ceil((site.expiresAt * 1000 - (Date.now() + offset)) / 1000));
    const render = () => {
      const site = sites.get(near), mine = site && site.owner === login, held = site?.expiresAt;
      const hidden = !near || !!site && !held && !mine && !site.daysAway;
      card.hidden = hidden || folded;
      reopen.hidden = hidden || !folded;
      if (hidden) return;
      const waiting = backup === near.roomKey, unavailable = own && !mine || backup && !waiting;
      const reserve = custom && open(near) && !unavailable && !mine;
      const label = (near.basement ? "B1 " : "HQ ") + near.index;
      title.textContent = label + " · " + (mine ? held ? "Reserved for you" : "Your room" : held ? "Reserved" : "Open");
      timer.textContent = held ? clock(left(site)) : "";
      reopen.textContent = title.textContent + " ›";
      fallback.hidden = true;
      note.textContent = !login ? "Sign in with GitHub to claim a room." :
        !ready ? "Couldn’t check your account. Try again shortly." :
        unavailable ? "You already have a room, reservation or backup claim." :
        mine && !held ? "Claimed. Publish changes in main-room/room.json to redecorate." :
        mine ? "Paste the prompt into your clanker. Publish before time runs out, then check here." +
          (site.waiting ? " If you give up the reservation, the first person in line gets the room." : "") :
        waiting ? "You’re first in line. If the reservation expires unused or is given up, this room is yours." :
        held ? site.owner + (site.waiting ? " has this hour. Someone is already first in line." :
          " has this hour. Publish a valid room first to get it if they give it up or let it expire.") :
        site?.daysAway ? site.owner + " was last seen " + site.daysAway + " days ago. All rooms are claimed. " +
          (reserve ? "Reserve this one to publish your room." : "You can claim this one through GitHub.") :
        reserve ? "Get an hour to publish your room. Your username and timer will appear above the door." :
        "Default Oogas can claim through GitHub. Paste the prompt into your clanker, publish, then check here.";
      primary.hidden = !!login && !!(!ready || mine && !held || unavailable || waiting || held && !mine && site.waiting);
      primary.textContent = !login ? "Sign in with GitHub" : reserve ? "Reserve for 1 hour" : "Copy clanker prompt";
      primary.dataset.action = !login ? "login" : reserve ? "reserve" : "copy";
      check.hidden = primary.hidden || !login || reserve;
      release.hidden = !mine || !held;
      primary.parentNode.hidden = primary.hidden && release.hidden;
      primary.disabled = check.disabled = release.disabled = busy || !!held && !left(site);
    };
    const dismiss = () => { folded = true; render(); };
    close.onclick = dismiss;
    reopen.onclick = () => { folded = false; render(); };
    card.addEventListener("click", e => { if (e.target.tagName === "BUTTON") e.target.blur(); });
    const escape = e => {
      if (!card.hidden && e.key === "Escape" && !document.querySelector("dialog:modal")) {
        e.preventDefault(); e.stopPropagation(); dismiss();
      }
    };
    document.addEventListener("keydown", escape, true);
    const act = async action => {
      const room = near, user = login;
      if (busy || !room || user !== BL.net.state.me?.login) return;
      if (action === "copy") {
        const text = promptFor(user, room);
        try {
          await navigator.clipboard.writeText(text);
          if (near === room) note.textContent = "Copied. Paste into your clanker, then check here once it’s published.";
        } catch {
          if (near === room) { fallback.value = text; fallback.hidden = false; fallback.select(); }
        }
        return;
      }
      const givingUp = action === "release", site = sites.get(room);
      if (givingUp && (!site?.expiresAt || site.owner !== user || !left(site))) return;
      busy = true; render();
      note.textContent = givingUp ? "Giving up reservation…" : action === "reserve" ? "Reserving…" : "Checking GitHub…";
      try {
        const reply = await fetch("/api/characters/repo/" + (action === "check" ? "sync" : "room"), {
          method: givingUp ? "DELETE" : "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(30000),
          body: JSON.stringify({ room: room.roomKey, expiresAt: givingUp ? site.expiresAt : undefined })
        });
        const result = await reply.json();
        if (!active) return;
        await refresh();
        if (near === room && login === user) {
          if (result.error) note.textContent = result.error;
          else if (action === "check" && !own?.layout && !backup) note.textContent = "No claim found yet. Check that your room is on the default branch.";
        }
      } catch { if (near === room) note.textContent = "Couldn’t reach the island. Try again."; }
      finally {
        busy = false;
        const current = sites.get(near);
        primary.disabled = check.disabled = release.disabled = !!current?.expiresAt && !left(current);
      }
    };
    primary.onclick = () => {
      if (primary.dataset.action === "login") location.assign("/auth/login?next=%2Fhq");
      else act(primary.dataset.action);
    };
    check.onclick = () => act("check");
    release.onclick = () => act("release");
    // Build an owner's interior a slice a frame, then upload it. Until it is all there, or if its pictures fail, the
    // room stays plain.
    const interiorSteps = function* (site, slice) {
      const { pictures, build, bedding } = site.interior.module(), { pause } = BL.buildTasks;
      let art = null, failed = false;
      pictures().then(ready => { art = ready; }, () => { failed = true; });
      while (!art && !failed) yield;
      if (failed) return;
      const { group, animate } = yield* build(site.room, art, slice);
      const sheets = yield* bedding(site.room, slice);
      for (const geometry of new Set(group.children.map(node => node.geometry))) {
        renderer.prepareGeometry(geometry, true);
        yield* pause(slice);
      }
      const bed = hq.mattresses.find(bed => bed.room === site.room && !bed.bunk);
      bed.dressed = sheets;
      showBed(bed);
      Object.assign(site, { bed, group, animate });
      addChild(root, group);
    };
    const stepInterior = (site, now, p, feet) => {
      const { room, ready } = site, reach = site.close ? FAR : NEAR;
      const close = feet < room.ceiling && (p.x - room.x) ** 2 + (feet - room.floor) ** 2 + (p.z - room.z) ** 2 <= reach * reach;
      // Walking away forgets a failed try, so the next approach asks again.
      if (site.close && !close && !site.group) ready.reset();
      site.close = close;
      site.warming = false;
      if (!close) { if (site.group) site.group.visible = false; return; }
      if (!site.group) {
        const inside = holds(room, p.x, feet, p.z, 0);
        if (inside && !site.inside) ready.commit();
        site.inside = inside;
        ready.approach();
        const working = ready.working;
        ready.step(inside ? HURRY : SLICE);
        site.warming = working || ready.working;
        if (!site.group) return;
      }
      // The hallway is dressed too, so it stays while the player is in it or near its arch, whichever way they face.
      site.group.visible = viewed(room) || holds(room, p.x, feet, p.z, 9);
      if (site.group.visible) site.animate(now, camera.position);
    };
    const remove = site => {
      if (site.ready) site.ready.reset();
      if (site.bed) { site.bed.dressed = null; showBed(site.bed); }
      if (site.group) removeChild(root, site.group);
      removeChild(root, site.plate);
      doors.get(site.room.roomKey).node.visible = true;
    };
    // Update countdown digits once a second, independent of the frame rate.
    let interval = 0, retryAt = 0;
    const tick = () => {
      let expired = false;
      for (const site of visible) if (site.expiresAt) {
        const seconds = left(site);
        site.plate.visible = seconds > 0;
        if (seconds) {
          const text = clock(seconds).padStart(5, "0");
          for (let i = 0; i < 5; i++) site.plate.children[i].geometry = digit(text[i]);
        } else expired = true;
        if (site.room === near) {
          timer.textContent = clock(seconds);
          if (!seconds) primary.disabled = check.disabled = release.disabled = true;
        }
      }
      if (expired && Date.now() >= retryAt) { retryAt = Date.now() + 10000; next = 0; }
    };
    const read = async (path, headers) => {
      const response = await fetch(path, { cache: "no-store", headers, signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Room list unavailable");
      return response.json();
    };
    // `fresh`: after a change of the visitor's own. The timer's takes the rooms the island's room read for everyone in it
    // (room-feeds.js), and the visitor's claim only downstairs, where its card is, once the rooms change or in five minutes.
    const refresh = async (fresh = true) => {
      if (!active) return;
      const generation = ++request, user = BL.net.state.me?.login;
      const stale = () => !active || generation !== request || user !== BL.net.state.me?.login;
      try {
        const shared = !fresh && await BL.roomFeeds?.read("rooms", 15000);
        // The room can take seconds to answer: ask the Worker only for a visitor still here.
        if (stale()) return;
        const feed = shared || await read("/api/characters/published?rooms=1", { "x-ooga-revisions": "1" });
        // `now` is the server's clock when the list was read, which for a shared one was a while ago.
        const { rooms, keys, now } = feed, readAt = shared ? BL.roomFeeds.at(shared) : Date.now(), around = JSON.stringify([rooms, keys]);
        let account = user === claimOf ? claim : null;
        const ask = user && (fresh || below && (!account || around !== beside || Date.now() >= claimAt));
        if (ask) account = await read("/api/characters/repo/room").catch(() => null);
        if (stale() || !Array.isArray(rooms) || rooms.length > doors.size) return;
        if (ask) { beside = around; claimAt = Date.now() + 300000; }
        claim = account; claimOf = user;
        offset = Number.isFinite(now) ? now * 1000 - readAt : 0;
        const seen = new Map();
        let timed = false;
        for (const row of rooms) {
          const door = doors.get(row.key), room = door?.room;
          if (!room) continue;
          const signature = JSON.stringify(row), old = sites.get(room);
          const site = old?.signature === signature ? old : { ...row, signature, room, plate: nameplate(door, row),
            group: row.layout?.palette ? dress(room, row) : null, interior: renderer.kind === "webgl2" ? interiorOf(row) : null };
          if (site !== old && site.interior) site.ready = BL.doorReady.create({ code: site.interior.code, scope: "hub", steps: slice => interiorSteps(site, slice) });
          if (row.expiresAt) timed = true;
          seen.set(room, site);
        }
        let changed = sites.size !== seen.size || eligible.size !== keys?.length;
        for (const [room, old] of sites) if (seen.get(room) !== old) { changed = true; remove(old); }
        if (changed || keys?.some(key => !eligible.has(doors.get(key)?.room))) revision++;
        eligible.clear();
        for (const key of keys || []) if (doors.has(key)) eligible.add(doors.get(key).room);
        sites.clear(); visible.length = 0;
        login = user; ready = !!account; custom = !!account?.custom; backup = account?.backup; own = null;
        for (const [room, site] of seen) {
          if (site.group && !site.group.parent) addChild(root, site.group);
          if (!site.plate.parent) addChild(root, site.plate);
          doors.get(room.roomKey).node.visible = !!(site.expiresAt || site.daysAway);
          if (site.owner === login || site.occupant && site.occupant === login) own = site;
          sites.set(room, site); visible.push(site);
        }
        assignBeds(sites);
        clearInterval(interval);
        if (timed) { interval = setInterval(tick, 1000); tick(); }
        render();
      } catch { /* Preserve the last good view through a failed poll. */ }
    };
    const step = (now, p, feet) => {
      const underground = feet < -4 && BL.net.state.characterRepos;
      if (underground !== below) { below = underground; if (below) next = 0; }
      if ((underground || BL.net.state.characterRepos && BL.net.state.hostId && BL.net.state.hostId === BL.net.state.selfId) && now >= next && !document.hidden && !BL.net.idle && !busy) {
        next = now + 20;
        refresh(false);
      }
      let closest = null;
      if (underground) for (let i = 0; i < hq.hangingSigns.length; i++) {
        const room = hq.hangingSigns[i].room;
        if (eligible.has(room) && holds(room, p.x, feet, p.z, 1)) { closest = room; break; }
      }
      if (BL.petPresence?.home) BL.petPresence.visit(root, sites.get(closest), closest && viewed(closest) && holds(closest, p.x, feet, p.z, 0));
      if (closest !== near) { near = closest; folded = !!own && !own.expiresAt && own.room === near; render(); }
      for (let i = 0; i < visible.length; i++) {
        const site = visible[i];
        if (site.interior) stepInterior(site, now, p, feet);
        else if (site.group) site.group.visible = viewed(site.room);
      }
    };
    const cut = hide => {
      for (let i = 0; i < visible.length; i++) {
        const { group, plate } = visible[i];
        hide(plate);
        if (group?.visible) for (let j = 0; j < group.children.length; j++) hide(group.children[j]);
      }
    };
    const dispose = () => {
      active = false;
      if (displayed === sites) displayed = null;
      document.removeEventListener("keydown", escape, true);
      clearInterval(interval); card.remove(); reopen.remove();
      for (const site of sites.values()) remove(site);
      sites.clear(); visible.length = 0;
    };
    return { step, cut, dispose, refresh, sites, open, get revision() { return revision; }, get warming() { return visible.some(site => site.warming); } };
  };
  BL.mainRoom = { create, observed };
})();
