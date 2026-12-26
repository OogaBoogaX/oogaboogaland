// Shared by detached previews only. Inputs have passed reviewRoom and the
// destination check. No player code, network state, timers or world access.
// One controller per preview. Drop it with the detached scene.
import "../src/js/room-art.js";

export const roomActions = (data, nodes, reduced) => {
  const actions = new Map(), turns = [], feeds = [];
  const sway = globalThis.BL.roomArt.sway(data, nodes, reduced);
  for (const a of data.interactions) {
    const state = { action: a, start: -Infinity, active: false };
    actions.set(a.id, state);
    if (a.kind === "turn") {
      state.parts = (a.nodes || [a.node]).map(name => {
        const part = data.nodes.find(n => n.name === name);
        return { node: nodes.get(name), rest: part.rotation[1], x: part.position[0], z: part.position[2] };
      });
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
    sway(time);
    for (const s of turns) {
      const yaw = angle(s, time), pivot = s.action.pivot;
      const sin = pivot && Math.sin(yaw), cos = pivot && Math.cos(yaw);
      for (const part of s.parts) {
        part.node.rotation.y = part.rest + yaw;
        // A single-node turn keeps its local origin and any sway.
        if (!pivot) continue;
        const x = part.x - pivot[0], z = part.z - pivot[2];
        part.node.position.x = yaw ? pivot[0] + x * cos + z * sin : part.x;
        part.node.position.z = yaw ? pivot[2] + z * cos - x * sin : part.z;
      }
    }
    for (const s of feeds) {
      const elapsed = time - s.start, feeding = elapsed >= 0 && elapsed < 2;
      for (const node of s.treats) node.visible = feeding;
      const strength = !feeding ? 0 : reduced ? 1 : Math.sin(elapsed * Math.PI / 2);
      for (const e of s.eaters) e.node.glow = e.glow + (1 - e.glow) * strength;
    }
  };
  return { use, sample, get seat() { return seat; } };
};
