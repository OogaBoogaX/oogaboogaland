// #1486, docs/net-inventory.md. One authenticated source owner per stream, one authorized
// destination group. The ordered membership lives on the reliable control path. Only absolute
// movement goes here. Neither the island Worker nor its clients negotiate this prototype yet.
import { BOUND_XZ, BOUND_Y_MIN, BOUND_Y_MAX, NOWHERE, ZONE_NAME, seenTogether, pokerSuites, poseTier, POSE_HELD } from "./protocol.js";
import { readLook } from "./outside-look.js";

export const MOTION_VERSION = 1, MAX_BODIES = 1000, MAX_OWNERS = 64;
const HEADER = 16, ROW = 21, BASE = 0x80000000;
// v2 is the relay envelope. A v3 frame keeps the v1 rows, then a
// uint32 byte count and one length-prefixed appearance per row.
const APPEARANCE = 3;
export function packetBytes(d, at) {
  if (at + HEADER > d.byteLength) return 0;
  const version = d.getUint8(at), n = d.getUint16(at + 2, true), base = HEADER + n * ROW;
  if (version === MOTION_VERSION) return base;
  if (version !== APPEARANCE || at + base + 4 > d.byteLength) return 0;
  const extra = d.getUint32(at + base, true);
  return extra > n && extra <= 256 * n ? base + 4 + extra : 0;
}
const REPAIR_MS = 250, KEYFRAME_MS = 2000, MAX_REPAIRS = 3;
const positive = n => Number.isSafeInteger(n) && n > 0;
const sequence = n => Number.isSafeInteger(n) && n >= 0;
const validScope = p => p && positive(p.id) && typeof p.zone === "string" && ZONE_NAME.test(p.zone) && p.zone !== NOWHERE
  && typeof p.frame === "string" && p.frame.length > 0 && p.frame.length <= 64
  && (p.suite === null || (p.zone === "emberden-aquarium" && sequence(p.suite?.index)
    && p.suite.index < 6 && positive(p.suite.generation)));
const token = p => typeof p.session === "string" && p.session.length > 0 && p.session.length <= 256;
const validPose = p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Number.isFinite(p.yaw)
  && Math.abs(p.x) <= BOUND_XZ && Math.abs(p.z) <= BOUND_XZ && p.y >= BOUND_Y_MIN && p.y <= BOUND_Y_MAX;

// This is the intersection of a trusted admission list, shared coordinates and the Room's privacy
// rules. A target, voice link or priority hint cannot add an entry. Freeze a new epoch on any change.
export const subscription = (epoch, listener, grants) => {
  if (!positive(epoch) || !validScope(listener) || listener.admitted !== true || !Array.isArray(grants) || grants.length > MAX_BODIES)
    throw new RangeError("Invalid motion subscription");
  const owners = new Map(), ids = new Set();
  for (const p of grants) {
    if (!validScope(p) || p.admitted !== true || p.id === listener.id || p.frame !== listener.frame
        || !seenTogether(listener.zone, p.zone) || !pokerSuites.together(listener, p)) continue;
    if (!positive(p.generation) || !positive(p.owner) || p.owner > MAX_OWNERS || ids.has(p.id))
      throw new RangeError("Invalid motion owner");
    ids.add(p.id);
    let group = owners.get(p.owner);
    if (!group) owners.set(p.owner, group = []);
    group.push({ id: p.id, session: p.session, generation: p.generation, owner: p.owner, zone: p.zone, pokerVoice: p.pokerVoice ?? null });
  }
  for (const group of owners.values()) group.sort((a, b) => a.id - b.id);
  return { epoch, owners, listener: { id: listener.id, zone: listener.zone, pokerVoice: listener.pokerVoice ?? null,
    pokerNear: Array.isArray(listener.pokerNear) ? listener.pokerNear.slice() : listener.pokerNear ?? null } };
};

// Little endian. Signed millimetres over the full Room bounds, and a wrapped heading in half turns.
const coord = (d, i, value) => {
  const mm = Math.round(value * 1000);
  d.setUint16(i, mm, true);
  d.setInt8(i + 2, mm >> 16);
};
const metres = (d, i) => (d.getUint16(i, true) | d.getInt8(i + 2) << 16) / 1000;
const write = (d, at, p) => {
  d.setUint16(at, p.slot, true);
  d.setFloat64(at + 2, p.sequence, true);
  coord(d, at + 10, p.x);
  coord(d, at + 13, p.y);
  coord(d, at + 16, p.z);
  d.setInt16(at + 19, Math.round(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)) * 32767 / Math.PI), true);
};

export const publisher = ({ epoch, owners, listener }, owner) => {
  const group = owners.get(owner);
  if (!group) throw new RangeError("Unsubscribed owner");
  const pending = new Map(), rows = [];
  for (const grant of group) {
    if (!token(grant)) throw new RangeError("Missing private session");
    const p = { ...grant, slot: rows.length, sequence: -1, latest: -1, dirty: false, held: poseTier(listener, grant) === POSE_HELD };
    pending.set(grant.id, p);
    rows.push(p);
  }
  let serial = 0, confirmed = 0, dirty = 0, repairs = 0, due = Infinity, keyframe = 0, force = false, closed = false;
  const close = () => { closed = true; pending.clear(); rows.length = 0; due = Infinity; };
  return {
    close,
    get closed() { return closed; },
    get repairAt() { return due; },
    offer(move) {
      const p = pending.get(move?.id);
      if (!p || p.generation !== move.generation || p.session !== move.session || p.owner !== move.owner || p.zone !== move.zone
          || !sequence(move.sequence) || move.sequence <= p.latest || !validPose(move)) return false;
      if (move.look && (p.zone !== "outside" || typeof move.look !== "string" || move.look.length > 255)) return false;
      p.latest = move.sequence;
      if (p.held && p.x === move.x && p.y === move.y && p.z === move.z) return false;
      if (!p.dirty) dirty++;
      p.dirty = true;
      p.sequence = move.sequence;
      p.look = move.look || "";
      p.x = move.x; p.y = move.y; p.z = move.z; p.yaw = move.yaw;
      return true;
    },
    // Cumulative acknowledgement on the authenticated return path. A lost final delta earns
    // a bounded repair even when no further input arrives. No retained packet backlog.
    ack(reply, now) {
      if (closed || reply?.owner !== owner || reply.epoch !== epoch || !positive(reply.serial)
          || reply.serial <= confirmed || reply.serial > serial) return false;
      confirmed = reply.serial;
      repairs = 0;
      due = serial === confirmed ? Infinity : now + REPAIR_MS;
      return true;
    },
    resync() { force = true; },
    flush(now) {
      const late = now >= due;
      if (closed || (!dirty && !late && !force)) return null;
      if (serial === BASE - 1 || ((late || force) && ++repairs > MAX_REPAIRS)) { close(); return null; }
      const full = !serial || late || force || now >= keyframe;
      let n = dirty;
      if (full) {
        n = 0;
        for (const p of rows) if (p.sequence >= 0) n++;
        keyframe = now + KEYFRAME_MS;
      }
      if (serial === confirmed || late || force) due = now + REPAIR_MS;
      let extra = 0;
      for (const p of rows) if (p.sequence >= 0 && (full || p.dirty)) extra += p.look.length;
      let tail = HEADER + ROW * n;
      const d = new DataView(new ArrayBuffer(tail + (extra ? 4 + n + extra : 0)));
      d.setUint8(0, extra ? APPEARANCE : MOTION_VERSION);
      if (extra) { d.setUint32(tail, n + extra, true); tail += 4; }
      d.setUint8(1, owner);
      d.setUint16(2, n, true);
      d.setFloat64(4, epoch, true);
      d.setUint32(12, ++serial + (full ? BASE : 0), true);
      let i = HEADER;
      for (const p of rows) if (p.sequence >= 0 && (full || p.dirty)) {
        write(d, i, p);
        if (extra) {
          d.setUint8(tail++, p.look.length);
          for (let j = 0; j < p.look.length; j++) d.setUint8(tail++, p.look.charCodeAt(j));
        }
        i += ROW;
        p.dirty = false;
      }
      force = false;
      dirty = 0;
      return d.buffer;
    }
  };
};

// One receiver per source. The owner comes from the authenticated channel, never from a packet.
// Validate into scratch first. A bad last row must not partially commit any earlier row.
export const receiver = ({ epoch, owners }, owner) => {
  const group = owners.get(owner);
  if (!group) throw new RangeError("Unsubscribed owner");
  const rows = group.map(({ id, owner, generation, zone, pokerVoice }) =>
    ({ id, owner, generation, zone, pokerVoice, sequence: -1 }));
  const scratch = group.map(() => ({})), changed = [];
  let last = 0, gap = false, closed = false;
  return {
    rows, changed,
    // A replacement authenticated socket starts at a full baseline. Preserve the last
    // accepted pose sequence in each slot even if the remote sender lost its batch serial.
    restart() { last = 0; gap = true; },
    close() { closed = true; rows.length = scratch.length = changed.length = 0; },
    receive(buffer) {
      changed.length = 0;
      if (closed || !(buffer instanceof ArrayBuffer) || buffer.byteLength < HEADER) return null;
      const d = new DataView(buffer), n = d.getUint16(2, true);
      if (d.getUint8(1) !== owner || d.getFloat64(4, true) !== epoch
          || n > rows.length || buffer.byteLength !== packetBytes(d, 0)) return null;
      let tail = d.getUint8(0) === APPEARANCE ? HEADER + n * ROW + 4 : 0;
      const counter = d.getUint32(12, true), full = counter >= BASE, serial = counter & (BASE - 1);
      if (serial <= last) return null;
      if (!full && (!last || gap || serial !== last + 1)) {
        gap = true;
        return { baseline: true, epoch, owner };
      }
      let prior = -1;
      for (let i = 0, at = HEADER; i < n; i++, at += ROW) {
        const slot = d.getUint16(at, true);
        if (slot <= prior || slot >= rows.length) return null;
        prior = slot;
        const p = scratch[i], was = rows[slot];
        p.slot = slot;
        p.sequence = d.getFloat64(at + 2, true);
        p.x = metres(d, at + 10); p.y = metres(d, at + 13); p.z = metres(d, at + 16);
        p.yaw = d.getInt16(at + 19, true) * Math.PI / 32767;
        p.look = "";
        if (tail) {
          if (tail >= buffer.byteLength) return null;
          const length = d.getUint8(tail++);
          if (tail + length > buffer.byteLength) return null;
          if (length) {
            p.look = String.fromCharCode(...new Uint8Array(buffer, tail, length));
            if (was.zone !== "outside" || !readLook(p.look)) return null;
          }
          tail += length;
        }
        if (!validPose(p) || Math.abs(p.yaw) > Math.PI || !sequence(p.sequence) || p.sequence < was.sequence) return null;
        if (p.sequence === was.sequence && (!full || p.x !== was.x || p.y !== was.y || p.z !== was.z ||
            p.yaw !== was.yaw || p.look !== (was.look || ""))) return null;
      }
      if (tail && tail !== buffer.byteLength) return null;
      if (full) {
        let j = 0;
        for (let i = 0; i < rows.length; i++) {
          if (j < n && scratch[j].slot === i) j++;
          else if (rows[i].sequence >= 0) return null;
        }
      }
      for (let i = 0; i < n; i++) {
        const p = scratch[i], dest = rows[p.slot];
        if (dest.sequence !== p.sequence) changed.push(dest);
        dest.sequence = p.sequence;
        if (p.look || dest.look) dest.look = p.look;
        dest.x = p.x; dest.y = p.y; dest.z = p.z; dest.yaw = p.yaw;
      }
      gap = false;
      last = serial;
      return { epoch, owner, serial };
    }
  };
};
