-- One release receipt per account, populated only after the new layout is live.
-- Keep the signed API ID separate from GitHub IDs and the character sequence.
CREATE TABLE room_update_notices (
  player_id   INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  id          INTEGER NOT NULL DEFAULT 4503599627370496 CHECK (id = 4503599627370496),
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  seen        INTEGER NOT NULL DEFAULT 0
);
