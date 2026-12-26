// The Room and the Studio use the same chamfered apron and rear landing.
// Feet on the private loft (8.1 m) are above the underside of its slab.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const edge = x => -9.4 - Math.max(0, Math.abs(x - 4.5) - 14.5) * .4;
  const onDeck = (x, z) => x >= -12.5 && x <= 21.5 && z >= -24.8 && z <= edge(x);
  const restricted = (x, y, z) => y < 7.58 && onDeck(x, z);
  const slotX = slot => (slot % 7 - 3) * 1.25;
  const slotZ = slot => slot < 7 ? 18 : 19.5;
  // Recognize the Room's destination even when another visitor took the first choice.
  const atLanding = (x, y, z) => {
    if (Math.abs(y - 1.4) > .01) return false;
    if (Math.abs(z - 16.5) < .01) return Math.abs(x) < .01;
    for (let i = 0; i < 14; i++) {
      if (Math.abs(z - slotZ(i)) < .01 && Math.abs(x - slotX(i)) < .01) return true;
    }
    return false;
  };
  const landing = (id, players) => {
    // Spread a group across the clear upper landing, away from the door and jukebox.
    for (let i = 0; i < 14; i++) {
      const slot = (id % 14 + i) % 14, x = slotX(slot), z = slotZ(slot);
      let clear = true;
      for (const p of players.values()) {
        if (p.id !== id && p.zone === "dsb-studio" && p.body && Math.hypot(p.x - x, p.z - z) < 1.1) { clear = false; break; }
      }
      if (clear) return { x, y: 1.4, z };
    }
    return { x: 0, y: 1.4, z: 16.5 };
  };
  BL.studioStage = Object.freeze({ edge, onDeck, restricted, landing, atLanding });
})();
