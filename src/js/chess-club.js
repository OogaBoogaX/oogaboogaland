// Ooga's Gambit's club: nine regulars, invented Oogas under a name no GitHub login can hold (`<id>/oogas-gambit`), so
// none is ever registered in `BL.characters` or joins the roster. They play at the practice tables at a human pace
// (`thinkTime`), against each other or against the visitor, who finds them sitting at a table waiting for a game.
// After a game a regular wanders the balcony a while, watching the games under way at the tables and in the pit, then
// sits down to play one who waits or to wait itself. They keep to the balcony (the floor at 0), routed over a lattice
// searched by A* as the Ember Den's crowd is (`poker-crowd.js`), give way to the visitor and other players, and are
// nobody's walk block. Each page has its own club; nothing of it is sent. Nothing allocates a frame but the searches'
// own `chessCpu.create`, one a regular's move.
//
// The house rules at the tables, which the club keeps for the visitor (the scene asks): a game at a practice table is
// always two Oogas sitting across from each other, and its clocks run only while both sit. Sat at an empty table the
// visitor may call a regular over (`call`: the nearest free one comes and plays) or wait for a challenger (`challenge`:
// the next regular looking for a game comes, and one is sent if none has after CHALLENGE s); a regular waiting alone
// plays whoever sits across from it (`claim`). At a table where two regulars play, the visitor may ask for the winner
// (`queue`: winner stays on, the loser gives up the chair once the game is over and the winner waits for the visitor,
// RESERVE s) or a new game (`invite`: a free regular goes to the free table nearest the visitor and waits there for
// them, as long). Regulars play their own games at the house time control (`HOUSE`, blitz) and keep an eye on their
// clocks: the less time left, the quicker they move. The club tells the scene through `hooks`: `joined(i, regular)`
// once a regular sits across from the visitor waiting at table i, `winner(i, regular)` once a winner waits for them,
// and `gaveUp(i, regular)` once a regular stops waiting.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, M = BL.models;
  const TAG = "/oogas-gambit";
  // Each regular's id, name, pace (how long it thinks, as a share) and rating, which sets how well it plays
  // (`strength`). The pit's CPU plays at CPU_RATING.
  const REGULARS = [["flint", "Grandmaster Flint", 1.25, 2000], ["pebble", "Pebble", 0.7, 600], ["ochre", "Ochre", 1, 1400],
    ["basalt", "Old Basalt", 1.4, 1800], ["moss", "Moss", 0.85, 800], ["tusk", "Tusk", 0.9, 1100], ["ember", "Ember", 0.75, 1250],
    ["quartz", "Quartz", 1.1, 1600], ["fern", "Fern", 0.95, 950]];
  const CPU_RATING = 1200;
  // A rating's play: how deep the CPU searches (1 to 3 plies before its capture search) and how far behind the best
  // move it may play (`slack`, centipawns, chess-cpu.js), less the higher the rating within each depth.
  const strength = rating => {
    const depth = rating < 900 ? 1 : rating < 1550 ? 2 : 3;
    const lo = depth === 1 ? 500 : depth === 2 ? 900 : 1550, hi = depth === 1 ? 900 : depth === 2 ? 1550 : 2050;
    const k = Math.min(1, Math.max(0, (rating - lo) / (hi - lo)));
    return { depth, slack: Math.round((depth === 1 ? 320 : depth === 2 ? 200 : 90) * (1 - k)) };
  };
  // The time controls the visitor chooses from at a practice table (`limit` a side, `inc` a move, in ms), and the
  // house's, which the regulars play each other at.
  const CONTROLS = Object.freeze([
    Object.freeze({ id: "bullet", name: "Bullet 2+1", limit: 120000, inc: 1000 }),
    Object.freeze({ id: "blitz", name: "Blitz 5+3", limit: 300000, inc: 3000 }),
    Object.freeze({ id: "rapid", name: "Rapid 10+0", limit: 600000, inc: 0 }),
    // No clocks at all; coached adds a hint on request and a word on every move the visitor makes, and is never rated.
    Object.freeze({ id: "untimed", name: "Untimed", untimed: true }),
    Object.freeze({ id: "coached", name: "Untimed, coached", untimed: true, coach: true })]);
  const HOUSE = CONTROLS[1];
  const LINES = {
    hello: ["Fancy a game?", "Sit down, I'll go easy.", "Pick a side!", "Care for a game?"],
    start: ["Good luck.", "Let's play.", "Your move.", "Ooga!"],
    win: ["Checkmate. Good game!", "Good game!", "Ha! Well fought.", "That's the game."],
    lose: ["Well played.", "You got me.", "Good game.", "Ugh. Again sometime?"],
    draw: ["A draw, then.", "Nobody wins today.", "Fair enough. Draw."],
    come: ["Coming!", "A game? Gladly.", "On my way.", "You're on."],
    stay: ["Winner stays! Sit down.", "Next! Who's playing me?", "I'll take you on."],
    tired: ["I'll find another game.", "Maybe later, then."],
    later: ["After this game!", "Let me finish this one.", "Be right there, after this."],
    bumped: ["Hey! We were mid-game!", "Rude!", "Fine. Take my chair.", "I was winning, you know."],
    restart: ["A new game, then.", "Fine, from the top.", "Sit down, I'll take you on."]
  };

  // ---- the regulars' clothes ----
  // The club dresses as a university chess club of the early sixties: navy blazers with a crest over oxford shirts
  // and striped ties, V-neck sweaters, argyle vests and cardigans, a tweed jacket with elbow patches, grey flannels,
  // khakis and cords on penny loafers; the women in blazers, cardigans and sweaters over pleated skirts, knee socks and
  // saddle shoes or Mary Janes, hair in a bob or a bun with a headband. As the Ember Den's crowd is dressed
  // (poker-crowd-models.js), the clothes paint the body's own blocks (`torso`: x 0 to 8, its middle 4 and +x the
  // wearer's left; y 0 to 7, the trousers or the skirt's top in rows 0 and 1; z 0 to 5, the front 4 and 5; `gear` the
  // arms and legs), hair goes on a bald head (`crown`), and a skirt stands apart as a node of its own (`extras`).
  // The hooks draw nothing from `k.rand`, so each regular looks the same on every page.
  const SHIRT = "#f1ede2", GOLD = "#d6b04e", SKIRT_SIT = -0.8;
  const STYLE = Object.freeze({
    flint: { style: "blazer", main: "#1e2942", tie: "#7a1f2b", stripe: "#d6b04e", low: "#7b7d82", shoes: "#3e2617" },
    pebble: { style: "cardigan", main: "#e6dbc2", trim: "#26304a", shirt: SHIRT, skirt: "#26304a", socks: "#f3efe6", shoes: "saddle", hair: "down", band: "#b0283a" },
    ochre: { style: "sweater", main: "#c8962e", tie: "#1e2942", stripe: "#8a2a2a", low: "#b9a47c", shoes: "#5a3520" },
    basalt: { style: "tweed", main: "#6b5440", patch: "#3e3027", tie: "#2f4a3a", stripe: "#c9b48a", low: "#4f4236", shoes: "#2a1d14" },
    moss: { style: "vest", main: "#2f5d45", line: "#e9dfc6", alt: "#1e2942", tie: "#1e2942", stripe: "#2f5d45", low: "#7b7d82", shoes: "#3e2617" },
    tusk: { style: "varsity", main: "#ece3cc", trim: "#7a1f2b", shirt: SHIRT, low: "#b9a47c", shoes: "#5a3520" },
    ember: { style: "blazer", main: "#1e2942", tie: "#8e2430", stripe: "#1e2942", skirt: "#8e2430", socks: "#1e2942", shoes: "#141214", hair: "up", band: "#1e2942" },
    quartz: { style: "sweater", main: "#9fb7d6", shirt: SHIRT, skirt: "#6f727a", socks: "#f3efe6", shoes: "saddle", hair: "down", band: "#26304a" },
    fern: { style: "cardigan", main: "#355e3b", trim: "#2a4a2f", shirt: "#cfdcec", tie: "#7a1f2b", stripe: "#d6b04e", low: "#3f4046", shoes: "#3e2617" }
  });
  // A woman's face and build, and a bearded man's; every other regular is clean-shaven. Their own hair, cut neat.
  const LOOKS = Object.freeze({ pebble: "lady", ember: "lady", quartz: "lady", flint: "beard", basalt: "beard" });
  const lookOf = id => LOOKS[id] === "lady" ? { slim: true, build: "slim", cleanShaven: true, bald: true, noFlaps: true }
    : LOOKS[id] === "beard" ? { bald: true, face: "beard", noFlaps: true } : { bald: true, cleanShaven: true, noFlaps: true };
  // A pleated skirt from the waist to above the knee, at a height of one (the node scaled by the Ooga's), the root at
  // the hip: sixteen pleats with a darker band at the hem.
  const skirts = M.scopedMap();
  const skirtOf = (color) => {
    let geo = skirts.get(color);
    if (!geo) {
      const dark = "#" + [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, "0")).join("");
      skirts.set(color, geo = BL.models.merge(
        BL.models.lathe({ segments: 16, profile: [[0, -0.2], [0.29, -0.2], [0.3, -0.175], [0.26, 0], [0.22, 0.1], [0, 0.1]], color }),
        BL.models.lathe({ segments: 16, profile: [[0.292, -0.205], [0.3, -0.205], [0.302, -0.18], [0.292, -0.18]], color: dark })));
    }
    return geo;
  };
  const dressOf = (o) => ({
    torso(k, v) {
      const c = k.color, main = c(o.main), shirt = c(o.shirt || SHIRT), low = o.skirt ? c(o.skirt) : c(o.low), tie = c(o.tie || o.main), stripe = c(o.stripe || o.tie || o.main);
      const trim = c(o.trim || o.main), gold = c(GOLD), patch = c(o.patch || o.main), line = c(o.line || o.main), alt = c(o.alt || o.main);
      v.fill(0, 8, 0, 7, 0, 5, (x, y, z) => {
        const front = z >= 4, dx = Math.abs(x - 4);
        if (y <= 1) return low;
        // The collar, and a tie in its stripes down the shirt where the jacket or sweater opens over it.
        if (front && y === 7 && dx <= 1) return shirt;
        const tied = !!o.tie && front && x === 4;
        if (o.style === "blazer" || o.style === "tweed") {
          if (front && ((y >= 5 && dx <= 1) || (y === 4 && dx === 0))) return tied ? (y % 2 ? tie : stripe) : shirt;
          if (front && dx === 2 && y >= 4) return o.style === "tweed" ? patch : trim;
          if (o.style === "blazer" && front && x === 6 && y === 5) return gold;
          if (front && x === 4 && (y === 2 || y === 3)) return o.style === "blazer" ? gold : patch;
          return main;
        }
        if (o.style === "sweater" || o.style === "vest") {
          if (front && ((y >= 6 && dx <= 1) || (y === 5 && dx === 0))) return tied ? (y % 2 ? tie : stripe) : shirt;
          // A ribbed hem, in the sweater's own colour unless it has a trim (never a band of its own, which the modelled
          // body would take for a belt).
          if (y === 2) return o.trim ? trim : main;
          if (o.style === "vest" && front) {
            const u = x + y, w = x - y + 16;
            return u % 4 === 0 || w % 4 === 0 ? line : ((u >> 2) + (w >> 2)) % 2 ? main : alt;
          }
          return main;
        }
        // A cardigan, open down its middle over the shirt (and tie), buttoned along one edge; a varsity cardigan
        // with a band of its colour round the hem and across the chest.
        if (front && x === 4 && y >= 2) return tied && y >= 3 ? (y % 2 ? tie : stripe) : shirt;
        if (front && x === 3 && y % 2 === 1) return trim;
        if (o.style === "varsity" && y === 5) return trim;
        return main;
      });
      k.loin = [low, low];
    },
    gear(k) {
      const u = k.u, c = k.color, skin = k.P.skin, main = c(o.main), arm = M.makeVox(), leg = M.makeVox();
      const shirt = c(o.shirt || SHIRT), trim = c(o.trim || o.main);
      arm.fill(0, 2, 0, 1, 0, 2, skin);
      if (o.style === "vest") arm.fill(0, 2, 2, 10, 0, 2, shirt);
      else {
        arm.fill(0, 2, 2, 2, 0, 2, shirt);
        arm.fill(0, 2, 3, 10, 0, 2, main);
        if (o.style === "tweed") arm.fill(0, 2, 5, 6, 0, 0, c(o.patch));
        if (o.style === "varsity") { arm.fill(0, 2, 3, 3, 0, 2, trim); arm.fill(0, 2, 6, 7, 0, 2, trim); }
      }
      if (o.skirt) {
        // Bare knees over knee socks, then saddle shoes (white with a dark saddle) or Mary Janes.
        leg.fill(0, 3, 3, 4, 0, 3, skin);
        leg.fill(0, 3, 2, 2, 0, 3, c(o.socks));
        if (o.shoes === "saddle") { leg.fill(0, 3, 0, 1, 0, 5, c("#f3efe6")); leg.fill(0, 3, 1, 1, 1, 3, c("#1a1714")); leg.fill(0, 3, 0, 0, 0, 5, c("#8a5a3a")); }
        else { leg.fill(0, 3, 0, 1, 0, 5, c(o.shoes)); leg.fill(0, 3, 1, 1, 3, 3, c("#3a3438")); }
      } else {
        leg.fill(0, 3, 2, 4, 0, 3, c(o.low));
        // Penny loafers: the strap across the vamp a shade lighter.
        leg.fill(0, 3, 0, 1, 0, 5, c(o.shoes));
        leg.fill(0, 3, 1, 1, 4, 4, c("#8a5a3a"));
      }
      k.parts.armR.geometry = k.parts.armL.geometry = k.vg(arm, { x: -1.5 * u, y: -11 * u, z: -1.5 * u });
      k.parts.legR.geometry = k.parts.legL.geometry = k.vg(leg, { x: -2 * u, y: -5 * u, z: -2.5 * u });
    },
    // A man's hair cut short, a woman's to the jaw or up in a bun, a headband across it; all on a bald head, so the
    // island's ragged crown never shows through.
    crown(k, v) {
      const hair = k.hairJ;
      v.fill(-1, 7, 6, 7, -1, 6, hair);
      if (!o.hair) { for (const x of [-1, 7]) v.fill(x, x, 4, 5, -1, 3, hair); v.fill(-1, 7, 3, 5, -1, -1, hair); return; }
      if (o.hair === "up") {
        for (const x of [-1, 7]) v.fill(x, x, 4, 5, -1, 4, hair);
        v.fill(-1, 7, 1, 5, -1, -1, hair);
        v.fill(2, 4, 8, 9, 0, 2, hair);
      } else {
        for (const x of [-1, 7]) v.fill(x, x, 1, 5, -1, 3, hair);
        v.fill(-1, 7, 0, 5, -1, -1, hair);
      }
      if (o.band) { v.fill(-1, 7, 8, 8, 3, 3, k.color(o.band)); for (const x of [-1, 7]) v.fill(x, x, 6, 7, 3, 3, k.color(o.band)); }
    },
    extras(k) {
      if (o.skirt) { const h = k.h; S.addChild(k.root, k.parts.skirt = S.createNode({ geometry: skirtOf(o.skirt), scale: { x: h, y: h, z: h } })); }
    }
  });

  // ---- the lattice ----
  // Half-metre cells over the cave, open where a regular half a metre round may stand on the balcony (`stand`); 8-way
  // A* with no corner cutting, pulled taut into at most WAYPOINTS waypoints along lines whose every sample lies among
  // open cells (`lineOpen`), and the last leg to a spot off the lattice walked by `clear` itself.
  const CELL = 0.5, NEAR = 3, WAYPOINTS = 24, OPEN_R = 0.5, LEG_R = 0.35, STEP_R = 0.3, SAMPLE = 0.25;
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
  const router = (stand, clear, X0, Z0, GW, GH) => {
    const GN = GW * GH, cellX = c => X0 + (c % GW + 0.5) * CELL, cellZ = c => Z0 + (Math.floor(c / GW) + 0.5) * CELL;
    const open = new Uint8Array(GN), cost = new Float32Array(GN), from = new Int32Array(GN), seen = new Uint32Array(GN), done = new Uint32Array(GN);
    const trail = new Int32Array(GN), heap = new Int32Array(GN * 3), f = new Float32Array(GN * 3);
    let search = 0, heapN = 0;
    for (let c = 0; c < GN; c++) open[c] = stand(cellX(c), cellZ(c), OPEN_R) ? 1 : 0;
    // A line among open cells: each sample's surrounding cell centres are open (only those it does not sit square on).
    const openAt = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && open[j * GW + i] === 1;
    const lineOpen = (ax, az, bx, bz) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SAMPLE));
      for (let k = 1; k <= n; k++) {
        const fi = (ax + (bx - ax) * k / n - X0) / CELL - 0.5, fj = (az + (bz - az) * k / n - Z0) / CELL - 0.5;
        const i = Math.floor(fi), j = Math.floor(fj), wi = fi - i > 1e-6, wj = fj - j > 1e-6;
        if (!openAt(i, j) || wi && !openAt(i + 1, j) || wj && !openAt(i, j + 1) || wi && wj && !openAt(i + 1, j + 1)) return false;
      }
      return true;
    };
    const nearOpen = (x, z) => {
      const i0 = Math.floor((x - X0) / CELL), j0 = Math.floor((z - Z0) / CELL);
      let best = -1, bestD = (NEAR * CELL) ** 2;
      for (let j = j0 - NEAR; j <= j0 + NEAR; j++) for (let i = i0 - NEAR; i <= i0 + NEAR; i++) {
        if (i < 0 || j < 0 || i >= GW || j >= GH || !open[j * GW + i]) continue;
        const c = j * GW + i, d = (cellX(c) - x) ** 2 + (cellZ(c) - z) ** 2;
        if (d <= bestD) { bestD = d; best = c; }
      }
      return best;
    };
    const heapPush = (c, v) => {
      let k = heapN++;
      while (k > 0) { const up = (k - 1) >> 1; if (f[up] <= v) break; heap[k] = heap[up]; f[k] = f[up]; k = up; }
      heap[k] = c; f[k] = v;
    };
    const heapPop = () => {
      const top = heap[0], last = heap[--heapN], lf = f[heapN];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heapN) break;
        if (c + 1 < heapN && f[c + 1] < f[c]) c++;
        if (f[c] >= lf) break;
        heap[k] = heap[c]; f[k] = f[c]; k = c;
      }
      heap[k] = last; f[k] = lf;
      return top;
    };
    const findPath = (s, t) => {
      const id = ++search, ti = t % GW, tj = Math.floor(t / GW), cap = heap.length - 8;
      heapN = 0; seen[s] = id; cost[s] = 0; from[s] = -1;
      heapPush(s, 0);
      while (heapN > 0) {
        const c = heapPop();
        if (done[c] === id) continue;
        done[c] = id;
        if (c === t) return true;
        const ci = c % GW, cj = Math.floor(c / GW);
        for (let k = 0; k < 8; k++) {
          const ni = ci + DI[k], nj = cj + DJ[k];
          if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
          const nc = nj * GW + ni, g = cost[c] + DC[k];
          if (done[nc] === id || (seen[nc] === id && cost[nc] <= g) || !open[nc]) continue;
          if (k >= 4 && (!open[cj * GW + ni] || !open[nj * GW + ci])) continue;
          seen[nc] = id; cost[nc] = g; from[nc] = c;
          const di = Math.abs(ni - ti), dj = Math.abs(nj - tj);
          if (heapN < cap) heapPush(nc, g + Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj));
        }
      }
      return false;
    };
    const find = (ax, az, bx, bz, out) => {
      const s = nearOpen(ax, az), t = nearOpen(bx, bz);
      if (s < 0 || t < 0 || !findPath(s, t)) return 0;
      let n = 0;
      for (let c = t; c !== -1; c = from[c]) trail[n++] = c;
      let w = 0, at = n - 1, px = ax, pz = az;
      while (at >= 0 && w < WAYPOINTS) {
        let far = -1;
        for (let m = at; m >= 0; m--) {
          if (lineOpen(px, pz, cellX(trail[m]), cellZ(trail[m]))) far = m;
          else if (far >= 0) break;
        }
        if (far < 0) far = at;
        px = cellX(trail[far]); pz = cellZ(trail[far]);
        out[w * 2] = px; out[w * 2 + 1] = pz; w++;
        at = far - 1;
      }
      if (at < 0 && w < WAYPOINTS && (px !== bx || pz !== bz) && clear(px, pz, bx, bz, LEG_R)) { out[w * 2] = bx; out[w * 2 + 1] = bz; w++; }
      return w;
    };
    const ends = (x, z) => { const c = nearOpen(x, z); return c >= 0 && clear(cellX(c), cellZ(c), x, z, LEG_R); };
    return { find, ends };
  };

  // ---- a human's pace ----
  // Seconds a regular takes over the move at `ply` of its game: quick through the opening, longer in the middlegame
  // with now and then a long think, quicker again in the ending; `pace` its own share of all of it. On the clock, with
  // `left` ms and `inc` ms a move, it spends no more than its share of what is left (as if the game had TO_GO moves
  // more, never fewer than TO_GO_MIN), give or take a little, and never under QUICKEST s.
  const TO_GO = 40, TO_GO_MIN = 12, QUICKEST = 0.6;
  const thinkTime = (pace, ply, rand, left = Infinity, inc = 0) => {
    const n = ply >> 1;
    let t = n < 4 ? 1.2 + rand() * 2.6 : n < 14 ? 3 + rand() * rand() * 16 : n < 30 ? 2.5 + rand() * rand() * 12 : 1.8 + rand() * 6;
    if (n >= 6 && rand() < 0.1) t += 10 + rand() * 18;
    t *= pace;
    if (!Number.isFinite(left)) return t;
    const budget = (left / Math.max(TO_GO_MIN, TO_GO - n) + inc * 0.8) / 1000;
    return Math.max(QUICKEST, Math.min(t, budget * (0.7 + rand() * 0.6)));
  };
  // Material in pawns, white's less black's, from a board of signed piece types (1 pawn ... 6 king).
  const WORTH = [0, 1, 3, 3, 5, 9, 0];
  const material = board => { let m = 0; for (let i = 0; i < 64; i++) { const p = board[i]; m += p > 0 ? WORTH[p] : -WORTH[-p]; } return m; };

  // ---- the club ----
  const SPEED = 1.25, TURN = 4, STRIDE = 6.5, LOOK = 1.1, WAIT = 1.5, REACH = 0.6, SIT_BLEND = 0.5;
  const SAY = 2.6, TALK = 3, BUBBLES = 2, HELLO_R = 3.2, HELLO_EVERY = 40, SEARCH_MS = 2, MAX_PLIES = 200, REMATCH = 14;
  // The visitor's waits: a challenger sent after CHALLENGE (to CHALLENGE + CHALLENGE_MORE) s, a call tried again every
  // RETRY s while nobody is free, a regular's wait for the visitor RESERVE s, and a way to a table given up after TRIES.
  const CHALLENGE = 20, CHALLENGE_MORE = 20, RETRY = 5, RESERVE = 75, TRIES = 6, HOST_EVERY = 1;
  const TAU = Math.PI * 2, turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  // A seated regular's tells, as the Ember Den's players have theirs (poker-tells.js): a cheer at a win and a slump at a
  // loss, and while it waits on the other side's move, now and then a drum of the fingers or a glance aside, every
  // FIDGET_MIN to FIDGET_MAX s. Each runs its seconds here, easing in and out (TELL_IN, TELL_OUT of it); one thinking
  // over its own move past THINK_AT s leans its head on its hand.
  const TELLS = { cheer: 1.6, slump: 2.4, drum: 1.2, look: 1.4 }, TELL_IN = 0.2, TELL_OUT = 0.25, FIDGET_MIN = 4, FIDGET_MAX = 11, THINK_AT = 3;
  // `others()` the bodies regulars give way to ({ x, z, radius }); `visitor()` where the
  // visitor's Ooga stands, or null; `gallery` the tables, painted through its `paint`. `hold` keeps a table for a game
  // of the visitor's brought back from an earlier visit ({ table, bot, chair }: the regular it was played against, by
  // id, sat across from the visitor's `chair` again), out of the opening deal.
  const create = ({ root, fx, others, visitor, gallery, hold = null, hooks = {} }) => {
    const CM = BL.chessModels, G = BL.chessGallery, SIM = BL.chessSim, Cr = BL.crew, GAIT = Cr.GAIT, Mth = BL.math;
    // The balcony's floor alone, short of the mirror: never the stair or the pit.
    const stand = (x, z, r) => CM.groundAt(x, z) === 0 && z < CM.PORTAL_Z - 1.5 && CM.standable(x, z, 0, r);
    const clear = (ax, az, bx, bz, r) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SAMPLE));
      for (let k = 1; k <= n; k++) if (!stand(ax + (bx - ax) * k / n, az + (bz - az) * k / n, r)) return false;
      return true;
    };
    const X0 = -CM.HALF_X, Z0 = CM.FRONT_Z, paths = router(stand, clear, X0, Z0, Math.ceil(2 * CM.HALF_X / CELL), Math.ceil((CM.REAR_WALL_Z - CM.FRONT_Z) / CELL));
    const rand = Mth.mulberry32(Mth.fnv1a("oogas-gambit") ^ (Date.now() & 0xffff));
    const at = { x: 0, z: 0 };
    // The tables: each chair's sitting place and the spot beside it a route ends at, and the spots to watch it from.
    const tables = G.TABLES.map((t, index) => {
      const seats = [0, 1].map((k) => {
        const lz = k ? -G.CHAIR : G.CHAIR;
        G.toWorld(t, 0, lz, at);
        const seat = { table: index, k, x: at.x, z: at.z, yaw: G.seatYaw(t, k), ax: at.x, az: at.z };
        for (const lx of [1.25, -1.25]) { G.toWorld(t, lx, lz, at); if (stand(at.x, at.z, LEG_R) && paths.ends(at.x, at.z)) { seat.ax = at.x; seat.az = at.z; break; } }
        return seat;
      });
      const watch = [];
      for (const lx of [2.25, -2.25]) for (const lz of [0.8, -0.8]) {
        G.toWorld(t, lx, lz, at);
        if (stand(at.x, at.z, LEG_R) && paths.ends(at.x, at.z)) watch.push({ x: at.x, z: at.z, yaw: Math.atan2(t.x - at.x, t.z - at.z), table: index, taken: null });
      }
      // The visitor's own hold on it: whether it holds it at all, what it waits for there (`pending`: "call", "wait" or
      // "invite", "" none), its chair while it waits (`vk`), whether it waits for the winner of a game here
      // (`queued`, and `stay` the winner once it is decided), and the timers of a challenge and a regular's wait.
      return { index, seats, watch, sat: [null, null], visitor: false, game: null, over: 0, rematch: 0,
        pending: "", vk: 0, queued: false, stay: null, waitT: 0, reserveT: 0 };
    });
    // Where the board in the pit is watched from: along the balcony's rails, looking in.
    const rails = [];
    const rail = (x, z) => { if (stand(x, z, LEG_R) && paths.ends(x, z)) rails.push({ x, z, yaw: Math.atan2(-x, -z), table: -1, taken: null }); };
    for (const x of [-11, -7, 7, 11]) rail(x, CM.PIT.near + 0.95);
    for (const z of [-13, 0, 13]) { rail(-(CM.PIT.x + 0.95), z); rail(CM.PIT.x + 0.95, z); }
    for (const x of [-11, 0, 11]) rail(x, CM.PIT.far - 0.95);
    for (const r of rails) r.yaw = Math.abs(r.x) > CM.PIT.x ? (r.x > 0 ? -Math.PI / 2 : Math.PI / 2) : r.z > 0 ? Math.PI : 0;

    const members = REGULARS.map(([id, display, pace, rating], index) => {
      const { depth, slack } = strength(rating);
      const hashed = BL.contributors.traitsFor(id + TAG), o = STYLE[id];
      const traits = { ...hashed, display, fur: o.main, dress: dressOf(o), outfit: o, ...lookOf(id) };
      const model = BL.models.caveman(traits), p = model.parts;
      for (const name of ["gun", "club", "snack", "jetpack", "jetFlame"]) if (p[name]) p[name].visible = false;
      S.addChild(root, model.root);
      return {
        id, display, pace, rating, depth, slack, index, traits, root: model.root, parts: p, baseY: model.root.position.y, armRZ: p.armR.rotation.z, armLZ: p.armL.rotation.z,
        // Its arm's measures, for the crew's arm solver (`crew.reachArm`), which the main board's celebration poses it by.
        elbow: model.elbow, armScale: model.armScale,
        rand: Mth.mulberry32(Mth.fnv1a(id) ^ index), x: 0, z: 0, yaw: 0, want: 0, bodyRadius: 0.4,
        state: "idle", clock: 0, phase: 0, route: new Float32Array(WAYPOINTS * 2), n: 0, i: 0, tx: 0, tz: 0, pending: false, stuck: 0,
        gait: 0, gaitPhase: 0, gaitMix: 0, closeSide: 0, closeBack: false,
        // What it is about: `plan` (wander, seek, play), the seat it holds or heads for, the spot it watches from, how
        // long it wanders yet, and its looks: a reach for a piece, the head bowed over a board.
        // `duty` while it goes to (or waits at) a table for the visitor, `callTo` the seat it goes to once up from its
        // own, `tries` the ways there it has started.
        plan: "wander", seat: null, spot: null, wander: 0, bow: 0, talk: 0, hello: 0, tell: "", tellT: 0, fidget: FIDGET_MIN, side: 1,
        duty: false, callTo: null, tries: 0,
        slide: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, fromYaw: 0, toYaw: 0, t: 0, time: 0, next: "", sit: 0 }
      };
    });
    let bubbles = 0, cursor = 0, searching = null, games = 0, moves = 0;

    // ---- poses ----
    const place = (m, x, z, yaw) => { m.x = x; m.z = z; m.yaw = m.want = yaw; m.root.position.x = x; m.root.position.z = z; m.root.position.y = m.baseY; m.root.rotation.y = yaw; };
    const look = m => { const h = m.parts.head.rotation; h.x = m.bow; h.y = h.z = 0; };
    const standPose = m => { Cr.bendKnees(m.parts, false); Cr.poseGait(m, GAIT.stand); if (m.parts.skirt) m.parts.skirt.rotation.x = 0; m.root.position.y = m.baseY; look(m); };
    // Seated by k (0 standing, 1 sitting), as the Ember Den seats its players: the thighs forward over the chair with
    // the shins folded down from the knee, the hips on the seat, the arms brought forward to the table.
    const sitPose = (m, k) => {
      const p = m.parts;
      Cr.poseGait(m, GAIT.stand);
      Cr.bendKnees(p, k > 0.5);
      p.legR.rotation.x = p.legL.rotation.x = (p.shinR ? -Math.PI / 2 : Cr.SIT_LEGS) * k;
      p.armL.rotation.x = p.armR.rotation.x = -0.2 - 0.7 * k;
      // A skirt swings forward with the thighs, so it lies over the seat rather than through it.
      if (p.skirt) p.skirt.rotation.x = SKIRT_SIT * k;
      m.root.position.y = m.baseY + (G.sitY(m.traits.height) - m.baseY) * k;
      look(m);
    };
    // Seated: the hip where its chair now stands (the chair slides in under it), the sitting pose, its tells, and its
    // hands on the piece and the clock while its move is acted out on the table (`G.hands`).
    const ease = u => u * u * (3 - 2 * u), mo = { side: "", glide: -1, press: -1 };
    const seatedPose = (m, dt) => {
      tellPose(m, dt);
      G.hands(m.parts, m.seat.k ^ gallery.flipped(m.seat.table), gallery.motion(m.seat.table, mo), m.armRZ, m.armLZ);
    };
    const tellPose = (m, dt) => {
      const s = m.seat, t = tables[s.table], g = t.game, p = m.parts, h = p.head.rotation;
      gallery.hip(s.table, s.k, at); m.x = at.x; m.z = at.z; m.root.position.x = m.x; m.root.position.z = m.z;
      sitPose(m, 1);
      if (m.tell) {
        const len = TELLS[m.tell], u = (m.tellT += dt) / len;
        if (u >= 1) { m.tell = ""; m.fidget = FIDGET_MIN + (FIDGET_MAX - FIDGET_MIN) * m.rand(); return; }
        const e = u < TELL_IN ? ease(u / TELL_IN) : u > 1 - TELL_OUT ? ease((1 - u) / TELL_OUT) : 1;
        if (m.tell === "cheer") { p.armL.rotation.x += (-2.8 - p.armL.rotation.x) * e; p.armR.rotation.x += (-2.8 - p.armR.rotation.x) * e; h.x -= 0.3 * e; }
        else if (m.tell === "slump") { p.armL.rotation.x += (-0.3 - p.armL.rotation.x) * e; p.armR.rotation.x += (-0.3 - p.armR.rotation.x) * e; h.x += 0.5 * e; }
        else if (m.tell === "drum") p.armR.rotation.x += 0.12 * Math.sin(m.tellT * 26) * e;
        else h.y = m.side * 0.7 * e;
        return;
      }
      const mover = g ? t.sat[g.sim.state().turn === "w" ? 0 : 1] : null;
      if (mover === m && g.thought > THINK_AT) { const e = ease(Math.min(1, (g.thought - THINK_AT) / 0.6)); p.armR.rotation.x += (-1.35 - p.armR.rotation.x) * e; h.x += 0.15 * e; h.z = 0.15 * e; return; }
      if (m.state === "over" || (m.fidget -= dt) > 0) return;
      m.tell = m.rand() < 0.5 ? "drum" : "look"; m.tellT = 0; m.side = m.rand() < 0.5 ? -1 : 1;
    };
    const tellOf = (m, kind) => { m.tell = kind; m.tellT = 0; };
    const faceTo = (m, dt) => { m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, m.want))); m.root.rotation.y = m.yaw; };
    const speak = (m, kind) => {
      if (bubbles >= BUBBLES || m.talk > 0) return;
      const list = LINES[kind];
      fx.say(m, list[Math.floor(m.rand() * list.length)], SAY);
      m.talk = TALK; bubbles++;
    };

    // ---- going places ----
    const send = (m, x, z) => { m.tx = x; m.tz = z; m.pending = true; m.n = 0; m.state = "walk"; };
    const idle = (m, seconds) => { m.state = "idle"; m.clock = seconds; m.pending = false; m.n = 0; m.stuck = 0; };
    const letGo = m => {
      if (m.spot) { m.spot.taken = null; m.spot = null; }
      if (m.seat) { const t = tables[m.seat.table]; if (t.sat[m.seat.k] === m) t.sat[m.seat.k] = null; m.seat = null; }
    };
    const freeSpot = (list, m) => {
      const n = list.length, start = Math.floor(m.rand() * n);
      for (let k = 0; k < n; k++) { const s = list[(start + k) % n]; if (!s.taken) return s; }
      return null;
    };
    const busy = t => !!t.game || t.visitor;
    // A regular always waits for a game at one of the two tables by the entrance, the first a visitor comes to (the
    // host): while neither has one sat or on its way, the free regular nearest one is sent (`keepHost`, every HOST_EVERY
    // s), and a host waiting alone there neither gives up nor is taken for a game by another regular.
    const ENTRANCE = tables.map(t => t.index >= 0 && G.TABLES[t.index].z > 20);
    let hosts = 0, hostT = 0;
    const hosting = m => {
      if (!m.seat || !ENTRANCE[m.seat.table] || m.duty || m.callTo) return false;
      const t = tables[m.seat.table];
      return !t.visitor && !t.game && (m.state === "wait" || m.state === "walk" || m.state === "slide" && m.slide.next === "sit");
    };
    const keepHost = () => {
      hosts = 0;
      for (const m of members) if (hosting(m)) hosts++;
      if (hosts) return;
      let best = null, seat = null, bestD = Infinity;
      for (const t of tables) {
        if (!ENTRANCE[t.index] || busy(t) || t.over > 0 || t.sat[0] || t.sat[1]) continue;
        for (const m of members) {
          if (m.duty || m.callTo || m === pitPlayer || m.seat || !(m.state === "walk" || m.state === "idle" || m.state === "watch")) continue;
          const d = (m.x - t.seats[0].x) ** 2 + (m.z - t.seats[0].z) ** 2;
          if (d < bestD) { bestD = d; best = m; seat = t.seats[Math.floor(m.rand() * 2)]; }
        }
      }
      if (!best) return;
      letGo(best);
      best.seat = seat; tables[seat.table].sat[seat.k] = best; best.plan = "play"; best.wander = 0; best.stuck = 0;
      send(best, seat.ax, seat.az);
      hosts = 1;
    };
    // Where to watch from: a free spot at a game under way, now and then the pit from a rail.
    const watchSpot = m => {
      const pick = Math.floor(m.rand() * tables.length);
      if (m.rand() < 0.7) for (let k = 0; k < tables.length; k++) {
        const t = tables[(pick + k) % tables.length];
        if (!busy(t)) continue;
        const s = freeSpot(t.watch, m);
        if (s) return s;
      }
      return freeSpot(rails, m);
    };
    // A table for a regular ready to play: one where another waits (always while two or more wait, so one is left for
    // the visitor; else one time in three), or else an empty one, the nearest of three it looks at.
    const seatFor = m => {
      // The visitor waiting for a challenger first of all.
      for (const t of tables) if (t.visitor && t.pending === "wait" && !t.sat[1 - t.vk]) { m.duty = true; m.tries = 0; return t.seats[1 - t.vk]; }
      let waiting = 0, join = null;
      for (const t of tables) {
        if (busy(t) || t.over > 0 || ENTRANCE[t.index] && hosts <= 1) continue;
        const a = t.sat[0], b = t.sat[1];
        if (a && !b && a.state === "wait" || b && !a && b.state === "wait") { waiting++; if (!join || m.rand() < 0.5) join = t; }
      }
      if (join && (waiting >= 2 || m.rand() < 0.35)) return join.seats[join.sat[0] ? 1 : 0];
      let best = null, bestD = Infinity;
      for (let k = 0; k < 3; k++) {
        const t = tables[Math.floor(m.rand() * tables.length)];
        if (busy(t) || t.over > 0 || t.sat[0] || t.sat[1]) continue;
        const d = (t.seats[0].x - m.x) ** 2 + (t.seats[0].z - m.z) ** 2;
        if (d < bestD) { bestD = d; best = t; }
      }
      return best ? best.seats[Math.floor(m.rand() * 2)] : null;
    };
    // A regular bound for the visitor's table keeps on toward its seat however it is held up, and gives the table up
    // only after TRIES ways there.
    const next = m => {
      if (m.duty && m.seat) {
        m.stuck = 0;
        if (++m.tries <= TRIES) { send(m, m.seat.ax, m.seat.az); return; }
        abandon(m);
        return;
      }
      letGo(m);
      m.stuck = 0;
      if (m.plan === "wander" && m.wander <= 0) m.plan = "seek";
      if (m.plan === "seek") {
        const s = seatFor(m);
        if (s) { m.seat = s; tables[s.table].sat[s.k] = m; send(m, s.ax, s.az); return; }
        m.plan = "wander"; m.wander = 15 + 20 * m.rand();
      }
      const s = watchSpot(m);
      if (s) { s.taken = m; m.spot = s; send(m, s.x, s.z); } else idle(m, 2 + 3 * m.rand());
    };
    const plan = () => {
      for (let k = 0; k < members.length; k++) {
        const m = members[(cursor + k) % members.length];
        if (!m.pending) continue;
        cursor = (m.index + 1) % members.length;
        m.pending = false; m.i = 0;
        m.n = paths.find(m.x, m.z, m.tx, m.tz, m.route);
        if (!m.n) { if (!m.duty) letGo(m); idle(m, 0.5); }
        return;
      }
    };
    // Sent to seat `s` of a table the visitor holds.
    const assign = (m, s) => {
      letGo(m);
      m.seat = s; tables[s.table].sat[s.k] = m;
      m.plan = "play"; m.duty = true; m.tries = 0; m.wander = 0; m.callTo = null;
      send(m, s.ax, s.az);
    };
    // A regular free to come to the visitor's table, the nearest to (x, z): one about the balcony, or else one waiting
    // alone at a table of its own (which gets up first). Null when every one plays or is bound elsewhere.
    const freeRegular = (x, z) => {
      let best = null, bestD = Infinity, sitter = null, sitterD = Infinity;
      for (const m of members) {
        if (m.duty || m.callTo) continue;
        const d = (m.x - x) ** 2 + (m.z - z) ** 2;
        if (m.state === "walk" || m.state === "idle" || m.state === "watch") { if (d < bestD) { bestD = d; best = m; } }
        else if (m.state === "wait" && m.seat && !tables[m.seat.table].visitor && d < sitterD) { sitterD = d; sitter = m; }
      }
      return best || sitter;
    };
    // A main-board opponent leaves its balcony activity and occupies the other stand.
    let pitPlayer = null;
    const pitAvailable = m => !m.duty && !m.callTo && (m === pitPlayer || m.state === "idle" || m.state === "watch" || m.state === "walk" ||
      m.state === "wait" && !tables[m.seat.table].visitor);
    const clearPit = () => {
      if (!pitPlayer) return;
      const m = pitPlayer, spot = freeSpot(rails, m) || rails[0];
      pitPlayer = null;
      place(m, spot.x, spot.z, spot.yaw); idle(m, 1); standPose(m);
    };
    const occupyPit = (m, station) => {
      if (m !== pitPlayer) clearPit();
      if (m.state === "wait") gallery.seat(m.seat.table, m.seat.k, false);
      letGo(m); m.pending = false; m.bow = 0; m.state = "pit"; pitPlayer = m;
      place(m, station.x, station.z, station.yaw); standPose(m);
      m.root.position.y += CM.groundAt(station.x, station.z);
    };
    // The nearest free regular sent to table i's chair k for the visitor; null when none is free.
    const summon = (i, k) => {
      const s = tables[i].seats[k], m = freeRegular(s.x, s.z);
      if (!m) return null;
      if (m.state === "wait") { m.callTo = s; tables[i].sat[k] = m; m.plan = "play"; standUp(m); }
      else assign(m, s);
      speak(m, "come");
      return m;
    };
    // A regular stops going to (or waiting at) the visitor's table: what the visitor waited for goes on without it.
    const abandon = m => {
      const to = m.callTo || m.seat, t = to ? tables[to.table] : null;
      if (m.callTo && t.sat[to.k] === m) t.sat[to.k] = null;
      m.duty = false; m.callTo = null; m.plan = "wander"; m.wander = 15 + 25 * m.rand();
      // One still playing a game of its own (challenged by the visitor, to come once it ends) plays on; one sitting or
      // getting up finishes the slide it is in; one waiting gets up; one on its way stops.
      if (m.state === "play" || m.state === "over") { /* it plays on */ }
      else if (m.state === "wait" || m.state === "versus") standUp(m);
      else if (m.state !== "slide") { letGo(m); idle(m, 0.5 + m.rand()); }
      if (!t || !t.visitor) return;
      if (t.pending === "call" || t.pending === "wait") { t.pending = "wait"; t.waitT = RETRY; }
      else if (t.pending === "invite") { t.visitor = false; t.pending = ""; if (hooks.gaveUp) hooks.gaveUp(t.index, m); }
    };
    const slideTo = (m, x, z, yaw, next, sit) => {
      const s = m.slide;
      s.fromX = m.x; s.fromZ = m.z; s.toX = x; s.toZ = z; s.fromYaw = m.yaw; s.toYaw = yaw; s.t = 0; s.time = SIT_BLEND; s.next = next; s.sit = sit;
      m.state = "slide"; m.n = 0;
    };
    const standUp = m => { const s = m.seat; m.tell = ""; gallery.seat(s.table, s.k, false); slideTo(m, s.ax, s.az, s.yaw, "up", -1); };
    const arrive = m => {
      const last = (m.n - 1) * 2, reached = Math.hypot(m.route[last] - m.tx, m.route[last + 1] - m.tz) < REACH;
      if (!reached) { next(m); return; }
      if (m.seat) { const s = m.seat; gallery.seat(s.table, s.k, true); gallery.hip(s.table, s.k, at); slideTo(m, at.x, at.z, s.yaw, "sit", 1); return; }
      if (m.spot) { m.state = "watch"; m.want = m.spot.yaw; m.clock = 10 + 22 * m.rand(); return; }
      idle(m, 1 + 2 * m.rand());
    };
    const inPath = (m, ux, uz, x, z, r) => {
      const rx = x - m.x, rz = z - m.z, t = rx * ux + rz * uz;
      return t > 0 && t <= LOOK + r && Math.abs(rx * uz - rz * ux) < r + m.bodyRadius;
    };
    const blocked = (m, ux, uz) => {
      const bodies = others();
      for (let k = 0; k < bodies.length; k++) if (inPath(m, ux, uz, bodies[k].x, bodies[k].z, bodies[k].radius)) return true;
      for (let k = 0; k < m.index; k++) { const o = members[k]; if ((o.state === "walk" || o.state === "idle" || o.state === "watch") && inPath(m, ux, uz, o.x, o.z, o.bodyRadius)) return true; }
      return false;
    };
    // Held up: a fresh route after WAIT, somewhere else after twice that.
    const holdUp = (m, dt) => {
      m.stuck += dt;
      if (m.stuck >= 2 * WAIT) next(m);
      else if (m.stuck - dt < WAIT && m.stuck >= WAIT) send(m, m.tx, m.tz);
      if (m.state === "walk") standPose(m);
    };
    const walk = (m, dt) => {
      if (m.pending || !m.n) { standPose(m); return; }
      const tx = m.route[m.i * 2], tz = m.route[m.i * 2 + 1], d = Math.hypot(tx - m.x, tz - m.z);
      const ux = d > 1e-6 ? (tx - m.x) / d : Math.sin(m.yaw), uz = d > 1e-6 ? (tz - m.z) / d : Math.cos(m.yaw);
      if (blocked(m, ux, uz)) { holdUp(m, dt); return; }
      let step = SPEED * dt, nx = m.x, nz = m.z, i = m.i;
      while (step > 0 && i < m.n) {
        const ax = m.route[i * 2] - nx, az = m.route[i * 2 + 1] - nz, left = Math.hypot(ax, az);
        if (left <= step) { nx += ax; nz += az; step -= left; i++; } else { nx += ax / left * step; nz += az / left * step; step = 0; }
      }
      if (!stand(nx, nz, STEP_R)) { holdUp(m, dt); return; }
      m.stuck = 0; m.x = nx; m.z = nz; m.i = i;
      m.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turnTo(m.yaw, Math.atan2(ux, uz))));
      m.phase = (m.phase + dt * SPEED * STRIDE) % (2 * TAU);
      Cr.poseGait(m, GAIT.walk, m.phase); look(m);
      m.root.position.x = m.x; m.root.position.z = m.z; m.root.position.y = m.baseY; m.root.rotation.y = m.yaw;
      if (m.i >= m.n) arrive(m);
    };
    const slideStep = (m, dt) => {
      const s = m.slide;
      // Sitting down, it slides onto the chair as the chair now stands, which may already be sliding in.
      if (s.next === "sit") { gallery.hip(m.seat.table, m.seat.k, at); s.toX = at.x; s.toZ = at.z; }
      s.t = Math.min(s.time, s.t + dt);
      const k = s.t / s.time, e = k * k * (3 - 2 * k);
      m.x = s.fromX + (s.toX - s.fromX) * e; m.z = s.fromZ + (s.toZ - s.fromZ) * e; m.yaw = m.want = s.fromYaw + turnTo(s.fromYaw, s.toYaw) * e;
      m.root.position.x = m.x; m.root.position.z = m.z; m.root.rotation.y = m.yaw;
      sitPose(m, s.sit > 0 ? e : 1 - e);
      if (k < 1) return;
      if (s.next === "sit") seated(m);
      else if (m.callTo) { const to = m.callTo; m.bow = 0; tables[to.table].sat[to.k] = null; assign(m, to); }
      else { letGo(m); m.bow = 0; idle(m, 0.5 + m.rand()); }
    };

    // ---- the games ----
    // A regular sits: across from another who waits they play, else it waits for whoever comes.
    const seated = m => {
      // Challenged by the visitor as it sat down at a table of its own: up again and over to them.
      if (m.callTo) { m.state = "wait"; standUp(m); return; }
      const t = tables[m.seat.table], o = t.sat[1 - m.seat.k];
      m.state = "wait"; m.plan = "play"; m.clock = 70 + 80 * m.rand(); m.bow = 0.15;
      if (t.visitor) {
        // Across from the visitor waiting there: their game. At a table kept for the visitor still on the way: a wait.
        if (t.pending === "call" || t.pending === "wait") { m.state = "versus"; m.duty = false; m.bow = 0.35; t.pending = ""; if (hooks.joined) hooks.joined(t.index, m); }
        else if (t.pending === "invite") t.reserveT = RESERVE;
        return;
      }
      if (o && o.state === "wait") begin(t);
    };
    const begin = t => {
      const w = t.sat[0], b = t.sat[1], sim = SIM.create(0, undefined, HOUSE);
      gallery.orient(t.index, false);
      t.game = { sim, time: 0, ply: 0, think: thinkTime(w.pace, 0, w.rand, HOUSE.limit, HOUSE.inc), thought: 0, choice: null, cpu: null, steps: 0, seed: (w.rand() * 0x7fffffff) >>> 0 };
      w.state = b.state = "play"; w.bow = b.bow = 0.35;
      speak(m2(w, b), "start");
      gallery.paint(t.index, null, HOUSE.limit);
      games++;
    };
    const m2 = (a, b) => (a.rand() < 0.5 ? a : b);
    const end = (t, winner) => {
      const g = t.game, w = t.sat[0], b = t.sat[1];
      if (searching === g) { g.cpu.cancel(); searching = null; }
      t.game = null; t.over = 4 + 3 * rand();
      { const c = g.sim.state().clocks; gallery.clock(t.index, c.w, c.b, ""); }
      // Winner stays on for the visitor waiting here; after a draw, either of them.
      if (t.queued) t.stay = winner ? (winner === "w" ? w : b) : m2(w, b);
      // `winner` undefined: an aborted game, nothing said.
      if (winner === null) speak(m2(w, b), "draw");
      for (const m of [w, b]) { m.state = "over"; m.bow = 0.1; m.tell = ""; }
      if (winner) { const won = winner === "w" ? w : b; speak(won, "win"); tellOf(won, "cheer"); tellOf(won === w ? b : w, "slump"); }
    };
    // The game under way at table t: the side to move thinks as long as it would, its search running in the
    // meantime (one search across the club at a time), and plays its move once both are done.
    // Its clock stops while a move is acted out and pressed, so the press starts the other side's.
    const playOn = (t, dt) => {
      const g = t.game, sim = g.sim, s0 = sim.state();
      // Before each side's first move neither clock runs, so neither is lit.
      gallery.clock(t.index, s0.clocks.w, s0.clocks.b, s0.first >= 0 ? "" : s0.turn);
      if (gallery.animating(t.index)) return;
      const turn = s0.turn, mover = t.sat[turn === "w" ? 0 : 1];
      g.time += dt * 1000;
      sim.advance(g.time);
      const r = sim.state().result;
      if (r) { end(t, r.kind === "abort" ? undefined : r.winner); return; }
      g.think -= dt; g.thought += dt;
      if (!g.choice && !g.cpu && !searching) {
        g.cpu = BL.chessCpu.create({ game: sim, seed: (g.seed + g.ply * 7919) >>> 0, maxDepth: mover.depth, slack: mover.slack });
        searching = g;
      }
      if (!g.choice || g.think > 0) return;
      const c = g.choice;
      g.choice = null;
      const record = sim.move(g.time, c.from, c.to, c.promo);
      if (!record) throw new Error("chess club: a regular's move was refused");
      g.ply++; moves++; g.thought = 0;
      gallery.move(t.index, record, sim.state().board);
      const s = sim.state(), rr = s.result;
      if (rr) { end(t, rr.winner); return; }
      if (g.ply >= MAX_PLIES) { end(t, null); return; }
      const nextMover = t.sat[s.turn === "w" ? 0 : 1];
      // A side well down late in a game sometimes resigns.
      const down = (s.turn === "w" ? 1 : -1) * material(s.board);
      if (g.ply > 30 && down <= -9 && nextMover.rand() < 0.25) { sim.resign(s.turn, g.time); end(t, s.turn === "w" ? "b" : "w"); return; }
      g.think = thinkTime(nextMover.pace, g.ply, nextMover.rand, s.clocks[s.turn], HOUSE.inc);
    };
    // A search that gave up (or ran far too long) plays a legal move at random instead.
    const spare = new Int32Array(SIM.MAX_MOVES);
    const search = () => {
      if (!searching) return;
      const g = searching, c = g.cpu.step(SEARCH_MS);
      if (!c && !g.cpu.done && ++g.steps < 900) return;
      g.steps = 0; g.cpu.cancel(); g.cpu = null; searching = null;
      if (c) { g.choice = c; return; }
      const n = g.sim.allMoves(spare);
      if (!n) return;
      const pick = spare[Math.floor(rand() * n)];
      g.choice = { from: SIM.moveFrom(pick), to: SIM.moveTo(pick), promo: undefined };
    };

    // ---- the frame ----
    const update = dt => {
      for (let k = 0; k < members.length; k++) { const m = members[k]; if (m.talk > 0 && (m.talk -= dt) <= 0) { m.talk = 0; bubbles--; } }
      plan();
      for (const t of tables) {
        if (t.game) playOn(t, dt);
        else if (t.over > 0 && (t.over -= dt) <= 0) {
          gallery.paint(t.index, null);
          const stay = t.stay;
          t.stay = null;
          for (const m of t.sat) {
            if (!m || m.state !== "over") continue;
            // Challenged by the visitor meanwhile: up and over to them (`slideStep` sends it on).
            if (m.callTo) { standUp(m); continue; }
            if (m === stay) { m.state = "wait"; m.duty = true; m.bow = 0.15; continue; }
            m.plan = "wander"; m.wander = 45 + 90 * m.rand(); standUp(m);
          }
          // The winner keeps its chair for the visitor, who asked for it.
          if (stay && t.queued) {
            t.queued = false; t.visitor = true; t.pending = "invite"; t.reserveT = RESERVE; t.vk = 1 - stay.seat.k;
            speak(stay, "stay");
            if (hooks.winner) hooks.winner(t.index, stay);
          }
        }
        if (t.visitor && t.pending === "wait" && !t.sat[1 - t.vk] && (t.waitT -= dt) <= 0) { if (!summon(t.index, 1 - t.vk)) t.waitT = RETRY; }
        if (t.visitor && t.pending === "invite") {
          const m = t.sat[0] && t.sat[0].duty ? t.sat[0] : t.sat[1] && t.sat[1].duty ? t.sat[1] : null;
          if (m && m.state === "wait" && (t.reserveT -= dt) <= 0) { speak(m, "tired"); abandon(m); }
        }
        if (t.rematch > 0 && (t.rematch -= dt) <= 0 && !t.visitor) for (const m of t.sat) if (m && m.state === "versus") { m.plan = "wander"; m.wander = 40 + 80 * m.rand(); standUp(m); }
      }
      search();
      if ((hostT -= dt) <= 0) { hostT = HOST_EVERY; keepHost(); }
      const v = visitor();
      for (let k = 0; k < members.length; k++) {
        const m = members[k];
        if (m.hello > 0) m.hello -= dt;
        const st = m.state;
        if (st === "pit") continue;
        if (st === "walk") walk(m, dt);
        else if (st === "slide") slideStep(m, dt);
        else if (st === "idle") { m.clock -= dt; m.wander -= dt; standPose(m); faceTo(m, dt); if (m.clock <= 0) next(m); }
        else if (st === "watch") {
          m.bow = m.spot && m.spot.table < 0 ? 0.45 : 0.25;
          m.clock -= dt; m.wander -= dt; faceTo(m, dt); standPose(m);
          if (m.clock <= 0) { m.bow = 0; next(m); }
        } else if (st === "wait") {
          seatedPose(m, dt);
          if (v && m.hello <= 0 && (v.x - m.x) ** 2 + (v.z - m.z) ** 2 < HELLO_R * HELLO_R) { m.hello = HELLO_EVERY; speak(m, "hello"); }
          // Nobody came: it gets up and wanders a little before trying again.
          if ((m.clock -= dt) <= 0 && !tables[m.seat.table].visitor && !(hosts <= 1 && hosting(m))) { m.plan = "wander"; m.wander = 15 + 25 * m.rand(); standUp(m); }
        } else seatedPose(m, dt);
      }
    };

    // ---- the visitor at the tables ----
    // The visitor sits down at table i: the regular waiting there plays them (returned, with the side the visitor
    // takes), and no regular comes to the table while the visitor holds it. One on its way to it goes elsewhere.
    // A regular bound for this table for the visitor and not yet in its chair keeps coming: the visitor, sat down,
    // waits for it (`pending` "call"), and its arrival is `joined`.
    const claim = i => {
      const t = tables[i];
      // Never a table where two regulars play; one whose game has just ended is cleared for the visitor's.
      if (t.game) return null;
      if (t.over > 0) gallery.paint(i, null);
      t.visitor = true; t.rematch = 0; t.over = 0; t.queued = false; t.stay = null;
      let opp = null, coming = false;
      for (const m of t.sat) {
        if (!m) continue;
        if (m.state === "wait" || m.state === "versus") { opp = m; m.state = "versus"; m.bow = 0.35; m.duty = false; }
        else if (m.duty || m.callTo) coming = true;
        else if (m.state === "over") { m.plan = "wander"; m.wander = 45 + 90 * m.rand(); standUp(m); }
        // One getting up finishes getting up; one sitting down gets up again, so neither walks off from in the chair.
        else if (m.state === "slide") { if (m.slide.next === "sit") { m.plan = "wander"; m.wander = 10 + 20 * m.rand(); standUp(m); } }
        else if (m.state === "walk") { letGo(m); m.plan = "seek"; next(m); }
      }
      t.pending = !opp && coming ? "call" : "";
      if (opp && !t.game) speak(opp, "start");
      return opp ? { bot: opp, side: opp.seat.k ? "w" : "b" } : null;
    };
    // The visitor butts in at table i, where two regulars play: their game is called off, the regular in chair k (the
    // side the visitor chose) gets up and wanders off, and the other stays to play the visitor ({ bot, side } as
    // `claim` gives it); null when no game runs there now.
    // With `both`, the regular in the other chair gets up too, and the table is the visitor's alone: true.
    const buttIn = (i, k, both = false) => {
      const t = tables[i], g = t.game, out = t.sat[k], stay = t.sat[1 - k];
      if (!g || !out || !stay) return null;
      if (searching === g) { g.cpu.cancel(); searching = null; }
      t.game = null; t.over = 0; t.rematch = 0; t.queued = false; t.stay = null;
      gallery.paint(i, null);
      for (const m of both ? [out, stay] : [out]) {
        m.tell = ""; m.plan = "wander"; m.wander = 45 + 90 * m.rand(); m.duty = false; m.callTo = null;
        standUp(m);
      }
      speak(out, "bumped");
      t.visitor = true; t.vk = k; t.pending = "";
      if (both) return true;
      stay.state = "versus"; stay.bow = 0.35; stay.duty = false; stay.tell = "";
      speak(stay, "restart");
      return { bot: stay, side: stay.seat.k ? "w" : "b" };
    };
    // The visitor takes table i's chair k now: a regular still getting up out of it is out of it at once.
    const vacate = (i, k) => {
      const m = tables[i].sat[k];
      if (m && m.state === "slide" && m.slide.next === "up") { m.slide.t = m.slide.time; slideStep(m, 0); }
    };
    // The visitor sat at table i in chair k, with nobody across: a regular called over (true if one comes), or the next
    // challenger waited for.
    const call = (i, k) => {
      const t = tables[i];
      t.visitor = true; t.vk = k; t.pending = "call";
      if (summon(i, 1 - k)) return true;
      t.pending = "wait"; t.waitT = RETRY;
      return false;
    };
    const challenge = (i, k) => {
      const t = tables[i];
      t.visitor = true; t.vk = k; t.pending = "wait"; t.waitT = CHALLENGE + CHALLENGE_MORE * rand();
    };
    // The visitor sat at table i in chair k, choosing whom to challenge: nobody comes meanwhile.
    const pick = (i, k) => { const t = tables[i]; t.visitor = true; t.vk = k; t.pending = "pick"; };
    // Whether the visitor may challenge regular `m`: not one already bound for the visitor's table or playing them.
    // One getting up from a table the visitor took (bumped by their butting in) is free.
    const leaving = m => m.state === "slide" && m.slide.next === "up" && !m.callTo;
    const mayChallenge = m => m.state !== "pit" && !m.duty && !m.callTo && m.state !== "versus" && !(m.seat && tables[m.seat.table].visitor && !leaving(m));
    // Regular `m` challenged by the visitor sat at table i in chair k: it comes over and plays them (`joined` once it
    // sits), getting up from a table where it waits, or once the game it plays is over. False if it cannot come.
    const challengeBot = (i, k, m) => {
      const t = tables[i], s = t.seats[1 - k];
      // A regular still getting up out of the chair (bumped by the visitor's butting in) is no obstacle.
      const was = t.sat[1 - k];
      if (!mayChallenge(m) || was && !leaving(was)) return false;
      t.visitor = true; t.vk = k; t.pending = "call";
      if (m.state === "play" || m.state === "over") { m.callTo = s; t.sat[1 - k] = m; speak(m, "later"); return true; }
      if (m.state === "wait") { m.callTo = s; t.sat[1 - k] = m; m.plan = "play"; standUp(m); }
      else if (m.state === "slide" && m.seat) { m.callTo = s; t.sat[1 - k] = m; }
      else assign(m, s);
      speak(m, "come");
      return true;
    };
    // What regular `m` is doing, in a few words for the visitor.
    const statusOf = m => {
      const W = G.WHERE;
      if (m.state === "pit") return "At the main board";
      if (m.callTo || m.duty) return "Coming to play you";
      if (m.state === "versus") return "Playing you";
      if ((m.state === "play" || m.state === "over") && m.seat) {
        const o = tables[m.seat.table].sat[1 - m.seat.k];
        return `${m.state === "over" ? "Just finished a game with" : "Playing"} ${o ? o.display : "someone"} at ${W[m.seat.table]}`;
      }
      if (m.state === "wait" && m.seat) return `Waiting for a game at ${W[m.seat.table]}`;
      if (leaving(m)) return "Getting up from a game";
      if (m.state === "watch" && m.spot) return m.spot.table >= 0 ? `Watching the game at ${W[m.spot.table]}` : "Watching the board in the pit";
      if (m.seat) return `On the way to ${W[m.seat.table]} for a game`;
      return "Walking the balcony";
    };
    // A new game for the visitor standing at x, z: the free table nearest it kept for them and a free regular sent to
    // wait there ({ table, bot }), or null when no table or no regular is free.
    const invite = (x, z) => {
      let best = -1, bestD = Infinity;
      for (const t of tables) {
        if (busy(t) || t.over > 0 || t.rematch > 0 || t.sat[0] || t.sat[1]) continue;
        const d = (t.seats[0].x - x) ** 2 + (t.seats[0].z - z) ** 2;
        if (d < bestD) { bestD = d; best = t.index; }
      }
      if (best < 0) return null;
      const t = tables[best], k = rand() < 0.5 ? 0 : 1, m = freeRegular(t.seats[k].x, t.seats[k].z);
      if (!m) return null;
      t.visitor = true; t.pending = "invite"; t.vk = 1 - k; t.reserveT = RESERVE;
      if (m.state === "wait") { m.callTo = t.seats[k]; t.sat[k] = m; m.plan = "play"; standUp(m); } else assign(m, t.seats[k]);
      speak(m, "come");
      return { table: best, bot: m };
    };
    // Whether a new game could be found now, and the visitor's place in line for the winner at table i.
    const mayInvite = () => tables.some((t) => !busy(t) && t.over <= 0 && t.rematch <= 0 && !t.sat[0] && !t.sat[1]) && members.some((m) => !m.duty && !m.callTo && (m.state === "walk" || m.state === "idle" || m.state === "watch" || m.state === "wait" && m.seat && !tables[m.seat.table].visitor));
    const queue = (i, on) => { tables[i].queued = on; if (!on) tables[i].stay = null; };
    // The regular bound for or waiting at table i for the visitor, and what the visitor waits for there.
    // One object, filled in place: read it before asking again.
    const pend = { mode: "", k: 0, bot: null, seated: false };
    const pendingAt = i => {
      const t = tables[i];
      if (!t.visitor || !t.pending) return null;
      // The regular there for the visitor, never one still getting up out of the chair on its way elsewhere.
      const sat = t.sat[1 - t.vk], m = sat && (sat.duty || sat.callTo || sat.state === "wait" || sat.state === "versus") ? sat : null;
      pend.mode = t.pending; pend.k = t.vk; pend.bot = m; pend.seated = !!m && (m.state === "wait" || m.state === "versus");
      return pend;
    };
    // The visitor's game at table i is over (`botWon` true, false, or null for a draw): its regular says so and stays
    // a while for a rematch.
    const finished = (i, botWon) => {
      const t = tables[i];
      // `botWon` undefined: the game was aborted, and there is nothing to say about it.
      for (const m of t.sat) if (m && m.state === "versus") { if (botWon !== undefined) speak(m, botWon === null ? "draw" : botWon ? "win" : "lose"); m.bow = 0.1; if (botWon !== null && botWon !== undefined) tellOf(m, botWon ? "cheer" : "slump"); }
      t.rematch = REMATCH;
    };
    // The visitor has left table i; its regular gets up once the rematch is past, and the table is free again.
    const release = i => {
      const t = tables[i];
      t.visitor = false; t.pending = ""; t.queued = false; t.stay = null;
      for (const m of t.sat) {
        if (!m || !(m.duty || m.callTo)) continue;
        // One still on its way turns back; one already waiting there gets up with the rematch's time.
        if (m.state === "wait") { m.duty = false; m.state = "versus"; }
        else { m.duty = false; abandon(m); }
      }
      if (t.rematch <= 0) t.rematch = 1 + rand() * 2;
      gallery.paint(i, null);
    };
    // The visitor wants someone else at table i: the regular waiting there, or sitting on after its game with them,
    // gets up and wanders off.
    const dismiss = i => {
      const t = tables[i];
      t.rematch = 0;
      for (const m of t.sat) {
        if (!m || !(m.state === "wait" || m.state === "versus")) continue;
        if (m.duty || m.callTo) abandon(m);
        m.duty = false; m.callTo = null; m.plan = "wander"; m.wander = 40 + 80 * m.rand(); m.tell = "";
        speak(m, "tired");
        if (m.state === "wait" || m.state === "versus") standUp(m);
      }
    };
    const waitingAt = i => { for (const m of tables[i].sat) if (m && m.state === "wait") return m; return null; };
    const playersAt = i => { const t = tables[i]; return t.game ? t.sat : null; };
    const opponentAt = i => { for (const m of tables[i].sat) if (m && m.state === "versus") return m; return null; };

    // ---- the opening deal ----
    // Two games already under way, two regulars waiting, the rest about the balcony.
    const order = tables.map((t) => t.index);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); const x = order[k]; order[k] = order[j]; order[j] = x; }
    const sitAt = (m, seat) => {
      m.seat = seat; tables[seat.table].sat[seat.k] = m; gallery.seat(seat.table, seat.k, true, true); gallery.hip(seat.table, seat.k, at);
      place(m, at.x, at.z, seat.yaw); m.state = "wait"; m.plan = "play"; m.clock = 70 + 80 * m.rand(); m.bow = 0.15; m.fidget = FIDGET_MAX * m.rand(); sitPose(m, 1);
    };
    let o = 0, first = 0;
    if (hold && hold.table >= 0 && hold.table < tables.length) {
      const t = tables[hold.table], k = order.indexOf(hold.table), m = members.find((r) => r.id === hold.bot);
      order[k] = order[0]; order[0] = hold.table; o = 1;
      t.visitor = true;
      if (m) { members.splice(members.indexOf(m), 1); members.unshift(m); first = 1; sitAt(m, t.seats[1 - hold.chair]); m.state = "versus"; m.bow = 0.35; }
      members.forEach((r, i) => { r.index = i; });
    }
    if (hold && hold.table < 0 && hold.bot) {
      const m = members.find(r => r.id === hold.bot);
      if (m) { members.splice(members.indexOf(m), 1); members.push(m); members.forEach((r, i) => { r.index = i; }); }
    }
    // The first waiter sits by the entrance (`keepHost`), at a table the visitor's held game does not hold.
    { const e = order.findIndex((i, k) => k >= o && ENTRANCE[i]); if (e >= 0) { const x = order[o + 2]; order[o + 2] = order[e]; order[e] = x; } }
    for (let g = 0; g < 2; g++) { const t = tables[order[o++]]; sitAt(members[first + 2 * g], t.seats[0]); sitAt(members[first + 2 * g + 1], t.seats[1]); begin(t); }
    for (let w = first + 4; w < first + 6; w++) sitAt(members[w], tables[order[o++]].seats[Math.floor(rand() * 2)]);
    for (let k = first + 6; k < members.length; k++) {
      const m = members[k], s = freeSpot(rails, m) || rails[0];
      place(m, s.x, s.z, s.yaw); s.taken = m; m.spot = s; m.plan = "wander"; m.wander = 20 + 60 * m.rand(); idle(m, 1 + 4 * m.rand()); standPose(m);
    }

    const dispose = () => {
      if (searching) { searching.cpu.cancel(); searching = null; }
      for (const m of members) { if (m.talk > 0) fx.hush(m); if (m.root.parent) S.removeChild(m.root.parent, m.root); }
      members.length = 0;
    };
    const stats = () => ({ regulars: members.length, games: tables.reduce((n, t) => n + (t.game ? 1 : 0), 0), started: games, moves,
      waiting: members.filter((m) => m.state === "wait").length, walking: members.filter((m) => m.state === "walk").length });
    return { update, freeRegular, pitAvailable, occupyPit, clearPit, claim, buttIn, vacate, call, challenge, pick, challengeBot, mayChallenge, statusOf, invite, mayInvite, queue, pendingAt, finished, release, dismiss, waitingAt, playersAt, opponentAt, byId: id => members.find((m) => m.id === id) || null,
      thinkTime: (bot, ply, left, inc) => thinkTime(bot.pace, ply, bot.rand, left, inc), queued: i => tables[i].queued, members, tables, stats, dispose };
  };

  BL.chessClub = { REGULARS, CPU_RATING, strength, LINES, CONTROLS, HOUSE, thinkTime, material, create };
})();
