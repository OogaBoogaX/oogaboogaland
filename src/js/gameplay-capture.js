// Capture the completed world and its isolated wall cover. Never copy the UI overlay or the document.
// Closing a privacy gate destroys the stream. A new stream requires another explicit host gesture.
(() => {
  "use strict";
  const BL = window.BL;
  let safe = false, current = null;
  const camera = BL.broadcastCamera;
  let layer = null, coverReady = false;
  const cover = overlay => {
    if (!current || camera.detached || !current.due()) return null;
    if (!layer || layer.canvas.width !== overlay.width || layer.canvas.height !== overlay.height) {
      layer ||= document.createElement("canvas").getContext("2d");
      layer.canvas.width = overlay.width;
      layer.canvas.height = overlay.height;
      layer.setTransform(overlay.getContext("2d").getTransform());
    } else {
      layer.save(); layer.resetTransform(); layer.clearRect(0,0,overlay.width,overlay.height); layer.restore();
    }
    coverReady = true;
    return layer;
  };
  const pause = () => {
    camera.stop(); layer = null;
    safe = false;
    if (current) current.pause();
  };
  const prepare = (scene, canvas, renderer, rigs, dt) => {
    coverReady = false;
    const scope = BL.outdoorScope.state.scope;
    safe = !document.hidden && (BL.net.state.room === "live" || BL.chatCall.fixture) &&
      (scene.id === "hub" && scope === "main" || scene.id === "dsb" && scope === "dsb" ||
       scene.id === "poker" && scene.gameplayPublic === true);
    if (!safe) {
      if (current || camera.controlling || camera.detached || camera.available) pause();
      return;
    }
    // Decide once. Crossing the sampling deadline during the overlay pass
    // must never publish a frame without its rock cover.
    current?.beginFrame();
    try {
      if (!camera.step(scene,canvas,renderer,rigs,dt,current)) pause();
    } catch (error) { pause(); throw error; }
  };
  const frame = (scene, canvas, drawn) => {
    if (!current) return;
    if (!safe || !drawn) return pause();
    if (!camera.detached && current.due()) current.draw(canvas,camera.fade,coverReady ? layer.canvas : null);
  };
  const open = (blocked) => {
    if (!safe || current) throw Error("Gameplay paused");
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { alpha: false });
    const stream = canvas.captureStream(30), picture = stream.getVideoTracks()[0];
    if (!context || !picture) { picture?.stop(); throw Error("Capture unavailable"); }
    let sound;
    try { sound = BL.sound.soundscape(); }
    catch (error) { picture.stop(); throw error; }
    stream.addTrack(sound.track);
    let last = -Infinity, height = 720, due = false;
    const close = () => {
      if (current !== capture) return;
      current = null; camera.stop(); layer = null;
      picture.enabled = false;
      picture.stop();
      sound.close();
      canvas.width = canvas.height = 1;
    };
    const capture = {
      stream, close, pause() { close(); blocked(); },
      mute(on) { sound.track.enabled = !on; },
      lower() { height = 360; },
      beginFrame() { due = performance.now() - last >= 1000 / 30 - 1; },
      due() { return due; },
      draw(source, fade, cover, size = source) {
        last = performance.now();
        // A replacement stone texture still uses the host's native frame shape.
        const w = size.width, h = size.height;
        if (!w || !h) return pause();
        const scale = Math.min(1, height / Math.min(w, h), height * 16 / 9 / Math.max(w, h));
        const width = Math.max(2, Math.round(w * scale / 2) * 2), rows = Math.max(2, Math.round(h * scale / 2) * 2);
        if (canvas.width !== width || canvas.height !== rows) { canvas.width = width; canvas.height = rows; }
        try {
          context.drawImage(source, 0, 0, width, rows);
          if (cover) context.drawImage(cover,0,0,width,rows);
          if (fade) {
            context.globalAlpha=fade;
            context.fillRect(0,0,width,rows);
            context.globalAlpha=1;
          }
        } catch { pause(); }
      }
    };
    current = capture;
    return capture;
  };
  BL.gameplayCapture = { prepare, cover, frame, open, pause, get safe() { return safe; } };
})();
