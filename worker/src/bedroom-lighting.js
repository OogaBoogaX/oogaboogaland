// The island resolves the active layout and checks the player's admitted
// position. Nothing on the wire picks a saved slot or supplies a permission.
import { lighting as enabled } from "./bedroom-features.js";
import "../../src/js/bedroom-design.js";
import { revisionOf } from "./appearance-revisions.js";

const rules = globalThis.BL.bedroomDesign;
const all = rules.mask(rules.MAX_LIGHTS);
const standard = rules.anchors(7.5, 9);
// A lost claim reserves the old slots until the owner selects a design at
// the new door. An ordinary move or swap leaves the library active.
const installed = "coalesce(json_extract(d.designs, '$.retained'), 0) = 0";
export { enabled };

// A fresh layout starts with the supply and individual rockers on.
export const readLighting = async (db, owner, slot) => await db.prepare(
  "SELECT bits, version FROM bedroom_lighting WHERE owner = ? AND slot = ?"
).bind(owner, slot).first() || { bits: all, version: 0 };

// Pin the room owner and guest grant again at the write. The Stage 1 view excludes held doors.
// A stale version, lost permission or changed room returns null. Refresh before another command.
export const writeLighting = async (db, room, actor, reachable, command) => {
  const { owner, key, slot, design } = room;
  const { id, guest } = actor;
  if (!rules.valid(design) || !design.lights || !Number.isInteger(slot) || slot < 0 || slot > 2
    || !command || command.index !== reachable || typeof command.on !== "boolean"
    || !Number.isSafeInteger(command.version) || command.version < 0
    || !rules.permitted(command.index, design.lights.length, id === owner, guest)) return null;
  const bit = 1 << command.index;
  const statement = db.prepare(`INSERT INTO bedroom_lighting (owner, slot, bits, version)
    SELECT b.player_id, ?2, (COALESCE(l.bits, ?3) & ~?4) | ?5, ?6 + 1
    FROM bedroom_owners b
    JOIN players p ON p.id = b.player_id
    JOIN players a ON a.id = ?7
    JOIN main_room_claims m ON m.player_id = b.player_id AND m.room_key = b.room_key
    JOIN appearance_owners o ON o.player_id = b.player_id
    LEFT JOIN bedroom_layouts d ON d.player_id = b.player_id
    LEFT JOIN bedroom_lighting l ON l.owner = b.player_id AND l.slot = ?2
    WHERE b.player_id = ?1 AND b.room_key = ?8
      AND d.version IS ?9 AND ${installed} AND coalesce(json_extract(d.designs, '$.active'), 0) = ?2
      AND m.layout = ?10 AND o.token = ?11
      AND NOT EXISTS (SELECT 1 FROM appearance_quarantine WHERE revision = ?12)
      AND COALESCE(l.version, 0) = ?6
      AND p.last_login_at > 0 AND p.banned_at IS NULL AND a.last_login_at > 0 AND a.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id IN (p.id, a.id))
      AND (a.id = b.player_id OR (?4 > 1
        AND EXISTS (SELECT 1 FROM bedroom_guests WHERE owner = b.player_id AND guest = a.id)
        AND NOT EXISTS (SELECT 1 FROM bedroom_privacy
          WHERE player_id = b.player_id AND dnd = 1 AND suspend = 1)))
    ON CONFLICT(owner, slot) DO UPDATE SET bits = excluded.bits, version = excluded.version
    RETURNING bits, version`);
  return statement.bind(owner, slot, all, bit, command.on ? bit : 0, command.version, id, key,
    room.library, room.layout, room.token, room.revision).first();
};

// The socket identifies a view by public revision and a local request number.
// The private library version distinguishes two identical layouts, even after
// compaction or a restore that resets a switch version to zero.
const snapshot = async (db, key, revision, id) => {
  const row = await db.prepare(`SELECT b.player_id AS owner, m.layout, o.token, d.version AS library,
    coalesce(json_extract(d.designs, '$.active'), 0) AS slot,
    EXISTS (SELECT 1 FROM bedroom_guests WHERE owner = b.player_id AND guest = ?1)
      AND NOT EXISTS (SELECT 1 FROM bedroom_privacy WHERE player_id = b.player_id AND dnd AND suspend) AS guest,
    coalesce(l.bits, ?2) AS bits, coalesce(l.version, 0) AS version
    FROM bedroom_owners b JOIN main_room_claims m USING(player_id, room_key)
    JOIN appearance_owners o USING(player_id)
    LEFT JOIN bedroom_layouts d ON d.player_id = b.player_id
    LEFT JOIN bedroom_lighting l ON l.owner = b.player_id AND l.slot = coalesce(json_extract(d.designs, '$.active'), 0)
    WHERE b.room_key = ?3 AND m.layout IS NOT NULL AND ${installed}
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id IN (?1, b.player_id))
      AND NOT EXISTS (SELECT 1 FROM appearance_quarantine WHERE revision = ?4)`)
    .bind(id, all, key, revision).first();
  if (!row || revision !== await revisionOf({ kind: "room", subject: key, token: row.token, layout: row.layout })) return null;
  const design = JSON.parse(row.layout).architecture;
  if (!rules.valid(design) || !design.lights) return null;
  return { ...row, design, key, revision };
};

const near = (p, r) => r && p.bedroomPose && p.visible && p.inHub && !p.held && !p.cabinet &&
  p.body && !p.body.startsWith("gorilla:") && p.zone === r.zone && p.y >= r.floor && p.y < r.floor + 4.25 &&
  Math.abs(p.x * r.cos + p.z * r.sin) < 5 && Math.abs(p.x * r.sin - p.z * r.cos - r.radius) < 12;
const reach = (p, r, design, index) => {
  if (p.bedroom !== r || index > design.lights.length) return false;
  const along = p.x * r.sin - p.z * r.cos - r.radius;
  const depth = design.partition ? rules.setback(9, r.radius, r.door) : 0;
  if (depth && along < -depth) return false;
  const anchors = depth ? rules.anchors(7.5, 9, depth) : standard;
  const [x, z, , height = 1.26] = anchors[index ? design.lights[index - 1].switch : design.master];
  return Math.hypot(-p.x * r.cos - p.z * r.sin - x, along - z, p.y - r.floor + 1.1 - height) <= 1.45;
};
export const refresh = (room, key, replacing = false) => {
  for (const p of room.players.values()) if (p.lighting && (!key || p.lighting.key === key)) {
    room.send(p.ws, { t: "lighting", watch: p.lighting.watch, reset: true, replacing });
    p.lighting = null;
    p.nextLightRead = 0;
  }
};

export const command = async (room, p, msg) => {
  if (!enabled(room.env) || !room.bedrooms || p !== room.players.get(p.id)) return;
  const { watch, index } = msg, now = Date.now();
  const reject = () => room.send(p.ws, { t: "lighting", watch, denied: true });
  const read = index === undefined;
  const key = read ? msg.key : p.lighting?.key;
  const r = room.bedrooms.rooms.get(key);
  if (!near(p, r)) return reject();
  if (read) {
    if (p.nextLightRead > now) return reject();
    p.nextLightRead = now + 500;
    const pending = p.lighting = { watch, key };
    const row = await snapshot(room.env.DB, key, msg.revision, p.id);
    if (pending !== p.lighting || p !== room.players.get(p.id)) return;
    if (!row || row.owner !== r.owner || !near(p, r) || room.bedrooms.rooms.get(key) !== r) return reject();
    pending.row = row;
    const master = row.owner === p.id;
    return room.send(p.ws, { t: "lighting", watch, master, operate: master || !!row.guest,
      bits: row.bits, version: row.version });
  }
  const row = p.lighting.row;
  if (p.nextLight > now || !row || watch !== p.lighting.watch || row.owner !== r.owner ||
      !reach(p, r, row.design, index)) return reject();
  p.nextLight = now + 150;
  const result = await writeLighting(room.env.DB, row, { id: p.id, guest: row.guest }, index, msg);
  if (!result) return reject();
  for (const peer of room.players.values()) {
    const subscription = peer.lighting;
    if (subscription?.key !== key || !near(peer, r)) continue;
    const other = subscription.row;
    if (!other) {
      // A read started before this commit may still return the old bits.
      peer.lighting = null;
      room.send(peer.ws, { t: "lighting", watch: subscription.watch, reset: true });
    } else if (other.revision === row.revision && other.library === row.library && other.slot === row.slot) {
      room.send(peer.ws, { t: "lighting", watch: subscription.watch, index, ...result });
    }
  }
};
