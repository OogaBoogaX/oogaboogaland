// The address follows the visitor, so a shared link, a reload and Back and Forward all land where they
// point. Routes come from `routes.js`; a route to a `place` reaches its scene as `ctx.place` on arrival.
// Every scene change is its own history entry carrying the scene, so Back and Forward return to the last
// scene even when two share an address. Served at a directory (oogabooga.land/oogarally, `npm run serve`)
// the address is a path; from disk or as a named file, where a path would name a missing file, it is a
// hash (oogaboogaland.html#/oogarally).
// The address also follows the zone the visitor stands in (`follow`, from the director each frame): a route names the
// zones it stands for (`zone` in routes.js), and walking into another zone of the same scene replaces the address with
// that zone's route, in place, so walking to and fro never piles up history and Back still steps a scene at a time.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const SERVED = location.protocol !== "file:" && !/\.[^/]*$/.test(location.pathname);
  // `scenes` is read after the director has dropped the closed `wip` games, so their routes land home.
  const create = (scenes, routes, go) => {
    const byPath = new Map();
    for (const entry of routes.list) {
      if (byPath.has(entry.path)) throw new Error(`Route "${entry.path}" is listed twice`);
      if (scenes[entry.scene]) byPath.set(entry.path, { place: null, ...entry });
    }
    const HOME = byPath.get("");
    const zonesOf = (entry) => entry.zone === undefined ? [] : Array.isArray(entry.zone) ? entry.zone : [entry.zone];
    // A scene's zone route: the first listed for it, so a zone's own route comes before places that also stand in it.
    const byZone = new Map();
    for (const entry of byPath.values()) for (const zone of zonesOf(entry)) {
      const key = `${entry.scene} ${zone}`;
      if (!byZone.has(key)) byZone.set(key, entry);
    }
    const routeOf = (scene, place) => {
      for (const entry of byPath.values()) if (entry.scene === scene && entry.place === place) return entry;
      return place ? routeOf(scene, null) : { ...HOME, scene };
    };
    // The route the address asks for, or null at the bare address so `?scene=` still decides; `#/` is home,
    // so a hash left by a trip home outranks the `?scene=` a disk page cannot drop. An unknown path or a
    // closed game lands home.
    const pathOf = raw => raw.replace(/^[#/]+|\/+$/g, "").toLowerCase();
    // Also accept zone hashes on hosted pages. Leave other fragments (suite invitations, chat) to their owners.
    const hashRoute = () => {
      if (!location.hash) return null;
      return byPath.get(pathOf(location.hash)) || (SERVED ? null : HOME);
    };
    const current = () => {
      const hashed = hashRoute();
      if (hashed || !SERVED) return hashed;
      const path = pathOf(location.pathname);
      return path ? byPath.get(path) || HOME : null;
    };
    // A served route replaces `?scene=` in the address, or a reload after leaving a game would open it again.
    const urlOf = (entry) => {
      if (!SERVED) return `#/${entry.path}`;
      const params = new URLSearchParams(location.search);
      params.delete("scene");
      const query = params.toString();
      return `/${entry.path}${query ? `?${query}` : ""}`;
    };
    let at = HOME, popped = false, queued = null, zoneAt = null;
    // Called by the director on every arrival. Boot tidies the address in place, leaving a bare landing
    // (`/?scene=dsb`) as it came; a Back or Forward arrival finds its entry already there; any other
    // arrival pushes a new one.
    const arrive = (scene, place, boot) => {
      const entry = at = routeOf(scene, place);
      zoneAt = null;
      document.title = routes.title(entry);
      const state = { scene, place: entry.place };
      if (popped) popped = false;
      else if (boot) history.replaceState(state, "", entry.path || current() ? urlOf(entry) : location.href);
      else history.pushState(state, "", urlOf(entry));
    };
    // Closing a place's popup leaves its scene in place and makes a reload stay there.
    const dismissPlace = (scene, place) => {
      if (at.scene !== scene || at.place !== place) return;
      at = routeOf(scene, null);
      document.title = routes.title(at);
      history.replaceState({ scene, place: at.place }, "", urlOf(at));
    };
    // The visitor's zone in the scene they are in, read every frame: a change into a zone the current route does not
    // stand for replaces the address with that zone's route in the same scene and returns it; anything else (no change,
    // a zone the route covers, the land between, a zone with no route) leaves the address and returns null. A place
    // that stands in a zone (EntropyLab's mouth on the island) keeps its address until the visitor leaves that zone.
    // A zone with no route of its own goes by its land's (zone-map.js `groupOf`): Valhodl's areas by its yard or halls.
    const follow = (scene, zone) => {
      if (zone === zoneAt) return null;
      zoneAt = zone;
      if (scene !== at.scene) return null;
      const zones = zonesOf(at);
      if (zones.includes(zone)) return null;
      let entry = byZone.get(`${scene} ${zone}`);
      if (!entry && BL.zoneMap) {
        const land = BL.zoneMap.groupOf(zone);
        if (land === zone || zones.includes(land)) return null;
        entry = byZone.get(`${scene} ${land}`);
      }
      if (!entry || entry === at) return null;
      at = entry;
      document.title = routes.title(entry);
      history.replaceState({ scene, place: entry.place }, "", urlOf(entry));
      return entry;
    };
    // Back and Forward travel through `go`, so they fade and keep the leave contract like any other trip.
    // A history step to another place within this scene boots there again.
    // If another trip is still building, take the last requested entry once that trip settles.
    const travel = (want) => {
      if (want.scene !== at.scene) return go(want.scene, want.place);
      if (want.place !== at.place) location.reload();
      return false;
    };
    const onPop = (e) => {
      // A manual hash edit can fire both events. Only our stamped history entries travel through go.
      if (!e.state) return;
      const want = e.state;
      // Until arrive runs, at still names the departure. Forward can already be asking to go back there.
      if (popped) { queued = want; return; }
      queued = null;
      popped = travel(want);
      if (!popped && want.scene !== at.scene) queued = want;
    };
    const settled = () => {
      if (!queued) return;
      const want = queued;
      queued = null;
      // An ordinary trip may have pushed its own entry in the meantime. Reuse the requested one if still current.
      if (travel(want)) popped = history.state?.scene === want.scene && history.state.place === want.place;
      else if (want.scene !== at.scene) queued = want;
    };
    // An edited address starts at the destination's own entrance, even between places in one scene.
    // Boot as a fresh link so a portal handoff or the previous zone's saved feet cannot override it.
    const onHash = () => {
      if (history.state) return;
      const entry = hashRoute();
      if (SERVED && !entry) return;
      if (SERVED || !entry && location.search) history.replaceState(null, "", urlOf(entry || HOME));
      location.reload();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onHash);
    const dispose = () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onHash);
    };
    // A Back or Forward whose scene could not be prepared stays where it is, and so does the address.
    const abandon = () => {
      if (!popped) return;
      popped = false;
      history.replaceState({ scene: at.scene, place: at.place }, "", urlOf(at));
    };
    return { current, arrive, follow, dismissPlace, abandon, settled, dispose };
  };
  BL.router = { create, served: SERVED };
})();
