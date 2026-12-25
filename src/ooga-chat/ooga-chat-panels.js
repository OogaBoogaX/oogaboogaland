// Ooga Chat's room chat and The Commons, in the `panels` chunk (ooga-chat-chunks.js) with the island's conversation log, which a
// staged build loads when the page is idle or The Commons opens. It registers `commons` on BL.oogaChatViews,
// whose `deferred` stands in for it until then, and builds with the views' kit.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { gates } = BL.oogaChatAuth;
  const { make, button, set, attr, explain, joining, PROVIDERS, micLook } = BL.oogaChatViews.kit;
  // The compact messaging view keeps call actions at hand. The docked view uses the stage footer.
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
    // While in a hosted chat this row is the chat's own footer, as the chats view has it (chat-hosts.js): the
    // microphone, then End chat for its host or Leave chat for anyone else, through the shared views (`actions.endChat`,
    // `actions.leaveChat`, ooga-chat-hosts.js); the name and Sign out stay on their line under the buttons.
    const end = button("foot-button account-end hc-danger", "End chat"), leave = button("foot-button account-leave", "Leave chat");
    end.addEventListener("click", () => actions.endChat?.(end), { signal });
    leave.addEventListener("click", () => actions.leaveChat?.(leave), { signal });
    const micPicker = BL.microphonePicker.create();
    const node = make("div", "account", login, make("span", "account-actions", mute, micPicker.button, voice, end, leave), make("span", "account-who", name, out), voiceWhy);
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
      const host = inChat && state.room.you?.rank === "host";
      set(end, "hidden", !host);
      set(leave, "hidden", !inChat || host);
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
      // In a chat the chat decides who may speak, as the chats view's footer asks it (ooga-chat-views.js `cloudFoot`).
      const speaker = state.voice.role === "speaker", allowed = state.room ? { joinVoice: state.room.you?.speak === "eligible" || !!state.voice.elsewhere, why: null } : gates(state, Date.now());
      const join = joining(state, allowed, media);
      // With hosted chats, voice is a chat's, as in the chats view: outside one, or in one without leave to speak (asked
      // for there), nothing to join; Unmute only for a speaker.
      const chats = !!state.boot?.features.chats;
      if (chats && !speaker && (!state.room || !allowed.joinVoice || state.room.you?.request === "invited")) {
        set(mute, "hidden", true);
        set(voice, "hidden", true);
        set(voiceWhy, "textContent", "");
        return;
      }
      set(mute, "hidden", chats && !speaker);
      set(mute, "disabled", !speaker || !!state.busy || state.voice.busy);
      BL.nativeIcons.label(mute, speaker && !state.voice.muted ? "Mute" : "Unmute");
      attr(mute, "aria-pressed", String(speaker && state.voice.muted));
      micLook(mute, !mute.disabled && speaker, state.voice.muted);
      // A host stays on the stage while hosting, as the chats view's footer has it (chat-hosts.js): Mute, never Leave voice.
      set(voice, "hidden", speaker && state.room?.you?.rank === "host");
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
  const onlineCount = (model, audience, inChat = false) => model.state.players.size + model.state.chatOnline
    + (model.state.you && !model.state.players.has(model.state.you.id) && !inChat && !model.state.chatMine ? 1 : 0) + appListeners(model, audience).length;
  const commonsChip = (status, model, audience, inChat) => status === "live" ? `${onlineCount(model, audience, inChat)} online` : status === "closed" ? "Closed" : "Offline";
  // Shown again when the menu opens it, as a view hidden by the shell is not told.
  const onShown = (node, fn) => {
    let watching = null;
    const attach = () => {
      if (watching || !node.parentElement) return;
      watching = new MutationObserver(fn);
      watching.observe(node.parentElement, { attributes: true, attributeFilter: ["hidden"] });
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
    const chip = make("span", "oc-room-count");
    const header = make("header", "panel-title", make("h2", "oc-room-title", "The Commons"), chip);
    const edit = button("oc-edit-name", "Edit name");
    edit.setAttribute("aria-controls", "oc-commons-identity");
    edit.setAttribute("aria-expanded", "false");
    const scope = make("p", "oc-scope", "Island-wide text chat", edit);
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
    // The name field at its top, as the island's Commons has it (index.html `chat-identity`, chat.js): the account's island
    // display name, shown to members only, saved through the edge to the island (`ctx.commons.rename`).
    const nameInput = make("input", "");
    Object.assign(nameInput, { id: "oc-commons-name", type: "text", minLength: 3, maxLength: 24, autocomplete: "off", disabled: true });
    nameInput.setAttribute("aria-describedby", "oc-commons-name-status");
    const nameLabel = make("label", "", "Name");
    nameLabel.htmlFor = nameInput.id;
    const nameSave = make("button", "chat-display-save", "Save");
    nameSave.type = "submit";
    nameSave.disabled = true;
    const nameForm = make("form", "chat-display-form", nameLabel, nameInput, nameSave);
    nameForm.autocomplete = "off";
    const nameStatus = make("p", "chat-display-status");
    nameStatus.id = "oc-commons-name-status";
    nameStatus.setAttribute("role", "status");
    nameStatus.setAttribute("aria-live", "polite");
    const identity = make("div", "chat-identity", nameForm, nameStatus);
    identity.id = "oc-commons-identity";
    identity.hidden = true;
    const editing = (open) => {
      attr(edit, "aria-expanded", String(open));
      set(edit, "textContent", open ? "Close" : "Edit name");
    };
    edit.addEventListener("click", () => {
      const open = edit.getAttribute("aria-expanded") !== "true";
      editing(open);
      if (open) nameInput.focus();
    });
    let nameShown = "", nameSaving = false, nameComposing = false;
    // While the Commons joins again (after a save) the last name stays shown, off until the welcome comes back.
    const showName = () => {
      const you = model.state.you;
      if (you) {
        const display = you.display || you.login;
        if (display !== nameShown) { nameInput.value = display; if (!nameSaving) nameStatus.textContent = ""; }
        nameShown = display;
      }
      identity.hidden = !you && !nameShown;
      edit.hidden = identity.hidden;
      nameInput.disabled = nameSave.disabled = !you || nameSaving;
    };
    nameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!model.state.you || nameSaving || nameComposing) return;
      const login = model.state.you.login, clean = nameInput.value.normalize("NFC").replace(/\s+/g, " ").trim();
      // The island's display name rule (profile-policy.js `display`).
      if (clean.length < 3 || clean.length > 24 || /[^\p{L}\p{M}\p{N}\p{P}\p{S} \u200d]|[<>\u2800]|(?![\u200d\ufe0f])\p{Default_Ignorable_Code_Point}|(?<!\p{Extended_Pictographic}[\u{1f3fb}-\u{1f3ff}\ufe0f]?)\u200d|\u200d(?!\p{Extended_Pictographic})|(?<!\p{Emoji})\ufe0f/u.test(clean)) {
        nameStatus.textContent = "Use 3–24 letters, digits, spaces, punctuation or symbols like ₿.";
        return;
      }
      nameSaving = true;
      nameInput.disabled = nameSave.disabled = true;
      nameStatus.textContent = "Saving display name…";
      let result;
      try { result = await ctx.commons.rename(clean); } catch { result = { ok: false }; }
      nameSaving = false;
      if (result.ok) nameInput.value = nameShown = result.display;
      showName();
      if (result.ok || model.state.you?.login === login) nameStatus.textContent = result.ok ? "Display name saved." : result.error || "Could not save display name. Try again.";
    });
    nameInput.addEventListener("compositionstart", () => { nameComposing = true; });
    nameInput.addEventListener("compositionend", () => { nameComposing = false; });
    nameInput.addEventListener("keydown", (event) => {
      if (event.isComposing || event.keyCode === 229 || nameComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (edit.getClientRects().length) { editing(false); edit.focus(); }
        else returnFocus();
      }
    });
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
    const show = () => {
      const visible = !node.closest("[hidden]");
      ctx.actions.invitationsBefore?.(visible && !node.closest(".oc-docked") ? switcher : undefined);
      town.show(visible && !inRoom);
      chat.show(visible && inRoom);
    };
    const watch = onShown(node, show);
    const select = (next) => {
      if (next === inRoom) return;
      inRoom = next;
      attr(local, "aria-pressed", String(inRoom));
      attr(island, "aria-pressed", String(!inRoom));
      const parts = inRoom ? [roomHead, roomScope, ...chat.nodes] : [header, scope, identity, ...town.nodes];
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
      else if (kind === "welcome" && !model.state.you) {
        town.clear();
        editing(false);
        nameInput.value = nameShown = nameStatus.textContent = "";
      }
      if (kind === "welcome") showName();
      if ((kind === "welcome" || kind === "players") && last) update(last);
    });
    const update = (state) => {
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
      account.update(state);
      showName();
      const socket = state.commons.status, live = socket === "live" && !!model.state.you;
      const words = live && !model.state.send ? COMMONS_WORDS["read-only"] : COMMONS_WORDS[socket] || "";
      const count = onlineCount(model, publicOf(state), !!state.room), key = `${socket}|${live}|${model.state.send}|${model.state.you?.login}|${count}`;
      if (key === shown) return;
      shown = key;
      chip.textContent = commonsChip(socket, model, publicOf(state), !!state.room);
      chip.dataset.tone = live ? "live" : socket === "closed" ? "closed" : "idle";
      town.setLive({ live: live && model.state.send, me: model.state.you?.login || "", words });
      if (!town.input.disabled) town.input.placeholder = "Message The Commons";
    };
    const dispose = () => {
      watch.dispose();
      ctx.actions.invitationsBefore?.();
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
