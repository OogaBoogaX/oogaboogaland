// Drawing only, on the same sequence as the outside pose. The Room already
// parsed the pose and checked the body. No camera, bedroom, bed or chat data.
// Numeric ASCII survives the JSON links unchanged. Omit zero visual channels
// (most are timers), keeping their original sample time across a repair.
// A player off the main island has their zone in front, and a semicolon.
import { BOUND_XZ, BOUND_Y_MIN, BOUND_Y_MAX, GORILLA_EXTRA, OUTSIDE, VISUAL_BODY, VISUAL_LIMITS, ZONE_NAME, validRest, validVisual } from "./protocol.js";
import { fenced } from "./linked-zones.js";

const JET = 1, WEAPON = 2, SIGNATURE = 4, PET = 8, REST = 16, VISUAL = 32, BODY = 64, GORILLA = 128, EXTRA = 256;
const publicPet = (zone, a) => !fenced(zone, a[0], a[1], a[2]);
const MOST = 255;
const milli = n => Math.round(n * 1000);
const units = n => n / 1000;

/** The zone a look names. */
export function lookZone(text) {
  const at = text ? text.indexOf(";") : -1;
  return at < 0 ? OUTSIDE : text.slice(0, at);
}

// The zone always fits. A look too long to go with it waits for the next pose.
export function outsideLook(p, zone = OUTSIDE) {
  const look = drawing(p, zone);
  if (zone === OUTSIDE) return look;
  return zone.length + 1 + look.length > MOST ? zone + ";" : zone + ";" + look;
}

function drawing(p, zone) {
  if (p.body.startsWith("gorilla:")) {
    if (!p.g) return "";
    const a = [GORILLA, p.g[0], ...p.g.slice(1).map(milli)];
    if (p.gx) { a[0] |= EXTRA; a.push(...p.gx); }
    return a.join(",");
  }
  if (p.r && p.r[0] !== 0 || p.v?.[17] === 1004) return "";
  const a = [0];
  if (p.j) { a[0] |= JET; a.push(p.j, p.f ?? 100); }
  if (p.w) { a[0] |= WEAPON; a.push(p.w); }
  if (p.sg) { a[0] |= SIGNATURE; a.push(p.sg); }
  if (p.r) { a[0] |= REST; a.push(...p.r.slice(1)); }
  else if (p.pet && publicPet(zone, p.pet)) { a[0] |= PET; a.push(...p.pet.map(milli)); }
  if (p.v) {
    a[0] |= VISUAL | (p.v.length === VISUAL_BODY ? 0 : BODY);
    const at = a.push(p.va, 0) - 1;
    for (let i = 0; i < p.v.length; i++) if (p.v[i]) {
      a[at] |= 1 << i;
      a.push(p.v[i]);
    }
  }
  return a[0] ? a.join(",") : "";
}

// Decode into a new allowlist before the regular Room state encoder sees it.
export function readLook(text) {
  if (typeof text !== "string" || text.length > MOST) return null;
  const zone = lookZone(text);
  if (zone !== OUTSIDE) {
    if (!ZONE_NAME.test(zone)) return null;
    text = text.slice(zone.length + 1);
    if (!text) return { zone };
  }
  if (!/^[0-9,-]+$/.test(text)) return null;
  const a = text.split(",").map(Number), mask = a[0];
  if (!a.every(Number.isSafeInteger) || a.join(",") !== text || mask <= 0 || mask >= 512) return null;
  const p = zone === OUTSIDE ? {} : { zone };
  let i = 1;
  if (mask & GORILLA) {
    if (mask & ~(GORILLA | EXTRA)) return null;
    const g = p.g = [a[i++], ...a.slice(i, i + 5).map(units)];
    i += 5;
    if (g[0] < 0 || g[0] > 127 || Math.abs(g[1]) > 20 || Math.abs(g[2]) > 1e6 ||
        Math.abs(g[3]) > 1 || Math.abs(g[4]) > 1 || g[5] < 0 || g[5] > 1) return null;
    if (mask & EXTRA) {
      p.gx = a.slice(i, i + GORILLA_EXTRA.length);
      i += GORILLA_EXTRA.length;
      if (p.gx.some((n, j) => n < GORILLA_EXTRA[j][0] || n > GORILLA_EXTRA[j][1])) return null;
    }
  } else {
    if (mask & EXTRA || mask & BODY && !(mask & VISUAL) || mask & PET && mask & REST) return null;
    if (mask & JET) {
      p.j = a[i++];
      const f = a[i++];
      if (p.j < 1 || p.j > 7 || f < 0 || f > 100) return null;
      if (f < 100) p.f = f;
    }
    if (mask & WEAPON) { p.w = a[i++]; if (p.w < 1 || p.w > 255) return null; }
    if (mask & SIGNATURE) { p.sg = a[i++]; if (p.sg < 1 || p.sg > 255) return null; }
    if (mask & REST) {
      p.r = [0, ...a.slice(i, i + 5)];
      i += 5;
      if (!validRest(p.r)) return null;
    }
    if (mask & PET) {
      const pet = p.pet = a.slice(i, i + 5).map(units);
      i += 5;
      if (!publicPet(zone, pet) || Math.abs(pet[0]) > BOUND_XZ || Math.abs(pet[2]) > BOUND_XZ ||
          pet[1] < BOUND_Y_MIN || pet[1] > BOUND_Y_MAX || Math.abs(pet[3]) > 3.142 || Math.abs(pet[4]) > 1.571) return null;
    }
    if (mask & VISUAL) {
      p.va = a[i++];
      const bits = a[i++], v = p.v = new Array(mask & BODY ? VISUAL_LIMITS.length : VISUAL_BODY);
      if (p.va < 0 || bits < 0 || bits >= 1 << v.length) return null;
      for (let j = 0; j < v.length; j++) v[j] = bits & 1 << j ? a[i++] : 0;
      if (!validVisual(v) || v[17] === 1004) return null;
    }
  }
  return i === a.length ? p : null;
}
