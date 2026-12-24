(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { iconRenderer: iconRendererMod } = BL;
  const { formatLarge } = BL.game;
  const { createNode, addChild, createCamera, boundsOf } = BL.scene;
  // Contributing Oogas is roster-panel.js's, shared with the Ooga Chat app: its rows, their order (this browser's Sorted
  // by choice, `ooga-roster-sort`), Show away and the stats strip. This file hands it the island's contributors and their
  // faces, and keeps the presence, host and voice marks on its rows.
  const { STATE_LABELS } = BL.rosterPanel;
  // The free-mode icon, the favicon with its black keyed out, made once a page (hud `create`).
  let freeIcon = "", freeIconPending = false;
  const keyFavicon = (favicon) => {
    const canvas = document.createElement("canvas");
    canvas.width = favicon.width;
    canvas.height = favicon.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(favicon, 0, 0);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const brightness = Math.max(image.data[i], image.data[i + 1], image.data[i + 2]);
      const alpha = Math.max(0, Math.min(1, (brightness - 24) / 56));
      image.data[i + 3] = Math.round(alpha * 255);
      if (alpha > 0 && alpha < 1) for (let color = 0; color < 3; color++) image.data[i + color] = Math.min(255, image.data[i + color] / alpha);
    }
    ctx.putImageData(image, 0, 0);
    freeIcon = canvas.toDataURL("image/png");
    // Whichever HUD is up now wears it; a later one takes it from `freeIcon`.
    const free = document.getElementById("freeroam-icon");
    if (free) free.src = freeIcon;
  };
  const stampOf = (contributor) => contributor.lastContributionAt || contributor.lastCommitAt;
  // Local control is online only while signed in; remote presence remains independent. An NPC ghost track
  // (npc-ghosts.js) shows its own activity (a gorilla its Ooga's), never online: the player driving that character
  // is a separate body, which carries the online dot itself.
  const statusFor = (cave) => {
    const actor = cave.tooltipOwner || cave;
    const online = !cave.ghostTrack && (cave.remoteControlled || actor.remoteControlled
      || !!BL.net.state.me && (cave.controlled || actor.humanControlled));
    return online ? "online" : actor.state === "away" ? "chilling" : actor.state;
  };
  const $ = (id) => document.getElementById(id);
  let donationStats = null, liveDonors = null;
  const setDonationStats = (stats) => {
    donationStats = stats;
    if (liveDonors) liveDonors(true);
  };
  const currentDonationRate = () => {
    const live = BL.donationRate.current, saved = BL.donations.state.tally?.rate;
    return live && (!saved || live.at >= saved.at) ? live : saved;
  };
  let valuedSats, valuedPrice, donatedValueText = "";
  // The panel and pile label share today's value, including precision and
  // missing-price handling. Cache formatting for the pile's overlay loop.
  const donationValueText = () => {
    const tally = BL.donations.real ? BL.donations.state.tally : donationStats;
    const sats = tally ? BL.donations.real ? tally.sats : tally.totalSats : null;
    const price = currentDonationRate()?.usdPerBtc;
    if (!donatedValueText || sats !== valuedSats || price !== valuedPrice) {
      valuedSats = sats; valuedPrice = price;
      donatedValueText = BL.bananaPanel.valueText(sats, price);
    }
    return donatedValueText;
  };
  const MESSAGE_FADE_MS = 300;
  // The window width from which the top buttons stand as large as the equipment row's, each named inside it.
  const WIDE_BANNER = 1100;
  // The bottom-centre log holds toasts, Commons lines and timed hints in arrival
  // order. Pool at most ten plain messages. The actual line budget includes wrapping.
  const LOG_MAX = 10, LOG_LIFE_MS = 8000;
  const logFree = [], logLive = [];
  const makeLine = (className) => {
    const li = document.createElement("li");
    li.className = className;
    li.append(document.createElement("b"), document.createElement("span"), document.createElement("i"));
    li.timer = 0; li.gone = 0;
    return li;
  };
  const logDrop = (li) => {
    window.clearTimeout(li.timer); window.clearTimeout(li.gone);
    const i = logLive.indexOf(li);
    if (i >= 0) logLive.splice(i, 1);
    li.remove();
    li.removeAttribute("data-gone");
    // Its words go with it, so a pooled line keeps nobody's chat.
    li.key = ""; li.text = ""; li.name = ""; li.count = 0; li.chat = false; li.style.color = "";
    for (const c of li.children) c.textContent = "";
    logFree.push(li);
  };
  // Measure only when the contents or available space change. Read before removing anything, and retire
  // whole entries so an older message cannot come back when a newer one expires. The hint owns its timer.
  const watchMessages = () => {
    const feed = $("message-feed"), log = $("message-log");
    const fit = () => {
      let over = log.offsetHeight - feed.clientHeight, count = 0;
      while (over > 0 && count < log.children.length - 1) over -= log.children[count++].offsetHeight;
      while (count-- > 0) {
        const oldest = log.firstElementChild;
        if (oldest.dismissMessage) oldest.dismissMessage();
        else logDrop(oldest);
      }
    };
    const resize = new ResizeObserver(fit), changes = new MutationObserver(fit);
    resize.observe(feed);
    changes.observe(log, { childList: true, subtree: true });
    return () => { resize.disconnect(); changes.disconnect(); };
  };
  const logFade = (li) => {
    window.clearTimeout(li.timer);
    li.dataset.gone = "true";
    li.gone = window.setTimeout(() => logDrop(li), MESSAGE_FADE_MS);
  };
  const logLife = (li) => {
    window.clearTimeout(li.timer); window.clearTimeout(li.gone);
    li.removeAttribute("data-gone");
    li.timer = window.setTimeout(() => logFade(li), LOG_LIFE_MS);
  };
  const logWrite = (li, name, text) => {
    li.children[0].textContent = name ? name + ": " : "";
    li.children[0].hidden = !name;
    li.children[1].textContent = text;
    li.children[2].textContent = li.count > 1 ? ` ×${li.count}` : "";
  };
  const logPush = (name, text, key, color = "") => {
    const box = $("message-log");
    if (!box) return;
    const label = String(text == null ? "" : text), last = logLive[logLive.length - 1];
    if (key) {
      const was = logLive.find((li) => li.key === key);
      if (was) {
        was.text = label; was.count = 1; logWrite(was, name, label);
        if (was !== last) { logLive.splice(logLive.indexOf(was), 1); logLive.push(was); }
        box.append(was);
        logLife(was);
        return;
      }
    } else if (last && last === box.children[box.children.length - 1] && !last.key && last.text === label && last.name === name) {
      last.count++; logWrite(last, name, label); logLife(last); return;
    }
    while (logLive.length >= LOG_MAX) logDrop(logLive[0]);
    const li = logFree.pop() || makeLine("message-line");
    li.key = key || ""; li.text = label; li.name = name; li.count = 1;
    li.style.color = color;
    logWrite(li, name, label);
    box.append(li);
    logLive.push(li);
    logLife(li);
  };
  const toast = (text, key) => logPush("", text, key);
  const clearToast = (key, fade = false) => {
    const li = logLive.find((line) => line.key === key);
    if (!li) return;
    if (fade) logFade(li); else logDrop(li);
  };
  const toastShown = (key, text) => logLive.some((li) => li.key === key && li.text === text && !li.dataset.gone);
  /** A Commons line in the list too, its speaker's name before it, in `color` (another player's own, chat.js). */
  const chatLine = (name, text, color) => { logPush(String(name || ""), text, "", color || ""); const li = logLive[logLive.length - 1]; if (li) li.chat = true; };
  /** Every Commons line out of the list at once, timers and words and all (a sign-out clears this page's transcript). */
  const clearChat = () => { for (let i = logLive.length - 1; i >= 0; i--) if (logLive[i].chat) logDrop(logLive[i]); };
  // Page-owned recovery stays through scene visits, beside ordinary toasts such as payment notices.
  let reloadOffered = false;
  const offerReload = (message = "Ooga Booga Land was updated") => {
    if (reloadOffered) return;
    reloadOffered = true;
    const box = $("reload-notice"), reload = document.createElement("button");
    reload.type = "button"; reload.className = "link"; reload.textContent = "Reload";
    reload.addEventListener("click", () => location.reload(), { once: true });
    box.replaceChildren(`${message} · `, reload);
    box.hidden = false;
    $("message-stack").append(box);
    box.classList.add("show");
  };
  // A newer version live (deferred.js `stale`): besides the reload above, a line at the foot of every side-panel tab, as
  // Ooga Chat's own (its device line), which moves with its panel between the sheet's windows. Its × hides every copy
  // until the page reloads; the reload above stays.
  let updateOffered = false;
  const offerUpdate = () => {
    offerReload();
    if (updateOffered) return;
    updateOffered = true;
    const lines = [];
    // By id, wherever each panel stands: a tab dragged into a window of its own lives beside #sheet, not in it.
    for (const panel of document.querySelectorAll("#bananas-panel, #roster-panel, #players-panel, #chat-panel, #cloud-panel")) {
      const line = document.createElement("p"), words = document.createElement("span"), take = document.createElement("button"), hide = document.createElement("button");
      line.className = "reload-line";
      line.setAttribute("role", "status");
      words.textContent = "A newer Ooga Booga Land is ready.";
      take.type = hide.type = "button";
      take.className = "link";
      take.textContent = "Reload";
      take.addEventListener("click", () => location.reload(), { once: true });
      hide.className = "reload-line-close";
      hide.textContent = "×";
      hide.title = "Hide this until the page reloads";
      hide.setAttribute("aria-label", hide.title);
      hide.addEventListener("click", () => { for (const el of lines) el.remove(); }, { once: true });
      line.append(words, take, hide);
      lines.push(line);
      panel.append(line);
    }
  };
  const BOARD_STATE_KEY = "oogaboogaland.oogatron.windows.v1";
  const MAX_FLOATING_BOARDS = 12;
  const BOARD_RATIO = 550 / 368;
  const readBoardState = () => {
    try {
      const state = JSON.parse(localStorage.getItem(BOARD_STATE_KEY));
      if (!state || state.version !== 1 || !Array.isArray(state.windows)) return null;
      const windows = [];
      for (const entry of state.windows.slice(0, MAX_FLOATING_BOARDS)) {
        if (!entry || !Number.isFinite(entry.x) || entry.x < 0 || !Number.isFinite(entry.y) || entry.y < 0 && entry.controlsHidden !== true
          || !Number.isFinite(entry.width) || entry.width <= 0 || typeof entry.paused !== "boolean") continue;
        const screen = entry.screen;
        if (!screen || !["recent", "totals", "repo", "leaderboard", "merge"].includes(screen.name)) continue;
        const params = {};
        if (screen.name === "merge" && Number.isInteger(screen.params?.page)) params.page = screen.params.page;
        let valid = true;
        for (const key of ["name", "repo", "type"]) {
          const value = screen.params?.[key];
          if (value === undefined) continue;
          if (typeof value !== "string" || value.length > 256) { valid = false; break; }
          params[key] = value;
        }
        if (!valid || screen.name === "repo" && !params.name
          || screen.name === "leaderboard" && !["commits", "prs", "reviews", "issues", "comments"].includes(params.type)) continue;
        const filters = {};
        for (const kind of ["repos", "users", "types"]) {
          const values = entry.filters?.[kind];
          filters[kind] = Array.isArray(values) ? [...new Set(values.slice(0, kind === "types" ? 6 : 512)
            .filter((value) => typeof value === "string" && value.length <= 256
              && (kind !== "types" || ["commit", "pr", "review", "merge", "issue", "comment"].includes(value))))] : null;
        }
        const height = Number.isFinite(entry.height) && entry.height > 0 ? entry.height : entry.width / BOARD_RATIO;
        windows.push({ x: entry.x, y: entry.y, width: entry.width, height, paused: entry.paused, screen: { name: screen.name, params }, filters, rollup: entry.rollup === true,
          controlsHidden: entry.controlsHidden === true });
      }
      return { windows, lastUsed: Number.isInteger(state.lastUsed) ? state.lastUsed : -1,
        lastHeight: Number.isFinite(state.lastHeight) && state.lastHeight > 0 ? state.lastHeight : null,
        lastWidth: Number.isFinite(state.lastWidth) && state.lastWidth > 0 ? state.lastWidth : 440 };
    } catch { return null; }
  };
  // Sign headings and the panel tabs' icons: sign-glyphs.js and native-icons.js draw them, shared with the Ooga Chat
  // app. The tabs fill before sheet.js copies them for its windows.
  const { lettering: signLettering, letter: letterSign } = BL.signGlyphs;
  for (const el of document.querySelectorAll("[data-sign]")) letterSign(el);
  BL.nativeIcons.fill(document);
  // Icons are rasterized once into an offscreen canvas.
  const ICON_PX = 48;
  const renderIcon = (item) => {
    const canvas = document.createElement("canvas");
    const iconRenderer = iconRendererMod.createRenderer(canvas, { width: ICON_PX, height: ICON_PX, transparent: true });
    const iconRoot = createNode();
    const node = item.buildNode();
    const bounds = boundsOf(node.geometry);
    const fit = 0.62 / Math.max(bounds.radius, 0.05);
    Object.assign(node.scale, { x: fit, y: fit, z: fit });
    Object.assign(node.position, { x: -bounds.center[0] * fit, y: -bounds.center[1] * fit, z: -bounds.center[2] * fit });
    if (item.rotation) Object.assign(node.rotation, item.rotation);
    addChild(iconRoot, node);
    const iconCamera = createCamera({ fov: 32, near: 0.1, far: 20 });
    Object.assign(iconCamera.position, { x: 1.6, y: 1.4, z: 2.4 });
    Object.assign(iconCamera.target, { x: 0, y: 0, z: 0 });
    iconRenderer.render(iconRoot, iconCamera);
    iconRenderer.dispose();
    return canvas;
  };
  // Draw the carried item's actual geometry, including likenesses and skins.
  // This owns only temporary icon nodes; the character's item is never reparented.
  const renderPrimaryIcon = (canvas, geometry, tall = false) => {
    const renderer = iconRendererMod.createRenderer(canvas, { width: ICON_PX, height: ICON_PX, transparent: true });
    const root = createNode(), pivot = createNode(), item = createNode({ geometry });
    const bounds = boundsOf(geometry), fit = (tall ? 0.52 : 0.67) / Math.max(bounds.radius, 0.05);
    item.scale.x = item.scale.y = item.scale.z = fit;
    item.position.x = -bounds.center[0] * fit;
    item.position.y = -bounds.center[1] * fit;
    item.position.z = -bounds.center[2] * fit;
    pivot.rotation.z = 0.55;
    addChild(root, pivot); addChild(pivot, item);
    const camera = createCamera({ fov: 32, near: 0.1, far: 20 });
    camera.position.x = 0.8; camera.position.y = 0.45; camera.position.z = 2.7;
    camera.target.x = camera.target.y = camera.target.z = 0;
    renderer.render(root, camera);
    renderer.dispose();
  };
  // Frame only the root. Every visible part below it keeps the local pose
  // used by scene.updateLocal, including the separate turns of hand and tool.
  const copyPortraitNode = (source, excluded = null, framed = true) => {
    if (source.portraitHidden) return null;
    const copy = createNode({ geometry: source.geometry });
    if (!framed) {
      Object.assign(copy.position, source.position);
      Object.assign(copy.rotation, source.rotation);
      if (source.quaternion) copy.quaternion = source.quaternion.slice();
      if (source.poseOffset) copy.poseOffset = { ...source.poseOffset };
      copy.poseYaw = source.poseYaw;
      copy.poseLean = source.poseLean;
      copy.poseLeanY = source.poseLeanY;
      copy.poseTip = source.poseTip;
    }
    Object.assign(copy.scale, source.scale);
    copy.visible = source.visible;
    for (const child of source.children) if (child.visible && !child.portraitHidden && !excluded?.has(child)) addChild(copy, copyPortraitNode(child, excluded, false));
    return copy;
  };
  // A shell's face is its body. Start with the standing template so a seat, a
  // blink or a weapon in the player's hands can't change the silhouette.
  const bodyIcons = new WeakMap();
  const renderShellIcon = (canvas, template, px, unlit, pose) => {
    let icons = bodyIcons.get(template);
    if (!icons) bodyIcons.set(template, icons = {});
    const key = unlit ? "unlit" : "lit";
    if (!icons[key]) {
      const copies = new Map(), body = BL.models.cloneArticulated(template.root, copies), p = template.parts;
      for (const part of [p.club, p.gun, p.snack, p.dog]) if (part) copies.get(part).visible = false;
      // In the reference portrait the arms hang straight down, the open
      // gloves reaching just below the shoes. The older body has no gloves.
      const gloves = p.fingersR?.skins?.open && p.fingersL?.skins?.open;
      const armWidth = pose.width;
      for (const arm of [p.armR, p.armL]) {
        const shoulder = copies.get(arm);
        shoulder.rotation.x = shoulder.rotation.z = 0;
        if (gloves) {
          shoulder.position.x *= pose.spread;
          shoulder.position.y *= pose.drop;
          shoulder.position.z = 0;
          shoulder.scale.x *= armWidth;
          shoulder.scale.z *= armWidth;
        }
      }
      for (const fore of [p.forearmR, p.forearmL]) if (fore) copies.get(fore).rotation.x = 0;
      // Cancel the inherited arm scale at the wrists to keep the gloves full size.
      if (gloves) for (const hand of [p.fingersR, p.fingersL]) {
        const glove = copies.get(hand);
        glove.geometry = hand.skins.open;
        glove.scale.x /= armWidth;
        glove.scale.z /= armWidth;
      }
      // Fit the projected silhouette inside the round badges, including the
      // off-centre leaf and both gloves. The camera looks straight down -Z.
      const camera = createCamera({ fov: 18 }), point = new Float32Array(3);
      const top = body.position.y + p.head.position.y + boundsOf(template.headOpen).max[1];
      camera.position.y = camera.target.y = top * pose.center;
      const slope = 0.95 * Math.tan(camera.fov / 2);
      let distance = 0;
      BL.scene.updateWorld(body, null);
      BL.scene.traverseVisible(body, node => {
        if (!node.geometry) return;
        // Lift the shadows so the face and leaf read at 34 px on the dark rail.
        if (!unlit) node.highlight = pose.light;
        const v = node.geometry.verts;
        for (let i = 0; i < v.length; i += 3) {
          BL.math.mat4.transformPoint(point, node.world, v[i], v[i + 1], v[i + 2]);
          distance = Math.max(distance, point[2] + Math.hypot(point[0], point[1] - camera.target.y) / slope);
        }
      });
      camera.position.z = distance;
      const icon = document.createElement("canvas");
      const renderer = iconRendererMod.createRenderer(icon, { width: 192, height: 192, unlit });
      renderer.render(body, camera);
      renderer.dispose();
      icons[key] = icon;
    }
    const size = Math.round(px * Math.min(window.devicePixelRatio || 1, 2));
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(icons[key], 0, 0, size, size);
  };
  const renderFaceIcon = (canvas, cave, gorilla = null, px = ICON_PX, unlit = false, frame = null) => {
    if (!gorilla) {
      const pose = cave.traits.shell?.portrait || (!cave.traits.baked && BL.characterFits.get(cave.traits.name?.toLowerCase())?.crown?.portrait);
      if (pose) return renderShellIcon(canvas, cave.template || cave, px, unlit, pose);
    }
    const renderer = iconRendererMod.createRenderer(canvas, { width: px, height: px, transparent: true, unlit });
    const source = gorilla ? gorilla.visualHead || gorilla.parts.head : cave.parts.head, geometry = gorilla ? source.geometry : cave.portraitHead;
    const root = createNode(), head = copyPortraitNode(source);
    head.geometry = geometry;
    // A character can supply two opposite corners in head space. Fit the
    // button to those corners while still drawing the complete portrait.
    const box = frame?.verts.length === 6 ? boundsOf(frame) : null;
    const bounds = box && box.radius > 0 ? box : boundsOf(geometry);
    const fit = (!gorilla && cave.traits.gasMask ? 0.68 : 0.78) / Math.max(bounds.radius, 0.05);
    head.scale.x = head.scale.y = head.scale.z = fit;
    head.position.x = -bounds.center[0] * fit;
    head.position.y = -bounds.center[1] * fit;
    head.position.z = -bounds.center[2] * fit;
    addChild(root, head);
    const camera = createCamera({ fov: 28, near: 0.1, far: 20 });
    // Caveman faces are built on +Z. Keep the portrait square to that plane so
    // the mode button reads as a face instead of another angled item icon.
    camera.position.x = camera.position.y = 0;
    camera.position.z = 2.7;
    camera.target.x = camera.target.y = camera.target.z = 0;
    renderer.render(root, camera);
    renderer.dispose();
  };
  // Height alone can crop a wide stance or a tool pointing at the viewer.
  // Allow for depth on each side. Recenter a wide silhouette (a companion
  // to one side, for example) before backing up, keeping the viewing angle.
  const fitBody = (root, camera, aspect) => {
    const { mat4 } = BL.math, view = mat4.create(), localView = mat4.create(), point = new Float32Array(3);
    const slope = 0.96 * Math.tan(camera.fov / 2), widthSlope = aspect * slope;
    mat4.lookAt(view, camera.position, camera.target, { x: 0, y: 1, z: 0 });
    let back = 0, left = -Infinity, right = -Infinity;
    BL.scene.updateWorld(root);
    BL.scene.traverseVisible(root, node => {
      if (!node.geometry) return;
      const v = node.geometry.verts;
      mat4.multiply(localView, view, node.world);
      for (let i = 0; i < v.length; i += 3) {
        mat4.transformPoint(point, localView, v[i], v[i + 1], v[i + 2]);
        left = Math.max(left, point[2] * widthSlope - point[0]);
        right = Math.max(right, point[2] * widthSlope + point[0]);
        back = Math.max(back, point[2] + Math.max(camera.near, Math.abs(point[1]) / slope));
      }
    });
    if (left > 0 || right > 0) {
      camera.position.x = camera.target.x = (right - left) * 0.5;
      back = Math.max(back, (right + left) * 0.5 / widthSlope);
    }
    camera.position.y += view[6] * back;
    camera.position.z += view[10] * back;
  };
  const drawBody = (cave, camera, renderer, { excluded, aspect }) => {
    // Sample personal movements through the game's reversible draw pass.
    if (cave.root.drawPose) BL.scene.updateWorld(cave.root, cave.root.parent?.world);
    const root = createNode(), body = copyPortraitNode(cave.root, excluded);
    body.visible = true;
    body.position.y = cave.baseY;
    addChild(root, body);
    fitBody(root, camera, aspect);
    renderer.render(root, camera);
  };
  // An Ooga standing square to the view, whole, as it stands posed now: its built parts copied (hidden ones left out)
  // and turned to face the camera, `w` by `h` pixels. A podium's portraits (HALLOWEEN: the arcade's ghost hunt's winners).
  const renderBodyIcon = (canvas, cave, w, h, weapons = true) => {
    const renderer = iconRendererMod.createRenderer(canvas, { width: w, height: h, transparent: true });
    const excluded = weapons ? null : new Set([cave.parts.club, cave.parts.gun]);
    const tall = cave.visualHeight ?? cave.bodyHeight;
    // Back far enough that the view's 28 degrees take in 1.2 of its height, for room over its head and under its feet.
    const camera = createCamera({ fov: 28, near: 0.1, far: 40 }), fit = tall * 0.6 / Math.tan(14 * Math.PI / 180);
    camera.position.x = 0; camera.position.y = tall * 0.55; camera.position.z = fit;
    camera.target.x = 0; camera.target.y = tall * 0.5; camera.target.z = 0;
    try {
      const draw = cave.root.drawPose ? BL.scene.withDrawPoses(drawBody) : drawBody;
      draw(cave, camera, renderer, { excluded, aspect: w / h });
    } finally { renderer.dispose(); }
  };
  const create = ({ roster, healthEnabled = false, signal = null, escapeHeld = null }) => {
    const lifetime = signal ? null : new AbortController();
    signal = signal || lifetime.signal;
    // The Bananas panel's markup (banana-panel.js, shared with the Ooga Chat app): built and lettered on the first visit,
    // then kept for the page life, before the panel's actions are gathered.
    if (!$("bananas-panel").querySelector(".banana-slab")) for (const sign of BL.bananaPanel.build($("bananas-panel"), { ids: true }).querySelectorAll("[data-sign]")) letterSign(sign);
    // So too the title, Sorted by and list of Contributing Oogas (roster-panel.js), once a page.
    if (!$("roster-panel").querySelector("[data-roster]")) for (const sign of BL.rosterPanel.build($("roster-panel"), { ids: true }).querySelectorAll("[data-sign]:not([aria-label])")) letterSign(sign);
    const el = {
      rosterPanel: $("roster-panel"),
      donationMessageLabel: $("donation-message-label"),
      bananaPanel: $("bananas-panel"),
      subtitle: $("subtitle"),
      topbar: document.querySelector(".topbar"), brand: document.querySelector(".brand"), stage: $("stage"),
      clock: $("world-clock"), block: $("world-block"),
      equipment: $("equipment-hud"), equipmentRow: document.querySelector(".weapon-equipment-row"), attack: $("attack-hud"),
      micNote: $("mic-note"),
      actions: [...document.querySelectorAll("[data-action]")],
      board: $("board-modal"), boardTitle: $("board-title"), boardScreen: $("board-screen"), boardCaption: $("board-caption"), boardNote: $("board-note"),
      boardDots: $("board-dots"), boardPrev: $("board-prev"), boardNext: $("board-next"), boardHelp: $("board-help"),
      boardHead: $("board-head"), boardPause: $("board-pause"), boardResize: $("board-resize"),
      act: $("act"),
      mode: $("mode-hud"),
      view: $("view-hud"),
      modeDestination: $("destination-hud"),
      modeDestinationLabel: $("destination-hud-label"),
      modeFree: $("freeroam-icon"),
      modeFace: $("mode-face-icon"),
      modeHealth: $("mode-health"),
      modeHealthFill: $("mode-health-fill"),
      modeDestinationName: $("detached-destination-name"),
      primary: $("primary-hud"),
      primaryIcon: $("primary-icon"),
      gorillaSmash: $("gorilla-smash-hud"),
      gorillaStrength: $("gorilla-strength"),
      gorillaStrengthFill: $("gorilla-strength-fill"),
      weapon: $("weapon-hud"),
      weaponToggle: $("weapon-hud"),
      weaponReadout: $("weapon-readout"),
      weaponLabel: $("weapon-ammo-label"),
      weaponAmmo: $("weapon-ammo-count"),
      weaponCompact: $("weapon-ammo-compact"),
      weaponMagazine: $("weapon-magazine"),
      weaponBananas: [...$("weapon-magazine").querySelectorAll(".weapon-banana")],
      magazine: $("magazine-hud"),
      magazineIcon: $("magazine-hud").querySelector(".magazine-icon"),
      magazineFront: $("magazine-front"),
      magazineAmmo: $("magazine-ammo"),
      magazineBananas: [...$("magazine-front").querySelectorAll(".magazine-banana")],
      magazineLowAmmo: $("magazine-ammo-low"),
      magazineRearBananas: [...$("magazine-back").querySelectorAll(".magazine-banana")],
      jetpack: $("jetpack-hud"),
      jetpackCompactFuel: $("jetpack-fuel-compact"),
      jetpackCompactFill: $("jetpack-fuel-compact-fill"),
      messageStack: $("message-stack"),
      tooltip: $("tooltip"),
      tooltipText: $("tooltip-text"),
      tooltipHealth: $("tooltip-health"),
      tooltipHealthFill: $("tooltip-health-fill"),
      hint: $("hint"),
      sheet: $("sheet"),
      recipe: $("recipe"),
      recipeText: $("recipe-text")
    };
    // The free-mode icon is the favicon keyed out of its black: worked once a page (`freeIcon`, kept across scenes) in an
    // idle moment, as its pixel pass and PNG encoding cost a long task when they ran in the image's load.
    if (freeIcon) el.modeFree.src = freeIcon;
    else if (!freeIconPending) {
      freeIconPending = true;
      const favicon = new Image();
      favicon.onload = () => (window.requestIdleCallback || ((fn) => window.setTimeout(fn, 1)))(() => keyFavicon(favicon), { timeout: 2000 });
      favicon.src = document.querySelector('link[rel="icon"][sizes="64x64"]').href;
    }
    const sheet = BL.sheet.create({ signal });
    sheet.setPlaying(document.body.classList.contains("arcade-game"));
    el.primary.hidden = true;
    el.gorillaSmash.hidden = true;
    el.mode.hidden = true;
    el.mode.dataset.health = String(healthEnabled);
    el.modeHealth.hidden = true;
    el.weapon.hidden = true;
    el.magazine.hidden = true;
    el.jetpack.hidden = true;
    const listeners = [watchMessages()];
    const on = (target, type, fn, opts) => {
      target.addEventListener(type, fn, typeof opts === "boolean" ? { capture: opts, signal } : { ...opts, signal });
      listeners.push(() => target.removeEventListener(type, fn, opts));
    };
    // The window's size for the nameplate, read on resize: `innerWidth` read each frame after the HUD's writes forces a
    // layout on a phone's viewport.
    let viewW = window.innerWidth, viewH = window.innerHeight;
    on(window, "resize", () => { viewW = window.innerWidth; viewH = window.innerHeight; });
    // Fit each environment's controls between the title and clock when their actual visible widths allow it.
    // Observers only schedule a pass after layout or equipment changes; ammo and animation never poll it.
    const bannerScene = document.body.dataset.activeScene;
    const setBanner = (foot, corner, edge) => {
      if (sheet.setBanner(foot, corner, edge)) for (const popup of floatingBoards) popup.fit();
    };
    {
      const presets = el.topbar.querySelector(`.presets[data-scene="${bannerScene}"]`);
      let bannerFrame = 0;
      const bannerStyle = (node, property, value) => {
        if (node.style.getPropertyValue(property) !== value) node.style.setProperty(property, value);
      };
      // A box measured in the stage's own layout, which the banner's controls are placed in: a cabinet zoom's scale and
      // offset on the stage (Cloud Hopper's ride up out of the glass) never reach them, and nothing measures again once
      // the zoom lets go, since a transform resizes nothing the observers watch.
      const stage = { left: 0, top: 0, k: 1 };
      const inStage = (node) => {
        const r = node.getBoundingClientRect();
        return { left: (r.left - stage.left) / stage.k, right: (r.right - stage.left) / stage.k,
          top: (r.top - stage.top) / stage.k, bottom: (r.bottom - stage.top) / stage.k, width: r.width / stage.k };
      };
      // The new layout (game-menu.js): the rail at the top right, and at the top left the equipment row (beside the rail
      // when it fits, else under it) with the place's own strip after it or under it.
      const fitNext = () => {
        // Read before any write below: the stage's width does not move with the banner, and reading it after them forced a
        // second layout.
        const box = el.stage.getBoundingClientRect(), stageWidth = el.stage.offsetWidth;
        stage.left = box.left; stage.top = box.top; stage.k = stageWidth ? box.width / stageWidth : 1;
        // The edges keep the same gap as the rail does (style.css `--ui-gap`).
        // The equipment stands as tall as the rail's buttons, on every screen.
        const railNode = $("rail"), phone = window.innerWidth <= 720;
        let rail = inStage(railNode), count = 0, buttonHeight = 0, firstTwo = 0;
        for (const button of el.equipmentRow.children) if (!button.hidden && getComputedStyle(button).display !== "none") { count++; buttonHeight = Math.max(buttonHeight, button.offsetHeight); if (count <= 2) firstTwo += button.offsetWidth; }
        const scale = !buttonHeight ? 0.8 : Math.min(0.9, (rail.bottom - rail.top) / buttonHeight);
        // The rail's buttons and the equipment's stand equally far apart on screen, by whole pixels, since a part of one is
        // drawn wider between some buttons than others. Measured again after, so everything placed from the rail's edge sees it.
        const apart = phone ? 6 : 8;
        bannerStyle(railNode, "--rail-gap", `${apart}px`);
        bannerStyle(el.equipmentRow, "--hub-equipment-gap", `${apart / scale}px`);
        rail = inStage(railNode);
        const gutter = parseFloat(getComputedStyle(document.body).getPropertyValue("--ui-gap")) || 6;
        const banner = phone ? "compact" : "full";
        if (el.equipment.dataset.banner !== banner) el.equipment.dataset.banner = banner;
        bannerStyle(el.equipment, "--hub-equipment-scale", String(scale));
        // As many of the equipment's buttons as fit left of the rail stand on its row, and the rest wrap onto rows under
        // them, as far apart down as across (style.css: `--hub-equipment-wrap` is that room in the row's own pixels).
        // Where not even the first two fit there (the Ember Den's chips on a phone), all of them stand under the rail.
        const under = count > 0 && firstTwo * scale + (count > 1 ? apart : 0) > rail.left - gutter * 2;
        bannerStyle(el.equipmentRow, "--hub-equipment-wrap", `${Math.max(0, ((under ? stageWidth : rail.left) - gutter * 2) / scale)}px`);
        // `free`: where the rail's row is free from, left of the rail (the mic note stands there where it fits, `placeMic`);
        // `last…`: the last row of buttons, where the place's own strip goes on where it fits.
        let rowTop = rail.top, rowBottom = rail.bottom, rowRight = gutter, free = gutter, rows = under ? 1 : 0;
        let lastTop = rail.top, lastBottom = rail.bottom, lastRight = gutter;
        if (count) {
          const top = under ? rail.bottom + apart : (rail.top + rail.bottom - buttonHeight * scale) / 2;
          bannerStyle(el.equipment, "--hub-equipment-top", `${top}px`);
          bannerStyle(el.equipment, "--hub-equipment-left", `${gutter}px`);
          rowTop = Math.min(rowTop, top);
          for (const button of el.equipmentRow.children) {
            if (button.hidden || getComputedStyle(button).display === "none") continue;
            const at = inStage(button);
            if (!rows || at.top > lastBottom - 1) { rows++; lastTop = at.top; lastBottom = at.bottom; lastRight = gutter; }
            lastBottom = Math.max(lastBottom, at.bottom); lastRight = Math.max(lastRight, Math.ceil(at.right));
            if (rows === 1) free = lastRight;
            rowRight = Math.max(rowRight, lastRight); rowBottom = Math.max(rowBottom, at.bottom);
          }
        }
        let controlsBottom = rowBottom, controlsRight = rowRight;
        if (presets && !presets.hidden && getComputedStyle(presets).display !== "none" && presets.offsetHeight) {
          // After the equipment's last row where it fits there (left of the rail on the rail's row), else on a row of its
          // own under them.
          const onRail = rows <= 1, left = lastRight + (count ? 12 : 0);
          const beside = left + presets.offsetWidth <= (onRail ? rail.left : stageWidth) - gutter;
          const top = !beside ? rowBottom + 8 : onRail ? (rail.top + rail.bottom - presets.offsetHeight) / 2 : (lastTop + lastBottom - presets.offsetHeight) / 2;
          const from = beside ? left : gutter;
          bannerStyle(presets, "--banner-presets-top", `${top}px`);
          bannerStyle(presets, "--banner-presets-left", `${from}px`);
          bannerStyle(presets, "--banner-presets-width", `${Math.max(0, (beside && onRail ? rail.left : window.innerWidth) - from - gutter)}px`);
          controlsBottom = Math.max(controlsBottom, top + presets.offsetHeight);
          controlsRight = Math.max(controlsRight, Math.ceil(from + presets.offsetWidth));
          if (beside && onRail) free = Math.ceil(from + presets.offsetWidth);
        }
        // The mic note is measured while the layout is still clean, before the writes after it: the body's properties
        // restyle the whole page, and a read after them forced it again.
        micRow = { left: free, right: rail.left, top: rail.top, bottom: rail.bottom, below: controlsBottom + 8,
          width: stageWidth, controls: Math.max(free, controlsRight), foot: controlsBottom + rowTop, setBanner };
        placeMic();
        const bottom = `${controlsBottom + 8}px`;
        bannerStyle(el.messageStack, "--hub-equipment-bottom", bottom);
        bannerStyle(el.micNote, "--hub-equipment-bottom", bottom);
        bannerStyle(document.body, "--banner-controls-bottom", bottom);
        // The rail's corner, from its left edge to the screen's right, which a screen over the banner leaves it (the
        // Ember Den's table view, poker-panel.css).
        bannerStyle(document.body, "--rail-room", `${Math.ceil(stageWidth - rail.left)}px`);
      };
      const radar = $("minimap"), touch = window.matchMedia("(pointer: coarse)");
      const fitBanner = () => {
        bannerFrame = 0;
        if (document.body.dataset.activeScene !== bannerScene) return;
        if (touch.matches) {
          // The drawer lifts both buttons. Combat adds Attack and puts Jump above it.
          const jump = el.act.getBoundingClientRect(), attack = el.attack.getBoundingClientRect();
          const limit = Math.min(jump.height ? jump.top : viewH, attack.height ? attack.top : viewH);
          bannerStyle(radar, "--map-limit", Math.floor(limit) + "px");
        }
        if (document.body.dataset.ui === "next") { fitNext(); return; }
        // The Sign in button's and the bell's room, set before the clock is measured: the clock stands clear of them. The
        // bell stands left of the Sign in button where that shows (`--hub-banner-bell-slot`, the buttons right of it).
        const accountWidth = accountTop().offsetWidth, bellWidth = bellTop().offsetWidth;
        bannerStyle(el.topbar, "--hub-banner-account", `${(accountWidth ? accountWidth + 8 : 0) + (bellWidth ? bellWidth + 8 : 0)}px`);
        bannerStyle(el.topbar, "--hub-banner-bell-slot", accountWidth ? "3" : "2");
        const box = el.stage.getBoundingClientRect();
        stage.left = box.left; stage.top = box.top; stage.k = el.stage.offsetWidth ? box.width / el.stage.offsetWidth : 1;
        const brand = inStage(el.brand), clock = inStage(el.clock), block = inStage(el.block);
        const topbar = getComputedStyle(el.topbar), row = getComputedStyle(el.equipmentRow);
        const fontSize = parseFloat(getComputedStyle(el.clock).fontSize) || 22;
        const scale = Math.max(0.7, Math.min(0.85, 0.7 + (fontSize - 13) / 60));
        const leftEdge = brand.right + 12, measured = Math.min(clock.left, block.width ? block.left : clock.left) - 12 - leftEdge;
        // The clock stands left of the two buttons and the Sign in button, so it moves with their width. Work out the room
        // there would be beside the small buttons and beside the wide ones, so the choice never depends on the last one.
        const topEdge = Math.min(brand.top, clock.top, block.top), bottomEdge = Math.max(brand.bottom, clock.bottom, block.bottom);
        const narrowSide = Math.round(Math.max(28, Math.min(36, bottomEdge - topEdge))), wideSide = Math.round(78 * scale);
        const shownWidth = parseFloat(topbar.getPropertyValue("--hub-banner-button-w")) || parseFloat(topbar.getPropertyValue("--hub-banner-button")) || 36;
        const buttons = 2 + (accountWidth ? 1 : 0) + (bellWidth ? 1 : 0);
        const narrowRoom = measured + buttons * (shownWidth - narrowSide), wideRoom = measured + buttons * (shownWidth - wideSide);
        let presetWidth = 0, presetCount = 0;
        if (presets && !presets.hidden && getComputedStyle(presets).display !== "none") {
          for (const button of presets.children) {
            if (button.hidden || getComputedStyle(button).display === "none") continue;
            presetWidth += button.offsetWidth; presetCount++;
          }
          presetWidth += Math.max(0, presetCount - 1) * (parseFloat(getComputedStyle(presets).columnGap) || 0);
        }
        let compactWidth = 0, count = 0, expanded = false;
        for (const button of el.equipmentRow.children) {
          if (button.hidden || getComputedStyle(button).display === "none") continue;
          compactWidth += button === el.weapon ? 78 : button.offsetWidth;
          if (button === el.weapon) expanded = button.dataset.equipped === "true" && button.dataset.skin !== "ghost";
          count++;
        }
        compactWidth += Math.max(0, count - 1) * (parseFloat(row.columnGap) || 0);
        const presetSpace = presetWidth + (presetCount && count ? 12 : 0);
        // On a wide screen with the row in the banner the top buttons stand as large as the row's, each named inside it.
        const fullWidth = (compactWidth + (expanded ? 140 : 0)) * scale + presetSpace;
        const wide = window.innerWidth >= WIDE_BANNER && fullWidth <= wideRoom;
        const banner = wide || fullWidth <= narrowRoom ? "full" : compactWidth * scale + presetSpace <= narrowRoom ? "compact" : "below";
        const paddingLeft = parseFloat(topbar.paddingLeft) || 0, paddingRight = parseFloat(topbar.paddingRight) || 0;
        // Below the title (a phone), the row sits close under the banner's text and near the screen's left edge, still
        // inside a notch's safe area.
        const belowLeft = Math.max(4, paddingLeft - 4);
        const top = banner === "below" ? bottomEdge + 4 : (topEdge + bottomEdge - 52 * scale) / 2;
        // The controls and sound buttons at the top right. With the row below the title (a phone) they take its buttons'
        // size and margins: as tall as they are, 4px from the top and right edges and from each other, inside any safe
        // area. Otherwise they stand in line with the row: as tall as the banner's text (28 to 36px), their tops level with
        // the row's buttons' tops, 8px from the right edge (past any safe area) and from each other.
        const below = banner === "below", paddingTop = parseFloat(topbar.paddingTop) || 0;
        const side = below || wide ? Math.round(52 * scale) : narrowSide;
        bannerStyle(el.topbar, "--hub-banner-button", `${side}px`);
        bannerStyle(el.topbar, "--hub-banner-button-w", `${wide ? wideSide : side}px`);
        if (el.topbar.dataset.bannerLabels !== String(wide)) el.topbar.dataset.bannerLabels = String(wide);
        bannerStyle(el.topbar, "--hub-banner-button-top", `${below ? Math.max(4, paddingTop - 6) : Math.round(top * 10) / 10}px`);
        bannerStyle(el.topbar, "--hub-banner-button-right", below ? `${Math.max(4, paddingRight - 4)}px` : "calc(var(--safe-right) + 8px)");
        bannerStyle(el.topbar, "--hub-banner-button-gap", `${below ? 4 : 8}px`);
        if (el.equipment.dataset.banner !== banner) el.equipment.dataset.banner = banner;
        bannerStyle(el.equipment, "--hub-equipment-scale", String(scale));
        bannerStyle(el.equipment, "--hub-equipment-left", `${banner === "below" ? belowLeft : leftEdge}px`);
        bannerStyle(el.equipment, "--hub-equipment-top", `${top}px`);
        bannerStyle(el.equipment, "--hub-equipment-width", `${Math.max(0, window.innerWidth - paddingLeft - paddingRight) / scale}px`);
        const equipmentHeight = count ? el.equipmentRow.offsetHeight * scale : 0;
        let controlsBottom = top + equipmentHeight, controlsRight = Math.ceil(leftEdge + (compactWidth + (expanded ? 140 : 0)) * scale);
        if (presets && presetCount) {
          const presetTop = banner === "below" ? top + equipmentHeight + (count ? 8 : 0) : (topEdge + bottomEdge - 28) / 2;
          const equipmentWidth = (compactWidth + (banner === "full" && expanded ? 140 : 0)) * scale;
          const presetLeft = banner === "below" ? belowLeft : leftEdge + equipmentWidth + (count ? 12 : 0);
          bannerStyle(presets, "--banner-equipment-right", `${inStage(el.equipmentRow).left + equipmentWidth + 8}px`);
          bannerStyle(presets, "--banner-presets-top", `${presetTop}px`);
          bannerStyle(presets, "--banner-presets-left", `${presetLeft}px`);
          bannerStyle(presets, "--banner-presets-width", `${Math.max(0, window.innerWidth - presetLeft - paddingRight)}px`);
          controlsBottom = Math.max(controlsBottom, presetTop + presets.offsetHeight);
          controlsRight = Math.ceil(presetLeft + presetWidth);
        }
        const bottom = `${Math.max(bottomEdge, controlsBottom) + 8}px`;
        bannerStyle(el.messageStack, "--hub-equipment-bottom", bottom);
        bannerStyle(el.micNote, "--hub-equipment-bottom", bottom);
        // Where the banner's controls end, for a scene's own strip under them (Ooga Mine's).
        bannerStyle(document.body, "--banner-controls-bottom", bottom);
        if (bannerScene === "hub") {
          micRow = { below: Math.max(bottomEdge, controlsBottom) + 8 };
          placeMic();
        }
        // As high as a panel may reach: as far under the banner's buttons as they stand under the screen's top.
        const foot = Math.round(Math.max(bottomEdge, controlsBottom) + (below ? 4 : top));
        bannerStyle(document.body, "--banner-foot", `${foot}px`);
        setBanner(foot, below ? foot : Math.round(Math.max(clock.bottom, block.bottom, top + side + top)), controlsRight);
      };
      const scheduleBanner = () => {
        if (!bannerFrame) bannerFrame = window.requestAnimationFrame(fitBanner);
      };
      const bannerResize = new ResizeObserver(scheduleBanner), bannerEquipment = new MutationObserver(scheduleBanner);
      // Cabinet zooms resize the stage without changing the viewport or the title's own size.
      for (const node of [el.topbar, el.brand, el.clock, el.block, el.equipmentRow, accountTop(), bellTop(), $("rail")]) bannerResize.observe(node);
      // Jump can move without resizing when the combat button or drawer changes state.
      for (const node of [el.act, el.attack, el.sheet]) bannerResize.observe(node);
      bannerEquipment.observe(el.attack, { attributes: true, attributeFilter: ["hidden"] });
      bannerEquipment.observe(el.sheet, { attributes: true, attributeFilter: ["data-open", "data-sticks", "data-dock"] });
      on(touch, "change", scheduleBanner);
      if (bannerScene === "hub") {
        // HQ is built after the HUD, sometimes several frames later. Watch for the row only until it mounts.
        const attach = () => {
          const action = document.querySelector(".banner-action");
          if (!action) return;
          mount.disconnect();
          bannerResize.observe(action);
        };
        const mount = new MutationObserver(attach);
        mount.observe(document.body, { childList: true });
        attach();
        bannerResize.observe($("duel-stack"));
        listeners.push(() => mount.disconnect());
      }
      if (presets) {
        bannerResize.observe(presets);
        bannerEquipment.observe(presets, { attributes: true, subtree: true, childList: true, characterData: true, attributeFilter: ["hidden", "disabled"] });
      }
      for (const button of el.equipmentRow.children) bannerEquipment.observe(button, {
        attributes: true, attributeFilter: button === el.weapon ? ["hidden", "data-equipped", "data-skin"] : ["hidden"]
      });
      on(window, "resize", scheduleBanner);
      listeners.push(() => {
        micRow = null;
        radar.style.removeProperty("--middle-bottom");
        radar.style.removeProperty("--map-limit");
        bannerResize.disconnect();
        bannerEquipment.disconnect();
        window.cancelAnimationFrame(bannerFrame);
        if (presets) for (const property of ["--banner-presets-top", "--banner-presets-left", "--banner-presets-width", "--banner-equipment-right"]) presets.style.removeProperty(property);
        delete el.equipment.dataset.banner;
        for (const property of ["--hub-equipment-scale", "--hub-equipment-left", "--hub-equipment-top", "--hub-equipment-width"]) el.equipment.style.removeProperty(property);
        el.messageStack.style.removeProperty("--hub-equipment-bottom");
        el.micNote.style.removeProperty("--hub-equipment-bottom");
        document.body.style.removeProperty("--banner-controls-bottom");
        document.body.style.removeProperty("--banner-foot");
        for (const property of ["--hub-banner-button", "--hub-banner-button-w", "--hub-banner-button-top", "--hub-banner-button-right", "--hub-banner-button-gap", "--hub-banner-account", "--hub-banner-bell-slot"]) el.topbar.style.removeProperty(property);
        delete el.topbar.dataset.bannerLabels;
      });
      scheduleBanner();
    }
    let hintTimer = 0, hintHideTimer = 0, copyTimer = 0;
    // Contributing Oogas (roster-panel.js, shared with the Ooga Chat app), its rows kept for the page life. The island
    // hands it its contributors, their contribution state and age (contributors.js), their faces from this page's own
    // renderer and the presence the scene reports.
    const onCloud = (name) => {
      for (const c of BL.net.state.clouds) if (c.character === name) return true;
      return false;
    };
    // An invited guest's avatar (contributors.js `addInvited`) is no contributor's, so it is left off the list.
    const rosterPanel = BL.rosterPanel.create(el.rosterPanel, {
      roster: roster.filter((contributor) => !contributor.invited), stamp: stampOf, login: (contributor) => loginOf(contributor), joinedAt: (contributor) => joinedAt(contributor, BL.characters.get(contributor.name)),
      stateFor: (contributor) => BL.contributors.contributionStateFor(contributor), ageLabel: (contributor) => BL.contributors.contributionAgeLabel(contributor),
      stats: () => liveStats || BL.jumbotronData, face: faceOf,
      // A scene's local driver needs a signed-in account; remote drivers and the room's signed-in identities remain
      // online independently.
      // An Ooga Chat speaker on a cloud (`net.state.clouds`) wears Ooga Chat's purple dot, as their row in Online Oogas does.
      online: (row) => onCloud(row.contributor.name) ? "cloud" : row.sceneOnline && !!BL.net.state.me || row.remoteOnline || row.netOnline,
      // The visitor's own mark mutes and unmutes their microphone; anyone else's mutes them for this visitor.
      voice: (button) => {
        if (button.dataset.self === "true") BL.voice.toggle();
        else BL.voice.muteLocal(Number(button.dataset.player), button.getAttribute("aria-pressed") !== "true");
      }
    });
    const rosterRows = rosterPanel.rows, setRosterRow = rosterPanel.setRow, showOnline = rosterPanel.showOnline;
    listeners.push(() => rosterPanel.dispose());
    listeners.push(BL.net.subscribeClouds(() => { for (const row of rosterRows.values()) showOnline(row); }));
    // Contribution data and its age stay live even in rooms with only one local Ooga.
    // Preserve the scene's presence flags when refreshing activity across the whole panel.
    const refreshRosterActivity = () => {
      if (document.hidden) return;
      for (const row of rosterRows.values()) setRosterRow(row.contributor.name, null, null, row.sceneOnline, row.remoteOnline);
    };
    listeners.push(BL.contributors.subscribe(refreshRosterActivity));
    const rosterTimer = window.setInterval(refreshRosterActivity, 60000);
    listeners.push(() => window.clearInterval(rosterTimer));
    on(document, "visibilitychange", refreshRosterActivity);
    // The page-level pass updates presence without changing contribution order.
    liveRows = rosterRows;
    // A fresh oogatron reading refills every open stats strip.
    listeners.push(BL.oogatronLive.subscribe((event) => {
      if (event.type !== "stats") return;
      liveStats = BL.activityRepos.normalizeStats(event.stats);
      rosterPanel.statsChanged();
    }));
    liveOnline = showOnline;
    showVoices();
    // The Bananas panel (banana-panel.js, shared with the Ooga Chat app) fills from donations.js; here its price is the
    // 2140data socket's while it or the pile's value shows, and the demo's tally stands in while donations are simulated.
    const bananas = BL.bananaPanel.create(el.bananaPanel, { demo: () => donationStats, rate: currentDonationRate,
      visible: () => BL.sheet.visible(el.bananaPanel) });
    let stopBananaRate = null, pileValueVisible = false;
    const watchBananaRate = () => {
      const visible = !document.hidden && (pileValueVisible || BL.sheet.visible(el.bananaPanel));
      if (visible && !stopBananaRate) stopBananaRate = BL.donationRate.watch(bananas.showRate);
      else if (!visible && stopBananaRate) { stopBananaRate(); stopBananaRate = null; }
      if (visible) bananas.showRate();
    };
    const setPileValueVisible = (visible) => {
      if (pileValueVisible === visible) return;
      pileValueVisible = visible;
      watchBananaRate();
    };
    const bananaRateObserver = new MutationObserver(watchBananaRate);
    bananaRateObserver.observe(el.bananaPanel, { attributes: true, attributeFilter: ["hidden"] });
    bananaRateObserver.observe(el.sheet, { attributes: true, attributeFilter: ["data-open", "hidden"] });
    on(document, "visibilitychange", watchBananaRate);
    on(document, "sheetchange", watchBananaRate);
    listeners.push(() => {
      bananaRateObserver.disconnect();
      if (stopBananaRate) stopBananaRate();
      bananas.dispose();
    });
    watchBananaRate();
    // The donation popup's message field names the API's bar.
    const showMessageBar = () => {
      el.donationMessageLabel.textContent = `Banana message (up to 280 characters, with a tip of ${BL.bananaPanel.BANANA_COUNT.format(BL.donations.messageMinSats)} sats or more)`;
    };
    listeners.push(BL.donations.subscribeState(showMessageBar));
    showMessageBar();
    liveDonors = bananas.refresh;
    const setStats = (stats) => {
      setDonationStats(stats);
    };
    let actLabel = el.act.textContent;
    const setAct = (label) => {
      if (label === actLabel) return;
      actLabel = label;
      el.act.textContent = label;
    };
    let actionHandler = null;
    const DETACHED_NAMES = { pile: "Pile", lab: "EntropyLab", mirror: "Ooga Booga Land", underground: "HQ", "hq-balcony": "HQ balcony", basement: "B1", "b1-balcony": "B1 balcony", disc: "Disc", mempool: "Mempool Rainforest", factory: "LN Factory", arcade: "Ooga Arcade", bca: "B.C.A.", bifrost: "₿IFRÖST", timechain: "Timechain Sphere", repos: "Merge Rock" };
    let destinationLabels = DETACHED_NAMES, mapViews = null;
    let destinationNames = [];
    let detachedPreset = "pile", detachedNameShown = false, detachedSelectionShown = false, areaLabel = "";
    el.modeDestination.disabled = false;
    el.modeDestination.title = "Map · choose a destination";
    el.modeDestinationLabel.textContent = "Map. Choose a destination";
    const setDestinations = (names, labels = DETACHED_NAMES) => {
      destinationLabels = labels;
      destinationNames = names.filter(name => destinationLabels[name]);
      if (!destinationLabels[detachedPreset] && destinationNames.length) detachedPreset = destinationNames[0];
      el.modeDestination.hidden = !modeVisible || !destinationNames.length;
    };
    const mapProvider = {
      target: name => mapViews?.[name]?.target,
      names: () => destinationNames, label: name => destinationLabels[name], selected: () => detachedPreset,
      controlled: () => document.body.dataset.activeScene === "hub" && !!(modeActor || gorillaEntry),
      directionsOnly: () => !!gorillaEntry,
      available: () => modeVisible && destinationNames.length > 0 && !el.modeDestination.hidden,
      position: () => (gorillaEntry || modeActor)?.root.position || null,
      travel: name => actionHandler ? actionHandler("mode-preset", name) : false
    };
    const setMapViews = views => { mapViews = views; };
    BL.destinationMap.connect(mapProvider);
    let destinationAnchored = false, destinationX = 0, destinationY = 0, destinationZ = 0;
    let destinationLabelTimer = 0;
    const showDestinationLabel = text => {
      if (el.modeDestinationName.textContent !== text) el.modeDestinationName.textContent = text;
      window.clearTimeout(destinationLabelTimer);
      el.modeDestinationName.classList.toggle("show", !!text);
      destinationLabelTimer = text ? window.setTimeout(() => {
        destinationLabelTimer = 0;
        el.modeDestinationName.classList.remove("show");
      }, 3000) : 0;
    };
    const showAreaLabel = () => showDestinationLabel(areaLabel);
    const fadeDetachedName = (force = false) => {
      // Looking or zooming at an arrival does not leave that place.
      // Scenes with an anchor expire it from actual travel instead.
      if (destinationAnchored && !force) return;
      if (!detachedNameShown && !detachedSelectionShown) return;
      destinationAnchored = false;
      detachedNameShown = false;
      detachedSelectionShown = false;
      showAreaLabel();
    };
    const setAreaLabel = (name, position = null) => {
      const changed = areaLabel !== name;
      areaLabel = name;
      if (destinationAnchored && position
        && (position.x - destinationX) ** 2 + (position.y - destinationY) ** 2 + (position.z - destinationZ) ** 2 > 2.25) fadeDetachedName(true);
      if (!detachedNameShown && changed) showAreaLabel();
    };
    const setDetachedView = (name, announce = false, position = null) => {
      if (!destinationLabels[name]) return;
      detachedPreset = name;
      destinationAnchored = !!position;
      if (position) { destinationX = position.x; destinationY = position.y; destinationZ = position.z; }
      detachedSelectionShown = true;
      if (!announce) return;
      detachedNameShown = true;
      showDestinationLabel(destinationLabels[name]);
    };
    let gorillaEntry = null, gorillaView = "orbit", gorillaCombat = false, gorillaCombatEnabled = true;
    let modeName = "", modeGeometry = null, modeFrame = null, modeSelected = false, modeCombat = false, modeView = "", modeHealth = -1, modeHealthMax = 0, modeGorilla = false;
    let modeActor = null, modeCombatEnabled = true, modeVisible = true;
    const setMode = (cave, combat = false, view = cave ? "orbit" : "detached", visible = true, combatEnabled = true) => {
      const gorilla = gorillaEntry ? gorillaEntry.gorilla : null;
      modeActor = gorilla ? null : cave;
      modeVisible = visible;
      if (gorilla) { cave = gorillaEntry.owner; combat = gorillaCombat; view = gorillaView; visible = true; combatEnabled = gorillaCombatEnabled; }
      const selected = !!cave, name = selected ? cave.traits.name : "", shown = selected ? cave.traits.display : "";
      if (!visible) fadeDetachedName(true);
      const identityChanged = selected !== modeSelected || selected && name !== modeName || !!gorilla !== modeGorilla;
      const stateChanged = combat !== modeCombat || view !== modeView || combatEnabled !== modeCombatEnabled;
      const showMode = visible;
      if (el.mode.hidden === showMode) el.mode.hidden = !showMode;
      const showView = showMode && !!cave;
      if (el.view && el.view.hidden === showView) el.view.hidden = !showView;
      const showDestinations = visible && destinationNames.length > 0;
      if (el.modeDestination.hidden === showDestinations) el.modeDestination.hidden = !showDestinations;
      const geometry = selected ? (gorilla ? (gorilla.visualHead || gorilla.parts.head).geometry : cave.parts.head.geometry) : null;
      // Read the active template so a live revision can add or remove a frame.
      const frame = selected && !gorilla ? (cave.template || cave).parts.head.skins?.portraitFrame : null;
      if (selected && (identityChanged || geometry !== modeGeometry || frame !== modeFrame)) {
        renderFaceIcon(el.modeFace, cave, gorilla, ICON_PX, false, frame);
        modeFrame = frame;
        el.mode.dataset.portrait = "face-crop";
        modeName = name;
        modeGeometry = geometry;
      }
      if (!!gorilla !== modeGorilla) { modeGorilla = !!gorilla; el.mode.dataset.gorilla = String(modeGorilla); }
      if (selected !== modeSelected) {
        modeSelected = selected;
        el.mode.dataset.selected = String(selected);
      }
      if (el.modeFace.hidden === selected) el.modeFace.hidden = !selected;
      const showHealth = healthEnabled && selected;
      if (el.modeHealth.hidden === showHealth) el.modeHealth.hidden = !showHealth;
      if (showHealth) {
        const sourceHealth = gorilla ? gorillaEntry.health : cave && cave.health;
        const healthMax = sourceHealth ? sourceHealth.max : BL.crew.HEALTH_MAX;
        const health = sourceHealth ? Math.max(0, Math.min(healthMax, sourceHealth.value)) : healthMax;
        if (health !== modeHealth || healthMax !== modeHealthMax) {
          modeHealth = health;
          modeHealthMax = healthMax;
          el.modeHealthFill.style.transform = `scaleY(${health / healthMax})`;
          el.modeHealth.setAttribute("aria-valuemax", String(healthMax));
          el.modeHealth.setAttribute("aria-valuenow", String(Math.ceil(health)));
        }
      }
      if (stateChanged) { modeCombat = combat; modeView = view; modeCombatEnabled = combatEnabled; syncAttack(); }
      if (identityChanged || stateChanged) {
        el.mode.dataset.shooter = String(selected && combat && combatEnabled);
        el.mode.dataset.combat = String(selected && combat);
        el.mode.dataset.view = selected ? view : "detached";
        // With profiles the face opens one and switches nothing, so it is not a toggle (the rail lights a pressed button).
        if (BL.profileOpen) el.mode.removeAttribute("aria-pressed");
        else el.mode.setAttribute("aria-pressed", String(selected && combat));
        const look = combatEnabled || gorilla ? combat ? "combat" : "carry" : combat ? "cursor look" : "drag to look";
        const change = combatEnabled || gorilla ? "combat or carry mode" : "cursor look or click-and-drag look";
        const press = BL.profileOpen ? "Press for the profile" : `Press to switch ${change}`;
        el.mode.setAttribute("aria-label", gorilla
          ? `${shown}'s gorilla; ${view} view; ${look}. ${press}`
          : selected
          ? `${shown}; ${view} view; ${look}. ${press}`
          : "Choose an Ooga. Open the Oogas panel");
        if (el.view) {
          const next = combatEnabled || gorilla ? combat ? "carry" : "combat" : combat ? "click-and-drag look" : "cursor look";
          el.view.dataset.combat = String(selected && combat);
          el.view.setAttribute("aria-pressed", String(selected && combat));
          el.view.setAttribute("aria-label", `Switch to ${next}`);
          el.view.title = `Switch to ${next}`;
        }
        el.mode.title = BL.profileOpen && selected ? `${shown} · Profile` : gorilla ? `${shown}'s gorilla · ${view} · ${look}` : selected ? `${shown} · ${view} · ${look}` : "Choose an Ooga";
      }
    };
    setDetachedView(detachedPreset);
    let primaryShown = false, primarySelected = false, primaryAiming = false, primaryHeld = false;
    let primaryGeometry = null, primaryPointer = -1, primaryKey = "";
    const finishPrimary = (cancel) => {
      if (primaryPointer < 0 && !primaryKey) return;
      const pointer = primaryPointer;
      primaryPointer = -1; primaryKey = "";
      if (pointer >= 0 && el.primary.hasPointerCapture(pointer)) el.primary.releasePointerCapture(pointer);
      if (actionHandler) actionHandler(cancel ? "weapon-primary-cancel" : "weapon-primary-up");
    };
    // The AK button's press, held from its pointer's down to its up (its handlers are with the primary's).
    let weaponPointer = -1;
    const finishWeapon = (cancel) => {
      if (weaponPointer < 0) return;
      const pointer = weaponPointer;
      weaponPointer = -1;
      if (el.weapon.hasPointerCapture(pointer)) el.weapon.releasePointerCapture(pointer);
      if (actionHandler) actionHandler(cancel ? "weapon-secondary-cancel" : "weapon-secondary-up");
    };
    // The attack button's press (`#attack-hud`, under the jump button on a touch screen), held as the weapon
    // button it stands for is: the AK in hand fires while it is held, the club charges its swing (pilot.js
    // `weapon-attack-down`). Shown in combat while either weapon button is, and named for what it does.
    let attackPointer = -1, attackLabel = "";
    const finishAttack = (cancel) => {
      if (attackPointer < 0) return;
      const pointer = attackPointer;
      attackPointer = -1;
      if (el.attack.hasPointerCapture(pointer)) el.attack.releasePointerCapture(pointer);
      if (actionHandler) actionHandler(cancel ? "weapon-attack-cancel" : "weapon-attack-up");
    };
    const syncAttack = () => {
      const shown = modeCombat && (!el.primary.hidden || !el.weapon.hidden);
      if (el.attack.hidden === shown) el.attack.hidden = !shown;
      if (!shown) finishAttack(true);
      const label = weaponEquipped || el.primary.hidden ? "Shoot!" : "Hit!";
      if (label !== attackLabel) { attackLabel = label; el.attack.textContent = label; el.attack.setAttribute("aria-label", label === "Shoot!" ? "Shoot" : "Hit"); }
    };
    // (`power`, a swing's strength, is no longer shown: the club's button is the club alone)
    const setPrimary = (available, selected, geometry, charge = 0, held = false, power = 1, aiming = false, ownerName = "") => {
      if (!available || !selected && primarySelected || geometry !== primaryGeometry) finishPrimary(true);
      if (available !== primaryShown) {
        primaryShown = available;
      }
      if (el.primary.hidden !== (!available || !!gorillaEntry)) el.primary.hidden = !available || !!gorillaEntry;
      if (available && geometry !== primaryGeometry) {
        renderPrimaryIcon(el.primaryIcon, geometry, BL.characterLegacy.get(ownerName)?.fit?.tallIcon);
        primaryGeometry = geometry;
      }
      if (selected !== primarySelected || aiming !== primaryAiming) {
        primarySelected = selected; primaryAiming = aiming;
        el.primary.dataset.equipped = String(selected);
        el.primary.setAttribute("aria-pressed", String(selected));
        el.primary.title = !selected ? "Equip primary melee weapon (1)" : "Melee weapon · 0.2s between swings for full power · hold for double damage (1)";
        el.primary.setAttribute("aria-label", !selected ? "Equip primary melee weapon" : "Melee weapon · allow 0.2 seconds between swings for full power, then hold for double damage");
      }
      if (held !== primaryHeld) {
        primaryHeld = held;
        el.primary.dataset.charging = String(held);
      }
      syncAttack();
    };
    let weaponShown = false, weaponEquipped = false, weaponAmmo = -1, weaponDisplayAmmo = -1, weaponReloading = false, weaponCanReload = false, weaponUnlimited = false;
    let magazineCount = 0, magazineHigh = -1, magazineLow = -1, magazineCanSwap = false;
    let magazineHighReloading = false, magazineLowReloading = false;
    let weaponTotal = -1, weaponLabelAmmo = -1, weaponLabelEquipped = false, weaponName = "AK-47";
    const refreshWeaponSummary = () => {
      const total = weaponUnlimited ? Infinity : Math.max(0, weaponAmmo) + (magazineCount ? Math.max(0, magazineHigh) : 0) + (magazineCount > 1 ? Math.max(0, magazineLow) : 0);
      const shown = !gorillaEntry && weaponShown && weaponEquipped && magazineCount > 0;
      if (el.magazine.hidden === shown) el.magazine.hidden = !shown;
      const disabled = !shown || !magazineCanSwap;
      if (el.magazine.disabled !== disabled) el.magazine.disabled = disabled;
      if (total !== weaponTotal) {
        weaponTotal = total;
        el.weaponCompact.firstChild.data = weaponUnlimited ? "∞" : String(total);
        el.weaponCompact.dataset.level = total === 0 ? "empty" : total <= 5 ? "low" : "ok";
      }
      const labelAmmo = weaponEquipped ? weaponDisplayAmmo : total;
      if (labelAmmo !== weaponLabelAmmo || weaponEquipped !== weaponLabelEquipped) {
        weaponLabelAmmo = labelAmmo; weaponLabelEquipped = weaponEquipped;
        el.weaponToggle.setAttribute("aria-label", weaponUnlimited ? `${weaponEquipped ? "Fire" : "Equip"} ${weaponName}; unlimited ammunition` : weaponEquipped ? `Fire ${weaponName}; ammo ${labelAmmo} of 30 rounds` : `Equip ${weaponName}; ${total} rounds total`);
      }
      syncAttack();
    };
    // HALLOWEEN: the ghost hunt's gun shows its own icon and name on the one weapon button ("" is the AK's).
    const setWeaponSkin = (skin) => {
      const name = skin === "ghost" ? "ghost blaster" : "AK-47";
      if (name === weaponName) return;
      weaponName = name;
      el.weapon.dataset.skin = skin;
      el.weaponToggle.title = weaponEquipped ? `Fire ${name}` : `Equip ${name} (2)`;
      weaponLabelAmmo = -1;
      refreshWeaponSummary();
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const showWeaponAmmo = (ammo) => {
      if (ammo === weaponDisplayAmmo) return;
      weaponDisplayAmmo = ammo;
      el.weaponAmmo.firstChild.data = weaponUnlimited ? "∞" : `${ammo} / 30`;
      el.weaponMagazine.setAttribute("aria-valuenow", String(ammo));
      el.weaponMagazine.setAttribute("aria-valuetext", weaponUnlimited ? "Unlimited ammunition" : `${ammo} of 30 rounds`);
      el.weaponMagazine.dataset.level = weaponUnlimited ? "ok" : ammo === 0 ? "empty" : ammo <= 5 ? "low" : "ok";
      refreshWeaponSummary();
    };
    const clearWeaponLoad = () => {
      for (const banana of el.weaponBananas) {
        banana.classList.remove("weapon-banana--loading");
        banana.style.removeProperty("animation-delay");
      }
    };
    on(el.weaponMagazine, "animationstart", (event) => {
      if (event.animationName !== "weapon-banana-load" || !weaponShown || !weaponEquipped) return;
      const banana = event.target.closest(".weapon-banana");
      if (!banana.classList.contains("weapon-banana--loading") || banana.dataset.filled !== "true") return;
      // A banana credits three rounds at once; the readout follows each
      // already-loaded slot as its staggered fill actually appears.
      showWeaponAmmo(Math.min(weaponAmmo, Math.max(weaponDisplayAmmo, el.weaponBananas.indexOf(banana) + 1)));
    });
    on(el.weaponMagazine, "animationend", (event) => {
      if (event.animationName !== "weapon-banana-load") return;
      const banana = event.target.closest(".weapon-banana");
      banana.classList.remove("weapon-banana--loading");
      banana.style.removeProperty("animation-delay");
    });
    on(reducedMotion, "change", () => {
      if (!reducedMotion.matches) return;
      clearWeaponLoad();
      showWeaponAmmo(weaponAmmo);
    });
    const setWeapon = (available, equipped, ammo, reloading = false, canReload = false, unlimited = false) => {
      const modeChanged = weaponUnlimited !== unlimited;
      if (modeChanged) {
        weaponUnlimited = unlimited;
        weaponDisplayAmmo = weaponTotal = weaponLabelAmmo = -1;
      }
      ammo = Math.max(0, Math.min(30, Math.floor(ammo)));
      const animateReload = !unlimited && available && weaponShown && equipped && weaponEquipped && weaponAmmo >= 0
        && ammo > weaponAmmo && ammo <= weaponAmmo + 3 && (reloading || weaponReloading) && !reducedMotion.matches;
      if (modeChanged || (!available && weaponShown) || (!equipped && weaponEquipped) || ammo !== weaponAmmo && !animateReload) clearWeaponLoad();
      if (available !== weaponShown) {
        weaponShown = available;
      }
      if (el.weapon.hidden !== (!available || !!gorillaEntry)) el.weapon.hidden = !available || !!gorillaEntry;
      if (el.weapon.hidden) finishWeapon(true);
      if (equipped !== weaponEquipped) {
        weaponEquipped = equipped;
        el.weapon.dataset.equipped = String(equipped);
        el.weaponToggle.setAttribute("aria-pressed", String(equipped));
        el.weaponToggle.setAttribute("aria-expanded", String(equipped));
        el.weaponToggle.title = equipped ? `Fire ${weaponName}` : `Equip ${weaponName} (2)`;
        el.weaponReadout.setAttribute("aria-hidden", String(!equipped));
      }
      if (modeChanged || reloading !== weaponReloading || canReload !== weaponCanReload) {
        weaponReloading = reloading;
        weaponCanReload = canReload;
        el.weapon.dataset.reloading = String(reloading);
        el.weapon.dataset.canReload = String(canReload);
        el.weaponLabel.firstChild.data = reloading ? "Reloading" : "Ammo";
        el.weaponMagazine.title = unlimited ? "Unlimited ammunition; firing does not consume rounds" : reloading ? "Stay near the pile to keep reloading; leave its range to stop" : canReload ? "Press Space to reload beside the pile; its level stays the same" : "Each slot is 1 round. Press Space beside the pile to reload.";
      }
      if (ammo === weaponAmmo) {
        if (modeChanged || !available || !equipped || reducedMotion.matches) showWeaponAmmo(ammo);
        refreshWeaponSummary(); return;
      }
      const from = Math.max(0, Math.min(ammo, weaponAmmo)), to = weaponAmmo < 0 ? 30 : Math.max(ammo, weaponAmmo);
      weaponAmmo = ammo;
      if (!animateReload) showWeaponAmmo(ammo);
      for (let i = from; i < to; i++) {
        const banana = el.weaponBananas[i];
        banana.dataset.filled = String(i < ammo);
        banana.classList.toggle("weapon-banana--loading", animateReload);
        if (animateReload) banana.style.animationDelay = `${(i - from) * 70}ms`;
        else banana.style.removeProperty("animation-delay");
      }
      refreshWeaponSummary();
    };
    const setMagazine = (count, firstAmmo, secondAmmo, canSwap, reloadingIndex = -1) => {
      const button = el.magazine;
      firstAmmo = Math.max(0, Math.min(30, Math.floor(firstAmmo)));
      secondAmmo = Math.max(0, Math.min(30, Math.floor(secondAmmo)));
      const front = count > 1 && secondAmmo > firstAmmo ? 1 : 0;
      const high = count ? front ? secondAmmo : firstAmmo : 0, low = count > 1 ? front ? firstAmmo : secondAmmo : 0;
      const highReloading = count > 0 && reloadingIndex === front, lowReloading = count > 1 && reloadingIndex === 1 - front;
      canSwap = count > 0 && canSwap && reloadingIndex < 0;
      if (count === magazineCount && high === magazineHigh && low === magazineLow && canSwap === magazineCanSwap
        && highReloading === magazineHighReloading && lowReloading === magazineLowReloading) return;
      if (count !== magazineCount) {
        magazineCount = count;
        button.dataset.count = String(count);
        button.dataset.owned = String(count > 0);
        el.magazineIcon.setAttribute("viewBox", count === 2 ? "0 0 32 32" : "2 0 32 32");
        el.magazineFront.setAttribute("transform", count === 2
          ? "translate(11.15 16) scale(0.86) rotate(20) scale(-1 1) translate(-12 -17)"
          : "translate(16 16) scale(0.94) rotate(20) scale(-1 1) translate(-12 -17)");
      }
      magazineCanSwap = canSwap;
      magazineHighReloading = highReloading; magazineLowReloading = lowReloading;
      button.dataset.reloading = String(highReloading);
      el.magazineLowAmmo.dataset.reloading = String(lowReloading);
      button.title = reloadingIndex >= 0 ? "Loading spare magazines; stay near the banana pile"
        : canSwap ? "Click or press R to use the fullest spare. Each banana is 6 rounds."
        : "Equip the AK-47 to swap magazines";
      button.setAttribute("aria-label", `${count} spare magazine${count === 1 ? "" : "s"}; ${high} of 30 rounds${count > 1 ? ` fullest, ${low} of 30 rounds lowest` : ""}${reloadingIndex >= 0 ? "; reloading" : canSwap ? "; click to use the fullest spare" : ""}`);
      if (high !== magazineHigh) {
        const filled = Math.round(high / 6), previous = Math.round(magazineHigh / 6);
        for (let i = 0; i < el.magazineBananas.length; i++) if (magazineHigh < 0 || (i < filled) !== (i < previous)) el.magazineBananas[i].dataset.filled = String(i < filled);
        magazineHigh = high;
        el.magazineAmmo.firstChild.data = String(high);
        button.dataset.level = high === 0 ? "empty" : high <= 5 ? "low" : "ok";
      }
      if (low !== magazineLow) {
        const filled = Math.round(low / 6), previous = Math.round(magazineLow / 6);
        for (let i = 0; i < el.magazineRearBananas.length; i++) if (magazineLow < 0 || (i < filled) !== (i < previous)) el.magazineRearBananas[i].dataset.filled = String(i < filled);
        magazineLow = low;
        el.magazineLowAmmo.firstChild.data = String(low);
        el.magazineLowAmmo.dataset.level = low === 0 ? "empty" : low <= 5 ? "low" : "ok";
      }
      refreshWeaponSummary();
    };
    let jetpackShown = false, jetpackEquipped = false, jetpackBlocked = false, jetpackPercent = -1, jetpackLevel = "";
    const setJetpack = (owned, equipped, fuel, blocked = false) => {
      if (owned !== jetpackShown) {
        jetpackShown = owned;
      }
      if (el.jetpack.hidden !== (!owned || blocked || !!gorillaEntry)) el.jetpack.hidden = !owned || blocked || !!gorillaEntry;
      if (equipped !== jetpackEquipped || blocked !== jetpackBlocked) {
        jetpackEquipped = equipped;
        jetpackBlocked = blocked;
        el.jetpack.disabled = blocked;
        el.jetpack.dataset.equipped = String(equipped);
        el.jetpack.setAttribute("aria-pressed", String(equipped));
        el.jetpack.setAttribute("aria-label", blocked ? "Jetpack unavailable here" : equipped ? "Take off jetpack" : "Put on jetpack");
        el.jetpack.title = blocked ? "Jetpack unavailable here" : "";
      }
      if (!owned) return;
      const percent = Math.ceil(fuel * 100);
      const level = fuel < 0.2 ? "low" : "ok";
      if (level !== jetpackLevel) {
        jetpackLevel = level;
        el.jetpackCompactFuel.dataset.level = level;
      }
      if (percent === jetpackPercent) return;
      jetpackPercent = percent;
      el.jetpackCompactFill.style.transform = `scaleY(${percent / 100})`;
      el.jetpackCompactFuel.setAttribute("aria-valuenow", String(percent));
    };
    const setGorilla = (entry, view = "orbit", combat = false, combatEnabled = true) => {
      if (entry === gorillaEntry && view === gorillaView && combat === gorillaCombat && combatEnabled === gorillaCombatEnabled) return;
      if (entry !== gorillaEntry) { finishPrimary(true); finishWeapon(true); }
      gorillaEntry = entry;
      gorillaView = view;
      gorillaCombat = combat;
      gorillaCombatEnabled = combatEnabled;
      el.gorillaSmash.hidden = !entry || !combatEnabled;
      el.primary.hidden = !primaryShown || !!entry;
      el.weapon.hidden = !weaponShown || !!entry;
      el.jetpack.hidden = !jetpackShown || jetpackBlocked || !!entry;
      refreshWeaponSummary();
      setMode(null);
    };
    const setGorillaSmashPower = (power, returning = false, throwing = false) => {
      const percent = Math.round(Math.max(0, Math.min(throwing ? 1 : 5, power)) * (throwing ? 100 : 40));
      el.gorillaSmash.dataset.returning = String(returning);
      el.gorillaStrengthFill.style.transform = `scaleY(${percent / (throwing ? 100 : 200)})`;
      el.gorillaStrength.setAttribute("aria-label", throwing ? "Ooga throw power" : "Ground smash power");
      el.gorillaStrength.setAttribute("aria-valuemax", throwing ? "100" : "200");
      el.gorillaStrength.setAttribute("aria-valuenow", String(percent));
      el.gorillaStrength.setAttribute("aria-valuetext", throwing ? `${percent}% throw power` : `${percent}% of normal smash damage`);
      el.gorillaSmash.setAttribute("aria-label", throwing ? "Throw Ooga; hold click to charge, release to throw" : "Ground smash; hold for double damage");
      el.gorillaSmash.title = throwing ? "Throw Ooga · hold click to charge, release to throw" : "Ground smash · hold for double damage (1)";
    };
    const setSubtitle = (text) => {
      el.subtitle.textContent = text;
    };
    const onAction = (fn) => {
      actionHandler = fn;
    };
    // The Worker build marks its pages so a failed account lookup cannot turn a real tip into a demo.
    const workerPage = document.documentElement.dataset.workerPage === "1";
    const openFeed = () => {
      if (!BL.donations.real && (workerPage || BL.net.state.backend)) {
        toast("Donations are unavailable right now. Try again shortly.");
        return;
      }
      BL.donationPopup.open(!BL.donations.real);
    };
    const floatingBoards = [];
    let panelsHidden = false;
    const stackBoards = () => {
      for (let i = 0; i < floatingBoards.length; i++) floatingBoards[i].setLayer(20 + i);
    };
    let boardWindowId = 0;
    let lastBoard = null, lastBoardWidth = 550, lastBoardHeight = 368, boardSaveTimer = 0, boardSavingEnabled = false, boardSavingSuspended = false;
    const saveBoardState = () => {
      window.clearTimeout(boardSaveTimer);
      boardSaveTimer = 0;
      if (!boardSavingEnabled || boardSavingSuspended) return;
      if (lastBoard) { lastBoardWidth = lastBoard.width; lastBoardHeight = lastBoard.height; }
      try {
        localStorage.setItem(BOARD_STATE_KEY, JSON.stringify({ version: 1, lastWidth: lastBoardWidth, lastHeight: lastBoardHeight,
          lastUsed: floatingBoards.indexOf(lastBoard), windows: floatingBoards.map((popup) => popup.snapshot()) }));
      } catch { /* Storage may be unavailable or full. */ }
    };
    const scheduleBoardSave = () => {
      if (boardSavingEnabled && !boardSavingSuspended && !boardSaveTimer) boardSaveTimer = window.setTimeout(saveBoardState, 100);
    };
    on(window, "pagehide", saveBoardState);
    const createBoardWindow = (node, floatingId = 0, saved = null) => {
      const el = { board: node };
      const ids = {
        boardTitle: "board-title", boardScreen: "board-screen", boardCaption: "board-caption", boardNote: "board-note", boardLinks: "board-links",
        boardDots: "board-dots", boardPrev: "board-prev", boardNext: "board-next", boardHelp: "board-help",
        boardHead: "board-head", boardPause: "board-pause", boardResize: "board-resize",
        boardFilter: "board-filter", boardFilterMenu: "board-filter-menu", boardFilterList: "board-filter-list", boardRollup: "board-rollup",
        boardFilterRepos: "board-filter-repos", boardFilterUsers: "board-filter-users", boardFilterTypes: "board-filter-types"
      };
      for (const key in ids) el[key] = node.querySelector(`[id="${ids[key]}"]`);
      const boardNav = node.querySelector(".board-nav"), boardCenter = node.querySelector(".board-center");
      if (floatingId) {
        node.id += `-${floatingId}`;
        for (const child of node.querySelectorAll("[id]")) child.id += `-${floatingId}`;
        node.setAttribute("aria-labelledby", el.boardTitle.id);
        el.boardScreen.tabIndex = 0;
        el.boardScreen.setAttribute("role", "button");
        el.boardScreen.setAttribute("aria-label", "Toggle Oogatron header and footer");
        el.boardFilter.title = "Filter activity";
        el.boardPrev.title = "Previous page";
        el.boardNext.title = "Next page";
        for (const edge of ["n", "s", "w", "e", "nw", "ne", "sw", "se"]) {
          const handle = edge === "se" ? el.boardResize : document.createElement("button");
          const kind = edge.length === 1 ? "sheet-edge" : "sheet-corner";
          handle.type = "button";
          handle.classList.add(kind, kind + "-" + edge);
          handle.dataset.edge = edge;
          const side = (edge.includes("n") ? "top" : edge.includes("s") ? "bottom" : "")
            + (edge.length === 2 ? " " : "") + (edge.includes("w") ? "left" : edge.includes("e") ? "right" : "");
          if (edge === "w" || edge === "e") {
            handle.classList.add("board-side");
            handle.dataset.side = side;
          }
          handle.setAttribute("aria-label", "Resize Oogatron from " + side + " with arrow keys");
          node.append(handle);
        }
      }
      el.boardFilter.setAttribute("aria-controls", el.boardFilterMenu.id);
      el.boardFilterRepos.setAttribute("aria-controls", el.boardFilterList.id);
      el.boardFilterUsers.setAttribute("aria-controls", el.boardFilterList.id);
      el.boardFilterTypes.setAttribute("aria-controls", el.boardFilterList.id);
      const boardListeners = [];
      const on = (target, type, fn, options) => {
        target.addEventListener(type, fn, typeof options === "boolean" ? { capture: options, signal } : { ...options, signal });
        boardListeners.push(() => target.removeEventListener(type, fn, options));
      };
      // Each window copies a readable board's canvas and owns its controls.
      // A board is any object with `title`, `help`, `canvas`, `count`, `index`, `caption`, `note`, `version` and
      // `go(index)`, plus optional `wide` and `captionAbove` layouts and a `link` out ({ href, label }, opened in a new tab). The dialog copies the canvas, captions the page, lays one dot per page and pages with the
      // chevrons, the dots and the arrow keys; it never learns what a board shows, so a board can change freely.
      // `updateBoard` repaints whenever the open board's version moves. `expanded` gives a screen more viewport space,
      // and `plain` with it gives a page that says its own note nearly all of it (the note stays for a screen reader).
      // Optional `hover(x,y)`, `dragStart(x,y)`, `dragMove(x,y)`, `dragEnd(cancelled)` and `onClose()` keep interactive
      // canvases in their own pixel coordinates; a captured drag suppresses its following click.
      // A `floating` board also supplies `paused` and `setPaused`, and keeps island input available.
      let board = null, boardShown = -1, boardDots = -1;
      let controlsHidden = saved?.controlsHidden === true;
      let filterTab = "repos", filterShown = -1;
      const filterTabs = [el.boardFilterRepos, el.boardFilterUsers, el.boardFilterTypes];
      const typeLabels = { commit: "Commits", pr: "Pull requests", review: "Reviews", merge: "Merges", issue: "Issues", comment: "Comments" };
      const filterOptions = () => filterTab === "repos" ? board.repos : filterTab === "users" ? board.users : board.types;
      const filterKey = (entry) => filterTab === "repos" ? entry.name : filterTab === "users" ? entry.login : entry;
      const paintFilters = () => {
        filterShown = board.filterVersion;
        const selected = board.filters[filterTab];
        const active = document.activeElement;
        const focusedChoice = el.boardFilterList.contains(active) ? active.dataset.filterChoice : null;
        const focusedValue = focusedChoice ? active.value : null;
        const rows = [];
        const row = (value, text, checked, all = false) => {
          const label = document.createElement("label"), input = document.createElement("input"), caption = document.createElement("span");
          input.type = "checkbox"; input.checked = checked; input.value = value;
          if (all) input.indeterminate = !checked && selected.length > 0;
          input.dataset.filterChoice = all ? "all" : "one";
          caption.textContent = text;
          label.append(input, caption); rows.push(label);
        };
        row("", filterTab === "repos" ? "All repos" : filterTab === "users" ? "All participants" : "All types", selected === null, true);
        for (const entry of filterOptions()) {
          const key = filterKey(entry);
          const label = filterTab === "repos" ? key
            : filterTab === "users" ? BL.characters.displayOf(key) : typeLabels[key];
          row(key, label, selected === null || selected.includes(key));
        }
        const scroll = el.boardFilterList.scrollTop;
        el.boardFilterList.replaceChildren(...rows);
        el.boardFilterList.scrollTop = scroll;
        if (focusedChoice) for (const input of el.boardFilterList.querySelectorAll("input")) {
          if (input.dataset.filterChoice === focusedChoice && input.value === focusedValue) { input.focus({ preventScroll: true }); break; }
        }
        el.boardFilterList.setAttribute("aria-labelledby", filterTabs.find((tab) => tab.dataset.filterTab === filterTab).id);
        for (const tab of filterTabs) {
          const active = tab.dataset.filterTab === filterTab;
          tab.setAttribute("aria-selected", String(active)); tab.tabIndex = active ? 0 : -1;
        }
      };
      const showFilters = (open) => {
        el.boardFilterMenu.hidden = !open;
        if (floatingId) el.boardScreen.inert = open;
        el.boardScreen.style.visibility = open ? "hidden" : "";
        el.boardFilter.setAttribute("aria-expanded", String(open));
        if (open) {
          paintFilters();
          filterTabs.find(tab => tab.dataset.filterTab === filterTab).focus({ preventScroll: true });
        }
      };
      // Geometry and pointer state belong to this window for this visit.
      const width = saved?.width ?? lastBoard?.width ?? lastBoardWidth;
      const height = saved?.height ?? lastBoard?.height ?? lastBoardHeight;
      const boardWindow = { x: saved?.x ?? 0, y: saved?.y ?? 0, width, height, placed: !!saved };
      const boardBounds = { left: 0, top: 0, right: 0, bottom: 0 };
      const overlapsBoard = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const readBoardBounds = () => {
        const r = el.boardScreen.getBoundingClientRect();
        boardBounds.left = r.left; boardBounds.top = r.top;
        boardBounds.right = r.right; boardBounds.bottom = r.bottom;
      };
      const interactBoard = () => {
        if (!floatingId) return;
        lastBoard = controller;
        const index = floatingBoards.indexOf(controller);
        if (index >= 0 && index !== floatingBoards.length - 1) {
          floatingBoards.splice(index, 1);
          floatingBoards.push(controller);
        }
        // Keep pressed controls and pointer capture attached while raising the window.
        stackBoards();
        scheduleBoardSave();
      };
      const paintBoardControls = () => {
        el.board.classList.toggle("board-controls-hidden", controlsHidden);
        el.boardScreen.setAttribute("aria-expanded", String(!controlsHidden));
        el.boardScreen.title = controlsHidden ? "Drag to move · Click to show controls" : "Drag to move · Click to hide controls";
      };
      const toggleBoardControls = () => {
        if (!board?.floating) return;
        interactBoard();
        controlsHidden = !controlsHidden;
        showFilters(false);
        paintBoardControls();
        if (!controlsHidden && boardWindow.y < sheet.windowTop(boardWindow.x)) fitBoard();
        scheduleBoardSave();
      };
      let screenPointer = -1, suppressScreenPick = false;
      const screenPoint = { x: 0, y: 0 };
      const pointOnBoard = (e) => {
        const r = el.boardScreen.getBoundingClientRect(), src = board.canvas;
        screenPoint.x = (e.clientX - r.left - el.boardScreen.clientLeft) * src.width / el.boardScreen.clientWidth;
        screenPoint.y = (e.clientY - r.top - el.boardScreen.clientTop) * src.height / el.boardScreen.clientHeight;
      };
      const finishScreenPointer = (cancelled) => {
        if (screenPointer < 0) return;
        const id = screenPointer; screenPointer = -1;
        if (el.boardScreen.hasPointerCapture(id)) el.boardScreen.releasePointerCapture(id);
        board?.dragEnd?.(cancelled);
        suppressScreenPick = true;
        updateBoard();
      };
      on(el.boardScreen, "pointerdown", e => {
        if (screenPointer >= 0) { finishScreenPointer(true); e.preventDefault(); return; }
        suppressScreenPick = false;
        if (!board?.dragStart || e.button !== 0 || !e.isPrimary) return;
        pointOnBoard(e);
        if (!board.dragStart(screenPoint.x, screenPoint.y)) return;
        screenPointer = e.pointerId;
        // The virtual menu cursor owns capture for the synthetic events it routes.
        if (e.isTrusted) el.boardScreen.setPointerCapture(e.pointerId);
        e.preventDefault(); e.stopPropagation(); updateBoard();
      });
      on(el.boardScreen, "pointermove", e => {
        if (!board) return;
        if (e.pointerId === screenPointer) {
          pointOnBoard(e); board.dragMove(screenPoint.x, screenPoint.y);
          e.preventDefault(); e.stopPropagation(); updateBoard();
        } else if (board.hover) {
          pointOnBoard(e); board.hover(screenPoint.x, screenPoint.y); updateBoard();
        }
      });
      on(el.boardScreen, "pointerleave", () => { if (screenPointer < 0 && board?.hover) { board.hover(-1, -1); updateBoard(); } });
      on(el.boardScreen, "pointerup", e => {
        if (e.pointerId !== screenPointer) return;
        pointOnBoard(e); board.dragMove(screenPoint.x, screenPoint.y);
        finishScreenPointer(false); e.preventDefault(); e.stopPropagation();
      });
      for (const type of ["pointercancel", "lostpointercapture"]) on(el.boardScreen, type, e => { if (e.pointerId === screenPointer) finishScreenPointer(true); });
      on(window, "blur", () => finishScreenPointer(true));
      on(document, "visibilitychange", () => { if (document.hidden) finishScreenPointer(true); });
      on(el.boardScreen, "click", (e) => {
        if (suppressScreenPick) { suppressScreenPick = false; e.preventDefault(); return; }
        // A board that takes picks (the Sphere's room directory) hears where on its picture the press landed, and
        // answers "close" when that is done with it.
        if (board?.pick) {
          pointOnBoard(e);
          if (board.pick(screenPoint.x, screenPoint.y) === "close") closeBoard();
          else updateBoard();
          return;
        }
        if (!board?.floating) return;
        toggleBoardControls();
        el.boardScreen.blur();
      });
      on(el.boardScreen, "keydown", (e) => {
        if (!board?.floating || e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) toggleBoardControls();
      });
      let boardPointer = -1, boardHandle = null, boardResizing = false, boardDragging = false, suppressBoardClick = false;
      let boardStartX = 0, boardStartY = 0, boardStartLeft = 0, boardStartTop = 0, boardStartWidth = 0, boardStartHeight = 0;
      const syncBoardAspect = () => {
        if (board.setAspect(boardWindow.width / (boardWindow.height * BOARD_RATIO))) updateBoard();
      };
      // Only the visible part stops under the banner. A hidden heading can slide behind it.
      let displayInset = 0;
      const boardTop = x => sheet.windowTop(x) - (controlsHidden ? displayInset : 0);
      const layoutBoard = () => {
        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), b = boardWindow;
        // Widen columns at the same glyph height. Bound each reader's
        // bitmap to three times its normal width, including when restoring old saves.
        const available = Math.max(1, h - sheet.windowTop(0));
        b.width = Math.min(w, available * BOARD_RATIO * 3, Math.max(260, b.width));
        b.height = Math.min(available, b.width / BOARD_RATIO, Math.max(260 / BOARD_RATIO, b.width / (3 * BOARD_RATIO), b.height));
        b.x = Math.max(0, Math.min(w - b.width, b.x));
        el.board.style.width = `${b.width}px`;
        el.board.style.height = `${b.height}px`;
        el.board.style.left = `${b.x}px`;
        el.board.style.setProperty("--board-scale", String(Math.min(b.height * BOARD_RATIO, 550) / 440));
        // The footer may sit below the viewport; keep the display itself in view.
        const screen = el.boardScreen.getBoundingClientRect(), top = el.board.getBoundingClientRect().top;
        displayInset = screen.top - top;
        b.y = Math.max(boardTop(b.x), Math.min(h - (screen.bottom - top), b.y));
        el.board.style.top = `${b.y}px`;
        readBoardBounds();
      };
      const moveBoard = (x, y) => {
        const b = boardWindow, left = b.x, top = b.y;
        const r = { ...boardBounds };
        b.x = x; b.y = y;
        layoutBoard();
        let dx = b.x - left, dy = b.y - top, movedX = 0, movedY = 0;
        // Sweep the display, then slide along contact. A fast pointer must
        // not jump through a neighbour, and transparent controls are not walls.
        for (let pass = 0; pass < 3 && (dx || dy); pass++) {
          let time = 1, stopX = false, stopY = false;
          for (const popup of floatingBoards) {
            if (popup === controller) continue;
            const other = popup.bounds;
            // Old or overcrowded layouts must still allow an overlap to separate.
            if (overlapsBoard(r, other)) continue;
            const l = r.left + movedX, t = r.top + movedY, right = r.right + movedX, bottom = r.bottom + movedY;
            if (!dx && (right <= other.left || l >= other.right) || !dy && (bottom <= other.top || t >= other.bottom)) continue;
            const enterX = dx > 0 ? (other.left - right) / dx : dx < 0 ? (other.right - l) / dx : -Infinity;
            const leaveX = dx > 0 ? (other.right - l) / dx : dx < 0 ? (other.left - right) / dx : Infinity;
            const enterY = dy > 0 ? (other.top - bottom) / dy : dy < 0 ? (other.bottom - t) / dy : -Infinity;
            const leaveY = dy > 0 ? (other.bottom - t) / dy : dy < 0 ? (other.top - bottom) / dy : Infinity;
            const enter = Math.max(enterX, enterY), leave = Math.min(leaveX, leaveY);
            if (enter < 0 || enter > time || enter >= leave) continue;
            if (enter < time) { stopX = false; stopY = false; }
            time = enter;
            stopX ||= enterX >= enterY;
            stopY ||= enterY >= enterX;
          }
          // Leave a subpixel clearance so layout rounding cannot turn contact
          // into an existing overlap on the next pointer event.
          const travelX = dx * time, travelY = dy * time;
          movedX += travelX - (stopX ? Math.sign(travelX) * Math.min(0.02, Math.abs(travelX)) : 0);
          movedY += travelY - (stopY ? Math.sign(travelY) * Math.min(0.02, Math.abs(travelY)) : 0);
          dx = stopX ? 0 : dx * (1 - time);
          dy = stopY ? 0 : dy * (1 - time);
        }
        b.x = left + movedX; b.y = Math.max(boardTop(b.x), top + movedY);
        el.board.style.left = `${b.x}px`; el.board.style.top = `${b.y}px`;
        readBoardBounds();
      };
      const resizeBoard = (edge, dx, dy, width, height) => {
        const left = edge.includes("w"), top = edge.includes("n");
        if (left || edge.includes("e")) width += left ? -dx : dx;
        if (top || edge.includes("s")) height += top ? -dy : dy;
        // A vertical edge can grow the reader beyond its initial size. Keep the rows in proportion
        // by widening only when the column grid reaches its narrowest setting.
        const before = { ...boardWindow }, bounds = { ...boardBounds };
        const bottom = before.y + before.height;
        height = Math.min(top ? bottom - boardTop(before.x) : Math.max(before.height, window.innerHeight - before.y), height);
        if (edge === "n" || edge === "s") width = Math.max(width, height * BOARD_RATIO);
        const right = before.x + before.width;
        const maxWidth = Math.min(left ? right : window.innerWidth - before.x, window.innerHeight * BOARD_RATIO * 3);
        boardWindow.width = Math.min(maxWidth, Math.max(260, width));
        boardWindow.height = height;
        if (top) {
          boardWindow.height = BL.math.clamp(boardWindow.height, Math.max(260, boardWindow.width / 3) / BOARD_RATIO, boardWindow.width / BOARD_RATIO);
          boardWindow.y = bottom - boardWindow.height;
        }
        if (left) boardWindow.x = right - boardWindow.width;
        layoutBoard();
        for (const popup of floatingBoards) {
          if (popup === controller || overlapsBoard(bounds, popup.bounds) || !overlapsBoard(boardBounds, popup.bounds)) continue;
          Object.assign(boardWindow, before);
          layoutBoard();
          return;
        }
        syncBoardAspect();
      };
      const placeBoard = () => {
        if (!floatingBoards.some(popup => popup !== controller && overlapsBoard(boardBounds, popup.bounds))) return;
        const b = boardWindow, width = boardBounds.right - boardBounds.left, height = boardBounds.bottom - boardBounds.top;
        const offsetX = boardBounds.left - b.x, offsetY = boardBounds.top - b.y;
        const maxX = window.innerWidth - b.width, maxY = window.innerHeight - offsetY - height;
        const xs = [b.x, 0, maxX], ys = [b.y, boardTop(0), boardTop(maxX), maxY];
        for (const popup of floatingBoards) {
          if (popup === controller) continue;
          xs.push(popup.bounds.left - width - offsetX - 0.02, popup.bounds.right - offsetX + 0.02);
          ys.push(popup.bounds.top - height - offsetY - 0.02, popup.bounds.bottom - offsetY + 0.02);
        }
        const candidate = { left: 0, top: 0, right: 0, bottom: 0 };
        let best = Infinity, bestX = b.x, bestY = b.y;
        for (const x of xs) for (const y of ys) {
          if (x < 0 || x > maxX || y < boardTop(x) || y > maxY) continue;
          const distance = (x - b.x) ** 2 + (y - b.y) ** 2;
          if (distance >= best) continue;
          candidate.left = x + offsetX; candidate.top = y + offsetY;
          candidate.right = candidate.left + width; candidate.bottom = candidate.top + height;
          if (floatingBoards.some(popup => popup !== controller && overlapsBoard(candidate, popup.bounds))) continue;
          best = distance; bestX = x; bestY = y;
        }
        b.x = bestX; b.y = bestY;
        layoutBoard();
      };
      const finishBoardPointer = () => {
        if (boardPointer < 0) return;
        const id = boardPointer, handle = boardHandle;
        boardPointer = -1;
        boardHandle = null;
        if (boardDragging) el.board.classList.remove("board-dragging");
        boardDragging = false;
        if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
        scheduleBoardSave();
      };
      // Capture on the pressed control so a tap still goes to it. A drag consumes the ensuing
      // click before the screen, a checkbox label or any of the buttons can act on it.
      on(el.board, "click", e => {
        if (!suppressBoardClick || !e.detail && !e.pointerType) return;
        e.preventDefault(); e.stopImmediatePropagation();
      }, true);
      on(el.board, "pointerdown", e => {
        if (!board?.floating || e.button !== 0) return;
        if (boardPointer >= 0 || !e.isPrimary) {
          finishBoardPointer();
          suppressBoardClick = true;
          e.preventDefault();
          return;
        }
        suppressBoardClick = false;
        interactBoard();
        // Let the browser scroll a long list by touch or its scrollbar.
        if (el.boardFilterList.contains(e.target) && (e.pointerType === "touch"
          || e.target === el.boardFilterList && e.offsetX >= el.boardFilterList.clientWidth)) return;
        if (!e.target.closest("button, input, label")) e.preventDefault();
        e.stopPropagation();
        boardPointer = e.pointerId;
        boardHandle = e.target;
        boardResizing = !!boardHandle.dataset.edge;
        boardStartX = e.clientX; boardStartY = e.clientY;
        boardStartLeft = boardWindow.x; boardStartTop = boardWindow.y;
        boardStartWidth = boardWindow.width; boardStartHeight = boardWindow.height;
        // The locked virtual cursor already captures its synthetic pointer itself.
        if (e.isTrusted) boardHandle.setPointerCapture(e.pointerId);
      });
      on(el.board, "pointermove", e => {
        if (e.pointerId !== boardPointer) return;
        const dx = e.clientX - boardStartX, dy = e.clientY - boardStartY;
        if (!boardDragging) {
          if (dx * dx + dy * dy < 25) return;
          boardDragging = suppressBoardClick = true;
          if (!boardResizing) el.board.classList.add("board-dragging");
          document.activeElement?.blur();
        }
        e.preventDefault(); e.stopPropagation();
        if (boardResizing) {
          resizeBoard(boardHandle.dataset.edge, dx, dy, boardStartWidth, boardStartHeight);
        } else moveBoard(boardStartLeft + dx, boardStartTop + dy);
      });
      const endBoardPointer = e => {
        if (e.pointerId !== boardPointer) return;
        if (e.type === "lostpointercapture" && e.target !== boardHandle && e.target !== document) return;
        if (e.type !== "pointerup") suppressBoardClick = true;
        if (boardDragging) { e.preventDefault(); e.stopPropagation(); }
        finishBoardPointer();
      };
      on(el.board, "pointerup", endBoardPointer);
      on(el.board, "pointercancel", endBoardPointer);
      // A refreshed filter can remove the pressed row. Capture loss then targets the document.
      on(document, "lostpointercapture", endBoardPointer);
      const cancelBoardPointer = () => {
        if (boardPointer >= 0) suppressBoardClick = true;
        finishBoardPointer();
      };
      on(window, "blur", cancelBoardPointer);
      on(document, "visibilitychange", () => { if (document.hidden) cancelBoardPointer(); });
      const fitBoard = () => {
        if (board?.floating && !panelsHidden) { layoutBoard(); placeBoard(); syncBoardAspect(); scheduleBoardSave(); }
      };
      on(window, "resize", fitBoard);
      const resizeByKey = e => {
        const dx = e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0;
        const dy = e.key === "ArrowUp" ? -20 : e.key === "ArrowDown" ? 20 : 0;
        if (!dx && !dy) return;
        e.preventDefault(); e.stopPropagation();
        interactBoard();
        resizeBoard(e.target.dataset.edge, dx, dy, boardWindow.width, boardWindow.height);
        scheduleBoardSave();
      };
      for (const handle of node.querySelectorAll("[data-edge]")) on(handle, "keydown", resizeByKey);
      const paintBoardPause = () => {
        const label = board.paused ? "Resume screen cycling" : "Pause screen cycling";
        el.boardPause.setAttribute("aria-label", label);
        if (floatingId) el.boardPause.title = label;
        el.boardPause.setAttribute("aria-pressed", String(board.paused));
      };
      const paintBoard = () => {
        boardShown = board.version;
        if (board.reader) return;
        const src = board.canvas, screen = el.boardScreen;
        if (screen.width !== src.width || screen.height !== src.height) {
          if (screen.width !== src.width) screen.width = src.width;
          if (screen.height !== src.height) screen.height = src.height;
          screen.style.setProperty("--board-ratio", String(src.width / src.height));
        }
        const context = screen.getContext("2d");
        if (floatingId) context.clearRect(0, 0, screen.width, screen.height);
        context.drawImage(src, 0, 0);
        el.boardCaption.textContent = board.caption;
        el.boardNote.textContent = board.note || "";
        el.boardNote.hidden = !!board.floating || !board.note;
        // A board's links out, one anchor each under its note, made the first time a board needs that many.
        const links = board.links || [];
        el.boardLinks.hidden = !links.length;
        for (let i = el.boardLinks.children.length; i < links.length; i++) {
          const a = document.createElement("a");
          a.className = "board-link";
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.referrerPolicy = "no-referrer";
          el.boardLinks.append(a);
        }
        for (let i = 0; i < el.boardLinks.children.length; i++) {
          const a = el.boardLinks.children[i];
          a.hidden = i >= links.length;
          if (i < links.length) { a.href = links[i].href; a.textContent = links[i].label; }
        }
        if (board.floating || board.carousel) paintBoardPause();
        if (board.floating && board.filters) {
          el.boardRollup.checked = board.rollup;
          el.boardFilter.dataset.active = String(board.rollup || board.filters.repos !== null || board.filters.users !== null || board.filters.types !== null);
          if (!el.boardFilterMenu.hidden && filterShown !== board.filterVersion) paintFilters();
        }
        if (boardDots !== board.count) {
          boardDots = board.count;
          const dots = [];
          for (let i = 0; i < board.count; i++) {
            const dot = document.createElement("button");
            dot.type = "button";
            dot.className = "board-dot";
            dot.dataset.page = String(i);
            dot.setAttribute("aria-label", `Page ${i + 1}`);
            dots.push(dot);
          }
          el.boardDots.replaceChildren(...dots);
          el.boardDots.hidden = el.boardPrev.hidden = el.boardNext.hidden = !board.floating && board.count < 2;
          el.boardPrev.disabled = el.boardNext.disabled = board.count < 2;
        }
        for (const dot of el.boardDots.children) {
          const page = +dot.dataset.page;
          dot.setAttribute("aria-current", String(page === board.index));
          if (floatingId) {
            dot.title = board.pageCaption(page);
            dot.setAttribute("aria-label", dot.title);
          }
        }
        if (floatingId) el.boardCaption.title = el.boardCaption.textContent;
        if (floatingId) scheduleBoardSave();
      };
      const openBoard = (next) => {
        finishScreenPointer(true); finishBoardPointer();
        board?.onClose?.(); suppressScreenPick = false;
        if (el.board.open && !!board?.floating !== !!next.floating) el.board.close();
        // Text-heavy exhibits provide their own responsive reader while
        // sharing the board dialog, keyboard paging and dismissal lifecycle.
        board?.reader?.remove();
        board = next;
        el.board.classList.toggle("board-reader", !!board.reader);
        if (board.reader) {
          board.reader.classList.add("board-content");
          el.boardScreen.after(board.reader);
        }
        boardDots = -1;
        letterSign(el.boardTitle, board.title);
        el.board.classList.toggle("board-wide", !!board.wide);
        el.board.classList.toggle("board-expanded", !!board.expanded);
        el.board.classList.toggle("board-plain", !!board.plain);
        el.board.classList.toggle("board-floating", !!board.floating);
        el.board.classList.toggle("board-caption-above", !!board.captionAbove);
        el.board.classList.toggle("board-carousel", !!board.carousel);
        el.boardScreen.classList.toggle("board-pickable", !!board.pick && board.pickable);
        if (board.floating) {
          paintBoardControls();
          boardCenter.prepend(el.boardCaption);
          boardNav.prepend(el.boardPause);
          boardCenter.prepend(el.boardDots);
        } else if (board.carousel) {
          el.boardScreen.before(el.boardCaption);
          boardCenter.prepend(el.boardPause);
          el.boardHead.insertBefore(el.boardDots, el.boardHead.lastElementChild);
        } else if (board.captionAbove) {
          el.boardScreen.before(el.boardCaption);
          boardCenter.prepend(el.boardDots);
        } else {
          boardCenter.prepend(el.boardCaption);
          boardNav.after(el.boardDots);
        }
        el.boardCaption.hidden = !!board.hideCaption;
        el.boardPause.hidden = !board.floating && !board.carousel;
        el.boardResize.hidden = !board.floating;
        el.boardFilter.hidden = !board.floating || !board.filters;
        showFilters(false);
        el.boardHelp.hidden = !!board.floating || !board.help;
        el.boardHelp.textContent = board.help;
        if (board.floating) {
          if (!boardWindow.placed) {
            const offset = ((floatingId - 1) % 6) * 24;
            boardWindow.x = (window.innerWidth - boardWindow.width) / 2 + offset;
            boardWindow.y = (window.innerHeight - boardWindow.height) / 2 + offset;
            boardWindow.placed = true;
          }
        } else {
          el.board.removeAttribute("style");
        }
        if (board.update) board.update();
        paintBoard();
        if (!el.board.open) {
          if (board.floating) {
            el.board.show();
            document.activeElement?.blur();
          } else el.board.showModal();
        }
        if (board.floating) { layoutBoard(); placeBoard(); syncBoardAspect(); }
      };
      const closeBoard = () => {
        finishScreenPointer(true); finishBoardPointer();
        const closing = board;
        board = null;
        closing?.onClose?.();
        closing?.reader?.remove();
        if (el.board.open) el.board.close();
        if (floatingId) {
          if (lastBoard === controller) { lastBoardWidth = boardWindow.width; lastBoardHeight = boardWindow.height; lastBoard = null; }
          for (const off of boardListeners) off();
          boardListeners.length = 0;
          closing?.dispose();
          el.board.remove();
          el.boardScreen.width = el.boardScreen.height = 0;
          const index = floatingBoards.indexOf(controller);
          if (index >= 0) floatingBoards.splice(index, 1);
          stackBoards();
          scheduleBoardSave();
        }
      };
      const updateBoard = (elapsed) => {
        if (board?.update) board.update(elapsed);
        if (board && board.version !== boardShown) paintBoard();
      };
      // A key a board takes for itself (the directory's numbers): true when it did, "close" when done with it too.
      const boardKey = (key) => {
        const took = board.key(key);
        if (took === "close") closeBoard();
        else if (took) updateBoard();
        return !!took;
      };
      const pageBoard = (step) => {
        if (!board) return;
        finishScreenPointer(true);
        board.go((board.index + step + board.count) % board.count);
        updateBoard();
      };
      on(el.board, "keydown", (e) => {
        interactBoard();
        if (e.target.closest(".board-filter-menu")) {
          if (e.key === "Escape") { showFilters(false); el.boardFilter.focus(); }
          else return;
        }
        else if (e.key === "Escape") {
          if (!el.boardFilterMenu.hidden) showFilters(false);
          else closeBoard();
        }
        else if (e.key === "ArrowLeft") pageBoard(-1);
        else if (e.key === "ArrowRight") pageBoard(1);
        else if (!(board?.key && !e.repeat && boardKey(e.key))) return;
        e.preventDefault();
        e.stopPropagation();
      });
      on(el.boardFilterMenu, "click", (e) => {
        const tab = e.target.closest("[data-filter-tab]");
        if (!tab) return;
        interactBoard(); filterTab = tab.dataset.filterTab;
        el.boardFilterList.scrollTop = 0;
        paintFilters();
      });
      on(el.boardFilterMenu, "keydown", (e) => {
        if (!e.target.closest("[data-filter-tab]") || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation();
        const current = filterTabs.findIndex((tab) => tab.dataset.filterTab === filterTab);
        const next = e.key === "Home" ? 0 : e.key === "End" ? filterTabs.length - 1
          : (current + (e.key === "ArrowRight" ? 1 : filterTabs.length - 1)) % filterTabs.length;
        filterTab = filterTabs[next].dataset.filterTab;
        el.boardFilterList.scrollTop = 0;
        paintFilters();
        filterTabs[next].focus();
      });
      on(el.boardFilterList, "change", (e) => {
        const input = e.target.closest("[data-filter-choice]");
        if (!input) return;
        interactBoard();
        const choices = filterOptions().map(filterKey);
        let values;
        if (input.dataset.filterChoice === "all") values = input.checked ? null : [];
        else {
          const selected = new Set(board.filters[filterTab] ?? choices);
          if (input.checked) selected.add(input.value); else selected.delete(input.value);
          values = choices.every((key) => selected.has(key)) ? null : [...selected];
        }
        board.setFilter(filterTab, values);
        updateBoard();
        scheduleBoardSave();
      });
      on(el.boardRollup, "change", () => {
        if (!board?.floating) return;
        interactBoard();
        board.setRollup(el.boardRollup.checked);
        updateBoard();
        scheduleBoardSave();
      });
      on(el.boardDots, "click", (e) => {
        const dot = e.target.closest(".board-dot");
        if (!dot || !board) return;
        interactBoard(); finishScreenPointer(true);
        dot.blur();
        board.go(+dot.dataset.page);
        updateBoard();
      });
      on(el.board, "click", (e) => {
        const button = e.target.closest("[data-action]");
        if (!button) return;
        interactBoard();
        button.blur();
        if (button.dataset.action === "board-close") closeBoard();
        else if (button.dataset.action === "board-prev") pageBoard(-1);
        else if (button.dataset.action === "board-next") pageBoard(1);
        else if (button.dataset.action === "board-filter") showFilters(el.boardFilterMenu.hidden);
        else if (button.dataset.action === "board-filter-done") { showFilters(false); el.boardFilter.focus({ preventScroll: true }); }
        else if (button.dataset.action === "board-pause" && (board?.floating || board?.carousel)) {
          board.setPaused(!board.paused);
          paintBoardPause();
          scheduleBoardSave();
        }
      });
      const controller = {
        open: openBoard, close: closeBoard, update: updateBoard, fit: fitBoard,
        setHidden(on) {
          if (el.board.hidden === on) return;
          finishScreenPointer(true); finishBoardPointer();
          if (on && el.board.contains(document.activeElement)) document.activeElement.blur();
          el.board.hidden = on;
          if (!on && board) {
            // Resume this screen's rotation from now, without changing its pause setting.
            board.go(board.index);
            updateBoard();
            layoutBoard();
            placeBoard();
            syncBoardAspect();
          }
        },
        escape() { if (!el.boardFilterMenu.hidden) showFilters(false); else closeBoard(); },
        bounds: boardBounds,
        setLayer(layer) { el.board.style.zIndex = String(layer); },
        get width() { return boardWindow.width; },
        get height() { return boardWindow.height; },
        snapshot() { return { x: boardWindow.x, y: boardWindow.y, width: boardWindow.width, height: boardWindow.height, screen: board.view, paused: board.paused, filters: board.filters, rollup: board.rollup, controlsHidden }; },
        dispose() {
          closeBoard();
          for (const off of boardListeners) off();
          boardListeners.length = 0;
        }
      };
      return controller;
    };
    const mainBoard = createBoardWindow(el.board);
    const openFloatingBoard = (next, saved = null) => {
      // Bound bitmap/DOM memory while still opening a fresh window on every click.
      if (floatingBoards.length === MAX_FLOATING_BOARDS) floatingBoards[0].close();
      const node = el.board.cloneNode(true);
      node.querySelector(".board-content")?.remove();
      node.removeAttribute("open");
      const popup = createBoardWindow(node, ++boardWindowId, saved);
      el.board.parentElement.append(node);
      floatingBoards.push(popup);
      popup.open(next.createReader(saved));
      if (panelsHidden) popup.setHidden(true);
      stackBoards();
      return popup;
    };
    const restoreBoards = (next) => {
      if (boardSavingEnabled) return;
      const saved = readBoardState();
      boardSavingEnabled = true;
      boardSavingSuspended = true;
      if (saved) {
        lastBoardWidth = saved.lastWidth;
        lastBoardHeight = saved.lastHeight ?? lastBoardWidth / BOARD_RATIO;
        for (const entry of saved.windows) openFloatingBoard(next, entry);
        lastBoard = floatingBoards[saved.lastUsed] || null;
      }
      boardSavingSuspended = false;
    };
    const openBoard = (next) => {
      if (!next.floating) { mainBoard.open(next); return; }
      if (panelsHidden) return;
      restoreBoards(next);
      lastBoard = openFloatingBoard(next);
      scheduleBoardSave();
    };
    const closeBoard = (preserve = false) => {
      if (preserve && !boardSavingSuspended) {
        saveBoardState();
        boardSavingSuspended = true;
      }
      mainBoard.close();
      while (floatingBoards.length) floatingBoards[floatingBoards.length - 1].close();
    };
    const updateBoard = (elapsed) => {
      mainBoard.update(elapsed);
      if (!panelsHidden) for (let i = 0; i < floatingBoards.length; i++) floatingBoards[i].update(elapsed);
    };
    // Active gameplay borrows the play area without changing the visitor's saved panel choices.
    const setPanelsHidden = (on) => {
      const arcadeGame = document.body.classList.contains("arcade-game");
      sheet.setPlaying(arcadeGame);
      on = !!on;
      sheet.setHidden(on && !arcadeGame);
      if (on === panelsHidden) return;
      panelsHidden = on;
      for (const popup of floatingBoards) popup.setHidden(on);
    };
    const openRecipe = () => showRecipe(false);
    const closeRecipe = () => {
      if (el.recipe.open) el.recipe.close();
    };
    on(el.recipe, "keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      closeRecipe();
    });
    // Every popup closes when the visitor presses outside it, in every scene: a modal dialog on its
    // backdrop (the press lands on the dialog itself, outside its box), a card or a pause box anywhere
    // else on the page. The island's dialogs are registered here; a scene adds its own.
    const outside = [];
    const dismissOutside = (node, close) => {
      if (node) outside.push({ node, close });
    };
    on(document, "pointerdown", (e) => {
      for (const entry of outside) {
        const node = entry.node;
        if (node.tagName === "DIALOG" ? !node.open : node.hidden) continue;
        const r = node.getBoundingClientRect();
        if (node.contains(e.target) && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) continue;
        entry.close();
      }
    }, true);
    dismissOutside(el.recipe, closeRecipe);
    dismissOutside(el.board, () => mainBoard.close());
    dismissOutside($("donation-popup"), () => BL.donationPopup.closeOutside());
    // The Genesis Museum (timechain-room-genesis.js): its Proof of Knowledge panel, which the room fills and shows, and
    // the whitepaper's reader, whose strip the room slides. The panel's own button hides it; the reader's closes it,
    // as a press outside it does.
    const genesis = { portal: $("genesis-portal"), body: $("genesis-portal-body"), reader: $("wp-reader"), view: $("wp-reader-view"), strip: $("wp-reader-strip"), thumb: $("wp-reader-thumb"), page: $("wp-reader-page"), about: $("wp-reader-about") };
    const showGenesisPortal = (shown) => { genesis.portal.hidden = !shown; };
    const openReader = () => { if (!genesis.reader.open) genesis.reader.showModal(); };
    const closeReader = () => { if (genesis.reader.open) genesis.reader.close(); };
    on(genesis.portal, "click", (e) => { const button = e.target.closest("[data-action='genesis-portal-close']"); if (button) { button.blur(); showGenesisPortal(false); } });
    on(genesis.reader, "click", (e) => { const button = e.target.closest("[data-action='reader-close']"); if (button) { button.blur(); closeReader(); } });
    dismissOutside(genesis.reader, closeReader);
    const copyRecipe = async (button) => {
      // Keep Escape in the dialog after copying, even on browsers that don't focus a clicked button.
      button.focus({ preventScroll: true });
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(el.recipeText.textContent); copied = true; } catch { }
      }
      if (signal.aborted || !el.recipe.open) return;
      if (!copied) {
        // The rest of the page is inert. Select the prompt inside the modal for legacy or manual copy.
        const selection = window.getSelection();
        if (selection) {
          selection.selectAllChildren(el.recipeText);
          try { copied = document.execCommand("copy"); } catch { }
          if (copied) selection.removeAllRanges();
        }
      }
      window.clearTimeout(copyTimer);
      button.textContent = copied ? "Copied" : "Copy the selected text";
      copyTimer = window.setTimeout(() => { button.textContent = "Copy prompt"; }, 1600);
    };
    const primaryPointerEvent = (e) => {
      if (e.button !== 0) return;
      // Pressing or releasing one mouse button while another stays held is a
      // pointermove, both natively and through the virtual carry cursor.
      const down = e.type === "pointerdown" || e.type === "pointermove" && (e.buttons & 1);
      if (down) {
        if (primaryPointer >= 0 || primaryKey || el.primary.hidden) return;
        e.preventDefault(); e.stopPropagation();
        primaryPointer = e.pointerId;
        // The locked carry cursor already captures its synthetic pointer target.
        if (e.isTrusted && !document.pointerLockElement) el.primary.setPointerCapture(e.pointerId);
        if (actionHandler) actionHandler("weapon-primary-down");
      } else if (e.pointerId === primaryPointer) {
        e.preventDefault(); e.stopPropagation();
        finishPrimary(false);
        el.primary.blur();
      }
    };
    on(el.primary, "pointerdown", primaryPointerEvent);
    on(el.primary, "pointerup", primaryPointerEvent);
    on(el.primary, "pointermove", primaryPointerEvent);
    on(el.primary, "pointercancel", (e) => { if (e.pointerId === primaryPointer) finishPrimary(true); });
    on(el.primary, "lostpointercapture", (e) => { if (e.pointerId === primaryPointer) finishPrimary(true); });
    on(el.primary, "keydown", (e) => {
      if (e.code !== "Space" && e.code !== "Enter") return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat || primaryKey || primaryPointer >= 0 || el.primary.hidden) return;
      primaryKey = e.code;
      if (actionHandler) actionHandler("weapon-primary-down");
    });
    on(el.primary, "keyup", (e) => {
      if (e.code !== primaryKey) return;
      e.preventDefault(); e.stopPropagation();
      finishPrimary(false);
    });
    on(el.primary, "blur", () => finishPrimary(true));
    on(window, "blur", () => finishPrimary(true));
    on(document, "visibilitychange", () => { if (document.hidden) finishPrimary(true); });
    on(el.primary, "contextmenu", (e) => e.preventDefault());
    // The AK button fires while it is held: a press pulls the trigger (or, with the AK put away, takes it out) and
    // letting go releases it, so a held press is full auto. A keyboard press is still one burst, through the click.
    const weaponPointerEvent = (e) => {
      if (e.button !== 0) return;
      // As the primary's: a press or release under another held button arrives as a pointermove.
      const down = e.type === "pointerdown" || e.type === "pointermove" && (e.buttons & 1);
      if (down) {
        if (weaponPointer >= 0 || el.weapon.hidden) return;
        e.preventDefault(); e.stopPropagation();
        weaponPointer = e.pointerId;
        if (e.isTrusted && !document.pointerLockElement) el.weapon.setPointerCapture(e.pointerId);
        if (actionHandler) actionHandler("weapon-secondary-down");
      } else if (e.pointerId === weaponPointer) {
        e.preventDefault(); e.stopPropagation();
        finishWeapon(false);
        el.weapon.blur();
      }
    };
    on(el.weapon, "pointerdown", weaponPointerEvent);
    on(el.weapon, "pointerup", weaponPointerEvent);
    on(el.weapon, "pointermove", weaponPointerEvent);
    on(el.weapon, "pointercancel", (e) => { if (e.pointerId === weaponPointer) finishWeapon(true); });
    on(el.weapon, "lostpointercapture", (e) => { if (e.pointerId === weaponPointer) finishWeapon(true); });
    on(window, "blur", () => finishWeapon(true));
    on(document, "visibilitychange", () => { if (document.hidden) finishWeapon(true); });
    on(el.weapon, "contextmenu", (e) => e.preventDefault());
    const attackPointerEvent = (e) => {
      if (e.button !== 0) return;
      if (e.type === "pointerdown") {
        if (attackPointer >= 0 || el.attack.hidden) return;
        e.preventDefault(); e.stopPropagation();
        attackPointer = e.pointerId;
        if (e.isTrusted) el.attack.setPointerCapture(e.pointerId);
        if (actionHandler) actionHandler("weapon-attack-down");
      } else if (e.pointerId === attackPointer) {
        e.preventDefault(); e.stopPropagation();
        finishAttack(false);
      }
    };
    on(el.attack, "pointerdown", attackPointerEvent);
    on(el.attack, "pointerup", attackPointerEvent);
    on(el.attack, "pointercancel", (e) => { if (e.pointerId === attackPointer) finishAttack(true); });
    on(el.attack, "lostpointercapture", (e) => { if (e.pointerId === attackPointer) finishAttack(true); });
    on(window, "blur", () => finishAttack(true));
    on(document, "visibilitychange", () => { if (document.hidden) finishAttack(true); });
    on(el.attack, "contextmenu", (e) => e.preventDefault());
    // The face opens the driven Ooga's Character Profile (profile-island.js; a gorilla's, its Ooga's), where its owner
    // edits it; carry or combat is X, or on a touch screen the target beside it (`view`). With no profiles on the page
    // it switches them as it did.
    const pressMode = () => {
      // Programmatic taps can still reach the portrait behind a modal menu.
      if (el.mode.closest("[inert]")) return;
      if (modeSelected) { if (BL.profileOpen && modeName) BL.profileOpen(modeName); else if (actionHandler) actionHandler("mode-toggle"); }
      else {
        document.body.dataset.bannerOogas = "true";
        sheet.selectTab("roster");
      }
    };
    let modePointer = -1;
    on(el.mode, "pointerdown", (e) => {
      if (e.button !== 0 || modePointer >= 0) return;
      e.preventDefault(); e.stopPropagation();
      modePointer = e.pointerId;
      if (e.isTrusted) el.mode.setPointerCapture(e.pointerId);
    });
    const finishModePress = (e, cancel = false) => {
      if (e.pointerId !== modePointer) return;
      e.preventDefault(); e.stopPropagation();
      modePointer = -1;
      if (el.mode.hasPointerCapture(e.pointerId)) el.mode.releasePointerCapture(e.pointerId);
      if (!cancel) pressMode();
      el.mode.blur();
    };
    on(el.mode, "pointerup", (e) => finishModePress(e));
    on(el.mode, "pointercancel", (e) => finishModePress(e, true));
    on(el.mode, "lostpointercapture", (e) => { if (e.pointerId === modePointer) finishModePress(e, true); });
    on(el.mode, "contextmenu", (e) => e.preventDefault());
    for (const b of el.actions.filter((button) => !button.dataset.action.startsWith("board-"))) on(b, "click", (e) => {
      // Native and virtual pointer clicks already completed their press/release.
      // A detail-zero click is an assistive or programmatic tap without a hold.
      if (b === el.primary && (e.detail !== 0 || primaryPointer >= 0 || primaryKey)) return;
      if (b === el.weapon && (e.detail !== 0 || weaponPointer >= 0)) return;
      if (b === el.mode && e.detail !== 0) return;
      if (b.dataset.action === "recipe-copy") return copyRecipe(b);
      b.blur();
      if (b.dataset.action === "feed") openFeed();
      else if (b.dataset.action === "recipe-close") closeRecipe();
      else if (b.dataset.action === "intro-go") b.closest("[data-intro]").hidden = true;
      else if (b === el.modeDestination) BL.destinationMap.open(true);
      else if (b === el.mode) pressMode();
      else if (b.dataset.action === "account-login") BL.net.login();
      else if (b.dataset.action === "account-logout") BL.cloudPanel?.signOutFrom ? BL.cloudPanel.signOutFrom(b, () => BL.net.logout()) : BL.net.logout();
      else if (b.dataset.action === "account-rejoin") BL.net.rejoin();
      else if (b.dataset.action === "rail-mic") BL.voice.toggle();
      else actionHandler && actionHandler(b.dataset.action);
    });
    // A game's side panels fold away and come back from a tab on the screen's edge: a `data-fold`
    // button toggles the panel it names, and the stylesheet shows the tab while the panel is folded.
    for (const b of document.querySelectorAll("[data-fold]")) on(b, "click", () => {
      b.blur();
      const panel = document.getElementById(b.dataset.fold);
      panel.dataset.folded = String(panel.dataset.folded !== "true");
    });
    // Hover owns one bounded nameplate.
    const createTooltip = (element, textElement, healthElement, healthFillElement, showHealth = healthEnabled) => {
      let tipText = "", tipState = "", tipHealth = -1, tipHealthMax = -1, tipW = 0, tipH = 0, tipCave = null, tipName = false, tipLeft = NaN, tipTop = NaN;
      let tipVisibility = null, tipSpeechBottom = -Infinity, tipNoStatusDot = false, tipViewport = 0;
      const tipScreen = { x: 0, y: 0, depth: 0 };
      // A tooltip's box depends only on its text, its name/no-status-dot classes (the health bar rides
      // on the name class) and the viewport width (the name class's max-width), so a tooltip measured
      // before never needs the offset reads' forced layout again. A 0x0 read is a drag-hid tooltip
      // (body.orbit-dragging / mine-dragging): never cached, so the first real hover measures again.
      const tipSizeCache = new Map();
      const measureTooltip = () => {
        tipViewport = viewW;
        const key = `${tipName}\0${tipNoStatusDot}\0${tipViewport}\0${tipText}`, size = tipSizeCache.get(key);
        if (size) {
          tipW = size.w; tipH = size.h;
        } else {
          tipW = element.offsetWidth; tipH = element.offsetHeight;
          if (tipW || tipH) {
            if (tipSizeCache.size >= 64) tipSizeCache.clear();
            tipSizeCache.set(key, { w: tipW, h: tipH });
          }
        }
      };
      const placeTooltip = (left, top) => {
        // A scene with a menu along the foot of the view keeps the label over it (`BL.hud.tooltipFloor`, its height).
        const floor = BL.hud.tooltipFloor ? viewH - BL.hud.tooltipFloor : Infinity;
        if (top + tipH > floor) top = floor - tipH;
        left = Math.round(left); top = Math.round(top);
        if (left === tipLeft && top === tipTop) return;
        tipLeft = left; tipTop = top;
        element.style.transform = `translate(${left}px, ${top}px)`;
      };
      let tipBaseText = "";
      const shownName = () => !tipNoStatusDot && tipCave?.humanControlled ? BL.net.state.me?.display || tipBaseText : tipBaseText;
      const tooltip = {
        show: (text, x, y, cave = null, noStatusDot = false, above = false) => {
          if (cave !== tipCave) tipSpeechBottom = -Infinity;
          tipCave = cave;
          const name = !!cave;
          tipBaseText = text;
          const changedDot = tipNoStatusDot !== noStatusDot;
          tipNoStatusDot = noStatusDot;
          text = shownName();
          const changed = text !== tipText || name !== tipName || changedDot;
          element.classList.toggle("tooltip--no-status-dot", noStatusDot);
          if (name !== tipName) {
            tipName = name;
            element.classList.toggle("tooltip--name", name);
            healthElement.hidden = !showHealth || !name;
            if (!name) {
              tipState = "";
              tipHealth = tipHealthMax = -1;
              delete element.dataset.state;
              element.removeAttribute("aria-label");
            }
          }
          element.hidden = false;
          if (changed) {
            tipText = text;
            tipState = "";
            textElement.textContent = text;
            measureTooltip();
          }
          if (cave) {
            tooltip.update();
            return;
          }
          const w = tipW, h = tipH;
          const left = above ? Math.max(8, Math.min(viewW - w - 8, x - w / 2)) : Math.min(viewW - w - 8, x + 14);
          const top = above ? Math.max(8, y - h - 10) : y + 18 + h > viewH ? y - h - 10 : y + 18;
          placeTooltip(left, top);
        },
        setVisibility: (visibility) => {
          tipVisibility = visibility;
          if (!visibility) tooltip.hide();
        },
        get visibility() { return tipVisibility; },
        beginFrame: () => {
          tipSpeechBottom = -Infinity;
          tooltip.update(false);
        },
        update: (place = true) => {
          if (!tipCave) return;
          const text = shownName();
          if (text !== tipText) {
            textElement.textContent = tipText = text;
            tipState = "";
            measureTooltip();
          }
          const state = statusFor(tipCave);
          let healthChanged = false;
          if (showHealth) {
            const healthMax = tipCave.health && tipCave.health.max || BL.crew.HEALTH_MAX;
            const health = tipCave.health ? Math.max(0, Math.min(healthMax, tipCave.health.value)) : healthMax;
            healthChanged = health !== tipHealth || healthMax !== tipHealthMax;
            if (healthChanged) {
              tipHealth = health; tipHealthMax = healthMax;
              healthFillElement.style.transform = `scaleX(${health / healthMax})`;
              healthElement.setAttribute("aria-valuemax", String(healthMax));
              healthElement.setAttribute("aria-valuenow", String(Math.ceil(health)));
            }
          }
          if (state !== tipState || healthChanged) {
            tipState = state;
            element.dataset.state = state;
            element.setAttribute("aria-label", showHealth
              ? `${tipText}, ${STATE_LABELS[state]}, ${Math.ceil(tipHealth)} of ${tipHealthMax} health`
              : `${tipText}, ${STATE_LABELS[state]}`);
          }
          element.hidden = !tipVisibility || !tipVisibility.anchor(tipCave, tipScreen);
          if (element.hidden) return;
          if (tipViewport !== viewW) measureTooltip();
          if (!place) return;
          // Speech can push the name down at the top edge, where the bubble has no room to rise.
          const top = Math.max(8, tipScreen.y - 2 - tipH, tipSpeechBottom + 6);
          placeTooltip(Math.max(8, Math.min(viewW - tipW - 8, tipScreen.x - tipW / 2)), top);
        },
        // Speech sits above the name, which stays anchored to the head.
        speechSpace: (cave) => cave && cave === tipCave && !element.hidden ? tipH + 6 : 0,
        belowSpeech: (cave, bottom) => {
          if (cave && cave === tipCave && bottom > tipSpeechBottom) tipSpeechBottom = bottom;
        },
        hide: () => {
          tipCave = null;
          tipSpeechBottom = -Infinity;
          element.hidden = true;
          element.classList.remove("tooltip--name");
          healthElement.hidden = true;
          delete element.dataset.state;
          element.removeAttribute("aria-label");
          tipName = false;
          tipText = tipState = "";
          tipHealth = tipHealthMax = -1;
        }
      };
      return tooltip;
    };
    const tooltip = createTooltip(el.tooltip, el.tooltipText, el.tooltipHealth, el.tooltipHealthFill);
    // A hint follows the scene's current action. Return the one hint node to its home when hidden so the
    // next visit can still find it and the log contains only live messages.
    const hintLine = makeLine("message-hint");
    const removeHint = () => {
      window.clearTimeout(hintTimer);
      window.clearTimeout(hintHideTimer);
      el.hint.classList.remove("show");
      el.hint.hidden = true;
      if (hintLine.parentNode) { el.messageStack.append(el.hint); hintLine.remove(); }
    };
    hintLine.dismissMessage = removeHint;
    const hideHint = () => {
      window.clearTimeout(hintTimer);
      window.clearTimeout(hintHideTimer);
      el.hint.classList.remove("show");
      hintHideTimer = window.setTimeout(removeHint, MESSAGE_FADE_MS);
    };
    const hint = (text, ms = 4200) => {
      window.clearTimeout(hintTimer);
      window.clearTimeout(hintHideTimer);
      el.hint.textContent = BL.controls.words(text);
      el.hint.hidden = false;
      hintLine.children[1].append(el.hint);
      $("message-log").append(hintLine);
      el.hint.classList.add("show");
      hintTimer = window.setTimeout(hideHint, ms);
    };
    const selectTab = (name) => sheet.selectTab(name);
    const foldPanels = () => sheet.fold();
    // Registered before actor controls: a popup or the sheet takes one Escape
    // before cursor capture or possession can change. Dialogs keep their own
    // nested Escape actions (for example a board's filter menu).
    on(window, "keydown", (e) => {
      if (e.key !== "Escape" || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      // Chat owns IME state and first returns focus from its editor to its tab.
      if (e.target.id === "chat-input" || e.target.id === "chat-display") return;
      // A field marked `data-own-escape` (the seated HUD's typed bet) takes Escape itself, to put back what was typed.
      if (e.target.closest && e.target.closest("[data-own-escape]")) return;
      if (document.querySelector("dialog:modal") || e.target.closest && e.target.closest('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      let closed = false;
      if (!panelsHidden && floatingBoards.length) {
        floatingBoards[floatingBoards.length - 1].escape();
        closed = true;
      } else {
        for (let i = outside.length - 1; i >= 0; i--) {
          const entry = outside[i], node = entry.node;
          if (node.tagName === "DIALOG" ? !node.open : node.hidden || !node.getClientRects().length) continue;
          entry.close();
          closed = true;
          break;
        }
      }
      // A scene-owned screen (the Factory kiosk) keeps Escape while its controls
      // have focus. Focusing a panel still lets the visitor close that panel.
      if (!closed && !(escapeHeld?.() && !e.target.closest?.(".sheet"))) closed = sheet.escape();
      if (closed) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    // End this visit; the attached sheet rows belong to the page.
    const dispose = () => {
      BL.destinationMap.disconnect(mapProvider);
      delete document.body.dataset.bannerOogas;
      sheet.dispose();
      finishPrimary(true);
      finishWeapon(true);
      finishAttack(true);
      removeHint();
      window.clearTimeout(copyTimer);
      for (const off of listeners) off();
      listeners.length = 0;
      if (lifetime) lifetime.abort();
      if (liveRows === rosterRows) liveRows = liveOnline = null;
      if (liveDonors === bananas.refresh) liveDonors = null;
      // Page-owned roster and donation rows remain attached; the next visit reconciles their contents.
      tooltip.hide();
      modePointer = -1;
      setGorilla(null);
      setMode(null, false, "detached", false);
      setPrimary(false, false, null);
      primaryGeometry = null;
      el.primaryIcon.width = ICON_PX;
      setWeapon(false, false, 0);
      setMagazine(0, 0, 0, false);
      setJetpack(false, false, 0);
      closeRecipe();
      closeBoard(true);
      destinationNames = [];
      mainBoard.dispose();
      el.board.classList.remove("board-floating");
      el.board.removeAttribute("style");
      window.clearTimeout(destinationLabelTimer);
      el.modeDestinationName.classList.remove("show");
    };
    // Hidden until a scene's pilot shows it (pilot.js `syncModeHud`): a game with no pilot (Drop, Orbit, Mine, the hall's
    // machines and cabinets) has no carry or combat to switch between.
    setMode(null, false, "detached", false);
    return {
      // Engines keep this facade while a retained scene takes a fresh visit signal and sheet state.
      renew(signal) {
        const next = create({ roster, healthEnabled, signal, escapeHeld });
        next.tooltip.setVisibility(this.tooltip.visibility);
        next.onAction(actionHandler);
        Object.defineProperties(this, Object.getOwnPropertyDescriptors(next));
        return this;
      },
      el, genesis, showGenesisPortal, openReader, closeReader, openFeed, openRecipe, closeRecipe, dismissOutside, openBoard, closeBoard, updateBoard, restoreBoards, setPanelsHidden, foldPanels, setRosterRow, setStats, setAct, setMode, setWeaponSkin, setDestinations, setMapViews, setGorilla, setGorillaSmashPower, setDetachedView, fadeDetachedName, setAreaLabel, setPrimary, setWeapon, setMagazine, setJetpack, setSubtitle, onAction, toast, toastShown, chat: chatLine, tooltip, hint, hideHint, letterSign, selectTab, setPileValueVisible, dispose };
  };
  // The menu and classic banner share the account actions. The sheet keeps one set of session controls.
  const ROOM_WORDS = { replaced: "open in another tab", full: "island full" };
  // What voice needs cannot change in a page's life: worked out once, so the button can name what this browser lacks
  // before the visitor is asked to join.
  let voiceSupportReason = null;
  const voiceReason = () => {
    if (voiceSupportReason === null) {
      const support = BL.voice && BL.voice.support ? BL.voice.support() : { secure: true, webrtc: true, mic: true };
      voiceSupportReason = !support.secure ? "Voice needs a secure page" : !support.webrtc ? "This browser has no WebRTC" : !support.mic ? "This browser has no microphone" : "";
    }
    return voiceSupportReason;
  };
  let accountPicker = null;
  const writeAccount = (id, key, value) => {
    const el = $(id);
    if (el[key] !== value) el[key] = value;
  };
  let accountTopNode = null;
  const accountTop = () => accountTopNode || (accountTopNode = $("account-top"));
  let bellTopNode = null;
  const bellTop = () => bellTopNode || (bellTopNode = $("notification-bell"));
  // Add an Ooga, with its note when a sign-in was refused for want of an Ooga: a scene's HUD opens it, and the director
  // with no HUD at hand.
  const REFUSALS = Object.freeze({
    "contributor-required": "Signing in needs an Ooga of your own, and the island has none for this GitHub account yet. A new Ooga arrives once it is merged and the island next deploys. Here is how to make one.",
    "name-taken": "Your GitHub username can't be used on the island as it is, usually because another Ooga already goes by it, so this account can't sign in yet. Ask a maintainer on GitHub and they will sort it out with you.",
    "joining-paused": "New players can't join just now. Nothing is wrong with your account: please try again a little later. You can make your Ooga while you wait."
  });
  const showRecipe = (refused) => {
    const recipe = $("recipe"), note = $("recipe-note");
    note.hidden = !refused;
    if (refused) note.textContent = REFUSALS[refused] || REFUSALS["contributor-required"];
    if (!recipe.open) recipe.showModal();
  };
  const showAccount = (state) => {
    const button = $("account-mute");
    if (!accountPicker) {
      accountPicker = BL.microphonePicker.create({ reserve: true });
      button.after(accountPicker.button);
    }
    const { backend, me, room } = state;
    const live = !!me && room === "live", words = live ? "" : ROOM_WORDS[room] || "";
    const top = accountTop(), topTip = me ? `Signed in as ${me.display} · Sign out` : state.openJoining ? "Sign in with GitHub" : "Sign in with GitHub · needs your own Ooga";
    if (top.hidden !== !backend) top.hidden = !backend;
    if (top.title !== topTip) {
      top.title = topTip;
      top.setAttribute("aria-label", me ? "Sign out" : "Sign in with GitHub");
      top.dataset.signed = String(!!me);
      top.dataset.action = me ? "account-logout" : "account-login";
    }
    const classic = document.body.dataset.ui === "classic";
    writeAccount("account-login", "hidden", !classic || !backend || !!me);
    writeAccount("account-logout", "hidden", !classic || !me);
    writeAccount("account-rejoin", "hidden", !me || !words);
    writeAccount("account-rejoin", "title", words);
    const chat = BL.chatCall?.room;
    accountPicker.update(chat ? BL.chatCall.media : BL.voice, !!chat || live, !!chat);
    if (!chat) writeAccount("account-react", "disabled", !live || !state.reactions);
    // The hosted stage and the older audience relay have their own eligibility rules (cloud-panel.js).
    if (chat || BL.cloudPanel?.relay()) return;
    const voice = BL.voice.stats;
    const iceBlocked = voice.error === BL.voice.ICE_BLOCKED;
    const voiceFailure = iceBlocked ? voice.error : voice.returning ? voice.micError : voice.enabled ? "" : voice.error || voice.micError;
    const reason = voiceReason();
    // As Ooga Chat's footer: the microphone always first, off and reading Unmute until in voice, then Join voice or Leave
    // voice. In voice the microphone is Mute or Unmute in Ooga Chat's colours (green while live, red while muted), says
    // Reconnecting voice while a dropped voice comes back (still setting the mute it lands with), and says why a
    // returning visitor's voice failed rather than offering an unexplained Unmute.
    const showControls = live || backend && !classic;
    // A returning visitor's first pointerup starts listening before the click. Keep that click and
    // a recovering speaker's choice of how to land available while their connection is joining.
    const resuming = voice.returning || voice.reconnecting, inVoice = voice.enabled || resuming;
    const micOn = live && inVoice && !reason && (!voice.joining || resuming);
    const failed = micOn && !voice.reconnecting && voiceFailure, asMic = micOn && !voice.reconnecting && !voiceFailure;
    writeAccount("account-mute", "hidden", !showControls);
    writeAccount("account-mute", "disabled", !micOn);
    const muteWords = micOn && voice.reconnecting ? "Reconnecting voice" : failed ? `Voice: ${voiceFailure}` : asMic && !voice.muted ? "Mute" : "Unmute";
    BL.nativeIcons.label(button, muteWords);
    writeAccount("account-voice", "hidden", !showControls);
    writeAccount("account-voice", "textContent", inVoice ? "Leave voice" : reason ? reason : voice.joining ? "Joining…" : voiceFailure ? `Voice: ${voiceFailure}` : "Join voice");
    writeAccount("account-voice", "disabled", !live || !inVoice && (voice.joining || !!reason));
    // A blocked WebRTC explains itself in a tooltip, and only while it is the reason: a VPN's leak protection is what
    // usually does it, by turning off non-proxied UDP (Brave's "WebRTC IP handling policy").
    const voiceTip = iceBlocked
      ? "A VPN's leak protection can block WebRTC by setting the browser's IP handling policy to disable non-proxied UDP (Brave specific). Allow WebRTC for this site, or turn that protection off."
      : "";
    writeAccount("account-voice", "title", inVoice ? "" : voiceTip);
    writeAccount("account-mute", "title", failed ? voiceTip : "");
    const pressed = String(asMic && voice.muted), mic = asMic ? voice.muted ? "muted" : "live" : "";
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    if (button.dataset.mic !== mic) button.dataset.mic = mic;
  };
  // The microphone's note (#181), page-level as the account line is: muted in voice, it stays until unmuted;
  // alone in voice (nobody here to hear, so the microphone is held off), it says so until someone comes; held (Ooga Chat's
  // public audience is still being cut off after leaving the outdoors, outdoor-voice.js), it says so until the room confirms;
  // unmuting, or someone coming, says "Mic on" for MIC_ON_MS, then it goes. Before voice it is a live player's button to join it. A mute outranks alone.
  // `keyed` is whether the page reserves M for voice mute outside editable fields.
  const MIC_ON_MS = 1500, MIC_COARSE = window.matchMedia("(pointer: coarse)").matches;
  let micShown = "", micTimer = 0;
  // The middle of the banner belongs to visible actions only. Measure every line before moving any of them.
  // A wide later line can drop below the controls without pulling the first one out of the rail.
  let micRow = null;
  const middle = Array.from({ length: 5 }, () => ({ node: null, width: 0, height: 0 }));
  const measureLine = (line, node) => {
    line.width = node && !node.hidden ? node.offsetWidth : 0;
    line.height = line.width ? node.offsetHeight : 0;
    line.node = line.height ? node : null;
  };
  const positionLine = (node, x, y, row) => {
    if (node.dataset.row !== row) node.dataset.row = row;
    if (node.style.getPropertyValue("--mic-x") !== x) node.style.setProperty("--mic-x", x);
    if (node.style.getPropertyValue("--mic-top") !== y) node.style.setProperty("--mic-top", y);
  };
  // The touch radar starts below the visible banner actions.
  const clearMinimap = bottom => {
    const style = $("minimap").style, limit = Math.ceil(bottom) + "px";
    if (style.getPropertyValue("--middle-bottom") !== limit) style.setProperty("--middle-bottom", limit);
  };
  const placeMic = () => {
    if (!micRow) return;
    const note = $("mic-note"), pet = $("pet-note"), duel = $("duel-stack");
    const action = document.querySelector(".banner-action"), panel = document.querySelector(".banner-panel");
    if (document.body.dataset.ui !== "next") {
      // The classic title occupies the centre. Leave its notes where the banner put them.
      if (!panel && !action) return;
      let top = micRow.below;
      if (note.offsetHeight) top = Math.max(top, note.getBoundingClientRect().bottom + 6);
      if (pet.offsetHeight) top = Math.max(top, pet.getBoundingClientRect().bottom + 6);
      if (duel.offsetHeight) top = Math.max(top, duel.getBoundingClientRect().bottom + 6);
      clearMinimap(action && action.offsetHeight ? top + action.offsetHeight + 6 : top);
      if (action) positionLine(action, "50%", top + "px", "below");
      if (panel) positionLine(panel, "50%", top + "px", "below");
      return;
    }
    const den = $("poker-now");
    measureLine(middle[0], den && !den.hidden ? den : $("keep-now"));
    measureLine(middle[1], note);
    measureLine(middle[2], pet);
    measureLine(middle[3], action);
    measureLine(middle[4], duel);
    const { top, bottom, below, right, width } = micRow, mid = width / 2;
    let y = top, foot = micRow.foot, edge = micRow.controls;
    for (const line of middle) {
      const node = line.node;
      if (!node) continue;
      // A wrapped equipment row can extend further right than the first one.
      const left = y + line.height > bottom && below > bottom + 8 ? micRow.controls : micRow.left;
      const fits = y < bottom && right - left >= line.width + 24;
      if (!fits) y = Math.max(y, below);
      const x = fits ? Math.max(left + 12 + line.width / 2, Math.min(mid, right - 12 - line.width / 2)) : mid;
      positionLine(node, x + "px", y + "px", fits ? "banner" : "below");
      y += line.height + 6;
      // The drawer and movable windows must leave the folded action reachable too.
      if (node === action) {
        foot = Math.max(foot, y);
        edge = Math.max(edge, Math.ceil(x + line.width / 2));
      }
      line.node = null;
    }
    clearMinimap(y);
    // An open panel scrolls in the space left below both the actions and the side controls.
    if (panel) positionLine(panel, "50%", Math.max(y, below) + "px", "below");
    const limit = Math.ceil(foot) + "px";
    if (document.body.style.getPropertyValue("--banner-foot") !== limit) document.body.style.setProperty("--banner-foot", limit);
    micRow.setBanner(Math.ceil(foot), Math.round(bottom + top), edge);
  };
  // Why the microphone's last try failed. Voices the browser will not play yet (`blocked`) are no failure of it.
  const micFailure = (voice) => voice.micWanted || voice.joining ? "" : voice.micError || (voice.blocked ? "" : voice.error) || "";
  // What the microphone is to the visitor: "" for nothing to show, "join" or "joining" before voice (only with `live`, a
  // live player whom voice can take), "failed" where the last try did not work, then "muted", "held" or "on" as a speaker,
  // and "reconnecting" while a dropped voice comes back.
  const micState = (voice, live) => {
    const speaker = !!voice.micWanted || !!voice.returning;
    if (speaker && voice.reconnecting) return "reconnecting";
    // Before "muted": a returning visitor whose Unmute failed is still `returning` and muted.
    if (live && micFailure(voice)) return "failed";
    if (speaker && voice.muted && (voice.publishing || voice.joining || voice.returning)) return "muted";
    // Alone (voice.js) says nothing: the microphone still meters, so the visitor sees it work with nobody about.
    if (speaker && voice.held) return "held";
    if (speaker && voice.publishing) return "on";
    return !live ? "" : voice.joining ? "joining" : "join";
  };
  const showMic = (voice, keyed, live) => {
    const state = micState(voice, live);
    // A visitor only listening chose to: the rail's button still offers voice, the note says nothing until
    // a try at it fails.
    const look = voice.enabled && state === "join" ? "" : state, muted = look === "muted";
    const shown = muted ? keyed && !MIC_COARSE ? "Mic muted \u00b7 M to unmute" : "Mic muted \u00b7 Unmute in the panel"
      : look === "held" ? "Leaving public voice \u00b7 mic held" : look === "on" ? "Mic on" : look === "reconnecting" ? "Reconnecting voice"
        : look === "join" ? "Join voice" : look === "joining" ? "Joining voice\u2026" : look === "failed" ? `Voice: ${micFailure(voice)} \u00b7 Try again` : "";
    if (shown === micShown) return;
    const note = $("mic-note"), was = micShown;
    micShown = shown;
    window.clearTimeout(micTimer);
    micTimer = 0;
    note.textContent = shown;
    note.dataset.muted = String(muted);
    note.dataset.look = look;
    note.disabled = look !== "join" && look !== "failed";
    if (shown && look !== "on") note.hidden = false;
    else if (shown && was && !note.hidden) micTimer = window.setTimeout(() => { note.hidden = true; placeMic(); }, MIC_ON_MS);
    else note.hidden = true;
    placeMic();
  };
  // The rail's microphone button: grey and joining voice before it, then muting and unmuting for as long as the visitor is
  // in voice as a speaker.
  const MIC_WORDS = { join: "Join voice", failed: "Join voice", joining: "Joining voice\u2026", muted: "Unmute microphone", on: "Mute microphone", held: "Mute microphone" };
  const showMicButton = (voice, live) => {
    const button = $("rail-mic"), state = micState(voice, live);
    const words = state === "reconnecting" ? `Reconnecting voice \u00b7 ${voice.muted ? "Unmute" : "Mute"}` : MIC_WORDS[state] || "";
    const look = state === "reconnecting" ? voice.muted ? "muted" : "live" : state === "on" || state === "held" ? "live" : state === "muted" ? "muted" : "off";
    if (!button.firstChild) button.append(BL.nativeIcons.mic());
    if (button.hidden !== !state) button.hidden = !state;
    if (button.disabled !== (state === "joining")) button.disabled = state === "joining";
    if (button.dataset.mic !== look) button.dataset.mic = look;
    if (button.title !== words) { button.title = words; button.setAttribute("aria-label", words); }
  };
  // The roster's marks are page-level too: whichever scene's roster is up, each signed-in player's row
  // (their own Ooga, else the one they drive) shows the host dot and their voice. The director hands every
  // room and voice change here; only marks that changed are touched, and rows never move for them.
  let liveRows = null, liveOnline = null, liveSignedIn = false;
  const VOICE_WORDS = { off: "Not in voice", on: "In voice", speaking: "Speaking", muted: "Muted their microphone" };
  // A voice mark's tooltip and label, shared with the live players tab: the visitor's own mark works their microphone,
  // anyone else's mutes them for this visitor (`login` empty when there is nobody to mute).
  const voiceWords = (look, self, blocked, login) => !look ? "" : self ? look === "muted" ? "Your microphone is muted: click to unmute" : "Your microphone: click to mute"
    : `${VOICE_WORDS[look]}${blocked ? ". Muted for you: click to unmute" : login ? ". Click to mute for you" : ""}`;
  const voiceRowOf = (login, body) => {
    const character = BL.net.characterOf(login);
    return character && liveRows.get(character.handle) || body && liveRows.get(BL.net.bodyName(body)) || null;
  };
  // A contributor's stats strip (roster-panel.js) reads the newest oogatron reading (oogatron-live.js, kept on
  // `liveStats`) or the baked one, each contributor's GitHub login and, where the reading has none, first contribution from the character, and their
  // Ooga's face, drawn here once a page with this page's own renderer.
  const STAT_FACE_PX = 40;
  let liveStats = null;
  const loginOf = (contributor, character = BL.characters.get(contributor.name)) => ((character && character.github) || contributor.name).toLowerCase();
  const joinedAt = (contributor, character) => character ? character.joined * 1e3 : contributor.lastCommitAt;
  const faceOf = (contributor) => {
    const canvas = document.createElement("canvas");
    renderFaceIcon(canvas, BL.models.caveman(BL.contributors.traitsFor(contributor.name)), null, STAT_FACE_PX * 2);
    return canvas;
  };
  const paintMarks = (row) => {
    const blocked = !!row.nextLogin && BL.voice.mutedLocally(row.voiceId);
    if (row.look !== row.nextLook || row.login !== row.nextLogin || row.blocked !== blocked || row.self !== row.nextSelf || row.markId !== row.voiceId) {
      row.look = row.nextLook;
      row.login = row.nextLogin;
      row.blocked = blocked;
      row.self = row.nextSelf;
      const button = row.voice;
      row.markId = row.voiceId;
      button.dataset.player = String(row.voiceId);
      button.hidden = !row.look;
      BL.nativeIcons.setVoiceLook(button, row.look);
      button.dataset.login = row.login;
      button.dataset.self = String(row.self);
      button.disabled = !row.login && !row.self;
      button.setAttribute("aria-pressed", String(blocked));
      const words = voiceWords(row.look, row.self, blocked, row.login);
      button.title = words;
      button.setAttribute("aria-label", words);
    }
    if (row.hostOn !== row.nextHost) {
      row.hostOn = row.nextHost;
      row.host.hidden = !row.hostOn;
    }
  };
  // A signed-in player is online on their own Ooga's row and on the row of the actor's Ooga.
  const markOnline = (login, body) => {
    const character = BL.net.characterOf(login), own = character && liveRows.get(character.handle), driven = body && liveRows.get(BL.net.bodyName(body));
    if (own) own.nextOnline = true;
    if (driven) driven.nextOnline = true;
  };
  const showVoices = () => {
    if (!liveRows) return;
    for (const row of liveRows.values()) {
      row.nextLook = row.nextLogin = "";
      row.nextHost = row.nextOnline = row.nextSelf = false;
      row.voiceId = 0;
    }
    const net = BL.net.state, voice = BL.voice.stats;
    const signedIn = !!net.me, accountChanged = signedIn !== liveSignedIn;
    liveSignedIn = signedIn;
    if (net.room === "live" && net.me) {
      markOnline(net.me.login, net.body);
      if (net.siteRoster?.rows) for (const rec of net.siteRoster.rows.values()) {
        if (!rec.profile) continue;
        const character = BL.characters.get(rec.profile), row = character && liveRows.get(character.handle);
        if (!row) continue;
        row.nextOnline = true;
        if (rec.audio & 2 && !BL.net.remotes.has(rec.id)) {
          row.nextLook = rec.audio & 4 ? "muted" : BL.voice.speaking(rec.id) ? "speaking" : "on";
          row.nextLogin = rec.profile;
          row.voiceId = rec.id;
        }
      }
      for (const rec of BL.net.remotes.values()) markOnline(rec.login, rec.body);
      const self = voiceRowOf(net.me.login, net.body);
      if (self) {
        if (voice.enabled || voice.returning) {
          self.nextLook = voice.muted ? "muted" : voice.speaking ? "speaking" : "on";
          self.nextSelf = true;
          self.voiceId = -1;
        }
        if (net.hostId === net.selfId) self.nextHost = true;
      }
      for (const rec of BL.net.remotes.values()) {
        const row = voiceRowOf(rec.login, rec.body);
        if (!row) continue;
        if (rec.voice) {
          row.nextLook = rec.muted ? "muted" : BL.voice.speaking(rec.id) ? "speaking" : "on";
          row.nextLogin = rec.login;
          row.voiceId = rec.id;
        }
        if (rec.id === net.hostId) row.nextHost = true;
      }
    }
    for (const row of liveRows.values()) {
      paintMarks(row);
      if (row.netOnline === row.nextOnline && !accountChanged) continue;
      row.netOnline = row.nextOnline;
      liveOnline(row);
    }
  };
  // A speaking mark fills with its voice's level on each meter read (voice.js `subscribeLevels`, which the director
  // hands this; style.css `--lv`): the visitor's own (`voiceId` -1) from their microphone, anyone else's from their voice.
  let railLevel = 0;
  const showLevels = () => {
    const button = $("rail-mic"), own = button.hidden ? 0 : Math.round(BL.voice.ownLevel() * 20) / 20;
    if (own !== railLevel) { railLevel = own; button.style.setProperty("--lv", String(own)); }
    if (!liveRows) return;
    for (const row of liveRows.values()) {
      if (!row.voiceId) continue;
      const v = Math.round((row.voiceId < 0 ? BL.voice.ownLevel() : BL.voice.level(row.voiceId)) * 20) / 20;
      if (row.lv !== v) { row.lv = v; row.voice.style.setProperty("--lv", String(v)); }
    }
  };
  // A game's Ooga list (`rows`, name to button, each button in its own <li>) held to one Ooga, a signed-in
  // visitor's own: its row stands alone, moved last so it keeps no divider. `null` brings every row back in order.
  const holdRow = (list, rows, name) => {
    for (const [key, b] of rows) {
      b.parentElement.hidden = !!name && key !== name;
      list.append(b.parentElement);
    }
    if (name) list.append(rows.get(name).parentElement);
  };
  // A game's exits say where they go: back to the arcade when one of its cabinets started it, else the island. A
  // header button names the place in its span (a phone shows only "Back"), and the new layout's menu reads it from
  // there; a card's button says it all.
  const leaveTo = (scene, home) => {
    const place = home === "arcade" ? "arcade" : "the island";
    for (const b of document.querySelectorAll(`[data-scene="${scene}"] [data-action="leave"]`)) {
      const span = b.querySelector("span");
      if (span) span.textContent = ` to ${place}`;
      else b.textContent = `Back to ${place}`;
    }
  };
  // A scoreboard of faces in `list` (HALLOWEEN: the ghost hunt's hunters; Block Frenzy's live tally). `set(rows, count)`
  // shows the first `count` of `rows` (`cave` the Ooga whose face shows, `name`, `points`, `lead` for the leader); null
  // hides the list. A row with `cells` (more counts) is a table's: its name is written beside the face, the cells
  // follow the points, and `you` marks the visitor's own. The caller passes rows only when something on it changed.
  // Each place's face is painted again only when the Ooga in it changes. `clear` takes the rows away with the visit.
  const faceScores = (list) => {
    const pool = [];
    const set = (rows, count = 0) => {
      if (rows === null) { list.hidden = true; return; }
      list.hidden = false;
      while (pool.length < count) {
        const li = document.createElement("li"), canvas = document.createElement("canvas"), points = document.createElement("b");
        li.className = "ghost-score";
        canvas.setAttribute("aria-hidden", "true");
        li.append(canvas, points);
        pool.push({ li, canvas, points, cave: null, name: null, cells: [] });
      }
      for (let i = 0; i < pool.length; i++) {
        const r = pool[i];
        if (i >= count) { if (r.li.parentNode) r.li.remove(); continue; }
        const row = rows[i];
        if (!r.li.parentNode) list.append(r.li);
        if (r.cave !== row.cave) {
          r.cave = row.cave;
          if (row.cave) renderFaceIcon(r.canvas, row.cave, null, 68);
          else r.canvas.getContext("2d").clearRect(0, 0, r.canvas.width, r.canvas.height);
        }
        r.points.textContent = String(row.points);
        r.li.title = row.name;
        r.li.toggleAttribute("data-lead", !!row.lead);
        if (!row.cells) continue;
        if (!r.name) { r.name = document.createElement("span"); r.li.insertBefore(r.name, r.points); }
        r.name.textContent = row.name;
        r.li.toggleAttribute("data-you", !!row.you);
        for (let k = 0; k < row.cells.length; k++) {
          if (!r.cells[k]) r.li.append(r.cells[k] = document.createElement("i"));
          r.cells[k].textContent = String(row.cells[k]);
        }
      }
    };
    const clear = () => { for (const r of pool) r.li.remove(); pool.length = 0; };
    return { set, clear };
  };
  BL.hud = { REFUSALS, tooltipFloor: 0, toastShown, clearToast, chat: chatLine, clearChat, create, renderIcon, renderFaceIcon, renderBodyIcon, faceScores, signLettering, showAccount, openRecipe: showRecipe, showMic, showMicButton, placeMic, showVoices, showLevels, setDonationStats, donationValueText, toast, offerReload, offerUpdate, holdRow, leaveTo, STATE_LABELS, statusFor, voiceWords };
})();
