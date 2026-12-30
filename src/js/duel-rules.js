// Duels on the island: the rules the page and the room share (the Worker imports this file unchanged, as hockey-wire.js).
// One player challenges another (asking, or by landing a blow on them), the other accepts (or hits back), a flag goes up
// halfway between them and, after a countdown, they fight with their own weapons until one is out of health. The room keeps the health and decides who won; a page only
// says what kind of hit it landed (`kind`), never a number, and the room takes it from DAMAGE.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const FEATURE = "duel-v1";
  const HP = 100;
  // Metres from the flag a duelist may stand; past it for OUT_MS, they forfeit.
  const RADIUS = 30, OUT_MS = 10000;
  // A challenge stands INVITE_MS; from the accept, COUNTDOWN_MS before the first blow counts; MAX_MS in all is a draw.
  const INVITE_MS = 30000, COUNTDOWN_MS = 3000, MAX_MS = 180000;
  // The loser stands stunned STUN_MS once it ends (each page shows it; the room keeps nothing).
  const STUN_MS = 4000;
  // Two players must stand within CHALLENGE_RANGE of each other to start one.
  const CHALLENGE_RANGE = 40;
  // The page plays five consecutive cuts in 2.05 s at point blank, close to 25 full-auto body shots.
  // "charged" is the original wire name for the spin. Only the room awards it.
  const DAMAGE = Object.freeze({ shot: 4, head: 6, swing: 17, charged: 34, bash: 6 });
  const CUT_GAP = 500, SPIN_GAP = 550, CUT_WINDOW = 1100, CUT_SLACK = 100;
  const primaryHit = (state, now) => {
    const gap = state.cut ? now - state.cutAt : CUT_WINDOW;
    // Uneven delivery can squeeze two releases together. Carry any early time
    // into the next gap so repeated taps cannot gain the margin on every cut.
    const lead = Math.max(0, (state.cut === 3 ? SPIN_GAP : CUT_GAP) + (state.cutLead || 0) - gap);
    if (lead > CUT_SLACK) return null;
    state.cutLead = lead;
    state.cut = gap < CUT_WINDOW ? state.cut % 3 + 1 : 1;
    state.cutAt = now;
    return state.cut === 3 ? "charged" : "swing";
  };
  // How far apart, by the room's own last poses, a hit of each kind may land (with slack for a pose in flight).
  const RANGE = { shot: 125, head: 125, swing: 5, charged: 5, bash: 4.5 };
  const HIT_HZ = 12, HIT_BURST = 8, CONTROL_HZ = 1, CONTROL_BURST = 4;
  const OPS = ["challenge", "accept", "decline", "cancel", "hit", "forfeit"];
  const id = (v) => Number.isSafeInteger(v) && v > 0;
  // A client's duel frame as the room takes it, or null to ignore.
  const parse = (msg) => {
    if (msg.op === "wind" || msg.op === "relax") return { t: "duel", op: msg.op };
    if (!OPS.includes(msg.op)) return null;
    if (msg.op === "hit") return Object.prototype.hasOwnProperty.call(DAMAGE, msg.kind) ? { t: "duel", op: "hit", kind: msg.kind } : null;
    if (msg.op === "cancel" || msg.op === "forfeit") return { t: "duel", op: msg.op };
    if (!id(msg.to)) return null;
    // A challenge made by landing a blow on the other player says so (`hit`), and the room passes it on.
    return msg.op === "challenge" && msg.hit === true ? { t: "duel", op: "challenge", to: msg.to, hit: true } : { t: "duel", op: msg.op, to: msg.to };
  };
  // Whether a zone may hold a duel: the island's surface world (voice-blend.js WORLD), never a room under it.
  const zoneOk = (zone) => typeof zone === "string" && !!BL.voiceBlend && BL.voiceBlend.world(zone) && !zone.startsWith("hq");
  BL.duelRules = Object.freeze({ FEATURE, HP, RADIUS, OUT_MS, INVITE_MS, COUNTDOWN_MS, MAX_MS, STUN_MS, CHALLENGE_RANGE, DAMAGE, primaryHit, CUT_SLACK, RANGE, HIT_HZ, HIT_BURST, CONTROL_HZ, CONTROL_BURST, parse, zoneOk });
})();
