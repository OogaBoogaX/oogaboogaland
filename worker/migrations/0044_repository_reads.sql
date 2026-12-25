-- A newer read supersedes all outstanding work for this account, including
-- delayed responses from a former installation. No repository content here.
ALTER TABLE character_repos ADD COLUMN sync_id TEXT;
ALTER TABLE character_repos ADD COLUMN check_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE character_repos ADD COLUMN check_count INTEGER NOT NULL DEFAULT 0;

-- Preserve the validation allowance when an App-only link disconnects.
-- Leave the three-column detached publication budget compatible with 0035.
CREATE TABLE character_detached_checks (
  player_id INTEGER PRIMARY KEY,
  check_day INTEGER NOT NULL,
  check_count INTEGER NOT NULL
);
CREATE TRIGGER character_restore_checks AFTER INSERT ON character_repos
WHEN EXISTS (SELECT 1 FROM character_detached_checks WHERE player_id = NEW.player_id)
BEGIN
  UPDATE character_repos SET (check_day, check_count) =
    (SELECT check_day, check_count FROM character_detached_checks WHERE player_id = NEW.player_id)
    WHERE player_id = NEW.player_id;
  DELETE FROM character_detached_checks WHERE player_id = NEW.player_id;
END;

-- Only authenticated payload fingerprints. No delivery body, secret or login.
CREATE TABLE character_app_deliveries (
  fingerprint TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX character_delivery_time ON character_app_deliveries(received_at);

-- Keep background hints from superseding an interactive save. A crashed
-- reader or interrupted bucket operation cannot hold off recovery forever.
ALTER TABLE character_repos ADD COLUMN forced_until INTEGER NOT NULL DEFAULT 0;
CREATE TABLE character_file_work (
  digest TEXT NOT NULL,
  token TEXT NOT NULL,
  removing INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(digest, token)
);
CREATE INDEX character_file_expiry ON character_file_work(expires_at);

-- A withdrawal can commit before the read finishes. A concurrent read
-- must revalidate even if GitHub is back at the previously stored head.
CREATE TRIGGER character_withdraw_head AFTER DELETE ON character_published
BEGIN
  UPDATE character_repos SET head = NULL WHERE player_id = OLD.player_id;
END;
CREATE TRIGGER character_opt_out_head AFTER UPDATE OF movements, pets ON character_published
WHEN (OLD.movements IS NOT NULL AND NEW.movements IS NULL)
  OR (OLD.pets IS NOT NULL AND NEW.pets IS NULL)
BEGIN
  UPDATE character_repos SET head = NULL WHERE player_id = OLD.player_id;
END;
