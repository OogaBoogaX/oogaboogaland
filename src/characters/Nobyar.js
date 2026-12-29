(() => {
  "use strict";
  const BL = window.BL;
  BL.characters.add({
    handle: "Nobyar",
    display: "Raybon",
    joined: 1797359086,
    lastCommit: 1797359086,
    look: { build: "normal", skin: "#e8a890", hair: "#c3c6c9", fur: "#c3c6c9", eyeColor: "#4a6b8a", face: "nose", cleanShaven: true, bald: true, height: 1.08 },
    voice: { poke: "Ooga! Mind the chain.", idle: ["Ooga build.", "Ahoy from the ship room.", "Stack sats, Ooga.", "Gold chain, silver hair, all Ooga."] },
    dress: {
      torso(k, v) {
        const shirt = k.jit(k.color("#1c1c20"), k.color("#26262b"), 0.15);
        const gold = k.jit(k.color("#e0b23a"), k.color("#b8891e"), 0.3);
        v.fill(0, 8, 0, 7, 0, 5, shirt);
        for (const [x, y] of [[2, 7], [2, 6], [3, 5], [4, 5], [5, 5], [6, 6], [6, 7]]) v.set(x, y, 5, gold());
      },
      crown(k, v) {
        v.fill(-1, 7, 7, 8, -1, 5, k.hairJ);
        v.fill(0, 6, 9, 9, 0, 4, k.hairJ);
        v.fill(-1, -1, 4, 6, -1, 3, k.hairJ);
        v.fill(7, 7, 4, 6, -1, 3, k.hairJ);
        v.fill(-1, 7, 3, 6, -1, -1, k.hairJ);
        v.fill(3, 7, 6, 6, 5, 5, k.hairJ);
      },
      mark(k, v) {
        const tache = k.color("#bdbdb6");
        v.fill(2, 4, 1, 1, 6, 6, tache);
        v.set(1, 1, 6, tache);
        v.set(5, 1, 6, tache);
      }
    }
  });
})();
