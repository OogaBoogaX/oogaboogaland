// A held poker seat away from the Ember Den. A seat sitting out while its player walks (worker/src/games/poker.js `walk`)
// is kept its ten minutes whether or not a page is at the table, so it goes with them out of the den: scene-poker.js
// hands it over as it leaves (`hold`) and takes it back as it enters (`home`, which answers with the table, so the den
// follows it and finds the seat). Between, this card (#held-seat, the den's own Seat held card) shows the time left in
// every other place. Sit back takes them to the den, where the scene sits them in the chair (`home`'s `sitBack`). Give up opens the table's own link (game-net.js) just long enough to stand
// them, as the den's Give up does. Run out, the card goes, as the server lets the seat go. The hold is kept in this
// browser under the account's id (localStorage `oogaboogaland.held-seat.<id>`) until then, so a reload away from the
// den brings the card back once the account is known (`restore`); it is never sent.
// `create({ go })` from director.js -> { hold, home, restore }; one card for the page's life.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const GIVE_UP_MS = 10000, LONGEST_S = 15 * 60, VENUE = /^(table-[1-9]|hr-p[1-9]|suite-p[1-9])$/;
  const key = id => `oogaboogaland.held-seat.${id}`;
  const create = ({ go }) => {
    const card = document.getElementById("held-seat"), ring = card.querySelector(".poker-held-ring"), clock = ring.querySelector("b");
    const title = card.querySelector("strong"), back = card.querySelector('[data-held="back"]'), giveUp = card.querySelector('[data-held="give-up"]');
    // `held`: { table (the den's index), venue, until (ms, this page's clock), full (s, the longest time left seen in the
    // hold), place }, null for none.
    // `account`: whose hold is shown and kept, the signed-in id it was held or restored under.
    let held = null, timer = 0, sitBack = false, link = null, linkTimer = 0, account = null;
    const keep = () => { try { if (held) localStorage.setItem(key(account), JSON.stringify(held)); else if (account !== null) localStorage.removeItem(key(account)); } catch { /* This visit still shows it. */ } };
    const show = (h, place) => {
      held = h; title.textContent = place; card.hidden = false;
      tick(); if (held) timer = setInterval(tick, 1000);
    };
    const clear = () => { held = null; clearInterval(timer); timer = 0; card.hidden = true; keep(); };
    const closeLink = () => { clearTimeout(linkTimer); linkTimer = 0; if (link) link.close(); link = null; giveUp.disabled = false; };
    const tick = () => {
      const left = Math.max(0, Math.ceil((held.until - Date.now()) / 1000));
      if (!left) { closeLink(); clear(); BL.hud.toast("Your held seat was let go. Your chips are back with you."); return; }
      clock.textContent = `${(left / 60) | 0}:${String(left % 60).padStart(2, "0")}`;
      ring.style.setProperty("--held", Math.min(1, left / held.full));
    };
    back.addEventListener("click", () => {
      if (!held) return;
      if (!go("poker")) { BL.hud.toast("Wait for the room to open and try again."); return; }
      sitBack = true;
    });
    giveUp.addEventListener("click", () => {
      if (!held || link) return;
      giveUp.disabled = true;
      let sent = false;
      // The first state says where the seat stands: still held, it is stood up from; already gone, there is nothing to do.
      link = BL.gameNet.open("poker", held.venue, { state: msg => {
        const you = msg.s && msg.s.you;
        if (!you || !link) return;
        if (you.seat < 0) { closeLink(); clear(); BL.hud.toast("Seat given up. Your chips are back with you."); return; }
        if (!sent) sent = link.send({ t: "stand" });
      } });
      linkTimer = setTimeout(() => { closeLink(); BL.hud.toast("The table did not answer. Try again."); }, GIVE_UP_MS);
    });
    return {
      /** The seat held at the den's table `table` (`venue` on the server) until `until` (ms, Date.now's clock), `full` s its
       *  longest time left, named `place`. */
      hold({ table, venue, until, full, place }) {
        closeLink(); clear();
        account = BL.net.state.me ? BL.net.state.me.id : null;
        show({ table, venue, until, full: Math.max(1, full, (until - Date.now()) / 1000), place }, place);
        if (held && account !== null) keep();
      },
      /** A hold kept from before a reload, shown again for the account signed in, outside the den (it shows its own). */
      restore() {
        const me = BL.net.state.me;
        if (held || !me || document.body.dataset.activeScene === "poker") return;
        let h = null;
        try { h = JSON.parse(localStorage.getItem(key(me.id))); } catch { return; }
        account = me.id;
        const left = h && typeof h === "object" ? (h.until - Date.now()) / 1000 : 0;
        if (!h || !Number.isInteger(h.table) || h.table < 0 || h.table > 63 || typeof h.venue !== "string" || !VENUE.test(h.venue) || !Number.isFinite(h.until) || !(left > 0 && left <= LONGEST_S) ||
          !Number.isFinite(h.full) || h.full < 1 || h.full > LONGEST_S || typeof h.place !== "string" || h.place.length > 80) { if (h !== null) keep(); return; }
        show({ table: h.table, venue: h.venue, until: h.until, full: h.full, place: h.place }, h.place);
      },
      /** Back in the den, which shows its own card: this one goes. The table held, to follow, and whether Sit back brought
       *  them (`sitBack`), to sit them down; null with nothing held. */
      home() {
        const back = held ? { table: held.table, sitBack } : null;
        sitBack = false; if (BL.net.state.me) account = BL.net.state.me.id; closeLink(); clear(); return back;
      }
    };
  };
  BL.heldSeat = { create };
})();
