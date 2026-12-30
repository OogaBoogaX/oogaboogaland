// One production study or an explicit loopback preview. Media is transient and
// delivered on the existing island socket. Never keep it in an attachment.
import { visibleRevisions } from "./appearance-revisions.js";
import { editing } from "./bedroom-layouts.js";
import { insideBedroom } from "./main-room.js";
import { relayScreenFrame } from "./screen-share.js";
export { VIDEO, AUDIO } from "./screen-share.js";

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

// The production grant belongs to both the account and the door. Moving
// the claim, replacing the owner or leaving HQ turns it off.
const hq2 = env => env.ENVIRONMENT === "production" && env.BEDROOM_HQ2_MEDIA === "1" && editing(env);
export const laptopEnabled = env => hq2(env) || pilot(env, env.BEDROOM_LAPTOP_OWNER);
export const canHost = (env, id, key) => pilot(env, id) ||
  hq2(env) && id === 95375789 && key === "10.915214,-7,20.528532";
export const mediaDesk = (env, id, key, layout) => canHost(env, id, key) &&
  layout?.furniture === "writing-desk" && (env.ENVIRONMENT === "local" || layout.study === true);

// Check the live publication, including moderation, before starting or
// replacing a source. No database read on a frame or movement update.
const published = async (env, id, key) => {
  const db = env.DB;
  const row = await db.prepare(`SELECT 'room' AS kind, m.room_key AS subject, m.layout, o.token
    FROM main_room_claims m JOIN character_repos r USING(player_id, repo_id)
    JOIN appearance_owners o USING(player_id) JOIN players p ON p.id = m.player_id
    WHERE m.player_id = ?1 AND m.room_key = ?2 AND m.layout IS NOT NULL AND p.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?2)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?1)`).bind(id, key).first();
  if (!row || !mediaDesk(env, id, key, JSON.parse(row.layout))) return false;
  const [check] = await visibleRevisions(db, [row]);
  return !check.revoked && check.revision;
};

// Switching to the capture source clears inHub. Publishing still requires
// the same live player, accepted HQ pose and watch lease. The host can
// walk away, but must still have admission when inside the study.
// Vacant bunks report a bed ID in the pose alone. ID zero is a hammock.
const present = (room, p) => !p.held && !!p.body &&
  !p.cabinet && !p.bedroomPending && room.players.get(p.id) === p;
const live = (room, p) => present(room, p) && p.bedroomPose;
const inHQ = p => p.zone === "hq" || p.zone === "hq-basement";
const owns = (room, p, r, crossing = false) => r && r.owner === p.id && inHQ(p) && present(room, p) &&
  (p.bedroomPose || crossing) && (p.bedroom === r || !insideBedroom(r.key, p)) &&
  !p.r?.[0] && !(p.interior?.i >= 20) && canHost(room.env, p.id, r.key);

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

const eligible = (room, q, source, now) => q.watchKey === source.gate.key && q.watchUntil >= now ?
  audience(room, q, source.gate, source.msg.audio) : 0;

// Recheck live admission even between audience updates.
const receives = (room, q, source, audio, now) => {
  const required = audio ? 1 : 2;
  return q !== source.host && q.laptopSource === source &&
    q.laptopLevel >= required && eligible(room, q, source, now) >= required;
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
    if (!r || !canHost(room.env, r.owner, key)) return;
    if (msg.op === "watch") {
      if (p.laptopWatchAt > Date.now()) return;
      p.laptopWatchAt = Date.now() + 350;
      p.watchKey = key;
      p.watchUntil = Date.now() + 12000;
      this.sync(p);
      return;
    }
    if (msg.op === "stop") {
      if (this.source?.host === p && this.source.gate === r || owns(room, p, r)) this.stop();
      return;
    }
    if (!owns(room, p, r) || msg.op === "youtube" && room.env.ENVIRONMENT !== "local") return;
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
    const revision = await published(room.env, p.id, r.key).catch(() => false);
    if (request !== this.serial) return;
    if (!revision || r !== room.bedrooms.rooms.get(r.key) || !owns(room, p, r) || p.watchKey !== r.key || p.watchUntil < Date.now()) {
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

  zone(p) {
    if (!p.watchKey || !canHost(this.room.env, p.id, p.watchKey)) return;
    if (!inHQ(p)) {
      // Cancel an outstanding publication read even if the player returns
      // before it finishes.
      if (this.source?.host === p) this.stop();
      else ++this.serial;
    } else if (this.source?.host === p) {
      // A floor change clears bedroomPose until the next position. Retain
      // only the existing session, at most through its current watch.
      this.source.crossingUntil ??= p.watchUntil;
    }
  }

  sync(reply) {
    const room = this.room, now = Date.now(), source = this.source;
    if (source) {
      const { host, gate, revision } = source;
      if (host.bedroomPose) source.crossingUntil = null;
      if (gate !== room.bedrooms.rooms.get(gate.key) || !owns(room, host, gate, source.crossingUntil >= now) ||
          host.watchUntil < now || host.watchKey !== gate.key) return this.stop();
      if (now >= this.verifyAt) {
        this.verifyAt = now + 5000;
        published(room.env, host.id, gate.key).catch(() => false).then(current => {
          if (this.source === source && current !== revision) this.stop();
        });
      }
    }
    // The idle desktop can be projected before a tab or link is chosen.
    const media = source?.msg.op === "project" ? null : source?.msg;
    const limited = media?.op === "tab" && room.env.ENVIRONMENT === "production";
    let viewers = 0, listeners = 0;
    // Reserve existing places before considering arrivals. A change of
    // audience (crossing the doorway) needs a place on the new side.
    if (limited) for (const q of room.players.values()) {
      if (q.laptopSource !== source || q.laptopLevel !== eligible(room, q, source, now)) continue;
      if (q.laptopLevel === 2) viewers++;
      if (q.laptopLevel === 1) listeners++;
    }
    for (const q of room.players.values()) {
      if (!q.watchKey || q === source?.host) continue;
      const r = room.bedrooms.rooms.get(q.watchKey);
      let level = source ? eligible(room, q, source, now) : 0;
      const reserved = limited && q.laptopSource === source && q.laptopLevel === level;
      const waiting = limited && !reserved && level === 2 && viewers >= 4;
      if (!reserved) {
        if (waiting || limited && level === 1 && listeners >= 4) level = 0;
        if (level === 2) viewers++;
        if (level === 1) listeners++;
      }
      const owner = !!owns(room, q, r);
      const projecting = !!(level && source.projecting);
      if (reply === q || q.laptopWaiting !== waiting || q.laptopProjecting !== projecting ||
          q.laptopLevel !== level || q.laptopOwner !== owner || q.laptopSource !== (level ? source : null)) {
        q.laptopWaiting = waiting;
        q.laptopProjecting = projecting;
        q.laptopLevel = level;
        q.laptopSource = level ? source : null;
        q.laptopOwner = owner;
        if (!q.held) room.send(q.ws, { t: "laptop", key: q.watchKey, owner, level, projecting,
          ...(level ? { at: source.at, media } : waiting ? { waiting } : {}) });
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
    relayScreenFrame(room, this, s, data, magic, now, receives);
  }

  leave(p) {
    if (p.watchKey && canHost(this.room.env, p.id, p.watchKey)) ++this.serial;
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
