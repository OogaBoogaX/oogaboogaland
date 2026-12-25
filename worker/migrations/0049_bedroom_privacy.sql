-- Private preferences follow the owner through a move. No visitor or chat log.
CREATE TABLE bedroom_privacy (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  dnd INTEGER NOT NULL DEFAULT 0 CHECK (dnd IN (0,1)),
  suspend INTEGER NOT NULL DEFAULT 0 CHECK (suspend IN (0,1)),
  away INTEGER NOT NULL DEFAULT 1 CHECK (away IN (0,1)),
  pane INTEGER NOT NULL DEFAULT 0 CHECK (pane IN (0,1))
);
CREATE TRIGGER privacy_withdraw AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE source = OLD.room_key AND player_id = OLD.player_id)
BEGIN DELETE FROM bedroom_privacy WHERE player_id = OLD.player_id; END;
CREATE TRIGGER privacy_replace AFTER UPDATE OF player_id ON main_room_claims
WHEN NEW.player_id <> OLD.player_id
BEGIN DELETE FROM bedroom_privacy WHERE player_id = OLD.player_id; END;

-- Stage 1 owns this table. Use the same schema when applying this draft
-- alone, so turning on DND and cancelling pending knocks are one statement.
CREATE TABLE IF NOT EXISTS bedroom_settings (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  knocks INTEGER NOT NULL DEFAULT 1 CHECK (knocks IN (0,1)),
  dnd INTEGER NOT NULL DEFAULT 0 CHECK (dnd IN (0,1))
);
CREATE TRIGGER privacy_set AFTER INSERT ON bedroom_privacy BEGIN
  INSERT INTO bedroom_settings(player_id,dnd) VALUES(NEW.player_id,NEW.dnd)
    ON CONFLICT(player_id) DO UPDATE SET dnd=excluded.dnd;
END;
CREATE TRIGGER privacy_change AFTER UPDATE OF dnd ON bedroom_privacy BEGIN
  UPDATE bedroom_settings SET dnd=NEW.dnd WHERE player_id=NEW.player_id;
END;
CREATE TRIGGER privacy_clear AFTER DELETE ON bedroom_privacy BEGIN
  UPDATE bedroom_settings SET dnd=0 WHERE player_id=OLD.player_id;
END;
CREATE TRIGGER privacy_retire AFTER DELETE ON bedroom_settings BEGIN
  DELETE FROM bedroom_privacy WHERE player_id=OLD.player_id;
END;
