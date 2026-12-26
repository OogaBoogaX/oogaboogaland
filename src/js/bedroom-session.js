// One island socket, no local permission cache and no private outbox.
// The hub mounts owner controls in the door card. The Commons owns chat.
(() => {
  "use strict";
  const BL = window.BL, gates = new Map();
  let state = null, chat = null, correction = null, offlineExit = null;
  // Keep only this page's own choices through a fresh socket. Never carry
  // a room, guest permission, partner list or visit token across a reconnect.
  let account = 0, choices = 0, pending = 0;
  const linkProtocol = (id, zone) => {
    if (account !== id) { account = id; choices = pending = 0; }
    if (!choices) return;
    // Auto-pause waits for the first authoritative pose on a return to HQ.
    const wait = choices & 2 && (zone === "hq" || zone === "hq-basement");
    return "ooga-links-v1-" + (choices | (wait ? 4 : 0));
  };
  const requestPause = command => {
    // Losing the socket between clicking Pause and the reply must stay quiet.
    // Only the server's confirmation can loosen an existing restriction.
    const bit = command.op === "pause" ? 1 : command.op === "auto" ? 2 : 0;
    if (command.on) { pending |= bit; choices |= bit; }
    else pending &= ~bit;
  };
  const receive = msg => {
    if (msg.t === "bedroom-return") { correction = msg; return; }
    if (msg.t === "bedroom-away") {
      BL.hud?.toast?.("The owner left. Please leave the room within " + (msg.seconds === 300 ? "five minutes." : "one minute."));
      return;
    }
    if (msg.t === "bedroom-line") {
      if (state?.token && msg.token === state.token) chat?.line(msg.line);
      return;
    }
    const confirmed = (msg.manual ? 1 : 0) | (msg.auto ? 2 : 0);
    pending &= ~confirmed;
    choices = confirmed | pending;
    const newVisit = state?.token !== msg.token;
    const changed = !state || state.manual !== msg.manual || state.auto !== msg.auto || state.quiet !== msg.quiet ||
      msg.t === "link-pause";
    state = msg;
    // Only the island can replace its door list. Away from it, keep the
    // closed gates left by disconnect until the island answers again.
    if (msg.t === "bedrooms") {
      offlineExit = null;
      gates.clear();
      for (const [key, mask, enter, pane, held] of msg.gates)
        gates.set(key, { mask, enter, pane, held, inside: msg.inside === key });
    }
    if (changed) BL.players?.refresh();
    if (newVisit) chat?.reset();
    window.dispatchEvent(new Event("bedroom-privacy"));
  };
  const disconnect = solo => {
    if (solo) { account = choices = pending = 0; gates.clear(); offlineExit = null; }
    else if (state?.t === "bedrooms") {
      offlineExit = state.inside;
      for (const [key, gate] of gates) {
        gate.mask = 0;
        gate.enter = gate.pane = gate.held = false;
        gate.inside = key === offlineExit;
      }
    }
    state = correction = null;
    chat?.reset();
    window.dispatchEvent(new Event("bedroom-privacy"));
  };
  // This form never shares a draft, a send path or a history with Island or Private.
  const conversation = (panel, changed) => {
    const form = document.getElementById("bedroom-form"), input = document.getElementById("bedroom-input");
    const title = document.getElementById("bedroom-title"), log = document.getElementById("bedroom-log");
    const left = document.getElementById("bedroom-left"), send = form.querySelector("button");
    const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
    const update = () => {
      left.textContent = String(input.maxLength - input.value.length);
      send.disabled = !state?.token || !!BL.chatPolicy.error(input.value);
    };
    BL.chat.fitInput(input);
    input.addEventListener("input", update);
    input.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") { e.preventDefault(); panel.querySelector('[data-pm-view="room"]').focus({ preventScroll: true }); }
    });
    form.onsubmit = e => {
      e.preventDefault();
      if (panel.dataset.view !== "room" || !state?.token || BL.chatPolicy.error(input.value)) return;
      BL.net.bedroomCommand({ op: "say", token: state.token, text: input.value.trim() });
      input.value = "";
      update();
      input.focus({ preventScroll: true });
    };
    const line = message => {
      const item = document.createElement("li");
      item.className = "chat-row";
      item.dataset.own = String(message.login === BL.net.state.me.login);
      item.innerHTML = '<span class="chat-name"></span><span class="chat-login-name"></span><time class="chat-time"></time><span class="chat-text"></span>';
      const [name, login, stamp, text] = item.children;
      name.textContent = message.name || message.login;
      if (message.name && message.name !== message.login) login.textContent = "@" + message.login;
      stamp.textContent = time.format(message.at);
      text.textContent = message.text;
      const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 8;
      if (log.childElementCount >= 40) log.firstChild.remove();
      log.append(item);
      if (follow) log.scrollTop = log.scrollHeight;
    };
    const reset = () => {
      const active = !!state?.token;
      const focused = form.contains(document.activeElement) || document.activeElement === log;
      input.value = "";
      input.disabled = !active;
      log.replaceChildren();
      title.textContent = active ? state.name + "’s room · " + state.inside : "";
      update();
      changed(active, focused);
    };
    chat = { line, reset };
    reset();
  };
  const mount = (card, nearby) => {
    const section = document.createElement("div"), controls = new Map();
    section.className = "bedroom-controls";
    card.querySelector("section").append(section);
    for (const [op, title] of [["locked", "Lock bedroom"], ["held", "Leave door open"],
      ["pane", "Leave window open"], ["dnd", "Do Not Disturb"], ["suspend", "Suspend guests during DND"],
      ["away", "Allow guests while I’m away"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = title;
      section.append(button);
      controls.set(op, button);
      button.onclick = () => {
        const own = state?.own;
        if (own) BL.net.bedroomCommand({ op, key: own.key, on: !own[op] });
      };
    }
    const render = () => {
      const own = !BL.bedroomAccess?.privacy && state?.own;
      section.hidden = !own || own.key !== nearby()?.roomKey;
      if (section.hidden) return;
      for (const [op, button] of controls) {
        button.hidden = op === "pane" && !own.window || op === "suspend" && !own.dnd;
        button.disabled = own.dnd && (op === "locked" || op === "held" || op === "pane") || op === "held" && !own.inside;
        const pressed = own.dnd && op === "locked" || !(own.dnd && op === "pane") && own[op];
        button.setAttribute("aria-pressed", String(pressed));
      }
    };
    window.addEventListener("bedroom-privacy", render);
    render();
    return { render, dispose() { window.removeEventListener("bedroom-privacy", render); } };
  };
  BL.bedroomSession = {
    receive, disconnect, mount, conversation, gates, linkProtocol, requestPause,
    paused(id) { return state && (state.quiet || state.paused?.includes(id)); },
    get manual() { return !!state?.manual; },
    get automatic() { return !!state?.auto; },
    get quiet() { return !!state?.quiet; },
    get own() { return state?.own || null; },
    get connected() { return !!state; },
    get correction() { return correction; },
    corrected() { correction = null; },
    exited(key) {
      if (offlineExit === key) { gates.get(key).inside = false; offlineExit = null; }
    }
  };
})();
