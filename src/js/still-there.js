// "Are you still there?": the card net.js shows a visitor in voice whom it has neither seen nor heard for a while, with
// the time they have left (`show(ms)`, about once a second) until they do anything at all (`hide`). net.js keeps the
// time and hears the input. The button is for a visitor who looks for one, and for a screen reader's press, which
// sends no pointer or key.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};

  let card = null, time = null;
  const show = (ms) => {
    if (!card) {
      card = document.getElementById("still-there");
      time = card.querySelector(".still-there-time");
      card.querySelector("button").addEventListener("click", () => BL.net.wake());
    }
    const s = Math.ceil(ms / 1000);
    time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    card.hidden = false;
  };
  const hide = () => { if (card) card.hidden = true; };

  BL.stillThere = { show, hide };
})();
