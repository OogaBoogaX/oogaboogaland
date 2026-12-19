// The layout every page runs (docs/hud-layout.md): the banner's title, zone line, clock, block height, controls and sound
// buttons give way to a rail of icons at the top right. In order: Sign in while signed out, the Ember Den's chips, the
// live player's microphone (hud.js `showMicButton`), the bell (notification-bell.js) and the menu. The driven Ooga's
// face (hud.js: it opens its Character Profile) stands first in the equipment row at the top left. The menu says where
// the visitor is and when, and holds Map, the panels, Controls, Sound, Leave and, at its foot, the account, each pressing
// the control it stands for, so every scene's own wiring is unchanged. Leave goes back to the parent of the
// zone the visitor is in (zone-map.js `parentOf`): where the scene says (`wayOut`), else by the place's Leave button.
// `create()` once a page from the director; it does nothing on a page that asked for the classic banner.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // The layout this page runs: the new one, or the classic banner for a page opened with `ui=classic` (the suite's,
  // whose checks measure that banner). Nothing is remembered: the key the opt-in kept while the layout was new is let go.
  const choose = (params) => {
    try { localStorage.removeItem("ooga-ui"); } catch { /* Storage may be unavailable. */ }
    return params.get("ui") === "classic" ? "classic" : "next";
  };

  const create = () => {
    const off = { close() {}, dispose() {}, open() {}, active: false };
    if (document.body.dataset.ui !== "next") return off;
    const $ = (id) => document.getElementById(id);
    const rail = $("rail"), button = $("rail-menu");
    const panel = $("game-menu"), place = $("game-menu-place"), time = $("game-menu-time");
    const account = $("game-menu-account"), accountLabel = $("game-menu-account-label");
    const accountName = $("game-menu-account-name"), accountButton = $("game-menu-account-button");
    const leaveItem = $("game-menu-leave"), mapItem = $("game-menu-map"), hereList = $("game-menu-here");
    const destination = $("destination-hud"), sheetNode = $("sheet");
    const signIn = $("account-top"), bell = $("notification-bell");
    // The bell and Sign in join the rail, left of the menu, for as long as the page lives, and the Ember Den's
    // chip count left of the bell (shown only there, scene-poker.js), the microphone between them.
    rail.prepend(signIn, $("chips-hud"), $("rail-mic"), bell);
    rail.hidden = false;
    const listeners = [];
    const on = (node, type, fn, options) => { node.addEventListener(type, fn, options); listeners.push(() => node.removeEventListener(type, fn, options)); };

    // The drawer has no tabs under this layout. The menu lists the panels (#game-menu-panels) after Map, the place's own
    // panel (the Ember Den's) with the place's items above: each row opens its panel as its tab did, clearing its count,
    // in a window of its own while another panel is up (sheet.js), or brings its window to the front, and the menu goes.
    // Each panel stays up until the × on its carved title closes it. Signed out, the panels that need a sign-in are listed
    // too, greyed out (`LOCKED`); the panels that are up are marked.
    const panelList = $("game-menu-panels");
    const ABOUT = { bananas: "Donations and the top donors", roster: "Everyone who builds the island", players: "Who is online, and where",
      chat: "Message everyone on the island", poker: "The tables and your seat", cloud: "Ooga Chat's speakers and listeners" };
    const LOCKED = ["players", "chat", "cloud"], PLACE = ["poker"];
    const rows = new Map(), closers = [];
    const tabOf = (name) => sheetNode.querySelector(`.sheet-panels [data-tab="${name}"]`);
    // A panel wherever it stands: in the drawer, or in a window of its own beside it.
    const panelOf = (name) => document.querySelector(`.sheet .panel[data-panel="${name}"]`);
    const badge = (node, count) => {
      const text = count > 99 ? "99+" : String(count);
      if (node.hidden !== !count) node.hidden = !count;
      if (node.textContent !== text) node.textContent = text;
    };
    // A row a panel, as the menu's other items are, made as the menu first reaches it: the tab's pixel icon, the panel's
    // name, what it holds and its unread count. Named by `data-panel-name`, never `data-tab`, which sheet.js would take for
    // a press on a tab.
    const rowFor = (name) => {
      let row = rows.get(name);
      if (row) return row;
      const node = document.createElement("button"), icon = document.createElement("i"), title = document.createElement("span");
      const about = document.createElement("small"), count = document.createElement("b");
      node.type = "button"; node.className = "game-menu-panel"; node.dataset.menu = "panel"; node.dataset.panelName = name;
      icon.className = "game-menu-panel-icon"; icon.setAttribute("aria-hidden", "true");
      const art = tabOf(name)?.querySelector(".sheet-tab-face svg");
      if (art) icon.append(art.cloneNode(true));
      title.textContent = panelOf(name)?.querySelector(".panel-title h2 [data-sign]")?.getAttribute("aria-label") || tabOf(name)?.dataset.label || tabOf(name)?.getAttribute("aria-label") || name;
      about.textContent = ABOUT[name] || "";
      count.className = "tab-count"; count.hidden = true;
      node.append(icon, title, about, count);
      rows.set(name, row = { node, count });
      return row;
    };
    // The × on every panel's title, once.
    const addButtons = () => {
      for (const head of document.querySelectorAll(".sheet .sheet-content > .panel > .panel-title")) {
        if (head.querySelector(":scope > .people-close")) continue;
        const shut = document.createElement("button");
        shut.type = "button"; shut.className = "people-close"; shut.setAttribute("aria-label", "Close"); shut.title = "Close";
        shut.textContent = "\u00d7";
        head.append(shut);
        closers.push(shut);
      }
    };
    const showCounts = () => {
      if (panel.hidden) return;
      for (const name of BL.sheet.names()) badge(rowFor(name).count, BL.sheet.unread(name));
    };
    // The rows, as the menu opens and while it is up, under Map, Controls and Sound: the place's own (the Ember Den's) first.
    const listPanels = () => {
      const open = BL.sheet.names(), signedIn = !!BL.net?.state.me;
      const names = signedIn ? open : BL.sheet.names(true).filter((name) => open.includes(name) || LOCKED.includes(name));
      const place = [], island = [];
      for (const name of names) {
        const { node } = rowFor(name), shut = !open.includes(name);
        node.disabled = shut;
        if (shut) node.title = "Sign in to open"; else node.removeAttribute("title");
        const up = String(!!panelOf(name) && BL.sheet.visible(panelOf(name)));
        if (node.dataset.open !== up) node.dataset.open = up;
        (PLACE.includes(name) ? place : island).push(node);
      }
      panelList.replaceChildren(...place, ...island);
      panelList.hidden = !place.length && !island.length;
      showCounts();
    };
    const pick = (name) => {
      BL.sheet.selectTab(name, true);
      addButtons();
      panelOf(name)?.querySelector(".people-close")?.focus({ preventScroll: true });
    };
    // The × closes its own panel's window, wherever it stands beside the drawer.
    on(sheetNode.parentElement, "click", (e) => {
      const shut = e.target.closest(".sheet .people-close");
      if (!shut) return;
      const name = shut.closest(".panel")?.dataset.panel;
      if (name) BL.sheet.closePanel(name);
      button.focus({ preventScroll: true });
    });
    const offNotices = BL.sheet.subscribeNotices(showCounts);
    on(document, "sheetchange", () => { addButtons(); if (!panel.hidden) listPanels(); });
    addButtons();

    // The menu's facts, read from the banner's own text as the menu opens.
    const visibleText = (selector) => {
      for (const node of document.querySelectorAll(selector)) if (!node.hidden && node.textContent.trim()) return node.textContent.trim();
      return "";
    };
    // The menu's title in the island's carved letters, as the panels' titles are, its words its label: ₿ and an accented
    // letter carved as the plain letter and a · as a dash. A name with any other letter the signs lack stays plain text.
    const carve = (node, name) => {
      if (node.getAttribute("aria-label") === name) return;
      const words = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u20bf/g, "B").replace(/\u00b7/g, "-");
      if ([...words].every((ch) => ch === " " || BL.signGlyphs.SIGN_GLYPHS[ch])) BL.signGlyphs.letter(node, words);
      else { node.removeAttribute("role"); node.textContent = name; }
      node.setAttribute("aria-label", name);
    };
    // The way out of where the visitor stands, back to its parent zone: the place's Leave button, named by its words or,
    // for a place's name alone ("Arcade", "Factory"), back to it, unless the scene says otherwise (`wayOut(banner)`,
    // `{ label, take }` or null: ₿IFRÖST, DSB Land, the Ember Den and Ooga Arcade, left only on foot).
    let way = null;
    const wayOut = (scene) => {
      const leave = scene && document.querySelector(`.topbar [data-scene="${scene}"] [data-action="leave"], .topbar [data-scene="${scene}"][data-action="leave"]`);
      const words = leave ? leave.textContent.trim() : "";
      const banner = leave ? { label: /^(leave|back|exit)\b/i.test(words) ? words : `Back to the ${words}`, take: () => leave.click() } : null;
      const own = BL.scenes[scene];
      return own && own.wayOut ? own.wayOut(banner) : banner;
    };
    // The place's own items over the menu's (the scene's `menuItems()`, a list of `{ label, pressed, pair, take }`, or
    // nothing): what a screen over the banner would otherwise show beside the rail, such as the Ember Den's 2D table's
    // buttons (scene-poker.js), each pressing its own button as the menu's other items do. Items in a row with the same
    // `pair` stand side by side in one row, as a switch between them (the 3D and 2D views).
    let here = [];
    const listHere = (scene, name) => {
      const own = BL.scenes[scene];
      here = (own && own.menuItems && own.menuItems()) || [];
      hereList.hidden = !here.length;
      hereList.setAttribute("aria-label", name);
      hereList.replaceChildren();
      let pairRow = null;
      here.forEach((item, i) => {
        const row = document.createElement("button");
        row.type = "button"; row.dataset.menu = "here"; row.dataset.index = String(i);
        row.textContent = item.label;
        if (item.pressed) row.setAttribute("aria-pressed", "true");
        if (!item.pair) { pairRow = null; hereList.append(row); return; }
        if (!pairRow || pairRow.dataset.pair !== item.pair) {
          pairRow = document.createElement("div");
          pairRow.className = "game-menu-pair"; pairRow.dataset.pair = item.pair; pairRow.setAttribute("role", "group");
          hereList.append(pairRow);
        }
        pairRow.append(row);
      });
    };
    const render = () => {
      const scene = document.body.dataset.activeScene || "";
      // A game with no line under the banner's title (Ooga Drop, Orbit, Mine, Block Frenzy) goes by its title card's name.
      const card = scene ? document.querySelector(`[data-intro="${scene}"][aria-label], #${CSS.escape(scene)}-intro[aria-label]`) : null;
      const name = visibleText(`.brand > p[data-scene="${scene}"]`) || card?.getAttribute("aria-label") || "Ooga Booga Land";
      carve(place, name);
      listHere(scene, name);
      // The clock is drawn in sign letters; its words are on its picture's label ("Local time 9:21 AM EST").
      const clock = ($("world-clock").querySelector("svg")?.getAttribute("aria-label") || "").replace(/^.*time /, "");
      const block = $("world-block-height").textContent.trim();
      time.textContent = [clock, /\d/.test(block) ? `Block ${block}` : ""].filter(Boolean).join(" · ");
      listPanels();
      mapItem.hidden = destination.hidden;
      way = wayOut(scene);
      leaveItem.hidden = !way;
      if (way) leaveItem.textContent = way.label;
      // The account is always at the menu's foot; where the page has no accounts its Sign in is greyed out.
      const net = BL.net && BL.net.state, me = net && net.me, accounts = !!(net && net.backend);
      account.hidden = false;
      accountLabel.textContent = me ? "Signed in as" : "Not signed in";
      accountName.textContent = me ? me.display : accounts ? "Sign in to play your own Ooga" : "Sign-in isn't available";
      accountButton.textContent = me ? "Sign out" : "Sign in with GitHub";
      accountButton.dataset.primary = String(!me && accounts);
      accountButton.disabled = !me && !accounts;
    };
    const offNet = BL.net ? BL.net.subscribe(() => { if (!panel.hidden) render(); }) : null;

    // Under the menu button, its right edge on the button's, inside the window.
    const fit = () => {
      const r = button.getBoundingClientRect(), width = Math.min(320, window.innerWidth - 16);
      panel.style.setProperty("--game-menu-top", `${Math.round(r.bottom + 8)}px`);
      panel.style.setProperty("--game-menu-right", `${Math.round(Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - width - 8)))}px`);
    };
    const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
    const focusables = () => [...panel.querySelectorAll(FOCUSABLE)].filter((el) => !el.hidden && el.getClientRects().length > 0);
    const onOutside = (e) => { if (!panel.contains(e.target) && !button.contains(e.target)) close(); };
    // Escape closes the menu alone; Tab stays inside the open menu dialog.
    const onKey = (e) => {
      if (panel.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (!list.length) { e.preventDefault(); panel.focus({ preventScroll: true }); return; }
      const first = list[0], last = list[list.length - 1], active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) { e.preventDefault(); last.focus({ preventScroll: true }); }
      else if (!e.shiftKey && (active === last || !panel.contains(active))) { e.preventDefault(); first.focus({ preventScroll: true }); }
    };
    const open = () => {
      if (!panel.hidden) return;
      render(); fit();
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      window.addEventListener("resize", fit);
      window.addEventListener("keydown", onKey, true);
      document.addEventListener("pointerdown", onOutside, true);
      panel.focus({ preventScroll: true });
    };
    const close = (restore = true) => {
      if (panel.hidden) return;
      const returnFocus = restore && panel.contains(document.activeElement);
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onOutside, true);
      if (returnFocus) button.focus({ preventScroll: true });
    };
    // Each item presses what it stands for, once the menu is out of the way.
    const press = (id) => { const node = $(id); if (node) node.click(); };
    const items = {
      map: () => press("destination-hud"),
      controls: () => press("controls-help-button"),
      sound: () => press("environment-sound"),
      leave: () => { if (way) way.take(); },
      here: (row) => here[Number(row.dataset.index)]?.take(),
      panel: (row) => pick(row.dataset.panelName),
    };
    on(button, "click", () => { button.blur(); if (panel.hidden) open(); else close(); });
    on($("game-menu-close"), "click", () => close());
    on(accountButton, "click", () => { close(false); press("account-top"); });
    on(panel, "click", (e) => {
      const item = e.target.closest("[data-menu]");
      if (!item || !items[item.dataset.menu]) return;
      close(false);
      items[item.dataset.menu](item);
    });
    return {
      active: true,
      open,
      close,
      dispose() {
        close();
        if (offNet) offNet();
        offNotices();
        for (const shut of closers) shut.remove();
        closers.length = 0;
        for (const off of listeners) off();
        listeners.length = 0;
      },
    };
  };

  BL.gameMenu = { create, choose };
})();
