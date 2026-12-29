// A held poker seat away from the Ember Den. A seat sitting out while its player walks (worker/src/games/poker.js `walk`)
// is kept its ten minutes whether or not a page is at the table, so it goes with them out of the den: scene-poker.js
// hands it over as it leaves (`hold`) and takes it back as it enters (`home`, which answers with the table, so the den
// follows it and finds the seat). Between, this card (#held-seat, the den's own Seat held card) shows the time left in
// every other place. Sit back takes them to the den, where the scene sits them in the chair (`home`'s `sitBack`). Give up opens the table's own link (game-net.js) just long enough to stand
// them, as the den's Give up does. Run out, the card goes, as the server lets the seat go. The hold is kept in this
// browser under the account's id (localStorage `oogaboogaland.held-seat.<id>`) until then, so a reload away from the
// den brings the card back once the account is known (`restore`); it is never sent.
//
// A poker or blackjack chair whose player's page went (closed, reloaded, its connection lost) is kept for ten minutes too,
// and the account's look says which (net.js `seat`): a page loading the island or the den goes straight to it (`back`, from
// director.js), and `home` hands the scene its `chair` to sit them in. One loading another place shows the card instead.
// `create({ go })` from director.js -> { hold, home, restore, back }; one card for the page's life.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const GIVE_UP_MS = 10000, LONGEST_S = 15 * 60, VENUE = /^(table-[1-9]|hr-p[1-9]|suite-p[1-9])$/;
  // The venues a chair is kept at with its player's page gone, by kind; the den's index of one's table, and its name.
  const KEPT = { poker: /^(table-[1-8]|hr-p[1-4])$/, blackjack: /^(blackjack-[1-4]|hr-b[1-4])$/ };
  const upstairs = venue => venue.startsWith("hr-"), tableOf = ({ kind, venue }) => Number(venue.slice(-1)) - 1 + (upstairs(venue) ? BL[kind === "poker" ? "pokerRules" : "blackjackRules"].TABLES : 0);
  const placeOf = ({ kind, venue }) => "Seat held \u00b7 " + (upstairs(venue) ? "High Rollers " : "") + (kind === "poker" ? "Table " : "Blackjack ") + venue.slice(-1);
  const key = id => `oogaboogaland.held-seat.${id}`;
  const create = ({ go }) => {
    const card = document.getElementById("held-seat"), ring = card.querySelector(".poker-held-ring"), clock = ring.querySelector("b");
    const title = card.querySelector("strong"), back = card.querySelector('[data-held="back"]'), giveUp = card.querySelector('[data-held="give-up"]');
    // `held`: { table (the den's index), venue, until (ms, this page's clock), full (s, the longest time left seen in the
    // hold), place }, null for none; one shown for `kept` has its `kind` too, and is not put in this browser.
    // `kept`: the chair the server says a table keeps since this account's last page went, until the den has it.
    // `account`: whose hold is shown and kept, the signed-in id it was held or restored under.
    let held = null, kept = null, timer = 0, sitBack = false, link = null, linkTimer = 0, account = null;
    const keep = () => { try { if (held) localStorage.setItem(key(account), JSON.stringify(held)); else if (account !== null) localStorage.removeItem(key(account)); } catch { /* This visit still shows it. */ } };
    const show = (h, place) => {
      held = h; title.textContent = place; card.hidden = false;
      tick(); if (held) timer = setInterval(tick, 1000);
    };
    const clear = () => { if (held?.kind) kept = null; held = null; clearInterval(timer); timer = 0; card.hidden = true; keep(); };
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
      const kind = held.kind || "poker";
      link = BL.gameNet.open(kind, held.venue, { state: msg => {
        const you = kind === "poker" ? msg.s && msg.s.you : msg.s;
        if (!you || !link) return;
        if (you.seat < 0) { closeLink(); clear(); BL.hud.toast("Seat given up. Your chips are back with you."); return; }
        if (!sent) sent = link.send({ t: kind === "poker" ? "stand" : "leave" });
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
      /** A hold kept from before a reload, or else a chair the server keeps, shown for the account signed in, outside the
       *  den (it shows its own). */
      restore() {
        const me = BL.net.state.me, seat = BL.net.state.seat;
        if (held || !me || document.body.dataset.activeScene === "poker") return;
        let h = null;
        try { h = JSON.parse(localStorage.getItem(key(me.id))); } catch { /* Nothing kept here. */ }
        account = me.id;
        const until = seat ? (seat.until - Date.now()) / 1000 : 0;
        if (seat && Object.hasOwn(KEPT, seat.kind) && KEPT[seat.kind].test(seat.venue) && until > 0 && until <= LONGEST_S) kept = seat;
        const own = () => { if (kept) show({ kind: kept.kind, venue: kept.venue, until: kept.until, full: Math.max(1, until), place: placeOf(kept) }, placeOf(kept)); };
        const left = h && typeof h === "object" ? (h.until - Date.now()) / 1000 : 0;
        if (!h || !Number.isInteger(h.table) || h.table < 0 || h.table > 63 || typeof h.venue !== "string" || !VENUE.test(h.venue) || !Number.isFinite(h.until) || !(left > 0 && left <= LONGEST_S) ||
          !Number.isFinite(h.full) || h.full < 1 || h.full > LONGEST_S || typeof h.place !== "string" || h.place.length > 80) { if (h !== null) keep(); own(); return; }
        show({ table: h.table, venue: h.venue, until: h.until, full: h.full, place: h.place }, h.place);
      },
      /** Whether a page loading now goes to the den for the chair the server keeps, to be sat down in it (`home`). */
      back: () => !!kept && (sitBack = true),
      /** Back in the den, which shows its own card: this one goes. The table held, to follow (-1 none), whether Sit back
       *  brought them (`sitBack`), to sit them down, and the chair the server keeps, which they sit down in however they
       *  came, `chair { kind, table, upstairs }` or null; null with nothing held. */
      home() {
        const chair = kept && kept.until > Date.now() ? { kind: kept.kind, table: tableOf(kept), upstairs: upstairs(kept.venue) } : null;
        const back = held || chair ? { table: held && !held.kind ? held.table : -1, sitBack, chair } : null;
        sitBack = false; kept = null; if (BL.net.state.me) account = BL.net.state.me.id; closeLink(); clear(); return back;
      }
    };
  };
  BL.heldSeat = { create };
})();
