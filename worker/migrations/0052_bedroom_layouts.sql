-- One private library per account, independent of the current door. Losing
-- a claim preserves the library. Account deletion removes it.
CREATE TABLE bedroom_layouts (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  designs TEXT NOT NULL CHECK (json_valid(designs)
    AND json_array_length(designs, '$.slots') BETWEEN 1 AND 3
    AND json_extract(designs, '$.active') BETWEEN 0 AND json_array_length(designs, '$.slots') - 1)
);

-- Keep the saved designs out of a later claim until the owner explicitly
-- selects one. A swap's temporary deletion is inside main_room_transfer.
CREATE TRIGGER bedroom_layout_release AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE player_id = OLD.player_id)
BEGIN
  UPDATE bedroom_layouts SET version = lower(hex(randomblob(16))),
    designs = json_set(designs, '$.retained', 1) WHERE player_id = OLD.player_id;
END;
-- main_room_relink also detaches the current decor when the verified
-- repository changes. The old designs must then require a fresh selection.
CREATE TRIGGER bedroom_layout_replace AFTER UPDATE OF player_id, repo_id ON main_room_claims
WHEN OLD.player_id <> NEW.player_id OR OLD.repo_id IS NOT NEW.repo_id
BEGIN
  UPDATE bedroom_layouts SET version = lower(hex(randomblob(16))),
    designs = json_set(designs, '$.retained', 1) WHERE player_id = OLD.player_id;
END;

-- main_room_settle promotes just the primary layout before the backup
-- cascades away. Invalidate the cached head without superseding the
-- winner's own publication or withdrawal if it is settling this hold.
CREATE TRIGGER bedroom_layout_settle AFTER DELETE ON main_room_backups
WHEN EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = OLD.room_key
  AND player_id = OLD.player_id AND repo_id = OLD.repo_id AND layout = OLD.layout)
BEGIN
  UPDATE character_repos SET head = NULL WHERE player_id = OLD.player_id AND repo_id = OLD.repo_id;
END;
