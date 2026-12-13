// Distances in hall metres, measured at the listener's feet. Gains are linear amplitudes.
(() => {
  "use strict";
  const BL = window.BL, G = BL.pokerGlazing, { bounds: b } = BL.pokerTreasuryLayout;
  const min = Math.min, max = Math.max, halfPi = Math.PI / 2;
  const roll = (d, r) => d >= r ? 0 : .5 + .5 * Math.cos(Math.PI * d / r);
  const spatial = (ear, out) => {
    const { x, z, y = 0, car = null, place } = ear;
    out.pan = out.damp = out.stringPan = out.stringDamp = 0;
    if (car != null) {
      const t = min(1, max(0, car / b.deck));
      out.jazz = t === 1 ? 0 : Math.cos(halfPi * t);
      out.strings = Math.sin(halfPi * t);
    } else if (place === "club") {
      out.jazz = 0; out.strings = 1;
    } else if (place === "hall") {
      out.jazz = 1; out.strings = 0;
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
      out.jazz = roll(d, 22);
      out.damp = min(1, d/17);
      out.pan = .68 * (-dx*ear.fz + dz*ear.fx) / max(5,d);
      // The entire ice slab radiates. A point immediately beyond a corner recedes diagonally.
      const deck = Math.hypot(max(0,-BL.pokerTreasuryLayout.outline.clearance(x,z)), y-b.deck);
      out.strings = roll(deck, 26);
    }
    // Each band has a broad stereo image up close. Across the room the direct sound falls away
    // into a quieter, darker wash. The lift keeps its centred, equal-power crossfade.
    if (car == null && out.jazz > 0) {
      const dx = BL.pokerTerrace.serviceX - x, dz = -34 - z, d = Math.hypot(dx, dz);
      const far = 1 - 1 / (1 + (d / 29) ** 2);
      out.jazz *= 1 - .43 * far;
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
  const jazz = [
    ["guy", "I Knew a Guy"], ["backbay", "Backbay Lounge"], ["docks", "Night on the Docks - Sax"]
  ].map(([key,title]) => Object.freeze({ key, title, by:"Kevin MacLeod (incompetech.com)",
    licence:"CC BY 4.0", url:"https://creativecommons.org/licenses/by/4.0/" }));
  BL.pokerMusicSpace = { spatial, quartet, jazz };
})();
