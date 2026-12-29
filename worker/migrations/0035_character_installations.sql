-- One cursor for the App, one global budget for unsigned discovery nudges.
CREATE TABLE character_app_scan (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  started_at INTEGER NOT NULL DEFAULT (unixepoch()),
  page INTEGER NOT NULL DEFAULT 1,
  nudged_at INTEGER NOT NULL DEFAULT 0,
  scanned_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO character_app_scan (singleton) VALUES (1);

-- Only after GitHub verifies a public personal repository and its manifest.
-- Account erasure leaves just the installation number and check time so the
-- same grant cannot silently recreate an account. Uninstall removes it.
CREATE TABLE character_installations (
  installation_id INTEGER PRIMARY KEY,
  player_id INTEGER UNIQUE REFERENCES players(id) ON DELETE SET NULL,
  checked_at INTEGER NOT NULL
);
CREATE INDEX character_installations_checked ON character_installations(checked_at);

-- A deletion can beat first discovery. Hold off only this account until
-- GitHub confirms which installation, if any, the deletion supersedes.
CREATE TABLE character_pending_erasure (
  player_id INTEGER PRIMARY KEY,
  erased_at INTEGER NOT NULL,
  checked_at INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER character_before_erasure BEFORE DELETE ON players
WHEN OLD.last_login_at > 0
BEGIN
  INSERT OR REPLACE INTO character_pending_erasure (player_id, erased_at) VALUES (OLD.id, unixepoch());
END;

-- The public files go immediately. Keep just today's budget through a
-- disconnect, including when the player row belongs to the App alone.
CREATE TABLE character_detached_budget (
  player_id INTEGER PRIMARY KEY,
  publish_day INTEGER NOT NULL,
  publish_count INTEGER NOT NULL
);
CREATE TRIGGER character_restore_budget AFTER INSERT ON character_repos
WHEN EXISTS (SELECT 1 FROM character_detached_budget WHERE player_id = NEW.player_id)
BEGIN
  UPDATE character_repos SET (publish_day, publish_count) =
    (SELECT publish_day, publish_count FROM character_detached_budget WHERE player_id = NEW.player_id)
    WHERE player_id = NEW.player_id;
  DELETE FROM character_detached_budget WHERE player_id = NEW.player_id;
END;
