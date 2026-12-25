-- A player can make one offer at a time. Only its two owners see it.
-- A new offer gets a new token even at the same pair of doors.
CREATE TABLE main_room_offers (
  sender INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  recipient INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  expires_at INTEGER NOT NULL DEFAULT (unixepoch() + 86400)
);
CREATE TABLE main_room_limits (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  offer_after INTEGER NOT NULL DEFAULT 0,
  move_after INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER main_room_sent AFTER INSERT ON main_room_offers BEGIN
  INSERT INTO main_room_limits(player_id, offer_after) VALUES (NEW.sender, unixepoch() + 60)
    ON CONFLICT(player_id) DO UPDATE SET offer_after = excluded.offer_after;
END;

-- A hold, handoff or withdrawal also invalidates outstanding consent.
CREATE TRIGGER main_room_hold_offers AFTER INSERT ON main_room_holds BEGIN
  DELETE FROM main_room_offers WHERE source = NEW.room_key OR target = NEW.room_key;
END;
CREATE TRIGGER main_room_change_offers AFTER UPDATE OF player_id, room_key ON main_room_claims
WHEN OLD.player_id <> NEW.player_id OR OLD.room_key <> NEW.room_key BEGIN
  DELETE FROM main_room_offers WHERE source = OLD.room_key OR target = OLD.room_key;
END;
CREATE TRIGGER main_room_drop_offers AFTER DELETE ON main_room_claims BEGIN
  DELETE FROM main_room_offers WHERE source = OLD.room_key OR target = OLD.room_key;
END;

-- One guarded INSERT performs the whole move or exchange. This row lives
-- only inside the statement. Free the source first so both unique constraints
-- hold throughout. A vacant target simply has no occupant to move back.
CREATE TABLE main_room_transfers (
  source TEXT PRIMARY KEY NOT NULL,
  target TEXT NOT NULL,
  player_id INTEGER NOT NULL,
  repo_id INTEGER NOT NULL,
  layout TEXT
);
CREATE TRIGGER main_room_transfer AFTER INSERT ON main_room_transfers BEGIN
  INSERT INTO main_room_limits(player_id, move_after)
    SELECT player_id, unixepoch() + 86400 FROM main_room_claims WHERE room_key IN (NEW.source, NEW.target)
    ON CONFLICT(player_id) DO UPDATE SET move_after = excluded.move_after;
  DELETE FROM main_room_claims WHERE room_key = NEW.source;
  UPDATE main_room_claims SET room_key = NEW.source, layout = json_set(layout, '$.room', NEW.source)
    WHERE room_key = NEW.target;
  INSERT INTO main_room_claims(room_key, player_id, repo_id, layout)
    VALUES (NEW.target, NEW.player_id, NEW.repo_id, json_set(NEW.layout, '$.room', NEW.target));
  -- A previous revision belongs to one owner at one door, never the next.
  DELETE FROM appearance_previous WHERE kind = 'room' AND subject IN (NEW.source, NEW.target);
  DELETE FROM main_room_transfers WHERE source = NEW.source;
END;
