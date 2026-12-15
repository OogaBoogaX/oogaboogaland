// What a character's own look keeps moving round it, for every body that shows it: the crew's Oogas (crew.js) and other
// players' copies (remote-players.js) call `update` once a frame after the body is posed. A character opts in with plain
// data, so a baked character (character-baked.js) carries it too and nothing of its own ever runs:
//   `look.pixieDust: true`   small soft orbs of light rise round it from the ground to its waist and fade;
//   `parts.torch`            a list of flame nodes, each built with its foot at its own origin at scale 1 (hung on the
//                            club or anywhere else on the body): each burns, swaying and stretching on its own clock, and
//                            the first throws sparks while it is drawn (never from a torch put away with its club).
//   `parts.sigil`            a node laid flat on the ground under it (a rune circle) turns slowly, goes while the
//                            body is in the air and comes back as it lands, and
//   `parts.sigilVeil`        the curtains of light standing on it (a list of nodes, each with `smokeOpacity` and its
//                            foot at its own origin) rise from short to their full height and sink again, by turns.
// The orbs and sparks are the scene's pooled particles (fx.js), so a full pool drops them; under reduced motion nothing rises and
// the flames hold still. Nothing is sent: every page moves its own copy. Allocates one small record a body, once.
(() => {
  "use strict";
  const BL = window.BL, M4 = BL.math.mat4;
  const CALM = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  // Orbs a second, the ring they rise from (shares of the body's height), how far up each gets before it fades (a share of the
  // hip's height: to the waist and a little over), their drift (m/s) and life (s). Each rises at a steady pace, with no gravity.
  const DUST = { rate: 16, ring: [0.18, 0.66], reach: [0.95, 1.4], drift: 0.05, life: [1.6, 2.6] };
  // A ground circle turns at this rate (rad/s, Valhodl's rune circle's). Its curtains of light, a few nodes each on its
  // own beat (`rise`, rad/s), grow from `low` of their height to all of it and back, brightening between these opacities.
  // Off the ground by more than `clear` m it draws in over `fold` s and is gone until the body lands.
  const SIGIL = { turn: 0.24, rise: 1.5, low: 0.35, veil: [0.28, 0.58], clear: 0.06, fold: 0.3 };
  const SPARK = { every: 0.16, up: [0.5, 1.1], drift: 0.22, life: [0.5, 1.1] };
  const bits = (list) => list.map(([color, w]) => BL.models.particleGeometry(color, w, 1));
  // Small round orbs, most of them white, the rest red and orange. Like the motes they replaced, they cast no shadow.
  const orb = (color, r) => BL.models.noShadow(BL.models.lathe({ profile: [[0, -r], [r * 0.71, -r * 0.71], [r, 0], [r * 0.71, r * 0.71], [0, r]], segments: 8, color, emissive: 0.85 }));
  const DUST_BITS = [["#ffffff", 0.011], ["#ffffff", 0.008], ["#ff7a14", 0.013], ["#ffffff", 0.007], ["#fff6ea", 0.012], ["#ff3b1f", 0.01], ["#ffffff", 0.009], ["#ff5a10", 0.01]].map(([color, r]) => orb(color, r));
  const SPARK_BITS = bits([["#ff7a1a", 0.03], ["#ffc14d", 0.022], ["#fff0b0", 0.016]]);
  const AT = new Float32Array(3);
  const between = (r) => r[0] + Math.random() * (r[1] - r[0]);
  const pick = (list) => list[(Math.random() * list.length) | 0];
  // Whether a node is drawn: itself and everything it hangs from, up to its body's root (a torch on a club put away is
  // hidden through the club, and a hidden subtree's world matrix is stale).
  const drawn = (node, root) => {
    for (let at = node; at; at = at.parent) {
      if (at.visible === false) return false;
      if (at === root) return true;
    }
    return false;
  };
  // `aloft` says the body is off the ground (flying or in a jump); left out, a crew body's own `hop` answers.
  const update = (cave, fx, dt, elapsed, lively, aloft) => {
    const torch = cave.parts.torch, dusty = cave.traits.pixieDust === true, sigil = cave.parts.sigil;
    if (!torch && !dusty && !sigil) return;
    const state = cave.aura || (cave.aura = { dust: 0, spark: 0, laid: 1 }), shown = lively && cave.root.visible !== false && !CALM.matches && dt > 0;
    if (torch && !CALM.matches) for (let i = 0; i < torch.length; i++) {
      const node = torch[i], t = elapsed + i * 1.7;
      node.scale.y = 1 + 0.17 * Math.sin(t * 11.3) + 0.09 * Math.sin(t * 23.1 + i);
      node.scale.x = node.scale.z = 1 + 0.08 * Math.sin(t * 17.2 + 1) - 0.05 * Math.sin(t * 11.3);
      node.rotation.z = 0.1 * Math.sin(t * 6.9) + 0.05 * Math.sin(t * 15.7);
      node.rotation.x = 0.08 * Math.sin(t * 5.3 + 2);
      node.glow = 0.85 + 0.2 * Math.sin(t * 13.1) + 0.1 * Math.sin(t * 29.3);
    }
    if (sigil) {
      // The circle lies on the ground: it draws in and goes while the body is in the air, and opens again as it lands.
      const up = aloft === undefined ? cave.hop > SIGIL.clear : aloft;
      state.laid = CALM.matches ? (up ? 0 : 1) : Math.max(0, Math.min(1, state.laid + (up ? -1 : 1) * dt / SIGIL.fold));
      sigil.visible = state.laid > 0.02;
      sigil.scale.x = sigil.scale.z = state.laid * state.laid * (3 - 2 * state.laid);
    }
    if (sigil && !CALM.matches) {
      sigil.rotation.y = (elapsed * SIGIL.turn) % (Math.PI * 2);
      const veils = cave.parts.sigilVeil;
      if (veils) for (let i = 0; i < veils.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * SIGIL.rise + i * 2.1);
        veils[i].scale.y = SIGIL.low + (1 - SIGIL.low) * wave;
        veils[i].smokeOpacity = SIGIL.veil[0] + (SIGIL.veil[1] - SIGIL.veil[0]) * wave;
      }
    }
    if (!shown || !fx) return;
    const h = cave.traits.height;
    if (torch && torch.length && drawn(torch[0], cave.root) && (state.spark -= dt) <= 0) {
      state.spark = SPARK.every * (0.5 + Math.random());
      M4.transformPoint(AT, torch[0].world, 0, 0.12 * h, 0);
      fx.spawnParticle(pick(SPARK_BITS), AT[0], AT[1], AT[2], (Math.random() - 0.5) * SPARK.drift, between(SPARK.up), (Math.random() - 0.5) * SPARK.drift, between(SPARK.life), 8, -0.5, -1e3);
    }
    if (!dusty) return;
    state.dust += dt * DUST.rate;
    while (state.dust >= 1) {
      state.dust -= 1;
      const a = Math.random() * Math.PI * 2, r = between(DUST.ring) * h, hip = cave.hip || 0.4375 * h, life = between(DUST.life);
      M4.transformPoint(AT, cave.root.world, Math.cos(a) * r, -hip, Math.sin(a) * r);
      fx.spawnParticle(pick(DUST_BITS), AT[0], AT[1], AT[2], (Math.random() - 0.5) * DUST.drift, hip * between(DUST.reach) / life, (Math.random() - 0.5) * DUST.drift, life, 0, 0, -1e3);
    }
  };
  BL.characterAura = { update, DUST, SPARK, SIGIL };
})();
