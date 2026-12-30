// NEW YEAR 2027, temporary (#1861): at the visitor's own midnight a cloud lowers a carved stone ₿ block on vines onto the
// Timechain Sphere while its front face and the jumbotron count down the last minute. The landing starts the fireworks
// and raises a gold greeting that stays with the block through 1 January. The hub loads the show as `new-year`.
// At UNTIL, `update` takes everything down and returns false. Where things stand is read from the
// clock each frame, never counted up, so a page opened or come back to at any moment shows that moment, and only one
// that saw midnight pass gets the clonk and the confetti. Reduced motion: the block hangs still, then stands landed; no
// confetti or fireworks. Nothing is sent, saved or fetched. `preview`: seconds to midnight, from `?debug=1&newyear=`.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { box, merge, makeVox, voxelGeometry, particleGeometry } = BL.models;
  const { createNode, addChild, removeChild } = BL.scene;
  const { SITE, BITCOIN, goldLine } = BL.timechainModels;
  const { measureText, drawText } = BL.jumbotronFont;

  const YEAR = 2027, MIDNIGHT = new Date(YEAR, 0, 1).getTime(), UNTIL = new Date(YEAR, 0, 2).getTime();
  // The block hangs DROP over the ball and comes down in the last COUNT seconds, a heave a second. SINK beds its flat
  // underside into the ball's crown. The board keeps its line for BOARD_S, and the cloud is gone after LEAVE_S.
  const COUNT = 60, DROP = 15, SINK = 0.5, BOARD_S = 600, LEAVE_S = 9, SEEN_S = 3;
  const CELLS = 16, UNIT = 0.45, SIZE = CELLS * UNIT, VINE = 6;
  const CONFETTI = ["#d8892b", "#22c55e", "#6f9fca", "#f3efe4", "#f5c542"].map((c) => particleGeometry(c, 0.42, 0.6));
  const WAVES = 3, WAVE_S = 0.8;

  // A cube of mottled stone with a raised rim, and the ball's own ₿ standing out of its four sides.
  const stone = () => {
    const v = makeVox(), last = CELLS - 1, edge = (n) => n === 0 || n === last;
    v.fill(0, last, 0, last, 0, last, (x, y, z) => {
      const sides = edge(x) + edge(y) + edge(z);
      if (!sides) return null;
      return sides > 1 ? 3 : (x * 7 + y * 13 + z * 5 + (x * y + z) % 5) % 3;
    });
    return voxelGeometry(v, { unit: UNIT, palette: ["#7d8387", "#737a7e", "#878d8f", "#596064"], origin: { x: -SIZE / 2, y: 0, z: -SIZE / 2 },
      emissive: { 0: 0.34, 1: 0.34, 2: 0.34, 3: 0.26 } });
  };
  const mark = (front) => {
    const v = makeVox(), last = CELLS - 1;
    BITCOIN.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== "1") continue;
        const y = last - 2 - r, x = 2 + c;
        if (front) v.set(x, y, CELLS, 0);
        else {
          v.set(last - x, y, -1, 0);
          v.set(CELLS, y, last - x, 0); v.set(-1, y, x, 0);
        }
      }
    });
    return voxelGeometry(v, { unit: UNIT, palette: ["#f7931a"], origin: { x: -SIZE / 2, y: 0, z: -SIZE / 2 }, emissive: { 0: 0.9 } });
  };
  // Replace just the pile-facing ₿ with raised gold seconds. A tick pushes the digits out of the stone and
  // settles back into it. The last ten beats are stronger and a single digit takes the centre of the face.
  const blockCount = (node) => {
    const digits = Array.from("0123456789", ch => BL.hubModels.quoteGlyph("flat", ch));
    const face = createNode({ sightHidden: true }), tens = createNode(), ones = createNode();
    addChild(node, face);
    addChild(face, tens, ones);
    face.position.y = SIZE / 2;
    tens.position.y = ones.position.y = -5 / 12;
    tens.position.x = -5 / 12;
    let shown = -1;
    return (seconds, left, still) => {
      const single = seconds < 10, final = seconds <= 10;
      if (seconds !== shown) {
        shown = seconds;
        face.visible = seconds > 0;
        tens.visible = !single;
        tens.geometry = digits[Math.floor(seconds / 10)];
        ones.geometry = digits[seconds % 10];
        ones.position.x = single ? 1 / 12 : 7 / 12;
      }
      if (!face.visible) return;
      const pulse = still ? 0 : Math.max(0, 1 - (seconds - left) * 2.4) ** 3;
      const scale = (single ? 4.55 : 2.95) + pulse * (final ? 0.46 : 0.24);
      face.scale.x = face.scale.y = face.scale.z = scale;
      face.position.z = SIZE / 2 + 0.5 + 0.24 * pulse;
      tens.glow = ones.glow = 1 + pulse * (final ? 0.6 : 0.3);
    };
  };
  // Four vines from the cloud's underside to the block's corners, each a stack of short lengths with a leaf at the joins.
  const vines = () => {
    const parts = [], reach = SIZE / 2 - UNIT, joints = 8, step = VINE / joints;
    for (let n = 0; n < 4; n++) {
      const sx = n & 1 ? 1 : -1, sz = n & 2 ? 1 : -1;
      for (let j = 0; j < joints; j++) {
        const sway = Math.sin(j * 1.9 + n) * 0.09, x = sx * reach + sway, z = sz * reach - sway, y = SIZE + (j + 0.5) * step;
        parts.push(box({ w: 0.24, h: step + 0.06, d: 0.24, color: j % 2 ? "#3f7a35" : "#356a2d", emissive: 0.22, offset: { x, y, z } }));
        parts.push(box({ w: 0.6, h: 0.14, d: 0.38, color: "#5aa446", emissive: 0.26, offset: { x: x + (j % 2 ? 0.24 : -0.24), y: y + step / 2, z } }));
      }
    }
    return merge(...parts);
  };

  const line = (ctx, width, text, y, color, scale) => drawText(ctx, text, Math.round((width - measureText(text, scale)) / 2), y, color, scale);
  const { accent, text: white, dim } = BL.jumbotron.PALETTE;
  const landedBoard = (ctx, width) => {
    line(ctx, width, String(YEAR), 12, accent, 5);
    line(ctx, width, "CONFIRMED", 54, white, 3);
    line(ctx, width, `${YEAR - 1}: NO REFUNDS.`, 86, dim, 2);
  };

  // The block meeting stone: a low thump under a short knock. One context, opened by the landing alone and closed after.
  const clonk = () => {
    if (BL.sound.muted || typeof AudioContext === "undefined" || !navigator.userActivation?.hasBeenActive) return null;
    let ctx;
    try { ctx = new AudioContext(); } catch { return null; }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const channel = BL.sound.channel("newblock"), out = channel.node(ctx), at = ctx.currentTime + 0.02;
    const strike = (type, from, to, level, length) => {
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.type = type;
      tone.frequency.setValueAtTime(from, at); tone.frequency.exponentialRampToValueAtTime(to, at + length);
      gain.gain.setValueAtTime(level, at); gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      tone.connect(gain).connect(out);
      tone.start(at); tone.stop(at + length);
    };
    strike("sine", 96, 38, 0.5, 0.9);
    strike("triangle", 410, 150, 0.16, 0.16);
    strike("square", 1250, 620, 0.03, 0.05);
    let open = true;
    const close = () => { if (!open) return; open = false; window.clearTimeout(timer); channel.release(); ctx.close().catch(() => {}); };
    const timer = window.setTimeout(close, 1500);
    return close;
  };

  /** The night over the Sphere at `site` (timechain-models.js `build`). `pieces()`: how much confetti a landing may throw;
   *  `sparks()`: how many pieces of fireworks (fireworks.js) a frame may hold. `flat`: Canvas 2D, which cannot draw their
   *  batches of pictures, so it skips the fireworks. */
  const create = ({ root, camera, site, clouds, jumbotron, fx, hud, reduced, pieces, sparks, flat = false, preview = NaN }) => {
    const rehearsed = Number.isFinite(preview), midnight = rehearsed ? Date.now() + preview * 1000 : MIDNIGHT;
    const until = rehearsed ? midnight + UNTIL - MIDNIGHT : UNTIL;
    const { x, y, z } = site.place, rest = y + SITE.shellY + SITE.radius - SINK;
    const node = createNode({ position: { x, y: rest, z } }), rig = createNode({ geometry: vines(), sightHidden: true });
    const glyph = createNode({ geometry: mark(false), sightHidden: true }), front = createNode({ geometry: mark(true), sightHidden: true });
    addChild(rig, createNode({ geometry: BL.hubModels.cloud(1), position: { x: 0, y: SIZE + VINE + 0.6, z: 0 }, scale: { x: 2, y: 1.6, z: 2 }, sightHidden: true }));
    addChild(node, createNode({ geometry: stone(), sightHidden: true }), glyph, front, rig);
    // Stand clear of the lifting vines. The block turns again after landing, but the words keep facing the pile.
    const frontZ = 6, base = rest + SIZE + 1.5, yaw = site.place.ry;
    const greeting = createNode({ visible: false, sightHidden: true,
      position: { x: x + frontZ * Math.sin(yaw), y: base, z: z + frontZ * Math.cos(yaw) },
      rotation: { x: 0, y: yaw, z: 0 } });
    addChild(greeting, goldLine("HAPPY NEW YEAR", 2.1, 5, true), goldLine(String(YEAR), 3.35, 0.6, true));
    addChild(root, node, greeting);
    const count = blockCount(node);
    const works = BL.fireworks && !flat ? BL.fireworks.create({ root, camera, place: site.place, pieces: sparks, reduced }) : null;
    const dress = BL.newYearSphere ? BL.newYearSphere.create({ root, camera, site, clouds, year: YEAR, reduced, flat }) : null;
    let shown = null, told = false, before = NaN, thrown = WAVES, hush = null, left = 0, align = NaN;

    // What the board says: a number of the count, the landing's line, or null for its own pages.
    const say = (what) => {
      if (what === shown) return;
      shown = what;
      jumbotron.setNotice(what === null ? null : what === 0 ? landedBoard : (ctx, width) => {
        line(ctx, width, `${YEAR} IN`, 10, white, 2);
        line(ctx, width, String(what), 34, accent, 8);
      });
    };
    const toss = (count) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 7;
        fx.spawnParticle(CONFETTI[i % CONFETTI.length], x, rest + SIZE + 0.4, z, Math.cos(a) * s, 6 + Math.random() * 7, Math.sin(a) * s,
          3.4 + Math.random() * 1.8, 3 + Math.random() * 4, 5, -Infinity);
      }
    };
    // A kept hub stops its frames without a dispose, so it closes the sounds itself.
    const silence = () => { if (hush) hush(); if (works) works.hush(); };
    const dispose = () => {
      silence();
      if (shown !== null) say(null);
      if (works) works.dispose();
      if (dress) dress.dispose();
      removeChild(root, greeting);
      removeChild(root, node);
    };
    // `away`: Cloud Hopper has taken the Sphere off the map, so nothing hangs, bursts or sounds where it was.
    const update = (away = false) => {
      const at = Date.now();
      if (at >= until) { dispose(); return false; }
      left = (midnight - at) / 1000;
      const still = reduced.matches, since = -left;
      node.visible = !away;
      greeting.visible = !away && since >= 0;
      // Ease the nearest face square to the pile before the drop and rejoin the turning shell after landing.
      // Hold that choice through each turn so crossing a corner cannot switch faces halfway through.
      const turn = site.outer.rotation.y, free = BL.math.clamp(Math.max(left - COUNT, since - 1) / 2, 0, 1);
      if (still || free === 0 || free === 1) {
        node.rotation.y = site.place.ry + (still || free === 0 ? 0 : turn);
        align = NaN;
      } else {
        if (!Number.isFinite(align)) align = Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);
        const delta = turn - align;
        node.rotation.y = site.place.ry + Math.atan2(Math.sin(delta), Math.cos(delta)) * BL.math.ease.inOutQuad(free);
      }
      const seconds = left > 0 && left <= COUNT ? Math.ceil(left) : 0;
      front.visible = !seconds;
      count(seconds, left, still);
      if (left > 0) {
        const gone = Math.max(0, COUNT - left), beat = gone % 1, pull = beat * beat * (3 - 2 * beat);
        node.position.y = rest + DROP * (still ? 1 : 1 - (gone - beat + pull) / COUNT);
        rig.position.y = 0; rig.visible = true;
        front.glow = glyph.glow = still ? 1 : 1 + 0.6 * Math.max(0, 1 - left / 10);
        if (!told && !away && left <= COUNT && left > 5) { told = true; hud.toast("Midnight in under a minute · look over the Timechain Sphere"); }
        say(seconds || null);
      } else {
        node.position.y = rest + (still || since > 1.5 ? 0 : Math.abs(Math.sin(since * 9)) * Math.exp(-since * 4) * 0.5);
        const rise = still || since >= 0.75 ? 1 : BL.math.ease.outBack(since / 0.75);
        greeting.scale.x = greeting.scale.y = greeting.scale.z = 0.25 + 0.75 * rise;
        greeting.position.y = base - (1 - rise);
        // Let go of the block, the cloud drifts up with its vines.
        rig.visible = !still && since < LEAVE_S;
        rig.position.y = since * since * 0.45;
        front.glow = glyph.glow = 1.6;
        if (before > 0 && since < SEEN_S) { hush = away ? null : clonk(); thrown = still || away ? WAVES : 0; }
        while (thrown < WAVES && since >= thrown * WAVE_S) { toss(Math.floor(pieces() / WAVES)); thrown++; }
        say(since < BOARD_S ? 0 : null);
      }
      if (works) works.update(since, away);
      if (dress) dress.update(since, away);
      before = left;
      return true;
    };
    update();
    return { node, greeting, works, dress, update, hush: silence, dispose, get left() { return left; },
      get active() { return left < COUNT && left > -(works ? BL.fireworks.SHOW : LEAVE_S); },
      get handoff() { return reduced.matches ? Number(left <= COUNT) : BL.math.ease.inOutQuad(BL.math.clamp(COUNT + 1 - left, 0, 1)); } };
  };

  BL.newYear = { create, MIDNIGHT, UNTIL };
})();
