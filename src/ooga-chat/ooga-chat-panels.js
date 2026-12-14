// Ooga Chat's The Commons, in the `panels` chunk (ooga-chat-chunks.js) with the island's conversation log, which a
// staged build loads only once the page is idle or the menu opens it. It registers `commons` on BL.oogaChatViews,
// whose `deferred` stands in for it until then, and builds with the views' kit.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { gates } = BL.oogaChatAuth;
  const { make, button, set, attr, explain, joining, PROVIDERS, micLook, panelHead } = BL.oogaChatViews.kit;
  // The account row the island keeps at the foot of The Commons (hud.js
  // `showAccount`): while signed out, the sign-in screen's own Continue with GitHub (the design's sign-in button, in
  // place of the island's Contributor sign-in), else the name (Ooga Chat's purple dot, with how many are on the island
  // while The Commons is live), and as the chats view's footer: the microphone, shown and off until speaking, Join voice
  // (Leave voice once speaking) and Sign out; with hosted chats, the microphone and Join voice only while in a chat.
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
      if (chats && !speaker && !(state.room && allowed.joinVoice)) {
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
    return () => {
      if (watching || !node.parentElement) return;
      watching = new MutationObserver(fn);
      watching.observe(node.parentElement, { attributes: true, attributeFilter: ["hidden"] });
      fn();
    };
  };
  // The Commons: the island's one conversation, its log and composer the island's own (commons-log.js), the lines this
  // page has heard since it signed in shown when it first opens.
  const commons = (ctx) => {
    const { model } = ctx.commons;
    const { header, chip } = panelHead("The Commons");
    const log = make("ol", "chat-log slab");
    log.setAttribute("role", "log");
    log.setAttribute("aria-live", "off");
    log.setAttribute("aria-label", "The Commons");
    log.tabIndex = 0;
    const statusText = make("span", ""), status = make("p", "help chat-status", statusText);
    const announcement = make("span", "chat-announcement");
    announcement.setAttribute("role", "status");
    announcement.setAttribute("aria-live", "polite");
    announcement.setAttribute("aria-atomic", "true");
    const input = make("input", "");
    Object.assign(input, { type: "text", maxLength: 320, enterKeyHint: "send", spellcheck: true, disabled: true, autocomplete: "off" });
    input.setAttribute("aria-label", "Say something to everyone on the island");
    const left = make("span", "chat-left", String(BL.chatPolicy.MAX));
    left.title = "Characters left";
    const send = make("button", "chat-send", "Send");
    send.type = "submit";
    send.disabled = true;
    const form = make("form", "chat-form", make("span", "chat-field", input, left), send);
    form.autocomplete = "off";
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
    identity.hidden = true;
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
      if (event.key === "Escape") { event.preventDefault(); document.querySelector(".oc-back")?.focus({ preventScroll: true }); }
    });
    const account = accountRow(ctx);
    const node = make("section", "panel oc-panel oc-commons", header, identity, log, status, announcement, form, account.node);
    node.dataset.panel = "chat";
    const conversation = BL.commonsLog.create({ log, form, input, left, send, status, statusText, announcement },
      { keep: BL.oogaChatCommons.KEEP, send: (text, clientId) => ctx.commons.send({ t: "chat", text, clientId }), unicode: () => model.state.unicode,
        escape: () => document.querySelector(".oc-back")?.focus({ preventScroll: true }) });
    conversation.heard(model.state.lines, true);
    let shown = "", last = null;
    const off = model.subscribe((kind, a, b) => {
      if (kind === "lines") conversation.heard(a, b);
      else if (kind === "receipt") conversation.heard([], false, a);
      else if (kind === "welcome" && !model.state.you) conversation.clear();
      if (kind === "welcome") showName();
      if ((kind === "welcome" || kind === "players") && last) update(last);
    });
    const watch = onShown(node, () => conversation.show(!node.closest("[hidden]")));
    const update = (state) => {
      last = state;
      watch();
      account.update(state);
      showName();
      const socket = state.commons.status, live = socket === "live" && !!model.state.you;
      const words = live && !model.state.send ? COMMONS_WORDS["read-only"] : COMMONS_WORDS[socket] || "";
      const count = onlineCount(model, publicOf(state), !!state.room), key = `${socket}|${live}|${model.state.send}|${model.state.you?.login}|${count}`;
      if (key === shown) return;
      shown = key;
      chip.textContent = commonsChip(socket, model, publicOf(state), !!state.room);
      chip.dataset.tone = live ? "live" : socket === "closed" ? "closed" : "idle";
      conversation.setLive({ live: live && model.state.send, me: model.state.you?.login || "", words });
    };
    const dispose = () => {
      off();
      account.dispose();
      node.remove();
    };
    return { node, update, dispose };
  };
  Object.assign(BL.oogaChatViews, { commons });
})();
