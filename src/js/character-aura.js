// What a character's own look keeps moving round it, for every body that shows it: the crew's Oogas (crew.js) and other
// players' copies (remote-players.js) call `update` once a frame after the body is posed. A character opts in with plain
// data, so a baked character (character-baked.js) carries it too and nothing of its own ever runs:
//   `look.pixieDust: true`   motes of light rise round it from the ground, as off Valhodl's weapons;
//   `parts.torch`            a list of flame nodes, each built with its foot at its own origin at scale 1 (hung on the
//                            club or anywhere else on the body): each burns, swaying and stretching on its own clock, and
//                            the first throws sparks while it is drawn (never from a torch put away with its club).
// The motes are the scene's pooled particles (fx.js), so a full pool drops them; under reduced motion nothing rises and
// the flames hold still. Nothing is sent: every page moves its own copy. Allocates one small record a body, once.
(() => {
  "use strict";
  const BL = window.BL, M4 = BL.math.mat4;
  const CALM = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  // Motes a second, the ring they rise from and the height they start at (shares of the body's height), their rise and
  // drift (m/s) and life (s).
  const DUST = { rate: 20, ring: [0.2, 0.62], low: 0.5, up: [0.3, 0.85], drift: 0.1, life: [1.1, 2.1] };
  const SPARK = { every: 0.16, up: [0.5, 1.1], drift: 0.22, life: [0.5, 1.1] };
  const bits = (list) => list.map(([color, w]) => BL.models.particleGeometry(color, w, 1));
  const DUST_BITS = bits([["#ffd27a", 0.034], ["#fff3c4", 0.024], ["#ff9a3c", 0.03], ["#ffffff", 0.02], ["#ffb347", 0.04]]);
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
      const a = Math.random() * Math.PI * 2, r = between(DUST.ring) * h, hip = cave.hip || 0.4375 * h;
      M4.transformPoint(AT, cave.root.world, Math.cos(a) * r, -hip + Math.random() * DUST.low * h, Math.sin(a) * r);
      fx.spawnParticle(pick(DUST_BITS), AT[0], AT[1], AT[2], (Math.random() - 0.5) * DUST.drift, between(DUST.up), (Math.random() - 0.5) * DUST.drift, between(DUST.life), 6, -0.25, -1e3);
    }
  };
  BL.characterAura = { update, DUST, SPARK };
})();
