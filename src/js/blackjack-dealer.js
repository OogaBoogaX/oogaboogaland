// A round seen from the rail. Only public cards enter the presentation queue.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, PM = BL.pokerModels, D = BL.pokerDeal, T = BL.pokerRules.DEAL;
  const feltShuffle = BL.models.cached(() => D.buildShuffleTable(BL.blackjackFloor.FELT_Y + .001, R.RIFFLE_S));
  const M = BL.models, R = BL.blackjackRules, beat = T.TAKE + T.BEAT_HOLE;
  // The shoe stands at the dealer's left, its mouth turned in to the table. A card leaves at MOUTH. The block of cards in it
  // is BLOCK long when full, and the tray of played ones at the dealer's right rises THIN a card.
  const SHOE_AT = { x: .71, y: .792, z: -.4, yaw: -1.05, size: .8 }, THIN = .0007, BLOCK = .36, FRONT = .14;
  const MOUTH = { x: SHOE_AT.x + Math.sin(SHOE_AT.yaw) * .3 * SHOE_AT.size, y: SHOE_AT.y + .05, z: SHOE_AT.z + Math.cos(SHOE_AT.yaw) * .3 * SHOE_AT.size };
  const TRAY = { x: -.46, y: .802, z: -.47 };
  // The peek: a black plate let into the felt at the dealer's edge, a raised guide across one end of it and a mirror in a
  // little window beside that. The dealer's two cards go in under the guide together, lying sideways, from PAIR to PAIR.x +
  // IN. The shuffle is played AHEAD of it and the tray.
  const PEEK = { x: .25, y: .79, z: -.625 }, PAIR = { x: -.11, z: -.555 }, IN = .1, AHEAD = .36;
  const peekMesh = M.cached(() => {
    const PLATE = "#20262a", DARK = "#0b0e10", at = (x, y, z) => ({ x, y, z });
    const parts = [M.box({ w: .28, h: .01, d: .13, color: PLATE, offset: at(0, .005, 0) }), M.box({ w: .07, h: .012, d: .14, color: "#343c42", offset: at(-.1, .042, 0) }),
      M.box({ w: .066, h: .014, d: .078, color: DARK, offset: at(-.015, .014, 0) }), M.box({ w: .046, h: .004, d: .05, color: "#dcebf0", emissive: .3, offset: at(-.015, .022, 0) }),
      M.moved(M.lathe({ segments: 8, color: "#f2cf62", profile: [[0, 0], [.017, 0], [.017, .008], [0, .01]] }), .07, .01, 0)];
    for (const z of [-.066, .066]) parts.push(M.box({ w: .07, h: .042, d: .008, color: PLATE, offset: at(-.1, .021, z) }));
    return M.merge(...parts);
  });
  // How far `k` is from `from` to `to`, eased.
  const eased = (k, from, to) => { const v = Math.max(0, Math.min(1, (k-from) / (to-from))); return v*v*(3-2*v); };
  const shoeMesh = M.cached(() => {
    const W = PM.CARD_L + .07, DARK = "#1d2429", BRASS = "#b49252";
    const parts = [M.box({ w: W, h: .02, d: .62, color: DARK, offset: { x: 0, y: .01, z: 0 } }),
      M.box({ w: W, h: .27, d: .02, color: DARK, offset: { x: 0, y: .135, z: -.3 } }),
      M.box({ w: W, h: .03, d: .02, color: BRASS, offset: { x: 0, y: .03, z: .3 } })];
    for (const x of [-W / 2, W / 2]) parts.push(M.box({ w: .018, h: .25, d: .46, color: DARK, offset: { x, y: .135, z: -.08 } }),
      M.box({ w: .018, h: .13, d: .16, color: DARK, offset: { x, y: .075, z: .23 } }), M.box({ w: .024, h: .014, d: .46, color: BRASS, offset: { x, y: .265, z: -.08 } }));
    return M.merge(...parts);
  });
  // (as tall as all six decks, which it holds as the shuffle begins)
  const trayMesh = M.cached(() => {
    const H = R.SHOE * THIN + .01, W = PM.CARD_W + .05, L = PM.CARD_L + .05, parts = [M.box({ w: W, h: .012, d: L, color: "#1d2429", offset: { x: 0, y: 0, z: 0 } })];
    for (const x of [-W / 2, W / 2]) parts.push(M.box({ w: .014, h: H, d: .12, color: "#1d2429", offset: { x, y: H / 2, z: -L / 2 + .06 } }));
    parts.push(M.box({ w: W, h: H, d: .014, color: "#1d2429", offset: { x: 0, y: H / 2, z: -L / 2 } }));
    return M.merge(...parts);
  });
  // The hand being played, outlined on the felt in the panel's turn green: one line round the outside of all its cards
  // together, MARK_PAD out from them, its corners rounded as the cards' own are (poker-cards.js: 0.034 of a unit card,
  // CARD_K a metre), drawn as unit bars stretched and turned along it.
  // How long a hand settled before the round's end stays on the felt to be read before its cards are taken.
  const SETTLE_HOLD = .8, LAYER = BL.pokerCards.STACK * PM.CARD_K;
  const MARK_PAD = .004, MARK_T = .006, MARK_ARC = Math.PI / 12;
  const markRadius = (size) => .034 * PM.CARD_K * size + MARK_PAD + MARK_T / 2;
  const markBar = M.cached(() => { const g = M.merge(M.box({ w: 1, h: .003, d: 1, color: "#4fd08f", emissive: .9 })); g.castShadow = false; return g; });
  // And a flat triangle on the felt past each of the hand's two ends, the dealer's and the player's, pointing at it (its tip
  // along +x; MARK_AHEAD is the dealer's side of the hand's frame).
  const MARK_TIP = .026, MARK_GAP = .022, MARK_AHEAD = -1;
  const markTip = M.cached(() => { const g = M.lathe({ segments: 3, profile: [[0, 0], [MARK_TIP, 0], [MARK_TIP, .003], [0, .003]], color: "#4fd08f", emissive: .9 }); g.castShadow = false; return g; });
  // How a seat's split hands share its room: GAP apart (their cards SIZE of a card, in `create`), the group SHIFT along the
  // edge toward the table's middle at the outer seats, so four hands stay on the felt and clear of the next seat. GAP is a
  // hand's widest reach along the edge, its first card's half width one way and its eighth card's slide and half width (or a
  // doubled card's, laid across) the other, SIZE[n] * 0.375 cards, and room for the turn outline: no two hands overlap.
  const GAP = [0, 0, .33, .27, .21], SHIFT = [.14, .12, .03, 0, -.03, -.12, -.14];
  const blockMesh = M.cached(() => M.merge(M.box({ w: PM.CARD_L, h: PM.CARD_W * .86, d: 1, color: "#efe9da", offset: { x: 0, y: PM.CARD_W * .43, z: -.5 } })));
  const create = (root, agent, dealerZ, seats) => {
    const offset = dealerZ - PM.DEALER_Z, back = PM.card(null);
    const packets = Array.from({ length: 3 }, () => D.stack(root, back));
    const discards = D.stack(root, back);
    discards.position.x = TRAY.x; discards.position.y = TRAY.y + .006; discards.position.z = TRAY.z;
    const shoe = S.createNode({ geometry: shoeMesh(), position: { x: SHOE_AT.x, y: SHOE_AT.y, z: SHOE_AT.z }, rotation: { x: 0, y: SHOE_AT.yaw, z: 0 }, scale: { x: SHOE_AT.size, y: SHOE_AT.size, z: SHOE_AT.size } });
    const block = S.createNode({ geometry: blockMesh(), position: { x: 0, y: .022, z: FRONT } });
    // The next card, leaning on the block with its back to the mouth.
    const lean = S.createNode({ position: { x: 0, y: .13, z: FRONT + .05 }, rotation: { x: 1.12, y: 0, z: 0 } });
    S.addChild(lean, S.createNode({ geometry: back, rotation: { x: 0, y: Math.PI / 2, z: 0 }, scale: { x: PM.CARD_K, y: PM.CARD_K, z: PM.CARD_K } }));
    S.addChild(shoe, block, lean); S.addChild(root, shoe, S.createNode({ geometry: peekMesh(), position: { x: PEEK.x, y: PEEK.y, z: PEEK.z } }), S.createNode({ geometry: trayMesh(), position: { x: TRAY.x, y: TRAY.y, z: TRAY.z } }));
    // The outline's pieces, enough for the longest hand (MARK_CARDS cards): a bar along each side of the hull round the
    // cards' corner circles, and the turn at each of its corners in bars MARK_ARC apart at most (a whole turn in all).
    const MARK_CARDS = 12, HULL = 4 * MARK_CARDS, mark = S.createNode({ position: { x: 0, y: .805, z: 0 } });
    const bars = Array.from({ length: HULL + Math.ceil(2 * Math.PI / MARK_ARC) + HULL }, () => S.createNode({ geometry: markBar() }));
    const tips = [MARK_AHEAD, -MARK_AHEAD].map(side => S.createNode({ geometry: markTip(), rotation: { x: 0, y: side * Math.PI / 2, z: 0 } }));
    S.addChild(mark, ...bars, ...tips); S.addChild(root, mark); mark.visible = false;
    const PU = new Float64Array(HULL), PV = new Float64Array(HULL), PY = new Float64Array(HULL), ORDER = new Int32Array(HULL), RING = new Int32Array(2 * HULL + 1);
    let used = 0;
    // One bar from (u0, v0) to (u1, v1) at height y, a little long so the pieces meet.
    const bar = (u0, v0, u1, v1, y) => {
      if (used >= bars.length) return;
      const du = u1 - u0, dv = v1 - v0, len = Math.hypot(du, dv), n = bars[used++];
      n.visible = true; n.position.x = (u0 + u1) / 2; n.position.y = y; n.position.z = (v0 + v1) / 2;
      n.rotation.y = Math.atan2(-dv, du); n.scale.x = len + MARK_T / 2; n.scale.z = MARK_T;
    };
    const cross = (o, p, q) => (PU[p] - PU[o]) * (PV[q] - PV[o]) - (PV[p] - PV[o]) * (PU[q] - PU[o]);
    // Round the lane's cards where they are going, once the dealer has asked for the move; hidden otherwise. The hull of
    // every card's corner circles (Andrew's monotone chain, counter-clockwise), pushed out by the circles' radius.
    const outline = (lane, yaw) => {
      const c = Math.cos(yaw), sn = Math.sin(yaw), a = lane[0], size = Math.round(a.scale.x / PM.CARD_K * 50) / 50, count = Math.min(lane.length, MARK_CARDS);
      const r = markRadius(size), ex = PM.CARD_W * size / 2 + MARK_PAD + MARK_T / 2 - r, ez = PM.CARD_L * size / 2 + MARK_PAD + MARK_T / 2 - r;
      let n = 0;
      for (let i = 0; i < count; i++) {
        const dx = lane[i].tx - a.tx, dz = lane[i].tz - a.tz, u = dx * c - dz * sn, v = dx * sn + dz * c, y = Math.max(0, lane[i].ty - .808);
        const across = lane[i].sideways, wu = across ? ez : ex, wv = across ? ex : ez;
        for (let k = 0; k < 4; k++) { PU[n] = u + (k & 1 ? wu : -wu); PV[n] = v + (k & 2 ? wv : -wv); PY[n] = y; ORDER[n] = n; n++; }
      }
      for (let i = 1; i < n; i++) {
        const o = ORDER[i];
        let j = i - 1;
        while (j >= 0 && (PU[ORDER[j]] > PU[o] || PU[ORDER[j]] === PU[o] && PV[ORDER[j]] > PV[o])) { ORDER[j + 1] = ORDER[j]; j--; }
        ORDER[j + 1] = o;
      }
      let h = 0, lo = Infinity, hi = -Infinity, v0 = Infinity, v1 = -Infinity, top = 0;
      for (let i = 0; i < n; i++) { lo = Math.min(lo, PU[i]); hi = Math.max(hi, PU[i]); v0 = Math.min(v0, PV[i]); v1 = Math.max(v1, PV[i]); top = Math.max(top, PY[i]); }
      for (let k = 0; k < 2; k++) { tips[k].position.x = (lo + hi) / 2; tips[k].position.y = top; }
      const out = r + MARK_GAP + MARK_TIP, ahead = MARK_AHEAD > 0 ? v1 + out : v0 - out, behind = MARK_AHEAD > 0 ? v0 - out : v1 + out;
      tips[0].position.z = ahead; tips[1].position.z = behind;
      for (let i = 0; i < n; i++) { while (h >= 2 && cross(RING[h - 2], RING[h - 1], ORDER[i]) <= 0) h--; RING[h++] = ORDER[i]; }
      for (let i = n - 2, low = h + 1; i >= 0; i--) { while (h >= low && cross(RING[h - 2], RING[h - 1], ORDER[i]) <= 0) h--; RING[h++] = ORDER[i]; }
      h--;
      used = 0;
      for (let i = 0; i < h; i++) {
        const p = RING[i], q = RING[(i + 1) % h], z = RING[(i + h - 1) % h];
        // This side's outward normal (counter-clockwise, so to its right), and the side before it's.
        let du = PU[q] - PU[p], dv = PV[q] - PV[p], l = Math.hypot(du, dv);
        const nu = dv / l, nv = -du / l;
        du = PU[p] - PU[z]; dv = PV[p] - PV[z]; l = Math.hypot(du, dv);
        const a0 = Math.atan2(-du / l, dv / l), a1 = Math.atan2(nv, nu);
        let turn = a1 - a0;
        while (turn < 0) turn += 2 * Math.PI;
        const steps = Math.max(1, Math.ceil(turn / MARK_ARC));
        for (let k = 0; k < steps; k++) {
          const t0 = a0 + turn * k / steps, t1 = a0 + turn * (k + 1) / steps;
          bar(PU[p] + r * Math.cos(t0), PV[p] + r * Math.sin(t0), PU[p] + r * Math.cos(t1), PV[p] + r * Math.sin(t1), PY[p]);
        }
        bar(PU[p] + r * nu, PV[p] + r * nv, PU[q] + r * nu, PV[q] + r * nv, (PY[p] + PY[q]) / 2);
      }
      for (let k = used; k < bars.length; k++) bars[k].visible = false;
      mark.position.x = a.tx; mark.position.z = a.tz; mark.rotation.y = yaw; mark.visible = true;
    };
    // The cards in the shoe and in the tray as they stand on the felt.
    let inShoe = R.SHOE, discarded = 0, shoeNo = -1;
    const stock = (left, played) => {
      block.visible = lean.visible = left > 0; block.scale.z = Math.max(.004, BLOCK * left / R.SHOE);
      discards.visible = played > 0; if (played > 0) D.stackHeight(discards, played * THIN);
    };
    const wanted = new Float64Array(6), hands = new Float64Array(6);
    const shuffleClock = new Float64Array([0,1]);
    const sampleShuffle = D.bindShuffle(feltShuffle(), packets, wanted, shuffleClock, 0, 1, R.RIFFLE_S);
    const sourceX = MOUTH.x, sourceZ = MOUTH.z;
    const H = R.HANDS, lanes = Array.from({ length: 1 + seats.length * H }, () => []), swept = new Int32Array(lanes.length).fill(-1);
    // Each lane's cards as they were when taken off the felt, and the round they were taken in: a hand settled early keeps them
    // on its row in the panels until the round is over (`kept`).
    const held = lanes.map(() => ({ round: -1, cards: [] }));
    const SIZE = [1, 1, .82, .66, .5], DROP = .075, SLIDE = .015;
    const events = [], spare = [], signals = [];
    let headPitch = 0, pupils = null, yaw = 0, dip = 0, glance = 0;
    let lastSignal = -1, ack = null, ackUntil = 0;
    const acknowledge = sign => { ack = sign; ackUntil = time + 1.4; changed++; };
    let time = 0, next = 0, end = 0, shuffleAt = -Infinity, riffle = -1;
    let part = -1, cueRound = -1, cueSeat = -1, cuePart = -1, cueAt = -Infinity, still = false;
    let round = -1, turn = -1, changed = 0, cards = 0, riffles = 0, landed = 0, peeked = -1;
    let resting = false;
    const chipSlides = [];
    const home = () => {
      for (const deck of packets) deck.visible = false;
      stock(inShoe, discarded);
      // The left hand beside the shoe's mouth, the right on the rail: each well inside the arm's reach, so the elbows bend and
      // the shoulders stay down.
      wanted[0] = sourceX - .02; wanted[1] = .98; wanted[2] = sourceZ - .32;
      wanted[3] = D.REST_R.x; wanted[4] = D.REST_R.y; wanted[5] = D.REST_R.z + offset;
    };
    home(); hands.set(wanted);
    // Keep the pose with the shoe so a returning dealer can take over mid-gesture.
    const poseDealer = () => {
      D.aim(agent, "armL", hands, 0); D.aim(agent, "armR", hands, 3);
      agent.parts.head.rotation.y = yaw;
      agent.parts.head.rotation.x = headPitch + dip;
      if (pupils) pupils.position.x = glance;
    };
    const setAgent = next => {
      agent = next;
      pupils = agent ? D.dealerEyes(agent) : null;
      if (!agent) return;
      headPitch = agent.parts.head.rotation.x;
      agent.chest.rotation.x = D.LEAN;
      if (agent.wear?.fitted && BL.clankerDress) BL.clankerDress.prepareLean("poker", D.LEAN);
      poseDealer();
    };
    setAgent(agent);
    const acquire = () => {
      let n = spare.pop();
      if (!n) { n = S.createNode(); S.addChild(root, n); }
      n.visible = false; n.shown = undefined; n.face = null; return n;
    };
    const release = n => { n.visible = false; spare.push(n); };
    // A card taken off the felt keeps its face once its node goes back to `spare`: the one it landed with, else (snapped
    // away still in flight) the one it was dealt, and `kept` never reads a released node, which another card may reuse.
    const letGo = card => { if (card.n) { card.value = card.n.shown !== undefined ? card.n.shown : card.n.face; card.n = null; } };
    const clear = snap => {
      const gatherAt = Math.max(time, end);
      if (snap) {
        for (const e of events) if (e.kind === "collect" || e.kind === "burn") { if (e.card) letGo(e.card); release(e.n); }
        events.length = 0; next = end = time; shuffleAt = -Infinity;
      }
      let gathered = 0;
      for (const lane of lanes) gathered = gather(lane, snap, gatherAt, gathered, round);
      if (gathered) next = end;
    };
    // One lane's cards to the discard tray (or straight away, `snap`), after `gathered` others from `at`.
    const gather = (lane, snap, at, gathered, r) => {
      const keep = held[lanes.indexOf(lane)];
      if (lane.length) { keep.round = r; keep.cards.length = 0; }
      for (const n of lane) {
        const card = { n, value: undefined };
        keep.cards.push(card);
        if (snap) { letGo(card); release(n); }
        else { schedule("collect", n, TRAY.x, TRAY.y + .01 + THIN * (discarded + gathered++), TRAY.z, 0, null, at + gathered * .012, .46); events[events.length - 1].card = card; }
      }
      lane.length = 0;
      return gathered;
    };
    // Keep destinations on the event. Later snapshots can arrive while earlier cards are still in flight.
    const schedule = (kind, n, x, y, z, yaw, face, start, duration) => {
      events.push({ kind, n, x, y, z, yaw, face, start, duration, began: false });
      end = Math.max(end, start + duration);
    };
    const sync = (s, snap) => {
      turn = s.phase === "players" ? s.turn : -1; part = s.part; still = snap === "calm";
      if (turn !== cueSeat || part !== cuePart || round !== s.round) cueAt = -Infinity;
      resting = false;
      const opening = round !== s.round, immediate = snap || round < 0 || s.round < round;
      if (immediate || opening || s.phase === "bets" && lanes[0].length) {
        clear(immediate);
      }
      // (a server from before the shoe says nothing of one)
      const stand = s.shoe || { n: 0, left: R.SHOE };
      if (immediate) {
        inShoe = stand.left;
        discarded = Math.max(0, R.SHOE - inShoe - s.dealer.length - s.seats.reduce((n, p) => n + (p ? p.hands.reduce((m, h) => m + (h.settled ? 0 : h.cards.length), 0) : 0), 0));
      } else if (stand.n !== shoeNo) {
        // All six decks riffled, cut and stood back in the shoe, then one card burned.
        shuffleAt = Math.max(time, end); riffle = -1; next = end = shuffleAt + R.SHUFFLE_S;
        const n = acquire();
        n.position.x = sourceX; n.position.y = MOUTH.y; n.position.z = sourceZ; n.rotation.y = 0;
        n.scale.x = n.scale.y = n.scale.z = PM.CARD_K;
        schedule("burn", n, TRAY.x, TRAY.y + .012, TRAY.z, 0, null, end + T.TAKE, .4);
        next = end;
      }
      shoeNo = stand.n;
      if (immediate || opening) {
        signals.length = 0; dip = 0;
        if (agent) agent.parts.head.rotation.x = headPitch;
        if (opening || !s.signal || s.signal.seq < lastSignal) { lastSignal = -1; ack = null; }
      }
      const sign = s.signal;
      if (sign && sign.seq > lastSignal) {
        lastSignal = sign.seq;
        if (immediate && !opening && snap === "calm") acknowledge(sign);
        if (!immediate && !opening && s.phase !== "bets") {
          const start = Math.max(time, end);
          signals.push({ seat: sign.seat, action: sign.action, start, seen:false });
          next = end = start + BL.blackjackRules.SIGNAL_MS / 1000;
        }
      }
      round = s.round;
      // (`sideways`: a doubled hand's one card, laid across as a casino deals it)
      // Each card lies a whole card's STACK (poker-cards.js) over the one under it, so no lower card's print rises through it;
      // a split hand's cards each lie under the one before (`count`, its cards), the last on the felt.
      const place = (id, k, value, hands = 1, sideways = false, count = 0) => {
        const lane = lanes[id], j = Math.floor((id - 1) / H), seat = seats[j], size = SIZE[hands];
        // A single hand spreads its cards along the edge; split hands cascade theirs in toward the dealer (DROP a card, a little
        // aside, SLIDE), so each keeps about a card's width and four of them stay inside the seat's own stretch of felt, each card
        // lying under the one before it so its upright corner shows past that card's top.
        const yaw = (id ? seat.yaw + Math.PI : 0) + (sideways ? Math.PI / 2 : 0), split = hands > 1, step = Math.min(k, split ? 7 : 10);
        const dx = (split ? step * SLIDE * size : step * .088 - .09) + handAt((id - 1) % H, hands, j), dv = split ? step * DROP * size : 0;
        const x = (id ? seat.cardX - seat.nx * dv : 0) + Math.cos(yaw) * dx;
        const z = (id ? seat.cardZ - seat.nz * dv : -.38) - Math.sin(yaw) * dx, y = .808 + (id ? (split ? Math.max(0, count - 1 - k) : k) : k === 1 && value === null ? -1 : k) * LAYER;
        let n = lane[k], fresh = !n;
        if (fresh) lane[k] = n = acquire();
        const moved = !fresh && (n.tx !== x || n.tz !== z || n.ty !== y);
        const reveal = !fresh && n.face !== value;
        n.scale.x = n.scale.z = PM.CARD_K * size; n.scale.y = PM.CARD_K;
        n.tx = x; n.tz = z; n.ty = y; n.face = value; n.sideways = sideways;
        if (immediate) {
          n.visible = true; n.position.x = x; n.position.y = y; n.position.z = z;
          n.rotation.y = yaw; n.rotation.z = 0; n.geometry = PM.card(value); n.shown = value;
          return;
        }
        if (fresh) {
          const start = Math.max(next, time) + T.TAKE;
          schedule("pitch", n, x, y, z, yaw, value, start, T.FLY + T.FLY_M * Math.hypot(x-sourceX, z-sourceZ));
          next = start + beat - T.TAKE;
        } else if (reveal || moved) {
          const start = Math.max(end, time) + (reveal ? T.TAKE : 0);
          schedule(reveal ? "turn" : "slide", n, x, y, z, yaw, value, start, reveal ? .35 : .18);
          next = start + (reveal ? .35 : .18);
        }
      };
      if (opening && !immediate && s.dealer.length) {
        for (let k = 0; k < 2; k++) {
          s.seats.forEach((p, j) => { if (p?.hands[0]) place(1 + j*H, k, p.hands[0].cards[k]); });
          place(0, k, k === 1 ? null : s.dealer[k]);
        }
      }
      // The dealer looks under an ace or a ten once the cards are out, and under an ace only once insurance has closed.
      if (immediate) peeked = s.round;
      if (!immediate && peeked !== s.round && s.phase !== "insurance" && s.phase !== "bets" && lanes[0].length === 2 && R.peeks(s.dealer[0])) {
        peeked = s.round;
        const start = Math.max(end, time);
        for (const n of lanes[0]) schedule("peek", n, n.tx, n.ty, n.tz, 0, n.face, start, R.PEEK_S);
        next = end;
      }
      s.seats.forEach((p, j) => {
        if (!p) return;
        const first = 1 + j*H, n = p.hands.length;
        p.hands.forEach((h, k) => {
          // A hand split off: the second card of the one it came from moves over to start it, before either draws. (Its lane is
          // empty again once a settled hand's cards have been taken: that is not a new split.)
          const from = lanes[first + (h.from ?? 0)];
          if (k && swept[first+k] !== s.round && !lanes[first+k].length && from.length === 2) lanes[first+k].push(from.pop());
        });
        p.hands.forEach((h, part) => {
          // A hand settled before the round's end (a bust, a blackjack, even money, a surrender) has its cards taken to the
          // discard tray there and then, as a casino dealer does, a beat after its last card lands so it can be read.
          const id = first + part;
          if (h.settled && swept[id] === s.round) return;
          if (!(h.settled && immediate)) h.cards.forEach((v, k) => place(id, k, v, n, h.doubled && k === 2, h.cards.length));
          if (!h.settled) return;
          swept[id] = s.round;
          if (gather(lanes[id], immediate, Math.max(time, end) + (h.gave ? 0 : SETTLE_HOLD), 0, s.round)) next = end;
        });
      });
      s.dealer.forEach((v, k) => place(0, k, v));
      if (immediate) { changed++; home(); }
    };
    // The dealer rakes a losing bet to the rack and sends a winning stack out along the felt. A chip of the float (`row`, of
    // its rows, or past them for its change) is out of sight until the dealer takes it from there, telling `chipHook` as it
    // leaves the row or lands in it, and once no chip is moving (row -1).
    let chipHook = null;
    const slideChips = (node, x, z, toX, toZ, collect, seat, row = -1) => {
      // (from the end of the table play finishes at back to the one it starts from, as a casino dealer settles)
      chipSlides.push({node, x, z, toX, toZ, collect, row, out: false, start: Math.max(time, end) + (R.SEATS - 1 - seat) * .17});
      if (row >= 0 && !collect) node.visible = false;
      resting = false;
    };
    // A hit is two downward taps of the extended index, the other fingers
    // tucked. A stand sweeps an open hand in line with the forearm.
    const palmTurn = new Float32Array(4), inverse = new Float32Array(4);
    const gloveSignal = (cave, u, hit) => {
      const fit = cave.traits.shell.table;
      const p = cave.parts, arm = p.armR, hand = p.fingersR, Q = BL.math.quat;
      const v = Math.min(1, u / .21, (1-u) / .21), reach = v*v*(3-2*v);
      const t = Math.min(1, Math.max(0, (u-.18)/.64)), sweep = t*t*(3-2*t);
      const tap = hit ? Math.min(1, 1.08 * Math.sin(2*Math.PI*t) ** 2) : 0;
      if (hit) {
        // At the bottom of each beat the index pad reaches the felt.
        BL.pokerTells.handle(cave, reach, fit.tap[0], fit.tap[1] - fit.tapDrop*tap, fit.tap[2]);
        // Aim the index at the felt only for the taps. Account for the
        // glove's built-in roll when turning into forearm space.
        const a = arm.quaternion;
        if (!a) return; // No wrist turn when the tap has no shoulder solution.
        Q.fromAxisAngle(palmTurn, 1, 0, 0, p.forearmR.rotation.x);
        Q.multiply(inverse, a, palmTurn);
        inverse[0] *= -1; inverse[1] *= -1; inverse[2] *= -1;
        Q.fromAxisAngle(palmTurn, 1, 0, 0, -Math.PI/2 + fit.tapTurn[0] + fit.tapTurn[1]*tap);
        Q.multiply(inverse, inverse, palmTurn);
        Q.fromAxisAngle(palmTurn, 0, 1, 0, Math.PI-cave.traits.shell.palmTurn);
        Q.multiply(hand.quaternion, inverse, palmTurn);
        Q.fromAxisAngle(palmTurn, 0, 1, 0, Math.PI/2);
        Q.slerpTo(hand.quaternion, palmTurn, 1-reach);
      } else {
        // Swing around the planted shoulder with a constant elbow bend.
        const angle = fit.sweepTurn[0] + fit.sweepTurn[1]*sweep, shoulder = arm.position;
        BL.pokerTells.handle(cave, reach, shoulder.x + fit.sweep[0]*Math.sin(angle), fit.sweep[1], shoulder.z + fit.sweep[0]*Math.cos(angle), true);
        // Keep the resting glove's local roll so the wrist follows the arm.
        Q.fromAxisAngle(hand.quaternion, 0, 1, 0, Math.PI/2);
      }
      const d = BL.pokerTells.glove(hand, cave.traits.shell);
      if (!d) return;
      const curl = hit ? reach : 0, flat = hit ? 0 : reach, flex = BL.pokerTells.flex;
      const { outer: o, middle: m, index: i, thumb } = cave.traits.shell.signal;
      flex(d[0], d[0].base + o[0]*curl + o[1]*flat, d[0].tip + o[2]*curl + o[3]*flat, d[0].spread + o[4]*curl + o[5]*flat);
      flex(d[1], d[1].base + m[0]*curl + m[1]*flat, d[1].tip + m[2]*curl + m[3]*flat, d[1].spread);
      flex(d[2], d[2].base + i[0]*tap + i[1]*reach, d[2].tip + i[2]*reach + i[3]*tap, d[2].spread + i[4]*flat);
      flex(d[3], d[3].base + thumb[0]*curl + thumb[1]*flat, d[3].tip + thumb[2]*curl, d[3].spread + thumb[3]*flat);
    };
    const poseSignal = (cave, j) => {
      const sign = signals[0], elapsed = sign ? time - sign.start : -1;
      if (!sign || sign.seat !== j || elapsed < 0 || elapsed >= .56) {
        if (cave.blackjackSign) { BL.pokerTells.settle(cave); cave.blackjackSign = false; }
        return;
      }
      cave.blackjackSign = true;
      const u = elapsed / .56, reach = Math.min(1, u / .23, (1-u) / .22);
      const hand = Math.min(1, Math.max(0, (u-.23)/.55)), hit = sign.action === "hit";
      if (cave.parts.fingersR?.skins?.table && BL.crew.shellRig(cave)) return gloveSignal(cave, u, hit);
      const scale = cave.root.scale.x || 1;
      // Lay the right hand over the near rail. Hit taps twice in place, never down to the felt. Stand sweeps horizontally.
      const x = -.13 + (hit ? .04*Math.sin(4*Math.PI*hand) : .30*Math.sin(2*Math.PI*hand));
      const y = .95;
      if (!cave.modelled || !cave.parts.forearmR) {
        const arm = cave.parts.armR;
        if (arm) {
          arm.rotation.x = -.9 - reach*.67;
          arm.rotation.y = reach*(hit ? .08 + .08*Math.sin(4*Math.PI*hand) : .50*Math.sin(2*Math.PI*hand));
        }
        return;
      }
      BL.pokerTells.handle(cave, reach, x/scale, (y-cave.root.position.y)/scale, .91/scale);
    };
    const update = (dt, far) => {
      time += dt;
      if (ack && time >= ackUntil) { ack = null; changed++; }
      for (const sign of signals) {
        if (time < sign.start + .32) break;
        if (!sign.seen) { sign.seen = true; acknowledge(sign); }
      }
      while (signals.length && time >= signals[0].start + BL.blackjackRules.SIGNAL_MS/1000) { signals.shift(); changed++; }
      const sign = signals[0], acknowledging = sign && time >= sign.start;
      if (resting && !events.length && !chipSlides.length && time > end && time - dt > end) return;
      home();
      const sh = time - shuffleAt;
      if (sh >= 0 && sh < R.SHUFFLE_S) {
        // Poker's shuffle with its two riffles played over and over, a handful at a time: the tray empties as the shoe fills.
        const pair = 2 * R.PASS_S, extra = (R.RIFFLES - 2) * R.PASS_S, turns = sh - T.GATHER;
        shuffleClock[0] = turns < 0 ? sh : turns < extra + pair ? T.GATHER + turns % pair : sh - extra;
        const key = sampleShuffle(), u = sh / R.SHUFFLE_S;
        inShoe = Math.round(R.SHOE * u); discarded = R.SHOE - inShoe; stock(inShoe, discarded);
        // The first handful comes off the tray, and the last goes to the shoe.
        const from = Math.max(0, 1 - sh / T.GATHER), to = Math.max(0, 1 - (R.SHUFFLE_S - sh) / T.HOME);
        const dx = from * (TRAY.x - D.DECK.x) + to * (sourceX - D.DECK.x), dz = AHEAD * (1 - from - to) + from * (TRAY.z - D.DECK.z - offset) + to * (sourceZ - D.DECK.z - offset);
        wanted[0] += dx; wanted[2] += dz; wanted[3] += dx; wanted[5] += dz;
        for (const deck of packets) {
          deck.position.x += dx; deck.position.z += offset + dz;
          // These packets pivot about the short end resting on the felt.
          deck.rotation.x = deck.rotation.z; deck.rotation.z = 0;
        }
        wanted[2] += offset; wanted[5] += offset;
        if (key >= 0 && key !== riffle) riffles++;
        riffle = key;
      } else if (sh >= R.SHUFFLE_S && sh - dt < R.SHUFFLE_S) { inShoe = R.SHOE; discarded = 0; stock(inShoe, discarded); changed++; }
      let keep = 0, peeking = 0;
      for (const e of events) {
        const age = time - e.start, n = e.n, burn = e.kind === "burn", pitch = e.kind === "pitch", flip = e.kind === "turn", sweep = burn || e.kind === "collect";
        // The left hand slides each card out of the shoe, even while the last one lands. The right turns cards over and gathers them.
        if (age >= -T.TAKE && age < T.BEAT_HOLE && (pitch || burn)) {
          const reach = Math.max(0, .3 * Math.sin(Math.PI * age / (T.BEAT_HOLE + .1)));
          wanted[0] = sourceX + (e.x-sourceX)*reach; wanted[1] = .9; wanted[2] = sourceZ - .05 + (e.z-sourceZ)*reach;
        } else if (age >= -T.TAKE && age < T.BEAT_HOLE && (flip || sweep)) {
          wanted[3] = flip ? e.x : -.45; wanted[4] = .89; wanted[5] = flip ? e.z : TRAY.z;
        }
        if (age < 0) { events[keep++] = e; continue; }
        if (!e.began) {
          e.began = true;
          e.sx = pitch ? sourceX : n.position.x; e.sz = pitch ? sourceZ : n.position.z;
          e.sy = pitch ? MOUTH.y : n.position.y;
          e.angle = pitch ? 0 : n.rotation.y; e.startFace = n.shown;
          if (pitch || burn) inShoe = Math.max(0, inShoe - 1);
        }
        const u = Math.min(1, age / e.duration), glide = 1 - (1-u)*(1-u);
        // The hole card is slid in flat, under the card showing.
        const tuck = pitch && e.y < .808, roll = u*u*(3-2*u), arc = tuck ? 0 : pitch ? .10 : flip ? .085 : .028;
        n.visible = true; n.position.x = e.sx + (e.x-e.sx)*glide; n.position.z = e.sz + (e.z-e.sz)*glide;
        n.position.y = e.sy + (e.y-e.sy)*(tuck ? Math.min(1, 2*glide) : glide) + arc * Math.sin(Math.PI*glide);
        n.rotation.y = e.angle + Math.atan2(Math.sin(e.yaw-e.angle),Math.cos(e.yaw-e.angle))*glide;
        const angle = sweep && e.startFace != null ? Math.PI*roll : (pitch || flip) && e.face !== null ? Math.PI*(1-roll) : 0;
        const face = sweep ? e.startFace : e.face;
        if (e.kind === "peek") {
          // The two cards squared up, the one showing on top, turned sideways and slid in to the mirror, then laid out again.
          const k = Math.max(0, Math.min(1, u / .45, (1-u) / .32));
          const square = eased(k, 0, .35), turned = eased(k, .25, .75); peeking = eased(k, .75, 1);
          const x = e.x + (PAIR.x-e.x)*square;
          n.position.x = x + IN*peeking; n.position.y = e.y; n.position.z = e.z + (PAIR.z-e.z)*turned; n.rotation.y = Math.PI/2*turned;
          wanted[3] = n.position.x - .16; wanted[4] = .88; wanted[5] = n.position.z + .06;
        }
        n.geometry = angle < Math.PI/2 && face != null ? PM.card(face) : back;
        n.rotation.z = angle >= Math.PI/2 ? angle-Math.PI : angle;
        if (u < 1) events[keep++] = e;
        else if (sweep) {
          if (e.card) letGo(e.card);
          release(n); discarded++;
        }
        else { n.shown = e.face; changed++; if (pitch || flip) cards++; }
      }
      events.length = keep;
      let sliding = 0;
      const moving = chipSlides.length;
      for (const c of chipSlides) {
        const u = Math.min(1, Math.max(0, (time-c.start)/.52)), amount = u*u*(3-2*u);
        if (u > 0 && !c.out && c.row >= 0 && !c.collect) { c.out = true; c.node.visible = true; chipHook?.(c.row, -1); }
        c.node.position.x = c.x + (c.toX-c.x)*amount; c.node.position.z = c.z + (c.toZ-c.z)*amount;
        if (u > 0 && u < 1) {
          wanted[3] = -.35 + .32*c.node.position.x; wanted[4] = .92;
          wanted[5] = sourceZ + .30*(c.node.position.z-sourceZ);
        }
        if (u < 1) chipSlides[sliding++] = c;
        else { landed++; if (c.collect) { c.node.visible = false; if (c.row >= 0) chipHook?.(c.row, 1); } }
      }
      chipSlides.length = sliding;
      if (moving && !sliding) chipHook?.(-1, 0);
      // Invite the next hand only once its cards and the previous player's signal have landed.
      if (turn >= 0 && !keep && !signals.length && (round !== cueRound || turn !== cueSeat || part !== cuePart)) {
        cueRound = round; cueSeat = turn; cuePart = part; cueAt = time;
      }
      const lit = turn >= 0 && cueRound === round && cueSeat === turn && cuePart === part ? lanes[1 + turn * H + part] : null;
      if (lit?.length) outline(lit, seats[turn].yaw + Math.PI); else mark.visible = false;
      const age = time - cueAt, inviting = turn >= 0 && age < .65 && !acknowledging && !keep && !still;
      if (inviting) {
        const chair = seats[turn], reach = Math.sin(Math.PI * age / .65);
        wanted[3] += (chair.betX - wanted[3]) * .22 * reach;
        wanted[4] += .10 * reach;
        wanted[5] += (chair.betZ - wanted[5]) * .24 * reach;
      }
      const ease = far ? 1 : 1 - Math.exp(-24*dt);
      for (let i = 0; i < 6; i++) hands[i] += (wanted[i] - hands[i])*ease;
      const seat = acknowledging ? seats[sign.seat] : turn >= 0 && !keep && !(sh >= 0 && sh < R.SHUFFLE_S) ? seats[turn] : null;
      const look = seat ? Math.atan2(seat.x, seat.z-dealerZ-.25) : 0;
      const headYaw = Math.max(-.45, Math.min(.45, look)), gaze = far ? 1 : 1 - Math.exp(-6*dt);
      yaw += (headYaw-yaw)*gaze;
      const nod = acknowledging ? Math.min(1, Math.max(0, (time-sign.start-.32)/.40)) : 0;
      dip = .19*Math.sin(Math.PI*nod) + .42*peeking;
      resting = !inviting && !keep && !sliding && time > end + .3 && (far || Math.abs(headYaw-yaw) < .0001 && Math.abs(hands[3]-wanted[3]) < .0001 && Math.abs(hands[5]-wanted[5]) < .0001);
      glance += (.04*Math.max(-1,Math.min(1,(look-headYaw)/.6))-glance)*gaze;
      if (agent) poseDealer();
    };
    return { setAgent, sync, update, poseSignal,
      invited(s) { return turn >= 0 && cueRound === s.round && cueSeat === s.turn && cuePart === s.part; }, get acknowledged() { return ack; }, slideChips, resetChips() { chipSlides.length = 0; chipHook?.(-1, 0); }, get sliding() { return chipSlides.length; }, set chipHook(f) { chipHook = f; }, get busy() { return signals.length > 0 || events.some(e => e.kind !== "collect" && e.kind !== "burn"); },
      get shuffling() { return time < shuffleAt + R.SHUFFLE_S; },
      glanceAt(id) {
        const lane = lanes[id];
        if (!lane?.length) return null;
        const n = lane[id === 0 ? 0 : (lane.length-1)>>1];
        return n.shown !== undefined ? n.position : null;
      },
      shown(id) { return lanes[id].filter(n => n.shown !== undefined).map(n => n.shown); },
      // Whether every card dealt to a lane has landed, those already being taken off the felt included.
      down(id) { return lanes[id].every(n => n.shown !== undefined) && held[id].cards.every(c => !c.n || c.n.shown !== undefined); },
      // The cards a lane had landed when they were taken off the felt in round `r` (null if none were taken that round).
      kept(id, r) { const k = held[id]; return k.round !== r ? null : k.cards.map(c => c.n ? c.n.shown : c.value).filter(v => v !== undefined && v !== null); },
      get changed() { return changed; }, get cards() { return cards; }, get riffles() { return riffles; }, get landed() { return landed; } };
  };
  // How far along the edge split hand `k` of `n` at seat `j` stands from the seat's middle (its chips line up under it, blackjack-floor.js).
  const handAt = (k, n, j) => n > 1 ? (k - (n - 1) / 2) * GAP[n] + SHIFT[j] : 0;
  BL.blackjackDealer = { create, handAt };
})();
