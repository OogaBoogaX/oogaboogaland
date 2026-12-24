// A single, explicitly enabled loopback preview. Media is transient and
// delivered on the existing island socket. Never keep it in an attachment.
import { visibleRevisions } from "./appearance-revisions.js";
import { editing } from "./bedroom-layouts.js";
import { insideBedroom } from "./main-room.js";

export const VIDEO = 0x31564c42, AUDIO = 0x31414c42;
export const parseLaptop = msg => {
  const { op, key, id, start } = msg;
  if (typeof key !== "string" || !key.length || key.length > 48) return null;
  if (op === "youtube" && typeof id === "string" && /^[\w-]{11}$/.test(id) &&
      Number.isInteger(start) && start >= 0 && start <= 604800) return { t: "laptop", op, key, id, start };
  if (op === "project" && typeof msg.on === "boolean") return { t: "laptop", op, key, on: msg.on };
  if (op === "tab" && typeof msg.audio === "boolean") return { t: "laptop", op, key, audio: msg.audio };
  if (op === "watch" || op === "leave" || op === "stop") return { t: "laptop", op, key };
  return null;
};

export const pilot = (env, id) => env.ENVIRONMENT === "local" && editing(env) &&
  !!id && String(id) === env.BEDROOM_LAPTOP_OWNER;

// Check the live publication, including moderation, before starting or
// replacing a source. No database read on a frame or movement update.
const published = async (db, id, key) => {
  const row = await db.prepare(`SELECT 'room' AS kind, m.room_key AS subject, m.layout, o.token
    FROM main_room_claims m JOIN character_repos r USING(player_id, repo_id)
    JOIN appearance_owners o USING(player_id) JOIN players p ON p.id = m.player_id
    WHERE m.player_id = ?1 AND m.room_key = ?2 AND m.layout IS NOT NULL AND p.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?2)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?1)`).bind(id, key).first();
  if (!row || JSON.parse(row.layout).furniture !== "writing-desk") return false;
  const [check] = await visibleRevisions(db, [row]);
  return !check.revoked && check.revision;
};

// Switching to the capture source clears inHub. Publishing still requires
// the same live player, bedroom admission, accepted pose and watch lease.
const present = (room, p) => !p.held && !!p.body &&
  !p.cabinet && !p.bedroomPending && room.players.get(p.id) === p;
const live = (room, p) => present(room, p) && p.bedroomPose;
const owns = (room, p, r) => r && r.owner === p.id && p.bedroom === r && live(room, p) &&
  !(p.interior?.key === r.key && p.interior.i >= 20) && insideBedroom(r.key, p) && pilot(room.env, p.id);

// Each opening carries audio only on its own side. Outside the glass a
// jetpack rider can leave the HQ zone. Require a fresh accepted outdoor pose.
const audience = (room, p, r, audio) => {
  if (!p.inHub || !present(room, p) || p.bedroom && p.bedroom !== r) return 0;
  const here = p.zone === r.zone && p.bedroomPose;
  const along = p.x * r.sin - p.z * r.cos;
  if (here && p.bedroom === r && insideBedroom(r.key, p)) {
    // The rectangular bedroom boundary includes the inner vestibule.
    if (!r.inner || along >= r.inner) return 2;
    return audio && (r.audible & 4) ? 1 : 0;
  }
  if (!audio || p.y < r.floor || p.y >= r.floor + 4.25) return 0;
  const across = p.x * r.cos + p.z * r.sin;
  if (along >= r.back) {
    const outdoor = p.outsidePose && (p.zone === "outside" || p.zone === "between");
    return !p.bedroom && (here || outdoor) && r.window && (r.audible & 2) &&
      Math.hypot(along - r.back, across) < 8 ? 1 : 0;
  }
  if (!here || r.inner && !(r.audible & 4)) return 0;
  // An admitted listener in the entrance passage is still inside the outer door.
  if (p.bedroom === r) return along >= r.door && along <= r.radius - 4.5 ? 1 : 0;
  if (along > r.door || !(r.audible & 1)) return 0;
  return Math.hypot(r.door - along, across) < 8 ? 1 : 0;
};

export class BedroomLaptop {
  constructor(room) {
    this.room = room;
    this.source = null;
    this.serial = 0;
  }

  command(p, msg) {
    const room = this.room, key = msg.key;
    if (msg.op === "leave") return this.leave(p);
    const r = room.bedrooms?.rooms.get(key);
    if (!r || !pilot(room.env, r.owner)) return;
    if (msg.op === "watch") {
      if (p.laptopWatchAt > Date.now()) return;
      p.laptopWatchAt = Date.now() + 350;
      p.watchKey = key;
      p.watchUntil = Date.now() + 12000;
      this.sync(p);
      return;
    }
    if (!owns(room, p, r)) return;
    if (msg.op === "stop") { this.stop(); return; }
    if (p.watchKey !== key || p.watchUntil < Date.now()) return;
    if (msg.op === "project") {
      if (p.laptopProjectAt > Date.now()) return;
      p.laptopProjectAt = Date.now() + 300;
      if (this.source?.host === p) {
        if (!msg.on && this.source.msg.op === "project") return this.stop();
        this.source.projecting = msg.on;
        this.sync(p);
        return;
      }
      if (!msg.on) return;
    } else {
      if (p.laptopStartAt > Date.now()) return;
      p.laptopStartAt = Date.now() + 500;
    }
    const request = ++this.serial;
    return this.start(p, r, msg, request);
  }

  async start(p, r, msg, request) {
    const room = this.room;
    const revision = await published(room.env.DB, p.id, r.key).catch(() => false);
    if (request !== this.serial) return;
    if (!revision || r !== room.bedrooms.rooms.get(r.key) || !owns(room, p, r) || p.watchKey !== r.key) {
      if (live(room, p)) room.send(p.ws, { t: "laptop", key: r.key, error: true });
      return;
    }
    const projecting = msg.op === "project" || this.source?.host === p && this.source.projecting;
    this.source = { host: p, gate: r, revision, at: Date.now(), msg, projecting };
    this.nextPicture = this.nextSound = 0;
    this.verifyAt = Date.now() + 5000;
    this.timer ||= setInterval(() => this.sync(), 250);
    this.sync();
  }

  sync(reply) {
    const room = this.room, now = Date.now(), source = this.source;
    if (source) {
      const { host, gate, revision } = source;
      if (gate !== room.bedrooms.rooms.get(gate.key) || !owns(room, host, gate) ||
          host.watchUntil < now || host.watchKey !== gate.key) return this.stop();
      if (now >= this.verifyAt) {
        this.verifyAt = now + 5000;
        published(room.env.DB, host.id, gate.key).catch(() => false).then(current => {
          if (this.source === source && current !== revision) this.stop();
        });
      }
    }
    // The idle desktop can be projected before a tab or link is chosen.
    const media = source?.msg.op === "project" ? null : source?.msg;
    let viewers = 0, listeners = 0;
    for (const q of room.players.values()) {
      if (!q.watchKey || q === source?.host) continue;
      const r = room.bedrooms.rooms.get(q.watchKey);
      const level = source && source.gate === r && q.watchUntil >= now ?
        audience(room, q, r, source.msg.audio) : 0;
      if (level === 2) viewers++;
      if (level === 1) listeners++;
      const owner = !!owns(room, q, r);
      const projecting = !!(level && source.projecting);
      if (reply === q || q.laptopProjecting !== projecting || q.laptopLevel !== level || q.laptopOwner !== owner || q.laptopSource !== (level ? source : null)) {
        q.laptopProjecting = projecting;
        q.laptopLevel = level;
        q.laptopSource = level ? source : null;
        q.laptopOwner = owner;
        if (!q.held) room.send(q.ws, { t: "laptop", key: q.watchKey, owner, level, projecting,
          ...(level ? { at: source.at, media } : {}) });
      }
      if (q.watchUntil < now) q.watchKey = null;
    }
    if (source && (reply === source.host || viewers !== source.viewers || listeners !== source.listeners)) {
      source.viewers = viewers; source.listeners = listeners;
      room.send(source.host.ws, { t: "laptop", key: source.gate.key, level: 2, owner: true,
        viewers, listeners, at: source.at, media, projecting: source.projecting });
    }
  }

  frame(p, data, magic) {
    const s = this.source, room = this.room, now = Date.now();
    if (!s || s.host !== p || s.msg.op !== "tab" || s.gate !== room.bedrooms.rooms.get(s.gate.key) ||
        !owns(room, p, s.gate) || p.watchUntil < now) return;
    const audio = magic === AUDIO;
    if (audio) {
      if (!s.msg.audio || data.byteLength !== 16388 || now < this.nextSound) return;
      this.nextSound = now + 42;
    } else {
      if (data.byteLength < 24 || data.byteLength > 49152 || now < this.nextPicture) return;
      this.nextPicture = now + 80;
    }
    for (const q of room.players.values()) {
      if (q === p || q.laptopSource !== s || q.watchUntil < now || q.watchKey !== s.gate.key) continue;
      const required = audio ? 1 : 2;
      if (q.laptopLevel >= required && audience(room, q, s.gate, audio) >= required) room.send(q.ws, data);
    }
  }

  leave(p) {
    if (p.watchKey && pilot(this.room.env, p.id)) ++this.serial;
    p.watchKey = p.laptopSource = null;
    if (this.source?.host === p) this.stop();
  }

  stop() {
    ++this.serial;
    const host = this.source?.host;
    this.source = null;
    clearInterval(this.timer);
    this.timer = null;
    if (host) this.sync(host);
  }
}
