// Characters published from their owners' own repositories (docs/character-repos.md), on a page whose Worker reads them
// (`/api/me`'s `characterRepos`). The page reads the cast list at startup and listens for changes from the island
// room (`net.subscribeCharacters`). A notice refreshes the handle's optional motion and pets even if the body digest stayed
// the same. It fetches missing revisions by digest. If a list or revision read fails,
// the page retries after each delay in RETRY_MS. A newer revision or withdrawal stops retries for the old file.
// The page runs the same validator as the Worker and never retries a failed character check. A valid revision
// replaces the registry entry until withdrawn. The page keeps its own code under the look (characters.js `publish`),
// so a character made from that code can be dressed again here. Bodies already shown follow on a scheduled equipment pass
// (equipment.js calls `refresh` for the visitor's own Ooga and every other player's, the crew for its own): rebuilt in
// place where the two builds have the same shape, else built anew where they stand (`outdated`), with a brief sparkle.
(() => {
  "use strict";
  const BL = window.BL;
  const LIST = "/api/characters/published", DIGEST = /^[a-f0-9]{64}$/;
  const original = new Map(), wanted = new Map(), bases = new WeakMap(), refused = new WeakMap();
  // Keep motion independent of geometry. A loop belongs only to the exact
  // body that passed validation with it, including every copy of that body.
  const motions = new WeakMap(), pets = new WeakMap(), requested = new Map(), loading = new Map();
  const applyRow = row => {
    if (typeof row?.handle !== "string" || !BL.characters.get(row.handle) || !DIGEST.test(row.digest)) return;
    requested.set(row.handle.toLowerCase(), row);
    want(row.handle, row.digest);
  };
  const bindExtras = (key, current) => {
    const row = requested.get(key);
    if (!current?.baked || !row || current.digest !== row.digest) return;
    if (Object.hasOwn(row, "pets")) {
      if (row.pets === null) pets.delete(current.baked);
      else if (row.pets !== pets.get(current.baked)?.text) {
        try {
          const choice = BL.equipmentWardrobe.repositoryPet(JSON.parse(row.pets));
          pets.set(current.baked, { text: row.pets, choice });
        } catch { /* Keep the last validated companion. */ }
      }
    }
    if (!Object.hasOwn(row, "movements")) return;
    if (row.movements == null) motions.delete(current.baked);
    else {
      let data;
      try { data = JSON.parse(row.movements); } catch { return; }
      if (BL.characterMovements.valid(data)) motions.set(current.baked, data);
    }
  };
  const listeners = new Set();
  // A read that failed (a slow start, a limit, a dropped connection) is tried again after each of these, then left.
  const RETRY_MS = [3000, 15000, 60000];
  let started = false;

  const fetchText = async (url, limit) => {
    const reply = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    return BL.characterBaked.readText(reply, limit);
  };

  // The page's own code of a character, with no revision over it; null where it has only a baked one.
  const codeOf = (own) => own && own.source ? { ...own, baked: undefined, digest: undefined } : null;
  // A revision as this page shows it: over its code where it has that, else on its own.
  // Its name, look and lines are the revision's own; its code stays the page's.
  const revision = (own, data, digest) => {
    if (!own.source) return { ...BL.characterBaked.entry(data, digest), handle: own.handle, github: own.github };
    const look = BL.characterBaked.visualLook(data);
    // These actions belong to reviewed island characters. Only a compatible
    // rig can show them. A recipe hash is a fitting hint, never a grant.
    const base = own.look;
    if (base?.maintainer) look.maintainer = true;
    if (base?.jetTank) look.jetTank = base.jetTank;
    if (base?.footRockets && data.parts.jetpack !== undefined) look.footRockets = true;
    if (base?.nunchaku && data.parts.chuk !== undefined) look.nunchaku = true;
    return { ...own, ...data.character, look, handle: own.handle, github: own.github, baked: data, digest };
  };
  // The registry back to the page's own character, or on to a published revision of it.
  const loads = BL.characterLoads, failed = new Map(), owners = new WeakMap();
  let staging = null;
  const show = (handle, character) => {
    const current = BL.characters.get(handle);
    if (!current || current === character) return;
    if (!original.has(handle.toLowerCase())) original.set(handle.toLowerCase(), current);
    BL.characters.replace(character);
    BL.models.forgetBaked(character.handle);
    // Its build made now, before any swap, so a body renewed from it on the next one is a clone (models.js caches it).
    // A revision that cannot be built is never shown: whoever it belongs to keeps the Ooga they had.
    if (character.baked) {
      const build = () => {
        try {
          staging = character.baked;
          const traits = (BL.contributors || BL.characters).traitsFor(handle);
          BL.models.templateFor(traits);
          return true;
        } catch {
          failed.set(handle, character.digest);
          return false;
        } finally { staging = null; }
      };
      if (!loads.admit(handle, character.baked, build)) {
        BL.characters.replace(current);
        BL.models.forgetBaked(handle);
        return;
      }
    } else loads.release(handle);
    for (const fn of listeners) fn(character.handle);
  };
  // Losing a cache slot does not withdraw a publication. Keep its digest
  // wanted so a later encounter can request it again.
  const retire = handle => {
    const own = original.get(handle.toLowerCase()) || BL.characters.get(handle);
    const { github, display, joined, lastCommit } = own;
    const fallback = codeOf(own) || (!own.baked ? own : { handle, github, display, joined, lastCommit, generated: true });
    show(handle, fallback);
    loads.release(handle);
  };
  // Mesh records can outlive their body. A small identity tag lets a renderer
  // drop exactly that revision without retaining its JSON or changing the
  // live scene graph during traversal. Context loss is the renderer's concern.
  const owner = (name, data) => {
    const c = BL.characters.get(name);
    if (c?.baked !== data) return null;
    let tag = owners.get(data);
    if (!tag) {
      tag = { handle: c.handle, digest: c.digest, failed: false };
      owners.set(data, tag);
    }
    return tag;
  };
  const failMesh = tag => {
    if (tag.failed) return;
    tag.failed = true;
    Promise.resolve().then(() => {
      const live = BL.characters.get(tag.handle);
      if (live?.baked && owners.get(live.baked) === tag) {
        failed.set(tag.handle, tag.digest);
        retire(tag.handle);
      }
    });
  };
  // A template built again after cache release can fail too. During staging
  // let show() roll back to the previous known-good body instead.
  const failBuild = traits => {
    if (staging === traits.baked) return false;
    const c = BL.characters.get(traits.name);
    if (!c || c.baked !== traits.baked) return false;
    failed.set(c.handle, c.digest);
    retire(c.handle);
    return true;
  };
  const revisit = handle => {
    const key = handle.toLowerCase(), digest = wanted.get(key);
    if (digest) want(handle, digest);
    else if (started && digest === undefined) ask(handle);
  };
  const hosted = (live, data, digest) => {
    if (failed.get(live.handle) === digest) return;
    show(live.handle, { ...live, baked: data, digest });
    bindExtras(live.handle.toLowerCase(), BL.characters.get(live.handle));
  };

  // Compare just the authored companion, including its legs and tail. Node and mesh numbers can shift when
  // the owner changes clothes. Compare the mesh strings directly, without decoding or serializing them again.
  const PET_FIELDS = ["verts", "colors", "index", "sizes", "emissive", "normals"];
  const petMeshes = (data) => {
    const root = data.parts.dog, family = new Set(), meshes = [];
    for (let i = root; i < data.nodes.length; i++) {
      const node = data.nodes[i];
      if (i !== root && !family.has(node.parent)) continue;
      family.add(i);
      if (node.geometry !== undefined) meshes.push(data.geometries[node.geometry]);
    }
    return meshes;
  };
  const changedPet = (before, after) => {
    if (!Number.isInteger(after.parts.dog)) return false;
    const b = petMeshes(after);
    if (!b.length) return false;
    if (!before.baked) return !BL.models.templateFor((BL.contributors || BL.characters).traitsFor(before.handle)).parts.dog;
    if (!Number.isInteger(before.baked.parts.dog)) return true;
    const a = petMeshes(before.baked);
    return a.length !== b.length || a.some((mesh, i) => PET_FIELDS.some((key) => mesh[key] !== b[i][key]));
  };

  const want = async (handle, digest, live = false, tries = 0) => {
    const key = String(handle).toLowerCase(), current = BL.characters.get(key);
    if (!current || (digest !== null && !DIGEST.test(digest))) return;
    BL.characterLoads.cancel(current.handle, digest);
    if (wanted.get(key) !== digest) loading.delete(key);
    wanted.set(key, digest);
    if (digest === null) {
      loads.release(current.handle);
      requested.delete(key);
      if (current.baked) { motions.delete(current.baked); pets.delete(current.baked); }
      const own = original.get(key) || current;
      if (current.baked) show(current.handle, codeOf(own) || own);
      return;
    }
    if (current.digest === digest) return bindExtras(key, current);
    if (failed.get(current.handle) === digest) return;
    // The handle list can arrive before a room notice's larger body file.
    // Share the load, including with a Studio save awaiting the same body.
    if (loading.has(key)) return loading.get(key);
    const task = load(key, current, handle, digest, live, tries);
    loading.set(key, task);
    try { return await task; }
    finally { if (loading.get(key) === task) loading.delete(key); }
  };
  const load = async (key, current, handle, digest, live, tries) => {
    const own = original.get(key), follow = live && BL.equipment?.onPetPublication?.(current);
    const publish = (next) => {
      const reset = follow && changedPet(current, next.baked);
      show(current.handle, next);
      if (BL.characters.get(key) !== next) return;
      // Studio saves and polling can show a revision without a room notice.
      if (started && requested.get(key)?.digest !== digest) ask(key);
      else bindExtras(key, next);
      if (reset && !pets.has(next.baked)) {
        // A room notice carries only a digest. Never erase the account fallback
        // while the collection for a newly published body is still in flight.
        if (requested.get(key)?.digest === digest) return followAccountPet(next, follow);
        return follow();
      }
    };
    if (own && own.digest === digest) return publish(own);
    let data;
    try { data = await BL.characterLoads.request(`${LIST}/pack/${digest}`, `${LIST}/json/${digest}`, own || current, digest); }
    catch {
      // Only while it is still the newest word for this handle.
      if (tries < RETRY_MS.length) setTimeout(() => { if (wanted.get(key) === digest) want(handle, digest, live, tries + 1); }, RETRY_MS[tries]);
      return;
    }
    // Recheck after the asynchronous digest comparison, including withdrawals.
    if (!data || wanted.get(key) !== digest || BL.characters.get(key)?.digest === digest) return;
    return publish(revision(own || current, data, digest));
  };

  const followAccountPet = async (next, follow) => {
    try {
      const status = JSON.parse(await fetchText("/api/characters/repo", 64 * 1024));
      const row = status.characters.find(r => r.handle === next.handle);
      if (row?.digest === next.digest && !row.pets && BL.net.ownCharacter() === next) return follow();
    } catch { /* Unknown authority. Keep the account choice. */ }
  };

  const read = async (tries = 0) => {
    try {
      const list = JSON.parse(await fetchText(LIST + "?movements=1", 640 * 1024));
      // A late, cached startup list must not supersede a room notice received while it was in flight.
      if (list && Array.isArray(list.characters)) for (const row of list.characters.slice(0, 256)) {
        if (row && typeof row.handle === "string" && !wanted.has(row.handle.toLowerCase())) applyRow(row);
      }
    } catch {
      // The page keeps what it was built with meanwhile.
      if (tries < RETRY_MS.length) setTimeout(read, RETRY_MS[tries], tries + 1);
    }
  };

  // The players met who are not in the cast, however many the island has: each is asked for by name as its body is built
  // (remote-players.js), those of one moment in one request, and the room tells of changes after. Past MET_KEEP, the ones
  // no longer here are forgotten, with what they published.
  const ASK_MS = 50, ASK_MAX = 40, MET_KEEP = 96;
  const met = new Set(), asking = new Set();
  const flush = async () => {
    const handles = [...asking].slice(0, ASK_MAX);
    for (const h of handles) asking.delete(h);
    if (asking.size) setTimeout(flush, ASK_MS);
    const before = handles.map(h => requested.get(h));
    const prior = handles.map(h => wanted.get(h));
    try {
      const list = JSON.parse(await fetchText(`${LIST}?handles=${handles.map(encodeURIComponent).join(",")}&movements=1`, 128 * 1024));
      const rows = new Map(list.characters.map((row) => [row.handle.toLowerCase(), row]));
      // A room notice that came meanwhile is newer than this answer.
      handles.forEach((h, i) => {
        if (requested.get(h) !== before[i] || wanted.get(h) !== prior[i]) return;
        const row = rows.get(h);
        if (row) applyRow(row);
        else want(h, null);
      });
    } catch { /* Their default Ooga stands; asked again when next met. */ }
  };
  const ask = (handle) => {
    if (!asking.size) setTimeout(flush, ASK_MS);
    asking.add(handle.toLowerCase());
  };
  const meet = (handle) => {
    if (!started) return;
    const key = String(handle).toLowerCase();
    if (BL.characters.meet(handle)) met.add(key);
    else if (!met.has(key)) return;
    ask(key);
    if (met.size <= MET_KEEP) return;
    const here = new Set([key]);
    for (const rec of BL.net.remotes.values()) if (rec.bodyName) here.add(rec.bodyName.toLowerCase());
    for (const gone of met) if (!here.has(gone)) {
      const name = BL.characters.get(gone).handle;
      loads.forget(name); failed.delete(name);
      asking.delete(gone);
      BL.models.forgetCharacter(name);
      BL.characters.unmeet(gone);
      met.delete(gone); loading.delete(gone); requested.delete(gone); wanted.delete(gone); original.delete(gone);
    }
  };

  // A shown body whose character has changed since it was built: rebuilt in place from the new revision, whatever it
  // wore taken off first (equipment.js puts it back on: true says so). Cheap when nothing changed (one lookup), so it
  // runs on every equipment pass.
  const refresh = (cave, scheduled = false) => {
    const traits = cave && cave.traits, name = traits && traits.name;
    // The hosted build can deliver a baked look before, or without, a live service.
    if (!name) return false;
    const character = BL.characters.get(name);
    if (!character || (character.baked || null) === (traits.baked || null) || refused.get(cave) === character) return false;
    if (scheduled && !loads.rebuild()) return false;
    try { return rebuild(cave, traits, character); }
    catch (error) {
      if (!character.baked || !failBuild({ name, baked: character.baked })) throw error;
      // A partway swap needs a new rig, even if the prior body was stock.
      refused.set(cave, BL.characters.get(name));
      return true;
    }
  };
  const rebuild = (cave, traits, character) => {
    const name = traits.name;
    if (BL.characterWardrobe && !BL.characterWardrobe.reset(cave)) { refused.set(cave, character); return false; }
    const fresh = (BL.contributors || BL.characters).traitsFor(name), target = BL.models.templateFor(fresh);
    if (BL.characters.get(name) !== character) return false;
    const base = bases.get(cave) || cave.template, hat = BL.characterEquipment?.detach(cave);
    const done = BL.characterWardrobe.rebuild(cave, base, target);
    if (hat) BL.characterEquipment.apply(cave, hat.selection, hat.size);
    if (!done) { refused.set(cave, character); return true; }
    bases.set(cave, base);
    // At the height the revision was drawn at (a worn height), which the swap has already stood it on.
    cave.traits = { ...fresh, display: traits.display, height: target.traits.height, slim: target.traits.slim };
    BL.crew?.refreshBody(cave);
    return true;
  };

  // A shown body that an in-place rebuild could not take to its character's newest revision (one with parts the old
  // build lacks, or lacks parts it had: a hat drawn on, a pet): its holder builds the body anew where it stands
  // (remote-players.js `renew`, crew.js `renewBody`). False until `refresh` has tried it.
  const outdated = (cave) => {
    const name = cave && cave.traits && cave.traits.name, character = name && BL.characters.get(name);
    return !!character && refused.get(cave) === character;
  };
  // A brief rise of sparks over a body built anew in front of others, so the change reads as one; none under reduced
  // motion. `fx` is the scene's own particle pool, which caps it.
  let sparks = null;
  const sparkle = (fx, cave) => {
    if (!fx || !cave || !cave.root.visible) return;
    try { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch { /* Shown. */ }
    sparks ||= ["#fff6d8", "#f5c542", "#9fe7ff"].map((c) => BL.models.particleGeometry(c, 0.05, 1));
    const p = cave.root.position, h = (cave.visualHeight ?? cave.bodyHeight) || cave.traits.height || 1, base = p.y - (cave.baseY || 0);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2 + Math.random() * 0.3, r = 0.25 + Math.random() * 0.2, y = base + h * (0.1 + Math.random() * 0.85);
      fx.spawnParticle(sparks[i % sparks.length], p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r, Math.cos(a) * 0.3, 0.6 + Math.random() * 0.6, Math.sin(a) * 0.3, 0.7 + Math.random() * 0.4, 4, 0, -Infinity);
    }
  };

  // The equipment API has revisions but no save time. Remember which publication this browser
  // actually saw with this exact choice. A first visit or a different save only establishes a baseline.
  const PET_KEY = "ooga-pet-publication";
  let observed, check = 0, connected = false;
  const observePet = async ({ record, busy }) => {
    if (busy || observed === record) return;
    observed = record;
    const ticket = ++check, owner = BL.net.ownCharacter();
    const follow = owner && BL.equipment.onPetPublication(owner);
    if (!follow) return;
    try {
      const { sha256 } = BL.characterCatalogSchema;
      const choice = await sha256(JSON.stringify([BL.net.state.me.id, owner.handle, record.revision, record.wardrobe.pet]));
      // The public list can still be cached from before the save. Only the owner's uncached status
      // establishes order. A newer room notice or equipment change cancels this read.
      const status = JSON.parse(await fetchText("/api/characters/repo", 64 * 1024));
      if (ticket !== check || !Array.isArray(status.characters)) return;
      const row = status.characters.find((r) => r.handle === owner.handle);
      if (!row || row.pets || !DIGEST.test(row.digest) || !Number.isSafeInteger(row.publishedAt) || row.publishedAt <= 0) return;
      await want(owner.handle, row.digest);
      const current = BL.net.ownCharacter();
      if (ticket !== check || current?.digest !== row.digest || !current.baked) return;
      // A mesh can be shared by many nodes. Hash its bytes only once, preserving the order of references.
      const meshes = petMeshes(current.baked), unique = [...new Set(meshes)];
      const fields = unique.map((mesh) => PET_FIELDS.map((key) => mesh[key]));
      const pet = meshes.length ? await sha256(JSON.stringify([fields, meshes.map((m) => unique.indexOf(m))])) : null;
      if (ticket !== check || BL.net.ownCharacter() !== current) return;
      let prior;
      try { prior = JSON.parse(localStorage.getItem(PET_KEY)); } catch { /* No usable observation. */ }
      if (prior?.choice === choice && Number.isSafeInteger(prior.at) && prior.at > 0 && DIGEST.test(prior.digest)
        && (prior.pet === null || DIGEST.test(prior.pet))) {
        if (row.publishedAt < prior.at) return;
        if (row.publishedAt > prior.at && prior.digest !== row.digest && pet && prior.pet !== pet) return await follow();
      }
      localStorage.setItem(PET_KEY, JSON.stringify({ choice, at: row.publishedAt, digest: row.digest, pet }));
    } catch { /* Without reliable history keep the saved choice. Try again on refresh or reconnect. */ }
  };

  const start = () => {
    if (started) return;
    started = true;
    read();
    const own = BL.net.ownCharacter();
    if (own && own.temporary) ask(own.handle);
    BL.net.subscribeCharacters((list) => {
      for (const row of list.slice(0, 8)) if (row && typeof row.handle === "string") {
        if (row.handle === BL.net.ownCharacter()?.handle) check++;
        if (!BL.characters.get(row.handle)) continue;
        requested.set(row.handle.toLowerCase(), row);
        want(row.handle, row.digest, true);
        if (row.digest) ask(row.handle);
      }
    });
    if (BL.equipment) {
      BL.equipment.subscribe(observePet);
      observePet(BL.equipment.state);
    }
  };
  BL.net?.subscribe((net) => {
    if (net.characterRepos) start();
    if (connected && net.room !== "live") observed = null;
    if (started && !connected && net.room === "live") {
      // A motion or companion edit can leave the character digest unchanged.
      for (const [name, digest] of wanted) if (digest) ask(name);
      // What a newcomer published while the room was out of reach was told to nobody.
      const own = BL.net.ownCharacter();
      if (own && own.temporary) ask(own.handle);
      if (BL.equipment) observePet(BL.equipment.state);
    }
    connected = net.room === "live";
  });
  // `subscribe(fn)` hears each handle whose revision this page shows anew (the studio redraws its Ooga).
  // `forget` drops what `refresh` kept of a body its holder has built anew in place (crew.js `renewBody`).
  const accepts = (handle, digest) => {
    const key = String(handle).toLowerCase();
    return !wanted.has(key) || wanted.get(key) === digest;
  };
  const retryDeferred = (handle, digest) => {
    const key = String(handle).toLowerCase();
    if (wanted.get(key) === digest) return want(handle, digest);
    // No publication notice yet: check the list, don't let a stale build's digest outrank it.
    if (!wanted.has(key)) return read();
  };
  BL.characterLive = { start, meet, hosted, retire, revisit, owner, failMesh, failBuild, pet: baked => pets.get(baked)?.choice, movements: baked => motions.get(baked), refresh, want, accepts, retryDeferred, outdated, sparkle, notify: (handle) => { for (const fn of listeners) fn(handle); }, forget: (cave) => { bases.delete(cave); refused.delete(cave); }, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }, get started() { return started; } };
})();
