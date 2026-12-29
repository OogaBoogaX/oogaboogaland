// A first visit frames the actual island. The pilot still owns the eye
// and the visitor's feet. Every frame starts with the pilot's fresh pose.
(() => {
  "use strict";
  const BL = window.BL;
  const KEY = "ooga-island-arrival";
  const opening = (params, debug) => {
    if (params.has("arrival")) return params.get("arrival") === "1";
    if (debug || params.has("view") || params.has("scene") || params.has("signin") || BL.visitSpot.resume()) return false;
    try { return !localStorage.getItem(KEY) && !localStorage.getItem("ooga-tess-tour"); }
    catch { return true; }
  };
  const create = (world, params, debug, reduced) => {
    const intro = document.getElementById("island-arrival"), route = document.getElementById("arrival-route");
    const skip = document.getElementById("arrival-skip"), guide = document.getElementById("arrival-guide");
    const fly = document.getElementById("arrival-fly");
    const listeners = new AbortController(), options = { signal: listeners.signal, capture: true };
    let pending = opening(params, debug), flying = false, shown = false, begin = -1;
    const foreground = [];
    const clearView = () => {
      delete document.body.dataset.landfall;
      for (const node of foreground) BL.scene.hideFromCamera(node, foreground, false);
      foreground.length = 0;
    };
    const stop = () => {
      if (flying) clearView();
      pending = flying = shown = false;
      route.hidden = intro.hidden = true;
      listeners.abort();
    };
    const land = () => {
      if (!flying) return;
      flying = false; intro.hidden = true;
      if (begin < 0) begin = performance.now();
      clearView();
      route.hidden = false;
      if (document.activeElement === skip) guide.focus({preventScroll:true});
    };
    const interrupt = e => {
      if (!shown || e.key === "Tab") return;
      if (e.target instanceof Node && (intro.contains(e.target) || route.contains(e.target))) {
        if (e.key === "Enter" || e.key === " ") e.stopPropagation();
        return;
      }
      stop();
    };
    const offer = clouds => {
      route.hidden = false;
      const motionChanged = () => { fly.hidden = reduced.matches || begin >= 0 || flying; };
      motionChanged();
      reduced.addEventListener("change", motionChanged, options);
      fly.addEventListener("click", () => {
        if (!shown || flying || begin >= 0 || reduced.matches) return;
        flying = true;
        fly.hidden = true;
        // High clouds on the near arc can fill the frame. Leave their shared flight untouched.
        for (const cloud of clouds) {
          const node = cloud.node, p = node.position;
          if (cloud.baseY > 0 && p.z + .42*p.x > 18) {
            foreground.push(node); BL.scene.hideFromCamera(node, foreground, true);
          }
        }
        route.hidden = true;
        document.body.dataset.landfall = "";
        intro.hidden = false;
        skip.focus({preventScroll:true});
      }, options);
      shown = true;
      if (!debug) try { localStorage.setItem(KEY, "1"); } catch { /* private window */ }
      window.addEventListener("keydown", interrupt, options);
      window.addEventListener("wheel", interrupt, options);
      window.addEventListener("pointerdown", interrupt, options);
      window.addEventListener("blur", e => { if (e.target === window) stop(); }, options);
      skip.addEventListener("click", land, options);
      document.getElementById("arrival-roam").addEventListener("click", stop, options);
      guide.addEventListener("click", () => {
        if (!BL.destinationMap.guide("mempool", () => {
          BL.hud.toast("Yes. The lake shows how much is waiting. The sky shows how fast new transactions arrive.");
        })) BL.destinationMap.open();
        else world.tessGreeted = true;
        stop();
      }, options);
    };
    const view = (camera, pilot, now, ready, clouds) => {
      if (!pending && !shown) return;
      if (pending) {
        if (!ready) return;
        pending = false;
        if (!pilot.player || Math.hypot(camera.target.x, camera.target.z) > 14 || pilot.closeMix > .01) return;
        offer(clouds);
      }
      if (pilot.controls.moving()) { stop(); return; }
      if (!flying) return;
      if (begin < 0) begin = now;
      const t = Math.min(1, (now-begin)/5800);
      if (t >= 1 || reduced.matches) { land(); return; }
      // A sweeping arc above the sea, then a steep glide over the palm
      // canopy. Both velocity and acceleration settle to zero at handoff.
      const u = 1-t, a = .82*u*u, far = u*u*u*(1+2*t);
      const p = camera.position, q = camera.target;
      p.x += Math.sin(a)*121*far;
      p.z += Math.cos(a)*121*far;
      p.y += 62*far + 106*t*u*u;
      q.x += 6*far;
      q.y += 5*far;
      q.z -= 6*far;
    };
    return { view, stop, get active() { return pending || flying || shown; } };
  };
  BL.islandArrival = { create };
})();
