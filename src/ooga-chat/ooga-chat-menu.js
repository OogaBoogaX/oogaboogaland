// Ooga Chat's bar over its frame, in place of the tabs it had: a way back to the chats while The Commons is up at the
// left, and at the right the visitor's own Ooga's face, as the island's rail has it, and the menu, the island's (game-menu.js) in its look and markup
// (`.game-menu-*`): Feed the Oogas, The Commons, Microphone, Sound, Open the island, Install Ooga Chat where the browser
// offers it, and the account at its foot. `create({ root, ctx, shell, install })` wires the bar index.html holds and
// builds the menu; `update(state)` follows the app's state; `dispose` takes down everything it added. The face opens the
// visitor's own Character Profile (character-profile.js, through `ctx.profile`), the island's face button's pop-up; an
// account with no Ooga to show (an X account) gets the menu. Sound is a small dialog of its own, in
// the microphone dialog's frame: one level for everyone's voices (ooga-chat-media.js `setEveryone`) and the duelists'
// automatic mute, which Online Oogas held.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const SVG = "http://www.w3.org/2000/svg";
  const ISLAND = "https://oogabooga.land";
  // Line icons on the island menu's 24-unit grid.
  const ICONS = {
    mic: ["M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z", "M6 11a6 6 0 0 0 12 0", "M12 17v3M9 20h6"],
    sound: ["M4 9.5h4L13 5v14l-5-4.5H4z", "M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"],
    island: ["M3 18h18", "M7 18c0-4 2-7 5-7s5 3 5 7", "M12 11V5", "M12 5l-4 2M12 5l4 2"],
    install: ["M12 4v11", "M7 10l5 5 5-5", "M5 19h14"]
  };
  // The panels' rows wear the island menu's pixel icons for them (native-icons.js), as game-menu.js's panel rows do.
  const PIXEL = { feed: "bananas", commons: "chat" };
  const icon = (name) => {
    if (PIXEL[name]) return BL.nativeIcons.svg(PIXEL[name]);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    for (const [key, value] of [["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) svg.setAttribute(key, value);
    for (const d of ICONS[name]) {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  };
  const make = (tag, className, ...children) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };
  const set = (el, key, value) => { if (el[key] !== value) el[key] = value; };

  const create = ({ root, ctx, shell, install }) => {
    const listeners = new AbortController(), { signal } = listeners;
    const face = root.querySelector(".oc-face"), back = root.querySelector(".oc-back"), open = root.querySelector(".oc-menu-button");
    const picture = make("canvas", "");
    picture.width = picture.height = 80;
    face.append(picture);
    const row = (name, title) => {
      const button = make("button", "", icon(name), make("span", "", title), make("small", ""));
      button.type = "button";
      button.dataset.menu = name;
      return button;
    };
    const rows = { feed: row("feed", "Feed the Oogas"), commons: row("commons", "The Commons"), mic: row("mic", "Microphone"),
      sound: row("sound", "Sound"), island: row("island", "Open the island"), install: row("install", "Install Ooga Chat") };
    const note = (name, text) => set(rows[name].querySelector("small"), "textContent", text);
    const close = make("button", "game-menu-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close menu");
    const place = make("h2", "game-menu-place", "Ooga Chat"), where = make("p", "game-menu-time");
    place.id = "oc-menu-title";
    const who = make("b", ""), whoLabel = make("small", "", "Signed in as"), account = make("button", "");
    account.type = "button";
    const menu = make("section", "game-menu oc-menu", make("div", "game-menu-head", make("div", "", place, where), close),
      make("div", "game-menu-list", ...Object.values(rows)), make("div", "game-menu-account", make("p", "", whoLabel, who), account));
    menu.id = "oc-menu";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-labelledby", place.id);
    menu.tabIndex = -1;
    menu.hidden = true;
    root.append(menu);
    // The microphone dialog (microphone-picker.js) opens from its own button: the menu keeps one, out of sight.
    const micPicker = BL.microphonePicker.create();
    let state = null, sound = null;

    const shut = (focus = true) => {
      if (menu.hidden) return;
      menu.hidden = true;
      open.setAttribute("aria-expanded", "false");
      if (focus) open.focus({ preventScroll: true });
    };
    const show = (keyboard = false) => {
      menu.hidden = false;
      open.setAttribute("aria-expanded", "true");
      // A key opens it on its first row; a press, on the menu itself, with no ring drawn.
      if (keyboard) (menu.querySelector(".game-menu-list > button:not(:disabled):not([hidden])") || close).focus({ preventScroll: true });
      else menu.focus({ preventScroll: true });
    };
    open.addEventListener("click", (event) => menu.hidden ? show(!event.detail) : shut(), { signal });
    close.addEventListener("click", () => shut(), { signal });
    menu.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); shut(); } }, { signal });
    document.addEventListener("pointerdown", (event) => {
      if (!menu.hidden && !menu.contains(event.target) && !open.contains(event.target)) shut(false);
    }, { signal });

    // The visitor's own Ooga: the one the island says they own, else a GitHub account's by its login (as a tile's is,
    // ooga-chat-views.js `profileOf`); an X account has none.
    const own = () => {
      const session = state?.mode === "live" && state.session;
      if (!session) return null;
      return ctx.profile?.mine() || (session.identity.provider === "github" ? session.identity.login : null);
    };
    // The face: that Ooga's Character Profile, else the menu.
    face.addEventListener("click", (event) => {
      const who = own();
      if (who && ctx.profile) { shut(false); ctx.profile.open(who); }
      else if (menu.hidden) show(!event.detail); else shut();
    }, { signal });
    const paintFace = () => {
      if (!state?.session) return;
      const sheet = BL.oogaChatPortraits?.canvas(own() || "");
      const g = picture.getContext("2d");
      g.clearRect(0, 0, 80, 80);
      if (sheet) g.drawImage(sheet, 0, 0, 80, 80);
    };
    const offFaces = BL.oogaChatPortraits?.onChange(paintFace) || (() => {});

    const chats = () => { shell.select("chat"); update(state); };
    back.addEventListener("click", () => { chats(); back.blur(); }, { signal });

    const soundDialog = () => {
      if (sound) return;
      const { media } = ctx;
      const dialog = make("dialog", "microphone-dialog oc-sound");
      dialog.setAttribute("aria-labelledby", "oc-sound-title");
      const heading = make("h2", "voice-handoff-title", "Sound");
      heading.id = "oc-sound-title";
      const level = make("input", "");
      level.type = "range";
      level.min = "0";
      level.max = String(media.VOLUME_MAX);
      level.step = "0.05";
      level.value = String(media.everyone ? media.everyone() : 1);
      level.id = "oc-sound-level";
      const readout = make("output", "oc-sound-value");
      readout.htmlFor = level.id;
      const paint = () => {
        readout.textContent = `${Math.round(Number(level.value) * 100)}%`;
        level.style.setProperty("--fill", `${Number(level.value) / media.VOLUME_MAX * 100}%`);
      };
      paint();
      level.addEventListener("input", () => { media.setEveryone?.(level.value); paint(); });
      const label = make("label", "oc-sound-row", make("span", "", "Everyone's voices"), readout);
      label.htmlFor = level.id;
      const duels = make("input", "");
      duels.type = "checkbox";
      duels.checked = !!media.state.muteDuels;
      duels.addEventListener("change", () => media.setMuteDuels(duels.checked));
      const help = make("p", "", "Each voice's own volume and mute stay as you set them. Duelists stay muted until their duel ends; your own duel pair is exempt.");
      const done = make("button", "foot-button foot-primary", "Done");
      done.type = "button";
      done.addEventListener("click", () => dialog.close());
      dialog.append(heading, make("div", "voice-handoff-body", label, level, make("label", "oc-sound-check", duels, " Automatically mute duelists"), help),
        make("div", "voice-handoff-actions", done));
      dialog.addEventListener("close", () => { dialog.remove(); sound = null; }, { once: true });
      document.body.append(dialog);
      sound = dialog;
      dialog.showModal();
    };

    const act = {
      feed: () => {
        const loading = BL.oogaChatChunks.load("bananas");
        if (loading) loading.then(() => ctx.feed(), () => {});
        else ctx.feed();
      },
      commons: () => { shell.select("commons"); update(state); },
      mic: () => micPicker.button.click(),
      sound: soundDialog,
      island: () => window.open(ctx.island() || ISLAND, "_blank", "noopener,noreferrer"),
      install: () => { if (state?.device.install === "prompt") install(); }
    };
    // The menu gives the focus back to its button first, so a dialog a row opens hands it back there as it closes.
    for (const [name, button] of Object.entries(rows)) button.addEventListener("click", () => { shut(); act[name](); }, { signal });
    account.addEventListener("click", () => {
      shut(false);
      if (state?.mode === "live" && state.session) {
        const { actions } = ctx;
        if (actions.signOutFrom) actions.signOutFrom(open, actions.signOut); else actions.signOut();
      } else chats();
    }, { signal });

    const update = (next) => {
      state = next;
      if (!state) return;
      const live = state.mode === "live", session = live && state.session, feed = live ? state.boot?.features.feed : "off";
      const contributor = live && BL.oogaChatAuth.gates(state, Date.now()).contributor;
      const onChats = shell.selected !== "commons";
      set(back, "hidden", onChats);
      set(face, "hidden", !session);
      if (session) {
        const name = session.identity.display;
        const who = own();
        if (face.dataset.who !== `${name}:${who}`) {
          face.dataset.who = `${name}:${who}`;
          face.setAttribute("aria-label", who ? `${name}'s profile` : `${name}'s Ooga`);
          face.title = who ? `${name} · Profile` : name;
          paintFace();
        }
      }
      set(where, "textContent", state.room ? state.room.title || "" : "");
      micPicker.update(ctx.media, !!session);
      const mic = ctx.media.microphone?.();
      const feedOpen = feed === "live" || feed === "demo" && ctx.demo;
      set(rows.feed, "disabled", !feedOpen);
      note("feed", feedOpen ? "Send bananas to the island's Oogas" : "Not open right now");
      set(rows.commons, "disabled", !contributor || !onChats);
      note("commons", !contributor ? "For contributors signed in with GitHub" : onChats ? "The island's text chat" : "Open now");
      set(rows.mic, "disabled", !mic?.active || !mic.available);
      note("mic", mic?.active ? `Using ${mic.label}` : "Join voice to choose one");
      set(rows.sound, "disabled", !session);
      note("sound", session ? "Everyone's voices and duels" : "Sign in to set");
      note("island", "Ooga Booga Land, in a new tab");
      const way = state.device?.install;
      set(rows.install, "hidden", !way);
      note("install", way === "ios" ? "Tap Share, then Add to Home Screen" : "Keep it on your home screen");
      set(whoLabel, "textContent", session ? "Signed in as" : "Not signed in");
      set(who, "textContent", session ? session.identity.display : "");
      set(account, "textContent", session ? state.busy === "signout" ? "Signing out…" : "Sign out" : "Sign in");
      set(account, "disabled", !live || !!state.busy);
      account.dataset.primary = String(!session);
      account.closest(".game-menu-account").dataset.signed = String(!!session);
    };
    const dispose = () => {
      listeners.abort();
      offFaces();
      micPicker.dispose();
      sound?.close();
      menu.remove();
      picture.remove();
    };
    return { update, dispose, close: shut };
  };
  BL.oogaChatMenu = { create };
})();
