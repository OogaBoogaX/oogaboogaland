// The island's private section below the profile preview. Never store a
// roster on the public profile, in a character file or across sign-ins.
(() => {
  "use strict";
  const BL = window.BL, net = BL.net;
  const make = (tag, cls, text = "") => {
    const node = document.createElement(tag);
    node.className = cls; node.textContent = text;
    return node;
  };
  const button = (text, run) => {
    const node = make("button", "profile-voice-mute", text);
    node.type = "button"; node.onclick = run;
    return node;
  };
  const legacy = new Map([
    ["10.915214,-7,20.528532", "HQ 2"], ["5.624684,-7,22.559376", "HQ 3"], ["0,-7,23.25", "HQ 4"],
    ["-10.915214,-7,20.528532", "HQ 6"], ["-16.371673,-7,-14.043533", "HQ 9"], ["16.371673,-7,-14.043533", "HQ 10"],
    ...["-13.7888,-12.5,-11.570177", "-9,-12.5,-15.588457", "-3.125667,-12.5,-17.72654",
      "3.125667,-12.5,-17.72654", "9,-12.5,-15.588457", "13.7888,-12.5,-11.570177",
      "10.065472,-12.5,14.922676", "3.434562,-12.5,17.669289", "-3.434562,-12.5,17.669289",
      "-10.065472,-12.5,14.922676"].map((key, i) => [key, "B1 " + i])
  ]);
  const label = key => legacy.get(key) || key.replace("-", " ");
  // Keep owner instructions independent of free text in the repository.
  const guidance = ({ kind, room }) => {
    const where = room ? label(room) + " · " : "";
    let text;
    switch (kind) {
      case "hold": text = "Reserved. Copy the claim prompt in Room controls. Publish and choose Check now before time runs out."; break;
      case "backup": text = "You’re first in line. Wait for the reservation to end. No new claim needed."; break;
      case "missing": text = "Your manifest lists a room. Restore main-room/room.json on the default branch, then check again."; break;
      case "invalid": text = "Check main-room/room.json with the room validator. Preview each layout before republishing."; break;
      case "door": text = "Check your claim or reservation and the door key before publishing again."; break;
      case "retry": text = "Your room changed during publication. Refresh your room and check again."; break;
      case "fit": text = "A saved layout needs space at this door. Open Review room update and adjust the highlighted item."; break;
      case "update": text = "Your new decor conflicts with saved furniture. Choose Review room update to adjust it."; break;
      case "retained": text = "Your saved designs are private. Preview them in My Room and choose Use layout to show one."; break;
      default: return null;
    }
    return { text: where + text, room, repair: ["missing", "invalid", "door", "retry"].includes(kind) };
  };
  const request = async (account, action, fields) => {
    const res = await fetch("/api/bedroom", { method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ account, action, ...fields }) });
    if (!res.ok) throw res.status;
    return res.json();
  };
  // The live privacy session is the only source of switch state. An
  // access-only build has no such session and cannot offer a lock.
  const privacy = (key, atDoor, onChange) => {
    const node = make("div", "bedroom-switches");
    const options = atDoor ? [["locked", "Lock door"], ["held", "Leave door open"],
      ["pane", "Leave window open"], ["dnd", "Do Not Disturb"]] :
      [["locked", "Lock door"], ["pane", "Leave window open"], ["dnd", "Do Not Disturb"],
        ["suspend", "Suspend guest access"], ["away", "Allow guests while away"]];
    const switches = options.map(([op, title]) => {
      const control = button(title, () => {
        const own = BL.bedroomSession?.own;
        if (own?.key === key && !control.disabled) net.bedroomCommand({ op, key, on: !own[op] });
      });
      // The room card can draw a switch from aria-pressed instead of the suffix.
      if (atDoor) control.append(make("span", "door-state"));
      node.append(control);
      return control;
    });
    const render = () => {
      const own = BL.bedroomSession?.own;
      node.hidden = !own || own.key !== key;
      const dnd = !node.hidden && own.dnd;
      onChange?.(dnd);
      if (node.hidden) return;
      for (let i = 0; i < options.length; i++) {
        const [op, title] = options[i], control = switches[i];
        const set = dnd && op === "locked" || !(dnd && op === "pane") && own[op];
        control.hidden = op === "suspend" && !dnd || op === "pane" && (!own.window || atDoor && !own.inside);
        control.disabled = dnd && (op === "locked" || op === "pane") || op === "held" && (dnd || !own.inside);
        const suffix = set ? " · On" : " · Off";
        if (atDoor) control.lastChild.textContent = suffix;
        else control.textContent = title + suffix;
        control.setAttribute("aria-pressed", String(!!set));
      }
    };
    render();
    window.addEventListener("bedroom-privacy", render);
    return { node, dispose: () => window.removeEventListener("bedroom-privacy", render) };
  };
  const panel = make("section", "bedroom-panel profile-collection slab");
  panel.hidden = true;
  let active = 0, generation = 0, timer = 0, controls = null, stopSaved = null;
  const clear = () => {
    ++generation; active = 0;
    stopSaved?.(); stopSaved = null;
    controls?.dispose(); controls = null;
    clearTimeout(timer);
    panel.hidden = true;
    panel.replaceChildren();
  };
  net.subscribe(() => { if (active && active !== net.state.me?.id) clear(); });
  const show = async (name, self, player, expanded) => {
    clear();
    if (!net.state.me || !net.state.bedroomAccess) return;
    const account = active = net.state.me.id, epoch = generation;
    const current = () => generation === epoch && net.state.me?.id === account;
    const lookup = self ? {} : { login: BL.characters.ownerOf(name) };
    const status = make("span", "profile-saved");
    status.setAttribute("role", "status");
    const search = make("input", "profile-input");
    search.type = "search"; search.placeholder = "Search by name or GitHub login"; search.maxLength = 50;
    search.setAttribute("aria-label", "Search Oogas");
    const go = button("", async () => {
      const dialog = BL.profileIsland.dialog;
      if (busy || !current()) return;
      busy = go.disabled = true;
      try {
        const scene = hub();
        if (!scene) status.textContent = "Return to the main island to travel.";
        else {
          const result = await scene.travelHome(room, () => current() && hub() === scene && !dialog.dirty());
          if (!current()) return;
          if (result === true) dialog.close();
          else status.textContent = dialog.dirty() ? "Save or discard your profile changes before travelling." : result;
        }
      } catch { status.textContent = "Couldn't confirm your destination."; }
      busy = go.disabled = false;
    });
    go.className = "panel-primary";
    let quiet = false;
    const knocks = button("", () => change(null));
    const setKnocks = enabled => {
      knocks.setAttribute("aria-pressed", String(enabled));
      knocks.textContent = "Allow knocks · " + (enabled ? "On" : "Off");
    };
    const list = make("div", "bedroom-list");
    const details = make("details", "bedroom-guests"), summary = make("summary", "");
    const head = make("h3", "profile-section-head", "My Room");
    const place = make("strong", "");
    head.append(place);
    details.append(summary, search, list);
    details.open = !!expanded;
    let serial = 0, busy = false, room = null;
    const designs = make("div", "bedroom-list");
    let designsKey = "";
    const showDesigns = saved => {
      const key = JSON.stringify(saved || null);
      if (key === designsKey) return;
      designsKey = key;
      designs.replaceChildren();
      designs.hidden = !saved;
      if (!saved) return;
      designs.append(make("strong", "", "Saved layouts"));
      for (const [index, name] of saved.names.entries()) {
        const item = make("div", "bedroom-row"), title = make("span", "", name);
        if (index === saved.active) title.append(make("small", "", "Active"));
        const preview = button("Preview", async () => {
          if (!current() || busy) return;
          busy = preview.disabled = true;
          status.textContent = "Opening layout…";
          try {
            const opened = await BL.roomPlacement?.previewSaved?.(room, index, name, current,
              library => showDesigns({ names: library.slots.map(slot => slot.name), active: library.active }));
            if (current()) status.textContent = opened ? "" : "Reopen My Room on the main island to refresh your layouts.";
          } finally { busy = preview.disabled = false; }
        });
        preview.setAttribute("aria-label", "Preview " + name);
        item.append(title, preview);
        designs.append(item);
      }
    };
    const change = async row => {
      if (!current() || busy) return;
      const enabled = row ? !row.granted : knocks.getAttribute("aria-pressed") !== "true";
      const action = row ? enabled ? "grant" : "remove" : "knocks";
      busy = search.disabled = knocks.disabled = true;
      status.textContent = "Saving…";
      let failure = "";
      try {
        await request(account, action, row ? { guest: row.id } : { enabled });
      } catch (code) {
        failure = code === 409 ? "Check your list. It may be full or have changed." :
          code === 429 ? "Wait a minute and try again." : "Couldn't confirm the change.";
      }
      if (!current()) return;
      // A lost reply can follow a committed write. Read the full roster once,
      // even from a filtered search. Never repeat the mutation.
      if (row || failure || !list.firstChild) {
        clearTimeout(timer);
        search.value = "";
        status.textContent = "Checking room access…";
        const data = await load();
        if (!current()) return;
        if (!data) {
          // A second failure leaves no confirmed roster or switch to display.
          controls?.dispose(); controls = null;
          panel.replaceChildren(status);
          return;
        }
        if (!data.room) { busy = false; return; }
        if (!self && data.target.id !== row.id) return clear();
        const saved = !row ? data.knocks : self ? data.guests.some(g => g.id === row.id) : !!data.target.granted;
        if (saved === enabled) failure = "";
        else if (!failure) failure = "Room access changed. Check the current settings.";
      } else setKnocks(enabled);
      status.textContent = failure || (row ? "@" + row.login + (enabled ? " added to your guests." : " removed.") :
        enabled ? "Visitors can knock." : "Knocks are off.");
      busy = search.disabled = false;
      knocks.disabled = quiet;
      if (row) (self ? search : list.firstElementChild)?.focus({ preventScroll: true });
    };
    const load = async () => {
      const ask = ++serial, term = search.value.trim();
      try {
        const data = await request(account, "profile", term ? { search: term } : lookup);
        if (!current() || ask !== serial) return;
        if (!self && (!data.target || player && data.target.id !== player)) return clear();
        if (room !== data.room) {
          controls?.dispose(); controls = null;
          panel.hidden = true;
        }
        room = data.room;
        go.textContent = room ? "Go to My Room" : "Go to Banana Pile";
        if (!room) {
          status.textContent = "";
          panel.replaceChildren(go, status);
          panel.hidden = false;
          return data;
        }
        place.textContent = label(data.room);
        list.replaceChildren();
        if (self) {
          if (!term) {
            showDesigns(data.saved);
            setKnocks(data.knocks);
            summary.textContent = "Guests (" + data.guests.length + ")";
          }
          for (const row of data.guests) {
            const item = make("div", "bedroom-row"), who = make("span", "", row.display || row.login);
            who.append(make("small", "", "@" + row.login));
            const action = button(row.granted ? "Remove" : "Add Guest", () => change(row));
            action.setAttribute("aria-label", action.textContent + " @" + row.login);
            item.append(who, action);
            list.append(item);
          }
          if (!data.guests.length) list.append(make("span", "profile-voice-away",
            term ? "No matching Oogas." : "Search for an Ooga to add your first guest."));
        } else {
          const row = data.target;
          list.append(button(row.granted ? "Remove Room Access" : "Give Room Access", () => change(row)));
        }
        if (panel.hidden) {
          if (self) {
            controls = privacy(room, false, dnd => {
              quiet = dnd;
              knocks.hidden = dnd;
              if (!busy) knocks.disabled = dnd;
            });
            const switches = make("div", "bedroom-switches");
            switches.append(controls.node, knocks);
            panel.replaceChildren(head, go, designs, switches, details, status);
          } else panel.replaceChildren(head, list, status);
          panel.hidden = false;
        }
        return data;
      } catch {
        if (!current() || ask !== serial) return;
        list.replaceChildren();
        status.textContent = "Couldn't refresh room access. Reopen this profile to retry.";
      }
    };
    search.oninput = () => {
      clearTimeout(timer); ++serial;
      status.textContent = "";
      list.replaceChildren();
      timer = setTimeout(load, 300);
    };
    await load();
    if (!current() || !self) return;
    // Refresh only the owner's saved choices. Leave search, guest focus
    // and any detached editor alone. A newer action always wins.
    let reading = false;
    const updated = async () => {
      if (document.hidden || busy || reading || !current()) return;
      const before = serial, saved = designsKey;
      reading = true;
      try {
        const data = await request(account, "profile", {});
        if (!current() || busy || serial !== before || designsKey !== saved) return;
        if (data.room !== room) await load();
        else if (room) showDesigns(data.saved);
      } catch { /* Keep the last confirmed choices until the next read. */ }
      finally { reading = false; }
    };
    const interval = setInterval(updated, 20000);
    document.addEventListener("visibilitychange", updated);
    window.addEventListener("bedroom-update", updated);
    stopSaved = () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", updated);
      window.removeEventListener("bedroom-update", updated);
    };
  };
  let hub, map;
  const bind = (current, minimap) => { hub = current; map = minimap; };
  const locate = key => map.openBedroom(hub()?.bedroom(key));
  let listener = null;
  const receive = msg => {
    if (!net.state.me || !Number.isSafeInteger(msg.visitor) || msg.visitor <= 0 ||
        typeof msg.key !== "string" || msg.key.length > 40 || !Number.isSafeInteger(msg.at)) return;
    if (msg.t === "bedroom-knock") hub()?.knock(msg);
    else if (typeof msg.token === "string" && /^[a-f0-9]{32}$/.test(msg.token) &&
      typeof msg.login === "string" && /^[a-z0-9-]{1,39}$/i.test(msg.login)) listener?.(msg);
  };
  const listen = fn => { listener = fn; return () => { listener = null; }; };
  BL.bedroomAccess = { panel, show, clear, request, label, guidance, bind, locate, receive, listen, privacy };
})();
