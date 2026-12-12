// Voluntary one-presenter classroom. The local preview mirrors the same controls
// between same-origin windows. Participants keep their own orbit and answers.
(() => {
  "use strict";
  const BL = window.BL;
  const create = (find, read, follow, signal, ended) => {
    const net = BL.net, panel = find("class-panel"), status = find("class-status");
    const lead = find("lead"), join = find("join"), leave = find("leave"), badge = find("class");
    const opts = { signal };
    let role = "", channel, local = false, pending = 0, timeout = 0, last = 0, releaseLock;
    const now = () => local ? Date.now() : net.serverNow();
    const state = (value, text) => {
      role = value;
      clearTimeout(timeout);
      lead.hidden = join.hidden = !!role;
      leave.hidden = !role;
      badge.textContent = role === "leading" ? "Leading" : role === "following" ? "Following" : "Class";
      status.textContent = text || (net.sendCurve && net.state.room === "live" ? "Share the projection with signed-in visitors in this island room."
        : "Local practice · In a second window of this browser, enter Room 9 and choose Follow.");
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
      if (role && !local) net.sendCurve("leave");
      if (channel) {
        if (role === "leading") channel.postMessage({ op: "ended" });
        channel.close(); channel = null;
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
      const a = read();
      if (local) channel.postMessage({ op: "show", at: now(), a });
      else net.sendCurve("set", a);
    };
    const changed = () => {
      if (role !== "leading" || pending) return;
      const delay = 145 + last - performance.now();
      if (delay > 0) pending = setTimeout(send, delay);
      else send();
    };
    const hear = msg => {
      if (!role || !msg) return;
      if (msg.op === "leading" && role === "starting") {
        state("leading", "You control the projection. Drag a point or ask for a prediction. Everyone keeps their own camera.");
        changed();
      } else if (msg.op === "show" && (role === "waiting" || role === "following") &&
          BL.timechainRules.valid(msg.a) && Number.isSafeInteger(msg.at)) {
        if (role === "waiting") {
          state("following", "You’re following the presenter. Drag to orbit. Your answers stay on this device.");
          if (!panel.hidden) show();
        }
        follow(msg.a, msg.at, now);
      } else if (msg.op === "ended" || msg.op === "absent" || msg.op === "busy") {
        stop(msg.op === "busy" ? "A presenter is active. Choose Follow." : msg.op === "absent" ? "No presenter yet. Choose Present to start." : "Presentation ended.");
      }
    };
    const start = leading => {
      if (role) return;
      local = !net.sendCurve || net.state.room !== "live";
      state(leading ? "starting" : "waiting", "Connecting…");
      timeout = setTimeout(() => stop("No response. Check that the presenter is in this room."), 3500);
      if (!local) { net.sendCurve(leading ? "lead" : "follow", leading ? read() : undefined); return; }
      if (!window.BroadcastChannel || !navigator.locks) return stop("Local sharing needs a browser with tab sharing on localhost.");
      channel = new BroadcastChannel("ooga-sphere-v1");
      channel.onmessage = ({ data }) => {
        if (data?.op === "follow") changed();
        else if (data?.op === "show" || data?.op === "ended") hear(data);
      };
      if (!leading) { channel.postMessage({ op: "follow" }); return; }
      navigator.locks.request("ooga-sphere-leader", { ifAvailable: true }, lock => {
        if (role !== "starting" || !local) return;
        if (!lock) return stop("A presenter is active. Choose Follow.");
        hear({ op: "leading" });
        return new Promise(resolve => { releaseLock = resolve; });
      }).catch(() => stop("Presentation unavailable."));
    };
    const unlisten = net.subscribeCurve?.(msg => { if (!local) hear(msg); }) || (() => {});
    const unwatch = net.subscribe(s => { if (!local && role && s.room !== "live") stop("Connection lost."); });
    badge.addEventListener("click", show, opts);
    find("dismiss").addEventListener("click", show, opts);
    lead.addEventListener("click", () => start(true), opts);
    join.addEventListener("click", () => start(false), opts);
    leave.addEventListener("click", () => stop(), opts);
    window.addEventListener("pagehide", () => stop(), opts);
    document.addEventListener("visibilitychange", () => {
      if (!local && role && document.hidden) stop("You left the live presentation.");
    }, opts);
    state("");
    return { get active() { return !!role; }, get following() { return role === "following"; }, get leading() { return role === "leading"; },
      changed, hide() { if (!panel.hidden) show(); }, stop, dispose() { stop(); unlisten(); unwatch(); } };
  };
  BL.timechainClass = { create };
})();
