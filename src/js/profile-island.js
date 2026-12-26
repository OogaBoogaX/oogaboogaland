// The island's side of Character Profiles (character-profile.js, worker/src/profiles.js): the one dialog, opened on the
// driven Ooga by its face button (hud.js), from a stats strip in Contributing Oogas (roster-panel.js) or by anything
// else through `BL.profileOpen(handle)`, and the sayings owners saved, which the world's Oogas say in place of their
// files' idle lines (contributors.js `voiceFor`, read from `BL.profileSayings`). Behind the Worker the profile is read
// from and saved to it; served anywhere else, or when it can't be reached, the dialog shows the Ooga with its file's
// name and lines and nothing to edit. Sayings are read once the account's look has answered, and again after a save.
// Opened on another player in the room (`options.player`, their room id, from Online Oogas' names in players.js), the
// profile carries their voice for this visitor: Mute, a volume slider (voice.js `muteLocal`, `setVolume`, kept per
// listener as the roster's were) and, while the island can hold one, a duel (duel.js). They follow the player while the
// profile shows them. A synchronized public row can keep voice controls across a door.
// Local duel eligibility always requires a matching local player.
// The owner connects an X account by signing in with it (worker/src/x-link.js): the page leaves for X and comes back with
// `?xlink=<result>`, which `xReturned` (the director's, at the first drawn frame) says over their open profile.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const net = BL.net;
  BL.profileSayings = new Map();
  const HANDLE = /^[A-Za-z0-9-]{1,39}$/;
  const readSayings = async () => {
    try {
      const res = await fetch("/api/profiles/sayings", { credentials: "same-origin", cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      if (!data || !data.sayings || typeof data.sayings !== "object") return;
      const next = new Map(), P = BL.profilePolicy;
      for (const [handle, list] of Object.entries(data.sayings)) {
        if (!HANDLE.test(handle) || !Array.isArray(list) || list.length > P.SAYINGS_MAX || list.some((line) => P.sayingError(line))) continue;
        next.set(handle.toLowerCase(), Object.freeze(list.map((line) => line.trim())));
      }
      BL.profileSayings = next;
    } catch { /* the files' own lines stay */ }
  };
  // Only a page served over http(s) has a Worker to ask: one opened from disk has none.
  const served = /^https?:$/.test(location.protocol);
  let asked = false;
  net.subscribe(() => { if (!asked && served && net.state.backend) { asked = true; readSayings(); } });

  const mine = () => { const own = net.state.me && net.ownCharacter(); return own ? own.handle : null; };
  const local = (handle) => {
    const c = BL.characters.get(handle);
    return c ? { handle: c.handle, display: c.display || c.handle, revision: 0, equipment: null } : null;
  };
  const load = async (handle, update = false) => {
    if (!served || !net.state.backend) return update ? null : local(handle);
    try {
      const res = await fetch(`/api/profile/${encodeURIComponent(handle)}`, { credentials: "same-origin", cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      return data && data.profile ? data.profile : update ? null : local(handle);
    } catch { return update ? null : local(handle); }
  };
  const askX = (method) => fetch("/auth/x/link", { method, credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
  const X = {
    connect: async (ready) => {
      try {
        const res = await askX("POST"), data = await res.json().catch(() => ({}));
        if (res.ok && typeof data.url === "string" && data.url.startsWith("https://x.com/")) { if (ready()) location.assign(data.url); return ""; }
        return res.status === 401 ? "Sign in again to connect X." : res.status === 429 ? "Too many tries. Wait a minute and try again." : "Couldn't reach X. Try again.";
      } catch { return "Couldn't reach X. Try again."; }
    },
    disconnect: async () => {
      try { const res = await askX("DELETE"); return res.ok ? (await res.json()).profile || null : null; } catch { return null; }
    }
  };
  // Only the two chat panels pass a chat identity. Island proximity audio has its own controls.
  const controls = BL.audienceTiles.profileControls();
  let participant = "";
  const updateChat = () => {
    const call = BL.chatCall;
    const audience = participant && call.room && call.state.audience;
    const row = audience && audience.status === "live" && audience.list.find((p) => p.id === participant);
    controls.update(call, row, row && call.identity()?.participant);
  };
  const dialog = BL.characterProfile.create({
    bedroom: BL.bedroomAccess?.panel, closed: BL.bedroomAccess?.clear,
    badge: controls.badge, volume: controls.volume, accountMarks: true,
    load,
    save: async (body) => {
      try {
        const res = await fetch("/api/profile", { method: "PUT", credentials: "same-origin", cache: "no-store",
          headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        return { status: res.status, profile: data.profile || null, errors: data.errors || null };
      } catch { return { status: 0 }; }
    },
    mine: () => net.state.backend ? mine() : null,
    lines: (handle) => BL.characters.get(handle)?.voice?.idle || null,
    preview: async () => { await BL.deferred.load("character-preview"); return !!BL.characterPreview; },
    saved: () => { readSayings(); },
    x: () => net.state.xLink ? X : null,
  });
  // Signed out, the face button's own Ooga (net.js `preferredCharacter`): a returning visitor whose account has an Ooga
  // sees its profile as everyone does, with a way back in to edit it; anyone else (a first visit's default Ooga, or a
  // remembered login with no Ooga yet) gets the default Ooga and how to get one of their own.
  const signIn = () => net.login();
  const makeOoga = () => { if (BL.hud && BL.hud.openRecipe) BL.hud.openRecipe(false); };
  const signedOutOwn = (handle) => {
    if (!net.state.backend || net.state.me) return null;
    const own = net.preferredCharacter();
    if (!own || own.handle.toLowerCase() !== String(handle).toLowerCase()) return null;
    if (BL.characters.get(own.handle)) return { title: "Your Ooga", note: { lead: "You're signed out. Your profile shows as everyone sees it.",
      steps: [{ text: "Sign in to edit it.", actions: [{ label: "Sign in with GitHub", primary: true, run: signIn }] }] } };
    const returning = own.handle !== "Ooga" && own.handle;
    return {
      title: returning ? `Welcome back, ${returning}` : "Welcome to Ooga Booga Land",
      bare: true,
      profile: { handle: own.handle, display: own.display || own.handle, revision: 0, equipment: null, sayings: [] },
      note: net.state.openJoining ? {
        lead: "This is the island's default Ooga. Sign in and you get your own right away.",
        steps: [
          { text: "Sign in with GitHub. No account yet? Making one is free.",
            actions: [{ label: "Sign in with GitHub", primary: true, run: signIn }, { label: "Create a GitHub account", href: "https://github.com/signup" }] },
          { text: "Want it to look like you? Design your own, and a pet if you like. It shows on the island within about a minute.",
            actions: [{ label: "Make my Ooga", run: makeOoga }] }
        ]
      } : {
        lead: returning ? "There's no Ooga for your GitHub account yet. This is the island's default Ooga until yours arrives."
          : "This is the island's default Ooga. Here's how to get one of your own.",
        steps: [
          { text: "Sign in with GitHub. No account yet? Making one is free.",
            actions: [{ label: "Sign in with GitHub", primary: true, run: signIn }, { label: "Create a GitHub account", href: "https://github.com/signup" }] },
          { text: "Make your Ooga. An AI assistant helps you design it, and a pet if you like. It joins the island once it's added.",
            actions: [{ label: "Make my Ooga", run: makeOoga }] },
          { text: "Then sign in to drive it and fill in this profile." }
        ]
      }
    };
  };
  // Another player's voice, built once a page and filled for whoever's profile carries it.
  const V = BL.voice;
  let voice = null, voiceFor = 0;
  // Keep listener preferences keyed by account. Never bind a visible
  // profile to a namesake or promote a directory row into a local actor.
  const member = (id, handle) => {
    const local = net.remotes.get(id), row = net.state.siteRoster?.rows?.get(id);
    if (local && (!row || row.zone === local.zone)) return local;
    return row?.profile && row.profile.toLowerCase() === handle.toLowerCase() && row.audio & 1 ? row : null;
  };
  const target = () => voiceFor && member(voiceFor, dialog.handle);
  const localTarget = () => !!voiceFor && net.remotes.has(voiceFor) && target() === net.remotes.get(voiceFor);
  const canLink = () => net.state.voiceLinks && target() &&
    (localTarget() || !!(net.state.siteRoster?.rows?.get(voiceFor)?.audio & 1));
  const buildVoice = () => {
    const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
    const box = el("section", "profile-section profile-voice"), head = el("h3", "profile-section-head", "Voice");
    const mute = el("button", "profile-voice-mute"), label = el("label", "profile-voice-label", "Volume");
    const slider = el("input", "profile-voice-range"), value = el("output", "profile-voice-value"), away = el("p", "profile-voice-away", "Not on the island right now.");
    const duel = el("button", "duel-button profile-duel", "Challenge to a duel");
    const link = el("button", "profile-voice-mute profile-link");
    mute.type = duel.type = link.type = "button";
    slider.type = "range"; slider.id = "profile-voice-range"; label.htmlFor = slider.id; value.htmlFor = slider.id;
    slider.min = "0"; slider.max = String(V.VOLUME_MAX * 100); slider.step = "5";
    const row = el("div", "profile-voice-row");
    row.append(mute, label, slider, value);
    box.append(head, row, link, away, duel);
    mute.addEventListener("click", () => { if (target()) V.muteLocal(voiceFor, !V.mutedLocally(voiceFor)); });
    slider.addEventListener("input", () => { if (target()) V.setVolume(voiceFor, Number(slider.value) / 100); });
    link.addEventListener("click", () => { if (canLink()) net.toggleVoiceLink(voiceFor); });
    duel.addEventListener("click", () => { if (localTarget() && BL.duel && BL.duel.challenge(voiceFor)) dialog.close(); });
    voice = { box, mute, slider, value, away, link, duel };
  };
  // Drawn again on every change of voice, room or duel while the profile shows the box; nothing otherwise.
  const paintVoice = () => {
    if (!voice || !voice.box.isConnected) return;
    const rec = target(), here = !!rec, muted = here && V.mutedLocally(voiceFor);
    const level = here ? V.volumeOf(voiceFor) : 1, words = `${Math.round(level * 100)}%`, who = rec ? rec.display : "this player";
    voice.mute.disabled = voice.slider.disabled = !here;
    voice.mute.setAttribute("aria-pressed", String(muted));
    voice.mute.textContent = muted ? "Muted" : "Mute";
    voice.mute.setAttribute("aria-label", muted ? `Unmute ${who}` : `Mute ${who}`);
    if (document.activeElement !== voice.slider) voice.slider.value = String(Math.round(level * 100));
    voice.slider.setAttribute("aria-label", `Volume for ${who}`); voice.slider.setAttribute("aria-valuetext", words);
    voice.value.textContent = words;
    voice.away.hidden = here;
    voice.link.hidden = !canLink();
    if (!voice.link.hidden) {
      const state = net.voiceLink(voiceFor);
      voice.link.textContent = state === "linked" ? "Break voice link" : state === "asked" ? "Cancel voice link request"
        : state === "incoming" ? "Accept voice link" : "Request voice link";
    }
    voice.duel.hidden = !(localTarget() && BL.duel && BL.duel.offered(voiceFor));
  };
  // Reporting another player's Ooga (worker/src/character-moderation.js), and for Team Ooga Booga acting on it at once.
  const REASONS = [["look", "How it looks"], ["words", "Words on it or in its lines"], ["behaviour", "What they say or do"], ["impersonation", "Pretending to be someone"], ["other", "Something else"]];
  let care = null, careFor = "", seen, roomSeen;
  const buildCare = () => {
    const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
    const box = el("section", "profile-section profile-care"), head = el("h3", "profile-section-head", "Report this player");
    const row = el("div", "profile-voice-row"), why = el("select", "profile-care-why"), send = el("button", "profile-voice-mute", "Report"), said = el("p", "profile-voice-away");
    why.setAttribute("aria-label", "What is wrong"); send.type = "button"; said.setAttribute("role", "status");
    for (const [value, words] of REASONS) { const o = el("option", "", words); o.value = value; why.append(o); }
    const post = async (path, body, done) => {
      const handle = careFor;
      let words = "Could not reach the island. Try again.";
      try {
        const res = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle, ...body }) });
        words = res.ok ? typeof done === "function" ? done(handle) : done : (await res.json()).error || words;
      } catch { /* Said below. */ }
      if (careFor === handle) said.textContent = words;
    };
    const report = details => post("/api/characters/report", { reason: why.value, ...details }, "Thank you. A moderator will look.");
    // Capture when the profile opens. An intervening sync must never
    // silently transfer a report to the replacement.
    send.addEventListener("click", () => report(why.value === "behaviour" ? {} : { revision: seen }));
    const room = el("button", "profile-voice-mute", "Report room décor");
    room.type = "button";
    room.addEventListener("click", () => { if (roomSeen) report(roomSeen); });
    row.append(why, send);
    box.append(head, row, room);
    if (net.state.moderator) {
      const team = el("div", "profile-voice-row");
      // An Ooga in the cast goes back to the copy built into the island, which only a change to the island takes out.
      const bundled = (handle) => { const c = BL.characters.get(handle); return !!c && !c.temporary; };
      for (const [action, label, sure, done] of [
        ["block", "Remove character", () => bundled(careFor) ? "Take what this player published off the island? They go back to the island's own copy of their Ooga, which stays."
          : "Take this character off the island? They can still play as a default Ooga.",
        (handle) => bundled(handle) ? "Removed. They wear the island's own copy of their Ooga now." : "Removed. They wear the default Ooga now."],
        ["ban", "Ban account", () => "They’ll leave the island now and won’t be able to sign in again.", "Banned."]]) {
        const b = el("button", "profile-voice-mute", label);
        b.type = "button";
        b.addEventListener("click", () => {
          const handle = careFor, reason = why.value;
          const question = action === "ban" ? `Ban @${handle}?` : `Remove @${handle}’s character?`;
          dialog.confirmAction(question, sure(), label, "Cancel", () => {
            if (careFor === handle && net.state.moderator && box.isConnected) post("/api/characters/moderation", { action, reason }, done);
          });
        });
        team.append(b);
      }
      box.append(team);
    }
    box.append(said);
    care = { box, room, said };
  };
  V.subscribe(paintVoice); net.subscribe(paintVoice); net.subscribeRoster(paintVoice); net.subscribeDuel(paintVoice);
  // Reuse the profile's existing aside. Re-check the live player on click, including
  // after a model refresh or an account change while the editor is open.
  const petBox = document.createElement("section"), petButton = document.createElement("button");
  const petHint = document.createElement("p");
  petBox.className = "profile-section";
  petButton.className = "profile-voice-mute"; petButton.type = "button";
  petHint.className = "profile-voice-away"; petHint.setAttribute("role", "status");
  petBox.append(petButton, petHint);
  const petOwner = handle => {
    const c = BL.petPresence.player, name = mine()?.toLowerCase();
    return name && name === handle.toLowerCase() && c?.traits.name.toLowerCase() === name ? c : null;
  };
  const paintPet = () => {
    if (!petBox.isConnected) return;
    const c = petOwner(dialog.handle), s = BL.equipment.state;
    petBox.hidden = !c || !s.supported;
    petButton.disabled = !c?.pet || !s.loaded || s.busy;
    petButton.textContent = s.record.trip > 0 ? "Show pet" : "Hide pet";
    petHint.textContent = s.busy ? "Saving…" : s.error || (!c?.pet ? "No pet selected" : "");
    petHint.hidden = !petHint.textContent;
  };
  petButton.addEventListener("click", async () => {
    const c = petOwner(dialog.handle), pet = c?.pet;
    if (!pet || !petBox.isConnected || !dialog.node?.open) return;
    const away = BL.equipment.state.record.trip > 0;
    const hint = pet.mount ? "Land and dismount first" : pet.solo ? "Return to Ooga first"
      : c.hop || c.hopV || c.jet?.thrust ? "Land first"
      : c.camp?.seat || c.grabbedBy || c.ladder?.plane || pet.hold || !away && (!pet.warm || !pet.node.visible || pet.mode) ? "Stand on open ground first" : "";
    if (hint) { petHint.textContent = hint; petHint.hidden = false; return; }
    await BL.equipment.setAway(!away);
    paintPet();
  });
  BL.equipment?.subscribe(paintPet);
  net.subscribe(paintPet);
  // This visitor alone sees these choices. Keep restore available on
  // their own profile after a player goes offline or changes their login.
  const looks = document.createElement("section");
  looks.className = "profile-section profile-care";
  const lookControls = (handle, self) => {
    looks.replaceChildren();
    const visibility = BL.characters.visibility;
    if (!visibility || !BL.characterLive) return null;
    const button = (text, run) => {
      const b = document.createElement("button");
      b.className = "profile-voice-mute"; b.type = "button"; b.textContent = text;
      b.addEventListener("click", run);
      looks.append(b);
    };
    if (self) {
      for (const [id, name] of visibility.entries()) button("Restore @" + name + " on this device", () => {
        BL.characterLive.setHidden(name, false, id);
        lookControls(handle, true);
      });
    } else {
      const hide = !visibility.hidden(handle);
      button((hide ? "Hide" : "Restore") + " custom look & actions", () => {
        if (BL.characterLive.setHidden(handle, hide)) {
          if (!BL.characters.get(handle)) dialog.refresh(handle);
          lookControls(handle, false);
        } else looks.append("Restore another look first. This device can hide 256 players.");
      });
    }
    return looks.childElementCount ? looks : null;
  };
  const personal = document.createElement("div");
  BL.profileOpen = (handle, options) => {
    participant = options?.participantId || "";
    if (options?.commons && BL.chatCall.room) {
      const login = handle.toLowerCase();
      participant = BL.chatCall.state.audience.list.find((p) => p.id.startsWith("gh:") && p.login.toLowerCase() === login)?.id || "";
    }
    updateChat();
    const own = signedOutOwn(handle);
    const player = options && Number.isSafeInteger(options.player) && typeof handle === "string" &&
      member(options.player, handle) ? options.player : 0;
    if (player && !voice) buildVoice();
    const name = BL.characters.get(handle)?.handle || handle;
    const self = !!own || name.toLowerCase() === mine()?.toLowerCase();
    const controls = lookControls(name, self);
    seen = BL.characterLive?.observedRevision?.(name);
    roomSeen = BL.mainRoom?.observed?.(BL.characters.ownerOf(name));
    const reportable = !self && (player || seen || roomSeen) && net.state.me && net.state.characterRepos;
    if (reportable) {
      if (!care) buildCare();
      careFor = name;
      care.room.hidden = !roomSeen;
      care.said.textContent = "";
      if (player) voice.box.append(care.box);
    } else if (care) care.box.remove();
    voiceFor = player;
    const viewed = watching = watchProfile(options?.player, handle);
    let aside = player ? voice.box : BL.equipment?.state.supported && petOwner(handle) ? petBox : null;
    if (player && controls) voice.box.append(controls);
    if (!player && (controls || reportable)) {
      personal.replaceChildren(...[aside, controls, reportable && care.box].filter(Boolean));
      aside = personal;
    }
    BL.bedroomAccess?.show(name, self, player, options?.guests);
    const opened = dialog.open(own ? own.profile ? own.profile.handle : handle : handle, { ...options, ...own, aside });
    if (aside === petBox || aside === personal) paintPet();
    paintVoice();
    if (!viewed) return opened;
    return Promise.resolve(opened).then(result => {
      if (watching === viewed) { viewed.busy = false; refreshOutfit(); }
      return result;
    });
  };
  // Changes during an open or a refresh collapse into one further read.
  // Check the public binding again after the response, including travel,
  // a closed dialog or a second visit to the same profile.
  let watching = null;
  function watchProfile(id, handle) {
    if (!Number.isSafeInteger(id) || typeof handle !== "string") return null;
    const row = net.state.siteRoster?.rows?.get(id);
    return { id, handle: handle.toLowerCase(), revision: row?.outfit, generation: row?.generation, busy: true };
  }
  function publicRow(view) {
    if (view !== watching || !dialog.node?.open || dialog.handle.toLowerCase() !== view.handle) return null;
    const row = net.state.siteRoster?.rows?.get(view.id);
    return row?.profile?.toLowerCase() === view.handle && Number.isSafeInteger(row.outfit) ? row : null;
  }
  function refreshOutfit() {
    const view = watching;
    if (!view || view.busy) return;
    const row = publicRow(view);
    if (!row || row.outfit === view.revision && row.generation === view.generation) return;
    view.busy = true;
    view.generation = row.generation;
    view.revision = row.outfit;
    load(view.handle, true).then(profile => {
      if (watching !== view) return;
      view.busy = false;
      const current = publicRow(view);
      if (!current) { view.revision = undefined; return; }
      if (current.generation !== view.generation || current.outfit !== view.revision) { refreshOutfit(); return; }
      if (profile?.handle?.toLowerCase() === view.handle) dialog.refresh(view.handle, profile.equipment || null);
    });
  }
  net.subscribeRoster(refreshOutfit);
  // An open profile follows its Ooga: a revision published from its owner's repository (a pet drawn on among it) is
  // drawn again at once, and the visitor's own outfit, saved from the studio or another page, is read again and put on.
  if (BL.characterLive) BL.characterLive.subscribe((handle) => dialog.refresh(handle));
  let outfitRevision = -1;
  if (BL.equipment) BL.equipment.subscribe(async (state) => {
    const revision = state.record.revision, own = mine();
    if (state.busy || revision === outfitRevision) return;
    const first = outfitRevision < 0;
    outfitRevision = revision;
    if (first || !own || !dialog.node || !dialog.node.open || dialog.handle.toLowerCase() !== own.toLowerCase()) return;
    const p = await load(own);
    if (p && outfitRevision === revision) dialog.refresh(own, p.equipment || null);
  });
  const X_WORDS = { linked: "Your X account is connected.", denied: "X wasn't connected.", failed: "Couldn't connect X. Try again.",
    unavailable: "X isn't answering right now. Try again later.", "rate-limited": "X is busy right now. Try again in a few minutes." };
  // Back from X: the owner's profile with how it went over it, once the account has answered.
  const xReturned = (result) => {
    const lead = X_WORDS[result];
    let stop = null, shown = false;
    const show = () => {
      const own = mine();
      if (!lead || shown || !own) return;
      shown = true;
      if (stop) stop();
      BL.profileOpen(own, { note: { lead } });
    };
    show();
    if (lead && !shown && !net.state.resolved) stop = net.subscribe(show);
  };
  BL.profileIsland = { dialog, readSayings, xReturned, updateChat };
})();
