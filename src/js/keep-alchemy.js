// The Alchemy Room's quests (keep-halls-layout.js `STATIONS` round the great cauldron), one under way at a time and run
// from the cauldron in the middle: `QUESTS`, of which there is one so far.
//
// The Twelve Words: twelve of the BIP39 list (keep-bip39-data.js) are drawn as it begins, one for each window of Cold
// Storj's hall, read in order: an orange circle lies round the next one's numeral (`next`) and a beam of light stands on it.
// Whoever stands in it has a shark ram that window, and the word is in the marks its teeth leave (keep-shark.js
// `inscribe`) for `SHOWN` s; a window already read answers again with the same word, and no shark comes uninvited meanwhile. Each is then entered at the station of the same numeral, to be changed as
// often as they like, and the brew is stirred: all twelve right and the Citadel Dice (keep-die.js `cdie`) rises out of
// it; any wrong and the brew is spoiled, the words with it, and the next go has twelve new ones.
//
// The words and what was entered live in `world.keepAlchemy` and nowhere else: never stored, never sent, tied to who was
// signed in, and gone with the page. Only having the dice is saved (the purse's). The twelve drawn are never a wallet's
// phrase: their checksum is always wrong (`draw`).
//
// It is Frey's to open (scene-keep.js `QUESTS`' `citadel`): nobody begins a run till they have taken her quest or have the dice, and
// taking the dice finishes it (`BL.keepQuests` `diceOpen`, `diceWon`).
//
// For the land's other scene: `goal(world)` where the quest's next step is (`"ice"`, `"room"` or null) and `book(world)` its line
// in the quest log, or null; `drop(world)` ends it.
//
// `create(env)` is the halls' own: `update(dt, elapsed, cave, feet, inRoom, inIce)` once a frame; `want(dt, by)` the window a
// shark is wanted at for a visitor at `by` in the hall's frame, -2 for none anywhere, or -1 with no quest to serve, `unaided(sea, by, calm)` the marks made without
// one where none can come, and `bitten(w, sea)` a window just rammed; `near(x, z, feet)` whether they stand by the
// cauldron, `speak()` and `ask(k)` its window and station `k`'s; `sat(k)` as they sit down at one; `stop()` in the
// scene's `leave`.
(() => {
  "use strict";
  const BL = window.BL, KM = BL.keepModels, CAVE = BL.keepStorjCave, { createNode, addChild, removeChild } = BL.scene, { randomInt, clamp } = BL.math, TAU = Math.PI * 2;
  const WORDS = BL.keepBip39, NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"], COUNT = 12;
  const QUESTS = [{ id: "twelve-words", ware: "cdie", name: "The Twelve Words" }];
  // How long a word stays in the ice; how long on a numeral before a shark is called, and before the word comes with none:
  // after `alone` s, or `still` s for whoever asks for less motion, whose sharks don't swim.
  const SHOWN = 60, CALL = { after: 0.8, alone: 20, still: 2 };
  // On a debug page the cauldron offers a run with every word already right (`filled`).
  const TEST = new URLSearchParams(location.search).get("debug") === "1";
  // The cauldron's reach; the brew's beat: `lead` s, a station each `beat`, then `rest`; how long spoiled brew stays black.
  const REACH = 3.6, BREW = { lead: 0.6, beat: 0.35, rest: 0.8, black: 3.2 };
  // The words of light over the stations, and the dice over the brew: how high, how large, how long rising, and from when it can be taken, how near.
  const WORD = { y: 3.2, tall: 0.62 }, DICE = { size: 0.9, y0: 0.85, y1: 2.6, rise: 1.7, take: 1.6, near: 3.4, idle: 3.3 }, BREW_Y = 1.175;
  // The circle round the next numeral, m, and the beam on it or on the cauldron: how tall, over how tall a body, and how near the visitor comes before it fades.
  const CIRCLE = 1.5, GUIDE = { sky: 11, height: 3, near: 4, ease: 3 };
  const bits = (...list) => list.map((c) => BL.models.particleGeometry(c, 0.07, 1)), GOOD = bits("#fff3d6", "#ffc46a", "#f7931a", "#ff8a1e"), BAD = bits("#3a3634", "#5a5450", "#24201e");
  // Pictures of light that show through the hall's dark.
  const pierced = BL.models.variants((k) => ({ ...(k === "beam" ? KM.glowBeam() : k === "aura" ? KM.glowDisc() : k === "roll" ? KM.glowRing() : k === "ring" ? KM.boardRing(2) : KM.auroraBeam(2)), fogPierce: 1 }));
  const blackBrew = BL.models.cached(() => BL.models.noShadow(BL.models.lathe({ profile: [[0, 0], [1.42, 0], [0.8, 0.02], [0, 0.03]], segments: 28, color: "#120d10" })));

  // ---------- the rules ----------
  /** Whether twelve words, by their places in the list, would pass as a wallet's phrase. */
  const passes = (list) => {
    const bytes = new Uint8Array(17);
    list.forEach((v, i) => { for (let b = 0; b < 11; b++) if (v >> (10 - b) & 1) { const at = i * 11 + b; bytes[at >> 3] |= 128 >> (at & 7); } });
    return BL.lifehash.sha256(bytes.subarray(0, 16))[0] >> 4 === bytes[16] >> 4;
  };
  /** Twelve different words that no wallet would take: the last one's low four bits are the checksum alone, so another word
   *  that differs only there always fails where this one passed. */
  const draw = () => {
    const out = [];
    while (out.length < COUNT) { const v = randomInt(WORDS.length); if (!out.includes(v)) out.push(v); }
    if (passes(out)) { const last = out[COUNT - 1]; for (let d = 1; d < 16; d++) if (!out.includes(last ^ d)) { out[COUNT - 1] = last ^ d; break; } }
    return out.map((v) => WORDS[v]);
  };
  const meId = () => (BL.net.state.me && BL.net.state.me.id) || 0;
  /** The quest under way, or null; one begun under another account is dropped. */
  const run = (world) => { const r = world.keepAlchemy; if (r && r.who !== meId()) world.keepAlchemy = null; return world.keepAlchemy || null; };
  const begin = (world) => world.keepAlchemy = { who: meId(), quest: QUESTS[0], words: draw(), read: new Array(COUNT).fill(false), set: new Array(COUNT).fill(null) };
  const count = (list) => { let n = 0; for (const v of list) if (v) n++; return n; };
  /** The window to be read next, or -1 with all twelve read. */
  const next = (r) => r.read.indexOf(false);
  const goal = (world) => { const r = run(world); return r ? next(r) >= 0 ? "ice" : "room" : null; };
  const book = (world) => {
    const r = run(world), Q = r ? r.quest : QUESTS[0], line = (text, done = false) => ({ id: Q.id, title: Q.name, text, done });
    if (!r) return BL.keepPurse.owns(Q.ware) ? line("The Citadel Dice is yours. Throw it anywhere in Valhodl to open a portal back to Citadel Island.", true) : null;
    const k = next(r), set = count(r.set);
    if (k >= 0) return line(`Win the Citadel Dice. Follow the orange light to Cold Storj's great cave and stand in the orange circle at window ${NUMERALS[k]}. ${count(r.read)} of 12 words read.`);
    return line(set < COUNT ? `All twelve words are read. Enter each at the station with its numeral in the Alchemy Room, on the keep's third level. ${set} of 12 set.` : "All twelve words are set. Stir the great cauldron in the Alchemy Room, on the keep's third level.");
  };
  const drop = (world) => { world.keepAlchemy = null; };
  const fits = (text) => text.length < 2 ? [] : WORDS.filter((w) => w.startsWith(text));

  // ---------- a station's window ----------
  // `#keep-word`: the word for one station, typed or picked from the ones that fit (`LIST` at most). `take(word)` hears it once set.
  const LIST = 6;
  const wordWindow = (() => {
    let dialog = null, take = null, after = null;
    const el = (id) => document.getElementById(`keep-word-${id}`), text = () => el("text").value.trim().toLowerCase();
    const shut = () => { if (dialog && dialog.open) dialog.close(); };
    const give = (word) => { const fn = take; take = null; shut(); if (fn) fn(word); };
    const typed = () => {
      el("tell").textContent = "";
      el("list").replaceChildren(...fits(text()).slice(0, LIST).map((w) => { const b = document.createElement("button"); b.type = "button"; b.className = "keep-wright-small"; b.dataset.word = w; b.textContent = w; return b; }));
    };
    const submit = (e) => {
      e.preventDefault();
      const t = text(), list = fits(t), word = WORDS.includes(t) ? t : list.length === 1 ? list[0] : null;
      if (word) give(word); else el("tell").textContent = list.length ? "More than one word fits. Pick one." : "That isn't one of the words. Check the spelling.";
    };
    const click = (e) => { const b = e.target.closest("button[data-word]"); if (b) give(b.dataset.word); else if (e.target === dialog || e.target.closest(".modal-close")) shut(); };
    // What is typed is the window's and never the game's.
    const key = (e) => e.stopPropagation();
    const closed = () => {
      dialog.removeEventListener("close", closed); dialog.removeEventListener("click", click); dialog.removeEventListener("keydown", key); el("form").removeEventListener("submit", submit); el("text").removeEventListener("input", typed);
      el("text").value = ""; el("list").replaceChildren();
      dialog = take = null; const fn = after; after = null; if (fn) fn();
    };
    return {
      shut,
      show(k, now, onTake, onClose) {
        if (dialog) return false;
        dialog = document.getElementById("keep-word"); take = onTake; after = onClose;
        el("name").textContent = `Station ${NUMERALS[k]}`; el("say").textContent = `The word in window ${NUMERALS[k]}`;
        el("text").value = now || "";
        dialog.addEventListener("close", closed); dialog.addEventListener("click", click); dialog.addEventListener("keydown", key); el("form").addEventListener("submit", submit); el("text").addEventListener("input", typed);
        dialog.showModal(); BL.keepStall.menu.dress(dialog); typed(); el("text").focus(); el("text").select();
        return true;
      }
    };
  })();

  // `env`: `root`, `hall` the node of Cold Storj's hall, `world`, `camera`, `fx`, `audio()`, `crew()`, `leaving()`, `toast`, `hint(text, ms)`,
  // `menu(on)`, `jolt(k)`, `beams(cave)`, `ice` where the hall's frame stands (`x`, `z`), `x`, `z` and `floor` the room's middle, and `stations`.
  const create = (env) => {
    const node = (geometry, parent = env.root) => { const n = createNode({ geometry, visible: false, sightHidden: true }); addChild(parent, n); return n; };
    const { x: X, z: Z, floor: F } = env, lite = env.lite ? 1 : 0, words = new Array(COUNT).fill(null), shown = new Array(COUNT).fill(null), left = new Float32Array(COUNT);
    const flare = node(KM.fireGlow()), black = node(blackBrew()), glow = node(KM.fireGlow()), GL = BL.keepGuide;
    const mark = GL.mark(env.hall, 0, 0, 0, CIRCLE / GL.R, GL.MARK), guide = { beam: node(pierced("beam")), aura: node(pierced("aura")), ring: node(pierced("roll")) };
    mark.visible = false; mark.ring.geometry = pierced("ring"); for (const f of mark.fence) f.n.geometry = pierced("fence");
    const dice = createNode({ geometry: KM.citadelDie(lite), scale: { x: DICE.size, y: DICE.size, z: DICE.size }, visible: false });
    addChild(dice, createNode({ geometry: KM.citadelDiePips(lite), sightHidden: true })); addChild(env.root, dice);
    black.position.x = dice.position.x = glow.position.x = X; black.position.z = dice.position.z = glow.position.z = Z; black.position.y = F + BREW_Y;
    // The brew under way (`t`, the stations flared, how many right), the flare's age, how long the brew is black, the fountain's
    // time left, and the dice's age over the brew (-1 none), whose it is and whether it is a test run's (`filled`).
    let brew = null, flareT = 1, blackT = 0, fountain = 0, diceT = -1, owner = 0, again = false;
    // The numeral stood on, for how long, and the beam: how lit, on what and since when.
    let on = -1, stood = 0, lit = 0, lastAt = -2, since = 0;
    const busy = () => !!brew || diceT >= 0 || blackT > 0;

    const told = (kicker) => { GL.banner(kicker, QUESTS[0].name); env.audio().quest(); BL.keepQuests.book.refresh(); };
    /** The words of light, made as each is set and gone with it. */
    const sync = () => {
      const r = run(env.world);
      for (let k = 0; k < COUNT; k++) {
        const w = r ? r.set[k] : null;
        if (w === shown[k]) continue;
        if (words[k]) removeChild(env.root, words[k]);
        words[k] = null; shown[k] = w;
        if (!w) continue;
        const S = env.stations[k];
        words[k] = createNode({ geometry: KM.questWord(w, false), position: { x: S.x, y: F + WORD.y, z: S.z }, rotation: { x: 0, y: S.turn, z: 0 }, scale: { x: WORD.tall, y: WORD.tall, z: 1 }, sightHidden: true });
        addChild(env.root, words[k]);
      }
    };
    const start = () => { begin(env.world); left.fill(0); sync(); told("New quest"); env.hint("Follow the orange light to Cold Storj's great cave", 7000); };
    const spray = (list, x, y, z, n, out, up) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = out * (0.3 + 0.7 * Math.random()); env.fx.spawnParticle(list[i % list.length], x, y, z, Math.cos(a) * v, up * (0.4 + 0.8 * Math.random()), Math.sin(a) * v, 0.7 + Math.random() * 0.8, 5, 4, -1e3); } };

    // ---------- the cauldron ----------
    const speak = () => {
      if (busy() || env.leaving()) return false;
      if (!run(env.world) && !BL.keepQuests.diceOpen("citadel")) {
        if (!BL.keepTalk.show(QUESTS[0].name, [{ text: `The brew lies still. ${BL.keepQuests.diceTurned("citadel")}.` }], null, () => env.menu(false))) return false;
        env.menu(true);
        return true;
      }
      const r = run(env.world), set = r ? count(r.set) : 0, choice = (label, value, main) => ({ label, value, main });
      const lead = { title: "Quest: win the Citadel Dice", about: "Throw it anywhere in Valhodl to open a portal back to Citadel Island." };
      const test = TEST ? [choice("Test: fill in all twelve words", "test")] : [];
      const pages = !r ? [
        { lead, text: "Twelve words are hidden in the ice of Cold Storj's great cave, one behind each window. Follow the orange light there and stand in the orange circle, windows I to XII in order. A shark will bite the ice, and the word is in the marks of its teeth." },
        { lead, text: "Each word fades after a minute, so remember it and the numeral it belongs to. Then come back here, sit at the station with the same numeral and enter it. The order is everything." },
        { lead, text: "When all twelve are set, stir the brew. One wrong word spoils them all, and the ice will hold twelve new ones.", choices: [choice("Begin", "begin", true), choice("Not now", "close"), ...test] }
      ] : set < COUNT ? [{ lead, text: `You have read ${count(r.read)} of the twelve words and set ${set}. The brew waits for them all.`, choices: [choice("Keep going", "close", true), choice("Start over", "over"), ...test] }]
        : [{ lead, text: "All twelve are set. Stir the brew? One wrong word spoils them all.", choices: [choice("Stir the brew", "brew", true), choice("Not yet", "close")] }];
      if (!BL.keepTalk.show(QUESTS[0].name, pages, (v) => {
        if (v === "begin" || v === "over") start();
        else if (v === "test") { filled(env.world); left.fill(0); sync(); BL.keepQuests.book.refresh(); env.hint("All twelve are set. Stir the cauldron", 6000); }
        else if (v === "brew" && run(env.world) && !busy()) { brew = { t: 0, i: 0, right: 0 }; env.audio().runeCall(X, F + 1, Z); }
      }, () => env.menu(false))) return false;
      env.menu(true);
      return true;
    };
    /** Station `k`'s window. */
    const ask = (k) => {
      const r = run(env.world);
      if (busy() || env.leaving()) return false;
      if (!r) { env.toast(BL.keepQuests.diceOpen("citadel") ? "The cauldron in the middle sets the quest" : BL.keepQuests.diceTurned("citadel")); return false; }
      if (!wordWindow.show(k, r.set[k], (word) => {
        if (run(env.world) !== r || busy()) return;
        r.set[k] = word; sync(); BL.keepQuests.book.refresh(); env.audio().pling(Math.min(7, count(r.set) - 1));
        if (count(r.set) === COUNT) env.hint("All twelve are set. Stir the cauldron", 6000);
      }, () => env.menu(false))) return false;
      env.menu(true);
      return true;
    };

    const flareAt = (k, right) => {
      const S = env.stations[k], y = F + WORD.y;
      flare.position.x = S.x; flare.position.y = y; flare.position.z = S.z; flareT = right ? 0 : 1;
      if (right) { spray(GOOD, S.x, y, S.z, 18, 1.6, 1.6); env.audio().pling(Math.min(7, brew.right)); return; }
      spray(BAD, S.x, y, S.z, 22, 0.8, 0.9); env.audio().strike(S.x, y, S.z);
      removeChild(env.root, words[k]); words[k] = null; shown[k] = null;
    };
    const finish = (r) => {
      const won = brew.right === COUNT, n = brew.right;
      brew = null; drop(env.world); sync(); BL.keepQuests.book.refresh();
      if (!won) { blackT = BREW.black; env.audio().plunge(X, F + 1, Z); spray(BAD, X, F + 1.3, Z, 40, 1.8, 2.6); env.toast(`${n} of 12 right. The brew is spoiled, and the ice has new words`); return; }
      env.audio().erupt(X, F + 1, Z, 1.2); env.jolt(0.5); fountain = 1.6; told("Every word right");
      if (BL.keepPurse.owns(r.quest.ware) && !r.again) { env.toast("Every word right! The Citadel Dice is already yours"); return; }
      diceT = 0; owner = r.who; again = !!r.again;
    };
    const taken = (cave) => {
      diceT = -1;
      if (owner !== meId() || !BL.keepPurse.grant(QUESTS[0].ware) && !again || !cave) return;
      if (again) BL.keepArms.unsee();
      const p = cave.root.position, M = BL.net.state.me;
      BL.keepArms.rearm(); BL.keepQuests.book.refresh(); env.audio().item(); env.audio().portalOpen(p.x, p.y, p.z); env.beams(cave);
      // Frey's quest is done with it, said once the dice's own window has closed.
      let won = BL.keepQuests.diceWon("citadel");
      BL.keepDieTold.brewed((on) => { env.menu(on); if (!on && won && env.audio() && !env.leaving()) { BL.keepQuests.diceTell(won, env.audio(), env.toast); won = null; } }, M ? M.display || M.login || "" : "");
    };

    const near = (x, z, feet) => !busy() && Math.abs(feet - F) < 0.5 && Math.hypot(x - X, z - Z) < REACH;
    // The circle round the next numeral, and the light: on it while in Cold Storj's cave, and over the cauldron once all are read.
    const lead = (r, dt, elapsed, cave, feet, inRoom, inIce) => {
      const k = r && !brew ? next(r) : -2, S = inIce && k >= 0 ? CAVE.stands[k] : null, at = S ? k : inRoom && k === -1 ? 12 : -2;
      mark.visible = !!S;
      if (S) { mark.position.x = S.x; mark.position.y = S.y + 0.09; mark.position.z = S.z; GL.turn(mark, env.ice.x + S.x, env.ice.z + S.z, 0, elapsed, env.camera.position); }
      if (at !== lastAt) { lastAt = at; since = elapsed; lit = 1; }
      if (at < 0) { guide.beam.visible = guide.aura.visible = guide.ring.visible = false; return; }
      const x = S ? env.ice.x + S.x : X, z = S ? env.ice.z + S.z : Z, y = S ? S.y : F, p = cave && cave.root.position;
      lit = clamp(lit + (p && Math.hypot(p.x - x, p.z - z) < GUIDE.near && Math.abs(feet - y) < 4 ? -dt : dt) * GUIDE.ease, 0, 1);
      GL.beam(guide, x, y, z, GUIDE.height, elapsed - since, Infinity, elapsed, GUIDE.sky, env.camera.position);
      if (lit < 0.02) { guide.beam.visible = guide.aura.visible = guide.ring.visible = false; return; }
      guide.beam.smokeOpacity *= lit; guide.aura.smokeOpacity *= lit; guide.ring.smokeOpacity *= lit;
    };
    const update = (dt, elapsed, cave, feet, inRoom, inIce) => {
      const r = run(env.world), eye = env.camera.position;
      lead(r, dt, elapsed, cave, feet, inRoom, inIce);
      if (brew && !r) brew = null;
      if (!r && !brew) for (let k = 0; k < COUNT; k++) if (shown[k]) { sync(); break; }
      for (let k = 0; k < COUNT; k++) if (words[k]) { words[k].visible = inRoom; words[k].position.y = F + WORD.y + 0.05 * Math.sin(elapsed * 1.4 + k); }
      if (brew) {
        brew.t += dt;
        while (brew.i < COUNT && brew.t > BREW.lead + brew.i * BREW.beat) { const k = brew.i++, right = r.set[k] === r.words[k]; if (right) brew.right++; flareAt(k, right); }
        if (brew.t > BREW.lead + COUNT * BREW.beat + BREW.rest) finish(r);
      }
      flareT = Math.min(1, flareT + dt / 0.55); flare.visible = inRoom && flareT < 1;
      if (flare.visible) { flare.rotation.y = Math.atan2(eye.x - flare.position.x, eye.z - flare.position.z); flare.scale.x = flare.scale.y = 1.4 + 2.4 * flareT; flare.smokeOpacity = (1 - flareT) * (1 - flareT); }
      if (blackT > 0) blackT -= dt;
      black.visible = blackT > 0;
      if (fountain > 0) { fountain -= dt; const a = Math.random() * TAU, d = Math.random() * 0.9; for (let i = 0; i < 4; i++) env.fx.spawnParticle(GOOD[(Math.random() * GOOD.length) | 0], X + Math.cos(a + i) * d, F + 1.2, Z + Math.sin(a + i) * d, Math.cos(a + i) * 1.4, 4 + Math.random() * 4, Math.sin(a + i) * 1.4, 1 + Math.random() * 0.8, 5, 6, F); }
      const up = diceT >= 0;
      if (up) {
        diceT += dt;
        const u = clamp(diceT / DICE.rise, 0, 1), y = F + DICE.y0 + (DICE.y1 - DICE.y0) * u * u * (3 - 2 * u) + 0.08 * Math.sin(elapsed * 1.6) * u;
        dice.position.y = glow.position.y = y; dice.rotation.y = elapsed * 0.9; dice.rotation.x = 0.35 * Math.sin(elapsed * 0.8);
        glow.rotation.y = Math.atan2(eye.x - X, eye.z - Z); glow.scale.x = glow.scale.y = 2.6 + 0.25 * Math.sin(elapsed * 2.2); glow.smokeOpacity = 0.6 * u;
        const p = cave && !env.leaving() ? cave.root.position : null;
        if (p && diceT > DICE.take && Math.abs(feet - F) < 0.6 && Math.hypot(p.x - X, p.z - Z) < DICE.near) taken(cave);
      }
      // Between brews it turns over the cauldron, for what the quest wins.
      const idle = inRoom && !busy() && fountain <= 0;
      if (idle) {
        dice.position.y = glow.position.y = F + DICE.idle + 0.07 * Math.sin(elapsed * 1.3); dice.rotation.y = elapsed * 0.4; dice.rotation.x = 0.3;
        glow.rotation.y = Math.atan2(eye.x - X, eye.z - Z); glow.scale.x = glow.scale.y = 2.4; glow.smokeOpacity = 0.35;
      }
      dice.visible = glow.visible = idle || diceT >= 0;
    };

    // ---------- the ice ----------
    const want = (dt, by) => {
      const r = run(env.world);
      for (let i = 0; i < COUNT; i++) if (left[i] > 0) left[i] -= dt;
      if (!r || brew) { on = -1; return -1; }
      const n = next(r);
      let k = by ? CAVE.onNumeral(by.x, by.z) : -1;
      // One further on than the next has nothing to show yet.
      if (k >= 0 && !r.read[k] && k !== n) k = -1;
      if (k !== on) { on = k; stood = 0; }
      if (k >= 0) stood += dt;
      return k >= 0 && left[k] <= 0 && stood > CALL.after ? k : -2;
    };
    const unaided = (sea, by, calm) => {
      if (on < 0 || left[on] > 0 || stood < (calm ? CALL.still : CALL.alone)) return null;
      const w = CAVE.windows[on];
      return sea.mark(on, (by.z - w.z) * w.nx - (by.x - w.x) * w.nz);
    };
    const bitten = (w, sea) => {
      const r = run(env.world);
      if (!r || brew || left[w] > 0 || !r.read[w] && w !== next(r)) return;
      sea.inscribe(KM.questWord(r.words[w], true), SHOWN); left[w] = SHOWN; stood = 0;
      const fresh = !r.read[w];
      r.read[w] = true; BL.keepQuests.book.refresh();
      const n = next(r);
      if (fresh && n < 0) { told("Quest updated"); env.hint(`Window ${NUMERALS[w]} was the last. Take the twelve words back to the Alchemy Room`, 7000); }
      else env.hint(`Window ${NUMERALS[w]}. Remember its word${n >= 0 ? `, then go on to window ${NUMERALS[n]}` : ""}`, 5000);
    };

    const stop = () => {
      BL.keepTalk.shut(); wordWindow.shut();
      { const el = document.getElementById("keep-quest-banner"); el.hidden = true; el.removeAttribute("data-show"); }
      // Won and not yet taken: theirs all the same.
      if (diceT >= 0) { diceT = -1; if (owner === meId()) { BL.keepPurse.grant(QUESTS[0].ware); BL.keepQuests.diceWon("citadel"); } }
    };
    sync();
    return { update, want, unaided, bitten, near, speak, ask, stop, sat: (k) => { if (run(env.world)) ask(k); }, get busy() { return busy(); } };
  };
  /** On a debug page: a run with every word already set right, whose brew gives the dice to whoever has them already too. */
  const filled = (world) => { const r = begin(world); r.read.fill(true); r.set = r.words.slice(); r.again = true; };
  BL.keepAlchemy = { create, goal, book, drop, draw, passes, filled, QUESTS, NUMERALS };
})();
