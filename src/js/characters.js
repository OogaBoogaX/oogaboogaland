(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // One file per contributor in src/characters/ calls add(); the build (and the
  // suite) concatenates them into js/characters.gen.js, loaded right after this.
  // Adding a character therefore touches no shared file.
  const byHandle = new Map(), list = [];
  const add = (character) => {
    const { handle, joined, lastCommit, github, display } = character;
    if (typeof handle !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(handle)) throw new Error(`characters: bad handle ${handle}`);
    if (byHandle.has(handle.toLowerCase())) throw new Error(`characters: ${handle} is defined twice`);
    if (!Number.isFinite(joined) || !Number.isFinite(lastCommit)) throw new Error(`characters: ${handle} needs joined and lastCommit (Unix seconds)`);
    if (github !== undefined && (typeof github !== "string" || !/^[A-Za-z0-9-]{1,39}$/.test(github))) throw new Error(`characters: ${handle} bad github login ${github}`);
    if (display !== undefined && (typeof display !== "string" || !display.trim() || display.length > 39)) throw new Error(`characters: ${handle} bad display name ${display}`);
    byHandle.set(handle.toLowerCase(), character);
    // The login behind the handle resolves to the same character, so stats rows
    // keyed by login find their Ooga (activity join, jumbotron labels).
    if (github && github.toLowerCase() !== handle.toLowerCase()) {
      if (byHandle.has(github.toLowerCase())) throw new Error(`characters: ${handle} github login ${github} already taken`);
      byHandle.set(github.toLowerCase(), character);
    }
    list.push(character);
    // Join order is the roster order: digit keys, grid slots and the default pick.
    list.sort((a, b) => a.joined - b.joined || (a.handle < b.handle ? -1 : 1));
  };
  const get = (handle) => byHandle.get(String(handle).toLowerCase()) || null;
  // A character published from its owner's repository in place of the one this page was built with (character-live.js):
  // the same handle and owner, in the same roster place.
  const replace = (character) => {
    const old = get(character.handle);
    if (!old || old.handle !== character.handle || (old.github || old.handle).toLowerCase() !== (character.github || character.handle).toLowerCase())
      throw new Error(`characters: ${character.handle} cannot replace another character`);
    character.joined = old.joined; character.lastCommit = old.lastCommit;
    for (const [key, value] of byHandle) if (value === old) byHandle.set(key, character);
    const at = list.indexOf(old);
    if (at >= 0) list[at] = character;
    if (old.temporary) character.temporary = true;
    if (old.met) character.met = true;
    return old;
  };
  // A player this page has met whose Ooga its cast does not have (open joining, character-live.js): known by name, so a
  // character they published can take its place, and kept out of the roster. `unmeet` forgets one that has gone.
  const meet = (handle) => {
    if (get(handle) || !/^[A-Za-z0-9-]{1,39}$/.test(handle)) return false;
    byHandle.set(handle.toLowerCase(), { handle, joined: 1, lastCommit: 1, temporary: true, met: true });
    return true;
  };
  const unmeet = (handle) => { const c = get(handle); return !!(c && c.met) && byHandle.delete(String(handle).toLowerCase()); };
  // A character file's source hash (scripts/characters.mjs), which a bake made from it records: the island can make that
  // bake again from this file (character-baked.js `reproducible`) and dress it anew.
  const setSource = (handle, source, generated = false) => {
    const c = get(handle);
    if (!c || c.handle.toLowerCase() !== String(handle).toLowerCase()) return;
    c.source = source;
    if (generated) c.generated = true;
  };
  // A baked revision its owner published for a character this page has the code of (scripts/characters.mjs): shown in
  // its place, worn over that code where it was made from it.
  const publish = (published) => {
    const c = get(published.handle);
    if (!c || c.handle !== published.handle || (c.github || c.handle).toLowerCase() !== (published.github || published.handle).toLowerCase())
      throw new Error(`characters: ${published.handle} is published for a character this cast does not have`);
    c.baked = published.baked; c.digest = published.digest;
  };
  // External activity is keyed by current GitHub login, never by a permanent art handle.
  const ownedBy = (login) => { const c = get(login); return c && (c.github || c.handle).toLowerCase() === String(login).toLowerCase() ? c : null; };
  const displayOfLogin = (login) => { const c = ownedBy(login); return (c && (c.display || c.handle)) || String(login); };
  const all = () => list;
  // Called once before contributors/models are constructed. Validate the whole replacement before changing either
  // index; compiled custom characters keep their exact object and hooks from this page's approved baseline.
  let catalogApplied = false;
  const applyCatalog = (catalog, baseline) => {
    if (catalogApplied || !Array.isArray(baseline) || baseline.length !== list.length || !Array.isArray(catalog.entries)
      || catalog.entries.length > 128) throw new Error("Character catalog cannot replace this cast");
    const compiled = new Map(), used = new Set(), next = [], names = new Map();
    for (const entry of baseline) {
      const character = get(entry.identity.handle);
      if (compiled.has(entry.path) || !character || character.handle !== entry.identity.handle
        || (character.github || character.handle) !== entry.identity.github) throw new Error("Character catalog baseline differs from this page");
      compiled.set(entry.path, { entry, character });
    }
    for (const entry of catalog.entries) {
      const old = compiled.get(entry.path);
      if (old && (old.entry.identity.handle !== entry.identity.handle || old.entry.identity.github !== entry.identity.github))
        throw new Error("Character catalog changes a compiled identity");
      if (old) used.add(entry.path);
      let character = entry.row;
      if (entry.kind === "custom") {
        if (!old || old.entry.kind !== "custom" || old.entry.hash !== entry.hash || old.entry.blob !== entry.blob)
          throw new Error("Character catalog needs different custom code");
        character = old.character;
      } else if (old && old.entry.kind !== "data") throw new Error("Character catalog replaces custom code");
      else if (old?.character.generated && old.entry.hash === entry.hash) character = old.character;
      if (!character || character.handle !== entry.identity.handle || (character.github || character.handle) !== entry.identity.github)
        throw new Error("Character catalog has an invalid identity");
      for (const name of new Set([character.handle, character.github || character.handle].map((value) => value.toLowerCase()))) {
        if (names.has(name)) throw new Error("Character catalog has a duplicate owner");
        names.set(name, character);
      }
      next.push(character);
    }
    if (used.size !== compiled.size) throw new Error("Character catalog omits a compiled character");
    next.sort((a, b) => a.joined - b.joined || (a.handle < b.handle ? -1 : 1));
    byHandle.clear();
    for (const [name, character] of names) byHandle.set(name, character);
    list.splice(0, list.length, ...next);
    catalogApplied = true;
  };
  // The GitHub login an Ooga belongs to, in lower case: what code that singles out one Ooga compares.
  const ownerOf = (name) => { const c = get(name); return (c ? c.github || c.handle : String(name)).toLowerCase(); };
  // The name an Ooga's hashed looks come from: its first handle, so a renamed one looks as it did.
  const seedOf = (name) => BL.contributorIdentities.formerOf(ownerOf(name)) || name;
  // The one in-game name for a handle or login; unknown names pass through.
  const displayOf = (name) => { const c = get(name); return (c && (c.display || c.handle)) || String(name); };
  // An Ooga's traits, hashed from its name over the look its character file gives: the island's roster (contributors.js)
  // and Ooga Chat's 3D view build every Ooga from these. `display` is the name to show where its file gives none.
  const SKINS = ["#c98a5b", "#a9744c", "#8a5a3a", "#d9a06b", "#b58057"];
  // The sculpted defaults use the Studio's natural swatches. Authored looks keep their original fallbacks.
  const DEFAULT_SKINS = ["#f6d2b8", "#e8b48c", "#d9a06b", "#c98a5b", "#a9744c", "#8a5a3a", "#6b4226", "#4a2c17"];
  const IRIS_COLORS = ["#5a3a1e", "#8a6a2a", "#d08a20", "#3a9a48", "#3a6ad0", "#8b8279"];
  const HAIRS = ["#2b1b10", "#4a2c14", "#151312", "#5c4425", "#7a2e12"];
  const FURS = ["#d98a2e", "#cc7f28", "#c98936", "#e09a40", "#c27a24", "#d4913a"];
  // A character's look overrides the hashed skin, hair and fur and carries its
  // flags into the traits; its dress hooks go to models.buildCaveman.
  const traitsFor = (name, display = "", preview = false, local = false) => {
    const { fnv1a, mulberry32 } = BL.math, character = get(name), seed = seedOf(name);
    const look = character?.look || {};
    const slim = look.build === "slim";
    const rand = mulberry32(fnv1a(seed));
    const sculpted = !character?.baked && (character?.generated || character?.met || character?.studio || (!character && preview));
    // Signed-out players can have a local roster entry without a character file.
    // Keep the old range for scenery and authored characters.
    const defaultBuild = sculpted || (!character && local);
    const skins = sculpted ? DEFAULT_SKINS : SKINS;
    const skin = skins[Math.floor(rand() * skins.length)];
    // Either build's hashed hair is one of the same browns.
    const hashedHair = HAIRS[Math.floor(rand() * HAIRS.length)];
    const traits = {
      ...look,
      name,
      display: character?.display || display || name,
      slim,
      skin: look.skin || skin,
      hair: look.hair || hashedHair,
      fur: look.fur || FURS[Math.floor(rand() * FURS.length)],
      height: defaultBuild ? (slim ? 1 : 1.1) + rand() * 0.1 : 0.92 + rand() * 0.24,
      belly: (0.9 + rand() * 0.35) * (slim ? 0.8 : 1),
      rand: mulberry32(fnv1a(seed + "/body")),
      dress: character?.dress,
      // Stable across temporary sign-in, promotion to the roster and display name changes.
      stoneIdentity: sculpted ? "character:github:" + ownerOf(name) : null,
      // A baked character (character-baked.js) is shown from its data; its hooks are names only.
      baked: character?.baked,
      // The hash of the code it has (characters.mjs), against which a baked revision is `reproducible`.
      source: character?.source
    };
    // Draw the iris last so hair, hide and proportions keep their sequence.
    if (sculpted) traits.iris = IRIS_COLORS[Math.floor(rand() * IRIS_COLORS.length)];
    // An explicit stature replaces the hashed one after every draw, so the
    // other hashed traits keep their sequence.
    if (look.height) traits.height = look.height;
    return traits;
  };
  BL.characters = { add, replace, meet, unmeet, setSource, publish, get, ownedBy, all, displayOf, displayOfLogin, ownerOf, seedOf, applyCatalog, traitsFor };
})();
