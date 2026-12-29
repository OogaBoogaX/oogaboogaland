-- OBL assigns an existing door to a verified player and repository. A handoff
-- is a deletion and a new assignment, never a transfer of the old decoration.
CREATE TABLE main_room_claims (
  room_key TEXT PRIMARY KEY NOT NULL,
  player_id INTEGER NOT NULL UNIQUE REFERENCES character_repos(player_id) ON DELETE CASCADE,
  repo_id INTEGER UNIQUE,
  layout TEXT CHECK (layout IS NULL OR length(CAST(layout AS BLOB)) <= 2048)
);

-- The player keeps the door across repository deletion and recreation.
-- Detach the old id in the same write that frees it for a different owner.
CREATE TRIGGER main_room_relink AFTER UPDATE OF repo_id ON character_repos
WHEN OLD.repo_id IS NOT NEW.repo_id
BEGIN
  UPDATE main_room_claims SET repo_id = NEW.repo_id, layout = NULL WHERE player_id = NEW.player_id;
  DELETE FROM main_room_backups WHERE player_id = NEW.player_id;
END;
