// A character's second form, its head powered up: `look.power` is how many times its own size the head grows to, plain data
// a baked character (character-baked.js) carries too. It is that character's signature move (crew.js `signatureOf`), so its
// signature key plays it and other pages hear of it as the colourway's bit of the pose's `sg`. `update(cave, on, dt, ceiling)` runs
// once a frame after the body is posed, for the crew's Oogas (crew.js) and other players' copies (remote-players.js):
//   - energy gathers round the head (`CHARGE` s), it bursts to its other size (`BURST` s), and the last sparks leave by `END`;
//   - the form a body is first seen in is taken as it stands, with no effect, so arriving replays nothing;
//   - under reduced motion the size just changes;
//   - indoors the head, hat and all, grows no higher than just under the ceiling (`ceiling`, the room's own at the body, from
//     the scene's `headCeiling`), and eases to fit as its Ooga walks under another. Never smaller than its own size.
// Drawing only: nothing the body is measured by (its height, its collision) reads the live head. `rest` puts the head back to
// its own size at once, for a bed to be fitted to it. The energy is one instanced batch a body, made on its first change.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild } = BL.scene;
  const CALM = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const CHARGE = 0.7, BURST = 0.5, END = 2.1, FLOATS = 20;
  const SHARDS = 48, RINGS = 3, LINKS = 24, COUNT = SHARDS + RINGS * LINKS, GOLDEN = 2.39996;
  // The head's middle over its pivot and the energy's reach from there, for a head at scale 1 (m).
  const MIDDLE = 0.215, REACH = 0.42;
  // The air left under a ceiling (m), and how fast a head fits itself to another one (1/s).
  const GAP = 0.12, FIT = 10;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => 1 - (1 - v) ** 3;

  // How many times its own size the head is `s.t` seconds into a change. Sizes blend by ratio, so growing and shrinking
  // look equally fast; the burst bounces a little as it settles.
  const sizeOf = (s) => {
    if (s.t >= END) return s.to;
    const held = s.from * (1 - 0.14 * clamp(s.t / CHARGE) ** 2);
    if (s.t < CHARGE) return held;
    const k = (s.t - CHARGE) / BURST;
    // Never past the larger of its two sizes, which is the one the character's reach was checked at.
    return Math.min(Math.max(s.from, s.to), held * (s.to / held) ** (1 - Math.exp(-6 * k) * Math.cos(9 * k)));
  };

  // One instance: a box `w` by `h` by `d`, turned `yaw`, at a place in the world.
  const put = (data, i, x, y, z, yaw, w, h, d, glow) => {
    const o = i * FLOATS, c = Math.cos(yaw), s = Math.sin(yaw);
    data[o] = c * w; data[o + 2] = -s * w;
    data[o + 5] = h;
    data[o + 8] = s * d; data[o + 10] = c * d;
    data[o + 12] = x; data[o + 13] = y; data[o + 14] = z; data[o + 15] = 1;
    data[o + 16] = glow;
  };
  const energyOf = (cave) => {
    const node = createNode({ geometry: { ...BL.models.particleGeometry("#9fe7ff", 1, 1) }, instanceData: new Float32Array(COUNT * FLOATS),
      instanceCount: COUNT, instanceVersion: 0, fixedInstanceCapacity: true, sightHidden: true, glow: 1, visible: false });
    addChild(cave.root, node);
    return node;
  };
  const pose = (node, head, size, unit, t) => {
    const data = node.instanceData, m = head.world, reach = REACH * size * unit, charging = t < CHARGE;
    const k = charging ? t / CHARGE : (t - CHARGE) / (END - CHARGE), thick = 0.035 * Math.sqrt(size) * unit;
    const x = m[12], y = m[13] + MIDDLE * size * unit, z = m[14];
    for (let i = 0; i < SHARDS; i++) {
      const lag = (i * 7 % 18) / 18, up = 1 - 2 * (i + 0.5) / SHARDS, flat = Math.sqrt(1 - up * up);
      const p = charging ? clamp(k * 1.5 - lag * 0.5) : clamp(k * 1.25 - lag * 0.25);
      const turn = i * GOLDEN + (charging ? 7 * k * k : 7 + 2.5 * (1 - (1 - k) ** 2));
      const r = reach * (charging ? 2.6 - 1.45 * p * p : 1.15 + 2.4 * ease(p)), w = thick * (charging ? 0.4 + 1.2 * p : 1.8 * (1 - p));
      put(data, i, x + Math.cos(turn) * flat * r, y + up * r, z + Math.sin(turn) * flat * r, turn, w, w * 2.4, w, 0.7 + 0.3 * p);
    }
    for (let j = 0; j < RINGS; j++) {
      // Gathering, the rings climb the head and tighten; bursting, they run out from it one after another.
      const p = charging ? (k * 2 + j / RINGS) % 1 : clamp((k - j * 0.12) / (0.8 - j * 0.12));
      const r = reach * (charging ? 2.2 - p : 1 + 3 * ease(p)), lift = charging ? reach * 1.4 * (p - 0.5) : reach * 0.5 * (j - 1);
      const w = thick * (charging ? 0.35 + 0.5 * k : 1.1 * (1 - p)), long = p > 0 && w > 0 ? 2 * Math.PI * r / LINKS : 0;
      for (let i = 0; i < LINKS; i++) {
        const a = i / LINKS * Math.PI * 2 + t * 3 + j;
        put(data, SHARDS + j * LINKS + i, x + Math.cos(a) * r, y + lift, z + Math.sin(a) * r, -a, w, w, long, 1);
      }
    }
    node.instanceVersion++;
  };

  const fit = (cave, k, shake = 0, t = 0) => {
    const at = cave.parts.head.scale, own = cave.template.parts.head.scale;
    at.x = own.x * k * (1 + shake * Math.sin(t * 71));
    at.y = own.y * k * (1 + shake * Math.sin(t * 83 + 1));
    at.z = own.z * k * (1 + shake * Math.sin(t * 97 + 2));
  };
  const rest = (cave) => {
    const s = cave.power;
    if (!s) return;
    fit(cave, 1);
    if (s.node) s.node.visible = false;
    s.on = false; s.from = s.to = 1; s.t = END;
  };
  // Whether a change is still under way: the key waits for it.
  const busy = (cave) => !!cave.power && cave.power.t < CHARGE + BURST;
  // Reuse the pitch envelope measured by crew.bodyHeightOf at rest, including the hat. A worn wardrobe
  // refreshes that measurement. Only the pivot moves with the live pose.
  const fitted = (cave, most, ceiling) => {
    if (most <= 1 || ceiling === Infinity) return most;
    const rest = cave.template, reach = (cave.visualHeight ?? cave.bodyHeight) - rest.root.position.y - rest.parts.head.position.y;
    const pivot = cave.root.position.y + cave.parts.head.position.y;
    return reach > 0 ? Math.max(1, Math.min(most, (ceiling - GAP - pivot) / reach)) : most;
  };
  const update = (cave, on, dt, ceiling = Infinity) => {
    if (!cave.traits.power) { rest(cave); cave.power = null; return; }
    const to = on ? fitted(cave, cave.traits.power, ceiling) : 1;
    let s = cave.power;
    if (!s) s = cave.power = { on, from: to, to, t: END, node: null };
    else if (s.on !== on) {
      s.from = sizeOf(s); s.to = to; s.on = on;
      s.t = CALM.matches || cave.root.visible === false ? END : 0;
    } else if (s.to !== to) {
      // A doorway crossed during the charge must already constrain the burst.
      if (CALM.matches || (s.t < CHARGE + BURST && to < s.to) || Math.abs(to - s.to) < 0.01) s.to = to;
      else s.to += (to - s.to) * (1 - Math.exp(-FIT * dt));
    }
    if (s.t < END) s.t = Math.min(END, s.t + dt);
    const size = sizeOf(s), head = cave.parts.head;
    fit(cave, size, s.t < CHARGE ? 0.06 * (s.t / CHARGE) ** 2 : 0, s.t);
    if (s.t >= END) { if (s.node) s.node.visible = false; return; }
    if (!s.node) s.node = energyOf(cave);
    s.node.visible = true;
    s.node.cameraHidden = head.cameraHidden;
    pose(s.node, head, size, cave.template.parts.head.scale.y, s.t);
  };
  BL.characterPower = { update, rest, busy, CHARGE, BURST, END };
})();
