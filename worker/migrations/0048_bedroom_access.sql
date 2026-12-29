-- GitHub user IDs verified for the built-in rooms in scene-hub.js. Keep the
-- assignment across a rename. Never allow a second assignment.
CREATE TABLE bedroom_legacy (
  player_id INTEGER PRIMARY KEY,
  room_key TEXT NOT NULL UNIQUE
);
CREATE TRIGGER check_bedroom_legacy BEFORE INSERT ON bedroom_legacy
WHEN EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
  OR EXISTS (SELECT 1 FROM main_room_holds WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
  OR EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN
  SELECT RAISE(ABORT, 'Resolve the overlapping legacy bedroom assignment before migration');
END;

-- Only an uncontested permanent claim takes precedence during setup.
-- Let the trigger reject door conflicts and temporary overlaps until settled.
WITH builtins(player_id, room_key) AS (VALUES
  (289396684, '0,-7,23.25'),                -- HQ 4
  (185141343, '10.065472,-12.5,14.922676'), -- B1 6
  (85768073, '-3.434562,-12.5,17.669289')   -- B1 8
)
INSERT INTO bedroom_legacy (player_id, room_key)
SELECT b.player_id, b.room_key FROM builtins b
WHERE NOT EXISTS (SELECT 1 FROM main_room_claims c WHERE c.player_id = b.player_id
    AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = c.room_key))
   OR EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = b.room_key)
   OR EXISTS (SELECT 1 FROM main_room_holds WHERE player_id = b.player_id OR room_key = b.room_key)
   OR EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = b.player_id OR room_key = b.room_key);

CREATE VIEW bedroom_owners AS
  SELECT m.player_id, m.room_key FROM main_room_claims m
    WHERE NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key)
  UNION ALL
  SELECT player_id, room_key FROM bedroom_legacy;

-- Include older Workers finishing a claim during rollout.
CREATE TRIGGER legacy_claim BEFORE INSERT ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER legacy_replace BEFORE UPDATE OF player_id, room_key ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(ABORT, 'Conflicting bedroom assignment'); END;
CREATE TRIGGER legacy_hold BEFORE INSERT ON main_room_holds
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER legacy_backup BEFORE INSERT ON main_room_backups
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;

-- A move can delete and reinsert a claim in one statement. The grant
-- belongs to the two accounts, independent of either current door.
CREATE TABLE bedroom_guests (
  owner INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  guest INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY(owner, guest),
  CHECK (owner <> guest)
);
CREATE INDEX bedroom_guest ON bedroom_guests(guest);

-- A transfer holds its source in main_room_transfers until both owners
-- are back in place. A true withdrawal or inactive handoff has no such row.
CREATE TRIGGER bedroom_withdraw AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE source = OLD.room_key AND player_id = OLD.player_id)
BEGIN DELETE FROM bedroom_guests WHERE owner = OLD.player_id; END;
CREATE TRIGGER bedroom_replace AFTER UPDATE OF player_id ON main_room_claims
WHEN NEW.player_id <> OLD.player_id
BEGIN DELETE FROM bedroom_guests WHERE owner = OLD.player_id; END;
CREATE TRIGGER bedroom_retire AFTER DELETE ON bedroom_legacy
BEGIN
  DELETE FROM bedroom_guests WHERE owner = OLD.player_id;
  DELETE FROM bedroom_settings WHERE player_id = OLD.player_id;
  UPDATE bedroom_knocks SET token = NULL WHERE owner = OLD.player_id;
END;

-- Only a new grant gets a receipt. Deleting the receipt leaves the grant
-- alone. Removing the grant also removes the map link, even on re-grant.
CREATE TABLE bedroom_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  seen INTEGER NOT NULL DEFAULT 0,
  UNIQUE(owner, player_id),
  FOREIGN KEY(owner, player_id) REFERENCES bedroom_guests(owner, guest) ON DELETE CASCADE
);
CREATE INDEX bedroom_inbox ON bedroom_notices(player_id, created_at);
CREATE TRIGGER bedroom_granted AFTER INSERT ON bedroom_guests BEGIN
  INSERT INTO bedroom_notices(owner, player_id) VALUES(NEW.owner, NEW.guest);
END;

-- Stage 2 writes dnd in its privacy transaction. A disabled bell and DND
-- both silence knocks. Only DND silences new swap offers.
CREATE TABLE IF NOT EXISTS bedroom_settings (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  knocks INTEGER NOT NULL DEFAULT 1 CHECK (knocks IN (0,1)),
  dnd INTEGER NOT NULL DEFAULT 0 CHECK (dnd IN (0,1))
);
CREATE TABLE bedroom_knocks (
  visitor INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  room_key TEXT NOT NULL,
  owner INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  token TEXT DEFAULT (lower(hex(randomblob(16)))),
  PRIMARY KEY(visitor, room_key)
);
CREATE INDEX bedroom_knocks_owner ON bedroom_knocks(owner, at);
CREATE INDEX bedroom_knocks_at ON bedroom_knocks(at);
CREATE TRIGGER bedroom_quiet AFTER INSERT ON bedroom_settings
WHEN NEW.knocks = 0 OR NEW.dnd = 1 BEGIN
  UPDATE bedroom_knocks SET token = NULL WHERE owner = NEW.player_id;
END;
CREATE TRIGGER bedroom_silence AFTER UPDATE ON bedroom_settings
WHEN NEW.knocks = 0 OR NEW.dnd = 1 BEGIN
  UPDATE bedroom_knocks SET token = NULL WHERE owner = NEW.player_id;
END;
CREATE TRIGGER bedroom_answered AFTER INSERT ON bedroom_guests BEGIN
  UPDATE bedroom_knocks SET token = NULL WHERE owner = NEW.owner AND visitor = NEW.guest;
END;
CREATE TRIGGER bedroom_clear_settings AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE source = OLD.room_key AND player_id = OLD.player_id)
BEGIN DELETE FROM bedroom_settings WHERE player_id = OLD.player_id; END;
CREATE TRIGGER bedroom_reset_settings AFTER UPDATE OF player_id ON main_room_claims
WHEN NEW.player_id <> OLD.player_id
BEGIN DELETE FROM bedroom_settings WHERE player_id = OLD.player_id; END;
CREATE TRIGGER bedroom_cancel_knocks AFTER DELETE ON main_room_claims BEGIN
  UPDATE bedroom_knocks SET token = NULL WHERE room_key = OLD.room_key;
END;
CREATE TRIGGER bedroom_change_knocks AFTER UPDATE OF player_id, room_key ON main_room_claims
WHEN NEW.player_id <> OLD.player_id OR NEW.room_key <> OLD.room_key BEGIN
  UPDATE bedroom_knocks SET token = NULL WHERE room_key = OLD.room_key;
END;
