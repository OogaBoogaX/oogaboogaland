// The Lecture Hall's screen share, the page's side (#719; worker/src/room-share.js, docs/lecture-screen-share.md). The
// room says who presents in the hall (net.js `subscribeShare`); this module makes the page match it, one change at a time.
// A presenter's page asks the browser for a tab or window (`present`, which must run inside the Present press: the
// browser's own capture prompt always decides) and publishes it on a session of its own, as voice.js publishes the
// microphone: the page offers, the SFU answers, and only once the connection is up does the room announce the share.
// Every other page in the hall pulls it on a receive session of its own (the SFU offers, the page answers), into one
// muted video element the hall paints from (`frame`) and, when the presenter's browser shared the tab's sound, one audio
// element. Nothing here touches the visitor's voice sessions, so voice carries on beside it. The browser's own "Stop
// sharing" ends it as Stop presenting does; leaving the hall, a moderator's stop, a lost connection or the room's word
// that it ended tears everything down (`dispose` on leaving). `state` is what the hall shows: who presents (`id`,
// `name`), whether this page presents (`mine`), is on its way to (`starting`), or receives (`watching`, `ready` once
// frames arrive), whether it has sound (`audio`), and what this page may do (`may`). `onChange` hears every change, and
// `onEnded(why, mine)` a share ending.
(() => {
  "use strict";
  const BL = window.BL;
  const ICE = { iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], bundlePolicy: "max-bundle" };
  const CONNECT_MS = 10000, GATHER_MS = 1500;
  // A screen of text reads best kept sharp and slow: detail over motion, at most 15 frames a second.
  const VIDEO = { frameRate: { ideal: 15, max: 15 }, width: { max: 1920 }, height: { max: 1080 } };
  const BITRATE = 2500000;

  const supported = () => !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  const gathered = (pc) => new Promise((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const done = () => { window.clearTimeout(timer); pc.removeEventListener("icegatheringstatechange", change); resolve(); };
    const change = () => { if (pc.iceGatheringState === "complete") done(); };
    const timer = window.setTimeout(done, GATHER_MS);
    pc.addEventListener("icegatheringstatechange", change);
  });
  const connected = (pc) => new Promise((resolve, reject) => {
    if (pc.connectionState === "connected") return resolve();
    const done = (ok) => { window.clearTimeout(timer); pc.removeEventListener("connectionstatechange", change); if (ok) resolve(); else reject(new Error("the screen's connection did not come up")); };
    const change = () => { if (pc.connectionState === "connected") done(true); else if (pc.connectionState === "failed" || pc.connectionState === "closed") done(false); };
    const timer = window.setTimeout(() => done(false), CONNECT_MS);
    pc.addEventListener("connectionstatechange", change);
  });

  const create = ({ onChange = () => {}, onEnded = () => {} } = {}) => {
    const state = { id: 0, name: "", pending: 0, pendingName: "", gen: 0, audio: false, may: { present: false, moderate: false }, mine: false, starting: false, watching: false, ready: false, error: "" };
    // The picture the hall paints from: the presenter's own capture on their page, the pulled one on everyone else's.
    const video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.autoplay = true;
    video.setAttribute("aria-hidden", "true");
    // In the document but out of sight: some browsers decode no frames for a detached or hidden element.
    video.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
    document.body.append(video);
    const sound = new Audio();
    sound.autoplay = true;
    let pc = null, capture = null, lifecycle = 0, disposed = false;
    const requests = new Set();
    // While this page presents, a hidden tab keeps the room (net.js `setPresenting`): sharing another tab hides this one.
    const emit = () => { BL.net.setPresenting(state.mine || state.starting); onChange(state); };
    const me = () => BL.net.state.selfId || 0;
    const current = (token) => { if (token !== lifecycle || disposed) throw new Error("share replaced"); };

    const api = async (op, body) => {
      const controller = new AbortController(), timeout = window.setTimeout(() => controller.abort(), CONNECT_MS);
      requests.add(controller);
      try {
        const res = await fetch(`/api/voice/share-${op}`, { method: "POST", credentials: "same-origin", signal: controller.signal,
          headers: { "content-type": "application/json", "x-room-token": BL.net.state.connectionToken || "" }, body: JSON.stringify(body || {}) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || `share ${op} ${res.status}`), { status: res.status, busy: !!data.busy, gone: !!data.gone });
        return data;
      } finally { window.clearTimeout(timeout); requests.delete(controller); }
    };

    // Lets go of every connection and track this page holds; `tell` says whether the room still needs to hear.
    const teardown = () => {
      lifecycle++;
      if (pc) { pc.close(); pc = null; }
      if (capture) { for (const t of capture.getTracks()) { t.onended = null; t.stop(); } capture = null; }
      video.srcObject = null; sound.srcObject = null;
      state.mine = state.starting = state.watching = state.ready = false;
    };
    video.addEventListener("loadeddata", () => { if (state.mine || state.starting || state.watching) { state.ready = true; emit(); } });

    const watch = async (gen) => {
      teardown();
      const token = lifecycle;
      state.watching = true; state.error = ""; emit();
      const stream = new MediaStream(), tabSound = new MediaStream();
      const peer = pc = new RTCPeerConnection(ICE);
      peer.addEventListener("track", (e) => {
        if (token !== lifecycle) return;
        if (e.track.kind === "video") { stream.addTrack(e.track); video.srcObject = stream; video.play().catch(() => {}); }
        else { tabSound.addTrack(e.track); sound.srcObject = tabSound; sound.play().catch(() => {}); }
      });
      try {
        const res = await api("view", { gen }); current(token);
        await peer.setRemoteDescription(res.sessionDescription); current(token);
        await peer.setLocalDescription(await peer.createAnswer()); current(token);
        await gathered(peer); current(token);
        await api("answer", { sdp: peer.localDescription.sdp }); current(token);
        await connected(peer); current(token);
      } catch (err) {
        if (token !== lifecycle) return;
        teardown();
        if (!err.gone) { state.error = "The presentation didn't reach this page"; api("leave").catch(() => {}); }
        emit();
      }
    };

    // The room's word on who presents here.
    const heard = (msg) => {
      if (disposed) return;
      const was = state.id, wasMine = state.mine || state.starting;
      state.may = msg.may || state.may;
      state.id = msg.id || 0; state.name = msg.name || ""; state.audio = !!msg.audio;
      state.pending = msg.pending || 0; state.pendingName = msg.pendingName || "";
      const gen = state.gen;
      state.gen = msg.gen || 0;
      if (state.id && state.id === me()) { emit(); return; }
      if (wasMine && !state.starting) { teardown(); onEnded(msg.ended || "stopped", true); }
      else if (was && !state.id && msg.ended) onEnded(msg.ended, false);
      if (!state.id) { if (state.watching) teardown(); }
      else if (!state.starting && (!state.watching || gen !== state.gen)) { watch(state.gen); return; }
      emit();
    };
    const unsubscribe = BL.net.subscribeShare(heard);
    // The room's word may have come before this page subscribed: start from it.
    if (BL.net.state.share) heard(BL.net.state.share);

    // Present, inside the press that asked: the browser's own prompt first, then the room's say.
    const present = () => {
      if (!supported()) { state.error = "This browser can't share a screen"; emit(); return false; }
      if (state.mine || state.starting) return false;
      let asked;
      try { asked = navigator.mediaDevices.getDisplayMedia({ video: VIDEO, audio: true, selfBrowserSurface: "exclude", surfaceSwitching: "include", systemAudio: "exclude" }); }
      catch { state.error = "This browser can't share a screen"; emit(); return false; }
      teardown();
      const token = lifecycle;
      state.starting = true; state.error = ""; emit();
      (async () => {
        let started = false;
        try {
          const stream = await asked; current(token);
          capture = stream;
          const track = stream.getVideoTracks()[0], tabSound = stream.getAudioTracks()[0] || null;
          if (!track) throw new Error("nothing was chosen");
          if ("contentHint" in track) track.contentHint = "detail";
          // The browser's own Stop sharing bar is Stop presenting.
          track.onended = () => { if (token === lifecycle) stop(); };
          video.srcObject = new MediaStream([track]); video.play().catch(() => {});
          await api("start"); current(token);
          started = true;
          const peer = pc = new RTCPeerConnection(ICE);
          const vt = peer.addTransceiver(track, { direction: "sendonly" });
          const at = tabSound ? peer.addTransceiver(tabSound, { direction: "sendonly" }) : null;
          await peer.setLocalDescription(await peer.createOffer()); current(token);
          await gathered(peer); current(token);
          const pub = await api("publish", { sdp: peer.localDescription.sdp, video: vt.mid, ...(at ? { audio: at.mid } : {}) }); current(token);
          await peer.setRemoteDescription(pub.sessionDescription); current(token);
          await connected(peer); current(token);
          const params = vt.sender.getParameters();
          if (params.encodings && params.encodings[0]) {
            params.encodings[0].maxBitrate = BITRATE; params.encodings[0].maxFramerate = 15;
            params.degradationPreference = "maintain-resolution";
            await vt.sender.setParameters(params).catch(() => {}); current(token);
          }
          await api("live"); current(token);
          state.starting = false; state.mine = true; emit();
        } catch (err) {
          if (token !== lifecycle) return;
          teardown();
          if (started) api("stop").catch(() => {});
          const refused = err && (err.name === "NotAllowedError" || err.message === "nothing was chosen");
          state.error = refused ? "" : err && err.busy ? "Someone else is presenting" : err && err.status === 429 ? "A moderator stopped your presentation. Try again in a minute" : err && err.status === 403 ? "Presenting isn't enabled for this account here" : "The presentation couldn't start";
          emit();
        }
      })();
      return true;
    };

    // Stop presenting: this page's own share, or, for a moderator, whoever's (`id`).
    const stop = (id = 0) => {
      if (id && id !== me()) { api("stop", { id }).catch(() => { state.error = "That share couldn't be stopped"; emit(); }); return true; }
      if (!state.mine && !state.starting) return false;
      teardown();
      api("stop").catch(() => {});
      emit();
      return true;
    };

    // The picture, once it has frames, for the hall to paint.
    const frame = () => (state.ready && video.videoWidth ? video : null);

    const dispose = () => {
      if (disposed) return;
      const presenting = state.mine || state.starting, viewing = state.watching;
      teardown();
      disposed = true;
      BL.net.setPresenting(false);
      unsubscribe();
      for (const c of requests) c.abort();
      if (presenting) api("stop").catch(() => {});
      else if (viewing) api("leave").catch(() => {});
      video.remove();
    };

    return { state, present, stop, frame, dispose, get supported() { return supported(); } };
  };

  BL.lectureShare = { create, supported };
})();
