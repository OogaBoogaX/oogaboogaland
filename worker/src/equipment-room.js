// Only explicit saves and admission/wake/sweep read D1. Pose traffic never does. The promise
// queue orders HTTP saves; revision checks also guard reads finishing after a newer write.
import { equipmentCommand, equipmentEnabled, equipmentFitSize, equipmentRecord, fitsEveryHead } from "./equipment-model.js";
import { readEquipment, writeEquipment } from "./equipment-store.js";
import { insideBedroom } from "./main-room.js";

// Cache only actual, current claims. No pet destination is in the public room list, profile or pose.
// The viewer gets at most one pet, scoped by its own accepted position inside a bedroom.
const showHome = (room, p, move = null) => {
  let next = null;
  if (p.bedroomPose && p.body && !p.held && p.visible !== false) {
    for (const home of room.petHomes || []) if (insideBedroom(home.key, p)) { next = home; break; }
  }
  const old = p.petHome;
  // An attachment remembers a valid pose, never the previous room's private
  // payload. After wake explicitly settle even an empty bedroom on that socket.
  if (old === next || old === undefined && !p.bedroomPose && !next
    || old && next && old.key === next.key && old.id === next.id
    && old.revision === next.revision && old.character === next.character) return;
  p.petHome = next;
  const animate = move && (next || old)?.id === move.id && (next ? move.trip === next.trip : move.trip < 0);
  room.send(p.ws, { t: "equipment", kind: "home", move: animate ? move.trip : 0,
    home: next && { owner: next.owner, character: next.character, trip: next.trip, revision: next.revision, pet: next.pet } });
};
const refreshHomes = async (room, move = null) => {
  if (room.aquarium || room.env.CHARACTER_REPOS !== "1") return;
  const ticket = room.petRead = (room.petRead || 0) + 1;
  // A roster Ooga has no socket after logout. Keep only its visible follower
  // choice, independent of whether the owner shares a wardrobe or claims a room.
  const roster = await room.env.DB.prepare(`SELECT p.login, p.id FROM players p
    JOIN player_equipment e ON e.player_id = p.id
    WHERE e.pet_trip > 0 AND p.banned_at IS NULL
      AND lower(p.login) IN (SELECT value FROM json_each(?1)) ORDER BY p.id LIMIT 256`)
    .bind(room.equipmentRoster()).all();
  const { results } = await room.env.DB.prepare(`SELECT m.room_key, p.login, p.id, e.revision, e.pet_trip, e.wardrobe
    FROM main_room_claims m JOIN character_repos r USING (player_id, repo_id)
    JOIN players p ON p.id = m.player_id JOIN player_equipment e USING (player_id)
    WHERE e.pet_trip > 0 AND p.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM main_room_holds h WHERE h.room_key = m.room_key AND h.expires_at > unixepoch())
    LIMIT 47`).all();
  if (room.petRead !== ticket) return;
  const homes = [];
  for (const row of results) {
    const character = room.equipmentCharacter(row.login, row.id);
    if (character) homes.push({ key: row.room_key, id: row.id, owner: row.login, character,
      trip: row.pet_trip, revision: row.revision, pet: JSON.parse(row.wardrobe)?.pet || null });
  }
  const away = roster.results.map(row => room.equipmentCharacter(row.login, row.id)).filter(Boolean);
  if (!room.petRoster || room.petRoster.length !== away.length || away.some((name, i) => room.petRoster[i] !== name)) {
    room.petRoster = away;
    for (const p of room.players.values()) if (p.equipmentReady)
      room.send(p.ws, { t: "equipment", kind: "roster", away });
  }
  room.petHomes = homes;
  for (const p of room.players.values()) showHome(room, p, move);
};

const queue = (room, step) => {
  if ((room.equipmentPending || 0) >= 64) return Promise.reject(new Error("Equipment queue full"));
  room.equipmentPending = (room.equipmentPending || 0) + 1;
  const operation = (room.equipmentQueue || Promise.resolve()).then(step);
  room.equipmentQueue = operation.catch(() => {});
  return operation.finally(() => { room.equipmentPending--; });
};
const row = p => ({ id: p.id, revision: p.equipment.revision, selection: p.equipment.selection, size: p.equipment.size, wardrobe: p.equipment.wardrobe || null, ...(p.equipment.trip ? { trip: p.equipment.trip } : {}) });
const own = (room, p, move = 0) => { if (p.equipment) room.send(p.ws, { t: "equipment", ...row(p), equipment: p.equipment, ...(move ? { move } : {}) }); };
const publish = (room, p, move = 0) => {
  if (!p.equipment || !p.equipmentReady) return;
  if (room.venueRoster) {
    room.venueRoster.looks(row);
    own(room, p, move);
    return;
  }
  const message = { t: "equipment", ...row(p) };
  // Appearance spans linked floors, but the owner's glyph belongs only at the owner's end.
  const local = move ? { ...message, move } : message;
  for (const other of room.players.values()) if (other !== p && room.equipmentVisible(other, p))
    room.send(other.ws, other.zone === p.zone ? local : message);
  own(room, p, move);
};
const apply = (room, p, record, tell = true, move = 0) => {
  if (room.players.get(p.id) !== p || !record || (p.equipment && record.revision < p.equipment.revision)) return;
  const changed = JSON.stringify(p.equipment) !== JSON.stringify(record);
  p.equipment = record;
  if (record.trip > 0) p.pet = undefined;
  if (changed) {
    p.ws.serializeAttachment(room.attachment(p));
    // Other Rooms only need the version for a currently open profile.
    // The full private equipment record stays with the local owner.
    if (tell && p.equipmentReady) room.roster?.changed();
    if (tell) publish(room, p, move);
  }
  return changed;
};

export const equipmentRoom = {
  enabled: equipmentEnabled,
  saved(room, value, login, id) {
    if (!equipmentEnabled(room.env) || !value) return null;
    try {
      if (value.revision === 0 && value.selection === null && value.declined === null && (value.size === undefined || value.size === 100) && !value.wardrobe) return equipmentRecord(null);
      const record = equipmentRecord({ item: value.selection?.item ?? null, version: value.selection?.version ?? null,
        size: value.size, revision: value.revision, pet_trip: value.trip, declined: value.declined, wardrobe: value.wardrobe ? JSON.stringify(value.wardrobe) : null });
      // Every enclosing fit is safe at full size.
      if (fitsEveryHead(record.selection, record.size)) return record;
      // Never expose an unsafe legacy attachment if its authoritative D1 refresh fails.
      return equipmentFitSize(room.equipmentCharacter(login, id), record.selection, record.size) === record.size ? record : null;
    } catch { return null; }
  },
  async request(room, id, tokenHash, change) {
    if (!equipmentEnabled(room.env)) return { status: 404, error: "not found" };
    if (!Number.isSafeInteger(id) || id <= 0 || typeof tokenHash !== "string" || !/^[a-f0-9]{64}$/.test(tokenHash))
      return { status: 401, error: "unauthenticated" };
    let command = null;
    try { if (change !== null) command = equipmentCommand(change); } catch { return { status: 400, error: "invalid equipment" }; }
    return queue(room, async () => {
      let answer;
      try {
        const characterFor = (login, id) => room.equipmentCharacter(login, id);
        if (command) answer = await writeEquipment(room.env.DB, id, tokenHash, command, characterFor);
        else { const equipment = await readEquipment(room.env.DB, id, tokenHash, characterFor); answer = equipment ? { status: 200, equipment } : { status: 401, error: "unauthenticated" }; }
      } catch (error) {
        if (error.code === "invalid_update") return { status: 400, error: "invalid update" };
        throw error;
      }
      const p = room.players.get(id);
      if (p && answer.equipment) {
        // A hosted Studio can use a different session from the game. Check that the game's
        // original session survived account deletion before applying the recreated account's row.
        const move = command?.away !== undefined && answer.status === 200 ? answer.equipment.trip : 0;
        if (p.equipmentSession !== tokenHash) await equipmentRoom.refresh(room, p, true, move);
        else {
          const changed = apply(room, p, answer.equipment, true, move);
          if (!changed && p.equipmentReady) own(room, p);
        }
      }
      if (command && answer.status === 200 && answer.equipment?.trip) {
        const trip = answer.equipment.trip;
        // The save has committed. Never report a failed save or keep a stale room copy
        // if the secondary read fails. The normal sweep repopulates the view.
        try { await refreshHomes(room, Math.abs(trip) === answer.equipment.revision ? { id, trip } : null); }
        catch {
          room.petHomes = null;
          for (const viewer of room.players.values()) showHome(room, viewer);
        }
      }
      return answer;
    });
  },
  async refresh(room, p, tell = true, trip = 0) {
    if (!equipmentEnabled(room.env)) return;
    const session = p.equipmentSession;
    const record = typeof session === "string" && /^[a-f0-9]{64}$/.test(session)
      ? await readEquipment(room.env.DB, p.id, session, (login, id) => room.equipmentCharacter(login, id)) : null;
    if (!record) {
      if (room.players.get(p.id) === p) room.evict(p, "revoked");
      return false;
    }
    // A trip may be the call that woke a hibernating aquarium. Its sweep
    // can read the new row before the notification reaches the socket.
    const moved = record.trip && p.equipment && record.trip !== p.equipment.trip;
    apply(room, p, record, tell, moved && (trip === record.trip || room.aquarium) ? record.trip : 0);
    return true;
  },
  async refreshAll(room, notify = false) {
    if (!equipmentEnabled(room.env)) return;
    await refreshHomes(room);
    for (const p of [...room.players.values()]) {
      await equipmentRoom.refresh(room, p);
      if (notify && room.players.get(p.id) === p && p.equipmentReady) own(room, p);
    }
  },
  pose: showHome,
  welcome(room, p) {
    if (!equipmentEnabled(room.env)) return;
    p.equipmentReady = true;
    p.petHome = null;
    if (!room.petHomes && room.env.CHARACTER_REPOS === "1" && !room.aquarium) room.background(refreshHomes(room));
    equipmentRoom.snapshot(room, p);
  },
  snapshot(room, p) {
    if (!equipmentEnabled(room.env)) return;
    if (room.venueRoster) {
      room.venueRoster.looks(row);
      own(room, p);
      return;
    }
    showHome(room, p);
    const rows = [];
    for (const other of room.players.values()) if (other !== p && other.equipment && room.equipmentVisible(other, p)) rows.push(row(other));
    if (room.petRoster) room.send(p.ws, { t: "equipment", kind: "roster", away: room.petRoster });
    room.send(p.ws, { t: "equipment", kind: "snapshot", rows });
    own(room, p);
  },
  peer(room, viewer, subject, together) {
    if (!together) room.send(viewer.ws, { t: "equipment", kind: "remove", ids: [subject.id] });
    else if (subject.equipment) room.send(viewer.ws, { t: "equipment", ...row(subject) });
  },
  moved(room, p, from) {
    if (!equipmentEnabled(room.env)) return;
    if (room.venueRoster) return room.venueRoster.looks(row);
    for (const other of room.players.values()) if (other !== p) {
      const before = room.equipmentVisible(other, p, from), after = room.equipmentVisible(other, p);
      if (before !== after) equipmentRoom.peer(room, other, p, after);
    }
    equipmentRoom.snapshot(room, p);
  },
  changed(room, p) { if (equipmentEnabled(room.env)) { showHome(room, p); publish(room, p); } },
  left(room, p) {
    if (!equipmentEnabled(room.env)) return;
    if (room.venueRoster) return room.venueRoster.looks(row);
    for (const other of room.players.values()) if (other !== p && room.equipmentVisible(other, p))
      room.send(other.ws, { t: "equipment", kind: "remove", ids: [p.id] });
  },
};
