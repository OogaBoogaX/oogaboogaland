// The music bar at the top of Valhodl, as the Ember Den's (poker-hud.js `nowPlaying`): the track playing and its maker,
// the page's Music level and a mute that remembers it. `BL.keepNow.show()` and `hide()` in each Keep scene's `enter` and
// `leave`; `play(name)`, once a frame, the track's name in keep-music-data.js, its title left blank where it has none
// or nothing plays (null).
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const $ = (id) => document.getElementById(id);
  const bar = $("keep-now"), track = $("keep-now-track"), title = $("keep-now-title"), by = $("keep-now-by");
  const volume = $("keep-now-volume"), mute = $("keep-now-mute");
  let playing = null, resumeLevel = 1, stopWatch = null;
  const sync = () => {
    const level = BL.sound.music, percent = String(Math.round(level * 100));
    if (level > 0) resumeLevel = level;
    volume.value = percent;
    volume.setAttribute("aria-valuetext", percent + "%");
    mute.dataset.silent = String(!level);
    mute.title = level ? "Mute music" : "Restore music";
    mute.setAttribute("aria-label", mute.title);
  };
  const play = (name) => {
    if (name === playing) return;
    playing = name;
    const credit = name && BL.keepMusicCredits[name];
    title.textContent = credit ? credit.title : "";
    by.textContent = credit ? credit.by : "";
    track.title = credit ? `${credit.title} · ${credit.by}` : "";
  };
  const show = () => {
    if (!stopWatch) stopWatch = BL.sound.watch(sync);
    sync();
    bar.hidden = false;
    BL.hud.placeMic();
  };
  const hide = () => {
    if (stopWatch) stopWatch();
    stopWatch = null;
    play(null);
    bar.hidden = true;
    BL.hud.placeMic();
  };
  volume.addEventListener("input", () => BL.sound.setMusic(Number(volume.value) / 100));
  // A pointer lets go of the bar, so the keys walk and fight again; the keyboard keeps its place on it.
  volume.addEventListener("pointerup", () => volume.blur());
  mute.addEventListener("click", (e) => { BL.sound.setMusic(BL.sound.music ? 0 : resumeLevel); if (e.detail) mute.blur(); });

  BL.keepNow = { show, hide, play };
})();
