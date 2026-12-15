// What a character's own look keeps moving round it, for every body that shows it: the crew's Oogas (crew.js) and other
// players' copies (remote-players.js) call `update` once a frame after the body is posed. A character opts in with plain
// data, so a baked character (character-baked.js) carries it too and nothing of its own ever runs:
//   `look.pixieDust: true`   small soft orbs of light rise round it from the ground to its waist and fade;
//   `parts.torch`            a list of flame nodes, each built with its foot at its own origin at scale 1 (hung on the
//                            club or anywhere else on the body): each burns, swaying and stretching on its own clock, and
//                            the first throws sparks while it is drawn (never from a torch put away with its club).
// The orbs and sparks are the scene's pooled particles (fx.js), so a full pool drops them; under reduced motion nothing rises and
// the flames hold still. Nothing is sent: every page moves its own copy. Allocates one small record a body, once.
(() => {
  "use strict";
  const BL = window.BL, M4 = BL.math.mat4;
  const CALM = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  // Orbs a second, the ring they rise from (shares of the body's height), how far up each gets before it fades (a share of the
  // hip's height: to the waist and a little over), their drift (m/s) and life (s). Each rises at a steady pace, with no gravity.
  const DUST = { rate: 16, ring: [0.16, 0.6], reach: [0.95, 1.4], drift: 0.05, life: [1.6, 2.6] };
  const SPARK = { every: 0.16, up: [0.5, 1.1], drift: 0.22, life: [0.5, 1.1] };
  const bits = (list) => list.map(([color, w]) => BL.models.particleGeometry(color, w, 1));
  // Small round orbs in red, white and orange. Like the motes they replaced, they cast no shadow.
  const orb = (color, r) => BL.models.noShadow(BL.models.lathe({ profile: [[0, -r], [r * 0.71, -r * 0.71], [r, 0], [r * 0.71, r * 0.71], [0, r]], segments: 8, color, emissive: 0.85 }));
  const DUST_BITS = [["#ff3b1f", 0.011], ["#ffffff", 0.008], ["#ff7a14", 0.013], ["#ffffff", 0.007], ["#ff5a10", 0.01], ["#e8200f", 0.009]].map(([color, r]) => orb(color, r));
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
  const update = (cave, fx, dt, elapsed, lively) => {
    const torch = cave.parts.torch, dusty = cave.traits.pixieDust === true;
    if (!torch && !dusty) return;
    const state = cave.aura || (cave.aura = { dust: 0, spark: 0 }), shown = lively && cave.root.visible !== false && !CALM.matches && dt > 0;
    if (torch && !CALM.matches) for (let i = 0; i < torch.length; i++) {
      const node = torch[i], t = elapsed + i * 1.7;
      node.scale.y = 1 + 0.17 * Math.sin(t * 11.3) + 0.09 * Math.sin(t * 23.1 + i);
      node.scale.x = node.scale.z = 1 + 0.08 * Math.sin(t * 17.2 + 1) - 0.05 * Math.sin(t * 11.3);
      node.rotation.z = 0.1 * Math.sin(t * 6.9) + 0.05 * Math.sin(t * 15.7);
      node.rotation.x = 0.08 * Math.sin(t * 5.3 + 2);
      node.glow = 0.85 + 0.2 * Math.sin(t * 13.1) + 0.1 * Math.sin(t * 29.3);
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
  BL.characterAura = { update, DUST, SPARK };
})();
