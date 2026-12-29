// Shared by the repository reader and the game. Format 1 keys control the
// arms. Format 2 adds torso, head and both legs. No root or timing changes.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const clips = ["idle", "walk", "run"];
  // Shoulder and elbow per arm, torso and head pitch/yaw/roll, then
  // hip, knee and ankle per leg. Positive elbow angles add flexion.
  const limits = [10, 16, 10, 16, 8, 10, 6, 8, 10, 6, 10, 14, 10, 10, 14, 10];
  const valid = data => {
    if (!data || (data.format !== 1 && data.format !== 2) || !Number.isFinite(data.idleSeconds) || data.idleSeconds < 3 || data.idleSeconds > 12
      || Object.keys(data).length !== 5) return false;
    const width = data.format === 1 ? 4 : limits.length;
    for (const name of clips) {
      const keys = data[name];
      if (!Array.isArray(keys) || keys.length < 4 || keys.length > 12) return false;
      let prior = keys[keys.length - 1];
      for (const key of keys) {
        if (!Array.isArray(key) || key.length !== width || !Array.isArray(prior)) return false;
        for (let i = 0; i < width; i++) {
          const angle = key[i];
          if (!Number.isInteger(angle) || !Number.isInteger(prior[i]) || Math.abs(angle) > limits[i]
            || ((i === 1 || i === 3) && angle < 0)
            || Math.abs(angle - prior[i]) * keys.length > 64) return false;
        }
        prior = key;
      }
    }
    return true;
  };
  // Smoothly close the loop without overshooting the authored keys.
  const sample = (keys, cycle, channel) => {
    const time = (cycle - Math.floor(cycle)) * keys.length;
    const i = Math.floor(time) % keys.length, t = time - Math.floor(time);
    const a = keys[i][channel], b = keys[(i + 1) % keys.length][channel];
    return (a + (b - a) * t * t * (3 - 2 * t)) * (Math.PI / 180);
  };
  BL.characterMovements = Object.freeze({ valid, sample });
})();
