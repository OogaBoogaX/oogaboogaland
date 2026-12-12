// Distances in hall metres, measured at the listener's feet. Gains are linear amplitudes.
(() => {
  "use strict";
  const BL = window.BL, G = BL.pokerGlazing, { bounds: b } = BL.pokerTreasuryLayout;
  const min = Math.min, max = Math.max, halfPi = Math.PI / 2;
  const roll = (d, r) => d >= r ? 0 : .5 + .5 * Math.cos(Math.PI * d / r);
  const spatial = (ear, out) => {
    const { x, z, y = 0, car = null, place } = ear;
    out.pan = out.damp = 0;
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
  BL.pokerMusicSpace = { spatial, quartet, jazz, track: Object.freeze({ key:"lantern", title:"Lantern Minuet", by:"Ember Den Quartet" }) };
})();
