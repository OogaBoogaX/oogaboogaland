// The Byzantine Keep's music, each an MP3 mixed to mono and levelled: `row`, the first two minutes of the YouTube
// video VL1HAUZ-ACA, "Viking's Journey - Atmospheric Ambient Music with Powerful Drums", Mists Of Serenity (used with
// the channel's permission), faded in over its first second and a half and out over its last five so it
// loops, played while a visitor rows the boat (keep-audio.js `rowing`); and `shipyard`, 0:07 to 2:08
// of 9qTw56rcwn0, "Nordic/Viking Music - A Warrior's Sorrow", Ivan Duch (royalty free), where its first part ends in
// silence, raised to the courtyard's level under a limiter, faded in over its first three seconds and out over its last six
// so it loops, played at the shipyard; and `northern`, the whole of Y-s6W0UFark, "The Northern Path", Mistika (royalty
// free) but its last six seconds of silence, lowered to the courtyard's level and faded in over a second and a half and out
// over its last five, one of the courtyard's songs; and `daudir`, 0:03 to 3:42 of aIRnUo_-jGc, "Daudir", Alexander
// Nakarada (royalty free), between the silences at its start and end, lowered to the courtyard's level and faded in over a
// second and a half and out over its last five, one of the courtyard's songs; and `armory`, 2:13 to 3:45 of NSHR5lolVsc, "Nordic/Viking Music - A
// Warrior's Rest", Ivan Duch (royalty free), to where its music ends a little before its close, raised to the courtyard's level under a limiter, faded in over its first three
// seconds and out over its last five so it loops, played at the Armory; and `dark`, the
// whole of JQroFcAquHI, "free dark viking music [no copyright]", milky94 (free to use in videos and games) but its
// last three and a half seconds of silence, lowered to the courtyard's level and faded in over a second and a half and out
// over its last five, one of the courtyard's songs; and `gates`, 0:00 to 1:10 of V3MS2wB1kgI, "Enemy at the Gates",
// Alexander Nakarada (CC BY 4.0, via BreakingCopyright), raised to the courtyard's level under a limiter and faded in over a
// second and a half and out over its last five, one of the courtyard's songs; and `pulse`, 0:00 to 1:05 of YhuWzhmVuVQ,
// "Sovereign Pulse", soundkhans (free to use with credit), lowered to the courtyard's level and faded in over a second and a
// half and out over its last five, one of the courtyard's songs; and `beneath`, the whole of
// NZURK0VqUT4, "Corridor of Hands - Ritual Horror Music [No Copyright Dark Ambient Loop]", PixelForge Audio, raised to the
// courtyard's level, its last five seconds blended into its first five so it loops without a seam, played in the caves beneath
// Cold Storj. Each is
// decoded the first time it is wanted. `BL.keepMusicCredits` is each one's title and maker for the bar at the top
// (keep-now.js); a track without one plays with its title left blank.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  BL.keepMusicData = { row: "row-0ee8bbde74a15c57.mp3", shipyard: "shipyard-ad3c6db082cf8e7a.mp3", armory: "armory-b79be3be45e76a80.mp3", northern: "northern-b8c07587616f4bcd.mp3", daudir: "daudir-643462625fe738f8.mp3", dark: "dark-81b90cf856f46491.mp3", gates: "gates-8394a0056c191452.mp3", pulse: "pulse-0528fdf6a0dfc717.mp3", beneath: "beneath-f6eafcd2988a6def.mp3" };
  BL.keepMusicCredits = {
    row: { title: "Viking's Journey", by: "Mists Of Serenity" },
    armory: { title: "A Warrior's Rest", by: "Ivan Duch" },
    northern: { title: "The Northern Path", by: "Mistika" },
    daudir: { title: "Daudir", by: "Alexander Nakarada" },
    dark: { title: "Free Dark Viking Music", by: "milky94" },
    gates: { title: "Enemy at the Gates", by: "Alexander Nakarada" },
    pulse: { title: "Sovereign Pulse", by: "soundkhans" },
    shipyard: { title: "A Warrior's Sorrow", by: "Ivan Duch" },
    beneath: { title: "Corridor of Hands", by: "PixelForge Audio" }
  };
})();
