// The loading curtain's line, picked where the curtain stands so its first paint already carries one: the page's one
// script arrives megabytes later. A slow load turns the line over every few seconds, so a long wait never looks stuck,
// until the curtain lifts or carries a failure's own words (director.js). The build inlines this as its own block (`data-early`).
(() => {
  "use strict";
  const SAYINGS = [
    "growing the island…", "counting the bananas…", "waking the Oogas…", "polishing the rocks…", "herding the clouds…",
    "lighting the torches…", "packing the leaf chutes…", "lashing sticks into a rocket…", "filling barrels with banana mash…",
    "warming up the Fire Pot…", "sweeping the rope bridge…", "feeding the fireflies…", "teaching cavemen to drive…",
    "hiding the jetpack…", "tightening the Vine Knots…", "fluffing the leaf beds…"
  ];
  const TURN_MS = 4000, curtain = document.getElementById("curtain"), saying = document.getElementById("curtain-saying");
  let at = Math.floor(Math.random() * SAYINGS.length);
  saying.textContent = SAYINGS[at];
  const turning = setInterval(() => {
    if (!curtain.isConnected || curtain.dataset.open || curtain.dataset.failed) { clearInterval(turning); return; }
    at = (at + 1) % SAYINGS.length;
    saying.textContent = SAYINGS[at];
  }, TURN_MS);
})();
