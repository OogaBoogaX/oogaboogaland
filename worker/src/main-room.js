// Personal room claims, transfers and decor. The island owns the door, floor plan, lighting
// budget, collision, beds and every anchor. No locations or assets in JSON.
import { bedroomHost, privacy as bedroomPrivacy } from "./bedroom-features.js";
import "../../src/js/bedroom-design.js";
import "../../src/js/room-placement.js";
import { revisionOf } from "./appearance-revisions.js";
import { contributorRows, oogatron, readContributorSnapshot } from "./contributor-policy.js";

export const MAIN_ROOM_PATH = "main-room/room.json", MAIN_ROOM_BYTES = 2048;
const invalid = detail => Object.assign(new Error(MAIN_ROOM_PATH + ": " + detail), { refusal: true });
const choices = {
  palette: ["cedar", "lagoon", "midnight"],
  lighting: ["amber", "ice", "off"],
  furniture: ["writing-desk", "console", "none"],
  art: ["orchard", "mountains", "none"],
  rug: ["diamond", "stripe", "none"]
};
const shelf = ["books", "apple", "plant", "none"];
export const parseMainRoom = text => {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAIN_ROOM_BYTES) throw invalid("expected up to 2 KiB of JSON");
  let room;
  try { room = JSON.parse(text); } catch { throw invalid("invalid JSON"); }
  if (room?.format === 1 && roomKeys.includes(room.room) && Object.keys(room).length === 2) return room;
  if (!room || room.format !== 1 || !roomKeys.includes(room.room) || Object.keys(room).length !== 9) throw invalid("expected format 1, an eligible room key and only the supported settings");
  for (const [slot, allowed] of Object.entries(choices))
    if (!allowed.includes(room[slot])) throw invalid("check " + slot);
  if (!Array.isArray(room.shelf) || room.shelf.length !== 3 || room.shelf.some(piece => !shelf.includes(piece)))
    throw invalid("choose three shelf items");
  if (typeof room.welcome !== "string" || !/^[A-Za-z0-9 .!'-]{1,32}$/.test(room.welcome) || room.welcome.trim() !== room.welcome)
    throw invalid("use 1 to 32 plain characters for the welcome sign");
  return room;
};

// Permanent terrain keys. Every personal bedroom participates in the same
// assignment, publication and validation path, regardless of its original owner.
// Keep each key beside its bearing in terrain.js order. Legacy coordinates name doors.
const bedrooms = new Map();
const tier = (zone, floor, radius, doors) => {
  for (const [key, bearing] of doors) {
    const a = bearing * Math.PI / 180;
    bedrooms.set(key, { zone, floor, radius, sin: Math.sin(a), cos: Math.cos(a) });
  }
};
tier("hq", -12.5, 33, [
  ["10.915214,-7,20.528532", 90.97], ["5.624684,-7,22.559376", 163.25], ["-10.915214,-7,20.528532", -163.25],
  ["-16.371673,-7,-14.043533", -41.35], ["16.371673,-7,-14.043533", 41.35], ["HQ-11", -90.97],
  ["HQ-12", 8.27], ["HQ-13", -8.27], ["HQ-14", 24.81], ["HQ-15", -24.81],
  ["HQ-18", 57.89], ["HQ-19", -57.89], ["HQ-20", 74.43], ["HQ-21", -74.43]
]);
tier("hq", -7, 36.75, [
  ["HQ-22", 23.04], ["HQ-23", -23.04], ["HQ-24", 37.68], ["HQ-25", -37.68], ["HQ-28", 52.32], ["HQ-29", -52.32],
  ["HQ-30", 66.96], ["HQ-31", -66.96], ["HQ-32", 164.5], ["HQ-33", -164.5], ["HQ-34", 180]
]);
tier("hq-basement", -18, 28, [
  ["-13.7888,-12.5,-11.570177", -52.25], ["-9,-12.5,-15.588457", -31.25], ["-3.125667,-12.5,-17.72654", -10.25],
  ["3.125667,-12.5,-17.72654", 10.25], ["9,-12.5,-15.588457", 31.25], ["13.7888,-12.5,-11.570177", 52.25]
]);
tier("hq-basement", -23.5, 21, [
  ["3.434562,-12.5,17.669289", 90], ["-10.065472,-12.5,14.922676", -90],
  ["B1-10", 14.25], ["B1-11", -14.25], ["B1-12", 42.75], ["B1-13", -42.75]
]);
tier("hq-basement", -18, 28, [["B1-16", 169.95], ["B1-17", -169.95]]);
// Append the former fixed interiors: existing roomKeys order and stable bed
// IDs must not shift. Their ownership is now represented by normal claims.
tier("hq", -12.5, 33, [["0,-7,23.25", 180]]);
tier("hq-basement", -23.5, 21, [
  ["10.065472,-12.5,14.922676", 165.75], ["-3.434562,-12.5,17.669289", -165.75]
]);
export const roomKeys = [...bedrooms.keys()];
const boundaries = bedrooms;
// A connecting page has no door permissions until the HQ authority replies.
export const closedBedroomGates = [...boundaries.keys()].map(key => [key, 0, false, false, false]);
export const bedroomBoundary = key => boundaries.get(key);
export const bedroomFrame = key => bedrooms.get(key);
// A bed reservation or the corridor outside the door grants no room presence.
export const insideBedroom = (key, p) => {
  const room = bedroomBoundary(key);
  return !!room && p.zone === room.zone && p.y >= room.floor && p.y < room.floor + 4.25
    && Math.abs(p.x * room.sin - p.z * room.cos - room.radius) < 4.5
    && Math.abs(p.x * room.cos + p.z * room.sin) < 3.75;
};
export const nearBedroomDoor = (key, p, hearing = false) => {
  const room = bedroomBoundary(key);
  if (!room || !p?.body || p.held || !p.inHub || p.zone !== room.zone || Math.abs(p.y - room.floor) > 1.5) return false;
  const radius = room.zone === "hq" ? 24.75 : 16.25;
  const along = p.x * room.sin - p.z * room.cos - radius, across = p.x * room.cos + p.z * room.sin;
  return hearing ? along * along + across * across < 100 || insideBedroom(key, p) :
    along >= -2.5 && along <= 0.8 && Math.abs(across) < 1.8;
};
// Stage 2 owns the admission snapshot. Wait for its input gate before
// acknowledging a write. The standalone access preview has no door service.
export const refreshBedroomAccess = async env => {
  if (!bedroomPrivacy(env)) return;
  const host = bedroomHost(env);
  const refresh = env.ROOM.getByName(host).refreshBedrooms();
  // Old sockets still use the original island's doors while the split drains.
  if (env.MOVEMENT_HOST === "drain" && host === "island-hq")
    await Promise.all([refresh, env.ROOM.getByName("island").refreshBedrooms()]);
  else await refresh;
};
const day = 86400, inactive = 30 * day;
const keys = JSON.stringify(roomKeys);
const full = "(SELECT count(*) FROM (SELECT room_key FROM main_room_claims UNION SELECT room_key FROM bedroom_legacy) WHERE room_key IN (SELECT value FROM json_each('" + keys + "'))) = " + roomKeys.length;
// A file-only owner may never sign in. Start their inactivity clock at
// first publication until a visit or team contribution is more recent.
const latest = "max(coalesce(nullif(p.last_login_at, 0), p.created_at), coalesce(p.last_seen_at, 0))";

// Only at capacity. Use a fresh organization-wide snapshot, including
// contributors who have no bundled Ooga. Unknown activity protects the room.
const snapshots = new WeakMap();
const activity = async (env, writing) => {
  const cached = snapshots.get(env);
  if (!writing && cached?.until > Date.now()) return cached.seen;
  const via = oogatron(env);
  if (!via) return null;
  try {
    const snapshot = await readContributorSnapshot(via);
    const rows = contributorRows(snapshot);
    if (!snapshot.contributors.length || !rows.length || Date.now() - Date.parse(snapshot.meta.generated_at) > 3600000) return null;
    const seen = new Map(rows.map(row => [row.handle, row.lastCommit]));
    const normalized = globalThis.BL.contributorIdentities.normalizeStats(snapshot);
    for (const scope of [normalized, ...(normalized.repos || [])]) for (const row of scope.contributors || []) {
      const login = row.login.toLowerCase(), stamp = Date.parse(row.last_seen_at);
      if (!Number.isFinite(stamp)) return null;
      seen.set(login, Math.max(seen.get(login) || 0, stamp / 1000));
    }
    snapshots.set(env, { seen, until: Date.now() + 60000 });
    return seen;
  } catch { return null; }
};

export const inactiveRooms = async (env, key = null, actor = null) => {
  const now = Math.floor(Date.now() / 1000);
  const { results } = await env.DB.prepare(`SELECT m.room_key, p.id, p.login, ${latest} AS seen
    FROM main_room_claims m JOIN players p ON p.id = m.player_id
    WHERE (?1 IS NULL OR m.room_key = ?1) AND p.id <> ?2 AND p.banned_at IS NULL
      AND ${latest} > 0 AND ${latest} < ?3 AND ${full}
      AND NOT EXISTS (SELECT 1 FROM bedroom_assignment_protection WHERE player_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key AND expires_at > unixepoch())`)
    .bind(key, actor || -1, now - inactive).all();
  const available = new Map();
  if (!results.length) return available;
  const seen = await activity(env, !!key);
  if (!seen) return available;
  for (const row of results) {
    const login = row.login.toLowerCase(), former = globalThis.BL.contributorIdentities.formerOf(login);
    const last = Math.max(row.seen, seen.get(login) || 0, seen.get(former?.toLowerCase()) || 0);
    if (now - last > inactive) available.set(row.room_key, { id: row.id, days: Math.floor((now - last) / day) });
  }
  return available;
};

// Recheck the still-current occupant, capacity and local activity inside
// the same write that grants exclusive rights, after the external read.
const mayReplace = (id) => `(${full} AND EXISTS (SELECT 1 FROM players p
  WHERE p.id = ${id} AND p.banned_at IS NULL AND ${latest} < unixepoch() - ${inactive}
    AND NOT EXISTS (SELECT 1 FROM bedroom_assignment_protection WHERE player_id = p.id)))`;
const expire = db => db.prepare("DELETE FROM main_room_holds WHERE expires_at <= unixepoch()");

// The same delete trigger as expiry settles the first valid backup atomically. Match the
// deadline shown on the card so an old tab cannot release a later hour at the same door.
export const releaseRoom = async (db, id, key, expiresAt) => {
  const result = await db.prepare(`DELETE FROM main_room_holds
    WHERE room_key = ? AND player_id = ? AND expires_at = ? AND expires_at > unixepoch()`)
    .bind(key, id, expiresAt).run();
  return !!result.meta.changes;
};

// One transaction settles expired holds before anyone can reuse either
// unique key. Repeated clicks never extend an existing deadline.
export const reserveRoom = async (db, id, key, custom, replaces = null) => {
  if (!roomKeys.includes(key)) return false;
  const [, result] = await db.batch([expire(db), db.prepare(`INSERT OR IGNORE INTO main_room_holds
    SELECT ?1, ?2, unixepoch() + 3600, ?4
    WHERE (?3 OR EXISTS (SELECT 1 FROM character_published WHERE player_id = ?2))
      AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2)
      AND (NOT EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1)
        OR (EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1 AND player_id = ?4) AND ${mayReplace("?4")}))
      AND NOT EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = ?2)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)`).bind(key, id, custom ? 1 : 0, replaces)]);
  return !!result.meta.changes;
};

// Called in the transaction writing the verified repository link. A file
// supplies only a target door. It never supplies the player or repository.
export const publishRoom = (db, id, repo, layout, replaces = null, generation = null) => {
  const live = (id, token) => `(${token} IS NULL OR EXISTS
    (SELECT 1 FROM character_repos WHERE player_id = ${id} AND sync_id = ${token}))`;
  if (layout === null) return [expire(db),
    db.prepare(`DELETE FROM main_room_backups WHERE player_id = ?1 AND ${live("?1", "?2")}`).bind(id, generation),
    db.prepare(`UPDATE bedroom_layouts SET version = lower(hex(randomblob(16))), designs=json_set(designs,'$.retained',1)
      WHERE player_id = ?1 AND ${live("?1", "?3")} AND EXISTS (
        SELECT 1 FROM main_room_claims WHERE player_id = ?1 AND repo_id = ?2 AND player_id IN (185141343,85768073,289396684)
        AND json_extract(layout,'$.builtIn') IS NULL)`).bind(id, repo, generation),
    db.prepare(`UPDATE main_room_claims SET layout = CASE
        WHEN player_id IN (185141343,85768073,289396684) THEN json_object('format',1,'room',room_key,'builtIn',
          CASE player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' ELSE 'bedroom' END)
        ELSE NULL END
      WHERE player_id = ?1 AND repo_id = ?2 AND json_extract(layout, '$.builtIn') IS NULL AND ${live("?1", "?3")}`).bind(id, repo, generation),
    // Clear the previous copy even if the currently selected original did
    // not need an update, or the fallback just created a rollback.
    db.prepare(`DELETE FROM appearance_previous WHERE kind = 'room' AND player_id = ?1 AND ${live("?1", "?3")}
      AND EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?1 AND repo_id = ?2 AND room_key = appearance_previous.subject)`).bind(id, repo, generation)];
  const key = layout.room, data = JSON.stringify(layout);
  const eligible = `${live("?2", "?5")} AND EXISTS (SELECT 1 FROM character_repos WHERE player_id = ?2 AND repo_id = ?3)
    AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)
    AND NOT EXISTS (SELECT 1 FROM players WHERE id = ?2 AND banned_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE player_id = ?2 AND room_key <> ?1)
    AND NOT EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = ?2 AND room_key <> ?1)`;
  return [expire(db),
    db.prepare(`INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
      SELECT ?1, ?2, ?3, ?4 WHERE ${eligible}
        AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?1 AND player_id <> ?2)
        AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2 AND room_key <> ?1)
      ON CONFLICT(room_key) DO UPDATE SET layout = excluded.layout, player_id = excluded.player_id, repo_id = excluded.repo_id
        WHERE player_id = excluded.player_id
          OR (player_id = ?6 AND ${mayReplace("?6")})
          OR EXISTS (SELECT 1 FROM main_room_holds h WHERE h.room_key = ?1 AND h.player_id = ?2
            AND h.replaces = main_room_claims.player_id)`).bind(key, id, repo, data, generation, replaces),
    db.prepare(`DELETE FROM main_room_holds WHERE room_key = ?1 AND player_id = ?2 AND ${live("?2", "?3")}
      AND EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1 AND player_id = ?2)`).bind(key, id, generation),
    db.prepare(`INSERT INTO main_room_backups (room_key, player_id, repo_id, layout)
      SELECT ?1, ?2, ?3, ?4 WHERE ${eligible}
        AND EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?1 AND player_id <> ?2)
        AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2)
      ON CONFLICT(room_key) DO UPDATE SET layout = excluded.layout
        WHERE player_id = excluded.player_id AND repo_id = excluded.repo_id`).bind(key, id, repo, data, generation)];
};

// Offers never enter the shared room list. One outgoing offer per owner also
// bounds the incoming list by the number of other eligible doors.
export const roomAccount = async (db, id, custom) => {
  const [account, offers] = await db.batch([
    db.prepare(`SELECT EXISTS(SELECT 1 FROM character_published WHERE player_id = ?1) AS published,
      (SELECT room_key FROM main_room_backups WHERE player_id = ?1) AS backup,
      (SELECT room_key FROM main_room_claims WHERE player_id = ?1) AS home,
      (SELECT move_after FROM main_room_limits WHERE player_id = ?1) AS moveAfter,
      (SELECT offer_after FROM main_room_limits WHERE player_id = ?1) AS offerAfter`).bind(id),
    db.prepare(`SELECT o.source, o.target, o.token, o.expires_at AS expiresAt, o.sender = ?1 AS outgoing, p.login AS other
      FROM main_room_offers o JOIN players p ON p.id = CASE WHEN o.sender = ?1 THEN o.recipient ELSE o.sender END
      WHERE (o.sender = ?1 OR o.recipient = ?1) AND o.expires_at > unixepoch() ORDER BY o.expires_at`).bind(id)
  ]);
  const { published, backup, home, moveAfter, offerAfter } = account.results[0];
  return { custom: custom || !!published, backup, home, moveAfter, offerAfter, offers: offers.results };
};

// A room revision includes its door. Don't turn a held revision into a new,
// visible one by moving it. Pin the exact layout and owner again in the write.
const movable = async (db, key) => {
  const row = await db.prepare(`SELECT m.player_id, m.layout, p.login, o.token FROM main_room_claims m
    JOIN players p ON p.id = m.player_id JOIN appearance_owners o USING(player_id)
    WHERE m.room_key = ? AND m.repo_id IS NOT NULL`).bind(key).first();
  if (row) row.revision = row.layout && await revisionOf({ ...row, kind: "room", subject: key });
  return row;
};

// Only the island can write placements. A short entrance can change the
// inner wall and default furniture positions. Check both directions against
// the exact same claim snapshots pinned by the transfer transaction.
const fits = (row, key) => {
  const layout = row.layout && JSON.parse(row.layout);
  return !layout?.placements || !globalThis.BL.roomPlacement.conflict(layout, layout.placements, key);
};

// PUT is distinct from the original reservation POST even with an older Worker.
// Source always means the offerer's door, including when the recipient accepts.
// The island can refresh admission directly under its input gate. Calling
// back into that gate by RPC would wait on the transfer itself.
export const changeRoom = async (env, id, body, refresh = true) => {
  const db = env.DB, { action, source, room, token, other } = body;
  const move = action === "move", offer = action === "offer", accept = action === "accept";
  const closing = action === "withdraw" || action === "decline";
  if (!roomKeys.includes(source) || !roomKeys.includes(room) || source === room || !(move || offer || accept || closing)) return false;
  if ((closing || accept) && (typeof token !== "string" || !/^[a-f0-9]{32}$/.test(token))) return false;
  const cleanup = [
    db.prepare("DELETE FROM main_room_offers WHERE expires_at <= unixepoch()"),
    db.prepare("DELETE FROM main_room_limits WHERE max(move_after, offer_after) <= unixepoch()")
  ];
  const write = async statement => (await db.batch([...cleanup, statement])).at(-1).meta.changes > 0;
  if (closing) return write(db.prepare(`DELETE FROM main_room_offers WHERE token = ? AND source = ? AND target = ?
    AND ${action === "withdraw" ? "sender" : "recipient"} = ?`).bind(token, source, room, id));

  const [a, b] = await Promise.all([movable(db, source), move ? null : movable(db, room)]);
  if (!a || !move && !b) return false;
  if ((accept ? b : a).player_id !== id) return false;
  if (!move && (accept ? a : b).login !== other) return false;
  if (!fits(a, room) || accept && !fits(b, source)) return false;
  const remote = accept ? source : room;
  if (!move && (await inactiveRooms(env, remote, id)).has(remote)) return false;

  // Recheck the snapshot after any external activity read. Even an invisible
  // claim, an expired hold awaiting settlement or a simultaneous offer wins
  // over a stale card. The transfer trigger consumes all affected offers.
  const check = `FROM main_room_claims a LEFT JOIN main_room_claims b ON b.room_key = ?2
    WHERE a.room_key = ?1 AND a.player_id = ?3 AND a.repo_id IS NOT NULL AND a.layout IS ?4
      AND b.player_id IS ?5 AND b.layout IS ?6 AND (b.player_id IS NULL OR b.repo_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM appearance_quarantine WHERE revision IN (?7, ?8))
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key IN (?1, ?2))
      AND NOT EXISTS (SELECT 1 FROM bedroom_legacy WHERE room_key IN (?1, ?2))
      AND NOT EXISTS (SELECT 1 FROM players WHERE id IN (?3, ?5) AND banned_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id IN (?3, ?5))
      AND NOT EXISTS (SELECT 1 FROM island_pauses WHERE name = 'publishing')
      AND NOT EXISTS (SELECT 1 FROM main_room_limits WHERE player_id IN (?3, ?5) AND move_after > unixepoch())`;
  const args = [source, room, a.player_id, a.layout, b?.player_id ?? null, b?.layout ?? null, a.revision, b?.revision ?? null];
  if (offer) return write(db.prepare(`INSERT INTO main_room_offers(sender, recipient, source, target)
    SELECT ?3, ?5, ?1, ?2 ${check}
      AND NOT EXISTS (SELECT 1 FROM bedroom_settings WHERE player_id = ?5 AND dnd = 1)
      AND NOT EXISTS (SELECT 1 FROM main_room_limits WHERE player_id = ?3 AND offer_after > unixepoch())
      AND NOT EXISTS (SELECT 1 FROM main_room_offers WHERE sender = ?3 OR (sender = ?5 AND recipient = ?3))`).bind(...args));
  const moved = await write(db.prepare(`INSERT INTO main_room_transfers(source, target, player_id, repo_id, layout)
    SELECT ?1, ?2, ?3, a.repo_id, a.layout ${check}
      AND (?5 IS NULL OR EXISTS (SELECT 1 FROM main_room_offers WHERE sender = ?3 AND recipient = ?5
        AND source = ?1 AND target = ?2 AND token = ?9 AND expires_at > unixepoch()))`).bind(...args, accept ? token : null));
  if (moved && refresh) await refreshBedroomAccess(env);
  return moved;
};

// Avoid a write on every visitor poll. Never show an expired door as free
// before the first valid backup has received it.
export const roomRows = async (db, env) => {
  const query = db.prepare(`SELECT m.room_key, m.layout, p.login, r.player_id AS id, m.player_id AS claimant,
      (SELECT token FROM appearance_owners WHERE player_id = m.player_id) AS token,
      CASE WHEN p.last_login_at = 0 AND w.installation_id IS NOT NULL THEN NULL ELSE r.checked_at END AS checked_at, NULL AS expires_at, 0 AS waiting, NULL AS occupant
    FROM main_room_claims m LEFT JOIN character_repos r USING(player_id, repo_id)
    LEFT JOIN character_installations w ON w.player_id = r.player_id
    LEFT JOIN players p ON p.id = r.player_id AND p.banned_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = r.player_id)
    WHERE NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key)
    UNION ALL SELECT h.room_key, CASE WHEN old.login IS NOT NULL THEN m.layout END,
      p.login, h.player_id, m.player_id, (SELECT token FROM appearance_owners WHERE player_id = m.player_id), r.checked_at, h.expires_at, b.player_id IS NOT NULL, old.login
    FROM main_room_holds h JOIN players p ON p.id = h.player_id LEFT JOIN character_repos r USING(player_id)
    LEFT JOIN main_room_backups b ON b.room_key = h.room_key
    LEFT JOIN main_room_claims m ON m.room_key = h.room_key AND m.player_id = h.replaces
    LEFT JOIN players old ON old.id = m.player_id AND m.repo_id IS NOT NULL AND old.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = old.id)
    ORDER BY checked_at LIMIT 50`);
  const { results } = await query.all();
  if (results.every(row => !row.expires_at || row.expires_at > Math.floor(Date.now() / 1000))) return results;
  const [expired, current] = await db.batch([expire(db), query]);
  if (expired.meta.changes) await refreshBedroomAccess(env);
  return current.results;
};
