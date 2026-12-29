// Shared deterministic 10 Hz crowd inputs for offline and isolated generators.
import { OUTSIDE } from "../src/protocol.js";

const ROLES = { social: 50, walking: 40, running: 25, gorilla: 15, jetpack: 15, prop: 15, duel: 10, spectator: 20, traveller: 10 };
const CLIENTS = { protocol: 160, media: 35, browser: 5 };
export const HZ = 10; // net.js POSE_MS

// Apportion the 200-player reference mix by largest remainder. Shuffle clients independently of roles.
const mix = (weights, count, random) => {
  const rows = Object.entries(weights).map(([name, n]) => ({ name, quota: n * count / 200 }));
  const slots = rows.flatMap(({ name, quota }) => Array(Math.floor(quota)).fill(name));
  rows.sort((a, b) => b.quota % 1 - a.quota % 1);
  for (let i = 0; slots.length < count; i++) slots.push(rows[i].name);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots;
};

export const roster = ({ players, seed }) => {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const roles = mix(ROLES, players, random), clients = mix(CLIENTS, players, random);
  // Pair duel slots. An odd player at a smaller size watches instead.
  const crowd = [];
  let partner;
  for (let i = 0; i < players; i++) {
    const p = { id: i + 1, client: clients[i], role: roles[i], angle: random() * 2 * Math.PI,
      radius: 12 + random() * 4, direction: random() < 0.5 ? -1 : 1, zone: OUTSIDE, online: false };
    if (p.role === "duel") {
      if (partner) { partner.pair = p.id; p.pair = partner.id; partner = null; }
      else partner = p;
    }
    crowd.push(p);
  }
  if (partner) partner.role = "spectator";
  return crowd;
};

export const round = (n) => Math.round(n * 1000) / 1000;
const speed = { social: 0, walking: 2, running: 5, gorilla: 3, jetpack: 4, prop: 1, duel: 2, spectator: 0, traveller: 3 };

// Synthetic rings around the pile. Feet and presentation fields only, without collisions or game actions.
export const pose = (p, phase, tick, raw = false) => {
  const s = tick / HZ;
  if (phase === "gather") p.radius -= 1 / HZ;
  if (phase === "scatter") p.radius += 1 / HZ;
  const pace = speed[p.role];
  p.angle += p.direction * pace / (HZ * p.radius);
  const a = p.angle, jet = p.role === "jetpack", jump = p.role === "running" && s % 4 < 1;
  const height = jet ? 2 - 2 * Math.cos(s) : jump ? 4 * (s % 1) * (1 - s % 1) : 0;
  const frame = { t: "pose", x: round(Math.sin(a) * p.radius), y: round(height), z: round(Math.cos(a) * p.radius),
    yaw: round(a + (pace ? p.direction * Math.PI / 2 : Math.PI)) };
  if (jet) frame.j = height > 0.1 ? 7 : 1;
  if (p.role === "gorilla") frame.g = [8, pace, round(s * pace), 0, 0, 0];
  return raw ? frame : JSON.stringify(frame);
};
