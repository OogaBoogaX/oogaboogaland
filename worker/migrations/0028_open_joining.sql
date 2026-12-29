-- Joining without a pull request (docs/open-joining.md): anyone with a GitHub account signs in and has an Ooga.

-- Pauses a moderator can set without a deploy: 'joining' (new accounts) and 'publishing' (characters from repositories).
CREATE TABLE IF NOT EXISTS island_pauses (
  name       TEXT    PRIMARY KEY,
  paused_by  INTEGER NOT NULL,
  paused_at  INTEGER NOT NULL
);

-- Accounts whose characters are not published. No reference to players: the block outlives a deleted account, so
-- deleting and joining again does not lift it.
CREATE TABLE IF NOT EXISTS character_blocks (
  player_id   INTEGER PRIMARY KEY,
  reason      TEXT    NOT NULL,
  blocked_by  INTEGER NOT NULL,
  blocked_at  INTEGER NOT NULL
);

-- What players report about another player's Ooga: one row a reporter and Ooga, the newest reason kept.
CREATE TABLE IF NOT EXISTS character_reports (
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,  -- whose Ooga
  reporter_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL,
  digest      TEXT,                       -- the revision published as it was reported; NULL for a default Ooga
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (player_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS character_reports_reporter ON character_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS character_reports_created ON character_reports(created_at);

-- How many revisions an account published on `publish_day` (days since 1970, UTC), for the daily limit.
ALTER TABLE character_repos ADD COLUMN publish_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE character_repos ADD COLUMN publish_count INTEGER NOT NULL DEFAULT 0;
