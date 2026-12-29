// What a player can earn, shared unchanged by the island page, Ooga Chat's profile and the Worker
// (worker/src/achievements.js, which alone keeps and awards them). An achievement is a keepsake: never currency, never
// traded, and never proof that someone is an expert or safe to trust.
// An entry of `LIST`: `id` (kept in the database, so never renamed or reused), `section` (the part of a profile's
// collection it shows in, `SECTIONS`), `name`, `about` (what it was earned for), `art` (`[fill, path]` layers on a 64 by
// 64 box), and for one earned by going through things a page reports, `steps` (their ids), `parts` (how many each has)
// and `pace` (the least milliseconds the Worker allows a part). One without `steps` is the Worker's own to award
// (`award`), as a game it hosts ends, and no page can report toward it.
// A new land adds its entry here and reports with achievement-sync.js, or awards on the server; the profile shows it.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  // The sections of a profile's collection, in order. Only one that holds something shows.
  const SECTIONS = [["badges", "Badges"], ["items", "Collected items"], ["weapons", "Weapons"], ["gear", "Gear"]];
  const LIST = [
    {
      id: "lab-explorer", section: "badges", name: "Lab Explorer", about: "Opened all 14 lessons in EntropyLab's hall.",
      // EntropyLab's hall: the lobby's two lecterns and the twelve bays (cleanroom-lessons.js `LESSONS`), six pages each.
      steps: ["offline", "entropy", "seed", "privkey", "keys", "multisig", "psbt", "lightning", "core", "bip85", "privacy", "vanity", "journal", "verify"],
      parts: 6, pace: 800,
      // An open book in white on orange.
      art: [
        ["#b85f00", "M32 1a31 31 0 1 0 0 62a31 31 0 1 0 0-62z"], ["#fffaf0", "M32 3a29 29 0 1 0 0 58a29 29 0 1 0 0-58z"], ["#f7931a", "M32 6a26 26 0 1 0 0 52a26 26 0 1 0 0-52z"],
        ["#8a4300", "M11 22h42v25c-8-1.5-15-.6-21 2.6c-6-3.2-13-4.1-21-2.6z"],
        ["#fffaf0", "M31 22.5C26 18.8 20 17.8 13.5 18.8V43.5C20 42.5 26 43.3 31 46.4z"], ["#fffaf0", "M33 22.5C38 18.8 44 17.8 50.5 18.8V43.5C44 42.5 38 43.3 33 46.4z"],
        ["#f7931a", "M17 24c4-.5 7.5.1 10.5 1.7v2.2c-3-1.6-6.5-2.2-10.5-1.7zM17 30c4-.5 7.5.1 10.5 1.7v2.2c-3-1.6-6.5-2.2-10.5-1.7zM17 36c4-.5 7.5.1 10.5 1.7v2.2c-3-1.6-6.5-2.2-10.5-1.7z"],
        ["#f7931a", "M47 24c-4-.5-7.5.1-10.5 1.7v2.2c3-1.6 6.5-2.2 10.5-1.7zM47 30c-4-.5-7.5.1-10.5 1.7v2.2c3-1.6 6.5-2.2 10.5-1.7zM47 36c-4-.5-7.5.1-10.5 1.7v2.2c3-1.6 6.5-2.2 10.5-1.7z"]
      ]
    },
    {
      id: "clean-sweep", section: "badges", name: "Clean Sweep", about: "Found and put right all four problems in one sweep of EntropyLab's hall.",
      // One sweep of the hall (cleanroom-sweep.js): its start, then its four problems, reported together once all are
      // put right, so problems from two sweeps never add up to one.
      steps: ["sweep"], parts: 5, pace: 10000,
      // A magnifying glass on a shield in safety yellow.
      art: [
        ["#6b5200", "M32 1L59 9.5V31C59 47 47.5 57.5 32 63C16.5 57.5 5 47 5 31V9.5z"], ["#fffaf0", "M32 3.5L56.5 11.2V31C56.5 45.5 46.2 55 32 60.3C17.8 55 7.5 45.5 7.5 31V11.2z"],
        ["#f5c518", "M32 6.6L53.5 13.4V31C53.5 43.7 44.6 52.2 32 57.1C19.4 52.2 10.5 43.7 10.5 31V13.4z"],
        ["#15212c", "M36.2 35.8L40 32L51 43L47.2 46.8z"], ["#15212c", "M29 14a13 13 0 1 0 0 26a13 13 0 1 0 0-26z"], ["#eaf7f8", "M29 18a9 9 0 1 0 0 18a9 9 0 1 0 0-18z"],
        ["#15212c", "M23.3 27.2L25.6 24.9L28.3 27.6L33.2 22.3L35.5 24.5L28.4 32.2z"]
      ]
    }
  ];
  const byId = new Map(LIST.map((a) => [a.id, Object.freeze(a)]));
  const get = (id) => byId.get(id) || null;
  const full = (a) => (1 << a.parts) - 1;
  /** How many of an achievement's steps are whole in `progress` (`{ <step>: <parts seen, a bit each> }`). */
  const done = (a, progress) => a.steps.reduce((n, step) => n + (progress && progress[step] === full(a) ? 1 : 0), 0);
  /** An achievement's art as an SVG element, hidden from a screen reader: its name stands beside it. */
  const mark = (a, cls) => {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", cls);
    for (const [fill, d] of a.art) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("fill", fill); path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  };
  /** The same art on a canvas, `size` across from (x, y). */
  const draw = (g, a, x, y, size) => {
    g.save(); g.translate(x, y); g.scale(size / 64, size / 64);
    for (const [fill, d] of a.art) { g.fillStyle = fill; g.fill(new Path2D(d)); }
    g.restore();
  };
  BL.achievements = Object.freeze({ SECTIONS, LIST, get, full, done, mark, draw });
})();
