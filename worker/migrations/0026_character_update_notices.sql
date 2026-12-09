-- Private bell receipts for newly accepted character-repository revisions. A separate sequence keeps
-- their negative API IDs distinct from GitHub review/merge IDs even after a notice is dismissed.
CREATE TABLE character_update_notices (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  seen        INTEGER NOT NULL DEFAULT 0,
  handle      TEXT    NOT NULL,
  commit_sha  TEXT    NOT NULL,
  digest      TEXT    NOT NULL,
  url         TEXT    NOT NULL CHECK (url LIKE 'https://github.com/%'),
  UNIQUE(player_id, handle, commit_sha, digest)
);
CREATE INDEX character_update_notices_account ON character_update_notices(player_id, created_at);
CREATE INDEX character_update_notices_time ON character_update_notices(created_at);
