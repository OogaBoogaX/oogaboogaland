// Beat the Gorilla, a one-minute game at the front of the EntropyLab hall's bay 01: the gorilla who works there bets it
// can guess a visitor's next coin flip. Round one, the visitor makes up forty flips and tries to be random. Round two,
// a coin makes forty, and there is nothing to go on. Then a card says which habit showed.
//
// It never cheats, and it shows it: a guess is made from the flips before it (`think`) and lies face down before the next
// one is chosen, the visitor may turn it over first (`PEEKS`, and that flip is left out of the score and the habits), and
// each guess comes with its reason. It can lose, and a fair coin beats it about as often as not, so the card at the end is
// about the habit and not the score, and never says that whoever beat it is random.
//
// Nothing is saved, sent or counted toward anything, the flips are gone once the dialog closes, and they are never made
// into a key or a phrase.
//
// `create({ root, hud, input, targets, fx, sound, host, flipper })` is a visit's: `near(x, z, feet)` the stand when it can
// be worked from there (as a station's `near`), `open()`, `update(dt, ear)`, `dispose()`. `host()` is the gorilla,
// `flipper` the bay's coin flipper. `blocks()` is what the stand keeps walkers off.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { models } = BL, { cached } = models, { createNode, addChild } = BL.scene;
  const { LAYOUT, INK } = BL.cleanroomModels, { TONE, bag, piece, close } = BL.cleanroomKit, { SANS, INK: UI } = BL.cleanroomLessons;
  const FLIPS = 40, PEEKS = 3, HEADS = 1, SIDE = ["TAILS", "HEADS"];
  // How near an Ooga stands to play and how near the gorilla calls out, once they are through the air shower, whose
  // walls would hide it; the seconds between the coin's flips, and how long the button after round one waits, so a
  // last quick press is not taken for it.
  const REACH = 1.4, HAIL = 5, FLIP_S = 0.09, HOLD_S = 0.7;

  // ---- the gorilla's guess ------------------------------------------------------------------------------------------
  /** Its guess at what follows `flips` (1 heads, 0 tails): whether the visitor has tended to switch sides or stay, over
      all, after their last move and after their last two, starting from a lean toward switching, as people do. With it,
      the reason in his words: whichever of the three leaned furthest his way, or the lean he starts from. */
  const think = (flips) => {
    const n = flips.length;
    if (!n) return { side: HEADS, why: "I always start with heads." };
    let lean = 0;
    const seenBy = [];
    for (let back = 0; back < 3 && back < n; back++) {
      let switched = 2, seen = 3;
      for (let i = back + 1; i < n; i++) {
        let same = true;
        for (let k = 1; k <= back; k++) if ((flips[i - k] === flips[i - k - 1]) !== (flips[n - k] === flips[n - k - 1])) same = false;
        if (same) { seen++; if (flips[i] !== flips[i - 1]) switched++; }
      }
      lean += switched / seen - 0.5;
      seenBy.push([switched / seen - 0.5, switched - 2, seen - 3, back]);
    }
    const move = (k) => flips[n - k] === flips[n - k - 1] ? "repeat" : "switch", switches = lean >= 0, way = switches ? 1 : -1;
    const [, moved, of, back] = seenBy.filter(([, a, b]) => b > 1 && (switches ? 2 * a > b : 2 * a < b)).sort((a, b) => (b[0] - a[0]) * way)[0] || [0, 0, 0, 0];
    const after = !back ? "You'd" : `After ${back === 1 ? `a ${move(1)}` : move(1) === move(2) ? `two ${move(1) === "switch" ? "switches" : "repeats"}` : `a ${move(2)} and a ${move(1)}`}, you'd`;
    return { side: switches ? 1 - flips[n - 1] : flips[n - 1],
      why: of ? `${after} ${switches ? "switched" : "repeated"} ${switches ? moved : of - moved} of ${of} times. I bet on a ${switches ? "switch" : "repeat"}.` : "People making up flips switch too often. I bet on a switch." };
  };
  const guess = (flips) => think(flips).side;
  /** What `flips` show: `switches` between sides, the longest `run` of one, and `tell`, the clearest habit in words (""
      for none at all). `clear` is whether it stands out from chance: about one fair coin in six looks as if it does.
      `off` are the flips made with his guess in view: they are no habit, and `moves` is how many were left to switch in. */
  const habits = (flips, off = []) => {
    const odd = [];
    // (`a` times out of `of`, where a coin would do it half the time)
    const found = (a, of, more, less) => { const far = Math.abs(2 * a - of) / Math.sqrt(of || 1); if (of >= 6 && far >= 1) odd.push([far, 2 * a > of ? more(a, of) : less(of - a, of)]); };
    let switches = 0, moves = 0, run = 0, now = 0, heads = 0;
    const after = { [HEADS]: [0, 0], 0: [0, 0], again: [0, 0] };
    flips.forEach((side, i) => {
      const moved = i > 0 && side !== flips[i - 1];
      now = moved || !i ? 1 : now + 1; run = Math.max(run, now);
      if (off.includes(i)) return;
      heads += side;
      if (i) moves++;
      if (moved) switches++;
      if (i < 2) return;
      const row = after[flips[i - 1] === flips[i - 2] ? flips[i - 1] : "again"];
      row[1]++; if (moved) row[0]++;
    });
    found(switches, moves, (a, of) => `You switched sides ${a} times out of ${of}. A coin does that about half the time.`, (a, of) => `You stayed on the same side ${a} times out of ${of}. A coin does that about half the time.`);
    found(heads, flips.length - off.length, (a, of) => `You chose heads ${a} times out of ${of}.`, (a, of) => `You chose tails ${a} times out of ${of}.`);
    for (const side of [HEADS, 0]) found(...after[side], (a, of) => `After two ${SIDE[side].toLowerCase()} in a row, you switched ${a} times out of ${of}.`, (a, of) => `After two ${SIDE[side].toLowerCase()} in a row, you stayed ${a} times out of ${of}.`);
    found(...after.again, (a, of) => `Right after switching sides, you switched again ${a} times out of ${of}.`, (a, of) => `Right after switching sides, you stayed ${a} times out of ${of}.`);
    const [far, tell] = odd.sort((a, b) => b[0] - a[0])[0] || [0, ""];
    return { switches, moves, run, tell, clear: far >= 2 };
  };

  // ---- the stand ----------------------------------------------------------------------------------------------------
  // Beside bay 01's own number, facing whoever comes from the air shower: a desk with a button a side, and its sign over
  // their Ooga's head, which would stand before it.
  const BAY = LAYOUT.BAYS.find((b) => b.id === "entropy"), AT = (({ x, z }) => ({ x: x - 2, z: z + 4.9 }))(BL.cleanroomStations.frameOf(BAY));
  const SIGN = { w: 1.3, h: 0.86, y: 2.3 }, FOOT = { hw: 0.52, hd: 0.26 };
  const STAND = cached(() => {
    const B = bag(), P = piece(B);
    P.box(0.9, 0.04, 0.5, TONE.graphite, 0, 0, 0).box(0.66, 0.8, 0.26, TONE.white, 0, 0.04, -0.04).box(0.92, 0.07, 0.44, TONE.graphite, 0, 0.84, 0)
      .box(0.06, SIGN.y - SIGN.h / 2 - 0.9, 0.05, TONE.steel, -0.3, 0.9, -0.16).box(0.06, SIGN.y - SIGN.h / 2 - 0.9, 0.05, TONE.steel, 0.3, 0.9, -0.16).box(SIGN.w + 0.08, SIGN.h + 0.08, 0.05, TONE.graphite, 0, SIGN.y - SIGN.h / 2 - 0.04, -0.16).box(SIGN.w + 0.08, 0.035, 0.07, INK.orange, 0, SIGN.y + SIGN.h / 2 + 0.04, -0.16);
    for (const [x, color] of [[-0.24, INK.orange], [0.24, INK.blue]]) P.cyl(0.13, 0.025, TONE.steel, x, 0.91, 0.04, 16).cyl(0.105, 0.06, color, x, 0.92, 0.04, 16);
    return close(B).body;
  });
  const FACE = cached(() => BL.labDoors.picture(SIGN.w, SIGN.h, 900, (g, W, H) => {
    const line = (words, y, size, color) => { let px = H * size; g.font = `800 ${px}px ${SANS}`; const wide = g.measureText(words).width; if (wide > W * 0.9) g.font = `800 ${px *= W * 0.9 / wide}px ${SANS}`; g.fillStyle = color; g.fillText(words, W / 2, H * y); };
    g.fillStyle = UI.bg; g.fillRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle";
    line("BEAT THE GORILLA", 0.17, 0.16, UI.orange);
    for (const [x, letter, color] of [[0.36, "H", "#ffb23e"], [0.64, "T", "#5db0ff"]]) {
      g.fillStyle = color; g.beginPath(); g.arc(W * x, H * 0.5, H * 0.17, 0, Math.PI * 2); g.fill();
      g.fillStyle = UI.bg; g.font = `800 ${H * 0.21}px ${SANS}`; g.fillText(letter, W * x, H * 0.515);
    }
    line("Can he guess your next flip?", 0.84, 0.1, UI.fg);
  }, 0.9));
  const blocks = () => [[AT.x - FOOT.hw, AT.x + FOOT.hw, AT.z - FOOT.hd, AT.z + FOOT.hd, -1, SIGN.y + SIGN.h / 2]];

  const el = (tag, cls, ...children) => { const node = document.createElement(tag); if (cls) node.className = cls; node.append(...children); return node; };
  const button = (cls, words, press) => { const node = el("button", cls, words); node.type = "button"; node.addEventListener("click", press); return node; };

  /** A visit's stand. */
  const create = ({ root, hud, input, targets, fx, sound, host, flipper }) => {
    // The game on the dialog now: its two rounds, which one is on (null between them), the clock of what runs by
    // itself, and what is on show. Null with the dialog shut.
    let game = null, calling = false, hailed = false;
    const sheet = () => el("section", "vault-reader sweep-reader guess-reader");
    // (`off`: the flips made after a peek; `open`: his card is turned over now)
    const newRound = () => { const { side, why } = think([]); return { flips: [], off: [], right: 0, kept: side, why, open: false }; };
    const counted = (round) => round.flips.length - round.off.length;

    // A flip, judged by the guess kept before it; the next guess is made and kept at once.
    const flip = (round, side) => {
      const was = round.kept, why = round.why, right = was === side, peeked = round.open;
      if (peeked) round.off.push(round.flips.length); else if (right) round.right++;
      round.flips.push(side); round.open = false;
      ({ side: round.kept, why: round.why } = think(round.flips));
      return { was, why, right, peeked };
    };
    const scoreOf = (round) => `Right ${round.right} of ${counted(round)}`;
    const quote = (why) => el("span", "guess-why", `“${why}”`);

    const intro = () => {
      const go = button("sweep-go", "Start", () => play());
      game.body.replaceChildren(el("h3", "", "“Bet I can guess your next flip.”"),
        el("p", "", `Press heads or tails ${FLIPS} times and try to be random. The gorilla's guess is locked in face down before each press, and turns over after it.`),
        el("p", "", `Don't trust him? Peek at his card first, up to ${PEEKS} times. That flip doesn't count.`),
        el("p", "", "Then a coin does the same, and you see the difference."),
        el("p", "vr-muted", "Nothing to win or lose. Nothing is saved or sent."), go);
      go.focus();
    };
    // What a round shows: the last guess turned over, the next one face down (`lock`), how often he was right against an
    // even half, and every flip that counted.
    const turned = (side) => el("span", side ? "guess-card guess-card-h" : "guess-card guess-card-t", el("b", "", SIDE[side]));
    const table = (title, words, lock) => {
      let last = el("span", "guess-card guess-card-none"); last.setAttribute("aria-hidden", "true");
      const said = el("p", "sweep-said", words), score = el("strong", "", "Right 0 of 0"), count = el("span", "vr-muted", `0 of ${FLIPS}`), fill = el("i"), row = el("ol", "guess-row");
      row.setAttribute("aria-hidden", "true");
      const bar = el("div", "guess-bar", fill); bar.setAttribute("aria-hidden", "true");
      game.body.replaceChildren(el("div", "guess-top", el("h3", "", title), count), el("div", "guess-cards", last, said, lock), el("div", "guess-top", score, el("span", "vr-muted", "Orange: he guessed it")), bar, row);
      return { said, show(round, { was, why, right, peeked }) {
        const side = round.flips.at(-1), n = counted(round), card = turned(was);
        card.setAttribute("aria-hidden", "true"); last.replaceWith(card); last = card;
        said.replaceChildren(peeked ? "You peeked, so that one didn't count. His next guess is in." : `He guessed ${SIDE[was]}. ${right ? "Right." : "Wrong."}`, ...(round === game.you && !peeked ? [quote(why)] : []));
        if (peeked) { delete said.dataset.right; return; }
        said.dataset.right = right ? "0" : "1";
        score.textContent = scoreOf(round); count.textContent = `${n} of ${FLIPS}`; fill.style.width = `${100 * round.right / n}%`;
        row.append(el("li", right ? "guess-right" : "", SIDE[side][0]));
      } };
    };
    const play = () => {
      const round = game.on = game.you = newRound(), lock = button("guess-card guess-lock", "", () => game.peek());
      const { said, show } = table("Round 1 · You", "His first guess is locked in. Your turn.", lock);
      said.setAttribute("role", "status");
      // His next guess: face down, or turned over by a peek. Never `disabled`, which would drop the keys' focus.
      const lay = () => {
        const left = PEEKS - round.off.length - (round.open ? 1 : 0);
        lock.className = `guess-card guess-lock${round.open ? round.kept ? " guess-card-h" : " guess-card-t" : ""}`;
        lock.replaceChildren(el("b", "", round.open ? SIDE[round.kept] : "?"), el("small", "", round.open ? "His guess" : "Locked in"), el("small", "guess-peek", round.open ? "Your turn" : left ? `Peek (${left})` : "No peeks left"));
        lock.setAttribute("aria-disabled", String(round.open || !left));
        lock.setAttribute("aria-label", round.open ? `His guess is ${SIDE[round.kept]}` : `His next guess is locked in, face down. ${left ? `Peek, ${left} left` : "No peeks left"}`);
      };
      game.coin = null; lay();
      game.peek = () => {
        if (game.on !== round || round.open || round.off.length >= PEEKS) return;
        round.open = true; lay(); delete said.dataset.right;
        said.textContent = `He'd already picked ${SIDE[round.kept]}. Press either one: this flip won't count.`;
        sound("tick", AT.x, 1, AT.z, 0.5);
      };
      game.pick = (side) => {
        if (game.on !== round) return;
        show(round, flip(round, side)); lay();
        sound("tick", AT.x, 1, AT.z, 0.5);
        if (counted(round) === FLIPS) { lock.remove(); between(); }
      };
      const picks = [HEADS, 0].map((side) => button(side ? "guess-heads" : "guess-tails", el("span", "", SIDE[side], Object.assign(el("kbd", "", SIDE[side][0]), { ariaHidden: "true" })), () => game.pick(side)));
      game.picks = el("div", "guess-picks", ...picks);
      game.body.append(game.picks); picks[0].focus();
    };
    const between = () => {
      game.on = null; game.clock = 0;
      const go = button("sweep-go", "Now flip the coin", () => { if (game.clock >= HOLD_S) toss(); });
      game.picks.replaceWith(go); go.focus();
    };
    // Round two runs by itself (`update`), on a coin that is fair by the browser's own secure numbers.
    const toss = () => {
      const lock = el("span", "guess-card guess-lock", el("b", "", "?"), el("small", "", "Locked in"));
      const round = game.on = game.coin = newRound(), { show } = table("Round 2 · The coin", "Now he has nothing to go on.", lock);
      game.clock = 0;
      game.toss = () => { show(round, flip(round, BL.math.randomInt(2))); flipper.press(true); if (round.flips.length === FLIPS) card(); };
      // (the keys still have somewhere to land while it runs)
      game.body.tabIndex = -1; game.body.focus();
    };
    const card = () => {
      const you = habits(game.you.flips, game.you.off), coin = habits(game.coin.flips), ahead = game.you.right * 2 > FLIPS;
      game.on = null;
      const row = (label, mine, its) => el("tr", "", Object.assign(el("th", "", label), { scope: "row" }), el("td", "", String(mine)), el("td", "", String(its)));
      const head = el("tr", "", el("td"), ...["You", "The coin"].map((words) => Object.assign(el("th", "", words), { scope: "col" })));
      const again = button("sweep-go", "Play again", play);
      game.body.replaceChildren(el("h3", "", !you.tell ? "No habit showed this time" : you.clear && ahead ? "What gave you away" : "Your clearest habit"),
        el("p", "guess-tell", you.tell || "Forty flips are too few to show every habit, so this isn't proof that you were random."),
        you.tell && !you.clear ? el("p", "vr-muted", "Only a small lean: a coin can look like this too.") : "",
        el("p", "", `He counts what you tend to do next and bets you'll do it again. ${ahead ? "It worked: he was right more than half the time." : "You held him to half or less this time, but luck alone can do that."}`),
        el("table", "guess-table", el("thead", "", head), el("tbody", "", row("He guessed right", `${game.you.right} of ${FLIPS}`, `${game.coin.right} of ${FLIPS}`), row("Switched sides", `${you.switches} of ${you.moves}`, `${coin.switches} of ${coin.moves}`), row("Longest run", you.run, coin.run))),
        el("p", "vr-muted", "Against a coin he can only be lucky or unlucky. A good score, yours or the coin's, doesn't show that flips are secure."),
        el("p", "guess-rule", el("strong", "", "Never make up the randomness for a seed phrase or key, and never use flips from this game. "), "Flip a real coin, roll real dice or shuffle real cards. This coin is only a demonstration."), again);
      again.focus({ preventScroll: true }); game.body.parentElement.scrollTop = 0;
      sound("pass", AT.x, 1, AT.z, 0.6);
    };
    const open = () => {
      const body = sheet(), mine = { body, you: null, coin: null, on: null, clock: 0, pick: null, peek: null, picks: null, toss: null };
      hud.openBoard({ reader: body, title: "Beat the Gorilla", help: "", version: 1, count: 1, index: 0, go() {}, onClose() { if (game === mine) game = null; },
        key: (k) => { const i = ["t", "h", "p"].indexOf(k.toLowerCase()); if (i < 0 || !mine.on || mine.on !== mine.you) return false; if (i > 1) mine.peek(); else mine.pick(i); return true; } });
      game = mine; intro();
      return true;
    };

    // ---- the visit ----
    const stand = createNode({ geometry: STAND(), position: { x: AT.x, y: 0, z: AT.z } }), face = createNode({ geometry: FACE(), position: { x: 0, y: SIGN.y, z: -0.13 }, sightHidden: true });
    addChild(stand, face); addChild(root, stand);
    for (const n of [stand, face]) { input.add(n, { kind: "guess" }, { radius: 0.6 }); targets.push(n); }
    const place = { x: AT.x, z: AT.z, label: "PLAY", tip: "play Beat the Gorilla", press: open };
    const near = (x, z, feet) => Math.abs(feet) < 0.4 && Math.hypot(AT.x - x, AT.z - z) < REACH ? place : null;
    const update = (dt, ear) => {
      if (game) {
        game.clock += dt;
        while (game && game.on && game.on === game.coin && game.clock >= FLIP_S) { game.clock -= FLIP_S; game.toss(); }
      } else if (!hailed && ear.y < LAYOUT.DECK.y - 1 && ear.z < LAYOUT.LOCK.z0 - 0.3 && Math.hypot(AT.x - ear.x, AT.z - ear.z) < HAIL) {
        // (again, if he was out of view the whole time he said it)
        const line = calling && fx.speech(host());
        if (!line) { calling = true; fx.say(host(), "Bet I can guess your next flip.", 4); } else if (line.placed) hailed = true;
      }
    };
    const dispose = () => { game = null; };
    const liveGeometry = (set) => { set.add(STAND()).add(FACE()); };
    return { near, open, update, dispose, liveGeometry, get game() { return game; } };
  };
  BL.cleanroomGuess = { create, guess, think, habits, blocks, AT, FLIPS, PEEKS };
})();
