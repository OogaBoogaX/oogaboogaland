// Shared by detached previews only. Inputs have passed reviewRoom and the
// destination check. No player code, network state, timers or world access.
// One controller per preview. Drop it with the detached scene.
export const roomActions = (data, nodes, reduced) => {
  const index = new Map(data.nodes.map(n => [n.name, n]));
  const actions = new Map(), turns = [], feeds = [], motions = [];
  for (const m of data.motions || []) motions.push({ node: nodes.get(m.node), base: index.get(m.node).position,
    move: m.move, rate: 2 * Math.PI / m.period });
  for (const a of data.interactions) {
    const state = { action: a, start: -Infinity, active: false };
    actions.set(a.id, state);
    if (a.kind === "turn") {
      state.node = nodes.get(a.node);
      state.rest = index.get(a.node).rotation[1];
      state.from = 0;
      turns.push(state);
    } else if (a.kind === "feed") {
      state.treats = a.treats.map(name => nodes.get(name));
      state.eaters = a.eaters.map(name => ({ node: nodes.get(name), glow: nodes.get(name).glow }));
      feeds.push(state);
    }
  }
  let seat = null;
  const angle = (s, time) => {
    const t = reduced ? 1 : Math.min(1, Math.max(0, (time - s.start) / 0.6));
    return s.from + ((s.active ? s.action.yaw : 0) - s.from) * t * t * (3 - 2 * t);
  };
  const use = (id, time, distance) => {
    const state = actions.get(id);
    if (!state || !Number.isFinite(time) || !Number.isFinite(distance) || distance < 0) return false;
    const a = state.action;
    if (distance > (a.kind === "feed" ? a.reach : 1.5)) return false;
    if (a.kind === "seat") {
      seat = seat === a ? null : a;
      return true;
    }
    if (a.kind === "turn") {
      state.from = angle(state, time);
      state.active = !state.active;
    } else if (time - state.start < 2) return false;
    state.start = time;
    return true;
  };
  const sample = time => {
    if (!reduced) for (const m of motions) {
      const p = m.node.position, k = Math.sin(m.rate * time);
      p.x = m.base[0] + m.move[0] * k;
      p.y = m.base[1] + m.move[1] * k;
      p.z = m.base[2] + m.move[2] * k;
    }
    for (const s of turns) s.node.rotation.y = s.rest + angle(s, time);
    for (const s of feeds) {
      const elapsed = time - s.start, feeding = elapsed >= 0 && elapsed < 2;
      for (const node of s.treats) node.visible = feeding;
      const strength = !feeding ? 0 : reduced ? 1 : Math.sin(elapsed * Math.PI / 2);
      for (const e of s.eaters) e.node.glow = e.glow + (1 - e.glow) * strength;
    }
  };
  return { use, sample, get seat() { return seat; } };
};
