// The Ember Den's live tables: `create` follows the external play-chip service over poker-worker.js (the encrypted-deck
// protocol), unless the page asks for the tables the Worker hosts itself (`hosted`), when it follows those instead
// (`createHosted`). Both give scene-poker.js the same face: `tables`, `connect`, `action` and the getters below.
(() => {
  "use strict";
  const BL = window.BL;
  // The hosted tables (worker/src/games/poker.js, #962): every signed-in visitor where the Worker offers the kind
  // (/api/me's `games`). They are the only tables a signed-in visitor plays: no practice while signed in.
  const hosted = () => !!BL.net && !!BL.net.state.me && BL.net.state.games.includes("poker");
  const SUMMARY_MS = 20000;
  const blank = () => BL.pokerRules.create().snapshot();
  const fairOf = phase => phase === "waiting" ? "idle" : phase === "showdown" ? "complete" : "betting";
  // A table the page does not follow, from the lobby's public summary (/api/games/poker): who sits where with what, the
  // pot, the phase and the board; every hand in play face down. It carries no presentation sequence, so the dealer puts it
  // in place from what it shows (`poker-deal.js` `snapOld`) rather than from an empty list of events.
  const fromSummary = (s, i) => {
    const snap = blank();
    delete snap.sequence;
    if (!s || !Array.isArray(s.seats) || s.seats.length !== snap.seats.length) return { ...snap, fairPhase: "idle" };
    snap.phase = typeof s.phase === "string" ? s.phase : "waiting"; snap.hand = Number(s.hand) || 0; snap.pot = Number(s.pot) || 0;
    snap.board = Array.isArray(s.board) ? s.board.slice(0, 5) : [];
    if (Array.isArray(s.blinds) && s.blinds.length === 2 && s.blinds.every(b => b > 0)) snap.blinds = s.blinds.map(Number);
    snap.seats = s.seats.map((x, k) => x ? { id: x.bot ? BL.pokerCarry.botId(i, k) : `seat-${k}`, name: String(x.name), bot: !!x.bot, style: Number.isInteger(x.style) ? x.style : 0, stack: Number(x.stack) || 0,
      inHand: !!x.inHand, folded: !!x.folded, roundBet: Number(x.roundBet) || 0, totalBet: Number(x.totalBet) || 0, lastAction: "", cards: x.inHand ? [null, null] : [] } : null);
    return { ...snap, fairPhase: fairOf(snap.phase) };
  };
  // Keep the seed through the record, and the first cards actually displayed, across reloads. Bounded to the
  // last 50 hands, including interrupted setups; storage refusal must not pretend this page kept evidence.
  const MINE_KEY = "ooga-poker-mine", MINE_KEPT = 50, MISDEAL_SHOWN_MS = 4000;
  const stored = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
  const storeSet = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const mineList = () => { const x = stored(localStorage, MINE_KEY); return Array.isArray(x) ? x.filter(e => e && typeof e === "object") : []; };
  const mineOf = (table, nonce) => mineList().find(x => x.table === table && x.nonce === nonce);
  const keep = (table, nonce, fields) => {
    const list = mineList(), old = list.find(x => x.table === table && x.nonce === nonce);
    const value = { ...old, table, nonce, ...fields };
    if (!storeSet(localStorage, MINE_KEY, [...list.filter(x => x !== old), value].slice(-MINE_KEPT))) throw new Error("This page could not save its hand evidence");
    return value;
  };
  const sameOpening = (a, b) => a.slot === b.slot && a.position === b.position && a.card === b.card && a.salt === b.salt;
  const keepMine = (table, hand, cards) => {
    if (!hand || !Array.isArray(hand.mine) || !hand.mine.length) return;
    const old = mineOf(table, hand.nonce), mine = old && old.mine || hand.mine;
    let problem = old && old.problem || "";
    if (old && old.commitment && hand.you && old.seat !== hand.you.seat) problem = "The table changed your seed seat";
    if (!Array.isArray(cards) || cards.length !== mine.length || mine.some((o, i) => cards[i] !== o.card || !sameOpening(o, hand.mine[i] || {}))) problem = "Your displayed hole cards changed or disagree with their openings";
    keep(table, hand.nonce, { mine, problem, seat: old && Number.isInteger(old.seat) ? old.seat : hand.you && hand.you.seat });
  };
  // Never discard this page's opening just because the public showdown also opens the slot.
  const withMine = record => {
    const kept = record && mineOf(record.table, record.nonce);
    if (!kept) return record;
    if (kept.problem) throw new Error(kept.problem);
    const openings = Array.isArray(record.openings) ? record.openings : [], mine = kept.mine || [];
    for (const o of mine) for (const shown of openings) if (o.slot === shown.slot && !sameOpening(o, shown)) throw new Error("The record disagrees with your hole cards");
    const part = Array.isArray(record.seeds) && record.seeds.find(s => s.seat === kept.seat);
    let seedNotice = "";
    if (kept.commitment && part && part.state === "revealed") {
      if (part.seed !== kept.seed || part.commitment !== kept.commitment || record.deck !== kept.deck) throw new Error("The record changed your seed or its commitment");
    } else if (Number.isInteger(kept.seat)) seedNotice = `Your seed wasn't used this hand (${part ? part.state : "missing"})`;
    const have = new Set(openings.map(o => o.slot));
    return { ...record, openings: openings.concat(mine.filter(o => !have.has(o.slot))), you: mine.map(o => o.slot), seedNotice };
  };
  const proofWords = check => check.ok && check.kind === "blind" ? `Blind record checked · ${check.opened} public cards match the agreed deck · betting and departures are table-reported` : check.ok ? `Hand checked · ${check.opened} cards match the deck committed before the deal${check.seeds ? ` · shuffled by ${check.seeds} player seed${check.seeds === 1 ? "" : "s"}` : " · dealt without player seeds"}` : `Hand record does not check: ${check.problems[0]}`;
  // One table followed at a time over its game-net.js socket (the one the visitor watches or sits at; `watch` moves it),
  // the rest from the lobby's summaries every SUMMARY_MS while shown. The server deals and keeps the clocks.
  // A table nobody sits at deals nothing on the server: its NPCs play on this page alone, at the page's own practice
  // table (`local`, the rules object scene-poker.js steps as it steps practice), until someone sits there. `tables[i]` is
  // whichever of the two table i is now (`local(i)`); a change calls `swapped(i)` first, and a local hand under way is
  // called off as the server's table takes over, so it never comes back half played.
  const createHosted = (changed, notice, local = null, swapped = () => {}) => {
    const count = BL.pokerCarry.npcSeats.length;
    const snapshots = Array.from({ length: count }, () => ({ ...blank(), fairPhase: "idle" })), revisions = new Array(count).fill(0);
    const remote = snapshots.map((_, i) => ({ snapshot: () => snapshots[i], get version() { return revisions[i]; }, get playing() { return !["waiting", "showdown"].includes(snapshots[i].phase); } }));
    // Whether the server's table i has anyone seated (its host, or anyone in a chair): from the followed table's state,
    // else from the lobby's summaries. Unknown counts as nobody, so the page plays the NPCs until it hears otherwise.
    const served = new Uint8Array(count);
    const tables = remote.map((t, i) => local ? local[i] : t);
    const place = i => {
      const want = !local || served[i] ? remote[i] : local[i];
      if (tables[i] === want) return;
      if (want === remote[i] && local[i].playing) { try { local[i].abort(); } catch { /* nothing dealt to call off */ } }
      tables[i] = want; swapped(i);
    };
    // The table version a move was sent at, until the server's state answers it (moved on, or `you.ack` refusing it).
    let link = null, selected = 0, last = null, failed = false, account = null, summaryTimer = 0, pending = -1;
    // Seated and in the game: not watching from the chair, sitting out or leaving. Only then does a hidden page play on.
    const playing = () => {
      const you = last && last.you, seat = you && you.seat >= 0 ? last.game.seats[you.seat] : null;
      return !!seat && !you.look && !you.standing && seat.state !== "sittingOut";
    };
    // At a blind table (#974, poker-blind-seat.js): this page's seat in the encrypted deck, whose key never leaves it.
    let blindSeat = null, blindWork = false, blindAgain = false, blindTimer = 0;
    const checkRecord = r => r && r.kind === "blind" ? BL.pokerBlindSeat.verify(r) : Promise.resolve(BL.pokerProof.verify(r));
    const blindView = s => s && (s.blind || blindSeat?.hand?.observed?.hand === s.game.hand && { phase: "play", n: blindSeat.hand.n });
    const stopBlind = e => { clearInterval(blindTimer); blindTimer = 0; failed = true; if (link) link.close(); notice("Blind deal stopped: " + e.message); changed(); };
    const blindAct = s => {
      const view = blindView(s);
      if (failed || !blindSeat || !view) return;
      if (blindWork) { blindAgain = true; return; }
      blindWork = true;
      const client = blindSeat;
      client.act(view, s.you ? s.you.seat : -1, s.game).then(() => {
        if (client !== blindSeat || !last) return;
        snapshots[selected] = { ...snapshots[selected], ...ownCards(last), clock: snapshots[selected].clock }; revisions[selected]++; changed();
      }).catch(e => { if (client === blindSeat) stopBlind(e); }).finally(() => {
        if (client !== blindSeat) return;
        blindWork = false;
        if (failed) return;
        warnIdentity();
        if (blindAgain) { blindAgain = false; blindAct(last); }
      });
    };
    // A player whose device identity this browser has not seen for them before, when it had pinned another: said once a
    // hand, with the code to compare by voice (poker-identity.js).
    let warned = "";
    const warnIdentity = () => {
      const id = blindSeat && blindSeat.identity();
      if (!id || !id.changed.length) return;
      const key = blindSeat.hand.n + id.changed.join(",");
      if (warned === key) return;
      warned = key;
      notice(`${id.changed.join(", ")} ${id.changed.length === 1 ? "is" : "are"} playing from a device this browser has not seen for them. Compare the hand code by voice before trusting this hand.`);
    };
    // This seat's own two cards, opened here, in place of the face-down pair the table sends.
    const ownCards = (s) => {
      if (!blindSeat || !blindView(s)) return s.game;
      const visible = blindSeat.visible(s.game);
      if (!s.you || s.you.seat < 0) return visible;
      const cards = blindSeat.cards(s.you.seat, s.game);
      if (!cards || cards.some(c => c === null)) return visible;
      const seats = visible.seats.slice(), own = seats[s.you.seat];
      if (own) seats[s.you.seat] = { ...own, cards };
      return { ...visible, seats };
    };
    // This page's part in the next hand's proof: the nonces it has answered and revealed.
    let answered = "", revealed = "", seedNotice = "", checkedId = "", checkingId = "";
    const takePart = (i, s) => {
      const p = s.proof, n = p && p.next;
      if (p && p.hand) {
        const own = s.you && s.game.seats[s.you.seat];
        keepMine(i, p.hand, own && own.cards);
        const part = p.hand.you;
        seedNotice = part && part.state !== "revealed" ? `Your seed wasn't used this hand (${part.state})` : "";
      }
      if (p && p.misdeal && p.misdeal.nonce) {
        const kept = mineOf(i, p.misdeal.nonce);
        if (kept && kept.revealSent && p.misdeal.reason === "reveal-missing" && p.misdeal.seats.includes(kept.seat)) seedNotice = "Your reveal was sent; the table says it didn't arrive";
      }
      // Check the record as soon as it arrives, even when the player does not press Verify.
      if (p && p.last && p.last !== checkedId && p.last !== checkingId) {
        const id = p.last; checkingId = id;
        record().then(async r => {
          const check = await checkRecord(r);
          if (selected !== i) return;
          checkedId = id;
          if (r.seedNotice) seedNotice = r.seedNotice;
          if (!check.ok) notice(proofWords(check) + (r.seedNotice ? " · " + r.seedNotice : ""));
          else if (r.seedNotice) notice(r.seedNotice);
          changed();
        }).catch(e => { if (selected === i) { checkedId = id; notice(e.message); } }).finally(() => { if (checkingId === id) checkingId = ""; });
      }
      if (!n || !n.you || !link) return;
      if (n.phase === "commit" && n.you.state === "asked" && answered !== n.nonce) {
        let part = mineOf(i, n.nonce);
        if (!part) part = keep(i, n.nonce, { seat: n.you.seat, deck: n.deck, ...(document.hidden ? { seed: null, commitment: null } : BL.pokerProof.commit(i, n.nonce, n.deck, n.you.seat)) });
        if (part.deck !== n.deck || part.seat !== n.you.seat) throw new Error("The table changed your seed request");
        if (link.send({ t: "seed", n: n.nonce, c: part.commitment })) answered = n.nonce;
      }
      if (n.phase === "reveal" && n.you.state === "committed" && revealed !== n.nonce) {
        const part = mineOf(i, n.nonce);
        if (!part || typeof part.seed !== "string") return;
        if (part.deck !== n.deck || part.seat !== n.you.seat) throw new Error("The table changed your seed request");
        if (link.send({ t: "reveal", n: n.nonce, s: part.seed })) {
          revealed = n.nonce;
          keep(i, n.nonce, { revealSent: true });
        }
      }
    };
    // The fairness line's phase (poker-hud.js `fairName`): proving the next deal, a misdeal just now, the hand in play
    // shuffled by seeds, without them or by the table alone (one person and NPCs), and a hand recorded.
    const fairPhase = () => {
      const p = last && last.proof, phase = last ? last.game.phase : "waiting", b = last && last.blind;
      // A blind table's setup and shares, in the encrypted deck's own words (poker-hud.js `fairName`).
      if (b) return b.phase === "keys" ? "keys" : b.phase === "shuffle" ? "shuffle" : b.phase !== "play" ? "ack" : last.game.board.some(c => c === null) ? "board" : "betting";
      if (!p) return fairOf(phase);
      if (p.misdeal && Date.now() - p.misdeal.at < MISDEAL_SHOWN_MS) return p.misdeal.reason === "restored-stale" || p.misdeal.reason === "save-failed" || p.misdeal.reason === "deploy" ? "void" : "misdeal";
      if (phase === "waiting" || phase === "showdown") return p.next && p.next.phase !== "ready" ? "shuffle" : p.last ? "complete" : "idle";
      return !p.hand ? "server" : p.hand.seedless ? "seedless" : "betting";
    };
    const record = async () => {
      const id = last && last.proof && last.proof.last;
      if (!id) throw new Error("No hand has been recorded at this table yet");
      const r = await fetch(`/api/games/poker/table-${selected + 1}/hands/${id}`).catch(() => null);
      const body = r && r.ok ? await r.json().catch(() => null) : null;
      if (!body) throw new Error("The hand's record could not be read");
      return body.kind === "blind" ? body : withMine(body);
    };
    const follow = i => {
      if (link) link.close();
      clearInterval(blindTimer); blindTimer = 0; blindWork = blindAgain = false;
      selected = i; last = null; pending = -1; answered = revealed = seedNotice = checkedId = checkingId = "";
      if (blindSeat) blindSeat.dispose();
      const client = BL.pokerBlindSeat ? BL.pokerBlindSeat.create({ table: i, send: m => client === blindSeat && link && link.send(m), login: BL.net.state.me ? BL.net.state.me.login : "" }) : null;
      blindSeat = client;
      const other = msg => {
        if (msg.t !== "blind" || !client || client !== blindSeat) return;
        try { client.heard(msg); } catch (e) { stopBlind(e); return; }
        if (!last) return;
        blindAct(last);
        snapshots[i] = { ...snapshots[i], ...ownCards(last), clock: snapshots[i].clock };
        revisions[i]++; changed();
      };
      link = BL.gameNet.open("poker", `table-${i + 1}`, { keep: playing, other, state: msg => {
        const s = msg.s;
        if (!s || s.v !== 1 || s.table !== i) return;
        if (pending >= 0 && (s.game.version !== pending || s.you && s.you.ack === pending)) pending = -1;
        // The server keeps the turn's clocks itself (`s.clock`, ms on its clock): they stand in for the rules' own practice
        // clock, which it never ticks, as the panel and seated view draw one, in seconds on the server's clock (`now`), with
        // the table's own action clock (`span`, the host's time to act).
        const c = s.clock;
        served[i] = s.setup && s.setup.hosted || s.game.seats.some(x => x && !x.bot) ? 1 : 0; place(i);
        last = s; snapshots[i] = { ...ownCards(s), clock: c ? { seat: c.seat, actEnd: c.actionAt / 1000, bankEnd: c.bankAt / 1000, bankLeft: (c.bankAt - c.actionAt) / 1000,
          span: s.setup ? s.setup.act : BL.pokerRules.ACT_TIME } : null, fairPhase: fairOf(s.game.phase), ...(s.cut ? { cut: true } : null) }; revisions[i]++;
        try { takePart(i, s); } catch (e) { notice(e.message); }
        if (s.blind && !blindTimer) blindTimer = setInterval(() => blindAct(last), 1000);
        if (!s.blind && blindTimer) { clearInterval(blindTimer); blindTimer = 0; }
        blindAct(s);
        changed();
      } });
      changed();
    };
    const readSummaries = async () => {
      const r = await fetch("/api/games/poker").catch(() => null);
      const body = r && r.ok ? await r.json().catch(() => null) : null;
      if (!body || !body.venues || !link) return;
      for (let i = 0; i < count; i++) if (i !== selected) {
        const v = body.venues[`table-${i + 1}`];
        snapshots[i] = fromSummary(v, i); revisions[i]++;
        served[i] = v && v.people > 0 ? 1 : 0; place(i);
      }
      changed();
    };
    const send = m => { if (failed || !link || !link.send(m)) throw new Error("Wait for the live table to reconnect"); };
    const hand = () => snapshots[selected].hand;
    // A move carries the version it was chosen at; the server refuses it once the table has moved on.
    const act = (a, expectedVersion, n) => {
      if (pending >= 0) throw new Error("Your previous move is still being confirmed");
      const v = Number.isSafeInteger(expectedVersion) ? expectedVersion : snapshots[selected].version;
      send(a === "raise" ? { t: "act", a, n, h: hand(), v } : { t: "act", a, h: hand(), v });
      if (blindSeat && last && last.you) blindSeat.action(a, n, last.you.seat, snapshots[selected]);
      pending = v; changed();
    };
    return { tables,
      refreshBank: () => link?.send({ t: "balance" }),
      local: i => tables[i] !== remote[i],
      async connect(table) {
        account = BL.net.state.me ? String(BL.net.state.me.id) : null;
        follow(table);
        readSummaries();
        summaryTimer = setInterval(() => { if (!document.hidden) readSummaries(); }, SUMMARY_MS);
      },
      action(name, value, expectedVersion) {
        if (name === "watch") { if (Number.isInteger(value) && value >= 0 && value < count && value !== selected) follow(value); return; }
        // (`look`: the chair alone, watching; the chips, as many as `value` asks for, come with `post` or `wait`, worker/src/games/poker.js)
        const plan = value && (value.plan === "wait" || value.plan === "look") ? value.plan : "post";
        const style = value && Number.isInteger(value.style) ? { style: value.style } : null;
        if (name === "seat") send({ t: "sit", seat: value && Number.isInteger(value.seat) ? value.seat : -1, plan, ...style });
        else if (name === "join" || name === "quick") send({ t: "sit", plan, ...style });
        // The visitor's chip stacking style, shown on their seat at once; and their table's rules, when they host it.
        else if (name === "chips") send({ t: "style", style: value });
        else if (name === "setup") send({ t: "setup", blinds: value.blinds, act: value.act, bots: value.bots, stack: value.stack, pace: value.pace || 0 });
        // The next hand wanted now: dealt once enough of the players ask.
        else if (name === "deal-now") send({ t: "deal" });
        else if (name === "post" || name === "wait") send({ t: "plan", plan: name, ...(value > 0 ? { chips: value } : null) });
        else if (name === "depart" || name === "stand") send({ t: "stand" });
        else if (name === "refill") send({ t: "refill" });
        // Sitting out and back (at once between hands, else from the next deal; asked again, taken back).
        else if (name === "sitout" || name === "back") send({ t: name });
        // Showing the visitor's cards once a hand they won by folds is over.
        else if (name === "show") send({ t: "show" });
        else if (name === "fold") act("fold", expectedVersion);
        else if (name === "call") { const l = snapshots[selected].legal; act(l && l.check ? "check" : "call", expectedVersion); }
        else if (name === "raise") act("raise", expectedVersion, value);
        else if (name === "verify") {
          Promise.resolve().then(() => value ? value.kind === "blind" ? value : withMine(value) : record()).then(async r => notice(proofWords(await checkRecord(r)) + (r.seedNotice ? " · " + r.seedNotice : ""))).catch(e => notice(e.message));
        } else if (name === "export") record().then(r => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: "application/json" })), a = document.createElement("a");
          a.href = url; a.download = `ember-den-table-${selected + 1}-hand-${r.hand}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, e => notice(e.message));
        else throw new Error("The server deals at these tables; there is nothing to " + name);
      },
      get identity() { return link && link.id > 0 ? `u${link.id}` : ""; },
      get table() { return selected; }, get account() { return account; },
      // A wish to sit out (1) or come back (2) at the next deal, and when a seat sitting out is let go (s on the server's
      // clock, 0 for none), worker/src/games/poker.js.
      get sitWish() { return last && last.you ? last.you.out || 0 : 0; },
      get releaseAt() { return last && last.you && last.you.releaseAt ? last.you.releaseAt / 1000 : 0; },
      // When the next hand is dealt (s on the server's clock, 0 unknown), and who wants it now: `{ votes, need }`, null in a hand.
      get nextAt() { return last && last.nextHandAt ? last.nextHandAt / 1000 : 0; },
      get hurry() { return last && last.hurry && Number.isInteger(last.hurry.need) ? last.hurry : null; }, get hurried() { return !!(last && last.you && last.you.hurried); },
      // Watching from the chair, yet to get chips; and a seat asked for that the server gives once the hand ends.
      get looking() { return !!(last && last.you && last.you.seat >= 0 && last.you.look); },
      // The chips the visitor may still bring to their seat (-1 not counted yet), how many of them free, and a draw under way.
      get purse() { return last && last.you ? last.you.chips : -1; }, get free() { return last && last.you ? last.you.free : 0; },
      // All the visitor's chips but those on their seat here, -1 not counted yet.
      get rest() { return last && last.you && Number.isSafeInteger(last.you.rest) ? last.you.rest : -1; },
      // How many of those are at another table, as last counted.
      get afar() { return last && last.you && last.you.afar > 0 ? last.you.afar : 0; },
      // Every free chip the visitor was ever given, -1 not known yet.
      get given() { return last && last.you && Number.isSafeInteger(last.you.given) ? last.you.given : -1; },
      // The total the visitor is topped up to for free, 0 not known yet.
      get full() { return last && last.you && last.you.full || 0; },
      // The cashier's answers so far, and what the last one gave.
      get tops() { return last && last.you && last.you.tops || 0; }, get topped() { return last && last.you && last.you.topped || 0; },
      get buying() { return !!(last && last.you && last.you.buying); },
      get asked() { return !!(last && last.you && last.you.seat < 0 && last.you.pending); },
      get departing() { return !!(last && last.you && last.you.seat >= 0 && last.you.standing); },
      get playing() { return playing(); },
      // The followed table's rules (`{ blinds, act, bots, hosted }`, worker/src/games/poker.js) and whether the visitor hosts it.
      get setup() { return last && last.setup || null; }, get host() { return !!(last && last.you && last.you.host); },
      get fairness() {
        const p = last && last.proof, hand = p && (p.hand || p.next);
        const id = last && last.blind && blindSeat ? blindSeat.identity() : null;
        return { phase: last ? fairPhase() : "idle", note: [seedNotice, last && (last.blind || blindView(last)) ? "Experimental · the table can still read hands by misreporting play" : ""].filter(Boolean).join(" · "), root: hand ? hand.deck : "", exportable: !!(p && p.last), code: id ? id.code : "", changed: id ? id.changed : [] };
      },
      get connection() { return failed || link && link.state === "refused" ? "failed" : link && link.state === "live" ? "live" : "connecting"; },
      // A move in flight; a dropped link lets it go, since the state after the reconnect answers for the table.
      get busy() { if (pending >= 0 && (!link || link.state !== "live")) pending = -1; return pending >= 0; },
      get deadline() { return last && last.clock ? last.clock.bankAt : null; },
      // The open turn's clocks and the hand's timed events (worker/src/games/poker-play.js), on the server's clock.
      get clock() { return last ? last.clock : null; }, get play() { return last ? last.play || [] : []; },
      // The server's clock, s, the snapshots' `clock` is kept in.
      now: () => link ? link.serverNow() / 1000 : 0,
      get connected() { return !!link && link.state === "live" && !failed; },
      // A seat may post or wait for the big blind here (the external tables take no such choice).
      plans: true, serverDeals: true,
      disconnect(message) { failed = true; if (link) link.close(); changed(); notice(message); },
      dispose() { clearInterval(summaryTimer); clearInterval(blindTimer); if (blindSeat) blindSeat.dispose(); blindSeat = null; if (link) link.close(); link = null; } };
  };
  const external = (changed, notice) => {
    let worker = null, identity = "", revision = 0, fairness = null, connected = false, failed = false;
    let selected = 0, account = null, departing = false;
    let connection = "connecting", deadline = null, nextRequest = 0, pendingRequest = 0, transientNotice = false;
    const lifetime = new AbortController();
    const TABLES = BL.pokerRules.TABLES;
    const snapshots = Array.from({ length: TABLES }, () => BL.pokerRules.create().snapshot());
    const phases = new Array(TABLES).fill("idle");
    const tables = snapshots.map((_, i) => ({ snapshot: () => snapshots[i], get version() { return revision; }, get playing() { return !["idle", "complete", "aborted"].includes(phases[i]); } }));
    const action = (name, value, expectedVersion) => {
      if (!connected || failed || connection !== "live") throw new Error("Wait for the live table to reconnect");
      if (pendingRequest) throw new Error("Your previous move is still being confirmed");
      pendingRequest = ++nextRequest;
      worker.postMessage({ type: "action", requestId: pendingRequest, name, value, expectedVersion }); changed();
    };
    const connect = async table => {
      if (worker) return;
      if (!/^https?:$/.test(location.protocol)) throw new Error("Live tables are available when this floor is served by the poker service");
      const r = await fetch("/poker/api/health", { cache: "no-store", signal: lifetime.signal });
      const health = await r.json().catch(() => ({}));
      if (!r.ok || !health.experimental) throw new Error(health.error || "Live tables are unavailable at this address");
      account = health.account; selected = table;
      worker = new Worker("/poker/worker.js");
      worker.onerror = () => { failed = true; connection = "failed"; fairness = { ...fairness, phase: "failed" }; changed(); notice("Live connection stopped. Reconnect to recover your seat."); };
      worker.onmessage = event => {
        if (failed) return;
        const m = event.data;
        if (m.type === "connected") { identity = m.identity; selected = m.table; connected = true; changed(); }
        if (m.type === "notice") { transientNotice = false; notice(m.message); }
        if (m.type === "progress") { transientNotice = true; notice(m.message); }
        if (m.type === "connection") { connection = m.status; changed(); }
        if (m.type === "fatal") { failed = true; connection = "failed"; fairness = { ...fairness, phase: "failed" }; changed(); notice(m.message); }
        if (m.type === "state") {
          const p = m.packet; departing = !!p.departing; fairness = p.fairness; connection = "live"; deadline = p.deadline;
          if (pendingRequest && p.acknowledged >= pendingRequest) pendingRequest = 0;
          if (transientNotice) { transientNotice = false; notice(""); }
          // A host holds every table under the rules' TABLE_MAX (the chips' pool is sized from it): one past it is a
          // broken host, and the floor stops rather than drawing it.
          if (p.tables.some(t => t.state.seats.reduce((n, seat) => n + (seat ? seat.stack + seat.totalBet : 0), 0) > BL.pokerRules.TABLE_MAX)) {
            failed = true; connection = "failed"; fairness = { ...fairness, phase: "failed" }; changed(); notice("Live table sent more chips than a table holds. Reconnect to recover your seat."); return;
          }
          // A host that keeps no per-seat clock or seat states yet sends neither: no clock, and every seat reads as
          // playing (the panel reads a seat's missing `state` as "playing").
          for (let i = 0; i < TABLES; i++) {
            snapshots[i] = { clock: null, ...p.tables[i].state, fairPhase: p.tables[i].phase }; phases[i] = p.tables[i].phase;
            // A seat's stacking style crosses here from the host: one that is not a style takes the seat's hashed one.
            for (const seat of snapshots[i].seats) if (seat) seat.style = BL.pokerRules.chipStyle(seat.style, seat.id, seat.name);
          }
          revision++; changed();
        }
        if (m.type === "record") {
          const blob = new Blob([JSON.stringify(m.record)], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
          a.href = url; a.download = `banana-poker-table-${m.record.table + 1}-hand-${m.record.initial.epoch + 1}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      };
      worker.postMessage({ type: "connect", table, account });
    };
    return { tables, connect, action, get identity() { return identity; }, get table() { return selected; }, get account() { return account; }, get departing() { return departing; }, get fairness() { return fairness; }, get connection() { return connection; }, get busy() { return !!pendingRequest; }, get deadline() { return deadline; }, get connected() { return connected && !failed; },
      disconnect(message) { worker?.terminate(); connected = false; failed = true; connection = "failed"; fairness = { ...fairness, phase: "failed" }; changed(); notice(message); },
      dispose() { lifetime.abort(); worker?.terminate(); worker = null; connected = false; } };
  };
  const create = (changed, notice, local, swapped) => hosted() ? createHosted(changed, notice, local, swapped) : external(changed, notice);
  BL.pokerLive = { create, createHosted, hosted };
})();
