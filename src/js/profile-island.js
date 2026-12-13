// The island's side of Character Profiles (character-profile.js, worker/src/profiles.js): the one dialog, opened on the
// driven Ooga by its face button (hud.js), from a stats strip in Contributing Oogas (roster-panel.js) or by anything
// else through `BL.profileOpen(handle)`, and the sayings owners saved, which the world's Oogas say in place of their
// files' idle lines (contributors.js `voiceFor`, read from `BL.profileSayings`). Behind the Worker the profile is read
// from and saved to it; served anywhere else, or when it can't be reached, the dialog shows the Ooga with its file's
// name and lines and nothing to edit. Sayings are read once the account's look has answered, and again after a save.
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
  const load = async (handle) => {
    if (!served || !net.state.backend) return local(handle);
    try {
      const res = await fetch(`/api/profile/${encodeURIComponent(handle)}`, { credentials: "same-origin", cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      return data && data.profile ? data.profile : local(handle);
    } catch { return local(handle); }
  };
  const dialog = BL.characterProfile.create({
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
    preview: async () => !!BL.characterPreview,
    saved: () => { readSayings(); },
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
      note: {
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
  BL.profileOpen = (handle, options) => {
    const own = signedOutOwn(handle);
    return dialog.open(own ? own.profile ? own.profile.handle : handle : handle, own ? { ...options, ...own } : options);
  };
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
  BL.profileIsland = { dialog, readSayings };
})();
