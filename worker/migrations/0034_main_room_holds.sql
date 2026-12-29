-- A hold belongs to the signed-in player, including before they link a repo.
CREATE TABLE main_room_holds (
  room_key TEXT PRIMARY KEY NOT NULL,
  player_id INTEGER NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  replaces INTEGER
);
-- The first valid competing publication is private until the hold lapses.
CREATE TABLE main_room_backups (
  room_key TEXT PRIMARY KEY NOT NULL REFERENCES main_room_holds(room_key) ON DELETE CASCADE,
  player_id INTEGER NOT NULL UNIQUE REFERENCES character_repos(player_id) ON DELETE CASCADE,
  repo_id INTEGER NOT NULL UNIQUE,
  layout TEXT NOT NULL CHECK (length(CAST(layout AS BLOB)) <= 2048)
);
-- Resolve before the cascade clears the backup, in the same transaction as
-- expiry. A successful holder has already inserted the claim and wins.
CREATE TRIGGER main_room_settle BEFORE DELETE ON main_room_holds
WHEN EXISTS (SELECT 1 FROM main_room_backups WHERE room_key = OLD.room_key)
BEGIN
  INSERT OR IGNORE INTO main_room_claims (room_key, player_id, repo_id, layout)
  SELECT b.room_key, b.player_id, b.repo_id, b.layout FROM main_room_backups b
    JOIN character_repos r USING (player_id, repo_id)
    JOIN players p ON p.id = b.player_id
    WHERE b.room_key = OLD.room_key AND p.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = b.player_id)
  ON CONFLICT(room_key) DO UPDATE SET player_id = excluded.player_id,
    repo_id = excluded.repo_id, layout = excluded.layout
    WHERE main_room_claims.player_id = OLD.replaces;
END;
