// FUD Island's stages and every number that tunes them (docs/game-host.md, Valhodl): plain data, loadable in Node,
// shared unchanged by the page (the halls' rooms are carved to these) and the Worker (src/js/keep-fud.js runs them).
//
// Where things stand, in the keep's halls' own coordinates (keep-halls-layout.js), past Cold Storj's ice caves: the
// lobby is one region about `LOBBY` (`x`, `z` its middle), and every party's run has a row of rooms of its own, a
// region `SPAN` apart for each of its stages: slot `s`, stage `n` about `origin(s, n)` (`originX` for its x alone;
// its z is 0), `STAGE_MAX` regions kept a slot so a stage added later moves nothing. `SLOTS` runs at once at most.
//
// A room is laid out about its region's middle, in metres: x across, z along, its floor at `FLOOR`. The party comes
// in through the door in its +z wall and walks toward -z. The lobby: `room` (`w` across, `d` along, `h` high), the
// dock's end at +z (`arrive`, where a traveller in from the sea stands), the ready `marker` (`x`, `z`, `r`), the
// `door` to the stages in its -z wall (`half` its half-width) and `back`, where a party stands after a run.
//
// A stage (`STAGES`, in the order they are played):
//   `id`, `title`, `year`, `cam` ("third" | "topdown" | "first": the view the page holds in it),
//   `headline` (the carved plaque), `truthRune` (lit once it is passed), `blockHeight` (carved on the exit's frame),
//   `room` { w, d, h }, `entry` { x, z } (just inside the +z door), `spawn` (where up to four members stand as it
//   starts, and again when it is restarted), `exit` { x, z, half } (the doorway in the -z wall), `circle` { x, z, r }
//   (the gathering circle on the floor before the exit), `solids` (what stands on the floor: a pillar { x, z, r }, a
//   grave { x, z, w, d, h }; the enemies go round them), `posts` (where its enemies come up, { x, z }), `xp` (paid to
//   every member as it is passed) and `script`, its rules:
//     { kind: "waves", waves: [{ <enemy kind>: count }], gap }: each wave comes `gap` s after the last is down, and
//       the stage is passed once the last wave is;
//     { kind: "obits", waves: [count of gravediggers], of, cap, gap, tiles, tomb }: an obituary is a wave that lasts
//       until its gravediggers are all down or `cap` s; `of` survived pass it. While one runs, tombstones drop on the
//       floor's `tiles` ({ x0, z0, nx, nz, size }: tile `i` is column `i % nx`, row `floor(i / nx)`, its corner at
//       x0 + column * size, z0 + row * size), one every `tomb.every` s (less for a larger party), `tomb.warn` s after
//       it is named; `tomb.aim` of them on a tile somebody stands on.
//   A script may also carry `limit`, seconds of play after which the stage is failed.
//
// `LEVELS` is what an enemy's level sets (scene-keep.js `FOE_LEVELS`' numbers); `CONFIG` every other tunable.
(() => {
  "use strict";
  const scope = typeof window !== "undefined" ? window : globalThis;
  const BL = scope.BL = scope.BL || {};
  const FUD_X = 3680, SPAN = 160, SLOTS = 6, STAGE_MAX = 6, FLOOR = 0;
  const originX = (slot, n) => FUD_X + SPAN * (1 + slot * STAGE_MAX + n);
  const origin = (slot, n) => ({ x: originX(slot, n), z: 0 });
  // The way out (`END`): one room for every party, past the last slot's rooms, where a party stands once its last
  // stage is behind it: `room`, where it arrives (`arrive`, the sealed door it came by behind it) and the `exit`
  // through its -z wall, which leads to the sea cave's dock. (The reward chamber, the Galleon's unlock, will be here.)
  const END = { x: FUD_X + SPAN * (1 + SLOTS * STAGE_MAX), z: 0, room: { w: 16, d: 16, h: 8 }, arrive: { x: 0, z: 5 }, exit: { x: 0, z: -8, half: 1.8 } };
  const LOBBY = { x: FUD_X, z: 0, room: { w: 24, d: 30, h: 8 }, arrive: { x: 0, z: 11 }, marker: { x: 0, z: -5, r: 4.5 }, door: { x: 0, z: -15, half: 1.8 }, back: { x: 0, z: -11.5 } };

  // An enemy's hit points and what one of its blows takes, by level 1 to 7.
  const LEVELS = [null, { hp: 3, blow: 1 }, { hp: 6, blow: 1 }, { hp: 10, blow: 2 }, { hp: 16, blow: 3 }, { hp: 24, blow: 3 }, { hp: 32, blow: 4 }, { hp: 42, blow: 4 }];

  const CONFIG = {
    // The party: at most `party` a run; its level `blend[0]` of its members' average and `blend[1]` of its highest,
    // and its enemies' the nearest whole level within `levels`.
    party: 4, blend: [0.6, 0.4], levels: [1, 7],
    // What a party of 1 to 4 multiplies enemy counts and rates by, fixed as the run starts.
    size: [1, 1.5, 2, 2.5],
    // Experience: each stage passed (a stage's own `xp`), and the whole run.
    stageXp: 150, runXp: 500,
    // A revive: held `hold` s within `r` m of where the frozen member fell, who is back with `health` of their health.
    revive: { hold: 3, r: 2.2, health: 0.5 },
    // The gathering circle fills in `gather` s with everyone in it and empties `drain` times as fast otherwise.
    gather: 3, drain: 3,
    // The lobby's count once everyone on the marker is ready; the wait in a room for its party (`arrive` s at most),
    // then `setup` s before its enemies come; a failed stage starts again by itself after `retry` s; a member not
    // heard from for `away` s has left (ShipWars' `T.leave`); a finished run is kept `done` s for its last word.
    countdown: 3, arrive: 30, setup: 3, retry: 15, away: 20, done: 6,
    // A member not heard from this long is no mark for the enemies; a fallen enemy is sent this long.
    absent: 3, bury: 8
  };

  const spots = (z, xs) => xs.map((x) => ({ x, z }));
  const STAGES = [
    {
      id: "criminals", title: "It's only for criminals", year: 2011, cam: "third",
      headline: "2011 · It's only for criminals", truthRune: "A tool is not a crime.", blockHeight: 130000,
      room: { w: 30, d: 30, h: 9 }, entry: { x: 0, z: 13 }, spawn: spots(12.4, [-2.4, -0.8, 0.8, 2.4]),
      exit: { x: 0, z: -15, half: 1.8 }, circle: { x: 0, z: -10.2, r: 4 },
      // Six pillars, two rows down the hall.
      solids: [-7.5, 0, 7.5].flatMap((z) => [{ x: -7.5, z, r: 1 }, { x: 7.5, z, r: 1 }]),
      // The bankers come in along the side walls and the far end.
      posts: [{ x: -13, z: -9 }, { x: 13, z: -9 }, { x: -13, z: -3 }, { x: 13, z: -3 }, { x: -13, z: 3.5 }, { x: 13, z: 3.5 }, { x: -5, z: -13 }, { x: 5, z: -13 }, { x: -10, z: -13 }, { x: 10, z: -13 }],
      xp: CONFIG.stageXp,
      script: { kind: "waves", gap: 2.5, waves: [{ banker: 4 }, { banker: 6 }, { banker: 5, chairman: 1 }] }
    },
    {
      id: "dead", title: "Bitcoin is dead", year: 2011, cam: "topdown",
      headline: "2011 · Bitcoin is dead", truthRune: "Still here.", blockHeight: 155000,
      // Tall, for the view from overhead.
      room: { w: 30, d: 30, h: 15 }, entry: { x: 0, z: 13 }, spawn: spots(12.4, [-2.4, -0.8, 0.8, 2.4]),
      exit: { x: 0, z: -15, half: 1.8 }, circle: { x: 0, z: -10.2, r: 4 },
      // Eight grave plots, two rows of four.
      solids: [-5, 5].flatMap((z) => [-9, -3, 3, 9].map((x) => ({ x, z, w: 1.6, d: 2.8, h: 0.6 }))),
      // A gravedigger climbs out beside each.
      posts: [-5, 5].flatMap((z) => [-9, -3, 3, 9].map((x) => ({ x: x + 1.9, z }))),
      xp: CONFIG.stageXp,
      script: { kind: "obits", of: 5, cap: 30, gap: 3, waves: [3, 3, 4, 4, 5],
        tiles: { x0: -12, z0: -12, nx: 8, nz: 8, size: 3 }, tomb: { every: [2.2, 3.6], warn: 1.5, aim: 0.6 } }
    }
  ];

  BL.keepFudStages = { FUD_X, SPAN, SLOTS, STAGE_MAX, FLOOR, origin, originX, LOBBY, END, LEVELS, CONFIG, STAGES };
})();
