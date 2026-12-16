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
      out.jazz = .66; out.damp = .82; out.strings = 0;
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
      else if (place === "vault") {
        // Doorway sound gives way to a faint, diffuse wash throughout the ice.
        const direct = roll(Math.hypot(max(0, Math.abs(x)-3), z-b.z1), 9);
        out.jazz = .05 + (out.jazz - .05) * direct;
        out.pan = .48 * direct * ((b.z1 - z) * ear.fx + x * ear.fz) / max(5, Math.hypot(x, b.z1 - z));
      }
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
  // Each movement's composer, work, movement and length, and the source page of its public-domain recording, as
  // CREDITS.md gives them (the High Rollers' music dialog shows them).
  const musopen = { by:"Musopen String Quartet", licence:"Public domain" }, commons = "https://commons.wikimedia.org/wiki/File:";
  const quartet = Object.freeze([
    { key:"mozart-andante", title:"Mozart · Andante, K. 421", ...musopen, composer:"Wolfgang Amadeus Mozart", work:"String Quartet No. 15 in D minor, K. 421", movement:"II. Andante", length:"5:15",
      url:commons + "Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_II._Andante_%28Musopen_String_Quartet%29.flac" },
    { key:"borodin-notturno", title:"Borodin · Notturno", ...musopen, composer:"Alexander Borodin", work:"String Quartet No. 2 in D major", movement:"III. Notturno", length:"9:07",
      url:commons + "Borodin_-_String_Quartet_No._2_in_D_major_-_III._Notturno._Andante_%28Musopen_String_Quartet%29.flac" },
    { key:"mozart-minuetto", title:"Mozart · Minuetto, K. 421", ...musopen, composer:"Wolfgang Amadeus Mozart", work:"String Quartet No. 15 in D minor, K. 421", movement:"III. Minuetto", length:"4:13",
      url:commons + "Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_III._Minuetto_%28Allegretto%29_%28Musopen_String_Quartet%29.flac" },
    { key:"dvorak-lento", title:"Dvořák · Lento, Op. 96", ...musopen, composer:"Antonín Dvořák", work:"String Quartet No. 12 in F major, Op. 96 ‘American’", movement:"II. Lento", length:"7:51",
      url:commons + "Dvo%C5%99%C3%A1k_-_String_Quartet_No._12_in_F_major,_Op._96_%27American%27_-_II._Lento_%28Musopen_String_Quartet%29.flac" },
    { key:"haydn-lark", title:"Haydn · The Lark, Allegro moderato", ...musopen, composer:"Joseph Haydn", work:"String Quartet in D major, Op. 64 No. 5 ‘The Lark’", movement:"I. Allegro moderato", length:"6:12",
      url:commons + "Haydn_-_String_Quartet%2C_Op._64_No._5_in_D_major_%27The_Lark%27_-_I._Allegro_moderato_%28Musopen_String_Quartet%29.flac" },
    { key:"beethoven-adagio", title:"Beethoven · Adagio ma non troppo, Op. 18 No. 6", ...musopen, composer:"Ludwig van Beethoven", work:"String Quartet No. 6 in B-flat major, Op. 18 No. 6", movement:"II. Adagio ma non troppo", length:"7:02",
      url:commons + "Beethoven_-_String_Quartet_No._6_in_B_flat_major%2C_Op._18_No._6_-_II._Adagio%2C_ma_non_troppo_%28Musopen_String_Quartet%29.flac" }
  ].map(Object.freeze));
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
