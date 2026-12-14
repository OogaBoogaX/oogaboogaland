// Distances in hall metres, measured at the listener's feet. Gains are linear amplitudes.
(() => {
  "use strict";
  const BL = window.BL, G = BL.pokerGlazing, { bounds: b, lift } = BL.pokerTreasuryLayout;
  const min = Math.min, max = Math.max, halfPi = Math.PI / 2;
  const roll = (d, r) => d >= r ? 0 : .5 + .5 * Math.cos(Math.PI * d / r);
  const spatial = (ear, out) => {
    const { x, z, y = 0, car = null, place } = ear;
    out.pan = out.damp = out.stringPan = out.stringDamp = 0;
    // Warm the stream on approach without opening the strings' gain.
    out.preloadStrings = car != null;
    if (car != null) {
      const t = min(1, max(0, car / b.deck));
      out.jazz = t === 1 ? 0 : Math.cos(halfPi * t);
      out.strings = Math.sin(halfPi * t);
    } else if (place === "club") {
      out.jazz = 0; out.strings = 1;
    } else if (place === "hall") {
      out.jazz = 1; out.strings = 0;
      out.preloadStrings = (x-lift.x)**2 + (z-lift.z)**2 < 9*9;
    } else if (place === "vault") {
      out.jazz = .66 * roll(Math.hypot(max(0, Math.abs(x)-3), z-b.z1), 16);
      out.damp = .65; out.strings = 0;
    } else {
      // Each bay projects to a segment, so its full width sounds open, right up to the jamb.
      const east = G.SIDE_X-x, west = G.WEST_X-x;
      const ez = -Math.sign(z)*max(0, Math.abs(z)-G.OPEN);
      const wz = -Math.sign(z)*max(0, Math.abs(z)-G.westDoor.half);
      const de = Math.hypot(east, ez, y), dw = Math.hypot(west, wz, y);
      const dx = de <= dw ? east : west, dz = de <= dw ? ez : wz, d = min(de,dw);
      out.jazz = roll(d, 30);
      out.damp = min(1, d/24);
      out.pan = .68 * (-dx*ear.fz + dz*ear.fx) / max(5,d);
      // The entire ice slab radiates. A point immediately beyond a corner recedes diagonally.
      const deck = Math.hypot(max(0,-BL.pokerTreasuryLayout.outline.clearance(x,z)), y-b.deck);
      out.preloadStrings = deck < 40;
      out.strings = roll(deck, 34);
    }
    // Each band has a broad stereo image up close. Across the room the direct sound falls away
    // into a quieter, darker wash. The lift keeps its centred, equal-power crossfade.
    if (car == null && out.jazz > 0) {
      const stage = BL.pokerJazz.stand, dx = stage.x - x, dz = stage.z - z, d = Math.hypot(dx, dz);
      const far = 1 - 1 / (1 + (d / 29) ** 2);
      // Full level at the front tables, half amplitude 24 m from the stand.
      out.jazz /= 1 + (max(0, d - 8) / 16) ** 2;
      out.damp += .32 * far * (1 - out.damp);
      if (place === "hall") out.pan = .38 * (dz * ear.fx - dx * ear.fz) / max(7, d);
      else if (place === "vault") out.pan = .48 * ((b.z1 - z) * ear.fx + x * ear.fz) / max(5, Math.hypot(x, b.z1 - z));
    }
    if (car == null && out.strings > 0) {
      const dz = BL.pokerTreasuryLayout.outline.stageZ - z, d = Math.hypot(x, dz, y - b.deck);
      const far = 1 - 1 / (1 + (d / 18) ** 2);
      out.strings *= 1 - .48 * far;
      out.stringDamp = .4 * far;
      out.stringPan = .46 * (dz * ear.fx + x * ear.fz) / max(7, d);
    }
    return out;
  };
  const quartet = Object.freeze([
    { key:"mozart-andante", title:"Mozart · Andante, K. 421", by:"Musopen String Quartet" },
    { key:"borodin-notturno", title:"Borodin · Notturno", by:"Musopen String Quartet" },
    { key:"mozart-minuetto", title:"Mozart · Minuetto, K. 421", by:"Musopen String Quartet" },
    { key:"dvorak-lento", title:"Dvořák · Lento, Op. 96", by:"Musopen String Quartet" }
  ]);
  const macLeod = { by:"Kevin MacLeod (incompetech.com)", licence:"CC BY 4.0", url:"https://creativecommons.org/licenses/by/4.0/" };
  const otomusu = { by:"Otomusu", licence:"Otomusu terms", url:"https://www.otomusu.com/en/license/" };
  const nomads = { by:"William Ross Chernoff’s Nomads", licence:"CC BY 4.0", url:macLeod.url };
  const peters = { by:"Geoff Peters (gpeters.com)", licence:"CC BY 3.0", url:"https://creativecommons.org/licenses/by/3.0/" };
  const jazz = [
    ["swing", "Late Night Swing Lounge", "trumpet", otomusu, 120, "upright", "brushes"],
    ["fourway", "Four-Way", "trumpet", nomads, 104, "electric", "sticks"],
    ["midnight", "Saxophone at the Midnight Bar", "sax", otomusu, 80, "upright", "brushes"],
    ["shadows", "In Shadows", "trumpet", nomads, 78, "electric", "sticks"],
    ["rain", "Rain at the Detective Agency", "trumpet", otomusu, 72, "upright", "brushes"],
    ["joy", "Joy", null, peters, 184, "upright", "sticks"],
    ["fireside", "Fireside Jazz on a Snowy Night", "trumpet", otomusu, 81, "upright", "brushes"],
    ["docks", "Night on the Docks - Sax", "sax", macLeod, 0, null, null]
  ].map(([key,title,horn,credit,bpm,bass,kit]) => Object.freeze({ key, title, horn, ...credit, bpm, bass, kit }));
  function jazzSlot(time) {
    const starts = BL.pokerJazzProgram.starts;
    let i = starts.length - 1;
    while (i && time < starts[i]) i--;
    return i;
  }
  BL.pokerMusicSpace = { spatial, quartet, jazz, jazzSlot };
})();
