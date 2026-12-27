// Ooga Chat's room chat and The Commons, in the `panels` chunk (ooga-chat-chunks.js) with the island's conversation log, which a
// staged build loads when the page is idle or The Commons opens. It registers `commons` on BL.oogaChatViews,
// whose `deferred` stands in for it until then, and builds with the views' kit.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { gates } = BL.oogaChatAuth;
  const { make, button, set, attr, explain, joining, PROVIDERS, micLook } = BL.oogaChatViews.kit;
  // Public voice and sign-in. A hosted room brings its own live controls into this panel.
  const accountRow = ({ actions, media, commons: { model } }) => {
    const listeners = new AbortController(), { signal } = listeners;
    const login = button("oc-provider oc-account-signin", PROVIDERS.github[0]);
    login.dataset.provider = "github";
    login.title = "Sign in with GitHub to see who is on the island and talk in The Commons.";
    login.addEventListener("click", () => actions.signIn("github"), { signal });
    const name = make("span", "account-name");
    const mute = button("foot-button account-mute", "Unmute"), voice = button("foot-button account-voice", "Join voice"), out = button("link", "Sign out");
    const voiceWhy = explain(voice);
    mute.setAttribute("aria-pressed", "false");
    mute.addEventListener("click", (event) => {
      if (event.detail) mute.blur();
      actions.mute();
    }, { signal });
    voice.addEventListener("click", (event) => {
      if (event.detail) voice.blur();
      if (last?.voice.role === "speaker") actions.leaveVoice();
      else actions.joinVoice();
    }, { signal });
    out.addEventListener("click", () => actions.signOutFrom ? actions.signOutFrom(out, actions.signOut) : actions.signOut(), { signal });
    const micPicker = BL.microphonePicker.create();
    const node = make("div", "account", login, make("span", "account-actions", mute, micPicker.button, voice), make("span", "account-who", name, out), voiceWhy);
    let last = null;
    const update = (state) => {
      last = state;
      const live = state.mode === "live", who = live && state.session, signing = state.busy === "signout";
      micPicker.update(media, !!who);
      set(login, "hidden", !!who || signing || !live || !state.boot?.features.github);
      set(login, "disabled", !!state.busy || !state.device.online || state.auth === "checking");
      set(login, "textContent", state.busy === "github" ? PROVIDERS.github[1] : PROVIDERS.github[0]);
      attr(login, "aria-busy", String(state.busy === "github"));
      set(node, "hidden", !live || !who && !signing && login.hidden);
      const inChat = !!who && !!state.boot?.features.chats && !!state.room;
      if (node.dataset.chat !== String(inChat)) node.dataset.chat = String(inChat);
      set(name, "hidden", !who);
      set(out, "hidden", !who && !signing);
      set(out, "textContent", signing ? "Signing out…" : "Sign out");
      set(out, "disabled", !!state.busy);
      // The name carries no count of who is online (The Commons' chip says it), only the dot.
      const here = !!who && !inChat && state.commons.status === "live" && !!model.state.you;
      if (node.dataset.live !== String(here)) node.dataset.live = String(here);
      if (!who) {
        set(mute, "hidden", true);
        set(voice, "hidden", true);
        return;
      }
      set(name, "textContent", who.identity.display);
      if (state.boot?.features.chats) {
        set(mute, "hidden", true);
        set(voice, "hidden", true);
        set(voiceWhy, "textContent", "");
        return;
      }
      const speaker = state.voice.role === "speaker", join = joining(state, gates(state, Date.now()), media);
      set(mute, "hidden", false);
      set(mute, "disabled", !speaker || !!state.busy || state.voice.busy);
      BL.nativeIcons.label(mute, speaker && !state.voice.muted ? "Mute" : "Unmute");
      attr(mute, "aria-pressed", String(speaker && state.voice.muted));
      micLook(mute, !mute.disabled && speaker, state.voice.muted);
      set(voice, "hidden", false);
      set(voice, "textContent", speaker ? "Leave voice" : join.words || "Join voice");
      set(voice, "disabled", speaker ? !!state.busy : join.disabled);
      const why = speaker ? "" : join.why;
      set(voiceWhy, "textContent", why);
      set(voice, "title", why);
    };
    const off = model.subscribe((kind) => { if (last && (kind === "players" || kind === "welcome")) update(last); });
    const dispose = () => {
      micPicker.dispose();
      listeners.abort();
      off();
    };
    return { node, update, dispose };
  };
  // The Commons (#656, #670) draws what the Room tells a community member (`ctx.commons`: ooga-chat-commons.js's
  // `model` and `send`), and `state.commons.status` is the socket's (ooga-chat-http.js `commons`). What the status says
  // while no line can go, and the chip's word for it.
  const COMMONS_WORDS = {
    off: "The Commons is for Team Ooga Booga contributors signed in with GitHub.",
    closed: "The Commons isn't open from Ooga Chat yet.",
    connecting: "Joining the island…",
    reconnecting: "Reconnecting to the island…",
    full: "Too many Commons connections right now. Trying again shortly.",
    refused: "The Commons is for Team Ooga Booga contributors.",
    "signed-out": "Checking your sign-in…",
    "read-only": "Reading only: sending lines from Ooga Chat isn't open yet."
  };

  // The public conversation's audience, or null with hosted chats on: then `state.audience` is the chat the visitor is
  // in, whose people are no land's (a voice-only chat's too), so they are neither listed as Main Island nor counted.
  const publicOf = (state) => state.boot?.features.chats ? null : state.audience;
  // Main Island's listeners here, but the member and anyone also on the island, who are counted and listed once.
  const appListeners = (model, audience) => {
    if (!audience || audience.zone !== "main") return [];
    const you = model.state.you ? `gh:${model.state.you.id}` : "";
    return audience.list.filter((a) => a.role === "listener" && a.id !== you
      && !(a.id.startsWith("gh:") && model.state.players.has(Number(a.id.slice(3)))));
  };
  // Everyone online for a member: the island's players, everyone in hosted chats through Ooga Chat and not on the island
  // (the Room's one number, as the island counts them; the member among them while any of their pages is in a chat,
  // `chatMine`), the member, who is online here in Ooga Chat even while in no chat and their Ooga not on the island (the
  // Room lists only the island's players, worker/src/room-commons.js), and the public conversation's Main Island
  // listeners where it still runs.
  // Choosing a room can leave the member waiting for a place. Only the Room knows when it has counted them.
  const onlineCount = (model, audience) => model.state.players.size + model.state.chatOnline
    + (model.state.you && !model.state.players.has(model.state.you.id) && !model.state.chatMine ? 1 : 0) + appListeners(model, audience).length;
  // Read-only presence from The Commons. Match the island's groups and order without giving app accounts a position.
  const paintOnline = (list, model, audience) => {
    const { players, you, chatPeople, chatOnline, chatMine } = model.state, Z = BL.zoneMap;
    const island = [], app = new Map(), me = "gh:" + you.id;
    for (const p of players.values()) {
      island.push({ id: p.id, group: Z.groupOf(p.zone), name: p.display, self: p.id === you.id });
    }
    for (const p of chatPeople) {
      if (p.id.startsWith("gh:") && players.has(Number(p.id.slice(3)))) continue;
      app.set(p.id, { name: p.display, self: p.id === me, role: p.speaking ? "Speaker" : "Listener" });
    }
    let extra = chatOnline - app.size;
    if (!players.has(you.id) && !app.has(me)) {
      app.set(me, { name: you.display, self: true });
      if (chatMine) extra--;
    }
    for (const p of appListeners(model, audience)) app.set(p.id, { name: p.display, role: "Listener" });

    const fragment = document.createDocumentFragment();
    const group = (title) => {
      const ul = make("ul", "players-rows");
      ul.setAttribute("aria-label", title);
      fragment.append(make("section", "players-group", make("h4", "section-head", title), ul));
      return ul;
    };
    const add = (ul, row) => {
      const dot = make("span", "roster-presence");
      dot.dataset.online = row.role === "Listener" ? "listener" : row.role ? "cloud" : "true";
      const name = make("span", "roster-label", row.name);
      name.title = row.name;
      const role = [row.self ? "You" : "", row.role].filter(Boolean).join(" · ");
      ul.append(make("li", row.role === "Listener" ? "players-listener" : "", dot, name, make("span", "players-role", role)));
    };
    let key, ul;
    for (const row of Z.arrange(island, Z.ROOT)) {
      if (key !== row.group) { key = row.group; ul = group(Z.heading(key)); }
      add(ul, row);
    }
    if (app.size || extra > 0) {
      ul = group("Ooga Chat");
      for (const row of Z.arrange([...app.values()])) add(ul, row);
      if (extra > 0) fragment.append(make("p", "players-more", "+" + extra + " more in Ooga Chat"));
    }
    list.replaceChildren(fragment);
  };
  // Shown again when the menu opens it, as a view hidden by the shell is not told.
  const onShown = (node, fn) => {
    let watching = null;
    const attach = () => {
      if (watching || !node.parentElement) return;
      watching = new MutationObserver(fn);
      watching.observe(node.parentElement, { attributes: true, attributeFilter: ["hidden"] });
      watching.observe(node.closest(".oc"), { attributes: true, attributeFilter: ["class"] });
      fn();
    };
    return { attach, dispose: () => watching?.disconnect() };
  };
  const paintFace = (face) => {
    const source = BL.oogaChatPortraits.canvas(face.dataset.handle, false);
    if (!source) return face.replaceChildren(BL.nativeIcons.svg("roster"));
    // The sheet caches one canvas per Ooga. Each message needs its own copy.
    const copy = make("canvas", "");
    copy.width = source.width;
    copy.height = source.height;
    copy.getContext("2d").drawImage(source, 0, 0);
    face.replaceChildren(copy);
  };
  const stream = (ctx, label, prompt, options, menus) => BL.commonsLog.stream(ctx, label, prompt, {
    keep: BL.oogaChatCommons.KEEP, emojiReady: (fn) => BL.oogaChatChunks.ready("emoji", fn), paintFace, ...options
  }, menus);
  const commons = (ctx) => {
    const { model } = ctx.commons;
    const chip = button("panel-chip online-count", "Offline");
    const back = button("oc-online-back", "Back to messages");
    const list = make("div", "oc-online-list");
    list.tabIndex = 0;
    list.setAttribute("role", "region");
    list.setAttribute("aria-label", "Online players by location");
    const online = make("section", "oc-online", make("div", "oc-online-head", make("h3", "", "Online Oogas"), back), list);
    online.id = "oc-online";
    online.hidden = chip.disabled = true;
    chip.title = "Show Online Oogas";
    chip.setAttribute("aria-controls", online.id);
    chip.setAttribute("aria-expanded", "false");
    const header = make("header", "panel-title", make("h2", "oc-room-title", "The Commons"), chip);
    const scope = make("p", "oc-scope", "Global text chat");
    const returnFocus = () => document.querySelector(".oc-docked .oc-shortcut, .oc-back:not([hidden])")?.focus({ preventScroll: true });
    const local = button("", "Room chat"), island = button("", "The Commons");
    local.prepend(BL.oogaChatMenu.icon("wave"));
    island.prepend(BL.oogaChatMenu.icon("globe"));
    const switcher = make("div", "oc-destinations", local, island);
    switcher.setAttribute("role", "group");
    switcher.setAttribute("aria-label", "Message destination");
    const title = make("h2", "oc-room-title"), here = make("span", "oc-room-count");
    const roomHead = make("header", "panel-title oc-room-head", title, here);
    const roomScope = make("p", "oc-scope", "Only people in this room can see messages.");
    let room = null, inRoom = null, last = null, request = 0, retry = "", shown = "", connection = "";
    const account = accountRow(ctx);
    const town = stream(ctx, "The Commons", "Say something to everyone on the island", {
      send: (text, clientId) => !inRoom && ctx.commons.send({ t: "chat", text, clientId }),
      unicode: () => model.state.unicode, escape: returnFocus
    });
    // Only Room chat offers participant menus. Use live roles, never the role saved on a message.
    const menus = new Map();
    let rank = null, throwing = false;
    const chat = stream(ctx, "Room chat", "Message this room", {
      send: (text, clientId) => {
        if (!inRoom || !room?.textReady) return false;
        retry = clientId;
        request = ctx.chats.request("roomText", { chatId: room.id, text, clientId });
        return !!request;
      },
      unicode: () => true, escape: returnFocus
    }, menus);
    const offFaces = BL.oogaChatPortraits.onChange(key => { town.refreshFaces(key); chat.refreshFaces(key); });
    const node = make("section", "panel oc-panel oc-commons", switcher, account.node);
    node.dataset.panel = "chat";
    const placeControls = (visible) => {
      const compact = room && visible && !node.closest(".oc-docked");
      ctx.actions.messageControls?.(compact ? switcher : null, account.node);
    };
    // The log and composer stay mounted, including an unsent draft, while the roster is open.
    const setOnline = (open) => {
      online.hidden = !open;
      chip.setAttribute("aria-expanded", String(open));
      chip.title = open ? "Back to messages" : "Show Online Oogas";
      town.show(!open && !inRoom && !node.closest("[hidden]"));
      if (open) paintOnline(list, model, publicOf(last));
      else list.replaceChildren();
    };
    const closeOnline = () => {
      setOnline(false);
      chip.focus({ preventScroll: true });
    };
    chip.addEventListener("click", () => setOnline(online.hidden));
    back.addEventListener("click", closeOnline);
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || online.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      closeOnline();
    });
    const show = () => {
      const visible = !node.closest("[hidden]");
      if (!visible && !online.hidden) setOnline(false);
      placeControls(visible);
      town.show(visible && !inRoom && online.hidden);
      chat.show(visible && inRoom);
    };
    const watch = onShown(node, show);
    const select = (next) => {
      if (next === inRoom) return;
      inRoom = next;
      if (!online.hidden) setOnline(false);
      attr(local, "aria-pressed", String(inRoom));
      attr(island, "aria-pressed", String(!inRoom));
      const parts = inRoom ? [roomHead, roomScope, ...chat.nodes] : [header, online, scope, ...town.nodes];
      while (switcher.nextSibling !== account.node) switcher.nextSibling.remove();
      account.node.before(...parts);
      show();
    };
    local.addEventListener("click", () => select(true));
    island.addEventListener("click", () => select(false));
    const stopChat = ctx.chats.hear((msg) => {
      if (msg.type === "roomText") chat.heard([msg.line], false);
      if (request && msg.type === "result" && msg.requestId === request) {
        request = 0;
        chat.heard([], false, { clientId: retry, accepted: msg.ok === true, conflict: msg.error?.code === "conflict" });
      }
    });
    town.heard(model.state.lines, true);
    const off = model.subscribe((kind, a, b) => {
      if (kind === "lines") town.heard(a, b);
      else if (kind === "receipt") town.heard([], false, a);
      else if (kind === "welcome" && !model.state.you) town.clear();
      if ((kind === "welcome" || kind === "players" || kind === "renamed") && last) update(last, true);
    });
    const update = (state, changed = false) => {
      const audience = publicOf(state), redraw = changed || !last || publicOf(last) !== audience;
      const current = state.mode === "live" && state.session && state.room?.principal === state.session.identity.principal ? state.room : null;
      const entered = !last || room !== current;
      const roomLive = current && state.audience.status === "live" && ctx.actions.roomMenu;
      const nextRank = roomLive ? current.you?.rank || "" : null, enabled = !!(roomLive && current.chat?.throws?.enabled);
      if (entered || nextRank !== rank || enabled !== throwing || (roomLive && last.audience !== state.audience)) {
        const hadTargets = menus.size;
        rank = nextRank;
        throwing = enabled;
        if (roomLive) BL.chatHosts.authorMenus(menus, rank, throwing, state.session.identity.participant, state.audience.list);
        else menus.clear();
        if (!entered && (hadTargets || menus.size)) chat.refreshAuthors();
      }
      last = state;
      const member = state.mode === "live" && gates(state, Date.now()).contributor;
      set(island, "disabled", !member);
      set(island, "title", member ? "" : COMMONS_WORDS.off);
      if (entered) {
        room = current;
        request = 0;
        retry = connection = "";
        chat.clear();
        switcher.hidden = !room;
        select(!!room);
      } else if (room && !member && !inRoom) select(true);
      if (room) {
        const ready = state.audience.status === "live";
        const live = ready && room.textReady;
        set(title, "textContent", room.title);
        set(title, "title", room.title);
        set(here, "textContent", ready ? state.audience.list.length + " here" : "Connecting…");
        const next = live ? "live" : ready ? "unavailable" : "waiting";
        if (connection !== next) {
          connection = next;
          if (!live) request = 0;
          chat.setLive({ live, me: state.session.identity.participant, words: live ? "" : ready ? "Room chat is unavailable on this server." : "Joining room chat…" });
          chat.input.placeholder = "Message this room";
        }
        if (entered) chat.heard(room.lines, true);
      }
      watch.attach();
      placeControls(!node.closest("[hidden]"));
      account.update(state);
      const socket = state.commons.status, live = socket === "live" && !!model.state.you;
      const words = live && !model.state.send ? COMMONS_WORDS["read-only"] : COMMONS_WORDS[socket] || "";
      set(chip, "disabled", !live || !member);
      if (!online.hidden) {
        if (chip.disabled) setOnline(false);
        else if (redraw) paintOnline(list, model, audience);
      }
      const count = onlineCount(model, audience), key = `${socket}|${live}|${model.state.send}|${model.state.you?.login}|${count}`;
      if (key === shown) return;
      shown = key;
      chip.textContent = live ? count + " online" : socket === "closed" ? "Closed" : "Offline";
      chip.dataset.tone = live ? "live" : socket === "closed" ? "closed" : "idle";
      town.setLive({ live: live && model.state.send, me: model.state.you?.login || "", words });
      if (!town.input.disabled) town.input.placeholder = "Message The Commons";
    };
    const dispose = () => {
      watch.dispose();
      ctx.actions.messageControls?.(null);
      off();
      offFaces();
      stopChat();
      chat.clear();
      town.clear();
      account.dispose();
      node.remove();
    };
    return { node, update, dispose };
  };
  Object.assign(BL.oogaChatViews, { commons });
})();
