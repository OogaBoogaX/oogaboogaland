// Voluntary one-presenter classroom. The local preview mirrors the same controls
// between same-origin windows. Participants keep their own orbit and answers.
(() => {
  "use strict";
  const BL = window.BL;
  const create = (find, read, follow, signal, ended) => {
    const panel = find("class-panel"), status = find("class-status");
    const lead = find("lead"), join = find("join"), leave = find("leave"), badge = find("class");
    const opts = { signal };
    let role = "", channel, pending = 0, timeout = 0, last = 0, releaseLock;
    const state = (value, text) => {
      role = value;
      clearTimeout(timeout);
      lead.hidden = join.hidden = !!role;
      leave.hidden = !role;
      badge.textContent = role === "leading" ? "Leading" : role === "following" ? "Following" : "Class";
      status.textContent = text || "Local practice · In a second window of this browser, enter Room 9 and choose Follow.";
      find("ask").hidden = role !== "leading";
      find("stage").classList.toggle("following", role === "following");
      find("story").hidden = !!role;
    };
    const show = () => {
      if (panel.hidden && !role) state("");
      panel.hidden = !panel.hidden;
      badge.setAttribute("aria-expanded", String(!panel.hidden));
    };
    const stop = (text = "") => {
      clearTimeout(pending); pending = 0;
      if (channel) {
        if (role === "leading") channel.postMessage({ op: "ended" });
        channel.onmessage = null; channel.close(); channel = null;
      }
      if (releaseLock) { releaseLock(); releaseLock = null; }
      const refresh = !!role;
      state("", text);
      if (refresh) ended();
    };
    const send = () => {
      pending = 0;
      if (role !== "leading") return;
      last = performance.now();
      channel.postMessage({ op: "show", at: Date.now(), a: read() });
    };
    const changed = () => {
      if (role !== "leading" || pending) return;
      const delay = 145 + last - performance.now();
      if (delay > 0) pending = setTimeout(send, delay);
      else send();
    };
    const hear = ({ data }) => {
      if (data?.op === "follow") { changed(); return; }
      if (role !== "waiting" && role !== "following") return;
      if (data?.op === "ended") { stop("Presentation ended."); return; }
      if (data?.op !== "show" || !BL.timechainRules.valid(data.a) || !Number.isSafeInteger(data.at)) return;
      if (role === "waiting") {
        state("following", "You’re following the presenter. Drag to orbit. Your answers stay on this device.");
        if (!panel.hidden) show();
      }
      follow(data.a, data.at, Date.now);
    };
    const start = leading => {
      if (role) return;
      if (!window.BroadcastChannel || !navigator.locks) return stop("Local sharing needs a browser with tab sharing on HTTPS or localhost.");
      try { channel = new BroadcastChannel("ooga-sphere-v1"); }
      catch { return stop("This browser blocked sharing between windows."); }
      channel.onmessage = hear;
      state(leading ? "starting" : "waiting", "Connecting…");
      timeout = setTimeout(() => stop("No response. Check that the presenter is in this room."), 3500);
      if (!leading) { channel.postMessage({ op: "follow" }); return; }
      // A lock request can settle after Leave and even after the next Present.
      const session = channel;
      navigator.locks.request("ooga-sphere-leader", { ifAvailable: true }, lock => {
        if (channel !== session) return;
        if (!lock) return stop("A presenter is active. Choose Follow.");
        state("leading", "You control the projection. Drag a point or ask for a prediction. Everyone keeps their own camera.");
        changed();
        return new Promise(resolve => { releaseLock = resolve; });
      }).catch(() => { if (channel === session) stop("Presentation unavailable."); });
    };
    badge.addEventListener("click", show, opts);
    find("dismiss").addEventListener("click", show, opts);
    lead.addEventListener("click", () => start(true), opts);
    join.addEventListener("click", () => start(false), opts);
    leave.addEventListener("click", () => stop(), opts);
    window.addEventListener("pagehide", () => stop(), opts);
    state("");
    return { get active() { return !!role; }, get following() { return role === "following"; }, get leading() { return role === "leading"; },
      changed, hide() { if (!panel.hidden) show(); }, stop, dispose() { stop(); } };
  };
  BL.timechainClass = { create };
})();
