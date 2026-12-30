// D1 remains authoritative across room restarts. Every write checks the authenticated session
// in the same statement as its revision CAS, so a removed account/session cannot be resurrected.
import { equipmentFitSize, equipmentLook, equipmentRecord, nextEquipment, wardrobeText } from "./equipment-model.js";

const rowOf = row => row && row.revision !== null ? row : null;
const loadEquipment = async (db, id, tokenHash, characterFor) => {
  if (typeof characterFor !== "function") throw new TypeError("Equipment ownership authority required");
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db.prepare(`SELECT p.login, e.item, e.version, e.size, e.revision, e.declined, e.wardrobe, e.pet_trip
    FROM players p LEFT JOIN player_equipment e ON e.player_id = p.id
    WHERE p.id = ?1 AND p.banned_at IS NULL
      AND (?2 IS NULL OR EXISTS (SELECT 1 FROM sessions s WHERE s.player_id = p.id AND s.token_hash = ?2 AND s.expires_at > ?3))`)
    .bind(id, tokenHash, Math.floor(Date.now() / 1000)).first();
    if (!row) return null;
    const record = equipmentRecord(rowOf(row)), character = characterFor(row.login, id);
    const size = equipmentFitSize(character, record.selection, record.size);
    if (size === record.size) return { record, character, login: row.login };
    if (record.revision >= Number.MAX_SAFE_INTEGER - 1) throw new Error("Equipment revision exhausted");
    // A legacy fit is corrected durably before any reply or broadcast. A racing save wins its
    // own revision; re-read rather than applying this correction to a different pin or account.
    const repaired = await db.prepare(`UPDATE player_equipment SET size = ?1, revision = revision + 1, updated_at = ?2
      WHERE player_id = ?3 AND revision = ?4 AND size = ?5
        AND EXISTS (SELECT 1 FROM players p WHERE p.id = ?3 AND p.login = ?6 AND p.banned_at IS NULL
          AND (?7 IS NULL OR EXISTS (SELECT 1 FROM sessions s WHERE s.player_id = p.id AND s.token_hash = ?7 AND s.expires_at > ?2)))
      RETURNING item, version, size, revision, declined, wardrobe, pet_trip`)
      .bind(size, Math.floor(Date.now() / 1000), id, record.revision, record.size, row.login, tokenHash).first();
    if (repaired) return { record: equipmentRecord(repaired), character, login: row.login };
  }
  throw new Error("Equipment changed during fit correction");
};

export const readEquipment = async (db, id, tokenHash = null, characterFor) => (await loadEquipment(db, id, tokenHash, characterFor))?.record || null;

/** What each of these accounts wears, as other players may see it. Reads alone: a fit is corrected by its owner's Room. */
export const readLooks = async (db, ids) => {
  const { results } = await db.prepare(`SELECT e.player_id AS id, e.item, e.version, e.size, e.revision, e.declined, e.wardrobe, e.pet_trip
    FROM player_equipment e JOIN players p ON p.id = e.player_id
    WHERE p.banned_at IS NULL AND e.player_id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(ids)).all();
  const looks = [];
  for (const row of results) try { looks.push(equipmentLook(row.id, equipmentRecord(row))); } catch { /* One unreadable row is one plain Ooga. */ }
  return looks;
};

export const writeEquipment = async (db, id, tokenHash, command, characterFor) => {
  const loaded = await loadEquipment(db, id, tokenHash, characterFor);
  if (!loaded) return { status: 401, error: "unauthenticated" };
  const current = loaded.record;
  let next;
  try { next = nextEquipment(current, command, loaded.character); }
  catch (error) {
    if (error.code === "invalid_update") return { status: 409, error: "conflict", equipment: current };
    throw error;
  }
  if (!next) return { status: 409, error: "conflict", equipment: current };
  const move = Object.hasOwn(command, "away") && command.away !== (current.trip > 0);
  const trip = move ? (current.revision + 1) * (command.away ? 1 : -1) : current.trip || 0;
  const row = await db.prepare(`INSERT INTO player_equipment (player_id, item, version, revision, declined, updated_at, size, wardrobe, pet_trip)
    SELECT ?1, ?2, ?3, ?4 + 1, ?5, ?6, ?8, ?10, ?11 FROM players p
    WHERE p.id = ?1 AND p.login = ?9 AND p.banned_at IS NULL
      AND EXISTS (SELECT 1 FROM sessions s WHERE s.player_id = p.id AND s.token_hash = ?7 AND s.expires_at > ?6)
      AND (?4 = 0 OR EXISTS (SELECT 1 FROM player_equipment e WHERE e.player_id = p.id AND e.revision = ?4))
    ON CONFLICT(player_id) DO UPDATE SET item = excluded.item, version = excluded.version,
      size = excluded.size, revision = player_equipment.revision + 1, declined = excluded.declined, updated_at = excluded.updated_at,
      wardrobe = excluded.wardrobe, pet_trip = excluded.pet_trip
    WHERE player_equipment.revision = ?4
    RETURNING item, version, size, revision, declined, wardrobe, pet_trip`)
    .bind(id, next.selection?.item ?? null, next.selection?.version ?? null, command.revision, next.declined,
      Math.floor(Date.now() / 1000), tokenHash, next.size, loaded.login, wardrobeText(next.wardrobe), trip).first();
  if (row) return { status: 200, equipment: equipmentRecord(row) };
  const latest = await readEquipment(db, id, tokenHash, characterFor);
  return latest ? { status: 409, error: "conflict", equipment: latest } : { status: 401, error: "unauthenticated" };
};
